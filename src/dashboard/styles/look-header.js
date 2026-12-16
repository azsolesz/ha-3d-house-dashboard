// Kinézet: fejléc és chipek.
import { tint } from "./tint.js";
export const LOOK_HEADER_CSS = `
      /* ---- fejléc: a csengő akkora üvegkorong, mint a személy-jelzők (58 px), velük egy vonalban; keret nélkül ---- */
      .hb { width: 58px; height: 58px; margin: 0 0 0 10px; border: 0; background: var(--glass-bg); box-shadow: var(--d-hl), var(--d-glass-sh);
        transition: transform .12s ease-out; }
      .hb:active { transform: scale(.96); }
      /* jelez: színezett üveg + belső gyűrű (a régi színes keret helyett) */
      .hb.crit { color: #f59a8f; background: ${tint("var(--d-crit)", ".20")}; box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .5), var(--d-glass-sh); }
      /* a kritikus csengő gyűrűje a megjelenés után hat kört fut (mint a riasztó-csempe lélegzése), utána a
         piros színezés és a belső gyűrű jelez tovább (nyugalomban semmi nem mozog) */
      .hb.crit::after { animation-iteration-count: 6; }
      /* jelvény: arany, sötét szám (kritikusnál piros, fehér szám) */

      /* ---- chipek: üvegkapszula keret nélkül; a figyelmeztetés színezett üveg + gyűrű, az ikon a színes korongban telt ---- */
      .chip.warn, .chip.play { background: ${tint("var(--cc)", ".12")}; box-shadow: inset 0 0 0 1px rgba(var(--cc), .38), var(--glass-sh-s); }
      .chip.crit { background: ${tint("var(--cc)", ".20")}; box-shadow: inset 0 0 0 1px rgba(var(--cc), .5), var(--glass-sh-s); }
      /* az ikon doboza pontosan az ikon mérete: a régi „line-height: 0” mellett a maszkkal festett (Solar) ikon doboza a HA-n kívül (próbaoldal)
         nulla magas lett, és az ikon eltűnt; így mindenhol ugyanakkora, a korong közepén */
      .chip .ic ha-icon { width: var(--mdc-icon-size); height: var(--mdc-icon-size); }
      /* a hosszú nyomás körbefutó gyűrűje a kapszula szélén fut */
      /* zene-chip: a személy-jelzők magasságában (58 px); ha a kapszulák miatt kevés a hely, csak a borító korongja marad (.ico, header.js
         fitMusicChip2026), ha az sem fér ki, nem látszik (.nofit); csúszás közben elmosás nélküli üveg (.mv) */
      .chip.np { height: 58px; padding: 0 22px 0 6px; }
      .chip.np.ico { padding: 0 6px; gap: 0; }
      .chip.np.ico .tx, .chip.np.ico .eq { display: none; }
      .chip.np.nofit { display: none; }
      .chip.np.mv { -webkit-backdrop-filter: none; backdrop-filter: none; background: var(--d-moving-bg); will-change: transform; }
`;
