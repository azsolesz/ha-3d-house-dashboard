#!/usr/bin/env node
// =====================================================================================================================
// layers.mjs – a forrás rétegszabályainak ellenőrzése. Az importokból (statikus és dinamikus) megnézi, hogy minden mappa csak a megengedett
// mappákból importál-e, és nincs-e körkörös import. Az új mappák (core/, model/, domain/, ui/) megjelenésekor a RULES-ba fel kell venni őket.
// Használat: node layers.mjs [--strict] alapból csak figyelmeztet (kilépési kód 0); --strict: szabálysértésnél 1 – kiadás előtt így érdemes
// futtatni (rossz irányú import esetén ne készüljön kiadás). Azt is ellenőrzi, hogy a HA-hívások (callWS, callApi, feliratkozás, hass.callService)
// csak a common/ha-compat.js-en át mennek.
// =====================================================================================================================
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
const PUBLIC_FILES = { "house-view": ["house-view/house-view.js"] };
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
// kódjának másolata (a kamerákkal beszél, nem a HA-val), kimarad.
const HA_GATE = "common/ha-compat.js", HA_EXEMPT = new Set([HA_GATE, "camera/video-rtc.js"]);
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

console.log(`rétegek: ${files.length} fájl, ${edges.length} belső import`);
if (!errors.length) console.log("rendben – nincs szabálysértés");
else { console.log(`${errors.length} szabálysértés:`); for (const h of errors) console.log("  " + h); }
if (errors.length && process.argv.includes("--strict")) process.exit(1);
