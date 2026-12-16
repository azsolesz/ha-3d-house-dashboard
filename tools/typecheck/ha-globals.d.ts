// ha-globals.d.ts – a HA és a browser_mod által a böngészőablakra tett mezők. Külön fájl a globals.d.ts-től
// a szigorú ellenőrzés (strict.json) is beveszi, ezért itt nincs „any”, és csak a common/ha/ fájljai használják (a tools/layers.mjs őrzi).
interface Window {
  // a HA kártyaválasztójának listája (common/ha/elements.js: defineElement; a betöltő maga írja)
  customCards?: { type: string; name: string; description?: string; preview?: boolean; documentationURL?: string }[];
  loadCardHelpers?: () => Promise<unknown>; // a HA kártyagyártója – a válaszát a common/ha/elements.js ellenőrzi
  browser_mod?: EventTarget & { openPopups?: unknown[] }; // a browser_mod kiegészítő – csak a common/ha/browser-mod.js nyúl hozzá
}
interface Event {
  __houseReplay?: boolean; // common/ha/connection.js: a visszatartott „kapcsolat megszakadt” buborék újraküldése
}
