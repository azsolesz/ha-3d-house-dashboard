// Riasztások (house-3d-view): nyitott ablak / ajtó, fűtéshiba (sárga), vízszivárgás, kazán vészhűtés (piros) – a szobajelölőn,
// a szintgombon, a 3D-s szobahatásban és a szoba ablakának figyelmeztető sávjában.
// Önálló rész, saját állapot nélkül; a host (house-view.js _alarms): hass, config. Nyilvános: info, level, html.
import { agoText, minutesSince } from "../common/core/format.js";
import { E } from "../common/model/entities.js";

/** @typedef {Pick<import("./kits.js").BaseKit, "hass" | "config">} AlarmsHost */
export class Alarms {
  /** @param {AlarmsHost} host */
  constructor(host) { this._host = host; }

  // riasztás szintje és jele a szobaikon helyére: nyitott ablak (sárga), vízszivárgás / kazán vészhűtés (piros)
  info(r) {
    const h = this._host.hass(), cfg = this._host.config();
    let warn = null;
    for (const a of r.alarms || []) {
      if (a.k === "dump" && h.states[cfg.hvac_entity]?.state === "SAFETY_DUMP") return { lvl: "crit", icon: "mdi:thermometer-alert" };
      if (a.k === "leak" && h.states[a.e]?.state === "on") return { lvl: "crit", icon: "mdi:water-alert" };
      if (a.k === "window" && h.states[a.e]?.state === "on") warn = { lvl: "warn", icon: "mdi:window-open-variant" };
      if (a.k === "door" && h.states[a.e]?.state === "on") warn = { lvl: "warn", icon: "mdi:door-open" };
      if (a.k === "hiba" && h.states[E.heatingFault]?.state === "on") warn = { lvl: "warn", icon: "mdi:alert-octagon" };
    }
    return warn;
  }

  // a szoba riasztásának szintje: crit (vízszivárgás, kazán vészhűtés), warn (nyitott ablak / ajtó, fűtéshiba) vagy null
  // noOpenings – a nyitott ablak / ajtó nem számít (a 3D-s szobakiemeléshez: ott a nyíló szárny és a huzat jelzi, lásd drafts.js)
  level(r, noOpenings) {
    const h = this._host.hass(), cfg = this._host.config();
    let lv = null;
    for (const a of r.alarms || []) {
      if (a.k === "dump" && h.states[cfg.hvac_entity]?.state === "SAFETY_DUMP") return "crit";
      if (a.k === "leak" && h.states[a.e]?.state === "on") return "crit";
      if (!noOpenings && (a.k === "window" || a.k === "door") && h.states[a.e]?.state === "on") lv = "warn";
      if (a.k === "hiba" && h.states[E.heatingFault]?.state === "on") lv = "warn";
    }
    return lv;
  }

  // figyelmeztető sáv(ok): nyitott ablak (sárga), vízszivárgás / kazán vészhűtés (piros); a kritikus kerül előre
  html(r) {
    const h = this._host.hass(), cfg = this._host.config();
    const ago = (s) => {
      const t = s?.last_changed && new Date(s.last_changed).getTime();
      if (!t) return "";
      return agoText(minutesSince(t));
    };
    const side = (e) => (/_bal_/.test(e) ? " – bal oldali" : /_jobb_/.test(e) ? " – jobb oldali" : /_d_/.test(e) ? " – déli" : /_ny_/.test(e) ? " – nyugati" : "");
    const list = [];
    for (const a of r.alarms || []) {
      const s = a.e && h.states[a.e];
      if (a.k === "dump" && h.states[cfg.hvac_entity]?.state === "SAFETY_DUMP")
        list.push(["crit", "mdi:thermometer-alert", "Kazán vészhűtés", ""]);
      else if (a.k === "leak" && s?.state === "on") list.push(["crit", "mdi:water-alert", "Vízszivárgás", ago(s)]);
      else if (a.k === "window" && s?.state === "on") list.push(["warn", "mdi:window-open-variant", `Nyitott ablak${side(a.e)}`, ago(s)]);
      else if (a.k === "door" && s?.state === "on") list.push(["warn", "mdi:door-open", "Nyitott ajtó", ago(s)]);
      else if (a.k === "hiba" && h.states[E.heatingFault]?.state === "on")
        list.push(["warn", "mdi:alert-octagon", "Fűtés hiba", h.states[E.heatingFault].attributes?.hibak || ""]);
    }
    list.sort((a, b) => (a[0] === b[0] ? 0 : a[0] === "crit" ? -1 : 1));
    return list.map(([lvl, icon, txt, t]) =>
      `<div class="rp-al ${lvl}"><ha-icon icon="${icon}"></ha-icon><div><b>${txt}</b>${t ? ` <span>· ${t}</span>` : ""}</div></div>`).join("");
  }
}
