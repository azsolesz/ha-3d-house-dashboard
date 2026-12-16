// =====================================================================================================================
// common/ha/elements.js – elem-regisztráció, hass-átadás hibahatárral, HA-kártyák létrehozása
// =====================================================================================================================
import { warnOnce, infoOnce } from "./log.js";

/** @typedef {import("./types.js").HassApi} HassApi */
/** @typedef {{ name: string, description?: string, preview?: boolean, documentationURL?: string }} CardPickerEntry */

// ---- elem-regisztráció ------------------------------------------------------------------------------------------------
// Kétszeri betöltésnél (két különböző verzió egy lapon, vagy a HACS-ban azonos nevű elem) a customElements.define kivételt dob,
// és a bundle többi része nem futna le – ezért itt csak az első regisztrál. card: { name, description, preview? } →
// kártyaválasztó.
/** @param {string} tag @param {CustomElementConstructor} cls @param {CardPickerEntry} [card] */
export function defineElement(tag, cls, card) {
  const prev = customElements.get(tag);
  if (!prev) customElements.define(tag, cls);
  else if (prev !== cls) infoOnce("def", `<${tag}> már regisztrálva (a bundle második betöltése vagy névütközés) – a második példány elemei kimaradnak`);
  if (card) {
    const list = (window.customCards = window.customCards || []);
    if (!list.some((c) => c.type === tag)) list.push({ type: tag, ...card });
  }
}

// ---- a saját ablakok helye -------------------------------------------------------------------------------------------
// A HA újabb kártyái (2026.12-től pl. a térkép) a nyelvi és állapotadataikat nem a hass-ból veszik, hanem a <home-assistant> elemtől kérik
// (buborékoló context-request esemény). A <home-assistant>-on kívül, a document.body-ban ülő ablakban erre nincs válasz, és a kártya üres
// marad (a személyablak térképe 0 px magas volt). Ezért a HA-kártyát tartó saját ablak a <home-assistant> árnyékgyökerébe kerül – oda, ahová
// a HA a saját párbeszédablakait is teszi. Ha nincs ilyen (próbaoldal, más HA-szerkezet): document.body.
/** @returns {Node} */
export const overlayRoot = () => document.querySelector("home-assistant")?.shadowRoot || document.body;

// ---- hass átadása hibahatárral ----------------------------------------------------------------------------------------
// Egy beágyazott kártya hass-settere kivételt dobhat (pl. egy frissítés után inkompatibilis HACS-kártya); a hívó ciklusa
// (haz-nappali: szintek, infó-oszlop, oldalak, fejléc) ettől nem állhat le, különben az egész dashboard megfagy.
// A hass-frissítés hibái a hibajelzőhöz is mennek (common/error-report.js jelentkezik be – így nincs körkörös import).
/** @typedef {(el: Element, err: unknown) => void} HassErrorHook */
/** @type {HassErrorHook | null} */
let hassErrorHook = null;
/** @param {HassErrorHook | null} f */
export const setHassErrorHook = (f) => { hassErrorHook = f; };
/** @param {Element | null | undefined} el @param {HassApi | null | undefined} hass */
export function setHass(el, hass) {
  if (!el || !hass) return;
  try { /** @type {{ hass?: HassApi }} */ (/** @type {unknown} */ (el)).hass = hass; } catch (e) { warnOnce("hass:" + (el.localName || "?"), `<${el.localName}> hass-frissítése hibát dobott:`, e); hassErrorHook?.(el, e); }
}

// ---- HA-kártyák létrehozása ------------------------------------------------------------------------------------------
// window.loadCardHelpers: a HA egyetlen (félig) nyilvános útja a beépített és a HACS-kártyák példányosítására. Egyszer kérjük
// le és megjegyezzük; ha nincs (próbaoldal, vagy egy jövőbeli HA már másképp adja), null – a hívó tartalékra vált.
/** @typedef {HTMLElement & { hass?: HassApi | null }} CardElement */
/** @typedef {{ createCardElement: (config: object) => CardElement }} CardHelpers */
/** @type {Promise<CardHelpers | null> | null} */
let helpersP = null;
/** @returns {boolean} */
export const hasCardHelpers = () => typeof window.loadCardHelpers === "function";
/** @param {unknown} h @returns {h is CardHelpers} */
const isCardHelpers = (h) => typeof (/** @type {{ createCardElement?: unknown } | null | undefined} */ (h))?.createCardElement === "function";
/** @returns {Promise<CardHelpers | null>} */
export function cardHelpers() {
  const load = window.loadCardHelpers;
  if (typeof load !== "function") return Promise.resolve(null);
  return (helpersP ||= Promise.resolve()
    .then(() => load.call(window))
    .then((h) => {
      if (isCardHelpers(h)) return h;
      helpersP = null;
      return null;
    })
    .catch((e) => { helpersP = null; warnOnce("helpers", "loadCardHelpers hiba:", e); return null; }));
}

// Kártya a HA kártyakészítőjével. A még nem regisztrált (később betöltődő HACS-) kártya helyén a HA hibakártyát ad, és amikor az
// elem megérkezik, „ll-rebuild” eseményt küld – ezt a HA saját tárolói (hui-card, stack) kezelik; a mi tárolóinknak is kell,
// különben a hibakártya ott marad. onReplace(új, régi): a hívó a saját listájában is kicseréli (és hass-t ad neki).
/**
 * @param {CardHelpers} helpers @param {object} config @param {HassApi | null} [hass]
 * @param {(next: CardElement, old: CardElement) => void} [onReplace]
 * @returns {CardElement}
 */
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
