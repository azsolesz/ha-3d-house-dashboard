import { HouseCard } from "../common/core/card.js";
import { ROOMS, escapeHtml } from "../common/data.js";
import { defineElement, handleAction, callService } from "../common/ha-compat.js";
import { iconSvg, ICON_CSS } from "../common/icons.js";
import { adoptSharedStyles, DESIGN_TOKENS_CSS } from "../common/design.js";
import { applyMixins } from "../common/mixins.js";
import { ClimateViewMixin, fitChartAxis, chartCss, bindChartScrub } from "../common/climate-view.js";
import { bindTapFx, FX_CSS, roll, tint } from "../common/animations.js";
import { E } from "../common/model/entities.js";

// =====================================================================================================================
// house-thermostat-tile – egy szoba fűtése / hűtése a Fűtés / Hűtés oldalon, a szobaablak fűtésblokkjának mintájára
// Kiváltja a stack-in-card + mini-graph-card csempéket. Ugyanazt mutatja és ugyanúgy számol, mint a
// szobaablak: a logika és a görbe közös (common/climate-view.js) – mostani hőfok, pára, 12 órás görbe a céllal és a fűtési
// szakaszokkal, fűt / áll / ki / éjszakai mód / nyitott ablak, a cél −/+-szal állítható. A csempére koppintva a beállított ablak
// nyílik (tap_action – a régi Better Thermostat-ablak).
// Beállítás: { type: custom:house-thermostat-tile, room: nappali, name?, tap_action?, mode_entity?, hvac_entity? }
//   room – a common/data.js ROOMS azonosítója (abból jön a termosztát, a hőmérő, a pára, a radiátor, a nyitásérzékelők)
// =====================================================================================================================

const f1 = (v) => Number(v).toFixed(1).replace(".", ",");

export class HouseThermostatTile extends HouseCard {
  setConfig(c) {
    if (!c?.room) throw new Error("house-thermostat-tile: a room kötelező");
    this._r = /** @type {any} */ (Object.values(ROOMS).flat().find((x) => x.id === c.room)); // ROOMS: szintenként a szobák
    if (!this._r?.climate) throw new Error(`house-thermostat-tile: ismeretlen szoba vagy nincs termosztátja: ${c.room}`);
    this._config = { mode_entity: E.houseMode, hvac_entity: E.hvacCentral, ...c };
    this._history = {};
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this._built = false;
    this._key = null;
    if (this._hass) this._render();
  }

  set hass(h) { this._hass = h; this._render(); }
  getCardSize() { return 3; }
  _onClimateHistory() { this._key = null; this._render(); }

  _build() {
    this._built = true;
    this._struct = null; // új váz – a részleges frissítés elölről kezd
    this.shadowRoot.innerHTML = `<style>
      ${ICON_CSS}${FX_CSS}
      .step button { position: relative; overflow: hidden; } /* .t: pozicionált, a csempe hulláma is ráfér */
      :host { display: block; ${DESIGN_TOKENS_CSS} font-family: var(--house-font, inherit); color: #fff; font-variant-numeric: tabular-nums; --btn: 52px; }
      .t { position: relative; height: 100%; box-sizing: border-box; padding: 16px; border-radius: var(--house-radius, 28px); cursor: pointer; -webkit-tap-highlight-color: transparent;
        background: var(--house-card-bg, rgba(16,20,28,.55)); border: 1px solid var(--d-line); box-shadow: var(--d-hl), var(--house-shadow, none);
        -webkit-backdrop-filter: var(--house-blur, var(--d-blur)); backdrop-filter: var(--house-blur, var(--d-blur)); display: flex; flex-direction: column; gap: 12px; }
      .hd { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .ico { --rgb: var(--d-heat); position: relative; width: 48px; height: 48px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 25px; color: rgb(var(--rgb)); background: rgba(var(--rgb), .16); }
      .ico.cool { --rgb: var(--d-cool); } .ico.off { --rgb: var(--d-off); } .ico.night { --rgb: 150,168,198; }
      .ico.idle { color: rgba(var(--rgb), .55); background: rgba(var(--rgb), .09); }
      .ico.active::before, .ico.active::after { content: ""; position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(var(--rgb), .55); animation: halo 2.6s ease-out infinite; pointer-events: none; }
      .ico.active::after { animation-delay: 1.3s;  display: none; }
      @keyframes halo { from { transform: scale(1); opacity: .9; } to { transform: scale(1.45); opacity: 0; } }
      .nm { display: flex; flex-direction: column; gap: 4px; min-width: 0; margin-right: auto; line-height: 1.1; }
      .nm b { font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .nm small { font-size: 13px; color: var(--d-t2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .nm small .on { color: rgb(var(--rgb, var(--d-heat))); font-weight: 600; }
      .val { text-align: right; line-height: .9; flex: none; }
      .tmp { font-weight: 300; letter-spacing: -.02em; white-space: nowrap; } .tmp .i { font-size: 38px; } .tmp .d { font-size: 19px; color: var(--d-t2); }
      .hum { margin-top: 5px; font-size: 13px; color: var(--d-t2); display: inline-flex; align-items: center; gap: 3px; } .hum .hi { font-size: 13px; color: rgb(var(--d-hum)); }
      .note { font-size: 12.5px; color: var(--d-t3); margin-top: -4px; }
      /* a görbe – ugyanaz a rajz és stílus, mint a szobaablakban (common/climate-view.js _chartHtml, chartCss) */
      ${chartCss()}
      /* cél: −/+ egy kapszulában (mint a szobaablakban) */
      .step { display: grid; grid-template-columns: 84px minmax(0, 1fr) 84px; align-items: center; height: var(--btn); padding: 4px; box-sizing: border-box; border-radius: 26px; background: rgba(255,255,255,.07); margin-top: auto; }
      .step button { height: 100%; border: 0; border-radius: 22px; background: var(--d-raised); color: #fff; font-size: 22px; display: grid; place-items: center; cursor: pointer; transition: transform .12s, background .2s; -webkit-tap-highlight-color: transparent; }
      .step button:active { transform: scale(.94); background: var(--d-pressed); } .step button:disabled { opacity: .3; }
      .sv { text-align: center; line-height: 1; } .sv b { display: block; font-size: 24px;
        font-weight: 400; } /* a „cél” felirat (a −/+ között és a fejlécben) nincs, a szám nagyobb, nem félkövér */
      @media (prefers-reduced-motion: reduce) { .ico.active::before, .ico.active::after { animation: none; opacity: .5; transform: scale(1.15); } }
      /* fűtés / hűtés közben álló gyűrű az ikonkör körül (a végtelen halo helyett – nyugalomban semmi nem mozog),
         ugyanúgy, mint a house-device-card és a house-heating-flow-card. */
      .ico.active::before { animation: none; inset: -5px; border: 2px solid rgba(var(--rgb), .45); opacity: 1; transform: none; }
    </style><div class="t" role="button" tabindex="0" data-mv></div>`;
    const t = this.shadowRoot.querySelector(".t");
    const open = () => handleAction(this, this._hass, this._config.tap_action || { action: "more-info" }, this._r.climate);
    t.addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-d]");
      if (b) { ev.stopPropagation(); this._step(+b.dataset.d); return; }
      if (ev.target.closest(".step")) return; // a −/+ kapszulán belül (letiltott gomb, a szám) nem nyílik a BT-ablak
      open();
    });
    t.addEventListener("keydown", (ev) => { if (ev.target === t && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); open(); } });
    // a saját belépő (enter) kivéve – a Több oldal rácsa (pgc) már beúsztatja a csempét, kétszer úszott be.
    // Koppintás-hullám a −/+ gombon és a csempén is (a BT-ablakot nyitja). A csempén a data-mv miatt csak a hullám fut, a bindTapFx
    // gomb-rugózása (scale .85 → 1.1) nem – egy egész csempén az túl nagy mozdulat.
    bindTapFx(this.shadowRoot, ".step button, .t");
    bindChartScrub(this.shadowRoot); // ujjal leolvasható görbe; a rajzra koppintás nem nyitja a termosztát-ablakot
    // átméretezéskor a görbe időtengelyén a „most”-tal ütköző órafelirat elrejtése (common/climate-view.js fitChartAxis, az A segéd megoldása)
    this.observeResize("tengely", t, () => fitChartAxis(this.shadowRoot)); // leváláskor szünetel, visszacsatoláskor újra figyel (core/card.js)
  }

  // cél léptetése: helyben azonnal, a termosztátra kis késleltetéssel (gyors koppintásnál egy hívás) – mint a szobaablakban
  _step(dir) {
    const c = this._climateState(this._r);
    if (!c || c.set == null) return;
    const cur = this._pending && Date.now() - this._pending.at < 4000 ? this._pending.v : c.set;
    let v = Math.round((cur + dir * c.step) / c.step) * c.step;
    if (c.min != null) v = Math.max(c.min, v);
    if (c.max != null) v = Math.min(c.max, v);
    this._pending = { v, at: Date.now() };
    // nem nullázza a kulcsot – a _render csak a változott értékeket írja át (a gomb, rajta a koppintás-hullám, megmarad)
    this._render();
    // mint a szobaablak célértéke (popups.js) és a szobapanel: a szám a változás irányába gördül, rövid meleg / hideg színnel
    { const b = this.shadowRoot.querySelector(".sv b"); roll(b, dir); tint(b, dir > 0 ? "rgb(var(--d-heat))" : "rgb(var(--d-cool))"); }
    clearTimeout(this._timer);
    // a mostani céllal azonos értékre (határon, vagy oda-vissza léptetve) nincs hívás; hibánál a valódi cél jön vissza
    this._timer = setTimeout(() => {
      if (v === c.set) { this._pending = null; return; }
      callService(this._hass, "climate", "set_temperature", { temperature: v }, { entity_id: this._r.climate })
        .then((ok) => { if (!ok && this._pending?.v === v) { this._pending = null; this._render(); } });
    }, 600);
  }

  _render() {
    if (!this._hass || !this._r) return;
    if (!this._built) this._build();
    // elérhetetlen termosztát (pl. lemerült BT-fej) – nem a régi adatokkal látszik „áll” / „fűt”
    const r = this._r, ent = this._hass.states[r.climate], c = ent && ent.state !== "unavailable" && ent.state !== "unknown" ? this._climateState(r) : null;
    const t = this.shadowRoot.querySelector(".t");
    if (!c) {
      if (this._struct !== "na") { t.innerHTML = `<div class="hd"><div class="nm"><b>${escapeHtml(this._config.name || r.name)}</b><small>A termosztát nem érhető el</small></div></div>`; this._struct = "na"; this._key = null; }
      return;
    }
    const set = this._pending && Date.now() - this._pending.at < 4000 ? this._pending.v : c.set;
    const chart = this._climateChartHtml(r, c, set);
    const key = [c.temp, c.hum, set, c.state, c.kind, c.night, c.note, chart.length, this._history[r.id]?.at].join("|");
    if (key === this._key) return;
    this._key = key;
    const cool = c.kind === "cool", st = c.state;
    const icon = st === "off" ? "power" : c.night ? "moon" : cool ? "snowflake" : "flame";
    const word = st === "off" ? "ki" : st === "active" ? `<span class="on">${cool ? "hűt" : "fűt"}</span>` : c.night ? "éjszakai mód" : "áll";
    const [i, d] = c.temp != null ? f1(c.temp).split(",") : ["–", ""];
    const sv = set == null ? "–" : c.step >= 1 ? Math.round(set) : f1(set);
    const step = st !== "off" && set != null, minDis = c.min != null && set <= c.min, maxDis = c.max != null && set >= c.max;
    const hdStyle = `--rgb:var(${cool ? "--d-cool" : "--d-heat"})`;
    const hd = `<span class="ico ${cool ? "cool" : ""} ${st}${c.night ? " night" : ""}">${iconSvg(icon, st === "active")}</span>
      <div class="nm"><b>${escapeHtml(this._config.name || r.name)}</b><small>${word}</small></div>
      <div class="val"><div class="tmp"><span class="i">${i}</span><span class="d">${d ? `,${d}` : ""}°</span></div>${c.hum != null ? `<div class="hum">${iconSvg("waterdrop", true)}${c.hum}%</div>` : ""}</div>`;
    // részleges frissítés – a szerkezet (van-e −/+ sáv, megjegyzés) változásakor íródik újra az egész, különben csak a változott rész:
    // a fejléc, a görbe, a megjegyzés szövege, a cél értéke és a gombok tiltása. Így a −/+ (és a csempe) koppintás-hulláma nem tűnik el a léptetéskor.
    const struct = `${step ? 1 : 0}|${c.note ? 1 : 0}`;
    if (struct !== this._struct) {
      this._struct = struct;
      t.innerHTML = `<div class="hd" style="${hdStyle}">${hd}</div>
      ${chart}${c.note ? `<div class="note"></div>` : ""}
      ${step ? `<div class="step"><button data-d="-1" aria-label="Csökkentés">${iconSvg("minus")}</button>
        <div class="sv" aria-label="Célhőfok"><b></b></div><button data-d="1" aria-label="Növelés">${iconSvg("add")}</button></div>` : ""}`;
      this._hd = hd; this._chart = chart;
    } else {
      const h = t.querySelector(".hd");
      if (this._hd !== hd || h.getAttribute("style") !== hdStyle) { h.setAttribute("style", hdStyle); h.innerHTML = hd; this._hd = hd; }
      if (this._chart !== chart) { t.querySelector(".rp-chart")?.insertAdjacentHTML("afterend", chart); t.querySelector(".rp-chart")?.remove(); this._chart = chart; }
    }
    const note = t.querySelector(".note");
    if (note && note.textContent !== c.note) note.textContent = c.note;
    if (step) {
      const b = t.querySelector(".sv b"), [bm, bp] = t.querySelectorAll(".step button");
      if (b.textContent !== `${sv}°`) b.textContent = `${sv}°`;
      bm.disabled = minDis; bp.disabled = maxDis;
    }
    // a görbe nem nő fel az első megjelenésekor – az adat azonnal látszik
    fitChartAxis(this.shadowRoot); // a „most”-tal ütköző órafelirat rejtve (telefonon a „12:00” rácsúszott)
  }
}
applyMixins(HouseThermostatTile, ClimateViewMixin);
defineElement("house-thermostat-tile", HouseThermostatTile, { name: "Termosztát-csempe (Nappali)", description: "Egy szoba fűtése / hűtése: hőfok, görbe, cél" });
