// Rögzítő teszt: common/ha-compat.js – a HA-kapcsolat közös felülete. A szétbontás (common/ha/*) előtt a régi kódon is lefutott: a
// nyilvános nevek, a hibakezelés és a műveletek viselkedése nem változhat.
import { load, hass } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const HC = await load("common/ha-compat.js");

// a (szétbontás előtti) nyilvános nevek – mind megmarad
const OLD_EXPORTS = ["warnOnce", "defineElement", "setHassErrorHook", "setHass", "hasCardHelpers", "cardHelpers", "createCard", "fire", "moreInfo",
  "cameraView", "keepConnectionWhenHidden", "keepReconnectingWhenHidden", "blockFreezeSuspend", "muteConnectionToast", "navigate", "callScriptQuiet",
  "callService", "callServiceResponse", "callWS", "hasRestApi", "callApi", "hasSubscribe", "subscribeMessage", "hasWebSocket", "hasServiceApi", "wsDown",
  "serviceFailText", "handleAction", "withPopupStyle", "sunInfo", "vacuumBattery", "fmtState", "fmtAttr", "popupSurface"];

// csendes konzol a figyelmeztetések idejére; visszaadja a kiírt sorokat
function quiet(fn) {
  const out = [], w = console.warn, i = console.info;
  console.warn = (...a) => out.push(["warn", ...a]); console.info = (...a) => out.push(["info", ...a]);
  return Promise.resolve().then(fn).finally(() => { console.warn = w; console.info = i; }).then(() => out);
}
// eseményeket gyűjtő hamis elem
const node = () => { const seen = []; return { seen, dispatchEvent(ev) { seen.push({ type: ev.type, detail: ev.detail, bubbles: ev.bubbles, composed: ev.composed }); return true; } }; };

test("a régi nyilvános nevek mind megvannak, függvényként", () => {
  for (const k of OLD_EXPORTS) assert.equal(typeof HC[k], "function", k);
});

test("warnOnce: kulcsonként egyszer ír", async () => {
  const out = await quiet(() => { HC.warnOnce("t-once", "a"); HC.warnOnce("t-once", "b"); HC.warnOnce("t-once2", "c"); });
  assert.deepEqual(out, [["warn", "[nappali]", "a"], ["warn", "[nappali]", "c"]]);
});

test("defineElement: csak az első regisztrál, a kártyaválasztóba egyszer kerül", async () => {
  const defined = new Map(), ce = globalThis.customElements;
  globalThis.customElements = { get: (t) => defined.get(t), define: (t, c) => defined.set(t, c) };
  delete window.customCards;
  try {
    class A {} class B {}
    const out = await quiet(() => {
      HC.defineElement("x-test", A, { name: "Próba" });
      HC.defineElement("x-test", B, { name: "Másik" });
      HC.defineElement("x-test", A);
    });
    assert.equal(defined.get("x-test"), A);
    assert.deepEqual(window.customCards, [{ type: "x-test", name: "Próba" }]);
    assert.equal(out.length, 1);
    assert.equal(out[0][0], "info");
  } finally { globalThis.customElements = ce; delete window.customCards; }
});

test("setHass: a hibát elnyeli, a jelzőnek továbbadja; üres hass-t nem ad át", async () => {
  const errs = [];
  HC.setHassErrorHook((el, e) => errs.push([el.localName, e.message]));
  try {
    const el = { localName: "x-bad", set hass(v) { throw new Error("rossz"); } };
    await quiet(() => HC.setHass(el, { states: {} }));
    assert.deepEqual(errs, [["x-bad", "rossz"]]);
    const ok = { localName: "x-ok", got: null, set hass(v) { this.got = v; } };
    HC.setHass(ok, null);
    assert.equal(ok.got, null);
    const h = { states: {} };
    HC.setHass(ok, h);
    assert.equal(ok.got, h);
  } finally { HC.setHassErrorHook(null); }
});

test("createCard: hass-t kap, az ll-rebuild után cserél és a régi osztályokat átviszi", () => {
  const made = [];
  const mk = () => {
    const listeners = {};
    const el = { classList: new Set(), set hass(v) { this.h = v; }, addEventListener(t, f) { listeners[t] = f; }, replaceWith(n) { this.replacedBy = n; },
      rebuild() { listeners["ll-rebuild"]({ stopPropagation() {} }); } };
    el.classList.add = el.classList.add.bind(el.classList);
    made.push(el);
    return el;
  };
  const h = { states: {} }, swaps = [];
  const el = HC.createCard({ createCardElement: mk }, { type: "x" }, h, (n, o) => swaps.push([n, o]));
  assert.equal(el.h, h);
  el.classList.add("full");
  el.rebuild();
  assert.equal(made.length, 2);
  assert.equal(el.replacedBy, made[1]);
  assert.ok(made[1].classList.has("full"));
  assert.deepEqual(swaps, [[made[1], el]]);
});

test("fire / moreInfo / navigate: buborékoló, árnyékon átmenő esemény", () => {
  const n = node();
  const ev = HC.fire(n, "x-ev", { a: 1 });
  assert.equal(ev.type, "x-ev");
  HC.moreInfo(n, "light.a");
  HC.moreInfo(n, "");
  assert.deepEqual(n.seen, [{ type: "x-ev", detail: { a: 1 }, bubbles: true, composed: true }, { type: "hass-more-info", detail: { entityId: "light.a" }, bubbles: true, composed: true }]);
  const hist = globalThis.history, wd = window.dispatchEvent, calls = [], evs = [];
  globalThis.history = { pushState: (...a) => calls.push(["push", a[2]]), replaceState: (...a) => calls.push(["replace", a[2]]) };
  window.dispatchEvent = (e) => { evs.push([e.type, e.detail]); return true; };
  try {
    HC.navigate("/a"); HC.navigate("/b", true); HC.navigate("");
    assert.deepEqual(calls, [["push", "/a"], ["replace", "/b"]]);
    assert.deepEqual(evs, [["location-changed", { replace: false }], ["location-changed", { replace: true }]]);
  } finally { globalThis.history = hist; window.dispatchEvent = wd; }
});

test("callService: siker true, hiba false + onError, hass nélkül false", async () => {
  const got = [];
  const ok = await HC.callService({ callService: (...a) => { got.push(a); } }, "light", "turn_on", { entity_id: "light.a" }, { area_id: "x" });
  assert.equal(ok, true);
  assert.deepEqual(got, [["light", "turn_on", { entity_id: "light.a" }, { area_id: "x" }]]);
  const errs = [];
  const out = await quiet(async () => {
    assert.equal(await HC.callService({ callService: () => Promise.reject(new Error("nem")) }, "t", "s1", {}, undefined, (e) => errs.push(e.message)), false);
    assert.equal(await HC.callService({ callService: () => { throw new Error("dob"); } }, "t", "s2", {}, undefined, () => { throw new Error("cb"); }), false);
  });
  assert.deepEqual(errs, ["nem"]);
  assert.equal(out.length, 3); // két hívás hibája + a visszajelző saját hibája
  assert.equal(await HC.callService(null, "a", "b", {}), false);
});

test("callServiceResponse / callScriptQuiet: a válasz, hibánál null; a csendes hívás paraméterei", async () => {
  const seen = [];
  const h = { callService: (...a) => { seen.push(a); return Promise.resolve({ response: { x: 1 } }); } };
  assert.deepEqual(await HC.callServiceResponse(h, "script", "s", { a: 1 }), { x: 1 });
  assert.deepEqual(seen[0], ["script", "s", { a: 1 }, undefined, false, true]);
  await quiet(async () => assert.equal(await HC.callServiceResponse({ callService: () => Promise.reject(new Error("x")) }, "script", "r", {}), null));
  assert.equal(await HC.callServiceResponse(undefined, "a", "b", {}), null);
  HC.callScriptQuiet(h, "jelentes", { v: 2 });
  assert.deepEqual(seen[1], ["script", "turn_on", { entity_id: "script.jelentes", variables: { v: 2 } }, undefined, false]);
  HC.callScriptQuiet({ callService: () => Promise.reject(new Error("elnyelve")) }, "a", {});
  HC.callScriptQuiet({ callService: () => { throw new Error("elnyelve"); } }, "a", {});
  HC.callScriptQuiet(null, "a", {});
  await new Promise((r) => setTimeout(r, 0));
});

test("callWS / callApi / subscribeMessage: a hibát továbbadja, kapcsolat nélkül elutasít", async () => {
  assert.equal(await HC.callWS({ callWS: async (m) => m.type + "!" }, { type: "x" }), "x!");
  await quiet(() => assert.rejects(HC.callWS({ callWS: () => Promise.reject(new Error("ws")) }, { type: "y" }), /ws/));
  await quiet(() => assert.rejects(HC.callWS({}, { type: "z" })));
  assert.equal(await HC.callApi({ callApi: async (m, p, d) => `${m} ${p} ${d}` }, "GET", "states", 1), "GET states 1");
  await assert.rejects(HC.callApi({ callApi: () => { throw new Error("rest"); } }, "GET", "x"), /rest/);
  await assert.rejects(HC.subscribeMessage({}, () => {}, { type: "a" }), /nincs HA-kapcsolat/);
  const unsub = () => {};
  assert.equal(await HC.subscribeMessage({ connection: { subscribeMessage: async () => unsub } }, () => {}, { type: "a" }), unsub);
});

test("a kapcsolat jelzései: has*, wsDown", () => {
  assert.equal(HC.hasWebSocket({ callWS() {} }), true);
  assert.equal(HC.hasWebSocket({}), false);
  assert.equal(HC.hasServiceApi({ callService() {} }), true);
  assert.equal(HC.hasServiceApi(null), false);
  assert.equal(HC.hasRestApi({ callApi() {} }), true);
  assert.equal(HC.hasSubscribe({ connection: {} }), false);
  assert.equal(HC.wsDown({ connected: false }), true);
  assert.equal(HC.wsDown({ connection: { connected: false } }), true);
  assert.equal(HC.wsDown({ connected: true, connection: {} }), false);
  assert.equal(HC.wsDown(undefined), false);
});

test("keepConnectionWhenHidden / keepReconnectingWhenHidden: csak a megfelelő állapotban lép", () => {
  const n = { ...node(), isConnected: true };
  assert.equal(HC.keepConnectionWhenHidden(n, { suspendWhenHidden: true }), true);
  assert.deepEqual(n.seen, [{ type: "hass-suspend-when-hidden", detail: { suspend: false }, bubbles: true, composed: true }]);
  assert.equal(HC.keepConnectionWhenHidden(n, { suspendWhenHidden: false }), false);
  assert.equal(HC.keepConnectionWhenHidden({ isConnected: false }, {}), false);
  const got = [];
  const conn = { suspendReconnectPromise: Promise.resolve(), suspendReconnectUntil: (p) => got.push(p) };
  assert.equal(HC.keepReconnectingWhenHidden({ suspendWhenHidden: false, connection: conn }), true);
  assert.deepEqual(got, [undefined]);
  assert.equal(HC.keepReconnectingWhenHidden({ suspendWhenHidden: true, connection: conn }), false);
  assert.equal(HC.keepReconnectingWhenHidden({ suspendWhenHidden: false, connection: {} }), false);
});

test("serviceFailText: a megadott név, az egy entitás neve, vagy általános", () => {
  const h = hass({ "light.a": { state: "on", attributes: { friendly_name: "Lámpa" } } });
  assert.equal(HC.serviceFailText(h, { entity_id: "light.a" }), "Lámpa: a parancs nem sikerült");
  assert.equal(HC.serviceFailText(h, { entity_id: "light.b" }), "light.b: a parancs nem sikerült");
  assert.equal(HC.serviceFailText(h, { entity_id: ["light.a", "light.b"] }), "A parancs nem sikerült");
  assert.equal(HC.serviceFailText(h, {}, "Kapu"), "Kapu: a parancs nem sikerült");
});

test("handleAction: a műveletfajták", async () => {
  const calls = [], h = { states: {}, callService: (...a) => { calls.push(a); } };
  const n = node();
  assert.equal(HC.handleAction(n, h, null, "x"), false);
  assert.equal(HC.handleAction(n, h, { action: "none" }, "x"), false);
  const fde = { action: "fire-dom-event", browser_mod: { service: "browser_mod.popup", data: { title: "T" } } };
  assert.equal(HC.handleAction(n, h, fde), true);
  assert.deepEqual(n.seen.pop(), { type: "ll-custom", detail: fde, bubbles: true, composed: true });
  assert.equal(HC.handleAction(n, h, { action: "more-info" }, "light.a"), true);
  assert.deepEqual(n.seen.pop().detail, { entityId: "light.a" });
  assert.equal(HC.handleAction(n, h, { action: "assist" }), false);
  assert.equal(HC.handleAction(n, h, { action: "toggle" }, "light.a"), true);
  assert.equal(HC.handleAction(n, h, { action: "toggle" }), false);
  assert.equal(HC.handleAction(n, h, { action: "perform-action", perform_action: "light.turn_on", data: { brightness: 3 }, target: { entity_id: "light.b" } }), true);
  assert.equal(HC.handleAction(n, h, { action: "call-service", service: "script.x", service_data: { a: 1 } }), true);
  assert.equal(HC.handleAction(n, h, { action: "perform-action", perform_action: "rossz" }), false);
  await Promise.resolve();
  assert.deepEqual(calls, [
    ["homeassistant", "toggle", { entity_id: "light.a" }, undefined],
    ["light", "turn_on", { brightness: 3 }, { entity_id: "light.b" }],
    ["script", "x", { a: 1 }, undefined],
  ]);
  // sikertelen hívás: a buborék szövege a target entitásáról
  const texts = [];
  const bad = { states: { "light.b": { state: "on", attributes: { friendly_name: "Bé" } } }, callService: () => Promise.reject(new Error("x")) };
  await quiet(async () => {
    HC.handleAction(n, bad, { action: "perform-action", perform_action: "light.toggle", target: { entity_id: "light.b" } }, undefined, (t) => texts.push(t));
    await new Promise((r) => setTimeout(r, 0));
  });
  assert.deepEqual(texts, ["Bé: a parancs nem sikerült"]);
});

test("withPopupStyle: csak saját stílus nélküli popup-kérés kapja meg, a széles kiegészítéssel", () => {
  const d = { browser_mod: { service: "browser_mod.popup", data: { title: "T", size: "wide" } } };
  const out = HC.withPopupStyle(d, "A", "W");
  const scrim = "\nha-dialog { --ha-dialog-scrim-backdrop-filter: none !important; --wa-color-overlay-modal: rgba(14,17,23,.62); }";
  assert.deepEqual(out, { browser_mod: { service: "browser_mod.popup", data: { title: "T", size: "wide", style: "A\nW" + scrim } } });
  assert.equal(d.browser_mod.data.style, undefined); // az eredeti nem változik
  assert.equal(HC.withPopupStyle({ browser_mod: { service: "popup", data: { style: "" } } }, "A"), null);
  assert.equal(HC.withPopupStyle({ browser_mod: { service: "browser_mod.close_popup" } }, "A"), null);
  assert.equal(HC.withPopupStyle(d, ""), null);
  assert.deepEqual(HC.withPopupStyle({ browser_mod: { service: "popup" } }, "A").browser_mod.data, { style: "A" + scrim });
});

test("sunInfo / vacuumBattery / cameraView: tartalékkal", () => {
  const full = HC.sunInfo(hass({ "sun.sun": { state: "above_horizon", attributes: { elevation: 12, next_rising: "2026-12-16T06:30:00Z", next_setting: "rossz" } } }));
  assert.deepEqual(full, { state: "above_horizon", up: true, elevation: 12, nextRising: "2026-12-16T06:30:00Z", nextSetting: undefined });
  const fb = HC.sunInfo(hass({ "sensor.sun_solar_elevation": "-3.5", "sensor.sun_next_setting": "2026-12-16T15:00:00Z" }));
  assert.deepEqual(fb, { state: undefined, up: false, elevation: -3.5, nextRising: undefined, nextSetting: "2026-12-16T15:00:00Z" });
  assert.deepEqual(HC.sunInfo(undefined), { state: undefined, up: undefined, elevation: undefined, nextRising: undefined, nextSetting: undefined });
  const v = hass({ "sensor.akku": "55", "vacuum.p": { state: "docked", attributes: { battery_level: 80 } } });
  assert.equal(HC.vacuumBattery(v, "vacuum.p", "sensor.akku"), 55);
  assert.equal(HC.vacuumBattery(v, "vacuum.p", "sensor.nincs"), 80);
  assert.ok(Number.isNaN(HC.vacuumBattery(v, "vacuum.nincs", "sensor.nincs")));
  assert.equal(HC.cameraView(hass({ "camera.a": { state: "idle", attributes: { supported_features: 0 } } }), "camera.a"), "auto");
  assert.equal(HC.cameraView(hass({ "camera.a": { state: "idle", attributes: { supported_features: 3 } } }), "camera.a"), "live");
  assert.equal(HC.cameraView(hass({}), "camera.x"), "live");
});

test("fmtState / fmtAttr: a HA fordítása, különben a nyers érték", () => {
  const so = { state: "on", attributes: {} };
  assert.equal(HC.fmtState({ formatEntityState: (o, s) => `F:${s ?? o.state}` }, so), "F:on");
  assert.equal(HC.fmtState({ formatEntityState: () => { throw new Error("x"); } }, so, "off"), "off");
  assert.equal(HC.fmtState(undefined, so), "on");
  assert.equal(HC.fmtAttr({ formatEntityAttributeValue: (o, a, v) => `${a}=${v}` }, so, "mode", "auto"), "mode=auto");
  assert.equal(HC.fmtAttr({}, so, "mode", "auto"), "auto");
});

test("popupSurface: a browser_mod ablak belső részei, ismeretlen szerkezetnél üres", () => {
  const dl = { id: "dl" };
  const wd = { shadowRoot: { querySelector: (s) => (s === "dialog[part~=dialog]" ? dl : null) } };
  const hd = { shadowRoot: { querySelector: (s) => (s === "wa-dialog" ? wd : null) } };
  assert.deepEqual(HC.popupSurface({ shadowRoot: { querySelector: (s) => (s === "ha-dialog" ? hd : null) } }), { hd, dl });
  assert.deepEqual(HC.popupSurface(null), { hd: undefined, dl: undefined });
});

// ---- a 3b új segédjei (a régi, szétszórt kód helyett) ------------------------------------------------------------------------
test("popupRequest / isClosePopup: a browser_mod-hívás fajtája (a dialogs.js régi feltételei)", () => {
  const bm = { service: "browser_mod.popup", data: { content: {} } };
  assert.equal(HC.popupRequest({ browser_mod: bm }), bm);
  assert.equal(HC.popupRequest({ browser_mod: { service: "popup" } })?.service, "popup");
  assert.equal(HC.popupRequest({ browser_mod: { service: "browser_mod.close_popup" } }), null);
  assert.equal(HC.popupRequest({ browser_mod: {} }), null);
  assert.equal(HC.popupRequest(undefined), null);
  assert.equal(HC.isClosePopup({ browser_mod: { service: "browser_mod.close_popup" } }), true);
  assert.equal(HC.isClosePopup({ browser_mod: { service: "close_popup" } }), true);
  assert.equal(HC.isClosePopup({ browser_mod: { service: "browser_mod.popup" } }), false);
  assert.equal(HC.isClosePopup({ house_open: "x" }), false);
  assert.equal(HC.isClosePopup(null), false);
});

test("closePopup / fireDomAction / onDomAction: ugyanaz az ll-custom esemény, mint a régi kézi küldés", () => {
  const n = node();
  HC.closePopup(n);
  assert.deepEqual(n.seen, [{ type: "ll-custom", detail: { browser_mod: { service: "browser_mod.close_popup", data: {} } }, bubbles: true, composed: true }]);
  const body = document.body, b = node();
  document.body = b;
  try { HC.closePopup(); } finally { document.body = body; }
  assert.equal(b.seen[0].type, "ll-custom");
  const t = new EventTarget(), got = [];
  const off = HC.onDomAction(t, (e) => got.push(e.detail.k), { capture: true });
  HC.fireDomAction(t, { k: 1 });
  off();
  HC.fireDomAction(t, { k: 2 });
  assert.deepEqual(got, [1]);
});

test("popupContent / withPopupContent: mély másolat, az élő beállítás nem változik (a naptár és az időjárás régi kódjával azonos)", () => {
  const live = { action: "fire-dom-event", browser_mod: { service: "browser_mod.popup", data: { title: "Hónap", content: { type: "custom:house-month-card", idle_close: 60 } } } };
  const before = JSON.stringify(live);
  assert.equal(HC.popupContent(live)?.type, "custom:house-month-card");
  const out = HC.withPopupContent(live, { focus: { day: "2026-12-15" }, idle_close: 0 });
  // a régi kód: JSON-másolat, majd a mezők beírása
  const old = JSON.parse(before); old.browser_mod.data.content.focus = { day: "2026-12-15" }; old.browser_mod.data.content.idle_close = 0;
  assert.equal(JSON.stringify(out), JSON.stringify(old));
  assert.equal(JSON.stringify(live), before);
  const noPopup = { action: "navigate", navigation_path: "/x" };
  assert.equal(HC.withPopupContent(noPopup, { a: 1 }), noPopup);
  assert.equal(HC.popupContent({ browser_mod: { data: { content: "szöveg" } } }), undefined);
  assert.equal(HC.popupContent(undefined), undefined);
});

test("browserMod / hasOpenPopup / browserId: a browser_mod nélkül is biztonságos", () => {
  delete window.browser_mod;
  assert.equal(HC.browserMod(), null);
  assert.equal(HC.hasOpenPopup(), false);
  window.browser_mod = { openPopups: [1] };
  try {
    assert.equal(HC.browserMod(), window.browser_mod);
    assert.equal(HC.hasOpenPopup(), true);
    window.browser_mod.openPopups = [];
    assert.equal(HC.hasOpenPopup(), false);
  } finally { delete window.browser_mod; }
  localStorage.removeItem("browser_mod-browser-id");
  assert.equal(HC.browserId(), "");
  localStorage.setItem("browser_mod-browser-id", '"Minta_tablet"');
  assert.equal(HC.browserId(), "Minta_tablet");
  localStorage.removeItem("browser_mod-browser-id");
});

test("signPath: az auth/sign_path kérés címe; hibánál továbbdob", async () => {
  const seen = [];
  const h = { callWS: async (m) => { seen.push(m); return { path: m.path + "?authSig=x" }; } };
  assert.equal(await HC.signPath(h, "/api/a", 900), "/api/a?authSig=x");
  assert.deepEqual(seen, [{ type: "auth/sign_path", path: "/api/a", expires: 900 }]);
  await quiet(() => assert.rejects(HC.signPath({ callWS: () => Promise.reject(new Error("tiltva")) }, "/b", 1), /tiltva/));
});

test("defineElement a kártyaválasztó sorával (a szobapanel régi kézi beírásával azonos)", () => {
  const defined = new Map(), ce = globalThis.customElements;
  globalThis.customElements = { get: (t) => defined.get(t), define: (t, c) => defined.set(t, c) };
  window.customCards = [{ type: "mas" }];
  try {
    class P {}
    HC.defineElement("x-panel", P, { name: "Panel", description: "Leírás" });
    HC.defineElement("x-panel", P, { name: "Panel", description: "Leírás" });
    assert.deepEqual(window.customCards, [{ type: "mas" }, { type: "x-panel", name: "Panel", description: "Leírás" }]);
  } finally { globalThis.customElements = ce; delete window.customCards; }
});
