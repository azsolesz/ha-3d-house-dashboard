// Karakterizációs teszt: common/helpers.js (+ néhány tiszta segéd a data.js-ből: coverFrac, on/any, multiwaySwitchKey, vacMode ...).
// A hass objektumokat kicsiben építjük; a szobák a data.js ROOMS-ból jönnek.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load, hass } from "./environment.mjs";

const H = await load("common/helpers.js");
const D = await load("common/data.js");
const ROOM_LIST = Object.values(D.ROOMS).flat();
const room = (id) => ROOM_LIST.find((r) => r.id === id);
const C = D.CENTRAL; // sensor.hvac_central
const demand = (attrs) => ({ state: "x", attributes: attrs });
const livingRoom = room("nappali"), hallway = room("folyoso"), boilerRoom = room("kazan");

describe("roomHvac – termosztátos szoba (nappali, gree csoport)", () => {
  it("klímás fűtés: igény + a beltéri egység tényleg heat módban", () => {
    const h = hass({ [C]: "HEAT_AIR", "sensor.room_demand_nappali": demand({ klima_futes: true }), "climate.ac_gree": "heat" });
    assert.equal(H.roomHvac(livingRoom, h, C), "heat");
  });
  it("kikapcsolt klímánál az igény megmarad, de a szoba nem fűt", () => {
    const h = hass({ [C]: "HEAT_AIR", "sensor.room_demand_nappali": demand({ klima_futes: true }), "climate.ac_gree": "off" });
    assert.equal(H.roomHvac(livingRoom, h, C), null);
  });
  it("igény nélkül nincs fűtés", () => {
    const h = hass({ [C]: "HEAT_AIR", "sensor.room_demand_nappali": demand({ klima_futes: false }), "climate.ac_gree": "heat" });
    assert.equal(H.roomHvac(livingRoom, h, C), null);
  });
  it("a radiátor jelzése önmagában fűtés", () => {
    const h = hass({ [C]: "IDLE", "sensor.room_demand_nappali": demand({}), [livingRoom.rad]: "on" });
    assert.equal(H.roomHvac(livingRoom, h, C), "heat");
  });
  it("hűtés: COOLING + igény + cool vagy dry mód; heat módú egységnél nem", () => {
    assert.equal(H.roomHvac(livingRoom, hass({ [C]: "COOLING", "sensor.room_demand_nappali": demand({ hutes: true }), "climate.ac_gree": "dry" }), C), "cool");
    assert.equal(H.roomHvac(livingRoom, hass({ [C]: "COOLING", "sensor.room_demand_nappali": demand({ hutes: true }), "climate.ac_gree": "heat" }), C), null);
  });
  it("a földszinti klíma is fűtheti a nappalit, ha az igénye felsorolja a termosztátját", () => {
    const h = hass({ [C]: "HEAT_AIR", "sensor.room_demand_nappali": demand({ klima_futes: true }), "climate.ac_ground": "heat",
      "binary_sensor.ac_heat_foldszint_demand": { state: "on", attributes: { szobak: [livingRoom.climate] } } });
    assert.equal(H.roomHvac(livingRoom, h, C), "heat");
  });
});

describe("roomHvac – kazánház és termosztát nélküli folyosó", () => {
  it("kazánház: vegyes kazán (HEAT_WOOD) vagy a gázkazán relé", () => {
    assert.equal(H.roomHvac(boilerRoom, hass({ [C]: "HEAT_WOOD" }), C), "heat");
    assert.equal(H.roomHvac(boilerRoom, hass({ [C]: "IDLE", "switch.gas_boiler": "on" }), C), "heat");
    assert.equal(H.roomHvac(boilerRoom, hass({}), C), null);
  });
  it("folyosó: a klímacsoport igénye + az egység üzemmódja dönt", () => {
    const running = hass({ [C]: "HEAT_HYBRID", "binary_sensor.ac_heat_foldszint_demand": "on", "climate.ac_ground": "heat" });
    assert.equal(H.roomHvac(hallway, running, C), "heat");
    assert.equal(H.roomHvac(hallway, hass({ [C]: "HEAT_HYBRID", "binary_sensor.ac_heat_foldszint_demand": "on", "climate.ac_ground": "cool" }), C), null);
    assert.equal(H.roomHvac(hallway, hass({ [C]: "COOLING", "binary_sensor.ac_cool_foldszint_demand": "on", "climate.ac_ground": "cool" }), C), "cool");
  });
});

describe("nightLimit / roomNight", () => {
  const E = H.NIGHT_ENTITY;
  it("nightLimit: szám vagy null", () => {
    assert.equal(H.nightLimit(hass({})), null);
    assert.equal(H.nightLimit(hass({ [E]: "ki" })), null);
    assert.equal(H.nightLimit(hass({ [E]: "unavailable" })), null);
    assert.equal(H.nightLimit(hass({ [E]: "17.5" })), 17.5);
  });
  it("roomNight: nincs határ vagy kazánház -> false", () => {
    assert.equal(H.roomNight(livingRoom, hass({ [E]: { state: "ki", attributes: {} } })), false);
    assert.equal(H.roomNight(boilerRoom, hass({ [E]: { state: "18", attributes: { szobak: ["a"] } } })), false);
  });
  it("roomNight: a szoba saját igényének 'ejszakai' mezője (csak a valódi true számít)", () => {
    const withNight = (night) => hass({ [E]: { state: "18", attributes: { szobak: [] } }, "sensor.room_demand_nappali": demand({ ejszakai: night }) });
    assert.equal(H.roomNight(livingRoom, withNight(true)), true);
    assert.equal(H.roomNight(livingRoom, withNight("true")), false);
    assert.equal(H.roomNight(livingRoom, withNight(false)), false);
  });
  it("roomNight: igény-szenzor nélkül (folyosó) a korlátozott szobák listája dönt", () => {
    assert.equal(H.roomNight(hallway, hass({ [E]: { state: "18", attributes: { szobak: ["a"] } } })), true);
    assert.equal(H.roomNight(hallway, hass({ [E]: { state: "18", attributes: { szobak: [] } } })), false);
  });
});

describe("roomStatusRing / ringArc / ringTicks", () => {
  it("ringArc: pontos SVG-útvonal", () => {
    assert.equal(H.ringArc(0, 90), "M27.00 6.00 A21 21 0 0 1 48.00 27.00");
    assert.equal(H.ringArc(10, 200, 25), "M31.34 2.38 A25 25 0 1 1 18.45 50.49");
  });
  it("üres bemenet: üres gyűrű", () => assert.equal(H.roomStatusRing([], [], [], null, null), ""));
  it("fűtő szoba, 2 lámpa, 1 hangulatfény, redőny 50 %", () => {
    const svg = H.roomStatusRing([true, false], [false, true], [true], "heat", 50);
    assert.equal(svg.match(/<path /g).length, 7);
    assert.ok(svg.includes('stroke="#f08a5d" style="filter:drop-shadow(0 0 2.5px #f08a5d)" class="br"'));
    assert.ok(svg.includes('stroke="#e8a15a"')); // hangulatfény-ív
    assert.ok(svg.endsWith('<path d="M6.32 23.35 A21 21 0 0 1 12.15 12.15" stroke="#b8c4d0" style="filter:drop-shadow(0 0 2.5px #b8c4d0)"/>'));
  });
  it("5 eszköz: öt külön rovás, a bekapcsolt lila, a szeleten (190–260°) belül", () => {
    const svg = H.roomStatusRing([], [], [false, false, true, false, false], null, null);
    assert.equal(svg.match(/<path /g).length, 5);
    assert.equal(svg.match(/stroke="#a99bd6"/g).length, 1);
    assert.ok(svg.startsWith(`<path d="${H.ringArc(190, 200)}"`)); // 10° rovás, 5° köz
    assert.ok(svg.includes(H.ringArc(250, 260)));
  });
  it("5-nél több elem egyetlen arányos sáv (hűtés: kék)", () => {
    const svg = H.roomStatusRing([1, 0, 1, 1, 0, 0, 1], [], [], "cool", 1);
    assert.equal(svg.match(/<path /g).length, 4); // sáv + töltés + klíma + redőny-sáv (1 % <= 2: nincs töltés)
    assert.ok(svg.includes("#6fa8dc"));
  });
  it("éjszakai mód: kékesszürke; fűtés módban álló (idle) szelet: szürke sáv", () => {
    assert.ok(H.roomStatusRing([], [], [], "nightidle", null).includes('stroke="rgba(150,168,198,.62)"'));
    assert.equal(H.roomStatusRing([], [], [], "heatidle", 0), '<path d="M47.68 30.65 A21 21 0 0 1 30.65 47.68" stroke="rgba(255,255,255,.22)"/><path d="M6.32 23.35 A21 21 0 0 1 23.35 6.32" stroke="rgba(255,255,255,.22)"/>');
  });
});

describe("mergeRoom / removedLights", () => {
  const base = { id: "a", lights: [{ e: "l1", name: "X" }] };
  it("felülírás nélkül ugyanaz az objektum", () => assert.equal(H.mergeRoom(base, undefined), base));
  it("lights lista: sima entitás a régi nevet kapja, ismeretlen név nélkül; windows -> alarms", () => {
    const m = H.mergeRoom(base, { lights: ["l1", "l2", { entity: "l3", name: "Z" }], windows: ["w1"] });
    assert.deepEqual(m.lights, [{ e: "l1", name: "X" }, { e: "l2", name: null }, { e: "l3", name: "Z" }]);
    assert.deepEqual(m.alarms, [{ e: "w1", k: "window" }]);
  });
  it("removedLights: ami alap-lámpa, de a beállításban már nincs", () => {
    assert.deepEqual([...H.removedLights({})], []);
    assert.deepEqual([...H.removedLights({ rooms: { nappali: { lights: [] } } })].sort(),
      ["switch.nappali_falilampa_light", "switch.nappali_mennyezet_light"]);
  });
});

describe("trackStates / hassChanged", () => {
  it("a Proxy feljegyzi az olvasott entitásokat; a teljes bejárás 'all'", () => {
    const deps = new Set();
    const ph = H.trackStates({ states: { a: 1, b: 2 }, themes: 1 }, deps);
    ph.states.a; "b" in ph.states;
    assert.deepEqual([...deps], ["a", "b"]); assert.equal(deps.all, undefined);
    Object.keys(ph.states);
    assert.equal(deps.all, true);
  });
  it("hassChanged: első hass / más téma / függőség változott / azonos objektum", () => {
    assert.equal(H.hassChanged(null, {}, {}), true);
    assert.equal(H.hassChanged(new Set(["a"]), { states: { a: 1 }, themes: 1 }, { states: { a: 1, b: 2 }, themes: 1 }), false);
    assert.equal(H.hassChanged(new Set(["a"]), { states: { a: 1 }, themes: 1 }, { states: { a: 2 }, themes: 1 }), true);
    assert.equal(H.hassChanged(new Set(["a"]), { states: { a: 1 }, themes: 1 }, { states: { a: 1 }, themes: 2 }), true);
    const s = { a: 1 };
    assert.equal(H.hassChanged(new Set(), { states: s }, { states: s }), true); // semmit nem olvasott -> rajzol
  });
});

describe("data.js kis tiszta segédek", () => {
  it("coverFrac: a redőny lehúzottsága tizedekre kerekítve", () => {
    const f = (a) => D.coverFrac("c")(hass({ c: { state: "open", attributes: a } }));
    assert.equal(f({ current_position: 0 }), 1); assert.equal(f({ current_position: 55 }), 0.5);
    assert.equal(f({ current_position: 100 }), 0); assert.equal(f({ current_position: 96 }), 0);
    assert.equal(D.coverFrac("c")(hass({ c: { state: "closed", attributes: {} } })), 1);
    assert.equal(D.coverFrac("c")(hass({})), 0);
  });
  it("on / any / printing", () => {
    assert.equal(D.on("x")(hass({ x: "on" })), true); assert.equal(D.on("x")(hass({})), false);
    assert.equal(D.any(D.on("a"), D.on("b"))(hass({ b: "on" })), true);
    assert.equal(D.printing("p")(hass({ p: "Nyomtat" })), true); assert.equal(D.printing("p")(hass({ p: "idle" })), false);
  });
  it("multiwaySwitchKey: a pár mindkét tagja az elsőre képződik", () => {
    assert.equal(D.multiwaySwitchKey("switch.foldszint_switch_4"), "switch.konyha_mennyezet_light");
    assert.equal(D.multiwaySwitchKey("switch.mas"), "switch.mas");
  });
  it("vacMode: állapot -> mód", () => {
    for (const [withNight, output] of [["cleaning", "run"], ["returning", "ret"], ["error", "err"], ["docked", "dock"], ["paused", "pause"], ["zzz", "idle"], ["unavailable", null], [undefined, null]])
      assert.equal(D.vacMode(withNight), output, String(withNight));
  });
});
