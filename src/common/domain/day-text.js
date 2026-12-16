// common/domain/day-text.js – időpont a naptári naphoz képest: „ma 17:00”, „tegnap 09:30”, „holnap 08:00”, „dec. 20. 08:00”.
// Tiszta függvények (egységteszt: tools/test/reminders.test.mjs). Használja: emlékeztetők, értesítések, biztonsági mentés.
import { hmPad } from "../core/format.js";
import { daysUntil, shortDate } from "./bills.js";

/** @type {Record<string, string>} */
const NEAR = { "-1": "tegnap", 0: "ma", 1: "holnap" };

// a nap neve: „ma”, „holnap”, „tegnap”, különben rövid dátum
/** @param {number} ms @param {number} [now] */
export const dayText = (ms, now = Date.now()) => NEAR[daysUntil(ms, now)] ?? shortDate(ms);
// nap és óra:perc; hibás időre üres szöveg
/** @param {number} ms @param {number} [now] */
export const dayTimeText = (ms, now = Date.now()) => (Number.isFinite(ms) ? `${dayText(ms, now)} ${hmPad(new Date(ms))}` : "");
