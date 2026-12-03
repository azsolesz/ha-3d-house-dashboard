// Kinézet: Riasztó és élesítő ablak.
export const LOOK_ALARM_CSS = `
      /* ---- Riasztó: az állapot a csempe teljes felületén – színezett kitöltés + gyűrű, ragyogás nélkül (a színek jelentése a régi: Távol arany,
         Éjszaka kék, élesedés / belépés sárga, riasztás piros). Az élesített csempe „lélegzése” az élesítés után néhányszor fut le, utána áll
         (nyugalomban semmi nem mozog); a visszaszámlálás sávja, a fénycsík, a szikrák, a hullámgyűrűk a régiek ---- */
      .db.alarm.on::after { inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px rgba(var(--ac), .75); animation-iteration-count: 6; }
      .db.alarm.arming .ap, .db.alarm.pend .ap { background: rgba(var(--d-warn), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .38); }
      /* („A”): a mód-címke az ikon jobb felső sarkában (mint a Bevásárlás jelvénye) – a mód színével telt kapszula, sötét felirat élesedés közben a figyelmeztetés színével. Üresen nem látszik */
      .db.alarm .md:empty { display: none; }
      .db.alarm.arming .md { background: rgb(var(--d-warn)); }
      .fr.narrow .db.alarm .md { top: 2px; left: auto; right: 0; height: 16px; padding: 0 5px; font-size: 9px; line-height: 16px; }
      .db.alarm.trig .ap { background: rgba(var(--d-crit), .5); box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .95); }

      /* ---- élesítő ablak (a PIN-kérő üvegpanelje, benne a két mód): csempék ikonkörrel, keret nélkül ---- */
      .pin.al .al-m button { grid-template-columns: 50px 1fr; padding: 14px 16px 14px 14px; border: 0; border-radius: var(--d-r-block); background: var(--d-surface); }
      .pin.al .al-m button:active { background: rgba(var(--mc), .12); }
      .pin.al .al-m button.house_button_26 { background: rgba(var(--mc), .12); box-shadow: inset 0 0 0 1px rgba(var(--mc), .38); }
      /* („Élő ítélet”, alarm.js _showAlarmArmDialog): a mód neve mellett a kilépési idő kapszulája, alatta az ítélet – pirula: becsukandó (borostyán) / kimaradó (a mód színe) – vagy egy rövid sor; a fejlécben a nyitott ajtók / ablakok, ill. „Minden ajtó és ablak zárva”, a nem elérhetők külön. Új mozgás nincs (a frissülő pirula a közös pop()-pal). A jelentést az ikon és az ige hordozza, nem csak a szín (a Távol arany köre közel esik a borostyánhoz) */
      .pin.al .al-m button { grid-template-columns: 50px 1fr auto; }
      .pin.al .al-m b { grid-column: 2; grid-row: 1; }
      .pin.al .al-m .tm { grid-column: 3; grid-row: 1; display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: var(--r-pill); background: var(--d-raised);
        color: var(--d-t2); font-size: 12px; font-style: normal; font-variant-numeric: tabular-nums; --mdc-icon-size: 14px; }
      .pin.al .al-m .ad { grid-column: 2 / 4; grid-row: 2; display: flex; flex-wrap: wrap; gap: 4px 6px; align-content: flex-start; }
      .pin.al .al-m .vd { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; box-sizing: border-box; margin-top: 3px; padding: 3px 10px 3px 8px; border-radius: 12px;
        font-size: 13px; line-height: 1.3; font-style: normal; --mdc-icon-size: 16px; }
      .pin.al .al-m .vd ha-icon { flex: none; }
      .pin.al .al-m .vd.bl { background: rgba(var(--d-warn), .14); color: rgb(var(--d-warn)); }
      .pin.al .al-m .vd.sk { background: rgba(var(--mc), .14); color: rgb(var(--mc)); }
      .pin .al-st { display: flex; flex-direction: column; align-items: center; gap: 4px; }
      .pin .pin-h small.ok, .pin .pin-h small.na { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 4px 10px; border-radius: var(--r-pill); --mdc-icon-size: 16px; }
      .pin .pin-h small.ok { background: rgba(var(--d-ok), .14); color: rgb(var(--d-ok)); }
      .pin .pin-h small.na { background: var(--d-raised); color: var(--d-t2); }
`;
