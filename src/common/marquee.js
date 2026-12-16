// =====================================================================================================================
// marquee.js – futószöveg, ha egy felirat nem fér ki.
// A fejléc chipjeinek megoldása (dashboard/header.js _marqueeChip + a .chip .tx.run stílusa) közös modulban, hogy az új
// komponensek ugyanúgy viselkedjenek.
// a futás fajtája a szobaablak csempeneveié (house-view/styles.js @keyframes mq): oda-vissza úszik, a két végén
// megállva (a mozgó rész a kör 64 %-a, kb. 25 px/mp), és NEM végtelen – megjelenéskor / változáskor két kört tesz meg, utána az elején áll
// meg, a vége „…”-tal levágva (szabálykönyv 5.: „nyugalomban semmi nem mozog”).
// Így egy ablakban egyféle futószöveg van, és a fejléc üveg fölött nem mozog megállás nélkül.
// Futás közben a jobb széle elhalványul. Csökkentett mozgásnál (calm()) nem fut: a szöveg vége „…”.
//   MARQUEE_CSS                 a komponens stíluslapjába; a szöveget tartó elem osztálya: mqb (a szélességét a hívó korlátozza)
//   fitMarquee(el, szöveg)      kiírja a szöveget, és eldönti, fut-e; újrahívható (a futás csak akkor indul újra, ha valami változott)
//   fitMarqueeHtml(el, html)    ugyanez kész (escape-elt) HTML-lel – pl. a szobaablak színes összképe (house-view/room-popup.js)
// =====================================================================================================================
import { escapeHtml } from "./data.js";
import { calm } from "./animations.js";

const FADE = 14; // a jobb szél elhalványuló sávja (px): a szöveg vége ennyivel beljebb áll meg, hogy olvasható legyen
export const MARQUEE_TURNS = 4; // ennyi fél kör (oda, vissza, oda, vissza = két teljes kör); páros, így a végén az elején áll

export const MARQUEE_CSS = `
      .mqb { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      .mqb.run { text-overflow: clip; -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - ${FADE}px), transparent);
        mask-image: linear-gradient(90deg, #000 calc(100% - ${FADE}px), transparent); }
      .mqb.run > .mq { display: inline-block; animation: mqpp var(--mqt, 6s) ease-in-out ${MARQUEE_TURNS} alternate both; }
      @keyframes mqpp { 0%, 18% { transform: translateX(0); } 82%, 100% { transform: translateX(var(--mqx, 0px)); } }
      @media (prefers-reduced-motion: reduce) { .mqb.run > .mq { animation: none; } }`;

// a fél kör ideje (mp) a túllógásból: ugyanaz, mint a csempenévé (room-popup.js _updateMarquees): a mozgás kb. 25 px/mp, legalább 1,5 mp
export const marqueeTime = (px) => Math.max(1.5, px / 25) / 0.64;

export function fitMarqueeHtml(el, html) {
  if (!el) return;
  if (!el.offsetWidth) { // nem látszik (nincs mit mérni): csak a szöveg kerül be, a futásról a következő hívás dönt
    el.classList.remove("run"); el.innerHTML = html; el._mqKey = null;
    return;
  }
  const key = `${html}|${el.clientWidth}|${document.fonts?.status}`; // a betűtípus betöltése után újramérve
  if (el._mqKey === key) return; // nem változott: a futás ne induljon újra (és ami már megállt, ne induljon el újra)
  el._mqKey = key;
  el.classList.remove("run");
  el.innerHTML = html;
  const over = el.scrollWidth - el.clientWidth;
  if (over <= 1 || calm()) return; // kifér (vagy csökkentett mozgás: „…”): áll
  const d = Math.ceil(over + FADE);
  el.innerHTML = `<span class="mq">${html}</span>`;
  el.style.setProperty("--mqx", `${-d}px`);
  el.style.setProperty("--mqt", `${marqueeTime(d).toFixed(1)}s`);
  el.classList.add("run");
  // a körök végén (az elején állva) a sima szöveg marad, „…”-tal – ha közben nem írták újra
  el.firstChild.addEventListener("animationend", () => {
    if (el._mqKey !== key || !el.classList.contains("run")) return;
    el.classList.remove("run");
    el.innerHTML = html;
  }, { once: true });
}

export const fitMarquee = (el, text) => fitMarqueeHtml(el, escapeHtml(text ?? ""));
