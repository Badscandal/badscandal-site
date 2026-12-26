/* Content clarity (15 Dec 2026, js/hq-edits.js). What it pins:
   - one name per place: Make, Calendar, Published (heading, compass and Library shelf agree);
   - the compass never repeats the bar: in Content it holds Calendar, Published and Insights; in the Calendar, where
     the bar is Accounts', it is the way back to Review, Make and Library;
   - every Farm place is reachable, by the same data-farea keys Search and the bar use; since 26 Dec 2026 (HQ is Farm
     only) an old Review/Make key opens Farm Home and an old Library key opens the Calendar;
   - Insights is self-contained: review's detail opens inside it, Review's "see how it's learning" opens it where
     you are, and it closes when another place is chosen;
   - a Library link with a named shelf opens the Calendar;
   - all six Anime cuts are still offered.
   Every name is made up. No browser, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js"), LIB = read("js/hq-lib.js");
const NOW = Date.parse("2026-12-15T12:00:00Z");
class Clock extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
function page() {
  const mem = {}, on = {}, sel = [];
  let mode = "content";
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true, activeElement: null };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: { owner: true }, getJSON: () => new Promise(() => {}), postJSON: () => new Promise(() => {}) },
    HQWorkspace: { current: () => "farm", mode: () => mode, select(n) { sel.push(n); mode = n === "accounts" ? "accounts" : "content"; } } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined, fetch: () => new Promise(() => {}) };
  win.window = win; win.document = doc; ctx.Date = Clock;
  vm.createContext(ctx); vm.runInContext(LIB, ctx); win.HQLib = ctx.HQLib; vm.runInContext(JS, ctx);
  const E = win.HQEdits, st = E.state();
  const click = (attrs) => { const t = { hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null) }; t.closest = (s) => (s === "#editsBody" || Object.keys(attrs).some((k) => s.includes("[" + k + "]")) ? t : null); for (const fn of on.click || []) fn({ target: t, preventDefault() {} }); };
  return { E, st, sel, click };
}
const names = (nav) => [...nav.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);

test("one name per place: Make, Calendar and Published read the same on the heading, the compass and the shelf", () => {
  assert.match(JS, /\["make", "Make"\], \["home", "Home"\], \["farm", "Accounts"\], \["sched", "Calendar"\]/);
  assert.match(JS, /var POSTS3 = \[\["ready", "Ready"\], \["waiting", "Going out"\], \["done", "Published"\]\];/);
  assert.match(JS, /var CC = \[\["review", "Review"\], \["make", "Make"\], \["post", "Library"\], \["sched", "Calendar"\], \["done", "Published"\], \["insights", "Insights"\]\];/);
  assert.doesNotMatch(JS, /<span>Create<|"Create"\]/);
});

test("the compass never repeats the bar: Content gets what the bar lacks, the Calendar gets the way back", () => {
  const { E, st } = page();
  for (const sub of ["review", "make", "post"]) {
    st.sub = sub; st.post = "ready";
    const nav = E.compassHtml();
    /* round 4: on the Library the Published shelf is a tab on the same screen, so the row does not repeat it there */
    assert.deepEqual(names(nav), sub === "post" ? ["Calendar", "Insights"] : ["Calendar", "Published", "Insights"], sub);
    assert.match(nav, /^<nav class="cc-nav" aria-label="More in Content">/);
    assert.doesNotMatch(nav, /aria-current/, "none of the three is the place on screen");
  }
  st.sub = "post"; st.post = "done";
  assert.doesNotMatch(E.compassHtml(), /Published|aria-current/, "on the Published shelf the shelf tab is the one selected control");
  /* 23 Dec 2026 (Farm tidy): the Calendar has no Content row; the switch at the top is the way back */
  for (const sub of ["home", "farm", "sched", "phones"]) { st.sub = sub; assert.equal(E.compassHtml(), "", "Accounts has its own bar and no compass"); }
});

const PAGE_NAV = readFileSync(new URL("../hq.html", import.meta.url), "utf8").match(/<nav class="nav fmnav" id="farmNav"[\s\S]*?<\/nav>/)[0];
test("every Farm place is reachable with the keys the bar and Search use; Content's old keys open Farm", () => {
  const { E, st, sel, click } = page();
  for (const k of ["home", "farm", "sched", "phones"]) assert.match(PAGE_NAV, new RegExp('data-farea="' + k + '"'), k + " is on the bar");
  /* 26 Dec 2026: HQ is Farm only; Review, Library and Make are off the bar everywhere */
  assert.match(read("hq.html"), /#farmNav \[data-farea="review"\],#farmNav \[data-farea="post"\],#farmNav \[data-farea="make"\]\{display:none\}/);
  st.sub = "home";
  click({ "data-farea": "sched" });
  assert.equal(st.sub, "sched"); assert.deepEqual(sel, ["accounts"], "the workspace follows the destination");
  click({ "data-farea": "make" });
  assert.equal(st.sub, "home", "an old Make link opens Farm Home");
  click({ "data-farea": "review" });
  assert.equal(st.sub, "home", "an old Review link opens Farm Home");
  click({ "data-farea": "post" });
  assert.equal(st.sub, "sched", "an old Library link opens the Calendar");
  assert.deepEqual(sel, ["accounts"], "nothing switches back to Content");
  assert.equal(typeof E.setArea, "function"); assert.equal(typeof E.go, "function");
  E.setArea("review"); assert.equal(st.sub, "home");
  E.go("post"); assert.equal(st.sub, "sched");
  E.go("make"); assert.equal(st.sub, "home");
  E.go("phones"); assert.equal(st.sub, "phones");
  E.go("no-such-place"); assert.equal(st.sub, "home", "an unknown place opens Home");
});

test("a Library link, with or without a named shelf, opens the Calendar", () => {
  const { st, click } = page();
  st.sub = "home";
  click({ "data-farea": "post", "data-fpost": "done" });
  assert.equal(st.sub, "sched");
  st.sub = "home";
  click({ "data-farea": "post", "data-fpost": "waiting" });
  assert.equal(st.sub, "sched");
  st.sub = "home";
  click({ "data-fpost": "ready" });
  assert.equal(st.sub, "sched", "a shelf tab left in a drawn card opens the Calendar too");
});

test("Insights is self-contained: review detail inside it, opened in place, closed on the next place", () => {
  const { E, st, click } = page();
  st.sub = "review"; st.farm = { online: true, now: NOW, timezone: "UTC", accounts: [], schedule: [], phones: [] };
  st.scores = { total: 10, approved: 8, rate: 80, styles: [{ key: "movie-dialogue", approved: 8, rejected: 2, rate: 80 }], hooks: [], grades: [] };
  assert.match(JS, /class="fm-text fmlearnlink" data-ccinsopen="1">/);
  assert.doesNotMatch(JS, /data-farea="home" data-fto="fmLearn"/, "nothing in Content jumps to Accounts Home for review's detail");
  click({ "data-ccinsopen": "1" });
  assert.equal(st.ccIns, true); assert.equal(st.ccLearn, true); assert.equal(st.sub, "review", "still on Review");
  const html = E.insightsHtml();
  assert.match(html, /<details class="fold cc-learn" id="ccLearn" open><summary>Review decisions in detail<\/summary><div class="wscard"><h3>Approved<\/h3><p class="ednum">80%<\/p>/);
  assert.match(html, /<button type="button" class="fm-text" data-farea="farm">Videos by account ›<\/button>/);
  assert.equal((html.match(/<button/g) || []).length, 4, "three age buttons and one link: no second route to the same detail");
  click({ "data-ccinsopen": "1" });
  assert.equal(st.ccIns, true, "asking again never closes it");
  click({ "data-ccins": "" });
  assert.equal(st.ccIns, false, "the compass button still toggles");
  click({ "data-ccinsopen": "1" });
  click({ "data-farea": "post" });
  assert.equal(st.ccIns, false); assert.equal(st.ccLearn, false, "it does not follow you to the next place");
  st.scores = { total: 0 };
  assert.doesNotMatch(E.insightsHtml(), /ccLearn/, "no decisions: no empty fold");
});

test("all six Anime cuts are still in the page", () => {
  for (const k of ["reel", "rush", "lyric-reel", "lyric-rush"]) assert.match(JS, new RegExp('\\{ key: "' + k + '", label: '));
  const base = JS.slice(JS.indexOf("var ANIME_CUTS"), JS.indexOf("var ANIME_CUTS") + 1200);
  assert.equal((base.slice(0, base.indexOf("];")).match(/\{ ?key: "/g) || []).length, 2, "Impact and Pose loop");
  assert.match(JS, /canMake\(ov,"animelearned"\) \? REFERENCE_CUTS\.concat\(ANIME_CUTS\) : ANIME_CUTS/);
});
