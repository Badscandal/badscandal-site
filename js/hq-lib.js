/* BADSCANDAL HQ · pure calculations for the page (11 Nov 2026). No DOM, no network: every rule the
   page shows is written here so tests/hq-lib.test.mjs can check it. Loaded in the browser as
   window.HQLib (plain <script>); in node the tests import it and read globalThis.HQLib. */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib;
  else root.HQLib = lib;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* "just now" / "12 min ago" / "3 h ago" / "2 days ago" */
  function ago(ms) {
    if (ms == null || !isFinite(ms)) return "";
    var m = Math.max(0, Math.round(ms / 60000));
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    var h = Math.round(m / 60);
    return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
  }
  var t = function (iso) { var v = iso == null ? NaN : typeof iso === "number" ? iso : Date.parse(iso); return isFinite(v) ? v : null; };

  /* The "Data health" panel: Sheet, Meta, page counter, exchange rate, bots, and (when o.board is
     passed) the connector and the site's own check. state: ok | bad | off.
     sheet: the /api/hq/data answer (or null), sheetProblem: a plain reason when it couldn't be read,
     ov: the /api/admin/overview answer (or null). */
  function healthRows(o, now) {
    now = now || Date.now();
    var sheet = o.sheet, ov = o.ov, rows = [];
    /* Sheet */
    if (o.sheetProblem) rows.push({ key: "sheet", label: "Sheet", state: "bad", text: o.sheetProblem });
    else if (!sheet) rows.push({ key: "sheet", label: "Sheet", state: "off", text: "Not read yet" });
    else {
      var errs = Object.keys(sheet.sheetErrors || {});
      var at = t(sheet.health && sheet.health.sheetAt) || t(sheet.readAt);
      if (errs.length) rows.push({ key: "sheet", label: "Sheet", state: "bad", text: errs.length + " tab" + (errs.length > 1 ? "s show" : " shows") + " an error (" + errs.join(", ") + ")" + (at ? " · read " + ago(now - at) : "") });
      else rows.push({ key: "sheet", label: "Sheet", state: "ok", text: at ? "Read " + ago(now - at) : "Read" });
    }
    /* Meta (the read-only ads key) */
    var k = (ov && ov.metaKey) || (sheet && sheet.metaKey);
    if (!k) rows.push({ key: "meta", label: "Meta", state: "off", text: "Not read yet" });
    else if (k.state === "ok") rows.push({ key: "meta", label: "Meta", state: "ok", text: "Key reading OK" + (k.at ? ", last read " + ago(now - k.at) : "") });
    else if (k.state === "expired") rows.push({ key: "meta", label: "Meta", state: "bad", text: "The Meta key has expired: make a new one" });
    else if (k.state === "error") rows.push({ key: "meta", label: "Meta", state: "bad", text: k.text.replace(/^Meta key: /, "") });
    else rows.push({ key: "meta", label: "Meta", state: "off", text: k.text.replace(/^Meta key: /, "") });
    /* Page counter: the newest visit record (no visits for a while is not an error by itself) */
    if (!ov) rows.push({ key: "counter", label: "Page counter", state: "off", text: "Not read yet" });
    else if (!ov.lastEventAt) rows.push({ key: "counter", label: "Page counter", state: "off", text: "No visits in this range" });
    else rows.push({ key: "counter", label: "Page counter", state: now - ov.lastEventAt > 48 * 3600000 ? "off" : "ok", text: "Last visit " + ago(now - ov.lastEventAt) });
    /* Exchange rate (this month's ECB average) */
    var fx = sheet && sheet.health ? sheet.health.fx : null;
    if (!sheet) rows.push({ key: "fx", label: "Exchange rate", state: "off", text: "Not read yet" });
    else if (!fx) rows.push({ key: "fx", label: "Exchange rate", state: "bad", text: "This month's rate isn't read yet, so EUR estimates are missing" });
    else rows.push({ key: "fx", label: "Exchange rate", state: "ok", text: "1 EUR = " + fx.rate + " USD" + (fx.days ? " (average of " + fx.days + " days)" : "") + (t(fx.at) ? " · " + ago(now - t(fx.at)) : "") });
    /* Bots: their live log ("Updates" tab) */
    var live = sheet && sheet.team ? sheet.team.live : null;
    if (sheet) {
      if (!live || !live.ready) rows.push({ key: "bots", label: "Bots", state: "off", text: "No live updates yet: the Updates tab isn't in the sheet" });
      else if (!live.lastAt) rows.push({ key: "bots", label: "Bots", state: "off", text: "Updates tab is there; nothing logged yet" });
      else {
        var la = spMs(live.lastAt), du = sheet.team.duties || {};
        rows.push({ key: "bots", label: "Bots", state: la && now - la < 12 * 3600000 ? "ok" : "off",
          text: "Last update " + ago(now - la) + " (" + live.feed[0].bot + ")" + (du.total ? " · " + du.done + " of " + du.total + " duties done" : "") });
      }
    }
    var cap = sheet && sheet.money && sheet.money.cap;
    if (cap) {
      var ads = spendGauge(cap);
      rows.push({ key:"adCoverage", label:"Ad reporting", state:ads.gaps.length ? "bad" : ads.reported ? "ok" : "off",
        text:(ads.gaps.length ? "Partial totals · " + ads.gaps.join(" · ") : ads.reported ? "Reported totals only" : "Awaiting a report") + (ads.asOf ? " · " + ads.asOf : "") });
    }
    /* Connector + Site check (the staff desk): only when the caller has asked for the board */
    if ("board" in o || o.boardProblem) rows = rows.concat(staffHealth(o.board, o.boardProblem, now));
    return rows;
  }
  /* "YYYY-MM-DD HH:MM" São Paulo (UTC-3, no summer time since 2019) -> ms */
  function spMs(s) { var v = Date.parse(String(s || "").replace(" ", "T") + ":00-03:00"); return isFinite(v) ? v : null; }
  /* the one dot on the header button: red if anything needs attention, green if all is fine */
  function healthState(rows) {
    if (rows.some(function (r) { return r.state === "bad"; })) return "bad";
    return rows.every(function (r) { return r.state === "ok"; }) ? "ok" : "off";
  }

  /* ================= Stage 2: Today as a morning briefing (11 Nov 2026) ================= */
  function fmt(n) { return n == null || !isFinite(n) ? "–" : Math.round(Number(n)).toLocaleString("en-US"); }
  function money(n, cur, whole) {
    if (n == null || !isFinite(n)) return "–";
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD", currencyDisplay: "code", maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 }).format(n).replace(/ /g, " "); }
    catch (e) { return (whole ? Math.round(n) : Number(n).toFixed(2)) + " " + (cur || ""); }
  }
  function plural(n, one, many) { return fmt(n) + " " + (n === 1 ? one : many || one + "s"); }
  /* "Fri 20 Nov" from a YYYY-MM-DD date (a time after it is fine). Anything else (a Sheet deadline typed as
     "Friday" or "15/11") is shown as written: it used to read "Invalid Date" (A1, 17 Nov 2026) */
  function day(d) {
    if (!d) return "";
    var s = String(d).trim();
    /* a clock that failed used to print the words "Invalid Date" on a task card (18 Nov 2026) */
    if (/^invalid date$/i.test(s)) return "not reported";
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[ T])/.exec(s);
    var t = m ? new Date(m[1] + "-" + m[2] + "-" + m[3] + "T12:00:00Z") : null;
    if (!t || isNaN(t) || t.toISOString().slice(0, 10) !== m[1] + "-" + m[2] + "-" + m[3]) return s;
    return t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  }
  function median(a) {
    var v = a.filter(function (x) { return x != null && isFinite(x); }).slice().sort(function (x, y) { return x - y; });
    if (!v.length) return null;
    var m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  /* 30 Nov 2026 (Luke, Pages on a page that was one week old: "+242700% vs previous 7 days"): ONE rule for "this
     period against the one before", used by Pages, the Today tiles and the songs' Rising pill.
     - a rate (click-through) is compared in points: "+4.9 pts";
     - nothing before (0) and something now: "New" (compareLine says "New this week");
     - the period before too small to mean anything as a percentage (a count under COMPARE_MIN = 10): the plain
       difference, "+2,427";
     - otherwise the percentage, and never more than three digits of it: past 999% it is said as a multiple
       ("×24"), and past ×999 as the plain difference again.
     o: { rate, min (0 for money and averages, which have no "too few"), fmt (how to write a difference) }
     -> { kind: none|same|pts|new|abs|pct|times, text, dir: up|down|flat } */
  var COMPARE_MIN = 10, COMPARE_CAP = 999;
  function compare(cur, prev, o) {
    o = o || {};
    var none = { kind: "none", text: "–", dir: "flat" }, same = { kind: "same", text: "same", dir: "flat" };
    if (cur == null || prev == null || cur === "" || prev === "" || !isFinite(Number(cur)) || !isFinite(Number(prev))) return none;
    cur = Number(cur); prev = Number(prev);
    var diff = cur - prev, dir = diff > 0 ? "up" : diff < 0 ? "down" : "flat", sign = diff > 0 ? "+" : "−";
    if (o.rate) {
      if (!cur && !prev) return none;
      var pts = Math.abs(diff) * 100;
      if (pts < 0.05) return same;
      return { kind: "pts", text: sign + pts.toFixed(1) + " pts", dir: dir };
    }
    var say = typeof o.fmt === "function" ? o.fmt : fmt;
    var plain = function () { return diff ? { kind: "abs", text: sign + say(Math.abs(diff)), dir: dir } : same; };
    if (!prev) return cur > 0 ? { kind: "new", text: "New", dir: "up" } : cur < 0 ? plain() : none;
    if (prev < 0 || Math.abs(prev) < (o.min == null ? COMPARE_MIN : o.min)) return plain();
    var p = diff / prev * 100;
    if (Math.abs(p) < 0.5) return same;
    if (p > COMPARE_CAP) {
      var times = Math.round(cur / prev);
      return times > COMPARE_CAP ? plain() : { kind: "times", text: "×" + fmt(times), dir: "up" };
    }
    return { kind: "pct", text: sign + Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0) + "%", dir: dir };
  }
  /* "vs the previous 7 days" / "vs the previous day" / "vs yesterday by this time" (a range that ends today is
     compared with the same stretch of yesterday) */
  function periodWords(o) {
    o = o || {};
    if (o.range === "today") return "vs yesterday by this time";
    var d = Number(o.days) || 0;
    return d === 1 ? "vs the previous day" : d > 1 ? "vs the previous " + d + " days" : "vs the period before";
  }
  /* the whole line under a big number: { kind, text, dir, vs, line }. "+63% vs the previous 7 days",
     "+2,427 vs the previous 7 days", "×24 vs the previous 7 days", "New this week"; "" when there is nothing to say */
  function compareLine(cur, prev, o) {
    o = o || {};
    var c = compare(cur, prev, o), vs = periodWords(o), d = Number(o.days) || 0;
    var line = c.kind === "none" ? "" : c.text + " " + vs;
    if (c.kind === "new") { vs = ""; line = o.range === "today" ? "New today" : d === 7 ? "New this week" : d === 1 ? "New this day" : d > 1 ? "New in these " + d + " days" : "New"; }
    return { kind: c.kind, text: c.text, dir: c.dir, vs: vs, line: line };
  }
  /* a percentage that is already worked out (a song's momentum), kept to three digits: "+266%", "×24" */
  function pctWords(n) {
    n = Number(n);
    if (!isFinite(n)) return "";
    if (n > COMPARE_CAP) return "×" + fmt(Math.round(1 + n / 100));
    return (n > 0 ? "+" : "") + Math.round(n) + "%";
  }
  /* Which platform people tapped (Pages, 19 Dec 2026; Luke: "something that let's us see which platform people
     clicked"). funnel = the page's funnel (one tap per visit per platform); offered = the other apps on that page
     now, shown even at 0. share = of every platform tap, ofVisits = of the visits. Spotify first, then the most
     tapped. Spotify alone is nothing to compare: no rows, no card. */
  var PLATFORMS = { spotify: "Spotify", apple: "Apple Music", deezer: "Deezer", amazon: "Amazon Music", youtube: "YouTube", soundcloud: "SoundCloud", instagram: "Instagram", tiktok: "TikTok", email: "Email" };
  function platformName(k) { return Object.prototype.hasOwnProperty.call(PLATFORMS, k) ? PLATFORMS[k] : String(k || ""); }
  function platformRows(funnel, offered) {
    if (!funnel) return [];
    var st = funnel.stores || {}, on = offered || [], total = 0;
    var count = function (k) { return Number(k === "spotify" ? funnel.spotify : st[k]) || 0; };
    var rows = Object.keys(PLATFORMS).filter(function (k) { return k === "spotify" || on.indexOf(k) >= 0 || count(k) > 0; })
      .map(function (k) { total += count(k); return { k: k, name: PLATFORMS[k], n: count(k) }; });
    if (rows.length < 2) return [];
    rows.forEach(function (r) { r.share = total ? r.n / total : null; r.ofVisits = funnel.visits ? r.n / funnel.visits : null; });
    return rows.sort(function (a, b) { return (b.k === "spotify") - (a.k === "spotify") || b.n - a.n; });
  }
  /* a visit in the log that tapped any platform (an Apple Music tap is not "Didn't tap") */
  function tappedAny(r) { return !!(r && (r.spotify || (r.other && r.other.length))); }

  /* Pages, the Cost per tap card's line (30 Nov 2026): one point for each day of the range, a day's spend ÷ that
     day's real taps. A day with no taps, no spend, or that Meta did not report has NO cost per tap: null, a gap in
     the line, never 0. days = [{ d }] (the range, oldest first), spendDays = the answer's spend.days
     ([{ d, spend, taps, cpt }]). -> [{ d, v }] */
  function cptSeries(days, spendDays) {
    var by = {};
    (spendDays || []).forEach(function (r) { if (r && r.d) by[r.d] = r; });
    return (days || []).map(function (r) {
      var x = by[r.d], ok = x && Number(x.taps) > 0 && Number(x.spend) > 0;
      return { d: r.d, v: ok ? Number(x.spend) / Number(x.taps) : null };
    });
  }
  /* "+12%" / "−8%" / "new" / "–": the change against the period before (the Today tiles). Since 30 Nov 2026 this
     is compare() above: a count (o.count: taps, streams, listeners) with fewer than 10 before reads "+2,427", and
     no percentage has more than three digits. Money and averages have no "too few" (min 0). */
  function change(cur, prev, o) {
    var c = compare(cur, prev, { min: o && o.count ? COMPARE_MIN : 0, fmt: o && o.fmt });
    return { text: c.kind === "new" ? "new" : c.text, dir: c.dir };
  }
  /* the release steps in short words, for sentences */
  var SHORT = { "Master, cover, details to Drop": "master and cover", "Submitted to RouteNote": "RouteNote", "Spotify pitch sent": "Spotify pitch",
    "Lyrics ready": "lyrics", "Video scheduled, song page live": "video and page", "Ad drafts ready": "ad drafts",
    /* the release pipeline's own steps (staff desk, 11 Nov 2026): the same short words */
    "Uploaded to RouteNote with the release date": "RouteNote upload", "Approved by RouteNote (nothing waiting)": "RouteNote approval", "Approved by RouteNote": "RouteNote approval", "Lyrics live": "lyrics",
    "Song page live on badscandal.com": "song page", "Video scheduled on YouTube": "video", "Lyrics live on Musixmatch": "lyrics",
    "Ad drafts ready, inside the cap": "ad drafts", "Release day: Spotify link on the song page and the home card": "release-day links",
    /* v2 (11 Nov 2026, evening): the song showing in Spotify for Artists, before the pitch */
    "Showing as upcoming in Spotify for Artists": "Spotify for Artists",
    /* 16 Nov 2026 (Luke): YouTube on the release day; the ads made with Luke after it */
    "YouTube video scheduled for the release day": "video", "Ads made with Luke, after the release": "ads with Luke", "Spotify Canvas uploaded": "Spotify Canvas" };
  function shortStep(label) { return SHORT[label] || String(label || "").toLowerCase(); }
  /* 24 Nov 2026, Luke: "lets fully remove the money section". No Royalties or Income tab; Spend errors open Ads. */
  /* 29 Nov 2026 (Luke: "ads and pages should be the same"): the Ads tab is gone. Everything that opened it opens
     Pages at the part it is about: #pages/spend = the month's ad spend (the last card), #pages/adsongs = Ad spend
     per song. js/hq-shell.js jumps to the element "pages-" + that word. */
  /* 29 Nov 2026 (Home): the Growth & Fans tab is gone. The follower cards are on Home, and Fans has no page. */
  /* 29 Nov 2026 (Songs): Upcoming is part of Songs, so the Releases tab's error opens Songs */
  var TAB_HREF = { Growth: "#today", Songs: "#songs", Fans: "#today", Releases: "#songs", Tasks: "#team", Spend: "#pages/spend" };
  function metaCur(ov) { return (ov && ((ov.yesterday && ov.yesterday.currency) || (ov.spend && ov.spend.currency))) || "USD"; }

  /* "Needs attention": every rule is here. Each item: { key, text, href }.
     - the monthly cap at warn (750) / stop (900) / over (1,000)
     - a late release step (any release not out yet, or out today)
     - a sheet tab showing an error (#REF!, #N/A, …)
     - the Meta key expired (code 190) or failing
     - a bot that hasn't logged for 3+ days (Spotify's numbers are 2 days late, so 2 is normal),
       and a bot duty that is blocked today
     - an ad that spent USD 10+ over the last 7 finished days with 0 real Spotify taps
     - yesterday: spend with 0 taps (USD 10+), or cost per tap more than double the middle value
       (median) of the 7 days before (needs 3+ of those days with taps)
     - the sheet's Meta spend disagreeing with Meta (by more than 1.00 on a day)
     - from the staff desk (o.board, see staffAttention()): messages waiting on Luke, the bots' connector
       switched off (income and Revolut went on 24 Nov 2026: money is no longer on HQ) */
  /* ---- Luke's call on the month's cap (25 Nov 2026): keep running past the stop line. Amber, never red. ---- */
  function capLeftWords(c) { return c.left >= 0 ? money(c.left, c.currency, true) + " left" : money(-c.left, c.currency, true) + " over the " + fmt(c.amount) + " cap"; }
  function capCallPace(c) { return c && c.perDay > 0 ? "At " + money(c.perDay, c.currency, true) + " a day." : ""; }
  function capCallMessage(c) {
    var line = c.overrideLine || "Past the stop line on Luke's call";
    return line + ": " + money(c.spent, c.currency, true) + " of " + fmt(c.amount) + ", " + capLeftWords(c) + "." + (capCallPace(c) ? " " + capCallPace(c) : "") + " HQ does not warn at " + fmt(c.warn) + " or " + fmt(c.stop) + " this month, and the bots report only.";
  }
  function capCallOn(c) {
    var o = (c && c.override) || {};
    var m = /^(\d{4})-(\d{2})$/.exec(String(c && c.month || ""));
    var month = m ? MONTHS[Number(m[2]) - 1] : "this month";
    return "Set for " + month + " only" + (o.at ? ", " + day(spStampOf(o.at).slice(0, 10)) : "") + ". Next month the usual " + fmt((c && c.warn) || 750) + " and " + fmt((c && c.stop) || 900) + " lines are back.";
  }
  function capCallQuestion(c) {
    return "Keep ads running past the " + fmt((c && c.stop) || 900) + " stop line for the rest of this month? HQ stops warning and the bots only report. HQ never changes or pauses an ad.";
  }
  /* 25 Nov 2026: "Ledger and Sheet work outside HQ now (money → badscandal books, they report to Alfred)." */
  function offHqLine(names) {
    var n = (names || []).filter(Boolean);
    if (!n.length) return "";
    var who = n.length === 1 ? n[0] : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];
    return who + " work" + (n.length === 1 ? "s" : "") + " outside HQ now (money → badscandal books, " + (n.length === 1 ? "it reports" : "they report") + " to Alfred).";
  }
  /* 25 Nov 2026: a done step keeps no "waiting on Luke" / "in draft" note from before it was done */
  function staleDoneNote(s) {
    var done = s && (s.status === "done" || s.done === true);
    return !!done && /\bwaiting\b|\bin draft\b|luke'?s (?:answer|yes|reply)|\bunpublished\b/i.test(String((s && s.note) || ""));
  }
  function attention(o) {
    var sheet = o.sheet, ov = o.ov, out = [];
    if (sheet) {
      var c = sheet.money.cap;
      if (c.status === "lukes_call") out.push({ key: "cap", text: (c.overrideLine || "Past the stop line on Luke's call") + ": " + money(c.spent, c.currency, true) + " of " + fmt(c.amount), href: "#pages/spend", tone: "amber" });
      else if (c.status === "over") out.push({ key: "cap", text: "Ad spend is over the " + fmt(c.amount) + " cap (" + money(c.spent, c.currency, true) + "): every ad must be off now", href: "#pages/spend" });
      else if (c.status === "stop") out.push({ key: "cap", text: "Ad spend is past " + fmt(c.stop) + " (" + money(c.spent, c.currency, true) + "): every ad should be off for the rest of the month", href: "#pages/spend" });
      /* 29 Nov 2026 (Home): past the warn line is a heads-up (amber on Home); past the stop line stays red */
      else if (c.status === "warn") out.push({ key: "cap", text: "Ad spend is past " + fmt(c.warn) + " (" + money(c.spent, c.currency, true) + " of " + fmt(c.amount) + ")", href: "#pages/spend", tone: "amber" });
      (sheet.releases || []).forEach(function (r) {
        if (r.daysToGo != null && r.daysToGo < 0) return;
        /* a desk release says what its lateness MEANS in its warnings (below), never the bare step twice */
        if (r.desk && (o.board || Array.isArray(r.warnings))) return;
        r.steps.forEach(function (st) {
          if (st.late) out.push({ key: "late:" + r.song + ":" + st.label, text: "The " + shortStep(st.label) + " for " + r.song + " is late (" + st.owner + ", due " + day(st.due) + ")", href: "#songs" });
        });
      });
      Object.keys(sheet.sheetErrors || {}).forEach(function (tab) {
        out.push({ key: "sheet:" + tab, text: "The " + tab + " tab in the sheet shows an error (" + sheet.sheetErrors[tab].first + ")", href: TAB_HREF[tab] || "#today" });
      });
      ((sheet.team && sheet.team.team) || []).forEach(function (t) {
        if (t.lastLogged && t.quiet != null && t.quiet >= 3 && !/^luke$/i.test(t.owner)) out.push({ key: "quiet:" + t.owner, text: t.owner + " hasn't logged a number for " + t.quiet + " days", href: "#team" });
      });
      ((sheet.team && sheet.team.duties && sheet.team.duties.byOwner) || []).forEach(function (ow) {
        ow.items.forEach(function (d) {
          if (d.status === "blocked") out.push({ key: "duty:" + d.id, text: ow.owner + "'s duty is blocked: " + (d.blocker || d.task), href: "#team" });
          else if (d.late) out.push({ key: "dutylate:" + d.id, text: ow.owner + "'s duty is late (due " + d.due + "): " + d.task, href: "#team" });
        });
      });
      var src = sheet.money.metaSource;
      if (src && src.from === "meta" && src.mismatch && src.mismatch.length) out.push({ key: "mismatch", text: "The sheet's Meta spend differs from Meta on " + plural(src.mismatch.length, "day"), href: "#pages/spend" });
    }
    var k = (ov && ov.metaKey) || (sheet && sheet.metaKey);
    if (k && k.state === "expired") out.push({ key: "key", text: "The Meta key has expired: make a new one", href: "#health" });
    else if (k && k.state === "error") out.push({ key: "key", text: "Meta can't be read: " + k.text.replace(/^Meta key: /, ""), href: "#health" });
    if (ov && ov.recent) {
      (ov.recent.ads7 || []).forEach(function (a) {
        if (a.currency === "USD" && a.spend >= 10 && !a.taps) out.push({ key: "ad:" + a.ad, text: "“" + a.ad + "” spent " + money(a.spend, "USD") + " in 7 days with no real Spotify taps", href: "#pages/adsongs" });
      });
      var ds = ov.recent.days || [], y = ds[ds.length - 1], cur = metaCur(ov);
      if (y && y.spend != null) {
        if (!y.taps && y.spend >= 10 && cur === "USD") out.push({ key: "ytaps", text: "Yesterday " + money(y.spend, cur) + " was spent with no real Spotify taps", href: "#pages/adsongs" });
        else if (y.taps && y.spend) {
          var base = ds.slice(0, -1).filter(function (x) { return x.taps && x.spend; }).map(function (x) { return x.spend / x.taps; });
          var med = base.length >= 3 ? median(base) : null, yc = y.spend / y.taps;
          if (med != null && yc > 2 * med) out.push({ key: "cpt", text: "Cost per tap yesterday was " + money(yc, cur) + ", more than double the usual " + money(med, cur), href: "#pages/adsongs" });
        }
      }
    }
    /* the warnings on the releases still coming (v2): right after the cap, at most 4 */
    var cap = out.filter(function (x) { return x.key === "cap"; });
    out = cap.concat(releaseAttention(sheet, o.board), out.filter(function (x) { return x.key !== "cap"; }));
    /* the staff desk: messages waiting on Luke go first (he can act on them now), and with them a song in
       Spotify for Artists only he can say what it is (review, 11 Nov 2026: it sat ninth of ten); the rest after */
    var st = staffAttention(o.board), first = function (x) { return x.key === "msgs" || x.key === "spotify"; };
    return st.filter(first).concat(out, st.filter(function (x) { return !first(x); }));
  }

  /* a release's trouble: late steps, blocked steps (a merged desk step carries "blocked: …" in its note),
     warnings. onTime = none of them (A1, 17 Nov 2026) */
  function stepBlocked(st) { return !!st && !st.done && !st.skipped && /^blocked\b/i.test(String(st.note || "").trim()); }
  function releaseTrouble(r) {
    var steps = (r && r.steps) || [], late = steps.filter(function (st) { return st && st.late && !st.done; }).length;
    var blocked = steps.filter(stepBlocked).length, warnings = ((r && r.warnings) || []).filter(function (w) { return warnTone(w, r) === "bad"; }).length;
    return { late: late, blocked: blocked, warnings: warnings, onTime: !late && !blocked && !warnings };
  }
  /* the space under a page on phones: from the top of the bottom bar to the bottom of the screen, + 24 px;
     0 when the bar isn't there (desktop rail, login). js/hq-shell.js sets it as --navpad (A1, 17 Nov 2026) */
  function navPad(rect, vh) {
    if (!rect || !rect.height || !(vh > 0)) return 0;
    return Math.max(0, Math.round(vh - rect.top)) + 24;
  }
  /* why the login appeared, said on the login form; rec = { at, why: "button" | "401", what } kept on this
     device (bs_hq_signout). Older than a day: nothing */
  var SIGNOUT_WHAT = { "/api/hq/data": "the sheet numbers", "/api/admin/overview": "the page numbers", "/api/admin/data": "the Pages numbers",
    "/api/staff/board": "the team's desk", "/api/staff/fields": "the release form", "/api/staff/release": "a release" };
  /* 6 Dec 2026 (A1b, email logins only; Luke: "on lilians hq app it says posting as luke how can we sign us both out and
     make my account admin ... and make my own password on first sign in and it should let her do the same"). The words
     People and the login form use, here so they are tested. o: { emailOnly, owner (the viewer is Luke), ownerEmail } */
  function peopleLead(o) {
    o = o || {};
    var base = "Only the owner can grant access to schedule personal uploads in Calendar. ";
    if (o.emailOnly) return base + "Everyone signs in with their email and their own password. Someone new signs in with their email and the old HQ password the first time, then makes their own.";
    return base + (o.owner ? "To give each of you your own login: " : "Luke sets up your own logins: ") + "1. Save your email. 2. Add Lilian with her email. 3. Sign everyone out. The shared password still works as Luke until step 3.";
  }
  /* 2 Jan 2027 (co-owner; Luke: "lilian is an owner like me she get's everything i have"): People's "Owner rights" */
  function coOwnerQuestion(p) {
    p = p || {};
    return p.coOwner ? "Take owner rights from " + p.name + "? They keep their login as an admin, without Post now, the Calendar planner and the other owner controls."
      : "Give " + p.name + " owner rights? They get everything you have in HQ (Post now, the Calendar planner, every owner control), under their own name. Only you can change your email or password, or take these rights away." + coOwnerNotes(p);
  }
  /* 2 Jan 2027 (Luke: "just add the button so i can press it and give her admin access anyway"): Luke decides, so the
     button is never hidden and nothing here blocks. What applies to this login is said in one line each. */
  function coOwnerNotes(p) {
    var n = "";
    if (p.role && p.role !== "admin") n += " Their login becomes an admin.";
    /* 2 Jan 2027 (review): say plainly who else could get in first, so Luke can have her sign in straight away */
    if (!p.hasPassword) n += " " + p.name + " hasn't made their own password yet: they set one the first time they sign in. Until they do, anyone with the old HQ password and their email could sign in as them.";
    if (p.link && p.link.open) n += p.link.first ? " They are signing in for the first time right now: that sign-in sets their password."
      : " Their one-time link is still open: whoever opens it sets their password.";
    return n;
  }
  function coOwnerLine() { return "Owner rights: everything the owner can do, under their own name."; }
  function coOwnerDone(p) { p = p || {}; return p.coOwner ? p.name + " has owner rights now. They see it the next time HQ refreshes." : p.name + " no longer has owner rights."; }
  function signOutConfirm() {
    return "Everyone, you included, is signed out on every phone, Mac and app. Then each of you signs in with your email. First time: the old HQ password, then you make your own.";
  }
  /* 6 Dec 2026 (review): on a phone, Mac or app that was on the shared password when Luke pressed Sign everyone out */
  function switchedNote() {
    return "HQ now requires an email address. Use the one linked to your account.";
  }
  function firstTimeHint(emailOnly) {
    return emailOnly ? "First sign-in? Use your setup password. You’ll choose a new one next." : "Enter your email if you have a personal login.";
  }
  /* "" when the two new passwords are fine to send */
  function newPasswordProblem(a, b) {
    a = String(a == null ? "" : a); b = String(b == null ? "" : b);
    if (a.length < 10) return "At least 10 characters.";
    if (a.length > 200) return "200 characters at most.";
    if (a !== b) return "The two passwords aren't the same.";
    return "";
  }
  function signoutWords(rec, now) {
    if (!rec || !rec.at || !(now - rec.at < 86400000) || now < rec.at) return "";
    var hm = new Date(rec.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    if (rec.why === "button") return "You logged out with the Log out button at " + hm + ".";
    var what = SIGNOUT_WHAT[String(rec.what || "").split("?")[0]] || "the site";
    return "Signed out at " + hm + ": the site no longer saw your login (" + what + " answered “not logged in”). Log in again.";
  }
  /* growth over "7 days", or fewer when there aren't 7 days of readings yet (weekDays from the server) */
  function growthWhen(g) { var n = g && g.weekDays; return n > 0 && n < 7 ? "in " + n + " day" + (n === 1 ? "" : "s") : "in 7 days"; }

  /* Luke's decisions inbox (A3, 17 Nov 2026): the recommendations on a message waiting on him, Nova's first,
     then the asker's; and which option to mark as recommended (Nova's pick, else the asker's; -1 = none) */
  function recsOf(m) { return ((m && m.recommendations) || []).slice().sort(function (a, b) { return a.by === "Nova" ? -1 : b.by === "Nova" ? 1 : 0; }); }
  function recommendLines(m) {
    return recsOf(m).map(function (x) { return x.option ? x.by + " recommends “" + x.option + "”: " + x.why : x.by + " recommends: " + x.why; });
  }
  function recommendedOption(m) {
    var opts = (m && m.options) || [], pick = recsOf(m).filter(function (x) { return x.option; })[0];
    return pick ? opts.indexOf(pick.option) : -1;
  }

  /* the 3 to 5 sentences at the top of Today */
  function briefing(o) {
    var sheet = o.sheet, ov = o.ov, att = o.attention || [], out = [];
    if (ov && ov.yesterday) {
      var y = ov.yesterday, cur = y.currency || metaCur(ov);
      if (y.spend) out.push(y.taps ? "Yesterday: " + money(y.spend, cur) + " for " + plural(y.taps, "real Spotify tap") + " (" + money(y.cpt, cur) + " each)."
        : "Yesterday: " + money(y.spend, cur) + " spent and no real Spotify taps.");
      else out.push("Yesterday: " + plural(y.taps, "real Spotify tap") + " from " + plural(y.people, "person", "people") + (y.spend === 0 ? ", with no ad spend." : "."));
    }
    if (sheet) {
      var c = sheet.money.cap;
      if (c.status === "lukes_call") out.push((c.overrideLine || "Past the stop line on Luke's call") + ": " + money(c.spent, c.currency, true) + " of " + fmt(c.amount) + " this month.");
      else out.push({ ok: money(c.left, c.currency, true) + " left this month.", warn: "Ad spend is past " + fmt(c.warn) + ": " + money(c.spent, c.currency, true) + " of " + fmt(c.amount) + " this month.",
        stop: "Ad spend is past " + fmt(c.stop) + ": every ad should be off for the rest of the month.", over: "Ad spend is over the " + fmt(c.amount) + " cap: every ad must be off now." }[c.status]);
      var n = sheet.next;
      if (n) {
        var rel = (sheet.releases || []).filter(function (r) { return r.song === n.song; })[0];
        var late = rel ? rel.steps.filter(function (st) { return st.late; }) : [];
        /* "everything is on time" only when nothing is late, blocked or warned about (A1, 17 Nov 2026: it sat
           next to a red warning on the same song) */
        var tr = releaseTrouble(rel || n), warns = (rel || n).warnings || [];
        var blockedSteps = (rel || n).steps ? (rel || n).steps.filter(stepBlocked) : [];
        out.push(n.song + (n.daysToGo === 0 ? " is out today" : " is out in " + plural(n.daysToGo, "day")) + "; " +
          (late.length ? (late.length === 1 ? "1 step is" : late.length + " steps are") + " late (" + late.map(function (st) { return shortStep(st.label) + ", " + st.owner; }).join("; ") + ")."
            : tr.blocked ? (tr.blocked === 1 ? "1 step is" : tr.blocked + " steps are") + " blocked (" + blockedSteps.map(function (st) { return shortStep(st.label) + ", " + st.owner; }).join("; ") + ")."
            : tr.warnings ? String(warns[0]).replace(/\.$/, "") + (tr.warnings > 1 ? " (+" + (tr.warnings - 1) + " more)" : "") + "."
            : "everything is on time."));
      }
      var moving = (sheet.songs || []).filter(function (s) { return s.trend === "rising" || s.trend === "cooling"; })
        .sort(function (a, b) { return Math.abs(b.momentum) - Math.abs(a.momentum); })[0];
      if (moving) out.push(moving.song + " is " + moving.trend + ": " + fmt(moving.week) + " Spotify streams in 7 days, " + (moving.momentum > 0 ? "up " : "down ") + pctWords(Math.abs(moving.momentum)).replace(/^\+/, "") + ".");
    }
    /* alerts are "to check": "need you" is the phone's one count (18 Nov 2026, handoff bug 1) */
    out.push(att.length ? (att.length === 1 ? "1 thing to check" : att.length + " things to check") + " below." : "Nothing to check today.");
    return out.slice(0, 5);
  }

  /* "Since you last looked": a small picture of the numbers, kept on this device, and what moved */
  function snapshot(o) {
    var sheet = o.sheet, ov = o.ov, snap = { at: o.now || Date.now() };
    if (sheet) {
      snap.capSpent = sheet.money.cap.spent; snap.capCurrency = sheet.money.cap.currency; snap.month = sheet.money.cap.month;
      snap.streams = {}; (sheet.songs || []).forEach(function (s) { snap.streams[s.song] = s.total; });
      snap.followers = {}; (sheet.growth || []).forEach(function (g) { if (g.followers != null) snap.followers[g.platform] = g.followers; });
      snap.late = (sheet.releases || []).reduce(function (n, r) { return n + (r.daysToGo != null && r.daysToGo < 0 ? 0 : r.late); }, 0);
      /* 29 Nov 2026 (Home): fans are off HQ, so "N new fans noticed" is no longer counted here */
      snap.dutiesDone = sheet.team && sheet.team.duties ? sheet.team.duties.done : null; snap.dutiesDay = sheet.today;
    }
    if (ov && ov.yesterday) { snap.yd = ov.yesterday.d; snap.yTaps = ov.yesterday.taps; }
    return snap;
  }
  function changesSince(prev, cur) {
    if (!prev || !cur) return [];
    var out = [];
    Object.keys(cur.streams || {}).forEach(function (song) {
      var a = (prev.streams || {})[song], b = cur.streams[song];
      if (a != null && b != null && b > a) out.push("+" + fmt(b - a) + " Spotify streams logged for " + song);
    });
    Object.keys(cur.followers || {}).forEach(function (p) {
      var a = (prev.followers || {})[p], b = cur.followers[p];
      if (a != null && b != null && b !== a) out.push((b > a ? "+" : "−") + fmt(Math.abs(b - a)) + " followers on " + p);
    });
    if (prev.capSpent != null && cur.capSpent != null && prev.month === cur.month && prev.capCurrency === cur.capCurrency && cur.capSpent - prev.capSpent >= 0.01)
      out.push(money(cur.capSpent - prev.capSpent, cur.capCurrency) + " more ad spend this month");
    if (prev.late != null && cur.late != null && cur.late !== prev.late) out.push(cur.late > prev.late ? plural(cur.late - prev.late, "more release step") + " late" : plural(prev.late - cur.late, "late step") + " done");
    if (prev.dutiesDay === cur.dutiesDay && cur.dutiesDone > prev.dutiesDone) out.push(plural(cur.dutiesDone - prev.dutiesDone, "more duty", "more duties") + " done today");
    if (prev.yd !== cur.yd && cur.yTaps != null) out.push("A new day closed: " + plural(cur.yTaps, "real Spotify tap") + " on " + day(cur.yd));
    return out;
  }

  /* Ads per song (24 Nov 2026, Luke: "it shows up at the top the total ad spend and then i can click per song and in
     each song it says the spend on that song for ads and then the return but don't log return yet").
     o = { ov: the overview (range, from, to, spend: Meta's per-ad read), rows: sheet.money.rows (every day's spend
     row, with the song Forge named) }. Meta per song comes from Meta itself (each ad matched to its song); Google and
     TikTok per song from the rows that name a song. Amounts stay in their own currency: never added across.
     -> { ready, rangeWords, total: {cur: n}, totalLine, platforms: [{platform, line}], songs: [{key, title, total,
     line, platforms, taps, cpt, ads, returnLine}], unlinked: {total, line, platforms} | null, metaNote, empty } */
  var ADS_RANGE = { today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" };
  function adsBySong(o) {
    o = o || {};
    var ov = o.ov || null, rows = Array.isArray(o.rows) ? o.rows : [];
    if (!ov || !ov.from || !ov.to) return { ready: false, songs: [], platforms: [], total: {}, totalLine: "–", unlinked: null, metaNote: "", empty: true, rangeWords: "" };
    var from = ov.from, to = ov.to;
    var rangeWords = ADS_RANGE[ov.range] || (from === to ? day(from) : day(from) + " – " + day(to));
    var add = function (bag, cur, n) { if (n == null || !isFinite(n) || !n) return; bag[cur] = Math.round(((bag[cur] || 0) + n) * 100) / 100; };
    var line = function (bag) { var k = Object.keys(bag || {}).filter(function (c) { return bag[c]; }).sort(); return k.length ? k.map(function (c) { return money(bag[c], c); }).join(" + ") : "–"; };
    var weight = function (bag) { return Object.keys(bag || {}).reduce(function (n, c) { return n + (bag[c] || 0); }, 0); };
    var total = {}, plats = {}, songs = {}, order = [], unlinked = { total: {}, platforms: {} };
    var song = function (title) {
      var k = titleKey(title);
      if (!songs[k]) { songs[k] = { key: k, title: String(title).trim(), total: {}, platforms: {}, taps: 0, spendMeta: 0, ads: [] }; order.push(k); }
      return songs[k];
    };
    var put = function (target, platform, cur, n) {
      add(target.total, cur, n);
      var p = target.platforms[platform] || (target.platforms[platform] = {}); add(p, cur, n);
      add(total, cur, n);
      var q = plats[platform] || (plats[platform] = {}); add(q, cur, n);
    };
    var sp = ov.spend || null, metaOk = !!(sp && sp.connected && !sp.error), metaNote = "";
    if (metaOk) {
      var cur = sp.currency || "USD";
      (sp.songs || []).forEach(function (x) {
        if (!x || !x.title || !(x.spend > 0) && !(x.taps > 0)) return;
        var s = song(x.title);
        put(s, "Meta", cur, x.spend || 0);
        s.taps += x.taps || 0; s.spendMeta += x.spend || 0; s.metaCur = cur;
      });
      (sp.ads || []).forEach(function (a) {
        if (!a || !a.song) return;
        var k = titleKey(a.song);
        if (songs[k]) songs[k].ads.push({ name: a.ad || "", line: money(a.spend, cur) + " · " + plural(a.taps || 0, "tap") });
      });
      if (sp.unmatched > 0) put(unlinked, "Meta", cur, sp.unmatched);
    } else {
      metaNote = sp && sp.error ? "Meta couldn't be read just now (" + sp.error + "), so Meta is not split by song." : "Meta spend isn't connected, so Meta is not split by song.";
    }
    rows.forEach(function (r) {
      if (!r || r.d < from || r.d > to || r.amount == null) return;
      if (r.meta && metaOk) return; /* Meta comes from Meta itself, per ad */
      var cur = r.currency || "USD", plat = r.meta ? "Meta" : (r.platform || "?");
      if (r.song && !r.meta) put(song(r.song), plat, cur, r.amount);
      else put(unlinked, plat, cur, r.amount);
    });
    var platLines = function (bag) { return Object.keys(bag).sort().map(function (p) { return { platform: p, line: line(bag[p]) }; }).filter(function (x) { return x.line !== "–"; }); };
    var list = order.map(function (k) { return songs[k]; }).filter(function (s) { return weight(s.total) > 0 || s.taps > 0; })
      .sort(function (a, b) { return weight(b.total) - weight(a.total); })
      .map(function (s) {
        return { key: s.key, title: s.title, total: s.total, line: line(s.total), platforms: platLines(s.platforms), taps: s.taps,
          cpt: s.taps && s.spendMeta ? money(s.spendMeta / s.taps, s.metaCur) : "–", ads: s.ads, returnLine: "Not logged yet" };
      });
    var un = weight(unlinked.total) > 0 ? { total: unlinked.total, line: line(unlinked.total), platforms: platLines(unlinked.platforms) } : null;
    return { ready: true, rangeWords: rangeWords, total: total, totalLine: line(total), platforms: platLines(plats), songs: list, unlinked: un,
      metaNote: metaNote, empty: !list.length && !un };
  }
  /* headline tiles: value, change vs the period before, a small trend line */
  function tiles(o) {
    var sheet = o.sheet, ov = o.ov, out = [];
    if (ov) {
      var vs = ov.range === "today" ? "vs yesterday by now" : ov.range === "yesterday" ? "vs the day before" : ov.range === "all" ? "all time" : "vs the " + plural(ov.days, "day") + " before";
      var cur = metaCur(ov), ser = ov.series || [];
      var sumOf = function (f) { return ser.reduce(function (n, x) { return n + (f(x) || 0); }, 0); };
      var taps = sumOf(function (x) { return x.taps; });
      if (ov.spend && ov.spend.connected && !ov.spend.error) {
        var sp = sumOf(function (x) { return x.spend; });
        /* 30 Nov 2026: sum = the tile's own number and the same period before, for the row under its chart
           (the chart no longer adds up halves of its line); counts go through the "too few to compare" rule */
        var span = function (now, before) { return ov.range === "all" || before == null ? null : { current: now, previous: before, days: ov.days, range: ov.range }; };
        out.push({ key: "spend", label: "Ad spend", value: money(sp, cur), change: change(sp, ov.prev.spend, { fmt: function (n) { return money(n, cur); } }), vs: vs, sum: span(sp, ov.prev.spend), series: ser.map(function (x) { return { d: x.d, v: x.spend }; }) });
        out.push({ key: "taps", label: "Real Spotify taps", value: fmt(taps), green: true, change: change(taps, ov.prev.taps, { count: true }), vs: vs, sum: span(taps, ov.prev.taps), series: ser.map(function (x) { return { d: x.d, v: x.taps }; }) });
        out.push({ key: "cpt", label: "Cost per tap", value: taps ? money(sp / taps, cur) : "–", change: change(taps ? sp / taps : null, ov.prev.taps ? ov.prev.spend / ov.prev.taps : null), vs: vs,
          series: ser.map(function (x) { return { d: x.d, v: x.taps ? x.spend / x.taps : null }; }) });
      } else out.push({ key: "taps", label: "Real Spotify taps", value: fmt(taps), green: true, change: change(taps, ov.prev ? ov.prev.taps : null, { count: true }), vs: vs,
        sum: ov.range === "all" || !ov.prev || ov.prev.taps == null ? null : { current: taps, previous: ov.prev.taps, days: ov.days, range: ov.range }, series: ser.map(function (x) { return { d: x.d, v: x.taps }; }) });
    }
    if (sheet && (sheet.songs || []).length) {
      /* dated points, and a day nobody logged stays missing (the chart draws the gap; a null is never 0) */
      var bydate = function (key) {
        var m = {};
        sheet.songs.forEach(function (s) {
          (s[key] || []).forEach(function (p) {
            if (!p || !p.d || p.v == null || !isFinite(Number(p.v))) return;
            m[p.d] = (m[p.d] || 0) + Number(p.v);
          });
        });
        return Object.keys(m).sort().slice(-14).map(function (d) { return { d: d, v: m[d] }; });
      };
      var week = sheet.songs.reduce(function (n, s) { return n + (s.week || 0); }, 0);
      var prevWeek = sheet.songs.every(function (s) { return s.prevWeek != null; }) ? sheet.songs.reduce(function (n, s) { return n + s.prevWeek; }, 0) : null;
      out.push({ key: "streams", label: "Spotify streams, 7 days", value: fmt(week), change: change(week, prevWeek, { count: true }), vs: "vs the 7 days before",
        sum: prevWeek == null ? null : { current: week, previous: prevWeek, days: 7 }, series: bydate("series") });
      var ls = bydate("listenersSeries"), lnow = ls.length ? ls[ls.length - 1].v : null, lthen = ls.length > 7 ? ls[ls.length - 8].v : null;
      out.push({ key: "listeners", label: "Spotify listeners", value: fmt(lnow), change: change(lnow, lthen, { count: true }), vs: "vs 7 days earlier", series: ls });
    }
    if (sheet) (sheet.growth || []).forEach(function (g) {
      out.push({ key: "f:" + g.platform, label: g.platform + " followers", value: fmt(g.followers), change: g.week == null ? { text: "–", dir: "flat" } : { text: (g.week > 0 ? "+" : g.week < 0 ? "−" : "") + fmt(Math.abs(g.week)), dir: g.week > 0 ? "up" : g.week < 0 ? "down" : "flat" },
        vs: growthWhen(g), series: (g.series || []).slice(-14) });
    });
    return out;
  }

  /* "Copy today's summary": plain text for WhatsApp */
  function summaryText(o) {
    var lines = ["BADSCANDAL · " + (o.date || "")].concat(o.briefing || []);
    if ((o.attention || []).length) { lines.push("", "Needs attention:"); o.attention.forEach(function (a) { lines.push("• " + a.text); }); }
    var t = o.tiles || [];
    if (t.length) { lines.push(""); t.forEach(function (x) { lines.push(x.label + ": " + x.value + (x.change && x.change.text !== "–" ? " (" + x.change.text + " " + x.vs + ")" : "")); }); }
    return lines.join("\n");
  }

  /* Is a song out? (Luke, 11 Nov 2026: "when a song is released it should say released", in HERE, not
     on the public song page.) date / today: "YYYY-MM-DD" (São Paulo). -> null without a date, else
     { out, pill, label, line }: pill for the card's head, label + line for a labelled row. */
  function releaseWords(date, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return null;
    var n = Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(date + "T12:00:00Z")) / 86400000);
    if (n > 0) return { out: true, days: n, pill: "Released", label: "Released", line: day(date) + " · " + plural(n, "day") + " ago" };
    if (n === 0) return { out: true, days: 0, pill: "Released today", label: "Released", line: day(date) + " · today" };
    return { out: false, days: n, pill: "Out in " + plural(-n, "day"), label: "Release day", line: day(date) + " · in " + plural(-n, "day") };
  }

  /* The release panel (Today "Next release" and Releases): every step, what's missing first.
     today: "YYYY-MM-DD". -> { song, date, daysToGo, summary, missing: [...], done: [...] } */
  function waitShown(st) {
    if (!st) return "waiting";
    if (st.waitingFor === "spotify-window" || st.waitingText === "waiting on Spotify") return "Waits until Spotify lists it, about 7 days before release";
    return st.waitingText || "waiting";
  }
  function releaseDetail(r, today) {
    if (!r) return null;
    var dd = function (a, b) { return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000); };
    var steps = r.steps.map(function (st) {
      /* v2: a step the label delivers is "not ours"; the pitch waits (never late) until the song shows in
         Spotify for Artists */
      var when = st.skipped ? "not ours" : st.done ? "done" : st.waiting && !st.late ? waitShown(st) : !st.due ? "no date yet" : st.late ? "late by " + plural(dd(st.due, today), "day") : st.due === today ? "due today" : "due in " + plural(dd(today, st.due), "day");
      var note = String(st.note || "").trim();
      return { label: st.label, owner: st.owner, due: st.due, done: st.done, late: st.late, when: when, note: /^(done|yes|✓|✔)$/i.test(note) ? "" : note };
    });
    var missing = steps.filter(function (x) { return !x.done; }).sort(function (a, b) { return (b.late - a.late) || ((a.due || "9") < (b.due || "9") ? -1 : 1); });
    var done = steps.filter(function (x) { return x.done; });
    var late = missing.filter(function (x) { return x.late; }).length;
    return { song: r.song, date: r.date, daysToGo: r.daysToGo, weekday: r.weekday, status: r.status, notes: r.notes,
      summary: done.length + " of " + steps.length + " steps done" + (late ? " · " + late + " late" : "") + (missing.length - late ? " · " + (missing.length - late) + " to do" : ""),
      missing: missing, done: done };
  }

  /* ================= The staff desk (11 Nov 2026): Team as the workers section, Messages, money coming in =================
     board = the /api/staff/board answer (netlify/lib/staff.mjs board()). Everything on it was written by
     bots or people: these functions only return plain text; the page escapes it when it draws. */
  var lc = function (s) { return String(s == null ? "" : s).trim().toLowerCase(); };
  /* "Nova" -> "nova": the card's address (#team/nova) */
  function slug(name) { return lc(name).replace(/[^a-z0-9]/g, ""); }

  /* ---- Team: one card per bot ---- */
  var STATE_ORDER = ["blocked", "late", "quiet", "todo", "working", "done", "idle", "paused"];
  var STATE_LABEL = { blocked: "Blocked", late: "Late", quiet: "Quiet today", todo: "To do", working: "Working", done: "Done", idle: "No duty today", paused: "Paused" };
  function workerLabel(state) { return STATE_LABEL[state] || STATE_LABEL.idle; }
  /* what needs a look first: blocked, late, quiet, to do, working, done, no duty, paused (then by name) */
  function sortWorkers(staff) {
    var rank = function (w) { var i = STATE_ORDER.indexOf(w.state); return i < 0 ? STATE_ORDER.indexOf("idle") : i; };
    return (staff || []).slice().sort(function (a, b) { return rank(a) - rank(b) || (lc(a.name) < lc(b.name) ? -1 : lc(a.name) > lc(b.name) ? 1 : 0); });
  }
  /* The board's own "last word" per bot only knows the connector. A bot may still write the sheet's
     Updates tab: take whichever word is newer, and let it count for "Quiet today" / "Blocked" the way
     the connector's does. sheet = the /api/hq/data answer (or null). */
  function workerView(w, sheet, today) {
    var bots = (sheet && sheet.team && sheet.team.live && sheet.team.live.bots) || [];
    var sb = bots.filter(function (b) { return lc(b.bot) === lc(w.name); })[0];
    var last = w.last || null;
    if (sb && sb.lastAt && (!last || sb.lastAt > last.at)) last = { at: sb.lastAt, status: sb.status, message: sb.message, link: sb.link || "" };
    var state = STATE_ORDER.indexOf(w.state) >= 0 ? w.state : "idle";
    var isToday = !!(last && today && String(last.at).slice(0, 10) === today);
    if (state === "quiet" && isToday) state = "idle";
    if (isToday && (last.status === "blocked") && ["idle", "quiet", "todo", "working", "late"].indexOf(state) >= 0) state = "blocked";
    var out = {}; Object.keys(w).forEach(function (k) { out[k] = w[k]; });
    out.last = last; out.state = state;
    return out;
  }
  /* one duty's right-hand words, sentence case, said once: "late · due 00:30", never a second pill */
  function dutyWhen(d) {
    if (!d) return "";
    if (d.status === "done") return "done";
    if (d.status === "blocked") return "blocked";
    if (d.due && /^invalid date$/i.test(String(d.due))) return "not reported";
    if (d.late) return "late" + (d.due ? " · due " + d.due : "");
    if (d.working) return "working" + (d.due ? " · due " + d.due : "");
    return d.due ? "due " + d.due : "to do";
  }
  /* "3 open tasks · 1 late · 2 messages waiting on it" (only what isn't zero) */
  function workerCounts(w) {
    var open = (w.tasks || []).length, late = w.lateTasks || 0, wait = (w.waiting || []).length, out = [];
    if (open) out.push(plural(open, "open task"));
    if (late) out.push(late + " late");
    if (wait) out.push(plural(wait, "message") + " waiting on it");
    return out.join(" · ");
  }
  function seenLine(w, now) {
    var at = t(w && w.seen);
    return at ? "Last used the connector " + ago((now || Date.now()) - at) : "Hasn't used the connector yet";
  }
  /* the strip at the top of Team */
  function connectorLine(board, now) {
    now = now || Date.now();
    var c = (board && board.connector) || {}, keys = (board && board.keys) || {}, on = c.botsOn !== false, notes = [];
    var rest = (c.connected || 0) + " of " + (c.total || 0) + " bots have used it";
    var lu = c.lastUsed && t(c.lastUsed.at);
    if (lu) rest += " · last used " + ago(now - lu) + " (" + c.lastUsed.bot + ")";
    if (keys.bots === false) notes.push("The connector's key isn't set on the site yet.");
    if (!on) notes.push("Switched off" + (t(c.changedAt) ? " " + ago(now - t(c.changedAt)) : "") + ". No bot can send updates, messages or payments until you switch it back on.");
    else if (!c.connected) notes.push("No bot has connected yet. It starts when the connector is added in the bots' app.");
    return { on: on, head: "Bots' connector: " + (on ? "on" : "off"), rest: rest, notes: notes };
  }
  /* "Copy message for Nova": plain text about one blocked or late bot */
  function novaMessage(w) {
    var lines = ["Nova, please look at " + w.name + (w.role ? " (" + w.role + ")" : "") + ".", "State: " + workerLabel(w.state)];
    var bad = (w.duties || []).filter(function (d) { return d.status === "blocked" || d.late; });
    bad.forEach(function (d) { lines.push("Duty: " + d.task + " (" + dutyWhen(d) + ")"); if (d.blocker) lines.push("Blocker: " + d.blocker); });
    if (!bad.some(function (d) { return d.blocker; }) && w.blockers && !w.blockersStale) lines.push("Known blocker: " + w.blockers);
    else if (w.blockers && w.blockersStale) lines.push("old, still true? " + w.blockers);
    if (w.card && w.card.needs) lines.push("Needs: " + w.card.needs);
    /* a late or blocked release step makes a card late / blocked too (11 Nov 2026): say which */
    (w.releaseSteps || []).filter(function (s) { return s.status === "blocked" || s.late; }).forEach(function (s) {
      lines.push("Release step: " + s.title + ": " + s.label + " (" + stepState(s, "").text + ")");
    });
    if (w.last && w.last.message) lines.push("Latest update (" + String(w.last.at).slice(11) + "): " + w.last.message);
    return lines.join("\n");
  }
  /* ONE live log: what came through the connector (board.updates) and the sheet's Updates tab
     (sheet.team.live.feed), the same line never twice, newest first. Either side may be missing. */
  function liveFeed(board, sheet) {
    var seen = {}, out = [];
    var add = function (at, u) {
      if (!at || !u || !u.bot) return;
      var k = [String(at).slice(0, 10), lc(u.bot), lc(u.status), lc(u.message)].join("|");
      if (seen[k]) return;
      seen[k] = 1; out.push({ at: String(at), bot: u.bot, status: u.status || "info", message: u.message || "", link: u.link || "" });
    };
    ((board && board.updates) || []).forEach(function (u) { add(u.sp, u); });
    ((sheet && sheet.team && sheet.team.live && sheet.team.live.feed) || []).forEach(function (u) { add(u.at, u); });
    return out.map(function (u, i) { return [u, i]; }).sort(function (a, b) { return a[0].at < b[0].at ? 1 : a[0].at > b[0].at ? -1 : a[1] - b[1]; }).map(function (x) { return x[0]; });
  }

  /* ---- Messages ---- */
  /* "09:15" today, "Mon 9 Nov, 09:15" before (sp = "YYYY-MM-DD HH:MM", São Paulo) */
  function spWhen(sp, today) {
    var s = String(sp || "").trim();
    if (!s || /^invalid date$/i.test(s)) return "";
    /* an ISO instant (the T) used to be sliced, so the clock was UTC. Convert it to São Paulo first. */
    if (/T\d{2}:\d{2}/.test(s) || /[zZ]$/.test(s) || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) {
      var conv = spStampOf(s);
      if (conv) s = conv;
      else if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return s;
    }
    var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(s);
    if (!m) return day(s) || s;
    return m[1] === today ? m[2] : day(m[1]) + ", " + m[2];
  }
  /* the small label on a message: who it waits on, or how it ended. null = it never asked for anything */
  function waitLabel(m) {
    if (!m || !m.needs || m.needs === "none") return null;
    if (!m.resolved) return { text: "waiting on " + (m.to === "Luke" ? "you" : m.to === "all" ? "everyone" : m.to), open: true, mine: m.to === "Luke" };
    if (m.resolved.note === "answered") return { text: "answered by " + (m.resolved.by === "Luke" ? "you" : m.resolved.by), open: false, mine: false };
    return { text: "done", open: false, mine: false };
  }
  /* what a message waiting on Luke wants, in his words */
  function needWords(m) { return { decision: "needs a decision", action: "asks you to do something", reply: "needs a reply" }[m && m.needs] || "wrote"; }
  /* the site's own check ("report"): first line = the title, the rest collapsed after `max` lines */
  function reportParts(text, max) {
    max = max || 8;
    var lines = String(text || "").split("\n"), title = lines.shift() || "";
    while (lines.length && !lines[0].trim()) lines.shift();
    return { title: title, head: lines.slice(0, max).join("\n"), rest: lines.slice(max).join("\n"), more: Math.max(0, lines.length - max) };
  }
  /* Today, under the briefing: "Site check 09:50: 3 things to look at" */
  function checkResult(report) {
    var title = String((report && report.text) || "").split("\n")[0], i = title.indexOf(": ");
    return i >= 0 ? title.slice(i + 2) : title;
  }
  function siteCheckLine(report, today) {
    if (!report || !report.text) return "";
    var when = spWhen(report.sp, today);
    return "Site check" + (when ? " " + when : "") + ": " + checkResult(report);
  }
  /* who Luke can write to: Nova first, every other bot, then everyone (24 Nov 2026: Claude is off the desk) */
  function composeNames(names) {
    var bots = (names || []).filter(function (n) { return ["Luke", "Claude", "HQ"].indexOf(n) < 0; });
    var out = [];
    if (bots.indexOf("Nova") >= 0) out.push({ value: "Nova", label: "Nova" });
    bots.forEach(function (n) { if (n !== "Nova") out.push({ value: n, label: n }); });
    out.push({ value: "all", label: "Everyone" });
    return out;
  }
  /* The board shows a message and, under it, its answers (one level). So an answer must point at the
     message that STARTS the thread, or it would not be drawn. -> that message's id */
  function threadRoot(board, m) {
    if (!m) return "";
    var hit = ((board && board.messages) || []).filter(function (th) { return th.id === m.id || th.id === m.re || (th.replies || []).some(function (r) { return r.id === m.id || r.id === m.re; }); })[0];
    return hit ? hit.id : m.id;
  }

  /* Which message Luke's answer goes to (11 Nov 2026, Luke: "when i reply to a message right now nothing
     happens"). From "Waiting on you" it is the message itself (the desk files an answer under any message,
     however deep in its thread). From a thread's Reply button on the board it is the newest question in
     that thread still waiting on Luke from the one he is answering, so that question is closed and leaves
     "Waiting on you"; when nothing there waits on him, the thread's first message. th = a board thread. */
  function answerTarget(th) {
    if (!th) return null;
    var who = th.from === "Luke" ? th.to : th.from;
    var open = [th].concat(th.replies || []).filter(function (x) {
      return x && !x.resolved && x.needs && x.needs !== "none" && x.to === "Luke" && x.from !== "Luke" && (who === "all" || x.from === who);
    }).sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return open.length ? open[open.length - 1] : th;
  }

  /* a message with numbered questions (14 Nov 2026): each with its answer, and how many are still open */
  function questionLines(m) {
    return ((m && m.questions) || []).map(function (q, i) { var a = String(q.answer || ""); return { n: i + 1, q: q.q, answer: a, open: !a }; });
  }
  function questionsLeft(m) {
    var all = questionLines(m), left = all.filter(function (x) { return x.open; }).length;
    if (!all.length || !left) return "";
    return left + " of " + all.length + " question" + (all.length === 1 ? "" : "s") + " still need" + (left === 1 ? "s" : "") + " an answer";
  }

  /* ---- Today ---- */
  /* "Needs attention" from the staff desk: messages waiting on Luke, the bots' connector switched off.
     24 Nov 2026, Luke: "lets fully remove the money section": no income problems any more. */
  function staffAttention(board) {
    if (!board) return [];
    var out = [], n = ((board.waiting && board.waiting.luke) || []).length;
    if (n) out.push({ key: "msgs", text: n === 1 ? "1 message is waiting on you" : n + " messages are waiting on you", href: "#messages" });
    /* v2: a song Spotify for Artists shows that never went through the pipeline is a question for Luke */
    var su = board.sightings && board.sightings.unknown;
    if (su) out.push({ key: "spotify", text: su === 1 ? "Spotify for Artists shows 1 song that didn't go through the pipeline: say what it is" : "Spotify for Artists shows " + su + " songs that didn't go through the pipeline: say what they are", href: "#songs/spotify" });
    if (board.connector && board.connector.botsOn === false) out.push({ key: "connector", text: "The bots' connector is switched off", href: "#team" });
    return out;
  }

  /* ---- Data health: "Connector" and "Site check" ---- */
  function staffHealth(board, problem, now) {
    now = now || Date.now();
    if (problem) return [{ key: "connector", label: "Connector", state: "bad", text: problem }, { key: "check", label: "Site check", state: "off", text: "Not read yet" }];
    if (!board) return [{ key: "connector", label: "Connector", state: "off", text: "Not read yet" }, { key: "check", label: "Site check", state: "off", text: "Not read yet" }];
    var rows = [], c = board.connector || {}, keys = board.keys || {}, lu = c.lastUsed && t(c.lastUsed.at);
    if (keys.bots === false) rows.push({ key: "connector", label: "Connector", state: "off", text: "The connector's key isn't set on the site yet" });
    else if (c.botsOn === false) rows.push({ key: "connector", label: "Connector", state: "bad", text: "Switched off" + (t(c.changedAt) ? " " + ago(now - t(c.changedAt)) : "") + ": the bots can't send anything" });
    else if (!c.connected) rows.push({ key: "connector", label: "Connector", state: "off", text: "On · no bot has connected yet" });
    else rows.push({ key: "connector", label: "Connector", state: "ok", text: "On · " + c.connected + " of " + c.total + " bots connected" + (lu ? " · last used " + ago(now - lu) + " (" + c.lastUsed.bot + ")" : "") });
    var r = board.report, at = r && t(r.at);
    if (!r || !at) rows.push({ key: "check", label: "Site check", state: "off", text: "No check yet. The site checks itself three times a day" });
    else {
      /* three times a day since 11 Nov 2026 (09:35, 15:35, 21:35 São Paulo): the longest gap is the 12
         hours overnight, so more than 14 hours without one means a check didn't run */
      var res = checkResult(r);
      rows.push({ key: "check", label: "Site check", state: now - at > 14 * 3600000 ? "bad" : "ok", text: "Last check " + ago(now - at) + (res ? ": " + res : "") });
    }
    return rows;
  }

  /* ---------- batch 4 (15 Nov 2026): the cap's rate and its gaps ---------- */
  var MONTHS_L = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function monthWords(m) { return /^\d{4}-\d{2}$/.test(m || "") ? MONTHS_L[Number(m.slice(5, 7)) - 1] + " " + m.slice(0, 4) : ""; }
  /* the cap's rate in words: the team's fixed one, or the ECB average so far (which moves) */
  function capRateLine(cap) {
    var r = cap && cap.rateUsed;
    if (!r || !r.value) return "";
    var from = r.from === "Rates!B1" ? "the month's fixed rate" : (r.from === "ECB average" ? "ECB average for " + monthWords(r.month) + ", so far" : r.from);
    return "Rate: " + r.value + " USD per EUR (" + from + (r.from === "Rates!B1" ? ", " + monthWords(r.month) : (r.from === "ECB average" ? "" : ", " + monthWords(r.month))) + ")";
  }
  /* v18 (21 Nov 2026, Forge): the same short lines as gapNotes (one Google line, no web addresses) */
  function capMissingLine(cap) { var g = cap && cap.notRead && cap.notRead.length ? gapNotes(cap.notRead) : []; return g.length ? "Not read: " + g.join(", ") : ""; }
  /* a duty done with a number it couldn't read: done, never red */
  function dutyGapsLine(d) { return d && d.gaps ? "Done, with gaps: " + d.gaps : ""; }
  /* ---------- the release page (17 Nov 2026, Nova for Luke): the whole release in one view ----------
     checklist: the files, every step that applies, the final lyrics (not for a song released before HQ), the ad plan;
     ready when every item is. fields: every field with its state (filled / missing / needed later / optional / not
     needed). results: the song's own numbers once it is out (o.song: the Songs row). */
  function releasePage(v, today, o) {
    o = o || {};
    var pack = (v && v.pack) || {}, pre = pack.prehq === "Yes", has = function (x) { return x != null && String(x).trim() !== ""; };
    var req = ((v && v.missing) || []).filter(function (m) { return m.required; });
    var check = [{ key: "files", ok: pre || !req.length, text: pre ? "Files and details: not needed (released before HQ)" : req.length ? "Files and details: still missing " + joinWords(req.map(function (m) { return m.short; })) : "Files and details: complete" }];
    ((v && v.steps) || []).forEach(function (st) {
      if (st.status === "skipped") return;
      check.push({ key: "step:" + st.key, ok: st.status === "done", text: st.label + " (" + st.owner + "): " + stepState(st, today).text });
    });
    var lyr = approvalLines(v).filter(function (x) { return x.key === "lyrics"; })[0]; check.push({ key: "lyrics", ok: !!(lyr && lyr.ok), text: lyr ? lyr.text : "Final lyrics: not approved yet" });
    check.push({ key: "adplan", ok: has(pack.adplan), text: has(pack.adplan) ? "Ad plan: written" : "Ad plan: not written yet (your notes on the ads you set up)" });
    var okN = check.filter(function (c) { return c.ok; }).length;
    var routeNot = { kind: 1, label: 1, split: 1, distributor: 1, deal: 1, wav: 1, artwork: 1, folder: 1, language: 1, explicit: 1, genre: 1, subgenre: 1, version: 1, writers: 1, producers: 1, featuring: 1, primary: 1, copyright: 1 };
    var fromStep = { video: "video", page: "page", spotifyTrack: "live" };
    var fields = (o.fields || []).filter(function (f) { return f.key !== "prehq" && f.key !== "adplan"; }).map(function (f) {
      var val = f.key === "lyrics" && !has(pack.lyrics) && v.lyricsChars ? v.lyricsChars + " characters" : pack[f.key];
      var doneOn = "";
      if (!has(val) && fromStep[f.key]) {
        var st = ((v && v.steps) || []).filter(function (s) { return s.key === fromStep[f.key] && s.status === "done" && s.link; })[0];
        if (st) { val = st.link; doneOn = st.doneOn || ""; }
      }
      var miss = ((v && v.missing) || []).filter(function (m) { return m.key === f.key; })[0];
      var state = has(val) ? "filled" : pre && routeNot[f.key] ? "not needed" : miss ? (miss.required ? "missing" : "needed later") : "optional";
      return { key: f.key, label: f.short || f.label, group: f.group, value: has(val) ? String(val) : "", state: state, ...(doneOn ? { done_on: doneOn } : {}) };
    });
    var results = [];
    if (v && songOut(v, today) && o.song && o.song.week != null) results.push(fmt(o.song.week) + " Spotify streams in the last 7 days" + (o.song.prevWeek != null ? " (" + fmt(o.song.prevWeek) + " the 7 before)" : ""));
    return { title: v.title, when: releaseWhen(v.date, today, false, outStateOf(v, today)), where: v.where || "", ready: okN === check.length, readyText: okN + " of " + check.length + " ready",
      checklist: check, steps: ((v && v.steps) || []).map(function (st) { return { key: st.key, label: st.label, owner: st.owner, due: st.due, done: st.status === "done", skipped: st.status === "skipped", state: stepState(st, today).text }; }),
      fields: fields, adPlan: pack.adplan || "", results: results };
  }
  /* a bot's proposal (16 Nov 2026): every change, "from → to" (a new value alone when there was none) */
  function proposalRows(m) {
    return ((m && m.proposal && m.proposal.changes) || []).map(function (c) {
      var to = c.to ? c.to : "(empty)";
      return { label: c.label, from: c.from || "", to: c.to || "", text: c.from ? c.from + " → " + to : to };
    });
  }
  /* what the inline confirm asks before the answer goes */
  function proposalConfirm(m, option) {
    var p = (m && m.proposal) || {};
    if (String(option).toLowerCase() !== "yes, correct") return "Answer “" + option + "”? Nothing changes, and " + m.from + " will see it.";
    if (p.action === "profile") return "Say yes to this " + (p.title || "image") + "? " + (p.owner || "Luke") + " uploads it by hand after that. HQ does not change the platform.";
    return (p.action === "add" ? "Add " + p.title + " to the releases" : "Make these changes to " + p.title) + (p.send ? " and send it to the team" : "") + ", as " + m.from + " proposed?";
  }
  /* L12 (18 Nov 2026): the Profiles section. view = board.profiles from profilesView. */
  /* Profiles, checked (24 Nov 2026, Luke: "deezer is showing up as green with a green ring around it but the bots ...
     should be checking my profiles for each platform and making sure that's my profile photo after i submit a new
     upload"). Green no longer means "HQ stored a copy": an image HAS HIS UPLOAD only when the bot's latest check of
     the public profile is live AND came after his current master of that group. One tone per platform:
       none  grey: no master yet for any of its images
       ok    green: every image whose group has a master has his upload
       warn  yellow: a bot could not log in (its name and note), or one image is missing (or the only one)
       bad   red: all of a platform's 2+ images are missing (no photo AND no banner)
     A problem shows only here: Luke sorts it out with the bot in its own chat. Never a Needs you item. */
  function profileWhen(at) {
    var sp = at ? spStampOf(at) : "";
    return sp && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(sp) ? day(sp.slice(0, 10)) + ", " + sp.slice(11, 16) : "";
  }
  function profileState(s, owner) {
    var bot = owner && owner !== "Luke" ? owner : "";
    var what = s.group === "banner" ? "banner" : "photo";
    var c = s.check || null;
    var by = (c && c.by) || bot || "A bot";
    var when = c ? profileWhen(c.at) : "";
    var checked = c ? by + " checked" + (when ? " " + when : "") + (c.fresh ? "" : ", before your new upload") : "";
    if (!s.hasMaster) return { key: "none", tone: "none", label: "Waiting for your " + what, line: "" };
    if (s.has) return { key: "live", tone: "ok", label: "Has your " + what, line: checked };
    if (c && c.result === "login") return { key: "login", tone: "warn", label: by + " can't log in", line: (c.note ? c.note + " " : "") + "Sort it out with " + by + " in its chat." };
    if (s.waitingLink) return { key: "you", tone: "warn", label: "Needs your yes", line: (bot || "A bot") + " proposes a new image" };
    if (s.job) return { key: "ai", tone: "warn", label: (bot || "Nova") + " is making an AI version", line: s.detail || "" };
    if (c && c.rejected) return { key: "rejected", tone: "warn", label: "Rejected by " + (s.platform || "the platform"), line: (c.note ? c.note + " · " : "") + checked };
    if (c && c.result === "not_mine") return { key: "notmine", tone: "warn", label: "Not your " + what, line: checked };
    if (c && c.result === "failed") return { key: "failed", tone: "warn", label: "Upload failed: " + (c.note || "no reason given"), line: checked };
    return { key: "waiting", tone: "warn", label: "Not uploaded yet: waiting for " + (bot || "you"), line: checked };
  }
  var IMG_LINK = /^https:\/\/[^\s"'<>]+\.(?:jpg|jpeg|png|webp|gif)(?:[?#][^\s"'<>]*)?$/i;
  var OWN_FILE = /^\/api\/staff\/profile-file\/(?:master-(?:photo|banner)|(?:slot|shot)-[a-z0-9-]+)$/;
  /* his own picture for an image that has his upload: the sized copy or the master, HQ's own file only */
  function profileThumb(s) {
    var v = String(s.preview || "");
    return OWN_FILE.test(v) ? v : "";
  }
  var GROUP_WORD = function (gs) { return gs.indexOf("photo") >= 0 && gs.indexOf("banner") >= 0 ? "photo and banner" : gs.indexOf("banner") >= 0 ? "banner" : "photo"; };
  function groupsOf(slots) { var g = []; slots.forEach(function (s) { if (g.indexOf(s.group) < 0) g.push(s.group); }); return g; }
  /* one tone, one headline and one ring picture for a platform */
  function profileTone(p) {
    var slots = p.slots || [];
    var rel = slots.filter(function (s) { return s.hasMaster; });
    var photo = slots.filter(function (s) { return s.group === "photo"; })[0] || slots[0] || {};
    if (!rel.length) return { tone: "none", headline: "Waiting for your " + GROUP_WORD(groupsOf(slots)), line: "", ring: "" };
    var missing = rel.filter(function (s) { return !s.has; });
    if (!missing.length) return { tone: "ok", headline: "Has your " + GROUP_WORD(groupsOf(rel)), line: rel.map(function (s) { return s.state.line; }).filter(Boolean)[0] || "", ring: photo.has ? profileThumb(photo) : "" };
    var ring = photo.shot || "";
    var login = rel.filter(function (s) { return s.state.key === "login"; })[0];
    if (login) return { tone: "warn", headline: login.state.label, line: (login.check && login.check.note) || "", ring: ring, login: true };
    var tone = rel.length >= 2 && missing.length === rel.length ? "bad" : "warn";
    return { tone: tone, headline: "Missing your " + GROUP_WORD(groupsOf(missing)), line: missing.map(function (s) { return s.state.label; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(" · "), ring: ring };
  }
  var PROF_RANK = { bad: 0, warn: 1, none: 2, ok: 3 };
  /* the strip: one chip per platform, coloured by its tone, and the one line of counts. A chip opens that
     platform's card in Every platform (#profiles/<id> -> #profiles-<id>). */
  function profileOverview(blocks) {
    var plats = (blocks && blocks.platforms) || [];
    var counts = { ok: 0, warn: 0, bad: 0, none: 0 }, total = 0, needYou = 0;
    var MARK = { facebook: "FB", instagram: "IG", youtube: "YT", spotify: "SP", apple: "AP", tiktok: "TT", x: "X", soundcloud: "SC", deezer: "DZ", amazon: "AM", tidal: "TD" };
    var chips = plats.map(function (p) {
      counts[p.tone] = (counts[p.tone] || 0) + 1;
      if (p.tone !== "none") total++;
      if (p.needsYou) needYou++;
      var words = String(p.platform || "").split(/\s+/).filter(Boolean);
      var initials = MARK[p.id] || (words.length > 1 ? words[0].charAt(0) + words[1].charAt(0) : String(p.platform || "?").slice(0, 2)).toUpperCase();
      var label = String(p.platform || "").replace(/ (Page|Music)$/, "");
      return { id: p.id, platform: p.platform, label: label, tone: p.tone, thumb: p.ring || "", initials: initials, href: "#profiles/" + p.id, headline: p.headline };
    });
    if (!plats.length) return { total: 0, counts: counts, chips: [], line: "No profiles listed." };
    var line;
    if (!total) line = "Upload your profile photo and banner to start.";
    else {
      var bits = [counts.ok + " of " + total + " have your uploads"];
      if (needYou) bits.push(needYou + (needYou === 1 ? " needs you" : " need you"));
      var bots = total - counts.ok - needYou;
      if (bots > 0) bits.push(bots + " waiting for a bot");
      if (counts.none) bits.push(counts.none + " waiting for your upload");
      line = bits.join(" · ");
    }
    return { total: total, counts: counts, chips: chips, line: line };
  }
  function profileBlocks(view) {
    var mastersRaw = {};
    ["photo", "banner"].forEach(function (g) { var m = view && view.masters && view.masters[g]; if (m && m.w && m.h) mastersRaw[g] = { w: m.w, h: m.h, at: m.at || "" }; });
    var note = (view && view.note) || "HQ never logs in and never changes a platform.";
    var platforms = ((view && view.platforms) || []).map(function (p) {
      var owner = p.owner || "";
      var bot = owner && owner !== "Luke" ? owner : "";
      var slots = (p.slots || []).map(function (s) {
        var cur = s.current && s.current.link ? s.current : null;
        var wait = s.waiting && s.waiting.link ? s.waiting : null;
        var ok = s.approved && s.approved.link ? s.approved : null;
        var exact = s.exact && s.exact.length === 2 ? s.exact : null;
        var status = s.status === "ready" || s.status === "uploaded" || s.status === "rework" ? s.status : "waiting";
        var group = s.group === "banner" || s.group === "photo" ? s.group : (s.circle ? "photo" : "banner");
        var c = s.check && s.check.result ? s.check : null;
        var check = c ? { result: String(c.result), note: String(c.note || ""), by: String(c.by || ""), at: String(c.at || ""), page: /^https:\/\//.test(String(c.page || "")) ? c.page : "",
          shot: OWN_FILE.test(String(c.shot || "")) ? c.shot : "", fresh: c.fresh === true, rejected: c.rejected === true } : null;
        var x = {
          id: s.id || "", kind: s.kind || "", rule: s.rule || "Rule not set",
          currentLine: !cur ? "Not recorded yet" : (s.status === "uploaded" || s.statusLine === "Live" || !(cur.changed && day(cur.changed) && day(cur.changed) !== "unknown" && !/^unknown$/i.test(String(cur.changed))) ? "Live" : "Changed " + day(cur.changed) + (cur.by ? " · " + cur.by : "")),
          currentLink: cur ? cur.link : "",
          waitingLine: wait ? "New image waiting for your “Yes, correct”." : "",
          waitingLink: wait ? wait.link : "",
          waitingHref: wait && wait.id ? "#messages/" + wait.id : "",
          approvedLine: ok ? "You said yes. " + (owner ? owner + " uploads it by hand." : "Luke uploads it himself.") + " HQ does not change the platform." : "",
          approvedLink: ok ? ok.link : "",
          status: status,
          statusLine: cur && status !== "rework" && status !== "ready" ? "Live" : (s.statusLine || "Waiting"),
          sizeLine: s.sizeLine || s.rule || "",
          preview: typeof s.preview === "string" ? s.preview : "",
          circle: !!s.circle,
          exactW: exact ? exact[0] : 0,
          exactH: exact ? exact[1] : 0,
          detail: s.detail || "",
          group: group,
          platform: p.platform || "",
          /* 24 Nov 2026: the bot's check of the public profile */
          hasMaster: !!mastersRaw[group],
          check: check,
          job: s.job === true,
          retryAt: typeof s.retryAt === "string" ? s.retryAt : "",
          has: false, shot: "", state: null, thumb: ""
        };
        x.has = !!(x.hasMaster && check && check.result === "live" && check.fresh);
        x.shot = check && check.shot ? check.shot : "";
        x.state = profileState(x, owner);
        /* never his own photo on an image without his upload: the bot's screenshot, else nothing */
        x.thumb = x.has ? profileThumb(x) : x.shot;
        x.when = check ? profileWhen(check.at) : "";
        return x;
      });
      var t = profileTone({ slots: slots });
      if (t.tone === "bad") slots.forEach(function (s) { if (s.hasMaster && !s.has) s.state.tone = "bad"; });
      var retryAt = slots.map(function (s) { return s.retryAt; }).filter(Boolean).sort().pop() || "";
      var page = /^https:\/\//.test(String(p.page || "")) ? p.page : "";
      var open = t.tone === "warn" || t.tone === "bad";
      return {
        id: p.id || "", platform: p.platform || "", owner: owner, bot: bot,
        ownerLine: owner ? owner + " uploads this" : "No owner yet. Luke uploads this himself.",
        slots: slots, tone: t.tone, headline: t.headline, line: t.line, ring: t.ring, page: page,
        /* Luke's part: a login to set up, a new image to say yes to, or a platform with no bot */
        needsYou: open && (!!t.login || !bot || slots.some(function (s) { return s.state.key === "you"; })),
        retry: { can: open && !!bot, bot: bot, at: retryAt }
      };
    });
    var waiting = 0;
    platforms.forEach(function (p) { p.slots.forEach(function (s) { if (s.waitingLine) waiting++; }); });
    var masters = (view && view.masters) || {};
    return { note: note, waiting: waiting, platforms: platforms,
      masters: {
        photo: masters.photo && masters.photo.line ? masters.photo.line : "",
        banner: masters.banner && masters.banner.line ? masters.banner.line : ""
      } };
  }
  /* the Try again button's two lines (24 Nov 2026, Luke: "give me an option to try again, which will go straight to
     the bot, or hang somewhere for when the bot checks again") */
  function profileRetryAsk(p) { return "Ask " + p.bot + " to try " + p.platform + " again?"; }
  function profileRetrySent(bot, at) {
    var hm = at ? spStampOf(at).slice(11, 16) : "";
    return "Sent to " + bot + (hm ? " at " + hm : "") + ". " + bot + " tries again on its next run.";
  }
  /* ================= Replies that visibly land (11 Nov 2026) =================
     Luke: "when i reply to a message right now nothing happens let's make that clearer that i've
     replied". So: the item leaves "Waiting on you" at once, a line says where it went and when, and
     "You answered" shows whether the bot has looked at the desk since. */
  /* an ISO time or ms -> "YYYY-MM-DD HH:MM" in São Paulo (UTC-3, no summer time since 2019) */
  /* an ISO instant -> São Paulo. A stamp that is ALREADY "YYYY-MM-DD HH:MM" in São Paulo is left as it is:
     shifting it again made desk messages show the wrong hour (18 Nov 2026). */
  function spStampOf(at) {
    if (typeof at === "string") { var s = at.trim(); if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) return s.slice(0, 16); }
    var v = t(at);
    if (v == null) return "";
    try {
      var g = {};
      new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(v)).forEach(function (p) { if (p.type !== "literal") g[p.type] = p.value; });
      var hh = g.hour === "24" ? "00" : g.hour;
      if (g.year && g.month && g.day && hh && g.minute) return g.year + "-" + g.month + "-" + g.day + " " + hh + ":" + g.minute;
    } catch (e) {}
    return new Date(v - 3 * 3600000).toISOString().slice(0, 16).replace("T", " ");
  }
  /* one clock for a desk time: São Paulo when we can read it, otherwise "not reported" */
  function deskWhen(at, today) {
    var s = String(at == null ? "" : at).trim();
    if (!s || /^invalid date$/i.test(s)) return "not reported";
    var sp = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? s.slice(0, 16) : spStampOf(at);
    if (!sp) return "not reported";
    return spWhen(sp, today) || "not reported";
  }
  /* the small mark on a message: "Read by Nova 17:10" / "Not read yet" (v2, 11 Nov 2026: READ, from the
     desk's read markers, which only the tools that hand a bot its messages write; no longer "the bot used
     the desk"). A note to everyone: "Read by 7 of 12" (x.read = { by, of }). null when nobody can read it
     (to Luke, to HQ). x = { to, seen, seenAt, read } as the board sends it. */
  function seenWords(x, today) {
    if (!x || !x.to) return null;
    if (x.to === "all") {
      var r = x.read;
      if (!r || !r.of) return null;
      return r.by ? { seen: true, text: "Read by " + r.by + " of " + r.of, note: "" } : { seen: false, text: "Not read yet", note: "" };
    }
    if (x.seen == null) return null;
    if (x.seen) { var w = spWhen(spStampOf(x.seenAt), today); return { seen: true, text: "Read by " + x.to + (w ? " " + w : ""), note: "" }; }
    return { seen: false, text: "Not read yet", note: "" };
  }
  /* the line that takes the place of what Luke just answered. kind: reply | option | done | message */
  function sentLine(kind, to, at, choice) {
    var who = to === "all" ? "everyone" : to || "", hm = spStampOf(at).slice(11, 16), out;
    if (kind === "option") out = "Your answer “" + choice + "” went to " + who + " at " + hm + ".";
    else if (kind === "done") out = "Marked as done at " + hm + ". " + who + " sees it on the desk.";
    else out = "Sent to " + who + " at " + hm + ".";
    return out;
  }
  /* "You answered": the board's list (board.answered), each with what was asked, what Luke said and
     whether the bot has seen it. An answer to a message deep in a thread is filed by the desk under
     the thread's first message, and that message is then closed with a separate "mark as done": the
     words Luke typed are found again in the thread, so it never reads "Marked as done" for a reply. */
  function answeredList(board) {
    var today = board && board.today, threadsOf = (board && board.messages) || [];
    return ((board && board.answered) || []).map(function (a) {
      var r = a.reply || {}, text = r.text || "", kind = r.kind || "reply";
      if (kind === "settled" && text === "Marked as done") {
        var th = threadsOf.filter(function (x) { return x.id === a.id || (x.replies || []).some(function (y) { return y.id === a.id; }); })[0];
        var mine = th ? (th.replies || []).filter(function (y) { return y.from === "Luke" && y.to === a.from && t(y.at) <= t(r.at) && t(r.at) - t(y.at) < 120000; }) : [];
        if (mine.length) { text = mine[mine.length - 1].text; kind = "reply"; }
      }
      var say = kind === "reply" ? "You: " + text : text === "Marked as done" ? "You marked it as done." : "You answered: " + text;
      var seen = seenWords({ to: a.from, seen: r.seen, seenAt: r.seenAt }, today), sent = r.sp ? "Sent " + spWhen(r.sp, today) : "";
      return { id: a.id, who: a.from, asked: needWords(a).replace(/^needs/, "needed").replace(/^asks/, "asked"), their: a.text, when: spWhen(r.sp, today),
        you: text, say: say, kind: kind, seen: seen,
        /* "Sent 17:03 · Read by Ledger 17:10" / "Sent 17:03 · Not read yet" (v2) */
        status: [sent, seen ? seen.text : ""].filter(Boolean).join(" · ") };
    });
  }

  /* ================= The release pipeline on /hq (11 Nov 2026) =================
     board.releases = the desk's releases (netlify/lib/staff.mjs releaseView), board.packFields = every
     field of a release, board.releaseSteps = the steps. The page never hard-codes either list. */
  var dayDiff = function (a, b) { return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000); };
  var isDay = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) && isFinite(Date.parse(d + "T12:00:00Z")); };
  /* v2 (11 Nov 2026, evening): "Whose release is it" first, right under the title and the day */
  var GROUPS = [["deal", "Whose release is it"], ["files", "The files"], ["stores", "For the stores"], ["lyrics", "Lyrics"], ["pitch", "For the pitch (can wait)"], ["later", "Later, the team fills these"], ["notes", "Notes"]];
  /* the form's sections, in Luke's order; a field in a group we don't know goes under Notes' heading */
  function formGroups(fields) {
    var known = GROUPS.map(function (g) { return g[0]; });
    return GROUPS.map(function (g) {
      return { key: g[0], title: g[1], fields: (fields || []).filter(function (f) { return f.group === g[0] || (g[0] === "notes" && known.indexOf(f.group) < 0); }) };
    }).filter(function (g) { return g.fields.length; });
  }
  /* under the date field: "Fri 11 Dec, 30 days away", and a quiet note when it isn't a Friday or is
     close (the early steps are then due at once). A day that has passed is a song ALREADY OUT (v2, 11 Nov
     2026): it can be recorded for whose song it is (out: true). o.move = "Change the date" on a release
     that went out: a past day is refused there (bad: true). */
  function releaseDayNote(date, today, o) {
    if (!isDay(date) || !isDay(today)) return { line: "", notes: [], bad: false, out: false };
    var n = dayDiff(today, date), notes = [];
    if (n < 0) {
      var line = day(date) + ", " + plural(-n, "day") + " ago";
      if (o && o.move) return { line: line, notes: ["That day has passed. Pick today or a later day."], bad: true, out: false };
      return { line: line, notes: ["Already out: it is recorded for whose song it is, with no steps and no message to the team."], bad: false, out: true };
    }
    if (new Date(date + "T12:00:00Z").getUTCDay() !== 5) notes.push("Not a Friday. New music usually comes out on a Friday.");
    if (n < 21) notes.push("Fewer than 21 days away: the steps that should already be done will be due straight away.");
    return { line: day(date) + ", " + (n === 0 ? "today" : n === 1 ? "tomorrow" : n + " days away"), notes: notes, bad: false, out: false };
  }
  /* one step's state in words: "done 12 Nov by Drop" · "late by 2 days" · "blocked: <note>" · "due in 5 days".
     bad = late or blocked (the only red). st = a step of releaseView (or a bot's releaseSteps item). */
  function stepState(st, today) {
    if (!st) return { text: "", bad: false, done: false };
    /* v2 (11 Nov 2026): a step that doesn't apply, and the pitch that waits for Spotify for Artists.
       Neither is ever late, so neither is ever red. */
    if (st.status === "skipped") {
      var sn = String(st.note || "").trim();
      return { text: sn === LABEL_NOTE ? "not ours: the label delivers it" : sn === OUT_NOTE ? "already out when it was recorded" : "skipped" + (sn ? ": " + sn : ""), bad: false, done: false, skipped: true };
    }
    if (st.waiting && st.status !== "done" && st.status !== "blocked") return { text: waitShown(st), bad: false, done: false, waiting: true };
    /* 18 Nov 2026: a block that is only waiting (on a date, on Luke, or on a decision he made) is not red */
    if (st.status === "blocked" && (st.waiting || blockWaitNote(st.label, st.note))) {
      var note = String(st.note || "").replace(/^\s*waiting:?\s*/i, "");
      var text = st.waitingText || (st.waiting ? "waiting on you" : "waiting" + (note ? ": " + note : ""));
      return { text: text, bad: false, done: false, waiting: true };
    }
    var n = typeof st.dueIn === "number" ? st.dueIn : isDay(st.due) && isDay(today) ? dayDiff(today, st.due) : null;
    if (st.status === "done") {
      /* done_on (batch 3): the real day, when the bot said it was earlier than when it marked it */
      var when = isDay(st.doneOn) ? day(st.doneOn).replace(/^\w+ /, "") : st.at ? day(spStampOf(st.at).slice(0, 10)).replace(/^\w+ /, "") : "";
      return { text: "done" + (when ? " " + when : "") + (st.by ? " by " + st.by : ""), bad: false, done: true };
    }
    if (st.status === "blocked") return { text: "blocked" + (st.note ? ": " + st.note : ""), bad: true, done: false };
    var pre = st.status === "working" ? "working · " : "";
    if (n == null) return { text: pre + "no date yet", bad: false, done: false };
    if (n < 0) return { text: pre + "late by " + plural(-n, "day"), bad: true, done: false };
    return { text: pre + (n === 0 ? "due today" : n === 1 ? "due tomorrow" : "due in " + n + " days"), bad: false, done: false };
  }
  /* ---------- batch 3 (14 Nov 2026): the distributor's history, Luke's approvals, "ready to resubmit" ---------- */
  /* "At the distributor: rejected · since Sat 14 Nov (Drop) · The artwork has a web address on it"; an old
     free-text status as it was written; "" when nothing is recorded */
  /* 23 Nov 2026 (Luke: "a lot to see, many brackets … simpler to digest when glancing"): the distributor in
     plain words. One word for the status, the day, and a reason only when it was rejected. Who wrote it and
     the bot's notes stay on the desk; nothing in brackets reaches the page. */
  var STORE_WORDS = { "not uploaded": "Not uploaded", uploaded: "Uploaded", "in moderation": "In review", rejected: "Rejected",
    resubmitted: "Resubmitted", approved: "Approved", delivered: "Sent to the stores", live: "Live" };
  function storeWord(s) { s = String(s || ""); return STORE_WORDS[s] || (s ? s.charAt(0).toUpperCase() + s.slice(1) : ""); }
  /* a reason without its asides: no brackets, no "Action needed:" label, at most one short sentence */
  function storeWhy(t) {
    var s = String(t || ""), prev;
    do { prev = s; s = s.replace(/\s*\([^()]*\)/g, ""); } while (s !== prev);
    s = s.replace(/[()]/g, "").replace(/^\s*(routenote\s+)?action needed\s*:\s*/i, "").replace(/\s+/g, " ").trim().replace(/[\s.;:,]+$/, "");
    if (s.length > 140) s = s.slice(0, 139).replace(/\s+\S*$/, "") + "…";
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }
  var storeTone = function (s) { return s === "rejected" ? "bad" : s === "approved" || s === "delivered" || s === "live" ? "ok" : ""; };
  function storeLine(st) {
    if (!st) return "";
    if (!st.status) return st.legacy ? "At the distributor: " + st.legacy : "";
    var why = st.status === "rejected" ? storeWhy(st.reason) : "";
    return "At the distributor: " + storeWord(st.status) + (isDay(st.since) ? " since " + day(st.since) : "") + (why ? " · " + why : "");
  }
  /* the history, newest first: [{day, word, why, tone}] ("Mon 9 Nov", "Rejected", "Proof of rights …", "bad") */
  function storeRows(st) {
    return (st && st.history || []).map(function (h) {
      return { day: isDay(h.on) ? day(h.on) : "", word: storeWord(h.status), why: h.status === "rejected" ? storeWhy(h.reason) : "", tone: storeTone(h.status) };
    });
  }
  /* the same in one line each: "Mon 9 Nov · Rejected: Proof of rights …" */
  function storeHistory(st) {
    return storeRows(st).map(function (r) { return (r.day ? r.day + " · " : "") + r.word + (r.why ? ": " + r.why : ""); });
  }
  /* the two approvals in words: [{key, text, ok, stale, undo}] (ok = approved and still current;
     undo = Take it back may show, and only next to this row). A pitch Atlas sent, with no approval
     from Luke, is not a row: the card's pitch line says it (18 Nov 2026). A pitch already sent
     can't be taken back. */
  var APPROVAL_WORDS = [["pitch", "Pitch"], ["lyrics", "Final lyrics"]];
  function approvalLines(v) {
    var a = v && v.approvals || {}, steps = (v && v.steps) || [], out = [];
    APPROVAL_WORDS.forEach(function (w) {
      var ap = a[w[0]];
      if (ap && ap.sentOnly) return;
      if (!ap) { out.push({ key: w[0], text: w[1] + ": not approved yet", ok: false, stale: false, undo: false }); return; }
      var on = ap.at ? day(spStampOf(ap.at).slice(0, 10)) : "", stale = w[0] === "lyrics" && ap.current === false;
      var sent = w[0] === "pitch" && steps.some(function (s) { return s.key === "pitch" && s.status === "done"; });
      out.push({ key: w[0], text: w[1] + " approved by Luke" + (ap.via ? " (via " + ap.via + ")" : "") + (on ? ", " + on : "") + (stale ? ", but changed since" : ""), ok: !stale, stale: stale, undo: !stale && !sent });
    });
    return out;
  }
  /* the words on the button, so it names the approval and never a sent pitch */
  function approvalUndo(x) { return x && x.undo ? (x.key === "pitch" ? "Take back the pitch" : "Take back the lyrics") : ""; }
  /* Drop's open "ready to resubmit?" question about this release, or null */
  /* ---------- the Upcoming tab, overhauled (15 Nov 2026, Luke: "too chaotic … more user friendly") ----------
     Each song is a compact card: its day, a progress bar and ONE status line; the rest folds behind a tap. */
  var openStep = function (s) { return s && s.status !== "done" && s.status !== "skipped"; };
  var byDue = function (a, b) { return (a.due || "9") < (b.due || "9") ? -1 : (a.due || "9") > (b.due || "9") ? 1 : 0; };
  /* red only for a failure (18 Nov 2026, Luke). A wait is calm. "Sent N days before" is a caution: amber, not red. */
  function blockWaitNote(label, note) {
    note = String(note || ""); label = String(label || "");
    if (/\b(reject|rejected|fail|failed|error|denied|routenote|cover)\b/i.test(note)) return false;
    if (/^Ads made with Luke/i.test(label) && /\b(luke|no solo)\b/i.test(note)) return true;
    if (/\b(luke|you)\b/i.test(note) && /\b(need|needs|waiting|none provided|not yet|no solo)\b/i.test(note)) return true;
    if (/\b(wait|waiting|waits|until|not until|starts on|once the song)\b/i.test(note) && /\b(release day|song is out|musixmatch|spotify for artists)\b/i.test(note)) return true;
    return false;
  }
  function warnTone(text, v) {
    var t = String(text || "");
    if (/^Sent \d+ days? before release: the usual 21 days/.test(t)) return "caution";
    if (/^Not showing in Spotify for Artists yet/.test(t)) return "wait";
    if (/^Still time to pitch|^Last day to pitch/.test(t)) return "caution";
    var m = /^(.*) is blocked \([^)]+\)(?::\s*([\s\S]*))?$/.exec(t);
    if (m) {
      var label = m[1], note = m[2] || "", st = ((v && v.steps) || []).filter(function (s) { return s.label === label; })[0];
      if ((st && st.waiting) || blockWaitNote(label, (st && st.note) || note)) return "wait";
      return "bad";
    }
    return "bad";
  }
  function warnGroups(v) {
    var g = { bad: [], caution: [], wait: [] };
    ((v && v.warnings) || []).forEach(function (w) { g[warnTone(w, v)].push(w); });
    return g;
  }
  /* the one line: the most urgent failure (and how many more); else the soonest step someone can do;
     a wait is calm. A caution is amber and is not the headline while a step can still be said calmly. */
  function relStatus(v, today) {
    var g = warnGroups(v);
    if (g.bad.length) return { text: g.bad[0], bad: true, more: g.bad.length - 1 };
    var steps = ((v && v.steps) || []).filter(openStep), can = steps.filter(function (s) { return !s.waiting && !(s.status === "blocked" && blockWaitNote(s.label, s.note)); }).sort(byDue);
    if (can.length) {
      var s = can[0], who = s.owner === "Luke" ? "You" : s.owner, n = isDay(s.due) && isDay(today) ? dayDiff(today, s.due) : null;
      if (s.status === "blocked") return { text: "Blocked: " + shortStep(s.label) + " · " + who + (s.note ? " · " + s.note : ""), bad: true, more: 0 };
      if (n != null && n < 0) return { text: "Late: " + shortStep(s.label) + " · " + who + " · " + plural(-n, "day"), bad: true, more: 0 };
      return { text: "Next: " + shortStep(s.label) + " · " + who + (isDay(s.due) ? " · " + day(s.due) : ""), bad: false, more: 0 };
    }
    if (steps.length) { var t = String(waitShown(steps[0]) || (blockWaitNote(steps[0].label, steps[0].note) ? "waiting on you" : "waiting for the step before")).replace(/^waiting: /i, ""); return { text: "Waiting: " + t, bad: false, more: 0 }; }
    if (g.caution.length) return { text: g.caution[0], bad: false, caution: true, more: g.caution.length - 1 };
    return { text: "All steps done", bad: false, more: 0 };
  }
  function relProgress(v) {
    var c = (v && v.counts) || {}, done = c.done || 0, total = c.total || 0;
    return { done: done, total: total, pct: total ? Math.round((done / total) * 100) : 0, text: total ? done + " of " + total + " steps done" : "" };
  }
  /* the steps in two groups: still to do, and done or not ours.
     26 Nov 2026 (Luke's Upcoming review): "Still to do" sorted by date put "Spotify pitch sent" above "Showing as
     upcoming in Spotify for Artists", though the pitch waits for it. Open steps go blocked first, then in the
     pipeline's order (the desk's RELEASE_STEPS: board.releaseSteps, else STEP_ORDER), then by date. */
  var STEP_ORDER = ["upload", "approved", "spotify", "pitch", "video_pitch", "canvas", "page", "video", "ads", "live", "lyrics", "thisis"];
  function stepGroups(v, order) {
    var all = (v && v.steps) || [], keys = (Array.isArray(order) && order.length ? order : STEP_ORDER).map(function (x) { return typeof x === "string" ? x : x && x.key; });
    var at = function (s) { var i = keys.indexOf(s.key); return i < 0 ? keys.length + all.indexOf(s) : i; };
    var blockedNow = function (s) { return s.status === "blocked" && !s.waiting && !blockWaitNote(s.label, s.note); };
    var open = all.filter(openStep).sort(function (a, b) { return (blockedNow(b) - blockedNow(a)) || (at(a) - at(b)) || byDue(a, b); });
    return { open: open, done: all.filter(function (s) { return !openStep(s); }) };
  }
  /* what on the Upcoming tab waits on Luke, first on the tab: Drop's "ready to resubmit?", an approval a bot
     asked for, a song in Spotify for Artists nobody sent. (His own teaser step went with the teasers, 15 Nov
     2026: no release step is Luke's now.) */
  function upcomingAsks(board, today) {
    if (!board) return [];
    /* 29 Nov 2026 (Songs): a song nobody confirmed as out yet is still coming, so its questions still show */
    var rels = (board.releases || []).filter(function (v) { return v.status === "scheduled" && !songOut(v, today || board.today) && !v.alreadyOut; });
    var msgs = (board.messages || []).filter(function (m) { return m && m.to === "Luke" && !m.resolved; });
    var out = [];
    rels.forEach(function (v) { if (resubmitAsk(board, v.id)) out.push({ kind: "resubmit", id: v.id, text: v.title + ": " + resubmitAsk(board, v.id).from + " asks whether to resubmit it to the distributor", go: "card" }); });
    msgs.forEach(function (m) {
      if (!m.approval) return;
      out.push({ kind: "approval", id: m.approval.id, text: m.approval.title + ": " + m.from + " asks you to approve the " + (m.approval.what === "pitch" ? "pitch" : "final lyrics"), go: "message", msg: m.id });
    });
    ((board.sightings && board.sightings.items) || []).filter(function (x) { return x.state === "unknown" || x.state === "retry"; }).forEach(function (x) {
      out.push({ kind: "spotify", id: x.key, text: x.title + " is in Spotify for Artists: say what it is", go: "spotify" });
    });
    return out;
  }
  function resubmitAsk(board, id) {
    var list = board && board.messages || [];
    for (var i = 0; i < list.length; i++) { var m = list[i]; if (m && m.ask === "resubmit" && m.release === id && !m.resolved && m.to === "Luke") return m; }
    return null;
  }
  /* the button on one step of a release card, or null (11 Nov 2026). Every step of a release that went
     out keeps its button, also after its release day: the site's check keeps naming an unfinished step
     as late, so Luke must be able to finish (or reopen) it. Luke's own step gets the main button. */
  function stepButton(v, s) {
    if (!v || !s || v.status !== "scheduled" || s.status === "skipped") return null; /* skipped: not ours to mark */
    /* waiting (the pitch before the song shows in Spotify for Artists): one tap must not record a pitch that
       could not have gone out (review, 11 Nov 2026); the desk tells the bots the same */
    if (s.waiting && s.status !== "done") return null;
    var done = s.status === "done", mine = s.owner === "Luke";
    return { to: done ? "todo" : "done", text: done ? "Reopen" : mine ? "Mark as done" : "Mark done", main: mine && !done };
  }
  /* where the form keeps what Luke typed and hasn't saved, on this device: one copy PER RELEASE, so
     opening another release's form never wipes it (11 Nov 2026). Logout clears every bs_hq_last_*. */
  function formKey(id) { return "bs_hq_last_relform:" + (String(id || "").replace(/[^a-z0-9]/gi, "") || "new"); }
  /* a release card's date line: "Tue 24 Nov · 13 days to go" / "Release day" / "Released 12 days ago" */
  function releaseWhen(date, today, draft, state) {
    if (!isDay(date)) return "No release day yet";
    var rw = releaseWords(date, today);
    if (!rw) return day(date);
    /* a draft (In the pipeline, v2): "· not sent yet"; one whose day has passed is a song already out */
    if (draft) return day(date) + " · " + (rw.out && rw.days > 0 ? "already out, not recorded yet" : (!rw.out ? plural(-rw.days, "day") + " to go" : "today") + " · not sent yet");
    /* 29 Nov 2026 (Songs): state "unconfirmed" = its day has come and no bot has confirmed it is out, so not "Released" */
    if (state === "unconfirmed" && rw.out) return day(date) + " · " + (rw.days === 0 ? "Release day" : "its release day was " + plural(rw.days, "day") + " ago");
    return day(date) + " · " + (!rw.out ? plural(-rw.days, "day") + " to go" : rw.days === 0 ? "Release day" : "Released " + plural(rw.days, "day") + " ago");
  }
  /* "Copyright line (needed for the RouteNote upload, Fri 20 Nov)"; a field needed to send is just its name */
  function missingWords(m) { return m.short + (m.step ? " (needed for the " + shortStep(m.step) + (m.due ? ", " + day(m.due) : "") + ")" : ""); }
  /* the card's line about the files and details. attn = something a step needs is still missing and
     that step is due within 3 days (or late): the same rule as the site's check. */
  function packLine(v, today) {
    var miss = (v && v.missing) || [], soon = function (m) { return v.status === "scheduled" && !dayCameOf(v, today) && !!m.due && isDay(today) && dayDiff(today, m.due) <= 3; };
    /* v2: a field for a step that WAITS (the pitch, before the song shows in Spotify for Artists) has no
       date that means anything yet, and is never red: the warning says why */
    var waits = function (m) { return (v.steps || []).some(function (s) { return s.key === m.neededBy && s.waiting; }); };
    var items = miss.slice(0, 4).map(function (m) { var w = waits(m); return { text: missingWords(w ? { short: m.short, step: m.step } : m), attn: !w && soon(m) }; });
    return { filled: v.packFilled + " of " + v.packTotal + " filled", items: items, more: Math.max(0, miss.length - 4),
      text: v.packFilled + " of " + v.packTotal + " filled" + (miss.length ? " · still missing: " + items.map(function (x) { return x.text; }).join("; ") + (miss.length > 4 ? "; +" + (miss.length - 4) + " more" : "") : ""),
      attn: miss.some(function (m) { return !waits(m) && soon(m); }) };
  }
  /* the same sentence the desk answers with when a release can't be sent yet. anyway (v2): the page
     also offers "Send anyway" (never when the release day itself is missing: nothing can be dated) */
  function missingSentence(miss, anyway) {
    var req = (miss || []).filter(function (m) { return m.required !== false; });
    if (!req.length) return "";
    var s = "Still missing: " + req.map(function (m) { return m.short || m.label || m.key; }).join(", ") + ". Fill " + (req.length === 1 ? "it" : "them") + " in, then send again.";
    return anyway && canSendAnyway(req) ? s + " Or send anyway: what is missing stays on the release as a warning." : s;
  }
  function canSendAnyway(miss) { return !(miss || []).some(function (m) { return (m.key || m) === "date"; }); }
  /* what the form sends: only the fields that changed ("" clears one), so a field the team filled in
     the meantime is never overwritten with an old copy. before = the release's pack ({} for a new one). */
  function packChanges(fields, before, now) {
    var out = {};
    (fields || []).forEach(function (f) {
      if (!now || !(f.key in now)) return;
      var a = String((before || {})[f.key] == null ? "" : before[f.key]).trim(), b = String(now[f.key] == null ? "" : now[f.key]).trim();
      if (a !== b) out[f.key] = b;
    });
    return out;
  }
  /* who fills a "later" field: "Drop fills this" / "Atlas or Webmaster fills this" */
  function fillWho(f) { var w = (f && f.fill) || []; return w.length ? w.join(" or ") + " fills this" : "You fill this"; }
  /* the card's one pill. bad = red (late / blocked) */
  function relPill(v, today) {
    if (v.status === "cancelled") return { text: "Cancelled", bad: false, rel: false };
    if (v.status === "draft") return { text: "Draft", bad: false, rel: false };
    var rw = releaseWords(v.date, today);
    if (songOut(v, today) && rw) return { text: rw.pill, bad: false, rel: true };
    var c = v.counts || {};
    if (c.blocked) return { text: c.blocked + " blocked", bad: true, rel: false };
    if (c.late) return { text: c.late + " late", bad: true, rel: false };
    return { text: "On time", bad: false, rel: false };
  }
  /* a song's name without accents, case, spaces or signs ("Me Dá Seu Body" = "medaseubody"), as the desk compares them */
  /* a title with no Latin letter or digit ("Ночь") keeps its own words (review, 11 Nov 2026): "" for every such
     title made them all one song */
  function titleKey(s) { var raw = String(s == null ? "" : s), v = raw; try { v = v.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {} var k = v.toLowerCase().replace(/[^a-z0-9]/g, ""); return k || (raw.trim() ? "~" + raw.trim().toLowerCase().replace(/\s+/g, " ") : ""); }
  /* Which cards the Upcoming tab draws (v2, 11 Nov 2026, Luke: "songs done in the pipeline should go to the
     upcoming section"), so a song is never shown twice:
       pipeline   the drafts Luke is still filling ("In the pipeline"), soonest first
       coming     sent to the team and not out yet ("Upcoming"), soonest first
       sheetOnly  the sheet's rows the desk doesn't have, not out yet (their own card, under Upcoming)
       out        the desk's songs whose day has come, newest first (one quiet line: they live in Songs)
       sheetOut   the sheet's own rows that are out (in that same line)
       openOut    out, but a step is still open (14 days at most, as the site's check): their cards stay,
                  so the step can still be finished
       cancelled */
  /* 29 Nov 2026 (Songs): "out" is a state a bot confirms (outState), not the release day passing. A desk song whose
     day has come but nobody confirmed stays in `coming`; a sheet-only row has nobody to confirm it, so it is out
     from the day after its release day (on the day itself it is still coming). */
  function releaseLists(board, sheet) {
    var desk = (board && board.releases) || [], have = {}, today = (board && board.today) || (sheet && sheet.today) || "";
    desk.forEach(function (v) { if (v.status !== "cancelled") have[titleKey(v.title)] = 1; });
    var byDate = function (a, b) { return (a.date || "9") < (b.date || "9") ? -1 : (a.date || "9") > (b.date || "9") ? 1 : 0; };
    var sheetRows = ((sheet && sheet.releases) || []).filter(function (r) { return !r.desk && !have[titleKey(r.song)]; });
    var gone = function (r) { return rowOutState(r, today) === "out"; };
    var isOut = function (v) { return outStateOf(v, today) === "out"; };
    var out = desk.filter(function (v) { return v.status === "scheduled" && isOut(v); }).sort(function (a, b) { return -byDate(a, b); });
    return {
      pipeline: desk.filter(function (v) { return v.status === "draft"; }).sort(byDate),
      coming: desk.filter(function (v) { return v.status === "scheduled" && !isOut(v); }).sort(byDate),
      sheetOnly: sheetRows.filter(function (r) { return !gone(r); }),
      out: out,
      sheetOut: sheetRows.filter(gone),
      openOut: out.filter(function (v) { return openAfterOut(v); }),
      cancelled: desk.filter(function (v) { return v.status === "cancelled"; })
    };
  }
  /* out, but a step is still open (14 days at most, as the site's check): the step is said on its card */
  function openAfterOut(v) { return !!v && !v.alreadyOut && !(v.pack && v.pack.prehq === "Yes") && !!v.counts && v.counts.done < v.counts.total && (v.daysToGo == null || v.daysToGo >= -14); }

  /* ---------- Songs (29 Nov 2026, Luke: "merge it and the upcoming section … released means it's out") ----------
     One Songs tab, one card per song for its whole life. Every release view the desk gives says
     outState: "coming" | "unconfirmed" | "out" (and dayCame: the release day has come; `released` = out). A board
     kept on this device from before that (no outState; its `released` still means "the day has come") falls back
     to the same rule worked out here: out when the song was recorded as already out, its release-day step is done
     with a Spotify link, or it went to the distributor before HQ and its day has come; else unconfirmed once its
     day has come; else coming. Drafts and cancelled ones are always "coming": the lists go by their status. */
  var SPOTIFY_TRACK = /^https:\/\/open\.spotify\.com\/(intl-[a-z]+\/)?track\/[A-Za-z0-9]{10,30}/;
  function spotifyTrackOk(link) { return SPOTIFY_TRACK.test(String(link == null ? "" : link).trim()); }
  function dayCameOf(v, today) {
    if (!v) return false;
    if (typeof v.dayCame === "boolean") return v.dayCame;
    /* the old meaning of `released` (a board from before outState): the day has come */
    if (!v.outState && typeof v.released === "boolean") return v.released;
    if (isDay(v.date) && isDay(today)) return v.status === "scheduled" && v.date <= today;
    return !!v.outState && v.outState !== "coming";
  }
  function outStateOf(v, today) {
    if (!v) return "coming";
    if (v.outState === "coming" || v.outState === "unconfirmed" || v.outState === "out") return v.outState;
    if (v.status !== "scheduled") return "coming";
    if ((v.out && v.out.on) || v.alreadyOut) return "out";
    var live = (v.steps || []).filter(function (x) { return x && x.key === "live"; })[0];
    if (live && live.status === "done" && (spotifyTrackOk(live.link) || spotifyTrackOk(v.pack && v.pack.spotifyTrack))) return "out";
    var came = dayCameOf(v, today);
    /* sent to the distributor before HQ: nobody is asked to confirm it, it is simply out once its day has come */
    if (v.pack && v.pack.prehq === "Yes") return came ? "out" : "coming";
    return came ? "unconfirmed" : "coming";
  }
  function songOut(v, today) { return outStateOf(v, today) === "out"; }
  /* a row of the sheet's Releases tab the desk does not have: nobody can confirm it, so it is out from the day
     AFTER its release day; on the day itself it is not confirmed yet */
  function rowOutState(r, today) {
    if (!r) return "coming";
    if (r.outState === "coming" || r.outState === "unconfirmed" || r.outState === "out") return r.outState;
    var n = isDay(r.date) && isDay(today) ? dayDiff(today, r.date) : typeof r.daysToGo === "number" ? r.daysToGo : null;
    return n == null || n > 0 ? "coming" : n === 0 ? "unconfirmed" : "out";
  }
  /* the open cases about one song, each once */
  function songCases(disputes, title) {
    var k = titleKey(title), seen = {};
    return ((Array.isArray(disputes) ? disputes : (disputes && disputes.items)) || []).filter(function (c) {
      if (!c || !k || testPlatform(c) || titleKey(c.song) !== k || c.status === "resolved" || c.status === "ignored") return false;
      var id = c.id || (shown(c.platform) + "|" + shown(c.type));
      if (seen[id]) return false;
      seen[id] = 1;
      return true;
    });
  }
  /* The open cases of one song as the board gives them. The desk says which case belongs to which song
     (board.disputesBySong: the release's id, else the song's name as a key -> its open cases); a board from before
     that is matched here by name, as Songs always did. */
  function boardCases(board, title, relId) {
    var by = board && board.disputesBySong;
    if (!by || typeof by !== "object") return songCases(board && board.disputes, title);
    var seen = {};
    return ((relId && by[relId]) || by[titleKey(title)] || []).filter(function (c) {
      if (!c || testPlatform(c) || c.status === "resolved" || c.status === "ignored") return false;
      var id = c.id || (shown(c.platform) + "|" + shown(c.type));
      if (seen[id]) return false;
      seen[id] = 1;
      return true;
    });
  }
  /* one case in one line: the platform and what it is, where it stands, who is on it:
     "YouTube: Content ID claim · needs your decision · Laura is on it" */
  function caseLine(c) {
    var what = shown(c.type) || cutWords(caseIssue(c), 60) || "a case", owner = shown(c.owner), wait = caseWaitWords(c, true);
    return (shown(c.platform) ? shown(c.platform) + ": " : "") + what + " · " + wait + (owner && wait.indexOf(owner) < 0 ? " · " + owner + " is on it" : "");
  }
  /* every open case of a song as a line for its card (red: an issue), the one that needs Luke first */
  function songIssues(cases, title, releases) { return issueLinesOf(songCases(cases, title)); }
  function issueLinesOf(list) {
    return (list || []).map(function (c, i) { return { c: c, i: i, rank: c.status === "waiting on Luke" ? 2 : c.status === "solved - confirm" ? 1 : 0 }; })
      .sort(function (a, b) { return (b.rank - a.rank) || (a.i - b.i); })
      .map(function (x) { return { id: x.c.id || "", text: caseLine(x.c), tone: "red" }; });
  }
  /* the card's issue: { text, tone } for the case that matters most (its text says when there are more), or null */
  function songIssue(cases, title, releases) { return issueOf(songIssues(cases, title, releases)); }
  function issueOf(l) { return l && l.length ? { text: l[0].text + (l.length > 1 ? " · +" + (l.length - 1) + " more" : ""), tone: l[0].tone } : null; }
  /* What the Songs tab draws, top to bottom. Pure: board = the staff board (or null), sheet = /api/hq/data (or
     null), ov = /api/admin/overview (or null). A song is in exactly one list.
       coming     sent to the team and not confirmed out, soonest first (state "coming" | "unconfirmed"); also the
                  sheet's own rows and our song pages for songs the desk doesn't have, while they are still to come
       out        confirmed out, newest first: the desk's, the sheet-only ones whose day has passed, and every song
                  that only has Spotify numbers or a page of ours
       pipeline   the drafts, soonest first
       cancelled  the cancelled ones
       spotify    songs Spotify for Artists shows that Luke has to say something about
     Each item: { id, key, title, state, kind: "desk" | "sheet" | "song", date, release, row, song, page, cases
     (its open cases), issue, issues, unconfirmed, out (the confirmation record or null), openStep ("Next: …" on
     an Out card, or "") }. */
  function songsSections(board, sheet, ov) {
    var today = (board && board.today) || (sheet && sheet.today) || "";
    var desk = ((board && board.releases) || []).filter(Boolean);
    var bySheet = {}, byPage = {}, used = {};
    ((sheet && sheet.songs) || []).forEach(function (x) { var k = x && titleKey(x.song); if (k && !bySheet[k]) bySheet[k] = x; });
    ((ov && ov.songs) || []).forEach(function (x) { var k = x && titleKey(x.title); if (k && !byPage[k]) byPage[k] = x; });
    var d10 = function (d) { d = String(d || "").slice(0, 10); return isDay(d) ? d : ""; };
    var make = function (state, kind, title, rel, row) {
      var k = titleKey(title), song = bySheet[k] || null, page = byPage[k] || null;
      var cases = boardCases(board, title, rel && rel.id), issues = issueLinesOf(cases);
      var open = state === "out" && rel && openAfterOut(rel) ? cardNext(rel, today) : null;
      return { id: String(rel ? rel.id : page ? page.id : k).replace(/[^a-z0-9-]/gi, "") || k, key: k, title: title, state: state, kind: kind,
        date: d10(rel && rel.date) || d10(row && row.date) || d10(song && song.released) || d10(page && page.date),
        release: rel || null, row: row || null, song: song, page: page,
        cases: cases, issue: issueOf(issues), issues: issues, unconfirmed: state === "unconfirmed", out: (rel && rel.out) || null, openStep: open ? open.text : "" };
    };
    var coming = [], out = [], pipeline = [], cancelled = [];
    desk.forEach(function (v) { if (v.status !== "cancelled") used[titleKey(v.title)] = 1; });
    desk.forEach(function (v) {
      if (v.status === "cancelled") { cancelled.push(make("cancelled", "desk", v.title, v, null)); return; }
      if (v.status === "draft") { pipeline.push(make("draft", "desk", v.title, v, null)); return; }
      var st = outStateOf(v, today);
      (st === "out" ? out : coming).push(make(st, "desk", v.title, v, null));
    });
    ((sheet && sheet.releases) || []).forEach(function (r) {
      var k = r && titleKey(r.song);
      if (!r || r.desk || !k || used[k]) return;
      used[k] = 1;
      var st = rowOutState(r, today);
      (st === "out" ? out : coming).push(make(st, "sheet", r.song, null, r));
    });
    /* a song that only has Spotify numbers in the sheet, or only a page of ours: out, unless its day is still ahead */
    var loose = function (title, date) {
      var k = titleKey(title);
      if (!k || used[k]) return;
      used[k] = 1;
      var ahead = isDay(d10(date)) && isDay(today) && d10(date) > today;
      (ahead ? coming : out).push(make(ahead ? "coming" : "out", "song", title, null, null));
    };
    ((sheet && sheet.songs) || []).forEach(function (x) { if (x) loose(x.song, x.released || (byPage[titleKey(x.song)] || {}).date); });
    ((ov && ov.songs) || []).forEach(function (x) { if (x) loose(x.title, x.date); });
    var asc = function (a, b) { return (a.date || "9") < (b.date || "9") ? -1 : (a.date || "9") > (b.date || "9") ? 1 : 0; };
    var desc = function (a, b) { return (a.date || "0") > (b.date || "0") ? -1 : (a.date || "0") < (b.date || "0") ? 1 : 0; };
    return { today: today, coming: coming.sort(asc), out: out.sort(desc), pipeline: pipeline.sort(asc), cancelled: cancelled,
      spotify: ((board && board.sightings && board.sightings.items) || []).filter(function (x) { return x && (x.state === "unknown" || x.state === "retry"); }) };
  }
  /* the song an address names: #songs/<id> = the desk's release id, our page's slug, the song's name as a key, or
     the id of a case about it (Home's dispute cards and old links). A case about a song HQ has no card for still
     gets a page (state "case"), so it is never lost. null: nothing by that name. */
  function songFind(sections, id, cases) {
    var want = String(id == null ? "" : id).replace(/[^a-z0-9-]/gi, "").toLowerCase();
    if (!want || !sections) return null;
    var all = [].concat(sections.coming || [], sections.out || [], sections.pipeline || [], sections.cancelled || []);
    var same = function (v) { return String(v == null ? "" : v).replace(/[^a-z0-9-]/gi, "").toLowerCase() === want; };
    var hit = all.filter(function (x) { return same(x.id); })[0] || all.filter(function (x) { return same(x.key) || (x.page && same(x.page.id)) || (x.release && same(x.release.id)); })[0] ||
      all.filter(function (x) { return (x.issues || []).some(function (i) { return i.id && same(i.id); }); })[0];
    if (hit) return hit;
    var c = ((Array.isArray(cases) ? cases : (cases && cases.items)) || []).filter(function (x) { return x && x.id && same(x.id) && !testPlatform(x); })[0];
    if (!c) return null;
    var open = c.status !== "resolved" && c.status !== "ignored";
    return { id: want, key: titleKey(c.song), title: shown(c.song) || "A song", state: "case", kind: "case", date: "", release: null, row: null, song: null, page: null, cases: open ? [c] : [],
      issue: open ? { text: caseLine(c), tone: "red" } : null, issues: open ? [{ id: c.id, text: caseLine(c), tone: "red" }] : [], unconfirmed: false, out: null, openStep: "", caseId: c.id };
  }
  /* a song's open cases in full for its page (the case view Songs always had: the stages, the issue, who has the
     next move, Luke's Confirm / Ignore / Reply). list = the item's cases; o = { today, releases } */
  function songCasesHtml(list, o) {
    return (list || []).filter(function (c) { return c && !testPlatform(c) && c.status !== "resolved" && c.status !== "ignored"; }).map(function (c) { return disputeCard(c, false, o || {}); }).join("");
  }
  /* what Luke's "Mark released" sends, or the sentence that says what is wrong with the link */
  function markReleasedBody(id, link) {
    var l = String(link == null ? "" : link).trim();
    if (!l) return { ok: false, error: "Paste the song's Spotify link first." };
    if (!spotifyTrackOk(l)) return { ok: false, error: "That is not a Spotify track link. It starts with https://open.spotify.com/track/" };
    return { ok: true, body: { id: String(id || ""), spotify_link: l.replace(/[?#].*$/, "") } };
  }
  /* under the Upcoming list: "Out: Touch Me (30 Oct), Slow Burn (2 Dec)." (they live in Songs now).
     list = [{ title, date }] */
  function outLine(list) {
    var l = (list || []).filter(function (x) { return x && x.title; });
    if (!l.length) return "";
    var shown = l.slice(0, 6).map(function (x) { return x.title + (isDay(x.date) ? " (" + day(x.date).replace(/^\w+ /, "") + ")" : ""); });
    return "Out: " + shown.join(", ") + (l.length > 6 ? " and " + (l.length - 6) + " more" : "") + ".";
  }
  /* "Counting back from release day: 21 days RouteNote upload, 16 RouteNote approval, …. After it: lyrics
     within 7 days." (the lyrics come after the release since 15 Nov 2026) */
  function stepsSummary(steps) {
    var byDays = [], after = [];
    (steps || []).forEach(function (s) {
      if (s.days === 0 || s.optional) return; /* 26 Nov 2026: the optional Spotify extras are off unless Luke switches them on */
      if (s.days < 0) { after.push(shortStep(s.label) + " within " + plural(-s.days, "day")); return; }
      var last = byDays[byDays.length - 1], w = shortStep(s.label);
      if (last && last.days === s.days) last.words.push(w); else byDays.push({ days: s.days, words: [w] });
    });
    var back = byDays.length ? "Counting back from release day: " + byDays.map(function (x, i) { return x.days + (i ? "" : " days") + " " + x.words.join(" and "); }).join(", ") + "." : "";
    return back + (after.length ? (back ? " " : "") + "After it: " + joinWords(after) + "." : "");
  }
  /* today (v2): a release day that has passed is recorded as already out, not sent */
  function sendQuestion(title, date, today) {
    if (isDay(today) && isDay(date) && date < today) return "Record " + title + " as already out (" + day(date) + ")? There are no steps and nobody is told: it is kept so Songs shows whose song it is.";
    return "Send " + title + " to the team for " + day(date) + "? Every bot gets its steps and dates.";
  }
  function sendButton(date, today) { return isDay(today) && isDay(date) && date < today ? "Record it as already out" : "Send to the team"; }
  function moveQuestion(title, from, to) { return "Move " + title + " from " + day(from) + " to " + day(to) + "? Every step that isn't done moves with it, and the team is told."; }
  function cancelQuestion(v) { return v.status === "draft" ? "Cancel the draft of " + v.title + "? Nobody was told about it yet." : "Cancel " + v.title + "? The team is told to stop working on its steps."; }

  /* ================= Release pipeline v2 on /hq (11 Nov 2026, evening) =================
     Luke: "in the releases section i want it to be if it's self release or released with label",
     "the word releases should be changed to upcoming", "we should also have warnings about lateness",
     "it should show any upcoming release in spotify for artists, and flag ones that haven't gone through
     the pipeline and ask me what it is", "i want to know when i've replied to a message and that reply
     has been read". The desk's words (netlify/lib/staff.mjs) are used as they come where it sends them
     (where, warnings, the question); these are the page's own. */
  var LABEL_KIND = "With a label", SELF_KIND = "Self-release";
  var LABEL_NOTE = "The label delivers this one", OUT_NOTE = "Already out when it was recorded";
  var NOT_RECORDED = "Not recorded yet: self-release or label?";
  var joinWords = function (l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; };

  /* whose song it is, one line: "Self-release" / "With Magic Records · Luke 50% · Magic Records 50%".
     deal = { kind, label, split, distributor, id } | null. known = false: nothing recorded (null), or a
     desk record from before whose release it is was asked (kind ""); id then opens that record. */
  function dealWords(deal) {
    if (!deal || !deal.kind) return { text: NOT_RECORDED, known: false, id: (deal && deal.id) || "" };
    if (deal.kind === LABEL_KIND) return { text: "With " + (deal.label || "a label") + " · " + (deal.split || "split not recorded yet"), known: true, id: deal.id || "" };
    return { text: deal.kind === SELF_KIND ? "Self-release" : deal.kind, known: true, id: deal.id || "" };
  }
  /* a Songs card's deal: the desk's own release of that song first (the board is the freshest), then
     what /api/hq/data says (songs[].deal: null = the desk has no record). undefined = nothing has been
     read yet, so nothing is claimed. */
  function songDeal(name, sheetSong, board) {
    var list = board && Array.isArray(board.releases) ? board.releases : null, k = titleKey(name);
    var same = (list || []).filter(function (v) { return v && k && v.status !== "cancelled" && v.deal && titleKey(v.title) === k; });
    var v = same.filter(function (x) { return x.status === "scheduled"; })[0] || same[0];
    if (v) return v.deal;
    if (sheetSong && "deal" in sheetSong) return sheetSong.deal || null;
    return list ? null : undefined;
  }

  /* the form follows the desk's rule (PACK_FIELDS requiredWhen): the label and the split are shown and
     needed only "With a label". out = the release day has passed (a song already out): only "Whose
     release is it" is needed then. vals = what the form holds now. */
  /* showWhen (11 Nov 2026, review): the copyright line is required only for a self-release but is shown
     whatever the kind; a field list from before showWhen existed falls back to requiredWhen */
  function fieldShown(f, vals) { var w = f && ("showWhen" in f ? f.showWhen : f.requiredWhen); return !f || !w || (vals || {})[w.field] === w.equals; }
  function fieldRequired(f, vals, out) {
    if (!f) return false;
    var req = !!f.required || (!!f.requiredWhen && (vals || {})[f.requiredWhen.field] === f.requiredWhen.equals);
    return req && (!out || f.group === "deal");
  }
  /* the small words after a field's name: "needed to send" / "needed for the lyrics" / "" */
  function needWord(f, vals, steps, out) {
    if (fieldRequired(f, vals, out)) return out ? "needed to record it" : "needed to send";
    if (out || !f || !f.neededBy) return "";
    var v = vals || {};
    if ((f.neededBy === "upload" || f.neededBy === "approved") && v.kind === LABEL_KIND && !/routenote/i.test(v.distributor || "")) return ""; /* the label delivers it */
    var st = (steps || []).filter(function (s) { return s.key === f.neededBy; })[0];
    return st ? "needed for the " + shortStep(st.label) : "";
  }

  /* an Upcoming card's pill: red only for a failure. A wait or a caution is not a warning. */
  function upcomingPill(v, today) {
    var n = v && v.status === "scheduled" && !v.alreadyOut ? warnGroups(v).bad.length : 0;
    return n ? { text: plural(n, "warning"), bad: true, rel: false } : relPill(v, today);
  }
  /* "where it is at", one line: the desk's own (releaseView.where), else what the page can say itself
     (a copy kept on this device from before v2) */
  function whereLine(v) {
    if (!v) return "";
    if (typeof v.where === "string" && v.where) return v.where;
    if (v.status === "draft") return "In the pipeline: " + v.packFilled + " of " + v.packTotal + " filled";
    var c = v.counts || {};
    return c.total ? c.done + " of " + c.total + " steps done" : "";
  }

  /* Today's "Needs attention": the warnings of the releases on the desk (sent, not recorded after they
     came out, not out for more than 14 days), "<title>: <warning>", at most 4, then "+N more". The board
     first (freshest); without it, the sheet's merged desk rows. */
  function releaseAttention(sheet, board) {
    var list = board && Array.isArray(board.releases)
      ? board.releases.filter(function (v) { return v.status === "scheduled" && !v.alreadyOut; }).map(function (v) { return { id: v.id, title: v.title, days: v.daysToGo, w: warnGroups(v).bad }; })
      : ((sheet && sheet.releases) || []).filter(function (r) { return r.desk; }).map(function (r) { return { id: r.id, title: r.song, days: r.daysToGo, w: warnGroups(r).bad }; });
    var all = [];
    list.filter(function (x) { return x.days == null || x.days >= -14; }).sort(function (a, b) { return (a.days == null ? 999 : a.days) - (b.days == null ? 999 : b.days); }).forEach(function (x) {
      x.w.forEach(function (w, i) { all.push({ key: "rw:" + x.id + ":" + i, text: x.title + ": " + w, href: "#songs/" + String(x.id || "").replace(/[^a-z0-9]/gi, "") }); });
    });
    if (all.length <= 4) return all;
    return all.slice(0, 4).concat({ key: "rw:more", text: "+" + (all.length - 4) + " more release warnings", href: "#songs" });
  }

  /* the note on the card once it went: sent (and what it went without), or recorded as already out.
     j = the answer of release/send { told, alreadyOut, sentWithout: [field keys] } */
  function sentNote(j, at, fields) {
    var hm = spStampOf(at).slice(11, 16);
    if (j && j.alreadyOut) return "Recorded as already out at " + hm + ". Songs shows whose song it is; there are no steps and nobody was told.";
    var w = ((j && j.sentWithout) || []).map(function (k) { var f = (fields || []).filter(function (x) { return x.key === k; })[0]; return f ? f.short || f.label : k; });
    return "Sent to the team at " + hm + ". Every bot has its steps and dates." + (j && j.told ? " Everyone got a note on the board." : "") +
      (w.length ? " Sent without " + joinWords(w) + ": " + (w.length === 1 ? "it stays" : "they stay") + " on the card as a warning until filled." : "");
  }

  /* ---- In Spotify for Artists: what Atlas last saw there as upcoming (board.sightings) ---- */
  /* the line on top: when he looked, or that he hasn't (never), or that it is old (stale: red) */
  function sightingsHead(sv, now, today) {
    now = now || Date.now();
    if (!sv || sv.never) return { text: "Atlas hasn't reported what Spotify for Artists shows as upcoming yet. Once he does, every song listed there shows here, and any song that didn't go through the pipeline is asked about.", attn: false, never: true, empty: "" };
    var at = t(sv.at), who = sv.by || "Atlas", w = spWhen(sv.sp, today), a = at ? " (" + ago(now - at) + ")" : "";
    var when = String(sv.sp || "").slice(0, 10) === today ? "at " + w : "on " + w;
    var empty = (sv.items || []).length ? "" : "Nothing is upcoming there right now.";
    if (sv.stale) return { text: who + " last looked " + when + a + ". He should look every day, so this may be out of date.", attn: true, never: false, empty: empty };
    return { text: who + " looked " + when + a + ".", attn: false, never: false, empty: empty };
  }
  /* one song he saw that isn't a question: in the pipeline, or answered (said quietly, with when) */
  function sightRow(x) {
    if (!x) return null;
    var base = { key: x.key, title: x.title, when: x.dateWords || day(x.date), shown: x.shownAs || "", id: x.match || "" };
    if (x.state === "pipeline") base.text = (x.matchStatus === "draft" ? "In the pipeline" : "In Coming up") + (x.answer && x.answer.answer === "it" ? " (you said it is this song, " + day(x.answer.day) + ")" : "");
    else if (x.state === "retry") {
      /* "Not mine" / "a mistake" whose message to Nova never went: the page offers to send it again */
      var ra = x.answer || {};
      base.text = "You said: " + (ra.text || ra.answer || "") + (ra.day ? ", " + day(ra.day) : "") + ". The message to Nova couldn't go.";
      base.retry = ra.answer || "";
    } else if (x.state === "answered") {
      var a = x.answer || {};
      base.text = "You said: " + (a.text || a.answer || "") + (a.label ? " (" + a.label + ")" : "") + (a.day ? ", " + day(a.day) : "") + "." +
        ((a.answer === "notmine" || a.answer === "mistake") ? (a.told ? " Nova was asked to find out." : " The message to Nova couldn't go yet.") : "");
    } else base.text = "Not in the pipeline";
    return base;
  }
  /* the question: "<b>Velvet Night</b> is upcoming in Spotify for Artists for Fri 27 Nov, and it has not
     gone through the pipeline. What is it?" (title apart so the page can make it bold) */
  function sightQuestion(x) { return { title: x.title, rest: " is upcoming in Spotify for Artists for " + (x.dateWords || day(x.date)) + ", and it has not gone through the pipeline. What is it?" }; }
  /* asked before an answer goes: what will happen */
  function sightConfirm(x, answer, label) {
    var d = " (" + (x.dateWords || day(x.date)) + ")";
    if (answer === "it" && x.near) return "Is " + x.title + " the same song as " + x.near.title + (x.near.dateWords ? " (" + x.near.dateWords + ")" : "") + "? Its step “Showing as upcoming in Spotify for Artists” is marked done, and Atlas can send the pitch.";
    if (answer === "self") return "Start a draft of " + x.title + d + " as a self-release? It goes to “In the pipeline”, where you fill in its files and details.";
    if (answer === "label") return "Start a draft of " + x.title + d + " with " + (label || "the label") + "? It goes to “In the pipeline”, where you fill in the split, its files and details.";
    var says = answer === "notmine" ? "is not yours, or is on the wrong account" : "is a mistake and should not be there";
    return "Tell Nova that " + x.title + " " + says + "? Nova finds out who delivered it and from which account, and reports back on the desk.";
  }
  /* the line in its place once answered */
  function sightDone(title, answer, told, at) {
    var hm = spStampOf(at).slice(11, 16);
    if (answer === "self" || answer === "label") return "Answered at " + hm + ". " + title + " is now in “In the pipeline”: fill in its files and details there.";
    if (answer === "it") return "Answered at " + hm + ". " + title + " counts as showing in Spotify for Artists now.";
    return told ? "Answered at " + hm + ". Nova was asked to find out who delivered " + title + "." : "Your answer is saved, but the message to Nova couldn't go. Press “Send it to Nova again”.";
  }

  /* ---------- the HQ apps (12 Nov 2026) ---------- */
  /* #songs/new opens the empty song form, then the address goes back to #songs, so the same address works again
     the next time. 29 Nov 2026 (Songs): it was #releases/new, which the iPhone's "New release" and the Mac's ⌘N
     still open, so that address keeps working and lands on Songs too. */
  function newReleaseRoute(hash) {
    return /^#(songs|releases)\/new\/?$/.test(String(hash == null ? "" : hash)) ? { open: true, replace: "#songs" } : { open: false, replace: null };
  }
  /* the line at the top of Today, and the app badge's count in words */
  function waitWords(n) {
    n = Number(n);
    if (!isFinite(n) || n < 1) return "";
    n = Math.floor(n);
    return n === 1 ? "1 thing waiting on you" : n + " things waiting on you";
  }
  /* what the page sends to POST /api/hq/push/register: the token + the four things the app says about itself */
  function appRegisterBody(app, token) {
    var a = app || {}, s = function (v) { return typeof v === "string" ? v : ""; };
    return { token: s(token), platform: s(a.platform), env: s(a.env), app: s(a.app), tz: s(a.tz) };
  }

  /* ---------- Team, simpler (13 Nov 2026, Luke: "the team section … making more sense being simpler and
     better") ----------
     Three groups instead of twelve equal cards: STUCK (blocked or late: a short card each, saying only
     what is wrong), HAVEN'T CHECKED IN (quiet: one line each) and ON TRACK (one line each). Each line
     opens to the full detail. The views are workerView()s, already in sortWorkers() order. */
  function teamGroups(views) {
    var g = { stuck: [], quiet: [], onTrack: [] };
    (views || []).forEach(function (w) {
      var duties = (w && w.duties) || [];
      var openBad = duties.some(function (d) { return d && (d.status === "blocked" || (d.late && d.status !== "done")); });
      var dutyDone = duties.length && duties.every(function (d) { return d.status === "done"; });
      var amber = dutyDone && (w.lateTasks || 0) > 0;
      var stuck = !amber && (w.state === "blocked" || w.state === "late" || openBad);
      (stuck ? g.stuck : w.state === "quiet" ? g.quiet : g.onTrack).push(w);
    });
    return g;
  }
  /* v18 (21 Nov 2026, Forge): "0 days" on a wait that started today read like a bug */
  function waitedWords(n) { return n == null || !isFinite(n) ? "" : n <= 0 ? "today" : n === 1 ? "1 day" : n + " days"; }
  /* v18 (21 Nov 2026, Forge): "0 Stuck · 14 On track" next to "4 blocked, 6 late on the task list" read as a
     clash. The summary is about today's duties; the task list is the longer jobs, said apart. */
  function taskListLine(team) {
    var b = (team && team.blocked) || 0, l = (team && team.late) || 0, bits = [];
    if (b) bits.push(b + " blocked");
    if (l) bits.push(l + " late");
    return bits.length ? "Today's duties are on track. Longer tasks: " + bits.join(", ") + "." : "Nobody is stuck right now.";
  }
  function teamCounts(views) {
    var g = teamGroups(views);
    return { stuck: g.stuck.length, quiet: g.quiet.length, onTrack: g.onTrack.length, total: (views || []).length };
  }
  /* what is wrong with a stuck bot: blocked things first, then late ones; a waiting step is never a
     problem (it waits for Spotify for Artists, not for the bot) -> [{what, why}] */
  function botProblems(w, today) {
    var blocked = [], late = [];
    (w && w.duties || []).forEach(function (d) {
      if (d.status === "blocked") blocked.push({ what: d.task, why: "Blocked" + (d.blocker ? ": " + d.blocker : "") });
      else if (d.late && d.status !== "done") late.push({ what: d.task, why: "Late" + (d.due ? " (due " + d.due + ")" : "") });
    });
    (w && w.releaseSteps || []).forEach(function (st) {
      var ss = stepState(st, today);
      if (ss.waiting) return;
      if (st.status === "blocked") blocked.push({ what: st.label, why: (st.title ? st.title + " · " : "") + ss.text });
      else if (ss.bad) late.push({ what: st.label, why: (st.title ? st.title + " · " : "") + ss.text });
    });
    var out = blocked.concat(late);
    if (!out.length && w && w.state === "blocked" && w.last && w.last.status === "blocked") out.push({ what: "Said it is blocked", why: w.last.message || "" });
    return out;
  }
  /* one line for a bot that isn't stuck: what it is doing or doing next */
  function botNext(w, today) {
    if (!w) return "";
    if (w.state === "paused") return "Paused";
    var duties = w.duties || [], steps = (w.releaseSteps || []).filter(function (st) { return st.status !== "done" && st.status !== "skipped"; });
    var working = steps.filter(function (st) { return st.status === "working"; })[0];
    if (working) return "Working on: " + working.label + (working.title ? " · " + working.title : "");
    var duty = duties.filter(function (d) { return d.status !== "done"; })[0];
    if (duty) return "Next: " + duty.task + (duty.due ? " · " + duty.due : "");
    var step = steps.filter(function (st) { return !st.waiting; })[0];
    var lateTasks = w.lateTasks || 0;
    if (duties.length && duties.every(function (d) { return d.status === "done"; }) && lateTasks) return "Duty done, " + lateTasks + " task" + (lateTasks === 1 ? "" : "s") + " late";
    if (w.state === "done" || (duties.length && !duty && w.state !== "quiet")) return "All done today";
    if (w.state === "quiet" && !step) return "No update today";
    if (step) return "Next: " + step.label + (step.title ? " · " + step.title : "") + (step.due ? " · " + day(step.due) : "");
    return w.state === "idle" ? "Nothing to do today" : workerLabel(w.state);
  }

  /* ---------- Planning releases (14 Nov 2026) ----------
     Luke: "a calender with team reccomendations for next release timelines on how long it takes for things
     to get to the store from routenote etc, and delays issues etc … scheduled correctly well in advance …
     when i upload it should suggest dates". The team's rule, from RouteNote's and Spotify's own guidance:
     RouteNote checks a release in 2–3 working days, Spotify and Apple have it 2–5 days after approval,
     other stores take up to 2–4 weeks, the pitch must be in 7+ days before release (2+ weeks is better),
     and the holidays are slower. So: send to RouteNote 4 weeks before (3 at the very least), Fridays, and
     2 weeks between two songs (a week as Out now, a week as the next one). */
  var PLAN_RULE = { recommend: 28, minimum: 21, gap: 14, weekday: "Friday" };
  var PLAN_TIMELINE = [
    { what: "RouteNote checks the release", time: "2–3 working days (longer when they're busy; a rejection starts it again)" },
    { what: "Spotify and Apple Music have it", time: "2–5 days after approval" },
    { what: "Other stores (Amazon, Deezer, TikTok…)", time: "up to 2–4 weeks after approval" },
    { what: "It shows in Spotify for Artists as upcoming", time: "a few days after Spotify gets it" },
    { what: "Spotify pitch", time: "at least 7 days before release, 2+ weeks is better: Atlas sends it the day it shows" },
    { what: "Lyrics on Musixmatch", time: "after the release: Verse watches Musixmatch from release day and adds them the day the song shows (within a week)" },
    { what: "Holiday weeks (mid-December to early January)", time: "everything is slower: allow an extra week" },
  ];
  var ymd = function (d) { return new Date(String(d) + "T12:00:00Z"); };
  var plusDays = function (d, n) { return new Date(ymd(d).getTime() + n * 86400000).toISOString().slice(0, 10); };
  var daysApart = function (a, b) { return Math.round((ymd(b) - ymd(a)) / 86400000); };
  function holiday(d) { var md = String(d).slice(5); return md >= "12-15" || md <= "01-08"; }
  /* the other songs that hold a release day: sent or drafted with a day, not cancelled, not the one being planned */
  function heldDays(releases, except) {
    return (releases || []).filter(function (r) { return r && r.id !== except && r.status !== "cancelled" && !r.alreadyOut && isDay(r.date); });
  }
  function suggestDates(today, releases, o) {
    o = o || {};
    var n = o.n || 3, held = heldDays(releases, o.except), out = [];
    var d = plusDays(today, PLAN_RULE.recommend);
    while (ymd(d).getUTCDay() !== 5) d = plusDays(d, 1);
    for (var i = 0; i < 80 && out.length < n; i++, d = plusDays(d, 7)) {
      var clash = held.some(function (r) { return Math.abs(daysApart(r.date, d)) < PLAN_RULE.gap; });
      if (clash) continue;
      out.push({ date: d, words: day(d), weeks: Math.round(daysApart(today, d) / 7), best: !out.length, note: holiday(d) ? "Holiday weeks: the stores are slower" : "" });
    }
    return out;
  }
  function planAdvice(date, today, releases, o) {
    o = o || {};
    if (!isDay(date) || date < today) return [];
    var out = [], n = daysApart(today, date);
    if (n < PLAN_RULE.minimum) out.push({ bad: true, text: "Only " + plural(n, "day") + " away: RouteNote and the stores need 3 weeks at the very least (4 is the team's rule). The Spotify pitch may miss." });
    else if (n < PLAN_RULE.recommend) out.push({ bad: false, text: n + " days away: it can work, but 4 weeks is the team's rule." });
    heldDays(releases, o.except).filter(function (r) { return Math.abs(daysApart(r.date, date)) < PLAN_RULE.gap; }).forEach(function (r) {
      out.push({ bad: true, text: r.title + " comes out on " + day(r.date) + ": leave 2 weeks between songs (a week as Out now, a week as next)." });
    });
    var wd = ymd(date).getUTCDay();
    if (wd !== 5) { var back = (wd + 2) % 7, fwd = (5 - wd + 7) % 7; out.push({ bad: false, text: "Songs come out on Fridays: " + day(plusDays(date, fwd <= back ? fwd : -back)) + " is the nearest." }); }
    if (holiday(date)) out.push({ bad: false, text: "Holiday weeks: the stores are slower, allow an extra week." });
    return out;
  }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /* the next 6 weeks (A5, 17 Nov 2026): the same rule as netlify/lib/staff.mjs sixWeeks (tested to agree):
     Monday-first weeks from this one; release days (drafts marked), open steps on their day, late steps in this week */
  function sixWeeks(today, releases) {
    var dw = function (d) { return (ymd(d).getUTCDay() + 6) % 7; };
    var start = plusDays(today, -dw(today)), weeks = [];
    for (var i = 0; i < 6; i++) { var ws = plusDays(start, i * 7); weeks.push({ start: ws, end: plusDays(ws, 6), label: i === 0 ? "This week" : "Week of " + day(ws), items: [] }); }
    var slot = function (d) { if (d < start) return 0; var n = Math.floor((ymd(d).getTime() - ymd(start).getTime()) / 604800000); return n < 6 ? n : -1; };
    (releases || []).forEach(function (r) {
      if (!r || r.status === "cancelled") return;
      if (r.date && r.date >= start) { var i = slot(r.date); if (i >= 0) weeks[i].items.push({ date: r.date, kind: "release", id: r.id, title: r.title, draft: r.status === "draft" }); }
      (r.steps || []).forEach(function (st) {
        if (!st.due || st.waiting || st.status === "done" || st.status === "skipped") return;
        var j = slot(st.due);
        if (j >= 0) weeks[j].items.push({ date: st.due, kind: "step", id: r.id, title: r.title, owner: st.owner, label: st.label, late: st.due < today });
      });
    });
    weeks.forEach(function (w) { w.items.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind === b.kind ? 0 : a.kind === "release" ? -1 : 1; }); });
    return weeks;
  }
  /* L7 (18 Nov 2026): the two-week pitch slots, in the words the Upcoming tab shows. slots = board.pitchSlots. */
  function pitchBlock(slots) {
    return (slots || []).map(function (s) {
      var also = (s.also || []).map(function (a) {
        return a.title + (a.dateWords ? " (" + a.dateWords + ")" : "") + (a.editorial && a.editorial.length ? ": " + a.editorial.join(", ") : "");
      });
      var pitched = !!(s.pitchedOn || (/pitched/i.test(s.line || "") && !/not pitched/i.test(s.line || "")));
      var who = ((s.line || "").match(/by ([A-Za-z]+)/) || [])[1] || "";
      var fromLine = ((s.line || "").match(/pitched\s+(?:[A-Za-z]+\s+)?(\d{1,2}\s+[A-Za-z]+)/i) || [])[1] || "";
      var whenBit = s.pitchedOn ? String(day(s.pitchedOn) || "").replace(/^[A-Za-z]{3}\s/, "") : fromLine;
      var sentence = pitched ? "Pitched " + (whenBit || "already") + (who ? " (" + who + ")" : "") + "." : "";
      var skipped = also.map(function (a) { return String(a).split(":")[0].replace(/\s*\([^)]*\)\s*$/, "").trim(); }).filter(Boolean);
      return { title: s.title, when: s.dateWords || "", line: s.line || "", editorial: s.editorial || [],
        sentence: sentence, skipped: skipped.length ? skipped.join(", ") + " not pitched, one pitch per two weeks." : "",
        also: also.length ? "Also in these two weeks, not pitched: " + also.join(", ") : "" };
    });
  }
  /* B4 (17 Nov 2026): the Instagram reader's one line */
  /* L6 (17 Nov 2026, Webmaster's #15): one song page at a glance. s = an overview song (+ track, health);
     o = {today, now, card: {now, due} (the home card), builds: board.pageBuilds}. -> {id, title, address, tone,
     lines: [{label, text, tone}]}; tone "bad" (red) / "warn" (amber) / "ok" / "" (neutral); the tile takes the worst. */
  function songTile(s, o) {
    o = o || {};
    var lines = [], id = s.id, today = o.today || "", now = o.now || Date.now();
    var b = (o.builds || []).filter(function (x) { return x && x.slug === id; })[0];
    var st = b ? String(b.state || "") : "";
    if (/^not (done|sent)/.test(st)) lines.push({ label: "Page", text: "The last change didn't go live: " + st.replace(/^not (done|sent):\s*/, ""), tone: "bad" });
    else if (/^waiting on Luke/.test(st)) lines.push({ label: "Page", text: "Live · a change is waiting on your yes", tone: "warn" });
    else if (/^(sent to GitHub|built by GitHub)/.test(st)) lines.push({ label: "Page", text: "Going live: " + st, tone: "" });
    else if (!st && !(s.date)) lines.push({ label: "Page", text: "Not set up yet", tone: "" });
    else lines.push({ label: "Page", text: "Live", tone: "ok" });
    if (s.date && s.date > today) lines.push({ label: "Button", text: "Follow on Spotify, with the countdown to " + day(s.date), tone: "ok" });
    else if (s.track) lines.push({ label: "Button", text: "Listen on Spotify: goes to the track", tone: "ok" });
    else lines.push({ label: "Button", text: "Out since " + day(s.date) + ", but there's no Spotify track link yet: the button goes to the artist profile", tone: "bad" });
    var ppl = s.people || 0, taps = s.taps || 0;
    var live = lines[0] && lines[0].text === "Live";
    lines.push({ label: "Visitors", text: ppl ? fmt(ppl) + (ppl === 1 ? " person" : " people") + " · " + fmt(taps) + " Spotify tap" + (taps === 1 ? "" : "s") + " (" + Math.round(taps / ppl * 100) + "%)" : (live ? "Live, no visits in this range yet" : "No visits in this range"), tone: "" });
    var h = s.health;
    if (h && h.errors) lines.push({ label: "Meta", text: "Meta refused " + h.errors + " of " + h.sends + " sends in this range" + (h.lastError ? " (last: " + h.lastError.detail + ", " + ago(now - h.lastError.ts) + ")" : ""), tone: "bad" });
    else if (h && h.sends) lines.push({ label: "Meta", text: "Receiving this page's events" + (h.lastOk ? " · last " + ago(now - h.lastOk) : ""), tone: "ok" });
    else lines.push({ label: "Meta", text: "No Meta events in this range", tone: "" });
    var c = o.card || {}, on = c.now && c.now.slug === id, due = c.due && c.due.slug === id;
    if (on && (due || !c.due)) lines.push({ label: "Home card", text: "On the home card", tone: "ok" });
    else if (on) lines.push({ label: "Home card", text: "On the home card, but the rule says " + c.due.title + " now", tone: "warn" });
    else if (due) lines.push({ label: "Home card", text: "Should be on the home card now" + (c.due.why ? " (" + c.due.why + ")" : "") + (c.now && c.now.title ? "; " + c.now.title + " is there" : ""), tone: "warn" });
    var tone = lines.some(function (x) { return x.tone === "bad"; }) ? "bad" : lines.some(function (x) { return x.tone === "warn"; }) ? "warn" : "ok";
    return { id: id, title: s.title, address: "badscandal.com/" + id, tone: tone, lines: lines };
  }
  /* 29 Nov 2026 (Luke: "instead of having a live thing at the top … put a green dot here that shows its live … so
     each song i switch between shows it's live"): the dot in the Pages picker. The same rule the Song pages cards
     used, their Page line: live = "Live" (also with a change waiting on his yes). A change on its way or one that
     didn't go live, a page not set up, or nothing read yet = not said to be live (grey). The home page is the site
     itself. s = an overview song (or { id: "home" }), o as songTile's. -> { live, cls, words } */
  function pageLive(s, o) {
    if (s && s.id === "home") return { live: true, cls: "livedot", words: "Live" };
    if (!s || !s.id) return { live: false, cls: "livedot off", words: "Not live" };
    var line = songTile(s, o).lines[0] || {};
    var live = /^Live\b/.test(String(line.text || ""));
    return { live: live, cls: live ? "livedot" : "livedot off", words: String(line.text || "Not live") };
  }
  /* v18 (21 Nov 2026, Forge): "RISING +10%" said what it is compared with.
     30 Nov 2026: the comparison rule above. A song with fewer than 10 streams the week before reads
     "Rising +2,427 vs the 7 days before", and no percentage has more than three digits ("×24"). */
  function trendPill(s) {
    if (!s) return null;
    var n = Number(s.momentum), pc = isFinite(n) ? pctWords(n) : "";
    if (isFinite(n) && s.week != null && s.prevWeek != null && (Math.abs(Number(s.prevWeek)) < COMPARE_MIN || n > COMPARE_CAP)) {
      var c = compare(s.week, s.prevWeek);
      if (c.kind === "abs" || c.kind === "times") pc = c.text;
    }
    var base = pc ? " vs the 7 days before" : "";
    if (s.trend === "rising") return { cls: "hot", text: "Rising " + pc + base };
    if (s.trend === "cooling") return { cls: "warn", text: "Cooling " + pc + base };
    if (s.trend === "steady") return { cls: "", text: "Steady " + pc + base };
    return { cls: "", text: "New: not 2 full weeks yet" };
  }
  function epvPct(x) { return x == null || !isFinite(Number(x)) ? "not reported" : (Math.round(Number(x) * 10000) / 100).toFixed(2) + "%"; }
  /* L2: one ranked post (netlify/lib/postrank.mjs rankPosts) in the page's words */
  function rankParts(r) {
    /* v18 (21 Nov 2026, Forge/Spark): one engagement number everywhere, two decimals (8.97%, not 8.9% here and 8.97% on Growth) */
    var p1 = function (x) { return x == null ? "?" : epvPct(x); };
    var out = { rate: p1(r.rate) + " engaged", window: r.window === "1 day" ? "At 1 day" : r.window === "lifetime" ? "Lifetime" : "So far",
      views: fmt(r.engaged) + " of " + fmt(r.views) + " views · " + fmt(r.likes) + " likes · " + fmt(r.comments) + " comments",
      deep: "Saves + shares " + p1(r.deep) + " (" + fmt(r.saves) + " saves · " + fmt(r.shares) + " shares)",
      follows: r.follows != null ? fmt(r.follows) + " follows (" + p1(r.followRate) + " of views)" + (r.profileVisits != null ? " · " + fmt(r.profileVisits) + " profile visits" : "") : "",
      own: r.ownComments ? r.ownComments + " of our own comment" + (r.ownComments === 1 ? "" : "s") + " left out" : "",
      paid: "Not boosted", before: "" };
    var spendOk = r.paid && r.paid.spend != null && !r.paid.stale && (r.paid.scope === "ad" || r.paid.scope === "post" || r.paid.scope === "title") && !(r.paid.started && r.paid.asOf && Number(r.paid.asOf) < Number(r.paid.started));
    if (r.paid && !spendOk) out.paid = "spend not read since boost started";
    else if (r.paid && r.paid.spend != null) {
      var c = r.paid.currency ? r.paid.currency + " " : "";
      var who = r.paid.spendOnly ? " engagements" : " engagements from the ad";
      var cost = r.paid.engaged == null ? "cost per engagement not reported" : fmt(r.paid.engaged) + who + (r.paid.costPerEng != null ? " · " + c + r.paid.costPerEng.toFixed(3) + " each" : "");
      out.paid = "Boosted " + c + r.paid.spend.toFixed(2) + (r.paid.status ? " (" + r.paid.status.toLowerCase() + ")" : "") +
        (r.paid.asOf ? " · as of " + spStampOf(r.paid.asOf) : "") + " · " + cost +
        (r.paid.costPerFollow != null ? " · " + c + r.paid.costPerFollow.toFixed(3) + " per follow" : "");
    }
    if (r.before) out.before = "Before the ad (" + r.before.mark + "): " + p1(r.before.rate) + " of " + fmt(r.before.views) + " views";
    return out;
  }
  function igStatusLine(st, now) {
    if (!st || !st.connected) return "Instagram is not connected yet.";
    if (st.lastError) return st.lastError;
    return "@" + st.username + " · " + (st.lastOkAt ? "read " + ago((now || Date.now()) - st.lastOkAt) : "not read yet") + (st.route === "fb" ? " · through the " + (st.page || "Facebook") + " Page · " + (st.keyType === "user" && st.expiresAt ? "Meta key: expires around " + day(new Date(st.expiresAt).toISOString().slice(0, 10)) + ", make a new one before then" : "the key doesn't run out") : " · the key renews by itself");
  }
  /* one post's best numbers: a week, else a day, else 6 hours, else so far */
  function igPostNumbers(p) {
    var s = (p && p.snaps) || {}, pick = s.d7 ? ["After a week", s.d7] : s.d1 ? ["After a day", s.d1] : s.h6 ? ["After 6 hours", s.h6] : p && p.latest ? ["So far", p.latest] : null;
    if (!pick) return "";
    var n = pick[1], bits = [];
    if (n.views != null) bits.push(fmt(n.views) + " views");
    if (n.reach != null) bits.push(fmt(n.reach) + " reach");
    if ((n.likes != null ? n.likes : p.likes) != null) bits.push(fmt(n.likes != null ? n.likes : p.likes) + " likes");
    if (n.saves != null) bits.push(fmt(n.saves) + " saves");
    if (n.shares != null) bits.push(fmt(n.shares) + " shares");
    return pick[0] + ": " + bits.join(" · ");
  }
  /* 29 Nov 2026 (Home): the fan inbox and its words are gone (Luke: "questions from fans should be removed") */
  /* A8 (17 Nov 2026): the monthly listeners card on Songs: { big, sub } or null */
  function artistLines(a) {
    if (!a || a.monthly == null) return null;
    var bits = [];
    if (a.change != null && a.changeDays) bits.push((a.change > 0 ? "+" : a.change < 0 ? "−" : "") + fmt(Math.abs(a.change)) + " in " + a.changeDays + " day" + (a.changeDays === 1 ? "" : "s"));
    if (a.brazil != null) bits.push("Brazil " + fmt(a.brazil) + (a.brazilShare != null ? " (" + a.brazilShare + "%)" : ""));
    if (a.lastDay) bits.push("logged " + day(a.lastDay));
    return { big: fmt(a.monthly), sub: bits.join(" · ") };
  }
  /* A6 (17 Nov 2026): the release's pre-flight list, one line on the card ("" when there is nothing) */
  function preflightLine(v) { var n = ((v && v.preflight) || []).length; return n ? "Check before it goes to the stores: " + n + (n === 1 ? " thing" : " things") : ""; }
  function calendarMonth(ym, releases, today) {
    if (!/^\d{4}-\d{2}$/.test(String(ym || "")) || Number(String(ym).slice(5)) < 1 || Number(String(ym).slice(5)) > 12) ym = String(today).slice(0, 7);
    var y = Number(ym.slice(0, 4)), mo = Number(ym.slice(5, 7));
    var first = ym + "-01", lead = (ymd(first).getUTCDay() + 6) % 7, start = plusDays(first, -lead);
    var pad = function (v) { return (v < 10 ? "0" : "") + v; };
    var prev = mo === 1 ? (y - 1) + "-12" : y + "-" + pad(mo - 1), next = mo === 12 ? (y + 1) + "-01" : y + "-" + pad(mo + 1);
    var live = (releases || []).filter(function (r) { return r && r.status !== "cancelled"; });
    var weeks = [], d = start;
    while (weeks.length < 6) {
      var row = [];
      for (var i = 0; i < 7; i++, d = plusDays(d, 1)) {
        var items = [];
        live.forEach(function (r) { if (r.date === d) items.push({ kind: "release", id: r.id, title: r.title, draft: r.status === "draft" }); });
        live.forEach(function (r) {
          (r.steps || []).forEach(function (st) {
            if (st.due !== d || st.status === "done" || st.status === "skipped" || st.waiting) return;
            items.push({ kind: "step", id: r.id, title: r.title, label: st.label, owner: st.owner, late: d < today });
          });
        });
        row.push({ date: d, day: Number(d.slice(8)), inMonth: d.slice(0, 7) === ym, today: d === today, items: items });
      }
      weeks.push(row);
      if (d.slice(0, 7) !== ym) break;
    }
    return { ym: ym, title: MONTHS[mo - 1] + " " + y, prev: prev, next: next, weeks: weeks };
  }

  /* ---------- "Search or Ask" (the HQ redesign, 12 Nov 2026) ----------
     One bar (⌘K, or the magnifier) that jumps anywhere. cmdIndex builds the list from what the page has
     already loaded (o.board = the staff board, o.songs = [{name, id}] as Songs draws them); cmdResults
     picks the best matches for what was typed: accents and capitals don't count, a match at the start
     beats one inside, and nothing typed shows what waits on Luke first. */
  /* 29 Nov 2026 (Home): Needs you is Home (questions, notifications, the follower numbers); Growth & Fans is gone */
  var CMD_TABS = [["today", "Home", "today needs you questions notifications followers growth briefing start"], ["songs", "Songs", "spotify streams tracks disputes upcoming releases pipeline coming up out released planning new song"],
    /* 29 Nov 2026: no Ads tab; its words find Pages, where the ad spend is now */
    ["pages", "Pages", "visits page counter people ads ad spend meta cap cost tap"],
    ["profiles", "Profiles", "profile photo banner header cover instagram reader"],
    ["team", "Team", "bots duties staff"]]; /* 25 Nov 2026: no Messages tab. 29 Nov 2026: no Upcoming tab, its words find Songs */
  function cmdNorm(v) { var s = String(v == null ? "" : v); try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {} return s.toLowerCase().replace(/\s+/g, " ").trim(); }
  function cmdIndex(o) {
    o = o || {};
    var out = [], seen = {}, b = o.board || null;
    var add = function (x) { var k = x.href || "action:" + x.action; if (seen[k]) return; seen[k] = 1; out.push(x); };
    CMD_TABS.forEach(function (t) { add({ kind: "tab", label: t[1], hint: "Tab", href: "#" + t[0], words: t[2] }); });
    add({ kind: "action", label: "New song", hint: "Start a release", href: "#songs/new", words: "new release add" });
    add({ kind: "action", label: "Refresh the numbers", hint: "Action", action: "refresh", words: "reload update" });
    add({ kind: "action", label: "Data health", hint: "Action", action: "health", words: "status sheet meta key" });
    add({ kind: "action", label: "Copy today's summary", hint: "Action", action: "copy", words: "whatsapp share" });
    var cut = function (t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
    var needWord = { decision: "Decide", reply: "Reply", action: "To do" };
    if (b && b.waiting && Array.isArray(b.waiting.luke)) b.waiting.luke.forEach(function (m) {
      add({ kind: "message", label: cut(m.from + ": " + m.text, 80), hint: needWord[m.needs] || "Waiting", href: "#messages/" + m.id, words: "waiting " + (m.needs || "") }); /* lands on Needs you (js/hq-shell.js ALIAS) */
    });
    /* 29 Nov 2026 (Songs): a song has ONE page (#songs/<id>), so it is listed once: the desk's own record first
       (it knows whether the song is out), then the songs only the sheet or our pages have */
    if (b && Array.isArray(b.releases)) b.releases.forEach(function (r) {
      if (!r || r.status === "cancelled" || !r.id) return;
      var st = outStateOf(r, b.today);
      add({ kind: "release", label: r.title, hint: r.status === "draft" ? "In the pipeline" : st === "out" ? "Out" : st === "unconfirmed" ? "Not confirmed out yet" : "Coming up", href: "#songs/" + r.id, words: "release song" });
    });
    (o.songs || []).forEach(function (s) { if (s && s.name && s.id) add({ kind: "song", label: s.name, hint: "Song", href: "#songs/" + s.id, words: "song" }); });
    if (b && Array.isArray(b.staff)) b.staff.forEach(function (w) { if (w && w.name) add({ kind: "bot", label: w.name, hint: w.role || "Bot", href: "#team/" + String(w.name).toLowerCase(), words: "bot" }); });
    return out;
  }
  var CMD_BONUS = { tab: 5, action: 4, message: 3, release: 2, song: 2, bot: 1 };
  function cmdResults(items, query, max) {
    max = max || 8;
    var q = cmdNorm(query);
    if (!q) {
      var first = (items || []).filter(function (x) { return x.kind === "message"; });
      return first.concat((items || []).filter(function (x) { return x.kind === "tab" || x.kind === "action"; })).slice(0, max);
    }
    var scored = [];
    (items || []).forEach(function (x, i) {
      var l = cmdNorm(x.label), w = cmdNorm(x.words), score = 0;
      if (l === q) score = 100;
      else if (l.indexOf(q) === 0) score = 80;
      else if ((" " + l).indexOf(" " + q) >= 0) score = 60;
      else if (l.indexOf(q) >= 0) score = 40;
      else if ((" " + w).indexOf(" " + q) >= 0) score = 25;
      if (score) scored.push({ x: x, s: score, k: CMD_BONUS[x.kind] || 0, i: i });
    });
    /* how well it matched, then the shorter name (typing "nov" means Nova, not a long message from Nova),
       then the kind (a tab before a bot) */
    scored.sort(function (a, b) { return b.s - a.s || a.x.label.length - b.x.label.length || b.k - a.k || a.i - b.i; });
    return scored.slice(0, max).map(function (y) { return y.x; });
  }


  /* ================= Phone HQ (18 Nov 2026) =================
     Every number below is taken from data the page already has. A missing one is "not reported"
     or an empty list. Nothing here writes, pauses an ad, or invents an amount. */

  /* "Google Fri 14 Nov: signed out" (the cap's notRead lines) -> "Google 14-16 Nov, signed out" */
  var GAP_MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  function gapNotes(lines) {
    var rows = [];
    (lines || []).forEach(function (line) {
      var m = /^(.*?)\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?::\s*(.*))?$/.exec(String(line || "").trim());
      /* v18 (21 Nov 2026, Forge): a web address is not a reason. It is taken out; the words stay. */
      var why = m ? String(m[4] || "").replace(/\s*(?:at|see|on|via)?\s*https?:\/\/\S+/gi, "").replace(/\s+([,.;])/g, "$1").replace(/[\s:;,.-]+$/, "").trim() : "";
      if (m && GAP_MON[m[3]]) rows.push({ platform: m[1], day: Number(m[2]), month: m[3], why: why || "not reported" });
    });
    rows.sort(function (a, b) { return a.platform < b.platform ? -1 : a.platform > b.platform ? 1 : a.month < b.month ? -1 : a.month > b.month ? 1 : a.day - b.day; });
    var out = [], cur = null;
    rows.forEach(function (r) {
      if (cur && cur.platform === r.platform && cur.why === r.why && cur.month === r.month && r.day === cur.to + 1) cur.to = r.day;
      else { if (cur) out.push(cur); cur = { platform: r.platform, month: r.month, from: r.day, to: r.day, why: r.why }; }
    });
    if (cur) out.push(cur);
    /* every Google gap is one line (v18: five "not read" day lines with other words are one too) */
    var google = out.filter(function (g) { return /google/i.test(g.platform); });
    var rest = out.filter(function (g) { return google.indexOf(g) < 0; });
    var lines = rest.map(function (g) { return g.platform + " " + (g.from === g.to ? g.from : g.from + "-" + g.to) + " " + g.month + ", " + g.why; });
    if (google.length) {
      var first = google.slice().sort(function (a, b) { return a.from - b.from; })[0];
      var signed = google.some(function (g) { return /sign|log ?in|logged out/i.test(g.why); });
      lines.unshift("Google not read since " + first.from + " " + first.month + (signed ? " (signed out)" : ""));
    }
    return lines;
  }
  /* the month's ad spend against the cap. Display only. Grey gaps are days that were not read, not money. */
  function spendGauge(cap) {
    var blank = { reported: false, label: "not reported", spent: null, amount: 1000, warn: 750, stop: 900, currency: "USD", parts: [], gaps: [] };
    if (!cap || cap.spent == null || !isFinite(Number(cap.spent))) return blank;
    var cur = cap.currency || "USD", amount = Number(cap.amount) || 1000, parts = [];
    Object.keys(cap.byPlatform || {}).sort().forEach(function (name) {
      var n = (cap.byPlatform[name] || {})[cur];
      if (n == null || !isFinite(Number(n))) return;
      parts.push({ name: name, amount: Number(n) });
    });
    var gaps = gapNotes(cap.notRead || []);
    var asOf = cap.lastDay ? day(cap.lastDay) : "";
    return { reported: true, spent: Number(cap.spent), amount: amount, warn: Number(cap.warn) || 750, stop: Number(cap.stop) || 900, currency: cur,
      parts: parts, gaps: gaps, asOf: asOf, label: money(cap.spent, cur, true) + " of " + money(amount, cur, true) + (asOf ? " as of " + asOf : "") };
  }

  /* a decision waiting on Luke: the recommended option is Yes, the other is No. Later is only an option
     when the message actually offers it (a local snooze is the page's, and sends nothing). */
  function decisionCards(list) {
    return (list || []).filter(function (m) {
      return m && !m.resolved && m.to === "Luke" && m.needs === "decision" && (m.options || []).length;
    }).map(function (m) {
      var i = recommendedOption(m), yes = i >= 0 ? m.options[i] : m.options[0];
      var rest = m.options.filter(function (o) { return o !== yes; });
      var later = rest.filter(function (o) { return /^later$/i.test(String(o)); })[0] || "";
      var no = rest.filter(function (o) { return o !== later; })[0] || "";
      return { id: m.id, from: m.from || "", line: String(m.text || "").split("\n")[0].slice(0, 160),
        yes: yes, no: no, later: later, song: (m.approval && m.approval.title) || (m.proposal && m.proposal.title) || "",
        lyrics: !!(m.approval && m.approval.what === "lyrics"), releaseId: (m.approval && m.approval.id) || "",
        recommended: i >= 0 ? m.options[i] : "" };
    });
  }
  /* lyrics, one line per row, the way a streaming page stacks them. Empty when the pack has none yet. */
  function lyricsPreview(text) {
    var s = String(text || "").replace(/\r\n/g, "\n").trim();
    if (!s) return { lines: [], empty: true };
    return { lines: s.split("\n").map(function (l) { return l.trim(); }), empty: false };
  }

  function stepTone(s) {
    if (!s || s.status === "skipped") return "skip";
    if (s.status === "done") return "done";
    if (s.status === "blocked" || s.late) return "bad";
    return "wait";
  }
  /* the face of one release: cover is supplied by the page (a song that has one). pre-HQ hides missing-field warnings. */
  /* a release cover from its Artwork link, small (26 Nov 2026): the site's copy (/api/staff/artwork/<token>) through
     Netlify's picture service at 200 x 200 (the card shows it at 92 px; 2x for phones). Anything else is left as it is. */
  function artworkThumb(path) {
    path = String(path || "");
    if (!/^\/api\/staff\/artwork\/[a-f0-9]{32}$/.test(path)) return path;
    return "/.netlify/images?url=" + encodeURIComponent(path) + "&w=200&h=200&fit=cover&q=80";
  }
  function releaseFace(v, today, extra) {
    extra = extra || {};
    if (!v) return null;
    var pre = !!(v.pack && v.pack.prehq === "Yes"), pr = relProgress(v), next = v.next || null;
    var when = songOut(v, today) && v.daysToGo != null && v.daysToGo >= -6 ? "Out now" : releaseWhen(v.date, today, v.status === "draft", outStateOf(v, today));
    var bits = [];
    var store = storeLine(v.store);
    if (store) bits.push(store.replace(/^At the distributor:\s*(\S)/i, function (m, c) { return "at distributor: " + c.toLowerCase(); }));
    if (v.pack && v.pack.upc) bits.push("UPC " + v.pack.upc);
    if (v.pack && v.pack.isrc) bits.push("ISRC " + v.pack.isrc);
    var wg = warnGroups(v);
    return { id: v.id, title: v.title || "", when: when, prehq: pre, progress: pr,
      dots: (v.steps || []).filter(function (s) { return s && s.status !== "skipped"; }).map(stepTone),
      next: next ? { label: next.label || "", owner: next.owner === "Luke" ? "You" : (next.owner || ""), when: stepState(next, today).text } : null,
      distributor: bits.join(" · "), warnings: pre ? [] : (wg.bad || []),
      mailLine: routeMailLine(extra.mail, v),
      cover: extra.cover || "", taps: extra.taps == null ? null : extra.taps, people: extra.people == null ? null : extra.people, spend: extra.spend || "" };
  }

  /* ---------- Upcoming, one card per song (26 Nov 2026, Luke's review) ----------
     Closed: the cover, the title, "Wed 9 Dec · 13 days", ONE pill, ONE "Next:" line, a thin bar from T-21 to the
     release day, the Release Radar countdown, four asset chips and the most urgent problem with its button.
     Open: every step, the distributor's history, the files and details, the buttons. Colours mean one thing:
     done green ✓, to do grey outline ○, waiting grey with a clock, blocked or late red !, a warning amber. */
  /* one step's look: { tone: done|todo|wait|bad|skip, icon, word } */
  function stepLook(s, today) {
    var st = stepState(s, today);
    if (st.skipped) return { tone: "skip", icon: "–", word: "not ours" };
    if (st.done) return { tone: "done", icon: "✓", word: "done" };
    if (st.waiting) return { tone: "wait", icon: "◷", word: "waiting" };
    if (st.bad) return { tone: "bad", icon: "!", word: s.status === "blocked" ? "blocked" : "late" };
    return { tone: "todo", icon: "○", word: "to do" };
  }
  /* does a bot's question about this release wait on Luke (resubmit, an approval), or a dispute about the song? */
  function relNeedsLuke(v, board) {
    if (!v || !board) return false;
    if (resubmitAsk(board, v.id)) return true;
    if ((board.messages || []).some(function (m) { return m && m.to === "Luke" && !m.resolved && m.approval && m.approval.id === v.id; })) return true;
    return ((board.disputes && board.disputes.items) || []).some(function (c) { return c && titleKey(c.song) === titleKey(v.title) && c.status === "waiting on Luke"; });
  }
  /* the card's ONE pill: Needs you / Blocked / Late / Warning / On track (or Out now, Draft) */
  function cardPill(v, today, board) {
    if (!v) return { text: "", tone: "" };
    if (v.status === "draft") return { text: "Draft", tone: "todo", icon: "○" };
    var rp = relPill(v, today);
    if (songOut(v, today) && rp.rel) return { text: rp.text, tone: "out", icon: "" };
    if (relNeedsLuke(v, board)) return { text: "Needs you", tone: "you", icon: "●" };
    var c = v.counts || {}, g = warnGroups(v);
    if (c.blocked) return { text: "Blocked", tone: "bad", icon: "!" };
    if (c.late) return { text: "Late", tone: "bad", icon: "!" };
    if (g.bad.length) return { text: "Warning", tone: "warn", icon: "!" };
    /* 29 Nov 2026 (Songs): its day has come and nobody confirmed it is out: the card says so in amber, so no "On track" */
    if (outStateOf(v, today) === "unconfirmed") return { text: "", tone: "", icon: "" };
    return { text: "On track", tone: "ok", icon: "✓" };
  }
  /* "Wed 9 Dec · 13 days" */
  function cardWhen(v, today) {
    if (!v || !isDay(v.date)) return "No release day yet";
    var n = isDay(today) ? dayDiff(today, v.date) : null;
    if (n == null) return day(v.date);
    if (n === 0) return day(v.date) + " · release day";
    /* 29 Nov 2026 (Songs): "out" only once it is confirmed out; until then just how long ago its day was */
    if (n < 0) return day(v.date) + " · " + (songOut(v, today) ? "out " : "") + plural(-n, "day") + " ago";
    return day(v.date) + " · " + plural(n, "day");
  }
  /* the ONE "Next:" line: step · owner · when. A blocked step says only "blocked": the reason is said once, on
     the card's problem line or on the step itself. */
  function cardNext(v, today) {
    var n = v && v.next;
    if (!n) return null;
    var st = stepState(n, today), when;
    if (n.status === "blocked" && !st.waiting) when = "blocked";
    else if (st.waiting) when = "waiting";
    else if (st.bad) when = st.text;
    else when = isDay(n.due) ? (st.text.replace(/^working · /, "") === "due today" ? "today" : day(n.due)) : st.text;
    return { label: shortStep(n.label), owner: n.owner === "Luke" ? "You" : (n.owner || ""), when: when, text: "Next: " + [shortStep(n.label), n.owner === "Luke" ? "You" : (n.owner || ""), when].filter(Boolean).join(" · ") };
  }
  /* the thin bar: T-21 to the release day, a tick per step (steps after the day sit at its end), and today */
  var TRACK_DAYS = 21;
  function relTrack(v, today) {
    if (!v || !isDay(v.date)) return null;
    var start = addDaysIso(v.date, -TRACK_DAYS);
    var pct = function (d) { var x = dayDiff(start, d) / TRACK_DAYS * 100; return Math.max(0, Math.min(100, Math.round(x * 10) / 10)); };
    var ticks = ((v.steps || []).filter(function (s) { return s && s.status !== "skipped" && isDay(s.due); })).map(function (s) {
      var lk = stepLook(s, today);
      return { key: s.key, label: shortStep(s.label), pct: pct(s.due), tone: lk.tone, icon: lk.icon };
    });
    var c = v.counts || {};
    return { start: start, end: v.date, today: isDay(today) ? pct(today) : null, ticks: ticks,
      text: "From " + day(start) + " (3 weeks out) to " + day(v.date) + (c.total ? ": " + c.done + " of " + c.total + " steps done" : "") };
  }
  function addDaysIso(d, n) { var t = new Date(Date.parse(d + "T12:00:00Z") + n * 86400000); return t.toISOString().slice(0, 10); }
  /* Release Radar (Spotify): the pitch must go at least 7 days before release. From 10 days before that deadline
     until the pitch is sent: "Pitch by Wed 2 Dec for Release Radar · 6 days", red at 2 days or less. Reads the
     pitch line the desk already makes (v.pitch.deadline); nothing new on the desk. */
  function radarChip(v, today) {
    var p = v && v.pitch;
    if (!p || p.skipped || p.status === "pitched" || !v || v.status !== "scheduled" || dayCameOf(v, today) || !isDay(today)) return null;
    if (p.status === "missed") return { text: "Release Radar missed: the pitch had to go 7 days before release", bad: true, days: null };
    if (!isDay(p.deadline)) return null;
    var n = dayDiff(today, p.deadline);
    if (n > 10) return null;
    if (n < 0) return { text: "Release Radar missed: the pitch had to go by " + day(p.deadline), bad: true, days: n };
    return { text: "Pitch by " + day(p.deadline) + " for Release Radar · " + (n === 0 ? "today" : plural(n, "day")), bad: n <= 2, days: n };
  }
  /* 28 Nov 2026 (HQ motion, Luke: "modern and cool"): the countdown number of that chip as its own piece, so it can
     flip in when the card appears. The words are not changed: pre + num + post spell chip.text again. null when the
     chip has no countdown (today, missed, past the day: the date in those words is not a countdown). */
  function radarParts(chip) {
    if (!chip || !(chip.days > 0)) return null;
    var m = /^(.* · )(\d+)( days?)$/.exec(String(chip.text || ""));
    return m && Number(m[2]) === chip.days ? { pre: m[1], num: m[2], post: m[3] } : null;
  }
  /* 28 Nov 2026 (HQ motion): the day a song comes out, its Upcoming card gets a slowly turning edge (accent
     colours, never red: red only means "needs attention"). A draft or a cancelled song is not coming out. */
  function releaseDay(v, today) {
    if (!v || v.status === "draft" || v.status === "cancelled") return false;
    if (v.daysToGo === 0) return true;
    return isDay(v.date) && isDay(today) && v.date === today;
  }
  /* 28 Nov 2026 (HQ motion): rolling numbers (js/hq-numbers.js). The text of a number cut into parts: each digit
     its own part (it becomes a column that rolls), everything else (commas, "K", a currency, words) kept as written,
     so the parts always spell the text again and the formatting is never touched. */
  function odoParts(text) {
    var s = text == null ? "" : String(text), out = [], run = "";
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c >= "0" && c <= "9") { if (run) { out.push({ d: run, digit: false }); run = ""; } out.push({ d: c, digit: true }); }
      else run += c;
    }
    if (run) out.push({ d: run, digit: false });
    return out;
  }
  /* Where each digit of `next` starts and ends on its strip. The strip is two turns of 0-9 (places 0..19).
     First show (no `prev`, or a different shape such as one more digit): every digit spins a full turn up from 0.
     A changed value: only the digits that changed move, from the digit they showed; a number that went UP rolls
     forward (19 -> 20: the 9 rolls on to 0), one that went DOWN rolls back (the "N need you" count after an answer).
     i = the digit's place from the right: the right-most starts first. */
  function odoPlan(prev, next) {
    var parts = odoParts(next), nums = function (t) { return String(t == null ? "" : t).match(/\d[\d,.]*\d|\d/g) || []; };
    var only = function (t) { return t.replace(/\D/g, ""); }, val = function (t) { return parseFloat(t.replace(/,/g, "")); };
    var a = prev == null ? null : nums(prev), b = nums(next), from = null;
    if (a && a.length === b.length && b.every(function (t, k) { return only(t).length === only(a[k]).length; })) {
      from = [];
      b.forEach(function (t, k) {
        var down = val(t) < val(a[k]), was = only(a[k]), now = only(t);
        for (var j = 0; j < now.length; j++) {
          var o = Number(was.charAt(j)), n = Number(now.charAt(j));
          from.push(o === n ? [n, n] : down ? [o > n ? o : o + 10, n] : [o, n > o ? n : n + 10]);
        }
      });
    }
    var total = parts.filter(function (p) { return p.digit; }).length, seen = 0;
    return parts.map(function (p) {
      if (!p.digit) return { d: p.d, digit: false };
      var k = seen++, n = Number(p.d), ft = from ? from[k] : [0, n + 10];
      return { d: p.d, digit: true, from: ft[0], to: ft[1], i: total - 1 - k };
    });
  }
  /* four chips: Artwork · Canvas · Visualiser · Lyrics, each ✓ or ○, from the pack (the board's copy has no lyrics,
     only how long they are) */
  var ASSETS = [["artwork", "Artwork"], ["canvas", "Canvas"], ["visualiser", "Visualiser"], ["lyrics", "Lyrics"]];
  function assetChips(v) {
    var pack = (v && v.pack) || {};
    return ASSETS.map(function (a) {
      var ok = String(pack[a[0]] == null ? "" : pack[a[0]]).trim() !== "" || (a[0] === "lyrics" && !!(v && v.lyricsChars));
      return { key: a[0], label: a[1], ok: ok };
    });
  }
  /* the most urgent problem, said ONCE on the closed card: Drop's "ready to resubmit?" (with its buttons), else the
     first failure; how many more are inside */
  function cardProblem(v, board, today) {
    if (!v || v.status !== "scheduled" || (v.pack && v.pack.prehq === "Yes")) return null;
    var m = resubmitAsk(board, v.id);
    var g = warnGroups(v), more = g.bad.length;
    if (m) return { kind: "resubmit", msg: m, text: m.text, more: Math.max(0, more - 1) };
    var st = relStatus(v, today);
    if (st.bad) return { kind: "bad", text: st.text, more: st.more || 0 };
    return null;
  }
  /* a warning that is about one step ("X is blocked (Drop): …", "X is 2 days late (Verse)") is said on that step,
     not again in the list inside the card */
  function stepWarning(w, v) {
    var t = String(w || ""), steps = (v && v.steps) || [];
    if (steps.some(function (s) { return s && s.label && t.indexOf(s.label + " is ") === 0; })) return true;
    /* the distributor's rejection: its reason is on the step it blocks */
    return /^Rejected at the distributor/.test(t) && steps.some(function (s) { return s && s.status === "blocked" && !s.waiting && !blockWaitNote(s.label, s.note); });
  }

  /* the month the calendar opens on: the next release's (one sent to the team first, else a draft with a day), else this month */
  function calendarStart(releases, today) {
    var ahead = (releases || []).filter(function (v) { return v && v.status !== "cancelled" && isDay(v.date) && v.date >= today; });
    var pick = function (list) { return list.sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0]; };
    var next = pick(ahead.filter(function (v) { return v.status === "scheduled"; })) || pick(ahead);
    return (next ? next.date : String(today || "")).slice(0, 7);
  }
  /* ---------- the New song form saves typing (26 Nov 2026, Luke's review) ---------- */
  /* "Copy from a previous song": what is the same every time. Title, date, files, lyrics and pitch notes stay empty. */
  var COPY_KEYS = ["kind", "writers", "producers", "primary", "copyright", "language", "genre", "subgenre", "explicit"];
  /* the songs to copy from, the last one sent first (then the newest draft) */
  function copySources(releases, exceptId) {
    var has = function (v) { return v && v.pack && COPY_KEYS.some(function (k) { return String(v.pack[k] || "").trim(); }); };
    var stamp = function (v) { return String(v.sentAt || v.createdAt || v.updatedAt || v.date || ""); };
    return (releases || []).filter(function (v) { return v && v.status !== "cancelled" && v.id !== exceptId && has(v); })
      .sort(function (a, b) { return (b.status === "scheduled") - (a.status === "scheduled") || (stamp(a) < stamp(b) ? 1 : stamp(a) > stamp(b) ? -1 : 0); })
      .map(function (v) { return { id: v.id, title: v.title, sent: v.status === "scheduled" }; });
  }
  /* -> { vals, filled: [keys], kept: [keys] }: empty fields take the song's values; anything already typed stays */
  function copyValues(src, vals) {
    var out = {}, filled = [], kept = [];
    Object.keys(vals || {}).forEach(function (k) { out[k] = vals[k]; });
    var pack = (src && src.pack) || {};
    COPY_KEYS.forEach(function (k) {
      var v = String(pack[k] == null ? "" : pack[k]).trim();
      if (!v) return;
      if (String(out[k] || "").trim()) { if (String(out[k]).trim() !== v) kept.push(k); return; }
      out[k] = v; filled.push(k);
    });
    return { vals: out, filled: filled, kept: kept };
  }
  /* pick lists for genre, second genre and language: the values used before on top, then the store list.
     RouteNote doesn't publish its dropdown: this is the usual store list; "Other…" in the form takes anything else. */
  var PICKS = {
    genre: ["Alternative", "Blues", "Children's Music", "Classical", "Comedy", "Country", "Dance", "Electronic", "Folk", "Hip Hop/Rap", "Holiday", "Indie Pop", "Inspirational", "Instrumental", "Jazz", "Latin", "Metal", "New Age", "Pop", "Punk", "R&B/Soul", "Reggae", "Rock", "Singer/Songwriter", "Soundtrack", "Spoken Word", "World"],
    language: ["English", "Portuguese", "Spanish", "French", "Italian", "German", "Dutch", "Swedish", "Polish", "Russian", "Arabic", "Hindi", "Japanese", "Korean", "Chinese (Mandarin)", "Yoruba", "Swahili", "Zulu", "Irish", "Instrumental"]
  };
  PICKS.subgenre = PICKS.genre;
  function pickList(key, releases) {
    var base = PICKS[key];
    if (!base) return null;
    var count = {}, first = {};
    (releases || []).forEach(function (v) {
      var x = v && v.status !== "cancelled" && v.pack ? String(v.pack[key] || "").trim() : "";
      if (!x) return;
      var k = x.toLowerCase(); count[k] = (count[k] || 0) + 1; if (!first[k]) first[k] = x;
    });
    var used = Object.keys(count).sort(function (a, b) { return count[b] - count[a] || (a < b ? -1 : 1); }).map(function (k) { return first[k]; });
    var low = used.map(function (x) { return x.toLowerCase(); });
    return { used: used, rest: base.filter(function (x) { return low.indexOf(x.toLowerCase()) < 0; }) };
  }

  /* L5. RouteNote's inbox is not connected until Luke signs it in. A song with no parsed email says not reported. */
  function routeMailLine(src, release) {
    if (!src || src.connected !== true) return "RouteNote email: not connected";
    var mail = release && release.mail;
    if (!mail || !mail.status) return "RouteNote email: not reported";
    var bits = ["RouteNote email: " + mail.status];
    if (mail.on) bits.push(day(mail.on));
    if (mail.reason && mail.reason !== "not reported") bits.push(mail.reason);
    else if (mail.status === "rejected") bits.push("reason not reported");
    return bits.join(" · ");
  }
  /* Spark's daily ideas. The best post is the official one with the highest engagement per view. Nothing is posted. */
  function contentIdeasCard(doc) {
    var d = doc && doc.reported != null ? doc : null;
    if (!d || !d.reported) return { reported: false, title: "Content ideas", empty: (d && d.empty) || "No content ideas yet. Spark sends them once a day. Nothing is posted.", ideas: [], best: "", note: "" };
    var b = d.best || null;
    var eng = b ? (b.likes || 0) + (b.comments || 0) + (b.saves || 0) + (b.shares || 0) : 0;
    /* v18, 21 Nov 2026: a count not shown is "not reported", never a 0 */
    var nr = b && b.not_reported && b.not_reported.length ? "; " + b.not_reported.join(", ") + " not reported" : "";
    var best = b ? b.title + " · " + b.platform + " · " + b.perView + " per view (" + eng + " engagements, " + b.views + " views" + nr + ")" : "No official post was ranked.";
    return { reported: true, title: "Content ideas", best: best, compared: d.compared || "", note: d.note || "Ideas for Nova. Nothing is posted.",
      ideas: (d.ideas || []).map(function (i) { return i.platform + ": " + i.hook + " — " + i.text + " (" + i.format + "). " + i.why; }) };
  }
  /* Phone home: one dot per official account. Red is the only state that needs Luke.
     A watch that is only missing numbers shows as a gap, so "not enough data" is not a warning. */
  function accountHealthHome(report) {
    report = report || {};
    var accounts = report.accounts || [];
    var dots = accounts.map(function (a) {
      var state = a.state === "watch" && a.known === false ? "gap" : (a.state || "gap");
      return { id: a.id || "", label: a.label || "", state: state, owner: a.owner || "" };
    });
    var needs = accounts.filter(function (a) { return a && a.state === "red"; }).map(function (a) {
      return { id: a.id || "", title: (a.label || "Account") + " needs a look", line: a.headline || "", next: a.next || "", href: "#today" };
    });
    var c = report.connection, connection = null;
    if (c && c.state && c.state !== "ok" && c.state !== "gap") {
      connection = { state: c.state, title: "HQ connection", line: c.text || "" };
      if (c.state === "down") needs.push({ id: "connection", title: "HQ connection", line: c.text || "", next: "Check Account Status and record what that page says. This is the connection, not the account.", href: "#today" });
    }
    return { dots: dots, needs: needs, connection: connection };
  }

  /* Phone Needs you: the mailbox sign-in, and a RouteNote rejection that needs Luke. */
  function phoneWatchers(board) {
    board = board || {};
    var out = [], mail = board.mail;
    /* no "not connected" card (18 Nov 2026, Luke: RouteNote's emails are forwarded to his own inbox, so the section was
       noise); a RouteNote rejection that reached the desk still shows */
    void mail;
    ((board.waiting && board.waiting.luke) || []).forEach(function (m) {
      if (!m || m.ask !== "routenote" || m.resolved) return;
      out.push({ kind: "routenote", title: "RouteNote needs you", line: m.text || "", href: m.id ? "#messages/" + m.id : "#songs", id: m.id || "" });
    });
    ((board.disputes && board.disputes.items) || []).forEach(function (c) {
      if (!c || testPlatform(c) || (c.status !== "waiting on Luke" && c.status !== "solved - confirm")) return;
      var bit = proposalBit(c.proposal);
      out.push({ kind: "dispute", title: c.status === "solved - confirm" ? (c.owner || "A bot") + " needs you to confirm" : (c.owner || "A bot") + " needs your decision", line: (c.song || "A song") + " · " + (c.platform || "A case") + (bit ? " · " + bit : ""), href: c.id ? "#songs/" + c.id : "#songs", id: c.id || "" });
    });
    return out;
  }

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function testPlatform(c) { return String((c && c.platform) || "").trim().toUpperCase() === "TEST"; }
  function shown(s) {
    return String(s == null ? "" : s).replace(/\[\s*secure value:[^\]]*\]/gi, " ").replace(/\s+/g, " ").trim();
  }
  function proposalBit(text) {
    var p = shown(text);
    if (!p) return "";
    return p.length > 80 ? p.slice(0, 80).trim() + "…" : p;
  }
  function isoDay(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")); }
  function daySpan(a, b) {
    if (!isoDay(a) || !isoDay(b)) return null;
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  }
  var CASE_STEPS = ["opened", "submitted", "waiting on them", "response received", "solved"];
  /* the furthest step the status and the timeline support */
  function caseProgress(c) {
    var status = (c && c.status) || "open";
    var timeline = ((c && c.timeline) || []).map(function (e) { return ((e && e.text) || "") + " " + ((e && e.by) || ""); }).join("\n").toLowerCase();
    var step = "opened";
    if (/submit/.test(timeline) || status !== "open") step = "submitted";
    if (status === "waiting on them" || /waiting on them/.test(timeline)) step = "waiting on them";
    if (status === "waiting on Luke" || status === "waiting on bot" || status === "solved - confirm" || /response received|they replied|they wrote|they said/.test(timeline)) step = "response received";
    if (status === "solved - confirm" || status === "resolved") step = "solved";
    return { step: step, steps: CASE_STEPS.slice(), index: CASE_STEPS.indexOf(step) };
  }
  /* red urgent, yellow in progress, green waiting for Luke's confirm, blank when closed or TEST */
  function caseColour(c, today, releaseDate) {
    if (!c || c.status === "resolved" || c.status === "ignored" || testPlatform(c)) return "";
    var overdue = isoDay(c.nextCheck) && isoDay(today) && c.nextCheck < today;
    var soon = false;
    if (isoDay(releaseDate) && isoDay(today)) {
      var n = daySpan(today, releaseDate);
      soon = n != null && n >= 0 && n <= 7;
    }
    if (c.status === "waiting on Luke" || overdue || soon) return "red";
    if (c.status === "solved - confirm") return "green";
    if (c.status === "open" || c.status === "waiting on them" || c.status === "waiting on bot") return "yellow";
    return "";
  }
  function toneRank(t) { return t === "red" ? 3 : t === "yellow" ? 2 : t === "green" ? 1 : 0; }
  function worstTone(list) {
    var best = "";
    (list || []).forEach(function (t) { if (toneRank(t) > toneRank(best)) best = t; });
    return best;
  }
  /* song cards and Upcoming cards: the worst open case, plus a blocked release or a failing preflight */
  function songMark(disputes, title, today, releases) {
    var rel = (releases || []).filter(function (r) { return r && titleKey(r.title) === titleKey(title) && r.status !== "cancelled"; })[0];
    var date = (rel && rel.date) || "";
    var cases = ((disputes && disputes.items) || []).filter(function (c) {
      return c && titleKey(c.song) === titleKey(title) && c.status !== "resolved" && c.status !== "ignored" && !testPlatform(c);
    });
    var tones = cases.map(function (c) { return caseColour(c, today, date); });
    var delay = "";
    if (rel && rel.counts && rel.counts.blocked) delay = "red";
    else if (rel && rel.preflight && rel.preflight.length) delay = "red";
    else if (rel && ((rel.counts && rel.counts.late) || rel.late)) delay = "yellow";
    var tone = worstTone(tones.concat([delay]));
    var badge = "";
    if (cases.length) {
      var lead = cases.slice().sort(function (a, b) { return toneRank(caseColour(b, today, date)) - toneRank(caseColour(a, today, date)); })[0];
      badge = cases.length + " dispute" + (cases.length === 1 ? "" : "s") + " · " + caseWaitWords(lead, true);
    } else if (delay === "red" && rel && rel.counts && rel.counts.blocked) badge = "Release blocked";
    else if (delay === "red") badge = "Check before it goes to the stores";
    else if (delay === "yellow") badge = "A step is late";
    return { tone: tone, badge: badge };
  }
  function progressHtml(c) {
    var p = caseProgress(c);
    /* 28 Nov 2026 (HQ motion): the line knows its stage (--stage of --stages), so the highlight can slide to it
       (hq.html, MOTION B: each stage has its own column and the highlight sits over the current one) */
    return '<ol class="csteps" aria-label="Case progress" style="--stage:' + Math.max(0, p.index) + ";--stages:" + p.steps.length + '">' + p.steps.map(function (s, i) {
      var cls = i < p.index ? "done" : i === p.index ? "on" : "";
      return '<li class="' + cls + '"' + (i === p.index ? ' aria-current="step"' : "") + ">" + escHtml(s) + "</li>";
    }).join("") + "</ol>";
  }
  /* 23 Nov 2026 (Luke: "kind of unclear what the issue is"; "waiting on bot: can it say what the bot is waiting
     for"; "say what exactly was resolved"). The case in plain words: the issue, who has the next move and
     what it is, and once closed, how it ended. Lines the desk writes by itself ("Status: …", "Opened. …")
     are not the story, so they are skipped when the bot has not written the issue or the outcome. */
  var AUTO_CASE_LINE = /^(opened\b|status:|waiting on |not waiting|next check|recommendation updated|proposal updated|song: |issue: |outcome: |luke (confirmed|ignored|wrote))/i;
  /* newest first, by the day the line is about (a replaced timeline may come oldest first) */
  function caseStory(c) {
    var key = function (e) { return String((e && (e.date || e.at)) || ""); };
    return ((c && c.timeline) || []).filter(function (e) { var t = shown(e && e.text); return t && !AUTO_CASE_LINE.test(t); })
      .map(function (e, i) { return { e: e, i: i }; }).sort(function (a, b) { return key(b.e) < key(a.e) ? -1 : key(b.e) > key(a.e) ? 1 : a.i - b.i; })
      .map(function (x) { return x.e; });
  }
  function caseIssue(c) {
    if (shown(c && c.issue)) return shown(c.issue);
    var lines = caseStory(c).filter(function (e) { return !/^luke$/i.test(shown(e.by)); });
    return lines.length ? shown(lines[lines.length - 1].text) : ""; /* the oldest line says what started it */
  }
  function caseOutcome(c) {
    if (shown(c && c.outcome)) return shown(c.outcome);
    if (c && c.status === "ignored") return "You chose to ignore it" + (shown(c.decision && c.decision.text) ? ": " + cutWords(shown(c.decision.text), 120) : "");
    var lines = caseStory(c).filter(function (e) { return !/^luke$/i.test(shown(e.by)); });
    if (lines.length) return shown(lines[0].text);
    return c && c.decision && c.decision.choice === "confirm" ? "You confirmed it was solved" : "Closed";
  }
  function cutWords(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; }
  function caseDay(at) { at = String(at || ""); return isoDay(at) ? day(at) : /^\d{4}-\d{2}-\d{2}T/.test(at) ? day(spStampOf(at).slice(0, 10)) : ""; }
  /* who has the next move and what it is. short: for the song card's one line */
  function caseWaitWords(c, short) {
    var owner = shown(c.owner) || "The bot", raw = shown(c.waitingOn || "").replace(/\s+since\b.*$/i, "").trim();
    var other = raw && raw.toLowerCase() !== owner.toLowerCase() && !/^(a )?human$|^luke$|^you$/i.test(raw) ? raw : "";
    var dec = c.decision && c.decision.at ? c.decision : null, on = dec ? caseDay(dec.at) : "";
    if (c.status === "waiting on Luke") return short ? "needs your decision" : "Needs your decision";
    if (c.status === "solved - confirm") return short ? "solved: confirm it" : "Solved: confirm it and the case closes";
    if (c.status === "waiting on them") return (short ? "waiting for " : "Waiting for ") + (other || shown(c.platform) || "them") + " to answer";
    if (c.status === "waiting on bot") {
      if (dec && dec.choice === "confirm") return owner + (short ? " is sending what you confirmed" : " has to send what you confirmed" + (on ? " on " + on : ""));
      if (dec && dec.choice === "respond") return owner + (short ? " is acting on your reply" : " has to act on your reply" + (on ? " of " + on : "") + (shown(dec.text) ? ": “" + cutWords(shown(dec.text), 90) + "”" : ""));
      return other ? owner + " is waiting for " + other : owner + " is on the next step";
    }
    return other ? (short ? "waiting for " : "Waiting for ") + other : owner + " is working on it";
  }
  function disputeWait(c) {
    if (!c || c.status === "resolved" || c.status === "ignored") return "";
    return caseWaitWords(c) + (c.nextCheck ? ". Next check " + day(c.nextCheck) : "");
  }
  function proposalHtml(text) {
    var lines = String(text || "").split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var fields = {};
    var cur = "";
    lines.forEach(function (line) {
      var m = /^(To|CC|Subject|Body):\s*(.*)$/i.exec(line);
      if (m) { cur = m[1].toLowerCase(); fields[cur] = m[2]; }
      else if (cur) fields[cur] = fields[cur] ? fields[cur] + "\n" + line : line;
    });
    if (fields.to || fields.subject || fields.body) {
      return ["to", "cc", "subject", "body"].filter(function (k) { return fields[k]; }).map(function (k) {
        return "<p><b>" + k.toUpperCase() + "</b> " + escHtml(fields[k]).replace(/\n/g, "<br>") + "</p>";
      }).join("");
    }
    return "<p>" + escHtml(String(text || "")).replace(/\n/g, "<br>") + "</p>";
  }
  function disputeCard(c, compact, o) {
    if (!c || testPlatform(c)) return "";
    o = o || {};
    var rel = (o.releases || []).filter(function (r) { return r && titleKey(r.title) === titleKey(c.song) && r.status !== "cancelled"; })[0];
    var wait = disputeWait(c);
    var tone = caseColour(c, o.today, rel && rel.date);
    var songHref = c.songKey ? "#songs/" + escHtml(c.songKey) : "#songs";
    var head = '<p class="d"><a href="' + songHref + '"><b>' + escHtml(shown(c.song) || "A song") + "</b></a> · " + escHtml(shown(c.platform)) + " · " + escHtml(shown(c.type)) + "</p>";
    var issue = caseIssue(c);
    head += '<p class="d dissue"><span class="lbl">The issue</span><br>' + escHtml(issue || "Not written yet") + "</p>";
    if (wait) head += '<p class="d dwait"><b>' + escHtml(wait) + "</b></p>";
    head += '<p class="d dmeta">Opened ' + escHtml(day(c.opened) || "not reported") + (shown(c.owner) ? " · " + escHtml(shown(c.owner)) + " runs it" : "") + "</p>";
    if (compact) return '<div class="d">' + head + (c.id ? '<p><a href="#songs/' + escHtml(c.id) + '">Open the case</a></p>' : "") + "</div>";
    var rec = shown(c.recommendation);
    var recLine = rec ? String(rec).split(/\n/)[0].replace(/\s+/g, " ").trim() : "";
    var h = '<article class="tile dcase' + (tone ? " tone-" + tone : "") + '" id="song-' + escHtml(c.id || "") + '" data-case="' + escHtml(c.id || "") + '">' + progressHtml(c) + head;
    if (recLine) h += '<p class="d"><span class="lbl">Recommendation</span><br>' + escHtml(recLine) + "</p>";
    var more = "";
    if (rec && rec !== recLine) more += '<p class="d">' + escHtml(rec).replace(/\n/g, "<br>") + "</p>";
    if (shown(c.proposal)) more += '<div class="d"><span class="lbl">Proposed response</span>' + proposalHtml(String(c.proposal || "")) + "</div>";
    if (c.decision && c.decision.at) more += '<p class="d"><span class="lbl">Your decision</span><br>' + escHtml(shown(c.decision.choice)) + (shown(c.decision.text) ? " · " + escHtml(shown(c.decision.text)) : "") + " · " + escHtml(c.decision.when || day(c.decision.at)) + "</p>";
    var lines = c.timeline || [];
    if (lines.length) {
      more += '<ul class="d">' + lines.slice(0, 12).map(function (e) {
        var when = e.date ? day(e.date) : day(e.at);
        return "<li>" + escHtml(when) + " · " + escHtml(shown(e.by)) + " · " + escHtml(shown(e.text)) + "</li>";
      }).join("") + "</ul>";
    }
    if (more) h += '<details class="dcase-more"><summary>The full note</summary>' + more + "</details>";
    if ((c.status === "waiting on Luke" || c.status === "solved - confirm") && c.id) {
      h += '<div class="row"><button type="button" class="sendbtn" data-case-do="confirm" data-case="' + escHtml(c.id) + '">Confirm</button>';
      h += '<button type="button" class="linkbtn" data-case-do="ignore" data-case="' + escHtml(c.id) + '">Ignore</button>';
      h += '<button type="button" class="linkbtn" data-case-do="respond" data-case="' + escHtml(c.id) + '">Reply</button></div>';
      h += '<div class="dcase-reply" data-case-reply="' + escHtml(c.id) + '" hidden><textarea data-case-text="' + escHtml(c.id) + '" placeholder="Your response, or what the bot should do"></textarea>';
      h += '<button type="button" class="sendbtn" data-case-do="send" data-case="' + escHtml(c.id) + '">Send</button></div>';
      h += '<p class="d" data-case-msg="' + escHtml(c.id) + '" role="status"></p>';
    }
    return h + "</article>";
  }
  /* All cases, or one song's panel (compact: a short card that links to the full one). */
  function disputeHtml(cases, o) {
    o = o || {};
    var seenCase = {};
    var list = (Array.isArray(cases) ? cases : ((cases && cases.items) || [])).filter(function (c) {
      if (!c || testPlatform(c)) return false;
      if (o.song && titleKey(c.song) !== titleKey(o.song)) return false;
      if (!o.showResolved && (c.status === "resolved" || c.status === "ignored")) return false;
      var id = c.id || (titleKey(c.song) + "|" + c.platform + "|" + c.type);
      if (seenCase[id]) return false;
      seenCase[id] = 1;
      return true;
    });
    var resolved = o.showResolved ? [] : (Array.isArray(cases) ? cases : ((cases && cases.items) || [])).filter(function (c) {
      return c && !testPlatform(c) && (c.status === "resolved" || c.status === "ignored");
    });
    if (o.compact) {
      if (!list.length) return "";
      return '<details class="fold" open><summary>' + (list.length === 1 ? "Dispute" : list.length + " disputes") + "</summary>" + list.map(function (c) { return disputeCard(c, true, o); }).join("") + "</details>";
    }
    var h = '<h3 class="sth">Disputes</h3><p class="sub">Bots run the case. You decide.</p>';
    if (!list.length && !resolved.length) return h + '<p class="empty">No cases yet.</p>';
    /* 23 Nov 2026: what each one was about and how it ended, not just "resolved" */
    var done = resolved.length ? '<details class="fold"><summary>' + resolved.length + " resolved</summary>" + resolved.map(function (c) {
      var when = caseDay(c.closedAt) || caseDay(c.timeline && c.timeline[0] && (c.timeline[0].date || c.timeline[0].at));
      var issue = caseIssue(c);
      return '<div class="dres"><p class="d"><b>' + escHtml(shown(c.song) || "A song") + "</b> · " + escHtml(shown(c.platform)) + " · " + escHtml((c.status === "ignored" ? "Ignored" : "Solved") + (when ? " " + when : "")) + "</p>" +
        (issue ? '<p class="d"><span class="lbl">The issue</span><br>' + escHtml(issue) + "</p>" : "") +
        '<p class="d"><span class="lbl">How it ended</span><br>' + escHtml(caseOutcome(c)) + "</p></div>";
    }).join("") + "</details>" : "";
    return h + list.map(function (c) { return disputeCard(c, false, o); }).join("") + done;
  }
  function teamDots(workers) {
    return (workers || []).map(function (w) {
      var tone = w.state === "blocked" || w.state === "late" ? "bad" : (w.state === "done" || w.state === "idle" || w.state === "paused") ? "grey" : "on";
      return { name: w.name, slug: slug(w.name), tone: tone, label: workerLabel(w.state) };
    });
  }
  function plusDays(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  /* the next 7 days: release days, the home-card switch, and Monday's ad check. */
  function weekAhead(o) {
    o = o || {};
    var today = o.today;
    if (!isDay(today)) return [];
    var end = plusDays(today, 7), items = [];
    (o.releases || []).forEach(function (r) {
      if (r && isDay(r.date) && r.date >= today && r.date < end && r.status !== "cancelled")
        items.push({ date: r.date, kind: "release", title: (r.title || "Song") + " comes out", href: "#songs/" + (r.id || ""), id: r.id || "" });
    });
    var card = o.homeCard || {}, now = card.now || {}, due = card.due || {};
    if (due.title && now.slug && due.slug && now.slug !== due.slug && isDay(now.date)) {
      var switchDay = plusDays(now.date, 7);
      if (isDay(due.date) && due.date > today && due.date < switchDay) switchDay = due.date;
      if (isDay(switchDay) && switchDay >= today && switchDay < end)
        items.push({ date: switchDay, kind: "card", title: "Home card switches to " + due.title, href: "#songs", id: due.slug || "" });
    }
    for (var i = 0; i < 7; i++) { var d = plusDays(today, i); if (new Date(d + "T12:00:00Z").getUTCDay() === 1) items.push({ date: d, kind: "ads", title: "Ad check", href: "#pages/adsongs", id: "" }); }
    var kindOrder = { release: 0, card: 1, ads: 2 };
    items.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var ka = kindOrder[a.kind], kb = kindOrder[b.kind];
      return (ka == null ? 9 : ka) - (kb == null ? 9 : kb);
    });
    return items;
  }
  /* v18 (21 Nov 2026, Forge): the server's S.dropAccountId and S.plainWords, for the page. An ads id goes
     with the words and brackets that held it ("signed out at )" / "signed out ()" never again). */
  function dropAccountId(text) {
    var t = String(text == null ? "" : text);
    if (!/\d{3}-\d{3}-\d{4}/.test(t)) return t;
    t = t.replace(/\s*\(\s*(?:(?:google ads|ads|customer|account|acct|id|no\.?|number|#)\s*)*:?\s*\d{3}-\d{3}-\d{4}\s*\)/gi, "");
    t = t.replace(/\s*(?:\b(?:at|for|on|of|customer|account|acct|id|no\.?|number)\b\s*|#\s*)*:?\s*\b\d{3}-\d{3}-\d{4}\b/gi, "");
    t = t.replace(/\(\s*\)|\[\s*\]/g, "");
    var depth = 0, out = "";
    for (var i = 0; i < t.length; i++) { var ch = t[i]; if (ch === "(") depth++; else if (ch === ")") { if (!depth) continue; depth--; } out += ch; }
    return out.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:)])/g, "$1").replace(/\(\s+/g, "(").trim();
  }
  function plainWords(text) {
    return String(text == null ? "" : text)
      .replace(/\s*\(\s*(?:see\s+)?runbook\s+[A-Z0-9]\b\s*\)/gi, "")
      .replace(/,?\s*(?:as in |per |see )?runbook\s+[A-Z0-9]\b/gi, "")
      .replace(/meta too until the meta-api-feed brief says live/gi, "HQ records Meta itself")
      .replace(/\bthe meta-api-feed brief\b/gi, "the Meta feed plan").replace(/\bmeta-api-feed brief\b/gi, "Meta feed plan")
      .replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;])/g, "$1");
  }
  /* quiet mode: one line per bot, the latest, with the older lines behind it */
  function screenText(text, max) {
    max = max || 280;
    if (/site analytics/i.test(String(text || "")) && /netlify|viewer|webmaster|needs access/i.test(String(text || ""))) return "Webmaster needs Netlify Viewer access (site analytics)";
    var drop = /\b(my_day|post_update|send_message|read_messages|release_step|release_pack|log_growth|read_growth|record_spend|licence_queue|content_ideas|spotify_upcoming|team_board|luke_short_briefing|needs_you|song_pl|tools_seen|list_version|tools_version|reconnect needed)\b/i;
    var seen = {}, out = [];
    String(text || "").split(/\n+/).forEach(function (line) {
      var t = line.replace(/\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?\b/g, " ").replace(/\b(20\d{2}-\d{2}-\d{2})\b/g, function (d) { return day(d) || d; });
      t = plainWords(dropAccountId(t)).replace(/\b([01]?\d|2[0-3]):[0-5]\d\b(?!\s*SP\b)/g, "$& SP").replace(/\bT-\d+\b/g, " ").replace(/\bso I can do\s+(?=\()/gi, "").replace(drop, " ").replace(/\s+/g, " ").replace(/\s+([,.;])/g, "$1").trim();
      if (!t || seen[t.toLowerCase()]) return;
      seen[t.toLowerCase()] = 1;
      out.push(t);
    });
    var s = out.join(" ");
    if (/revolut|paypal|wise|payment/i.test(s)) max = Math.min(max, 180);
    if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, "") + "…";
    return s;
  }
  function pitchSentence(slots) {
    var bits = [];
    (slots || []).forEach(function (s) {
      var block = pitchBlock([s])[0];
      if (!block) return;
      if (block.sentence) bits.push(block.sentence);
      if (block.skipped) bits.push(block.skipped);
    });
    return bits.join(" ").replace(/\s+/g, " ").trim();
  }
  function quietFeed(feed) {
    var order = [], by = {};
    (feed || []).forEach(function (u) {
      if (!u || !u.bot) return;
      if (!by[u.bot]) { by[u.bot] = []; order.push(u.bot); }
      by[u.bot].push(u);
    });
    return order.map(function (b) { return { bot: b, latest: by[b][0], older: by[b].slice(1) }; });
  }
  var STRIP = ["TikTok", "Instagram", "YouTube", "Spotify"];
  function followerStrip(growth) {
    return STRIP.map(function (name) {
      var g = (growth || []).filter(function (x) { return String(x.platform || "").toLowerCase() === name.toLowerCase(); })[0];
      if (!g || g.followers == null || !isFinite(Number(g.followers))) return { platform: name, followers: null, day: null, series: [], reported: false };
      return { platform: name, followers: Number(g.followers), day: g.day == null || !isFinite(Number(g.day)) ? null : Number(g.day), series: Array.isArray(g.series) ? g.series : [], reported: true };
    });
  }
  /* Monday's pick and the runner-up, from the ranking the page already has. Yes/No exist only when a
     decision is actually waiting, and they are that message's own options. */
  function mondayPick(ranking, decision, songs) {
    var ranked = (ranking && ranking.ranked) || [];
    if (!ranked.length) return null;
    var one = function (r) {
      if (!r) return null;
      var parts = rankParts(r), song = "", cover = "";
      /* the song Steve or Forge linked to the post wins over a title found in the caption */
      var linked = String(r.song || "").toLowerCase();
      (songs || []).some(function (s) {
        if (s && s.title && ((linked && String(s.title).toLowerCase() === linked) || String(r.caption || "").toLowerCase().indexOf(String(s.title).toLowerCase()) >= 0)) { song = s.title; cover = s.cover || ""; return true; }
        return false;
      });
      if (!song && r.song) song = r.song;
      var thumb = /^https:\/\//.test(String(r.thumb || "")) ? String(r.thumb) : "";
      if (!song) song = String(r.caption || "").split("\n")[0].slice(0, 80) || "not reported";
      var cost = r.paid && r.paid.costPerEng != null && isFinite(Number(r.paid.costPerEng)) ? ((r.paid.currency ? r.paid.currency + " " : "") + Number(r.paid.costPerEng).toFixed(3)) : "not reported";
      return { song: song, cover: thumb || cover, fallback: thumb ? cover : "", rate: parts.rate, deep: parts.deep, cost: cost, link: r.link || "" };
    };
    var yes = "", no = "", id = "";
    if (decision && decision.id && (decision.options || []).length && !decision.resolved) {
      id = decision.id;
      var i = recommendedOption(decision);
      yes = i >= 0 ? decision.options[i] : decision.options[0];
      no = (decision.options || []).filter(function (o) { return o !== yes; })[0] || "";
    }
    return { pick: one(ranked[0]), runner: one(ranked[1]), decisionId: id, yes: yes, no: no };
  }


  /* ---------- Home (29 Nov 2026): what is a question, what is a notification, and the red number ----------
     Luke: "some things are not questions so they should appear as notifications, not as questions".
     The server tags every item of board.needs.items with group "question" | "note" (S.waitingOnLuke). A copy of
     the board kept on this device from before that has no group, so the SAME rule is here:
       question  a bot's message that needs a decision or a reply, a Yes/No card, a yes a bot waits on, a dispute,
                 a song in Spotify for Artists only he can name
       note      any message from HQ (the duty chase), a message that only asks him to do something, Nova's
                 "handle this", a task, a sign-in, access, an account that needs a look
     A fan item (an older copy) is on neither list: fans are off HQ. */
  function needGroup(x) {
    if (!x) return "";
    if (x.kind === "fan" || /^fan:/.test(String(x.key || ""))) return "";
    if (x.group === "question" || x.group === "note") return x.group;
    var k = String(x.kind || "");
    if (k === "message") return x.from === "HQ" || x.needs === "action" ? "note" : "question";
    if (k === "card" || k === "yes" || k === "dispute" || k === "spotify") return "question";
    if (k === "signin" || k === "access" || k === "account" || k === "handle" || k === "task") return "note";
    return x.needs === "decision" || x.needs === "reply" || x.type === "decision" ? "question" : "note";
  }
  /* -> { questions, notes }, each in the order the list came in (the server puts questions first) */
  function homeSplit(items) {
    var q = [], n = [];
    (items || []).forEach(function (x) { var g = needGroup(x); if (g === "question") q.push(x); else if (g === "note") n.push(x); });
    return { questions: q, notes: n };
  }
  /* a short print of a line of text: a cleared alert comes back when its words change */
  function notePrint(text) {
    var t = String(text == null ? "" : text), h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  /* 30 Nov 2026 (Luke: "why is there more notifications showing up on my phone even tho they don't show up on the
     computer"): the print of one of the page's own alerts leaves its numbers out. "Laura hasn't logged a number
     for 17 days" is the same alert at 18 days, and the cap line is the same alert when the spend moves, so a
     cleared one stays cleared on every device until its WORDS change or it goes away by itself. A print made
     before this (notePrint of the whole text) still counts while the text is exactly the same, and
     renewPrints swaps it for the new one. */
  function alertPrint(text) { return notePrint(String(text == null ? "" : text).replace(/\d[\d,.]*/g, "#")); }
  /* the page's own alerts (attention() above) as notifications, after the server's. Left out: "N messages are
     waiting on you" and the Spotify for Artists line (both are already on Home, from the server), a late or
     blocked duty whose bot HQ is already chasing in a server note, and what this device cleared (cleared =
     { key: print of the text it had }; a new text shows again). Each: { key: "x:" + the alert's key, local,
     print, tone: red | amber, title, href, where } */
  var HOME_SKIP = { msgs: 1, spotify: 1 };
  var HOME_PLACE = { "#team": "Team", "#releases": "Songs", "#upcoming": "Songs", "#songs": "Songs", "#pages": "Pages", "#profiles": "Profiles", "#health": "Data health" };
  function dutyOwner(a) { var m = /^(.+?)'s duty is /.exec(String((a && a.text) || "")); return m ? m[1] : ""; }
  function chasedByHQ(owner, serverNotes) {
    var o = String(owner || "").toLowerCase();
    if (!o) return false;
    return (serverNotes || []).some(function (x) {
      if (!x || x.from !== "HQ") return false;
      if (String(x.about || "").toLowerCase() === o) return true;
      return String(x.title || x.text || "").toLowerCase().indexOf(o + " ") === 0;
    });
  }
  function clientNotes(attention, serverNotes, cleared) {
    var gone = cleared && typeof cleared === "object" ? cleared : {}, out = [];
    (attention || []).forEach(function (a) {
      if (!a || !a.key || !a.text || HOME_SKIP[a.key]) return;
      if (/^duty(late)?:/.test(a.key) && chasedByHQ(dutyOwner(a), serverNotes)) return;
      var key = "x:" + a.key, print = alertPrint(a.text);
      if (gone[key] === print || gone[key] === notePrint(a.text)) return;
      var href = String(a.href || "");
      out.push({ key: key, local: true, print: print, tone: a.tone === "amber" || /^quiet:/.test(a.key) || a.key === "mismatch" ? "amber" : "red",
        title: a.text, href: href, where: HOME_PLACE["#" + href.replace(/^#/, "").split("/")[0]] || "" });
    });
    return out;
  }
  /* 30 Nov 2026 (Luke: "if i delete notifications on my mac or on my phone it should sync across all devices").
     A ✕ on one of the page's own alerts is kept on this device (local, at once, offline too) AND on the desk
     (server = board.needs.cleared, { "x:<key>": print }), so it is off Home on every device.
     clearedFor -> the map clientNotes takes: an alert raised now is cleared when its print is the one kept here
     OR the one the desk holds. */
  function plainMap(m) { return m && typeof m === "object" && !Array.isArray(m) ? m : {}; }
  function alertPrints(attention, whole) {
    var now = {};
    (attention || []).forEach(function (a) { if (a && a.key && a.text) now["x:" + a.key] = whole ? notePrint(a.text) : alertPrint(a.text); });
    return now;
  }
  function clearedFor(attention, local, server) {
    var here = plainMap(local), desk = plainMap(server), now = alertPrints(attention), old = alertPrints(attention, true), out = {};
    Object.keys(now).forEach(function (k) {
      var ok = function (p) { return typeof p === "string" && (p === now[k] || p === old[k]); };
      if (ok(here[k]) || ok(desk[k])) out[k] = now[k];
    });
    return out;
  }
  /* a clear kept on this device with a print made before 30 Nov (the whole text) gets the new print, while the
     alert still reads exactly the same: true when the map changed (the page saves it) */
  function renewPrints(attention, local) {
    if (!local || typeof local !== "object" || Array.isArray(local)) return false;
    var now = alertPrints(attention), old = alertPrints(attention, true), changed = false;
    Object.keys(now).forEach(function (k) { if (local[k] === old[k] && old[k] !== now[k]) { local[k] = now[k]; changed = true; } });
    return changed;
  }
  /* What this device does about its own clears, given what the desk holds. o: { attention, local, sent, server,
     held, fresh }. sent = the clears of this device the desk is known to have held; held = the ones posted since
     the board on screen was asked for (it cannot show them yet); fresh = that board came from the network in
     this visit (a kept copy proves nothing about what the desk dropped).
       push  a clear the desk never had and whose alert still reads the same: post it (this is how the clears a
             device made before the sync, or while offline, reach the others)
       drop  a clear the desk held and no longer does (the alert went away by itself and another device said so,
             or its 30 days ran out): forgotten here too, so the alert shows again everywhere
       sent  the new "the desk has held these" map */
  function clearPlan(o) {
    o = o || {};
    var local = plainMap(o.local), sent = plainMap(o.sent), server = plainMap(o.server), held = plainMap(o.held), now = alertPrints(o.attention);
    var out = { push: [], drop: [], sent: {} };
    Object.keys(local).forEach(function (k) {
      var p = local[k];
      if (typeof p !== "string" || k.indexOf("x:") !== 0) return;
      if (server[k] === p || held[k] === p) { out.sent[k] = p; return; }
      if (sent[k] === p) { if (o.fresh) out.drop.push(k); else out.sent[k] = p; return; }
      if (now[k] === p) out.push.push({ key: k, print: p });
    });
    /* 30 Nov 2026: a clear the desk holds with a print made before numbers stopped counting is posted again with
       the new print while the alert still reads exactly the same, so it stays cleared when the number moves */
    var old = alertPrints(o.attention, true);
    Object.keys(server).forEach(function (k) {
      if (k in local || !(k in now) || server[k] !== old[k] || old[k] === now[k] || held[k] === now[k]) return;
      out.push.push({ key: k, print: now[k] });
    });
    return out;
  }
  /* the desk's clears whose alert is no longer raised at all: [{ key, print }], for the page to tell the desk to
     forget (only when every answer is fresh; js/hq-phone.js) */
  function clearGone(attention, server) {
    var desk = plainMap(server), now = alertPrints(attention), out = [];
    Object.keys(desk).forEach(function (k) { if (k.indexOf("x:") === 0 && typeof desk[k] === "string" && !(k in now)) out.push({ key: k, print: desk[k] }); });
    return out;
  }
  /* the red number on the Home tab and the app badge: every row Home shows (questions + notifications, after
     the clears). 0 = no pill. */
  function homeCount(items, attention, cleared) {
    var s = homeSplit(items);
    return s.questions.length + s.notes.length + clientNotes(attention, s.notes, cleared).length;
  }

  /* ---------- The suite (15 Dec 2026) ----------
     Rules for the owner's "now and next", a phone's causes and recovery steps, what to make next and what performed.
     Each reads answers the page already holds (GET farm/overview, GET posts, GET scores) and returns plain facts:
     the page only words and draws them. A number that is not known stays null, never 0. */
  var SUITE = { LATE_MS: 45 * 60000, FAIL_DAYS: 3, VERIFY_DAYS: 7, MATCH_HOURS: 24, MIN_SAMPLE: 3, MIN_DECISIONS: 5, COVER_DAYS: 7, CHECK_STALE_H: 36, LOG_HOURS: 48 };
  function suPl(r) { return (r && r.platform) || String((r && r.account) || "").split(":")[0]; }
  function suIsPost(r) { return !!r && (r.kind === "post" || r.kind === "story"); }
  function suOpen(r) { return r.status === "scheduled" || r.status === "needs_caption"; }
  function suMedian(list) {
    var a = list.slice().sort(function (x, y) { return x - y; }), n = a.length;
    return !n ? null : n % 2 ? a[(n - 1) / 2] : Math.round((a[n / 2 - 1] + a[n / 2]) / 2);
  }
  /* "5 min", "3 h", "2 days": how old a report is */
  function suiteAge(ms) {
    var m = Math.max(0, Math.floor(Number(ms) / 60000));
    return m < 1 ? "under a minute" : m < 60 ? m + " min" : m < 2880 ? Math.floor(m / 60) + " h" : Math.floor(m / 1440) + " days";
  }
  /* Now and next. A booked post whose time has passed is "late" only while the farm is reporting; with no fresh
     report it is "unconfirmed": nothing says it failed. "failed" is what the phone reported as failed; "verify" is a
     post the phone could not see or could not tell. o = { now, max, mac: { online, at } } */
  function suiteNow(f, o) {
    o = o || {};
    if (!f || f.error) return null;
    var now = Number(o.now || f.now) || Date.now(), rows = f.schedule || [], max = o.max || 5, day = 86400000;
    var farm = f.online ? "fresh" : f.lastSync ? "stale" : "never";
    var pick = function (r) { return { id: r.id || "", account: r.account || "", platform: suPl(r), kind: r.kind, at: r.at || 0, day: r.day || "", edit: r.edit || "", status: r.status, note: r.note || "", caption: r.status === "needs_caption" ? "needed" : "ready" }; };
    var byAt = function (a, b) { return (a.at || 0) - (b.at || 0); };
    var posts = rows.filter(suIsPost);
    var running = rows.filter(function (r) { return r.status === "in_progress"; }).sort(byAt).map(pick);
    var coming = posts.filter(function (r) { return suOpen(r) && (r.at || 0) >= now - SUITE.LATE_MS; }).sort(byAt);
    var overdue = posts.filter(function (r) { return suOpen(r) && r.at && r.at < now - SUITE.LATE_MS; }).sort(byAt).map(pick);
    var recent = function (r, d) { return (r.at || r.postedAt || 0) > now - d * day; };
    var failed = posts.filter(function (r) { return r.status === "failed" && r.verified !== "unknown" && recent(r, SUITE.FAIL_DAYS); }).map(pick);
    var verify = posts.filter(function (r) { return (r.status === "not_visible" || (r.status === "failed" && r.verified === "unknown")) && recent(r, SUITE.VERIFY_DAYS); }).map(pick);
    var pending = posts.filter(function (r) { return r.kind === "post" && r.status === "posted" && r.postedAt && r.postedAt < now - SUITE.MATCH_HOURS * 3600000 && r.postedAt > now - SUITE.VERIFY_DAYS * day; }).map(pick);
    var phones = (f.phones || []).map(function (p) { return { udid: p.udid || "", name: p.name || p.model || "iPhone", online: !!p.online }; });
    var mac = o.mac ? { state: o.mac.online ? "fresh" : o.mac.at ? "stale" : "never", at: o.mac.at || 0 } : null;
    var late = farm === "fresh" ? overdue : [], unconfirmed = farm === "fresh" ? [] : overdue;
    var off = phones.filter(function (p) { return !p.online; }).length;
    var tone = failed.length ? "bad" : verify.length || late.length || unconfirmed.length || farm !== "fresh" || off || (mac && mac.state !== "fresh") ? "warn" : "ok";
    return { now: now, tone: tone, farm: { state: farm, at: f.lastSync || 0, age: f.lastSync ? suiteAge(now - f.lastSync) : "" }, mac: mac ? { state: mac.state, at: mac.at, age: mac.at ? suiteAge(now - mac.at) : "" } : null,
      phones: phones, phonesOff: off, running: running, next: coming.slice(0, max).map(pick), more: Math.max(0, coming.length - max),
      failed: failed, verify: verify, late: late, unconfirmed: unconfirmed, pending: pending };
  }
  /* the one sentence over the card */
  function suiteNowHead(v) {
    if (!v) return "";
    var n = function (k, one, many) { return k + " " + (k === 1 ? one : many); };
    if (v.failed.length) return n(v.failed.length, "post failed", "posts failed") + (v.verify.length ? " · " + v.verify.length + " to verify" : "");
    if (v.verify.length) return n(v.verify.length, "post to verify", "posts to verify") + ": the phone could not confirm " + (v.verify.length === 1 ? "it" : "them");
    if (v.farm.state === "never") return "The farm has not reported yet";
    if (v.farm.state === "stale") return "No farm report for " + v.farm.age + (v.unconfirmed.length ? ": " + n(v.unconfirmed.length, "booked post is", "booked posts are") + " unconfirmed, not failed" : "");
    if (v.late.length) return n(v.late.length, "post is", "posts are") + " past " + (v.late.length === 1 ? "its" : "their") + " time and not started";
    if (v.phonesOff) return n(v.phonesOff, "phone is", "phones are") + " offline";
    if (v.running.length) return n(v.running.length, "task", "tasks") + " running now";
    return v.next.length ? "On schedule" : "Nothing is booked";
  }

  /* A phone: what is wrong, why, and what clears it, in the order to try. who = "you" (hands needed) or "phone" (it
     recovers by itself). Then each account's last health check and the phone's latest runs. No command is sent. */
  var SU_ACC_FIX = {
    signed_out: function () { return ["Open the app on this phone and sign the account in again.", "Posting starts again by itself at the next check."]; },
    wrong_account: function (a) { return ["In the app on this phone, switch back to @" + (a.handle || "the right account") + ".", "Posting starts again by itself at the next check."]; },
    restricted: function (a) { return a.switches && a.switches.autoAppeal ? ["The phone appeals it by itself. Wait for the next health check.", "Nothing is posted while it is restricted."] : ["Appeal it in the app on this phone, or turn on Auto-appeal in the account's settings.", "Nothing is posted while it is restricted."]; },
    banned: function () { return ["Check the app on this phone.", "Appeal, or replace the account in Accounts."]; }
  };
  var SU_ACC_WORD = { signed_out: "is signed out", wrong_account: "is signed in to a different account", restricted: "is restricted", banned: "is banned" };
  function suitePhone(p, f, o) {
    o = o || {}; f = f || {}; p = p || {};
    var now = Number(o.now || f.now) || Date.now(), today = o.today || "";
    var ids = (p.accounts || []).concat((f.accounts || []).filter(function (a) { return p.udid && a.phone === p.udid; }).map(function (a) { return a.id; })).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    var accs = ids.map(function (id) { return (f.accounts || []).filter(function (a) { return a.id === id; })[0] || { id: id }; });
    var label = function (a) { return a.label || "@" + (a.handle || String(a.id).split(":").slice(1).join(":")); };
    var causes = [];
    if (!p.online) causes.push(f.online
      ? { key: "offline", tone: "bad", who: "you", what: "Not connected to the Mac mini. The Mac is reporting, so it is this phone or its cable.", steps: ["Unlock the phone and check its cable to the Mac mini.", "If the phone asks, tap Trust.", "It reconnects by itself. Nothing booked is cancelled while it is away."] }
      : { key: "farm", tone: "bad", who: "you", what: "Not connected, and the whole farm is quiet" + (f.lastSync ? " (last report " + suiteAge(now - f.lastSync) + " ago)" : "") + ". Start with the Mac mini.", steps: ["Check the Mac mini is on and online.", "The phones reconnect by themselves once it reports again."] });
    if (p.wifi) causes.push({ key: "wifi", tone: "warn", who: "you", what: "On Wi-Fi. The farm posts on mobile data only.", steps: ["Turn Wi-Fi off on this phone."] });
    if (p.battery != null && Number(p.battery) <= 20 && !p.charging) causes.push({ key: "battery", tone: "warn", who: "you", what: "Battery at " + Number(p.battery) + "% and not charging.", steps: ["Check the charger and the cable."] });
    accs.forEach(function (a) {
      if (!SU_ACC_FIX[a.status]) return;
      causes.push({ key: "account", account: a.id, tone: "bad", who: a.status === "restricted" && a.switches && a.switches.autoAppeal ? "phone" : "you", what: label(a) + " " + SU_ACC_WORD[a.status] + ". Its posts are paused.", steps: SU_ACC_FIX[a.status](a) });
    });
    var failedToday = (f.schedule || []).filter(function (r) { return ids.indexOf(r.account) >= 0 && (r.status === "failed" || r.status === "not_visible") && today && r.day === today; });
    if (failedToday.length) causes.push({ key: "runs", tone: "warn", who: "you", what: failedToday.length + (failedToday.length === 1 ? " run" : " runs") + " failed or could not be confirmed today.", steps: ["Open this phone's schedule to see each one.", "For a post, look at the profile before any retry: it may have gone out."] });
    (p.log || []).filter(function (r) { return r && r.tone === "bad" && r.at > now - SUITE.LOG_HOURS * 3600000; }).slice(0, 2).forEach(function (r) {
      causes.push({ key: "log", tone: "warn", who: "you", what: "Not fixed: " + r.what, steps: ["See the screen in the log below, then check the app on the phone."] });
    });
    var checks = accs.map(function (a) {
      var h = a.health || null, age = h && h.at ? now - h.at : null;
      return { account: a.id, label: label(a), platform: suPl(a), at: h ? h.at || 0 : 0, text: h ? h.text || "" : "", ok: !!h && h.status === "completed" && !SU_ACC_FIX[a.status],
        state: !h ? "none" : age != null && age > SUITE.CHECK_STALE_H * 3600000 ? "stale" : h.status === "completed" && !SU_ACC_FIX[a.status] ? "ok" : "bad", age: age != null ? suiteAge(age) : "" };
    });
    var runs = (f.activity || []).filter(function (x) { return ids.indexOf(x.account) >= 0; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).slice(0, o.runs || 5)
      .map(function (x) { return { id: x.id || "", at: x.at || 0, account: x.account, kind: x.kind || "", status: x.status || "", text: x.text || "" }; });
    /* o.skip: causes the card already states elsewhere (the Wi-Fi line, the log), so nothing is said twice */
    if (o.skip) causes = causes.filter(function (c) { return o.skip.indexOf(c.key) < 0; });
    return { ids: ids, causes: causes, checks: checks, runs: runs, hands: causes.filter(function (c) { return c.who === "you"; }).length };
  }
  /* a Mac check in plain words: why it reads this way and what clears it. s = the state word the panel already shows */
  function suiteCheckWhy(s, j, info) {
    j = j || {}; info = info || {};
    if (s === "paused") return "Paused by you. It runs again when you resume it. Posting and bookings are not affected.";
    if (s === "offline") return (info.at ? "The studio Mac has stopped reporting." : "The studio Mac has not reported yet.") + " Check it is on and online. This check resumes by itself; the phones post without it.";
    if (s === "queued") return "A check is queued for the Mac's next connection.";
    if (s === "waiting") return "No result yet. The first one arrives after the Mac's next run.";
    if (s === "stale") return "Overdue: a result was expected" + (j.minutes ? " every " + j.minutes + " min" : "") + ". The last one is old, so it is unconfirmed, not failed. Press Check again, or look at the Mac.";
    if (s === "review") return "The check finished and flagged something to look at.";
    if (s === "error") return "The check itself could not finish. That is a fault in the check, not proof that the work failed.";
    return "";
  }

  /* What to make next. banks = the Library's categories with their ready count; takers = one entry per niche that
     posts: { styles: [category ids], perDay: posts a day it needs (null = pace unknown) }; approvals = { id: {a, r} }
     from review. Cover = ready ÷ posts a day. Review history is used only from MIN_DECISIONS decisions. */
  function suiteMakeNext(o) {
    o = o || {};
    var takers = o.takers || [], appr = o.approvals || {}, target = o.coverDays || SUITE.COVER_DAYS;
    return (o.banks || []).filter(function (b) { return b && b.id !== "unsorted" && !b.retired; }).map(function (b) {
      var mine = takers.filter(function (t) { return (t.styles || []).indexOf(b.id) >= 0; });
      var known = mine.filter(function (t) { return t.perDay != null; });
      var perDay = known.length ? known.reduce(function (n, t) { return n + Number(t.perDay) / Math.max(1, (t.styles || []).length); }, 0) || null : null;
      var ready = Number(b.ready) || 0, cover = perDay ? Math.floor(ready / perDay) : null;
      var ap = appr[b.id], dec = ap ? (ap.a || 0) + (ap.r || 0) : 0;
      var need = perDay ? Math.max(0, Math.ceil(perDay * target - ready)) : b.low ? Math.max(1, (Number(b.threshold) || 0) - ready) : 0;
      var why = !mine.length ? "No account posts this category, so nothing is waiting for it." :
        perDay == null ? "Posting pace is not known yet." + (b.low ? " Under your low-stock line of " + b.threshold + "." : "") :
        cover < target ? ready + " ready covers " + cover + (cover === 1 ? " day" : " days") + " at " + (Math.round(perDay * 10) / 10) + " a day." : ready + " ready covers " + cover + " days.";
      return { id: b.id, name: b.name, ready: ready, takers: mine.length, perDay: perDay, cover: cover, low: !!b.low, need: mine.length ? need : 0,
        approval: dec >= SUITE.MIN_DECISIONS ? { rate: Math.round(100 * (ap.a || 0) / dec), n: dec } : null, decisions: dec, why: why,
        tone: !mine.length ? "idle" : cover != null && cover < 2 ? "bad" : (cover != null && cover < target) || b.low ? "warn" : "ok" };
    }).sort(function (x, y) {
      var rank = { bad: 0, warn: 1, ok: 2, idle: 3 };
      return rank[x.tone] - rank[y.tone] || (x.cover == null ? 1e9 : x.cover) - (y.cover == null ? 1e9 : y.cover) || String(x.name).localeCompare(String(y.name));
    });
  }
  /* review decisions per category: scores.styles keys are "style" or "style · variant"; groupOf maps a style to its category */
  function suiteApprovals(scores, groupOf) {
    var out = {};
    ((scores && scores.styles) || []).forEach(function (row) {
      var g = groupOf(String(row.key || "").split(" · ")[0]);
      if (!g) return;
      out[g] = out[g] || { a: 0, r: 0 };
      out[g].a += Number(row.approved) || 0; out[g].r += Number(row.rejected) || 0;
    });
    return out;
  }

  /* What performed. Only like-for-like observations: a post's views as read 24 hours after it went out (or 7 days),
     which the farm keeps once (measures). A generated edit's key is song__style__id, so song and category are known
     for it; an uploaded video's are not. The hook is not on a booking, so views are never compared by hook.
     o = { now, measure: "24h"|"72h"|"7d", hourOf(ms) -> 0..23, groupOf(style) -> category id } */
  var SU_BANDS = [[0, "Night · 00–06"], [6, "Morning · 06–12"], [12, "Afternoon · 12–18"], [18, "Evening · 18–24"]];
  function suitePerf(rows, o) {
    o = o || {};
    var now = Number(o.now) || Date.now(), key = ["7d","72h"].includes(o.measure) ? o.measure : "24h", wait = key === "7d" ? 192 : key === "72h" ? 96 : 48;
    var hourOf = o.hourOf || function (ms) { return new Date(ms).getUTCHours(); }, groupOf = o.groupOf || function () { return ""; };
    var posts = (rows || []).filter(function (r) { return r && r.kind === "post" && r.postedAt && (r.status === "posted" || r.status === "verified"); });
    var obs = [], waiting = 0, unread = 0;
    posts.forEach(function (r) {
      var m = r.measures && r.measures[key];
      if (!m || m.views == null) { if (now - r.postedAt < wait * 3600000) waiting++; else unread++; return; }
      var parts = String(r.edit || "").split("__"), made = parts.length >= 3, h = hourOf(r.postedAt);
      var band = SU_BANDS.filter(function (b) { return h >= b[0]; }).pop();
      obs.push({ id: r.id, edit: r.edit || "", account: r.account, app: suPl(r), views: Number(m.views) || 0, postedAt: r.postedAt, song: made ? parts[0] : "", style: made ? parts[1] : "", category: made ? groupOf(parts[1]) || "" : "", time: band[1] });
    });
    var all = suMedian(obs.map(function (x) { return x.views; }));
    var dim = function (field, keep) {
      var by = {};
      obs.forEach(function (x) { var k = x[field]; if (!k) return; (by[k] = by[k] || []).push(x.views); });
      return Object.keys(by).filter(function (k) { return !keep || keep(by[k]); }).map(function (k) {
        var v = by[k], med = suMedian(v), ok = v.length >= SUITE.MIN_SAMPLE;
        return { key: k, n: v.length, median: med, min: Math.min.apply(null, v), max: Math.max.apply(null, v), comparable: ok, vs: ok && all ? Math.round(med / all * 100) / 100 : null };
      }).sort(function (a, b) { return Number(b.comparable) - Number(a.comparable) || b.median - a.median || String(a.key).localeCompare(String(b.key)); });
    };
    return { measure: key, n: obs.length, median: all, enough: obs.length >= SUITE.MIN_SAMPLE, min: SUITE.MIN_SAMPLE,
      unknown: { waiting: waiting, unread: unread, source: obs.filter(function (x) { return !x.song; }).length },
      dims: { category: dim("category"), song: dim("song"), time: dim("time"), app: dim("app"), edit: dim("edit", function (v) { return v.length >= 2; }) } };
  }

  return { rankParts: rankParts, songTile: songTile, pageLive: pageLive, igStatusLine: igStatusLine, igPostNumbers: igPostNumbers, artistLines: artistLines, preflightLine: preflightLine, sixWeeks: sixWeeks, pitchBlock: pitchBlock, recommendLines: recommendLines, recommendedOption: recommendedOption, releaseTrouble: releaseTrouble, navPad: navPad, signoutWords: signoutWords, peopleLead: peopleLead, coOwnerQuestion: coOwnerQuestion, coOwnerNotes: coOwnerNotes, coOwnerLine: coOwnerLine, coOwnerDone: coOwnerDone, signOutConfirm: signOutConfirm, firstTimeHint: firstTimeHint, switchedNote: switchedNote, newPasswordProblem: newPasswordProblem, growthWhen: growthWhen, ago: ago, spMs: spMs, releaseWords: releaseWords, releaseDetail: releaseDetail, healthRows: healthRows, healthState: healthState, median: median, change: change, money: money, attention: attention, briefing: briefing, capCallMessage: capCallMessage, capCallPace: capCallPace, capCallOn: capCallOn, capCallQuestion: capCallQuestion, offHqLine: offHqLine, staleDoneNote: staleDoneNote,
    snapshot: snapshot, changesSince: changesSince, tiles: tiles, adsBySong: adsBySong, summaryText: summaryText, shortStep: shortStep, day: day,
    slug: slug, workerLabel: workerLabel, sortWorkers: sortWorkers, workerView: workerView, dutyWhen: dutyWhen, workerCounts: workerCounts, seenLine: seenLine, connectorLine: connectorLine,
    novaMessage: novaMessage, liveFeed: liveFeed, spWhen: spWhen, waitLabel: waitLabel, needWords: needWords, reportParts: reportParts, siteCheckLine: siteCheckLine, composeNames: composeNames,
    threadRoot: threadRoot, answerTarget: answerTarget, questionLines: questionLines, questionsLeft: questionsLeft, stepButton: stepButton, formKey: formKey, storeLine: storeLine, storeHistory: storeHistory, storeRows: storeRows, storeWhy: storeWhy, capRateLine: capRateLine, capMissingLine: capMissingLine, dutyGapsLine: dutyGapsLine, approvalLines: approvalLines, approvalUndo: approvalUndo, warnTone: warnTone, warnGroups: warnGroups, resubmitAsk: resubmitAsk, relStatus: relStatus, relProgress: relProgress, stepGroups: stepGroups, upcomingAsks: upcomingAsks, staffAttention: staffAttention, staffHealth: staffHealth, releasePage: releasePage, proposalRows: proposalRows, proposalConfirm: proposalConfirm, profileBlocks: profileBlocks, profileOverview: profileOverview, profileState: profileState, profileTone: profileTone, profileRetryAsk: profileRetryAsk, profileRetrySent: profileRetrySent, caseIssue: caseIssue, caseOutcome: caseOutcome, caseWaitWords: caseWaitWords,
    /* replies that visibly land + the release pipeline (11 Nov 2026) */
    spStampOf: spStampOf, seenWords: seenWords, sentLine: sentLine, answeredList: answeredList,
    formGroups: formGroups, releaseDayNote: releaseDayNote, releaseWhen: releaseWhen, stepState: stepState, missingWords: missingWords, packLine: packLine, missingSentence: missingSentence,
    packChanges: packChanges, fillWho: fillWho, relPill: relPill, releaseLists: releaseLists, stepsSummary: stepsSummary,
    sendQuestion: sendQuestion, moveQuestion: moveQuestion, cancelQuestion: cancelQuestion,
    /* release pipeline v2 (11 Nov 2026, evening) */
    titleKey: titleKey, outLine: outLine, sendButton: sendButton, canSendAnyway: canSendAnyway, dealWords: dealWords, songDeal: songDeal,
    fieldShown: fieldShown, fieldRequired: fieldRequired, needWord: needWord, upcomingPill: upcomingPill, whereLine: whereLine,
    releaseAttention: releaseAttention, sentNote: sentNote, sightingsHead: sightingsHead, sightRow: sightRow, sightQuestion: sightQuestion,
    sightConfirm: sightConfirm, sightDone: sightDone,
    /* the HQ apps (12 Nov 2026) */
    newReleaseRoute: newReleaseRoute, waitWords: waitWords, appRegisterBody: appRegisterBody,
    /* the HQ redesign (12 Nov 2026): Search or Ask */
    cmdIndex: cmdIndex, cmdResults: cmdResults,
    /* Team, simpler (13 Nov 2026) */
    teamGroups: teamGroups, teamCounts: teamCounts, epvPct: epvPct, trendPill: trendPill, compare: compare, compareLine: compareLine, cptSeries: cptSeries, platformName: platformName, platformRows: platformRows, tappedAny: tappedAny, periodWords: periodWords, pctWords: pctWords, COMPARE_MIN: COMPARE_MIN, COMPARE_CAP: COMPARE_CAP, waitedWords: waitedWords, taskListLine: taskListLine, botProblems: botProblems, botNext: botNext,
    /* planning releases (14 Nov 2026) */
    PLAN_RULE: PLAN_RULE, PLAN_TIMELINE: PLAN_TIMELINE, suggestDates: suggestDates, planAdvice: planAdvice, calendarMonth: calendarMonth,
    fmt: fmt,
    /* phone HQ (18 Nov 2026): Needs you, the release strip, the team dots, the week, the spend gauge */
    deskWhen: deskWhen, spendGauge: spendGauge, gapNotes: gapNotes, decisionCards: decisionCards,
    releaseFace: releaseFace, artworkThumb: artworkThumb, teamDots: teamDots, weekAhead: weekAhead, quietFeed: quietFeed, screenText: screenText, dropAccountId: dropAccountId, plainWords: plainWords, pitchSentence: pitchSentence, followerStrip: followerStrip,
    mondayPick: mondayPick, lyricsPreview: lyricsPreview,
    /* L5 watchers (18 Nov 2026) */
    routeMailLine: routeMailLine, contentIdeasCard: contentIdeasCard, phoneWatchers: phoneWatchers,
    /* disputes (19 Nov 2026): cases live on Songs */
    disputeHtml: disputeHtml, caseProgress: caseProgress, caseColour: caseColour, songMark: songMark,
    /* account health (18 Nov 2026) */
    accountHealthHome: accountHealthHome,
    /* Upcoming, one card per song + the form saves typing (26 Nov 2026) */
    STEP_ORDER: STEP_ORDER, stepLook: stepLook, cardPill: cardPill, cardWhen: cardWhen, cardNext: cardNext, relTrack: relTrack, radarChip: radarChip,
    assetChips: assetChips, cardProblem: cardProblem, stepWarning: stepWarning, relNeedsLuke: relNeedsLuke,
    calendarStart: calendarStart, COPY_KEYS: COPY_KEYS, copySources: copySources, copyValues: copyValues, pickList: pickList,
    /* HQ motion (28 Nov 2026): rolling numbers, the Release Radar flip, release day */
    odoParts: odoParts, odoPlan: odoPlan, radarParts: radarParts, releaseDay: releaseDay,
    /* Home (29 Nov 2026): questions vs notifications, the page's own alerts as notifications, the red number */
    needGroup: needGroup, homeSplit: homeSplit, notePrint: notePrint, alertPrint: alertPrint, renewPrints: renewPrints, clientNotes: clientNotes, homeCount: homeCount, clearedFor: clearedFor, clearPlan: clearPlan, clearGone: clearGone,
    /* Songs (29 Nov 2026): one tab, one card per song; released is a state a bot confirms */
    outStateOf: outStateOf, dayCameOf: dayCameOf, songOut: songOut, rowOutState: rowOutState, spotifyTrackOk: spotifyTrackOk, songCases: songCases, boardCases: boardCases, songIssues: songIssues, songIssue: songIssue,
    songsSections: songsSections, songFind: songFind, songCasesHtml: songCasesHtml, markReleasedBody: markReleasedBody,
    /* the suite (15 Dec 2026) */
    SUITE: SUITE, suiteAge: suiteAge, suiteNow: suiteNow, suiteNowHead: suiteNowHead, suitePhone: suitePhone, suiteCheckWhy: suiteCheckWhy, suiteMakeNext: suiteMakeNext, suiteApprovals: suiteApprovals, suitePerf: suitePerf };
});
