// common/domain/camera-log.js – a kameranapló logikája: címkék, időszakok, csoportosítás.
import { escapeHtml, ymd, ymdDate } from "../core/format.js";
import { isOwnCar, plateText } from "./plate.js";

/** A Frigate egy eseménye, ahogy a napló használja (a többi mezője itt nem számít).
 * @typedef {{ id: string, label: string, camera: string, start_time: number, end_time?: number | null, sub_label?: string | null,
 *   plate?: string | null, zones?: string[] }} LogEvent */
/** Egy sor a naplóban: az időben átfedő, azonos fajtájú események.
 * @typedef {{ label: string, evs: LogEvent[], end: number, rep: LogEvent, ids: string[] }} LogGroup */

// ---- Kameranapló: a Frigate eseményei a kamera képén (az útvonal a Frigate path_data-jából, a kép arányában 0…1) ----
// címke → név, ikon, szín – minden fajta saját színnel
// (személy: pezsgő, autó: kék, motor: zöld, bicikli: lila, kutya: narancs, macska: rózsaszín)
/** @type {Record<string, [string, string, string]>} */
export const LOG_LABELS = { person: ["Személy", "mdi:account", "230,194,122"], car: ["Autó", "mdi:car", "126,196,230"], own_car: ["Saját autó", "mdi:car", "94,214,200"], // own_car: saját fajta (logKind), a rendszámról felismert saját autó
  motorcycle: ["Motor", "mdi:motorbike", "140,197,154"],
  bicycle: ["Bicikli", "mdi:bicycle", "169,155,214"], dog: ["Kutya", "mdi:dog", "232,161,90"], cat: ["Macska", "mdi:cat", "230,140,175"],
  // kézi (HA-automatizmus által indított) Frigate-események: csengetés a kaputelefonon, riasztás a bejelzett oldal kameráján
  csengetes: ["Csengetés", "mdi:doorbell", "230,194,122"], riasztas: ["Riasztás", "mdi:shield-alert", "239,107,94"],
  // hangok (Frigate audio)
  bark: ["Ugatás", "mdi:volume-medium", "200,160,120"], yell: ["Kiabálás", "mdi:account-voice", "242,184,75"], smoke_detector: ["Füstjelző", "mdi:alarm-light-outline", "239,107,94"],
  fire_alarm: ["Tűzjelző", "mdi:fire-alert", "239,107,94"], shatter: ["Üvegtörés", "mdi:window-open-variant", "239,107,94"] };
// veszélyt jelző hangok: a jelölőn, az értesítésben és a jelvényen is jeleznek
export const LOG_ALARM_SOUNDS = ["smoke_detector", "fire_alarm", "shatter"];
// túl gyakori ahhoz, hogy alapból látsszon (két hét alatt több száz ugatás): csak a szűrőben kiválasztva jelenik meg, a jelvény nem számolja
export const LOG_QUIET = new Set(["bark"]);
// a hangok: a szűrőben csak akkor van gombjuk, ha az időszakban volt ilyen (telefonon a többi fajta mellett nem férnének el)
export const LOG_RARE = new Set(["bark", "yell", ...LOG_ALARM_SOUNDS]);
// az esemény fajtája a naplóban: a címke, de a saját autó külön
/** @param {LogEvent} ev @returns {string} */
export const logKind = (ev) => (ev.label === "car" && isOwnCar(ev.sub_label) ? "own_car" : ev.label);
// az autók neve mellé: az ismert autó neve, különben a rendszám (több autónál felsorolva)
/** @param {LogEvent[]} evs */
export const logCarInfo = (evs) => [...new Set(evs.filter((e) => logKind(e) === "car").map((e) => (e.sub_label ? escapeHtml(e.sub_label) : plateText(e.plate))).filter(Boolean))].join(", ");
// a kézi események és a hangok zóna nélküliek: a helyük a kamerából (nem „Utca”, így alapból látszanak a naplóban és számítanak a jelvényen)
/** @type {Record<string, string>} */
const LOG_MANUAL_PLACE = { cam_3: "Kapu előtt", cam_1: "Első udvar", cam_2: "Hátsó kert" };
const LOG_ZONELESS = new Set(["csengetes", "riasztas", ...LOG_RARE]);
/** @param {LogEvent} ev */
const logManual = (ev) => LOG_ZONELESS.has(ev.label);
/** @param {string} l @returns {[string, string, string]} */
export const logLabel = (l) => LOG_LABELS[l] || [escapeHtml(l), "mdi:motion-sensor", "170,180,200"]; // ismeretlen Frigate-címke: escape-elve
// Frigate-zónák (addon config) olvasható néven; az *_utca zóna = utca (alapból rejtve)
/** @type {Record<string, string>} */
export const LOG_ZONE = { kapu_elott: "Kapu előtt", elso_udvar: "Első udvar", hatso_kert: "Hátsó kert", elso_utca: "Utca", kaputelefon_utca: "Utca" };
// a napló szűrője: időtartam-küszöbök (mp)
export const LOG_DUR = [[0, "Bármennyi"], [5, "Legalább 5 mp"], [30, "Legalább 30 mp"]];
// (a régebbi állat-események zóna nélküliek: a zónák objektumai közt nem volt kutya / macska → „utca”)
/** @param {LogEvent} ev */
export const logStreet = (ev) => !logManual(ev) && (!ev.zones?.length || ev.zones.every((z) => /_utca$/.test(z)));
// a Frigate észlelő képének aránya (detect: 896×512, a kaputelefon 640×480) – erre illeszkedik az útvonal
/** @type {Record<string, number>} */
export const LOG_RATIO = { cam_1: 896 / 512, cam_2: 896 / 512, cam_3: 640 / 480 };
// az esemény helyei olvasható néven (zóna nélkül / csak utcai zónában: „Utca”)
/** @param {LogEvent} ev @returns {string[]} */
export const logPlaces = (ev) => { const z = [...new Set((ev.zones || []).map((x) => LOG_ZONE[x] || escapeHtml(x)))]; return z.length ? z : logManual(ev) ? [LOG_MANUAL_PLACE[ev.camera] || "Udvar"] : ["Utca"]; };
// egy sor a listában / egy a jelvényen: az időben átfedő, azonos fajtájú események (pl. egy csoport együtt elsétál: a Frigate fejenként
// külön eseményt ad) – evs: kezdés szerint növekvő; rep: a leghosszabb esemény (a klipje), ids: az összes, end: a legkésőbbi vége
/** @param {LogEvent[]} evs @returns {LogGroup[]} */
export const logGroups = (evs) => {
  /** @type {LogGroup[]} */
  const grps = [];
  for (const e of evs) {
    const kind = logKind(e);
    let g = null;
    for (let i = grps.length - 1; i >= 0 && !g; i--) if (grps[i].label === kind) g = grps[i];
    if (g && e.start_time <= g.end + 5) { g.evs.push(e); g.end = Math.max(g.end, e.end_time ?? Infinity); } else grps.push({ label: kind, evs: [e], end: e.end_time ?? Infinity, rep: e, ids: [] }); // rep / ids: lent kap végleges értéket
  }
  for (const g of grps) {
    g.rep = g.evs.reduce((x, y) => ((y.end_time ?? Infinity) - y.start_time > (x.end_time ?? Infinity) - x.start_time ? y : x));
    g.ids = g.evs.map((e) => e.id);
  }
  return grps;
};
// időszak-kulcsok: "night" (a legutóbbi / mostani éjszaka), "today", "d:ÉÉÉÉ-HH-NN" (egy nap), "n:ÉÉÉÉ-HH-NN" (az aznap reggel
// véget érő éjszaka, előző nap 20:00 – 07:00), "12" / "24" / "168" (az utolsó N óra)
// az „éjjel” melyik nap reggelén ér véget (20 óra után: holnap)
/** @param {Date} [now] */
export const nightEnd = (now = new Date()) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getHours() >= 20 ? 1 : 0)));
// a mai nap / a mostani éjszaka a rövid kulcsot kapja (a jelvény is a "night" adatát használja)
/** @param {string} k @param {Date} [now] */
export const logKey = (k, now = new Date()) => (k === `n:${nightEnd(now)}` ? "night" : k === `d:${ymd(now)}` ? "today" : k);
// időablak (unix mp)
/** @param {string} k „night” | „today” | „d:…” | „n:…” | órák száma (szövegként) @param {Date} [now] @returns {[number, number]} */
export const logRange = (k, now = new Date()) => {
  if (k === "night") k = `n:${nightEnd(now)}`;
  else if (k === "today") k = `d:${ymd(now)}`;
  const n = now.getTime() / 1000;
  if (k.startsWith("d:")) return [ymdDate(k.slice(2)).getTime() / 1000, Math.min(ymdDate(k.slice(2), 1).getTime() / 1000, n)];
  if (k.startsWith("n:")) {
    const s = ymdDate(k.slice(2), -1), e = ymdDate(k.slice(2));
    s.setHours(20); e.setHours(7);
    return [s.getTime() / 1000, Math.min(e.getTime() / 1000, n)];
  }
  return [n - Number(k) * 3600, n];
};
// lapozás egy nappal / éjszakával (az órás időszakoknál nincs; a jövőbe nem)
/** @param {string} k @param {number} dir +1 / -1 @param {Date} [now] @returns {string | null} */
export const logShift = (k, dir, now = new Date()) => {
  const rangeKey = k === "night" ? `n:${nightEnd(now)}` : k === "today" ? `d:${ymd(now)}` : k;
  if (!/^[dn]:/.test(rangeKey)) return null;
  const x = ymd(ymdDate(rangeKey.slice(2), dir));
  return x > (rangeKey[0] === "n" ? nightEnd(now) : ymd(now)) ? null : logKey(`${rangeKey[0]}:${x}`, now);
};
/** @param {string} s ÉÉÉÉ-HH-NN @param {Date} [now] */
export const logDay = (s, now = new Date()) => {
  const d = ymdDate(s), diff = Math.round((ymdDate(ymd(now)).getTime() - d.getTime()) / 864e5);
  return diff === 0 ? "Ma" : diff === 1 ? "Tegnap" : d.toLocaleDateString("hu-HU", { month: "short", day: "numeric", weekday: "long" });
};
/** @param {string} k */
export const logName = (k) => {
  if (k === "night") return "Éjjel";
  if (k === "today") return "Ma";
  if (k.startsWith("d:")) return logDay(k.slice(2));
  if (k.startsWith("n:")) {
    const e = ymdDate(k.slice(2)), s = ymdDate(k.slice(2), -1);
    return `${s.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })}–${e.getDate()}. éjjel`;
  }
  return +k >= 48 ? `${Math.round(Number(k) / 24)} nap` : `${k} óra`;
};
// gyorsgombok az időszak-panelen
export const LOG_PRESETS = [["night", "Éjjel", "mdi:weather-night"], ["today", "Ma", "mdi:calendar-today"], ["yesterday", "Tegnap", "mdi:calendar-arrow-left"],
  ["12", "12 óra", "mdi:clock-outline"], ["24", "24 óra", "mdi:hours-24"], ["168", "7 nap", "mdi:calendar-week"]];

// ---- a napló adatának karbantartása és szűrése ----
// mp: ennyivel korábbról indul a frissítő lekérés; ennél régebben kezdett, nyitva maradt eseményt nem frissít
export const LOG_OVERLAP = 900, LOG_OPEN_MAX = 6 * 3600;
// első alkalommal (old: null) a teljes időszak; utána csak az előző lekérés (covered) óta jöttek, a ráhagyással és a még tartó eseményekkel
// együtt (a végük, a rendszámuk utólag kerül beléjük) – a nyitott napló percenként frissül, egy hét teljes anyaga pedig több megabájt
/** @param {LogEvent[] | null} old @param {number} covered @param {number} a @param {number} b @returns {number} */
export function logFetchFrom(old, covered, a, b) {
  if (!old) return a;
  const openStarts = old.filter((e) => e.end_time == null && e.start_time > b - LOG_OPEN_MAX).map((e) => e.start_time);
  return Math.max(a, Math.min(covered - LOG_OVERLAP, ...openStarts));
}
// a régi és az új lekérés egyesítése: a régiből az időszakba eső, újra nem jött események, és az újak – kezdés szerint
/** @param {LogEvent[] | null} old @param {Map<string, LogEvent>} got @param {number} a @returns {LogEvent[]} */
export const logMerge = (old, got, a) => [...(old || []).filter((e) => e.start_time >= a && !got.has(e.id)), ...got.values()].sort((x, y) => x.start_time - y.start_time);
// legfeljebb 3 időszak marad meg (az éjszakai a jelvényekhez). A legutóbb kértek sorrendjében (recent), és a nyitott
// naplóablak időszaka (open) sosem esik ki – különben az 5 perces jelvényfrissítés („night”) a nyitott „12 / 24 óra”, „7 nap” nézet adatát is eldobhatná
/** @param {string[]} recent @param {string | null | undefined} open @param {Record<string, unknown>} data @returns {Set<string>} */
export const logKeepRanges = (recent, open, data) =>
  new Set([...new Set(["night", open, ...recent])].filter(/** @returns {x is string} */ (x) => !!x && x in data).slice(0, 3));
/** a Frigate egy review-eleme (frigate/reviews/get – a használt mezők) @typedef {{ id: string, data?: { detections?: string[] } }} LogReviewItem */
/** esemény → review-elem és megnézettség @typedef {Record<string, { rid: string, seen: boolean }>} LogReviewIndex */
// melyik esemény melyik review-elemhez tartozik, és meg van-e nézve (a megnézettek írják felül a többit)
/** @param {LogReviewIndex} rev @param {LogReviewItem[]} unseen @param {LogReviewItem[]} seen */
export function logIndexReviews(rev, unseen, seen) {
  for (const [list, isSeen] of /** @type {[LogReviewItem[], boolean][]} */ ([[unseen, false], [seen, true]])) for (const it of list) for (const id of it.data?.detections || []) rev[id] = { rid: it.id, seen: isSeen };
}
// a jelvényen számító események a kamerán: az utca, az ugatás, a saját autó és a veszélyt jelző hang nélkül (az külön számít)
/** @param {LogEvent[]} evs @param {string} camera @returns {LogEvent[]} */
export const logBadgeEvents = (evs, camera) => evs.filter((e) => e.camera === camera && !logStreet(e) && !LOG_QUIET.has(e.label) && logKind(e) !== "own_car" && !LOG_ALARM_SOUNDS.includes(e.label));

/** a napló szűrője: t = látható fajták (üres = mind), x = elrejtett helyek, nw = csak új, dur = legalább ennyi mp @typedef {{ t: Set<string>, x: Set<string>, nw: boolean, dur: number }} LogFilter */
/** a szűrő egy szempontja (a panel darabszámaihoz kihagyható) @typedef {"t" | "x" | "nw" | "dur"} LogFilterPart */
// átmegy-e az esemény a szűrőn; skip: ezt a szempontot kihagyja. A kiválasztott esemény (csoportja, sel) a szűrőtől függetlenül látszik – a
// „csak új” alól is kivétel, különben egy mentett szűrő a kívülről (camera-link.js) kért eseményt is elrejtené. (A saját autó az utcán is látszik;
// az ugatás csak a szűrőben kiválasztva.)
/** @param {LogEvent} e @param {LogFilter} f @param {LogFilterPart | undefined} skip @param {string[] | null} sel @param {(id: string) => boolean} isSeen @returns {boolean} */
export const logPasses = (e, f, skip, sel, isSeen) => (!skip && !!sel?.includes(e.id)) || ((skip === "t" || (f.t.size ? f.t.has(logKind(e)) : !LOG_QUIET.has(e.label))) && (skip === "x" || logPlaces(e).some((z) => !f.x.has(z)) || logKind(e) === "own_car") &&
  (skip === "nw" || !f.nw || !isSeen(e.id) || !!sel?.includes(e.id)) && (skip === "dur" || !f.dur || (e.end_time ?? Infinity) - e.start_time >= f.dur));
