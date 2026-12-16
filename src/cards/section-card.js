import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { defineElement, cardHelpers, createCard, setHass } from "../common/ha-compat.js";
import { PANEL_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";

// =====================================================================================================================
// house-section-card – üvegpanel címmel, benne HA-kártyák rácsban (Eszközök / Rendszer oldal).
// A korábbi mod-card + vertical-stack + mushroom-chips (cím) + grid négyest és a csempék egyenkénti card_mod stílusát váltja ki:
// a belső kártyák a HA nyilvános témaváltozóin (--ha-card-*) át kapják az átlátszó, keretes csempe-kinézetet, card_mod nélkül.
// Beállítás: { type: custom:house-section-card, title, icon, min?: 200, anchor?, cards: [ { ...HA-kártya, full?: true } ] }
//   anchor – a szakasz jelölője (data-anchor); a Rendszer oldal áttekintő csempéi ide görgetnek (cards/health-panel.js)
//   min  – egy csempe legkisebb szélessége (px); a rács ennyi oszlopot rak ki, amennyi kifér (telefonon magától egy-két oszlop)
//   full – a kártya a rács teljes szélességét kapja
// A feltételes (conditional) kártya rejtve nem foglal helyet.
// =====================================================================================================================
export class HouseSectionCard extends HouseCard {
  setConfig(c) {
    if (!c || !Array.isArray(c.cards)) throw new Error("house-section-card: a cards lista kötelező");
    this._c = { title: "", icon: "", min: 200, ...c };
    if (this._c.anchor) this.dataset.anchor = String(this._c.anchor); else delete this.dataset.anchor;
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this._els = [];
    this._built = false;
  }

  set hass(h) {
    this._hass = h;
    if (!this._built) this._build();
    for (const el of this._els) setHass(el, h);
  }

  getCardSize() { return 2 + 2 * Math.ceil((this._c?.cards.length || 0) / 2); }

  _build() {
    this._built = true;
    const c = this._c;
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; align-self: stretch; }
      ha-card { display: flex; flex-direction: column; height: 100%; padding: 12px; box-sizing: border-box; color: var(--primary-text-color, #eef1f5); background: var(--house-card-bg, rgba(16,20,28,.55));
        border: 1px solid var(--house-line, rgba(255,255,255,.09)); border-radius: var(--house-radius, 28px); box-shadow: var(--house-shadow, none);
        -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); }
      .hd { display: flex; align-items: center; }
      .g { flex: 1; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, ${+c.min || 200}px), 1fr)); align-items: stretch;
        /* a belső HA-kártyák: átlátszó, keretes csempe (a HA témaváltozói – card_mod nem kell) */
        --ha-card-backdrop-filter: none;
         gap: 12px; --ha-card-background: var(--d-surface); --card-background-color: transparent; --ha-card-border-width: 0; --ha-card-border-color: transparent; --ha-card-border-radius: var(--d-r-block); --ha-card-box-shadow: none; }
      .g > * { min-width: 0; }
      .g > .full { grid-column: 1 / -1; }
      .ph { padding: 14px; font-size: 13px;  border: 0; background: var(--d-surface); border-radius: var(--d-r-block); color: var(--d-t3); }
      /* ---- kinézet: halk, balra álló szakaszcím; a belső HA-kártyák keret nélküli, halvány
         kitöltésű csempék (ugyanazok a HA témaváltozók, 2026-os értékekkel) ---- */
      ${PANEL_CSS}
    </style><ha-card>${c.title ? `<div class="hd">${c.icon ? `<ha-icon icon="${escapeHtml(c.icon)}"></ha-icon>` : ""}${escapeHtml(c.title)}</div>` : ""}<div class="g"></div></ha-card>`;
    const box = this.shadowRoot.querySelector(".g"), mine = (this._els = []);
    cardHelpers().then((helpers) => {
      if (this._els !== mine) return; // közben új beállítás érkezett
      const swap = (n, o) => { const i = mine.indexOf(o); if (i >= 0) mine[i] = n; setHass(n, this._hass); };
      for (const cfg0 of c.cards) {
        const { full, ...cfg } = cfg0;
        let el;
        if (helpers) { el = createCard(helpers, cfg, this._hass, swap); mine.push(el); }
        else { el = document.createElement("div"); el.className = "ph"; el.textContent = `HA-kártya: ${cfg.type}`; } // próbaoldal
        if (full) el.classList.add("full");
        box.appendChild(el);
      }
    }).catch((e) => console.warn("house-section-card", e));
  }
}
defineElement("house-section-card", HouseSectionCard, { name: "Szakasz (Nappali)", description: "Üvegpanel címmel, benne HA-kártyák rácsban" });
