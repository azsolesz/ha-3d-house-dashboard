// =====================================================================================================================
// common/ha/browser-mod.js – a browser_mod kiegészítő ablakai és azonosítója. A browser_mod belső szerkezetére
// (window.browser_mod, a popup-hívás formája, az eszközazonosító tárolási kulcsa, a HA párbeszédablakának belső elemei) csak ez a fájl épít:
// egy browser_mod- / HA-frissítés után itt kell javítani. A régi helyek (keret, kártyák, hibajelző) innen kapják.
// =====================================================================================================================
import { fireDomAction } from "./events.js";
import { POPUP_SCRIM } from "../popup-scrim.js";

/** @typedef {import("./types.js").DomAction} DomAction */
/** @typedef {import("./types.js").BrowserModCall} BrowserModCall */
/** @typedef {NonNullable<Window["browser_mod"]>} BrowserMod */

const POPUP_SVC = /^(browser_mod\.)?popup$/, CLOSE_SVC = /^(browser_mod\.)?close_popup$/;

// ---- a popup-kérés (fire-dom-event → browser_mod.popup) ----------------------------------------------------------------
/** @param {unknown} detail @returns {BrowserModCall | undefined} */
const callOf = (detail) => /** @type {DomAction | null | undefined} */ (detail)?.browser_mod;
/** ablaknyitó kérés-e: a browser_mod-hívás, ha popup; különben null @param {unknown} detail @returns {BrowserModCall | null} */
export function popupRequest(detail) {
  const bm = callOf(detail);
  return bm && POPUP_SVC.test(bm.service || "") ? bm : null;
}
/** ablakbezáró kérés-e (browser_mod.close_popup) @param {unknown} detail @returns {boolean} */
export const isClosePopup = (detail) => CLOSE_SVC.test(callOf(detail)?.service || "");
/** a browser_mod ablakainak bezárása ezen a böngészőn (a browser_mod a fire-dom-event-et a document.body-n figyeli) @param {EventTarget} [node] */
export const closePopup = (node = document.body) => { fireDomAction(node, { browser_mod: { service: "browser_mod.close_popup", data: {} } }); };

// egy művelet popup-tartalma (data.content: a kártya beállítása), ha van; a hívó ennek type-ja szerint dönt
/** @param {unknown} action @returns {Record<string, unknown> | undefined} */
export function popupContent(action) {
  const c = callOf(action)?.data?.content;
  return c && typeof c === "object" ? /** @type {Record<string, unknown>} */ (c) : undefined;
}
// a művelet mély másolata, a popup-tartalom kiegészítve (pl. a havi naptár focus-a) – az élő beállítás nem változik.
// Ha a műveletnek nincs popup-tartalma, változatlanul adja vissza.
/** @template T @param {T} action @param {Record<string, unknown>} patch @returns {T} */
export function withPopupContent(action, patch) {
  if (!popupContent(action)) return action;
  const copy = /** @type {T} */ (JSON.parse(JSON.stringify(action)));
  Object.assign(/** @type {Record<string, unknown>} */ (popupContent(copy)), patch);
  return copy;
}

// ---- browser_mod ablakok közös stílusa --------------------------------------------------------------------------------
// A dashboard minden ablaka ugyanazt a stílust használja, amely a HA / browser_mod belső elemeire hivatkozik (ha-dialog,
// slot="headerTitle" …). Ez a haz-nappali beállításában egyszer van megadva (popup_style, popup_style_wide), és minden olyan
// fire-dom-event megkapja, amelynek nincs saját style-ja. Új HA / browser_mod után csak azt az egyet kell javítani.
/** @param {DomAction | null | undefined} detail @param {string | undefined} base @param {string} [wide] @returns {DomAction | null} */
export function withPopupStyle(detail, base, wide) {
  const bm = detail ? popupRequest(detail) : null;
  if (!detail || !base || !bm || (bm.data && "style" in bm.data)) return null;
  const data = { ...(bm.data || {}) };
  // A HA ablaka (wa-dialog) a háttérréteg színét a --wa-color-overlay-modal-ból veszi; az elmosást a HA változójával kapcsoljuk ki.
  data.style = base + (data.size === "wide" && wide ? "\n" + wide : "") +
    `\nha-dialog { --ha-dialog-scrim-backdrop-filter: none !important; --wa-color-overlay-modal: ${POPUP_SCRIM}; }`;
  return { ...detail, browser_mod: { ...bm, data } };
}

// ---- a browser_mod objektuma és ablakai ---------------------------------------------------------------------------------
// a browser_mod a lap betöltése után jelenik meg (addig, és nélküle: null)
/** @returns {BrowserMod | null} */
export const browserMod = () => window.browser_mod || null;
// van-e nyitott browser_mod ablak (az openPopups listája; régi változatnál / nélküle: nincs)
/** @returns {boolean} */
export function hasOpenPopup() {
  try { return (window.browser_mod?.openPopups?.length || 0) > 0; } catch (e) { return false; }
}
// A browser_mod tartalék ablaka. Ismeretlen HA-szerkezetnél marad az alapmozgás.
/** @param {Element | null | undefined} popup @returns {{ hd: Element | null | undefined, dl: Element | null | undefined }} */
export function popupSurface(popup) {
  const hd = popup?.shadowRoot?.querySelector("ha-dialog");
  const wd = hd?.shadowRoot?.querySelector("wa-dialog");
  const dl = wd?.shadowRoot?.querySelector("dialog[part~=dialog]") || wd?.shadowRoot?.querySelector("dialog");
  return { hd, dl };
}

// ---- eszközazonosító ---------------------------------------------------------------------------------------------------
// a browser_mod azonosítója ezen a böngészőn (pl. Nappali_tablet; a browser_mod a localStorage-ban, idézőjelek között tárolja); nélküle ""
/** @returns {string} */
export function browserId() {
  try { return (localStorage.getItem("browser_mod-browser-id") || "").replace(/^"|"$/g, ""); } catch (e) { return ""; } // tiltott tároló
}
