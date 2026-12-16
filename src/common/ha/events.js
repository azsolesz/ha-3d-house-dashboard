// =====================================================================================================================
// common/ha/events.js – a HA frontendnek szóló DOM-események. A HA és a browser_mod
// buborékoló, árnyékgyökéren átmenő eseményeket figyel (hass-more-info, location-changed, ll-custom); ezek nevét és formáját csak ez a fájl ismeri.
// =====================================================================================================================

/** @typedef {import("./types.js").DomAction} DomAction */

/**
 * @template [T=Record<string, unknown>]
 * @param {EventTarget} node @param {string} type @param {T} [detail]
 * @returns {CustomEvent<T>}
 */
export function fire(node, type, detail = /** @type {T} */ ({})) {
  const ev = new CustomEvent(type, { bubbles: true, composed: true, detail });
  node.dispatchEvent(ev);
  return ev;
}
/** @param {EventTarget} node @param {string | null | undefined} entityId */
export const moreInfo = (node, entityId) => { if (entityId) fire(node, "hass-more-info", { entityId }); };

// a HA útválasztója a history + „location-changed” eseményt figyeli (ez a frontend nyilvános navigate() megoldása is)
/** @param {string | null | undefined} path @param {boolean} [replace] */
export function navigate(path, replace = false) {
  if (!path) return;
  history[replace ? "replaceState" : "pushState"](null, "", path);
  fire(window, "location-changed", { replace });
}

// ---- fire-dom-event (ll-custom) -----------------------------------------------------------------------------------------
// A HA kártyáinak „fire-dom-event” művelete ll-custom eseményt küld; ezt a browser_mod a document.body-n figyeli (ablak nyitása, zárása), és a
// saját kulcsainkat (house_open, house_camera_log) a dashboard. A küldés és a figyelés csak itt ismeri az esemény nevét.
const DOM_ACTION = "ll-custom";
/** @param {EventTarget} node @param {DomAction} detail @returns {CustomEvent<DomAction>} */
export const fireDomAction = (node, detail) => fire(node, DOM_ACTION, detail);
/**
 * Figyelő a fire-dom-event kérésekre; a visszaadott függvény leveszi.
 * @param {EventTarget} target @param {(ev: CustomEvent<DomAction | undefined>) => void} handler @param {AddEventListenerOptions} [options]
 * @returns {() => void}
 */
export function onDomAction(target, handler, options) {
  const f = /** @type {EventListener} */ (/** @type {unknown} */ (handler));
  target.addEventListener(DOM_ACTION, f, options);
  return () => target.removeEventListener(DOM_ACTION, f, options);
}
