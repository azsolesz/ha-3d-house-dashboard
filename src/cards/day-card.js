import { HouseCard } from "../common/core/card.js";
import { escapeHtml, hmPad } from "../common/core/format.js";
import { defineElement, callWS, handleAction } from "../common/ha-compat.js";
import { lens, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { SEG_CSS, segHtml } from "../common/segmented.js";
import { BLOCK_ROWS_CSS } from "../common/block-rows.js";
import { dayLog, dayRange, dayLogEntities } from "../common/domain/day-log.js";
import { daySummary, dayEntities } from "../common/domain/day-summary.js";
import { ReminderFeed } from "../common/reminder-feed.js";
import { remindersSummary } from "../common/domain/reminders.js";

// =====================================================================================================================
// house-day-card – a nap ablaka (a főoldal órája / dátuma nyitja, actions.day): fölül az emlékeztetők sora (koppintásra az
// Emlékeztetők ablak: felvétel, törlés), alatta a „Mi történt?” – a nap összesítője és eseményei (Ma / Tegnap).
// Összesítő: common/domain/day-summary.js (tévé, porszívó, mosás, fűtés, alvás, kapu); napló: common/domain/day-log.js. Mindkettő a HA előzményéből,
// az ablak nyitásakor és a figyelt entitások változásakor kérve (a nyitott ablak nem kérdez időzítve). A csengetés és a személy sora a kamera naplóját nyitja.
// Beállítás: { type: custom:house-day-card, reminders?: todo-lista, timers?: timer_list entitás – az emlékeztetők sora; egyik nélkül sincs sor,
//   sleep?: { entity, name }, people?: [{ entity, name }] – az alvás, illetve a hazaérkezések sorai (nevek csak a beállításban) }
// =====================================================================================================================
export class HouseDayCard extends HouseCard {
  setConfig(c) {
    this._c = { ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ${HOST_TOKENS_CSS}
      ${FX_CSS}
      ${BLOCK_ROWS_CSS}
      .go { --mdc-icon-size: 20px; color: var(--d-t3); }
      .rem:empty { display: none; }
      .lh { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
      ${SEG_CSS}
      .r { position: relative; overflow: hidden; display: grid; grid-template-columns: 46px 32px minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 44px; margin: 0 -8px; padding: 0 8px; border-radius: var(--d-r-inner); }
      .r time { font-size: 14px; color: var(--d-t2); }
      .r .ic { width: 32px; height: 32px; --mdc-icon-size: 16px; }
      .r b { font-size: 15px; font-weight: 500; line-height: 1.25; } /* telefonon két sorba törhet */
      .r em { font-style: normal; font-size: 13px; color: var(--d-t2); white-space: nowrap; }
      /* a nap összesítője: két oszlop */
      .sum { display: grid; grid-auto-flow: dense; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 10px 0 12px; }
      .sum:empty { display: none; }
      .s { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 10px; align-items: start; padding: 10px 12px; border-radius: var(--d-r-inner); background: var(--d-raised); }
      .s.wide { grid-column: 1 / -1; }
      .s .ic { width: 32px; height: 32px; --mdc-icon-size: 16px; }
      .s .t { font-size: 13px; line-height: 1.25; color: var(--d-t2); }
      .s .v { font-size: 16px; font-weight: 500; line-height: 1.3; }
      .s .u { font-size: 13px; line-height: 1.35; color: var(--d-t2); }
      /* telefonon a keskeny csempékben az ikon helye is az időé, hogy két oszlopban is egy sorba férjen */
      @media (max-width: 450px) { .s:not(.wide) { grid-template-columns: minmax(0, 1fr); } .s:not(.wide) .ic { display: none; } }
      .wait { display: flex; align-items: center; min-height: 44px; font-size: 14px; color: var(--d-t2); }
    </style><div class="w"><div class="rem"></div><button class="n tap" data-open="bell" style="min-height:44px">Értesítések és előzmények</button>
      <div class="blk"><div class="lh"><span class="lt">Mi történt?</span>${segHtml([["0", "Ma"], ["1", "Tegnap"]], "0")}</div><div class="sum"></div><div class="log"><div class="wait">Betöltés…</div></div></div></div>`;
    this._day = 0; this._html = {}; this._sig = null; this._seq = 0;
    this._feed?.stop();
    this._feed = this._c.reminders || this._c.timers ? new ReminderFeed({ reminders: this._c.reminders, timers: this._c.timers, onChange: () => this._renderReminders() }) : null;
    this._started = false;
    const w = this.shadowRoot.querySelector(".w");
    bindTapFx(w, ".n.tap, .r.tap");
    w.addEventListener("click", (ev) => this._tap(/** @type {HTMLElement} */ (ev.target)));
  }

  set hass(h) {
    this._hass = h;
    if (this._feed) { if (this._started) this._feed.setHass(h); else this._startFeed(); this._renderReminders(); }
    // a napló csak a forrásai változásakor kérődik újra (összevárva: egy kapunyitás több entitást is mozgat)
    const sig = dayLogEntities(this._c).map((e) => h.states[e]?.state).join("|");
    if (sig === this._sig) return;
    const first = this._sig === null;
    this._sig = sig;
    if (first) this._load(); else if (!this._day && this.isConnected && !this._soon) this._soon = this.later(() => { this._soon = null; this._load(); }, 2000);
  }
  getCardSize() { return 6; }
  connectedCallback() { super.connectedCallback(); this._startFeed(); }
  disconnectedCallback() { super.disconnectedCallback(); this._soon = null; this._sig = null; this._feed?.stop(); this._started = false; } // a következő megnyitás friss naplót kér
  _startFeed() {
    if (!this._feed || !this._hass || !this.isConnected || this._started) return;
    this._started = true;
    this._feed.start(this._hass);
  }

  _put(sel, html) {
    if (this._html[sel] === html) return;
    this._html[sel] = html;
    this.shadowRoot.querySelector(sel).innerHTML = html;
  }

  // ---- az emlékeztetők és az időzítők összegzése ----
  _renderReminders() {
    const f = this._feed;
    this._put(".rem", `<div class="n tap" data-open="reminders" style="--cc:var(--d-accent)"><div class="g"><span class="ic"><ha-icon icon="mdi:bell-ring-outline"></ha-icon></span>` +
      `<div class="m"><b>Emlékeztetők</b><span>${escapeHtml(remindersSummary(f.reminders, f.timers, f.loaded))}</span></div><ha-icon class="go" icon="mdi:chevron-right"></ha-icon></div></div>`);
  }

  // ---- a nap eseményei ----
  _load() {
    const seq = ++this._seq, day = this._day, { start, end } = dayRange(day);
    callWS(this._hass, { type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(), entity_ids: dayEntities(this._c),
      include_start_time_state: true, significant_changes_only: false, minimal_response: true, no_attributes: true })
      .then((res) => { const d = /** @type {import("../common/domain/day-log.js").History} */ (res); if (seq === this._seq) { const s = start.getTime() / 1000, e = end.getTime() / 1000; this._renderSummary(daySummary(d, this._c, s, e)); this._renderLog(dayLog(d, this._c, s, e)); } })
      .catch(() => { if (seq === this._seq) { this._put(".sum", ""); this._put(".log", `<div class="wait">Az előzmény most nem érhető el</div>`); } });
  }
  // a hosszú részletű sor teljes szélességű; ha páratlanul maradna egy keskeny, az utolsó is (ne legyen lyuk a rácsban)
  _renderSummary(list) {
    const slim = list.filter((x) => x.sub.length <= 20), odd = slim.length % 2 ? slim[slim.length - 1] : null;
    this._put(".sum", list.map((x) => `<div class="s${x === odd || !slim.includes(x) ? " wide" : ""}" style="--cc:${x.rgb}"><span class="ic"><ha-icon icon="${x.icon}"></ha-icon></span>` +
      `<div><div class="t">${escapeHtml(x.title)}</div><div class="v">${escapeHtml(x.value)}</div>${x.sub ? `<div class="u">${escapeHtml(x.sub)}</div>` : ""}</div></div>`).join(""));
  }
  _renderLog(rows) {
    this._put(".log", rows.length ? rows.map((x) => `<div class="r${x.camera ? " tap" : ""}"${x.camera ? ` data-cam="${x.camera}"` : ""} data-mv style="--cc:${x.rgb}"><time>${hmPad(new Date(x.at * 1000))}</time>` +
      `<span class="ic"><ha-icon icon="${x.icon}"></ha-icon></span><b>${escapeHtml(x.title)}</b><em>${escapeHtml(x.text)}</em></div>`).join("")
      : `<div class="wait">${this._day ? "Tegnap nem történt semmi" : "Ma még nem történt semmi"}</div>`);
  }

  _tap(t) {
    const seg = /** @type {HTMLElement|null} */ (t.closest("[data-p]"));
    if (seg) {
      const day = Number(seg.dataset.p), box = /** @type {HTMLElement} */ (seg.closest(".seg"));
      if (day === this._day) return;
      const from = this._day;
      this._day = day;
      box.style.setProperty("--i", String(day));
      box.querySelectorAll("button").forEach((b, i) => b.classList.toggle("on", i === day));
      lens(box, from, day, 3);
      this._load();
      return;
    }
    const open = /** @type {HTMLElement|null} */ (t.closest("[data-open]")), cam = /** @type {HTMLElement|null} */ (t.closest("[data-cam]"));
    if (open) handleAction(this, this._hass, { action: "fire-dom-event", house_open: open.dataset.open });
    else if (cam) handleAction(this, this._hass, { action: "fire-dom-event", house_camera_log: { camera: cam.dataset.cam } });
  }
}
defineElement("house-day-card", HouseDayCard, { name: "A nap", description: "Emlékeztetők és a nap eseményei" });
