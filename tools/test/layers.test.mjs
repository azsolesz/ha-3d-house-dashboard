// Egységteszt: tools/layers.mjs határszabályai. A valódi forrásfa másolatán fut (ideiglenes mappa, a végén törlődik): a mostani fa szabályos; új
// HA-függés (elem-regisztráció, browser_mod-adat) hiba; a common/ha/ belső fájlja csak a kapun át érhető el; a betöltő elem-regisztrációja
// szándékos kivétel; a motor belső fájlja tiltott.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), LAYERS = path.join(here, "../layers.mjs"), SRC = path.join(here, "../../src");
const run = (src, ...args) => spawnSync(process.execPath, [LAYERS, "--strict", ...args], { encoding: "utf8", env: { ...process.env, HOUSE_SRC: src } });
const copy = (t) => { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "house-layers-")); t.after(() => fs.rmSync(tmp, { recursive: true, force: true })); fs.cpSync(SRC, tmp, { recursive: true }); return tmp; };

test("a mostani forrásfa szabályos", (t) => { const r = run(copy(t)); assert.equal(r.status, 0, r.stdout); });

test("új elem-regisztráció a ha-compat-on kívül: hiba", (t) => {
  const src = copy(t);
  fs.writeFileSync(path.join(src, "cards/zz-test.js"), 'customElements.define("zz-test", class extends HTMLElement {});\n');
  const r = run(src);
  assert.equal(r.status, 1); assert.match(r.stdout, /cards\/zz-test\.js → elem-regisztráció: 1 hely/);
});

test("visszatérő browser_mod-adat és elem-regisztráció (3b óta nincs ismert eltérés): hiba", (t) => {
  const src = copy(t), f = path.join(src, "sky/sky.js");
  fs.appendFileSync(f, 'if (!customElements.get("zz-x")) customElements.define("zz-x", class extends HTMLElement {});\nconst zz = window.browser_mod;\n');
  const r = run(src);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /sky\/sky\.js → elem-regisztráció: 1 hely/);
  assert.match(r.stdout, /sky\/sky\.js → browser_mod-adat: 1 hely/);
});

test("a common/ha/ belső fájlja csak a ha-compat kapun át importálható; a betöltő regisztrációja kivétel", (t) => {
  const src = copy(t);
  fs.writeFileSync(path.join(src, "cards/zz-test.js"), 'import { callWS } from "../common/ha/calls.js";\nexport const x = callWS;\n');
  const r = run(src);
  assert.equal(r.status, 1); assert.match(r.stdout, /cards\/zz-test\.js → common\/ha\/calls\.js: a common\/ha\/ belső fájlja/);
  assert.doesNotMatch(r.stdout, /entries\/loader\.js/);
});

test("a házkép a motor belső fájlját nem importálhatja", (t) => {
  const src = copy(t);
  fs.writeFileSync(path.join(src, "house-view/zz-test.js"), 'import "../engine/loader.js";\n');
  const r = run(src);
  assert.equal(r.status, 1); assert.match(r.stdout, /house-view\/zz-test\.js → engine\/loader\.js: „engine” belső fájlja/);
});

test("a házkép rétege a motort / nézetet csak a jelenet felületén át érheti el (3e); a mag és a jelenet igen", (t) => {
  const src = copy(t);
  fs.appendFileSync(path.join(src, "house-view/tv.js"), "export const zz = (h) => h._host.engine().project(h._host.view(), null);\n");
  fs.appendFileSync(path.join(src, "house-view/markers.js"), "export const zz2 = (h) => h.this_engine; function zz3() { return this._view3d; }\n");
  fs.appendFileSync(path.join(src, "house-view/stage.js"), "export const zz4 = function () { return this._engine; };\n");
  const r = run(src);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /house-view\/tv\.js: 2× közvetlen motor \/ nézet/);
  assert.match(r.stdout, /house-view\/markers\.js: 1× közvetlen motor \/ nézet/);
  assert.doesNotMatch(r.stdout, /house-view\/stage\.js: \d+× közvetlen/);
});

test("a leltár (--map) kiírja a három részt", (t) => {
  const r = run(copy(t), "--map");
  assert.equal(r.status, 0); for (const h of ["== HA-függés", "== globális DOM", "== a házkép motorhívásai"]) assert.ok(r.stdout.includes(h), h);
});
