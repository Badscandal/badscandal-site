/* The shared /hq line chart (19 Nov 2026): lookup at x, last/this period, gaps stay gaps. */
/* v18, 21 Nov 2026: chart dates read "Tue 10 Nov", not the US "11/10/26" (Forge). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("../js/hq-chart.js");
const C = globalThis.HQChart;

const streams = [
  { d: "2026-11-08", v: 10 },
  { d: "2026-11-09", v: 20 },
  { d: "2026-11-11", v: 40 }
];

test("a missing day is a gap, and the scrub does not invent a value", () => {
  const m = C.model(streams);
  assert.equal(m.points.length, 4);
  assert.equal(m.points[2].d, "2026-11-10");
  assert.equal(m.points[2].v, null);
  assert.equal(m.points[2].gap, true);
  const at = C.valueAt(m, 2 / 3);
  assert.equal(at.index, 2);
  assert.equal(at.date, "2026-11-10");
  assert.equal(at.value, null);
  assert.equal(at.gap, true);
  assert.equal(at.label, "Tue 10 Nov • no reading");
  assert.notEqual(at.value, 30);
  const px = C.valueAt(m, m.w * (2 / 3), m.w);
  assert.equal(px.value, null);
  assert.equal(px.gap, true);
  assert.equal(C.valueAt(m, 0).value, 10);
  assert.equal(C.valueAt(m, 1).label, "Wed 11 Nov • 40");
  assert.equal(C.periodTotals(m), null, "a gap in either window means no total");
  const html = C.html(streams, { totals: true, label: "Streams per day" });
  assert.doesNotMatch(html, /Last period/);
  assert.equal((html.match(/class="hqchart-line"/g) || []).length, 1, "the line stops at the gap; the single day is a dot");
  assert.match(html, /hqchart-dotpt/);
});

test("lookup at x reads the point under the finger, and the example pill is the real number", () => {
  const series = [];
  for (let day = 1; day <= 10; day++) series.push({ d: "2026-11-" + String(day).padStart(2, "0"), v: day === 10 ? 26605 : day * 1000 });
  const m = C.model(series);
  assert.equal(C.valueAt(m, 1).label, "Tue 10 Nov • 26,605");
  assert.equal(C.valueAt(m, 0).label, "Sun 1 Nov • 1,000");
  assert.deepEqual(m.ticks.map((t) => t.text), ["0", "20K", "40K"]);
  const edge = C.valueAt(m, m.plot.r, m.w);
  assert.equal(edge.value, 26605);
  assert.equal(edge.gap, false);
  const html = C.html(series, { totals: true, label: "Streams per day" });
  assert.match(html, /touch-action:pan-y/);
  assert.match(html, /tabindex="0"/);
  assert.match(html, />0</);
  assert.match(html, />20K</);
  assert.match(html, />40K</);
  assert.match(html, />Sun 1 Nov</);
  assert.match(html, />Tue 10 Nov</);
  assert.match(html, /Last period <b>15,000<\/b>/);
  assert.match(html, /This period <b>56,605<\/b>/);
});

test("last period and this period are the same length, and a zero is not a gap", () => {
  const even = C.model([
    { d: "2026-11-01", v: 10 }, { d: "2026-11-02", v: 20 },
    { d: "2026-11-03", v: 30 }, { d: "2026-11-04", v: 40 }
  ]);
  assert.deepEqual(C.periodTotals(even), { window: 2, last: 30, current: 70 });
  const odd = C.model([1, 2, 3, 4, 5]);
  assert.deepEqual(C.periodTotals(odd), { window: 2, last: 5, current: 9 });
  const html = C.html([1, 2, 3, 4, 5], { totals: true });
  assert.match(html, /Last period <b>5<\/b>/);
  assert.match(html, /This period <b>9<\/b>/);
  assert.doesNotMatch(html, /hqchart-x/);
  const z = C.model([{ d: "2026-11-01", v: 0 }, { d: "2026-11-02", v: 40 }]);
  assert.equal(z.points[0].gap, false);
  assert.equal(z.points[0].v, 0);
  assert.equal(z.points[0].y, 100);
  assert.equal(C.valueAt(z, 0).value, 0);
  assert.equal(C.valueAt(z, 0).label, "Sun 1 Nov • 0");
});

test("a level chart omits the totals, and arrows move one point at a time including a gap", () => {
  const html = C.html([{ d: "2026-11-01", v: 100 }, { d: "2026-11-02", v: 140 }], { totals: false, label: "Followers" });
  assert.doesNotMatch(html, /Last period/);
  assert.match(html, /aria-label="Followers/);
  assert.equal(C.html([{ d: "2026-11-01", v: 5 }]), "");
  assert.equal(C.html([null, null]), "");
  assert.equal(C.stepIndex(null, 4, "ArrowRight"), 3);
  assert.equal(C.stepIndex(null, 4, "ArrowLeft"), 2);
  assert.equal(C.stepIndex(2, 4, "ArrowLeft"), 1);
  assert.equal(C.stepIndex(0, 4, "ArrowLeft"), 0);
  assert.equal(C.stepIndex(1, 4, "Home"), 0);
  assert.equal(C.stepIndex(1, 4, "End"), 3);
  const src = readFileSync(new URL("../js/hq-chart.js", import.meta.url), "utf8");
  assert.match(src, /ArrowLeft/);
  assert.match(src, /setPointerCapture/);
  assert.match(src, /touch-action:pan-y/);
  assert.match(src, /Math\.abs\(dy\) > Math\.abs\(dx\)/);
});

/* 28 Nov 2026 (HQ motion, Luke: "modern and cool"): a running total can fit its own numbers, so a month of
   growth is visible; a daily count keeps its 0. The line gets its own layer (it draws in) and the newest point a dot. */
const month = [];
for (let day = 1; day <= 24; day++) month.push({ d: "2026-11-" + String(day).padStart(2, "0"), v: 4200 + day * 7 - (day === 24 ? 7 : 0) });
month[23].v = 4361;

test("fit: a running total starts near its numbers, on a round number, with bottom / middle / top ticks", () => {
  const m = C.model(month, { fit: true });
  assert.ok(m.bottom > 0, "not from 0");
  assert.ok(m.bottom <= 4207, "the bottom is at or under the lowest reading");
  assert.ok(m.top >= 4361, "the top is at or over the highest");
  assert.equal(m.bottom, 4200);
  assert.equal(m.top, 4400);
  assert.equal(m.bottom % 100, 0, "a round number");
  assert.deepEqual(m.ticks.map((t) => t.v), [4200, 4300, 4400]);
  assert.deepEqual(m.ticks.map((t) => t.text), ["4,200", "4,300", "4,400"], "the ticks tell the three apart (not 4.2K 4.3K 4.4K rounded from something else)");
  assert.deepEqual(m.ticks.map((t) => t.y), [100, 50, 0]);
  /* every point is inside the plot, and the readings are the real ones */
  m.points.forEach((p) => assert.ok(p.y >= 0 && p.y <= 100));
  assert.equal(C.valueAt(m, 1).label, "Tue 24 Nov • 4,361");
  /* without fit nothing changes: the bottom is 0 */
  const plain = C.model(month);
  assert.equal(plain.bottom, 0);
  assert.equal(plain.top, 5000);
  assert.deepEqual(plain.ticks.map((t) => t.text), ["0", "2.5K", "5K"]);
  assert.equal(C.model(month, { fit: false }).bottom, 0);
});

test("fit: a level line, a tiny range, big numbers, numbers near 0 and a gap all stay sane", () => {
  const level = C.model([{ d: "2026-11-01", v: 500 }, { d: "2026-11-02", v: 500 }, { d: "2026-11-03", v: 500 }], { fit: true });
  assert.ok(isFinite(level.top) && isFinite(level.bottom) && level.top > level.bottom, "all equal: no divide by zero");
  assert.ok(level.bottom <= 500 && level.top >= 500);
  level.points.forEach((p) => assert.ok(isFinite(p.y) && p.y >= 0 && p.y <= 100));
  assert.deepEqual(level.ticks.map((t) => t.text), ["495", "500", "505"], "a level line sits on the middle tick");
  assert.equal(level.points[0].y, 50);
  const tiny = C.model([{ d: "2026-11-01", v: 1001 }, { d: "2026-11-02", v: 1002 }], { fit: true });
  assert.deepEqual([tiny.bottom, tiny.top], [1001, 1003]);
  assert.deepEqual(tiny.ticks.map((t) => t.text), ["1,001", "1,002", "1,003"], "whole followers: never half a person");
  const big = C.model([{ d: "2026-11-01", v: 124180 }, { d: "2026-11-02", v: 124420 }], { fit: true });
  assert.deepEqual([big.bottom, big.top], [124000, 124500]);
  assert.equal(new Set(big.ticks.map((t) => t.text)).size, 3);
  big.ticks.forEach((t) => assert.ok(t.text.length <= 7, t.text));
  /* the numbers already sit near 0: fit changes nothing (the usual 0-based scale is the better one) */
  const low = C.model([{ d: "2026-11-01", v: 10 }, { d: "2026-11-02", v: 5000 }], { fit: true });
  assert.deepEqual([low.bottom, low.top], [0, 5000]);
  const zero = C.model([{ d: "2026-11-01", v: 0 }, { d: "2026-11-02", v: 40 }], { fit: true });
  assert.deepEqual([zero.bottom, zero.top], [0, 40]);
  /* a missing day is still a gap */
  const gap = C.model([{ d: "2026-11-01", v: 4200 }, { d: "2026-11-03", v: 4300 }], { fit: true });
  assert.equal(gap.points[1].v, null);
  assert.equal(gap.points[1].gap, true);
  assert.equal(C.valueAt(gap, 0.5).label, "Mon 2 Nov • no reading");
});

test("the drawn chart: the line on its own layer, one dot on the newest point, and the scrub reads the same scale", () => {
  const html = C.html(month, { fit: true, totals: false, label: "Sample followers" });
  assert.equal((html.match(/class="hqchart-svg hqchart-ink"/g) || []).length, 1, "the line and the area sit on their own layer, over the grid");
  assert.ok(html.indexOf("hqchart-grid") < html.indexOf("hqchart-ink"), "the grid stays put under it");
  assert.ok(html.indexOf("hqchart-ink") < html.indexOf('class="hqchart-line"'));
  assert.equal((html.match(/class="hqchart-tip"/g) || []).length, 1);
  const last = C.model(month, { fit: true }).points[23];
  assert.ok(html.includes('<i class="hqchart-tip" style="left:' + last.x.toFixed(2) + "%;top:" + last.y.toFixed(2) + '%"></i>'), "the dot is on the newest reading");
  assert.ok(html.indexOf("hqchart-marks") < html.indexOf("hqchart-tip") && html.indexOf("hqchart-tip") < html.indexOf("hqchart-cursor"), "in the marks layer, which lets the finger through");
  /* the scrub rebuilds the chart from data-opts: fit travels with it, so the dot under the finger is on the line */
  const opts = JSON.parse(html.match(/data-opts="([^"]*)"/)[1].replace(/&quot;/g, '"'));
  assert.equal(opts.fit, true);
  const pts = JSON.parse(html.match(/data-pts="([^"]*)"/)[1].replace(/&quot;/g, '"'));
  const again = C.model(pts, opts);
  assert.deepEqual([again.bottom, again.top], [4200, 4400]);
  assert.match(html, />4,200</);
  assert.match(html, />4,400</);
  /* a chart without fit says so too, and still has its dot */
  const plain = C.html(month, { totals: false });
  assert.equal(JSON.parse(plain.match(/data-opts="([^"]*)"/)[1].replace(/&quot;/g, '"')).fit, false);
  assert.equal((plain.match(/class="hqchart-tip"/g) || []).length, 1);
  assert.match(plain, />2\.5K</);
  /* the newest reading is the last one that HAS a number */
  const tail = C.html([{ d: "2026-11-01", v: 10 }, { d: "2026-11-02", v: 20 }, { d: "2026-11-03", v: null }], {});
  assert.match(tail, /class="hqchart-tip" style="left:50\.00%/);
  assert.equal(C.html([{ d: "2026-11-01", v: 5 }]), "", "one reading: still no chart, so no dot");
});

test("Growth & Fans: the follower and subscriber charts fit; every other chart on HQ keeps its 0", () => {
  const src = (f) => readFileSync(new URL("../js/" + f, import.meta.url), "utf8");
  const growth = src("hq-growth.js");
  assert.match(growth, /HQChart\.html\(p\.series, \{[^}]*fit: true[^}]*\}\)/);
  ["hq.js", "hq-pages.js", "hq-phone.js", "hq-look.js"].forEach((f) => assert.doesNotMatch(src(f), /fit:\s*true/, f + ": daily counts start at 0"));
});
