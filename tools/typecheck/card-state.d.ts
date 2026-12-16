// card-state.d.ts – a kártya-alaposztály (common/core/card.js) első használatkor („||=”) létrejövő mezői.
// Külön fájl a shared-state.d.ts-től: a szigorú ellenőrzés (strict.json) is beveszi, és ez csak a card.js-re hivatkozik (a shared-state.d.ts
// az egész forrásfát behúzná). Csak típusleírás, a lefordított csomag ettől nem változik.
export {}; // modul: így a lenti „declare module” a forrásfájl kiegészítése (nem új modul)

declare module "../../src/common/core/card.js" {
  interface HouseCard { _hcTimers?: Set<number>; _hcFrames?: Set<number>; _hcRO?: Map<string, { ro: ResizeObserver; el: Element }>; }
}
