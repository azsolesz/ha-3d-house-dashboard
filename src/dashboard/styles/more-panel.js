// A Több panel.
export const MORE_PANEL_CSS = `
      /* Több */
      .more { position: absolute; right: 8px; bottom: 128px; z-index: 5; box-sizing: border-box;
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--line); display: none; }
      .more.on { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .more button { display: flex; align-items: center;
        text-align: left; --mdc-icon-size: 24px; }
      .more button ha-icon { color: #cfd8e3; }
      .more button.house_button_25 ha-icon { color: var(--c-accent); }
      .more hr { grid-column: 1 / -1; width: 100%; border: 0; }
      .more button.house_button_31 { grid-column: 1 / -1; }
      .more button .lk { margin-left: auto; --mdc-icon-size: 16px;  color: var(--d-t3); }
      .more button .ct { min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: var(--r-pill); display: grid; place-items: center;
        font-size: var(--fs-xs);  position: absolute; left: 38px; top: 6px; margin: 0; font-weight: 700; color: #1a1d22; background: var(--c-accent); }
      .more button .ct:empty { display: none; }
      /* páratlan számú felső gombnál az utolsó (a <hr> előtti, ill. az utolsó) kitölti a sort – ne maradjon üres hely mellette */
      .more button:not(.wide):nth-of-type(odd):is(:has(+ hr), :last-child) { grid-column: 1 / -1; }
      .more button.house_button_8 { opacity: .55; } /* Lámpák ki: nem ég lámpa */`;
