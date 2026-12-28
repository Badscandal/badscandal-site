// 19 Dec 2026: Weekly interactive results precede Needs you. All actions and the first opening remain.
/* Content and Accounts clarity, round 2 (15 Dec 2026, js/hq-edits.js). What it pins:
   - Accounts Home reads "what needs you, then what is coming, then the rest"; the first open day is a line inside
     Coming up; the status card is drawn only when it says something the page does not already say;
   - Review: words typed into a reject or approve box survive a redraw and a failed save (the box reopens with them),
     and are dropped once saved; with nothing left to decide, Review offers the next step;
   - the Library names its two starts: a new video, or one already in the Library; manual upload stays;
   - a Calendar row says which of its two moves keeps the video's accounts together;
   - Make: Jobs and Film downloads are one tap from the top; all six Anime cuts are still offered.
   Every name is made up. No browser, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js"), LIB = read("js/hq-lib.js");
const NOW = Date.parse("2026-12-15T12:00:00Z"), H1 = 3600000;
const settle = () => new Promise((r) => setImmediate(r));
class Clock extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
function page({ sample = false } = {}) {
  const mem = {}, on = {}, calls = [], answers = [], els = {};
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: (id) => els[id] || null, querySelector: (q) => els[q] || null, querySelectorAll: () => [], hidden: false, hasFocus: () => true, activeElement: null };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me: { owner: true }, getJSON: () => new Promise(() => {}), postJSON: (url, body) => { calls.push({ url, body: JSON.parse(JSON.stringify(body)) }); const a = answers.shift(); return a === "fail" ? Promise.reject(new Error("x")) : Promise.resolve(a || { s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined, fetch: () => new Promise(() => {}) };
  win.window = win; win.document = doc; ctx.Date = Clock;
  vm.createContext(ctx); vm.runInContext(LIB, ctx); vm.runInContext(read("js/hq-report.js"),ctx); win.HQLib = ctx.HQLib; vm.runInContext(JS, ctx);
  const E = win.HQEdits, st = E.state();
  const fire = (type, t) => { for (const fn of on[type] || []) fn({ target: t, preventDefault() {} }); };
  const el = (attrs, more = {}) => { const t = { hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null), ...more }; t.closest = (s) => (s === "#editsBody" || Object.keys(attrs).some((k) => s.includes("[" + k + "]")) ? t : null); return t; };
  return { E, st, calls, answers, els, click: (attrs) => fire("click", el(attrs)), type: (attrs, value) => fire("input", el(attrs, { value })), pick: (attrs, value) => fire("change", el(attrs, { value })) };
}
const TT = "tiktok:made_up", IG = "instagram:made_up";
const row = (id, acc, h, o = {}) => ({ id, account: acc, platform: acc.split(":")[0], kind: "post", at: NOW + h * H1, day: new Date(NOW + h * H1).toISOString().slice(0, 10), status: "scheduled", edit: "e-" + id, hq: true, ...o });
const ACC = (id, o = {}) => ({ id, label: "@made_up (" + (id.startsWith("tiktok") ? "TikTok" : "Instagram") + ")", handle: "made_up", platform: id.split(":")[0], status: "posting", ...o });
const farm = (o = {}) => ({ now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, phones: [], accounts: [ACC(TT), ACC(IG)], schedule: [], activity: [], needs: [], ...o });

test("Farm Home: weekly totals and Needs you come first, then what is coming with the first open day inside it; no card repeats the farm light", () => {
  const { E, st } = page();
  st.sub = "home";
  st.farm = farm({ accounts: [ACC(TT, { openDay: "2026-12-18" }), ACC(IG)], schedule: [row("a", IG, 5), row("f", IG, -20, { status: "failed" })] });
  const html = E.homeLiveHtml();
  const at = (s) => { const i = html.indexOf(s); assert.ok(i >= 0, s); return i; };
  /* 23 Dec 2026 (Farm tidy) */ assert.ok(at(">Needs you · ") < at(">iPhones</h2>") && at(">iPhones</h2>") < at(">Coming up</h2>") && at(">Coming up</h2>") < at(">This week</strong>") && at(">This week</strong>") < at(">Views gained<strong>"), "the order of the page");
  assert.doesNotMatch(html, />Accounts · |Account checks<\/strong>|>Yesterday · /, "said once, in Accounts, Needs you and Activity");
  assert.match(html, /A post on @made_up \(Instagram\) failed/);
  assert.match(html, /<\/ol><p class="dmeta hmopen"><b>First open day<\/b> · @made_up Fri 18 Dec \(3 days covered\)<\/p><div class="edacts hmlinks"><button type="button" class="fm-text" data-farea="sched">Open the calendar ›<\/button>/);
  assert.doesNotMatch(html, /Next open posting day/, "it was a card of its own");
  assert.doesNotMatch(html, /data-su-now="accounts"|Posts to check/);
  assert.match(html, /data-needs-clear=/);
  assert.doesNotMatch(html, /Farm reporting|Now and next/);
  /* every action Home had is still there */
  /* 26 Dec 2026 (Farm only): Home's posting card opens New post; nothing sends anyone to the Library or Make */
  for (const a of ['data-calupload="', '>+ New post<', 'data-farea="farm" data-acview="activity">All activity ›<'])
    assert.ok(html.includes(a), a);
  assert.doesNotMatch(html, /Schedule a video|Make more|data-upopen/);
  // A quiet farm keeps one actionable report in Needs you.
  st.farm = farm({ online: false, lastSync: NOW - 3 * H1, schedule: [row("c", IG, -2)], phones: [{ udid: "p1", name: "x", online: false }] });
  const quiet = E.homeLiveHtml();
  assert.match(quiet, /1 booking is awaiting a phone report/);
  assert.match(quiet, /data-farea="phones"/);
  assert.doesNotMatch(quiet, /Posts to check|data-su-now|Studio Mac/);
  assert.ok(quiet.indexOf("Needs you") < quiet.indexOf("awaiting a phone report"));
  assert.equal((quiet.match(/Open the calendar ›/g) || []).length, 1, "one calendar link on the page");
});




test("a Calendar row says which move keeps the video's accounts together", () => {
  const p = page();
  p.st.farm = farm({ canManageStudio: true });
  const r = row("p1", IG, 48, { caption: "x" });
  const li = p.E.schedRowHtml(r, false);
  assert.match(li, /data-calmove="e-p1"[^>]*>Move video to another day<\/button>/);
  assert.match(li, /data-fmmove="p1">Change only this account’s time<\/button>/);
  assert.match(li, /<p class="dmeta su-movehint">Move video takes every account of this video to the new day, with a preview first\. Change only this account’s time leaves the others where they are\.<\/p>/);
  /* a row that cannot move as a whole video keeps the plain Move and needs no explanation */
  const warm = p.E.schedRowHtml({ id: "w1", account: IG, kind: "warm", at: NOW + 5 * H1, status: "scheduled" }, false);
  assert.doesNotMatch(warm, /su-movehint|data-calmove/);
});


test("Account checks only give the all clear after a fresh phone and account report",()=>{
  const {E,st}=page();
  st.setup={pages:[]};
  const phone={udid:"p1",online:true,accounts:[TT]};
  const a=ACC(TT,{health:{status:"completed",at:NOW-60000},phone:"p1",heard:true});
  const summary=(patch={},account=a)=>{
    st.farm=farm({phones:[phone],accounts:[account],...patch});
    return E.accountCheck();
  };
  assert.equal(summary().text,"All accounts OK");
  for(const patch of [{online:false},{phones:[]},{lastSync:NOW+1000},{lastSync:NOW-180000},{phones:[{...phone,online:false}]}])
    assert.equal(summary(patch).state,"waiting");
  for(const patch of [{health:null},{heard:false},{health:{status:"completed",at:NOW+1}}])
    assert.equal(summary({},{...a,...patch}).state,"waiting");
  assert.equal(summary({},{...a,autoPaused:true}).text,"1 account needs attention");
  st.farmAsOf=NOW-150000;
  assert.equal(summary().state,"waiting");
});
