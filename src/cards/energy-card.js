import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/core/format.js";
import { hasWebSocket, defineElement, moreInfo, callWS } from "../common/ha-compat.js";
import { lens, bindTapFx, FX_CSS } from "../common/animations.js";
import { PANEL_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { SEG_CSS, segHtml } from "../common/segmented.js";
import { periodRange, indexRows, computeEnergy, combineYear, monthOffsetsOfYear, statIds, fmtFt, fmtQty, fmtHours, fmtNum } from "../common/domain/energy.js";

// =====================================================================================================================
// house-energy-card – az Energia oldal (Több menü): villanyórák, gázóra, eszközök fogyasztása és ára Nap / Hét / Hónap / Év bontásban
// (alapból a Hónap), visszalapozva. Adat: a recorder hosszú távú statisztikája (óránként; a folyamatban lévő óra az 5 percesből), minden óra az akkori árral
// (az „Energia – … ára” segédek a Rezsikövető egységárát követik és óránként megőrzik); alapdíj a Rezsikövető „várható költség”
// érzékelőjének alapdij_ft attribútumából, napra arányosítva. A számolás: common/domain/energy.js.
// Év: a hónapok egyenként, óránkénti adatból (ugyanaz a számolás, mint a Hónap nézetben), oszloponként egy hónap.
// Mozgás: csak a választó lencséje (közös lens()); az adat azonnal látszik, a diagram nem nő fel.
// Beállítás: { type: custom:house-energy-card, groups: [{ kind: electricity | ac | boiler | gas | wood, name, icon?, unit?: kWh,
//   price?: ár-segéd (Ft/egység, óránként megőrizve), base?: a Rezsikövető „várható költség” érzékelője (alapdíj), empty?: szöveg mérés nélkül,
//   bill?: { cost, expected, allowance } (a Rezsikövető számlaidőszaka), items: [{ name, icon, energy?, runtime?, watts?, rate?, power?,
//   time_only?: true (csak üzemidő, ár nélkül), estimate?: true }] }] }
// =====================================================================================================================

const H = 3600e3;
// a csoportok színe – a dizájn színeiből hangolva, sötét háttéren a színvak-ellenőrzésen átment sorrend (villany, klíma, gáz, bojler)
const KIND = {
  electricity: { color: "#c08f22", icon: "mdi:flash" },
  ac: { color: "#4a8ad0", icon: "mdi:heat-pump-outline" },
  gas: { color: "#e06a4a", icon: "mdi:fire" },
  boiler: { color: "#a77de0", icon: "mdi:water-boiler" },
  wood: { color: "#9aa3ad", icon: "mdi:fireplace" },
};
const PERIODS = [["day", "Nap"], ["week", "Hét"], ["month", "Hónap"], ["year", "Év"]];
const MONTH_NAMES = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];
const iso = (t) => new Date(t).toISOString();

export class HouseEnergyCard extends HouseCard {
  setConfig(c) {
    if (!Array.isArray(c?.groups)) throw new Error("house-energy-card: a groups lista kell");
    this._c = { ...c, groups: c.groups.map((g) => ({ unit: "kWh", ...g, color: (KIND[g.kind] || KIND.electricity).color, icon: g.icon || (KIND[g.kind] || KIND.electricity).icon })) };
    this._period = "month"; this._offset = 0; this._sel = null; this._cache = {}; this._parts = {}; this._live = this._yearMemo = null;
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ha-card { padding: 14px; box-sizing: border-box; color: var(--primary-text-color, #eef1f5); background: var(--house-card-bg, rgba(16,20,28,.55));
        border: 1px solid var(--house-line, rgba(255,255,255,.09)); border-radius: var(--house-radius, 28px); box-shadow: var(--house-shadow, none);
        -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%));
        font-variant-numeric: tabular-nums; }
      ${PANEL_CSS}
      button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      ${SEG_CSS}
      ${FX_CSS}
      .lt { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); }
      .top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
      .nav { margin-left: auto; display: flex; align-items: center; gap: 4px; }
      .nav button { width: 40px; height: 40px; border-radius: 20px; display: grid; place-items: center; background: var(--d-surface); --mdc-icon-size: 20px; position: relative; overflow: hidden; }
      .nav button:active { background: var(--d-pressed); }
      .nav button[disabled] { opacity: .3; pointer-events: none; }
      .nav .pl { min-width: 128px; text-align: center; font-size: 15px; font-weight: 500; }
      /* összesítő: a végösszeg nagy csempéje, mellette csoportonként egy */
      .sum { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
      .t { min-width: 0; padding: 12px 14px; border-radius: var(--d-r-block); background: var(--d-surface); }
      .t small { display: flex; align-items: center; gap: 7px; font-size: 13px; color: var(--d-t2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .t small i { width: 9px; height: 9px; border-radius: 3px; flex: none; background: var(--c); }
      .t b { display: block; margin-top: 4px; font-size: 24px; font-weight: 300; letter-spacing: -.02em; white-space: nowrap; }
      .t span { display: block; margin-top: 2px; font-size: 12px; color: var(--d-t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .t.tot { background: rgba(var(--d-accent), .1); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .28); }
      .t.tot b { font-size: 30px; } .t.tot span { white-space: normal; }
      .blk { margin-top: 10px; padding: 14px; border-radius: var(--d-r-block); background: var(--d-surface); }
      .bh { display: flex; align-items: baseline; gap: 8px; margin-bottom: 10px; } .bh .mx { margin-left: auto; font-size: 12px; color: var(--d-t3); white-space: nowrap; } .bh .bs { text-transform: none; letter-spacing: 0; font-weight: 400; }
      /* diagram: oszloponként a csoportok költsége egymásra rakva (2 px rés, felül 4 px kerekítés), az alapvonalhoz tapad; koppintásra a bontás */
      .bars { position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: var(--g, 4px); height: 150px; align-items: end;
        border-bottom: 1px solid var(--d-line); background: linear-gradient(var(--d-line), var(--d-line)) 0 0 / 100% 1px no-repeat; }
      .bars button { height: 100%; display: flex; align-items: flex-end; justify-content: center; border-radius: 6px 6px 0 0; }
      .bars button.cur { background: rgba(255,255,255,.04); }
      .bars button.sel { background: rgba(255,255,255,.09); }
      .stk { width: min(100%, 22px); display: flex; flex-direction: column; gap: 2px; min-height: 0; }
      .bars.yr .stk { width: min(100%, 36px); }
      .stk i { display: block; min-height: 2px; }
      .stk i:first-child { border-radius: 4px 4px 0 0; }
      .ax { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: var(--g, 4px); margin-top: 6px; font-size: 11px; color: var(--d-t3); text-align: center; }
      .ax .cur { color: #fff; font-weight: 600; }
      .lg { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 10px; font-size: 12.5px; color: var(--d-t2); }
      .lg span { display: inline-flex; align-items: center; gap: 6px; } .lg i { width: 9px; height: 9px; border-radius: 3px; background: var(--c); }
      .pk { min-height: 20px; margin-top: 8px; font-size: 13px; color: var(--d-t2); } .pk b { color: #fff; font-weight: 600; }
      .empty { height: 150px; display: grid; place-items: center; text-align: center; font-size: 13px; color: var(--d-t3); }
      /* csoportok: fejléc (ikon a csoport színével, név, összeg), a számlaidőszak sora, alatta a tételek */
      .grps { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 10px; margin-top: 10px; }
      .grp { min-width: 0; padding: 12px 14px 8px; border-radius: var(--d-r-block); background: var(--d-surface); }
      .gh { display: flex; align-items: center; gap: 10px; }
      .gh .ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; --mdc-icon-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 18%, transparent); }
      .gh .nm { min-width: 0; font-size: 16px; font-weight: 500; }
      .gh .nm small { display: block; font-size: 12px; font-weight: 400; color: var(--d-t3); }
      .gh .v { margin-left: auto; text-align: right; white-space: nowrap; } .gh .v b { display: block; font-size: 18px; font-weight: 500; } .gh .v small { font-size: 12px; color: var(--d-t3); }
      .bill { margin: 8px 0 2px; font-size: 12px; color: var(--d-t3); line-height: 1.4; } .bill b { color: var(--d-t2); font-weight: 500; }
      .r { position: relative; display: grid; grid-template-columns: 22px minmax(0, 1fr) auto auto; align-items: center; gap: 10px; min-height: 40px; margin: 0 -8px; padding: 0 8px;
        border-radius: var(--d-r-inner); cursor: pointer; --mdc-icon-size: 18px; transition: background .15s; }
      .r:active { background: var(--d-pressed); }
      .r + .r { box-shadow: 0 -1px 0 var(--d-line); }
      .r ha-icon { color: var(--d-t2); }
      .r .n { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
      .r .n em { font-style: normal; font-size: 11px; color: var(--d-t3); margin-left: 6px; }
      .r .n .w { font-size: 12px; color: rgb(var(--d-accent)); margin-left: 6px; }
      .r .q { font-size: 13px; color: var(--d-t2); text-align: right; white-space: nowrap; }
      .r .c { min-width: 64px; font-size: 14px; text-align: right; white-space: nowrap; }
      .r.fee { cursor: default; } .r.fee:active { background: none; }
      .r.none { grid-template-columns: 22px minmax(0, 1fr); cursor: default; color: var(--d-t3); } .r.none:active { background: none; }
      .ft { margin: 12px 4px 2px; font-size: 12px; line-height: 1.5; color: var(--d-t3); }
      @media (max-width: 700px) { .grps { grid-template-columns: 1fr; } .bh .bs { display: none; } .sum { grid-template-columns: repeat(2, minmax(0, 1fr)); } .nav .pl { min-width: 104px; } }
    </style><ha-card>
      <div class="top"><div data-s="seg"></div><div class="nav"><button data-nav="-1" aria-label="Előző"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
        <span class="pl" data-s="label"></span><button data-nav="1" aria-label="Következő"><ha-icon icon="mdi:chevron-right"></ha-icon></button></div></div>
      <div class="sum" data-s="sum"></div>
      <section class="blk"><div class="bh"><span class="lt">Költség</span><span class="lt bs">· fogyasztás, alapdíj nélkül</span><span class="mx" data-s="max"></span></div>
        <div data-s="chart"></div><div class="pk" data-s="pick"></div><div class="lg" data-s="legend"></div></section>
      <div class="grps" data-s="groups"></div>
      <div class="ft" data-s="foot"></div>
    </ha-card>`;
    const r = this.shadowRoot;
    bindTapFx(r, ".seg button, .nav button, .r:not(.fee):not(.none)");
    if (!this._bound) { this._bound = true; r.addEventListener("click", (e) => this._click(e)); } // egyszer: új beállításnál egy koppintás ne léptessen kettőt
    if (this._hass) { this._render(); this._load(); }
  }

  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) this._load();
    // újrarajzolás: ha a mostani értékek (teljesítmény, ár, számla) változtak – a statisztika csak lekéréskor változik
    if (this.statesChanged(h, this._liveIds(), this._cacheStamp())) this._render();
  }

  getCardSize() { return 12; }

  connectedCallback() { super.connectedCallback(); if (this._hass) this._load(); }

  _liveIds() {
    if (this._live) return this._live;
    const s = new Set();
    for (const g of this._c.groups) {
      for (const e of [g.price, g.base, g.bill?.cost, g.bill?.expected, g.bill?.allowance]) if (e) s.add(e);
      for (const it of g.items || []) { if (it.power) s.add(it.power); if (it.rate) s.add(it.rate); }
    }
    return (this._live = [...s]);
  }

  _key() { return `${this._period}|${this._offset}`; }
  _cacheStamp() { const C = this._cache[this._key()]; return `${this._key()}|${C?.at || 0}|${C?.loading ? 1 : 0}`; }
  _fresh(C, offset, now) { return C && (C.loading || now - C.at < (offset === 0 ? 5 * 6e4 : 60 * 6e4)); }

  // a választott időszak adata; az Év a hónapjaiból áll (a hónapok tárolója közös a Hónap nézettel).
  // A mostani időszak 5 percenként frissül (csak látható lapon), a régi időszak egy órán át a tárolt adatból.
  async _load(force = false) {
    const h = this._hass;
    if (!hasWebSocket(h) || !this.isConnected) return;
    const key = this._key(), period = this._period, offset = this._offset, now = Date.now();
    if (period === "year") {
      const Y = this._cache[key];
      if (!force && this._fresh(Y, offset, now)) return;
      this._cache[key] = { ...(Y || {}), loading: true, at: Y?.at || 0 };
      const offs = monthOffsetsOfYear(offset, now);
      const ents = await Promise.all(offs.map((o) => this._fetch("month", o, force && o === 0)));
      this._cache[key] = { at: Date.now(), months: offs, err: ents.some((e) => !e?.stats) };
    } else await this._fetch(period, offset, force);
    if (offset === 0) {
      this.cancel(this._refresh);
      // rejtett lapon nem kér: percenként újra megnézi, látszik-e
      const tick = () => { if (document.visibilityState === "visible") this._load(true); else this._refresh = this.later(tick, 6e4); };
      this._refresh = this.later(tick, 5 * 6e4);
    }
    if (this.isConnected && key === this._key()) this._render();
  }

  // egy időszak statisztikája: óránként (az előtte lévő órával együtt – az üzemidő-növekményhez), a folyamatban lévő óra az 5 percesből.
  // Ha már úton van, ugyanarra a kérésre vár.
  async _fetch(period, offset, force) {
    const h = this._hass, key = `${period}|${offset}`, now = Date.now(), C = this._cache[key];
    if (C?.loading) return C.wait;
    if (!force && this._fresh(C, offset, now)) return C;
    const r = periodRange(period, offset, now), ids = statIds(this._c.groups), cache = this._cache; // közben új beállítás jöhet: a régi adat a régi tárolóba kerül
    const until = Math.min(r.end, now), lastHour = Math.floor(until / H) * H;
    const ask = (start, end, p) => (end > start ? callWS(h, { type: "recorder/statistics_during_period", start_time: iso(start), end_time: iso(end),
      statistic_ids: ids, period: p, types: ["change", "max", "mean"], units: {} }) : Promise.resolve({}));
    const wait = (async () => {
      try {
        const [hourly, recent] = await Promise.all([ask(r.start - H, lastHour, "hour"), ask(lastHour, until, "5minute")]);
        const stats = {};
        for (const id of ids) stats[id] = indexRows([...(hourly?.[id] || []), ...(recent?.[id] || [])]);
        cache[key] = { at: Date.now(), stats };
      } catch (e) {
        cache[key] = { at: Date.now(), stats: C?.stats, err: true };
        console.warn("house-energy-card", e);
      }
      return cache[key];
    })();
    this._cache[key] = { ...(C || {}), loading: true, at: C?.at || 0, wait };
    return wait;
  }

  _click(e) {
    const t = e.target.closest("[data-p], [data-nav], [data-b], [data-more]");
    if (!t) return;
    if (t.dataset.p) {
      if (t.dataset.p === this._period) return;
      const from = PERIODS.findIndex(([k]) => k === this._period), to = PERIODS.findIndex(([k]) => k === t.dataset.p);
      this._period = t.dataset.p; this._offset = 0; this._sel = null; this._parts.seg = null;
      this._render(); this._load();
      lens(this.shadowRoot.querySelector(".seg"), from, to, 3);
      return;
    }
    if (t.dataset.nav) { const o = this._offset + +t.dataset.nav; if (o > 0) return; this._offset = o; this._sel = null; this._render(); this._load(); return; }
    if (t.dataset.b != null) { const i = +t.dataset.b; this._sel = this._sel === i ? null : i; this._render(); return; }
    if (t.dataset.more) moreInfo(this, t.dataset.more);
  }

  // csak a változott rész íródik újra
  _put(name, html) {
    if (this._parts[name] === html) return;
    this._parts[name] = html;
    const el = this.shadowRoot.querySelector(`[data-s="${name}"]`);
    if (el) el.innerHTML = html;
  }

  _render() {
    const h = this._hass;
    if (!h) return;
    const now = Date.now(), range = periodRange(this._period, this._offset, now), C = this._cache[this._key()];
    const state = (e) => h.states[e]?.state, attrs = (e) => h.states[e]?.attributes || {};
    const year = this._period === "year";
    this._put("seg", segHtml(PERIODS, this._period));
    this._put("label", escapeHtml(range.label));
    this.shadowRoot.querySelector('[data-nav="1"]').toggleAttribute("disabled", this._offset >= 0);
    const groups = this._c.groups;
    if (year ? !C?.months : !C?.stats) {
      const msg = C?.err ? "Az adatok most nem érhetők el" : "Betöltés…";
      this._put("sum", `<div class="t tot"><small>Összesen</small><b>–</b><span>${msg}</span></div>`);
      this._put("chart", `<div class="empty">${msg}</div>`); this._put("max", ""); this._put("pick", ""); this._put("legend", "");
      this._put("groups", ""); this._put("foot", this._foot());
      return;
    }
    const res = year ? this._year(C, range, now, state, attrs) : computeEnergy(groups, C.stats, range, now, state, attrs);
    this._put("sum", this._sum(res));
    this._chart(res, range, now);
    this._put("groups", res.groups.map((g) => this._group(g, h)).join(""));
    this._put("foot", this._foot());
  }

  // az Év: a hónapok számolása egyenként, az eredmény addig tárolva, amíg az adat és az árak nem változnak (a teljesítmény-kijelzés miatti
  // gyakori újrarajzolás ne számolja újra az egész évet)
  _year(C, range, now, state, attrs) {
    const groups = this._c.groups, first = new Date(range.start).getFullYear() * 12;
    const ents = C.months.map((o) => ({ o, C: this._cache[`month|${o}`] })).filter((x) => x.C?.stats);
    const stamp = `${C.at}|${ents.map((x) => x.C.at).join(",")}|${groups.map((g) => `${state(g.price)}|${state(g.base)}`).join(",")}`;
    if (this._yearMemo?.stamp === stamp) return this._yearMemo.res;
    const months = ents.map(({ o, C: mc }) => {
      const mr = periodRange("month", o, now);
      const d = new Date(mr.start);
      return { m: d.getFullYear() * 12 + d.getMonth() - first, res: computeEnergy(groups, mc.stats, mr, now, state, attrs) };
    });
    const res = combineYear(groups, months, range);
    this._yearMemo = { stamp, res };
    return res;
  }

  _sum(res) {
    const partial = res.groups.some(g => g.unpriced > 0);
    const tiles = res.groups.map((g) => {
      const timeOnly = g.items.length && g.items.every((it) => it.time_only);
      if (timeOnly) return `<div class="t" style="--c:${g.color}"><small><i></i>${escapeHtml(g.name)}</small><b>${fmtHours(g.items.reduce((s, it) => s + it.qty, 0))}</b><span>üzemidő</span></div>`;
      if (!g.items.length) return `<div class="t" style="--c:${g.color}"><small><i></i>${escapeHtml(g.name)}</small><b>${g.fee ? fmtFt(g.fee) : "–"}</b><span>${g.fee ? "csak alapdíj" : "nincs mérés"}</span></div>`;
      const est = g.items.some((it) => it.estimated && it.hasData);
      return `<div class="t" style="--c:${g.color}"><small><i></i>${escapeHtml(g.name)}</small><b>${g.unpriced ? "Részösszeg " : ""}${fmtFt(g.total)}</b><span>${fmtQty(g.qty, g.unit)}${est ? " · becsült is" : ""}</span></div>`;
    });
    const since = this._period === "year" && res.first != null ? ` · ${new Date(res.first).toLocaleDateString("hu-HU", { month: "short", day: "numeric" })} óta` : "";
    return `<div class="t tot"><small>${partial ? "Részösszeg" : "Összesen"}</small><b>${fmtFt(res.total)}</b><span>${partial ? "hiányos árak" : "alapdíjjal együtt"}${since}</span></div>${tiles.join("")}`;
  }

  _chart(res, range, now) {
    const priced = res.groups.filter((g) => g.price && g.items.some((it) => !it.time_only));
    const n = range.buckets.length, tot = range.buckets.map((_, i) => priced.reduce((s, g) => s + g.bucketCost[i], 0));
    const partial = (i) => priced.some(g => g.bucketUnpriced[i] > 0);
    const max = Math.max(0, ...tot);
    if (this._sel != null && this._sel >= n) this._sel = null;
    if (!(max > 0)) {
      this._put("chart", `<div class="empty">${priced.some(g => g.unpriced > 0) ? "Hiányzik az egységár" : priced.some(g => g.qty > 0) ? "A mért fogyasztás díja 0 Ft" : "Erre az időszakra még nincs mért fogyasztás"}</div>`); this._put("max", ""); this._put("pick", "");
    } else {
      const showLabel = (i) => this._period === "day" ? i % 3 === 0 : this._period === "week" || this._period === "year" ? true : [0, 4, 9, 14, 19, 24, 29].includes(i);
      const bars = range.buckets.map((b, i) => {
        const cur = now >= b.t0 && now < b.t1, segs = priced.filter((g) => g.bucketCost[i] > 0).reverse();
        const hgt = tot[i] > 0 ? Math.max(2, (tot[i] / max) * 100) : 0;
        const stk = hgt ? `<span class="stk" style="height:${hgt.toFixed(1)}%">${segs.map((g) => `<i style="flex:${g.bucketCost[i].toFixed(3)} 1 0;background:${g.color}"></i>`).join("")}</span>` : "";
        return `<button data-b="${i}" class="${cur ? "cur" : ""}${this._sel === i ? " sel" : ""}" aria-label="${escapeHtml(b.label)}: ${partial(i) ? "részösszeg " : ""}${fmtFt(tot[i])}">${stk}</button>`;
      }).join("");
      const ax = range.buckets.map((b, i) => `<span class="${now >= b.t0 && now < b.t1 ? "cur" : ""}">${showLabel(i) ? escapeHtml(b.label) : ""}</span>`).join("");
      const gap = n > 24 ? 2 : this._period === "year" ? 8 : 4;
      this._put("chart", `<div class="bars${this._period === "year" ? " yr" : ""}" style="--n:${n};--g:${gap}px">${bars}</div><div class="ax" style="--n:${n};--g:${gap}px">${ax}</div>`);
      this._put("max", `legmagasabb oszlop: ${fmtFt(max)}`);
      const i = this._sel;
      if (i == null) this._put("pick", "Koppints egy oszlopra a bontásért");
      else {
        const b = range.buckets[i],
          when = this._period === "year" ? MONTH_NAMES[new Date(b.t0).getMonth()]
          : this._period === "day" ? `${b.label}:00–${range.buckets[i+1]?.label ?? 0}:00`
          : this._period === "week" ? new Date(b.t0).toLocaleDateString("hu-HU", { month: "short", day: "numeric", weekday: "long" })
          : new Date(b.t0).toLocaleDateString("hu-HU", { month: "long", day: "numeric" });
        const parts = priced.filter((g) => g.bucketCost[i] > 0).map((g) => `${escapeHtml(g.name)} ${fmtFt(g.bucketCost[i])}`);
        this._put("pick", `<b>${escapeHtml(when)}: ${partial(i) ? "részösszeg " : ""}${fmtFt(tot[i])}</b>${parts.length ? " · " + parts.join(" · ") : ""}`);
      }
    }
    this._put("legend", priced.map((g) => `<span style="--c:${g.color}"><i></i>${escapeHtml(g.name)}</span>`).join(""));
  }

  _group(g, h) {
    const st = (e) => h.states[e];
    const timeOnly = g.items.length && g.items.every((it) => it.time_only);
    const right = timeOnly ? `<b>${fmtHours(g.items.reduce((s, it) => s + it.qty, 0))}</b><small>üzemidő</small>`
      : !g.items.length ? `<b>${g.fee ? fmtFt(g.fee) : "–"}</b><small>${g.fee ? "alapdíj" : ""}</small>` : `<b>${g.unpriced ? "Részösszeg " : ""}${fmtFt(g.total)}</b><small>${fmtQty(g.qty, g.unit)}</small>`;
    const price = +st(g.price)?.state;
    const sub = g.price && Number.isFinite(price) ? `<small>${fmtNum(price, 2)} Ft/${escapeHtml(g.unit)}</small>` : g.sub ? `<small>${escapeHtml(g.sub)}</small>` : "";
    let bill = "";
    if (g.bill) {
      const v = (e) => { const x = +st(e)?.state; return Number.isFinite(x) ? x : null; };
      const cost = v(g.bill.cost), exp = v(g.bill.expected), allow = v(g.bill.allowance), allowUnit = st(g.bill.allowance)?.attributes?.unit_of_measurement || g.unit;
      const bits = [cost != null ? `eddig <b>${fmtFt(cost)}</b>` : "", exp != null ? `várható <b>${fmtFt(exp)}</b>` : "", allow != null ? `kedvezményes keretből maradt <b>${fmtNum(allow)} ${escapeHtml(allowUnit)}</b>` : ""].filter(Boolean);
      if (bits.length) bill = `<div class="bill">Számlaidőszak (Rezsikövető): ${bits.join(" · ")}</div>`;
    }
    if (g.unpriced > 0) bill += `<div class="bill">Egységár nélkül: ${fmtQty(g.unpriced, g.unit)}. Az összeg hiányos.</div>`;
    if (g.fallbackQty > 0) bill += `<div class="bill">Mai árral számolva: ${fmtQty(g.fallbackQty, g.unit)}</div>`;
    const rows = g.items.map((it) => {
      const p = +st(it.power)?.state, live = it.power && Number.isFinite(p) && p >= 1 ? `<span class="w">${fmtNum(p)} W</span>` : "";
      const est = it.estimated && it.hasData ? "<em>becsült</em>" : "";
      const q = it.time_only ? fmtHours(it.qty) : it.hasData ? fmtQty(it.qty, g.unit) : "nincs adat";
      return `<div class="r" data-more="${escapeHtml(it.energy || it.runtime || it.power || "")}" data-mv><ha-icon icon="${escapeHtml(it.icon || g.icon)}"></ha-icon>` +
        `<span class="n">${escapeHtml(it.name)}${est}${live}</span><span class="q">${q}</span><span class="c">${it.time_only ? "" : it.unpriced ? (it.cost ? fmtFt(it.cost) + " (rész)" : "árhiány") : it.hasData ? fmtFt(it.cost) : ""}</span></div>`;
    });
    if (!g.items.length) rows.push(`<div class="r none"><ha-icon icon="mdi:information-outline"></ha-icon><span class="n">${escapeHtml(g.empty || "Nincs mérés")}</span></div>`);
    if (g.fee) rows.push(`<div class="r fee"><ha-icon icon="mdi:receipt-text-outline"></ha-icon><span class="n">Alapdíj</span><span class="q"></span><span class="c">${fmtFt(g.fee)}</span></div>`);
    return `<div class="grp" style="--c:${g.color}"><div class="gh"><span class="ic"><ha-icon icon="${escapeHtml(g.icon)}"></ha-icon></span><span class="nm">${escapeHtml(g.name)}${sub}</span>` +
      `<span class="v">${right}</span></div>${bill}${rows.join("")}</div>`;
  }

  _foot() {
    return "A forintok tájékoztató jellegűek: minden óra az akkor érvényes egységárral (Rezsikövető) számolva, a régebbi időszak a mai árral, amíg nincs róla feljegyzett ár. " +
      "A villanyórák teljes fogyasztása nem látszik, csak a mért eszközöké; a „becsült” tételek az üzemidőből és a gyári teljesítményből számolódnak.";
  }
}
defineElement("house-energy-card", HouseEnergyCard, { name: "Energia (Nappali)", description: "Villany, klíma, bojler és gáz fogyasztása és ára Nap / Hét / Hónap / Év bontásban" });
