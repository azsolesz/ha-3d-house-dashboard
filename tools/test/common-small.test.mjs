// Egységteszt: a kis közös modulok: vacuum-text, model/weather-entity, segmented, mixins, core/card. Rögzítő próbák: a típusjelölés előtti
// kódon is ugyanezt adják. Kitalált adatokkal.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const V = await load("common/vacuum-text.js"), W = await load("common/model/weather-entity.js"), S = await load("common/segmented.js");
const X = await load("common/mixins.js"), C = await load("common/core/card.js");

describe("vacuumFaultText", () => {
  it("hibakód (szám vagy szöveg), angol szöveg, nyers szöveg, ismeretlen kód, semmi", () => {
    assert.equal(V.vacuumFaultText({ error_code: 254 }), V.VAC_FAULT[254]);
    assert.equal(V.vacuumFaultText({ "vacuum.fault": "254" }), V.VAC_FAULT[254]);
    assert.equal(V.vacuumFaultText({ status: "Bin full." }), V.VAC_FAULT[254]);
    assert.equal(V.vacuumFaultText({ status: "Valami furcsa" }), "Valami furcsa");
    assert.equal(V.vacuumFaultText({ error_code: 9999 }), "ismeretlen ok (kód: 9999)");
    assert.equal(V.vacuumFaultText({ status: "Error" }), "");
    assert.equal(V.vacuumFaultText(null), ""); assert.equal(V.vacuumFaultText(undefined), "");
    assert.equal(V.vacuumFaultText({ error_code: "nem szám" }), "");
  });
  it("nagy kezdőbetűvel", () => assert.equal(V.vacuumFaultText({ status: "valami" }, true), "Valami"));
});

describe("időjárás-entitás keresése", () => {
  const h = { states: { "weather.b": { state: "x", attributes: {} }, "weather.a": { state: "x", attributes: { attribution: "Időkép" } },
    "sensor.a_precipitation_probability": { state: "10", attributes: {} } } };
  it("a beállított érték, a „nincs”, és magától az Időképé", () => {
    assert.equal(W.resolveWeatherEntity(h, "weather.z"), "weather.z");
    assert.equal(W.resolveWeatherEntity(h, ""), null); assert.equal(W.resolveWeatherEntity(h, null), null);
    assert.equal(W.resolveWeatherEntity(h), "weather.a");
    assert.equal(W.resolvePrecipProbEntity(h), "sensor.a_precipitation_probability");
    assert.equal(W.resolveWeatherEntity(null), null);
  });
});

describe("segHtml", () => {
  it("a kijelölt gomb és a lencse helye; ismeretlen kijelölésnél az első", () => {
    assert.equal(S.segHtml([["a", "A"], ["b", "B"]], "b"), '<span class="seg" style="--n:2;--i:1"><button data-p="a">A</button><button data-p="b" class="on">B</button><span class="ind"><i class="sh"></i></span></span>');
    assert.match(S.segHtml([["a", "A"]], "z"), /--i:0/);
  });
});

describe("applyMixins", () => {
  it("a metódusok, getterek a fő osztályra kerülnek, a constructor nem", () => {
    class A {} class M { f() { return 1; } get g() { return 2; } }
    const R = X.applyMixins(A, M);
    assert.equal(R, A); assert.equal(new A().f(), 1); assert.equal(new A().g, 2); assert.equal(A.prototype.constructor, A);
  });
});

describe("HouseCard alap", () => {
  it("statesChanged: első hívás, azonos, változott, extra kulcs", () => {
    const c = new C.HouseCard(), a = {}, b = {};
    assert.equal(c.statesChanged({ states: { x: a } }, ["x"]), true);
    assert.equal(c.statesChanged({ states: { x: a } }, ["x"]), false);
    assert.equal(c.statesChanged({ states: { x: b } }, ["x"]), true);
    assert.equal(c.statesChanged({ states: { x: b } }, ["x"], "12"), true);
    assert.equal(c.statesChanged(null, ["x"], "12"), true);
  });
  it("later / cancel / leválás: a törölt és a leválás utáni időzítő nem fut", async () => {
    const c = new C.HouseCard(), ran = [];
    c.later(() => ran.push("a"), 1); const t = c.later(() => ran.push("b"), 1); c.cancel(t); c.cancel(undefined);
    await new Promise((r) => setTimeout(r, 20));
    c.later(() => ran.push("c"), 1); c.disconnectedCallback();
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(ran, ["a"]);
  });
});
