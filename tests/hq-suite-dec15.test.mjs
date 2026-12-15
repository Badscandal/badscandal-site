/* The HQ suite (15 Dec 2026): rules in js/hq-lib.js (HQLib.suite…), drawn by js/hq-edits.js and js/hq-phone.js.
   What it pins:
   - Now and next: a failed post, a post to verify, a booked post with no fresh report (unconfirmed, never called
     failed) and a late post are four different things; every line opens the calendar already filtered;
   - a phone: cause and recovery steps in words, each account's last check, recent runs; no command is added;
   - Make next: cover from ready stock and the posting pace, review history only from five decisions, missing data
     said; the button opens Create with an editable number; nothing is made or posted from the list;
   - What performed: only views read at the same age are compared, three posts before a group is ranked, and what
     is unknown is counted;
   - the month: open days marked, a day picked in place, suggestions, and several videos moved under ONE server
     preview and ONE confirmation, owner only, never in the sample;
   - the new styles are scoped and sit at the end of the stylesheet.
   Every name and number is made up. No browser, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js"), LIB = read("js/hq-lib.js"), CSS = read("css/hq-suite.css"), PHONE = read("js/hq-phone.js");
await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const NOW = Date.parse("2026-12-15T12:00:00Z"), H1 = 3600000, D1 = 86400000, TODAY = "2026-12-15";
const plain = (x) => JSON.parse(JSON.stringify(x));
const settle = () => new Promise((r) => setImmediate(r));
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const TT = "tiktok:made_up", IG = "instagram:made_up";
const row = (id, acc, h, o = {}) => ({ id, account: acc, platform: acc.split(":")[0], kind: "post", at: NOW + h * H1, day: day(NOW + h * H1), status: "scheduled", edit: "song__movie-dialogue__" + id, hq: true, ...o });
const farm = (o = {}) => ({ now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, phones: [], accounts: [], schedule: [], activity: [], needs: [], ...o });

/* ---------- Now and next: the rule ---------- */

test("now and next: failed, to verify, late and next are kept apart while the farm reports", () => {
  const f = farm({ phones: [{ udid: "p1", name: "Blue iPhone 13", online: true }, { udid: "p2", name: "Red iPhone 12", online: false }], schedule: [
    row("a", IG, 3), row("b", TT, 5, { status: "needs_caption" }), row("c", IG, -2), row("w", TT, 1, { kind: "warm" }),
    row("f", IG, -20, { status: "failed", note: "A pop-up the phone could not close." }),
    row("v", TT, -30, { status: "not_visible" }), row("u", TT, -40, { status: "failed", verified: "unknown" }),
    row("old", IG, -24 * 5, { status: "failed" }), row("run", TT, -0.1, { kind: "warm", status: "in_progress" }),
    row("m", IG, -50, { status: "posted", postedAt: NOW - 50 * H1 }), row("ok", IG, -60, { status: "verified", postedAt: NOW - 60 * H1 }) ] });
  const v = L.suiteNow(f, { mac: { online: true, at: NOW - 60000 } });
  assert.deepEqual(v.failed.map((x) => x.id), ["f"], "only what the phone reported as failed, and only recent");
  assert.deepEqual(v.verify.map((x) => x.id).sort(), ["u", "v"], "not visible, or failed with an unknown check: to verify");
  assert.deepEqual(v.late.map((x) => x.id), ["c"]);
  assert.deepEqual(v.unconfirmed, []);
  assert.deepEqual(v.next.map((x) => [x.id, x.caption]), [["a", "ready"], ["b", "needed"]], "posts only, soonest first");
  assert.deepEqual(v.running.map((x) => x.id), ["run"]);
  assert.deepEqual(v.pending.map((x) => x.id), ["m"], "reported posted over a day ago, not matched");
  assert.equal(v.farm.state, "fresh"); assert.equal(v.mac.state, "fresh"); assert.equal(v.phonesOff, 1);
  assert.equal(v.tone, "bad");
  assert.equal(L.suiteNowHead(v), "1 post failed · 2 to verify");
});

test("now and next: with no fresh farm report a post past its time is unconfirmed, never failed or late", () => {
  const f = farm({ online: false, lastSync: NOW - 3 * H1, schedule: [row("c", IG, -2), row("a", IG, 3)] });
  const v = L.suiteNow(f, {});
  assert.equal(v.farm.state, "stale"); assert.equal(v.farm.age, "3 h");
  assert.deepEqual(v.unconfirmed.map((x) => x.id), ["c"]);
  assert.deepEqual(v.late, []); assert.deepEqual(v.failed, []); assert.deepEqual(v.verify, []);
  assert.equal(v.tone, "warn"); assert.equal(v.mac, null, "no Mac report passed: not guessed");
  assert.equal(L.suiteNowHead(v), "No farm report for 3 h: 1 booked post is unconfirmed, not failed");
  const never = L.suiteNow(farm({ online: false, lastSync: 0 }), { mac: { online: false, at: 0 } });
  assert.equal(never.farm.state, "never"); assert.equal(never.mac.state, "never");
  assert.equal(L.suiteNowHead(never), "The farm has not reported yet");
  assert.equal(L.suiteNow(null), null); assert.equal(L.suiteNow({ error: "x" }), null);
  const calm = L.suiteNow(farm({ schedule: [row("a", IG, 3)] }), { mac: { online: true, at: NOW } });
  assert.equal(calm.tone, "ok"); assert.equal(L.suiteNowHead(calm), "On schedule");
  assert.equal(L.suiteNowHead(L.suiteNow(farm(), {})), "Nothing is booked");
  const many = L.suiteNow(farm({ schedule: Array.from({ length: 8 }, (_, i) => row("n" + i, IG, i + 1)) }), { max: 4 });
  assert.equal(many.next.length, 4); assert.equal(many.more, 4, "what is not listed is counted, not dropped");
});

/* ---------- a phone ---------- */

test("a phone: the cause decides the first step, and an account problem carries its own fix", () => {
  const acc = (id, status, o = {}) => ({ id, label: "@" + id.split(":")[1] + " (" + (id.startsWith("tiktok") ? "TikTok" : "Instagram") + ")", handle: id.split(":")[1], platform: id.split(":")[0], phone: "p1", status, ...o });
  const f = farm({ accounts: [acc(TT, "signed_out"), acc(IG, "restricted", { switches: { autoAppeal: true }, health: { at: NOW - 2 * H1, status: "failed", text: "Restricted." } })],
    schedule: [row("x", TT, -1, { status: "failed" })],
    activity: [{ id: "1", account: TT, at: NOW - H1, kind: "warming", status: "completed", text: "Watched 20 videos." }, { id: "2", account: IG, at: NOW - 2 * H1, kind: "health", status: "failed", text: "Restricted." }, { id: "3", account: "tiktok:other", at: NOW, kind: "post", status: "completed" }] });
  const p = { udid: "p1", name: "Blue iPhone 13", online: false, wifi: true, battery: 12, charging: false, log: [{ at: NOW - H1, tone: "bad", what: "A pop-up stayed open." }, { at: NOW - 90 * H1, tone: "bad", what: "Old." }, { at: NOW - H1, tone: "ok", what: "Fixed." }] };
  const v = L.suitePhone(p, f, { today: TODAY });
  assert.deepEqual(v.causes.map((c) => c.key), ["offline", "wifi", "battery", "account", "account", "runs", "log"]);
  assert.match(v.causes[0].what, /The Mac is reporting, so it is this phone or its cable/);
  assert.match(v.causes[0].steps[0], /cable/);
  assert.match(v.causes[3].what, /@made_up \(TikTok\) is signed out\. Its posts are paused\./);
  assert.match(v.causes[3].steps[0], /sign the account in again/);
  assert.equal(v.causes[4].who, "phone", "auto-appeal: the phone handles it");
  assert.equal(v.causes[3].who, "you");
  assert.deepEqual(v.checks.map((c) => c.state), ["none", "bad"]);
  assert.deepEqual(v.runs.map((r) => r.id), ["1", "2"], "this phone's accounts only, newest first");
  /* the whole farm quiet: start with the Mac, not the phone */
  const quiet = L.suitePhone({ udid: "p1", online: false }, farm({ online: false, lastSync: NOW - 5 * H1 }), {});
  assert.match(quiet.causes[0].what, /whole farm is quiet \(last report 5 h ago\)\. Start with the Mac mini/);
  /* nothing wrong; a check older than a day and a half is overdue, not fine */
  const fine = L.suitePhone({ udid: "p1", online: true, battery: 90 }, farm({ accounts: [acc(TT, "posting", { health: { at: NOW - H1, status: "completed", text: "No restrictions." } }), acc(IG, "posting", { health: { at: NOW - 40 * H1, status: "completed", text: "No restrictions." } })] }), {});
  assert.deepEqual(fine.causes, []); assert.deepEqual(fine.checks.map((c) => c.state), ["ok", "stale"]);
});

test("a Mac check: stale or errored evidence is said as such, never as failed work", () => {
  assert.match(L.suiteCheckWhy("stale", { minutes: 30 }, { at: 1 }), /expected every 30 min.*unconfirmed, not failed/);
  assert.match(L.suiteCheckWhy("error", {}, {}), /a fault in the check, not proof that the work failed/);
  assert.match(L.suiteCheckWhy("offline", {}, { at: 0 }), /has not reported yet.*the phones post without it/);
  assert.match(L.suiteCheckWhy("offline", {}, { at: 5 }), /has stopped reporting/);
  assert.match(L.suiteCheckWhy("paused", {}, {}), /Posting and bookings are not affected/);
  assert.equal(L.suiteCheckWhy("ok", {}, {}), "");
  assert.match(PHONE, /HQLib\.suiteCheckWhy\(s,j,info\)/);
  /* 15 Dec 2026 (clarity round 4): the parent's hq-phone.js now withholds the report after a failed refresh; the
     contract this page relies on is unchanged: null, or { online, at } */
  assert.match(PHONE, /info:function\(\)\{return info[^}]*\{online:[^,]+,at:Number\(info\.at\)\|\|0\}:null;\}/);
  assert.match(PHONE, /if \(window\.HQEdits && HQEdits\.nowCard\) status \+= HQEdits\.nowCard\("home"\);/);
});

/* ---------- Make next ---------- */

test("make next: cover is ready stock against the posting pace; review counts only from five decisions", () => {
  const banks = [{ id: "movie", name: "Movie edits", ready: 3, threshold: 5, low: true }, { id: "stock", name: "Female power", ready: 30, threshold: 5 }, { id: "anime", name: "Anime Edits", ready: 0, threshold: 4, low: true },
    { id: "lines", name: "Brazil", ready: 2, threshold: 5, low: true }, { id: "unsorted", name: "Unsorted", ready: 9 }, { id: "old", name: "Old", ready: 1, retired: true }];
  const takers = [{ styles: ["movie"], perDay: 2 }, { styles: ["movie", "stock"], perDay: 1 }, { styles: ["lines"], perDay: null }];
  const rows = L.suiteMakeNext({ banks, takers, approvals: { movie: { a: 20, r: 3 }, stock: { a: 2, r: 1 } } });
  assert.deepEqual(rows.map((r) => r.id), ["movie", "lines", "stock", "anime"], "least cover first; unused last; Unsorted and retired never");
  const m = rows[0];
  assert.equal(m.perDay, 2.5); assert.equal(m.cover, 1); assert.equal(m.need, 15); assert.equal(m.tone, "bad");
  assert.equal(m.why, "3 ready covers 1 day at 2.5 a day.");
  assert.deepEqual(m.approval, { rate: 87, n: 23 });
  const s = rows.find((r) => r.id === "stock");
  assert.equal(s.cover, 60); assert.equal(s.need, 0); assert.equal(s.tone, "ok");
  assert.equal(s.approval, null, "three decisions say nothing yet"); assert.equal(s.decisions, 3);
  const l = rows.find((r) => r.id === "lines");
  assert.equal(l.perDay, null); assert.equal(l.cover, null, "pace unknown: cover is unknown, not zero");
  assert.equal(l.need, 3, "only the owner's own low-stock line is used"); assert.match(l.why, /pace is not known yet/);
  const a = rows.find((r) => r.id === "anime");
  assert.equal(a.tone, "idle"); assert.equal(a.need, 0); assert.match(a.why, /No account posts this category/);
  assert.deepEqual(L.suiteApprovals({ styles: [{ key: "movie-card · serif", approved: 4, rejected: 1 }, { key: "movie-dialogue", approved: 2, rejected: 0 }, { key: "nope", approved: 9, rejected: 9 }] }, (st) => (/^movie-/.test(st) ? "movie" : "")), { movie: { a: 6, r: 1 } });
  assert.deepEqual(L.suiteApprovals(null, () => "x"), {});
});

/* ---------- What performed ---------- */

test("what performed: only same-age readings, three posts before a group is ranked, unknowns counted", () => {
  const post = (id, edit, acc, h, views, o = {}) => ({ id, edit, account: acc, platform: acc.split(":")[0], kind: "post", status: "verified", postedAt: NOW - h * H1, at: NOW - h * H1, measures: views == null ? undefined : { "24h": { views } }, stats: { views: 999999 }, ...o });
  const rows = [
    post("1", "songa__movie-dialogue__x1", IG, 100, 1000), post("2", "songa__movie-dialogue__x2", IG, 124, 3000), post("3", "songa__movie-glow__x3", IG, 148, 2000),
    post("4", "songb__stock-badgirl__x4", TT, 172, 9000), post("5", "songb__stock-badgirl__x5", TT, 196, 500),
    post("6", "songa__movie-dialogue__x1", TT, 100, 4000), post("7", "holiday.mp4", IG, 220, 700),
    post("8", "songa__movie-dialogue__x8", IG, 20, null), post("9", "songa__movie-dialogue__x9", IG, 90, null),
    post("10", "songa__movie-dialogue__x10", IG, 5, 77, { status: "scheduled", postedAt: 0 }), { id: "w", kind: "warm", account: IG, status: "completed" },
    post("11", "songa__movie-dialogue__x11", IG, 300, 2500, { measures: { "24h": { views: 2500 }, "7d": { views: 8000 } } }) ];
  const groupOf = (s) => (/^movie-/.test(s) ? "movie" : s === "stock-badgirl" ? "stock" : "");
  const v = L.suitePerf(rows, { now: NOW, groupOf });
  assert.equal(v.measure, "24h"); assert.equal(v.n, 8); assert.equal(v.median, 2250);
  assert.deepEqual(v.unknown, { waiting: 1, unread: 1, source: 1 }, "too new, never read at that age, and an upload with no song or category");
  const cat = v.dims.category;
  assert.deepEqual(cat.map((r) => [r.key, r.n, r.median, r.comparable]), [["movie", 5, 2500, true], ["stock", 2, 4750, false]], "two posts are shown but never ranked above five");
  assert.equal(cat[0].vs, 1.11); assert.equal(cat[1].vs, null);
  assert.deepEqual(v.dims.song.map((r) => [r.key, r.n]), [["songa", 5], ["songb", 2]]);
  assert.deepEqual(v.dims.app.map((r) => [r.key, r.n, r.comparable]), [["tiktok", 3, true], ["instagram", 5, true]], "ranked by the typical post, not by how many");
  assert.deepEqual(v.dims.edit.map((r) => [r.key, r.n]), [["songa__movie-dialogue__x1", 2]], "an edit is a group only when it went out more than once");
  assert.ok(v.dims.time.every((r) => / · \d\d–\d\d$/.test(r.key)));
  assert.ok(!JSON.stringify(v).includes("999999"), "the latest running total is never mixed in");
  const week = L.suitePerf(rows, { now: NOW, measure: "7d", groupOf });
  assert.equal(week.n, 1); assert.equal(week.enough, false); assert.equal(week.median, 8000);
  assert.equal(L.suitePerf([], {}).median, null); assert.equal(L.suitePerf([], {}).n, 0);
});

/* ---------- the page ---------- */

class Clock extends Date {
  constructor(...a) { super(...(a.length ? a : [Clock.now()])); }
  static now() { return NOW; }
}
function page({ sample = false, me = { owner: true }, ws = "farm" } = {}) {
  const mem = {}, on = {}, calls = [], answers = [], sel = [];
  let current = ws;
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true, activeElement: null };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me, getJSON: () => new Promise(() => {}), postJSON: (url, body) => { calls.push({ url, body: plain(body) }); const a = answers.shift(); return Promise.resolve(a || { s: 200, j: { ok: false, changes: [] } }); } },
    HQWorkspace: { current: () => current, mode: () => (current === "farm" ? "accounts" : "content"), select(n) { sel.push(n); current = "farm"; } },
    HQOperators: { info: () => ({ online: true, at: NOW - 60000 }), place: () => "" } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined, fetch: () => new Promise(() => {}) };
  win.window = win; win.document = doc; ctx.Date = Clock;
  ctx.HQOperators = win.HQOperators;
  vm.createContext(ctx); vm.runInContext(LIB, ctx); win.HQLib = ctx.HQLib; vm.runInContext(JS, ctx);
  const E = win.HQEdits, st = E.state();
  const fire = (type, t) => { for (const fn of on[type] || []) fn({ target: t, key: t.key, preventDefault() {} }); };
  const click = (attrs) => { const t = { hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null) }; t.closest = (s) => (Object.keys(attrs).some((k) => s.includes("[" + k + "]")) ? t : null); fire("click", t); };
  const change = (attr, key, value) => fire("change", { value, hasAttribute: (k) => k === attr, getAttribute: (k) => (k === attr ? key : null) });
  return { E, S: E.suite, st, doc, calls, answers, sel, click, change };
}
const ACCS = [{ id: TT, label: "@made_up (TikTok)", handle: "made_up", platform: "tiktok", page: "pg1", phone: "p1", status: "posting", posting: { everyDays: 1, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 }, postDay: 20, health: { at: NOW - H1, status: "completed", text: "No restrictions." } },
  { id: IG, label: "@made_up (Instagram)", handle: "made_up", platform: "instagram", page: "pg1", phone: "p1", status: "signed_out", posting: { everyDays: 1, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 3 }, postDay: 3 }];

test("the card: failed and unconfirmed read differently, and every line opens the calendar on that day and account", () => {
  const p = page();
  p.st.farm = farm({ accounts: ACCS, phones: [{ udid: "p1", name: "Blue iPhone 13", online: true }], schedule: [row("a", IG, 3), row("f", IG, -20, { status: "failed", note: "A pop-up." }), row("v", TT, -30, { status: "not_visible" })] });
  const home = p.S.nowHtml("home");
  assert.match(home, /^<div data-su-now="home"><section class="wscard su-now t-bad" aria-label="Now and next">/);
  assert.match(home, /<p class="su-head t-bad"><i><\/i><span>1 post failed · 1 to verify<\/span><\/p>/);
  assert.match(home, /<h3>Failed · 1<\/h3><p class="dmeta">The phone reported these as failed\. Look at the profile before any retry\.<\/p>/);
  assert.match(home, /<h3>To verify · 1<\/h3><p class="dmeta">The phone could not confirm these\. They may be live: check the profile\.<\/p>/);
  assert.match(home, new RegExp('<button type="button" class="su-row t-bad" data-sugo="sched" data-suday="' + day(NOW - 20 * H1) + '" data-suacc="instagram:made_up">'));
  assert.match(home, /<li class="f-fresh"><i><\/i>Farm reporting<\/li>/);
  assert.match(home, /data-sugo="phones"><i><\/i>1 of 1 phone online ›/);
  assert.match(home, /Studio Mac reporting/);
  assert.match(home, /<h3>Next posts · 1<\/h3>/);
  assert.doesNotMatch(home, /disabled|data-fmretry|data-fmnow|data-fmcancel/, "it links; it never retries, posts or cancels");
  const acc = p.S.nowHtml("accounts");
  assert.doesNotMatch(acc, /Next posts/, "Accounts Home has its own Coming up");
  assert.doesNotMatch(acc, /Failed · |To verify · |su-head/, "and its Needs you already lists each failed post: it is not said twice");
  assert.equal(p.E.homeNeeds().filter((n) => /failed|isn't visible/.test(n.text)).length, 2, "the two posts are in Needs you, once each");
  /* 15 Dec 2026 (clarity round 2): on Accounts Home the farm light above the card already says the farm is reporting,
     so with nothing unconfirmed, late or unmatched the card is not drawn at all (it was a card of three chips) */
  assert.equal(acc, '<div data-su-now="accounts"></div>');
  assert.doesNotMatch(acc, /Farm reporting|Studio Mac/);
  assert.match(p.E.homeLiveHtml(), /data-su-now="accounts"/);
  /* a silent farm */
  p.st.farm = farm({ online: false, lastSync: NOW - 3 * H1, schedule: [row("c", IG, -2)] });
  const quiet = p.S.nowHtml("home");
  assert.match(quiet, /No farm report for 3 h: 1 booked post is unconfirmed, not failed/);
  assert.match(quiet, /<h3>Unconfirmed · 1<\/h3><p class="dmeta">Past their time with no farm report since\. Not failed: unknown until the farm reports\.<\/p>/);
  assert.match(quiet, /<li class="f-stale"><i><\/i>Farm silent for 3 h<\/li>/);
  assert.doesNotMatch(quiet, /<h3>Failed|<h3>Late/);
  assert.match(p.S.nowHtml("accounts"), /<p class="su-head t-warn"><i><\/i><span>No farm report for 3 h: 1 booked post is unconfirmed, not failed<\/span>/, "what Needs you has no line for is said on Accounts Home too");
  p.st.farm = { error: "x" };
  assert.match(p.S.nowHtml("home"), /could not be read, so nothing here is confirmed.*data-surefresh/);
  p.st.farm = null;
  assert.match(p.S.nowHtml("home"), /Checking the farm…/);
});

test("a line on BADSCANDAL Home switches to Accounts and lands on the filtered day; a group's All lands on its list", () => {
  const p = page({ ws: "badscandal" });
  p.st.farm = farm({ accounts: ACCS });
  p.st.fsPlatform = "tiktok"; p.st.csPhone = "p9"; p.st.fsHide = { posted: true };
  p.click({ "data-sugo": "sched", "data-suday": "2026-12-14", "data-suacc": IG });
  assert.deepEqual(p.sel, ["accounts"]);
  assert.equal(p.st.sub, "sched"); assert.equal(p.st.fsView, "day"); assert.equal(p.st.fsDay, "2026-12-14"); assert.equal(p.st.fsAcc, IG);
  assert.equal(p.st.fsPlatform, ""); assert.equal(p.st.csPhone, ""); assert.deepEqual(plain(p.st.fsHide), {}, "old filters would hide the row");
  p.click({ "data-sugo": "sched", "data-sutab": "failed" });
  assert.equal(p.st.fsView, "list"); assert.equal(p.st.fsTab, "failed"); assert.equal(p.st.fsAcc, "");
  p.click({ "data-sugo": "phones" }); assert.equal(p.st.sub, "phones");
  const before = p.st.sub; p.click({ "data-sugo": "nowhere" }); assert.equal(p.st.sub, before, "an unknown place is ignored");
  assert.equal(p.calls.length, 0, "navigation writes nothing");
});

test("a phone card: what to do, each account's check and recent runs; only links to controls that exist", () => {
  const p = page();
  const f = farm({ accounts: ACCS, activity: [{ id: "1", account: TT, at: NOW - H1, kind: "warming", status: "completed", text: "Watched 20 videos." }], schedule: [] });
  p.st.farm = f;
  const html = p.E.phoneCard({ udid: "p1", name: "Blue iPhone13", online: true, battery: 80, charging: true, accounts: [TT, IG] }, f);
  const fix = html.slice(html.indexOf('<div class="su-fix">'), html.indexOf('<div class="fmplog">'));
  assert.ok(fix.length > 100, "between the phone's facts and its log");
  /* 15 Dec 2026 (clarity round 2): the heading counts what there is to do; checks are a fold that is open, and says so,
     when any is not confirmed; the "who runs this" sentence is said once for the page, not on each card */
  assert.match(fix, /<h3 class="fmplh">What to do · 1<\/h3><ol class="su-causes"><li class="t-bad"><p><b>@made_up \(Instagram\) is signed out\. Its posts are paused\.<\/b><\/p><ol><li>Open the app on this phone and sign the account in again\.<\/li>/);
  assert.match(fix, /<small>Needs you at the phone\.<\/small><button type="button" class="fm-text" data-fmacc="instagram:made_up">Open the account ›<\/button>/);
  /* 15 Dec 2026 (clarity round 3): the separate "Account checks" list is gone (it listed the accounts a second time):
     each account's own row carries its last health check */
  assert.doesNotMatch(fix, /Account checks|su-checksf/);
  assert.match(html, /data-fmacc="tiktok:made_up">[\s\S]*?<\/button><p class="su-chk c-ok"><span>Health check<\/span>1 h ago · No restrictions\.<\/p><\/li>/);
  assert.match(html, /data-fmacc="instagram:made_up">[\s\S]*?<\/button><p class="su-chk c-none"><span>Health check<\/span>None reported yet<\/p><\/li>/);
  assert.equal((html.match(/class="fmphacc"/g) || []).length, 2, "each account is a row once");
  assert.match(fix, /<summary>Recent runs · 1<\/summary><ol><li><time>Today 11:00<\/time><span><b>Warm-up<\/b> @made_up · done<small>Watched 20 videos\.<\/small>/);
  assert.doesNotMatch(fix, /Pause or resume an account on its own page\./);
  assert.equal((p.E.phonesListHtml({ ...f, phones: [{ udid: "p1", name: "Blue iPhone13", online: true, accounts: [TT, IG] }, { udid: "p2", name: "Red iPhone12", online: true }] }).match(/Pause or resume an account on its own page\./g) || []).length, 1, "once for the page");
  /* 15 Dec 2026 (clarity round 3): green only on fresh positive evidence. Stale or missing checks are "not confirmed",
     with no green mark, and never "nothing to fix" */
  const okAcc = (id, ago) => ({ ...ACCS[0], id, status: "posting", health: { at: NOW - ago * H1, status: "completed", text: "No restrictions." } });
  const fresh = p.S.phoneFixHtml({ udid: "p1", online: true, accounts: [TT] }, farm({ accounts: [okAcc(TT, 2)] }));
  assert.match(fresh, /<p class="su-clear"><i aria-hidden="true"><\/i>Nothing to fix: every account check is recent and clear\.<\/p>/);
  const oldFarm = farm({ accounts: [okAcc(TT, 40)] });
  const old = p.S.phoneFixHtml({ udid: "p1", online: true, accounts: [TT] }, oldFarm);
  assert.doesNotMatch(old, /su-clear|Nothing to fix/);
  /* 15 Dec 2026 (clarity round 4): the same fact in one short line (it was two sentences) */
  assert.match(old, /<p class="su-unsure"><i aria-hidden="true"><\/i>Waiting for 1 of 1 account check\. No fault reported\.<\/p>/);
  assert.match(p.E.phoneCard({ udid: "p1", name: "x", online: true, accounts: [TT] }, oldFarm), /<p class="su-chk c-stale"><span>Health check<\/span>Stale: last one 40 h ago · then: No restrictions\.<\/p>/);
  const none = p.S.phoneFixHtml({ udid: "p1", online: true, accounts: [TT, IG] }, farm({ accounts: [okAcc(TT, 2), { ...ACCS[0], id: IG, platform: "instagram", status: "posting", health: null }] }));
  assert.match(none, /Waiting for 1 of 2 account checks\. No fault reported\./);
  const controls = [...fix.matchAll(/data-[a-z]+(?==)/g)].map((m) => m[0]).filter((v, i, a) => a.indexOf(v) === i);
  assert.deepEqual(controls, ["data-fmacc"], "no new command: the only control opens the account");
  assert.doesNotMatch(fix, /disabled/);
  /* the card's own Wi-Fi line and its log already say those: not repeated as causes */
  const wifi = p.S.phoneFixHtml({ udid: "p9", name: "x", online: true, wifi: true, log: [{ at: NOW - H1, tone: "bad", what: "A pop-up stayed open." }] }, farm());
  assert.doesNotMatch(wifi, /Wi-Fi|pop-up|su-clear|su-unsure|What to do/, "no accounts on it: nothing is claimed either way");
  assert.deepEqual(L.suitePhone({ online: true, wifi: true }, farm(), { skip: ["wifi"] }).causes, []);
  const calm = p.S.phoneFixHtml({ udid: "p2", name: "x", online: true }, farm());
  assert.equal(calm, '<div class="su-fix"></div>', "a phone with no account: no claim, green or otherwise");
});

const POSTS = { items: [{ id: "songa__movie-dialogue__r1", group: "movie" }, { id: "songa__movie-dialogue__r2", group: "movie" }, { id: "x__stock-badgirl__r3", group: "stock" }],
  banks: [{ id: "movie", name: "Movie edits", threshold: 5 }, { id: "stock", name: "Female power (English)", threshold: 0 }, { id: "unsorted", name: "Unsorted" }], taken: [] };
const SETUP = { pages: [{ id: "pg1", name: "Movie edits", styles: ["movie"] }, { id: "pg2", name: "Not set", notSet: true, styles: ["stock"] }] };

test("Make next on Create: the number is a default on the form, missing data is said, nothing is disabled or sent", () => {
  const p = page();
  p.st.sub = "make";
  assert.match(p.S.makeNextHtml(), /Reading the Library and the accounts…/);
  p.st.posts = plain(POSTS); p.st.setup = plain(SETUP);
  let html = p.S.makeNextHtml();
  assert.match(html, /The farm has not answered, so posting pace is unknown\. Review history is not loaded\./);
  assert.match(html, /<li class="t-warn"><div><b>Movie edits<\/b><small>Posting pace is not known yet\. Under your low-stock line of 5\.<\/small><small class="su-hist">Review: no decisions yet<\/small><\/div><button type="button" class="copybtn" data-sumake="movie" data-sun="3">Make 3 ›<\/button>/);
  p.st.farm = farm({ accounts: ACCS });
  p.st.scores = { total: 9, styles: [{ key: "movie-dialogue", approved: 7, rejected: 2 }] };
  assert.deepEqual(plain(p.S.takers()), [{ id: "pg1", styles: ["movie"], perDay: 2 }], "the niche's posting phone account sets the pace; a signed-out one and a niche not set do not");
  html = p.S.makeNextHtml();
  assert.match(html, /<li class="t-bad"><div><b>Movie edits<\/b><small>2 ready covers 1 day at 2 a day\.<\/small><small class="su-hist">78% approved in review · 9 decisions<\/small><\/div><button type="button" class="edok" data-sumake="movie" data-sun="12">Make 12 ›<\/button>/);
  /* 15 Dec 2026 (clarity round 2): what needs making is listed with its button; covered and unused categories fold
     under it, so the chooser is on a phone's first screen. Above the card two buttons lead to Jobs and Film downloads. */
  assert.match(html, /<details class="fold su-mkrest"><summary>1 more · covered or not used<\/summary><ul class="su-mk"><li class="t-idle"><div><b>Female power \(English\)<\/b><small>No account posts this category, so nothing is waiting for it\.<\/small>[\s\S]*?<span class="su-state">Not used<\/span>/);
  assert.ok(html.indexOf("Make 12") < html.indexOf("su-mkrest"), "the one with a button comes first, outside the fold");
  assert.doesNotMatch(html, /Unsorted|disabled/);
  assert.match(html, /Stock against 7 days of posting\. Change the number on the form\./); /* 15 Dec 2026 (clarity round 4): shorter */
  assert.match(p.S.mainHtml(), /^<div id="suMakeNext"><nav class="su-jump" aria-label="On this page"><button type="button" data-mkjump="edJobs">Jobs<\/button><button type="button" data-mkjump="fmDl">Film downloads<\/button><\/nav><section class="wscard su-make" aria-label="Make next">/);
  p.st.overview = { jobs: [{ state: "rendering" }, { state: "queued" }, { state: "failed" }, { state: "done" }] };
  assert.match(p.S.makeJumpHtml(), /data-mkjump="edJobs">Jobs · 2 going · 1 failed</);
  p.st.overview = null;
  p.click({ "data-sumake": "movie", "data-sun": "12" });
  assert.equal(p.st.mk.group, "movie"); assert.equal(p.st.mk.n, 12); assert.equal(p.st.sub, "make");
  assert.equal(p.calls.length, 0, "opening Create asks for nothing to be made");
  p.st.posts = { error: "x" };
  assert.match(p.S.makeNextHtml(), /could not be read, so cover is unknown/);
});

test("Insights: What performed sits under the numbers, switches age, and says what it cannot know", () => {
  const p = page();
  const post = (id, edit, h, views) => ({ id, edit, account: IG, platform: "instagram", kind: "post", status: "verified", postedAt: NOW - h * H1, at: NOW - h * H1, measures: { "24h": { views } } });
  p.st.farm = farm({ accounts: ACCS, schedule: [post("1", "songa__movie-dialogue__x1", 100, 1000), post("2", "songa__movie-dialogue__x2", 124, 3000), post("3", "songa__movie-glow__x3", 148, 2000), post("4", "clip.mp4", 60, 400), { ...post("5", "songa__movie-glow__x5", 10, 0), measures: undefined }] });
  p.st.scores = { total: 4, rate: 75 };
  const html = p.E.insightsHtml();
  assert.match(html, /<\/dl><div class="su-perf">/);
  assert.match(html, /<button type="button" data-superf="24h" aria-pressed="true">24 hours<\/button><button type="button" data-superf="7d" aria-pressed="false">7 days<\/button>/);
  assert.match(html, /Views as read 24 hours after posting, so every post is compared at the same age\. 4 posts measured · typical 1\.5K views \(the middle one\)\./);
  assert.match(html, /<caption>By category<\/caption>[\s\S]*?<th scope="row">Movie edits<\/th><td>3<\/td><td>2K <small>1K–3K<\/small><\/td><td>1\.33×<\/td>/);
  assert.match(html, /<caption>By posting time · UTC<\/caption>/);
  assert.match(html, /Not counted or not known: 1 too new to read · 1 uploaded video with no song or category on record\. Views by hook are unknown: a booking does not record the hook\./);
  // Chromium keeps focus on a clicked button. User-initiated changes must still repaint the panel.
  const panel = { innerHTML: html, contains: () => true };
  p.doc.getElementById = id => id === "ccIns" ? panel : id === "ccNav" ? {querySelectorAll: () => []} : null;
  p.doc.activeElement = {};
  p.click({ "data-superf": "7d" });
  assert.match(panel.innerHTML, /data-superf="7d" aria-pressed="true"/);
  assert.equal(p.st.suPerf, "7d");
  assert.match(p.E.insightsHtml(), /No readings yet for 7 days after posting\./);
  assert.doesNotMatch(p.E.insightsHtml(), /<table/);
});

/* ---------- the month and several moves ---------- */

function monthPage(o) {
  const p = page(o);
  const acc = [{ ...ACCS[0] }, { ...ACCS[1], status: "posting" }];
  p.st.farm = farm({ accounts: acc, canManageStudio: true, schedule: [
    row("a", TT, 26, { edit: "edit-a", caption: "x" }), row("a2", IG, 27, { edit: "edit-a", caption: "x" }),
    row("b", TT, 24 * 4, { edit: "edit-b" }), row("c", TT, 24 * 8, { edit: "edit-c" }),
    row("soon", TT, 24 * 2, { edit: "edit-soon", frozen: true }), row("gone", TT, -24, { edit: "edit-gone", status: "verified" }) ] });
  p.st.sub = "sched"; p.st.fsView = "month"; p.st.fsDay = "2026-12-18";
  return p;
}

test("the month: open days are marked and named, a day is picked in place with its agenda, and open days are suggested", () => {
  const p = monthPage();
  const html = p.E.schedHtml(p.st.farm);
  assert.match(html, /<div class="fmmonth" role="group" aria-label="2026-12">/);
  assert.match(html, /class="fmmday su-gap" data-csday="2026-12-18" aria-pressed="true" aria-label="Fri 18 Dec: 0 items, open: TikTok · Instagram"/);
  assert.match(html, /class="fmmday fmtoday su-gap" data-csday="2026-12-15" aria-pressed="false" aria-current="date"/);
  assert.match(html, /class="fmmday" data-csday="2026-12-14" aria-pressed="false" aria-label="Mon 14 Dec: 1 item"/, "a past day is never called open");
  assert.match(html, /class="fmmday su-gap" data-csday="2026-12-19" aria-pressed="false" aria-label="Sat 19 Dec: 1 item, open: Instagram"/);
  assert.match(html, /class="fmmday" data-csday="2026-12-16" aria-pressed="false" aria-label="Wed 16 Dec: 2 items"/, "both apps booked: not open");
  assert.match(html, /open days this month · ringed/);
  assert.match(html, /<div class="su-sugg" role="group" aria-label="Suggested open days"><b>Next open days<\/b><button type="button" data-csday="2026-12-15" aria-pressed="false"><span>Tue 15 Dec<\/span><small>TikTok · Instagram<\/small><\/button>/);
  assert.match(html, /<div class="cs-head"><strong>Fri 18 Dec<\/strong>/, "the picked day's agenda is under the grid");
  assert.match(html, /data-caladd="2026-12-18"|data-ccfill="2026-12-18"/, "with the same planning buttons as the week");
  assert.match(html, /<button type="button" class="copybtn" data-calbatch="1">Move several videos<\/button>/);
  assert.deepEqual(plain(p.S.openDays(p.st.farm.schedule, { all: ["tiktok"], open: ["tiktok"] }, 3)).map((x) => x.day), ["2026-12-15", "2026-12-18", "2026-12-20"]);
  assert.deepEqual(plain(p.S.openDays(p.st.farm.schedule, null, 3)), [], "while searching no day is called open");
  /* another month in view: no agenda for a day that is not on the grid, and nothing to move there */
  p.st.fsDay = "2027-03-10";
  const far = p.E.schedHtml(p.st.farm);
  assert.match(far, /March 2027/); assert.doesNotMatch(far, /data-calbatch/);
});

test("several moves: offered to the owner only, never in the sample, and only for videos that can still move", () => {
  const p = monthPage();
  assert.deepEqual(plain(p.S.batchItems()).map((x) => [x.edit, x.from]), [["edit-a", "2026-12-16"], ["edit-b", "2026-12-19"], ["edit-c", "2026-12-23"]], "one line per video; a frozen or posted one is not offered");
  for (const o of [{ sample: true }, { me: { owner: false } }]) {
    const q = monthPage(o);
    assert.deepEqual(plain(q.S.batchItems()), []);
    assert.doesNotMatch(q.E.schedHtml(q.st.farm), /data-calbatch/);
    assert.equal(q.S.batchOpen(), false);
    q.click({ "data-calbatch": "1" });
    assert.equal(q.st.cal, undefined); assert.equal(q.calls.length, 0);
  }
});

test("several moves: one server preview for all of them, in an order it can apply, then exactly that preview is confirmed", async () => {
  const p = monthPage();
  assert.deepEqual(plain(p.S.batchMoves([{ edit: "a", from: "2026-12-10", day: "2026-12-17" }, { edit: "b", from: "2026-12-17", day: "2026-12-24" }, { edit: "c", from: "2026-12-24", day: "2026-12-31" }, { edit: "d", from: "2026-12-20", day: "2026-12-20" }])),
    [{ edit: "c", day: "2026-12-31" }, { edit: "b", day: "2026-12-24" }, { edit: "a", day: "2026-12-17" }], "a video leaves a day before another arrives on it; an unchanged one is left out");
  assert.equal(p.S.batchMoves([{ edit: "a", from: "1", day: "2" }, { edit: "b", from: "2", day: "1" }]).length, 2, "a straight swap still ends: the server refuses it");
  p.click({ "data-calbatch": "1" });
  assert.equal(p.st.cal.batch, true);
  let html = p.E.cal.html();
  assert.match(html, /<h2 id="calTitle">Move several videos<\/h2>/);
  assert.match(html, /<input type="date" data-calbday="edit-a" min="2026-12-15" value="2026-12-16" aria-label="New day for [^"]+">/);
  assert.match(html, /Change the day of at least two videos\. For one video, use Move on its own row\./);
  assert.match(html, /data-calgo="1" disabled/);
  assert.doesNotMatch(html, /data-calday=|data-caldate/, "the single-video day picker is not shown");
  assert.equal(p.calls.length, 0, "opening asks for nothing");
  p.change("data-calbday", "edit-a", "2026-12-19");
  assert.equal(p.calls.length, 0, "one changed video is not a batch");
  p.answers.push({ s: 200, j: { ok: true, rev: "r".repeat(64), applied: false, summary: "Move 2 videos and keep their linked accounts together?", changes: [
    { edit: "edit-b", title: "B", app: "tiktok", account: TT, kind: "move", from: { day: "2026-12-19", at: "12:00" }, to: { day: "2026-12-26", at: "12:00" } },
    { edit: "edit-a", title: "A", app: "tiktok", account: TT, kind: "move", from: { day: "2026-12-16", at: "14:00" }, to: { day: "2026-12-19", at: "14:00" } }], displaced: [], locked: [], youtube: [], holds: [], warnings: [], refusal: null } });
  p.click({ "data-calbweek": "edit-b" });
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].url, "/api/edits/calendar/plan");
  assert.deepEqual(p.calls[0].body, { op: "batch", moves: [{ edit: "edit-b", day: "2026-12-26" }, { edit: "edit-a", day: "2026-12-19" }] });
  await settle();
  html = p.E.cal.html();
  assert.match(html, /<p class="cal-sum">Move 2 videos and keep their linked accounts together\?<\/p>/);
  assert.match(html, /Sat 19 Dec 12:00 <i aria-hidden="true">→<\/i><span class="cal-sr"> moves to <\/span> Sat 26 Dec 12:00/);
  assert.doesNotMatch(html, /data-calgo="1" disabled/);
  assert.match(html, /data-calbkeep="edit-a"/);
  p.answers.push({ s: 200, j: { ok: true, applied: true, rev: "r".repeat(64), summary: "Moved 2 videos.", changes: [] } });
  p.click({ "data-calgo": "1" });
  assert.equal(p.calls[1].url, "/api/edits/calendar/apply");
  assert.deepEqual(p.calls[1].body, { op: "batch", moves: [{ edit: "edit-b", day: "2026-12-26" }, { edit: "edit-a", day: "2026-12-19" }], rev: "r".repeat(64) });
  await settle();
  assert.equal(p.st.cal, null); assert.equal(p.st.fMsg.text, "✓ Moved 2 videos.");
});

test("several moves: the server's refusal is shown in its words and nothing can be confirmed", async () => {
  const p = monthPage();
  p.click({ "data-calbatch": "1" });
  p.change("data-calbday", "edit-a", "2026-12-19");
  p.answers.push({ s: 200, j: { ok: false, rev: "", applied: false, summary: "A: That day is taken for its accounts. Move it on its own to choose what gives way.", changes: [], displaced: [], locked: [], youtube: [], holds: [], warnings: [],
    refusal: { code: "occupied", text: "A: That day is taken for its accounts. Move it on its own to choose what gives way." }, failed: "edit-a" } });
  p.change("data-calbday", "edit-c", "2026-12-30");
  await settle();
  const html = p.E.cal.html();
  assert.match(html, /<p class="cal-warn" role="alert">A: That day is taken for its accounts\. Move it on its own to choose what gives way\.<\/p>/);
  assert.match(html, /data-calgo="1" disabled/);
  p.click({ "data-calgo": "1" });
  assert.equal(p.calls.length, 1, "a refused plan is never applied");
  /* Keep puts a video back; under two moves nothing more is asked */
  p.click({ "data-calbkeep": "edit-c" });
  assert.equal(p.calls.length, 1);
  assert.match(p.E.cal.html(), /Change the day of at least two videos/);
});

/* ---------- styles ---------- */

test("the suite's styles: after the calendar block, scoped, phone layout, 44px targets, no small text", () => {
  const at = CSS.indexOf("/* Suite (15 Dec 2026)");
  assert.ok(at > CSS.indexOf("/* ---- Calendar actions (14 Dec 2026)"));
  /* the block runs to the next section's comment (another section may follow it) */
  const from = CSS.indexOf("*/", at) + 2, next = CSS.indexOf("\n/* ", from);
  const block = CSS.slice(from, next > 0 ? next : undefined).trim();
  const rules = block.replace(/@media[^{]*\{((?:[^{}]*\{[^}]*\})*)\s*\}/g, "$1").split("}").map((r) => r.trim()).filter(Boolean);
  assert.ok(rules.length > 60);
  for (const r of rules) assert.match(r, /^(\.su-|#suMakeNext|\.op-box \.op-why|\.cs-calendar (button\.fmmday(\.su-gap|\[aria-pressed=true\])|\.su-)|\.cal-sheet \.cal-batch|:is\(\.su-)/, r);
  assert.doesNotMatch(block, /url\(|@import|!important/);
  assert.match(block, /@media \(max-width:420px\)/);
  for (const m of block.matchAll(/font-size:(\d+)px/g)) assert.ok(Number(m[1]) >= 13, "no text under 13px: " + m[0]);
  assert.match(block, /\.su-row\{[^}]*min-height:48px/);
  assert.match(block, /\.su-mk button\{[^}]*min-height:44px/);
  assert.match(block, /\.cs-calendar \.su-sugg button\{[^}]*min-height:44px/);
  assert.match(block, /\.cal-sheet \.cal-batch \.fm-text\{[^}]*min-height:44px/);
  assert.match(block, /:focus-visible\{outline:2px solid/);
});
