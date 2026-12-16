// A 3D-s nézet alapja: vászon, rejtett rétegek, vetített elemek, betöltésjelző, kicsinyített másik szint.
export const VIEW3D_BASE_CSS = `
  /* a teljes nézet sötétítése (dimmed): 45 % fekete ≈ fényerő .55, mint a kijelölt szoba .dim rétege; a szűrő animálása minden képkockán újrafestene */
  .shade { position: absolute; inset: 0; z-index: 9; pointer-events: none; background: rgba(0,0,0,.45);
    opacity: 0; visibility: hidden; transition: opacity .35s, visibility 0s .35s; }
  .shade.on { opacity: 1; visibility: visible; transition: opacity .35s; }
  .pic canvas.v3d { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; }
  .ov { touch-action: none; }
  /* a 3D-ben nem látszó rétegek (a kijelölést, a riasztást és a hő- / páratérképet a motor rajzolja a szobapoligonokra; a köd rejtve marad) */
  .pic.rot .rms, .pic.rot div.dim, .pic.rot .fog { opacity: 0 !important; visibility: hidden; }
  /* a porszívó, a klíma légárama, a TV-képernyő és a szobakamera a 3D-ből vetítve (n3: még nincs 3D-s helye; occ3: takarja a fal / háttal áll) */
  .pic .n3, .pic .occ3 { opacity: 0 !important; visibility: hidden !important; }
  .pic .mk, .pic .cdot { transition-property: opacity, scale, background, box-shadow; }
  /* betöltésjelző, amíg a 3D-s ház betölt (sötét üvegkapszula, arany gyűrű a haladással) – a ház helyén */
  .v3load { position: absolute; z-index: 3; transform: translate(-50%, -50%); display: flex; align-items: center; gap: 12px; padding: 9px 20px 9px 9px;
    border-radius: 999px;
    color: #eef1f5; font-size: var(--fs-s, 15px); font-weight: 500;
    white-space: nowrap; pointer-events: none; opacity: 0; animation: v3in .5s .25s ease forwards; transition: opacity .6s;  border: 0; background: rgba(14,18,26,.55); -webkit-backdrop-filter: var(--d-blur); backdrop-filter: var(--d-blur); box-shadow: var(--d-hl), 0 10px 30px rgba(0,0,0,.32); }
  .v3load.out { opacity: 0 !important; animation: none; }
  .v3load .rg { position: relative; width: 46px; height: 46px; flex: none; }
  .v3load svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); overflow: visible; }
  .v3load circle { fill: none; stroke-width: 3.5; }
  .v3load .tr { stroke: rgba(255,255,255,.12); }
  .v3load .pr { stroke: var(--c-accent, #e6c27a); stroke-linecap: round; stroke-dasharray: 100 100; stroke-dashoffset: 97; transition: stroke-dashoffset .45s cubic-bezier(.4,0,.2,1);
    filter: drop-shadow(0 0 4px rgba(var(--rgb-accent, 230,194,122), .55)); animation: v3gl 1.8s ease-in-out infinite; }
  .v3load .pc { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; color: #f3dca8; }
  .v3load .cap small { display: block; font-size: 12px; font-weight: 400; color: rgba(238,241,245,.62); margin-top: 1px; }
  @keyframes v3in { to { opacity: 1; } }
  @keyframes v3gl { 50% { opacity: .72; } }
  @media (prefers-reduced-motion: reduce) { .v3load .pr { animation: none; } }
  /* a kicsiben mutatott másik szint (a keret bal felső sarkában): nem kezelhető, koppintásra helycsere (a keret), lágyan mozdul */
  :host([mini]) .ov, :host([mini]) .ov * { pointer-events: none !important; }
  :host([mini]) .pic { cursor: pointer; }
  :host([mini]) .v3load { display: none; }
  :host([noanim]) .pic { transition: none !important; } /* szintcserénél a keret animál (FLIP), a méret ne fusson át */
  .pic canvas.v3d.fade { opacity: 0; transition: opacity .7s ease; }
  .pic canvas.v3d.fade.on { opacity: 1; }
  .v3msg { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; padding: 10px 16px;
    background: rgba(8, 12, 20, .72); color: #e9eef5; font-size: 14px; pointer-events: none;  border-radius: var(--d-r-block); }`;
