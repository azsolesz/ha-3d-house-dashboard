// Kameramatematika: a nézetek alapkamerái (a 2D-s képek Blender-kamerái, engine/data/view-cameras.json; a Kívül nézet a
// körpályáról), a forgatott kamera beállítása (rigCamera) és a szintnézetek befoglaló doboza (fitBox).
import * as THREE from "three";
import { ASPECT, ORBIT_PIVOT_XZ, ORBIT_PIVOT_Y, ELEVATION_LIMITS, DEG_TO_RAD, OUTSIDE_FIT_BOX, HOUSE_BOUNDS } from "./constants.js";
import VIEW_CAMERAS from "./data/view-cameras.json";
import { outsideOrbitCamera, OUTSIDE_ORBIT } from "./outside-orbit.js";

// ---- a 2D-s Blender-kamera átszámítása (a haz-orbit.js projectJ-jével azonos konvenció) ----
export const rotationMatrix = ([rx, ry, rz]) => {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  return [[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], [-sy, cy * sx, cy * cx]];
};
// Blender (x, y, z, Z fel) → ház-JSON / glTF (x, y = magasság, z): (x, z, −y)
export function buildBaseCamera(floor) {
  const k = floor === "kulso" ? { ...outsideOrbitCamera(0), sensor: OUTSIDE_ORBIT.sensor } : VIEW_CAMERAS[floor] || VIEW_CAMERAS.foldszint, R = rotationMatrix(k.rot);
  const RJ = [R[0], R[2], R[1].map((v) => -v)]; // sorok: x, z, −y
  const m = new THREE.Matrix4().set(RJ[0][0], RJ[0][1], RJ[0][2], 0, RJ[1][0], RJ[1][1], RJ[1][2], 0, RJ[2][0], RJ[2][1], RJ[2][2], 0, 0, 0, 0, 1);
  const w = (k.sensor || 36) / k.lens, h = w * ASPECT;
  const b = { pos: new THREE.Vector3(k.loc[0], k.loc[2], -k.loc[1]), quat: new THREE.Quaternion().setFromRotationMatrix(m),
    fovy: (2 * Math.atan(h / 2) * 180) / Math.PI, sx: 2 * (k.shift?.[0] || 0), sy: (2 * (k.shift?.[1] || 0)) / ASPECT,
    pivot: new THREE.Vector3(ORBIT_PIVOT_XZ[0], ORBIT_PIVOT_Y[floor] ?? 0, ORBIT_PIVOT_XZ[1]) };
  if (floor === "kulso") { // a körpálya kamerája a tengelyre néz: a forgáspont a nézés irányának és a tengelynek a metszése
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(b.quat), t = Math.hypot(ORBIT_PIVOT_XZ[0] - b.pos.x, ORBIT_PIVOT_XZ[1] - b.pos.z) / (Math.hypot(f.x, f.z) || 1);
    b.pivot.y = b.pos.y + t * f.y;
  }
  // a forgatás „pol” tartománya ebben a nézetben: a magassági szög a határok között maradjon (a szög a pol-lal monoton változik)
  const el = (p) => { const off = orbitOffset(b, { az: 0, pol: p, zoom: 1 }); return Math.asin(off.y / off.length()); };
  const e0 = el(0), slope = (el(0.05) - e0) / 0.05, [lo, hi] = (ELEVATION_LIMITS[floor] || ELEVATION_LIMITS.default).map((d) => d * DEG_TO_RAD);
  const p1 = (lo - e0) / slope, p2 = (hi - e0) / slope;
  b.pol = [Math.min(p1, p2), Math.max(p1, p2)];
  return b;
}
export const BASE_CAMERAS = {};
export const baseCamera = (floor) => (BASE_CAMERAS[floor] ||= buildBaseCamera(floor));
export const setProjection = (cam, b, aspect) => {
  cam.fov = b.fovy; cam.aspect = aspect; cam.updateProjectionMatrix();
  cam.projectionMatrix.elements[8] = b.sx; cam.projectionMatrix.elements[9] = b.sy; // Blender lens shift
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
};
// a forgatás a ház közepe (pivot) körül: függőleges tengely (az), a kamera jobbra mutató tengelye (pol), távolság (zoom)
export function orbitOffset(b, o, out) {
  const qAz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.az);
  const off = b.pos.clone().sub(b.pivot).applyQuaternion(qAz);
  let q = qAz.clone().multiply(b.quat);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), qPol = new THREE.Quaternion().setFromAxisAngle(right, o.pol);
  off.applyQuaternion(qPol); q = qPol.multiply(q);
  if (out) out.q = q;
  return off;
}
export function rigCamera(cam, b, o, aspect) {
  const pol = b.pol ? Math.min(b.pol[1], Math.max(b.pol[0], o.pol)) : o.pol; // nézetenként a saját határai közé
  const r = {}, off = orbitOffset(b, { ...o, pol }, r);
  cam.position.copy(b.pivot).addScaledVector(off, 1 / (o.zoom * (b.zb || 1)));
  if (o.pan) cam.position.add(o.pan); // az automatikus keretezés eltolása (párhuzamos: a nézés iránya marad)
  cam.quaternion.copy(r.q);
  cam.updateMatrixWorld(true);
  setProjection(cam, b, aspect);
  return off;
}
export const TMP_CAMERA = new THREE.PerspectiveCamera();
export const TMP_QUATERNION = new THREE.Quaternion();
// a kicsiben mutatott szint: mindig alaphelyzetben
export const FIXED_ORBIT = { az: 0, pol: 0, zoom: 1 };
// A 3D-s szintnézet (Földszint, Emelet egy-egy szint nagyban) doboza: a ház minden forgatási szögből és döntésből beférjen az 1920 ×
// 1200-as képbe – ha kell, a kamera távolabb kerül (b.zb < 1); a keret ehhez a dobozhoz igazít (mint a Kívül nézet)
const FIT_CACHE = {};
export function fitBox(floor) {
  if (floor === "kulso") return OUTSIDE_FIT_BOX;
  if (FIT_CACHE[floor]) return FIT_CACHE[floor];
  const b = baseCamera(floor), [y0, y1] = HOUSE_BOUNDS.y[floor] || HOUSE_BOUNDS.y.foldszint, P = [];
  for (const x of HOUSE_BOUNDS.x) for (const z of HOUSE_BOUNDS.z) for (const y of [y0, y1]) P.push(new THREE.Vector3(x, y, z));
  const box = () => {
    const B = [Infinity, -Infinity, Infinity, -Infinity], pols = [b.pol[0], (b.pol[0] + b.pol[1]) / 2, b.pol[1], Math.min(b.pol[1], Math.max(b.pol[0], 0))];
    for (let a = 0; a < 24; a++) for (const pol of pols) {
      rigCamera(TMP_CAMERA, b, { az: (a * Math.PI) / 12, pol, zoom: 1 }, 1 / ASPECT);
      for (const p of P) { const q = p.clone().project(TMP_CAMERA), x = (q.x + 1) * 960, y = (1 - q.y) * 600; B[0] = Math.min(B[0], x); B[1] = Math.max(B[1], x); B[2] = Math.min(B[2], y); B[3] = Math.max(B[3], y); }
    }
    return B;
  };
  rigCamera(TMP_CAMERA, b, { az: 0, pol: 0, zoom: 1 }, 1 / ASPECT);
  const c = b.pivot.clone().project(TMP_CAMERA), cx = (c.x + 1) * 960, cy = (1 - c.y) * 600; // a forgáspont a képen (forgatáskor helyben marad)
  for (let i = 0; i < 4; i++) {
    const B = box(), k = Math.min(1, (cx - 16) / (cx - B[0]), (1904 - cx) / (B[1] - cx), (cy - 16) / (cy - B[2]), (1184 - cy) / (B[3] - cy));
    if (k > 0.995) break;
    b.zb = (b.zb || 1) * k * 0.99;
  }
  const B = box();
  return (FIT_CACHE[floor] = [Math.max(0, B[0] - 8), Math.min(1920, B[1] + 8), Math.max(0, B[2] - 8), Math.min(1200, B[3] + 8)].map(Math.round));
}
