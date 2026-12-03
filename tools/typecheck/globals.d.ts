// A böngészőablakra és az eseményekre tett saját / idegen mezők (Fully Kiosk, HA, a saját csomagjaink közös állapota) – a típusellenőrzésnek.
interface Window {
  fully?: any; // Fully Kiosk (a falitablet böngészője)
  customCards?: any[]; // a HA kártyaválasztójának listája
  loadCardHelpers?: () => Promise<any>; // a HA kártyagyártója
  houseAnimation?: any; // common/animations.js – szándékos: a konzolból állítható (speed / off), mérőeszköz is olvassa
  houseNoErrorReport?: boolean; // a tesztoldal: nincs hibajelzés a HA-ba
  browser_mod?: any; // a browser_mod kiegészítő (ablakok, eszközazonosító)
  webkitAudioContext?: any; // régebbi Safari / WebView hangja
  __houseAudio?: any; // a kamerák és a szobapanel közös hangkörnyezete (egy oldalon egy)
  houseRoomPanelTrace?: any; // room-panel/trace.js – a konzolból kapcsolható nyomkövetés
  hazRender?: any; // a 3D-csomag betöltője (régi, magyar nevű közös objektum)
}
interface Event {
  __houseReplay?: boolean; // ha-compat: a visszatartott „kapcsolat megszakadt” buborék újraküldése
}

// Lazább DOM-típusok
// A querySelector általános Element-et, az esemény célpontja EventTarget-et ad; a kódunk ezeken HTML-elem mezőket használ (style, dataset …), és
// ezt egy helyen engedjük meg, hogy ne kelljen ~300 helyre típusjelölést írni. Általános „_*” mezőt szándékosan NEM engedünk: azt a saját
// elemosztályok (HouseView, a kártyák) is örökölnék, és elnyelné a mezőnév-elírásokat; az elemre tett saját mező helyben jelölendő.
interface Element {
  style: CSSStyleDeclaration; dataset: DOMStringMap; hidden: boolean; disabled: boolean; title: string; value: any; checked: boolean;
  offsetTop: number; offsetLeft: number; offsetWidth: number; offsetHeight: number; offsetParent: Element | null; innerText: string;
  min: any; max: any; focus(options?: FocusOptions): void; blur(): void; click(): void;
  // az elemekre tett saját mezők – név szerint felsorolva (nem általános „_*”, lásd fent): animáció, időzítő, felirat, húzás, gyorsítótár
  _a?: any; _an?: any; _col?: any; _drag?: any; _edit?: any; _h?: any; _hi?: any; _hold?: any;
  _lbl?: any; _liveTimer?: any; _lockTimer?: any; _mk?: any; _mqHtml?: any; _mqKey?: any; _out?: any; _outdoor?: any; _pend?: any; _pendT?: any;
  _q?: any; _swallowClick?: any; _t?: any; _title?: any; _u?: any;
}
interface EventTarget {
  closest(selectors: string): Element | null; dataset: DOMStringMap; value: any; checked: boolean; tagName: string; classList: DOMTokenList;
  min: any; max: any; type: any; style: any; disabled: any; parentNode: any; parentElement: any; matches(selectors: string): boolean; click(): void;
}
interface Event {
  key?: any; clientX?: any; clientY?: any; detail?: any; pointerId?: any; pointerType?: any; button?: any; touches?: any; deltaY?: any; animationName?: any; isPrimary?: any;
}

// A JS-ben szokásos laza számolás, amit a TypeScript tiltana (a futás ugyanaz): dátumok kivonása (d1 - d2), isNaN(dátum), szám vagy logikai
// érték stílusváltozónak / attribútumnak (a böngésző szöveggé alakítja). A new Date(…) ezért „any”-t ad – a dátumkezelést nem ellenőrizzük.
interface DateConstructor { new (value?: any, ...rest: any[]): any; }
declare function isNaN(number: any): boolean;
interface CSSStyleDeclaration { setProperty(property: string, value: any, priority?: string): void; }
interface Element { setAttribute(qualifiedName: string, value: any): void; }
interface ShadowRoot { _houseClick?: any; } // covers-card: a kattintásfigyelő egyszer kerül a gyökérre
// a saját elemek: a createElement(<név>) így a saját osztályt adja (setConfig, hass … ellenőrizhető)
interface HTMLElementTagNameMap {
  "house-camera": import("../../src/camera/camera.js").HouseCamera;
  "house-3d-view": import("../../src/house-view/house-view.js").HouseView;
  "house-person-card": import("../../src/cards/person-card.js").HousePersonCard;
  "house-dashboard-impl": import("../../src/dashboard/house-dashboard.js").HouseDashboard;
}
