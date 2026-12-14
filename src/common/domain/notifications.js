// common/domain/notifications.js – az éppen fennálló értesítések. Egyetlen forrás: ebből van a fejléc csengőjének száma, az értesítések ablakának
// állapotsora és listája, így a három mindig egyezik. Tiszta függvény (egységteszt: tools/test/notifications.test.mjs). A megjelenés idejét a HA
// jegyzi (sensor.notification_times), így a tablet újratöltése után is a valódi idő látszik. Teljes állapotbejárás (Object.keys(states)) itt nem
// lehet: a keret frissítés-kapuja (core/state.js trackStates) akkor minden változásra rajzolna.
import { E } from "../model/entities.js";
import { isUnavailable } from "../core/state.js";
import { agoText, minutesSince } from "../core/format.js";
import { backupStatus } from "./backup.js";
import { dayTimeText } from "./day-text.js";

const C = { crit: "239,107,94", warn: "242,184,75", heat: "232,161,90", hum: "126,196,230", ring: "230,194,122", ok: "140,197,154", grey: "184,196,208" };

/**
 * @typedef {{ id: string, level: "crit"|"warn"|"note", icon: string, rgb: string, title: string, text: string, at: number|null,
 *   entity?: string, ack?: { domain: string, service: string, entity_id: string }, log?: { camera: string, sensor?: string, ack?: string } }} Notification
 */
// sorrend: a veszélyes elöl, utána a hibák, végül az emlékeztető jellegűek
/** @returns {Notification[]} */
export function activeNotifications(h, now = Date.now()) {
  const st = (id) => h.states[id], is = (id, v) => st(id)?.state === v, times = st(E.notificationTimes)?.attributes || {};
  const at = (key) => { const t = Date.parse(times[key]); return Number.isFinite(t) ? t : null; };
  /** @type {Notification[]} */
  const out = [];
  if (is(E.waterLeak, "on")) {
    const where = [[E.waterLeakLaundry, "Mosókonyha"], [E.waterLeakBath, "Földszinti fürdő"]].filter(([id]) => is(id, "on")).map(([, n]) => n);
    out.push({ id: "water", level: "crit", icon: "mdi:water-alert", rgb: C.crit, title: "Vízszivárgás!", text: where.join(" és "), at: at("viz"), entity: E.waterLeak });
  }
  if (is(E.hvacCentral, "SAFETY_DUMP")) {
    const t = parseFloat(st(E.mixedStoveTemp)?.state);
    out.push({ id: "boiler", level: "crit", icon: "mdi:fire-alert", rgb: C.crit, title: "A kazán túlmelegedett", at: at("safety_dump"), entity: E.hvacCentral,
      text: `${Number.isFinite(t) ? `${Math.round(t)} °C · ` : ""}a ház elvezeti a hőt` });
  }
  if (is(E.heatingFault, "on")) {
    out.push({ id: "heating", level: "warn", icon: "mdi:radiator-off", rgb: C.heat, title: "Fűtéshiba", text: listText(st(E.heatingFault).attributes?.hibak), at: at("unit_5"), entity: E.heatingFault });
  }
  if (is(E.vacuumFault, "on")) {
    out.push({ id: "vacuum", level: "warn", icon: "mdi:robot-vacuum-alert", rgb: C.warn, title: "A porszívó hibát jelez", text: listText(st(E.vacuumFault).attributes?.leiras), at: at("unit_8"), entity: E.vacuum });
  }
  const rings = parseInt(st(E.missedRings)?.state, 10) || 0;
  if (rings > 0) {
    const list = st(E.missedRings).attributes?.lista, t = Date.parse(Array.isArray(list) && list.length ? list[list.length - 1]?.ido : "");
    out.push({ id: "ring", level: "warn", icon: "mdi:doorbell", rgb: C.ring, title: "Csengettek, amíg nem voltatok itthon", text: rings > 1 ? `${rings} csengetés` : "", at: Number.isFinite(t) ? t : null,
      log: { camera: "cam_3", sensor: E.missedRings, ack: E.missedRingsAck }, ack: { domain: "input_button", service: "press", entity_id: E.missedRingsAck } });
  }
  const low = parseInt(st(E.lowBatteries)?.state, 10) || 0;
  if (low > 0) out.push({ id: "battery", level: "warn", icon: "mdi:battery-alert", rgb: C.hum, title: "Merülő elemek", text: `${low} eszköz 20% alatt`, at: at("merulo") });
  const b = backupStatus(h, now);
  if (b.late) {
    out.push({ id: "backup", level: "warn", icon: "mdi:harddisk", rgb: C.warn, title: "Elmaradt a biztonsági mentés", text: `Az utolsó ${agoText(minutesSince(b.last, now))} készült (${dayTimeText(b.last, now)})`, at: null, entity: E.backupLast });
  }
  for (const [id, sensor, ack, icon, rgb, title, key] of [["selective", E.trashSelective, E.trashSelectiveAck, "mdi:recycle", "240,198,116", "Szelektív hulladék", "szelektiv"],
    ["communal", E.trashCommunal, E.trashCommunalAck, "mdi:trash-can", C.grey, "Kommunális hulladék", "kommunalis"]]) {
    const s = st(sensor);
    if (isUnavailable(s) || s.state === "off" || !is(ack, "off")) continue;
    out.push({ id, level: "note", icon, rgb, title, text: s.state, at: at(key), ack: { domain: "input_boolean", service: "turn_on", entity_id: ack } });
  }
  return out;
}
const listText = (v) => (Array.isArray(v) ? v.join(", ") : String(v ?? ""));
