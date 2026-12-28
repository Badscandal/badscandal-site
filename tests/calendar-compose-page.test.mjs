/* Drive the Calendar dialog and its real queue, account picker, planner and
   HTTP handlers. Both storage and the caption writer are local fixtures. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";
import { setImmediate as tick } from "node:timers/promises";
import { accounts, room } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import * as F from "../netlify/lib/farm.mjs";

const source = ["calendar-queue","calendar-plan","calendar","edits"].map(file =>
  readFileSync(new URL("../js/hq-" + file + ".js",import.meta.url),"utf8")).join("\n");
const day = "2026-12-29";
const clip = (i, wide = false) => new File([movie(wide ? 1920 : 1080,wide ? 1080 : 1920,false,12,true,i)],
  "Clip " + i + ".mp4",{type:"video/mp4"});

class Element {
  handlers = {}; parts = {}; open = false; dataset = {}; innerHTML = ""; scrollTop = 0;
  addEventListener(event,fn) { this.handlers[event] = fn; }
  querySelector(sel) {
    if (sel === "#cuProgress" && !this.parts["#cuActions"]?.innerHTML.includes("cuProgress")) return null;
    return this.parts[sel] ||= new Element();
  }
  querySelectorAll() { return []; }
  contains() { return false; }
  append(el) { el.attached = true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() {}
  scrollIntoView() {}
  focus() {}
  setAttribute() {}
}

async function setup(t, { time = "11:00", captions = true, intercept, suggest } = {}) {
  const ms = Date.parse(day + "T" + time + ":00Z");
  const {s,send} = await room(ms), read = key => s.get(key,{ type:"json" });
  const [page] = await read("banks/pages.json");
  const state = await read(F.STATE), phone = state.accounts[accounts[0]].phone;
  const handle = "demo_shorts", yt = "youtube:" + handle;
  await F.setYoutube(s,{page:page.id,handle,phone},ms - 1000);
  state.accounts[yt] = {...state.accounts[accounts[0]], id:yt, page:page.id, phone, status:"posting"};
  await s.setJSON(F.STATE,state);

  let number = 0, root, files, picker, writer;
  const log = [], urls = new Set(), timers = new Map(), clicks = [];
  const count = path => log.filter(row => row.path === path).length;
  async function answer() {
    // Drain in request order. The UI must keep each reply on its own video.
    for (;;) {
      const [job] = await C.waiting(s,ms);
      if (!job) break;
      const caption = suggest?.(job) || (job.voice === "first" ? "my" : "the") + " clip " + (++number) + " #sky #bluehour";
      await C.answer(s,{...job,caption,provider:"codex",frames:6},ms);
    }
  }
  async function request(url,body) {
    assert.match(url,/^\/api\/edits\//);
    const path = url.slice("/api/edits/".length);
    log.push({path,body});
    const reply = await intercept?.(path,body,send) || await send(path,body);
    if (captions && reply.ok && (path === "posts/upload/commit" || body?.action === "rewrite")) {
      writer = (writer || Promise.resolve()).then(answer);
      await writer;
    }
    return reply;
  }
  const json = async (url,b) => {
    const res = await request(url,b);
    return {s:res.status,j:await res.json()};
  };
  const origin = "https://hq.test";
  const fetch = (url,options) => {
    assert.ok(url.startsWith(origin + "/api/edits/posts"));
    return request(url.slice(origin.length),options.headers?.["Content-Type"] === "application/octet-stream" ?
      Buffer.from(options.body) : options.body && JSON.parse(options.body));
  };
  const posts = async () => (await send("posts")).json();
  const me = {name:(await posts()).me,role:"admin",owner:true};
  const window = Object.assign(new EventTarget(), {
    location:{origin}, crypto:webcrypto, HQ:{me, getJSON:json, postJSON:json}, HQWorkspace:{current:()=>"farm",ready:()=>true},
    confirm:()=>true, scrollTo() {}
  });
  const document = Object.assign(new EventTarget(), {
    body:{append:el => {root = el;}}, getElementById:()=>null, querySelector:()=>null, querySelectorAll:()=>[],
    createElement(tag) {
      if (tag === "input") return {
        click() {
          assert.equal(this.attached, true);
          picker = this;
          this.files = files;
          if (files === "pending") return;
          if (files) this.onchange();
          else this.oncancel({ stopPropagation: () => { this.stopped = true; } });
        },
        remove() { this.attached = false; }
      };
      // Simulate a browser with no decoder. The server verifies the MP4.
      if (tag === "video") return {set src(_) { queueMicrotask(() => this.onerror?.()); },removeAttribute(){},load(){}};
      return new Element();
    }
  });
  const listen = document.addEventListener.bind(document);
  document.addEventListener = (name,fn,opts) => name === "click" ? clicks.push(fn) : listen(name,fn,opts);
  class Clock extends Date { static now(){return ms;} }
  const URL = { createObjectURL(){const url="blob:"+webcrypto.randomUUID();urls.add(url);return url;}, revokeObjectURL(url){urls.delete(url);} };
  runInNewContext(source,{
    window,document,URL,crypto:webcrypto,fetch,AbortController,CustomEvent,Date:Clock,HTMLDialogElement:Element,
    localStorage:{ getItem:()=>null, setItem(){} }, location:{hash:"#farm"},
    setTimeout(fn,delay){timers.set(fn,delay);return fn;},clearTimeout:fn=>timers.delete(fn),
    setInterval(){},clearInterval(){}
  });
  t.after(() => window.HQCalendar.reset());
  const desk = window.HQEdits.state();
  Object.assign(desk,{posts:await posts(),farm:await (await send("farm/overview")).json(),sub:"sched"});
  const group = window.HQEdits.plannerPairs()[0].key;
  const html = name => root.querySelector("#cu" + name).innerHTML;
  const content = () => ["Tabs","Fields","Actions","Notice"].map(html).join("");
  async function wait(ok) {
    const end = Date.now()+10000;
    while (!ok()) {
      if (Date.now() >= end) throw new Error("Unfinished dialog " + html("Notice") + html("Actions"));
      await tick();
    }
  }
  function runTimer(min,max) {
    const entry = [...timers].find(([,delay]) => delay >= min && delay <= max);
    assert.ok(entry,"expected a timer");
    timers.delete(entry[0]); return entry[0]();
  }
  function blocksUnload() {
    const event = new Event("beforeunload",{cancelable:true});
    // The browser's BeforeUnloadEvent has a writable returnValue.
    Object.defineProperty(event,"returnValue",{value:"",writable:true});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }
  async function open(tab) {
    const attrs = {"data-calupload":day,"data-shelf":tab};
    const target = { closest:sel=>sel.includes("[data-calupload]")?target:null,
      getAttribute:name=>attrs[name], hasAttribute:name=>name in attrs };
    for (const listener of clicks) listener({target});
    await wait(()=>root?.open && !/Loading (accounts|videos)/.test(content()));
    await tick();
  }
  async function click(action,key,value) {
    const tags = (content()+root.innerHTML).match(/<button[^>]*>/g);
    const button = tags.find(s => s.includes('data-do="'+action+'"') && (!key || s.includes('data-key="'+key+'"')) &&
      (value == null || s.includes('data-value="'+value+'"')));
    assert.ok(button && !button.includes("disabled"),"unavailable action " + action + " " + html("Notice") + html("Actions"));
    root.handlers.click({target:{closest:()=>({dataset:{do:action,key,value}})}});
    await tick();
  }
  function input(field,value,key) {
    root.handlers[field === "caption" ? "input" : "change"]({target:{value,dataset:{field},closest:()=>key?{dataset:{row:key}}:null}});
  }
  async function choose(list,action="choose",key) {
    files = list;
    await click(action,key);
  }
  async function select(list) {
    await open(list.length > 1 ? "bulk" : "upload");
    input("group",group);
    await choose(list);
  }
  return {open,input,select,click,choose,wait,runTimer,blocksUnload,content,html,posts,log,count,read,s,send,desk,window,document,urls,
    postFromAccount(id) {
      const target = { closest:sel=>sel.includes("[data-acpost]")?target:null,
        getAttribute:name=>name==="data-acpost"?id:null, hasAttribute:name=>name==="data-acpost" };
      for (const listener of clicks) listener({target});
    },
    dialog:()=>root, picker:()=>picker,
    escape:()=>root.handlers.cancel({preventDefault(){}}),
    openDialog:()=>root.open, posted:async()=> (await read(F.POSTS))?.items || []};
}

test("Post a video from Accounts selects the matching eligible group without booking", async t => {
  const ui = await setup(t);
  ui.desk.setup = {pages:ui.desk.posts.pages};
  ui.desk.sub = "farm";
  ui.postFromAccount(accounts[1]);
  await ui.wait(()=>ui.dialog()?.open && !/Loading accounts/.test(ui.content()));
  assert.match(ui.html("Fields"),/option value="[^"]+" selected>Movie edits/);
  assert.match(ui.html("Fields"),/fixture_movie_ig/);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal(ui.count("posts/upload/commit"),0);
});

test("Calendar upload retains a manual caption and its voice through Ready, refresh and Undo", async t => {
  const ui = await setup(t);
  await ui.select([clip(1)]);
  await ui.click("voice",null,"first");
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const [it] = (await ui.posts()).items;
  assert.equal(it.planner.shelf,"draft");
  assert.match(it.draft.text,/^my clip/);
  assert.match(ui.content(),/Play Clip 1/);
  assert.match(ui.content(),/0:12/);
  assert.equal(ui.urls.size,0);
  await ui.click("open",it.id);
  const key = ui.content().match(/data-row="([^"]+)"/)[1];
  await ui.click("edit",key);
  ui.input("caption","a <b> & c #manual",key);
  await ui.click("save",key);
  await ui.wait(()=>ui.content().includes("Caption saved."));
  assert.match(ui.content(),/a &lt;b&gt; &amp; c/);
  await ui.click("ready");
  await ui.wait(()=>ui.content().includes("Saved to Ready"));
  await ui.click("close");
  await ui.open("ready");
  assert.match(ui.content(),/a &lt;b&gt; &amp; c/);
  await ui.click("open",it.id);
  await ui.click("undo","v1");
  await ui.wait(()=>ui.content().includes("Caption saved."));
  assert.match(ui.content(),/my clip/);
  assert.deepEqual(await ui.posted(),[]);
  assert.equal(ui.count("farm/autopost"),0);
});

test("Bulk Upload from Home reopens an ordered batch and confirms it once across all three apps",async t=>{
  const ui = await setup(t);
  ui.desk.sub = "home";
  await ui.select(Array.from({length:6},(_,i)=>clip(i+1)));
  await ui.click("pace",null,2);
  ui.input("voice","first","v1");
  await ui.click("down","v1");
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const items = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  assert.equal(items.length,6);
  assert.equal(items[0].title,"Clip 2");
  assert.equal(items[1].draft.voice,"first");
  assert.equal(items[1].title,"Clip 1");
  await ui.click("batch",items[0].id);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 6 videos"));
  assert.match(ui.content(),/18 posts/);
  assert.equal(ui.count("calendar/apply"),0);
  await ui.click("book");
  await ui.wait(()=>ui.content().includes("View Calendar"));
  assert.equal(ui.count("calendar/apply"),6);
  assert.equal(ui.count("farm/autopost"),0);
  const posts = await ui.posted();
  assert.equal(posts.length,18);
  assert.equal(new Set(posts.map(p=>p.day)).size,3);
  assert.equal((await ui.posts()).items.length,0);
  await ui.click("finish");
  assert.equal(ui.desk.sub,"sched");
  assert.equal(ui.desk.fsDay,day);
  assert.match(ui.desk.fMsg.text,/6 videos scheduled · 18 posts · Tue 29 Dec – Thu 31 Dec/);
  assert.equal(ui.openDialog(),false);
});

test("Closing a confirmed summary reveals the booked day from every Calendar view", async t => {
  for (const [view,close] of [["week","close"],["month","escape"],["list","finish"],["day","close"]]) {
    const ui = await setup(t);
    Object.assign(ui.desk,{fsDay:day,fsView:view,fsTab:"posted",fsHide:{scheduled:true},csFocus:"tasks",fsAcc:accounts[0],
      fsPlatform:"tiktok",csPhone:"other",ccQ:{sched:"hidden by search",farm:"keep"}});
    await ui.select([clip(1)]);
    ui.input("day","2026-12-30");
    await ui.click("plan");
    await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
    await ui.click("book");
    await ui.wait(()=>ui.content().includes("View Calendar"));
    if (close === "escape") ui.escape();
    else await ui.click(close);
    await ui.wait(()=>ui.desk.farm.schedule.some(p=>p.kind==="post"));
    assert.equal(ui.openDialog(),false);
    assert.equal(ui.desk.fsView,"day");
    assert.equal(ui.desk.fsDay,"2026-12-30");
    assert.equal(ui.desk.csFocus,"posts");
    assert.equal(ui.desk.fsTab,"scheduled");
    assert.equal(ui.desk.ccQ.farm,"keep");
    assert.equal(ui.count("calendar/apply"),1);
    const agenda = ui.window.HQEdits.schedHtml(ui.desk.farm);
    assert.equal((agenda.match(/data-csevent="/g)||[]).length,3);
    assert.match(agenda,/Wed 30 Dec/);
  }
});

test("An earlier overview reply or error cannot overwrite a confirmed booking", async t => {
  for (const fail of [false,true]) {
    let hold = false, release;
    const ui = await setup(t,{async intercept(path,body,send) {
      if (!hold || path !== "farm/overview") return;
      hold = false;
      const before = await send(path,body);
      await new Promise(resolve=>{release=resolve;});
      if (fail) throw new Error("Old connection failed");
      return before;
    }});
    await ui.select([clip(1)]);
    await ui.click("plan");
    await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
    hold = true;
    ui.window.HQEdits.setArea("sched");
    await ui.wait(()=>release);
    await ui.click("book");
    await ui.wait(()=>ui.content().includes("View Calendar"));
    await ui.click("finish");
    const posts = ()=>ui.desk.farm.schedule.filter(p=>p.kind==="post" && p.day===day);
    await ui.wait(()=>posts().length===3);
    release();
    await tick();
    assert.equal(posts().length,3);
    assert.equal(ui.desk.farmStale,false);
    assert.equal(ui.count("calendar/apply"),1);
  }
});

test("A poll during a slow video list supplies the current booking checks",async t=>{
  for (const warming of [false,true]) {
    let hold = false, release, checked = false;
    const ui = await setup(t,{async intercept(path,body,send) {
      if (hold && path === "posts") {
        hold = false;
        await new Promise(resolve=>{release=resolve;});
      }
      if ((hold || release) && !checked && path === "farm/overview") {
        const reply = await send(path,body);
        checked = true;
        return reply;
      }
    }});
    await ui.select([clip(1)]);
    await ui.click("plan");
    await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
    const before = ui.count("farm/overview");
    hold = true;
    await ui.click("book");
    // Let the first overview complete while /posts remains deliberately
    // blocked. Otherwise the next poll can just reuse that first request.
    await ui.wait(()=>checked && release);
    if (warming) {
      const state = await ui.read(F.STATE);
      state.accounts[accounts[0]].status = "warming";
      await ui.s.setJSON(F.STATE,state);
    }
    ui.window.HQEdits.setArea("sched");
    assert.equal(ui.count("farm/overview"),before+2);
    release();
    await ui.wait(()=>ui.html("Actions").includes(warming ? "Review schedule" : "View Calendar"));
    assert.equal(ui.count("calendar/apply"),warming ? 0 : 1);
    if (warming) assert.match(ui.html("Actions"),/data-do="now"[^>]*disabled/);
  }
});

test("A session change invalidates pending overview reads",async t=>{
  let release;
  const ui = await setup(t,{async intercept(path) {
    if (path === "farm/overview") {
      await new Promise(resolve=>{release=resolve;});
      return Response.json({schedule:[],oldSession:true});
    }
  }});
  ui.window.HQEdits.setArea("sched");
  await ui.wait(()=>release);
  ui.document.dispatchEvent(new Event("hq:logout"));
  release();
  await tick();
  assert.equal(ui.desk.farm.oldSession,undefined);
  assert.equal(ui.desk.posts,null);
});

test("A remaining row shows its own voice, while Add more retains the batch default",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1),clip(2)]);
  ui.input("voice","first","v2");
  await ui.click("remove","v1");
  assert.match(ui.content(),/data-do="voice" data-value="first" aria-pressed="true"/);
  assert.match(ui.content(),/Codex writes as you/);
  await ui.choose([clip(3)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  const items = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  assert.deepEqual(items.map(i=>i.draft.voice),["first","general"]);
});

test("A refused upload leaves an explicit warning and never tries to book the video", async t=>{
  const ui = await setup(t,{intercept(path) {
    if (path==="posts/upload/begin") return Response.json({error:"Forbidden"},{status:403});
  }});
  await ui.select([clip(1)]);
  await ui.click("plan");
  await ui.wait(()=>!ui.openDialog());
  assert.equal(ui.desk.fMsg.ok,false);
  assert.match(ui.desk.fMsg.text,/Upload stopped before scheduling.*Drafts and Ready/);
  assert.equal(ui.count("posts/upload/begin"),1);
  assert.equal(ui.count("posts/upload/commit"),0);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal(ui.desk.posts,null);
  assert.equal(ui.urls.size,0);
});

test("Denied caption rewrites clear private files and stop at the two in-flight requests",async t=>{
  for (const status of [401,403]) {
    const ui = await setup(t,{suggest:()=>"a quiet turn at the end #night #film",intercept(path,body){
      if (path==="posts/caption" && body?.action==="rewrite") return Response.json({error:"Access changed"},{status});
    }});
    await ui.select(Array.from({length:8},(_,i)=>clip(i+1)));
    await ui.click("plan");
    await ui.wait(()=>ui.content().includes("Rewrite 7 similar captions"));
    const reads = ui.count("posts");
    await ui.click("vary");
    await ui.wait(()=>!ui.openDialog());
    await tick();
    assert.equal(ui.count("posts/caption"),2);
    assert.equal(ui.count("posts"),reads);
    assert.equal(ui.count("calendar/apply"),0);
    assert.equal(ui.desk.posts,null);
    assert.equal(ui.urls.size,0);
  }
});

test("A reopened batch remembers its default even when every existing row overrides that voice",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1),clip(2)]);
  ui.input("voice","first","v1");
  ui.input("voice","first","v2");
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const items = (await ui.posts()).items;
  assert.ok(items.every(r=>r.planner.voice==="first" && r.planner.batchVoice==="general"));
  await ui.click("batch",items[0].id);
  await ui.choose([clip(3)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 3 videos"));
  assert.equal((await ui.posts()).items.find(r=>r.title==="Clip 3").draft.voice,"general");
});

test("Rewrite similar captions keeps hand edits and unique lines, then presents a fresh review with no bookings",async t=>{
  let written = 0;
  const ui = await setup(t,{suggest:job=>job.rewrite ? "the frame at the end "+(++written)+" #film #scene" :
    "that pause before the turn #short #scene"});
  await ui.select([clip(1),clip(2),clip(3),clip(4)]);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const initial = (await ui.posts()).items;
  const own = initial.find(r=>r.title==="Clip 3"), unique = initial.find(r=>r.title==="Clip 4");
  const caption = "That pause before the reveal! #manual";
  assert.equal((await ui.send("posts/caption",{name:own.id,version:own.draft.version,action:"save",caption})).status,200);
  const key = "post/"+unique.id+".json", stored = await ui.read(key);
  stored.libraryCaption.text = "blink and the room is empty #film #scene";
  await ui.s.setJSON(key,stored);
  await ui.click("refresh");
  await ui.wait(()=>ui.content().includes("blink and the room"));
  await ui.click("batch",own.id);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 4 videos"));
  assert.match(ui.content(),/Rewrite 2 similar captions/);
  await ui.click("vary");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 4 videos"));
  const after = (await ui.posts()).items;
  assert.equal(after.find(it=>it.id===own.id).draft.text,caption);
  assert.equal(after.find(it=>it.id===unique.id).draft.version,unique.draft.version);
  assert.equal(written,2);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal(ui.count("farm/autopost"),0);
  assert.ok(after.filter(it=>![own.id,unique.id].includes(it.id)).every(it=>it.draft.undo));
});

test("A duplicate can be replaced in place, keeping voice and order without uploading its neighbour again",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1),clip(1)]);
  ui.input("voice","first","v2");
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
  assert.match(ui.html("Fields"),/data-do="adjust" data-key="v2"/);
  await ui.click("adjust","v2");
  await ui.choose([clip(3)],"replace","v2");
  assert.match(ui.content(),/Play Clip 3/);
  assert.equal((await ui.posts()).items.length,1);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  const items = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  assert.deepEqual(items.map(i=>[i.title,i.draft.voice]),[["Clip 1","general"],["Clip 3","first"]]);
  assert.equal(ui.count("posts/upload/begin"),2);
  assert.equal(ui.count("calendar/apply"),0);
});

test("Post now on a new upload uses the exact caption request once, and never changes warming settings",async t=>{
  const ui = await setup(t);
  const before = await ui.read(F.SETTINGS);
  await ui.select([clip(1)]);
  assert.match(ui.content(),/Post now skips the schedule review.*2 minutes.*8 minutes apart/);
  await ui.click("now");
  await ui.wait(()=>!ui.openDialog());
  assert.equal(ui.count("farm/autopost"),1);
  assert.equal(ui.count("calendar/apply"),0);
  assert.deepEqual(await ui.read(F.SETTINGS),before);
  assert.deepEqual((await ui.posted()).map(p=>p.platform),["tiktok","instagram","youtube"]);
});

test("A missing Post now receipt opens the day of the request and never repeats it",async t=>{
  const ui = await setup(t,{async intercept(path,body,send) {
    if (path === "farm/autopost") {
      await send(path,body);
      throw new Error("Missing receipt");
    }
  }});
  ui.desk.fsDay = "2026-12-31";
  await ui.select([clip(1)]);
  await ui.click("now");
  await ui.wait(()=>!ui.openDialog());
  await ui.wait(()=>ui.desk.farm.schedule.some(p=>p.kind==="post"));
  assert.equal(ui.desk.fMsg.ok,false);
  assert.match(ui.desk.fMsg.text,/wasn’t confirmed/);
  assert.equal(ui.desk.fsDay,day);
  assert.equal(ui.desk.fsView,"day");
  assert.equal(ui.count("farm/autopost"),1);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal((await ui.posted()).length,3);
});

test("An immediate request cannot post a different browser’s replacement caption",async t=>{
  const ui = await setup(t,{captions:false});
  await ui.select([clip(1)]);
  await ui.click("now");
  await ui.wait(()=>ui.content().includes("Waiting for captions"));
  assert.equal(ui.blocksUnload(),true);
  assert.doesNotMatch(ui.html("Actions"),/data-do="later"/);
  let prompt;
  ui.window.confirm = message => { prompt = message; return false; };
  await ui.click("close");
  assert.match(prompt,/Post now/);
  assert.ok(ui.openDialog());
  assert.match(ui.html("Actions"),/Stop Post now/);
  const [it] = (await ui.posts()).items;
  const r = await ui.send("posts/caption",{name:it.id,version:it.draft.version,action:"save",caption:"Change in another browser"});
  assert.equal(r.status,200);
  await ui.runTimer(2000,15000);
  assert.match(ui.content(),/caption changed/);
  assert.equal(ui.count("farm/autopost"),0);
});

test("Post now cannot run an app beyond 23:40 and a single-file bulk range still has an end",async t=>{
  const ui = await setup(t,{time:"23:35"});
  await ui.select([clip(1)]);
  assert.match(ui.content(),/data-do="now"[^>]*disabled/);
  await ui.click("tab",null,"bulk");
  ui.input("end",day);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Back to edit"));
  assert.match(ui.html("Actions"),/data-do="book"[^>]*disabled/);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal(ui.count("farm/autopost"),0);
});

test("Recheck warming before confirmation, even after a valid full preview",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
  const state = await ui.read(F.STATE);
  state.accounts[accounts[0]].status = "warming";
  state.accounts[accounts[0]].warmDay = 1;
  await ui.s.setJSON(F.STATE,state);
  await ui.click("book");
  await ui.wait(()=>ui.html("Actions").includes("Review schedule"));
  assert.match(ui.html("Actions"),/data-do="now"[^>]*disabled/);
  assert.equal(ui.count("calendar/apply"),0);
  assert.deepEqual(await ui.posted(),[]);
});

test("An incomplete Short affects only its own video and a corrected retry books only the remainder",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1,true),clip(2)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
  assert.match(ui.html("Fields"),/9:16 Short/);
  await ui.click("book");
  await ui.wait(()=>ui.content().includes("Review remaining"));
  assert.equal((await ui.posted()).length,3);
  await ui.click("fix");
  await ui.wait(()=>ui.content().includes("Add Short"));
  await ui.choose([clip(3)],"short","v1");
  await ui.wait(()=>ui.content().includes("Short attached"));
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 1 video"));
  await ui.click("book");
  await ui.wait(()=>ui.content().includes("View Calendar"));
  assert.equal((await ui.posted()).length,6);
  assert.equal(new Set(ui.log.filter(c=>c.path==="calendar/apply").map(c=>c.body.edit)).size,2);
});

test("A missing apply receipt stops the rest and returns to Calendar without automatic retries",async t=>{
  const ui = await setup(t,{async intercept(path,b,send){
    if (path === "calendar/apply") {
      const r = await send(path,b);
      assert.equal(r.status,200);
      throw new Error("Lost response");
    }
  }});
  await ui.select([clip(1),clip(2)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  await ui.click("book");
  await ui.wait(()=>ui.content().includes("View Calendar"));
  assert.match(ui.content(),/receipt is missing/);
  assert.doesNotMatch(ui.html("Actions"),/Review remaining/);
  assert.equal(ui.count("calendar/apply"),1);
  assert.equal((await ui.posted()).length,3);
  assert.equal((await ui.posts()).items.length,1);
  await ui.click("finish");
  assert.equal(ui.desk.fMsg.ok,false);
  assert.match(ui.desk.fMsg.text,/receipt is missing/);
  assert.equal(ui.count("calendar/apply"),1);
});

test("A mixed receipt opens the earliest confirmed day and warns about the missing reply",async t=>{
  let count = 0;
  const ui = await setup(t,{async intercept(path,b,send){
    if (path === "calendar/apply" && ++count === 2) {
      await send(path,b);
      throw new Error("Missing reply");
    }
  }});
  await ui.select([clip(1),clip(2)]);
  ui.input("pinDay","2026-12-30","v1");
  ui.input("pinDay",day,"v2");
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  await ui.click("book");
  await ui.wait(()=>ui.content().includes("View Calendar"));
  await ui.click("finish");
  assert.equal(ui.desk.fsDay,"2026-12-30");
  assert.equal(ui.desk.fMsg.ok,false);
  assert.match(ui.desk.fMsg.text,/1 of 2 videos confirmed.*receipt is missing/);
  assert.equal((await ui.posted()).length,6);
  assert.equal(ui.count("calendar/apply"),2);
});

test("After a retry the updated voice is sent, and a login change discards private text and files",async t=>{
  let failed = false;
  const ui = await setup(t,{intercept(path){
    if (path === "posts/upload/begin" && !failed) {
      failed = true;
      return Response.json({error:"Offline"},{status:400});
    }
  }});
  await ui.select([clip(1)]);
  await ui.click("draft");
  await ui.wait(()=>ui.html("Notice").includes("0 of 1"));
  await ui.click("voice",null,"first");
  await ui.click("retry","v1");
  await ui.wait(()=>ui.content().includes("Caption &amp; hashtags"));
  assert.equal((await ui.posts()).items[0].draft.voice,"first");
  assert.doesNotMatch(ui.html("Notice"),/0 of 1/);
  ui.window.HQ.me = null;
  ui.document.dispatchEvent(new Event("hq:me"));
  assert.equal(ui.openDialog(),false);
  assert.equal(ui.urls.size,0);
  assert.equal(ui.desk.posts,null);
});

test("Metadata saves from another tab survive a stale local edit and the latest draft can be reopened",async t=>{
  let hold = false, release;
  const ui = await setup(t,{async intercept(path) {
    if (path === "posts" && hold) {
      hold = false;
      await new Promise(resolve=>{release=resolve;});
    }
  }});
  await ui.select([clip(1)]);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const [it] = (await ui.posts()).items;
  await ui.click("open",it.id);
  const target = "2026-12-31";
  assert.equal((await ui.send("posts/planner",{name:it.id,version:it.planner.version,planner:{day:target}})).status,200);
  hold = true;
  await ui.click("tab",null,"draft");
  await ui.wait(()=>release);
  assert.match(ui.content(),/Loading videos/);
  assert.doesNotMatch(ui.content(),/Open Clip 1/);
  assert.match(ui.html("Actions"),/data-do="return"[^>]*disabled/);
  release();
  await ui.wait(()=>ui.content().includes("Open Clip 1"));
  await ui.click("return");
  ui.input("day","2026-12-30");
  ui.runTimer(650,650);
  await tick();
  assert.equal(ui.count("posts/planner"),0);
  await ui.click("tab",null,"draft");
  await ui.wait(()=>ui.content().includes("Open Clip 1"));
  await ui.click("open",it.id);
  assert.match(ui.content(),/value="2026-12-31"/);
  assert.equal((await ui.posts()).items[0].planner.day,target);
});

test("Finish later waits for verified uploads and reopens the saved plan after background captions",async t=>{
  let release,releasePoll;
  const ui = await setup(t,{captions:false,async intercept(path) {
    if (path==="posts/upload/commit" && !release) await new Promise(resolve=>{release=resolve;});
    if (path.startsWith("posts/caption?names=") && !releasePoll) await new Promise(resolve=>{releasePoll=resolve;});
  }});
  await ui.select([clip(1),clip(2)]);
  ui.input("day","2026-12-30");
  await ui.click("pace",null,2);
  ui.input("voice","first","v2");
  await ui.click("up","v2");
  await ui.click("plan");
  await ui.wait(()=>release);
  assert.equal(ui.blocksUnload(),true,"an upload is still in progress");
  assert.doesNotMatch(ui.html("Actions"),/data-do="later"/);
  release();
  await ui.wait(()=>ui.html("Actions").includes('data-do="later"'));
  assert.equal(ui.blocksUnload(),false,"only caption work remains in HQ");
  assert.match(ui.html("Actions"),/Finish later/);
  assert.match(ui.html("Notice"),/Saved to Drafts/);
  const saved = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  assert.deepEqual(saved.map(r=>[r.title,r.planner.voice,r.planner.pace,r.planner.day,r.planner.shelf,r.draft.state]),[
    ["Clip 2","first",2,"2026-12-30","draft","pending"],
    ["Clip 1","general",2,"2026-12-30","draft","pending"]
  ]);
  assert.ok(saved.every(r=>r.planner.group===ui.window.HQEdits.plannerPairs()[0].key));
  // A poll already in flight must not reopen review after the user leaves.
  const poll = ui.runTimer(2000,15000);
  await ui.wait(()=>releasePoll);
  await ui.click("later");
  await ui.wait(()=>!ui.openDialog());
  assert.equal(ui.urls.size,0);
  assert.equal(ui.count("calendar/plan"),0);
  const jobs = await C.waiting(ui.s,Date.now());
  assert.equal(jobs.length,2);
  for (const job of jobs) {
    const caption = job.voice==="first" ? "my favourite detail #film #closeup" : "that ending #film #scene";
    await C.answer(ui.s,{...job,caption,provider:"codex",frames:5},Date.now());
  }
  releasePoll();
  await poll;
  assert.equal(ui.openDialog(),false);
  assert.equal(ui.count("calendar/plan"),0);
  await ui.open("draft");
  await ui.click("batch",saved[0].id);
  assert.match(ui.html("Fields"),/Play Clip 2.*my favourite detail.*Play Clip 1.*that ending/);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  assert.match(ui.html("Fields"),/6 posts.*Wed 30 Dec.*Play Clip 2.*Wed 30 Dec.*Play Clip 1.*Wed 30 Dec/);
  assert.equal(ui.count("posts/upload/commit"),2);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal(ui.count("farm/autopost"),0);
  assert.deepEqual(await ui.posted(),[]);
});

test("Finish later names the right shelves for Ready rewrites and mixed uploads",async t=>{
  const ui = await setup(t,{captions:false});
  await ui.select([clip(1)]);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const [job] = await C.waiting(ui.s,Date.now());
  await C.answer(ui.s,{...job,caption:"a quiet opening #film #scene",provider:"codex",frames:5},Date.now());
  await ui.click("refresh");
  await ui.wait(()=>ui.content().includes("a quiet opening"));
  await ui.click("open",job.name);
  await ui.click("ready");
  await ui.wait(()=>ui.content().includes("Saved to Ready"));
  await ui.click("open",job.name);
  await ui.click("rewrite",ui.content().match(/data-row="([^"]+)"/)[1]);
  await ui.wait(()=>ui.content().includes("Codex is writing"));
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes('data-do="later"'));
  assert.match(ui.html("Notice"),/Saved in Ready/);
  await ui.click("stop");
  await ui.choose([clip(2)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes('data-do="later"'));
  assert.match(ui.html("Notice"),/Drafts and Ready/);
  await ui.click("later");
  await ui.wait(()=>!ui.openDialog());
  const items = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  assert.deepEqual(items.map(i=>[i.title,i.planner.shelf]),[["Clip 1","ready"],["Clip 2","draft"]]);
  assert.equal((await C.waiting(ui.s,Date.now())).length,2);
  assert.equal(ui.count("calendar/apply"),0);
});

test("A changed or missing video replaces the background confirmation on refresh",async t=>{
  for (const missing of [true,false]) {
    let changed = false;
    const ui = await setup(t,{captions:false,async intercept(path,body,send) {
      if (path.startsWith("posts/caption?names=")) return Response.json({}, {status:409});
      if (path !== "posts" || !changed) return;
      const data = await (await send(path,body)).json();
      if (missing) data.items = [];
      else data.items[0].planner.version++;
      return Response.json(data);
    }});
    await ui.select([clip(1)]);
    await ui.click("plan");
    await ui.wait(()=>ui.html("Actions").includes('data-do="later"'));
    changed = true;
    await ui.runTimer(2000,15000);
    assert.doesNotMatch(ui.html("Actions"),/Finish later/);
    assert.doesNotMatch(ui.html("Notice"),/video saved|Saved to Drafts/);
    assert.match(ui.html("Notice"),missing ? /find this upload/ : /changed elsewhere/);
    assert.equal(ui.count("calendar/plan"),0);
    assert.equal(ui.count("calendar/apply"),0);
  }
});

test("A paused upload stays guarded until resumed and Edit now clears the waiting notice when Codex finishes",async t=>{
  let release,prompt;
  const ui = await setup(t,{captions:false,async intercept(path) {
    if (path.startsWith("posts/upload/chunk?") && !release) await new Promise(resolve=>{release=resolve;});
  }});
  await ui.select([clip(1)]);
  await ui.click("plan");
  await ui.wait(()=>release);
  await ui.click("pause","v1");
  release();
  await ui.wait(()=>ui.html("Fields").includes('data-do="resume"'));
  assert.equal(ui.count("posts/upload/commit"),0);
  assert.equal((await C.waiting(ui.s,Date.now())).length,0);
  assert.doesNotMatch(ui.html("Actions"),/data-do="later"/);
  assert.equal(ui.blocksUnload(),true);
  ui.window.confirm = message => { prompt = message; return false; };
  await ui.click("close");
  assert.match(prompt,/upload/i);
  assert.ok(ui.openDialog());
  await ui.click("resume","v1");
  await ui.wait(()=>ui.html("Fields").includes("Codex is writing"));
  assert.equal(ui.count("posts/upload/commit"),1);
  assert.equal(ui.blocksUnload(),false);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes('data-do="later"'));
  await ui.click("stop");
  assert.doesNotMatch(ui.html("Actions"),/data-do="later"/);
  const [job] = await C.waiting(ui.s,Date.now());
  await C.answer(ui.s,{...job,caption:"a different ending #film #scene",provider:"codex",frames:5},Date.now());
  await ui.runTimer(2000,15000);
  assert.match(ui.html("Fields"),/a different ending/);
  assert.doesNotMatch(ui.html("Notice"),/while Codex writes|Codex keeps writing/);
  assert.equal(ui.count("calendar/plan"),0);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal(ui.count("farm/autopost"),0);
  assert.deepEqual(await ui.posted(),[]);
});

test("A partial upload cannot finish later even while a saved sibling waits for Codex",async t=>{
  const ui = await setup(t,{captions:false,intercept(path,body) {
    if (path==="posts/upload/begin" && body.title==="Clip 2") return Response.json({error:"Offline"},{status:400});
  }});
  await ui.select([clip(1),clip(2)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Notice").includes("1 of 2 videos saved"));
  assert.equal((await ui.posts()).items[0].draft.state,"pending");
  assert.equal(ui.blocksUnload(),true);
  assert.doesNotMatch(ui.html("Actions"),/data-do="later"/);
  assert.match(ui.html("Fields"),/Upload interrupted/);
  assert.equal(ui.count("calendar/apply"),0);
});

test("One bounded caption poll covers only the unfinished uploads and uses fresh copy on review", async t => {
  const ui = await setup(t,{captions:false});
  await ui.select([clip(1),clip(2),clip(3)]);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes('data-do="later"'));
  const [job] = await C.waiting(ui.s,Date.now());
  const finish = (j,i) => C.answer(ui.s,{...j,caption:"the skyline " + i + " #sky #twilight",provider:"codex",frames:5},Date.now());
  await finish(job,1);
  const old = ui.count("posts");
  await ui.runTimer(2000,15000);
  assert.equal(ui.count("posts"),old);
  const poll = () => ui.log.filter(c=>c.path.startsWith("posts/caption?names=")).map(c=>
    new URLSearchParams(c.path.split("?")[1]).get("names").split(","));
  assert.deepEqual(poll().map(ids=>ids.length),[3]);
  const remaining = await C.waiting(ui.s,Date.now());
  await Promise.all(remaining.map((j,i)=>finish(j,i+2)));
  await ui.runTimer(2000,15000);
  await ui.wait(()=>ui.content().includes("Schedule 3 videos"));
  assert.deepEqual(poll().map(ids=>ids.length),[3,2]);
  assert.equal(poll()[1].includes(job.name),false);
  assert.equal(ui.count("calendar/apply"),0);
});

test("Stopping a read-only review ignores its late answer and never submits a booking",async t=>{
  let release;
  const ui = await setup(t,{async intercept(path) {
    if (path === "calendar/plan") await new Promise(resolve=>{release = resolve;});
  }});
  await ui.select([clip(1)]);
  await ui.click("plan");
  await ui.wait(()=>release && ui.html("Actions").includes("Stop review"));
  await ui.click("stop-review");
  release();
  await tick();
  assert.match(ui.content(),/Review stopped/);
  assert.doesNotMatch(ui.html("Actions"),/data-do="book"/);
  assert.equal(ui.count("calendar/apply"),0);
  assert.equal((await ui.posts()).items[0].planner.shelf,"draft");
});

test("Cancelling the file picker leaves New post open and the next selection works",async t=>{
  const ui = await setup(t);
  await ui.open("upload");
  await ui.choose(null);
  assert.equal(ui.picker().stopped, true);
  assert.equal(ui.picker().attached, false);
  assert.equal(ui.openDialog(), true);
  await ui.choose([clip(1)]);
  assert.equal(ui.picker().attached, false);
  assert.match(ui.html("Fields"), /Clip 1/);
});

test("Upload accepts multiple videos and keeps each folded override attached to its video",async t=>{
  const ui = await setup(t);
  await ui.open("upload");
  ui.input("group",ui.window.HQEdits.plannerPairs()[0].key);
  await ui.choose([clip(1),clip(2)]);
  assert.equal(ui.picker().multiple,true);
  assert.match(ui.html("Tabs"),/data-value="bulk" aria-pressed="true"/);
  assert.equal(ui.dialog().querySelector("#cuWhen").textContent,"From Tue 29 Dec");
  assert.match(ui.html("Fields"),/aria-controls="cuOptions-v2" aria-expanded="false"/);
  assert.match(ui.html("Fields"),/id="cuOptions-v2" hidden/);
  await ui.click("options","v2");
  assert.match(ui.html("Fields"),/id="cuOptions-v2">/);
  ui.input("voice","first","v2");
  ui.input("pinDay","2026-12-30","v2");
  ui.input("pinTime","19:00","v2");
  await ui.click("up","v2");
  await ui.click("options","v2");
  const html = ui.html("Fields");
  assert.ok(html.indexOf("Play Clip 2") < html.indexOf("Play Clip 1"));
  assert.match(html,/First person · Wed 30 Dec · 19:00/);
  assert.match(html,/id="cuOptions-v2" hidden/);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const rows = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  assert.deepEqual(rows.map(r=>[r.title,r.planner.voice,r.planner.pinDay,r.planner.pinTime]),[
    ["Clip 2","first","2026-12-30","19:00"],["Clip 1","general","",""]
  ]);
  assert.equal(ui.count("calendar/apply"),0);
});

test("Saved video selection can be cleared even when a search hides the chosen clip",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1),clip(2)]);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const it = (await ui.posts()).items.find(r=>r.title==="Clip 1");
  const {handlers} = ui.dialog();
  assert.equal(ui.html("Actions"),"");
  handlers.change({target:{dataset:{select:it.id},checked:true,closest:()=>null}});
  handlers.input({target:{dataset:{field:"search"},value:"Clip 2",closest:()=>null}});
  assert.match(ui.html("List"),/Play Clip 2.*Open batch \(2\)/);
  assert.doesNotMatch(ui.html("List"),/Play Clip 1/);
  handlers.input({target:{dataset:{field:"search"},value:"absent",closest:()=>null}});
  assert.match(ui.html("List"),/No matches/);
  assert.match(ui.html("Actions"),/Use 1 video/);
  await ui.click("clear-selection");
  assert.equal(ui.html("Actions"),"");
  assert.match(ui.html("Fields"),/No matches/);
  await ui.click("clear-search");
  assert.match(ui.html("Fields"),/Play Clip 1/);
  assert.doesNotMatch(ui.html("Fields"),/data-select="[^"]+"[^>]*checked/);
  assert.equal(ui.count("calendar/apply"),0);
});

test("Review puts issues first, focuses the requested video and confirms only the original approved order",async t=>{
  const ui = await setup(t);
  await ui.select([clip(1),clip(2),clip(3,true)]);
  const focused = [];
  ui.dialog().querySelector("#cuTitle").focus = () => focused.push("review");
  ui.dialog().querySelector('[data-row="v3"]').focus = () => focused.push("clip3");
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  const review = ui.html("Fields");
  assert.match(review,/Play Clip 3.*9:16 Short.*Play Clip 1.*Play Clip 2/);
  assert.deepEqual(focused,["review"]);
  await ui.click("adjust","v3");
  assert.deepEqual(focused,["review","clip3"]);
  assert.match(ui.html("Fields"),/aria-controls="cuOptions-v3" aria-expanded="true"/);
  assert.equal(ui.count("calendar/apply"),0);
  await ui.click("plan");
  await ui.wait(()=>ui.html("Actions").includes("Schedule 2 videos"));
  const items = (await ui.posts()).items;
  await ui.click("book");
  await ui.wait(()=>ui.content().includes("Review remaining"));
  assert.deepEqual(ui.log.filter(r=>r.path==="calendar/apply").map(r=>items.find(it=>it.id===r.body.edit).title),
    ["Clip 1","Clip 2"]);
});

test("Open batch orders the remaining drafts after a sibling moves to Ready",async t=>{
  let changed = false;
  const ui = await setup(t,{async intercept(path,body,send) {
    if (!changed || path !== "posts") return;
    const data = await (await send(path,body)).json();
    data.items.sort((a,b)=>b.planner.order-a.planner.order);
    data.items[0].planner.shelf = "ready";
    return Response.json(data);
  }});
  await ui.select([clip(1),clip(2),clip(3)]);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const items = (await ui.posts()).items.sort((a,b)=>a.planner.order-b.planner.order);
  changed = true;
  await ui.click("refresh");
  await ui.wait(()=>ui.html("Fields").includes("Open batch (2)"));
  await ui.click("batch",items[1].id);
  assert.match(ui.html("Fields"),/Play Clip 1.*Play Clip 2/);
  assert.doesNotMatch(ui.html("Fields"),/Play Clip 3/);
  assert.equal(ui.count("calendar/apply"),0);
});

test("Refreshing Drafts drops a selected video moved into Ready by another editor",async t=>{
  let changed = false;
  const ui = await setup(t,{async intercept(path,body,send) {
    if (!changed || path !== "posts") return;
    const data = await (await send(path,body)).json();
    data.items[0].planner.shelf = "ready";
    return Response.json(data);
  }});
  await ui.select([clip(1)]);
  await ui.click("draft");
  await ui.wait(()=>ui.content().includes("Saved to Drafts"));
  const it = (await ui.posts()).items[0];
  ui.dialog().handlers.change({target:{dataset:{select:it.id},checked:true,closest:()=>null}});
  assert.match(ui.html("Actions"),/Use 1 video/);
  changed = true;
  await ui.click("refresh");
  await ui.wait(()=>ui.html("Fields").includes("No drafts yet"));
  assert.doesNotMatch(ui.html("Actions"),/Use 1 video|Clear selection/);
  assert.equal(ui.count("calendar/apply"),0);
});

test("A late selection from a replaced picker cannot append an extra clip",async t=>{
  const ui = await setup(t);
  await ui.open("upload");
  await ui.choose("pending");
  const old = ui.picker();
  await ui.choose([clip(2)]);
  old.files = [clip(1)];
  old.onchange();
  assert.match(ui.content(),/Clip 2/);
  assert.doesNotMatch(ui.content(),/Clip 1/);
  assert.equal(ui.urls.size,1);
});

test("An editor change invalidates a cached upload grant before another overview resolves",async t=>{
  const ui = await setup(t);
  const { HQ, HQEdits:E } = ui.window;
  HQ.getJSON = () => new Promise(()=>{});
  HQ.me = {name:"Demo", role:"admin", scheduleOwn:true};
  ui.document.dispatchEvent(new Event("hq:me"));
  const granted = ui.desk.farm = {...ui.desk.farm, canScheduleOwn:true};
  assert.equal(E.canOpenUpload(), true);
  delete HQ.me.scheduleOwn;
  ui.document.dispatchEvent(new Event("hq:me"));
  assert.equal(E.canOpenUpload(), false);
  assert.equal(granted.canScheduleOwn, true, "previous report is untouched");
  E.openUpload("draft");
  assert.ok(!ui.dialog());
});

test("Closing Drafts after a redraw focuses the replacement Drafts button, not New post or Ready",async t=>{
  const ui = await setup(t);
  const focused = [];
  const launcher = shelf => ({
    className:shelf ? "cu-shelf" : "pw-primary", dataset:{shelf,calupload:day},
    hasAttribute:key=>key==="data-calupload", focus:()=>focused.push(shelf)
  });
  ui.document.activeElement = launcher("draft");
  await ui.open("draft");
  const body = {querySelectorAll:()=>[launcher(null),launcher("ready"),launcher("draft")]};
  ui.document.getElementById = id=>id==="fmFarmBody" ? body : null;
  await ui.click("close");
  assert.deepEqual(focused,["draft"]);
});
