// common/domain/tasks.js – a napi feladatok számolása: a főoldal naptára (house-calendar-card) és a havi naptár (house-month-card).
// Tiszta függvények (egységteszt: tools/test/tasks.test.mjs); az adatot a common/todo-feed.js hozza.
// Személyenként egy todo-lista, a feladatnak napja van, kipipálva a lista „kész” állapotba teszi (nem törli) – a főoldalon
// eltűnik, a havi naptárban áthúzva marad. A kimaradt feladat nem jön át a mai napra: a saját napján marad, a havi naptárban pirossal.
// A határidő nélküli (a HA felületén vagy más eszközzel nap nélkül felvett) tétel nem vész el: a mai napnál látszik.

/** @typedef {import("../core/state.js").TodoItem} TodoItem */
/** @typedef {{ uid: string, list: string, text: string, desc: string, day: Date | null, done: boolean }} Task */
/** a naptárkártyák egy naptárának beállítása (a feladat mellé teszik: szín, név, fotó)
 * @typedef {{ entity: string, name?: string, color?: string, person?: string, tasks?: string }} TaskCalendar */
/** @typedef {Task & { cal: TaskCalendar }} CalendarTask */

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// a todo-tétel napja (helyi idő szerinti nap eleje): „ ” vagy ISO időpont; nincs / hibás: null
/** @param {unknown} due @returns {Date | null} */
export function dayOf(due) {
  if (typeof due !== "string" || !due) return null;
  const m = DATE.exec(due), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(due);
  return Number.isFinite(+d) ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null;
}

// a todo.add_item due_date értéke: „ÉÉÉÉ-HH-NN” (helyi nap)
/** @param {Date} d */
export const dayStamp = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// egy lista tételei: [{ uid, list, text, desc, day (Date | null), done }] – a lista sorrendjében
/** @param {(TodoItem | null)[] | null | undefined} items @param {string} list @returns {Task[]} */
export const readTasks = (items, list) => (Array.isArray(items) ? items : [])
  .filter(/** @returns {x is TodoItem} */ (x) => !!x && !!x.uid)
  .map((x) => ({ uid: String(x.uid), list, text: String(x.summary || "").trim() || "Feladat", desc: String(x.description || "").trim(),
    day: dayOf(x.due), done: x.status === "completed" }));

// a d0 nap feladatai (a határidő nélküliek a mai napnál); withDone: a kész is (havi naptár), keep: ezek a kész tételek is (a főoldalon a most
// kipipált sor az eltűnéséig). Előbb a nyitottak, a kész a végén (a keep-beli a helyén marad: a pipától nem ugrik a lista aljára); azon belül
// a lista sorrendje marad.
/** a kártyák saját mezőt is tehetnek a feladatra (pl. cal): az eredmény ugyanaz a típus
 * @template {Task} T @param {T[]} tasks @param {Date} d0 @param {Date} today @param {boolean} [withDone] @param {Set<string> | null} [keep] @returns {T[]} */
export const tasksOfDay = (tasks, d0, today, withDone = false, keep = null) => {
  const late = (/** @type {Task} */ t) => Number(t.done && !keep?.has(t.uid));
  return tasks.filter((t) => (withDone || !t.done || keep?.has(t.uid)) && +(t.day || today) === +d0).sort((a, b) => late(a) - late(b));
};

// elmaradt: nyitott, és a napja már elmúlt
/** @param {Task} t @param {Date} today */
export const isOverdue = (t, today) => !t.done && !!t.day && t.day < today;
