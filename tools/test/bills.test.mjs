// Egységteszt: common/domain/bills.js. Kitalált adatokkal.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const B = await load("common/domain/bills.js");
const now = new Date(2026, 11, 8, 18, 30).getTime(); // 2026. dec. 8. 18:30
const NB = "\u202f"; // keskeny, nem törő szóköz (mint a közös formázóban)
const st = (state, attributes = {}) => ({ state: String(state), attributes });

describe("chip: az érzékelőből", () => {
  it("nincs befizetendő: nincs chip", () => {
    assert.equal(B.dueSummary(st(0), now), null);
    assert.equal(B.dueSummary(st("unavailable"), now), null);
    assert.equal(B.dueSummary(undefined, now), null);
  });
  it("ráér: halk chip a határidővel", () => {
    const s = B.dueSummary(st(23456, { lejart_db: 0, lejart: 0, kovetkezo_hatarido: "2026-12-22" }), now);
    assert.equal(s.level, "due"); assert.equal(s.days, 14);
    assert.deepEqual(B.chipText(s, now), ["Számla · dec. 22.", `23${NB}456${NB}Ft`]);
  });
  it("3 napon belül: sürget (holnap, ma)", () => {
    const s = B.dueSummary(st(11112, { lejart_db: 0, kovetkezo_hatarido: "2026-12-09" }), now);
    assert.equal(s.level, "soon"); assert.equal(B.chipText(s, now)[0], "Számla · holnap");
    assert.equal(B.chipText(B.dueSummary(st(5, { kovetkezo_hatarido: "2026-12-08" }), now), now)[0], "Számla · ma");
    assert.equal(B.dueSummary(st(5, { kovetkezo_hatarido: "2026-12-11" }), now).level, "soon");
    assert.equal(B.dueSummary(st(5, { kovetkezo_hatarido: "2026-12-12" }), now).level, "due");
  });
  it("lejárt: a lejárt összeg, akkor is, ha van még nyitott", () => {
    const s = B.dueSummary(st(34567, { lejart_db: 1, lejart: 11111, kovetkezo_hatarido: "2026-12-22" }), now);
    assert.equal(s.level, "overdue"); assert.deepEqual(B.chipText(s, now), ["Lejárt számla", `11${NB}111${NB}Ft`]);
  });
});

describe("határidő szövege", () => {
  it("ma / holnap / dátum / lejárt", () => {
    assert.equal(B.deadlineText("2026-12-08", now), "ma");
    assert.equal(B.deadlineText("2026-12-09", now), "holnap");
    assert.equal(B.deadlineText("2027-01-05", now), "jan. 5.");
    assert.equal(B.deadlineText("2026-12-07", now), "lejárt tegnap");
    assert.equal(B.deadlineText("2026-12-05", now), "lejárt 3 napja");
  });
});

// kitalált Rezsikövető-válasz: egy közös villanyszámla három fiókon, egy gázszámla, egy fizetett, egy stornó, egy régi
const fiz = (osszeg, hatarido, x = {}) => ({ fizetve: false, nincs_fizetendo: false, osszeg, hatarido, lejart: false, utemezett: null, sztornozva: false, ...x });
const DATA = { haztartasok: [{ entry_id: "E1", fiokok: [
  { sid: "a", nev: "Villany", kozmu: "villany", dijszabas: "villany/a1", esedekes: { kovetkezo_datum: "2027-01-23" }, szamlak: [
    { sorszam: "900000000001", kelte: "2026-11-23", tipus: "resz", osszeg: "20000", fizetes: fiz(20000, "2026-12-07", { fizetve: true }) },
    { sorszam: "900000000002", kelte: "2026-12-05", tipus: "resz", osszeg: "20500", fizetes: fiz(20500, "2026-12-20") }] },
  { sid: "h", nev: "Klíma áram", kozmu: "villany", dijszabas: "villany/h", esedekes: { kovetkezo_datum: "2027-01-23" }, szamlak: [
    { sorszam: "900000000002", kelte: "2026-12-05", tipus: "resz", osszeg: "4000", fizetes: fiz(4000, "2026-12-20") }] },
  { sid: "b", nev: "Bojler áram", kozmu: "villany", dijszabas: "villany/b", esedekes: { kovetkezo_datum: "2027-01-23" }, szamlak: [
    { sorszam: "900000000002", kelte: "2026-12-05", tipus: "resz", osszeg: "300", fizetes: fiz(300, "2026-12-20") }] },
  { sid: "g", nev: "Gáz", kozmu: "gaz", esedekes: { kovetkezo_datum: "2026-12-30" }, szamlak: [
    { sorszam: "800000000001", kelte: "2026-08-01", tipus: "resz", osszeg: "9000", fizetes: fiz(9000, "2026-08-20", { lejart: true }) }, // 90 napnál régebbi: nem jelezzük
    { sorszam: "800000000002", kelte: "2026-11-20", tipus: "resz", osszeg: "11000", fizetes: fiz(11000, "2026-12-05", { lejart: true }) },
    { sorszam: "800000000003", kelte: "2026-11-25", tipus: "storno", osszeg: "-11000", fizetes: fiz(-11000, "2026-12-10") },
    { sorszam: "800000000004", kelte: "2026-11-21", tipus: "resz", osszeg: "5000", fizetes: fiz(5000, "2026-12-06", { sztornozva: true }) }] },
] }] };

describe("ablak: nyitott számlák", () => {
  const list = B.openBills(DATA, now);
  it("csak a nyitottak, határidő szerint", () => {
    assert.deepEqual(list.map((x) => x.sorszam), ["800000000002", "900000000002"]);
  });
  it("a közös MVM-számla egy tétel, a részek összege", () => {
    const v = list[1];
    assert.equal(v.title, "Villanyszámla"); assert.equal(v.amount, 24800); assert.equal(v.parts.length, 3);
    assert.deepEqual(v.parts.map((p) => p.sid), ["a", "h", "b"]); assert.equal(v.entryId, "E1"); assert.equal(v.overdue, false);
  });
  it("a részek tarifája, a tarifa sorrendjében (általános, H, éjszakai)", () => {
    const d = structuredClone(DATA); d.haztartasok[0].fiokok.reverse(); // a fiókok sorrendje nem számít
    assert.deepEqual(B.openBills(d, now).find((x) => x.utility === "villany").parts.map((p) => [p.tariff, p.amount]),
      [["Általános áram", 20500], ["H tarifa", 4000], ["Éjszakai áram", 300]]);
    assert.equal(list[0].parts[0].tariff, null); // gáz: nincs tarifanév
  });
  it("a lejárt gázszámla", () => {
    assert.equal(list[0].title, "Gázszámla"); assert.equal(list[0].overdue, true); assert.equal(list[0].amount, 11000);
  });
  it("állandó átutalásnál az átutalás napja a határidő, ha későbbi", () => {
    const d = { haztartasok: [{ entry_id: "E", fiokok: [{ sid: "x", nev: "Víz", kozmu: "viz", szamlak: [
      { sorszam: "1", kelte: "2026-12-01", tipus: "resz", fizetes: fiz(3000, "2026-12-10", { utemezett: "2026-12-15" }) }] }] }] };
    assert.equal(B.openBills(d, now)[0].hatarido, "2026-12-15");
  });
  it("üres / hibás válasz", () => {
    assert.deepEqual(B.openBills(null, now), []); assert.deepEqual(B.openBills({}, now), []);
  });
});

describe("ablak: következő várható számla", () => {
  it("szolgáltatásonként, a legutóbbi számla összegével", () => {
    const n = B.nextBills(DATA);
    assert.deepEqual(n.map((x) => [x.title, x.date, x.amount]), [["Gázszámla", "2026-12-30", 11000], ["Villanyszámla", "2027-01-23", 24800]]);
  });
  it("kerekítés", () => { assert.equal(B.roughFt(23456), `23${NB}500${NB}Ft`); assert.equal(B.roughFt(286), `286${NB}Ft`); });
});
