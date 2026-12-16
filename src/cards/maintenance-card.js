import { HealthPanel, HEALTH_CSS } from "./health-panel.js";
import { HouseCard } from "../common/core/card.js";
import { escapeHtml, agoText, minutesSince } from "../common/core/format.js";
import { defineElement, moreInfo } from "../common/ha-compat.js";
import { bindTapFx, FX_CSS } from "../common/animations.js";
import { PANEL_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { E } from "../common/model/entities.js";
import { backupStatus, sizeText } from "../common/domain/backup.js";
import { dayTimeText } from "../common/domain/day-text.js";

// =====================================================================================================================
// house-maintenance-card – „Mentés és frissítések” a Rendszer oldalon: mikor készült az utolsó sikeres biztonsági mentés, mekkora,
// mikor jön a következő, és hány frissítés vár. Két napnál régebbi mentésnél a csempe figyelmeztet, és az értesítések közé is bekerül
// (common/domain/notifications.js). A kártya nem telepít és nem ment: a frissítés sorára koppintva a HA saját ablaka nyílik, ott a leírás és a telepítés.
// Adat: a HA backup-érzékelői (common/domain/backup.js) és az összes update.* entitás; az entitáslista csak a regiszter változásakor épül újra.
// Beállítás: { type: custom:house-maintenance-card }
// =====================================================================================================================
const BACKUP = [E.backupLast, E.backupAttempt, E.backupNext, E.backupSize, E.backupState];

export class HouseMaintenanceCard extends HouseCard {
  setConfig(c) {
    this._c = { ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ha-card { padding: 12px; box-sizing: border-box; color: var(--primary-text-color, #eef1f5); background: var(--house-card-bg, rgba(16,20,28,.55));
        border: 1px solid var(--d-line); border-radius: var(--house-radius, 28px); box-shadow: var(--house-shadow, none);
        -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); font-variant-numeric: tabular-nums; }
      .hd { display: flex; align-items: center; }
      ${FX_CSS}
      ${PANEL_CSS}
      ${HEALTH_CSS}
      .st { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .t { min-width: 0; padding: 12px 14px; background: var(--d-surface); border-radius: var(--d-r-block); }
      .t small, .lt { display: block; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); }
      .t b { display: block; margin-top: 4px; font-size: 26px; font-weight: 300; letter-spacing: -.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .t span { display: block; margin-top: 2px; font-size: 12px; color: var(--d-t3); }
      .t.warn { background: rgba(var(--d-warn), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .38); }
      .t.warn b { color: rgb(var(--d-warn)); } .t.warn span { color: var(--d-t2); }
      .l { margin-top: 10px; padding: 12px 14px 6px; background: var(--d-surface); border-radius: var(--d-r-block); }
      .r { position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; height: 40px; margin: 0 -8px; padding: 0 8px; border-radius: var(--d-r-inner); cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .r span { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .r em { font-style: normal; font-size: 13px; color: var(--d-t2); white-space: nowrap; }
      @media (max-width: 700px) { .st { grid-template-columns: 1fr; } }
    </style><ha-card class="health"></ha-card><ha-card data-anchor="backup"><div class="hd"><ha-icon icon="mdi:harddisk"></ha-icon>Mentés és frissítések</div><div class="bd"></div></ha-card>`;
    this._health = new HealthPanel(this.shadowRoot.querySelector(".health"));
    this._html = null; this._registry = undefined; this._ids = [];
    const bd = this.shadowRoot.querySelector(".bd");
    bindTapFx(bd, ".r");
    bd.addEventListener("click", (e) => { const row = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-e]")); if (row) moreInfo(this, row.dataset.e); });
  }

  set hass(h) {
    this._hass = h;
    this._health.update(h);
    if (this._registry !== h.entities || !this._ids.length) { this._registry = h.entities; this._ids = Object.keys(h.states).filter((e) => e.startsWith("update.")); }
    if (this.statesChanged(h, [...BACKUP, ...this._ids], String(Math.floor(Date.now() / 600e3)))) this._render(); // 10 percenként a „… órája” szöveg miatt
  }
  connectedCallback() {
    super.connectedCallback();
    const refresh = () => {
      if (this._hass && this._health) this._health.update(this._hass, true);
      this.later(refresh, 30000);
    };
    refresh();
  }
  getCardSize() { return 9; }

  _render() {
    const h = this._hass, now = Date.now(), b = backupStatus(h, now);
    const ups = this._ids.map((e) => h.states[e]).filter((s) => s?.state === "on")
      .map((s) => ({ e: s.entity_id, a: s.attributes })).map(({ e, a }) => ({ e, name: a.title || a.friendly_name || e, from: a.installed_version, to: a.latest_version }))
      .sort((x, y) => String(x.name).localeCompare(String(y.name), "hu"));
    const tile = (cls, label, val, sub) => `<div class="t ${cls}"><small>${label}</small><b>${escapeHtml(val)}</b><span>${escapeHtml(sub)}</span></div>`;
    const html = `<div class="st">` +
      tile(b.late || b.failed ? "warn" : "", "Utolsó mentés", b.running ? "Most készül" : b.known ? agoText(minutesSince(b.last, now)) : "Nincs adat",
        b.failed ? "A legutóbbi próba nem sikerült" : b.known ? [dayTimeText(b.last, now), sizeText(b.sizeMb)].filter(Boolean).join(" · ") : "") +
      tile("", "Következő mentés", b.next ? dayTimeText(b.next, now) : "Nincs adat", "magától készül") +
      tile("", "Frissítés", ups.length ? `${ups.length} vár` : "Nincs", ups.length ? "koppints a részletekhez" : "minden naprakész") + `</div>` +
      (ups.length ? `<div class="l"><div class="lt">Telepítésre vár</div>${ups.map((u) => `<div class="r" data-e="${escapeHtml(u.e)}" data-mv><span>${escapeHtml(u.name)}</span><em>${escapeHtml([u.from, u.to].filter(Boolean).join(" → "))}</em></div>`).join("")}</div>` : "");
    if (html !== this._html) { this._html = html; this.shadowRoot.querySelector(".bd").innerHTML = html; }
  }
}
defineElement("house-maintenance-card", HouseMaintenanceCard, { name: "Mentés és frissítések", description: "A biztonsági mentés állapota és a várakozó frissítések" });
