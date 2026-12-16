import { HouseCard } from "../common/core/card.js";
import { escapeHtml, agoText } from "../common/core/format.js";
import { defineElement, handleAction } from "../common/ha-compat.js";
import { iconSvg, ICON_CSS } from "../common/icons.js";
import { play, pop, calm, EASE, FX_CSS, bindTapFx } from "../common/animations.js";
import { MARQUEE_CSS, fitMarquee } from "../common/marquee.js";
import { adoptSharedStyles, DESIGN_TOKENS_CSS } from "../common/design.js";

// =====================================================================================================================
// house-person-card – a fejléc személy-jelzői a 2026-os dizájnban: élő arckép körben, a kereten a telefon
// töltöttsége; távol a kör üvegkapszulává nyúlik, és a kép mellett megjelenik, hol van az illető és mióta.
// Saját kártya (nem mushroom-chips-card + card_mod sablon). A jelzések jelentése:
//   - a keret íve = a telefon töltöttsége (zöld > 50 %, sárga > 20 %, alatta piros); a töltés kezdetekor „lélegzik”, 15 % alatt villan
//   - távol: az arckép szürke és halvány, az ív halványabb; a kapszulában a település és az idő („Mintaváros / 2 órája”)
//   - hazaérkezés után 5 percig a kapszulában „Hazaért”, a körből zöld hullám fut ki
//   - jelvény a jobb alsó sarokban, az első igaz: vezet > fut > biciklizik > sétál > fókusz mód > fülhallgató
// Mozgás (a közös animációs modul szabályai szerint: csak transform / opacity, egyszeri lefutás, nyugalomban semmi nem mozog):
//   - a kapszula nyílása / csukódása: az üveg balra kinő a körből, a szöveg beúszik; a mellette álló jelzőt eltolja (az a régi
//     helyéről csúszik az újra). A mozgás idejére az üveg elmosás nélküli (mint az ablakváltásnál), utána visszakapja.
//     a kinövés eltolással (transform) megy, nem clip-path-szal: a teljes kapszula-üveg (.bg) a kerek vágódobozában (.bgc, csak mozgás
//     közben overflow: hidden) jobbról balra csúszik be / ki – a bal vége a saját lekerekítése, a jobb végét a doboz kerekíti
//   - távol: az arckép szürkére vált – a színes és a szürke kép átúszik egymásba (átlátszóság), a filter nem animál
//   - koppintásra fényhullám (a közös bindTapFx,)
//   - a hullám, a „lélegzés” és a villanás az állapot változásakor néhányszor lefut, utána megáll
//   - a ki nem férő településnév fut, ugyanúgy, mint a fejléc chipjeinek szövege (common/marquee.js)
// Beállítás:
//   type: custom:house-person-card
//   size?: 58                       a kör átmérője (px)
//   persons:
//     - entity: person.valaki
//       device: valaki_iphone       a HA Companion érzékelőinek előtagja (sensor.<device>_battery_level, _battery_state, _activity,
//                                   _audio_output, _geocoded_location; binary_sensor.<device>_focus) – elhagyható, akkor nincs ív / jelvény
//       tap_action?, hold_action?   a HA műveletformátuma (alap: more-info a személyre)
// A keret (dashboard/header.js measureEdge) a jobb szél távolságát a legszélső kör (.hb) helyéből méri – az osztálynév ezért marad.
// =====================================================================================================================

const HOLD_MS = 500;
const ARRIVED_MIN = 5; // hazaérkezés után ennyi percig „Hazaért”
const OPEN_MS = 420, CLOSE_MS = 320;
// jelvények: Solar-ikon és szín
const BADGES = {
  car: ["car", "#6fa8dc"], run: ["running-2", "#f5a784"], bike: ["bicycling", "#edb97f"], walk: ["walking", "#7fb8ae"],
  moon: ["moon", "#a99bd6"], head: ["headphones-round", "#7ec4e6"],
};
const ACTIVITY_BADGE = { Automotive: "car", Running: "run", Cycling: "bike", Walking: "walk" };

export class HousePersonCard extends HouseCard {
  setConfig(c) {
    if (!c || !Array.isArray(c.persons) || !c.persons.length) throw new Error("house-person-card: a persons lista kötelező");
    for (const p of c.persons) if (!p?.entity) throw new Error("house-person-card: minden személyhez kell entity");
    this._c = { size: 58, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this._built = false;
    this._seen = []; // személyenként az utoljára kirajzolt állapot
    this._moving = []; // személyenként a futó nyitás / csukás (megszakítható)
    if (this._hass) this._render();
  }

  set hass(h) {
    this._hass = h;
    this._render();
  }

  getCardSize() { return 1; }

  static get observedAttributes() { return ["compact"]; }

  attributeChangedCallback() { this._refit(); } // a telefonos méretben más a felirat szélessége: a futószöveg újramérése

  connectedCallback() {
    super.connectedCallback();
    // az „X perce / X órája” felirat állapotváltozás nélkül is öregszik: fél percenként újraszámoljuk (a rajz csak változáskor íródik)
    this._tick = setInterval(() => this._render(), 30000);
    document.fonts?.ready.then(() => this._refit()); // az Inter betöltése után a szövegszélességek változnak
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._tick);
    clearTimeout(this._holdTimer);
  }

  // egy személy állapota az entitásokból
  _state(p) {
    const st = (e) => this._hass.states[e], val = (e) => st(e)?.state;
    const person = st(p.entity), d = p.device;
    const home = person?.state === "home";
    const mins = person ? Math.max(0, Math.floor((Date.now() - new Date(person.last_changed).getTime()) / 60000)) : 0;
    const level = d ? parseInt(val(`sensor.${d}_battery_level`), 10) : NaN;
    const battery = Number.isFinite(level) ? Math.max(0, Math.min(100, level)) : null;
    const charging = d ? ["Charging", "Full"].includes(val(`sensor.${d}_battery_state`)) : false;
    const audio = String((d && val(`sensor.${d}_audio_output`)) || "").toLowerCase();
    const badge = !d ? "" : ACTIVITY_BADGE[val(`sensor.${d}_activity`)]
      || (val(`binary_sensor.${d}_focus`) === "on" ? "moon" : audio.includes("airpods") || audio.includes("headphone") ? "head" : "");
    const arrived = home && mins < ARRIVED_MIN;
    const city = (d && st(`sensor.${d}_geocoded_location`)?.attributes?.Locality) || "Távol";
    return {
      home, arrived, battery, charging, badge,
      low: battery != null && battery <= 15,
      open: !home || arrived, // a kapszula nyitva: távol, vagy épp hazaért
      title: arrived ? "Hazaért" : home ? "" : city,
      sub: home && !arrived ? "" : agoText(mins),
      picture: person?.attributes?.entity_picture || "",
      name: person?.attributes?.friendly_name || p.entity,
      ring: battery == null ? "" : battery > 50 ? "#8cc59a" : battery > 20 ? "#f2b84b" : "#ef6b5e",
    };
  }

  _build() {
    this._built = true;
    const size = +this._c.size || 58, r = size / 2 - 2.5, len = 2 * Math.PI * r;
    this._ringLength = len;
    this.shadowRoot.innerHTML = `<style>
      ${ICON_CSS}${MARQUEE_CSS}${FX_CSS}
      :host { display: block; font-family: var(--house-font, inherit); font-variant-numeric: tabular-nums; }
      :host { ${DESIGN_TOKENS_CSS} } /* a közös értékek akkor is, ha a kártya a kereten kívül áll (a keretben öröklődnek) */
      .row { display: flex; align-items: flex-start; gap: 10px; --size: ${size}px; }
      .p { position: relative; flex: none; display: flex; align-items: center; height: var(--size); border-radius: calc(var(--size) / 2); cursor: pointer;
        -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none; transition: transform .12s ease-out; }
      .p:active { transform: scale(.96); }
      .p.open { padding-left: 16px; gap: 10px; }
      /* az üveg: zárva a kör korongja, nyitva a kapszula (ugyanaz a réteg nő ki balra); a vágódoboz (.bgc) csak mozgás közben vág (lásd _open / _close) */
      .bgc { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
      .p.mv .bgc { overflow: hidden; }
      /* az üveg ugyanaz, mint a csengőé (dashboard/styles.js .hb: --glass-bg – a sötétsége a nap állásától függ –, --glass-blur,
         fénycsík + lebegő árnyék) */
      .bg { position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
        background: var(--glass-bg, rgba(16,20,28,.55)); -webkit-backdrop-filter: var(--glass-blur, blur(22px) saturate(160%)); backdrop-filter: var(--glass-blur, blur(22px) saturate(160%));
        box-shadow: var(--d-hl, inset 0 1px 0 rgba(255,255,255,.10)), var(--d-glass-sh, 0 6px 18px rgba(0,0,0,.3)); }
      /* mozgás közben elmosás nélkül, sötétebb üveggel (az elmosott réteg minden képkockán újrafestene) – a közös .mv minta */
      .p.mv .bg { -webkit-backdrop-filter: none; backdrop-filter: none; background: var(--d-moving-bg, rgba(18,22,28,.86)); will-change: transform; }
      .p.mv { will-change: transform; }
      .tx { position: relative; display: none; flex-direction: column; gap: 3px; line-height: 1; text-align: right; white-space: nowrap; color: #fff; }
      .p.open .tx { display: flex; }
      .tx b { display: block; max-width: 132px; padding: 1px 0; margin: -1px 0; font-size: 14px; font-weight: 600; } /* hosszú településnév: futószöveg (common/marquee.js) */
      .tx small { font-size: 12px; color: var(--d-t2, rgba(255,255,255,.72)); } /* .65 → a közös másodlagos szín */
      .p.arr .tx b { color: #a3d1ae; }
      /* tükrözött mód (mirror – a keret bal oszlopában, az óra alatt): a kapszula jobbra nyílik, a szöveg a kép jobb oldalán */
      :host([mirror]) .p { flex-direction: row-reverse; }
      :host([mirror]) .p.open { padding-left: 0; padding-right: 16px; }
      :host([mirror]) .tx { text-align: left; }
      /* a kör: töltöttség-ív (halvány teljes pálya + lekerekített végű ív), benne az arckép; a .hb nevet a keret szélmérése keresi */
      .hb { position: relative; flex: none; width: var(--size); height: var(--size); border-radius: 50%; }
      .rg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); pointer-events: none; }
      .rg circle { fill: none; stroke-width: 3; }
      .rg .tr { stroke: rgba(255,255,255,.13); }
      .rg .pr { stroke: var(--ring, transparent); stroke-linecap: round; }
      .p.away .rg .pr { opacity: .55; }
      .pic { position: absolute; inset: 7px; border-radius: 50%; display: grid; place-items: center; overflow: hidden; background: rgba(255,255,255,.08);
        font-size: calc(var(--size) * .34); font-weight: 600; color: rgba(255,255,255,.85); transition: opacity .4s; }
      .pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
      /* távol a szürke kép (álló szűrővel) úszik a színes fölé – a szabálykönyv szerint csak transform / opacity animál */
      .pic img.g { position: absolute; inset: 0; filter: grayscale(1); opacity: 0; transition: opacity .4s; }
      .p.away .pic img.g { opacity: 1; }
      .p.away .pic { opacity: .5; }
      .wave { position: absolute; inset: -1px; border-radius: 50%; border: 2px solid rgba(140,197,154,.8); opacity: 0; pointer-events: none; }
      .bd { position: absolute; right: -4px; bottom: -3px; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 15px;
        background: rgba(17,21,27,.9); box-shadow: 0 0 0 2px rgba(17,21,27,.35), inset 0 1px 0 rgba(255,255,255,.12); pointer-events: none; }
      .bd:empty { display: none; }
      /* telefon (compact attribútum, a keret állítja – mint az óra-blokknál): kisebb kör; a hely és az idő nem a kör mellett, hanem alatta,
         kis sötét üveglapkán – a sor így nem szélesedik, nem lóg az órára (a kör alatti felirat a régi telefonos elrendezés szerinti) */
      :host([compact]) .row { --size: 44px; gap: 10px; }
      :host([compact]) .p.open { padding-left: 0; gap: 0; }
      :host([compact]) .tx { position: absolute; top: calc(100% + 5px); left: -3px; right: -3px; gap: 2px; align-items: center; text-align: center;
        padding: 4px 3px; border-radius: 10px; background: rgba(17,21,27,.62); }
      /* a keret bal oszlopában (mirror) a felirat helyet foglal: alatta a fejléc chipjei jönnek */
      :host([compact][mirror]) .row:has(.p.open) { margin-bottom: 41px; }
      :host([compact]) .tx b { max-width: 100%; font-size: 12px; }
      :host([compact]) .tx small { font-size: 11px; }
      :host([compact]) .pic { inset: 5px; }
      :host([compact]) .bd { width: 20px; height: 20px; font-size: 12px; }
      @media (prefers-reduced-motion: reduce) { .p:active { transform: none; } }
    </style><div class="row">${this._c.persons.map((p, i) =>
      `<div class="p" data-i="${i}" role="button" tabindex="0"><span class="bgc"><span class="bg"></span></span><span class="tx"><b class="mqb"></b><small></small></span>` +
      `<span class="hb"><span class="wave"></span><svg class="rg" viewBox="0 0 ${size} ${size}"><circle class="tr" cx="${size / 2}" cy="${size / 2}" r="${r}"/>` +
      `<circle class="pr" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="0 ${len.toFixed(1)}"/></svg><span class="pic"></span><span class="bd"></span></span></div>`).join("")}</div>`;
    this._bind();
  }

  // koppintás / hosszú nyomás (a HA műveletformátumával); a hosszú nyomás után a felengedés nem számít koppintásnak
  _bind() {
    const row = this.shadowRoot.querySelector(".row");
    const person = (ev) => { const el = ev.target.closest(".p"); return el ? this._c.persons[+el.dataset.i] : null; };
    const run = (p, hold) => handleAction(this, this._hass, (hold ? p.hold_action : p.tap_action) || { action: "more-info" }, p.entity);
    row.addEventListener("pointerdown", (ev) => {
      const p = person(ev);
      if (!p || ev.button > 0) return; // a jobb egérgomb nem hosszú nyomás
      this._held = false;
      clearTimeout(this._holdTimer);
      this._holdTimer = setTimeout(() => { this._held = true; run(p, true); }, HOLD_MS);
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) row.addEventListener(type, () => clearTimeout(this._holdTimer));
    row.addEventListener("click", (ev) => {
      const p = person(ev);
      if (p && !this._held) run(p, false);
      this._held = false;
    });
    row.addEventListener("keydown", (ev) => { const p = person(ev); if (p && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); run(p, false); } });
    row.addEventListener("contextmenu", (ev) => ev.preventDefault()); // a hosszú nyomás ne nyisson böngészőmenüt
    bindTapFx(row, ".p"); // koppintás-hullám a kapszula alakjában + a jelző mozdulata (közös; a hullám rétege maga vág: FX_CSS .rpl)
  }

  // a keret csúsztatja a jelzőket (a csengő megjelenésekor / eltűnésekor: dashboard/state-render.js _flipHeader) – a mozgás idejére az üveg
  // elmosás nélküli (.mv), mint a saját nyílásnál; ha közben a kapszula maga is mozog, annak a vége veszi le
  setMoving(on) {
    this._els().forEach((e, i) => { if (on) e.classList.add("mv"); else if (!this._moving[i]) e.classList.remove("mv"); });
  }

  _els() { return [...this.shadowRoot.querySelectorAll(".p")]; }

  // a futószöveg újramérése a következő képkockán (a rajz pillanatában az elem még nem mindig mérhető – mint a fejléc chipjeinél)
  // egy képkockára egy mérés (összevonva)
  _refit() {
    if (!this._built || this._refitRaf) return;
    this._refitRaf = requestAnimationFrame(() => { this._refitRaf = 0; this._els().forEach((el, i) => { if (this._seen[i]?.open) fitMarquee(el.querySelector(".tx b"), this._seen[i].title); }); });
  }

  // csak a változott személy rajza íródik újra (a hass másodpercenként többször is frissülhet)
  _render() {
    if (!this._hass || !this._c) return;
    if (!this._built) this._build();
    const els = this._els();
    let changed = false;
    this._c.persons.forEach((p, i) => {
      const s = this._state(p), prev = this._seen[i];
      if (prev && JSON.stringify(prev) === JSON.stringify(s)) return;
      this._seen[i] = s; changed = true;
      this._moving[i]?.(); // a futó nyitás / csukás megszakad, az új állapot érvényes
      const el = els[i];
      if (!prev || prev.open === s.open || calm()) this._apply(el, s);
      else if (s.open) this._open(i, el, s);
      else this._close(i, el, s);
      this._effects(el, s, prev);
    });
    if (changed) this._refit(); // csak változáskor mér
  }

  // az állapot kiírása mozgás nélkül
  _apply(el, s) {
    // a futó mozgás jelzője marad
    el.className = `p${s.open ? " open" : ""}${s.home ? "" : " away"}${s.arrived ? " arr" : ""}${el.classList.contains("mv") ? " mv" : ""}`;
    el.setAttribute("aria-label", [s.name, s.title, s.sub].filter(Boolean).join(", "));
    el.style.setProperty("--ring", s.ring || "transparent");
    el.querySelector(".pr").setAttribute("stroke-dasharray", `${(((s.battery ?? 0) / 100) * this._ringLength).toFixed(1)} ${this._ringLength.toFixed(1)}`);
    fitMarquee(el.querySelector(".tx b"), s.title);
    el.querySelector(".tx small").textContent = s.sub;
    const pic = el.querySelector(".pic");
    if (pic.dataset.src !== s.picture) { // az arckép csak akkor töltődik újra, ha a címe változott
      pic.dataset.src = s.picture;
      // a kép kétszer – fölötte a szürke másolat (.g), távol ez úszik be (átlátszósággal; a filter nem animál)
      pic.innerHTML = s.picture ? `<img src="${escapeHtml(s.picture)}" alt=""><img class="g" src="${escapeHtml(s.picture)}" alt="">` : escapeHtml((s.name || "?").trim().charAt(0).toUpperCase());
    }
    const b = BADGES[s.badge], bd = el.querySelector(".bd");
    if (bd.dataset.k !== (s.badge || "")) {
      bd.dataset.k = s.badge || "";
      bd.innerHTML = b ? iconSvg(b[0], true) : "";
      bd.style.color = b ? b[1] : "";
    }
  }

  // a futó mozgások nyilvántartása: a megszakítás leállítja őket és leveszi a mozgás-jelzőt
  _track(i, anims, els, onCancel) {
    const list = anims.filter(Boolean);
    const stop = () => { this._moving[i] = null; for (const a of list) a.cancel(); for (const e of els) e.classList.remove("mv"); onCancel?.(); };
    this._moving[i] = stop;
    const last = list[0];
    if (!last) { stop(); return; }
    last.onfinish = () => { if (this._moving[i] === stop) { this._moving[i] = null; for (const e of els) e.classList.remove("mv"); } };
  }

  // nyitás: az új elrendezés azonnal beáll, a mozgás a régi helyekről indul (a mellette állók a régi helyükről csúsznak az újra)
  _open(i, el, s) {
    const els = this._els(), before = els.map((e) => e.getBoundingClientRect());
    this._apply(el, s);
    // tükrözve jobbra nyílik
    const after = els.map((e) => e.getBoundingClientRect()), grow = after[i].width - before[i].width, m = this.hasAttribute("mirror") ? -1 : 1;
    for (const e of els) e.classList.add("mv");
    const opts = { duration: OPEN_MS, easing: EASE.out };
    // az üveg a vágódobozában jobbról balra csúszik ki (transform): induláskor csak a kör része látszik
    const anims = [
      play(el.querySelector(".bg"), [{ transform: `translateX(${(m * Math.max(0, grow)).toFixed(1)}px)` }, { transform: "none" }], opts),
      play(el.querySelector(".tx"), [{ opacity: 0, transform: `translateX(${m * 14}px)` }, { opacity: 1, transform: "none" }], { duration: OPEN_MS, easing: EASE.out, delay: 90, fill: "backwards" }),
      ...els.map((e, k) => { const dx = (k === i && m > 0 ? before[k].right - after[k].right : before[k].left - after[k].left); return Math.abs(dx) > 0.5 ? play(e, [{ transform: `translateX(${dx.toFixed(1)}px)` }, { transform: "none" }], opts) : null; }),
    ];
    this._track(i, anims, els);
  }

  // csukás: előbb a mozgás (az üveg visszahúzódik a körbe, a szöveg elhalványul, a szomszéd a leendő helyére csúszik), a végén áll be az új elrendezés
  _close(i, el, s) {
    const els = this._els(), width = el.getBoundingClientRect().width, shrink = width - el.querySelector(".hb").getBoundingClientRect().width, m = this.hasAttribute("mirror") ? -1 : 1;
    for (const e of els) e.classList.add("mv");
    const opts = { duration: CLOSE_MS, easing: EASE.soft, fill: "forwards" };
    // az üveg a vágódobozában jobbra csúszik vissza a körbe (transform): a végén csak a kör része látszik
    const anims = [
      play(el.querySelector(".bg"), [{ transform: "none" }, { transform: `translateX(${(m * Math.max(0, shrink)).toFixed(1)}px)` }], opts),
      play(el.querySelector(".tx"), [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${m * 14}px)` }], { ...opts, duration: CLOSE_MS * 0.6 }),
      // a tőle balra állók jobbra zárnak (tükrözve: a tőle jobbra állók balra)
      ...(m > 0 ? els.slice(0, i) : els.slice(i + 1)).map((e) => play(e, [{ transform: "none" }, { transform: `translateX(${(m * shrink).toFixed(1)}px)` }], opts)),
    ];
    const finish = () => this._apply(el, s);
    this._track(i, anims, els, finish); // megszakításkor is az új állapot áll be
    const main = anims.find(Boolean);
    if (main) main.onfinish = () => this._moving[i]?.();
  }

  // egyszeri jelzések az állapot változásakor (nyugalomban semmi nem mozog)
  _effects(el, s, prev) {
    if (s.arrived && !prev?.arrived) // hazaért: zöld hullám fut ki a körből, hatszor
      play(el.querySelector(".wave"), [{ transform: "scale(1)", opacity: 0.9 }, { transform: "scale(1.45)", opacity: 0 }], { duration: 1800, easing: EASE.ripple, iterations: 6 });
    if (s.charging && prev && !prev.charging) // töltőre került: az ív néhányszor „lélegzik”
      play(el.querySelector(".pr"), [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 2400, easing: "ease-in-out", iterations: 6 });
    if (s.low && !s.charging && (!prev || !prev.low)) // 15 % alá ment: az ív néhányszor villan
      play(el.querySelector(".pr"), [{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 1200, easing: "ease-in-out", iterations: 8 });
    if (prev && s.badge && s.badge !== prev.badge) pop(el.querySelector(".bd")); // új jelvény: felpattan
  }
}
defineElement("house-person-card", HousePersonCard, { name: "Személyek (Nappali)", description: "Arckép körben: töltöttség-ív, tevékenység-jelvény; távol kapszulában a hely és az idő" });
