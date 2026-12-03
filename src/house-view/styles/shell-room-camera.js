// A szobára vetített kamerakép és a kijelölt szoba.
export const SHELL_ROOM_CAMERA_CSS = `
        /* kamerakép a szoba alapterületén: a szoba körvonalára vágva (clip-path), a befoglaló téglalapját kitöltve – lásd room-cameras.js place3d */
        .rcam { position: absolute; inset: 0; z-index: 1; pointer-events: none; opacity: 0; transition: opacity .6s; }
        .rcam.on { opacity: .92; }
        .mk.rcon { opacity: 0; pointer-events: none; }
        /* ✕ a szobára vetített kamerakép jobb felső sarkában */
        .rcx { position: absolute; width: 26px; height: 26px; transform: var(--rcx-t, translate(calc(-100% - 6px), 6px)); border-radius: 50%; display: grid; place-items: center;
          cursor: pointer; --mdc-icon-size: 16px; color: #fff;
          -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); opacity: 0; pointer-events: none; transition: opacity .4s, transform .2s; -webkit-tap-highlight-color: transparent;  border: 0; background: rgba(0,0,0,.5); }
        .rcx::after { content: ""; position: absolute; inset: -9px; border-radius: 50%; } /* 44 px érintési felület */
        .rcx.on { opacity: 1; pointer-events: auto; }
        /* a felugró ablakok bezárójának mozgása (összehúzódik, negyedet fordul; common/popup-chrome.js) – a sötét buborék a kép miatt marad */
        .rcx:active { transform: var(--rcx-t, translate(calc(-100% - 6px), 6px)) scale(.88) rotate(90deg); }
        @media (prefers-reduced-motion: reduce) { .rcx { transition: opacity .4s; } .rcx:active { transform: var(--rcx-t, translate(calc(-100% - 6px), 6px)); } }
        .pic .rcam .lv { position: absolute; overflow: hidden; }
        .pic .rcam .lv > * { display: block; width: 100%; height: 100%; --ha-card-border-radius: 0; --ha-card-background: transparent; }
        .pic .rcam.live img { display: none; }
        /* amíg az élőkép nem ad valódi képet, a lejátszója nem látszik (a pillanatkép fölött fekete folt volt) */
        .pic .rcam:not(.live) .lv { opacity: 0; }
        .pic .rcam img { position: absolute; right: auto; bottom: auto; object-fit: cover; filter: saturate(.85); opacity: 1; transition: none; }
        /* (.pic .rcam img: a .pic img alapszabálya – átlátszó, teljes képes réteg – ne vonatkozzon rá) */
        /* kijelölt szoba (nyitott szobaablak): a 3D-ben rejtett (.pic.rot, a kiemelést a motor rajzolja – _roomEffects), de a keret a .dim.on-ból
           tudja, hogy a többi szintet elhalványítsa */
        div.dim { position: absolute; inset: 0; z-index: 1; pointer-events: none; background: rgba(0,0,0,.45);
          opacity: 0; transition: opacity .35s, visibility 0s; }
        div.dim.on { opacity: 1; }
        div.dim:not(.on) { visibility: hidden; transition: opacity .35s, visibility 0s .35s; }

        .ov { position: absolute; inset: 0; z-index: 2; }`;
