// common/segmented.js – a kis lencsés választó (Nap / Hét / Hónap) közös stílusa és rajza. Függés nélkül.
// Használja: a személy-ablak (house-person-detail-card) és az Energia oldal (house-energy-card). A lencse helyét a CSS számolja
// (--n oszlop, --i kijelölt), a mozgását a közös lens(seg, from, to, 3) adja (common/animations.js) – a 3 a gombok közti rés.
// A gombok a host saját button-alapstílusát veszik (font, szín, keret nélkül).

export const SEG_CSS = `
      .seg { position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; padding: 3px; border-radius: 16px; background: rgba(255,255,255,.07); --fx: rgba(255,255,255,.9); }
      .seg button { position: relative; z-index: 1; height: 32px; padding: 0 14px; border-radius: 13px; font-size: 13px; font-weight: 500; color: var(--d-t2); transition: color .25s; }
      .seg button.on { color: #fff; }
      /* a lencse helye számolt (--n oszlop, --i kijelölt), a mozgását a közös lens() adja */
      .seg .ind { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px - (var(--n) - 1) * 3px) / var(--n)); transform: translateX(calc(var(--i) * (100% + 3px)));
        border-radius: 13px; overflow: hidden; pointer-events: none; z-index: 0; background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
      .seg .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }`;

// a választó HTML-je: items = [[kulcs, felirat], …], sel = a kijelölt kulcs; a gombok data-p attribútumot kapnak
/** @param {string[][]} items [kulcs, felirat] párok @param {string} sel */
export const segHtml = (items, sel) => {
  const i = Math.max(0, items.findIndex(([k]) => k === sel));
  return `<span class="seg" style="--n:${items.length};--i:${i}">${items.map(([k, t]) => `<button data-p="${k}"${k === sel ? ' class="on"' : ""}>${t}</button>`).join("")}<span class="ind"><i class="sh"></i></span></span>`;
};
