// common/domain/laundry.js – a mosógép és a szárítógép futó programja (templates/mosas_szaritas.yaml): a hátralévő idő és a haladás. Tiszta függvény
// (egységteszt: tools/test/laundry.test.mjs); a főoldal chipje (dashboard/state-render.js) és a Mosókonyha jelölője (house-view/render-state.js) is ezt mutatja.
// a hátralévő idő, röviden („~34 p”, egy óra fölött „~1:58 p”; a ~ jelzi, hogy becslés). A gép nem mondja meg a
// programot, ezért a várható hossz becslés: az utolsó 5 ciklus átlaga (sensor.*_varhato_idotartam), amíg az nincs, az utolsó ciklus hossza; ha a
// becslés letelt, de a gép még megy: „mindjárt”. Becslés nélkül az indulás óta eltelt idő („47 p”, „1 ó 12 p”), indulási idő nélkül csak a név.
import { E } from "../model/entities.js";

/** @typedef {{ id: "washer" | "dryer", name: string, icon: string, rgb: string, time: string, left: number | null, progress: number | null, estimate: boolean }} LaundryRow */

const MACHINES = [
  { id: "washer", key: "washer", run: E.washerRunning, name: "Mosás", icon: "mdi:washing-machine", rgb: "111,168,220" },
  { id: "dryer", key: "dryer", run: E.dryerRunning, name: "Szárítás", icon: "mdi:tumble-dryer", rgb: "232,161,90" },
];

/** a futó gépek sorai (a mosógép elöl); time: a rövid idő („~34 p”, „mindjárt”, „47 p”, üres: nincs indulási idő)
 * @param {Record<string, any>} states @param {number} [now] @returns {LaundryRow[]} */
export function laundryRows(states, now = Date.now()) {
  /** @type {LaundryRow[]} */
  const out = [];
  for (const m of MACHINES) {
    if (states[m.run]?.state !== "on") continue;
    const t = states[`input_datetime.${m.key}_started`]?.attributes?.timestamp;
    const el = t ? Math.max(0, now / 60000 - t / 60) : null; // eltelt percek
    const exp = [`sensor.${m.key}_expected_duration`, `input_number.${m.key}_last_duration`].map((e) => parseFloat(states[e]?.state)).find((v) => v >= 10);
    const base = { id: /** @type {"washer" | "dryer"} */ (m.id), name: m.name, icon: m.icon, rgb: m.rgb };
    if (el !== null && exp) {
      const left = Math.ceil(exp - el);
      out.push({ ...base, left, estimate: true, progress: Math.round(Math.min(1, el / exp) * 100),
        time: left < 1 ? "mindjárt" : left < 60 ? `~${left} p` : `~${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} p` });
    } else {
      const n = el === null ? null : Math.floor(el);
      out.push({ ...base, left: null, estimate: false, progress: null, time: n === null ? "" : n < 60 ? `${n} p` : `${Math.floor(n / 60)} ó ${n % 60} p` });
    }
  }
  return out;
}
