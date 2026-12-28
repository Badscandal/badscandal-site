/* Content compass, Insights, search and calendar gaps (14 Dec 2026, js/hq-edits.js). What it pins:
   - one row above Content and the Calendar: Review · Create · Library · Calendar · Published · Insights, each
     opening its place through the handlers that already exist (data-farea, data-fpost);
   - the numbers are true: from answers already on the page, left out while unknown, never a made-up 0;
   - Insights: the approval rate and the last 7 days of posts (per app, views, the top video);
   - Library search across every bank; Calendar search; a redraw keeps what was typed;
   - gaps: a day from today on with no post booked on an app the phones post to is open, on the week and the agenda,
     and (26 Dec 2026, HQ is Farm only) such a day offers only "Upload your own video", never a Library video;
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
  return { online: true, canScheduleOwn: true, now: CalendarClock.now(), timezone: "UTC", phones: [], needs: [], accounts: ACCS(status), schedule: [
    row("one", "tiktok", TODAY, { edit: "edit-1" }), row("two", "instagram", TODAY, { status: "failed", edit: "edit-2" }),
    row("three", "tiktok", shift(TODAY, 2)), row("four", "instagram", shift(TODAY, 2))] };
}
const cell = (html, day) => (html.match(new RegExp('<button type="button" data-csday="' + day + '"[\\s\\S]*?</button>')) || [""])[0];

/* 15 Dec 2026 (clarity round): the compass no longer repeats the bar. It was six places in one row, three of them
   (Review, Create, Library) also on the bar under it, and "Create" where the bar said "Make". Now: in Content the
   row holds what the bar lacks; in the Calendar, where the bar is Accounts', it is the way back. Every one of the
   six places is still reached by the same handler: that is what this test keeps checking. */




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
  /* 26 Dec 2026 (HQ is Farm only): the Library is stored, so an open day offers only an upload */
  assert.match(wk, new RegExp('<div class="cc-gap" role="status"><span><b>Open</b> · Instagram</span></div><div class="cal-add"><button type="button" data-calupload="' + TODAY + '">Upload your own video</button></div>'));
  assert.ok(wk.indexOf('class="cs-agenda"') >= 0 && wk.indexOf('class="cs-agenda"') < wk.indexOf('class="cal-add"'), "booked items come before another upload");
  /* the week's line counts its open days: every day from today on but the one that is booked on both apps */
  const start = monday(TODAY);
  const open = [0, 1, 2, 3, 4, 5, 6].map((i) => shift(start, i)).filter((d) => d >= TODAY && d !== shift(TODAY, 2)).length;
  assert.match(wk, new RegExp('<p class="cc-gaps">' + open + (open === 1 ? " open day" : " open days") + "</p>"));
  assert.equal(count(wk, /data-ccgap=/g), open);
  /* the contracts of the week stay: its days, its colours and the history link */
  assert.match(wk, new RegExp('data-csday="' + TODAY + '" aria-pressed="true"'));
  assert.match(wk, /class="fmcit g-scheduled"/);
  assert.match(wk, /<div class="cs-foot"><button type="button" data-fmstab="posted">View history<\/button><\/div>/);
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
  assert.match(H.schedHtml(f), new RegExp('<b>Open</b> · TikTok · Instagram</span></div><div class="cal-add"><button type="button" data-calupload="' + shift(TODAY, 1) + '">Upload your own video</button></div>'));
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

/* 26 Dec 2026 (HQ is Farm only): the Library is stored. A Calendar day no longer offers "Fill from Library" or "Add a
   Library video"; an open day, and a booked one, offer "Upload your own video" only. */
test("a Calendar day offers no Library video: no Fill from Library, no Add a Library video, Upload your own video stays", () => {
  const { H, st } = edits({ mode: "accounts" });
  const f = st.farm = farm(); st.sub = "sched";
  for (const view of ["week", "day"]) for (const day of [TODAY, shift(TODAY, 1), shift(TODAY, 2)]) {
    st.fsView = view; st.fsDay = day;
    const html = H.schedHtml(f);
    assert.doesNotMatch(html, /data-ccfill|Fill from Library|data-caladd|Add a Library video/, view + " " + day);
    assert.match(html, new RegExp('<div class="cal-add"><button type="button" data-calupload="' + day + '">Upload your own video</button></div>'), view + " " + day);
  }
  st.fsView = "week"; st.fsDay = shift(TODAY, -7);
  assert.doesNotMatch(H.schedHtml(f), /data-calupload="[^"]*">Upload your own video/, "a past day can't be booked");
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

test("contracts kept: the areas and the scoped styles (28 Dec 2026: the compass, Library and Make are deleted)", () => {
  const { H } = edits();
  assert.deepEqual([...H.areas()], ["home", "farm", "sched", "phones"]);
  assert.doesNotMatch(JS, /function (compassHtml|makeHtml|readyHtml|reviewList)\(/);
  const css = read("css/hq-suite.css"), at = css.indexOf("/* Content compass, Insights, search and calendar gaps");
  assert.ok(at > 0);
  const end = css.indexOf("/* End of Content navigation */", at);
  assert.ok(end > at);
  const block = css.slice(at,end);
  for (const line of block.split("\n").slice(1)) {
    if (!line.trim() || /^(@media|\})/.test(line)) continue;
    assert.match(line, /^\s*#editsBody /, "scoped: " + line.slice(0, 60));
  }
  assert.match(block, /#editsBody \.cc-gap button \{[^}]*min-height:40px/);
  assert.match(block, /#editsBody \.cc-find input \{[^}]*font-size:16px/, "no zoom on an iPhone");
  /* 28 Dec 2026: the stylesheets are kept whole (unused Content rules do no harm); the page no longer draws the compass */
});

test("Calendar only offers uploads to editors who can schedule a video", () => {
  const { H, st } = edits({ mode:"accounts" });
  const f = st.farm = farm();
  st.fsDay = TODAY;
  for (const view of ["week", "month", "day", "list"]) {
    st.fsView = view;
    f.canScheduleOwn = false;
    assert.doesNotMatch(H.schedHtml(f), /data-calupload/, view);
    f.canScheduleOwn = true;
    assert.match(H.schedHtml(f), /data-calupload/, view);
  }
});

test("Closed filters still identify searched text, platform and hidden statuses, each independently removable", () => {
  const { H, st, tap } = edits({ mode:"accounts" });
  const f = st.farm = farm();
  st.sub = "sched"; st.fsDay = TODAY; st.csFocus = "tasks";
  st.ccQ = { sched:'<not-a-tag>' };
  tap("data-csplat","instagram");
  assert.equal(st.csFocus,"");
  tap("data-fmsfilter","posted");
  const html = H.schedHtml(f);
  assert.match(html, /id="csFilters"[^>]+hidden/);
  assert.doesNotMatch(html, /<not-a-tag>/);
  assert.match(html,/Clear “&lt;not-a-tag&gt;”/);
  assert.match(html,/Clear Instagram/);
  assert.match(html,/Clear Hidden · Posted/);
  tap("data-csremove","search");
  assert.equal(st.ccQ.sched,"");
  assert.equal(st.fsPlatform,"instagram");
  assert.equal(st.fsHide.posted,true);
  tap("data-csremove","posted");
  assert.equal(st.fsHide.posted,undefined);
  assert.equal(st.fsPlatform,"instagram");
  tap("data-csremove","app");
  assert.equal(st.fsPlatform,"");
  assert.doesNotMatch(H.schedHtml(f), /class="cs-active"/);
});

test("Cancelled posts never inflate counts, return through a linked edit or appear as skipped tasks", () => {
  const { H, st } = edits({ mode: "accounts" });
  st.sub = "sched";
  st.fsDay = TODAY;
  const f = st.farm = farm();
  f.schedule = [row("valid", "tiktok", TODAY, { edit:"paired" }),
    row("gone", "instagram", TODAY, { status:"cancelled", edit:"paired" }),
    row("missed", "instagram", TODAY, { status:"skipped", kind:"warm" })];
  f.youtube = { rows:[row("held", "youtube", TODAY, { status:"cancelled", kind:"youtube", edit:"paired" })] };
  for (const view of ["day","week","month","list"]) {
    st.fsView = view;
    st.fsTab = "skipped";
    const html = H.schedHtml(f);
    assert.doesNotMatch(html, /Clip gone|Clip held|Cancelled|Same edit across accounts/);
    if (view === "list") assert.match(html, /Skipped <i>1<\/i>/);
    else assert.match(html, /data-csfocus="posts"[^>]*>1 post</);
  }
  assert.equal(f.schedule.length, 3);
});

test("An account that cannot post is never advertised as an opening", () => {
  const { H } = edits({ mode: "accounts" });
  for (const reason of [{posting:{on:false}}, {trackOnly:true}, {autoPaused:true}, {paused:true}, {status:"warming"}]) {
    const accounts = ACCS();
    Object.assign(accounts[0], reason);
    assert.deepEqual(plain(H.calPlats(accounts,accounts[0].id).open), []);
    assert.deepEqual(plain(H.calPlats(accounts,"").open), ["instagram"]);
  }
});
