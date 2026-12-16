// common/todo-feed.js – todo-listák élő figyelése: todo/item/subscribe listánként, sikertelen feliratkozás után 15 mp visszatartással,
// hogy ne próbálja minden frissítésre. Fogyasztói: az emlékeztetők (common/reminder-feed.js) és a napi feladatok (common/task-feed.js).
// Használat: feed = new TodoFeed({ lists, onItems, label }); feed.start(hass); feed.setHass(hass); feed.stop()  (a közös alap: common/live-feed.js)
// onItems(id, items, first): a lista minden új állapotánál (a HA nyers tételei); first: az első válasz ettől a listától.
// A még nem létező lista (nincs állapota) nem hiba: amint megjelenik, feliratkozik.
import { subscribeMessage, hasSubscribe, warnOnce } from "./ha-compat.js";
import { LiveFeed } from "./live-feed.js";

/** @typedef {import("./ha-compat.js").HassApi} HassApi */
/** @typedef {import("./core/state.js").TodoItem} TodoItem */
/** a todo/item/subscribe üzenete (a HA formája – futáskor ellenőrizve: ami nem lista, az üres lista) @typedef {{ items?: (TodoItem | null)[] } | null | undefined} TodoMessage */

const RETRY_MS = 15000;

export class TodoFeed extends LiveFeed {
  /** @param {{ lists: (string | null | undefined)[], onItems: (id: string, items: (TodoItem | null)[], first: boolean) => void, label?: string }} opts */
  constructor({ lists, onItems, label = "a lista" }) {
    super();
    /** @type {string[]} */
    this._lists = [...new Set(lists.filter(/** @returns {x is string} */ (x) => !!x))];
    this._onItems = onItems;
    this._label = label;
    /** @type {Map<string, Promise<() => void>>} */ this._subs = new Map();
    /** @type {Map<string, number>} */ this._failedAt = new Map();
    /** @type {Set<string>} */ this._seen = new Set();
  }

  get lists() { return this._lists; }
  // jött-e már tétellista ettől a listától (addig a kártya nem állítja, hogy üres)
  /** @param {string} id */
  loaded(id) { return this._seen.has(id); }

  _stopped() {
    for (const s of this._subs.values()) s.then((un) => un?.()).catch(() => {});
    this._subs.clear();
  }

  /** @param {HassApi} h */
  _update(h) {
    if (!hasSubscribe(h)) return;
    for (const id of this._lists) this._subscribe(h, id);
  }

  /** @param {HassApi} h @param {string} id */
  _subscribe(h, id) {
    if (this._subs.has(id) || !h.states[id] || Date.now() - (this._failedAt.get(id) || 0) < RETRY_MS) return;
    const sub = subscribeMessage(h, /** @param {TodoMessage} m */ (m) => {
      if (this._subs.get(id) !== sub) return;
      const first = !this._seen.has(id);
      this._seen.add(id);
      const items = m?.items;
      this._onItems(id, Array.isArray(items) ? items : [], first);
    }, { type: "todo/item/subscribe", entity_id: id });
    this._subs.set(id, sub);
    sub.catch((e) => {
      warnOnce(`todo:${id}`, `${this._label} nem érhető el (${id}):`, e?.message || e);
      if (this._subs.get(id) === sub) { this._subs.delete(id); this._failedAt.set(id, Date.now()); }
    });
  }
}
