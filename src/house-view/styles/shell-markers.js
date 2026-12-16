// Jelölők, állapotgyűrű, hosszú nyomás, figyelmeztető jelölők.
export const SHELL_MARKERS_CSS = `
        /* égő lámpánál az ikon semleges marad (nincs .mk.lit kitöltés) – a jelzés az állapotgyűrű lámpa-íve */
        .mk.mv::before, .mk.mv::after {
          content: ""; position: absolute; inset: -1px; border-radius: 50%; pointer-events: none;
          border: 2px solid rgba(126,196,230,.85); animation: pulse 2s ease-out infinite;
        }
        .mk.mv::after { animation-delay: 1s; }
        @keyframes pulse { from { transform: scale(1); opacity: .9; } to { transform: scale(2.1); opacity: 0; } }
        .mk.mv::before, .mk.mv::after { animation-timing-function: cubic-bezier(.2,.7,.3,1); } /* a közös „hullám” görbe */
        .mk.sel { border-color: rgba(230,194,122,.9); box-shadow: 0 0 0 3px rgba(230,194,122,.3); }
        /* hosszú nyomás: a jelölő körül 1 mp alatt körbefut a pezsgő keret (mint a kapu gombján) */
        .mk { -webkit-touch-callout: none; user-select: none; }
        .mk .hr { position: absolute; left: -4px; top: -4px; width: calc(100% + 8px); height: calc(100% + 8px); transform: rotate(-90deg); pointer-events: none; opacity: 0; overflow: visible; }
        .mk .hr circle { fill: none; stroke: var(--c-accent, #e6c27a); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: 129; stroke-dashoffset: 129; }
        .mk.hold .hr { opacity: 1; }
        .mk.hold .hr circle { stroke-dashoffset: 0; transition: stroke-dashoffset 1s linear; }
        /* állapotgyűrű: a felugró ablak kategóriaszíneivel, aktív kategóriánként egy-egy ív */
        /* négyszeletes állapotgyűrű (0° = fent, óramutató szerint): villany 10–80°, klíma 100–170°, eszköz 190–260°, redőny 280–350°.
           villany / eszköz: rovásonként egy lámpa / eszköz; hangulatfény: vékony narancs ív a lámpa rovásán kívül;
           klíma: éppen fűt / hűt = erős és „lélegzik”, különben (üzemmód be, de most áll; ki) szürke sáv – az álló szoba jelzése is olvasható marad
           narancs (éjszakai korlátnál kékes szürke, helpers.js roomStatusRing); redőny: annyira telik, amennyire lent van */
        .mk .r4 { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; overflow: visible; pointer-events: none; }
        .mk .r4 path { fill: none; stroke-width: 3.4; stroke-linecap: butt; }
        /* a „lélegzés” a gyűrű változása után kb. 30 mp-ig fut, utána erős ívként áll
           (fűtési idényben több szobában egész nap futott, és a dashboardot nyugalomban is folyamatos rajzolásban tartotta) */
        .mk .r4 path.br { animation: r4br 2.6s ease-in-out 12; }
        @keyframes r4br { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
        /* a figyelmeztető / kritikus jelölő árnyéka nem animál (végtelen festés minden képkockán lenne; a sárga a nyitott ablak alatt egész nap lüktetne). Megjelenéskor a jelölő egyszer felpattan (mkin – esemény), a fénye egy előre megrajzolt rétegen (:before) lélegzik, csak átlátszósággal: a sárga lassan (3 mp, mint a chipek), fél perc után erős, álló fényre vált; a piros fénye áll, és gyűrű fut ki belőle (mkring) 3 percig – utána álló fény */
        .mk.warn { background: color-mix(in srgb, #f0c674 22%, rgba(0,0,0,.45)); border-color: rgba(240,198,116,.8); color: #f0c674;
          box-shadow: 0 0 0 2px rgba(240,198,116,.1), 0 0 4px rgba(240,198,116,.15); animation: mkin .52s cubic-bezier(.2,.8,.3,1); }
        .mk.warn::before { content: ""; position: absolute; inset: -1px; border-radius: 50%; pointer-events: none; border: 0;
          box-shadow: 0 0 0 2px rgba(240,198,116,.2), 0 0 14px rgba(240,198,116,.5); animation: mkgl 3s ease-in-out 10; }
        .mk.crit { background: color-mix(in srgb, #ef6b5e 28%, rgba(0,0,0,.45)); border-color: rgba(239,107,94,.9); color: #f59a8f;
          box-shadow: 0 0 0 2px rgba(239,107,94,.32), 0 0 14px rgba(239,107,94,.6); animation: mkin .52s cubic-bezier(.2,.8,.3,1); }
        .mk.crit::before { content: ""; position: absolute; inset: -1px; border-radius: 50%; pointer-events: none; border: 2px solid rgba(239,107,94,.9);
          opacity: 0; animation: mkring 1.6s cubic-bezier(.2,.7,.3,1) 112; }
        @keyframes mkin { 0% { transform: scale(.82); } 60% { transform: scale(1.1); } 100% { transform: scale(1); } }
        @keyframes mkgl { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
        @keyframes mkring { from { transform: scale(1); opacity: .9; } to { transform: scale(1.9); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .mk .r4 path.br, .mk.warn, .mk.crit, .mk.warn::before, .mk.crit::before { animation: none; } }
        .mk .tmp { position: absolute; top: 100%; margin-top: 8px; font-size: var(--fs-s); font-weight: 600;
          border-radius: var(--r-pill); text-shadow: 0 1px 2px rgba(0,0,0,.5); color: #eee; white-space: nowrap;  padding: 2px 8px; font-variant-numeric: tabular-nums; background: rgba(12,15,20,.62); }
        .mk .tmp.end { right: 0; } /* a kép széle melletti jelölő (tmpEnd): a címke befelé nyúlik */
        /* a Mosókonyha címkéje gépenként egy sor (laundry-label.js) – a név halványan, az idő a gép színében; a kicsi szinten nincs
           (ott a fejléc chipje mutatja) */
        .mk.laundry .tmp:not([hidden]) { display: flex; flex-direction: column; align-items: center; line-height: 1.3; padding: 3px 9px; border-radius: 11px; }
        .mk.laundry .tmp .nm { font-weight: 400; color: rgba(255,255,255,.75); }
        .mk.laundry .tmp b { font-weight: 600; color: rgb(var(--cc)); }
        :host([mini]) .mk.laundry .tmp { display: none; }
        /* telefonon csak a két idő a gép színével: a nevekkel a kis házképen nem fér el a jelölő mellett (mint a telefonos emlékeztető-chip) */
        :host([compact]) .mk.laundry .tmp .nm { display: none; }`;
