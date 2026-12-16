// house-dashboard-impl – a riasztó (Alarmo): a dokk gombja (állapot, visszaszámlálás), élesítés, kikapcsolás PIN-nel.
import { animate, pop } from "../common/animations.js";
import { escapeHtml } from "../common/data.js";
import { callService, callServiceResponse, wsDown } from "../common/ha-compat.js";
import { E as Ent } from "../common/model/entities.js";

// az élesítő ablak módonként élőben
// mutatja, mi lesz a most nyitott ajtókkal / ablakokkal. Az Alarmo beállítása (.storage/alarmo.storage, ellenőrizve): egy terület („Ház”);
// Távol: kilépés 60 mp, Éjszaka: 30 mp; a 13 nyitásérzékelő mindkét módban figyel, kilépési késleltetéssel (élesedés közben lehet nyitva, a kilépési idő
// végén dönt: ami akkor nyitva van, azzal az élesítés elmarad – „Nem élesedett – nyitva: … · Mégis”); Éjszaka módban az alábbi 7 kimaradhat (auto_bypass:
// ha az élesedés végén nyitva van, kikapcsolásig nem figyeli). A nem elérhető érzékelőt az Alarmo zártnak veszi (trigger_unavailable: false), az nem akadály.
// Az Alarmo átállításakor ezt a három állandót is igazítani kell (a hass-ban nem látszik)
const ALARM_NIGHT_SKIP = new Set([Ent.contactBalcony, Ent.contactHall,
  Ent.contactChildLeft, Ent.contactChildRight,
  Ent.contactGuest1, Ent.contactGuest2, Ent.contactStudy]);
const ALARM_EXIT_S = { away: 60, night: 30 };
// A kivételek összefoglalója: a háló és a gyerekszoba a földszinten van, mellettük az emelet minden nyitásérzékelője (common/data.js ROOMS).
const ALARM_NIGHT_RULE = "Nyitva hagyható: háló, gyerekszoba, emelet";
// a PIN-billentyűzet hossza a HA-tól: a szkript (scripts_titkos.yaml) a secrets.yaml riasztókódjának hosszát adja,
// a kódot nem – így kódcsere után a dashboardon nincs mit átállítani. A tablet megjegyzi (csak a számot), hogy újraindulás után is azonnal jó legyen
const PIN_LEN_SCRIPT = "dashboard_alarm_pin_length";
const PIN_LEN_KEY = "haz-render-card:alarmpinlen";
const validPinLen = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 4 && n <= 8 ? n : 0; };

// Önálló rész: a saját állapota a gomb utolsó állapota, a visszaszámlálás és az élesítési mód; a kerettel a host felületen beszél
// (house-dashboard.js _alarm). Nyilvános: render, toggle, arm, disarm, dispose.
/**
 * @typedef {object} AlarmControlHost
 * @property {() => any} hass
 * @property {() => any} config  a keret beállítása (alarm, alarm_pin_len – tartalék, ha a HA még nem mondta meg a kód hosszát)
 * @property {() => HTMLElement|null} frame  a keret eleme
 * @property {() => boolean} reducedMotion
 * @property {(text: string, undo?: () => any, label?: string) => void} showToast
 * @property {(name: string) => string} icon
 * @property {(el: any, from: any, done?: () => void) => void} popOut
 * @property {(el: any, from: any) => void} popIn
 * @property {(page: any, opts: any) => void} askPin
 */
export class AlarmControl {
  /** @param {AlarmControlHost} host */
  constructor(host) {
    this._host = host;
    this._lastState = undefined; // a gomb utoljára kirajzolt állapota (a váltás mozdulatához)
    this._countdown = null; // a visszaszámlálás időzítője
    this._progressKey = null;
    this._progressAnim = null;
    this._armingMode = null; // az utolsó élesítés módja (a kilépési idő végén megjelenő „Mégis” gombhoz)
    this._pinLenHa = 0; // a HA-tól kapott PIN-hossz (0 = még nem válaszolt)
    this._pinLenAt = 0; // az utolsó kérdés ideje (ms)
  }

  // a PIN hossza: a HA válasza, ha még nincs, a tablet által megjegyzett, végül a beállítás (alarm_pin_len, alapból 4)
  _pinLen() {
    if (this._pinLenHa) return this._pinLenHa;
    let stored = 0; try { stored = validPinLen(localStorage.getItem(PIN_LEN_KEY)); } catch (e) { /* privát mód */ }
    return stored || Math.min(8, Math.max(4, Math.round(+this._host.config().alarm_pin_len) || 4));
  }

  // a hossz frissítése a háttérben (betöltéskor és minden billentyűzet-nyitáskor; 10 mp-en belül nem kérdez újra). A billentyűzet nem várja meg:
  // riasztáskor azonnal nyílnia kell, a már ismert hosszal
  _refreshPinLen() {
    const hass = this._host.hass(), now = Date.now();
    if (!hass || now - this._pinLenAt < 10000) return;
    this._pinLenAt = now;
    callServiceResponse(hass, "script", PIN_LEN_SCRIPT, {}).then((r) => {
      const n = validPinLen(/** @type {{ len?: unknown } | null} */ (r)?.len);
      if (!n) return; // a szkript nincs meg / nem válaszolt: marad a régi
      this._pinLenHa = n;
      try { localStorage.setItem(PIN_LEN_KEY, String(n)); } catch (e) { /* privát mód: csak ebben a betöltésben él */ }
    });
  }

  // a keret leválásakor a visszaszámlálás leáll
  dispose() { clearInterval(this._countdown); this._countdown = null; }

  // ---- riasztó (Alarmo) ----
  // a hátralévő késleltetés (mp) és a teljes hossza – élesedéskor a kilépési, belépéskor a belépési idő
  _delayLeft(s) {
    const d = +s?.attributes.delay || 0;
    if (!d) return null;
    const el = (Date.now() - /** @type {any} */ (new Date(s.last_changed))) / 1000;
    return { d, el: Math.min(d, Math.max(0, el)), left: Math.max(0, Math.ceil(d - el)) };
  }

  // a dokk gombja: az ikon, a felirat és a szín az állapot szerint változik; élesedés és belépés alatt másodpercenként visszaszámlál, a
  // lencse pedig kitöltődik, illetve fogy
  render() {
    const s = this._host.hass()?.states[this._host.config().alarm], b = this._host.frame()?.querySelector(".db.alarm");
    if (!b) return;
    if (!this._pinLenAt) this._refreshPinLen(); // az első rajzoláskor (a billentyűzet első nyitása előtt) megkérdezi a PIN hosszát
    const v = s?.state, prev = this._lastState;
    this._lastState = v;
    const M = {
      disarmed: ["mdi:shield-off-outline", "Riasztó", ""],
      arming: ["mdi:shield-sync-outline", "Élesedik", "arming"],
      // élesítve a felirat mindig „Riasztó” – a módot az ikon (lakat / hold …) és a lencse színe mutatja
      armed_away: ["mdi:shield-lock", "Riasztó", "on"],
      armed_night: ["mdi:shield-moon", "Riasztó", "on nt"],
      armed_home: ["mdi:shield-home", "Riasztó", "on"],
      armed_vacation: ["mdi:shield-airplane", "Riasztó", "on"],
      armed_custom_bypass: ["mdi:shield-half-full", "Riasztó", "on"], // a HA többi szabványos állapota is (az Alarmo most nem használja)
      disarming: ["mdi:shield-sync-outline", "Kikapcsol", "arming"],
      pending: ["mdi:shield-alert-outline", "Kapcsold ki", "pend"],
      triggered: ["mdi:shield-alert", "RIASZTÁS", "trig"],
    };
    const [ic, lbl, cls] = M[v] || ["mdi:shield-off", "Riasztó", "idle"];
    const gi = b.querySelector(":scope > ha-icon"), old = gi.getAttribute("icon"), changed = prev && prev !== v;
    b.className = `db alarm${cls ? ` ${cls}` : ""}`;
    if (old !== ic) {
      if (changed && !this._host.reducedMotion()) { this._animate(b, prev, v); setTimeout(() => gi.setAttribute("icon", ic), 230); }
      else gi.setAttribute("icon", ic);
    }
    // élesítve (és élesedés közben) kis „Éles” címke az ikon sarkában
    // (a felirat mindig „Riasztó”). Megjelenéskor felpattan (pop), a régi kinézetben rejtve (styles.js)
    const md = b.querySelector(".md");
    if (md) {
      // a mód neve helyett „Éles” – a módot az ikon (lakat / hold) és a szín (arany / kék) mutatja.
      // Élesedés közben nincs címke (még nem éles; a felirat „Élesedik · N”)
      const t = v?.startsWith("armed_") ? "Éles" : "";
      if (md.textContent !== t) {
        const was = md.textContent;
        md.textContent = t;
        if (t && !was) setTimeout(() => pop(md), changed ? 520 : 0); // élesedéskor, az ikon „bekattanása” után
      }
    }
    // telefonon (keskeny dokk, 55–61 px-es gomb) a „Kapcsold ki · 41” / „Élesedik · 55” levágódott („Kapcs…”) – ott csak a hátralévő
    // idő („41 mp”); az állapotot a gomb színe, ikonja és a lencse mutatja, belépéskor a PIN-ablak címe is. A „RIASZTÁS” sem fért ki: ott „Riasztás”.
    const lbEl = b.querySelector(".lb"), tick = () => {
      const l = this._delayLeft(s), cd = l && (v === "arming" || v === "pending"), nw = this._host.frame()?.classList.contains("narrow");
      lbEl.textContent = cd ? (nw ? `${l.left} mp` : `${lbl} · ${l.left}`) : nw && v === "triggered" ? "Riasztás" : lbl;
    };
    tick();
    clearInterval(this._countdown);
    this._countdown = v === "arming" || v === "pending" ? setInterval(tick, 1000) : null;
    // a lencse kitöltése: élesedéskor 0 → 1 (a kilépési idő alatt), belépéskor 1 → 0 (ennyi idő van még a kikapcsolásra)
    const pg = b.querySelector(".pg"), key = `${v}|${s?.last_changed}`;
    if ((v === "arming" || v === "pending") && this._progressKey !== key) {
      this._progressKey = key;
      this._progressAnim?.cancel();
      const l = this._delayLeft(s);
      if (l && pg.animate) {
        const f = l.el / l.d, [x0, x1] = v === "arming" ? [f, 1] : [1 - f, 0];
        this._progressAnim = pg.animate(/* valós idejű visszaszámlálás: szándékosan nem a közös animate() (a sebesség-szorzó elrontaná) */ [{ transform: `scaleX(${x0})` }, { transform: `scaleX(${x1})` }], { duration: Math.max(0, (l.d - l.el) * 1000), easing: "linear", fill: "forwards" });
      }
    } else if (v !== "arming" && v !== "pending") { this._progressKey = null; this._progressAnim?.cancel(); this._progressAnim = null; }
    // az élesítés követése a kilépési idő végéig. Az Alarmo a nyitva maradt, de kilépési késleltetéses ajtót / ablakot (itt
    // mindegyik ilyen) az élesedés alatt eltűri, és csak a 30 / 60 mp végén esik vissza „disarmed”-re, open_sensors-szal – ilyenkor a dashboard nem vált
    // szó nélkül vissza „Riasztó”-ra: arming → disarmed nyitott érzékelőkkel = „Nem élesedett – nyitva: … · Mégis”.
    // (Kikapcsoláskor – PIN, telefon – az Alarmo törli az open_sensors-t, így az nem számít sikertelen élesítésnek.)
    if (v === "arming" && s.attributes.arm_mode) this._armingMode = String(s.attributes.arm_mode).replace(/^armed_/, "");
    if (changed && prev === "arming" && v === "disarmed") {
      const op = Object.keys(s.attributes.open_sensors || {});
      if (op.length) this._armFailed(op, this._armingMode || "away");
    }
    // belépéskor és riasztáskor a tablet felébred (Fully képernyővédő), és magától feljön a PIN-billentyűzet; kikapcsoláskor (bárhonnan)
    // bezárul
    const pin = /** @type {any} */ (this._host.frame().querySelector(".pin.alp"));
    if (changed) {
      if (v === "pending" || v === "triggered") {
        try { window.fully?.stopScreensaver?.(); window.fully?.turnScreenOn?.(); } catch (e) { /* nincs Fully */ }
        if (!pin) this.disarm();
        else { pin.classList.add("urg"); pin.classList.toggle("trig", v === "triggered"); pin._title?.(v === "triggered" ? "RIASZTÁS" : "Kapcsold ki a riasztót", v === "triggered" ? "mdi:shield-alert" : "mdi:shield-alert-outline"); }
      } else if (pin && !pin.classList.contains("ok") && !pin.classList.contains("busy") && (v === "disarmed" || !(v === "arming" || v?.startsWith("armed")))) pin._close();
    }
  }

  // állapotváltás a dokk gombján (az ikoncsere a hívónál történik, 230 ms-nál, az ikon legkisebb méreténél)
  _animate(b, from, to) {
    const gi = b.querySelector(":scope > ha-icon"), E = "cubic-bezier(.45,0,.35,1)";
    const swap = [{ transform: "none" }, { transform: "scale(.55) rotate(-18deg)", opacity: .4, offset: .33 }, { transform: "scale(1.25) rotate(6deg)", opacity: 1, offset: .66 }, { transform: "none" }];
    if (!to) return; // a riasztó entitása eltűnt
    if (to.startsWith("armed")) {
      // élesedett: a pajzs „bekattan”, fénycsík fut végig a lencsén, gyűrű és szikrák indulnak az ikon közepéből
      animate(gi, swap, { duration: 760, easing: E });
      animate(b.querySelector(".ap .sh"), [{ transform: "translateX(-120%) skewX(-20deg)", opacity: 0 }, { opacity: 1, offset: .3 }, { transform: "translateX(240%) skewX(-20deg)", opacity: 0 }],
        { duration: 900, delay: 260, easing: E });
      const cx = gi.offsetLeft + gi.offsetWidth / 2, cy = gi.offsetTop + gi.offsetHeight / 2;
      const rp = document.createElement("i");
      rp.className = "rp"; rp.style.top = `${cy}px`; b.appendChild(rp);
      animate(rp, [{ transform: "scale(.5)", opacity: .9 }, { transform: "scale(2.3)", opacity: 0 }], { duration: 800, delay: 240, easing: "cubic-bezier(.2,.7,.3,1)", fill: "backwards" }).onfinish = () => rp.remove();
      for (let i = 0; i < 10; i++) {
        const k = document.createElement("i"), a = (i / 10) * Math.PI * 2 + Math.random() * .5, r = 22 + Math.random() * 14;
        k.className = "spk"; k.style.left = `${cx}px`; k.style.top = `${cy}px`; b.appendChild(k);
        animate(k, [{ transform: "translate(0, 0) scale(.4)", opacity: 0 }, { opacity: 1, offset: .15 },
          { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(1)`, opacity: .9, offset: .6 },
          { transform: `translate(${Math.cos(a) * r * 1.25}px, ${Math.sin(a) * r * 1.25 + 6}px) scale(.2)`, opacity: 0 }],
          { duration: 620 + Math.random() * 90, delay: 300, easing: E, fill: "backwards" }).onfinish = () => k.remove();
      }
      navigator.vibrate?.(25);
    } else if (to === "disarmed") {
      // kikapcsolva: „kinyíló lakat” – az ikon felbillen, majd visszalendül
      animate(gi, [{ transform: "none" }, { transform: "translateY(-6px) rotate(-16deg) scale(.8)", opacity: .5, offset: .33 },
        { transform: "translateY(2px) rotate(8deg) scale(1.08)", opacity: 1, offset: .62 }, { transform: "rotate(-3deg)", offset: .82 }, { transform: "none" }], { duration: 820, easing: E });
    } else if (to === "arming") animate(gi, swap, { duration: 700, easing: E });
    else if (to === "pending" || to === "triggered") {
      animate(gi, [{ transform: "none" }, { transform: "scale(.6)", offset: .3 }, { transform: "scale(1.35)", offset: .6 }, { transform: "none" }], { duration: 600, easing: "cubic-bezier(.3,1.5,.5,1)" });
      animate(b, [{ transform: "none" }, { transform: "translateX(-5px)", offset: .2 }, { transform: "translateX(5px)", offset: .4 }, { transform: "translateX(-3px)", offset: .6 }, { transform: "translateX(2px)", offset: .8 }, { transform: "none" }],
        { duration: 500, easing: "ease-out" });
    }
  }

  toggle() {
    const s = this._host.hass()?.states[this._host.config().alarm];
    if (!s || s.state === "unavailable") { this._host.showToast("A riasztó nem elérhető"); return; }
    if (s.state === "disarmed") this._armDialog(); else this.disarm();
  }

  // élesítés: mód választása (kód nélkül). a fejléc a nyitott ajtókat / ablakokat sorolja (vagy „Minden ajtó és ablak zárva”), módonként a kilépési idő és
  // az ítélet: Távol – nyitottnál „Mindent csukj be”, különben „Mindenki elmegy”; Éjszaka – „Csukd be: …” (ami miatt nem élesedne) és „Kimarad: …” (amit nem
  // fog figyelni), különben a szabály. Az ablak nyitva létekor másodpercenként frissül (a keret állapotrajzán kívül: ott a hass a figyelő Proxy, az összes
  // állapot olvasása minden frissítéskor teljes rajzot indítana); csak változáskor ír, a sorok nem zsugorodnak
  _armDialog() {
    const h = this._host.hass(), btn = this._host.frame().querySelector(".db.alarm");
    /** @type {any} */ (this._host.frame().querySelector(".pin"))?._close?.(true);
    this._host.frame().querySelector(".pin")?.remove();
    const ids = Object.values(h.states).filter((x) => x.entity_id.startsWith("binary_sensor.") && x.entity_id.endsWith("_contact") &&
      ["door", "window", "opening", "garage_door"].includes(x.attributes.device_class)).map((x) => x.entity_id);
    const el = /** @type {any} */ (document.createElement("div"));
    el.className = "pin al";
    const tm = (m) => `<em class="tm">${this._host.icon("mdi:timer-outline")}${ALARM_EXIT_S[m]} mp</em>`;
    el.innerHTML = `<div class="pin-b"><button class="pin-x" data-am="x" title="Bezárás">${this._host.icon("mdi:close")}</button><div class="pin-h">${this._host.icon("mdi:shield-home")}<b>Riasztó élesítése</b>` +
      `<div class="al-st"></div></div><div class="al-m"><button data-am="away"><span class="ai">${this._host.icon("mdi:shield-lock")}</span><b>Távol</b>${tm("away")}<span class="ad"></span><i class="sh"></i></button>` +
      `<button data-am="night"><span class="ai">${this._host.icon("mdi:shield-moon")}</span><b>Éjszaka</b>${tm("night")}<span class="ad"></span><i class="sh"></i></button></div></div>`;
    const [adA, adN] = el.querySelectorAll(".ad");
    const fill = () => {
      const st = this._host.hass()?.states || {}, open = ids.filter((e) => st[e]?.state === "on"), na = ids.filter((e) => ["unavailable", "unknown"].includes(st[e]?.state));
      const key = `${open.join()}|${na.join()}`;
      if (key === el._key) return;
      const first = el._key == null;
      el._key = key;
      const nm = (e) => escapeHtml(this._sensorName(e)), list = (a) => (a.length > 2 ? `${a.slice(0, 2).map(nm).join(", ")} +${a.length - 2}` : a.map(nm).join(", "));
      const vd = (k, ic, t, title) => `<em class="vd ${k}" title="${escapeHtml(title)}">${this._host.icon(ic)}${t}</em>`;
      const block = (m) => `Ha az élesedés végéig (${ALARM_EXIT_S[m]} mp) nyitva marad, a riasztó nem élesedik`;
      const nb = open.filter((e) => !ALARM_NIGHT_SKIP.has(e)), ns = open.filter((e) => ALARM_NIGHT_SKIP.has(e));
      el.querySelector(".al-st").innerHTML = (open.length ? `<small class="wn">${this._host.icon("mdi:window-open-variant")}Nyitva: ${open.map(nm).join(", ")}</small>`
        : `<small class="ok">${this._host.icon("mdi:check-circle-outline")}Minden ajtó és ablak zárva</small>`) +
        (na.length ? `<small class="na">${this._host.icon("mdi:help-circle-outline")}Nem elérhető: ${list(na)}</small>` : "");
      const set = (ad, html) => {
        if (ad._html === html) return;
        if (!first) ad.style.minHeight = `${ad.offsetHeight}px`; // frissítéskor nem zsugorodik: a gomb ne ugorjon el az ujj alól
        ad._html = html; ad.innerHTML = html;
        if (!first) ad.querySelectorAll(".vd").forEach((x) => pop(x));
      };
      set(adA, open.length ? vd("bl", "mdi:alert-circle-outline", "Mindent csukj be", block("away")) : "Mindenki elmegy");
      set(adN, (nb.length ? vd("bl", "mdi:alert-circle-outline", `Csukd be: ${list(nb)}`, block("night")) : "") +
        (ns.length ? vd("sk", "mdi:eye-off-outline", `Kimarad: ${list(ns)}`, "Ha az élesedés végén még nyitva van, kikapcsolásig nem figyeli – akkor sem, ha közben becsukod") : "") || ALARM_NIGHT_RULE);
    };
    fill();
    const live = setInterval(() => { if (!el.isConnected) { clearInterval(live); return; } if (!el._picked && !el._out) fill(); }, 1000);
    const close = (instant) => { clearTimeout(idle); clearInterval(live); if (instant) el.remove(); else this._host.popOut(el, btn); };
    el._close = close;
    const idle = setTimeout(close, 30000);
    el.addEventListener("click", (/** @type {any} */ ev) => {
      if (ev.target === el) { close(); return; }
      const t = ev.target.closest("[data-am]"), m = t?.dataset.am;
      if (!m || el._out || el._picked) return; // a választás után (a 300 ms-os mozdulat alatt) a második koppintás már nem számít
      if (m === "x") { close(); return; }
      el._picked = true;
      // a választott mód felvillan (fénycsík, az ikon felpattan), a panel visszahúzódik a gombba, és ott indul az élesedés
      t.classList.add("pick");
      if (!this._host.reducedMotion()) {
        animate(t.querySelector(".sh"), [{ transform: "translateX(-120%) skewX(-20deg)", opacity: 0 }, { opacity: 1, offset: .3 }, { transform: "translateX(260%) skewX(-20deg)", opacity: 0 }], { duration: 520, easing: "ease-out" });
        animate(t.querySelector(".ai"), [{ transform: "none" }, { transform: "scale(1.18) rotate(-6deg)", offset: .5 }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.5,.5,1)" });
        el.querySelectorAll(`.al-m button:not([data-am="${m}"])`).forEach((x) => animate(x, [{ opacity: 1 }, { opacity: .3 }], { duration: 200, fill: "forwards" }));
      }
      clearTimeout(idle); clearInterval(live);
      setTimeout(() => this._host.popOut(el, btn, () => this.arm(m)), this._host.reducedMotion() ? 0 : 300);
    });
    this._host.frame().appendChild(el);
    this._host.popIn(el, btn);
  }

  _sensorName(e) {
    return (this._host.hass().states[e]?.attributes.friendly_name || e).replace(/ nyitásérzékelő/i, "").replace(/ (Ajtó|Ablak)$/, "");
  }

  async arm(mode, force = false) {
    const e = this._host.config().alarm, nm = mode === "night" ? "Éjszaka" : "Távol";
    // a hívás előtti állapot. Egy korábbi sikertelen kísérlet után a „disarmed” állapotban bent marad az open_sensors – ez nem
    // számít (különben az első körben „Nem élesedett – nyitva: …” lenne belőle, miközben az Alarmo már élesedik); csak a hívás után frissült állapot
    const before = this._host.hass().states[e], fresh = (s) => !!s && s !== before && !(before && s.last_updated && s.last_updated === before.last_updated);
    this._armingMode = mode; // a kilépési idő végi visszaesés „Mégis” gombjához (az élesedő állapot arm_mode-ja felülírja)
    if (!(await callService(this._host.hass(), "alarmo", "arm", { entity_id: e, mode, ...(force ? { force: true } : {}) }, undefined,
      (err) => this._host.showToast(`Élesítés sikertelen: ${err?.message || "hiba"}`)))) return;
    // fix 1,2 mp helyett legfeljebb 4 mp-ig vár, amíg az Alarmo elindul (arming / armed_*) vagy jelzi a nyitott érzékelőket
    // a 4 mp faliórával mérve (40 × 100 ms helyett: terhelt böngészőben az időzítők a hosszú képkockák között futnak, így a
    // várakozás perceken át is tarthatott); a késve érkező élesedést és a kilépési idő végi visszaesést a gomb állapotrajza követi
    let s;
    for (const t0 = Date.now(); ;) {
      s = this._host.hass().states[e];
      if ((fresh(s) && (s.state !== "disarmed" || Object.keys(s.attributes.open_sensors || {}).length)) || Date.now() - t0 > 4000) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (s?.state === "disarmed") {
      // Azonnali elutasítás (kilépési késleltetés nélküli érzékelő, pl. szabotázs): friss open_sensors. Ha az Alarmo nem írt új állapotot (ugyanazok az
      // érzékelők, mint az előző kísérletnél – a HA ilyenkor nem jelez változást), a régiek közül csak a most is nyitottak vagy nem elérhetők számítanak.
      const op = Object.keys(s.attributes.open_sensors || {}).filter((x) => fresh(s) || ["on", "unavailable"].includes(this._host.hass().states[x]?.state));
      if (op.length) { this._armFailed(op, mode); return; }
      // nincs válasz 4 mp alatt: az élesedést (és a kilépési idő végi esetleges visszaesést) a gomb állapotrajza követi tovább
      this._host.showToast(`Riasztó: ${nm} – az élesítés elküldve, a riasztó még nem válaszolt`);
      return;
    }
    if (wsDown(this._host.hass()) || !fresh(s) || ["unknown", "unavailable"].includes(s?.state)) {
      this._host.showToast("A riasztó állapota nem ellenőrizhető. Ellenőrizd az élesítést.");
      return;
    }
    if (s.state === "arming") {
      const delay = Number(s.attributes.delay);
      this._host.showToast("Élesítés folyamatban" + (delay > 0 ? " · " + delay + " mp" : ""));
      return;
    }
    if (s.state !== "armed_" + mode) {
      this._host.showToast(s.state === "triggered" ? "A riasztó bejelzett" : "A riasztó nem a kért módot igazolta vissza.");
      return;
    }
    const by = (s?.attributes.bypassed_sensors || []).map((x) => this._sensorName(x));
    this._host.showToast(`Riasztó: ${nm}${by.length ? ` · kihagyva: ${by.join(", ")}` : ""}`);
  }

  // sikertelen élesítés (azonnal, vagy a kilépési idő végén): a gomb megrázkódik, rezgés, buborék a nyitva maradt érzékelőkkel és
  // a „Mégis” gombbal (force: a nyitottakat kihagyva élesít)
  _armFailed(sensors, mode) {
    const op = sensors.map((x) => this._sensorName(x)), b = this._host.frame()?.querySelector(".db.alarm");
    if (!this._host.frame()) return;
    if (b && !this._host.reducedMotion()) animate(b, [{ transform: "none" }, { transform: "translateX(-6px)", offset: .2 }, { transform: "translateX(6px)", offset: .4 }, { transform: "translateX(-4px)", offset: .6 }, { transform: "translateX(3px)", offset: .8 }, { transform: "none" }], { duration: 480 });
    navigator.vibrate?.([40, 60, 40]);
    this._host.showToast(`Nem élesedett – nyitva: ${op.join(", ") || "?"}`, () => this.arm(mode, true), "Mégis");
  }

  // kikapcsolás: PIN-billentyűzet; a kódot az Alarmo ellenőrzi (a dashboard csak a hosszát ismeri). Belépéskor élő visszaszámlálás látszik a
  // feliratban.
  disarm() {
    this._refreshPinLen();
    const e = this._host.config().alarm, v = this._host.hass()?.states[e]?.state, urg = v === "pending" || v === "triggered";
    this._host.askPin(null, {
      title: v === "triggered" ? "RIASZTÁS" : v === "pending" ? "Kapcsold ki a riasztót" : "Riasztó kikapcsolása",
      sub: "Add meg a riasztó PIN-kódját", icon: v === "triggered" ? "mdi:shield-alert" : urg ? "mdi:shield-alert-outline" : "mdi:shield-lock-outline",
      okIcon: "mdi:shield-check", from: this._host.frame().querySelector(".db.alarm"),
      cls: `alp${urg ? " urg" : ""}${v === "triggered" ? " trig" : ""}`, len: this._pinLen(),
      sticky: () => ["pending", "triggered"].includes(this._host.hass()?.states[e]?.state),
      live: () => {
        const s = this._host.hass()?.states[e], l = this._delayLeft(s);
        if (s?.state === "pending" && l) return `${l.left} mp múlva riaszt – add meg a PIN-kódot`;
        if (s?.state === "arming" && l) return `Élesedik ${l.left} mp múlva – a kóddal visszavonod`;
        if (s?.state === "triggered") return "A riasztó bejelzett – add meg a PIN-kódot";
        return null;
      },
      verify: async (code) => {
        // null: nem derült ki, jó-e a kód (a hívás nem ment el, vagy közben megszakadt a kapcsolat) – ne „Hibás PIN” legyen a felirat
        if (wsDown(this._host.hass()) || !(await callService(this._host.hass(), "alarmo", "disarm", { entity_id: e, code }))) return null;
        // az Alarmo hibás kódnál nem dob hibát, csak nem kapcsol ki – az állapotra várunk (4 mp: terhelt HA-n se legyen téves „Hibás PIN”)
        for (let i = 0; i < 40; i++) { if (this._host.hass().states[e]?.state === "disarmed") return true; await new Promise((r) => setTimeout(r, 100)); }
        return wsDown(this._host.hass()) ? null : false;
      },
      ok: () => this._host.showToast("Riasztó kikapcsolva"),
    });
  }
}
