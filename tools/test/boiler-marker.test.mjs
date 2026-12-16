import "./environment.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const { boilerLabel, BoilerMarker } = await load("house-view/boiler-marker.js");
const { E } = await load("common/model/entities.js");
const sample = (value, active = "on", valid = "on") => ({
  [E.heatingMixedActive]: { state: active },
  [E.heatingBoilerProbeValid]: { state: valid },
  [E.mixedStoveTemp]: { state: value },
});

test("A kazánjelölő csak aktív vegyes fűtésnél látható", () => {
  assert.equal(boilerLabel({}), null);
  for (const active of ["off", "unknown", "unavailable"]) assert.equal(boilerLabel(sample("67", active)), null);
  assert.equal(boilerLabel(sample("67.8")), "68 °C");
});

test("Hibás szonda vagy hibás érték esetén a régi hőfok sem jelenik meg", () => {
  for (const valid of ["off", "unknown", "unavailable"]) assert.equal(boilerLabel(sample("67", "on", valid)), "Nincs adat");
  for (const value of ["", " ", "unknown", "unavailable", "68abc", "Infinity"]) assert.equal(boilerLabel(sample(value)), "Nincs adat");
});

test("A gomb a fűtésoldalt kéri, változatlan értéknél nem épül újra", () => {
  const saved = document.createElement;
  let click, opened = 0, current;
  const label = { textContent: "" };
  const button = {
    addEventListener(name, fn) { if (name === "click") click = fn; },
    querySelector() { return label; }, setAttribute() {}, remove() { this.parentNode = null; },
  };
  document.createElement = () => button;
  try {
    const marker = new BoilerMarker({ register: el => { current = el; }, openHeating: () => opened++ });
    marker.build({ appendChild(el) { el.parentNode = this; } }, (_, point) => assert.equal(point.at[1], 2.755), "foldszint", 2.755);
    assert.equal(marker.render(sample("67.9")), true);
    assert.equal(current, button);
    assert.equal(marker.render(sample("68.1")), false);
    click({ stopPropagation() {} });
    assert.equal(opened, 1);
    assert.equal(marker.render(sample("68", "on", "off")), true);
    assert.equal(label.textContent, "Nincs adat");
    assert.equal(marker.render(sample("68", "off")), true);
    assert.equal(current, null);
    assert.equal(marker.render(sample("59")), true);
    assert.equal(current, button);
  } finally { document.createElement = saved; }
});
