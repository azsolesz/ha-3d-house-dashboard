// A betöltő (src/entries/loader.js) hibás hálózatnál: ismételt próbálkozás, új cím, a kártyacsomag pótlása, újratöltés csak korlátozva.
import "./environment.mjs";
import { SRC } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const source = fs.readFileSync(path.join(SRC, "entries/loader.js"), "utf8").replaceAll("import(", "fakeImport(");
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };

// egy lap: kézzel léptetett idő, megadható letöltési eredmények
function page({ importResult, serverUp = false, configure = () => {} }) {
  const elements = new Map(), waiting = new Map(), timers = [], listeners = {}, asked = [], storage = new Map();
  let now = 1000000, reloads = 0;
  class Element {
    style = {}; children = []; isConnected = false; text = "";
    set textContent(v) { this.text = v; this.children = []; }
    get textContent() { return this.text; }
    append(x) { this.children.push(x); }
  }
  const customElements = {
    get: (t) => elements.get(t),
    define: (t, c) => { elements.set(t, c); waiting.get(t)?.forEach((r) => r()); },
    whenDefined: (t) => (elements.has(t) ? Promise.resolve() : new Promise((r) => waiting.set(t, [...(waiting.get(t) || []), r]))),
  };
  const env = {
    document: { currentScript: { src: "http://ha/local/house/house-loader.js?v=1" }, createElement: () => Object.assign(new Element(), { setConfig(c) { configure(c); this.config = c; } }) },
    customElements, HTMLElement: Element, window: {}, console: { error() {} }, location: { reload: () => { reloads++; } },
    setTimeout: (f, ms) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].f = null; },
    addEventListener: (t, f) => { (listeners[t] ||= new Set()).add(f); }, removeEventListener: (t, f) => listeners[t]?.delete(f),
    sessionStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) }, Date: { now: () => now },
    fetch: async () => { if (!serverUp) throw new Error("nincs hálózat"); return { ok: true }; },
    fakeImport: (url) => { asked.push(url); return importResult(url, { customElements, Element, n: asked.length }); },
  };
  new Function(...Object.keys(env), source)(...Object.values(env));
  const el = new (elements.get("house-dashboard"))();
  const advance = async (ms) => { now += ms; for (const t of timers) if (t.f && t.at <= now) { const f = t.f; t.f = null; f(); } await settle(); };
  return { el, asked, advance, customElements, Element, online: async () => { [...(listeners.online || [])].forEach((f) => f()); await settle(); }, reloads: () => reloads,
    start: async () => { el.isConnected = true; el.setConfig({ a: 1 }); el.connectedCallback(); await settle(); } };
}
const isDash = (u) => u.includes("house-dashboard.js");

test("rendes indulás: a keret létrejön, a beállítás és a hass átjut", async () => {
  const p = page({ importResult: async () => ({}) });
  p.customElements.define("house-weather-card", class {});
  p.el.hass = { x: 1 };
  await p.start();
  assert.equal(p.el.children.length, 1);
  assert.deepEqual(p.el.children[0].config, { a: 1 });
  assert.deepEqual(p.el.children[0].hass, { x: 1 });
  assert.equal(p.asked.length, 1);
});

test("az első letöltés hibás: szöveg, majd új címen újra, siker után a szöveg eltűnik", async () => {
  const p = page({ importResult: async (u, { n }) => { if (n === 1) throw new Error("hálózat"); return {}; } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  assert.match(p.el.textContent, /újrapróbálja/);
  assert.equal(p.el.children.length, 0);
  await p.advance(3000);
  assert.equal(p.asked.length, 2);
  assert.notEqual(p.asked[0], p.asked[1]);
  assert.equal(p.el.textContent, "");
  assert.equal(p.el.children.length, 1);
});

test("a hálózat visszatérésekor nem várja ki a szünetet", async () => {
  const p = page({ importResult: async (u, { n }) => { if (n === 1) throw new Error("hálózat"); return {}; } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  await p.online();
  assert.equal(p.el.children.length, 1);
});

test("a próbálkozás nem marad abba, a szünet nő, de legfeljebb egy perc", async () => {
  const p = page({ importResult: async () => { throw new Error("hálózat"); } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  for (const ms of [3000, 6000, 12000, 24000, 48000, 60000, 60000]) await p.advance(ms);
  assert.equal(p.asked.length, 8);
  assert.equal(p.reloads(), 0); // a kiszolgáló nem érhető el: az újratöltés nem segítene
});

test("elérhető kiszolgáló mellett is hibás csomag: 10 percen belül legfeljebb egy újratöltés", async () => {
  const p = page({ serverUp: true, importResult: async () => { throw new Error("beragadt modul"); } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  for (const ms of [3000, 6000, 12000, 24000, 48000]) await p.advance(ms);
  assert.equal(p.reloads(), 1);
});

test("elakadt kártyacsomag: 25 mp után a betöltő kéri le, a dashboard csomagját nem tölti le újra", async () => {
  const p = page({ importResult: async (u, { customElements }) => { if (!isDash(u)) customElements.define("house-weather-card", class {}); return {}; } });
  await p.start();
  assert.equal(p.el.children.length, 0);
  await p.advance(25000);
  assert.equal(p.el.children.length, 1);
  assert.equal(p.asked.filter(isDash).length, 1);
  assert.equal(p.asked.filter((u) => u.includes("house-cards.js")).length, 1);
});

test("a lapról levett elem nem próbálkozik tovább, visszakerülve újraindul", async () => {
  let ok = false;
  const p = page({ importResult: async () => { if (!ok) throw new Error("hálózat"); return {}; } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  p.el.isConnected = false;
  await p.advance(3000); await p.advance(60000);
  assert.equal(p.asked.length, 1);
  ok = true; p.el.isConnected = true; p.el.connectedCallback(); await settle();
  assert.equal(p.el.children.length, 1);
});

test("sikertelen inicializálás után a friss beállítást használja", async () => {
  const p = page({ importResult: async () => ({}), configure(c) { if (c.a === 1) throw Error("hibás"); } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  assert.match(p.el.textContent, /újrapróbálja/);
  p.el.setConfig({ a: 2 });
  await p.advance(3000);
  assert.equal(p.el.children.length, 1);
  assert.equal(p.el.children[0].config.a, 2);
  assert.equal(p.asked.length, 1);
});

test("tartós inicializálási hiba nem hagy beragadt betöltőt", async () => {
  let tries = 0;
  const p = page({ importResult: async () => ({}), configure() { if (++tries <= 3) throw Error("hibás"); } });
  p.customElements.define("house-weather-card", class {});
  await p.start();
  for (const ms of [3000, 6000, 60000]) await p.advance(ms);
  assert.equal(tries, 3);
  assert.equal(p.reloads(), 0);
  p.el.setConfig({});
  await settle();
  assert.equal(p.el.children.length, 1);
});
