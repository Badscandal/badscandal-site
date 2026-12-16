import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as B from "../netlify/lib/banks.mjs";

const now = Date.parse("2026-12-14T12:06:00Z");
const page = "pgexample", account = "tiktok:original", handle = "samplechannel", tiktok = "current";
const channelId = "UC" + "e".repeat(22), checkedAt = now-1000;
const accounts = [{id:account,platform:"tiktok",handle:tiktok,page,enabled:true,posting:{on:true}}];
const report = {page,handle,tiktok,account,channelId,checkedAt,content:true,shorts:true,canUpload:true,role:"manager"};
const action = {action:"enable",page,channelId,handle,observedAt:checkedAt};
async function setup(extra = {}) {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY,[{id:page,name:"Sample",family:"movie",tiktok,youtube:handle,warming:[],...extra}]);
  await store.setJSON("farm/settings.json",{accounts});
  return store;
}
const current = async s => (await B.readPages(s))[0];
const check = (s, fields={}, rows=accounts) => U.observeStudio(s,now,{...report,...fields},rows);
const enable = (s, fields={}, rows=accounts, at=now+1) => U.setStudio(s,at,{...action,...fields},rows);
const ready = (s) => U.studioReadiness(s,now+2,{...report,privacy:"public"},accounts);

test("only the Mac can report a check and only the owner can pair",async()=>{
  const s=await setup();
  const origin="https://badscandal.com", ADMIN_KEY="made-up-admin-for-studio-tests", EDITS_WORKER_TOKEN="made-up-worker-for-studio-tests";
  const worker={authorization:"Bearer "+EDITS_WORKER_TOKEN};
  const owner={origin,cookie:"__Host-bs_admin="+await makeSession(ADMIN_KEY, now)};
  const env=k=>({ADMIN_KEY,EDITS_WORKER_TOKEN,EDITS_WORKER_MODE:"mac"})[k];
  const request=async (path,headers,body,method="POST")=>{
    const req=new Request(origin+"/api/edits/"+path,{method,headers,body:method==="POST"?JSON.stringify(body):undefined});
    const res=await handleEdits(req,{env,prod:false,store:()=>s,auth:()=>memoryDesk(),stats:()=>memoryDesk(),now:()=>now});
    return res.status;
  };
  assert.equal(await request("shorts/access",owner,report),401);
  assert.equal(await request("shorts/access",worker,report,"GET"),405);
  assert.equal(await request("shorts/access",worker,report),200);
  assert.ok([401,403].includes(await request("accounts/studio",worker,action)));
  assert.equal((await current(s)).studioRoute,undefined);
  assert.equal(await request("accounts/studio",owner,action),200);
  assert.equal((await ready(s)).ready,true);
});
test("a check stays pending until matched and is consumed once, with no public receipt",async()=>{
  const s=await setup();
  await assert.rejects(enable(s));
  await check(s);
  assert.equal(B.accessOf(await current(s)).state,"waiting");
  assert.equal(B.pageRead(await current(s)).studioObservation,undefined);
  assert.deepEqual((await U.youtubeView(s,now)).channels[0].studioCheck,{at:checkedAt,role:"manager"});
  assert.equal((await ready(s)).ready,false);
  await assert.rejects(check(s));
  await assert.rejects(enable(s,{channelId:"UC"+"f".repeat(22)}));
  await assert.rejects(enable(s,{observedAt:undefined}));
  const paired = await enable(s);
  assert.equal(paired.scheduled,0);
  assert.deepEqual(paired.needsChannel,U.needsChannel(await B.readPages(s)));
  assert.equal((await ready(s)).ready,true);
  assert.equal(B.accessOf(await current(s)).role,"manager");
  assert.equal((await current(s)).studioObservation,undefined);
  assert.ok(!(await U.youtubeView(s,now+2)).channels[0].light.videoId);
  for (const op of ["pause","return"]) await U.setStudio(s,now+3,{action:op,page,handle,channelId},accounts);
  assert.equal(B.accessOf(await current(s)).state,"waiting");
  await assert.rejects(enable(s));
});
test("ignore incomplete reports, stale checks and changed phone sources",async()=>{
  const s=await setup();
  for (const fields of [{page:"other"},{handle:"other"},{channelId:"bad"},{canUpload:false},{content:false},
    {shorts:false},{role:"viewer"},{tiktok:"old"},{checkedAt:now+1},{checkedAt:now-600000}]) await assert.rejects(check(s,fields));
  await assert.rejects(check(s,{},accounts.concat(accounts)));
  await check(s);
  await assert.rejects(enable(s,{},[{...accounts[0],handle:"other"}]));
  await assert.rejects(enable(s,{},accounts,checkedAt+600000));
  assert.equal((await U.youtubeView(s,checkedAt+600000)).channels[0].studioCheck,undefined);
  await B.savePage(s,now+1,{id:page,tiktok:"another"});
  assert.equal((await current(s)).studioObservation,undefined);
});
test("a Mac report cannot clear lost access, skip warming or inherit a booking",async()=>{
  await assert.rejects(check(await setup({access:{youtube:{state:"lost",handle}}})));
  for (const warming of [["tiktok"],["youtube"],[]]){
    const s=await setup({warming});
    await check(s);
    if (!warming.length) await s.setJSON("farm/posts.json",{items:[{page,account,platform:"tiktok",status:"scheduled"}]});
    await assert.rejects(enable(s));
    assert.equal(B.accessOf(await current(s)).state,"waiting");
  }
});
