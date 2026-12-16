// common/core/format.js – szöveg- és időformázók, függés nélkül.

// HTML-escape szövegbe és attribútumba (minden saját kártya ezt használja)
/** @param {unknown} s */
export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => (/** @type {Record<string, string>} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]));
/** @param {Date} d */
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** @param {string} s @param {number} [add] @returns {Date} */
export const ymdDate = (s, add = 0) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d + add); };
// rövid dátum (hh.nn.) – a többnapos időszakoknál az idő elé
/** @param {number} t */
export const mmdd = (t) => new Date(t * 1000).toLocaleDateString("hu-HU", { month: "2-digit", day: "2-digit" });
/** @param {number} t */
export const hhmm = (t) => new Date(t * 1000).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });

// óra:perc mindenhol kétjegyű órával: „09:30”
/** @param {Date} d */
export const hmPad = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
export const hm = hmPad;

// „ennyi ideje” – percekből: „most”, „12 perce”, „3 órája”, „2 napja”; kerekítve; mindenhol egyforma.
// A beállítások csak kivételre valók
// (round: false = csonkol; zero: a 0 perc szövege, null: „0 perce”; days: false = egy nap fölött üres). Hibás időre üres szöveg, jövőbeli időre „most”.
/** @param {number} mins @param {{round?: boolean, zero?: string | null, days?: boolean}} [options] */
export function agoText(mins, { round = true, zero = "most", days = true } = {}) {
  if (!Number.isFinite(mins)) return "";
  const r = round ? Math.round : Math.floor, m = Math.max(0, r(mins));
  if (m < 1 && zero != null) return zero;
  if (m < 60) return `${m} perce`;
  if (m < 1440) return `${r(m / 60)} órája`;
  return days ? `${r(m / 1440)} napja` : "";
}
// egy időpont (ISO-szöveg vagy ms) óta eltelt percek; hibás időre NaN
/** @param {string | number} t @param {number} [now] */
export const minutesSince = (t, now = Date.now()) => (now - (typeof t === "number" ? t : Date.parse(t))) / 60000;

// Órában megadott eltolás előjeles szöveggel: 0 → „pontosan”, 0.25 → „+15 perc”, -1.5 → „−1 óra 30 perc” (a „+0,25 óra” fejszámolást kérne)
/** @param {number} hours */
export function offsetText(hours) {
  const total = Math.round(Math.abs(hours) * 60), h = Math.floor(total / 60), m = total % 60;
  if (!total) return "pontosan";
  return (hours > 0 ? "+" : "−") + [h && `${h} óra`, m && `${m} perc`].filter(Boolean).join(" ");
}
