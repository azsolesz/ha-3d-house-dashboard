// =====================================================================================================================
// popup-chrome.js – a felugró ablakok közös kerete.
// Minden saját ablak ezt használja: a házkép ablakai (szoba, TV, eszköz, porszívó, kamera, napló), a keret saját ablaka (előrejelzés, naptár,
// bevásárlás, értesítések, zene, vendég wifi, fűtés, beállítások), a riasztó és a PIN-kérő, a kártyák saját bezárói (személy, eszköz, kapucsengő,
// bevásárlás, kameraértesítés, időjárás-figyelmeztetés, szobakamera) és a teljes képernyős kamera.
//
// A méretek a szobaablakéi (nagyobb gombok): belső margó 20, ikonkör 50 (ikon 26), cím 21/600, állapotsor 13, bezáró 48.
// A változók (--pc-*) a DESIGN_TOKENS_CSS-ben vannak (common/design.js), így minden komponens :host-ján élnek.
//
//   popupHeaderCss(hatókör)       a fejléc: .hd (sor) > [.bk vissza] .ri (ikonkör) .ht (b = cím, small = állapotsor) [gombok] .x (bezáró)
//   popupHeaderHtml({ … })        ugyanez HTML-ként (a keret ablaka; a házkép a sajátját írja ugyanezekkel az osztályokkal)
//   closeButtonCss(választó, o)   a bezáró gomb: halvány kör, megnyomásra összehúzódik és negyedet fordul (a riasztó ablakának X-e alapján);
//                                 o.size: más méret (kis bezárók: értesítés, figyelmeztetés), o.rotate: false = csak összehúzódik
//                                 (a teljes képernyőből kilépő ikon nem X); o.base: a gomb saját transform-ja (pl. elhelyező eltolás), ehhez fűzi a mozgást
// A mozgás CSS-átmenet a megnyomás idejére (csak transform, nyugalomban semmi nem mozog), csökkentett mozgásnál nincs.
// =====================================================================================================================

// a fejléc (a házkép .pop-jában, a keret ablakában ugyanúgy)
/** @param {string} scope */
export const popupHeaderCss = (scope) => `
  ${scope} .hd { display: flex; align-items: center; gap: var(--pc-hd-gap, 14px); min-height: var(--pc-x, 48px); }
  ${scope} .ri { flex: none; width: var(--pc-ico, 50px); height: var(--pc-ico, 50px); border-radius: 50%; display: grid; place-items: center;
    --mdc-icon-size: var(--pc-ico-font, 26px); background: rgba(var(--d-off), .16); color: rgb(var(--d-off)); transition: background .3s, color .3s; }
  ${scope} .ht { display: flex; flex-direction: column; min-width: 0; margin-right: auto; gap: 5px; }
  ${scope} .ht b { font-size: var(--pc-title, 21px); font-weight: 600; letter-spacing: -.01em; line-height: 1.1; color: #fff;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  ${scope} .ht small { font-size: var(--pc-sub, 13px); color: var(--d-t2, rgba(255,255,255,.72)); line-height: 1.25; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
  ${scope} .ht small:empty { display: none; }`;

/** @param {unknown} s */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => (/** @type {Record<string, string>} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }))[c]);

// a fejléc HTML-je; icon: mdi-név (üres: nincs ikonkör), sub: az állapotsor szövege (üres: nem látszik), extra: a cím és az X közé (gombok)
export const popupHeaderHtml = ({ icon = "", title = "", sub = "", extra = "", close = true } = {}) =>
  (icon ? `<div class="ri"><ha-icon icon="${esc(icon)}"></ha-icon></div>` : "") +
  `<div class="ht"><b>${esc(title)}</b><small>${esc(sub)}</small></div>${extra}` +
  (close ? `<button class="x" data-close title="Bezár"><ha-icon icon="mdi:close"></ha-icon></button>` : "");

// a bezáró gomb
/** @param {string} sel @param {{ size?: string, rotate?: boolean, base?: string }} [opts] */
export const closeButtonCss = (sel, { size = "var(--pc-x, 48px)", rotate = true, base = "" } = {}) => {
  const press = `${base} scale(.88)${rotate ? " rotate(90deg)" : ""}`.trim();
  return `
  ${sel} { flex: none; box-sizing: border-box; width: ${size}; height: ${size}; padding: 0; margin: 0; border: 0; border-radius: 50%;
    display: grid; place-items: center; cursor: pointer; font: inherit; background: rgba(255,255,255,.08); color: rgba(255,255,255,.85);
    --mdc-icon-size: var(--pc-x-ico, 20px); -webkit-tap-highlight-color: transparent; transition: background .12s, color .12s, transform .2s; }
  ${sel}:hover { background: rgba(255,255,255,.12); }
  ${sel}:active { transform: ${press}; background: var(--d-pressed, rgba(255,255,255,.14)); color: #fff; }
  @media (prefers-reduced-motion: reduce) { ${sel} { transition: background .12s, color .12s; } ${sel}:active { transform: ${base || "none"}; } }`;
};
