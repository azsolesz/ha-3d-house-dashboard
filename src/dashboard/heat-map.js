// A hő- / páratérkép kapcsolója a dokkban: a látható szintek térképe, a jelmagyarázat és a gombok lencséje.
import { calm, animate, sparks } from "../common/animations.js";
import { legendHtml } from "../common/data.js";
import { VIEW_FLOOR } from "./views.js";

// Önálló rész: a saját állapota a térkép módja (temp / hum / null), a lencse mozgása és a szintekre írás képkockája; a kerettel a
// host felületen beszél (house-dashboard.js _map). Nyilvános: mode, usable, syncUsable, set, reset, dispose.
/**
 * @typedef {{ frame: () => any, view: () => string, floors: () => any, shownFloors: () => string[], layout: () => void, placeVacuumDone: () => void,
 *   showToast: (text: string) => void }} HeatMapHost
 */
export class HeatMap {
  /** @param {HeatMapHost} host */
  constructor(host) { this._host = host; this._mode = null; this._lensAnim = null; this._lensTimer = null; this._raf = 0; }
  // a térkép módja (temp / hum) vagy null; a keret elrendezése és a szintcsere ebből dolgozik
  mode() { return this._mode; }
  // új keretnél (house-dashboard.js _build) nincs térkép
  reset() { this._mode = null; }
  // a keret leválásakor
  dispose() { clearTimeout(this._lensTimer); cancelAnimationFrame(this._raf); }

  // a hő- / páratérkép gombjainak üveglencséje (a szintválasztóé mintájára, függőlegesen); from = az előző térkép vagy null
  _moveLens(from) {
    const box = this._host.frame()?.querySelector(".seg .mps"), ind = box?.querySelector(".mind");
    if (!ind) return;
    // a Kívül nézetben a választott térkép nem látszik (lásd syncUsable) – a lencse ott összehúzódik
    const m = (this.usable() && this._mode) || null, to = m && box.querySelector(`button[data-m="${m}"]`), fb = from && box.querySelector(`button[data-m="${from}"]`);
    const noMotion = !ind.animate || calm(), E = "cubic-bezier(.45,0,.35,1)", px = (n) => `${Math.round(n)}px`;
    this._lensAnim?.cancel();
    clearTimeout(this._lensTimer);
    if (!to || !to.offsetWidth) { // kikapcsolva: a lencse összehúzódik
      ind.classList.remove("on");
      if (fb && !noMotion) this._lensAnim = animate(ind, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.55)" }], { duration: 380, easing: E });
      return;
    }
    const y = to.offsetTop, H = to.offsetHeight;
    Object.assign(ind.style, { left: px(to.offsetLeft), top: px(y), width: px(to.offsetWidth), height: px(H) });
    ind.classList.add("on");
    const setC = () => { ind.dataset.m = m; };
    if (noMotion) { setC(); return; }
    if (!fb) { // bekapcsolás: felpattan a helyén
      setC();
      this._lensAnim = animate(ind, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1.1)", offset: .55 },
        { transform: "scale(.97)", offset: .8 }, { opacity: 1, transform: "scale(1)" }], { duration: 700, easing: E });
    } else { // váltás: megnyúlik a cél felé, átúszik, túllendül és visszarugózik; útközben átszíneződik
      const A = fb.offsetTop, d = y > A ? 1 : -1, T = Math.min(A, y), B = Math.max(A, y) + H;
      // csak transform (a kompozitoron fut, a térkép kirajzolása alatt sem akad meg); a lencse a végső helyén áll, onnan van eltolva
      const tf = (top, h, sx) => `translateY(${(top - y).toFixed(1)}px) scale(${sx}, ${(h / H).toFixed(3)})`;
      this._lensAnim = animate(ind, [
        { transform: tf(A, H, 1) },
        { offset: .4, transform: tf(T, B - T, .9) },
        { offset: .75, transform: tf(y + d * 2, H - 1, 1.03) },
        { transform: tf(y, H, 1) },
      ], { duration: 1000, easing: E });
      this._lensTimer = setTimeout(setC, 380);
    }
    animate(ind.querySelector(".sh"), [{ transform: "translateX(-120%) skewX(-20deg)", opacity: 0 }, { opacity: 1, offset: .3 },
      { transform: "translateX(220%) skewX(-20deg)", opacity: 0 }], { duration: 750, delay: fb ? 200 : 120, easing: E });
    const ic = to.querySelector("ha-icon"), rgb = m === "hum" ? "126,196,230" : "240,138,93";
    animate(ic, [{ transform: "scale(.6) rotate(-20deg)", opacity: .3 }, { transform: "scale(1.25) rotate(6deg)", opacity: 1, offset: .5 },
      { transform: "scale(.96)", offset: .78 }, { transform: "none" }], { duration: 650, delay: fb ? 300 : 150, easing: E });
    // szikrák a gomb közepéből, a térkép színében (egyszeri, utána törlődnek). A közös sparks() (common/animations.js; a főoldal szintválasztójáé:
    // 22–38 px, 600–690 ms). A szikrák egy saját, átlátszó
    // rétegbe (.mspk, a választó teljes felületén) kerülnek, így a térkép színe rájuk írható (a keret „.seg .spk” szabálya arany)
    const seg = box.parentElement, cx = box.offsetLeft + to.offsetLeft + to.offsetWidth / 2, cy = box.offsetTop + y + H / 2;
    let host = seg.querySelector(":scope > .mspk");
    if (!host) {
      host = document.createElement("span");
      host.className = "mspk";
      host.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:2";
      seg.appendChild(host);
    }
    const n0 = host.children.length;
    sparks(host, cx, cy, 8, fb ? 380 : 220);
    for (const k of [...host.children].slice(n0)) { k.style.background = `rgb(${rgb})`; k.style.boxShadow = `0 0 6px rgba(${rgb}, .9)`; }
  }

  // a Kívül nézetnek nincsenek szobái (house-view room-geometry: a FLOOR_NAME-ben nincs „kulso”, a _roomEffects null) – ott a
  // hő- / páratérkép semmit nem színez. Eddig a gomb bekapcsolt és a jelmagyarázat megjelent, a ház változatlan maradt. Most a Kívül nézetben a
  // gombok halványak, koppintásra csak tájékoztatnak; a már választott térkép megmarad, és a szintekre visszaváltva újra látszik.
  usable() { return VIEW_FLOOR[this._host.view()] !== "kulso"; }

  // nézetváltáskor (_setView): a gombok, a jelmagyarázat és a lencse a nézethez igazodik
  syncUsable() {
    const box = this._host.frame()?.querySelector(".seg .mps"), ok = this.usable();
    if (!box) return;
    const was = !box.classList.contains("na");
    box.classList.toggle("na", !ok);
    for (const b of box.querySelectorAll("button[data-m]")) b.setAttribute("aria-disabled", String(!ok));
    this._host.frame().querySelector(".legend")?.classList.toggle("on", ok && !!this._mode);
    if (was !== ok && this._mode) this._moveLens(null);
    // a színskála itt, a nézetváltás elrendezése (_layout) után tűnik el / jelenik meg – a látszó „Poros végzett” buborék
    // ehhez igazodik (különben a Kívül nézetből visszaváltva a színskála alá kerülne)
    if (this._host.frame().querySelector(":scope > .vdone.on")) this._host.placeVacuumDone();
  }

  set(m) {
    if (!this.usable()) { this._host.showToast("A hő- és páratérkép csak a Földszint és az Emelet nézetben látszik"); return; }
    const prev = this._mode || null;
    this._mode = m;
    this._host.frame().querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
    this._moveLens(prev);
    // a térkép kirajzolása (nehéz) a lencse-animáció elindulása után, a következő képkockákban – különben a lencse ~0,6 mp-ig állt
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(() => (this._raf = requestAnimationFrame(() => {
      if (this._mode !== m) return;
      for (const f of this._host.shownFloors()) { const el = this._host.floors()[f]?.el; if (el) el.heatMapMode = m; }
    })));
    const lg = this._host.frame().querySelector(".legend");
    lg.innerHTML = m ? legendHtml(m) : "";
    lg.classList.toggle("on", !!m);
    if (!prev !== !m) this._host.layout(); // bekapcsolt térképnél a ház a színskála fölé kerül (layout.js single), kikapcsolva vissza
  }
}
