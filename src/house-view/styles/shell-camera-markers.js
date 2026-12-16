// Kamerajelölő, előnézet, személyészlelés értesítése.
export const SHELL_CAMERA_MARKERS_CSS = `
        /* kamerajelölő: kis üvegkör kamera ikonnal (látványterv G/A). Normál: fehér ikon, nincs animáció; nem elérhető: szürke,
           áthúzott; személy: pezsgő alap + lüktető udvar + „Személy · most”; kiválasztva: pezsgő keret. Hosszan nyomva előnézet */
        .cdot {
          position: absolute; width: var(--cp-size); height: var(--cp-size); margin: calc(var(--cp-size) / -2) 0 0 calc(var(--cp-size) / -2);
          border-radius: 50%; display: grid; place-items: center; box-sizing: border-box; cursor: pointer; --mdc-icon-size: var(--cp-font);
          background: rgba(14,18,25,.8); /* elmosás nélkül, mint a szobajelölők */
          border: 1px solid rgba(var(--rgb-off), .35); color: var(--c-off);
          transition: transform var(--press-t) ease-out, opacity .2s, background .3s, border-color .3s, color .3s;
          -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none;
        }
        .cdot::after { content: ""; position: absolute; inset: -8px; border-radius: 50%; } /* 44 px érintési felület */
        .cdot:active { transform: scale(var(--press-scale)); }
        .cdot.on { border-color: rgba(255,255,255,.22); color: rgba(255,255,255,.92); }
        /* személy = hideg kék derengés az ikon körül, az ikon nem színeződik (a sárga/pezsgő a fényé) */
        .cdot.person { --rgb-pers: 126,196,230; border-color: rgba(var(--rgb-pers), .55); color: #fff; box-shadow: 0 0 14px rgba(var(--rgb-pers), .55); }
        .cdot.person::before {
          content: ""; position: absolute; inset: -1px; border-radius: 50%; border: 2px solid rgba(var(--rgb-pers), .8);
          animation: rphalo 1.8s ease-out infinite; pointer-events: none;
        }
        /* jármű / állat: ugyanígy lüktet, de semleges fehérben (a pezsgő a személyé) */
        .cdot.obj { border-color: rgba(255,255,255,.7); }
        .cdot.obj::before {
          content: ""; position: absolute; inset: -1px; border-radius: 50%; border: 2px solid rgba(255,255,255,.6);
          animation: rphalo 2.2s ease-out infinite; pointer-events: none;
        }
        /* veszélyt jelző hang (füstjelző, tűzjelző, üvegtörés): piros, mint a szobajelölő riasztása */
        .cdot.alarm { border-color: rgba(var(--d-crit), .9); color: #fff; box-shadow: 0 0 14px rgba(var(--d-crit), .6); }
        .cdot.alarm::before {
          content: ""; position: absolute; inset: -1px; border-radius: 50%; border: 2px solid rgba(var(--d-crit), .9);
          animation: rphalo 1.8s ease-out infinite; pointer-events: none;
        }
        @media (prefers-reduced-motion: reduce) { .cdot.person::before, .cdot.obj::before, .cdot.alarm::before { animation: none; } }
        .cdot.sel { border: 2px solid var(--c-accent); outline: 3px solid rgba(var(--rgb-accent), .3); outline-offset: 1px; }
        .cdot .lbl {
          position: absolute; left: calc(100% + 6px); top: 50%; transform: translateY(-50%); white-space: nowrap; display: none;
          align-items: center; gap: 3px; font-size: var(--fs-xs); font-weight: 500; --mdc-icon-size: 13px;
          color: #fff; pointer-events: none;
         border: 0; border-radius: var(--d-r-pill); padding: 4px 10px; background: rgba(12,15,20,.66); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); }
        .cdot.person .lbl {  box-shadow: inset 0 0 0 1px rgba(var(--rgb-pers), .55); }
        .cdot .lbl ha-icon { color: var(--c-accent); }
        .cdot.person .lbl, .cdot.obj .lbl, .cdot.alarm .lbl { display: flex; }
        .cdot.alarm .lbl { box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .8); }
        .cdot.alarm .lbl ha-icon { color: rgb(var(--d-crit)); }
        .cdot.obj .lbl ha-icon { color: rgba(255,255,255,.85); }
        .cdot.person.tst .lbl, .cdot.alarm.tst .lbl { display: none; }
        .cdot.lft .lbl { left: auto; right: calc(100% + 6px); }
        /* előnézet hosszú nyomásra: pillanatkép a jelölő fölött, elengedéskor eltűnik */
        .cprev {
          position: absolute; z-index: 4; width: min(340px, 45vw); transform: translate(-50%, calc(-100% - 22px));
          box-sizing: border-box; pointer-events: none; animation: cpin .18s ease-out;
          background: var(--pop-bg); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--line);
         padding: 8px; border-radius: 22px; box-shadow: var(--d-hl), 0 14px 36px rgba(0,0,0,.4); }
        @keyframes cpin { from { opacity: 0; transform: translate(-50%, calc(-100% - 14px)); } }
        .cprev .img { aspect-ratio: 16 / 9; overflow: hidden; background: #121417; display: grid; place-items: center;
          color: rgba(255,255,255,.12); --mdc-icon-size: 28px;  border-radius: 14px; }
        .cprev .img > * { width: 100%; height: 100%; --ha-card-border-radius: 0; }
        .cprev .cap { display: flex; justify-content: space-between; gap: 8px; color: var(--txt-2); white-space: nowrap;  font-size: 13px; padding: 7px 6px 2px; }
        .cprev .cap b { color: var(--primary-text-color, #fff);  font-weight: 600; }
        /* --ax: a pötty helye az előnézeten belül (a képernyő szélén az előnézet beljebb tolódik, a nyíl a pöttyre mutat) */
        .cprev::after { content: ""; position: absolute; left: var(--ax, 50%); bottom: -7px; width: 12px; height: 12px; transform: translateX(-50%) rotate(45deg);
          border-right: 1px solid var(--line); border-bottom: 1px solid var(--line);  background: rgba(17,20,27,.8); border-color: var(--d-line); }
        /* személyészlelés értesítése a kamerája fölött (ha a kamera ezen a szinten van) */
        .camt.anch { right: auto; transition: left .35s ease, bottom .35s ease, width .35s ease; } /* szélesség: camera-alerts.js anchor (a kamerakép méretéhez); több értesítésnél átúszik a másik kamerához */
        /* a kamera ikonjából nő ki, és oda húzódik vissza (mint a szobák ablaka); --ax: az ikon helye az értesítésen belül */
        .camt.anch .ctst { transform-origin: var(--ax, 50%) calc(100% + 12px + var(--cp-size) / 2); animation: ctpop .4s cubic-bezier(.2,.9,.3,1.12); }
        .camt.anch .ctst.out { transform: scale(.12); opacity: 0; transition: transform .3s cubic-bezier(.4,0,1,1), opacity .3s; }
        .camt.anch .ctst:not(.cur):not(.out) { transform: scale(.92); }
        @keyframes ctpop { from { transform: scale(.12); opacity: 0; } 60% { opacity: 1; } to { transform: none; opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .camt.anch .ctst { animation: none; } }
        /* a kamera felé mutató kis nyíl (::after) nincs – az értesítés a kamera ikonjából nő ki enélkül is */
        .pop.campop { width: min(336px, calc((100% - 12px) * .8)); /* 20 %-kal kisebb (420 → 336) */
          transition: width .35s cubic-bezier(.4,0,.2,1), left .35s cubic-bezier(.4,0,.2,1), top .35s cubic-bezier(.4,0,.2,1); }
        .pop.campop .slot.cam { transition: aspect-ratio .35s cubic-bezier(.4,0,.2,1); }`;
