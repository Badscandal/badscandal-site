// 19 Dec 2026: A historic access row cannot prove a current API pairing. Keep real people, all actions and the lost-access alert.
/* HQ › Accounts v2 on the page (8 Dec 2026, js/hq-edits.js). Luke: "let's get rid of the groups thing that's
   confusing ... literally make it like Pamba and somehow integrate our content system". What it pins:
   - the list: ONE row per social account (TikTok, Instagram, YouTube), with its status, who or which phone runs it and
     what happens next; problems first; an account switched off on the farm is not listed; the word "group" is never said;
   - who runs what: the iPhone farm for TikTok and Instagram, Laura for YouTube, by hand otherwise; @badscandal is never
     offered the farm;
   - an account's page: Overview · Schedule · Activity · Settings for a farm account, Overview · Settings for the others;
     Settings has What it posts, Posts the same videos as (only accounts with a free place on that app), Remove (asks first);
   - Add an account: the app, the handle, same videos as, what it posts; the note under it fits the app;
   - Home: what needs you (each line goes where it is fixed), what is coming up, the accounts;
   - the Library card: Schedule is the one button when a phone runs the accounts, Take it and download when none does;
     coming from an account's Post button its accounts are already picked;
   - the bar: Home · Accounts · Schedule · Phones; phone layout rules.
   Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
function edits(mode = "accounts", desk = null) {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQWorkspace: { current: () => "farm", mode: () => mode, select() {}, data: () => (desk ? { workspace: "farm", accounts: desk } : null), botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-report.js"), ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  return win.HQEdits;
}
const NOW = Date.now(), H1 = 3600000;
const PH = "00000000-MADEUP0000000";
const PAGES = () => [
  { id: "pgmadeup0001", name: "An old group name", family: "movie", styles: ["movie"], tiktok: "made_up_edits", instagram: "made_up_fans", youtube: "made_up_shorts", runBy: "", freq: { youtube: 2 }, warming: [], retired: false,
    access: { tiktok: { state: "waiting" }, instagram: { state: "waiting" }, youtube: { state: "ok", by: "Laura", at: NOW - H1 } } },
  { id: "pgmadeup0002", name: "Another old name", family: "stock", styles: ["stock", "anime"], tiktok: "badscandal", instagram: "", youtube: "made_up_power", runBy: "Lilian", freq: {}, warming: [], retired: false,
    access: { youtube: { state: "lost", by: "Laura", note: "signed out" } } },
  { id: "pgmadeup0003", name: "Gone", family: "movie", styles: ["movie"], tiktok: "made_up_gone", instagram: "", youtube: "", retired: true },
];
const acc = (id, o = {}) => ({ ...F.sample(NOW).accounts[0], id, platform: id.split(":")[0], handle: id.split(":")[1], label: F.accLabel(id), page: "pgmadeup0001", phone: PH, enabled: true, paused: false, trackOnly: false,
  autoPaused: false, needs: "", status: "posting", warmDay: 7, warmDaysNeeded: 7, postDay: 2, nextSession: NOW + 3 * H1, scheduled: 0, posted: 2, followers: 1500, ...o });
const FARM = (o = {}) => ({ now: NOW, timezone: "Europe/Dublin", online: true, lastSync: NOW - 30000, needs: [], daily: null, counts: { scheduled: 1 },
  phones: [{ udid: PH, name: "Farm 1", model: "iPhone 12", online: true }],
  accounts: [acc("tiktok:made_up_edits", { status: "warming", warmDay: 3, postDay: 0, posted: 0, nextSession: NOW + 2 * H1 }), acc("instagram:made_up_fans"),
    acc("tiktok:made_up_off", { enabled: false, page: null })],
  schedule: [{ id: "s1", account: "instagram:made_up_fans", platform: "instagram", kind: "post", status: "scheduled", at: NOW + H1, day: F.dayOf(NOW + H1, "Europe/Dublin"), hq: true, caption: "x" }], ...o });
const byId = (rows, id) => rows.find((r) => r.id === id);

test("the list: one row per social account, who runs it, its status and what happens next; never the word group", () => {
  const H = edits(); H.state().farm = FARM(); /* 23 Dec 2026: the row reads its iPhone's name from the farm */
  const rows = H.accountRows(PAGES(), FARM(), null, [{ id: "d1", platform: "TikTok", handle: "@Made_Up_Tracked", owner: "Nova", status: "active" }, { id: "d2", platform: "Instagram", handle: "made_up_fans", status: "active" }]);
  assert.deepEqual([...rows.map((r) => r.id)].sort(), ["instagram:made_up_fans", "tiktok:badscandal", "tiktok:made_up_edits", "tiktok:made_up_tracked", "youtube:made_up_power", "youtube:made_up_shorts"],
    "every live handle once; the retired record's handle and the account switched off on the farm are not listed; a tracked account already listed isn't listed twice");
  assert.ok(rows.findIndex((r) => r.tone === "warn") < rows.findIndex((r) => r.tone === "ok"), "what needs you comes first");
  const tt = byId(rows, "tiktok:made_up_edits");
  assert.equal(tt.pill, "Warming up · day 3 of 7");
  assert.equal(tt.runner, "iPhone farm · Farm 1");
  assert.deepEqual(tt.next && tt.next.word, "Warm-up");
  assert.deepEqual([...tt.sameAs.map((m) => m.id)], ["instagram:made_up_fans", "youtube:made_up_shorts"]);
  const ig = byId(rows, "instagram:made_up_fans");
  assert.equal(ig.tone, "ok");
  assert.deepEqual([ig.next.word, ig.next.at], ["Post", NOW + H1], "its next post is sooner than its next scroll session");
  assert.equal(ig.canSchedule, true);
  const yt = byId(rows, "youtube:made_up_shorts");
  /* 26 Dec 2026: no YouTube API; a channel not on a phone is added to one, never "connected" or "checked" */
  assert.deepEqual([yt.runner, yt.pill, yt.tone], ["YouTube", "Add to a phone", "warn"]);
  assert.equal(yt.farm, null, "not on a phone yet");
  const lost = byId(rows, "youtube:made_up_power");
  assert.deepEqual([lost.tone, lost.pill], ["warn", "Add to a phone"], "the old browser access doesn't matter any more");
  assert.match(lost.needs, /Add this channel to a phone/);
  const main = byId(rows, "tiktok:badscandal");
  assert.deepEqual([main.pill, main.neverFarm, main.runner], ["Posted by hand", true, "Lilian"]);
  assert.match(main.line, /never on the iPhone farm/);
  const tr = byId(rows, "tiktok:made_up_tracked");
  assert.deepEqual([tr.tracked, tr.pill, tr.runner], [true, "Tracked by hand", "By hand"]);
  /* drawn */
  const html = rows.map(H.accRowHtml).join("");
  assert.equal((html.match(/<article class="acrow/g) || []).length, 6);
  assert.match(html, /data-fmacc="tiktok:made_up_edits" aria-label="Open Farm 1, @made_up_edits on TikTok"/);
  assert.match(html, /<i class="acapp pl-youtube">YouTube<\/i><b>@made_up_shorts<\/b>/);
  assert.match(html, /Posts Movie edits · same videos as @made_up_fans \(Instagram\) and @made_up_shorts \(YouTube\)/);
  assert.match(html, /Next: post (today|tomorrow) \d\d:\d\d/);
  /* 23 Dec 2026 (Farm tidy): the row is the button, named by its iPhone; Post a video is on the account's page */
  assert.match(html, /<i class="acapp pl-tiktok">TikTok<\/i><b>Farm 1<\/b><small class="achandle">@made_up_edits<\/small>/);
  assert.doesNotMatch(html, /data-acpost=|>Manage</);
  assert.doesNotMatch(html.split('data-fmacc="tiktok:made_up_tracked"')[1].split("</article>")[0], /data-acpost/, "a tracked account gets no videos from HQ");
  assert.doesNotMatch(html, /group|An old group name|Another old name/i, "the record's name is never shown");
});

test("the list page: a filter per app with its count, + Add account, the videos table, the records link; a farm account with no record still shows", () => {
  const H = edits(), st = H.state();
  st.setup = { pages: PAGES(), families: [{ key: "movie", label: "Movie edits" }, { key: "anime", label: "Anime Edits" }, { key: "stock", label: "Female power (English)" }], uploads: null };
  st.farm = FARM({ accounts: FARM().accounts.concat([acc("tiktok:made_up_loose", { page: null, phone: "" })]) });
  st.sub = "farm";
  const html = H.farmBodyHtml();
  assert.match(html, /data-alpl="all" aria-pressed="true">All · 6</);
  assert.match(html, /data-alpl="tiktok" aria-pressed="false">TikTok · 3</);
  assert.match(html, /data-alpl="youtube" aria-pressed="false">YouTube · 2</);
  assert.match(html, /data-acaddopen="1">\+ Add account</);
  assert.match(html, /data-fmacc="tiktok:made_up_loose"[\s\S]*?No phone yet[\s\S]*?What it posts isn&#39;t set yet/);
  assert.match(html, /aria-label="All videos"/);
  /* 8 Dec 2026 (Accounts v3): no link to the old Groups view (it is gone); Activity across every account instead */
  assert.doesNotMatch(html, /data-farea="pages"|Records kept by hand/);
  assert.match(html, /data-acview="activity">Activity</);
  assert.equal(H.accHead(), "6 accounts · 2 need you");
  st.alTab = "youtube";
  assert.equal((H.farmBodyHtml().match(/<article class="acrow/g) || []).length, 2);
  st.alTab = ""; st.farm = null; st.setup = null;
});

test("an account's page: tabs fit who runs it; Settings has what it posts, same videos as (free places only) and Remove, which asks first", () => {
  const H = edits(), st = H.state();
  st.setup = { pages: PAGES().concat([{ id: "pgmadeup0004", name: "x", family: "movie", styles: ["movie"], tiktok: "", instagram: "made_up_solo", youtube: "", retired: false }]), families: [], uploads: null };
  st.farm = FARM();
  /* YouTube: Laura's, no farm tabs, no phone buttons */
  st.facc = "youtube:made_up_shorts";
  const yt = H.accountPageHtml(null);
  assert.deepEqual([...yt.matchAll(/role="tab" aria-selected="(?:true|false)" data-actab="([a-z]+)"/g)].map((m) => m[1]), ["overview", "schedule", "activity", "settings"], "8 Dec 2026: Laura's schedule and activity on her channel");
  assert.doesNotMatch(yt, /Laura|API connected/);
  assert.match(yt, /Add this channel to a phone\. Its Shorts wait until then; TikTok and Instagram post as usual\./);
  assert.doesNotMatch(yt, /Pair the channel|Connect YouTube|Check (YouTube|API) access|Studio/);
  assert.match(yt, /href="https:\/\/www\.youtube\.com\/@made_up_shorts"/);
  assert.match(yt, /data-acpost="youtube:made_up_shorts">Post a video/);
  assert.doesNotMatch(yt, /data-fmpanel|Edit profile|data-acfarm/);
  st.acTab = "settings";
  const ys = H.accountPageHtml(null);
  assert.match(ys, /data-acsetform="youtube:made_up_shorts"/);
  assert.match(ys, /data-acsetpost="movie" checked/);
  assert.doesNotMatch(ys, /data-acsetpost="stock" checked/);
  assert.match(ys, /@made_up_edits \(TikTok\) and @made_up_fans \(Instagram\) post the same videos, so this changes there too/);
  assert.match(ys, /<option value="">Nobody: it gets its own videos<\/option><option value="tiktok:made_up_edits" selected>@made_up_edits \(TikTok\) and @made_up_fans \(Instagram\)<\/option><option value="instagram:made_up_solo">@made_up_solo \(Instagram\)<\/option>/,
    "the accounts it shares with now, then only sets with no YouTube yet (the other YouTube's set is not offered)");
  assert.doesNotMatch(ys, /data-acset="perDay"/, "8 Dec 2026: no Videos a day for YouTube any more");
  assert.match(ys, /Add this channel to a phone: its Shorts wait until then, then post after TikTok\./);
  assert.match(ys, /data-acrm="youtube:made_up_shorts">Remove this account/);
  st.acRm = "youtube:made_up_shorts";
  assert.match(H.accountPageHtml(null), /Remove @made_up_shorts from HQ\? Its old posts and numbers stay\. Nothing is deleted on YouTube\.[\s\S]*data-acrmyes="youtube:made_up_shorts"[\s\S]*data-acrmno="1">Keep it/);
  st.acRm = "";
  /* a main account: by hand, never offered the farm */
  st.facc = "tiktok:badscandal"; st.acTab = "overview";
  const main = H.accountPageHtml(null);
  assert.match(main, /Posted by hand/);
  assert.doesNotMatch(main, /data-acfarm="on"/, "@badscandal is never put on the farm");
  /* a by-hand account that may go on the farm */
  st.setup.pages.push({ id: "pgmadeup0005", name: "y", family: "movie", styles: ["movie"], tiktok: "made_up_byhand", instagram: "", youtube: "", retired: false });
  st.facc = "tiktok:made_up_byhand";
  assert.match(H.accountPageHtml(null), /data-acfarm="on">Put it on the iPhone farm/);
  /* a farm account: all four tabs, the phone's three buttons, and its farm settings under Videos */
  st.facc = "tiktok:made_up_edits";
  const d = { now: NOW, account: st.farm.accounts[0], schedule: [], activity: [], posts: [], profile: null, follow: null };
  const ov = H.accountPageHtml(d);
  assert.deepEqual([...ov.matchAll(/role="tab" aria-selected="(?:true|false)" data-actab="([a-z]+)"/g)].map((m) => m[1]), ["overview", "schedule", "activity", "settings"]);
  assert.match(ov, /What happens next<\/h2><p><b>Warm-up (today|tomorrow) \d\d:\d\d<\/b>/);
  assert.match(ov, /Warm-up day 3 of 7 · posting starts after it<\/p><div class="acbar" role="img" aria-label="Warm-up day 3 of 7"><i style="width:43%">/);
  assert.match(ov, /data-fmpanel="profile"[^>]*>Edit profile/);
  st.acTab = "settings";
  const fs = H.accountPageHtml(d);
  assert.ok(fs.indexOf('data-acsetform="tiktok:made_up_edits"') < fs.indexOf("Warming and posting"), "Videos first, then the farm's settings");
  assert.doesNotMatch(fs.split("Warming and posting")[0], /data-acset="perDay"/, "a farm account's pace is the farm's own setting");
  assert.match(fs, /data-acfarm="off">Take it off the farm/);
  assert.doesNotMatch(ov + fs + ys + main, /account group|An old group name/);
  st.acTab = ""; st.facc = ""; st.farm = null; st.setup = null;
});

test("Add an account: app, handle, same videos as, what it posts; the note fits the app", () => {
  const H = edits(), st = H.state();
  st.setup = { pages: PAGES(), families: [{ key: "movie", label: "Movie edits" }, { key: "stock", label: "Female power (English)" }], uploads: null };
  st.farm = FARM();
  st.addAcc = { platform: "instagram", handle: "", posts: [], sameAs: "", farm: true };
  const ig = H.addAccHtml();
  assert.deepEqual([...ig.matchAll(/data-acaddpl="([a-z]+)"/g)].map((m) => m[1]), ["tiktok", "instagram", "youtube"]);
  assert.match(ig, /data-acadd="sameAs"><option value="">Nobody: it gets its own videos<\/option><option value="tiktok:badscandal">@badscandal \(TikTok\) \+ @made_up_power \(YouTube\)<\/option><\/select>/, "only the set with no Instagram yet");
  assert.match(ig, /data-acaddpost="movie"/);
  assert.match(ig, /data-acadd="farm" checked[\s\S]*Run it on the iPhone farm[\s\S]*warms up for 7 days, then posts once a week/);
  st.addAcc = { platform: "instagram", handle: "", posts: [], sameAs: "tiktok:badscandal", farm: true };
  const joined = H.addAccHtml();
  assert.match(joined, /It posts what @badscandal \(TikTok\) posts: Female power \(English\)/);
  assert.doesNotMatch(joined, /data-acaddpost=/, "it posts what they post: nothing to tick");
  st.addAcc = { platform: "youtube", handle: "", posts: [], sameAs: "", perDay: 0 };
  const yt = H.addAccHtml();
  assert.match(yt, /Add the YouTube channel to a phone in Accounts: its Shorts wait until then, after TikTok\./);
  assert.doesNotMatch(yt, /YouTube API|Connect the channel/);
  assert.doesNotMatch(yt, /data-acadd="perDay"/, "8 Dec 2026: no Videos a day, YouTube follows the farm");
  assert.doesNotMatch(yt, /data-acadd="farm"/);
  st.addAcc = { platform: "tiktok", handle: "@BadScandalFanEdits", posts: [], sameAs: "" };
  const never = H.addAccHtml();
  assert.match(never, /@badscandalfanedits is a main account: it is never put on the iPhone farm/);
  assert.doesNotMatch(never, /data-acadd="farm"/);
  st.addAcc = { platform: "tiktok", handle: "x", posts: [], sameAs: "", err: "Tick what it posts.", busy: true };
  assert.match(H.addAccHtml(), /role="alert">Tick what it posts\.<[\s\S]*class="edok" disabled>Adding…/);
  /* the list keeps showing under the open form, without the Add button twice */
  st.sub = "farm";
  const page = H.farmBodyHtml();
  assert.match(page, /data-acaddform="1"/);
  assert.doesNotMatch(page, /data-acaddopen=/);
  st.addAcc = null; st.farm = null; st.setup = null;
});

test("Home: what needs you goes where it is fixed; coming up; the accounts; nothing to do is said plainly", () => {
  const H = edits(), st = H.state();
  st.setup = { pages: PAGES(), families: [], uploads: null };
  st.farm = FARM({ needs: [], accounts: [acc("tiktok:made_up_edits", { status: "signed_out", autoPaused: true, needs: "Signed out on the phone: sign it in again. Posting is paused until then." }), acc("instagram:made_up_fans", { scheduled: 1 })],
    schedule: FARM().schedule.concat([{ id: "s2", account: "instagram:made_up_fans", platform: "instagram", kind: "post", status: "failed", at: NOW - H1, day: F.dayOf(NOW - H1, "Europe/Dublin"), hq: true },
      { id: "s3", account: "tiktok:made_up_edits", platform: "tiktok", kind: "warm", status: "scheduled", at: NOW + 2 * H1 }]) });
  st.review = [{ id: "r1" }, { id: "r2" }];
  st.posts = { items: [{ id: "e1", group: "movie", family: "movie" }], banks: [{ id: "movie", name: "Movie edits", threshold: 5 }], pages: [], taken: [], shortages: [] };
  const needs = H.homeNeeds();
  const texts = needs.map((n) => n.tone + " " + n.text);
  assert.match(texts[0], /^bad /, "what is broken comes first");
  assert.ok(texts.some((t) => /^bad Farm 1 · TikTok \(@made_up_edits\): Signed out on the phone/.test(t)));
  assert.ok(texts.some((t) => /^warn @made_up_power \(YouTube\): Add this channel to a phone/.test(t)), "26 Dec 2026: a channel not on a phone");
  assert.ok(texts.some((t) => /^bad A post on Farm 1 · Instagram \(@made_up_fans\) failed/.test(t)));
  assert.ok(!texts.some((t) => /to review\.$/.test(t)), "Farm only: no Review line");
  assert.ok(!texts.some((t) => /is running low/.test(t)), "Farm only: the stored Library never runs low");
  assert.ok(!texts.some((t) => /made_up_fans \(Instagram\) has nothing scheduled/.test(t)), "it has a post scheduled");
  const go = (re) => needs.find((n) => re.test(n.text)).go;
  assert.equal(go(/Signed out/), 'data-fmacc="tiktok:made_up_edits"');
  assert.equal(go(/failed/), 'data-farea="sched" data-hmtab="failed"');
  const html = H.homeHtml();
  assert.match(html, /id="fmHomeBody"/);
  assert.match(html, new RegExp("Needs you · " + needs.length + "<"));
  assert.doesNotMatch(html, /ready in the Library|to review|Make more|data-farea="(post|review|make)"/, "Farm only: Home sends no one to Content");
  assert.match(html, /Coming up<\/h2><ol class="hmup"><li class="g-scheduled"><i><\/i><time>(today|tomorrow) \d\d:\d\d<\/time><span><b>Post<\/b> Farm 1 · Instagram \(@made_up_fans\)/);
  assert.match(html, /<b>Warming<\/b> Farm 1 · TikTok \(@made_up_edits\)/);
  assert.doesNotMatch(html, /class="hmacc"/, "23 Dec 2026: the accounts are listed once, in Accounts");
  assert.match(html, /This week[\s\S]+Views gained<strong>/);
  assert.doesNotMatch(html, /account group|An old group name/);
  /* an account that can post with nothing scheduled, and a video ready: said, and it opens the Library for it */
  st.farm.schedule = []; st.farm.accounts[1].scheduled = 0;
  const idle = H.homeNeeds().find((n) => /has nothing scheduled/.test(n.text));
  assert.deepEqual([idle.text, idle.go], ["Farm 1 · Instagram (@made_up_fans) has nothing scheduled.", 'data-acpost="instagram:made_up_fans"']);
  /* nothing at all */
  st.farm = FARM({ accounts: [], schedule: [] }); st.setup = { pages: [], families: [], uploads: null }; st.review = []; st.posts = { items: [], banks: [], pages: [], taken: [] };
  assert.equal(H.homeNeeds().length, 0);
  assert.match(H.homeHtml(), /Nothing needs you\./);
  assert.match(H.homeHtml(), /Nothing on the schedule\./);
  st.farm = null; st.setup = null; st.review = null; st.posts = null;
});

test("the Library card: Schedule when a phone runs the accounts, Take it and download when none does; an account's Post button picks its accounts", () => {
  const H = edits("content"), st = H.state();
  const pages = PAGES().concat([{ id: "pgmadeup0006", name: "z", family: "movie", styles: ["movie"], tiktok: "made_up_other", instagram: "", youtube: "", retired: false }]);
  st.posts = { items: [{ id: "edit-a", fileName: "a.mp4", size: 10, group: "movie", family: "movie", readyAt: NOW - H1 }], banks: [{ id: "movie", name: "Movie edits", threshold: 0 }], pages, taken: [] };
  st.farm = FARM();
  const it = st.posts.items[0];
  /* 8 Dec 2026 (Accounts v3): the card ticks the accounts themselves (it was: pick a set of accounts, then Schedule).
     The two a phone runs are ticked; Laura's YouTube is said; the set no phone runs is a quiet "by hand" choice. */
  const on = H.postActs(it);
  assert.match(on, /<p class="edfor">Post to<\/p><div class="actick" role="group" aria-label="Accounts">/);
  assert.match(on, /data-ptick="edit-a\|tiktok:made_up_edits" checked>[\s\S]*data-ptick="edit-a\|instagram:made_up_fans" checked>/, "TikTok first, then Instagram");
  assert.match(on, /<label class="fmfld fmwhen">When[\s\S]*<select class="fmao-day"><option value="">Next free time<\/option>/);
  assert.match(on, /class="edok edwide" data-fmauto="edit-a" data-label="Schedule to 2 accounts">Schedule to 2 accounts<\/button>/);
  assert.match(on, /YouTube \(@made_up_shorts\) isn&#39;t on a phone yet: its Short waits until you add the channel to a phone in Accounts\./);
  assert.match(on, /TikTok first, then Instagram/);
  assert.match(on, /class="fm-text edbyhand" data-ptake="edit-a">Or download it and post by hand/);
  assert.equal((on.match(/class="edok/g) || []).length, 1, "one main button");
  assert.doesNotMatch(on, /data-ppick=/, "no set of accounts to pick any more");
  assert.match(on, /data-phand="edit-a\|pgmadeup0006"><span>By hand for @made_up_other \(TikTok\)<\/span>/, "the accounts no phone runs: the download can be for them");
  /* no phone at all: download and post it yourself, as before */
  st.farm = FARM({ accounts: [] });
  st.pick["edit-a"] = "pgmadeup0006";
  const hand = H.postActs(it);
  assert.doesNotMatch(hand, /data-fmauto=/);
  assert.match(hand, /class="edok" data-ptake="edit-a">Take it and download[\s\S]*No phone runs these accounts yet/);
  st.farm = FARM();
  /* from an account's Post button: its accounts are ticked on every card, and said at the top */
  st.pick = {}; st.postFor = "pgmadeup0001";
  assert.equal(H.pageFor(st.posts, it), "pgmadeup0001");
  const lib = H.readyHtml();
  assert.match(lib, /Picking a video for <b>@made_up_edits \(TikTok\) · @made_up_fans \(Instagram\) · @made_up_shorts \(YouTube\)<\/b> <button type="button" class="fm-text" data-acforx="1">Clear/);
  assert.match(lib, /Pick a video, tick the accounts, tap Schedule\./);
  assert.match(lib, /data-fmauto="edit-a" data-label="Schedule to 2 accounts"/);
  assert.doesNotMatch(lib, /account group|An old group name/);
  /* nobody posts this kind yet: add an account */
  st.posts.pages = []; st.postFor = "";
  assert.match(H.postActs(it), /No account posts [^<]+ yet\.<\/p><button type="button" class="copybtn edwide" data-farea="farm" data-acaddnew="1">Add an account for /);
  st.posts = null; st.farm = null;
});

test("the schedule can be cut to one account; the bar and the phone layout", () => {
  const H = edits(), st = H.state();
  st.farm = FARM({ schedule: FARM().schedule.concat([{ id: "s9", account: "tiktok:made_up_edits", platform: "tiktok", kind: "warm", status: "scheduled", at: NOW + 2 * H1, day: F.dayOf(NOW + 2 * H1, "Europe/Dublin") }]) });
  st.sub = "sched";
  const week = H.schedHtml(st.farm);
  assert.match(week, /aria-selected="true" data-fmsview="week"/);
  assert.equal((week.match(/data-csday=/g)||[]).length, 7);
  st.fsView = "list";
  const all = H.schedHtml(st.farm);
  assert.match(all, /<select data-fsacc="1"><option value="">All accounts<\/option><option value="tiktok:made_up_edits">@made_up_edits \(TikTok\)<\/option>/);
  assert.match(all, /Scheduled <i>2<\/i>/);
  st.fsAcc = "instagram:made_up_fans";
  const one = H.schedHtml(st.farm);
  assert.match(one, /<option value="instagram:made_up_fans" selected>/);
  assert.match(one, /Scheduled <i>1<\/i>/);
  st.fsAcc = "tiktok:not_there";
  assert.match(H.schedHtml(st.farm), /Scheduled <i>2<\/i>/, "an account that left shows everything again");
  st.fsAcc = ""; st.farm = null;
  /* areas and the bar */
  assert.ok(H.isAccArea("home") && H.isAccArea("farm") && H.isAccArea("sched") && H.isAccArea("phones") && !H.isAccArea("post"));
  const html = read("hq.html");
  const bar = html.slice(html.indexOf('id="farmNav"'), html.indexOf("</nav>", html.indexOf('id="farmNav"')));
  assert.deepEqual([...bar.matchAll(/data-farea="([a-z]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g)].map((m) => m[1] + ":" + m[2]),
    /* 15 Dec 2026: same destination and key, now labelled Calendar in all navigation. */
    ["review:Review", "post:Library", "make:Make", "home:Home", "farm:Accounts", "sched:Calendar", "phones:Phones"]);
  assert.match(bar, /id="fmHomeDot"/);
  /* phone layout: the rows stack, the buttons fill the row, targets stay 44 px */
  assert.match(html, /@media\(max-width:820px\)\{[\s\S]*?\.acrow\{flex-direction:column[\s\S]*?\.hmtop,\.hmgrid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(html, /\.acacts \.copybtn\{min-height:44px/);
  assert.match(html, /\.hmneed\{[^}]*min-height:48px/);
  assert.match(html, /\.hmacc\{[^}]*min-height:44px/);
  const css = html.slice(html.indexOf("/* 8 Dec 2026 (Accounts v2;"), html.indexOf(".fmphones .fmph{"));
  for (const m of css.matchAll(/font(?:-size)?:[^;}]*?(\d+)px/g)) assert.ok(Number(m[1]) >= 13, "nothing under 13 px: " + m[0]);
});
