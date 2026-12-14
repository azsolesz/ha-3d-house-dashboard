// A közös formázók (common/core/format.js) a kártyák beállításaival: a kártyák helyi formázói helyett használjuk őket. A kimenet a helyi
// formázókéval betűre azonos, két eltéréssel: jövőbeli időre „0 perce” (nem a zigbee „-5 perce”), hibás időre üres szöveg (nem „NaN napja”). Ha egy
// kártya beállítása változik, itt is át kell írni (a hívás helye a megjegyzésben).
import { load } from "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
const { agoText, minutesSince, hm: hmCore, hmPad, offsetText } = await load("common/core/format.js");

const NOW = Date.parse("2026-11-29T12:00:00+01:00");
const minutesAgo = (minutesBack) => NOW - minutesBack * 60000; // ennyi perccel ezelőtt (ms)
const iso = (minutesBack) => new Date(minutesAgo(minutesBack)).toISOString();
const since = (t, now = NOW) => minutesSince(t, now);

// A hat hívás, ahogy a kártyák hívják (a Date.now() helyett rögzített MOST). Mindegyik ugyanazt adja: „most”, kerekítés, napok is.
const F = {
  zigbee: (t) => agoText(since(t)), // cards/zigbee-card.js
  details: (iso) => agoText(since(iso)), // cards/person-detail-card.js
  settings: (t) => agoText(since(t)), // cards/settings-card.js _ago
  person: (mins) => agoText(mins), // cards/person-card.js
  alarm: (s) => { const t = s?.last_changed && new Date(s.last_changed).getTime(); if (!t) return ""; return agoText(since(t)); }, // house-view/alarms.js
  device: (iso) => agoText(since(iso)), // cards/device-card.js
};
const allOf = (minutesBack) => [
  F.zigbee(minutesAgo(minutesBack)), F.details(iso(minutesBack)), F.settings(iso(minutesBack)), F.person(minutesBack), F.alarm({ last_changed: iso(minutesBack) }), F.device(iso(minutesBack)),
];
const sixTimes = (x) => Array(6).fill(x);

describe("'X perce' – mind a hat hívás egyforma (2026-11-29)", () => {
  it("0 és fél perc alatt: most", () => { assert.deepEqual(allOf(0), sixTimes("most")); assert.deepEqual(allOf(0.4), sixTimes("most")); });
  it("kerekít: fél perc → 1 perce, 29,5 → 30 perce, 90 perc → 2 órája, 23,5 óra → 24 órája", () => {
    assert.deepEqual(allOf(0.5), sixTimes("1 perce")); assert.deepEqual(allOf(29.5), sixTimes("30 perce"));
    assert.deepEqual(allOf(90), sixTimes("2 órája")); assert.deepEqual(allOf(1410), sixTimes("24 órája"));
  });
  it("percek, órák, napok", () => {
    assert.deepEqual(allOf(1), sixTimes("1 perce")); assert.deepEqual(allOf(59), sixTimes("59 perce")); assert.deepEqual(allOf(60), sixTimes("1 órája"));
    assert.deepEqual(allOf(1440), sixTimes("1 napja")); assert.deepEqual(allOf(2820), sixTimes("2 napja")); assert.deepEqual(allOf(3 * 1440), sixTimes("3 napja"));
  });
  it("jövőbeli időpont: most; hibás bemenet: üres szöveg", () => {
    assert.deepEqual(allOf(-5), sixTimes("most"));
    assert.equal(F.zigbee(NaN), ""); assert.equal(F.details("zz"), ""); assert.equal(F.person(NaN), ""); assert.equal(F.settings(undefined), "");
    assert.equal(F.alarm(undefined), ""); assert.equal(F.alarm({}), ""); assert.equal(F.device("zz"), "");
  });
  it("kivételes beállítások továbbra is működnek (csonkolás, 0 perce, napok nélkül)", () => {
    assert.equal(agoText(90, { round: false }), "1 órája"); assert.equal(agoText(0, { zero: null }), "0 perce"); assert.equal(agoText(2000, { days: false }), "");
  });
  it("óraátállítás napján is ms alapú: 24 és 25 óra → 1 napja", () => {
    const instant = Date.parse("2026-10-25T01:30:00Z");
    assert.equal(agoText(minutesSince(instant - 24 * 3600e3, instant)), "1 napja"); assert.equal(agoText(minutesSince(instant - 25 * 3600e3, instant)), "1 napja");
  });
});

describe("'ó:pp' formázók", () => {
  // mindenhol „09:30” – a hm és a hmPad ugyanaz (cards/month-card.js, common/climate-view.js, cards/clock-card.js, cards/forecast-card.js)
  const hm = { month: hmCore, hour: hmPad, forecast: hmPad, climate: hmCore };
  const allFour = (d) => [hm.month(d), hm.hour(d), hm.forecast(d), hm.climate(d)];
  it("kétjegyű órán mind egyezik", () => {
    assert.deepEqual(allFour(new Date("2026-11-29T12:30:00")), Array(4).fill("12:30"));
    assert.deepEqual(allFour(new Date("2026-11-29T23:59:00")), Array(4).fill("23:59"));
  });
  it("egyjegyű órán is mindenhol kétjegyű óra (08:05) – 2026-11-29 óta", () => {
    assert.deepEqual(allFour(new Date("2026-11-29T08:05:00")), Array(4).fill("08:05"));
    assert.deepEqual(allFour(new Date("2026-11-29T00:00:00")), Array(4).fill("00:00"));
  });
  it("óraátállítás (2026-10-25, ősz): az 1:30 UTC és a 0:30 UTC is 2:30 helyi idő", () => {
    assert.deepEqual(allFour(new Date("2026-10-25T00:30:00Z")), Array(4).fill("02:30"));
    assert.deepEqual(allFour(new Date("2026-10-25T01:30:00Z")), Array(4).fill("02:30"));
  });
  it("óraátállítás (2026-03-29, tavasz): 01:30 UTC = 3:30 helyi idő", () => {
    assert.deepEqual(allFour(new Date("2026-03-29T01:30:00Z")), Array(4).fill("03:30"));
  });
  it("érvénytelen dátum: mindenhol 'NaN:NaN'", () => {
    assert.deepEqual(allFour(new Date("x")), Array(4).fill("NaN:NaN"));
  });
});

describe("eltolás szövege (Beállítások: redőny fel / le)", () => {
  it("nulla, negyedórák, egész és vegyes órák, előjellel", () => {
    assert.deepEqual([0, 0.25, 0.5, 0.75, 1, 1.25, 3].map(offsetText), ["pontosan", "+15 perc", "+30 perc", "+45 perc", "+1 óra", "+1 óra 15 perc", "+3 óra"]);
    assert.deepEqual([-0.25, -1, -1.5, -2.75].map(offsetText), ["−15 perc", "−1 óra", "−1 óra 30 perc", "−2 óra 45 perc"]);
  });
});
