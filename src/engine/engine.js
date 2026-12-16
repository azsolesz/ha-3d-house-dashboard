import * as THREE from "three";
import { calm } from "../common/animations.js";
import { applyMixins } from "../common/mixins.js";
import { baseCamera, FIXED_ORBIT, rigCamera } from "./camera.js";
import { VIEW_LEVEL, FLOOR_LEVEL, CUT_HEIGHT, PIXEL_BUDGET_MOVING, PIXEL_BUDGET_STILL, TABLET_MOVING_SCALES, TABLET_ORBIT_FRAME_MS, orbitGroup } from "./constants.js";
import { EngineCoversMixin } from "./covers.js";
import { EffectsMixin } from "./effects.js";
import { FramingMixin } from "./framing.js";
import { govRetry, govSample, newGovState } from "./governor.js";
import { LampsMixin } from "./lamps.js";
import { LoaderMixin } from "./loader.js";
import { OcclusionMixin } from "./occlusion.js";
import { OrbitMixin } from "./orbit.js";
import { ProjectionMixin } from "./projection.js";

const ENGINES = new Map();
// a sikertelen modellbetöltések száma útvonalanként (az újrapróbálás várakozása ebből nő; sikeres betöltéskor törlődik)
const LOAD_FAILS = new Map();
// a riasztás lüktetésének üteme (ms képkockánként, ~10 kép/mp) és az álló kiemelés értéke (a lüktetés ideje, amelynél a
// sárga ~2/3-os, a piros ~3/4-es erősségű – a lüktetés felső fele)
const PULSE_FRAME_MS = 100, PULSE_STILL_T = 0.1;
// a riasztás „szívdobbanása” – PULSE_CYCLE_MS-enként egy dobbanás (piros: kettős, sárga: egy lágy), amely PULSE_BEAT_MS-ig
// tart; a motor csak a dobbanás alatt rajzol (~10 kép/mp), a szünetben egyszer (a nyugalmi fénnyel), utána alszik (a
// folyamatos hullám 10 mp-enként ~100 rajza helyett ~36). A shader ugyanebből az időből (uTime) számol (shaders.js: beat)
const PULSE_CYCLE_MS = 2800, PULSE_BEAT_MS = 950;
// a lámpa áttűnésének ideje (fel: gyorsan felgyullad és puhán beáll; le: hamar halványul, a vége lassan huny ki – izzószál), a nyíló szárny ideje (nyit: lendülettel indul,
// puhán áll meg; zár: lassan indul, a végén becsukódik); SLOW_FRAME_MS: a redőny csúszása alatt a képkockák legkisebb távolsága
const LAMP_ON_MS = 600, LAMP_OFF_MS = 800, SASH_OPEN_MS = 700, SASH_CLOSE_MS = 520, SLOW_FRAME_MS = 45;
export function getEngine(path, opts = {}) {
  let e = ENGINES.get(path);
  if (!e || e.disposed) { e = new HouseEngine(path, opts); e._key = path; ENGINES.set(path, e); }
  e.configure(opts);
  return e;
}
export class HouseEngine { // export: csak a típusellenőrzésnek (tools/typecheck/shared-state.d.ts); a csomagot nem változtatja
  constructor(path, opts) {
    this.path = path.endsWith("/") ? path : path + "/";
    this.version = opts.version || "1";
    this.terrain = !!opts.terrain;
    this.returnDelayMs = 60000;
    this.pulseMaxMs = 180000; // ennyi ms lüktetés után álló a kiemelés (a nyitva hagyott ablak ne rajzoltasson órákig)
    this.views = new Set();
    const mk = () => ({ az: 0, pol: 0, zoom: 1, vel: { az: 0, pol: 0 }, drag: false, ret: null, last: 0 });
    this.orbits = { in: mk(), out: mk() }; // in: a szintek (együtt), out: a Kívül nézet
    this.nodes = []; this.covers = []; this.fixtures = []; this.openings = [];
    this.heatNodes = []; this._heatPanels = null; // a radiátorok (nem rajzolt) jelzőlapjai és a belőlük számolt lapok (heatPanels)
    this.lamps = new Map(); this.indicators = new Map(); this.sunLayerSlots = {}; this.viewLayers = {};
    this.coverClosed = new Map(); this.glassMaterial = null;
    this.coverShown = new Map(); // a redőnyök most látszó állása
    this.coverOpenings = new Map(); // redőny → az ablaknyílása a manifestből: { top: a felső él közepe [x, y, z] (ház-JSON, m), h: magasság (m) }
    this.loaded = false; this.failed = null;
    this._dirty = true; this._lampsDirty = false; this._frameRequest = 0; this._bufferWidth = 0; this._bufferHeight = 0;
    this._tick = this._tick.bind(this);
  }
  configure(o) {
    if (o.returnS != null) this.returnDelayMs = +o.returnS * 1000;
    if (o.terrain != null && !!o.terrain !== this.terrain) {
      this.terrain = !!o.terrain;
      for (const n of this.nodes) if (n.userData.idxNoGround) n.geometry.setIndex(this.terrain ? n.userData.idxFull : n.userData.idxNoGround);
      this._dirty = true; this._requestFrame();
    }
  }
  isRotated(g) { const o = this.orbits[g]; return Math.abs(o.az) > 1e-3 || Math.abs(o.pol) > 1e-3 || Math.abs(o.zoom - 1) > 1e-3; }
  orbitKey(g) { const o = this.orbits[g]; return `${o.az.toFixed(4)},${o.pol.toFixed(4)},${o.zoom.toFixed(4)}`; }
  // ---- nézetek ----
  attach(card, floor, canvas, onFrame) {
    clearTimeout(this._disposeTimer);
    const v = { card, floor, canvas, onFrame, cam: new THREE.PerspectiveCamera(30, 1.6, 0.3, 300), dirty: true, w: 0, h: 0, ctx: null };
    this._createAux(v);
    this.views.add(v);
    this._init();
    this._requestFrame();
    return v;
  }
  detach(v) {
    this.views.delete(v);
    v.aux?.t.dispose(); v.aux = null;
    // a porszívó takarított sávjának textúrája is felszabadul (nézetenként ≈ 3,6 MB GPU-memória; különben csak a teljes
    // dispose dobná el, és minden setConfig / le- és felcsatolás után eggyel több maradna)
    v.vacTrailTexture?.dispose(); v.vacTrailTexture = null;
    if (this.disposed) return; // az eldobott motor nem indít újabb felszabadítást
    if (!this.views.size) { clearTimeout(this._disposeTimer); this._disposeTimer = setTimeout(() => { if (!this.views.size) this.dispose(); }, 60000); }
  }
  requestRender(v) { if (v) v.dirty = true; else this._dirty = true; this._requestFrame(); }
  // ---- állapot (a kártyák a hass-ból számolják, minden kártya ugyanazt adja) ----
  setNight(t) { if (!this.atlasUniforms) return; if (Math.abs(this.night.value - t) > 1e-4) { this.night.value = t; this._updateGlass(); this._dirty = true; this._requestFrame(); } this._nightValue = t; }
  setDayMul(f) { if (this.dayMultiplier && Math.abs(this.dayMultiplier.value - f) > 1e-4) { this.dayMultiplier.value = f; this._dirty = true; this._requestFrame(); } this._dayMultiplierValue = f; }
  setNightMul(f) { if (this.nightMultiplier && Math.abs(this.nightMultiplier.value - f) > 1e-4) { this.nightMultiplier.value = f; this._dirty = true; this._requestFrame(); } this._nightMultiplierValue = f; }
  circuits() { return [...this.lamps.keys()]; }
  coverEntities() { return this.covers.map((o) => o.userData.cover); }
  // a redőny ablaknyílása ({ top, h }); null, ha a modellben nincs ilyen redőny (vagy még nem töltődött be)
  coverOpening(e) { return this.coverOpenings.get(e) || null; }
  indicatorList() { return [...this.indicators.values()].map((J) => [J.c, J.kind]); }
  // a radiátorok helye a modell jelzőlapjaiból (laponként 4 csúcs; egy csomópontban több radiátor is lehet): a lap felső élének közepe
  // (top, ház-JSON, m), a lap síkjának vízszintes iránya (along: [x, z]) és szélessége (w, m), a kör (c: a fűtés érzékelője) és a szint
  // (floor: a modell szintneve) – a hőfodor-réteg (house-view/radiator-heat.js) ebből rakja ki a fonalakat; betöltés előtt üres
  heatPanels() {
    if (!this.loaded) return [];
    if (this._heatPanels) return this._heatPanels;
    const out = [];
    for (const o of this.heatNodes) {
      o.updateWorldMatrix(true, false);
      const p = o.geometry.attributes.position;
      for (let q = 0; q + 3 < p.count; q += 4) {
        const B = new THREE.Box3();
        for (let k = 0; k < 4; k++) B.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, q + k).applyMatrix4(o.matrixWorld));
        const c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3()), alongX = s.x >= s.z;
        out.push({ c: o.userData.circuit, floor: o.userData.floor, top: new THREE.Vector3(c.x, B.max.y, c.z), along: alongX ? [1, 0] : [0, 1], w: alongX ? s.x : s.z });
      }
    }
    return (this._heatPanels = out);
  }
  setIndicators(m) {
    let ch = false;
    for (const [c, s] of m) { const J = this.indicators.get(c); if (!J || J.state === (s || 0)) continue; J.state = s || 0; this._applyIndicator(J); ch = true; }
    if (ch) { this._dirty = true; this._requestFrame(); }
  }
  // ---- betöltés ----
  _init() {
    if (this.renderer || this.failed) return;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }));
    r.setPixelRatio(1);
    r.toneMapping = THREE.AgXToneMapping;
    r.localClippingEnabled = true;
    r.setClearColor(0x000000, 0);
    // az eldobáskori (dispose: forceContextLoss) környezetvesztés nem hiba – arról nincs figyelmeztetés
    r.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!this.disposed) console.warn("haz-3d: elveszett a WebGL-környezet"); });
    // visszaállt a környezet – a feltöltött képek bitmapje a feltöltés után bezárult (memória), így a three.js nem tudja őket újra
    // feltölteni (a ház fekete sziluett maradna az oldal újratöltéséig): a motor eldobódik, a nézetek újratöltik a modellt
    r.domElement.addEventListener("webglcontextrestored", () => { console.warn("haz-3d: visszaállt a WebGL-környezet – a modell újratöltődik"); this._restart(); });
    this.scene = new THREE.Scene();
    this._buildUniforms();
    this.ready = this._loadModel().then(() => LOAD_FAILS.delete(this.path), (e) => this._loadFailed(e));
  }
  // a modell nem töltődött be (a fájlonkénti újrapróbálások után sem): felirat a ház helyén, és 15 mp, 30 mp, 1, 2, 4, majd 5 perc
  // múlva a motor újraindul (a nézetek egy új motorral, betöltésjelzővel töltik újra) – így egy átmeneti hálózati hiba után a ház
  // magától visszajön
  _loadFailed(e) {
    if (this.disposed) return;
    this.failed = e;
    const n = (LOAD_FAILS.get(this.path) || 0) + 1, retry = n <= 6;
    LOAD_FAILS.set(this.path, n);
    console.error("haz-3d: a modell nem töltődött be", e);
    for (const v of this.views) v.card.on3dFail?.(e, retry);
    if (!retry) return;
    clearTimeout(this._retryTimer);
    this._retryTimer = setTimeout(() => { if (this.disposed) return; if (this.views.size) this._restart(); else this.dispose(); }, Math.min(300, 15 * 2 ** (n - 1)) * 1000);
  }
  // a motor eldobása; a csatolt nézetek egy új motorral újraépülnek (house-3d-view _on3dRestart: a modell újratöltődik, közben a
  // betöltésjelző látszik). A le nem csatolt nézetek a visszacsatoláskor építenek újra (connectedCallback: a motor eldobva)
  _restart() {
    if (this.disposed) return;
    const cards = new Set([...this.views].map((v) => v.card));
    this.dispose();
    for (const c of cards) { try { c.on3dRestart?.(); } catch (e) { console.warn("haz-3d: újraindítás", e); } }
  }
  _assetUrl(f) { return `${this.path}${f}?v=${encodeURIComponent(this.version)}`; }
  // szintnézetben (Földszint, Emelet, Szuterin) az üveg nem rajzolódik: a besütött belső látszik rajta át, füstös szín nélkül
  // (nincs ráadás réteg), a lehúzott redőny belülről a sütés szerint sötét.
  // Kívül nézetben 20 %-os világos réteg (az égboltot tükröző ablak hatása), éjjel sötétedve. _applyLevel nézetenként hívja.
  _updateGlass() {
    const m = this.glassMaterial;
    if (!m) return;
    m.visible = !this._appliedFloor || this._appliedFloor === "kulso";
    if (m.visible) {
      m.blending = THREE.NormalBlending; m.opacity = 0.2;
      m.color.lerpColors(new THREE.Color(0xb9d3e0), new THREE.Color(0x0d131c), this.night.value);
    }
  }
  _applyIndicator(J) {
    for (const { m, e } of J.mats) {
      m.uniforms.uColor.value.setRGB(...((J.state === "hutes" ? e.szin_hutes : e.szin_futes) || [1, 0.45, 0.1]));
      m.uniforms.uStr.value = J.state ? 1.3 : 0;
    }
  }
  // ---- egy nézet beállítása és rajzolása ----
  _applyLevel(floor) {
    this._appliedFloor = floor;
    this._updateGlass();
    const lvl = VIEW_LEVEL[floor] ?? 3;
    for (const o of this.nodes) {
      const x = o.userData, l = FLOOR_LEVEL[x.floor];
      let vis = x.floor === "Kint" ? true : l === undefined || (l <= lvl && !(lvl < 3 && l === lvl && (x.ceiling || x.ceiling_fixture)));
      if (x.matCut) { const cut = floor === "emelet"; if (cut) vis = true; o.material = cut ? x.matCut : x.matFull; }
      // a tetőhöz tartozó fénycsomópont (karácsonyi fényfüzér) Emelet és Földszint nézetben is látszik, a Szuterinban nem
      if (x.floor === "Tető" && x.circuit) vis = floor !== "szuterin";
      // a geometriával vágott hálók discard nélküli anyaga és a nézet előre vágott indexe (loader.js _buildFastPath)
      if (x.fast) {
        const F = x.fast, roofCut = x.matCut && floor === "emelet" && !F.roofGeo, ok = floor !== "szuterin" && !roofCut;
        if (!roofCut) o.material = ok ? F.mat : F.slow;
        const idx = (ok && F.idxCut[floor]) || F.idxMain;
        if (o.geometry.index !== idx) o.geometry.setIndex(idx);
        if (ok && F.none[floor]) vis = false;
      }
      if (x.cover) vis = vis && (x.f ?? 0) > 0.005;
      if (x.jelzo) vis = vis && !!this.indicators.get(x.circuit)?.state;
      o.visible = vis;
    }
    this.TOP_CUT.constant = CUT_HEIGHT[floor] ?? 1000;
    this.BOT_CUT.constant = floor === "szuterin" ? 1000 : 0.92;
    this.sharedUniforms.uBot.value = floor === "szuterin" ? 0 : 1;
    for (const a of [1, 2, 3]) { const L = this.viewLayers[floor]?.[a] || {}, U = this.atlasUniforms[a]; U.tVD.value = L.D?.t || this.BLACK; U.sVD.value = L.D?.s || 0; U.tVN.value = L.N?.t || this.BLACK; U.sVN.value = L.N?.s || 0; }
    this.nightInterior.value = floor === "kulso" ? 0 : 1;
  }
  // a kijelző valódi képpontsűrűsége CSS-képpontonként: a falitableten a WebView 1024 px-re rendezi az oldalt és lekicsinyíti (devicePixelRatio
  // 1,625, a valódi sűrűség 1200 / 1024 ≈ 1,17); máshol a devicePixelRatio
  _nativeScale() {
    const d = window.devicePixelRatio || 1;
    if (!window.fully) return d;
    const s = (screen.width * d) / (window.innerWidth || screen.width);
    return Number.isFinite(s) && s > 0.5 ? Math.min(d, Math.max(1, s)) : 1;
  }
  // a minőségőr állapota nézetenként (a nézetek ára nagyon eltér): lvl = a mozgás közbeni felbontás fokozata (TABLET_MOVING_SCALES), pace30 = 30 kép/mp-es ütem
  _gov(floor) { return ((this._govState ||= {})[floor] ||= newGovState()); }
  // a most forgó (nagy) nézet szintje
  _govFloor() {
    for (const v of this.views) {
      if (v.card.hidden || !v.w || v.card?.hasAttribute?.("mini")) continue;
      const o = this.orbits[orbitGroup(v.floor)];
      if (o.drag || o.ret || Math.abs(o.vel.az) + Math.abs(o.vel.pol) > 1e-5) return v.floor;
    }
    return null;
  }
  // a döntés a governor.js-ben van (önállóan tesztelhető: tools/test/governor.test.mjs)
  _govSample(G, dt) { govSample(G, dt, TABLET_MOVING_SCALES.length); }
  _govRetry(G) { govRetry(G); }
  renderNow(v) { if (!this.disposed && this.views.has(v)) this._renderView(v); }

  _renderView(v) {
    const el = v.canvas, W = el.clientWidth, H = el.clientHeight;
    if (!W || !H || !el.isConnected || v.card.hidden) return false;
    // a falitableten (Fully Kiosk: window.fully) a 3D a kijelző valódi sűrűségével rajzol (_nativeScale, ~1,17), forgatás közben is
    // (a tablet erőforrása árán, a minőségért). Ha a GPU nem bírja egyenletesen, a minőségőr (_gov) nézetenként
    // lép vissza (előbb 30 kép/mp-es ütem, aztán kisebb felbontás); megálláskor mindig natív, éles kép (a _tick éles képkockát
    // rajzol: wasMoving → _dirty). PC-n / telefonon változatlan.
    const tab = !!window.fully, isMini = !!v.card?.hasAttribute?.("mini"), nat = this._nativeScale();
    const mvScale = tab && this.moving && !isMini ? Math.min(nat, TABLET_MOVING_SCALES[this._gov(v.floor).lvl] || nat) : nat;
    const pr = Math.min(tab ? mvScale : window.devicePixelRatio || 1, Math.sqrt(((this.moving ? PIXEL_BUDGET_MOVING : PIXEL_BUDGET_STILL) * 1e6) / (W * H)));
    const w = Math.max(1, Math.round(W * pr)), h = Math.max(1, Math.round(H * pr));
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; v.ctx = null; }
    // a közös rajzpuffer a nézetek mostani igényéhez igazodik. Ha csak nőne, a tableten 1653×1033 maradna, miközben a nagy nézet 800×500-at (forgatva)
    // / 1066×666-ot kér, és a nagyobb pufferen ugyanaz a rajz drágább (mérve: 0,75×-en 26,4 → 20,8 ms, 1,0×-en 30,5 → 28,8 ms). Az elmúlt 4 mp-ben
    // rajzolt nézetek igénye számít; nőni azonnal nő, zsugorodni csak akkor, ha 1,5 mp-ig legalább 25 %-kal nagyobb a kellőnél (a forgatás eleje /
    // vége ne foglaljon újra minden alkalommal)
    const now = performance.now();
    v._need = [w, h, now];
    let nw = 0, nh = 0;
    for (const u of this.views) { const q = u._need; if (q && now - q[2] < 4000) { nw = Math.max(nw, q[0]); nh = Math.max(nh, q[1]); } }
    if (this._bufferWidth < nw || this._bufferHeight < nh) {
      this._bufferWidth = Math.max(this._bufferWidth, nw); this._bufferHeight = Math.max(this._bufferHeight, nh); this._oversizeSince = 0;
      this.renderer.setSize(this._bufferWidth, this._bufferHeight, false);
    } else if (this._bufferWidth * this._bufferHeight > 1.25 * nw * nh) {
      if (!this._oversizeSince) this._oversizeSince = now;
      else if (now - this._oversizeSince > 1500) { this._bufferWidth = nw; this._bufferHeight = nh; this._oversizeSince = 0; this.renderer.setSize(nw, nh, false); }
    } else this._oversizeSince = 0;
    this._applyLevel(v.floor);
    const F = this.sharedUniforms, fx = v.fx;
    // álló kiemelésnél (csökkentett mozgás, ill. hosszú lüktetés után) rögzített idő – a kiemelés minden rajzon ugyanolyan
    F.uFx.value = fx ? 1 : 0; F.uSel.value = fx?.sel ? 1 : 0; F.uTime.value = fx?.pulse && v._pulseLive ? (performance.now() % PULSE_CYCLE_MS) / 1000 : PULSE_STILL_T;
    F.uStill.value = fx?.pulse && v._pulseLive ? 0 : 1; // álló kiemelésnél a shader rögzített (erős) fényt ad
    F.tAux.value = v.aux?.t || this.BLACK;
    if (fx) F.uFxY.value.set(...fx.y);
    const vt = v.vt;
    F.uVac.value = vt ? vt.a : 0;
    // sáv nélkül a fekete textúra – különben a közös egyenruhában az előző (pl. a leválasztott, már felszabadított) nézet
    // textúrája maradna, és a következő rajz újra feltöltené (a felszabadítás hiába volna)
    F.tVac.value = vt ? v.vacTrailTexture : this.BLACK;
    if (vt) { F.uVacBox.value.set(...vt.box); F.uVacY.value.set(...vt.y); }
    // csak a nagy (alsó) szint forog – a kicsiben mutatott (mini) alaphelyzetben marad
    const mini = !!v.card?.hasAttribute?.("mini"), o = mini ? FIXED_ORBIT : this.orbits[orbitGroup(v.floor)], fit = this._fitFor(v, w / h, mini ? FIXED_ORBIT : null);
    rigCamera(v.cam, baseCamera(v.floor), fit ? { az: o.az, pol: o.pol, zoom: o.zoom * fit.zoom, pan: fit.pan } : o, w / h);
    v.w = w; v.h = h;
    const r = this.renderer;
    r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true);
    r.render(this.scene, v.cam);
    const ctx = v.ctx || (v.ctx = el.getContext("2d"));
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(r.domElement, 0, this._bufferHeight - h, w, h, 0, 0, w, h);
    v.dirty = false;
    try { v.onFrame?.(v); } catch (e) { console.warn("haz-3d: jelölők", e); }
    return true;
  }
  _requestFrame() { if (!this._frameRequest && !this.disposed) this._frameRequest = requestAnimationFrame(this._tick); }
  _tick(now) {
    this._frameRequest = 0;
    // alulról is korlátozva – ha a képkocka időbélyege visszafelé ugrik (fej nélküli böngészőben előfordult), a negatív
    // lépés a nyíló szárnyat a 0…1 tartományon kívülre vinné (kifelé pörögne)
    const dt = Math.max(0, Math.min(100, now - (this._last || now))); this._last = now;
    let more = false, fast = false, slow = false; // fast: teljes ütemű animáció fut (lámpa, szárny); slow: ritkított ütemű (redőny csúszása)
    // lámpák áttűnése, betöltés alatt 0-n marad
    for (const L of this.lamps.values()) {
      const has = !!Object.keys(L.atlasMaps).length, goal = has && !L.ready ? 0 : L.target;
      if (L.w === goal) { L.fade = null; if (goal === 0 && L.ready && L.target === 0) { this._unloadLamp(L); this._lampsDirty = true; } continue; }
      // görbével: a mostani értékről a célra, köbös „megérkezéssel” (gyors indulás, puha vég)
      if (!L.fade || L.fade.to !== goal) L.fade = { from: L.w, to: goal, t: 0 };
      const F = L.fade; F.t = Math.min(1, F.t + dt / (goal > F.from ? LAMP_ON_MS : LAMP_OFF_MS));
      L.w = F.t >= 1 ? goal : F.from + (goal - F.from) * (1 - Math.pow(1 - F.t, 3));
      this._lampsDirty = true; more = true; fast = true;
    }
    // nyíló szárnyak (nyitás 700 ms, zárás 520 ms; a görbe a _applyOpening-ben)
    for (const w of this.openings) {
      if (w.f === w.target) continue;
      const s = dt / (w.target ? SASH_OPEN_MS : SASH_CLOSE_MS); w.f = Math.min(1, Math.max(0, w.f < w.target ? Math.min(w.target, w.f + s) : Math.max(w.target, w.f - s)));
      this._applyOpening(w); this._dirty = true; more = true; fast = true;
    }
    // a hő- / páratérkép „beömlése” (effects.js fxWash): amíg tart, a segédvászon újrarajzolódik és a nézet rajzol
    for (const v of this.views) {
      if (!v.fxWash) continue;
      if (v.card.hidden || !v.canvas.isConnected || !v.fxLast) { v.fxWash = null; continue; }
      const done = performance.now() - v.fxWash.t0 >= v.fxWash.end;
      this._drawRoomFx(v, v.fxLast, true);
      if (done) v.fxWash = null; else { more = true; fast = true; }
      v.dirty = true;
    }
    // a redőnyök csúszása az új állásba (covers.js _glideCovers) – ritkított ütemben (~20 kép/mp), mert a redőny lassan jár
    const glide = this.loaded ? this._glideCovers() : 0; // 1 = mozog, de nem változott (képkocka rajzolás nélkül), 2 = újrarajzolás
    if (glide) { if (glide > 1) this._dirty = true; more = true; slow = true; }
    // forgatás csoportonként: lendület, majd tétlenség után visszaállás
    let wait = Infinity;
    for (const o of Object.values(this.orbits)) {
      const g = o === this.orbits.out ? "out" : "in";
      if (!o.drag && !o.ret) {
        if (Math.abs(o.vel.az) + Math.abs(o.vel.pol) > 1e-5) {
          const k = Math.pow(0.0025, dt / 1000), want = o.pol + o.vel.pol * dt, pol = this._clampPolar(g, want);
          if (pol !== want) o.vel.pol = 0;
          o.az += o.vel.az * dt; o.pol = pol; o.vel.az *= k; o.vel.pol *= k;
          if (Math.abs(o.vel.az) + Math.abs(o.vel.pol) < 2e-5) o.vel = { az: 0, pol: 0 };
          this._dirty = true; more = true;
        } else if (this.isRotated(g) && this.returnDelayMs > 0) {
          if (now - o.last > this.returnDelayMs) o.ret = { t: 0, from: { az: Math.atan2(Math.sin(o.az), Math.cos(o.az)), pol: o.pol, zoom: o.zoom } };
          else wait = Math.min(wait, this.returnDelayMs - (now - o.last));
        }
      }
      if (o.ret) {
        const R = o.ret; R.t = Math.min(1, R.t + dt / (R.ms || 1400)); const e = R.t * R.t * (3 - 2 * R.t);
        o.az = R.from.az * (1 - e); o.pol = R.from.pol * (1 - e); o.zoom = R.from.zoom + (1 - R.from.zoom) * e;
        if (R.t >= 1) { o.az = 0; o.pol = 0; o.zoom = 1; o.ret = null; }
        this._dirty = true; more = true;
      }
    }
    // riasztás – lüktet, legfeljebb ~10 kép/mp, a nézetek együtt, és a köztes időben nincs rAF-hurok (időzítő ébreszt): a folyamatos
    // rAF időkorlát nélkül egy nyitva hagyott ablaknál órákig teljes 3D-rajzolás volna a tableten, a képernyővédő alatt is.
    // Csökkentett mozgásnál (prefers-reduced-motion, houseAnimation.off) és pulseMaxMs lüktetés után álló a kiemelés
    let pulseWait = Infinity;
    const still = calm(), live = [];
    for (const v of this.views) {
      if (!v.fx?.pulse || v.card.hidden || !v.canvas.isConnected) continue;
      const on = !still && now - (v.fx.pulseSince ?? now) < this.pulseMaxMs;
      if (on !== v._pulseLive) { v._pulseLive = on; v.dirty = true; } // lüktetés ↔ álló: egy rajz az új értékkel
      if (on) live.push(v);
    }
    if (live.length) {
      // csak a dobbanás alatt rajzol; a szünet elején egyszer (a nyugalmi fénnyel), utána a következő dobbanásig alszik
      const ph = performance.now() % PULSE_CYCLE_MS;
      if (ph < PULSE_BEAT_MS) {
        this._pulseRest = false;
        const due = (this._pulseFrameAt || 0) + PULSE_FRAME_MS - now;
        if (due <= 0) { this._pulseFrameAt = now; for (const v of live) v.dirty = true; pulseWait = PULSE_FRAME_MS; } else pulseWait = due;
      } else {
        if (!this._pulseRest) { this._pulseRest = true; for (const v of live) v.dirty = true; }
        pulseWait = PULSE_CYCLE_MS - ph + 4;
      }
    }
    if (!this.loaded) { if (!this.failed) more = true; }
    else {
      if (this._lampsDirty) { this._lampsDirty = false; this._rebuildLamps(); this._dirty = true; }
      const wasMoving = this._wasMoving, mv = this.moving;
      if (wasMoving && !mv) this._dirty = true; // megállt: éles képkocka
      this._wasMoving = mv;
      const orbiting = Object.values(this.orbits).some((o) => o.drag || o.ret || Math.abs(o.vel.az) + Math.abs(o.vel.pol) > 1e-5);
      // húzás / lendület / visszaállás közben a falitableten egyenletes ~30 kép/mp (TABLET_ORBIT_FRAME_MS, 4 ms tűréssel a képfrissítés
      // ingadozására) – különben minden képfrissítéskor rajzolna, amit a GPU nem bír, és a képkockák egyenetlenül jönnének. PC-n /
      // telefonon ez nem érvényes. A 30-as ütem csak akkor él, ha a minőségőr szerint a nézet a teljes ütemet nem bírja (_govSample)
      const G = orbiting && window.fully ? this._gov(this._govFloor() || "foldszint") : null;
      if (G && !wasMoving) this._govRetry(G);
      const orbitThr = !!G && G.pace30 && now - (this._orbitFrameAt || 0) < TABLET_ORBIT_FRAME_MS - 4;
      // ha csak a redőny csúszik (más nem mozog), legfeljebb ~20 kép/mp
      const thr = orbitThr || (!orbiting && !fast && slow && !this._lampsDirty && now - (this._slowFrameAt || 0) < SLOW_FRAME_MS);
      // a kihagyott képkocka a következő ütemben jön (álló ujjnál nincs újabb pointermove, ami a hurkot felébresztené)
      if (orbitThr && (this._dirty || [...this.views].some((v) => v.dirty))) more = true;
      if (!thr) {
        if (orbiting) { if (G) this._govSample(G, now - (this._orbitFrameAt || 0)); this._orbitFrameAt = now; }
        if (slow) this._slowFrameAt = now;
        // forgatás közben a kicsi (álló) szint nem rajzolódik újra (a megállás után egyszer igen) – fél annyi munka a tableten
        for (const v of this.views) if ((this._dirty && !(mv && v.w && v.card?.hasAttribute?.("mini"))) || v.dirty) { if (!this._renderView(v)) v.dirty = true; }
        this._dirty = false;
      }
    }
    if (more) this._requestFrame();
    else if (wait < Infinity || pulseWait < Infinity) { clearTimeout(this._returnTimer); this._returnTimer = setTimeout(() => this._requestFrame(), Math.min(wait < Infinity ? Math.max(50, wait + 20) : Infinity, Math.max(10, pulseWait - 4))); }
  }
  dispose() {
    if (this.disposed) return; // egyszer (az újraindítás és a leválás időzítője is hívhatja)
    this.disposed = true;
    cancelAnimationFrame(this._frameRequest); clearTimeout(this._returnTimer); clearTimeout(this._retryTimer); clearTimeout(this._disposeTimer);
    // a környezet elengedése az erőforrások előtt – a GPU-memória vele együtt felszabadul, és a visszaállt környezeten a régi objektumok
    // törlése nem ad „object does not belong to this context” hibák százait (az elveszett környezeten a hívások csendben üresek)
    const gl = this.renderer?.getContext();
    if (gl && !gl.isContextLost()) this.renderer.forceContextLoss();
    this.scene?.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose()); } });
    for (const a of [1, 2, 3]) for (const k in this.atlasUniforms?.[a] || {}) { const t = this.atlasUniforms[a][k].value; if (t?.isTexture && t !== this.BLACK) t.dispose(); }
    for (const v of Object.values(this.viewLayers)) for (const x of Object.values(v)) for (const y of Object.values(x)) y.t?.dispose();
    for (const L of this.lamps.values()) this._unloadLamp(L);
    for (const v of this.views) { v.aux?.t.dispose(); v.vacTrailTexture?.dispose(); }
    this.views.clear(); // a betöltés közben eldobott motor ne értesítse tovább a (már új motorral dolgozó) nézeteket
    for (const rt of Object.values(this._lampAccumulator?.rt || {})) rt.dispose();
    for (const m of Object.values(this._fastMats || {})) m.dispose();
    this.renderer?.dispose();
    if (ENGINES.get(this._key) === this) ENGINES.delete(this._key); // csak a saját bejegyzését (a this.path – a „/”-rel – nem egyezne)
  }
}
applyMixins(HouseEngine, ProjectionMixin, OcclusionMixin, FramingMixin, OrbitMixin, LampsMixin, EngineCoversMixin, EffectsMixin, LoaderMixin);

// a motor nyilvános felülete egy helyről (a házkártya és a keret innen importál)
export { fitBox } from "./camera.js";
export { FLOOR_HEIGHT, CUT_HEIGHT, orbitGroup, isLamp } from "./constants.js";
