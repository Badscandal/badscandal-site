import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import {test,afterEach} from "node:test";
import assert from "node:assert/strict";
import {memoryDesk} from "../netlify/lib/staff-sample.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as R from "../netlify/lib/yt-release.mjs";
import {eligible} from "../netlify/lib/mac-shorts.mjs";
const now=Date.parse("2026-12-13T12:00:15Z"), page="pgexample1", name="touchme__movie-flow__test1234", channelId="UC"+"a".repeat(22), account="tiktok:example";
const post={id:"s123",account,platform:"tiktok",page,edit:name,createdAt:now-60000,status:"posted",verified:"pending",postedAt:now-2000,caption:"Example caption"};
const req={channelId,claim:"a".repeat(32),privacy:"private"};
const saved=process.env.MAC_SHORTS_ROUTES;
afterEach(()=>{if(saved===undefined)delete process.env.MAC_SHORTS_ROUTES;else process.env.MAC_SHORTS_ROUTES=saved;});
async function fixture(opts={}) {
 const s=memoryDesk(),at=now-60000;
 process.env.MAC_SHORTS_ROUTES=JSON.stringify({[page]:{channelId,account,privacy:"private",since:new Date(now-90000).toISOString(),...opts.route}});
 await s.setJSON(B.PAGES_KEY,[{id:page,name:"Sample page",family:"movie",tiktok:"example",youtube:"example",instagram:"example",warming:[],access:{youtube:{state:"ok",handle:"example",channelId}}}]);
 await s.setJSON("post/"+name+".json",{name,state:"taken",size:9,chunks:1,sha256:"a".repeat(64),taken:{page,at,platforms:["tiktok","instagram","youtube"]}});
 await s.setJSON("farm/posts.json",{items:[{...post,...opts.post},{...post,id:"s456",platform:"instagram",account:"instagram:example",status:"scheduled",postedAt:null}]});
 await U.releaseTick(s,memoryDesk(),now,{send:()=>assert.fail("Unexpected push"),fetchImpl:()=>assert.fail("Network")});
 return s;
}
test("a TikTok receipt while Instagram waits assigns just the Mac and supports claim replay",async()=>{
 const s=await fixture(), {job}=await U.macPoll(s,now,req);
 assert.equal(job?.post,post.id);
 assert.deepEqual((await U.macPoll(s,now,req)).job,job);
 assert.equal((await U.macPoll(s,now,{...req,claim:"b".repeat(32)})).job,null);
 assert.equal((await R.readReleases(s))[0].pushes.length,0);
 await assert.rejects(U.uploadDone(s,now,{bot:"Laura",edit:name,result:"failed",note:"No"}),/Mac Mini/);
});
for (const [label,opts] of Object.entries({failed:{post:{status:"failed"}},wrong:{post:{account:"tiktok:other"}},hidden:{post:{verified:"not_visible"}},old:{route:{since:new Date(now).toISOString()}},unmapped:{route:{channelId:"UC"+"z".repeat(22)}}})) {
 test(label+" cannot release",async()=>assert.equal((await U.macPoll(await fixture(opts),now,req)).job,null));
}
test("private never projects a public receipt",async()=>{
 const s=await fixture(),{job}=await U.macPoll(s,now,req);
 const r={...req,id:job.id,videoId:"abcdefghijk"};
 assert.ok((await U.macReport(s,now,{...r,state:"live"})).error);
 assert.ok((await U.macReport(s,now,{...r,state:"private"})).ok);
 assert.equal((await U.macPoll(s,now,req)).job,null);
 assert.deepEqual(await U.uploadRowsFor(s,now),{});
});
test("public confirmation is replayable and stats do not require a second upload",async()=>{
 const s=await fixture({route:{privacy:"public"}}),{job}=await U.macPoll(s,now,{...req,privacy:"public"});
 const r={...req,id:job.id,videoId:"abcdefghijk",state:"live"};
 assert.ok((await U.macReport(s,now,{...r,claim:"c".repeat(32)})).error);
 for (const state of ["processing","live","live"]) assert.ok((await U.macReport(s,now,{...r,state})).ok);
 assert.ok((await U.macReport(s,now,{...r,state:"stats",views:217})).ok);
 const rel=(await R.readReleases(s))[0];
 assert.equal(rel.stats.views,217);
 assert.equal(rel.result,"uploaded");
 assert.equal((await U.macPoll(s,now,{...req,privacy:"public"})).job,null);
 const seen=await B.readSeen(s,["2026-12"]);
 assert.equal(seen.filter(x=>x.edit===name && x.platform==="youtube").length,1);
});
test("Dublin hours, cross-channel gap, daily cap and pause after route removal",async()=>{
 const s=await fixture(),x=(await R.readReleases(s))[0];
 assert.equal(eligible(x,now+12*3600000,[],[]),false);
 const row={platform:"youtube",result:"uploaded",page,at:now-3600000};
 assert.equal(eligible(x,now,[row,row,row],[]),false);
 assert.equal(eligible(x,now,[{...row,page:"other",at:now-30000}],[]),false);
 delete process.env.MAC_SHORTS_ROUTES;
 assert.equal((await U.macPoll(s,now,req)).job,null);
});
test("an uncertain phone result and missing timestamps never release a Short",async()=>{
 for (const p of [{verified:"unknown"},{postedAt:null,ranAt:now},{postedAt:now+1}]) {
  const s=await fixture({post:p});
  assert.equal((await U.macPoll(s,now,req)).job,null);
 }
});
test("an abandoned claim goes to review and stays with its original owner",async()=>{
 const s=await fixture(), t=now+31*60000;
 assert.ok((await U.macPoll(s,now,req)).job);
 await U.releaseTick(s,memoryDesk(),t,{send:()=>assert.fail("Unexpected push"),fetchImpl:()=>assert.fail("Network")});
 assert.equal((await U.macPoll(s,t,req)).review,true);
 assert.equal((await U.macPoll(s,t,{...req,claim:"b".repeat(32)})).job,null);
});
test("failure to read existing evidence holds the handoff",async()=>{
 const s=await fixture(),get=s.get.bind(s);
 s.get=async(k,opt)=>{if(k.startsWith("banks/seen/"))throw Error("Read interrupted");return get(k,opt);};
 await assert.rejects(U.macPoll(s,now,req),/Read interrupted/);
});
test("deadlines follow a scheduled post, manual collection and actual YouTube eligibility separately",()=>{
 const take={edit:name,page,at:now-86400000*4,platforms:["tiktok","instagram","youtube"]};
 const due=now+3600000, rec=B.withDeadlines(take,[{...post,status:"scheduled",at:due}],[{page,edit:name,plannedAt:now,releaseAt:due+30000}]);
 const v=B.trackView(rec,{id:page,tiktok:"example",youtube:"example",instagram:"example"},[],now);
 assert.equal(v.platforms.tiktok.state,"waiting");
 assert.equal(v.platforms.instagram.state,"missing");
 assert.equal(v.platforms.youtube.dueAt,due+30000);
 assert.equal(v.platforms.youtube.state,"waiting");
});
test("an enabled channel preview names the route without exposing its connection details",async()=>{
 const s=await fixture(), pg=(await B.readPages(s))[0];
 assert.equal(U.previewOwner(pg,now),"private");
 assert.equal(U.previewOwner(pg,now-90001),null);
 assert.equal(U.previewOwner({...pg,access:{}},now),"review");
});
test("an inconclusive check cannot become a green light even after the phone reports posting",async()=>{
 const s=await fixture(),pg=(await B.readPages(s))[0],rec=await s.get("post/"+name+".json",{type:"json"});
 const v=U.lightsFor(rec,pg,[],[{...post,verified:"unknown"}],{},[],now);
 assert.equal(v.lights.find(x=>x.platform==="tiktok").state,"problem");
 assert.equal(v.green,false);
});
test("an interrupted second receipt is recoverable even with a concurrent release tick",async()=>{
 const s=await fixture({route:{privacy:"public"}}),{job}=await U.macPoll(s,now,{...req,privacy:"public"});
 const r={...req,id:job.id,videoId:"abcdefghijk",state:"live"};
 const set=s.setJSON.bind(s);
 s.setJSON=async(k,...args)=>{if(k.startsWith("banks/seen/"))throw Error("Write interrupted");return set(k,...args);};
 await assert.rejects(U.macReport(s,now,r),/Write interrupted/);
 s.setJSON=set;
 await U.releaseTick(s,memoryDesk(),now+1,{send:()=>assert.fail("Unexpected push"),fetchImpl:()=>assert.fail("Network")});
 assert.ok((await U.macReport(s,now+2,r)).ok);
 assert.equal((await B.readSeen(s,["2026-12"])).length,1);
 assert.equal((await R.readReleases(s))[0].doneAt,now);
});
test("a channel marked lost after planning is held even if its ID still matches",async()=>{
 const s=await fixture(),pg=(await B.readPages(s))[0];
 pg.access.youtube.state="lost";
 await s.setJSON(B.PAGES_KEY,[pg]);
 assert.equal((await U.macPoll(s,now,req)).job,null);
});
test("a repeated poll cannot recycle a completed claim for a later edit",async()=>{
 const s=await fixture();
 const x=(await R.readReleases(s))[0];
 await R.updateReleases(s,list=>{list.push({...x,edit:"earlier",id:"past",doneAt:now-86400000,claim:req.claim});return true;});
 assert.equal((await U.macPoll(s,now,req)).job,null);
});

test("one previously booked edit can switch only after its exact TikTok posts",async()=>{
 const route={since:new Date(now-3000).toISOString(),bookings:{[name]:{post:post.id,sha256:"a".repeat(64)}}};
 const s=await fixture({route});
 for(const change of [{page:"pgdifferent"},{account:"tiktok:other"}])
    assert.equal((await U.macPoll(s,now,{...req,page,account,...change})).job,null);
 assert.equal((await U.macPoll(s,now,{...req,page,account})).job?.post,post.id);
});
for (const [label,booking] of Object.entries({
  different:{post:"s999",sha256:"a".repeat(64)},
  altered:{post:post.id,sha256:"b".repeat(64)},
  earlier:{post:post.id,sha256:"a".repeat(64)}
})) test("scheduled cutover refuses "+label+" evidence",async()=>{
 const route={since:new Date(now-(label==="earlier"?1000:3000)).toISOString(),bookings:{[name]:booking}};
 const s=await fixture({route});
 assert.equal((await U.macPoll(s,now,req)).job,null);
});
test("two releases cannot claim the same Studio upload",async()=>{
 const s=await fixture(),{job}=await U.macPoll(s,now,req);
 const videoId="abcdefghijk";
 await R.updateReleases(s,l=>{l.push({...l[0],id:"yexample2",edit:"another",claim:"b".repeat(32),videoId});return true;});
 assert.ok((await U.macReport(s,now,{...req,id:job.id,state:"processing",videoId})).error);
 assert.equal((await R.readReleases(s)).find(x=>x.id===job.id).videoId,undefined);
});
