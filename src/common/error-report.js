// ===================================================================================================================== Hibajelzés a HA-ba. A dashboard elkapott hibái (a house-view és a szobapanel _safe hibaszigetelése, a beágyazott
// kártyák hass-frissítése, a saját csomagjainkból jövő el nem kapott kivételek, a fekete doboz összeomlás-jelentése) a böngésző konzolján túl a „Dashboard – Hiba jelentése” HA-szkript kapja meg őket (script.dashboard_hiba_jelentes): az
// beírja a HA naplójába (logger: haz_render.hiba), az input_text.house_text_4 segédbe, és (óránként legfeljebb egyszer) értesít. Betöltésenként hibánként egyszer, összesen legfeljebb MAX jelentés; semmit nem lát belőle. A jelentés hibája
// nem jelent újra. =====================================================================================================================
import { callScriptQuiet, setHassErrorHook } from "./ha-compat.js";

const MAX = 8;
const seen = new Set();
let hass = null, sent = 0, queue = [];

// eszköz: a browser_mod azonosítója (pl. Nappali_tablet), különben a böngésző rövid neve; a képernyőméret mellé
const device = () => {
  let id = "";
  try { id = (localStorage.getItem("browser_mod-browser-id") || "").replace(/^"|"$/g, ""); } catch (e) { /* tiltott tároló */ }
  const u = navigator.userAgent;
  const ua = window.fully ? "Fully Kiosk" : (u.match(/iPhone|iPad|Android|Windows|Macintosh|Linux/) || ["?"])[0];
  return `${id || ua} ${innerWidth}x${innerHeight}`;
};

const send = (r) => {
  sent++;
  callScriptQuiet(hass, "dashboard_hiba_jelentes", { forras: r.source, resz: r.part, uzenet: r.msg, eszkoz: device(), oldal: location.pathname });
};

// a HA-kapcsolat (az első hass-beállításkor); az addig gyűlt jelentések ekkor mennek el. A tesztoldal (window.houseNoErrorReport) nem jelent.
export const setErrorReportHass = (h) => {
  if (!h?.callService || hass === h) return;
  hass = h;
  const q = queue;
  queue = [];
  for (const r of q) if (sent < MAX) send(r);
};

// source: house-view | room-panel | kártya | globális | fekete doboz; part: a rész neve; err: Error vagy szöveg
export const reportError = (source, part, err) => {
  if (window.houseNoErrorReport) return;
  const msg = String(err?.message || err || "?").slice(0, 160);
  const key = `${source}|${part}|${msg}`;
  if (seen.has(key) || sent + queue.length >= MAX) return;
  seen.add(key);
  const r = { source, part: String(part || "").slice(0, 60), msg };
  if (hass) send(r); else queue.push(r);
};

// a beágyazott kártyák hass-frissítésének hibái (ha-compat setHass)
setHassErrorHook((el, e) => reportError("kártya", el?.localName || "?", e));

// el nem kapott kivételek, de csak a saját csomagjainkból (a HA és a többi kártya hibái nem ide tartoznak). Egyszer települ.
let installed = false;
export const installGlobalErrorReport = () => {
  if (installed) return;
  installed = true;
  const ours = (s) => /\/local\/house\/|house-[a-z-]+\.js|house-shared-/.test(String(s || ""));
  addEventListener("error", (e) => { if (ours(e.filename) || ours(e.error?.stack)) reportError("globális", (String(e.filename || "").split("/").pop() || "").split("?")[0], e.error || e.message); });
  addEventListener("unhandledrejection", (e) => { if (ours(e.reason?.stack)) reportError("globális", "ígéret", e.reason); });
};
