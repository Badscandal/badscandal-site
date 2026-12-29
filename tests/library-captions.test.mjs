import {test} from "node:test";
import assert from "node:assert/strict";
import {room,NOW as now,sha,accounts} from "./library-caption-fixture.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as C from "../netlify/lib/library-captions.mjs";

// 19 Dec: paired bookings now require verifiable portrait video metadata.
import {movie} from "./clip-fixture.mjs";
const clip=movie(1080,1920);
/* 29 Dec 2026: a Codex draft is the description only (its hashtags are taken out; Luke types his own) */
const draft="That last look said it all.";
const second="The doors close on a different ending. #movieedit";
const cap = (req,caption=draft)=>({...req,caption,frames:8,provider:"codex"});
const poll={worker:"mac-mini",free:false,libraryCaptions:1};
const manual=(name,version,caption=second)=>({name,version,action:"save",caption});
const owner={name:"Fixture",owner:true};
async function ok(r) {
  const res=await r,j=await res.json();
  assert.equal(res.status,200,JSON.stringify(j).slice(0,200));
  return j;
}
async function initialize(kind="movie",consent=true,size=clip.length) {
  const env=await room(),{s,send}=env;
  const bytes=size===clip.length?clip:Buffer.alloc(size,13);
  const input={kind,size,sha256:sha(bytes),title:"This private label never goes to the model"};
  const {name,chunks}=await ok(send("posts/upload/begin",input));
  const file={name,sha256:input.sha256};
  const get=()=>C.status(s,name).then(x=>x.draft);
  for(let i=0;i<chunks;i++){
    const buf=bytes.subarray(i*P.CHUNK_BYTES,(i+1)*P.CHUNK_BYTES);
    await ok(send("posts/upload/chunk?name="+name+"&i="+i,buf));
  }
  assert.deepEqual(await C.waiting(s,now),[]);
  await ok(send("posts/upload/commit",{name,codex:consent}));
  const [request]=await C.waiting(s,now);
  return {...env,name,get,request,file,bytes};
}
test("consenting Ready upload starts one scoped request, never a post or historical backfill",async()=>{
  const {s,send,name,request}=await initialize("anime");
  assert.equal(request.category,"anime");
  assert.deepEqual(Object.keys(request).sort(),["category","chunks","name","rewrite","sha256","size","song","version","hashtags"].sort());
  assert.equal(request.hashtags,false);
  assert.equal(JSON.stringify(request).includes("private label"),false);
  assert.equal((await ok(send("posts/upload/commit",{name,claude:true}))).already,true);
  assert.deepEqual(await C.waiting(s,now),[request]);
  const list=await ok(send("posts"));
  assert.equal(list.items[0].draft.state,"pending");
  assert.equal(list.items[0].draft.version,request.version);
  assert.equal(list.canEditDrafts,true);
  assert.equal(list.libraryCaptions,true);
  assert.equal("pointer" in list.items[0].draft,false);
  assert.deepEqual(await F.waitingCaptions(s,now),[]);
  assert.equal((await s.get(F.POSTS,{type:"json"}))?.items?.length||0,0);
  assert.deepEqual((await ok(send("poll",poll,"worker"))).libraryCaptions,[request]);
  for(const beat of [{...poll,libraryCaptions:0},{...poll,worker:"other-mini"}])
    assert.equal((await ok(send("poll",beat,"worker"))).libraryCaptions,undefined);
  assert.equal((await ok(send("poll",poll,"worker",false))).libraryCaptions,undefined);
});
test("no consent, failed hash and an older upload never release personal video",async()=>{
  const {s,send,name}=await initialize("movie",false);
  await ok(send("posts/upload/commit",{name,claude:true}));
  assert.deepEqual(await C.waiting(s,now),[]);
  assert.equal((await send("posts/caption?name="+name)).status,409);
  const r=await P.beginOwn(s,{size:clip.length,sha256:sha("different"),kind:"stock-hers"},now,"Demo");
  await P.chunkOwn(s,r.name,0,clip,sha(clip),now);
  await assert.rejects(P.commitOwn(s,{name:r.name,claude:true},now,"Other"),{status:403});
  await assert.rejects(P.commitOwn(s,{name:r.name,claude:true},now,"Demo"),{code:"hash"});
  assert.deepEqual(await C.waiting(s,now),[]);
});
test("Mac part is authenticated, complete and available only for this exact pending file",async()=>{
  const {request:r,send,bytes,s}=await initialize("stock",true,P.CHUNK_BYTES+21);
  const path=(opts={})=>"captions/library/part?"+new URLSearchParams({...r,i:0,...opts});
  assert.equal((await send(path())).status,401);
  assert.equal((await send(path(),null,"worker",false)).status,404);
  for(const bad of [{version:"a".repeat(32)},{sha256:sha("different")},{name:"../post"},{i:-1},{i:"0.0"},{i:2}])
    assert.equal((await send(path(bad),null,"worker")).status,409);
  const parts=[];
  for(const i of [0,1]) {
    const res=await send(path({i}),null,"worker");
    assert.equal(res.status,200);
    const part=Buffer.from(await res.arrayBuffer());
    assert.equal(sha(part),res.headers.get("x-chunk-sha256"));parts.push(part);
  }
  assert.deepEqual(Buffer.concat(parts),bytes);
  await s.set("postpart/"+r.name+"/1",Buffer.alloc(21,8));
  assert.equal((await send(path({i:1}),null,"worker")).status,503);
  assert.equal((await send("captions/library/answer",cap(r))).status,401);
  assert.equal((await send("captions/library/answer",cap(r),"worker",false)).status,404);
});
test("an accepted reply is idempotent and revokes frame access, unsafe and late answers cannot replace it",async()=>{
  const {s,send,name,request:r,get}=await initialize("stock-hers");
  assert.equal(r.category,"stock-hers");
  for(const invalid of ["hello @owner","https://example.com","<button>","StoryBlocks","x".repeat(281),"one\ntwo\nthree","... #only"])
    assert.equal((await send("captions/library/answer",cap(r,invalid),"worker")).status,400);
  for(const frames of [0,9,"8",true])assert.equal((await send("captions/library/answer",{...cap(r),frames},"worker")).status,400);
  const valid=cap(r);
  for(const patch of [{version:"0".repeat(32)},{sha256:sha("replaced")}])
    assert.equal((await send("captions/library/answer",{...valid,...patch},"worker")).status,409);
  const result=await ok(send("captions/library/answer",valid,"worker"));
  assert.ok(result.ok);
  assert.equal((await ok(send("captions/library/answer",valid,"worker"))).already,true);
  assert.deepEqual(await C.waiting(s,now),[]);
  await assert.rejects(C.part(s,{...r,i:0}),{status:409});
  const d=await get();
  assert.equal(d.by,"Codex");assert.equal(d.text,draft);assert.equal(d.frames,8);assert.equal(d.state,"ready");
  assert.equal((await send("posts/caption",manual(name,d.version),"owner",true,"https://wrong.test")).status,403);
  await assert.rejects(C.update(s,manual(name,d.version),now,{name:"Stranger"}),{status:403});
  const edit=await ok(send("posts/caption",manual(name,d.version)));
  assert.equal(edit.draft.source,"manual");assert.equal(edit.draft.text,second);
  await assert.rejects(C.answer(s,valid,now+1),{status:409});
  await assert.rejects(C.update(s,manual(name,d.version),now,owner),{status:409});
  const undo=await ok(send("posts/caption",{name,version:edit.draft.version,action:"undo"}));
  assert.equal(undo.draft.text,draft);assert.equal(undo.draft.source,"codex");
});
test("rewrite keeps Undo even on failure, manual typing wins over any pending reply",async()=>{
  const {s,send,get,name,request:r}=await initialize();
  await C.answer(s,cap(r),now);
  async function act(action) {return (await ok(send("posts/caption",{name,version:(await get()).version,action}))).draft;}
  const rewrite=await act("rewrite");
  assert.ok(rewrite.undo);
  const [next]=await C.waiting(s,now);
  assert.ok(next.rewrite);
  await assert.rejects(C.answer(s,cap(next),now),{status:400});
  await C.answer(s,{...next,error:"codex"},now);
  assert.match((await get()).reason,/Codex/);
  assert.equal((await act("undo")).text,draft);
  const pending=await act("rewrite");
  const [late]=await C.waiting(s,now);
  const edit=await ok(send("posts/caption",manual(name,pending.version)));
  assert.equal(edit.draft.text,second);
  await assert.rejects(C.answer(s,cap(late,"Overwritten"),now),{status:409});
  assert.equal((await get()).text,second);
  assert.deepEqual(await C.waiting(s,now),[]);
});
test("reserve, deletion and incomplete older files cannot receive a late response",async()=>{
  for(const state of ["taken","confirming","deleted","uploading"]) {
    const {s,name,request:r}=await initialize();
    const k="post/"+name+".json", old=await s.get(k,{type:"json"});
    if(state==="deleted")await s.delete(k);else await s.setJSON(k,{...old,state});
    assert.deepEqual(await C.waiting(s,now),[]);
    await assert.rejects(C.answer(s,cap(r),now),{status:409});
    await assert.rejects(C.part(s,{...r,i:0}),{status:409});
  }
});
for(const op of ["auto","calendar","now"])test(op+" freezes the reviewed caption on both bookings and refuses a stale draft",async()=>{
  const {s,name,request:r,get}=await initialize();
  const b={name,accounts,captionVersion:r.version,...(op==="now"?{now:true}:{})};
  await assert.rejects(F.autopost(s,b,now),{status:409});
  await C.answer(s,cap(r),now);
  const d=await get();
  const c={op:"add",edit:name,accounts,day:"2026-12-10",captionVersion:d.version};
  const old=await F.calendar(s,c,now);
  assert.ok(old.ok,JSON.stringify(old));
  const edit=await C.update(s,manual(name,d.version),now,owner);
  const version=edit.draft.version;
  assert.equal((await F.calendar(s,{...c,rev:old.rev},now,true)).applied||false,false);
  await assert.rejects(F.autopost(s,{...b,captionVersion:d.version},now),{status:409});
  assert.equal((await s.get(F.POSTS,{type:"json"}))?.items?.length||0,0);
  if(op==="calendar"){
    const q={...c,captionVersion:version},plan=await F.calendar(s,q,now);
    assert.ok(plan.ok);
    assert.equal((await F.calendar(s,{...q,rev:plan.rev},now,true)).applied,true);
  }else await F.autopost(s,{...b,by:"Tester",captionVersion:version},now,{});
  const rows=(await s.get(F.POSTS,{type:"json"})).items;
  assert.equal(rows.length,2);
  assert.ok(rows.every(x=>x.caption===second && x.captionBy===owner.name && x.captionVersion===version && x.status==="scheduled"));
  assert.deepEqual(await F.waitingCaptions(s,now),[]);
  await assert.rejects(C.update(s,manual(name,version,"New"),now,owner),{status:409});
  await assert.rejects(F.captionAnswer(s,{item:rows[0].id,caption:"Late"},now),{status:409});
});

test("a person typing during the exact pending request gets one-click Save and Undo without overwriting another person", async()=>{
  for(const payload of [{caption:draft,frames:8},{error:"claude"}]) {
    const {s,name,request:r,get}=await initialize();
    await C.answer(s,{...r,...payload},now);
    await assert.rejects(C.update(s,{name,action:"rewrite",version:r.version},now,owner),{code:"changed"});
    const written=(await C.update(s,manual(name,r.version),now,owner)).draft;
    assert.equal(written.text,second);
    await assert.rejects(C.update(s,manual(name,r.version,"Someone else"),now,owner),{code:"changed"});
    assert.equal((await get()).text,second);
    assert.equal(written.undo,!!payload.caption);
    if(written.undo){
      await C.update(s,{name,action:"undo",version:written.version},now,owner);
      assert.equal((await get()).text,draft);
      await assert.rejects(C.update(s,manual(name,r.version),now,owner),{code:"changed"});
    }
  }
});
test("a backlog of uncommitted requests cannot hide later uploads",async()=>{
  const {s,request:r}=await initialize();
  for(let i=1;i<=38;i++)await s.setJSON("library-drafts/0"+String(i).padStart(3,"0")+".json",{...r,at:now,version:"e".repeat(32)});
  const delivered=[];
  for(let i=0;i<3;i++)delivered.push(...await C.waiting(s,now+i*30000));
  assert.ok(delivered.some(d=>d.version===r.version));
});

test("Codex drafts respect Studio input restrictions while personal wording gets an advisory",async()=>{
  const {send,name,request:r,get}=await initialize("movie");
  for(const chars of ["❤️","🔥🔥","🌙\ufe0f","🌙🔥","🥺","🧑‍🎨","😏\ufe0f","\u200d","✨\ufe0e"])
    assert.equal((await send("captions/library/answer",cap(r,"That last look "+chars),"worker")).status,400);
  await ok(send("captions/library/answer",cap(r,"That last look 🌙"),"worker"));
  const d=await get();
  assert.equal(d.studioCheck,undefined);
  const own="That last look ❤️";
  const {draft}=await ok(send("posts/caption",manual(name,d.version,own)));
  assert.equal(draft.text,own);
  assert.equal(draft.studioCheck,true);
  assert.equal((await ok(send("posts/caption",{name,version:draft.version,action:"undo"}))).draft.studioCheck,undefined);
});
test("concurrent starts of one finished video share one upload, one draft and one Ready item",async()=>{
  const {s}=await room();
  const b={size:clip.length,sha256:sha(clip),kind:"movie"};
  const starts=await Promise.all(Array.from({length:6},(_,i)=>P.beginOwn(s,b,now+i,"Fixture")));
  const keys=new Set(starts.map(r=>r.name));
  assert.equal(keys.size,1);
  const {name}=starts[0];
  await P.chunkOwn(s,name,0,clip,sha(clip),now,"Fixture");
  await Promise.all(starts.map(x=>P.commitOwn(s,{name:x.name,claude:true,revision:x.revision||0},now+100,"Fixture")));
  assert.equal((await C.waiting(s,now+101)).length,1);
  assert.equal((await s.list({prefix:"post/"})).blobs.length,1);
  await assert.rejects(P.beginOwn(s,b,now+500,"Fixture"),{code:"exists"});
});
test("another login cannot take over an upload or make a second one while it is pending",async()=>{
  const {s}=await room();
  const input={size:clip.length,sha256:sha(clip),kind:"movie"};
  const {name}=await P.beginOwn(s,input,now,"Fixture");
  await assert.rejects(P.beginOwn(s,input,now+200,"Someone"),{status:409});
  await assert.rejects(P.chunkOwn(s,name,0,clip,sha(clip),now,"Someone"),{status:403});
  await P.chunkOwn(s,name,0,clip,sha(clip),now,"Fixture");
  await assert.rejects(P.commitOwn(s,{name},now,"Someone"),{status:403});
  assert.equal((await P.commitOwn(s,{name,claude:true},now,"Fixture")).state,"ready");
});
test("expiry rechecks an in-flight commit before removing any pieces",async()=>{
  const {s}=await room();
  const input={size:clip.length,sha256:sha(clip),kind:"movie"};
  const {name}=await P.beginOwn(s,input,now,"Fixture");
  await P.chunkOwn(s,name,0,clip,sha(clip),now,"Fixture");
  const original=s.get.bind(s);
  let ran=false;
  s.get=async function(k,...a){
    const value=await original(k,...a);
    if(k==="post/"+name+".json"&&!ran){
      ran=true;
      await P.commitOwn(s,{name,claude:true},now+P.OWN_STALE_MS-1,"Fixture");
    }
    return value;
  };
  await P.beginOwn(s,{...input,sha256:sha("other")},now+P.OWN_STALE_MS+1,"Fixture");
  assert(ran);
  const [draft]=await C.waiting(s,now+P.OWN_STALE_MS+3);
  assert.equal(draft?.name,name);
  assert.equal(sha((await C.part(s,{...draft,i:0})).bytes),sha(clip));
});
test("a changed upload cannot be committed by the original tab with its old default revision",async()=>{
  const {s}=await room();
  const b={size:clip.length,sha256:sha(clip),kind:"anime"};
  const a=await P.beginOwn(s,b,now,"Fixture");
  await P.chunkOwn(s,a.name,0,clip,sha(clip),now,"Fixture");
  const x=await P.beginOwn(s,{...b,kind:"stock-hers"},now+14,"Fixture");
  assert.equal(x.name,a.name);assert.equal(x.revision,1);
  await assert.rejects(P.commitOwn(s,{name:a.name,claude:true},now+18,"Fixture"),{code:"changed"});
  assert.deepEqual(await C.waiting(s,now+18),[]);
  await P.commitOwn(s,{name:a.name,claude:true,revision:x.revision},now+21,"Fixture");
  const [cap]=await C.waiting(s,now+25);
  assert.equal(cap.category,"stock-hers");
});
test("a removed upload stays removed after an immediate new upload of the file",async()=>{
  const {s,name,request}=await initialize();
  await P.remove(s,{name},now+1,"Fixture");
  const upload=await P.beginOwn(s,{kind:"anime",size:clip.length,sha256:sha(clip)},now+2,"Fixture");
  assert.notEqual(upload.name,name);
  assert.equal(await s.get("post/"+name+".json",{type:"json"}),null);
  await assert.rejects(C.answer(s,cap(request),now+3),{status:409});
  assert.deepEqual(await C.waiting(s,now+4),[]);
});
test("a failed Library read stops a new upload and a second part cannot change the confirmed bytes",async()=>{
  const {s}=await room();
  const input={kind:"movie",size:clip.length,sha256:sha(clip)};
  const {name}=await P.beginOwn(s,input,now,"Fixture");
  const read=s.get.bind(s);
  s.get=async(k,...a)=>{if(k==="post/"+name+".json")throw Error("offline");return read(k,...a);};
  await assert.rejects(P.beginOwn(s,input,now+2,"Fixture"),/offline/);
  s.get=read;
  await P.chunkOwn(s,name,0,clip,sha(clip),now+3,"Fixture");
  const wrong=Buffer.alloc(clip.length);
  await assert.rejects(P.chunkOwn(s,name,0,wrong,sha(wrong),now+4,"Fixture"),{status:409});
  await P.commitOwn(s,{name,claude:true},now+5,"Fixture");
  const [d]=await C.waiting(s,now+7);
  assert.equal(sha((await C.part(s,{...d,i:0})).bytes),sha(clip));
});

async function pairedCalendar(kind="movie"){
  const {s,name,request,get,send,people}=await initialize(kind);
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  /* 26 Dec 2026: no YouTube API; the channel isn't on a phone yet, so its Short holds */
  const pair={page:pg.id,handle:"example_shorts",source:accounts[0]};
  const family=kind.startsWith("stock")?"stock":kind;
  Object.assign(pg,{family,styles:[family],locked:[family]});
  pg.youtube=pair.handle;
  await s.setJSON("banks/pages.json",[pg]);
  await C.answer(s,cap(request),now);
  // 19 Dec: New post includes both phone destinations for Movie and Anime.
  const c={op:"add",edit:name,accounts:[...accounts],day:"2026-12-10",time:"19:35",pair,captionVersion:(await get()).version};
  return {s,c,send,people};
}

test("Calendar upload pins one TikTok first, one YouTube follower, the selected minute and Codex draft",async()=>{
  const {s,c}=await pairedCalendar();
  const preview=await F.calendar(s,c,now);
  assert.ok(preview.ok,JSON.stringify(preview));
  assert.equal(preview.changes.length,2);
  assert.equal(preview.changes[0].to.at,c.time);
  assert.deepEqual(preview.youtube.map(y=>y.handle),[c.pair.handle]);
  const apply={...c,rev:preview.rev};
  assert.ok((await F.calendar(s,apply,now+1000,true)).applied);
  assert.ok(!(await F.calendar(s,apply,now+2000,true)).applied);
  const rows=(await s.get(F.POSTS,{type:"json"})).items;
  assert.deepEqual(rows.map(x=>[x.platform,x.caption,x.captionSource,x.status]),[["tiktok",draft,"codex","scheduled"],["instagram",draft,"codex","scheduled"]]);
  assert.equal((await s.get("post/"+c.edit+".json",{type:"json"})).taken.platforms.includes("youtube"),true);
});
test("A changed group or an invalid time cannot consume a Calendar upload",async()=>{
  const {s,c}=await pairedCalendar();
  const preview=await F.calendar(s,c,now);
  assert.ok(preview.ok,JSON.stringify(preview));
  for(const delta of [{time:"25:30"},{time:"02:31"},{accounts:[accounts[1]]},{pair:{...c.pair,handle:"different"}},
      {pair:{...c.pair,source:accounts[1]}}]){
    assert.equal((await F.calendar(s,{...c,...delta},now)).ok,false,JSON.stringify(delta));
  }
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  await s.setJSON("banks/pages.json",[{...pg,youtube:"renamed_shorts"}]);
  assert.ok(!(await F.calendar(s,{...c,rev:preview.rev},now+1000,true)).applied);
  assert.equal((await s.get("post/"+c.edit+".json",{type:"json"})).state,"ready");
});
test("Calendar permission allows one paired booking of the signed-in uploader's video only",async()=>{
  const {s,send,people}=await room();
  const {USERS_KEY}=await import("../netlify/lib/people.mjs");
  const a={id:"u0000000001",name:"Test Editor",role:"admin",hash:"fixture",pv:1};
  const b={...a,id:"u0000000002",name:"Test Editor Two"};
  const allow=async allowed=>people.setJSON(USERS_KEY,{users:[{...a,scheduleOwn:allowed},{...b,scheduleOwn:true}]});
  await allow(true);
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  const pair={page:pg.id,handle:"test_shorts",source:accounts[0]};
  pg.youtube=pair.handle;
  await s.setJSON("banks/pages.json",[pg]);
  const overview=await ok(send("farm/overview",null,a));
  assert.equal(overview.canScheduleOwn,true);
  assert.equal(overview.canManageYoutube,false);
  assert.equal((await send("operators/control",{},a)).status,403);
  const input={kind:"movie",size:clip.length,sha256:sha(clip),title:"Test clip",by:b.name};
  const {name}=await ok(send("posts/upload/begin",input,a));
  await ok(send("posts/upload/chunk?name="+name+"&i=0",clip,a));
  await ok(send("posts/upload/commit",{name,claude:true},a));
  const [request]=await C.waiting(s,now);
  await C.answer(s,cap(request),now);
  // 19 Dec: New post includes both phone destinations for Movie and Anime.
  const c={op:"add",edit:name,accounts:[...accounts],day:"2026-12-10",time:"19:35",pair,
    captionVersion:(await C.status(s,name)).draft.version};
  const plan="calendar/plan",apply="calendar/apply";
  const own=(await ok(send("posts",null,a))).items.find(x=>x.id===name);
  assert.equal(own.canResumeBooking,true);
  assert.equal(own.uploaderId,undefined);
  assert.equal((await ok(send("posts",null,b))).items.find(x=>x.id===name).canResumeBooking,undefined);
  const preview=await ok(send(plan,c,a));
  assert.ok(preview.ok,JSON.stringify(preview));
  const body={...c,rev:preview.rev};
  for(const path of [plan,apply]){
    for(const delta of [{op:"move"},{op:"swap"},{op:"replace"},{op:"batch"},{op:"add",out:"@day",then:"auto"},
        {out:"other",then:"auto"},{pair:undefined},{pair:null},{by:b.name},{owner:true}]){
      assert.equal((await send(path,{...body,...delta},a)).status,403);
    }
    assert.equal((await send(path,body,b)).status,403);
    assert.equal((await send(path,body,"anonymous")).status,401);
  }
  await allow(false);
  assert.equal((await send(apply,body,a)).status,403);
  assert.equal((await send(plan,c,a)).status,403);
  assert.equal((await s.get(F.POSTS,{type:"json"}))?.items?.length||0,0);
  await allow(true);
  const result=await ok(send(apply,body,a));
  assert.equal(result.applied,true);
  const duplicate=await send(apply,body,a);
  assert.equal(duplicate.status,400);
  assert.equal((await duplicate.json()).refusal.code,"gone");
  const rows=(await s.get(F.POSTS,{type:"json"})).items;
  assert.deepEqual(rows.map(p=>p.account),accounts);
  assert.ok(rows[1].at>rows[0].at && !rows[1].youtubePair);
  assert.equal(rows[0].at,Date.parse(c.day+"T19:35:00Z"));
  assert.ok(!rows[0].youtubePair);
  const next=movie(720,1280);
  const fresh=await ok(send("posts/upload/begin",{...input,size:next.length,sha256:sha(next)},a));
  await ok(send("posts/upload/chunk?name="+fresh.name+"&i=0",next,a));
  await ok(send("posts/upload/commit",{name:fresh.name,claude:true},a));
  await C.answer(s,cap((await C.waiting(s,now))[0]),now);
  const conflict=await ok(send(plan,{...c,edit:fresh.name,captionVersion:(await C.status(s,fresh.name)).draft.version},a));
  assert.equal(conflict.refusal.code,"occupied");
  assert.deepEqual(conflict.displaced,[]);
  assert.deepEqual((await s.get(F.POSTS,{type:"json"})).items,rows);
});

test("Journal, Movie and Anime each require the right Instagram and hold YouTube for a phone",async()=>{
  for(const kind of ["stock-hers","stock","movie","anime"]){
    const {s,c}=await pairedCalendar(kind);
    const combined={...c,accounts:[...accounts],...(kind==="stock-hers"?{photoConsent:true}:{})};
    if(kind==="stock-hers")assert.equal((await F.calendar(s,{...combined,photoConsent:false},now)).ok,false);
    const partial=await F.calendar(s,{...combined,accounts:[accounts[0]]},now);
    assert.equal(partial.ok,false,"Instagram cannot be silently dropped");
    const plan=await F.calendar(s,combined,now);
    assert.ok(plan.ok,JSON.stringify(plan));
    assert.equal(plan.changes.length,2);
    assert.deepEqual(plan.youtube.map(y=>y.handle),[c.pair.handle]);
    const [pg]=await s.get("banks/pages.json",{type:"json"});
    await s.setJSON("banks/pages.json",[{...pg,instagram:"another_demo"}]);
    const commit={...combined,rev:plan.rev};
    assert.ok(!(await F.calendar(s,commit,now+1000,true)).applied);
    assert.equal((await s.get("post/"+c.edit+".json",{type:"json"})).state,"ready");
    await s.setJSON("banks/pages.json",[pg]);
    assert.ok((await F.calendar(s,commit,now+2000,true)).applied);
    assert.ok(!(await F.calendar(s,commit,now+3000,true)).applied);
    const rows=(await s.get(F.POSTS,{type:"json"})).items;
    assert.equal(rows.length,2);
    const [tt,ig]=rows.slice().sort((a,b)=>a.at-b.at);
    assert.deepEqual([tt.account,ig.account],accounts);
    assert.ok(tt.at<ig.at);
    assert.ok(!tt.youtubePair && !ig.youtubePair);
    assert.equal(tt.caption,ig.caption);
    assert.deepEqual((await s.get("post/"+c.edit+".json",{type:"json"})).taken.platforms.slice().sort(),["instagram","tiktok","youtube"]);
  }
});

test("A phone that stops posting between Calendar review and confirmation leaves the whole edit in Ready",async()=>{
  for(const kind of ["anime","movie"]){
    const {s,c}=await pairedCalendar(kind);
    const plan=await F.calendar(s,c,now);
    assert.ok(plan.ok,JSON.stringify(plan));
    const key=F.STATE,state=await s.get(key,{type:"json"});
    for(const id of accounts){
      const changed=structuredClone(state);
      changed.accounts[id].status="warming";
      await s.setJSON(key,changed);
      const result=await F.calendar(s,{...c,rev:plan.rev},now+1000,true);
      assert.ok(!result.applied);
      assert.equal(result.refusal.code,"pair");
      assert.equal((await s.get("post/"+c.edit+".json",{type:"json"})).state,"ready");
      assert.equal((await s.get(F.POSTS,{type:"json"}))?.items?.length||0,0);
    }
  }
});

const slotQuery=(c,kind="movie")=>({day:c.day,accounts:c.accounts,pair:c.pair,kind});
test("Calendar openings are private, read-only and bound to the exact group before uploading",async()=>{
  const {s,c,send,people}=await pairedCalendar(),body=slotQuery(c);
  const a={id:"u0000000001",name:"Editor",role:"admin",hash:"fixture",pv:1};
  const slots=(b,who)=>send("calendar/slots",b,who);
  await people.setJSON("auth/users.json",{users:[a]});
  assert.equal((await slots(body,a)).status,403);
  await people.setJSON("auth/users.json",{users:[{...a,scheduleOwn:true}]});
  const result=await ok(slots(body,a));
  assert.deepEqual(result,await ok(slots(body)));
  assert.deepEqual(Object.keys(result).sort(),["day","reason","requested","times"]);
  assert.deepEqual(result.times[0],["08:00","08:30"]);
  assert.deepEqual(result.times.at(-1),["23:00","23:30"]);
  assert.equal(JSON.stringify(result).includes("fixture"),false);
  for(const delta of [{accounts:[accounts[0]]},{kind:"anime"},{day:"2026-02-31"},{day:"2025-01-02"},
    {pair:{...c.pair,source:accounts[1]}},{pair:null}]){
    assert.ok((await slots({...body,...delta},a)).status>=400);
  }
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  await s.setJSON("banks/pages.json",[{...pg,youtube:"renamed_shorts"}]);
  assert.equal((await slots(body)).status,409,"the group changed");
  assert.equal((await s.get("post/"+c.edit+".json",{type:"json"})).state,"ready");
  assert.equal((await s.get(F.POSTS,{type:"json"}))?.items?.length||0,0);
});
test("Calendar openings isolate phones and fit the second app even with several accounts per phone",async()=>{
  const {s,c,send}=await pairedCalendar();
  const settings=await s.get(F.SETTINGS,{type:"json"}),tt=settings.accounts.find(a=>a.id===accounts[0]);
  const extra=["first","second","third"].map((handle,i)=>({...tt,id:"tiktok:"+handle,handle,phone:i===0?"elsewhere":tt.phone}));
  settings.accounts.push(...extra);
  await s.setJSON(F.SETTINGS,settings);
  const row=(i,at,status="scheduled")=>({id:"row"+i,edit:"other"+i+".mp4",account:extra[i].id,day:c.day,status,at:F.zonedMs(c.day,at,settings.timezone)});
  await s.setJSON(F.POSTS,{items:[row(0,"08:00"),row(1,"10:00"),row(2,"20:00","cancelled")]});
  await s.setJSON(F.STORIES,{items:[row(2,"12:00")]});
  const result=await ok(send("calendar/slots",slotQuery(c)));
  const byTime=new Map(result.times);
  assert.equal(byTime.get("08:00"),"08:30");
  assert.equal(byTime.get("09:01"),"10:30");
  assert.equal(byTime.get("10:30"),"11:00");
  assert.equal(byTime.get("11:00"),"12:30");
  assert.equal(byTime.get("20:00"),"20:30");
  for(const time of ["09:31","10:29","12:00","16:35","23:01"]){
    assert.equal(byTime.has(time),false);
    const plan=await F.calendar(s,{...c,time},now);
    assert.equal(plan.ok,false);
    assert.deepEqual(plan.availability,result);
  }
  for(const [time,ig] of result.times.filter((_,i)=>i%85===0)){
    const plan=await F.calendar(s,{...c,time},now);
    assert.deepEqual(plan.changes.map(x=>x.to.at),[time,ig]);
  }
});
/* 28 Dec 2026 (Luke: "i don't get told theres a limit, that it gives reccomendations"): no pace and no daily limit: the
   asked day always has its times; a day that already has posts says so and suggests the next day with none */
test("Calendar openings never refuse for the pace or a daily limit; a busy day suggests a free one; no booking moves",async()=>{
  const {s,c,send}=await pairedCalendar("anime");
  const cfg=await s.get(F.SETTINGS,{type:"json"});
  accounts.forEach(id=>cfg.accounts.find(a=>a.id===id).posting=F.cleanPosting({on:true,posts:1,everyDays:7}));
  await s.setJSON(F.SETTINGS,cfg);
  const rows=day=>accounts.map((account,i)=>({id:"other"+i,account,edit:"prior.mp4",status:"scheduled",day,at:F.zonedMs(day,"09:0"+i,cfg.timezone)}));
  const open=()=>ok(send("calendar/slots",slotQuery(c,"anime")));
  await s.setJSON(F.POSTS,{items:rows("2026-12-08")});
  const free=await open();
  assert.equal(free.day,c.day,"a once-a-week setting no longer pushes the day");
  assert.equal(free.reason,"");assert.equal(free.advice,undefined);
  await s.setJSON(F.POSTS,{items:rows(c.day)});
  const busy=await open();
  assert.equal(busy.day,c.day,"the day with posts still has its times");
  assert.ok(busy.times.length>0);
  assert.match(busy.advice,/already has 1 post that day/);
  assert.equal(busy.freeDay,F.addDays(c.day,1));
  assert.deepEqual(busy.sameDay.map(x=>x.posts),accounts.map(()=>1));
  const plan=await F.calendar(s,{...c,time:undefined},now);
  assert.equal(plan.ok,true,JSON.stringify(plan));
  assert.deepEqual((await s.get(F.POSTS,{type:"json"})).items,rows(c.day),"a preview moves nothing");
});
test("Calendar openings respect lead time, Irish summer time and a closing window with no room for Instagram",async()=>{
  const {s,c,send}=await pairedCalendar();
  const cfg=await s.get(F.SETTINGS,{type:"json"});
  cfg.windows=[["21:00","21:44"]];
  await s.setJSON(F.SETTINGS,cfg);
  const day="2026-12-08";
  const request={...slotQuery(c),day};
  const later=await ok(send("calendar/slots",request));
  assert.equal(later.day,"2026-12-09");
  assert.match(later.reason,/30 minutes/);
  cfg.windows=[["21:00","21:45"]];
  await s.setJSON(F.SETTINGS,cfg);
  // 28 Dec 2026 (HQ audit): a time is offered from 25 minutes on (booked from 15), so 21:15 is no longer offered at 21:00
  assert.equal((await ok(send("calendar/slots",request))).day,"2026-12-09");
  cfg.windows=[["21:00","21:55"]];
  await s.setJSON(F.SETTINGS,cfg);
  const today=await ok(send("calendar/slots",request));
  assert.equal(today.day,day);
  assert.deepEqual(today.times,[["21:25","21:55"]]);
  assert.equal((await F.calendar(s,{...c,day,time:"21:15"},now)).ok,true,"a typed time 15 minutes ahead is still booked");
  assert.equal((await F.calendar(s,{...c,day,time:"21:25"},now+9*60000)).ok,true,"the first offered time is still good after 9 minutes on the review");
  assert.equal((await F.calendar(s,{...c,day,time:"21:25"},now+11*60000)).ok,false);
  const summer={...request,day:"2027-07-12"};
  const result=await ok(send("calendar/slots",summer));
  assert.deepEqual(result.times[0],["21:00","21:30"]);
  assert.deepEqual((await F.calendar(s,{...c,day:summer.day,time:"21:00"},now)).changes.map(p=>p.to.at),result.times[0]);
  cfg.windows=[["21:00","21:29"]];
  await s.setJSON(F.SETTINGS,cfg);
  const none=await ok(send("calendar/slots",request));
  assert.equal(none.day,"");
  assert.deepEqual(none.times,[]);
});

test("Only a Codex receipt gets Codex credit, and legacy answers keep the original author",async()=>{
  const {s,request,get}=await initialize("anime");
  await assert.rejects(C.answer(s,{...cap(request),provider:"unknown"},now),{status:400});
  assert.equal((await get()).state,"pending");
  await C.answer(s,{...request,caption:draft,frames:6},now);
  const old=await get();
  assert.equal(old.by,"Claude");
  assert.equal(old.source,"claude");
  assert.equal(old.text,draft);
});
test("Codex drafting still needs consent from the person who uploaded the video",async()=>{
  const {s,name}=await initialize("movie",false);
  assert.deepEqual(await C.waiting(s,now),[]);
  await assert.rejects(P.commitOwn(s,{name,codex:true},now,"Other"),{status:403});
});
test("a draft that is only hashtags is a failed draft, not a refusal the worker would repeat (29 Dec 2026)",async()=>{
  const {s,send,request:r,get}=await initialize("stock-hers");
  assert.ok((await (await send("captions/library/answer",cap(r,"#only #tags"),"worker")).json()).ok);
  const d=await get();
  assert.equal(d.state,"error");
  assert.match(d.reason,/only hashtags/);
  assert.deepEqual(await C.waiting(s,now),[]);
});
