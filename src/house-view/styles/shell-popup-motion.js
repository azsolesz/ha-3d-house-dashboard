// Felugró ablakok nyitása, lapozása, váltása és keretív.
import { popupHeaderCss, closeButtonCss } from "../../common/popup-chrome.js";
export const SHELL_POPUP_MOTION_CSS = `
        /* ha a megszokott helyén másik jelölőre / címkére lógna, máshova kerül (lásd _placeMarkerLabels): st = a jelölő bal széléhez
           igazítva, up = a jelölő fölé, sdr / sdl = a jelölő mellé jobbra / balra */
        .mk .tmp.st { left: 0; }
        .mk .tmp.up { top: auto; bottom: 100%; margin: 0 0 8px; }
        .mk .tmp.sdr, .mk .tmp.sdl { top: 50%; margin: 0; translate: 0 -50%; }
        .mk .tmp.sdr { left: calc(100% + 6px); }
        .mk .tmp.sdl { right: calc(100% + 6px); }
        .pop {
          position: absolute; z-index: 3; width: min(320px, calc(100% - 12px)); box-sizing: border-box;
          max-height: calc(100% - 12px); overflow: auto; display: flex; flex-direction: column; gap: 8px;
          /* a dashboard kártyáinak stílusa (mint a kameraértesítés) */
          background: var(--pop-bg); border: 1px solid var(--line); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur);
          border-radius: var(--r-panel); padding: 12px; color: var(--primary-text-color);
          animation: pop .34s cubic-bezier(.2,.9,.3,1.12) both;
          scrollbar-width: thin;
         border-color: var(--d-line); box-shadow: var(--d-hl), 0 18px 50px rgba(0,0,0,.45); }
        /* nyitás: a szoba ikonjából nő ki (transform-origin az ikonra mutat); a szekciók nem úsznak be külön (az adat azonnal látszik) */
        @keyframes pop { from { opacity: 0; transform: scale(.4); } 60% { opacity: 1; } to { opacity: 1; transform: none; } }
        .pop.out { pointer-events: none; }
        /* lapozó ablak (popups.js push …): az alablak (.nv) nem a jelölőből nő ki, a blokkjai a lapozás mozgásával érkeznek; a szobaablak közben
           rejtve parkol (.park); a repülő ikon (.navhero) a felugró réteg saját eleme; a ‹ (.bk) a bezáró X párja a fejléc elején */
        .pop.nv, .pop.nv .rs, .pop.nv .sec { animation: none; }
        .pop.park { visibility: hidden; }
        .popl > .navhero { position: absolute; z-index: 5; border-radius: 50%; display: grid; place-items: center; pointer-events: none; will-change: transform; }
        ${closeButtonCss(".pop .bk", { rotate: false })}
        .pop .bk { position: relative; margin: 0 -2px 0 0; --mdc-icon-size: 22px; }
        /* ablakváltás (élőkép ↔ napló): lapozás; az új ablak nem nő ki, a szekciók a becsúszás közben úsznak be.
           közben elmosás nélkül, sötétebb üveggel (.mfx), a végén az üveg visszahalványul a szokásosra */
        .pop.mf { animation: none; transition: background-color .3s; }
        /* a szekciók beúszása csak ennél a váltásnál (ablaknyitáskor már nincs – az adat azonnal látszik) */
        .pop.mf .sec, .pop.mf .rs { animation: secin .38s cubic-bezier(.2,.8,.3,1) both; animation-delay: calc(150ms + var(--i, 0) * 45ms); }
        @keyframes secin { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        .pop.mfx { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; background-color: rgba(18,22,28,.86) !important;
          will-change: transform, opacity; }
        @media (prefers-reduced-motion: reduce) { .pop, .pop .sec, .pop .rs { animation: none; } }
        /* fejléc és bezáró: a felugró ablakok közös kerete (common/popup-chrome.js) */
        ${popupHeaderCss(".pop")}
        .pop .ri.lit {  background: rgba(var(--d-light), .16); color: rgb(var(--d-light)); }
        .pop .ht small.err { color: #f59a8f; font-weight: 600; }
        ${closeButtonCss(".pop .x")}
        .pop .sec {
          --a: #9aa3ad; position: relative; padding: 9px 10px; border-radius: var(--r-tile);
          transition: background .4s;
         background: none; border: 0; }
        /* színes keretív: bal felső és jobb alsó sarok, a lekerekítést követve */
        .pop .sec::before {
          position: absolute; inset: -1px; border-radius: inherit; padding: 1.5px; pointer-events: none;
          background: linear-gradient(135deg,
            var(--a) 0%, color-mix(in srgb, var(--a) 45%, transparent) 16%, transparent 34%,
            transparent 66%, color-mix(in srgb, var(--a) 45%, transparent) 84%, var(--a) 100%);
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask-composite: exclude;
          transition: background .4s;
         content: none; }
        .pop .lbl {
          display: flex; align-items: center; gap: 7px; margin: 0 0 8px 2px; --mdc-icon-size: 13px;
          font-size: var(--fs-xs); font-weight: 600; letter-spacing: .09em; text-transform: uppercase; color: var(--a);
        }
        .pop .lbl > ha-icon {
          width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
          background: color-mix(in srgb, var(--a) 18%, transparent);
          box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--a) 35%, transparent);
        }
        .pop .lbl .lv { margin-left: auto; color: #ddd; font-size: var(--fs-xs); font-weight: 500; letter-spacing: 0; text-transform: none; opacity: .85; }
        .pop .slot { --ha-card-border-radius: var(--r-inner); min-height: 32px; }
        .pop .sec.cm { --a: var(--c-accent); }
        .pop .slot.cam { min-height: 0; aspect-ratio: 16 / 9; overflow: hidden; border-radius: var(--r-inner); }
        .pop .slot.cam > * { --ha-card-border-radius: var(--r-inner); height: 100%; cursor: pointer; }
        .pop .camph { height: 100%; border-radius: var(--r-inner); cursor: pointer;
          display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
          --mdc-icon-size: 22px; color: #9aa3ad; }
        .pop .camph span { font-size: var(--fs-xs); font-weight: 600; color: var(--primary-text-color); }
        .pop .camph small { font-size: var(--fs-xs); opacity: .6; }
        .pop.wide { width: min(580px, calc(100% - 12px)); }
        /* ha a csempenév nem fér ki: lassan oda-vissza úszik, a két végén megállva */
        @keyframes mq { 0%, 18% { transform: translateX(0); } 82%, 100% { transform: translateX(var(--d, 0)); } }`;
