// Egységteszt: common/domain/tasks.js. Kitalált adatokkal.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const T = await load("common/domain/tasks.js");
const day = (d) => new Date(2026, 11, d), today = day(15);
const item = (uid, due, x = {}) => ({ uid, summary: `Feladat ${uid}`, status: "needs_action", due, ...x });

describe("a feladat napja", () => {
  it("nap pontosságú és időpontos határidő, helyi nap szerint", () => {
    assert.equal(+T.dayOf("2026-12-16"), +day(16));
    assert.equal(+T.dayOf(new Date(2026, 11, 17, 23, 30).toISOString()), +day(17));
  });
  it("hiányzó vagy hibás határidő: null", () => {
    for (const x of [undefined, null, "", "holnap", 5]) assert.equal(T.dayOf(x), null);
  });
  it("a felvétel napja ÉÉÉÉ-HH-NN alakban", () => {
    assert.equal(T.dayStamp(new Date(2026, 0, 5, 22)), "2026-01-05");
    assert.equal(T.dayStamp(day(15)), "2026-12-15");
  });
});

describe("feladatok beolvasása", () => {
  it("szöveg, leírás, nap, kész; uid nélküli kimarad; üres címnél „Feladat”", () => {
    const l = T.readTasks([item("a", "2026-12-15", { description: " hozz tollat \n" }), item("b", null, { status: "completed", summary: "  " }), { summary: "nincs uid" }, null], "todo.x");
    assert.equal(l.length, 2);
    assert.deepEqual({ ...l[0], day: +l[0].day }, { uid: "a", list: "todo.x", text: "Feladat a", desc: "hozz tollat", day: +today, done: false });
    assert.equal(l[1].text, "Feladat");
    assert.equal(l[1].day, null);
    assert.equal(l[1].done, true);
  });
  it("nem tömb: üres lista", () => assert.deepEqual(T.readTasks(undefined, "todo.x"), []));
});

describe("egy nap feladatai", () => {
  const L = T.readTasks([item("k", "2026-12-15", { status: "completed" }), item("a", "2026-12-15"), item("n", null), item("h", "2026-12-16"), item("m", "2026-12-14")], "todo.x");
  const ids = (l) => l.map((t) => t.uid).join();
  it("főoldal: csak a nyitottak; a határidő nélküli a mai napnál; a tegnapi nem jön át", () => {
    assert.equal(ids(T.tasksOfDay(L, today, today)), "a,n");
    assert.equal(ids(T.tasksOfDay(L, day(16), today)), "h");
    assert.equal(ids(T.tasksOfDay(L, day(14), today)), "m");
  });
  it("havi naptár: a kész is, a végén", () => assert.equal(ids(T.tasksOfDay(L, today, today, true)), "a,n,k"));
  it("a most kipipált (keep) a helyén marad, a főoldalon az eltűnéséig látszik", () => {
    assert.equal(ids(T.tasksOfDay(L, today, today, false, new Set(["k"]))), "k,a,n");
    assert.equal(ids(T.tasksOfDay(L, today, today, true, new Set(["k"]))), "k,a,n");
  });
  it("elmaradt: nyitott és régebbi napú", () => {
    const [m] = T.tasksOfDay(L, day(14), today), [k] = T.tasksOfDay(L, today, today, true).slice(-1), [n] = T.tasksOfDay(L, today, today).slice(-1);
    assert.equal(T.isOverdue(m, today), true);
    assert.equal(T.isOverdue({ ...m, done: true }, today), false);
    assert.equal(T.isOverdue(k, today), false);
    assert.equal(T.isOverdue(n, today), false); // határidő nélküli: soha
  });
});
