// Ablakréteg, nagy értesítés, kártyastílus, kamerajelölő, külső nézet.
import { closeButtonCss } from "../../common/popup-chrome.js";
export const SHELL_LAYERS_CSS = `
        /* a felugró ablakok rétege: a teljes képterület (a kép körüli üres rész is), hogy keskeny kártyán is kiférjenek */
        /* a felugró ablakok a rendszersávokon kívül maradnak (Dynamic Island, home-sáv; a --safe-area-* a teljes képernyős nappali keretből öröklődik) */
        .popl { position: absolute; inset: var(--safe-area-top, 0px) 0 var(--safe-area-bottom, 0px) 0; z-index: var(--popup-z, 3); pointer-events: none; } /* --popup-z: a keret emeli (kamera-ablak) */
        .popl > .pop { pointer-events: auto; }
        /* nagy értesítés; több egyidejű észlelés egymás helyén, váltakozva (csak a .cur látszik) */
        .camt { position: absolute; right: 0; bottom: 0px; display: grid; align-items: end;
          width: min(664px, 75%); /* mint a kamera fölötti változat (640 px kép + 24 px keret) */ z-index: var(--camera-toast-z, 4); pointer-events: none; }
        .camt > .ctst { grid-area: 1 / 1; }
        .ctst:not(.cur):not(.out) { opacity: 0; transform: translateX(24px) scale(.97); pointer-events: none; }
        /* a dashboard kártyáinak stílusa: áttetsző sötét üveg, vékony világos keret, 20 px-es sarok, árnyék nélkül */
        .ctst { pointer-events: auto; cursor: pointer; border-radius: var(--r-panel); overflow: hidden; box-sizing: border-box;
          display: flex; flex-direction: column; color: var(--primary-text-color);
          background: var(--pop-bg); border: 1px solid var(--line); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur);
          animation: ctin .55s cubic-bezier(.2,.9,.3,1.25); transition: transform .45s, opacity .45s;  padding: 14px; gap: 12px; box-shadow: var(--d-hl), 0 18px 50px rgba(0,0,0,.45); }
        .ctst.out { transform: translateX(calc(100% + 20px)); opacity: 0; }
        /* koppintásra a kamera ablaka nyílik (stage.js); ahol a kamera nincs a szinten (az értesítés a sarokban), nincs mit
           megnyitni: ott a kurzor sem mutató */
        .camt:not(.anch) .ctst { cursor: default; }
        @keyframes ctin { from { transform: translateX(calc(100% + 20px)); opacity: 0; } to { transform: none; opacity: 1; } }
        /* csökkentett mozgásnál az értesítés helyben jelenik meg és halványul el */
        @media (prefers-reduced-motion: reduce) { .ctst { animation: none; transition: opacity .3s; } .ctst.out { transform: none; } }
        .cth { display: flex; align-items: center;  gap: 12px; }
        .cti { flex: none; border-radius: 50%; display: grid; place-items: center;
          transition: background .3s, color .3s; }
        /* az ikon nem dereng (se kék fény, se lüktető gyűrű) – csak egy álló piros pötty a jobb felső sarkában */
        .cti { position: relative; box-sizing: border-box; }
        .cti::after { content: ""; position: absolute; top: 1px; right: 1px; width: 10px; height: 10px; border-radius: 50%;
          background: #e53935; box-shadow: 0 0 0 2px rgba(14,18,25,.85); pointer-events: none; }
        .ctst:has(.camph) .cti::after { display: none; } /* élőkép nélkül (helykitöltő) nincs pötty */
        .ctt { display: flex; flex-direction: column; min-width: 0; flex: 1;  gap: 4px; line-height: 1.1; }
        .ctst.alarm .ctwh { color: #f59a8f; font-weight: 600; } /* veszélyt jelző hang (füstjelző, tűzjelző, üvegtörés) */
        .ctt b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cth .ctn { flex: none; font-size: var(--fs-xs);
           border: 0; padding: 3px 9px; border-radius: var(--d-r-pill); background: rgb(var(--d-accent)); color: #1a1d22; font-weight: 700; font-variant-numeric: tabular-nums; }
        .cth .ctn:empty { display: none; }
        /* a kameraértesítés bezárója: a felugró ablakok közös gombja (common/popup-chrome.js), 44 px */
        ${closeButtonCss(".ctx", { size: "44px" })}
        .ctimg { aspect-ratio: 16 / 9; background: #000; overflow: hidden; }
        .ctimg > * { --ha-card-border-radius: 0; height: 100%; }
        /* azonnali pillanatkép, amíg az élőkép elindul (a kamera csak ~4 mp-enként küld kulcsképkockát) */
        .ctimg { position: relative;  border: 0; border-radius: var(--d-r-block); }
        .ctimg > img.camprev { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; object-fit: cover; pointer-events: none; transition: opacity .3s; }
        .ctimg > img.camprev.gone { opacity: 0; }
        .ctimg .camph { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
          color: #9aa3ad; --mdc-icon-size: 26px;  background: var(--d-surface); }
        .ctimg .camph span { font-size: var(--fs-xs); font-weight: 600; color: #eee; }
        .ctimg .camph small { font-size: var(--fs-xs); opacity: .6; }
        .mk {
          position: absolute; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; /* +2 px (az ikon is) */
          display: grid; place-items: center; cursor: pointer; --mdc-icon-size: 20px;
          background: rgba(16,20,28,.72); border: 1px solid var(--line); box-shadow: var(--glass-hl), var(--glass-sh-s);
          color: #ddd; /* elmosás nélkül (kb. 15 jelölő, mindegyik külön elmosás volt a grafikus processzornak), helyette sűrűbb üveg */
          transition: transform .15s, background .3s, box-shadow .3s, border-color .3s, opacity .2s;
          -webkit-tap-highlight-color: transparent;
        }
        /* külső nézet: az ikonok akkorák, mint a kamerapöttyök (a gyűrű arányosan kisebb) */
        .ov.sm .mk { width: var(--cp-size); height: var(--cp-size); margin: calc(var(--cp-size) / -2) 0 0 calc(var(--cp-size) / -2);
          box-sizing: border-box; --mdc-icon-size: var(--cp-font); }
        /* a nyitott felugró ablak alatt (lásd _hideUnderPopup) */
        .mk.under, .cdot.under { opacity: 0; pointer-events: none; }
        /* a szintnézet kültéri jelölője, ha a ház mögé kerül, és a fal takarja (lásd _updateOcclusion) */
        .mk.occ { opacity: 0; pointer-events: none; }
        /* telefonon (a Nappali dashboard „compact”-ot ad) a jelölők és a kamerapöttyök kb. 15 %-kal kisebbek – a kis házon nem lógnak egymásra */
        :host([compact]) .mk, :host([compact]) .cdot { scale: .84; }
        .mk:active { transform: scale(.9); }`;
