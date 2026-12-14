// A PIN ellenőrzésének hármas eredménye: jó (true), hibás (false), nem derült ki (null) – megszakadt kapcsolat nem lehet „Hibás PIN-kód”.
import { load } from "./environment.mjs";
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const { Pages } = await load("dashboard/pages.js");
const { AlarmControl } = await load("dashboard/alarm.js");

const pages = (callService, extra = {}) => {
  const out = { toasts: [], pads: [] };
  const frame = { querySelector: () => ({ querySelector: () => null, classList: { contains: () => false, toggle() {}, remove() {}, add() {} } }), querySelectorAll: () => [] };
  const p = new Pages(/** @type {any} */ ({ hass: () => ({ callService, ...extra }), config: () => ({ pages: [{ id: "b", pin: true }] }), frame: () => frame,
    askPin: (pg, o, page) => out.pads.push(page), showToast: (t) => out.toasts.push(t) }));
  p.toggleMore = () => {};
  return { p, out };
};
const tick = () => new Promise((r) => setImmediate(r));

test("oldal-PIN: a hossz a HA-tól, a kód ellenőrzése jó / hibás", async () => {
  const { p, out } = pages(async (d, s, data) => ({ response: { len: 6, ok: data.code === "123456" } }));
  p.show("b"); await tick(); await tick();
  assert.equal(out.pads[0].len, 6);
  assert.equal(await out.pads[0].verify("123456"), true);
  assert.equal(await out.pads[0].verify("000000"), false);
});
test("oldal-PIN: hibára futó szkript vagy megszakadt kapcsolat → null, nem hibás kód", async () => {
  const { p } = pages(async () => { throw new Error("nincs"); });
  assert.equal(await p._askPin({ code: "1" }), null);
  const { p: q } = pages(() => assert.fail("bontott kapcsolaton nem kérdez"), { connected: false });
  assert.equal(await q._askPin({ code: "1" }), null);
});
test("oldal-PIN: néma HA – ismeretlen hosszal nem nyílik PIN-kérő, szöveg jelzi", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { p, out } = pages(() => new Promise(() => {}));
    p.show("b"); await tick();
    mock.timers.tick(8000); await tick(); await tick();
    assert.equal(out.pads.length, 0);
    assert.equal(out.toasts.length, 1);
  } finally { mock.timers.reset(); }
});

const alarmVerify = async (callService, hass = {}) => {
  let opts;
  const h = { states: { "alarm_control_panel.x": { state: "armed_away", attributes: {} } }, callService, ...hass };
  const a = new AlarmControl(/** @type {any} */ ({ hass: () => h, config: () => ({ alarm: "alarm_control_panel.x" }), frame: () => ({ querySelector: () => null }), askPin: (p, o) => { opts = o; }, showToast() {} }));
  a._refreshPinLen = () => {};
  a.disarm();
  return { verify: opts.verify, h };
};
test("riasztó: sikeres kikapcsolás → true", async () => {
  const { verify, h } = await alarmVerify(async () => { h.states["alarm_control_panel.x"].state = "disarmed"; });
  assert.equal(await verify("1234"), true);
});
test("riasztó: a hívás nem ment el vagy nincs kapcsolat → null", async () => {
  assert.equal(await (await alarmVerify(async () => { throw new Error("nincs"); })).verify("1234"), null);
  assert.equal(await (await alarmVerify(() => assert.fail("bontott kapcsolaton nem küld"), { connected: false })).verify("1234"), null);
});
test("riasztó: elfogadott hívás, de élesítve marad → hibás kód (false); ha közben megszakadt a kapcsolat → null", async () => {
  const { verify, h } = await alarmVerify(async () => {});
  assert.equal(await verify("1111"), false);
  const p = verify("1111"); setTimeout(() => { h.connected = false; }, 300);
  assert.equal(await p, null);
});
