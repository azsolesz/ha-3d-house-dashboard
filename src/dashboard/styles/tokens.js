// Design tokenek és a Mushroom / HA színek.
export const TOKENS_CSS = `
      /* prémium tokenek – üveg, egy márkaszín (pezsgő) + tompított állapotszínek, betűskála, koncentrikus lekerekítés
         (belső sugár = külső − belső margó). A betű helyi (www/fonts/inter), internet nélkül is; ha nincs, Roboto. */
      :host { display: block; position: relative; width: 100%; height: 100vh; overflow: hidden; color: #eef1f5;
        /* a --house-font nem hivatkozhat a lent felülírt --paper-font-body1_-_font-family-re (körkörös változó → érvénytelen → Roboto volt) */
        --house-font: "Inter", Roboto, system-ui, sans-serif; font-family: var(--house-font);
        --ha-font-family-body: var(--house-font); --ha-font-family-heading: var(--house-font); --paper-font-common-base_-_font-family: var(--house-font);
        --paper-font-body1_-_font-family: var(--house-font); --mdc-typography-font-family: var(--house-font);
        --c-accent: #e6c27a; --rgb-accent: 230,194,122;
        --c-light: #f0c674; --c-heat: #f08a5d; --c-cool: #6fa8dc; --c-device: #a99bd6; --c-cover: #b8c4d0; --c-warn: #f2b84b; --c-crit: #ef6b5e; --c-hum: #7ec4e6;
        /* a Mushroom-kártyák névvel adott színei (red, amber …) ugyanerre a palettára */
        --mush-rgb-red: 239,107,94; --mush-rgb-orange: 232,161,90; --mush-rgb-deep-orange: 240,138,93; --mush-rgb-amber: 242,184,75; --mush-rgb-yellow: 240,198,116;
        --mush-rgb-green: 140,197,154; --mush-rgb-light-green: 163,209,174; --mush-rgb-teal: 230,194,122; --mush-rgb-cyan: 126,196,230; --mush-rgb-light-blue: 126,196,230;
        --mush-rgb-blue: 111,168,220; --mush-rgb-purple: 169,155,214; --mush-rgb-deep-purple: 169,155,214; --mush-rgb-grey: 154,163,173;
        /* a HA saját alapszínei is erre a palettára (szabványos HA-kártyák, mini-graph, termosztát az oldalakon) */
        --red-color: #ef6b5e; --deep-orange-color: #f08a5d; --orange-color: #e8a15a; --amber-color: #f2b84b; --yellow-color: #f0c674; --green-color: #8cc59a;
        --light-green-color: #a3d1ae; --teal-color: #b8c4d0; --cyan-color: #7ec4e6; --light-blue-color: #7ec4e6; --blue-color: #6fa8dc; --purple-color: #a99bd6;
        --deep-purple-color: #a99bd6; --grey-color: #9aa3ad; --state-climate-heat-color: #f08a5d; --state-climate-cool-color: #6fa8dc;
        --glass-bg: var(--house-glass-bg, rgba(16,20,28,.55)); --glass-bg-2: rgba(14,18,25,.74);
        --glass-hl: inset 0 1px 0 rgba(255,255,255,.10); --glass-sh: 0 10px 30px rgba(0,0,0,.35); --glass-sh-s: 0 4px 14px rgba(0,0,0,.28);
        --surf-1: var(--glass-bg); --txt-3: rgba(255,255,255,.56); /* .66 / .48 → kontraszt */
        --fs-xs: 12px; --fs-s: 14px; --fs-m: 17px; --fs-l: 22px; --fs-xl: 34px;
          --fs-clock: 144px; /* az óra 120 → 144 px, a blokk többi része vele arányosan (×1,2) */
        --r-panel: 28px; --r-tile: 18px; --r-inner: 12px; --r-pill: 999px;
        --ease-out: cubic-bezier(.2,.8,.2,1); font-variant-numeric: tabular-nums; font-feature-settings: "tnum", "cv11"; -webkit-tap-highlight-color: transparent; }`;
