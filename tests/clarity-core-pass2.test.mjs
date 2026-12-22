/* Synthetic interactions against the page scripts. Requests and clocks are local stubs. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { packFieldsOut, releaseStepsOut } from "../netlify/lib/staff.mjs";
import { dashboard, emptySummary } from "../netlify/lib/admin.mjs";
await import("../js/hq-lib.js");
const source = name => readFileSync(new URL("../js/" + name + ".js", import.meta.url), "utf8");
const flush = () => new Promise(resolve => setImmediate(resolve));
function later() {
  let resolve, reject;
  const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
}
function page() {
  const elements = new Map(), storage = new Map(), intervals = new Map(), timers = [];
  function el(id) {
    if (elements.has(id)) return elements.get(id);
    const attrs = {}, handlers = {}, classes = new Set();
    const node = {
      id, hidden:true, value:"", innerHTML:"", textContent:"", children:[], options:[], dataset:{}, style:{}, disabled:false,
      classList:{
        add:k=>classes.add(k), remove:k=>classes.delete(k), contains:k=>classes.has(k),
        toggle(k,on){ if (on) classes.add(k); else classes.delete(k); }
      },
      setAttribute(k,v){ attrs[k] = String(v); }, getAttribute:k=>attrs[k] ?? null,
      removeAttribute(k){ delete attrs[k]; }, hasAttribute:k=>k in attrs,
      addEventListener(k,f){ (handlers[k] ||= []).push(f); },
      dispatchEvent(e){ for (const fn of handlers[e.type] || []) fn(e); },
      fire(type, extra={}) {
        const e = { type, target:node, preventDefault(){ this.defaultPrevented=true; }, stopPropagation(){}, ...extra };
        node.dispatchEvent(e); return e;
      },
      closest:()=>null, querySelector:()=>null, querySelectorAll:()=>[], matches:()=>false,
      click(){ node.fire("click"); }, focus(){ document.activeElement=node; }, scrollIntoView(){}, getClientRects:()=>[{}],
      getBoundingClientRect:()=>({height:0}), contains:()=>false, insertAdjacentHTML(){}, appendChild(){},
    };
    elements.set(id,node);
    return node;
  }
  const document = Object.assign(el("document"), {getElementById:el, body:el("body"), createElement:()=>el("created"),
    documentElement:{style:{setProperty(){}}}, activeElement:null, hidden:false});
  const location = {hash:"#songs",search:"",pathname:"/hq"};
  const history = {replaceState(a,b,url){ if (url) location.hash=url.slice(url.indexOf("#")); }};
  const window = Object.assign(el("window"), {document, location, history, HQLib:globalThis.HQLib, scrollTo(){}});
  const localStorage = {getItem:k=>storage.get(k) || null, setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const ctx = { window, document, location, history, localStorage, navigator:{}, URLSearchParams, Event,
    CustomEvent:class {constructor(type,o){Object.assign(this,{type},o);}},
    setTimeout(fn,ms){timers.push({fn,ms}); return fn;},clearTimeout(){},
    setInterval(fn,ms){ intervals.set(fn,ms); return fn; },clearInterval(fn){intervals.delete(fn);}
  };
  window.window=window; el("shell").hidden=false;
  const run = name => vm.runInNewContext(source(name),ctx,{filename:name+".js"});
  function target(values) {
    const t = el(Symbol());
    for (const [k,v] of Object.entries(values)) t.setAttribute(k,v);
    t.closest = sel => sel==="button" || Object.keys(values).some(k=>sel==="["+k+"]") ? t : null;
    return t;
  }
  return {window,document,ctx,el,location,storage,timers,intervals,run,target};
}

function minimalBoard() {
  return {today:"2026-01-03",packFields:packFieldsOut(),releaseSteps:releaseStepsOut(),releases:[],staff:[],
    connector:{botsOn:true},waiting:{luke:[]},threads:[]};
}
function desk() {
  const p = page(), {window,el,target} = p;
  const board = minimalBoard(), sent=[], reads=[], writes=[];
  const hq = window.HQ = {
    comingCard:()=>"",esc:String, sample:false, sheet:()=>null, overview:()=>null, kept:()=>null, authFail:()=>false,
    showShell(){}, net(){}, keep(){}, drawFeed(){}, boardChanged(){}, releasesBroken:()=>false,
    getJSON(url){reads.push(url);return Promise.resolve({s:200,j:board});},
    postJSON(url,body){ const wait=later(); writes.push(wait); sent.push({url,body}); return wait.promise; }
  };
  p.run("hq-staff");
  const input=(key,value,pick=false)=>{
    const t=target({"data-rf":key,...(pick?{"data-pick":key}:{})});
    t.value=value; el("relForm").fire(pick ? "change":"input",{target:t});
  };
  const act=(name,attr={})=>el("relForm").fire("click",{target:target({"data-rf-act":name,...attr})});
  const open=async()=>{ await window.HQStaff.reload(); el("relNew").click(); input("title","Sample"); input("date","2026-02-01"); };
  const saved=(missing=[])=>({s:200,j:{ok:true,release:{id:"example",title:"Sample",status:"draft",date:"2026-02-01",pack:{},missing}}});
  return {...p,hq,board,sent,reads,writes,input,act,open,saved};
}

test("A late Save retains newer input, rekeys the draft and sends a fresh delta on the next save", async()=>{
  const p=desk(); await p.open();
  p.act("send");
  p.input("lyrics","new draft");
  p.writes[0].resolve(p.saved()); await flush();
  assert.equal(p.el("relForm").hidden,false);
  assert.match(p.el("rfFoot").innerHTML,/newer edits/);
  const key=p.window.HQLib.formKey("example");
  assert.equal(JSON.parse(p.storage.get(key)).vals.lyrics,"new draft");
  assert.equal(p.storage.has(p.window.HQLib.formKey("")),false);
  p.act("send-yes"); assert.equal(p.sent.length,1);
  p.act("save"); assert.equal(p.sent[1].body.id,"example");
  assert.equal(p.sent[1].body.pack.lyrics,"new draft");
});

test("Changing a suggested day revokes the prior confirmation, including a queued second click", async()=>{
  const p=desk(); await p.open(); p.act("send");
  p.writes[0].resolve(p.saved()); await flush();
  assert.match(p.el("rfFoot").innerHTML,/send-yes/);
  p.act("pickdate",{"data-date":"2026-02-12"});
  p.act("send-yes");
  assert.equal(p.sent.length,1);
  assert.doesNotMatch(p.el("rfFoot").innerHTML,/send-yes/);
});

test("Changing a pick list invalidates Send anyway",async()=>{
  const p=desk(); await p.open(); p.act("send");
  p.writes[0].resolve(p.saved([{key:"genre",required:true,short:"Genre"}])); await flush();
  assert.match(p.el("rfFoot").innerHTML,/anyway-yes/);
  p.input("genre","Other",true); p.act("anyway-yes");
  assert.doesNotMatch(p.el("rfFoot").innerHTML,/anyway-yes/);
  assert.equal(p.sent.length,1);
});

test("A confirmed send locks once, releases on failure, and requires a fresh confirmation",async()=>{
  const p=desk(); await p.open(); p.act("send");
  p.writes[0].resolve(p.saved()); await flush();
  p.act("send-yes"); p.act("send-yes");
  assert.equal(p.sent.length,2); assert.equal(p.el("relForm").inert,true);
  p.writes[1].reject(Error("offline")); await flush();
  assert.equal(p.el("relForm").inert,false);
  assert.match(p.el("rfFoot").innerHTML,/No confirmation/);
  p.act("send-yes"); assert.equal(p.sent.length,2);
});

test("A staff answer cannot reopen the shell or fill the cache after login",async()=>{
  const p=desk(), wait=later();
  let changes=0;
  p.hq.getJSON=()=>wait.promise;
  p.hq.showShell=p.hq.keep=()=>changes++;
  const read=p.window.HQStaff.reload();
  p.document.fire("hq:login");
  wait.resolve({s:200,j:p.board}); await read;
  assert.equal(changes,0); assert.equal(p.window.HQStaff.board(),null);
});

test("A team switch confirmation cannot reverse a status changed during refresh",async()=>{
  const p=desk(); await p.window.HQStaff.reload();
  const tap=k=>p.el("team").fire("click",{target:p.target({"data-key":k})});
  tap("ask"); p.board.connector.botsOn=false; await p.window.HQStaff.reload(); tap("yes");
  assert.equal(p.sent.length,0);
  assert.match(p.el("connCard").innerHTML,/Connection changed/);
});

function app() {
  const p=page(), reads=[], registrations=[], posted=[];
  p.window.HQApp={platform:"ios",env:"sandbox",app:"example.test",version:"1",tz:"UTC"};
  p.window.webkit={messageHandlers:{hqApp:{postMessage:m=>posted.push(m)}}};
  p.window.HQ={
    getJSON(){ const q=later(); reads.push(q); return q.promise; },
    postJSON(path,body){ const q=later(); registrations.push({path,body,...q}); return q.promise; }
  };
  p.run("hq-app");
  const ready=()=>p.document.fire("hq:refreshed",{detail:{loggedIn:true,startedAt:Date.now()+1}});
  const token=ch=>p.window.fire("hqapp",{detail:{type:"token",token:ch.repeat(64)}});
  return {...p,reads,registrations,posted,ready,token};
}
test("A failed older registration retries only the newest token after reconnect",async()=>{
  const p=app();
  p.ready(); p.token("a"); p.token("b");
  assert.equal(p.registrations.length,1);
  p.registrations[0].reject(Error("offline")); await flush();
  p.document.fire("visibilitychange");
  assert.equal(p.registrations.length,2);
  assert.equal(p.registrations[1].body.token,"b".repeat(64));
  p.registrations[1].resolve({s:200,j:{ok:true}}); await flush();
  p.ready();
  assert.equal(p.registrations.length,2);
});

test("An old waiting count cannot overwrite a newer count or cross the login screen",async()=>{
  const p=app(), reply=count=>({s:200,j:{count}});
  p.ready(); p.ready();
  p.reads[1].resolve(reply(3)); await flush(); p.reads[0].resolve(reply(9)); await flush();
  assert.equal(p.posted.at(-1).count,3);
  p.ready(); p.document.fire("hq:login"); p.ready();
  p.reads[2].resolve(reply(7)); await flush();
  assert.equal(p.posted.at(-1).type,"ready");
  p.reads[3].resolve(reply(0)); await flush();
  assert.equal(p.posted.at(-1).count,0);
});

test("Search has an operable Close button, returns keyboard focus and refuses a second dialog",()=>{
  const p=page(), {el,document,window}=p;
  window.HQ={esc:String};
  const opener=el("cmdBtn"), box=el("cmdBox"), input=el("cmdInput");
  const exit=el("cmdClose");
  p.run("hq-cmd");
  opener.focus(); opener.click(); assert.equal(document.activeElement,input);
  input.fire("keydown",{key:"Tab",shiftKey:true});
  assert.equal(document.activeElement,exit);
  exit.fire("keydown",{key:"Tab"}); assert.equal(document.activeElement,input);
  exit.click(); assert.equal(document.activeElement,opener); assert.ok(box.hidden);
  document.querySelector=k=>k.includes("dialog")?el("other"):null;
  opener.click(); assert.ok(box.hidden);
});

test("Tab wraps across visible, enabled Sources controls in both directions",()=>{
  const p=page(), {el,document}=p;
  p.run("hq-shell");
  const first=el("healthClose"), last=el("healthRefresh"), disabled=el("peopleBtn");
  for (const n of [first,last,disabled]) n.tabIndex=0;
  disabled.disabled=true;
  el("healthSheet").querySelectorAll=()=>[first,last,disabled];
  el("healthBtn").click(); assert.equal(document.activeElement,first);
  document.fire("keydown",{key:"Tab",shiftKey:true}); assert.equal(document.activeElement,last);
  document.fire("keydown",{key:"Tab"}); assert.equal(document.activeElement,first);
  document.fire("keydown",{key:"Escape"}); assert.equal(document.activeElement,el("healthBtn"));
});

test("A Pages failure offers one local retry and no unrelated workspace warning",async()=>{
  const p=page(), {window,el,document}=p;
  const notices=[];
  document.body.setAttribute("data-view","pages");
  window.HQ={esc:String, rangeQuery:()=>new URLSearchParams("range=7d"),kept:()=>null,
    authFail:()=>false,net:(k,msg)=>{if(msg)notices.push(k);},getJSON:async()=>({s:502})};
  p.run("hq-pages"); await window.HQPages.load();
  assert.equal((el("pgLoading").innerHTML.match(/data-pages-retry/g)||[]).length,1);
  assert.deepEqual(notices,[]);
  assert.equal(el("pgBody").hidden,true);
});

test("A range changed offscreen is requested on return while the earlier Pages read is still pending",async()=>{
  const p=page(), {window,el,document}=p;
  const reads=[];
  let range="7d";
  document.body.setAttribute("data-view","pages");
  window.HQ={esc:String, rangeQuery:()=>new URLSearchParams({range}),kept:()=>null,keep(){},showShell(){},
    authFail:()=>false,net(){},getJSON(url){const q=later(); reads.push({url,...q});return q.promise;}};
  p.run("hq-pages"); const old=window.HQPages.load();
  document.body.setAttribute("data-view","songs"); range="30d"; await window.HQPages.reload();
  document.body.setAttribute("data-view","pages"); document.fire("hq:view",{detail:{tab:"pages"}});
  assert.equal(reads.length,2); assert.match(reads[1].url,/range=30d/);
  const j=dashboard(emptySummary(),emptySummary(),["2026-01-03"],"example");
  j.links=[{id:"example",title:"Example"}];
  reads[1].resolve({s:200,j}); await flush();
  reads[0].resolve({s:502}); await old;
  assert.equal(el("pgLoading").hidden,true);
  assert.match(el("csv").href,/range=30d/);
});

function primary() {
  const p=page(), reads=[];
  p.ctx.fetch=(path,opts)=>{
    const q=later(); reads.push({path,opts,...q});
    return q.promise;
  };
  p.run("hq");
  const reply=(read,status,j)=>read.resolve({status,json:async()=>j});
  const get=path=>reads.find(r=>r.path.startsWith(path));
  return {...p,reads,reply,get};
}

test("A refused session cannot be reopened by late sheet, owner, overview or reader answers",async()=>{
  const p=primary(), h=p.window.HQ;
  p.document.fire("DOMContentLoaded");
  const me=h.loadMe();
  h.authFail({s:401,u:"/api/one"}); h.authFail({s:401,u:"/api/two"});
  assert.equal(p.el("shell").hidden,true);
  for (const r of p.reads) p.reply(r,200,{me:{name:"Sample",role:"admin",owner:true},connected:true,songs:[]});
  await me; await flush();
  assert.equal(p.el("shell").hidden,true);
  assert.equal(p.el("login").hidden,false);
  assert.equal(h.me ?? null,null);
  assert.equal(h.sheet(),null); assert.equal(h.overview(),null); assert.equal(h.instagram(),null);
  assert.equal([...p.storage.keys()].some(k=>k.startsWith("bs_hq_last_")),false);
  assert.equal(p.intervals.size,0);
});

test("The most recent session read owns permissions even if responses arrive backwards",async()=>{
  const p=primary(), h=p.window.HQ;
  const old=h.loadMe(), next=h.loadMe();
  p.reply(p.reads[1],200,{me:{name:"Example",role:"member",owner:false}}); await next;
  p.reply(p.reads[0],200,{me:{name:"Example",role:"admin",owner:true}}); await old;
  assert.equal(h.me.owner,false);
  assert.equal(p.el("peopleBtn").hidden,true);
});

async function slimRelease() {
  const p=desk();
  const base={id:"draftone",status:"draft",title:"Draft one",pack:{},date:"",steps:[],missing:[],slim:true};
  p.board.releases.push(base);
  await p.window.HQStaff.reload();
  const pending=[];
  p.hq.getJSON=()=>{const q=later();pending.push(q);return q.promise;};
  const edit=p.target({"data-rel":"edit","data-id":base.id});
  const click=()=>p.el("songs").fire("click",{target:edit});
  const reply={s:200,j:{release:{...base,slim:false}}};
  return {...p,edit,pending,click,reply};
}
test("A timed out editor can retry immediately and ignores its old answer",async()=>{
  const p=await slimRelease(); p.click();
  assert.equal(p.edit.disabled,true);
  p.timers.find(t=>t.ms===12000).fn(); await flush();
  assert.equal(p.edit.disabled,false);
  assert.match(p.el("relMsg").textContent,/too long/);
  p.click(); p.pending[0].resolve(p.reply); await flush();
  assert.equal(p.el("relForm").hidden,true);
  assert.equal(p.edit.disabled,true);
  p.pending[1].resolve(p.reply); await flush();
  assert.equal(p.el("relForm").hidden,false);
  assert.equal(p.edit.disabled,false);
});
test("A delayed release opens no form after navigation to another tab",async()=>{
  const p=await slimRelease(); p.click();
  p.location.hash="#team"; p.window.fire("hashchange");
  p.pending[0].resolve(p.reply); await flush();
  assert.equal(p.el("relForm").hidden,true);
  assert.equal(p.edit.disabled,false);
});
test("Session reset drops a pending release save without a follow-up read or confirmation",async()=>{
  const p=desk(); await p.open(); p.act("send");
  p.document.fire("hq:login");
  p.writes[0].resolve(p.saved()); await flush();
  assert.equal(p.el("relForm").hidden,true);
  assert.equal(p.sent.length,1);
  assert.equal(p.reads.length,1);
  assert.equal(p.window.HQStaff.board(),null);
});
test("A new compose draft survives the preceding message confirmation",async()=>{
  const p=desk(); await p.window.HQStaff.reload();
  p.el("msgText").value="First message";
  p.el("composeForm").fire("submit");
  p.el("msgText").value="Unsent changes";
  p.writes[0].resolve({s:200,j:{ok:true}}); await flush();
  assert.equal(p.el("msgText").value,"Unsent changes");
});
test("Changing a handoff reference or outcome resets the human verification checkbox",()=>{
  const p=desk(), check=p.el("verified");
  const tile={querySelector:s=>s==="[data-checked]"?check:null};
  for (const attr of ["data-outcome","data-rnref"]) {
    check.checked=true;
    const input=p.target({[attr]:""});
    input.closest=()=>tile;
    p.document.fire("input",{target:input});
    assert.equal(check.checked,false);
  }
});
test("The app update guard sees a pending handoff even after field focus has left the tile",()=>{
  const p=desk(), staff=p.window.HQStaff;
  assert.equal(staff.pendingEdits(),false);
  const fields=[{dataset:{rnfield:"example"},value:"changed",defaultValue:"initial"}];
  p.el("relPage").querySelector=()=>({querySelectorAll:()=>fields});
  assert.equal(staff.pendingEdits(),true);
  fields[0].value="initial";
  assert.equal(staff.pendingEdits(),false);
});
test("A mobile login reset interrupts profile preparation before a write",async()=>{
  const p=desk();
  let img, requests=0;
  p.ctx.URL={createObjectURL:()=>"blob:fixture",revokeObjectURL(){}};
  p.ctx.Image=class {constructor(){img=this;this.naturalHeight=this.naturalWidth=1;}};
  p.ctx.XMLHttpRequest=class {constructor(){requests++;}};
  const file=p.el("profPhoto"); file.files=[{}]; file.fire("change");
  assert.equal(p.window.HQStaff.pendingEdits(),true);
  p.document.fire("hq:login");
  img.onload(); await flush();
  assert.equal(requests,0);
  assert.equal(p.el("profPhotoProg").textContent,"");
  assert.equal(p.el("profPhotoPrev").hidden,true);
});
test("Failure to save a profile master never replaces the existing preview",async()=>{
  const p=desk(), preview=p.el("profPhotoPrev"); preview.innerHTML="Saved image";
  let requests=0;
  p.ctx.URL={createObjectURL:()=>"blob:fixture",revokeObjectURL(){}};
  p.ctx.Image=class {set src(value){this.naturalHeight=this.naturalWidth=1; this.onload();}};
  p.document.createElement=()=>({getContext:()=>({drawImage(){}}),toBlob:done=>done({size:1})});
  p.ctx.FileReader=class {readAsDataURL(){this.result="data:,fixture";this.onload();}};
  p.ctx.XMLHttpRequest=class {
    constructor(){this.upload={};}
    open(){} setRequestHeader(){}
    send(){requests++;this.status=500;this.responseText="{}";this.onload();}
  };
  p.el("profPhoto").files=[{}]; p.el("profPhoto").fire("change"); await flush();
  assert.equal(requests,1);
  assert.equal(preview.innerHTML,"Saved image");
  assert.match(p.el("profPhotoProg").textContent,/not saved/i);
});
