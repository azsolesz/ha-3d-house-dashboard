// Riasztó gomb, élesítő ablak, PIN-pöttyök.
export const ALARM_CSS = `
      /* Riasztó (Alarmo) – a dokk gombja. Élesítve üveglencse (Távol: arany, Éjszaka: kék) lassú „lélegzéssel”; élesedéskor a lencse
         kitöltődik (a kilépési idő), belépéskor fogy (a hátralévő idő), sárgán lüktet; riasztáskor piros villogás, hullámgyűrűk, remegő ikon.
         Állapotváltáskor: ikoncsere rugózva, élesedéskor fénycsík + szikrák + gyűrű, kikapcsoláskor „kinyíló lakat” billenés */
      .db.alarm { --ac: var(--rgb-accent); }
      .db.alarm .md {  display: block; position: absolute; z-index: 2; top: 5px; left: calc(50% + 4px); height: 18px; padding: 0 6px; border-radius: 9px;
        font: 700 10px/18px var(--house-font); letter-spacing: .02em; white-space: nowrap; color: #14181d; background: rgb(var(--ac));
        box-shadow: 0 1px 3px rgba(0,0,0,.35); text-shadow: none; pointer-events: none; } /* a mód-címke */
      .db.alarm.nt { --ac: 111,168,220; }
      .db.alarm .ap { position: absolute; pointer-events: none; overflow: hidden; opacity: 0; transition: opacity .45s, background .45s, box-shadow .45s;  inset: 0; border-radius: inherit; }
      .db.alarm .ap .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), rgba(var(--ac), .3), transparent); }
      .db.alarm .ap .pg { position: absolute; inset: 0; transform-origin: 0 50%; transform: scaleX(0); opacity: 0; background: linear-gradient(90deg, rgba(242,184,75,.10), rgba(242,184,75,.30)); }
      .db.alarm.pend .ap .pg { background: linear-gradient(90deg, rgba(239,107,94,.18), rgba(242,184,75,.34)); }
      .db.alarm > ha-icon, .db.alarm .lb { position: relative; z-index: 1; transition: color .45s; }
      .db.alarm .lb { font-variant-numeric: tabular-nums; }
      .db.alarm.on ha-icon, .db.alarm.on .lb { color: rgb(var(--ac)); }
      .db.alarm.on .ap { opacity: 1;
         background: rgba(var(--ac), .12); box-shadow: inset 0 0 0 1px rgba(var(--ac), .38); }
      /* az élesített csempe lélegző fénye (árnyék-animáció helyett): az erősebb
         fény egy előre megrajzolt rétegen (a csempe ::after-je, az .ap helyén) van, annak az átlátszósága lélegzik */
      .db.alarm.on::after { content: ""; position: absolute; pointer-events: none; opacity: 0;
        animation: albr 4.5s ease-in-out infinite; }
      @keyframes albr { 50% { opacity: 1; } }
      .db.alarm.arming ha-icon, .db.alarm.arming .lb, .db.alarm.pend ha-icon, .db.alarm.pend .lb { color: var(--c-warn); }
      .db.alarm.arming .ap, .db.alarm.pend .ap { opacity: 1; }
      .db.alarm.arming .ap .pg, .db.alarm.pend .ap .pg { opacity: 1; }
      .db.alarm.arming > ha-icon { animation: alspin 2.4s linear infinite; }
      @keyframes alspin { to { transform: rotate(360deg); } }
      .db.alarm.pend .ap { animation: alpul 1s ease-in-out infinite; }
      .db.alarm.pend > ha-icon { animation: alhb 1s ease-in-out infinite; }
      .db.alarm.trig ha-icon, .db.alarm.trig .lb { color: #fff; }
      .db.alarm.trig .ap { opacity: 1; animation: alpul .6s ease-in-out infinite; }
      .db.alarm.trig > ha-icon { animation: alshk .9s ease-in-out infinite; }
      .db.alarm .rr { position: absolute; left: 50%; top: 30px; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; pointer-events: none; opacity: 0; border: 2px solid rgb(239,107,94); }
      .db.alarm.trig .rr { animation: alrip 1.2s ease-out infinite; } .db.alarm.trig .rr + .rr { animation-delay: .6s; }
      .db.alarm .rp { position: absolute; left: 50%; top: 30px; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; pointer-events: none; border: 2px solid rgb(var(--ac)); }
      .db.alarm .spk { position: absolute; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; z-index: 2; pointer-events: none; background: rgb(var(--ac)); box-shadow: 0 0 6px rgba(var(--ac), .9); }
      .db.alarm.idle { opacity: .45; }
      .fr.narrow .db.alarm .rr, .fr.narrow .db.alarm .rp { top: 24px; width: 36px; height: 36px; margin: -18px 0 0 -18px; }
      .fr.narrow .db.alarm .lb { padding: 0 2px; } /* a 360 px-es telefonon (55 px-es gomb) a „Riasztás” is kiférjen */
      @keyframes alpul { 50% { opacity: .4; } }
      @keyframes alhb { 0%, 100% { transform: scale(1); } 15% { transform: scale(1.18); } 30% { transform: scale(.96); } 45% { transform: scale(1.1); } 60% { transform: scale(1); } }
      @keyframes alshk { 0%, 50%, 100% { transform: none; } 8%, 24% { transform: rotate(-14deg) scale(1.1); } 16%, 32% { transform: rotate(14deg) scale(1.1); } 40% { transform: rotate(-6deg); } }
      @keyframes alrip { from { transform: scale(.6); opacity: .9; } to { transform: scale(2.4); opacity: 0; } }
      @media (prefers-reduced-motion: reduce) { .db.alarm .ap, .db.alarm.on::after, .db.alarm > ha-icon, .db.alarm .rr { animation: none !important; } }
      /* élesítő ablak (a PIN-kérő üvegpanelje, benne a két mód); a panel a Riasztó gombból nő ki és oda húzódik vissza */
      .pin.al .pin-b { position: relative;
        width: min(380px, calc(100% - 16px)); } /* 360–379 px-es telefonon különben kilógna jobbra (a bezáró ✕ félig levágva) */
      /* a bezáró ✕ (.pin-x) a PIN-ablakéval közös: dashboard/styles/pin.js */
      .pin.al .al-m { display: grid; margin: 18px 0 0;  gap: 8px; margin-top: 20px; }
      .pin.al .al-m button { --mc: var(--rgb-accent); position: relative; overflow: hidden; display: grid; align-items: center; column-gap: 14px; row-gap: 2px;
        text-align: left; --mdc-icon-size: 28px;
        transition: background .15s, border-color .15s, transform .15s; }
      .pin.al .al-m button[data-am="night"] { --mc: 111,168,220; }
      .pin.al .al-m button .ai { grid-row: 1 / 3; display: grid; place-items: center; color: rgb(var(--mc));
         width: 50px; height: 50px; border-radius: 50%; background: rgba(var(--mc), .16); box-shadow: none; }
      .pin.al .al-m b {  font-size: 16px; font-weight: 600; }
      .pin.al .al-m span:not(.ai) { line-height: 1.35;  font-size: 13px; color: var(--d-t2); }
      .pin.al .al-m button:active { transform: scale(.98); }
      .pin.al .al-m button .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 50%; transform: translateX(-120%) skewX(-20deg); opacity: 0; pointer-events: none;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.3), rgba(var(--mc), .3), transparent); }
      .pin .pin-h small.wn { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 4px 10px; border-radius: var(--r-pill);
        --mdc-icon-size: 16px;  border: 0; background: rgba(var(--d-warn), .14); color: rgb(var(--d-warn)); }
      /* PIN-kérő: pöttyök pattannak, ellenőrzés alatt hullámzanak, jó kódnál zöldre váltanak; riasztó-sürgősségnél az ikon lüktet, körülötte gyűrű */
      .pin .pin-h > ha-icon { position: relative; }
      .pin.busy .pin-d i.f { animation: pinwave .9s ease-in-out infinite; }
      @keyframes pinwave { 50% { transform: translateY(-6px); opacity: .55; } }
      .pin.ok .pin-d i { background: #8cc59a !important; border-color: #8cc59a !important; transition: background .2s, border-color .2s; }
      .pin.ok .pin-h > ha-icon { color: #8cc59a !important; }
      .pin.alp .pin-h > ha-icon { color: var(--c-warn); }
      .pin.alp.trig .pin-h > ha-icon { color: var(--c-crit); }
      .pin.alp.urg .pin-h > ha-icon { animation: alhb 1s ease-in-out infinite; }
      .pin.alp.urg .pin-h::before { content: ""; position: absolute; left: 50%; top: 22px; width: 40px; height: 40px; margin-left: -20px; border-radius: 50%; border: 2px solid var(--c-warn); opacity: 0; animation: alrip 1.4s ease-out infinite; }
      .pin.alp.urg.trig .pin-h::before { border-color: var(--c-crit); animation-duration: .9s; }
      .pin.alp .pin-b { position: relative; }
      .pin.alp.urg .pin-b {  box-shadow: var(--d-hl), var(--glass-sh), inset 0 0 0 1px rgba(var(--d-warn), .5); }
      .pin.alp.urg.trig .pin-b {  box-shadow: var(--d-hl), var(--glass-sh), inset 0 0 0 1px rgba(var(--d-crit), .6); }
      @media (prefers-reduced-motion: reduce) { .pin.busy .pin-d i.f, .pin.alp.urg .pin-h > ha-icon, .pin.alp.urg .pin-h::before { animation: none; } }`;
