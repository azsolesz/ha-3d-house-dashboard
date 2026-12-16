// Karakterizációs teszt: common/data.js tiszta exportjai (dátum-kulcsok, naplóidőszakok, kameranevek, TV-alkalmazások, robotporszívó-geometria).
// Időzóna: Europe/Budapest (environment.mjs állítja). Az órát mindig kifejezetten adjuk meg (now paraméter).
import "./environment.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load, hass } from "./environment.mjs";

const D = await load("common/data.js");
const morning = new Date("2026-11-29T10:30:00+01:00"); // vasárnap délelőtt
const evening = new Date("2026-11-29T21:30:00+01:00"); // 20 óra után
const iso = (sec) => new Date(sec * 1000).toISOString();
const approx = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

describe("escapeHtml", () => {
  it("a 5 veszélyes karaktert cseréli", () => assert.equal(D.escapeHtml(`<a href="x" b='y'>&</a>`), "&lt;a href=&quot;x&quot; b=&#39;y&#39;&gt;&amp;&lt;/a&gt;"));
  it("null / undefined üres szöveg, a 0 és a szám megmarad", () => {
    assert.equal(D.escapeHtml(null), ""); assert.equal(D.escapeHtml(undefined), "");
    assert.equal(D.escapeHtml(0), "0"); assert.equal(D.escapeHtml(12), "12");
  });
});

describe("ymd / ymdDate / nightEnd", () => {
  it("ymd kétjegyű hónap és nap", () => { assert.equal(D.ymd(morning), "2026-11-29"); assert.equal(D.ymd(new Date(2026, 0, 5)), "2026-01-05"); });
  it("ymdDate: helyi éjfél, napeltolással (hónap- és évhatár)", () => {
    assert.equal(D.ymdDate("2026-11-29").getHours(), 0);
    assert.equal(D.ymd(D.ymdDate("2026-12-31", 1)), "2027-01-01");
    assert.equal(D.ymd(D.ymdDate("2026-03-01", -1)), "2026-02-28");
  });
  it("nightEnd: 20 óráig az aznapi, utána a holnapi reggel", () => {
    assert.equal(D.nightEnd(new Date(2026, 10, 29, 19, 59)), "2026-11-29");
    assert.equal(D.nightEnd(evening), "2026-11-30");
    assert.equal(D.nightEnd(new Date(2026, 11, 31, 20, 0)), "2027-01-01");
  });
});

describe("logKey / logRange / logShift", () => {
  it("logKey: a mai nap és a mostani éjszaka rövid kulcsot kap", () => {
    assert.equal(D.logKey("n:2026-11-29", morning), "night"); assert.equal(D.logKey("n:2026-11-30", evening), "night");
    assert.equal(D.logKey("d:2026-11-29", morning), "today"); assert.equal(D.logKey("d:2026-11-28", morning), "d:2026-11-28");
    assert.equal(D.logKey("24", morning), "24");
  });
  it("logRange: night / today / óraszám", () => {
    assert.deepEqual(D.logRange("night", morning).map(iso), ["2026-11-28T19:00:00.000Z", "2026-11-29T06:00:00.000Z"]);
    assert.deepEqual(D.logRange("today", morning).map(iso), ["2026-11-28T23:00:00.000Z", "2026-11-29T09:30:00.000Z"]); // a vége a mostani pillanat
    assert.deepEqual(D.logRange("12", morning), [morning / 1000 - 12 * 3600, morning / 1000]);
    assert.deepEqual(D.logRange("168", morning), [morning / 1000 - 168 * 3600, morning / 1000]); // a kulcs szövegként jön (a gombok data-* mezőjéből)
  });
  it("logRange: óraátállítás napján a nap 25 / 23 órás (2026-10-25 és 2026-03-29)", () => {
    const k = new Date("2026-12-01T00:00:00+01:00");
    const duration = (rangeKey) => { const [a, b] = D.logRange(rangeKey, k); return b - a; };
    assert.equal(duration("d:2026-10-25"), 25 * 3600);
    assert.equal(duration("d:2026-03-29"), 23 * 3600);
    assert.equal(duration("d:2026-11-10"), 24 * 3600);
  });
  it("logRange: az óraátállítás körüli éjszakák (20:00 – 07:00 helyi idő)", () => {
    const k = new Date("2026-12-01T00:00:00+01:00");
    assert.deepEqual(D.logRange("n:2026-10-26", k).map(iso), ["2026-10-25T19:00:00.000Z", "2026-10-26T06:00:00.000Z"]);
    assert.deepEqual(D.logRange("n:2026-03-30", k).map(iso), ["2026-03-29T18:00:00.000Z", "2026-03-30T05:00:00.000Z"]);
  });
  it("logShift: lapozás, a jövőbe és az órás időszakoknál null", () => {
    assert.equal(D.logShift("today", -1, morning), "d:2026-11-28"); assert.equal(D.logShift("today", 1, morning), null);
    assert.equal(D.logShift("night", -1, morning), "n:2026-11-28"); assert.equal(D.logShift("night", 1, evening), null);
    assert.equal(D.logShift("12", -1, morning), null);
    assert.equal(D.logShift("d:2026-11-28", 1, morning), "today");
  });
  it("logDay / logName", () => {
    assert.equal(D.logDay("2026-11-29", morning), "Ma"); assert.equal(D.logDay("2026-11-28", morning), "Tegnap");
    assert.equal(D.logDay("2026-11-20", morning), "nov. 20., péntek");
    // az óraátállítás napja körül is jó nap-különbséget ad
    assert.equal(D.logDay("2026-10-25", new Date("2026-10-26T00:30:00+01:00")), "Tegnap");
    // a logName a valódi mai naphoz mér; a „tegnap” a futás napjából (eddig fix 11-28: csak
    // 11-29-én ment át)
    assert.equal(D.logName("night"), "Éjjel");
    { const y = new Date(); y.setDate(y.getDate() - 1); const k = `d:${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`; assert.equal(D.logName(k), "Tegnap"); }
    assert.equal(D.logName("n:2026-11-29"), "nov. 28.–29. éjjel");
    assert.equal(D.logName("12"), "12 óra"); assert.equal(D.logName("48"), "2 nap"); assert.equal(D.logName("168"), "7 nap");
  });
});

describe("hhmm / mmdd", () => {
  it("helyi idő szerint, 2 számjeggyel", () => {
    const t = Date.parse("2026-11-29T10:30:00+01:00") / 1000;
    assert.equal(D.hhmm(t), "10:30"); assert.equal(D.mmdd(t), "11. 29.");
    assert.equal(D.mmdd(0), "01. 01.");
  });
  it("óraátállítás: az őszi visszaállításnál két különböző UTC-időpont ugyanazt a szöveget adja", () => {
    assert.equal(D.hhmm(Date.parse("2026-10-25T00:30:00Z") / 1000), "02:30"); // még nyári idő
    assert.equal(D.hhmm(Date.parse("2026-10-25T01:30:00Z") / 1000), "02:30"); // már téli idő
  });
  it("tavaszi előreállítás: 02:xx helyi idő nem létezik", () => {
    assert.equal(D.hhmm(Date.parse("2026-03-29T00:59:00Z") / 1000), "01:59");
    assert.equal(D.hhmm(Date.parse("2026-03-29T01:30:00Z") / 1000), "03:30");
  });
});

describe("kamerák / napló", () => {
  it("camDisplayName: a lencse-végződés és a (Frigate) levágása", () => {
    const h = hass({
      "camera.a": { state: "x", attributes: { friendly_name: "Első kamera Gördülékeny lencse 0" } },
      "camera.b": { state: "x", attributes: { friendly_name: "Hátsó (Frigate)" } },
      "camera.c": { state: "x", attributes: { friendly_name: "Udvar tiszta lencse 1" } },
    });
    assert.equal(D.camDisplayName(h, "camera.a"), "Első kamera");
    assert.equal(D.camDisplayName(h, "camera.b"), "Hátsó");
    assert.equal(D.camDisplayName(h, "camera.c"), "Udvar"); // kis- és nagybetűre érzéketlen
  });
  it("camDisplayName: beégetett név, ismeretlen entitás, hiányzó hass", () => {
    assert.equal(D.camDisplayName(undefined, "camera.camera_tablet"), "Nappali tablet");
    assert.equal(D.camDisplayName(hass({}), "camera.zzz"), "camera.zzz");
    assert.equal(D.SLEEP_NAME, undefined); // az „alszik” chip neve a dashboard beállításából jön (a csomag nyilvános, név nem kerülhet bele)
  });
  it("logLabel / logPlaces / logStreet", () => {
    assert.deepEqual(D.logLabel("car"), ["Autó", "mdi:car", "126,196,230"]);
    assert.deepEqual(D.logLabel("<b>"), ["&lt;b&gt;", "mdi:motion-sensor", "170,180,200"]);
    assert.deepEqual(D.logPlaces({ zones: ["kapu_elott", "x&y"] }), ["Kapu előtt", "x&amp;y"]);
    assert.deepEqual(D.logPlaces({ label: "csengetes", camera: "cam_3" }), ["Kapu előtt"]);
    assert.deepEqual(D.logPlaces({}), ["Utca"]);
    assert.equal(D.logStreet({ zones: ["elso_utca"] }), true); assert.equal(D.logStreet({ zones: [] }), true);
    assert.equal(D.logStreet({ label: "riasztas" }), false); assert.equal(D.logStreet({ zones: ["kapu_elott"] }), false);
  });
  it("hangok: magyar név, a hely a kamerából, nem utca", () => {
    assert.equal(D.logLabel("bark")[0], "Ugatás"); assert.equal(D.logLabel("smoke_detector")[0], "Füstjelző");
    assert.deepEqual(D.logPlaces({ label: "bark", camera: "cam_2", zones: [] }), ["Hátsó kert"]);
    assert.equal(D.logStreet({ label: "shatter", zones: [] }), false);
  });
  it("plateText: olvasható rendszám, a többi üres", () => {
    for (const [a, b] of [["ABC123", "ABC-123"], ["abc-123", "ABC-123"], ["ABC·123", "ABC-123"], ["AABB011", "AABB-011"], ["aabb-011", "AABB-011"], ["AA BB 011", "AABB-011"], ["W12345X", "W12345X"], ["M-AB 1234", "M-AB1234"], ["MÜ AB 123", "MÜAB123"]]) assert.equal(D.plateText(a), b);
    for (const a of ["None", "Unknown", "unavailable", null, undefined, "", "FELIRAT", "AB1", "NAGYON HOSSZU 12-34", "<b>12"]) assert.equal(D.plateText(a), "");
  });
  it("saját autó és rendszám a naplóban", () => {
    const own = { label: "car", sub_label: "Saját autó", plate: "ABC123" }, other = { label: "car", sub_label: null, plate: "AABB011" };
    assert.equal(D.logKind(own), "own_car"); assert.equal(D.logKind(other), "car"); assert.equal(D.logKind({ label: "person" }), "person");
    assert.equal(D.logCarInfo([own]), ""); assert.equal(D.logCarInfo([other, other, { label: "car" }]), "AABB-011");
    assert.equal(D.logCarInfo([{ label: "car", sub_label: "<b>" }]), "&lt;b&gt;");
    const g = D.logGroups([{ id: 1, ...own, start_time: 0, end_time: 10 }, { id: 2, ...other, start_time: 2, end_time: 9 }]);
    assert.deepEqual(g.map((x) => x.label), ["own_car", "car"]); // a saját autó nem olvad össze az átfedő idegennel
  });
  it("camSees / seesText: rendszám, megállt autó, veszélyt jelző hang", () => {
    const T = "2026-11-30T05:00:00+00:00", at = (s) => new Date(Date.parse(T) + s * 1000).toISOString();
    const a = { sensors: ["p"], cars: ["c"], waiting: ["w"], plate: "pl", alarms: { smoke_detector: "s", shatter: "g" } };
    const h = (o) => ({ states: Object.fromEntries(Object.entries(o).map(([k, [state, last_changed]]) => [k, { state, last_changed: last_changed || T }])) });
    const txt = (o, x = a) => D.seesText(D.camSees(h(o), x));
    assert.equal(txt({ c: ["on"] }), "Autó");
    assert.equal(txt({ c: ["on"], pl: ["None"] }), "Autó"); assert.equal(txt({ c: ["on"], pl: ["Unknown"] }), "Autó");
    assert.equal(txt({ c: ["on"], pl: ["ABC123", at(10)] }), "Autó – ABC-123");
    assert.equal(txt({ c: ["on"], pl: ["ABC123", at(-40)] }), "Autó"); // az előző autóé
    assert.equal(txt({ c: ["on"], pl: ["Saját Autó", at(3)] }), "Saját autó"); // a HA érzékelője nagy kezdőbetűkkel adja
    assert.equal(txt({ c: ["off"], pl: ["ABC123", at(3)] }), ""); // autó nélkül a rendszám nem látszik
    assert.equal(txt({ w: ["on"] }), "Autó áll a kapu előtt");
    assert.equal(txt({ c: ["on"], w: ["on"], pl: ["AABB011", at(-12)] }), "Autó áll a kapu előtt – AABB-011");
    assert.equal(txt({ p: ["on"], c: ["on"] }), "Személy · autó");
    assert.equal(txt({ p: ["on"], s: ["on"] }), "Füstjelző szól · személy");
    assert.equal(txt({ g: ["on"] }), "Üvegtörés hangja");
    assert.equal(txt({ c: ["on"] }, { cars: ["c"] }), "Autó"); // rendszám, hang nélküli beállítás
    assert.deepEqual(D.camSees(h({}), undefined).alarms, []);
  });
  it("logGroups: az átfedő, azonos fajtájú események egy sor", () => {
    const g = D.logGroups([
      { id: 1, label: "person", start_time: 0, end_time: 10 }, { id: 2, label: "person", start_time: 12, end_time: 30 },
      { id: 3, label: "person", start_time: 50, end_time: 51 }, { id: 4, label: "car", start_time: 5, end_time: null },
    ]);
    assert.deepEqual(g.map((x) => x.ids), [[1, 2], [3], [4]]);
    assert.deepEqual(g.map((x) => x.end), [30, 51, Infinity]); // a nyitott (end_time = null) esemény vége végtelen
    assert.deepEqual(g.map((x) => x.rep.id), [2, 3, 4]); // egyetlen eseménynél önmaga
  });
});

describe("TV-alkalmazás", () => {
  it("pontos azonosító, névrészlet alapján, ismeretlen (a név az utolsó szakaszból)", () => {
    assert.deepEqual(D.tvApp("com.netflix.ninja"), { n: "Netflix", l: "netflix", c: "229,9,20" });
    assert.equal(D.tvApp("com.netflix.mediaclient").n, "Netflix");
    assert.equal(D.tvApp("org.youtube.foo").n, "YouTube");
    assert.equal(D.tvApp("com.skyshowtime.x.androidtv").n, "SkyShowtime");
    assert.deepEqual(D.tvApp("com.foo.bar.baz"), { n: "Baz", i: "mdi:television-play", c: "170,180,200" });
  });
  it("üres azonosító: null", () => { assert.equal(D.tvApp(null), null); assert.equal(D.tvApp(""), null); });
});

describe("robotporszívó-geometria", () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  it("inPoly", () => { assert.equal(D.inPoly([5, 5], square), true); assert.equal(D.inPoly([15, 5], square), false); });
  it("applyHomography: egységmátrix és skálázás", () => {
    assert.deepEqual(D.applyHomography([[1, 0, 0], [0, 1, 0], [0, 0, 1]], 3, 4), [3, 4]);
    assert.deepEqual(D.applyHomography([[2, 0, 0], [0, 2, 0], [0, 0, 2]], 3, 4), [3, 4]);
  });
  it("vacHomography + applyHomography: a robot-origó képpontja", () => {
    const [x, y] = D.applyHomography(D.vacHomography(0.5), 24000, 22000);
    approx(x, -2919.43968343724); approx(y, -3511.0199283744764);
  });
  it("vacRoom: a szoba közepe a szoba; messze (> 60 cm) null", () => {
    const kidsRoom = D.VAC_ROOMS.find((r) => r.n === "Gyerekszoba");
    const c = [(29630 + 26464 + 26315 + 29481) / 4, (31507 + 31414 + 36512 + 36604) / 4];
    assert.equal(D.vacRoom(c).n, "Gyerekszoba"); assert.equal(D.vacRoom(c), kidsRoom);
    assert.equal(D.vacRoom([1e7, 1e7]), null);
  });
  it("vacCal: affin illesztés 3 pontból; elfajult esetben null", () => {
    const cp = [{ map: { x: 0, y: 0 }, vacuum: { x: 10, y: 20 } }, { map: { x: 1, y: 0 }, vacuum: { x: 12, y: 20 } }, { map: { x: 0, y: 1 }, vacuum: { x: 10, y: 23 } }];
    assert.deepEqual(D.vacCal(cp), [[2, 0, 10], [0, 3, 20]]);
    assert.equal(D.vacCal([]), null);
    assert.equal(D.vacCal([{ map: { x: 0, y: 0 }, vacuum: { x: 1, y: 1 } }, { map: { x: 1, y: 1 }, vacuum: { x: 1, y: 1 } }, { map: { x: 2, y: 2 }, vacuum: { x: 1, y: 1 } }]), null);
  });
  it("quadMatrix3d: egységnégyszög = egységmátrix; általános négyszög", () => {
    assert.equal(D.quadMatrix3d(100, 50, [[0, 0], [100, 0], [100, 50], [0, 50]]), "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)");
    assert.equal(D.quadMatrix3d(100, 50, [[10, 5], [90, 0], [100, 60], [0, 50]]), "matrix3d(0.60169492,-0.05,0,-0.00220339,-0.2,0.7220339,0,-0.00355932,0,0,1,0,10,5,0,1)");
  });
});

describe("névnap", async () => {
  const N = await load("common/name-days.js");
  it("sima nap, és a szökőév február 24–29-e (a szökőnapnak nincs neve, utána egy nappal később)", () => {
    assert.equal(N.nameDayOf(new Date(2026, 11, 15)), "Valér");
    assert.equal(N.nameDayOf(new Date(2026, 1, 24)), "Mátyás");
    assert.equal(N.nameDayOf(new Date(2028, 1, 24)), "");
    assert.equal(N.nameDayOf(new Date(2028, 1, 25)), "Mátyás");
    assert.equal(N.nameDayOf(new Date(2028, 1, 29)), "Elemér");
  });
});
