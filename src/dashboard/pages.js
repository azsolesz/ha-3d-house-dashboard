// A Több panel (oldalak, vendég mód, vendég wifi, Lámpák ki) és az oldalak (a beállítás pages: [...] listájában megadott HA-kártyák), a
// közvetlen cím (?oldal=) és az automatikus bezárás.
import { calm, animate } from "../common/animations.js";
import { escapeHtml } from "../common/data.js";
import { callServiceResponse, wsDown } from "../common/ha-compat.js";

// a PIN-nel védett oldalak kódját ellenőrző szkript (scripts_titkos.yaml); válasza: { ok: true | false, len: a kód hossza } – üres kódra csak a hossz számít
const PIN_SCRIPT = "dashboard_settings_pin_check";

// Telefonon (keskeny keret) az oldalak HA rácskártyái kevesebb oszloppal jelennek meg, mert 5 oszlopban a nevek és értékek egy betűre csonkultak.
// Eszközök: NSPanelek 5, klímák 4, rendszerfigyelő 3 oszlop helyett 2; 3 oszlopban is csonkult a „Vendégszoba 1”. A dashboard konfigurációja nem
// változik.
export const narrowGrids = (o) => {
  if (Array.isArray(o)) return o.map(narrowGrids);
  if (!o || typeof o !== "object") return o;
  const r = {};
  for (const k in o) r[k] = k === "tap_action" || k === "hold_action" ? o[k] : narrowGrids(o[k]); // a felugró ablakok tartalma marad
  if (r.type === "grid" && r.columns >= 3) r.columns = 2;
  if (r.type === "grid" && r.cards?.some((c) => c.type === "custom:washing-machine-card")) r.columns = 1; // két oszlopban betűnként törne a szöveg
  return r;
};

// Önálló rész: a saját állapota a nyitott oldal, a feloldott PIN-es oldal, a közvetlen címmel nyitott oldal, a Több panel mozgása és a zárási
// időzítők. A kerettel a host felületen át beszél (house-dashboard.js _pages). Nyilvános: current, toggleMore, armMoreTimeout, show,
// showUnlocked, applyDeepLink, title, armTimeout, reset, dispose.
/**
 * @typedef {object} PagesHost
 * @property {() => any} hass
 * @property {() => any} config  a keret beállítása (pages, guest, alarm, return_default)
 * @property {() => HTMLElement|null} frame
 * @property {(name: string) => string} icon
 * @property {() => number} countLightsOn
 * @property {() => boolean} isNarrow
 * @property {(page: any, opts?: any, pageOpts?: { len: number, verify: (code: string) => Promise<boolean | null> } | null) => void} askPin
 * @property {() => void} syncFloorPrecip
 * @property {() => void} closeFloors
 * @property {(grid: HTMLElement, cards: any[], key: string) => void} mountCards
 * @property {() => void} applyLogLink
 * @property {() => void} applyDeviceLink
 * @property {() => void} clearPageCards
 * @property {(text: string) => void} showToast
 */
export class Pages {
  /** @param {PagesHost} host */
  constructor(host) {
    this._host = host;
    this._current = null; // a nyitott oldal azonosítója
    this._unlocked = null; // a PIN-nel épp feloldott oldal (csak arra a megnyitásra szól)
    this._deepLink = null; // a közvetlen címmel (?oldal=) megnyitott oldal
    this._timer = null; // az oldal zárási ideje
    this._moreTimer = null; // a Több panel zárási ideje
    this._moreAnim = null;
  }

  // a nyitott oldal azonosítója (vagy null) – a keret többi része (elrendezés, háttér, csempék, állapotrajz) ebből tudja, hogy oldal takarja-e a házat
  current() { return this._current; }
  // a PIN-kérő sikeres feloldása után (popups.js) az oldal megnyílik
  showUnlocked(id) { this._unlocked = id; this.show(id); }
  // új beállításnál (house-dashboard.js setConfig) nincs nyitott oldal
  reset() { clearTimeout(this._timer); this._current = null; }
  // a keret leválásakor az időzítők leállnak
  dispose() { clearTimeout(this._timer); clearTimeout(this._moreTimer); }

  toggleMore(force) {
    const m = /** @type {HTMLElement} */ (this._host.frame().querySelector(".more")), on = force ?? !m.classList.contains("on"), was = m.classList.contains("on");
    const anim = on !== was && m.animate && !calm();
    if (on) {
      const g = this._host.hass()?.states[this._host.config().guest]?.state === "on";
      // a gomb csempe: az ikon körben (.mi), mellette a felirat (.ml, ha nem fér ki, „…”-tal végződik)
      const lab = (icon, text) => `<span class="mi">${this._host.icon(icon)}</span><span class="ml">${text}</span>`;
      const pgBtn = (x, cls = "") => { const [t, i] = this.title(x); return `<button data-pg="${escapeHtml(x.id)}" class="${cls}">${lab(i, escapeHtml(t))}${x.pin ? `<ha-icon class="lk" icon="mdi:lock-outline"></ha-icon>` : ""}</button>`; };
      const pgs = this._host.config().pages || [], bottom = pgs.filter((x) => x.bottom);
      const top = [
        ...pgs.filter((x) => !x.bottom).map((x) => pgBtn(x)),
        `<button data-tog="${this._host.config().guest}" class="${g ? "on" : ""}">${lab("mdi:account-group", "Vendég mód")}</button>`, // nincs „ · be” felirat: a bekapcsolt állapotot a gomb színe (.on) mutatja
        `<button data-act="wifi">${lab("mdi:wifi", "Vendég wifi")}</button>`,
        // a szám az égő lámpák száma
        ...(this._host.config().alarm ? [(() => { const lo = this._host.countLightsOn(); return `<button data-off class="${lo ? "" : "idle"}">${lab("mdi:lightbulb-group-off-outline", "Lámpák ki")}<span class="ct">${lo || ""}</span></button>`; })()] : []),
      ];
      // páratlan számú felső gombnál az utolsó kitölti a sort (styles.js: .more button … :nth-of-type(odd))
      m.innerHTML = [...top, ...(bottom.length ? [`<hr>`, ...bottom.map((x) => pgBtn(x, "wide"))] : [])].join("");
    }
    // a nyitott Több panel is bezárul érintés nélkül (mint a szobaablak és az oldal); különben a Földszintre való visszaváltás
    // után is takarná a ház jobb alsó részét
    if (on && !was) this.armMoreTimeout(true);
    else if (!on) clearTimeout(this._moreTimer);
    // a dokk „Több” gombja kijelölt, amíg a panel nyitva van (styles.js .db[data-more].on)
    this._host.frame().querySelector(".db[data-more]")?.classList.toggle("on", on);
    // a panel a „Több” gombból nő ki (jobb alsó sarok), a gombjai egymás után úsznak be; záráskor visszahúzódik
    if (!anim) { this._moreAnim?.cancel(); m.classList.toggle("on", on); return; }
    this._moreAnim?.cancel();
    const fx = [{ opacity: 0, transform: "translateY(16px) scale(.55)" }, { opacity: 1, transform: "none" }];
    m.style.transformOrigin = this._host.isNarrow() ? "85% 100%" : "92% 100%";
    // a mozgás idejére a panel üvege elmosás nélküli (.mv, a közös minta): a nyíló panel ne mossa el minden képkockán a hátteret
    const mv = (a) => { if (!a) return; m.classList.add("mv"); const end = () => { if (this._moreAnim === a) m.classList.remove("mv"); }; a.addEventListener("finish", end); a.addEventListener("cancel", end); };
    if (on) {
      m.classList.add("on");
      this._moreAnim = animate(m, fx, { duration: 480, easing: "cubic-bezier(.22,.9,.3,1.08)" });
      mv(this._moreAnim);
      [...m.querySelectorAll("button")].forEach((b, i) => animate(b, [{ opacity: 0, transform: "translateY(10px) scale(.94)" }, { opacity: 1, transform: "none" }],
        { duration: 380, delay: 90 + i * 40, easing: "cubic-bezier(.22,.61,.36,1)", fill: "backwards" }));
    } else {
      this._moreAnim = animate(m, fx.slice().reverse(), { duration: 220, easing: "cubic-bezier(.4,0,1,1)" });
      this._moreAnim.onfinish = () => m.classList.remove("on");
      mv(this._moreAnim);
    }
  }

  // a Több panel zárási ideje a return_default másodperc (alapból 60; ha a visszaváltás ki van kapcsolva, akkor is 60), így a nézet
  // visszaváltásával együtt zárul; a keret minden érintése, görgetése és billentyűleütése újraindítja (house-dashboard.js _idlePoke)
  armMoreTimeout(open = !!this._host.frame()?.querySelector(".more.on")) {
    clearTimeout(this._moreTimer);
    const s = +(this._host.config()?.return_default ?? 60);
    if (open) this._moreTimer = setTimeout(() => this.toggleMore(false), (s > 0 ? s : 60) * 1000);
  }

  // ---- oldalak (a Több lapról): a konfigurációban megadott HA-kártyák, a dashboard stílusában ----
  // a HA-ban ellenőrzött oldal-PIN hossza: a megjegyzett értékkel azonnal nyit (az első nyitáskor megvárja a választ), és minden nyitáskor a
  // háttérben frissíti; ha a HA nem válaszol és nincs megjegyzett hossz: null (rossz hosszú kérővel a jó kódot sem lehetne beírni)
  _pinLength() {
    const ask = this._askPin({}).then((r) => {
      const n = Number(r?.len);
      if (Number.isInteger(n) && n >= 4 && n <= 8) this._pinLen = n;
      return this._pinLen || null;
    });
    return this._pinLen ? Promise.resolve(this._pinLen) : ask;
  }

  // az ellenőrző szkript válasza; megszakadt kapcsolatnál vagy 8 mp némaság után null
  _askPin(data) {
    if (wsDown(this._host.hass())) return Promise.resolve(null);
    let t = 0;
    return Promise.race([callServiceResponse(this._host.hass(), "script", PIN_SCRIPT, data), new Promise((r) => { t = setTimeout(() => r(null), 8000); })])
      .finally(() => clearTimeout(t));
  }

  show(id) {
    const pg = this._host.frame().querySelector(".page"), b = pg.querySelector(".pg-b"), p = (this._host.config().pages || []).find((x) => x.id === id);
    if (p?.pin && this._unlocked !== id) { // PIN-nel védett oldal
      this.toggleMore(false);
      // "pin": true – a kódot a HA ellenőrzi (a szkript a secrets.yaml-ból veti össze, a kód nem jut le a böngészőbe), a hosszát is tőle tudjuk
      // (4 vagy 6 számjegy – a titok cseréje után a dashboardon nincs mit átállítani); szöveg – helyben (próbaoldal)
      const open = (len) => {
        this._host.askPin(p, null, p.pin === true ? { len, verify: (code) => this._askPin({ code }).then((r) => (r ? r.ok === true : null)) } : null);
        const pin = /** @type {any} */ ([...this._host.frame().querySelectorAll(".pin")].pop()); // a PIN-kérő megjegyzi, melyik oldalé (lásd applyDeepLink)
        if (pin) pin._pageId = id;
      };
      if (p.pin === true) this._pinLength().then((len) => (len ? open(len) : this._host.showToast("Az oldal most nem nyitható meg – nincs kapcsolat a Home Assistanttal")));
      else open();
      return;
    }
    if (!p || p.id !== this._unlocked) this._unlocked = null; // a feloldás csak arra a megnyitásra szól
    this._current = p ? id : null;
    if (!p && this._deepLink) { // a közvetlen címmel (?oldal=) megnyitott oldal bezárult: a paraméter kikerül a címből
      this._deepLink = null;
      try { const u = new URL(location.href); if (u.searchParams.has("oldal")) { u.searchParams.delete("oldal"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } } catch (e) { /* nem baj */ }
    }
    clearTimeout(this._timer);
    pg.classList.toggle("on", !!p);
    this._host.syncFloorPrecip();
    if (!p) { this._host.clearPageCards(); b.replaceChildren(); return; }
    this._host.closeFloors();
    pg.querySelector("h1").textContent = this.title(p)[0];
    b.scrollTop = 0;
    pg.classList.remove("sc");
    const grid = document.createElement("div");
    grid.className = "hac";
    // wide_columns: PC-n (széles keret) ennyi oszlop jelenik meg (pl. a Fűtés 6 termosztátja 3 × 2-ben, nem két 930 px-es lapos sorban)
    const cols = this._host.frame().classList.contains("wide") && p.wide_columns ? p.wide_columns : p.columns;
    if (cols) grid.style.setProperty("--cols", cols);
    b.replaceChildren(grid);
    this._host.mountCards(grid, this._host.frame().classList.contains("narrow") ? narrowGrids(p.cards || []) : p.cards || [], "page");
    this.armTimeout();
  }

  // Közvetlen cím egy oldalhoz: …/fooldal?oldal=<id> (pl. redonyok, futes – telefonról vagy a tablet előtöltő automatizmusából). Az eszközablak címe ?eszkoz=<entitás> (device-link.js). Paraméter nélküli címre visszatérve
  // az így megnyitott oldal bezárul (a kézzel megnyitottat nem zárja be).
  applyDeepLink() {
    if (!this._host.frame()) return;
    this._host.applyLogLink(); // ?naplo=<kamera>&esemeny=<id> – a telefonos kamera-értesítés koppintása (camera-link.js)
    this._host.applyDeviceLink(); // ?eszkoz=<entitás> – az eszközablak (device-link.js; pl. a mosógép „Kész a mosás” értesítése)
    const id = new URLSearchParams(location.search).get("oldal");
    if (id && (this._host.config().pages || []).some((p) => p.id === id)) { if (this._current !== id) this.show(id); this._deepLink = id; }
    else if (this._deepLink) {
      if (this._current === this._deepLink) this.show(null);
      // PIN-es oldalra mutató közvetlen cím: az oldal még nem nyílt meg, a PIN-kérője látszik. A paraméter nélküli címre visszalépve ez is bezárul, mint a
      // többi közvetlen címmel nyitott réteg.
      else for (const pin of /** @type {any} */ (this._host.frame().querySelectorAll(".pin"))) if (pin._pageId === this._deepLink && !pin._out) pin._close?.();
      this._deepLink = null;
    }
  }

  // az oldal címe és ikonja (state_title: egy entitás állapota szerint)
  title(p) {
    const st = p.state_title, v = st && this._host.hass()?.states[st.entity]?.state;
    const m = st ? st.map?.[v] || st.default : null;
    return m ? [m[0], m[1] || p.icon || "mdi:view-grid-outline"] : [p.title || p.id, p.icon || "mdi:view-grid-outline"];
  }

  armTimeout() {
    clearTimeout(this._timer);
    if (this._current) this._timer = setTimeout(() => this.show(null), 120000);
  }
}
