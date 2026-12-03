// Kinézet: hő- / páratérkép skála és dokk.
export const LOOK_DOCK_CSS = `
      /* ---- hő- / páratérkép színskálája: sötét üveglapka keret nélkül ---- */

      /* ---- dokk: üvegpanel (halvány vonal + fénycsík), benne vonalak helyett kitöltés ---- */
      /* a szintválasztó lencséje: világos lapka, arany keret nélkül (a mozgása – átúszás, fénycsík, szikrák – a régi) */
      /* a térkép lencséje: a térkép színével színezett lapka + gyűrű (be van kapcsolva) */
      .seg button.house_button_22:active, .seg button[data-v]:not(.on):active { background: var(--d-surface); }
      /* műveleti csempék: lenyomva halvány kitöltés + a meglévő benyomódás; az ikon árnyék nélkül */
      /* amíg a Több panel nyitva van, a „Több” gomb kijelölt (pages.js toggleMore:.on) – a szintválasztó semleges fehér lencséjével */
      .db[data-more].on { background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
      .db .bd { top: 5px; border: 0; background: var(--c-accent); color: #1a1d22; font-weight: 700; -webkit-backdrop-filter: none; backdrop-filter: none; }
      /* Kapu – nyitva / mozog: sárgával színezett csempe + gyűrű, telt ikon; megállt: ugyanez korallal. A mozgás sávja (az állás szerint telik / fogy)
         és a nyomva tartás körbefutó gyűrűje a csempe teljes felületén fut */
      .db.gate.open { background: rgba(var(--d-warn), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .38); }
      .db.gate.open:active { background: rgba(var(--d-warn), .20); }
      .db.gate.stopped.open { background: rgba(var(--d-crit), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .38); }
      .db.gate.stopped.open:active { background: rgba(var(--d-crit), .20); }
      .db.gate .gp, .db.gate .rg { inset: 0; border-radius: inherit; }
      /* Összes redőny: két külön, kitöltött gomb egy kapszulában. A kapszula 56 px magas (a gombok 62 × 48 px – a réginél, 60 × 46-nál nem kisebbek),
         de a sorban a régi 48 px-t foglalja (−4 px margó fent és lent), így a felirat a többi gombéval egy vonalban marad */
      .db.cv .ud { border: 0; background: var(--d-surface); padding: 4px; gap: 4px; height: 56px; margin: -4px 0; overflow: visible; }
      .db.cv .ud button { width: 62px; border-radius: 24px; background: var(--d-raised); transition: transform .12s ease-out; }
      .db.cv .ud button:active { background: var(--d-pressed); transform: scale(.95); }
      /* végálláson a gomb marad, csak a nyíl halvány */
      .db.cv .ud button:disabled { opacity: 1; background: var(--d-surface); }
      .db.cv .ud button:disabled ha-icon { opacity: .3; }
      /* megy: a stop gomb a redőny színével színezve + gyűrű (a lüktető réteg a régi) */
      .db.cv .ud button.house_button_23 { background: rgba(var(--d-cover), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-cover), .38); }
`;
