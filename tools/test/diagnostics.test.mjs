// Rögzítő teszt: a hibajelzés (common/error-report.js) és a fekete doboz (common/flight-recorder.js) –, architektúra 3c. A szétválasztás
// (tiszta logika: common/domain/diagnostics.js, mellékhatás: a két illesztő) előtt a régi kódon is lefutott: a HA-ba küldött szövegek, a
// korlátok és a 04:00-s eset nem változhat. Kitalált adatokkal (Minta_tablet).
import { SRC, fixedClock } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

// a modul friss példánya (a modulok állapota betöltésenként egy – a forgatókönyvek ne zavarják egymást)
let n = 0;
const fresh = (rel) => import(pathToFileURL(path.join(SRC, rel)).href + `?fresh=${++n}`);

// böngészős környezet: ablakméret, user-agent, cím, eseményfigyelők és időzítő elkapva
const listeners = {}, docListeners = {}, intervals = [];
globalThis.addEventListener = (t, f) => { (listeners[t] ||= []).push(f); };
document.addEventListener = (t, f) => { (docListeners[t] ||= []).push(f); };
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = (f, ms) => { intervals.push({ f, ms }); return 0; };
globalThis.innerWidth = 1280; globalThis.innerHeight = 800; globalThis.devicePixelRatio = 2;
globalThis.location = { pathname: "/dashboard-main/0" };
const setUA = (ua) => Object.defineProperty(globalThis, "navigator", { value: { userAgent: ua }, configurable: true });
setUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15");
test.after(() => { globalThis.setInterval = realSetInterval; });

// hamis hass: a szolgáltatáshívások listája
const fakeHass = () => { const calls = []; return { calls, callService: (...a) => { calls.push(a); return Promise.resolve(); } }; };
const scriptVars = (h) => h.calls.filter((c) => c[0] === "script").map((c) => c[2].variables);

test("hibajelzés: sor, ismétlés, korlát, csonkítás, eszköz és oldal", async () => {
  localStorage.setItem("browser_mod-browser-id", '"Minta_tablet"');
  const ER = await fresh("common/error-report.js");
  ER.reportError("house-view", "p1", new Error("első"));
  ER.reportError("house-view", "p1", new Error("első")); // ugyanaz: egyszer
  ER.setErrorReportHass({ states: {} }); // szolgáltatáshívás nélkül: nem kapcsolat
  const h = fakeHass();
  ER.setErrorReportHass(h);
  assert.deepEqual(h.calls, [["script", "turn_on", { entity_id: "script.dashboard_hiba_jelentes",
    variables: { forras: "house-view", resz: "p1", uzenet: "első", eszkoz: "Minta_tablet 1280x800", oldal: "/dashboard-main/0" } }, undefined, false]]);
  ER.reportError("kártya", "x".repeat(70), "y".repeat(200));
  ER.reportError("kártya", null, null);
  ER.reportError("kártya", "obj", { message: "üzenet" });
  const v = scriptVars(h);
  assert.equal(v[1].resz.length, 60); assert.equal(v[1].uzenet.length, 160);
  assert.deepEqual([v[2].resz, v[2].uzenet], ["", "?"]);
  assert.equal(v[3].uzenet, "üzenet");
  for (let i = 0; i < 10; i++) ER.reportError("globális", "sok", `hiba ${i}`);
  assert.equal(scriptVars(h).length, 8); // betöltésenként legfeljebb 8
  localStorage.removeItem("browser_mod-browser-id");
});

test("hibajelzés: eszköz a browser_mod nélkül (iPhone, Fully), a tesztoldal nem jelent, a sor a kapcsolatkor megy el", async () => {
  const ER = await fresh("common/error-report.js");
  window.houseNoErrorReport = true;
  ER.reportError("a", "b", "nem megy");
  delete window.houseNoErrorReport;
  ER.reportError("a", "b", "megy");
  window.fully = {};
  ER.reportError("a", "c", "fully");
  const h = fakeHass();
  ER.setErrorReportHass(h);
  delete window.fully;
  setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
  ER.reportError("a", "d", "windows");
  setUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15");
  // az eszköz a küldéskor számít (a sorban várók a kapcsolatkori környezettel mennek)
  assert.deepEqual(scriptVars(h).map((x) => [x.uzenet, x.eszkoz]), [["megy", "Fully Kiosk 1280x800"], ["fully", "Fully Kiosk 1280x800"], ["windows", "Windows 1280x800"]]);
});

test("hibajelzés: a globális hibák közül csak a saját csomagjainkéi; a beágyazott kártya hass-hibája", async () => {
  const ER = await fresh("common/error-report.js");
  const h = fakeHass();
  ER.setErrorReportHass(h);
  const before = (listeners.error || []).length;
  ER.installGlobalErrorReport(); ER.installGlobalErrorReport();
  assert.equal(listeners.error.length, before + 1);
  const onError = listeners.error.at(-1), onRejection = listeners.unhandledrejection.at(-1);
  onError({ filename: "http://ha/local/house/house-cards.js?v=147", error: new Error("saját") });
  onError({ filename: "http://ha/frontend_latest/app.js", error: new Error("idegen") });
  onError({ filename: "", error: { stack: "at x (house-shared-AB12.js:1)", message: "veremből" } });
  onRejection({ reason: { stack: "at y (http://ha/local/house/house-dashboard.js)", message: "ígéret-hiba" } });
  onRejection({ reason: { stack: "at z (http://ha/other.js)", message: "idegen ígéret" } });
  const HC = await import(pathToFileURL(path.join(SRC, "common/ha-compat.js")).href);
  const quiet = console.warn; console.warn = () => {};
  try { HC.setHass({ localName: "x-hibas", set hass(v) { throw new Error("hass-hiba"); } }, { states: {} }); } finally { console.warn = quiet; }
  assert.deepEqual(scriptVars(h).map((x) => [x.forras, x.resz, x.uzenet]), [
    ["globális", "house-cards.js", "saját"], ["globális", "", "veremből"], ["globális", "ígéret", "ígéret-hiba"], ["kártya", "x-hibas", "hass-hiba"]]);
});

const KEY = "haz-render:fd";
const at = (iso) => Date.parse(iso);

test("fekete doboz: tiszta kilépés nélküli előző betöltés – a naplóbejegyzés szövege és a hibajelzés", async () => {
  const T = at("2026-12-15T13:01:00+01:00");
  localStorage.setItem(KEY, JSON.stringify({ t0: T - 300000, beat: T - 65000, clean: false, n: 4, env: "1024x600@1",
    ev: [[T - 70000, "koppintás", "f2 div.x"], [T - 60000, "ablak", "f2:szoba"]] }));
  const restore = fixedClock("2026-12-15T13:01:00+01:00");
  try {
    const FR = await fresh("common/flight-recorder.js");
    const prev = FR.flightRecorderInit();
    assert.equal(prev.n, 4);
    assert.equal(FR.flightRecorderInit(), prev); // többször hívható
    const h = fakeHass();
    FR.flightRecorderReport({ states: {} }); // szolgáltatáshívás nélkül: még nem jelent
    FR.flightRecorderReport(h);
    FR.flightRecorderReport(h); // egyszer
    const logs = h.calls.filter((c) => c[0] === "system_log");
    assert.equal(logs.length, 1);
    assert.deepEqual(logs[0].slice(0, 2), ["system_log", "write"]);
    assert.deepEqual(logs[0][2], { level: "warning", logger: "haz_render.fekete_doboz",
      message: "Main dashboard: az előző betöltés tiszta kilépés nélkül ért véget (valószínűleg a böngészőfolyamat halt meg: összeomlás, vagy a rendszer leállította), " +
        "60 mp múlva újratöltődött. Eszköz: iPhone, 1024x600@1, 240 mp élt, 5. betöltés. Az utolsó nyomok (a halálhoz képest): -10.0 mp koppintás (f2 div.x); 0.0 mp ablak (f2:szoba)" });
    assert.deepEqual(scriptVars(h).map((x) => [x.forras, x.resz, x.uzenet]), [["fekete doboz", "iPhone", "váratlan újratöltés, 240 mp élt, 60 mp kiesés"]]);
    // a mostani betöltés tárolt állapota: az előző nélkül, a jegyzések levágva (80 jel), legfeljebb 16
    for (let i = 0; i < 20; i++) FR.flightRecorderMark("k" + i, i === 19 ? "z".repeat(100) : i === 18 ? null : i);
    const saved = JSON.parse(localStorage.getItem(KEY));
    assert.equal(saved.prev, undefined);
    assert.equal(saved.n, 5); assert.equal(saved.env, "1280x800@2"); assert.equal(saved.clean, false);
    assert.equal(saved.ev.length, 16);
    assert.deepEqual(saved.ev[0], [T, "k4", "4"]);
    assert.deepEqual(saved.ev[14], [T, "k18", ""]);
    assert.equal(saved.ev[15][2].length, 80);
  } finally { restore(); }
});

test("fekete doboz: szívverés, háttér / előtér, lap elhagyása", async () => {
  let restore = fixedClock("2026-12-15T14:00:00+01:00");
  const T = Date.now();
  localStorage.removeItem(KEY);
  const before = { iv: intervals.length, vis: (docListeners.visibilitychange || []).length, ph: (listeners.pagehide || []).length };
  const FR = await fresh("common/flight-recorder.js");
  try {
    assert.equal(FR.flightRecorderInit(), null);
    assert.equal(intervals.length, before.iv + 1); assert.equal(intervals.at(-1).ms, 10000);
    const beat = intervals.at(-1).f, vis = docListeners.visibilitychange.at(-1), hide = listeners.pagehide.at(-1);
    assert.equal(docListeners.visibilitychange.length, before.vis + 1); assert.equal(listeners.pagehide.length, before.ph + 1);
    const saved = () => JSON.parse(localStorage.getItem(KEY));
    // az első 3 percben 10 mp-enként
    restore(); restore = fixedClock(new Date(T + 100000).toISOString());
    beat(); assert.equal(saved().beat, T + 100000);
    // utána percenként (59 mp-en belül nem)
    restore(); restore = fixedClock(new Date(T + 200000).toISOString());
    beat(); assert.equal(saved().beat, T + 200000);
    restore(); restore = fixedClock(new Date(T + 230000).toISOString());
    beat(); assert.equal(saved().beat, T + 200000);
    restore(); restore = fixedClock(new Date(T + 260000).toISOString());
    document.hidden = true; beat(); assert.equal(saved().beat, T + 200000); // rejtett lapon nem
    vis(); assert.equal(saved().clean, true); assert.deepEqual(saved().ev.at(-1).slice(1), ["háttér", ""]);
    document.hidden = false; vis(); assert.equal(saved().clean, false); assert.deepEqual(saved().ev.at(-1).slice(1), ["előtér", ""]);
    beat(); assert.equal(saved().beat, T + 260000);
    hide(); assert.equal(saved().clean, true); assert.deepEqual(saved().ev.at(-1).slice(1), ["pagehide", ""]);
  } finally { restore(); delete document.hidden; }
});

test("fekete doboz: a 04:00-s ütemezett újraindulás tájékoztatás (nincs hibajelzés); Fully Kiosk felismerése", async () => {
  const T = at("2026-12-15T04:05:00+01:00"), end = at("2026-12-15T04:00:30+01:00");
  localStorage.setItem(KEY, JSON.stringify({ t0: end - 3600000, beat: end, clean: false, n: 9, env: "1340x800@1.5", ev: [[end - 5000, "nézet", "f2"]] }));
  window.fully = {};
  setUA("Mozilla/5.0 (Linux; Android 11; SM-T500) AppleWebKit/537.36");
  const restore = fixedClock(new Date(T).toISOString());
  try {
    const FR = await fresh("common/flight-recorder.js");
    assert.ok(FR.flightRecorderInit());
    const h = fakeHass();
    FR.flightRecorderReport(h);
    assert.deepEqual(h.calls.map((c) => c[0]), ["system_log"]);
    assert.equal(h.calls[0][2].level, "info");
    assert.equal(h.calls[0][2].message, "Main dashboard: az előző betöltés a tablet 04:00-s ütemezett ki-bekapcsolásával ért véget (nem hiba), 270 mp múlva újratöltődött. " +
      "Eszköz: Fully Kiosk (Android 11), 1340x800@1.5, 3600 mp élt, 10. betöltés. Az utolsó nyomok (a halálhoz képest): -5.0 mp nézet (f2)");
  } finally { restore(); delete window.fully; setUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15"); }
});

test("fekete doboz: nem jelent tiszta kilépés, 10 percnél régebbi, üres nyom után; rövid kiesés 04:00-kor hiba", async () => {
  const T = at("2026-12-15T15:00:00+01:00");
  const cases = [
    [{ t0: T - 60000, beat: T - 30000, clean: true, n: 1, env: "x", ev: [[T - 30000, "a", ""]] }, false],
    [{ t0: T - 3600000, beat: T - 11 * 60000, clean: false, n: 1, env: "x", ev: [[T - 11 * 60000, "a", ""]] }, false],
    [{ t0: T - 60000, beat: T - 30000, clean: false, n: 1, env: "x", ev: [] }, false],
    [{ t0: T - 60000, beat: T - 9 * 60000, clean: false, n: 1, env: "x", ev: [[T - 9 * 60000, "a", ""]] }, true],
  ];
  const restore = fixedClock(new Date(T).toISOString());
  try {
    for (const [prev, expected] of cases) {
      localStorage.setItem(KEY, JSON.stringify(prev));
      const FR = await fresh("common/flight-recorder.js");
      assert.equal(!!FR.flightRecorderInit(), expected, JSON.stringify(prev));
    }
    localStorage.setItem(KEY, "nem json");
    assert.equal((await fresh("common/flight-recorder.js")).flightRecorderInit(), null);
  } finally { restore(); }
  // 04:01-kor véget ért, de csak 60 mp kiesés: nem az ütemezett újraindulás → figyelmeztetés
  const end = at("2026-12-15T04:01:00+01:00");
  localStorage.setItem(KEY, JSON.stringify({ t0: end - 10000, beat: end, clean: false, n: 1, env: "x", ev: [[end, "a", ""]] }));
  const r2 = fixedClock(new Date(end + 60000).toISOString());
  try {
    const FR = await fresh("common/flight-recorder.js");
    FR.flightRecorderInit();
    const h = fakeHass();
    FR.flightRecorderReport(h);
    assert.equal(h.calls.find((c) => c[0] === "system_log")[2].level, "warning");
  } finally { r2(); }
});

// ---- a 3c tiszta függvényei közvetlenül (common/domain/diagnostics.js) ----------------------------------------------------
test("diagnostics: eszközfelismerés (rövid és részletes), egy helyen", async () => {
  const D = await import(pathToFileURL(path.join(SRC, "common/domain/diagnostics.js")).href);
  const ipad = "Mozilla/5.0 (iPad; CPU OS 17_1 like Mac OS X)", mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1)";
  assert.equal(D.deviceShort(ipad, false), "iPad");
  assert.equal(D.deviceShort(mac, false), "Macintosh");
  assert.equal(D.deviceShort("valami", false), "?");
  assert.equal(D.deviceShort(mac, true), "Fully Kiosk");
  assert.equal(D.deviceDetail(ipad, false), "iPad");
  assert.equal(D.deviceDetail("Mozilla/5.0 (Linux; Android 13; Pixel 7)", false), "Android 13");
  assert.equal(D.deviceDetail("Mozilla/5.0 diordnA", false), "Android (Fully)");
  assert.equal(D.deviceDetail("Mozilla/5.0 (X11; Linux x86_64)", true), "Fully Kiosk (Android)");
  assert.equal(D.deviceLabel("", mac, false, 390, 844), "Macintosh 390x844");
  assert.equal(D.deviceLabel("Minta_telefon", mac, false, 390, 844), "Minta_telefon 390x844");
});

test("diagnostics: a jelentések sora – kapcsolat előtt vár, a korlátba a várakozók is beleszámítanak", async () => {
  const D = await import(pathToFileURL(path.join(SRC, "common/domain/diagnostics.js")).href);
  const out = [], q = new D.ErrorReportQueue((r) => out.push(r.msg), 3);
  q.add("a", "p", "1"); q.add("a", "p", "2"); q.add("a", "p", "2"); q.add("a", "p", "3"); q.add("a", "p", "4");
  assert.deepEqual(out, []);
  q.flush();
  assert.deepEqual(out, ["1", "2", "3"]);
  q.add("a", "p", "5");
  assert.deepEqual(out, ["1", "2", "3"]);
  assert.equal(D.errorText(new Error("x".repeat(300))).length, 160);
  assert.equal(D.errorText(0), "?");
});

test("diagnostics: a tárolt nyom beolvasása hibás adatnál, jegyzések, szívverés", async () => {
  const D = await import(pathToFileURL(path.join(SRC, "common/domain/diagnostics.js")).href);
  assert.equal(D.readSession(null), null);
  assert.equal(D.readSession("szöveg"), null);
  assert.deepEqual(D.readSession({ ev: [[5, "a"], "rossz"], n: "3" }), { t0: 0, beat: 0, clean: false, n: 3, env: "", ev: [[5, "a", ""]] });
  const s = D.newSession(D.readSession({ n: 7 }), 1000, "1x1@1");
  assert.deepEqual(s, { t0: 1000, beat: 1000, clean: false, ev: [], prev: null, n: 8, env: "1x1@1" });
  assert.equal(D.lastAt(null), 0);
  const ev = [];
  for (let i = 0; i < 17; i++) D.addMark(ev, i, "k", i);
  assert.equal(ev.length, 16); assert.deepEqual(ev[0], [1, "k", "1"]);
  assert.equal(D.beatDue({ t0: 0, beat: 170000 }, 179999), true);
  assert.equal(D.beatDue({ t0: 0, beat: 170000 }, 200000), false);
  assert.equal(D.beatDue({ t0: 0, beat: 141000 }, 200000), true);
  assert.equal(D.suspectPrevious({ t0: 0, beat: 0, clean: false, n: 1, env: "", ev: [[0, "a", ""]], prev: null }, 1000).prev, undefined);
});
