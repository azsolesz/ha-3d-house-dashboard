// Karakterizációs teszt: common/weather-icons.js tiszta exportjai.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { load } from "./environment.mjs";

const W = await load("common/weather-icons.js");

describe("isWetHour / WET_PROB", () => {
  it("a küszöb 40 %", () => assert.equal(W.WET_PROB, 40));
  it("valószínűség: 40 % már csapadékos, 39 % nem", () => {
    assert.equal(W.isWetHour({ precipitation_probability: 40 }), true);
    assert.equal(W.isWetHour({ precipitation_probability: 39 }), false);
  });
  it("mennyiség: 0,3 mm már csapadékos, 0,29 nem", () => {
    assert.equal(W.isWetHour({ precipitation: 0.3 }), true);
    assert.equal(W.isWetHour({ precipitation: 0.29 }), false);
  });
  it("állapot szerint: a WET_CONDITIONS elemei igen, a felhős nem", () => {
    assert.deepEqual(W.WET_CONDITIONS, ["rainy", "pouring", "snowy", "snowy-rainy", "lightning-rainy", "hail"]);
    for (const c of W.WET_CONDITIONS) assert.equal(W.isWetHour({ condition: c }), true, c);
    assert.equal(W.isWetHour({ condition: "cloudy" }), false);
    assert.equal(W.isWetHour({ condition: "lightning" }), false); // zivatar eső nélkül: nem csapadékos
  });
  it("üres / null mezők: nem csapadékos, nem dob hibát", () => {
    assert.equal(W.isWetHour({}), false);
    assert.equal(W.isWetHour({ precipitation_probability: null, precipitation: null }), false);
  });
});

describe("tempColor", () => {
  it("a skála végein fix szín", () => {
    assert.equal(W.tempColor(-20), "rgb(111,168,220)"); assert.equal(W.tempColor(-10), "rgb(111,168,220)");
    assert.equal(W.tempColor(30), "rgb(240,138,93)"); assert.equal(W.tempColor(45), "rgb(240,138,93)");
  });
  it("megállópontok és köztes értékek", () => {
    assert.equal(W.tempColor(0), "rgb(126,196,230)");
    assert.equal(W.tempColor(10), "rgb(140,197,154)");
    assert.equal(W.tempColor(20), "rgb(240,198,116)");
    assert.equal(W.tempColor(-5), "rgb(119,182,225)");
    assert.equal(W.tempColor(15), "rgb(190,198,135)");
    assert.equal(W.tempColor(25), "rgb(240,168,105)");
  });
});

describe("SVG alakzatok és ikonok", () => {
  it("alakzatok pontos szövege", () => {
    assert.equal(W.flakesShape([5], 2), '<g fill="#f4f8fd"><circle cx="5" cy="2" r="2.8"/></g>');
    assert.equal(W.dropsShape([1, 2], 3), '<g stroke="#6fb6f0" stroke-width="3.4" stroke-linecap="round"><line x1="1" y1="3" x2="-2" y2="10"/><line x1="2" y1="7" x2="-1" y2="14"/></g>');
    assert.equal(W.boltShape(10, 4), '<path transform="translate(8 4) scale(1.25)" d="M6 0 L0 12 H6 L3 22 L14 8 H8 L11 0 Z" fill="url(#nuw-bolt)"/>');
  });
  it("a feliratok kulcsai", () => {
    assert.equal(Object.keys(W.CONDITION_LABELS).length, 15);
    assert.equal(W.CONDITION_LABELS.sunny, "Napos"); assert.equal(W.CONDITION_LABELS["clear-night"], "Tiszta");
  });
  it("weatherIconSvg: minden állapot × nappal/éjszaka kimenetének ujjlenyomata", () => {
    const allOf = [...Object.keys(W.CONDITION_LABELS), "ismeretlen"].flatMap((k) => [W.weatherIconSvg(k, false), W.weatherIconSvg(k, true)]).join("\n");
    assert.equal(crypto.createHash("sha1").update(allOf).digest("hex"), "5c3dc490b1a2039f8a66da71fc7c3cd9092f6118");
  });
  it("ismeretlen állapot = sima felhő (mint a nem megadott)", () => {
    assert.match(W.weatherIconSvg("zzz", false), /^<svg viewBox="0 0 64 64"/);
    assert.ok(W.weatherIconSvg("zzz", false).includes(W.cloudShape(8, 46, 46)));
  });
});
