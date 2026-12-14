// common/reminder-feed.js – az emlékeztetők és az időzítők élő adata. Két fogyasztója van: a keret chipjei (dashboard/reminders.js)
// és az Emlékeztetők ablak (cards/reminders-card.js).
//   todo-lista: élő feliratkozás (todo/item/subscribe); sikertelen feliratkozás után 15 mp visszatartás, hogy ne próbálja minden frissítésre
//   időzítők: a timer_list állapota csak a futók darabszáma, a tételek a get_timers válaszában vannak. Újrakérés, ha a lista állapota változik, és
//               futó vagy szüneteltetett időzítőnél 30 mp-enként (a hozzáadott idő és a szünet nem változtatja a darabszámot).
// Használat: feed = new ReminderFeed({ reminders, timers, onChange }); feed.start(hass); feed.setHass(hass); feed.stop()
// onChange: csak valódi változáskor fut. feed.reminders / feed.timers: a feldolgozott listák (domain/reminders.js).
import { callServiceResponse, subscribeMessage, hasSubscribe, warnOnce } from "./ha-compat.js";
import { readReminders, readTimers } from "./domain/reminders.js";

const RETRY_MS = 15000, POLL_MS = 30000;

export class ReminderFeed {
  /** @param {{ reminders?: string|null, timers?: string|null, onChange: () => void }} opts */
  constructor({ reminders, timers, onChange }) {
    this._ids = { reminders, timers };
    this._onChange = onChange;
    this.reminders = /** @type {any[]} */ ([]);
    this.timers = /** @type {any[]} */ ([]);
    this.loaded = false; // jött-e már lista (addig az ablak nem állítja, hogy nincs emlékeztető)
    this._on = false; this._sub = null; this._failedAt = 0; this._timerState = undefined; this._timersAt = 0; this._seq = 0;
  }

  start(h) { this._on = true; if (h) this.setHass(h); }

  stop() {
    this._on = false;
    this._sub?.then((un) => un?.()).catch(() => {});
    this._sub = null; this._timerState = undefined;
    this._seq++; // az úton lévő válasz már nem számít
  }

  setHass(h) {
    this._hass = h;
    if (!this._on) return;
    this._subscribe();
    const st = this._ids.timers ? h.states[this._ids.timers] : null;
    if (!st || st.state === "unavailable") return;
    if (st !== this._timerState || ((Number(st.state) > 0 || this.timers.length) && Date.now() - this._timersAt > POLL_MS)) this.loadTimers(st);
  }

  _subscribe() {
    const h = this._hass, id = this._ids.reminders;
    if (this._sub || !id || !h.states[id] || !hasSubscribe(h) || Date.now() - this._failedAt < RETRY_MS) return;
    const sub = subscribeMessage(h, (m) => {
      if (this._sub !== sub) return;
      const first = !this.loaded;
      this.loaded = true;
      this._set("reminders", readReminders(m.items), first);
    }, { type: "todo/item/subscribe", entity_id: id });
    this._sub = sub;
    sub.catch((e) => { warnOnce("reminders", "az emlékeztetők listája nem érhető el:", e?.message || e); if (this._sub === sub) { this._sub = null; this._failedAt = Date.now(); } });
  }

  // a kezelés (leállítás, visszavonás) után is hívható, hogy ne kelljen a következő állapotig várni
  loadTimers(st = this._hass?.states[this._ids.timers || ""]) {
    const id = this._ids.timers, seq = ++this._seq;
    if (!id || !this._hass) return Promise.resolve();
    this._timerState = st; this._timersAt = Date.now();
    return callServiceResponse(this._hass, "timer_list", "get_timers", { entity_id: id, status: ["active", "paused"] })
      .then((r) => { if (r && seq === this._seq && this._on) this._set("timers", readTimers(r[id]?.timers)); });
  }

  _set(key, list, force = false) {
    if (!force && JSON.stringify(this[key]) === JSON.stringify(list)) return;
    this[key] = list;
    this._onChange();
  }
}
