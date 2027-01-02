/* HQ › Accounts, Pamba round 2 on the page (8 Dec 2026, js/hq-edits.js). Drawn from the server's own sample
   (netlify/lib/farm.mjs sample / sampleAccount), so the sample shows each new part. What it pins:
   - Edit profile: every field, the greyed ones say why and when they open, the bio counter, the TikTok-only switch;
   - Post a story (now / later), the follow list as a queue (waiting / followed / failed) with its start day;
   - the account page: track only, extra scrolling around posts, a state that paused posting by itself;
   - the schedule: Day / Week / Month and a status filter with a colour per status; a story row; a post's own caption
     per app, its options (cover, first comment, any time that day), Archive / Delete with a confirm step;
   - Autopost's options; the daily summary card; all videos with a date range and the outlier;
   - phone layout: tables scroll inside a wrapper; the CSS keeps 44 px targets and a 600 px phone rule.
   Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
function edits(withForms = false) {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  const code=read("js/hq-edits.js");
  if (withForms) {
    ctx.CSS={escape:String};
    vm.runInContext(code.replace("window.HQEdits = {", "window.HQEdits = { scheduleFields,restoreFields,"),ctx);
    return {H:win.HQEdits,doc};
  }
  vm.runInContext(code, ctx);
  return win.HQEdits;
}
const NOW = Date.now();
/* 8 Dec 2026 (Accounts v3): the sample farm runs the sample records' accounts (@example_page), not real handles */
const TT = "tiktok:example_page", IG = "instagram:example_page";

test("Edit profile: the fields, why a field is greyed and when it opens, the switches", () => {
  const H = edits(), st = H.state();
  st.farm = F.sample(NOW);
  const d = F.sampleAccount(NOW, TT);
  st.faccData = d; st.fPanel = "profile";
  const page = H.accountPageHtml(d);
  assert.match(page, /data-fmpanel=""[^>]*aria-expanded="true">Edit profile/);
  const p = H.profileHtml(d);
  assert.match(p, /data-fmphoto="1"/);
  assert.match(p, /accept="image\/jpeg,image\/png"/);
  assert.match(p, /id="fmPfName"[^>]* disabled/, "the name changed 3 days ago");
  assert.match(p, /TikTok lets the name change once every 7 days: next on \d{4}-\d{2}-\d{2}\./);
  assert.match(p, /id="fmPfLink"[^>]* disabled/);
  assert.match(p, /on the farm 7 days \(3 so far\)/);
  assert.doesNotMatch(p, /id="fmPfUser"[^>]* disabled/);
  assert.match(p, /\d+\/160/);
  assert.match(p, /Block AI comments/);
  assert.match(p, /Auto-appeal restrictions/);
  const ig = F.sampleAccount(NOW, IG);
  const pi = H.profileHtml(ig);
  assert.match(pi, /\d+\/150/);
  assert.doesNotMatch(pi, /Block AI comments/, "TikTok only");
  assert.match(pi, /data-fmsw="autoAppeal" checked/);
  /* the history: applied and failed per field, before → after */
  const act = H.activityHtml(d.activity);
  assert.match(act, /Profile updated/);
  assert.match(act, /Bio: “Movie edits every week 🎬” · applied on the phone/);
  assert.match(act, /Name · failed \(TikTok said the name was changed recently\.\)/);
  assert.match(act, /Profile change asked for[\s\S]*Link: “https:\/\/badscandal\.com” · asked for/);
  st.farm = null; st.faccData = null; st.fPanel = "";
});

test("Post a story and the follow list", () => {
  const H = edits(), st = H.state();
  st.farm = F.sample(NOW);
  const d = F.sampleAccount(NOW, IG);
  const s = H.storyHtml(d);
  assert.match(s, /accept="image\/jpeg,image\/png,video\/mp4,video\/quicktime"/);
  assert.match(s, /up to 60 seconds/);
  assert.match(s, /data-fmstorywhen="now"/);
  assert.match(s, /<button type="submit" class="edok" disabled>Post story/, "no file yet");
  st.fStoryWhen = "later";
  assert.match(H.storyHtml(d), /id="fmStTime"[\s\S]*Schedule story/);
  st.fStoryWhen = "";
  const f = H.followHtml(d);
  assert.match(f, /Automatic scheduling from the list is inactive/);
  assert.match(f, /@another_editor\n@third_page/, "the waiting ones, ready to edit");
  assert.match(f, /@sample_creator<\/b> <span class="fmpill s-ok">Followed/);
  assert.match(f, /@gone_page<\/b> <span class="fmpill s-bad">Failed[\s\S]*That account doesn&#39;t exist\./);
  const t = F.sampleAccount(NOW, TT);
  assert.match(H.followHtml(t), /saved for reference/);
  st.farm = null;
});

test("account page: track only, extra scrolling around posts, a state that paused posting by itself", () => {
  const H = edits(), st = H.state();
  st.farm = F.sample(NOW);
  /* 8 Dec 2026 (Accounts v2): intended, the page has tabs. Overview holds the numbers; Settings the switches */
  const ig = H.accountPageHtml(F.sampleAccount(NOW, IG));
  assert.match(ig, /1\.8K followers/);
  assert.match(ig, /<div class="fmtwrap"><table class="fmstats">/, "the numbers table scrolls inside its card");
  assert.doesNotMatch(ig, /data-fmtrack=/, "settings are on their own tab");
  st.acTab = "settings";
  const igs = H.accountPageHtml(F.sampleAccount(NOW, IG));
  assert.match(igs, /data-fmtrack="on"/);
  assert.match(igs, /Extra scrolling around posts<\/b> <span class="fmpill s-ok">On/);
  assert.match(igs, /<option value="5" selected>5<\/option>/);
  const so = H.accountPageHtml(F.sampleAccount(NOW, "tiktok:example_page_two"));
  assert.match(so, /Signed out on the phone: sign it in again\. Posting is paused until then\./);
  assert.match(so, /Paused by itself/);
  st.acTab = "";
  /* 8 Dec 2026 (Accounts v3): the old farm card (accCard) is gone with the Groups view; the account's row says it */
  const soRow = H.accountRows([], F.sample(NOW), null, []).find((r) => r.id === "tiktok:example_page_two");
  assert.match(H.accRowHtml(soRow), /Signed out[\s\S]*Posting is paused until then/);
  st.farm = null;
});

test("schedule: Day / Week / Month with a status filter; a story; captions per app, options, archive / delete with a confirm", () => {
  const H = edits(), st = H.state();
  const f = F.sample(NOW);
  st.farm = f;
  st.fsView = "week";
  const wk = H.schedHtml(f);
  assert.match(wk, /data-fmsview="day"/); assert.match(wk, /data-fmsview="month"/);
  assert.match(wk, /data-fmsfilter="posted"[^>]*><i><\/i>Posted/);
  assert.match(wk, /class="fmcit g-scheduled"/);
  st.fsView = "month";
  const mo = H.schedHtml(f);
  assert.match(mo, /class="fmmonth"/);
  assert.match(mo, /<i class="g-posted">/);
  st.fsHide = { posted: true };
  assert.doesNotMatch(H.schedHtml(f), /<i class="g-posted">/, "the filter hides posted");
  assert.match(H.schedHtml(f), /aria-pressed="false" data-fmsfilter="posted"/);
  st.fsHide = {};
  st.fsView = "day"; st.fsDay = f.schedule.find((r) => r.kind === "story").day;
  const dy = H.schedHtml(f);
  assert.match(dy, /<b>Story<\/b>[\s\S]*Video · 14 s · everyone, 24 hours/);
  const post = f.schedule.find((r) => r.id === "spost1");
  const row = H.schedRowHtml(post, false);
  assert.match(row, /<small class="fmcapl">Instagram caption<\/small>/);
  assert.match(row, /cover at 2\.5 s · first comment: “Which film is this\? 👀” · any time that day/);
  assert.match(row, /data-fmopt="spost1"/);
  st.fOpt = "spost1";
  assert.match(H.schedRowHtml(post, false), /id="fmOptCover"[^>]*value="2\.5"[\s\S]*Automatic comments are disabled/);
  st.fOpt = "";
  const live = f.schedule.find((r) => r.id === "spost9");
  assert.match(H.schedRowHtml(live, false), /data-fmrm="archive\|spost9">Archive on Instagram[\s\S]*data-fmrm="delete\|spost9">Delete from Instagram/);
  st.fRm = { id: "spost9", type: "delete" };
  assert.match(H.schedRowHtml(live, false), /Delete this post from Instagram\? It can't be brought back\.[\s\S]*data-fmrmyes="spost9"/);
  st.fRm = null;
  const arch = H.schedRowHtml(f.schedule.find((r) => r.id === "spost8"), false);
  assert.match(arch, /Archived<\/span>/);
  assert.doesNotMatch(arch, /data-fmrm=/);
  st.farm = null; st.fsView = "";
});

test("the daily summary, all videos with a range and the outlier", () => {
  const H = edits(), st = H.state();
  const f = F.sample(NOW);
  st.farm = { ...f, accounts: f.accounts.map((a) => ({ ...a, page: "pg1" })) };
  /* 28 Dec 2026: the Library card's Autopost options (autoBtn) are deleted with Content; New post books from the Calendar */
  st.farm = f;
  const d = H.dailyHtml(f.daily);
  assert.match(d, /Yesterday · /); assert.match(d, /<b>9<\/b><span>sessions · 8 went fine/); assert.match(d, /\+9\.1K/); assert.match(d, /signed out on the phone/);
  assert.match(d, /09:00 Irish time/);
  st.fvRange = "all";
  const v = H.videosHtml(f);
  assert.match(v, /<tr class="fmout">[\s\S]*Outlier/);
  assert.equal((v.match(/<tr class="fmout">/g) || []).length, 1);
  assert.match(v, /<div class="fmtwrap"><table class="fmstats fmvtab">/);
  assert.equal(H.outlierOf(H.videosOf(f.schedule, "all", NOW)).id, "spost9");
  st.fvRange = "7";
  assert.ok(H.videosOf(f.schedule, "7", NOW).every((r) => r.postedAt >= NOW - 7 * 86400000));
  assert.match(H.farmBodyHtml(), /All videos/);
  st.farm = null; st.fvRange = "";
});

test("phone layout: 44 px targets and a phone rule for HQ › Accounts", () => {
  const html = read("hq.html");
  const start = html.indexOf("/* Pamba round 2 (8 Dec 2026, js/hq-edits.js)");
  assert.ok(start > 0);
  const block = html.slice(start, html.indexOf("/* Mac mini log", start));
  assert.match(block, /\.fmfchip\{[^}]*min-height:44px/);
  assert.match(block, /\.fmcit\{[^}]*min-height:44px/);
  assert.match(block, /\.fmfld input,[^{]*\{[^}]*min-height:44px/);
  assert.match(block, /\.fmtwrap\{overflow-x:auto/);
  assert.match(block, /@media\(max-width:600px\)\{[\s\S]*\.fmacards\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(block, /\.fmchipx\{min-width:44px;min-height:44px\}/);
  for (const m of block.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, "nothing under 13 px: " + m[0]);
});

test("Seven-day schedule keeps platform filters in the agenda and distinguishes phone slots from Studio channels",()=>{
  const H=edits(),st=H.state();
  const accounts=["tiktok:a","tiktok:b","instagram:a","instagram:b","youtube:a"].map(id=>({id,label:id,handle:id.split(":")[1],phone:"one",status:"posting"}));
  const day="2026-12-13", at=Date.parse(day+"T08:15:00Z");
  const f=st.farm={accounts,online:true,timezone:"Europe/Dublin",schedule:accounts.slice(0,4).map((a,i)=>({
    id:"q"+i,kind:"post",at:at+i*60000,day,status:"scheduled",account:a.id,label:"Clip "+i
  })),phones:[{udid:"one",name:"One",online:true,accounts:["tiktok:a","tiktok:a","instagram:b"]},
    {udid:"two",name:"Two",accounts:[],online:false}]};
  st.fsDay=day;
  const full=H.schedHtml(f);
  assert.match(full,/data-csday="2026-12-07"/);
  assert.match(full,/data-csday="2026-12-13" aria-pressed="true"/);
  assert.equal((full.match(/data-csevent=/g)||[]).length,4);
  st.fsPlatform="instagram";
  const ig=H.schedHtml(f);
  assert.match(ig,/Clip 2/);assert.doesNotMatch(ig,/Clip 0/);
  st.fsHide={scheduled:true};
  assert.doesNotMatch(H.schedHtml(f),/data-csevent=/);
  const html=H.phonesListHtml(f);
  /* 2 Jan 2027: three accounts per app on a phone (it was two) */
  assert.match(html,/Open slots <b>4 TikTok<\/b> <b>4 Instagram<\/b> <b>5 YouTube<\/b>/);
  assert.equal((html.match(/<small>Full<\/small>/g)||[]).length,0);
  assert.equal((html.match(/<small>1 open<\/small>/g)||[]).length,2);
  assert.match(html,/<b>YouTube<\/b><span>1 \/ 3<\/span>/);
  assert.deepEqual(f.phones[0].accounts,["tiktok:a","tiktok:a","instagram:b"]);
});

test("Phones: an account switched off in Accounts leaves its phone's card, and YouTube has its own slots",()=>{
  const H=edits(),st=H.state();
  const day="2026-12-13", at=Date.parse(day+"T08:15:00Z");
  const accounts=[
    {id:"tiktok:old_one",handle:"old_one",phone:"p",status:"posting",enabled:false},
    {id:"instagram:old_two",handle:"old_two",phone:"p",status:"posting",enabled:false},
    {id:"tiktok:new_one",handle:"new_one",phone:"p",status:"warming",enabled:true},
    {id:"youtube:new_one",handle:"new_one",phone:"p",status:"posting",enabled:true}];
  const f=st.farm={accounts,online:true,timezone:"Europe/Dublin",now:at,
    schedule:[{id:"s1",kind:"stats",at,day,status:"failed",account:"tiktok:old_one"}],
    phones:[{udid:"p",name:"Made Up",online:true,log:[{at,tone:"bad",account:"tiktok:old_one",what:"Stats read failed."}]}]};
  st.sub="phones";
  const html=H.phonesListHtml(f);
  assert.doesNotMatch(html,/old_one|old_two|Stats read failed/);
  assert.match(html,/@new_one/);
  /* 2 Jan 2027: three accounts per app on a phone (it was two) */
  assert.match(html,/<b>TikTok<\/b><span>1 \/ 3<\/span>/);
  assert.match(html,/<b>Instagram<\/b><span>0 \/ 3<\/span>/);
  assert.match(html,/<b>YouTube<\/b><span>1 \/ 3<\/span>/);
  assert.match(html,/Open slots <b>2 TikTok<\/b> <b>3 Instagram<\/b> <b>2 YouTube<\/b>/);
  assert.equal(f.accounts.length,4,"the farm's own list is left as it is");
});

test("A busy day leads with publications, flags failed phone tasks and can focus on a single phone",()=>{
  const H=edits(),st=H.state();
  const day=st.fsDay="2026-12-13", at=Date.parse(day+"T08:15:00Z");
  const accounts=["tiktok:a","instagram:a","tiktok:b"].map((id,i)=>({id,label:id,handle:id.split(":")[1],phone:i===2?"b":"a",status:"posting"}));
  const f=st.farm={accounts,online:true,timezone:"Europe/Dublin",schedule:accounts.map((a,i)=>({
    id:"q"+i,kind:i===1?"warm":"post",at:at+i*60000,day,status:i===1?"failed":"scheduled",account:a.id,label:"Event "+i
  })),phones:[{udid:"a",name:"Blue",online:true,accounts:["tiktok:a"]},{udid:"b",name:"Black",accounts:["tiktok:b"]}]};
  const page=()=>H.schedHtml(f);
  assert.match(page(),/2 posts/);assert.match(page(),/1 task/);assert.match(page(),/1 failed/);
  assert.match(page(),/Event 0/);assert.doesNotMatch(page(),/Event 1/);
  f.schedule[0].status="failed";
  assert.match(page(),/>1 failed post · 1 failed warm-up<\/p>/);
  assert.match(page(),/aria-label="1 failed warm-up"/);
  assert.match(page(),/aria-label="1 failed post"/);
  f.schedule[0].verified="unknown";
  assert.match(page(),/1 post to verify/);
  assert.doesNotMatch(page(),/1 failed post/);
  f.schedule[0].status="scheduled";delete f.schedule[0].verified;
  st.csFocus="tasks";
  const agenda=page().split('<div class="cs-agenda">')[1];
  assert.match(agenda,/Event 1/);assert.doesNotMatch(agenda,/Event [02]/);
  assert.deepEqual([...page().matchAll(/data-pw-event="([^"]+)"/g)].map(m=>m[1]), ["q0","q2"]);
  st.csFocus="all";st.csPhone="a";
  assert.match(page(),/Event 0/);assert.match(page(),/Event 1/);assert.doesNotMatch(page(),/Event 2|data-csplat="youtube"/);
  assert.match(page(),/Clear phone filter/);
  st.csPhone="missing";
  assert.match(page(),/Event 2/);assert.equal(st.csPhone,"");
  assert.match(H.phonesListHtml(f),/data-csphonejump="a"/);
  assert.deepEqual(f.phones[0].accounts,["tiktok:a"]);
});

test("Linked destinations use the exact edit key across days and say YouTube follows both posts",()=>{
  const H=edits(),st=H.state();
  const day=st.fsDay="2026-12-13", at=Date.parse(day+"T08:15:00Z");
  const accounts=["tiktok:a","instagram:a","tiktok:b"].map(id=>({id,label:id,handle:id.split(":")[1],status:"posting"}));
  const f=st.farm={accounts,online:true,timezone:"Europe/Dublin",schedule:accounts.map((a,i)=>({
    id:"q"+i,kind:"post",at:at+i*864e5,day:"2026-12-"+(13+i),status:"scheduled",account:a.id,label:"Event "+i,edit:i===2?"different":"same"
  })),youtube:{rows:[{id:"studio",kind:"youtube",at,day,edit:"same",account:"youtube:a",status:"scheduled",yt:{by:"Mac Mini"}}]}};
  st.fsPlatform="tiktok";
  const page=H.schedHtml(f);
  assert.match(page,/Same edit across accounts/);
  assert.match(page,/Mon 14 Dec/);
  assert.match(page,/After both posts/);
  assert.doesNotMatch(page,/Tue 15 Dec|Mac/);
  assert.equal((page.match(/data-csevent=/g)||[]).length,1);
});

test("A stale calendar keeps the last bookings visible without presenting them as current",()=>{
  const H=edits(),st=H.state();
  st.farm=F.sample(NOW);
  st.sub="sched";
  st.farmAsOf=NOW; st.farmStale=true;
  const stale=H.farmBodyHtml();
  assert.match(stale,/Calendar refresh failed/);
  assert.match(stale,/data-csrefresh/);
  assert.match(stale,/Last known/);
  assert.doesNotMatch(stale,/Farm on</);
  assert.match(stale,/data-csday/);
  st.farmStale=false;
  assert.doesNotMatch(H.farmBodyHtml(),/Calendar refresh failed|Last known/);
});
test("A caption survives a hidden row and never restores into another edit",()=>{
  const {H,doc}=edits(true);
  const st=H.state();
  const field=doc.activeElement={id:"fmCapIn",tagName:"TEXTAREA",value:"Unsaved wording",selectionStart:2,selectionEnd:6};
  const form={hasAttribute:k=>k==="data-fmcapform",getAttribute:()=>"postA",querySelectorAll:()=>[field]};
  const box={querySelectorAll:()=>[form],querySelector:()=>null};
  st.fEdit="postA";
  H.scheduleFields(box);H.restoreFields(box);
  const replacement={tagName:"TEXTAREA",value:"Original",focus(){this.focused=true;},setSelectionRange(a,b){this.range=[a,b];}};
  box.querySelector=()=>({querySelector:()=>replacement});
  H.restoreFields(box);
  assert.equal(replacement.value,"Unsaved wording");assert.equal(replacement.focused,undefined);
  H.scheduleFields(box);H.restoreFields(box);
  assert.equal(replacement.focused,true);assert.deepEqual(replacement.range,[2,6]);
  st.fEdit="postB";replacement.value="Different item";H.restoreFields(box);
  assert.equal(replacement.value,"Different item");
  assert.equal(Object.keys(st.csFields).length,0);
});

test("Settings distinguish opened searches from a scroll and isolate phone accounts",()=>{
  const H=edits(),st=H.state();
  st.farm=F.sample(NOW);st.acTab="settings";
  const d=F.sampleAccount(NOW,IG);
  d.activity=[{kind:"warming",account:IG,at:NOW,status:"completed",summary:{searches:["a < b"]}},
    {kind:"warming",account:IG,at:NOW-10,status:"failed"},
    {kind:"warming",account:"another",at:NOW,summary:{searches:["wrong term"]}}];
  const html=H.accountPageHtml(d);
  assert.match(html,/Opened results for a &lt; b/);
  assert.match(html,/Failed · No search confirmed/);
  assert.doesNotMatch(html,/wrong term/);
});

/* The calendar renders the existing reports without mutating them or triggering new work. */
function outcomeCalendar() {
  const H = edits(), st = H.state(), day = st.fsDay = "2026-12-17", at = Date.parse(day + "T08:00:00Z");
  const f = st.farm = { now: at + 900000, accounts: [], phones: [], timezone: "Europe/Dublin", online: true,
    schedule: [], activity: [], youtube: { channels: [], rows: [] } };
  const phone = (id, status, extra = {}) => ({ id, status, at, day, hq: true, account: "tiktok:demo", platform: "tiktok", kind: "post", ...extra });
  const video = (id, status, yt, extra = {}) => phone(id, status, { kind: "youtube", account: "youtube:demo", platform: "youtube", yt, ...extra });
  const page = (view = "week") => { st.fsView = view; return H.schedHtml(f); };
  const summary = (id, html = page()) => html.split('data-csevent="' + id + '"')[1].split("</summary>")[0];
  const dateButton = html => html.split('data-csday="' + st.fsDay + '"')[1].split("</button>")[0];
  return { H, st, f, at, phone, video, page, summary, dateButton };
}

test("Week and month separate two posts from two warm-ups and leave the time grid visible on Tasks", () => {
  const { st, f, phone, video, page, dateButton } = outcomeCalendar();
  f.schedule.push(phone("clip", "scheduled"), phone("before", "scheduled", { kind: "warm" }),
    phone("after", "scheduled", { kind: "warm" }));
  f.youtube.rows.push(video("short", "scheduled", {}));
  st.csFocus = "tasks";
  for (const view of ["week", "month"]) {
    const html = page(view);
    const day = dateButton(html);
    assert.match(day, /aria-label="Thu 17 Dec[:,] 2 posts, 2 tasks"/);
    assert.match(day, /class="cs-count-post">2<span> posts<.*class="cs-count-task">2<span> tasks</);
    assert.doesNotMatch(day, /4 items/);
    assert.match(html, /data-csfocus="tasks" aria-pressed="true">2 tasks/);
    assert.deepEqual([...html.matchAll(/data-csevent="([^"]+)"/g)].map(m => m[1]), ["before", "after"]);
    if (view === "week") {
      assert.deepEqual([...html.matchAll(/data-pw-event="([^"]+)"/g)].map(m => m[1]), ["clip", "short"]);
    }
  }
});

test("A tasks-only day shows zero posts. Hidden statuses reduce the counts and cards together", () => {
  const { st, f, phone, page, dateButton } = outcomeCalendar();
  for (let i = 0; i < 4; i++) f.schedule.push(phone("task" + i, "scheduled", { kind: "warm" }));
  for (const view of ["week", "month"]) {
    const html = page(view);
    assert.match(dateButton(html), /Thu 17 Dec[:,] 0 posts, 4 tasks/);
    assert.match(dateButton(html), /class="cs-count-post">0<span> posts<.*class="cs-count-task">4<span> tasks</);
    assert.doesNotMatch(html, /data-pw-event=/);
  }
  f.schedule.push(phone("current", "scheduled"), phone("published", "verified"));
  st.fsHide = { scheduled: true };
  for (const view of ["week", "month"]) {
    const html = page(view);
    assert.match(dateButton(html), /Thu 17 Dec[:,] 1 post, 1 published/);
    assert.match(dateButton(html), /class="cs-count-post">1<span> post<.*class="cs-mark is-published">✓1/);
    assert.doesNotMatch(html, /data-(?:pw-event|csevent)="(?:current|task\d)"/);
  }
});

test("A status filter hides the platform dot without making a booked app appear open", () => {
  const { st, f, phone, page, dateButton } = outcomeCalendar();
  const day = st.fsDay = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  f.accounts.push({ id: "tiktok:demo", platform: "tiktok", status: "posting" });
  f.schedule.push(phone("clip", "scheduled", { day, at: Date.parse(day + "T12:00:00Z") }));
  assert.match(dateButton(page()), /class="pl-tiktok on"/);
  st.fsHide = { scheduled: true };
  const filtered = dateButton(page());
  assert.match(filtered, /0 posts/);
  assert.match(filtered, /class="pl-tiktok"/);
  assert.doesNotMatch(filtered, /open:|data-ccgap/);
});

test("Crowded days show the full post count alongside issues and the remaining cards", () => {
  const { f, phone, page, dateButton } = outcomeCalendar();
  for (let i = 0; i < 11; i++) f.schedule.push(phone("clip" + i, "scheduled"));
  f.schedule.push(phone("problem", "failed"), phone("task", "failed", { kind: "warm" }));
  for (const view of ["week", "month"]) {
    const html = page(view);
    assert.match(dateButton(html), /12 posts, 1 task, 1 failed post · 1 failed warm-up/);
    assert.match(dateButton(html), /class="cs-count-post">12<span> posts<.*class="cs-count-task">1<span> task<.*class="cs-mark is-failed">!2/);
    assert.equal((html.match(/data-csevent=/g) || []).length, 12);
    if (view === "week") {
      assert.match(html, /data-pw-event="problem"/);
      assert.match(html, />\+10 more</);
    }
  }
});

test("Day, week, month and list distinguish actual publications, pending phone reports and future public times", () => {
  const { st, f, at, phone, video, page, summary } = outcomeCalendar();
  f.schedule.push(phone("match", "verified"), phone("pending", "posted", { verified: "reported" }),
    phone("archived", "verified", { removed: "archive" }), phone("task", "completed", { kind: "warm" }));
  f.youtube.rows.push(video("short", "posted", { uploadedAt: at, publicCheck: "confirmed", url: "https://www.youtube.com/shorts/example" }),
    video("future", "posted", { uploadedAt: at, publicCheck: "scheduled" }, { at: at + 3600000 }));
  const before = JSON.stringify(f);
  for (const view of ["day", "week", "month"]) {
    const html = page(view);
    assert.match(summary("match", html), /data-outcome="published".*>Published</);
    assert.match(summary("short", html), />Published</);
    assert.match(summary("pending", html), />Phone reported</);
    assert.match(summary("future", html), /g-scheduled">Scheduled</);
    assert.match(summary("archived", html), />Archived</);
    assert.match(html, /2 published<\/p>/);
    if (view !== "day") {
      assert.match(html, /5 posts, 1 task, 2 published/);
      assert.match(html, /class="cs-mark is-published">✓2</);
    }
  }
  st.fsHide = { posted: true };
  assert.doesNotMatch(page("month"), /data-outcome="published"|is-published|2 published/);
  assert.match(page(), /data-outcome="reported"/);
  st.fsTab = "scheduled";
  assert.match(page("list"), /fmyt s-posted g-scheduled.*?>Scheduled</);
  st.fsTab = "posted";
  assert.doesNotMatch(page("list"), /fmyt s-posted g-scheduled/);
  assert.equal(JSON.stringify(f), before);
});

test("A YouTube time or upload alone cannot prove publication", () => {
  const { f, at, video, summary } = outcomeCalendar();
  f.youtube.rows.push(video("elapsed", "posted", { uploadedAt: at, publicCheck: "scheduled" }),
    video("unchecked", "posted", { uploadedAt: at }), video("unavailable", "posted", { uploadedAt: at, publicCheck: "unavailable" }));
  assert.match(summary("elapsed"), /Needs check.*scheduled time has passed/);
  assert.match(summary("unchecked"), /Upload reported/);
  assert.match(summary("unavailable"), /Needs check.*could not open the public link/);
});

test("Card reasons stay visible when collapsed. Unknown results and YouTube holds are checks with no extra retries", () => {
  const { f, st, phone, video, page, summary } = outcomeCalendar();
  f.schedule.push(phone("fail", "failed", { note: "The phone did not return the Photos count needed to select the video. Stopped before Share." }),
    phone("uncertain", "failed", { verified: "unknown" }), phone("miss", "not_visible"),
    phone("warm", "failed", { kind: "warm", note: "A privacy choice is needed." }));
  f.youtube.rows.push(video("hold", "scheduled", { by: "Mac Mini", review: true, text: "Review required · Channel mismatch" }),
    video("wait", "scheduled", { text: "Waiting for a phone: add this channel to a phone in Accounts", hold: "phone" }, { after: [{ platform: "tiktok", status: "failed" }] }));
  const html = page();
  assert.match(summary("fail"), />Failed<\/strong><span class="cs-why">The phone did not return the Photos count/);
  assert.equal(html.split("Photos count").length, 2, "reason appears once in the entire card");
  assert.match(summary("hold"), /Needs check.*cs-why">Channel mismatch/);
  assert.match(summary("wait"), /Needs a phone/, "26 Dec 2026: its channel isn't on a phone yet");
  assert.match(summary("uncertain"), /Needs check.*profile check/);
  assert.match(summary("miss"), /Needs check/);
  assert.match(html, /1 failed post · 1 failed warm-up · 3 posts to verify/);
  assert.match(html, /data-fmretry="uncertain" data-needscheck="1"/);
  assert.match(html, /data-fmretry="miss" data-needscheck="1"/);
  assert.doesNotMatch(html, /data-fmretry="(?:hold|wait)"/);
  st.csFocus = "tasks";
  assert.match(summary("warm"), /A privacy choice is needed/);
  st.fsTab = "failed";
  const list = page("list");
  assert.match(list, /Issues <i>5/);
  assert.match(list, /Photos count/);
  assert.match(list, /Channel mismatch/);
  f.youtube.rows[1].yt.release = f.now;
  assert.doesNotMatch(page("list"), /linked TikTok post failed/);
});

test("A missing note uses only current exact activity, escapes text and withholds private diagnostics", () => {
  const { f, at, phone, video, summary } = outcomeCalendar();
  f.schedule.push(phone("job", "failed", { ranAt: at + 1000 }));
  const event = { at: at + 3000, status: "failed", kind: "post", item: "job", account: "tiktok:demo", text: "Wrong attempt" };
  f.activity.push({ ...event, item: "other" }, { ...event, account: "tiktok:other" }, { ...event, kind: "story" }, { ...event, at });
  assert.match(summary("job"), /No reason recorded/);
  f.activity.unshift({ ...event, text: "Missing <media> & audio" });
  assert.match(summary("job"), /Missing &lt;media&gt; &amp; audio/);
  f.activity.unshift({ ...event, at: at + 4000, status: "partial" });
  assert.match(summary("job"), /No reason recorded/);
  f.schedule[0].note = "Check https://example.invalid/path and person@example.invalid";
  assert.doesNotMatch(summary("job"), /example.invalid/);
  f.youtube.rows.push(video("failed", "failed", { text: "Laura couldn't upload it" }),
    video("private", "failed", { text: "Authorization: test-only" }), video("missing", "posted", {}));
  // 19 Dec 2026: retired attribution alone is not a failure reason. Preserve useful details and the duplicate guard.
  assert.match(summary("failed"), /No reason recorded.*original YouTube video ID.*Do not upload again/);
  f.youtube.rows.push(video("reason","failed",{text:"Laura couldn't upload it: Sound dropped"}));
  assert.match(summary("reason"),/Sound dropped/);
  assert.doesNotMatch(summary("failed")+summary("reason"),/Laura|Studio|Grok/);
  assert.doesNotMatch(summary("private"), /Authorization|test-only/);
  assert.match(summary("missing"), /Needs check/);
});
