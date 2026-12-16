// Fejléc: óra, napvonal, csengő.
import { tint } from "./tint.js";
export const HEADER_CSS = `
      /* fejléc */
      .hdr { position: absolute; left: 0; right: 0; top: 0; height: 150px; padding: 8px 8px 0; display: flex; align-items: flex-start; z-index: 2;
        background: none; pointer-events: none; box-sizing: border-box; }
      .hdr > * { pointer-events: auto; }
      /* óra: bal felső sarok (a régi digital-clock kártya a card_mod-jával; ha nincs, a beépített, ugyanakkora) */
      .clk { position: absolute; top: 6px; left: var(--edge, 8px); width: 480px; z-index: 2; color: #fff; text-align: left;
        pointer-events: none; } /* balra zárt; a szél mindenhol 8 px */
      /* a szél (--edge) = a jobb felső person körök távolsága a jobb széltől (futás közben mérve); az óra számjegyeinek
         rajzolata ott kezdődik (a betűk üres oldalsávját a _clockFit levágja), alatta a dátum, a névnap és a napvonal középre zárva */
      .clock { display: inline-flex; flex-direction: column; align-items: center; line-height: 1; text-shadow: 0 1px 6px rgba(0,0,0,.55); }
      .clock .dt, .clock .nn { white-space: nowrap; text-align: center; }
      .clock .dt { margin-right: -.135em; } /* a záró betűköz ne tolja el a közepet */
      /* az óra egy fokkal erősebb, a perc vékonyabb (mindkettő fehér), a kettőspont pezsgő; alatta a névnap (címke nélkül)
         az óra is olyan vékony, mint a perc (300) */
      .clock .tm { font-size: var(--fs-clock); font-weight: 300; letter-spacing: -2px; }
      .clock .tm .m { font-weight: 300; }
      .clock .tm .cn { font-weight: 300; color: var(--c-accent); position: relative; top: -.06em; margin: 0 .02em; }
      .clock .dt { font-size: 26px; font-weight: 500; letter-spacing: .135em; text-transform: uppercase; color: rgba(255,255,255,.85); margin-top: 8px; }
      .clock .nn { font-size: 20px; font-weight: 500; color: var(--c-accent); margin-top: 8px; letter-spacing: .2px; }
      .clock .nn:empty { display: none; }
      /* napvonal (a korábbi digital-clock card_mod-jából): a két végén a napkelte és a napnyugta, a megtett rész sárga, a pötty a nap;
         éjjel üres karika a vonal elején, a holnapi időpontokkal */
      .clock .sun { display: flex; align-items: center; gap: 14px; width: 350px; max-width: 100%; height: 22px; margin-top: 14px; font-size: 18px; line-height: 22px; color: rgba(255,255,255,.85); }
      .clock .sun[hidden] { display: none; }
      .clock .sun .ln { position: relative; flex: 1; height: 3px; background: repeating-linear-gradient(90deg, rgba(255,255,255,.45) 0 5px, transparent 5px 11px); }
      .clock .sun .dn { position: absolute; left: 0; top: 0; bottom: 0; background: var(--c-light, #f0c674); }
      .clock .sun .pt { position: absolute; top: 50%; width: 13px; height: 13px; margin: -6.5px 0 0 -6.5px; border-radius: 50%; background: var(--c-light, #f0c674); box-shadow: 0 0 0 4px rgba(240,198,116,.35); }
      /* a .clk sávja átengedi az érintést a háznak, csak maga az óra-blokk koppintható */
      .clk [data-act] { pointer-events: auto; cursor: pointer; outline: none; transform-origin: 0 50%; transition: transform .15s; -webkit-tap-highlight-color: transparent; }
      .clk [data-act]:active { transform: scale(.98); }
      .clk [data-act]:focus-visible { outline: 2px solid rgba(var(--d-accent), .6); outline-offset: 4px; border-radius: var(--d-r-inner); }
      .hdr .sp { flex: 1; }
      .hdrc { display: flex; align-items: flex-start; gap: 8px; }
      .hdrc:empty { display: none; }
      .hdr.ha .bell { display: none !important; } /* a fejléc kártyái (chipek) között saját csengő van */
      .hb { position: relative; border-radius: 50%; display: grid; place-items: center;
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); --mdc-icon-size: 26px; overflow: visible; }
      .hb .bd { position: absolute; min-width: 22px; height: 22px; padding: 0 5px; box-sizing: border-box; border-radius: var(--r-pill);
        display: grid; place-items: center; font-size: var(--fs-xs); font-weight: 700;  right: -2px; bottom: -2px; color: #1a1d22; background: var(--c-accent); }
      .hb .bd:empty { display: none; }
      .hb.warn {  color: rgb(var(--d-warn)); background: ${tint("var(--d-warn)", ".12")}; box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .38), var(--d-glass-sh); }
      /* a kritikus harang gyűrűje egy előre megrajzolt gyűrű átlátszóságával jelez (nem árnyék-animációval) */
      .hb.crit::after { content: ""; position: absolute; border-radius: 50%; opacity: 0; pointer-events: none; animation: nucrit 1.1s ease-in-out infinite;  inset: -4px; border: 3px solid rgba(var(--d-crit), .3); }
      .hb.crit .bd {  color: #fff; background: rgb(var(--d-crit)); }
      @keyframes nucrit { 50% { opacity: 1; } }
      .chips { position: absolute; left: var(--edge, 8px); top: 214px; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; z-index: 2; }
      .chip { display: flex; align-items: center; gap: 10px; height: 44px; max-width: 320px; padding: 0 16px 0 5px; /* 1 + 5 + 16 = 22: a korong középe a lekerekítés középén */ box-sizing: border-box; border-radius: var(--r-pill);
        background: var(--surf-1); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--line); font-size: var(--fs-s); font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; --mdc-icon-size: 20px;  border-color: transparent; box-shadow: var(--d-hl), var(--glass-sh-s); }
      .chip.na { cursor: default; } /* nincs hozzá értesítés – koppintásra nem nyílik semmi */`;
