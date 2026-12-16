// Egységteszt: common/domain/energy.js. Kitalált adatokkal.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const E = await load("common/domain/energy.js");
const H = 3600e3;
const at = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();

describe("időszakok", () => {
  const now = at(2026, 12, 9, 15) + 20 * 60e3; // szerda 15:20
  it("Nap: 24 óra, felirat", () => {
    const r = E.periodRange("day", 0, now);
    assert.equal(r.start, at(2026, 12, 9)); assert.equal(r.buckets.length, 24); assert.equal(r.label, "Ma");
    assert.equal(E.periodRange("day", -1, now).label, "Tegnap");
  });
  it("Hét: hétfőn kezdődik, 7 nap", () => {
    const r = E.periodRange("week", 0, now);
    assert.equal(r.start, at(2026, 12, 7)); assert.equal(r.end, at(2026, 12, 14)); assert.equal(r.buckets.length, 7); assert.equal(r.buckets[0].label, "H");
    assert.equal(E.periodRange("week", -1, now).label, "Múlt hét");
  });
  it("Hónap: a hónap napjai, előző hónap", () => {
    const r = E.periodRange("month", 0, now);
    assert.equal(r.buckets.length, 31); assert.equal(r.label, "December");
    const p = E.periodRange("month", -1, now);
    assert.equal(p.start, at(2026, 11, 1)); assert.equal(p.buckets.length, 30); assert.equal(p.label, "November");
    assert.equal(E.periodRange("month", -12, now).label, "2025. december");
  });
});

describe("Év nézet", () => {
  const now = at(2026, 12, 9, 15);
  it("12 havi oszlop, felirat, a hónapok eltolása a jövő nélkül", () => {
    const r = E.periodRange("year", 0, now);
    assert.equal(r.start, at(2026, 1, 1)); assert.equal(r.end, at(2027, 1, 1)); assert.equal(r.buckets.length, 12);
    assert.equal(r.buckets[11].t0, at(2026, 12, 1)); assert.equal(r.label, "Idén");
    assert.equal(E.periodRange("year", -1, now).label, "Tavaly"); assert.equal(E.periodRange("year", -2, now).label, "2024");
    assert.deepEqual(E.monthOffsetsOfYear(0, now), [-11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0]);
    assert.equal(E.monthOffsetsOfYear(-1, now)[11], -12);
    assert.deepEqual(E.monthOffsetsOfYear(0, at(2026, 3, 5)), [-2, -1, 0]);
  });
  it("összegzés: hónaponként egy oszlop; a mérés kezdete előtt alapdíj sincs, az első hónapban arányosan", () => {
    const range = E.periodRange("year", 0, now);
    const g = (cost, fee, q) => ({ qty: q, cost, fee, hasData: true, items: [{ qty: q, cost, estimated: true, hasData: true }] });
    const months = [
      { m: 8, res: { first: null, days: 30, groups: [g(0, 300, 0)] } },              // szeptember: nincs adat
      { m: 9, res: { first: at(2026, 10, 21), days: 31, groups: [g(100, 310, 1)] } }, // október 21-től
      { m: 10, res: { first: at(2026, 11, 1), days: 30, groups: [g(200, 300, 2)] } },
    ];
    const res = E.combineYear([{ name: "Gáz", items: [{ name: "Kazán" }] }], months, range);
    const x = res.groups[0];
    assert.equal(res.first, at(2026, 10, 21));
    assert.equal(x.bucketCost[8], 0); assert.equal(x.bucketCost[9], 100); assert.equal(x.bucketCost[10], 200);
    assert.equal(x.cost, 300); assert.equal(x.qty, 3); assert.equal(x.items[0].qty, 3); assert.equal(x.items[0].estimated, true);
    assert.ok(Math.abs(x.fee - (310 * 11 / 31 + 300)) < 1e-9);
    assert.ok(Math.abs(res.total - (300 + x.fee)) < 1e-9);
  });
});

describe("statisztika-sorok", () => {
  it("üzemidő: a hajszálnyi visszalépés nem nullázás (különben a napi összeg kétszer számolódna)", () => {
    const idx = new Map([[0, { max: 5.9 }], [H, { max: 6.016 }], [2 * H, { max: 6.015 }], [3 * H, { max: 6.015 }], [4 * H, { max: 0.2 }]]);
    const inc = E.runtimeIncrements(idx, [H, 2 * H, 3 * H, 4 * H], 5.9);
    assert.ok(Math.abs(inc.get(H) - 0.116) < 1e-9); assert.equal(inc.get(2 * H), 0); assert.equal(inc.get(3 * H), 0); assert.equal(inc.get(4 * H), 0.2);
  });
  it("indexRows: az 5 perces sorok egy órába vonódnak össze", () => {
    const h0 = at(2026, 12, 9, 15);
    const m = E.indexRows([{ start: h0, change: 0.1, max: 1, mean: 10 }, { start: h0 + 300e3, change: 0.2, max: 1.5, mean: 20 }]);
    const r = m.get(h0);
    assert.ok(Math.abs(r.change - 0.3) < 1e-9); assert.equal(r.max, 1.5); assert.equal(r.mean, 15);
  });
  it("runtimeIncrements: növekmény, éjféli nullázás, hiányzó óra", () => {
    const h = (k) => at(2026, 12, 8, 21) + k * H;
    const idx = E.indexRows([{ start: h(0), max: 2 }, { start: h(1), max: 2.5 }, { start: h(3), max: 0.4 }, { start: h(4), max: 1.4 }]);
    const inc = E.runtimeIncrements(idx, [h(0), h(1), h(2), h(3), h(4)], 1.5);
    assert.equal(inc.get(h(0)), 0.5); assert.equal(inc.get(h(1)), 0.5); assert.equal(inc.has(h(2)), false);
    assert.equal(inc.get(h(3)), 0.4); assert.ok(Math.abs(inc.get(h(4)) - 1) < 1e-9);
  });
});

describe("számolás", () => {
  const now = at(2026, 12, 9, 3) + 10 * 60e3;
  const range = E.periodRange("day", 0, now); // 0–3 óra lezárt, a 3. óra folyamatban
  const hr = (k) => range.start + k * H;
  const states = { "sensor.ar": "40", "input_number.rate": "2", "sensor.alap": "154" };
  const attrs = { "sensor.alap": { alapdij_ft: 310, idoszak_kezdete: "2026-12-01", idoszak_vege: "2027-01-01" } };
  const stats = {
    "sensor.ar": E.indexRows([{ start: hr(0), mean: 30 }]), // csak a 0. órára van feljegyzett ár
    "sensor.e": E.indexRows([{ start: hr(0), change: 1 }, { start: hr(1), change: 2 }]),
    "sensor.run": E.indexRows([{ start: hr(-1), max: 5 }, { start: hr(0), max: 0.5 }, { start: hr(1), max: 1 }]),
    "sensor.fa": E.indexRows([{ start: hr(0), max: 0.25 }]),
  };
  const groups = [
    { name: "Villany", price: "sensor.ar", base: "sensor.alap", items: [{ name: "Gép", energy: "sensor.e" }, { name: "Klíma", runtime: "sensor.run", watts: 1000 }] },
    { name: "Gáz", price: "sensor.ar", items: [{ name: "Kazán", runtime: "sensor.run", rate: "input_number.rate" }] },
    { name: "Fa", items: [{ name: "Vegyes", runtime: "sensor.fa", time_only: true }] },
  ];
  const res = E.computeEnergy(groups, stats, range, now, (e) => states[e], (e) => attrs[e]);
  it("energiamérő: az órás változás × az akkori ár (hiányzó árnál a mostani)", () => {
    const g = res.groups[0].items[0];
    assert.equal(g.qty, 3); assert.equal(g.cost, 1 * 30 + 2 * 40); assert.equal(g.estimated, false);
  });
  it("üzemidő → kWh a névleges teljesítményből, becsültként; éjfél utáni első óra a nullázott érték", () => {
    const k = res.groups[0].items[1];
    assert.equal(k.qty, 1); assert.equal(k.estimated, true); assert.equal(k.cost, 0.5 * 30 + 0.5 * 40);
  });
  it("gáz: üzemidő × óránkénti fogyasztás (m³)", () => assert.equal(res.groups[1].items[0].qty, 2));
  it("csak üzemidő: nincs ár, nem számít a költségbe", () => { assert.equal(res.groups[2].items[0].qty, 0.25); assert.equal(res.groups[2].total, 0); });
  it("alapdíj: a számlázási időszak napi része × a napok (ma egészként)", () => assert.equal(res.groups[0].fee, 10));
  it("oszlopok: az órák költsége a saját oszlopában", () => {
    assert.equal(res.groups[0].bucketCost[0], 30 + 15); assert.equal(res.groups[0].bucketCost[1], 80 + 20); assert.equal(res.groups[0].bucketCost[5], 0);
  });
  it("végösszeg: költség + alapdíj", () => assert.equal(Math.round(res.total), Math.round(res.groups[0].total + res.groups[1].total)));
  it("statIds: minden azonosító egyszer", () => assert.deepEqual(E.statIds(groups).sort(), ["sensor.ar", "sensor.e", "sensor.fa", "sensor.run"]));
});

describe("formázás", () => {
  it("forint, mennyiség, üzemidő", () => {
    assert.equal(E.fmtFt(12345.6), "12 346 Ft");
    assert.equal(E.fmtQty(0.354, "kWh"), "0,35 kWh");
    assert.equal(E.fmtQty(123.4, "kWh"), "123 kWh");
    assert.equal(E.fmtHours(1.5), "1 ó 30 p");
    assert.equal(E.fmtHours(0.25), "15 perc");
    assert.equal(E.fmtHours(1.999), "2 ó"); assert.equal(E.fmtHours(2762.1), "2 762 ó");
  });
});

it("Budapesti óraátállításkor minden valós óra egyszer szerepel",()=>{
 const old=process.env.TZ;
 try{
  process.env.TZ="Europe/Budapest";
  for(const [m,d,n] of [[3,29,23],[6,1,24],[10,25,25]]){
   const r=E.periodRange("day",0,at(2026,m,d,12));
   assert.equal(r.buckets.length,n);
   assert.equal(new Set(r.buckets.map(b=>b.label)).size,n);
   const rows=Array.from({length:n},(_,i)=>({start:r.start+i*H,change:1}));
   const g=E.computeEnergy([{price:"p",items:[{energy:"e"}]}],{e:E.indexRows(rows)},r,r.end,()=>1,()=>({})).groups[0];
   assert.equal(g.qty,n);assert.equal(g.bucketQty.reduce((a,b)=>a+b),n);
  }
 }finally{if(old==null)delete process.env.TZ;else process.env.TZ=old}
});
