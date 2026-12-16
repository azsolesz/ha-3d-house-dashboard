import "./environment.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const { laundryRows } = await load("common/domain/laundry.js");
const { laundryLabelHtml } = await load("house-view/laundry-label.js");
const now = Date.parse("2026-12-16T10:00:00+01:00"), MIN = 60e3;
// a gép megy, `ago` perce indult, a várható hossz `exp` perc (null: nincs becslés)
const machine = (key, ago, exp, x = {}) => ({
  [`binary_sensor.${key}_running`]: { state: "on" },
  ...(ago == null ? {} : { [`input_datetime.${key}_started`]: { state: "x", attributes: { timestamp: (now - ago * MIN) / 1000 } } }),
  ...(exp == null ? {} : { [`sensor.${key}_expected_duration`]: { state: String(exp) } }),
  ...x,
});

test("Nincs futó gép: nincs sor, nincs címke", () => {
  assert.deepEqual(laundryRows({}, now), []);
  assert.equal(laundryLabelHtml({ "binary_sensor.washer_running": { state: "off" } }, now), "");
});

test("Hátralévő idő becsléssel: perc, óra, mindjárt; a haladás a lement rész", () => {
  const [w] = laundryRows(machine("washer", 60, 94), now);
  assert.deepEqual([w.id, w.time, w.left, w.progress, w.estimate], ["washer", "~34 p", 34, 64, true]);
  assert.equal(laundryRows(machine("dryer", 2, 120), now)[0].time, "~1:58 p");
  const late = laundryRows(machine("washer", 100, 90), now)[0];
  assert.deepEqual([late.time, late.progress], ["mindjárt", 100]);
});

test("Becslés nélkül az eltelt idő, a túl rövid becslés nem számít; tartalék az utolsó ciklus hossza", () => {
  assert.equal(laundryRows(machine("washer", 47, null), now)[0].time, "47 p");
  assert.equal(laundryRows(machine("washer", 72, 5), now)[0].time, "1 ó 12 p");
  assert.equal(laundryRows(machine("washer", null, null), now)[0].time, "");
  assert.equal(laundryRows(machine("washer", 10, null, { "input_number.washer_last_duration": { state: "50" } }), now)[0].time, "~40 p");
});

test("A címke gépenként egy sor, a mosás elöl, a gép színével", () => {
  const html = laundryLabelHtml({ ...machine("dryer", 2, 120), ...machine("washer", 60, 94) }, now);
  assert.equal((html.match(/class="ln"/g) || []).length, 2);
  assert.ok(html.indexOf("Mosás") < html.indexOf("Szárítás"));
  assert.match(html, /--cc:111,168,220"><span class="nm">Mosás<\/span> <b>~34 p<\/b>/);
  assert.match(laundryLabelHtml(machine("washer", null, null), now), /<span class="nm">Mosás<\/span><\/span>$/);
});
