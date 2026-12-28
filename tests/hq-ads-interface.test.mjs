/* Isolated Ads rendering and keyboard interactions. No network or stored data. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const markup = read("hq.html").split('<div id="wsBody"')[1].split("</main>")[0];
const visit = {time:"2026-03-16 09:00", tag:"example", country:"ie", device:"iphone", app:"safari", other:[]};

function report(rows) {
  return {
    link:"demo", links:[{id:"demo",title:"Sample",stores:["apple"]}], range:"7d", days:7, from:"2026-03-10", to:"2026-03-16",
    hidden:{visits:0}, kpis:{visits:rows.length, taps:0, prev:{}}, spark:{}, series:{},
    funnel:{visits:rows.length, spotify:0}, speed:{fast:{v:0},slow:{v:0}}, meta:{sent:0,notSent:0},
    byAd:[], byCountry:[], byApp:[], byDevice:[], bySource:[], refs:[], log:rows, logTotal:rows.length
  };
}

function fixture() {
  const elements = new Map(), events = {}, calls = [];
  let data;
  function el(id) {
    if (!elements.has(id)) elements.set(id,{
      id, value:"", textContent:"", innerHTML:"", children:[], attrs:{}, on:{}, classList:{toggle(){}},
      addEventListener(type,fn){ this.on[type]=fn; },
      getAttribute(k){ return this.attrs[k]; }, setAttribute(k,v){ this.attrs[k]=v; }, removeAttribute(k){ delete this.attrs[k]; },
      querySelector(){return null;}, querySelectorAll(){return [];},
      focus(){this.focused=true;}, scrollIntoView(o){this.scrolled=o.block;}
    });
    return elements.get(id);
  }
  const doc = {body:{dataset:{hqMode:"ads-content-farm"},classList:{toggle(){}}},getElementById:el,
    querySelectorAll(){return [];},querySelector(){return null;},addEventListener(k,f){(events[k] ||= []).push(f);}};
  const ctx=vm.createContext({document:doc,URLSearchParams,Intl,location:{hash:"#ads",pathname:"/hq",search:""},
    HQ:{suite:true,esc:s=>String(s).replaceAll("<","&lt;").replaceAll(">","&gt;"),
      async getJSON(url){calls.push(url);return {s:200,j:data};}}});
  ctx.window=ctx;
  for (const script of ["lib","traffic","workspaces"]) vm.runInContext(read("js/hq-"+script+".js"),ctx);
  return {el,ctx,calls,events,load(j){data=j;return ctx.HQTraffic.load("view=ads&range=7d");}};
}

test("Spend jumps to a focusable all-song heading without changing range, route or requesting a report",()=>{
  assert.match(markup,/data-jump-spend[^>]*>Spend/);
  assert.match(markup,/<h2 [^>]*tabindex="-1"[^>]*id="spendHeading">Ad spend/);
  const {el,ctx,calls,events}=fixture();
  el("adsRangeSelect").value="custom";
  for(const click of events.click) click({target:{closest:q=>q==="[data-jump-spend]"}});
  assert.equal(el("spendHeading").focused,true);
  assert.equal(el("spendHeading").scrolled,"start");
  assert.equal(el("adsRangeSelect").value,"custom");
  assert.equal(ctx.location.hash,"#ads");
  assert.equal(calls.length,0);
});

test("Traffic breakdown opens on demand, remains open on refresh and closes on logout",async()=>{
  assert.match(markup,/<details [^>]*id="trafficBreakdown">[\s\S]*?id="byCreative"[\s\S]*?id="bGeo"[\s\S]*?<\/details>/);
  const {el,ctx,load}=fixture();
  const j=report([visit]);
  j.byCountry=[{cc:"ie",v:1,t:0}];
  await load(j);
  assert.equal(el("trafficBreakdown").hidden,false);
  assert.match(el("bGeo").innerHTML,/Ireland/);
  el("trafficBreakdown").open=true;
  await load({...j,hidden:{visits:1}});
  assert.equal(el("trafficBreakdown").open,true);
  assert.match(el("trafficExcluded").textContent,/1 automated or test visit excluded/);
  ctx.HQTraffic.invalidate(true);
  assert.equal(el("trafficBreakdown").open,false);
  assert.equal(el("bGeo").innerHTML,"");
});

test("Stores tapped, results and filtered counts agree across desktop and phone, without changing CSV scope", async()=>{
  assert.equal(markup.match(/<th scope="col">/g).length,8);
  const {el,load,calls}=fixture();
  await load(report([{...visit,other:["apple"]},visit]));
  const csv=el("csv").href;
  el("logTools").on.click({target:{closest:()=>({getAttribute:()=>"yes"})}});
  for(const id of ["logBody","mlog"]){
    assert.match(el(id).innerHTML,/Apple Music/);
    assert.doesNotMatch(el(id).innerHTML,/>No(?: tap)?</);
  }
  assert.match(el("logFoot").textContent,/1 of 1 matching visit$/);
  el("fCc").value="us";
  el("fCc").on.change();
  assert.match(el("logBody").innerHTML,/Clear filters/);
  assert.equal(el("pgClear").hidden,false);
  el("logTools").on.click({target:{id:"pgClear"}});
  assert.equal(el("pgClear").hidden,true);
  assert.match(el("logFoot").textContent,/2 of 2 visits$/);
  assert.match(el("mlog").innerHTML,/No tap/);
  assert.equal(el("csv").href,csv);
  assert.equal(calls.length,1);
});

test("A mixed-store visit attributes timing and Meta delivery only to Spotify and escapes store names",async()=>{
  const {el,load}=fixture();
  await load(report([{...visit,spotify:true,other:["apple","<unknown>"],meta:false,tapMs:2120}]));
  for (const id of ["logBody","mlog"]) {
    assert.match(el(id).innerHTML,/Spotify · Apple Music · &lt;unknown&gt;/);
    assert.match(el(id).innerHTML,/Spotify tap not sent to Meta/);
    assert.doesNotMatch(el(id).innerHTML,/<unknown>/);
  }
  assert.match(el("mlog").innerHTML,/Spotify 2\.12 s/);
});

test("An empty visit log can coexist with historical visit totals and never implies zero page visits",async()=>{
  const {el,load}=fixture();
  await load(report([]));
  assert.equal(el("trafficBreakdown").hidden,true);
  assert.equal(el("tapRates").hidden,true);
  assert.equal(el("trafficExcluded").textContent,"");
  assert.match(el("funnel").innerHTML,/Try another page or date range/);
  const older=report([]);
  older.kpis.visits=older.funnel.visits=26;
  await load(older);
  assert.equal(el("tapRates").hidden,false);
  assert.equal(el("kVisits").textContent,"26");
  assert.equal(el("logCount").textContent,"No details available");
  assert.equal(el("logFoot").textContent,"");
  for (const id of ["logBody","mlog"]) assert.match(el(id).innerHTML,/No visit details/);
});

test("A retained tap filter only offers to clear when there are visit details to search",async()=>{
  const {el,ctx,load}=fixture();
  const tapped=el("tapped");
  tapped.setAttribute("data-f","yes");
  ctx.document.querySelectorAll=q=>q==="#logTools .chip"?[tapped]:[];
  await load(report([visit]));
  assert.equal(el("logCount").textContent,"1 visit");
  el("logTools").on.click({target:{closest:()=>tapped}});
  assert.match(el("logBody").innerHTML,/Clear filters/);
  const csv=el("csv").href;
  const older=report([]);
  older.kpis.visits=older.funnel.visits=26;
  await load(older);
  assert.equal(el("logCount").textContent,"No details available");
  assert.equal(el("logFoot").textContent,"");
  assert.equal(el("csv").href,csv);
  assert.equal(tapped.hidden,true);
  assert.equal(el("pgClear").hidden,true);
  assert.equal(el("fCc").hidden,true);
  assert.equal(el("fAd").hidden,true);
  for(const id of ["logBody","mlog"]){
    assert.match(el(id).innerHTML,/No visit details/);
    assert.doesNotMatch(el(id).innerHTML,/Clear filters|No matches/);
  }
  const current=report([{...visit,other:["apple"]},visit]);
  current.logTotal=current.kpis.visits=current.funnel.visits=26;
  await load(current);
  assert.equal(el("logCount").textContent,"26 visits");
  assert.equal(tapped.hidden,false);
  assert.equal(tapped.getAttribute("aria-pressed"),"true");
  assert.equal(el("pgClear").hidden,false);
  assert.equal(el("fCc").hidden,false);
  assert.equal(el("fAd").hidden,false);
  assert.equal(el("logFoot").textContent,"Showing 1 of 1 matching visit · Latest 2 of 26 available here");
});
