// Vetítés: 3D pont ↔ a nézet %-os helye, a 2D-s koordináták visszavetítése, egy kör / csomópont befoglaló doboza.
import * as THREE from "three";
import { baseCamera, rigCamera, TMP_CAMERA } from "./camera.js";
import { ASPECT } from "./constants.js";

export class ProjectionMixin {
  // a 2D-s kép %-os pontja → a vízszintes síkon (y = planeY) lévő 3D pont, az alapkamerával (a jelölők helye)
  backProject(floor, x, y, planeY) {
    const b = baseCamera(floor);
    rigCamera(TMP_CAMERA, b, { az: 0, pol: 0, zoom: 1 / (b.zb || 1) }, 1 / ASPECT); // a fitBox távolítása (b.zb) nélkül: a 2D-s kép kamerája
    return this._hitPlane(TMP_CAMERA, x, y, planeY);
  }
  rayFloor(v, x, y, planeY) { return v?.cam ? this._hitPlane(v.cam, x, y, planeY) : null; }
  _hitPlane(cam, x, y, planeY) {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(x / 50 - 1, 1 - y / 50), cam);
    const t = (planeY - rc.ray.origin.y) / rc.ray.direction.y;
    return t > 0 ? rc.ray.at(t, new THREE.Vector3()) : null;
  }
  // 3D pont → a nézet %-os helye; null, ha a kamera mögött van
  project(v, p) {
    const c = v.cam, q = p.clone().applyMatrix4(c.matrixWorldInverse);
    if (q.z > -0.2) return null;
    q.applyMatrix4(c.projectionMatrix);
    return [(q.x + 1) * 50, (1 - q.y) * 50];
  }
  // a kör (lámpa, jelző) csomópontjainak befoglaló doboza a világban (ház-JSON, m); null, ha nincs ilyen (vagy még nem töltődött be)
  circuitBox(c) {
    if (!this.loaded) return null;
    const B = new THREE.Box3(), tmp = new THREE.Box3();
    for (const o of this.nodes) {
      if (o.userData.circuit !== c) continue;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      o.updateWorldMatrix(true, false);
      B.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    }
    return B.isEmpty() ? null : B;
  }
  // a nézet vetítése képpontra (W × H) homogén 3×4-es mátrixként: [x·w, y·w, w] = M · [X, Y, Z, 1]
  pixelMatrix(v, W, H) {
    const c = v?.cam;
    if (!c) return null;
    const e = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements, r = (i) => [e[i], e[i + 4], e[i + 8], e[i + 12]];
    const X = r(0), Y = r(1), Wr = r(3);
    return [X.map((x, k) => (W / 2) * (x + Wr[k])), Y.map((y, k) => (H / 2) * (Wr[k] - y)), Wr];
  }
}
