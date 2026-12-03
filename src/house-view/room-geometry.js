// A ház-JSON szobapoligonjai (rooms.json) körüli segédek (house-3d-view): szintnév, a jelölők és a poligonok névmegfeleltetése,
// pont a sokszögben, a szoba poligonja és „közepe”.
import * as THREE from "three";

export const FLOOR_NAME = { szuterin: "Szuterin", foldszint: "Földszint", emelet: "Emelet" };
export const ROOM_ALIAS = { "Lépcsőház": "Folyosó", Szuterin: "Kazánház" }, TAP_ONLY_ROOMS = { "Erkély": "Dolgozószoba" };
// A szoba „közepe”: a sokszög területi súlypontja; ha kívül esne (L alakú szoba), a hozzá legközelebbi belső pont.
export const roomCenter = (pts, y) => {
  let A = 0, cx = 0, cz = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j], f = xj * zi - xi * zj; A += f; cx += (xi + xj) * f; cz += (zi + zj) * f; }
  if (Math.abs(A) < 1e-9) return null;
  cx /= 3 * A; cz /= 3 * A;
  if (!pointInPolygon(cx, cz, pts)) {
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); let best = null, bd = Infinity;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.1) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.1)
      if (pointInPolygon(x, z, pts)) { const d = (x - cx) ** 2 + (z - cz) ** 2; if (d < bd) { bd = d; best = [x, z]; } }
    if (!best) return null;
    [cx, cz] = best;
  }
  return new THREE.Vector3(cx, y, cz);
};
export function pointInPolygon(x, z, pts) { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) r = !r; } return r; }
// A szoba poligonja a szint alaprajzán (plan: HOUSE_ROOMS egy szintje) a jelölő neve szerint (ROOM_ALIAS: a ház-JSON más néven tudja);
// ha több poligon is tartozik hozzá, a pontosan ilyen nevű; null, ha nincs.
export function roomPolygon(plan, name) {
  const js = plan ? plan.rooms.filter((q) => (ROOM_ALIAS[q.name] || q.name) === name) : [];
  return js.find((x) => x.name === name) || js[0] || null;
}
