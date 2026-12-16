import "./environment.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const { TIER, orderChips, splitChips, moreChip, chipHtml, syncChips } = await load("dashboard/chips.js");
const chip = (id, tier, x = {}) => ({ id, tier, tone: "note", icon: "mdi:x", sub: "", val: id, rgb: "1,2,3", ...x });
const icon = (n) => `<i>${n}</i>`;

test("Fontossági sorrend: a kritikus elöl, azonos szinten a beírás sorrendje marad", () => {
  const list = [chip("guest", TIER.mode), chip("timer", TIER.soon), chip("water", TIER.critical), chip("night", TIER.mode), chip("washer", TIER.active), chip("gate", TIER.action)];
  assert.deepEqual(orderChips(list).map((c) => c.id), ["water", "gate", "timer", "washer", "guest", "night"]);
  assert.deepEqual(list.map((c) => c.id)[0], "guest"); // a bemenet nem változik
});

test("Szétosztás: ami kifér, mind látszik; különben az utolsó hely a „még N”-é", () => {
  const list = ["a", "b", "c", "d", "e"].map((id) => chip(id, TIER.mode));
  assert.deepEqual(splitChips(list, 5), { shown: list, hidden: [] });
  const { shown, hidden } = splitChips(list, 4);
  assert.deepEqual([shown.map((c) => c.id), hidden.map((c) => c.id)], [["a", "b", "c"], ["d", "e"]]);
  assert.equal(moreChip(2).val, "még 2");
});

test("A kritikus chipek telefonon is a fejlécben maradnak", () => {
  const list = orderChips([chip("guest", TIER.mode), chip("night", TIER.mode), chip("music", TIER.active), chip("timer", TIER.soon), chip("bill", TIER.active),
    chip("water", TIER.critical), chip("overheat", TIER.critical)]);
  const { shown, hidden } = splitChips(list, 4);
  assert.deepEqual(shown.map((c) => c.id), ["water", "overheat", "timer"]);
  assert.deepEqual(hidden.map((c) => c.id), ["music", "bill", "guest", "night"]);
});

test("A chip HTML-je: koppintás, hosszú nyomás, „még N”, ablak nélküli chip", () => {
  assert.match(chipHtml(chip("fault", TIER.action), icon), /data-act="bell"/);
  assert.match(chipHtml(chip("bill", TIER.active, { act: "bills" }), icon), /data-act="bills"/);
  const hold = chipHtml(chip("night", TIER.mode, { hold: "night:off", val: "21 °C" }), icon);
  assert.match(hold, /data-hold="night:off"/); assert.match(hold, /class="rg"/); assert.doesNotMatch(hold, /data-act/);
  const na = chipHtml(chip("washer", TIER.active, { na: true, progress: 40 }), icon);
  assert.match(na, /class="chip note na"/); assert.doesNotMatch(na, /data-act/); assert.match(na, /stroke-dasharray="40 100"/);
  assert.match(chipHtml(moreChip(3), icon), /data-chips/);
  assert.match(chipHtml(chip("x", 0, { val: "<b>" }), icon), /&lt;b&gt;/);
});

// kis hamis DOM: annyi, amennyit a syncChips használ
function fakeBox() {
  const box = { children: [] };
  const make = (html) => {
    const el = { dataset: { k: /data-k="([^"]*)"/.exec(html)[1] }, cls: new Set(), html };
    el.classList = { add: (c) => el.cls.add(c) };
    el.remove = () => { const i = box.children.indexOf(el); if (i >= 0) box.children.splice(i, 1); };
    el.replaceWith = (n) => { box.children[box.children.indexOf(el)] = n; };
    Object.defineProperty(el, "nextSibling", { get: () => box.children[box.children.indexOf(el) + 1] || null });
    return el;
  };
  box.ownerDocument = { createElement: () => { const t = { content: {} }; Object.defineProperty(t, "innerHTML", { set: (h) => { t.content.firstElementChild = make(h); } }); return t; } };
  Object.defineProperty(box, "firstChild", { get: () => box.children[0] || null });
  box.insertBefore = (el, ref) => { el.remove(); box.children.splice(ref ? box.children.indexOf(ref) : box.children.length, 0, el); };
  return box;
}

test("Csak a változott chip eleme cserélődik, a sorrend követi a listát", () => {
  const box = fakeBox();
  const a = chip("a", 1), b = chip("b", 2), c = chip("c", 3);
  let changed = syncChips(box, [a, b], icon, () => true);
  assert.equal(changed.length, 2);
  assert.ok(box.children.every((el) => el.cls.has("new")));
  const [elA, elB] = box.children;
  changed = syncChips(box, [a, b], icon);
  assert.equal(changed.length, 0);
  assert.equal(box.children[0], elA);
  changed = syncChips(box, [a, { ...b, val: "új" }, c], icon, (id) => id === "c");
  assert.deepEqual(changed.map((el) => el.dataset.k), ["b", "c"]);
  assert.equal(box.children[0], elA); // a változatlan elem marad
  assert.notEqual(box.children[1], elB);
  assert.ok(!box.children[1].cls.has("new") && box.children[2].cls.has("new")); // a cserélt nem úszik be újra, az új igen
  changed = syncChips(box, [c, a], icon);
  assert.equal(changed.length, 0);
  assert.deepEqual(box.children.map((el) => el.dataset.k), ["c", "a"]);
});
