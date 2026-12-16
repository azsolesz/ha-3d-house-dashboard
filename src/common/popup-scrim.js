// common/popup-scrim.js – A felugró ablakok mögötti sötétítés – egy érték minden ablaknak (a keret ablaka: dashboard/frame-dialog.js; a browser_mod-ablakok:
// common/ha/browser-mod.js withPopupStyle; a csengetéskor felugró ablak saját stílusa az automations.yaml-ban, ugyanezzel az értékkel).
// A házkép 3D-s szobaablaka és a kamerák ablakai más kategória, saját sötétítéssel.
// Elmosás nincs: a backdrop-filter minden képkockán újrafesti a mögötte lévő részt. A szín a felugró ablak üvegének (--d-pop-bg) sötétebbik
// alapszíne, így a háttér az ablakkal egy tónusba tompul; dizájnváltozóként: --d-scrim (common/design.js).
export const POPUP_SCRIM = "rgba(14,17,23,.62)";
