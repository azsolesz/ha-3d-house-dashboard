// Szobapanel – termosztát: a célhőfok tartománya, beállítása és kiírása.
// A HouseRoomPanelView metódusai szó szerint ide költöztek; a room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import * as fx from "../../common/animations.js";
import { isUnavailable as UN } from "../../common/core/state.js";
import { num } from "../shared.js";

export class RoomPanelClimateMixin {
  // ---- termosztát: a cél azonnal látszik (pezsgővel), 0,6 mp után megy a HA-nak, a visszaigazolásig (max. 8 mp) függőben ----
  _thermostatRange() {
    const s = this._hass?.states[this._c.climate];
    if (UN(s)) return null;
    const a = s.attributes;
    return { step: a.target_temp_step || .5, min: a.min_temp ?? 5, max: a.max_temp ?? 30, cur: a.temperature ?? 20 };
  }
  _setThermostat(v, r) {
    v = Math.round(Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step)) * 100) / 100;
    const old = this._pend ?? r.cur;
    if (v === old) { fx.shake(this.shadowRoot.querySelector(".cl .tg")); return; } // határon van
    this._pend = v; this._pendAt = Date.now();
    this._target(v, true);
    clearTimeout(this._thermostatTimer);
    // hibánál a függő cél azonnal törlődik (nem látszik 8 mp-ig a nem beállított érték)
    this._thermostatTimer = setTimeout(() => this._call("climate", "set_temperature", { entity_id: this._c.climate, temperature: v }, this.shadowRoot.querySelector(".cl"))
      .then((ok) => { if (!ok && this._pend === v) { this._pend = null; this._render(); } }), 600);
  }
  // a célhőfok kiírása: változáskor a szám a változás irányába gördül, rövid időre meleg / hideg színt kap
  // a keresés a klíma blokkjára szűkítve (.cl .tg). Redőnymozgás alatt a _showCoverGoal a redőny .win elemére is „tg”
  // osztályt tesz, és a sima ".tg" azt találta meg (b = null → TypeError); a hiba a _render-t a redőny-blokk előtt állította meg,
  // így az osztály sem került le, és a panel újratöltésig nem frissült (célhő, fűtés sora, redőny, porszívó; a +/− sem küldött).
  _target(v, pend) {
    const tg = this.shadowRoot.querySelector(".cl .tg"), b = tg?.querySelector("b"), old = this._targetValue;
    if (!b) return;
    tg.classList.toggle("pend", !!pend);
    b.textContent = v == null ? "–" : `${num(v, 1)}°`;
    if (v != null && old != null && v !== old && !this._snapping && !document.hidden) { fx.roll(b, v - old); fx.tint(b, v > old ? "var(--c-heat)" : "var(--c-cool)"); }
    this._targetValue = v;
  }
}
