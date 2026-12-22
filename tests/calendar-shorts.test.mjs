import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import {test} from "node:test";
import assert from "node:assert/strict";
import {room,accounts,NOW as now,sha} from "./library-caption-fixture.mjs";
import {memoryDesk} from "../netlify/lib/staff-sample.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as R from "../netlify/lib/yt-release.mjs";

import {movie} from "./clip-fixture.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as Mac from "../netlify/lib/mac-shorts.mjs";
const wide=movie(1920,1080), portrait=movie(1080,1920);
async function ok(p){
  const r=await p,d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;
}
async function fixture(bytes=wide,claude=true){
  const {s,send}=await room();
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  const pair={page:pg.id,handle:"example_shorts",channelId:"UC"+"q".repeat(22),source:accounts[0]};
  Object.assign(pg,{youtube:pair.handle,access:{youtube:{state:"ok",handle:pair.handle,channelId:pair.channelId}},
    studioRoute:{handle:pair.handle,channelId:pair.channelId,privacy:"public",account:pair.source,since:new Date(now-60000).toISOString(),bookings:{}}});
  await s.setJSON("banks/pages.json",[pg]);
  await U.studioPulse(s,now,{channels:[pair.channelId],status:"ok",apiAccess:{[pair.channelId]:"ready"}});
  const {name}=await ok(send("posts/upload/begin",{kind:"movie",size:bytes.length,sha256:sha(bytes)}));
  await ok(send("posts/upload/chunk?name="+name+"&i=0",bytes));
  await ok(send("posts/upload/commit",{name,claude,calendar:true}));
  const [request]=await C.waiting(s,now);
  if(claude)await C.answer(s,{...request,caption:"Example caption #test",frames:8},now);
  const b={op:"add",edit:name,accounts,day:"2026-12-10",time:"19:35",pair,captionVersion:claude?(await C.status(s,name)).draft.version:undefined};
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
// 19 Dec: the original must itself be a valid 9:16 Short, including phone rotation.
test("9:16 and rotated MOV keep the original file",async()=>{
  for(const buf of [portrait,movie(1920,1080,true)]){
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

test("Only a checked 9:16 original needs no extra file. A missing version cannot leave Ready",async()=>{
  for(const bytes of [movie(720,720),movie(864,1080),movie(854,480),movie(1280,544),movie(1080,1920,false,181),movie(720,1280,false,22,false)]){
    const {s,b,name,send,attach}=await fixture(bytes);
    const card=async()=>(await ok(send("posts"))).items[0];
    assert.equal((await card()).shortStatus,"needed");
    assert.equal((await card()).canAddShort,true);
    for(const request of [b,{...b,pair:undefined}]){
      const p=await F.calendar(s,request,now);
      assert.equal(p.ok,false);
      assert.match(p.refusal.text,/9:16/);
    }
    await assert.rejects(F.autopost(s,{name,accounts,captionVersion:b.captionVersion},now,{}),{code:"short"});
    await assert.rejects(P.take(s,{name,page:b.pair.page,by:"Demo"},now),{code:"short"});
    assert.equal((await s.get("post/"+name+".json",{type:"json"})).state,"ready");
    await ok(attach(portrait));
    assert.equal((await card()).shortStatus,"attached");
    assert.ok(!(await card()).canAddShort);
    assert.ok((await F.calendar(s,b,now)).ok);
  }
  for(const bytes of [portrait,movie(1920,1080,true)]){
    const {send}=await fixture(bytes);
    const [item]=(await ok(send("posts"))).items;
    assert.equal(item.shortStatus,"original");
    assert.ok(!item.canAddShort);
  }
});
test("A Ready companion is usable for both Next free time and date review, with or without a Claude draft",async()=>{
  for(const auto of [true,false])for(const claude of [false,true]){
    const {s,b,send,name,attach}=await fixture(movie(720,720),claude);
    assert.ok((await ok(send("posts"))).items[0].canAddShort);
    await ok(attach(portrait));
    if(auto)await ok(send("farm/autopost",{name,accounts,captionVersion:b.captionVersion}));
    else {
      const req={...b,pair:undefined,time:undefined};
      const review=await F.calendar(s,req,now);
      assert.equal(review.ok,true,JSON.stringify(review.refusal));
      assert.ok((await F.calendar(s,{...req,rev:review.rev},now,true)).applied);
    }
    const rows=(await s.get(F.POSTS,{type:"json"})).items;
    assert.equal(rows.length,2);
    const tt=rows.find(p=>p.platform==="tiktok");
    assert.equal(tt.youtubePair.shortHash,sha(portrait));
    assert.equal(tt.youtubePair.channelId,b.pair.channelId);
    if(!claude){
      assert.equal(await F.filePart(s,name,0),null,"no phone file before a caption");
      await F.captionAnswer(s,{item:tt.id,caption:"Example caption"},now);
    }
    assert.equal(sha(await F.filePart(s,name,0)),sha(movie(720,720)));
    assert.equal(await F.filePart(s,"short-"+name,0),null);
  }
});
test("Unverifiable original, missing piece, or a stale phone mapping fail closed without taking a copy",async()=>{
  const {s,b,send,name,attach}=await fixture();
  const key="post/"+name+".json",get=()=>s.get(key,{type:"json"}),r=await get();
  const legacy={...r};delete legacy.frame;
  await s.setJSON(key,legacy);
  assert.equal((await ok(send("posts"))).items[0].shortStatus,"needed");
  const auto=()=>F.autopost(s,{name,accounts,captionVersion:b.captionVersion},now,{});
  await ok(attach(portrait));
  const saved=await get(),cfg=await s.get(F.SETTINGS,{type:"json"});
  await s.setJSON(F.SETTINGS,{...cfg,accounts:cfg.accounts.map(x=>({...x,phone:"other-phone"}))});
  await assert.rejects(auto());
  await s.setJSON(F.SETTINGS,cfg);
  await s.delete(P.shortKey(name,saved.youtubeFile,0));
  assert.equal((await ok(send("posts"))).items[0].shortStatus,"check");
  await assert.rejects(auto(),{code:"short"});
  assert.equal((await get()).state,"ready");
  await s.setJSON(key,legacy);
  await s.set("postpart/"+name+"/0",Buffer.alloc(r.size));
  assert.equal((await ok(send("posts"))).items[0].shortStatus,"check");
  assert.equal((await F.calendar(s,b,now)).ok,false);
  await assert.rejects(auto(),{code:"short"});
  assert.equal((await get()).state,"ready");
});
test("An old self-uploaded original of unknown or unsuitable shape never becomes a Mac Short",async()=>{
  const {s,name,b}=await fixture(portrait);
  const rec=await s.get("post/"+name+".json",{type:"json"});
  const [page]=await s.get("banks/pages.json",{type:"json"});
  rec.taken={page:page.id,at:now,platforms:["tiktok","instagram","youtube"]};
  const route=Mac.routeFor(rec,page);
  const post={page:page.id,edit:name,account:b.pair.source,platform:"tiktok",id:"sfixture1",status:"posted",createdAt:now,postedAt:now+1,verified:"reported",caption:"Test"};
  const event=frame=>Mac.eventFor({...rec,frame},page,[post],route,now+2);
  assert.ok(event(rec.frame));
  for(const frame of [undefined,{...rec.frame,width:1920},{...rec.frame,height:1350},{...rec.frame,audio:false},{...rec.frame,seconds:190}])
    assert.equal(event(frame),null);
});
test("Ready hands the same caption and only the chosen 9:16 file to one Mac API claim after TikTok",async()=>{
  for(const original of [portrait,wide]){
    const {s,b,send,name,attach}=await fixture(original);
    if(original!==portrait)await ok(attach(portrait));
    await ok(send("farm/autopost",{name,accounts,captionVersion:b.captionVersion}));
    const doc=await s.get(F.POSTS,{type:"json"}),tt=doc.items.find(p=>p.platform==="tiktok");
    const out=async()=>(await ok(send("posts"))).taken.find(x=>x.id===name);
    assert.equal((await out()).shortStatus,original===portrait?"original":"attached");
    if(original!==portrait){
      const other=structuredClone(doc);
      other.items.find(x=>x.id===tt.id).youtubePair.shortHash="b".repeat(64);
      await s.setJSON(F.POSTS,other);
      assert.equal((await out()).shortStatus,"check");
      await s.setJSON(F.POSTS,doc);
    }
    assert.equal(tt.youtubePair?.channelId,b.pair.channelId);
    assert.equal(tt.youtubePair?.source,b.pair.source);
    assert.equal(sha(await F.filePart(s,name,0)),sha(original));
    const at=tt.at+1000,desk=memoryDesk(),tick=async()=>{
      await s.setJSON(F.POSTS,doc);
      return (await U.releaseTick(s,desk,at,{send:()=>assert.fail("no messaging"),fetchImpl:()=>assert.fail("no network")})).planned;
    };
    Object.assign(tt,{status:"posted",postedAt:at,verified:"pending"});
    assert.equal(await tick(),0);
    tt.verified="reported";
    assert.equal(await tick(),1);assert.equal(await tick(),0);
    const [rel]=await R.readReleases(s);
    const req={channelId:b.pair.channelId,privacy:"public",claim:"c".repeat(32)},due=Math.max(at,rel.releaseAt);
    const {job}=await U.macPoll(s,due,req);
    assert.equal(job?.sha256,sha(portrait));
    assert.equal(job.source?.sha256,original===portrait?undefined:sha(original));
    assert.equal(job.caption,tt.caption);
    if(original!==portrait)assert.equal(sha(await F.filePart(s,"short-"+name,0)),sha(portrait));
    assert.equal((await U.macPoll(s,due,{...req,claim:"d".repeat(32)})).job,null);
  }
});
test("Going out shows the same Mac publisher as Calendar without exposing the private route",async()=>{
  for(const original of [wide,portrait]){
    const {s,b,send,name,attach}=await fixture(original);
    if(original===wide)await ok(attach(portrait));
    const review=await F.calendar(s,b,now);
    assert.ok((await F.calendar(s,{...b,rev:review.rev},now,true)).applied);
    const before=await s.get(F.POSTS,{type:"json"});
    const status=async()=>{
      const view=await ok(send("posts"));
      assert.ok(view.pages.every(p=>!("studioRoute" in p)));
      assert.ok(!JSON.stringify(view).includes('"studioRoute"'));
      return view.taken.find(t=>t.id===name).lights.find(x=>x.platform==="youtube");
    };
    const yt=await status();
    assert.equal(yt.state,"waiting");
    assert.equal(yt.text,"Mac mini posts after confirmed TikTok");
    const pages=await s.get("banks/pages.json",{type:"json"});
    pages[0].studioRoute.paused=true;
    await s.setJSON("banks/pages.json",pages);
    assert.match((await status()).text,/paused/);
    assert.deepEqual(await s.get(F.POSTS,{type:"json"}),before);
  }
});
