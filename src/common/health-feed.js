// A keret és a kártyák külön csomagból futnak. Kapcsolatonként egy megfigyelő,
// csak memóriában. Az állapotokat a HA tolja a felületre, nincs lekérdezés.
import { wsDown } from "./ha-compat.js";
import { E } from "./model/entities.js";
import { zigbeeDevices } from "./domain/zigbee.js";
import { inboxState } from "./domain/inbox.js";
import { percentage } from "./domain/health.js";

/** @typedef {import("./ha-compat.js").HassApi & import("./domain/zigbee.js").Registry} Source */
const cameras = [E.cameraFront, E.cameraBack, E.cameraDoorbell];
const rooms = [E.thermostatLiving, E.thermostatHall, E.thermostatChild, E.thermostatStudy, E.thermostatGuest1, E.thermostatGuest2];
const covers = rooms.map(id => id.replace("climate.", "cover.").replace("_termosztat_bt", "_shutter"));
const excluded = /iphone|browser_battery|dashboard_battery|poros_/;

/** @param {Source} h */
function inventory(h) {
  const batteries = Object.keys(h.states).filter(id => id.startsWith("sensor.") && !excluded.test(id) && h.states[id]?.attributes.device_class === "battery");
  const devices = zigbeeDevices(h, E.zigbeeBridge);
  const links = [...cameras, ...rooms, ...covers, E.zigbeeBridge, ...devices.flatMap(d => d.av ? [d.av] : [])];
  return { batteries, devices, cameras, rooms, covers, links };
}

export class HealthFeed {
  /** @type {Map<string, {down:boolean, times:number[]}>} */
  outages = new Map();
  /** @type {Map<string, {at:number, value:number}[]>} */
  levels = new Map();
  /** @type {ReturnType<typeof inventory> | undefined} */
  index;
  /** @type {Source["entities"]} */
  entities;
  /** @type {Source["devices"]} */
  devices;
  indexed = 0;
  last = 0;
  /** @param {Source} h @param {number} now */
  sample(h, now) {
    if (wsDown(h) || now < this.last || now - this.last > 5 * 60000) {
      this.outages.clear();
      this.levels.clear();
      this.index = undefined;
    }
    if (wsDown(h)) return;
    this.last = now;
    if (!this.index || this.entities !== h.entities || this.devices !== h.devices || now - this.indexed >= 60000) {
      this.index = inventory(h);
      this.entities = h.entities;
      this.devices = h.devices;
      this.indexed = now;
      for (const id of this.levels.keys()) if (!this.index.batteries.includes(id)) this.levels.delete(id);
      for (const id of this.outages.keys()) if (!this.index.links.includes(id)) this.outages.delete(id);
    }
    if (inboxState(h)) {
      this.outages.clear();
      this.levels.clear();
      return this.index;
    }
    for (const id of this.index.links) {
      const state = h.states[id]?.state;
      if (!state || state === "unknown") continue;
      const down = state === "unavailable" || (id === E.zigbeeBridge && state === "off");
      const prev = this.outages.get(id);
      if (!prev) this.outages.set(id, { down, times: [] });
      else {
        if (down && !prev.down) {
          prev.times.push(now);
          if (prev.times.length > 2) prev.times.shift();
        }
        prev.down = down;
      }
    }
    // Csökkenő csúcsok 24 órára. Egész százalékokkal legfeljebb 101 pont marad.
    for (const id of this.index.batteries) {
      const v = percentage(h.states[id]);
      if (v === null) continue;
      const value = Math.floor(v), levels = this.levels.get(id) || [];
      while (levels.length && now - levels[0].at > 86400000) levels.shift();
      while (levels.length && levels[levels.length - 1].value <= value) levels.pop();
      levels.push({ at: now, value });
      this.levels.set(id, levels);
    }
    return this.index;
  }
}

// A WeakMap nem tartja életben a lezárt kapcsolatot.
/** @type {typeof globalThis & {__houseHealthV1?: WeakMap<object, HealthFeed>}} */
const host = globalThis;
const feeds = host.__houseHealthV1 ||= new WeakMap();
/** @param {Source} h */
export function healthFeed(h) {
  const key = h.connection || h;
  let feed = feeds.get(key);
  if (!feed) feeds.set(key, feed = new HealthFeed());
  return feed;
}
