// house-dashboard-impl – a fejléc chipjeinek sorrendje, szétosztása és kirajzolása (fontossági sorrend és
// saját ablak a „még N” mögé). Tiszta függvények és egy kis rajzoló; egységteszt: tools/test/chips.test.mjs.
//
// A chip: { id, tier, tone, icon, sub, val, rgb, hold?, na?, act?, line2?, progress? }
//   id        állandó azonosító (water, overheat, fault, gate, guest, night, timer, reminder, washer, dryer, bill, battery, music) – ezzel
//             ismeri fel a rajzoló, hogy ugyanaz a chip változott-e, vagy új
//   tier      fontosság (TIER): a kisebb előrébb kerül; azonos szinten a beírás sorrendje marad, így egy chip csak a szintje
//             változásakor mozdul el
//   tone      crit / warn / note / play (a szín erőssége); rgb: a chip színe; hold: hosszan nyomva kapcsol (entitás vagy night:on / night:off);
//   na        nincs hozzá ablak (koppintásra nem nyílik semmi); act: a beállítás actions.<név> művelete (nélküle az értesítések);
//   line2     második sor; progress: 0–100, gyűrű az ikon körül
//
// Szétosztás: ha nem fér ki mind, az utolsó hely a „még N” chipé (az ablakát a chip-sheet.js nyitja). A kritikus chipek a sor elején
// vannak, ezért mindig látszanak.
import { escapeHtml } from "../common/data.js";

export const TIER = { critical: 0, action: 1, soon: 2, active: 3, mode: 4 };

// a zene-chip „szól” jele
export const EQUALIZER_HTML = `<span class="eq"><i></i><i></i><i></i></span>`;

// stabil rendezés fontosság szerint (a JS rendezése stabil: azonos szinten a beírás sorrendje marad)
export const orderChips = (list) => list.map((c, i) => [c, i]).sort((a, b) => a[0].tier - b[0].tier || a[1] - b[1]).map(([c]) => c);

// { shown, hidden }: legfeljebb max chip; ha több van, max − 1 chip és a „még N” helye
export function splitChips(list, max) {
  if (list.length <= max) return { shown: list, hidden: [] };
  const n = Math.max(1, max - 1);
  return { shown: list.slice(0, n), hidden: list.slice(n) };
}

// a „még N” chip (mindig a saját ablakát nyitja)
export const moreChip = (n) => ({ id: "more", tier: TIER.mode, tone: "note", icon: "mdi:dots-horizontal", sub: "", val: `még ${n}`, rgb: "159,176,195", more: true });

const HOLD_TITLES = { "night:off": "Tartsd nyomva: ma éjjel szünetel", "night:on": "Tartsd nyomva: újra él" };

// egy chip HTML-je; icon: a keret ikonrajzolója (mdi-név → HTML)
export function chipHtml(c, icon) {
  const ring = c.progress == null ? "" : `<svg class="pr" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="17.5" pathLength="100"></circle>` +
    `<circle class="v" cx="19" cy="19" r="17.5" pathLength="100" stroke-dasharray="${c.progress} 100"></circle></svg>`;
  const ic = `<span class="ic">${ring}${c.icon.startsWith("img:") ? `<img src="${escapeHtml(c.icon.slice(4))}" alt="">` : icon(c.icon)}</span>`;
  const attrs = c.more ? ` data-chips aria-haspopup="dialog" title="A többi jelzés"`
    : c.hold ? ` data-hold="${escapeHtml(c.hold)}" data-name="${escapeHtml(c.val)}" title="${HOLD_TITLES[c.hold] || "Tartsd nyomva a kikapcsoláshoz"}"`
    : c.na ? "" : ` data-act="${escapeHtml(c.act || "bell")}"`;
  const music = c.act === "music";
  const text = c.line2 ? `<span class="tx two"><b>${escapeHtml(c.val)}</b><span class="l2">${escapeHtml(c.line2)}</span></span>`
    : `<span class="tx">${music ? `<b>${escapeHtml(c.val)}</b>${c.sub ? `<span class="sub"> · ${escapeHtml(c.sub)}</span>` : ""}`
      : `${c.sub ? `<span class="sub">${escapeHtml(c.sub)} · </span>` : ""}<b>${escapeHtml(c.val)}</b>`}</span>`;
  return `<button class="chip ${c.tone}${c.na ? " na" : ""}" data-k="${escapeHtml(c.id)}" style="--cc:${c.rgb}"${attrs}>` +
    `${c.hold ? `<span class="rg"></span>` : ""}${ic}${text}${music && c.tone === "play" ? EQUALIZER_HTML : ""}</button>`;
}

// A doboz chipjei a listához igazítva: ami nem változott, az az elem marad (a futószövege, egy folyamatban lévő nyomása nem szakad meg);
// a változott chip eleme cserélődik, a sorrend csak ott mozdul, ahol eltér. fresh(id): új-e a chip (ekkor egyszer beúszik).
// Visszaad: az új vagy kicserélt elemek (ezeknek kell a futószöveg).
/** @param {HTMLElement} box @param {any[]} list @param {(name: string) => string} icon @param {(id: string) => boolean} [fresh] @returns {HTMLElement[]} */
export function syncChips(box, list, icon, fresh = (_id) => false) {
  /** @type {Map<string, any>} */
  const old = new Map([...box.children].map((el) => [/** @type {HTMLElement} */ (el).dataset.k, el])), changed = [];
  /** @type {any} */
  let prev = null;
  for (const c of list) {
    const html = chipHtml(c, icon);
    let el = old.get(c.id);
    old.delete(c.id);
    if (!el || el._html !== html) {
      const tpl = box.ownerDocument.createElement("template");
      tpl.innerHTML = html;
      const next = /** @type {any} */ (tpl.content.firstElementChild);
      next._html = html;
      if (!el && fresh(c.id)) next.classList.add("new");
      if (el) el.replaceWith(next);
      el = next;
      changed.push(el);
    }
    const want = prev ? prev.nextSibling : box.firstChild;
    if (want !== el) box.insertBefore(el, want);
    prev = el;
  }
  for (const el of old.values()) el.remove();
  return changed;
}
