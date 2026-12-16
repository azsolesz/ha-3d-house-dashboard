import { HouseCard } from "../common/core/card.js";
import { animate, calm, enter, lens, bindTapFx, FX_CSS } from "../common/animations.js"; // minden animáció a közös modulon megy át (sebesség, kikapcsoló)
import { escapeHtml, hmPad as hm } from "../common/core/format.js";
import { POPUP_TOKENS, bindScrollFade, HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { CONDITION_LABELS, weatherIconSvg, tempColor, WET_CONDITIONS, isWetHour } from "../common/weather-icons.js";
import { defineElement, sunInfo } from "../common/ha-compat.js";
import { subscribeForecast, unsubscribeForecast, outdoorTemp, outdoorHum, huNum } from "./weather-card.js"; // az időjárás-kártyával közös részek
import { offlineNote } from "../common/domain/internet.js";

// =====================================================================================================================
// house-forecast-card – egyetlen, összeszedett előrejelzés-ablak az időjárás-kártya órás sávjára és napjaira koppintva
// (a korábbi két weather-chart-card ablak – óránkénti és napi – helyett). A dashboard dizájnjával (üveg-csempék, pezsgő akcentus,
// a hőmérséklet-paletta, az időjárás-kártya saját ikonjai):
//   1. most: nagy ikon és hőfok, mai ↑/↓, egy mondatos összefoglaló (csapadék, szél, holnapi változás);
//      négy csempe: Szél (irány-nyíl, max.), Csapadék (24 óra összege, legnagyobb esély), Napfény (napív a Nap helyével), Hold (fázis)
//   2. óránként (36 óra): hőmérséklet-görbe a hőfok színeivel, alatta csapadék-oszlopok (esély + mm), szél-nyilak;
//      éjszaka sötétebb sáv, éjfélnél a nap neve, a „Most” oszlop pezsgő lencsében
//   3. napok (15): min–max sáv közös skálán, csapadék mm; koppintásra (ha az órás sávban van) odagörget
// Animációk (egyszeriek, csökkentett mozgásnál nincsenek): beúszó csempék, felpörgő hőfok, kirajzolódó görbe, növekvő oszlopok,
// beforduló szélnyilak, lépcsőzetes napsorok. Adat: weather/subscribe_forecast (napi + óránkénti), sun.sun.
// Beállítás: { type: custom:house-forecast-card, entity, hours?: 36, days?: 15, focus?: "daily" (megnyitáskor a napokhoz görget), focus_day?:
// "ÉÉÉÉ-HH-NN" (a kis kártya napjára koppintva –
//   megnyitáskor ahhoz a naphoz görget, kijelöli és egyszer felvillantja; az órás sávot is a nap elejére húzza, ha benne van),
//   outdoor_temp?: kinti hőmérő szenzor – ha elérhető, a nagy szám és a „Most” oszlop ez, mint az időjárás-kártyán,
//   outdoor_hum?: kinti pára szenzor – a „most” csempén (ha nincs / nem elérhető: az időjárás-entitás humidity-je),
//   radar_entity?: radarkép (image.*) – ha meg van adva, fölül Előrejelzés | Radar váltó; a Radar ugyanebben az ablakban mutatja a képet
//   (a Radar nézet a kártyán belül váltható) }
// =====================================================================================================================
const DAYS = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
const DAYS3 = ["V", "H", "K", "Sze", "Cs", "P", "Szo"];
const MON3 = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];
const WIND = ["északi", "északkeleti", "keleti", "délkeleti", "déli", "délnyugati", "nyugati", "északnyugati"];
const COL = 58; // egy óra szélessége a sávban (px)
const SPR = "cubic-bezier(.3,1.5,.5,1)";
const r0 = (v) => (v == null || isNaN(v) ? "–" : `${Math.round(v)}°`);
const dayKey = (d) => d.toDateString();
// holdfázis (0 = újhold, .5 = telihold) a 2000. jan. 6-i újholdtól, 29,53 napos ciklussal – percre nem pontos, napra igen
const moonPhase = (d) => { const p = ((d - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1; return p < 0 ? p + 1 : p; };
const MOON_N = ["Újhold", "Növő sarló", "Első negyed", "Növő hold", "Telihold", "Fogyó hold", "Utolsó negyed", "Fogyó sarló"];
const moonSvg = (p) => {
  const r = 15, c = 20, rx = (r * Math.abs(Math.cos(2 * Math.PI * p))).toFixed(2), wax = p < .5, cres = p < .25 || p > .75;
  const lit = `M${c} ${c - r} A${r} ${r} 0 0 ${wax ? 1 : 0} ${c} ${c + r} A${rx} ${r} 0 0 ${wax ? (cres ? 0 : 1) : (cres ? 1 : 0)} ${c} ${c - r} Z`;
  return `<svg viewBox="0 0 40 40"><circle cx="${c}" cy="${c}" r="${r}" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.12)"/><path d="${lit}" fill="#f1ecd9"/></svg>`;
};
// sima görbe a pontokon át (Catmull–Rom → köbös Bézier)
const smooth = (P) => P.map((p, i) => {
  if (!i) return `M${p[0]} ${p[1]}`;
  const a = P[i - 2] || P[i - 1], b = P[i - 1], d = P[i + 1] || p;
  return `C${(b[0] + (p[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (p[1] - a[1]) / 6).toFixed(1)} ${(p[0] - (d[0] - b[0]) / 6).toFixed(1)} ${(p[1] - (d[1] - b[1]) / 6).toFixed(1)} ${p[0]} ${p[1]}`;
}).join("");

export class HouseForecastCard extends HouseCard {
  setConfig(c) {
    if (!c.entity) throw new Error("entity kell");
    this._c = { hours: 36, days: 15, ...c };
    this._forecast = { daily: null, hourly: null };
    this._anim = false;
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; ${POPUP_TOKENS} --acc: var(--c-accent); }
      ha-card { background: none; border: 0; box-shadow: none; padding: 2px 2px 8px; color: #eef1f5; font-variant-numeric: tabular-nums; }
      button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .wi { display: block; flex: none; } .wi svg { display: block; width: 100%; height: 100%; overflow: visible; }
      .wait { padding: 40px 0; text-align: center;  font-size: 13px; color: var(--d-t2); }
      .tile {  border: 0; background: var(--d-surface); box-shadow: none; border-radius: var(--d-r-block); }
      h4 { display: flex; align-items: baseline; gap: 8px; font-weight: 600; text-transform: uppercase;  margin: 24px 6px 10px; font-size: var(--d-label-size); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      h4 span { text-transform: none; font-weight: 500; }
      /* ---- Előrejelzés | Radar váltó és a radarkép (radar_entity) ---- */
      ${FX_CSS}
      [hidden] { display: none !important; }
      .vw { display: flex; margin: 0 0 14px; }
      .seg { position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; padding: 3px; border-radius: 16px; background: rgba(255,255,255,.07); --fx: rgba(255,255,255,.9); }
      .seg button { position: relative; overflow: hidden; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding: 0 16px;
        border-radius: 13px; font-size: 13px; font-weight: 500; color: var(--txt-2); transition: color .25s; --mdc-icon-size: 17px; }
      .seg button.on { color: #fff; }
      /* a lencse helye számolt (--n oszlop, --i kijelölt), a mozgását a közös lens() adja – mint a személy-ablak Nap / Hét / Hónap választóján */
      .seg .ind { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px - (var(--n) - 1) * 3px) / var(--n)); transform: translateX(calc(var(--i) * (100% + 3px)));
        border-radius: 13px; overflow: hidden; pointer-events: none; z-index: 0; background: var(--d-sel-bg, rgba(255,255,255,.14)); box-shadow: var(--d-sel-sh, none); }
      .seg .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
      /* Radarra váltva az ablak alacsonyabb lenne, a browser_mod újraközépre tette, és a választó elugrott az ujj alól – a radar nézet
         legalább akkora, amekkora az előrejelzés volt (_setView: min-height), a kép benne függőlegesen középen */
      .rad:not([hidden]) { display: flex; flex-direction: column; justify-content: center; }
      .rw { position: relative; overflow: hidden; padding: 0; }
      /* PC-n a kép a teljes szélességre nőtt (~1125 px magas, a felirat csak görgetve látszott): legfeljebb a képernyő 70 %-a magas,
         arányosan, vízszintesen középen */
      .rw .im { position: relative; aspect-ratio: 937 / 626; background: rgba(255,255,255,.03); width: min(100%, calc(70vh * 937 / 626)); margin: 0 auto; }
      .rw img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; opacity: 0; transition: opacity .45s; }
      .rw img.ok { opacity: 1; }
      .rw .ld { position: absolute; inset: 0; display: grid; place-items: center; font-size: var(--fs-s); color: var(--txt-2); }
      .rw .rt { display: flex; justify-content: space-between; gap: 10px; padding: 10px 14px 12px; font-size: var(--fs-xs); color: var(--txt-2); }
      /* ---- most ---- */
      .hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 14px; align-items: stretch; }
      .now { position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: center; gap: 10px; padding: 18px 20px; }
      .now::before { content: ""; position: absolute; inset: -40% -20% auto auto; width: 70%; aspect-ratio: 1; border-radius: 50%; pointer-events: none;
        background: radial-gradient(circle, color-mix(in srgb, var(--glow) 30%, transparent), transparent 65%); }
      .nr { display: flex; align-items: center; gap: 14px; }
      .now .wi { width: 92px; height: 92px; margin: -6px 0 -6px -6px; filter: drop-shadow(0 6px 16px rgba(0,0,0,.3)); }
      .tt { font-size: 76px; line-height: .95;  font-weight: 300; letter-spacing: -.03em; }
      .cn { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .cn b { font-weight: 600; letter-spacing: -.3px; }
      .cn span em { font-style: normal; color: #fff; font-weight: 600; }
      .cn .hu { display: inline-flex; align-items: center; gap: 4px; --mdc-icon-size: 15px; } .cn .hu ha-icon { color: var(--c-hum); } /* kinti pára */
      .sm { display: flex; align-items: flex-start; gap: 8px; font-size: var(--fs-s); line-height: 1.35; --mdc-icon-size: 18px;  color: var(--d-t2); }
      .sm ha-icon { flex: none; color: var(--c-hum); margin-top: 1px; }
      .tg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .st { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 3px; padding: 12px 14px 12px; min-height: 92px; box-sizing: border-box; }
      .st small { font-weight: 600; text-transform: uppercase;  font-size: var(--d-label-size); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .st b { font-size: var(--fs-l); font-weight: 600; letter-spacing: -.4px; white-space: nowrap; }
      .st b i { font-style: normal; font-size: var(--fs-s); font-weight: 500; margin-left: 3px; }
      .st span { font-size: var(--fs-xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .st .gx { position: absolute; right: 10px; top: 10px; width: 40px; height: 40px; }
      .st .gx svg { width: 100%; height: 100%; display: block; overflow: visible; }
      .arw { transform-origin: 20px 20px; }
      /* ---- óránként ---- */
      .hw { position: relative; padding: 10px 0 8px; }
      .hs { overflow-x: auto; overscroll-behavior: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
      .hs::-webkit-scrollbar { display: none; }
      .hs.fs:not(.fe) { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px); mask-image: linear-gradient(90deg, transparent, #000 36px); }
      .hs.fe:not(.fs) { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(90deg, #000 calc(100% - 36px), transparent); }
      .hs.fs.fe { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); }
      .hin { position: relative; display: flex; padding: 0 8px; }
      .hc { position: relative; flex: 0 0 ${COL}px; display: flex; flex-direction: column; align-items: center; border-radius: 14px; }
      .hc.nt { background: rgba(0,0,0,.16); border-radius: 0; }
      .hc.nt.ns { border-top-left-radius: 14px; border-bottom-left-radius: 14px; }
      .hc.nt.ne { border-top-right-radius: 14px; border-bottom-right-radius: 14px; }
      .hc.md::before { content: ""; position: absolute; left: 0; top: 6px; bottom: 6px;  border-left: 0; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--d-track); }
      .hc.cur { border-radius: 14px;
         background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .45); }
      .hc .h { height: 20px; margin-top: 6px; font-size: var(--fs-xs); font-weight: 600;  color: var(--d-t2); }
      .hc.cur .h, .hc .h.dy {  color: var(--acc); }
      .hc .wi { width: 30px; height: 30px; margin-top: 2px; }
      .hc .cv { height: 104px; }
      .hc .pr { position: relative; width: 22px; height: 34px; display: flex; align-items: flex-end; justify-content: center; }
      .hc .pr i { width: 14px; border-radius: 4px 4px 2px 2px; background: linear-gradient(180deg, #8fd0f0, var(--c-cool)); transform-origin: 50% 100%; }
      .hc .pr i.z { height: 2px !important;  background: var(--d-track); }
      .hc .pp { height: 15px; font-size: 11px; font-weight: 600; color: var(--c-hum); }
      .hc .pp.z { color: transparent; }
      .hc .wd { display: flex; flex-direction: column; align-items: center; gap: 1px; height: 38px; margin: 4px 0 6px; font-size: 11px; color: var(--txt-2); }
      .hc .wd svg { width: 18px; height: 18px; display: block; }
      .hc .wd.hi { color: var(--c-light); }
      .cvs { position: absolute; left: 8px; top: 64px; pointer-events: none; overflow: visible; }
      .cvs text { font: 600 13px "Inter", Roboto, system-ui, sans-serif; fill: #fff; text-anchor: middle; }
      .cvs text.lo { fill: rgba(255,255,255,.8); font-weight: 500; }
      .lgd { display: flex; gap: 16px; margin: 4px 14px 2px; font-size: var(--fs-xs);  color: var(--d-t3); }
      .lgd span { display: inline-flex; align-items: center; gap: 6px; }
      .lgd i { width: 12px; height: 4px; border-radius: 2px; }
      /* ---- napok ---- */
      .dl { padding: 6px 8px; }
      .d { position: relative; display: grid; grid-template-columns: 112px 36px 64px 40px minmax(60px, 1fr) 40px; align-items: center; gap: 10px; width: 100%; height: 46px;
        padding: 0 10px; box-sizing: border-box; border-radius: var(--r-inner); text-align: left; font-size: var(--fs-s); transition: background .2s; }
      .d + .d {  box-shadow: none; }
      .d:active {  background: var(--d-pressed); }
      /* a 36 órás sávon túli napokra koppintva nem történik semmi – ezek nem is látszanak koppinthatónak (nincs benyomódás, nincs kéz-kurzor) */
      .d[data-x] { cursor: default; }
      .d[data-x]:active {  background: none; }
      .d.we .n b { color: color-mix(in srgb, var(--acc) 80%, #fff); }
      .d .n { display: flex; align-items: baseline; gap: 7px; min-width: 0; }
      .d .n b { font-weight: 600; } .d .n span { font-size: var(--fs-xs); white-space: nowrap;  color: var(--d-t3); }
      .d .wi { width: 34px; height: 34px; }
      .d .p { font-size: var(--fs-xs); font-weight: 600; color: var(--c-hum); white-space: nowrap; display: flex; align-items: center; gap: 4px; --mdc-icon-size: 14px; }
      .d .lo { text-align: right;  color: var(--d-t2); }
      .d .hi { text-align: right; font-weight: 600; }
      .rb { position: relative; height: 6px; border-radius: 3px;  background: var(--d-track); }
      .rb i { position: absolute; top: 0; bottom: 0; border-radius: 3px;  box-shadow: none; }
      .rb b { position: absolute; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(14,18,25,.85), 0 0 10px rgba(255,255,255,.5); }
      @container (max-width: 620px) {
        .hero { grid-template-columns: 1fr; }
        .tt { font-size: 64px; } .now .wi { width: 76px; height: 76px; }
        .d { grid-template-columns: 74px 30px 46px 30px minmax(40px, 1fr) 30px; gap: 6px; padding: 0 6px; }
        .d .n span { display: none; } .d .wi { width: 28px; height: 28px; }
      }
      @container (max-width: 480px) { .st .gx { display: none; } .tt { font-size: 56px; } .st b { font-size: var(--fs-m); } .st { min-height: 80px; } }
      .wrap { container-type: inline-size; }
      /* kinézet A blokkok keret és fénycsík nélküli halvány mezők (18 px); a szakaszcímek a halk címke-tokennel; a mostani óra árnyalt arany + belső gyűrű (külső fény nélkül); a napok között nincs elválasztó vonal, a mai nap halványan kiemelt; az éjfél jele halvány sáv a szaggatott vonal helyett. A színes időjárás-ikonok a régiek. */
      ${HOST_TOKENS_CSS}
      h4 span { font-size: 13px; letter-spacing: 0; color: var(--d-t2); }
      .cn b { font-size: 21px; }
      .cn span { font-size: 13px; color: var(--d-t2); }
      .st b i, .st span { color: var(--d-t2); }
      /* lásd fent (.d[data-x]) */
      .d.td { background: var(--d-raised); }
      /* a kis kártyáról / a listában koppintott nap kijelölése (mint a „Most” óra), a felvillanás a _flashDay-é */
      .d.sel { background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .45); }
    </style><ha-card>${c.radar_entity ? `<div class="vw"><span class="seg" style="--n:2;--i:0">` +
      `<button class="on" data-v="fc"><ha-icon icon="mdi:weather-partly-cloudy"></ha-icon><span>Előrejelzés</span></button>` +
      `<button data-v="radar"><ha-icon icon="mdi:radar"></ha-icon><span>Radar</span></button><span class="ind"><i class="sh"></i></span></span></div>` : ""}` +
      `<div class="wrap"><div class="wait">Előrejelzés betöltése…</div></div>${c.radar_entity ? `<div class="rad" hidden></div>` : ""}</ha-card>`;
    // Előrejelzés | Radar – a radarkép ugyanebben az ablakban (a lencse átúszik, a megjelenő rész beúszik, mint a többi ablakban)
    this._view = "fc"; this._pic = null;
    const seg = this.shadowRoot.querySelector(".seg");
    if (seg) {
      bindTapFx(seg, "button");
      seg.addEventListener("click", (e) => { const b = e.target.closest("button[data-v]"); if (b) this._setView(b.dataset.v); });
      // megnyitáskor a lencse a helyén áll (nincs felpattanás / szikra) – mozgás csak a nézetváltáskor
    }
    this._unsub();
  }

  set hass(h) {
    this._hass = h;
    if (!this._subs && h.connection && this.isConnected) this._subscribe();
    const s = h.states[this._c.entity], sun = sunInfo(h);
    // a kinti hőmérő és a pára is újrarajzolást kér
    const k = `${s?.state}|${s?.attributes.temperature}|${sun.up}|${sun.nextRising}|${this._c.outdoor_temp ?
      h.states[this._c.outdoor_temp]?.state : ""}|${outdoorHum(h, this._c, s)}`;
    if (k !== this._key) { this._key = k; this._render(); }
    if (this._view === "radar") this._renderRadar();
  }

  // nézetváltás (Előrejelzés | Radar)
  _setView(v) {
    if (v === this._view) return;
    const r = this.shadowRoot, seg = r.querySelector(".seg"), order = ["fc", "radar"], from = order.indexOf(this._view), to = order.indexOf(v);
    this._view = v;
    seg.style.setProperty("--i", to);
    seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    lens(seg, from, to, 3);
    const wrap = r.querySelector(".wrap"), rad = r.querySelector(".rad");
    // a kártya magassága a váltáskor marad (a browser_mod ne igazítsa újra középre, a választó ne ugorjon el): a radar nézet legalább akkora,
    // amekkora az előrejelzés most – de ha az ablaknál magasabb (görgethető), csak a képernyő aljáig (így a középre tett kép látszik); visszaváltáskor elengedi
    if (v === "radar") { const top = wrap.getBoundingClientRect().top; rad.style.minHeight = `${Math.round(Math.max(0, Math.min(wrap.offsetHeight, innerHeight - top)))}px`; }
    else rad.style.minHeight = "";
    wrap.hidden = v !== "fc"; rad.hidden = v !== "radar";
    if (v === "radar") { this._pic = null; this._renderRadar(); [...rad.children].forEach((x, i) => enter(x, i, 60)); }
    else [...wrap.children].forEach((x, i) => enter(x, Math.min(i, 6), 60));
  }

  // a radarkép (image.* entitás): a kép címe a token cseréjekor változik – csak akkor tölt újra; a frissítés ideje az entitás állapota
  _renderRadar() {
    const h = this._hass, rad = this.shadowRoot?.querySelector(".rad");
    if (!h || !rad) return;
    const st = h.states[this._c.radar_entity], pic = st?.attributes.entity_picture || "";
    if (!rad.firstChild) rad.innerHTML = `<div class="rw tile"><div class="im"><span class="ld">Radarkép betöltése…</span><img alt="Radarkép"></div><div class="rt"><span></span><span></span></div></div>`;
    const img = rad.querySelector("img"), ld = rad.querySelector(".ld"), [nm, tm] = rad.querySelectorAll(".rt span");
    nm.textContent = st ? `${st.attributes.friendly_name || "Radarkép"} · Időkép` : `Nincs ilyen radarkép: ${this._c.radar_entity}`;
    const d = st ? new Date(st.state) : null;
    tm.textContent = d && !isNaN(d) ? `Frissítve ${hm(d)}` : "";
    if (!pic) { ld.hidden = false; ld.textContent = "A radarkép most nem érhető el" + offlineNote(h); img.removeAttribute("src"); img.classList.remove("ok"); this._pic = null; return; }
    if (pic === this._pic) return;
    this._pic = pic;
    img.onload = () => { img.classList.add("ok"); ld.hidden = true; };
    img.onerror = () => { ld.hidden = false; ld.textContent = "A radarkép most nem érhető el" + offlineNote(this._hass); };
    img.src = h.hassUrl ? h.hassUrl(pic) : pic;
  }

  getCardSize() { return 14; }
  connectedCallback() { super.connectedCallback(); if (this._hass && !this._subs) this._subscribe(); }
  disconnectedCallback() { super.disconnectedCallback(); this._unsub(); this._anim = false; }

  // újrapróbálással (weather-card.js: subscribeForecast) – sikertelen feliratkozás után sem marad „Előrejelzés betöltése…”
  _subscribe() { subscribeForecast(this, "house-forecast-card"); }

  _unsub() { unsubscribeForecast(this, true); }

  // napkelte / napnyugta ma (a sun.sun a következőt adja; ha már elmúlt, egy nappal korábbi ≈ a mai, percre)
  _sun() {
    const a = sunInfo(this._hass); // ha-compat
    if (!a.nextRising || !a.nextSetting) return null;
    const now = new Date(), day = 864e5;
    let rise = new Date(a.nextRising), set = new Date(a.nextSetting);
    if (dayKey(rise) !== dayKey(now)) rise = new Date(rise - day);
    if (dayKey(set) !== dayKey(now)) set = new Date(set - day);
    return { rise, set };
  }

  _render() {
    const h = this._hass, wrap = this.shadowRoot?.querySelector(".wrap");
    if (!h || !wrap) return;
    const s = h.states[this._c.entity];
    if (!s) { wrap.innerHTML = `<div class="wait">Nincs ilyen időjárás-entitás: ${escapeHtml(this._c.entity)}</div>`; return; }
    if (!this._forecast.hourly || !this._forecast.daily) { // sikertelen feliratkozásnál (amíg újrapróbál) ezt írja, nem „betöltése…”-t
      if (this._fcErr && !wrap.querySelector(".hero")) wrap.innerHTML = `<div class="wait">Az előrejelzés most nem érhető el${offlineNote(h)}</div>`;
      return;
    }
    const now = new Date(), sun = this._sun(), t = outdoorTemp(h, this._c, s); // outdoor_temp, ha meg van adva és elérhető
    const isNight = (d) => sun ? (d.getHours() * 60 + d.getMinutes() < sun.rise.getHours() * 60 + sun.rise.getMinutes() || d.getHours() * 60 >= sun.set.getHours() * 60 + sun.set.getMinutes()) : (d.getHours() < 6 || d.getHours() >= 18);
    const ic = (c, n) => `<span class="wi">${weatherIconSvg(c, n)}</span>`;
    const hourly = this._forecast.hourly.filter((x) => new Date(x.datetime) > new Date(now - 3600e3)).slice(0, this._c.hours);
    const daily = this._forecast.daily.filter((d) => new Date(d.datetime) >= new Date(now.toDateString())).slice(0, this._c.days);
    // üres / elavult órás listánál a P.at(-1)[0] kivételt dobott, a kártya „betöltés”-en ragadt
    if (!hourly.length) { wrap.innerHTML = `<div class="wait">Nincs órás előrejelzés</div>`; return; }
    // a mai ↑/↓: ha az Időkép este már holnaptól adja a napokat, a hátralévő órákból
    let today = daily.find((d) => dayKey(new Date(d.datetime)) === dayKey(now));
    if (!today) {
      const ts = [t, ...hourly.filter((x) => dayKey(new Date(x.datetime)) === dayKey(now)).map((x) => x.temperature)].filter((v) => typeof v === "number");
      if (ts.length > 1) today = { temperature: Math.max(...ts), templow: Math.min(...ts) };
    }
    const tomorrow = daily.find((d) => dayKey(new Date(d.datetime)) === dayKey(new Date(+now + 864e5)));

    // ---- összefoglaló mondat ----
    const h24 = hourly.slice(0, 24), wet = hourly.find(isWetHour);
    const sm = [];
    // ha most is csapadékos az idő (a fejlécben pl. „Esős”), a mondat ezzel kezd; ha az órás lista száraz, „utána … nem lesz csapadék” –
    // különben „Esős” alatt „A következő 36 órában nem lesz csapadék” állna
    const nowWet = WET_CONDITIONS.includes(s.state);
    if (nowWet) {
      const what = { snowy: "most havazik", "snowy-rainy": "most havas eső esik", hail: "most jégeső esik", "lightning-rainy": "most zivatar van" }[s.state] || "most esik";
      sm.push(wet ? what : `${what}, utána ${hourly.length} óráig nem lesz csapadék`);
    } else if (wet) {
      const d = new Date(wet.datetime), snow = /snow/.test(wet.condition), what = snow ? "Havazás" : /lightning/.test(wet.condition) ? "Zivatar" : "Eső";
      const when = d <= now ? "most" : dayKey(d) === dayKey(now) ? `várható ${d.getHours()} óra körül` : `${dayKey(d) === dayKey(new Date(+now + 864e5)) ? "holnap" : "holnapután"} ${d.getHours()} óra körül`;
      sm.push(`${what} ${when}${wet.precipitation_probability ? ` (${wet.precipitation_probability}%)` : ""}`);
    } else sm.push(`A következő ${hourly.length} órában nem lesz csapadék`);
    if (today && tomorrow) {
      const dd = Math.round(tomorrow.temperature - today.temperature);
      sm.push(Math.abs(dd) >= 2 ? `holnap ${Math.abs(dd)}°-kal ${dd > 0 ? "melegebb" : "hidegebb"} lesz` : "holnap hasonló hőmérséklet");
    }
    const wmax = Math.max(0, ...h24.map((x) => x.wind_speed || 0));
    if (wmax >= 40) sm.push(`erős szél, akár ${Math.round(wmax)} km/h`);
    const smTxt = sm.join(", ").replace(/^./, (x) => x.toUpperCase()) + ".";

    // ---- csempék ----
    const h0 = hourly[0] || {}, b0 = h0.wind_bearing, w0 = h0.wind_speed;
    const wName = b0 == null ? "" : WIND[Math.round(b0 / 45) % 8];
    const rain24 = h24.reduce((a, x) => a + (x.precipitation || 0), 0), pmax = Math.max(0, ...h24.map((x) => x.precipitation_probability || 0));
    const mp = moonPhase(now), mi = Math.round((1 - Math.cos(2 * Math.PI * mp)) / 2 * 100), mn = MOON_N[Math.round(mp * 8) % 8];
    let sunTile = "";
    if (sun) {
      const len = (sun.set - sun.rise) / 60000, f = Math.max(0, Math.min(1, (now - sun.rise) / (sun.set - sun.rise))), up = now > sun.rise && now < sun.set;
      const ang = Math.PI * (1 - f), sx = 20 + 16 * Math.cos(ang), sy = 26 - 16 * Math.sin(ang);
      sunTile = `<div class="st tile"><small>Napfény</small><b>${hm(sun.rise)}<i>–</i>${hm(sun.set)}</b><span>${Math.floor(Math.round(len) / 60)} ó ${Math.round(len) % 60} p nappal${up ? ` · még ${Math.floor(Math.round((sun.set - now) / 60000) / 60)} ó ${Math.round((sun.set - now) / 60000) % 60} p` : ""}</span>` +
        `<span class="gx"><svg viewBox="0 0 40 40"><path d="M4 26 A16 16 0 0 1 36 26" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="2" stroke-dasharray="2 3"/>` +
        `<line x1="1" y1="26" x2="39" y2="26" stroke="rgba(255,255,255,.18)" stroke-width="1.5"/>` +
        (up ? `<circle class="sd" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="#f5c04e" style="filter:drop-shadow(0 0 4px #f5c04e)"/>` : `<circle cx="20" cy="31" r="3.5" fill="none" stroke="#c9d3e6" stroke-width="1.5"/>`) + `</svg></span></div>`;
    }
    const arrow = (deg, sz = 40) => `<svg viewBox="0 0 40 40"><g class="arw" style="transform:rotate(${(deg + 180) % 360}deg)"><path d="M20 6 L27 22 L20 18 L13 22 Z" fill="#eef1f5"/><line x1="20" y1="18" x2="20" y2="33" stroke="#eef1f5" stroke-width="2.6" stroke-linecap="round"/></g></svg>`;
    const tiles = `<div class="tg">` +
      `<div class="st tile"><small>Szél</small><b>${w0 != null ? Math.round(w0) : "–"}<i>km/h</i></b><span>${wName ? `${wName} · ` : ""}max. ${Math.round(wmax)} km/h</span>${b0 != null ? `<span class="gx wn">${arrow(b0)}</span>` : ""}</div>` +
      `<div class="st tile"><small>Csapadék · 24 ó</small><b>${rain24 >= .1 ? rain24.toFixed(1).replace(".", ",") : "0"}<i>mm</i></b><span>legnagyobb esély ${pmax}%</span>` +
      `<span class="gx"><svg viewBox="0 0 40 40"><path d="M20 6 C26 15 30 20 30 25 A10 10 0 0 1 10 25 C10 20 14 15 20 6 Z" fill="${pmax >= 30 ? "#7ec4e6" : "rgba(126,196,230,.25)"}" stroke="#7ec4e6" stroke-width="1.5"/>` +
      `<path d="M20 6 C26 15 30 20 30 25 A10 10 0 0 1 10 25 C10 20 14 15 20 6 Z" fill="#7ec4e6" style="clip-path:inset(${100 - Math.max(8, pmax)}% 0 0 0)"/></svg></span></div>` +
      sunTile +
      `<div class="st tile"><small>Hold</small><b>${mn}</b><span>${mi}% megvilágítás</span><span class="gx">${moonSvg(mp)}</span></div></div>`;
    const night = sunInfo(h).up === false, hum = outdoorHum(h, this._c, s);
    const glow = { sunny: "#f5c04e", "clear-night": "#c9d3e6", partlycloudy: "#f0c674", rainy: "#6fa8dc", pouring: "#6fa8dc", lightning: "#a99bd6", "lightning-rainy": "#a99bd6", snowy: "#eef2f6" }[s.state] || "#9aa3ad";
    const hero = `<div class="hero"><div class="now tile" style="--glow:${night && s.state === "sunny" ? "#c9d3e6" : glow}">` +
      `<div class="nr">${ic(s.state, night)}<span class="tt" data-t="${t ?? ""}">${r0(t)}</span><div class="cn"><b>${escapeHtml(night && s.state === "sunny" ? CONDITION_LABELS["clear-night"] : CONDITION_LABELS[s.state] || s.state)}</b>` +
      `<span>${today ? `↑ <em>${r0(today.temperature)}</em>  ↓ <em>${r0(today.templow)}</em>` : ""}</span>` +
      // kinti pára
      (hum != null ? `<span class="hu"><ha-icon icon="mdi:water-percent"></ha-icon>Pára <em>${Math.round(hum)}%</em></span>` : "") + `</div></div>` +
      `<div class="sm"><ha-icon icon="${nowWet || wet ? (/snow/.test(nowWet ? s.state : wet.condition) ? "mdi:weather-snowy" : "mdi:umbrella-outline") : "mdi:information-outline"}"></ha-icon><span>${escapeHtml(smTxt)}</span></div></div>${tiles}</div>`;

    // ---- óránkénti sáv ----
    let hrs = "";
    // a nem szám hőfokú (null / hiányzó) órák kimaradnak a görbéből, a pontokból és a feliratokból – különben a görbe 0°-ra zuhanna, ill. „NaN°”
    // felirat és SVG-hiba lenne.: a „Most” oszlop (az első) a nagy szám.
    const num = (v) => typeof v === "number" && isFinite(v);
    const tv = hourly.map((x, i) => (i === 0 && num(t) ? t : x.temperature)), PI = tv.map((v, i) => (num(v) ? i : -1)).filter((i) => i >= 0);
    const temps = PI.map((i) => tv[i]);
    const tmin = temps.length ? Math.min(...temps) : 0, tmax = temps.length ? Math.max(...temps) : 0, span = Math.max(4, tmax - tmin), CH = 104;
    const yOf = (v) => 26 + ((tmax - v) / span) * (CH - 44);
    const P = PI.map((i) => [i * COL + COL / 2, +yOf(tv[i]).toFixed(1)]);
    const nts = hourly.map((x) => isNight(new Date(x.datetime)));
    hourly.forEach((x, i) => {
      const d = new Date(x.datetime), pp = x.precipitation_probability ?? 0, mm = x.precipitation ?? 0, md = i > 0 && d.getHours() === 0;
      const cls = ["hc", i === 0 && "cur", nts[i] && i > 0 && "nt", nts[i] && !nts[i - 1] && "ns", nts[i] && !nts[i + 1] && "ne", md && "md"].filter(Boolean).join(" ");
      const lb = i === 0 ? "Most" : md ? `<span class="dy">${DAYS3[d.getDay()]}</span>` : `${String(d.getHours()).padStart(2, "0")}`;
      const ws = x.wind_speed ?? 0;
      // a „Most” oszlop ikonja a mostani állapot (mint a fejlécben és az időjárás-kártya „Most” oszlopában), nem az első órás előrejelzésé
      hrs += `<div class="${cls}" data-d="${dayKey(d)}"><span class="h${md ? " dy" : ""}">${lb}</span>${i === 0 ? ic(s.state, night) : ic(x.condition, nts[i])}<span class="cv"></span>` +
        `<span class="pr" title="${pp}% · ${huNum(mm)} mm"><i class="${pp < 5 && mm < .1 ? "z" : ""}" style="height:${Math.max(2, Math.round(pp / 100 * 34))}px;opacity:${(.35 + pp / 150).toFixed(2)}"></i></span>` +
        `<span class="pp${pp < 10 && mm < .1 ? " z" : ""}">${mm >= .1 ? `${mm.toFixed(1).replace(".", ",")}` : `${pp}%`}</span>` +
        `<span class="wd${ws >= 30 ? " hi" : ""}">${x.wind_bearing != null ? arrow(x.wind_bearing) : ""}${Math.round(ws)}</span></div>`;
    });
    const W = hourly.length * COL, line = smooth(P), stops = [0, .25, .5, .75, 1].map((k) => `<stop offset="${k}" stop-color="${tempColor(tmax - k * span)}"/>`).join("");
    const lbl = P.map((p, k) => `<text x="${p[0]}" y="${p[1] - 12}" class="${tv[PI[k]] === tmin ? "lo" : ""}">${Math.round(tv[PI[k]])}°</text>`).join("");
    const dots = P.map((p, k) => `<circle cx="${p[0]}" cy="${p[1]}" r="${PI[k] ? 3 : 5}" fill="${PI[k] ? tempColor(tv[PI[k]]) : "#fff"}" stroke="rgba(14,18,25,.9)" stroke-width="2"/>`).join("");
    const svg = !P.length ? "" : `<svg class="cvs" width="${W}" height="${CH}" viewBox="0 0 ${W} ${CH}"><defs><linearGradient id="fcl" gradientUnits="userSpaceOnUse" x1="0" y1="${yOf(tmax)}" x2="0" y2="${yOf(tmin)}">${stops}</linearGradient>` +
      `<linearGradient id="fca" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
      `<path class="ar" d="${line}L${P.at(-1)[0]} ${CH}L${P[0][0]} ${CH}Z" fill="url(#fca)"/><path class="ln" d="${line}" fill="none" stroke="url(#fcl)" stroke-width="3" stroke-linecap="round"/>` +
      `<g class="dt">${dots}</g><g class="lb">${lbl}</g></svg>`;
    const hourHtml = `<h4>Óránként<span>· ${hourly.length} óra</span></h4><div class="hw tile"><div class="hs"><div class="hin" style="width:${W}px">${hrs}${svg}</div></div>` +
      `<div class="lgd"><span><i style="background:linear-gradient(90deg,${tempColor(tmin)},${tempColor(tmax)})"></i>Hőmérséklet</span><span><i style="background:var(--c-cool)"></i>Csapadék esélye / mm</span><span><i style="background:#eef1f5"></i>Szél (km/h)</span></div></div>`;

    // ---- napok ----
    const lo = Math.min(...daily.map((d) => d.templow ?? d.temperature)), hi = Math.max(...daily.map((d) => d.temperature)), dsp = Math.max(1, hi - lo), pc = (v) => ((v - lo) / dsp) * 100;
    const hourDays = new Set(hourly.map((x) => dayKey(new Date(x.datetime))));
    const dayHtml = daily.map((d, i) => {
      const dt = new Date(d.datetime), a = d.templow ?? d.temperature, b = d.temperature, p = d.precipitation ?? 0, td = dayKey(dt) === dayKey(now);
      const nm = td ? "Ma" : dayKey(dt) === dayKey(new Date(+now + 864e5)) ? "Holnap" : DAYS[dt.getDay()].replace(/^./, (x) => x.toUpperCase());
      const dot = td && t != null ? `<b style="left:${Math.max(0, Math.min(100, pc(t)))}%"></b>` : "";
      return `<button class="d${td ? " td" : ""}${this._sel === dayKey(dt) ? " sel" : ""}${dt.getDay() % 6 === 0 ? " we" : ""}" data-d="${dayKey(dt)}"${hourDays.has(dayKey(dt)) ? "" : ' data-x aria-disabled="true"'}><span class="n"><b>${nm}</b><span>${MON3[dt.getMonth()]} ${dt.getDate()}.</span></span>` +
        `${ic(d.condition, false)}<span class="p">${p >= .5 ? `<ha-icon icon="mdi:water"></ha-icon>${Math.round(p)} mm` : ""}</span><span class="lo">${r0(a)}</span>` +
        `<span class="rb"><i style="left:${pc(a)}%;right:${100 - pc(b)}%;background:linear-gradient(90deg,${tempColor(a)},${tempColor(b)})"></i>${dot}</span><span class="hi">${r0(b)}</span></button>`;
    }).join("");

    const sx = wrap.querySelector(".hs")?.scrollLeft || 0;
    wrap.innerHTML = hero + hourHtml + `<h4>${daily.length} napos előrejelzés<span>· Időkép</span></h4><div class="dl tile">${dayHtml}</div>`;
    const hs = wrap.querySelector(".hs");
    hs.scrollLeft = sx;
    bindScrollFade(hs, true);
    wrap.querySelector(".dl").addEventListener("click", (e) => {
      const b = e.target.closest(".d");
      if (!b || b.hasAttribute("data-x")) return;
      this._selDay(b.dataset.d);
      this._toDay(b.dataset.d);
    });
    if (!this._anim) {
      this._anim = true; // nyitáskor nincs beúszás / felpörgés / görbe-kirajzolás – az adat azonnal látszik (dashboard-mozgásszabály)
      const fd = /^(\d{4})-(\d\d)-(\d\d)$/.exec(this._c.focus_day || "");
      if (fd) requestAnimationFrame(() => this._focusDay(dayKey(new Date(+fd[1], /** @type {any} */ (fd[2]) - 1, +fd[3]))));
      else if (this._c.focus === "daily") requestAnimationFrame(() => wrap.querySelector("h4:last-of-type")?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" }));
    }
  }

  // megnyitás a kis kártya egy napjáról – a nap sora középre görget, kijelölődik és felvillan; az órás sáv (oldalra, az ablak görgetése
  // nélkül) a nap első órájára áll, ha a nap benne van. Ha a nap nincs a listában, a napokhoz görget (mint a focus: "daily").
  _focusDay(k) {
    const r = this.shadowRoot, row = r.querySelector(`.d[data-d="${CSS.escape(k)}"]`);
    if (!row) { r.querySelector("h4:last-of-type")?.scrollIntoView({ block: "start" }); return; }
    const hs = r.querySelector(".hs"), col = r.querySelector(`.hc[data-d="${CSS.escape(k)}"]`);
    if (hs && col) hs.scrollLeft = Math.max(0, col.offsetLeft - 8);
    row.scrollIntoView({ block: "center" });
    this._selDay(k);
    this._flashDay(r.querySelector(`.d[data-d="${CSS.escape(k)}"]`), 380); // az ablak kinövése (340 ms) után
  }

  _selDay(k) {
    this._sel = k;
    this.shadowRoot.querySelectorAll(".d").forEach((d) => d.classList.toggle("sel", d.dataset.d === k));
  }

  // a kijelölt nap egyszeri jelzése: a keret fénye kitágul és elhalványul, az ikon megbillen
  _flashDay(row, delay = 0) {
    if (!row || calm()) return;
    const ac = getComputedStyle(row).getPropertyValue("--d-accent").trim() || "230,194,122"; // a kulcskockákban a var() nem mindenhol oldódik fel
    animate(row, [{ boxShadow: `inset 0 0 0 1px rgba(${ac}, .45), 0 0 0 0 rgba(${ac}, .55)`, background: `rgba(${ac}, .30)` },
      { boxShadow: `inset 0 0 0 1px rgba(${ac}, .45), 0 0 0 10px rgba(${ac}, 0)`, background: `rgba(${ac}, .12)` }], { duration: 900, delay, easing: "cubic-bezier(.2,.8,.3,1)" });
    animate(row.querySelector(".wi"), [{ transform: "none" }, { transform: "translateY(-5px) scale(1.15)" }, { transform: "none" }], { duration: 560, delay: delay + 80, easing: SPR });
  }

  // a nap első órájához görget az órás sávban, és felvillantja a nap óráit
  _toDay(k) {
    const r = this.shadowRoot, hs = r.querySelector(".hs"), cols = [...r.querySelectorAll(`.hc[data-d="${CSS.escape(k)}"]`)];
    if (!hs || !cols.length) return;
    hs.scrollTo({ left: Math.max(0, cols[0].offsetLeft - 8), behavior: calm() ? "auto" : "smooth" });
    r.querySelector(".hw").scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "nearest" });
    if (calm()) return;
    cols.forEach((c, i) => animate(c.querySelector(".wi"), [{ transform: "none" }, { transform: "translateY(-6px) scale(1.15)" }, { transform: "none" }], { duration: 520, delay: 250 + Math.min(i, 24) * 25, easing: SPR }));
  }

}
defineElement("house-forecast-card", HouseForecastCard, { name: "Előrejelzés (Nappali)", description: "Most + csempék (szél, csapadék, napfény, hold), 36 órás görbe csapadékkal és széllel, 15 napos lista – egy ablakban" });
