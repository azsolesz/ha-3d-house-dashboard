#!/usr/bin/env node
// =====================================================================================================================
// typecheck.mjs – típusellenőrzés (TypeScript, csak ellenőriz, nem fordít) a teljes src-re (a go2rtc-másolat és a generált ikonlista nélkül).
// A beállítás és a közös állapot leírása: tools/typecheck/ (README). A kódban csak megjegyzés formájú jelölés van (JSDoc), így a lefordított
// csomag ettől nem változik. Kiadás előtt érdemes futtatni a rétegszabály után: típushiba esetén ne készüljön kiadás. Használat: node
// typecheck.mjs a fő forrásfa
//            HOUSE_SRC=<mappa>/src node typecheck.mjs   más forrásfa: ideiglenes mappában, a fa szimbolikus linkjével
// Kilépési kód: 0 rendben, 1 típushiba, 2 hiányzó eszköz.
// =====================================================================================================================
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const TSC = path.join(here, "../node_modules/typescript/bin/tsc"), CFG_DIR = path.join(here, "typecheck");
if (!fs.existsSync(TSC)) { console.error("nincs TypeScript: node_modules/typescript – futtasd: npm install"); process.exit(2); }

const mainSrc = path.resolve(here, "../src"), src = process.env.HOUSE_SRC ? path.resolve(process.env.HOUSE_SRC) : mainSrc;
let cfg = path.join(CFG_DIR, "tsconfig.json"), tmp = null;
if (fs.realpathSync(src) !== fs.realpathSync(mainSrc)) {
  // a leíró fájlok „../../src/…” útvonallal egészítik ki a modulokat: ugyanez a szerkezet ideiglenesen, a másik fára mutató linkkel
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "house-typecheck-"));
  fs.mkdirSync(path.join(tmp, "tools/typecheck"), { recursive: true });
  for (const f of fs.readdirSync(CFG_DIR)) if (/\.(json|d\.ts)$/.test(f)) fs.copyFileSync(path.join(CFG_DIR, f), path.join(tmp, "tools/typecheck", f));
  fs.symlinkSync(src, path.join(tmp, "src"));
  cfg = path.join(tmp, "tools/typecheck/tsconfig.json");
}
try {
  for (const project of [cfg, path.join(path.dirname(cfg), "strict.json")]) {
    const r = spawnSync(process.execPath, [TSC, "-p", project, "--pretty", "false"], { encoding: "utf8" });
    if (r.status !== 0 || r.signal || r.error) {
      const out = [r.stdout, r.stderr, r.signal, r.error?.message].filter(Boolean).join("\n").trim();
      console.error("Típusellenőrzés sikertelen:", out.replace(/^.*?\/src\//gm, "src/"));
      process.exitCode = 1;
      break;
    }
  }
  if (!process.exitCode) console.log("típusok: rendben (teljes ellenőrzés és a strict.json szigorú modullistája)");
} finally {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
}
