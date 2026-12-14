// Értesítés-chipek.
import { holdRingCss } from "../../common/glass.js";
export const NOTIFICATIONS_CSS = `
      /* „note”, nem „info”: az infó-oszlop osztályával ne ütközzön */
      /* színes ikonkorong a kategória szerint, a szöveg „tárgy · lényeg” (a lényeg félkövér) */
      .chip .ic { flex: none; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 18px;
        background: rgba(var(--cc), .22); color: rgb(var(--cc)); }
      .chip .ic ha-icon { color: inherit; display: flex; line-height: 0; } /* sormagasság nélkül: pontosan a korong közepén */
      .chip .tx { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .chip .sub { font-weight: 400;  color: var(--d-t2); }
      .chip b { font-weight: 600; color: #fff; }
      /* kétsoros chip (Vendég mód + a vendég wifin lévő eszköz neve) – a chip magassága nem változik */
      .chip .tx.two { display: flex; flex-direction: column; justify-content: center; line-height: 1.2; }
      .chip .tx.two > b, .chip .tx.two > .l2 { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .chip .tx.two > .l2 { font-size: .8em; font-weight: 400;  color: var(--d-t2); }
      /* az egész chip”): az alsó sor (a vendég wifi eszközei) nem szélesíti a chipet – a szélességét a felső sor („Vendég mód”) adja, ami ennél hosszabb, az fut (header.js _marqueeChip, a közös futószöveg). Eddig a lista a chipet a 320 px-es felső határig szélesítette, így a futás el sem indult */
      .chip .tx.two > .l2 { contain: inline-size; }
      /* mozgás csak a sürgősség szerint – tájékoztató (vendég mód) áll, figyelmeztetés lélegzik, kritikus hullámot ad */
      .chip .ic { position: relative; }
      .chip.new { animation: chin .4s var(--ease-out, ease-out) both; }
      @keyframes chin { from { opacity: 0; transform: translateX(-18px); } }
      /* (animációk): a lélegzés egy előre megrajzolt fényréteg (:before) átlátszósága – a korong hátterének / árnyékának animálása minden képkockán festene a fő szálon */
      .chip.warn .ic::before { content: ""; position: absolute; inset: 0; border-radius: 50%;
        opacity: .55; animation: chbr 3s ease-in-out 10; pointer-events: none;  background: rgba(var(--cc), .30); box-shadow: none; }
      /* mérve: az üveg-chipen belüli bármilyen animáció alatt a chip elmosott hátterét minden képkockán újra kell számolni (a próbagépen a kompozitor képkockái a felére estek) – ezért a lélegzés a megjelenés után fél percig tart (10 kör), utána erős, álló fény marad */
      .chip .ic > ha-icon, .chip .ic > img { position: relative; }
      /* haladásgyűrű az ikonkorong körül (mosás / szárítás, state-render.js) – halvány sáv, rajta a lement rész a chip színével; álló rajz */
      .chip .ic > svg.pr { position: absolute; inset: -3px; width: calc(100% + 6px); height: calc(100% + 6px); transform: rotate(-90deg); overflow: visible; pointer-events: none; }
      .chip .ic > svg.pr circle { fill: none; stroke: rgba(var(--cc), .22); stroke-width: 2.5px; }
      .chip .ic > svg.pr circle.v { stroke: rgb(var(--cc)); stroke-linecap: round; }
      @keyframes chbr { 0%, 100% { opacity: .15; } 50% { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .chip.warn .ic::before { animation: none; opacity: .6; } .chip.crit .ic::after { animation: none; opacity: 0; } }
      .chip.crit .ic::after { content: ""; position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgb(var(--cc)); animation: chrp 1.5s ease-out infinite; }
      @keyframes chrp { from { transform: scale(1); opacity: .8; } to { transform: scale(1.9); opacity: 0; } }
      /* hosszan nyomva bezárható chip (vendég mód): a kapu gombjához hasonlóan 1 mp alatt körbefut a keret */
      .chip[data-hold] { position: relative; -webkit-touch-callout: none; user-select: none; }
      ${holdRingCss(".chip", "var(--r-pill)")}`;
