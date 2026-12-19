import {test} from "node:test";
import assert from "node:assert/strict";
import {room,accounts,NOW as now,sha} from "./library-caption-fixture.mjs";
import {memoryDesk} from "../netlify/lib/staff-sample.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as R from "../netlify/lib/yt-release.mjs";

function box(type,...parts){
  const buf=Buffer.concat([Buffer.alloc(8),...parts]);
  buf.writeUInt32BE(buf.length);buf.write(type,4);
  return buf;
}
function movie(w,h,rotation=false,seconds=25,sound=true,padding=1){
  const head=Buffer.alloc(100),track=Buffer.alloc(84);
  head.writeUInt32BE(1000,12);head.writeUInt32BE(1000*seconds,16);
  track.writeInt32BE(65536,rotation?44:40);
  track.writeInt32BE(rotation?-65536:65536,rotation?52:56);
  track.writeUInt32BE(w*65536,76);track.writeUInt32BE(h*65536,80);
  const media=type=>box("mdia",box("hdlr",Buffer.alloc(8),Buffer.from(type)));
  return Buffer.concat([box("ftyp",Buffer.from("isom0000")),box("mdat",Buffer.alloc(padding)),
    box("moov",box("mvhd",head),box("trak",box("tkhd",track),media("vide")),
      ...(sound?[box("trak",media("soun"))]:[]))]);
}
const wide=movie(1920,1080), portrait=movie(1080,1920);
async function ok(p){
  const r=await p,d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;
}
async function fixture(bytes=wide){
  const {s,send}=await room();
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  const pair={page:pg.id,handle:"example_shorts",channelId:"UC"+"q".repeat(22),source:accounts[0]};
  Object.assign(pg,{youtube:pair.handle,access:{youtube:{state:"ok",handle:pair.handle,channelId:pair.channelId}},
    studioRoute:{handle:pair.handle,channelId:pair.channelId,privacy:"public",account:pair.source,since:new Date(now-60000).toISOString(),bookings:{}}});
  await s.setJSON("banks/pages.json",[pg]);
  await U.studioPulse(s,now,{channels:[pair.channelId],status:"ok",apiAccess:{[pair.channelId]:"ready"}});
  const {name}=await ok(send("posts/upload/begin",{kind:"movie",size:bytes.length,sha256:sha(bytes)}));
  await ok(send("posts/upload/chunk?name="+name+"&i=0",bytes));
  await ok(send("posts/upload/commit",{name,claude:true,calendar:true}));
  const [request]=await C.waiting(s,now);
  await C.answer(s,{...request,caption:"Example caption #test",frames:8},now);
  const b={op:"add",edit:name,accounts,day:"2026-12-10",time:"19:35",pair,captionVersion:(await C.status(s,name)).draft.version};
  const start=(data,hash=sha(data))=>send("posts/upload/short/begin",{name,size:data.length,sha256:hash});
  const piece=(data,i,hash)=>send("posts/upload/short/chunk?name="+name+"&i="+i+"&sha256="+hash,data);
  const finish=hash=>send("posts/upload/short/commit",{name,sha256:hash});
  async function attach(data){
    const info=await ok(start(data));
    for(let i=0;i<info.chunks;i++)await ok(piece(data.subarray(i*info.chunk,(i+1)*info.chunk),i,sha(data)));
    return finish(sha(data));
  }
  return {s,b,send,name,attach,start,piece,finish};
}
test("16:9 cannot leave Ready with a paired YouTube destination until a valid 9:16 file is attached",async()=>{
  const {s,b,start,attach,send}=await fixture();
  for(const request of [b,{...b,pair:undefined},{...b,pair:{...b.pair,shortHash:sha(portrait)}}]){
    const p=await F.calendar(s,request,now);
    assert.equal(p.ok,false);assert.match(JSON.stringify(p),/9:16/);
  }
  assert.notEqual((await start(wide)).status,200);
  for(const bad of [Buffer.from("invalid"),movie(640,800),movie(720,1280,false,181),movie(720,1280,false,20,false)])
    assert.notEqual((await attach(bad)).status,200);
  assert.equal((await F.calendar(s,b,now)).ok,false);
  await ok(attach(portrait));
  assert.equal((await ok(send("posts"))).items.length,1);
  assert.equal((await C.waiting(s,now)).length,0);
  assert.equal((await F.calendar(s,b,now)).ok,true);
});
test("portrait, rotated MOV and square keep the original file",async()=>{
  for(const buf of [portrait,movie(1920,1080,true),movie(720,720)]){
    const {s,b,start}=await fixture(buf);
    assert.equal((await F.calendar(s,b,now)).ok,true);
    assert.notEqual((await start(movie(720,1280))).status,200);
  }
});
test("an older wide Ready draft is rechecked and interrupted pieces resume without changing the saved Short",async()=>{
  const {s,b,start,piece,finish,send,name}=await fixture();
  const key="post/"+name+".json", rec=await s.get(key,{type:"json"});delete rec.frame;
  await s.setJSON(key,rec);
  assert.equal((await F.calendar(s,b,now)).ok,false);
  const h=sha(portrait);
  assert.equal((await send("posts/upload/short/begin",{name,size:portrait.length,sha256:h},"guest")).status,401);
  await ok(start(portrait));
  assert.notEqual((await finish(h)).status,200);
  await ok(piece(portrait,0,h));
  assert.deepEqual((await ok(start(portrait))).have,[0]);
  await ok(finish(h));await ok(finish(h));
  assert.notEqual((await start(movie(720,1280))).status,200);
  const plan=await F.calendar(s,b,now);
  assert.ok(plan.ok);
  const [variant]=(await s.list({prefix:"postpart/"+name+"/"})).blobs.filter(x=>!x.key.endsWith("/0"));
  await s.delete(variant.key);
  assert.ok(!(await F.calendar(s,{...b,rev:plan.rev},now,true)).applied);
});
test("phones receive original, only a confirmed TikTok releases the vertical bytes to one Mac claim",async()=>{
  const {s,b,name,attach}=await fixture();
  const short=movie(1920,1080,true,12,true,3145700);
  await ok(attach(short));
  const preview=await F.calendar(s,b,now);
  assert.ok((await F.calendar(s,{...b,rev:preview.rev},now,true)).applied);
  const doc=await s.get(F.POSTS,{type:"json"}),tt=doc.items.find(p=>p.platform==="tiktok");
  const part=i=>F.filePart(s,"short-"+name,i);
  assert.equal(sha(await F.filePart(s,name,0)),sha(wide));
  assert.equal(await part(0),null);
  const at=tt.at+1000,desk=memoryDesk();
  async function tick(){
    await s.setJSON(F.POSTS,doc);
    return (await U.releaseTick(s,desk,at,{send:()=>assert.fail("no messaging"),fetchImpl:()=>assert.fail("no network")})).planned;
  }
  Object.assign(tt,{status:"posted",postedAt:at,verified:"pending"});
  assert.equal(await tick(),0);
  tt.verified="reported";
  assert.equal(await tick(),1);assert.equal(await tick(),0);
  const [rel]=await R.readReleases(s);
  assert.equal(await part(0),null);
  const req={channelId:b.pair.channelId,privacy:"public",claim:"a".repeat(32)};
  const {job}=await U.macPoll(s,Math.max(at,rel.releaseAt),req);
  assert.equal(job?.sha256,sha(short));assert.equal(job.source.sha256,sha(wide));
  assert.equal(job.caption,tt.caption);
  assert.equal(sha(Buffer.concat([await part(0),await part(1)])),sha(short));
  assert.equal(await part(2),null);
  assert.equal((await U.macPoll(s,Math.max(at,rel.releaseAt),{...req,claim:"b".repeat(32)})).job,null);
  delete tt.youtubePair;
  await s.setJSON(F.POSTS,doc);assert.equal(await part(0),null);
});
test("an active Short cannot be uploaded again under a second original or as another post",async()=>{
  const {s,send,attach}=await fixture();
  await ok(attach(portrait));
  const other=movie(1280,720);
  const {name}=await ok(send("posts/upload/begin",{kind:"movie",size:other.length,sha256:sha(other)}));
  await ok(send("posts/upload/chunk?name="+name+"&i=0",other));
  await ok(send("posts/upload/commit",{name,claude:true,calendar:true}));
  const body={name,size:portrait.length,sha256:sha(portrait)};
  const begin=await send("posts/upload/short/begin",body);
  if(begin.status===200){
    await ok(send("posts/upload/short/chunk?name="+name+"&i=0&sha256="+body.sha256,portrait));
    assert.equal((await send("posts/upload/short/commit",body)).status,409);
  }else assert.equal(begin.status,409);
  assert.equal((await send("posts/upload/begin",{...body,kind:"movie"})).status,409);
  assert.equal((await ok(send("posts"))).items.filter(x=>x.hasShort).length,1);
});
test("the companion is restricted to the uploader and a stale or damaged piece cannot be booked",async()=>{
  const {send,people}=await room();
  const me={id:"u0000000001",name:"Test Editor",role:"admin",hash:"fixture",pv:1,scheduleOwn:true};
  const other={...me,id:"u0000000002",name:"Second Editor"};
  await people.setJSON("auth/users.json",{users:[me,other]});
  const {name}=await ok(send("posts/upload/begin",{kind:"movie",size:wide.length,sha256:sha(wide)},me));
  await ok(send("posts/upload/chunk?name="+name+"&i=0",wide,me));
  await ok(send("posts/upload/commit",{name,calendar:true,claude:true},me));
  const b={name,size:portrait.length,sha256:sha(portrait)};
  const path="posts/upload/short/", chunk=path+"chunk?name="+name+"&i=0&sha256="+b.sha256;
  assert.equal((await send(path+"begin",b,other)).status,403);
  await ok(send(path+"begin",b,me));
  assert.equal((await send(chunk,portrait,other)).status,403);
  await ok(send(chunk,Buffer.alloc(b.size),me));
  assert.equal((await send(path+"commit",b,me)).status,409);
  assert.equal((await send(path+"commit",b,other)).status,403);
  const next=movie(720,1280);
  await ok(send(path+"begin",{name,size:next.length,sha256:sha(next)},me));
  assert.equal((await send(chunk,portrait,me)).status,409);
  assert.equal((await ok(send("posts",null,me))).items[0].hasShort,false);
});
