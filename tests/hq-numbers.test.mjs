/* HQ motion, numbers and moments (28 Nov 2026, Luke: "modern and cool").
   B1 rolling numbers (HQLib.odoParts / odoPlan, js/hq-numbers.js roll + scan), B2 the chart's draw-in (CSS; the
   chart's own maths is in tests/hq-chart.test.mjs), B3 Upcoming: the Release Radar flip, the bar that fills, the
   release-day edge, B4 the disputes stage line.
   The rules every piece keeps: an entrance only plays under `.view.m-enter` (so the 5-minute refresh and a board
   reload never replay it), nothing is left "forwards" on a view, and a number rolls only when its value changed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), STAFF = read("js/hq-staff.js"), NUMS = read("js/hq-numbers.js"), PHONE = read("js/hq-phone.js");
const B0 = PAGE.indexOf("/* ==== MOTION B"), B1 = PAGE.indexOf("/* ==== end MOTION B ==== */");
const CSS = PAGE.slice(B0, B1);
const bare = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
/* every "selector{body}" of the block, at any depth (a rule inside @media is listed by its own selector) */
const rules = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const rule = (re) => rules.filter((r) => re.test(r.sel));
const T = "2026-11-26";

/* ---------- B1: the pure part ---------- */
test("odoParts: each digit is its own part, everything else stays as it was written", () => {
  assert.deepEqual(L.odoParts("4,361"), [{ d: "4", digit: true }, { d: ",", digit: false }, { d: "3", digit: true }, { d: "6", digit: true }, { d: "1", digit: true }]);
  const dec = L.odoParts("Avg 1,204.50");
  assert.deepEqual(dec.map((p) => p.d), ["Avg ", "1", ",", "2", "0", "4", ".", "5", "0"]);
  assert.deepEqual(dec.filter((p) => !p.digit).map((p) => p.d), ["Avg ", ",", "."]);
  const need = L.odoParts("11 need you · 9 to check");
  assert.deepEqual(need.map((p) => p.d), ["1", "1", " need you · ", "9", " to check"]);
  assert.deepEqual(L.odoParts("—"), [{ d: "—", digit: false }], "no digits: one part, unchanged");
  assert.deepEqual(L.odoParts(""), []);
  assert.deepEqual(L.odoParts(null), []);
  /* the parts always spell the text again: formatting (commas, K, a currency) is never touched */
  ["4,361", "Avg 1,204.50", "11 need you · 9 to check", "12.4K", "3.4%", "—"].forEach((t) => assert.equal(L.odoParts(t).map((p) => p.d).join(""), t));
});

test("odoPlan: a first show spins every digit up from 0; a changed value moves only the digits that changed", () => {
  const first = L.odoPlan(undefined, "4,361");
  assert.deepEqual(first.map((p) => p.d).join(""), "4,361");
  assert.deepEqual(first.filter((p) => p.digit).map((p) => [p.d, p.from, p.to, p.i]), [["4", 0, 14, 3], ["3", 0, 13, 2], ["6", 0, 16, 1], ["1", 0, 11, 0]], "a full turn, the right-most digit goes first");
  assert.deepEqual(first[1], { d: ",", digit: false });
  /* the count ticks DOWN after an answer: only the digit that changed moves, and it moves back */
  const down = L.odoPlan("11 need you · 9 to check", "10 need you · 9 to check").filter((p) => p.digit);
  assert.deepEqual(down.map((p) => [p.d, p.from, p.to]), [["1", 1, 1], ["0", 1, 0], ["9", 9, 9]]);
  /* over a ten: up rolls forward through 9 -> 0, down rolls back through 0 -> 9 (the strip has two turns of 0-9) */
  assert.deepEqual(L.odoPlan("19", "20").map((p) => [p.from, p.to]), [[1, 2], [9, 10]]);
  assert.deepEqual(L.odoPlan("20", "19").map((p) => [p.from, p.to]), [[2, 1], [10, 9]]);
  /* a different shape (one more digit): spin it like a first show */
  assert.deepEqual(L.odoPlan("99", "100").map((p) => [p.from, p.to]), [[0, 11], [0, 10], [0, 10]]);
  /* the same text: nothing moves */
  assert.ok(L.odoPlan("4,361", "4,361").filter((p) => p.digit).every((p) => p.from === p.to));
  /* every place on the strip is 0..19, and it shows the digit it ends on */
  ["4,361", "Avg 1,204.50", "0"].forEach((t) => L.odoPlan("7", t).concat(L.odoPlan(undefined, t)).filter((p) => p.digit).forEach((p) => {
    assert.ok(p.from >= 0 && p.from <= 19 && p.to >= 0 && p.to <= 19);
    assert.equal(p.to % 10, Number(p.d));
  }));
});

/* ---------- B1: js/hq-numbers.js in a sandbox ---------- */
const strip = (h) => String(h).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
function textNode(t) { return { nodeType: 3, nodeValue: t, textContent: t, parentNode: null }; }
function element(tag, kids, x = {}) {
  const el = {
    nodeType: 1, tagName: String(tag).toUpperCase(), attrs: {}, className: "", innerHTML: "", parentNode: null, hidden: false, childNodes: [],
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    get textContent() { return this.childNodes.length ? this.childNodes.map((n) => n.textContent).join("") : strip(this.innerHTML); },
    replaceChild(n, o) { const i = this.childNodes.indexOf(o); if (i < 0) throw new Error("not a child"); this.childNodes[i] = n; n.parentNode = this; o.parentNode = null; return o; },
    closest() { return x.view || null; },
    get offsetWidth() { return 10; },
    ...x
  };
  (kids || []).forEach((k) => { el.childNodes.push(k); k.parentNode = el; });
  return el;
}
function sandbox(targets = []) {
  const timers = [], listeners = {};
  const document = {
    createElement: (tag) => element(tag),
    createTextNode: textNode,
    addEventListener: (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); },
    querySelectorAll: () => targets,
    readyState: "complete"
  };
  const win = { document, HQLib: L, setTimeout: (fn, ms) => { timers.push({ fn, ms: ms || 0 }); return timers.length; }, addEventListener() {} };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(NUMS, win);
  const run = () => { while (timers.length) timers.shift().fn(); };
  const fire = (name, detail) => (listeners[name] || []).forEach((fn) => fn({ detail }));
  return { win, N: win.HQNumbers, timers, run, fire, document, listeners };
}

test("roll: digit columns hidden from screen readers, the real value on the wrapper, and the text still reads plain", () => {
  const s = sandbox();
  const el = element("div", [textNode("4,361")], { id: "tA" });
  assert.equal(s.N.roll(el), true);
  assert.equal(el.getAttribute("data-odo"), "4,361");
  const wrap = el.childNodes[0];
  assert.equal(wrap.tagName, "SPAN");
  assert.match(wrap.className, /\bodo\b/);
  assert.equal(wrap.getAttribute("aria-label"), "4,361", "a screen reader gets the plain value");
  assert.equal(wrap.getAttribute("role"), "img", "the label is read as one thing, not digit by digit");
  const cols = wrap.innerHTML.match(/<span class="odo-d"[^>]*>\d<\/span>/g) || [];
  assert.equal(cols.length, 4, "one column per digit");
  cols.forEach((c) => assert.match(c, /aria-hidden="true"/));
  assert.match(cols[0], /--from:0;--to:14;--i:3/);
  assert.match(wrap.innerHTML, /<\/span>,<span/, "the comma is not a column");
  assert.equal(el.textContent, "4,361", "textContent is still the plain number while it rolls (the strip is CSS, not text)");
  assert.match(wrap.className, /\bgo\b/, "the roll has started");
  /* once it has landed the wrapper goes: the page is exactly as it was drawn */
  assert.ok(s.timers.length >= 1);
  assert.ok(s.timers.every((t) => t.ms <= 1400), "nothing waits long");
  s.run();
  assert.equal(el.childNodes[0].nodeType, 3);
  assert.equal(el.childNodes[0].nodeValue, "4,361");
  assert.equal(el.textContent, "4,361");
});

test("roll: nothing happens when the value is the one already shown (a redraw), and a new value rolls from the old one", () => {
  const s = sandbox();
  const el = element("div", [textNode("4,361")], { id: "tB" });
  assert.equal(s.N.roll(el), true);
  s.run();
  const kept = el.childNodes[0];
  assert.equal(s.N.roll(el), false, "same element, same value");
  assert.equal(el.childNodes[0], kept, "not touched");
  assert.equal(s.timers.length, 0);
  /* the autorefresh / a board reload replaces innerHTML: a NEW element in the same place with the same value */
  const again = element("div", [textNode("4,361")], { id: "tB" });
  assert.equal(s.N.roll(again), false, "redrawn with the same value: no replay");
  assert.equal(again.childNodes[0].nodeType, 3);
  assert.equal(again.getAttribute("data-odo"), "4,361");
  /* a new value: the digits that changed move from where they were */
  const next = element("div", [textNode("4,362")], { id: "tB" });
  assert.equal(s.N.roll(next), true);
  const html = next.childNodes[0].innerHTML;
  assert.match(html, /--from:1;--to:2;--i:0[^>]*>2</);
  assert.match(html, /--from:4;--to:4;--i:3[^>]*>4</, "an unchanged digit stays put");
  assert.equal(next.textContent, "4,362");
  /* textContent set on the same element (the static tiles): rolls from what it held */
  const fixed = element("div", [textNode("12")], { id: "tC" });
  s.N.roll(fixed); s.run();
  fixed.childNodes = [textNode("13")]; fixed.childNodes[0].parentNode = fixed;
  assert.equal(s.N.roll(fixed), true);
  assert.match(fixed.childNodes[0].innerHTML, /--from:2;--to:3/);
});

test("roll: no digits = left alone; a unit in its own tag is left alone; nothing breaks on nothing", () => {
  const s = sandbox();
  const dash = element("div", [textNode("–")], { id: "tD" });
  assert.equal(s.N.roll(dash), false);
  assert.equal(dash.getAttribute("data-odo"), null, "not marked: the real number still rolls when it lands");
  assert.equal(dash.childNodes[0].nodeType, 3);
  const small = element("small", [textNode(" streams · 27 Nov")]);
  const withUnit = element("div", [textNode("9,120"), small], { id: "tE" });
  assert.equal(s.N.roll(withUnit), true);
  assert.equal(withUnit.childNodes[1], small, "the small print (it holds a date) is not rolled");
  assert.equal(withUnit.childNodes[0].getAttribute("aria-label"), "9,120");
  assert.equal(withUnit.textContent, "9,120 streams · 27 Nov");
  assert.equal(s.N.roll(null), false);
  assert.equal(s.N.roll(undefined), false);
});

test("scan: only what is on screen rolls (a hidden tab keeps its roll for when it is shown), on hq:view and after hq:refreshed", () => {
  const hiddenView = { hidden: true }, shownView = { hidden: false };
  const a = element("div", [textNode("120")], { id: "sA", view: shownView });
  const b = element("div", [textNode("340")], { id: "sB", view: hiddenView });
  const c = element("div", [textNode("56")], { id: "sC", view: shownView, offsetParent: null });
  const s = sandbox([a, b, c]);
  assert.equal(s.N.scan(), 1);
  assert.equal(a.getAttribute("data-odo"), "120");
  assert.equal(b.getAttribute("data-odo"), null, "its tab is hidden: not rolled, not marked");
  assert.equal(c.getAttribute("data-odo"), null, "inside something closed: not rolled");
  /* its tab is shown: the shell's event rolls it */
  hiddenView.hidden = false;
  assert.ok((s.listeners["hq:view"] || []).length >= 1, "listens to the shell's hq:view");
  s.fire("hq:view", { tab: "growth", view: { querySelectorAll: () => [b] } });
  assert.equal(b.getAttribute("data-odo"), "340");
  assert.match(NUMS, /hq:refreshed/);
  assert.match(NUMS, /hq:decided/, "the count ticks down after an answer");
  assert.equal(typeof s.N.scan, "function");
  assert.equal(typeof s.N.roll, "function");
  /* Needs you is drawn at other times too (a kept copy at once, after an answer): its draw asks for a scan */
  assert.ok(PHONE.includes("if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan(el);"), "defensive: the page still draws without js/hq-numbers.js");
  /* so are the tabs' numbers (a new date range, another page): rolled in the same pass that drew them, never minutes later */
  const HQJS = read("js/hq.js"), PAGES = read("js/hq-pages.js");
  const SCAN = "if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan();";
  /* 29 Nov 2026: the last draw of the pass is the Pages picker's dot (it was drawSongTiles: the Song pages cards are gone) */
  /* 30 Nov 2026 (range speed, intended): after the scan the pass notes which numbers it drew (ovShown), so the
     very same numbers arriving again are not drawn twice. The scan is still in the pass that drew them. */
  assert.match(HQJS, /function drawOverview\(\) \{[^\n]*drawPickDot\(\); if \(window\.HQNumbers && window\.HQNumbers\.scan\) window\.HQNumbers\.scan\(\); ovShown = stable\(ov\); \}/);
  assert.ok(HQJS.slice(HQJS.indexOf("function drawSheet()"), HQJS.indexOf("function drawSheet()") + 700).includes(SCAN));
  assert.ok(PAGES.includes('if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan($("pages"));'));
  /* no MutationObserver: the draws say when */
  assert.doesNotMatch(NUMS, /new MutationObserver|\.observe\(/);
});

test("the odometer's CSS: a strip of two turns of 0-9 slides by transform only, 900ms, 30ms apart", () => {
  const col = rule(/^\.odo-d::before$/)[0];
  assert.ok(col, "the strip is CSS generated content (so the text stays plain)");
  assert.match(col.body, /content:"0\\A 1\\A 2\\A 3\\A 4\\A 5\\A 6\\A 7\\A 8\\A 9\\A 0\\A 1\\A 2\\A 3\\A 4\\A 5\\A 6\\A 7\\A 8\\A 9"/);
  assert.match(col.body, /transform:translateY\(calc\(var\(--from[^)]*\) \* -5%\)\)/);
  assert.match(col.body, /transition:transform \.9s cubic-bezier\(\.22,1,\.36,1\)/);
  assert.match(col.body, /transition-delay:calc\(var\(--i[^)]*\) \* 30ms\)/);
  const go = rule(/^\.odo\.go \.odo-d::before$/)[0];
  assert.match(go.body, /transform:translateY\(calc\(var\(--to[^)]*\) \* -5%\)\)/);
  assert.match(NUMS, /\.view \.big/);
  assert.match(NUMS, /\.view \.pulse-n/);
});

/* ---------- the rules every animation in the block keeps ---------- */
test("MOTION B: entrances only under .view.m-enter, nothing forwards, only transform / opacity / clip-path move", () => {
  assert.ok(B0 > 0 && B1 > B0, "the block is there");
  assert.ok(PAGE.indexOf("/* ==== end MOTION A ==== */") < B0, "after agent A's block");
  /* the loops the spec allows: the newest point's glow and the release-day edge. Everything else is an entrance. */
  const LOOPS = [/^\.hqchart-tip::after$/, /^\.rc-today-out::after$/];
  const animated = rules.filter((r) => /(^|;|\s)animation(-name)?:/.test(r.body) && !/animation:none/.test(r.body));
  assert.ok(animated.length >= 6, "the entrances are there");
  animated.forEach((r) => {
    if (LOOPS.some((re) => re.test(r.sel))) { assert.match(r.body, /infinite/, r.sel); return; }
    r.sel.split(",").forEach((s) => assert.match(s.trim(), /^\.view\.m-enter /, "an entrance outside .view.m-enter would replay on every redraw: " + s));
    assert.doesNotMatch(r.body, /infinite/, r.sel);
    assert.match(r.body, /backwards|both/, "holds its first frame while it waits its turn: " + r.sel);
  });
  assert.doesNotMatch(bare, /forwards/, "nothing is left on the view after an entrance");
  /* keyframes: transform, opacity, clip-path only (the release-day edge turns one registered angle) */
  const frames = [...bare.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})+)\s*\}/g)];
  assert.ok(frames.length >= 5);
  frames.forEach((f) => {
    assert.match(f[1], /^mb-/, "this block's keyframes carry its prefix, so they cannot clash with MOTION A's");
    const props = [...f[2].matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
    props.forEach((p) => assert.ok(["transform", "opacity", "clip-path", "-webkit-clip-path", "--mb-turn"].includes(p), f[1] + " animates " + p));
  });
  /* no layout property is ever transitioned either */
  [...bare.matchAll(/transition:([^;}]+)/g)].forEach((m) => assert.match(m[1].trim(), /^(transform|opacity)\b/, m[0]));
  /* red means "needs attention" only: none in this block */
  assert.doesNotMatch(bare, /--red|#FF3B45|#FF7A7A/i);
  /* nothing under 13px */
  [...bare.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)].forEach((m) => assert.ok(Number(m[1]) >= 13, m[0]));
});

/* ---------- B2: the chart draws in ---------- */
test("charts: the line is revealed left to right (~700ms), the area fades up after, the newest point glows", () => {
  const draw = rule(/^\.view\.m-enter \.hqchart-ink$/)[0];
  assert.ok(draw, "the draw-in is an entrance");
  assert.match(draw.body, /animation:mb-draw \.7s/);
  assert.match(bare, /@keyframes mb-draw\{from\{[^}]*clip-path:inset\([^)]*100%[^)]*\)/, "a wipe from the left: it does not depend on how a browser measures a stretched dash");
  const area = rule(/^\.view\.m-enter \.hqchart-area$/)[0];
  assert.match(area.body, /animation:mb-fade/);
  const tip = rule(/^\.hqchart-tip$/)[0];
  assert.ok(tip);
  const halo = rule(/^\.hqchart-tip::after$/)[0];
  assert.match(halo.body, /animation:mb-glow 2\.4s[^;]*infinite/);
  /* the scrub still works: nothing new takes the finger (the marks layer already lets it through) */
  assert.match(PAGE, /\.hqchart-marks\{[^}]*pointer-events:none/);
  rule(/hqchart-(ink|tip)/).forEach((r) => assert.doesNotMatch(r.body, /pointer-events:(auto|all)/));
  assert.match(rule(/^\.hqchart-ink$/)[0].body, /pointer-events:none/);
});

/* ---------- B3: Upcoming ---------- */
const chip = (deadline, x = {}) => L.radarChip({ status: "scheduled", date: "2026-12-09", released: false, pitch: { status: "not pitched", deadline, ...x } }, T);
test("Release Radar: the days number is its own piece (it flips), and the words are unchanged", () => {
  const c = chip("2026-12-02");
  assert.equal(c.text, "Pitch by Wed 2 Dec for Release Radar · 6 days");
  assert.deepEqual(L.radarParts(c), { pre: "Pitch by Wed 2 Dec for Release Radar · ", num: "6", post: " days" });
  const one = L.radarParts(chip("2026-11-27"));
  assert.deepEqual([one.num, one.post], ["1", " day"]);
  [c, chip("2026-11-27"), chip("2026-12-05")].forEach((x) => { const p = L.radarParts(x); assert.equal(p.pre + p.num + p.post, x.text, "the pieces spell the chip again"); });
  assert.equal(L.radarParts(chip(T)), null, "today: no number to flip");
  assert.equal(L.radarParts(chip("2026-11-20", { status: "missed" })), null, "missed: no countdown");
  assert.equal(L.radarParts(chip("2026-11-20")), null, "past the day: the date in the words is not a countdown");
  assert.equal(L.radarParts(null), null);
  const chips = STAFF.slice(STAFF.indexOf("function chipsHtml(v)"), STAFF.indexOf("function relCard(v)"));
  assert.match(chips, /L\.radarParts\(radar\)/);
  assert.match(chips, /<b class="flip"><span class="flip-n">/);
  assert.match(chips, /esc\(radar\.text\)/, "no countdown number: the chip is drawn as before");
  const flip = rule(/^\.view\.m-enter \.flip-n$/)[0];
  assert.match(flip.body, /animation:mb-flip/);
  assert.match(bare, /@keyframes mb-flip\{from\{[^}]*rotateX\(/);
});

test("the Upcoming bar fills from 3 weeks out up to today when the card appears", () => {
  const track = STAFF.slice(STAFF.indexOf("function trackHtml(v)"), STAFF.indexOf("function chipsHtml(v)"));
  assert.match(track, /<span class="rc-rail"><\/span>/, "the rail is still there");
  assert.match(track, /class="rc-fill" style="--to:/, "the part up to today, as a share of the bar");
  assert.match(track, /t\.today != null/, "no today on the bar: no fill");
  const fill = rule(/^\.rc-fill$/)[0];
  assert.match(fill.body, /transform:scaleX\(var\(--to[^)]*\)\)/);
  assert.match(fill.body, /transform-origin:(0|left)/);
  const enter = rule(/^\.view\.m-enter \.rc-fill$/)[0];
  assert.match(enter.body, /animation:mb-fill/);
  assert.match(bare, /@keyframes mb-fill\{from\{transform:scaleX\(0\)\}\}/);
  /* the share is today's place on the same 21-day bar the ticks use */
  const v = { id: "s1", title: "Sample Song", status: "scheduled", date: "2026-12-09", steps: [], counts: {} };
  assert.equal(L.relTrack(v, T).today, 38.1);
});

test("release day: the card gets a slowly turning edge in the accent colours, never red", () => {
  const v = (x = {}) => ({ id: "s1", title: "Sample Song", status: "scheduled", date: T, released: false, ...x });
  assert.equal(L.releaseDay(v(), T), true);
  assert.equal(L.releaseDay(v({ status: "released", released: true }), T), true, "out today, already marked released: still its day");
  assert.equal(L.releaseDay(v({ date: "2026-11-27" }), T), false);
  assert.equal(L.releaseDay(v({ date: "2026-11-25" }), T), false);
  assert.equal(L.releaseDay(v({ date: "2026-12-09", daysToGo: 0 }), T), true, "the desk's own count says today");
  assert.equal(L.releaseDay(v({ status: "draft" }), T), false, "a draft is not coming out");
  assert.equal(L.releaseDay(v({ status: "cancelled" }), T), false);
  assert.equal(L.releaseDay(v({ date: "" }), T), false);
  assert.equal(L.releaseDay(null, T), false);
  /* 29 Nov 2026 (Songs): the card's parts are worked out once (relView) for the card and the song's page */
  const card = STAFF.slice(STAFF.indexOf("function relView(v)"), STAFF.indexOf("function drawNow()"));
  assert.match(card, /dayOut: L\.releaseDay\(v, today\)/);
  assert.match(card, /w\.dayOut \? " rc-today-out" : ""/);
  const edge = rule(/^\.rc-today-out::after$/)[0];
  assert.ok(edge);
  assert.match(edge.body, /conic-gradient\(from var\(--mb-turn\)/);
  assert.match(edge.body, /var\(--accent\)/);
  assert.match(edge.body, /animation:mb-turn \d+s linear infinite/);
  assert.match(edge.body, /pointer-events:none/, "the edge never takes a tap");
  assert.match(bare, /@property --mb-turn\{syntax:"<angle>"/);
  rule(/rc-today-out/).forEach((r) => assert.doesNotMatch(r.body, /red|#f[0-9a-f]{2}[0-4][0-9a-f][0-4][0-9a-f]\b/i, "no red on release day: " + r.sel));
});

/* ---------- B4: the disputes stage line ---------- */
test("disputes: the stage line knows its stage, and the highlight slides to it", () => {
  const c = (status, timeline = []) => ({ id: "c1", song: "Sample Song", platform: "Sample Store", type: "claim", status, timeline, opened: "2026-11-20" });
  const html = L.disputeHtml({ items: [c("waiting on them", [{ text: "Submitted to the store." }])] }, { today: T });
  assert.match(html, /<ol class="csteps" aria-label="Case progress" style="--stage:2;--stages:5">/);
  assert.match(html, /<li class="on" aria-current="step">waiting on them<\/li>/);
  assert.equal((html.match(/<li class="done">/g) || []).length, 2);
  assert.match(L.disputeHtml({ items: [c("open")] }, { today: T }), /style="--stage:0;--stages:5"/);
  assert.match(L.disputeHtml({ items: [c("solved - confirm")] }, { today: T }), /style="--stage:4;--stages:5"/);
  assert.equal(L.caseProgress(c("open")).steps.length, 5);
  const hl = rule(/^\.csteps::after$/)[0];
  assert.ok(hl, "the highlight");
  assert.match(hl.body, /width:calc\(100% \/ var\(--stages[^)]*\)\)/);
  assert.match(hl.body, /transform:translateX\(calc\(var\(--stage[^)]*\) \* 100%\)\)/);
  assert.match(hl.body, /transition:transform/);
  const enter = rule(/^\.view\.m-enter \.csteps::after$/)[0];
  assert.match(enter.body, /animation:mb-stage/);
  assert.match(bare, /@keyframes mb-stage\{from\{transform:translateX\(0\)\}\}/);
  /* each stage has its own column, so the highlight sits over its word */
  assert.match(rule(/^\.csteps$/)[0].body, /grid-template-columns:repeat\(var\(--stages[^)]*\),minmax\(0,1fr\)\)/);
});
