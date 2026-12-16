// ha-compat.js – a Home Assistant frontend és a Nappali dashboard egyetlen érintkezési rétege
// Cél: ha egy HA- (vagy browser_mod-) frissítés a frontend belső működésén változtat, CSAK a common/ha/ fájljait kelljen javítani. A dashboard
// többi része innen importál (ez a kapu – a tools/layers.mjs ellenőrzi); a megvalósítás felelősség szerint a common/ha/ alatt van
//   - ha/log.js – egyszeri konzolüzenetek (warnOnce)
//   - ha/elements.js – elem-regisztráció (defineElement), hass-átadás hibahatárral (setHass), HA-kártyák (cardHelpers / createCard)
//                          a saját ablakok helye (overlayRoot)
//   - ha/events.js – HA-események (fire, moreInfo, navigate) és a fire-dom-event küldése / figyelése (fireDomAction, onDomAction)
//   - ha/connection.js – a kapcsolat állapota (has*, wsDown) és életben tartása a falipaneleken
//   - ha/calls.js – szolgáltatáshívás hibakezeléssel, websocket-, REST-kérés, feliratkozás, a hiba szövege (serviceFailText)
//   - ha/actions.js – a kártyaműveletek (handleAction: tap_action / hold_action formátum)
//   - ha/browser-mod.js – a browser_mod ablakai (popup-kérés, bezárás, közös stílus, nyitott ablak), eszközazonosító (browserId)
//   - ha/entity.js – elavult / elavulható attribútumok tartalékkal (sunInfo, vacuumBattery), a HA fordításai (fmtState, fmtAttr)
//   - ha/types.js – a hass használt részének típusa (HassApi)
// Szabály: a kártyák NE hívják közvetlenül a window.loadCardHelpers-t, NE küldjenek / figyeljenek maguk hass-more-info / location-changed /
// ll-custom eseményt, NE nyúljanak a browser_mod-hoz, NE hívják a customElements.define-t, és NE olvassák közvetlenül a sun.sun
// attribútumait – erre valók az alábbi függvények. Új HA-függőség csak a common/ha/ alá kerülhet, és innen adjuk tovább

// A nyilvános felület név szerint; új név csak ide felvéve érhető el a többi rétegből.
export { warnOnce } from "./ha/log.js";
export { defineElement, setHassErrorHook, setHass, hasCardHelpers, cardHelpers, createCard, overlayRoot } from "./ha/elements.js";
export { fire, moreInfo, navigate, fireDomAction, onDomAction } from "./ha/events.js";
export { hasWebSocket, hasServiceApi, hasRestApi, hasSubscribe, wsDown, keepConnectionWhenHidden, keepReconnectingWhenHidden, blockFreezeSuspend,
  muteConnectionToast } from "./ha/connection.js";
export { callService, callScriptQuiet, callServiceResponse, callWS, signPath, callApi, subscribeMessage, serviceFailText } from "./ha/calls.js";
export { handleAction } from "./ha/actions.js";
export { popupRequest, isClosePopup, closePopup, popupContent, withPopupContent, withPopupStyle, browserMod, hasOpenPopup, popupSurface,
  browserId } from "./ha/browser-mod.js";
export { cameraView, sunInfo, vacuumBattery, fmtState, fmtAttr } from "./ha/entity.js";

// a típusok a hívóknak (JSDoc: import("../common/ha-compat.js").HassApi)
/** @typedef {import("./ha/types.js").HassApi} HassApi */
/** @typedef {import("./ha/types.js").HassError} HassError */
/** @typedef {import("./ha/types.js").CardAction} CardAction */
/** @typedef {import("./ha/types.js").DomAction} DomAction */
/** @typedef {import("./ha/elements.js").CardElement} CardElement */
