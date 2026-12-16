// common/task-feed.js – a napi feladatok adatforrása: a személyek feladatlistái (calendars[].tasks) élőben
// (common/todo-feed.js), feldolgozva (domain/tasks.js readTasks), és a módosításuk egy helyen (pipálás / visszavonás, felvétel).
// Fogyasztói a house-calendar-card (főoldal) és a house-month-card (havi naptár) – ezek csak megjelenítenek.
// Használat: feed = new TaskFeed({ calendars, onChange }); feed.start(hass); feed.setHass(hass); feed.stop()  (alap: common/live-feed.js)
// onChange: a HA új tétellistájánál. A helyi (azonnal látszó) pipálás nem jelez: a kártya maga rajzol.
import { callService } from "./ha-compat.js";
import { readTasks, dayStamp } from "./domain/tasks.js";
import { TodoFeed } from "./todo-feed.js";
import { LiveFeed } from "./live-feed.js";

/** @typedef {import("./ha-compat.js").HassApi} HassApi */
/** @typedef {import("./domain/tasks.js").Task} Task */
/** @typedef {import("./domain/tasks.js").TaskCalendar} TaskCalendar */
/** @typedef {import("./domain/tasks.js").CalendarTask} CalendarTask */

export class TaskFeed extends LiveFeed {
  /** @param {{ calendars: TaskCalendar[], onChange: () => void }} opts */
  constructor({ calendars, onChange }) {
    super();
    /** listánként a feladatok @type {Record<string, Task[]>} */
    this._tasks = {};
    this._todo = new TodoFeed({ lists: calendars.map((c) => c.tasks), label: "a feladatlista", onItems: (id, items) => {
      this._tasks[id] = readTasks(items, id);
      onChange();
    } });
  }

  /** @param {HassApi} h */
  _update(h) { this._todo.start(h); }
  _stopped() { this._todo.stop(); }

  // a megadott naptárak feladatai, a naptárak sorrendjében, mindegyikhez a naptár-beállítása (szín, név, fotó)
  /** @param {TaskCalendar[]} calendars @returns {CalendarTask[]} */
  tasks(calendars) {
    return calendars.flatMap((cal) => (cal.tasks && this._tasks[cal.tasks] || []).map((t) => ({ ...t, cal })));
  }

  // pipálás / visszavonás a feladat listáján; az ígéret: sikerült-e
  /** @param {Task} t @param {boolean} done @returns {Promise<boolean>} */
  setDone(t, done) {
    return callService(this._hass, "todo", "update_item", { entity_id: t.list, item: t.uid, status: done ? "completed" : "needs_action" });
  }
  // ugyanez azonnal látszó helyi váltással: a tárolt feladat rögtön átvált, hibánál visszaáll. null: a feladat már nincs a listán
  /** @param {Task} t @param {boolean} done @returns {Promise<boolean> | null} */
  flipDone(t, done) {
    const it = this._tasks[t.list]?.find((x) => x.uid === t.uid);
    if (!it) return null;
    it.done = done;
    return this.setDone(t, done).then((ok) => { if (!ok) it.done = !done; return ok; });
  }
  // új feladat a lista adott napjára (todo.add_item due_date); az ígéret: sikerült-e
  /** @param {string} list @param {string} text @param {Date} day @returns {Promise<boolean>} */
  add(list, text, day) {
    return callService(this._hass, "todo", "add_item", { entity_id: list, item: text, due_date: dayStamp(day) });
  }
}
