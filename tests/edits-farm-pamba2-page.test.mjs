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
  assert.match(f, /at most one account a day/);
  assert.match(f, /@another_editor\n@third_page/, "the waiting ones, ready to edit");
  assert.match(f, /@sample_creator<\/b> <span class="fmpill s-ok">Followed/);
  assert.match(f, /@gone_page<\/b> <span class="fmpill s-bad">Failed[\s\S]*That account doesn&#39;t exist\./);
  const t = F.sampleAccount(NOW, TT);
  assert.match(H.followHtml(t), /from warm-up day 8 \(from \w{3} \d+ \w{3}\)/);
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

test("Autopost options, the daily summary, all videos with a range and the outlier", () => {
  const H = edits(), st = H.state();
  const f = F.sample(NOW);
  st.farm = { ...f, accounts: f.accounts.map((a) => ({ ...a, page: "pg1" })) };
  /* 8 Dec 2026 (Accounts v3): autoBtn takes the accounts ticked on the card (it was the record's id); the button names how many */
  const ab = H.autoBtn({ id: "edit-a" }, ["tiktok:example_page", "instagram:example_page"]);
  assert.match(H.autoBtn({ id: "edit-a" }, ["tiktok:example_page"]), /data-fmauto="edit-a" data-label="Schedule">Schedule</);
  assert.match(H.autoBtn({ id: "edit-a" }, []), /data-fmauto="edit-a" data-label="Tick an account" disabled>Tick an account</);
  assert.match(ab, /<option value="now">Now: TikTok in 2 minutes, then Instagram<\/option>/);
  assert.match(ab, /class="fmao-day"[\s\S]*Next free time/); /* 8 Dec 2026 (Accounts v2): intended words; the button reads Schedule */
  assert.match(ab, /class="edok edwide" data-fmauto="edit-a" data-label="Schedule to 2 accounts">Schedule to 2 accounts</);
  assert.match(ab, /class="fmao-cover"/); assert.doesNotMatch(ab, /class="fmao-comment"/); assert.match(ab,/Automatic comments are disabled/);
  assert.match(ab, /Each app gets its own caption/);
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
  assert.match(html,/Open slots <b>2 TikTok<\/b> <b>2 Instagram/);
  assert.equal((html.match(/<small>Full<\/small>/g)||[]).length,2);
  assert.deepEqual(f.phones[0].accounts,["tiktok:a","tiktok:a","instagram:b"]);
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
  assert.match(page(),/Event 1/);assert.doesNotMatch(page(),/Event [02]/);
  st.csFocus="all";st.csPhone="a";
  assert.match(page(),/Event 0/);assert.match(page(),/Event 1/);assert.doesNotMatch(page(),/Event 2|data-csplat="youtube"/);
  assert.match(page(),/Clear phone filter/);
  st.csPhone="missing";
  assert.match(page(),/Event 2/);assert.equal(st.csPhone,"");
  assert.match(H.phonesListHtml(f),/data-csphonejump="a"/);
  assert.deepEqual(f.phones[0].accounts,["tiktok:a"]);
});

test("Linked destinations use the exact edit key across days and explain the Mac handoff",()=>{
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
  assert.match(page,/After TikTok/);
  assert.doesNotMatch(page,/Tue 15 Dec/);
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
