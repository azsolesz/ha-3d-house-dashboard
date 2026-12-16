// A kameranapló: jelvény, szűrősáv, idővonal, napló ablak, lista.
export const SHELL_CAMERA_LOG_CSS = `
        /* kameranapló: jelvény a kamerajelölőn, napló gomb a kamera ablakában, napló ablak */
        /* mint az értesítés-chip jelvénye (sötét üveg, vékony világos keret, színes szám), kisebb méretben */
        .cdot .nb { position: absolute; top: -6px; right: -8px; min-width: 17px; height: 17px; padding: 0 4px; box-sizing: border-box; border-radius: var(--r-pill);
          font-size: var(--fs-xs); font-weight: 600; text-align: center; color: #eef1f5;
          -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); cursor: pointer; z-index: 1;  border: 0; line-height: 17px; background: rgba(12,15,20,.72); font-variant-numeric: tabular-nums; }
        /* a jelvény érintési felülete csak kifelé (fel, jobbra) bővül – az inset: -8px a pötty látható körének kb. negyedét
           takarná (nyitott kameraablaknál a közepét is), és a pöttyre koppintva az élőkép helyett a napló nyílna */
        .cdot .nb::after { content: ""; position: absolute; inset: -10px -10px 0 0; }
        .cdot .nb.p {  background: rgb(var(--d-accent)); color: #1a1d22; font-weight: 700; -webkit-backdrop-filter: none; backdrop-filter: none; } /* személy volt: pezsgő keret (a kamera személy-színe), a szám fehér marad */
        .cdot .nb.al { background: rgb(var(--d-crit)); color: #fff; font-weight: 700; -webkit-backdrop-filter: none; backdrop-filter: none; } /* meg nem nézett veszélyt jelző hang */
        .cdot .nb[hidden] { display: none; }
        /* napló szűrősáv: ‹ időszak › + Szűrő; a panel lebegve a kép fölött */
        .pop .rs[data-k="flt"] { position: relative; z-index: 3; }
        .pop .lgcb { flex: none;
          font: inherit; font-weight: 500; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
          --mdc-icon-size: 17px; -webkit-tap-highlight-color: transparent; transition: transform var(--press-t, .1s) ease-out, background .2s; }
        .pop .lgcb:active { transform: scale(var(--press-scale));  background: var(--d-pressed); }
        /* a falitableten legalább 44 px magas érintési felület (a látvány nem változik): Élőkép, Alaphelyzet / Kész
           (az ::after a keret belső élétől számít: a 34 px-es gombon 6 + 1 px keret = 5 px-rel nyúlik túl) */
        .pop .lgcb, .pop .lgpf button { position: relative; }
        .pop .lgcb::after, .pop .lgpf button::after { content: ""; position: absolute; inset: -6px -1px; }
        .pop .lgflt { position: relative; }
        .pop .lgbar { display: flex; align-items: center;  gap: 8px; }
        .pop .lgbar button {
          font: inherit; display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
          --mdc-icon-size: 18px; -webkit-tap-highlight-color: transparent; transition: background .2s, box-shadow .2s, opacity .2s; }
        .pop .lgbar button:active:not(:disabled) { transform: scale(var(--press-scale)); }
        .pop .lgbar button:disabled { cursor: default; }
        .pop .lgbar .lgnav { flex: none; justify-content: center; --mdc-icon-size: 22px; }
        .pop .lgbar .lgdate { flex: 1; min-width: 0; }
        .pop .lgdate span { font-weight: 600; white-space: nowrap; }
        .pop .lgdate small { flex: 1; min-width: 0; text-align: left; color: var(--txt-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
          font-variant-numeric: tabular-nums; }
        .pop .lgdate .dd { color: var(--txt-2); transition: transform .2s; }
        .pop .lgdate.on .dd { transform: rotate(180deg); }
        .pop .lgbar .lgfb { flex: none; }
        .pop .lgfb.act:not(.on) {  box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .45); }
        .pop .lgfb b { min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: var(--r-pill); display: grid; place-items: center;
          font-size: var(--fs-xs); }
        /* max. 460 px – a magasabb chipekkel telefonon (több sor) is görgetés nélkül kifér */
        .pop .lgpan { position: absolute; left: 0; right: 0; top: calc(100% + 6px); max-height: min(460px, 60vh);
          overflow-y: auto; scrollbar-width: thin;
          animation: lgpan .18s ease-out;  padding: 16px 16px 14px; border: 0; border-radius: 22px; background: linear-gradient(180deg, rgba(24,28,36,.86), rgba(14,17,23,.9)); -webkit-backdrop-filter: var(--d-blur); backdrop-filter: var(--d-blur); box-shadow: var(--d-hl), inset 0 0 0 1px var(--d-line), 0 18px 44px rgba(0,0,0,.55); }
        @keyframes lgpan { from { opacity: 0; transform: translateY(-6px); } }
        .pop .lgpt {  margin-top: 16px; }
        .pop .lgpt:first-child {  margin-top: 0; }
        .pop .lgpan .lgchips {  margin-top: 8px; }
        .pop .lgchips button.z:not(.on) { opacity: .45; }
        .pop .lgdrow { display: flex; gap: 8px; margin-top: 6px; align-items: center; flex-wrap: wrap; }
        .pop .lgdin { flex: 1 1 150px; min-width: 0; box-sizing: border-box;
          color: #fff; font: inherit; color-scheme: dark; }
        .pop .lgdrow .vseg { flex: 1 1 180px; }
        .pop .lgpf { display: flex; justify-content: space-between; gap: 8px; margin-top: 14px; }
        .pop .lgpf button {
          font: inherit; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; --mdc-icon-size: 16px; -webkit-tap-highlight-color: transparent; }
        .pop .lgpf button:disabled { cursor: default; }
        .pop .lgday {  padding: 12px 8px 6px 14px; }
        .pop .lgday:first-child {  padding-top: 6px; }
        /* a szűrő-chipek 30 → 34 px magasak, a sorok között 8 px; az érintési felület (::after, a keret belső élétől) a sor- és
           oszlopközök feléig nyúlik: 42 px magas, a szomszéd chipre nem lóg rá */
        .pop .lgchips { display: flex; gap: 8px 6px; margin-top: 8px; flex-wrap: wrap; }
        .pop .lgchips button { position: relative; }
        .pop .lgchips button::after { content: ""; position: absolute; inset: -5px -4px; }
        .pop .lgchips button {
          font: inherit; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; --mdc-icon-size: 15px; -webkit-tap-highlight-color: transparent; }
        .pop .lgchips button b { font-weight: 600; }
        .pop .lgchips button.on b {  color: #fff; }
        .pop .lgchips button:active { transform: scale(var(--press-scale)); }
        .pop .lgnone .lgall, .pop .lglist > .lgall { margin: 10px auto 0; display: flex; }
        .pop .lgpic { position: relative; overflow: hidden; background: linear-gradient(160deg, #1c2430, #10151c);  border: 0; border-radius: var(--d-r-block); }
        .pop .lgpic .lgbg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; filter: brightness(.55) saturate(.6); }
        .pop .lgpic .lgsvg, .pop .lgpic .lgsvg svg { position: absolute; inset: 0; width: 100%; height: 100%; }
        .pop .lgsvg polyline { fill: none; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke;
          filter: drop-shadow(0 0 2px rgba(0,0,0,.8)); pointer-events: none; }
        .pop .lgsvg polyline.sel { stroke-width: 4; }
        .pop .lgsvg polyline.hit { stroke: transparent; stroke-width: 18; pointer-events: stroke; filter: none; cursor: pointer; }
        .pop .lgsvg circle { stroke: rgba(0,0,0,.6); stroke-width: 1; vector-effect: non-scaling-stroke; }
        .pop .lgsvg circle.end { cursor: pointer; }
        .pop .lgsvg g { transition: opacity .25s; }
        .pop .lgsvg circle.fr { animation: lgfr 1s ease-out infinite; transform-box: fill-box; transform-origin: center; }
        @keyframes lgfr { 50% { transform: scale(1.5); } }
        .pop .lgpic .lgclip { position: absolute; inset: 0; display: none; background: #000; }
        .pop .lgpic.clip .lgclip { display: block; }
        .pop .lgclip video { width: 100%; height: 100%; object-fit: contain; }
        .pop .lgwait { position: absolute; inset: 0; display: grid; place-items: center; color: var(--txt-2); font-size: var(--fs-s); }
        .pop .lgback { position: absolute; top: 8px; left: 8px; display: flex; align-items: center; gap: 5px;
          font: inherit; color: #eee; cursor: pointer; --mdc-icon-size: 16px; }
        /* idővonal a napló képén (camera-log.js _logTimelineHtml) – az útvonalak és a lenti idősáv helyett. Tengely, órajelek, az események
           ikonjai a kezdésük idején (pálcával a tengelyre), megnézve halványabban; koppintásra a videó */
        .pop .lgtv { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10,13,18,.30) 0%, rgba(10,13,18,.55) 62%, rgba(10,13,18,.92) 100%); }
        .pop .lgtv .lgax { position: absolute; height: 2px; margin-top: -1px; border-radius: 1px; background: rgba(255,255,255,.35); }
        .pop .lgtv .lgtk { position: absolute; width: 1px; height: 6px; margin-left: -.5px; background: rgba(255,255,255,.45); }
        .pop .lgtv .lgtx { position: absolute; transform: translateX(-50%); font-size: 11px; color: rgba(255,255,255,.72); font-variant-numeric: tabular-nums; white-space: nowrap; }
        .pop .lgtv .lgst { position: absolute; width: 2px; margin-left: -1px; background: rgba(var(--c), .55); }
        .pop .lgtv .lgev { position: absolute; transform: translateX(-50%); padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
          background: linear-gradient(rgba(var(--c), .26), rgba(var(--c), .26)), rgb(28,32,38); box-shadow: inset 0 0 0 1.5px rgba(var(--c), .75), 0 2px 8px rgba(0,0,0,.35); color: rgb(var(--c));
          animation: lgevin .36s cubic-bezier(.2,.9,.3,1.2) both; }
        .pop .lgtv .lgev ha-icon { width: var(--mdc-icon-size); height: var(--mdc-icon-size); display: flex; }
        .pop .lgtv .lgev .lgevt { position: absolute; bottom: calc(100% + 2px); left: 50%; transform: translateX(-50%); font-size: 11px; font-weight: 600; line-height: 13px;
          color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.8); font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
        .pop .lgtv .lgev.seen .lgevt { color: rgba(255,255,255,.7); font-weight: 500; }
        .pop .lgtv .lgev.seen { background: rgb(28,32,38); box-shadow: inset 0 0 0 1px rgba(var(--c), .4), 0 2px 8px rgba(0,0,0,.35); color: rgba(var(--c), .7); } /* telt: a pálca nem látszik át */
        .pop .lgtv .lgev:active { transform: translateX(-50%) scale(.92); }
        .pop .lgtv .lgev b { position: absolute; right: -5px; top: -5px; min-width: 16px; height: 16px; padding: 0 4px; box-sizing: border-box; border-radius: 8px;
          background: var(--c-accent); color: #1a1d22; font-size: 10px; font-weight: 700; line-height: 16px; text-align: center; }
        .pop .lgtv .lgtv0 { position: absolute; inset: 0 0 40px; display: grid; place-items: center; color: rgba(255,255,255,.72); font-size: var(--fs-s); }
        @keyframes lgevin { from { opacity: 0; transform: translateX(-50%) scale(.6); } }
        .pop .lgtv.noin .lgev { animation: none; } /* csak az időszak első rajzán úsznak be (camera-log.js _logTimelineHtml) */
        @media (prefers-reduced-motion: reduce) { .pop .lgtv .lgev { animation: none; } }
        /* az idősáv csúszkája 16 helyett 44 px magas érintési felületet kap; a negatív margó miatt a sáv helye és a sor magassága
           nem változik (a csúszka a jelek és a feliratok fölé nyúlik, ezért kerül előre) */
        .pop .lglist { padding: 4px; max-height: 210px; overflow-y: auto; scrollbar-width: thin; }
        /* a napló ablak: a fejléc, a szűrő, a kép és az idősáv nem zsugorodik (a .pop magassága a kártyához kötött) */
        .pop.lgp > .hd, .pop.lgp .lgl > .rs { flex: none; }
        .pop.lgp .lgcols, .pop.lgp .lgl { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
        .pop.lgp.lgw .lgcols { display: grid; grid-template-columns: var(--lgw) minmax(0, 1fr); gap: 12px; }
        .pop.lgp.lgw .lgr { position: relative; min-height: 0; }
        .pop.lgp.lgw .lgr > .rs { position: absolute; inset: 0; display: flex; flex-direction: column; }
        .pop.lgp.lgw .lglist { flex: 1; min-height: 0; max-height: none; }
        .pop .lgrow { display: grid; grid-template-columns: 40px 22px minmax(0, 1fr) 22px; align-items: center; gap: 8px;
          cursor: pointer; --mdc-icon-size: 18px; -webkit-tap-highlight-color: transparent;  padding: 8px 10px 8px 16px; border-radius: var(--d-r-inner); font-size: 15px; }
        .pop .lgrow b { font-weight: 600; font-variant-numeric: tabular-nums; }
        .pop .lgrow span { display: flex; flex-direction: column; min-width: 0; }
        .pop .lgrow small { color: var(--txt-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pop .lgrow .pl { color: var(--txt-2); }
        .pop .lgrow.fut { opacity: .35; }
        .pop .lgnone { padding: 14px; text-align: center; color: var(--txt-2);  font-size: 13px; }
        /* megnézve / új: az új eseménynél pezsgő pötty az idő előtt és félkövér név; a megnézett halvány, pipával, az útvonala szaggatott */
        .pop .lgrow.new b { position: relative; }
        .pop .lgrow.new b::before { content: ""; position: absolute; left: -9px; top: 50%; width: 6px; height: 6px; margin-top: -3px; border-radius: 50%;
          background: var(--c-accent); box-shadow: 0 0 6px rgba(var(--rgb-accent), .8); }
        .pop .lgrow.new span { font-weight: 600; }
        .pop .lgrow.seen { color: var(--txt-2); }
        .pop .lgrow.seen b { font-weight: 500; }
        .pop .lgrow.seen .pl { color: rgba(var(--rgb-accent), .8); }
        .pop .lgsvg polyline.seen { stroke-dasharray: 4 4; stroke-width: 2; }
        .pop .lgh { display: flex; align-items: center; justify-content: space-between; gap: 8px;  margin-right: 2px; }
        .pop .lgh em { font-style: normal;  color: rgb(var(--d-accent)); }
        .pop .lgall { border-radius: var(--r-pill);
          color: #fff; font: inherit; letter-spacing: 0; text-transform: none; display: inline-flex; align-items: center; gap: 4px;
          cursor: pointer; --mdc-icon-size: 15px; -webkit-tap-highlight-color: transparent; }
        .pop .lgall:active { transform: scale(var(--press-scale)); }
        /* a lista fejléce egy sorban marad (a cím szükség esetén „…”-tal rövidül), a „Mind megnézve” felirata nem törik két sorba (különben a keskeny oszlopban kilógna a pirulából); a gomb érintési felülete 44 px magas */
        .pop .lgh > span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pop .lgall { flex: none; white-space: nowrap; position: relative; }
        .pop .lgall::after { content: ""; position: absolute; inset: -10px -3px; }
        @media (prefers-reduced-motion: reduce) { .pop .lgsvg circle.fr { animation: none; } }`;
