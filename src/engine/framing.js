// Automatikus keretezés: a nézetben látszó geometria burka, a szögenkénti nagyítás + eltolás, a célkeret.
import * as THREE from "three";
import { baseCamera, rigCamera, TMP_CAMERA } from "./camera.js";
import { CUT_HEIGHT, ROOF_CUT_PLANES, DEG_TO_RAD, orbitGroup } from "./constants.js";

export class FramingMixin {
  // ---- a forgatható nézetek a tableten a lehető legnagyobbak, de semmi ne lógjon ki ----
  // A ház „burka”: a nézetben látszó geometria szélső pontjai 96 irányban (a vágások szerint: szint teteje, talaj alatti rész, a tető
  // kivágása); a cél-doboz (T, 1920 × 1200-as képpont) = a burok befoglalója alapnézetben, a kép széléig kinagyítva – ezt adja a kártya
  // _orbBox()-a a keretnek, amely a szabad helyre (az időjárás-oszlop és a dokk közé) a lehető legnagyobbra méretezi. Forgatáskor minden
  // szögnél újra illeszt (nagyítás + középre tolás), így a ház a cél-dobozban marad; képernyővédő-forgásnál állandó a méret.
  // early – a betöltés alatt is (a geometria kész, a fénytérképek még jönnek: _hullsEarly); máskor csak a betöltött motoron
  _hull(floor, early = false) {
    if (!this.loaded && !early) return null;
    this._hulls ||= {};
    if (this._hulls[floor]) return this._hulls[floor];
    const wasFloor = this._appliedFloor;
    this._applyLevel(floor);
    const top = CUT_HEIGHT[floor] ?? Infinity, bot = floor !== "szuterin", roofCut = floor === "emelet";
    const N = 96, dirs = [];
    for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), t = i * 2.399963; dirs.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
    const best = dirs.map(() => ({ d: -Infinity, p: null })), q = new THREE.Vector3();
    // A csúcsok 64-es tömbökben, a régi sorrendben (az index szerinti első előfordulás): ha egy tömb befoglaló dobozának legjobb sarka sem múlja
    // felül egyik irányban sem az eddigi legjobbat, a tömb egyetlen csúcsa sem válthatja le (a sarok vetülete ugyanazzal a képlettel számolva
    // sosem kisebb a csúcsénál), így kimarad. Az eredmény ugyanaz, mint tömbök nélkül, de gyorsabb (a falitableten a három nézet burka tömbök
    // nélkül ~1,2 mp volt).
    const BLK = 64, bx = new Float64Array(BLK), by = new Float64Array(BLK), bz = new Float64Array(BLK);
    for (const o of this.nodes) {
      if (!o.visible || o.userData.glass || o.userData.jelzo || o.userData.cover) continue;
      const P = o.geometry.attributes.position, I = o.userData.idxBase || o.geometry.index, isRoof = o.userData.floor === "Tető";
      o.updateWorldMatrix(true, false);
      let ord = null, cnt = P.count;
      if (I) {
        const seen = new Uint8Array(P.count); ord = new Uint32Array(P.count); cnt = 0;
        for (let k = 0; k < I.count; k++) { const i = I.getX(k); if (!seen[i]) { seen[i] = 1; ord[cnt++] = i; } }
      }
      for (let s = 0; s < cnt; s += BLK) {
        const e = Math.min(cnt, s + BLK);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let k = s; k < e; k++) {
          q.fromBufferAttribute(P, ord ? ord[k] : k).applyMatrix4(o.matrixWorld);
          const b = k - s; bx[b] = q.x; by[b] = q.y; bz[b] = q.z;
          if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; if (q.z < z0) z0 = q.z; if (q.z > z1) z1 = q.z;
        }
        let useful = false;
        for (let j = 0; j < N && !useful; j++) { const dd = dirs[j]; useful = (dd[0] > 0 ? x1 : x0) * dd[0] + (dd[1] > 0 ? y1 : y0) * dd[1] + (dd[2] > 0 ? z1 : z0) * dd[2] > best[j].d; }
        if (!useful) continue;
        for (let k = s; k < e; k++) {
          const b = k - s; q.set(bx[b], by[b], bz[b]);
          if (q.y > top + 0.01) continue;
          if (bot && q.y < -0.92 && !(q.x > 100 && q.x < 101 && q.z > 100 && q.z < 101)) continue;
          if (Math.abs(q.x) > 9.5 || Math.abs(q.z) > 7.5) continue; // a távoli terep nem a ház
          if (isRoof && roofCut && ROOF_CUT_PLANES.every((pl) => pl.distanceToPoint(q) < 0)) continue;
          for (let j = 0; j < N; j++) { const dd = dirs[j], v = q.x * dd[0] + q.y * dd[1] + q.z * dd[2]; if (v > best[j].d) { best[j].d = v; best[j].p = q.clone(); } }
        }
      }
    }
    if (wasFloor) this._applyLevel(wasFloor);
    const pts = [];
    for (const b of best) if (b.p && !pts.some((p) => p.distanceToSquared(b.p) < 1e-4)) pts.push(b.p);
    return (this._hulls[floor] = pts.length ? pts : null);
  }
  // a három nézet (Földszint, Emelet, Kívül) burka a betöltés közben, amíg a fénytérképek töltődnek – loader.js hívja a
  // letöltések elindítása után (a hálózat közben dolgozik). A betöltés végén, az első elrendezésben (layout.js _tallestHouseBox) számolva
  // szinkron, amikor a ház már látszott, akadna: a próbagépen ~0,65 s (a Kívül nézeté is, ~0,3 s), a falitableten becslés szerint 1–2 s.
  // (Időzítővel és requestIdleCallback-kel a próbán a betöltés alatt nem futott le mindhárom: a böngésző a betöltés feladatait veszi előre.) A burok
  // ugyanúgy készül (a modell geometriájából, a szint vágása szerint; a redőnyök, az üvegek és a jelzők nélkül); a cél-doboz csak a betöltés
  // után adódik (targetBox), és ami itt nem készült el, az az első használatkor számolódik
  _hullsEarly() {
    const was = this._appliedFloor;
    for (const f of ["foldszint", "emelet", "kulso"]) this._hull(f, true);
    if (!was) { this._appliedFloor = undefined; this._updateGlass(); }
  }
  // a burok illesztése: nagyítás és eltolás úgy, hogy a vetülete a T-ben (a kép %-ában) középen és a lehető legnagyobb legyen
  _solveFit(floor, az, pol, asp, T) {
    const b = baseCamera(floor), hull = this._hull(floor);
    const R = [T[0] / 19.2, T[1] / 19.2, T[2] / 12, T[3] / 12], RW = R[1] - R[0], RH = R[3] - R[2], C = [(R[0] + R[1]) / 2, (R[2] + R[3]) / 2];
    let zoom = 1; const pan = new THREE.Vector3();
    const bb = () => {
      rigCamera(TMP_CAMERA, b, { az, pol, zoom, pan }, asp);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of hull) { const v = p.clone().project(TMP_CAMERA), X = (v.x + 1) * 50, Y = (1 - v.y) * 50; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      return [x0, x1, y0, y1];
    };
    for (let it = 0; it < 4; it++) {
      let [x0, x1, y0, y1] = bb();
      zoom *= Math.min(RW / Math.max(0.5, x1 - x0), RH / Math.max(0.5, y1 - y0)); [x0, x1, y0, y1] = bb();
      const d = TMP_CAMERA.position.distanceTo(b.pivot.clone().add(pan)), th = Math.tan((TMP_CAMERA.fov * DEG_TO_RAD) / 2) * d, tw = th * TMP_CAMERA.aspect;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(TMP_CAMERA.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(TMP_CAMERA.quaternion);
      pan.addScaledVector(right, -((C[0] - (x0 + x1) / 2) / 50) * tw).addScaledVector(up, ((C[1] - (y0 + y1) / 2) / 50) * th);
    }
    return { zoom, pan };
  }
  // a cél-doboz (1920 × 1200-as képpont): alapnézetben a burok, a kép széle előtt 3 % ráhagyással a lehető legnagyobbra illesztve
  targetBox(floor) {
    if (!this._hull(floor)) return null;
    this._tbox ||= {};
    if (this._tbox[floor]) return this._tbox[floor];
    const m = 0.03, F = [1920 * m, 1920 * (1 - m), 1200 * m, 1200 * (1 - m)];
    const { zoom, pan } = this._solveFit(floor, 0, 0, 1.6, F);
    const b = baseCamera(floor);
    rigCamera(TMP_CAMERA, b, { az: 0, pol: Math.min(b.pol[1], Math.max(b.pol[0], 0)), zoom, pan }, 1.6);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of this._hull(floor)) { const v = p.clone().project(TMP_CAMERA), X = (v.x + 1) * 960, Y = (1 - v.y) * 600; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    return (this._tbox[floor] = [x0, x1, y0, y1].map(Math.round));
  }
  _fitFor(v, asp, oo) {
    const T = this.targetBox(v.floor);
    if (!T) return null;
    const o = oo || this.orbits[orbitGroup(v.floor)], b = baseCamera(v.floor), pol = b.pol ? Math.min(b.pol[1], Math.max(b.pol[0], o.pol)) : o.pol;
    const key = `${o.az.toFixed(4)}|${pol.toFixed(4)}|${asp.toFixed(3)}`;
    if (v._fitK === key) return v._fit;
    v._fitK = key; v._fit = this._solveFit(v.floor, o.az, pol, asp, T);
    return v._fit;
  }
}
