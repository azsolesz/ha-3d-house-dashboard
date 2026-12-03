// Karakterizációs teszt: common/gate.js (kapu állás-modell). A jelenlegi viselkedést rögzíti, nem a "helyeset".
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load, fixedClock } from "./environment.mjs";

const G = await load("common/gate.js");
// A kapu.jinja mért modellje (a forrás kommentjében szereplő értékek)
const M = {
  nyit: { kesleles: 0.6, kesleles_megallasbol: 0.16, gyors_vege: 97, gyors_ido: 21.63, szunet: 0.95, kuszas: 1.95 },
  zar: { kesleles: 0.6, kesleles_megallasbol: 0.16, gyors_vege: 1, gyors_ido: 21.6, szunet: 1.23, kuszas: 0.82 },
  megallas: 0.42,
};
const approx = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

describe("gateModelPos", () => {
  it("késleltetés alatt a kiinduló állásban marad", () => {
    assert.equal(G.gateModelPos(0, "nyit", 0, M), 0);
    assert.equal(G.gateModelPos(0, "nyit", 0.6, M), 0);
    assert.equal(G.gateModelPos(0, "nyit", -3, M), 0);
  });
  it("gyors szakasz: időarányos nyitás", () => approx(G.gateModelPos(0, "nyit", 5.6, M), 22.422561257512715));
  it("gyors szakasz vége után a szünet alatt 97 % marad", () => {
    assert.equal(G.gateModelPos(0, "nyit", 22.23, M), 97);
    assert.equal(G.gateModelPos(0, "nyit", 23.18, M), 97);
  });
  it("kúszás a végállásig, majd 100 %", () => {
    approx(G.gateModelPos(0, "nyit", 24.5, M), 99.03076923076922);
    assert.equal(G.gateModelPos(0, "nyit", 99, M), 100);
  });
  it("záródás: 100 -> 0 irány", () => {
    assert.equal(G.gateModelPos(100, "zar", 0.6, M), 100);
    approx(G.gateModelPos(100, "zar", 10.6, M), 54.16666666666667);
    approx(G.gateModelPos(100, "zar", 23.5, M), 0.9146341463414669);
  });
  it("megállás utáni indulás a rövidebb késleltetéssel", () => approx(G.gateModelPos(50, "nyit", 1, M), 53.76699029126213));
  it("a lassító szakaszban induló kapu szünet nélkül kúszik", () => {
    approx(G.gateModelPos(98, "nyit", 1, M), 99.29230769230769);
    assert.equal(G.gateModelPos(98, "nyit", 3, M), 100);
  });
  it("tartományon kívüli kiinduló állást 0..100-ra vágja", () => {
    assert.equal(G.gateModelPos(200, "nyit", 5, M), 100);
    assert.equal(G.gateModelPos(-5, "zar", 5, M), 0);
  });
});

describe("gateTravelEnd", () => {
  it("végállásból és köztes állásból", () => {
    approx(G.gateTravelEnd(0, "nyit", M), 25.13);
    approx(G.gateTravelEnd(100, "zar", M), 24.250000000000004);
    approx(G.gateTravelEnd(50, "nyit", M), 13.540515463917524);
    approx(G.gateTravelEnd(98, "nyit", M), 1.4599999999999997);
  });
});

describe("gatePos", () => {
  const mk = (coverState, lc, modelState, modelLastChanged, extra = {}) => ({
    states: {
      "cover.kapu": { state: coverState, last_changed: lc, attributes: {} },
      "sensor.kapu_model": { state: modelState, last_changed: modelLastChanged, attributes: { modell: M } },
      "sensor.pos": { state: "50", attributes: {} },
      ...extra,
    },
  });
  const gate = { state: "cover.kapu", model: "sensor.kapu_model", position: "sensor.pos" };
  const T = Date.parse("2026-11-29T10:00:00Z");

  it("végállások: Nyitva = 100, Zárva = 0", () => {
    assert.deepEqual(G.gatePos(mk("Nyitva", "2026-11-29T09:00:00Z", "100", "2026-11-29T09:00:01Z"), gate, T), { pos: 100, moving: false, live: true });
    assert.deepEqual(G.gatePos(mk("Zárva", "2026-11-29T09:01:00Z", "0", "2026-11-29T09:01:01Z"), gate, T), { pos: 0, moving: false, live: true });
  });
  it("ismeretlen állapotnál a modell-szenzor értéke", () => {
    assert.deepEqual(G.gatePos(mk("Valami", "2026-11-29T09:02:00Z", "37", "2026-11-29T09:02:01Z"), gate, T), { pos: 37, moving: false, live: true });
  });
  it("mozgás közben a modellből számol, és mozog", () => {
    const r = G.gatePos(mk("Nyílik", "2026-11-29T09:10:00Z", "0", "2026-11-29T09:09:00Z"), gate, Date.parse("2026-11-29T09:10:05.6Z"));
    approx(r.pos, 22.422561257512715); assert.equal(r.moving, true); assert.equal(r.live, true);
  });
  it("a végállás utáni túl hosszú 'Nyílik' már nem mozgásnak számít", () => {
    const r = G.gatePos(mk("Nyílik", "2026-11-29T09:20:00Z", "0", "2026-11-29T09:19:00Z"), gate, Date.parse("2026-11-29T09:21:00Z"));
    assert.deepEqual(r, { pos: 100, moving: false, live: true });
  });
  it("jövőbeli állapotváltásnál (órakésés > 2 mp) a pozíció a kiinduló marad", () => {
    const r = G.gatePos(mk("Nyílik", "2026-11-29T10:05:00Z", "0", "2026-11-29T09:59:00Z"), gate, Date.parse("2026-11-29T10:04:57Z"));
    assert.deepEqual(r, { pos: 0, moving: true, live: true });
  });
  it("élőben látott változás: a beérkezés ideje − 50 ms az indulás, és az eredmény gyorsítótárazott", () => {
    const h = mk("Nyílik", "2026-11-29T10:30:00Z", "0", "2026-11-29T10:29:00Z");
    const t0 = Date.parse("2026-11-29T10:30:00Z");
    assert.equal(G.gatePos(h, gate, t0 + 100).pos, 0); // t0 = most-50 => t = 0,05 s
    approx(G.gatePos(h, gate, t0 + 10100).pos, 42.37864077669904); // ugyanaz az lc: a régi t0 (t0+50) marad
  });
  it("megállás: a HA még nem írta be az állást -> a mutatott mozgásból számol (settle)", () => {
    const t = Date.parse("2026-11-29T11:00:00Z");
    G.gatePos(mk("Nyílik", "2026-11-29T11:00:00Z", "0", "2026-11-29T10:59:00Z"), gate, t + 100);
    const r = G.gatePos(mk("Megállt", "2026-11-29T11:00:08Z", "0", "2026-11-29T11:00:07Z"), gate, t + 8500);
    approx(r.pos, 36.86269070735091); assert.equal(r.settle, true); assert.equal(r.moving, false);
  });
  it("megállás: ha a modell-szenzor már frissült, annak az értéke jön", () => {
    const r = G.gatePos(mk("Megállt", "2026-11-29T12:00:08Z", "44", "2026-11-29T12:00:09Z"), gate, Date.parse("2026-11-29T12:00:08.5Z"));
    assert.deepEqual(r, { pos: 44, moving: false, live: true });
  });
  it("modell-szenzor nélkül a régi viselkedés: a position entitás, 0..100-ra vágva", () => {
    assert.deepEqual(G.gatePos({ states: { "sensor.pos": { state: "50" } } }, gate, T), { pos: 50, moving: false, live: false });
    assert.deepEqual(G.gatePos({ states: { "sensor.pos": { state: "150" } } }, { position: "sensor.pos" }, T), { pos: 100, moving: false, live: false });
  });
  it("hiányzó adat: pos = NaN, nem dob hibát", () => {
    assert.ok(Number.isNaN(G.gatePos({ states: {} }, gate, T).pos));
    assert.ok(Number.isNaN(G.gatePos(undefined, undefined, T).pos));
    // a modell-szenzor attribútum nélkül = hiányzónak számít
    const h = { states: { "cover.kapu": { state: "Nyitva" }, "sensor.kapu_model": { state: "100", attributes: {} } } };
    assert.deepEqual(G.gatePos(h, gate, T), { pos: NaN, moving: false, live: false });
  });
});

// FIGYELEM: ez a blokk az utolsó, mert a közös óraeltérés-állapotot (globalThis.__houseGateClock) módosítja.
describe("noteHassClock (óraeltérés) + gatePos", () => {
  it("a becsült eltérés (300 ms) hozzáadódik a HA időbélyegéhez", () => {
    let restore = fixedClock("2026-11-29T12:00:00Z");
    G.noteHassClock({ states: { a: { last_updated: "2026-11-29T11:59:59Z" } } }); // az első hívás csak megjegyez
    restore();
    restore = fixedClock("2026-11-29T12:00:02Z");
    G.noteHassClock({ states: { a: { last_updated: "2026-11-29T12:00:01.700Z" } } });
    restore();
    const gate = { state: "cover.kapu", model: "sensor.kapu_model" };
    const h = {
      states: {
        "cover.kapu": { state: "Nyílik", last_changed: "2026-11-29T12:10:00Z" },
        "sensor.kapu_model": { state: "0", last_changed: "2026-11-29T12:09:00Z", attributes: { modell: M } },
      },
    };
    // t = 5,0 mp (5300 − 300 ms) -> ugyanaz, mint gateModelPos(0, "nyit", 5, M)
    const r = G.gatePos(h, gate, Date.parse("2026-11-29T12:10:05.3Z"));
    approx(r.pos, G.gateModelPos(0, "nyit", 5, M)); approx(r.pos, 19.73185390661119);
  });
  it("az 1 percnél nagyobb eltérést eldobja (a becslés nem változik)", () => {
    const restore = fixedClock("2026-11-29T12:00:05Z");
    G.noteHassClock({ states: { a: { last_updated: "2026-11-29T11:57:00Z" } } });
    restore();
    const gate = { state: "cover.kapu", model: "sensor.kapu_model" };
    const h = {
      states: {
        "cover.kapu": { state: "Nyílik", last_changed: "2026-11-29T12:20:00Z" },
        "sensor.kapu_model": { state: "0", last_changed: "2026-11-29T12:19:00Z", attributes: { modell: M } },
      },
    };
    approx(G.gatePos(h, gate, Date.parse("2026-11-29T12:20:05.3Z")).pos, 19.73185390661119);
  });
});
