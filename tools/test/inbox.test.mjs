import { load, hass, SRC } from "./environment.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { it } from "node:test";
import assert from "node:assert/strict";
const { E } = await load("common/model/entities.js");
const { notificationCenter, activeNotifications } = await load("common/domain/notifications.js");
const { INBOX_SENSOR, inboxState } = await load("common/domain/inbox.js");
const { HealthFeed } = await load("common/health-feed.js");
const { healthReport } = await load("common/domain/health.js");
const now = 1797321600000;
const item = (key, extra = {}) => ({key,managed:true,token:"a".repeat(24),start:now/1000-180,rows:[["sensor.test","down"]],...extra});
const box = (items, extra = {}, history = []) => hass({[INBOX_SENSOR]:{state:"1",attributes:{version:1,items,history}},...extra});

it("Az aktív lista és a csengő azonos, a veszélyt hamis halasztás sem rejti el", () => {
  const h = box([item("host"),item("camera"),item("water",{ack:true})],{[E.waterLeak]:"on",[E.missedRings]:"1"});
  assert.deepEqual(notificationCenter(h,now).active.map(x=>x.id), ["water","camera","host","ring"]);
  assert.deepEqual(activeNotifications(h,now),notificationCenter(h,now).active);
});
it("Egy elemjelzés és egy fűtéshiba marad két forrásból is", () => {
  const h = box([item("battery"),item("heat"),item("heating")],{[E.heatingFault]:"on",[E.lowBatteries]:"2"});
  const list = activeNotifications(h,now);
  assert.deepEqual(list.map(n=>n.id),["heating","battery"]);
  assert.equal(list[0].incident.key,"heat");
  assert.equal(list[0].incident.token,"");
});
it("A félretett jelzés a lejáratkor visszajön, a nyugtázott visszaállítható", () => {
  const h = box([item("backup",{until:now/1000+3600}),item("covers",{ack:true})]);
  assert.equal(notificationCenter(h,now).later.length,2);
  assert.equal(activeNotifications(h,now).length,0);
  assert.deepEqual(activeNotifications(h,now+3600000).map(n=>n.id),["backup"]);
});
it("A hiányzó háttérfigyelő nem érinti a meglévő közvetlen riasztásokat", () => {
  const c = notificationCenter(hass({[E.hvacCentral]:"SAFETY_DUMP"}),now);
  assert.equal(c.online,false);
  assert.equal(c.active[0].id,"boiler");
});
it("Ismeretlen kulcs és ismétlődő csoport kiszűrése, időadat ellenőrzése", () => {
  const h = box([null,item("__proto__"),item("camera"),item("camera")],{},[item("host",{end:now/1000}),item("backup",{end:1})]);
  assert.equal(inboxState(h).length,1);
  assert.equal(inboxState(h,true).length,1);
  assert.equal(inboxState(h,true)[0].token,"");
});
it("A Rendszer oldal a HA előzményét olvassa a böngésző újranyitásakor is", () => {
  const h = box([item("camera",{rows:[[E.cameraFront,"repeat"]]})],{[E.cameraFront]:"idle"});
  const feed = new HealthFeed();
  feed.sample(h,now);
  assert.equal(healthReport(h,feed,now).find(g=>g.key==="camera").issues,1);
});
it("Az internet kiesése a listában halasztható figyelmeztetés", () => {
  const list = activeNotifications(box([item("internet",{rows:[[E.internet,"down"]]})]),now);
  assert.deepEqual(list.map(n => [n.id, n.level, n.title, n.text, !!n.incident?.token]), [["internet","warn","Internetkapcsolat","Nem elérhető",true]]);
});

it("Adathiány letiltja a gombokat, de megőrzi a nyugtázást és a halasztást",()=>{
  for(const extra of [{ack:true},{until:now/1000+60}]) {
    const h=box([item("camera",{unknown:true,...extra})]);
    assert.equal(notificationCenter(h,now).later[0]?.incident.token,"");
  }
});
