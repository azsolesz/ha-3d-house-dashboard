// common/core/state.js – a HA-állapot olvasásának közös segédei, függés nélkül.

// nincs adat: hiányzó entitás, „unavailable” vagy „unknown”
export const isUnavailable = (s) => !s || s.state === "unavailable" || s.state === "unknown";

// ---- Frissítés-kapuzás ----
// A HA minden állapotváltozásnál új hass objektumot ad (percenként 100–130-at), de ezek ~90 %-a a kártyát nem érinti. A rajzolás
// (haz-render-card _update, haz-nappali _renderState) alatt a hass.states-ből olvasott entitásokat egy Proxy jegyzi fel; a következő
// hass csak akkor indít rajzolást, ha ezek közül valamelyik állapot-objektuma más (a HA az érintetlen entitások objektumát megtartja).
// Biztonsági tartalék: 20 mp-enként akkor is rajzol. Object.keys(hass.states) (teljes bejárás) esetén minden változásra rajzol.
export const trackStates = (hass, deps) => {
  const states = new Proxy(hass.states, {
    get: (t, k) => { if (typeof k === "string") deps.add(k); return t[k]; },
    has: (t, k) => { if (typeof k === "string") deps.add(k); return k in t; },
    ownKeys: (t) => { deps.all = true; return Reflect.ownKeys(t); },
  });
  return new Proxy(hass, { get: (t, k) => (k === "states" ? states : Reflect.get(t, k)) });
};
// nincs függőség-lista, teljes bejárás, első hass, vagy téma / nyelv / kapcsolat változott → rajzol; azonos states → csak ha semmit nem olvasott; egyébként
// a függőségek szerint (a zárójelezés azért kell, mert a ?: gyengébb a ||-nál, és a téma / nyelv / kapcsolat váltása különben nem kényszerítene rajzolást)
export const hassChanged = (deps, old, h) => {
  if (!deps || deps.all || !old || old.themes !== h.themes || old.locale !== h.locale || old.connected !== h.connected) return true;
  if (old.states === h.states) return !deps.size;
  return !deps.size || [...deps].some((e) => old.states[e] !== h.states[e]);
};
