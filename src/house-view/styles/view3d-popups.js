// Felugró ablakok közös elemei (szakaszcím, ikon kör, gombok, figyelmeztető sor).
export const VIEW3D_POPUPS_CSS = `
        /* =========================== felugró ablakok: közös =========================== */
        /* a szobaablak egysoros összképe: pöttyel elválasztott elemek; ami megy, a saját színével */
        .pop .hs.sum { display: block; }
        .pop .hs .si { font-style: normal; }
        .pop .hs .si + .si::before { content: ""; display: inline-block; width: 3px; height: 3px; border-radius: 50%; margin: 0 8px; vertical-align: middle; background: rgba(255,255,255,.3); }
        .pop .hs .hot { color: rgb(var(--d-heat)); } .pop .hs .cold { color: rgb(var(--d-cool)); } .pop .hs .lit { color: rgb(var(--d-light)); }
        .pop .hs .dv { color: rgb(var(--d-device)); } .pop .hs .vc { color: rgb(var(--d-hum)); }
        /* halk szakaszcím */
        .pop .rs-t, .pop .lgpt, .pop .lgday { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track);
          text-transform: uppercase; color: var(--d-t3); }
        /* ikon kör */
        /* gomb: kitöltött kapszula; tiltva csak a jele (ikon, felirat) halvány, a kapszula marad */
        .pop .rp-btn:active { background: var(--d-pressed); }
        .pop .rp-btn:disabled { opacity: 1; color: rgba(255,255,255,.28); }
        /* elsődleges / aktív gomb: színes kitöltés + belső gyűrű */
        .pop .rp-btn.go:not(:disabled), .pop .rp-btn.ok, .pop .rp-btn.act { background: rgba(var(--vr, var(--d-ok)), .2); box-shadow: inset 0 0 0 1px rgba(var(--vr, var(--d-ok)), .5); }
        .pop .rp-btn.ok:disabled { color: #fff; }
        .pop .rp-btn.pwr { background: rgba(var(--d-ok), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-ok), .5); color: #b4dcbf; }
        .pop .rp-btn.go:active, .pop .rp-btn.act:active, .pop .rp-btn.pwr:active { background: rgba(var(--vr, var(--d-ok)), .3); }
        .pop .rp-ctl.c2 { grid-template-columns: 1fr 1fr; }
        .pop .rp-cv-mid .t { font-size: 16px; font-weight: 600; }
        .pop .rp-cv-mid .s:empty { display: none; }
        /* figyelmeztető sor */
        .pop .rp-al b { font-weight: 600; }
`;
