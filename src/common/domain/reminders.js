// common/domain/reminders.js – az emlékeztetők és az időzítők számolása: a főoldal chipjei és az Emlékeztetők ablak
// (house-reminders-card). Tiszta függvények (egységteszt: tools/test/reminders.test.mjs); az adatot a common/reminder-feed.js hozza.
// Emlékeztető: a todo-lista határidős tétele – ugyanaz a lista, amelyre a hangasszisztens ír, és amelyet a HA percenként néz (a lejártat kimondja,
// elküldi a telefonokra, és leveszi a listáról). Nap pontosságú (óra nélküli) tételt az automatizmus nem szólaltat meg, ezért az itt sem számít.
// Időzítő: a HA timer_list listája (timer_list.get_timers): a hátralévő idő a finishes_at-ből számolódik, mert a remaining csak a válasz pillanatáé.
import { hmPad } from "../core/format.js";
import { dayTimeText } from "./day-text.js";

/** @typedef {import("../core/state.js").TodoItem} TodoItem */
/** az időzítő a timer_list válaszában @typedef {{ timer_id?: string, name?: string, status?: string, finishes_at?: string, paused_remaining?: unknown,
 *   total_duration?: unknown, created_duration?: unknown }} TimerItem */
/** @typedef {{ uid: string | undefined, text: string, at: number }} Reminder */
/** a futónak vége van (end), a szüneteltetettnek hátralévő ideje (left)
 * @typedef {{ id: string | undefined, name: string, total: number } & ({ paused: false, end: number, left: null } | { paused: true, end: null, left: number })} Timer */
/** at: az emlékeztető ideje (ms; a főoldal ebből dönti el, sürgős-e) @typedef {{ kind: "timer" | "reminder", sub: string, val: string, progress?: number | null, at?: number }} ReminderChip */

const MIN = 60e3, HOUR = 3600e3;
export const CHIP_AHEAD_MS = 12 * HOUR; // a főoldalon csak a közeli emlékeztető látszik: a jövő heti ne foglaljon helyet napokig

// [{ uid, text, at }] idő szerint
/** @param {(TodoItem | null)[] | null | undefined} items @returns {Reminder[]} */
export const readReminders = (items) => (Array.isArray(items) ? items : [])
  .filter(/** @returns {x is TodoItem & { due: string }} */ (x) => !!x && x.status !== "completed" && typeof x.due === "string" && x.due.includes("T") && Number.isFinite(Date.parse(x.due)))
  .map((x) => ({ uid: x.uid, text: String(x.summary || "").trim() || "Emlékeztető", at: Date.parse(x.due) }))
  .sort((a, b) => a.at - b.at);

// a futó és a szüneteltetett időzítők: [{ id, name, paused, end (ms, szünetnél null), left (ms, szünetnél áll), total (ms) }], a leghamarabb lejáró elöl
/** @param {(TimerItem | null)[] | null | undefined} timers @returns {Timer[]} */
export const readTimers = (timers) => (Array.isArray(timers) ? timers : [])
  .filter(/** @returns {t is TimerItem} */ (t) => !!t && (t.status === "active" || t.status === "paused"))
  .map((t) => {
    // a két ág ugyanazokat a mezőket adja, (a szünetelőnél end: null, a futónál left: null)
    const base = { id: t.timer_id, name: String(t.name || "").trim(), total: (Number(t.total_duration) || Number(t.created_duration) || 0) * 1000 };
    /** @type {Timer} */
    const timer = t.status === "paused" ? { ...base, paused: true, end: null, left: (Number(t.paused_remaining) || 0) * 1000 }
      : { ...base, paused: false, end: Date.parse(t.finishes_at ?? ""), left: null }; // hiányzó finishes_at: NaN (lent kiesik)
    return timer;
  })
  .filter((t) => t.id && (t.paused || Number.isFinite(t.end)))
  .sort((a, b) => (a.end ?? Infinity) - (b.end ?? Infinity));

/** @param {Timer} t @param {number} [now] */
export const timerLeft = (t, now = Date.now()) => Math.max(0, t.paused ? t.left : t.end - now);
// a lement rész százalékban (a chip és a sor gyűrűje); ismeretlen hossznál null
/** @param {Timer} t @param {number} [now] */
export const timerProgress = (t, now = Date.now()) => (t.total > 0 ? Math.round(Math.min(1, Math.max(0, 1 - timerLeft(t, now) / t.total)) * 100) : null);

// „5:07”, egy óra fölött „1:05:07”
/** @param {number} ms */
export function clockText(ms) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
}
// a chip rövid ideje: „<1 p”, „6 p”, „1:25 p” (mint a mosás chipjén)
/** @param {number} ms */
export function chipTime(ms) {
  if (ms < MIN) return "<1 p";
  const m = Math.ceil(ms / MIN);
  return m < 60 ? `${m} p` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} p`;
}
// „3 óra múlva”, „12 perc múlva”, „mindjárt”
/** @param {number} ms */
export function untilText(ms) {
  if (ms < MIN) return "mindjárt";
  const m = Math.round(ms / MIN);
  if (m < 60) return `${m} perc múlva`;
  return m < 1440 ? `${Math.round(m / 60)} óra múlva` : `${Math.round(m / 1440)} nap múlva`;
}

// a főoldal chipjei: [{ kind: "timer" | "reminder", sub, val, progress? }]; több tételnél a legközelebbi, mellette a többi darabszáma.
// Rövid felirat: a felső ház a chipek mellett kap helyet, egy széles chip akár 12 órára a felére kicsinyítené. A teljes szöveg az ablakban van.
const CHIP_NAME_MAX = 14;
/** @param {string} s */
const shortName = (s) => (s.length > CHIP_NAME_MAX ? `${s.slice(0, CHIP_NAME_MAX - 1).trimEnd()}…` : s);
/** @param {Reminder[]} reminders @param {Timer[]} timers @param {number} [now] @returns {ReminderChip[]} */
export function reminderChips(reminders, timers, now = Date.now()) {
  /** @type {ReminderChip[]} */
  const out = [];
  const more = (/** @type {number} */ n) => (n > 1 ? ` +${n - 1}` : "");
  const run = timers.filter((t) => t.paused || t.end > now);
  if (run.length) {
    const t = run[0];
    out.push({ kind: "timer", sub: shortName(t.name || "Időzítő"), val: (t.paused ? "szünetel" : chipTime(timerLeft(t, now))) + more(run.length), progress: timerProgress(t, now) });
  }
  const near = reminders.filter((r) => r.at - now <= CHIP_AHEAD_MS);
  if (near.length) out.push({ kind: "reminder", sub: "Emlékeztető", val: hmPad(new Date(near[0].at)) + more(near.length), at: near[0].at });
  return out;
}

// egysoros összegzés az értesítések ablakába: „2 emlékeztető · a következő ma 17:50 · 1 időzítő fut”; loaded: megjött-e már a lista
/** @param {Reminder[]} reminders @param {Timer[]} timers @param {boolean} loaded @param {number} [now] */
export function remindersSummary(reminders, timers, loaded, now = Date.now()) {
  const run = timers.filter((t) => t.paused || t.end > now).length;
  return [reminders.length === 1 ? dayTimeText(reminders[0].at, now) : reminders.length ? `${reminders.length} emlékeztető · a következő ${dayTimeText(reminders[0].at, now)}` : "",
    run ? `${run} időzítő fut` : ""].filter(Boolean).join(" · ") || (loaded ? "Nincs felvéve · koppints új felvételéhez" : "");
}

// az új emlékeztető gyorsgombjai: [{ key, label, at }] – csak a jövőbeliek
export function quickTimes(now = Date.now()) {
  const at = (/** @type {number} */ add, /** @type {number} */ h) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, h).getTime(); };
  return [{ key: "m30", label: "30 perc múlva", at: now + 30 * MIN }, { key: "h1", label: "1 óra múlva", at: now + HOUR },
    { key: "eve", label: "Ma 18:00", at: at(0, 18) }, { key: "tom", label: "Holnap 08:00", at: at(1, 8) }].filter((q) => q.at > now + MIN);
}
/** @param {number} ms @param {string} sep */
const stamp = (ms, sep) => {
  const d = new Date(ms), p = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${sep}${p(d.getHours())}:${p(d.getMinutes())}`;
};
/** @param {number} ms */
export const dueStamp = (ms) => `${stamp(ms, " ")}:00`; // a todo.add_item due_datetime mezője
/** @param {number} ms */
export const inputStamp = (ms) => stamp(ms, "T"); // a datetime-local mező értéke
/** @param {number} ms */
export const durationStamp = (ms) => { const s = Math.max(1, Math.round(ms / 1000)), p = (/** @type {number} */ n) => String(n).padStart(2, "0"); return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };
