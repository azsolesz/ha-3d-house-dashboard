// A házkép 3D-s jelenete a rétegeknek (huzat, klíma légárama, hőfodor, TV, szobakamera, porszívó, jelölők): a motor és a házkép nézete
// egybekötve, szűk felületen. A rétegek ezen át vetítenek és kérdezik a takarást – a motort, a nézetet és a szintet nem kell kézben
// tartaniuk, és a motor belső tagjait nem érik el. A motor életciklusa (attach / detach, forgatás, nagyítás: stage.js) és az állapot
// átadása a motornak (engine-sync.js) nem ide tartozik – az a házkép magjáé.
//
// Beállítás: nincs. A house-view.js hozza létre egyszer: new Scene({ engine: () => this._engine, view: () => this._view3d, floor: () => this._floor });
// mindig a pillanatnyi motort / nézetet / szintet kérdezi, így motorcsere (újratöltés) után sem kell újra létrehozni.
//
// A metódusok változtatás nélkül adják tovább a hívást (ugyanazok a paraméterek – a nézet is úgy, ahogy van – és ugyanaz az eredmény,
// mint a motor közvetlen hívásánál; motor nélkül ugyanúgy hibát dobnak, mint addig);
// a lekérdező getterek (attached, loaded, moving, camera, width, height) motor / nézet nélkül is biztonságosak.

import * as THREE from "three";

// A three.js-hez nincs típusleírás telepítve (tools/typecheck/three-stub.d.ts): a jelenet a 3D-s pontból, dobozból, kamerából csak annyit
// ír le, amennyit a rétegek és a nyílásszámítás használ.
/**
 * 3D-s pont / irány (THREE.Vector3).
 * @typedef {{ x: number, y: number, z: number, clone: () => Vec3, addScaledVector: (v: Vec3, s: number) => Vec3, sub: (v: Vec3) => Vec3,
 *   add: (v: Vec3) => Vec3, setY: (y: number) => Vec3, normalize: () => Vec3, negate: () => Vec3, applyQuaternion: (q: Quat) => Vec3,
 *   dot: (v: Vec3) => number, length: () => number }} Vec3
 */
/** @typedef {{ copy: (q: Quat) => Quat }} Quat  forgatás (THREE.Quaternion) */
/** @typedef {{ min: Vec3, max: Vec3, getCenter: (t: Vec3) => Vec3, getSize: (t: Vec3) => Vec3 }} Box3  befoglaló doboz (THREE.Box3) */
/** @typedef {{ position: Vec3, quaternion: Quat }} Camera  a nézet kamerája */
/**
 * A házkép nézete a motorban (engine.attach adja): a kamera és a vászon mérete.
 * @typedef {{ cam?: Camera, w?: number, h?: number }} SceneView
 */
/** @typedef {SceneView|null|undefined} ViewArg  a motor maga kezeli, ha nincs nézet (pl. a takarás ilyenkor „nem takart”) */
/**
 * Nyíló szárny / ajtólap a modellben (engine.openings): az érzékelője, a 3D-s csomópontja és a csukott helyzetének forgatása.
 * @typedef {{ sensor?: string, q0: Quat, o: { quaternion: Quat, matrixWorld: object, geometry: { boundingBox: Box3|null, computeBoundingBox: () => void },
 *   updateWorldMatrix: (parents: boolean, children: boolean) => void, getWorldScale: (t: Vec3) => Vec3, getWorldQuaternion: (t: Quat) => Quat } }} SceneOpening
 */
/**
 * A nyílás helye a világban (openingFrame): a csukott szárny(ak) dobozának közepe, a lap vastagság-tengelye (a fal normálisa, az előjele még
 * nem a szoba felé), a lap szélessége és a nyíló lapok száma.
 * @typedef {{ center: Vec3, normal: Vec3, width: number, count: number }} OpeningFrame
 */
/**
 * Radiátor jelzőlapja (engine.heatPanels): a kör, a szint, a felső él közepe, a sík iránya és a szélesség.
 * @typedef {{ c: string, floor: string, top: Vec3, along: [number, number], w: number }} HeatPanel
 */
/**
 * Redőny ablaknyílása (engine.coverOpening): a nyílás teteje (ház-JSON, m) és magassága.
 * @typedef {{ top: [number, number, number], h: number }} CoverOpening
 */
/**
 * A porszívó takarított sávja (vacuum.js): a vászon ház-JSON x/z-ben, a magassága és a kulcsa (változáskor rajzol újra).
 * @typedef {{ canvas: HTMLCanvasElement, box: number[], y: number[], key: string, a?: number }} VacuumTrail
 */
/**
 * A motor tagjai, amelyeket a jelenet használ – ennél többet a rétegek nem látnak belőle.
 * @typedef {object} SceneEngine
 * @property {boolean} [loaded]
 * @property {boolean} [moving]
 * @property {SceneOpening[]} [openings]
 * @property {(v: ViewArg, p: Vec3) => [number, number]|null} project
 * @property {(v: ViewArg, p: Vec3) => boolean} occluded
 * @property {(v: ViewArg, x: number, y: number, planeY: number) => Vec3|null} rayFloor
 * @property {(floor: string, x: number, y: number, planeY: number) => Vec3|null} backProject
 * @property {(c: string) => Box3|null} circuitBox
 * @property {() => HeatPanel[]} heatPanels
 * @property {(e: string) => CoverOpening|null} [coverOpening]
 * @property {(floor: string) => Box3|null} targetBox
 * @property {(v: ViewArg) => void} requestRender
 * @property {(g: string) => string} orbitKey
 * @property {(v: ViewArg, W: number, H: number) => number[][]|null} pixelMatrix
 * @property {(v: ViewArg, t: VacuumTrail|null) => void} setVacuumTrail
 */
/**
 * @typedef {object} SceneHost
 * @property {() => SceneEngine|null|undefined} engine  a pillanatnyi motor (betöltés előtt / leválás után nincs)
 * @property {() => SceneView|null|undefined} view  a házkép nézete a motorban
 * @property {() => string} floor  a nézet szintje
 */

export class Scene {
  /** @param {SceneHost} host */
  constructor(host) { this._host = host; }

  // a pillanatnyi motor – csak az azonosság a dolga (új motornál a belőle épült listák újraépülnek), a tagjait a rétegek nem hívják
  get instance() { return this._host.engine() || null; }
  // a házkép nézete fel van-e kötve a motorra (leválás / betöltés előtt nincs)
  get attached() { return !!this._host.view(); }
  get loaded() { return !!this._host.engine()?.loaded; }
  // forgatás / visszarugózás közben igaz (a takarás ilyenkor ritkábban számol)
  get moving() { return !!this._host.engine()?.moving; }
  // a nézet kamerája (a helye / iránya a rétegek tájolásához); betöltés előtt nincs
  get camera() { return this._host.view()?.cam || null; }
  get width() { return this._host.view()?.w || 0; }
  get height() { return this._host.view()?.h || 0; }

  /** 3D pont → a nézet %-os helye; null, ha a kamera mögött van
   * @param {Vec3} p */
  project(p) { return this._eng().project(this._host.view(), p); }
  /** a pontot a modell (fal, bútor) takarja-e a nézetből
   * @param {Vec3} p */
  occluded(p) { return this._eng().occluded(this._host.view(), p); }
  /** a nézet %-os pontja → a vízszintes síkon (y = planeY) lévő 3D pont a nézet kamerájával; null, ha nincs metszés / kamera
   * @param {number} x @param {number} y @param {number} planeY */
  rayFloor(x, y, planeY) { return this._eng().rayFloor(this._host.view(), x, y, planeY); }
  /** a 2D-s kép %-os pontja → a vízszintes síkon lévő 3D pont, a szint alapkamerájával (a 2D-s rétegek helye)
   * @param {number} x @param {number} y @param {number} planeY */
  backProject(x, y, planeY) { return this._eng().backProject(this._host.floor(), x, y, planeY); }
  /** a kör (lámpa, jelző) befoglaló doboza; null, ha nincs ilyen (vagy még nem töltődött be)
   * @param {string} c */
  circuitBox(c) { return this._eng().circuitBox(c); }
  heatPanels() { return this._eng().heatPanels(); }
  /** a redőny ablaknyílása; null, ha a modellben nincs ilyen redőny (vagy a motor még nem tudja)
   * @param {string} e */
  coverOpening(e) { return this._eng().coverOpening?.(e) ?? null; }
  // a szint házának befoglaló doboza a modellből (a keret méretezéséhez); betöltés előtt null
  targetBox() { return this._eng().targetBox(this._host.floor()); }
  /** a forgatási csoport állapotának kulcsa (szög, nagyítás) – változáskor kell újra vetíteni
   * @param {string} group */
  orbitKey(group) { return this._eng().orbitKey(group); }
  // új képkocka kérése a nézetnek
  requestRender() { this._eng().requestRender(this._host.view()); }
  /** a nézet vetítése képpontra (W × H) homogén 3×4-es mátrixként; null, ha nincs kamera
   * @param {number} W @param {number} H */
  pixelMatrix(W, H) { return this._eng().pixelMatrix(this._host.view(), W, H); }
  /** a porszívó nyoma a 3D-ben (null: törlés); motor nélkül nem tesz semmit
   * @param {VacuumTrail|null} t */
  setVacuumTrail(t) { this._host.engine()?.setVacuumTrail(this._host.view(), t); }

  /** a nyílás (az érzékelőjéhez tartozó szárnyak / ajtólapok) helye a világban, a csukott helyzetükből; null, ha a modellben nincs ilyen.
   * A lap vastagság-tengelye a saját, helyi befoglaló dobozának legvékonyabb vízszintes tengelye a világban – a ház a világ tengelyeihez
   * képest el van forgatva, ezért a világbeli doboz nem jó. A számítás idejére a lap a csukott helyzetébe fordul, utána vissza.
   * @param {string} sensor @returns {OpeningFrame|null} */
  openingFrame(sensor) {
    const ws = (this._host.engine()?.openings || []).filter((w) => w.sensor === sensor);
    if (!ws.length) return null;
    const B = new THREE.Box3(), tmp = new THREE.Box3(), q = new THREE.Quaternion(), wq = new THREE.Quaternion();
    /** @type {Vec3|null} */
    let n = null;
    let width = 0;
    for (const w of ws) {
      q.copy(w.o.quaternion); w.o.quaternion.copy(w.q0); w.o.updateWorldMatrix(true, false);
      const g = w.o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const bb = /** @type {Box3} */ (g.boundingBox); // a computeBoundingBox() után megvan
      B.union(tmp.copy(bb).applyMatrix4(w.o.matrixWorld));
      if (!n) {
        const sz = bb.getSize(new THREE.Vector3()), sc = w.o.getWorldScale(new THREE.Vector3());
        const dims = /** @type {[string, number][]} */ ([["x", sz.x * Math.abs(sc.x)], ["y", sz.y * Math.abs(sc.y)], ["z", sz.z * Math.abs(sc.z)]]);
        w.o.getWorldQuaternion(wq);
        // a vízszintes tengelyek közül (a világban vízszintesre forduló helyi tengelyek) a legvékonyabb a fal normálisa, a másik a lap szélessége
        const hor = dims.map(([k, len]) => ({ k, len, v: /** @type {Vec3} */ (new THREE.Vector3(k === "x" ? 1 : 0, k === "y" ? 1 : 0, k === "z" ? 1 : 0).applyQuaternion(wq)) }))
          .filter((x) => Math.abs(x.v.y) < 0.7).sort((p, r) => p.len - r.len);
        if (hor.length) { n = hor[0].v.setY(0).normalize(); width = hor[hor.length - 1].len; }
      }
      w.o.quaternion.copy(q); w.o.updateWorldMatrix(true, false);
    }
    /** @type {Vec3} */
    const c = B.getCenter(new THREE.Vector3());
    if (!n) { const sz = B.getSize(new THREE.Vector3()); n = sz.x >= sz.z ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0); width = Math.max(sz.x, sz.z); }
    return { center: c, normal: /** @type {Vec3} */ (n), width, count: ws.length };
  }

  /** @returns {SceneEngine} */
  _eng() {
    const e = this._host.engine();
    if (!e) throw new TypeError("house scene: no engine");
    return e;
  }
}
