/* BADSCANDAL HQ · presentation (18 Nov 2026).
   Turns numbers the page already has into the phone layout. It does not fetch, write, or invent a
   figure: a missing one is "not reported". Health dots and action cards are used when another part
   of HQ has already put them on the board (platformHealth, actionCards); otherwise the same facts
   come from growth rows and the messages waiting on Luke. */
(function (root) {
  "use strict";
  var PLATFORMS = ["TikTok", "Instagram", "YouTube", "Spotify"];
  var MARKS = [1000, 10000, 100000, 1000000, 10000000, 100000000];
  var TIMELINE = [
    { key: "upload", label: "Uploaded" },
    { key: "moderation", label: "In moderation" },
    { key: "approved", label: "Approved" },
    { key: "delivered", label: "Delivered" },
    { key: "live", label: "Live on Spotify" },
    { key: "lyrics", label: "Lyrics live" }
  ];

  function num(n) { return n == null || n === "" || !isFinite(Number(n)) ? null : Number(n); }
  function fmt(n) {
    n = num(n);
    return n == null ? "not reported" : Math.round(n).toLocaleString("en-US");
  }
  function money(n, cur, L) {
    if (L && L.money) return L.money(n, cur);
    n = num(n);
    return n == null ? "not reported" : (cur ? cur + " " : "") + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function day(d, L) { return L && L.day ? L.day(d) : (d || "not reported"); }
  function isDay(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")); }
  function daysBetween(today, date) {
    if (!isDay(today) || !isDay(date)) return null;
    var a = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
    var b = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
    return Math.round((b - a) / 86400000);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function https(url) { return /^https:\/\//.test(String(url || "")) ? String(url) : ""; }

  /* Home's headline (29 Nov 2026): "2 questions · 5 notifications". questions = what Luke answers, notes = what
     he should know (the server's notes and the page's own alerts, after this device's clears): the two lists
     Home draws under it, so the line and the lists always agree. Both zero is the caught-up line. Before this
     it was "3 need you · 1 to check" (18 Nov 2026). */
  function homePulse(o) {
    o = o || {};
    var count = function (v) { return Array.isArray(v) ? v.length : Math.max(0, Math.round(num(v) || 0)); };
    var q = count(o.questions), n = count(o.notes);
    var caughtUp = q === 0 && n === 0;
    return { questions: q, notes: n, caughtUp: caughtUp,
      line: caughtUp ? "You're all caught up" : q + (q === 1 ? " question" : " questions") + " · " + n + (n === 1 ? " notification" : " notifications") };
  }
  /* The server's rule (S.waitingOnLuke via action-cards.mjs needsCount), for when the board has no count (an
     offline copy): open messages to Luke needing a decision, reply or action + Spotify for Artists songs only he
     can name + his open cards (live and held) + red account rows. */
  function needTotal(o) {
    o = o || {};
    var messages = (o.messages || []).filter(function (m) {
      return m && !m.resolved && m.to === "Luke" && /^(decision|reply|action)$/.test(String(m.needs || ""));
    }).length;
    var spotify = ((o.sightings && o.sightings.items) || []).filter(function (x) { return x && (x.state === "unknown" || x.state === "retry"); }).length;
    var auto = o.auto || {};
    var cards = ((auto.needsYou || []).length) + ((auto.held || []).length);
    var accounts = (o.healthNeeds || []).length;
    return { total: messages + spotify + cards + accounts, messages: messages, spotify: spotify, cards: cards, accounts: accounts };
  }

  /* A milestone only when the latest logged point crossed a mark the one before had not. */
  function milestones(songs) {
    var out = [];
    (songs || []).forEach(function (s) {
      if (!s) return;
      var series = (s.series || []).map(function (p) { return p != null && typeof p === "object" ? num(p.v) : num(p); }).filter(function (n) { return n != null; });
      if (series.length < 2) return;
      var prev = series[series.length - 2], cur = series[series.length - 1];
      var hit = MARKS.filter(function (m) { return prev < m && cur >= m; });
      if (!hit.length) return;
      var mark = hit[hit.length - 1], name = s.song || s.title || "A song";
      out.push({
        song: name, mark: mark,
        line: name + " passed " + fmt(mark) + " streams",
        asOf: s.lastDay || "",
        source: "Spotify streams logged" + (s.lastDay ? " on " + s.lastDay : "")
      });
    });
    out.sort(function (a, b) { return b.mark - a.mark; });
    return out.slice(0, 3);
  }

  /* The release Luke is in: the soonest one still to come, else one that came out in the last 7 days. */
  function releaseHero(releases, today, covers) {
    covers = covers || {};
    var list = (releases || []).filter(function (r) { return r && r.status !== "cancelled" && isDay(r.date); });
    var upcoming = list.filter(function (r) { return r.date >= today && r.status !== "draft"; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var recent = list.filter(function (r) {
      var d = daysBetween(today, r.date);
      return d != null && d <= 0 && d >= -7;
    }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var r = upcoming[0] || recent[0];
    if (!r) return { reported: false, line: "No release on the board." };
    var days = daysBetween(today, r.date);
    var when = days == null ? "not reported" : days > 1 ? days + " days" : days === 1 ? "1 day" : days === 0 ? "Out today" : "Out now";
    /* 29 Nov 2026 (Songs): "out" is a state a bot confirms. Its day has come and nobody has confirmed it: say that. */
    if (r.outState === "unconfirmed" && days != null && days <= 0) when = days === 0 ? "Release day" : "Not confirmed out yet";
    /* 30 Nov 2026 (Luke: "survivors photo isn't showing"): a song with no page of ours yet has no page cover, so its
       own Artwork link's copy (/api/staff/artwork/<token>, js/hq-lib.js artworkThumb) is the cover, at 400 px */
    var art = /^\/api\/staff\/artwork\/[a-f0-9]{32}$/.test(String(r.artworkUrl || "")) ? "/.netlify/images?url=" + encodeURIComponent(r.artworkUrl) + "&w=400&h=400&fit=cover&q=80" : "";
    var cover = r.cover || covers[r.id] || covers[r.title] || art || "";
    var label = days != null && days > 0 ? "Next release" : "Current release";
    return { reported: true, id: r.id || "", title: r.title || "Untitled", date: r.date, days: days, when: when, cover: cover, label: label, source: "The release list" + (today ? ", as of " + today : "") };
  }

  function healthDot(name, health, row) {
    var h = health && (health[name] || health[String(name).toLowerCase()]);
    if (h && (h.state || h.dot)) {
      var state = h.state || h.dot;
      if (state !== "ok" && state !== "bad" && state !== "off") state = "off";
      return { state: state, label: h.text || h.label || (state === "ok" ? "Fine" : state === "bad" ? "Needs a look" : "not reported") };
    }
    if (!row || num(row.followers) == null) return { state: "off", label: "not reported" };
    if (num(row.stale) != null && row.stale > 2) return { state: "bad", label: "Not logged for " + row.stale + " days" };
    return { state: "ok", label: "Logged" };
  }

  /* The big number is the last-7-days change. A missing change is "not reported", never 0. */
  function kpiCard(label, hero, total, series, source) {
    var h = num(hero);
    return {
      label: label,
      hero: h == null ? "not reported" : (h > 0 ? "+" : h < 0 ? "−" : "") + fmt(Math.abs(h)),
      dir: h == null ? "flat" : h > 0 ? "up" : h < 0 ? "down" : "flat",
      total: num(total) == null ? "not reported" : fmt(total),
      series: Array.isArray(series) ? series.map(function (n) {
        if (n != null && typeof n === "object") return { d: n.d || n.date || "", v: num("v" in n ? n.v : n.value) };
        return num(n);
      }) : [],
      source: source || "not reported"
    };
  }
  function platformKpis(growth, health) {
    return PLATFORMS.map(function (name) {
      var g = (growth || []).filter(function (x) { return x && String(x.platform || "").toLowerCase() === name.toLowerCase(); })[0] || null;
      var src = g && g.lastDay ? name + " logged " + g.lastDay : (g ? name + " logged" : "not reported");
      var views = g && (g.views != null || g.weekViews != null) ? kpiCard("Views", g.weekViews, g.views, g.viewSeries || g.series, src) : kpiCard("Views", null, null, [], "not reported");
      var profile = g && (g.profileViews != null || g.weekProfile != null) ? kpiCard("Profile views", g.weekProfile, g.profileViews, g.profileSeries || [], src) : kpiCard("Profile views", null, null, [], "not reported");
      var followers = kpiCard("Followers", g && g.week, g && g.followers, g && g.series, src);
      return { platform: name, health: healthDot(name, health, g), cards: [views, profile, followers] };
    });
  }

  /* The shared chart. Followers and listeners are a level, so there is no period total. */
  function sparkSvg(series, opts) {
    var C = root.HQChart;
    if (!C) return "";
    opts = opts || {};
    return C.html(series, { label: opts.label || "Trend", tone: opts.tone || "accent" });
  }

  function amountIn(text) {
    var m = /(?:USD|EUR|GBP|R\$|US\$|\$|€|£)\s?-?\d[\d.,]*/.exec(String(text || ""));
    return m ? m[0] : "";
  }
  function deadlineIn(m) {
    if (!m) return "";
    if (isDay(m.deadline)) return m.deadline;
    if (m.approval && isDay(m.approval.date)) return m.approval.date;
    var hit = /\d{4}-\d{2}-\d{2}/.exec(String(m.text || ""));
    return hit ? hit[0] : "";
  }
  /* Wallet cards from action cards already on the board, else from decisions waiting on Luke.
     Old blocked T- tasks go in the drawer, not on top. */
  function decisionStack(messages, tasks, actionCards) {
    var cards = [];
    if (Array.isArray(actionCards) && actionCards.length) {
      actionCards.forEach(function (c) {
        if (!c || c.resolved) return;
        cards.push({
          id: c.id || "", from: c.from || c.owner || "", title: c.title || c.line || "",
          text: c.text || c.body || "", amount: c.amount || amountIn(c.text || c.title),
          deadline: c.deadline || "", yes: c.yes || "", no: c.no || "", later: c.later || "",
          recommended: c.recommended || "", lyrics: !!c.lyrics, before: c.before || "", after: c.after || ""
        });
      });
    }
    (messages || []).forEach(function (m) {
      if (!m || m.resolved || m.to !== "Luke" || m.needs !== "decision" || !(m.options || []).length) return;
      if (cards.some(function (c) { return c.id && c.id === m.id; })) return;
      var yes = m.options[0], rest = m.options.slice(1), rec = null;
      if (m.recommendations && m.recommendations.length) {
        var recs = m.recommendations.slice().sort(function (a, b) { return a && a.by === "Nova" ? -1 : b && b.by === "Nova" ? 1 : 0; });
        rec = recs.filter(function (r) { return r && r.option && m.options.indexOf(r.option) >= 0; })[0] || null;
        if (rec) { yes = rec.option; rest = m.options.filter(function (o) { return o !== yes; }); }
      }
      var later = rest.filter(function (o) { return /^later$/i.test(String(o)); })[0] || "";
      var no = rest.filter(function (o) { return o !== later; })[0] || "";
      cards.push({
        id: m.id, from: m.from || "", title: String(m.text || "").split("\n")[0],
        text: String(m.text || ""), amount: amountIn(m.text), deadline: deadlineIn(m),
        yes: yes, no: no, later: later,
        recommended: rec ? rec.option : "",
        lyrics: !!(m.approval && m.approval.what === "lyrics"),
        before: (m.approval && m.approval.before) || "", after: (m.approval && (m.approval.after || m.approval.text)) || ""
      });
    });
    var parked = (tasks || []).filter(function (t) {
      return t && /^T-\d+/i.test(String(t.id || "")) && /blocked|waiting/i.test(String(t.status || ""));
    }).map(function (t) {
      return { id: t.id, title: t.task || t.title || t.id, owner: t.owner || "", note: t.blocker || t.note || "" };
    });
    return { top: cards[0] || null, rest: cards.slice(1), parked: parked, caughtUp: !cards.length };
  }
  /* One Needs-you list (19 Nov 2026). Questions, T-tasks waiting on Luke, and dispute cases
     (waiting on him, or solved and waiting for his confirm). Red first, then the oldest. */
  function waitingOnYou(o) {
    o = o || {};
    var today = o.today || "";
    var items = [];
    (o.messages || []).forEach(function (m) {
      if (!m || m.resolved || m.to !== "Luke") return;
      if (m.needs !== "decision" && m.needs !== "reply" && m.needs !== "action") return;
      items.push({
        kind: "question", id: m.id || "", title: String(m.text || "").split("\n")[0],
        reason: "", at: m.at || "", tone: m.needs === "decision" ? "red" : "yellow",
        href: m.id ? "#messages/" + m.id : "#messages"
      });
    });
    (o.tasks || []).forEach(function (t) {
      if (!t || !/^T-\d+/i.test(String(t.id || ""))) return;
      var st = String(t.status || "");
      if (!/blocked|waiting/i.test(st)) return;
      items.push({
        kind: "task", id: t.id, title: t.task || t.title || t.id,
        reason: t.blocker || t.note || "", at: t.updated || t.at || t.deadline || "",
        tone: /blocked/i.test(st) || t.late ? "red" : "yellow", href: "#team"
      });
    });
    var disputes = Array.isArray(o.disputes) ? o.disputes : ((o.disputes && o.disputes.items) || []);
    disputes.forEach(function (c) {
      if (!c || String(c.platform || "").trim().toUpperCase() === "TEST") return;
      if (c.status !== "waiting on Luke" && c.status !== "solved - confirm") return;
      var overdue = c.nextCheck && today && c.nextCheck < today;
      items.push({
        kind: "dispute", id: c.id || "", title: (c.song || "A song") + " · " + (c.platform || "a case"),
        reason: c.status === "solved - confirm" ? "Solved. Confirm to close it." : (c.waitingOn ? "Waiting on " + c.waitingOn : "Waiting on you"),
        at: c.waitingSince || c.createdAt || c.opened || "",
        tone: c.status === "solved - confirm" && !overdue ? "green" : "red",
        href: c.id ? "#songs/" + c.id : "#songs"
      });
    });
    var rank = { red: 0, yellow: 1, green: 2 };
    items.sort(function (a, b) {
      var d = (rank[a.tone] == null ? 3 : rank[a.tone]) - (rank[b.tone] == null ? 3 : rank[b.tone]);
      if (d) return d;
      if (!a.at) return 1;
      if (!b.at) return -1;
      return a.at < b.at ? -1 : a.at > b.at ? 1 : 0;
    });
    return items;
  }

  function stepDone(steps, re) {
    return (steps || []).some(function (s) { return s && re.test(String(s.key || "") + " " + String(s.label || "")) && (s.status === "done" || s.done); });
  }
  function storeDot(store) {
    var st = String((store && (store.status || store.state)) || "").toLowerCase();
    var reason = (store && (store.reason || store.note)) || "";
    if (!st) return { tone: "off", label: "not reported", reason: "" };
    if (/reject|fail|error/.test(st)) return { tone: "bad", label: "Rejected", reason: reason || "No reason reported" };
    if (/deliver|live/.test(st)) return { tone: "ok", label: "Delivered", reason: "" };
    return { tone: "wait", label: "Processing", reason: "" };
  }
  function releaseRows(releases, today, covers) {
    covers = covers || {};
    return (releases || []).filter(function (r) {
      return r && r.status !== "cancelled" && !r.released && r.status !== "draft";
    }).map(function (r) {
      var days = daysBetween(today, r.date);
      var store = storeDot(r.store);
      return {
        id: r.id || "", title: r.title || "Untitled", cover: r.cover || covers[r.id] || covers[r.title] || "",
        store: store, days: days,
        when: days == null ? "Date not reported" : days > 1 ? days + " days" : days === 1 ? "1 day" : days === 0 ? "Out today" : "Out now",
        dots: [
          { key: "sfa", label: "Spotify for Artists", on: stepDone(r.steps, /spotify/i) || !!(r.sighting || r.inSpotify) },
          { key: "pitch", label: "Pitched", on: stepDone(r.steps, /pitch/i) || (r.pitch && r.pitch.status === "pitched") },
          { key: "canvas", label: "Canvas", on: stepDone(r.steps, /canvas/i) },
          { key: "lyrics", label: "Lyrics", on: stepDone(r.steps, /lyric/i) },
          { key: "page", label: "Page live", on: stepDone(r.steps, /page/i) }
        ],
        lyrics: lyricsState(r)
      };
    }).sort(function (a, b) { return (a.days == null ? 999 : a.days) - (b.days == null ? 999 : b.days); });
  }
  function lyricsState(r) {
    var step = (r.steps || []).filter(function (s) { return s && /lyric/i.test(String(s.key || "") + " " + String(s.label || "")); })[0];
    if (step && (step.status === "done" || step.done)) return "Lyrics live";
    if (step && (step.status === "blocked" || step.late)) return "Lyrics blocked";
    if (r.pack && r.pack.lyrics) return "In the pack";
    if (r.lyricsChars) return "In the pack";
    return "Not in the pack yet";
  }

  function stampOf(step, store, key) {
    if (step && (step.at || step.doneOn || step.since)) return step.at || step.doneOn || step.since;
    if (key === "moderation" && store && /moderat/.test(String(store.status || "")) && store.since) return store.since;
    if ((key === "approved" || key === "delivered") && store && store.since && new RegExp(key === "approved" ? "approv" : "deliver").test(String(store.status || ""))) return store.since;
    return "";
  }
  function releaseTimeline(r) {
    if (!r) return [];
    var steps = r.steps || [], store = r.store || {};
    var failed = /reject|fail/.test(String(store.status || "").toLowerCase());
    return TIMELINE.map(function (stage) {
      var step = steps.filter(function (s) { return s && new RegExp(stage.key === "upload" ? "upload" : stage.key === "live" ? "live|spotify" : stage.key, "i").test(String(s.key || "") + " " + String(s.label || "")); })[0];
      var done = !!(step && (step.status === "done" || step.done));
      if (stage.key === "moderation") done = done || /moderat|approv|deliver|live/.test(String(store.status || "").toLowerCase());
      if (stage.key === "approved") done = done || /approv|deliver|live/.test(String(store.status || "").toLowerCase());
      if (stage.key === "delivered") done = done || /deliver|live/.test(String(store.status || "").toLowerCase());
      if (stage.key === "live" && r.pack && r.pack.spotifyTrack) done = true;
      var bad = (step && (step.status === "blocked" || /reject|fail/.test(String(step.note || "")))) || (failed && (stage.key === "moderation" || stage.key === "approved"));
      var note = (bad && (store.reason || (step && step.note))) || "";
      return { key: stage.key, label: stage.label, done: done && !bad, bad: !!bad, at: stampOf(step, store, stage.key), note: note || (bad ? "No reason reported" : ""), autoOpen: !!bad && !!(note || store.reason || (step && step.note)) };
    });
  }
  /* under a song that was already sent: are its files and details complete? (18 Nov 2026: it said "Ready to send"
     for songs that had been sent) */
  function readinessBox(blockers) {
    var list = (blockers || []).filter(Boolean).map(function (b) { return typeof b === "string" ? b : (b.text || b.label || ""); }).filter(Boolean);
    return { ready: !list.length, items: list, line: list.length ? (list.length === 1 ? "1 thing missing" : list.length + " things missing") + " from the files and details" : "Files and details: nothing missing" };
  }
  /* "Mon 16 Nov" from a stored stamp (an ISO instant or a day); "" when it isn't one (never the raw text) */
  function stampDay(at, L) {
    var m = String(at || "").match(/^(\d{4}-\d{2}-\d{2})/);
    if (!m) return "";
    return L && L.day ? L.day(m[1]) : m[1];
  }

  function adsPins(o, L) {
    o = o || {};
    var cap = o.cap || {};
    var spent = num(cap.spent), amount = num(cap.amount) || 1000;
    var missing = [];
    (cap.notRead || []).forEach(function (line) {
      var name = String(line).split(" ")[0];
      if (name && missing.indexOf(name) < 0) missing.push(name);
    });
    (cap.gaps || []).forEach(function (g) {
      var name = String(g.platform || g).split(" ")[0];
      if (name && missing.indexOf(name) < 0) missing.push(name);
    });
    var ySpend = o.yesterday && num(o.yesterday.spend);
    var prevSpend = num(o.prevSpend);
    var cpe = num(o.costPerEngagement);
    var visits = num(o.visits), prevVisits = num(o.prevVisits);
    var vs = function (cur, prev, moneyLine) {
      if (moneyLine && cur != null && !(Number(cur) > 0)) return "";
      if (cur == null || prev == null) return "vs last week: not reported";
      if (!prev) return cur ? "new since last week" : "same as last week";
      var p = (cur - prev) / prev * 100;
      if (Math.abs(p) < 0.5) return "same as last week";
      return (p > 0 ? "up " : "down ") + Math.abs(p).toFixed(0) + "% vs last week";
    };
    return {
      cap: {
        reported: spent != null,
        label: spent == null ? "not reported" : money(spent, cap.currency || "USD", L) + " of " + money(amount, cap.currency || "USD", L) + (cap.estimated ? ", estimated" : ""),
        pct: spent == null ? 0 : Math.max(0, Math.min(100, spent / amount * 100)),
        missing: missing.map(function (n) { return n + " not read"; }),
        source: cap.fetched ? "Ad spend, read " + cap.fetched : "Ad spend"
      },
      yesterday: { reported: ySpend != null, label: ySpend == null ? "not reported" : money(ySpend, (o.yesterday && o.yesterday.currency) || cap.currency || "USD", L), vs: vs(ySpend, prevSpend, true), source: "Yesterday's ad spend" },
      engagement: { reported: cpe != null, label: cpe == null ? "not reported" : money(cpe, o.currency || cap.currency || "USD", L), vs: cpe == null ? "Meta's engagements aren't read here. A boost's cost per engagement is on Growth." : vs(cpe, num(o.prevCostPerEngagement), true), source: "Cost per engagement" },
      visits: { reported: visits != null, label: visits == null ? "not reported" : fmt(visits), vs: vs(visits, prevVisits), source: "Song-page visits" }
    };
  }
  function runningNow(ads) {
    var list = (ads || []).filter(function (a) { return a && a.status; });
    if (!list.length) return { reported: false, line: "Running now: not reported" };
    return { reported: true, rows: list.map(function (a) { return { name: a.ad || a.name || "Ad", on: /active|running|on/i.test(String(a.status)) && !/pause|off/i.test(String(a.status)), status: a.status }; }) };
  }
  function creativePlot(ads) {
    var pts = (ads || []).map(function (a) {
      if (!a) return null;
      var spend = num(a.spend), engaged = num(a.engaged != null ? a.engaged : a.engagements);
      if (spend == null || engaged == null) return null;
      var series = (a.cpeSeries || a.costSeries || []).map(num).filter(function (n) { return n != null; });
      var fatigue = series.length >= 3 && series.slice(-3).every(function (n, i, arr) { return i === 0 || n > arr[i - 1]; });
      return { name: a.ad || a.name || "Ad", song: a.song || "", spend: spend, engaged: engaged, thumb: https(a.thumb || a.thumbnail || ""), fatigue: fatigue };
    }).filter(Boolean);
    if (!pts.length) return { reported: false, line: "No ad has both spend and engagements yet." };
    var spends = pts.map(function (p) { return p.spend; }).sort(function (a, b) { return a - b; });
    var engs = pts.map(function (p) { return p.engaged; }).sort(function (a, b) { return a - b; });
    var med = function (a) { var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
    var maxS = Math.max.apply(null, spends) || 1, maxE = Math.max.apply(null, engs) || 1, mS = med(spends), mE = med(engs);
    return { reported: true, points: pts.map(function (p) {
      return { name: p.name, song: p.song, thumb: p.thumb, x: Math.max(4, Math.min(96, p.spend / maxS * 100)), y: Math.max(4, Math.min(96, 100 - p.engaged / maxE * 100)), over: p.spend > mS && p.engaged < mE, fatigue: p.fatigue, spend: p.spend, engaged: p.engaged };
    }) };
  }

  /* 24 Nov 2026, Luke: "lets fully remove the money section": moneyCards, monthChip, unsortedIn, toSortSplit,
     whyPayments, splitOff, plainStatus and paymentBucket went with Money. */
  /* v18 (21 Nov 2026, Forge): the overview has no top-level people count, so "Song-page visits" always said
     not reported. It is the sum of the song pages' people (people only, as the Pages tab counts). */
  function songVisits(ov) {
    var any = false, n = 0;
    ((ov && ov.songs) || []).forEach(function (s) { var v = num(s && s.people); if (v != null) { any = true; n += v; } });
    return any ? n : null;
  }
  /* "Best post right now" (29 Nov 2026): the card that was "Monday pick". pick = HQLib.mondayPick(ranking, null,
     songs): the top ranked Instagram post and the runner-up, with the picture, the rate, the depth, and the cost
     per engagement when it was boosted. It is information: no Yes / No here (Forge's Monday question, when there
     is one, is a card under Questions). One small line says how fresh it is: o.readAt = when Instagram was last
     read (the reader's status), o.now = now. o.title = the heading. "" when nothing is ranked. */
  function bestPostHtml(pick, o) {
    o = o || {};
    if (!pick || !pick.pick) return "";
    var L = root.HQLib;
    var slide = function (p, label) {
      if (!p) return "";
      /* the post's picture; if Instagram's link has expired, the song's cover, else a plain tile with no "missing" words */
      var img = p.cover ? '<img src="' + esc(p.cover) + '" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback="' + esc(p.fallback || "") + '">' : '<span class="nothumb">' + esc(p.song) + "</span>";
      var link = https(p.link);
      var name = link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(p.song) + "</a>" : esc(p.song);
      return '<article class="mpick"><p class="dfrom">' + esc(label) + "</p>" + img + "<h3>" + name + "</h3>" +
        '<p class="mrate">' + esc(p.rate) + "</p><p>" + esc(p.deep) + "</p>" + (p.cost && p.cost !== "not reported" ? "<p>Cost per engagement: " + esc(p.cost) + "</p>" : "") + "</article>";
    };
    var at = num(o.readAt), now = num(o.now) || Date.now();
    var fresh = at != null && at > 0 && L && L.ago ? "Instagram read " + L.ago(now - at) : "";
    return '<section class="monday bestnow" aria-label="' + esc(o.title || "Best post right now") + '"><h2 class="t-lbl">' + esc(o.title || "Best post right now") + "</h2>" +
      (fresh ? '<p class="bfresh">' + esc(fresh) + "</p>" : "") +
      '<div class="mswipes">' + slide(pick.pick, "Top post") + slide(pick.runner, "Runner-up") + "</div></section>";
  }
  /* A week strip only when real online-follower counts were logged. Otherwise hidden. */
  function uploadSlots(online) {
    if (!Array.isArray(online) || online.length < 7) return null;
    var rows = online.map(function (x) { return { hour: num(x && x.hour), day: x && x.day, n: num(x && (x.followers != null ? x.followers : x.online)) }; }).filter(function (x) { return x.n != null; });
    if (rows.length < 7) return null;
    var max = Math.max.apply(null, rows.map(function (x) { return x.n; })) || 1;
    return rows.map(function (x) { return { hour: x.hour, day: x.day || "", n: x.n, shade: x.n / max }; });
  }

  function lyricsDiff(before, after) {
    if (before == null || after == null || before === "" || after === "") return { ready: false, line: "No earlier version to compare." };
    var a = String(before).replace(/\r\n/g, "\n").split("\n");
    var b = String(after).replace(/\r\n/g, "\n").split("\n");
    var rows = [], i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { rows.push({ kind: "same", text: a[i] }); i++; j++; }
      else if (j < b.length && a.indexOf(b[j], i) < 0) { rows.push({ kind: "add", text: b[j] }); j++; }
      else if (i < a.length && b.indexOf(a[i], j) < 0) { rows.push({ kind: "del", text: a[i] }); i++; }
      else if (i < a.length && j < b.length) { rows.push({ kind: "del", text: a[i] }); rows.push({ kind: "add", text: b[j] }); i++; j++; }
      else if (i < a.length) { rows.push({ kind: "del", text: a[i] }); i++; }
      else { rows.push({ kind: "add", text: b[j] }); j++; }
    }
    return { ready: true, rows: rows };
  }

  /* Lines that belong in a bot's view or behind More, not on Luke's first screen. */
  function lukeSees(text) {
    var t = String(text || "");
    if (!t) return false;
    if (/reconnect needed|tools_seen|list_version|tools_version|notes_for_everyone/i.test(t)) return false;
    if (/none right now/i.test(t)) return false;
    if (/^no change\b/i.test(t)) return false;
    if (/\b(ISRC|UPC)\b/.test(t)) return false;
    return true;
  }

  function badge(dir) {
    if (dir === "up") return '<span class="kb up">▲ Up</span>';
    if (dir === "down") return '<span class="kb dn">▼ Down</span>';
    return '<span class="kb flat">– Flat</span>';
  }
  function kpiHtml(block) {
    var h = block.health || { state: "off", label: "not reported" };
    var cards = (block.cards || []).map(function (c) {
      return '<article class="kcard"><p class="kl">' + esc(c.label) + "</p>" +
        '<p class="kn num">' + esc(c.hero) + badge(c.dir) + "</p>" +
        '<p class="kt">Now ' + esc(c.total) + "</p>" + sparkSvg(c.series, { label: c.label, totals: false }) +
        '<button type="button" class="whybtn" data-source="' + esc(c.source) + '">Source</button></article>';
    }).join("");
    return '<section class="kplat"><h3>' + esc(block.platform) + ' <i class="hdot ' + esc(h.state) + '" title="' + esc(h.label) + '"></i><span class="sr">' + esc(h.label) + "</span></h3><div class=\"krow\">" + cards + "</div></section>";
  }
  /* Home, top to bottom (29 Nov 2026, Luke's order): the headline, Questions for you, Notifications, the stats,
     the milestones just under them, the best post, then the current release. questions / notes / stats / best
     are drawn by the caller (js/hq-phone.js) and are "" when there is nothing: an empty part has no heading. */
  function homeHtml(o) {
    o = o || {};
    if (o.loading) return '<div class="pulse"><p class="ph big"></p></div><div class="ph big"></div><div class="ph"></div>';
    if (o.error) return '<div class="tile look-err" role="alert"><p>' + esc(o.error) + '</p><button type="button" class="sendbtn" data-look-retry>Retry</button></div>';
    var pulse = o.pulse || homePulse({});
    var h = '<header class="pulse"><p class="pulse-n">' + esc(pulse.line) + "</p></header>";
    if (o.operations) {
      // The totals take the reader straight to the matching section, without leaving Home.
      var group = function (key, name, content) {
        return content ? '<div class="home-block" id="home-' + key + '" tabindex="-1" role="group" aria-label="' + name + '">' + content + '</div>' : "";
      };
      var jump = function (key, label, n) {
        return '<button type="button" data-home-jump="' + key + '" aria-controls="home-' + key + '">' +
          (n ? '<b class="pulse-n">' + esc(n) + '</b>' : '') + '<span>' + label + '</span><i aria-hidden="true">↓</i></button>';
      };
      var actions = (o.questions ? jump("questions", pulse.questions === 1 ? "Question" : "Questions", pulse.questions) : "") +
        (o.notes ? jump("notes", pulse.notes === 1 ? "Notification" : "Notifications", pulse.notes) : "");
      h = actions ? '<nav class="home-jumps" aria-label="Home shortcuts">' + actions + jump("work", "Operations") + '</nav>' :
        (o.unreadable ? '<p class="home-clear">Questions are unavailable. <button class="copybtn" type="button" data-look-retry>Retry</button></p>' :
        '<p class="home-clear">No outstanding questions or notifications.</p>');
      h += '<div class="home-columns">' + (actions ? '<div class="home-inbox">' +
        group("questions", "Questions", o.questions) + group("notes", "Notifications", o.notes) + '</div>' : '') +
        group("work", "Operations", o.operations) + '</div>' + (o.stats || "");
    } else {
      h += (o.questions || "") + (o.notes || "") + (o.stats || "");
    }
    if (o.milestones && o.milestones.length) {
      h += '<section class="miles" aria-label="Milestones">' + o.milestones.map(function (m) {
        return '<article class="mile"><p>' + esc(m.line) + '</p><button type="button" class="whybtn" data-source="' + esc(m.source) + '">Source</button></article>';
      }).join("") + "</section>";
    }
    h += o.best || "";
    var hero = o.hero;
    if (hero && hero.reported) {
      /* 30 Nov 2026: the cover is a square beside the words (a square cover stretched across a wide card was mostly cropped) */
      h += '<a class="rhero" href="#songs/' + esc(hero.id) + '">' +
        (hero.cover ? '<img class="rhero-art" src="' + esc(hero.cover) + '" alt="" loading="lazy" decoding="async" width="96" height="96">' : '<span class="rhero-art none" aria-hidden="true"></span>') +
        '<span class="rhero-in"><span class="kl">' + esc(hero.label || "Current release") + '</span><strong>' + esc(hero.title) + "</strong><span class=\"rcount\">" + esc(hero.when) + "</span></span></a>";
    } else h += '<p class="look-empty">No release on the board.</p>';
    return h;
  }

  /* ---------- v18 (21 Nov 2026): Needs you cards ----------
     x = one item of board.needs.items, with its card from netlify/lib/need-cards.mjs.
     decision: the short question, the facts, one-line recommendation, Yes / No / Reply. The email (To, CC,
     Subject, Body) only opens on Reply and can be edited. ask: a reply box + Send, and Done for an action.
     link: one button to the screen where it is answered. o = { first, open, draft, sample }. */
  function needFacts(f) {
    f = f || {};
    var bits = [];
    if (f.song) bits.push(f.song);
    if (f.status) bits.push(f.status);
    if (f.waiting) bits.push("Waiting on " + f.waiting);
    if (f.next) bits.push("Next check " + f.next);
    return bits.join(" · ");
  }
  function needEmailText(e) {
    if (!e) return "";
    return ["To: " + (e.to || ""), e.cc ? "CC: " + e.cc : "", "Subject: " + (e.subject || ""), "Body:\n" + (e.body || "")].filter(Boolean).join("\n");
  }
  function needBtn(cls, act, key, label, subLabel, dis) {
    return '<button class="' + cls + '" type="button" data-nact="' + act + '" data-nk="' + esc(key) + '"' + dis + ">" + esc(label) + (subLabel ? "<small>" + esc(subLabel) + "</small>" : "") + "</button>";
  }
  function needReplyHtml(x, o, dis) {
    var k = esc(x.key);
    var d = o.draft || null;
    var send = '<div class="dacts">' + needBtn("sendbtn", "send", x.key, "Send", "", dis) + "</div>";
    if (x.email) {
      var e = d && typeof d === "object" ? d : x.email;
      var fld = function (name, label, v) {
        return '<label class="nfld"><span>' + label + '</span><input type="text" data-nf="' + name + '" data-nk="' + k + '" value="' + esc(v || "") + '" autocomplete="off"></label>';
      };
      return '<div class="nreply nemail">' + fld("to", "To", e.to) + fld("cc", "CC", e.cc) + fld("subject", "Subject", e.subject) +
        '<label class="nfld"><span>Body</span><textarea rows="9" data-nf="body" data-nk="' + k + '">' + esc(e.body || "") + "</textarea></label>" + send + "</div>";
    }
    var t = typeof d === "string" ? d : (x.draft || "");
    return '<div class="nreply"><textarea rows="4" data-nf="text" data-nk="' + k + '" placeholder="Reply" aria-label="Reply">' + esc(t) + "</textarea>" + send + "</div>";
  }
  function needCardHtml(x, o) {
    if (!x) return "";
    o = o || {};
    var dis = o.sample ? " disabled" : "";
    var who = x.from || x.to || "";
    var head = o.first ? "Do this first" + (who ? " · " + who : "") : who;
    var h = '<article class="needcard dcard n-' + esc(x.type || "ask") + '" data-nk="' + esc(x.key) + '">';
    if (head) h += '<p class="dfrom' + (o.first ? " dhead" : "") + '">' + esc(head) + "</p>";
    h += '<h3 class="dq">' + esc(x.title || x.text || "") + "</h3>";
    var facts = needFacts(x.facts);
    if (facts) h += '<p class="dfacts">' + esc(facts) + "</p>";
    if (x.recommend) h += '<p class="drec">' + esc(x.recommend) + "</p>";
    if (x.type === "decision") {
      h += '<div class="dacts">' +
        (x.yes ? needBtn("sendbtn", "yes", x.key, x.yes.label || "Yes", x.yes.sub, dis) : "") +
        (x.no ? needBtn("copybtn", "no", x.key, x.no.label || "No", x.no.sub, dis) : "") +
        needBtn("copybtn", "reply", x.key, o.open ? "Close" : "Reply", "", "") + "</div>";
      if (o.open) h += needReplyHtml(x, o, dis);
    } else if (x.type === "link") {
      h += '<div class="dacts"><a class="copybtn" href="' + esc(x.href || "#today") + '">Open</a></div>';
    } else {
      h += needReplyHtml(x, o, dis).replace('<div class="dacts">', '<div class="dacts">' + (x.done ? needBtn("copybtn", "done", x.key, "Done", "", dis) : ""));
    }
    return h + '<p class="ferr" data-nerr="' + esc(x.key) + '" role="status"></p></article>';
  }

  /* ---------- Home (29 Nov 2026): one notification, one compact row ----------
     x = a note: one item of board.needs.items in the "note" group, or one of the page's own alerts
     (HQLib.clientNotes: local, ✕ only). The row: a dot (red = something is wrong or was missed, amber = a
     heads-up), the line (a link to where it lives, when that is not Home itself), who and when in small text,
     and its buttons: a to-do has Done (and Reply where a bot can take an answer), information has ✕.
     The server says which (type "note" with done / reply). An older copy of the board does not, so: a message
     from HQ and a red account are information; the rest is a to-do when its card had Done. */
  function noteView(x) {
    x = x || {};
    var local = !!x.local, isHQ = x.from === "HQ", told = x.type === "note";
    var todo = !local && (told ? !!x.done : (!isHQ && x.kind !== "account" && !!x.done));
    var reply = !local && (told ? !!x.reply : (todo && !!x.to && x.to !== "HQ" && (x.via === "message" || x.via === "mark")));
    var tone = x.tone === "red" || x.tone === "amber" ? x.tone : (isHQ || x.kind === "account" ? "red" : "amber");
    var href = String(x.href || "");
    /* a duty HQ is chasing lives on Team; what lives on Home itself (a message, an old #growth link) has no link */
    if (isHQ && (!href || /^#(messages|today)\b/.test(href))) href = "#team";
    if (!/^#[a-z]/i.test(href) || /^#(messages|today|growth|fans)\b/.test(href)) href = "";
    return { key: String(x.key || ""), local: local, tone: tone, title: String(x.title || x.text || ""), who: local ? String(x.where || "") : String(x.from || x.to || ""),
      at: local ? "" : (x.at || ""), href: href, done: todo, reply: reply, clear: !todo };
  }
  /* o = { sample, open, draft, now } (open / draft: the reply box, as on a question card) */
  function noteRowHtml(x, o) {
    if (!x || !x.key) return "";
    o = o || {};
    var v = noteView(x), L = root.HQLib, k = esc(v.key);
    var at = v.at ? Date.parse(v.at) : NaN, when = isFinite(at) && L && L.ago ? L.ago((num(o.now) || Date.now()) - at) : "";
    var meta = [v.who, when].filter(Boolean).join(" · ");
    var line = v.href ? '<a class="note-t" href="' + esc(v.href) + '"' + (v.href === "#health" ? " data-health" : "") + ">" + esc(v.title) + "</a>" : '<span class="note-t">' + esc(v.title) + "</span>";
    /* the sample: a Done or a ✕ plays and the row leaves until the page is opened again; nothing is sent */
    var btn = function (act, label) { return '<button class="note-btn" type="button" data-nact="' + act + '" data-nk="' + k + '">' + label + "</button>"; };
    var acts = (v.done ? btn("done", "Done") : "") + (v.reply ? btn("reply", o.open ? "Close" : "Reply") : "") +
      (v.clear ? '<button class="note-x" type="button" data-nact="clear" data-nk="' + k + '" aria-label="Clear">✕</button>' : "");
    var h = '<li class="note tone-' + v.tone + '" data-nk="' + k + '">' +
      '<i class="note-dot" aria-hidden="true"></i><span class="sr">' + (v.tone === "red" ? "Problem: " : "Heads-up: ") + "</span>" +
      '<div class="note-b">' + line + (meta ? '<p class="note-m">' + esc(meta) + "</p>" : "") + "</div>" +
      '<div class="note-a">' + acts + "</div>";
    if (v.reply && o.open) h += needReplyHtml(x, o, o.sample ? " disabled" : "");
    return h + '<p class="ferr" data-nerr="' + k + '" role="status"></p></li>';
  }

  var api = {
    homePulse: homePulse, needTotal: needTotal, stampDay: stampDay, milestones: milestones, releaseHero: releaseHero, platformKpis: platformKpis, healthDot: healthDot,
    sparkSvg: sparkSvg, decisionStack: decisionStack, waitingOnYou: waitingOnYou, releaseRows: releaseRows, releaseTimeline: releaseTimeline, readinessBox: readinessBox,
    lyricsState: lyricsState, adsPins: adsPins, runningNow: runningNow, creativePlot: creativePlot,
    songVisits: songVisits,
    bestPostHtml: bestPostHtml, noteView: noteView, noteRowHtml: noteRowHtml, uploadSlots: uploadSlots, lyricsDiff: lyricsDiff, lukeSees: lukeSees,
    homeHtml: homeHtml, kpiHtml: kpiHtml
  };
  api.needCardHtml = needCardHtml; api.needFacts = needFacts; api.needEmailText = needEmailText; /* v18 */
  root.HQLook = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
