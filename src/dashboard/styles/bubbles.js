// Buborékok („Poros végzett”, visszavonás, üzenet).
import { tint } from "./tint.js";
export const BUBBLES_CSS = `
      /* „Poros végzett” buborék (popups.js _showVacuumDone): a keret rétegében, a dokk fölött (a bottom-ot a megjelenítéskor a
         dokk / szintsáv teteje adja), mint az üzenetbuborék; a 3D-s nézet ablakai fölött is látszik, a dokkot nem takarja */
      .vdone { position: absolute; left: 50%; bottom: 140px; z-index: 9; transform: translate(-50%, 20px); opacity: 0; pointer-events: none; display: flex; align-items: center;
        gap: 12px; max-width: calc(100% - 24px); min-height: 56px; padding: 8px 22px 8px 16px; box-sizing: border-box; border-radius: var(--r-pill); cursor: pointer;
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur);
        color: #eef1f5; transition: opacity .3s var(--ease-out), transform .3s var(--ease-out);  border: 0; background: ${tint("var(--d-ok)", ".12", "var(--d-pop-bg)")}; box-shadow: inset 0 0 0 1px rgba(var(--d-ok), .38), var(--glass-sh); }
      .vdone.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
      /* a látszó buborék a később megjelenő üzenet fölé úszik, az eltűnése után vissza (popups.js _placeVacuumDone) */
      .vdone.on { transition: opacity .3s var(--ease-out), transform .3s var(--ease-out), bottom .3s var(--ease-out); }
      .vdone > ha-icon { --mdc-icon-size: 24px; flex: none; }
      .vdone > div { display: flex; flex-direction: column; min-width: 0; }
      .vdone b { font-weight: 600; white-space: nowrap; }
      .vdone small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      @media (prefers-reduced-motion: reduce) { .vdone, .vdone.on { transition: opacity .3s; } }
      /* visszavonás / üzenet */
      .snack { position: absolute; left: 50%; bottom: 140px; z-index: 9; transform: translate(-50%, 20px); opacity: 0; pointer-events: none; display: flex; align-items: center; gap: 16px;
        min-height: 56px; padding: 0 8px 0 20px; box-sizing: border-box; border-radius: var(--r-pill); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur);
        color: #eef1f5; font-weight: 500;
        transition: opacity .3s var(--ease-out), transform .3s var(--ease-out); white-space: nowrap;  border: 0; background: var(--d-pop-bg); box-shadow: var(--d-hl), var(--glass-sh); font-size: 16px; }
      .snack.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
      .snack button { color: var(--c-accent); font-weight: 600; padding: 0 16px; height: 44px; border-radius: var(--r-pill); }
      .snack button[hidden] { display: none; }
      .snack:not(.act) { padding-right: 20px; }
      /* telefonon a buborék a szintsáv (.nseg: alja 108 px, ~50 px magas) fölött, és a képernyőn belül marad (tördelve): a 384 px-es egysoros szöveg
         360 px-en kilógna */
      .fr.narrow .snack { bottom: 166px; width: max-content; max-width: calc(100% - 16px); padding-top: 6px; padding-bottom: 6px; white-space: normal; line-height: 1.25; text-align: center; }
      .fr.narrow .snack button { flex: none; white-space: nowrap; }
      .fr.narrow .snack > span { text-wrap: balance; } /* két sorban kiegyenlítve („… tartsd / nyomva 1 mp-ig”); ahol nem ismert (Safari 16), ott a sima tördelés */`;
