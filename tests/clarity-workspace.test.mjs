/* 19 Dec 2026. Farm account history replaced the Grok questions. Sign-in,
   retries, stale replies and a switch to another workspace still need protection. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = f=>readFileSync(new URL("../js/hq-"+f+".js",import.meta.url),"utf8");
const code=read("workspaces");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function app(hash="#farm",sample=false) {
  const events={}, calls=[], sent=[], failures=[], updates=[], writes=[];
  const node=()=>({hidden:false,innerHTML:"",textContent:"",querySelectorAll:()=>[],setAttribute(){},removeAttribute(){},
    addEventListener(type,fn){this[type]=fn;},childElementCount:0});
  const els={wsBody:node(),editsBody:node(),farmNav:node(),adsReport:node(),adsStatus:node(),adDates:node(),adsRangeSelect:node()};
  const doc={
    body:{classList:{toggle(){}},dataset:{hqMode:"ads-content-farm"}},
    addEventListener(name,fn){(events[name]||=[]).push(fn);},
    dispatchEvent(e){for(const f of events[e.type]||[]) f(e);},
    querySelectorAll:()=>[],getElementById:name=>els[name]||null
  };
  const emit=(type,detail={})=>doc.dispatchEvent({type,detail});
  const login=()=>emit("hq:refreshed",{loggedIn:true,startedAt:Date.now()});
  const ctx={document:doc,location:{hash},history:{replaceState(){}},localStorage:{getItem:()=>"label",setItem:(k,v)=>writes.push([k,v])},
    CustomEvent:function(type,e){this.type=type;this.detail=e?.detail;},URLSearchParams,
    HQEdits:{wantsWs:()=>true,pagesPatch:()=>updates.push(true)}, HQ:{sample,
      getJSON:url=>new Promise((resolve,reject)=>calls.push({url,resolve,reject})),
      postJSON:(...args)=>sent.push(args),authFail:r=>{failures.push(r.s);emit("hq:login");}
    }};
  ctx.window=ctx;
  vm.createContext(ctx);
  vm.runInContext(read("report"),ctx);vm.runInContext(code,ctx);
  const api=ctx.HQWorkspace;
  const answer=async(i,status=200,which="demo")=>{
    calls[i].resolve({s:status,j:{workspace:"farm",auto:{needsYou:[{id:which}]},needs:[{id:which}],accounts:[{id:which}],posts:[],numbers:{posts:2}}});
    await tick();
  };
  return {api,els,emit,login,answer,calls,sent,failures,updates,writes};
}

test("No desk reads or writes on boot. Only one in-flight request for the Farm projection.",async()=>{
  const a=app();
  a.api.need();assert.equal(a.calls.length,0);
  a.login();a.api.need();a.api.need();
  assert.deepEqual(a.calls.map(c=>c.url),["/api/staff/workspace?ws=farm&view=accounts"]);
  await a.answer(0);
  assert.equal(a.api.data().accounts[0].id,"demo");
  assert.equal(a.api.data().auto,undefined);assert.equal(a.api.data().needs,undefined);
  a.emit("click",{target:{closest:q=>q.includes("data-wschoice")?{}:null}});
  assert.deepEqual(a.sent,[]);
  assert.doesNotMatch(code,/wschoice|postJSON|fmBotsSlot|staff\/board/);
});
test("A re-read after a saved account change defeats an older pending reply. A failed read offers retry.",async()=>{
  const a=app();
  a.login();a.api.reload();await a.answer(1,200,"new");await a.answer(0,200,"old");
  assert.equal(a.api.data().accounts[0].id,"new");
  a.api.reload();a.calls[2].reject(Error("offline"));await tick();
  assert.equal(a.api.unavailable(),true);
  assert.equal(a.api.data().accounts[0].id,"new");
  a.api.need();await a.answer(3,200,"fresh");
  assert.equal(a.api.unavailable(),false);assert.equal(a.api.data().accounts[0].id,"fresh");
  assert.equal(a.updates.length,3);
});
test("Signed-out and rejected sessions clear private account records and ignore late answers",async()=>{
  for (const status of [401,403]) {
    const a=app("#farm",true);
    a.login();assert.match(a.calls[0].url,/&sample=1$/);
    await a.answer(0);a.api.reload();a.emit("hq:login");
    assert.equal(a.api.data(),null);
    a.login();await a.answer(2,status);await a.answer(1,200,"past");
    assert.deepEqual(a.failures,[status]);assert.equal(a.api.data(),null);
    assert.deepEqual(a.sent,[]);
  }
});
test("Content and old links cannot fetch or display the artist board. Ads race and access errors clear the report.",async()=>{
  /* 26 Dec 2026: HQ is Farm only, so an old Content link opens Farm and reads only the Farm projection */
  const a=app("#content");
  assert.equal(a.api.mode(),"accounts");assert.equal(a.calls.length,0);
  a.login();assert.deepEqual(a.calls.map(c=>c.url),["/api/staff/workspace?ws=farm&view=accounts"]);
  for(const hash of ["#team","#messages","#profiles","#songs/sample","#today","#ads"]) {
    const b=app(hash);
    assert.equal(b.api.mode(),"ads");assert.equal(b.calls.length,0);
    b.login();assert.deepEqual(b.calls.map(c=>c.url),["/api/admin/overview?range=7d&view=ads","/api/hq/data?view=ads"]);
    const html=b.els.adsReport;
    b.els.adsRangeSelect.value="30d";b.els.adsRangeSelect.change();
    const response=(name)=>({s:200,j:{from:"2026-12-01",to:"2026-12-09",spend:{connected:true,currency:"USD",total:3,
      campaigns:[{name,spend:3,currency:"USD"}]}}});
    b.calls[2].resolve(response("new"));b.calls[3].resolve({s:503});await tick();
    assert.match(html.innerHTML,/new/);assert.match(html.innerHTML,/Partial reports/);
    b.calls[0].resolve(response("old"));b.calls[1].resolve({s:503});await tick();
    assert.doesNotMatch(html.innerHTML,/old/);
    b.login();b.calls[4].resolve({s:403});await tick();
    assert.equal(html.innerHTML,"");assert.equal(b.api.ready(),false);
    b.calls[5].resolve(response("late"));await tick();
    assert.equal(html.innerHTML,"");assert.deepEqual(b.sent,[]);
    assert.ok(b.writes.every(([key])=>key==="bs_hq_ws"));
  }
});

test("Ad dates never silently change the requested period, even when Meta is unavailable",async()=>{
  const a=app("#ads");a.login();
  const el=a.els, dates=el.adDates;
  dates.elements={from:{value:"",focus(){}},to:{value:""}};
  el.adsRangeSelect.value="custom";el.adsRangeSelect.change();
  const submit=(from,to)=>{
    dates.elements.from.value=from;dates.elements.to.value=to;
    dates.submit({preventDefault(){}});
  };
  submit("2025-01-01","2025-05-01");
  assert.match(el.adsStatus.textContent,/120 days/);
  assert.equal(a.calls.length,2);
  submit("2025-01-01","2025-04-30");
  assert.match(a.calls[2].url,/from=2025-01-01&to=2025-04-30/);
  a.calls[2].resolve({s:503});a.calls[3].resolve({s:503});await tick();
  assert.match(el.adsReport.innerHTML,/1 Jan.*30 Apr/);
  el.adsRangeSelect.value="all";el.adsRangeSelect.change();
  assert.match(a.calls[4].url,/range=all&view=ads/);
  a.calls[4].resolve({s:503});a.calls[5].resolve({s:200,j:{connected:true,money:{rows:[{d:"2026-10-12",amount:123,currency:"EUR",platform:"Ads"}]}}});await tick();
  assert.match(el.adsReport.innerHTML,/EUR 123\.00/);
});
