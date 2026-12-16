// =====================================================================================================================
// weather-icons.js – az időjárás-ikonok (SVG) és a hőmérséklet-színskála; az időjárás-, az előrejelzés-kártya és a szobapanel közös
// modulja
// =====================================================================================================================
export const CONDITION_LABELS = {
  "sunny": "Napos", "clear-night": "Tiszta", "partlycloudy": "Részben felhős", "cloudy": "Felhős", "rainy": "Esős", "pouring": "Zápor",
  "snowy": "Havazás", "snowy-rainy": "Havas eső", "lightning": "Zivatar", "lightning-rainy": "Zivataros eső", "fog": "Köd", "hail": "Jégeső",
  "windy": "Szeles", "windy-variant": "Szeles, felhős", "exceptional": "Rendkívüli időjárás",
};
// a kinti hőfok – ha az outdoor_temp szenzor (pl. sensor.outdoor_temp: ezt mutatja a 3D-s ház kinti jelölője és a szobapanelek
// fejléce) meg van adva és elérhető, az; különben az időjárás-entitás temperature-e (mint a szobapanelen: room-panel.js _weather).
// Használja: az időjárás- és az előrejelzés-kártya, a keret ablakának állapotsora (dashboard/popup-meta.js)
export const outdoorTemp = (h, c, s) => {
  const o = c.outdoor_temp ? h.states[c.outdoor_temp] : null;
  return o && o.state !== "" && !["unavailable", "unknown"].includes(o.state) && isFinite(+o.state) ? +o.state : s.attributes.temperature;
};
// house-weather-card ikonok (az MDI vonalikonok helyett): tömör, többszínű SVG (64 × 64), a dashboard palettájából
export const WEATHER_ICON_DEFS = `<defs>
<radialGradient id="nuw-sun" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffe9a3"/><stop offset="1" stop-color="#f5b83d"/></radialGradient>
<linearGradient id="nuw-moon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f1e4"/><stop offset="1" stop-color="#c9d3e6"/></linearGradient>
<linearGradient id="nuw-cl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c7d1df"/></linearGradient>
<linearGradient id="nuw-cd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9b5c7"/><stop offset="1" stop-color="#6f7d93"/></linearGradient>
<linearGradient id="nuw-bolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#f2a93b"/></linearGradient></defs>`;
export const sunShape = (cx, cy, r) => {
  let rays = "";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a);
    rays += `<line x1="${(cx + c * (r + 4)).toFixed(1)}" y1="${(cy + s * (r + 4)).toFixed(1)}" x2="${(cx + c * (r + 9)).toFixed(1)}" y2="${(cy + s * (r + 9)).toFixed(1)}"/>`;
  }
  return `<g stroke="#f5c04e" stroke-width="3.6" stroke-linecap="round">${rays}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#nuw-sun)"/>`;
};
export const moonShape = (cx, cy, r) => `<path d="M${cx + r * .35} ${cy - r} A${r} ${r} 0 1 0 ${cx + r} ${cy + r * .45} A${r * .8} ${r * .8} 0 0 1 ${cx + r * .35} ${cy - r} Z" fill="url(#nuw-moon)"/>`;
// felhő: (x, y) a bal alsó sarka, w szélesség; dark: sötétebb (esős / viharos)
export const cloudShape = (x, y, w, dark) => {
  const k = w / 44;
  return `<path transform="translate(${x} ${y}) scale(${k.toFixed(3)})" d="M9 0 H35 A9 9 0 0 0 36.5 -17.9 A13 13 0 0 0 11.6 -20.5 A10.2 10.2 0 0 0 9 0 Z" fill="url(#${dark ? "nuw-cd" : "nuw-cl"})"/>`;
};
export const dropsShape = (xs, y, n = 2) => `<g stroke="#6fb6f0" stroke-width="3.4" stroke-linecap="round">${xs.map((x, i) => `<line x1="${x}" y1="${y + (i % 2) * 4}" x2="${x - 3}" y2="${y + 7 + (i % 2) * 4 + (n > 2 ? 2 : 0)}"/>`).join("")}</g>`;
export const flakesShape = (xs, y) => `<g fill="#f4f8fd">${xs.map((x, i) => `<circle cx="${x}" cy="${y + (i % 2) * 6}" r="2.8"/>`).join("")}</g>`;
export const boltShape = (x, y) => `<path transform="translate(${x - 2} ${y}) scale(1.25)" d="M6 0 L0 12 H6 L3 22 L14 8 H8 L11 0 Z" fill="url(#nuw-bolt)"/>`;
export const weatherIconSvg = (k, night) => {
  const C = (dark) => cloudShape(9, 44, 46, dark);
  const sky = (cx, cy, r) => (night ? moonShape(cx + 2, cy, r * 1.35) : sunShape(cx, cy, r));
  const body = {
    "sunny": night ? moonShape(32, 32, 16) : sunShape(32, 32, 12),
    "clear-night": moonShape(32, 32, 16),
    "partlycloudy": sky(24, 24, 9) + cloudShape(14, 50, 42),
    "cloudy": cloudShape(20, 38, 36, true) + cloudShape(8, 48, 42),
    "rainy": C(false) + dropsShape([22, 32, 42], 48),
    "pouring": C(true) + dropsShape([18, 26, 34, 42, 50], 48, 3),
    "snowy": C(false) + flakesShape([21, 32, 43], 52),
    "snowy-rainy": C(false) + dropsShape([22, 42], 48) + flakesShape([32], 53),
    "lightning": C(true) + boltShape(26, 40),
    "lightning-rainy": C(true) + boltShape(26, 40) + dropsShape([16, 46], 48),
    "fog": cloudShape(9, 36, 46) + `<g stroke="#b8c4d0" stroke-width="3.4" stroke-linecap="round"><line x1="12" y1="44" x2="52" y2="44"/><line x1="18" y1="51" x2="46" y2="51"/></g>`,
    "hail": C(false) + `<g fill="#eef2f6" stroke="#9fb3c8" stroke-width="1"><circle cx="22" cy="52" r="3.4"/><circle cx="33" cy="56" r="3.4"/><circle cx="44" cy="52" r="3.4"/></g>`,
    "windy": `<g fill="none" stroke="#c9d3e6" stroke-width="3.6" stroke-linecap="round"><path d="M8 26 H38 A7 7 0 1 0 31 19"/><path d="M8 36 H48 A7 7 0 1 1 41 43"/><path d="M12 46 H28"/></g>`,
    "windy-variant": cloudShape(14, 36, 40) + `<g fill="none" stroke="#c9d3e6" stroke-width="3.4" stroke-linecap="round"><path d="M6 46 H40 A6 6 0 1 1 34 52"/></g>`,
    "exceptional": `<path d="M32 8 L58 54 H6 Z" fill="#f2b84b" stroke="#f2b84b" stroke-width="4" stroke-linejoin="round"/><rect x="29.5" y="24" width="5" height="16" rx="2.5" fill="#2a2213"/><circle cx="32" cy="47" r="3" fill="#2a2213"/>`,
  }[k] || cloudShape(8, 46, 46);
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${WEATHER_ICON_DEFS}${body}</svg>`;
};
// hőmérséklet → szín (a dashboard palettájából): hideg kék … meleg korall
/** @type {[number, number[]][]} */
export const TEMP_COLOR_STOPS = [[-10, [111, 168, 220]], [0, [126, 196, 230]], [10, [140, 197, 154]], [20, [240, 198, 116]], [30, [240, 138, 93]]];
export const tempColor = (t) => {
  if (t <= TEMP_COLOR_STOPS[0][0]) return `rgb(${TEMP_COLOR_STOPS[0][1]})`;
  for (let i = 1; i < TEMP_COLOR_STOPS.length; i++) if (t <= TEMP_COLOR_STOPS[i][0]) {
    const [a, ca] = TEMP_COLOR_STOPS[i - 1], [b, cb] = TEMP_COLOR_STOPS[i], k = (t - a) / (b - a);
    return `rgb(${ca.map((v, j) => Math.round(v + (cb[j] - v) * k)).join(",")})`;
  }
  return `rgb(${TEMP_COLOR_STOPS[TEMP_COLOR_STOPS.length - 1][1]})`;
};
// az égbolt-kép időjárás-változatai – a www/render/house-sky.js NU_WX táblája (a háttérképek manifestjének kulcsai ebből képződnek)
export const WET_CONDITIONS = ["rainy", "pouring", "snowy", "snowy-rainy", "lightning-rainy", "hail"];
// csapadékos óra – az időjárás-kártya sarka („Eső ma 14 órától”) és az előrejelzés-ablak összefoglalója ugyanezt a szabályt használja
// (két külön küszöb esetén a tablet esőt jelezhetne, a belőle nyíló ablak meg azt írná, hogy nem lesz csapadék)
export const WET_PROB = 40;
export const isWetHour = (x) => (x.precipitation_probability ?? 0) >= WET_PROB || (x.precipitation ?? 0) >= 0.3 || WET_CONDITIONS.includes(x.condition);
