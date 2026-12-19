import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {memoryDesk} from "../netlify/lib/staff-sample.mjs";
import {makeSession} from "../netlify/lib/session.mjs";
import {handleEdits} from "../netlify/functions/edits.mjs";
import * as E from "../netlify/lib/edits.mjs";
import * as D from "../netlify/lib/direct-edits.mjs";
import {requestCut,editor,DIRECT,FEMALE,statusOf,reviewed} from "./direct-fixture.mjs";

const now=Date.parse("2026-12-15T21:00:00Z");
const anime={song:"loveyou",genre:"anime",editStyle:"anime",mood:"sensual",treatment:"sparks",n:1,lang:"en"};
const movie={song:"touchme",genre:"romance",editStyle:"dialogue",mood:"heartbreak",n:1,lang:"en"};
/* 19 Dec 2026: the Female Power job is Female power (English) now (it was the Brazil one, which is gone) */
const female={song:"loveyou",genre:"femalepower",editStyle:"badgirl",mood:"sexy",n:1,lang:"en"};
const opts={mode:"mac",now,owner:true,by:"Owner",animeSources:4,workerStyles:["flow","lyric","dialogue","anime","animesparks","animelearned","animekeepsake","journal","badgirl"]};
const musical=["loveyou","touchme"];
const assign=(store,b,o={})=>D.plan(store,b,musical,{...opts,...o});
const claim=async(store,patch={})=>(await E.poll(store,{worker:"mac-mini",free:true,...editor,styles:opts.workerStyles,
  library:{anime:{films:4}},...patch},now,{mode:"mac"})).job;
const enqueue=(store,records)=>Promise.all(records.map(r=>E.createJob(store,r.job,r.now,null,{mac:true,key:r.key})));
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const fakeMovie=Buffer.alloc(3*1024*1024+417,1);
fakeMovie.write("ftyp",4);
const reference=async (store,b=anime)=>{
  const raw=requestCut(b), file=await D.begin(store,{size:fakeMovie.length,format:"mp4"},now);
  const a=fakeMovie.subarray(0,file.chunkSize),z=fakeMovie.subarray(file.chunkSize);
  assert.equal(file.parts,2);
  const stamp={id:file.id,fingerprint:sha(sha(a)+sha(z))};
  await D.put(store,file.id,"1",z,sha(z),now);
  await assert.rejects(D.finish(store,stamp,now),/missing/);
  await D.put(store,file.id,0,a,sha(a),now);
  await D.put(store,file.id,0,a,sha(a),now);
  await D.finish(store,stamp,now);
  raw.direction={reference:"file",...stamp,film:"Drive film",note:"Watch the hand at 2.15 s."};
  return raw;
};
test("an uploaded reference never enters posts or review and is confined to the claimant",async()=>{
  const s=memoryDesk(),b=await reference(s);
  for (const prefix of ["post/","edit/","jobs/","hjup/"]) assert.equal((await s.list({prefix})).blobs.length,0);
  await assert.rejects(assign(s,b,{owner:false}),e=>e.status===403);
  const entries=await assign(s,b);
  const [rec]=await enqueue(s,entries);
  assert.equal(rec.route,DIRECT);
  assert.equal(rec.minutes,null);
  assert.equal(E.jobView(rec).direction,undefined);
  await assert.rejects(D.fetchPart(s,rec.id,"mac-mini",0));
  assert.equal(await claim(s,{direct:0}),null);
  assert.equal(await claim(s,{ae:false}),null);
  assert.equal(await claim(s,{styles:["anime"]}),null);
  const actual=await claim(s);
  assert.equal(actual.id,rec.id);
  assert.equal(actual.by,undefined);
  assert.equal(actual.direction.film,"Drive film");
  assert.equal(await claim(s,{direct:0}),null,"held jobs are private to the editor too");
  await assert.rejects(D.fetchPart(s,rec.id,"other",0));
  for (const i of ["00","-1",2,"0/../../",null]) await assert.rejects(D.fetchPart(s,rec.id,"mac-mini",i));
  const chunks=await Promise.all([0,1].map(i=>D.fetchPart(s,rec.id,"mac-mini",i)));
  assert.equal(sha(Buffer.concat(chunks.map(x=>Buffer.from(x.bytes)))),sha(fakeMovie));
  await assert.rejects(assign(s,{...b,request:"a".repeat(32)}),/Select that reference/);
  await D.tidy(s,now+90000000);
  assert.ok(await D.fetchPart(s,rec.id,"mac-mini",1));
  await E.cancelJob(s,{job:rec.id},now+1200);
  await assert.rejects(D.fetchPart(s,rec.id,"mac-mini",0));
});
test("reject bad transfers, mismatched manifests and reference substitutions",async()=>{
  const s=memoryDesk();
  for(const bad of [{format:"jsx",size:32},{format:"mp4",size:0},{format:"mp4",size:D.MAX_REFERENCE+1}])
    await assert.rejects(D.begin(s,bad,now));
  const {id}=await D.begin(s,{format:"mov",size:32},now);
  const part=fakeMovie.subarray(0,32), other=Buffer.from(part);
  other[20]=3;
  await assert.rejects(D.put(s,id,0,part,sha(other),now));
  const bad=Buffer.alloc(32);
  await assert.rejects(D.put(s,id,0,bad,sha(bad),now),/header/);
  await D.put(s,id,0,part,sha(part),now);
  await assert.rejects(D.put(s,id,0,other,sha(other),now));
  await assert.rejects(D.finish(s,{id,fingerprint:sha(sha(other))},now));
  await D.tidy(s,now+90000000);
  assert.equal((await s.list({prefix:"direction/"})).blobs.length,0);
});
test("concurrent double tap or a lost response results in one durable order",async()=>{
  const s=memoryDesk(),b=requestCut(movie);
  const sets=await Promise.all(Array.from({length:6},async(_,i)=>enqueue(s,await assign(s,b,{now:now+i}))));
  assert.equal(new Set(sets.map(r=>r[0].id)).size,1);
  assert.equal((await s.get(E.QUEUE,{type:"json"})).waiting.length,1);
  const claimed=await claim(s);
  const [again]=await enqueue(s,await assign(s,b));
  assert.equal(again.id,claimed.id);
  assert.equal(again.state,"claimed");
  assert.equal((await s.get(E.QUEUE,{type:"json"})).waiting.length,0);
  await assert.rejects(assign(s,{...b,direction:{...b.direction,note:"Changed"}}),/already/);
});
test("only Female Power enters scripted making, old planners and cloud modes cannot take a direct job",async()=>{
  const s=memoryDesk();
  for (const body of [anime,movie,{...movie,editStyle:"flow"},{...movie,editStyle:"lyric"}]) {
    const b=requestCut(body);
    for(const bad of ["opus5","fable5","half",null,"",false]) await assert.rejects(assign(s,{...b,model:bad}));
    await assert.rejects(assign(s,b,{mode:"cloud"}));
    await assert.rejects(assign(s,{...b,makerPolicy:undefined}));
    assert.equal((await assign(s,b))[0].job.route,DIRECT);
  }
  const b=requestCut(anime);
  await enqueue(s,await assign(s,b));
  const fp=requestCut({...female,n:2});
  const [girl]=await enqueue(s,await assign(s,fp,{now:now+5}));
  assert.equal(girl.route,FEMALE);
  await assert.rejects(assign(s,requestCut({editStyle:"girlpower",n:2}),{now:now+6}),e=>e.status===400); /* gone */
  await assert.rejects(assign(s,{...fp,direction:{reference:"library"}}));
  const got=await claim(s,{direct:0});
  assert.equal(got.id,girl.id);
  assert.equal(got.model,"codex");
  assert.equal(await claim(s,{direct:1,female:0}),null);
  const untouched=(await s.get(E.QUEUE,{type:"json"})).waiting;
  assert.equal(untouched.length,1);
});
test("feedback requires an actual reviewed render and keeps the original unmodified",async()=>{
  const s=memoryDesk();
  const [j]=await enqueue(s,await assign(s,requestCut(anime)));
  await claim(s);
  const edits=reviewed(j.id,j.song,j.styles[0]);
  const b={job:j.id,edit:edits[0].name,request:"f".repeat(32),feedback:"Keep the timing and move the mask."};
  const rev=(patch={})=>D.revision(s,{...b,...patch},now+5000,"Owner");
  await assert.rejects(rev());
  const done=statusOf({job:j.id,state:"done",done:1,edits});
  for (const patch of [{worker:"other"},{route:FEMALE},{edits:[]},{edits:[{...edits[0],preview:""}]},{edits:[{...edits[0],recipe:{...edits[0].recipe,variant:"ae-codex"}}]}])
    await assert.rejects(E.workerUpdate(s,{...done,...patch},now+10));
  await E.workerUpdate(s,done,now+20);
  await assert.rejects(rev({feedback:" "}));
  await assert.rejects(rev({edit:"other"}));
  const [newCut]=await enqueue(s,await rev());
  assert.deepEqual(newCut.direction.previous,{job:j.id,edit:b.edit});
  assert.equal(newCut.direction.feedback,b.feedback);
  assert.equal(newCut.n,1);
  assert.equal(newCut.route,DIRECT);
  assert.equal((await s.get("jobs/"+j.id+".json",{type:"json"})).state,"done");
  await s.setJSON("decision/"+b.edit+".json",{id:b.edit,choice:"approve"});
  await assert.rejects(rev());
});

test("temporary upload bytes stay until the claiming mini confirms the verified archive", async()=>{
  const s=memoryDesk(), b=await reference(s);
  const [rec]=await enqueue(s,await assign(s,b));
  const {id,fingerprint}=b.direction;
  const got={worker:"mac-mini",route:DIRECT,job:rec.id,id,fingerprint,size:fakeMovie.length,sha256:sha(fakeMovie)};
  const ack=(patch={})=>D.stored(s,{...got,...patch},now+1200);
  const parts=async()=>(await s.list({prefix:"direction/data/"})).blobs.length;
  await assert.rejects(ack());
  await claim(s);
  for (const patch of [{worker:"other"},{job:"jnonexistent"},{size:2},{id:"bad"},{sha256:"no"},{fingerprint:sha("other")},{route:FEMALE}])
    await assert.rejects(ack(patch));
  assert.equal(await parts(),2);
  assert.equal((await ack()).cleared,true);
  assert.equal((await ack()).cleared,true);
  assert.equal(await parts(),0);
  await assert.rejects(ack({sha256:sha("another")}));
  await assert.rejects(D.fetchPart(s,rec.id,"mac-mini",0));
  const [retry]=await assign(s,b);
  assert.equal(retry.key,rec.id);
  assert.equal(retry.job.direction.reference.fingerprint,fingerprint);
});

test("incomplete or conflicting status reports cannot stop, advance or complete the assignment",async()=>{
  const s=memoryDesk();
  const [rec]=await enqueue(s,await assign(s,requestCut({...anime,n:2})));
  await claim(s);
  const [a,z]=reviewed(rec.id,rec.song,rec.styles[0],2);
  const post=b=>E.workerUpdate(s,statusOf({job:rec.id,...b}),now+1000);
  for(const b of [{done:1},{state:"done",done:2,edits:[a,a]},{stopped:true,edits:[a]},{state:"done",done:1,edits:[a]},
    {state:"queued"},{done:-1},{done:1.5},{edits:[{...a,recipe:{...a.recipe,style:"movie-lyric"}}]}])
    await assert.rejects(post(b));
  assert.ok((await post({stopped:true})).ignored);
  assert.equal((await s.list({prefix:"edit/"})).blobs.length,0);
  await post({state:"rendering",edits:[a],done:1});
  await assert.rejects(post({done:0}));
  const last=await post({state:"done",done:2,edits:[z]});
  assert.equal(last.job.done,2);
  assert.equal(last.job.edits.length,2);
});

test("a queue of unavailable Movie and Anime jobs cannot hide eligible Female Power work",async()=>{
  const s=memoryDesk(), queued=[];
  for(let i=0;i<14;i++){
    const [rec]=await enqueue(s,await assign(s,requestCut(i%2?anime:movie),{now:now+i}));
    queued.push(rec.id);
  }
  const [available]=await enqueue(s,await assign(s,requestCut(female),{now:now+50}));
  const got=await claim(s,{direct:0});
  assert.equal(got.id,available.id);
  assert.deepEqual((await s.get(E.QUEUE,{type:"json"})).waiting,queued);
});

test("actual HTTP boundary rejects stale Make and unsigned references and serves a verified part only to this claim",async()=>{
  const s=memoryDesk(), people=memoryDesk();
  const base="https://hq.example.test";
  const config={ADMIN_KEY:sha("testing"),EDITS_WORKER_TOKEN:sha("offline"),EDITS_WORKER_MODE:"mac",
    EDITS_DRIVE_FOLDER_ID:"fake-folder",GOOGLE_SA_KEY:"offline"};
  const session=await makeSession(config.ADMIN_KEY,now);
  const drive={async path(root,p){return p==="0 Songs"?"testSongFolder":null;},
    async folders(){return [{id:"FOLDERSONG0000",name:"loveyou"}];},
    async named(ids,name){return name==="timings.json"?[{id:"timingsData100",parents:["FOLDERSONG0000"]}]:[];},
    async list(){return [];}};
  async function send(path,body,access="owner",prod=true,origin=base){
    const headers=access==="worker"?{Authorization:"Bearer "+config.EDITS_WORKER_TOKEN}:
      access==="owner"?{cookie:"__Host-bs_admin="+session,origin}:{};
    if(Buffer.isBuffer(body)) headers["X-Chunk-Sha256"]=sha(body);
    const req=new Request(base+"/api/edits/"+path,{method:body?"POST":"GET",headers,
      body:body?(Buffer.isBuffer(body)?body:JSON.stringify(body)):undefined});
    return handleEdits(req,{prod,env:key=>config[key],auth:()=>people,now:()=>now,drive,store:()=>s,
      stats:()=>memoryDesk(),fetch(){throw Error("No external access");}});
  }
  async function take(...args){
    const res=await send(...args);const raw=await res.text();
    assert.equal(res.status,200,raw.slice(0,200));
    return JSON.parse(raw);
  }
  const init={format:"mp4",size:96};
  assert.notEqual((await send("direction/begin",init,"none")).status,200);
  assert.equal((await send("direction/begin",init,"owner",false)).status,404);
  assert.equal((await send("direction/begin",init,"owner",true,"https://other.invalid")).status,403);
  const file=await take("direction/begin",init),bytes=fakeMovie.subarray(0,init.size);
  await take("direction/chunk?id="+file.id+"&i=0",bytes);
  const meta={id:file.id,fingerprint:sha(sha(bytes))};
  await take("direction/finish",meta);
  const beat={worker:"mac-mini",free:true,...editor,styles:opts.workerStyles,library:{anime:{films:4}}};
  await take("poll",beat,"worker");
  assert.equal((await send("jobs",{...anime,model:"opus5"})).status,409);
  const req={...requestCut(anime),direction:{reference:"file",...meta,film:"Selected movie",note:"private brief"}};
  const {job}=await take("jobs",req);
  assert.equal(job.direction,undefined);
  assert.equal(job.reference,"file");
  const part="direction/part?worker=mac-mini&job="+job.id+"&i=0";
  assert.equal((await send(part,null,"worker")).status,404);
  const held=await take("poll",beat,"worker");
  assert.equal(held.job.direction.note,"private brief");
  assert.equal((await send(part)).status,401);
  assert.equal((await send(part,null,"worker",false)).status,404);
  const got=await send(part,null,"worker");
  assert.equal(got.status,200);
  assert.equal(got.headers.get("x-chunk-sha256"),sha(bytes));
  assert.equal(sha(Buffer.from(await got.arrayBuffer())),sha(bytes));
  const receipt={...meta,worker:beat.worker,job:job.id,route:DIRECT,size:bytes.length,sha256:sha(bytes)};
  assert.equal((await send("direction/stored",receipt)).status,401);
  assert.equal((await take("direction/stored",receipt,"worker")).stored,true);
  assert.equal((await send(part,null,"worker")).status,404);
  const edits=reviewed(job.id,job.song,job.styles[0]);
  assert.equal((await send("status",{job:job.id,state:"done",edits,done:1},"worker")).status,409);
  await take("status",statusOf({job:job.id,state:"done",edits,done:1}),"worker");
  const rev=await take("direction/revise",{job:job.id,edit:edits[0].name,request:"b".repeat(32),feedback:"Keep the second mask longer."});
  assert.ok(rev.job.revision);
  assert.equal(rev.job.direction,undefined);
  const follow=await take("poll",beat,"worker");
  assert.equal(follow.job.direction.reference.fingerprint,meta.fingerprint);
  assert.equal(follow.job.direction.previous.edit,edits[0].name);
});

test("Movie, including each member of Mix, revisions and retries, always requests portrait",async()=>{
  for (const body of [movie,{...movie,editStyle:"flow"},{...movie,editStyle:"lyric"},
    {vibe:"heartbreak",look:"mix",song:"touchme",n:6,lang:"en"}]) {
    const s=memoryDesk(), orders=await assign(s,requestCut(body));
    if(body.look==="mix")assert.ok(orders.length>1);
    assert.ok(orders.every(({job:j})=>j.group==="movie" && j.frame==="tall" && j.route===DIRECT));
    await enqueue(s,orders);
    const got=await claim(s), editions=reviewed(got.id,got.song,got.styles[0],got.n);
    assert.equal(got.frame,"tall");
    const wrong={...editions[0],recipe:{...editions[0].recipe,frame:"wide"}};
    await assert.rejects(E.workerUpdate(s,statusOf({job:got.id,edits:[wrong]}),now+11),/verified preview/);
    await E.workerUpdate(s,statusOf({job:got.id,edits:editions,state:"done",done:got.n}),now+12);
    const [revision]=await D.revision(s,{job:got.id,edit:editions[0].name,request:"a".repeat(32),
      feedback:"Watch the edges in the opening."},now+13,"Owner");
    assert.equal(revision.job.frame,"tall");
  }
  const s=memoryDesk();
  await enqueue(s,await assign(s,requestCut(movie)));
  const got=await claim(s);
  await E.workerUpdate(s,statusOf({job:got.id,state:"failed",done:0}),now+15);
  const [retry]=await D.retry(s,{job:got.id,request:"b".repeat(32)},now+16,"Owner");
  assert.equal(retry.job.frame,"tall");
});
test("a reconnect can resend an identical review, never a different file or recipe behind that name",async()=>{
  const s=memoryDesk();
  await enqueue(s,await assign(s,requestCut(movie)));
  const a=await claim(s), [e]=reviewed(a.id,a.song,a.styles[0]);
  const post=(edits,time)=>E.workerUpdate(s,statusOf({job:a.id,edits,state:"rendering",done:1}),now+time);
  const receipt=()=>s.get("edit/"+e.name+".json",{type:"json"});
  await Promise.all([post([e],1),post([e],2)]);
  const first=await receipt();
  await post([e],3);
  assert.deepEqual(await receipt(),first);
  for(const patch of [{preview:"otherPreview"},{file:"otherMaster"},{recipe:{...e.recipe,film:"changed"}}])
    await assert.rejects(post([{...e,...patch}],5),err=>err.code==="review-conflict");
  await assert.rejects(E.workerUpdate(s,{edits:[e]},now+6),err=>err.code==="review-conflict");
  await E.workerUpdate(s,statusOf({job:a.id,state:"done",done:1}),now+7);
  await enqueue(s,await assign(s,requestCut(movie),{now:now+8}));
  const b=await claim(s);
  const other={...e,recipe:{...e.recipe,job:b.id}};
  await assert.rejects(E.workerUpdate(s,statusOf({job:b.id,edits:[other]}),now+9),err=>err.code==="review-conflict");
  assert.deepEqual(await receipt(),first);
  assert.equal((await claim(s)).done,0);
});
test("restart before the Mac saved the initial claim can acknowledge cancellation without remaking anything",async()=>{
  const s=memoryDesk();
  await enqueue(s,await assign(s,requestCut(anime)));
  const a=await claim(s);
  await E.cancelJob(s,{job:a.id},now+10);
  const next=worker=>E.poll(s,{worker,free:false,...editor},now+12,{mode:"mac"});
  const own=await next("mac-mini");
  assert.deepEqual(own.cancel,[a.id]);
  assert.deepEqual(own.cancelRoutes,{[a.id]:DIRECT});
  assert.equal(own.job,null);
  assert.equal((await next("another")).cancelRoutes,undefined);
  await assert.rejects(E.workerUpdate(s,{job:a.id,stopped:true},now+30));
  await E.workerUpdate(s,statusOf({job:a.id,stopped:true}),now+35);
  assert.deepEqual((await next("mac-mini")).cancel,[]);
});

test("feedback is shown only when the actual Drive master and preview both match the original proof",async()=>{
  const s=memoryDesk();
  await enqueue(s,await assign(s,requestCut(movie)));
  const got=await claim(s),[edit]=reviewed(got.id,got.song,got.styles[0]);
  await E.workerUpdate(s,statusOf({job:got.id,edits:[edit],done:1,state:"done"}),now+5);
  const review=async(revisions,master=edit.file,preview=edit.preview)=>{
    const files=[{name:edit.name+".mp4",id:master},{name:edit.name+".preview.mp4",id:preview}];
    const drive={path:async()=>"folder",list:async()=>files};
    return (await E.reviewList(s,drive,"folder",now+12,{revisions})).items[0].canRevise;
  };
  assert.equal(await review(true),true);
  assert.equal(await review(false),undefined);
  assert.equal(await review(true,"otherMaster12"),undefined);
  assert.equal(await review(true,edit.file,"otherPreview12"),undefined);
  const request={job:got.id,edit:edit.name,feedback:"Reframe the dance at the start.",request:"2".repeat(32)};
  const [cut]=await enqueue(s,await D.revision(s,request,now+18,"Owner"));
  await D.markRevision(s,cut);
  await D.markRevision(s,cut);
  const retry=await D.revision(s,request,now+20,"Owner");
  assert.equal(retry[0].key,cut.id);
  await assert.rejects(D.revision(s,{...request,request:"4".repeat(32)},now+22,"Owner"),/already in Jobs/);
  const drive={path:async()=>"folder",list:async()=>[{name:edit.name+".mp4",id:edit.file},{name:edit.name+".preview.mp4",id:edit.preview}]};
  const item=(await E.reviewList(s,drive,"folder",now+30)).items[0];
  assert.equal(item.changesRequested,true);
  assert.ok(!JSON.stringify(item).includes(request.feedback));
  assert.equal(item.canRevise,undefined);
});
