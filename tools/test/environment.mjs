// Közös tesztkörnyezet: időzóna, hamis böngészős globálisok, forrás-betöltő. FONTOS: ezt a fájlt minden teszt ELSŐ
// importja legyen (az időzóna a Date első használata előtt kell).
process.env.TZ = "Europe/Budapest";

import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";

// a teszthez képest: elkülönített másolatból futtatva a másolat forrását ellenőrzi, nem az eredetit
export const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");

// Hamis böngésző-elemek (csak annyi, amennyit a modulok importáláskor érintenek)
const store = new Map();
globalThis.localStorage ??= {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window ??= globalThis;
globalThis.window.dispatchEvent ??= () => true;
globalThis.window.matchMedia ??= () => ({ matches: false });
globalThis.matchMedia ??= globalThis.window.matchMedia;
globalThis.document ??= { body: {}, addEventListener() {}, removeEventListener() {}, createElement: () => ({ style: {}, append() {}, classList: { add() {}, remove() {} } }) };
globalThis.HTMLElement ??= class {};
globalThis.customElements ??= { define() {}, get() {} };

// Forrásmodul betöltése abszolút útból (dinamikus import, a hamis globálisok után)
export const load = (rel) => import(pathToFileURL(path.join(SRC, rel)).href);

// Rögzített óra: a Date.now() és a new Date() (argumentum nélkül) a megadott időt adja; visszaállítható. A tesztek így
// soha nem függnek a valódi időtől.
const ORIGINAL_DATE = globalThis.Date;
export function fixedClock(iso) {
  const ms = ORIGINAL_DATE.parse(iso);
  class FakeDate extends ORIGINAL_DATE {
    constructor(...a) { if (a.length) super(...a); else super(ms); }
    static now() { return ms; }
  }
  globalThis.Date = FakeDate;
  return () => { globalThis.Date = ORIGINAL_DATE; };
}

// Kis segéd: hamis hass a megadott entitásokkal
export const hass = (states = {}, extra = {}) => ({
  states: Object.fromEntries(Object.entries(states).map(([e, v]) => [e, typeof v === "object" ? v : { state: v, attributes: {} }])),
  ...extra,
});
