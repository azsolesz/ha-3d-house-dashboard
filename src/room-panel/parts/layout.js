// Szobapanel – méret, óra, dátumsor, oldalváltás és belépő animáció (a HouseRoomPanelView-ra fűzi az applyMixins).
// A HouseRoomPanelView metódusai szó szerint ide költöztek; a room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import * as fx from "../../common/animations.js";
import { nameDayOf } from "../../common/name-days.js";
import { escapeHtml as esc } from "../../common/core/format.js";

export class RoomPanelLayoutMixin {
  // ---- méret: a nézet a böngészőablak aljáig ér; a 480-as rács a kisebbik oldalhoz skálázva, középre ----
  _fitHeight() {
    if (!this._c?.fit_height) { this.style.height = "100%"; return; }
    this.style.height = `${Math.max(240, innerHeight - this.getBoundingClientRect().top)}px`;
  }
  _fit() {
    const w = this.clientWidth, h = this.clientHeight, root = this.shadowRoot?.querySelector(".root");
    if (!root || !w || !h) return;
    const k = Math.min(w, h) / 480;
    root.style.transform = `translate(${((w - 480 * k) / 2).toFixed(2)}px, ${((h - 480 * k) / 2).toFixed(2)}px) scale(${k.toFixed(4)})`;
    this._glass(); // az első elrendezés után: az üveg eltolásai
  }

  // az üveg: minden .g elem a háttér elmosott másolatát a saját helyén mutatja (a rács bal felső sarkához mért eltolással)
  _glass() {
    const root = this.shadowRoot.querySelector(".root");
    for (const el of root.querySelectorAll(".g")) {
      if (el.offsetParent == null) continue; // rejtett oldal: megjelenéskor számoljuk
      let x = 0, y = 0;
      for (let n = el; n && n !== root; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      el.style.setProperty("--gx", `${-x}px`); el.style.setProperty("--gy", `${-y}px`);
    }
  }

  // lapváltás: a csempék alulról, lépcsőzetesen (nu-anim enter) jönnek be; a sávok kinőnek
  _enter(pg) {
    if (!pg) return;
    const base = 0;
    const tiles = pg.classList.contains("room")
      ? [pg.querySelector(".cv2"), pg.querySelector(".cl"), pg.querySelector(".lts")].filter(Boolean) : [...pg.children];
    tiles.forEach((el, i) => fx.enter(el, i, base));
    // a redőny fentről ereszkedik a helyére (egyedi mozgás a közös play()-en át: sebesség-szorzó, csökkentett mozgás)
    const shd = pg.querySelector(".win .shd");
    if (shd && this._coverPos != null && this._coverPos < 100) fx.play(shd, [{ transform: "translateY(-100%)" }, { transform: shd.style.transform }], { duration: 900, delay: base + 150, easing: fx.EASE.out, fill: "backwards" });
    pg.querySelectorAll(".wh > div").forEach((el, i) => fx.slideIn(el, i, base + 160));
    pg.querySelectorAll(".wd .d").forEach((el, i) => fx.slideIn(el, i, base + 260));
    const hero = pg.querySelector(".hero span"), b = +hero?.textContent;
    if (hero && isFinite(b) && b > 0) fx.countUp(hero, 0, b, undefined, 700, base + 150);
  }

  // ---- óra: percenként ír, a változó számjegy begördül ----
  _clock() {
    const sr = this.shadowRoot, d = new Date(), key = `${d.getHours()}:${d.getMinutes()}|${d.getDate()}`;
    if (!sr || key === this._clockKey) return;
    const first = !this._clockKey; this._clockKey = key;
    const set = (sel, v) => { const el = sr.querySelector(sel); if (el.textContent === v) return; el.textContent = v; if (!first) fx.roll(el, 1); };
    set(".hh", String(d.getHours()).padStart(2, "0")); set(".mi", String(d.getMinutes()).padStart(2, "0"));
    const nn = nameDayOf(d), day = `${esc(d.toLocaleDateString("hu-HU", { weekday: "long" }))} · ${esc(d.toLocaleDateString("hu-HU", { month: "short", day: "numeric" }))}`;
    // a teljes sor és tartaléknak a csak első névnapos („Loránd, Lóránt” → „Loránd”); a _fitDate() választ
    this._dateLines = [`${day}${nn ? ` · <b>${esc(nn)}</b>` : ""}`, nn.includes(",") ? `${day} · <b>${esc(nn.split(",")[0].trim())}</b>` : null];
    this._fitDate();
  }
  // a dátumsor a teljes névnap-listával, ha elfér az időjárás mellett; különben csak az első névnappal; ha az sem, kipontozva
  // (.cut). Percenként (_clock) és a fejléc időjárás-feliratának változásakor (_weather) fut – néhány elrendezés-mérés, ritkán.
  _fitDate() {
    const dt = this.shadowRoot?.querySelector(".dt"), [full, short] = this._dateLines || [], over = () => dt.scrollWidth > dt.clientWidth + 0.5;
    if (!dt || full == null) return;
    dt.classList.remove("cut"); dt.innerHTML = full;
    if (short && over()) dt.innerHTML = short;
    dt.classList.toggle("cut", over());
  }

  // ---- oldalváltás: a lencse átúszik, az új oldal csempéi beúsznak ----
  _show(id, first) {
    const sr = this.shadowRoot;
    if (!this._pages.includes(id)) id = this._pages[0];
    const from = this._pages.indexOf(this._page), to = this._pages.indexOf(id);
    this._page = id;
    let shown = null;
    for (const p of sr.querySelectorAll(".pg")) { const on = p.dataset.pg === id; if (on && p.hidden) shown = p; p.hidden = !on; }
    const dock = sr.querySelector(".dock");
    if (dock) {
      dock.style.setProperty("--i", to);
      dock.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === to));
      if (!first && from !== to) fx.lens(dock, from, to);
    }
    if (shown && !first) { this._glass(); this._enter(shown); }
    this._idle();
  }
  // (nincs alvás közbeni önfrissítés rejtett lapon location.reload()-dal: a valódi panelen az alvó kijelző mögött újratöltött lap
  // beragadna, és ébredés után sem kapcsolódna vissza. Új csomag a panel újraindításával / az app újratöltésével jut ki.)
  _idle() {
    clearTimeout(this._idleTimer);
    if (this._c.idle_back > 0 && this._page !== this._pages[0]) this._idleTimer = setTimeout(() => this._show(this._pages[0]), this._c.idle_back * 1000);
  }
}
