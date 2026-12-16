// A háttérfigyelő opcionális. A csengő olvasása nem járhatja be a teljes HA-állapotot.
import { fieldOf, listOf, isUnavailable } from "../core/state.js";

export const INBOX_DOMAIN = "unit_6";
export const INBOX_SENSOR = `sensor.${INBOX_DOMAIN}`;
/** @type {Record<string, [string,string]>} */
const labels = {
  host: ["Magas rendszerterhelés", "server"], zigbee: ["Zigbee kapcsolat", "zigbee"], camera: ["Kamerakapcsolat", "cctv"],
  heat: ["Fűtésfelügyelet", "radiator"], covers: ["Redőnyök", "window-shutter"], battery: ["Elemek", "battery"],
  backup: ["Biztonsági mentés", "harddisk"], night: ["Éjszakai próba", "weather-night"], watch: ["Automatizmusok", "bell-outline"],
  water: ["Vízszivárgás", "water-alert"], boiler: ["Kazán túlmelegedése", "fire-alert"], heating: ["Fűtéshiba", "radiator-off"],
  vacuum: ["Porszívó", "robot-vacuum-alert"], ring: ["Nem fogadott csengetés", "doorbell"],
  selective: ["Szelektív hulladék", "recycle"], communal: ["Kommunális hulladék", "trash-can"], internet: ["Internetkapcsolat", "wifi-off"]
};
/** @type {Record<string,string>} */
const reasons = { down:"Nem elérhető", repeat:"Ismételt kiesés", high:"Legalább 90%", low:"20% alatt", drop:"Gyors merülés",
  disabled:"Kikapcsolva", late:"Elmaradt", failed:"Sikertelen próba", silent:"25 órája néma", moving:"Elhúzódó mozgás",
  fault:"Hibajelzés", invalid:"Érvénytelen mérés", due:"Esedékes", missed:"Nem fogadott csengetés" };
const allowed = new Set(["host","zigbee","camera","covers","backup","watch","night","battery","vacuum","internet"]);
/** @param {unknown} v */
function time(v) { return typeof v === "number" && v > 0 && v < 1e11 ? v * 1000 : 0; }

/** @param {unknown} input @param {boolean} past */
function parseItems(input, past) {
  const seen = new Set();
  return listOf(input).slice(0,40).flatMap(item => {
    const key = fieldOf(item,"key"), start = time(fieldOf(item,"start")), end = time(fieldOf(item,"end"));
    if (typeof key !== "string" || !Object.hasOwn(labels,key) || !start || (past ? end < start : seen.has(key))) return [];
    seen.add(key);
    const rows = listOf(fieldOf(item,"rows")).flatMap(pair => {
      if (!Array.isArray(pair)) return [];
      const [id, code] = /** @type {unknown[]} */ (pair);
      return typeof id === "string" && /^[a-z_]+\.[a-z0-9_]+$/.test(id) && typeof code === "string" && Object.hasOwn(reasons,code)
        ? [{id, code, text:reasons[code]}] : [];
    });
    if (!rows.length) return [];
    const hint = fieldOf(item,"hint"), raw = fieldOf(item,"token"), count = fieldOf(item,"count");
    const unknown = fieldOf(item,"unknown") === true;
    const managed = !past && allowed.has(key) && fieldOf(item,"managed") === true;
    const token = managed && !unknown && typeof raw === "string" && /^[a-f0-9]{24}$/.test(raw) ? raw : "";
    return [{ key, start, end, rows, token, unknown, title:labels[key][0], icon:"mdi:"+labels[key][1],
      count:typeof count === "number" && Number.isInteger(count) && count > 0 ? count : 1,
      hint:typeof hint === "string" ? hint : "", ack:managed && fieldOf(item,"ack") === true,
      until:managed ? time(fieldOf(item,"until")) : 0 }];
  });
}

/** @typedef {ReturnType<typeof parseItems>[number]} Incident */
/** @type {WeakMap<object, Incident[]>} */
const parsed = new WeakMap();
/** @param {import("../core/state.js").Hass} h @param {boolean} [past] */
export function inboxState(h, past = false) {
  const s = h.states[INBOX_SENSOR];
  if (!s || isUnavailable(s) || s.attributes.version !== 1) return null;
  const input = s.attributes[past ? "history" : "items"];
  if (!Array.isArray(input)) return null;
  if (past) return parseItems(input, true);
  let rows = parsed.get(input);
  if (!rows) {
    rows = parseItems(input, false);
    parsed.set(input, rows);
  }
  return rows;
}
