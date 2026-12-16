// common/domain/notifications.js – az éppen fennálló értesítések. Egyetlen forrás: ebből van a fejléc csengőjének száma, az értesítések
// ablakának állapotsora és listája, így a három mindig egyezik. Tiszta függvény (egységteszt: tools/test/notifications.test.mjs).
// A megjelenés idejét a HA jegyzi (sensor.notification_times), így a tablet újratöltése után is a valódi idő látszik.
// Teljes állapotbejárás (Object.keys(states)) itt nem lehet: a keret frissítés-kapuja (core/state.js trackStates) akkor minden változásra rajzolna.
import { inboxState } from "./inbox.js";
import { E } from "../model/entities.js";
import { isUnavailable, listOf, fieldOf } from "../core/state.js";
import { agoText, minutesSince } from "../core/format.js";
import { backupStatus } from "./backup.js";
import { dayTimeText } from "./day-text.js";

const C = { crit: "239,107,94", warn: "242,184,75", heat: "232,161,90", hum: "126,196,230", ring: "230,194,122", ok: "140,197,154", grey: "184,196,208" };

/**
 * @typedef {{ id: string, incident?: import("./inbox.js").Incident, level: "crit"|"important"|"warn"|"note", icon: string, rgb: string, title: string, text: string, at: number|null,
 *   entity?: string, ack?: { domain: string, service: string, entity_id: string }, log?: { camera: string, sensor?: string, ack?: string } }} Notification
 */
// sorrend: a veszélyes elöl, utána a hibák, végül az emlékeztető jellegűek
/** @typedef {import("../core/state.js").Hass} Hass */
/** @param {Hass} h @param {number} [now] @returns {Notification[]} */
function directNotifications(h, now = Date.now()) {
  const st = (/** @type {string} */ id) => h.states[id], is = (/** @type {string} */ id, /** @type {string} */ v) => st(id)?.state === v, times = st(E.notificationTimes)?.attributes || {};
  // a Date.parse maga is szöveggé alakít: a String() nem változtat az eredményen
  const at = (/** @type {string} */ key) => { const t = Date.parse(String(times[key])); return Number.isFinite(t) ? t : null; };
  /** @type {Notification[]} */
  const out = [];
  if (is(E.waterLeak, "on")) {
    const where = [[E.waterLeakLaundry, "Mosókonyha"], [E.waterLeakBath, "Földszinti fürdő"]].filter(([id]) => is(id, "on")).map(([, n]) => n);
    out.push({ id: "water", level: "crit", icon: "mdi:water-alert", rgb: C.crit, title: "Vízszivárgás!", text: where.join(" és "), at: at("viz"), entity: E.waterLeak });
  }
  if (is(E.hvacCentral, "SAFETY_DUMP")) {
    const t = parseFloat(st(E.mixedStoveTemp)?.state ?? "");
    out.push({ id: "boiler", level: "crit", icon: "mdi:fire-alert", rgb: C.crit, title: "A kazán túlmelegedett", at: at("safety_dump"), entity: E.hvacCentral,
      text: `${Number.isFinite(t) ? `${Math.round(t)} °C · ` : ""}a ház elvezeti a hőt` });
  }
  if (is(E.heatingFault, "on")) {
    out.push({ id: "heating", level: "important", icon: "mdi:radiator-off", rgb: C.heat, title: "Fűtéshiba", text: listText(st(E.heatingFault)?.attributes?.hibak), at: at("unit_5"), entity: E.heatingFault });
  }
  if (is(E.vacuumFault, "on")) {
    out.push({ id: "vacuum", level: "warn", icon: "mdi:robot-vacuum-alert", rgb: C.warn, title: "A porszívó hibát jelez", text: listText(st(E.vacuumFault)?.attributes?.leiras), at: at("unit_9"), entity: E.vacuum });
  }
  const rings = parseInt(st(E.missedRings)?.state ?? "", 10) || 0;
  if (rings > 0) {
    const list = listOf(st(E.missedRings)?.attributes?.lista), t = Date.parse(list.length ? String(fieldOf(list[list.length - 1], "ido")) : "");
    out.push({ id: "ring", level: "note", icon: "mdi:doorbell", rgb: C.ring, title: "Csengettek, amíg nem voltatok itthon", text: rings > 1 ? `${rings} csengetés` : "", at: Number.isFinite(t) ? t : null,
      log: { camera: "cam_3", sensor: E.missedRings, ack: E.missedRingsAck }, ack: { domain: "input_button", service: "press", entity_id: E.missedRingsAck } });
  }
  const low = parseInt(st(E.lowBatteries)?.state ?? "", 10) || 0;
  if (low > 0) out.push({ id: "battery", level: "warn", icon: "mdi:battery-alert", rgb: C.hum, title: "Merülő elemek", text: `${low} eszköz 20% alatt`, at: at("merulo") });
  const b = backupStatus(h, now);
  if (b.late && b.last != null) { // late csak ismert utolsó mentésnél lehet
    out.push({ id: "backup", level: "warn", icon: "mdi:harddisk", rgb: C.warn, title: "Elmaradt a biztonsági mentés", text: `Az utolsó ${agoText(minutesSince(b.last, now))} készült (${dayTimeText(b.last, now)})`, at: null, entity: E.backupLast });
  }
  for (const [id, sensor, ack, icon, rgb, title, key] of [["selective", E.trashSelective, E.trashSelectiveAck, "mdi:recycle", "240,198,116", "Szelektív hulladék", "szelektiv"],
    ["communal", E.trashCommunal, E.trashCommunalAck, "mdi:trash-can", C.grey, "Kommunális hulladék", "kommunalis"]]) {
    const s = st(sensor);
    if (!s || isUnavailable(s) || s.state === "off" || !is(ack, "off")) continue; // !s: az isUnavailable is ezt nézi
    out.push({ id, level: "note", icon, rgb, title, text: s.state, at: at(key), ack: { domain: "input_boolean", service: "turn_on", entity_id: ack } });
  }
  return out;
}
/** @param {unknown} v */
const listText = (v) => (Array.isArray(v) ? v.join(", ") : String(v ?? ""));

export const priorities = { crit:"Kritikus", important:"Fontos", warn:"Figyelmeztetés", note:"Információ" };
const order = Object.keys(priorities);
const directOnly = new Set(["water","boiler","heating","ring","selective","communal","vacuum"]);
const important = new Set(["zigbee","camera","heat","watch"]);

/** @param {Hass} h @param {number} [now] */
export function notificationCenter(h, now = Date.now()) {
  const items = inboxState(h), list = directNotifications(h, now);
  for (const incident of items || []) {
    const {key, rows, unknown} = incident;
    const prev = list.find(n => n.id === key || (key === "heat" && n.id === "heating"));
    if (prev) {
      // A veszélyjelzést, csengetést és a kuka eredeti nyugtázását mindig az élő adat kezeli.
      if (["water","boiler","ring","selective","communal"].includes(prev.id)) continue;
      if (key !== "heating" || !prev.incident) prev.incident = incident;
      prev.at ??= incident.start;
      continue;
    }
    const source = key === "water" ? E.waterLeak : key === "boiler" ? E.hvacCentral : key === "heating" ? E.heatingFault : null;
    if (source && isUnavailable(h.states[source])) {
      const level = key === "heating" ? "important" : "crit";
      list.push({ id:key, level, icon:incident.icon, rgb:level === "crit" ? C.crit : C.heat,
        title:"Korábbi jelzés · " + incident.title, text:"Az aktuális állapot nem ellenőrizhető",
        at:incident.start, entity:source });
      continue;
    }
    if (directOnly.has(key)) continue;
    const title = key === "battery" && rows.some(r => r.code === "drop") ? "Gyorsan merülő elemek" : incident.title;
    list.push({ id:key, level:important.has(key) ? "important" : "warn", icon:incident.icon,
      rgb:important.has(key) ? C.heat : C.warn, title, incident, at:incident.start,
      text:unknown ? "Az aktuális állapot ismeretlen" : rows.length === 1 ? rows[0].text : rows.length + " jelzés" });
  }
  list.sort((a,b) => order.indexOf(a.level) - order.indexOf(b.level));
  const muted = (/** @type {Notification} */ n) => n.level !== "crit" && !!n.incident && (n.incident.ack || n.incident.until > now);
  return { online:items !== null, active:list.filter(n => !muted(n)), later:list.filter(muted) };
}

/** @param {Hass} h @param {number} [now] */
export function activeNotifications(h, now = Date.now()) {
  return notificationCenter(h, now).active;
}
