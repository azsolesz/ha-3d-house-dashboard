// Takarítás gombok, csempék, hangulatfény, kamerák az ablakban.
import { MARQUEE_TURNS } from "../../common/marquee.js";
export const shellTilesCss = () => `
        /* szoba ablaka, Takarítás: Takarítás (csak ez a szoba) / Szünet / Haza gomb felirattal */
        .pop .vct .rp-btn { display: flex; align-items: center; justify-content: center; --mdc-icon-size: 22px; white-space: nowrap; min-width: 0; overflow: hidden;  gap: 8px; font-size: 15px; }
        @media (max-width: 400px) { .pop .vct .rp-btn { --mdc-icon-size: 16px; } }
        .pop .vct .rp-btn.ok {  --vr: var(--d-ok); }
        /* több szoba kijelölése a Poros-ablakban */
        .pop .vrooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(116px, 1fr));  gap: 8px; }
        .pop .vrooms button { position: relative;
          font: inherit; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; -webkit-tap-highlight-color: transparent; }
        .pop .rp-ctl.vrgo { grid-template-columns: 1fr; }
        .pop .rp-range { -webkit-appearance: none; appearance: none; width: 100%; height: 22px; margin: 0; background: transparent; cursor: pointer; }
        .pop .rp-range::-webkit-slider-runnable-track {
          height: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--c-cover) var(--p), rgba(255,255,255,.14) var(--p));
        }
        .pop .rp-range::-moz-range-track { height: 4px; border-radius: 2px; background: rgba(255,255,255,.14); }
        .pop .rp-range::-moz-range-progress { height: 4px; border-radius: 2px; background: var(--c-cover); }
        .pop .rp-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #eef2f6; border: 0; margin-top: -5px; }
        .pop .rp-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #eef2f6; border: 0; }
        /* csempék (világítás, eszközök): egyforma, függőleges; 1 db is akkora, mint 3 közül egy */
        .pop .rp-tiles { display: grid; gap: var(--tile-gap);  grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .pop .rp-tile {
          display: flex; min-width: 0; box-sizing: border-box;
          border: var(--blk-border); cursor: pointer;
          -webkit-tap-highlight-color: transparent;
         flex-direction: row; align-items: center; gap: 12px; min-height: 74px; padding: 12px 14px 12px 12px; border-radius: var(--d-r-block); background: var(--d-surface); text-align: left; }
        .pop .rp-tile .rp-ico {  width: 48px; height: 48px; margin-top: 0; --mdc-icon-size: 25px; }
        .pop .rp-tile .tn { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 15px; font-weight: 600; line-height: 1.2; }
        .pop .rp-tile .tn.run { text-overflow: clip; }
        .pop .rp-tile .tn .mq { display: inline-block; }
        .pop .rp-tile .tn.run .mq { animation: mq var(--t, 6s) ease-in-out infinite alternate;  animation-iteration-count: ${MARQUEE_TURNS}; animation-fill-mode: both; }
        .pop .rp-tile .ts { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  margin-top: 0; font-size: 13px; line-height: 1.2; color: var(--d-t3); font-variant-numeric: tabular-nums; }
        .pop .rp-tile .ts .amb-t { color: var(--c-ambient); }
        .pop .rp-tile.on.l { border-color: rgba(var(--rgb-light), .35);  --tc: var(--d-light); }
        .pop .rp-tile.on.l .rp-ico { --c: var(--c-light); --rgb: var(--rgb-light); }
        .pop .rp-tile.on.d { border-color: rgba(var(--rgb-device), .38); }
        .pop .rp-tile.on.d .rp-ico { --c: var(--c-device); --rgb: var(--rgb-device); }
        .pop .rp-tile.md { -webkit-touch-callout: none; user-select: none; }
        .pop .rp-tile.un { opacity: .45; cursor: default; }
        .pop .rp-tile.ro { cursor: default; }
        /* hangulatfény: vékony gyűrű az ikon köre körül, kis sötét hézaggal */
        .pop .rp-ico.amb { outline: var(--ring-w) solid var(--c-ambient); outline-offset: var(--ring-gap); }
        .pop .rp-ico.amb-off { outline: var(--ring-w) solid rgba(var(--rgb-off), .45); outline-offset: var(--ring-gap); }
        /* az esti fény módjának gombja a lámpacsempe végén (lenyíló lista); halvány kitöltés, égő esti fénynél borostyán ikon */
        .pop .rp-tile .mdsel { position: relative; flex: none; display: grid; place-items: center; width: 34px; height: 34px; margin: 0 -6px 0 -6px; padding: 0; border: 0; border-radius: 50%;
          background: rgba(255,255,255,.07); color: var(--d-t2); --mdc-icon-size: 18px; font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent;
          transition: transform var(--press-t) ease-out, background .2s, color .25s; }
        .pop .rp-tile .mdsel::after { content: ""; position: absolute; inset: -7px; border-radius: 50%; } /* ~48 px-es érintési terület */
        .pop .rp-tile .mdsel:active, .pop .rp-tile .mdsel.open { transform: scale(var(--press-scale)); background: var(--press-bg); }
        .pop .rp-tile .mdsel.on { color: var(--c-ambient); background: rgba(232,161,90,.14); }
        :host([compact]) .pop .rp-tile .mdsel { width: 30px; height: 30px; --mdc-icon-size: 16px; }
        /* kamerák: 16:9-es névtábla (ikon, név, „Koppints az élőképért” – élőkép nincs, az lassította a felugrást), jobb fent teljes képernyő,
           jobb lent a személyjelzés; személy: pezsgő keret */
        .pop .rp-cams { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--cam-min), 1fr)); gap: var(--tile-gap); }
        .pop .rp-cams.one { grid-template-columns: 1fr; }
        .pop .rp-cam {
          position: relative; aspect-ratio: 16 / 9; border-radius: var(--cam-radius); overflow: hidden; box-sizing: border-box;
          background: #121417; cursor: pointer;
         border: 0; }
        .pop .rp-cam.person {  outline: 2px solid var(--c-accent); outline-offset: -2px; }
        .pop .rp-cam .slot.cam { position: absolute; inset: 0; aspect-ratio: auto; border-radius: 0; }
        .pop .rp-cam .slot.cam > * { --ha-card-border-radius: 0; }
        /* a névtábla és a slot nem kap érintést: a keret kapja, és megnyílik a teljes képernyő (a slotbeli HA-kártya a click eseményt
           letiltaná – tap_action: none –, így tableten a koppintás elveszne) */
        .pop .rp-cam .slot.cam > *, .pop .rp-cam .camph { pointer-events: none; }
        .pop .rp-cam .fs, .pop .rp-cam .nm { pointer-events: none;  z-index: 1; }
        /* a névtábla a slot fölött: a teljes képernyő élőképe a slotban indul, közben sem látszik a kis helyen */
        .pop .rp-cam .camph { position: absolute; inset: 0; height: auto; border-radius: 0; gap: 4px; --mdc-icon-size: 30px; }
        .pop .rp-cam .camph span { font-size: var(--fs-s); }
        .pop .rp-cam .camph small { font-size: var(--fs-xs); }
        .pop .rp-cam .fs { position: absolute; width: 40px; height: 40px; display: grid; place-items: center;  top: 2px; right: 4px; --mdc-icon-size: 20px; color: rgba(255,255,255,.9); }
        .pop .rp-cam .nm {
          position: absolute;
          font-weight: 500; display: flex; justify-content: flex-end; gap: 6px; white-space: nowrap;
         left: 14px; right: 14px; bottom: 11px; padding: 0; background: none; font-size: 13px; }
        .pop .rp-cam .who { color: var(--c-accent); display: flex; align-items: center; gap: 2px; --mdc-icon-size: 13px; }
        /* széles változat: két oszlop */
        .pop .rp-cols { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; row-gap: var(--pop-gap); align-items: start; }
        .pop .rp-cols > * { min-width: 0; }
        .pop .rp-col { display: flex; flex-direction: column; gap: var(--pop-gap); }`;
