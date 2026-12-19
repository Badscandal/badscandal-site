// 19 Dec 2026: The pairing confirmation says YouTube. Keep the exact callback and all race checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as U from "../netlify/lib/uploads.mjs";

test("Review keeps the paired channel state when a request started before the Studio handover", async () => {
  const script=readFileSync(new URL("../js/hq-edits.js",import.meta.url), "utf8");
  const part=script.slice(script.indexOf("var gateVersion ="),script.indexOf("function reviewCount()"));
  const lock={group:"anime",label:"Anime"}, other={group:"movie",label:"Movie"};
  let draws=0;
  const answers=[];
  const once=script.slice(script.indexOf("var asking ="),script.indexOf("/* is Review on screen"));
  const g={state:{needsChannel:[lock,other],review:[],sub:"review"},
    get:key=>new Promise(resolve=>{assert.equal(key,"review");answers.push(resolve);}),
    draw:()=>{draws++}};
  runInNewContext(once+part,g);
  const old=g.readReview();
  g.applyStudioReview({active:true});
  assert.equal(g.channelMissing("anime"),lock);
  g.applyStudioReview({needsChannel:[other]});
  assert.equal(g.channelMissing("anime"),null);
  const fresh=g.readReview();
  assert.equal(answers.length,2);
  answers[0]({s:200,j:{items:[1],needsChannel:[lock,other]}});
  const body=(await old).j;
  assert.deepEqual(body.items,[1]);
  g.reviewMeta(body);
  const alsoFresh=g.readReview();
  assert.equal(answers.length,2,"old completion cannot clear the new request");
  answers[1]({s:200,j:{items:[2],needsChannel:[other]}});
  assert.equal((await fresh).j,(await alsoFresh).j);
  assert.equal(g.channelMissing("anime"),null);
  assert.equal(g.channelMissing("movie"),other);
  g.applyStudioReview({needsChannel:[lock,other]});
  assert.equal(g.channelMissing("anime"),lock);
  assert.equal(draws,2);
  assert.match(script,/YouTube routing saved\.[\s\S]{1,60}applyStudioReview\(res\)/);
});

test("Library reports the Mac's actual route, respecting legacy cutover, pause and private checks", () => {
  const time=Date.parse("2026-12-15T13:01:00Z");
  const route={since:new Date(time-1000).toISOString(),channelId:"UC"+"b".repeat(22),privacy:"public",account:"tiktok:example"};
  const page={id:"pgsample",name:"Sample",family:"movie",youtube:"example",tiktok:"example",warming:[],studioRoute:route};
  const item={name:"sample__movie-flow__test1234",state:"taken",taken:{page:page.id,at:time,platforms:["tiktok","youtube"]}};
  const yt=()=>U.lightsFor(item,page,[],[],{},[],time+1000,{}).lights.find(l=>l.platform==="youtube");
  assert.match(yt().text,/Mac mini posts after confirmed TikTok/);
  route.paused=true;assert.match(yt().text,/paused/);
  route.paused=false;route.privacy="private";assert.match(yt().text,/Private Studio check/);
  route.channelId="";assert.equal(yt().state,"problem");
  route.channelId="UC"+"b".repeat(22);
  item.taken.at=time-2000;
  assert.match(yt().text,/Laura/);
});
