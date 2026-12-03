// A szobaablak: fűtés, redőny, takarítás, csempék, kamera.
import { chartCss } from "../../common/climate-view.js";
export const VIEW3D_ROOM_CSS = `
        /* =========================== szobaablak =========================== */
        :host([compact]) .pop.rp:not(.lgp) { --pop-pad: 16px; --blk-pad: 12px; gap: 16px; }
        /* fűtés / hűtés */
        .pop .rp-ico.cl.idle { color: rgba(var(--rgb), .55); background: rgba(var(--rgb), .09); }
        .pop .rp-ico.cl.off, .pop .rp-ico.cl.night { background: rgba(var(--rgb), .16); }
        .pop .rp-meta ha-icon { --mdc-icon-size: 13px; }
        /* a görbe: sima vonal, mögötte a fűtési szakaszok, szaggatott célvonal, a végén a két érték, alatta az időtengely és az összegzés */
        ${chartCss(".pop ")} /* a 12 órás görbe stílusa közös a termosztát-csempével (common/climate-view.js) */
        /* a cél léptetője: −/+ egy kapszulában, középen az érték és a „cél” felirat */
        .pop .rp-step { display: grid; grid-template-columns: 92px minmax(0, 1fr) 92px; align-items: center; height: var(--btn); margin-top: 12px; padding: 4px; box-sizing: border-box;
          border-radius: calc(var(--btn) / 2); background: rgba(255,255,255,.07); }
        .pop .rp-step .rp-btn { height: 100%; border-radius: 22px; }
        .pop .rp-setw { text-align: center; line-height: 1; min-width: 0; }
        .pop .rp-setw .rp-set { display: block; font-size: 24px; font-weight: 400; font-variant-numeric: tabular-nums; } /* „cél” felirat nélkül nagyobb, nem félkövér szám */
        :host([compact]) .pop .rp-step { grid-template-columns: 76px minmax(0, 1fr) 76px; }
        /* redőny: állapotszó + százalék, vastagabb sín, nagyobb fogó; végálláson csak a nyíl halvány (a gomb :disabled szabálya) */
        .pop .rp-ico.cv { background: rgba(var(--rgb), .16); }
        .pop .cv-t { flex: none; display: flex; flex-direction: column; gap: 4px; min-width: 76px; line-height: 1; }
        .pop .cv-t .t { min-width: 0; font-size: 16px; font-weight: 600; white-space: nowrap; }
        .pop .cv-t .pc { font-size: 13px; color: var(--d-t2); font-variant-numeric: tabular-nums; }
        .pop .cv-t .pc:empty { display: none; }
        .pop .cvr .rp-range::-moz-range-track { height: 6px; border-radius: 3px; background: var(--d-track); }
        .pop .cvr .rp-range::-moz-range-progress { height: 6px; border-radius: 3px; }
        .pop .rp-btn.mvu, .pop .rp-btn.mvd { background: rgba(var(--d-cover), .26); }
        /* takarítás: akku a sor végén */
        .pop .rp-ico.vc { background: rgba(var(--rgb), .16); }
        .pop .rp-bat { flex: none; display: inline-flex; align-items: center; gap: 5px; font-size: 13px; color: var(--d-t2); font-variant-numeric: tabular-nums; --mdc-icon-size: 20px; }
        .pop .rp-bat ha-icon { color: rgb(var(--d-ok)); }
        .pop .rp-bat.low ha-icon { color: rgb(var(--d-crit)); }
        /* csempék: fekvők, soronként legfeljebb kettő, a sort kitöltik (a páratlan utolsó teljes sor széles) */
        .pop .rp-tiles > .rp-tile:last-child:nth-child(odd) { grid-column: 1 / -1; }
        .pop .rp-tile .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
        /* a ki nem férő név oda-vissza úszása nem végtelen – ugyanannyi fél kör, mint a fejléc futószövegéé (common/marquee.js MARQUEE_TURNS), utána az elején áll, „…”-tal (.end: a room-popup.js _updateMarquees teszi rá) */
        .pop .rp-tile .tn.end .mq { display: inline; }
        .pop .rp-tile .chev { flex: none; --mdc-icon-size: 20px; color: var(--d-t3); }
        .pop .rp-tile.on.d { --tc: var(--d-device); }
        .pop .rp-tile.on.l, .pop .rp-tile.on.d { background: rgba(var(--tc), .12); box-shadow: inset 0 0 0 1px rgba(var(--tc), .38); }
        .pop .rp-tile.on .rp-ico { background: rgba(var(--rgb), .22); }
        .pop .rp-tile.on .ts { color: rgba(var(--tc), .95); }
        /* fényerőcsík a csempe alján (a szélessége: --v, 0…1; a kinövése: growBar) */
        .pop .rp-tile .lvl { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
        .pop .rp-tile .lvl i { position: absolute; left: 0; bottom: 0; width: 100%; height: 3px; transform-origin: 0 50%; transform: scaleX(var(--v, 1)); background: rgba(var(--d-light), .8); }
        :host([compact]) .pop .rp-tile { gap: 10px; padding: 10px 10px 10px 10px; min-height: 64px; }
        :host([compact]) .pop .rp-tile .rp-ico { width: 42px; height: 42px; --mdc-icon-size: 22px; }
        :host([compact]) .pop .rp-tile .tn { font-size: 14px; }
        /* kamera a szobaablakban: keret nélkül, a feliratok a képen (alul-felül sötétülő átmenettel) */
        .pop .rp-cam::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(0,0,0,.28), transparent 26%, transparent 62%, rgba(0,0,0,.55)); }
        .pop .camph { border: 0; background: var(--d-surface); }
        /* széles ablak: a két oszlop egy vonalban végződik – az egyetlen kamerakép kitölti a maradék magasságot */
        .pop.rp.wide .rp-cols { align-items: stretch; }
        .pop.rp.wide .rp-col > .rs[data-k="cm"] { flex: 1 1 auto; display: flex; flex-direction: column; }
        .pop.rp.wide .rp-col > .rs[data-k="cm"] .rp-cams.one { flex: 1 1 auto; }
        .pop.rp.wide .rp-col > .rs[data-k="cm"] .rp-cams.one .rp-cam { aspect-ratio: auto; min-height: 200px; }
`;
