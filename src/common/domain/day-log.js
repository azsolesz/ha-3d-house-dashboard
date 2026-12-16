// common/domain/day-log.js – „mi történt ma”: a nap eseményei a HA állapot-előzményéből. Tiszta függvények (egységteszt:
// tools/test/day-log.test.mjs); a lekérés az értesítések ablakáé (cards/notifications-card.js), a napi összesítő a domain/day-summary.js.
// A tévé nincs a sorok között (naponta sokszor ki-be kapcsol, elárasztaná a listát) – az az összesítőben van.
// opt: { sleep?: { entity, name }, people?: [{ entity, name }] } – nevek csak a kártya beállításából (a csomag nyilvános).
// Forrás: history/history_during_period tömör válasza – entitásonként [{ s: állapot, lu / lc: mikortól (unix mp) }, …]; az első elem a nap kezdetén
// fennálló állapot, az nem esemény. Az „unavailable” / „unknown” szakasz (HA-újraindítás) nem változás: az utolsó ismert állapothoz mérünk.
import { E } from "../model/entities.js";
import { hmPad } from "../core/format.js";

// Az előzmény tömör alakja és a napló sorai.
/** egy állapot az előzményben: s állapot, lu / lc mikortól (unix mp) @typedef {{ s: string, lu: number, lc?: number }} HistRow */
/** entitásonként a sorok @typedef {Record<string, HistRow[] | undefined>} History */
/** @typedef {{ from: string, to: string, at: number, until: number | null }} Change */
/** @typedef {{ from: number, to: number }} Span */
/** a kártya beállításából (nevek csak onnan) @typedef {{ sleep?: { entity?: string, name?: string }, people?: { entity: string, name: string }[] }} DayLogOpt */
/** egy sor a naplóban; end: csak számolás közben (a kint tartózkodás vége), a végén törlődik
 * @typedef {{ at: number, icon: string, rgb: string, title: string, text: string, camera?: string, end?: number }} DayRow */

export const MERGE_S = 600; // ugyanazon a helyen 10 percen belüli észlelések egy sorba kerülnek (a kamera egy kint tartózkodást sok rövid darabban jelez)
export const RGB = { gate: "240,198,116", ring: "230,194,122", person: "126,196,230", wash: "111,168,220", dry: "232,161,90", ok: "140,197,154", crit: "239,107,94", night: "150,170,240", vacuum: "184,196,208", tv: "169,155,214", climate: "126,196,230" };
const TOGETHER_S = 180; // ennyin belül együtt mentek el / értek haza; ennél rövidebb távollét a helymeghatározás ugrása
const PLACES = [[E.personAtGate, "Valaki a kapu előtt", "cam_3"], [E.personFrontYard, "Valaki az első udvaron", "cam_1"], [E.personBackGarden, "Valaki a hátsó kertben", "cam_2"]];
/** @type {Record<string, string>} */
const ARMED = { armed_night: "éjszakai mód", armed_away: "távol mód", armed_home: "otthon mód" };
// a napló forrásai: a változásukra kell újrakérni; a lekérésbe az összesítő részletei is bekerülnek (day-summary.js)
/** @param {DayLogOpt} [opt] */
export const dayLogEntities = (opt = {}) => [E.gateState, E.alarm, E.doorbellRing, E.washerRunning, E.dryerRunning, E.waterLeak, E.heatingFault, E.vacuum, E.heatingMixedActive,
  ...PLACES.map(([id]) => id), ...(opt.sleep?.entity ? [opt.sleep.entity] : []), ...(opt.people || []).map((p) => p.entity)];

// az állapotváltások: [{ from, to, at, until }] (unix mp; until: a következő váltásig, a még tartónál null)
/** @param {HistRow[] | null | undefined} rows @returns {Change[]} */
export function changesOf(rows) {
  /** @type {Change[]} */
  const out = [];
  /** @type {string | undefined} */
  let prev;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || r.s === "unavailable" || r.s === "unknown" || r.s === prev) continue;
    const at = r.lc ?? r.lu; // lc: csak akkor van a válaszban, ha eltér az utolsó frissítéstől
    if (prev !== undefined) { if (out.length) out[out.length - 1].until = at; out.push({ from: prev, to: r.s, at, until: null }); }
    prev = r.s;
  }
  return out;
}

// azok a szakaszok, amikor az állapot megfelel: [{ from, to }] (unix mp), a napra vágva; a most is tartó vége a nap (vagy a mostani pillanat) vége.
// A 10 percnél rövidebb kiesés (újraindítás) alatt az utolsó ismert állapot él, a hosszabb alatt nem számolunk.
// merge: ennyi mp-nél rövidebb szünet nem bontja ketté a szakaszt.
/** @param {HistRow[] | null | undefined} rows @param {(s: string) => boolean} match @param {number} start @param {number} end @param {number} [merge]
 *  @returns {Span[]} */
export function spansOf(rows, match, start, end, merge = 0) {
  /** @type {Span[]} */
  const out = [];
  const gone = (/** @type {string} */ s) => s === "unavailable" || s === "unknown", list = (Array.isArray(rows) ? rows : []).filter(Boolean).map((r) => ({ s: r.s, at: r.lc ?? r.lu }));
  const seq = list.filter((r, i) => !gone(r.s) || (list.slice(i + 1).find((x) => !gone(x.s))?.at ?? end) - r.at > MERGE_S);
  seq.forEach((r, i) => {
    const from = Math.max(start, r.at), to = Math.min(end, seq[i + 1]?.at ?? end), last = out[out.length - 1];
    if (gone(r.s) || !match(r.s) || to <= from) return;
    if (last && from - last.to <= merge) last.to = to; else out.push({ from, to });
  });
  return out;
}
/** @param {Span[]} spans */
export const sumOf = (spans) => spans.reduce((n, x) => n + x.to - x.from, 0);
// a porszívó útjai: a rövid megállás (szoba váltása, elakadás) nem új út; area: a végén mutatott terület (m²), ha ismert
/** @param {History | null | undefined} history @param {number} start @param {number} end */
export const cleanings = (history, start, end) => spansOf(history?.[E.vacuum], (s) => s === "cleaning", start, end, MERGE_S).map((x) => ({ ...x,
  area: Math.max(0, ...(history?.[E.vacuumCleanArea] || []).filter((r) => (r.lc ?? r.lu) > x.from && (r.lc ?? r.lu) <= x.to + 120).map((r) => parseFloat(r.s)).filter(Number.isFinite)) }));
/** @param {number} m2 */
export const areaText = (m2) => (m2 >= 1 ? `${Math.round(m2)} m²` : "");
// az alvás szakaszai: a rövid ébredés nem bontja, a 10 percnél rövidebb alvás nem számít
/** @param {History | null | undefined} history @param {string} entity @param {number} start @param {number} end */
export const sleeps = (history, entity, start, end) => spansOf(history?.[entity], (s) => s === "on", start, end, MERGE_S).filter((x) => x.to - x.from >= MERGE_S);

/** @param {number} s */
const clock = (s) => hmPad(new Date(s * 1000));
/** @param {number} s */
export const minutes = (s) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} perc` : `${Math.floor(m / 60)} óra${m % 60 ? ` ${m % 60} perc` : ""}`; };

// a nap sorai, a legfrissebb elöl: [{ at, icon, rgb, title, text, camera? }]
/** @param {History | null | undefined} history @param {DayLogOpt} [opt] @param {number} [start] @param {number} [end] @returns {DayRow[]} */
export function dayLog(history, opt = {}, start = 0, end = Date.now() / 1000) {
  /** @type {DayRow[]} */
  const out = [];
  const of = (/** @type {string} */ id) => changesOf(history?.[id]);
  // kapu: egy nyitás–zárás egy sor
  /** @type {DayRow | null} */
  let open = null;
  for (const c of of(E.gateState)) {
    if (c.to === "Zárva") { if (open) { open.text = `zárva ${clock(c.at)}`; open = null; } continue; }
    if (!open) out.push((open = { at: c.at, icon: "mdi:gate-open", rgb: RGB.gate, title: "Kinyílt a kapu", text: "még nyitva" }));
  }
  for (const c of of(E.alarm)) {
    if (c.to === "triggered") out.push({ at: c.at, icon: "mdi:shield-alert", rgb: RGB.crit, title: "Riasztás!", text: "" });
    else if (c.to.startsWith("armed")) out.push({ at: c.at, icon: c.to === "armed_night" ? "mdi:shield-moon" : "mdi:shield-lock", rgb: c.to === "armed_night" ? RGB.night : RGB.gate, title: "Riasztó élesítve", text: ARMED[c.to] || "" });
    // a megszakított élesítés (arming → disarmed) nem kikapcsolás
    else if (c.to === "disarmed" && c.from !== "arming") out.push({ at: c.at, icon: "mdi:shield-off-outline", rgb: RGB.ok, title: "Riasztó kikapcsolva", text: "" });
  }
  for (const c of of(E.doorbellRing)) if (c.to === "on") out.push({ at: c.at, icon: "mdi:doorbell", rgb: RGB.ring, title: "Csengettek", text: "", camera: "cam_3" });
  for (const [id, icon, rgb, title] of [[E.washerRunning, "mdi:washing-machine", RGB.wash, "Kész a mosás"], [E.dryerRunning, "mdi:tumble-dryer", RGB.dry, "Kész a szárítás"]]) {
    const list = of(id);
    list.forEach((c, i) => { if (c.to === "off") out.push({ at: c.at, icon, rgb, title, text: i ? minutes(c.at - list[i - 1].at) : "" }); });
  }
  for (const [id, icon, title] of [[E.waterLeak, "mdi:water-alert", "Vízszivárgás"], [E.heatingFault, "mdi:radiator-off", "Fűtéshiba"]]) {
    for (const c of of(id)) if (c.to === "on") out.push({ at: c.at, icon, rgb: RGB.crit, title, text: c.until ? `${minutes(c.until - c.at)} után rendben` : "még tart" });
  }
  for (const x of cleanings(history, start, end)) {
    if (x.to < end) out.push({ at: x.to, icon: "mdi:robot-vacuum", rgb: RGB.vacuum, title: "Kész a porszívózás", text: [minutes(x.to - x.from), areaText(x.area)].filter(Boolean).join(" · ") });
  }
  for (const x of spansOf(history?.[E.heatingMixedActive], (s) => s === "on", start, end, MERGE_S)) {
    if (x.from > start) out.push({ at: x.from, icon: "mdi:pine-tree-fire", rgb: RGB.dry, title: "Begyújtva", text: "" });
    if (x.to < end) out.push({ at: x.to, icon: "mdi:pine-tree-fire", rgb: RGB.dry, title: "Leégett a tűz", text: x.from > start ? `${minutes(x.to - x.from)} után` : "" });
  }
  if (opt.sleep?.entity) {
    for (const x of sleeps(history, opt.sleep.entity, start, end)) {
      if (x.from > start) out.push({ at: x.from, icon: "mdi:sleep", rgb: RGB.night, title: `${opt.sleep.name} elaludt`, text: "" });
      if (x.to < end) out.push({ at: x.to, icon: "mdi:baby-face-outline", rgb: RGB.night, title: `${opt.sleep.name} felébredt`, text: x.from > start ? `${minutes(x.to - x.from)} alvás` : "" });
    }
  }
  out.push(...trips(history, opt.people || [], start, end));
  for (const [id, title, camera] of PLACES) {
    /** @type {(DayRow & { end: number }) | null} */
    let g = null;
    for (const c of of(id)) {
      if (c.to !== "on") continue;
      if (g && c.at - g.end <= MERGE_S) g.end = c.until ?? Infinity;
      else { g = { at: c.at, end: c.until ?? Infinity, icon: "mdi:account", rgb: RGB.person, title, text: "", camera }; out.push(g); }
    }
  }
  for (const x of out) if (x.end !== undefined) { x.text = x.end === Infinity ? "most is" : clock(x.end) === clock(x.at) ? "" : `${clock(x.end)}-ig`; delete x.end; }
  return out.sort((a, b) => b.at - a.at);
}
// ki mikor ment el és ért haza; akik együtt mennek, egy sorban. A távollét hossza a hazaérkezésnél látszik.
/** @param {History | null | undefined} history @param {{ entity: string, name: string }[]} people @param {number} start @param {number} end @returns {DayRow[]} */
function trips(history, people, start, end) {
  const ev = people.flatMap((p) => spansOf(history?.[p.entity], (s) => s !== "home", start, end, TOGETHER_S).filter((x) => x.to - x.from >= TOGETHER_S).flatMap((x) => [
    ...(x.from > start ? [{ at: x.from, home: false, name: p.name, text: "" }] : []),
    ...(x.to < end ? [{ at: x.to, home: true, name: p.name, text: x.from > start ? `${minutes(x.to - x.from)} után` : "" }] : [])])).sort((a, b) => a.at - b.at);
  /** @type {{ at: number, home: boolean, name: string, text: string, names: string[] }[]} */
  const groups = [];
  for (const e of ev) {
    const g = groups.find((x) => x.home === e.home && e.at - x.at <= TOGETHER_S && !x.names.includes(e.name));
    if (g) g.names.push(e.name); else groups.push({ ...e, names: [e.name] });
  }
  return groups.map((g) => ({ at: g.at, icon: g.home ? "mdi:home-import-outline" : "mdi:home-export-outline", rgb: g.home ? RGB.ok : RGB.ring, text: g.text,
    title: `${g.names.join(" és ")} ${g.home ? (g.names.length > 1 ? "hazaértek" : "hazaért") : g.names.length > 1 ? "elmentek" : "elment"}` }));
}
// a lekérendő időszak: 0 = ma (mostanáig), 1 = tegnap
/** @param {number} back @param {number} [now] @returns {{ start: Date, end: Date }} */
export function dayRange(back, now = Date.now()) {
  const d = new Date(now), start = (/** @type {number} */ n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);
  return { start: start(back), end: back ? start(back - 1) : d };
}
