// house-dashboard-impl – a „még N” chip ablaka a fejlécből kimaradt chipek, ugyanúgy, ahogy a fejlécben
// látszanának. A keret árnyék-DOM-jában nyílik (mint a PIN-kérő), ezért a chipek kinézete és a koppintásuk ugyanaz: a keret közös
// kattintáskezelője nyitja az ablakukat (data-act), a hosszú nyomás (vendég mód, éjszakai mód) a fejléc chipjeiével azonos (interaction.js).
// Kinézet: a felugró ablakok közös fejléce (common/popup-chrome.js) és üvege; a megérintett „még N” chipből nő ki, oda húzódik vissza
// (popup-grow.js growDialog – mint a keret többi ablaka). Bezárás: X, koppintás a sötét háttérre, Esc, egy chip ablakának megnyitása; ha
// közben minden chip visszafér a fejlécbe (vagy megszűnik), magától bezárul. Nyitva az állapotrajz frissíti (csak a változott chipet).
// Önálló rész: a saját állapota a nyitott ablak eleme; a kerettel a host felületen beszél (house-dashboard.js _chipSheet). Nyilvános: open,
// update, close, isOpen.
import { popupHeaderHtml } from "../common/popup-chrome.js";
import { growDialog } from "./popup-grow.js";
import { syncChips } from "./chips.js";

/**
 * @typedef {object} ChipSheetHost
 * @property {() => any} frame  a keret gyökéreleme
 * @property {(name: string) => string} icon
 * @property {() => any[]} hidden  a fejlécből kimaradt chipek (state-render.js)
 * @property {(box: HTMLElement) => void} bindHold  a hosszú nyomás figyelője a dobozra (interaction.js)
 * @property {(els: HTMLElement[]) => void} marquee  a futószöveg a megadott chipekre (header.js)
 */
export class ChipSheet {
  /** @param {ChipSheetHost} host */
  constructor(host) { this._host = host; this._el = null; this._from = null; this._onKey = (e) => { if (e.key === "Escape") this.close(); }; }

  get isOpen() { return !!this._el?.isConnected && !this._el._closing; }

  // from: a megérintett „még N” chip
  open(from) {
    const list = this._host.hidden(), fr = this._host.frame();
    if (!list.length || !fr) return;
    this.close(true);
    const r = from?.getBoundingClientRect?.();
    this._from = r?.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    const el = /** @type {any} */ (document.createElement("div"));
    el.className = "chs";
    el.innerHTML = `<i class="chs-s"></i><div class="chs-b" role="dialog" aria-modal="true" aria-label="További jelzések">` +
      `<div class="hd">${popupHeaderHtml({ icon: "mdi:dots-horizontal", title: "További jelzések" })}</div><div class="chs-l"></div></div>`;
    el.addEventListener("click", (ev) => {
      // a sötét háttér, az X és egy ablakot nyitó chip zár (az ablakot a keret közös kezelője nyitja); a hosszan nyomható chip nem
      if (ev.target === el || ev.target.classList?.contains("chs-s") || ev.target.closest?.("[data-close], [data-act]")) this.close();
    });
    fr.appendChild(el);
    this._el = el;
    this._host.bindHold(el.querySelector(".chs-l"));
    addEventListener("keydown", this._onKey);
    this.update(list);
    growDialog(el.querySelector(".chs-b"), el.querySelector(".chs-s"), this._from, true, null, () => {});
  }

  // a nyitott ablak chipjei (az állapotrajz hívja, ha a chipek változtak); üres listánál bezárul
  update(list) {
    if (!this.isOpen) return;
    if (!list.length) { this.close(); return; }
    const box = this._el.querySelector(".chs-l"), sub = this._el.querySelector(".ht small");
    const text = `${list.length} jelzés`;
    if (sub.textContent !== text) sub.textContent = text;
    const changed = syncChips(box, list, this._host.icon);
    if (changed.length) requestAnimationFrame(() => this._host.marquee(changed));
  }

  // instant: mozgás nélkül (új nyitás előtt, a keret leválásakor)
  close(instant = false) {
    const el = this._el;
    if (!el || el._closing) return;
    removeEventListener("keydown", this._onKey);
    this._el = null;
    if (instant || !el.isConnected) { el.remove(); return; }
    el._closing = true;
    el.style.pointerEvents = "none";
    const box = el.querySelector(".chs-b");
    growDialog(box, el.querySelector(".chs-s"), this._from, false, () => el.remove(), () => { for (const a of el.getAnimations({ subtree: true })) a.cancel(); });
  }
}
