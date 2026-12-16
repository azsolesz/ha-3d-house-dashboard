// Felugró ablak design tokenek.
export const SHELL_POPUP_TOKENS_CSS = `
        /* ---- felugró ablak: design tokenek (ugyanezek a nevek a www/render/popup-latvanyterv.html-ben) ---- */
        :host {
          /* paletta */
          --c-light: #f0c674; --c-ambient: #e8a15a; --c-heat: #f08a5d; --c-cool: #6fa8dc; --c-device: #a99bd6;
          --c-cover: #b8c4d0; --c-warn: #f2b84b; --c-crit: #ef6b5e; --c-hum: #7ec4e6; --c-off: #9aa3ad;
          --rgb-light: 240,198,116; --rgb-heat: 240,138,93; --rgb-cool: 111,168,220; --rgb-device: 169,155,214;
          --rgb-cover: 184,196,208; --rgb-warn: 242,184,75; --rgb-crit: 239,107,94; --rgb-off: 154,163,173;
          /* prémium tokenek (ugyanazok, mint a haz-nappali keretben) */
          --c-accent: #e6c27a; --rgb-accent: 230,194,122;
          --glass-bg: var(--house-glass-bg, rgba(16,20,28,.55)); --glass-bg-2: rgba(14,18,25,.74);
          --glass-hl: inset 0 1px 0 rgba(255,255,255,.10); --glass-sh: 0 10px 30px rgba(0,0,0,.35); --glass-sh-s: 0 4px 14px rgba(0,0,0,.28);
          --fs-xs: 12px; --fs-s: 14px; --fs-m: 17px; --fs-l: 22px; --fs-xl: 34px;
          --r-panel: 28px; --r-tile: 18px; --r-inner: 12px; --r-pill: 999px;
          /* szöveg */
          /* .60 / .50 → kontraszt */
          /* üveg */
          --pop-blur: 16px; --pop-w: 380px; --pop-w-wide: 720px; --pop-pad: 16px; --pop-gap: 14px;
          /* belső blokk (mushroom) */
          --blk-pad: 12px;
          /* ikon kör: alap = ikonszín 20%-a */
          --ico-size: 40px; --ico-font: 22px;
          /* szakaszcím, fejléc */
          --sec-size: var(--fs-xs); --sec-track: 1.5px; --hdr-name: var(--fs-m); --hdr-sum: var(--fs-xs); --close-size: 40px;
          /* fűtés / hűtés blokk */
          --cl-temp: var(--fs-xl); --cl-temp-dec: var(--fs-m); --cl-meta: var(--fs-xs); --cl-spark-h: 44px; --cl-axis: var(--fs-xs); --cl-sub: var(--fs-xs);
          --cl-set: var(--fs-m); --cl-pulse: 2.6s; --cl-idle-op: .5;
          /* kerek gombok (fűtés −/+, redőny fel/stop/le) és a nyomó animáció */
          --btn: 52px; --btn-font: 24px; --btn-hit: 3px; --btn-gap: 8px; /* nagyobb gombok: 52 px */
          --press-scale: .96; --press-t: .12s;
          /* csempék, hangulatfény-gyűrű, kamera */
          --tile-min: 96px; --tile-gap: 8px; --ring-w: 2px; --ring-gap: 3px; --cam-min: 150px;
          /* alsó szintválasztó sáv */
          /* a nappali dashboard menüjének (mushroom-chips-card) színei és méretei */
          --bar-h: 50px; --bar-pad: 4px; --seg-h: 40px; /* sáv = 2×4 belső + 40 gomb + 2×1 keret */ --seg-radius: var(--r-pill); --seg-font: var(--fs-m); --seg-ico: 20px;
          --bar-bg: var(--glass-bg); --seg-txt: var(--primary-text-color, #fff); --rail-pb: 22px; /* a sáv alatti hely */
          --seg-act-bg: rgba(255,255,255,.7); --seg-act-border: rgba(255,255,255,.3); --seg-act-txt: #3A3A3A; --dot: 8px;
          /* kamerajelölő a házképen */
          --cp-size: 38px; --cp-font: 20px; /* a szobajelölő külső mérete (36 px + 2 × 1 px keret; a .cdot border-box); +2 px */
        }`;
