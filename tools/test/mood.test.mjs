// common/domain/mood.js: az esti fény módjainak magyar neve, a lenyíló lista sorai és kijelölése, a választás hívása.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const M = await load("common/domain/mood.js");
const LIST = ["Night Light", "Party", "Leisure", "Color", "Childhood", "Wiper", "Fairy", "Starburst", "DIY 1", "DIY 2"];
const light = (state, effect = null, list = LIST) => ({ state, attributes: { effect_list: list, effect } });

describe("moodEffectLabel", () => {
  it("a T5 mind a tíz módjának van magyar neve", () => { for (const e of LIST) assert.notEqual(M.moodEffectLabel(e), e); });
  it("ismeretlen mód az eredeti nevén", () => assert.equal(M.moodEffectLabel("Rainbow"), "Rainbow"));
});

describe("moodHasEffects", () => {
  it("módlistával igen", () => assert.equal(M.moodHasEffects(light("off")), true));
  it("nem elérhető fénynél, üres listánál, hiányzó fénynél nem", () => {
    assert.equal(M.moodHasEffects(light("unavailable")), false);
    assert.equal(M.moodHasEffects(light("on", null, [])), false);
    assert.equal(M.moodHasEffects(undefined), false);
  });
});

describe("moodEffect – a mostani mód", () => {
  it("égő fénynél a mód", () => assert.equal(M.moodEffect(light("on", "Party")), "Party"));
  it("kikapcsolt fénynél nincs (a Sonoff a régit is mutathatja)", () => assert.equal(M.moodEffect(light("off", "Party")), null));
  it("a listán kívüli vagy hiányzó módnál nincs", () => { assert.equal(M.moodEffect(light("on", "x")), null); assert.equal(M.moodEffect(light("on")), null); });
});

describe("moodMenu – a lista sorai és a kijelölés", () => {
  it("első sor a „Ki”, utána a módok a fény sorrendjében, magyarul", () => {
    const { opts } = M.moodMenu(light("off"));
    assert.equal(opts.length, 11);
    assert.deepEqual(opts[0], ["off", "Ki"]);
    assert.deepEqual(opts[1], ["Night Light", "Éjszakai fény"]);
  });
  it("kikapcsolt fénynél a „Ki” a kijelölt", () => assert.equal(M.moodMenu(light("off", "Party")).cur, "off"));
  it("égőnél a mostani mód; ismeretlen módnál semmi", () => {
    assert.equal(M.moodMenu(light("on", "Fairy")).cur, "Fairy");
    assert.equal(M.moodMenu(light("on")).cur, null);
  });
});

describe("moodCall – a választás hívása", () => {
  it("„Ki” → light.turn_off", () => assert.deepEqual(M.moodCall("light.x", "off"), ["light", "turn_off", { entity_id: "light.x" }]));
  it("mód → light.turn_on a móddal", () => assert.deepEqual(M.moodCall("light.x", "Party"), ["light", "turn_on", { entity_id: "light.x", effect: "Party" }]));
});

// (szigorú típusok): nem lista módlista (a HA így nem küldi) – nincs választható mód, a lista csak a „Ki”
describe("hibás módlista", () => {
  it("nem lista: nincs mód, a menü csak a „Ki”, a mostani mód null", () => {
    const s = { state: "on", attributes: { effect_list: "Party", effect: "Party" } };
    assert.equal(M.moodHasEffects(s), false);
    assert.equal(M.moodEffect(s), null);
    assert.deepEqual(M.moodMenu({ ...s, state: "off" }).opts, [["off", "Ki"]]);
  });
});
