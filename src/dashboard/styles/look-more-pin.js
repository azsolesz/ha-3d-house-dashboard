// Kinézet: Több panel és PIN-kérő.
export const LOOK_MORE_PIN_CSS = `
      /* ---- Több panel: felugró üveg (sötétebb, sarok 28 px); a gombok csempék – ikon körben (.mi), mellette a felirat (.ml; pages.js) ---- */
      .more { width: 372px; padding: 12px; border-radius: var(--d-r-panel); border-color: var(--d-line); background: var(--d-pop-bg); box-shadow: var(--d-hl), var(--glass-sh); }
      /* a Több panel mozgás közben is elmosott üveg marad (a tömör sötét háttérről a végén üvegre váltás villanásnak látszott; a panel kicsi, egyetlen elem – a.mv itt csak jelzi a mozgást) */
      .more button { position: relative; height: 64px; padding: 0 12px 0 10px; gap: 12px; border: 0; border-radius: var(--d-r-block); background: var(--d-surface);
        font-size: 15px; font-weight: 600; transition: transform .12s ease-out; }
      .more button:active { background: var(--d-pressed); transform: scale(.97); }
      .more button .mi { flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: rgba(var(--d-off), .16); }
      .more button .mi ha-icon { display: flex; width: var(--mdc-icon-size); height: var(--mdc-icon-size); color: #dfe5ec; }
      .more button .ml { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      /* bekapcsolva (Vendég mód): színezett csempe + gyűrű, az ikon köre erősebb, az ikon telt */
      .more button.house_button_25 { background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .38); }
      .more button.house_button_25 .mi { background: rgba(var(--d-accent), .22); }
      .more button.house_button_25 .mi ha-icon { color: var(--c-accent); }
      /* az elválasztó vonal helyett csak térköz */
      .more hr { height: 0; margin: 0; background: none; }
      .more button.house_button_31 { height: 60px; }
      .more button.house_button_31 .mi { width: 40px; height: 40px; }
      /* a számláló jelvény az ikon körének sarkán (arany, sötét szám) */

      /* ---- PIN-kérő: felugró üveg; a billentyűk kitöltött korongok keret nélkül, az üres pötty halvány kitöltés ---- */
      .pin-b { padding: 24px 20px 20px; border-radius: var(--d-r-panel); border-color: var(--d-line); background: var(--d-pop-bg); box-shadow: var(--d-hl), var(--glass-sh); }
      .pin-h b { font-size: 21px; font-weight: 600; }
      .pin-h small { font-size: 13px; color: var(--d-t2); }
      .pin-d i { border: 0; background: var(--d-track); }
      .pin-k button { border: 0; background: var(--d-raised); }
      .pin-k button:active { background: var(--d-pressed); }
      .pin-k button.house_button_6 { background: none; font-size: 15px; color: var(--d-t2); }
      .pin-k button.house_button_6:active { background: var(--d-surface); }
      /* riasztó-sürgősség: a panel gyűrűje belül, ragyogás nélkül (az ikon lüktetése és a hullámgyűrű a régi) */
`;
