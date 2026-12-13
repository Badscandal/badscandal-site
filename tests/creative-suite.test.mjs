import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as P from "../netlify/lib/posts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const win = {};
for (const name of ["hq-mp4","hq-cut"]) vm.runInNewContext(readFileSync(new URL("../js/"+name+".js",import.meta.url),"utf8"), {window:win, Blob,structuredClone});
const C = win.HQCut;
const project = () => ({ratio:"9:16",music:3,gain:70,title:"never include",
  clips:[{id:1,in:1,out:7,speed:2,text:"quiet",from:.5,until:2.5,look:"Cinema",fade:"Fade"},
         {id:2,in:0,out:1,speed:1,text:"",from:0,until:1,look:"Natural",fade:"Cut"}]});
test("Split preserves source time at speed, speech windows and duration without repeating the entrance",()=>{
  const p=project();
  assert.equal(C.duration(p),4);
  assert.equal(C.split(p,0),false);
  assert.equal(C.split(p,3),false);
  assert.equal(C.split(p,1.5),true);
  assert.equal(C.duration(p),4);
  assert.equal(C.at(p,1.5).time,4);
  assert.equal(C.at(p,1.5).i,1);
  assert.equal(p.clips[0].until,1.5);
  assert.equal(p.clips[1].until,1);
  assert.equal(p.clips[1].fade,"Cut");
  assert.equal(C.at(p,3).i,2);
  assert.equal(C.at(p,4).time,1);
});
test("Every canvas has even encoder dimensions at both resolutions",()=>{
  for (const ratio of ["9:16","16:9","4:5","1:1"]) for(const n of [720,1080]) {
    const [w,h]=C.dims(ratio,n);
    assert.equal(w%2+h%2,0);
    assert.equal(Math.min(w,h),n);
  }
});
test("MP4 header precedes media, chunk points at its payload, unordered samples fail closed",async()=>{
  const v={samples:[{time:0,key:true,data:Uint8Array.of(9,8,7)}],video:true,width:1080,height:1920,config:Uint8Array.of(1)};
  const b=Buffer.from(await win.HQMP4.movie(v,null).arrayBuffer());
  assert.ok(b.indexOf("moov")<b.indexOf("mdat"));
  assert.equal(b.readUInt32BE(b.indexOf("stco")+12),b.indexOf("mdat")+4);
  v.samples.push(v.samples[0]);
  assert.throws(()=>win.HQMP4.movie(v,null),/incomplete or reordered/);
});
async function upload(store,i=0) {
  const bytes=Buffer.from("cut "+i), sha256=createHash("sha256").update(bytes).digest("hex");
  const {name}=await P.beginOwn(store,{sha256,kind:"movie",size:bytes.length},Date.now()+i,"Editor");
  return {name,piece:()=>P.chunkOwn(store,name,0,bytes,sha256,Date.now())};
}
test("Only checked, confirmed files contribute, with no free text or identity in the signal",async()=>{
  const store=memoryDesk(), {name,piece}=await upload(store);
  const reference=C.reference(project());
  assert.doesNotMatch(JSON.stringify(reference),/quiet|never include/);
  const send=(r,by="Editor")=>P.commitOwn(store,{name,reference:r},Date.now(),by);
  await assert.rejects(send(reference));
  assert.deepEqual(await P.cutReferences(store),{});
  await piece();
  await assert.rejects(send(reference,"Someone else"));
  await assert.rejects(send({...reference,look:"arbitrary input"}));
  await assert.rejects(send({...reference,count:999}));
  assert.equal((await send({...reference,note:"private"})).referenceSaved,true);
  await assert.rejects(send(reference));
  const refs=await P.cutReferences(store);
  assert.deepEqual(refs.movie,{samples:1,look:"Cinema",ratio:"9:16",music:1,captions:.5,transitions:.5,speed:1.75,secondsPerClip:2});
  const other=await upload(store,2);await other.piece();
  await P.commitOwn(store,{name:other.name},Date.now());
  assert.deepEqual(await P.cutReferences(store),refs);
});
test("Keep only twenty manual references in a category",async()=>{
  const store=memoryDesk();
  for (let i=0;i<22;i++) {
    const up=await upload(store,i);await up.piece();
    await P.commitOwn(store,{name:up.name,reference:C.reference(project())},Date.now(),"Editor");
  }
  assert.equal((await P.cutReferences(store)).movie.samples,20);
});
test("Frame checks keep line breaks, respect guides and flag overlapping footage only",()=>{
  const p=project(),ctx={measureText:t=>({width:t.length*10})};
  const c={...p.clips[0],text:"First line\nSecond line",size:5,yText:50,font:"Arial"};
  assert.equal(C.caption(ctx,c,360,640).lines.join("|"),"First line|Second line");
  assert.equal(C.caption(ctx,c,360,640).unsafe,false);
  assert.equal(C.caption(ctx,{...c,yText:95},360,640).unsafe,true);
  assert.equal(C.findRepeats(p).length,0);
  C.split(p,1.5);
  assert.equal(C.findRepeats(p).length,0);
  p.clips.push({...p.clips[0]});
  assert.equal(C.findRepeats(p)[0][2],3);
});

test("Container rounding does not add a duplicate last frame",()=>{
  assert.equal(C.framesFor(36.767),1103);
  assert.equal(C.framesFor(1103/30),1103);
  assert.equal(C.framesFor(36.78),1104);
  assert.equal(C.framesFor(180),5400);
});
test("Accent suggestions stay anchored to the audio and ignore silence",()=>{
  const data = new Float32Array(48000*5);
  const buffer={sampleRate:48000, numberOfChannels:1, getChannelData:()=>data};
  assert.equal(C.accents(buffer).length,0);
  for (let i=1;i<10;i++) data.fill(.75,24000*i,24000*i+2400);
  assert.deepEqual([...C.accents(buffer)],[.5,1,1.5,2,2.5,3,3.5,4,4.5]);
  assert.deepEqual([...C.accents(buffer,1.2,1.2)],[1.5,2]);
  const p={...project(),offset:1,delay:.5,marks:[.5,1,1.5,2,2.5,3,3.5,4,4.5]};
  assert.deepEqual([...C.beats(p)],[.5,1,1.5,2,2.5,3,3.5,4]);
});
test("Beat trims keep in points and speeds, respect delayed audio and keep the original for undo",()=>{
  const p={...project(),offset:0,delay:0,marks:[.5,1,1.5,2,2.5,3,3.5,4]};
  const a=C.rhythmCut(p,2);
  assert.equal(a.changed,1);assert.equal(C.duration(a.copy),2);assert.equal(C.duration(p),4);
  assert.equal(a.copy.clips[0].in,1);assert.equal(a.copy.clips[0].out,3);assert.equal(a.copy.clips[0].speed,2);
  assert.equal(a.copy.clips[0].until,1);
  assert.equal(C.rhythmCut({...p,delay:1},2).changed,0);
  assert.equal(C.rhythmCut({...p,music:null},2).changed,0);
  p.clips[0].from=2;
  assert.equal(C.rhythmCut(p,2).changed,0);
});
test("Splitting a moving frame keeps the pan and zoom continuous",()=>{
  for (const motion of ["Push in","Pull out","Pan left","Pan right"]) {
    const p=project(),c=p.clips[0];Object.assign(c,{motion,zoom:110,x:5,y:2});
    const before=C.motionFrame(c,2);
    C.split(p,1.5);
    assert.deepEqual(C.motionFrame(p.clips[0],1.5),C.motionFrame(p.clips[1],0));
    assert.deepEqual(C.motionFrame(p.clips[1],.5),before);
  }
});
test("AAC priming is compensated once, bounded by the available tail",()=>{
  const sample=(time,delay)=>({samples:[{time},{},{},{},{}],delay});
  assert.equal(win.HQMP4.priming(sample(0,2112),2800),2112);
  assert.equal(win.HQMP4.priming(sample(-44000,2112),2800),2112);
  assert.equal(win.HQMP4.priming(sample(-21333,0),2800),1024);
  assert.equal(win.HQMP4.priming(sample(0,2112),4800),320);
  assert.equal(win.HQMP4.priming(sample(0,0),2800),0);
});
test("Frame seeks land inside recurring timecodes and stay inside their clip",()=>{
  const p=project();
  for (const i of [1,2,3,7,8,61,89]) {
    const pos=C.at(p,i/30);
    assert.ok(C.pictureTime(pos,10)>pos.time);
    assert.ok(C.pictureTime(pos,10)<pos.time+.001);
  }
  assert.ok(C.pictureTime(C.at(p,4),10)<1);
});
test("An interrupted upload goes to the last confirmed category with the same checked pieces",async()=>{
  const store=memoryDesk(), up=await upload(store,55);
  const bytes=Buffer.from("cut 55"), sha256=createHash("sha256").update(bytes).digest("hex");
  await up.piece();
  const resumed=await P.beginOwn(store,{sha256,kind:"stock-hers",size:bytes.length,title:"New category"},Date.now()+1000,"Editor");
  assert.equal(up.name,resumed.name);
  assert.deepEqual(resumed.have,[0]);
  const reference=C.reference(project());
  await assert.rejects(P.commitOwn(store,{name:up.name,revision:0,reference},Date.now()+1500,"Editor"),/changed in another tab/);
  const out=await P.commitOwn(store,{name:up.name,revision:resumed.revision,reference},Date.now()+2000,"Editor");
  assert.equal(out.group,"stock");assert.equal(out.referenceSaved,true);
  const refs=await P.cutReferences(store);
  assert.deepEqual(Object.keys(refs),["stock-hers"]);
  assert.doesNotMatch(C.refSummary(project()),/never include|quiet/);
});
