// A kuka a bejárati lépcső előtt.
export const SHELL_TRASH_CSS = `
        /* a kuka a bejárati lépcső előtt (trash.js) – a 2D-s Nappali kukája (világító korong,
           70 px) a 3D-s házon. A közös translate (markers.js) a kukasor közepét viszi a 3D-s pontra (a transform a kukasor mért fél méretével – --kx / --ky,
           trash.js – igazít; a két soros felirat alapból alatta). Folyamatos mozgás csak HTML-elemen, transform / opacity: a kuka ugrál (.kh), a fedél külön rétegben csapkod (.klid), a
           hullámok (.kr) és a legyek (.kfly) futnak – a kompozitoré, nem fest újra; csökkentett mozgásnál áll. Nyugtázáskor (.done) a fedél lecsukódik,
           a szemét lesüllyed, pipa és szikrák, elhalványul */
        .bin { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 6px;
          transform: translate(-50%, calc(var(--ky, 35px) * -1)); transform-origin: 0 0;
          margin: 0; padding: 0; border: 0; background: none; font: inherit; color: #fff; cursor: pointer; -webkit-tap-highlight-color: transparent;
          -webkit-touch-callout: none; user-select: none; --kc: 118,232,160; transition: opacity .2s; }
        .bin[hidden] { display: none; }
        /* a felirat helye (trash.js placeLabel): alapból a korong alatt; .up fölötte, .rt jobbra, .lf balra – a korong közepe mindig a 3D-s ponton */
        /* a transform a kukasor közepét viszi a doboz bal felső sarkába (a 3D-s pontra); a scale (telefon, Kívül nézet) ezért 0 0 körül nagyít: a kukasor
           közepe mindig a ponton marad, bármelyik oldalon van a felirat */
        .bin.up { flex-direction: column-reverse; transform: translate(-50%, calc(-100% + var(--ky, 35px))); }
        .bin.rt, .bin.lf { flex-direction: row; transform: translate(calc(var(--kx, 35px) * -1), -50%); }
        .bin.lf { flex-direction: row-reverse; transform: translate(calc(-100% + var(--kx, 35px)), -50%); }
        .bin.under, .bin.occ { opacity: 0; pointer-events: none; }
        :host([mini]) .bin { display: none; } /* a kicsi szinten (álló tablet, a másik szint a sarokban) nem fér el */
        :host([compact]) .bin { scale: .84; }
        .ov.sm .bin { scale: .8; } /* Kívül nézetben kisebb a ház (a jelölők is kisebbek) */
        :host([compact]) .ov.sm .bin { scale: .68; }
        .bin .kbks { display: flex; align-items: flex-end; gap: 14px; }
        .bin .kk { position: relative; width: 108px; height: 108px; zoom: .648; }
        .bin .kbks.n2 .kk { zoom: .62; }
        .bin .kdc { position: absolute; inset: 0; border-radius: 50%; border: 4px solid rgb(var(--kc));
          background: radial-gradient(circle at 50% 42%, rgba(var(--kc),.5), rgba(var(--kc),.16) 55%, rgba(12,16,24,.92) 78%), rgba(12,16,24,.92);
          box-shadow: 0 0 22px rgba(var(--kc),.6), 0 4px 14px rgba(0,0,0,.6), inset 0 0 16px rgba(var(--kc),.3); }
        .bin .kr { position: absolute; inset: 0; border-radius: 50%; border: 4px solid rgb(var(--kc)); opacity: 0; pointer-events: none;
          animation: kkr 2.4s ease-out var(--kd) infinite; }
        .bin .kr.r2 { animation-delay: calc(var(--kd) + 1.2s); }
        .bin.today .kr { animation-duration: 1.4s; } .bin.today .kr.r2 { animation-delay: calc(var(--kd) + .7s); }
        @keyframes kkr { 0% { transform: scale(1); opacity: .85; } 100% { transform: scale(1.42); opacity: 0; } }
        .bin .kh { position: absolute; inset: 0; animation: kkh 2.4s ease-in-out var(--kd) infinite; }
        @keyframes kkh { 0%, 32%, 100% { transform: none; } 10% { transform: translateY(-8px); } 20% { transform: none; } 26% { transform: translateY(-2px); } }
        .bin .kb, .bin .klid { position: absolute; left: 12px; bottom: 7px; width: 84px; height: 96px; overflow: visible; }
        /* a fedél forgáspontja a rajz (85, 41) pontja – 84 / 100-as léptékkel 71,4 / 34,6 px; nyitva 24°, csapkodva ehhez +12 / −5 / +3° */
        .bin .klid { transform-origin: 71.4px 34.6px; transform: rotate(24deg); transition: transform .6s cubic-bezier(.3,1.4,.5,1);
          animation: kkf 2.4s ease-in-out var(--kd) infinite; }
        @keyframes kkf { 0%, 32%, 100% { transform: rotate(24deg); } 12% { transform: rotate(36deg); } 20% { transform: rotate(19deg); } 26% { transform: rotate(27deg); } }
        .bin .kwaste { transition: transform .6s ease-in; }
        .bin .kfly { position: absolute; left: 0; top: 0; width: 6px; height: 6px; border-radius: 50%; background: #10131a;
          box-shadow: 0 0 0 1px rgba(255,255,255,.75); animation: kkfa 3.2s linear infinite; transition: opacity .3s; }
        .bin .kfly::before, .bin .kfly::after { content: ""; position: absolute; top: -4px; width: 6px; height: 5px; border-radius: 50%;
          background: rgba(235,243,255,.85); }
        .bin .kfly::before { left: -4px; } .bin .kfly::after { right: -4px; }
        .bin .kfly.f2 { animation: kkfb 2.6s linear infinite; }
        @keyframes kkfa { 0%, 100% { transform: translate(14px,16px); } 25% { transform: translate(44px,2px); } 50% { transform: translate(66px,20px); } 75% { transform: translate(36px,30px); } }
        @keyframes kkfb { 0%, 100% { transform: translate(62px,6px); } 33% { transform: translate(26px,-2px); } 66% { transform: translate(50px,28px); } }
        .bin .kok { position: absolute; right: -4px; top: -4px; z-index: 3; width: 38px; height: 38px; padding: 6px; box-sizing: border-box;
          border-radius: 50%; background: rgb(118,232,160); color: #0c2a17;
          box-shadow: 0 2px 8px rgba(0,0,0,.5); transform: scale(0); transition: transform .35s cubic-bezier(.3,1.6,.5,1) .35s; }
        .bin .kok svg, .bin .kspk svg { width: 100%; height: 100%; display: block; }
        .bin .kspk { position: absolute; z-index: 4; width: 22px; height: 22px; opacity: 0; pointer-events: none; color: rgb(var(--kc)); }
        .bin .k1 { left: -12px; top: 22px; } .bin .k2 { right: -14px; top: 66px; --sd: .15s; } .bin .k3 { left: 40px; top: -18px; --sd: .3s; }
        @keyframes kksp { 0% { opacity: 0; transform: scale(.3) rotate(0); } 40% { opacity: 1; transform: scale(1.2) rotate(45deg); } 100% { opacity: 0; transform: scale(.6) rotate(90deg); } }
        .bin .kl { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 5px 12px 6px; border-radius: 14px;
          background: rgba(10,12,16,.8); border: 1px solid rgba(var(--kc),.55);
          font-size: var(--fs-s); font-weight: 700; line-height: 1.2; white-space: nowrap; box-shadow: 0 3px 10px rgba(0,0,0,.45); animation: kkh 2.4s ease-in-out infinite; } /* a felirat a kukával együtt ugrik */
        .bin .kl span { padding: 1px 9px; border-radius: 8px; background: rgb(var(--kc)); color: #10141b; font-size: .82em; font-weight: 800;
          letter-spacing: .08em; text-transform: uppercase; }
        .bin.today .kl span { background: #ff6b57; color: #fff; }
        .bin.done .kh, .bin.done .klid, .bin.done .kl, .bin.done .kr { animation: none; }
        .bin.done .klid { transform: none; } .bin.done .kwaste { transform: translateY(36px); } .bin.done .kfly { opacity: 0; }
        .bin.done .kok { transform: scale(1); }
        .bin.done .kspk { animation: kksp .9s ease-out var(--sd, 0s) forwards; }
        .bin.done { transition: opacity .5s ease-in 1.1s; opacity: 0; pointer-events: none; }
        @media (prefers-reduced-motion: reduce) { .bin .kr, .bin .kh, .bin .klid, .bin .kl, .bin.done .kspk { animation: none; } .bin .kfly { display: none;
          } }`;
