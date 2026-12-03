// Forgatás: húzás, lendület, nagyítás, a nézet alaphelyzetbe állítása, befordulás, képernyővédős körbeforgás.
import { baseCamera } from "./camera.js";
import { orbitGroup, ZOOM_RANGE } from "./constants.js";

export class OrbitMixin {
  // ---- forgatás (közös) ----
  orbitBy(g, daz, dpol, dt) {
    const o = this.orbits[g], pol = this._clampPolar(g, o.pol + dpol);
    if (dt) { o.vel.az = 0.75 * o.vel.az + 0.25 * (daz / dt); o.vel.pol = 0.75 * o.vel.pol + 0.25 * ((pol - o.pol) / dt); }
    o.az += daz; o.pol = pol;
    this._markActivity(g); this._dirty = true; this._requestFrame();
  }
  // a csoport döntését a látható nézeteinek határai korlátozzák (a rejtett nézetek a sajátjuk közé vágják, amikor előjönnek)
  _clampPolar(g, p) {
    let lo = -Infinity, hi = Infinity;
    for (const v of this.views) {
      if (orbitGroup(v.floor) !== g || v.card.hidden || !v.canvas.isConnected || !v.canvas.clientWidth) continue;
      const r = baseCamera(v.floor).pol; lo = Math.max(lo, r[0]); hi = Math.min(hi, r[1]);
    }
    if (lo > hi) return p;
    return Math.min(hi, Math.max(lo, p));
  }
  zoomBy(g, f) {
    const o = this.orbits[g]; o.zoom = Math.min(ZOOM_RANGE[1], Math.max(ZOOM_RANGE[0], o.zoom * f));
    this._markActivity(g); this._dirty = true; this._requestFrame();
  }
  dragStart(g) { const o = this.orbits[g]; o.drag = true; o.vel = { az: 0, pol: 0 }; this._markActivity(g); this._requestFrame(); }
  // szintgombra koppintva a nézet visszaáll az alaphelyzetbe (lágyan, mint a tétlenségi visszaállás)
  resetView(g, instant) {
    const o = this.orbits[g];
    if (!o || !this.isRotated(g)) return;
    o.drag = false; o.vel = { az: 0, pol: 0 };
    if (instant) { o.az = 0; o.pol = 0; o.zoom = 1; o.ret = null; }
    else o.ret = { t: 0, from: { az: Math.atan2(Math.sin(o.az), Math.cos(o.az)), pol: o.pol, zoom: o.zoom } };
    this._dirty = true; this._requestFrame();
  }
  // 3D-be váltáskor a ház a térben befordul a helyére (ang radiánnal elforgatva indul, ms alatt áll be)
  spinIn(g, ang = 0.52, ms = 1200) {
    const o = this.orbits[g];
    if (!o || !this.loaded) return;
    o.drag = false; o.vel = { az: 0, pol: 0 };
    o.az = -ang;
    o.ret = { t: 0, ms, from: { az: -ang, pol: o.pol, zoom: o.zoom } };
    this._dirty = true; this._requestFrame();
  }
  dragEnd(g) { this.orbits[g].drag = false; this._markActivity(g); this._requestFrame(); }
  _markActivity(g) { const o = this.orbits[g]; o.last = performance.now(); o.ret = null; }
  get moving() { return Object.values(this.orbits).some((o) => o.drag || !!o.ret || Math.abs(o.vel.az) + Math.abs(o.vel.pol) > 1e-5); }
}
