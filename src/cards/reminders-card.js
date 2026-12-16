import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/core/format.js";
import { defineElement, callService } from "../common/ha-compat.js";
import { leave, shake, confirmFx, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { closeButtonCss } from "../common/popup-chrome.js";
import { E } from "../common/model/entities.js";
import { ReminderFeed } from "../common/reminder-feed.js";
import { dayTimeText } from "../common/domain/day-text.js";
import { timerLeft, timerProgress, clockText, untilText, quickTimes, dueStamp, inputStamp, durationStamp } from "../common/domain/reminders.js";

// =====================================================================================================================
// house-reminders-card – az Emlékeztetők ablak tartalma: az Echo futó időzítői, az emlékeztetők listája és új emlékeztető felvétele.
// Ami Nabunak bemondva a listára kerül, az a dashboardon is látszik, és innen is törölhető, felvehető.
// Nyílik: a főoldal Időzítő / emlékeztető chipjéről és a nap ablakából (a keret saját ablaka, actions.reminders).
// Adat: common/reminder-feed.js (élő). Megszólalás: a HA automatizmusa (percenként nézi a listát: a telefonok és az Echo).
// Törlés / leállítás: azonnal megtörténik, a sor 8 mp-ig „Törölve · Visszavonás” (a visszavonás ugyanazt újra felveszi; az időzítő a hátralévő
// idejével indul újra). Új emlékeztető: szöveg + gyorsgomb vagy saját időpont; a felvétel mindkettő nélkül megrázza a gombot és megmondja, mi hiányzik.
// Az űrlap saját, állandó DOM-rész: a lista újrarajzolása közben a begépelt szöveg és a fókusz megmarad. A visszaszámlálás mp-enként csak a
// saját szövegét írja, és csak futó időzítőnél, látható lapon jár.
// Beállítás: { type: custom:house-reminders-card, reminders?: todo-lista, timers?: timer_list entitás }
// =====================================================================================================================
const UNDO_MS = 8000, MIN = 60e3, WHERE = "A telefonokon és az Echón szól";
const ring = (pr) => `<svg class="pr" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.5" pathLength="100"></circle>` +
  `<circle class="v" cx="20" cy="20" r="18.5" pathLength="100" stroke-dasharray="${pr ?? 0} 100"></circle></svg>`;

export class HouseRemindersCard extends HouseCard {
  setConfig(c) {
    this._c = { reminders: E.reminders, timers: E.echoTimers, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      [hidden] { display: none !important; }
      ${HOST_TOKENS_CSS}
      ${FX_CSS}
      .w { display: flex; flex-direction: column; gap: 10px; color: var(--primary-text-color, #eef1f5); font-variant-numeric: tabular-nums; }
      .blk { border-radius: var(--d-r-block); background: var(--d-surface); padding: 12px 16px; }
      .lt { min-height: 22px; text-transform: uppercase; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      ha-icon { display: flex; flex: none; line-height: 0; width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
      button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .it { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto auto; align-items: center; gap: 12px; min-height: 56px; }
      .ic { position: relative; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 20px; background: rgba(var(--cc), .18); color: rgb(var(--cc)); }
      .pr { position: absolute; inset: 0; transform: rotate(-90deg); fill: none; stroke: rgba(var(--cc), .22); stroke-width: 3; }
      .pr .v { stroke: rgb(var(--cc)); stroke-linecap: round; }
      .m { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .m b { font-size: 16px; font-weight: 500; line-height: 1.25; overflow-wrap: anywhere; }
      .m span { font-size: 13px; color: var(--d-t2); }
      .left { font-size: 24px; font-weight: 300; letter-spacing: -.01em; }
      ${closeButtonCss(".del", { size: "40px" })}
      .del { --pc-x-ico: 16px; }
      .un { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 20px; background: var(--d-raised); font-size: 14px; position: relative; overflow: hidden; --mdc-icon-size: 16px; }
      .gone .m b { color: var(--d-t2); text-decoration: line-through; }
      .none { display: flex; align-items: center; min-height: 44px; font-size: 15px; color: var(--d-t2); }
      .err { margin-top: 8px; font-size: 13px; color: rgb(var(--d-crit)); }
      input { box-sizing: border-box; width: 100%; height: 48px; padding: 0 16px; border: 0; outline: 0; border-radius: 24px; background: var(--d-raised); color: inherit; font: inherit; font-size: 16px; color-scheme: dark; }
      input::placeholder { color: var(--d-t3); }
      input:focus { box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); }
      .new { display: flex; flex-direction: column; gap: 10px; padding-bottom: 16px; }
      .qs { display: flex; flex-wrap: wrap; gap: 8px; }
      .qs button { position: relative; overflow: hidden; height: 40px; padding: 0 14px; border-radius: 20px; background: var(--d-raised); font-size: 14px; font-weight: 500; color: var(--d-t2); }
      .qs button.on { background: rgba(var(--d-accent), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); color: #fff; }
      .add { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 8px; height: 48px; border-radius: 24px; background: rgba(var(--d-accent), .2); font-size: 15px; font-weight: 600; --mdc-icon-size: 18px; }
      .add ha-icon { color: rgb(var(--d-accent)); }
      .hint { min-height: 18px; font-size: 13px; color: var(--d-t2); text-align: center; }
      .hint.bad { color: rgb(var(--d-warn)); }
    </style><div class="w">
      <div class="blk ts" hidden></div>
      <div class="blk rs"></div>
      <div class="blk new"><div class="lt">Új emlékeztető</div>
        <input class="tx" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="Mire emlékeztessen?" aria-label="Az emlékeztető szövege">
        <div class="qs"></div>
        <input class="dt" type="datetime-local" aria-label="Időpont" hidden>
        <button class="add"><ha-icon icon="mdi:plus"></ha-icon>Felveszem</button>
        <div class="hint">${WHERE}</div></div></div>`;
    this._gone = new Map(); // a most törölt tételek (kulcs → { item, timer, left }) – a visszavonás idejére a helyükön maradnak
    this._errs = new Map();
    this._pick = null; // a kijelölt gyorsgomb kulcsa, saját időpontnál „own”
    this._html = {}; this._quickKey = "";
    this._feed?.stop();
    this._feed = new ReminderFeed({ reminders: this._c.reminders, timers: this._c.timers, onChange: () => this._render() });
    const r = this.shadowRoot, w = r.querySelector(".w");
    bindTapFx(w, ".un, .qs button, .add");
    w.addEventListener("click", (ev) => {
      const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest("button"));
      if (!b) return;
      if (b.dataset.del) this._remove(b.dataset.del);
      else if (b.dataset.un) this._undo(b.dataset.un);
      else if (b.dataset.q) this._choose(b.dataset.q);
      else if (b.classList.contains("add")) this._add();
    });
    r.querySelector(".tx").addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter") { e.preventDefault(); this._add(); } });
    this._renderQuick();
    this._render();
    this._start();
  }

  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) this._start(); else this._feed.setHass(h);
  }

  getCardSize() { return 5; }
  connectedCallback() { super.connectedCallback(); this._start(); }
  disconnectedCallback() {
    super.disconnectedCallback();
    this._feed?.stop();
    this._ticking = false;
    this._gone?.clear(); this._errs?.clear(); // az ablak bezárult: a törölt sorok már nem kellenek
  }
  _start() {
    if (!this.isConnected || !this._hass) return;
    this._feed.start(this._hass);
    this._render();
  }

  _render() {
    if (!this._feed || !this.isConnected) return;
    const now = Date.now();
    const rows = (list, timer, key) => {
      const live = list.map((x) => ({ key: key(x), item: x })), keys = new Set(live.map((x) => x.key));
      const gone = [...this._gone].filter(([k, g]) => g.timer === timer && !keys.has(k)).map(([k, g]) => ({ key: k, item: g.item }));
      const at = (x) => x.item.at ?? x.item.end ?? Infinity;
      return [...live, ...gone].sort((a, b) => at(a) - at(b));
    };
    const ts = rows(this._feed.timers, true, (t) => `t:${t.id}`), rs = rows(this._feed.reminders, false, (x) => `r:${x.uid}`);
    this._put("ts", ts.length ? `<div class="lt">Időzítők</div>${ts.map((x) => this._timerRow(x, now)).join("")}` : "");
    this.shadowRoot.querySelector(".ts").toggleAttribute("hidden", !ts.length);
    this._put("rs", `<div class="lt">Emlékeztetők</div>` + (rs.length ? rs.map((x) => this._reminderRow(x, now)).join("")
      : `<div class="none">${this._feed.loaded ? "Nincs felvett emlékeztető" : "A lista most nem érhető el"}</div>`));
    this._tick();
  }
  _put(cls, html) {
    if (this._html[cls] === html) return;
    this._html[cls] = html;
    this.shadowRoot.querySelector(`.${cls}`).innerHTML = html;
  }

  _row(key, { rgb, icon, title, sub, extra = "", progress = undefined }) {
    const k = escapeHtml(key), gone = this._gone.has(key), err = this._errs.get(key);
    return `<div class="it${gone ? " gone" : ""}" data-k="${k}" style="--cc:${rgb}"><span class="ic">${progress === undefined ? "" : ring(progress)}<ha-icon icon="${icon}"></ha-icon></span>` +
      `<div class="m"><b>${escapeHtml(title)}</b><span>${gone ? "Törölve" : sub}</span></div>${gone ? "<i></i>" : extra || "<i></i>"}` +
      (gone ? `<button class="un" data-un="${k}"><ha-icon icon="mdi:undo-variant"></ha-icon>Visszavonás</button>` : `<button class="del" data-del="${k}" title="Törlés"><ha-icon icon="mdi:close"></ha-icon></button>`) +
      `</div>${err ? `<div class="err">${escapeHtml(err)}</div>` : ""}`;
  }
  // az óra járó szövegét és gyűrűjét a _tick írja: a sor HTML-jébe csak a tétel kerül, különben minden mp-ben újraépülne a lista
  _timerRow({ key, item: t }, now) {
    return this._row(key, { rgb: "var(--d-cool)", icon: "mdi:timer-outline", title: t.name || "Időzítő", sub: t.paused ? "szünetel" : `lejár: ${dayTimeText(t.end, now)}`,
      extra: `<span class="left" data-left="${escapeHtml(t.id)}"></span>`, progress: 0 });
  }
  _reminderRow({ key, item: x }, now) {
    return this._row(key, { rgb: "var(--d-accent)", icon: "mdi:bell-ring-outline", title: x.text, sub: `${dayTimeText(x.at, now)} · ${untilText(x.at - now)}` });
  }

  // mp-enként csak a visszaszámlálás; futó időzítő nélkül percenként a „… múlva” szövegek és a gyorsgombok miatt
  _tick() {
    const now = Date.now();
    for (const t of this._feed.timers) {
      const el = [...this.shadowRoot.querySelectorAll("[data-left]")].find((x) => /** @type {HTMLElement} */ (x).dataset.left === t.id);
      if (!el) continue;
      el.textContent = clockText(timerLeft(t, now));
      el.closest(".it").querySelector(".pr .v")?.setAttribute("stroke-dasharray", `${timerProgress(t, now) ?? 0} 100`);
    }
    if (this._ticking) return;
    this._ticking = true;
    const run = this._feed.timers.some((t) => !t.paused);
    this.later(() => {
      this._ticking = false;
      if (document.hidden) { this.later(() => this._tick(), 1000); return; }
      if (run) this._tick(); else { this._renderQuick(); this._render(); }
    }, run ? 1000 - (now % 1000) : MIN - (now % MIN));
  }

  // ---- törlés, visszavonás ----
  /** @param {string} key @returns {{ timer: true, item: import("../common/domain/reminders.js").Timer } | { timer: false, item: import("../common/domain/reminders.js").Reminder } | null} */
  _find(key) {
    if (key.startsWith("t:")) { const item = this._feed.timers.find((t) => `t:${t.id}` === key); return item ? { timer: true, item } : null; }
    const item = this._feed.reminders.find((x) => `r:${x.uid}` === key);
    return item ? { timer: false, item } : null;
  }
  _remove(key) {
    const found = this._find(key);
    if (!found) return;
    const { timer, item } = found;
    navigator.vibrate?.(30);
    this._errs.delete(key);
    this._gone.set(key, { item, timer, left: timer ? timerLeft(item) : 0 });
    this._render();
    const call = found.timer === true ? callService(this._hass, "timer_list", "cancel_timer", { entity_id: this._c.timers, timer_id: found.item.id })
      : callService(this._hass, "todo", "remove_item", { entity_id: this._c.reminders, item: found.item.uid });
    call.then((ok) => {
      if (!ok) { this._gone.delete(key); this._errs.set(key, "A törlés nem sikerült – próbáld újra"); this._render(); return; }
      if (timer) this._feed.loadTimers();
      if (this.isConnected) this.later(() => this._finish(key), UNDO_MS);
    });
  }
  _finish(key) {
    if (!this._gone.has(key)) return;
    const it = [...this.shadowRoot.querySelectorAll(".it")].find((x) => /** @type {HTMLElement} */ (x).dataset.k === key);
    const drop = () => { this._gone.delete(key); this._render(); };
    if (it) leave(it, drop); else drop();
  }
  _undo(key) {
    const g = this._gone.get(key);
    if (!g) return;
    const call = g.timer ? callService(this._hass, "timer_list", "create_timer", { entity_id: this._c.timers, duration: durationStamp(g.left), ...(g.item.name ? { name: g.item.name } : {}) })
      : callService(this._hass, "todo", "add_item", { entity_id: this._c.reminders, item: g.item.text, due_datetime: dueStamp(g.item.at) });
    call.then((ok) => {
      if (!ok) { shake(this.shadowRoot.querySelector(`.un[data-un="${CSS.escape(key)}"]`)); return; }
      this._gone.delete(key);
      if (g.timer) this._feed.loadTimers();
      this._render();
    });
  }

  // ---- új emlékeztető ----
  _renderQuick() {
    const quick = quickTimes(), key = quick.map((q) => q.key).join() + `|${this._pick}`;
    if (this._quickKey === key) return;
    this._quickKey = key;
    const btn = (k, label) => `<button data-q="${k}" class="${this._pick === k ? "on" : ""}">${label}</button>`;
    this.shadowRoot.querySelector(".qs").innerHTML = quick.map((q) => btn(q.key, q.label)).join("") + btn("own", "Más időpont");
  }
  _choose(k) {
    this._pick = k;
    this._renderQuick();
    const dt = /** @type {HTMLInputElement} */ (this.shadowRoot.querySelector(".dt"));
    dt.hidden = k !== "own";
    if (k === "own") { const now = Date.now(); dt.min = inputStamp(now); if (!dt.value || Date.parse(dt.value) < now) dt.value = inputStamp(Math.ceil((now + 60 * MIN) / (15 * MIN)) * 15 * MIN); }
    this._hint(WHERE);
  }
  _hint(text, bad = false) {
    const el = this.shadowRoot.querySelector(".hint");
    el.textContent = text; el.classList.toggle("bad", bad);
  }
  _add() {
    const r = this.shadowRoot, tx = /** @type {HTMLInputElement} */ (r.querySelector(".tx")), dt = /** @type {HTMLInputElement} */ (r.querySelector(".dt")), btn = r.querySelector(".add");
    const text = tx.value.trim(), at = this._pick === "own" ? Date.parse(dt.value) : quickTimes().find((q) => q.key === this._pick)?.at;
    const miss = !text ? "Írd be, mire emlékeztessen" : !Number.isFinite(at) ? "Válassz időpontot" : at <= Date.now() ? "Ez az időpont már elmúlt" : "";
    if (miss) { this._hint(miss, true); shake(btn); return; }
    if (this._saving) return; // dupla koppintás: ne kerüljön fel kétszer
    this._saving = true;
    callService(this._hass, "todo", "add_item", { entity_id: this._c.reminders, item: text, due_datetime: dueStamp(at) }).then((ok) => {
      this._saving = false;
      if (!ok) { this._hint("A felvétel nem sikerült – próbáld újra", true); shake(btn); return; }
      tx.value = ""; tx.blur();
      this._pick = null; dt.hidden = true; dt.value = "";
      this._renderQuick();
      confirmFx(btn);
      this._hint(`Felvéve: ${dayTimeText(at)} – ${WHERE.charAt(0).toLowerCase() + WHERE.slice(1)}`);
    });
  }
}
defineElement("house-reminders-card", HouseRemindersCard, { name: "Emlékeztetők és időzítők", description: "Az Echo időzítői, az emlékeztetők listája, új emlékeztető felvétele" });
