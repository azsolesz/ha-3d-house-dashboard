// common/shopping-list.js – a bevásárlólista állapota és HA-kapcsolata.
// DOM nélkül: a kártya (cards/shopping-card.js) csak megjelenít és animál, az adatot innen olvassa.
//   - élő követés: todo/item/subscribe a listára (sikertelen feliratkozás után 15 mp visszatartás) és a csoport-javítások listájára;
//   - optimista állapot a HA válaszáig (ov: uid → checking | done | open | gone), a futó hívások (busy), az előző HA-állapot (prev);
//   - Kosár: a most kipipált tételek eszközönként (localStorage) vagy a közös kosár-szenzorból (cart_entity), cart_hours óráig;
//   - csoport-javítások: konfig < tárolt (category_entity „kulcs=azonosító” tételei, entitás nélkül localStorage);
//   - javaslatok alapja (catalog): kiinduló gyakoriság + a kipipált előfordulások; a listán lévők kimaradnak.
// Használat: new ShoppingList(config, { hass, onItems, onCategories }); list.hass = h; list.subscribe(connected); list.unsubscribe()
import { callService, subscribeMessage, hasSubscribe } from "./ha-compat.js";
import { itemKey, parseItem, baseKey, categoryOf } from "./domain/shopping.js";

/** @typedef {import("./ha-compat.js").HassApi} HassApi */
/** a todo-lista tétele (a HA formája) @typedef {import("./core/state.js").TodoItem} TodoItem */
/** @typedef {"checking" | "done" | "open" | "gone"} Overlay  optimista állapot a válaszig: a pipa animál | kipipálva | visszatéve | törölve */
/** a todo/item/subscribe üzenete @typedef {{ items?: TodoItem[] }} TodoMessage */
/**
 * A kártya beállításából, amit a lista használ.
 * @typedef {{ entity: string, list?: boolean, category_entity?: string, cart_entity?: string, cart_hours: number, seed?: string | null,
 *   seed_items?: unknown, category_overrides?: Record<string, unknown> }} ShoppingConfig
 */
/** @typedef {{ k: string, n: string, s: number }} CatalogEntry  javaslat: kulcs, név, pontszám */

export class ShoppingList {
  /** @param {ShoppingConfig} c
   * @param {{ hass?: HassApi | null, onItems: () => void, onCategories: () => void }} hooks  onItems: új tétellista (a kártya mindent újrarajzol);
   *   onCategories: új csoport-javítások (a kártya a listát rajzolja újra) */
  constructor(c, { hass = null, onItems, onCategories }) {
    this._c = c;
    /** @type {HassApi | null} */ this.hass = hass;
    this._onItems = onItems;
    this._onCategories = onCategories;
    /** @type {TodoItem[] | null} */ this.items = null;
    /** @type {Record<string, { n: string, db: number }>} */ this.seed = {};
    /** @type {Map<string, Overlay>} */ this.ov = new Map();
    /** a futó hívás ígérete (a visszavonás ezt várja meg, hogy a sorrend biztos legyen) @type {Map<string, Promise<boolean>>} */ this.busy = new Map();
    /** az előző lista állapotai (uid → status): a máshol kipipált tételek is a Kosárba kerülnek @type {Map<string | undefined, string | undefined> | null} */
    this.prev = null;
    /** @type {Record<string, string>} */
    this._ovrCfg = Object.fromEntries(Object.entries(c.category_overrides || {}).map(([k, v]) => [itemKey(k), String(v)]));
    /** a category_entity tételei („kulcs=azonosító”) @type {TodoItem[] | null} */ this._catItems = null;
    /** közös kosárnál: a saját koppintás a szenzor válaszáig (uid → ±időbélyeg; negatív: kivéve) @type {Map<string, number>} */ this._cl = new Map();
    /** a csoport-javítások (kulcs → csoport-azonosító) @type {Record<string, string>} */ this.ovr = {};
    /** @type {Promise<() => void> | null} */ this._unsub = null;
    /** @type {Promise<() => void> | null} */ this._unsub2 = null;
    this._subErrAt = 0;
    this._catErrAt = 0;
    this.mergeOvr();
  }

  get subscribed() { return !!this._unsub && (!this._c.category_entity || !this._c.list || !!this._unsub2); }

  // a kiinduló gyakoriság: a beállításból (seed_items) vagy a próbaoldal URL-jéből (seed); done(): betöltve (a kártya újrarajzol)
  /** @param {() => void} done */
  async loadSeed(done) {
    const add = /** @param {unknown} list */ (list) => {
      for (const x of Array.isArray(list) ? list : []) if (x?.nev) this.seed[itemKey(x.nev)] = { n: x.nev, db: +x.db || 1 };
    };
    if (Array.isArray(this._c.seed_items)) add(this._c.seed_items);
    else if (this._c.seed) {
      try { const r = await fetch(this._c.seed, { cache: "no-cache" }); add(await r.json()); } catch (e) { console.warn("house-shopping-card: seed", e); }
    } else return;
    done();
  }

  // a lista élő követése (todo/item/subscribe): felírás, kipipálás azonnal átrendezi a javaslatokat
  /** @param {boolean} connected  a kártya a lapon van-e */
  subscribe(connected) {
    const h = this.hass;
    if (!hasSubscribe(h) || !connected) return;
    // sikertelen feliratkozás után 15 mp visszatartás (ne próbálja minden hass-frissítésre)
    if (!this._unsub && (!this._subErrAt || Date.now() - this._subErrAt >= 15000)) {
      const sub = subscribeMessage(h, /** @param {TodoMessage} m */ (m) => {
        if (this._unsub !== sub) return;
        this.items = m.items || [];
        this.track();
        this._onItems();
      }, { type: "todo/item/subscribe", entity_id: this._c.entity });
      this._unsub = sub;
      // Későn érkező hiba nem törölheti az új feliratkozást.
      sub.catch((e) => {
        console.warn("house-shopping-card", e);
        if (this._unsub === sub) { this._subErrAt = Date.now(); this._unsub = null; }
      });
    }
    // a csoport-javítások közös listája (ha nincs ilyen entitás, a hiba csendben marad: a beépített felismerés dolgozik)
    if (this._c.category_entity && this._c.list && !this._unsub2 && (!this._catErrAt || Date.now() - this._catErrAt >= 15000)) {
      const sub2 = subscribeMessage(h, /** @param {TodoMessage} m */ (m) => {
        if (this._unsub2 !== sub2) return;
        this._catItems = m.items || [];
        this.mergeOvr();
        this._onCategories();
      }, { type: "todo/item/subscribe", entity_id: this._c.category_entity });
      this._unsub2 = sub2;
      sub2.catch((e) => {
        console.warn("house-shopping-card: kategóriák", e);
        if (this._unsub2 === sub2) { this._catErrAt = Date.now(); this._unsub2 = null; }
      });
    }
  }

  unsubscribe() {
    this._unsub?.then((u) => u?.()).catch(() => {});
    this._unsub = null;
    this._unsub2?.then((u) => u?.()).catch(() => {});
    this._unsub2 = null;
  }

  // ---- csoport-javítások: konfig < tárolt (category_entity tételei „kulcs=azonosító”, vagy entitás nélkül localStorage) ----
  /** @returns {Record<string, string>} */
  _catLocal() { try { return JSON.parse(localStorage.getItem("house-shopping-cats") || "{}") || {}; } catch (e) { return {}; } }
  mergeOvr() {
    const m = { ...this._ovrCfg };
    if (this._c.category_entity) {
      for (const it of this._catItems || []) {
        const sum = String(it.summary), i = sum.lastIndexOf("=");
        if (i > 0) m[itemKey(sum.slice(0, i))] = sum.slice(i + 1).trim();
      }
    } else Object.assign(m, this._catLocal());
    this.ovr = m;
  }
  /** a termék csoportjának javítása (az automatikusra állítva a javítás törlődik); azonnal látszik, a közös lista válasza megerősíti
   * @param {string} name @param {string} id */
  setCat(name, id) {
    const k = itemKey(name), auto = categoryOf(name, this._ovrCfg).id, ent = this._c.category_entity;
    if (!k) return;
    if (ent) {
      const old = (this._catItems || []).find((it) => { const sum = String(it.summary), i = sum.lastIndexOf("="); return i > 0 && itemKey(sum.slice(0, i)) === k; });
      const tgt = { entity_id: ent };
      if (id === auto) { if (old) callService(this._hassApi(), "todo", "remove_item", { item: [old.uid] }, tgt); }
      else if (old) callService(this._hassApi(), "todo", "update_item", { item: old.uid, rename: `${k}=${id}` }, tgt);
      else callService(this._hassApi(), "todo", "add_item", { item: `${k}=${id}` }, tgt);
    } else {
      const m = this._catLocal();
      if (id === auto) delete m[k]; else m[k] = id;
      try { localStorage.setItem("house-shopping-cats", JSON.stringify(m)); } catch (e) { /* privát mód */ }
    }
    if (id === auto) delete this.ovr[k]; else this.ovr[k] = id;
  }

  // termékek pontszámmal: kiinduló gyakoriság + kipipált előfordulások; a listán lévők kimaradnak
  // a mennyiség nélküli névre gyűlik („Kenyér ×2” = Kenyér)
  /** @returns {CatalogEntry[]} */
  catalog() {
    /** @type {Map<string, { n: string, s: number }>} */
    const cat = new Map(), open = new Set();
    for (const [k, v] of Object.entries(this.seed)) cat.set(k, { n: v.n, s: v.db });
    for (const it of this.items || []) {
      const p = parseItem(it.summary), k = itemKey(p.name);
      if (!k) continue;
      if (this.eff(it) === "needs_action" || this.eff(it) === "checking") { open.add(k); continue; }
      const c = cat.get(k);
      if (c) c.s += 1; else cat.set(k, { n: p.name, s: 1 });
    }
    return [...cat].filter(([k]) => !open.has(k)).map(([k, v]) => ({ k, ...v }));
  }

  // a nyitott (még megveendő) tétel a mennyiség nélküli név szerint
  /** @param {string} k */
  openByKey(k) {
    return (this.items || []).find((it) => { const e = this.eff(it); return (e === "needs_action" || e === "checking") && baseKey(it.summary) === k; });
  }
  /** @param {string} uid */
  find(uid) { return (this.items || []).find((x) => x.uid === uid); }

  // hívás a listára (a közös hívón át: hibánál onError, a kártya megrázza a sort); true / false
  /** @param {string} service @param {Record<string, unknown>} data @param {() => void} [onError] */
  svc(service, data, onError) {
    return callService(this._hassApi(), "todo", service, data, { entity_id: this._c.entity }, onError);
  }

  // a megjelenített állapot: az optimista (a válaszig) vagy a HA-é
  /** @param {TodoItem} it */
  eff(it) {
    const o = this.ov.get(/** @type {string} */ (it.uid));
    return o === "checking" ? "checking" : o === "done" ? "completed" : o === "open" ? "needs_action" : o === "gone" ? "gone" : it.status;
  }

  // új lista érkezett: a máshol kipipált tételek a Kosárba, a visszatettek ki onnan; az optimista állapot törlődik, ha a HA már ugyanazt mondja
  track() {
    const now = new Map((this.items || []).map((it) => [it.uid, it.status]));
    if (this.prev) {
      for (const [uid, st] of now) {
        const was = this.prev.get(uid);
        if (was === "needs_action" && st === "completed") this.cartPut(/** @type {string} */ (uid));
        else if (was === "completed" && st === "needs_action") this.cartDel(/** @type {string} */ (uid));
      }
    }
    this.prev = now;
    for (const [uid, o] of this.ov) {
      const st = now.get(uid);
      if (st === undefined ? o !== "checking" : (o === "done" && st === "completed") || (o === "open" && st === "needs_action")) this.ov.delete(uid);
    }
  }

  // Kosár: a most kipipált tételek (uid → időbélyeg) eszközönként, cart_hours óráig
  _cartKey() { return `house-shopping-cart:${this._c.entity}`; }
  /** @returns {Record<string, number>} */
  cartLoad() {
    /** @type {Record<string, number>} */
    let m = {};
    const ent = this._c.cart_entity;
    if (ent) {
      const lim = Date.now() - this._c.cart_hours * 3600e3, a = this.hass?.states?.[ent]?.attributes?.cart;
      for (const [u, t] of Object.entries(a && typeof a === "object" ? a : {})) { const ms = typeof t === "number" ? t * 1000 : Date.parse(t); if (ms > lim) m[u] = ms; }
      for (const [u, v] of this._cl) {
        if (Date.now() - Math.abs(v) > 15000) { this._cl.delete(u); continue; }
        if (v > 0) m[u] ??= v; else delete m[u];
      }
      return m;
    }
    try { m = JSON.parse(localStorage.getItem(this._cartKey()) || "{}") || {}; } catch (e) { /* sérült: üres */ }
    const lim = Date.now() - this._c.cart_hours * 3600e3;
    for (const k of Object.keys(m)) if (!(m[k] > lim)) delete m[k];
    return m;
  }
  /** @param {Record<string, number>} m */
  _cartSave(m) { try { localStorage.setItem(this._cartKey(), JSON.stringify(m)); } catch (e) { /* privát mód: csak most */ } }
  /** @param {string} uid */
  cartPut(uid) { if (this._c.cart_entity) { this._cl.set(uid, Date.now()); return; } const m = this.cartLoad(); if (!m[uid]) { m[uid] = Date.now(); this._cartSave(m); } }
  /** @param {string} uid */
  cartDel(uid) { if (this._c.cart_entity) { this._cl.set(uid, -Date.now()); return; } const m = this.cartLoad(); if (m[uid]) { delete m[uid]; this._cartSave(m); } }

  // a lista sorai: a nyitottak (a most kipipálódók is, checking) és a Kosár (a legutóbb kipipált elöl)
  rows() {
    /** @type {TodoItem[]} */
    const open = [], cart = [], m = this.cartLoad();
    let checking = 0;
    for (const it of this.items || []) {
      const e = this.eff(it);
      if (e === "needs_action" || e === "checking") { open.push(it); if (e === "checking") checking++; }
      else if (e === "completed" && m[/** @type {string} */ (it.uid)]) cart.push(it);
    }
    cart.sort((a, b) => m[/** @type {string} */ (b.uid)] - m[/** @type {string} */ (a.uid)]);
    return { open, cart, checking };
  }

  // a hívó a hass után hív (a kártya hass nélkül nem hív szolgáltatást – ahogy addig: undefined hass-szal a közös hívó dob)
  /** @returns {HassApi} */
  _hassApi() { return /** @type {HassApi} */ (this.hass); }
}
