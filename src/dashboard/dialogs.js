// A keret saját felugró ablaka. A keretből induló browser_mod-ablakkérést (fire-dom-event → browser_mod.popup, kártya-tartalommal, más
// böngészőre nem célozva) a HA modális ablaka helyett a house-frame-dialog nyitja (frame-dialog.js; az ok és a kinézet ott van leírva).
// Ha a HA kártyakészítője nincs meg, vagy a tartalom nem készül el, a kérés tovább megy a browser_mod felé. A bezárási kérést
// (browser_mod.close_popup) a lap bármely részéről figyeli: a személy-ablak saját bezárója és a kameranapló megnyitása (camera-link.js)
// ezt küldi. A szerverről (automatizmusból) küldött close_popup a saját ablakot nem zárja, mert az a browser_mod saját ablakaira
// vonatkozik (kapucsengő, kapu).

// Önálló rész: a saját állapota az egyetlen ablak-elem és a bezárási figyelő; a kerettel a host felületen át beszél
// (house-dashboard.js _dialogs). Nyilvános: take, setHass, closeNow, init, drop.
import { hasCardHelpers, cardHelpers, warnOnce } from "../common/ha-compat.js";
import { reportError } from "../common/error-report.js";
import "./frame-dialog.js"; // a <house-frame-dialog> regisztrálása

const POPUP_SVC = /^(browser_mod\.)?popup$/, CLOSE_SVC = /^(browser_mod\.)?close_popup$/;

/**
 * @typedef {{ hass: () => any, config: () => any, takeTap: () => ({ x: number, y: number } | null), fallback: (detail: any) => void }} DialogsHost
 */
export class FrameDialogs {
  /** @param {DialogsHost} host */
  constructor(host) { this._host = host; this._el = null; this._onClose = null; }

  // megmondja, hogy a kérés ehhez a réteghez tartozik-e: ha igen, aszinkron nyit és true-t ad (a hívó megállítja az eseményt);
  // különben false, és a kérés megy tovább
  take(detail) {
    const bm = detail?.browser_mod, d = bm?.data;
    if (!bm || !POPUP_SVC.test(bm.service || "") || !d || !d.content || typeof d.content !== "object" || d.browser_id || !hasCardHelpers()) return false;
    const from = this._host.takeTap();
    cardHelpers().then((helpers) => {
      if (!helpers) throw new Error("nincs kártyakészítő (loadCardHelpers)");
      // createElement (nem new): kétszeri betöltésnél is az elsőként regisztrált osztály példánya jön létre
      const el = (this._el ||= /** @type {import("./frame-dialog.js").HouseFrameDialog} */ (document.createElement("house-frame-dialog")));
      el.show(d, helpers, this._host.hass(), from, this._host.config() || {});
    }).catch((e) => {
      warnOnce("frame-dialog", "saját ablak – a régi úton nyílik:", e?.message || e);
      reportError("dashboard", "frame-dialog", e);
      try { this._el?.closeDialog(true); } catch (x) { /* a hiba már jelentve */ }
      this._host.fallback(detail);
    });
    return true;
  }

  setHass(h) { if (this._el?.open) this._el.hass = h; }

  // azonnali zárás (a keret leválásakor – a tartalma a dashboardhoz tartozik)
  closeNow() { this._el?.closeDialog(true); }

  // a bezárási kérés figyelője (a lap bármely részéről: a browser_mod is a document.body-n figyeli)
  init() {
    if (this._onClose) return;
    this._onClose = (e) => { if (CLOSE_SVC.test(e.detail?.browser_mod?.service || "")) this._el?.closeDialog(); };
    addEventListener("ll-custom", this._onClose);
  }

  drop() {
    if (this._onClose) removeEventListener("ll-custom", this._onClose);
    this._onClose = null;
    this.closeNow();
  }
}
