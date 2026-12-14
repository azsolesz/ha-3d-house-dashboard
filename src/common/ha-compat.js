// ha-compat.js – a Home Assistant frontend és a Nappali dashboard egyetlen érintkezési rétege
// Cél: ha egy HA- (vagy browser_mod-) frissítés a frontend belső működésén változtat, CSAK ezt a fájlt kelljen javítani.
// Ide tartozik minden, ami nem a kártyák saját kódja
//   - elem-regisztráció (defineElement: kétszeri betöltésnél sem áll le a bundle; a kártyaválasztó listája)
//   - HA-kártyák létrehozása (cardHelpers / createCard: window.loadCardHelpers, ll-rebuild, hibahatár)
//   - HA-események (moreInfo, navigate, fire) és a kártyaműveletek (handleAction: tap_action / hold_action formátum)
//   - szolgáltatáshívás hibakezeléssel; válaszvárós hívás (callServiceResponse)
//   - websocket- és REST-kérés, feliratkozás, a kapcsolat állapota (callWS, callApi, subscribeMessage, wsDown); a tools/layers.mjs
//     megállítja a kiadást, ha ezeket valaki közvetlenül a hass-on hívja
//   - browser_mod ablakok közös stílusa (withPopupStyle)
//   - entitás-attribútumok, amelyeket a HA elavultnak jelölt vagy jelölhet (sunInfo, vacuumBattery)
// Szabály: a kártyák NE hívják közvetlenül a window.loadCardHelpers-t, NE küldjenek maguk hass-more-info / location-changed /
// ll-custom eseményt, NE hívják a customElements.define-t, és NE olvassák közvetlenül a sun.sun attribútumait – erre valók az
// alábbi függvények. Új HA-függőség csak ide kerülhet.

import { E } from "./model/entities.js";

const TAG = "[nappali]";
const warned = new Set();
// egy hibaüzenet csak egyszer kerüljön a konzolra (a hass percenként 100+ alkalommal érkezik)
export const warnOnce = (key, ...msg) => { if (warned.has(key)) return; warned.add(key); console.warn(TAG, ...msg); };

// ---- elem-regisztráció ------------------------------------------------------------------------------------------------
// Kétszeri betöltésnél (két különböző verzió egy lapon, vagy a HACS-ban azonos nevű elem) a customElements.define kivételt dob,
// és a bundle többi része nem futna le – ezért itt csak az első regisztrál. card: { name, description, preview? } →
// kártyaválasztó.
export function defineElement(tag, cls, card) {
  const prev = customElements.get(tag);
  if (!prev) customElements.define(tag, cls);
  else if (prev !== cls && !warned.has("def")) { warned.add("def"); console.info(TAG, `<${tag}> már regisztrálva (a bundle második betöltése vagy névütközés) – a második példány elemei kimaradnak`); }
  if (card) {
    const list = (window.customCards = window.customCards || []);
    if (!list.some((c) => c.type === tag)) list.push({ type: tag, ...card });
  }
}

// ---- hass átadása hibahatárral ----------------------------------------------------------------------------------------
// Egy beágyazott kártya hass-settere kivételt dobhat (pl. egy frissítés után inkompatibilis HACS-kártya); a hívó ciklusa
// (haz-nappali: szintek, infó-oszlop, oldalak, fejléc) ettől nem állhat le, különben az egész dashboard megfagyna. A
// hass-frissítés hibái a hibajelzőhöz is eljutnak (common/error-report.js jelentkezik be – így nincs körkörös import).
let hassErrorHook = null;
export const setHassErrorHook = (f) => { hassErrorHook = f; };
export function setHass(el, hass) {
  if (!el || !hass) return;
  try { el.hass = hass; } catch (e) { warnOnce("hass:" + (el.localName || "?"), `<${el.localName}> hass-frissítése hibát dobott:`, e); hassErrorHook?.(el, e); }
}

// ---- HA-kártyák létrehozása ------------------------------------------------------------------------------------------
// window.loadCardHelpers: a HA egyetlen (félig) nyilvános útja a beépített és a HACS-kártyák példányosítására. Egyszer kérjük
// le és megjegyezzük; ha nincs (próbaoldal, vagy egy jövőbeli HA már másképp adja), null – a hívó tartalékra vált.
let helpersP = null;
export const hasCardHelpers = () => typeof window.loadCardHelpers === "function";
export function cardHelpers() {
  if (!hasCardHelpers()) return Promise.resolve(null);
  return (helpersP ||= Promise.resolve()
    .then(() => window.loadCardHelpers())
    .then((h) => (h && typeof h.createCardElement === "function" ? h : null))
    .catch((e) => { helpersP = null; warnOnce("helpers", "loadCardHelpers hiba:", e); return null; }));
}

// Kártya a HA kártyakészítőjével. A még nem regisztrált (később betöltődő HACS-) kártya helyén a HA hibakártyát ad, és amikor az
// elem megérkezik, „ll-rebuild” eseményt küld – ezt a HA saját tárolói (hui-card, stack) kezelik; a mi tárolóinknak is kell,
// különben a hibakártya ott marad. onReplace(új, régi): a hívó a saját listájában is kicseréli (és hass-t ad neki).
export function createCard(helpers, config, hass, onReplace) {
  const el = helpers.createCardElement(config);
  setHass(el, hass);
  el.addEventListener("ll-rebuild", (ev) => {
    ev.stopPropagation();
    const n = createCard(helpers, config, hass, onReplace);
    for (const c of el.classList) n.classList.add(c); // pl. „full” (teljes rácsszélesség)
    el.replaceWith(n);
    onReplace?.(n, el);
  }, { once: true });
  return el;
}

// ---- HA-események ----------------------------------------------------------------------------------------------------
export function fire(node, type, detail = {}) {
  const ev = new CustomEvent(type, { bubbles: true, composed: true, detail });
  node.dispatchEvent(ev);
  return ev;
}
export const moreInfo = (node, entityId) => { if (entityId) fire(node, "hass-more-info", { entityId }); };
// a picture-entity kártya nézetmódja a kamera képessége szerint: valódi élőkép (CameraEntityFeature.STREAM = 2) → "live"; anélkül (pl. a
// falitablet Fully-kamerája, camera.nappali_camera: csak MJPEG) "auto" – 10 mp-enként frissülő állókép. A "live" MJPEG ott ~2 kép/mp-vel
// kérdezné a tablet kameráját nézőnként, és a Fully összeomlásához vezethetne.
export const cameraView = (hass, entity) => (((hass?.states?.[entity]?.attributes?.supported_features ?? 2) & 2) ? "live" : "auto");
// a HA felülete alapból 5 perccel azután bontja a kapcsolatot, hogy a lap nem látszik (hass.suspendWhenHidden; a profiloldal „Automatikus
// kapcsolatbontás” kapcsolója, böngészőnként a localStorage-ban). A falipaneleken (30 mp után alvó kijelző) ettől ébredéskor ~1 mp-ig a
// régi állapot látszana, aztán minden egyszerre ugrana. A profiloldal is ezt az eseményt küldi (a <home-assistant> elem kezeli, és
// tárolja). Ha egy HA-frissítés átnevezi, a függvény hatástalan marad (ébredéskor újrakapcsolódás), más nem romlik el.
export function keepConnectionWhenHidden(node, hass) {
  if (!node?.isConnected || !hass || hass.suspendWhenHidden === false) return false;
  fire(node, "hass-suspend-when-hidden", { suspend: false });
  return true;
}
// a fenti kevés. A HA felülete (home-assistant.ts, 2026.11) a lap elrejtésekor MINDIG felfüggeszti az újrakapcsolódást a következő láthatóságig
// (connection.suspendReconnectUntil), a lap befagyasztásakor („freeze” esemény) pedig maga bontja a kapcsolatot. Így ha az alvó panelen
// megszakad a kapcsolat, csak ébredéskor kezd újrakapcsolódni (0,5–2 mp), addig a régi adat látszik. A falipaneleken ezért (csak ha a
// suspendWhenHidden már ki van kapcsolva):
// - keepReconnectingWhenHidden(): az elrejtés után töröljük a felfüggesztést – a rejtett lap is azonnal újrakapcsolódik, ha megszakadt;
// - blockFreezeSuspend(): a „freeze” eseményt a HA kezelője előtt megállítjuk (ablak, elfogó szakasz), így a kapcsolat alvás közben megmarad.
//   Mindkettő a HA belső működésére épül: ha egy HA-frissítés megváltoztatja, ébredéskor újrakapcsolódás lesz – ezt a szobapanel a saját,
//   ébredéskori REST-lekérdezésével úgyis áthidalja.
export function keepReconnectingWhenHidden(hass) {
  const c = hass?.connection;
  if (!c || hass.suspendWhenHidden !== false || !c.suspendReconnectPromise || typeof c.suspendReconnectUntil !== "function") return false;
  c.suspendReconnectUntil(undefined);
  return true;
}
let freezeBlocked = false;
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
let toastMuteUntil = 0, toastHeld = null, toastHooked = false;
export function muteConnectionToast(ms, getHass) {
  toastMuteUntil = Date.now() + ms;
  if (!toastHooked) {
    toastHooked = true;
    window.addEventListener("hass-notification", (/** @type {CustomEvent} */ ev) => {
      const d = ev.detail;
      if (ev.__houseReplay || d?.id !== "connection-lost" || d.duration !== -1 || Date.now() > toastMuteUntil) return;
      ev.stopImmediatePropagation();
      toastHeld = { target: ev.target, detail: d };
    }, true);
  }
  if (ms > 60000) return; // hosszú némítás (alvás alatt): az utólagos továbbengedést az ébredéskori rövid némítás intézi
  setTimeout(() => {
    const held = toastHeld; toastHeld = null;
    if (!held || Date.now() < toastMuteUntil || getHass()?.connected !== false || !held.target?.isConnected) return;
    const ev = new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: held.detail });
    ev.__houseReplay = true; held.target.dispatchEvent(ev);
  }, ms + 50);
}
// a HA útválasztója a history + „location-changed” eseményt figyeli (ez a frontend nyilvános navigate() megoldása is)
export function navigate(path, replace = false) {
  if (!path) return;
  history[replace ? "replaceState" : "pushState"](null, "", path);
  fire(window, "location-changed", { replace });
}

// ---- szolgáltatáshívás hibakezeléssel -----------------------------------------------------------------
// A hass.callService ígéretet ad. Ha a HA (vagy az integráció) hibát ad vissza, az elutasítás kezeletlen maradna („Uncaught (in promise)” a konzolon),
// és a dashboard nem jelezne semmit. Ezen át a hiba egyszer figyelmeztetésként kerül a konzolra, és az onError(hiba) jelez (a ház és a keret: rövid
// szöveg a meglévő buborékban, lásd serviceFailText) – mindig a hívás után, aszinkron (a hívó saját üzenete, pl. „3 lámpa lekapcsolva”, nem íródik
// felül). Visszatérés: ígéret, amely soha nem utasít el – true, ha sikerült, false, ha nem. Ha a callService nem ígéretet ad (pl. a próbaoldal
// szimulátora), az siker; ha kivételt dob, az hiba. Csendes hívás a hibajelzőnek: script.turn_on (nem várja meg a szkriptet), a HA hibabuboréka nélkül
// (notifyOnError = false), a hiba elnyelve (a jelentés hibája se jelentsen újra)
export function callScriptQuiet(hass, script, variables) {
  try { Promise.resolve(hass?.callService?.("script", "turn_on", { entity_id: `script.${script}`, variables }, undefined, false)).catch(() => {}); } catch (e) { /* nincs HA */ }
}

export function callService(hass, domain, service, data, target, onError) {
  const fail = (e) => {
    warnOnce(`svc:${domain}.${service}`, `${domain}.${service} hiba:`, e?.message || e);
    try { onError?.(e); } catch (x) { warnOnce(`svc-cb:${domain}.${service}`, "a hiba visszajelzése (onError) maga is hibát dobott:", x); }
    return false;
  };
  if (!hass?.callService) return Promise.resolve(false);
  return new Promise((res) => res(hass.callService(domain, service, data, target))).then(() => true, fail);
}
// Szolgáltatáshívás, amely a HA válaszát adja vissza (returnResponse – pl. egy szkript stop/response_variable eredménye). A HA hibabuboréka
// nélkül (notifyOnError = false); hibánál egyszer figyelmeztet a konzolon, és null-t ad (soha nem utasít el), a hívó a null-t hibaként kezeli.
export function callServiceResponse(hass, domain, service, data) {
  if (!hass?.callService) return Promise.resolve(null);
  return new Promise((res) => res(hass.callService(domain, service, data, undefined, false, true)))
    .then((r) => r?.response ?? null, (e) => { warnOnce(`svc:${domain}.${service}`, `${domain}.${service} hiba:`, e?.message || e); return null; });
}
// websocket-kérés a HA felé egy helyen: hibánál egyszer figyelmeztet a konzolon, és továbbdobja a hibát (a hívó dönt)
export function callWS(hass, msg) {
  return Promise.resolve().then(() => hass.callWS(msg)).catch((e) => { warnOnce(`ws:${msg?.type}`, `${msg?.type} hiba:`, e?.message || e); throw e; });
}
// REST-kérés a HA hitelesítésével, a websocket állapotától függetlenül (a szobapanel ébredés utáni tartalék útja). A hibát továbbdobja.
export const hasRestApi = (hass) => typeof hass?.callApi === "function";
export function callApi(hass, method, path, data) {
  return Promise.resolve().then(() => hass.callApi(method, path, data));
}
// Feliratkozás egy websocket-üzenetfolyamra (előrejelzés, teendőlista). Az ígéret a leiratkozó függvényt adja, mint a HA-é; kapcsolat nélkül
// elutasít, a hívó a saját hibaágán kezeli.
export const hasSubscribe = (hass) => typeof hass?.connection?.subscribeMessage === "function";
export function subscribeMessage(hass, onMessage, msg) {
  if (!hasSubscribe(hass)) return Promise.reject(new Error("nincs HA-kapcsolat"));
  return hass.connection.subscribeMessage(onMessage, msg);
}
// Biztosan nem él-e a websocket (a HA két helyen jelzi; ismeretlen állapotnál false – ilyenkor a rendes út megy)
export const wsDown = (hass) => hass?.connected === false || hass?.connection?.connected === false;
// a sikertelen hívás rövid szövege a buborékba: „<név>: a parancs nem sikerült” – név: a megadott (what), különben az egyetlen entitás neve
export function serviceFailText(hass, data, what) {
  const ids = [].concat(data?.entity_id || []);
  const name = what || (ids.length === 1 ? hass?.states?.[ids[0]]?.attributes?.friendly_name || ids[0] : "");
  return name ? `${name}: a parancs nem sikerült` : "A parancs nem sikerült";
}

// ---- kártyaműveletek (a HA tap_action formátuma) ----------------------------------------------------------------------
// Támogatott: none, more-info, toggle, navigate, url, perform-action (és a régi call-service / service / service_data), fire-dom-event
// (browser_mod). Ismeretlen művelet (pl. assist): more-info, ha van entitás. Visszatérés: történt-e valami. onError(szöveg) – a sikertelen
// szolgáltatáshívás visszajelzése (pl. a keret buborékja); a hívás a közös callService-en át megy
export function handleAction(node, hass, a, entity, onError) {
  if (!a || !a.action || a.action === "none") return false;
  if (a.confirmation && !window.confirm(a.confirmation.text || "Biztosan?")) return false;
  const ent = a.entity || entity;
  const failed = onError && ((data, what) => () => onError(serviceFailText(hass, data, what)));
  switch (a.action) {
    case "fire-dom-event": fire(node, "ll-custom", a); return true;
    case "navigate": navigate(a.navigation_path, !!a.navigation_replace); return true;
    case "url": if (a.url_path) window.open(a.url_path, "_blank", "noopener"); return true;
    case "toggle": if (ent) callService(hass, "homeassistant", "toggle", { entity_id: ent }, undefined, failed?.({ entity_id: ent })); return !!ent;
    case "more-info": moreInfo(node, ent); return !!ent;
    case "perform-action":
    case "call-service": {
      const [d, s] = String(a.perform_action || a.service || "").split(".");
      if (!d || !s || !hass) return false;
      // a target a 4. paraméter (a régi kód a data-ba olvasztotta – az is működik, de a HA ezt a formát tekinti mérvadónak)
      const data = { ...(a.data || a.service_data || {}) };
      callService(hass, d, s, data, a.target, failed?.(a.target?.entity_id ? a.target : data));
      return true;
    }
    default: moreInfo(node, ent); return !!ent;
  }
}

// ---- browser_mod ablakok közös stílusa --------------------------------------------------------------------------------
// A dashboard minden ablaka ugyanazt a stílust használja, amely a HA / browser_mod belső elemeire hivatkozik (ha-dialog,
// slot="headerTitle" …). Ez a haz-nappali beállításában egyszer van megadva (popup_style, popup_style_wide), és minden olyan
// fire-dom-event megkapja, amelynek nincs saját style-ja. Új HA / browser_mod után csak azt az egyet kell javítani.
const POPUP_SVC = /^(browser_mod\.)?popup$/;
export function withPopupStyle(detail, base, wide) {
  const bm = detail?.browser_mod;
  if (!base || !bm || !POPUP_SVC.test(bm.service || "") || (bm.data && "style" in bm.data)) return null;
  const data = { ...(bm.data || {}) };
  data.style = base + (data.size === "wide" && wide ? "\n" + wide : "");
  return { ...detail, browser_mod: { ...bm, data } };
}

// ---- entitás-attribútumok, tartalékkal ---------------------------------------------------------------------------------
const num = (v) => (v === "" || v == null || !isFinite(+v) ? undefined : +v);
const date = (v) => (v && !isNaN(Date.parse(v)) ? v : undefined);
// sun.sun: az elevation / next_* attribútumok mellé a HA külön szenzorokat is ad (sensor.sun_*); ha egy frissítés az attribútumokat
// elhagyja, a szenzorokból olvasunk. up: a nap a látóhatár fölött.
export function sunInfo(hass, entity = E.sun) {
  const st = hass?.states || {}, s = st[entity], a = s?.attributes || {};
  const fb = entity === E.sun ? (k) => st["sensor.sun_" + k]?.state : () => undefined; // a szenzor-tartalék csak a sun.sun-hoz
  const elevation = typeof a.elevation === "number" ? a.elevation : num(fb("solar_elevation"));
  return {
    state: s?.state,
    up: s ? s.state === "above_horizon" : elevation != null ? elevation > 0 : undefined,
    elevation,
    nextRising: date(a.next_rising) ?? date(fb("next_rising")),
    nextSetting: date(a.next_setting) ?? date(fb("next_setting")),
  };
}
// porszívó akku: a HA a vacuum battery_level attribútumát elavultnak jelölte – elsőként a külön akku-szenzor, utána az attribútum.
// Visszatérés: szám vagy NaN (a hiányt NaN jelzi).
export function vacuumBattery(hass, vacEntity, sensorEntity) {
  const v = num(hass?.states[sensorEntity]?.state) ?? num(hass?.states[vacEntity]?.attributes?.battery_level);
  return v ?? NaN;
}

// ---- állapot- és attribútumértékek a beállított nyelven -------------------------------------------------
// hass.formatEntityState / formatEntityAttributeValue: a HA saját fordításai (pl. a választók opciói, a klíma legyezés-módjai).
// Ha egy jövőbeli HA már nem adja, a nyers érték marad.
export function fmtState(hass, stateObj, state) {
  try { return hass?.formatEntityState?.(stateObj, state) ?? state ?? stateObj?.state; } catch (e) { return state ?? stateObj?.state; }
}
export function fmtAttr(hass, stateObj, attr, value) {
  try { return hass?.formatEntityAttributeValue?.(stateObj, attr, value) ?? value; } catch (e) { return value; }
}
