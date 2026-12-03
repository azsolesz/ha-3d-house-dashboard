// Geometriai vágás vízszintes síkkal. A szintek felső vágását és a talajszint alatti rész elrejtését nem a fragment shader végzi discarddal
// (three.js vágósík + uBot), mert a discard a tablet Mali GPU-ján kikapcsolja a korai mélységtesztet: minden takart felület teljes árnyalást kapna
// (5–10 réteg képpontonként; nélküle a jelenet ~2× gyorsabb – mérve). Itt a vágás a háromszögeken történik, egyszer, betöltéskor: a síkot metsző
// háromszög kettévágva, a metszéspontok új csúcsok (helyük és uv-jük az él mentén lineárisan interpolálva – ugyanaz, amit a raszterező adna), így a
// kép a vágás mentén azonos.
import * as THREE from "three";

export class CutBuilder {
  // geo: indexelt BufferGeometry, csak position (+ uv) attribútummal; matrixWorld: a háló világmátrixa (a vágás világ-y szerint megy)
  constructor(geo, matrixWorld) {
    this.geo = geo;
    const P = geo.attributes.position, U = geo.attributes.uv, e = matrixWorld.elements;
    this.n0 = P.count;
    this.pos = Array.from(P.array.subarray(0, P.count * 3));
    this.uv = U ? Array.from(U.array.subarray(0, U.count * 2)) : null;
    // világkoordináták csúcsonként (a vágás ezek szerint megy: y a vízszintes síkokhoz, x a tető kivágásához)
    this.wx = new Array(P.count); this.wy = new Array(P.count); this.wz = new Array(P.count); // a világ-z is (a zárólap levágásához, loader.js dropSlabLip)
    for (let i = 0; i < P.count; i++) {
      const x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
      this.wx[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; this.wy[i] = e[1] * x + e[5] * y + e[9] * z + e[13]; this.wz[i] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    this.minY = Infinity; this.maxY = -Infinity;
    const I = geo.index.array;
    for (let k = 0; k < I.length; k++) { const y = this.wy[I[k]]; if (y < this.minY) this.minY = y; if (y > this.maxY) this.maxY = y; }
    this._edge = new Map();
  }
  static usable(geo) { return !!geo.index && Object.keys(geo.attributes).every((k) => k === "position" || k === "uv"); }
  _mid(i, j, V, ax) { // az (i, j) él és a sík metszéspontja – élenként egy csúcs (a szomszéd háromszögek ugyanazt kapják: nincs rés)
    const a = Math.min(i, j), b = Math.max(i, j), key = `${a}_${b}_${ax}_${V}`, w = ax === "x" ? this.wx : ax === "z" ? this.wz : this.wy;
    let v = this._edge.get(key);
    if (v !== undefined) return v;
    const t = (V - w[a]) / (w[b] - w[a]);
    v = this.wy.length;
    for (let c = 0; c < 3; c++) this.pos.push(this.pos[a * 3 + c] + (this.pos[b * 3 + c] - this.pos[a * 3 + c]) * t);
    if (this.uv) for (let c = 0; c < 2; c++) this.uv.push(this.uv[a * 2 + c] + (this.uv[b * 2 + c] - this.uv[a * 2 + c]) * t);
    this.wx.push(this.wx[a] + (this.wx[b] - this.wx[a]) * t); this.wy.push(this.wy[a] + (this.wy[b] - this.wy[a]) * t); this.wz.push(this.wz[a] + (this.wz[b] - this.wz[a]) * t);
    w[v] = V;
    this._edge.set(key, v);
    return v;
  }
  // az index (háromszöglista) kettévágva a világ-y (ax: "x" esetén a világ-x) szerint: below = a ≤ V rész, above = a > V rész (a körüljárás megmarad)
  split(index, V, ax = "y") {
    const below = [], above = [], w = ax === "x" ? this.wx : ax === "z" ? this.wz : this.wy;
    for (let k = 0; k < index.length; k += 3) {
      const t = [index[k], index[k + 1], index[k + 2]], s = t.map((i) => w[i] > V);
      if (!s[0] && !s[1] && !s[2]) { below.push(t[0], t[1], t[2]); continue; }
      if (s[0] && s[1] && s[2]) { above.push(t[0], t[1], t[2]); continue; }
      const lo = [], hi = [];
      for (let q = 0; q < 3; q++) {
        const i = t[q], j = t[(q + 1) % 3];
        (s[q] ? hi : lo).push(i);
        if (s[q] !== s[(q + 1) % 3]) { const m = this._mid(i, j, V, ax); lo.push(m); hi.push(m); }
      }
      for (let q = 1; q + 1 < lo.length; q++) below.push(lo[0], lo[q], lo[q + 1]);
      for (let q = 1; q + 1 < hi.length; q++) above.push(hi[0], hi[q], hi[q + 1]);
    }
    return { below, above };
  }
  // a háromszögek közül azok, amelyek x–z befoglalója (helyi = világ, ha nincs forgatás) metszi a téglalapot
  inRect(index, x0, x1, z0, z1, matrixWorld) {
    const e = matrixWorld.elements, p = this.pos, out = [];
    const wx = (i) => e[0] * p[i * 3] + e[4] * p[i * 3 + 1] + e[8] * p[i * 3 + 2] + e[12], wz = (i) => e[2] * p[i * 3] + e[6] * p[i * 3 + 1] + e[10] * p[i * 3 + 2] + e[14];
    for (let k = 0; k < index.length; k += 3) {
      const xs = [wx(index[k]), wx(index[k + 1]), wx(index[k + 2])], zs = [wz(index[k]), wz(index[k + 1]), wz(index[k + 2])];
      if (Math.max(...xs) < x0 || Math.min(...xs) > x1 || Math.max(...zs) < z0 || Math.min(...zs) > z1) continue;
      out.push(index[k], index[k + 1], index[k + 2]);
    }
    return out;
  }
  attr(list) { return new THREE.BufferAttribute(new Uint32Array(list), 1); }
  // az új csúcsok a geometriába (a régi csúcsok sorszáma nem változik – a régi indexek érvényesek maradnak)
  finish() {
    if (this.wy.length === this.n0) return;
    this.geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    if (this.uv) this.geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
  }
}
