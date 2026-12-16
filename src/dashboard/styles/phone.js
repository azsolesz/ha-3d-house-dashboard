// Telefonos (keskeny keret) szabályok.
export const PHONE_CSS = `
      /* keskeny (telefon): nincs infó-oszlop, kisebb fejléc, a dokk feliratok nélkül */
      /* telefonon az óra-blokk saját, olvasható méretekkel (a korábbi 45 %-os kicsinyítés helyett: a dátum 12, a névnap 9 px volt) */
      .fr.narrow .clk { width: auto; }
      /* két sáv – az óra a bal sávba fér (fél szélesség): 72 → 60 px, a dátum 14 → 12 px */
      .fr.narrow .clock .tm { font-size: 60px; letter-spacing: -1px; }
      .fr.narrow .clock .sun { width: 170px; height: 16px; gap: 8px; margin-top: 8px; font-size: 12px; line-height: 16px; }
      .fr.narrow .clock .dt { font-size: 12px; letter-spacing: .1em; margin: 6px -.1em 0 0; }
      .fr.narrow .clock .nn { font-size: 14px; margin-top: 4px; }
      .fr.narrow .hdr { padding: 12px 14px 0; height: 100px; }
      .fr.wide .dock { left: 0; right: 0; margin: 0 auto; width: min(1280px, calc(100% - 16px)); } /* PC – a dokk középre zárva */
      .fr.narrow .dock { left: 8px; right: 8px; bottom: 8px; height: 92px; padding: 0 11px;
        gap: 4px; /* 0 → 4 px, a „Bevásárlás” és az „Összes redőny” ne érjen össze */ } /* itt is 12 px körben */
      .fr.narrow .seg { display: none; }
      .fr.narrow .db { height: 66px; font-size: var(--fs-xs); gap: 2px; --mdc-icon-size: 24px; } .fr.narrow .db > ha-icon, .fr.narrow .db.cv .ud { height: 40px; }
      .fr.narrow .more { left: 8px; right: 8px; bottom: 108px; }
      .fr.narrow .nseg { display: flex; }
      .fr.narrow .pg-h { padding: 14px 12px 10px; } .fr.narrow .pg-h h1 {  font-size: 21px; } .fr.narrow .pg-b { padding: 84px 12px 24px; scroll-padding-top: 84px; }
      .fr.narrow .hac { grid-template-columns: 1fr; }
      .fr.fs .hdr { top: var(--safe-area-top); }
      .fr.fs .clk { top: calc(6px + var(--safe-area-top)); }
      .fr.fs.narrow .dock { bottom: calc(8px + var(--safe-area-bottom)); }
      .fr.fs.narrow .more { bottom: calc(108px + var(--safe-area-bottom)); }
      .fr.fs.narrow .pg-h { padding-top: calc(14px + var(--safe-area-top)); }
      .fr.fs.narrow .pg-b { padding-top: calc(84px + var(--safe-area-top)); scroll-padding-top: calc(84px + var(--safe-area-top)); padding-bottom: calc(24px + var(--safe-area-bottom)); }
      .fr.fs .snack { bottom: calc(140px + var(--safe-area-bottom)); }
      .fr.fs.narrow .snack { bottom: calc(166px + var(--safe-area-bottom)); } /* A jelzés a dokk fölött marad. */
      /* telefonon a szintválasztó egy üvegkapszula, a dokk szegmensválasztójának stílusában (különálló, átlátszó pirulák helyett) */
      .nseg { display: none; position: absolute; left: 8px; right: 8px; bottom: 108px; z-index: 3; width: fit-content; max-width: calc(100% - 16px); margin: 0 auto;
        align-items: center; gap: 2px; padding: 4px; box-sizing: border-box; border-radius: var(--r-pill); background: var(--surf-1);
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--line);  border-color: transparent; box-shadow: var(--d-hl), var(--glass-sh-s); }
      .nseg button { height: 40px; padding: 0 14px; border-radius: var(--r-pill); background: none; font-size: var(--fs-s); font-weight: 500; color: rgba(255,255,255,.82);
        white-space: nowrap; transition: background .2s, color .2s; -webkit-tap-highlight-color: transparent; }
      .nseg button.on { background: rgba(255,255,255,.12); color: #fff; box-shadow: inset 0 0 0 1px rgba(var(--rgb-accent), .55); }
      /* a tableté szerint – ikon + felirat, a kijelölés a csúszó üveglencse (.ind), váltáskor fénycsík, felpattanó ikon, szikrák */
      .nseg button[data-v] { position: relative; z-index: 1; display: flex; align-items: center; gap: 6px; padding: 0 12px; --mdc-icon-size: 18px; }
      .nseg button[data-v].on { background: none; box-shadow: none; }
      .nseg button[data-v].on ha-icon { color: var(--c-accent); }
      .nseg .ind { border-radius: var(--r-pill); }
      /* telefonon négy ikon nem fér ki: csak a kijelölt szint ikonja látszik (a lencsével együtt pattan fel) */
      .nseg button[data-v]:not(.on) ha-icon { display: none; }
      @media (max-width: 359px) { .nseg button[data-v] { padding: 0 9px; } }
      .fr.fs .nseg { bottom: calc(108px + var(--safe-area-bottom)); }
      /* fekvő telefon (alacsony, széles keret – layout.js: LOW_H, LAND_L, LAND_R): a szintválasztó felül középre kerül, a ház a teljes
         magasságot kapja a dokk fölött; az infó-sáv jobbra, a ház mellé (252 px), a chipek balra, az óra alá (180 px); a buborék a dokk fölött, a Több panel jobbra */
      .fr.land .nseg, .fr.fs.land .nseg { top: calc(8px + var(--safe-area-top, 0px)); bottom: auto; }
      .fr.land .info.strip.col { left: calc(100% - 244px) !important; }
      .fr.land .chips { right: auto; width: 180px; }
      .fr.narrow.land .snack, .fr.fs.narrow.land .snack { bottom: calc(108px + var(--safe-area-bottom, 0px)); }
      .fr.narrow.land .more, .fr.fs.narrow.land .more { left: auto; }
      /* a keret óta pontosan képernyőmagas, és nem görgethető – a magas felugró rétegek alacsony keretben (fekvő telefon,
         360–430 px) kilógnának belőle. A PIN-kérő (a Beállításoké és a riasztó belépési PIN-je) fekvő helyzetben két oszlopban: balra a fejléc és a
         pöttyök, jobbra a billentyűzet 60 px-es gombokkal (~300 px magas; a 4 × 72 px-es sorok ~500 px-esek, az alsó sor – Mégse / 0 / ⌫ – a kereten
         kívül esne, a 0-t tartalmazó PIN nem lenne beírható). Telefonon minden ilyen panel legfeljebb a keret magasságú, ami nem fér el, a panelen belül
         görgethető. A Több panel a dokk fölötti helyen belül marad (740 × 360-on másképp a teteje −39 px-en lenne, az első gombsor félig látszana): fekvő
         helyzetben alacsonyabb gombokkal, és ha így sem fér el, görgethető */
      .fr.narrow .pin { grid-template-rows: 100%; }
      .fr.narrow .pin-b { max-height: calc(100% - 8px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
      .fr.narrow .pin-b::-webkit-scrollbar { display: none; }
      .fr.land .pin:not(.al) .pin-b { width: auto; display: grid; grid-template-columns: 210px auto; grid-template-rows: 1fr 1fr; align-items: center; column-gap: 22px; padding: 16px 20px; }
      .fr.land .pin:not(.al) .pin-h { grid-column: 1; grid-row: 1; align-self: end; position: relative; }
      .fr.land .pin:not(.al) .pin-d { grid-column: 1; grid-row: 2; align-self: start; margin: 14px 0 0; }
      .fr.land .pin:not(.al) .pin-k { grid-column: 2; grid-row: 1 / span 2; grid-template-columns: repeat(3, 60px); gap: 10px; }
      .fr.land .pin:not(.al) .pin-k button { width: 60px; height: 60px; }
      .fr.land .pin:not(.al) .pin-k button:not(.fn) { font-size: 24px; }
      .fr.land .pin.alp.urg .pin-h::before { top: 0; } /* a gyűrű a fejléc ikonja körül (a fejléc a viszonyítási alap, nem a panel teteje) */
      .fr.narrow .more { max-height: calc(100% - 116px - var(--safe-area-bottom, 0px) - var(--safe-area-top, 0px)); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none;  width: auto; }
      .fr.narrow .more::-webkit-scrollbar { display: none; }
      .fr.narrow.land .more { padding: 8px; gap: 6px;  width: 372px; }
      .fr.narrow.land .more button {  height: 52px; }
      .fr.narrow.land .more button.wide {  height: 48px; }
      .perf { position: absolute; left: 8px; bottom: 132px; z-index: 9; padding: 6px 10px; background: rgba(0,0,0,.75); color: #9f9;
        font: 12px/1.4 ui-monospace, monospace; white-space: pre; pointer-events: none;  border-radius: var(--d-r-inner); }
      @media (prefers-reduced-motion: reduce) { .snack, .seg button { transition: none; } .hb.crit::after { animation: none; opacity: 1; } .page.on { animation: none; }
        .chip.new, .chip.np.new, .chip .eq i, .chip .tx.run > .mq, .chip.warn .ic, .chip.crit .ic::after { animation: none; } }
      /* a hő / pára ikon kikapcsolva is a saját színében (halványan), hogy látsszon, mire való */
      .seg button.mp:not(.on)[data-m="temp"] { color: rgba(245,167,132,.78); }
      .seg button.mp:not(.on)[data-m="hum"] { color: rgba(165,214,238,.78); }
      .seg .views { display: flex; align-items: center; gap: 2px; }
      /* a 3D Kívül nézetben a bal felső szabad helyen a három kültéri kamera (első nagyban, a másik kettő alatta) */
      .ct3box { position: absolute; z-index: 2; pointer-events: none; opacity: 0; transition: opacity .5s, left .5s cubic-bezier(.4,0,.2,1), top .5s cubic-bezier(.4,0,.2,1), width .5s cubic-bezier(.4,0,.2,1), height .5s cubic-bezier(.4,0,.2,1); }
      .ct3box.on { opacity: 1; pointer-events: auto; }
      .ct3 { position: absolute; overflow: hidden; background: #0c0f14; cursor: pointer;
        transition: left .5s cubic-bezier(.4,0,.2,1), top .5s cubic-bezier(.4,0,.2,1), width .5s cubic-bezier(.4,0,.2,1), height .5s cubic-bezier(.4,0,.2,1);  border: 0; border-radius: var(--d-r-block); box-shadow: 0 8px 24px rgba(0,0,0,.35); }
      .ct3:active { transform: scale(.985); }
      .ct3 .sl { position: absolute; inset: 0; }
      .ct3 .sl > * { display: block; width: 100%; height: 100%; --ha-card-border-radius: 0; --ha-card-background: transparent; }
      .ct3 .lb { position: absolute; left: 10px; bottom: 10px; display: flex; align-items: center; gap: 6px; border-radius: 999px;
        -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); color: #eef1f5; font-size: 13px; --mdc-icon-size: 16px; pointer-events: none;  padding: 5px 11px 5px 8px; background: rgba(14,17,23,.6); font-weight: 600; }
      .ct3 .lb i { width: 7px; height: 7px; border-radius: 50%; }
    `;
