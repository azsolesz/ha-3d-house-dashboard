// common/domain/day-summary.js – a nap összesítője a „Mi történt?” napló fölött: mennyit ment a tévé, a porszívó,
// a mosás, a fa-fűtés, a klímák, mennyit aludt a gyerek, hányszor nyílt a kapu. Tiszta függvények (egységteszt: tools/test/day-log.test.mjs);
// a forrás ugyanaz az előzmény, amiből a napló készül (domain/day-log.js – a szakaszok szabályai is ott).
import { E } from "../model/entities.js";
import { hmPad } from "../core/format.js";
import { RGB, dayLogEntities, changesOf, spansOf, sumOf, cleanings, areaText, sleeps, minutes } from "./day-log.js";

const MIN_S = 60; // az ennél rövidebb használat (véletlen bekapcsolás) nem kap sort
const APP_MIN_S = 300, APPS = 3;
const ACS = [[E.acGree, "Nappali klíma"], [E.acGround, "Földszint klíma"], [E.acUpstairs, "Emelet klíma"]];
/** egy sor az összesítőben @typedef {{ id: string, icon: string, rgb: string, title: string, value: string, sub: string }} SummaryRow */
/** @typedef {import("./day-log.js").History} History @typedef {import("./day-log.js").DayLogOpt} DayLogOpt @typedef {import("./day-log.js").Span} Span */
/** @param {string} s */
const isOn = (s) => s === "on";

// minden, ami a lekéréshez kell: a napló forrásai és az összesítő részletei
/** @param {DayLogOpt} [opt] */
export const dayEntities = (opt) => [...new Set([...dayLogEntities(opt), E.vacuumCleanArea, E.tvLivingOn, E.tvHallOn, E.tvLivingApp, ...ACS.map(([id]) => id)])];

// a tévé ideje alkalmazásonként (csak amíg a tévé be volt kapcsolva); a fel nem ismert alkalmazás (csomagnév) „egyéb”
/** @param {History | null | undefined} history @param {Span[]} on @param {number} start @param {number} end */
function appTimes(history, on, start, end) {
  /** @type {Map<string, number>} */
  const sum = new Map();
  const rows = history?.[E.tvLivingApp] || [];
  for (const app of new Set(rows.map((r) => r?.s))) {
    if (!app || ["ismeretlen", "unknown", "unavailable", ""].includes(app)) continue;
    const name = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/i.test(app) ? "egyéb" : app;
    let t = 0;
    for (const a of spansOf(rows, (s) => s === app, start, end)) for (const b of on) t += Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));
    sum.set(name, (sum.get(name) || 0) + t);
  }
  return [...sum].filter(([, t]) => t >= APP_MIN_S).sort((a, b) => b[1] - a[1]).slice(0, APPS).map(([n, t]) => `${n} ${minutes(t)}`).join(" · ");
}

// [{ id, icon, rgb, title, value, sub }] – ami a napon nem fordult elő, annak nincs sora
/** @param {History | null | undefined} history @param {DayLogOpt} [opt] @param {number} [start] @param {number} [end] @returns {SummaryRow[]} */
export function daySummary(history, opt = {}, start = 0, end = Date.now() / 1000) {
  /** @type {SummaryRow[]} */
  const out = [];
  const of = (/** @type {string} */ id) => spansOf(history?.[id], isOn, start, end);
  const hm = (/** @type {number} */ t) => hmPad(new Date(t * 1000)), closed = hm(end) === "00:00"; // lezárt (tegnapi) nap: ami éjfélkor tartott, 24:00-ig látszik
  const span = (/** @type {Span} */ x) => (x.to < end ? `${hm(x.from)}–${hm(x.to)}` : closed ? `${hm(x.from)}–24:00` : `${hm(x.from)} óta`);
  const add = (/** @type {string} */ id, /** @type {string} */ icon, /** @type {string} */ rgb, /** @type {string} */ title, /** @type {string} */ value, sub = "") => out.push({ id, icon, rgb, title, value, sub });
  const tv = of(E.tvLivingOn), tv2 = of(E.tvHallOn);
  if (sumOf(tv) >= MIN_S) add("tv", "mdi:television", RGB.tv, "Nappali tévé", minutes(sumOf(tv)), appTimes(history, tv, start, end));
  if (sumOf(tv2) >= MIN_S) add("tv2", "mdi:television", RGB.tv, "Hálószoba tévé", minutes(sumOf(tv2)));
  const vac = cleanings(history, start, end);
  if (sumOf(vac) >= MIN_S) add("vacuum", "mdi:robot-vacuum", RGB.vacuum, "Porszívó", minutes(sumOf(vac)), [areaText(vac.reduce((n, x) => n + x.area, 0)), vac.length > 1 ? `${vac.length} út` : ""].filter(Boolean).join(" · "));
  for (const [id, key, icon, rgb, title] of [["wash", E.washerRunning, "mdi:washing-machine", RGB.wash, "Mosás"], ["dry", E.dryerRunning, "mdi:tumble-dryer", RGB.dry, "Szárítás"]]) {
    const x = of(key);
    if (sumOf(x) >= MIN_S) add(id, icon, rgb, title, minutes(sumOf(x)), x.length > 1 ? `${x.length} adag` : "");
  }
  const fire = of(E.heatingMixedActive);
  if (sumOf(fire) >= MIN_S) add("fire", "mdi:pine-tree-fire", RGB.dry, "Fa-fűtés", minutes(sumOf(fire)), fire.length < 3 ? fire.map(span).join(", ") : "");
  for (const [id, title] of ACS) {
    const t = sumOf(spansOf(history?.[id], (s) => s !== "off", start, end));
    if (t >= MIN_S) add(id, "mdi:air-conditioner", RGB.climate, title, minutes(t));
  }
  if (opt.sleep?.entity) {
    const x = sleeps(history, opt.sleep.entity, start, end);
    if (x.length) add("sleep", "mdi:sleep", RGB.night, `${opt.sleep.name} alvása`, minutes(sumOf(x)), x.map(span).join(", "));
  }
  let open = false, gates = 0;
  for (const c of changesOf(history?.[E.gateState])) { if (c.to === "Zárva") open = false; else if (!open) { open = true; gates += c.from === "Zárva" ? 1 : 0; } }
  if (gates) add("gate", "mdi:gate-open", RGB.gate, "Kapu", `${gates} nyitás`);
  const rings = changesOf(history?.[E.doorbellRing]).filter((c) => c.to === "on").length;
  if (rings) add("ring", "mdi:doorbell", RGB.ring, "Csengetés", `${rings} alkalom`);
  return out;
}
