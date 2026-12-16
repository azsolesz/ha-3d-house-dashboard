// ===================================================================================================================== Hibajelzés a HA-ba. A dashboard elkapott hibái (a house-view és a szobapanel _safe hibaszigetelése, a beágyazott
// kártyák hass-frissítése, a saját csomagjainkból jövő el nem kapott kivételek, a fekete doboz összeomlás-jelentése) a böngésző konzolján túl a „Dashboard – Hiba jelentése” HA-szkript kapja meg őket (script.dashboard_hiba_jelentes): az
// beírja a HA naplójába (logger: haz_render.hiba), az input_text.house_text_4 segédbe, és (óránként legfeljebb egyszer) értesít. Betöltésenként hibánként egyszer, összesen legfeljebb 8 jelentés; semmit nem lát belőle. A jelentés hibája nem
// jelent újra. ez a vékony illesztő (a HA-kapcsolat, a böngésző adatai, az eseményfigyelők); a sor, az ismétlés- és darabkorlát és az eszköz felismerése a common/domain/diagnostics.js-ben (tesztelhető, mellékhatás nélkül).
// =====================================================================================================================
import { hasServiceApi, callScriptQuiet, setHassErrorHook, browserId } from "./ha-compat.js";
import { ErrorReportQueue, deviceLabel } from "./domain/diagnostics.js";

/** @typedef {import("./ha-compat.js").HassApi} HassApi */

/** @type {HassApi | null} */
let hass = null;
// eszköz: a browser_mod azonosítója (pl. Nappali_tablet), különben a böngésző rövid neve; a képernyőméret mellé – a küldés pillanatában
const device = () => deviceLabel(browserId(), navigator.userAgent, !!window.fully, innerWidth, innerHeight);
const queue = new ErrorReportQueue((r) =>
  callScriptQuiet(hass, "dashboard_hiba_jelentes", { forras: r.source, resz: r.part, uzenet: r.msg, eszkoz: device(), oldal: location.pathname }));

// a HA-kapcsolat (az első hass-beállításkor); az addig gyűlt jelentések ekkor mennek el. A tesztoldal (window.houseNoErrorReport) nem jelent.
/** @param {HassApi | null | undefined} h */
export const setErrorReportHass = (h) => {
  if (!h || !hasServiceApi(h) || hass === h) return;
  hass = h;
  queue.flush();
};

// source: house-view | room-panel | kártya | globális | fekete doboz; part: a rész neve; err: Error vagy szöveg
/** @param {string} source @param {unknown} part @param {unknown} err */
export const reportError = (source, part, err) => {
  if (window.houseNoErrorReport) return;
  queue.add(source, part, err);
};

// a beágyazott kártyák hass-frissítésének hibái (ha-compat setHass)
setHassErrorHook((el, e) => reportError("kártya", el?.localName || "?", e));

// el nem kapott kivételek, de csak a saját csomagjainkból (a HA és a többi kártya hibái nem ide tartoznak). Egyszer települ.
let installed = false;
/** @param {unknown} s */
const ours = (s) => /\/local\/house\/|house-[a-z-]+\.js|house-shared-/.test(String(s || ""));
/** @param {unknown} x */
const stackOf = (x) => /** @type {{ stack?: unknown } | null | undefined} */ (x)?.stack;
export const installGlobalErrorReport = () => {
  if (installed) return;
  installed = true;
  addEventListener("error", (e) => { if (ours(e.filename) || ours(stackOf(e.error))) reportError("globális", (String(e.filename || "").split("/").pop() || "").split("?")[0], e.error || e.message); });
  addEventListener("unhandledrejection", (e) => { if (ours(stackOf(e.reason))) reportError("globális", "ígéret", e.reason); });
};
