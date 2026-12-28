/* The Calendar only observes accepted background work. No real network, uploads
   or bookings run here. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
const first = "2026-12-30";
const pending = { batch:"recent", count:2, booked:0, posts:0, pending:2, issues:0, firstDay:"", state:"writing" };
const scheduled = { ...pending, booked:2, posts:6, pending:0, firstDay:first, state:"done" };
const settle = () => new Promise(resolve => setImmediate(resolve));

function page() {
  let now = Date.parse("2026-12-28T15:00:00Z"), host, busy = false;
  const reads = [], events = {}, intervals = [], replies = [];
  const me = { id:"member", name:"Editor", role:"admin", owner:true };
  const farm = { online:true, timezone:"Europe/Dublin", accounts:[], schedule:[], phones:[], needs:[] };
  const posts = automatic => ({ items:[], autoPlan:true, me:me.name, automatic });
  const doc = { addEventListener(type, cb) { (events[type] ||= []).push(cb); }, hidden:false, getElementById:()=>null,
    querySelector:()=>null, querySelectorAll:()=>[], activeElement:null };
  const window = {
    HQWorkspace:{current:()=>"farm"}, HQCalendar:{busy:()=>busy, open:h=>{host=h;}, toolbar:()=>"", counts(){}, checkSession(){}, reset(){}},
    HQ:{ me, getJSON(path) {
      reads.push(path);
      if (path === "/api/edits/farm/overview") return Promise.resolve({s:200,j:farm});
      assert.ok(["/api/edits/posts/auto-plan","/api/edits/posts"].includes(path));
      return Promise.resolve(replies.shift());
    }, postJSON() { assert.fail("Status updates cannot call a write endpoint"); } },
    addEventListener(){}, scrollTo(){}
  };
  class Clock extends Date { static now(){return now;} }
  runInNewContext(source,{window,document:doc,Date:Clock,setTimeout(){},clearTimeout(){},clearInterval(){},
    setInterval(fn,ms){ intervals.push({fn,ms}); },localStorage:{getItem:()=>null,setItem(){}},location:{hash:"#farm"}});
  const HQ = window.HQEdits, desk = HQ.state();
  Object.assign(desk,{farm,sub:"sched",posts:posts([{...pending,updatedAt:now}])});
  function dispatch(type,target={}) { for (const listener of events[type] || []) listener({target}); }
  function click(attr,value) {
    const target = {hasAttribute:k=>k===attr, getAttribute:k=>k===attr?value:null, closest:sel=>sel.includes("["+attr+"]")?target:null};
    dispatch("click",target);
  }
  return {desk,doc,reads,window,click,dispatch,dayOk:HQ.cal.dayOk,
    html:()=>HQ.schedHtml(desk.farm),
    block:value=>{busy=value;},
    reply:jobs=>replies.push({s:200,j:posts(jobs)}),
    defer:promise=>replies.push(promise),
    finish(batch=scheduled.batch,warning=false) {
      HQ.openUpload("upload");
      host.finish("",warning ? "Check Calendar" : "Accepted",null,warning,batch);
      host.showCalendar(first);
    },
    async tick(ms=12000) {
      now+=ms;
      for(const timer of intervals.filter(t=>t.ms===6000)) timer.fn();
      await settle();
    }
  };
}

test("Calendar reads a pending batch again after reopening and shows actual confirmed posts", async () => {
  const ui = page();
  assert.match(ui.html(),/Codex is writing captions · 2 videos/);
  assert.doesNotMatch(ui.html(),/data-csbooked/);
  ui.reply([{...pending,state:"scheduling"}]);
  await ui.tick();
  assert.match(ui.html(),/Scheduling 2 videos/);
  assert.deepEqual(ui.reads,["/api/edits/posts/auto-plan"]);
  ui.reply([scheduled]);
  ui.reply([scheduled]);
  await ui.tick();
  assert.match(ui.html(),/2 videos scheduled · 6 posts/);
  assert.match(ui.html(),/data-csbooked="2026-12-30">View Wed 30 Dec/);
  assert.deepEqual(ui.reads.slice(1),["/api/edits/posts/auto-plan","/api/edits/posts","/api/edits/farm/overview"]);
  await ui.tick(60000);
  assert.equal(ui.reads.length,4,"a resolved job no longer polls");
  Object.assign(ui.desk,{fsView:"list",fsTab:"failed",csPhone:"other",fsAcc:"other",fsPlatform:"tiktok",ccQ:{sched:"old"},fsHide:{scheduled:true},csFocus:"tasks",csTools:true});
  ui.click("data-csbooked",first);
  const d=ui.desk;
  assert.deepEqual([d.fsDay,d.fsView,d.fsTab,d.csPhone,d.fsAcc,d.fsPlatform,d.ccQ.sched,d.csTools],[first,"day","scheduled","","","","",false]);
  assert.deepEqual(Object.keys(d.fsHide),[]);
});

test("Calendar does not present a missing or incomplete receipt as a finished booking", async () => {
  const ui = page();
  ui.desk.posts.automatic = [{...pending,state:"scheduling",booked:1,posts:3}];
  assert.match(ui.html(),/1 of 2 videos booked/);
  ui.desk.posts.automatic = [{...scheduled,booked:1},{...scheduled,state:"cancelled"}];
  assert.doesNotMatch(ui.html(),/cs-upload-status/);
  ui.desk.posts.automatic = [{...pending,state:"attention",issues:1,booked:1,reason:"Try <unsafe>."}];
  assert.match(ui.html(),/1 video needs attention · 1 booked/);
  assert.match(ui.html(),/Try &lt;unsafe&gt;.*data-shelf="draft">Open Drafts/);
  ui.desk.posts.automatic = [{...pending,state:"checking"}];
  assert.match(ui.html(),/Booking not confirmed/);
  assert.doesNotMatch(ui.html(),/data-csbooked|Open Drafts/);
  await ui.tick();
  assert.deepEqual(ui.reads,[]);
});

test("A submission message lasts until its own batch appears, independently of prior bookings", async () => {
  const ui = page();
  ui.reply([{...scheduled,batch:"older"}]);
  ui.finish();
  await settle();
  assert.equal(ui.desk.fMsg.ok,true);
  assert.match(ui.html(),/Accepted/);
  assert.doesNotMatch(ui.html(),/2 videos scheduled/);
  ui.reply([pending]); ui.reply([pending]);
  await ui.tick();
  assert.equal(ui.desk.fMsg,null);
  assert.match(ui.html(),/Codex is writing captions/);
  assert.doesNotMatch(ui.html(),/Accepted/);
});

test("The handoff focuses the receipt and distinguishes acceptance from an unknown result", async () => {
  for (const warning of [false,true]) {
    const ui=page(), targets=[];
    ui.desk.posts.automatic=[];
    ui.doc.querySelector=selector=>selector.includes("[data-csupload]") ?
      {focus(){targets.push("focus");},scrollIntoView(){targets.push("scroll");}} : null;
    ui.reply([]);
    ui.finish("queued",warning);
    await settle();
    assert.deepEqual(targets,["focus","scroll"]);
    assert.match(ui.html(),/data-csupload role="status"/);
    if(warning) assert.doesNotMatch(ui.html(),/close this tab/);
    else assert.match(ui.html(),/You can close this tab/);
  }
});

test("An active upload and the latest valid completion are both visible", () => {
  const ui=page();
  ui.desk.posts.automatic=[pending,{...scheduled,batch:"complete"},{...scheduled,batch:"older"}];
  assert.match(ui.html(),/You can close this tab. HQ will finish scheduling automatically/);
  assert.match(ui.html(),/2 videos scheduled · 6 posts/);
  assert.equal((ui.html().match(/data-csbooked=/g)||[]).length,1);
});

test("Watch only a visible, permitted Calendar and ignore responses for a previous session", async () => {
  const ui = page();
  ui.window.HQ.me.owner=false;
  await ui.tick();
  assert.doesNotMatch(ui.html(),/cs-upload-status/);
  ui.desk.farm.canScheduleOwn=true;
  ui.doc.hidden=true;
  await ui.tick();
  ui.doc.hidden=false;
  ui.block(true);
  await ui.tick();
  ui.block(false);
  ui.desk.sub="phones";
  await ui.tick();
  ui.desk.sub="sched";
  ui.desk.posts.me="Another editor";
  await ui.tick();
  assert.doesNotMatch(ui.html(),/cs-upload-status/);
  assert.equal(ui.reads.length,0);
  ui.desk.posts.me="Editor";
  let release;
  ui.defer(new Promise(r=>{ release=r; }));
  await ui.tick();
  await ui.tick();
  assert.equal(ui.reads.length,1);
  ui.dispatch("hq:logout");
  release({s:200,j:{me:"Editor",automatic:[scheduled]}});
  await settle();
  assert.equal(ui.desk.posts,null);
  assert.doesNotMatch(ui.html(),/cs-upload-status/);
  assert.equal(ui.reads.length,1);
});

test("A receipt can show yesterday after midnight without making it a valid booking date", () => {
  const ui = page();
  const day="2026-12-27";
  ui.desk.posts.automatic=[{...scheduled,firstDay:day}];
  assert.match(ui.html(),/data-csbooked="2026-12-27"/);
  ui.click("data-csbooked",day);
  assert.equal(ui.desk.fsDay,day);
  assert.equal(ui.dayOk(day),false);
  ui.desk.posts.automatic=[{...scheduled,firstDay:'2026-12-30" onclick="alert(1)'}];
  assert.doesNotMatch(ui.html(),/data-csbooked|onclick/);
});

test("An outstanding status read cannot overtake the upload editor or cross a revoked session", async () => {
  const ui=page();
  let resolve;
  ui.defer(new Promise(r=>{ resolve=r; }));
  await ui.tick();
  ui.block(true);
  resolve({s:200,j:{me:"Editor",automatic:[scheduled]}});
  await settle();
  assert.match(ui.html(),/Codex is writing captions/);
  ui.block(false);
  ui.defer({s:403,j:{error:"Revoked"}});
  await ui.tick();
  assert.equal(ui.desk.posts,null);
  assert.match(ui.html(),/Calendar access changed/);
  assert.doesNotMatch(ui.html(),/cs-upload-status/);
  assert.deepEqual(ui.reads,["/api/edits/posts/auto-plan","/api/edits/posts/auto-plan"]);
});

test("Cancelling a booking removes its receipt and a failed refresh keeps watching unrelated uploads", async () => {
  const ui=page(), other={...pending,batch:"other"};
  ui.desk.posts.automatic=[scheduled,other];
  const actions=[];
  ui.window.HQ.postJSON=async (path, body)=>{
    actions.push([path,body.item]);
    return {s:200,j:{ok:true}};
  };
  ui.defer({s:503,j:{}});
  ui.click("data-fmcancelyes","example");
  await settle();
  assert.deepEqual(actions,[["/api/edits/farm/cancel","example"]]);
  assert.match(ui.html(),/Codex is writing captions/);
  assert.doesNotMatch(ui.html(),/data-csbooked/);
  ui.reply([{...other,state:"scheduling"}]);
  await ui.tick();
  assert.match(ui.html(),/Scheduling 2 videos/);
  assert.equal(ui.reads.at(-1),"/api/edits/posts/auto-plan");
});
