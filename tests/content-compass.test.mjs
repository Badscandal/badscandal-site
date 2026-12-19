/* Content compass, Insights, search and calendar gaps (14 Dec 2026, js/hq-edits.js). What it pins:
   - one row above Content and the Calendar: Review · Create · Library · Calendar · Published · Insights, each
     opening its place through the handlers that already exist (data-farea, data-fpost);
   - the numbers are true: from answers already on the page, left out while unknown, never a made-up 0;
   - Insights: the approval rate and the last 7 days of posts (per app, views, the top video);
   - Library search across every bank; Calendar search; a redraw keeps what was typed;
   - gaps: a day from today on with no post booked on an app the phones post to is open, on the week and the agenda,
     and "Fill from Library" opens the Library with that day picked on every card's When;
   - a booking shows its video while the Library still holds it (nothing is loaded before it is played);
   - contracts kept: the areas, the Library's three shelves, the calendar's Done, the scoped styles.
   Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as Sample from "../netlify/lib/edits-sample.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js");
const plain = (x) => JSON.parse(JSON.stringify(x));
const count = (html, re) => (html.match(re) || []).length;
// Keep the test data and the calendar inside the VM on the same side of midnight.
class CalendarClock extends Date {
  constructor(...a) { super(...(a.length ? a : [CalendarClock.now()])); }
  static now() { return Date.parse("2026-12-14T12:00:00Z"); }
}

function edits({ mode = "content", cut = true } = {}) {
  const mem = {}, on = {}, ws = { m: mode, selected: [] };
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) },
    HQWorkspace: { current: () => "farm", mode: () => ws.m, select: (n) => { ws.selected.push(n); ws.m = n === "accounts" ? "accounts" : "content"; } } };
  if (cut) win.HQCut = { launch: () => '<button class="cs-launch" type="button" data-cut-open></button>', close() {} };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}) };
  win.window = win; win.document = doc;
  ctx.Date=CalendarClock;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  /* a tap on an element that carries one attribute, inside #editsBody */
  const tap = (attr, value) => {
    const t = { hasAttribute: (k) => k === attr, getAttribute: (k) => (k === attr ? value : null) };
    t.closest = (sel) => (sel === "#editsBody" || sel.includes("[" + attr + "]") ? t : null);
    for (const fn of on.click || []) fn({ target: t });
  };
  return { H: win.HQEdits, st: win.HQEdits.state(), ws, tap };
}

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const TODAY = iso(CalendarClock.now()), shift = (d, n) => iso(Date.parse(d + "T12:00:00Z") + n * DAY);
const monday = (d) => shift(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const ACCS = (status = "posting") => [["tiktok", "TikTok"], ["instagram", "Instagram"]].map(([pl, word]) => ({ id: pl + ":made_up_a", platform: pl, handle: "made_up_a", label: "@made_up_a (" + word + ")", status, phone: "p1" }));
const row = (id, pl, day, o = {}) => ({ id, kind: "post", hq: true, account: pl + ":made_up_a", platform: pl, day, at: Date.parse(day + "T12:00:00Z"), status: "scheduled", label: "Clip " + id, ...o });
/* today: TikTok booked, Instagram failed (so still open); tomorrow: nothing; the day after: both booked */
function farm(status) {
  return { online: true, now: CalendarClock.now(), timezone: "UTC", phones: [], needs: [], accounts: ACCS(status), schedule: [
    row("one", "tiktok", TODAY, { edit: "edit-1" }), row("two", "instagram", TODAY, { status: "failed", edit: "edit-2" }),
    row("three", "tiktok", shift(TODAY, 2)), row("four", "instagram", shift(TODAY, 2))] };
}
const cell = (html, day) => (html.match(new RegExp('<button type="button" data-csday="' + day + '"[\\s\\S]*?</button>')) || [""])[0];

/* 15 Dec 2026 (clarity round): the compass no longer repeats the bar. It was six places in one row, three of them
   (Review, Create, Library) also on the bar under it, and "Create" where the bar said "Make". Now: in Content the
   row holds what the bar lacks; in the Calendar, where the bar is Accounts', it is the way back. Every one of the
   six places is still reached by the same handler: that is what this test keeps checking. */
test("the compass: six places between the bar and the row, each opened by a handler that already exists", () => {
  const { H, st } = edits();
  st.sub = "review";
  const nav = H.compassHtml();
  assert.deepEqual([...nav.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]), ["Calendar", "Published", "Insights"], "Review, Make and Library are on the bar");
  assert.match(nav, /^<nav class="cc-nav" aria-label="More in Content">/);
  assert.doesNotMatch(nav, /Editor|data-cut-open|Create/);
  assert.match(nav, /<button type="button" data-farea="sched"><span>Calendar</);
  assert.match(nav, /<button type="button" data-farea="post" data-fpost="done"><span>Published</);
  assert.match(nav, /<button type="button" data-ccins aria-expanded="false"><span>Insights</);
  assert.equal(count(nav, /aria-current="page"/g), 0, "Review is current on the bar, not here");
  /* Library and Published are two shelves of one area: Published is current only on its shelf */
  /* 15 Dec 2026 (clarity round 4): inside the Library the Published shelf is a tab on the same screen. The row offered
     it too, so two controls for one place could both read as selected. The row now leaves it out there (it stays on
     Review, Make and the Calendar); the shelf tab is the one that is selected. */
  for (const shelf of ["done", "ready", "waiting"]) {
    st.sub = "post"; st.post = shelf;
    assert.deepEqual([...H.compassHtml().matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]), ["Calendar", "Insights"], shelf);
    assert.doesNotMatch(H.compassHtml(), /aria-current|data-fpost/);
  }
  st.sub = "review";
  assert.match(H.compassHtml(), /<button type="button" data-farea="post" data-fpost="done"><span>Published</, "still one tap away from the other places");
  /* the Calendar keeps the row as the way back to Content: the other five places, by their old handlers */
  st.sub = "sched";
  const cal = H.compassHtml();
  assert.match(cal, /^<nav class="cc-nav" aria-label="Back to Content">/);
  assert.deepEqual([...cal.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]), ["Review", "Make", "Library", "Published", "Insights"]);
  assert.match(cal, /<button type="button" data-farea="review"><span>Review</);
  assert.match(cal, /<button type="button" data-farea="make"><span>Make</);
  assert.match(cal, /<button type="button" data-farea="post" data-fpost="ready"><span>Library</);
  assert.doesNotMatch(cal, /data-farea="sched"/, "the Calendar itself is on the bar there");
  for (const sub of ["home", "farm", "phones"]) { st.sub = sub; assert.equal(H.compassHtml(), "", sub); }
  /* Old tabs may still have the retired script loaded. Both states render the same destinations. */
  const bare = edits({ cut: false });
  bare.st.sub = "review";
  assert.doesNotMatch(bare.H.compassHtml(), /Editor|data-cut-open/);
  assert.equal(count(bare.H.compassHtml(), /<button /g), 3);
  bare.st.sub = "sched";
  assert.equal(count(bare.H.compassHtml(), /<button /g), 5);
});

test("the numbers are true: nothing while unknown, never a 0, the same counts as the bar", () => {
  const { H, st } = edits();
  st.sub = "review";
  /* 15 Dec 2026 (clarity round): three places in Content's row, five in the Calendar's; the numbers are unchanged */
  assert.equal(count(H.compassHtml(), / hidden><\/b>/g), 3, "nothing is known yet: no number at all");
  st.sub = "sched"; assert.equal(count(H.compassHtml(), / hidden><\/b>/g), 5); st.sub = "review";
  assert.deepEqual(plain(H.ccCounts()), {});
  st.review = [{ id: "a" }, { id: "b" }, { id: "c" }];
  st.decided = { a: { choice: "approve" } };
  st.overview = { jobs: [{ id: "j1", state: "rendering" }, { id: "j2", state: "done" }, { id: "j3", state: "queued" }, { id: "j4", state: "failed" }, { id: "j5", state: "cancelled" }] };
  st.posts = { items: [{ id: "x1", group: "movie" }, { id: "x2", group: "movie" }, { id: "x3", group: "stock" }],
    taken: [{ id: "t1", lights: [{ platform: "tiktok", state: "waiting" }] }, { id: "t2", lights: [{ platform: "tiktok", state: "posted" }] }] };
  st.track = { days: 30, counts: { missing: 1 }, pages: [{ items: [{ postState: "used", state: "posted" }, { postState: "taken", state: "waiting" }, { postState: "used", state: "posted" }] }] };
  st.scores = { total: 10, approved: 8, rate: 80 };
  /* 15 Dec 2026 (clarity round): the same numbers, read from the row that now carries each place: Content's row has
     Calendar, Published, Insights; the Calendar's row has Review, Make, Library, Published, Insights */
  st.sub = "sched";
  const back = H.compassHtml();
  st.sub = "review";
  const nav = H.compassHtml() + back;
  assert.doesNotMatch(H.compassHtml(), /data-ccn="(review|make|post)"/, "Content's row does not repeat the bar's own counts");
  assert.match(nav, /<b data-ccn="review" aria-label="2 to review">2<\/b>/, "a decided card isn't waiting any more");
  assert.match(nav, /<b data-ccn="make" aria-label="2 in progress">2<\/b>/, "only the jobs still open");
  assert.match(nav, /<b data-ccn="post" aria-label="3 ready">3<\/b>/);
  // 19 Dec 2026: keep the current count without the retired verification badge.
  assert.match(nav, /<b data-ccn="sched" aria-label="1 going out">1<\/b>/);
  assert.doesNotMatch(nav,/cc-late|overdue/);
  assert.match(nav, /<b data-ccn="done" aria-label="2 posted in 30 days">2<\/b>/, "what has left Going out");
  assert.match(nav, /<b data-ccn="insights" aria-label="80% approved">80%<\/b>/);
  assert.doesNotMatch(nav, /data-ccn="editor"/);
  /* a known zero is no badge either */
  st.review = []; st.posts = { items: [], taken: [] };
  st.sub = "sched"; const noneBack = H.compassHtml(); st.sub = "review";
  const none = H.compassHtml() + noneBack; /* 15 Dec 2026 (clarity round): both rows, as above */
  for (const k of ["review", "post", "sched"]) assert.match(none, new RegExp('<b data-ccn="' + k + '" hidden></b>'), k);
  assert.equal(H.ccCounts().post.n, 0);
  /* an answer that failed is unknown, not zero */
  st.posts = { error: "No connection." }; st.track = { error: "No connection." };
  assert.deepEqual(Object.keys(plain(H.ccCounts())).sort(), ["insights", "make", "review"]);
});

test("Insights opens in place: the approval rate and the last 7 days, per app, with the top video", () => {
  const { H, st } = edits();
  st.sub = "review"; st.ccIns = true;
  const idle = H.compassHtml();
  assert.match(idle, /data-ccins aria-expanded="true"/);
  assert.match(idle, /<section class="cc-ins" id="ccIns" aria-label="Insights"><dl>/);
  assert.equal(count(idle, /<dd>…<\/dd>/g), 2, "still loading: said so, no made-up number");
  assert.doesNotMatch(idle, /<dd>0/);
  const now = CalendarClock.now(), f = farm();
  const out = (id, pl, ago, views, o = {}) => row(id, pl, iso(now - ago), { status: "verified", at: now - ago, postedAt: now - ago, stats: { views, likes: 1, comments: 0, shares: 0, saves: 0 }, ...o });
  f.schedule = [out("a", "tiktok", DAY, 1000, { label: "Clip <A>", postUrl: "https://example.com/a" }), out("b", "instagram", 2 * DAY, 300), out("c", "tiktok", 3 * DAY, 100), out("old", "tiktok", 10 * DAY, 99999)];
  f.youtube = { channels: [], rows: [{ id: "y1", kind: "youtube", account: "youtube:made_up_a", status: "posted", at: now - DAY, day: iso(now - DAY) }] };
  st.farm = f; st.scores = { total: 10, approved: 8, rate: 80 };
  const html = H.insightsHtml();
  assert.match(html, /<dt>Approved<\/dt><dd>80%<\/dd><dd class="cc-sub">10 decisions<\/dd>/);
  assert.match(html, /<dt>Published · 7 days<\/dt><dd>4<\/dd><dd class="cc-sub">TikTok 2 · Instagram 1 · YouTube 1<\/dd>/, "an older post isn't counted; an app with none says 0");
  assert.match(html, /<dt>Views · 7 days<\/dt><dd>1\.4K<\/dd><dd class="cc-sub">3 videos read<\/dd>/);
  assert.match(html, /<dt>Top video<\/dt><dd class="cc-title">Clip &lt;A&gt;<\/dd><dd class="cc-sub">1K views · 3\.3× usual · @made_up_a \(TikTok\) · <a href="https:\/\/example\.com\/a" target="_blank" rel="noopener">Open ›<\/a>/);
  /* 15 Dec 2026 (clarity round): review's detail opens inside Insights (it was a jump to Accounts Home, which changed
     the workspace with no way back on the bar); the one link left says where it goes */
  assert.doesNotMatch(html, /data-farea="home"|data-fto=/);
  assert.match(html, /<details class="fold cc-learn" id="ccLearn"><summary>Review decisions in detail<\/summary><div class="wscard"><h3>Approved<\/h3><p class="ednum">80%<\/p><p>8 of 10 edits in the last 3 months\.<\/p>/);
  assert.match(html, /data-farea="farm">Videos by account ›</);
  /* nothing decided, nothing read: a dash, and no Top video */
  st.scores = { total: 0 }; f.schedule = []; f.youtube = null;
  const empty = H.insightsHtml();
  assert.match(empty, /<dt>Approved<\/dt><dd>—<\/dd>/);
  assert.match(empty, /<dt>Views · 7 days<\/dt><dd>—<\/dd>/);
  assert.doesNotMatch(empty, /Top video/);
  st.ccIns = false;
  assert.doesNotMatch(H.compassHtml(), /ccIns/);
});

test("Library search looks in every bank and keeps what was typed", () => {
  const { H, st } = edits();
  assert.equal(H.ccMatch({ title: "Rainy Night", fileName: "rn_01.mp4", line: "Subtitle card · warm" }, "rainy warm"), true, "every word, anywhere");
  assert.equal(H.ccMatch({ title: "Rainy Night", fileName: "rn_01.mp4" }, "rainy cold"), false);
  assert.equal(H.ccMatch({ song: "made_up_song" }, "made_up"), true);
  assert.equal(H.ccMatch({ title: "Anything" }, ""), true);
  const posts = plain(Sample.samplePosts(Date.parse("2026-12-05T15:00:00Z")));
  st.sub = "post"; st.post = "ready";
  const all = H.readyHtml(posts), total = posts.items.length;
  assert.ok(total > 4);
  assert.match(all, /<input type="search" data-ccq="post" value="" placeholder="Search" aria-label="Search the library"/);
  assert.match(all, /ready · newest first<\/p>/, "nothing typed: the bank, as before");
  const q = posts.items[0].fileName.toLowerCase(), want = posts.items.filter((it) => H.ccMatch(it, q));
  assert.ok(want.length >= 1 && want.length < total);
  st.ccQ = { post: "  " + q.toUpperCase() + " " };
  const found = H.readyHtml();
  assert.match(found, new RegExp('<p class="edhead" role="status">' + want.length + " of " + total + " ready</p>"));
  assert.equal(count(found, /class="edcard edpost"/g), want.length);
  assert.ok(found.includes('id="post-' + want[0].id + '"'));
  assert.ok(found.includes('data-ccq="post" value="  ' + q.toUpperCase() + ' "'), "the box keeps exactly what was typed");
  assert.doesNotMatch(found, /newest first|Running low/);
  st.ccQ = { post: "nothing-has-this-name" };
  const none = H.readyHtml();
  assert.match(none, new RegExp('<p class="edhead" role="status">0 of ' + total + " ready</p>"));
  assert.equal(count(none, /class="edcard edpost"/g), 0);
  assert.match(none, /data-pbank=/, "the banks stay, to leave the search by");
  /* a short shelf has no box */
  st.ccQ = {};
  assert.doesNotMatch(H.readyHtml({ ...posts, items: posts.items.slice(0, 3) }), /data-ccq/);
});

test("gaps: an open day is marked on the week and the agenda, per app, from today on", () => {
  const { H, st } = edits({ mode: "accounts" });
  const f = st.farm = farm();
  st.sub = "sched"; st.fsView = "week"; st.fsDay = TODAY;
  assert.equal(plain(H.calCover(f.schedule, TODAY)).tiktok, 1);
  assert.equal(plain(H.calCover(f.schedule, TODAY)).instagram, undefined, "a failed post books nothing");
  const plats = H.calPlats(f.accounts, "");
  assert.deepEqual([...plats.all], ["tiktok", "instagram"]);
  assert.deepEqual([...H.calOpen(f.schedule, TODAY, plats)], ["instagram"]);
  assert.deepEqual([...H.calOpen(f.schedule, shift(TODAY, 1), plats)], ["tiktok", "instagram"]);
  assert.deepEqual([...H.calOpen(f.schedule, shift(TODAY, 2), plats)], []);
  assert.deepEqual([...H.calOpen(f.schedule, shift(TODAY, -1), plats)], [], "yesterday can't be filled");
  const wk = H.schedHtml(f), today = cell(wk, TODAY);
  assert.match(today, /aria-pressed="true"/);
  assert.match(today, /, open: Instagram" data-ccgap="1">/);
  assert.match(today, /<span class="cc-cov" aria-hidden="true"><i class="pl-tiktok on"><\/i><i class="pl-instagram gap"><\/i><\/span><\/button>$/);
  assert.match(wk, new RegExp('<div class="cc-gap" role="status"><span><b>Open</b> · Instagram</span><button type="button" data-ccfill="' + TODAY + '">Fill from Library</button></div>'));
  /* the week's line counts its open days: every day from today on but the one that is booked on both apps */
  const start = monday(TODAY);
  const open = [0, 1, 2, 3, 4, 5, 6].map((i) => shift(start, i)).filter((d) => d >= TODAY && d !== shift(TODAY, 2)).length;
  assert.match(wk, new RegExp('<p class="cc-gaps">' + open + (open === 1 ? " open day" : " open days") + "</p>"));
  assert.equal(count(wk, /data-ccgap=/g), open);
  /* the contracts of the week stay: its days, its colours, Done */
  assert.match(wk, new RegExp('data-csday="' + TODAY + '" aria-pressed="true"'));
  assert.match(wk, /class="fmcit g-scheduled"/);
  assert.match(wk, /<div class="cs-foot"><button type="button" data-fmstab="posted">Done<\/button><\/div>/);
  assert.doesNotMatch(wk, /Ready library|Make an edit/, "the compass has them");
  /* one app in view: TikTok is booked today, so today isn't open */
  st.fsPlatform = "tiktok";
  const tt = H.schedHtml(f);
  assert.doesNotMatch(cell(tt, TODAY), /data-ccgap|pl-instagram/);
  assert.match(cell(tt, TODAY), /<i class="pl-tiktok on"><\/i><\/span>/);
  assert.doesNotMatch(tt, /class="cc-gap"/);
  st.fsPlatform = "";
  /* the Day view says it too; last week is never open */
  st.fsView = "day"; st.fsDay = shift(TODAY, 1);
  assert.match(H.schedHtml(f), new RegExp("<b>Open</b> · TikTok · Instagram</span><button type=\"button\" data-ccfill=\"" + shift(TODAY, 1) + '"'));
  st.fsView = "week"; st.fsDay = shift(TODAY, -7);
  assert.doesNotMatch(H.schedHtml(f), /data-ccgap|class="cc-gap/);
  /* accounts still warming up can't post: no day is called open, the dots still show what is booked */
  st.fsDay = TODAY; st.farm = farm("warming");
  const warm = H.schedHtml(st.farm);
  assert.doesNotMatch(warm, /data-ccgap|class="cc-gap/);
  assert.match(cell(warm, TODAY), /<i class="pl-tiktok on"><\/i><i class="pl-instagram"><\/i>/);
});

test("Calendar search narrows the week and the agenda, and Reset clears it", () => {
  const { H, st, tap } = edits({ mode: "accounts" });
  const f = st.farm = farm();
  st.sub = "sched"; st.fsView = "week"; st.fsDay = TODAY;
  const all = H.schedHtml(f);
  assert.match(all, /<input type="search" data-ccq="sched" value="" placeholder="Search" aria-label="Search the calendar"/);
  assert.equal(count(all, /data-csevent=/g), 2);
  st.ccQ = { sched: "Clip ONE" };
  const one = H.schedHtml(f);
  assert.equal(count(one, /data-csevent=/g), 1);
  assert.match(one, /<b>Clip one<\/b>/);
  assert.doesNotMatch(one, /Clip two/);
  assert.match(one, /data-ccq="sched" value="Clip ONE"/);
  assert.doesNotMatch(one, /data-ccgap|class="cc-gap/, "while searching no day is called open");
  st.ccQ = { sched: "@made_up_a instagram" };
  assert.match(H.schedHtml(f), /Clip two/, "the account's name is searched too");
  st.ccQ = { sched: "nothing-has-this-name" };
  assert.match(H.schedHtml(f), /No items for this day with these filters\./);
  tap("data-csreset", "");
  assert.equal(st.ccQ.sched, "");
  assert.equal(count(H.schedHtml(f), /data-csevent=/g), 2);
});

test("Fill from Library: the day is picked on every card's When, and is forgotten once it can't be used", () => {
  const { H, st, ws, tap } = edits({ mode: "accounts" });
  st.farm = farm(); st.sub = "sched";
  const day = shift(TODAY, 1);
  tap("data-ccfill", day);
  assert.equal(st.ccDay, day);
  assert.equal(st.sub, "post"); assert.equal(st.post, "ready");
  assert.deepEqual([...ws.selected], ["farm"], "the Library is on the Content half");
  const btn = H.autoBtn({ id: "edit-a" }, ["tiktok:made_up_a"]);
  assert.match(btn, new RegExp('<option value="' + day + '" selected>'));
  assert.equal(count(btn, / selected>/g), 1);
  assert.match(btn, /data-fmauto="edit-a" data-label="Schedule">Schedule</, "the button is the same one");
  /* the Library itself is drawn from the sample's own accounts (no farm answer), as in tests/edits-banks-page.test.mjs */
  const posts = plain(Sample.samplePosts(Date.parse("2026-12-05T15:00:00Z"))), f = st.farm;
  st.farm = null;
  assert.match(H.readyHtml(posts), /Scheduling for <b>[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}<\/b> <button type="button" class="fm-text" data-ccdayx>Clear<\/button>/);
  st.farm = f;
  tap("data-ccdayx", "");
  assert.equal(st.ccDay, "");
  assert.doesNotMatch(H.autoBtn({ id: "edit-a" }, ["tiktok:made_up_a"]), / selected>/, "Next free time again");
  /* A calendar-selected day outside the old two-week list must stay selected. */
  tap("data-ccfill", shift(TODAY, 20));
  assert.equal(st.ccDay, shift(TODAY, 20));
  assert.match(H.autoBtn({id:"edit-a"},["tiktok:made_up_a"]),new RegExp('<option value="'+st.ccDay+'" selected>'));
  st.farm = null;
  assert.match(H.readyHtml(posts), /Scheduling for/);
  /* a day that has passed is dropped the next time the Library is drawn */
  st.ccDay = shift(TODAY, -1);
  assert.doesNotMatch(H.readyHtml(), /Scheduling for/);
  assert.equal(st.ccDay, "");
});

test("a booking shows its video while the Library holds it; nothing loads before it is played", () => {
  const { H, st } = edits({ mode: "accounts" });
  const f = st.farm = farm();
  st.sub = "sched"; st.fsView = "week"; st.fsDay = TODAY;
  assert.doesNotMatch(H.schedHtml(f), /cc-thumb|cc-pv/, "the Library isn't known yet: no picture is guessed");
  st.posts = { items: [], taken: [{ id: "edit-1", preview: true }, { id: "edit-9", preview: true }] };
  const html = H.schedHtml(f);
  assert.equal(count(html, /class="cc-thumb"/g), 1, "edit-2 has left the Library: no picture");
  assert.match(html, /<span><i class="cc-thumb" style="background-image:url\(&quot;\/api\/edits\/posts\/edit-1\/poster&quot;\)"><\/i><b>Clip one<\/b>/);
  assert.match(html, /<div class="cc-pv"><video controls playsinline preload="none" poster="\/api\/edits\/posts\/edit-1\/poster" src="\/api\/edits\/posts\/edit-1\/preview"><\/video><\/div><ol class="fmsched">/);
  st.posts = { items: [], taken: [{ id: "edit-1", preview: false }] };
  assert.doesNotMatch(H.schedHtml(f), /cc-thumb|cc-pv/, "an edit with no preview has none");
});

test("contracts kept: the areas, the Library's shelves, Make's tools, the scoped styles", () => {
  const { H, st } = edits();
  assert.deepEqual([...H.areas()], ["review", "post", "make", "home", "farm", "sched", "phones"]);
  st.sub = "post"; st.post = "ready";
  assert.deepEqual([...H.topHtml().matchAll(/data-fpost="([a-z]+)"/g)].map((m) => m[1]), ["ready", "waiting", "done"], "the compass is outside the area's own top");
  st.sub = "make";
  const make = H.makeHtml({ songs: [], jobs: [] }, {});
  assert.doesNotMatch(make, /data-cut-open|cs-launch|Edit a copy/);
  assert.match(make, /<div class="cs-shortcuts"><button type="button" data-cstoolbox aria-expanded="false">Studio tools/);
  assert.doesNotMatch(make, /Ready library|data-farea="sched">Calendar/, "said once, on the compass");
  assert.match(JS, /replaceHere\(body, '<div id="ccNav">' \+ compassHtml\(\) \+ '<\/div><div id="edTop">'/);
  assert.match(JS, /function navBadges\(\) \{[\s\S]*?ccPatch\(\);\n  \}/, "the numbers follow every answer that lands");
  assert.doesNotMatch(JS.slice(JS.indexOf("function loadSub()"), JS.indexOf("function wsDraw()")), /\bcc[A-Z]|compass|insights/i, "the compass asks for nothing when an area opens");
  const css = read("css/hq-suite.css"), at = css.indexOf("/* Content compass, Insights, search and calendar gaps");
  assert.ok(at > 0);
  const end = css.indexOf("/* End of Content navigation */", at);
  assert.ok(end > at);
  const block = css.slice(at,end);
  for (const line of block.split("\n").slice(1)) {
    if (!line.trim() || /^(@media|\})/.test(line)) continue;
    assert.match(line, /^\s*#editsBody /, "scoped: " + line.slice(0, 60));
  }
  assert.match(block, /#editsBody \.cc-nav button \{[^}]*min-height:44px/);
  assert.match(block, /#editsBody \.cc-gap button \{[^}]*min-height:40px/);
  assert.match(block, /#editsBody \.cc-find input \{[^}]*font-size:16px/, "no zoom on an iPhone");
  assert.match(block, /@media\(max-width:760px\) \{\n  #editsBody \.cc-nav \{[^}]*grid-template-columns:repeat\(3,/);
  assert.match(block, /@media\(prefers-reduced-motion:reduce\)/);
});
