// house-dashboard-impl – a háttér: a dinamikus égbolt (<house-sky>), az álüveg (glass: "pre"), a teljes képernyős csapadék és a villám; a
// szintek csapadékának összehangolása (kamerakép, Több oldal alatt áll). A csapadék eltolással mozgó rétegekből áll
// (common/precip-layers.js), nem vászonra képkockánként rajzolva.
import { createPrecipLayers } from "../common/precip-layers.js";
import { currentGlass } from "../common/design.js";

// Önálló rész: a saját állapota az álüveg elmosott képe és figyelői, az égbolt eleme, a villám időzítője, a háttér-csapadék
// rétegei; a kerettel a host felületen beszél (house-dashboard.js _bg). Nyilvános: preblurGeo, preblurStop, updateSky, syncFloorPrecip,
// reattach, reset, stopLightning.
/** @typedef {{ frame: () => any, hass: () => any, config: () => any, floors: () => any, pageOpen: () => boolean }} WeatherBackgroundHost */
export class WeatherBackground {
  /** @param {WeatherBackgroundHost} host */
  constructor(host) {
    this._host = host;
    this._preJob = null; this._prePending = null; this._preImg = null; this._preVal = null; this._preRo = null; this._preRoTarget = null; this._preResize = null;
    this._skyWait = false; /** @type {any} */ this._skyEl = null; this._lightningTimer = null; this._precipState = null;
  }
  // visszacsatoláskor az álüveg helyfigyelői újra beállnak (az elmosott kép megvan, nem kell új égbolt-kép)
  reattach() { if (this._preImg) { this._preWatch(); this.preblurGeo(); } }
  // új keretnél (house-dashboard.js setConfig) az égbolt eleme az új .sky-ba kerül
  reset() { this._skyEl = null; }
  // a keret leválásakor a villám leáll
  stopLightning() { clearTimeout(this._lightningTimer); this._lightningTimer = null; }

  // ---- ÁLÜVEG (glass: "pre"; common/design.js PRE_RULES) – élő elmosás helyett a háttérkép egyszer elmosott, kicsinyített másolata ----
  // Minden új égbolt-képnél egyszer készül (house-sky-change: napmozgáskor legfeljebb ~4 percenként): a kép kijelzett méretének negyedén,
  // 22 / 4 px elmosással és 160 %-os telítéssel (mint a backdrop-filter: blur(22px) saturate(160%)); a szélek a kép szélső sávjának
  // kinyújtásával, hogy az elmosás ne sötétítse be őket. A kész kép az oldal gyökerére kerül (--house-preblur: url + a helye a nézetben, fixed),
  // a keret „cover” helyére igazítva – így minden üveglap a saját mögötti darabját mutatja, elemenkénti számolás nélkül
  _preblur(url) {
    if (currentGlass() !== "pre" || !url) return;
    const job = (this._preJob = (this._preJob || 0) + 1), img = new Image();
    img.decoding = "async";
    img.src = url;
    img.decode().then(() => {
      if (job !== this._preJob) return;
      const fr = this._host.frame()?.getBoundingClientRect(), iw = img.naturalWidth, ih = img.naturalHeight;
      // a keretnek még nincs mérete (rejtett lap, elrendezés előtt): a helyfigyelő a méret megjöttekor újrapróbálja
      if (!fr?.width || !iw || !ih) { this._prePending = url; this._preWatch(); return; }
      const s = Math.max(fr.width / iw, fr.height / ih), k = s / 4; // a kijelzett méret negyede (az elmosás úgyis elviszi a részleteket)
      const W = Math.max(8, Math.round(iw * k)), H = Math.max(8, Math.round(ih * k)), b = 22 / 4, m = Math.ceil(b * 3), px = Math.max(1, 1 / k);
      const a = document.createElement("canvas"); a.width = W + 2 * m; a.height = H + 2 * m;
      const g = a.getContext("2d");
      g.drawImage(img, m, m, W, H);
      // a szegély: a kép szélső sávjai kinyújtva (bal, jobb, fent, lent, sarkok)
      g.drawImage(img, 0, 0, px, ih, 0, m, m, H); g.drawImage(img, iw - px, 0, px, ih, m + W, m, m, H);
      g.drawImage(img, 0, 0, iw, px, m, 0, W, m); g.drawImage(img, 0, ih - px, iw, px, m, m + H, W, m);
      g.drawImage(img, 0, 0, px, px, 0, 0, m, m); g.drawImage(img, iw - px, 0, px, px, m + W, 0, m, m);
      g.drawImage(img, 0, ih - px, px, px, 0, m + H, m, m); g.drawImage(img, iw - px, ih - px, px, px, m + W, m + H, m, m);
      const o = document.createElement("canvas"); o.width = W; o.height = H;
      const c = o.getContext("2d");
      if (!("filter" in c)) return; // nincs vászon-szűrő (régi böngésző): marad a matt tartalék kitöltés (design.js PRE_FALLBACK)
      c.filter = `blur(${b}px) saturate(1.6)`;
      c.drawImage(a, -m, -m);
      o.toBlob((blob) => {
        if (job !== this._preJob || !blob) return;
        const old = this._preImg?.u;
        this._preImg = { u: URL.createObjectURL(blob), iw, ih };
        this.preblurGeo();
        if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
        this._preWatch();
      }, "image/webp", 0.92);
    }).catch(() => {});
  }
  // a kép helye: a keret „cover” szerinti képe a nézetben (a háttér `fixed`, ezért nézet-koordináta); nem álüveg módban a változó lekerül
  preblurGeo() {
    const p = this._preImg, fr = this._host.frame()?.getBoundingClientRect(), R = document.documentElement.style;
    if (!p || !fr?.width || currentGlass() !== "pre") { if (this._preVal) { this._preVal = null; R.removeProperty("--house-preblur"); } return; }
    const s = Math.max(fr.width / p.iw, fr.height / p.ih), w = p.iw * s, h = p.ih * s, x = fr.left + (fr.width - w) / 2, y = fr.top + (fr.height - h) / 2;
    const v = `url("${p.u}") ${x.toFixed(1)}px ${y.toFixed(1)}px / ${w.toFixed(1)}px ${h.toFixed(1)}px no-repeat fixed`;
    if (this._preVal !== v) { this._preVal = v; R.setProperty("--house-preblur", v); }
  }
  _preWatch() {
    if (this._preRo && this._preRoTarget === this._host.frame()) return;
    this._preRo?.disconnect();
    this._preRo = new ResizeObserver(() => {
      this.preblurGeo();
      const u = this._prePending;
      if (u && this._host.frame()?.getBoundingClientRect().width) { this._prePending = null; this._preblur(u); }
    });
    this._preRoTarget = this._host.frame();
    this._preRo.observe(this._host.frame());
    if (!this._preResize) { this._preResize = () => this.preblurGeo(); addEventListener("resize", this._preResize); }
  }
  preblurStop() {
    this._preJob = (this._preJob || 0) + 1;
    this._preRo?.disconnect(); this._preRo = this._preRoTarget = null;
    if (this._preResize) { removeEventListener("resize", this._preResize); this._preResize = null; }
  }

  // ---- dinamikus égbolt: a külön modul (/local/render/house-sky.js, <house-sky>) rajzolja; ha nincs betöltve, a statikus background marad ----
  updateSky() {
    const src = this._host.config().background_sky;
    if (!src || !this._host.frame()) return;
    let el = this._skyEl;
    if (!el) {
      if (!customElements.get("house-sky")) { // egyszer várakozik, nem minden hass-frissítésnél új ígéret
        if (!this._skyWait) { this._skyWait = true; customElements.whenDefined("house-sky").then(() => { this._skyWait = false; this.updateSky(); }); }
        this._skyEl = null; return;
      }
      el = this._skyEl = /** @type {any} */ (document.createElement("house-sky"));
      el.src = src;
      // az oldalak (Több lap) háttere is ugyanaz a kép
      el.addEventListener("house-sky-change", (e) => {
        const pg = this._host.frame().querySelector(".page");
        if (pg) pg.style.background = `url("${e.detail.url}") center / cover no-repeat fixed`;
        // az első kép után a statikus tartalék háttér lekerül a keretről (ne festődjön két teljes képernyős SVG egymás alá)
        setTimeout(() => { this._host.frame().style.background = "#0b1018"; }, 3300);
        this._preblur(e.detail.url); // álüveg (glass: "pre") – az új kép elmosott másolata
      });
      this._host.frame().querySelector(".sky").appendChild(el);
    }
    el.hass = this._host.hass();
  }

  // ha bármelyik látható szinten kamerakép látszik, az összes szinten áll a csapadék (lásd house-3d-view _syncPrecip) és a háttér figurái
  syncFloorPrecip() {
    const fl = Object.values(this._host.floors() || {}), any = fl.some((x) => !x.el.hidden && x.el.isCameraBusy?.());
    // a figurák és a pocsolyagyűrűk is szünetelnek (house-sky); a Több oldal alatt is, az teljesen takarja a hátteret
    if (this._skyEl) this._skyEl.paused = any || this._host.pageOpen();
    // a másik látható szinten nyitott kamerakép alatt ezen a szinten sem ugrik fel személyészlelés-értesítés
    for (const x of fl) {
      const ext = fl.some((y) => y !== x && !y.el.hidden && y.el.isCameraViewOpen?.());
      x.el.cameraViewElsewhere = ext;
    }
    const src = fl.find((x) => !x.el.hidden && x.el.precipState);
    const off = any || this._host.pageOpen(); // a Több oldal teljesen takarja a hátteret: ott sem fut
    this._precip(off ? null : src?.el.precipState[0] || null);
    this._lightning(!off && !!src?.el.precipState[1]);
  }

  // villám a teljes képernyőn, véletlen időközönként (a kártyán volt ütem szerint)
  _lightning(on) {
    if (!!this._lightningTimer === on) return;
    clearTimeout(this._lightningTimer);
    this._lightningTimer = null;
    if (!on) return;
    // háttérben lévő lapon nem villan (a lánc fut tovább, de nincs osztályváltás és kényszerített újraszámolás)
    const next = (ms) => { this._lightningTimer = setTimeout(() => { if (!document.hidden) { const el = this._host.frame().querySelector(".flashbg"); el.classList.remove("go"); void el.offsetWidth; el.classList.add("go"); } next(6000 + Math.random() * 14000); }, ms); };
    next(4000 + Math.random() * 8000);
  }

  // a csapadék a teljes háttéren, mélységi rétegekből (common/precip-layers.js): egyszer megrajzolt vásznak, amelyek csak
  // eltolással mozognak – a fő szálon nincs rajzolás és nincs rAF. A házat a szintek képe takarja; az üvegpanelek mögött van, az üveg eltakarja
  _precip(kind) {
    const cv0 = this._host.frame().querySelector(".wxbg"), w = (this._precipState ||= { cv: cv0, kind: null });
    if (w.cv !== cv0 || !w.layers) { w.layers?.destroy(); w.cv = cv0; w.kind = null; w.layers = createPrecipLayers(cv0); } // új beállításnál (setConfig) a keret újraépül
    // a dőlés a szélsebességből jön (az első szint időjárás-entitása), 5 km/h-s lépcsőkben – a kis ingadozás ne rajzoltassa újra a
    // rétegeket
    const we = Object.values(this._host.floors() || {}).map((x) => x.el?.weatherEntity).find(Boolean);
    const ws = parseFloat(this._host.hass()?.states?.[we]?.attributes?.wind_speed), wind = Number.isFinite(ws) ? Math.round(ws / 5) * 5 : null;
    if (w.kind === kind && (!kind || w.wind === wind)) return;
    w.kind = kind; w.wind = wind;
    w.layers.set(kind, { wind });
  }
}
