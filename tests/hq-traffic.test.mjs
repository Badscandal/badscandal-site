/* 19 Dec 2026. Compare Ads with the source Pages report on an isolated sample. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { randomBytes } from "node:crypto";
import vm from "node:vm";

const fixture = new URL("./fixtures/slow-blobs.mjs", import.meta.url).href;
registerHooks({resolve(spec, ctx, next) {
  return spec === "@netlify/blobs" ? {url:fixture,shortCircuit:true} : next(spec,ctx);
}});
const secret = randomBytes(32).toString("hex");
globalThis.Netlify = {env:{get:k=>k==="ADMIN_KEY"?secret:undefined}};
const {makeSession,sessionCookie}=await import("../netlify/lib/session.mjs");
const {LINKS,defaultLink}=await import("../netlify/lib/admin.mjs");
const {default:admin}=await import("../netlify/functions/admin.mjs");
const {adsView}=await import("../netlify/lib/ads-view.mjs");
const cookie=sessionCookie(await makeSession(secret)).split(";")[0];
const request=(path,signed=true)=>admin(new Request("https://example.test/api/admin/"+path,
  {headers:signed?{cookie}:{}}),{});
const sample=async path=>{
  const res=await request(path+"&sample=1");
  assert.equal(res.status,200);
  assert.match(res.headers.get("cache-control"),/no-store/);
  return res.json();
};
const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");

test("Ads traffic, comparison and CSV remain behind the admin check, including samples",async()=>{
  for(const name of ["data","overview","csv"])for(const suffix of ["","&sample=1"]){
    assert.equal((await request(name+"?view=ads&range=7d"+suffix,false)).status,401);
  }
});
test("An unknown page never silently downloads or displays a different song",async()=>{
  for(const name of ["data","csv"]){
    const res=await request(name+"?range=7d&link=missing-page&view=ads&sample=1");
    assert.equal(res.status,400);
  }
  const csv=await request("csv?view=ads&range=7d&link=home&sample=1");
  assert.equal(csv.status,200);
  assert.match(csv.headers.get("cache-control"),/no-store/);
  assert.match(csv.headers.get("content-disposition"),/home-visits-/);
  assert.ok((await csv.text()).split("\n").length>1);
});
test("The Ads detail carries all Pages measurements for the current song, another song and home",async()=>{
  for(const q of ["range=7d","range=yesterday&link="+LINKS[1].id,"range=30d&bots=1","range=custom&from=2026-11-02&to=2026-11-05&link=home","range=all"]){
    const original=await sample("data?"+q);
    const detail=await sample("data?view=ads&"+q);
    assert.ok(!("metaKey" in detail || "cap" in detail || "health" in detail || "excluded" in detail));
    assert.deepEqual(detail.links.map(x=>x.id),LINKS.map(x=>x.id));
    assert.ok(detail.links.every(x=>!("track" in x || "path" in x)));
    if(!q.includes("link="))assert.equal(detail.link,defaultLink().id);
    for(const k of ["link","range","from","to","days","bots","kpis","spark","series","funnel","byAd","byCountry","byDevice","byApp","bySource","refs","speed","meta","logTotal","reloads","sample"]){
      assert.deepEqual(detail[k],original[k],q+" "+k);
    }
    assert.equal(detail.hidden.visits,original.hidden.visits);
    assert.equal(detail.log.length,original.log.length);
    assert.ok(detail.log.every(r=>!("ts" in r || "visitor" in r || "ref" in r || "src" in r)));
    if(original.log.length)assert.equal(detail.log[0].tag,original.log[0].visitor.slice(0,4)+"…"+original.log[0].visitor.slice(-2));
    if(original.spend?.connected){
      assert.deepEqual(detail.spend.song,original.spend.song);
      assert.deepEqual(detail.spend.days,original.spend.days);
      assert.ok(!("ads" in detail.spend || "songs" in detail.spend));
    }
  }
});
test("Comparison includes zero-traffic songs and exposes only the counts needed for the picker",async()=>{
  const example={id:"one",title:"One",visits:2,people:1,taps:1};
  const empty={id:"two",title:"Two",visits:0,people:0,taps:0};
  const safe=adsView({songs:[{...example,track:"private",health:{note:"private"}},empty]});
  assert.deepEqual(safe.pages,[example,empty]);
  const source=await sample("overview?range=7d"), ads=await sample("overview?range=7d&view=ads");
  assert.deepEqual(ads.pages,source.songs.map(({id,title,visits,people,taps})=>({id,title,visits,people,taps})));
  assert.equal(ads.pages.length,LINKS.filter(l=>l.date).length);
});
test("Ads opens with page analytics and keeps spend in the same workspace",()=>{
  const markup=read("hq.html").split('<div id="wsBody"')[1].split("</main>")[0];
  const order=['id="adsRangeSelect"','id="trafficPanel"','id="kTaps"','id="logTools"','id="adsReport"'];
  let last=-1;
  for(const token of order){const at=markup.indexOf(token);assert.ok(at>last,token);last=at;}
  for(const id of ["pagePick","kUnique","kVisits","kCtr","kCpt","funnel","ts","platforms","bGeo","bApp","bDev","bSrc","hist","mSent","csv","logBody","mlog","pgClear"]){
    assert.ok(markup.includes('id="'+id+'"'),id);
  }
  assert.doesNotMatch(markup,/\b(bots?|Grok|Laura|Nova)\b/i);
  assert.doesNotMatch(read("js/hq-report.js"),/class="ad-(?:note|label)"/);
  assert.doesNotMatch(read("js/hq-traffic.js"),/localStorage|sessionStorage|postJSON|\/api\/staff\//);
});
test("No page information is reused under another filter or login",async()=>{
  const elements=new Map(), answers=[];
  function el(id) {
    if(!elements.has(id))elements.set(id,{id,hidden:false,textContent:"",innerHTML:"",children:[],value:"",attrs:{},on:{},
      addEventListener(k,f){this.on[k]=f;},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},
      removeAttribute(k){delete this.attrs[k];},querySelectorAll(){return [];},querySelector(){return null;},
      classList:{toggle(){},add(){},remove(){}},focus(){}});
    return elements.get(id);
  }
  const doc={getElementById:el,querySelectorAll(){return [];},addEventListener(){}};
  const win={document:doc,URLSearchParams,Intl,console,HQ:{suite:true,sample:true,esc:String,money:String,getJSON(url){
    return new Promise(resolve=>answers.push({url,resolve}));
  }}};
  win.window=win;
  vm.createContext(win);
  for(const file of ["js/hq-lib.js","js/hq-traffic.js"])vm.runInContext(read(file),win);
  const api=win.HQTraffic;
  assert.equal(answers.length,0);
  const first=api.load(new URLSearchParams("view=ads&range=7d"));
  const next=api.load(new URLSearchParams("view=ads&range=yesterday"),true);
  assert.equal(answers.length,2);
  assert.ok(answers.every(x=>x.url.startsWith("/api/admin/data?") && x.url.includes("sample=1")));
  const j=await sample("data?view=ads&range=yesterday");
  // There is no Spotify column heading on phones. A tap on another store
  // needs a positive result and the store name, never a bare "No".
  j.log=[{time:j.to+" 10:11:12",tag:"demo…01",country:"xx",device:"iphone",app:"safari",
    spotify:false,other:["apple"],meta:null,tapMs:null,readyMs:122}];
  answers[1].resolve({s:200,j});await next;
  assert.equal(el("pgBody").hidden,false);
  assert.equal(el("kTaps").textContent,j.kpis.taps.toLocaleString("en-US"));
  assert.match(el("mlog").innerHTML,/Apple Music/);
  assert.match(el("mlog").innerHTML,/>Tapped</);
  assert.doesNotMatch(el("mlog").innerHTML,/>No</);
  assert.match(el("csv").href,/range=yesterday/);
  assert.ok(el("csv").href.includes("link="+j.link));
  answers[0].resolve({s:200,j:null});await first;
  assert.equal(el("pgBody").hidden,false);
  const late=api.load(new URLSearchParams("view=ads&range=7d"),true);
  api.invalidate(true);
  answers[2].resolve({s:200,j});await late;
  assert.equal(el("pgBody").hidden,true);
  assert.equal(el("logBody").innerHTML,"");
  assert.equal(el("mlog").innerHTML,"");
  assert.equal(el("pagePick").innerHTML,"");
});
