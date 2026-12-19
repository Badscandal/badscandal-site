import test from "node:test";
import assert from "node:assert/strict";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { requestCut, editor, reviewed, statusOf } from "./direct-fixture.mjs";
import * as E from "../netlify/lib/edits.mjs";
import * as D from "../netlify/lib/direct-edits.mjs";
import { songMoods } from "../netlify/lib/moods.mjs";
const now=Date.parse("2026-12-19T02:00:00Z");
const caps=["dialogue","retro","lyric","flow","anime","animesparks","animelearned","animekeepsake","movieguide","survivors"];
const opts={mode:"mac",now,owner:true,by:"Owner",workerStyles:caps,animeSources:4};
const songs=["touchme","loveyou","survivors"];
const films={retro:"movie-retro","only-tonight":"movie-dialogue",midnight:"movie-retro",paris:"movie-glow"};
const cut=(key,song="survivors",vibe="heartbreak")=>({...requestCut({n:1,lang:"en",vibe,song,
  editStyle:"dialogue",styles:[films[key]]}),direction:{reference:key,note:"Check the transition",film:"Sample picture"}});
const mix=(n,first="retro")=>({...requestCut({n,lang:"en",vibe:"heartbreak",song:"survivors",look:"mix"}),
  direction:{reference:"movie-mix",first}});
const plan=(body,store=memoryDesk(),extra={})=>D.plan(store,body,songs,{...opts,...extra});
const add=async(s,orders)=>{for(const r of orders)await E.createJob(s,r.job,r.now,null,{mac:true,key:r.key});};
const claim=async(s,styles=caps)=>(await E.poll(s,{worker:"mac-mini",free:true,...editor,styles,library:{anime:{films:4}}},now+8,{mode:"mac"})).job;

test("A single Movie selection binds exactly one reference, route and native style",async()=>{
  for(const [name,style] of Object.entries(films))for(const args of [["survivors","heartbreak"],["touchme","romance"],["loveyou","badass"],["survivors","drama"]]){
    const s=memoryDesk(),orders=await plan(cut(name,...args),s);
    assert.equal(orders.length,1);await add(s,orders);
    const j=await claim(s);
    assert.equal(j.direction.reference.source,name);
    assert.equal(j.frame,"tall");assert.equal(j.model,"codex");assert.equal(j.route,D.VERSION);
    assert.deepEqual(j.styles,[style]);assert.equal(j.song,args[0]);
    const v=E.jobView(j);
    assert.equal(v.reference,name);assert.equal(v.direction,undefined);
    assert.ok(v.line.includes(E.MOVIE_REFERENCES.find(x=>x.key===name).label));
  }
});

test("Movie Mix keeps the count and starting point, with one job per unique reference and stable retries",async()=>{
  for(const count of [1,2,3,4,5,7,10,20,50]){
    for (const first of Object.keys(films)) {
      const s=memoryDesk(), b=mix(count,first),orders=await plan(b,s);
      assert.equal(orders.length,Math.min(4,count));
      assert.equal(orders[0].job.direction.reference.source,first);
      assert.equal(new Set(orders.map(r=>r.job.direction.reference.source)).size,orders.length);
      assert.equal(orders.reduce((sum,r)=>sum+r.job.n,0),count);
      for(const {job:j} of orders){
        assert.ok(j.n<=Math.ceil(count/4));assert.deepEqual(j.styles,[films[j.direction.reference.source]]);
        assert.equal(j.editStyle,"dialogue");assert.equal(j.song,"survivors");assert.equal(j.frame,"tall");
      }
      assert.deepEqual(await plan(b,s,{now:now+50}),orders);
      await assert.rejects(plan({...b,n:count===1?2:1},s),/already used/);
    }
  }
});

test("Mixed edits cannot be redirected by a forged source, style, quantity or overwritten song",async()=>{
  const base=mix(4),retro=cut("retro");
  for(const b of [{...retro,styles:["movie-glow"]},{...retro,editStyle:"anime",genre:"anime",treatment:"sparks"},
    {...retro,direction:{reference:"../retro"}},{...base,editStyle:"flow"},{...base,styles:["movie-dialogue"]},
    {...base,direction:{...base.direction,first:"unknown"}},{...base,direction:{...base.direction,id:"x"}},
    {...base,n:0},{...base,n:51},{...base,n:1.5},{...base,song:"loveyou"},{...retro,vibe:"badass"}])
    await assert.rejects(plan(b));
  await assert.rejects(plan(retro,memoryDesk(),{owner:false}));
  await assert.rejects(plan(base,memoryDesk(),{workerStyles:caps.filter(k=>k!=="retro")}));
  await assert.rejects(D.plan(memoryDesk(),retro,["touchme"],opts));
});

test("A Mac that lacks a named reference or the third score cannot claim that work",async()=>{
  for(const missing of ["movieguide","survivors"]){
    const s=memoryDesk(), old=caps.filter(k=>k!==missing),body=cut("midnight");
    await assert.rejects(plan(body,s,{workerStyles:old}));
    await add(s,await plan(body,s));
    assert.ok(!await claim(s,old));
    assert.equal((await claim(s)).direction.reference.source,"midnight");
  }
});

test("Review revisions and retries keep their own visual reference, including a mixed batch",async()=>{
  const s=memoryDesk();await add(s,await plan(mix(4,"paris"),s));
  const j=await claim(s);
  const edits=reviewed(j.id,j.song,j.styles[0],j.n);
  await E.workerUpdate(s,statusOf({job:j.id,state:"done",edits,done:j.n}),now+11);
  const [rev]=await D.revision(s,{job:j.id,edit:edits[0].name,request:"a".repeat(32),feedback:"Hold the pause."},now+12,"Owner");
  assert.equal(rev.job.direction.reference.source,"paris");
  assert.equal(rev.job.direction.previous.edit,edits[0].name);
  assert.deepEqual(rev.job.styles,["movie-glow"]);
  const q=memoryDesk();await add(q,await plan(cut("only-tonight"),q));
  const fail=await claim(q);
  await E.workerUpdate(q,statusOf({job:fail.id,state:"failed",done:0}),now+13);
  const [retry]=await D.retry(q,{job:fail.id,request:"b".repeat(32)},now+14,"Owner");
  assert.equal(retry.job.direction.reference.source,"only-tonight");
});

test("Survivors has its own clocks on all eight Anime rhythms and stays on the direct editor",async()=>{
  const clocks={impact:457,loop:483,reel:417,rush:483,"lyric-reel":860,"lyric-rush":860,sparks:1245,keepsake:904};
  assert.deepEqual(songMoods("survivors"),["heartbreak","sensual"]);
  for(const [treatment,frames]of Object.entries(clocks)){
    const b=requestCut({editStyle:"anime",song:"survivors",genre:"anime",mood:"heartbreak",n:1,lang:"en",treatment});
    const [{job}]=await plan(b);
    assert.equal(job.seconds,Math.round(frames/30));assert.equal(job.treatment,treatment);assert.equal(job.song,"survivors");
    assert.equal(job.direction.reference.source,["sparks","keepsake"].includes(treatment)?treatment:"library");
    await assert.rejects(plan(b,memoryDesk(),{workerStyles:caps.filter(k=>k!=="survivors")}));
  }
  for(const editStyle of ["flow","lyric"]){
    const [{job}]=await plan(requestCut({editStyle,song:"survivors",vibe:"romance",n:1,lang:"en"}));
    assert.equal(job.song,"survivors");assert.equal(job.frame,"tall");
  }
  await assert.rejects(plan(requestCut({editStyle:"badgirl",genre:"femalepower",mood:"sexy",song:"survivors",n:1,lang:"en"})));
});

import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { SONG_MOODS } from "../netlify/lib/moods.mjs";
const script=readFileSync(new URL("../js/hq-edits.js",import.meta.url),"utf8");
function makePage(next="retro",owner=true) {
  const document={ addEventListener(){}, getElementById:()=>null, querySelectorAll:()=>[], querySelector:()=>null };
  const window={document,addEventListener(){},HQ:{sample:false},matchMedia:()=>({matches:false})};
  const mem={"hq.movie.next":next};
  runInNewContext(script,{window,document,localStorage:{getItem:k=>mem[k]||null,setItem:(k,v)=>{mem[k]=v;}},
    fetch:()=>new Promise(()=>{}),setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){}});
  const ov={songs:songs.map(slug=>({slug,title:slug==="survivors"?"Survivors":slug})),drive:{ok:true},mode:"mac",
    songMoods:SONG_MOODS,editStyles:E.EDIT_STYLES,langs:E.LANGS,vibes:E.VIBES,animeFrames:E.ANIME_FRAMES,
    groups:[{key:"movie",label:"Movie Edits"},{key:"anime",label:"Anime Edits"}],
    looks:[...E.MOVIE_REFERENCES,...E.LOOKS.filter(l=>!["retro","flowtall"].includes(l.key)).map(l=>({...l,noMix:true}))],
    canDirect:owner,canPlayReferences:owner,worker:{...editor,online:true,styles:caps,library:{anime:{films:4}}}};
  return {P:window.HQEdits,ov};
}
test("Movie previews and selection stay independent. Mix starts at the next approved look",()=>{
  for(const first of Object.keys(films)){
    const {P,ov}=makePage(first);
    const mk={group:"movie",look:"mix",song:"survivors",vibe:"heartbreak",n:4};
    const m=P.makeModel(ov,mk);
    assert.equal(m.missing,"");assert.equal(m.reference,"movie-mix");assert.equal(m.mix[0].key,first);
    assert.equal(m.mix.length,4);assert.equal(P.makeBody(ov,mk).song,"survivors");
    const html=P.makeHtml(ov,mk);
    assert.equal((html.match(/data-mkref=/g)||[]).length,4);
    assert.match(html,/value="survivors" checked/);
    for(const key of Object.keys(films)){
      assert.ok(html.includes('data-mkref="'+key+'"'));
      const chosen=P.makeModel(ov,{...mk,look:key});
      assert.equal(chosen.reference,key);
      assert.equal(P.makeBody(ov,{...mk,look:key}).styles[0],films[key]);
    }
    const own=P.makeModel(ov,{...mk,look:"paris",brief:{group:"movie",file:{name:"custom.mp4"}}});
    assert.equal(own.reference,"file");
  }
  const {P,ov}=makePage("retro",false);
  assert.doesNotMatch(P.makeHtml(ov,{group:"movie",vibe:"heartbreak"}),/data-mkref=/);
});
test("Survivors is selectable in Anime, with correct lengths and availability",()=>{
  const {P,ov}=makePage();
  const choice={group:"anime",treatment:"sparks",song:"survivors"};
  const m=P.makeModel(ov,choice);
  assert.equal(m.song,"survivors");assert.match(m.summary,/41\.5 s/);
  const html=P.makeHtml(ov,choice);
  assert.match(html,/30\.1 s · 29 shots/);assert.match(html,/41\.5 s · 46 shots/);
  assert.doesNotMatch(html,/data-mkref="retro"/);
  ov.worker.styles=caps.filter(k=>k!=="survivors");
  assert.ok(P.makeModel(ov,choice).missing);
  assert.ok(!P.makeModel(ov,{...choice,song:"touchme"}).missing);
});

test("A temporary library outage cannot turn the selected look or song into a fallback",()=>{
  for (const look of [...Object.keys(films),"mix"]) {
    const {P,ov}=makePage();
    const mk={group:"movie",look,song:"touchme",vibe:"heartbreak",n:1};
    P.makeHtml(ov,mk);
    const down={...ov,looks:E.LOOKS,worker:{...ov.worker,styles:caps.filter(k=>k!=="movieguide")}};
    for(let i=0;i<2;i++){
      P.makeHtml(down,mk);
      assert.match(P.makeModel(down,mk).missing,/Movie library/);
      assert.equal(P.makeBody(down,mk),null);
    }
    P.makeHtml(ov,mk);
    assert.equal(P.makeModel(ov,mk).reference,look==="mix"?"movie-mix":look);
    assert.equal(P.makeModel(ov,mk).song,"touchme");
  }
  for(const group of ["movie","anime"]){
    const {P,ov}=makePage(),mk={group,look:"paris",vibe:"romance",song:"survivors",treatment:"sparks"};
    P.makeHtml(ov,mk);
    const down={...ov,worker:{...ov.worker,styles:caps.filter(k=>k!=="survivors")}};
    for(let i=0;i<2;i++){
      P.makeHtml(down,mk);
      assert.equal(mk.song,"survivors");
      assert.match(P.makeModel(down,mk).missing,/Survivors/);
      assert.equal(P.makeBody(down,mk),null);
    }
    assert.equal(P.makeModel(ov,mk).song,"survivors");
  }
});
