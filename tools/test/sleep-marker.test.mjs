import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";
const { sleepMarker } = await load("house-view/sleep-marker.js");
const room = { id: "gyerekszoba", name: "Gyerekszoba", icon: "mdi:teddy-bear" };
const config = { entity: "binary_sensor.child", name: "Teszt" };
test("A gyerekszoba ébren babaarcot, alváskor a többi szobáéval azonos holdat mutat", () => {
  for (const [state, icon] of [["off", "mdi:baby-face"], ["on", "mdi:power-sleep"]])
    assert.equal(sleepMarker(room, config, { [config.entity]: { state } }).icon, icon);
});
test("A négy szoba külön jelez, a nappali kimarad", () => {
  const sensors = {"haloszoba": "binary_sensor.house_state", "vendegszoba_1": "binary_sensor.vendegszoba_1_state", "vendegszoba_2": "binary_sensor.vendegszoba_2_state", "dolgozoszoba": "binary_sensor.dolgozoszoba_state"};
  const ids = Object.keys(sensors);
  for (const active of ids) {
    const states = { [sensors[active]]: { state: "on" } };
    for (const id of ids) {
      const marker = sleepMarker({ id, name: id, icon: "base" }, config, states);
      assert.equal(marker.asleep, id === active);
      assert.equal(marker.icon, id === active ? "mdi:power-sleep" : "base");
    }
    assert.equal(sleepMarker({ id: "nappali" }, config, states), null);
  }
});
test("Hiányzó adat esetén az alapikon marad", () => {
  for (const state of [undefined, "unknown", "unavailable"]) {
    const marker = sleepMarker(room, config, { [config.entity]: { state } });
    assert.equal(marker.icon, room.icon);
    assert.equal(marker.asleep, false);
  }
  assert.equal(sleepMarker(room, null, {}), null);
});
