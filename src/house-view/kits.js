// A házkép (house-3d-view) közös csomagjai az önálló részeknek – csak típusleírás (JSDoc), futáskor nincs benne semmi.
// A csomagokat a house-view.js rakja össze (_baseKit, _popupKit); az önálló részek (camera-log.js, trash.js, tv.js …) ezen át érik el a
// házat, a belső mezőit nem. A típusellenőrzés (tools/typecheck) ezekkel nézi a részeket.

/**
 * A közös alap.
 * @typedef {object} BaseKit
 * @property {() => any} hass  a HA-állapot (a házkép mostani hass-a; rajzolás közben a figyelt olvasású változat)
 * @property {() => any} config  a házkép beállítása
 * @property {() => string} floor  a nézet szintje (foldszint, emelet, kulso)
 * @property {() => void} update újrarajzolás kérése
 * @property {(fn: () => void, ms: number) => any} later  késleltetett hívás (a nézet leválása törli)
 * @property {(domain: string, service: string, data: object, what?: string) => Promise<boolean>} callService  hibakezelő hívás (hibánál buborék)
 */

/**
 * A felugró ablakok közös kezelője (popups.js, camera-popup.js).
 * @typedef {object} PopupKit
 * @property {() => HTMLElement} layer  az ablakok rétege
 * @property {() => string|null} openId  a nyitott ablak azonosítója
 * @property {(id: string|null) => void} open  ablak nyitása / zárása (és újrarajzolás)
 * @property {(id: string|null) => void} setOpen  a nyitott ablak jelölése újrarajzolás nélkül
 * @property {(p: any) => void} close  az ablak elem bezárása (mozdulattal)
 * @property {(p: any, anchor: any) => void} place  elhelyezés a horgonyhoz
 * @property {(p: any) => void} armIdleClose  érintés nélkül bezárul (popup_timeout)
 * @property {(p: any) => any} park  a szobaablakból nyitott alablak: a szobaablak parkol (lapozás)
 * @property {(p: any, par: any) => any} inherit  a parkoló ablak horgonya
 * @property {(p: any) => void} enter  belépő lapozás
 * @property {() => void} back  vissza a parkoló ablakhoz
 * @property {(id: string, from: string) => void} push  alablak nyitása a szobaablakból lapozva (a from elem ikonja repül a fejlécbe)
 * @property {(id: string) => any} kept  a szoba rejtve megtartott ablaka (vagy null)
 * @property {(p: any) => any} wake  a megtartott ablak újra látszik (kinő az ikonból)
 * @property {(p: any, key: string, dir: number) => any} morphOut  átalakulás egy másik ablakba (kimenő)
 * @property {(p: any, morph: any) => void} morphIn  átalakulás (bejövő)
 * @property {(o: object) => string} headerHtml  az ablak fejléce
 * @property {() => number} freeWidth  a szabad szélesség (PC-n az infó-oszlop előtt)
 * @property {(el: Element) => void} segLens  a csúszó lencsés választók igazítása
 * @property {(root: Element, sel: string) => void} newlyOn  az újonnan bekapcsolt elem felpattan
 * @property {string} SEG_LENS  a csúszó lencse jelölése
 * @property {string} BACK_BTN  a „vissza a szobához” gomb
 */

export {};
