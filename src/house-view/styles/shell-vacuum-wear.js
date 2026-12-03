// Kopóalkatrészek és a „Poros végzett” buborék.
export const SHELL_VACUUM_WEAR_CSS = `
        /* kopóalkatrészek: név, sáv, % */
        .pop .vwr { display: grid; align-items: center;  font-size: 13px; gap: 9px 10px; grid-template-columns: 18px 64px 1fr 38px; }
        .pop .vwr ha-icon { --mdc-icon-size: 16px; color: var(--txt-2); }
        .pop .vwr .bar { overflow: hidden; }
        .pop .vwr .bar i { display: block; height: 100%; }
        .pop .vwr .bar i.w {  background: rgb(var(--d-warn)); }
        .pop .vwr b { text-align: right; }
        /* „Poros végzett” buborék a kártya alján */
        .vdone { position: absolute; left: 50%; bottom: 12px;
          transform: translate(-50%, 12px); z-index: 4; display: flex; align-items: center; gap: 10px; max-width: calc(100% - 24px);
          box-sizing: border-box; cursor: pointer; opacity: 0; pointer-events: none;

          transition: opacity .4s, transform .4s cubic-bezier(.2,.9,.3,1.2);  border: 0; padding: 10px 18px 10px 12px; border-radius: var(--d-r-pill); background: var(--d-pop-bg); -webkit-backdrop-filter: var(--d-blur); backdrop-filter: var(--d-blur); box-shadow: var(--d-hl), inset 0 0 0 1px rgba(var(--d-ok), .38), 0 10px 30px rgba(0,0,0,.35); }
        .vdone.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
        .vdone > ha-icon { --mdc-icon-size: 22px; color: #8cc59a; flex: none; }
        .vdone div { display: flex; flex-direction: column; min-width: 0; }
        .vdone b { font-weight: 600; }
        .vdone small { color: var(--txt-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        @media (prefers-reduced-motion: reduce) { .pop .rp-ico.vc.run::before, .pop .rp-ico.vc.run::after { animation: none; } .vdone { transition: opacity .4s; } }
        @media (prefers-reduced-motion: reduce) {
          .vac .vb > i, .vac .vb > i::after, .vac svg.vrt path, .vac .vcm { animation: none !important; } }
        .rms { position: absolute; inset: 0; z-index: 1; pointer-events: none; } /* a szobaréteg helye: közvetlenül utána kerül a szobakamera képe */`;
