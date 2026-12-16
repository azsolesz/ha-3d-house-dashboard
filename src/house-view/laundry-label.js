// A Mosókonyha jelölőjének címkéje a futó mosás és szárítás a szobák hőfok / pára címkéjének helyén, gépenként
// egy sorban („Mosás ~34 p”, „Szárítás ~1:58 p”; a mosás kék, a szárítás narancs; telefonon csak az idő, a színnel). Ha egyik gép sem megy, nincs
// címke, csak az eredeti jelölő.
// Az adat a főoldal chipjéével közös (common/domain/laundry.js); amíg ez a címke látszik, a fejlécben nincs mosás-chip (dashboard/state-render.js).
// A szoba a house.js-ben: laundry: true.
import { laundryRows } from "../common/domain/laundry.js";
import { escapeHtml } from "../common/data.js";

/** a címke HTML-je (üres: nincs futó gép) @param {Record<string, any>} states @param {number} [now] */
export function laundryLabelHtml(states, now = Date.now()) {
  return laundryRows(states, now).map((w) => `<span class="ln" style="--cc:${w.rgb}"><span class="nm">${escapeHtml(w.name)}</span>` +
    (w.time ? ` <b>${escapeHtml(w.time)}</b>` : "") + `</span>`).join("");
}
