// A házkép 3D-s jelenete (house-view/scene.js): a rétegek ezen át érik el a motort. A jelenet a hívást változtatás nélkül adja tovább
// (ugyanaz a nézet, ugyanaz a pont, a szint a házképé), motor / nézet nélkül a lekérdezők biztonságosak; a nyílás helyét (huzat) a
// csukott szárnyból számolja, és a szárnyat visszafordítja.
import { load, SRC } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// a forrás a "three"-t csupasz névvel importálja (a csomagkészítő a tools/node_modules-ból oldja fel) – a teszt ugyanonnan
const THREE_URL = pathToFileURL(path.join(SRC, "../node_modules/three/build/three.module.js")).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, next) { return s === "three" ? { url: ${JSON.stringify(THREE_URL)}, shortCircuit: true } : next(s, c); }`)}`);
const THREE = await import(THREE_URL);
const { Scene } = await load("house-view/scene.js");

// hamis motor: minden hívást a paramétereivel együtt feljegyez
function fakeEngine(extra = {}) {
  const calls = [];
  const rec = (name, ret) => (...a) => { calls.push([name, ...a]); return typeof ret === "function" ? ret(...a) : ret; };
  return {
    calls, loaded: true, moving: false,
    project: rec("project", [12, 34]), occluded: rec("occluded", true), rayFloor: rec("rayFloor", "hit"), backProject: rec("backProject", "back"),
    circuitBox: rec("circuitBox", "box"), heatPanels: rec("heatPanels", ["panel"]), coverOpening: rec("coverOpening", { top: [1, 2, 3], h: 1 }),
    targetBox: rec("targetBox", "tbox"), requestRender: rec("requestRender"), orbitKey: rec("orbitKey", "k"), pixelMatrix: rec("pixelMatrix", [[1]]),
    setVacuumTrail: rec("setVacuumTrail"), ...extra,
  };
}

test("a hívás változtatás nélkül megy tovább: a pillanatnyi nézet, a pont és a házkép szintje", () => {
  const view = { cam: { position: { x: 1 } }, w: 800, h: 500 }, eng = fakeEngine(), p = { x: 1, y: 2, z: 3 };
  let floor = "foldszint";
  const S = new Scene({ engine: () => eng, view: () => view, floor: () => floor });
  assert.deepEqual(S.project(p), [12, 34]);
  assert.equal(S.occluded(p), true);
  assert.equal(S.rayFloor(10, 20, 0.5), "hit");
  assert.equal(S.backProject(10, 20, 1.2), "back");
  floor = "emelet";
  assert.equal(S.targetBox(), "tbox");
  assert.equal(S.circuitBox("light.x"), "box");
  assert.deepEqual(S.heatPanels(), ["panel"]);
  assert.deepEqual(S.coverOpening("cover.x"), { top: [1, 2, 3], h: 1 });
  assert.equal(S.orbitKey("g"), "k");
  S.requestRender();
  assert.deepEqual(S.pixelMatrix(1920, 1200), [[1]]);
  S.setVacuumTrail(null);
  assert.deepEqual(eng.calls, [
    ["project", view, p], ["occluded", view, p], ["rayFloor", view, 10, 20, 0.5], ["backProject", "foldszint", 10, 20, 1.2],
    ["targetBox", "emelet"], ["circuitBox", "light.x"], ["heatPanels"], ["coverOpening", "cover.x"], ["orbitKey", "g"],
    ["requestRender", view], ["pixelMatrix", view, 1920, 1200], ["setVacuumTrail", view, null],
  ]);
  // az eredmény is ugyanaz az objektum (nem másolat)
  assert.equal(S.project(p), S.project(p));
});

test("motorcsere: mindig a pillanatnyi motort és nézetet kérdezi, az azonossága (instance) is követi", () => {
  let eng = fakeEngine(), view = { cam: {}, w: 1, h: 2 };
  const S = new Scene({ engine: () => eng, view: () => view, floor: () => "foldszint" });
  const first = S.instance;
  assert.equal(first, eng);
  eng = fakeEngine({ moving: true });
  assert.notEqual(S.instance, first);
  assert.equal(S.moving, true);
  view = { cam: {}, w: 3, h: 4 };
  S.project({});
  assert.equal(eng.calls[0][1], view);
  assert.equal(S.width, 3);
  assert.equal(S.height, 4);
});

test("motor / nézet nélkül: a lekérdezők biztonságosak, a takarás a nézetet úgy adja tovább, ahogy van, a vetítés hibát dob (mint addig)", () => {
  const none = new Scene({ engine: () => null, view: () => null, floor: () => "foldszint" });
  assert.equal(none.instance, null);
  assert.equal(none.attached, false);
  assert.equal(none.loaded, false);
  assert.equal(none.moving, false);
  assert.equal(none.camera, null);
  assert.equal(none.width, 0);
  assert.equal(none.height, 0);
  assert.equal(none.openingFrame("binary_sensor.x"), null);
  assert.doesNotThrow(() => none.setVacuumTrail(null));
  assert.throws(() => none.project({}), TypeError);
  // a motor van, a nézet nincs: a motor maga dönt (a valódi motor a takarásnál ilyenkor „nem takart”)
  const eng = fakeEngine({ occluded: (v) => !!v });
  const noView = new Scene({ engine: () => eng, view: () => null, floor: () => "foldszint" });
  assert.equal(noView.occluded({}), false);
  // a motor coverOpening nélkül (régebbi motor): null
  const old = new Scene({ engine: () => fakeEngine({ coverOpening: undefined }), view: () => null, floor: () => "foldszint" });
  assert.equal(old.coverOpening("cover.x"), null);
});

// a modell nyíló szárnya: 1 m széles, 2 m magas, 4 cm vastag lap; a ház a világhoz képest 30°-kal elforgatva, a szárny 60°-ra nyitva
function sash(sensor, x = 0) {
  const geo = new THREE.BoxGeometry(1, 2, 0.04), o = new THREE.Mesh(geo);
  const house = new THREE.Group();
  house.rotation.y = Math.PI / 6;
  house.add(o);
  o.position.set(x, 1, 0);
  const q0 = o.quaternion.clone();
  o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 3); // nyitva
  return { sensor, o, q0 };
}

test("a nyílás helye a csukott szárnyból: a lap közepe, a vastagság-tengelye (fal normálisa) a világban, a szélessége; a szárny visszafordul", () => {
  const a = sash("binary_sensor.window"), b = sash("binary_sensor.other", 5);
  const open = a.o.quaternion.clone();
  const S = new Scene({ engine: () => ({ ...fakeEngine(), openings: [a, b] }), view: () => null, floor: () => "foldszint" });
  const f = S.openingFrame("binary_sensor.window");
  assert.equal(f.count, 1);
  assert.ok(Math.abs(f.width - 1) < 1e-9, `szélesség: ${f.width}`);
  // a csukott lap normálisa a ház elforgatásával (30°) fordul: (sin 30°, 0, cos 30°) – előjel nélkül
  const want = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 6);
  assert.ok(Math.abs(Math.abs(f.normal.dot(want)) - 1) < 1e-9, `normális: ${f.normal.toArray()}`);
  assert.equal(f.normal.y, 0);
  // a közép: a csukott lap közepe (a ház forgatásával), magasságban 1 m
  assert.ok(f.center.distanceTo(new THREE.Vector3(0, 1, 0)) < 1e-9, `közép: ${f.center.toArray()}`);
  // a szárny visszakerült a nyitott helyzetébe
  assert.ok(a.o.quaternion.equals(open));
  // több lap egy érzékelőn (kétszárnyú): a darabszám, a közép a két lap dobozának közepe
  const c = sash("binary_sensor.double", -0.5), d = sash("binary_sensor.double", 0.5);
  const two = new Scene({ engine: () => ({ ...fakeEngine(), openings: [c, d] }), view: () => null, floor: () => "foldszint" }).openingFrame("binary_sensor.double");
  assert.equal(two.count, 2);
  assert.equal(S.openingFrame("binary_sensor.none"), null);
});
