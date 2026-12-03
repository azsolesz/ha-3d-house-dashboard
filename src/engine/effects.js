// Szobahatások (kijelölés, figyelmeztetés, riasztás, hő- / páratérkép) a segédtextúrán, és a porszívó takarított sávja.
import * as THREE from "three";
import { calm } from "../common/animations.js";
import { AUX_GRID } from "./constants.js";

export class EffectsMixin {
  // szobahatások egy nézetre: fx = { elev, list: [{ pts, sel, warn, crit, heat: [r,g,b] | null, vac }] } | null
  setRoomFx(v, fx) {
    if (!v) return;
    const on = fx && fx.list.some((r) => r.sel || r.warn || r.crit || r.heat || r.vac);
    const key = on ? fx.elev + JSON.stringify(fx.list.map((r) => [r.sel, r.warn, r.crit, r.heat, r.vac])) : "";
    if (v.fxKey === key) return;
    v.fxKey = key;
    // A hő- / páratérkép bekapcsolásakor (és a kettő közti váltáskor) a szín „beömlik”: a legerősebb színű (legmelegebb / legpárásabb) szobából
    // indul, és szobáról szobára terjed (fxWash; a motor _tick-je lépteti ~0,8 mp-ig, utána nincs több rajzolás). Az értékek későbbi változása nem
    // indítja újra; csökkentett mozgásnál azonnal áll be
    const mode = on ? fx.mode || null : null;
    if (mode && mode !== v.fxMode && !calm() && !v.card?.hidden) v.fxWash = this._washPlan(fx);
    else if (!mode) v.fxWash = null;
    v.fxMode = mode; v.fxLast = on ? fx : null;
    this._drawRoomFx(v, fx, on);
    if (!on) { v.fx = null; v.dirty = true; this._requestFrame(); return; }
    // pulseSince – mióta lüktet ugyanez a riasztás (a motor pulseMaxMs után álló kiemelésre vált); a kijelölés vagy a hőtérkép váltása
    // nem indítja újra, csak a riasztó szobák változása
    const pulse = fx.list.some((r) => r.warn || r.crit), pulseKey = pulse ? JSON.stringify(fx.list.map((r) => [r.warn, r.crit])) : "";
    v.fx = { y: [fx.elev - 0.15, fx.elev + 3.05], sel: fx.list.some((r) => r.sel), pulse, pulseKey,
      pulseSince: pulse && v.fx?.pulseKey === pulseKey ? v.fx.pulseSince : performance.now() };
    v.dirty = true; this._requestFrame();
  }
  // a segédvászon rajza: 0. sáv az árnyalat (hő- / páratérkép, porszívó, kijelölt), 1. sáv a jelzők; a beömlés alatt a térkép színe szobánként
  // a saját késleltetésével erősödik fel (fxWash)
  _drawRoomFx(v, fx, on) {
    const { w: W, h: H } = AUX_GRID, g = v.aux.c.getContext("2d");
    g.clearRect(0, 0, W, H); g.fillStyle = "#000"; g.fillRect(0, H, W, H);
    if (on) {
      const wash = v.fxWash, t = wash ? performance.now() - wash.t0 : 0;
      fx.list.forEach((r, i) => {
        let k = 1;
        if (wash && r.heat) { const x = Math.min(1, Math.max(0, (t - (wash.delay[i] || 0)) / wash.dur)); k = x * x * (3 - 2 * x); }
        // a 2D .rm színei: hőtérkép 42 % (kijelölve 50 %), porszívó rgba(140,197,154,.1), kijelölt rgba(255,255,255,.07)
        const col = r.heat ? `rgba(${r.heat.join(",")},${((r.sel ? 0.5 : 0.42) * k).toFixed(3)})` : r.vac ? "rgba(140,197,154,0.1)" : r.sel ? "rgba(255,255,255,0.07)" : null;
        if (col) { g.fillStyle = col; this._auxPolygon(g, r.pts, 0); g.fill(); }
        if (r.sel || r.warn || r.crit) { g.fillStyle = `rgb(${r.sel ? 255 : 0},${r.warn ? 255 : 0},${r.crit ? 255 : 0})`; this._auxPolygon(g, r.pts, H); g.fill(); }
      });
    }
    v.aux.t.needsUpdate = true;
  }
  // a beömlés terve: a legerősebb színű szoba közepétől mért távolság adja a szobák késleltetését (a legtávolabbi 480 ms-mal később indul),
  // egy szoba 280 ms alatt telik meg
  _washPlan(fx) {
    const c = fx.list.map((r) => { let x = 0, z = 0; for (const p of r.pts) { x += p[0]; z += p[1]; } return [x / r.pts.length, z / r.pts.length]; });
    let o = -1, best = -1;
    fx.list.forEach((r, i) => { if (!r.heat) return; const s = Math.max(...r.heat) - Math.min(...r.heat); if (s > best) { best = s; o = i; } });
    const dist = fx.list.map((r, i) => (r.heat && o >= 0 ? Math.hypot(c[i][0] - c[o][0], c[i][1] - c[o][1]) : 0)), max = Math.max(1e-6, ...dist);
    const delay = dist.map((d) => (d / max) * 480), dur = 280;
    return { t0: performance.now(), delay, dur, end: 480 + dur };
  }
  // a nézet segédvászna: 0. sáv árnyalat (sRGB, átlátszó), 1. sáv jelzők (r: kijelölt, g: figyelmeztetés, b: riasztás)
  _createAux(v) {
    const c = document.createElement("canvas"); c.width = AUX_GRID.w; c.height = AUX_GRID.h * 2;
    const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, AUX_GRID.h, AUX_GRID.w, AUX_GRID.h);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    v.aux = { c, t };
  }
  _auxPolygon(g, pts, y0) {
    g.beginPath();
    pts.forEach(([x, z], i) => { const px = ((x - AUX_GRID.x0) / AUX_GRID.sx) * AUX_GRID.w, py = y0 + ((z - AUX_GRID.z0) / AUX_GRID.sz) * AUX_GRID.h; if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.closePath();
  }
  // a porszívó takarított sávja egy nézetre: t = { canvas, box: [x0, z0, sx, sz], y: [ymin, ymax], key } | null (a vászon ház-JSON x/z-ben)
  setVacuumTrail(v, t) {
    if (!v) return;
    const key = t ? t.key : "";
    if (v.vtKey === key) return;
    v.vtKey = key;
    if (!t) { v.vt = null; v.dirty = true; this._requestFrame(); return; }
    if (!v.vacTrailTexture || v.vacTrailTexture.image !== t.canvas) {
      v.vacTrailTexture?.dispose();
      v.vacTrailTexture = new THREE.CanvasTexture(t.canvas); v.vacTrailTexture.colorSpace = THREE.SRGBColorSpace; v.vacTrailTexture.flipY = false; v.vacTrailTexture.generateMipmaps = false; v.vacTrailTexture.minFilter = THREE.LinearFilter;
    }
    v.vacTrailTexture.needsUpdate = true;
    v.vt = { box: t.box, y: t.y, a: t.a ?? 1 };
    v.dirty = true; this._requestFrame();
  }
}
