import { closeButtonCss } from "../common/popup-chrome.js";
import { HouseCard } from "../common/core/card.js";
import { escapeHtml, agoText, minutesSince } from "../common/core/format.js";
import { isUnavailable as UN } from "../common/core/state.js";
import { defineElement, moreInfo, fmtAttr, fmtState, handleAction, callService, callWS } from "../common/ha-compat.js";
import * as fx from "../common/animations.js";
import { openMenu, closeMenu } from "../common/menu.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles, iconOnCss } from "../common/design.js";
import { MARQUEE_CSS, fitMarqueeHtml } from "../common/marquee.js";

// =====================================================================================================================
// house-device-card – az Eszközök / Rendszer oldal eszközcsempéi a szobaablak dizájnjával (ikonkör, vékony nagy számok, kapszula gombok, csúszó választó,
// pezsgő csúszka, színes sarokív a bekapcsolt eszközön). A house-section-card rácsába való. Beállítás: { type: custom:house-device-card, kind, ... } az
// eszközök kártyái a szobaablak eszközablakában (house-view/device-popup.js) jelennek meg; ott a
//   popup attribútum: a csempe háttér nélkül, a fejléce az ablak fejléce, a végén bezáró X (house-device-close esemény); sub: további kártya.
//   Minden csempén: extras: [...] – kiegészítő chipek (lásd extrasHtml).
//   washer:   name, icon, status (binary_sensor), power (W), power_max, plug (switch), notify (input_boolean), today, month (kWh),
//             start (input_datetime), duration (perc), energy (kWh)
//   purifier: entity (fan), name, pm25, pm10, temp, hum, modes: [[érték, felirat], ...]
//   climate:  entity, name, outside? (kültéri hőmérő)
//   player:   entity, name, icon, extras: [{ e, name, icon } | { name, icon, tap_action }]  (switch / light / input_boolean: kapcsoló, select: választó,
//             tap_action: művelet-chip, pl. beállítás-ablak; sensor: érték; number: nem jelenik meg)
//   mini:     entity, name, icon, labels?: { állapot: felirat }  (egysoros csempe: kapcsolónál be/ki gomb, számnál az érték,
//             szöveges állapotnál az állapot a név alatt)
//   panel:    name, screen (switch), restart (button vagy lista), screens (switch-lista), icon   (szobapanel: kijelző be / ki,
//             újraindítás megerősítéssel; screen nélkül, pl. „mind az öt”: újraindítás, screens-szel „Kijelzők be” gomb is – mindet felkapcsolja)
//   batteries: exclude: [névrészletek], count: 9, below: 20     (minden elemes eszköz magától, a leggyengébbek elöl)
//   stat:     entity (%), name, icon, warn: 60, crit: 85        (érték + 24 órás görbe)
//   supplies: items: [{ e, name, icon, below: 15, color, dark, left?, left_unit? }] (kellékek szintje sávval; dark: sötét sáv világos körvonallal;
//             left: a hátralévő idő szenzora – „még N nap” a százalék előtt)
// Nincs tv és vacuum fajta (a tévének és a Porosnak saját ablaka van a 3D-s nézetben). Rajzolás: csak a figyelt entitások változásakor, illetve percenként
// (az „… órája” szövegek miatt); húzott csúszka alatt nem rajzol újra (a lenyíló lista a document.body-n van, a rajzolás nem zárja be).
// =====================================================================================================================

const HU_NUM = (v, d = 0) => (isFinite(v) ? Number(v).toLocaleString("hu-HU", { minimumFractionDigits: d, maximumFractionDigits: d }) : "–");
const ic = (i) => `<ha-icon icon="${escapeHtml(i)}"></ha-icon>`;
const dom = (e) => String(e).split(".")[0];

// „47 perce”, „2 órája”, „3 napja”
const ago = (iso) => agoText(minutesSince(iso));
// „ma 08:15”, „tegnap 09:26”, „nov. 8. 09:26”
const when = (ts) => {
  const d = new Date(ts), n = new Date();
  if (isNaN(d)) return "–";
  const t = d.toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(n) - day(d)) / 86400000);
  if (diff === 0) return `ma ${t}`;
  if (diff === 1) return `tegnap ${t}`;
  return `${d.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })} ${t}`;
};
const dur = (min) => (!isFinite(min) ? "–" : Math.round(min) < 60 ? `${Math.round(min)} p` : `${Math.floor(Math.round(min) / 60)} ó ${String(Math.round(min) % 60).padStart(2, "0")} p`);

const HVAC = {
  off: ["Ki", "mdi:power", "var(--c-off)"], heat: ["Fűtés", "mdi:fire", "var(--c-heat)"], cool: ["Hűtés", "mdi:snowflake", "var(--c-cool)"],
  dry: ["Szárítás", "mdi:water-percent", "var(--c-hum)"], fan_only: ["Ventilátor", "mdi:fan", "var(--c-cover)"], auto: ["Auto", "mdi:autorenew", "var(--c-accent)"],
  heat_cool: ["Auto", "mdi:autorenew", "var(--c-accent)"],
};
const HVAC_ORDER = ["off", "heat", "cool", "dry", "fan_only", "auto", "heat_cool"];
const FAN_HU = { auto: "Auto", low: "Alacsony", medium_low: "Közép-alacsony", mid: "Közepes", medium: "Közepes", medium_high: "Közép-magas", high: "Magas", turbo: "Turbó", quiet: "Csendes" };
const SWING_HU = { on: "Legyez", off: "Áll", up: "Fent", down: "Lent", default: "Alap",
  // a Gree 12 módja rövid magyar felirattal (a HA-fordítás hosszú – „Rögzített középső pozíció” –, a gép nyelvén akár angol, és a tableten a
  // ~140 px-es kapszulában „Rögzíte…”-re csonkulna): rögzített állás Fent / Felső / Közép / Alsó / Lent, lengetés egy sávban: „↕ …”
  swing_full: "Lengés", fixed_upmost: "Fent", fixed_middle_up: "Felső", fixed_middle: "Közép", fixed_middle_low: "Alsó", fixed_lowest: "Lent",
  swing_upmost: "↕ Fent", swing_middle_up: "↕ Felső", swing_middle: "↕ Közép", swing_middle_low: "↕ Alsó", swing_downmost: "↕ Lent" };
const PLAYER_HU = { playing: "Szól", paused: "Szünet", idle: "Tétlen", off: "Kikapcsolva", standby: "Készenlét", on: "Bekapcsolva", buffering: "Tölt…", unavailable: "Nem elérhető", unknown: "Nem elérhető" };
const PURIFIER_HU = { Auto: "Auto", Sleep: "Alvó", Favorite: "Kedvenc", Manual: "Kézi" };
// PM2.5 (µg/m³) → minősítés
const AIR = (v) => (!isFinite(v) ? ["–", "var(--c-off)"] : v <= 12 ? ["Kiváló", "var(--c-ok)"] : v <= 35 ? ["Jó", "var(--c-ok)"] : v <= 55 ? ["Közepes", "var(--c-warn)"] : ["Rossz", "var(--c-crit)"]);

const CSS = `
  :host { display: block; min-width: 0;
    --c-accent: #e6c27a; --c-heat: #f08a5d; --c-cool: #6fa8dc; --c-device: #a99bd6; --c-cover: #b8c4d0; --c-warn: #f2b84b; --c-crit: #ef6b5e; --c-hum: #7ec4e6;
    --c-off: #9aa3ad; --c-ok: #8cc59a; --txt-2: rgba(255,255,255,.70); --txt-3: rgba(255,255,255,.56); --line: rgba(255,255,255,.12); --btn: 48px; }
  * { box-sizing: border-box; }
  /* a csempe és a gazdaelem közötti.box is kitölti a rács sorát – auto magasnál a.t 100%-a nem hatna, és a szomszédnál alacsonyabb csempe alatt üres sáv maradt (az egy sorban álló csempék alja nem volt egy vonalban) */
  .box { height: 100%; }
  .t { --a: var(--c-off); position: relative; display: flex; flex-direction: column; gap: 12px; height: 100%; padding: 14px; color: #eef1f5;
    border: 1px solid rgba(255,255,255,.08); transition: opacity .3s;  background: var(--d-surface); border-color: transparent; border-radius: var(--d-r-block); }
  /* bekapcsolt eszköz: színes keretív a bal felső és a jobb alsó sarkon (a szobaablak szakaszai szerint) */
  .t.act::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1.5px; pointer-events: none;
    background: linear-gradient(135deg, var(--a) 0%, color-mix(in srgb, var(--a) 45%, transparent) 16%, transparent 34%, transparent 66%, color-mix(in srgb, var(--a) 45%, transparent) 84%, var(--a) 100%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;  display: none; }
  .t.un { opacity: .55; }
  .t > .h { flex: none; }
  .t:not(.un) { justify-content: space-between; } /* ha a szomszéd csempe magasabb, a többlet a blokkok között oszlik el */
  .t.un:not(:has(.ctl)) { justify-content: center; }
  /* a művelet-chip (data-act, pl. Beállítások → újraindítás) nem elérhető eszköznél is koppintható és nem halványabb – épp akkor kell */
  .t.un .chips > :not([data-act]), .t.un .rng { pointer-events: none; } .t.un .sel, .t.un .chip:not([data-act]) { opacity: .6; }
  ha-icon { display: inline-grid; place-items: center; }
  /* fejléc: ikonkör, név + állapot, jobbra a fő érték vagy gomb */
  .h { display: grid; grid-template-columns: 50px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; }
  .ico { position: relative; width: 50px; height: 50px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 26px;
    color: var(--c-off); cursor: pointer; overflow: visible; }
  .act .ico { color: var(--a);  background: color-mix(in srgb, var(--a) 22%, transparent); }
  .ico img { width: 100%; height: 100%; border-radius: 14px; object-fit: cover; }
  .ico.art { border-radius: 14px; }
  .run .ico::before, .run .ico::after { content: ""; position: absolute; inset: 0; border-radius: inherit; border: 2px solid color-mix(in srgb, var(--a) 55%, transparent);
    animation: halo 2.6s ease-out infinite; animation-delay: var(--sy, 0ms); pointer-events: none; }
  .run .ico::after { animation-delay: calc(var(--sy, 0ms) + 1.3s);  display: none; }
  @keyframes halo { from { transform: scale(1); opacity: .9; } to { transform: scale(1.45); opacity: 0; } }
  .nm { min-width: 0; cursor: pointer; }
  .nm b { display: block; font-weight: 600; letter-spacing: .2px; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm small { display: block; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm small i { font-style: normal; }
  .act .nm small i { color: var(--a);  font-weight: 600; }
  .hero { font-size: 34px; font-weight: 300; letter-spacing: -.5px; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .hero u { text-decoration: none; margin-left: 3px; font-size: 14px; font-weight: 400; letter-spacing: 0; }
  .hero.two { text-align: right; } .hero small { display: block; margin-top: 5px; font-size: 13px; font-weight: 400; letter-spacing: 0; }
  /* három adat egy sorban, kis címkével */
  .st { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 10px 0;  background: var(--d-surface); border: 0; border-radius: var(--d-r-inner); }
  .st > div { min-width: 0; padding: 0 10px 0 12px; }
  .st.s2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .st.w { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr); }
  .st > div + div { border-left: 1px solid rgba(255,255,255,.08);  border-left-color: transparent; }
  .st small { display: block; font-size: 12px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .st b { display: block; margin-top: 4px; font-size: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .st b u { text-decoration: none; margin-left: 2px; font-size: 13px; font-weight: 400; }
  /* gombsor: egyforma kapszulák */
  .ctl { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; align-items: center; }
  .btn { position: relative; height: var(--btn); min-width: 0; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14); color: #fff; font: inherit;
    font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; overflow: hidden; --mdc-icon-size: 22px;
    -webkit-tap-highlight-color: transparent; transition: transform .12s ease-out, background .2s, border-color .2s, color .2s;  border-color: transparent; background: var(--d-raised); font-size: 15px; }
  .btn:active { transform: scale(.96);  background: var(--d-pressed); }
  .btn:disabled { opacity: .3; pointer-events: none; }
  .btn.on { color: var(--a); }
  .btn.ask { color: var(--c-warn); }
  /* a megerősített hívás után 2 mp-ig „Elküldve” (mint a Beállítások gombjain) */
  .btn.sent, .chip.sent { color: var(--c-ok); }
  .btn.rnd { width: var(--btn); padding: 0; flex: none; }
  .set { text-align: center; font-size: 26px; font-weight: 300; letter-spacing: -.3px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .set u { text-decoration: none; font-size: 14px; margin-left: 2px; }
  .set b { font-weight: inherit; } /* a „cél” felirat lekerült */
  /* csúszó választó (mint a dokk szintválasztója) */
  .seg { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; padding: 4px; border-radius: 999px; border: 1px solid rgba(255,255,255,.08); }
  .seg button { position: relative; height: 40px; min-width: 0; padding: 0 6px; border: 1px solid transparent; border-radius: 999px; background: none; color: var(--txt-2); font: inherit; font-weight: 500;
    display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; overflow: hidden; --mdc-icon-size: 20px;
    -webkit-tap-highlight-color: transparent; transition: background .25s, color .25s, border-color .25s, transform .12s; }
  .seg button:active { transform: scale(.95); }
  .seg { position: relative; }
  .seg button { z-index: 1; }
  /* a lencse helye számolt (oszlopszám --n, kijelölt --i), mérés nélkül: átméretezéskor is a helyén marad */
  .seg .ind { position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px - (var(--n) - 1) * 4px) / var(--n)); transform: translateX(calc(var(--i) * (100% + 4px)));
    border-radius: 999px; overflow: hidden; pointer-events: none; z-index: 0;
     background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
  .seg .ind.off { opacity: 0; }
  .seg .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
     background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
  .seg {  background: var(--d-surface); border-color: transparent;  --fx: rgba(255,255,255,.9); } .ico { --fx: var(--a);  background: rgba(var(--d-off), .16); }
  /* kapszula választó (legördülő) */
  .row2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .sel { position: relative; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14); --mdc-icon-size: 20px; color: var(--txt-2); min-width: 0;  border-color: transparent; background: var(--d-raised); }
  .sel span { flex: none; font-size: 12px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; }
  .sel b { flex: 1; min-width: 0; text-align: left; color: #fff; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  button.house_button_30 { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s, border-color .2s; }
  button.house_button_30:active { transform: scale(.97);  background: var(--d-pressed); }
  .sel.open::after { transform: rotate(-135deg); margin-top: 4px; }
  .sel::after { content: ""; flex: none; width: 7px; height: 7px; margin: -4px 2px 0 0; border-right: 1.5px solid var(--txt-2); border-bottom: 1.5px solid var(--txt-2); transform: rotate(45deg); pointer-events: none; transition: transform .2s, margin .2s; }
  /* csúszka */
  .rng { display: grid; grid-template-columns: auto minmax(0, 1fr) 44px; align-items: center; column-gap: 10px; --mdc-icon-size: 22px; }
  .rng > button { width: 40px; height: 40px; border: 0; border-radius: 50%; background: none; color: var(--txt-2); display: grid; place-items: center; cursor: pointer; -webkit-tap-highlight-color: transparent; position: relative; }
  .rng > button.house_button_25 { color: var(--c-warn); }
  .rng > span { width: 40px; display: grid; place-items: center; color: var(--txt-2); }
  .rng em { font-style: normal; font-size: 14px; text-align: right; font-variant-numeric: tabular-nums; }
  input[type=range] { width: 100%; height: 36px; margin: 0; background: none; -webkit-appearance: none; appearance: none; --p: 50%; cursor: pointer; }
  input[type=range]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px;  background: linear-gradient(90deg, var(--c-accent) var(--p), var(--d-track) var(--p)); }
  input[type=range]::-moz-range-track { height: 6px; border-radius: 3px;  background: linear-gradient(90deg, var(--c-accent) var(--p), var(--d-track) var(--p)); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; margin-top: -8px; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.4); transition: transform .15s; }
  input[type=range]::-moz-range-thumb { width: 22px; height: 22px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
  input[type=range]:active::-webkit-slider-thumb { transform: scale(1.3); }
  /* kapcsoló- és értékchipek */
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { position: relative; display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 14px 0 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14);
    font: inherit; font-size: 14px; font-weight: 500; white-space: nowrap; cursor: pointer; --mdc-icon-size: 19px; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s, border-color .2s, color .2s; }
  .chip:active { transform: scale(.96); }
  .chip.ro { cursor: default; } .chip.ro b { color: #fff; font-weight: 500; }
  .chip.un, .chip:disabled { opacity: .45; pointer-events: none; }
  .chip.ok ha-icon { color: var(--c-ok); }
  .chips .sel { height: 40px; flex: 1 1 150px; }
  /* a falitableten legalább 44 px-es érintési felület, a látvány változása nélkül: a 40 px-es chipek, választók, szegmensgombok és a némítás gombja láthatatlan kiterjesztést kap (a szomszédos gombok közötti rés feléig, így nem fedik egymást). A.sel:after-je a nyíl, ezért:before a szegmensgomb nem magát vágja (overflow: hidden) – az a kiterjesztést is levágná, ezért a vágás a feliratra kerül. */
  .chip::after { content: ""; position: absolute; inset: -4px; border-radius: inherit; }
  button.house_button_30::before { content: ""; position: absolute; inset: -4px; border-radius: inherit; }
  .seg button { overflow: visible; } .seg button > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .seg button::after { content: ""; position: absolute; inset: -5px -2px; border-radius: inherit; }
  .rng > button::after { content: ""; position: absolute; inset: -2px; border-radius: 50%; }
  /* a tévé-csempe (logókártyák, alkalmazássor, távirányító) és a porszívó hibasávja megszűnt. Az egykori logószabály marad: a hangszóró borítóképére is hat (felülírja a fenti.ico img-t), így a látvány nem változik */
  .ico img { width: 74%; height: 74%; object-fit: contain; border-radius: 0; }
  /* teljesítménysáv (mosógép) */
  .bar { height: 4px; border-radius: 2px; overflow: hidden;  background: var(--d-track); }
  .bar i { display: block; height: 100%; width: 100%; border-radius: inherit; background: var(--a); transform-origin: 0 50%; transform: scaleX(var(--v, 0)); transition: transform .6s cubic-bezier(.2,.8,.2,1); }
  /* levegőminőség */
  .air { display: flex; align-items: flex-end; gap: 12px; }
  .air .hero { font-size: 41px; }
  .q { margin-bottom: 3px; height: 26px; padding: 0 10px; border-radius: 999px; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--qc);
     border: 0; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--qc) 38%, transparent); background: color-mix(in srgb, var(--qc) 12%, transparent); }
  .q::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--qc); }
  /* rendszer: érték + görbe */
  .sp { position: relative; height: 44px; margin: 0 -2px -2px; }
  .sp svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; transform-origin: 50% 100%; }
  .sp path.l { fill: none; stroke: var(--a); stroke-width: 1.5px; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .sp path.f { fill: color-mix(in srgb, var(--a) 14%, transparent); stroke: none; }
  .sum { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; } .sum .q { margin: 0; } .sum small { font-size: 14px; color: var(--txt-2); }
  /* kellékek */
  .sup { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 4px 28px; }
  /* az elemek szélesebb oszlopokban (a 9 elem: tableten 3 × 3, 1440-en 5 + 4, 1920-on 6 + 3 – nem 8 + 1, és a név nem vágódik le) */
  .sup.bt { grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); }
  .su { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; column-gap: 10px; row-gap: 5px; --mdc-icon-size: 20px; color: var(--txt-2); cursor: pointer;  margin: 0 -8px; padding: 8px; border-radius: var(--d-r-inner); }
  .su b { font-size: 14px; font-weight: 500; color: #eef1f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .su em { font-style: normal; font-size: 14px; font-variant-numeric: tabular-nums; color: var(--txt-2); }
  .su .bar { grid-column: 2 / -1; } .su .bar i { background: var(--bc, var(--c-cover)); }
  /* sötét (fekete toner) sáv: világos körvonallal, hogy a sötét üvegen is látsszon */
  .su.dk .bar { height: 6px; } .su.dk .bar i { box-shadow: inset 0 0 0 1px rgba(255,255,255,.5); }
  .su.low em, .su.low ha-icon { color: var(--c-warn); } .su.low .bar i { background: var(--c-warn); }
  @media (prefers-reduced-motion: reduce) { .run .ico::before, .run .ico::after { animation: none; opacity: .5; transform: scale(1.15); } .bar i { transition: none; } }
  ${fx.FX_CSS}
  /* a ki nem férő felirat fut (common/marquee.js stílusa; a feliratokat a _fitMq jelöli meg mérés után) */
  ${MARQUEE_CSS}
  /* a gomb felirata alapból a párnázásba is kilóghat (a rövid „Szünet”, „Haza” telefonon így fér ki); csak a hosszú megerősítő felirat szűkül és fut */
  .btn.ask > span, .btn.sent > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  /* telefonon a chipsor választója a tartalmához méreteződik és szükség esetén külön sorba törik – a hosszú címke („FELMOSÁS”) mellett különben nem maradna hely az értéknek (0 px-re szűkülne) */
  @media (max-width: 640px) { .chips .sel { flex-basis: auto; } }
  /* kinézet A csempe keret nélküli, halvány kitöltés; a bekapcsolt eszköz a saját színével árnyalt, belső gyűrűvel (a sarokív helyett), az ikonkör telt ikonnal. Gomb, választó, chip: emelt kapszula, lenyomva erősebb; aktív: árnyalt kitöltés + gyűrű. Az adatsor elválasztó vonalai helyett halvány belső mező. Futás közben álló gyűrű az ikonkör körül. */
  ${HOST_TOKENS_CSS}
  .t.act { background: color-mix(in srgb, var(--a) 12%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--a) 38%, transparent); }
  .ico.art { background: none; }
  /* futás: a szobaablak mintájára álló gyűrű az ikonkör körül (a végtelen halo helyett – nyugalomban semmi nem mozog) */
  .run .ico::before { animation: none; inset: -5px; border: 2px solid color-mix(in srgb, var(--a) 45%, transparent); opacity: 1; transform: none; }
  .nm b { font-size: 16px; }
  .nm small { font-size: 13px; color: var(--d-t2); }
  .hero u, .set u, .st b u { color: var(--d-t2); }
  .hero small, .hero.dim { color: var(--d-t3); }
  .st small, .sel span { color: var(--d-t3); }
  .st b { font-weight: 600; }
  /* a klíma célhőfoka: −/+ egy kapszulában (thermostat-tile.step / szobaablak mintája), középen „24,5°” */
  .ctl.tc { grid-auto-flow: row; grid-template-columns: 84px minmax(0, 1fr) 84px; gap: 0; height: var(--btn); padding: 4px; box-sizing: border-box;
    border-radius: 26px; background: rgba(255,255,255,.07); }
  .ctl.tc .btn { height: 100%; padding: 0; border-radius: 22px; }
  .ctl.tc .set { line-height: 1; font-size: 24px; font-weight: 400; letter-spacing: 0; } /* felirat nélkül nagyobb, nem félkövér */
  .ctl.tc .set u { display: none; }
  .ctl.tc .set b::after { content: "°"; } .ctl.tc .set.na b::after { content: none; }
  .btn.on { border-color: transparent; background: color-mix(in srgb, var(--a) 20%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--a) 50%, transparent); }
  .btn.ask, .chip.ask { border-color: transparent; background: rgba(var(--d-warn), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .5); }
  .btn.sent, .chip.sent { border-color: transparent; background: rgba(var(--d-ok), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-ok), .5); }
  .seg button { font-size: 15px; }
  /* a választó lencséje semleges fehér (a szintválasztó / személy-ablak / előrejelzés mintájára), a kijelölt felirat fehér; az állapot saját színét csak a csak-ikonos gomb (klíma-mód) ikonja viszi – a lencse nem színes, a szikrák fehérek */
  .seg button.house_button_25 { color: #fff; }
  .seg button.house_button_25:not(:has(> span)) { color: var(--sc, #fff); }
  .sel b { font-size: 15px; }
  /* a nyitott lenyíló gombja semleges (lenyomott felület), mint a lista kijelölése (common/menu.js) – az arany csak hangsúly */
  button.house_button_30.open { border-color: transparent; background: var(--d-pressed); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
  .rng em { color: #fff; font-weight: 600; }
  .chip { border-color: transparent; background: var(--d-raised); color: var(--d-t2); }
  .chip:active { background: var(--d-pressed); }
  .chip.on { border-color: transparent; color: rgb(var(--d-accent)); background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .38); }
  .chip.ro { background: var(--d-surface); }
  .su:active { background: var(--d-pressed); }
  ${iconOnCss(":is(.act .ico, .btn.on, .chip.on, .seg button.house_button_25)")}
  /* telefonon a gombsor gombjai kisebb párnázással megszűnt, a párnázás marad – a többi gombsor látványa ne változzon) */
  @media (max-width: 640px) { .ctl .btn { padding: 0 4px; } }
  /* popup mód – az eszközablak (house-view/device-popup.js) első kártyája: a csempe saját háttere, kerete, párnázása nélkül (az ablak üvege a felület, a csempe fejléce az ablak fejléce), a fejléc végén a bezáró X (a felugró ablakok.x gombjának kinézetével). A sub módú kártyák (az ablak további kártyái, pl. a kellékek) blokkok maradnak, mint az oldalon */
  :host([popup]) .t, :host([popup]) .t.act { padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
  :host([popup]) .t.act::before { display: none; }
  :host([popup]) .t:not(.un) { justify-content: flex-start; }
  :host([popup]) .t > .h { grid-template-columns: 50px minmax(0, 1fr) auto auto; }
  :host([popup]) .t > .h > .dx { grid-column: 4; }
  :host([popup][back]) .t > .h { grid-template-columns: 48px 50px minmax(0, 1fr) auto auto; }
  :host([popup][back]) .t > .h > .dx { grid-column: 5; }
  :host([popup][back]) .t > .h > .dx.db { grid-column: 1; grid-row: 1; }
  ${closeButtonCss(".dx")} /* a felugró ablakok közös bezárója (common/popup-chrome.js) */
  /* az eszközablakban (popup / sub) a chipsor egyforma széles cellákból álló rács, amely kitölti a sort – soronként kettő; pontosan háromnál, ha elfér (≥ 380 px), egy sorban három; páratlan számnál az utolsó a teljes sort kitölti. A felirat ami nem fér ki, fut (_fitMq). Az oldalakon (Rendszer) a régi, tartalomhoz igazodó chipsor marad */
  :host([popup]) .box, :host([sub]) .box { container: dvbox / inline-size; }
  :host([popup]) .chips, :host([sub]) .chips { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  :host([popup]) .chips > *, :host([sub]) .chips > * { min-width: 0; justify-content: center; }
  :host([popup]) .chips > :last-child:nth-child(odd), :host([sub]) .chips > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  :host([popup]) .chip > span, :host([sub]) .chip > span { min-width: 0; }
  :host([popup]) .chip > b, :host([sub]) .chip > b { flex: none; }
  /* a választó chipben keskeny cellában (telefon) a címke rövidül („FEHÉR Z…”), az érték mindig egészben látszik */
  :host([popup]) .chips .sel > span, :host([sub]) .chips .sel > span { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  :host([popup]) .chips .sel > b, :host([sub]) .chips .sel > b { flex: 1 0 auto; }
  @container dvbox (min-width: 380px) {
    :host([popup]) .chips:has(> :nth-child(3):last-child), :host([sub]) .chips:has(> :nth-child(3):last-child) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    :host([popup]) .chips:has(> :nth-child(3):last-child) > :last-child, :host([sub]) .chips:has(> :nth-child(3):last-child) > :last-child { grid-column: auto; }
  }
  /* a kellék hátralévő ideje (supplies left) a százalék előtt, halványan */
  .su em small { font-size: 13px;  color: var(--d-t3); }
`;

export class HouseDeviceCard extends HouseCard {
  setConfig(c) {
    if (!c || !KINDS[c.kind]) throw new Error(`house-device-card: ismeretlen kind (${c?.kind})`);
    this._c = c;
    this._last = null; this._html = null;
    if (!this.shadowRoot) {
      adoptSharedStyles(this.attachShadow({ mode: "open" }));
      this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="box"></div>`;
      this._bind();
      // átméretezéskor (elforgatás, rács-váltás, első megjelenés) újramérjük, mely felirat nem fér ki (futószöveg)
      new ResizeObserver(() => this._fitMq()).observe(this.shadowRoot.querySelector(".box"));
    }
  }

  set hass(h) {
    this._hass = h;
    const deps = [...KINDS[this._c.kind].deps(this._c, h), ...(this._c.extras || []).map((x) => x.e).filter(Boolean)], sig = deps.map((e) => h.states[e]), min = Math.floor(Date.now() / 60000);
    if (this._last && this._min === min && sig.length === this._last.length && sig.every((s, i) => s === this._last[i])) return;
    this._last = sig; this._min = min;
    this._render();
  }

  getCardSize() { return 4; }

  // húzott csúszka alatt nem rajzolunk újra (elveszne a fogás); a lenyíló lista a csempétől független (document.body)
  _busy() { return this._drag; }

  // csak a saját nyitott listáját zárja be (a közös closeMenu bármelyik kártyáét bezárná), és leállnak az újrarajzoló időzítők
  //   (lencse, célhőfok); a függő célhőfok-hívás (600 ms) még kimegy. Visszacsatolva a következő hass újrarajzol.
  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._menuAnchor?.classList.contains("open")) closeMenu();
    this._menuAnchor = null;
    clearTimeout(this._segTimer); clearTimeout(this._tempPendingTimer);
    this._last = this._html = null;
  }

  // klíma célhőfok lépése: a gyors koppintások a függő célhoz adódnak (nem a még régi állapothoz), a klíma min / max határáig; a
  // hívás 0,6 mp nyugalom után egyszer megy ki. A függő érték 5 mp-ig él – addigra az állapot megjön, vagy visszaáll a valódira.
  _tempStep(e, d) {
    const a = this._hass?.states[e]?.attributes || {}, p = this._tempPending, live = p && p.e === e && Date.now() < p.until;
    const v = Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 16, Math.round(((live ? p.v : a.temperature ?? 22) + d) * 10) / 10));
    clearTimeout(p?.t); clearTimeout(this._tempPendingTimer);
    this._tempPending = { e, v, until: Date.now() + 5000, t: setTimeout(() => {
      if (v === this._hass?.states[e]?.attributes?.temperature) return;
      this._call("climate.house_climate_4", { entity_id: e, temperature: v }); // hibánál a csempe megrázkódik (_call)
    }, 600) };
    this._tempPendingTimer = setTimeout(() => { this._tempPending = null; this._html = null; this._render(); }, 5100);
    this._html = null; this._render();
  }

  _render() {
    if (!this._hass) return;
    if (this._busy()) { this._pend = true; return; }
    this._pend = false;
    const html = KINDS[this._c.kind].html.call(this, this._c, this._hass);
    if (html === this._html) return;
    this._html = html;
    const box = this.shadowRoot.querySelector(".box"), first = !box.firstChild, before = first ? null : fxSnap(box);
    box.innerHTML = html;
    // popup módban (eszközablak) a fejléc végén a bezáró X – a kattintása house-device-close eseményt küld (device-popup.js zárja az ablakot)
    if (this.hasAttribute("popup")) box.querySelector(".t > .h")?.insertAdjacentHTML("beforeend", `<button class="dx" title="Bezár"><ha-icon icon="mdi:close"></ha-icon></button>`);
    // a szobaablakból nyitott eszközablakban (back attribútum) a fejléc elején ‹ – house-device-back esemény (device-popup.js: vissza a szobaablakhoz)
    if (this.hasAttribute("popup") && this.hasAttribute("back")) box.querySelector(".t > .h")?.insertAdjacentHTML("afterbegin", `<button class="dx db" title="Vissza a szobához"><ha-icon icon="mdi:chevron-left"></ha-icon></button>`);
    box.style.setProperty("--sy", `-${Date.now() % 2600}ms`); // a lüktetés ne induljon újra minden rajzolásnál
    for (const r of box.querySelectorAll("input[type=range]")) r.style.setProperty("--p", `${((r.value - r.min) / ((r.max - r.min) || 1)) * 100}%`);
    this._segApplyPending(box);
    KINDS[this._c.kind].after?.call(this, this._c, this._hass);
    // előbb minden írás, aztán egy menetben a feliratok mérése (_fitMq), a mozgások a végén – különben a mérés a mozgások írásai után,
    //   feliratonként írással váltakozva futna (annyi tördelés, ahány felirat), és a felpörgő szám „0”-jával mérne
    this._fitMq();
    if (!first) fxChange(box, before); // az első rajzolás nem animál (az adat azonnal látszik)
  }

  // az eszközablakban (popup / sub) a rácsba tett chipek felirata is fut, ha nem fér ki két menetben – előbb minden felirat jelölése
  // (írás), aztán egyben a mérés (egy tördelés); a közös fitMarqueeHtml csak a ki nem férő
  //   vagy épp futó feliratot kapja. A kiférő felirat kulcsa törlődik: ha később (más szélességnél) kilóg, újramérendő
  _fitMq() {
    const els = [...this.shadowRoot.querySelectorAll(this.hasAttribute("popup") || this.hasAttribute("sub") ? `${MQ_SEL}, .chips .chip > span` : MQ_SEL)];
    for (const el of els) { el.classList.add("mqb"); el._mqHtml ??= el.innerHTML; }
    const go = els.map((el) => el.classList.contains("run") || (el.offsetWidth > 0 && el.scrollWidth > el.clientWidth + 1));
    els.forEach((el, i) => { if (go[i]) fitMarqueeHtml(el, el._mqHtml); else el._mqKey = null; });
  }

  // választó (.seg) – a lencse koppintáskor (optimistán) átúszik, nem várja meg a HA visszajelzését; a visszajelzéskor nem ugrik. A függő
  // választás 5 mp-ig él: addig az újrarajzolás is a koppintott elemen tartja a lencsét; ha a HA nem azt jelenti vissza (hiba), utána a valódi
  // állapotra úszik vissza (fxChange → lens).
  _segTap(sg, b) {
    const btns = [...sg.querySelectorAll("button")], to = btns.indexOf(b), from = +sg.dataset.i;
    if (to < 0 || to === from) return;
    this._segPend = { key: fxKey(b), until: Date.now() + 5000 };
    segSelect(sg, b, to);
    fx.lens(sg, from, to);
    clearTimeout(this._segTimer);
    this._segTimer = setTimeout(() => { this._segPend = null; this._html = null; this._render(); }, 5100);
  }

  // a függő választás az új rajzon: ha a HA már ezt jelenti, a függés véget ér; különben a lencse a koppintott elemen marad
  _segApplyPending(box) {
    const p = this._segPend;
    if (!p) return;
    if (Date.now() > p.until) { this._segPend = null; return; }
    const b = [...box.querySelectorAll(".seg button")].find((x) => fxKey(x) === p.key);
    if (!b) return;
    if (b.classList.contains("on")) { this._segPend = null; clearTimeout(this._segTimer); return; }
    const sg = b.closest(".seg");
    segSelect(sg, b, [...sg.querySelectorAll("button")].indexOf(b));
  }

  // minden hívás a közös hívón át (common/ha-compat: callService) – különben a lenyíló választó és a csúszka hívásai kezeletlen
  // ígéret-elutasítást adnának („Uncaught (in promise)”), visszajelzés nélkül. Hibánál a megadott elem (el; ha nincs, a csempe)
  // megrázkódik. Visszatérés: true / false (nem utasít el)
  _call(svc, data, el) { const [d, s] = svc.split("."); return callService(this._hass, d, s, data, undefined, () => fx.shake(el?.isConnected ? el : this.shadowRoot.querySelector(".t"))); }

  _bind() {
    const r = this.shadowRoot;
    fx.bindTapFx(r, ".btn, .chip:not(.ro), .seg button, .rng > button, button.house_button_30"); // a bezáró (.dx) mozgása a közös keretből
    r.addEventListener("click", (ev) => {
      if (ev.target.closest(".db")) { this.dispatchEvent(new CustomEvent("house-device-back", { bubbles: true, composed: true })); return; } // vissza a szobaablakhoz
      if (ev.target.closest(".dx")) { this.dispatchEvent(new CustomEvent("house-device-close", { bubbles: true, composed: true })); return; } // popup mód
      const mi = ev.target.closest("[data-mi]");
      const act = ev.target.closest("button[data-act]");
      if (act) { handleAction(this, this._hass, this._c.extras[+act.dataset.act].tap_action, this._c.entity); return; } // pl. beállítás-ablak (browser_mod popup)
      const mn = ev.target.closest("button[data-menu]");
      if (mn) { // a gomb megjegyezve – a lecsatolás csak a saját listát zárja (disconnectedCallback)
        openMenu((this._menuAnchor = mn), JSON.parse(mn.dataset.o), mn.dataset.cur, (v) => this._call(mn.dataset.s, { entity_id: mn.dataset.e, [mn.dataset.k]: v }, mn));
        return;
      }
      const b = ev.target.closest("button[data-s]");
      if (!b) { if (mi) moreInfo(this, mi.dataset.mi); return; }
      if (b.dataset.cf && !b.classList.contains("ask")) { // megerősítés: második koppintásra fut (3 mp-ig)
        // az eredeti felirat egyszer kerül félre (az „Elküldve” alatti újabb koppintás se azt állítsa vissza)
        const lbl = b.querySelector("span");
        if (lbl && b._lbl == null) b._lbl = lbl.textContent; // a futó felirat is egy példányban áll (common/marquee.js) – a szövege az eredeti
        // egységes megerősítő szöveg (mint a house-settings-card): „Biztos? Koppints újra”; ha nem fér ki, fut
        b.classList.remove("sent"); b.classList.add("ask"); setLabel(lbl, "Biztos? Koppints újra");
        fx.attention(b);
        clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove("ask"); setLabel(lbl, b._lbl); }, 3000);
        return;
      }
      if (b.dataset.cf) {
        // Megerősítve – a gomb kilép a „Biztos?” állapotból, és 2 mp-ig „Elküldve” (mint a house-settings-card _press-e). Különben a hívás után még 3
        // mp-ig „Biztos?” maradna, és minden újabb koppintás újra elküldené (3 koppintás = 2 újraindítás; „Mind az öt panel”: mind kétszer). A következő
        // koppintás így újra megerősítést kér.
        const lbl = b.querySelector("span");
        clearTimeout(b._t); b.classList.remove("ask"); b.classList.add("sent"); setLabel(lbl, "Elküldve");
        fx.confirmFx(b);
        b._t = setTimeout(() => { b.classList.remove("sent"); setLabel(lbl, b._lbl); }, 2000);
      }
      if (b.dataset.tstep) { this._tempStep(b.dataset.e, +b.dataset.tstep); return; }
      const sg = b.closest(".seg"); if (sg) this._segTap(sg, b); // a lencse azonnal átúszik (optimista)
      // sikertelen hívásnál a gomb megrázkódik (a koppintás-hullámot és az ikon mozdulatát a fx.bindTapFx adja)
      const sent = this._call(b.dataset.s, { entity_id: b.dataset.e, ...(b.dataset.d ? JSON.parse(b.dataset.d) : {}) }, b);
      // a megerősített gomb sikertelen hívásnál kilép az „Elküldve” állapotból, és újra a saját nevét mutatja (mint a
      // house-settings-card _press-e) – különben megrázkódna, de 2 mp-ig „Elküldve” maradna (pl. „Mind az öt panel” újraindítása)
      if (b.dataset.cf) sent.then((ok) => { if (ok || !b.classList.contains("sent")) return; clearTimeout(b._t); b.classList.remove("sent"); setLabel(b.querySelector("span"), b._lbl); });
    });
    r.addEventListener("input", (ev) => {
      const t = ev.target;
      if (t.type !== "range") return;
      this._drag = true;
      t.style.setProperty("--p", `${((t.value - t.min) / ((t.max - t.min) || 1)) * 100}%`);
      const em = t.parentElement.querySelector("em"); if (em) em.textContent = `${Math.round(((t.value - t.min) / ((t.max - t.min) || 1)) * 100)}%`;
    });
    r.addEventListener("change", (ev) => {
      const t = ev.target;
      if (!t.dataset.s) return;
      const v = t.type === "range" ? +t.value / (+t.dataset.div || 1) : t.value;
      this._call(t.dataset.s, { entity_id: t.dataset.e, [t.dataset.k]: v }, t.closest(".rng") || t);
      this._drag = false;
    });
    for (const e of ["pointerup", "pointercancel"]) r.addEventListener(e, () => { if (this._drag) setTimeout(() => { this._drag = false; if (this._pend) this._render(); }, 600); });
  }
}

// ---- animációk: a mozgások a közös common/animations.js-ből jönnek, itt csak az dől el, mikor melyik fut ------------------------
// a rajzolás előtti állapot: mely vezérlők aktívak, hol áll a választók lencséje, be van-e kapcsolva a csempe, mik a nagy számok
const FX_NUM = ".hero, .set, .st b, .chip.ro b";
const fxBlocks = (box) => [...(box.querySelector(".t")?.children || [])].map((x) => x.className.split(" ")[0]);
const fxKey = (b) => `${b.dataset.s}|${b.dataset.e}|${b.dataset.d || ""}`;
function fxSnap(box) {
  return { on: new Set([...box.querySelectorAll("button.house_button_25")].map(fxKey)), act: !!box.querySelector(".t.act"), segs: [...box.querySelectorAll(".seg")].map((g) => +g.dataset.i),
    nums: [...box.querySelectorAll(FX_NUM)].map((n) => parseFloat(n.textContent.replace(",", "."))), blocks: fxBlocks(box) };
}
// állapotváltás: a választó lencséje átúszik, az újonnan aktív gomb felpattan, a csempe be- / kikapcsol, a megváltozott szám begördül
function fxChange(box, was) {
  if (!was) return;
  box.querySelectorAll(".seg").forEach((g, k) => { const to = +g.dataset.i, from = was.segs[k]; if (from != null && to >= 0 && to !== from) fx.lens(g, from, to); });
  for (const b of box.querySelectorAll("button.house_button_25")) if (!b.closest(".seg") && !was.on.has(fxKey(b))) { fx.pop(b); fx.spinIn(b.querySelector("ha-icon")); }
  const t = box.querySelector(".t"), ico = box.querySelector(".ico");
  if (t && ico && t.classList.contains("act") !== was.act) { if (was.act) fx.tileOff(ico.firstElementChild); else fx.tileOn(t, ico, ico.firstElementChild); }
  // új blokk a csempén (pl. a mosógép induláskor megjelenő sávja): beúszik, a gombjai sorban
  const had = was.blocks || [], now = fxBlocks(box);
  if (now.join() !== had.join()) [...(t?.children || [])].forEach((x) => {
    const k = x.className.split(" ")[0];
    if (had.includes(k)) return;
    fx.enter(x, 0, 0);
    [...x.children].slice(0, 12).forEach((b, i) => fx.slideIn(b, i, 60));
  });
  else box.querySelectorAll(FX_NUM).forEach((n, k) => {
    const v = parseFloat(n.textContent.replace(",", ".")), o = was.nums[k];
    if (!isFinite(v) || !isFinite(o) || v === o) return;
    fx.roll(n, v - o);
    if (n.classList.contains("set")) fx.tint(n, v > o ? "var(--c-heat)" : "var(--c-cool)");
  });
}

// ---- közös részek ------------------------------------------------------------------------------------------------------
const head = (icon, name, sub, right, e, art) =>
  `<div class="h"><div class="ico${art ? " art" : ""}" data-mi="${escapeHtml(e)}">${art ? `<img src="${escapeHtml(art)}" alt="">` : ic(icon)}</div>` +
  `<div class="nm" data-mi="${escapeHtml(e)}"><b>${escapeHtml(name)}</b><small>${sub}</small></div>${right || ""}</div>`;
const btn = (svc, e, icon, label, o = {}) =>
  `<button class="btn${o.on ? " on" : ""}${o.rnd ? " rnd" : ""}" data-s="${svc}" data-e="${escapeHtml(e)}"${o.d ? ` data-d='${escapeHtml(JSON.stringify(o.d))}'` : ""}${o.dis ? " disabled" : ""}` +
  `${o.title ? ` title="${escapeHtml(o.title)}"` : ""}>${icon ? ic(icon) : ""}${label ? `<span>${escapeHtml(label)}</span>` : ""}</button>`;
const seg = (svc, e, key, opts, cur) => {
  const i = opts.findIndex(([v]) => v === cur), sc = i >= 0 && opts[i][3] ? `--sc:${opts[i][3]};` : "";
  return `<div class="seg" style="--n:${opts.length};--i:${Math.max(0, i)};${sc}" data-i="${i}"><i class="ind${i < 0 ? " off" : ""}"><i class="sh"></i></i>` +
    opts.map(([v, label, icon, col]) => `<button class="${v === cur ? "on" : ""}" data-s="${svc}" data-e="${escapeHtml(e)}" data-d='${escapeHtml(JSON.stringify({ [key]: v }))}'` +
      `${col ? ` style="--sc:${col}"` : ""}${icon && !label ? ` title="${escapeHtml(HVAC[v]?.[0] || v)}"` : ""}>${icon ? ic(icon) : ""}${label ? `<span>${escapeHtml(label)}</span>` : ""}</button>`).join("") + `</div>`;
};
// a választó kijelölése a DOM-ban (a lencse helye: --i; a kijelölt gomb saját színe: --sc) – az optimista lencséhez
function segSelect(sg, b, i) {
  sg.style.setProperty("--i", i); sg.dataset.i = i;
  const sc = b.style.getPropertyValue("--sc"); if (sc) sg.style.setProperty("--sc", sc);
  sg.querySelector(".ind")?.classList.remove("off");
  for (const x of sg.querySelectorAll("button")) x.classList.toggle("on", x === b);
}
// az elemes eszközök listája konfigonként: újra csak az entitás-regiszter változásakor vagy 5 percenként (különben minden
// állapotfrissítéskor mind a ~2400 entitást végignézné)
const BATTERY_IDS = new WeakMap();
const batteryIds = (c, h) => {
  const k = BATTERY_IDS.get(c), now = Date.now();
  if (k && k.reg === h.entities && now - k.at < 300000) return k.ids;
  const ids = Object.keys(h.states).filter((e) => e.startsWith("sensor.") && h.states[e].attributes.device_class === "battery" && !(c.exclude || []).some((x) => e.includes(x)));
  BATTERY_IDS.set(c, { reg: h.entities, at: now, ids });
  return ids;
};

// saját lenyíló választó (a böngésző <select> listája nem illett a dizájnhoz) – a lista: openMenu
const select = (svc, e, key, opts, cur, cap, icon) =>
  `<button class="sel" data-menu data-s="${svc}" data-e="${escapeHtml(e)}" data-k="${key}" data-cur="${escapeHtml(cur ?? "")}" data-o='${escapeHtml(JSON.stringify(opts))}' aria-haspopup="listbox">` +
  `${icon ? ic(icon) : ""}${cap ? `<span>${escapeHtml(cap)}</span>` : ""}<b>${escapeHtml((opts.find(([v]) => v === cur) || [0, !cur || cur === "unavailable" || cur === "unknown" ? "–" : cur])[1])}</b></button>`;
const stat3 = (items) => `<div class="st">${items.map(([l, v, u]) => `<div><small>${escapeHtml(l)}</small><b>${v}${u ? `<u>${u}</u>` : ""}</b></div>`).join("")}</div>`;
const stat2 = (items) => stat3(items).replace('class="st"', 'class="st s2"');
const stat3w = (items) => stat3(items).replace('class="st"', 'class="st w"');
// konnektor-jelzés: bekapcsolva csak felirat (innen nem kapcsolható ki); ha ki van kapcsolva, visszakapcsolható
const plugChip = (e, s) => UN(s) ? `<span class="chip ro un">${ic("mdi:power-socket-de")}<span>Konnektor</span><b>–</b></span>`
  : s.state === "on" ? `<span class="chip ro ok" data-mi="${escapeHtml(e)}">${ic("mdi:power-socket-de")}<span>Konnektor</span><b>áram alatt</b></span>`
    : `<button class="chip ask" data-s="homeassistant.turn_on" data-e="${escapeHtml(e)}">${ic("mdi:power-plug-off-outline")}<span>Nincs áram · bekapcsolás</span></button>`;
// kiegészítő chipek (minden csempén: extras: [...]): kapcsoló (switch / light / input_boolean), választó (select; labels: { opció: felirat }),
// érték (sensor; unit: saját mértékegység), gomb (button), művelet (tap_action – pl. beállítás-ablak); number / input_number: nem jelenik meg.
function extrasHtml(c, h) {
  return (c.extras || []).map((x, i) => {
    if (x.tap_action) return `<button class="chip" data-act="${i}">${ic(x.icon || "mdi:tune-variant")}<span>${escapeHtml(x.name)}</span></button>`;
    const es = h.states[x.e], d = dom(x.e), eun = UN(es);
    if (!es) return "";
    if (d === "select" || d === "input_select") return select(`${d}.select_option`, x.e, "option", (es.attributes.options || []).map((o) => [o, x.labels?.[o] ?? fmtState(h, es, o)]), es.state, x.name, x.icon);
    if (d === "sensor" || d === "binary_sensor") { const v = parseFloat(es.state), un = x.unit ?? es.attributes.unit_of_measurement;
      return `<span class="chip ro${eun ? " un" : ""}" data-mi="${escapeHtml(x.e)}">${ic(x.icon || "mdi:information-outline")}<span>${escapeHtml(x.name)}</span><b>${eun ? "–" : isFinite(v) ? `${HU_NUM(v)}${un ? ` ${escapeHtml(un)}` : ""}` : escapeHtml(fmtState(h, es))}</b></span>`; }
    if (d === "button" || d === "input_button") return `<button class="chip${eun && es.state !== "unknown" ? " un" : ""}" data-s="${d}.press" data-e="${escapeHtml(x.e)}">${ic(x.icon || "mdi:gesture-tap-button")}<span>${escapeHtml(x.name)}</span></button>`;
    if (d === "number" || d === "input_number") return "";
    return `<button class="chip${es.state === "on" ? " on" : ""}${eun ? " un" : ""}" data-s="homeassistant.toggle" data-e="${escapeHtml(x.e)}">${ic(x.icon || "mdi:toggle-switch-outline")}<span>${escapeHtml(x.name)}</span></button>`;
  }).join("");
}
const chipsRow = (c, h) => { const ex = extrasHtml(c, h); return ex ? `<div class="chips">${ex}</div>` : ""; };
const cls = (...a) => a.filter(Boolean).join(" ");

// ---- futószöveg ----------------------------------------------------------------------------------------------------
// A szabály: a ki nem férő felirat fut. Stílus és mérés a common/marquee.js-é (MARQUEE_CSS, fitMarqueeHtml – a felirat HTML-jével, pl. a „Megy” színes
// <i>-jével a név alatt); a felirat eredeti HTML-je az elem _mqHtml-je. Újrahívható: csak akkor nyúl hozzá, ha a felirat vagy a szélesség változott. a
// jelölés a közös (common/marquee.js) szerint megy, és a közös stílus --mqx-ét is be kell állítani – különben semmi nem futna, a felirat levágódna
const MQ_SEL = ".nm b, .nm small, .st small, .seg button > span, .sel b"; // a gomb felirata: setLabel
// gomb feliratának cseréje (megerősítés, „Elküldve”): új szöveg, újramérve
function setLabel(el, text) {
  if (!el) return;
  el.classList.add("mqb");
  fitMarqueeHtml(el, (el._mqHtml = escapeHtml(text ?? "")));
}

const KINDS = {
  // ---- mosógép / szárítógép ----
  washer: {
    deps: (c) => [c.status, c.power, c.plug, c.notify, c.start, c.duration, c.energy, c.today, c.month].filter(Boolean),
    html(c, h) {
      const st = h.states[c.status], run = st?.state === "on", w = parseFloat(h.states[c.power]?.state), plug = h.states[c.plug], nt = h.states[c.notify];
      const start = h.states[c.start]?.attributes?.timestamp, len = parseFloat(h.states[c.duration]?.state);
      const t0 = start > 0 ? start * 1000 : NaN, t1 = t0 + len * 60000, now = Date.now();
      const since = run ? (t0 <= now ? new Date(t0).toISOString() : st.last_changed) : t1 <= now ? new Date(t1).toISOString() : st?.last_changed;
      const sub = UN(st) ? "Nem elérhető" : run ? `<i>Megy</i> · ${ago(since)}` : plug?.state === "off" ? "Áramtalanítva" : `Kész · ${ago(since)}`;
      return `<div class="${cls("t", run && "act run", UN(st) && "un")}" style="--a:var(--c-device)">` +
        head(c.icon || "mdi:washing-machine", c.name, sub, isFinite(w) && (run || w >= 1) ? `<div class="hero${run ? "" : " dim"}">${HU_NUM(w)}<u>W</u></div>` : "", c.status) +
        (run ? `<div class="bar" style="--v:${isFinite(w) ? Math.min(1, w / (c.power_max || 2500)).toFixed(3) : 0}"><i></i></div>` : "") +
        stat3w([[run ? "Indult" : "Utoljára", start ? when(start * 1000) : "–"], ["Hossz", dur(parseFloat(h.states[c.duration]?.state))],
          ["Energia", HU_NUM(parseFloat(h.states[c.energy]?.state), 2), "kWh"]]) +
        (c.today || c.month ? stat2([["Ma összesen", HU_NUM(parseFloat(h.states[c.today]?.state), 2), "kWh"], ["Ebben a hónapban", HU_NUM(parseFloat(h.states[c.month]?.state), 1), "kWh"]]) : "") +
        `<div class="chips">` +
        (c.notify ? `<button class="chip${nt?.state === "on" ? " on" : ""}" data-s="homeassistant.toggle" data-e="${escapeHtml(c.notify)}">${ic(nt?.state === "on" ? "mdi:bell-ring-outline" : "mdi:bell-off-outline")}<span>Értesítés</span></button>` : "") +
        (c.plug ? plugChip(c.plug, plug) : "") +
        `</div></div>`;
    },
  },

  // ---- légtisztító ----
  purifier: {
    deps: (c) => [c.entity, c.pm25, c.pm10, c.temp, c.hum].filter(Boolean),
    html(c, h) {
      const s = h.states[c.entity], on = s?.state === "on", pm = parseFloat(h.states[c.pm25]?.state), [q, qc] = AIR(pm);
      const modes = (c.modes || (s?.attributes?.preset_modes || []).map((m) => [m, PURIFIER_HU[m] || m]));
      const num = (e, d = 0) => HU_NUM(parseFloat(h.states[e]?.state), d);
      return `<div class="${cls("t", on && "act", UN(s) && "un")}" style="--a:var(--c-hum)">` +
        head("mdi:air-purifier", c.name || "Légtisztító", UN(s) ? "Nem elérhető" : on ? `<i>Működik</i> · ${escapeHtml(PURIFIER_HU[s.attributes.preset_mode] || s.attributes.preset_mode || "")}` : "Kikapcsolva",
          btn(on ? "fan.house_fan_3" : "fan.house_fan_4", c.entity, "mdi:power", "", { rnd: true, on, title: on ? "Kikapcsolás" : "Bekapcsolás" }), c.entity) +
        `<div class="air" data-mi="${escapeHtml(c.pm25)}"><div class="hero">${num(c.pm25)}<u>µg/m³ PM2.5</u></div><span class="q" style="--qc:${qc}">${q}</span></div>` +
        stat3([["PM10", num(c.pm10), "µg/m³"], ["Hőmérséklet", num(c.temp, 1), "°C"], ["Pára", num(c.hum), "%"]]) +
        (modes.length ? seg("fan.house_fan_2", c.entity, "preset_mode", modes, on ? s.attributes.preset_mode : null) : "") +
        chipsRow(c, h) + `</div>`;
    },
  },

  // ---- klíma ----
  climate: {
    deps: (c) => [c.entity, c.outside].filter(Boolean),
    html(c, h) {
      const s = h.states[c.entity], a = s?.attributes || {}, mode = s?.state, m = HVAC[mode] || HVAC.off, on = !UN(s) && mode !== "off";
      const step = Math.max(0.5, a.target_temp_step || 0.5), // a Gree 0,1-es lépést ad meg – gombbal fél fok a legkisebb értelmes lépés
         t = a.temperature, cur = a.current_temperature;
      const ov = c.outside ? parseFloat(h.states[c.outside]?.state) : NaN, out = isFinite(ov) && !UN(s) ? ov : null;
      const run = on && (!a.hvac_action || !["idle", "off"].includes(a.hvac_action));
      // a +/− koppintások összeadódnak (_tempStep): a kijelzett cél azonnal lép, a hívás a sorozat végén egyszer megy ki, a klíma határai között
      const pd = this._tempPending, tt = pd && pd.e === c.entity && Date.now() < pd.until ? pd.v : t;
      const tbtn = (d, icon) => `<button class="btn" data-s="climate.house_climate_4" data-e="${escapeHtml(c.entity)}" data-tstep="${d}"` +
        `${t == null || (d < 0 ? tt <= (a.min_temp ?? 16) : tt >= (a.max_temp ?? 30)) ? " disabled" : ""}>${ic(icon)}</button>`;
      const modes = HVAC_ORDER.filter((x) => (a.hvac_modes || []).includes(x)).map((x) => [x, "", HVAC[x][1], HVAC[x][2]]);
      const fan = (a.fan_modes || []).map((v) => [v, FAN_HU[v] || fmtAttr(h, s, "fan_mode", v)]);
      const swing = (a.swing_modes || []).map((v) => [v, SWING_HU[v] || fmtAttr(h, s, "swing_mode", v)]);
      return `<div class="${cls("t", on && "act", run && "run", UN(s) && "un")}" style="--a:${m[2]}">` +
        head(on ? m[1] : "mdi:air-conditioner", c.name, UN(s) ? "Nem elérhető" : on ? `<i>${m[0]}</i>` : "Kikapcsolva",
          cur != null || out != null ? `<div class="hero dim two">${cur != null ? `${HU_NUM(cur, cur % 1 ? 1 : 0)}<u>° bent</u>` : ""}${out != null ? `<small>kint ${HU_NUM(out)}°</small>` : ""}</div>` : "", c.entity) +
        // tc: a −/+ egy kapszulában, középen a célérték (felirat nélkül), mint a szobaablakban és a Fűtés-csempén; cél nélkül „–” fok nélkül (na)
        `<div class="ctl tc">${tbtn(-step, "mdi:minus")}<div class="set${tt == null ? " na" : ""}"><b>${tt != null ? HU_NUM(tt, 1) : "–"}</b><u>°C</u></div>${tbtn(step, "mdi:plus")}</div>` +
        (modes.length ? seg("climate.house_climate_2", c.entity, "hvac_mode", modes, mode) : "") +
        (fan.length || swing.length ? `<div class="row2">${fan.length ? select("climate.house_climate", c.entity, "fan_mode", fan, a.fan_mode, "", "mdi:fan") : ""}` +
          `${swing.length ? select("climate.house_climate_3", c.entity, "swing_mode", swing, a.swing_mode, "", "mdi:arrow-oscillating") : ""}</div>` : "") +
        chipsRow(c, h) + `</div>`;
    },
  },

  // ---- hangszóró ----
  player: {
    deps: (c) => [c.entity],
    html(c, h) {
      const s = h.states[c.entity], a = s?.attributes || {}, st = s?.state, un = UN(s), f = a.supported_features || 0, play = st === "playing";
      const live = play || st === "paused" || st === "buffering";
      const title = live && a.media_title ? `${escapeHtml(a.media_title)}${a.media_artist ? ` · ${escapeHtml(a.media_artist)}` : ""}` : "";
      const sub = un ? "Nem elérhető · kikapcsolva" : `${play ? `<i>${PLAYER_HU[st]}</i>` : PLAYER_HU[st] || escapeHtml(st)}${title ? ` · ${title}` : ""}`;
      const off = st === "off" || st === "standby";
      const power = !un && f & (128 | 256) ? btn(off ? "media_player.house_media_5" : "media_player.house_media_4", c.entity, "mdi:power", "", { rnd: true, on: !off, title: off ? "Bekapcsolás" : "Kikapcsolás" }) : "";
      // nem elérhető hangszórónál a vezérlők letiltva látszanak (a csempe nem ugrál, a panel arányos marad)
      const vol = Math.round((a.volume_level ?? 0) * 100);
      const body = `<div class="ctl">${btn("media_player.house_media_3", c.entity, "mdi:skip-previous", "", { dis: !(f & 16) || !live })}` +
        `${btn("media_player.house_media_2", c.entity, play ? "mdi:pause" : "mdi:play", "", { on: play, dis: un || !(f & (1 | 16384)) })}` +
        `${btn("media_player.house_media", c.entity, "mdi:skip-next", "", { dis: !(f & 32) || !live })}</div>` +
        (f & 4 || un ? `<div class="rng">${f & 8 ? `<button class="${a.is_volume_muted ? "on" : ""}" data-s="media_player.house_media_6" data-e="${escapeHtml(c.entity)}" data-d='${JSON.stringify({ is_volume_muted: !a.is_volume_muted })}' title="Némítás">` +
          `${ic(a.is_volume_muted ? "mdi:volume-off" : vol > 50 ? "mdi:volume-high" : "mdi:volume-medium")}</button>` : `<span>${ic("mdi:volume-high")}</span>`}` +
          `<input type="range" min="0" max="100" step="1" value="${vol}" data-s="media_player.house_media_7" data-e="${escapeHtml(c.entity)}" data-k="volume_level" data-div="100" aria-label="Hangerő"${un ? " disabled" : ""}><em>${un ? "–" : `${vol}%`}</em></div>` : "") +
        chipsRow(c, h);
      return `<div class="${cls("t", live && "act", play && "run", un && "un")}" style="--a:var(--c-device)">` +
        head(c.icon || "mdi:speaker", c.name, sub, power, c.entity, live && a.entity_picture ? a.entity_picture : "") + body + `</div>`;
    },
  },

  // ---- egysoros csempe: kapcsoló, érték vagy állapot ----
  mini: {
    deps: (c) => [c.entity],
    html(c, h) {
      const s = h.states[c.entity], d = dom(c.entity), un = UN(s), tog = ["switch", "light", "input_boolean", "fan"].includes(d), on = s?.state === "on";
      const v = parseFloat(s?.state), numeric = !tog && isFinite(v);
      // labels – saját felirat állapotonként (pl. a nyomtató „idle” → „Készenlétben”, mint a szobaablak csempéjén); ha nincs, a HA fordítása
      const sub = un ? "Nem elérhető" : tog ? (on ? "<i>Bekapcsolva</i>" : "Kikapcsolva") : numeric ? "" : escapeHtml(c.labels?.[String(s.state).toLowerCase()] || fmtState(h, s));
      const right = un ? "" : tog ? btn("homeassistant.toggle", c.entity, "mdi:power", "", { rnd: true, on, title: on ? "Kikapcsolás" : "Bekapcsolás" })
        : numeric ? `<div class="hero dim">${HU_NUM(v)}<u>${escapeHtml(s.attributes.unit_of_measurement || "")}</u></div>` : "";
      return `<div class="${cls("t", tog && on && "act", un && "un")}" style="--a:var(--c-device)">${head(c.icon || "mdi:power-plug", c.name, sub, right, c.entity)}</div>`;
    },
  },

  // ---- szobapanel (NSPanel): kijelző + újraindítás ----
  panel: {
    deps: (c) => [c.screen, ...[].concat(c.restart || []), ...[].concat(c.screens || [])].filter(Boolean),
    html(c, h) {
      const rs = [].concat(c.restart || []), s = c.screen ? h.states[c.screen] : null;
      const scr = c.screen ? [] : [].concat(c.screens || []), scrLive = scr.filter((e) => h.states[e] && !UN(h.states[e])), scrOn = scrLive.filter((e) => h.states[e].state === "on").length;
      const on = c.screen ? s?.state === "on" : scr.length > 0 && scrOn === scr.length;
      const un = c.screen ? UN(s) : rs.every((e) => UN(h.states[e]) && h.states[e]?.state !== "unknown");
      const live = rs.filter((e) => h.states[e] && h.states[e].state !== "unavailable").length;
      const sub = c.screen ? (un ? "Nem elérhető" : on ? "<i>Kijelző bekapcsolva</i>" : "Kijelző kikapcsolva") : escapeHtml(scr.length ? `${live} / ${rs.length} elérhető · ${scrOn} kijelző be` : `${live} / ${rs.length} panel elérhető`);
      return `<div class="${cls("t", on && "act", un && "un")}" style="--a:var(--c-accent)">` +
        head(c.icon || "mdi:tablet-dashboard", c.name, sub, "", c.screen || rs[0]) +
        `<div class="ctl">` +
        (c.screen ? `<button class="btn${on ? " on" : ""}" data-s="homeassistant.toggle" data-e="${escapeHtml(c.screen)}"${un ? " disabled" : ""}>${ic(on ? "mdi:monitor" : "mdi:monitor-off")}<span>Kijelző</span></button>` : "") +
        (scr.length ? `<button class="btn${on ? " on" : ""}" data-s="switch.house_switch_20" data-e="${escapeHtml(scr[0])}" data-d='${escapeHtml(JSON.stringify({ entity_id: scr }))}' title="Minden kijelző bekapcsolása"${scrLive.length ? "" : " disabled"}>${ic(on ? "mdi:monitor" : "mdi:monitor-multiple")}<span>Kijelzők be</span></button>` : "") +
        `<button class="btn" data-s="button.house_button_29" data-e="${escapeHtml(rs[0] || "")}" data-d='${escapeHtml(JSON.stringify({ entity_id: rs.length > 1 ? rs : rs[0] }))}' data-cf=1${live ? "" : " disabled"}>${ic("mdi:restart")}<span>Újraindítás</span></button>` +
        `</div></div>`;
    },
  },

  // ---- elemek: minden akkus eszköz, a leggyengébbek elöl ----
  batteries: {
    deps: (c, h) => batteryIds(c, h),
    html(c, h) {
      const all = batteryIds(c, h).filter((e) => h.states[e]).map((e) => [parseFloat(h.states[e].state), e]).filter((x) => isFinite(x[0])).sort((a, b) => a[0] - b[0]);
      const lim = c.below ?? 20, low = all.filter((x) => x[0] < lim).length, n = c.count ?? 9;
      const nm = (e) => String(h.states[e].attributes.friendly_name || e).replace(/\s*(Elem\/Akku|Battery level|Battery Level|Battery)$/i, "").trim();
      const col = (v) => (v < lim ? "var(--c-warn)" : v < 50 ? "var(--c-cover)" : "var(--c-ok)");
      return `<div class="t"><div class="sum"><span class="q" style="--qc:${low ? "var(--c-warn)" : "var(--c-ok)"}">${low ? `${low} eszköz ${lim}% alatt` : "Minden elem rendben"}</span>` +
        `<small>${all.length} elemes eszköz · a ${Math.min(n, all.length)} leggyengébb</small></div><div class="sup bt">${all.slice(0, n).map(([v, e]) =>
          `<div class="su${v < lim ? " low" : ""}" data-mi="${escapeHtml(e)}" style="--bc:${col(v)}">${ic(v < lim ? "mdi:battery-alert-variant-outline" : v < 50 ? "mdi:battery-50" : "mdi:battery")}<b>${escapeHtml(nm(e))}</b>` +
          `<em>${HU_NUM(v)}%</em><div class="bar" style="--v:${Math.min(1, Math.max(0, v / 100)).toFixed(3)}"><i></i></div></div>`).join("")}</div></div>`;
    },
  },

  // ---- rendszer: érték + 24 órás görbe ----
  stat: {
    deps: (c) => [c.entity],
    html(c, h) {
      const s = h.states[c.entity], v = parseFloat(s?.state), col = v >= (c.crit ?? 85) ? "var(--c-crit)" : v >= (c.warn ?? 60) ? "var(--c-warn)" : "var(--c-ok)";
      return `<div class="${cls("t", UN(s) && "un")}" style="--a:${col}" data-mi="${escapeHtml(c.entity)}">` +
        head(c.icon || "mdi:chart-line", c.name, UN(s) || !isFinite(v) ? "Nem elérhető" : v >= (c.crit ?? 85) ? "Magas" : v >= (c.warn ?? 60) ? "Emelkedett" : "Rendben", `<div class="hero">${HU_NUM(v, v < 10 ? 1 : 0)}<u>${escapeHtml(s?.attributes?.unit_of_measurement || "%")}</u></div>`, c.entity) +
        `<div class="sp">${this._sparklineSvg || ""}</div></div>`;
    },
    after(c, h) {
      if (this._sparklineFetchedAt && Date.now() - this._sparklineFetchedAt < 600000) return; // a görbe 10 percenként frissül
      this._sparklineFetchedAt = Date.now();
      const end = new Date(), start = new Date(end - 24 * 3600000);
      callWS(h, { type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(), entity_ids: [c.entity], minimal_response: true, no_attributes: true, significant_changes_only: false })
        .then((res) => {
          const pts = (res?.[c.entity] || []).map((p) => [(p.lu ?? p.lc) * 1000, parseFloat(p.s)]).filter((p) => isFinite(p[1]));
          if (pts.length < 2) return;
          // 96 negyedórás átlag
          const N = 96, t0 = +start, w = (end - start) / N, b = Array.from({ length: N }, () => [0, 0]);
          for (const [t, v] of pts) { const i = Math.min(N - 1, Math.max(0, Math.floor((t - t0) / w))); b[i][0] += v; b[i][1]++; }
          let last = pts[0][1]; const ys = b.map(([sum, n]) => (n ? (last = sum / n) : last));
          const lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(hi - lo, 5);
          const d = ys.map((y, i) => `${i ? "L" : "M"}${((i / (N - 1)) * 100).toFixed(2)} ${(38 - ((y - lo) / span) * 34).toFixed(2)}`).join(" ");
          this._sparklineSvg = `<svg viewBox="0 0 100 40" preserveAspectRatio="none"><path class="f" d="${d} L100 40 L0 40 Z"/><path class="l" d="${d}"/></svg>`;
          if (!this.isConnected) return; // bezárt kártyán nem rajzol (visszacsatoláskor a következő hass hozza)
          this._html = null; this._render();
        }).catch(() => { this._sparklineFetchedAt = 0; });
    },
  },

  // ---- kellékek (szűrők, tonerek) ----
  supplies: {
    deps: (c) => (c.items || []).flatMap((x) => [x.e, x.left]).filter(Boolean),
    html(c, h) {
      return `<div class="t"><div class="sup">${(c.items || []).map((x) => {
        const s = h.states[x.e], v = parseFloat(s?.state), low = isFinite(v) && v < (x.below ?? 15);
        // left – a hátralévő idő szenzora (pl. a légtisztító szűrője: „még 156 nap”), a százalék előtt; left_unit: saját mértékegység
        const ls = x.left && h.states[x.left], lv = parseFloat(ls?.state), lu = x.left_unit ?? ls?.attributes?.unit_of_measurement ?? "";
        const left = isFinite(lv) ? `<small>még ${HU_NUM(lv)}${lu ? ` ${escapeHtml(lu)}` : ""} · </small>` : "";
        return `<div class="su${low ? " low" : ""}${x.dark ? " dk" : ""}" data-mi="${escapeHtml(x.e)}"${x.color ? ` style="--bc:${escapeHtml(x.color)}"` : ""}>${ic(low ? "mdi:alert-outline" : x.icon || "mdi:circle-slice-6")}<b>${escapeHtml(x.name)}</b>` +
          `<em>${left}${isFinite(v) ? `${HU_NUM(v)}%` : "–"}</em><div class="bar" style="--v:${isFinite(v) ? Math.min(1, Math.max(0, v / 100)).toFixed(3) : 0}"><i></i></div></div>`;
      }).join("")}</div></div>`;
    },
  },
};

defineElement("house-device-card", HouseDeviceCard, { name: "Eszközcsempe (Nappali)", description: "Mosógép, légtisztító, klíma, hangszóró, rendszerérték, kellékek" });
