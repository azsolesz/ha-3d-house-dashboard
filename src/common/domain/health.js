// Megfigyelt jelek értékelése, HA-hívás és DOM nélkül. A hiányzó adat külön állapot.
import { inboxState } from "./inbox.js";
import { E } from "../model/entities.js";
import { agoText } from "../core/format.js";
import { backupStatus } from "./backup.js";

/** @typedef {import("../core/state.js").HassEntity} Entity */
/** @typedef {{batteries:string[], cameras:string[], rooms:string[], covers:string[], devices:ReturnType<typeof import("./zigbee.js").zigbeeDevices>}} Inventory */
/** @typedef {{index?:Inventory, outages:ReadonlyMap<string,{times:number[]}>, levels:ReadonlyMap<string,{at:number,value:number}[]>}} Observations */
/** @typedef {"ok"|"missing"|"warn"|"crit"} Level */
/** @typedef {{id:string,name:string,text:string,level:Level}} Row */
const rank = { ok: 0, missing: 1, warn: 2, crit: 3 };
const hour = 3600000;

/** @param {Entity | undefined} s */
export function percentage(s) {
  const v = Number(s?.state);
  return s?.state?.trim() && Number.isFinite(v) && v >= 0 && v <= 100 ? v : null;
}

/** @param {import("../core/state.js").Hass} h @param {Observations} feed @param {number} now */
export function healthReport(h, feed, now) {
  const i = feed.index;
  if (!i) return [];
  const s = h.states;
  // A tartós mintasor az elsődleges. A helyi előzmény a háttérfigyelő nélküli telepítésekhez marad.
  const inbox = inboxState(h);
  const trends = new Map((inbox || []).flatMap(item => item.rows.map(r => [r.id, r.code])));
  /** @param {string} id @param {string} name @param {Level} level @param {string} text @returns {Row} */
  const row = (id, name, level, text) => ({ id, name: name || String(s[id]?.attributes.friendly_name || id), level, text });
  /** @param {string} id @param {string} [name] */
  const missing = (id, name = "") => row(id, name, "missing", "Nincs adat");
  /** @param {string} id @param {string} [name] */
  function link(id, name = "") {
    const v = s[id]?.state;
    if (!v || v === "unknown") return missing(id, name);
    const times = feed.outages.get(id)?.times;
    const repeated = inbox ? trends.get(id) === "repeat" : times?.length === 2 && now - times[0] <= hour / 2;
    const down = v === "unavailable" || (id === E.zigbeeBridge && v === "off");
    if (repeated) return row(id, name, "warn", down ? "Nem elérhető · ismételt kiesés" : "Két kiesés 30 percen belül");
    return down ? row(id, name, "warn", "Nem elérhető") : row(id, name, "ok", "Elérhető");
  }
  /** @param {string} id @param {string} name @param {string} good @param {string} error */
  function flag(id, name, good, error) {
    const v = s[id]?.state;
    if (v !== "on" && v !== "off") return v === "unavailable" ? link(id, name) : missing(id, name);
    return v === good ? row(id, name, "ok", good === "off" ? "Nincs hibajelzés" : "Aktív") : row(id, name, "crit", error);
  }
  /** @param {string} id @param {string} name */
  function resource(id, name) {
    const v = percentage(s[id]);
    return v === null ? missing(id, name) : row(id, name, v >= 90 ? "warn" : "ok", v.toLocaleString("hu-HU", {maximumFractionDigits: 1}) + " %");
  }
  // A kikapcsolt eszköz (pl. hangfal) elérhetetlen elemszenzora nem hiányzó adat: a lenti Elemek szakasz és a háttérfigyelő sem számolja.
  /** @param {string} id @returns {Row | null} */
  function battery(id) {
    if (s[id]?.state === "unavailable") return null;
    const v = percentage(s[id]);
    if (v === null) return missing(id);
    const high = feed.levels.get(id)?.find(p => now - p.at <= 24 * hour);
    const drop = inbox ? trends.get(id) === "drop" : high && high.value - v >= 20;
    return row(id, "", drop || v < 20 ? "warn" : "ok", v + " %" + (drop ? " · gyors merülés 24 órán belül" : ""));
  }
  /** @param {string} id */
  function cover(id) {
    const v = s[id]?.state;
    if (v !== "opening" && v !== "closing") return link(id);
    const t = Date.parse(s[id]?.last_changed || "");
    if (!Number.isFinite(t) || t > now) return missing(id);
    return now - t > 120000 ? row(id, "", "warn", "Több mint 2 perce mozog") : row(id, "", "ok", "Mozgásban");
  }
  const bridge = link(E.zigbeeBridge, "Zigbee központ");
  const zigbee = [bridge];
  if (s[E.zigbeeBridge]?.state === "on") {
    for (const d of i.devices) {
      if (!d.av) continue;
      const r = link(d.av, d.name);
      const seen = d.seen ? Date.parse(s[d.seen]?.state || "") : NaN;
      if (r.level === "ok" && d.seen && (!Number.isFinite(seen) || seen > now)) zigbee.push(missing(d.seen, d.name));
      else if (r.level === "ok" && now - seen > 25 * hour) zigbee.push(row(d.seen || d.av, d.name, "warn", "Több mint 25 órája néma"));
      else zigbee.push(r);
    }
    if (!i.devices.length) zigbee.push(missing("", "Eszközlista"));
  }
  // Az „off” a próba eredménye; az elérhetetlen érzékelő (a próba nem futott) hiányzó adat.
  const net = s[E.internet]?.state;
  const internet = net === "on" ? row(E.internet, "Internet", "ok", "Elérhető")
    : net === "off" ? row(E.internet, "Internet", "warn", "Nincs kapcsolat") : missing(E.internet, "Internet");
  const b = backupStatus(h, now);
  /** @param {number} t */
  const ago = t => agoText((now - t) / 60000, {round: false});
  const backup = !b.last || b.last > now ? missing(E.backupLast, "Sikeres mentés")
    : row(E.backupLast, "Sikeres mentés", b.failed || b.late ? "warn" : "ok",
      ago(b.last) + (b.failed ? " · újabb próbálkozás siker nélkül" : b.late ? " · 48 óránál régebbi" : ""));
  // A napi törlés saját feljegyzése számít: a nyugtázás is elindítja az automatizmust, az indulása nem bizonyít.
  const daily = flag(E.dailyBinReset, "Kuka nyugtázásának törlése", "on", "Kikapcsolva");
  if (daily.level === "ok") {
    const done = Number(s[E.binResetLast]?.attributes.timestamp) * 1000;
    if (!(done > 0 && done <= now)) Object.assign(daily, missing(daily.id, daily.name));
    else if (now - done > 26 * hour) Object.assign(daily, row(daily.id, daily.name, "warn", "Több mint 26 órája nem futott le"));
    else daily.text = "Lefutott · " + ago(done);
  }
  const result = s[E.nightlyResult]?.state, t = Number(s[E.nightlyTime]?.attributes.timestamp) * 1000;
  const check = result === "rendben" ? row(E.nightlyResult, "Eredmény", "ok", "Sikeres")
    : result?.startsWith("HIBA") ? row(E.nightlyResult, "Eredmény", "crit", "Hiba az ellenőrzésben") : missing(E.nightlyResult, "Eredmény");
  const run = t > 0 && t <= now && s[E.nightlyTime]?.state && !["unknown","unavailable"].includes(s[E.nightlyTime]?.state || "")
    ? row(E.nightlyTime, "Utolsó futás", now - t > 26 * hour ? "warn" : "ok", ago(t) + (now - t > 26 * hour ? " · elmaradt" : ""))
    : missing(E.nightlyTime, "Utolsó futás");

  /** @param {string} key @param {string} title @param {string} icon @param {Row[]} rows */
  function group(key, title, icon, rows) {
    if (!rows.length) rows.push(missing("", "Eszközlista"));
    rows.sort((a,b) => rank[b.level] - rank[a.level]);
    return { key, title, icon, rows, level: rows[0].level, issues: rows.filter(r => rank[r.level] >= 2).length };
  }
  return [
    group("host", "Erőforrások", "mdi:server", [resource(E.cpuPressure, "CPU-terhelés"), resource(E.memoryUsed, "Memória"), resource(E.diskUsed, "Lemez")]),
    group("internet", "Internet", "mdi:access-point", [internet]),
    group("zigbee", "Zigbee", "mdi:zigbee", zigbee),
    group("camera", "Kamerák", "mdi:cctv", i.cameras.map(id => link(id))),
    group("heat", "Fűtés", "mdi:radiator", [flag(E.heatingFault, "Fűtés", "off", "Hibajelzés"),
      flag(E.heatingBoilerProbeValid, "Kazánszonda", "on", "Érvénytelen mérés"), ...i.rooms.map(id => link(id))]),
    group("covers", "Redőnyök", "mdi:window-shutter", i.covers.map(cover)),
    group("battery", "Elemek", "mdi:battery", i.batteries.flatMap(id => battery(id) ?? [])),
    group("backup", "Mentés", "mdi:harddisk", [backup]),
    group("night", "Éjszakai próba", "mdi:weather-night", [check, run]),
    group("watch", "Automatikák", "mdi:bell-outline", [daily, ...[E.nightlyWatch, E.leakWatch, E.probeWatch, E.heatingWatch]
      .map(id => flag(id, "", "on", "Kikapcsolva"))])
  ];
}
