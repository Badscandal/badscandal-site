// 19 Dec 2026: Keep the chart math and renderer checks. The old per-page plots have no hosts in Ads.
/* HQ charts (30 Nov 2026). Luke, looking at Pages for a page that was one week old: "improve the graphs site wide".
   What was wrong on his screen: "+242700% vs previous 7 days" (the week before was 1), a row under each chart that
   said "This period 1,310" while the card said 2,428 (the chart added up halves of its own line), two dates that
   wrapped onto three lines, jagged lines, no chart at all for Cost per tap.
   Every number in this file is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dashboard, summarize } from "../netlify/lib/admin.mjs";

await import("../js/hq-lib.js");
await import("../js/hq-chart.js");
const L = globalThis.HQLib;
const C = globalThis.HQChart;
const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = src("hq.html");
const CSS = PAGE.slice(PAGE.indexOf("<style"), PAGE.lastIndexOf("</style>"));
const week = (vals, from = 23) => vals.map((v, i) => ({ d: "2026-11-" + String(from + i).padStart(2, "0"), v }));
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/* ---------- 1. honest comparisons: one rule ---------- */
test("compare: a period before that is too small to compare gives the plain difference, never a huge percentage", () => {
  /* Luke's screen: 2,428 this week against 1 the week before */
  assert.deepEqual(L.compare(2428, 1), { kind: "abs", text: "+2,427", dir: "up" });
  assert.equal(L.compareLine(2428, 1, { days: 7 }).line, "+2,427 vs the previous 7 days");
  assert.equal(L.compare(1456, 1).text, "+1,455");
  assert.equal(L.compare(40, 9).text, "+31", "under 10 before: still too few");
  assert.equal(L.compare(3, 9).text, "−6");
  assert.equal(L.compare(40, 10).text, "+300%", "10 before is enough to compare");
  /* nothing before: new, in words */
  assert.deepEqual(L.compare(2428, 0), { kind: "new", text: "New", dir: "up" });
  assert.equal(L.compareLine(2428, 0, { days: 7 }).line, "New this week");
  assert.equal(L.compareLine(12, 0, { days: 30 }).line, "New in these 30 days");
  assert.equal(L.compareLine(12, 0, { days: 1, range: "today" }).line, "New today");
  assert.equal(L.compareLine(12, 0, { days: 7 }).vs, "", "New this week needs no 'vs'");
  /* nothing at all, or not read: nothing is said (not read is never 0) */
  assert.equal(L.compare(0, 0).kind, "none");
  assert.equal(L.compareLine(0, 0, { days: 7 }).line, "");
  assert.equal(L.compare(null, 100).kind, "none");
  assert.equal(L.compare(100, undefined).kind, "none");
  assert.equal(L.compare("", 100).kind, "none");
});

test("compare: a normal percentage stays, a percentage past 999% is said as a multiple, and nothing has four digits", () => {
  assert.deepEqual(L.compare(160, 141), { kind: "pct", text: "+13%", dir: "up" });
  assert.deepEqual(L.compare(120, 100), { kind: "pct", text: "+20%", dir: "up" });
  assert.deepEqual(L.compare(95, 100), { kind: "pct", text: "−5.0%", dir: "down" });
  assert.deepEqual(L.compare(0, 300), { kind: "pct", text: "−100%", dir: "down" });
  assert.deepEqual(L.compare(100, 100), { kind: "same", text: "same", dir: "flat" });
  assert.equal(L.compare(1099, 100).text, "+999%", "999% is the last percentage");
  assert.deepEqual(L.compare(2428, 100), { kind: "times", text: "×24", dir: "up" });
  assert.equal(L.compare(1100, 100).text, "×11");
  assert.equal(L.compareLine(2428, 100, { days: 7 }).line, "×24 vs the previous 7 days");
  /* past ×999 a multiple means nothing either: the plain difference */
  assert.equal(L.compare(240000, 100).text, "+239,900");
  /* every pair on a wide grid: never a percentage of four digits or more, never a multiple over 999 */
  const nums = [0, 1, 2, 5, 9, 10, 11, 50, 99, 100, 999, 1000, 2428, 14560, 99999, 1000000, 24270000];
  for (const cur of nums) for (const prev of nums) {
    for (const o of [{}, { min: 0 }]) {
      const t = L.compare(cur, prev, o).text;
      assert.doesNotMatch(t, /\d{4,}(\.\d+)?%|\d,\d{3}(\.\d+)?%/, cur + " vs " + prev + ": " + t);
      const m = /^×([\d,]+)$/.exec(t);
      if (m) assert.ok(Number(m[1].replace(/,/g, "")) <= 999, cur + " vs " + prev + ": " + t);
    }
  }
  assert.equal(L.COMPARE_MIN, 10);
  assert.equal(L.COMPARE_CAP, 999);
});

test("compare: a rate changes in points; the words for the period; money has no 'too few'", () => {
  assert.deepEqual(L.compare(0.347, 0.298, { rate: true }), { kind: "pts", text: "+4.9 pts", dir: "up" });
  assert.equal(L.compare(0.2, 0.25, { rate: true }).text, "−5.0 pts");
  assert.equal(L.compare(0, 0, { rate: true }).kind, "none");
  assert.equal(L.compareLine(0.347, 0.298, { rate: true, days: 7 }).line, "+4.9 pts vs the previous 7 days");
  assert.equal(L.periodWords({ days: 7 }), "vs the previous 7 days");
  assert.equal(L.periodWords({ days: 30 }), "vs the previous 30 days");
  assert.equal(L.periodWords({ days: 1 }), "vs the previous day");
  assert.equal(L.periodWords({ days: 1, range: "today" }), "vs yesterday by this time");
  /* an average or an amount under 10 is not "too few": min 0 keeps the percentage */
  assert.equal(L.compare(0.31, 0.26, { min: 0 }).text, "+19%");
  assert.equal(L.compare(8, 4, { min: 0 }).text, "+100%");
  assert.equal(L.compare(8, 4).text, "+4", "a count of 4 before is too few");
});

test("the Today tiles and the songs' Rising pill go through the same rule", () => {
  /* change() keeps what it said before for ordinary cases (tests/hq-today.test.mjs) */
  assert.deepEqual(L.change(120, 100), { text: "+20%", dir: "up" });
  assert.deepEqual(L.change(5, 0), { text: "new", dir: "up" });
  assert.deepEqual(L.change(null, 100), { text: "–", dir: "flat" });
  /* and can no longer say a five-digit percentage */
  assert.equal(L.change(2428, 1, { count: true }).text, "+2,427");
  assert.equal(L.change(2428, 1).text, "+2,427", "past ×999 the difference, with or without the count rule");
  assert.equal(L.change(40, 2).text, "×20");
  assert.equal(L.change(40, 2, { count: true }).text, "+38");
  /* a song's pill: the ordinary line is unchanged, the absurd one is not */
  assert.equal(L.trendPill({ trend: "rising", momentum: 10.2 }).text, "Rising +10% vs the 7 days before");
  assert.equal(L.trendPill({ trend: "rising", momentum: 242700, week: 2428, prevWeek: 1 }).text, "Rising +2,427 vs the 7 days before");
  assert.equal(L.trendPill({ trend: "rising", momentum: 2328, week: 2428, prevWeek: 100 }).text, "Rising ×24 vs the 7 days before");
  assert.equal(L.trendPill({ trend: "rising", momentum: 2400 }).text, "Rising ×25 vs the 7 days before");
  assert.equal(L.pctWords(266), "+266%");
  assert.equal(L.pctWords(-4), "-4%");
});

test("Pages says its 'vs' line with the rule, not with its own arithmetic", () => {
  const pages = src("js/hq-pages.js");
  assert.match(pages, /HQLib\.compareLine\(cur, prev, \{ rate: !!isRate, range: data\.range, days: data\.days \}\)/);
  assert.doesNotMatch(pages, /toFixed\(0\) \+ "%"/, "the old (cur - prev) / prev percentage is gone");
  assert.doesNotMatch(pages, /"previous " \+|\(cur - prev\) \/ prev/);
});

/* ---------- 2. the row under a chart agrees with the card ---------- */
test("the summary row is the card's own number and the same-length period before, said plainly", () => {
  /* the card says 2,428 for these 7 days; the 7 before had 1,110 */
  const line = week([210, 260, 318, 322, 360, 420, 538]);
  assert.equal(line.reduce((n, p) => n + p.v, 0), 2428);
  const html = C.html(line, { label: "Visits", unit: "visits", sum: { current: 2428, previous: 1110, days: 7, range: "7d" } });
  assert.match(html, /Previous 7 days <b>1,110<\/b>/);
  assert.match(html, /These 7 days <b>2,428<\/b>/);
  assert.doesNotMatch(html, /Last period|This period/);
  assert.doesNotMatch(html, />1,318<|>1,110<\/b><\/span><span>This/, "never the last three or four days added up");
  /* the row's numbers are the ones handed in, whatever the line adds up to (People: someone who came on two
     days is one person, so the card is not the sum of the line) */
  const people = C.html(line, { sum: { current: 1500, previous: 900, days: 7 } });
  assert.match(people, /These 7 days <b>1,500<\/b>/);
  /* the words follow the range */
  assert.deepEqual(C.periodSummary({ current: 31, previous: 24, days: 30 }, {}), { prev: { label: "Previous 30 days", text: "24" }, cur: { label: "These 30 days", text: "31" } });
  assert.deepEqual(C.periodSummary({ current: 31, previous: 24, days: 1, range: "today" }, {}), { prev: { label: "Yesterday by now", text: "24" }, cur: { label: "Today", text: "31" } });
  assert.equal(C.periodSummary({ current: 31, previous: 24, days: 1 }, {}).prev.label, "The day before");
  assert.equal(C.periodSummary({ current: 0.349, previous: 0.298, days: 7 }, { format: "rate" }).cur.text, "34.9%");
  assert.equal(C.periodSummary({ current: 12.5, previous: 9, days: 7 }, { currency: "USD" }).cur.text, "USD 12.50");
  /* a row that could not agree is not drawn: no period before (All time), a number not read, no numbers at all */
  assert.equal(C.periodSummary({ current: 31, previous: 24, days: 50, range: "all" }, {}), null);
  assert.equal(C.periodSummary({ current: 31, previous: null, days: 7 }, {}), null);
  assert.equal(C.periodSummary(null, {}), null);
  for (const o of [{}, { totals: true }, { sum: { current: 5, previous: null, days: 7 } }]) assert.doesNotMatch(C.html(line, o), /hqchart-sum/);
  assert.equal(C.periodTotals, undefined, "the chart no longer splits its own line in two");
});

test("every card hands its chart its own numbers: Pages, and the Today tiles", () => {
  const pages = src("js/hq-pages.js");
  assert.match(pages, /opts\.sum = \{ current: o\.now, previous: o\.before, days: data\.days, range: data\.range \}/);
  assert.match(pages, /mountChart\("sVisits", sp\.visits, \{[^}]*\}, \{ prev: was\.visits, now: k\.visits, before: p\.visits \}\)/);
  assert.match(pages, /mountChart\("sTaps", sp\.taps, \{[^}]*\}, \{ prev: was\.taps, now: k\.taps, before: p\.taps \}\)/);
  assert.match(pages, /now: k\.unique, before: p\.unique/);
  assert.match(pages, /now: k\.ctr, before: p\.ctr/);
  assert.doesNotMatch(pages + src("js/hq.js") + src("js/hq-growth.js") + src("js/hq-phone.js"), /totals:\s*true/, "nobody asks for the old halves");
  /* a tile's row = the tile's number and the overview's period before */
  const ov = { range: "7d", days: 7, prev: { taps: 73, spend: 20 }, spend: { connected: true, currency: "USD" },
    series: week([10, 12, 20, 30, 15, 14, 19]).map((p) => ({ d: p.d, taps: p.v, spend: 3 })) };
  const tiles = L.tiles({ ov });
  const taps = tiles.find((t) => t.key === "taps"), spend = tiles.find((t) => t.key === "spend");
  assert.equal(taps.value, "120");
  assert.deepEqual(taps.sum, { current: 120, previous: 73, days: 7, range: "7d" });
  assert.deepEqual(spend.sum, { current: 21, previous: 20, days: 7, range: "7d" });
  assert.equal(tiles.find((t) => t.key === "cpt").sum, undefined, "a cost per tap does not add up: no row");
  assert.equal(L.tiles({ ov: { ...ov, range: "all" } }).find((t) => t.key === "taps").sum, null, "All time has no period before");
  assert.match(src("js/hq.js"), /sum: x\.sum \|\| null,/);
});

/* ---------- 3. the scale ---------- */
test("nice ticks: 1, 2, 2.5 or 5 times a power of ten, from 0, with the least room wasted", () => {
  const ticks = (max, o) => C.niceTicks(0, max, o).values;
  assert.deepEqual(ticks(1310, { whole: true }), [0, 500, 1000, 1500]);
  assert.deepEqual(ticks(52, { whole: true }), [0, 20, 40, 60]);
  assert.deepEqual(ticks(26605, { whole: true }), [0, 10000, 20000, 30000]);
  assert.deepEqual(ticks(4368, { whole: true }), [0, 2500, 5000]);
  assert.deepEqual(ticks(100, { whole: true }), [0, 50, 100]);
  assert.deepEqual(ticks(0.347), [0, 0.2, 0.4]);
  assert.deepEqual(ticks(1.53), [0, 1, 2]);
  /* whole things never get half of one on a tick */
  assert.deepEqual(ticks(3, { whole: true }), [0, 1, 2, 3]);
  assert.deepEqual(ticks(7, { whole: true }), [0, 5, 10]);
  assert.deepEqual(ticks(1, { whole: true }), [0, 1]);
  assert.deepEqual(ticks(0, { whole: true }), [0, 1], "nothing at all: still a scale");
  /* every step is a nice one, the top holds the highest reading, at most four labels */
  for (const max of [1, 3, 9, 14, 37, 88, 119, 250, 999, 1001, 4368, 15000, 77777, 123456, 0.02, 0.5, 2.6, 19.99]) {
    const s = C.niceTicks(0, max, { whole: Number.isInteger(max) });
    const lead = s.step / Math.pow(10, Math.floor(Math.log10(s.step) + 1e-9));
    assert.ok([1, 2, 2.5, 5].some((m) => Math.abs(lead - m) < 1e-6), max + ": step " + s.step);
    assert.equal(s.bottom, 0);
    assert.ok(s.top >= max, max + ": top " + s.top);
    assert.ok(s.values.length >= 2 && s.values.length <= 4, max + ": " + s.values);
    assert.ok(s.top - max < s.step + 1e-9, max + ": no empty step above the highest reading");
  }
  /* a line that goes under 0 keeps 0 on a tick */
  assert.ok(C.niceTicks(-30, 80, {}).values.includes(0));
  /* the model uses it, and the ticks sit where their numbers are */
  const m = C.model(week([210, 260, 318, 322, 360, 420, 538]));
  assert.deepEqual(m.ticks.map((t) => t.text), ["0", "200", "400", "600"]);
  assert.deepEqual(m.ticks.map((t) => Math.round(t.y)), [100, 67, 33, 0]);
});

test("compact labels: 1K, 1.5K, 12.4K, 1.2M, and money with its currency", () => {
  assert.equal(C.compact(0), "0");
  assert.equal(C.compact(950), "950");
  assert.equal(C.compact(1000), "1K");
  assert.equal(C.compact(1500), "1.5K");
  assert.equal(C.compact(12400), "12.4K");
  assert.equal(C.compact(12449), "12.4K");
  assert.equal(C.compact(1234567), "1.2M");
  assert.equal(C.compact(999950), "1M", "never 1000K");
  assert.equal(C.compact(-1500), "-1.5K");
  assert.equal(C.compact(2.5), "2.5");
  assert.equal(C.compact(0.26), "0.26");
  assert.equal(C.compact(0.26, { currency: "USD" }), "USD 0.26");
  assert.equal(C.compact(3, { currency: "USD" }), "USD 3.00");
  assert.equal(C.compact(1500, { currency: "USD" }), "USD 1.5K");
  assert.equal(C.compact(null), "");
  assert.equal(C.compact("x"), "");
  /* on the axis: short; in the reader: the whole number */
  const m = C.model(week([900, 1200, 12400]), {});
  assert.deepEqual(m.ticks.map((t) => t.text), ["0", "5K", "10K", "15K"]);
  assert.equal(C.valueAt(m, 1).label, "Wed 25 Nov · 12,400");
  assert.deepEqual(C.model(week([0.2, 0.31, 0.35]), { format: "rate" }).ticks.map((t) => t.text), ["0%", "20%", "40%"]);
});

/* ---------- 4. the shape ---------- */
/* every point on the cubic pieces of a path, 40 steps a piece */
function along(d) {
  const nums = d.replace(/[MLCZ]/g, " ").trim().split(/\s+/).map(Number);
  const cmds = [...d.matchAll(/([MLC])([^MLCZ]*)/g)].map((m) => [m[1], m[2].trim().split(/\s+/).map(Number)]);
  assert.ok(nums.every((n) => isFinite(n)), "only numbers in the path");
  const out = [];
  let x = 0, y = 0;
  for (const [c, a] of cmds) {
    if (c === "M" || c === "L") { x = a[0]; y = a[1]; out.push([x, y]); continue; }
    for (let t = 0; t <= 1.0001; t += 0.025) {
      const u = 1 - t;
      out.push([u * u * u * x + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t * t * t * a[4], u * u * u * y + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t * t * t * a[5]]);
    }
    x = a[4]; y = a[5];
  }
  return out;
}
test("the line is a smooth monotone curve: through every reading, never under 0 or over the highest one", () => {
  const cases = [
    [0, 0, 500, 0, 0, 1310, 900],          /* spikes from the floor: a plain spline would dip under 0 here */
    [1, 0, 0, 0, 2400, 0, 0],
    [0, 1, 0, 1, 0, 1, 0],
    [5, 5, 5, 5, 5, 5, 5],
    [0, 0, 0, 0, 0, 0, 3],
    [1310, 2, 1, 0, 0, 0, 0],
    [3, 9, 27, 81, 243, 729, 2187]
  ];
  for (const vals of cases) {
    const m = C.model(week(vals));
    const d = C.curve(m.points);
    const max = Math.max(...vals), top = Math.min(...m.points.map((p) => p.y));
    const pts = along(d);
    assert.match(d, /C/, "curved, not a polyline");
    for (const [x, y] of pts) {
      assert.ok(y <= 100 + 1e-9, vals + ": the curve went under 0 (y " + y + ")");
      assert.ok(y >= top - 1e-9, vals + ": the curve went over the highest reading " + max);
      assert.ok(x >= -1e-9 && x <= 100 + 1e-9);
    }
    /* it passes through every reading */
    m.points.forEach((p) => assert.ok(pts.some(([x, y]) => Math.abs(x - p.x) < 0.006 && Math.abs(y - p.y) < 0.006), vals + ": misses " + p.v));
    /* left to right, never back on itself */
    for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] >= pts[i - 1][0] - 1e-9);
  }
  /* between two readings the curve stays between them (so a rise never dips first) */
  const rise = along(C.curve([{ x: 0, y: 90 }, { x: 50, y: 60 }, { x: 100, y: 10 }]));
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i][1] <= rise[i - 1][1] + 1e-9);
  /* one point, two points, none */
  assert.equal(C.curve([]), "");
  assert.equal(C.curve([{ x: 1, y: 2 }]), "M1.00 2.00");
  assert.equal(C.curve([{ x: 0, y: 0 }, { x: 100, y: 50 }]), "M0.00 0.00L100.00 50.00");
});

test("the drawn line: one svg, the soft fill under it, a gap stays a gap, the period before is a dashed line on the same scale", () => {
  const html = C.html(week([0, 0, 500, 0, 0, 1310, 900]), { label: "Visits", unit: "visits", prev: [40, 60, 80, 2000, 90, 70, 50] });
  assert.equal((html.match(/<svg/g) || []).length, 1, "one svg per chart");
  assert.equal((html.match(/class="hqchart-line"/g) || []).length, 1);
  assert.equal((html.match(/class="hqchart-area"/g) || []).length, 1);
  assert.equal((html.match(/class="hqchart-prev"/g) || []).length, 1);
  assert.ok(html.indexOf("hqchart-prev") < html.indexOf("hqchart-area"), "the line before is drawn under this period's");
  assert.match(html, /class="hqchart-line" d="M[\d. ]+C/);
  /* the scale holds both lines: the period before reached 2,000 */
  const m = C.model(week([0, 0, 500, 0, 0, 1310, 900]), { prev: [40, 60, 80, 2000, 90, 70, 50] });
  assert.equal(m.top, 2000);
  assert.equal(m.hasPrev, true);
  assert.equal(m.points[3].p, 2000);
  assert.equal(m.points[3].py, 0);
  /* the keys in the row say which line is which */
  const keyed = C.html(week([1, 2, 3, 4, 5, 6, 7]), { prev: [1, 1, 1, 1, 1, 1, 1], sum: { current: 28, previous: 7, days: 7 } });
  assert.match(keyed, /<i class="hqchart-key dash"><\/i>Previous 7 days <b>7<\/b>/);
  assert.match(keyed, /<i class="hqchart-key"><\/i>These 7 days <b>28<\/b>/);
  assert.doesNotMatch(C.html(week([1, 2, 3, 4, 5, 6, 7]), { sum: { current: 28, previous: 7, days: 7 } }), /hqchart-key/, "one line: no key");
  /* no period before = no dashed line; a running total that fits its own numbers never draws one */
  assert.doesNotMatch(C.html(week([1, 2, 3])), /hqchart-prev/);
  assert.doesNotMatch(C.html(week([4200, 4210, 4230]), { fit: true, prev: [1, 2, 3] }), /hqchart-prev/);
  /* a gap in this period breaks the line (two pieces), and the dashed line breaks at its own gaps */
  const gap = C.html(week([5, 6, null, 7, 8, 9, 4]), { prev: [1, 2, 3, null, 5, 6, 7] });
  assert.equal((gap.match(/class="hqchart-line"/g) || []).length, 2);
  assert.equal((gap.match(/class="hqchart-prev"/g) || []).length, 2);
  /* the fill and its gradient are CSS; the gradients are put on the page once, by the script */
  assert.match(CSS, /\.hqchart-grad \.hqchart-area\{fill:url\(#hqg-accent\)/);
  assert.match(CSS, /\.hqchart-prev\{[^}]*stroke-dasharray:/);
  assert.match(CSS, /\.hqchart-line\{[^}]*stroke-width:2;[^}]*vector-effect:non-scaling-stroke/);
  const chart = src("js/hq-chart.js");
  assert.match(chart, /"hqg-" \+ tone/);
  assert.equal((chart.match(/document\.body\.appendChild\(svg\)/g) || []).length, 1);
});

/* ---------- 5. the dates under a chart ---------- */
test("x labels: '23 Nov', never wrapped, and as many as the row has room for (up to 5)", () => {
  const seven = week([1, 2, 3, 4, 5, 6, 7]);
  const texts = (pts, w, o) => C.xLabels(pts, w, o).map((l) => l.text);
  assert.deepEqual(texts(seven, 110), ["23 Nov", "29 Nov"]);
  assert.deepEqual(texts(seven, 200), ["23 Nov", "26 Nov", "29 Nov"]);
  assert.deepEqual(texts(seven, 250), ["23 Nov", "25 Nov", "27 Nov", "29 Nov"]);
  assert.deepEqual(texts(seven, 320), ["23 Nov", "25 Nov", "27 Nov", "29 Nov"], "5 would be uneven over 7 days: 4, two days apart");
  assert.deepEqual(texts(seven, undefined), ["23 Nov", "29 Nov"], "no width given: the two ends");
  /* a row too narrow for two dates side by side (they sat on top of each other) names the newest day only */
  assert.deepEqual(texts(seven, 107), ["29 Nov"]);
  assert.deepEqual(texts(seven, 108), ["23 Nov", "29 Nov"]);
  const month = [];
  for (let d = 1; d <= 29; d++) month.push({ d: "2026-11-" + String(d).padStart(2, "0"), v: d });
  assert.deepEqual(texts(month, 320), ["1 Nov", "8 Nov", "15 Nov", "22 Nov", "29 Nov"]);
  assert.deepEqual(texts(month, 240), ["1 Nov", "10 Nov", "20 Nov", "29 Nov"]);
  assert.deepEqual(texts(month, 180), ["1 Nov", "15 Nov", "29 Nov"]);
  assert.deepEqual(texts(month, 179), ["1 Nov", "29 Nov"]);
  /* never more labels than points, always both ends, never the weekday, never a wrap */
  assert.deepEqual(texts(week([1, 2, 3]), 400), ["23 Nov", "24 Nov", "25 Nov"]);
  for (const w of [0, 60, 107, 108, 110, 179, 180, 239, 240, 299, 300, 390, 900, 2000]) {
    const got = C.xLabels(month, w);
    assert.ok(got.length >= 1 && got.length <= 5, w + ": " + got.length);
    assert.ok(w < 108 ? got.length === 1 : got.length >= 2, w + ": two dates from 108px");
    assert.ok(w < 180 || got.length >= 3, w + ": three to five once there is room");
    if (got.length > 1) assert.equal(got[0].i, 0);
    assert.equal(got[got.length - 1].i, 28, "the newest day is always named");
    got.forEach((l) => assert.match(l.text, /^\d{1,2} [A-Z][a-z]{2}$/));
    assert.equal(got.length, C.xCount(w));
  }
  assert.equal(C.shortDate("2026-11-03"), "3 Nov");
  /* hours on bars: from the first hour, in round steps */
  const hours = [];
  for (let h = 0; h < 24; h++) hours.push({ label: String(h).padStart(2, "0") + ":00", vs: [h, 1] });
  assert.deepEqual(texts(hours, 320, { kind: "bars" }), ["00:00", "06:00", "12:00", "18:00"]);
  assert.deepEqual(texts(hours, 200, { kind: "bars" }), ["00:00", "08:00", "16:00"]);
  assert.deepEqual(texts(hours, 120, { kind: "bars" }), ["00:00", "12:00"]);
  assert.deepEqual(texts(hours, 90, { kind: "bars" }), ["00:00"]);
  assert.deepEqual(texts(hours.map((h) => ({ label: h.label, v: 1 })), 320), ["00:00", "06:00", "12:00", "18:00"], "a line by the hour too");
  /* the page shows the set that fits: the chart writes each set once, the CSS picks by the row's own width, and
     the steps in the CSS are the steps of the rule */
  const html = C.html(seven, {});
  assert.match(html, /<div class="hqchart-xs n1">/);
  assert.match(html, /<div class="hqchart-xs n2">/);
  assert.match(html, /<div class="hqchart-xs n3">/);
  assert.match(html, /<div class="hqchart-xs n4 n5">/, "4 and 5 pick the same dates here: written once");
  const steps = [...CSS.matchAll(/@container \(min-width:(\d+)px\)\{\.hqchart-xs\.n(\d)\{display:none\}\.hqchart-xs\.n(\d)\{display:block\}\}/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
  assert.deepEqual(steps, [[C.X_STEPS[0], 1, 2], [C.X_STEPS[1], 2, 3], [C.X_STEPS[2], 3, 4], [C.X_STEPS[3], 4, 5]]);
  assert.deepEqual(C.X_STEPS, [108, 180, 240, 300]);
  assert.match(CSS, /\.hqchart-x\{[^}]*container-type:inline-size/);
  assert.match(CSS, /\.hqchart-xs\{display:none\}\s*\.hqchart-xs\.n1\{display:block\}/, "without container queries: the newest date");
  assert.match(CSS, /\.hqchart-xs span\{[^}]*white-space:nowrap/);
  assert.match(CSS, /\.hqchart-ylabels span\{[^}]*white-space:nowrap/);
  /* a label is centred on its point and kept inside the row: half its letters from either end */
  assert.match(html, /<span style="left:clamp\(3\.0ch,0\.00%,calc\(100% - 3\.0ch\)\)">23 Nov<\/span>/);
  assert.match(html, /<span style="left:clamp\(3\.0ch,100\.00%,calc\(100% - 3\.0ch\)\)">29 Nov<\/span>/);
  /* the scale's column is as wide as its longest number, and the dates start where the plot starts */
  assert.match(C.html(week([900, 1200, 12400]), {}), /class="hqchart-ylabels" style="width:3ch"/);
  assert.match(C.html(week([210, 260, 538]), {}), /class="hqchart-x" style="margin-left:calc\(3ch \+ 6px\)"/);
  assert.match(C.html(week([4200, 4210, 4230]), { fit: true }), /class="hqchart-ylabels" style="width:5ch"/);
});

/* ---------- 6. reading a point ---------- */
test("the reader says the day and what the number counts", () => {
  const m = C.model(week([210, 260, 318, 322, 360, 420, 1310]), { unit: "visits", unit1: "visit" });
  assert.equal(C.valueAt(m, 1).label, "Sun 29 Nov · 1,310 visits");
  assert.equal(C.valueAt(m, 0).label, "Mon 23 Nov · 210 visits");
  assert.equal(C.valueAt(C.model(week([1, 5]), { unit: "visits", unit1: "visit" }), 0).label, "Mon 23 Nov · 1 visit");
  assert.equal(C.valueAt(C.model(week([0.2, 0.349]), { format: "rate" }), 1).label, "Tue 24 Nov · 34.9%");
  assert.equal(C.valueAt(C.model(week([0.31, 0.26]), { currency: "USD", unit: "a tap" }), 1).label, "Tue 24 Nov · USD 0.26 a tap");
  assert.equal(C.valueAt(C.model(week([5, null, 7]), { unit: "taps" }), 0.5).label, "Tue 24 Nov · no reading");
  /* what the reader needs travels with the chart, and the chart can be reached and read with the keyboard */
  const html = C.html(week([210, 260, 318, 322, 360, 420, 1310]), { label: "Visits", unit: "visits", unit1: "visit", prev: [1, 2, 3, 4, 5, 6, 7], prevLabel: "7 days before" });
  const opts = JSON.parse(unesc(html.match(/data-opts="([^"]*)"/)[1]));
  const pts = JSON.parse(unesc(html.match(/data-pts="([^"]*)"/)[1]));
  assert.equal(opts.unit, "visits");
  assert.equal(opts.prevLabel, "7 days before");
  assert.equal(pts[6].p, 7);
  const again = C.model(pts, opts);
  assert.equal(C.valueAt(again, 1).label, "Sun 29 Nov · 1,310 visits");
  assert.equal(again.points[6].py, C.model(week([210, 260, 318, 322, 360, 420, 1310]), { prev: [1, 2, 3, 4, 5, 6, 7] }).points[6].py);
  assert.match(html, /tabindex="0" role="slider"/);
  assert.match(html, /aria-valuetext="Sun 29 Nov · 1,310 visits"/);
  assert.match(html, /aria-label="Visits\. Latest Sun 29 Nov · 1,310 visits\. Left and right arrows read each day\."/);
  assert.equal(C.stepIndex(3, 7, "ArrowLeft"), 2);
  assert.equal(C.stepIndex(3, 7, "ArrowRight"), 4);
});

test("one reader for the whole page, and nothing is measured while the finger moves", () => {
  const chart = src("js/hq-chart.js");
  /* one element, made once, moved into the chart being read */
  assert.equal((chart.match(/document\.createElement\(/g) || []).length, 1);
  assert.match(chart, /reader = document\.createElement\("div"\);\s*reader\.className = "hqchart-cursor";/);
  assert.match(chart, /stage\.appendChild\(r\);/);
  assert.doesNotMatch(C.html(week([1, 2, 3]), {}), /hqchart-cursor|hqchart-pill|hqchart-guide/);
  /* untrusted words go in as text */
  assert.match(chart, /children\[0\]\.textContent = parts\.when;/);
  assert.match(chart, /children\[1\]\.textContent = parts\.val;/);
  /* the plot's box is read in ONE place (once per touch or hover, then kept), and showing a point reads nothing */
  assert.equal((chart.match(/getBoundingClientRect\(\)/g) || []).length, 1);
  assert.doesNotMatch(chart, /offsetWidth|offsetHeight|clientWidth|clientHeight|getComputedStyle/);
  const show = chart.slice(chart.indexOf("function showIndex("), chart.indexOf("function showClient("));
  assert.doesNotMatch(show, /getBoundingClientRect|querySelectorAll/);
  assert.match(chart, /var rect = el\._rect;/);
  /* at most one write a frame, and the same day again writes nothing */
  assert.match(chart, /root\.requestAnimationFrame\(flush\)/);
  assert.match(chart, /if \(same && !pin && !speak\) return;/);
  /* hover, touch-scrub (sideways only: the page still scrolls), a tap pins, arrows move */
  assert.match(chart, /Math\.abs\(dy\) > Math\.abs\(dx\)/);
  assert.match(chart, /setPointerCapture/);
  assert.match(chart, /e\.key !== "ArrowLeft" && e\.key !== "ArrowRight"/);
  assert.match(CSS, /\.hqchart\{[^}]*touch-action:pan-y/);
  /* the pill keeps itself inside the plot by its own width, and sits above the plot (never over the line) */
  assert.match(chart, /r\._pill\.style\.transform = "translateX\(-" \+ f2\(p\.x\) \+ "%\)";/);
  assert.match(CSS, /\.hqchart-pill\{[^}]*bottom:calc\(100% \+ 8px\)[^}]*white-space:nowrap[^}]*pointer-events:none/);
  assert.match(CSS, /\.hqchart-cursor\{[^}]*pointer-events:none/);
  /* a chart's own svg rule beats a card's old sparkline rule (it pushed the line 8px under its dots) */
  assert.match(CSS, /\.hqchart \.hqchart-stage \.hqchart-svg\{height:100%;margin:0\}/);
});

/* ---------- 7. bars ---------- */
test("bars: one or two a day, round tops, the same scale, axis and reader as a line", () => {
  const days = week([40, 43, 49, 49, 50, 58, 52]).map((p, i) => ({ d: p.d, vs: [p.v, [14, 17, 15, 21, 14, 16, 18][i]] }));
  const o = { kind: "bars", label: "Visits and Spotify taps per day", ratio: true, series: [{ unit: "visits", unit1: "visit", tone: "grey" }, { unit: "taps", unit1: "tap", tone: "spot" }] };
  const m = C.model(days, o);
  assert.deepEqual(m.ticks.map((t) => t.text), ["0", "20", "40", "60"]);
  /* a bar sits in the middle of its slot, and the finger reads the slot it is in */
  assert.equal(m.points[0].x.toFixed(2), "7.14");
  assert.equal(m.points[6].x.toFixed(2), "92.86");
  assert.equal(C.valueAt(m, 0).index, 0);
  assert.equal(C.valueAt(m, 0.14).index, 0);
  assert.equal(C.valueAt(m, 0.15).index, 1);
  assert.equal(C.valueAt(m, 1).index, 6);
  assert.equal(C.valueAt(m, 0.999).label, "Sun 29 Nov · 52 visits · 18 taps · 34.6%");
  const html = C.html(days, o);
  assert.doesNotMatch(html, /<svg/, "bars are boxes: no svg at all");
  assert.equal((html.match(/class="hqchart-slot"/g) || []).length, 7);
  assert.equal((html.match(/<i class="grey"/g) || []).length, 7);
  assert.equal((html.match(/<i class="spot"/g) || []).length, 7);
  assert.match(html, /class="hqchart accent bars"/);
  assert.match(html, /<i class="grey" style="height:66\.67%"><\/i>/, "40 of 60");
  assert.match(html, />23 Nov</);
  assert.match(html, /aria-valuetext="Sun 29 Nov · 52 visits · 18 taps · 34\.6%"/);
  assert.match(CSS, /\.hqchart-slot i\{[^}]*border-radius:4px 4px 0 0/);
  assert.match(CSS, /\.hqchart-slot i\{[^}]*flex:0 1 12px/, "never wider than 12px");
  assert.match(CSS, /\.hqchart-slot\{[^}]*gap:2px/);
  /* a zero draws no bar (and no ratio is made up for a day with no visits) */
  const z = C.html([{ d: "2026-11-23", vs: [0, 0] }, { d: "2026-11-24", vs: [5, 1] }], o);
  assert.equal((z.match(/<i class="z"><\/i>/g) || []).length, 2);
  assert.equal(C.valueAt(C.model([{ d: "2026-11-23", vs: [0, 0] }, { d: "2026-11-24", vs: [5, 1] }], o), 0).label, "Mon 23 Nov · 0 visits · 0 taps");
  /* hours: the label on the axis, the whole hour in the reader */
  const hours = [];
  for (let h = 0; h < 24; h++) hours.push({ label: String(h).padStart(2, "0") + ":00", tip: String(h).padStart(2, "0") + ":00–" + String(h).padStart(2, "0") + ":59", vs: [h, 1] });
  assert.equal(C.valueAt(C.model(hours, o), 0.5).label, "12:00–12:59 · 12 visits · 1 tap · 8.3%");
  /* bars with nothing in them still draw their axes; no rows at all draws nothing */
  assert.match(C.html([{ d: "2026-11-23", vs: [0, 0] }], o), /hqchart-slot/);
  assert.equal(C.html([], o), "");
  /* 19 Dec 2026: Pages charts are restored within Ads without the old dashboard. */
  const pages = src("js/hq-traffic.js");
  assert.match(pages, /\$\("ts"\)\.innerHTML = HQChart\.html\(rows, \{ kind: "bars"/);
  assert.match(pages, /\$\("hist"\)\.innerHTML = window\.HQChart \? HQChart\.html\(/);
  assert.doesNotMatch(pages, /setAttribute\("viewBox"|svg\.innerHTML|onpointermove|addEventListener\("resize"/);
  assert.match(PAGE, /id="ts"[\s\S]+id="hist"/);
  assert.match(PAGE, /<script[^>]+hq-chart\.js[\s\S]+<script[^>]+hq-traffic\.js/);
  assert.doesNotMatch(PAGE, /<script[^>]+hq-pages\.js/);
  assert.doesNotMatch(PAGE, /id="tip"/);
});

/* ---------- 8. cost per tap ---------- */
test("Cost per tap has its own chart: a day's spend ÷ its taps, and a day with no taps is a gap, not 0", () => {
  const days = week([0, 0, 0, 0]).map((p) => ({ d: p.d }));
  const spend = [{ d: "2026-11-23", spend: 9, taps: 6, cpt: 1.5 }, { d: "2026-11-24", spend: 9, taps: 0, cpt: null }, { d: "2026-11-26", spend: 12, taps: 10, cpt: 1.2 }];
  const s = L.cptSeries(days, spend);
  assert.deepEqual(s, [{ d: "2026-11-23", v: 1.5 }, { d: "2026-11-24", v: null }, { d: "2026-11-25", v: null }, { d: "2026-11-26", v: 1.2 }]);
  assert.equal(s[1].v, null, "spent, nobody tapped: no cost per tap");
  assert.equal(s[2].v, null, "nothing spent that day: no cost per tap");
  assert.deepEqual(L.cptSeries(days, null).map((p) => p.v), [null, null, null, null]);
  assert.deepEqual(L.cptSeries([{ d: "2026-11-23" }], [{ d: "2026-11-23", spend: 0, taps: 4 }]), [{ d: "2026-11-23", v: null }]);
  const m = C.model(s, { currency: "USD", unit: "a tap" });
  assert.equal(m.points[1].gap, true);
  assert.equal(m.points[1].y, null);
  assert.equal(C.valueAt(m, 1 / 3).label, "Tue 24 Nov · no reading");
  assert.equal(C.valueAt(m, 1).label, "Thu 26 Nov · USD 1.20 a tap");
  const html = C.html(s, { label: "Cost per tap", currency: "USD", unit: "a tap" });
  assert.doesNotMatch(html, /hqchart-line/, "two readings three days apart: two dots, no line across the gap");
  assert.equal((html.match(/class="hqchart-dotpt"/g) || []).length, 2);
  /* 19 Dec 2026: the cost per tap chart is back alongside the other page KPIs in Ads. */
  assert.match(PAGE, /id="cptCard"[\s\S]+id="sCpt"/);
  const pages = src("js/hq-traffic.js");
  assert.match(pages, /HQLib\.cptSeries\(\(data\.series && data\.series\.day\) \|\| \[\], sp\.days\)/);
  assert.match(pages, /\$\("sCpt"\)\.innerHTML = HQChart\.html\(series, \{ label: "Cost per tap", currency: sp\.currency \|\| "", unit: "a tap" \}\)/);
});

/* ---------- 9. the server hands over the period before, point for point ---------- */
test("/api/admin/data: spark.prev is the period before, day for day (nothing for All time)", () => {
  const days = ["2026-11-27", "2026-11-28", "2026-11-29"], before = ["2026-11-24", "2026-11-25", "2026-11-26"];
  const cur = summarize([], days, "touchme"), prev = summarize([], before, "touchme");
  cur.days = { "2026-11-27": { v: 10, t: 2, u: 9 }, "2026-11-29": { v: 20, t: 10, u: 18 } };
  prev.days = { "2026-11-24": { v: 4, t: 1, u: 4 }, "2026-11-25": { v: 8, t: 2, u: 7 } };
  const d = dashboard(cur, prev, days, "touchme", {}, before);
  assert.deepEqual(d.spark.visits, [10, 0, 20]);
  assert.deepEqual(d.spark.prev, { visits: [4, 8, 0], taps: [1, 2, 0], unique: [4, 7, 0], ctr: [0.25, 0.25, 0] });
  /* no period before (All time), or one of another length: no line is offered */
  assert.equal(dashboard(cur, prev, days, "touchme").spark.prev, undefined);
  assert.equal(dashboard(cur, prev, days, "touchme", {}, []).spark.prev, undefined);
  assert.equal(dashboard(cur, prev, days, "touchme", {}, before.slice(1)).spark.prev, undefined);
  /* one day: hour against hour */
  const one = dashboard(summarize([], ["2026-11-29"], "touchme"), summarize([], ["2026-11-28"], "touchme"), ["2026-11-29"], "touchme", {}, ["2026-11-28"]);
  assert.equal(one.spark.unit, "hour");
  assert.equal(one.spark.prev.visits.length, 24);
  assert.equal(one.spark.prev.unique, null);
  assert.match(src("netlify/functions/admin.mjs"), /dashboard\(cur, prev, r\.days, link\.id, extra, r\.prev\)/);
});

/* ---------- 10. the page ---------- */
test("the chart's CSS: one set of sizes, nothing under 13px, and the phone's 16px field rule is still the last rule", () => {
  const a = CSS.indexOf("/* one chart for every line and every bar on /hq"), b = CSS.indexOf("/* ---------- v18 (21 Nov 2026): Needs you cards");
  assert.ok(a > 0 && b > a);
  const block = CSS.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, "");
  [...block.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)].forEach((m) => assert.ok(Number(m[1]) >= 13, m[0]));
  assert.match(block, /\.hqchart-plot\{[^}]*height:128px/);
  assert.match(block, /\.hqchart-grid i\{[^}]*height:1px/);
  assert.doesNotMatch(block, /transition|animation/, "the chart's motion lives in MOTION B, under .view.m-enter");
  /* the bars' entrance is an entrance: under .view.m-enter, backwards, transform only (tests/hq-numbers.test.mjs
     checks every rule of the block) */
  assert.match(CSS, /@keyframes mb-rise\{from\{transform:scaleY\(0\)\}\}/);
  assert.match(CSS, /\.view\.m-enter \.hqchart-slot i\{[^}]*animation:mb-rise [^;}]* backwards/);
  /* the old hand-drawn Pages chart's rules went with it */
  assert.doesNotMatch(CSS, /\.pg #ts\{width|\.pg \.tip\{|\.pg \.hist i/);
  const rules = CSS.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.match(rules, /@media \(max-width:899px\)\{input,select,textarea\{font-size:16px !important\}\}$/);
});
