#!/usr/bin/env node
// layers.mjs – a forrás rétegszabályainak ellenőrzése.
// Az importokból (statikus és dinamikus) megnézi, hogy minden mappa csak a megengedett mappákból importál-e, és nincs-e körkörös
// import. A szabályok: a lenti RULES tábla. Az új mappák (core/, model/
// domain/, ui/) a refaktor 3. lépésével jönnek; ha megjelennek, a RULES-ba fel kell venni őket.
// Használat: node layers.mjs [--strict] alapból csak figyelmeztet (kilépési kód 0); --strict: szabálysértésnél 1 – a release.mjs így futtatja
// azt is: HA-hívás (callWS, callApi, feliratkozás, hass.callService) csak a common/ha-compat.js-en át.
// (architektúra 3a): a motor nyilvános fájlja (engine/engine.js) is kötött; a HA-függés további formái (elem-regisztráció, browser_mod /
// ll-custom esemény, browser_mod-adat) csak a ha-compat-ban – a mostani eltérések a HA_DEBT listában, a számuk csak csökkenhet.
// (3e): a házkép rétegei a motort csak a jelenet (house-view/scene.js) szűk felületén át érik el (ENGINE_OWNERS).
// (3b): a megvalósítás a common/ha/ alatt (csak a ha-compat.js kapu importálhatja); a HA_DEBT üres, a kártyaválasztó (customCards) is
// HA-függésnek számít; egyetlen indokolt kivétel a betöltő saját regisztrációja (HA_FORM_EXEMPT).
//            node layers.mjs --map leltár: fájlonként a HA-függés, a globális DOM-használat és a házkép motorhívásai (csak kiír)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = process.env.HOUSE_SRC || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src"); // HOUSE_SRC: más forrásfa
// mappa → ahonnan importálhat (a saját mappáját mindig)
const RULES = {
  common: [],
  engine: ["common"],
  camera: ["common"],
  cards: ["common", "camera"],
  "house-view": ["common", "engine", "camera"],
  dashboard: ["common", "house-view"],
  "room-panel": ["common"],
  sky: ["common"],
  entries: ["*"],
};
// a más mappából is importálható „nyilvános” fájlok (a többi belső)
const PUBLIC_FILES = { "house-view": ["house-view/house-view.js"], engine: ["engine/engine.js"] };
// akik nem importálják, de futás közben megkapják az elemét (a motor a nézet elemét „card”-ként kapja: engine.attach) – a belső tagjait ők sem használhatják
const RUNTIME_USERS = { "house-view": ["engine"] };
// önálló részek: egy-egy osztály a saját fájljában, saját állapottal; a belső (aláhúzásos) tagjait csak ő maga használja. A kulcs a rész
// fájlja, az érték: ahogy a ház (house-view.js) eléri – a „<elérés>._név” alak hiba más fájlban, ha a _név a rész belső tagja (pl.
// this._camLog._L): a rész nyilvános metódusait kell hívni. (Csak az elérésen át nézzük: a gyakori nevek – _timer, _anchor, _fit –
// DOM-elemeken is előfordulnak, ott nem a részhez tartoznak.)
const UNITS = {
  "house-view/camera-log.js": "_camLog",
  "house-view/trash.js": "_trash",
  "house-view/tv.js": "_tv",
  "house-view/drafts.js": "_draft",
  "house-view/alarms.js": "_alarms",
  "house-view/lights.js": "_lights",
  "house-view/covers.js": "_covers",
  "house-view/climate.js": "_climate",
  "house-view/device-popup.js": "_devPop",
  "house-view/room-popup.js": "_roomPop",
  "house-view/cameras.js": "_cams",
  "house-view/camera-fullscreen.js": "_camFs",
  "house-view/room-cameras.js": "_roomCams",
  "house-view/camera-popup.js": "_camPop",
  "house-view/camera-alerts.js": "_camAlerts",
  "house-view/popups.js": "_viewPopups",
  "dashboard/alarm.js": "_alarm",
  "dashboard/pages.js": "_pages",
  "dashboard/camera-link.js": "_camLink",
  "dashboard/dialogs.js": "_dialogs",
  "dashboard/device-link.js": "_deviceLink",
  "dashboard/idle.js": "_idle",
  "dashboard/perf-overlay.js": "_perf",
  "dashboard/camera-tiles.js": "_camTiles",
  "dashboard/dock-actions.js": "_dock",
  "dashboard/heat-map.js": "_map",
  "dashboard/header.js": "_header",
  "dashboard/interaction.js": "_interaction",
  "dashboard/popups.js": "_popups",
  "dashboard/reminders.js": "_reminders",
  "dashboard/state-render.js": "_stateRender",
  "dashboard/weather-background.js": "_bg",
  "house-view/vacuum.js": "_vac",
  "house-view/vacuum-popup.js": "_vacPop",
};

const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "__pycache__") walk(p); } else if (/\.m?js$/.test(e.name)) files.push(p); } })(SRC);
const top = (rel) => (rel.includes("/") ? rel.split("/")[0] : "(gyökér)");
const edges = [];
for (const f of files) {
  const s = fs.readFileSync(f, "utf8"), rel = path.relative(SRC, f);
  const specs = [...s.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?:[^;"'`]*?\s+from\s+)?["']([^"']+)["']/g), ...s.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
  for (const sp of specs) if (sp.startsWith(".")) edges.push([rel, path.relative(SRC, path.resolve(path.dirname(f), sp))]);
}

const errors = [];
for (const [a, b] of edges) {
  const fa = top(a), fb = top(b);
  if (fa === fb) continue;
  const ok = RULES[fa];
  if (!ok) { errors.push(`${a} → ${b}: a(z) „${fa}” mappára nincs szabály`); continue; }
  if (ok.includes("*")) continue;
  if (!ok.includes(fb)) { errors.push(`${a} → ${b}: „${fa}” nem importálhat „${fb}”-ból`); continue; }
  if (PUBLIC_FILES[fb] && !PUBLIC_FILES[fb].includes(b)) errors.push(`${a} → ${b}: „${fb}” belső fájlja (nyilvános csak: ${PUBLIC_FILES[fb].join(", ")})`);
}

// körkörös importok (Tarjan)
const g = {}; for (const [a, b] of edges) (g[a] ??= []).push(b);
let idx = 0; const st = [], on = new Set(), ix = {}, low = {}, cycles = [];
const sc = (v) => {
  ix[v] = low[v] = idx++; st.push(v); on.add(v);
  for (const w of g[v] || []) { if (ix[w] === undefined) { sc(w); low[v] = Math.min(low[v], low[w]); } else if (on.has(w)) low[v] = Math.min(low[v], ix[w]); }
  if (low[v] === ix[v]) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); if (c.length > 1) cycles.push(c); }
};
for (const v of Object.keys(g)) if (ix[v] === undefined) sc(v);
for (const c of cycles) errors.push(`körkörös import: ${c.join(" ⇄ ")}`);

// belső tagok elérése futás közben: az import-szabály nem látja, ha egy mappa egy másik mappa elemének belső (aláhúzásos) mezőjét vagy
// metódusát használja (pl. a keret: view._openPopupId = …; view._update()). Ahol egy mappának nyilvános fájlja van (PUBLIC_FILES), az
// onnan importáló mappákban a „valami._név” alak hiba, ha a _név annak a mappának egy belső tagja (this._név vagy _név() metódus). A
// this saját tagjai és a saját elemekre tett jelzők (pl. el._out) nem számítanak, ha a név ott nem belső tag.

// a sorban minden „<kifejezés>._név” előfordulás, ahol a _név a priv halmazban van, és a kifejezés nem maga a this (a láncokat is végignézi:
// this._camLog._L, this._floors.k3.el._update) – visszaadja: [kifejezés, név]
const foreignPrivate = (line, priv) => {
  const out = [];
  for (const m of line.matchAll(/\??\.(_[A-Za-z]\w*)\b/g)) {
    if (!priv.has(m[1])) continue;
    const pre = line.slice(0, m.index), obj = (pre.match(/[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*|\[[^\]]*\])*\??$/) || [""])[0];
    if (!obj || /^this\??$/.test(obj)) continue;
    out.push([obj, m[1]]);
  }
  return out;
};
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
for (const owner of Object.keys(PUBLIC_FILES)) {
  const priv = new Set();
  // az önálló részek (UNITS) belső nevei nem a mappa elemén vannak – nem számítanak (pl. a huzat _fit-je ≠ a motor nézetének _fit-je)
  for (const p of files.filter((x) => top(path.relative(SRC, x)) === owner && !(path.relative(SRC, x) in UNITS))) {
    const t = stripComments(fs.readFileSync(p, "utf8"));
    for (const m of t.matchAll(/this\.(_[A-Za-z]\w*)/g)) priv.add(m[1]);
    for (const m of t.matchAll(/^\s{2}(_[A-Za-z]\w*)\s*\(/gm)) priv.add(m[1]);
  }
  for (const [folder, allowed] of Object.entries(RULES)) {
    if (folder === owner || !(allowed.includes(owner) || RUNTIME_USERS[owner]?.includes(folder))) continue;
    for (const p of files.filter((x) => top(path.relative(SRC, x)) === folder)) {
      const rel = path.relative(SRC, p);
      stripComments(fs.readFileSync(p, "utf8")).split("\n").forEach((line, i) => {
        for (const [obj, name] of foreignPrivate(line, priv)) {
          errors.push(`${rel}:${i + 1} → ${obj}.${name}: „${owner}” belső tagja (a nyilvános felületét kell használni: ${PUBLIC_FILES[owner].join(", ")})`);
        }
      });
    }
  }
}

for (const [unit, via] of Object.entries(UNITS)) {
  const folders = ["house-view", "dashboard"], viaRe = new RegExp(`(^|\\.)${via}\\??$`);
  const up = path.join(SRC, unit);
  if (!fs.existsSync(up)) { errors.push(`${unit}: az önálló rész fájlja nem létezik (UNITS)`); continue; }
  const ut = stripComments(fs.readFileSync(up, "utf8")), priv = new Set();
  for (const m of ut.matchAll(/this\.(_[A-Za-z]\w*)/g)) priv.add(m[1]);
  for (const m of ut.matchAll(/^\s{2}(_[A-Za-z]\w*)\s*\(/gm)) priv.add(m[1]);
  for (const p of files.filter((x) => folders.includes(top(path.relative(SRC, x))) && path.relative(SRC, x) !== unit)) {
    const rel = path.relative(SRC, p);
    stripComments(fs.readFileSync(p, "utf8")).split("\n").forEach((line, i) => {
      for (const [obj, name] of foreignPrivate(line, priv)) {
        if (!viaRe.test(obj)) continue;
        errors.push(`${rel}:${i + 1} → ${obj}.${name}: a(z) ${unit} önálló rész belső tagja (a nyilvános metódusait kell hívni)`);
      }
    });
  }
}

// HA-hívások csak a common/ha-compat.js-en át: egy HA-frissítés okozta változást egy helyen kell javítani, és a hibák egy úton jelentkeznek.
// Hiba, ha egy fájl maga hívja a hass websocket-, REST- vagy feliratkozó függvényét, vagy a hass.callService-t. A házkép és a keret saját
// parancsküldője (H.callService, this._host.callService) a ha-compat callService-ét hívja, az rendben van. A camera/video-rtc.js a go2rtc
// kódjának másolata (a kamerákkal beszél, nem a HA-val), kimarad. (architektúra 3b): a ha-compat.js csak kapu (név szerinti továbbadás); a
// megvalósítás a common/ha/ alatt van – ezek a fájlok érhetnek a HA-hoz, és csak a kapu importálhatja őket (a többi réteg a kapun át, így a
// nyilvános felület egy helyen látszik).
const HA_GATE = "common/ha-compat.js", HA_DIR = "common/ha/";
const isHaFile = (rel) => rel === HA_GATE || rel.startsWith(HA_DIR);
const HA_EXEMPT = { has: (rel) => isHaFile(rel) || rel === "camera/video-rtc.js" };
for (const [a, b] of edges) if (b.startsWith(HA_DIR) && !isHaFile(a)) errors.push(`${a} → ${b}: a common/ha/ belső fájlja (a ${HA_GATE} kapun át kell)`);
const HOST_CALLERS = /^(H|host|this\._host)$/;
for (const f of files) {
  const rel = path.relative(SRC, f);
  if (HA_EXEMPT.has(rel)) continue;
  stripComments(fs.readFileSync(f, "utf8")).split("\n").forEach((line, i) => {
    for (const m of line.matchAll(/\??\.(callWS|callApi|subscribeMessage|subscribeEvents|sendMessagePromise)\s*\(/g))
      errors.push(`${rel}:${i + 1} → .${m[1]}(): közvetlen HA-hívás (a ${HA_GATE} függvényén át kell)`);
    for (const m of line.matchAll(/([A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)*)\??\.callService\s*\(/g))
      if (!HOST_CALLERS.test(m[1])) errors.push(`${rel}:${i + 1} → ${m[1]}.callService(): közvetlen HA-hívás (a ${HA_GATE} callService-én át kell)`);
  });
}

// A HA-függés további formái: a HA vagy a browser_mod belső szerkezetére épülő kód is csak a ha-compat-ban legyen, hogy egy HA- /
// browser_mod-frissítés egy helyen legyen javítható. HA_DEBT: az ismert eltérések fájlonként és fajtánként (a 3b lépés óta üres: mind a
// ha-compat segédjeire cserélve). Új eltérés hiba; ha egy szám csökkent, a listát is csökkenteni kell (így a lista mindig pontos).
// HA_FORM_EXEMPT: szándékos, indokolt kivétel – a betöltő (entries/loader.js) import nélküli, önálló kis csomag (a tesztje is nyersen futtatja),
// ezért maga regisztrálja a <house-dashboard> elemet és a kártyaválasztó sorát (customElements.get-tel őrizve, mint a defineElement).
const HA_FORMS = [
  ["elem-regisztráció", /customElements\.define\s*\(/g, "a ha-compat defineElement-je kell"],
  ["ll-custom esemény", /["']ll-custom["']/g, "a ha-compat popup- / browser_mod-segédje kell"],
  ["browser_mod-adat", /\??\.browser_mod\b/g, "a browser_mod popup-adatát a ha-compat olvassa"],
  ["browser_mod-azonosító", /browser_mod-browser-id/g, "az eszközazonosítót a ha-compat adja"],
  ["kártyaválasztó", /\bcustomCards\b/g, "a ha-compat defineElement-jének card paramétere kell"],
];
const HA_DEBT = {
  // "fájl|fajta": darab – (3b) óta üres; új tétel csak indokolt, átmeneti eltérésnek kerülhet ide
};
const HA_FORM_EXEMPT = new Set(["entries/loader.js|elem-regisztráció", "entries/loader.js|kártyaválasztó"]);
const haForms = {};
for (const f of files) {
  const rel = path.relative(SRC, f);
  if (HA_EXEMPT.has(rel)) continue;
  const t = stripComments(fs.readFileSync(f, "utf8"));
  for (const [kind, re] of HA_FORMS) { const n = [...t.matchAll(re)].length; if (n && !HA_FORM_EXEMPT.has(`${rel}|${kind}`)) haForms[`${rel}|${kind}`] = n; }
}
for (const [key, n] of Object.entries(haForms)) {
  const [rel, kind] = key.split("|"), known = HA_DEBT[key] || 0, hint = HA_FORMS.find((x) => x[0] === kind)[2];
  if (n > known) errors.push(`${rel} → ${kind}: ${n} hely${known ? ` (ismert: ${known})` : ""} – ${hint}`);
}
for (const [key, known] of Object.entries(HA_DEBT)) {
  const n = haForms[key] || 0;
  if (n < known) errors.push(`HA_DEBT[${key}]: ${known} helyett már csak ${n} – csökkentsd a listát (layers.mjs)`);
}

// A két mag: a házkép és a keret új funkciója önálló rész legyen (saját osztály, host felület, UNITS), ne újabb mixin a mag osztályán – a
// mixin a mag összes mezőjét látja, és a belső kapcsolatai rejtve maradnak. Hiba, ha a mag applyMixins-listája bővül; a lista szűkülhet (egy
// mixin önálló résszé alakításakor innen is ki kell venni).
const CORE_MIXINS = {
  "house-view/house-view.js": ["HouseView", ["StageMixin", "MarkersMixin", "RenderStateMixin", "EngineSyncMixin", "ClimateViewMixin"]],
  "dashboard/house-dashboard.js": ["HouseDashboard", ["FloorsMixin", "LevelSwitchMixin", "LayoutMixin"]],
};
for (const [rel, [cls, allowed]] of Object.entries(CORE_MIXINS)) {
  const t = stripComments(fs.readFileSync(path.join(SRC, rel), "utf8"));
  const calls = [...t.matchAll(new RegExp(`applyMixins\\(\\s*${cls}\\s*,([^)]*)\\)`, "g"))];
  if (!calls.length) { errors.push(`${rel}: nem találom az applyMixins(${cls}, …) sort (CORE_MIXINS)`); continue; }
  for (const c of calls) for (const name of c[1].split(",").map((x) => x.trim()).filter(Boolean))
    if (!allowed.includes(name)) errors.push(`${rel} → applyMixins(${cls}, … ${name}): új mixin a magon – önálló résszé kell írni (host felület, UNITS)`);
}

// A házkép 3D-s jelenete: a motort és a nézetét (this._engine, this._view3d, a host engine() / view() függvénye) csak a mag életciklus-része
// (house-view.js, stage.js: attach / detach / forgatás), az állapot átadása (engine-sync.js) és a jelenet (scene.js) fogja; a rétegek és a
// jelölők a jelenet szűk felületén át vetítenek, kérdezik a takarást (host.scene() / this._scene).
const ENGINE_OWNERS = new Set(["house-view/house-view.js", "house-view/stage.js", "house-view/engine-sync.js", "house-view/scene.js"]);
const ENGINE_DIRECT_RE = /\bthis\._engine\b|\bthis\._view3d\b|\._host\.engine\(\)|\._host\.view\(\)|\bH0?\.(?:engine|view)\(\)/g;
for (const f of files.filter((x) => top(path.relative(SRC, x)) === "house-view")) {
  const rel = path.relative(SRC, f).split(path.sep).join("/");
  if (ENGINE_OWNERS.has(rel)) continue;
  const n = [...stripComments(fs.readFileSync(f, "utf8")).matchAll(ENGINE_DIRECT_RE)].length;
  if (n) errors.push(`${rel}: ${n}× közvetlen motor / nézet – a házkép jelenetén át (scene.js: host.scene() / this._scene)`);
}

// leltár (--map): a határon átnyúló hívások fájlonként – a 3. ütem feltérképezése; csak kiír, nem hiba
if (process.argv.includes("--map")) {
  const DOM_RE = /document\.(querySelector(?:All)?|getElementById|body|documentElement|addEventListener|head|activeElement|createElement|hidden|visibilityState|fonts)\b/g;
  const ENG_RE = /(?:\beng|this\._engine|this\.engine)\??\.([A-Za-z]\w*)/g;
  console.log("== HA-függés a ha-compat-on kívül (fájl → fajta: darab)");
  for (const [key, n] of Object.entries(haForms).sort()) console.log(`  ${key.replace("|", " → ")}: ${n}`);
  console.log("== globális DOM (document.*) fájlonként");
  const dom = files.map((f) => [path.relative(SRC, f), [...stripComments(fs.readFileSync(f, "utf8")).matchAll(DOM_RE)].length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  for (const [rel, n] of dom) console.log(`  ${rel}: ${n}`);
  console.log("== a házkép motorhívásai (house-view fájl → motortagok)");
  for (const f of files.filter((x) => top(path.relative(SRC, x)) === "house-view")) {
    const names = [...new Set([...stripComments(fs.readFileSync(f, "utf8")).matchAll(ENG_RE)].map((m) => m[1]))].sort();
    if (names.length) console.log(`  ${path.relative(SRC, f)}: ${names.join(", ")}`);
  }
}

console.log(`rétegek: ${files.length} fájl, ${edges.length} belső import`);
if (!errors.length) console.log("rendben – nincs szabálysértés");
else { console.log(`${errors.length} szabálysértés:`); for (const h of errors) console.log("  " + h); }
if (errors.length && process.argv.includes("--strict")) process.exit(1);
