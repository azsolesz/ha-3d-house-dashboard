// A bal felső blokk és a fejléc: az óra-blokk (cards/clock-card.js), az üveg sötétsége a nap állásából, a bal szél mérése, a zene-chip
// szélessége és a chipek futószövege.
import { setHass, sunInfo } from "../common/ha-compat.js";
import { play, EASE } from "../common/animations.js";
import { fitMarqueeHtml } from "../common/marquee.js";

// Önálló rész: a saját állapota az óra méretfigyelője, az üveg sötétsége, a szél helye (--edge), a zene-chip helye és mozgása, a
// „fejléc elmozdult” jelzés; a kerettel a host felületen beszél (house-dashboard.js _header). Nyilvános: mountClock, glassByDaylight,
// measureEdge, edgeLeft, fitMusicChip, marqueeChips, markMoved, resetEdge.
/**
 * @typedef {{ frame: () => any, hass: () => any, layout: () => void, opensDay: () => boolean, setClockCard: (el: any) => void, setStyle: (prop: string, value: string) => void }} HeaderHost
 */
export class Header {
  /** @param {HeaderHost} host */
  constructor(host) { this._host = host; this._clockRo = null; this._glassAlpha = null; this._edge = null; this._chipRight = null; this._moved = false; this._chipAnim = null; }
  // a fejléc elmozdult (méretváltozás, tartalomváltás): a zene-chip a következő igazításkor átúszik
  markMoved() { this._moved = true; }
  // új keretnél (house-dashboard.js setConfig) a szél újramérendő
  resetEdge() { this._edge = null; }

  // az óra-blokk külön komponens (cards/clock-card.js); telefonon kisebb (compact). A mérete a betűtípus betöltése után változhat –
  // ilyenkor újra az elrendezés (a ResizeObserver csak tényleges méretváltozásra szól; újraépítéskor a régi figyelő leáll)
  mountClock(box) {
    const el = document.createElement("house-clock-card");
    el.toggleAttribute("compact", this._host.frame().classList.contains("narrow"));
    // az óra / dátum a nap ablakát nyitja (actions.day); a koppintást a keret közös kezelője viszi (interaction.js data-act)
    if (this._host.opensDay()) {
      for (const [k, v] of Object.entries({ "data-act": "day", role: "button", tabindex: "0", title: "Mi történt? · Emlékeztetők" })) el.setAttribute(k, v);
      el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); el.click(); } });
    }
    this._host.setClockCard(el);
    box.replaceChildren(el);
    setHass(el, this._host.hass());
    this._host.layout();
    this._clockRo?.disconnect();
    this._clockRo = new ResizeObserver(() => this._host.layout());
    this._clockRo.observe(el);
  }

  // az üveg sötétsége a nap magasságához (világos ég alatt sötétebb üveg, olvashatóbb szöveg): éjjel .55, 10° fölött .62; a keret és
  // a 3D kártya :host-ja a --house-glass-bg-ből veszi (--glass-bg), a saját infó-kártyák örökölve
  glassByDaylight() {
    const ge = sunInfo(this._host.hass()).elevation, ga = typeof ge === "number" ? (0.55 + 0.07 * Math.max(0, Math.min(1, (ge + 6) / 16))).toFixed(3) : "0.55";
    if (this._glassAlpha !== ga) { this._glassAlpha = ga; this._host.setStyle("--house-glass-bg", `rgba(16,20,28,${ga})`); }
  }

  // a szél a jobb felső person körökből (HA-chipek az árnyék-DOM-ban, vagy a beépített avatarok); ha nincs: 8 px
  measureEdge() {
    const fr = this._host.frame();
    if (!fr) return;
    const R = fr.getBoundingClientRect().right;
    /** @type {number|null} */
    let g = null;
    const walk = (n, dep) => {
      if (!n || dep > 14) return;
      if (n.tagName === "HA-CARD" || n.classList?.contains("hb")) { // a legszélső kör (person / csengő) számít
        const r = n.getBoundingClientRect();
        if (r.width >= 36 && r.width <= 90 && Math.abs(r.width - r.height) < 4) g = Math.min(g ?? 1e9, R - r.right);
      }
      if (n.shadowRoot) for (const c of n.shadowRoot.children) walk(c, dep + 1);
      for (const c of n.children) walk(c, dep + 1);
    };
    walk(fr.querySelector(".hdr"), 0);
    const e = `${Math.round(g != null && g >= 0 && g < 80 ? g : 8)}px`;
    if (this._edge !== e) { this._edge = e; fr.style.setProperty("--edge", e); }
    this.fitMusicChip();
  }

  // a bal szél (--edge), az óra és a chipek ettől indulnak
  edgeLeft() { return parseFloat(this._edge) || 8; }

  // a fejléc zene-chipjének szélessége – az óra jobb széle és a fejléc chipjei közötti hely. a bal oszlopos fejlécben
  // (side-hdr) a chip egy sorban a csengővel és a személyekkel: a helye a személyek / csengő jobb szélétől az infó-oszlop
  // bal széléig, 12 px réssel. Telefonon (narrow) a chip a chipsorban van, itt nincs mit méretezni
  fitMusicChip() {
    const fr = this._host.frame(), np = fr?.querySelector(".chip.np");
    if (!np || np.hidden || fr.classList.contains("narrow")) { this._chipRight = null; this._moved = false; return; }
    const F = fr.getBoundingClientRect();
    if (!fr.classList.contains("side-hdr")) {
      const ck = fr.querySelector(".clk > *"), hc = fr.querySelector(".hdrc");
      const cr = ck ? ck.getBoundingClientRect().right - F.left : 0;
      const hl = hc && hc.offsetWidth ? hc.getBoundingClientRect().left - F.left : F.width;
      this._sizeChip(np, Math.floor(hl - cr - 10 - 24), false); // 10: a chip jobb margója, 24: térköz
      return;
    }
    const info = fr.querySelector("div.info"), il = info && info.offsetWidth ? info.getBoundingClientRect().left - F.left : F.width - 8;
    let r = 0;
    for (const el of fr.querySelectorAll(".hdr .hdrc, .hdr .hb")) { const b = el.getBoundingClientRect(); if (b.width) r = Math.max(r, b.right - F.left); }
    this._sizeChip(np, Math.floor(il - r - 10 - 12), true); // 10: a .hdr térköze, 12: rés az infó-oszlop előtt
  }

  // a személy-jelző kapszulája nőhet, ha valaki távol van – a zene-chip ilyenkor szűkül: 180 px alatt csak a borító korongja marad
  // (.ico), ha az sem fér ki, a chip nem látszik (.nofit) – semmi nem takar semmit. Ha a fejléc változott (a kapszula nyílt / csukódott:
  // markMoved), a chip a régi helyéről csúszik az újra (mint a szomszéd jelző); a mozgás idejére elmosás nélküli az üvege (.mv, a közös minta).
  // side: a bal oszlopos sorban a chip BAL széle mozdul (a kapszula jobbra nyílik), ezért ott a bal szél csúszik
  _sizeChip(np, room, side = false) {
    const ico = room < 180, none = room < 58;
    np.classList.toggle("ico", ico && !none);
    np.classList.toggle("nofit", none);
    const w = `${Math.max(58, Math.min(440, room))}px`;
    if (np.style.maxWidth !== w) np.style.maxWidth = w;
    this._marqueeChip(np);
    const right = none ? null : np.getBoundingClientRect()[side ? "left" : "right"], was = this._chipRight, moved = this._moved;
    this._chipRight = right;
    this._moved = false;
    if (!moved || right == null || was == null || Math.abs(was - right) < 1) return;
    np.classList.add("mv");
    const a = play(np, [{ transform: `translateX(${(was - right).toFixed(1)}px)` }, { transform: "none" }], { duration: 420, easing: EASE.out });
    const end = () => { if (this._chipAnim === a) np.classList.remove("mv"); };
    this._chipAnim = a;
    if (a) { a.onfinish = end; a.oncancel = end; } else np.classList.remove("mv");
  }

  // chip-futószöveg – csak ha a szöveg nem fér ki (a zene-chip és az értesítési chipek, tableten és telefonon is).
  // els: csak ezek a chipek (az új vagy változott elemek – state-render.js, chip-sheet.js); nélküle a fejléc mind
  marqueeChips(els) {
    for (const c of els || this._host.frame()?.querySelectorAll(".chips > .chip") || []) this._marqueeChip(c);
  }

  _marqueeChip(chip) {
    let tx = chip?.querySelector(".tx");
    if (!tx || !chip.offsetWidth) return;
    // kétsoros chip (Vendég mód + eszköz): a felső sor áll, csak az alsó fut
    if (tx.classList.contains("two")) { tx = tx.querySelector(".l2"); if (!tx) return; }
    if (!tx._baseHtml) tx._baseHtml = tx.innerHTML;
    // a közös futószöveg (common/marquee.js – két kör, utána megáll; csak változáskor indul újra)
    tx.classList.add("mqb");
    tx.style.width = "";
    fitMarqueeHtml(tx, tx._baseHtml);
  }
}
