// common/domain/camera-log.js – a kameranapló logikája: címkék, időszakok, csoportosítás.
import { escapeHtml, ymd, ymdDate } from "../core/format.js";
import { isOwnCar, plateText } from "./plate.js";

// ---- Kameranapló: a Frigate eseményei a kamera képén (az útvonal a Frigate path_data-jából, a kép arányában 0…1) ----
// címke → név, ikon, szín – minden fajta saját színnel (személy: pezsgő, autó: kék, motor: zöld, bicikli: lila, kutya:
// narancs, macska: rózsaszín)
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
export const logKind = (ev) => (ev.label === "car" && isOwnCar(ev.sub_label) ? "own_car" : ev.label);
// az autók neve mellé: az ismert autó neve, különben a rendszám (több autónál felsorolva)
export const logCarInfo = (evs) => [...new Set(evs.filter((e) => logKind(e) === "car").map((e) => (e.sub_label ? escapeHtml(e.sub_label) : plateText(e.plate))).filter(Boolean))].join(", ");
// a kézi események és a hangok zóna nélküliek: a helyük a kamerából (nem „Utca”, így alapból látszanak a naplóban és számítanak a jelvényen)
const LOG_MANUAL_PLACE = { cam_3: "Kapu előtt", cam_1: "Első udvar", cam_2: "Hátsó kert" };
const LOG_ZONELESS = new Set(["csengetes", "riasztas", ...LOG_RARE]);
const logManual = (ev) => LOG_ZONELESS.has(ev.label);
export const logLabel = (l) => LOG_LABELS[l] || [escapeHtml(l), "mdi:motion-sensor", "170,180,200"]; // ismeretlen Frigate-címke: escape-elve
// Frigate-zónák (addon config) olvasható néven; az *_utca zóna = utca (alapból rejtve)
export const LOG_ZONE = { kapu_elott: "Kapu előtt", elso_udvar: "Első udvar", hatso_kert: "Hátsó kert", elso_utca: "Utca", kaputelefon_utca: "Utca" };
// a napló szűrője: időtartam-küszöbök (mp)
export const LOG_DUR = [[0, "Bármennyi"], [5, "Legalább 5 mp"], [30, "Legalább 30 mp"]];
// (az állat-események egy korábbi beállításig zóna nélküliek: a zónák objektumai közt nem volt kutya / macska → „utca”)
export const logStreet = (ev) => !logManual(ev) && (!ev.zones?.length || ev.zones.every((z) => /_utca$/.test(z)));
// a Frigate észlelő képének aránya (detect: 896×512, a kaputelefon 640×480) – erre illeszkedik az útvonal
export const LOG_RATIO = { cam_1: 896 / 512, cam_2: 896 / 512, cam_3: 640 / 480 };
// az esemény helyei olvasható néven (zóna nélkül / csak utcai zónában: „Utca”)
export const logPlaces = (ev) => { const z = [...new Set((ev.zones || []).map((x) => LOG_ZONE[x] || escapeHtml(x)))]; return z.length ? z : logManual(ev) ? [LOG_MANUAL_PLACE[ev.camera] || "Udvar"] : ["Utca"]; };
// egy sor a listában / egy a jelvényen: az időben átfedő, azonos fajtájú események (pl. egy csoport együtt elsétál: a Frigate fejenként
// külön eseményt ad) – evs: kezdés szerint növekvő; rep: a leghosszabb esemény (a klipje), ids: az összes, end: a legkésőbbi vége
export const logGroups = (evs) => {
  /** @type {any[]} */
  const grps = [];
  for (const e of evs) {
    const kind = logKind(e);
    let g = null;
    for (let i = grps.length - 1; i >= 0 && !g; i--) if (grps[i].label === kind) g = grps[i];
    if (g && e.start_time <= g.end + 5) { g.evs.push(e); g.end = Math.max(g.end, e.end_time ?? Infinity); } else grps.push({ label: kind, evs: [e], end: e.end_time ?? Infinity });
  }
  for (const g of grps) {
    g.rep = g.evs.reduce((x, y) => ((y.end_time ?? Infinity) - y.start_time > (x.end_time ?? Infinity) - x.start_time ? y : x));
    g.ids = g.evs.map((e) => e.id);
  }
  return grps;
};
// időszak-kulcsok: "ejjel" (a legutóbbi / mostani éjszaka), "ma", "d:ÉÉÉÉ-HH-NN" (egy nap), "n:ÉÉÉÉ-HH-NN" (az aznap reggel
// véget érő éjszaka, előző nap 20:00 – 07:00), "12" / "24" / "168" (az utolsó N óra) az „éjjel” melyik nap reggelén ér véget
// (20 óra után: holnap)
export const nightEnd = (now = new Date()) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getHours() >= 20 ? 1 : 0)));
// a mai nap / a mostani éjszaka a rövid kulcsot kapja (a jelvény is az "ejjel" adatát használja)
export const logKey = (k, now = new Date()) => (k === `n:${nightEnd(now)}` ? "ejjel" : k === `d:${ymd(now)}` ? "ma" : k);
// időablak (unix mp)
/** @param {any} k „ejjel” | „ma” | „d:…” | „n:…” | órák száma @param {any} [now] Date */
export const logRange = (k, now = new Date()) => {
  if (k === "ejjel") k = `n:${nightEnd(now)}`;
  else if (k === "ma") k = `d:${ymd(now)}`;
  const n = now / 1000;
  if (k.startsWith("d:")) return [ymdDate(k.slice(2)) / 1000, Math.min(ymdDate(k.slice(2), 1) / 1000, n)];
  if (k.startsWith("n:")) {
    const s = ymdDate(k.slice(2), -1), e = ymdDate(k.slice(2));
    s.setHours(20); e.setHours(7);
    return [s / 1000, Math.min(e / 1000, n)];
  }
  return [n - k * 3600, n];
};
// lapozás egy nappal / éjszakával (az órás időszakoknál nincs; a jövőbe nem)
export const logShift = (k, dir, now = new Date()) => {
  const rangeKey = k === "ejjel" ? `n:${nightEnd(now)}` : k === "ma" ? `d:${ymd(now)}` : k;
  if (!/^[dn]:/.test(rangeKey)) return null;
  const x = ymd(ymdDate(rangeKey.slice(2), dir));
  return x > (rangeKey[0] === "n" ? nightEnd(now) : ymd(now)) ? null : logKey(`${rangeKey[0]}:${x}`, now);
};
/** @param {string} s @param {any} [now] Date */
export const logDay = (s, now = new Date()) => {
  const d = ymdDate(s), diff = Math.round((ymdDate(ymd(now)) - d) / 864e5);
  return diff === 0 ? "Ma" : diff === 1 ? "Tegnap" : d.toLocaleDateString("hu-HU", { month: "short", day: "numeric", weekday: "long" });
};
export const logName = (k) => {
  if (k === "ejjel") return "Éjjel";
  if (k === "ma") return "Ma";
  if (k.startsWith("d:")) return logDay(k.slice(2));
  if (k.startsWith("n:")) {
    const e = ymdDate(k.slice(2)), s = ymdDate(k.slice(2), -1);
    return `${s.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })}–${e.getDate()}. éjjel`;
  }
  return +k >= 48 ? `${Math.round(k / 24)} nap` : `${k} óra`;
};
// gyorsgombok az időszak-panelen
export const LOG_PRESETS = [["ejjel", "Éjjel", "mdi:weather-night"], ["ma", "Ma", "mdi:calendar-today"], ["tegnap", "Tegnap", "mdi:calendar-arrow-left"],
  ["12", "12 óra", "mdi:clock-outline"], ["24", "24 óra", "mdi:hours-24"], ["168", "7 nap", "mdi:calendar-week"]];
