import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/core/format.js";
import { defineElement, callService, moreInfo, handleAction } from "../common/ha-compat.js";
import { shake, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { BLOCK_ROWS_CSS } from "../common/block-rows.js";
import { activeNotifications } from "../common/domain/notifications.js";
import { dayTimeText } from "../common/domain/day-text.js";

// ===================================================================================================================== house-notifications-card – az
// értesítések ablaka (a fejléc csengője nyitja, actions.bell): ami most figyelmet kér. A nap eseményei és az emlékeztetők külön ablakban vannak, azt
// az óra nyitja (day-card.js). Forrás: common/domain/notifications.js – ugyanaz a lista, amiből a csengő száma jön. Koppintás a sorra: a részletek; a
// csengetésnél a kaputelefon naplója a felvétellel (dashboard/camera-link.js). „Rendben”: nyugtázás (csengetés, hulladék). A merülő elemek név
// szerint, a sor alatt. Beállítás: { type: custom:house-notifications-card, battery_exclude?: ["név-részlet", …] (a merülők listájából kimaradó
// entitások), below?: 20 } =====================================================================================================================
export class HouseNotificationsCard extends HouseCard {
  setConfig(c) {
    this._c = { battery_exclude: [], below: 20, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ${HOST_TOKENS_CSS}
      ${FX_CSS}
      ${BLOCK_ROWS_CSS}
      .act { display: flex; flex-direction: column; gap: 8px; }
      /* egy értesítés: a veszélyes a színével kitöltve és gyűrűvel (ez a jelzés jelentése), a többi semleges blokk */
      .n.crit { background: rgba(var(--cc), .12); box-shadow: inset 0 0 0 1px rgba(var(--cc), .38); }
      .ack { position: relative; overflow: hidden; display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 20px; background: var(--d-raised); font-size: 14px; font-weight: 500; --mdc-icon-size: 16px; }
      .bt { margin: 8px 0 0 52px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--d-t2); }
      .bt div { display: flex; gap: 12px; } .bt em { margin-left: auto; font-style: normal; color: rgb(var(--d-crit)); }
      .ok { display: flex; align-items: center; gap: 12px; min-height: 40px; font-size: 15px; color: var(--d-t2); --mdc-icon-size: 22px; }
      .ok ha-icon { color: rgb(var(--d-ok)); }
    </style><div class="w"><div class="act"></div></div>`;
    this._html = {};
    const w = this.shadowRoot.querySelector(".w");
    bindTapFx(w, ".ack, .n.tap");
    w.addEventListener("click", (ev) => this._tap(/** @type {HTMLElement} */ (ev.target)));
  }

  set hass(h) { this._hass = h; this._renderActive(); }
  getCardSize() { return 3; }

  _put(sel, html) {
    if (this._html[sel] === html) return;
    this._html[sel] = html;
    this.shadowRoot.querySelector(sel).innerHTML = html;
  }

  _renderActive() {
    const now = Date.now(), list = (this._list = activeNotifications(this._hass, now));
    this._put(".act", list.length ? list.map((n) => {
      const sub = [n.at ? dayTimeText(n.at, now) : "", n.text].filter(Boolean).join(" · ");
      return `<div class="n ${n.level}${n.entity || n.log ? " tap" : ""}" data-n="${n.id}" data-mv style="--cc:${n.rgb}"><div class="g"><span class="ic"><ha-icon icon="${n.icon}"></ha-icon></span>` +
        `<div class="m"><b>${escapeHtml(n.title)}</b><span>${escapeHtml(sub)}${n.log ? " · koppints a felvételhez" : ""}</span></div>` +
        (n.ack ? `<button class="ack" data-ack="${n.id}"><ha-icon icon="mdi:check"></ha-icon>Rendben</button>` : "") + `</div>${n.id === "battery" ? this._batteries() : ""}</div>`;
    }).join("") : `<div class="blk"><div class="ok"><ha-icon icon="mdi:check-circle-outline"></ha-icon>Most minden rendben, nincs értesítés</div></div>`);
  }
  _batteries() {
    const c = this._c, low = Object.values(this._hass.states).filter((s) => s.entity_id.startsWith("sensor.") && s.attributes.device_class === "battery" &&
      parseFloat(s.state) < c.below && !c.battery_exclude.some((x) => s.entity_id.includes(x))).sort((a, b) => parseFloat(a.state) - parseFloat(b.state));
    return low.length ? `<div class="bt">${low.map((s) => `<div><span>${escapeHtml(s.attributes.friendly_name || s.entity_id)}</span><em>${Math.round(parseFloat(s.state))}%</em></div>`).join("")}</div>` : "";
  }

  _tap(t) {
    const ack = /** @type {HTMLElement|null} */ (t.closest("[data-ack]")), row = /** @type {HTMLElement|null} */ (t.closest("[data-n]"));
    if (ack) {
      const a = this._list.find((n) => n.id === ack.dataset.ack)?.ack;
      if (a) callService(this._hass, a.domain, a.service, { entity_id: a.entity_id }, undefined, () => shake(ack.isConnected ? ack : null));
      return;
    }
    const n = row && this._list.find((x) => x.id === row.dataset.n);
    if (n?.log) handleAction(this, this._hass, { action: "fire-dom-event", house_camera_log: n.log });
    else if (n?.entity) moreInfo(this, n.entity);
  }
}
defineElement("house-notifications-card", HouseNotificationsCard, { name: "Értesítések", description: "Az aktív értesítések" });
