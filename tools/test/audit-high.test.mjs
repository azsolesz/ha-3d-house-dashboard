import { load, hass } from "./environment.mjs";
import { it } from "node:test";
import assert from "node:assert/strict";
const { AlarmControl } = await load("dashboard/alarm.js");
const { notificationCenter } = await load("common/domain/notifications.js");
const { E } = await load("common/model/entities.js");
const { computeEnergy, combineYear, periodRange } = await load("common/domain/energy.js");
globalThis.HTMLMediaElement = class {};
const { HouseCamera } = await load("camera/camera.js");

it("A02 csak a kért, visszaigazolt módot jelenti sikernek", async () => {
  for (const state of ["unknown","unavailable","armed_home","arming","armed_away","triggered"]) {
    const h = hass({test:"disarmed"});
    h.callService = async () => { h.states.test = {state,attributes:{}}; };
    let msg;
    await new AlarmControl({config:()=>({alarm:"test"}),hass:()=>h,showToast:s=>msg=s}).arm("away");
    assert.ok(msg);
    assert.equal(msg === "Riasztó: Távol",state === "armed_away",state);
  }
});

it("A03 a korábbi jelzés adatvesztéskor megmarad, friss mérés dönt", () => {
  for (const [key,id,active,clear] of [["water",E.waterLeak,"on","off"],["boiler",E.hvacCentral,"SAFETY_DUMP","IDLE_HEAT"],["heating",E.heatingFault,"on","off"]]) {
    const h = hass({"sensor.unit_6":{state:"1",attributes:{version:1,items:[{key,unknown:true,start:123,rows:[[id,"fault"]]}]}}});
    const rows = state => {h.states[id]={state,attributes:{}};return notificationCenter(h).active;};
    assert.match(rows("unavailable")[0].text,/ellenőrizhető/);
    assert.equal(rows(clear).length,0);
    assert.equal(rows(active).length,1);
    assert.doesNotMatch(rows(active)[0].text,/ellenőrizhető/);
  }
});

it("A06 hibás válasz bont, a korábbi kapcsolat hibája az újat nem érinti", async () => {
  globalThis.WebSocket=class {constructor(){queueMicrotask(()=>this.onopen())}send(){} close(){}};
  globalThis.RTCPeerConnection=class {
    addTransceiver(){return {sender:{}}}addEventListener(){}async createOffer(){return {sdp:"test"}}
    async setLocalDescription(){} async setRemoteDescription(){throw new Error("test")} close(){}
  };
  let stops=0;
  const c=Object.create(HouseCamera.prototype);
  c._talkUrl=async()=>"dummy"; c._talk=true;c._mic={getTracks:()=>[{stop(){stops++}}]};c._emit=()=>{};
  await c._talkConnect({},false);
  const old=c._talkSocket.onmessage;
  c._talkStop(true);await c._talkConnect({},false);
  old({data:JSON.stringify({type:"error",value:"stale"})});
  assert.equal(stops,0);
  c._talkSocket.onmessage({data:JSON.stringify({type:"webrtc/answer",value:"bad"})});
  await new Promise(r=>setImmediate(r));
  assert.equal(stops,1);assert.equal(c.talk,false);assert.equal(c._talkPeer,null);
});

it("A19 hiányzó ár, mai pótár, valódi nulla és éves részösszeg",()=>{
  const now=new Date(2026,0,1,3).getTime(),r=periodRange("day",0,now),t=r.start;
  const groups=[{price:"p",items:[{energy:"e"}]}];
  const stats={e:new Map([[t,{change:2}],[t+3600000,{change:5}]]),p:new Map([[t,{mean:3}]])};
  const calc=p=>computeEnergy(groups,stats,r,now,()=>p,()=>({}));
  const res=calc("unknown"),g=res.groups[0];
  assert.equal(g.unpriced,5);assert.equal(g.qty,7);assert.equal(g.total,6);
  assert.equal(g.bucketUnpriced[1],5);
  assert.equal(calc("0").groups[0].unpriced,0);
  assert.equal(calc("4").groups[0].fallbackQty,5);
  const y=combineYear(groups,[{m:0,res}],periodRange("year",0,now)).groups[0];
  assert.equal(y.items[0].unpriced,5);assert.equal(y.bucketUnpriced[0],5);
});
