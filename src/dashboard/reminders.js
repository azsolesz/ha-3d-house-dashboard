// house-dashboard-impl – az emlékeztetők és az időzítők a főoldalon: a fejléc chipjeinek adata. Az ablak: cards/reminders-card.js
// (actions.reminders – a chipről és a nap ablakából nyílik).
// Önálló rész: a saját állapota az élő lista (common/reminder-feed.js); a kerettel a host felületen beszél (house-dashboard.js _reminders).
// Nyilvános: init, drop, setHass, chips.
import { ReminderFeed } from "../common/reminder-feed.js";
import { reminderChips } from "../common/domain/reminders.js";

/** @typedef {{ hass: () => any, config: () => any, changed: () => void }} RemindersHost  changed: a lista változott, a keret rajzoljon */
export class Reminders {
  /** @param {RemindersHost} host */
  constructor(host) { this._host = host; this._feed = null; this._key = ""; this._on = false; }

  init() { this._on = true; this.setHass(this._host.hass()); }
  drop() { this._on = false; this._feed?.stop(); this._feed = null; }

  setHass(h) {
    if (!this._on || !h) return;
    const c = this._host.config() || {}, key = `${c.reminders}|${c.timers}`;
    if (this._feed && key !== this._key) { this._feed.stop(); this._feed = null; }
    this._key = key;
    if (this._feed) { this._feed.setHass(h); return; }
    if (!c.reminders && !c.timers) return;
    this._feed = new ReminderFeed({ reminders: c.reminders, timers: c.timers, onChange: () => this._host.changed() });
    this._feed.start(h);
  }

  chips() { return this._feed ? reminderChips(this._feed.reminders, this._feed.timers) : []; }
}
