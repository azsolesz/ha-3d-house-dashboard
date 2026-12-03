// A hass → a 3D-motor (house-3d-view): napszak, borús idő, lámpák (fénykörök), redőnyök, a modell jelzőcsíkjai (klíma, radiátor),
// nyíló szárnyak és a szobahatások (kiemelés, riasztás, hő- / páratérkép, takarított szoba).
import { printing, on, AIRFLOW_UNITS, CENTRAL, CLIMATE_HEATING_STATES, diningRadiatorLayer, NOT_A_LAMP, coverFrac } from "../common/data.js";
import { coverMotion } from "../common/cover-motion.js";
import { sunInfo } from "../common/ha-compat.js";
import { isLamp } from "../engine/engine.js";
import { FLOOR_NAME, TAP_ONLY_ROOMS, ROOM_ALIAS } from "./room-geometry.js";
import HOUSE_ROOMS from "./rooms.json";
import { E } from "../common/model/entities.js";

export const WEATHER_DIMMING = { cloudy: 0.9, fog: 0.88, rainy: 0.85, pouring: 0.8, "lightning-rainy": 0.8, lightning: 0.85, snowy: 0.92, "snowy-rainy": 0.88, hail: 0.85, partlycloudy: 0.96 };

export class EngineSyncMixin {
  // napszak 0 (nappal) … 1 (éjjel); alkonyatkor (+6° … −6°) fokozatos áttűnés
  _nightLevel() {
    const sun = sunInfo(this._hass, this._config.night_entity), elev = sun.elevation; // ha-compat (sensor.sun_* tartalékkal)
    return this._config.dusk && typeof elev === "number" ? Math.max(0, Math.min(1, (6 - elev) / 12)) : sun.up ? 0 : 1;
  }

  // ---- állapot → 3D: egy fénykör (lámpa) ereje 0 … 1 ----
  _circuitLevel(c, h) {
    if (this._removedLights?.has(c)) return 0;
    if (c === "sensor.printer:nyomtat") return printing(E.printer)(h) ? 1 : 0;
    if (c.includes(",")) return c.split(",").some((e) => h.states[e]?.state === "on") ? 1 : 0;
    if (c === E.heatingMixedActive) return on(c)(h) ? 1 : on(E.heatingWoodBurnout)(h) ? 0.4 : 0;
    return h.states[c]?.state === "on" ? 1 : 0;
  }

  // a modell jelzőcsíkjai: klíma (fűt / hűt: "futes" / "hutes"), radiátor és a többi (0 / 1)
  _indicatorState(c, kind, h) {
    if (kind === "klima") {
      const grp = c.replace(/^light\./, "").replace(/_ac_indicator$/, ""), a = Object.values(AIRFLOW_UNITS).flat().find((x) => x.grp === grp);
      if (!a) return 0;
      const s = h.states[CENTRAL]?.state, st = h.states[a.climate]?.state;
      if (CLIMATE_HEATING_STATES.includes(s) && h.states[`binary_sensor.house_state_6${grp}_demand`]?.state === "on" && st === "heat") return "futes";
      if (s === "COOLING" && h.states[`binary_sensor.house_state_12${grp}_demand`]?.state === "on" && ["cool", "dry"].includes(st)) return "hutes";
      return 0;
    }
    if (c === E.diningRadiatorHeating) return diningRadiatorLayer.show(h) ? 1 : 0;
    return h.states[c]?.state === "on" ? 1 : 0;
  }

  // a hass → a motor: napszak, borús idő, lámpák, redőnyök, jelzők, nyíló szárnyak és a szobahatások
  _syncEngine() {
    const eng = this._engine, h = this._hass;
    if (!eng || !h) return;
    // a rejtett szint (PC-n és mobilon a másik szint, tableten a Kívül nézetnél) nem kap hass-t a kerettől, ezért a késleltetett _update-jei (TV,
    // porszívó, redőny: 0,6–20 mp) a régi állapotát írnák a közös motorba (pl. a közben lehúzott redőny újra nyitva, a felkapcsolt lámpa
    // kialudna). Ezért a közös állapotot (napszak, lámpák, redőnyök, jelzők, szárnyak) csak a látható szint küldi, a rejtett csak a saját
    // nézetének szobahatásait
    if (this.hidden) { eng.setRoomFx(this._view3d, this._roomEffects()); return; }
    const t = this._nightLevel();
    eng.setNight(t);
    eng.setDayMul(WEATHER_DIMMING[h.states[this.weatherEntity]?.state || ""] || 1);
    eng.setNightMul(+this._config.night_brightness || 1);
    const dl = +(this._config.day_light_level ?? 0.5), lk = this._config.day_lights === false ? (t >= 0.5 ? 1 : 0) : Math.min(1, dl + (1 - dl) * t);
    const lamps = new Map();
    // a nem-lámpa körök (a nappali konnektora) a 2D-hez hasonlóan nem világítanak
    for (const c of eng.circuits()) lamps.set(c, NOT_A_LAMP.has(c) ? 0 : this._circuitLevel(c, h) * (isLamp(c) ? lk : 1));
    // közös fénytérkép („a,b”: mindkettő bekapcsolva sütve): csak ha mind ég, és akkor az egyenkéntiek helyett (különben egy is bekapcsolná – kétszeres fény)
    for (const c of eng.circuits()) {
      if (!c.includes(",")) continue;
      const parts = c.split(","), all = parts.every((e) => h.states[e]?.state === "on");
      // a közös kör nappal ugyanazt a súlyt kapja, mint a tagjai (lk) – különben a nappali közös köre (mennyezeti + fali lámpa)
      // nappal is teljes éjszakai erővel adódna a képhez, és kiégetné a nappalit / konyhát
      lamps.set(c, all ? (parts.every(isLamp) ? lk : 1) : 0);
      if (all) for (const e of parts) if (lamps.has(e)) lamps.set(e, 0);
    }
    eng.setLamps(lamps);
    const cv = new Map();
    // a redőnyök állása a közös mozgásmodellből (common/cover-motion.js) – egyenletes csúszás a cél felé, a menet közbeni értékek csak igazítanak
    const cm = coverMotion(), ents = eng.coverEntities();
    cm.ingest(h, ents); eng.coverMotion = cm;
    for (const e of ents) { const p = h.states[e] ? cm.pos(e) : null; cv.set(e, typeof p === "number" ? Math.min(1, Math.max(0, (100 - p) / 100)) : coverFrac(e)(h)); }
    eng.setCovers(cv);
    const indicators = new Map();
    for (const [c, kind] of eng.indicatorList()) indicators.set(c, this._indicatorState(c, kind, h));
    eng.setIndicators(indicators);
    eng.setOpenings?.((e) => h.states[e]?.state === "on"); // nyitásérzékelők → nyíló szárnyak / ajtólapok
    eng.setRoomFx(this._view3d, this._roomEffects());
  }

  // a szobák kiemelése (nyitott ablak), riasztása, hő- / páratérképe és a takarított szoba a 3D-ben: a ház-JSON szobapoligonjain (motor: setRoomFx)
  _roomEffects() {
    const plan = HOUSE_ROOMS[FLOOR_NAME[this._floor]];
    if (!plan) return null;
    const list = [];
    for (const q of plan.rooms) {
      if (TAP_ONLY_ROOMS[q.name]) continue;
      const nm = ROOM_ALIAS[q.name] || q.name, r = (this._rooms || []).find((x) => x.name === nm);
      if (!r) continue;
      // a nyitott ablak / ajtó nem színezi (és nem lükteti) sárgán a szobát; a 3D-ben a nyíló szárny, mellette a huzat (drafts.js), a jelölő
      // ikonja és a szintgomb jelzi. A fűtéshiba (sárga), a vízszivárgás és a vészhűtés (piros) marad
      const al = this._alarms.level(r, true), v = !this._heatMapMode || r.nomap ? null : this._heatMapMode === "temp" ? this._climate.roomTemperature(r) : this._climate.roomHumidity(r);
      list.push({ pts: q.pts, sel: (this._popupRoomId() ?? this._viewPopups.fxHoldRoom) === r.id, warn: al === "warn", crit: al === "crit",
        heat: v != null ? (this._heatMapMode === "temp" ? this._climate.heatColor(v) : this._climate.humidityColor(v)).map(Math.round) : null,
        vac: this._vac.state()?.mode === "run" && q.name === this._vac.state().room });
    }
    return { elev: plan.elev, list, mode: this._heatMapMode || null }; // mode: a térkép fajtája – a váltásakor a motor „beömléssel” színez (effects.js fxWash)
  }
}
