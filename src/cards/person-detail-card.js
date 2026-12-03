import { closeButtonCss } from "../common/popup-chrome.js";
import { HouseCard } from "../common/core/card.js";
import { escapeHtml, agoText, minutesSince } from "../common/core/format.js";
import { defineElement, handleAction, callService, callWS, moreInfo, cardHelpers, createCard, setHass, fire } from "../common/ha-compat.js";
import { iconSvg, ICON_CSS } from "../common/icons.js";
import { DESIGN_TOKENS_CSS } from "../common/design.js";
import { play, enter, growUp, pop, roll, lens, calm, EASE, FX_CSS, bindTapFx } from "../common/animations.js";
import { classify } from "../common/body-ranges.js";

// =====================================================================================================================
// house-person-detail-card – a személy-ablak (a fejléc személy-kapszulájára koppintva nyílik, browser_mod popup tartalma). Részei:
//   - fejléc: arckép a töltöttség-ívvel, név, hely, mióta, töltöttség
//   - „Lépés ma” és „Súly” csempe, mindkettőn cél (HA-segédben, input_number – nincs beégetve, a csempén −/+-szal állítható);
//     a kiválasztott csempe adja az alatta lévő grafikont: Nap / Hét / Hónap (lépés: óránkénti / napi oszlopok számmal és célvonallal;
//     súly: görbe a mérésekkel, skálával, koppintásra buborék a pontos értékkel), alatta összegzés
//   - testösszetétel: a mérleg-integráció (bodymiscale) minden értéke, zónasávval és minősítéssel – a határok a common/body-ranges.js-ből
//     (az integráció saját küszöbei; ellenőrzés: tools/body-ranges-check.mjs); a korlátok a felületen is látszanak
//   - telefon: töltöttség, megcsörgetés (megerősítéssel), fókusz, kapcsolat, hang, tárhely
//   - térkép: a HA saját térkép-kártyája beágyazva (a felugrókban maradhat HA-kártya), felirat nélkül
// Beállítás:
//   type: custom:house-person-detail-card
//   entity: person.valaki
//   device: valaki_iphone              a HA Companion érzékelőinek előtagja (sensor.<device>_steps, _battery_level …)
//   body: bodymiscale.valaki           a mérleg-integráció profilja (attribútumai: weight, bmi, body_fat … age, gender, height)
//   weight_sensor: sensor.valaki_weight  a súly előzményéhez (alap: sensor.<body neve>_weight)
//   goals: { steps: input_number.valaki_napi_lepescel, weight: input_number.valaki_celsuly }
//   calculation_mode: science          a bodymiscale profil számítási módja (a fehérje minősítéséhez); impedance_mode: standard
//   ring_action: { … }                 a megcsörgetés HA-művelete (perform-action, confirmation …)
//   map: true                          térkép (HA map-kártya)
// =====================================================================================================================

const DAY = 864e5;
const fmtInt = (n) => Math.round(n).toLocaleString("hu-HU").replace(/ /g, " ");
const fmt1 = (n) => n.toLocaleString("hu-HU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const short = (n) => (n >= 1000 ? `${fmt1(n / 1000)}e` : String(Math.round(n)));
const DAYS = ["V", "H", "K", "Sze", "Cs", "P", "Szo"];
const vals0 = (slots) => slots.reduce((a, x) => a + x.v, 0);
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
// a k nappal korábbi nap kezdete (helyi éjfél); a k * DAY kivonás az óraátállítás után egy órával elcsúszna (rossz nap / üres oszlop)
const dayStart = (k, t = Date.now()) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - k).getTime(); };
const ago = (iso) => agoText(minutesSince(iso));
const BODY_KEYS = [["body_fat", "Testzsír"], ["muscle_mass", "Izomtömeg"], ["water", "Víz"], ["protein", "Fehérje"], ["visceral_fat", "Zsigeri zsír"], ["bmi", "BMI"],
  ["bone_mass", "Csonttömeg"], ["lean_body_mass", "Sovány testtömeg"], ["basal_metabolism", "Alapanyagcsere"], ["metabolic_age", "Metabolikus kor"], ["body_score", "Testpontszám"], ["ideal", "Súly az ideálishoz"]];

export class HousePersonDetailCard extends HouseCard {
  setConfig(c) {
    if (!c?.entity) throw new Error("house-person-detail-card: az entity kötelező");
    const body = c.body || null, bname = body ? body.split(".")[1] : null;
    this._c = { map: true, calculation_mode: "science", impedance_mode: "standard", weight_sensor: bname ? `sensor.${bname}_weight` : null, goals: {}, ...c };
    this._metric = "weight"; this._period = "week"; this._editing = null; this._hist = {}; this._keys = {}; this._sel = null; // a súly az alapértelmezett nézet
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._built = false;
    if (this._hass) this._render();
  }

  set hass(h) { this._hass = h; this._render(); setHass(this._map, h); }
  getCardSize() { return 12; }
  // a még el nem küldött cél-léptetés bezáráskor is beíródik; a méretfigyelő a következő rajzoláskor újraindul
  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._goalTimer) { clearTimeout(this._goalTimer); this._goalFlush?.(); }
    this._ro?.disconnect(); this._ro = null;
  }

  // megnyitáskor nincs belépő mozgás – az adat (sávok, grafikon, testösszetétel, telefon) azonnal látszik, a választó lencséje a helyén áll (szikra
  // nélkül); mozgás csak a nézetváltáskor (nap / hét / hónap, lépés / súly).

  // ---- adatok ----
  _st(e) { return e ? this._hass.states[e] : null; }
  _val(e) { const v = parseFloat(this._st(e)?.state); return Number.isFinite(v) ? v : null; }
  _dev(suffix, dom = "sensor") { return this._c.device ? `${dom}.${this._c.device}_${suffix}` : null; }
  _goal(k, fallback) { const v = this._val(this._c.goals?.[k]); return v ?? fallback; }

  // előzmény: lépés – a recorder hosszú távú statisztikája (óránkénti / napi változás); súly – a mérések (állapotváltozások)
  async _loadHistory(metric, period) {
    const key = `${metric}|${period}`, h = this._hass, H = this._hist[key];
    if (!h?.callWS || (H && (H.loading || Date.now() - H.at < 5 * 6e4))) return;
    this._hist[key] = { ...(H || {}), loading: true, at: Date.now() };
    const now = Date.now(), start = dayStart(period === "day" ? 0 : period === "week" ? 6 : 29, now);
    try {
      if (metric === "steps") {
        const id = this._dev("steps");
        const r = await callWS(h, { type: "recorder/statistics_during_period", start_time: new Date(start).toISOString(), end_time: new Date(now).toISOString(),
          statistic_ids: [id], period: period === "day" ? "5minute" : "day", types: ["change"], units: {} }); // Nap: 5 perces (az órás csak az óra lezárta után készül el)
        const rows = (r?.[id] || []).map((x) => ({ t: typeof x.start === "number" ? x.start : new Date(x.start).getTime(), v: Math.max(0, x.change || 0) }));
        this._hist[key] = { at: Date.now(), rows };
      } else {
        const id = this._c.weight_sensor;
        const r = await callWS(h, { type: "history/history_during_period", start_time: new Date(start - (period === "day" ? 30 * DAY : 0)).toISOString(), end_time: new Date(now).toISOString(),
          entity_ids: [id], minimal_response: true, no_attributes: true, significant_changes_only: false });
        const pts = (r?.[id] || []).map((x) => ({ t: (x.lu ?? x.lc ?? 0) * 1000 || new Date(x.last_changed).getTime(), v: parseFloat(x.s ?? x.state) })).filter((p) => Number.isFinite(p.v) && p.v > 0);
        this._hist[key] = { at: Date.now(), rows: pts };
      }
    } catch (e) {
      this._hist[key] = { at: Date.now(), rows: [], err: true };
      console.warn("house-person-detail-card", e);
    }
    this._keys.chart = null;
    this._render();
  }

  // ---- felépítés ----
  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>
      ${ICON_CSS}${FX_CSS}
      .seg button, .tc, .tile, .ed, .goal button, .x { position: relative; overflow: hidden; } /* a koppintás-hullámhoz */
      :host { display: block; ${DESIGN_TOKENS_CSS} color: #fff; font-family: var(--house-font, inherit); font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent; }
      :host { container-type: inline-size; }
      .wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 4px 2px 6px; }
      /* széles képernyőn (PC) két oszlop: balra a mai adatok, a grafikon, a telefon és a térkép, jobbra a testösszetétel */
      @container (min-width: 1100px) {
        .wrap { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); grid-template-areas: "hd hd" "today body" "chart body" "phone body" "map body"; align-items: start; column-gap: 20px; }
        .wrap > [data-s=hd] { grid-area: hd; } .wrap > [data-s=today] { grid-area: today; } .wrap > .sec-chart { grid-area: chart; } .wrap > [data-s=body] { grid-area: body; }
        .wrap > .sec-phone { grid-area: phone; } .wrap > .map { grid-area: map; }
      }
      .hd { display: flex; align-items: center; gap: 14px; }
      .av { position: relative; width: 58px; height: 58px; flex: none; }
      .av svg.rg { position: absolute; inset: 0; transform: rotate(-90deg); } .av svg.rg circle { fill: none; stroke-width: 3; }
      .av .tr { stroke: rgba(255,255,255,.13); } .av .pr { stroke: var(--ring, transparent); stroke-linecap: round; }
      .av .pic { position: absolute; inset: 7px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; background: rgba(255,255,255,.08); font-size: 20px; font-weight: 600; }
      .av .pic img { width: 100%; height: 100%; object-fit: cover; }
      .ht { display: flex; flex-direction: column; gap: 5px; min-width: 0; margin-right: auto; }
      ${closeButtonCss(".x")} /* a felugró ablakok közös bezárója (common/popup-chrome.js) */
      .ht b { font-size: var(--pc-title); font-weight: 600; line-height: 1.1; }
      .sum { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: var(--d-t2); } .sum span { display: inline-flex; align-items: center; gap: 5px; }
      .sum .hi { font-size: 15px; color: rgb(var(--d-accent)); } .sum span + span::before { content: ""; width: 3px; height: 3px; border-radius: 50%; background: rgba(255,255,255,.3); margin-right: 3px; }
      .rs-t { display: flex; align-items: center; gap: 10px; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); margin: 0 0 8px 4px; min-height: 22px; }
      .rs-t small { margin-left: auto; text-transform: none; letter-spacing: 0; font-weight: 400; font-size: 12px; }
      .blk { background: var(--d-surface); border-radius: var(--d-r-block); padding: 14px; }
      button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .seg { position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; padding: 3px; border-radius: 16px; background: rgba(255,255,255,.07); --fx: rgba(255,255,255,.9); }
      .seg button { position: relative; z-index: 1; height: 32px; padding: 0 14px; border-radius: 13px; font-size: 13px; font-weight: 500; color: var(--d-t2); transition: color .25s; }
      .seg button.house_button_25 { color: #fff; }
      /* a lencse helye számolt (--n oszlop, --i kijelölt), a mozgását a közös lens() adja */
      .seg .ind { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px - (var(--n) - 1) * 3px) / var(--n)); transform: translateX(calc(var(--i) * (100% + 3px)));
        border-radius: 13px; overflow: hidden; pointer-events: none; z-index: 0; background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
      .seg .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
      /* mai csempék */
      .today { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .tc { position: relative; cursor: pointer; padding: 14px; border-radius: var(--d-r-block); background: var(--d-surface); display: flex; flex-direction: column; gap: 8px; text-align: left; min-width: 0; transition: transform .12s, background .2s; }
      .tc:active { transform: scale(.98); }
      .tc.on { background: rgba(var(--c), .12); box-shadow: inset 0 0 0 1px rgba(var(--c), .38); }
      .tc .l { display: flex; align-items: center; gap: 7px; font-size: 13px; color: var(--d-t2); white-space: nowrap; min-width: 0; } .tc .l .hi { font-size: 18px; color: rgb(var(--c)); }
      /* telefonon a „Lépés ma” csempe „Cél” kapszulája levágódott (a felirat + kapszula ~146 px, a csempe belseje ~140 px): a kapszula nem zsugorodik, a felirat rövidülhet (…), és keskeny csempén a kapszula ceruza nélkül, csak „Cél” (~40 px) */
      .tc { container-type: inline-size; }
      .tc .l .lt { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
      .ed { flex: none; }
      @container (max-width: 165px) { .ed { padding: 0 10px; } .ed .hi { display: none; } }
      .tc .v { font-size: 34px; font-weight: 300; letter-spacing: -.02em; line-height: 1; white-space: nowrap; } .tc .v small { font-size: 15px; color: var(--d-t2); margin-left: 4px; letter-spacing: 0; font-weight: 400; }
      .tc .pb { position: relative; height: 6px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; } .tc .pb i { position: absolute; inset: 0; border-radius: 3px; background: rgb(var(--c)); transform-origin: 0 50%; }
      .tc .f { font-size: 12px; color: var(--d-t3); line-height: 1.35; } .tc .f b { color: #fff; font-weight: 600; } .tc .f .g { color: rgb(163,209,174); font-weight: 600; }
      .ed { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px 0 8px; border-radius: 13px; background: rgba(255,255,255,.09); color: #fff; font-size: 12px; font-weight: 500; }
      .ed .hi { font-size: 14px; color: rgb(var(--d-accent)); } .ed.on { background: rgba(var(--d-accent), .22); }
      .goal { display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; height: 48px; padding: 2px; border-radius: 24px; background: rgba(255,255,255,.07); }
      .goal button { height: 44px; border-radius: 22px; display: grid; place-items: center; font-size: 22px; background: rgba(255,255,255,.1); transition: transform .12s; }
      .goal button:active { transform: scale(.92); background: var(--d-pressed); }
      .goal .vv { text-align: center; line-height: 1; } .goal .vv b { font-size: 18px; font-weight: 600; } .goal .vv small { display: block; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--d-t3); margin-top: 3px; }
      .gnote { font-size: 11.5px; color: var(--d-t3); }
      /* grafikon */
      .chart { position: relative; height: 190px; margin-top: 6px; touch-action: pan-y; }
      .chart svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
      .chart .bars rect, .chart .curve { transform-origin: 50% 100%; transform-box: fill-box; }
      .ax { display: grid; margin-top: 8px; font-size: 11.5px; color: var(--d-t3); text-align: center; } .ax .td { color: #fff; font-weight: 600; }
      .empty { height: 190px; display: grid; place-items: center; text-align: center; font-size: 13px; color: var(--d-t3); padding: 0 20px; }
      .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
      .st { padding: 9px 11px; border-radius: var(--d-r-inner); background: rgba(255,255,255,.05); } .st small { display: block; font-size: 11px; color: var(--d-t3); } .st b { font-size: 15px; font-weight: 600; } .st b span { font-size: 12px; color: var(--d-t2); font-weight: 400; margin-left: 2px; }
      .tip { position: absolute; transform: translate(-50%, -100%); padding: 6px 10px 7px; border-radius: 12px; background: rgba(240,244,248,.95); color: #12161c; text-align: center; line-height: 1.15; white-space: nowrap; pointer-events: none; box-shadow: 0 6px 16px rgba(0,0,0,.35); z-index: 2; }
      .tip b { display: block; font-size: 15px; } .tip small { font-size: 11px; color: #4b5563; }
      /* testösszetétel */
      .bhd { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
      /* sarkok a tokenek szerint – a chip belső elem (12 px), a testösszetétel-csempe csempe (18 px) */
      .chip { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 4px 11px; border-radius: var(--d-r-inner); background: rgba(255,255,255,.07); font-size: 12px; color: var(--d-t2); } .chip b { color: #fff; font-weight: 600; }
      .bc { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .bm { padding: 10px 12px 9px; border-radius: var(--d-r-block); background: rgba(255,255,255,.05); display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .bm .t { display: flex; align-items: center; gap: 6px; } .bm .t > .nm { min-width: 0; font-size: 12px; color: var(--d-t2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bm .vv { display: flex; align-items: baseline; gap: 8px; } .bm .vv b { font-size: 18px; font-weight: 600; white-space: nowrap; } .bm .vv b small { font-size: 11px; color: var(--d-t2); font-weight: 400; margin-left: 2px; }
      .bm .vv em { margin-left: auto; font-style: normal; font-size: 10.5px; color: var(--d-t3); text-align: right; line-height: 1.2; }
      .pill { margin-left: auto; height: 18px; padding: 0 7px; border-radius: 9px; display: inline-grid; place-items: center; font-size: 10.5px; font-weight: 600; white-space: nowrap; flex: none; }
      .pill.s-nm { background: rgba(var(--d-ok), .2); color: rgb(163,209,174); } .pill.s-ex { background: rgba(var(--d-ok), .32); color: #c9ecd2; }
      .pill.s-hi { background: rgba(var(--d-warn), .2); color: rgb(var(--d-warn)); } .pill.s-vh { background: rgba(var(--d-crit), .22); color: #f5a49b; } .pill.s-lo { background: rgba(var(--d-hum), .2); color: rgb(165,214,238); }
      .zone { position: relative; height: 6px; display: flex; gap: 2px; } .zone i { border-radius: 2px; }
      .zone i.z-lo { background: rgba(126,196,230,.55); } .zone i.z-nm { background: rgba(140,197,154,.7); } .zone i.z-ex { background: rgb(120,205,150); } .zone i.z-hi { background: rgba(242,184,75,.7); } .zone i.z-vh { background: rgba(239,107,94,.7); }
      .zone i.pl { background: rgba(255,255,255,.1); } .zone i.pf { background: rgba(255,255,255,.55); }
      .zone .m { position: absolute; top: -3px; width: 4px; height: 12px; margin-left: -2px; border-radius: 2px; background: #fff; box-shadow: 0 0 0 2px rgba(18,22,28,.9); }
      .leg { display: flex; flex-wrap: wrap; gap: 12px; margin: 10px 4px 2px; font-size: 11px; color: var(--d-t3); } .leg i { display: inline-block; width: 12px; height: 6px; border-radius: 2px; margin-right: 5px; vertical-align: 1px; }
      /* telefon */
      .ph { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .tile { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: var(--d-r-block); /* 16 → 18 px (csempe) */ background: var(--d-surface); text-align: left; min-width: 0; transition: transform .12s; }
      .tile:active { transform: scale(.97); }
      .tile .ic { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-size: 21px; flex: none; color: rgb(var(--c, var(--d-off))); background: rgba(var(--c, var(--d-off)), .16); }
      .tile .tx { display: flex; flex-direction: column; gap: 3px; line-height: 1.15; min-width: 0; } .tile b { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tile small { font-size: 12px; color: var(--d-t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      /* térkép */
      .map { position: relative; border-radius: var(--d-r-block); overflow: hidden; min-height: 160px; --ha-card-border-radius: 0; --ha-card-border-width: 0; --ha-card-box-shadow: none; }
      .map > * { display: block; }
      @media (max-width: 520px) { .ph { grid-template-columns: repeat(2, minmax(0, 1fr)); } .tc .v { font-size: 28px; } }
      @media (max-width: 400px) { .bc { grid-template-columns: 1fr; } }
    </style><div class="wrap"><div class="hd" data-s="hd"></div><div data-s="today"></div>
      <section class="sec-chart"><div class="rs-t"><span data-s="ctitle"></span><small><span class="seg" style="--n:3;--i:1">${[["day", "Nap"], ["week", "Hét"], ["month", "Hónap"]].map(([k, t]) => `<button data-p="${k}">${t}</button>`).join("")}<span class="ind"><i class="sh"></i></span></span></small></div>
        <div class="blk"><div data-s="chart"></div></div></section>
      <section data-s="body"></section>
      <section class="sec-phone"><div class="rs-t">Telefon</div><div class="ph" data-s="phone"></div></section>
      ${this._c.map ? `<div class="map" data-s="map"></div>` : ""}</div>`;
    const r = this.shadowRoot;
    r.addEventListener("click", (ev) => this._click(ev));
    bindTapFx(r, ".seg button, .tc, .tile, .ed, .goal button"); // koppintás: fényhullám + az ikon mozdulata (közös); a bezáróé a közös keretből
    r.addEventListener("pointerdown", (ev) => { const c = ev.target.closest(".chart"); if (c && this._metric === "weight") this._pick(c, ev); });
    if (this._c.map) cardHelpers().then((helpers) => {
      if (!helpers) return;
      this._map = createCard(helpers, { type: "map", entities: [this._c.entity], hours_to_show: 24, default_zoom: 14, theme_mode: "dark", aspect_ratio: "16:9" }, this._hass, (n) => { this._map = n; });
      r.querySelector("[data-s=map]").appendChild(this._map);
    }).catch(() => {});
  }

  // ---- koppintások ----
  _click(ev) {
    const t = ev.target.closest("[data-close], [data-edit], [data-step], [data-p], [data-more], [data-ring]") || ev.target.closest("[data-m]");
    if (!t) return;
    if (t.dataset.close != null) { fire(this, "ll-custom", { browser_mod: { service: "browser_mod.close_popup", data: {} } }); return; }
    if (t.dataset.p) {
      if (this._period === t.dataset.p) return;
      const order = ["day", "week", "month"], from = order.indexOf(this._period), to = order.indexOf(t.dataset.p);
      this._period = t.dataset.p; this._sel = null; this._keys.chart = null; this._animNext = true; this._render();
      lens(t.closest(".seg"), from, to, 3); // a lencse átúszik (közös mozgás, mint a szintválasztón)
      return;
    }
    if (t.dataset.m) { if (this._metric !== t.dataset.m) { this._metric = t.dataset.m; this._sel = null; this._keys.chart = null; this._animNext = true; this._render(); pop(t); } return; }
    if (t.dataset.edit) { ev.stopPropagation(); this._editing = this._editing === t.dataset.edit ? null : t.dataset.edit; this._keys.today = null; this._render(); const g = this.shadowRoot.querySelector(".goal"); if (g) enter(g, 0, 0); return; }
    if (t.dataset.step) { this._stepGoal(t.dataset.step, +t.dataset.d); roll(this.shadowRoot.querySelector(".goal .vv b"), +t.dataset.d); return; }
    if (t.dataset.more) { moreInfo(this, t.dataset.more); return; }
    if (t.dataset.ring != null && this._c.ring_action) handleAction(this, this._hass, this._c.ring_action, this._c.entity);
  }

  // cél léptetése: azonnal látszik, a HA-segédbe kis késleltetéssel íródik (több koppintás egy hívás)
  _stepGoal(k, dir) {
    const id = this._c.goals?.[k], s = this._st(id);
    if (!s) return;
    const step = parseFloat(s.attributes.step) || (k === "steps" ? 500 : 0.5), min = parseFloat(s.attributes.min), max = parseFloat(s.attributes.max);
    const cur = this._pendingGoal?.[k] ?? parseFloat(s.state);
    let v = Math.round((cur + dir * step) / step) * step;
    if (Number.isFinite(min)) v = Math.max(min, v);
    if (Number.isFinite(max)) v = Math.min(max, v);
    (this._pendingGoal ||= {})[k] = v;
    this._keys.today = null; this._keys.chart = null; this._render();
    clearTimeout(this._goalTimer);
    // a küldés külön függvény (a bezárás is meghívja); hibánál a HA-ban lévő érték jön vissza, és a helyi érték csak akkor törlődik, ha közben
    // nem léptették tovább (a 3 mp-es törlés ne dobja el az újabb koppintás értékét)
    this._goalFlush = () => {
      this._goalTimer = null; this._goalFlush = null;
      const clear = () => { if (this._pendingGoal?.[k] !== v) return; delete this._pendingGoal[k]; this._keys.today = null; this._keys.chart = null; if (this.isConnected) this._render(); };
      callService(this._hass, "input_number", "set_value", { value: v }, { entity_id: id }).then((ok) => setTimeout(clear, ok ? 3000 : 0));
    };
    this._goalTimer = setTimeout(this._goalFlush, 700);
  }

  // súly-görbe: a legközelebbi pont buboréka
  _pick(chart, ev) {
    const pts = this._weightPts;
    if (!pts?.length) return;
    const r = chart.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * 100;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(pts[best].x - x)) best = i; });
    this._sel = best; this._keys.chart = null; this._render();
    pop(this.shadowRoot.querySelector(".tip"));
  }

  // ---- rajz: csak a változott rész íródik újra ----
  _put(name, key, html, after) {
    if (this._keys[name] === key) return null;
    this._keys[name] = key;
    const el = this.shadowRoot.querySelector(`[data-s=${name}]`);
    if (!el) return null;
    el.innerHTML = html;
    after?.(el);
    return el;
  }

  _render(animate = false) {
    if (!this._hass || !this._c) return;
    if (!this._built) this._build();
    const c = this._c, person = this._st(c.entity), body = this._st(c.body), ba = body?.attributes || {};
    // fejléc
    const batt = this._val(this._dev("battery_level")), pic = person?.attributes?.entity_picture || "", name = person?.attributes?.friendly_name || c.entity;
    const home = person?.state === "home", loc = this._st(this._dev("geocoded_location"))?.attributes || {};
    const place = home ? "Otthon" : person?.state === "not_home" ? [loc.Locality || "Távol", loc.Thoroughfare].filter(Boolean).join(", ") : person?.state || "–";
    const ring = batt == null ? "transparent" : batt > 50 ? "rgb(140,197,154)" : batt > 20 ? "rgb(242,184,75)" : "rgb(239,107,94)", L = 2 * Math.PI * 26.5;
    // a „mióta” az állapotváltozástól számít (last_changed; a last_updated minden attribútum-frissítéskor új); percenként csak ez a
    // felirat frissül (a fejléc nem épül újra percenként a képpel együtt)
    const since = person?.last_changed;
    this._put("hd", [pic, name, place, since, batt].join("|"), `<div class="av" style="--ring:${ring}"><svg class="rg" viewBox="0 0 58 58"><circle class="tr" cx="29" cy="29" r="26.5"/>` +
      `<circle class="pr" cx="29" cy="29" r="26.5" stroke-dasharray="${(((batt ?? 0) / 100) * L).toFixed(1)} ${L.toFixed(1)}"/></svg><span class="pic">${pic ? `<img src="${escapeHtml(pic)}" alt="">` : escapeHtml(name.charAt(0))}</span></div>` +
      `<div class="ht"><b>${escapeHtml(name)}</b><div class="sum"><span>${iconSvg("map-point", true)}${escapeHtml(place)}</span>${person ? `<span class="ago">${ago(since)}</span>` : ""}${batt != null ? `<span>${Math.round(batt)}%</span>` : ""}</div></div><button class="x" data-close aria-label="Bezárás">${iconSvg("close")}</button>`);
    const agoEl = person && this.shadowRoot.querySelector("[data-s=hd] .ago"), agoTxt = person ? ago(since) : "";
    if (agoEl && agoEl.textContent !== agoTxt) agoEl.textContent = agoTxt;
    this._renderToday(ba);
    this._renderChart(animate);
    this._renderBody(body, ba);
    this._renderPhone();
  }

  _renderToday(ba) {
    const steps = this._val(this._dev("steps")), floors = this._val(this._dev("floors_ascended"));
    const sGoal = this._pendingGoal?.steps ?? this._goal("steps", null), wGoal = this._pendingGoal?.weight ?? this._goal("weight", null);
    const w = typeof ba.weight === "number" ? ba.weight : this._val(this._c.weight_sensor), when = ba.last_measurement_time;
    const yday = this._hist["steps|week"]?.rows?.find((r) => startOfDay(r.t) === dayStart(1))?.v;
    const key = [steps, floors, sGoal, wGoal, w, when, yday, this._metric, this._editing, this._hist["weight|month"]?.at].join("|");
    this._put("today", key, (() => {
      const ed = (k) => (this._c.goals?.[k] && this._st(this._c.goals[k]) ? `<button class="ed${this._editing === k ? " on" : ""}" data-edit="${k}">${iconSvg("pen-2", true)}Cél</button>` : "");
      const stepper = (k, v, unit, label) => `<div class="goal"><button data-step="${k}" data-d="-1" aria-label="csökkent">${iconSvg("minus")}</button><span class="vv"><b>${v}${unit}</b><small>${label}</small></span><button data-step="${k}" data-d="1" aria-label="növel">${iconSvg("add")}</button></div>`;
      const sPct = steps != null && sGoal ? Math.min(1, steps / sGoal) : 0;
      const sFoot = this._editing === "steps" ? `${stepper("steps", fmtInt(sGoal), "", "napi cél")}<span class="gnote">A cél a HA-ban tárolódik (${escapeHtml(this._c.goals.steps)}).</span>`
        : `<span class="pb"><i style="transform:scaleX(${sPct})"></i></span><span class="f">${yday != null ? `tegnap <b>${fmtInt(yday)}</b>${sGoal && yday >= sGoal ? ' <span class="g">· cél teljesítve</span>' : ""}` : ""}${floors ? `${yday != null ? " · " : ""}<b>${fmtInt(floors)}</b> emelet` : ""}</span>`;
      let wFoot;
      if (this._editing === "weight") wFoot = `${stepper("weight", fmt1(wGoal), " kg", "célsúly")}<span class="gnote">A cél a HA-ban tárolódik (${escapeHtml(this._c.goals.weight)}).</span>`;
      else if (w != null && wGoal) { const d = w - wGoal, start = this._hist["weight|month"]?.rows?.[0]?.v ?? w, span = Math.abs(start - wGoal) || 1, pct = Math.max(0, Math.min(1, 1 - Math.abs(d) / Math.max(span, Math.abs(d))));
        wFoot = `<span class="pb"><i style="transform:scaleX(${pct.toFixed(3)})"></i></span><span class="f">cél <b>${fmt1(wGoal)} kg</b> · ${Math.abs(d) < 0.05 ? '<span class="g">elérve</span>' : `még ${fmt1(Math.abs(d))} kg`}${when ? ` · mérve ${ago(when)}` : ""}</span>`; }
      else wFoot = `<span class="f">${when ? `mérve ${ago(when)}` : "még nincs mérés"}</span>`;
      return `<div class="today">
        <div class="tc${this._metric === "weight" ? " on" : ""}" data-m="weight" role="button" tabindex="0" style="--c:var(--d-hum)"><span class="l">${iconSvg("scale", true)}<span class="lt">Súly</span>${ed("weight")}</span>
          <span class="v">${w != null ? fmt1(w) : "–"}<small>kg</small></span>${wFoot}</div>
        <div class="tc${this._metric === "steps" ? " on" : ""}" data-m="steps" role="button" tabindex="0" style="--c:var(--d-ok)"><span class="l">${iconSvg("walking", true)}<span class="lt">Lépés ma</span>${ed("steps")}</span>
          <span class="v">${steps != null ? fmtInt(steps) : "–"}${sGoal ? `<small>/ ${fmtInt(sGoal)}</small>` : ""}</span>${sFoot}</div></div>`;
    })());
  }

  _renderChart(animate) {
    const m = this._metric, p = this._period, H = this._hist[`${m}|${p}`];
    this.shadowRoot.querySelector("[data-s=ctitle]").textContent = m === "steps" ? "Lépések" : "Súly";
    this.shadowRoot.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
    this.shadowRoot.querySelector(".seg")?.style.setProperty("--i", ["day", "week", "month"].indexOf(p));
    if (!H || Date.now() - H.at > 5 * 6e4) this._loadHistory(m, p);
    // a két mai csempe adata mindig kell (a lépés-csempe „tegnap” száma nem csak lépés nézetben töltődik)
    if (!this._hist["steps|week"]) this._loadHistory("steps", "week"); // a „tegnap” számhoz
    if (!this._hist["weight|month"]) this._loadHistory("weight", "month");
    const goal = m === "steps" ? (this._pendingGoal?.steps ?? this._goal("steps", null)) : (this._pendingGoal?.weight ?? this._goal("weight", null));
    const live = m === "steps" ? this._val(this._dev("steps")) : null;
    const key = [m, p, H?.at, H?.rows?.length, goal, this._sel, m === "steps" ? live : ""].join("|");
    const el = this._put("chart", key, !H || (H.loading && !H.rows) ? `<div class="empty ld">Betöltés…</div>` : H.err ? `<div class="empty">Az előzmény most nem érhető el.</div>`
      : m === "steps" ? this._stepsHtml(H.rows, p, goal, live) : this._weightHtml(H.rows, p, goal));
    const ready = el && !!el.querySelector(".chart, .empty:not(.ld)");
    if (ready && (animate || this._animNext)) { // csak nézetváltás után (_animNext), megnyitáskor nem
      this._animNext = false;
      const bars = el.querySelectorAll(".bars rect");
      bars.forEach((r, i) => growUp(r, i * Math.min(25, 400 / bars.length)));
      el.querySelectorAll(".curve").forEach((c) => growUp(c, 0));
      el.querySelectorAll(".st").forEach((x, i) => enter(x, i, 160));
    }
  }

  // lépés: oszlopok (Nap: órák; Hét / Hónap: napok), mindegyiken a szám (ha elfér), célvonal felirattal, alatta összegzés
  _stepsHtml(rows, p, goal, live) {
    const now = Date.now(), today = startOfDay(now);
    let slots;
    if (p === "day") slots = Array.from({ length: 24 }, (_, h) => ({ t: today + h * 36e5, v: 0 }));
    else slots = Array.from({ length: p === "week" ? 7 : 30 }, (_, i) => ({ t: dayStart((p === "week" ? 6 : 29) - i, now), v: 0 }));
    for (const r of rows) { const s = slots.find((x) => (p === "day" ? Math.floor((r.t - today) / 36e5) === (x.t - today) / 36e5 : startOfDay(r.t) === x.t)); if (s) s.v += r.v; }
    if (p !== "day" && live != null) slots[slots.length - 1].v = Math.max(slots.at(-1).v, live); // a mai nap a mostani érték
    // Nap nézetben a statisztikába még be nem került lépések (a mostani érték − az eddigi összeg) az aktuális órához kerülnek
    if (p === "day" && live != null) { const sum = vals0(slots), h = new Date(now).getHours(); if (live > sum && slots[h]) slots[h].v += live - sum; }
    const dayGoal = p === "day" ? null : goal, vals = slots.map((s) => s.v), mx = Math.max(dayGoal || 0, ...vals, 1) * 1.12;
    const W = this._chartW(540), Hh = 190, top = 22, n = slots.length, slot = W / n, bw = slot * (n > 24 ? .66 : .58), lab = slot >= 26;
    const Y = (v) => top + (1 - v / mx) * (Hh - top);
    let s = "";
    if (dayGoal) s += `<line x1="0" x2="${W}" y1="${Y(dayGoal)}" y2="${Y(dayGoal)}" stroke="rgba(255,255,255,.35)" stroke-dasharray="4 4"/><text x="${W}" y="${Y(dayGoal) - 6}" text-anchor="end" font-size="11" fill="rgba(255,255,255,.6)">cél ${fmtInt(dayGoal)}</text>`;
    let bars = "";
    slots.forEach((x, i) => {
      const ok = dayGoal && x.v >= dayGoal, bh = Math.max(x.v > 0 ? 4 : 2, Hh - Y(x.v)), bx = i * slot + (slot - bw) / 2, cur = i === n - 1 && p !== "day";
      bars += `<rect x="${bx.toFixed(1)}" y="${(Hh - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${Math.min(8, bw / 2).toFixed(1)}" fill="rgba(140,197,154,${ok ? .85 : .4})"${cur ? ' stroke="rgb(140,197,154)" stroke-width="1.5" fill-opacity=".3"' : ""}/>`;
      if ((lab || (p === "month" && (i === n - 1 || x.v === Math.max(...vals)))) && x.v > 0) s += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(Hh - bh - 7).toFixed(1)}" text-anchor="middle" font-size="${n > 24 ? 10.5 : 12.5}" font-weight="600" fill="${ok ? "#d6f0dc" : "rgba(255,255,255,.85)"}">${p === "day" ? (x.v >= 1000 ? short(x.v) : Math.round(x.v)) : short(x.v)}</text>`;
    });
    const axis = p === "day" ? slots.map((x, i) => `<span>${i % 3 === 0 ? i : ""}</span>`) : p === "week" ? slots.map((x, i) => `<span class="${i === n - 1 ? "td" : ""}">${i === n - 1 ? "Ma" : DAYS[new Date(x.t).getDay()]}</span>`)
      : slots.map((x, i) => `<span class="${i === n - 1 ? "td" : ""}">${i === n - 1 ? "ma" : i % 7 === 0 ? `${new Date(x.t).getMonth() + 1}.${new Date(x.t).getDate()}.` : ""}</span>`);
    const days = p === "day" ? null : vals, total = vals.reduce((a, b) => a + b, 0);
    const best = Math.max(...vals), bi = vals.indexOf(best);
    const stats = p === "day" ? [["Ma összesen", fmtInt(total), ""], ["Legaktívabb óra", best ? `${bi}–${bi + 1}` : "–", best ? "h" : ""], ["Óránként átlag", fmtInt(total / Math.max(1, new Date().getHours() + 1)), ""]]
      : [["Napi átlag", fmtInt(total / days.length), ""], ["Legtöbb", fmtInt(best), p === "week" ? DAYS[new Date(slots[bi].t).getDay()] : `${new Date(slots[bi].t).getMonth() + 1}.${new Date(slots[bi].t).getDate()}.`],
        ["Cél teljesítve", dayGoal ? String(days.filter((v) => v >= dayGoal).length) : "–", dayGoal ? `/ ${days.length} nap` : ""]];
    return `<div class="chart"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" font-family="Inter, sans-serif">${s}<g class="bars">${bars}</g></svg></div>` +
      `<div class="ax" style="grid-template-columns:repeat(${n},1fr)">${axis.join("")}</div>${this._stats(stats)}`;
  }

  // súly: a mérések (Hét / Hónap: naponta az utolsó), skála, cél-vonal, az első és az utolsó felirattal; koppintásra buborék
  _weightHtml(rows, p, goal) {
    const now = Date.now(), start = dayStart(p === "day" ? 0 : p === "week" ? 6 : 29, now);
    let pts = rows.filter((r) => r.t >= start);
    if (p !== "day") { const byDay = new Map(); for (const r of pts) byDay.set(startOfDay(r.t), r); pts = [...byDay.values()]; }
    if (p === "day") { const prev = rows.filter((r) => r.t < start).at(-1); if (prev) pts = [prev, ...pts]; }
    if (!pts.length) { this._weightPts = []; return `<div class="empty">Ebben az időszakban nem volt mérés.</div>`; }
    const pv = pts.map((x) => x.v), near = goal && goal >= Math.min(...pv) - 1.5 && goal <= Math.max(...pv) + 1.5, vs = pv.concat(near ? [goal] : []), lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max(.3, (hi - lo) * .15), mn = lo - pad, mx = hi + pad;
    const W = this._chartW(514) - 28, Hh = 190, t0 = p === "day" ? Math.min(pts[0].t, start) : start, t1 = now;
    const X = (t) => pts.length === 1 ? W / 2 : 6 + ((t - t0) / (t1 - t0)) * (W - 12), Y = (v) => 14 + (1 - (v - mn) / (mx - mn)) * (Hh - 28);
    const step = (mx - mn) > 4 ? 1 : (mx - mn) > 1.6 ? 0.5 : 0.2, grid = [];
    for (let g = Math.ceil(mn / step) * step; g <= mx; g += step) grid.push(g);
    let s = grid.map((g) => `<line x1="0" x2="${W}" y1="${Y(g).toFixed(1)}" y2="${Y(g).toFixed(1)}" stroke="rgba(255,255,255,.07)"/><text x="${W + 6}" y="${(Y(g) + 4).toFixed(1)}" font-size="11" fill="rgba(255,255,255,.45)">${fmt1(g)}</text>`).join("");
    if (goal && !near) s += `<text x="4" y="${Hh - 4}" font-size="11" fill="rgba(255,255,255,.6)">cél ${fmt1(goal)} kg ${goal < lo ? "↓" : "↑"}</text>`;
    if (goal && near) s += `<line x1="0" x2="${W}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="rgba(255,255,255,.35)" stroke-dasharray="4 4"/><text x="4" y="${Y(goal) - 6}" font-size="11" fill="rgba(255,255,255,.6)">cél ${fmt1(goal)}</text>`;
    const line = pts.map((x) => `${X(x.t).toFixed(1)},${Y(x.v).toFixed(1)}`).join(" ");
    let curve = `<polygon points="${X(pts[0].t).toFixed(1)},${Hh} ${line} ${X(pts.at(-1).t).toFixed(1)},${Hh}" fill="url(#pwg)"/><polyline points="${line}" fill="none" stroke="rgb(126,196,230)" stroke-width="2.2" stroke-linejoin="round"/>`;
    curve += pts.map((x) => `<circle cx="${X(x.t).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="${pts.length > 20 ? 2.4 : 3.4}" fill="rgb(126,196,230)"/>`).join("");
    const lab = (i, up) => `<circle cx="${X(pts[i].t)}" cy="${Y(pts[i].v)}" r="5" fill="rgb(126,196,230)" stroke="#12161c" stroke-width="3"/><text x="${Math.min(W - 14, Math.max(14, X(pts[i].t)))}" y="${Y(pts[i].v) + (up ? -11 : 20)}" text-anchor="middle" font-size="12.5" font-weight="600" fill="#e6f3fa">${fmt1(pts[i].v)}</text>`;
    if (pts.length > 1) curve += lab(0, pts[0].v >= pts.at(-1).v);
    curve += lab(pts.length - 1, pts.at(-1).v > (pts[0]?.v ?? 0) || pts.length === 1);
    this._weightPts = pts.map((x) => ({ x: (X(x.t) / W) * 100, y: Y(x.v), v: x.v, t: x.t }));
    let tip = "";
    if (this._sel != null && this._weightPts[this._sel]) {
      const q = this._weightPts[this._sel], d = new Date(q.t);
      tip = `<svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><line x1="${(q.x / 100) * W}" x2="${(q.x / 100) * W}" y1="${q.y}" y2="${Hh}" stroke="rgba(255,255,255,.35)" stroke-dasharray="2 3"/><circle cx="${(q.x / 100) * W}" cy="${q.y}" r="6" fill="#fff" stroke="rgb(126,196,230)" stroke-width="3"/></svg>` +
        `<span class="tip" style="left:${q.x.toFixed(1)}%;top:${q.y - 10}px"><b>${fmt1(q.v)} kg</b><small>${d.toLocaleDateString("hu-HU", { month: "short", day: "numeric", weekday: "long" })} ${d.toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" })}</small></span>`;
    }
    const first = pts[0].v, last = pts.at(-1).v, diff = last - first;
    const stats = [[p === "day" ? "Előző mérés" : p === "week" ? "7 napja" : "30 napja", pts.length > 1 ? fmt1(first) : "–", pts.length > 1 ? "kg" : ""], ["Most", fmt1(last), "kg"],
      ["Változás", pts.length > 1 ? `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${fmt1(Math.abs(diff))}` : "–", pts.length > 1 ? "kg" : ""]];
    const axis = p === "day" ? [["", "left"], ["", ""], ["ma", "right"]] : [[new Date(start).toLocaleDateString("hu-HU", { month: "short", day: "numeric" }), "left"], ["", ""], ["ma", "right"]];
    return `<div class="chart" style="margin-right:28px"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" font-family="Inter, sans-serif"><defs><linearGradient id="pwg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(126,196,230)" stop-opacity=".3"/><stop offset="1" stop-color="rgb(126,196,230)" stop-opacity="0"/></linearGradient></defs>${s}<g class="curve">${curve}</g></svg>${tip}</div>` +
      `<div class="ax" style="grid-template-columns:1fr 1fr 1fr;margin-right:28px">${axis.map(([t, a], i) => `<span class="${i === 2 ? "td" : ""}" style="text-align:${a || "center"}">${t}</span>`).join("")}</div>${this._stats(stats)}`;
  }

  // a grafikon rajzolási szélessége = a doboz belső szélessége (így a feliratok nem torzulnak); változáskor újrarajzol
  _chartW(fallback) {
    const box = this.shadowRoot.querySelector("[data-s=chart]");
    if (box && !this._ro) { this._ro = new ResizeObserver(() => { const w = box.clientWidth; if (w && Math.abs(w - (this._lastW || 0)) > 4) { this._lastW = w; this._keys.chart = null; this._render(); } }); this._ro.observe(box); }
    return Math.round(box?.clientWidth || 0) || fallback;
  }

  _stats(list) { return `<div class="stats">${list.map(([l, v, u]) => `<div class="st"><small>${l}</small><b>${v}${u ? `<span>${u}</span>` : ""}</b></div>`).join("")}</div>`; }

  // testösszetétel: a bodymiscale attribútumai, minősítés a common/body-ranges.js-ből
  _renderBody(body, ba) {
    const key = body ? JSON.stringify(ba) : "none";
    this._put("body", key, (() => {
      if (!body) return "";
      const prof = { gender: ba.gender, age: ba.age, height: ba.height }, C = classify(prof, ba, { calculation_mode: this._c.calculation_mode, impedance_mode: this._c.impedance_mode });
      const imp = typeof ba.impedance === "number" ? ba.impedance : null;
      const chips = [C.body_type_text && `Testalkat <b>${escapeHtml(C.body_type_text)}</b>`, C.fat_mass_text && escapeHtml(C.fat_mass_text), imp && `Impedancia <b>${fmtInt(imp)} Ω</b>`].filter(Boolean);
      const tile = ([k, label]) => {
        const x = C[k];
        if (!x) return `<div class="bm"><div class="t"><span class="nm">${label}</span></div><div class="vv"><b style="color:var(--d-t3);font-weight:500;font-size:14px">nincs mérés</b></div><div class="zone"><i class="pl" style="flex:1"></i></div></div>`;
        const val = k === "ideal" ? `${x.value > 0 ? "+" : x.value < 0 ? "−" : ""}${fmt1(Math.abs(x.value))}` : k === "basal_metabolism" || k === "metabolic_age" || k === "body_score" ? fmtInt(x.value) : fmt1(x.value);
        const b = x.band;
        const bar = !b ? `<div class="zone"><i class="pl" style="flex:1"></i></div>`
          : b.plain ? `<div class="zone"><i class="pf" style="flex:${b.pos}"></i><i class="pl" style="flex:${100 - b.pos}"></i></div>`
          : `<div class="zone">${b.zones.map((z) => `<i class="z-${z.cls}" style="flex:${(z.to - z.from).toFixed(3)}"></i>`).join("")}${b.pos != null ? `<span class="m" style="left:${b.pos.toFixed(1)}%"></span>` : ""}</div>`;
        return `<div class="bm"><div class="t"><span class="nm">${label}</span>${x.status ? `<span class="pill s-${x.status.cls}">${escapeHtml(x.status.label)}</span>` : ""}</div>` +
          `<div class="vv"><b>${val}<small>${x.unit}</small></b>${x.range ? `<em>${escapeHtml(x.range)}</em>` : ""}</div>${x.bare ? "" : bar}</div>`;
      };
      const when = ba.last_measurement_time ? new Date(ba.last_measurement_time) : null;
      return `<div class="rs-t">Testösszetétel<small>${when ? `utolsó mérés: ${when.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })} ${when.toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" })}` : "még nincs mérés"}</small></div>
        <div class="blk" style="padding:12px">${chips.length ? `<div class="bhd">${chips.map((x) => `<span class="chip">${x}</span>`).join("")}</div>` : ""}
        <div class="bc">${BODY_KEYS.map(tile).join("")}</div>
        <div class="leg"><span><i style="background:rgba(126,196,230,.55)"></i>alacsony</span><span><i style="background:rgba(140,197,154,.7)"></i>normál</span><span><i style="background:rgb(120,205,150)"></i>kiváló</span><span><i style="background:rgba(242,184,75,.7)"></i>magas</span><span><i style="background:rgba(239,107,94,.7)"></i>túl magas</span><span>· a fehér jel a mostani érték</span></div></div>`; // a határokról és a becslésről szóló záró megjegyzés szándékosan kimaradt
    })());
  }

  _renderPhone() {
    const st = (s) => this._st(this._dev(s)), b = this._val(this._dev("battery_level")), bs = st("battery_state")?.state;
    const foc = this._st(this._dev("focus", "binary_sensor")), con = st("connection_type"), au = st("audio_output"), sto = this._val(this._dev("storage"));
    const key = [b, bs, foc?.state, con?.state, st("ssid")?.state, au?.state, sto, !!this._c.ring_action].join("|");
    this._put("phone", key, (() => {
      const chg = bs === "Charging" || bs === "Full", bc = b == null ? "var(--d-off)" : b > 50 ? "var(--d-ok)" : b > 20 ? "var(--d-warn)" : "var(--d-crit)";
      const conT = { "Wi-Fi": "Wi-Fi", Cellular: "Mobilnet", "No Connection": "Nincs net" }[con?.state] || con?.state || "–";
      // mobilnetnél a szolgáltató neve gyakran „--” (vagy unknown) – ilyenkor nem a nyers érték, hanem a „Kapcsolat” felirat áll (lent)
      const clean = (v) => (v == null || /^[\s\-–—]*$/.test(String(v)) || ["unknown", "unavailable", "none", "null"].includes(String(v).toLowerCase()) ? "" : String(v));
      const conS = clean(con?.state === "Wi-Fi" ? st("ssid")?.state : con?.state === "Cellular" ? (clean(st("sim_1")?.attributes?.["Carrier Name"]) || st("sim_1")?.state) : "");
      const a = String(au?.state || ""), al = a.toLowerCase(), builtin = ["built-in speaker", "speaker", "receiver"].includes(al);
      const auIcon = al.includes("airpods") || al.includes("headphone") ? "headphones-round" : al.includes("carplay") ? "car" : builtin ? "smartphone-vibration" : "bluetooth";
      const tile = (cls, c, icon, on, title, sub, attr) => `<button class="tile${cls}" ${attr} style="--c:${c}"><span class="ic">${iconSvg(icon, on)}</span><span class="tx"><b>${escapeHtml(title)}</b><small>${escapeHtml(sub || "")}</small></span></button>`;
      return [
        tile("", bc, chg ? "battery-charge" : b != null && b <= 20 ? "battery-low" : b != null && b <= 60 ? "battery-half" : "battery-full", true, b != null ? `${Math.round(b)}%` : "–",
          { Charging: "Töltődik", Full: "Feltöltve", "Not Charging": "Nincs töltőn" }[bs] || bs || "", `data-more="${this._dev("battery_level")}"`),
        this._c.ring_action ? tile("", "var(--d-hum)", "phone-calling", true, "Megcsörgetés", "néma módban is", "data-ring") /* nincs kiemelve, olyan, mint a többi csempe*/ : "",
        tile("", foc?.state === "on" ? "var(--d-device)" : "var(--d-off)", foc?.state === "on" ? "moon" : "bell", foc?.state === "on", "Fókusz", foc?.state === "on" ? "Bekapcsolva – néma" : "Kikapcsolva", `data-more="${this._dev("focus", "binary_sensor")}"`),
        tile("", con?.state === "Wi-Fi" ? "var(--d-hum)" : con?.state === "Cellular" ? "var(--d-heat)" : "var(--d-crit)", "wi-fi-router-minimalistic", false, conT, conS || "Kapcsolat", `data-more="${this._dev("connection_type")}"`),
        tile("", "var(--d-hum)", auIcon, false, builtin ? "Hangszóró" : a || "–", "Hang", `data-more="${this._dev("audio_output")}"`),
        tile("", sto == null ? "var(--d-off)" : sto > 20 ? "var(--d-ok)" : sto > 10 ? "var(--d-warn)" : "var(--d-crit)", "server-minimalistic", false, sto != null ? `${Math.round(sto)}% szabad` : "–", "Tárhely", `data-more="${this._dev("storage")}"`),
      ].join("");
    })());
  }
}
defineElement("house-person-detail-card", HousePersonDetailCard, { name: "Személy-ablak (Nappali)", description: "Lépés, súly, testösszetétel, telefon, térkép" });
