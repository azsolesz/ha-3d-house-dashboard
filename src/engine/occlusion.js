// Takarás: rácsos sugárvetés (a jelölők, rétegek láthatósága), a talaj indexe a terep nélküli nézethez.
import * as THREE from "three";
import { CUT_HEIGHT, FLOOR_DATA_NAME, FLOOR_HEIGHT } from "./constants.js";

export class OcclusionMixin {
  // takarja-e valami a pontot a nézet kamerájából: a nézet szintjének csomópontjai (falak, bútorok; a vágósík fölötti rész nem),
  // durva rácsban (0,5 m) – a jelölők, a porszívó, a TV és a klíma rajza a 3D fölött van, így maguktól nem takarná őket a fal
  occluded(v, p) {
    const g = this._occlusionGrid(v?.floor);
    if (!g) return false;
    const o = v.cam.position, d = new THREE.Vector3().subVectors(p, o), len = d.length();
    if (len < 0.05) return false;
    const top = CUT_HEIGHT[v.floor] ?? 1000, { P, T, cells, C, X0, Z0, NX, NZ } = g, stamp = ++g.stamp;
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), pv = new THREE.Vector3(), tv = new THREE.Vector3(), qv = new THREE.Vector3();
    const steps = Math.ceil(Math.hypot(d.x, d.z) / (C / 4)) + 1;
    let prev = -1;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps, x = o.x + d.x * f, z = o.z + d.z * f, i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C);
      if (i < 0 || j < 0 || i >= NX || j >= NZ || j * NX + i === prev) continue;
      prev = j * NX + i;
      const list = cells[prev];
      if (!list) continue;
      for (const t of list) {
        if (g.seen[t] === stamp) continue;
        g.seen[t] = stamp;
        const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
        e1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); e2.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]);
        pv.crossVectors(d, e2);
        const det = e1.dot(pv);
        if (Math.abs(det) < 1e-12) continue;
        tv.set(o.x - P[a], o.y - P[a + 1], o.z - P[a + 2]);
        const u = tv.dot(pv) / det; if (u < 0 || u > 1) continue;
        qv.crossVectors(tv, e1);
        const w = d.dot(qv) / det; if (w < 0 || u + w > 1) continue;
        const k = e2.dot(qv) / det; // a szakasz paramétere (0 = kamera, 1 = a pont)
        if (k <= 0 || k * len > len - 0.04) continue;
        if (o.y + d.y * k > top + 0.002) continue; // a szint vágósíkja fölött nincs rajzolva
        return true;
      }
    }
    return false;
  }
  _occlusionGrid(floor) {
    const name = FLOOR_DATA_NAME[floor];
    if (!name || !this.loaded) return null;
    this._occ ||= {};
    if (this._occ[floor]) return this._occ[floor];
    const elev = FLOOR_HEIGHT[floor] ?? 0, top = CUT_HEIGHT[floor] ?? 1000, C = 0.5, X0 = -9, Z0 = -7, NX = 36, NZ = 28;
    const pos = [], tri = [];
    for (const o of this.nodes) {
      const x = o.userData;
      if (x.floor !== name || x.glass || x.cover || x.jelzo || x.circuit || x.lamella || x.ceiling || x.ceiling_fixture || x.pitPart || !o.geometry.index) continue;
      o.updateWorldMatrix(true, false);
      const Pa = o.geometry.attributes.position, I = x.idxBase || o.geometry.index, base0 = pos.length / 3, q = new THREE.Vector3();
      for (let i = 0; i < Pa.count; i++) { q.fromBufferAttribute(Pa, i).applyMatrix4(o.matrixWorld); pos.push(q.x, q.y, q.z); }
      for (let t = 0; t < I.count; t += 3) tri.push(base0 + I.getX(t), base0 + I.getX(t + 1), base0 + I.getX(t + 2));
    }
    const P = new Float32Array(pos), keep = [], cells = new Array(NX * NZ);
    for (let t = 0; t < tri.length; t += 3) {
      const ys = [P[tri[t] * 3 + 1], P[tri[t + 1] * 3 + 1], P[tri[t + 2] * 3 + 1]];
      if (Math.max(...ys) < elev + 0.02 || Math.min(...ys) > top) continue; // a padló nem takar (a vizsgált pontok fölötte vannak), a vágás fölötti rész nem látszik
      const xs = [P[tri[t] * 3], P[tri[t + 1] * 3], P[tri[t + 2] * 3]], zs = [P[tri[t] * 3 + 2], P[tri[t + 1] * 3 + 2], P[tri[t + 2] * 3 + 2]];
      const n = keep.length / 3;
      keep.push(tri[t], tri[t + 1], tri[t + 2]);
      const i0 = Math.max(0, Math.floor((Math.min(...xs) - X0) / C)), i1 = Math.min(NX - 1, Math.floor((Math.max(...xs) - X0) / C));
      const j0 = Math.max(0, Math.floor((Math.min(...zs) - Z0) / C)), j1 = Math.min(NZ - 1, Math.floor((Math.max(...zs) - Z0) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (cells[j * NX + i] ||= []).push(n);
    }
    const T = new Uint32Array(keep);
    return (this._occ[floor] = { P, T, cells, C, X0, Z0, NX, NZ, seen: new Uint32Array(T.length / 3), stamp: 0 });
  }
  // a terep-csomópontban a talaj és a kültéri lépcsők, pihenők, a pincelejáró együtt van: a talaj nélküli változat a 2D-s képekhez
  // hasonló (a ház az égbolt előtt áll); a talaj a 30 cm vastag lap (teteje −0,9, alja −1,2 m) és a ház körüli távoli rész
  _buildGroundIndex(o) {
    const g = o.geometry, P = g.attributes.position, I = g.index, keep = [];
    const lev = (y) => Math.abs(y + 0.9) < 0.02 || Math.abs(y + 1.2) < 0.02, far = (i) => Math.abs(P.getX(i)) > 8.6 || Math.abs(P.getZ(i)) > 6.6;
    for (let t = 0; t < I.count; t += 3) {
      const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2);
      if ((lev(P.getY(a)) && lev(P.getY(b)) && lev(P.getY(c))) || (far(a) && far(b) && far(c))) continue;
      keep.push(a, b, c);
    }
    o.userData.idxFull = I;
    o.userData.idxNoGround = new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1);
    g.setIndex(this.terrain ? I : o.userData.idxNoGround);
  }
}
