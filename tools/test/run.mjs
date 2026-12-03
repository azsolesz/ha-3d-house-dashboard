#!/usr/bin/env node
// Lefuttatja az összes *.test.mjs fájlt a node:test-tel, rövid magyar összegzést ír. Hibánál a kilépési kód 1.
// Használat: node run.mjs
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const files = fs.readdirSync(here).filter((f) => f.endsWith(".test.mjs")).sort();
let totals = { tests: 0, pass: 0, fail: 0, skipped: 0 }, failed = [];

for (const f of files) {
  // egy fájl = egy külön folyamat (a modulok közös állapota – pl. kapu-óra – nem szivárog át)
  const r = spawnSync(process.execPath, ["--test", path.join(here, f)], { encoding: "utf8", cwd: here, timeout: 300000 });
  const count = (field) => +((r.stdout || "").match(new RegExp(`^ℹ ${field} (\\d+)`, "m"))?.[1] ?? 0);
  const s = { tests: count("tests"), pass: count("pass"), fail: count("fail"), skipped: count("skipped") };
  for (const k of Object.keys(totals)) totals[k] += s[k];
  const good = r.status === 0 && s.fail === 0 && s.tests > 0;
  console.log(`${good ? "OK    " : "HIBA  "}${f.padEnd(28)} ${s.pass}/${s.tests} sikeres${s.skipped ? `, ${s.skipped} kihagyva` : ""}`);
  if (!good) { failed.push(f); console.log((r.stdout || "").split("\n").filter((l) => /✖|AssertionError|expected|actual|Error/.test(l)).slice(0, 15).join("\n") + (r.stderr || "")); }
}
console.log(`\nÖsszesen: ${totals.pass}/${totals.tests} sikeres, ${totals.fail} hibás, ${totals.skipped} kihagyva (${files.length} fájl)`);
if (failed.length) { console.log(`HIBA: ${failed.join(", ")}`); process.exit(1); }
console.log("Minden teszt rendben.");
