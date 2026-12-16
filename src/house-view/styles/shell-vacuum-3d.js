// A Poros robot a képre vetítve (padló, test, tető, felirat) és a TV-képernyő.
export const SHELL_VACUUM_3D_CSS = `
        /* Poros: a robot síkjai (padló, test, tető) matrix3d-vel a képre vetítve; a síkon 1 px = 1 cm */
        .vac { position: absolute; inset: 0; z-index: 1; pointer-events: none; transition: opacity .6s;
          --vc: #7ec4e6; --vr: 126,196,230; --vtop: #f4f6f8; --vtop2: #c9cfd5; --vside: #8d969e; --vbase: #3b4148; }
        .vac.blk { --vtop: #3a3f45; --vtop2: #1f2327; --vside: #2a2e33; --vbase: #17191c; }
        /* dokkolva a robot rétege nem csak átlátszó, hanem rejtett is (a 0,6 mp-es elhalványulás után), így a WebKit
           nem fest és nem tart háttértárat a 4 síknak. A sík doboza 0 × 0 (a tartalma túllóg, a matrix3d és a transform-origin ugyanaz): a 1100 × 1600 px-es
           síkok iPhone-on (3-szoros pixelsűrűség) síkonként ~60 MB háttértárat kaphattak, akkor is, amikor a robot nem látszott */
        .vac { transition: opacity .6s, visibility 0s; }
        .vac.off { opacity: 0; visibility: hidden; transition: opacity .6s, visibility 0s .6s; }
        .vac .vpl { position: absolute; left: 0; top: 0; width: 0; height: 0; overflow: visible; transform-origin: 0 0; }
        .vac .vb { position: absolute; left: 0; top: 0; width: 0; height: 0; }
        .vac .vb > i { position: absolute; left: calc(var(--R) * -1px); top: calc(var(--R) * -1px);
          width: calc(var(--R) * 2px); height: calc(var(--R) * 2px); border-radius: 50%; box-sizing: border-box; }
        /* padló: árnyék, szívás-hullám, oldalkefe; a test alsó korongja */
        .vac .vb > i.sh { transform: translate(3px, 4px) scale(1.25); background: radial-gradient(closest-side, rgba(0,0,0,.5), rgba(0,0,0,.22) 70%, transparent); }
        .vac .vb > i.rp { border: 2px solid rgba(var(--vr), .7); opacity: 0; }
        .vac.run.fx .vb > i.rp { animation: vrip 2.4s ease-out infinite; }
        .vac.run.fx .vb > i.rp + i.rp { animation-delay: -1.2s; }
        @keyframes vrip { 0% { transform: scale(1); opacity: .8; } 100% { transform: scale(2.3); opacity: 0; } }
        .vac .vb > i.br { --R: var(--Rb); left: calc(var(--R) * -1px + var(--bx) * 1px); top: calc(var(--R) * -1px + var(--by) * 1px);
          background: repeating-conic-gradient(rgba(60,60,60,.85) 0 7deg, transparent 7deg 120deg); opacity: .9; }
        .vac.run.fx .vb > i.br { animation: vspin .45s linear infinite; }
        @keyframes vspin { to { transform: rotate(-360deg); } }
        .vac .vb > i.bd { background: var(--vbase); }
        .vac .vb.m > i.bd { background: var(--vside); }
        /* tető: fedlap, ütköző elöl (+x irány), lidar-torony, állapotfény a perem körül */
        .vac .vb > i.tp { background: radial-gradient(circle at 38% 34%, var(--vtop) 0 45%, var(--vtop2) 100%);
          box-shadow: inset 0 0 0 1.5px rgba(var(--vr), .95), 0 0 7px rgba(var(--vr), .8); }
        .vac .vb > i.bm { border: 3px solid transparent; border-right-color: rgba(30,32,36,.75); transform: rotate(0deg) scale(.96); }
        .vac .vb > i.ld { --R: var(--Rl); left: calc(var(--R) * -1px - var(--Rl) * .4px); top: calc(var(--R) * -1px);
          background: radial-gradient(circle at 40% 35%, #6b737b, #2b2f34 70%); box-shadow: 0 0 0 1px rgba(0,0,0,.35); }
        .vac.run.fx .vb > i.ld::after { content: ""; position: absolute; inset: -2px; border-radius: 50%;
          background: conic-gradient(rgba(var(--vr), .9) 0 40deg, transparent 40deg); animation: vspin 1.2s linear infinite reverse; }
        /* az állapotfény nem a fedlap árnyékát animálja (szünetben, hibánál, hazaúton folyamatos festés: 10 mp alatt 1205);
           a fedlap halvány alapfényt kap, az erős fény egy előre megrajzolt gyűrűn (::after) van, annak az átlátszósága lélegzik */
        .vac.fx:not(.run) .vb > i.tp { box-shadow: inset 0 0 0 1.5px rgba(var(--vr), .35), 0 0 2px rgba(var(--vr), .2); }
        .vac.fx:not(.run) .vb > i.tp::after { content: ""; position: absolute; inset: 0; border-radius: 50%; pointer-events: none;
          box-shadow: inset 0 0 0 1.5px rgba(var(--vr), .9), 0 0 9px 1px rgba(var(--vr), .9); animation: vled 2.6s ease-in-out infinite; }
        .vac.err.fx .vb > i.tp::after { animation-duration: .9s; }
        .vac.occ .vb > i.tp::after { display: none; }
        @keyframes vled { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
        .vac .vb { transition: translate 0s linear, rotate .7s ease; }
        /* a közeli fal takarja: „röntgen” – csak a körvonal, szaggatottan */
        .vac.occ .vb > i:not(.tp) { opacity: 0; }
        .vac.occ .vb > i.tp { background: rgba(var(--vr), .14); border: 2px dashed rgba(255,255,255,.85); box-shadow: 0 0 6px rgba(var(--vr), .7); }
        .mk.vnear { opacity: .3; } /* a robot és a címkéje alá eső szobaikon (lásd vacuum.js _fadeMarks) */
        .vac svg.vrt { position: absolute; left: 0; top: 0; overflow: visible; }
        .vac svg.vrt path { fill: none; stroke: rgba(var(--vr), .85); stroke-width: 5; stroke-linecap: round; stroke-dasharray: 2 16; opacity: 0; transition: opacity .6s; }
        .vac.ret svg.vrt path { opacity: 1; }
        /* a pontsor áll (a stroke-dashoffset-es „menetelés” festés minden képkockán: 10 mp alatt 1806), és egy
           fénypont (.vcm, üstökös-csóvával) fut rajta végig a robottól a dokkig – ez mutatja az irányt, csak eltolással (vacuum.js: --cx / --cy) */
        .vac .vcm { position: absolute; left: 0; top: 0; width: 96px; height: 30px; margin: -15px 0 0 -80px; border-radius: 50%; opacity: 0; pointer-events: none;
          background: radial-gradient(ellipse 16% 46% at 83% 50%, #fff 0%, #fff 45%, rgba(var(--vr), 1) 75%, transparent 100%),
            radial-gradient(ellipse 30% 100% at 83% 50%, rgba(var(--vr), .55), transparent), linear-gradient(90deg, transparent, rgba(var(--vr), .7) 78%, transparent 88%) center / 100% 30% no-repeat;
          transform-origin: 80px 15px; } /* nagyobb, fényes fejű üstökös (az első változat a felvételen alig látszott) */
        .vac.ret.fx .vcm { animation: vcm 1.8s cubic-bezier(.45,0,.35,1) infinite; }
        @keyframes vcm { 0% { transform: translate(var(--cx0), var(--cy0)) rotate(var(--ca)) scale(.5); opacity: 0; } 15% { opacity: 1; } 80% { opacity: 1; }
          100% { transform: translate(var(--cx1), var(--cy1)) rotate(var(--ca)) scale(1); opacity: 0; } }
        /* felirat a robot fölött (képernyő-síkban); koppintásra a porszívó vezérlője */
        /* a robot 44 × 44 px-es érintési felülete nem lehet a szobajelölők fölött (különben takarítás közben
           a halványított jelölőre koppintva a Poros-ablak nyílna meg): a .vlb-nek nincs saját z-indexe, és a réteg elejére kerül (stage.js): a felület
           (.hit) a jelölők és a kamerapöttyök alatt van – ahol átfednek, a koppintás és a hosszú nyomás a jelölőé –, a robot közepe (.hc, 24 px) és a
           felirat (.tag) a z-indexével felül marad, így a robotra koppintva továbbra is a Poros-ablak nyílik */
        .vlb { position: absolute; width: 0; height: 0; transition: left 0s linear, top 0s linear, opacity .4s; }
        .vlb .hit { position: absolute; left: -22px; top: -22px; width: 44px; height: 44px; border-radius: 50%; cursor: pointer;
          -webkit-tap-highlight-color: transparent; }
        .vlb .hit .hc { position: absolute; left: 10px; top: 10px; width: 24px; height: 24px; border-radius: 50%; z-index: 1; }
        .vlb .tag { position: absolute; z-index: 2; left: 0; bottom: 16px; transform: translateX(-50%); display: flex; align-items: center; gap: 6px;
          white-space: nowrap; font-size: var(--fs-xs); font-weight: 500; line-height: 1.25; --mdc-icon-size: 16px;
          color: #fff; pointer-events: none; transition: opacity .4s;  border: 0; border-radius: var(--d-r-inner); padding: 5px 10px 5px 8px; background: rgba(12,15,20,.66); box-shadow: inset 0 0 0 1px rgba(var(--vr), .5); }
        .vlb .tag > div { display: flex; flex-direction: column; }
        .vlb .tag .ic { align-items: center; }
        .vlb .tag .ic ha-icon { color: var(--vc); }
        .vlb .tag .ic b { font-size: var(--fs-xs); font-weight: 500; line-height: 1; color: rgba(255,255,255,.7); }
        .vlb .tag .ic b:empty { display: none; }
        .vlb .tag .ic b.low { color: var(--c-crit); }
        .vlb .tag small { font-size: var(--fs-xs); color: rgba(255,255,255,.7); }
        .vlb .tag small:empty { display: none; }
        .vlb.dock .tag, .vlb.off { opacity: 0; }
        .vlb.off .hit { pointer-events: none; }
        /* TV: a futó alkalmazás a képernyőn (320 × 180-as elem, matrix3d-vel a képernyő négyszögére – lásd tv.js place3d) */
        .tvs { position: absolute; left: 0; top: 0; width: 320px; height: 180px; transform-origin: 0 0; z-index: 1; pointer-events: none;
          display: grid; place-items: center; opacity: 0; transition: opacity .8s; overflow: hidden; --mdc-icon-size: 128px;
          background: radial-gradient(ellipse at 50% 55%, rgba(var(--tc), .55), rgba(var(--tc), .14) 55%, rgba(8,8,12,.92) 100%); }
        .tvs.on { opacity: 1; }
        .tvb { position: absolute; left: 0; top: 0; width: 320px; height: 180px; transform-origin: 0 0; background: #07080b; opacity: 0; pointer-events: none; }
        .tvs:not(.on) { transition-duration: .5s; } /* kikapcsoláskor a képcső-mozdulat (tv.js tv.js _crt, 0,7 mp) végére a réteg már átlátszó */
        .tvs ha-icon { color: #fff; filter: drop-shadow(0 0 14px rgba(var(--tc), 1)); }
        /* eredeti logó fehér képernyőn; a .pic img alapszabálya (átlátszó, teljes képes réteg) itt ne érvényesüljön */
        .tvw { position: absolute; inset: 0; z-index: 1; pointer-events: none;
          transition: opacity .25s ease-out; } /* takarásból előbújva lágyan jön elő (tv.js) – elrejtéskor azonnal (.occ3) */
        .tvs.lg { background: radial-gradient(ellipse at 50% 50%, #fff 55%, #e9edf3 100%); }
        /* fix méret, mindkét irányban középen (százalékos magasságnál a böngésző a négyzetes SVG-k 150 × 150-es alapméretét vette,
           és a logó a képernyő alja felé csúszott) */
        .pic .tvs img { position: absolute; inset: 0; margin: auto; width: 230px; height: 115px; object-fit: contain; opacity: 1; transition: none; }
        /* a lassan úszó színátmenet nem a háttérpozíciót animálja (festés), hanem egy háromszoros szélességű belső réteg
           (::before) csúszik – ugyanaz a látvány, a videokártyán */
        .tvs.calm { background: none; }
        .tvs.calm::before { content: ""; position: absolute; left: 0; top: 0; width: 300%; height: 100%; background: linear-gradient(120deg, rgba(60,90,200,.85), rgba(150,80,200,.75), rgba(40,140,170,.85)); }
        .tvs.calm > * { position: relative; }
        .pic.fx .tvs.calm.on::before { animation: tvcalm 24s ease-in-out infinite alternate; }
        @keyframes tvcalm { from { transform: translateX(0); } to { transform: translateX(-66.66%); } }
        @media (prefers-reduced-motion: reduce) { .pic.fx .tvs.calm.on::before { animation: none; } }`;
