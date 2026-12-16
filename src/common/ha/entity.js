// =====================================================================================================================
// common/ha/entity.js – entitás-adatok, amelyeket a HA elavultnak jelölt vagy jelölhet, és a HA saját fordításai.
// Ha egy HA-frissítés egy attribútumot elvesz, a tartalék itt van, egy helyen.
// =====================================================================================================================
import { E } from "../model/entities.js";

/** @typedef {import("./types.js").HassApi} HassApi */
/** @typedef {import("./types.js").HassEntity} HassEntity */
/** @typedef {HassApi | null | undefined} MaybeHass */

/** @param {unknown} v @returns {number | undefined} */
const num = (v) => (v === "" || v == null || !isFinite(Number(v)) ? undefined : Number(v));
/** @param {unknown} v @returns {string | undefined} */
const date = (v) => (typeof v === "string" && v && !isNaN(Date.parse(v)) ? v : undefined);

// a picture-entity kártya nézetmódja a kamera képessége szerint: valódi élőkép (CameraEntityFeature.STREAM = 2) → "live"; anélkül
// (pl. a falitablet Fully-kamerája, camera.camera_tablet: csak MJPEG) "auto" – 10 mp-enként frissülő állókép. A "live" MJPEG ott ~2 kép/mp-vel
// kérdezte a tablet kameráját nézőnként, és a Fully összeomlásához vezethetett
/** @param {MaybeHass} hass @param {string} entity @returns {"live" | "auto"} */
export const cameraView = (hass, entity) => ((Number(hass?.states?.[entity]?.attributes?.supported_features ?? 2) & 2) ? "live" : "auto");

// sun.sun: az elevation / next_* attribútumok mellé a HA külön szenzorokat is ad (sensor.sun_*); ha egy frissítés az attribútumokat
// elhagyja, a szenzorokból olvasunk. up: a nap a látóhatár fölött.
/** @typedef {{ state: string | undefined, up: boolean | undefined, elevation: number | undefined, nextRising: string | undefined, nextSetting: string | undefined }} SunInfo */
/** @param {MaybeHass} hass @param {string} [entity] @returns {SunInfo} */
export function sunInfo(hass, entity = E.sun) {
  const st = hass?.states || {}, s = st[entity], a = s?.attributes || {};
  /** @type {(k: string) => string | undefined} */
  const fb = entity === E.sun ? (k) => st["sensor.sun_" + k]?.state : () => undefined; // a szenzor-tartalék csak a sun.sun-hoz
  const elevation = typeof a.elevation === "number" ? a.elevation : num(fb("solar_elevation"));
  return {
    state: s?.state,
    up: s ? s.state === "above_horizon" : elevation != null ? elevation > 0 : undefined,
    elevation,
    nextRising: date(a.next_rising) ?? date(fb("next_rising")),
    nextSetting: date(a.next_setting) ?? date(fb("next_setting")),
  };
}
// porszívó akku: a HA a vacuum battery_level attribútumát elavultnak jelölte – elsőként a külön akku-szenzor, utána az attribútum.
// Visszatérés: szám vagy NaN (a hiányt NaN jelzi).
/** @param {MaybeHass} hass @param {string} vacEntity @param {string} sensorEntity @returns {number} */
export function vacuumBattery(hass, vacEntity, sensorEntity) {
  const v = num(hass?.states[sensorEntity]?.state) ?? num(hass?.states[vacEntity]?.attributes?.battery_level);
  return v ?? NaN;
}

// állapot- és attribútumértékek nyelvén ------------------------------------------------- hass.formatEntityState /
// formatEntityAttributeValue: a HA saját fordításai (pl. a választók opciói, a klíma legyezés-módjai). Ha egy jövőbeli HA már
// nem adja, a nyers érték marad.
/** @param {MaybeHass} hass @param {HassEntity} stateObj @param {string} [state] @returns {string | undefined} */
export function fmtState(hass, stateObj, state) {
  try { return (stateObj && hass?.formatEntityState?.(stateObj, state)) ?? state ?? stateObj?.state; } catch (e) { return state ?? stateObj?.state; }
}
/** @template V @param {MaybeHass} hass @param {HassEntity} stateObj @param {string} attr @param {V} value @returns {string | V} */
export function fmtAttr(hass, stateObj, attr, value) {
  try { return (stateObj && hass?.formatEntityAttributeValue?.(stateObj, attr, value)) ?? value; } catch (e) { return value; }
}
