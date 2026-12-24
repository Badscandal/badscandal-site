import {test} from "node:test";
import assert from "node:assert/strict";
import {memoryDesk} from "../netlify/lib/staff-sample.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as R from "../netlify/lib/yt-release.mjs";
const now=Date.parse("2026-12-13T12:00:15Z"), page="pgsample", edit="sample__movie-flow__test1234", channelId="UC"+"b".repeat(22), account="tiktok:example";
const body={action:"enable",page,channelId,handle:"example"};
const req={account,channelId,page,privacy:"public",claim:"a".repeat(32)};
const settings=[{id:account,platform:"tiktok",page,enabled:true,posting:{on:true}}];
const source={id:"s123",account,platform:"tiktok",page,edit,at:now+3600000,createdAt:now-60000,status:"scheduled",caption:"A title"};
const save=(s,action="enable",extra={})=>U.setStudio(s,now,{...body,action,...extra},settings);
const sync=(s,p)=>s.setJSON("farm/posts.json",{items:[p]});
async function init(post=source){
 const s=memoryDesk();
 await s.setJSON(B.PAGES_KEY,[{id:page,name:"Sample page",family:"movie",tiktok:"example",youtube:"example",instagram:"example",warming:[],access:{youtube:{state:"ok",handle:"example",channelId}}}]);
 await s.setJSON("post/"+edit+".json",{name:edit,state:"taken",size:9,chunks:1,sha256:"a".repeat(64),taken:{page,at:now-70000,platforms:["tiktok","instagram","youtube"]}});
 await sync(s,post);
 return s;
}
async function receipt(s) {
 await sync(s,{...source,status:"posted",postedAt:now+10,verified:"reported"});
 await U.releaseTick(s,memoryDesk(),now+100,{send:()=>assert.fail("Unexpected push"),fetchImpl:()=>assert.fail("Network")});
 return U.macPoll(s,now+200,req);
}
test("owner hands over scheduled files without a bot push and can pause a claimed job",async()=>{
 const s=await init();
 assert.equal((await save(s)).scheduled,1);
 assert.equal((await U.youtubeView(s,now)).channels[0].studio.scheduled,1);
 assert.equal((await U.macPoll(s,now,req)).job,null);
 const {job}=await receipt(s);
 assert.equal(job.post,source.id);
 await save(s,"pause");
 assert.equal((await U.macPoll(s,now+400,req)).job,null);
 await assert.rejects(save(s,"return"));
 await save(s,"resume");
 assert.deepEqual((await U.macPoll(s,now+500,req)).job,job);
 assert.equal((await R.readReleases(s))[0].pushes.length,0);
});
test("owner can undo an unused paused assignment",async()=>{
 const s=await init();
 await save(s);await assert.rejects(save(s));await assert.rejects(save(s,"return"));
 await save(s,"pause");await save(s,"return");
 assert.equal((await B.readPages(s))[0].studioRoute,undefined);
});
test("wrong channel, changed handle and unpaired account fail closed",async()=>{
 const s=await init();
 await assert.rejects(save(s,"enable",{channelId:"UC"+"z".repeat(22)}));
 await assert.rejects(save(s,"enable",{handle:"other"}));
 await assert.rejects(U.setStudio(s,now,body,[]));
 assert.equal((await B.readPages(s))[0].studioRoute,undefined);
});
for (const status of ["posted","failed","cancelled","in_progress"]) test("exclude "+status+" from earlier bookings",async()=>{
 const s=await init({...source,status});
 assert.equal((await save(s)).scheduled,0);
});
test("checking Mac readiness never claims or creates a job",async()=>{
 const s=await init();
 const check=(extra={})=>U.studioReadiness(s,now,{...req,...body,...extra},settings);
 assert.equal((await check()).reason,"unassigned");
 await save(s);
 assert.deepEqual((await check()).bookings[edit],{post:source.id,sha256:"a".repeat(64)});
 for (const mismatch of [{account:"another"},{handle:"other"},{channelId:"unknown"},{privacy:"private"}])
   assert.equal((await check(mismatch)).ready,false);
 await save(s,"pause");
 assert.equal((await check()).ready,false);
 assert.deepEqual(await R.readReleases(s),[]);
});
test("explain a stale or paused source without changing it",async()=>{
 const s=await init(), check=accounts=>U.studioReadiness(s,now,{...req,...body},accounts);
 assert.equal((await check([])).reason,"no active posting source");
 assert.equal((await check(settings.concat(settings))).reason,"multiple posting sources");
 const pages=await B.readPages(s);
 pages[0].warming=["tiktok"];
 await s.setJSON(B.PAGES_KEY,pages);
 assert.equal((await check(settings)).reason,"TikTok marked warming");
 await assert.rejects(save(s));
 assert.equal((await B.readPages(s))[0].studioRoute,undefined);
});
test("an active phone with a matching TikTok can supply a legacy page without changing its settings",async()=>{
 const s=await init(),pages=await B.readPages(s);
 pages[0].warming=["tiktok","instagram"];
 await s.setJSON(B.PAGES_KEY,pages);
 const key="post/"+edit+".json", rec=await s.get(key,{type:"json"});
 rec.taken.platforms=["youtube"];
 await s.setJSON(key,rec);
 const phone=[{...settings[0],confirmedPosting:true}];
 assert.equal((await U.setStudio(s,now,body,phone)).scheduled,1);
 assert.equal((await U.studioReadiness(s,now,{...req,...body},phone)).ready,true);
 assert.deepEqual((await B.readPages(s))[0].warming,["tiktok","instagram"]);
 assert.equal((await U.macPoll(s,now,req)).job,null);
 assert.equal((await receipt(s)).job.post,source.id);
});
test("phone proof requires current posting status, recent contact and a completed TikTok",async()=>{
 const F=await import("../netlify/lib/farm.mjs");
 const s=await init();
 await s.setJSON(F.SETTINGS,{accounts:settings});
 const check=async(status,at=now)=>{
   await s.setJSON(F.STATE,{at,accounts:{[account]:{status,at}}});
   return (await F.studioSources(s,now))[0].confirmedPosting;
 };
 assert.equal(await check("posting"),false);
 await sync(s,{...source,status:"posted",postedAt:now-1000});
 assert.equal(await check("warming"),false);
 assert.equal(await check("posting",now-360000),false);
 assert.equal(await check("posting"),true);
});

const late=now+31*60000;
async function timeoutFixture(state) {
 const s=await init();
 await save(s);
 const {job}=await receipt(s);
 const resume={id:job.id,edit,at:job.at,post:job.post,sha256:job.sha256,checkedInStudio:true};
 if(state) assert.ok((await U.macReport(s,now+300,{...req,id:job.id,state,reason:"unknown outcome",videoId:state==="processing"?"abcdefghijk":""})).ok);
 await U.releaseTick(s,memoryDesk(),late,{send:()=>assert.fail("Unexpected push"),fetchImpl:()=>assert.fail("Network")});
 return {s,job,resume};
}
test("a read-only check and exact same-owner recovery leave one selection",async()=>{
 const {s,job,resume}=await timeoutFixture();
 const check=extra=>U.studioReadiness(s,late,{...req,...body,check:resume,...extra},settings);
 const before=await R.readReleases(s);
 assert.equal((await check()).check,"timed_out");
 assert.equal((await check({claim:"b".repeat(32)})).check,"review");
 assert.deepEqual(await R.readReleases(s),before);
 assert.deepEqual((await U.macPoll(s,late,{...req,resume})).job,job);
 assert.equal((await U.macPoll(s,late,{...req,resume})).job,null);
 const selecting={...req,id:job.id,state:"selecting"};
 assert.ok((await U.macReport(s,late,selecting)).ok);
 assert.ok((await U.macReport(s,late,selecting)).error);
 assert.equal((await check()).check,"review");
 assert.ok((await U.macReport(s,late,{...selecting,state:"processing",videoId:"abcdefghijk"})).ok);
});
test("no recovery with different proof, missing checks, changed source, late or outside hours",async()=>{
 const {s,resume}=await timeoutFixture();
 for(const change of [{checkedInStudio:false},{at:now},{sha256:"f".repeat(64)},{edit:"other"},{post:"another"},{id:"other"}])
  assert.equal((await U.macPoll(s,late,{...req,resume:{...resume,...change}})).job,null);
 for(const change of [{account:"other"},{page:"other"},{claim:"b".repeat(32)},{privacy:"private"},{channelId:"UC"+"z".repeat(22)}])
  assert.equal((await U.macPoll(s,late,{...req,resume,...change})).job,null);
 for(const t of [now+12*3600000,now+86401000]) assert.equal((await U.macPoll(s,t,{...req,resume})).job,null);
 await sync(s,{...source,status:"posted",postedAt:now+10,verified:"reported",caption:"Changed"});
 assert.equal((await U.macPoll(s,late,{...req,resume})).job,null);
 assert.equal((await R.readReleases(s))[0].blocked,"unknown outcome");
});
for(const state of ["selecting","processing","review"]) test("no transfer retry after "+state,async()=>{
 const {s,resume}=await timeoutFixture(state);
 assert.equal((await U.macPoll(s,late,{...req,resume})).job,null);
});
test("the operator can restrict new claims to eligible phone receipts",async()=>{
 const s=await init();
 await save(s);
 await sync(s,{...source,status:"posted",postedAt:now+10,verified:"reported"});
 await U.releaseTick(s,memoryDesk(),now+100,{send:()=>assert.fail("Unexpected push")});
 const check={edit,post:source.id,sha256:"a".repeat(64),at:now+10};
 assert.equal((await U.studioReadiness(s,now+150,{...body,...req,claim:"",check},settings)).check,"waiting");
 assert.equal((await U.macPoll(s,now+200,{...req,posts:[]})).job,null);
 assert.equal((await U.macPoll(s,now+200,{...req,posts:["different"]})).job,null);
 assert.equal((await U.macPoll(s,now+200,{...req,posts:[source.id]})).job.post,source.id);
});

test("Mac health requires the exact public receipt, current operator, working route and no active problems",async()=>{
 const s=await init();
 await save(s);
 const {job}=await receipt(s), videoId="abcdefghijk", at=now+800;
 const report={...req,id:job.id,videoId};
 const light=async (t=at)=>(await U.youtubeView(s,t)).channels[0].light;
 const pulse={channels:[channelId],status:"ok"};
 assert.ok((await U.studioPulse(s,now+210,pulse)).ok);
 assert.equal((await light()).state,"first");
 assert.ok((await U.macReport(s,now+300,{...report,state:"processing"})).ok);
 assert.equal((await light()).state,"first");
 assert.ok((await U.macReport(s,now+400,{...report,state:"live"})).ok);
 const good=await light();
 assert.deepEqual([good.tone,good.text,good.videoId,good.verifiedAt],["ok","Verified working",videoId,now+400]);
 assert.equal((await U.lauraChannelsRead(s,at)).counts.green,1);
 assert.equal((await light(at+16*60000)).state,"offline");
 assert.ok((await U.studioPulse(s,at,{...pulse,status:"stale"})).ok);
 assert.equal((await light()).tone,"warn");
 await U.studioPulse(s,at,pulse);
 assert.equal((await light()).tone,"ok");
 await s.setJSON(U.ISSUES_KEY,[{platform:"youtube",page,type:"verify",at}]);
 assert.equal((await light()).tone,"bad");
 await s.setJSON(U.ISSUES_KEY,[]);
 await R.updateReleases(s,l=>{l[0].mac.channelId="UC"+"f".repeat(22);return true;});
 assert.equal((await light()).state,"first");
 await save(s,"pause");
 assert.equal((await light()).state,"paused");
});
test("a later confirmed Mac receipt supersedes technical issues only and preserves the failed booking",async()=>{
 const s=await init(); await save(s);
 const {job}=await receipt(s),videoId="abcdefghijk", at=now+800;
 const issue={platform:"youtube",page,at:now+150,type:"other",note:"Mac offline, routing mismatch"};
 await s.setJSON(U.ISSUES_KEY,[issue]);
 await U.studioPulse(s,now+210,{channels:[channelId],status:"ok"});
 const light=async()=>(await U.youtubeView(s,at)).channels[0].light;
 assert.equal((await light()).state,"issue");
 await U.macReport(s,now+300,{...req,id:job.id,videoId,state:"processing"});
 assert.equal((await light()).state,"issue");
 await U.macReport(s,now+400,{...req,id:job.id,videoId,state:"live"});
 assert.equal((await light()).state,"verified");
 assert.equal((await s.get(U.ISSUES_KEY,{type:"json"}))[0].fixedAt,now+400);
 await s.setJSON(U.ISSUES_KEY,[issue]);
 assert.equal((await light()).state,"verified");
 for (const change of [{at:now+500},{note:"Check a different issue"},{note:"Mac offline and copyright strike"},{type:"account_warning"},{type:"missing_file"}]) {
   await s.setJSON(U.ISSUES_KEY,[{...issue,...change}]);
   assert.equal((await light()).state,"issue");
   assert.match((await light()).reason,/Dublin/);
 }
});
test("a missed Studio job does not look green or get handed to the previous operator",async()=>{
 const {s}=await timeoutFixture();
 const v=await U.youtubeView(s,late);
 assert.deepEqual([v.channels[0].light.state,v.laura.rows[0].light],["blocked","orange"]);
 assert.deepEqual(U.channelsToFix(v.laura),[]);
 const q=await U.uploadQueue(s,late,{bot:"Laura"});
 assert.doesNotMatch(JSON.stringify(q.groups),/pushes you each one/);
});
test("no receipt, private identifier, or route changes via health reporting",async()=>{
 const s=await init();
 await save(s);
 for (const channels of [[],[channelId,channelId],["wrong"],["UC"+"q".repeat(22)]])
  assert.ok((await U.studioPulse(s,now,{channels,status:"ok"})).error);
 assert.ok((await U.studioPulse(s,now,{channels:[channelId],status:"verified"})).error);
 assert.ok((await U.studioPulse(s,now,{channels:[channelId],status:"ok",videoId:"abcdefghijk"})).ok);
 assert.deepEqual(await R.readReleases(s),[]);
 assert.equal((await U.youtubeView(s,now)).channels[0].light.state,"first");
});
test("a fresh check cannot hide a delayed Mac handoff or a pending local receipt",async()=>{
 const s=await init();
 await save(s);
 await receipt(s);
 await U.studioPulse(s,late,{channels:[channelId],status:"ok"});
 assert.equal((await U.youtubeView(s,late)).channels[0].light.state,"late");
});

test("a held private draft stays transfer-locked, even during one approved publication of the exact ID",async()=>{
 const s=await init(); await save(s);
 const {job}=await receipt(s),videoId="abcdefghijk", t=now+61*60000;
 const ticket={...req,id:job.id,videoId};
 const report=(state,at,extra={})=>U.macReport(s,at,{...ticket,state,...extra});
 const intent={...ticket,handle:"example",state:"existing",ownerApproved:true,privateDraftChecked:true,
    duplicateCheck:true,fieldsChecked:true,check:{id:job.id,edit,at:job.at,post:job.post,sha256:job.sha256}};
 const ask=(extra={},time=t)=>U.existingDraftIntent(s,time,{...intent,...extra},settings);
 assert.ok((await report("selecting",now+300,{videoId:""})).ok);
 assert.ok((await report("processing",now+400)).ok);
 assert.ok((await ask()).error);
 assert.ok((await report("review",now+41*60000,{reason:"unknown outcome"})).ok);
 assert.ok((await report("live",t,{existing:true})).error);
 for (const bad of [{ownerApproved:false},{privateDraftChecked:false},{duplicateCheck:false},{fieldsChecked:false},
   {check:{...intent.check,post:"other"}},{check:{...intent.check,sha256:"f".repeat(64)}},{handle:"other"},
   {privacy:"private"},{videoId:"ABCDEFghijk"},{claim:"b".repeat(32)}]) assert.ok((await ask(bad)).error);
 assert.ok((await ask({},now+25*3600000)).error);
 assert.deepEqual(await ask(),{ok:true,videoId,until:t+120000});
 assert.ok((await ask()).error);
 assert.equal((await U.macPoll(s,t+1,req)).job,null);
 assert.ok((await report("selecting",t+50,{videoId:""})).error);
 assert.ok((await report("live",t+100)).error);
 assert.ok((await report("live",t+150,{existing:true,videoId:"zbcdefghijk"})).error);
 assert.ok((await report("live",t+200,{existing:true})).ok);
 assert.ok((await report("live",t+201,{existing:true})).ok);
 const [x]=await R.readReleases(s);
 assert.ok(x.doneAt && x.reviewAt && x.existingIntent);
 assert.equal(x.videoId,videoId);
 assert.ok((await ask()).error);
});
test("check the same draft without claiming, selecting or disclosing a different upload",async()=>{
 const s=await init();
 await save(s);
 const {job}=await receipt(s);
 const videoId="abcdefghijk", t=now+6*60000;
 const proof={id:job.id,edit,at:job.at,post:job.post,sha256:job.sha256,videoId};
 const check=(fields={},extra={},when=t)=>U.studioReadiness(s,when,{...req,...body,check:{...proof,...fields},...extra},settings);
 const report=(state,at)=>U.macReport(s,at,{...req,id:job.id,state,videoId:state==="selecting"?"":videoId});
 assert.ok((await report("selecting",now+300)).ok);
 assert.equal((await check()).check,"review");
 assert.ok((await report("processing",now+400)).ok);
 const before=await R.readReleases(s);
 assert.equal((await check()).check,"draft");
 for(const bad of [{videoId:"XXXXXXXXXXX"},{videoId:""},{id:"other"}]) assert.equal((await check(bad)).check,"review");
 assert.equal((await check({},{claim:"b".repeat(32)})).check,"review");
 assert.equal((await check({},{},now+41*60000)).check,"review");
 assert.deepEqual(await R.readReleases(s),before);
 assert.ok((await report("selecting",t+50)).error);
 assert.ok((await report("review",t+100)).ok);
 assert.equal((await check({},{},t+200)).check,"review");
});

test("the two API routes survive an upgrade and still require TikTok confirmation",async()=>{
 const s=await init();
 await save(s);
 const [first]=await B.readPagesStrict(s), other="UC"+"p".repeat(22);
 await s.setJSON(B.PAGES_KEY,[first,{...first,id:"pgother",youtube:"other",tiktok:"other",studioRoute:{...first.studioRoute,account:"tiktok:other",handle:"other",channelId:other}}]);
 const pulse={channels:[channelId,other],status:"ok",apiAccess:{[channelId]:"ready",[other]:"ready"}};
 await s.setJSON("banks/studio-pulse.json",{...pulse,apiOnly:true,at:now});
 assert.deepEqual((await U.youtubeView(s,now)).channels.map(c=>c.delivery),["api","api"]);
 assert.ok((await U.studioPulse(s,now+1,pulse)).ok);
 assert.equal((await U.macPoll(s,now+2,req)).job,null);
 const {job}=await receipt(s);
 assert.equal(job.post,source.id);
 await save(s,"pause");
 assert.equal((await U.macPoll(s,now+400,req)).job,null);
 await save(s,"resume");
 assert.deepEqual((await U.macPoll(s,now+500,req)).job,job);
 assert.equal((await U.macPoll(s,now+501,{...req,claim:"f".repeat(32)})).job,null);
 await U.studioPulse(s,now+502,{...pulse,apiAccess:{[channelId]:"check",[other]:"ready"}});
 assert.equal((await U.macPoll(s,now+503,req)).job,null);
 await U.studioPulse(s,now+504,pulse);
 assert.deepEqual((await U.macPoll(s,now+505,req)).job,job);
 assert.equal((await U.macPoll(s,now+16*60000,req)).job,null);
});
