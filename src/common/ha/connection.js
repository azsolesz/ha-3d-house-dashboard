// =====================================================================================================================
// common/ha/connection.js – a HA-kapcsolat állapota és életben tartása
// =====================================================================================================================
import { warnOnce } from "./log.js";
import { fire } from "./events.js";

/** @typedef {import("./types.js").HassApi} HassApi */
/** @typedef {HassApi | null | undefined} MaybeHass */

// mit ad a hass (a HA frontend mindet; a próbaoldal szimulátora egy részét; egy jövőbeli HA elvehet belőle)
/** @param {MaybeHass} h */
export const hasWebSocket = (h) => typeof h?.callWS === "function";
/** @param {MaybeHass} h */
export const hasServiceApi = (h) => typeof h?.callService === "function";
// REST-kérés a HA hitelesítésével, a websocket állapotától függetlenül (a szobapanel ébredés utáni tartalék útja)
/** @param {MaybeHass} hass */
export const hasRestApi = (hass) => typeof hass?.callApi === "function";
/** @param {MaybeHass} hass */
export const hasSubscribe = (hass) => typeof hass?.connection?.subscribeMessage === "function";
// Biztosan nem él-e a websocket (a HA két helyen jelzi; ismeretlen állapotnál false – ilyenkor a rendes út megy)
/** @param {MaybeHass} hass */
export const wsDown = (hass) => hass?.connected === false || hass?.connection?.connected === false;

// a HA felülete alapból 5 perccel azután bontja a kapcsolatot, hogy a lap nem látszik (hass.suspendWhenHidden; a profiloldal
// „Automatikus kapcsolatbontás” kapcsolója, böngészőnként a localStorage-ban). A falipaneleken (30 mp után alvó kijelző) ettől ébredéskor
// ~1 mp-ig a régi állapot látszott, aztán minden egyszerre ugrott. A profiloldal is ezt az eseményt küldi (a <home-assistant> elem kezeli,
// és tárolja). Ha egy HA-frissítés átnevezi, a régi viselkedés jön vissza (ébredéskor újrakapcsolódás), más nem romlik el.
/** @param {(EventTarget & { isConnected?: boolean }) | null | undefined} node @param {MaybeHass} hass @returns {boolean} */
export function keepConnectionWhenHidden(node, hass) {
  if (!node?.isConnected || !hass || hass.suspendWhenHidden === false) return false;
  fire(node, "hass-suspend-when-hidden", { suspend: false });
  return true;
}
// a fenti kevés. A HA felülete (home-assistant.ts, 2026.11) a lap elrejtésekor MINDIG felfüggeszti az
// újrakapcsolódást a következő láthatóságig (connection.suspendReconnectUntil), a lap befagyasztásakor („freeze” esemény) pedig maga bontja a
// kapcsolatot. Így ha az alvó panelen megszakad a kapcsolat, csak ébredéskor kezd újrakapcsolódni (0,5–2 mp), addig a régi adat látszik.
// A falipaneleken ezért (csak ha a suspendWhenHidden már ki van kapcsolva):
//  - keepReconnectingWhenHidden(): az elrejtés után töröljük a felfüggesztést – a rejtett lap is azonnal újrakapcsolódik, ha megszakadt;
//  - blockFreezeSuspend(): a „freeze” eseményt a HA kezelője előtt megállítjuk (ablak, elfogó szakasz), így a kapcsolat alvás közben megmarad.
// Mindkettő a HA belső működésére épül: ha egy HA-frissítés megváltoztatja, a régi viselkedés jön vissza (ébredéskor újrakapcsolódás) – ezt a
// szobapanel a saját, ébredéskori REST-lekérdezésével úgyis áthidalja.
/** @param {MaybeHass} hass @returns {boolean} */
export function keepReconnectingWhenHidden(hass) {
  const c = hass?.connection;
  if (!c || hass?.suspendWhenHidden !== false || !c.suspendReconnectPromise || typeof c.suspendReconnectUntil !== "function") return false;
  c.suspendReconnectUntil(undefined);
  return true;
}
let freezeBlocked = false;
/** @param {() => MaybeHass} getHass @param {(blocked: boolean) => void} [onFreeze] */
export function blockFreezeSuspend(getHass, onFreeze) {
  if (freezeBlocked) return;
  freezeBlocked = true;
  window.addEventListener("freeze", (ev) => {
    const block = getHass()?.suspendWhenHidden === false;
    try { onFreeze?.(block); } catch (e) { warnOnce("freeze-cb", "a fagyasztás nyomkövetése hibát dobott:", e); } // a fagyasztás tiltása ettől még megy
    if (block) ev.stopImmediatePropagation();
  }, true);
}
// A HA „Megszakadt a kapcsolat” üzenete (1 mp bontás után jelenik meg, id: connection-lost): a falipanelen ébredés után ms ideig nem engedjük
// megjelenni (a panel a saját lekérdezésével addigra friss); ha a kapcsolat ms múlva sincs meg, az üzenetet utólag továbbengedjük.
/** @typedef {{ id?: string, duration?: number }} ToastDetail */
let toastMuteUntil = 0, toastHooked = false;
/** @type {{ target: EventTarget | null, detail: ToastDetail } | null} */
let toastHeld = null;
/** @param {number} ms @param {() => MaybeHass} getHass */
export function muteConnectionToast(ms, getHass) {
  toastMuteUntil = Date.now() + ms;
  if (!toastHooked) {
    toastHooked = true;
    window.addEventListener("hass-notification", (ev) => {
      const d = /** @type {ToastDetail | undefined} */ (/** @type {CustomEvent} */ (ev).detail);
      if (ev.__houseReplay || d?.id !== "connection-lost" || d.duration !== -1 || Date.now() > toastMuteUntil) return;
      ev.stopImmediatePropagation();
      toastHeld = { target: ev.target, detail: d };
    }, true);
  }
  if (ms > 60000) return; // hosszú némítás (alvás alatt): az utólagos továbbengedést az ébredéskori rövid némítás intézi
  setTimeout(() => {
    const held = toastHeld; toastHeld = null;
    const target = /** @type {(EventTarget & { isConnected?: boolean }) | null | undefined} */ (held?.target);
    if (!held || Date.now() < toastMuteUntil || getHass()?.connected !== false || !target?.isConnected) return;
    const ev = new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: held.detail });
    ev.__houseReplay = true; target.dispatchEvent(ev);
  }, ms + 50);
}
