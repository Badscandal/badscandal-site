import {test} from "node:test";
import assert from "node:assert/strict";
import {channelMove} from "./channel-move-fixture.mjs";
import {NOW as now} from "./library-caption-fixture.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as R from "../netlify/lib/yt-release.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as M from "../netlify/lib/mac-shorts.mjs";

test("verified channel replacement requires separate worker and owner steps and an independently matching ID",async()=>{
  const {s,send,people,probe,propose,move,switchTo,pg,read}=await channelMove();
  const endpoint="accounts/studio";
  assert.equal((await send("shorts/access",probe)).status,401);
  await assert.rejects(switchTo());
  for(const item of [{apiVerified:false},{canUpload:false},{readUploads:false},{account:"tiktok:other"},{previous:"wrong"},{handle:"<button>"},{checkedAt:now-600000}])await assert.rejects(propose(item));
  await propose();
  const delegate={name:"Demo",id:"u0000000001",pv:1,role:"admin",hash:"fake",scheduleOwn:true};
  await people.setJSON("auth/users.json",{users:[delegate]});
  assert.equal((await send(endpoint,move,delegate)).status,403);
  const channel=(await U.youtubeView(s,now)).channels[0];
  assert.deepEqual(channel.replacement,{handle:probe.handle,at:probe.checkedAt});
  for(const extra of [{nextChannelId:move.channelId},{observedAt:now},{handle:probe.handle},{nextHandle:"other"}])await assert.rejects(switchTo(extra));
  await assert.rejects(switchTo({},now+600000));
  assert.equal((await read(B.PAGES_KEY))[0].youtube,pg.youtube);
  assert.equal((await send(endpoint,move)).status,200);
  await assert.rejects(switchTo());
});

test("old receipts are held with their original channel and never backfilled. New bookings still require matching TikTok",async()=>{
  const {s,post,propose,move,old,switchTo,pg,read,pulse}=await channelMove();
  await propose();await switchTo();
  const [changed]=await read(B.PAGES_KEY);
  assert.equal(changed.youtube,move.nextHandle);
  assert.deepEqual(changed.locked,pg.locked);
  assert.equal(changed.tiktok,pg.tiktok);
  assert.equal(changed.instagram,pg.instagram);
  assert.equal(changed.studioObservation,undefined);
  assert.deepEqual(changed.studioRoute.bookings,{});
  assert.deepEqual((await read(F.POSTS)).items,[post]);
  const [held]=await R.readReleases(s);
  assert.deepEqual(held.mac,old.mac);
  assert.equal(held.previousHandle,pg.youtube);
  assert.ok(held.blocked && !held.claim && !held.doneAt);
  for(const channelId of [move.channelId,move.nextChannelId])
    assert.equal((await U.macPoll(s,now,{channelId,privacy:"public",claim:"a".repeat(32)})).job,null);
  assert.equal((await U.youtubeView(s,now)).channels[0].api,"check");
  await pulse(move.nextChannelId,"ready");
  const view=await U.youtubeView(s,now);
  assert.equal(view.channels[0].api,"ready");
  assert.equal(view.rows[0].account,"youtube:"+pg.youtube);
  assert.equal(view.rows[0].yt.review,true);
  const rec={name:post.edit,taken:{page:pg.id,at:post.createdAt,platforms:["tiktok","youtube"]},sha256:"f".repeat(64),chunks:1,size:9};
  assert.equal(M.routeFor(rec,changed),null);
  rec.taken.at=now+1000;
  const route=M.routeFor(rec,changed);
  const future={...post,createdAt:now+2000,postedAt:now+3000,
    youtubePair:{page:pg.id,source:post.account,channelId:move.nextChannelId,handle:move.nextHandle}};
  assert.equal(M.eventFor(rec,changed,[{...future,verified:"pending"}],route,now+4000),null);
  assert.equal(M.eventFor(rec,changed,[{...future,platform:"instagram"}],route,now+4000),null);
  assert.equal(M.eventFor(rec,changed,[future],route,now+4000).channelId,move.nextChannelId);
});

test("a claim, transfer, missing receipt, recent post, duplicate channel or live former connection stops the change",async()=>{
  for(const mode of ["claim","claimedAt","transferAt","videoId","progressAt","blocked","liveAt","reviewAt","new job","recent","duplicate","ready","lost phone"]){
    const {s,old,post,propose,move,switchTo,pg,read,pulse}=await channelMove();await propose();
    if(mode==="new job")await s.setJSON(F.POSTS,{items:[post,{...post,id:"snew",status:"scheduled"}]});
    else if(mode==="recent")await s.setJSON(F.POSTS,{items:[{...post,postedAt:now-5000}]});
    else if(mode==="duplicate")await s.setJSON(B.PAGES_KEY,[...await read(B.PAGES_KEY),{id:"pgother",youtube:move.nextHandle}]);
    else if(mode==="ready")await pulse(move.channelId,"ready");
    else if(mode==="lost phone")await s.setJSON(F.STATE,{at:0,accounts:{}});
    else await s.setJSON(R.RELEASES_KEY,{items:[{...old,[mode]:now}]});
    const before=await read(R.RELEASES_KEY);
    await assert.rejects(switchTo(),undefined,mode);
    assert.deepEqual(await read(R.RELEASES_KEY),before);
    assert.equal((await read(B.PAGES_KEY))[0].youtube,pg.youtube);
  }
});
