// Rögzítő teszt: a kameranapló adatkezelése (house-view/camera-log.js nyilvános felülete: fetch, refreshBadges, isSeen, markSeen, unseenCount)
// –, architektúra 3e. Az adat / nézet / vezérlés szétválasztása előtt a régi kódon is lefutott: a Frigate-kérések paraméterei (lapozás, a
// frissítő lekérés kezdete, a nyitva maradt események), a percenkénti korlát, a megtartott 3 időszak, a megnézettség (Frigate review és helyi
// tároló), a nem fogadott csengetés nyugtázása, a jelvény darabszáma. Kitalált események.
import { load, fixedClock } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { CameraLog } = await load("house-view/camera-log.js");

const CAM = { id: "cam_3", frigate: "cam_3", name: "Kaputelefon" };
const T = (hhmm, day = "2026-12-15") => Date.parse(`${day}T${hhmm}:00+01:00`) / 1000;
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };

// hamis Frigate a hass websocketjén: események, review-elemek, a kérések listája
function frigate({ events = [], reviews = [], asText = false } = {}) {
  const msgs = [];
  const hass = {
    states: {},
    callWS: async (m) => {
      msgs.push(m);
      if (m.type === "frigate/events/get") {
        const out = events.filter((e) => e.start_time >= m.after && e.start_time <= m.before && (!m.labels || m.labels.includes(e.label)))
          .sort((x, y) => y.start_time - x.start_time).slice(0, m.limit);
        return asText ? JSON.stringify(out) : out;
      }
      if (m.type === "frigate/reviews/get") return reviews.filter((r) => r.seen === m.reviewed).map((r) => ({ id: r.id, data: { detections: r.ids } }));
      if (m.type === "frigate/reviews/viewed") return null;
      throw new Error("ismeretlen: " + m.type);
    },
  };
  return { hass, msgs, events };
}
function host(hass, { openRange = null } = {}) {
  const h = { updates: 0, calls: [] };
  return Object.assign(h, {
    hass: () => hass, config: () => ({ cam_log: {} }), update: () => { h.updates++; },
    callService: (...a) => { h.calls.push(a); return Promise.resolve(true); },
    popups: { layer: () => ({ querySelector: () => (openRange ? { _range: openRange } : null) }) },
  });
}
const ev = (id, label, start, extra = {}) => ({ id, camera: "cam_3", label, start_time: start, end_time: start + 20, zones: ["kapu_elott"], ...extra });

test("lekérés: az éjszaka eseményei, a review-k két kérésben, a jelvény darabszáma (utca, ugatás, saját autó nélkül)", async () => {
  localStorage.removeItem("haz-render-card:logseen");
  const restore = fixedClock("2026-12-15T06:00:00+01:00");
  try {
    const F = frigate({ asText: true, events: [
      ev("e1", "person", T("22:00", "2026-12-14")), ev("e2", "car", T("23:00", "2026-12-14"), { zones: ["kaputelefon_utca"] }),
      ev("e3", "bark", T("01:00")), ev("e4", "person", T("02:00")), ev("e5", "dog", T("03:00")),
      ev("old", "person", T("19:00", "2026-12-14")), ev("x", "person", T("04:00"), { camera: "elso" })] },
    );
    const reviews = [{ id: "r1", seen: false, ids: ["e1"] }, { id: "r2", seen: true, ids: ["e4"] }];
    F.hass.callWS = ((orig) => async (m) => (m.type === "frigate/reviews/get" ? (F.msgs.push(m), reviews.filter((r) => r.seen === m.reviewed).map((r) => ({ id: r.id, data: { detections: r.ids } }))) : orig(m)))(F.hass.callWS);
    const H = host(F.hass), log = new CameraLog(H);
    assert.deepEqual(log.config(), { instance: "frigate", range: "night", street: false });
    await log.fetch("night");
    const a = T("20:00", "2026-12-14"), b = T("06:00");
    const evq = F.msgs.filter((m) => m.type === "frigate/events/get"), rq = F.msgs.filter((m) => m.type === "frigate/reviews/get");
    assert.equal(evq.length, 1);
    assert.deepEqual({ ...evq[0], cameras: undefined }, { type: "frigate/events/get", instance_id: "frigate", cameras: undefined, after: a, before: b, limit: 1000 });
    assert.ok(evq[0].cameras.includes("cam_3"));
    assert.deepEqual(rq.map((m) => [m.reviewed, m.after, m.before, m.limit]), [[true, a - 600, b, 20000], [false, a - 600, b, 20000]]);
    assert.equal(H.updates, 1);
    assert.equal(log.isSeen("e4"), true); assert.equal(log.isSeen("e1"), false);
    assert.deepEqual(log.unseenCount(CAM), { n: 2, person: true, alarm: false }); // e1 (személy), e5 (kutya); e2 utca, e3 ugatás, e4 megnézve
    // percen belül nem kér újra
    await log.fetch("night");
    assert.equal(F.msgs.filter((m) => m.type === "frigate/events/get").length, 1);
  } finally { restore(); }
});

test("lapozás: 1000-esével visszafelé; frissítés: az előző lekérés óta (15 perc ráhagyással), a nyitva maradt eseménytől", async () => {
  let restore = fixedClock("2026-12-15T06:00:00+01:00");
  try {
    const events = [];
    for (let i = 0; i < 1500; i++) events.push(ev(`p${i}`, "person", T("21:00", "2026-12-14") + i * 20, { end_time: T("21:00", "2026-12-14") + i * 20 + 5 }));
    events.push(ev("open", "car", T("05:30"), { end_time: null })); // nyitva maradt esemény (vége még nincs)
    const F = frigate({ events });
    const log = new CameraLog(host(F.hass));
    await log.fetch("night");
    const pages = F.msgs.filter((m) => m.type === "frigate/events/get");
    assert.deepEqual(pages.map((m) => m.before), [T("06:00"), Math.ceil(events[501].start_time)]);
    assert.equal(log.unseenCount(CAM).n, 1501);
    restore(); restore = fixedClock("2026-12-15T06:10:00+01:00");
    await log.fetch("night", true);
    const last = F.msgs.filter((m) => m.type === "frigate/events/get").at(-1);
    assert.equal(last.after, T("05:30"));
    assert.equal(last.before, T("06:10"));
    // a nyitott esemény lezárult: a következő frissítés az előző lekérés előtt 15 perccel indul
    events.at(-1).end_time = T("05:31");
    restore(); restore = fixedClock("2026-12-15T06:20:00+01:00");
    await log.fetch("night", true);
    restore(); restore = fixedClock("2026-12-15T06:30:00+01:00");
    await log.fetch("night", true);
    assert.equal(F.msgs.filter((m) => m.type === "frigate/events/get").at(-1).after, T("06:20") - 900);
    assert.equal(log.unseenCount(CAM).n, 1501);
  } finally { restore(); }
});

test("legfeljebb 3 időszak marad meg (az éjszaka és a nyitott ablaké mindig); a kiesett újra teljesen töltődik", async () => {
  let restore = fixedClock("2026-12-15T12:00:00+01:00");
  try {
    const F = frigate({ events: [ev("m1", "person", T("09:00"))] });
    const log = new CameraLog(host(F.hass, { openRange: "today" }));
    for (const k of ["night", "today", "12", "24"]) await log.fetch(k, true);
    const afterOf = async (k) => { await log.fetch(k, true); return F.msgs.filter((m) => m.type === "frigate/events/get").at(-1).after; };
    restore(); restore = fixedClock("2026-12-15T12:05:00+01:00");
    // a "12" kiesett (a nyitott ablaké – „today” – és az éjszaka marad, mellette a legutóbbi: „24”) → teljes időszak
    assert.equal(await afterOf("12"), T("00:05"));
    assert.equal(await afterOf("today"), T("12:00") - 900); // megmaradt → frissítő lekérés
  } finally { restore(); }
});

test("megnézettnek jelölés: Frigate review, helyi tároló, a nem fogadott csengetés nyugtázása; a tárolóból átvesz", async () => {
  localStorage.removeItem("haz-render-card:logseen");
  const restore = fixedClock("2026-12-15T06:00:00+01:00");
  try {
    const F = frigate({ events: [ev("e1", "person", T("22:00", "2026-12-14")), ev("e2", "person", T("23:30", "2026-12-14"))] });
    F.hass.callWS = ((orig) => async (m) => (m.type === "frigate/reviews/get" ? (F.msgs.push(m), m.reviewed ? [] : [{ id: "r1", data: { detections: ["e1"] } }]) : orig(m)))(F.hass.callWS);
    F.hass.states["sensor.missed_rings"] = { state: "1", attributes: { lista: [{ id: "e1" }] } };
    const H = host(F.hass), log = new CameraLog(H);
    await log.fetch("night");
    assert.equal(log.unseenCount(CAM).n, 2);
    log.markSeen(["e1"]);
    await settle();
    assert.deepEqual(F.msgs.filter((m) => m.type === "frigate/reviews/viewed"), [{ type: "frigate/reviews/viewed", instance_id: "frigate", ids: ["r1"], viewed: true }]);
    assert.deepEqual(JSON.parse(localStorage.getItem("haz-render-card:logseen")), ["e1"]);
    assert.deepEqual(H.calls, [["input_button", "press", { entity_id: "input_button.missed_rings_ack" }]]);
    assert.equal(log.isSeen("e1"), true);
    assert.equal(log.unseenCount(CAM).n, 1);
    log.markSeen(["e1"]); await settle();
    assert.equal(F.msgs.filter((m) => m.type === "frigate/reviews/viewed").length, 1); // már megnézett review: nincs új kérés
    // egy másik eszköz / szint jelölése a tárolóban: átveszi
    localStorage.setItem("haz-render-card:logseen", JSON.stringify(["e1", "e2"]));
    assert.equal(log.unseenCount(CAM).n, 0);
    // sérült tároló: nem áll le
    localStorage.setItem("haz-render-card:logseen", "{rossz");
    const fresh = new CameraLog(host(F.hass));
    fresh.markSeen(["zz"]);
    assert.deepEqual(JSON.parse(localStorage.getItem("haz-render-card:logseen")), ["zz"]);
  } finally { restore(); localStorage.removeItem("haz-render-card:logseen"); }
});

test("jelvények: 5 percenként az éjszaka és a 24 óra veszélyt jelző hangjai; hiba: üres napló", async () => {
  localStorage.removeItem("haz-render-card:logseen");
  let restore = fixedClock("2026-12-15T15:00:00+01:00");
  try {
    const F = frigate({ events: [ev("s1", "smoke_detector", T("10:00")), ev("s2", "smoke_detector", T("10:00"), { camera: "elso" })] });
    const H = host(F.hass), log = new CameraLog(H);
    log.refreshBadges(); await settle();
    const alarmQ = F.msgs.find((m) => m.labels);
    assert.deepEqual(alarmQ.labels, ["smoke_detector", "fire_alarm", "shatter"]);
    assert.equal(alarmQ.after, T("15:00") - 86400);
    assert.deepEqual(log.unseenCount(CAM), { n: 1, person: false, alarm: true });
    const n = F.msgs.length;
    log.refreshBadges(); await settle();
    assert.equal(F.msgs.length, n); // 5 percen belül nem
    restore(); restore = fixedClock("2026-12-15T15:06:00+01:00");
    log.refreshBadges(); await settle();
    assert.ok(F.msgs.length > n);
    // websocket nélkül nem kér; hibás válasznál a napló üres, a kártya nem áll le
    const quietWarn = console.warn; console.warn = () => {};
    try {
      const bad = new CameraLog(host({ states: {}, callWS: () => Promise.reject(new Error("nincs Frigate")) }));
      await bad.fetch("night");
      assert.deepEqual(bad.unseenCount(CAM), { n: 0, person: false, alarm: false });
    } finally { console.warn = quietWarn; }
    const none = new CameraLog(host({ states: {} }));
    await none.fetch("night");
    // kikapcsolt napló
    const off = new CameraLog({ ...host(F.hass), config: () => ({ cam_log: false }) });
    assert.equal(off.config(), null);
  } finally { restore(); }
});
