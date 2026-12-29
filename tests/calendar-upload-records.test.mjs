// Real upload/caption routes against the in-memory fixture only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { room, NOW, sha, accounts } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";
import { CHUNK_BYTES, OWN_STALE_MS, chunk, hideTransfer, listPosts, remove } from "../netlify/lib/posts.mjs";
import { waiting } from "../netlify/lib/library-captions.mjs";

const bytes = movie(720,1280);
const poster = "data:image/jpeg;base64,"+Buffer.alloc(120,7).toString("base64");
const planner = {
  shelf:"draft", voice:"first", batch:"example-run_1", order:7,
  group:"movie|pgexample|tiktok:demo|phone|demo-shorts|youtube:demo-shorts|instagram:demo",
  mode:"pace", pace:2, spread:true, day:"2026-12-10", time:"", end:"",
  pinDay:"2026-12-11", pinTime:"12:15", ig:true,
};
const input = (data=bytes, settings=planner) => ({
  kind:"movie", size:data.length, sha256:sha(data), poster, title:"Example title", planner:settings,
});
const poll = {worker:"mac-mini",free:false,libraryCaptions:1};
const answer = (request, index=0) => ({...request, caption:(request.voice==="first"?"My":"The")+" example caption "+index+" #scene #edit", frames:6, provider:"codex"});
/* 29 Dec 2026: Codex writes the description only; any hashtags it still sends are taken out */
const described = (request, index=0) => answer(request,index).caption.replace(/ #scene #edit$/,"");
async function ok(p) {
  const res=await p, body=await res.json();
  assert.equal(res.status,200,JSON.stringify(body).slice(0,200));
  return body;
}
async function upload(send, data=bytes, who="owner", options=input(data)) {
  const begin=await ok(send("posts/upload/begin",options,who));
  for(let i=0;i<begin.chunks;i++){
    const piece=data.subarray(i*begin.chunk,(i+1)*begin.chunk);
    await ok(send("posts/upload/chunk?name="+begin.name+"&i="+i,piece,who));
  }
  const result=await ok(send("posts/upload/commit",{name:begin.name,revision:begin.revision,calendar:true,codex:true},who));
  assert.deepEqual(result.planner,begin.planner);
  return result.name;
}
const save = (name,version,patch) => ({name,version,planner:patch});
const deletion = it => ({name:it.id,version:it.planner.version,captionVersion:it.draft.version,files:it.draftFiles});
const removeDraft = "posts/upload/delete";

test("Deleting one uploaded draft retires its files and pending caption while allowing a fresh upload",async()=>{
  const {s,send}=await room();
  const name=await upload(send);
  const other=await upload(send,movie(720,1280,false,12,true,2));
  const job=(await waiting(s,NOW)).find(j=>j.name===name);
  const {items}=await ok(send("posts"));
  const request=deletion(items.find(it=>it.id===name));
  assert.deepEqual(await ok(send(removeDraft,request)),{ok:true,name});
  assert.deepEqual((await ok(send("posts"))).items,items.filter(it=>it.id===other));
  assert.deepEqual((await waiting(s,NOW)).map(j=>j.name),[other]);
  assert.equal((await s.list({prefix:"library-drafts/"})).blobs.length,1);
  assert.equal(await s.get("post/"+name+".json"),null);
  assert.ok(await s.get("postgone/"+name+".json"));
  assert.deepEqual((await s.list({prefix:"postpart/"+name+"/"})).blobs,[]);
  for (const suffix of ["poster","preview"]) assert.equal((await send("posts/"+name+"/"+suffix)).status,404);
  assert.equal((await send("captions/library/answer",answer(job),"worker")).status,409);
  const replacement=await upload(send);
  assert.notEqual(replacement,name);
  assert.equal((await send(removeDraft,request)).status,409);
  assert.equal((await send("posts/"+replacement+"/preview")).status,200);
  assert.equal((await ok(send("posts"))).items.length,2);
});

test("An interrupted draft cleanup leaves no playable copy and the next upload finishes deletion",async()=>{
  const {s,send}=await room();
  const name=await upload(send);
  const request=deletion((await ok(send("posts"))).items[0]);
  const key="post/"+name+".json", piece="postpart/"+name+"/0";
  const drop=s.delete.bind(s);
  s.delete=async k=>{ if(k===piece)throw Error("Offline"); return drop(k); };
  assert.deepEqual(await ok(send(removeDraft,request)),{ok:true,name,cleanupPending:true});
  const record=await s.get(key,{type:"json"});
  assert.equal(record.state,"expired");
  for (const field of ["planner","poster","title","libraryCaption"]) assert.equal(record[field],undefined);
  assert.deepEqual((await ok(send("posts"))).items,[]);
  assert.equal((await send("posts/"+name+"/preview")).status,404);
  assert.equal((await send("posts/upload/begin",input())).status,409);
  const other=await upload(send,movie(720,1280,false,12,true,2));
  s.delete=drop;
  assert.notEqual(await upload(send),name);
  assert.equal(await s.get(piece),null);
  assert.equal(await s.get(key),null);
  assert.equal((await send("posts/"+other+"/preview")).status,200);
});

test("A late original retry or Short chunk cannot put bytes back under a deleted draft",async()=>{
  for (const short of [false,true]) {
    const {s,send}=await room();
    const original=movie(1920,1080);
    const {name,revision}=await ok(send("posts/upload/begin",input(original)));
    const chunk="posts/upload/chunk?name="+name+"&i=0";
    const commit=async()=>{
      await ok(send(chunk,original));
      await ok(send("posts/upload/commit",{name,revision,calendar:true,codex:true}));
    };
    if (short) {
      await commit();
      await ok(send("posts/upload/short/begin",{name,size:bytes.length,sha256:sha(bytes)}));
    }
    const write=s.set.bind(s);
    s.set=async(k,v,o)=>{
      s.set=write;
      if (!short) await commit();
      await ok(send(removeDraft,deletion((await ok(send("posts"))).items[0])));
      return write(k,v,o);
    };
    const res=short ? await send("posts/upload/short/chunk?name="+name+"&i=0&sha256="+sha(bytes),bytes) :
      await send(chunk,original);
    assert.equal(res.status,409);
    assert.ok(await s.get("postgone/"+name+".json"));
    assert.deepEqual((await s.list({prefix:"postpart/"+name+"/"})).blobs,[]);
  }
});

test("A draft deletion requires the current caption, planner and exact files, including its Short",async()=>{
  const {s,send}=await room();
  const name=await upload(send,movie(1920,1080));
  const current=async()=>deletion((await ok(send("posts"))).items[0]);
  const initial=await current();
  for(const patch of [{name:"../post"},{version:null},{captionVersion:""},{files:undefined}])
    assert.equal((await send(removeDraft,{...initial,...patch})).status,400);
  await ok(send("posts/caption",{name,version:initial.captionVersion,action:"save",caption:"My saved edit"}));
  assert.equal((await send(removeDraft,initial)).status,409);
  const draft=await current();
  await ok(send("posts/planner",save(name,draft.version,{shelf:"ready"})));
  assert.equal((await send(removeDraft,draft)).status,409);
  const ready=await current();
  assert.equal((await send(removeDraft,ready)).status,409);
  await ok(send("posts/planner",save(name,ready.version,{shelf:"draft"})));
  const original=await current(), short="posts/upload/short/", info={name,size:bytes.length,sha256:sha(bytes)};
  await ok(send(short+"begin",info));
  await ok(send(short+"chunk?name="+name+"&i=0&sha256="+info.sha256,bytes));
  await ok(send(short+"commit",info));
  assert.equal((await send(removeDraft,original)).status,409);
  const prefix="postpart/"+name+"/";
  assert.equal((await s.list({prefix})).blobs.length,2);
  assert.equal(await s.get("postgone/"+name+".json"),null);
  await ok(send(removeDraft,await current()));
  assert.deepEqual((await s.list({prefix})).blobs,[]);
  assert.deepEqual((await ok(send("posts"))).items,[]);
});

test("A booking or changed draft winning a conditional write keeps its video and leaves no deletion marker",async()=>{
  for(const change of ["book","edit","reference"]) {
    const {s,send}=await room();
    const name=await upload(send), key="post/"+name+".json";
    const request=deletion((await ok(send("posts"))).items[0]);
    const before=await s.get(key,{type:"json"});
    const next=structuredClone(before);
    if(change==="reference") {
      await s.setJSON("farm/posts.json",{items:[{edit:name,status:"scheduled"}]});
    } else {
      if(change==="book") Object.assign(next,{state:"taken",taken:{at:NOW,by:"Example"}});
      else next.planner.version++;
      const write=s.setJSON.bind(s);
      let raced=false;
      s.setJSON=async(k,v,o)=>{
        if(!raced && k===key && o?.onlyIfMatch) {
          raced=true;
          await write(k,next);
        }
        return write(k,v,o);
      };
    }
    const posts=await s.get("farm/posts.json",{type:"json"});
    assert.equal((await send(removeDraft,request)).status,409,change);
    assert.deepEqual(await s.get("farm/posts.json",{type:"json"}),posts);
    assert.deepEqual(await s.get(key,{type:"json"}),next);
    assert.equal(await s.get("postgone/"+name+".json"),null);
    assert.equal((await s.list({prefix:"postpart/"+name+"/"})).blobs.length,1);
  }
});

async function suggestion(voice) {
  const {s,send}=await room();
  const name=await upload(send,bytes,"owner",input(bytes,{...planner,voice}));
  const [job]=await waiting(s,NOW);
  const status=async()=> (await ok(send("posts/caption?name="+name))).draft;
  const respond=(ref,caption)=>send("captions/library/answer",{...answer(ref),caption},"worker");
  return {s,send,name,job,status,respond};
}

test("A General draft with a first-person speaker gets one fresh request bound to the same upload",async()=>{
  const {s,send,job,status,respond}=await suggestion("general");
  const wrong="the moment I realised the door was open #film #scene";
  const replies=await Promise.all([ok(respond(job,wrong)),ok(respond(job,wrong))]);
  assert.equal(replies.filter(x=>x.already).length,1);
  const pending=await status(), jobs=await waiting(s,NOW);
  assert.equal(pending.state,"pending");
  assert.equal((await s.list({prefix:"library-drafts/"})).blobs.length,1);
  assert.equal(pending.retryOf,job.version);
  assert.equal(pending.text,"");
  assert.notEqual(pending.version,job.version);
  assert.deepEqual(jobs,[{...job,version:pending.version,rewrite:true}]);
  assert.equal((await send("captions/library/part?"+new URLSearchParams({...job,i:0}),null,"worker")).status,409);
  const correct="the door was open the whole time\n#film #scene";
  await ok(respond(jobs[0],correct));
  const final=await status();
  assert.equal(final.state,"ready");
  assert.equal(final.text,"the door was open the whole time");
  assert.equal(final.source,"codex");
  assert.equal(final.retryOf,job.version);
  assert.equal(final.answered,pending.version);
  assert.equal((await ok(respond(job,wrong))).already,true);
  assert.equal((await ok(respond(jobs[0],correct))).already,true);
  assert.deepEqual(await status(),final);
  assert.deepEqual(await waiting(s,NOW),[]);
  assert.equal((await s.list({prefix:"library-drafts/"})).blobs.length,0);
});

test("General excludes plural narration and First person needs the creator's own voice",async()=>{
  for(const [voice,line] of [["general","we caught the last train"],["general","it's our last night"],
      ["general","the bus left us behind"],["general","the night is ours"],["general","all by ourselves"],
      ["first","we'll be here all night"]]) {
    const {s,job,status,respond}=await suggestion(voice);
    await ok(respond(job,line+" #night #train"));
    const [retry]=await waiting(s,NOW);
    assert.equal((await status()).retryOf,job.version);
    await ok(respond(retry,(voice==="first" ? "my train is still here" : "the last train at sunset")+" #our #night"));
    assert.equal((await status()).state,"ready");
  }
});

test("Two voice misses leave an editable video with Undo, no third attempt and no booking",async()=>{
  const {s,send,name,job,status,respond}=await suggestion("first");
  const change=async(action,version,extra={})=>(await ok(send("posts/caption",{name,version,action,...extra}))).draft;
  const own=await change("save",job.version,{caption:"typed by hand #one"});
  const rewrite=await change("rewrite",own.version,{voice:"first"});
  const [one]=await waiting(s,NOW);
  const miss="the door was open again #Me #film";
  await ok(respond(one,miss));
  const [two]=await waiting(s,NOW);
  await ok(respond(two,"always the last five seconds #movie #scene"));
  const failed=await status();
  assert.equal(failed.state,"error");
  assert.match(failed.reason,/first-person/);
  assert.equal(failed.undo,true);
  assert.equal(failed.retryOf,rewrite.version);
  assert.equal(failed.text,"");
  assert.deepEqual(await waiting(s,NOW),[]);
  assert.equal((await send("posts/planner",save(name,1,{shelf:"ready"}))).status,409);
  const restored=await change("undo",failed.version);
  assert.equal(restored.text,own.text);
  assert.equal(restored.source,"manual");
  assert.equal(restored.retryOf,undefined);
  assert.equal(restored.answered,undefined);
  assert.equal((await respond(one,miss)).status,409);
  assert.equal((await s.get("farm/posts.json",{type:"json"}))?.items?.length||0,0);
});

test("Hashtags are no longer the writer's job: missing or repeated tags need no retry and any tags are taken out",async()=>{
  for(const tags of ["","#one","#film #Film","#Viral #film","#foryoupage #edit"]) {
    const {s,job,status,respond}=await suggestion("first");
    await ok(respond(job,"i kept the last frame "+tags));
    const done=await status();
    assert.equal(done.state,"ready");
    assert.equal(done.text,"i kept the last frame");
    assert.deepEqual(await waiting(s,NOW),[]);
  }
  const {s,send,job,status,respond}=await suggestion("first");
  await ok(send("captions/library/answer",{...job,error:"rejected"},"worker"));
  const [retry]=await waiting(s,NOW);
  assert.equal(retry.rewrite,true);
  assert.equal(retry.hashtags,false);
  await ok(respond(retry,"I’m keeping that last frame\n#cinéma #finalshot #film"));
  assert.equal((await status()).text,"I’m keeping that last frame");
  /* 29 Dec 2026: a reply that is only hashtags is a failed draft: one retry, then an error in Ready, never a 400
     that leaves the request waiting for the worker to send the same again */
  const only=await suggestion("general");
  await ok(only.respond(only.job,"#film #scene"));
  const [again]=await waiting(only.s,NOW);
  assert.ok(again && again.rewrite===true && again.hashtags===false);
  await ok(only.respond(again,"#film"));
  const failed=await only.status();
  assert.equal(failed.state,"error");
  assert.match(failed.reason,/only hashtags/);
  assert.deepEqual(await waiting(only.s,NOW),[]);
});

test("Typing into the initial draft wins before or after a replacement arrives, never after another manual change",async()=>{
  for(const answered of [false,true]) {
    const {s,send,name,job,status,respond}=await suggestion("general");
    await ok(respond(job,"my last frame #film #scene"));
    const [retry]=await waiting(s,NOW);
    const generated="wait for that last frame #film #scene";
    if(answered)await ok(respond(retry,generated));
    const save={name,action:"save",version:job.version,caption:"My own caption with no tags"};
    const {draft}=await ok(send("posts/caption",save));
    assert.equal(draft.text,save.caption);
    assert.equal(draft.source,"manual");
    assert.equal(draft.retryOf,undefined);
    assert.equal(draft.answered,undefined);
    assert.equal((await respond(retry,generated)).status,409);
    assert.equal((await send("posts/caption",{...save,caption:"Older edit"})).status,409);
    assert.deepEqual(await status(),draft);
    assert.deepEqual(await waiting(s,NOW),[]);
  }
});

test("An explicit Rewrite ends a replacement chain, and technical errors never queue a replacement",async()=>{
  const {s,send,name,job,status,respond}=await suggestion("first");
  await ok(respond(job,"the scene again #film #scene"));
  const [retry]=await waiting(s,NOW);
  const {draft}=await ok(send("posts/caption",{name,action:"rewrite",voice:"general",version:retry.version}));
  assert.equal(draft.retryOf,undefined);
  assert.equal(draft.answered,undefined);
  assert.equal((await respond(retry,"my favourite look #film #scene")).status,409);
  assert.equal((await send("posts/caption",{name,action:"save",caption:"Outdated input",version:job.version})).status,409);
  const [fresh]=await waiting(s,NOW);
  assert.equal(fresh.voice,"general");
  await ok(send("captions/library/answer",{...fresh,error:"offline"},"worker"));
  assert.equal((await status()).state,"error");
  assert.deepEqual(await waiting(s,NOW),[]);
});

test("Calendar only accepts Codex suggestions and a repeated rewrite still preserves the previous caption",async()=>{
  const {s,send,name,job,status,respond}=await suggestion("general");
  const payload=answer(job);
  delete payload.provider;
  assert.equal((await send("captions/library/answer",payload,"worker")).status,400);
  assert.deepEqual(await waiting(s,NOW),[job]);
  const line="wait for the door to close #movie #scene";
  await ok(respond(job,line));
  const done=await status();
  await ok(send("posts/caption",{name,version:done.version,action:"rewrite"}));
  const [rewrite]=await waiting(s,NOW);
  await ok(respond(rewrite,line));
  const [retry]=await waiting(s,NOW);
  assert.equal((await status()).retryOf,rewrite.version);
  await ok(respond(retry,line));
  const failed=await status();
  assert.equal(failed.state,"error");
  assert.match(failed.reason,/repeated/);
  const {draft}=await ok(send("posts/caption",{name,version:failed.version,action:"undo"}));
  assert.equal(draft.text,"wait for the door to close");
  assert.equal(draft.retryOf,undefined);
  assert.equal(draft.answered,undefined);
});

test("Only a verified Calendar upload lets Codex read the video, and retrying the commit keeps one request",async()=>{
  const {send}=await room();
  const data=movie(720,1280,false,25,true,CHUNK_BYTES), options=input(data);
  const {name,revision}=await ok(send("posts/upload/begin",options));
  const put=(i,part)=>ok(send("posts/upload/chunk?name="+name+"&i="+i,part));
  const commit=()=>send("posts/upload/commit",{name,revision,calendar:true,codex:true});
  const jobs=async()=> (await ok(send("poll",poll,"worker"))).libraryCaptions;
  const part=version=>send("captions/library/part?"+new URLSearchParams({name,version,sha256:options.sha256,i:0}),null,"worker");
  async function unavailable(reason){
    if(reason){
      const failed=await commit();
      assert.equal(failed.status,409);
      assert.equal((await failed.json()).code,reason);
    }
    assert.deepEqual(await jobs(),[]);
    assert.equal((await send("posts/caption?name="+name)).status,409);
    assert.equal((await part("a".repeat(32))).status,409);
  }
  const head=data.subarray(0,CHUNK_BYTES), tail=data.subarray(CHUNK_BYTES);
  await put(0,head);
  await unavailable("missing");
  // This piece has a valid individual digest, but would change the original file.
  await put(1,Buffer.alloc(tail.length));
  await unavailable("hash");
  await put(0,head);
  await put(1,tail);
  await unavailable();

  const saved=await ok(commit());
  const [job]=await jobs();
  assert.equal(job.name,name);
  assert.equal(job.version,saved.captionRequest);
  assert.equal(job.voice,planner.voice);
  assert.equal((await ok(commit())).already,true);
  assert.deepEqual(await jobs(),[job]);
  const first=await part(job.version);
  assert.equal(first.status,200);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()),head);
  const list=await ok(send("posts"));
  assert.deepEqual(list.items.map(it=>it.planner),[{...planner,version:1}]);
  assert.deepEqual(list.taken,[]);
  assert.equal((await ok(send("farm/overview"))).schedule.some(row=>row.edit===name),false);
});

test("Calendar upload carries one immutable voice to Codex and stays in Drafts until the uploader chooses Ready",async()=>{
  const {s,send}=await room();
  const name=await upload(send);
  const one=async()=> (await ok(send("posts"))).items.find(x=>x.id===name);
  const item=await one();
  assert.deepEqual(item.planner,{...planner,version:1});
  const unscoped=await listPosts(s,NOW);
  assert.deepEqual(unscoped.items,[]);
  assert.equal(unscoped.transfers,undefined);
  assert.equal(item.frame.seconds,25);
  assert.equal(item.shortStatus,"original");
  assert.equal(item.draft.state,"pending");
  assert.equal(item.draft.voice,"first");
  assert.equal((await send("posts/planner",save(name,1,{shelf:"ready"}))).status,409);
  const edits=await ok(send("posts/planner",save(name,1,{voice:"general",order:9})));
  assert.deepEqual(edits.planner,{...planner,voice:"general",order:9,version:2});
  const [request]=(await ok(send("poll",poll,"worker"))).libraryCaptions;
  assert.equal(request.voice,"first");
  assert.deepEqual(Object.keys(request).sort(),["name","version","sha256","size","chunks","song","category","rewrite","voice","hashtags"].sort());
  assert.equal(request.hashtags,false);
  assert.equal(request.category,"movie");
  assert.equal(request.version,item.draft.version);
  await ok(send("captions/library/answer",answer(request),"worker"));
  const done=await one();
  assert.equal(done.draft.voice,"first");
  assert.deepEqual(done.planner,edits.planner);
  assert.equal(done.planner.shelf,"draft");
  assert.deepEqual(await waiting(s,NOW),[]);
  assert.equal((await send("posts/planner",save(name,1,{shelf:"ready"}))).status,409);
  const ready=await ok(send("posts/planner",save(name,2,{shelf:"ready"})));
  assert.equal(ready.planner.version,3);
  assert.equal((await one()).planner.shelf,"ready");
  assert.deepEqual((await one()).draft,done.draft);
  assert.deepEqual((await ok(send("posts/planner",save(name,3,ready.planner)))),ready);
  assert.equal((await s.get("farm/posts.json",{type:"json"}))?.items?.length||0,0);
});

test("A manual caption survives a late response and planner edits, rewrite and Undo preserve each voice",async()=>{
  const {send,s}=await room();
  const name=await upload(send);
  const [initial]=await waiting(s,NOW);
  const change=async(action,version,rest={})=>(await ok(send("posts/caption",{name,action,version,...rest}))).draft;
  const manual=await change("save",initial.version,{caption:"My own words #scene"});
  assert.equal((await send("captions/library/answer",answer(initial),"worker")).status,409);
  await ok(send("posts/planner",save(name,1,{day:"2026-12-12",pinDay:"",pinTime:"",spread:false})));
  assert.deepEqual((await ok(send("posts/caption?name="+name))).draft,manual);
  assert.deepEqual(await waiting(s,NOW),[]);
  assert.equal((await send("posts/caption",{name,action:"rewrite",voice:"bad",version:manual.version})).status,400);
  assert.deepEqual(await waiting(s,NOW),[]);
  const rewrite=await change("rewrite",manual.version,{voice:"general"});
  assert.equal(rewrite.voice,"general");
  const [request]=await waiting(s,NOW);
  assert.equal(request.rewrite,true);
  assert.equal(request.voice,"general");
  await ok(send("captions/library/answer",answer(request),"worker"));
  const suggestion=(await ok(send("posts/caption?name="+name))).draft;
  assert.equal(suggestion.voice,"general");
  const back=await change("undo",suggestion.version);
  assert.equal(back.text,manual.text);
  assert.equal(back.voice,"first");
  assert.equal((await change("rewrite",back.version)).voice,"first");
});

test("Concurrent worker and planner writes keep the caption and exactly one of two competing plans",async()=>{
  const {send,s}=await room();
  const name=await upload(send);
  const [request]=await waiting(s,NOW);
  const results=await Promise.all([
    send("posts/planner",save(name,1,{order:1})),
    send("posts/planner",save(name,1,{order:2})),
    send("captions/library/answer",answer(request),"worker"),
  ]);
  assert.deepEqual(results.slice(0,2).map(r=>r.status).sort(),[200,409]);
  assert.equal(results[2].status,200);
  const [item]=(await ok(send("posts"))).items;
  assert.equal(item.planner.order,results[0].status===200?1:2);
  assert.equal(item.planner.version,2);
  assert.equal(item.draft.text,described(request));
});

test("Only known plan fields, safe IDs, valid wall times and real dates are accepted",async()=>{
  const {send}=await room();
  const invalid=[
    {voice:"fan"},{batchVoice:"fan"},{mode:"instant"},{group:"<not a group>"},{day:"2027-02-29"},
    {day:"2027-13-01"},{pinDay:20270101},{pinTime:"25:00"},{time:"12:60"},
    {batch:"a/b"},{order:-1},{pace:1.5},{pace:"5"},{spread:0},{ig:1},{end:{}},
    {owner:true},{photoConsent:true},{caption:"ignored"},{version:8},
  ];
  for(const settings of [null,[],false,{shelf:"ready"},...invalid]){
    const r=await send("posts/upload/begin",input(bytes,settings));
    assert.equal(r.status,400,JSON.stringify(settings));
  }
  assert.deepEqual((await ok(send("posts"))).transfers,[]);
  const name=await upload(send,bytes,"owner",input(bytes,{}));
  for(const settings of [...invalid,{},null,[]]){
    const r=await send("posts/planner",save(name,1,settings));
    assert.equal(r.status,400,JSON.stringify(settings));
  }
  const [item]=(await ok(send("posts"))).items;
  assert.equal(item.planner.voice,"general");
  assert.equal(item.planner.shelf,"draft");
  assert.equal(item.planner.version,1);
  const patch={day:"2028-02-29",mode:"range",end:"2028-03-05",pinTime:"08:12",pace:0};
  const updated=await ok(send("posts/planner",save(name,1,patch)));
  assert.deepEqual(updated.planner,{...item.planner,...patch,version:2});
  const group="niche:pgexample|pgexample|tiktok:demo.a_b|held|example-shorts||instagram:demo";
  assert.equal((await ok(send("posts/planner",save(name,2,{group})))).planner.group,group);
});

test("Legacy resumable videos appear in Ready without mutating earlier uploads or changing opt-in",async()=>{
  const {s,send}=await room();
  const legacy=input();
  delete legacy.planner;
  const name=await upload(send,bytes,"owner",legacy);
  const [request]=await waiting(s,NOW);
  assert.equal("voice" in request,false);
  const [item]=(await ok(send("posts"))).items;
  assert.equal(item.planner.shelf,"ready");
  assert.equal(item.planner.version,0);
  assert.equal((await s.get("post/"+name+".json",{type:"json"})).planner,undefined);
  await ok(send("posts/planner",save(name,0,{shelf:"draft",voice:"first"})));
  assert.equal("voice" in (await waiting(s,NOW))[0],false);
  assert.equal((await ok(send("posts"))).items[0].planner.voice,"first");
  const other=movie(1080,1920);
  const b=await ok(send("posts/upload/begin",{kind:"movie",size:other.length,sha256:sha(other)}));
  await ok(send("posts/upload/chunk?name="+b.name+"&i=0",other));
  await ok(send("posts/upload/commit",{name:b.name}));
  const quiet=(await ok(send("posts"))).items.find(r=>r.id===b.name);
  assert.equal(quiet.planner,undefined);
  assert.equal(quiet.canResumeBooking,undefined);
  assert.equal((await send("posts/planner",save(b.name,0,{shelf:"draft"}))).status,409);
});

test("Own unfinished pieces resume only by matching file and revision. Dismissal invalidates old commits.",async()=>{
  const {s,send}=await room();
  const {name,revision}=await ok(send("posts/upload/begin",input()));
  await assert.rejects(chunk(s,name,0,bytes,sha(bytes),NOW),{status:403});
  await ok(send("posts/upload/chunk?name="+name+"&i=0",bytes));
  assert.equal((await send("upload/commit",{name,revision,codex:true},"worker")).status,403);
  const lost=await ok(send("posts?upload="+name));
  assert.equal(lost.transfers.length,1);
  assert.deepEqual(lost.uploadCheck,lost.transfers[0]);
  assert.deepEqual(lost.uploadCheck.have,[0]);
  assert.equal(lost.uploadCheck.expiresAt,NOW+OWN_STALE_MS);
  assert.deepEqual(lost.items,[]);
  assert.equal((await send("posts/planner",save(name,1,{order:2}))).status,409);
  const next={...input(),planner:{...planner,order:8}};
  assert.equal((await send("posts/upload/begin",next)).status,409);
  const expected={name,revision};
  assert.equal((await send("posts/upload/begin",{...input(movie(1080,1920)),expected})).status,409);
  const changed=await ok(send("posts/upload/begin",{...next,expected}));
  assert.equal(changed.revision,revision+1);
  assert.equal(changed.resumed,true);
  assert.deepEqual(changed.have,[0]);
  assert.equal((await send("posts/upload/begin",{...next,expected})).status,409);
  assert.equal((await send("posts/upload/hide",expected)).status,409);
  await ok(send("posts/upload/hide",{name,revision:changed.revision}));
  const hidden=await ok(send("posts?upload="+name));
  assert.deepEqual(hidden.transfers,[]);
  assert.equal(hidden.uploadCheck,null);
  assert.equal((await send("posts/upload/commit",{name,revision:changed.revision,codex:true})).status,409);
  assert.deepEqual(await waiting(s,NOW),[]);
  const resume=await ok(send("posts/upload/begin",input()));
  assert.deepEqual(resume.have,[0]);
  assert.equal((await send("posts/upload/commit",{name,revision:resume.revision})).status,400);
  await ok(send("posts/upload/commit",{name,revision:resume.revision,codex:true}));
  assert.equal((await send("posts/upload/hide",{name,revision:resume.revision})).status,409);
  const finished=await ok(send("posts?upload="+name));
  assert.equal(finished.uploadCheck,null);
  assert.equal(finished.items[0].id,name);
  assert.deepEqual(finished.items[0].planner,resume.planner);
});

test("Expired or legacy transfers are never shown as resumable planner uploads",async()=>{
  const {s,send}=await room();
  const owner={owner:true,name:(await ok(send("posts"))).me};
  const partial=await ok(send("posts/upload/begin",input()));
  const other=movie(1080,1920);
  await ok(send("posts/upload/begin",{kind:"movie",size:other.length,sha256:sha(other)}));
  assert.equal((await listPosts(s,NOW,{},owner)).transfers.length,1);
  assert.equal((await listPosts(s,NOW+OWN_STALE_MS,{},owner)).transfers.length,0);
  await assert.rejects(hideTransfer(s,partial,NOW+OWN_STALE_MS,owner),{status:409});
});

test("Signed-out requests cannot list, preview, caption, upload or alter Calendar videos",async()=>{
  const {send}=await room();
  const name=await upload(send,bytes,"owner",input());
  for(const [path,body] of [["posts"],["posts/caption?names="+name],["posts/"+name+"/preview"],
      ["posts/"+name+"/poster"],["posts/caption",{name}],["posts/planner",save(name,1,{order:2})],
      ["posts/upload/begin",input()],["posts/upload/hide",{name,revision:0}],[removeDraft,{name}]]){
    const res=await send(path,body,null);
    assert.equal(res.status,401,path);
    assert.ok(!(await res.text()).includes("Example title"));
  }
});

test("Private planner media and settings require the uploader's login even for two editors with the same name",async()=>{
  const {people,send}=await room();
  const a={id:"u0000000001",name:"Example editor",role:"admin",scheduleOwn:true,pv:1,hash:"fixture"};
  const b={...a,id:"u0000000002"};
  const allow=scheduleOwn=>people.setJSON("auth/users.json",{users:[{...a,scheduleOwn},b]});
  await allow(true);
  const differentLogin=await send("posts/upload/begin",{...input(),expectedUploader:"Earlier login"},a);
  assert.equal(differentLogin.status,409);
  assert.equal((await differentLogin.json()).sessionChanged,true);
  assert.deepEqual((await ok(send("posts",null,a))).transfers,[]);
  const {name,revision}=await ok(send("posts/upload/begin",{...input(),expectedUploader:a.name},a));
  const piece="posts/upload/chunk?name="+name+"&i=0";
  const finish={name,revision,calendar:true,codex:true};
  const partial=await ok(send("posts?upload="+name,null,b));
  assert.deepEqual(partial.transfers,[]);
  assert.equal(partial.uploadCheck,null);
  assert.equal((await send("posts/upload/begin",input(),b)).status,409);
  assert.equal((await send("posts/upload/hide",{name,revision},b)).status,403);
  assert.equal((await send(piece,bytes,b)).status,403);
  await ok(send(piece,bytes,a));
  assert.equal((await send("posts/upload/commit",finish,b)).status,403);
  await ok(send("posts/upload/commit",finish,a));
  const captionPath="posts/caption?name="+name;
  const {draft}=await ok(send(captionPath,null,a));
  const deleteRequest=deletion((await ok(send("posts",null,a))).items[0]);
  assert.equal((await send(removeDraft,deleteRequest,"worker")).status,401);
  assert.equal((await send(removeDraft,deleteRequest,a,true,"https://wrong.test")).status,403);
  assert.equal((await ok(send(removeDraft+"?sample=1",deleteRequest,a))).ok,false);
  const pending="posts/caption?names="+name;
  assert.deepEqual((await ok(send(pending,null,a))).drafts,[{name,draft}]);
  assert.equal((await send(pending,null,"guest")).status,401);
  assert.equal((await send(pending+","+name,null,a)).status,400);
  assert.equal((await send(pending+",bad/name",null,a)).status,400);
  const write={name,version:draft.version,action:"rewrite",voice:"general"};
  const work=save(name,1,{shelf:"draft",order:5});
  const media=["posts/"+name+"/poster","posts/"+name+"/preview"];
  for(const path of media) {
    const r=await send(path,null,a);
    assert.equal(r.status,200);
    assert.match(r.headers.get("cache-control"),/private, no-store/);
    assert.equal((await send(path,null,"guest")).status,401);
  }
  const blocked=async who=>{
    const list=await ok(send("posts",null,who));
    assert.equal(list.items.length,0);
    assert.equal((await send(captionPath,null,who)).status,403);
    assert.equal((await send(pending,null,who)).status,403);
    assert.equal((await send("posts/caption",write,who)).status,403);
    assert.equal((await send("posts/planner",work,who)).status,403);
    assert.equal((await send(removeDraft,deleteRequest,who)).status,403);
    for (const path of media) assert.equal((await send(path,null,who)).status,404);
  };
  await blocked(b);
  await blocked("owner");
  await allow(false);
  await blocked(a);
  assert.equal((await send("posts/upload/begin",input(),a)).status,403);
  await allow(true);
  assert.equal((await send("posts/planner",work,"guest")).status,401);
  assert.equal((await send("posts/planner",work,"worker")).status,401);
  assert.equal((await send("posts/planner",work,a,true,"https://wrong.test")).status,403);
  assert.equal((await ok(send("posts/planner?sample=1",work,a))).ok,false);
  assert.equal((await ok(send("posts",null,a))).items[0].planner.version,1);
  assert.equal((await ok(send("posts/planner",work,a))).planner.order,5);
});

test("Legacy Content routes cannot share, reclassify or delete an uploader's Calendar video",async()=>{
  const {s,send,people}=await room();
  const editor={id:"u0000000001",name:"Editor One",role:"admin",scheduleOwn:true,pv:1,hash:"fixture"};
  const other={...editor,id:"u0000000002",name:"Editor Two",scheduleOwn:false};
  await people.setJSON("auth/users.json",{users:[editor,other]});
  const name=await upload(send,bytes,editor);
  const key="post/"+name+".json", read=()=>s.get(key,{type:"json"});
  const body={name,page:"pgmovieedit1",group:"anime",libraryOnly:false};
  const before=await read();
  for (const stored of [false,true]) {
    await s.setJSON("banks/library.json",{stored});
    for (const action of ["take","sort","delete","putback"]) {
      const res=await send("posts/"+action,body,other);
      assert.equal(res.status,stored && action==="take" ? 410 : 403,action);
      assert.deepEqual(await read(),before);
      assert.equal(await s.get("postgone/"+name+".json"),null);
      assert.equal((await send("posts/"+name+"/preview",null,other)).status,404);
      assert.equal((await send("posts/"+name+"/part/0",null,other)).status,404);
    }
  }
  assert.deepEqual(Buffer.from(await (await send("posts/"+name+"/preview",null,editor)).arrayBuffer()),bytes);
});

test("Legacy writes retrying after an upload became private cannot touch its record or pieces",async()=>{
  for(const action of ["take","delete","sort"]){
    const {s,send}=await room();
    const legacy=input();
    delete legacy.planner;
    const name=await upload(send,bytes,"owner",legacy);
    const key="post/"+name+".json", write=s.setJSON.bind(s);
    const before=await s.get(key,{type:"json"});
    const saved={...before,planner:{...planner,version:1}};
    let raced=false;
    s.setJSON=async(k,v,o)=>{
      if (!raced && k===key && o?.onlyIfMatch) {
        raced=true;
        await write(key,saved);
      }
      return write(k,v,o);
    };
    const res=await send("posts/"+action,{name,page:"pgmovieedit1",group:"anime"});
    assert.ok(raced,action);
    assert.equal(res.status,403,action);
    assert.deepEqual(await s.get(key,{type:"json"}),saved);
    assert.equal(await s.get("postgone/"+name+".json"),null);
    assert.deepEqual(Buffer.from(await (await send("posts/"+name+"/preview")).arrayBuffer()),bytes);
  }
});

test("A failed Library deletion marker leaves the earlier record and media usable",async()=>{
  const {s,send}=await room();
  const legacy=input();
  delete legacy.planner;
  const name=await upload(send,bytes,"owner",legacy);
  const key="post/"+name+".json", write=s.setJSON.bind(s);
  const before=await s.get(key,{type:"json"});
  s.setJSON=async(k,v,o)=>{
    if(k==="postgone/"+name+".json") throw Error("offline");
    return write(k,v,o);
  };
  await assert.rejects(remove(s,{name},NOW,"Example",{libraryOnly:true}),/offline/);
  assert.deepEqual(await s.get(key,{type:"json"}),before);
  assert.deepEqual(Buffer.from(await (await send("posts/"+name+"/preview")).arrayBuffer()),bytes);
});

test("A dismissed transfer stays private and cannot be changed through saved-video actions",async()=>{
  const {send,people}=await room();
  const other={id:"u0000000002",name:"Other editor",role:"admin",scheduleOwn:true,pv:1,hash:"fixture"};
  await people.setJSON("auth/users.json",{users:[other]});
  const {name,revision}=await ok(send("posts/upload/begin",input()));
  assert.equal((await send("posts/"+name+"/poster")).status,200);
  await ok(send("posts/upload/hide",{name,revision}));
  const check=await ok(send("posts?upload="+name,null,other));
  assert.deepEqual(check.transfers,[]);
  assert.equal(check.uploadCheck,null);
  assert.equal((await send("posts/"+name+"/poster",null,other)).status,404);
  assert.equal((await send("posts/"+name+"/preview",null,other)).status,404);
  assert.equal((await send("posts/"+name+"/poster")).status,404);
  assert.equal((await send("posts/"+name+"/preview")).status,404);
  assert.equal((await send("posts/upload/hide",{name,revision:revision+1},other)).status,403);
  assert.equal((await send("posts/planner",save(name,1,{order:3}),other)).status,403);
  assert.equal((await send("posts/upload/begin",input(),other)).status,409);
  assert.equal((await send("posts/delete",{name},other)).status,403);
  assert.equal((await send("posts/planner",save(name,1,{order:3}))).status,409);
});

test("The first preview response fits one storage piece even without an explicit Range",async()=>{
  const {send}=await room();
  const long=movie(1080,1920,false,32,true,CHUNK_BYTES+10);
  const name=await upload(send,long);
  const first=await send("posts/"+name+"/preview");
  assert.equal(first.status,206);
  assert.equal(first.headers.get("content-range"),"bytes 0-"+(CHUNK_BYTES-1)+"/"+long.length);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()),long.subarray(0,CHUNK_BYTES));
});

test("The original and a verified Short share a single draft and expose both identities for retry checks",async()=>{
  const {send}=await room();
  const name=await upload(send,movie(1920,1080));
  const pending=(await ok(send("posts"))).items[0];
  assert.equal(pending.shortStatus,"needed");
  assert.equal(pending.shortSha256,undefined);
  const info={name,size:bytes.length,sha256:sha(bytes)};
  const short="posts/upload/short/";
  await ok(send(short+"begin",info));
  await ok(send(short+"chunk?name="+name+"&i=0&sha256="+info.sha256,bytes));
  await ok(send(short+"commit",info));
  const {items}=await ok(send("posts"));
  assert.equal(items.length,1);
  assert.equal(items[0].shortStatus,"attached");
  assert.equal(items[0].sha256,pending.sha256);
  assert.equal(items[0].shortSha256,info.sha256);
  assert.deepEqual(items[0].planner,pending.planner);
  assert.deepEqual(items[0].draft,pending.draft);
});

test("Calendar only applies a reviewed revision, and planner fields never reach booked rows",async()=>{
  const {s,send}=await room();
  const [pg]=await s.get("banks/pages.json",{type:"json"});
  pg.youtube="example-shorts";
  await s.setJSON("banks/pages.json",[pg]);
  const name=await upload(send);
  const [request]=await waiting(s,NOW);
  await ok(send("captions/library/answer",answer(request),"worker"));
  const body={op:"add",edit:name,accounts,day:planner.day,time:"09:30",
    pair:{page:pg.id,source:accounts[0],handle:pg.youtube},
    captionVersion:(await ok(send("posts/caption?name="+name))).draft.version};
  const old=await ok(send("calendar/plan",body));
  assert.ok(old.ok && old.rev);
  const {planner:ready}=await ok(send("posts/planner",save(name,1,{shelf:"ready"})));
  assert.equal((await send("calendar/apply",{...body,rev:old.rev})).status,409);
  const current=await ok(send("calendar/plan",body));
  assert.ok((await ok(send("calendar/apply",{...body,rev:current.rev}))).applied);
  assert.equal((await send("posts/planner",save(name,ready.version,{shelf:"draft"}))).status,409);
  const list=await ok(send("posts"));
  assert.equal(list.items.length,0);
  assert.equal(list.taken.length,1);
  assert.equal(list.taken[0].planner,undefined);
  const {items}=await s.get("farm/posts.json",{type:"json"});
  assert.deepEqual(items.map(i=>i.account),accounts);
  for(const r of items){
    assert.equal(r.caption,described(request));
    assert.equal(r.voice,undefined);
    assert.equal(r.planner,undefined);
    assert.ok(!JSON.stringify(r).includes(planner.batch));
  }
  for (const r of items) await ok(send("farm/cancel",{item:r.id}));
  assert.equal((await send("posts/putback",{name})).status,403);
  assert.equal((await send("posts/planner",save(name,ready.version,{shelf:"draft"}))).status,409);
  const after=await ok(send("posts?upload="+name));
  assert.deepEqual(after.items,[]);
  assert.deepEqual(after.transfers,[]);
  assert.equal(after.uploadCheck,null);
  const overview=await ok(send("farm/overview"));
  assert.equal(overview.schedule.some(r=>r.edit===name && r.status!=="cancelled"),false);
});

test("A 30-video batch keeps separate voices, captions and ordering without automatic booking",async()=>{
  const {s,send}=await room();
  const names=[];
  for(let i=0;i<30;i++){
    const clip=movie(720,1280,false,14,true,i+1);
    const settings={...planner,order:i,voice:i%2?"first":"general"};
    names.push(await upload(send,clip,"owner",input(clip,settings)));
  }
  const offered=new Set();
  for(let i=0;i<35 && offered.size<30;i++){
    const requests=await waiting(s,NOW+30000*i);
    for(const request of requests){
      assert.equal(offered.has(request.name),false);
      offered.add(request.name);
      const order=names.indexOf(request.name);
      assert.equal(request.voice,order%2?"first":"general");
      await ok(send("captions/library/answer",answer(request,order),"worker"));
    }
  }
  assert.equal(offered.size,30);
  const list=await ok(send("posts"));
  assert.equal(list.items.length,30);
  assert.equal(list.taken.length,0);
  assert.equal(list.transfers.length,0);
  for(const item of list.items){
    const i=names.indexOf(item.id);
    assert.equal(item.planner.shelf,"draft");
    assert.equal(item.planner.order,i);
    assert.equal(item.draft.text,described({voice:i%2?"first":"general"},i));
    assert.equal(item.draft.voice,item.planner.voice);
  }
});
