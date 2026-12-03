// Karakterizációs teszt: common/cover-motion.js tiszta segédfüggvényei (a DOM / rAF rész kimarad).
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const C = await load("common/cover-motion.js");
const approx = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

describe("coverOpenGeom (az ablak hány %-a szabad)", () => {
  it("a párkányig (19 % és alatta) 0", () => { for (const p of [-5, 0, 10, 19]) assert.equal(C.coverOpenGeom(p), 0); });
  it("100 % és fölötte 100", () => { assert.equal(C.coverOpenGeom(100), 100); assert.equal(C.coverOpenGeom(120), 100); });
  it("köztes értékek (rögzített görbe)", () => {
    approx(C.coverOpenGeom(20), 0.8992130281945947);
    approx(C.coverOpenGeom(50), 31.774104273122575);
    approx(C.coverOpenGeom(75), 63.26709219093669);
    approx(C.coverOpenGeom(90), 84.67804648942477);
  });
});

describe("coverGlassOpen (az üveg hány %-a szabad)", () => {
  it("28,6 % alatt 0 (az üveg teljesen takarva)", () => { for (const p of [0, 19, 28.6]) assert.equal(C.coverGlassOpen(p), 0); });
  it("köztes és szélső értékek", () => {
    approx(C.coverGlassOpen(30), 1.2225409836065637);
    approx(C.coverGlassOpen(50), 24.825819672131146);
    approx(C.coverGlassOpen(75), 59.526127049180324);
    assert.equal(C.coverGlassOpen(100), 100);
    assert.equal(C.coverGlassOpen(150), 100);
  });
});

describe("coverGapOpen (lamellarés)", () => {
  it("19 % fölött 1, alatta arányos, negatívnál 0", () => {
    assert.equal(C.coverGapOpen(19), 1); assert.equal(C.coverGapOpen(100), 1);
    approx(C.coverGapOpen(10), 0.5263157894736842);
    assert.equal(C.coverGapOpen(0), 0); assert.equal(C.coverGapOpen(-5), 0);
  });
});

describe("coverModuleForGlass (visszafelé)", () => {
  it("szélső értékek", () => {
    assert.equal(C.coverModuleForGlass(-1), 0); assert.equal(C.coverModuleForGlass(0), 0);
    assert.equal(C.coverModuleForGlass(100), 100); assert.equal(C.coverModuleForGlass(200), 100);
  });
  it("köztes értékek (egészre kerekítve)", () => {
    assert.equal(C.coverModuleForGlass(0.5), 29);
    assert.equal(C.coverModuleForGlass(10), 38);
    assert.equal(C.coverModuleForGlass(50), 69);
    assert.equal(C.coverModuleForGlass(99.9), 100);
  });
  it("oda-vissza: a kapott modul-százalék üvegnyitása a kért érték közelében van", () => {
    for (const g of [10, 30, 50, 80]) assert.ok(Math.abs(C.coverGlassOpen(C.coverModuleForGlass(g)) - g) < 2, `g=${g}`);
  });
});

describe("kiviteli lista", () => {
  it("a coverMotion függvény elérhető (a DOM-os rész nincs tesztelve)", () => assert.equal(typeof C.coverMotion, "function"));
});
