// A kameranapló: időszak-sáv, szűrőpanel, kép és eseménylista.
export const VIEW3D_CAMERA_LOG_CSS = `
        /* =========================== kameranapló =========================== */
        .pop.rp.lgp { --pop-pad: var(--pc-pad); --pop-gap: 14px; --blk-pad: 6px; } /* a fejléc, a margó a közös keretből (popup-chrome.js) */
        .pop .lgcb { height: 36px; padding: 0 14px 0 11px; border: 0; border-radius: var(--d-r-pill); background: var(--d-raised); font-size: 13px; color: #fff; }
        /* időszak-sáv: kitöltött kapszulák; a nyitott / szűrt arany kitöltést és gyűrűt kap */
        .pop .lgbar button { height: 44px; padding: 0 16px; border: 0; border-radius: var(--d-r-pill); background: var(--d-raised); font-size: 15px; color: #fff; }
        .pop .lgbar button:disabled { opacity: 1; color: rgba(255,255,255,.28); }
        .pop .lgbar button.house_button_25 { background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); color: #fff; }
        .pop .lgbar .lgnav { width: 44px; padding: 0; }
        .pop .lgdate small { font-size: 13px; }
        .pop .lgfb b { color: #1a1d22; font-weight: 700; background: rgb(var(--d-accent)); }
        /* lebegő szűrőpanel: sötétebb üveg (a kép fölött olvasható maradjon), de áttetsző és elmosott */
        .pop .lgchips button { height: 36px; padding: 0 14px; border: 0; border-radius: var(--d-r-pill); background: var(--d-raised); font-size: 13px; color: rgba(255,255,255,.9); }
        .pop .lgchips button b { color: var(--d-t3); font-variant-numeric: tabular-nums; }
        .pop .lgchips button.house_button_25 { background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); color: #fff; }
        .pop .lgdin { height: 40px; padding: 0 14px; border: 0; border-radius: var(--d-r-pill); background: var(--d-track); font-size: 15px; }
        .pop .lgpf button { height: 40px; padding: 0 16px; border: 0; border-radius: var(--d-r-pill); background: var(--d-raised); font-size: 13px; color: #fff; }
        .pop .lgpf button:disabled { opacity: 1; color: rgba(255,255,255,.28); }
        .pop .lgpf button.house_button_24 { padding: 0 24px; background: rgba(var(--d-accent), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); font-weight: 600; }
        /* kép, idősáv, eseménylista */
        .pop .lgback { height: 34px; padding: 0 12px 0 10px; border: 0; border-radius: var(--d-r-pill); background: rgba(0,0,0,.5); font-size: 13px; }
        .pop .lgrow small { font-size: 13px; }
        .pop .lgrow.on { background: rgba(255,255,255,.12); box-shadow: inset 0 1px 0 rgba(255,255,255,.12); }
        .pop .lgrow:active { background: var(--d-pressed); }
        .pop .lgall { height: 28px; padding: 0 12px 0 9px; border: 0; background: rgba(var(--d-accent), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); font-size: 12px; font-weight: 500; }
        /* négygombos vezérlősor felirattal a gombban (tv.js: a feliratok a gombban) – két oszlop, mint a szobaablak takarítás-sora */
        .pop .rp-ctl.c4.lbl { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .pop .rp-ctl.c4.lbl .rp-btn { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 12px; font-size: 15px; font-weight: 500; white-space: nowrap; min-width: 0; overflow: hidden; }
        .pop .rp-ctl.c4.lbl .rp-btn .bl { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
        .pop .rp-ctl.c4.lbl .rp-btn:disabled .bl { opacity: .7; }
`;
