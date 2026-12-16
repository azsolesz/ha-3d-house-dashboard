import { load } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { cardHelpers, popupSurface } = await load("common/ha-compat.js");
const { FrameDialogs } = await load("dashboard/dialogs.js");
const { CameraAlerts } = await load("house-view/camera-alerts.js");
const { gateKnown } = await load("common/gate.js");

test("a hibás HA-kártyakészítő után újra lehet kérni, lezárt ablak később sem nyílik", async () => {
  window.loadCardHelpers = async () => ({});
  assert.equal(await cardHelpers(), null);
  const helpers = { createCardElement() {} };
  window.loadCardHelpers = async () => helpers;
  assert.equal(await cardHelpers(), helpers);
  const shown = [], d = new FrameDialogs({ takeTap() {}, hass() {}, config() {}, fallback() { shown.push("fallback"); } });
  const create = document.createElement;
  document.createElement = () => ({ show(data) { shown.push(data.title); }, closeDialog() {} });
  try {
    const open = title => d.take({ browser_mod: { service: "popup", data: { content: {}, title } } });
    open("A"); d.drop(); await Promise.resolve();
    assert.deepEqual(shown, []);
    open("B"); open("C"); await Promise.resolve();
    assert.deepEqual(shown, ["C"]);
    open("D"); d.closeNow(); await Promise.resolve();
    assert.deepEqual(shown, ["C"]);
    assert.equal(popupSurface({}).dl, undefined);
  } finally { document.createElement = create; delete window.loadCardHelpers; }
});

test("bizonytalan kapuállapot és bontott kapcsolat esetén nincs parancs", () => {
  const gate = { state: "gate" };
  for (const state of [undefined, "unknown", "unavailable", "más"]) {
    assert.equal(gateKnown({ states: { gate: { state } } }, gate), false);
  }
  for (const state of ["Zárva", "Nyitva", "Nyílik", "Záródik", "Megállt (nyitás közben)", "Megállt (zárás közben)"]) {
    const states = { gate: { state } };
    assert.equal(gateKnown({ states }, gate), true);
    assert.equal(gateKnown({ states, connected: false }, gate), false);
  }
});

test("folyamatos észlelés újra látszik, visszatéréskor a váltás is újraindul", () => {
  const states = { motion: { state: "on" } }, config = { cam_alerts: [{ camera: "test", sensors: ["motion"] }] };
  const host = { hass: () => ({ states }), config: () => config, popups: { openId() {} }, floor() {},
    camFs: () => ({ current() {}, isOpen: () => false }), rooms: () => [], hidden: () => false, syncPrecip() {}, later() {} };
  const alerts = new CameraAlerts(host);
  let shows = 0, syncs = 0;
  alerts._toasts = {};
  alerts._show = () => { shows++; };
  alerts._sync = () => { syncs++; };
  alerts._states.test = { active: true, dismissed: true, dismissUntil: Date.now() + 30000 };
  alerts.update();
  assert.equal(shows, 0);
  alerts.suspend();
  alerts._states.test.dismissUntil = Date.now() - 1;
  alerts.update();
  assert.equal(shows, 0);
  alerts.resume(); alerts.resume();
  assert.equal(shows, 1);
  assert.equal(syncs, 1);
});
