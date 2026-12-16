// common/domain/bills.js – a befizetendő számlák: a főoldal „Számla” chipje és a Számlák ablak (house-bills-card) számolása.
// Tiszta függvények, csak a közös formázókra épül (egységteszt: tools/test/bills.test.mjs).
// Forrás: a Rezsikövető (hu_rezsi) – a chiphez a háztartás „Fizetendő” érzékelője (állapota a nyitott összeg; lejart, lejart_db,
// kovetkezo_hatarido), az ablakhoz a hu_rezsi/adatok ws-válasza (fiókonként a számlák, mindegyiken a fizetési állapot).
// Nyitott számla ugyanaz, mint a Rezsikövetőben (fizetes.py osszesito): nincs kifizetve, van fizetendő, nem stornó / sztornózott, és a
// határideje (állandó átutalásnál az átutalás napja, ha későbbi) a legutóbbi 90 napba esik – a régebbit a Rezsikövető már fizetettnek veszi.
// Az MVM egy számlán küldi a három villanyóra (általános, H, vezérelt) részszámláját, ezért a sorszám szerint egy tételbe kerülnek: egy utalás.
import { fmtFt, MON_SHORT } from "./energy.js";

// A Rezsikövető adatai, amennyit ez a modul olvas belőlük (a „Fizetendő” érzékelő és a hu_rezsi/adatok ws-válasza).
/** @typedef {{ lejart?: unknown, lejart_db?: unknown, kovetkezo_hatarido?: string | null }} DueAttrs */
/** @typedef {{ state: string, attributes?: DueAttrs }} DueState */
/** @typedef {{ osszeg?: number | string, hatarido?: string, utemezett?: string, sztornozva?: boolean, fizetve?: boolean, nincs_fizetendo?: boolean,
 *   lejart?: boolean }} Payment */
/** @typedef {{ sorszam: string | number, kelte?: string, tipus?: string, osszeg?: number | string, fizetes?: Payment }} Bill */
/** @typedef {{ sid: string, nev: string, kozmu?: string, dijszabas?: string, megszunt?: boolean, esedekes?: { kovetkezo_datum?: string },
 *   szamlak?: (Bill | null)[] }} Account */
/** @typedef {{ haztartasok?: { entry_id: string, fiokok?: Account[] }[] }} RezsiData */
/** @typedef {{ sid: string, name: string, tariff: string | null, order?: number, amount: number }} BillPart */
/** @typedef {{ key: string, entryId: string, sorszam: string, kelte: string | null, hatarido: string, overdue: boolean, amount: number,
 *   utility: string | null, title: string, icon: string, parts: BillPart[] }} OpenBill */

const DAY = 864e5;
export const SOON_DAYS = 3; // ennyi napon belüli határidőnél sürget a chip (a Rezsikövető határidő-értesítésének alapértéke is 3)
/** @type {Record<string, { title: string, icon: string }>} */
const UTILITY = {
  villany: { title: "Villanyszámla", icon: "mdi:flash" },
  gaz: { title: "Gázszámla", icon: "mdi:fire" },
  viz: { title: "Vízszámla", icon: "mdi:water" },
};

// villanyfióknál a tarifa neve (a villanyszámla részeinél látszik, mennyi az általános, a H tarifás és az éjszakai áram);
// a sorrend a kiírás sorrendje
const TARIFF = /** @type {[string, string][]} */ ([["villany/a1", "Általános áram"], ["villany/a2", "Kétzónás áram"], ["villany/d", "Dinamikus áram"], ["villany/h", "H tarifa"],
  ["villany/b", "Éjszakai áram"], ["villany/b_geo", "Éjszakai áram (GEO)"], ["villany/b_komfort", "Éjszakai áram (Komfort)"]]);
const TARIFF_NAME = new Map(TARIFF), TARIFF_ORDER = new Map(TARIFF.map(([k], i) => [k, i]));

// helyi naptári nap (éjfél) az ISO-dátumból vagy időpontból; a különbségük napokban
/** @param {string | number} v */
const dayOf = (v) => {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d).getTime(); }
  const t = new Date(v); return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
};
/** @param {string | number} iso @param {number} [now] */
export const daysUntil = (iso, now = Date.now()) => Math.round((dayOf(iso) - dayOf(now)) / DAY);
/** @param {string | number} iso */
export const shortDate = (iso) => { const d = new Date(dayOf(iso)); return `${MON_SHORT[d.getMonth()]} ${d.getDate()}.`; };

// a chip adatai az érzékelőből; null, ha nincs befizetendő (vagy az érzékelő nem ad értéket)
// level: overdue (van lejárt), soon (a legközelebbi határidő SOON_DAYS napon belül), due (van befizetendő, ráér)
/** @param {DueState | null | undefined} st @param {number} [now] */
export function dueSummary(st, now = Date.now()) {
  const amount = st ? Number(st.state) : NaN;
  if (!st || !Number.isFinite(amount) || amount <= 0) return null; // st nélkül az összeg NaN: ugyanaz az eset
  /** @type {DueAttrs} */
  const a = st.attributes || {}, overdue = (Number(a.lejart_db) || 0) > 0, deadline = a.kovetkezo_hatarido || null;
  const days = deadline ? daysUntil(deadline, now) : null;
  const level = overdue ? "overdue" : days != null && days <= SOON_DAYS ? "soon" : "due";
  return { amount, overdue, overdueAmount: Number(a.lejart) || 0, deadline, days, level };
}

// a határidő szövege: „ma”, „holnap”, „dec. 22.”; lejártnál „lejárt” / „lejárt 3 napja”
/** @param {string | number} iso @param {number} [now] */
export function deadlineText(iso, now = Date.now()) {
  const n = daysUntil(iso, now);
  if (n < 0) return n === -1 ? "lejárt tegnap" : `lejárt ${-n} napja`;
  return n === 0 ? "ma" : n === 1 ? "holnap" : shortDate(iso);
}

// a chip felirata: [tárgy, lényeg] – a lényeg (az összeg) kiemelve
/** @typedef {NonNullable<ReturnType<typeof dueSummary>>} DueSummary */
/** @param {DueSummary} s @param {number} [now] @returns {[string, string]} */
export function chipText(s, now = Date.now()) {
  if (s.level === "overdue") return ["Lejárt számla", fmtFt(s.overdueAmount || s.amount)];
  return [s.deadline ? `Számla · ${deadlineText(s.deadline, now)}` : "Számla", fmtFt(s.amount)];
}

// a nyitott számlák a hu_rezsi/adatok válaszából, sorszám szerint összevonva, határidő szerint rendezve:
// [{ key, entryId, sorszam, kelte, hatarido, overdue, amount, utility, title, icon, parts: [{ sid, name, tariff|null, amount }] }] – a részek a tarifa
// sorrendjében (általános, H, éjszakai)
/** @param {RezsiData | null | undefined} data @param {number} [now] @returns {OpenBill[]} */
export function openBills(data, now = Date.now()) {
  /** @type {Map<string, OpenBill>} */
  const groups = new Map();
  const from = dayOf(now) - 90 * DAY;
  for (const hh of data?.haztartasok || []) {
    for (const f of hh.fiokok || []) {
      for (const b of f.szamlak || []) {
        const p = b?.fizetes;
        if (!p || b.tipus === "storno" || p.sztornozva || p.fizetve || p.nincs_fizetendo || !(Number(p.osszeg) > 0)) continue;
        const due = [p.hatarido, p.utemezett].filter(Boolean).sort().pop();
        if (!due || dayOf(due) < from) continue;
        const key = `${hh.entry_id}|${b.sorszam}`;
        let g = groups.get(key);
        if (!g) {
          const u = f.kozmu ? UTILITY[f.kozmu] : undefined;
          g = { key, entryId: hh.entry_id, sorszam: String(b.sorszam), kelte: b.kelte || null, hatarido: due, overdue: false, amount: 0,
            utility: f.kozmu || null, title: u?.title || f.nev, icon: u?.icon || "mdi:receipt-text-outline", parts: [] };
          groups.set(key, g);
        }
        if (due < g.hatarido) g.hatarido = due;
        g.overdue ||= !!p.lejart;
        g.amount += Number(p.osszeg);
        g.parts.push({ sid: f.sid, name: f.nev, tariff: TARIFF_NAME.get(f.dijszabas ?? "") || null, order: TARIFF_ORDER.get(f.dijszabas ?? "") ?? 99, amount: Number(p.osszeg) });
      }
    }
  }
  for (const g of groups.values()) g.parts = g.parts.sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map(({ order, ...p }) => p); // order: a push mindig ad
  return [...groups.values()].sort((a, b) => a.hatarido.localeCompare(b.hatarido) || a.sorszam.localeCompare(b.sorszam));
}

// a következő várható számlák szolgáltatásonként (villany, gáz …): a Rezsikövető várható dátuma, az összeg a legutóbbi számla alapján
// (átalányos részszámlánál ez a legjobb becslés: a Rezsikövető saját „várható” összege a fogyasztás ára, nem a kiszámlázott átalány)
// [{ utility, title, icon, date, amount|null }] – dátum szerint
/** @param {RezsiData | null | undefined} data @returns {{ utility: string | null, title: string, icon: string, date: string, amount: number | null }[]} */
export function nextBills(data) {
  /** @type {Map<string, { utility: string | null, title: string, icon: string, date: string, last: Map<string, number> }>} */
  const by = new Map();
  for (const hh of data?.haztartasok || []) {
    for (const f of hh.fiokok || []) {
      const date = f.esedekes?.kovetkezo_datum;
      if (!date || f.megszunt) continue;
      const k = f.kozmu || f.sid, u = f.kozmu ? UTILITY[f.kozmu] : undefined;
      const g = by.get(k) || { utility: f.kozmu || null, title: u?.title || f.nev, icon: u?.icon || "mdi:receipt-text-outline", date, last: new Map() };
      if (date < g.date) g.date = date;
      // a fiók legutóbbi (nem stornó) számlája – a sorszám köti össze a közös számla részeit
      const last = (f.szamlak || []).filter((b) => b && b.tipus !== "storno" && !b.fizetes?.sztornozva && b.kelte).sort((a, b) => (a?.kelte ?? "").localeCompare(b?.kelte ?? "")).pop(); // a szűrő után mindegyiknek van kelte
      if (last?.kelte) { const s = g.last.get(last.kelte) || 0; g.last.set(last.kelte, s + (Number(last.fizetes?.osszeg ?? last.osszeg) || 0)); }
      by.set(k, g);
    }
  }
  return [...by.values()].map((g) => {
    const latest = [...g.last.keys()].sort().pop();
    return { utility: g.utility, title: g.title, icon: g.icon, date: g.date, amount: latest ? g.last.get(latest) ?? null : null };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

// kerekítés a becsléshez („kb. 27 700 Ft”)
/** @param {number} v */
export const roughFt = (v) => fmtFt(v >= 1000 ? Math.round(v / 100) * 100 : Math.round(v));
