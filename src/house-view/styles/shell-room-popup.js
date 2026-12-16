// A szoba felugró ablaka: méretek, figyelmeztető sáv, fűtés / hűtés.
import { NIGHT_RGB } from "../../common/helpers.js";
export const shellRoomPopupCss = () => `
        /* ---- szoba felugró ablak (látványterv: www/render/popup-latvanyterv.html) ---- */
        .pop.rp {
          width: min(var(--pop-w), calc(100% - 12px)); padding: var(--pop-pad); gap: var(--pop-gap);
          background: var(--pop-bg); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur);
          scrollbar-width: none;
        }
        .pop.rp.wide { width: min(var(--pop-w-wide), calc(100% - 12px)); }
        /* a nagyobb (52 px) gombokhoz a szöveg, az ikonok, a csempék és az ablak is ~1,2× (a kameranapló kivétel).
           A :host-on származtatott változók (--sec-size, --cl-*) a régi értéket öröklik, ezért itt újra kellenek */
        .pop.rp:not(.lgp) {
          --fs-l: 26px;
          --sec-size: var(--fs-xs); --hdr-name: var(--fs-m); --hdr-sum: var(--fs-xs); --close-size: 48px;
          --cl-temp: var(--fs-xl); --cl-temp-dec: var(--fs-m); --cl-meta: var(--fs-xs); --cl-spark-h: 54px; --cl-axis: var(--fs-xs); --cl-sub: var(--fs-xs); --cl-set: var(--fs-m);
          --ico-size: 50px; --pop-w: 460px; --pop-w-wide: 900px; --pop-pad: 20px; --pop-gap: 16px; --blk-pad: 14px;
          --tile-min: 116px; --cam-min: 180px;
         --fs-xs: 13px; --fs-s: 15px; --fs-m: 21px; --fs-xl: 44px; --ico-font: 26px; --btn-font: 22px; --tile-gap: 10px; --sec-track: var(--d-label-track); gap: 18px; }
        .pop.rp:not(.lgp) .rp-cols { column-gap: 20px; }
        .pop.rp .hd { padding: 0;  gap: 14px; }
        .pop .rs { min-width: 0; }
        .pop .rs:empty, .pop .rp-als:empty { display: none; }
        .pop .rs-t {  margin: 0 0 8px 4px; }
        .pop .rp-blk { background: var(--blk-bg); border: var(--blk-border); border-radius: var(--blk-radius); padding: var(--blk-pad); }
        .pop .rp-ico {
          --c: var(--c-off); --rgb: var(--rgb-off); position: relative; flex: none; width: var(--ico-size); height: var(--ico-size); border-radius: 50%;
          display: grid; place-items: center; --mdc-icon-size: var(--ico-font); color: var(--c);
         background: rgba(var(--rgb), .16); }
        /* figyelmeztető sáv: sárga (nyitott ablak), piros (vízszivárgás, kazán vészhűtés) */
        .pop .rp-als { display: flex; flex-direction: column; gap: 6px; }
        .pop .rp-al {
          --rgb: var(--rgb-warn); --c: var(--c-warn); display: flex; align-items: center; box-sizing: border-box;
          line-height: 1.3;
         min-height: 48px; padding: 10px 14px; gap: 12px; border: 0; border-radius: var(--d-r-block); background: rgba(var(--rgb), .12); box-shadow: inset 0 0 0 1px rgba(var(--rgb), .38); font-size: 15px; }
        .pop .rp-al > ha-icon { color: var(--c); flex: none;  --mdc-icon-size: 22px; }
        .pop .rp-al span { color: var(--txt-2); }
        .pop .rp-al.crit { --rgb: var(--rgb-crit); --c: var(--c-crit); }
        /* fűtés / hűtés: az állapotot csak az ikon mutatja – megy: telt + lüktető udvar; be, de áll: halvány; ki: szürke áthúzott */
        .pop .rp-ico.cl { --c: var(--c-heat); --rgb: var(--rgb-heat);  background: rgba(var(--rgb), .16); }
        .pop .rp-ico.cl.cool { --c: var(--c-cool); --rgb: var(--rgb-cool); }
        .pop .rp-ico.cl.off { --c: var(--c-off); --rgb: var(--rgb-off); }
        /* éjszakai mód miatt áll – hold, a szobajelölő gyűrűjének kékes szürkéje (common/helpers.js NIGHT_RGB), nem halványítva */
        .pop .rp-ico.cl.night { --rgb: ${NIGHT_RGB}; --c: rgb(var(--rgb)); color: var(--c); }
        .pop .rp-ico.cl.active::before, .pop .rp-ico.cl.active::after {
          content: ""; position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(var(--rgb), .55);
          animation: rphalo var(--cl-pulse) ease-out infinite; pointer-events: none;
        }
        .pop .rp-ico.cl.active::after { animation-delay: calc(var(--cl-pulse) / 2); }
        @keyframes rphalo { from { transform: scale(1); opacity: .9; } to { transform: scale(1.45); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .pop .rp-ico.cl.active::before, .pop .rp-ico.cl.active::after { animation: none; opacity: .5; transform: scale(1.15); } }
        .pop .rp-cl-top { display: grid; align-items: center; gap: 12px;  grid-template-columns: var(--ico-size) auto minmax(0, 1fr); }
        .pop .rp-val { display: flex; flex-direction: column;  gap: 5px; }
        .pop .rp-temp { font-weight: 300; white-space: nowrap;  line-height: .9; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
        .pop .rp-temp .i { font-size: var(--cl-temp); }
        .pop .rp-temp .d { font-size: var(--cl-temp-dec); color: var(--txt-2); }
        .pop .rp-meta { display: flex; align-items: center; font-size: var(--cl-meta); color: var(--txt-2); line-height: 1; white-space: nowrap;  gap: 3px; font-variant-numeric: tabular-nums; }
        .pop .rp-meta ha-icon { color: var(--c-hum); }
        .pop .rp-meta ha-icon.out { color: var(--c-warn); }
        .pop .rp-note { font-size: var(--cl-sub); color: var(--txt-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  margin: 10px 0 0 calc(var(--ico-size) + 12px); }`;
