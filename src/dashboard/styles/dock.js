// Dokk: szintválasztó, térkép, műveleti csempék, kapu, redőny.
export const DOCK_CSS = `
      /* hő- / páratérkép színskálája a dokk fölött */
      .legend { position: absolute; left: 50%; transform: translateX(-50%); z-index: 3; display: none; align-items: center; gap: 8px;
        font-size: var(--fs-xs); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); pointer-events: none;  padding: 8px 14px 18px; border: 0; border-radius: var(--d-r-inner); background: var(--d-pop-bg); box-shadow: var(--d-hl), var(--glass-sh-s); font-weight: 500; color: var(--d-t2); }
      .legend.on { display: flex; }
      .legend .sc { position: relative; width: 220px; height: 6px; border-radius: 3px; }
      .legend .tk { position: absolute; transform: translateX(-50%); font-size: var(--fs-xs);  top: 11px; color: var(--d-t3); }
      /* dokk */
      .dock { position: absolute; left: 8px; right: 8px; bottom: 8px;
        height: 108px; /* alul is 8 px (mint oldalt), a teteje marad – vastagabb lett */ z-index: 3; display: flex; align-items: center; gap: 4px;
        padding: 0 11px;
        box-sizing: border-box; border-radius: 40px; /* 28 → 40 px, a magasabb dokkhoz;
          benne minden 12 px-re a kerettől (1 keret + 11), a sarkok koncentrikusak: 40 − 12 = 28 */ background: var(--surf-1);
          -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--line);  border-color: var(--d-line);
          box-shadow: var(--d-hl), var(--glass-sh); }
      .seg { display: flex; align-items: center; height: 82px; padding: 6px; gap: 2px; box-sizing: border-box;
        border-radius: 28px; /* 108 − 2 × 12 − 2 keret; sarok 40 − 12 */ margin-right: 6px; flex: none; }
      .seg button { display: flex; align-items: center; gap: 8px; height: 70px; padding: 0 16px; border-radius: 22px; /* 28 − 6 */ font-size: 15px; font-weight: 500; color: var(--txt-2); --mdc-icon-size: 24px;
        transition: background .25s, color .25s; }
      .seg button.on { background: rgba(255,255,255,.12); color: #fff; box-shadow: inset 0 0 0 1px rgba(var(--rgb-accent), .55); }
      .seg button.on:not(.mp) ha-icon { color: var(--c-accent); }
      /* a szint kijelölése egy csúszó üveglencse (.ind) – váltáskor megnyúlik, rugózva átúszik, fénycsík fut rajta, az ikon felpattan, szikrák */
      .seg button[data-v] { position: relative; z-index: 1; }
      .seg button[data-v].on { background: none; box-shadow: none; }
      .seg .ind, .nseg .ind { position: absolute; top: 6px; left: 0; width: 0; height: 70px; border-radius: 22px; z-index: 0; pointer-events: none; overflow: hidden;
         background: linear-gradient(180deg, rgba(255,255,255,.17), rgba(255,255,255,.10)); box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 4px 14px rgba(0,0,0,.25); }
      .seg .ind .sh, .nseg .ind .sh, .seg .mind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), rgba(var(--rgb-accent), .25), transparent); }
      .seg .spk, .nseg .spk { position: absolute; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; z-index: 2; pointer-events: none;
        background: var(--c-accent); box-shadow: 0 0 6px rgba(var(--rgb-accent), .9); }
      .seg .sep { width: 1px; height: 36px; margin: 0 4px;  background: rgba(255,255,255,.12); }
      .seg button:not(.on) { color: rgba(255,255,255,.82); }
      /* hő- és páratérkép egymás alatt (2 × 34 px a 70 px-es sávban), keskenyebb szintválasztó */
      .seg .mps { display: flex; flex-direction: column; gap: 2px; }
      .seg button.mp { width: 56px; height: 34px; padding: 0; justify-content: center; border-radius: 17px; --mdc-icon-size: 22px; }
      .seg button.mp.on[data-m="temp"] { color: #f5a784; }
      .seg button.mp.on[data-m="hum"] { color: #a5d6ee; }
      .seg .mps.na button.mp { opacity: .38; } /* a Kívül nézetben a hő- / páratérkép nem elérhető (koppintásra tájékoztat) */
      /* a hő- / páratérkép kijelölése is üveglencse (.mind), a szintválasztóéhoz hasonlóan – a saját színével (hő: narancs, pára: kék);
         bekapcsoláskor felpattan, váltáskor megnyúlva átúszik és átszíneződik, kikapcsoláskor összehúzódik; fénycsík, ikon-pattanás, szikrák */
      .seg .mps { position: relative; }
      .seg button.mp { position: relative; z-index: 1; background: none; box-shadow: none; }
      .seg .mind { position: absolute; left: 0; top: 0; width: 56px; height: 34px; border-radius: 17px; z-index: 0; pointer-events: none; overflow: hidden; opacity: 0;
        --mc: 240,138,93;
        }
      .seg .mind.on { opacity: 1; }
      .seg .mind { transform-origin: 50% 0; will-change: transform, opacity;  background: rgba(var(--mc), .16); box-shadow: inset 0 0 0 1px rgba(var(--mc), .38); }
      .seg .mind[data-m="hum"] { --mc: 126,196,230; }
      /* a függőleges vonal (.seg::after) nincs; a csoport után csak a dokk közös 4 px-es
         térköze marad (mint a műveleti gombok között) */
      .seg { position: relative; margin-right: 0;  background: var(--d-surface); }
      /* minden műveleti csempe ugyanaz a rács: 36 px-es ikonsáv + egysoros felirat → az ikonok és a feliratok egy vonalban */
      .db { position: relative; flex: 1; min-width: 0; height: 82px;
        border-radius: 28px; /* mint a szintválasztó (12 px-re a kerettől, koncentrikus) */ display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 6px;
        font-size: var(--fs-s); font-weight: 500; color: rgba(255,255,255,.88); text-shadow: 0 1px 3px rgba(0,0,0,.45); --mdc-icon-size: 30px; transition: background .2s, transform .12s; }
      .db > ha-icon { height: 48px; display: flex; align-items: center;
        justify-content: center; } /* 36 → 44 px (az ikonsor és a redőny-gombok érintési célja) */
      .db:active { transform: scale(.97);  background: var(--d-raised); }
      .db ha-icon { color: #fff;  filter: none; }
      .db .lb { max-width: 100%; padding: 0 4px; box-sizing: border-box; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .db.gate.open .lb { color: var(--c-warn); }
      .db.idle { opacity: .45; } /* Lámpák ki: nem ég lámpa – koppintható marad (a csoport-kikapcsolás így is lefut) */
      /* mint az értesítés-chip jelvénye (sötét üveg, vékony világos keret, sárga szám), a helye az ikon jobb felső sarka */
      .db .bd { position: absolute; left: calc(50% + 6px); min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: var(--r-pill);
        display: grid; place-items: center; font-size: var(--fs-xs); line-height: 1;
        text-shadow: none; } /* a dokk üvegéhez illő, fehér szám */
      .db .bd:empty { display: none; }
      .db.gate.open ha-icon { color: var(--c-warn); }
      .db.gate .rg { position: absolute; border: 2px solid var(--c-accent); clip-path: inset(0 100% 0 0); opacity: 0; }
      .db.gate { touch-action: none; } /* a nyomva tartást ne szakítsa meg a böngésző görgetése / hosszú érintése (pointercancel → nincs tipp, nincs nyitás) */
      .db.gate.hold .rg { opacity: 1; clip-path: inset(0 0 0 0); transition: clip-path 1s linear; }
      .db.gate.moving.hold .rg { opacity: 0; transition: none; } /* mozgó kapunál a koppintás megállít – nincs nyomva tartás-gyűrű */
      /* mozgó kapu – halvány sárga sáv a valódi állás szerint (nyitásnál telik, záródásnál fogy), finoman lüktet.
         a sáv a kapumodellből 5×/mp kap új értéket (common/gate.js GateLive) – élő modellnél (.live) az átmenet ehhez
         igazodik, így a sáv egyenletesen, késés nélkül halad */
      .db.gate > ha-icon, .db.gate .lb { position: relative; z-index: 1; }
      .db.gate .gp { position: absolute; overflow: hidden; opacity: 0; transition: opacity .4s; pointer-events: none; }
      .db.gate .gp::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: var(--gp, 100%);
        border-right: 2px solid rgba(var(--gc, 240,198,116), .7); transition: width 1.2s linear, background .4s, border-color .4s;  background: rgba(var(--gc, 242,184,75), .20); border-right-color: rgba(var(--gc, 242,184,75), .6); }
      .db.gate.live .gp::before { transition: width .2s linear, background .4s, border-color .4s; }
        /* csak élő modellnél rövid (tartalék / kamera módban az 1,2 mp-es siklás) */
      .db.gate.moving .gp { opacity: 1; animation: gpul 1.6s ease-in-out infinite; }
      /* megállt kapu – ugyanaz a sáv az állásnál, de korall színnel és állva (nem lüktet); az ikon és a felirat is korall */
      .db.gate.stopped { --gc: 239,107,94; }
      .db.gate.stopped .gp { opacity: 1; }
      .db.gate.stopped.open ha-icon, .db.gate.stopped.open .lb { color: var(--c-crit); }
      /* az állás (%) kapszulában az ikon jobb felső sarkában – mint a Riasztó mód-címkéje; mozgás közben sárga, megállva korall */
      .db.gate .pc { position: absolute; z-index: 2; top: 5px; left: calc(50% + 4px); height: 18px; padding: 0 6px; border-radius: 9px; font: 700 10px/18px var(--house-font);
        letter-spacing: .02em; white-space: nowrap; font-variant-numeric: tabular-nums; color: #14181d; background: rgb(var(--d-warn)); box-shadow: 0 1px 3px rgba(0,0,0,.35); text-shadow: none; pointer-events: none; }
      .db.gate.stopped .pc { background: rgb(var(--d-crit)); }
      .db.gate .pc:empty { display: none; }
      .fr.narrow .db.gate .pc { top: 2px; left: auto; right: 0; height: 16px; padding: 0 5px; font-size: 9px; line-height: 16px; }
      @keyframes gpul { 50% { opacity: .55; } }
      @media (prefers-reduced-motion: reduce) { .db.gate.moving .gp { animation: none; } }
      .db.cv { flex: 1.5; }
      /* redőny: egyetlen osztott kapszula (▲ | ▼), az ikonsáv magasságában */
      .db.cv .ud { display: flex;
        box-sizing: border-box; /* a keret ne tolja lejjebb a feliratot (a többi gombéval egy vonalban) */ border-radius: var(--r-pill); }
      .db.cv .ud button { height: 100%; display: grid; place-items: center; --mdc-icon-size: 24px; }
      /* keskeny dokkban (800 px-es álló tablet, 360 px-es telefon) a kapszula legfeljebb a csempe szélessége, a két gomb a felét-felét
         kapja (a 2 × 60 / 2 × 44 px-es kapszula különben kilógna a csempéből, a szomszédos jelvényekre). A feliratok egysorosak (.lb, ami nem fér ki: …); ha az „Összes redőny” nem fér ki, „Redőnyök”,
         ha a „Bevásárlás”, „Lista” (konténer-lekérdezés a csempe szélességére; a küszöb a felirat szélessége az Inter betűvel: 14 px-en 99,6 / 73,2,
         telefonon, 12 px-en 85,4 / 62,7 px – a Bevásárlás a 390 / 375 px-es telefonon 1–2 px-szel a résbe lóghat) */
      .db.cv, .db[data-act="shopping"] { container-type: inline-size; }
      .db.cv .ud { max-width: 100%; }
      .db.cv .ud button { min-width: 0; }
      .db .lb { padding: 0 2px; } /* 4 → 2 px: 800 px-en az „Éjszaka” is kifér */
      .db .lb .s { display: none; }
      .db.cv .lb { padding: 0; }
      .db[data-act="shopping"] .lb { padding: 0; max-width: none; overflow: visible; text-overflow: clip; }
      @container (max-width: 99.5px) { .fr:not(.narrow) .db.cv .lb .f { display: none; } .fr:not(.narrow) .db.cv .lb .s { display: inline; } }
      @container (max-width: 85.3px) { .fr.narrow .db.cv .lb .f { display: none; } .fr.narrow .db.cv .lb .s { display: inline; } }
      @container (max-width: 70px) { .fr:not(.narrow) .db[data-act="shopping"] .lb .f { display: none; } .fr:not(.narrow) .db[data-act="shopping"] .lb .s { display: inline; } }
      @container (max-width: 57px) { .fr.narrow .db[data-act="shopping"] .lb .f { display: none; } .fr.narrow .db[data-act="shopping"] .lb .s { display: inline; } }
      .db.cv .ud button + button {  border-left: 0; }
      .db.cv .ud button ha-icon { color: #fff; }
      .db.cv .ud button:disabled { pointer-events: none; }
      /* mozgó redőnyök – a stop gomb ezüst, finoman lüktető alapot kap
         a stop a menetiránnyal ellentétes gombon van, a menetirány gombjának nyila úszik az irányba */
      /* a lüktető alap a gomb álló alapja fölötti réteg átlátszósága (nem háttér-animáció) */
      .db.cv .ud button.mv { position: relative; }
      .db.cv .ud button.mv::before { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; animation: cvmv 1.6s ease-in-out infinite;  background: rgba(var(--d-cover), .16); }
      .db.cv .ud [data-cv="open"].go > ha-icon { animation: nuArU 1.1s ease-in-out infinite; }
      .db.cv .ud [data-cv="close"].go > ha-icon { animation: nuArD 1.1s ease-in-out infinite; }
      @keyframes nuArU { 0%, 100% { transform: translateY(2px); opacity: .4; } 50% { transform: translateY(-2px); opacity: 1; } }
      @keyframes nuArD { 0%, 100% { transform: translateY(-2px); opacity: .4; } 50% { transform: translateY(2px); opacity: 1; } }
      @keyframes cvmv { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
      /* a tiltás a nyilaknál ugyanazzal a szelektorral (0-5-1), mint az animációjuk – a „button.go > ha-icon” (0-4-2) gyengébb
         lenne, és csökkentett mozgásnál is mozogna az Összes redőny nyila */
      @media (prefers-reduced-motion: reduce) { .db.cv .ud button.mv::before, .db.cv .ud [data-cv="open"].go > ha-icon, .db.cv .ud [data-cv="close"].go > ha-icon { animation: none; } .db.cv .ud button.mv::before { display: none; } }`;
