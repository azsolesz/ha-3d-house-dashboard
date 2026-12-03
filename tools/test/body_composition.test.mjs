// Karakterizációs teszt: common/body-ranges.js (testösszetétel-minősítés).
// 1) rögzített értékek a jelenlegi kódból, 2) a meglévő tools/body-ranges-check.mjs lefuttatása (ha az integráció és a python3
//    elérhető).
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { load } from "./environment.mjs";

const B = await load("common/body-ranges.js");
const here = path.dirname(fileURLToPath(import.meta.url));

describe("táblázatok", () => {
  it("fatScale: életkor-sávok, nem, a 101 év feletti / ismeretlen nem esetek", () => {
    assert.deepEqual(B.fatScale(10, "female"), [12, 21, 30, 34]);
    assert.deepEqual(B.fatScale(30, "male"), [11, 17, 22, 27]);
    assert.deepEqual(B.fatScale(50, "female"), [22, 29, 36, 41]);
    assert.deepEqual(B.fatScale(101, "male"), [14, 20, 25, 30]);
    assert.deepEqual(B.fatScale(200, "x"), [14, 20, 25, 30]); // ismeretlen nem = férfi
  });
  it("muscleScale: magasság-sávok", () => {
    assert.deepEqual(B.muscleScale(175, "male"), [49.4, 59.5]);
    assert.deepEqual(B.muscleScale(155, "female"), [32.9, 37.6]);
    assert.deepEqual(B.muscleScale(165, "male"), [44, 52.5]);
    assert.deepEqual(B.muscleScale(100, "female"), [29.1, 34.8]);
    assert.deepEqual(B.muscleScale(160, "female"), [36.5, 42.6]);
  });
  it("expectedBone: határokon és nemenként", () => {
    assert.deepEqual([B.expectedBone(80, "male"), B.expectedBone(75, "male"), B.expectedBone(74.9, "male")], [2, 2, 1.9]);
    assert.deepEqual([B.expectedBone(50, "female"), B.expectedBone(30, "female"), B.expectedBone(60, "FEMALE"), B.expectedBone(60, "x")], [1.5, 1.3, 1.8, 1.9]);
  });
  it("normalBmr: kor-sávok, 100 év felett fix 20", () => {
    assert.equal(B.normalBmr(70, 25, "male"), 1512);
    assert.equal(B.normalBmr(70, 30, "male"), 1404.9);
    assert.equal(B.normalBmr(60, 45, "female"), 1171.8000000000002);
    assert.equal(B.normalBmr(60, 70, "female"), 1117.8);
    assert.equal(B.normalBmr(60, 120, "female"), 20);
  });
  it("waterNormal és bmiLabel és bodyTypeLabel", () => {
    assert.deepEqual([B.waterNormal("male"), B.waterNormal("female"), B.waterNormal("Female"), B.waterNormal(undefined)], [55, 45, 45, 55]);
    const bmiLabelOf = (b) => B.bmiLabel(b).label;
    assert.deepEqual([10, 18.49, 18.5, 24.99, 25, 27, 30, 35, 40, NaN].map(bmiLabelOf),
      ["Sovány", "Sovány", "Normál", "Normál", "Enyhe túlsúly", "Túlsúly", "Elhízás", "Súlyos elhízás", "Kóros elhízás", "–"]);
    assert.deepEqual(B.bmiLabel(NaN), { label: "–", cls: "" });
    assert.equal(B.bodyTypeLabel("obese"), "elhízott"); assert.equal(B.bodyTypeLabel("zzz"), null);
  });
});

describe("classify", () => {
  it("nő, 34 év, minden mérés megadva (xiaomi mód): kulcsok, állapotok, feliratok", () => {
    const c = B.classify({ gender: "female", age: 34, height: 168 },
      { weight: 62, body_fat: 27, muscle_mass: 38, water: 50, protein: 17.5, visceral_fat: 4, bmi: 22, bone_mass: 2.4, basal_metabolism: 1400, metabolic_age: 30,
        body_score: 80, lean_body_mass: 45, ideal: 3, fat_mass_to_lose: 2.5, body_type: "balanced" }, { calculation_mode: "xiaomi" });
    assert.deepEqual(Object.keys(c), ["body_fat", "muscle_mass", "water", "protein", "visceral_fat", "bmi", "bone_mass", "basal_metabolism", "metabolic_age",
      "body_score", "lean_body_mass", "ideal", "fat_mass_text", "body_type_text"]);
    assert.equal(c.body_fat.range, "normál 21–35 %"); assert.deepEqual(c.body_fat.status, { label: "Normál", cls: "nm" });
    assert.equal(c.muscle_mass.range, "normál 36,5–42,6 kg");
    assert.equal(c.protein.range, "normál 17 % felett");
    assert.equal(c.basal_metabolism.range, "normál 1211 kcal felett");
    assert.equal(c.metabolic_age.status.label, "Jó");
    assert.equal(c.ideal.value, 59); assert.equal(c.ideal.range, "képlet szerinti ideális: 3,0 kg");
    assert.equal(c.fat_mass_text, "A normál testzsír-tartományhoz 2,5 kg zsírt kellene leadni");
    assert.equal(c.body_type_text, "kiegyensúlyozott");
    assert.deepEqual(c.body_fat.band, { min: 11, max: 50, zones: [{ from: 11, to: 21, cls: "lo" }, { from: 21, to: 35, cls: "nm" }, { from: 35, to: 40, cls: "hi" }, { from: 40, to: 50, cls: "vh" }], pos: 41.02564102564102 });
  });
  it("férfi, 45 év, szöveges számok, tudományos mód + dual frequency: izom és fehérje minősítés nélkül", () => {
    const c = B.classify({ gender: "male", age: "45", height: "180" },
      { weight: "95", body_fat: "30", muscle_mass: "50", water: "50", protein: "16.5", visceral_fat: "12", bmi: 29.3, bone_mass: "2.0", basal_metabolism: "1800", metabolic_age: "50", fat_mass_to_gain: 1.5 },
      { calculation_mode: "science", impedance_mode: "dual_frequency" });
    assert.deepEqual(c.muscle_mass, { value: 50, unit: "kg", status: null, range: "", band: null });
    assert.deepEqual(c.protein, { value: 16.5, unit: "%", status: null, range: "", band: null, bare: true });
    assert.deepEqual(c.body_fat.status, { label: "Nagyon magas", cls: "vh" });
    assert.deepEqual(c.water.status, { label: "Alacsony", cls: "lo" });
    assert.deepEqual(c.visceral_fat.status, { label: "Magas", cls: "hi" });
    assert.deepEqual(c.bmi.status, { label: "Túlsúly", cls: "hi" });
    assert.equal(c.basal_metabolism.status.label, "Alacsony"); assert.equal(c.basal_metabolism.range, "normál 1907 kcal felett");
    assert.equal(c.metabolic_age.status.label, "Idősebb a koránál");
    assert.equal(c.fat_mass_text, "A testzsír 1,5 kg-mal a normál tartomány felső határa alatt");
  });
  it("üres bemenet: üres eredmény; hiányzó testsúly esetén nincs csont- és alapanyagcsere-sor", () => {
    assert.deepEqual(B.classify({}, {}), {});
    const c = B.classify({ gender: "male" }, { body_fat: 20, muscle_mass: "x", weight: null, bone_mass: 2 });
    assert.deepEqual(Object.keys(c), []); // kor nélkül a testzsír sem, a magasság nélküli izom sem
  });
});

describe("body-ranges-check.mjs (a mérleg-integráció kódjával való összevetés)", () => {
  const INT = "/config/custom_components/bodymiscale";
  const script = path.join(here, "..", "body-ranges-check.mjs");
  const available = fs.existsSync(INT) && fs.existsSync(script);
  it("0 eltérés az integrációval", { skip: available ? false : "nincs integráció / ellenőrző szkript", timeout: 120000 }, () => {
    const output = execFileSync(process.execPath, [script, INT], { maxBuffer: 16 << 20, stdio: ["ignore", "pipe", "pipe"] }).toString();
    assert.match(output, /\d+ összevetés, 0 eltérés/); // hibánál a szkript 1-es kilépési kóddal áll meg -> execFileSync kivételt dob
  });
});
