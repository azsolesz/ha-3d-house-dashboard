// =====================================================================================================================
// common/ha/calls.js – szolgáltatáshívás, websocket- és REST-kérés, feliratkozás, egységes hibakezeléssel.
// A tools/layers.mjs megállítja a kiadást, ha ezeket valaki közvetlenül a hass-on hívja.
// =====================================================================================================================
import { warnOnce } from "./log.js";

/** @typedef {import("./types.js").HassApi} HassApi */
/** @typedef {import("./types.js").HassMessage} HassMessage */
/** @typedef {import("./types.js").HassError} HassError */
/** @typedef {HassApi | null | undefined} MaybeHass */

/** @param {unknown} e @returns {unknown} a hiba szövege, ha van */
const errText = (e) => /** @type {{ message?: unknown } | null | undefined} */ (e)?.message || e;

// A hass.callService ígéretet ad. Ha a HA (vagy az integráció) hibát ad vissza, az elutasítás kezeletlen maradna („Uncaught (in promise)” a
// konzolon), és a dashboard nem jelezne semmit. Ezen át a hiba egyszer figyelmeztetésként kerül a
// konzolra, és az onError(hiba) jelez (a ház és a keret: rövid szöveg a meglévő buborékban, lásd serviceFailText) – mindig a hívás után, aszinkron
// (a hívó saját üzenete, pl. „3 lámpa lekapcsolva”, nem írja felül). Visszatérés: ígéret, amely soha nem utasít el – true, ha sikerült, false, ha nem.
// Ha a callService nem ígéretet ad (pl. a próbaoldal szimulátora), az siker; ha kivételt dob, az hiba.
/**
 * @param {MaybeHass} hass @param {string} domain @param {string} service @param {object} [data] @param {object} [target]
 * @param {(err: HassError) => void} [onError]
 * @returns {Promise<boolean>}
 */
export function callService(hass, domain, service, data, target, onError) {
  /** @param {unknown} e */
  const fail = (e) => {
    warnOnce(`svc:${domain}.${service}`, `${domain}.${service} hiba:`, errText(e));
    try { onError?.(/** @type {HassError} */ (e)); } catch (x) { warnOnce(`svc-cb:${domain}.${service}`, "a hiba visszajelzése (onError) maga is hibát dobott:", x); }
    return false;
  };
  const h = hass;
  if (!h?.callService) return Promise.resolve(false);
  return new Promise((res) => res(h.callService?.(domain, service, data, target))).then(() => true, fail);
}

// Csendes hívás a hibajelzőnek: script.turn_on (nem várja meg a szkriptet), a HA hibabuboréka nélkül (notifyOnError = false),
// a hiba elnyelve (a jelentés hibája se jelentsen újra)
/** @param {MaybeHass} hass @param {string} script @param {Record<string, unknown>} [variables] */
export function callScriptQuiet(hass, script, variables) {
  try { Promise.resolve(hass?.callService?.("script", "turn_on", { entity_id: `script.${script}`, variables }, undefined, false)).catch(() => {}); } catch (e) { /* nincs HA */ }
}

// Szolgáltatáshívás, amely a HA válaszát adja vissza (returnResponse – pl. egy szkript stop/response_variable eredménye). A HA hibabuboréka
// nélkül (notifyOnError = false); hibánál egyszer figyelmeztet a konzolon, és null-t ad (soha nem utasít el), a hívó a null-t hibaként kezeli.
/** @param {MaybeHass} hass @param {string} domain @param {string} service @param {object} [data] @returns {Promise<unknown>} */
export function callServiceResponse(hass, domain, service, data) {
  const h = hass;
  if (!h?.callService) return Promise.resolve(null);
  return new Promise((res) => res(h.callService?.(domain, service, data, undefined, false, true)))
    .then((r) => /** @type {{ response?: unknown } | null | undefined} */ (r)?.response ?? null, (e) => { warnOnce(`svc:${domain}.${service}`, `${domain}.${service} hiba:`, errText(e)); return null; });
}

// Egy hass-tag hívása a hass-on (this = hass, mint a HA-nál). Ha a tag hiányzik, TypeError – a régi „hass.callWS(...)” hívás is ezt dobta.
/**
 * @template {"callWS" | "callApi"} K
 * @param {MaybeHass} hass @param {K} key
 * @returns {NonNullable<HassApi[K]>}
 */
function member(hass, key) {
  const f = /** @type {HassApi} */ (hass)[key];
  if (typeof f !== "function") throw new TypeError(`hass.${key} is not a function`);
  return /** @type {NonNullable<HassApi[K]>} */ (f.bind(hass));
}

// websocket-kérés a HA felé egy helyen: hibánál egyszer figyelmeztet a konzolon, és továbbdobja a hibát (a hívó dönt)
/** @param {MaybeHass} hass @param {HassMessage} msg @returns {Promise<unknown>} */
export function callWS(hass, msg) {
  return Promise.resolve().then(() => member(hass, "callWS")(msg)).catch((e) => { warnOnce(`ws:${msg?.type}`, `${msg?.type} hiba:`, errText(e)); throw e; });
}
// Aláírt (hitelesítés nélkül is használható) cím egy HA-útvonalhoz, expires mp-ig (a kamerák élőképe és felvételei): a HA auth/sign_path
// kérése a közös callWS-en át (a hibát továbbdobja).
/** @param {MaybeHass} hass @param {string} path @param {number} expires @returns {Promise<string>} */
export const signPath = (hass, path, expires) =>
  callWS(hass, { type: "auth/sign_path", path, expires }).then((r) => /** @type {{ path: string }} */ (r).path);

// REST-kérés a HA hitelesítésével, a websocket állapotától függetlenül (a szobapanel ébredés utáni tartalék útja). A hibát továbbdobja.
/** @param {MaybeHass} hass @param {string} method @param {string} path @param {unknown} [data] @returns {Promise<unknown>} */
export function callApi(hass, method, path, data) {
  return Promise.resolve().then(() => member(hass, "callApi")(method, path, data));
}
// Feliratkozás egy websocket-üzenetfolyamra (előrejelzés, teendőlista). Az ígéret a leiratkozó függvényt adja, mint a HA-é; kapcsolat nélkül
// elutasít, a hívó a saját hibaágán kezeli.
// Az üzenet formáját a hívó adja meg (a feliratkozás fajtája szerint – a HA nem ellenőrzi helyettünk).
/** @template T @param {MaybeHass} hass @param {(msg: T) => void} onMessage @param {HassMessage} msg @returns {Promise<() => void>} */
export function subscribeMessage(hass, onMessage, msg) {
  const c = hass?.connection;
  if (!c?.subscribeMessage) return Promise.reject(new Error("nincs HA-kapcsolat")); // = !hasSubscribe(hass)
  return c.subscribeMessage(/** @type {(msg: unknown) => void} */ (onMessage), msg);
}

// a sikertelen hívás rövid szövege a buborékba: „<név>: a parancs nem sikerült” – név: a megadott (what), különben az egyetlen entitás neve
/** @param {MaybeHass} hass @param {{ entity_id?: unknown } | null | undefined} data @param {string} [what] @returns {string} */
export function serviceFailText(hass, data, what) {
  const raw = data?.entity_id || [], ids = Array.isArray(raw) ? raw : [raw];
  const id = ids.length === 1 ? String(ids[0]) : "";
  const name = what || (id ? hass?.states?.[id]?.attributes?.friendly_name || id : "");
  return name ? `${name}: a parancs nem sikerült` : "A parancs nem sikerült";
}
