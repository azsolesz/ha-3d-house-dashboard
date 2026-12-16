// common/block-rows.js – a felugró ablakok sor-blokkjainak közös stílusa: az értesítések ablaka (house-notifications-card) és a nap
// ablaka (house-day-card) használja, hogy a soraik egyformák legyenek. Függés nélkül; a változók a kártya :host-ján élnek (HOST_TOKENS_CSS).
//   .w a kártya oszlopa · .blk blokk · .lt címke · .n egy sor-blokk: .g > .ic (ikonkör, a színe --cc), .m (b = cím, span = részlet), jobb szélen a művelet

export const BLOCK_ROWS_CSS = `
      .w { display: flex; flex-direction: column; gap: 10px; color: var(--primary-text-color, #eef1f5); font-variant-numeric: tabular-nums; }
      .blk { border-radius: var(--d-r-block); background: var(--d-surface); padding: 12px 16px; }
      .lt { text-transform: uppercase; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      ha-icon { display: flex; flex: none; line-height: 0; width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
      button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .n { position: relative; overflow: hidden; border-radius: var(--d-r-block); background: var(--d-surface); padding: 12px 16px; }
      .g { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 40px; }
      .ic { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 20px; background: rgba(var(--cc), .18); color: rgb(var(--cc)); }
      .m { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .m b { font-size: 16px; font-weight: 500; line-height: 1.25; }
      .m span { font-size: 13px; line-height: 1.35; color: var(--d-t2); }
      .m span:empty { display: none; }
      .tap { cursor: pointer; }`;
