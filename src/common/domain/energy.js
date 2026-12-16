// common/domain/energy.js – az Energia oldal számolása. Függés nélkül, tiszta függvények (egységteszt: tools/test/energy.test.mjs).
// Bemenet: a recorder óránkénti hosszú távú statisztikája (recorder/statistics_during_period, period: hour, types: change / max / mean) – ezt a
// kártya kéri le, itt csak a számolás van. Minden óra az akkori árral szorzódik (az ár-segéd adott órai átlaga); ha arra az órára nincs ár
// (az ár-segéd előtti idő), a mostani árral.
// Tételfajták (a beállításban)
//   energy – egyre növő kWh-számláló (state_class total_increasing): az óra „change”-e
//   runtime – a HA history_stats „… ma” üzemidő-mérője (óra, éjfélkor nullázódik): az óra növekménye a „max”-ból; ebből
//             watts → kWh (becslés a névleges teljesítményből), rate → m³ (a gázkazán óránkénti fogyasztásából), egyik sem → csak az üzemidő
//   energy + runtime – a mérő előtti időre (az első mért óra előtt) a becslés pótolja.

// A beállítás (a house-energy-card groups listája; a kártya fejléce írja le) és a számolás eredményének alakja.
/** @typedef {{ name?: string, icon?: string, energy?: string, runtime?: string, watts?: number, rate?: string, power?: string,
 *   time_only?: boolean, estimate?: boolean }} EnergyItem */
/** @typedef {{ kind?: string, name?: string, icon?: string, unit?: string, color?: string, price?: string, base?: string, empty?: string,
 *   bill?: { cost?: string, expected?: string, allowance?: string }, items?: EnergyItem[] }} EnergyGroup */
/** egy óra a statisztikából (indexRows); n: hány „mean” érték átlaga @typedef {{ change: number | null, max: number | null, mean: number | null, n: number }} StatHour */
/** @typedef {Map<number, StatHour>} StatIndex */
/** @typedef {{ start: number | string, change?: number | null, max?: number | null, mean?: number | null }} StatRow */
/** @typedef {{ t0: number, t1: number, label: string }} Bucket */
/** @typedef {{ start: number, end: number, buckets: Bucket[], label: string }} PeriodRange */
/** @typedef {EnergyItem & { qty: number, cost: number, unpriced: number, fallbackQty: number, estimated: boolean, hasData: boolean }} EnergyItemResult */
/** @typedef {Omit<EnergyGroup, "items"> & { items: EnergyItemResult[], qty: number, cost: number, fee: number, total: number, bucketCost: number[],
 *   bucketQty: number[], bucketUnpriced: number[], unpriced: number, fallbackQty: number, hasData: boolean }} EnergyGroupResult */
/** @typedef {{ groups: EnergyGroupResult[], total: number, hours: number, days: number, first: number | null }} EnergyResult */
/** az entitás mostani állapota @typedef {(entityId: string | undefined) => string | undefined} StateFn */
/** a Rezsikövető „várható költség” érzékelőjének attribútumai (ami ebből számít)
 * @typedef {{ alapdij_ft?: unknown, idoszak_kezdete?: string, idoszak_vege?: string }} FeeAttrs */
/** @typedef {(entityId: string) => FeeAttrs} AttrsFn */

const H = 3600e3, DAY_NAMES = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
const MONTHS = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];
export const MON_SHORT = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];
const MON_AXIS = ["jan", "feb", "már", "ápr", "máj", "jún", "júl", "aug", "szep", "okt", "nov", "dec"];
export const WEEKDAY_SHORT = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];

/** @param {number} t */
const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** @param {number} t @param {number} n */
const addDays = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };

// a választott időszak: period = day | week | month | year, offset = 0 (a mostani), -1 (az előző) …; a hét hétfőn kezdődik.
// buckets: a diagram oszlopai – Nap: órák, Hét / Hónap: napok, Év: hónapok (helyi idő szerint, nyári időszámításnál a nap 23 / 25 órás)
/** @param {string} period @param {number} offset @param {number} now @returns {PeriodRange} */
export function periodRange(period, offset, now) {
  const today = midnight(now);
  let /** @type {number} */ start, /** @type {number} */ end;
  /** @type {Bucket[]} */
  const buckets = [];
  if (period === "day") {
    start = addDays(today, offset); end = addDays(start, 1);
    for (let t0 = start; t0 < end; t0 += H) {
      const hour = new Date(t0).getHours();
      const suffix = t0 > start && new Date(t0-H).getHours() === hour ? "b" :
        t0+H < end && new Date(t0+H).getHours() === hour ? "a" : "";
      buckets.push({ t0, t1: Math.min(end,t0+H), label: String(hour) + suffix });
    }
  } else if (period === "year") {
    const y = new Date(today).getFullYear() + offset;
    start = new Date(y, 0, 1).getTime(); end = new Date(y + 1, 0, 1).getTime();
    for (let m = 0; m < 12; m++) buckets.push({ t0: new Date(y, m, 1).getTime(), t1: new Date(y, m + 1, 1).getTime(), label: MON_AXIS[m] });
  } else {
    if (period === "week") { const dow = (new Date(today).getDay() + 6) % 7; start = addDays(today, -dow + 7 * offset); end = addDays(start, 7); }
    else { const d = new Date(today); start = new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime(); end = new Date(d.getFullYear(), d.getMonth() + offset + 1, 1).getTime(); }
    for (let t0 = start; t0 < end; t0 = addDays(t0, 1)) {
      const d = new Date(t0);
      buckets.push({ t0, t1: addDays(t0, 1), label: period === "week" ? WEEKDAY_SHORT[(d.getDay() + 6) % 7] : String(d.getDate()) });
    }
  }
  return { start, end, buckets, label: periodLabel(period, offset, start, end, now) };
}

/** @param {string} period @param {number} offset @param {number} start @param {number} end @param {number} [now] */
export function periodLabel(period, offset, start, end, now = Date.now()) {
  const s = new Date(start), e = new Date(end - 1);
  if (period === "day") {
    if (offset === 0) return "Ma";
    if (offset === -1) return "Tegnap";
    return `${MON_SHORT[s.getMonth()]} ${s.getDate()}., ${DAY_NAMES[s.getDay()]}`;
  }
  if (period === "week") {
    if (offset === 0) return "Ez a hét";
    if (offset === -1) return "Múlt hét";
    return s.getMonth() === e.getMonth() ? `${MON_SHORT[s.getMonth()]} ${s.getDate()}–${e.getDate()}.` : `${MON_SHORT[s.getMonth()]} ${s.getDate()}. – ${MON_SHORT[e.getMonth()]} ${e.getDate()}.`;
  }
  if (period === "year") return offset === 0 ? "Idén" : offset === -1 ? "Tavaly" : String(s.getFullYear());
  const name = MONTHS[s.getMonth()];
  const cap = name[0].toUpperCase() + name.slice(1);
  return s.getFullYear() === new Date(now).getFullYear() ? cap : `${s.getFullYear()}. ${name}`;
}

// a HA statisztika-sorai (start ms-ban vagy ISO-szövegben) → Map(óra kezdete ms → sor); több sor ugyanarra az órára (az 5 perces pótlás) összevonva:
// change összeadva, max a legnagyobb, mean átlagolva
/** @param {StatRow[] | null | undefined} rows @returns {StatIndex} */
export function indexRows(rows) {
  /** @type {StatIndex} */
  const m = new Map();
  for (const r of rows || []) {
    const t = typeof r.start === "number" ? r.start : Date.parse(r.start);
    const k = Math.floor(t / H) * H, o = m.get(k);
    if (!o) { m.set(k, { change: r.change ?? null, max: r.max ?? null, mean: r.mean ?? null, n: r.mean != null ? 1 : 0 }); continue; }
    if (r.change != null) o.change = (o.change || 0) + r.change;
    if (r.max != null) o.max = o.max == null ? r.max : Math.max(o.max, r.max);
    if (r.mean != null) { o.mean = ((o.mean || 0) * o.n + r.mean) / (o.n + 1); o.n++; }
  }
  return m;
}

// az üzemidő-mérő (… ma, óra) órás növekménye a „max”-ból: ha nőtt, a különbség; ha érdemben csökkent (éjféli nullázás), az új érték maga.
// A history_stats újraszámoláskor hajszálnyit visszaléphet (pl. 6,016 → 6,015 óra) – ez nem nullázás, különben a napi összeg még egyszer
// hozzáadódna; RESET_DROP (3 perc) alatti visszalépés 0 növekmény.
// prevMax: a tartomány előtti óra értéke; ha nincs, az első ismert érték maga a növekmény (a mérő éjfél óta számol, így a napi összeg pontos).
// Hiányzó óránál nincs növekmény, és az előző érték marad az összevetés alapja.
const RESET_DROP = 0.05;
/** @param {StatIndex} index @param {number[]} hours @param {number | null} [prevMax] @returns {Map<number, number>} */
export function runtimeIncrements(index, hours, prevMax = null) {
  /** @type {Map<number, number>} */
  const out = new Map();
  let prev = prevMax;
  for (const h of hours) {
    const r = index.get(h);
    if (!r || r.max == null) continue;
    const v = r.max;
    out.set(h, prev == null ? v : v >= prev - RESET_DROP ? Math.max(0, v - prev) : v);
    prev = v;
  }
  return out;
}

// egy csoport egy tételének óránkénti mennyisége (kWh, m³ vagy óra): Map(óra → mennyiség), és hogy becslés-e
/** @param {EnergyItem} item @param {Record<string, StatIndex>} stats @param {number[]} hours @param {StateFn} state */
export function itemHourly(item, stats, hours, state) {
  /** @type {Map<number, number>} */
  const out = new Map();
  let estimated = false;
  const runIdx = item.runtime ? stats[item.runtime] : null;
  const runInc = runIdx ? runtimeIncrements(runIdx, hours, runIdx.get(hours[0] - H)?.max ?? null) : null;
  const perHour = item.watts ? item.watts / 1000 : item.rate ? (Number.isFinite(Number(state(item.rate))) ? Number(state(item.rate)) : 0) : item.runtime && !item.energy ? 1 : 0;
  if (item.energy) {
    const idx = stats[item.energy] || new Map();
    const first = [...idx.keys()].filter((k) => idx.get(k)?.change != null).sort((a, b) => a - b)[0] ?? Infinity;
    for (const h of hours) {
      const r = idx.get(h);
      if (r && r.change != null) out.set(h, Math.max(0, r.change));
      else if (runInc && h < first && runInc.has(h)) { out.set(h, (runInc.get(h) ?? 0) * perHour); estimated = true; } // a has() fent: mindig van érték
    }
  } else if (runInc) {
    for (const [h, v] of runInc) out.set(h, v * perHour);
    estimated = !!(item.watts || item.rate);
  }
  return { hourly: out, estimated: estimated || !!item.estimate };
}

// az alapdíj napi része a Rezsikövető „várható költség” érzékelőjéből: alapdij_ft a számlázási időszakra (idoszak_kezdete … idoszak_vege)
/** @param {FeeAttrs | null | undefined} attrs */
export function baseFeePerDay(attrs) {
  const fee = Number(attrs?.alapdij_ft), s = Date.parse(attrs?.idoszak_kezdete ?? ""), e = Date.parse(attrs?.idoszak_vege ?? "");
  if (!Number.isFinite(fee) || !Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return fee / Math.round((e - s) / 864e5);
}

// a választott időszakból ennyi nap számít az alapdíjhoz: a ma is (egészként), a jövő nem
/** @param {{ start: number, end: number }} range @param {number} now */
export function feeDays(range, now) {
  let n = 0;
  for (let t = range.start; t < range.end && t <= now; t = addDays(t, 1)) n++;
  return n;
}

// a teljes számolás: groups = a beállítás csoportjai, stats = { statisztika-azonosító: indexRows(...) }, state(e) = az entitás mostani állapota,
// attrs(e) = az attribútumai. Eredmény csoportonként: mennyiség, költség, tételek, oszloponkénti költség, alapdíj; days = az alapdíjas napok,
// first = a legkorábbi óra, amelyről van adat (az éves összesítéshez).
/** @param {EnergyGroup[]} groups @param {Record<string, StatIndex>} stats @param {PeriodRange} range @param {number} now @param {StateFn} state
 *  @param {AttrsFn} attrs @returns {EnergyResult} */
export function computeEnergy(groups, stats, range, now, state, attrs) {
  const until = Math.min(range.end, now);
  /** @type {number[]} */
  const hours = [];
  for (let h = Math.floor(range.start / H) * H; h < until; h += H) hours.push(h);
  const days = feeDays(range, now);
  /** @type {number | null} */
  let first = null;
  const res = groups.map((g) => {
    const priceIdx = g.price ? stats[g.price] : null;
    const raw = g.price ? state(g.price) : undefined;
    const nowPrice = raw == null || String(raw).trim() === "" ? NaN : Number(raw);
    const bucketUnpriced = range.buckets.map(() => 0);
    const bucketCost = range.buckets.map(() => 0), bucketQty = range.buckets.map(() => 0);
    let qty = 0, cost = 0, hasData = false;
    const items = (g.items || []).map((it) => {
      const { hourly, estimated } = itemHourly(it, stats, hours, state);
      let q = 0, c = 0, unpriced = 0, fallbackQty = 0;
      for (const [h, v] of hourly) {
        if (first == null || h < first) first = h;
        const historical = priceIdx?.get(h)?.mean;
        const priced = !it.time_only && !!g.price;
        const missing = priced && historical == null && !Number.isFinite(nowPrice);
        if (missing) unpriced += v;
        else if (priced && historical == null) fallbackQty += v;
        const cc = priced && !missing ? v * (historical ?? nowPrice) : 0;
        q += v; c += cc;
        const bi = range.buckets.findIndex((b) => h >= b.t0 && h < b.t1);
        if (bi >= 0 && !it.time_only) { bucketCost[bi] += cc; bucketQty[bi] += v; if (missing) bucketUnpriced[bi] += v; }
      }
      if (hourly.size) hasData = true;
      if (!it.time_only) { qty += q; cost += c; }
      return { ...it, qty: q, cost: c, unpriced, fallbackQty, estimated, hasData: hourly.size > 0 };
    });
    const fee = g.base ? baseFeePerDay(attrs(g.base)) * days : 0;
    return { ...g, items, qty, cost, fee, total: cost + fee, bucketCost, bucketQty, hasData, bucketUnpriced,
      unpriced: items.reduce((sum, it) => sum + it.unpriced, 0),
      fallbackQty: items.reduce((sum, it) => sum + it.fallbackQty, 0) };
  });
  return { groups: res, total: res.reduce((s, g) => s + g.total, 0), hours: hours.length, days, first };
}

// az év hónapjainak eltolása a mostani hónaphoz képest (0 = a mostani, -1 = az előző …), a jövő nélkül
/** @param {number} offset @param {number} now @returns {number[]} */
export function monthOffsetsOfYear(offset, now) {
  /** @type {number[]} */
  const out = [];
  const cur = new Date(now).getMonth();
  for (let m = 0; m < 12; m++) { const o = offset * 12 + m - cur; if (o <= 0) out.push(o); }
  return out;
}

// az Év nézet: a hónaponkénti computeEnergy-eredmények összegzése (months = [{ m: 0–11, res }]), oszloponként egy hónap.
// A mérés kezdete (az első adat napja) előtti idő nem számít – az alapdíj sem, különben az év elejére csak alapdíj jutna.
/** @param {EnergyGroup[]} groups @param {{ m: number, res: EnergyResult }[]} months @param {PeriodRange} range */
export function combineYear(groups, months, range) {
  const firsts = months.map((x) => x.res.first).filter((t) => t != null);
  const first = firsts.length ? Math.min(...firsts) : null, firstDay = first != null ? midnight(first) : null;
  const res = groups.map((g, gi) => {
    const bucketUnpriced = range.buckets.map(() => 0);
    const bucketCost = range.buckets.map(() => 0), bucketQty = range.buckets.map(() => 0);
    const items = (g.items || []).map((it) => ({ ...it, qty: 0, cost: 0, unpriced: 0, fallbackQty: 0, estimated: false, hasData: false }));
    let qty = 0, cost = 0, fee = 0, hasData = false;
    for (const { m, res: mr } of months) {
      const b = range.buckets[m], mg = mr.groups[gi];
      if (!b || !mg || firstDay == null || b.t1 <= firstDay) continue;
      mg.items.forEach((it, ii) => { const o = items[ii]; o.qty += it.qty; o.cost += it.cost; o.unpriced += it.unpriced ?? 0; o.fallbackQty += it.fallbackQty ?? 0; o.estimated ||= it.estimated && it.hasData; o.hasData ||= it.hasData; });
      qty += mg.qty; cost += mg.cost; hasData ||= mg.hasData;
      bucketUnpriced[m] = mg.unpriced ?? 0; bucketCost[m] = mg.cost; bucketQty[m] = mg.qty;
      const skip = b.t0 < firstDay ? Math.round((firstDay - b.t0) / 864e5) : 0;
      if (mr.days > 0) fee += (mg.fee * Math.max(0, mr.days - skip)) / mr.days;
    }
    return { ...g, items, qty, cost, fee, total: cost + fee, bucketCost, bucketQty, hasData, bucketUnpriced,
      unpriced: items.reduce((sum, it) => sum + it.unpriced, 0),
      fallbackQty: items.reduce((sum, it) => sum + it.fallbackQty, 0) };
  });
  return { groups: res, total: res.reduce((s, g) => s + g.total, 0), first };
}

// a lekérendő statisztika-azonosítók (egyszer mindegyik)
/** @param {EnergyGroup[]} groups @returns {string[]} */
export function statIds(groups) {
  /** @type {Set<string>} */
  const s = new Set();
  for (const g of groups) {
    if (g.price) s.add(g.price);
    for (const it of g.items || []) { if (it.energy) s.add(it.energy); if (it.runtime) s.add(it.runtime); }
  }
  return [...s];
}

// számformázás magyarul: ezres tagolás szóközzel (keskeny, nem törő), tizedesvessző
const NB = " ";
/** @param {number} v @param {number} [digits] */
export function fmtNum(v, digits = 0) {
  if (!Number.isFinite(v)) return "–";
  const s = Math.abs(v).toFixed(digits), [i, f] = s.split(".");
  return (v < 0 ? "−" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, NB) + (f ? "," + f : "");
}
/** @param {number} v */
export const fmtFt = (v) => `${fmtNum(Math.round(v))}${NB}Ft`;
// mennyiség: kicsinél több tizedes (0,35 kWh), nagynál kevesebb (123 kWh)
/** @param {number} v @param {string} unit */
export function fmtQty(v, unit) {
  if (!Number.isFinite(v)) return "–";
  const d = v === 0 ? 0 : v < 10 ? 2 : v < 100 ? 1 : 0;
  return `${fmtNum(v, d)}${NB}${unit}`;
}
// üzemidő: 3 ó 38 p; 100 óra fölött (az Év nézetben) a perc már csak zaj
/** @param {number} v */
export function fmtHours(v) {
  if (!Number.isFinite(v) || v <= 0) return "0 perc";
  if (v >= 100) return `${fmtNum(Math.round(v))}${NB}ó`;
  const t = Math.round(v * 60), h = Math.floor(t / 60), m = t % 60; // percre kerekítve, hogy ne legyen „1 ó 60 p”
  return h ? `${h}${NB}ó${m ? ` ${m}${NB}p` : ""}` : `${m}${NB}perc`;
}
