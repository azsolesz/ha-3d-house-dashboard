// ===================================================================================================================== nu-feketedoboz –
// iPhone-on (Companion app, WKWebView) a WebKit-folyamat halála után az app újratölti a lapot, és JS-hiba nem marad utána (a HA naplójában
// nincs nyoma). A dashboard a fontos lépéseket (koppintás, ablak nyílik / zárul, nézetváltás, szobai élőkép indul / leáll, percenkénti
// szívverés) a localStorage-be írja. Ha a következő betöltés tiszta kilépés (pagehide, háttérbe kerülés) nélkül jön, az utolsó nyomokat
// egyszer a HA naplójába küldi: system_log.write, logger: haz_render.fekete_doboz. Legfeljebb 16 bejegyzés, semmit nem lát belőle. az első 3
// percben 10 mp-enként jegyez (a ritkább jegyzésnél a rövid életű betöltés „0 mp élt” lenne), felismeri a Fully Kiosk böngészőt, a 3D
// betöltését is jegyzi (motor: fénytérképek, house-view: első kép), és a tablet napi 04:00-s ütemezett ki-bekapcsolását nem összeomlásként,
// hanem tájékoztatásként írja a naplóba. ez a vékony illesztő (tároló, eseményfigyelők, időzítő, HA-hívás); a munkamenet, a jegyzések, a
// szívverés, a gyanús előző betöltés és a naplóbejegyzés szövege a common/domain/diagnostics.js-ben (tesztelhető, mellékhatás nélkül).
// =====================================================================================================================
import { hasServiceApi, callService } from "./ha-compat.js";
import { reportError, setErrorReportHass } from "./error-report.js";
import { readSession, newSession, suspectPrevious, addMark, beatDue, crashReport, deviceDetail } from "./domain/diagnostics.js";

/** @typedef {import("./domain/diagnostics.js").Session} Session */
/** @typedef {import("./ha-compat.js").HassApi} HassApi */

const KEY = "haz-render:fd";
/** @type {Session | null} */
let st = null;
/** @returns {Session | null} */
const load = () => { try { return readSession(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { return null; } };
/** @param {Session} s */
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify({ ...s, prev: undefined })); } catch (e) { /* tele / tiltott: nem baj */ } };

// a mostani munkamenet (első használatkor indul – a HA a hass-t a csatolás előtt is beállíthatja)
/** @returns {Session} */
function session() {
  if (st) return st;
  const prev = load(), s = newSession(prev, Date.now(), `${innerWidth}x${innerHeight}@${window.devicePixelRatio || 1}`);
  st = s;
  s.prev = suspectPrevious(prev, Date.now());
  // tiszta kilépés: a lap elhagyása, illetve háttérbe kerülés (ott az iOS később jogosan is leállíthatja az appot)
  addEventListener("pagehide", () => { s.clean = true; flightRecorderMark("pagehide"); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { flightRecorderMark("háttér"); s.clean = true; save(s); } else { s.clean = false; flightRecorderMark("előtér"); }
  });
  setInterval(() => { // az első 3 percben 10 mp-enként, utána percenként
    if (document.hidden) return;
    const now = Date.now();
    if (beatDue(s, now)) { s.beat = now; save(s); }
  }, 10000);
  save(s);
  return s;
}

// az előző munkamenet, ha gyanúsan ért véget (különben null); többször hívható
/** @returns {Session | null} */
export const flightRecorderInit = () => session().prev ?? null;

/** @param {string} k @param {unknown} [d] */
export const flightRecorderMark = (k, d) => {
  const s = session();
  addMark(s.ev, Date.now(), k, d);
  save(s);
};

// a gyanús előző munkamenet jelentése a HA naplójába (egyszer)
/** @param {HassApi | null | undefined} hass */
export const flightRecorderReport = (hass) => {
  const s = session();
  if (!s.prev || s.sent || !hasServiceApi(hass)) return;
  s.sent = true;
  const device = deviceDetail(navigator.userAgent, !!window.fully);
  const r = crashReport(s.prev, s.t0, s.n, device);
  callService(hass, "system_log", "write", { message: r.message, level: r.level, logger: "haz_render.fekete_doboz" }); // a közös hívón át
  // a nem ütemezett újratöltés a hibajelzőhöz is (értesítés, input_text.house_text_4); a részletek a fenti naplóbejegyzésben
  if (!r.scheduled) { setErrorReportHass(hass); reportError("fekete doboz", device, r.error); }
};
