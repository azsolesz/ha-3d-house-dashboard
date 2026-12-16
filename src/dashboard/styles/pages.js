// Oldalak a Több lapról.
export const PAGES_CSS = `
      /* oldalak a Több lapról: a ház fölött, HA-kártyákkal */
      .page { position: absolute; inset: 0; z-index: 8; display: none; flex-direction: column;
        background: radial-gradient(120% 80% at 50% 20%, #172231 0%, #0b1018 60%, #06090d 100%); }
      .page.on { display: flex; animation: pgin .32s var(--ease-out); }
      @keyframes pgin { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
      /* a tartalom a fejléc alá görög; görgetés közben (.sc) a fejléc matt üvegsáv lesz, nyugalomban átlátszó (iOS-szerű) */
      .pg-h { position: absolute; left: 0; right: 0; top: 0; z-index: 2; display: flex; align-items: center; gap: 14px; padding: 22px 24px 14px;
        border-bottom: 1px solid transparent; }
      /* az üvegsáv külön rétegen úszik be: csak az átlátszósága animál, az elmosás nem (az minden képkockán újrafestene) */
      .pg-h::after { content: ""; position: absolute; inset: 0 0 -1px; z-index: -1; pointer-events: none;
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: 0 8px 24px rgba(0,0,0,.28); background: var(--d-pop-bg);
        opacity: 0; visibility: hidden; transition: opacity .3s, visibility 0s .3s; }
      .page.sc .pg-h::after { opacity: 1; visibility: visible; transition: opacity .3s; }
      .page.sc .pgx {  background: var(--d-raised); -webkit-backdrop-filter: none; backdrop-filter: none; }
      .pg-h h1 { margin: 0;  font-size: 28px; font-weight: 600; letter-spacing: -.01em;  text-shadow: 0 1px 2px rgba(0,0,0,.35), 0 2px 14px rgba(0,0,0,.3); }
      .pgx { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 28px; /* a kártyák üvege */
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); transition: transform .12s;  border: 0; background: var(--glass-bg); box-shadow: var(--d-hl), var(--d-glass-sh); }
      .pgx:active { transform: scale(.94); }
      .pg-b { position: absolute; inset: 0; overflow: auto; padding: 96px 24px 32px; scrollbar-width: none; } /* felül: a fejléc magassága (22 + 56 + 14) + 4 */
      /* a Rendszer oldal csempéi a saját szakaszukhoz görgetnek: a cél a fejléc alá érkezzen, ne mögé */
      .pg-b { scroll-padding-top: 96px; }
      .hac { display: grid; grid-template-columns: repeat(var(--cols, auto-fill), minmax(280px, 1fr)); gap: 14px; align-items: start; }
      .hac > * { min-width: 0; }
      /* oldal megnyitásakor a csempék lépcsőzetesen úsznak be (egyszeri, a beszúráskor) */
      .page.on .hac > * { animation: pgc .6s cubic-bezier(.22,.61,.36,1) backwards; }
      .page.on .hac > :nth-child(2) { animation-delay: 50ms; } .page.on .hac > :nth-child(3) { animation-delay: 100ms; }
      .page.on .hac > :nth-child(4) { animation-delay: 150ms; } .page.on .hac > :nth-child(5) { animation-delay: 200ms; }
      .page.on .hac > :nth-child(6) { animation-delay: 250ms; } .page.on .hac > :nth-child(7) { animation-delay: 300ms; }
      .page.on .hac > :nth-child(n+8) { animation-delay: 350ms; }
      @keyframes pgc { from { opacity: 0; transform: translateY(18px) scale(.97); } to { opacity: 1; transform: none; } }
      @media (prefers-reduced-motion: reduce) { .page.on .hac > * { animation: none; } }
      .hac > .full { grid-column: 1 / -1; }`;
