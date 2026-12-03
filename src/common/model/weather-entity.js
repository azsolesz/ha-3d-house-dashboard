// common/model/weather-entity.js – az időjárás- és a csapadékesély-entitás megkeresése név nélkül. Miért: a csomagok a /local alatt
// bejelentkezés nélkül is olvashatók, az entitás neve pedig a település nevét tartalmazza – ezért a név nem kerülhet a kódba. A HA-ban egy
// weather.* entitás van (Időkép); ha több lesz, az Időképé az első, utána ábécérendben. Figyelem: a teljes bejárás (Object.keys) a
// frissítés-kapuzás Proxy-ján (core/state.js trackStates) „mindent figyel” módba kapcsolna – ezért a talált nevet megjegyzi, és csak akkor
// keres újra, ha az eltűnt (találat nélkül legfeljebb percenként).

let found = null, missAt = 0;

// a beállítás értéke: "auto" (vagy hiányzik) → magától; null / "" → nincs; egyébként a megadott entitás
export function resolveWeatherEntity(hass, value = "auto") {
  if (value !== "auto" && value !== undefined) return value || null;
  const s = hass?.states;
  if (!s) return null;
  if (found && s[found]) return found;
  if (!found && Date.now() - missAt < 60000) return null;
  const ids = Object.keys(s).filter((id) => id.startsWith("weather.")).sort();
  found = ids.find((id) => /időkép/i.test(s[id]?.attributes?.attribution || "")) || ids[0] || null;
  if (!found) missAt = Date.now();
  return found;
}

// az Időkép integráció csapadékesély-szenzora az időjárás-entitás nevéből: sensor.<név>_precipitation_probability (ha
// létezik)
export function resolvePrecipProbEntity(hass, value = "auto") {
  if (value !== "auto" && value !== undefined) return value || null;
  const w = resolveWeatherEntity(hass);
  const id = w && `sensor.${w.slice("weather.".length)}_precipitation_probability`;
  return id && hass.states[id] ? id : null;
}
