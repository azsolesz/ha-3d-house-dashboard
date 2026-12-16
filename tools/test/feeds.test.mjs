// Rögzítő teszt: az élő adatforrások – todo-lista (common/todo-feed.js), emlékeztetők és időzítők (common/reminder-feed.js) –, architektúra 3d. A
// közös alap (common/live-feed.js) és a napi feladatok saját forrása előtt a régi kódon is lefutott: feliratkozás, első válasz, hiba utáni 15 mp
// visszatartás, leállítás, a lecserélt feliratkozás késői üzenete, az időzítők újrakérése. Kitalált adatokkal.
import { load, fixedClock } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { TodoFeed } = await load("common/todo-feed.js");
const { ReminderFeed } = await load("common/reminder-feed.js");

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const quiet = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };

// hamis hass: a feliratkozások kézzel vezérelve (ok / fail), a leiratkozások számolva
function fakeHass(states = {}) {
  const subs = [], unsubbed = [];
  const h = {
    states: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, { state: v, attributes: {} }])),
    connection: {
      subscribeMessage(cb, msg) {
        let ok, fail;
        const p = new Promise((res, rej) => { ok = res; fail = rej; });
        const s = { cb, msg, ok: () => ok(() => unsubbed.push(msg.entity_id)), fail: (e) => fail(e) };
        subs.push(s);
        return p;
      },
    },
  };
  return { h, subs, unsubbed };
}
const item = (uid, summary, extra = {}) => ({ uid, summary, status: "needs_action", ...extra });

test("TodoFeed: listánként egy feliratkozás, első válasz jelölve, hiányzó lista később", async () => {
  const got = [];
  const f = new TodoFeed({ lists: ["todo.a", null, "todo.b", "todo.a"], onItems: (id, items, first) => got.push([id, items.length, first]) });
  assert.deepEqual(f.lists, ["todo.a", "todo.b"]);
  const { h, subs } = fakeHass({ "todo.a": "1" });
  f.setHass(h); // indítás előtt nem iratkozik fel
  assert.equal(subs.length, 0);
  f.start(h);
  assert.deepEqual(subs.map((s) => s.msg), [{ type: "todo/item/subscribe", entity_id: "todo.a" }]);
  f.setHass(h); assert.equal(subs.length, 1); // újabb hass: nincs új feliratkozás
  subs[0].ok(); await settle();
  assert.equal(f.loaded("todo.a"), false);
  subs[0].cb({ items: [item("1", "x"), item("2", "y")] });
  subs[0].cb({ items: "nem lista" });
  assert.equal(f.loaded("todo.a"), true);
  h.states["todo.b"] = { state: "0", attributes: {} };
  f.setHass(h);
  assert.equal(subs.length, 2);
  subs[1].cb(undefined);
  assert.deepEqual(got, [["todo.a", 2, true], ["todo.a", 0, false], ["todo.b", 0, true]]);
});

test("TodoFeed: sikertelen feliratkozás után 15 mp visszatartás; a leállítás leiratkozik, a késői üzenet nem számít", async () => {
  let restore = fixedClock("2026-12-15T10:00:00Z");
  try {
    const got = [];
    const f = new TodoFeed({ lists: ["todo.a"], label: "a próbalista", onItems: (id, items) => got.push(items.length) });
    const { h, subs, unsubbed } = fakeHass({ "todo.a": "1" });
    f.start(h);
    await quiet(async () => { subs[0].fail(new Error("nincs")); await settle(); });
    f.setHass(h);
    assert.equal(subs.length, 1); // visszatartás
    restore(); restore = fixedClock("2026-12-15T10:00:14Z");
    f.setHass(h); assert.equal(subs.length, 1);
    restore(); restore = fixedClock("2026-12-15T10:00:16Z");
    f.setHass(h); assert.equal(subs.length, 2);
    subs[1].ok(); await settle();
    subs[0].cb({ items: [item("x", "régi")] }); // a régi (elbukott) feliratkozás üzenete
    subs[1].cb({ items: [item("1", "a")] });
    f.stop(); await settle();
    assert.deepEqual(unsubbed, ["todo.a"]);
    subs[1].cb({ items: [item("1", "a"), item("2", "b")] }); // leállítás után
    assert.deepEqual(got, [1]);
    // újraindítás: új feliratkozás
    f.start(h); assert.equal(subs.length, 3);
    // kapcsolat nélküli hass: semmi
    const g = new TodoFeed({ lists: ["todo.a"], onItems: () => {} });
    g.start({ states: { "todo.a": { state: "1", attributes: {} } } });
  } finally { restore(); }
});

// időzítős hass: a get_timers válasza kézzel
function timerHass(state, timers) {
  const calls = [];
  const h = {
    states: { "timer_list.t": { state, attributes: {} }, "todo.r": { state: "0", attributes: {} } },
    connection: { subscribeMessage: () => new Promise(() => {}) },
    callService: (...a) => { calls.push(a); return Promise.resolve({ response: { "timer_list.t": { timers: timers() } } }); },
  };
  return { h, calls };
}
const timer = (id, ms) => ({ timer_id: id, name: id, status: "active", total_duration: "00:10:00", finishes_at: new Date(Date.now() + ms).toISOString() });

test("ReminderFeed: emlékeztetők a listából, időzítők újrakérése állapotváltáskor és futó időzítőnél 30 mp-enként", async () => {
  let restore = fixedClock("2026-12-15T10:00:00Z");
  try {
    let n = 0, list = [timer("a", 60000)];
    const f = new ReminderFeed({ reminders: "todo.r", timers: "timer_list.t", onChange: () => n++ });
    const { h, calls } = timerHass("1", () => list);
    f.setHass(h); assert.equal(calls.length, 0); // indítás előtt semmi
    f.start(h); await settle();
    assert.deepEqual(calls[0].slice(0, 3), ["timer_list", "get_timers", { entity_id: "timer_list.t", status: ["active", "paused"] }]);
    assert.equal(f.timers.length, 1); assert.equal(n, 1);
    f.setHass(h); await settle(); assert.equal(calls.length, 1); // ugyanaz az állapot, 30 mp-en belül
    restore(); restore = fixedClock("2026-12-15T10:00:31Z");
    f.setHass(h); await settle(); assert.equal(calls.length, 2); // futó időzítő: 30 mp után újra
    assert.equal(n, 1); // ugyanaz a lista: nincs változásjelzés
    list = [];
    h.states["timer_list.t"] = { state: "0", attributes: {} };
    f.setHass(h); await settle(); assert.equal(calls.length, 3); assert.equal(f.timers.length, 0); assert.equal(n, 2);
    restore(); restore = fixedClock("2026-12-15T10:02:00Z");
    f.setHass(h); await settle(); assert.equal(calls.length, 3); // nincs futó és üres a lista: nem kérdez
    h.states["timer_list.t"] = { state: "unavailable", attributes: {} };
    f.setHass(h); await settle(); assert.equal(calls.length, 3);
    // a leállítás után érkező válasz nem számít
    h.states["timer_list.t"] = { state: "2", attributes: {} };
    list = [timer("b", 1000), timer("c", 2000)];
    const pending = f.loadTimers(h.states["timer_list.t"]);
    f.stop(); await pending; await settle();
    assert.equal(f.timers.length, 0);
    assert.equal(f.loaded, false);
  } finally { restore(); }
});

test("ReminderFeed: az első lista mindig jelez (üres is), utána csak a változás; loaded", async () => {
  let n = 0;
  const subs = [];
  const h = { states: { "todo.r": { state: "0", attributes: {} } }, connection: { subscribeMessage: (cb) => { subs.push(cb); return Promise.resolve(() => {}); } } };
  const f = new ReminderFeed({ reminders: "todo.r", onChange: () => n++ });
  f.start(h);
  subs[0]({ items: [] });
  assert.equal(f.loaded, true); assert.equal(n, 1);
  subs[0]({ items: [] }); assert.equal(n, 1);
  subs[0]({ items: [item("1", "Gyógyszer", { due: "2026-12-15T18:00:00+01:00" })] });
  assert.equal(n, 2); assert.equal(f.reminders[0].text, "Gyógyszer");
});

// ---- 3d: a napi feladatok saját adatforrása (common/task-feed.js) és a közös alap ---------------------------------------------
const { TaskFeed } = await load("common/task-feed.js");
const { LiveFeed } = await load("common/live-feed.js");

test("LiveFeed: a hass indítás előtt csak tárolódik; indítás / leállítás a leszármazottnak", () => {
  const log = [];
  class F extends LiveFeed { _update(h) { log.push(["update", h.n]); } _stopped() { log.push(["stopped"]); } }
  const f = new F();
  f.setHass({ n: 1 }); assert.equal(f.running, false);
  f.start(); assert.equal(f.running, true);
  f.setHass({ n: 2 });
  f.stop(); f.setHass({ n: 3 });
  f.start({ n: 4 });
  assert.deepEqual(log, [["update", 2], ["stopped"], ["update", 4]]);
});

test("TaskFeed: a naptárak feladatai sorrendben, a naptár-beállítással; pipálás, helyi váltás visszaállással, felvétel", async () => {
  const cals = [{ entity: "calendar.a", name: "Minta Ádám", tasks: "todo.a" }, { entity: "calendar.b", name: "Minta Éva", tasks: "todo.b" }, { entity: "calendar.c" }];
  const { h, subs } = fakeHass({ "todo.a": "1", "todo.b": "1" });
  const calls = [];
  let fail = false;
  h.callService = (...a) => { calls.push(a); return fail ? Promise.reject(new Error("nem")) : Promise.resolve(); };
  let changes = 0;
  const f = new TaskFeed({ calendars: cals, onChange: () => changes++ });
  f.start(h);
  assert.deepEqual(subs.map((s) => s.msg.entity_id), ["todo.a", "todo.b"]);
  subs[1].cb({ items: [item("b1", "Bevásárlás", { due: "2026-12-15" })] });
  subs[0].cb({ items: [item("a1", "Fűnyírás"), item("a2", "Posta", { status: "completed" })] });
  assert.equal(changes, 2);
  const all = f.tasks(cals);
  assert.deepEqual(all.map((t) => [t.uid, t.cal.name, t.done]), [["a1", "Minta Ádám", false], ["a2", "Minta Ádám", true], ["b1", "Minta Éva", false]]);
  assert.deepEqual(f.tasks([cals[1]]).map((t) => t.uid), ["b1"]);
  assert.equal(await f.setDone(all[0], true), true);
  assert.deepEqual(calls[0].slice(0, 3), ["todo", "update_item", { entity_id: "todo.a", item: "a1", status: "completed" }]);
  // helyi váltás: azonnal látszik, hibánál visszaáll
  const p = f.flipDone(all[0], true);
  assert.equal(f.tasks(cals)[0].done, true);
  assert.equal(await p, true);
  fail = true;
  const q = await quiet(async () => { const r = f.flipDone(all[1], false); assert.equal(f.tasks(cals)[1].done, false); return r; });
  assert.equal(q, false);
  assert.equal(f.tasks(cals)[1].done, true);
  assert.equal(f.flipDone({ ...all[0], uid: "nincs" }, true), null);
  fail = false;
  assert.equal(await f.add("todo.b", "Ablakpucolás", new Date(2026, 11, 20)), true);
  assert.deepEqual(calls.at(-1).slice(0, 3), ["todo", "add_item", { entity_id: "todo.b", item: "Ablakpucolás", due_date: "2026-12-20" }]);
  f.stop();
});
