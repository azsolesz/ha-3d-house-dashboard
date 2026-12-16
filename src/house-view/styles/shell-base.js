// A kártya alapelrendezése és a köd a 3D-s vászon mögött.
export const SHELL_BASE_CSS = `
        ha-card { overflow: hidden; }
        .wrap { position: relative; display: flex; flex-direction: column; gap: 10px; height: 100%; }
        .stage {
          position: relative; flex: 1; min-width: 0; min-height: 0; width: 100%; container-type: size;
          display: flex; align-items: center; justify-content: center;
        }
        .pic {
          position: relative; isolation: isolate; overflow: hidden;
          width: min(100cqw, 160cqh); height: min(100cqh, 62.5cqw);
        }
        .pic img {
          position: absolute; inset: 0; width: 100%; height: 100%;
          object-fit: cover; pointer-events: none; user-select: none;
          opacity: 0; transition: opacity .4s;
        }
        /* a köd (.fog) a 3D-s vászon (canvas.v3d, z-index 0) mögött, maszk nélkül: a ház takarja */
        /* a ködfoltok egy 140 %-os belső rétegen, eltolással (transform) mozognak – a grafikus processzoron, újrarajzolás nélkül
           (a háttérpozíció animálása minden képkockán újrarajzolt, és köd nélkül is futott). Csak köd idején fut, egyébként szünetel
           (a szünet nem nulláz: az elhalványuláskor nem ugrik). A mozgás ugyanaz, mint a régi 0% 40% → 100% 60% háttérpozíció. */
        .fog {
          position: absolute; inset: 0; pointer-events: none; z-index: -1; opacity: 0; transition: opacity 2.5s; overflow: hidden;
        }
        .fog::before {
          content: ""; position: absolute; left: 0; top: 0; width: 140%; height: 140%; will-change: transform;
          background:
            radial-gradient(38% 26% at 22% 32%, rgba(225,229,234,.6), transparent 70%),
            radial-gradient(34% 24% at 72% 58%, rgba(225,229,234,.55), transparent 70%),
            radial-gradient(48% 30% at 48% 88%, rgba(225,229,234,.55), transparent 70%),
            radial-gradient(30% 22% at 85% 18%, rgba(225,229,234,.45), transparent 70%),
            rgba(205,210,216,.22);
          transform: translate(0, -11.43%); animation: fogd 45s ease-in-out infinite alternate; animation-play-state: paused;
        }
        .fog.on::before { animation-play-state: running; }
        /* köd nélkül (az elhalványulás után) rejtett: a 140 %-os, will-change-es belső réteg ne tartson háttértárat */
        .fog:not(.on) { visibility: hidden; transition: opacity 2.5s, visibility 0s 2.5s; }
        .fog.on { opacity: .85; }
        .fog.on.n { opacity: .4; filter: brightness(.55); }
        @keyframes fogd { from { transform: translate(0, -11.43%); } to { transform: translate(-28.57%, -17.14%); } }
        @media (prefers-reduced-motion: reduce) { .fog::before { animation: none; } }`;
