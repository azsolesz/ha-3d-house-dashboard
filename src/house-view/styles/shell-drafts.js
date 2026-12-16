// Levegő (klíma légárama), huzat, eső / hó a nyílásokon.
import { WIND_LINES_CSS } from "../wind-lines.js";
export const shellDraftsCss = () => `
        /* Levegő: a klíma légárama (.air) és a nyitott ablak / ajtó huzata (.drf): szélvonalak
           (wind-lines.js; a fénycsíkok „fénysugárnak” hatnának, a kerek pamacsok indokolatlanok): a vonalak
           stílusa és mozgása a szakasz végén, a WIND_LINES_CSS-ből. Itt a tartók vannak: hely, méret, irány (a motor képkockái adják:
           climate.js placeAirflows, drafts.js place3d), erősség (--k), a calm lassítása (--spm), és a nyíláson beeső eső / hó (.drf i) */
        .air { position: absolute; transform-origin: 0 50%; pointer-events: none; z-index: 1;
          opacity: 0; transition: opacity .8s; --ac: rgba(255,186,128,.78); --ag: rgba(255,146,72,.22); --sp: 2.9s; }
        .air.cool { --ac: rgba(190,230,255,.85); --ag: rgba(110,185,255,.22); --sp: 2.1s; }
        .air.on { opacity: 1; }
        .drf { position: absolute; transform-origin: 0 50%; pointer-events: none; z-index: 1; opacity: 0; transition: opacity 1.2s;
          --dc: rgba(235,240,245,.6); --dg: rgba(220,230,240,.14); --sp: 3.8s; --spm: 1; --k: .5; }
        .drf.cold { --dc: rgba(214,238,255,.78); --dg: rgba(150,205,255,.36); --sp: 3.8s; }
        .drf.warm { --dc: rgba(255,200,130,.95); --dg: rgba(255,150,64,.34); --sp: 2.8s; }
        .drf.on { opacity: calc(.4 + .6 * var(--k)); }
        /* hőfodor a fűtő radiátor fölött (radiator-heat.js): a meleg huzat fonalai, telítettebb borostyánnal – a világos falon is látsszon */
        .drf.warm.rht .wind { --wind-core: #ffb877; --wind-edge: rgba(150,72,12,.34); }
        /* a fonalak nem hajlanak tovább fölfelé (a pálya már a „fel” irány, a fal tetejéig): így a ház fala fölé nem érnek */
        .drf.warm.rht .wline { --drift: 0px; --bend: 0deg; }
        .drf.on.calm { opacity: calc((.4 + .6 * var(--k)) * .5); --spm: 1.9; }
        /* eső / hó: a nyíláson át beeső csíkok, ill. pelyhek */
        .drf i { position: absolute; left: 4%; top: 50%; display: none; opacity: 0; border-radius: 2px; }
        .drf.rain i, .drf.snow i { display: block; }
        .drf.rain i { width: 2.5px; height: 15px; background: linear-gradient(rgba(150,200,255,0), rgba(160,210,255,1)); box-shadow: 0 0 3px rgba(150,200,255,.7); }
        .drf.snow i { width: 5px; height: 5px; border-radius: 50%; background: rgba(255,255,255,.95); box-shadow: 0 0 4px rgba(255,255,255,.8); }
        .drf i:nth-of-type(1) { --iy: -.5; --id: 0; } .drf i:nth-of-type(2) { --iy: -.2; --id: -.35; } .drf i:nth-of-type(3) { --iy: .15; --id: -.7; }
        .drf i:nth-of-type(4) { --iy: .4; --id: -.15; } .drf i:nth-of-type(5) { --iy: -.35; --id: -.55; } .drf i:nth-of-type(6) { --iy: .28; --id: -.85; }
        .drf.on.rain i { animation: drfi 1.1s linear infinite; animation-delay: calc(var(--id) * 1.1s); }
        .drf.on.snow i { animation: drfn 3.4s linear infinite; animation-delay: calc(var(--id) * 3.4s); }
        @keyframes drfi { 0% { transform: translate(-6px, calc(var(--h) * var(--iy) - 14px)) rotate(-60deg); opacity: 0; } 15% { opacity: 1; }
          100% { transform: translate(calc(var(--L) * .32), calc(var(--h) * var(--iy) + 10px)) rotate(-60deg); opacity: 0; } }
        @keyframes drfn { 0% { transform: translate(-4px, calc(var(--h) * var(--iy) - 10px)); opacity: 0; } 15% { opacity: 1; }
          50% { transform: translate(calc(var(--L) * .16), calc(var(--h) * var(--iy) + 4px)); }
          100% { transform: translate(calc(var(--L) * .3), calc(var(--h) * var(--iy) + 12px)); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .drf.on i { animation: none !important; } }
${WIND_LINES_CSS}`;
