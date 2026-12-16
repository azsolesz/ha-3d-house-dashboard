// Időjárás-effektek állapotonként (felhőzet c, köd f, nedves wet …) – az égbolt-háttér és a szobapanel közös táblája
// A kulcsok a égbolt-képek
// manifestjébe kerülnek (JSON.stringify), ezért nem nevezhetők át.
export const WEATHER_EFFECTS = { sunny: { c: 0 }, "clear-night": { c: 0 }, windy: { c: .2 }, "windy-variant": { c: .55 }, partlycloudy: { c: .45 }, cloudy: { c: .85 }, fog: { c: .95, fog: 1 },
  rainy: { c: 1, wet: 1 }, pouring: { c: 1, wet: 1 }, "lightning-rainy": { c: 1, wet: 1 }, lightning: { c: 1 }, hail: { c: 1, wet: 1 }, snowy: { c: 1, wet: 1 }, "snowy-rainy": { c: 1, wet: 1 }, exceptional: { c: .5 } };
