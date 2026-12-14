// Betöltés: a modell (haz.glb), a manifest és a fénytérképek, az anyagok és az egyenruhák felépítése.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SUN_LAYER_SLOTS, ROOF_CUT_PLANES, BASE_LAYERS, FLOOR_LEVEL, VIEW_LEVEL, CUT_HEIGHT, PHONE } from "./constants.js";
import { flightRecorderMark } from "../common/flight-recorder.js";
import { reportError } from "../common/error-report.js";

// a GPU-feltöltés előre (initTexture) csak gyorsítás: ha nem sikerül, a következő képkocka tölti fel. A hiba mégis jelezzen (konzol + HA,
// hibánként egyszer), mert a tableten a GPU memóriájának elfogyását jelentheti (4096 px-es fénytérképek)
const warned = new Set();
const uploadFailed = (e) => {
  const k = String(e?.message || e);
  if (!warned.has(k)) { warned.add(k); console.warn("haz-3d: textúra-feltöltés", e); }
  reportError("3d-motor", "textúra-feltöltés", e);
};
import { CutBuilder } from "./cut.js";
import { MAIN_VERTEX_SHADER, MAIN_FRAGMENT_SHADER, INDICATOR_VERTEX_SHADER, INDICATOR_FRAGMENT_SHADER } from "./shaders.js";

export class LoaderMixin {
  _buildUniforms() {
    const BLACK = (this.BLACK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
    BLACK.colorSpace = THREE.SRGBColorSpace; BLACK.needsUpdate = true;
    this.night = { value: 0 }; this.nightInterior = { value: 1 }; this.allCoversOpen = { value: 1 }; this.dayMultiplier = { value: this._dayMultiplierValue ?? 1 }; this.nightMultiplier = { value: this._nightMultiplierValue ?? 1 };
    this.sharedUniforms = { tAux: { value: BLACK }, uFx: { value: 0 }, uSel: { value: 0 }, uFxY: { value: new THREE.Vector2() }, uTime: { value: 0 }, uStill: { value: 1 } /* (animációk): álló riasztás-kiemelés*/, uBot: { value: 0 },
      tVac: { value: BLACK }, uVac: { value: 0 }, uVacBox: { value: new THREE.Vector4() }, uVacY: { value: new THREE.Vector2() } };
    this.TOP_CUT = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
    this.BOT_CUT = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1000); // az üvegeknél a talajszint alatti rész (a többi anyagnál: uBot, a pincelejáró kivétel)
    const U = (this.atlasUniforms = {});
    for (const a of [1, 2, 3]) {
      U[a] = { tAlb: { value: BLACK }, tDay: { value: BLACK }, tNight: { value: BLACK }, sDay: { value: 0 }, sNight: { value: 0 }, uNight: this.night,
        tLamp: { value: BLACK }, uLamp: { value: 0 }, tVD: { value: BLACK }, sVD: { value: 0 }, tVN: { value: BLACK }, sVN: { value: 0 }, sN: { value: new Array(SUN_LAYER_SLOTS).fill(0) },
        tOpen: { value: BLACK }, sOpen: { value: 0 }, uAllOpen: this.allCoversOpen, uNB: this.nightInterior, tNB: { value: BLACK }, sNB: { value: 0 }, tNT: { value: BLACK }, sNT: { value: 0 },
        uDayMul: this.dayMultiplier, uNightMul: this.nightMultiplier, ...this.sharedUniforms };
      for (let i = 0; i < SUN_LAYER_SLOTS; i++) U[a]["tN" + i] = { value: BLACK };
    }
  }
  // fast: discard nélküli változat – nincs vágósík és nincs pincegödör-ág; csak olyan hálóra, amelyet a geometria már levágott
  _createMaterial(a, emis, cover, fast) {
    return new THREE.ShaderMaterial({ vertexShader: MAIN_VERTEX_SHADER, fragmentShader: MAIN_FRAGMENT_SHADER, side: THREE.DoubleSide, clipping: !fast,
      defines: { ...(cover ? { COVER: 1 } : {}), ...(cover && cover.plane !== this.TOP_CUT ? { SHUTTER: 1 } : {}), ...(a === 1 ? { A1: 1 } : {}), ...(fast ? { NOPIT: 1 } : {}) },
      clippingPlanes: fast ? null : cover && cover.plane !== this.TOP_CUT ? [cover.plane] : [this.TOP_CUT],
      uniforms: { ...this.atlasUniforms[a], ...(cover ? { tAlb: { value: cover.map } } : {}), uEmis: emis || { value: new THREE.Vector3() } } });
  }
  // A közös anyagú, álló hálók discard nélküli árnyalása. Hálónként: a talajszint (−0,92 m) alatti rész leválasztva (a pincegödör téglalapjába
  // eső darab külön kis háló a régi anyaggal – a gödör „csak a nyílásán át” szabálya ott képpontonként dönt; a többi rész kimarad, a régi
  // anyag is eldobta), a szintnézet vágási magasságát metsző háló pedig nézetenként előre vágott indexet kap. Az _applyLevel nézetenként
  // választ anyagot és indexet (x.fast). Ami mozog vagy saját anyagú (redőny, lamella, üveg, jelző, lámpatest-kör, nyíló szárny, terep,
  // szuterin, a tető az Emelet nézetben), az a régi úton marad. Hibánál minden a régi (x.fast nélkül).
  _buildFastPath(shared) {
    const sharedMats = new Set(Object.values(shared).filter((m) => m && m.isShaderMaterial));
    this._fastMats = {};
    this.scene.updateMatrixWorld(true);
    const PIT = [100, 101, 100, 101], GROUND = -0.92, extra = [];
    // A földszint alját lezáró vízszintes lap a pincelejárónál nem a fal síkjáig ér, hanem 7–12 cm-rel az ajtó elé lóg, így a gödör nyílásán át vízszintes
    // csíkként látszana az ajtón. Az ajtó szélességében (LIP téglalap) a fal síkján kívüli, talajszint körüli vízszintes lapok kimaradnak; minden más
    // érintetlen.
    const LIP = [100, 100.1, 100, 100.1]; // az ajtó síkja mögött 7 mm-ig (különben egy hajszálvékony vonal maradna az ajtó előtt)
    const dropSlabLip = (B, list) => {
      const a = B.split(list, LIP[0], "x"), b = B.split(a.above, LIP[1], "x"), c = B.split(b.below, LIP[2], "z"), d = B.split(c.above, LIP[3], "z"), keep = [];
      for (let k = 0; k < d.below.length; k += 3) {
        const ys = [B.wy[d.below[k]], B.wy[d.below[k + 1]], B.wy[d.below[k + 2]]], y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (y1 - y0 < 0.004 && y0 > -0.97 && y1 < -0.9) continue; // a zárólap kilógó darabja
        keep.push(d.below[k], d.below[k + 1], d.below[k + 2]);
      }
      return [...a.below, ...b.above, ...c.below, ...d.above, ...keep];
    };
    for (const o of this.nodes) {
      const x = o.userData;
      // a nyíló szárny akkor jöhet, ha a tengelye függőleges (a forgás a magasságot nem változtatja) – így a fallal közös anyagon marad (rajzolási sorrend)
      const tilt = x.nyilo && Math.abs(new THREE.Vector3(...(x.nyilo_tengely_nyitas || [0, 1, 0])).normalize().y) < 0.999;
      if (!sharedMats.has(o.material) || tilt || x.idxNoGround || x.floor === "Szuterin" || x.floor === "Kint" || !CutBuilder.usable(o.geometry)) continue;
      const B = new CutBuilder(o.geometry, o.matrixWorld), idxBase = o.geometry.index;
      let main = Array.from(idxBase.array), cutMain = false;
      if (B.maxY <= GROUND) continue;
      if (o.name === "szint_foldszint") { main = dropSlabLip(B, main); cutMain = true; }
      if (B.minY < GROUND) {
        const s = B.split(main, GROUND), pit = B.inRect(s.below, ...PIT, o.matrixWorld);
        main = s.above; cutMain = true;
        if (pit.length) extra.push({ o, B, pit });
      }
      const l = FLOOR_LEVEL[x.floor], idxCut = {}, none = {};
      for (const [f, C] of Object.entries(CUT_HEIGHT)) {
        if (l !== undefined && l > (VIEW_LEVEL[f] ?? 3)) continue; // ebben a nézetben nem látszik
        if (B.maxY <= C) continue;
        if (B.minY >= C) { none[f] = true; continue; }
        idxCut[f] = B.attr(B.split(main, C).below);
      }
      // a tető kivágása az Emelet nézetben is geometriával történik (ROOF_CUT_PLANES + discard mellett a 119 ezer háromszög mind a lassú úton
      // menne). A kivágott rész: y > 3,15 és −2,82 < x < 4,52 (a három sík metszete, mint a matCut clipIntersection-je)
      let roofGeo = false;
      if (x.matCut) {
        const [px0, px1, py] = [-ROOF_CUT_PLANES[0].constant, -ROOF_CUT_PLANES[1].constant, ROOF_CUT_PLANES[2].constant]; // −2,82 → x > −2,82; −4,52 → x < 4,52; y > 3,15
        const sy = B.split(main, py), sx0 = B.split(sy.above, -px0, "x"), sx1 = B.split(sx0.above, px1, "x");
        idxCut.emelet = B.attr([...sy.below, ...sx0.below, ...sx1.above]); delete none.emelet; roofGeo = true;
      }
      B.finish();
      x.idxBase = idxBase; // a takarási rács és a burok ezt olvassa (occlusion.js, framing.js – maguk szűrnek magasság szerint)
      x.fast = { mat: (this._fastMats[x.atlas] ||= this._createMaterial(x.atlas, null, null, true)), slow: o.material, idxMain: cutMain ? B.attr(main) : idxBase, idxCut, none, roofGeo };
    }
    for (const { o, B, pit } of extra) {
      const g = new THREE.BufferGeometry();
      for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]);
      g.setIndex(B.attr(pit));
      const m = new THREE.Mesh(g, o.material);
      m.name = `${o.name}_godor`; m.userData = { floor: o.userData.floor, atlas: o.userData.atlas, pitPart: true };
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
      o.parent.add(m); this.nodes.push(m);
    }
  }
  // A kép ImageBitmapként jön, a böngésző kicsinyítésével (src > px esetén; srcPx a manifestből). Az érkezéskor azonnal feltöltjük (nem az
  // első képkockában mind egyszerre), és a feltöltés után a bitmap felszabadul, így nem marad textúránként egy 2D-vászon a memóriában (az kb.
  // 360 MB lenne). Az előre kicsinyített változat (sizes.json, tools/lightmap_sizes.mjs) ugyanaz a kép, de a böngészőnek nem kell
  // kicsinyítenie: párhuzamos betöltésnél ezt a fő szálon teszi, a falitableten képenként ~0,65 mp megállással. Ha a változat nem jön le, az
  // eredeti töltődik.
  async _loadTexture(file, px, mips = true, srcPx = 0) {
    const alt = this._sizes?.[file]?.[px];
    let res = alt ? await fetch(this._assetUrl(alt)).catch(() => null) : null;
    if (res?.ok) srcPx = px;
    else res = await fetch(this._assetUrl(file));
    if (!res.ok) throw Object.assign(new Error(`${file}: HTTP ${res.status}`), { status: res.status });
    const blob = await res.blob(), o = /** @type {ImageBitmapOptions} */ ({ premultiplyAlpha: "none", colorSpaceConversion: "none" });
    let bmp = srcPx > px ? await createImageBitmap(blob, { ...o, resizeWidth: px, resizeHeight: px, resizeQuality: "high" }) : await createImageBitmap(blob, o);
    if (bmp.width > px) { const big = bmp; bmp = await createImageBitmap(big, { ...o, resizeWidth: px, resizeHeight: px, resizeQuality: "high" }); big.close(); }
    const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = mips;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    t.onUpdate = () => { t.onUpdate = null; bmp.close(); };
    try { this.renderer.initTexture(t); } catch (e) { uploadFailed(e); }
    return t;
  }
  // Átmeneti hálózati hiba (wifi-akadás, HA-újraindulás) esetén a letöltés néhányszor újra próbálkozik, növekvő várakozással (a nem létező
  // fájlt – HTTP 404 – nem). Különben egyetlen megszakadt kérés (a haz.glb vagy egy fénytérkép a ~60-ból) után a ház, ill. a lámpa fénye az
  // oldal újratöltéséig nem jönne vissza
  async _retry(fn, tries = 3, waitMs = 2000) {
    for (let i = 1; ; i++) {
      try { return await fn(); } catch (e) {
        if (i >= tries || this.disposed || (e?.status ?? e?.response?.status) === 404) throw e;
        console.warn(`haz-3d: letöltési hiba, újra ${((waitMs * i) / 1000).toFixed(1)} mp múlva`, e?.message || e);
        await new Promise((r) => setTimeout(r, waitMs * i));
      }
    }
  }
  // betöltési állapot a kártyáknak (0…1): a modell (haz.glb) bájtjai, majd a fénytérképek darabszáma – a kártya betöltésjelzője
  _progress(p) {
    this.progress = Math.max(this.progress || 0, Math.min(1, p));
    // a nézet betöltésjelzőjének hibája ne állítsa meg a betöltést; a konzolra egyszer kerül (mint a többi visszahívásnál,
    // lent)
    for (const v of this.views) { try { v.card.on3dProgress?.(this.progress); } catch (e) { if (!warned.has("progress")) { warned.add("progress"); console.warn("haz-3d: betöltésjelző", e); } } }
  }
  async _loadModel() {
    this._progress(0.02);
    // újrapróbálással, és HTTP-hibánál érthető hibaüzenettel (nem „Unexpected end of JSON input” a hiányzó modellmappánál)
    const man = await this._retry(async () => {
      const res = await fetch(this._assetUrl("manifest.json"));
      if (!res.ok) throw Object.assign(new Error(`manifest.json: HTTP ${res.status}`), { status: res.status });
      return res.json();
    });
    this.coverCurve = man.kalibracio?.nyitottsagi_gorbe || {}; // a nap_<redőny> súlya a nyitottság (o) helyett g(o)
    // az előre kicsinyített fénytérképek jegyzéke (a modellel párhuzamosan jön); ha nincs (régebbi csomag) vagy nem jön le, minden a böngésző
    // kicsinyítésével töltődik
    const sizes = fetch(this._assetUrl("sizes.json")).then((r) => (r.ok ? r.json() : null)).then((j) => j?.files || {}, () => ({}));
    this._progress(0.05);
    // a haladás a modell valódi méretéhez (manifest): tömörített átvitelnél (haz.glb.br / .gz) az e.total a tömörített méret, az e.loaded a
    // kibontott bájtok – azzal osztva a jelző félúton megtelne
    const glbBytes = man.glb?.bajt || 0;
    const gltf = await this._retry(() => new GLTFLoader().loadAsync(this._assetUrl("haz.glb"), (e) => this._progress(0.05 + 0.65 * Math.min(1, e.loaded / (glbBytes || e.total || 17.4e6)))));
    if (this.disposed) throw new Error("a motor betöltés közben felszabadult"); // az eldobott motorba már nem épít
    this._progress(0.7);
    const U = this.atlasUniforms, shared = {}, maxAniso = this.renderer.capabilities.getMaxAnisotropy(), oldMats = new Set(), keep = new Set();
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const x = o.userData, old = o.material;
      oldMats.add(old);
      o.geometry.deleteAttribute("normal"); if (!x.cover && !x.lamella) o.geometry.deleteAttribute("uv1");
      if (x.glass) { o.material = shared.glass || (shared.glass = this.glassMaterial = new THREE.MeshBasicMaterial({ color: 0xb9d3e0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: [this.TOP_CUT, this.BOT_CUT] })); o.renderOrder = 2; }
      // a radiátor jelzőlapja (jelzo: radiator / led) nem rajzolódik: a fűtést a hőfodor-réteg mutatja (house-view/radiator-heat.js) – a
      // felhasználónak a radiátor elé tett telt narancs lap „nagyon csúnya” volt; a lap csak a helyét adja (engine.heatPanels)
      else if (x.jelzo && x.jelzo !== "klima") { o.visible = false; this.heatNodes.push(o); }
      else if (x.jelzo) {
        const e = old.userData || {};
        const m = new THREE.ShaderMaterial({ vertexShader: INDICATOR_VERTEX_SHADER, fragmentShader: INDICATOR_FRAGMENT_SHADER, transparent: true, depthWrite: false, side: THREE.DoubleSide, clipping: true, clippingPlanes: [this.TOP_CUT],
          uniforms: { uColor: { value: new THREE.Color(...(e.szin || e.szin_futes || [1, 0.4, 0.1])) }, uAlpha: { value: new THREE.Vector2(...(e.alfa_alul_felul || [1, 1])) }, uStr: { value: 0 } } });
        o.material = m; o.renderOrder = 3;
        let J = this.indicators.get(x.circuit);
        if (!J) this.indicators.set(x.circuit, (J = { c: x.circuit, kind: "klima", state: 0, nodes: [], mats: [] }));
        J.nodes.push(o); J.mats.push({ m, e });
      } else if (x.lamella) { old.map.anisotropy = Math.min(8, maxAniso); keep.add(old.map); o.material = this._createMaterial(x.atlas, null, { map: old.map, plane: this.TOP_CUT }); }
      else if (x.cover) {
        const r = man.redonyok.lista.find((q) => q.entitas === x.cover), y0 = r.origo_glb_xyz[1];
        old.map.anisotropy = Math.min(8, maxAniso); keep.add(old.map);
        o.material = this._createMaterial(x.atlas, null, { map: old.map, plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), y0) });
        x.y0 = y0; x.h = r.pancel_magassag_m; this.covers.push(o);
        this.coverOpenings.set(x.cover, { top: r.origo_glb_xyz, h: r.nyilas_magassag_m ?? r.pancel_magassag_m });
      } else {
        const a = x.atlas;
        if (old.name === `atlasz_${a}` && U[a].tAlb.value === this.BLACK) { const t = old.map; t.anisotropy = Math.min(4, maxAniso); U[a].tAlb.value = t; keep.add(t); }
        if (x.circuit) { const u = { value: new THREE.Vector3() }; this._lampEntry(x.circuit); this.fixtures.push({ c: x.circuit, color: old.userData.emissive_color || [1, 0.9, 0.8], u }); o.material = this._createMaterial(a, u); }
        else o.material = shared[a] || (shared[a] = this._createMaterial(a));
      }
      if (x.floor === "Kint" && !x.glass && o.geometry.index) this._buildGroundIndex(o);
      // a tetőhöz tartozó fénycsomópont (karácsonyi fényfüzér) nem kap vágott anyagot: a vágott anyagban nincs fény (láthatósága: engine.js _applyLevel)
      if (x.floor === "Tető" && !x.glass && !x.circuit) { const cut = this._createMaterial(x.atlas); cut.clippingPlanes = ROOF_CUT_PLANES; cut.clipIntersection = true; x.matFull = o.material; x.matCut = cut; }
      this.nodes.push(o);
      // nyíló szárny / ajtólap (és az üvege): a nyitásérzékelő szerint a zsanér tengelye körül befelé nyílik
      if (x.nyilo) this.openings.push({ o, q0: o.quaternion.clone(), axis: new THREE.Vector3(...(x.nyilo_tengely_nyitas || [0, 1, 0])).normalize(),
        deg: +x.nyilo_javasolt_fok || (x.nyilo_tipus === "ajto" ? 75 : 55), sensor: x.nyilo_erzekelo || "", f: 0, target: 0 });
    });
    this.scene.add(gltf.scene);
    try { this._buildFastPath(shared); } catch (e) { console.warn("haz-3d: gyors út", e); }
    // a glTF saját anyagai (helyettük a saját árnyalóink futnak) és a nem használt textúráik (pl. érdesség) felszabadulnak; a megtartott képek
    // (alapszín, lamella, redőny) a feltöltés után bezárulnak (ImageBitmap) – a memóriában nem marad másolat
    const TEX_KEYS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap", "alphaMap", "lightMap", "bumpMap"];
    for (const m of oldMats) { for (const k of TEX_KEYS) { const t = m?.[k]; if (t && !keep.has(t)) t.dispose(); } m?.dispose?.(); }
    for (const t of keep) { t.onUpdate = () => { t.onUpdate = null; t.image?.close?.(); }; try { this.renderer.initTexture(t); } catch (e) { uploadFailed(e); } }
    this._sizes = await sizes;
    const F = man.fenyterkepek, jobs = [], LB = PHONE ? 1024 : 2048, LC = 1024; // telefonon kisebb (constants.js PHONE)
    for (const a of [1, 2, 3]) {
      for (const [k, tk, sk] of [["day_zart", "tDay", "sDay"], ["night", "tNight", "sNight"], ["day", "tOpen", "sOpen"], ["night_belso", "tNB", "sNB"], ["night_teto", "tNT", "sNT"]]) {
        const f = F[k]?.atlaszok?.[a]; if (f) jobs.push(() => this._loadTexture(f.fajl, LB, true, f.px).then((t) => { U[a][tk].value = t; U[a][sk].value = f.skala; }));
      }
      for (const v of ["foldszint", "emelet"]) for (const [kind, key] of [["day", "D"], ["night", "N"]]) {
        const f = F[`${kind}_nezet_${v}`]?.atlaszok?.[a]; if (f) jobs.push(() => this._loadTexture(f.fajl, LB, true, f.px).then((t) => { ((this.viewLayers[v] ||= {})[a] ||= {})[key] = { t, s: f.skala }; }));
      }
      let slot = 0;
      for (const r of man.redonyok.lista) {
        const f = F[r.nap_terkep]?.atlaszok?.[a]; if (!f) continue;
        if (slot >= SUN_LAYER_SLOTS) { if (!this._slotWarned) { this._slotWarned = true; console.warn(`haz-3d: több nap-réteg, mint ahány hely van (${SUN_LAYER_SLOTS}) – a többi kimarad`); } continue; }
        const sl = slot++;
        (this.sunLayerSlots[r.entitas] ||= []).push({ a, slot: sl, scale: f.skala }); jobs.push(() => this._loadTexture(f.fajl, LC, true, f.px).then((t) => { U[a]["tN" + sl].value = t; }));
      }
    }
    for (const [k, v] of Object.entries(F)) { if (BASE_LAYERS.has(k) || k.startsWith("nap_")) continue; const L = this._lampEntry(k); for (const [a, f] of Object.entries(v.atlaszok || {})) L.atlasMaps[a] = { fajl: f.fajl, skala: f.skala, px: f.px }; }
    // a fénytérképek egymástól függetlenül töltődnek (Promise.allSettled, fájlonként újrapróbálással) – egyetlen hibás kép ne buktassa el az egész
    // modellt; a végleg hiányzó fekete marad, és a háttérben később újra próbálkozik (_retryMaps) legfeljebb 4 kép egyszerre (mind a ~31 egyszerre
    // memóriacsúcsot okozna a tableten); az eredmény a Promise.allSettled alakja
    let done = 0, next = 0;
    const res0 = new Array(jobs.length);
    const worker = async () => {
      while (next < jobs.length) {
        const i = next++;
        res0[i] = await this._retry(jobs[i]).then((value) => ({ status: "fulfilled", value }), (reason) => ({ status: "rejected", reason }));
        this._progress(0.7 + (0.29 * ++done) / jobs.length);
      }
    };
    // telefonon egyesével: kisebb a memória csúcsa (egyszerre egy kép van kicsomagolva)
    const pending = Promise.all(Array.from({ length: Math.min(PHONE ? 1 : 4, jobs.length) }, worker)).then(() => res0);
    // a nézetek burka a fénytérképek töltődése közben készül (framing.js _hullsEarly), nem a betöltés végén, amikor a fő szálat foglalná
    try { this._hullsEarly(); } catch (e) { console.warn("haz-3d: burok", e); }
    const res = await pending;
    if (this.disposed) throw new Error("a motor betöltés közben felszabadult");
    const failed = jobs.filter((j, i) => res[i].status === "rejected");
    flightRecorderMark("3D fénytérképek", `${jobs.length - failed.length}/${jobs.length}, ${Math.round(performance.now() / 1000)} mp`); // fekete doboz
    if (failed.length) { console.warn(`haz-3d: ${failed.length} fénytérkép nem töltődött be (fekete marad, később újra)`, res.find((r) => r.status === "rejected").reason); this._retryMaps(failed, 1); }
    this.loaded = true;
    if (this._nightValue != null) this.night.value = this._nightValue;
    this._updateGlass(); this._applyCovers();
    for (const w of this.openings) { w.target = w.f = w.sensor && this._isOpen?.(w.sensor) ? 1 : 0; this._applyOpening(w); } // betöltéskor azonnal a helyén
    for (const J of this.indicators.values()) this._applyIndicator(J);
    for (const L of this.lamps.values()) if (L.target > 0 && Object.keys(L.atlasMaps).length) this._loadLamp(L).then(() => this._requestFrame()).catch((e) => console.warn("haz-3d: lámpakör", L.c, e)); // .catch – ne maradjon kezeletlen elutasítás
    this._lampsDirty = true; this._dirty = true; this._requestFrame();
    this._progress(1);
    // A betöltés előtt küldött lámpák és jelzők elvesznek (a körök a betöltés közben jönnek létre): a nézetek újraküldik az állapotot
    // (house-3d-view _on3dLoaded) – különben a ház „minden lekapcsolva” képpel jelenne meg a következő frissítésig (akár ~20 mp)
    for (const v of [...this.views]) { try { v.card.on3dLoaded?.(); } catch (e) { console.warn("haz-3d: betöltés utáni frissítés", e); } }
  }
  // a betöltéskor végleg elmaradt fénytérképek a háttérben újra próbálkoznak (30 mp, 1, 1,5 … perc múlva, legfeljebb 5-ször); ami megjön, a
  // következő rajzon már látszik
  _retryMaps(jobs, n) {
    setTimeout(async () => {
      if (this.disposed) return;
      const res = await Promise.allSettled(jobs.map((j) => j()));
      if (this.disposed) return;
      const still = jobs.filter((j, i) => res[i].status === "rejected");
      if (still.length < jobs.length) { this._dirty = true; this._requestFrame(); }
      if (still.length && n < 5) this._retryMaps(still, n + 1);
    }, 30000 * n);
  }
}
