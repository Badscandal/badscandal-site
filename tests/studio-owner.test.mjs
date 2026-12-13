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
