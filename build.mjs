import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, "src");
const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(here, "dist"));
const VER = process.env.HOUSE_VERSION || "1";
const minify = !args.includes("--no-minify");

fs.mkdirSync(OUT, { recursive: true });
const common = { bundle: true, target: ["chrome120", "safari16"], charset: "utf8", legalComments: "none", minify, logLevel: "info", loader: { ".json": "json" } };

await build({ ...common, format: "esm", splitting: true, outdir: OUT, entryNames: "[name]", chunkNames: "house-shared-[hash]",
  entryPoints: { "house-cards": path.join(SRC, "entries/cards.js"), "house-dashboard": path.join(SRC, "entries/dashboard.js") } });
await build({ ...common, format: "esm", splitting: true, outdir: OUT, entryNames: "[name]", chunkNames: "house-sky-[hash]",
  entryPoints: { "house-sky": path.join(SRC, "sky/sky.js") } });
for (const [entry, out] of [["entries/loader.js", "house-loader.js"], ["room-panel/room-panel.js", "house-room-panel.js"]]) {
  const file = path.join(OUT, out);
  await build({ ...common, format: "iife", entryPoints: [path.join(SRC, entry)], outfile: file });
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/__VER__/g, VER));
}
console.log(`kész: ${OUT}`);
