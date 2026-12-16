// =====================================================================================================================
// common/domain/diagnostics.js – a hibajelzés és a fekete doboz tiszta logikája. Nincs mellékhatás: nem olvas
// tárolót, nem figyel eseményt, nem hív szolgáltatást – azt a két vékony illesztő teszi (common/error-report.js, common/flight-recorder.js).
// Itt van: az eszköz felismerése a user-agentből (a két modul közös helye), a hibajelentés sora és korlátai, a fekete doboz munkamenete,
// jegyzései, szívverése, a gyanús előző betöltés felismerése és a naplóbejegyzés szövege (a 04:00-s ütemezett újraindulással).
// =====================================================================================================================
import { fieldOf } from "../core/state.js";

// ---- eszköz ---------------------------------------------------------------------------------------------------------------
// fully: a Fully Kiosk böngésző (a falitablet; a window.fully felülete); a Fully a user-agentben „diordnA”-t is írhat
/** a hibajelentés rövid eszközneve @param {string} ua @param {boolean} fully @returns {string} */
export const deviceShort = (ua, fully) => (fully ? "Fully Kiosk" : (ua.match(/iPhone|iPad|Android|Windows|Macintosh|Linux/) || ["?"])[0]);
/** a fekete doboz részletesebb eszközneve (a rendszer változatával) @param {string} ua @param {boolean} fully @returns {string} */
export const deviceDetail = (ua, fully) => (fully ? `Fully Kiosk (${(ua.match(/Android [\d.]+/) || ["Android"])[0]})`
  : (ua.match(/(iPhone|iPad|Android)[^;)]*/) || (/diordnA/.test(ua) ? ["Android (Fully)"] : null) || ["?"])[0]);
/** a hibajelentés eszköz-mezője: a browser_mod azonosítója (ha van), különben a rövid név, és az ablakméret
 * @param {string} browserId @param {string} ua @param {boolean} fully @param {number} width @param {number} height @returns {string} */
export const deviceLabel = (browserId, ua, fully, width, height) => `${browserId || deviceShort(ua, fully)} ${width}x${height}`;

// ---- hibajelentés: sor, ismétlés- és darabkorlát ----------------------------------------------------------------------
/** @typedef {{ source: string, part: string, msg: string }} ErrorReport */
export const ERROR_REPORT_MAX = 8;
/** a hiba szövege (Error: az üzenete; szöveg: maga; semmi: „?”), legfeljebb 160 jel @param {unknown} err @returns {string} */
export const errorText = (err) => String(fieldOf(err, "message") || err || "?").slice(0, 160);

// Betöltésenként hibánként egyszer, összesen legfeljebb max jelentés (a sorban várókkal együtt). Kapcsolat előtt a jelentések sorba állnak,
// a kapcsolatkor (flush) mennek el. A küldést a hívó adja (send).
export class ErrorReportQueue {
  /** @param {(r: ErrorReport) => void} send @param {number} [max] */
  constructor(send, max = ERROR_REPORT_MAX) {
    this._send = send; this._max = max; this._sent = 0; this._connected = false;
    /** @type {Set<string>} */ this._seen = new Set();
    /** @type {ErrorReport[]} */ this._queue = [];
  }
  /** @param {string} source @param {unknown} part @param {unknown} err */
  add(source, part, err) {
    const msg = errorText(err), key = `${source}|${part}|${msg}`;
    if (this._seen.has(key) || this._sent + this._queue.length >= this._max) return;
    this._seen.add(key);
    const r = { source, part: String(part || "").slice(0, 60), msg };
    if (this._connected) this._deliver(r); else this._queue.push(r);
  }
  // a kapcsolat megvan: a sorban várók elmennek, a továbbiak azonnal
  flush() {
    this._connected = true;
    const q = this._queue;
    this._queue = [];
    for (const r of q) if (this._sent < this._max) this._deliver(r);
  }
  /** @param {ErrorReport} r */
  _deliver(r) { this._sent++; this._send(r); }
}

// ---- fekete doboz: munkamenet és jegyzések -------------------------------------------------------------------------------
/** egy jegyzés: [idő (ms), mi történt, részlet] @typedef {[number, string, string]} Mark */
/**
 * Egy betöltés nyoma a tárolóban. prev: a gyanúsan véget ért előző betöltés (csak a memóriában); sent: már jelentve.
 * @typedef {{ t0: number, beat: number, clean: boolean, ev: Mark[], n: number, env: string, prev?: Session | null, sent?: boolean }} Session
 */
export const FD_MAX_MARKS = 16, FD_FRESH_MS = 10 * 60000, FD_FAST_BEAT_MS = 180000, FD_BEAT_MS = 59000;

/** a tárolt (JSON) nyom beolvasása; ami nem munkamenet, az semmi @param {unknown} raw @returns {Session | null} */
export function readSession(raw) {
  if (raw === null || typeof raw !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (raw), ev = Array.isArray(o.ev) ? o.ev : [];
  return {
    t0: Number(o.t0) || 0, beat: Number(o.beat) || 0, clean: !!o.clean, n: Number(o.n) || 0, env: String(o.env ?? ""),
    ev: ev.filter(Array.isArray).map((e) => /** @type {Mark} */ ([Number(e[0]) || 0, String(e[1] ?? ""), String(e[2] ?? "")])),
  };
}
/** az utolsó életjel ideje @param {Session | null | undefined} s @returns {number} */
export const lastAt = (s) => Math.max(s?.beat || 0, ...(s?.ev || []).map((e) => e[0]));
/** új munkamenet (a betöltések számlálója az előzőből) @param {Session | null} prev @param {number} now @param {string} env @returns {Session} */
export const newSession = (prev, now, env) => ({ t0: now, beat: now, clean: false, ev: [], prev: null, n: (prev?.n || 0) + 1, env });
/** az előző betöltés gyanús-e: tiszta kilépés nélkül, nyommal, 10 percen belül ért véget @param {Session | null} prev @param {number} now @returns {Session | null} */
export function suspectPrevious(prev, now) {
  if (!prev || prev.clean || !prev.ev.length || now - lastAt(prev) >= FD_FRESH_MS) return null;
  const { prev: _drop, ...rest } = prev;
  return rest;
}
/** jegyzés hozzáadása (a részlet legfeljebb 80 jel, a lista legfeljebb 16 elem) @param {Mark[]} ev @param {number} t @param {string} k @param {unknown} [d] */
export function addMark(ev, t, k, d) {
  ev.push([t, k, d == null ? "" : String(d).slice(0, 80)]);
  if (ev.length > FD_MAX_MARKS) ev.shift();
}
/** esedékes-e a szívverés: az első 3 percben 10 mp-enként (az időzítő üteme), utána percenként @param {Session} s @param {number} now */
export const beatDue = (s, now) => now - s.t0 < FD_FAST_BEAT_MS || now - s.beat >= FD_BEAT_MS;

/** a tablet napi ütemezett ki-bekapcsolása: 04:00 körül (±2 perc) ért véget, legalább 2 perc kiesés – nem hiba @param {number} end @param {number} gapSec */
export function isScheduledRestart(end, gapSec) {
  const ed = new Date(end), min = ed.getHours() * 60 + ed.getMinutes();
  return gapSec >= 120 && min >= 238 && min <= 242;
}
/**
 * A gyanús előző betöltés naplóbejegyzése (system_log) és a hibajelzés szövege.
 * @param {Session} prev @param {number} t0 a mostani betöltés kezdete @param {number} n a mostani betöltés sorszáma @param {string} device deviceDetail
 * @returns {{ message: string, level: "info" | "warning", scheduled: boolean, error: string }}
 */
export function crashReport(prev, t0, n, device) {
  const end = lastAt(prev), gap = Math.round((t0 - end) / 1000), lived = Math.round((end - prev.t0) / 1000);
  const ev = prev.ev.map(([t, k, d]) => `${((t - end) / 1000).toFixed(1)} mp ${k}${d ? ` (${d})` : ""}`).join("; ");
  const scheduled = isScheduledRestart(end, gap);
  const what = scheduled ? "a tablet 04:00-s ütemezett ki-bekapcsolásával ért véget (nem hiba)"
    : "tiszta kilépés nélkül ért véget (valószínűleg a böngészőfolyamat halt meg: összeomlás, vagy a rendszer leállította)";
  const message = `Main dashboard: az előző betöltés ${what}, ${gap} mp múlva újratöltődött. ` +
    `Eszköz: ${device}, ${prev.env}, ${lived} mp élt, ${n}. betöltés. Az utolsó nyomok (a halálhoz képest): ${ev}`;
  return { message, level: scheduled ? "info" : "warning", scheduled, error: `váratlan újratöltés, ${lived} mp élt, ${gap} mp kiesés` };
}
