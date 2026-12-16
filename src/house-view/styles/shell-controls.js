// Közös vezérlősor, nyomó animáció, redőny, koppintás-hullám.
import { TAP_FX_CSS } from "../../camera/camera-controls.js";
export const shellControlsCss = () => `
        /* közös vezérlősor (fűtés −/érték/+, redőny fel/stop/le): 3 egyforma cella, 40 px magas keretes gombok */
        .pop .rp-ctl { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--btn-gap); align-items: center;  margin-top: 12px; }
        .pop .rp-btn {
          position: relative; height: var(--btn); border-radius: calc(var(--btn) / 2); padding: 0; font: inherit; cursor: pointer;
          color: #fff; /* fehér: a −/+ és a fel/stop/le ikon jól látsszon */ --mdc-icon-size: var(--btn-font);
          display: grid; place-items: center; -webkit-tap-highlight-color: transparent;
         border: 0; background: var(--d-raised); font-size: 15px; font-weight: 500; }
        .pop .rp-btn::after { content: ""; position: absolute; inset: calc(-1 * var(--btn-hit)); }
        .pop .rp-btn:disabled { cursor: default; pointer-events: none; }
        .pop .rp-set { text-align: center; font-size: var(--cl-set); font-weight: 500; white-space: nowrap; }
        /* nyomó animáció: minden koppintható elem kicsit benyomódik */
        .pop .rp-btn, .pop .rp-tile, .pop .rp-cam { transition: transform var(--press-t) ease-out, background .2s, border-color .2s; }
        .pop .rp-btn:active, .pop .rp-tile:active, .pop .rp-cam:active { transform: scale(var(--press-scale)); }
        .pop .rp-btn:active { color: #fff; }
        @media (prefers-reduced-motion: reduce) { .pop .rp-btn:active, .pop .rp-tile:active, .pop .rp-cam:active { transform: none; } }
        /* redőny */
        .pop .rp-ico.cv { --c: var(--c-cover); --rgb: var(--rgb-cover); }
        .pop .rp-cv-row { display: flex; align-items: center;  gap: 12px; }
        .pop .rp-cv-mid { flex: 1; min-width: 0; display: flex; flex-direction: column;  gap: 4px; line-height: 1.15; }
        .pop .rp-cv-mid .t { white-space: nowrap; }
        .pop .cvr .t { flex: none; min-width: 5.9em; font-size: var(--fs-s); font-weight: 500; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .pop .cvr .rp-range { flex: 1; min-width: 0;  height: 36px; }
        .pop .cvr .rp-range::-webkit-slider-runnable-track {  height: 6px; border-radius: 3px; background: linear-gradient(90deg, var(--c-cover) var(--p), var(--d-track) var(--p)); }
        .pop .cvr .rp-range::-webkit-slider-thumb {  width: 22px; height: 22px; margin-top: -8px; background: #f2f5f8; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
        .pop .cvr .rp-range::-moz-range-thumb {  width: 22px; height: 22px; background: #f2f5f8; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
        /* elérhetetlen redőny – halvány ikon és felirat, a csúszka tiltva (a gombokat a .rp-btn:disabled halványítja) */
        .pop .rp-cv.na .rp-ico, .pop .rp-cv.na .t { opacity: .55; }
        .pop .rp-range:disabled { opacity: .35; cursor: default; pointer-events: none; }
        /* mozgó redőny: a Stop ezüstösen lüktet (mint a dokk kapszulájában) */
        /* a teljesítménymérés után: a lüktetés egy ezüst réteg áttetszősége (a háttérszín animálása minden képkockán újrafestett) */
        .pop .rp-btn.mv::before { content: ""; position: absolute; inset: 0; border-radius: inherit; background: rgba(184,196,208,.30); pointer-events: none;
          animation: rpcvmv 1.6s ease-in-out infinite; will-change: opacity; }
        @keyframes rpcvmv { 50% { opacity: .3; } }
        .pop .rp-btn.mv > ha-icon { position: relative; }
        /* koppintás-hullám és bekapcsolás-gyűrű (bindTapEffects, _animateTile) */
        .pop .rp-tile { position: relative; }
        ${TAP_FX_CSS}
        .pop .pb, .pop .hq span, .pop .lgb2, .pop .x, .pop .vseg button { position: relative; }
        .pop .rp-ico .burst { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(var(--rgb), .8); pointer-events: none; }
        .pop .rp-range:active::-webkit-slider-thumb { transform: scale(1.35); }
        .pop .rp-range::-webkit-slider-thumb { transition: transform .15s; }
        @media (prefers-reduced-motion: reduce) { .pop .rp-btn.mv::before { animation: none; opacity: .8; } }`;
