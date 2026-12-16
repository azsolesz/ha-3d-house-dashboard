import { load } from "./environment.mjs";
import { it } from "node:test";
import assert from "node:assert/strict";
const { E } = await load("common/model/entities.js");
const { HealthFeed, healthFeed } = await load("common/health-feed.js");
const { healthReport } = await load("common/domain/health.js");
const now = Date.parse("2026-12-15T12:00Z"), hour = 3600000;
const state = (v, attributes = {}) => ({ state: String(v), attributes });
function setup(states = {}) {
  const h = { states, connection: {connected:true} }, feed = new HealthFeed();
  feed.sample(h, now);
  const group = (key, at = now) => healthReport(h, feed, at).find(g => g.key === key);
  return { h, feed, group };
}
it("A hiányos leltárból nem lesz csupa zöld állapot", () => {
  const {group} = setup();
  for (const k of ["host","camera","heat","battery","backup","night","covers","zigbee","watch"]) assert.equal(group(k).level,"missing");
});
it("A gépterhelés 90%-tól jelez, az üres és hibás érték hiány", () => {
  const {group} = setup({[E.cpuPressure]:state(90), [E.memoryUsed]:state(" "), [E.diskUsed]:state(101)});
  assert.deepEqual(group("host").rows.map(r => r.level), ["warn","missing","missing"]);
});
it("Az induló kiesés nem ismétlődés, két új kiesés fél óráig látszik", () => {
  const {h,feed,group} = setup({[E.cameraFront]:state("unavailable")});
  const sample = (v, t) => { h.states[E.cameraFront] = state(v); feed.sample(h,now+t); };
  for (const [j,v] of ["idle","unavailable","unavailable","idle"].entries()) sample(v,j);
  assert.equal(group("camera").issues,0);
  sample("unavailable",4); sample("idle",5);
  assert.equal(group("camera",now+6).issues,1);
  assert.equal(group("camera",now+hour).issues,0);
});
it("A megfigyelés kapcsolatonként közös, kapcsolatvesztéskor nincs régi eredmény", () => {
  const {h} = setup();
  const feed = healthFeed(h);
  assert.equal(feed,healthFeed({...h}));
  assert.notEqual(feed,healthFeed({...h,connection:{}}));
  feed.sample(h,now);
  feed.sample({...h,connected:false},now+1000);
  assert.deepEqual(healthReport(h,feed,now+1000),[]);
});
it("Az elemeknél 20% alatt vagy 20 százalékpontos csökkenéskor jelez, telefont kihagy", () => {
  const cell = v => state(v,{device_class:"battery"});
  const {h,feed,group} = setup({"sensor.a":cell(60),"sensor.iphone_battery":cell(2),"sensor.b":cell(20)});
  h.states["sensor.a"] = cell(40); feed.sample(h,now+10);
  assert.equal(group("battery",now+10).rows.length,2);
  assert.equal(group("battery",now+10).issues,1);
  assert.equal(group("battery",now+25*hour).issues,0);
  h.states["sensor.b"] = cell(19); feed.sample(h,now+6*60000);
  assert.equal(group("battery",now+6*60000).issues,1);
});
it("A redőny tartós mozgását jelzi, a régen zártat békén hagyja", () => {
  const {h,feed,group} = setup();
  const id = feed.index.covers[0];
  h.states[id] = {...state("closing"),last_changed:new Date(now-120000).toISOString()};
  assert.equal(group("covers").issues,0);
  assert.equal(group("covers",now+1).issues,1);
  h.states[id].state = "closed";
  assert.equal(group("covers",now+hour).issues,0);
});
it("A néma Zigbee-eszköz látszik, központi kieséskor nincs hibazápor", () => {
  const {h,feed,group} = setup({[E.zigbeeBridge]:state("on"),"sensor.x_linkquality":state(42),"sensor.x_last_seen":state(new Date(now-26*hour).toISOString())});
  h.entities = {[E.zigbeeBridge]:{device_id:"b"},...Object.fromEntries(["sensor.x_linkquality","sensor.x_last_seen"].map(entity_id=>[entity_id,{entity_id,device_id:"d"}]))};
  h.devices = {d:{id:"d",name:"Próba",via_device_id:"b"}};
  feed.sample(h,now);
  assert.match(group("zigbee").rows[0].text,/néma/);
  h.states[E.zigbeeBridge] = state("off");
  assert.equal(group("zigbee").rows.length,1);
  assert.equal(group("zigbee").level,"warn");
});
it("Éjszakai próba 26 óra után késik, a hiba szövege nem kerül a jelentésbe", () => {
  const {h,group} = setup({[E.nightlyResult]:state("rendben"),[E.nightlyTime]:state("idő",{timestamp:(now-26*hour)/1000})});
  assert.equal(group("night").level,"ok");
  assert.equal(group("night",now+1).level,"warn");
  h.states[E.nightlyResult] = state("HIBA: belső részlet");
  assert.equal(group("night").level,"crit");
  assert.doesNotMatch(JSON.stringify(group("night")),/belső/);
});
it("A szonda hibája, a leállított jelző és a régi mentés külön is látszik", () => {
  const {group} = setup({[E.heatingBoilerProbeValid]:state("off"),[E.probeWatch]:state("off"),[E.backupLast]:state(new Date(now-49*hour).toISOString())});
  assert.equal(group("heat").level,"crit");
  assert.equal(group("watch").level,"crit");
  assert.equal(group("backup").level,"warn");
});
it("A kukatörlésnél a lefutás feljegyzése számít, nem az automatizmus indulása", () => {
  const {h,group} = setup({...Object.fromEntries([E.dailyBinReset,E.nightlyWatch,E.leakWatch,E.probeWatch,E.heatingWatch]
    .map(id => [id, state("on",{last_triggered:new Date(now).toISOString()})])),
    [E.binResetLast]:state("idő",{timestamp:(now-26*hour)/1000})});
  assert.equal(group("watch").level,"ok");
  assert.match(group("watch").rows.find(r => r.id === E.dailyBinReset).text,/^Lefutott/);
  // A friss indulás (nyugtázás) nem takarja el az elmaradt napi törlést.
  assert.equal(group("watch",now+1).issues,1);
  for (const timestamp of [undefined, 0, -3600, (now+hour)/1000]) {
    h.states[E.binResetLast] = state("idő",{timestamp});
    assert.equal(group("watch").level,"missing");
  }
});
it("Az internet csempe: biztos kiesés figyelmeztet, a nem futó próba hiányzó adat", async () => {
  const { offlineNote } = await load("common/domain/internet.js");
  const level = v => setup(v === undefined ? {} : {[E.internet]:state(v)}).group("internet").rows[0];
  assert.deepEqual([level("on").level, level("off").level, level("unavailable").level, level(undefined).level], ["ok","warn","missing","missing"]);
  assert.equal(level("off").text, "Nincs kapcsolat");
  assert.equal(offlineNote({states:{[E.internet]:state("off")}}), " – nincs internet");
  assert.equal(offlineNote({states:{[E.internet]:state("unavailable")}}), "");
  assert.equal(offlineNote(undefined), "");
});
it("A kikapcsolt eszköz elérhetetlen eleme nem hiányos adat, a hibás érték igen", () => {
  const cell = v => state(v,{device_class:"battery"});
  const {group} = setup({"sensor.a":cell(80),"sensor.hangfal":cell("unavailable"),"sensor.b":cell("abc")});
  assert.deepEqual(group("battery").rows.map(r => [r.id, r.level]), [["sensor.b","missing"],["sensor.a","ok"]]);
  const {group: only} = setup({"sensor.hangfal":cell("unavailable")});
  assert.equal(only("battery").level, "missing");
});
