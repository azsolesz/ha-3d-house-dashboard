// common/live-feed.js – az élő HA-adatforrások közös alapja: indítás, hass-frissítés, leállítás egyformán.
// A hass az indítás előtt is eltárolódik (a kártya minden frissítést átad), de adatot csak indítás után kér; a leállítás után érkező válasz
// a leszármazott dolga (a saját sorszámával / feliratkozás-azonosítójával dobja el). Leszármazottak: TodoFeed, ReminderFeed, TaskFeed.
// Használat (minden leszármazottnál): feed.start(hass) – csatoláskor; feed.setHass(hass) – minden frissítéskor; feed.stop() – leváláskor.

/** @typedef {import("./ha-compat.js").HassApi} HassApi */

export class LiveFeed {
  constructor() {
    this._on = false;
    /** @type {HassApi | null} */
    this._hass = null;
  }
  /** fut-e (start és stop között) */
  get running() { return this._on; }
  /** @param {HassApi | null} [h] */
  start(h) { this._on = true; if (h) this.setHass(h); }
  stop() { this._on = false; this._stopped(); }
  /** @param {HassApi} h */
  setHass(h) { this._hass = h; if (this._on) this._update(h); }
  // a leszármazott: új hass futás közben (feliratkozás, újrakérés)
  /** @param {HassApi} h */
  _update(h) { /* alapból semmi */ }
  // a leszármazott: leállításkor (leiratkozás, az úton lévő válasz eldobása)
  _stopped() { /* alapból semmi */ }
}
