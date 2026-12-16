// A Poros a felugró ablakokban: módválasztó, felmosó gombok.
export const SHELL_VACUUM_POPUP_CSS = `
        /* Poros a felugró ablakokban: a szoba „Takarítás” sora és a Poros-ablak (az állapotszín: --vr / --vc) */
        .pop .rp-ico.vc { --c: var(--vc, #7ec4e6); --rgb: var(--vr, 126,196,230); cursor: pointer; }
        .pop .rp-ico.vc.run::before, .pop .rp-ico.vc.run::after { content: ""; position: absolute; inset: 0; border-radius: 50%;
          border: 2px solid rgba(var(--rgb), .55); animation: rphalo 2.6s ease-out infinite; pointer-events: none; }
        .pop .rp-ico.vc.run::after { animation-delay: 1.3s; }
        .pop .rp-cv-mid .s { white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 13px; color: var(--d-t2); font-variant-numeric: tabular-nums; }
        .pop .rp-pill { position: relative; flex: none; height: var(--btn); padding: 0 14px 0 10px; border-radius: calc(var(--btn) / 2); font: inherit;
          font-size: var(--fs-s); font-weight: 500; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; --mdc-icon-size: 18px;
          color: #fff; background: rgba(var(--vr, 140,197,154), .16); border: 1px solid rgba(var(--vr, 140,197,154), .55);
          -webkit-tap-highlight-color: transparent; transition: transform var(--press-t) ease-out, background .2s; }
        .pop .rp-pill::after { content: ""; position: absolute; inset: calc(-1 * var(--btn-hit)); }
        .pop .rp-pill:active { transform: scale(var(--press-scale)); background: var(--press-bg); }
        .pop .rp-pill:disabled { opacity: .35; pointer-events: none; }
        .pop .rp-pill.ok { --vr: 140,197,154; }
        .pop .rp-ctl.c4 { grid-template-columns: repeat(4, 1fr); }
        /* módválasztó: címke + szegmensgombok */
        .pop .vcols, .pop .vcols > div { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
        .pop.vw .vcols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
        .pop .vmd { display: grid; align-items: center; gap: 8px 10px;  grid-template-columns: auto minmax(0, 1fr); }
        .pop .vmd > span { color: var(--txt-2); }
        .pop .vseg { display: flex;  padding: 3px; gap: 3px; border: 0; border-radius: var(--d-r-pill); background: rgba(255,255,255,.07); }
        .pop .vseg button { flex: 1; min-width: 0; border: 0; background: transparent;
          font: inherit; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 6px;
          -webkit-tap-highlight-color: transparent; transition: background .2s, color .2s; }
        /* a módok közös feliratai („Csendes”, „Közepes” – az Eszközök oldaléi) hosszabbak a régieknél („Halk”, „Közép”): a Poros-ablak
           gombjai a felirat szerint osztoznak a soron (egyforma szélesség helyett), és ha a blokk keskeny (telefon, két oszlopos ablak), a sor címe a gombsor
           fölé kerül – így egyik felirat sem csonkul (tableten különben „Csen…” lenne) */
        .pop .rs[data-k="md"] { container-type: inline-size; }
        .pop .vmd .vseg button { flex: 1 1 auto; }
        /* a felmosó indítógombok sora a Mód alján (vacuum-popup.js c.mop_buttons): teljes szélességben, a gombok egyforma szélesek */
        .pop .vmd > .vmb { grid-column: 1 / -1; }
        /* a gomb belseje (ikon a felirat mellett) a Vezérlés sorának .vct szabályaiból */
        @container (max-width: 380px) { .pop .vmd { gap: 4px 0; } .pop .vmd > span:not(:first-child) { margin-top: 6px; } }`;
