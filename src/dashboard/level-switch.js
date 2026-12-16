// A szintválasztó (tableten a dokkban, telefonon a külön sávban): nézetváltás a beúszással, a lencse átúszása és a Földszint ↔ Emelet
// helycsere a kicsi szintes elrendezésben.
import { calm, animate, sparks } from "../common/animations.js";
import { flightRecorderMark } from "../common/flight-recorder.js";
import { VIEW_LABELS, VIEW_FLOOR } from "./floors.js";

export class LevelSwitchMixin {
  // a választó gombjai: a tableten a dokkban (.seg .views), telefonon a külön sávban (.nseg). csak ha más a nézetek listája –
  // a gombok maradnak, így a lencse át tud úszni
  _fillViewButtons() {
    const fr = this._frame;
    if (!fr) return;
    const k = this._views().join(), btns = this._views().map((v) => `<button data-v="${v}">${this._icon(VIEW_LABELS[v][1])}${VIEW_LABELS[v][0]}</button>`).join("");
    const box = fr.querySelector(".seg .views");
    if (box && box._renderKey !== k) { box._renderKey = k; box.innerHTML = btns; }
    const ns = fr.querySelector(".nseg");
    if (ns && ns._renderKey !== k) { ns._renderKey = k; ns.innerHTML = btns + `<span class="ind"><i class="sh"></i></span>`; }
  }

  _setView(v, instant) {
    if (!VIEW_FLOOR[v]) v = "f3"; // ismeretlen nézetnév: az alapnézet
    // Földszint ↔ Emelet helycsere a kicsi szintes elrendezésben – saját, könnyű animáció (_animateSwap), az alap
    // beúszás (dőlés, fényerő) nélkül
    const prev = this._view, lv = { f3: 1, e3: 1 };
    const flip = !instant && prev !== v && lv[prev] && lv[v] && this._miniView() ? this._prepareSwap(prev, v) : null;
    if (flip) instant = true; // a helycserét a saját animációja viszi: a szintváltás alap beúszása és lencse-átúszása nélkül
    this._fillViewButtons();
    this._view = v;
    if (prev !== v) flightRecorderMark("nézet", v);
    this._closeFloors();
    const show = new Set(this._shownFloors());
    for (const f of show) this._floorView(f);
    for (const [k, x] of Object.entries(this._floors)) {
      const on = show.has(k);
      if (on && x.el.hidden && this._hass) x.el.hass = this._hass;
      x.el.hidden = !on;
      x.el.refreshCameraAlerts?.(); // rejtett szinten nincs személyészlelés-élőkép (house-view camera-alerts.js update)
    }
    // a hő- / páratérkép az új nézet szintjein is
    for (const f of show) { const el = this._floors[f].el; el.heatMapMode = this._map.mode() || null; }
    this._frame.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    this._layout();
    this._moveViewLens(instant || prev === v ? null : prev);
    this._map.syncUsable(); // a Kívül nézetben a hő- / páratérkép nem elérhető (a gombok halványak, a jelmagyarázat rejtve)
    this._preloadFloors();
    // a szintek enyhén befordulva, lágyan úsznak be a menetirány felől (túllendülés nélkül); sötéten érkeznek, és lassú
    // átmenettel fényesednek fel (túlvillanás nélkül); egyszeri, kevesebb mozgásnál nincs
    if (!instant && prev !== v && this._floorsBox.animate && !calm()) {
      const d = this._views().indexOf(v) > this._views().indexOf(prev) ? 1 : -1;
      [...show].reverse().forEach((f, i) => {
        animate(this._floors[f].el, [
          { transform: `perspective(2400px) translate3d(${d * 6}%, 1%, 0) rotateY(${-d * 8}deg) scale(.96)`, opacity: 0 },
          { offset: .45, opacity: 1 },
          { transform: "perspective(2400px)", opacity: 1 },
        // 700 → 1000 ms, mint a felkapcsolódás és a menü; group level = a szintválasztó saját sebessége (common/animations.js, ANIMATION_SETTINGS.level)
        ], { duration: 1000, delay: i * 90, easing: "cubic-bezier(.22,.61,.36,1)", fill: "backwards", group: "level" });
        // a végső fényesség a szint saját állapota (elhalványított szintnél .55)
        const el = this._floors[f].el, b = parseFloat((getComputedStyle(el).filter.match(/brightness\(([\d.]+)/) || [])[1]) || 1;
        animate(el, [
          { filter: `brightness(${(b * .3).toFixed(3)}) saturate(.5)` },
          { filter: `brightness(${b}) saturate(1)` },
        ], { duration: 1000, delay: i * 90, easing: "cubic-bezier(.45,0,.35,1)", fill: "backwards", group: "level" });
      });
    }
    if (flip) this._animateSwap(flip, prev);
    if (prev !== v) this._renderState(); // a fejléc chipjei a nézettől is függnek (a mosás a Földszint nézetben a Mosókonyha jelölőjén van)
    // a jelölők szélre igazítása (_clampMarks) a képernyőn mért helyből számol, a nézetváltás animációja (beúszás, helycsere: transform) közben
    // ezért rossz eltolást adhat (a kicsi Földszinten a jobb oldali jelölők több száz képponttal balra) – az animációk végén újramér. Eddig a következő
    // állapotfrissítésig vagy a percenkénti tartalékig így maradt
    const anims = [...show].flatMap((f) => { const el = this._floors[f].el; return [...(el.getAnimations?.() || []), ...(el.picture?.getAnimations?.() || [])]; });
    if (anims.length) Promise.allSettled(anims.map((a) => a.finished)).then(() => this._clampMarksSoon());
    this._idle.armReturn();
  }

  // a csere pillanatában mindkét 3D-kép
  // egyszer, a végső méretben rajzolódik (nem képkockánként új méretben), utána csak transform / opacity animál (~0,45 mp):
  // az új nagy szint a sarokból nő a helyére, az új kicsi a sarokban halványan előtűnik
  _prepareSwap(prev, v) {
    const A = this._floors[prev]?.el, B = this._floors[v]?.el, pa = A?.picture, pb = B?.picture;
    if (!pa || !pb) return null;
    A.setAttribute("noanim", ""); B.setAttribute("noanim", "");
    this._swapping = true; // az állapotfrissítés (_renderState) az animáció utánra marad
    return { A, B, pa, pb, rb: pb.getBoundingClientRect(), ra: pa.getBoundingClientRect() };
  }

  // Lassabb, látványos helycsere. Csak transform / opacity / filter animál (a 3D-kép a
  // csere pillanatában egyszer, a végső méretben rajzolódik – így nem laggol): a két szint egy-egy ívben helyet cserél, egymás előtt elhaladva.
  // Az új nagy a sarokból nő elő (elöl, enyhe dőléssel és túllendüléssel), a régi nagy a sarokba repül és ott lesz kicsi; fényerő-hullám. ~1,2 mp.
  _animateSwap(F, prev) {
    const { A, B, pa, pb, rb, ra } = F;
    let fin = false;
    // gyors egymás utáni váltásnál az előző csere vége nem zárhatja le a még futót: csak a legutóbbi enged újra rajzolni
    const pair = (this._swapPair = [A, B]);
    const zB = B._swapZ ?? B.style.zIndex;
    B._swapZ = zB;
    const done = () => {
      if (fin) return;
      fin = true;
      const last = this._swapPair === pair;
      for (const el of pair) if (last || !this._swapPair?.includes(el)) el.removeAttribute("noanim");
      if (last || this._swapPair?.[1] !== B) { B.style.zIndex = zB; B._swapZ = null; }
      if (!last) return;
      this._swapping = false;
      if (this._swapRenderPending) { this._swapRenderPending = false; this._renderState(); }
    };
    if (ra?.width && !calm() && pb.animate) {
      const nb = pb.getBoundingClientRect(), na = pa.getBoundingClientRect();
      try { B.renderNow(); } catch (e) { /* a következő képkocka úgyis rajzol */ }
      requestAnimationFrame(() => { try { A.renderNow(); } catch (e) { /* nem baj */ } });
      this._moveViewLens(prev);
      if (nb.width && na.width && rb.width) {
        // FLIP a középpontok körül: honnan (a csere előtti hely) → hová (a mostani elrendezés); ív: a félúton a mozgásra merőlegesen kitérve
        const flip = (from, to) => ({ dx: from.left + from.width / 2 - (to.left + to.width / 2), dy: from.top + from.height / 2 - (to.top + to.height / 2), s: from.width / to.width });
        const fb = flip(rb, nb), fa = flip(ra, na), D = 1200, E = "cubic-bezier(.65,0,.35,1)";
        const arc = (f, k) => { const L = Math.hypot(f.dx, f.dy) || 1; return [(-f.dy / L) * k, (f.dx / L) * k]; };
        const [bx, by] = arc(fb, 70), [ax, ay] = arc(fa, -70);
        const T = (dx, dy, s, rx, rz) => `perspective(1800px) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)}) rotateX(${rx}deg) rotateZ(${rz}deg)`;
        B.style.zIndex = 2; // az új nagy elöl halad el
        const an = animate(pb, [
          { transformOrigin: "50% 50%", transform: T(fb.dx, fb.dy, fb.s, 22, -5), filter: "brightness(.6)" },
          { offset: .5, transformOrigin: "50% 50%", transform: T(fb.dx / 2 + bx, fb.dy / 2 + by, (fb.s + 1) / 2, 12, -2), filter: "brightness(.95)" },
          { offset: .84, transformOrigin: "50% 50%", transform: T(0, 0, 1.018, 0, 0), filter: "brightness(1.08)" },
          { transformOrigin: "50% 50%", transform: T(0, 0, 1, 0, 0), filter: "brightness(1)" },
        ], { duration: D, easing: E, group: "level" });
        animate(pa, [
          { transformOrigin: "50% 50%", transform: T(fa.dx, fa.dy, fa.s, 0, 0), filter: "brightness(1)", opacity: 1 },
          { offset: .5, transformOrigin: "50% 50%", transform: T(fa.dx / 2 + ax, fa.dy / 2 + ay, (fa.s + 1) / 2, 14, 3), filter: "brightness(.7)", opacity: .9 },
          { offset: .86, transformOrigin: "50% 50%", transform: T(0, 0, .97, 0, 0), filter: "brightness(1)", opacity: 1 },
          { transformOrigin: "50% 50%", transform: T(0, 0, 1, 0, 0), filter: "brightness(1)", opacity: 1 },
        ], { duration: D, delay: 60, easing: E, fill: "backwards", group: "level" });
        if (an) { an.onfinish = done; an.oncancel = done; } else done();
        setTimeout(done, D * 2 + 800); // biztosíték (a szintválasztó sebességbeállításával lassított animációhoz is)
        return;
      }
    }
    this._animateSwapQuick(F, prev, done);
  }

  // gyors változat: ha a csere előtti hely nem mérhető, vagy kevesebb mozgás van beállítva
  _animateSwapQuick(F, prev, done) {
    const { A, B, pa, pb, rb } = F;
    const nb = pb.getBoundingClientRect(); // az elrendezés már az új (a kicsi / nagy attribútum és a helyek beálltak)
    // csak az új nagy szint rajzolódik azonnal; a kicsi a következő képkockában (az első 150 ms-ban úgyis láthatatlan)
    try { B.renderNow(); } catch (e) { /* a következő képkocka úgyis rajzol */ }
    requestAnimationFrame(() => { try { A.renderNow(); } catch (e) { /* nem baj */ } });
    this._moveViewLens(prev); // a dokk lencséje átúszik (az alap nézetváltás most azonnali volt)
    if (calm() || !pb.animate || !nb.width || !rb.width) { done(); return; }
    const E = "cubic-bezier(.22,.61,.36,1)", sx = rb.width / nb.width, sy = rb.height / nb.height;
    const an = animate(pb, [{ transformOrigin: "0 0", transform: `translate(${(rb.left - nb.left).toFixed(1)}px, ${(rb.top - nb.top).toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` },
      { transformOrigin: "0 0", transform: "none" }], { duration: 450, easing: E, group: "level" });
    animate(pa, [{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: 150, easing: E, fill: "backwards", group: "level" });
    if (an) { an.onfinish = done; an.oncancel = done; } else done();
    setTimeout(done, 1000); // biztosíték
  }

  // a dokk szintválasztójának üveglencséje; from = az előző nézet (animálva) vagy null (azonnal a helyére, pl. átméretezéskor)
  // a telefonos választón (.nseg) is – mindig a látható választó lencséje mozog
  _moveViewLens(from) {
    for (const seg of this._frame?.querySelectorAll(".seg, .nseg") || []) this._moveSegmentLens(seg, from);
  }

  _moveSegmentLens(seg, from) {
    const ind = seg.querySelector(".ind"), to = seg.querySelector("button[data-v].on");
    if (!ind) return;
    if (!to || !to.offsetWidth) { ind.style.width = "0px"; return; }
    ind.style.top = `${to.offsetTop}px`; ind.style.height = `${to.offsetHeight}px`;
    const B = { l: to.offsetLeft, w: to.offsetWidth }, set = () => { ind.style.left = `${B.l}px`; ind.style.width = `${B.w}px`; };
    const fb = from && seg.querySelector(`button[data-v="${from}"]`);
    this._viewLensAnim?.cancel();
    set();
    if (!fb || !fb.offsetWidth || !ind.animate || calm()) return;
    const A = { l: fb.offsetLeft, w: fb.offsetWidth }, d = B.l > A.l ? 1 : -1, px = (n) => `${Math.round(n)}px`;
    const L = Math.min(A.l, B.l), R = Math.max(A.l + A.w, B.l + B.w);
    // folyadékcsepp: elöl megnyúlik a cél felé (lapul), a hátulja utánahúzódik, a célon túllendül és visszarugózik
    this._viewLensAnim = animate(ind, [
      { left: px(A.l), width: px(A.w), transform: "scale(1, 1)" },
      { offset: .4, left: px(L), width: px(R - L), transform: "scale(1, .9)" },
      { offset: .75, left: px(B.l + d * 3), width: px(B.w - 1), transform: "scale(1, 1.02)" },
      { left: px(B.l), width: px(B.w), transform: "scale(1, 1)" },
    ], { duration: 1000, easing: "cubic-bezier(.45,0,.35,1)", group: "level" }); // a 3D kép felkapcsolódásával azonos ütem (1 mp, lágy átmenet)
    const sh = ind.querySelector(".sh");
    animate(sh, [{ transform: `translateX(${d > 0 ? -120 : 220}%) skewX(-20deg)`, opacity: 0 }, { opacity: 1, offset: .3 },
      { transform: `translateX(${d > 0 ? 220 : -120}%) skewX(-20deg)`, opacity: 0 }], { duration: 850, delay: 110, easing: "cubic-bezier(.45,0,.35,1)", group: "level" });
    const ic = to.querySelector("ha-icon");
    animate(ic, [{ transform: "scale(.6) rotate(-25deg)", opacity: .3 }, { transform: "scale(1.2) rotate(8deg)", opacity: 1, offset: .5 },
      { transform: "scale(.96) rotate(-2deg)", offset: .78 }, { transform: "none" }], { duration: 730, delay: 230, easing: "cubic-bezier(.45,0,.35,1)", group: "level" });
    // szikrák az ikon közepéből (egyszeri, utána törlődnek) – a közös sparks() (common/animations.js)
    if (ic) sparks(seg, to.offsetLeft + ic.offsetLeft + ic.offsetWidth / 2, to.offsetTop + ic.offsetTop + ic.offsetHeight / 2, 9, 300, "level"); // 9 szikra, 300 ms – a szintválasztó saját üteme
  }
}
