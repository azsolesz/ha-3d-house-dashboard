// Egységteszt: common/domain/notifications.js és backup.js. Kitalált adatokkal.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const N = await load("common/domain/notifications.js"), B = await load("common/domain/backup.js"), { E } = await load("common/model/entities.js");
const HOUR = 3600e3, now = new Date(2026, 11, 14, 15, 0).getTime(), iso = (ms) => new Date(ms).toISOString();
const hass = (o) => ({ states: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? { state: v[0], attributes: v[1] } : { state: v, attributes: {} }])) });
const QUIET = { [E.waterLeak]: "off", [E.hvacCentral]: "IDLE_HEAT", [E.heatingFault]: "off", [E.vacuumFault]: "off", [E.missedRings]: "0", [E.lowBatteries]: "0",
  [E.trashSelective]: "off", [E.trashSelectiveAck]: "off", [E.trashCommunal]: "off", [E.trashCommunalAck]: "off", [E.backupLast]: iso(now - 10 * HOUR) };
const ids = (o) => N.activeNotifications(hass({ ...QUIET, ...o }), now).map((x) => x.id);

describe("aktív értesítések", () => {
  it("nyugalomban, induláskor és hiányzó entitásnál üres", () => {
    assert.deepEqual(ids({}), []); assert.deepEqual(N.activeNotifications(hass({}), now), []);
    assert.deepEqual(ids(Object.fromEntries(Object.keys(QUIET).map((k) => [k, "unavailable"]))), []);
  });
  it("a veszélyes elöl, a helyiség megnevezve", () => {
    const l = N.activeNotifications(hass({ ...QUIET, [E.lowBatteries]: "2", [E.waterLeak]: "on", [E.waterLeakLaundry]: "on", [E.waterLeakBath]: "on" }), now);
    assert.deepEqual(l.map((x) => [x.id, x.level]), [["water", "crit"], ["battery", "warn"]]); assert.equal(l[0].text, "Mosókonyha és Földszinti fürdő");
  });
  it("a hulladék nyugtázásig látszik", () => { assert.deepEqual(ids({ [E.trashCommunal]: "Holnap" }), ["communal"]); assert.deepEqual(ids({ [E.trashCommunal]: "Holnap", [E.trashCommunalAck]: "on" }), []); });
  it("a megjelenés ideje a HA feljegyzéséből", () => {
    const l = N.activeNotifications(hass({ ...QUIET, [E.heatingFault]: ["on", { hibak: ["a", "b"] }], [E.notificationTimes]: ["x", { unit_5: iso(now - HOUR) }] }), now);
    assert.equal(l[0].at, now - HOUR); assert.equal(l[0].text, "a, b");
  });
  it("nem fogadott csengetés: a felvétel és a nyugtázás", () => {
    const [n] = N.activeNotifications(hass({ ...QUIET, [E.missedRings]: ["2", { lista: [{ id: "1", ido: iso(now - 2 * HOUR) }, { id: "2", ido: iso(now - HOUR) }] }] }), now);
    assert.equal(n.text, "2 csengetés"); assert.equal(n.at, now - HOUR); assert.equal(n.log.camera, "cam_3"); assert.equal(n.ack.entity_id, E.missedRingsAck);
  });
  it("két napja elmaradt mentés", () => { assert.deepEqual(ids({ [E.backupLast]: iso(now - 47 * HOUR) }), []); assert.deepEqual(ids({ [E.backupLast]: iso(now - 49 * HOUR) }), ["backup"]); });
});

describe("biztonsági mentés", () => {
  const st = (o) => B.backupStatus(hass(o), now);
  it("sikertelen: a próba újabb a sikeresnél és régen indult; futó mentésnél nem", () => {
    const o = { [E.backupLast]: iso(now - 26 * HOUR), [E.backupAttempt]: iso(now - 2 * HOUR), [E.backupState]: "idle" };
    assert.equal(st(o).failed, true); assert.equal(st({ ...o, [E.backupState]: "create_backup" }).failed, false); assert.equal(st({ ...o, [E.backupAttempt]: iso(now - 0.5 * HOUR) }).failed, false);
    assert.equal(st({ ...o, [E.backupAttempt]: iso(now - 26.1 * HOUR) }).failed, false);
  });
  it("adat nélkül nem figyelmeztet", () => { const s = st({}); assert.equal(s.known, false); assert.equal(s.late, false); assert.equal(s.failed, false); });
  it("méret", () => { assert.equal(B.sizeText(st({ [E.backupSize]: "1180" }).sizeMb), "1,2 GB"); assert.equal(B.sizeText(350), "350 MB"); assert.equal(B.sizeText(null), ""); });
});

// (szigorú típusok): a hibás vagy hiányzó HA-adatra ugyanaz az eredmény, mint korábban
describe("hibás HA-adat", () => {
  it("csengetés: üres lista, hiányzó idő vagy nem lista – az idő ismeretlen (null), a sor megmarad", () => {
    for (const attrs of [{ lista: [] }, { lista: [null] }, { lista: [{ id: "1" }] }, { lista: "x" }, {}]) {
      const [n] = N.activeNotifications(hass({ ...QUIET, [E.missedRings]: ["1", attrs] }), now);
      assert.equal(n.id, "ring"); assert.equal(n.at, null);
    }
  });
  it("hiányzó vagy hibás időbélyeg-szenzor: az idő null", () => {
    const l = N.activeNotifications(hass({ ...QUIET, [E.lowBatteries]: "1", [E.notificationTimes]: ["x", { merulo: "nem dátum" }] }), now);
    assert.equal(l[0].at, null);
    assert.equal(N.activeNotifications(hass({ ...QUIET, [E.lowBatteries]: "1" }), now)[0].at, null);
  });
  it("mentés: hiányzó érzékelők – nincs adat, nincs hiba", () => {
    assert.deepEqual(B.backupStatus(hass({}), now), { known: false, last: null, next: null, sizeMb: null, running: false, late: false, failed: false });
  });
});
