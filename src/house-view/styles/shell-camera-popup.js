// A kameraablak: élőkép, HD / 4K, teljes képernyő, irányítás.
export const SHELL_CAMERA_POPUP_CSS = `
        /* telefonon (keskeny hely) teljes szélesség, kisebb PTZ-rács – különben a rács a ~170 px-es képnél magasabb, és a fejlécre lóg */
        .pop.campop.narrow { width: calc(100% - 12px); }
        .pop.campop.narrow .camview .ptzo { bottom: 56px; padding: 4px; }
        .pop.campop.narrow .camview .ptzo .ptz { grid-template-columns: repeat(3, 34px); grid-template-rows: repeat(3, 34px); gap: 3px; }
        .pop.campop.narrow .camview .ptzo .pb { --mdc-icon-size: 18px; }
        /* telefonon a Napló + HD/4K nem a fejléc közepén lebeg (rácsúszott a kamera nevére), hanem a név után, a ✕ előtt */
        .pop.campop.narrow .hd .hmid { position: static; transform: none; gap: 6px; flex: none; }
        .pop.campop.narrow .hd .ht b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        /* széles helyen: nagy élőkép balra, irányítás jobbra mellette */
        .pop.campop.wide { width: min(780px, calc(100% - 12px)); }
        .pop.campop.wide .camrow { display: flex; gap: 8px; align-items: stretch; }
        .pop .sec.camview { min-width: 0; padding: 0; }
        .pop .camview .slot.cam { border-radius: var(--r-tile); display: block; position: relative; }
        /* pillanatkép az élőkép fölött, amíg az el nem indul */
        .pop .camview .slot.cam > img.camprev { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
        /* képminőség-váltó az élőkép jobb felső sarkában: HD | 4K, a kiválasztott kiemelve */
        .pop .camview .hq {
          position: absolute; top: 10px; right: 10px; z-index: 2; display: flex; padding: 2px; gap: 2px;
          background: rgba(0,0,0,.45); backdrop-filter: blur(10px); user-select: none;
        }
        .pop .camview .hq span {
          padding: 3px 9px; border-radius: var(--r-pill); cursor: pointer; font-size: var(--fs-xs); font-weight: 700; letter-spacing: .5px;
          color: rgba(255,255,255,.85); transition: background .2s, color .2s; -webkit-tap-highlight-color: transparent;
        }
        .pop .camview .hq span.on { background: rgba(230,194,122,.9); color: #2a2213; cursor: default; }
        /* teljes képernyő gomb az élőkép bal felső sarkában */
        .pop .camview .fsb {
          position: absolute; top: 10px; left: 10px; z-index: 2;
          display: grid; place-items: center; cursor: pointer; --mdc-icon-size: 20px; color: #eee;
          backdrop-filter: blur(10px);
          -webkit-tap-highlight-color: transparent;
         width: 36px; height: 36px; border: 0; border-radius: 50%; background: rgba(0,0,0,.45); -webkit-backdrop-filter: blur(10px); }
        .pop .camview .fsb:active { transform: scale(.92); }
        /* 34 helyett 44 px-es érintési felület (az ::after a keret belső élétől számít; a gomb a kép sarkától 10 px-re van, a felület
           a képen belül marad) */
        .pop .camview .fsb::after { content: ""; position: absolute; inset: -6px; border-radius: var(--r-inner); }
        .pop.campop.wide .camrow .camview { flex: 1; align-self: center; }
        .pop.campop:not(.wide) .camrow { display: flex; flex-direction: column; gap: 8px; }
        /* irányítás a kép jobb alsó sarkában, üveglapon; összecsukva csak a sarokgomb látszik, a többi cella a sarokba húzódik */
        /* a kamera-ablak vezérlői egy helyen, a kép jobb alsó sarkában, kis üveglapon (ikon-gombok) */
        .pop .camview .cctl { position: absolute; right: 8px; bottom: 8px; z-index: 3; display: flex; align-items: center;
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);  padding: 5px; gap: 5px; border: 0; border-radius: var(--d-r-pill); background: rgba(0,0,0,.45); }
        .pop .camview .cctl .ccb { position: relative; width: 40px; height: 40px; padding: 0; display: grid; place-items: center; color: #eee;
          cursor: pointer; --mdc-icon-size: 20px; -webkit-tap-highlight-color: transparent;
          transition: background .2s, border-color .2s, transform .1s, color .2s;  border: 0; border-radius: 50%; background: rgba(255,255,255,.1); }
        .pop .camview .cctl .ccb ha-icon { display: flex; line-height: 0; }
        .pop .camview .cctl .ccb:active { transform: scale(.94); }
        .pop .camview .cctl .ccb.on { color: #fff; }
        .pop .camview .cctl .ccb.tlk.on::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; border: 2px solid rgba(239,107,94,.9); animation: rphalo 1.4s ease-out infinite; }
        .pop .camview .cctl .ccb[disabled] { opacity: .35; pointer-events: none; }
        /* reflektor + sziréna egy külön gomb mögött; nyitva a két gomb a sorban jelenik meg, a sziréna piros */
        .cx { display: contents; } .cx .cxt { display: none; } .cx.on .cxt { display: contents; }
        .cx.on .cxt .ccb { animation: cxin .22s cubic-bezier(.2,.8,.3,1) backwards; } .cx.on .cxt .ccb + .ccb { animation-delay: .05s; }
        @keyframes cxin { from { opacity: 0; transform: scale(.6); } }
        .pop .camview .cctl .ccb.cxb.act:not(.on)::after { content: ""; position: absolute; right: 5px; top: 5px; width: 7px; height: 7px; border-radius: 50%; background: #e6c27a; }
        .pop .camview .cctl .ccb.srn { color: #f59a8f; }
        .pop .camview .cctl .ccb.srn.on { color: #fff; }
        @media (prefers-reduced-motion: reduce) { .cx.on .cxt .ccb { animation: none; } }
        /* a fejléc közepén: Napló + HD / 4K */
        .pop.campop .hd { position: relative; }
        .pop.campop .hd .hmid { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; align-items: center; gap: 10px; }
        .pop.campop .hd .lgb2 { display: flex; align-items: center; gap: 6px; cursor: pointer;
          font: inherit; --mdc-icon-size: 18px;
          -webkit-tap-highlight-color: transparent; transition: background .2s, transform .1s;  height: 36px; padding: 0 14px 0 11px; border: 0; border-radius: var(--d-r-pill); background: var(--d-raised); font-size: 13px; font-weight: 500; color: #fff; }
        .pop.campop .hd .lgb2 ha-icon { display: flex; line-height: 0; }
        .pop.campop .hd .lgb2:active { transform: scale(.95);  background: var(--d-pressed); }
        .pop.campop:not(.wide) .hd .lgb2 span { display: none; } .pop.campop:not(.wide) .hd .lgb2 {  padding: 0 10px; }
        .pop.campop .hd .hq { display: flex; box-sizing: border-box; align-items: center; /* a rés a .pop .seg-é (3 px – a lencse ehhez számol) */
          user-select: none;  height: 36px; padding: 3px; border: 0; border-radius: var(--d-r-pill); background: rgba(255,255,255,.07); }
        .pop.campop .hd .hq span { border-radius: var(--r-pill); cursor: pointer; letter-spacing: .5px;
          transition: background .2s, color .2s; -webkit-tap-highlight-color: transparent; }
        .pop.campop .hd .hq span.on { cursor: default;  background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); color: #fff; font-weight: 700; }
        /* a falitableten legalább 44 px-es érintési felület (a látvány nem változik): a HD / 4K felfelé-lefelé a fejléc
           magasságáig, kifelé (a két gomb közös oldalán nem) 6 px-szel bővül, a Napló gomb 32 helyett 44 px magas */
        .pop.campop .hd .hq span::after { content: ""; position: absolute; inset: -11px -1px; }
        .pop.campop .hd .hq span:first-child::after { left: -6px; }
        .pop.campop .hd .hq span:last-child::after { right: -6px; }
        .pop.campop .hd .lgb2::after { content: ""; position: absolute; inset: -7px -1px; }
        .pop.campop:not(.wide) .cctl .ccb { width: 36px; height: 36px; --mdc-icon-size: 18px; }
        @media (prefers-reduced-motion: reduce) { .pop .camview .cctl .ccb.tlk.on::before { animation: none; } }
        /* irányítás a gombcsoport fölött, jobbra; az Irányítás gomb nyitja / csukja (az állapot megmarad) */
        .pop .camview .ptzo { position: absolute; right: 8px; bottom: 60px; z-index: 2; padding: 5px; }
        .pop .camview .ptzo::before { content: ""; position: absolute; inset: 0;
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
          transform-origin: 100% 100%; transition: opacity .2s, transform .28s cubic-bezier(.2,.9,.3,1.1);  border: 0; border-radius: 24px; background: rgba(0,0,0,.45); }
        .pop .camview .ptzo .ptz { position: relative; grid-template-columns: repeat(3, 40px); grid-template-rows: repeat(3, 40px);
          gap: 4px; } /* 34 → 40 px (érintési cél) */
        .pop .camview .ptzo .pb { --mdc-icon-size: 20px;
          transition: background .2s, border-color .2s, opacity .2s, transform .28s cubic-bezier(.2,.9,.3,1.1); }
        .pop .camview .ptzo:not(.on) { pointer-events: none; }
        .pop .camview .ptzo:not(.on)::before { opacity: 0; transform: scale(.3); }
        .pop .camview .ptzo:not(.on) .ptz > * { opacity: 0; transform: translate(14px, 14px) scale(.4); pointer-events: none; }
        .pop .ptz { display: grid; grid-template-columns: repeat(3, 46px); grid-template-rows: repeat(3, 40px); gap: 6px; justify-content: center; }
        .pop .pb {
          display: grid; place-items: center; cursor: pointer; --mdc-icon-size: 22px; touch-action: none;
          color: #fff; user-select: none;
          transition: background .2s, border-color .2s, transform .1s; -webkit-tap-highlight-color: transparent;
        }
        .pop .pb.hold, .pop .pb:active { transform: scale(.94); }
        .pop .pb.home { color: #f0dcae; }
        .pop .pb.off { visibility: hidden; }
        .pop .b.ro { cursor: default; opacity: .75; }
        .pop .b.on { background: rgba(240,198,116,.22); border-color: rgba(240,198,116,.6); color: #f5d48f; }
        .pop .b.heat { color: #f08a5d; border-color: rgba(240,138,93,.45); }
        .pop .b.heat.act { background: rgba(240,138,93,.22); }
        .pop .b.cool { color: #6fa8dc; border-color: rgba(111,168,220,.45); }
        .pop .b.cool.act { background: rgba(111,168,220,.22); }
        .pop .b.off { color: #9aa3ad; }`;
