// Lámpakörök: a körök fénytérképeinek betöltése / felszabadítása és az égő körök összegzése atlaszonként (half float puffer).
import * as THREE from "three";
import { isLamp, LAMP_COLOR, PHONE } from "./constants.js";

// a lámpatérképek a csomagban 2048 px-esek. Amíg kevés kör ég, a térképek és
// az összegző puffer is 2048-as (élesebb fényfolt- és bútorkörvonal); sok égő körnél marad az 1024 (2048-on egy térkép 16 MB videómemória, minden
// lámpánál 51 térkép 816 MB lenne). A váltás hiszterézissel megy, a nagy felbontásra késleltetve (ne töltsön oda-vissza kapcsolgatás közben);
// áttűnés közben az összegzés az 1024-es pufferbe megy (képkockánként olcsó), a nyugalmi kép kerül a 2048-asba.
const LAMP_HI_PX = 2048, LAMP_LO_PX = 1024, LAMP_HI_MAX_MAPS = 10, LAMP_HI_BACK_MAPS = 8, LAMP_HI_DELAY_MS = 4000;

export class LampsMixin {
  setLamps(tg) {
    let ch = false;
    const start = [];
    for (const [c, w] of tg) {
      const L = this.lamps.get(c);
      if (!L || Math.abs(L.target - w) < 0.002) continue;
      L.target = w; ch = true;
      if (w > 0 && Object.keys(L.atlasMaps).length) start.push(L);
    }
    if (!ch) return;
    // előbb a felbontás dől el az új állapotból (egyszerre sok kör bekapcsolásakor rögtön 1024-en töltsenek), csak utána indul a betöltés
    this._lampResolution();
    for (const L of start) this._loadLamp(L).then(() => this._requestFrame()).catch((e) => console.warn("haz-3d: lámpakör", L.c, e));
    this._requestFrame();
  }
  // az égő (bekapcsolt) körök térképeinek száma dönti el a felbontást
  _lampResolution() {
    if (PHONE) { this._lampHi = false; return; } // telefonon mindig 1024 (constants.js PHONE)
    let n = 0;
    for (const L of this.lamps.values()) if (L.target > 0) n += Object.keys(L.atlasMaps).length;
    if (this._lampHi === undefined) this._lampHi = n <= LAMP_HI_MAX_MAPS;
    clearTimeout(this._lampHiTimer);
    if (this._lampHi && n > LAMP_HI_MAX_MAPS) { this._lampHi = false; this._lampResync(); }
    else if (!this._lampHi && n <= LAMP_HI_BACK_MAPS) this._lampHiTimer = setTimeout(() => { if (this.disposed) return; this._lampHi = true; this._lampResync(); }, LAMP_HI_DELAY_MS);
  }
  // a már betöltött körök áttöltése a mostani felbontásra: előbb megjön az új kép, csak utána szabadul fel a régi (nincs villanás)
  _lampResync() {
    const px = this._lampHi ? LAMP_HI_PX : LAMP_LO_PX;
    if (!this._lampHi && this._lampAccumulator) { for (const a in this._lampAccumulator.rtHi) this._lampAccumulator.rtHi[a].dispose(); this._lampAccumulator.rtHi = {}; }
    for (const L of this.lamps.values()) {
      if (!L.ready || L.px === px || L.target <= 0) { if (L.px === px) { L.rjob = null; L.rpx = 0; } continue; }
      if (L.rjob && L.rpx === px) continue; // erre a felbontásra már töltődik
      const job = (L.rjob = {}), maps = Object.entries(L.atlasMaps);
      L.rpx = px;
      Promise.all(maps.map(([a, f]) => this._retry(() => this._loadTexture(f.fajl, px, false, f.px), 2, 1500).then((t) => [a, t])))
        .then((list) => {
          if (L.rjob !== job || this.disposed || !L.ready) { for (const [, t] of list) t.dispose(); return; }
          for (const a in L.tex) L.tex[a].dispose();
          L.tex = Object.fromEntries(list); L.px = px; L.rjob = null; L.rpx = 0;
          this._lampsDirty = true; this._requestFrame();
        }, (e) => { if (L.rjob === job) { L.rjob = null; L.rpx = 0; } console.warn("haz-3d: lámpakör áttöltése", L.c, e); });
    }
    this._lampsDirty = true; this._requestFrame();
  }
  _lampEntry(c) { let L = this.lamps.get(c); if (!L) this.lamps.set(c, (L = { c, atlasMaps: {}, w: 0, target: 0, tex: {}, loading: null, ready: false })); return L; }
  // képenként újrapróbálással (_retry); ha így sem jön meg, az elutasított ígéret nem marad meg (L.loading = null – különben
  // a lámpa az oldal újratöltéséig nem világítana): 20, 40, 60 mp múlva újra, ill. a következő bekapcsoláskor. A már megjött
  // atlaszok képei megmaradnak, csak a hiányzók töltődnek újra; a régi (elbukott vagy felszabadított) betöltés késve jött képe eldobódik
  _loadLamp(L) {
    if (L.loading) return L.loading;
    if (this._lampHi === undefined) this._lampResolution();
    const job = (L.job = {}), px = L.px || (this._lampHi ? LAMP_HI_PX : LAMP_LO_PX); // a félig betöltött kör hiányzó képei a már megjöttek felbontásán
    L.px = px;
    L.loading = Promise.all(Object.entries(L.atlasMaps).filter(([a]) => !L.tex[a]).map(([a, f]) => this._retry(() => this._loadTexture(f.fajl, px, false, f.px), 3, 1500)
      .then((t) => { if (L.job === job && !this.disposed) L.tex[a] = t; else t.dispose(); })))
      .then(() => { if (L.job === job) { L.ready = true; L.fails = 0; if (L.px !== (this._lampHi ? LAMP_HI_PX : LAMP_LO_PX)) this._lampResync(); } }, (e) => {
        if (L.job === job) {
          L.loading = null; L.job = null; L.fails = (L.fails || 0) + 1;
          if (L.fails <= 3) setTimeout(() => { if (!this.disposed && L.target > 0 && !L.ready && !L.loading) this._loadLamp(L).then(() => this._requestFrame()).catch((e2) => console.warn("haz-3d: lámpakör", L.c, e2)); }, 20000 * L.fails);
        }
        throw e;
      });
    return L.loading;
  }
  _unloadLamp(L) { for (const a in L.tex) L.tex[a].dispose(); L.tex = {}; L.loading = null; L.job = null; L.rjob = null; L.rpx = 0; L.px = 0; L.ready = false; }
  // ---- lámpák összegzése atlaszonként egy félpontos pufferbe ----
  _rebuildLamps() {
    const r = this.renderer;
    // ha egy közös kör („a,b”) ég, a tagjai súlya 0 – a lámpatestük ilyenkor a közös kör súlyával világít
    const common = new Map();
    for (const L of this.lamps.values()) if (L.w > 0 && L.c.includes(",")) for (const e of L.c.split(",")) common.set(e, Math.max(common.get(e) || 0, L.w));
    for (const f of this.fixtures) { const L = this.lamps.get(f.c), col = isLamp(f.c) ? LAMP_COLOR : f.color; f.u.value.set(col[0], col[1], col[2]).multiplyScalar(Math.max(L ? L.w : 0, common.get(f.c) || 0) * 3); }
    this._lampAccumulator ||= (() => {
      const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new THREE.PlaneGeometry(1, 1);
      const mat = new THREE.ShaderMaterial({ uniforms: { tMap: { value: this.BLACK }, uS: { value: 0 }, uW: { value: 0 } }, depthTest: false, depthWrite: false, transparent: true,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
        // lámpánként kódolva (≈ sRGB) adódnak össze, mint a 2D-ben a plus-lighter rétegek: w · (erősség · szín ⊙ skála · t^p)^(1/2,2)
        // (t: a fénytérkép 0…1-re normált értéke; p > 1: élesebb fényfolt, mint a 2D-ben, a csúcs marad)
        fragmentShader: `uniform sampler2D tMap; uniform float uS, uW; varying vec2 vUv;
          void main(){ vec3 l = max(texture2D(tMap, vUv).rgb, vec3(0.0)) * uS; gl_FragColor = vec4(uW * pow(l, vec3(0.4545)), 1.0); }` });
      return { scene, cam, geo, mat, quads: [], rt: {}, rtHi: {} };
    })();
    const A = this._lampAccumulator;
    // nyugalomban (nincs áttűnés) és nagy felbontású módban a 2048-as pufferbe; különben az 1024-esbe
    let still = !!this._lampHi;
    if (still) for (const L of this.lamps.values()) { const goal = Object.keys(L.atlasMaps).length && !L.ready ? 0 : L.target; if (L.w !== goal || (L.w > 0 && L.px !== LAMP_HI_PX)) { still = false; break; } }
    const mkRT = (px) => new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    r.setScissorTest(false);
    for (const a of [1, 2, 3]) {
      const act = [];
      for (const L of this.lamps.values()) if (L.w > 0.0005 && L.tex[a]) act.push([L.tex[a], L.atlasMaps[a].skala, L.w]);
      this.atlasUniforms[a].uLamp.value = act.length ? 1 : 0;
      if (!act.length) continue;
      const rt = still ? (A.rtHi[a] ||= mkRT(LAMP_HI_PX)) : (A.rt[a] ||= mkRT(LAMP_LO_PX));
      while (A.quads.length < act.length) { const q = new THREE.Mesh(A.geo, A.mat.clone()); q.frustumCulled = false; A.quads.push(q); A.scene.add(q); }
      A.quads.forEach((q, i) => {
        q.visible = i < act.length;
        if (!q.visible) return;
        const u = q.material.uniforms, [t, sk, w] = act[i];
        u.tMap.value = t; u.uS.value = sk; u.uW.value = w;
      });
      r.setRenderTarget(rt); r.render(A.scene, A.cam);
      this.atlasUniforms[a].tLamp.value = rt.texture;
    }
    r.setRenderTarget(null);
  }
}
