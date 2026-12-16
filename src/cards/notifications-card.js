import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/core/format.js";
import { defineElement, callService, moreInfo, handleAction } from "../common/ha-compat.js";
import { lens, shake, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { BLOCK_ROWS_CSS } from "../common/block-rows.js";
import { INBOX_DOMAIN, inboxState } from "../common/domain/inbox.js";
import { SEG_CSS, segHtml } from "../common/segmented.js";
import { notificationCenter, priorities } from "../common/domain/notifications.js";
import { dayTimeText } from "../common/domain/day-text.js";

// =====================================================================================================================
// house-notifications-card – az értesítések ablaka (a fejléc csengője nyitja, actions.bell): ami most figyelmet kér.
// A nap eseményei és az emlékeztetők külön ablakban vannak, azt az óra nyitja (day-card.js).
// Forrás: common/domain/notifications.js – ugyanaz a lista, amiből a csengő száma jön. Koppintás a sorra: a részletek; a csengetésnél a
// kaputelefon naplója a felvétellel (dashboard/camera-link.js). „Rendben”: nyugtázás (csengetés, hulladék). A merülő elemek név szerint, a sor alatt.
// Beállítás: { type: custom:house-notifications-card, battery_exclude?: ["név-részlet", …] (a merülők listájából kimaradó entitások), below?: 20 }
// =====================================================================================================================
export class HouseNotificationsCard extends HouseCard {
  setConfig(c) {
    this._c = { battery_exclude: [], below: 20, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ${HOST_TOKENS_CSS}
      ${FX_CSS}
      ${BLOCK_ROWS_CSS}
      ${SEG_CSS}
      .seg button { height:44px; padding:0 3px; overflow-wrap:anywhere; }
      .seg { width:100%; box-sizing:border-box; }
      .g { grid-template-columns:40px minmax(0,1fr); text-align:left; width:100%; min-height:44px; }
      .m, .bt, .hint, .details { overflow-wrap:anywhere; }
      .lt { margin:6px 6px 0; }
      .actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
      .actions button { min-height:44px; font-size:13px; padding:0 12px; }
      .actions button:disabled { opacity:.5; }
      .hint, .feedback { font-size:13px; color:var(--d-t2); line-height:1.45; }
      .hint { margin-top:8px; }
      .feedback:empty { display:none; }
      .details { margin-top:8px; }
      .details > * { display:flex; width:100%; align-items:center; justify-content:space-between; gap:12px; min-height:44px;
        border-top:1px solid var(--d-line); font-size:13px; text-align:left; }
      .details span { color:var(--d-t2); text-align:right; }
      .important .ic { box-shadow:inset 0 0 0 1px rgba(var(--cc),.5); }
      button:focus-visible { outline:2px solid rgb(var(--d-accent)); outline-offset:-2px; }
      .act { display: flex; flex-direction: column; gap: 8px; }
      /* egy értesítés: a veszélyes a színével kitöltve és gyűrűvel (ez a jelzés jelentése), a többi semleges blokk */
      .n.crit { background: rgba(var(--cc), .12); box-shadow: inset 0 0 0 1px rgba(var(--cc), .38); }
      .ack { position: relative; overflow: hidden; display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 20px; background: var(--d-raised); font-size: 14px; font-weight: 500; --mdc-icon-size: 16px; }
      .bt { margin: 8px 0 0 52px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--d-t2); }
      .bt div { display: flex; gap: 12px; } .bt em { margin-left: auto; font-style: normal; color: rgb(var(--d-crit)); }
      .ok { display: flex; align-items: center; gap: 12px; min-height: 40px; font-size: 15px; color: var(--d-t2); --mdc-icon-size: 22px; }
      .ok ha-icon { color: rgb(var(--d-ok)); }
    </style><div class="w">
      ${segHtml([["active","Aktív"],["later","Félretéve"],["history","Előzmények"]], "active")}
      <div class="feedback" role="status"></div><div class="act"></div></div>`;
    this._html = {};
    this._tab = "active";
    this._expanded = new Set();
    const w = this.shadowRoot.querySelector(".w");
    bindTapFx(w, ".ack, .g.tap, .details button");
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
    const now = Date.now(), center = notificationCenter(this._hass, now);
    const critical = center.active.filter(n => n.level === "crit");
    const list = this._list = this._tab === "active" ? center.active : [...critical, ...(this._tab === "later" ? center.later : [])];
    let html = "";
    for (const [level, label] of Object.entries(priorities)) {
      const group = list.filter(n => n.level === level);
      if (group.length) html += `<div class="lt">${label} · ${group.length}</div>` + group.map(n => this._row(n, now)).join("");
    }
    const empty = text => `<div class="blk"><div class="ok">${text}</div></div>`;
    if (!center.online) html += empty("A háttérfigyelő nem érhető el. Csak a közvetlen jelzések látszanak.");
    else if (this._tab === "history") {
      const history = inboxState(this._hass, true) || [];
      html += history.length ? '<div class="lt">Lezárt események · legfeljebb 7 nap</div>' +
        history.map(r => this._historyRow(r, now)).join("") : empty("Még nincs lezárt esemény.");
    } else if (this._tab === "later" && !center.later.length) html += empty("Nincs félretett értesítés.");
    else if (!list.length) html += empty("Nincs aktív értesítés.");
    this._put(".act", html);
  }

  _details(rows, past = false) {
    return '<div class="details">' + rows.map(r => {
      const s = this._hass.states[r.id], name = escapeHtml(s?.attributes.friendly_name || r.id);
      const text = `${name}<span>${escapeHtml(r.text)}</span>`;
      return past || !s ? `<div>${text}</div>` : `<button data-entity="${escapeHtml(r.id)}">${text}</button>`;
    }).join("") + "</div>";
  }

  _historyRow(r, now) {
    const duration = Math.floor((r.end - r.start) / 60000);
    const minutes = duration < 1 ? "1 percnél rövidebb" : duration < 60 ? duration + " perc" : Math.floor(duration / 60) + " óra " + duration % 60 + " perc";
    const key = r.key + "-" + r.start, open = this._expanded.has(key);
    return `<div class="n"><button class="g tap" data-expand="${key}" aria-expanded="${open}" style="--cc:var(--d-ok)">
      <span class="ic"><ha-icon icon="mdi:check-circle-outline"></ha-icon></span>
      <span class="m"><b>${escapeHtml(r.title)}</b><span>${dayTimeText(r.start,now)} – ${dayTimeText(r.end,now)} · ${minutes}</span>
      <span>${r.count > 1 ? r.count + ". alkalom 24 órán belül · " : ""}${open ? "Bezárás" : "Részletek"}</span></span></button>
      ${open ? this._details(r.rows, true) : ""}</div>`;
  }

  _row(n, now) {
    const incident = n.incident, open = this._expanded.has(n.id);
    const parked = incident?.ack ? "Nyugtázva" : incident?.until > now ? "Újra jelez " + dayTimeText(incident.until, now) : "";
    const sub = [n.at ? dayTimeText(n.at, now) : "", n.text, n.log && "Koppints a felvételhez", parked].filter(Boolean).join(" · ");
    const control = n.log || n.entity || incident, tag = control ? "button" : "div";
    const actions = [];
    if (n.ack) actions.push(`<button class="ack" data-ack="${n.id}">Rendben</button>`);
    if (incident && (n.entity || n.log)) actions.push(`<button class="ack" data-expand="${n.id}" aria-expanded="${open}">${open ? "Bezárás" : "Részletek"}</button>`);
    if (incident?.token && n.level !== "crit") {
      const ops = parked ? [["resume","Vissza az aktívakhoz"]] : [["ack","Rendben"],["hour","1 óra múlva"],["tomorrow","Holnap 8-kor"]];
      for (const [op,title] of ops) actions.push(`<button class="ack" data-op="${op}" data-token="${incident.token}">${title}</button>`);
    }
    const toggle = incident && !n.entity && !n.log;
    return `<div class="n ${n.level}" data-n="${n.id}" style="--cc:${n.rgb}">
      <${tag} class="g${control ? " tap" : ""}" ${toggle ? `data-expand="${n.id}" aria-expanded="${open}"` : ""}>
      <span class="ic"><ha-icon icon="${n.icon}"></ha-icon></span><span class="m"><b>${escapeHtml(n.title)}</b>
      <span>${escapeHtml(sub)}</span>${toggle ? `<span>${open ? "Bezárás" : "Részletek"}</span>` : ""}</span></${tag}>
      ${incident?.hint ? `<div class="hint">${escapeHtml(incident.hint)}</div>` : ""}
      ${incident?.count > 1 ? `<div class="hint">${incident.count}. alkalom 24 órán belül</div>` : ""}
      ${n.id === "battery" ? this._batteries() : ""}
      ${open && incident ? this._details(incident.rows) : ""}
      ${actions.length ? '<div class="actions">' + actions.join("") + "</div>" : ""}</div>`;
  }

  _batteries() {
    const c = this._c, low = Object.values(this._hass.states).filter((s) => s?.entity_id?.startsWith("sensor.") && s.attributes.device_class === "battery" &&
      parseFloat(s.state) < c.below && !c.battery_exclude.some((x) => s.entity_id.includes(x))).sort((a, b) => parseFloat(a.state) - parseFloat(b.state));
    return low.length ? `<div class="bt">${low.map((s) => `<div><span>${escapeHtml(s.attributes.friendly_name || s.entity_id)}</span><em>${Math.round(parseFloat(s.state))}%</em></div>`).join("")}</div>` : "";
  }

  async _tap(t) {
    const button = t.closest("button"), data = button?.dataset;
    const feedback = this.shadowRoot.querySelector(".feedback");
    feedback.textContent = "";
    if (data?.p) {
      const box = button.closest(".seg"), tabs = [...box.querySelectorAll("button")];
      const from = tabs.findIndex(b => b.classList.contains("on")), to = tabs.indexOf(button);
      if (from === to) return;
      this._tab = data.p;
      tabs.forEach(b => b.classList.toggle("on", b === button));
      box.style.setProperty("--i", String(to));
      lens(box, from, to, 3);
      this._renderActive();
      return;
    }
    if (data?.expand) {
      if (this._expanded.has(data.expand)) this._expanded.delete(data.expand);
      else this._expanded.add(data.expand);
      this._renderActive();
      this.shadowRoot.querySelector(`[data-expand="${data.expand}"]`)?.focus({preventScroll:true});
      return;
    }
    if (data?.entity) { moreInfo(this, data.entity); return; }
    if (data?.op) {
      if (this._pending) return;
      this._pending = true;
      button.disabled = true;
      const ok = await callService(this._hass, INBOX_DOMAIN, "respond", {token:data.token, operation:data.op});
      this._pending = false;
      button.disabled = false;
      feedback.textContent = ok ? (data.op === "resume" ? "Ismét aktív." : "Félretéve. A Félretéve lapon visszaállíthatod.") : "Nem sikerült. Ellenőrizd az aktuális jelzést.";
      if (!ok) shake(button);
      return;
    }
    const ack = /** @type {HTMLElement|null} */ (t.closest("[data-ack]")), row = /** @type {HTMLElement|null} */ (t.closest("[data-n]"));
    if (ack) {
      const a = this._list.find((n) => n.id === ack.dataset.ack)?.ack;
      if (a) callService(this._hass, a.domain, a.service, { entity_id: a.entity_id }, undefined, () => shake(ack.isConnected ? ack : null));
      return;
    }
    if (!button) return;
    const n = row && this._list.find((x) => x.id === row.dataset.n);
    if (n?.log) handleAction(this, this._hass, { action: "fire-dom-event", house_camera_log: n.log });
    else if (n?.entity) moreInfo(this, n.entity);
  }
}
defineElement("house-notifications-card", HouseNotificationsCard, { name: "Értesítések", description: "Az aktív értesítések" });
