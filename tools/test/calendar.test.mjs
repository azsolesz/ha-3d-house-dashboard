// Naptár: a nap ragja (1-jén, 2-án … 31-én) – az ismétlődés szövegében
import { load } from "./environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const { DAY_SUFFIXES, describeRrule } = await load("cards/calendar-card.js");

test("a hónap napjainak ragja a kiejtés szerint", () => {
  // elsején; az -án végűek: 2, 3, 6, 8 (nyolcadikán) és a 20 (huszadikán), 30 (harmincadikán), valamint az ezekkel végződők
  const back = new Set([2, 3, 6, 8, 13, 16, 18, 20, 23, 26, 28, 30]);
  assert.equal(DAY_SUFFIXES.length, 31);
  DAY_SUFFIXES.forEach((s, i) => assert.equal(s, i === 0 ? "jén" : back.has(i + 1) ? "án" : "én", `${i + 1}.`));
});
test("havi ismétlődés szövege", () => {
  assert.match(describeRrule("FREQ=MONTHLY;BYMONTHDAY=20"), /20-án/);
  assert.match(describeRrule("FREQ=MONTHLY;BYMONTHDAY=21"), /21-én/);
});
