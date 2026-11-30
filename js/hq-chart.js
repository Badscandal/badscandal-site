/* BADSCANDAL HQ · the one chart (19 Nov 2026; redrawn 30 Nov 2026, Luke: "improve the graphs site wide").
   Every line and every bar chart on /hq is this. No library.
   What it draws (30 Nov 2026):
   - lines are smooth MONOTONE curves (never above the highest or below the lowest reading between two points, so a
     count never dips under 0), a soft gradient under the line, round ticks (1, 2, 2.5, 5 x 10^n), short axis words
     (1K, 1.5K, 12.4K), dates on the axis that never wrap ("23 Nov") and are picked by the room there is
     (2 to 5; the page's CSS shows the set that fits, see xLabels), an optional faint dashed line for the period
     before (opts.prev), and an optional row under the chart with the CARD'S OWN numbers (opts.sum). The chart
     never adds up halves of its own line any more: that gave "This period 1,310" under a card that said 2,428.
   - bars (opts.kind "bars"): one or two bars a day or an hour, round tops, the same scale and axis.
   - reading a point: hover, touch-scrub (drag sideways; the page still scrolls up and down), a tap pins it,
     left and right arrows move it. ONE reader (guide, dot, the small "Sun 29 Nov · 1,310 visits" pill) is shared
     by every chart on the page and moved into the chart being read. Nothing is measured while the finger moves:
     the plot's box is read once when the finger lands, the pill keeps itself inside the plot with its own width.
   A missing day is a gap: the line breaks and the reader says "no reading". It never fills a gap with 0 or with
   a point in between. The plot is one stretched SVG (viewBox 0 0 100 100), so it fills its card at any width
   and stays sharp on any screen; the grid, the dots and the labels are plain boxes over it. */
(function (root) {
  "use strict";

  var W = 100, H = 100;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  /* the widths (px of the date row) from which 2, 3, 4 and 5 dates are shown (under the first: one); the same
     numbers are the @container steps of .hqchart-x in hq.html (tests/hq-charts.test.mjs keeps the two in step) */
  var X_STEPS = [108, 180, 240, 300];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function isDay(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || ""); }
  function addDays(d, n) {
    var x = new Date(d + "T12:00:00Z");
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
  }
  function dateLabel(d) {
    if (!isDay(d)) return "";
    /* v18 (21 Nov 2026, Forge): "Fri 13 Nov", never the US "11/13/26" */
    return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  }
  /* the axis: "23 Nov". Two short words that never wrap (the weekday is in the reader's pill) */
  function shortDate(d) {
    if (!isDay(d)) return "";
    return Number(d.slice(8, 10)) + " " + MONTHS[Number(d.slice(5, 7)) - 1];
  }
  function num(v) {
    if (v == null || v === "") return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function group(n) {
    var s = String(Math.abs(Math.round(n))), out = "";
    for (var i = 0; i < s.length; i++) {
      if (i && (s.length - i) % 3 === 0) out += ",";
      out += s.charAt(i);
    }
    return out;
  }
  function fixed(n, digits) {
    var sign = n < 0 ? "-" : "";
    var p = Math.pow(10, digits);
    var r = Math.round(Math.abs(n) * p);
    var whole = Math.floor(r / p);
    var frac = String(r % p);
    while (frac.length < digits) frac = "0" + frac;
    return sign + group(whole) + (digits ? "." + frac : "");
  }
  function trim(q, digits) {
    var s = q.toFixed(digits);
    return s.indexOf(".") < 0 ? s : s.replace(/\.?0+$/, "");
  }
  /* short words for an axis or a small label: 950, 1K, 1.5K, 12.4K, 1.2M; with a currency "USD 0.26", "USD 1.5K" */
  function compact(n, o) {
    n = num(n);
    if (n == null) return "";
    var sign = n < 0 ? "-" : "", a = Math.abs(n), body;
    if (a >= 999950) body = trim(a / 1000000, 1) + "M";
    else if (a >= 1000) body = trim(a / 1000, 1) + "K";
    else if (o && o.currency) body = fixed(a, 2);
    else if (Math.abs(a - Math.round(a)) < 0.001) body = group(a);
    else body = trim(a, a < 10 ? 2 : 1);
    return sign + (o && o.currency ? o.currency + " " : "") + body;
  }
  function rateText(v) {
    var pct = v * 100;
    return (Math.abs(pct - Math.round(pct)) < 0.05 ? String(Math.round(pct)) : String(Math.round(pct * 10) / 10)) + "%";
  }
  function autoDigits(points) {
    for (var i = 0; i < points.length; i++) {
      var v = points[i].v;
      if (v != null && Math.abs(v - Math.round(v)) > 0.001) return 2;
    }
    return 0;
  }
  function valueText(v, opts) {
    if (v == null || !isFinite(Number(v))) return "";
    v = Number(v);
    opts = opts || {};
    if (opts.format === "rate") return rateText(v);
    var digits = opts.currency ? 2 : (opts.digits != null ? opts.digits : 0);
    var body = fixed(v, digits);
    return opts.currency ? opts.currency + " " + body : body;
  }
  /* "1,310 visits" / "1 visit": the number with what it counts (opts.unit, opts.unit1 for exactly one) */
  function withUnit(v, opts, unit, unit1) {
    var t = valueText(v, opts);
    if (!t) return "";
    var u = Number(v) === 1 && unit1 ? unit1 : unit;
    return u ? t + " " + u : t;
  }
  /* what the reader says for a point: { when, val, was }. The pill writes each with textContent. */
  function pillParts(p, opts) {
    opts = opts || {};
    var when = (p && (p.tip || p.label || dateLabel(p.d))) || "";
    var val = "no reading", was = "";
    if (p && p.vs) {
      var names = opts.names || [], parts = [];
      p.vs.forEach(function (v, k) {
        if (v == null) return;
        var nm = names[k] || {};
        parts.push(withUnit(v, opts, nm.unit, nm.unit1));
      });
      if (opts.ratio && p.vs[0] && p.vs[1] != null) parts.push(rateText(p.vs[1] / p.vs[0]));
      if (parts.length) val = parts.join(" · ");
    } else if (p && p.v != null) val = withUnit(p.v, opts, opts.unit, opts.unit1);
    if (p && p.p != null) was = (opts.prevLabel || "before") + " " + valueText(p.p, opts);
    return { when: when, val: val, was: was };
  }
  /* 30 Nov 2026: "Sun 29 Nov · 1,310 visits" (it was "Sun 29 Nov • 1,310": the number now says what it counts) */
  function pillText(p, opts) {
    var x = pillParts(p, opts);
    return x.when ? x.when + " · " + x.val : x.val;
  }
  function tickText(v, opts) {
    if (opts && opts.format === "rate") return rateText(v);
    return compact(v);
  }
  function tidy(n) { return Number(n.toPrecision(12)); }
  /* Round ticks for a scale that holds min..max and always has 0 on it. The step is 1, 2, 2.5 or 5 times a power
     of ten; at most `most` steps (3 = four labels) and, when there is a choice, the scale that wastes the least
     room over the highest reading. Whole things (visits, taps) never get half a visit on a tick (o.whole).
     -> { bottom, top, step, values } */
  function niceTicks(min, max, o) {
    o = o || {};
    var most = o.most || 3;
    min = Math.min(0, num(min) == null ? 0 : Number(min));
    max = Math.max(0, num(max) == null ? 0 : Number(max));
    if (!(max - min > 0)) max = min + 1;
    var span = max - min, mult = [1, 2, 2.5, 5], best = null;
    var e0 = Math.floor(Math.log10(span));
    for (var exp = e0 - 1; exp <= e0 + 1; exp++) {
      for (var i = 0; i < mult.length; i++) {
        var step = tidy(mult[i] * Math.pow(10, exp));
        if (o.whole && Math.abs(step - Math.round(step)) > 1e-9) continue;
        var lo = Math.floor(min / step + 1e-9), hi = Math.ceil(max / step - 1e-9), n = hi - lo;
        if (n < 1 || n > most) continue;
        var waste = n * step - span;
        var better = !best || (n >= 2 && best.n < 2) ||
          ((n >= 2) === (best.n >= 2) && (waste < best.waste - 1e-9 || (Math.abs(waste - best.waste) <= 1e-9 && n > best.n)));
        if (better) best = { lo: lo, n: n, step: step, waste: waste };
      }
    }
    if (!best) return { bottom: min, top: max, step: span, values: [min, max] };
    var values = [];
    for (var k = 0; k <= best.n; k++) values.push(tidy((best.lo + k) * best.step));
    return { bottom: values[0], top: values[values.length - 1], step: best.step, values: values };
  }
  /* 28 Nov 2026 (HQ motion, Luke: "modern and cool"): a running total (followers, subscribers) can FIT its own
     numbers: the bottom is a round number at or under the lowest reading instead of 0, so a month of growth is a
     line that moves, not a flat one at the top of the box. bottom / middle / top are all round. A daily count
     (streams a day, spend) never asks for this: its 0 means something. null = no better than the 0-based scale
     (the numbers already sit near 0), so the usual one is used. */
  function fitScale(min, max) {
    if (!(min > 0) || !isFinite(max)) return null;
    var level = !(max - min > 0);
    var span = level ? Math.max(max * 0.02, 2) : max - min; /* a level line: a small window around it */
    var whole = Math.abs(min - Math.round(min)) < 1e-9 && Math.abs(max - Math.round(max)) < 1e-9;
    var steps = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5];
    for (var exp = Math.floor(Math.log10(span / 2)) - 1, guard = 0; guard < 8; exp++, guard++) {
      var pow = Math.pow(10, exp);
      for (var i = 0; i < steps.length; i++) {
        var step = steps[i] * pow;
        if (whole && Math.abs(step - Math.round(step)) > 1e-9) continue; /* whole followers: never half a person on a tick */
        if (level && step * 2 < span) continue;
        var bottom = Math.floor(min / step + 1e-9) * step;
        if (level && Math.abs(bottom - min) < 1e-9) bottom -= step; /* a level line sits in the middle, not on the floor */
        var top = bottom + 2 * step;
        if (top + 1e-9 < max) continue;
        bottom = Math.round(bottom * 1e6) / 1e6; top = Math.round(top * 1e6) / 1e6;
        return bottom > 0 ? { bottom: bottom, top: top } : null;
      }
    }
    return null;
  }
  /* the three ticks of a fitted scale must read as three different numbers: "4.2K 4.3K 4.4K" rounded from 4,150 /
     4,275 / 4,400 would lie, so under 10,000 the whole number is written, and above it K or M with as many decimals
     (up to 3) as it takes to tell them apart */
  function fitTicks(vals, opts) {
    if (opts && opts.format === "rate") return vals.map(rateText);
    var top = Math.max.apply(null, vals.map(Math.abs));
    if (top < 10000) return vals.map(function (v) { return Math.abs(v - Math.round(v)) < 1e-9 ? group(v) : fixed(v, 2).replace(/0$/, ""); });
    var div = top >= 1000000 ? 1000000 : 1000, unit = top >= 1000000 ? "M" : "K", out = [];
    for (var d = 0; d <= 3; d++) {
      out = vals.map(function (v) { return String(Number((v / div).toFixed(d))) + unit; });
      var exact = vals.every(function (v) { return Math.abs(Number((v / div).toFixed(d)) * div - v) < 1e-6; });
      if (exact) break;
    }
    return out;
  }
  function readPoint(p) {
    if (p == null || typeof p !== "object") {
      return { d: "", v: num(p), label: "", tip: "", p: null, vs: null, hi: false };
    }
    var raw = "v" in p ? p.v : ("value" in p ? p.value : null);
    var d = String(p.d || p.date || "");
    d = isDay(d.slice(0, 10)) ? d.slice(0, 10) : "";
    var vs = Array.isArray(p.vs) ? p.vs.slice(0, 2).map(num) : null;
    return {
      d: d, v: vs ? vs[0] : num(raw), label: p.label ? String(p.label).slice(0, 40) : "", tip: p.tip ? String(p.tip).slice(0, 40) : "",
      p: num("p" in p ? p.p : null), vs: vs, hi: !!p.hi
    };
  }
  function expandDays(points) {
    if (points.length < 2 || points.some(function (p) { return !p.d; })) return points;
    var span = daysBetween(points[0].d, points[points.length - 1].d);
    if (span < 1 || span > 120) return points;
    var by = {};
    points.forEach(function (p) { by[p.d] = p; });
    var out = [], guard = 0;
    for (var d = points[0].d; d <= points[points.length - 1].d && guard < 130; d = addDays(d, 1), guard++) {
      out.push(by[d] || { d: d, v: null, label: "", tip: "", p: null, vs: null, hi: false });
    }
    return out;
  }
  function yOf(v, top, bottom) {
    return (top - v) / (top - bottom || 1) * H;
  }
  /* Which dates go under the chart when the date row is `width` px wide: 2 from 108px, then 3, 4 and 5 (180,
     240, 300). A row too narrow for two dates side by side gets the newest one only.
     Days name the two ends and spread the rest evenly (a regular step when the days divide that way); hours
     count from the first hour in steps of 2, 3, 4, 6, 8 or 12. Never more labels than points.
     -> [{ i, x, text }], x in 0..100 across the plot. */
  function xCount(width) {
    var n = 1;
    for (var i = 0; i < X_STEPS.length; i++) if (width >= X_STEPS[i]) n = 2 + i;
    return n;
  }
  function xText(p) { return p.d ? shortDate(p.d) : (p.label || ""); }
  function xPick(points, count) {
    var n = points.length, idx = [], i;
    if (!n) return [];
    if (n <= count) { for (i = 0; i < n; i++) idx.push(i); }
    else if (count < 2) idx.push(points[0].d ? n - 1 : 0); /* one label: the newest day (or the first hour) */
    else if (!points[0].d) {
      /* hours (a label, no date), on a line or on bars: 00:00, 06:00, 12:00, 18:00 */
      var strides = [1, 2, 3, 4, 6, 8, 12], s = Math.ceil(n / count), st = n;
      for (i = 0; i < strides.length; i++) if (strides[i] >= s) { st = strides[i]; break; }
      for (i = 0; i < n; i += st) idx.push(i);
    } else {
      var c = count;
      /* a short line: one label fewer when that makes the step between them the same everywhere (7 days: 4 dates,
         2 days apart). On a long line a day more or less between two labels does not show. */
      if (n <= 15 && (n - 1) % (c - 1) !== 0 && c > 2 && (n - 1) % (c - 2) === 0) c--;
      for (i = 0; i < c; i++) idx.push(Math.round(i * (n - 1) / (c - 1)));
    }
    return idx.filter(function (v, k) { return idx.indexOf(v) === k; }).map(function (k) {
      return { i: k, x: points[k].x, text: xText(points[k]) };
    }).filter(function (l) { return l.text; });
  }
  function xLabels(input, width, opts) {
    var m = input && input.points && !Array.isArray(input) && input.ticks ? input : model(input, opts);
    return xPick(m.points, xCount(width == null ? X_STEPS[0] : width));
  }
  /* The row under a chart: the card's own number and the same-length period before it, said plainly.
     sum = { current, previous, days, range } from the CARD (never worked out from the line). No number for the
     period before = no row (a row that could not agree with the card is not drawn).
     -> { prev: { label, text }, cur: { label, text } } or null */
  function periodSummary(sum, opts) {
    if (!sum || num(sum.current) == null || num(sum.previous) == null) return null;
    if (sum.range === "all") return null;
    var days = Number(sum.days) || 0, a, b;
    if (sum.range === "today") { a = "Yesterday by now"; b = "Today"; }
    else if (days === 1) { a = "The day before"; b = "This day"; }
    else if (days > 1) { a = "Previous " + days + " days"; b = "These " + days + " days"; }
    else return null;
    return { prev: { label: a, text: valueText(sum.previous, opts) }, cur: { label: b, text: valueText(sum.current, opts) } };
  }
  function model(input, opts) {
    opts = opts || {};
    var bars = opts.kind === "bars";
    var src = (input && input.points && !Array.isArray(input)) ? input.points : (input || []);
    var before = Array.isArray(opts.prev) ? opts.prev : null;
    var points = [], i;
    for (i = 0; i < src.length; i++) {
      var rp = readPoint(src[i]);
      if (before && rp.p == null) rp.p = num(before[i]);
      if (opts.fit || bars) rp.p = null; /* the line before is for a 0-based line only */
      points.push(rp);
    }
    if (points.every(function (p) { return p.d; })) points.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    if (opts.expand !== false) points = expandDays(points);
    var vals = [], hasPrev = false;
    points.forEach(function (p) {
      if (p.vs) p.vs.forEach(function (v) { if (v != null) vals.push(v); });
      else if (p.v != null) vals.push(p.v);
    });
    var finite = points.filter(function (p) { return p.vs ? p.vs.some(function (v) { return v != null; }) : p.v != null; });
    var max = vals.length ? Math.max.apply(null, vals) : 0;
    var min = vals.length ? Math.min.apply(null, vals) : 0;
    var top, bottom, tickVals, tickWords = null;
    var fit = opts.fit && !bars && vals.length ? fitScale(min, max) : null;
    if (fit) {
      bottom = fit.bottom; top = fit.top;
      tickVals = [bottom, (bottom + top) / 2, top];
      tickWords = fitTicks(tickVals, opts);
    } else {
      /* the line before shares the scale, so the two can be compared by eye */
      points.forEach(function (p) { if (p.p != null) { hasPrev = true; vals.push(p.p); } });
      if (hasPrev) { max = Math.max.apply(null, vals); min = Math.min.apply(null, vals); }
      var whole = vals.every(function (v) { return Math.abs(v - Math.round(v)) < 1e-9; });
      var sc = niceTicks(min, max, { whole: whole && opts.format !== "rate", most: opts.most || 3 });
      bottom = sc.bottom; top = sc.top; tickVals = sc.values;
    }
    if (top === bottom) top = bottom + 1;
    var n = points.length;
    points.forEach(function (p, k) {
      p.x = bars ? (k + 0.5) / n * W : (n <= 1 ? 50 : k / (n - 1) * W);
      p.y = p.v == null ? null : yOf(p.v, top, bottom);
      p.ys = p.vs ? p.vs.map(function (v) { return v == null ? null : yOf(v, top, bottom); }) : null;
      p.py = p.p == null ? null : yOf(p.p, top, bottom);
      p.gap = p.vs ? !p.vs.some(function (v) { return v != null; }) : p.v == null;
    });
    var seen = {}, ticks = [];
    tickVals.forEach(function (v, k) {
      var key = String(Math.round(v * 1000) / 1000);
      if (seen[key]) return;
      seen[key] = 1;
      ticks.push({ v: v, y: yOf(v, top, bottom), text: tickWords ? tickWords[k] : tickText(v, opts) });
    });
    var names = (opts.names || opts.series || []).slice(0, 2).map(function (s) {
      s = s || {};
      return { unit: String(s.unit || "").slice(0, 24), unit1: String(s.unit1 || "").slice(0, 24), tone: s.tone === "spot" ? "spot" : s.tone === "accent" ? "accent" : "grey" };
    });
    var style = {
      kind: bars ? "bars" : "line",
      currency: opts.currency || "",
      format: opts.format || "",
      digits: opts.currency ? 2 : (opts.digits != null ? opts.digits : autoDigits(points)),
      label: opts.label || "",
      unit: opts.unit ? String(opts.unit).slice(0, 24) : "",
      unit1: opts.unit1 ? String(opts.unit1).slice(0, 24) : "",
      names: names,
      ratio: !!opts.ratio,
      prevLabel: opts.prevLabel ? String(opts.prevLabel).slice(0, 40) : "",
      axes: opts.axes !== false,
      most: opts.most || 3,
      tone: opts.tone === "spot" ? "spot" : "accent",
      fit: !!opts.fit
    };
    var first = points.length ? points[0] : null, last = points.length ? points[points.length - 1] : null;
    return {
      points: points, ticks: ticks, top: top, bottom: bottom, finite: finite.length, hasPrev: hasPrev,
      w: W, h: H, plot: { l: 0, r: W, t: 0, b: H }, opts: style,
      x0: first && first.d ? shortDate(first.d) : "",
      x1: last && last.d ? shortDate(last.d) : ""
    };
  }
  function valueAt(m, x, width) {
    var pts = (m && m.points) || [];
    var n = pts.length;
    if (!n) return { index: -1, date: "", value: null, gap: true, label: "no reading" };
    var t = width == null ? clamp(x, 0, 1) : clamp(x / (width || 1), 0, 1);
    var i = n === 1 ? 0 : m.opts.kind === "bars" ? Math.min(n - 1, Math.floor(t * n)) : Math.round(t * (n - 1));
    var p = pts[i];
    return { index: i, date: p.d || "", value: p.v, gap: !!p.gap, label: pillText(p, m.opts) };
  }
  function stepIndex(i, n, key) {
    if (n < 1) return 0;
    if (i == null || i < 0) {
      if (key === "Home") return 0;
      if (key === "ArrowLeft") return Math.max(0, n - 2);
      return n - 1;
    }
    if (key === "ArrowLeft") return Math.max(0, i - 1);
    if (key === "ArrowRight") return Math.min(n - 1, i + 1);
    if (key === "Home") return 0;
    if (key === "End") return n - 1;
    return i;
  }
  function runs(points, key) {
    key = key || "v";
    var out = [], run = [];
    points.forEach(function (p, i) {
      var brk = p[key] == null || (run.length && p.d && points[run[run.length - 1]].d && daysBetween(points[run[run.length - 1]].d, p.d) > 1);
      if (brk) { if (run.length) out.push(run); run = []; if (p[key] == null) return; }
      run.push(i);
    });
    if (run.length) out.push(run);
    return out;
  }
  function f2(n) { return n.toFixed(2); }
  function sign(n) { return n > 0 ? 1 : n < 0 ? -1 : 0; }
  /* A smooth line through every point that never turns back on itself (monotone cubic, Fritsch and Carlson): between
     two readings the curve stays between them, so it cannot swing over the highest one or under 0. Each piece is a
     cubic whose two handles are kept at or between its ends. pts = [{ x, y }] -> an SVG path. */
  function curve(pts) {
    var n = pts.length;
    if (!n) return "";
    var d = "M" + f2(pts[0].x) + " " + f2(pts[0].y);
    if (n === 1) return d;
    if (n === 2) return d + "L" + f2(pts[1].x) + " " + f2(pts[1].y);
    var s = [], m = [], i;
    for (i = 0; i < n - 1; i++) s.push((pts[i + 1].y - pts[i].y) / ((pts[i + 1].x - pts[i].x) || 1));
    for (i = 1; i < n - 1; i++) {
      var h0 = pts[i].x - pts[i - 1].x, h1 = pts[i + 1].x - pts[i].x;
      var p = (s[i - 1] * h1 + s[i] * h0) / ((h0 + h1) || 1);
      m[i] = (sign(s[i - 1]) + sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(p)) || 0;
    }
    m[0] = (3 * s[0] - m[1]) / 2;
    m[n - 1] = (3 * s[n - 2] - m[n - 2]) / 2;
    for (i = 0; i < n - 1; i++) {
      var a = pts[i], b = pts[i + 1], dx = (b.x - a.x) / 3;
      var lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
      d += "C" + f2(a.x + dx) + " " + f2(clamp(a.y + dx * m[i], lo, hi)) + " " + f2(b.x - dx) + " " + f2(clamp(b.y - dx * m[i + 1], lo, hi)) + " " + f2(b.x) + " " + f2(b.y);
    }
    return d;
  }
  function tierHtml(m) {
    /* the dates for 1 to 5 labels; hq.html shows the set that fits the row (@container), the newest date alone
       where a browser has no container queries. Sets that pick the same dates are written once. */
    var sets = [], out = "";
    for (var c = 1; c <= 5; c++) {
      var pick = xPick(m.points, c), key = pick.map(function (l) { return l.i; }).join(",");
      if (sets.length && sets[sets.length - 1].key === key) sets[sets.length - 1].cls += " n" + c;
      else sets.push({ key: key, cls: "n" + c, pick: pick });
    }
    sets.forEach(function (s) {
      if (!s.pick.length) return;
      out += '<div class="hqchart-xs ' + s.cls + '">' + s.pick.map(function (l) {
        var half = (l.text.length / 2).toFixed(1);
        /* centred on its point, and never past either end of the row: the font is fixed-width, so half a label is
           half its letters */
        return '<span style="left:clamp(' + half + "ch," + f2(l.x) + "%,calc(100% - " + half + 'ch))">' + esc(l.text) + "</span>";
      }).join("") + "</div>";
    });
    return out;
  }
  function html(series, opts) {
    opts = opts || {};
    var m = model(series, opts), bars = m.opts.kind === "bars";
    if (bars ? !m.points.length : m.finite < 2) return "";
    var base = yOf(clamp(0, m.bottom, m.top), m.top, m.bottom);
    var marks = "", paths = "", ink = "", i;
    if (bars) {
      var slot = W / m.points.length;
      ink = '<div class="hqchart-bars">' + m.points.map(function (p, k) {
        var inner = (p.ys || [p.y]).map(function (y, j) {
          var tone = (m.opts.names[j] || {}).tone || (j ? "spot" : "grey");
          var v = p.vs ? p.vs[j] : p.v;
          if (y == null || !(v > 0)) return '<i class="z"></i>';
          return '<i class="' + tone + (p.hi ? " hi" : "") + '" style="height:' + f2(base - y) + '%"></i>';
        }).join("");
        return '<span class="hqchart-slot" style="left:' + f2(k * slot) + "%;width:" + f2(slot) + "%;--i:" + k + '">' + inner + "</span>";
      }).join("") + "</div>";
    } else {
      /* the period before: a faint dashed line under this one (same scale) */
      if (m.hasPrev) runs(m.points, "p").forEach(function (run) {
        if (run.length < 2) return;
        paths += '<path class="hqchart-prev" d="' + curve(run.map(function (k) { return { x: m.points[k].x, y: m.points[k].py }; })) + '"/>';
      });
      runs(m.points).forEach(function (run) {
        if (run.length === 1) {
          var p = m.points[run[0]];
          marks += '<i class="hqchart-dotpt" style="left:' + f2(p.x) + "%;top:" + f2(p.y) + '%"></i>';
          return;
        }
        var line = curve(run.map(function (k) { return m.points[k]; }));
        var a = m.points[run[0]], b = m.points[run[run.length - 1]];
        paths += '<path class="hqchart-area" d="' + line + "L" + f2(b.x) + " " + f2(base) + "L" + f2(a.x) + " " + f2(base) + 'Z"/>';
        paths += '<path class="hqchart-line" d="' + line + '"/>';
      });
      /* 28 Nov 2026 (HQ motion): the line and the area are their own layer over the grid (.hqchart-ink), so the line
         can draw in left to right while the grid stays put (a wipe, not a dash). 30 Nov 2026: that layer is now the
         chart's ONE svg; the grid lines are hairline boxes under it. CSS: hq.html, MOTION B. */
      ink = '<svg class="hqchart-svg hqchart-ink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false" style="touch-action:pan-y">' + paths + "</svg>";
    }
    var grid = m.ticks.map(function (t) {
      return '<i' + (Math.abs(t.v) < 1e-9 || (m.opts.fit && t.v === m.bottom) ? ' class="base"' : "") + ' style="top:' + f2(t.y) + '%"></i>';
    }).join("");
    var yWidth = 3, yLabels = "", xRow = "";
    if (m.opts.axes) {
      m.ticks.forEach(function (t) { yWidth = Math.max(yWidth, t.text.length); });
      yLabels = '<div class="hqchart-ylabels" style="width:' + yWidth + 'ch">' + m.ticks.slice().reverse().map(function (t) {
        return '<span style="top:' + f2(t.y) + '%">' + esc(t.text) + "</span>";
      }).join("") + "</div>";
      var tiers = tierHtml(m);
      if (tiers) xRow = '<div class="hqchart-x" style="margin-left:calc(' + yWidth + 'ch + 6px)">' + tiers + "</div>";
    }
    var sum = periodSummary(opts.sum, m.opts);
    var keyed = m.hasPrev ? ["<i class=\"hqchart-key dash\"></i>", "<i class=\"hqchart-key\"></i>"] : ["", ""];
    var sumRow = sum ? '<p class="hqchart-sum"><span>' + keyed[0] + esc(sum.prev.label) + " <b>" + esc(sum.prev.text) + "</b></span><span>" + keyed[1] + esc(sum.cur.label) + " <b>" + esc(sum.cur.text) + "</b></span></p>" : "";
    var latest = null;
    for (i = m.points.length - 1; i >= 0; i--) if (!m.points[i].gap) { latest = m.points[i]; break; }
    var name = m.opts.label || "Chart";
    var each = m.points.length && m.points[0].d ? "day" : "point";
    var described = name + (latest ? ". Latest " + pillText(latest, m.opts) + "." : ".") + " Left and right arrows read each " + each + ".";
    var stored = m.points.map(function (p) {
      var o = { d: p.d, v: p.v, label: p.label };
      if (p.tip) o.tip = p.tip;
      if (p.p != null) o.p = p.p;
      if (p.vs) o.vs = p.vs;
      return o;
    });
    /* everything the reader needs travels with the chart (data-opts): the scale is rebuilt from it, and the dot under
       the finger must sit on the line */
    var opt = { kind: m.opts.kind, currency: m.opts.currency, format: m.opts.format, digits: m.opts.digits, label: m.opts.label, unit: m.opts.unit, unit1: m.opts.unit1,
      names: m.opts.names, ratio: m.opts.ratio, prevLabel: m.opts.prevLabel, most: m.opts.most, tone: m.opts.tone, fit: m.opts.fit, expand: false };
    /* the newest reading gets a soft dot (.hqchart-tip) in the marks layer, which lets the finger through */
    var tip = latest && !bars ? '<i class="hqchart-tip" style="left:' + f2(latest.x) + "%;top:" + f2(latest.y) + '%"></i>' : "";
    return '<div class="hqchart ' + m.opts.tone + (bars ? " bars" : "") + (m.opts.axes ? "" : " bare") + '" tabindex="0" role="slider" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="' + (m.points.length - 1) + '"' +
      (latest ? ' aria-valuenow="' + m.points.indexOf(latest) + '" aria-valuetext="' + esc(pillText(latest, m.opts)) + '"' : "") +
      ' aria-label="' + esc(described) + '" style="touch-action:pan-y" data-pts="' + esc(JSON.stringify(stored)) + '" data-opts="' + esc(JSON.stringify(opt)) + '">' +
      '<div class="hqchart-plot" style="touch-action:pan-y">' + yLabels + '<div class="hqchart-stage" style="touch-action:pan-y">' +
      '<div class="hqchart-grid">' + grid + "</div>" + ink +
      '<div class="hqchart-marks">' + marks + tip + "</div></div></div>" + xRow + sumRow +
      '<div class="hqchart-live sr" aria-live="polite"></div></div>';
  }

  /* ---------- reading a point (the browser's side) ---------- */
  function modelOf(el) {
    var raw = el.getAttribute("data-pts") || "[]";
    if (el._raw !== raw || !el._model) {
      el._raw = raw;
      var opt = {};
      try { opt = JSON.parse(el.getAttribute("data-opts") || "{}"); } catch (e) { opt = {}; }
      var pts = [];
      try { pts = JSON.parse(raw); } catch (e) { pts = []; }
      opt.expand = false;
      el._model = model(pts, opt);
    }
    return el._model;
  }
  /* ONE reader for the whole page: the guide, the dot on the line, the dot on the line before, and the pill. It is
     built once and moved into the plot of the chart being read. */
  var reader = null, readerIn = null;
  function getReader() {
    if (!reader) {
      reader = document.createElement("div");
      reader.className = "hqchart-cursor";
      reader.innerHTML = '<i class="hqchart-guide"></i><i class="hqchart-dot was"></i><i class="hqchart-dot"></i>' +
        '<div class="hqchart-pill"><span class="hqchart-when"></span><b class="hqchart-val"></b><span class="hqchart-was"></span></div>';
      reader._guide = reader.children[0]; reader._was = reader.children[1]; reader._dot = reader.children[2]; reader._pill = reader.children[3];
    }
    return reader;
  }
  function dropReader() {
    if (reader && reader.parentNode) reader.parentNode.removeChild(reader);
    readerIn = null;
  }
  function hide(el) {
    if (readerIn === el) dropReader();
    el.classList.remove("is-on");
    el._rect = null;
    if (!el.classList.contains("is-pinned")) el._i = null;
  }
  function clearPins() {
    if (typeof document === "undefined") return;
    var nodes = document.querySelectorAll(".hqchart.is-pinned, .hqchart.is-on");
    for (var i = 0; i < nodes.length; i++) { nodes[i].classList.remove("is-pinned"); hide(nodes[i]); }
    dropReader();
  }
  function showIndex(el, i, pin, speak) {
    var m = modelOf(el);
    if (!m.points.length) return;
    i = clamp(i, 0, m.points.length - 1);
    var same = el._i === i && readerIn === el && reader && reader.parentNode;
    if (same && !pin && !speak) return; /* the finger is still on the same day: nothing to write */
    var p = m.points[i];
    var stage = el.querySelector(".hqchart-stage");
    if (!stage) return;
    var r = getReader();
    if (readerIn !== el || r.parentNode !== stage) {
      /* another chart was being read: it lets go */
      if (readerIn && readerIn !== el) { readerIn.classList.remove("is-on"); readerIn.classList.remove("is-pinned"); readerIn._i = null; }
      stage.appendChild(r);
      readerIn = el;
    }
    var bars = m.opts.kind === "bars";
    var x = f2(p.x) + "%";
    r.className = "hqchart-cursor" + (bars ? " band" : "");
    r._guide.style.left = x;
    r._guide.style.width = bars ? f2(W / m.points.length) + "%" : "";
    if (bars || p.y == null) r._dot.hidden = true;
    else { r._dot.hidden = false; r._dot.style.left = x; r._dot.style.top = f2(p.y) + "%"; }
    if (bars || p.py == null) r._was.hidden = true;
    else { r._was.hidden = false; r._was.style.left = x; r._was.style.top = f2(p.py) + "%"; }
    var parts = pillParts(p, m.opts);
    r._pill.children[0].textContent = parts.when;
    r._pill.children[1].textContent = parts.val;
    r._pill.children[2].textContent = parts.was;
    r._pill.children[2].hidden = !parts.was;
    /* the pill sits above the plot (hq.html), centred on the day in the middle of the plot and sliding to its own
       left or right edge at the ends, by its own width: no measuring */
    r._pill.style.left = x;
    r._pill.style.transform = "translateX(-" + f2(p.x) + "%)";
    var text = parts.when ? parts.when + " · " + parts.val : parts.val;
    el._i = i;
    el.classList.add("is-on");
    if (pin) el.classList.add("is-pinned");
    el.setAttribute("aria-valuenow", String(i));
    el.setAttribute("aria-valuetext", text);
    if (speak) { var live = el.querySelector(".hqchart-live"); if (live) live.textContent = text; }
  }
  function showClient(el, clientX, pin) {
    /* the plot's box is read ONCE per touch or hover (kept on the chart until the finger leaves, the page scrolls
       or the window changes size), so moving the finger only writes */
    var rect = el._rect;
    if (!rect) {
      var stage = el.querySelector(".hqchart-stage");
      if (!stage) return;
      var b = stage.getBoundingClientRect();
      if (!b.width) return;
      rect = el._rect = { left: b.left, width: b.width };
    }
    var info = valueAt(modelOf(el), clientX - rect.left, rect.width);
    if (info.index < 0) return;
    showIndex(el, info.index, pin, false);
  }
  /* at most one write a frame, however often the pointer reports */
  var pending = null, frame = 0;
  function flush() {
    frame = 0;
    var p = pending; pending = null;
    if (p && p.el.isConnected !== false) showClient(p.el, p.x, false);
  }
  function later(el, x) {
    pending = { el: el, x: x };
    if (frame) return;
    if (typeof root.requestAnimationFrame === "function") frame = root.requestAnimationFrame(flush);
    else flush();
  }
  function chartEl(node) { return node && node.closest ? node.closest(".hqchart") : null; }
  var drag = null;
  function onDown(e) {
    var el = chartEl(e.target);
    if (!el) { clearPins(); return; }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    el._rect = null;
    drag = { el: el, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, type: e.pointerType };
  }
  function onMove(e) {
    if (e.pointerType === "mouse" && e.buttons === 0) {
      var hover = chartEl(e.target);
      if (hover && !hover.classList.contains("is-pinned")) later(hover, e.clientX);
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (drag.type !== "mouse" && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      drag.moved = true;
      try { drag.el.setPointerCapture(e.pointerId); } catch (err) {}
    }
    if (drag.type !== "mouse" && e.cancelable) e.preventDefault();
    later(drag.el, e.clientX);
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var el = drag.el;
    drag = null; pending = null;
    showClient(el, e.clientX, true);
  }
  function onCancel(e) { if (drag && e.pointerId === drag.id) drag = null; }
  function onOut(e) {
    if (!e.target || !e.target.closest || e.pointerType !== "mouse") return;
    var el = e.target.closest(".hqchart");
    if (!el || el.contains(e.relatedTarget) || el.classList.contains("is-pinned")) return;
    pending = null;
    hide(el);
  }
  function onKey(e) {
    var el = typeof document !== "undefined" ? document.activeElement : null;
    if (!el || !el.classList || !el.classList.contains("hqchart")) return;
    if (e.key === "Escape") { clearPins(); return; }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    var m = modelOf(el);
    e.preventDefault();
    var i = stepIndex(el._i == null ? null : el._i, m.points.length, e.key);
    showIndex(el, i, true, true);
  }
  function onClick(e) {
    if (e.target && e.target.closest && e.target.closest(".hqchart")) e.preventDefault();
  }
  /* the plot moved on the screen: the box kept for the finger is thrown away (read again on the next move) */
  function forget() {
    if (readerIn) readerIn._rect = null;
    if (drag) drag.el._rect = null;
  }
  /* the soft fill under a line: one hidden set of gradients for the whole page (colours come from hq.html, so they
     follow the theme). Only once it is on the page does the CSS use it (html.hqchart-grad). */
  function gradients() {
    try {
      if (!document.body || !document.createElementNS || document.getElementById("hqchartDefs")) return;
      var NS = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(NS, "svg");
      svg.setAttribute("id", "hqchartDefs");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      svg.setAttribute("width", "0");
      svg.setAttribute("height", "0");
      svg.style.position = "absolute";
      var defs = document.createElementNS(NS, "defs");
      ["accent", "spot"].forEach(function (tone) {
        var g = document.createElementNS(NS, "linearGradient");
        g.setAttribute("id", "hqg-" + tone);
        g.setAttribute("x1", "0"); g.setAttribute("y1", "0"); g.setAttribute("x2", "0"); g.setAttribute("y2", "1");
        [["0", "hqg-top"], ["1", "hqg-foot"]].forEach(function (st) {
          var stop = document.createElementNS(NS, "stop");
          stop.setAttribute("offset", st[0]);
          stop.setAttribute("class", st[1] + " " + tone);
          g.appendChild(stop);
        });
        defs.appendChild(g);
      });
      svg.appendChild(defs);
      document.body.appendChild(svg);
      document.documentElement.classList.add("hqchart-grad");
    } catch (e) {}
  }
  function install() {
    if (root.__hqChartOn || typeof document === "undefined") return;
    root.__hqChartOn = true;
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onCancel);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);
    if (typeof root.addEventListener === "function") {
      try {
        root.addEventListener("scroll", forget, { passive: true, capture: true });
        root.addEventListener("resize", forget, { passive: true });
      } catch (e) {}
    }
    gradients();
  }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
    else install();
  }

  var api = { model: model, valueAt: valueAt, html: html, stepIndex: stepIndex, niceTicks: niceTicks, compact: compact, curve: curve,
    xLabels: xLabels, xCount: xCount, X_STEPS: X_STEPS, periodSummary: periodSummary, pillText: pillText, shortDate: shortDate };
  root.HQChart = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
