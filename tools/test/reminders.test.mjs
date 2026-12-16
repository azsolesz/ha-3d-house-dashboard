// Egységteszt: common/domain/reminders.js és day-text.js. Kitalált adatokkal.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const R = await load("common/domain/reminders.js"), D = await load("common/domain/day-text.js");
const MIN = 60e3, at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), now = at(14, 15, 0); // 2026. dec. 14. 15:00
const iso = (ms) => new Date(ms).toISOString();
const item = (uid, ms, x = {}) => ({ uid, summary: `Tétel ${uid}`, status: "needs_action", due: iso(ms), ...x });
const timer = (id, left, x = {}) => ({ timer_id: id, name: null, status: "active", created_duration: 600, total_duration: 600, finishes_at: iso(now + left), paused_remaining: null, ...x });

describe("időpont szövege", () => {
  it("ma / holnap / tegnap / dátum", () => {
    assert.equal(D.dayTimeText(at(14, 17), now), "ma 17:00");
    assert.equal(D.dayTimeText(at(15, 8), now), "holnap 08:00");
    assert.equal(D.dayTimeText(at(13, 9, 5), now), "tegnap 09:05");
    assert.equal(D.dayTimeText(at(20, 8), now), "dec. 20. 08:00");
    assert.equal(D.dayTimeText(NaN, now), "");
  });
});

describe("emlékeztetők beolvasása", () => {
  it("idő szerint; a kész, a határidő nélküli és a nap pontosságú kimarad", () => {
    const l = R.readReminders([item("b", at(14, 18)), item("a", at(14, 16)), item("k", at(14, 17), { status: "completed" }), item("n", 0, { due: null }), item("d", 0, { due: "2026-12-15" })]);
    assert.deepEqual(l.map((x) => x.uid), ["a", "b"]);
    assert.deepEqual(R.readReminders(undefined), []);
  });
  it("a HA helyi idejű, eltolással küldött határidejét is érti", () => assert.equal(R.readReminders([item("a", 0, { due: "2026-12-14T17:30:00+01:00" })])[0].at, at(14, 17, 30)));
});

describe("időzítők", () => {
  it("a lejárt és a leállított kimarad, a leghamarabb lejáró elöl, a szüneteltetett a végén", () => {
    const l = R.readTimers([timer("s", 0, { status: "paused", finishes_at: null, paused_remaining: 90 }), timer("b", 8 * MIN), timer("a", 5 * MIN, { name: "Tészta" }),
      timer("f", 0, { status: "finished" }), timer("c", 0, { status: "cancelled", finishes_at: null })]);
    assert.deepEqual(l.map((x) => x.id), ["a", "b", "s"]);
    assert.equal(R.timerLeft(l[0], now), 5 * MIN); assert.equal(R.timerProgress(l[0], now), 50);
    assert.equal(R.timerLeft(l[2], now + MIN), 90e3); // szünetben áll
  });
  it("a lejárt időzítő hátraléka nem negatív", () => assert.equal(R.timerLeft(R.readTimers([timer("a", -5000)])[0], now), 0));
  it("óraszöveg", () => {
    assert.equal(R.clockText(5 * MIN + 7000), "5:07"); assert.equal(R.clockText(65 * MIN + 7000), "1:05:07"); assert.equal(R.clockText(0), "0:00");
    assert.equal(R.chipTime(30e3), "<1 p"); assert.equal(R.chipTime(5 * MIN + 1), "6 p"); assert.equal(R.chipTime(85 * MIN), "1:25 p");
  });
});

describe("a főoldal chipjei", () => {
  it("nincs semmi: nincs chip", () => assert.deepEqual(R.reminderChips([], [], now), []));
  it("a legközelebbi, mellette a többi száma", () => {
    const c = R.reminderChips(R.readReminders([item("a", at(14, 17)), item("b", at(14, 19))]), R.readTimers([timer("x", 6 * MIN, { name: "Tészta" }), timer("y", 9 * MIN)]), now);
    assert.deepEqual(c, [{ kind: "timer", sub: "Tészta", val: "6 p +1", progress: 40 }, { kind: "reminder", sub: "Emlékeztető", val: "17:00 +1", at: at(14, 17) }]);
  });
  it("a hosszú időzítőnév rövidül (a chip szélessége a ház helyéből megy)", () => {
    assert.equal(R.reminderChips([], R.readTimers([timer("x", 6 * MIN, { name: "Sütemény a sütőben lent" })]), now)[0].sub, "Sütemény a sü…");
  });
  it("a 12 óránál távolabbi emlékeztető nem foglal helyet", () => {
    assert.equal(R.reminderChips(R.readReminders([item("a", at(15, 3, 1))]), [], now).length, 0);
    assert.equal(R.reminderChips(R.readReminders([item("a", at(15, 3))]), [], now).length, 1);
  });
});

describe("összegzés az értesítések ablakában", () => {
  it("darabszám, a következő ideje és a futó időzítők", () => {
    const rs = R.readReminders([item("a", at(14, 17)), item("b", at(15, 8))]), ts = R.readTimers([timer("x", 6 * MIN)]);
    assert.equal(R.remindersSummary(rs, ts, true, now), "2 emlékeztető · a következő ma 17:00 · 1 időzítő fut");
    assert.equal(R.remindersSummary(rs.slice(1), [], true, now), "holnap 08:00");
  });
  it("üres lista: felvételre hív, de csak ha a lista már megjött", () => {
    assert.equal(R.remindersSummary([], [], true, now), "Nincs felvéve · koppints új felvételéhez"); assert.equal(R.remindersSummary([], [], false, now), "");
  });
});

describe("új emlékeztető", () => {
  it("este 6 után nincs „Ma 18:00” gomb", () => {
    assert.ok(R.quickTimes(now).some((q) => q.key === "eve")); assert.ok(!R.quickTimes(at(14, 18, 30)).some((q) => q.key === "eve"));
    assert.equal(R.quickTimes(now).find((q) => q.key === "tom").at, at(15, 8));
  });
  it("a HA-nak küldött alakok", () => {
    assert.equal(R.dueStamp(at(14, 8, 5)), "2026-12-14 08:05:00"); assert.equal(R.inputStamp(at(14, 8, 5)), "2026-12-14T08:05");
    assert.equal(R.durationStamp(65 * MIN + 7000), "01:05:07"); assert.equal(R.durationStamp(0), "00:00:01");
  });
});

// (szigorú típusok): a futó és a szüneteltetett időzítő mezői pontosan ugyanazok maradnak
describe("időzítők – a mezők rögzítve", () => {
  it("futó: end a lejárat, left null; szüneteltetett: end null, left a hátralék", () => {
    const [a, s] = R.readTimers([timer("a", 5 * MIN, { name: " Tészta " }), timer("s", 0, { status: "paused", finishes_at: null, paused_remaining: 90, total_duration: null })]);
    assert.deepEqual(a, { id: "a", name: "Tészta", paused: false, end: now + 5 * MIN, left: null, total: 600e3 });
    assert.deepEqual(s, { id: "s", name: "", paused: true, end: null, left: 90e3, total: 600e3 });
  });
  it("hiányzó lejáratú futó időzítő kimarad; a null tétel is", () => {
    assert.deepEqual(R.readTimers([timer("x", 0, { finishes_at: undefined }), null]), []);
  });
});
