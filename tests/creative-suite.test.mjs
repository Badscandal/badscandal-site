import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as P from "../netlify/lib/posts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const win = {};
for (const name of ["hq-mp4","hq-cut"]) vm.runInNewContext(readFileSync(new URL("../js/"+name+".js",import.meta.url),"utf8"), {window:win, Blob,File,structuredClone});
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

function portableExample() {
  const song=new File(["track"],"song.wav",{type:"audio/wav"});
  const shot=new File(["media"],"one.mp4",{type:"video/mp4"});
  const clip={id:1,in:1,out:3,speed:1,gain:73,look:"Cinema",fit:"Fill",zoom:114,x:7,y:-4,
    text:"Quiet 🌊",font:"Impact",color:"#c8eeff",size:5,yText:68,from:.2,until:1.75,fade:"Flash",motion:"Pull out"};
  const p={clips:[clip],ratio:"9:16",title:"Version 1",music:2,gain:55,offset:.3,delay:.1,marks:[.5,1.25]};
  C.split(p,1.25);
  return {p,files:new Map([[1,shot],[2,song],[3,new File(["unused"],"unrelated.jpeg")]])};
}
test("A portable edit includes its timeline, music and each used source once",async()=>{
  const {p,files}=portableExample();
  const original=await C.packProject(p,files);
  const rec=await C.unpackProject(original);
  assert.deepEqual(JSON.parse(JSON.stringify(rec.project)),JSON.parse(JSON.stringify(p)));
  assert.equal(rec.files.length,2);
  for (const [id,file] of rec.files) {
    assert.equal(file.name,files.get(id).name);
    assert.equal(file.type,files.get(id).type);
    assert.equal(await file.text(),await files.get(id).text());
  }
  assert.equal((await original.text()).includes("unrelated.jpeg"),false);
  assert.equal(C.duration(rec.project),2);
  const copy=await C.packProject(rec.project,new Map(rec.files));
  assert.deepEqual(Buffer.from(await copy.arrayBuffer()),Buffer.from(await original.arrayBuffer()));
});
test("A missing source, incomplete transfer or altered source fails before replacing the timeline",async()=>{
  const {p,files}=portableExample(),blob=await C.packProject(p,files);
  files.delete(1);
  await assert.rejects(C.packProject(p,files),/invalid HQ project/);
  for (const candidate of [blob.slice(0,8),blob.slice(0,-1),new Blob([blob.slice(0,-1),"x"]),new Blob(["x",blob.slice(1)])]) {
    await assert.rejects(C.unpackProject(candidate),/invalid HQ project/);
  }
  assert.equal(p.clips.length,2);
});
test("Project files accept only supported editing choices and bounded timing values",async()=>{
  for (const fix of [{speed:0},{in:-1},{font:"unknown"},{x:1e6},{look:"constructor"},{color:"red"},{motion:"unknown"},{easeFrom:-1},{text:"a".repeat(151)}]) {
    const {p,files}=portableExample();
    Object.assign(p.clips[0],fix);
    await assert.rejects(C.packProject(p,files),/invalid HQ project/);
  }
  const {p,files}=portableExample();p.marks=[2,1];
  await assert.rejects(C.packProject(p,files),/invalid HQ project/);
});
test("Dense timeline buttons are anchored to time without inheriting a minimum toolbar width",()=>{
  const css=readFileSync(new URL("../css/hq-suite.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../js/hq-cut.js",import.meta.url),"utf8");
  assert.match(css,/\.cut \.cut-strip button \{[^}]*position:absolute[^}]*min-width:0/);
  assert.match(js,/left:'\+\(start\(project,i\)\*per\)\+'%;width:'\+span/);
  assert.match(js,/ResizeObserver\([^;]*tracks\(\);followCursor\(\)/);
});

test("Motion points stay on source frames through speed, split, trim and curve changes",()=>{
  const p=project(),c=p.clips[0];
  c.keys=[{time:1,zoom:100,x:-100,y:0},{time:5,zoom:200,x:100,y:80}];
  c.curve="Linear";
  assert.equal(C.motionFrame(c,1).zoom,150);
  assert.equal(C.motionFrame(c,1).x,0);
  assert.equal(C.motionFrame(c,3).zoom,200);
  c.curve="Ease out";
  assert.equal(C.motionFrame(c,1).zoom,187.5);
  assert.ok(C.split(p,1));
  assert.deepEqual(C.motionFrame(c,1),C.motionFrame(p.clips[1],0));
  const tail=p.clips[1],point=C.motionFrame(tail,.5);
  tail.in+=1;
  assert.deepEqual(C.motionFrame(tail,0),point);
});
test("A portable file round trips motion and rejects unsorted or out of range positions",async()=>{
  const {p,files}=portableExample(),c=p.clips[0];
  c.keys=[{time:1,zoom:101,x:20,y:10},{time:2,zoom:123,x:20,y:30}];
  c.curve="Smooth";
  const rec=await C.unpackProject(await C.packProject(p,files));
  assert.equal(rec.project.clips[0].keys[1].zoom,123);
  c.keys.reverse();
  await assert.rejects(C.packProject(p,files));
  c.keys.reverse();c.keys[0].zoom=400;
  await assert.rejects(C.packProject(p,files));
});
test("Overlay media travels exactly once and only supported blends and caption effects open",async()=>{
  const {p,files}=portableExample();
  const layer={id:3,opacity:80,width:40,left:30,top:60,blend:"Screen"};
  for (const clip of p.clips) {clip.overlay=layer;clip.entrance="Rise";}
  const rec=await C.unpackProject(await C.packProject(p,files));
  assert.equal(rec.files.length,3);
  assert.equal(rec.project.clips[1].overlay.opacity,80);
  layer.blend="bad";
  await assert.rejects(C.packProject(p,files));
  layer.blend="Normal";p.clips[1].entrance="unknown";
  await assert.rejects(C.packProject(p,files));
});
test("Conversion failure never writes over a source or sends media to the decoder host",async()=>{
  const browser={}, requests=[];
  const file=new File(["source"],"example.avi");
  vm.runInNewContext(readFileSync(new URL("../js/hq-cut.js",import.meta.url),"utf8"),
    {window:browser,Blob,File,structuredClone,fetch:async(url,options)=>{requests.push({url,options});return {ok:false};}});
  await assert.rejects(browser.HQCut.compatibleCopy(file,()=>{},new AbortController().signal),/unavailable/);
  assert.equal(requests.length,2);
  for (const {url,options} of requests) {
    assert.equal(new URL(url).hostname,"cdn.jsdelivr.net");
    assert.equal(options.credentials,"omit");
    assert.equal(options.body,undefined);
    assert.ok(!url.includes(file.name));
  }
  assert.equal(await file.text(),"source");
});

test("Only the outer edges of a split keep their effects",async()=>{
  const {p,files}=portableExample(),c=p.clips[0];
  c.exit="Fade";c.edgeSeconds=.32;
  assert.ok(C.split(p,.5));
  assert.equal(c.fade,"Flash");
  assert.equal(c.exit,undefined);
  assert.equal(p.clips[1].fade,"Cut");
  assert.equal(p.clips[1].exit,"Fade");
  const saved=await C.unpackProject(await C.packProject(p,files));
  assert.equal(saved.project.clips[1].edgeSeconds,.32);
  assert.equal(saved.project.clips[1].exit,"Fade");
  for (const patch of [{exit:"Invalid"},{edgeSeconds:-1},{edgeSeconds:1.1}]) {
    const bad=structuredClone(p);
    Object.assign(bad.clips[1],patch);
    await assert.rejects(C.packProject(bad,files),/invalid HQ project/);
  }
});

async function exerciseConverter(allowCopy,copyStatus,encodeStatus=0) {
  const calls=[],messages=[],removed=[];
  const core={
    FS:{writeFile(){},readFile(){return new Uint8Array([1,2,3]);},unlink(name){removed.push(name);}},
    reset(){calls.push(["reset"]);},setProgress(){},
    exec(...args){calls.push(args);return args.includes("copy")?copyStatus:encodeStatus;}
  };
  const self={createFFmpegCore:async()=>core,postMessage:event=>messages.push(event)};
  const code=readFileSync(new URL("../js/hq-cut.js",import.meta.url),"utf8");
  const entry=code.slice(code.indexOf("function convertWorker()"),code.indexOf("const copiedVideo="));
  vm.runInNewContext("("+entry+")()",{self});
  await self.onmessage({data:{file:new File(["abc"],"sample.mkv"),allowCopy}});
  return {calls,messages,removed};
}
test("MP4 conversion keeps compatible video packets and includes the source audio",async()=>{
  const {calls,messages}=await exerciseConverter(true,0);
  assert.equal(calls.length,1);
  const [args]=calls;
  assert.equal(args[args.indexOf("-c:v")+1],"copy");
  assert.equal(args[args.indexOf("-tag:v")+1],"avc1");
  assert.ok(args.includes("0:a:0?"));
  assert.equal(args[args.indexOf("-protocol_whitelist")+1],"file");
  assert.equal(messages.at(-1).copied,true);
});
test("Rejected packet copies clean up before full conversion and never return partial output",async()=>{
  const {calls,messages,removed}=await exerciseConverter(true,1);
  assert.deepEqual(removed,["quick.mp4"]);
  assert.deepEqual(calls[1],["reset"]);
  assert.ok(calls[2].includes("libx264"));
  assert.ok(messages.at(-1).bytes);
  const retry=await exerciseConverter(false,0,1);
  assert.equal(retry.calls.length,1);
  assert.ok(retry.calls[0].includes("libx264"));
  assert.equal(retry.messages.at(-1).error,true);
  assert.equal(retry.messages.some(m=>m.bytes),false);
});
test("Cancelling a slow native import immediately releases the media listeners",async()=>{
  const code=readFileSync(new URL("../js/hq-cut.js",import.meta.url),"utf8");
  const wait=vm.runInNewContext("("+code.slice(code.indexOf("function wait(el,"),code.indexOf("async function seek("))+")",{setTimeout,clearTimeout});
  const controller=new AbortController(),listeners=new Map();
  const el={addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:k=>listeners.delete(k)};
  const opening=wait(el,"loadeddata",12000,controller.signal);
  controller.abort();
  await assert.rejects(opening,/cancelled/);
  assert.equal(listeners.size,0);
  await assert.rejects(wait(el,"loadeddata",12000,controller.signal),/cancelled/);
  assert.equal(listeners.size,0);
});
