// A teljes képernyős kamerakép alapja: gombok, kép, minőség-váltó.
export const FULLSCREEN_BASE_CSS = `
        .fs { position: fixed; inset: 0; z-index: 10000; background: #000; /* teljesen fekete –.94-nél a dashboard (óra, ház) átütött a kép körül */ display: grid; place-items: center;
          animation: fsin .25s ease-out;
          /* nagyobb gombok: telefonon 52, tableten / PC-n 64 px */
          --fb: clamp(52px, calc(4vmin + 26px), 64px); --fr: calc(var(--fb) * .28); /* a gombok sarka (a kameraablak arányai: 40 px-es gombon 12 px) */ }
        @keyframes fsin { from { opacity: 0; } to { opacity: 1; } }
        .v { position: relative; width: min(100vw, calc(100vh * 16 / 9)); aspect-ratio: 16 / 9; overflow: hidden; }
        .v > * { display: block; width: 100%; height: 100%;
          --ha-card-border-radius: 0; --ha-card-background: transparent; --ha-card-border-width: 0; }
        /* a vezérlők (Hang, Beszéd, HD/4K) egy csoportban jobbra lent; az X jobbra fent, az állapot fent középen */
        .top { position: absolute; left: calc(14px + env(safe-area-inset-left, 0px)); right: calc(14px + env(safe-area-inset-right, 0px)); top: calc(14px + env(safe-area-inset-top, 0px)); /* iPhone – az óra / akku sávja (safe area) alá ne lógjon */ z-index: 1; display: flex; align-items: center; justify-content: center; gap: 12px; pointer-events: none; }
        .top > * { pointer-events: auto; }
        .top .x { position: absolute; left: 0; top: 0; } /* bal fent – ugyanott, ahol a kameraablakban a teljes képernyő gombja van */
        /* ugyanaz a dizájn, mint a kameraablakban: a vezérlők egy sötét üveglapon, lekerekített négyzet gombokkal; az irányítás is üveglapon; az X és a HD / 4K külön üveg-lekerekített téglalap. Korábban: minden vezérlő azonos méretű üveg kör (X, Hang, Beszéd, Reflektor / sziréna, Irányítás, a PTZ nyilai), a HD / 4K ugyanilyen magas pirula; a csoportok alatt nincs külön lap */
        .cbar { position: absolute; right: calc(18px + env(safe-area-inset-right, 0px)); bottom: calc(18px + env(safe-area-inset-bottom, 0px)); z-index: 1; }
        .cx { display: contents; } .cx .cxt { display: none; } .cx.on .cxt { display: contents; }
        .cx.on .cxt .ccb { animation: cxin .22s cubic-bezier(.2,.8,.3,1) backwards; } .cx.on .cxt .ccb + .ccb { animation-delay: .05s; }
        @keyframes cxin { from { opacity: 0; transform: scale(.6); } }
        @media (prefers-reduced-motion: reduce) { .cx.on .cxt .ccb { animation: none; } }
        .top .hq { height: var(--fb); box-sizing: border-box; align-items: center; }
        .x, .hq, .cbar, .pad { box-sizing: border-box;
          -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);  border: 0; background: rgba(0,0,0,.45); }
        .x, .hq, .ccb, .pb { box-sizing: border-box; color: #eee; -webkit-tap-highlight-color: transparent; user-select: none; }
        .ccb, .pb {  border: 0; border-radius: 50%; background: rgba(255,255,255,.1); }
        .cbar, .pad { padding: 6px; }
        .x, .ccb, .pb { width: var(--fb); height: var(--fb); padding: 0; margin: 0; display: grid; place-items: center; cursor: pointer; --mdc-icon-size: calc(var(--fb) * .5); font: inherit;
          transition: background .2s, border-color .2s, transform .1s; }
        .x ha-icon, .ccb ha-icon, .pb ha-icon { display: flex; line-height: 0;  width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
        .x { margin-left: auto;  border-radius: 50%; }
        .hq { display: flex; padding: 4px; gap: 4px; }
        .hq span { display: grid; place-items: center; height: 100%; box-sizing: border-box; padding: 0 calc(var(--fb) * .32); border-radius: 999px; cursor: pointer; font: 700 calc(var(--fb) * .29)/1 sans-serif; letter-spacing: .5px;
          color: rgba(255,255,255,.85); }
        .hq span.on { cursor: default; }`;
