// A kameraablak: fejléc, vezérlők a képen.
export const VIEW3D_CAMERA_CSS = `
        /* =========================== kameraablak =========================== */
        .pop.campop { padding: var(--pc-pad); gap: 14px; } /* a fejléc, a margó a közös keretből (popup-chrome.js) – eddig 14 px, 44-es ikon, 17-es cím */
        /* a fejléc gombjai: Napló kapszula, HD / 4K választó (a kiválasztott arany) */
        .pop.campop .hd .hq span { display: grid; place-items: center; height: 100%; box-sizing: border-box; padding: 0 11px; font-size: 12px; font-weight: 600; color: var(--d-t2); }
        /* a HD | 4K gombokból és lencséből áll (.seg, a közös szabályok fent); az érintési felület a régi (:after) */
        .pop.campop .hd .hq.seg { display: grid; align-items: stretch; }
        .pop.campop .hd .hq.seg > button { height: 100%; box-sizing: border-box; padding: 0 11px; border: 0; border-radius: var(--d-r-pill); background: none;
          font: inherit; font-size: 12px; font-weight: 600; letter-spacing: .5px; color: var(--d-t2); cursor: pointer; -webkit-tap-highlight-color: transparent; }
        .pop.campop .hd .hq.seg > button.house_button_25 { color: #fff; font-weight: 700; cursor: default; }
        .pop.campop .hd .hq.seg > button::after { content: ""; position: absolute; inset: -11px -1px; }
        .pop.campop .hd .hq.seg > button:first-of-type::after { left: -6px; }
        .pop.campop .hd .hq.seg > button:last-of-type::after { right: -6px; }
        /* a képen lévő vezérlők: sötét üveglap keret nélkül, kerek gombok; a bekapcsolt arany kitöltést és gyűrűt kap */
        /* a régi „display: flex; line-height: 0” mellett az ikonbőrös ikon doboza 0 magas lett (a rajz nem látszott): méret kiírva */
        .pop .camview .cctl .ccb ha-icon, .pop.campop .hd .lgb2 ha-icon { width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
        .pop .camview .cctl .ccb.on { background: rgba(var(--d-accent), .28); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .6); }
        .pop .camview .cctl .ccb.tlk.on, .pop .camview .cctl .ccb.srn.on { background: rgba(var(--d-crit), .3); box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .75); }
        .pop .camview .ptzo .pb, .pop .pb { border: 0; border-radius: 50%; background: rgba(255,255,255,.1); }
        .pop .camview .ptzo .pb.hold, .pop .camview .ptzo .pb:active, .pop .pb.hold, .pop .pb:active { background: rgba(var(--d-accent), .35); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .6); }
        .pop .camview .hq { border: 0; border-radius: var(--d-r-pill); }
`;
