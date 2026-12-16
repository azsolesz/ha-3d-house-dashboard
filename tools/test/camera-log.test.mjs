// Karakterizációs teszt: house-view/camera-log.js (CameraLog, önálló rész) – a böngésző nélkül ellenőrizhető része: beállítás, lekérés
// (kitalált Frigate-válasszal), megnézettség (helyben és a Frigate review-n át), az olvasatlanok száma, a kívülről kért esemény. A DOM-os
// részt (az ablakot) a funkcionális böngészős tesztek fedik le.
import "./environment.mjs";
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { load, fixedClock } from "./environment.mjs";

const { CameraLog } = await load("house-view/camera-log.js");
const { CAMS } = await load("common/data.js");

const NOW = "2026-11-30T05:00:00+01:00", nowS = Date.parse(NOW) / 1000;
const cam = Object.values(CAMS).flat().find((c) => c.frigate); // az első Frigate-kamera (a valódi házmodellből)

// kitalált ház: csak a host felület; a hívásokat feljegyzi
function makeHost({ config = {}, events = [], reviewed = [], unreviewed = [], states = {} } = {}) {
  const calls = { ws: [], svc: [], update: 0 };
  const hass = {
    states,
    callWS: async (m) => {
      calls.ws.push(m);
      if (m.type === "frigate/events/get") return JSON.stringify([...events].sort((x, y) => y.start_time - x.start_time).filter((e) => e.start_time >= m.after && e.start_time < m.before && (!m.labels || m.labels.includes(e.label))).slice(0, m.limit)); // az integráció nyers JSON-szöveget ad
      if (m.type === "frigate/reviews/get") return m.reviewed ? reviewed : unreviewed;
      return {};
    },
  };
  const host = {
    hass: () => hass, config: () => config, layer: () => null, update: () => { calls.update++; },
    openPopup() {}, setOpenPopup() {}, callService: (d, s, data) => calls.svc.push([d, s, data]),
    closePopup() {}, morphOut() {}, morphIn() {}, headerHtml: () => "", freeWidth: () => 0, armIdleClose() {}, place() {}, segLens() {}, segLensHtml: "",
  };
  return { host, calls };
}
const ev = (id, mins, extra = {}) => ({ id, camera: cam.frigate, label: "person", start_time: nowS - mins * 60, end_time: nowS - mins * 60 + 20, zones: ["udvar"], ...extra }); // zóna nélkül / csak utcai zónában „utcai” (logStreet) – a jelvény nem számolja

describe("CameraLog.config", () => {
  it("alapértékek", () => assert.deepEqual(new CameraLog(makeHost().host).config(), { instance: "frigate", range: "night", street: false }));
  it("a beállítás felülírja", () => assert.equal(new CameraLog(makeHost({ config: { cam_log: { instance: "x" } } }).host).config().instance, "x"));
  it("cam_log: false → nincs napló", () => assert.equal(new CameraLog(makeHost({ config: { cam_log: false } }).host).config(), null));
});

describe("CameraLog.fetch + unseenCount", () => {
  let restore;
  beforeEach(() => { localStorage.removeItem("haz-render-card:logseen"); restore?.(); restore = fixedClock(NOW); });

  it("lekéri az eseményeket és a review-kat, majd újrarajzolást kér", async () => {
    const { host, calls } = makeHost({ events: [ev("a", 30)] });
    const log = new CameraLog(host);
    await log.fetch("night");
    assert.deepEqual(calls.ws.map((m) => m.type), ["frigate/events/get", "frigate/reviews/get", "frigate/reviews/get"]);
    assert.equal(calls.update, 1);
    restore();
  });
  it("percen belül nem kér újra (force nélkül)", async () => {
    const { host, calls } = makeHost();
    const log = new CameraLog(host);
    await log.fetch("night"); await log.fetch("night");
    assert.equal(calls.ws.filter((m) => m.type === "frigate/events/get").length, 1);
    restore();
  });
  it("az olvasatlanok: csoportonként egy, a megnézett nem számít", async () => {
    const { host } = makeHost({ events: [ev("a", 120), ev("b", 60, { label: "car" })], reviewed: [{ id: "r1", data: { detections: ["b"] } }] });
    const log = new CameraLog(host);
    await log.fetch("night");
    assert.deepEqual(log.unseenCount(cam), { n: 1, person: true, alarm: false });
    assert.equal(log.isSeen("b"), true);
    assert.equal(log.isSeen("a"), false);
    restore();
  });
  it("cam_log: false → nincs lekérés", async () => {
    const { host, calls } = makeHost({ config: { cam_log: false } });
    await new CameraLog(host).fetch("night");
    assert.equal(calls.ws.length, 0);
    restore();
  });
  it("refreshBadges: 5 percen belül nem kér újra", async () => {
    const { host, calls } = makeHost();
    const log = new CameraLog(host);
    log.refreshBadges(); await new Promise((r) => setTimeout(r, 0));
    log.refreshBadges(); await new Promise((r) => setTimeout(r, 0));
    assert.equal(calls.ws.filter((m) => m.type === "frigate/events/get" && !m.labels).length, 1);
    assert.equal(calls.ws.filter((m) => m.type === "frigate/events/get" && m.labels).length, 1); // a veszélyt jelző hangok
    restore();
  });
  it("lapoz: minden esemény megjön, akkor is, ha több, mint egy lapnyi", async () => {
    const events = Array.from({ length: 2300 }, (_, i) => ev(`e${i}`, 60 + i * 2));
    const { host, calls } = makeHost({ events });
    const log = new CameraLog(host);
    await log.fetch("168");
    assert.equal(log._data.events("168").length, 2300);
    assert.equal(calls.ws.filter((m) => m.type === "frigate/events/get").length, 3);
    restore();
  });
  it("frissítéskor csak az újakat kéri; a közben lezárult esemény és az új is bekerül", async () => {
    const events = [ev("régi", 300), ev("nyitott", 60, { end_time: null }), ev("friss", 5)];
    const { host, calls } = makeHost({ events });
    const log = new CameraLog(host);
    await log.fetch("24");
    events[1].end_time = nowS - 10; events[1].data = { recognized_license_plate: "ABC123" }; events.push(ev("új", 1));
    await log.fetch("24", true);
    const last = calls.ws.filter((m) => m.type === "frigate/events/get").at(-1);
    assert.equal(last.after, nowS - 3600); // a még tartó esemény kezdetétől
    const d = log._data.events("24"); // (3e): az adat a camera-log-data.js-ben
    assert.deepEqual(d.map((e) => e.id), ["régi", "nyitott", "friss", "új"]);
    assert.equal(d[1].end_time, nowS - 10); assert.equal(d[1].plate, "ABC123");
    restore();
  });
  it("jelvény: az ugatás és a saját autó nem számít, a veszélyt jelző hang nappalról is", async () => {
    const events = [ev("u", 30, { label: "bark", zones: [] }), ev("s", 40, { label: "car", sub_label: "Saját autó" }), ev("f", 14 * 60, { label: "smoke_detector", zones: [] })];
    const { host } = makeHost({ events });
    const log = new CameraLog(host);
    log.refreshBadges(); for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(log.unseenCount(cam), { n: 1, person: false, alarm: true });
    log.markSeen(["f"]);
    assert.deepEqual(log.unseenCount(cam), { n: 0, person: false, alarm: false });
    restore();
  });
});

describe("CameraLog.markSeen", () => {
  let restore;
  beforeEach(() => { localStorage.removeItem("haz-render-card:logseen"); restore?.(); restore = fixedClock(NOW); });

  it("helyben megjegyzi (localStorage) és a Frigate-ben megnézettnek jelöli a review-t", async () => {
    const { host, calls } = makeHost({ events: [ev("a", 30)], unreviewed: [{ id: "r9", data: { detections: ["a"] } }] });
    const log = new CameraLog(host);
    await log.fetch("night");
    log.markSeen(["a"]);
    await new Promise((r) => setTimeout(r, 0)); // a Frigate-hívás (callWS) egy mikrofeladattal később indul
    assert.equal(log.isSeen("a"), true);
    assert.deepEqual(JSON.parse(localStorage.getItem("haz-render-card:logseen")), ["a"]);
    const v = calls.ws.find((m) => m.type === "frigate/reviews/viewed");
    assert.deepEqual(v.ids, ["r9"]);
    restore();
  });
  it("a nem fogadott csengetések listája: ha minden eleme megnézett, nyugtáz", () => {
    const states = { "sensor.missed_rings": { attributes: { lista: [{ id: "x1" }, { id: "x2" }] } } };
    const { host, calls } = makeHost({ states });
    const log = new CameraLog(host);
    log.markSeen(["x1"]);
    assert.equal(calls.svc.length, 0); // az x2 még nincs megnézve
    log.markSeen(["x2"]);
    assert.deepEqual(calls.svc, [["input_button", "press", { entity_id: "input_button.missed_rings_ack" }]]);
    restore();
  });
});
