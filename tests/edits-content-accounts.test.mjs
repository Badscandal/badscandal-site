/* Content · Accounts (8 Dec 2026). Luke: "the social farm should be content and the 'label' should be changed to
   accounts ... the youtube will be fully run by laura but the tiktok and instagram will be run by the iphone".
   What it pins:
   - the switch reads BADSCANDAL · Content · Accounts · Label; Content keeps the key "farm". Since 26 Dec 2026 (HQ is
     Farm only) the Content tab is hidden and a saved "farm", a #content link or a Content area opens Farm;
   - Content and Accounts are the one Farm workspace (current() "farm" for both; mode() says which half);
   - each half has its own areas: Content = Review, Post, Make; Accounts = the groups ("pages") and Phones;
   - opening an area of the other half switches the tab; each half remembers its own area;
   - the Mac mini box is in Accounts › Phones, no longer under Make's Film downloads;
   - every group's chips say who runs the app: TikTok and Instagram the iPhone farm, YouTube Laura.
   Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

function fakeEl() {
  return { classList: { _s: new Set(), toggle(c, on) { if (on) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } } };
}
function store(init = {}) {
  const m = Object.assign({}, init);
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m };
}
/* js/hq-workspaces.js alone: the switch's state, with a body and three buttons */
function workspaces(saved, linked = false, focus = false, hash = "") {
  const ls = store(saved ? { bs_hq_ws: saved } : {});
  const body = fakeEl();
  if (focus) body.dataset = {hqMode:"content-farm"};
  const btn = (ws) => { const a = {}, on = {}; return { getAttribute: (k) => (k === "data-ws" ? ws : a[k]), setAttribute: (k, v) => { a[k] = v; },
    addEventListener(type, fn) { on[type] = fn; }, click() { if (on.click) on.click(); }, focus() {}, _a: a, _on: on }; };
  const btns = ["badscandal", "farm", "accounts", "label"].map(btn);
  const events = [];
  const doc = { body, readyState: "loading", addEventListener() {}, getElementById: () => null, querySelector: () => null,
    querySelectorAll: (q) => (/wsSwitch/.test(q) ? btns : []), dispatchEvent: (e) => events.push(e) };
  const win = { addEventListener(name,fn){this[name]=fn;}, localStorage: ls, HQShell: { linked, show() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, console, location: { hash },
    CustomEvent: function (n, o) { this.type = n; this.detail = o && o.detail; } };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-workspaces.js"), ctx);
  return { W: win.HQWorkspace, body, btns, ls, events, ctx, win };
}

test("a link to a dashboard tab opens above a remembered workspace without changing the saved default", () => {
  for (const saved of ["accounts", "farm"]) {
    const linked = workspaces(saved, true);
    assert.equal(linked.W.current(), "badscandal");
    assert.equal(linked.ls.getItem("bs_hq_ws"), saved);
    assert.equal(workspaces(saved).W.current(), "farm");
  }
});

test("the switch reads BADSCANDAL · Content · Farm (Label hidden 8 Dec); the bar has each half's areas", () => {
  const html = read("hq.html");
  const order = [...html.matchAll(/<button type="button" role="tab" data-ws="([a-z]+)"[^>]*>([^<]+)</g)].map((m) => m[1] + ":" + m[2]);
  /* 18 Dec 2026 (Luke: put BADSCANDAL back at the top, for the ads): intended. BADSCANDAL is first again, and the
     accounts half keeps the name Farm it has had since 15 Dec (it was "Accounts" before #251) */
  assert.deepEqual(order, ["badscandal:BADSCANDAL", "farm:Content", "accounts:Farm"]);
  /* 26 Dec 2026 (HQ is Farm only): intended. The Content tab is kept in the page but hidden, and its areas are off the bar */
  assert.match(html, /<button type="button" role="tab" data-ws="farm" hidden>Content</);
  assert.match(html, /#farmNav \[data-farea="review"\],#farmNav \[data-farea="post"\],#farmNav \[data-farea="make"\]\{display:none\}/);
  /* 8 Dec 2026 (Accounts v2): intended. Accounts is Home · Accounts · Schedule · Phones; there is no Groups button
     any more, and Content's Post reads Library */
  assert.match(html, /data-farea="home">[\s\S]*?<span>Home<\/span>/);
  assert.match(html, /data-farea="farm">[\s\S]*?<span>Accounts<\/span>/);
  assert.match(html, /data-farea="post">[\s\S]*?<span>Library<\/span>/);
  assert.doesNotMatch(html, /<span>Groups<\/span>|<span>Farm<\/span>|data-farea="pages"><svg/);
  assert.match(html, /data-farea="phones">[\s\S]*?<span>Phones<\/span>/);
  /* the CSS shows Content's three under Content and Accounts' four under Accounts */
  assert.match(html, /body\.ws-farm:not\(\.ws-accounts\) #farmNav \[data-farea="home"\]/);
  assert.match(html, /body\.ws-accounts #farmNav \[data-farea="review"\]/);
});

/* 26 Dec 2026 (HQ is Farm only): intended change. Content is gone: a remembered or picked Content opens Farm, and the
   hidden Content tab is skipped by the arrow keys */
test("Farm is the one Farm workspace; a remembered or picked Content opens Farm; the Content tab is hidden and skipped by the keys", () => {
  const a = workspaces("accounts");
  assert.equal(a.W.current(), "farm");
  assert.equal(a.W.mode(), "accounts");
  assert.ok(a.body.classList.contains("ws-farm") && a.body.classList.contains("ws-accounts"));
  assert.equal(a.btns[2]._a["aria-selected"], "true");
  assert.equal(a.btns[1]._a["aria-selected"], "false");
  assert.equal(a.btns[1].hidden, true, "the Content tab is hidden");
  assert.equal(a.btns[1].tabIndex, -1);
  assert.equal(a.btns[1]._on.click, undefined, "and does nothing");
  a.W.select("farm");
  assert.equal(a.W.current(), "farm");
  assert.equal(a.W.mode(), "accounts", "picking Content opens Farm");
  assert.ok(a.body.classList.contains("ws-accounts"));
  assert.equal(a.ls.getItem("bs_hq_ws"), "accounts");
  const f = workspaces("farm");
  assert.equal(f.W.mode(), "accounts", "an old saved Content opens Farm");
  assert.equal(f.btns[2]._a["aria-selected"], "true");
  assert.equal(f.ls.getItem("bs_hq_ws"), "accounts", "and the saved choice is put right");
  assert.equal(workspaces("", false, false, "#content").W.mode(), "accounts", "an old Content link opens Farm");
  /* the arrow keys move between the visible tabs only: BADSCANDAL and Farm */
  const k = workspaces("badscandal");
  const key = (b, name) => b._on.keydown({ key: name, preventDefault() {} });
  key(k.btns[0], "ArrowRight");
  assert.equal(k.W.mode(), "accounts", "from BADSCANDAL the next tab is Farm, not Content");
  key(k.btns[2], "ArrowRight");
  assert.equal(k.W.current(), "badscandal", "and it wraps back to BADSCANDAL");
  key(k.btns[0], "ArrowLeft");
  assert.equal(k.W.mode(), "accounts");
  key(k.btns[2], "Home");
  assert.equal(k.W.current(), "badscandal");
  key(k.btns[0], "End");
  assert.equal(k.W.mode(), "accounts");
  /* 8 Dec 2026: Label hidden, kept for review: a saved "label" opens BADSCANDAL and the saved choice is put right */
  const l = workspaces("label");
  assert.equal(l.W.current(), "badscandal");
  assert.ok(!l.body.classList.contains("ws-accounts"));
  assert.equal(l.ls.getItem("bs_hq_ws"), "badscandal");
  l.W.select("label");
  assert.equal(l.W.current(), "badscandal", "Label can't be picked while hidden");
});

/* js/hq-edits.js with a stub workspace whose half can be switched */
function edits(mode, saved = {}) {
  const ls = store(saved);
  const ws = { m: mode, selected: [] };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQWorkspace: { current: () => "farm", mode: () => ws.m, select: (n) => { ws.selected.push(n); ws.m = n === "accounts" ? "accounts" : "content"; } } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined,
    fetch: () => new Promise(() => {}) /* nothing answers: only the area and the tab are checked */ };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, ws, ls };
}

/* 26 Dec 2026 (HQ is Farm only): intended change. Content's areas are gone: any remembered or linked Content place opens
   Farm (Library -> Calendar, the rest -> Home), Farm's own remembered area is kept, and nothing switches back to Content */
test("Farm opens its own remembered area; a Content area opens Farm and never switches back to Content", () => {
  const c = edits("content", { bs_hq_editstab: "make" });
  c.H.fitMode();
  assert.equal(c.H.state().sub, "home", "a remembered Make opens Farm Home");
  const a = edits("accounts", { bs_hq_editstab: "make" });
  a.H.fitMode();
  assert.equal(a.H.state().sub, "home");
  const old = edits("accounts", { bs_hq_accarea: "pages" });
  old.H.fitMode();
  assert.equal(old.H.state().sub, "home", "a remembered Groups area opens Home");
  const b = edits("accounts", { bs_hq_editstab: "review", bs_hq_accarea: "phones" });
  b.H.fitMode();
  assert.equal(b.H.state().sub, "phones", "Farm's own remembered area");
  const s2 = edits("accounts", { bs_hq_accarea: "sched" });
  s2.H.fitMode();
  assert.equal(s2.H.state().sub, "sched");
  /* from the old Content half, a link to the groups switches to Farm */
  const d = edits("content");
  d.H.setArea("pages");
  assert.deepEqual([...d.ws.selected], ["accounts"]);
  assert.equal(d.H.state().sub, "home");
  assert.equal(d.ls.getItem("bs_hq_accarea"), "home");
  assert.equal(d.H.isAccArea("pages"), false);
  d.H.setArea("review");
  assert.equal(d.H.state().sub, "home");
  d.H.setArea("post", "done");
  assert.equal(d.H.state().sub, "sched");
  d.H.setArea("make");
  assert.equal(d.H.state().sub, "home");
  assert.deepEqual([...d.ws.selected], ["accounts"], "nothing switches back to Content");
  assert.equal(d.ls.getItem("bs_hq_editstab"), null, "no Content place is saved");
  assert.ok(d.H.isAccArea("phones") && !d.H.isAccArea("make"));
});

test("Phones: the iPhone farm card and the Mac mini box (moved out of Make)", () => {
  const { H } = edits("accounts");
  const html = H.phonesHtml();
  assert.match(html, /iPhone farm/);
  /* 8 Dec 2026 (the Pamba build): the "coming soon" card became the real phones, read from farm/overview */
  H.state().sub = "phones";
  H.state().farm = { online: false, lastSync: 0, phones: [], accounts: [], schedule: [], needs: [] };
  assert.match(H.farmBodyHtml(), /No phone has checked in yet\. The first, an iPhone 12, is being set up/);
  H.state().farm = { online: true, lastSync: Date.now(), timezone: "America/Sao_Paulo", accounts: [{ id: "tiktok:good_scandal", label: "@good_scandal (TikTok)" }], schedule: [], needs: [],
    phones: [{ udid: "x", name: "Farm 1", model: "iPhone 12", ios: "26.5", online: true, battery: 80, charging: true, wifi: true, busy: null, accounts: ["tiktok:good_scandal"], next: null }] };
  const ph = H.farmBodyHtml();
  assert.match(ph, /<h2>Farm 1<\/h2><p class="dmeta">iPhone 12 · iOS 26\.5/);
  assert.match(ph, /On Wi-Fi: the farm wants mobile data only/);
  assert.match(ph, /TikTok<\/span><b>@good_scandal<\/b>/);
  H.state().farm = null;
  assert.match(html, /id="fmMc"[\s\S]*Mac mini/);
  assert.match(html, /details class="fold fmmcfold" open/, "open by default");
  H.state().sub = "make";
  assert.doesNotMatch(H.makeHtml({ songs: [], jobs: [] }), /fmMc/);
  assert.doesNotMatch(read("js/hq-edits.js").split("function phonesHtml")[0], /id="fmMc"/, "the box is drawn only in Phones");
});

/* 19 Dec 2026: a channel without a current API route never names a legacy operator. */
test("phone accounts keep their assignments and unpaired YouTube has no legacy runner", () => {
  const { H } = edits("accounts");
  /* 8 Dec 2026 (Accounts v3): the group card's chips (chipHtml, ytChip) went with the Groups view; who runs an account
     is its row's "Run by" column */
  const rows = H.accountRows([{ id: "pg1", name: "x", styles: ["movie"], tiktok: "made_up_page", instagram: "made_up_page", youtube: "made_up_channel", retired: false }],
    { now: Date.now(), phones: [{ udid: "p1", name: "Farm 1" }], schedule: [], accounts: [{ id: "tiktok:made_up_page", platform: "tiktok", handle: "made_up_page", phone: "p1", enabled: true, status: "posting" }, { id: "instagram:made_up_page", platform: "instagram", handle: "made_up_page", phone: "p1", enabled: true, status: "posting" }] }, null,
    [{ id: "d1", platform: "TikTok", handle: "made_up_tracked", owner: "", status: "active" }]);
  const by = (id) => rows.find((r) => r.id === id).runner;
  assert.equal(by("tiktok:made_up_page"), "iPhone farm · Farm 1");
  assert.equal(by("instagram:made_up_page"), "iPhone farm · Farm 1");
  assert.equal(by("youtube:made_up_channel"), "YouTube");
  assert.equal(by("tiktok:made_up_tracked"), "By hand", "a recorded account has no runner");
});

/* 8 Dec 2026 (the iPhone farm, Pamba build): Farm and Schedule in Accounts; a schedule row's caption and buttons; the
   account page's warming, search terms, pace and activity; Autopost on Ready only for a group with farm accounts */
test("the farm screens: schedule rows, the account page, Autopost", () => {
  const { H } = edits("accounts");
  assert.ok(H.isAccArea("farm") && H.isAccArea("sched"));
  const st = H.state();
  st.farm = { online: true, lastSync: Date.now(), timezone: "America/Sao_Paulo", phones: [], needs: [],
    accounts: [{ id: "instagram:badscandalfans", label: "@badscandalfans (Instagram)", page: "pg1", enabled: true, paused: false }], schedule: [] };
  const now = Date.now();
  const row = (o) => H.schedRowHtml({ id: "s1", account: "instagram:badscandalfans", kind: "post", at: now + 3600000, day: "2026-12-09", status: "scheduled", hq: true, caption: "Wait <for> it", captionBy: "Claude", frozen: false, ...o }, false);
  const r1 = row();
  assert.match(r1, /Wait &lt;for&gt; it/, "escaped");
  assert.match(r1, /data-fmcapedit="s1"/); assert.match(r1, /data-fmcapnew="s1"/); assert.match(r1, /data-fmmove="s1"/); assert.match(r1, /data-fmcancel="s1"/);
  assert.match(row({ status: "needs_caption", caption: "" }), /Preparing the caption/);
  const fz = row({ frozen: true });
  assert.doesNotMatch(fz, /data-fmcapedit/, "frozen 10 minutes before");
  assert.match(row({ status: "failed", note: "pop-up" }), /data-fmretry="s1"/);
  assert.doesNotMatch(row({ status: "verified" }), /data-fmcancel/);
  assert.match(row({ status: "verified", stats: { views: 12345, likes: 10, comments: 1, shares: 2, saves: 3 } }), /12K views/);
  st.fArm = "s1";
  assert.match(row(), /Cancel this post\?[\s\S]*data-fmcancelyes="s1"/);
  st.fArm = "";
  const page = H.accountPageHtml({ account: { id: "tiktok:good_scandal", label: "@good_scandal (TikTok)", pageName: "Movie edits", status: "warming", warmDay: 3, paused: false,
    warming: { on: true, sessionsPerDay: 3, minMinutes: 6, maxMinutes: 8, likesFromDay: 3, daysNeeded: 7, searchOn: true, searchTerms: ["movie edits"], followOn: false },
    posting: { on: true, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 } }, schedule: [], posts: [],
    activity: [{ id: "a1", at: now, kind: "warming", status: "completed", durationSec: 420, summary: { videos: 31, likes: 0, saves: 0, follows: 0, searches: ["movie edits"] }, text: "", shots: [{ id: "shot1", url: "/api/edits/farm/shot/shot1" }] }] });
  /* 8 Dec 2026 (Accounts v2): intended, the account's page has tabs: Overview · Schedule · Activity · Settings */
  assert.match(page, /day 3 of 7/);
  assert.deepEqual([...page.matchAll(/data-actab="([a-z]+)"/g)].map((m) => m[1]).slice(0, 4), ["overview", "schedule", "activity", "settings"]);
  const acc = page.match(/data-fmaccback/) && { account: { id: "tiktok:good_scandal", label: "@good_scandal (TikTok)", status: "warming", warmDay: 3, paused: false,
    warming: { on: true, sessionsPerDay: 3, minMinutes: 6, maxMinutes: 8, likesFromDay: 3, daysNeeded: 7, searchOn: true, searchTerms: ["movie edits"], followOn: false },
    posting: { on: true, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 } }, schedule: [], posts: [],
    activity: [{ id: "a1", at: now, kind: "warming", status: "completed", durationSec: 420, summary: { videos: 31, likes: 0, saves: 0, follows: 0, searches: ["movie edits"] }, text: "", shots: [{ id: "shot1", url: "/api/edits/farm/shot/shot1" }] }] };
  st.acTab = "settings";
  const set = H.accountPageHtml(acc);
  assert.match(set, /data-fmterm="movie edits"/);
  /* 11 Dec 2026 (one "N posts every X days" control; intended change): it was the per-day selects (perDayFirst10 ...) */
  assert.match(set, /data-fmpace="posts"/);
  assert.match(set, /data-fmpace="everyDays"/);
  st.acTab = "activity";
  const act = H.accountPageHtml(acc);
  /* 8 Dec 2026 (Accounts v3): the Activity feed is laid out like Pamba's: what, how long, a pill, then a line of what happened */
  assert.match(act, /<b>Warming session<\/b><span class="dmeta"> · 7 min<\/span> <span class="fmpill s-ok">Completed<\/span>/);
  assert.match(act, /31 videos · 0 like attempts · searched “movie edits” · 1 screenshot/);
  assert.match(act, /src="\/api\/edits\/farm\/shot\/shot1"/);
  st.acTab = "";
  /* 8 Dec 2026 (Accounts v3): Schedule is for the accounts ticked (tests/hq-accounts-v3-page.test.mjs has the card) */
  assert.match(H.autoBtn({ id: "edit-a" }, ["instagram:badscandalfans"]), /data-fmauto="edit-a" data-label="Schedule">Schedule</);
  assert.match(H.autoBtn({ id: "edit-a" }, []), /disabled>Tick an account</, "nothing ticked: nothing to send");
  st.farm = null;
});

test("18 Dec 2026: the page is back in the full mode, so BADSCANDAL shows first and can be picked", () => {
  /* intended change: #251 (15 Dec) parked the artist desk with data-hq-mode="content-farm"; Luke wants it back for the ads */
  assert.doesNotMatch(read("hq.html"), /data-hq-mode="content-farm"/);
  const a = workspaces("accounts");
  assert.notEqual(a.btns[0].hidden, true);
  assert.equal(a.W.mode(), "accounts");
  a.W.select("badscandal");
  assert.equal(a.W.current(), "badscandal");
  assert.equal(workspaces(null).W.current(), "badscandal", "a device with nothing saved opens BADSCANDAL");
  assert.equal(workspaces("farm", true).W.current(), "badscandal", "a link to a desk tab (the apps open #today) opens BADSCANDAL");
  /* the Mac workers panel stays on Phones, where it has been since 15 Dec */
  assert.match(read("js/hq-edits.js"), /var operations = window\.HQOperators \? HQOperators\.place\("phones"\) : "";/);
  /* search calls the accounts half Farm, as the switch does */
  const cmd = read("js/hq-cmd.js");
  assert.match(cmd, /\["accounts", "home", "Farm home"/);
  assert.doesNotMatch(cmd, /"Accounts home"/);
});

test("Content and Farm mode (still there, off) opens Farm and keeps the artist workspace out of saved choices, links and keyboard navigation", () => {
  for (const prior of ["badscandal", "label", "farm", null]) {
    const a=workspaces(prior,true,true,"#songs/old");
    assert.equal(a.W.current(),"farm");
    assert.equal(a.W.mode(),"accounts","26 Dec 2026: HQ is Farm only");
    assert.equal(a.btns[0].hidden,true);
    assert.equal(a.btns[0].tabIndex,-1);
    assert.equal(a.btns[1].hidden,true,"the Content tab is hidden too");
    assert.equal(a.btns[2].textContent,"Farm");
    a.W.select("badscandal");
    assert.equal(a.W.current(),"farm");
    a.W.select("farm");
    assert.equal(a.W.mode(),"accounts");
    a.ctx.location.hash="#content";a.win.hashchange();
    assert.equal(a.W.mode(),"accounts","an old Content link opens Farm");
    a.ctx.location.hash="#farm";a.win.hashchange();
    assert.equal(a.W.mode(),"accounts");
    a.ctx.location.hash="#team";a.win.hashchange();
    assert.equal(a.W.current(),"farm");
    assert.equal(a.W.mode(),"accounts");
  }
  assert.equal(workspaces("accounts",false,true).W.mode(),"accounts");
  assert.equal(workspaces("farm",false,true,"#accounts").W.mode(),"accounts");
  assert.equal(workspaces("accounts",false,true,"#content").W.mode(),"accounts");
  assert.equal(workspaces("badscandal").W.current(),"badscandal");
});

test("19 Dec 2026: real handles stay intact, Grok bylines and routes disappear, API evidence and a prior hold can coexist",()=>{
  const {H}=edits("accounts"), st=H.state();
  const id="youtube:example_channel", pg={id:"pg_demo",name:"Example",styles:["movie"],youtube:"example_channel",tiktok:"laura.sample",runBy:"Nova",macShorts:"public",access:{youtube:{state:"ok",by:"Laura"}}};
  const chan={id,handle:pg.youtube,api:"ready",page:pg.id,studio:{scheduled:3,paused:false},
    light:{state:"blocked",tone:"warn",text:"Needs review",reason:"An upload is on hold · Check the existing video. Do not upload again.",verifiedAt:Date.now()-4000,videoId:"ABCDEFghij1"}};
  st.setup={pages:[pg],posters:["Nova","Kevin","Steve","Claire"]};
  st.farm={now:Date.now(),accounts:[],phones:[],schedule:[],online:true,canManageStudio:true,
    youtube:{channels:[chan],rows:[],notes:[{by:"Nova",note:"secret old note"}],activity:[]}};
  const rows=H.accountRows([pg],st.farm,null,[]);
  const a=rows.find(x=>x.id===id);
  assert.match(a.runner,/YouTube API/);assert.match(a.needs,/hold/);
  st.facc=id;
  const html=H.accountPageHtml(null)+rows.map(r=>H.accRowHtml(r)).join("")+H.homeHtml();
  assert.match(html,/@laura\.sample/);
  assert.match(html,/API connected/i);assert.match(html,/Public Shorts after TikTok/);
  assert.match(html,/Do not upload again/);assert.match(html,/ABCDEFghij1/);
  assert.doesNotMatch(html,/\b(Nova|Kevin|Steve|Grok|Studio)\b|(?<![@:])Laura\b|\bbots?\b|data-studioroute="return"|secret old note/i);
  chan.api="check";
  assert.doesNotMatch(H.accountPageHtml(null),/API connected/i);
});


test("19 Dec 2026: only actionable YouTube issues need an owner and old bylines cannot return via status text",()=>{
  const {H}=edits("accounts"), st=H.state();
  const id="youtube:check_me", pg={id:"pg_demo",styles:["movie"],youtube:"check_me",tiktok:"clip",instagram:"still",macShorts:"public",access:{youtube:{state:"ok"}}};
  const chan={id,handle:pg.youtube,api:"ready",page:pg.id,studio:{scheduled:1,paused:false},
    light:{state:"first",tone:"warn",text:"First Short pending",reason:"Connected. A public Short still needs confirmation."}};
  const warm={id:"pg_new",notSet:true,styles:[],tiktok:"fresh",instagram:"new"};
  st.setup={pages:[pg,warm]};
  st.farm={now:Date.now(),accounts:[],phones:[],schedule:[],online:true,youtube:{channels:[chan],rows:[]}};
  const notices=()=>H.homeNeeds().map(x=>x.text).join(" ");
  assert.doesNotMatch(notices(),/add a YouTube channel|@check_me/);
  assert.match(H.accountsListHtml(st.farm),/First Short pending/);
  warm.notSet=false;
  assert.match(notices(),/add a YouTube channel/);
  chan.light={state:"access",tone:"bad",text:"Waiting for Laura",reason:"Laura asks Nova for the channel."};
  chan.api="check";
  assert.match(notices(),/@check_me/);
  assert.doesNotMatch(notices()+H.accountsListHtml(st.farm),/Laura|Nova|API connected/);
});

test("19 Dec 2026: only an actual, dated public receipt can make a connected channel green",()=>{
  const {H}=edits("accounts"), st=H.state();
  const id="youtube:ready_channel", pg={id:"pg_demo",styles:["movie"],youtube:"ready_channel",tiktok:"clip",macShorts:"public",access:{youtube:{state:"ok"}}};
  const chan={id,handle:pg.youtube,api:"ready",page:pg.id,studio:{scheduled:1,paused:false}};
  const now=Date.now();
  st.setup={pages:[pg]};
  st.farm={now,accounts:[],phones:[],schedule:[],online:true,youtube:{channels:[chan],rows:[]}};
  st.facc=id;
  const row=()=>H.accountRows([pg],st.farm,null,[]).find(x=>x.id===id);
  for (const [at,video] of [[now+30000,"ABcde123456"],[-1,"ABcde123456"],[now-400,"wrong"],[0,""]]){
    chan.light={state:"verified",text:"Verified working",reason:"Public Short confirmed",tone:"ok",verifiedAt:at,videoId:video};
    assert.notEqual(row().tone,"ok");
    const html=H.accountsListHtml(st.farm)+H.accountPageHtml(null);
    assert.match(html,/API connected/);
    assert.doesNotMatch(html,/Last public Short|Public Short confirmed|Verified working/);
  }
  chan.light.verifiedAt=now-120000;chan.light.videoId="ABcde123456";
  assert.equal(row().tone,"ok");
  assert.match(H.accountPageHtml(null),/shorts\/ABcde123456/);
});

test("19 Dec 2026: historical status messages keep useful failure details without former assignments",()=>{
  const {H}=edits("accounts"), st=H.state();
  const now=Date.now();
  st.farm={now,accounts:[],phones:[],schedule:[],online:true,youtube:{channels:[],rows:[]}};
  const video={id:"fake",by:"Nova",approvedBy:"Laura",title:"A clip",lights:[
    {platform:"youtube",handle:"laura.sample",label:"YouTube",state:"problem",text:"Laura couldn't upload it: Processing failed"},
    {platform:"instagram",label:"Instagram",state:"waiting",text:"HQ sent it to Steve at 12:45"}]};
  const html=H.takenCard(video);
  assert.match(html,/Processing failed/);assert.match(html,/@laura\.sample/);
  assert.doesNotMatch(html,/\b(?:Steve|Nova|Laura|Grok)\b/);
  video.lights[0]={platform:"youtube",handle:"example",label:"YouTube",state:"waiting",text:"Laura posts it after TikTok and Instagram"};
  assert.doesNotMatch(H.takenCard(video),/Laura|Steve|Nova|Grok/);
  const post={id:"p1",account:"tiktok:demo",kind:"post",status:"scheduled",hq:true,at:now+3600000,caption:"A song by Laura",captionBy:"Kevin",frozen:true};
  const item=H.schedRowHtml(post);
  assert.doesNotMatch(item,/Kevin/);assert.match(item,/A song by Laura/);
  post.captionBy="Claude"; assert.match(H.schedRowHtml(post),/Claude/);
});

test("19 Dec 2026: a monitored account hides old owner names even in the edit form",()=>{
  const {H}=edits("accounts");
  const desk={id:"fa-test",platform:"TikTok",handle:"laura.example",owner:"Laura",songs:[],status:"active"};
  const row=()=>H.accountRows([],null,null,[desk])[0];
  const html=H.accTrackedHtml(row());
  assert.doesNotMatch(html,/Laura/);
  desk.owner="Claude";
  assert.match(H.accTrackedHtml(row()),/value="Claude"/);
});

test("19 Dec 2026: Accounts warns when TikTok leaves little time for the matching public Short, without changing its booking",()=>{
  const {H}=edits("accounts"), st=H.state();
  const id="youtube:timing",pg={id:"pg_demo",name:"Example",styles:["movie"],youtube:"timing",tiktok:"clip",macShorts:"public",access:{youtube:{state:"ok"}}};
  const chan={id,handle:pg.youtube,api:"ready",page:pg.id,studio:{scheduled:1,paused:false},
    light:{state:"first",tone:"warn",text:"First Short pending"}};
  const tt={platform:"tiktok",status:"scheduled",at:Date.parse("2026-06-05T22:28:00Z")};
  const row={kind:"youtube",account:id,edit:"synthetic",status:"scheduled",yt:{by:"Mac Mini"},after:[
    {platform:"instagram",status:"scheduled",at:Date.parse("2026-06-06T09:00:00Z")},tt]};
  st.setup={pages:[pg]};
  st.farm={now:Date.parse("2026-06-05T19:00:00Z"),accounts:[],phones:[],schedule:[],online:true,
    youtube:{channels:[chan],rows:[row],pushWindow:"08:00 to 23:30"}};
  st.facc=id;
  const before=JSON.stringify(st.farm);
  for (const html of [H.accountsListHtml(st.farm),H.accountPageHtml(null)]) {
    assert.match(html,/TikTok.*5 Jun.*23:28.*23:30 Dublin/);
    assert.doesNotMatch(html,/Public Short confirmed|data-.*?reschedule-now/);
  }
  assert.equal(JSON.stringify(st.farm),before);
  const issue=()=>/data-yt-timing/.test(H.accountsListHtml(st.farm));
  for (const [object,k,v] of [[row,"kind","post"],[row,"account","youtube:wrong"],[row,"status","posted"],
    [row.yt,"by","Manual"],[row.yt,"review",true],[chan.studio,"paused",true],[tt,"status","verified"],
    [tt,"platform","instagram"],[tt,"at",st.farm.now-60000],[tt,"at",Date.parse("2026-06-05T21:44:00Z")],
    [st.farm.youtube,"pushWindow","08:00 to 23:55"],[st.farm.youtube,"error",true]]) {
    const old=object[k];object[k]=v;
    assert.equal(issue(),false,k+"="+v);
    object[k]=old;
  }
  tt.at=Date.parse("2026-12-01T23:38:00Z");
  assert.match(H.accountsListHtml(st.farm),/TikTok.*1 Dec.*23:38.*outside.*23:30 Dublin/);
});
