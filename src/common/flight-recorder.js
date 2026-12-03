// =====================================================================================================================
// Fekete doboz – iPhone-on (Companion app, WKWebView) a WebKit-folyamat halála után az app újratölti a lapot, és JS-hiba nem marad utána (a HA naplójában
// nincs nyoma). A dashboard a fontos lépéseket (koppintás, ablak nyílik / zárul, nézetváltás, szobai élőkép indul / leáll, percenkénti szívverés) a
// localStorage-be írja. Ha a következő betöltés tiszta kilépés (pagehide, háttérbe kerülés) nélkül jön, az utolsó nyomokat egyszer a HA naplójába küldi:
// system_log.write, logger: haz_render.fekete_doboz. Legfeljebb 16 bejegyzés, a hiba a felületen nem látszik. Az első 3 percben 10 mp-enként jegyez (a ritkább
// jegyzésnél a rövid életű betöltés „0 mp élt” lenne), felismeri a Fully Kiosk böngészőt, a 3D betöltését is jegyzi (motor: fénytérképek, house-view: első
// kép), és a tablet napi 04:00-s ütemezett ki-bekapcsolását nem összeomlásként, hanem tájékoztatásként írja a naplóba.
// =====================================================================================================================
import { callService } from "./ha-compat.js";
import { reportError, setErrorReportHass } from "./error-report.js";

const KEY = "haz-render:fd", N = 16, FRESH = 10 * 60000;
let st = null;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...st, prev: undefined })); } catch (e) { /* tele / tiltott: nem baj */ } };
const lastAt = (s) => Math.max(s?.beat || 0, ...(s?.ev || []).map((e) => e[0]));

// az előző munkamenet, ha gyanúsan ért véget (különben null); többször hívható
export const flightRecorderInit = () => {
  if (st) return st.prev;
  const prev = load();
  st = { t0: Date.now(), beat: Date.now(), clean: false, ev: [], prev: null, n: (prev?.n || 0) + 1,
    env: `${innerWidth}x${innerHeight}@${window.devicePixelRatio || 1}` };
  if (prev && !prev.clean && prev.ev?.length && Date.now() - lastAt(prev) < FRESH) { delete prev.prev; st.prev = prev; }
  // tiszta kilépés: a lap elhagyása, illetve háttérbe kerülés (ott az iOS később jogosan is leállíthatja az appot)
  addEventListener("pagehide", () => { st.clean = true; flightRecorderMark("pagehide"); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { flightRecorderMark("háttér"); st.clean = true; save(); } else { st.clean = false; flightRecorderMark("előtér"); }
  });
  setInterval(() => { // az első 3 percben 10 mp-enként, utána percenként
    if (document.hidden) return;
    const now = Date.now();
    if (now - st.t0 < 180000 || now - st.beat >= 59000) { st.beat = now; save(); }
  }, 10000);
  save();
  return st.prev;
};

export const flightRecorderMark = (k, d) => {
  if (!st) flightRecorderInit();
  st.ev.push([Date.now(), k, d == null ? "" : String(d).slice(0, 80)]);
  if (st.ev.length > N) st.ev.shift();
  save();
};

// a gyanús előző munkamenet jelentése a HA naplójába (egyszer)
export const flightRecorderReport = (hass) => {
  flightRecorderInit(); // a HA a hass-t a csatolás előtt is beállíthatja
  if (!st.prev || st.sent || !hass?.callService) return;
  st.sent = true;
  const p = st.prev, end = lastAt(p), gap = Math.round((st.t0 - end) / 1000);
  const ev = p.ev.map(([t, k, d]) => `${((t - end) / 1000).toFixed(1)} mp ${k}${d ? ` (${d})` : ""}`).join("; ");
  // a Fully Kiosk felismerése (a window.fully felülete; a Fully a user-agentben „diordnA”-t is írhat)
  const u = navigator.userAgent, ua = window.fully ? `Fully Kiosk (${(u.match(/Android [\d.]+/) || ["Android"])[0]})`
    : (u.match(/(iPhone|iPad|Android)[^;)]*/) || (/diordnA/.test(u) ? ["Android (Fully)"] : null) || ["?"])[0];
  // a tablet napi ütemezett ki-bekapcsolása (04:00 körül, legalább 2 perc kiesés) nem hiba
  const ed = new Date(end), min = ed.getHours() * 60 + ed.getMinutes(), scheduled = gap >= 120 && min >= 238 && min <= 242;
  const what = scheduled ? "a tablet 04:00-s ütemezett ki-bekapcsolásával ért véget (nem hiba)"
    : "tiszta kilépés nélkül ért véget (valószínűleg a böngészőfolyamat halt meg: összeomlás, vagy a rendszer leállította)";
  const message = `Main dashboard: az előző betöltés ${what}, ${gap} mp múlva újratöltődött. ` +
    `Eszköz: ${ua}, ${p.env}, ${Math.round((end - p.t0) / 1000)} mp élt, ${st.n}. betöltés. Az utolsó nyomok (a halálhoz képest): ${ev}`;
  callService(hass, "system_log", "write", { message, level: scheduled ? "info" : "warning", logger: "haz_render.fekete_doboz" }); // a közös hívón át
  // a nem ütemezett újratöltés a hibajelzőhöz is megy (értesítés, input_text.house_text_4); a részletek a fenti naplóbejegyzésben vannak
  if (!scheduled) { setErrorReportHass(hass); reportError("fekete doboz", ua, `váratlan újratöltés, ${Math.round((end - p.t0) / 1000)} mp élt, ${gap} mp kiesés`); }
};
