// Infó-oszlop (időjárás, naptár), zene-chip, futószöveg.
export const INFO_COLUMN_CSS = `
      /* infó-oszlop: HA-kártyák (info: …) a jobb oldalon */
      .info { position: absolute; top: 104px; right: 8px; z-index: 2; display: flex; flex-direction: column; gap: 8px; overflow: hidden auto; scrollbar-width: none; }
      .info[hidden] { display: none; }
      /* ha az oszlop nem fér ki, az alja elhalványul – nem vágódik félbe a naptár utolsó sora */
      /* telefonon az infó-oszlop tömör sávként látszik a chipek alatt (lásd _infoFit); ha kevés a hely, csak az első kártya (időjárás) */
      .info.strip { left: var(--edge, 8px) !important; right: var(--edge, 8px); width: auto; gap: 6px; overflow: visible; max-height: none !important; }
      .info.strip.first-only > :not(.k1) { display: none; }
      /* telefonos két sáv: jobbra az infó (időjárás, alatta naptár) a person-chipek alól, balra az óra és a chipek */
      .info.strip.col { left: calc(50% + 4px) !important; right: var(--edge, 8px); }
      .fr.narrow .chips { right: calc(50% + 4px); }
      .fr.narrow .chips .chip { max-width: 100%; }
      .info.strip.fe { -webkit-mask-image: none; mask-image: none; }
      .info.fe { -webkit-mask-image: linear-gradient(#000 calc(100% - 36px), transparent); mask-image: linear-gradient(#000 calc(100% - 36px), transparent); }
      /* zene-chip a fejlécben, a person-chipek előtt, azok méretében (56 px); a korongban a borító, szünetben szürke */
      .chip.np { flex: none; margin-right: 10px; max-width: 440px; /* a fitMusicChip szűkíti */
        gap: 12px; font-size: var(--fs-m, 17px); }
      .chip.np[hidden] { display: none; }
      .chip.np .ic { --mdc-icon-size: 22px; overflow: hidden;  width: 46px; height: 46px; }
      .chip .ic img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
      .chip.np.new { animation: npin .4s var(--ease-out, ease-out) both; }
      @keyframes npin { from { opacity: 0; transform: translateY(-14px); } }
      .chip .eq { display: flex; align-items: flex-end; gap: 2px; height: 14px; flex: none; }
      /* az oszlopok nyújtással (transform) animálnak, nem a magasságukkal (az elrendezést + festést képkockánként újraszámolna) */
      .chip .eq i { width: 3px; height: 14px; border-radius: 2px; background: rgb(var(--cc)); transform-origin: 50% 100%; transform: scaleY(.29); animation: npeq 1s ease-in-out infinite; }
      .chip .eq i:nth-child(2) { animation-delay: -.35s; } .chip .eq i:nth-child(3) { animation-delay: -.7s; }
      @keyframes npeq { 0%, 100% { transform: scaleY(.29); } 50% { transform: scaleY(1); } }
      /* futószöveg (csak ha nem fér ki): a szöveg kétszer egymás után, végtelenítve balra fut (két szél elhalványul) */
      .chip .tx.run { text-overflow: clip; -webkit-mask-image: linear-gradient(90deg, transparent, #000 12px, #000 calc(100% - 16px), transparent); mask-image: linear-gradient(90deg, transparent, #000 12px, #000 calc(100% - 16px), transparent); }
      .chip .tx.run > .mq { display: inline-block; padding-left: 8px; animation: npmq var(--mqd, 12s) linear infinite; }
      .chip .tx.run > .mq > span { padding-right: 48px; }
      @keyframes npmq { 0%, 8% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
      @media (prefers-reduced-motion: reduce) { .chip.np.new, .chip .eq i, .chip .tx.run > .mq { animation: none; } }
      .fr.narrow .chip.np { display: none; } /* telefonon a fejlécben nincs hely: a bal oldali chipek között jelenik meg */
      .info, .chips, .chip.np { transition: opacity .25s; }
      .fr.busy .info, .fr.busy .chips, .fr.busy .chip.np { opacity: 0; } /* érintés-tiltás nem kell (felül a szintek rétege); az öröklődő tiltás ablaknyitáskor az egész oszlopot újraszámoltatná */
      .ph { padding: 16px; color: var(--txt-2); font-size: var(--fs-s);  border: 0; border-radius: var(--d-r-block); background: var(--d-surface); }`;
