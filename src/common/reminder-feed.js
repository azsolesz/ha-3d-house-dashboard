// common/reminder-feed.js – az emlékeztetők és az időzítők élő adata. Két fogyasztója van: a keret chipjei (dashboard/reminders.js)
// és az Emlékeztetők ablak (cards/reminders-card.js).
//   todo-lista: élő feliratkozás (common/todo-feed.js, a napi feladatokkal közös)
//   időzítők:   a timer_list állapota csak a futók darabszáma, a tételek a get_timers válaszában vannak. Újrakérés, ha a lista állapota változik, és
//               futó vagy szüneteltetett időzítőnél 30 mp-enként (a hozzáadott idő és a szünet nem változtatja a darabszámot).
// Használat: feed = new ReminderFeed({ reminders, timers, onChange }); feed.start(hass); feed.setHass(hass); feed.stop()  (alap: common/live-feed.js)
// onChange: csak valódi változáskor fut. feed.reminders / feed.timers: a feldolgozott listák (domain/reminders.js).
import { callServiceResponse } from "./ha-compat.js";
import { readReminders, readTimers } from "./domain/reminders.js";
import { TodoFeed } from "./todo-feed.js";
import { LiveFeed } from "./live-feed.js";

/** @typedef {import("./ha-compat.js").HassApi} HassApi */
/** @typedef {import("./core/state.js").HassEntity} HassEntity */
/** @typedef {import("./domain/reminders.js").Reminder} Reminder */
/** @typedef {import("./domain/reminders.js").Timer} Timer */
/** @typedef {import("./domain/reminders.js").TimerItem} TimerItem */
/** a get_timers válasza listánként @typedef {Record<string, { timers?: (TimerItem | null)[] } | undefined>} TimersResponse */

const POLL_MS = 30000;

export class ReminderFeed extends LiveFeed {
  /** @param {{ reminders?: string | null, timers?: string | null, onChange: () => void }} opts */
  constructor({ reminders, timers, onChange }) {
    super();
    this._ids = { reminders, timers };
    this._onChange = onChange;
    /** @type {Reminder[]} */ this.reminders = [];
    /** @type {Timer[]} */ this.timers = [];
    this.loaded = false; // jött-e már lista (addig az ablak nem állítja, hogy nincs emlékeztető)
    /** @type {HassEntity | null | undefined} */ this._timerState = undefined;
    this._timersAt = 0; this._seq = 0;
    this._todo = new TodoFeed({ lists: [reminders], label: "az emlékeztetők listája", onItems: (id, items, first) => {
      this.loaded = true;
      this._set("reminders", readReminders(items), first);
    } });
  }

  _stopped() {
    this._todo.stop();
    this._timerState = undefined;
    this._seq++; // az úton lévő válasz már nem számít
  }

  /** @param {HassApi} h */
  _update(h) {
    this._todo.start(h);
    const st = this._ids.timers ? h.states[this._ids.timers] : null;
    if (!st || st.state === "unavailable") return;
    if (st !== this._timerState || ((Number(st.state) > 0 || this.timers.length) && Date.now() - this._timersAt > POLL_MS)) this.loadTimers(st);
  }

  // a kezelés (leállítás, visszavonás) után is hívható, hogy ne kelljen a következő állapotig várni
  /** @param {HassEntity | null | undefined} [st] @returns {Promise<void>} */
  loadTimers(st = this._hass?.states[this._ids.timers || ""]) {
    const id = this._ids.timers, seq = ++this._seq;
    if (!id || !this._hass) return Promise.resolve();
    this._timerState = st; this._timersAt = Date.now();
    return callServiceResponse(this._hass, "timer_list", "get_timers", { entity_id: id, status: ["active", "paused"] })
      .then((r) => { if (r && seq === this._seq && this._on) this._set("timers", readTimers(/** @type {TimersResponse} */ (r)[id]?.timers)); });
  }

  /** @param {"reminders" | "timers"} key @param {Reminder[] | Timer[]} list @param {boolean} [force] */
  _set(key, list, force = false) {
    if (!force && JSON.stringify(this[key]) === JSON.stringify(list)) return;
    if (key === "reminders") this.reminders = /** @type {Reminder[]} */ (list); else this.timers = /** @type {Timer[]} */ (list);
    this._onChange();
  }
}
