// A teljes képernyős kamerakép vezérlői és kinézete.
import { TAP_FX_CSS } from "../../camera/camera-controls.js";
import { DESIGN_TOKENS_CSS, iconOnCss } from "../../common/design.js";
import { FX_CSS } from "../../common/animations.js";
export const FULLSCREEN_CONTROLS_CSS = `
        /* irányítás: jobb lent, a gombcsoport fölött, áttetsző panelen; az Irányítás gomb nyitja / csukja */
        .pad { position: absolute; right: calc(18px + env(safe-area-inset-right, 0px)); bottom: calc(18px + var(--fb) + 12px + 10px + env(safe-area-inset-bottom, 0px)); z-index: 1; display: none;  border-radius: calc(var(--fb) / 2 + 6px); }
        .pad.on { display: block; }
        .ptz { display: grid; grid-template-columns: repeat(3, var(--fb)); grid-template-rows: repeat(3, var(--fb)); gap: 6px; }
        .pb { touch-action: none; }
        .pb.hold, .pb:active { color: #fff; transform: scale(.94);  background: rgba(var(--d-accent), .35); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .6); }
        .pb.home { color: #f0dcae; }
        .cbar { display: flex; gap: 6px; align-items: center; }
        .ccb:active { transform: scale(.94); }
        /* a kilépő gomb a felugró ablakok bezárójának mozgása szerint (common/popup-chrome.js), forgás nélkül – az ikon nem X */
        .x { transition: background .12s, transform .2s; } .x:active { transform: scale(.88); }
        @media (prefers-reduced-motion: reduce) { .x { transition: background .12s; } .x:active { transform: none; } }
        .ccb.cxb.act:not(.on)::after { content: ""; position: absolute; right: 9px; top: 9px; width: 10px; height: 10px; border-radius: 50%; background: #e6c27a; }
        .ccb.srn { color: #f59a8f; }
        .ccb.srn.on { color: #fff; }
        .ccb.on { color: #fff; }
        .ccb.tlk.on::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; border: 2px solid rgba(239,107,94,.9); animation: fsrp 1.4s ease-out infinite; }
        @keyframes fsrp { from { transform: scale(1); opacity: .9; } to { transform: scale(1.18); opacity: 0; } }
        .ccb[disabled] { opacity: .35; pointer-events: none; }
        .hs2 { color: rgba(255,255,255,.8); font: 500 16px/1 sans-serif; padding: 8px 14px; border-radius: 999px; pointer-events: none;  background: rgba(0,0,0,.45); font-size: 15px; }
        .hs2:empty { display: none; }
        .hs2.err { color: #f59a8f; font-weight: 600; }
        ${TAP_FX_CSS}
        .pb, .ccb, .hq span, .x { position: relative; }

        /* kinézet */
        ${iconOnCss(".ccb.on")}
        :host { ${DESIGN_TOKENS_CSS} --fr: 50%; }
        .hq, .cbar { border-radius: var(--d-r-pill); }
        .hq span.on { background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); color: #fff; }
        /* a HD | 4K csúszó lencsés választó (gombok +.ind lencse, mint a kameraablakban; a mozgás: lens()) */
        ${FX_CSS}
        .hq.seg { position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; --fx: rgba(255,255,255,.9); }
        .hq.seg > button { position: relative; z-index: 1; display: grid; place-items: center; height: 100%; box-sizing: border-box; margin: 0; border: 0; background: none;
          padding: 0 calc(var(--fb) * .32); border-radius: 999px; cursor: pointer; font: 700 calc(var(--fb) * .29)/1 sans-serif; letter-spacing: .5px; color: var(--d-t2);
          transition: color .25s; -webkit-tap-highlight-color: transparent; }
        .hq.seg > button.house_button_25 { color: #fff; cursor: default; }
        .hq.seg > .ind { position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px - (var(--n) - 1) * 4px) / var(--n));
          transform: translateX(calc(var(--i) * (100% + 4px))); border-radius: 999px; overflow: hidden; pointer-events: none; z-index: 0;
          background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
        .hq.seg > .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
        .ccb.on { background: rgba(var(--d-accent), .28); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .6); }
        .ccb.tlk.on, .ccb.srn.on { background: rgba(var(--d-crit), .3); box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .75); }
`;
