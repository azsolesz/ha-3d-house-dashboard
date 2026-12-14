// Egységteszt: common/domain/day-log.js. Kitalált előzménnyel.
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "./environment.mjs";

const L = await load("common/domain/day-log.js"), M = await load("common/domain/day-summary.js"), { E } = await load("common/model/entities.js");
const T0 = new Date(2026, 11, 14).getTime() / 1000, t = (h, m = 0, s = 0) => T0 + h * 3600 + m * 60 + s;
const rows = (...x) => x.map(([s, lu]) => ({ s, lu }));
const brief = (h) => L.dayLog(h).map((x) => [x.title, x.text]);

describe("állapotváltások", () => {
  it("a nap eleji állapot nem esemény, az újraindítás sem", () => {
    assert.deepEqual(L.changesOf(rows(["off", t(0)], ["unavailable", t(14)], ["unknown", t(14, 1)], ["off", t(14, 2)])), []);
    assert.deepEqual(L.changesOf(undefined), []);
    assert.deepEqual(L.changesOf(rows(["unavailable", t(0)], ["on", t(1)])), []); // nem tudjuk, mi volt előtte
  });
  it("az utolsó változás ideje az lc, ha van", () => assert.equal(L.changesOf([{ s: "off", lu: 1 }, { s: "on", lu: 9, lc: 5 }])[0].at, 5));
});

describe("a nap sorai", () => {
  it("kapu: egy nyitás–zárás egy sor, a megállás sem bontja", () => {
    assert.deepEqual(brief({ [E.gateState]: rows(["Zárva", t(0)], ["Nyílik", t(9)], ["Megállt (nyitás közben)", t(9, 0, 8)], ["Záródik", t(9, 2)], ["Zárva", t(9, 3)], ["Nyílik", t(10)], ["Nyitva", t(10, 1)]) }),
      [["Kinyílt a kapu", "még nyitva"], ["Kinyílt a kapu", "zárva 09:03"]]);
  });
  it("éjfélkor nyitva álló kapu zárása nem külön sor", () => assert.deepEqual(brief({ [E.gateState]: rows(["Nyitva", t(0)], ["Zárva", t(0, 5)]) }), []));
  it("riasztó: élesítés, kikapcsolás; a megszakított élesítés nem esemény", () => {
    assert.deepEqual(brief({ [E.alarm]: rows(["armed_night", t(0)], ["disarmed", t(6)], ["arming", t(8)], ["disarmed", t(8, 0, 20)], ["arming", t(21)], ["armed_night", t(21, 1)]) }),
      [["Riasztó élesítve", "éjszakai mód"], ["Riasztó kikapcsolva", ""]]);
  });
  it("mosás: a vége számít, a hosszával; az éjszakáról átnyúlónál nincs hossz", () => {
    assert.deepEqual(brief({ [E.washerRunning]: rows(["on", t(0)], ["off", t(1)], ["on", t(8)], ["off", t(9, 35)]) }), [["Kész a mosás", "1 óra 35 perc"], ["Kész a mosás", ""]]);
  });
  it("személy: a 10 percen belüli észlelések egy sorban", () => {
    const h = { [E.personBackGarden]: rows(["off", t(0)], ["on", t(13)], ["off", t(13, 1)], ["on", t(13, 8)], ["off", t(13, 9)], ["on", t(15)], ["off", t(15, 0, 20)], ["on", t(17)]) };
    assert.deepEqual(brief(h).map((x) => x[1]), ["most is", "", "13:09-ig"]); assert.equal(L.dayLog(h)[0].camera, "cam_2");
  });
  it("a legfrissebb elöl, a források összefésülve", () => {
    assert.deepEqual(brief({ [E.doorbellRing]: rows(["off", t(0)], ["on", t(12)], ["off", t(12, 0, 5)]), [E.heatingFault]: rows(["off", t(0)], ["on", t(11)], ["off", t(11, 20)]), [E.waterLeak]: rows(["off", t(0)], ["on", t(13)]) }),
      [["Vízszivárgás", "még tart"], ["Csengettek", ""], ["Fűtéshiba", "20 perc után rendben"]]);
  });
  it("üres válasz", () => { assert.deepEqual(L.dayLog({}), []); assert.deepEqual(L.dayLog(null), []); });
});

const OPT = { sleep: { entity: "binary_sensor.baba", name: "Bence" }, people: [{ entity: "person.a", name: "Ádám" }, { entity: "person.b", name: "Éva" }] };
const full = (h, end = t(24)) => L.dayLog(h, OPT, T0, end).map((x) => [x.title, x.text]), sum = (h, end = t(24)) => M.daySummary(h, OPT, T0, end).map((x) => [x.title, x.value, x.sub]);

describe("szakaszok", () => {
  const on = (s) => s === "on";
  it("a napra vágva, a most is tartó a végéig", () => assert.deepEqual(L.spansOf(rows(["on", t(-2)], ["off", t(1)], ["on", t(23)]), on, T0, t(24)), [{ from: T0, to: t(1) }, { from: t(23), to: t(24) }]));
  it("a rövid kiesés nem szakít, a hosszú alatt nem számol", () => {
    assert.equal(L.sumOf(L.spansOf(rows(["on", t(1)], ["unavailable", t(2)], ["on", t(2, 5)], ["off", t(3)]), on, T0, t(24))), 2 * 3600);
    assert.equal(L.sumOf(L.spansOf(rows(["on", t(1)], ["unavailable", t(2)], ["on", t(4)], ["off", t(5)]), on, T0, t(24))), 2 * 3600);
    assert.equal(L.sumOf(L.spansOf(rows(["on", t(1)], ["unavailable", t(2)]), on, T0, t(24))), 3600);
  });
});

describe("porszívó, tűz, alvás, jelenlét a naplóban", () => {
  it("porszívó: a rövid megállás nem új út, a terület az út végi érték", () => {
    const h = { [E.vacuum]: rows(["docked", t(0)], ["cleaning", t(8, 36)], ["paused", t(9)], ["cleaning", t(9, 3)], ["returning", t(9, 37)]), [E.vacuumCleanArea]: rows(["4.6", t(0)], ["0.0", t(8, 37)], ["63.1", t(9, 36)]) };
    assert.deepEqual(full(h), [["Kész a porszívózás", "1 óra 1 perc · 63 m²"]]); assert.deepEqual(sum(h), [["Porszívó", "1 óra 1 perc", "63 m²"]]);
    assert.deepEqual(full(h, t(9, 10)), []); // még megy: nincs „kész” sor
  });
  it("fa-fűtés: begyújtás, leégés", () => {
    const h = { [E.heatingMixedActive]: rows(["off", t(0)], ["on", t(8)], ["off", t(18)]) };
    assert.deepEqual(full(h), [["Leégett a tűz", "10 óra után"], ["Begyújtva", ""]]); assert.deepEqual(sum(h), [["Fa-fűtés", "10 óra", "08:00–18:00"]]);
  });
  it("alvás: az éjszakáról átnyúló elalvás nem mai sor, a rövid ébredés nem bontja", () => {
    const h = { [OPT.sleep.entity]: rows(["on", t(0)], ["off", t(7)], ["on", t(13)], ["off", t(13, 30)], ["on", t(13, 35)], ["off", t(14)]) };
    assert.deepEqual(full(h), [["Bence felébredt", "1 óra alvás"], ["Bence elaludt", ""], ["Bence felébredt", ""]]);
    assert.deepEqual(sum(h), [["Bence alvása", "8 óra", "00:00–07:00, 13:00–14:00"]]); assert.deepEqual(sum(h, t(13, 20)), [["Bence alvása", "7 óra 20 perc", "00:00–07:00, 13:00 óta"]]);
    assert.deepEqual(sum({ [OPT.sleep.entity]: rows(["off", t(0)], ["on", t(20)]) }), [["Bence alvása", "4 óra", "20:00–24:00"]]);
  });
  it("jelenlét: zónaváltás nem esemény, akik együtt mennek, egy sorban", () => {
    const h = { "person.a": rows(["home", t(0)], ["not_home", t(11, 27)], ["Bolt", t(11, 40)], ["not_home", t(12)], ["home", t(12, 41)], ["not_home", t(15)], ["home", t(15, 1)]), "person.b": rows(["home", t(0)], ["not_home", t(11, 28)], ["home", t(12, 40)], ["not_home", t(17)]) };
    assert.deepEqual(full(h), [["Éva elment", ""], ["Éva és Ádám hazaértek", "1 óra 12 perc után"], ["Ádám és Éva elmentek", ""]]);
  });
  it("beállítás nélkül nincs alvás és jelenlét", () => assert.deepEqual(L.dayLog({ "person.a": rows(["home", t(0)], ["not_home", t(9)]) }, {}, T0, t(24)), []));
});

describe("a nap összesítője", () => {
  it("tévé alkalmazásonként, csak a bekapcsolt idő", () => {
    const h = { [E.tvLivingOn]: rows(["off", t(0)], ["on", t(18)], ["off", t(21)]), [E.tvLivingApp]: rows(["Netflix", t(0)], ["com.valami.app", t(19, 45)], ["Prime Video", t(20)], ["ismeretlen", t(21)]) };
    assert.deepEqual(sum(h), [["Nappali tévé", "3 óra", "Netflix 1 óra 45 perc · Prime Video 1 óra · egyéb 15 perc"]]);
  });
  it("klíma, kapu, csengetés, mosás; ami nem volt, annak nincs sora", () => {
    const h = { [E.acGree]: rows(["off", t(0)], ["heat", t(6)], ["off", t(6, 23)]), [E.acUpstairs]: rows(["off", t(0)]), [E.gateState]: rows(["Nyitva", t(0)], ["Zárva", t(0, 5)], ["Nyílik", t(9)], ["Nyitva", t(9, 1)], ["Zárva", t(9, 3)]),
      [E.doorbellRing]: rows(["off", t(0)], ["on", t(12)], ["off", t(12, 1)]), [E.washerRunning]: rows(["off", t(0)], ["on", t(8)], ["off", t(9)], ["on", t(10)], ["off", t(11)]) };
    assert.deepEqual(sum(h), [["Mosás", "2 óra", "2 adag"], ["Nappali klíma", "23 perc", ""], ["Kapu", "1 nyitás", ""], ["Csengetés", "1 alkalom", ""]]);
    assert.deepEqual(M.daySummary(null, OPT, T0, t(24)), []);
  });
});

describe("a lekérés időszaka", () => {
  it("ma mostanáig, tegnap éjféltől éjfélig", () => {
    const now = new Date(2026, 11, 14, 15).getTime(), y = L.dayRange(1, now);
    assert.equal(L.dayRange(0, now).start.getTime() / 1000, T0); assert.equal(L.dayRange(0, now).end.getTime(), now);
    assert.equal(y.start.getDate(), 13); assert.equal(y.end.getTime() / 1000, T0);
  });
});
