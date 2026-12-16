// A „még N” chip ablaka (chip-sheet.js) – a keret árnyék-DOM-jában, mint a PIN-kérő; a fejléc, a bezáró és az üveg a felugró ablakok közös része.
import { popupHeaderCss, closeButtonCss } from "../../common/popup-chrome.js";
export const CHIP_SHEET_CSS = `
      .chs { position: absolute; inset: 0; z-index: 9; display: grid; place-items: center; }
      /* a sötétítés a többi felugró ablakéval azonos (--d-scrim); elmosás nincs */
      .chs-s { position: absolute; inset: 0; background: var(--d-scrim); }
      .chs-b { position: relative; box-sizing: border-box; display: flex; flex-direction: column; width: min(400px, calc(100% - 24px)); max-height: calc(100% - 48px);
        padding: var(--pc-pad) var(--pc-pad) calc(var(--pc-pad) + 4px); border-radius: var(--d-r-panel); border: 1px solid var(--d-line); background: var(--d-pop-bg);
        box-shadow: var(--d-hl), var(--glass-sh); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); }
      /* mozgás közben elmosás nélküli sötét felület (a közös .mv minta) */
      .chs-b.mv { -webkit-backdrop-filter: none; backdrop-filter: none; background: var(--d-moving-bg); }
      .chs .hd { flex: none; padding-bottom: var(--pc-gap); }
      ${popupHeaderCss(".chs")}
      ${closeButtonCss(".chs .x")}
      /* a chipek egymás alatt, a teljes szélességben (a fejlécbeli 320 px-es határ itt nem kell) */
      .chs-l { min-height: 0; overflow: hidden auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 8px; }
      .chs-l .chip { flex: none; width: 100%; max-width: none; }`;
