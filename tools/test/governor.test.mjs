// A forgatás minőségőre (src/engine/governor.js). A „mért” esetek a falitableten mért ablakátlagok
// (tools/measurement/tablet_t65/…/gt.json): natív felbontáson ezeknél nem szabad visszalépnie.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const { govSample, govRetry, newGovState } = await load("engine/governor.js");
const LEVELS = 4; // TABLET_MOVING_SCALES = [0, 1, 0.85, 0.75]
// pontosan egy döntési ablak a megadott átlaggal (14 képkocka, lassú rajznál kevesebb: fél másodperc után dönt)
const windowOf = (G, avg, now = 1000) => { for (let i = 0; i < 14; i++) { govSample(G, avg, LEVELS, now); if (G.n === 0) return; } throw new Error("nem zárult le az ablak"); };
const at30 = () => Object.assign(newGovState(), { pace30: true });

describe("mért ablakok (Földszint, natív, 2026-12-01)", () => {
  const runs = {
    free1: [33.3, 43.1, 43.1, 39.8, 38.1, 41.7, 39.7, 39.8, 35.7, 38.5, 38.5, 39.7, 38.5, 38.1, 41.7],
    pinNative: [43.1, 48.5, 38.5, 38.5, 38.1, 39.3, 38.5, 39.8, 39.7, 38.5, 38.5, 38.5, 38.1, 38.5, 38.5],
    free2: [42.3, 35.7, 39.7, 38.1, 38.5, 38.5, 39.8, 39.7, 43.1, 39.3, 36.9, 38.5, 47.4, 39.7, 39.7],
  };
  for (const [name, wins] of Object.entries(runs)) it(`${name}: marad a natív felbontás`, () => {
    const G = at30();
    for (const w of wins) windowOf(G, w);
    assert.equal(G.lvl, 0);
  });
});

describe("tartós lassúság", () => {
  it("3 egymást követő 45 ms fölötti ablak után egy fokozat, 2 után még nem", () => {
    const G = at30();
    windowOf(G, 50); windowOf(G, 50); assert.equal(G.lvl, 0);
    windowOf(G, 50); assert.equal(G.lvl, 1);
  });
  it("a sorozatot egy rendes ablak megszakítja", () => {
    const G = at30();
    windowOf(G, 50); windowOf(G, 50); windowOf(G, 38); windowOf(G, 50); windowOf(G, 50);
    assert.equal(G.lvl, 0);
  });
  it("2 egymást követő 56 ms fölötti ablak: rögtön a legkisebb fokozat; egy még nem", () => {
    const G = at30();
    windowOf(G, 70); assert.equal(G.lvl, 0);
    windowOf(G, 70); assert.equal(G.lvl, LEVELS - 1);
  });
  it("a legkisebb fokozatnál nem lép tovább", () => {
    const G = Object.assign(at30(), { lvl: LEVELS - 1 });
    for (let i = 0; i < 5; i++) windowOf(G, 90);
    assert.equal(G.lvl, LEVELS - 1);
  });
});

describe("ütem és szünet", () => {
  it("előbb a 30-as ütem jön, felbontás-visszalépés nélkül", () => {
    const G = newGovState();
    windowOf(G, 70);
    assert.equal(G.pace30, true); assert.equal(G.lvl, 0);
  });
  it("a mozdulat szünete (400 ms fölött) nem minta, és törli a gyűlő ablakot", () => {
    const G = at30();
    for (let i = 0; i < 10; i++) govSample(G, 80, LEVELS);
    govSample(G, 1000, LEVELS);
    assert.equal(G.n, 0); assert.equal(G.sum, 0);
  });
});

describe("visszaállás", () => {
  it("10 percen belül nem, utána egy fokozattal jobb minőség felé", () => {
    const G = Object.assign(at30(), { lvl: 2, at: 0, bad: 1 });
    govRetry(G, 599999); assert.equal(G.lvl, 2);
    govRetry(G, 600000); assert.equal(G.lvl, 1); assert.equal(G.bad, 0); assert.equal(G.at, 600000);
  });
  it("natív felbontásnál a 30-as ütem kapcsol ki", () => {
    const G = Object.assign(at30(), { at: 0 });
    govRetry(G, 700000); assert.equal(G.pace30, false);
  });
});
