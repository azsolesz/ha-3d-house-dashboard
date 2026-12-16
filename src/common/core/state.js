// common/core/state.js – a HA-állapot olvasásának közös segédei, függés nélkül.

// ---- A HA-adatok közös típusa ----
// A jellemzők (attributes) szerkezetét a HA nem rögzíti: „unknown”, és ahol a kód olvassa, ott kifejezetten alakítja (Array.isArray, String, Number).
/** egy entitás állapota @typedef {{ state: string, attributes: Record<string, unknown>, last_changed?: string, last_updated?: string }} HassEntity */
/** ami a domain-függvényeknek kell a hass objektumból @typedef {{ states: Record<string, HassEntity | undefined> }} Hass */
/** a todo-lista egy tétele (todo/get_items) @typedef {{ uid?: string, summary?: string, description?: string, due?: string, status?: string }} TodoItem */

// a jellemző listaként (a HA-tól jövő, nem lista érték üres lista)
/** @param {unknown} v @returns {unknown[]} */
export const listOf = (v) => (Array.isArray(v) ? v : []);
// egy HA-tól jött objektum mezője (nem objektumnál undefined)
/** @param {unknown} o @param {string} k @returns {unknown} */
export const fieldOf = (o, k) => (o !== null && typeof o === "object" ? /** @type {Record<string, unknown>} */ (o)[k] : undefined);

// nincs adat: hiányzó entitás, „unavailable” vagy „unknown”
/** @param {{state: string} | null | undefined} s */
export const isUnavailable = (s) => !s || s.state === "unavailable" || s.state === "unknown";

// ---- Frissítés-kapuzás ----
// A HA minden állapotváltozásnál új hass objektumot ad (percenként 100–130-at), de ezek ~90 %-a a kártyát nem érinti. A rajzolás
// (haz-render-card _update, haz-nappali _renderState) alatt a hass.states-ből olvasott entitásokat egy Proxy jegyzi fel; a következő
// hass csak akkor indít rajzolást, ha ezek közül valamelyik állapot-objektuma más (a HA az érintetlen entitások objektumát megtartja).
// Biztonsági tartalék: 20 mp-enként akkor is rajzol. Object.keys(hass.states) (teljes bejárás) esetén minden változásra rajzol.
/**
 * @typedef {Set<string> & {all?: boolean}} Dependencies
 * @typedef {{states: Record<string, unknown>, themes?: unknown, locale?: unknown, connected?: boolean}} Snapshot
 */
/**
 * @template {Snapshot} T
 * @param {T} hass
 * @param {Dependencies} deps
 * @returns {T}
 */
export const trackStates = (hass, deps) => {
  const states = new Proxy(hass.states, {
    get: (t, k) => { if (typeof k === "string") deps.add(k); return Reflect.get(t, k); },
    has: (t, k) => { if (typeof k === "string") deps.add(k); return k in t; },
    ownKeys: (t) => { deps.all = true; return Reflect.ownKeys(t); },
  });
  return new Proxy(hass, { get: (t, k) => (k === "states" ? states : Reflect.get(t, k)) });
};
// zárójelezve (a ?: gyengébb volt a ||-nál, így a téma / nyelv / kapcsolat váltása nem kényszerített rajzolást): nincs függőség-lista,
// teljes bejárás, első hass, vagy téma / nyelv / kapcsolat változott → rajzol; azonos states → csak ha semmit nem olvasott; egyébként a függőségek szerint
/**
 * @param {Dependencies | undefined} deps
 * @param {Snapshot | null | undefined} old
 * @param {Snapshot} h
 */
export const hassChanged = (deps, old, h) => {
  if (!deps || deps.all || !old || old.themes !== h.themes || old.locale !== h.locale || old.connected !== h.connected) return true;
  if (old.states === h.states) return !deps.size;
  return !deps.size || [...deps].some((e) => old.states[e] !== h.states[e]);
};
