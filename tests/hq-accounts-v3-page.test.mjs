// 19 Dec 2026: Restore the weekly drill-down on refresh and preserve account and history controls without named bot assignments.
/* HQ › Accounts v3 on the page (8 Dec 2026, js/hq-edits.js). Luke: "literally make it like Pamba", no "groups"
   anywhere; then "in the going out section ... that is pure information", "warming sessions like Pamba" and "the
   activity section like pamba has is solid". What it pins:
   - the old Groups view is gone (no area, no link, no word "group" on any screen); what only it held moved: an account's
     health and the posts recorded by hand are on its page, an account HQ only keeps numbers for is "+ Add account ›
     Numbers only", and the numbers kept by hand, the team, How it's learning, your login and Start over are at the foot
     of Home;
   - Settings has Run by;
   - the Library card ticks the accounts (one per app), Schedule sends them in one press; a video can be uploaded;
   - schedule rows say Scheduled / Running now / Done / Failed with a countdown or "started N min ago";
   - Activity is one feed like Pamba's, per account and across every account, with what is running and what comes next.
   Going out (information only) is in tests/edits-banks-page.test.mjs. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const NOW = Date.now(), H1 = 3600000, MIN = 60000;
const PH = "00000000-MADEUP0000000";
function edits({ mode = "accounts", desk = null, sample = false, me = null, answer = null, fetchAnswer = null } = {}) {
  const m = {}, sent = [], fetched = [];
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me, postJSON: (url, body) => { sent.push({ url, body: JSON.parse(JSON.stringify(body)) }); return Promise.resolve(answer ? answer(url, body) : { s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => mode, select() {}, data: () => (desk ? { workspace: "farm", ...desk } : null), botCount: () => 0 } };
  const fetchStub = (url, o) => { fetched.push({ url, o }); return Promise.resolve(fetchAnswer ? fetchAnswer(url, o) : { ok: true, json: async () => ({ ok: true }) }); };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: fetchStub, crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state(), sent, fetched, mem: m };
}
const PAGES = () => [
  { id: "pgmadeup0001", name: "An old group name", family: "movie", styles: ["movie"], tiktok: "made_up_edits", instagram: "made_up_fans", youtube: "made_up_shorts", runBy: "Lilian", freq: { youtube: 2 }, warming: [], retired: false,
    access: { youtube: { state: "ok", by: "Laura", at: NOW - H1 } } },
  { id: "pgmadeup0002", name: "Another old name", family: "movie", styles: ["movie"], tiktok: "made_up_second", instagram: "", youtube: "", runBy: "", freq: {}, warming: [], retired: false },
  { id: "pgmadeup0003", name: "By hand", family: "movie", styles: ["movie"], tiktok: "", instagram: "made_up_hand", youtube: "", runBy: "", freq: {}, warming: [], retired: false },
];
const acc = (id, o = {}) => ({ ...F.sample(NOW).accounts[0], id, platform: id.split(":")[0], handle: id.split(":")[1], label: F.accLabel(id), page: "pgmadeup0001", phone: PH, enabled: true, paused: false, trackOnly: false,
  autoPaused: false, needs: "", status: "posting", warmDay: 7, warmDaysNeeded: 7, postDay: 2, nextSession: NOW + 3 * H1, scheduled: 0, posted: 2, followers: 1500, ...o });
const FARM = (o = {}) => ({ now: NOW, timezone: "Europe/Dublin", online: true, lastSync: NOW - 30000, needs: [], daily: null, counts: { scheduled: 1 }, activity: [],
  phones: [{ udid: PH, name: "Farm 1", model: "iPhone 12", online: true, busy: null }],
  accounts: [acc("tiktok:made_up_edits", { status: "warming", warmDay: 3, postDay: 0, posted: 0 }), acc("instagram:made_up_fans"), acc("tiktok:made_up_second", { page: "pgmadeup0002" })],
  schedule: [], ...o });
const DESK = () => ({ accounts: [{ id: "d1", platform: "TikTok", handle: "made_up_tracked", owner: "Nova", status: "active", niche: "covers", songs: ["A Made Up Song"], created: "2026-11-01" },
  { id: "d2", platform: "Instagram", handle: "made_up_fans", owner: "", status: "restricted" }],
  posts: [{ id: "p1", accountId: "d2", platform: "Instagram", date: "2026-12-01", song: "A Made Up Song", contentType: "clip", views: 1200, link: "https://example.com/p/1" }],
  numbers: { accounts: 2, posts: 1, views: 1200 }, rollups: { perAccount: { d2: { posts: 3, views: 4500 } }, viewsPerSong: [{ song: "A Made Up Song", views: 1200 }] }, team: [{ name: "Kevin", role: "checks TikTok" }] });
const text = (html) => html.replace(/<[^>]*>/g, " ");
const ITEM = () => ({ id: "edit-a", fileName: "a.mp4", size: 10, group: "movie", family: "movie", readyAt: NOW - H1, title: "A made-up video" });
const POSTS = () => ({ items: [ITEM()], banks: [{ id: "movie", name: "Movie edits", threshold: 0 }], groups: [{ key: "movie", label: "Movie edits" }, { key: "stock", label: "Female power (English)" }], pages: PAGES(), taken: [] });

test("the old Groups view is gone: no area, no link, an old saved place opens Home, and no screen says group", () => {
  const { H, st } = edits({ desk: DESK(), me: { name: "Luke", role: "admin", owner: true } });
  assert.deepEqual([...H.areas()], ["review", "post", "make", "home", "farm", "sched", "phones"]);
  assert.equal(H.isAccArea("pages"), false);
  assert.deepEqual([...H.placeOf("pages")], ["home", ""]);
  assert.deepEqual([...H.placeOf("setup")], ["home", ""]);
  H.setArea("pages");
  assert.equal(st.sub, "home");
  const js = read("js/hq-edits.js"), html = read("hq.html");
  assert.doesNotMatch(js, /function pagesHtml|function pagesListHtml|function pageFormHtml|function addFormHtml|function farmList|data-farea="pages"|New account group|Group for our edits|Save group|Remove this group/);
  assert.doesNotMatch(html, /fmPagesDot|data-farea="pages"/);
  /* every screen, drawn with data: the word is never on it (the stored record's own name neither) */
  st.setup = { pages: PAGES(), families: [{ key: "movie", label: "Movie edits" }, { key: "stock", label: "Female power (English)" }], uploads: null, posters: ["Luke", "Lilian"] };
  st.farm = FARM({ schedule: [{ id: "s1", account: "instagram:made_up_fans", platform: "instagram", kind: "post", status: "scheduled", at: NOW + H1, day: F.dayOf(NOW + H1, "Europe/Dublin"), hq: true, caption: "x", edit: "edit-b" }] });
  st.posts = { ...POSTS(), taken: Sample.samplePosts(NOW).taken.map((t) => ({ ...t, page: "pgmadeup0001" })) };
  st.track = Sample.sampleTracking(NOW); st.scores = Sample.sampleScores(); st.review = [];
  const screens = { home: H.homeHtml(), accounts: H.accountsListHtml(st.farm), add: (st.addAcc = { platform: "tiktok", handle: "", posts: [], sameAs: "", farm: true }, H.addAccHtml()), ready: H.readyHtml(), goingOut: H.waitingHtml(),
    posted: H.trackingHtml(st.track, true), schedule: H.schedHtml(st.farm), activity: H.activityAllHtml(st.farm) };
  st.addAcc = null;
  for (const id of ["tiktok:made_up_edits", "youtube:made_up_shorts", "instagram:made_up_hand", "tiktok:made_up_tracked"]) for (const tab of ["overview", "settings"]) {
    st.facc = id; st.acTab = tab;
    screens[id + "/" + tab] = H.accountPageHtml(/^tiktok:made_up_edits/.test(id) ? { now: NOW, account: st.farm.accounts[0], schedule: [], activity: [], posts: [], profile: null, follow: null } : null);
  }
  st.facc = "";
  for (const [k, v] of Object.entries(screens)) {
    assert.ok(v.length > 80, k + " is drawn");
    assert.doesNotMatch(text(v), /\bgroups?\b/i, k + " never says group");
    assert.doesNotMatch(text(v), /An old group name|Another old name/, k + " never shows a record's own name");
  }
});

test("Home's foot holds what the old view kept at its end: numbers kept by hand, the team, How it's learning, your login, Start over; the live part redraws alone", () => {
  const { H, st } = edits({ desk: DESK(), me: { name: "Luke", role: "admin", owner: true } });
  st.setup = { pages: PAGES(), families: [], uploads: null, posters: ["Luke", "Lilian"] };
  st.farm = FARM(); st.scores = Sample.sampleScores(); st.posts = POSTS(); st.review = [];
  const home = H.homeHtml();
  assert.match(home, /^<div class="fmfarm hmwrap" id="fmHomeBody">/);
  const live = H.homeLiveHtml(), more = H.homeMoreHtml();
  /* 23 Dec 2026 (Farm tidy): the same blocks, one tap from Home in Settings and records */
  assert.equal(home, '<div class="fmfarm hmwrap" id="fmHomeBody">' + live + '</div><p class="hmsetlink"><button type="button" class="fm-text" data-hmset="1">Settings and records ›</button></p>');
  st.homeSet = true;
  assert.ok(H.homeHtml().endsWith(more)); assert.match(H.homeHtml(), /data-hmset="">‹ Farm home</); assert.doesNotMatch(H.homeHtml(), /fmHomeBody/);
  st.homeSet = false;
  assert.doesNotMatch(live, /fmStartOver|fmFarmNums|fmLearn/, "what is typed or opened below is never redrawn with the live part");
  assert.match(read("js/hq-edits.js"), /var hm = \$\("fmHomeBody"\); if \(hm\) replaceHome\(hm\);/);
  /* numbers kept by hand, with views per song */
  assert.match(more, /<h2 class="t-lbl">Numbers kept by hand<\/h2><div id="fmFarmNums"><p class="fmbig">6 accounts · 1 post recorded · 1,200 views<\/p>/);
  assert.match(more, /Views per song<\/summary><ul class="edrows"><li><span>A Made Up Song<\/span><b>1,200 views<\/b>/);
  // Keep the real owners and their totals. No Grok names from saved records.
  assert.match(more, /Account owners · 2<\/summary>/);
  assert.match(more, /<b>Lilian<\/b><i>3 accounts<\/i>/);
  assert.doesNotMatch(more, /Nova|Kevin|Steve|Laura|checks TikTok/);
  /* How it's learning, the login, Start over (Luke's own login only) */
  assert.match(more, /id="edLearn"><details class="fold edlearn" id="fmLearn"><summary>How it's learning: /);
  assert.match(more, /Logged in as <b>Luke<\/b>[\s\S]*data-fmpeople="1">Who can log in to HQ<[\s\S]*data-fmlogout="1">Log out</);
  assert.match(more, /<summary>Start over<\/summary>[\s\S]*<b>Library › Ready<\/b> and <b>Library › Going out<\/b>[\s\S]*data-soyes="1" disabled>Delete everything waiting/);
  assert.doesNotMatch(edits({ desk: DESK(), me: { name: "Lilian", role: "admin" } }).H.homeMoreHtml(), /Start over/, "not on anyone else's login");
  /* Home's own links: upload, all activity; the "see how it's learning" link lands here */
  assert.match(live, /data-calupload="\d{4}-\d\d-\d\d">\+ New post</, "26 Dec 2026: Home uploads through New post");
  assert.match(live, /data-farea="farm" data-acview="activity">All activity ›</);
  /* 15 Dec 2026 (clarity round): Review's "see how it's learning" opens Insights where you are (data-ccinsopen) instead
     of jumping here; Home keeps the fold itself (checked above) and Make's Review results still lands on it */
  assert.match(read("js/hq-edits.js"), /class="fm-text fmlearnlink" data-ccinsopen="1">/);
  assert.match(read("js/hq-edits.js"), /data-cslearning"\)\) \{ state\.learnOpen = true; setArea\("home","","fmLearnSec"\); return; \}/);
});

test("an account's page holds its records kept by hand: health, recorded posts, + Record a post; a health set by hand turns it red and puts it on Home", () => {
  const { H, st } = edits({ desk: DESK() });
  st.setup = { pages: PAGES(), families: [{ key: "movie", label: "Movie edits" }], uploads: null, posters: ["Luke"] };
  st.farm = FARM(); st.posts = POSTS(); st.review = [];
  const rows = H.accountRows(PAGES(), st.farm, null, DESK().accounts);
  const ig = rows.find((r) => r.id === "instagram:made_up_fans");
  assert.deepEqual([ig.tone, ig.needs, ig.pill], ["bad", "Marked restricted by hand.", "Posting"], "the farm's own word stays on the pill; the row is red");
  assert.equal(rows[0].id, "instagram:made_up_fans", "problems first");
  assert.ok(H.homeNeeds().some((n) => n.tone === "bad" && /\(@made_up_fans\): Marked restricted by hand\./.test(n.text)));
  const rec = H.accRecordsHtml(ig);
  assert.match(rec, /<h2 class="t-lbl">Recorded by hand<\/h2><label class="fmhealth">Health<select data-achealth="instagram:made_up_fans">/);
  assert.match(rec, /<option>active<\/option><option>paused<\/option><option selected>restricted<\/option><option>banned<\/option>/);
  assert.match(rec, /Posts recorded by hand · 3 posts · 4,500 views/, "every post, from the server's totals");
  assert.match(rec, /<li><span>1 Dec · A Made Up Song · clip · <a class="fm-text" href="https:\/\/example\.com\/p\/1"[^>]*>Open ↗<\/a><\/span><b>1,200 views<\/b><\/li>/);
  assert.match(rec, /data-acrecpost="instagram:made_up_fans">\+ Record a post</);
  /* an account with no row kept by hand yet: the same box, saved as a new row */
  const tt = rows.find((r) => r.id === "tiktok:made_up_edits");
  assert.match(H.accRecordsHtml(tt), /<option selected>active<\/option>[\s\S]*None recorded by hand yet\. The videos HQ sent it are in Library › Posted and under Activity\./);
  /* the form opens in place and keeps what was typed through a redraw */
  st.rp = { id: ig.id, vals: { song: "A Made Up Song", views: "12" }, err: "Which of our songs did it use?" };
  const form = H.accRecordsHtml(ig);
  assert.match(form, /<form class="acrecform" data-acrecform="instagram:made_up_fans"[\s\S]*Record a post on @made_up_fans \(Instagram\)/);
  assert.match(form, /name="song" list="acRecSongs"[^>]*value="A Made Up Song"/); assert.match(form, /name="views"[^>]*value="12"/);
  assert.match(form, /role="alert">Which of our songs did it use\?/);
  for (const k of ["date", "contentType", "likes", "shares", "saves", "follows", "link"]) assert.match(form, new RegExp('name="' + k + '"'));
  st.rp = null;
  /* it is on the Overview of every account's page, except YouTube's (8 Dec 2026: Laura keeps that record) */
  st.facc = "instagram:made_up_hand"; st.acTab = "overview";
  assert.match(H.accountPageHtml(null), /id="acRec"/);
  st.facc = "youtube:made_up_shorts";
  assert.doesNotMatch(H.accountPageHtml(null), /id="acRec"|data-achealth|data-acrecpost/);
  /* an account HQ only keeps numbers for: its details, Give it videos, Stop tracking (asks first) */
  const tr = rows.find((r) => r.id === "tiktok:made_up_tracked");
  const card = H.accTrackedHtml(tr);
  assert.match(card, /<form class="wscard actrack" data-actrackform="tiktok:made_up_tracked"/);
  assert.match(card, /data-actr="niche" maxlength="80" value="covers"/); assert.match(card, /data-actr="songs" maxlength="200" value="A Made Up Song"/);
  // 19 Dec: obsolete names are absent even in the value attributes. Other edits keep the stored owner.
  assert.match(card, /data-actr="owner"[^>]*value=""/);
  assert.doesNotMatch(card,/Nova/);
  assert.match(read("js/hq-edits.js"),/if\(qv\("owner"\)!==displayOwner\(tk\.desk\.owner\)\)change\.owner=qv\("owner"\)/);
  assert.match(card, /data-acgive="tiktok:made_up_tracked">Give it videos from HQ</);
  assert.match(card, /data-acrm="tiktok:made_up_tracked">Stop tracking this account</);
  st.acRm = tr.id;
  assert.match(H.accTrackedHtml(tr), /Stop tracking @made_up_tracked\? Its recorded posts stay[\s\S]*data-actrackrmyes="tiktok:made_up_tracked">Stop tracking</);
  st.acRm = "";
  st.facc = tr.id;
  const page = H.accountPageHtml(null);
  assert.match(page, /data-actrackform=/); assert.doesNotMatch(page, /data-farea="pages"|Open its records/);
  /* the taps reach the desk's own actions (the routes are unchanged) */
  const js = read("js/hq-edits.js");
  assert.match(js, /action: "update_account", id: hr\.desk\.id, status: hv/); assert.match(js, /action: "add_account", platform: hr\.app, handle: hr\.handle/);
  assert.match(js, /action: "retire_account", id: tr0\.desk\.id, retired: true/); assert.match(js, /action: "update_account", id: tk\.desk\.id, niche: qv\("niche"\)/);
});

test("Settings has no Run by box (8 Dec 2026); + Add account has Numbers only", () => {
  const { H, st } = edits({ desk: DESK() });
  st.setup = { pages: PAGES(), families: [{ key: "movie", label: "Movie edits" }], uploads: null, posters: ["Luke", "Lilian"] };
  st.farm = FARM();
  const rows = H.accountRows(PAGES(), st.farm, null, DESK().accounts);
  const tt = rows.find((r) => r.id === "tiktok:made_up_edits"), solo = rows.find((r) => r.id === "tiktok:made_up_second");
  /* 8 Dec 2026 (Luke): "we can remove the run by part in there": Settings has no Run by box */
  assert.doesNotMatch(H.accVideoSetHtml(tt), /data-acset="runBy"|Run by/);
  assert.doesNotMatch(H.accVideoSetHtml(solo), /data-acset="runBy"/);
  st.acSet = null;
  const js = read("js/hq-edits.js");
  assert.match(js, /if \(v\.runBy != null && v\.runBy !== \(r\.runBy \|\| ""\)\) b\.runBy = v\.runBy;/, "sent only when it changed");
  /* the header says who runs it */
  st.facc = tt.id; st.acTab = "settings";
  assert.match(H.accountPageHtml({ now: NOW, account: st.farm.accounts[0], schedule: [], activity: [], posts: [] }), /iPhone farm · Farm 1 · run by Lilian/);
  st.facc = "";
  /* + Add account › Numbers only: nothing else to fill in */
  st.addAcc = { platform: "tiktok", handle: "made_up_new", posts: [], sameAs: "", farm: true, track: false };
  const full = H.addAccHtml();
  assert.match(full, /data-acadd="track"> <span><b>Numbers only<\/b><small class="dmeta">HQ keeps its numbers and health; it gets no videos\.<\/small>/);
  assert.match(full, /Posts the same videos as/); assert.match(full, /Run it on the iPhone farm/);
  st.addAcc.track = true;
  const only = H.addAccHtml();
  assert.match(only, /data-acadd="track" checked>/);
  assert.doesNotMatch(only, /Posts the same videos as|What it posts|Run it on the iPhone farm/);
  assert.match(only, /<button type="submit" class="edok">Add account</);
  st.addAcc = null;
});

test("the Library card ticks accounts: one per app, TikTok first; a second TikTok is a choice, never both; the button says how many", () => {
  const { H, st } = edits({ mode: "content" });
  st.posts = POSTS(); st.farm = FARM();
  const it = st.posts.items[0];
  const list = H.schedAccounts(it);
  assert.deepEqual(Array.from(list, (r) => r.id), ["tiktok:made_up_edits", "tiktok:made_up_second", "instagram:made_up_fans"], "the accounts a phone can post to, TikTok first");
  assert.deepEqual([...H.tickedFor(it, list)], ["instagram:made_up_fans"], "two TikToks and nothing picked: only the app with one account is ticked");
  const card = H.postActs(it);
  assert.match(card, /One TikTok and one Instagram per video: the apps spot a repeat\./);
  assert.match(card, /data-ptick="edit-a\|tiktok:made_up_edits"><span><i class="acapp pl-tiktok">TikTok<\/i><b>@made_up_edits<\/b><small class="dmeta">Warming up · day 3 of 7<\/small>/);
  assert.match(card, /data-ptick="edit-a\|instagram:made_up_fans" checked>/);
  assert.match(card, /data-fmauto="edit-a" data-label="Schedule">Schedule</);
  assert.match(card, /data-phand="edit-a\|pgmadeup0003"><span>By hand for @made_up_hand \(Instagram\)/);
  /* what the person ticked wins */
  st.tick = { "edit-a": ["tiktok:made_up_second", "instagram:made_up_fans", "tiktok:gone_since"] };
  assert.deepEqual([...H.tickedFor(it, list)], ["tiktok:made_up_second", "instagram:made_up_fans"]);
  const two = H.postActs(it);
  assert.match(two, /data-label="Schedule to 2 accounts">Schedule to 2 accounts</);
  assert.doesNotMatch(two, /isn&#39;t on a phone yet|Check the YouTube connection|The Mac posts it on YouTube|Laura posts it on YouTube/, "the TikTok ticked has no YouTube beside it");
  st.tick = { "edit-a": ["tiktok:made_up_edits"] };
  assert.match(H.postActs(it), /YouTube \(@made_up_shorts\) isn&#39;t on a phone yet: its Short waits until you add the channel to a phone in Accounts\./);
  st.tick = { "edit-a": [] };
  assert.match(H.postActs(it), /data-label="Tick an account" disabled>Tick an account</);
  assert.doesNotMatch(H.postActs(it), /isn&#39;t on a phone yet|Check the YouTube connection|The Mac posts it on YouTube|Laura posts it on YouTube/);
  /* 26 Dec 2026: an old Mac flag on the page changes nothing: no Mac, no "Select TikTok" */
  st.posts.pages[0].macShorts="public";
  st.tick={"edit-a":["instagram:made_up_fans"]};
  assert.doesNotMatch(H.postActs(it),/Select TikTok|The Mac posts it/);
  assert.match(H.postActs(it),/isn&#39;t on a phone yet/);
  delete st.posts.pages[0].macShorts;
  /* from an account's Post button: its accounts are the ones ticked */
  st.tick = {}; st.postFor = "pgmadeup0001";
  assert.deepEqual([...H.tickedFor(it, list)], ["tiktok:made_up_edits", "instagram:made_up_fans"]);
  st.postFor = "";
  /* an account that can't post now is not offered: signed out, paused, track only, switched off */
  st.farm = FARM({ accounts: [acc("tiktok:made_up_edits", { status: "signed_out", autoPaused: true }), acc("instagram:made_up_fans", { paused: true }), acc("tiktok:made_up_second", { page: "pgmadeup0002", trackOnly: true })] });
  assert.equal(H.schedAccounts(it).length, 0);
  assert.match(H.postActs(it), /Take it and download/);
  /* the taps: one per app, sent as accounts; now goes as now */
  const js = read("js/hq-edits.js");
  assert.match(js, /filter\(function \(x\) \{ return x !== acc && !\(t\.checked && x\.split\(":"\)\[0\] === tpl\); \}\)/, "ticking a second TikTok unticks the first");
  assert.match(js, /var ab = \{ name: eid, accounts: on0 \}/); assert.match(js, /if \(ad === "now"\) ab\.now = true; else if \(ad\) ab\.day = ad;/);
});

test("Upload a video: the form in Ready, what it refuses, and the upload itself in pieces (begin, each piece with its sha256, commit)", async () => {
  const { H, st } = edits({ mode: "content" });
  st.posts = POSTS(); st.overview = { songs: [{ slug: "touchme", title: "Touch Me" }] };
  // 19 Dec 2026: the same Ready form takes one or several files.
  assert.match(H.readyHtml(), /<div class="upbar"><button type="button" class="copybtn" data-upopen="1">\+ Upload videos<\/button><\/div>/);
  st.up = { kind: "stock", title: "A made-up <clip>", song: "touchme" };
  const form = H.uploadHtml();
  assert.match(form, /<form class="wscard upform" data-upform="1"/);
  assert.match(form, /<input type="file" data-upfile="1" accept="video\/mp4,video\/quicktime,\.mp4,\.mov,\.m4v" multiple>/);
  /* 11 Dec 2026 (upload category; intended change): "What is it?" is required with nothing picked first ("Choose a
     category"), and Female power (English) · her photos & videos is a fourth choice */
  assert.match(form, /What is it\? <small class="dmeta">required<\/small><select data-up="kind" required aria-required="true"><option value="">Choose a category<\/option><option value="movie">Movie edits<\/option><option value="anime">Anime Edits<\/option><option value="stock" selected>Female power \(English\)<\/option><option value="stock-hers">Female power \(English\) · her photos &amp; videos<\/option><\/select>/); /* 19 Dec 2026: Female power (Brazil) is gone */
  assert.match(form, /data-up="title" maxlength="80" value="A made-up &lt;clip&gt;"/);
  assert.match(form, /<option value="">No song<\/option><option value="touchme" selected>Touch Me<\/option>/);
  assert.match(form, /Your upload goes straight to Ready\. You decide when to schedule it\./);
  assert.equal(await H.sendUpload(), false);
  assert.equal(st.up.err, "Choose the video first.");
  st.upFile = { name: "notes.pdf", type: "application/pdf", size: 10 };
  await H.sendUpload(); assert.equal(st.up.err, "That isn't a video HQ can take: MP4 or MOV.");
  st.upFile = { name: "big.mp4", type: "video/mp4", size: 201 * 1024 * 1024 };
  await H.sendUpload(); assert.equal(st.up.err, "That video is too big: up to 200 MB.");
  /* the sample sends nothing */
  const s = edits({ mode: "content", sample: true });
  s.st.posts = POSTS(); s.st.up = { kind: "movie" }; s.st.upFile = { name: "a.mp4", type: "video/mp4", size: 10 };
  assert.equal(await s.H.sendUpload(), false);
  assert.deepEqual([s.st.up.err, s.sent.length, s.fetched.length], ["Sample: nothing is saved.", 0, 0]);
  /* a real one: 5 bytes in pieces of 2 (the server says the size), the first piece already there */
  const bytes = new Uint8Array([1, 2, 3, 4, 5]);
  const answer = (url) => (/upload\/begin/.test(url) ? { s: 200, j: { ok: true, name: "upmadeup0001", chunk: 2, chunks: 3, have: [0] } } : { s: 200, j: { ok: true, state: "ready", name: "upmadeup0001" } });
  const up = edits({ mode: "content", answer });
  up.st.posts = POSTS(); up.st.up = { kind: "movie", title: "Mine", song: "" };
  up.st.upFile = { name: "clip.MOV", type: "", size: 5, arrayBuffer: async () => bytes.buffer };
  assert.equal(await up.H.sendUpload(), true);
  const hex = async (b) => Buffer.from(await webcrypto.subtle.digest("SHA-256", b)).toString("hex");
  assert.deepEqual(up.sent[0], { url: "/api/edits/posts/upload/begin", body: { size: 5, sha256: await hex(bytes), kind: "movie", title: "Mine", song: "", type: "video/quicktime" } });
  const pieces = up.fetched.filter((x) => /upload\/chunk/.test(x.url));
  assert.deepEqual(pieces.map((x) => x.url), ["/api/edits/posts/upload/chunk?name=upmadeup0001&i=1", "/api/edits/posts/upload/chunk?name=upmadeup0001&i=2"], "the piece HQ already has is not sent again");
  assert.deepEqual([pieces[0].o.method, pieces[0].o.headers["x-chunk-sha256"], pieces[1].o.headers["x-chunk-sha256"]], ["POST", await hex(bytes.slice(2, 4)), await hex(bytes.slice(4, 5))]);
  assert.deepEqual(up.sent[1], { url: "/api/edits/posts/upload/commit", body: { name: "upmadeup0001" } });
  assert.deepEqual([up.st.up, up.st.upFile, up.st.bank], [null, null, "movie"]);
  assert.equal(up.st.upOk, "✓ Uploaded. It is in Ready under Movie edits. Select accounts and choose Schedule.");
  /* 15 Dec 2026 (clarity round 4): "already in the Library" is the end of the job, not an error. It is what HQ answers
     when an earlier upload of this exact video finished (even if its last answer never reached the page), so the form
     closes, nothing is sent again and the message says so. It used to keep the form open under "Try again". */
  const had = edits({ mode: "content", answer: () => ({ s: 409, j: { error: "That video is already in the Library.", code: "exists" } }) });
  had.st.posts = POSTS(); had.st.up = { kind: "movie" }; had.st.upFile = { name: "a.mp4", type: "video/mp4", size: 5, arrayBuffer: async () => bytes.buffer };
  assert.equal(await had.H.sendUpload(), true);
  assert.deepEqual([had.st.up, had.st.upFile], [null, null]);
  assert.equal(had.st.upOk, "✓ This video is already in the Library: nothing was added twice. Look for it in Ready or Going out.");
  assert.deepEqual(had.sent.map((x) => x.url), ["/api/edits/posts/upload/begin"], "no piece and no second save is sent");
  /* any other refusal says the server's sentence and keeps the form */
  const no = edits({ mode: "content", answer: () => ({ s: 409, j: { error: "The Library has changed. Check Ready before trying again.", code: "changed" } }) });
  no.st.posts = POSTS(); no.st.up = { kind: "movie" }; no.st.upFile = { name: "a.mp4", type: "video/mp4", size: 5, arrayBuffer: async () => bytes.buffer };
  assert.equal(await no.H.sendUpload(), false);
  assert.deepEqual([no.st.up.err, no.st.up.busy], ["The Library has changed. Check Ready before trying again.", false]);
});

test("the schedule says where each thing stands: Scheduled with a countdown, Running now with when it started, Done, Failed; the words tick on screen", () => {
  const { H, st } = edits();
  assert.equal(H.inWord(NOW + 135 * MIN, NOW), "in 2 h 15 min");
  assert.equal(H.inWord(NOW + 3 * H1, NOW), "in 3 h");
  assert.equal(H.inWord(NOW + 12 * MIN, NOW), "in 12 min");
  assert.equal(H.inWord(NOW + 26 * H1, NOW), "in 1 d 2 h");
  assert.equal(H.inWord(NOW - MIN, NOW), "any moment now");
  assert.equal(H.sinceWord(NOW - 12 * MIN, NOW), "started 12 min ago");
  assert.equal(H.sinceWord(NOW - 75 * MIN, NOW), "started 1 h 15 min ago");
  assert.equal(H.sinceWord(NOW, NOW), "started just now");
  st.farm = FARM({ phones: [{ udid: PH, name: "Farm 1", online: true, busy: { kind: "warm", item: "w-run", since: NOW - 12 * MIN } }] });
  const row = (o) => H.schedRowHtml({ id: "w1", account: "tiktok:made_up_edits", kind: "warm", at: NOW + 135 * MIN, day: F.dayOf(NOW + 135 * MIN, "Europe/Dublin"), status: "scheduled", ...o }, false);
  assert.match(row(), /<span class="fmpill ">Scheduled<\/span> <span class="fmcd" data-cd="\d+">in 2 h 1[45] min<\/span>/);
  const run = row({ id: "w-run", status: "in_progress", at: NOW - 13 * MIN });
  assert.match(run, /<span class="fmpill s-run">Running now<\/span> <span class="fmcd fmlive" data-since="\d+">started 12 min ago<\/span>/, "from the phone's own word of when it began");
  assert.match(row({ status: "posted", at: NOW - H1 }), /<span class="fmpill s-ok">Done<\/span>/, "a finished session is Done, not Posted");
  assert.match(row({ status: "failed", at: NOW - H1 }), /<span class="fmpill s-bad">Failed<\/span>/);
  assert.match(H.schedRowHtml({ id: "p1", account: "instagram:made_up_fans", kind: "post", hq: true, at: NOW - H1, status: "posted", caption: "x" }, false), /<span class="fmpill ">Phone reported<\/span>/, "a phone report alone is distinct from a confirmed publication");
  assert.doesNotMatch(row({ status: "posted", at: NOW - H1 }), /data-cd=|data-since=/);
  /* Home's Coming up carries the same words */
  st.setup = { pages: PAGES(), families: [], uploads: null }; st.posts = POSTS(); st.review = [];
  st.farm = FARM({ phones: st.farm.phones, schedule: [{ id: "w-run", account: "tiktok:made_up_edits", kind: "warm", at: NOW - 13 * MIN, status: "in_progress" }, { id: "w2", account: "instagram:made_up_fans", kind: "warm", at: NOW + 2 * H1, status: "scheduled" }] });
  const live = H.homeLiveHtml();
  assert.match(live, /<small>Warming · TikTok @made_up_edits · <span class="fmcd fmlive" data-since="\d+">started 12 min ago/, "23 Dec 2026: what runs now is on its iPhone's line");
  assert.doesNotMatch(live.slice(live.indexOf("Coming up</h2>")), /started 12 min ago/, "and not said a second time");
  assert.match(live, /data-cd="\d+">in (2 h|1 h 59 min)</);
  /* they tick without a redraw, and the schedule's finished tab is "Done" */
  const js = read("js/hq-edits.js");
  assert.match(js, /setInterval\(liveTick, 20000\)/);
  assert.match(js, /querySelectorAll\("#editsBody \[data-cd\]"\)/);
  assert.match(H.schedHtml(st.farm), /data-fmstab="posted">Done</);
  assert.match(js, /function fz\(\) \{ return \(state\.farm && state\.farm\.timezone\) \|\| "Europe\/Dublin"; \}/, "Irish time, also before the farm has answered");
});

test("Activity like Pamba's: one feed by day (what, how long, a pill, what happened, screenshots), what is running and what comes next on top, posts kept in it, a filter", () => {
  const { H, st } = edits();
  const shots = (n) => Array.from({ length: n }, (_, i) => ({ id: "s" + i, url: "/api/edits/farm/shot/shotmade" + i }));
  const acts = [
    { id: "a1", account: "tiktok:made_up_edits", at: NOW - 2 * H1, kind: "warming", status: "completed", durationSec: 372, summary: { videos: 20, likes: 2, saves: 0, follows: 1, searches: ["movie edits"] }, text: "", shots: shots(5) },
    { id: "a2", account: "tiktok:made_up_edits", at: NOW - 3 * H1, kind: "health", status: "completed", text: "No restrictions.", followers: 1500, shots: shots(1) },
    { id: "a3", account: "instagram:made_up_fans", at: NOW - 4 * H1, kind: "post", status: "completed", item: "p-done", text: "", shots: [] },
    { id: "a4", account: "instagram:made_up_fans", at: NOW - 26 * H1, kind: "warming", status: "failed", durationSec: 60, text: "Instagram froze.", shots: [] },
    { id: "a5", account: "instagram:made_up_fans", at: NOW - 27 * H1, kind: "follow", status: "completed", handle: "made_up_creator", text: "", shots: [] },
  ];
  const post = (id, o) => ({ id, account: "instagram:made_up_fans", platform: "instagram", kind: "post", hq: true, at: NOW - 4 * H1, day: "", caption: "", ...o });
  const rows = [
    post("p-done", { status: "verified", postedAt: NOW - 4 * H1, postUrl: "https://www.instagram.com/reel/MADEUP1/", caption: "A made-up <caption>", captionBy: "Claude", stats: { views: 9100, likes: 640, comments: 21, shares: 44, saves: 70 } }),
    post("p-old", { status: "posted", at: NOW - 90 * 24 * H1, postedAt: NOW - 90 * 24 * H1, caption: "An old one" }),
    post("p-fail", { status: "failed", at: NOW - 30 * H1, note: "A pop-up the phone couldn't close." }),
    { id: "w-run", account: "tiktok:made_up_edits", kind: "warm", at: NOW - 5 * MIN, status: "in_progress" },
    { id: "w-next", account: "tiktok:made_up_edits", kind: "warm", at: NOW + 135 * MIN, status: "scheduled" },
    post("p-next", { status: "needs_caption", at: NOW + 5 * H1 }),
  ];
  st.farm = FARM({ activity: acts, schedule: rows, phones: [{ udid: PH, name: "Farm 1", online: true, busy: { kind: "warm", item: "w-run", since: NOW - 5 * MIN } }] });
  /* the feed: activity rows, plus every post HQ has a record of (a post with no activity row of its own included) */
  const feed = H.feedOf(acts, rows);
  const mismatch=H.feedOf([{...acts[2],account:"tiktok:another"}],rows);
  assert.equal(mismatch.find(x=>x.id==="a3").row,undefined);
  assert.ok(mismatch.some(x=>x.id==="post-p-done"));
  const unclear=H.activityHtml([{...acts[0],summary:{videos:10,followUncertain:true}}],{rows:[]});
  assert.match(unclear,/s-warn">Review/);
  assert.match(unclear,/Follow unconfirmed/);
  assert.deepEqual(feed.map((x) => x.id), ["a1", "a2", "a3", "a4", "a5", "post-p-fail", "post-p-old"]);
  assert.equal(feed.find((x) => x.id === "a3").row.id, "p-done", "a post's activity row carries HQ's own record of it");
  const one = H.activityHtml(acts.filter((x) => /made_up_edits/.test(x.account)), { rows: rows.filter((r) => /made_up_edits/.test(r.account)) });
  assert.match(one, /<h3 class="fmday">Running now<\/h3><ol class="pacl"><li class="pact lv-run">[\s\S]*?<b>Warming session<\/b> <span class="fmpill s-run">Running now<\/span> <small class="dmeta"> <span class="fmcd fmlive" data-since="\d+">started 5 min ago/);
  assert.match(one, /<h3 class="fmday">Coming up<\/h3>[\s\S]*?<li class="pact lv-next">[\s\S]*?<span class="fmpill ">Scheduled<\/span> <small class="dmeta"> <span class="fmcd" data-cd="\d+">in 2 h 1[45] min/);
  assert.match(one, /<li class="pact lv-ok"><time>\d\d:\d\d<\/time><i aria-hidden="true"><\/i><div class="pacb"><p class="pach"><b>Warming session<\/b><span class="dmeta"> · 6m 12s<\/span> <span class="fmpill s-ok">Completed<\/span><\/p><p class="dmeta">20 videos · 2 like attempts · 1 follow · searched “movie edits” · 5 screenshots<\/p>/);
  assert.match(one, /<details class="fold actmore"><summary>3 of 5 screenshots · View all<\/summary>/);
  assert.equal((one.slice(one.indexOf("5 screenshots")).split("<details")[0].match(/<img /g) || []).length, 3, "three thumbnails shown, the rest behind View all");
  assert.match(one, /<b>Health check<\/b> <span class="fmpill s-ok">No restrictions<\/span><\/p><p class="dmeta">1\.5K followers · 1 screenshot<\/p>/, "the pill says what the check found");
  assert.doesNotMatch(one, /@made_up_edits \(TikTok\) · Farm 1/, "one account's own feed doesn't repeat its name");
  /* across every account: the account and its phone on each line, an account filter, the kind filter with counts */
  const all = H.activityAllHtml(st.farm);
  assert.match(all, /data-acview="">‹ All accounts<\/button>/);
  assert.match(all, /<select data-actacc="1"><option value="">All accounts<\/option><option value="tiktok:made_up_edits">/);
  assert.match(all, /data-actf="all" aria-pressed="true">All · 7</); assert.match(all, /data-actf="sessions" aria-pressed="false">Sessions · 2</); assert.match(all, /data-actf="posts" aria-pressed="false">Posts · 3</);
  assert.match(all, /data-actf="checks" aria-pressed="false">Checks · 1</); assert.match(all, /data-actf="changes" aria-pressed="false">Profile and follows · 1</);
  assert.match(all, /<p class="dmeta">@made_up_edits \(TikTok\) · Farm 1 · 20 videos/);
  /* a post: where it stands, its link, caption, numbers; one from 90 days ago is still there; a failed one is red with why */
  assert.match(all, /<b>Post<\/b> <span class="fmpill s-ok">Verified<\/span> <a class="fm-text" href="https:\/\/www\.instagram\.com\/reel\/MADEUP1\/"[^>]*>Open ›<\/a>/);
  assert.match(all, /Instagram caption<\/small> A made-up &lt;caption&gt; <small class="dmeta">by Claude<\/small>/);
  assert.match(all, /9\.1K views · 640 likes · 21 comments · 44 shares · 70 saves/);
  assert.match(all, /An old one/, "posts stay in the feed for good");
  assert.match(all, /<li class="pact lv-red">[\s\S]*?<b>Post<\/b> <span class="fmpill s-bad">Failed<\/span>[\s\S]*?A pop-up the phone couldn&#39;t close\./);
  assert.match(all, /<li class="pact lv-red">[\s\S]*?<b>Warming session<\/b><span class="dmeta"> · 1 min<\/span> <span class="fmpill s-bad">Failed<\/span>[\s\S]*?Instagram froze\./);
  assert.match(all, /<h3 class="fmday">(Today|Yesterday)<\/h3>/);   /* 9 Dec 2026: just after midnight an hour ago is yesterday */
  st.actF = "posts";
  const postsOnly = H.activityAllHtml(st.farm);
  assert.doesNotMatch(postsOnly, /Warming session|Health check/); assert.match(postsOnly, /Writing caption/, "the post that comes next");
  st.actF = "checks"; assert.doesNotMatch(H.activityAllHtml(st.farm), /Coming up|Running now/);
  st.actF = ""; st.actAcc = "instagram:made_up_fans";
  assert.doesNotMatch(H.activityAllHtml(st.farm), /20 videos/, "cut to one account");
  st.actAcc = "";
  /* nothing yet */
  assert.match(H.activityHtml([], {}), /Nothing yet\. The phone's sessions, posts and health checks show here\./);
  /* reached from Accounts and from Home; an account's Activity tab is the same feed with its own schedule */
  st.setup = { pages: PAGES(), families: [], uploads: null };
  assert.match(H.accountsListHtml(st.farm), /data-acview="activity">Activity<\/button>/);
  st.fview = "activity"; st.sub = "farm";
  assert.match(H.farmBodyHtml(), /Phone activity and YouTube publishing history\./);
  st.fview = "";
  assert.match(read("js/hq-edits.js"), /activityHtml\(d\.activity \|\| \[\], \{ rows: d\.schedule \|\| \[\] \}\)/);
});

test("css: the new parts keep HQ's rules (nothing under 13 px, 44 px taps), and the 16 px field rule is still the last one", () => {
  const html = read("hq.html");
  const css = html.slice(html.indexOf("/* 8 Dec 2026 (Accounts v3): the Library's account ticks"), html.indexOf("@media (max-width:899px){input,select,textarea{font-size:16px !important}}"));
  assert.ok(css.length > 1500);
  for (const m of css.matchAll(/font(?:-size)?:[^;}]*?(\d+)px/g)) assert.ok(Number(m[1]) >= 13, "nothing under 13 px: " + m[0]);
  assert.match(css, /#workspace label\.actk\{[^}]*min-height:44px/);
  assert.match(css, /\.upbar \.copybtn\{min-height:44px/);
  assert.match(css, /\.golight a\{[^}]*min-height:44px/);
  assert.match(css, /\.actmore > summary\{[^}]*min-height:44px/);
  assert.match(css, /\.golight\.l-posted > i\{background:#22c55e/); assert.match(css, /\.golight\.l-problem > i\{background:var\(--red\)\}/);
  assert.match(css, /@media\(max-width:520px\)\{[\s\S]*\.golight\{grid-template-columns:12px minmax\(0,1fr\)\}/);
});

/* 9 Dec 2026 (Luke: "this phone will have more than one account"): a farm account's Settings picks its phone */
test("farm account Settings: a Phone picker of the phones the farm reports; choosing one saves it", () => {
  const { H, st } = edits({ desk: DESK() });
  st.farm = FARM();
  const a = { ...st.farm.accounts[0], phone: "", warming: { on: true, daysNeeded: 0, sessionsPerDay: 3, minMinutes: 6, maxMinutes: 8, likesFromDay: 3, aroundPosts: { on: false, minutes: 5 } }, posting: { everyDays: 1, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 3, on: true } };
  const none = H.accFarmSetHtml(a);
  assert.match(none, /<select aria-label="Phone that runs this account" data-fmphone="1"><option value="" selected>Choose a phone<\/option>/);
  const p0 = st.farm.phones[0];
  assert.match(H.accFarmSetHtml({ ...a, phone: p0.udid }), new RegExp('<option value="' + p0.udid + '" selected>'));
  assert.match(H.accFarmSetHtml({ ...a, phone: "00008101-GONE" }), /A phone not reporting right now/);
  assert.match(read("js/hq-edits.js"), /if \(t\.hasAttribute\("data-fmphone"\)\) \{ if \(t\.value\) fSettings\(\{ phone: t\.value \}\); return; \}/);
});

test("Ready marks a self-uploaded Short and offers attachment only when permitted",()=>{
  const {H,st}=edits({mode:"content",me:{owner:true}});
  st.posts=POSTS();st.farm=FARM();
  st.posts.pages=st.posts.pages.slice(0,1);
  const it=st.posts.items[0];
  assert.doesNotMatch(H.readyHtml(),/data-ready-short/);
  it.own=true;
  for(const [status,label] of [["original","9:16 original"],["attached","9:16 attached"],["needed","9:16 needed"],["check","Check video"]]){
    it.shortStatus=status;it.canAddShort=status==="needed";
    const view=H.readyHtml();
    assert.match(view,new RegExp("YouTube Short.*"+label));
    assert.equal(view.includes('data-ready-short="edit-a"'),status==="needed");
    assert.equal(/data-fmauto="edit-a"[^>]* disabled/.test(view),["needed","check"].includes(status));
  }
  it.shortStatus="needed";it.canAddShort=false;
  assert.doesNotMatch(H.readyHtml(),/data-ready-short=/);
});
