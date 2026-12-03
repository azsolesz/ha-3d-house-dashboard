// Szobapanel: a több részben (parts/*.js) használt közös segédek. Nem importálja a room-panel.js-t (nincs körkörös import). sky_local: a nap
// magassága a panel saját órájából és a HA-ban beállított helyből számolódik (NOAA-közelítés + fénytörés, mint az astral) – ébredéskor a háttér és a
// napszak így akkor is jó, ha a websocket alvás közben megszakadt, és a sun.sun órákkal régebbi
export function sunElevation(date, lat, lon) {
  const r = Math.PI / 180, d = date.getTime() / 86400000 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = (23.439 - 0.00000036 * d) * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const gmst = 18.697374558 + 24.06570982441908 * d, ha = (gmst * 15 + lon) * r - ra, la = lat * r;
  let el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)) / r;
  if (el > -0.575) el += 1.02 / Math.tan((el + 10.3 / (el + 5.11)) * r) / 60;
  return el;
}
export const num = (v, d = 1) => (v == null || v === "" || isNaN(+v) ? "–" : (+v).toLocaleString("hu-HU", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const deg = (v) => (v == null || isNaN(+v) ? "–" : `${Math.round(+v)}°`);
export const dom = (e) => e.split(".")[0];
// ---- közös logika -----------------------------------------------------------------------------------------------------------
// a frissítés-kapuzás (trackStates, hassChanged), az escapeHtml és az isUnavailable a közös core-modulokból jönnek innerHTML csak akkor
// íródik, ha a tartalom változott (a legutóbb írt szöveggel vet össze – az innerHTML visszaolvasva más: &quot; → ")
export const setHtml = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } };
