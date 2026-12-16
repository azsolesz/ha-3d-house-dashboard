// Rögzítő teszt: a bevásárlólista – a tiszta felismerés (common/domain/shopping.js: kulcs, mennyiség a névben, bolti csoport) és a lista
// állapota (common/shopping-list.js: élő követés, optimista állapot a válaszig, Kosár eszközönként és közösen, javaslatok, csoport-javítás).
// A kártyából (cards/shopping-card.js) kiemelés előtt a régi kódon is lefutott. Kitalált adatokkal.
import { load, fixedClock } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { itemKey, parseItem, formatItem, categoryOf, CATEGORIES } = await load("common/domain/shopping.js");
const { ShoppingList } = await load("common/shopping-list.js");

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const quiet = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };

// hamis hass: a feliratkozások kézzel vezérelve, a szolgáltatáshívások feljegyezve
function fakeHass(states = {}) {
  const subs = [], calls = [], unsubbed = [];
  const h = {
    states,
    callService: (...a) => { calls.push(a); },
    connection: {
      subscribeMessage(cb, msg) {
        let ok, fail;
        const p = new Promise((res, rej) => { ok = res; fail = rej; });
        subs.push({ cb, msg, ok: () => ok(() => unsubbed.push(msg.entity_id)), fail: (e) => fail(e) });
        return p;
      },
    },
  };
  return { h, subs, calls, unsubbed };
}
const cfg = (extra = {}) => ({ seed: null, max_chips: 14, max_match: 8, cart_hours: 3, entity: "todo.minta_lista", ...extra });
const make = (c = cfg(), h = null) => {
  const ev = [];
  const L = new ShoppingList(c, { hass: h, onItems: () => ev.push("items"), onCategories: () => ev.push("cats") });
  return { L, ev };
};
const it = (uid, summary, status = "needs_action") => ({ uid, summary, status });

test("felismerés: kulcs, mennyiség a névben, írásmód, csoport (javítással)", () => {
  assert.equal(itemKey("  Túró   Rudi "), "turo rudi");
  for (const [s, name, qty] of [["kenyér ×2", "Kenyér", 2], ["Kenyér x 3", "Kenyér", 3], ["2× kenyér", "Kenyér", 2], ["2x kenyér", "Kenyér", 2],
    ["2 db kenyér", "Kenyér", 2], ["2 kenyér", "Kenyér", 2], ["kenyér 4x", "Kenyér", 4], ["100 g sajt", "100 g sajt", 1], ["Pelenka 4-es", "Pelenka 4-es", 1],
    ["tej", "Tej", 1], ["", "", 1], [null, "", 1]]) assert.deepEqual(parseItem(s), { name, qty }, String(s));
  assert.equal(formatItem("Kenyér", 1), "Kenyér");
  assert.equal(formatItem("Kenyér", 3), "Kenyér ×3");
  assert.deepEqual(CATEGORIES.map((c) => c.id), ["zoldseg", "pek", "hus", "tej", "fagy", "kamra", "nasi", "ital", "baba", "haztartas", "egyeb"]);
  const cat = (n, o) => categoryOf(n, o).id;
  assert.equal(cat("Fagyasztott borsó"), "fagy");
  assert.equal(cat("Domestos törlőkendő"), "haztartas");
  assert.equal(cat("Lay's sajtos"), "nasi");
  assert.equal(cat("Oikos joghurt (kekszes)"), "tej");
  assert.equal(cat("Kenyér"), "pek");
  assert.equal(cat("Sör"), "ital");
  assert.equal(cat("Valami ismeretlen"), "egyeb");
  assert.equal(cat("Kenyér", { kenyer: "nasi" }), "nasi");
  assert.equal(cat("Kenyér", { kenyer: "nincs-ilyen" }), "pek");
  assert.equal(categoryOf("Kenyér").o, 1);
});

test("élő követés: feliratkozás a listára és a csoport-javításokra, a lecserélt késői üzenete nem számít, hiba után 15 mp visszatartás", async () => {
  const restore = fixedClock("2026-12-15T10:00:00+01:00");
  try {
    const { h, subs, unsubbed } = fakeHass();
    const { L, ev } = make(cfg({ list: true, category_entity: "todo.minta_csoportok" }), h);
    L.subscribe(false); // nincs a lapon: nem iratkozik fel
    assert.equal(subs.length, 0);
    L.subscribe(true);
    assert.deepEqual(subs.map((s) => s.msg), [{ type: "todo/item/subscribe", entity_id: "todo.minta_lista" }, { type: "todo/item/subscribe", entity_id: "todo.minta_csoportok" }]);
    assert.equal(L.subscribed, true);
    subs[0].cb({ items: [it("u1", "Kenyér")] });
    subs[1].cb({ items: [{ uid: "c1", summary: "kenyer=nasi", status: "needs_action" }] });
    assert.deepEqual(ev, ["items", "cats"]);
    assert.equal(L.items.length, 1);
    assert.deepEqual(L.ovr, { kenyer: "nasi" });
    subs[0].cb({}); // üzenet tételek nélkül: üres lista
    assert.deepEqual(L.items, []);
    // leiratkozás, utána a régi feliratkozás késői üzenete nem számít
    subs[0].ok(); subs[1].ok();
    L.unsubscribe();
    await settle();
    assert.deepEqual(unsubbed.sort(), ["todo.minta_csoportok", "todo.minta_lista"]);
    assert.equal(L.subscribed, false);
    subs[0].cb({ items: [it("x", "Tej")] });
    assert.deepEqual(L.items, []);
    // hiba: 15 mp-ig nem próbálja újra
    L.subscribe(true);
    await quiet(async () => { subs[2].fail(new Error("nincs")); await settle(); });
    assert.equal(L.subscribed, false);
    L.subscribe(true);
    assert.equal(subs.length, 4 + 0); // a második (csoport) feliratkozás a hibás körben megvolt, új kör nincs
  } finally { restore(); }
  const later = fixedClock("2026-12-15T10:00:16+01:00");
  try {
    // a visszatartás a hiba idejétől számít: 16 mp múlva újra próbál
    const { h, subs } = fakeHass();
    const { L } = make(cfg(), h);
    L.subscribe(true);
    assert.equal(subs.length, 1);
    // csoport-javítás nélkül (list / category_entity hiányzik) csak egy feliratkozás
    assert.deepEqual(subs[0].msg, { type: "todo/item/subscribe", entity_id: "todo.minta_lista" });
  } finally { later(); }
  // HA-kapcsolat nélkül nem iratkozik fel
  const { L } = make(cfg(), { states: {} });
  L.subscribe(true);
  assert.equal(L.subscribed, false);
});

test("optimista állapot és Kosár (eszközönként): a máshol kipipált tétel a Kosárba kerül, a visszatett ki; a HA válasza törli az optimistát", () => {
  const restore = fixedClock("2026-12-15T10:00:00+01:00");
  localStorage.removeItem("house-shopping-cart:todo.minta_lista");
  try {
    const { L } = make();
    L.items = [it("a", "Kenyér"), it("b", "Tej"), it("c", "Sajt")];
    L.track();
    // máshol kipipálva: a → Kosár
    L.items = [it("a", "Kenyér", "completed"), it("b", "Tej"), it("c", "Sajt")];
    L.track();
    assert.ok(L.cartLoad().a > 0);
    // optimista: b most pipálódik (checking), c kipipálva a válaszig (done)
    L.ov.set("b", "checking"); L.ov.set("c", "done");
    assert.equal(L.eff(L.items[1]), "checking");
    assert.equal(L.eff(L.items[2]), "completed");
    L.cartPut("c");
    let r = L.rows();
    assert.deepEqual(r.open.map((x) => x.uid), ["b"]);
    assert.equal(r.checking, 1);
    assert.deepEqual(r.cart.map((x) => x.uid).sort(), ["a", "c"]);
    // a HA megerősíti c-t: az optimista törlődik; b még checking marad; a visszatéve: ki a Kosárból
    L.items = [it("a", "Kenyér"), it("b", "Tej"), it("c", "Sajt", "completed")];
    L.track();
    assert.equal(L.ov.has("c"), false);
    assert.equal(L.ov.get("b"), "checking");
    assert.equal(L.cartLoad().a, undefined);
    // eltűnt tétel: az optimista (ha nem checking) törlődik
    L.ov.set("zz", "gone");
    L.track();
    assert.equal(L.ov.has("zz"), false);
    L.ov.set("b", "open");
    assert.equal(L.eff(L.items[1]), "needs_action");
    L.ov.set("b", "gone");
    assert.equal(L.eff(L.items[1]), "gone");
    // a Kosár időrend: a legutóbb kipipált elöl; cart_hours után kiesik
    L.cartDel("c");
    assert.equal(L.cartLoad().c, undefined);
  } finally { restore(); }
  const later = fixedClock("2026-12-15T14:00:00+01:00");
  try {
    localStorage.setItem("house-shopping-cart:todo.minta_lista", JSON.stringify({ old: Date.parse("2026-12-15T10:30:00+01:00"), fresh: Date.parse("2026-12-15T13:00:00+01:00"), newer: Date.parse("2026-12-15T13:30:00+01:00") }));
    const { L } = make();
    assert.deepEqual(Object.keys(L.cartLoad()).sort(), ["fresh", "newer"]);
    L.items = [it("fresh", "Kenyér", "completed"), it("newer", "Tej", "completed"), it("old", "Sajt", "completed")];
    assert.deepEqual(L.rows().cart.map((x) => x.uid), ["newer", "fresh"]);
  } finally { later(); localStorage.removeItem("house-shopping-cart:todo.minta_lista"); }
});

test("közös Kosár (cart_entity): a szenzor időbélyegei (mp), a saját koppintás a válaszig (15 mp), cart_hours", () => {
  const restore = fixedClock("2026-12-15T10:00:00+01:00");
  try {
    const now = Date.parse("2026-12-15T10:00:00+01:00");
    const { h } = fakeHass({ "sensor.minta_kosar": { state: "2", attributes: { cart: { a: (now - 3600e3) / 1000, b: "2026-12-15T09:30:00+01:00", old: (now - 4 * 3600e3) / 1000 } } } });
    const { L } = make(cfg({ cart_entity: "sensor.minta_kosar" }), h);
    assert.deepEqual(L.cartLoad(), { a: now - 3600e3, b: Date.parse("2026-12-15T09:30:00+01:00") });
    L.cartPut("c"); L.cartDel("a");
    assert.deepEqual(L.cartLoad(), { b: Date.parse("2026-12-15T09:30:00+01:00"), c: now });
    // localStorage-be nem ír
    assert.equal(localStorage.getItem("house-shopping-cart:todo.minta_lista"), null);
  } finally { restore(); }
  const later = fixedClock("2026-12-15T10:00:16+01:00");
  try {
    const { h } = fakeHass({ "sensor.minta_kosar": { state: "0", attributes: { cart: {} } } });
    const { L } = make(cfg({ cart_entity: "sensor.minta_kosar" }), h);
    L._cl.set("c", Date.parse("2026-12-15T10:00:00+01:00"));
    assert.deepEqual(L.cartLoad(), {}); // 15 mp után a saját koppintás lejár
  } finally { later(); }
});

test("javaslatok alapja: kiinduló gyakoriság + kipipált előfordulások (mennyiség nélkül), a listán lévők kimaradnak; nyitott tétel név szerint", () => {
  const { L } = make(cfg({ seed_items: [{ nev: "Kenyér", db: 5 }, { nev: "Tej" }, { db: 3 }] }));
  let loaded = 0;
  L.loadSeed(() => loaded++);
  assert.equal(loaded, 1); // a beállításból azonnal (nem vár)
  L.items = [it("1", "Kenyér ×2", "completed"), it("2", "kenyér", "completed"), it("3", "Tej"), it("4", "Sajt", "completed"), it("5", "", "completed")];
  assert.deepEqual(L.catalog(), [{ k: "kenyer", n: "Kenyér", s: 7 }, { k: "sajt", n: "Sajt", s: 1 }]);
  assert.equal(L.openByKey("tej")?.uid, "3");
  assert.equal(L.openByKey("kenyer"), undefined);
  L.ov.set("4", "checking");
  assert.equal(L.openByKey("sajt")?.uid, "4");
  assert.equal(L.find("3").summary, "Tej");
  // kiinduló lista nélkül nem jelez betöltést
  const { L: L2 } = make();
  let n2 = 0;
  L2.loadSeed(() => n2++);
  assert.equal(n2, 0);
});

test("csoport-javítás: közös listába (törlés / átírás / felírás) vagy eszközön; a konfig javítása alatta; hívás a listára", async () => {
  const { h, calls } = fakeHass();
  const { L } = make(cfg({ list: true, category_entity: "todo.minta_csoportok", category_overrides: { "Kuki": "nasi" } }), h);
  assert.deepEqual(L.ovr, { kuki: "nasi" });
  L.setCat("Kenyér", "nasi"); // új: felírás
  L._catItems = [{ uid: "c1", summary: "kenyer=nasi" }, { uid: "c2", summary: "tej=ital" }];
  L.mergeOvr();
  assert.deepEqual(L.ovr, { kuki: "nasi", kenyer: "nasi", tej: "ital" });
  L.setCat("Kenyér", "hus"); // meglévő: átírás
  L.setCat("Tej", "tej");    // az automatikus csoport: törlés
  L.setCat("  ", "nasi");    // üres név: semmi
  assert.deepEqual(calls, [
    ["todo", "add_item", { item: "kenyer=nasi" }, { entity_id: "todo.minta_csoportok" }],
    ["todo", "update_item", { item: "c1", rename: "kenyer=hus" }, { entity_id: "todo.minta_csoportok" }],
    ["todo", "remove_item", { item: ["c2"] }, { entity_id: "todo.minta_csoportok" }],
  ]);
  assert.deepEqual(L.ovr, { kuki: "nasi", kenyer: "hus" });
  // a lista hívása a lista entitására
  assert.equal(await L.svc("update_item", { item: "u1", status: "completed" }), true);
  assert.deepEqual(calls.at(-1), ["todo", "update_item", { item: "u1", status: "completed" }, { entity_id: "todo.minta_lista" }]);
  // entitás nélkül: eszközön (localStorage)
  localStorage.removeItem("house-shopping-cats");
  const { L: E } = make(cfg({ list: true }));
  E.setCat("Kenyér", "nasi");
  assert.deepEqual(JSON.parse(localStorage.getItem("house-shopping-cats")), { kenyer: "nasi" });
  E.setCat("Kenyér", "pek");
  assert.deepEqual(JSON.parse(localStorage.getItem("house-shopping-cats")), {});
  localStorage.setItem("house-shopping-cats", JSON.stringify({ tej: "ital" }));
  assert.deepEqual(make(cfg()).L.ovr, { tej: "ital" });
  localStorage.removeItem("house-shopping-cats");
});

test("Egyik lista hibája nem sokszorozza meg a másikat",async()=>{
  for(const bad of [0,1]) {
    const {h,subs,unsubbed}=fakeHass();
    const {L}=make(cfg({list:"x",category_entity:"todo.cat"}),h);
    L.subscribe(true);
    subs[1-bad].ok();
    await quiet(async()=>{subs[bad].fail(Error());await settle()});
    assert.equal(L.subscribed,false);
    const restore=fixedClock("2036-12-15T10:00:00+01:00");
    try{L.subscribe(true);L.subscribe(true)}finally{restore()}
    assert.equal(subs.length,3);
    assert.deepEqual(subs[2].msg,subs[bad].msg);
    subs[2].ok();L.unsubscribe();await settle();
    assert.equal(new Set(unsubbed).size,2);
  }
});
