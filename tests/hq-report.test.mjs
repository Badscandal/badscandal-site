/* 19 Dec 2026 · Ads, Content, Farm. The page consumes existing read models only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const ctx = { window: {}, Intl, Date };
vm.runInNewContext(read("js/hq-report.js"), ctx);
const R = ctx.window.HQReport;
const T = Date.parse("2026-12-19T13:00:00Z");
const roster = ["tiktok:demo.one", "tiktok:demo.two", "instagram:frame", "youtube:bright"].map(id=>({id,handle:id.split(":")[1],platform:id.split(":")[0]}));
const row = (n, id, d, opt={})=>({id, account:roster[n].id, kind:n===3?"youtube":"post", at:Date.parse(d),
    status:n===3?"posted":"verified", ...opt});
const day = d=>"2026-12-"+d+"T09:00:00Z";
const series = pairs => ({series:pairs.map(([d,views])=>({day:day(d).slice(0,10),views}))});
const f = ()=>({now:T, accounts:roster.slice(0,3), schedule:[
    row(0,"one",day(14),{stats:{views:9600}}),row(0,"one",day(14)),
    row(0,"two",day(13),{postedAt:Date.parse(day(15)),status:"posted",verified:"reported"}),
    row(0,"old",day(15),{postedAt:Date.parse(day(13))}),row(0,"bad",day(14),{status:"failed"}),
    row(0,"story",day(14),{kind:"story"}),row(0,"scheduled",day(15),{status:"scheduled"}),
    row(0,"hidden",day(17),{removed:"archived"}),row(0,"unknown",day(18),{status:"posted",verified:"unknown"}),
    row(2,"ig1",day(18),{stats:{views:430,readAt:T-1000}}),row(2,"ig2",day(19),{postUrl:"https://example.test/clip"}),
    row(2,"igcopy",day(19),{postUrl:"https://example.test/clip"}),row(2,"tomorrow",day(20))
  ],youtube:{channels:roster.slice(-1),rows:[
    row(3,"yt1",day(19),{yt:{publicCheck:"confirmed",url:"https://youtu.be/abcd1234XYZ",stats:{at:T,views:117}}}),
    row(3,"yt2",day(16),{yt:{publicCheck:"scheduled",url:"https://youtu.be/other123xyz"}}),
    row(3,"yt3",day(18),{yt:{publicCheck:"unchecked"}}),
    row(3,"yt4",day(18),{yt:{publicCheck:"confirmed",url:"https://www.youtube.com/shorts/abcd1234XYZ"}}),
    row(3,"yt5",day(20),{yt:{publicCheck:"confirmed",url:"https://youtu.be/next5234xyz"}})
  ]},totals:{sum:{views:1000000,today:2000},accounts:{
    [roster[0].id]:series([[12,100],[13,6000],[14,6200],[17,6550],[18,null],[19,6850],[20,8000]]),
    [roster[1].id]:series([[13,200],[19,230]]),
    "tiktok:former":series([[13,5],[19,500000]])
  }}});
test("Farm totals count posts by actual publication time and channel, with separately identified phone reports",()=>{
  const w=R.week(f(),roster);
  assert.equal(w.from,"2026-12-14");assert.equal(w.to,"2026-12-19");
  assert.equal(w.posts,5);assert.equal(w.reported,1);
  assert.equal(w.accounts,4);
  assert.deepEqual(Array.from(w.platforms,x=>[x.platform,x.posts,x.views]),[["tiktok",2,880],["instagram",2,430],["youtube",1,117]]);
  assert.equal(w.views,1427);assert.equal(w.partial,true);
  for(const p of w.platforms){
    assert.equal(p.posts,p.rows.reduce((s,x)=>s+x.posts,0));
    assert.equal(p.views,p.rows.reduce((s,x)=>s+x.views,0));
  }
  assert.equal(w.platforms[0].rows.find(r=>r.id===roster[1].id).posts,0,"older videos can gain views");
});
test("Dublin week changes at local midnight including summer time and year boundaries",()=>{
  for (const [iso,from] of [["2026-06-07T22:59:59Z","2026-06-01"],["2026-06-07T23:00:00Z","2026-06-08"],["2027-01-01T04:30:00Z","2026-12-28"]]){
    const now=Date.parse(iso);
    assert.equal(R.week({now,schedule:[],youtube:{rows:[]}},[]).from,from);
  }
  const now=Date.parse("2026-06-07T23:00:01Z");
  const w=R.week({now,schedule:[row(0,"yes","2026-06-07T23:00:00Z"),row(0,"no","2026-06-07T22:59:59Z")],youtube:{rows:[]}},roster);
  assert.equal(w.posts,1);
});
test("Weekly gains never count a lifetime figure, resets, stale baselines or a missing measurement as zero",()=>{
  const data=f(); data.schedule=[];data.youtube.rows=[];
  const set=s=>{data.totals.accounts={[roster[0].id]:series(s)};return R.week(data,roster);};
  for(const readings of [[[19,500]],[[12,222],[19,400]],[[13,1100],[18,10]],[[13,30],[19,null]],[[13,12],[14,-3]],[[13,0],[19,""]],[]]){
    assert.equal(set(readings).views,null);
  }
  assert.equal(set([[13,50],[19,50]]).views,0);
  assert.equal(set([[13,0],[19,780]]).views,780);
  const mid=set([[16,880],[18,1000]]);
  assert.equal(mid.views,120);assert.ok(mid.partial);
  assert.match(R.weekHtml(mid,{}),/Partial/i);
  assert.doesNotMatch(R.weekHtml(set([]),{}),/\+0\b|>0 views gained/i);
  assert.equal(R.week({...data,youtube:null},roster).postsPartial,true);
});
test("Farm Home expanders keep both metrics, open state, escaped handles and accessible labels",()=>{
  const w=R.week(f(),roster);
  w.platforms[0].rows[0].handle='a<img src=x onerror=1>';
  const html=R.weekHtml(w,{open:true,platforms:{tiktok:true}});
  assert.doesNotMatch(html,/<img|1000000|Laura|Studio/);
  assert.match(html,/&lt;img/);assert.match(html,/Posts/);assert.match(html,/Views gained/);
  assert.match(html,/data-week-total[^>]*open/);assert.match(html,/data-week-platform="tiktok"[^>]*open/);
  for(const title of ["TikTok","Instagram","YouTube"]) assert.ok(html.includes(title));
  assert.match(html,/1,427/);
  assert.match(R.weekHtml(null,{}),/Loading|Checking/);
});
test("Ads use the direct Meta total once, combine tracked platforms, and keep native currencies apart",()=>{
  const o={from:"2026-12-13",to:"2026-12-19",range:"7d",spend:{connected:true,currency:"USD",total:33,unmatched:3,
    songs:[{title:"Green",spend:30,taps:15}],ads:[{song:"Green",ad:"Cut A",campaign:"North",spend:30,taps:4}]}};
  const sheet={connected:true,money:{rows:[{d:"2026-12-13",amount:100,platform:"Facebook",meta:true,currency:"USD"},
    {d:"2026-12-14",amount:4,platform:"Google Ads",currency:"EUR",song:"Green"},
    {d:"2026-12-16",amount:7,platform:"TikTok",currency:"USD",song:"Blue"},
    {d:"2026-12-19",amount:1,platform:"TikTok Ads",currency:"USD",song:"Blue"},
    {d:"2026-12-12",amount:900,platform:"TikTok",currency:"USD"},
    {d:"2026-12-20",amount:900,platform:"Google",currency:"EUR"},
    {d:"2026-12-19",amount:null,platform:"Google",currency:"EUR"},
    {d:"2026-12-19",amount:4,platform:"Other <demo>",currency:"GBP"}]}};
  const a=R.ads(o,sheet);assert.equal(a.total.USD,41);assert.equal(a.total.EUR,4);assert.equal(a.total.GBP,4);
  assert.equal(a.platforms.length,4);assert.equal(a.platforms.find(p=>p.name==="TikTok").total.USD,8);
  assert.equal(a.platforms.find(p=>p.name==="Meta").source,"direct");
  const html=R.adsHtml(a,"7d");assert.match(html,/Green/);assert.match(html,/Cut A/);assert.match(html,/Other &lt;demo&gt;/);
  assert.doesNotMatch(html,/<demo>|undefined|NaN|Nova|Laura|Grok|data-capcall|POST/);
  const fallback=R.ads({...o,spend:{connected:true,error:"private reason"}},sheet);
  assert.equal(fallback.total.USD,108);assert.ok(fallback.partial);
  assert.doesNotMatch(R.adsHtml(fallback,"7d"),/private reason/);
});
test("Ads missing sources do not masquerade as zero spend or successful reads",()=>{
  const a=R.ads({from:"2026-12-01",to:"2026-12-07",spend:{connected:false}},null);
  assert.equal(a.partial,true);assert.equal(a.platforms.length,0);
  assert.match(R.adsHtml(a,"7d"),/No spend reported|No reports|unavailable/i);
  assert.doesNotMatch(R.adsHtml(a,"7d"),/0\.00|All clear|connected successfully/);
});
test("Only Ads, Content and Farm boot, with no legacy desk or bot entry points",()=>{
  const html=read("hq.html").split("<body")[1];
  assert.match(html,/data-hq-mode="ads-content-farm"/);
  assert.doesNotMatch(html,/src="js\/hq-(staff|pages|growth)\.js|id="(?:team|messages|profiles|songs|today|pages)"|data-tab="team"|jump to any page, song, bot/i);
  assert.match(html,/src="js\/hq-report\.js/);
  assert.match(html,/data-ws="badscandal"/);
});


test("Authenticated Ads projections exclude staff data and aggregate without inventing engagement",async()=>{
  const {campaigns, trackerView, adsView}=await import("../netlify/lib/ads-view.mjs");
  const list=campaigns([{campaign:"North",ad:"Clip A",currency:"USD",spend:2.33,impressions:210,linkClicks:10,lpv:1},
    {campaign:"North",ad:"Clip B",currency:"USD",spend:3.81,impressions:100,linkClicks:null,lpv:1},
    {campaign:"North",currency:"EUR",spend:5.1,reach:19,adset:"private"}]);
  assert.equal(list.length,2);
  assert.deepEqual(list.find(x=>x.currency==="USD"),{name:"North",currency:"USD",spend:6.14,impressions:310,linkClicks:null,lpv:2});
  const tracker=trackerView({connected:true,today:"2026-12-19",money:{rows:[],cap:{amount:45,notRead:["sensitive note"]}},team:["other"],notes:"other"});
  assert.ok(tracker.money);assert.doesNotMatch(JSON.stringify(tracker),/sensitive note|other/);
  const ov=adsView({range:"7d",from:"2026-12-13",to:"2026-12-19",spend:{connected:true,campaigns:list},songs:["private"],health:"private",homeCard:"private"});
  assert.equal(ov.spend.campaigns.length,2);assert.doesNotMatch(JSON.stringify(ov),/private/);
  assert.equal(trackerView({connected:false,need:"private"}).connected,false);
  assert.doesNotMatch(JSON.stringify(trackerView({connected:true,error:"private"})),/private/);
});


test("Only active farm destinations contribute. A stale record cannot recreate an account removed from the roster",()=>{
  const data=f();
  data.accounts.push({id:"tiktok:disabled",enabled:false});
  for (const account of ["tiktok:disabled","instagram:former","youtube:former"]) {
    const yt=account.startsWith("youtube:");
    const opt=yt?{yt:{publicCheck:"confirmed",url:"https://youtu.be/abcd1234XYa"}}:{};
    (yt?data.youtube.rows:data.schedule).push(row(yt?3:0,"old-"+account,day(17),{account,stats:{views:100},...opt}));
  }
  const w=R.week(data,roster);
  assert.equal(w.accounts,4); assert.equal(w.posts,5);
  assert.doesNotMatch(R.weekHtml(w,{}),/disabled|former/);
});
test("A simultaneous view drop or incomplete YouTube feed cannot masquerade as a complete week",()=>{
  const data=f();
  data.totals.accounts[roster[1].id]=series([[13,200],[14,50],[19,240]]);
  data.youtube={rows:null,channels:roster.slice(-1)};
  const w=R.week(data,roster);
  assert.equal(w.platforms[0].rows.find(r=>r.id===roster[1].id).views,null);
  assert.equal(w.postsPartial,true); assert.equal(w.platforms[2].missing,true);
  assert.doesNotMatch(R.weekHtml(w,{}),/@bright<\/span><b><span class="sr">Posts <\/span>0/);
});
test("Ad-only projections whitelist the rendered fields of each record",async()=>{
  const {trackerView,adsView}=await import("../netlify/lib/ads-view.mjs");
  const extra={irrelevant:"do not display"};
  const a=trackerView({connected:true,money:{rows:[{d:"2026-12-19",platform:"Ads",amount:2,currency:"EUR",...extra}]}});
  const b=adsView({spend:{connected:true,total:10,currency:"EUR",...extra,
    ads:[{ad:"Clip A",spend:2,...extra}],campaigns:[{name:"Campaign A",spend:8,...extra}],songs:[{title:"Song A",...extra}]}});
  assert.equal(a.money.rows[0].amount,2);assert.equal(b.spend.total,10);
  assert.equal(b.spend.ads[0].ad,"Clip A");assert.equal(b.spend.campaigns[0].name,"Campaign A");
  assert.doesNotMatch(JSON.stringify([a,b]),/do not display/);
});


test("An unreadable tracker cannot look like empty or complete spend", async()=>{
  const {trackerView}=await import("../netlify/lib/ads-view.mjs");
  const raw={connected:true,money:{rows:[]},sheetErrors:{Spend:{cells:2,readable:0,first:"#REF!"}}};
  assert.equal(trackerView(raw).connected,false);
  raw.sheetErrors.Spend.readable=1;
  const view=trackerView(raw);assert.equal(view.connected,true);
  const a=R.ads({from:"2026-12-01",to:"2026-12-04",spend:{connected:true,total:150,currency:"USD"}},view);
  assert.equal(a.partial,true);assert.doesNotMatch(R.adsHtml(a,"custom"),/#REF!/);
});

test("The Ads song breakdown shows people-only taps and Meta cost per tap with no cross-currency averaging",()=>{
  const report={from:"2026-12-01",to:"2026-12-15",pages:[{id:"north",title:"North",taps:20},{id:"east",title:"East",taps:0}],
    spend:{connected:true,currency:"EUR",total:10,songs:[{title:"North",spend:10,taps:20}]}};
  const sheet={connected:true,money:{rows:[{song:" north ",platform:"TikTok",currency:"USD",amount:40,d:"2026-12-11"},
    {song:"East",platform:"TikTok",currency:"USD",amount:20,d:"2026-12-12"}]}};
  const a=R.ads(report,sheet), view=R.adsHtml(a,"custom");
  assert.equal(a.songs.length,2);
  assert.match(view,/Spotify taps by people[\s\S]+>20</);
  assert.match(view,/Meta cost per tap[\s\S]+EUR 0\.50/);
  assert.equal(view.match(/Meta cost per tap/g).length,1);
  assert.doesNotMatch(view,/NaN|Infinity|USD 0\.50/);
});
test("The monthly budget includes the old thresholds and pace, with no forecast for incomplete reports",()=>{
  const cap={month:"2026-12",amount:200,currency:"USD",spent:90,lastDay:"2026-12-19",status:"ok",perDay:8,warn:155,stop:180,stopDay:31};
  const html=c=>R.adsHtml(R.ads({spend:{connected:true,total:0}},{connected:true,money:{cap:c,rows:[]}}),"today");
  const x=html(cap);
  assert.match(x,/45%/);assert.match(x,/USD 110\.00 left/);
  assert.match(x,/USD 155\.00/);assert.match(x,/USD 180\.00/);
  assert.match(x,/USD 8\.00 a day/);assert.match(x,/31 Dec/);
  for(const c of [{gaps:2},{missingRate:true},{lastDay:"2026-11-30"}]){
    assert.doesNotMatch(html({...cap,...c}),/USD 110\.00 left|USD 8\.00 a day|31 Dec/);
  }
  assert.match(html({...cap,status:"lukes_call"}),/Reporting only/);
  assert.doesNotMatch(html({...cap,status:"lukes_call"}),/Stop at/);
});
