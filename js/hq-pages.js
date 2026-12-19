/* BADSCANDAL HQ · the Pages section (11 Nov 2026): everything /admin used to show per page. Moved here
   from js/admin.js when /admin became part of /hq (/admin now 301s to /hq). Talks to the SAME,
   unchanged endpoints: GET /api/admin/data (the numbers), GET /api/admin/csv (the visit log
   download). The login, the range shared with Songs, and the helpers come from js/hq.js (window.HQ).
   Hand-rolled: no libraries. Bots are hidden by default ("Show everyone" asks for bots=1).
   30 Nov 2026 (Luke: "improve the graphs site wide"): every chart here is the shared one (js/hq-chart.js): the
   four KPI lines with the period before as a faint dashed line and the card's own two numbers under them, a
   chart for Cost per tap, and the Visits vs Spotify taps bars and the speed bars (they were hand-drawn here).
   "vs the previous 7 days" is HQLib.compareLine: never a five-digit percentage.
   29 Nov 2026 (Luke): the Bots & you card is gone (Ad spend per song took its place, drawn by js/hq.js),
   and with it this page's "Don't count this device" button. Nothing about the counting changed: a
   browser already set (the bs_nostat cookie and localStorage flag) is still left out, and
   ?nostat=1 / ?nostat=0 on any of our pages still sets and clears it. The server keeps
   POST /api/admin/exclude; this page no longer calls it. */
(function () {
  "use strict";
  var HQ = window.HQ;
  var $ = function (id) { return document.getElementById(id); };
  var esc = HQ.esc;
  var state = { link: "", unit: "day", filter: "all", fAd: "", fCc: "", shown: 50, bots: false };
  try { var saved = JSON.parse(localStorage.getItem("bs_admin_view") || "{}"); if (saved.link) state.link = saved.link; } catch (e) {}
  /* "Humans only / Show everyone" is remembered on this device (Luke, 11 Nov 2026) */
  try { state.bots = localStorage.getItem("bs_hq_bots") === "1"; } catch (e) {}
  var data = null, timer = null, loading = false, again = false;
  /* 30 Nov 2026 (Luke: "make the whole hq app faster"): /api/admin/data is the slowest answer HQ has and only
     Pages reads it, so it is no longer asked for when HQ opens. It is asked for when Pages is shown (hq:view), on
     a link straight to #pages (js/hq.js asks for it first), and once after Home has drawn while the browser is
     idle (warm), so the tab opens on fresh numbers. This device's kept copy is drawn AT ONCE and the fresh
     numbers replace it quietly: no dimming, and nothing is drawn again when they are the same.
     outOfDate = the numbers shown are not this refresh's (a new range, the 5-minute refresh while another tab
     was up, nothing asked yet). */
  var outOfDate = true, fromKept = false, shownJson = "", asking = null;
  /* 30 Nov 2026 (Luke: "the part of the site that's slow is when switching between all time / today / yesterday /
     custom etc. On Spotify for Artists it's so fast"): every answer is kept under its own question (this page,
     this range, humans or everyone: HQ.rangeKeep, in memory and on this device), so a switch draws the last
     numbers for THAT page and range at once, nothing dimmed, and the fresh ones replace them quietly, only if
     they differ. One request per question at a time (asks); a switch never waits for the request of the range
     before it, whose answer is kept but not drawn. shownQ = the question whose numbers are on the page;
     askingQ = the one being waited for. */
  var asks = {}, shownQ = "", askingQ = "", KEPT_LOG = 150;
  function onScreen() { return !document.body.classList.contains("ws-on") && document.body.getAttribute("data-view") === "pages"; }
  function cut(j, n) { return j && j.log && j.log.length > n ? Object.assign({}, j, { log: j.log.slice(0, n) }) : j; }
  /* what makes two answers "the same numbers": everything but the moment they were made (the log by its newest rows) */
  function sig(j) { return HQ.stable ? HQ.stable(cut(j, KEPT_LOG)) : ""; }
  /* (the first numbers also say which page was opened: when they answered the question of the moment, they are
     still its answer after show() has filled that page in) */
  function put(j, q, kept) { var now = query() === q; show(j); fromKept = !!kept; shownQ = now ? query() : q; shownJson = sig(j); }
  /* this device's last good numbers for this very page and range, at once (unless they are what is drawn) */
  function usablePage(j) {
    return j && Array.isArray(j.links) && Array.isArray(j.log) && j.kpis && j.spark && j.funnel && j.meta;
  }
  function keptFirst(q) {
    if (data && shownQ === q) return false;
    var k = (HQ.rangeKept && HQ.rangeKept("pages", q)) || HQ.kept("bs_hq_last_pages", q);
    if (!k || !usablePage(k.j)) return false;
    put(k.j, q, true);
    return true;
  }
  function ask(q) {
    if (asks[q]) return asks[q];
    var pending = asks;
    return (pending[q] = HQ.getJSON("/api/admin/data?" + q).then(function (res) {
      delete pending[q];
      if (pending !== asks) return res;
      if (res.s === 200 && !usablePage(res.j)) return { s: 502 };
      if (res.s === 200 && res.j && HQ.rangeKeep) {
        var j = cut(res.j, KEPT_LOG);
        HQ.rangeKeep("pages", q, j);
        /* asked with no page named (the first numbers of a visit): they are also the answer for the page they opened */
        if (res.j.link && /(^|&)link=(&|$)/.test(q)) HQ.rangeKeep("pages", q.replace(/(^|&)link=(?=&|$)/, "$1link=" + encodeURIComponent(res.j.link)), j);
      }
      return res;
    }, function (e) { delete pending[q]; throw e; }));
  }

  /* ---------- helpers ---------- */
  function fmt(n) { return n == null ? "–" : Math.round(n).toLocaleString("en-US"); }
  function pct(r, digits) { return r == null || !isFinite(r) ? "–" : (r * 100).toFixed(digits == null ? 1 : digits) + "%"; }
  function secs(ms) { return ms == null ? "–" : (ms / 1000).toFixed(ms < 10000 ? 2 : 1); }
  /* time to tap: seconds, minutes past one minute, "10+ min" at the cap */
  function tapTime(ms) {
    if (ms == null) return "";
    if (ms >= 600000) return "10+ min";
    if (ms >= 60000) return Math.floor(ms / 60000) + "m " + String(Math.round(ms % 60000 / 1000)).padStart(2, "0") + "s";
    return secs(ms) + " s";
  }
  function title(slug) { return String(slug || "").replace(/[-_.]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  var regionNames = null;
  try { regionNames = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) {}
  function country(cc) {
    if (!cc || cc === "xx") return "Unknown";
    var up = cc.toUpperCase(), flag = "";
    if (/^[A-Z]{2}$/.test(up)) flag = String.fromCodePoint(0x1f1a5 + up.charCodeAt(0), 0x1f1a5 + up.charCodeAt(1)) + " ";
    var name = up;
    try { name = regionNames ? regionNames.of(up) : up; } catch (e) {}
    return flag + name;
  }
  var APPS = { instagram: ["Instagram", "in-app"], facebook: ["Facebook", "in-app"], messenger: ["Messenger", "in-app"],
    threads: ["Threads", "in-app"], tiktok: ["TikTok", "in-app"], snapchat: ["Snapchat", "in-app"], x: ["X", "in-app"],
    linkedin: ["LinkedIn", "in-app"], whatsapp: ["WhatsApp", "in-app"], safari: ["Safari", ""], chrome: ["Chrome", ""],
    samsung: ["Samsung Internet", ""], firefox: ["Firefox", ""], edge: ["Edge", ""], opera: ["Opera", ""],
    webview: ["Other app", "in-app"], other: ["Other", ""], unknown: ["Unknown", ""] };
  var BOTS = { "dc-meta": "Meta DC", "dc-aws": "Amazon DC", "dc-google": "Google DC", "dc-azure": "Microsoft DC", "dc-apple": "Apple preview",
    "dc-town": "DC town", ua: "Bot UA", webdriver: "Script", headless: "Headless", notouch: "No touchscreen", hidden: "Never shown",
    fasttap: "Too fast", synthetic: "Script click", me: "You", test: "Test", noact: "No interaction", "dc-city": "DC city" };
  var DEVICES = { iphone: ["iPhone", "iOS"], ipad: ["iPad", "iOS"], android: ["Android", "phone"], "android-tablet": ["Android", "tablet"],
    mac: ["Mac", "desktop"], windows: ["Windows", "desktop"], linux: ["Linux", "desktop"], chromeos: ["Chromebook", ""], other: ["Other", ""], unknown: ["Unknown", ""] };
  var SOURCES = { meta: "Meta ads", ig: "Instagram app", facebook: "Facebook app", tiktok: "TikTok app", direct: "Direct (no app or site)", google: "Google", x: "X" };
  function adName(r) { return r.adLabel || r.label || "Direct"; }
  /* the visit-log filter value for a row's source: "~direct", "~instagram", "~untagged", or the ad name */
  function adValue(r) { return r.adKind && r.adKind !== "ad" ? "~" + r.adKind : (r.ad || "~noname"); }
  function spNow() {
    try { return new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()); }
    catch (e) { return ""; }
  }
  function query(extra, range) {
    var q = HQ.rangeQuery(range);
    q.set("link", state.link || "");
    if (state.bots) q.set("bots", "1");
    if (extra) for (var k in extra) q.set(k, extra[k]);
    return q.toString();
  }
  function remember() { try { var v = JSON.parse(localStorage.getItem("bs_admin_view") || "{}"); v.link = state.link; localStorage.setItem("bs_admin_view", JSON.stringify(v)); } catch (e) {} }

  /* ---------- loading (refreshed with the rest of /hq: every 5 min while on screen) ---------- */
  /* quiet = nobody asked for other numbers (opening the tab, the warm-up): the page is not dimmed while the
     answer is on its way. One request at a time: a second ask while one is out goes after it. */
  var skeleton = $("pgLoading").innerHTML;
  function selection() {
    $("tHumans").classList.toggle("on", !state.bots);
    $("tBots").classList.toggle("on", state.bots);
    $("tHumans").setAttribute("aria-pressed", String(!state.bots));
    $("tBots").setAttribute("aria-pressed", String(state.bots));
    var cur = data && data.links.filter(function (l) { return l.id === state.link; })[0];
    $("pickImg").hidden = !(cur && cur.cover);
    if (cur && cur.cover) $("pickImg").src = cur.cover;
  }
  /* A cached answer is useful only for the selected page, dates and audience. */
  /* A selection-specific retry belongs here. A global Retry follows users to
     other tabs where it cannot reload this selection. */
  function unavailable(q) {
    outOfDate = true;
    var old = HQ.kept("bs_hq_last_pages", q);
    if (old && usablePage(old.j) && (!data || shownQ !== q)) put(old.j, q, true);
    var matches = data && shownQ === query();
    $("pgBody").hidden = !matches;
    if (!matches) { $("banner").hidden = true; $("botN").textContent = ""; }
    $("pgLoading").innerHTML = '<div class="pg-retry"><span role="status">' +
      (matches ? "Showing the last available numbers. Refresh failed." : "Couldn’t load numbers for this selection.") +
      '</span> <button class="ghost" type="button" data-pages-retry>Try again</button></div>';
    $("pgLoading").hidden = false;
    /* Hiding the long grid can move the retry behind the fixed phone header.
       Leave matching results undisturbed on a background refresh. */
    if (!matches && onScreen()) $("pgLoading").scrollIntoView({ block: "center" });
  }
  $("pgLoading").addEventListener("click", function (ev) {
    var retry = ev.target.closest("[data-pages-retry]");
    if (loading || !retry) return;
    var focused = retry === document.activeElement;
    load(false).then(function () {
      if (!focused || !onScreen() || document.activeElement !== document.body || $("shell").hidden) return;
      var again = $("pgLoading").hidden ? null : $("pgLoading").querySelector("[data-pages-retry]");
      var target = again || $("link");
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center" });
    });
  });
  function load(quiet) {
    var q = query();
    if (loading && askingQ === q) { again = true; return asking || Promise.resolve(); }
    loading = true; outOfDate = false; askingQ = q; again = false;
    var hadKept = onScreen() ? keptFirst(q) : false;
    selection();
    var matches = data && shownQ === query();
    var dim = !matches && !!data && !$("pgBody").hidden;
    if (!matches) {
      $("banner").hidden = true; $("botN").textContent = "";
      $("pgLoading").innerHTML = dim ? '<p role="status">Updating… Previous numbers shown below.</p>' : skeleton;
    } else if ($("pgBody").hidden || !$("pgLoading").hidden) render();
    $("pgBody").hidden = !matches && !dim;
    $("pgBody").inert = !!dim;
    $("pgLoading").hidden = !!matches;
    $("pgBody").classList.toggle("busy", dim || (!quiet && !!data && !hadKept));
    var mine = asking = ask(q).then(function (res) {
      /* another page or range was picked meanwhile: this answer is kept (ask), not drawn; the newer request draws */
      if (askingQ !== q || asking !== mine) return;
      loading = false;
      $("pgBody").classList.remove("busy"); $("pgBody").inert = false;
      if (HQ.authFail(res)) { asking = null; outOfDate = true; return; }
      if (res.s !== 200) {
        unavailable(q);
        asking = null;
        return;
      }
      HQ.showShell();
      HQ.keep("bs_hq_last_pages", q, cut(res.j, 400));
      /* the numbers on the page are this question's and the fresh ones are the very same: the page is left as it is */
      if (data && shownQ === q && shownJson && sig(res.j) === shownJson) { data = res.j; fromKept = false; } else put(res.j, q, false);
      asking = null;
      if (again) { again = false; return load(false); }
    }).catch(function () {
      if (askingQ !== q || asking !== mine) return;
      loading = false; asking = null; outOfDate = true;
      $("pgBody").classList.remove("busy"); $("pgBody").inert = false;
      unavailable(q);
    });
    return asking;
  }
  /* Pages has just been shown: the kept copy at once, and fresh numbers if the ones here are out of date */
  function need() {
    var q = query();
    keptFirst(q);
    if (loading ? askingQ !== q : outOfDate) load(true);
  }
  document.addEventListener("hq:view", function (ev) { if (ev && ev.detail && ev.detail.tab === "pages" && onScreen()) need(); });
  function show(j) {
    data = j; fromKept = false;
    if (!state.link) state.link = data.link;
    $("pgLoading").hidden = true; $("pgBody").hidden = false;
    render();
    /* 28 Nov 2026 (HQ motion): the big numbers roll when they are new or changed (another page, another range);
       the same numbers again do nothing (js/hq-numbers.js) */
    if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan($("pages"));
  }
  function banner(msg, html) { $("banner").hidden = !msg; if (html) $("banner").innerHTML = msg; else $("banner").textContent = msg; }

  /* ---------- controls (the date range is the one in the header) ---------- */
  $("link").addEventListener("change", function () { state.link = $("link").value; state.fAd = ""; state.fCc = ""; state.shown = 50; remember(); load(false); });
  function pressed(group, key, value) {
    [].forEach.call(group || [], function (x) {
      var on = x.getAttribute(key) === value;
      x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on));
    });
  }
  $("seg").addEventListener("click", function (ev) {
    var b = ev.target.closest("button");
    if (!b) return;
    state.unit = b.getAttribute("data-u");
    drawSeries();
  });
  if ($("logTools").insertAdjacentHTML) $("logTools").insertAdjacentHTML("beforeend",
    '<button type="button" id="pgClear" class="ghost" hidden>Clear filters</button>');
  $("logTools").addEventListener("click", function (ev) {
    if (ev.target.id === "pgClear") {
      state.fAd = state.fCc = $("fAd").value = $("fCc").value = "";
      state.filter = "all"; state.shown = 50; drawLog();
      var all = $("logTools").querySelector('[data-f="all"]');
      if (all) all.focus();
      return;
    }
    var c = ev.target.closest(".chip");
    if (!c) return;
    state.filter = c.getAttribute("data-f");
    state.shown = 50; drawLog();
  });
  $("fAd").addEventListener("change", function () { state.fAd = $("fAd").value; state.shown = 50; drawLog(); });
  $("fCc").addEventListener("change", function () { state.fCc = $("fCc").value; state.shown = 50; drawLog(); });
  $("more").addEventListener("click", function () { state.shown += 50; drawLog(); });
  function toggleBots(on) {
    state.bots = typeof on === "boolean" ? on : !state.bots; state.shown = 50;
    try { localStorage.setItem("bs_hq_bots", state.bots ? "1" : "0"); } catch (e) {}
    load(false);
  }
  $("tHumans").addEventListener("click", function () { if (state.bots) toggleBots(false); });
  $("tBots").addEventListener("click", function () { if (!state.bots) toggleBots(true); });
  $("banner").addEventListener("click", function (ev) { if (ev.target.id === "hideBots") toggleBots(false); });

  /* ---------- render ---------- */
  function render() {
    var sel = $("link");
    sel.innerHTML = data.links.map(function (l) { return '<option value="' + esc(l.id) + '"' + (l.id === data.link ? " selected" : "") + ">" + esc(l.title) + "</option>"; }).join("");
    selection();
    if (HQ.pickDot) HQ.pickDot();
    $("botN").textContent = fmt((data.hidden || {}).visits || 0);
    banner(data.bots ? "Showing bots too: every number below includes the " + fmt(data.hidden.visits) + " bot visits. <button class=\"ghost\" id=\"hideBots\" type=\"button\">Humans only</button>" : "", true);
    drawKpis(); drawFunnel(); drawPlatforms(); drawSeries(); drawBreakdowns(); drawSpeed(); drawMeta(); drawCpt(); fillFilters(); drawLog();
  }

  /* the cost per tap KPI for the picked page (every song's ad spend is further down, in Ad spend per song) */
  function drawCpt() {
    var sp = data.spend;
    $("cptCard").classList.toggle("muted", !(sp && sp.connected && !sp.error));
    $("sCpt").innerHTML = "";
    if (!sp || !sp.connected || sp.error) {
      $("kCpt").textContent = "–";
      $("dCpt").textContent = !sp ? "no ads on this page" : sp.error ? "Meta spend: " + sp.error : "Meta spend not connected";
      return;
    }
    $("kCpt").innerHTML = sp.song.cpt == null ? "–" : esc(HQ.money(sp.song.cpt, sp.currency));
    $("dCpt").textContent = HQ.money(sp.song.spend, sp.currency) + " spent · " + fmt(sp.song.taps) + " real taps";
    /* 30 Nov 2026: its own chart, a day's spend ÷ that day's real taps. A day with no taps (or no spend) has no
       cost per tap: it is a gap in the line, never 0. A one-day range has no line (Meta's spend is by the day). */
    if (!window.HQChart || data.days === 1) return;
    var series = window.HQLib.cptSeries((data.series && data.series.day) || [], sp.days);
    $("sCpt").innerHTML = HQChart.html(series, { label: "Cost per tap", currency: sp.currency || "", unit: "a tap" }) || "";
  }

  function noAdSpend() {
    var sp = data && data.spend;
    return !(sp && sp.connected && !sp.error && sp.song && Number(sp.song.spend) > 0);
  }

  /* the line under a big number. 30 Nov 2026: one rule for every card (HQLib.compare): a period before that is
     too small to compare gives the plain difference ("+2,427 vs the previous 7 days") or "New this week", and no
     percentage has more than three digits ("×24"). It read "+242700% vs previous 7 days" on a page one week old. */
  function delta(cur, prev, isRate) {
    if (noAdSpend()) return "";
    if (cur == null || prev == null || data.range === "all") return ""; /* All time has no period before it */
    var c = window.HQLib.compareLine(cur, prev, { rate: !!isRate, range: data.range, days: data.days });
    if (c.kind === "none") return "";
    if (c.kind === "new") return '<span class="up">' + esc(c.line) + "</span>";
    return '<span class="' + (c.dir === "down" ? "dn" : c.dir === "up" ? "up" : "") + '">' + esc(c.text) + "</span><em> " + esc(c.vs) + "</em>";
  }

  /* the hour it is now in São Paulo, when the range is Today: the hours still to come are not 0, they are not
     here yet (the line stops at now) */
  function lastHour() {
    if (data.range !== "today") return 23;
    var h = Number(spNow().slice(0, 2));
    return isFinite(h) && spNow() ? h : 23;
  }
  /* one KPI line. values = this period's readings (a day each, or an hour each for a one-day range); o.prev =
     the same for the period before (data.spark.prev, drawn dashed); o.now / o.before = the CARD'S two numbers
     for the row under the chart, so the row and the card always agree. */
  function mountChart(id, values, opts, o) {
    var el = $(id);
    if (!el || !window.HQChart) return;
    o = o || {};
    var hour = data.spark && data.spark.unit === "hour", upto = hour ? lastHour() : 23;
    var rows = hour ? ((data.series && data.series.hour) || []) : ((data.series && data.series.day) || []);
    var before = Array.isArray(o.prev) && data.range !== "all" ? o.prev : null;
    var series = (values || []).map(function (v, i) {
      var r = rows[i] || {}, p = before ? before[i] : null;
      if (hour) return { label: String(r.h == null ? i : r.h).padStart(2, "0") + ":00", v: i > upto ? null : v, p: i > upto ? null : p };
      return { d: r.d || "", v: v, p: p };
    });
    if (before) opts.prevLabel = data.range === "today" ? "Yesterday" : data.days === 1 ? "The day before" : data.days + " days before";
    if (o.now != null && o.before != null && data.range !== "all") opts.sum = { current: o.now, previous: o.before, days: data.days, range: data.range };
    el.innerHTML = HQChart.html(series, opts) || "";
  }

  function drawKpis() {
    var k = data.kpis, p = k.prev, sp = data.spark, was = sp.prev || {};
    $("kTaps").textContent = fmt(k.taps);
    $("kVisits").textContent = fmt(k.visits);
    $("kUnique").textContent = fmt(k.unique);
    $("kCtr").innerHTML = k.ctr == null ? "–" : (k.ctr * 100).toFixed(1) + "<small>%</small>";
    $("dTaps").innerHTML = delta(k.taps, p.taps);
    $("dVisits").innerHTML = delta(k.visits, p.visits);
    $("dUnique").innerHTML = delta(k.unique, p.unique);
    $("dCtr").innerHTML = k.ctr == null || p.ctr == null ? "" : delta(k.ctr, p.ctr, true);
    mountChart("sTaps", sp.taps, { label: "Spotify taps", unit: "taps", unit1: "tap", tone: "spot" }, { prev: was.taps, now: k.taps, before: p.taps });
    mountChart("sVisits", sp.visits, { label: "Visits", unit: "visits", unit1: "visit" }, { prev: was.visits, now: k.visits, before: p.visits });
    /* People per day do not add up to the card (someone who came on two days is one person): the row under the
       chart is the card's own count, not a sum of the line */
    mountChart("sUnique", sp.unique || sp.visits, sp.unique ? { label: "People", unit: "people", unit1: "person" } : { label: "Visits", unit: "visits", unit1: "visit" },
      { prev: sp.unique ? was.unique : was.visits, now: k.unique, before: p.unique });
    mountChart("sCtr", sp.ctr, { label: "Click-through", format: "rate" }, { prev: was.ctr, now: k.ctr, before: p.ctr });
  }

  function drawFunnel() {
    var f = data.funnel, v = f.visits || 0;
    var row = function (k, n, cls, base) {
      var w = v ? Math.max(1, n / v * 100) : 0;
      return '<div class="fun-row"><span class="k">' + k + '</span><div class="bar ' + cls + '" style="width:' + w.toFixed(1) + '%"></div>' +
        '<span class="n num">' + fmt(n) + (base ? "<small>" + pct(v ? n / v : null) + "</small>" : "") + "</span></div>";
    };
    $("funnel").innerHTML = v || f.spotify
      ? row("Visits", f.visits, "", false) + row("People", f.unique, "", true) + row("Spotify taps", f.spotify, "s", true) + (f.other ? row("Other stores", f.other, "o", true) : "")
      : '<p class="empty">No visits in this period yet.</p>';
    $("ctr1").textContent = pct(data.kpis.ctr);
    $("ctr2").textContent = pct(data.kpis.ctrUnique);
  }

  /* Platforms (19 Dec 2026): Spotify against the other apps on the page. Hidden when Spotify is the only one.
     It took the place of the small line of names that sat under the funnel. */
  function drawPlatforms() {
    var cur = data.links.filter(function (l) { return l.id === data.link; })[0] || {};
    var rows = window.HQLib.platformRows(data.funnel, cur.stores);
    $("platCard").hidden = !rows.length;
    var most = Math.max.apply(0, rows.map(function (r) { return r.n; }).concat(1));
    $("platforms").innerHTML = rows.map(function (r) {
      return '<div class="fun-row"><span class="k">' + esc(r.name) + '</span><div class="bar ' + (r.k === "spotify" ? "s" : "") + '" style="width:' + (r.n / most * 100).toFixed(1) + '%"></div>' +
        '<span class="n num">' + fmt(r.n) + "<small>" + pct(r.share) + "</small></span></div>";
    }).join("");
  }

  /* Grouped bars, one axis (people). Day view for multi-day ranges, hour-of-day otherwise.
     30 Nov 2026: drawn by the shared chart (round tops, round ticks, dates picked by the room, the same reader:
     hover, touch-scrub, arrows; "Sun 29 Nov · 52 visits · 18 taps · 34.6%"). It fills its card by itself, so
     the old redraw on every window resize is gone. */
  function drawSeries() {
    if (!data || !window.HQChart) return;
    var unit = data.days === 1 ? "hour" : state.unit;
    pressed($("seg").children, "data-u", unit);
    $("seg").hidden = data.days === 1;
    $("tsSub").textContent = unit === "hour" ? (data.days === 1 ? "By hour, São Paulo time." : "By hour of day, all " + data.days + " days added up. São Paulo time.") : "Per day, São Paulo time.";
    var rows = unit === "hour"
      ? data.series.hour.map(function (r) { var h = String(r.h).padStart(2, "0"); return { label: h + ":00", tip: h + ":00–" + h + ":59", vs: [r.v, r.t] }; })
      : data.series.day.map(function (r) { return { d: r.d, vs: [r.v, r.t] }; });
    $("ts").innerHTML = HQChart.html(rows, { kind: "bars", label: "Visits and Spotify taps " + (unit === "hour" ? "by hour" : "per day"), ratio: true,
      series: [{ unit: "visits", unit1: "visit", tone: "grey" }, { unit: "taps", unit1: "tap", tone: "spot" }] });
  }

  function breakdown(el, rows, name, opts) {
    opts = opts || {};
    if (!rows.length) { el.innerHTML = '<p class="empty">Nothing yet.</p>'; return; }
    var mx = Math.max.apply(0, rows.map(function (r) { return r.v || r.t; }));
    var best = -1;
    if (opts.best) {
      var bestRate = -1;
      rows.forEach(function (r, i) { if (r.kind === "ad" && r.v >= 20 && r.t / r.v > bestRate) { bestRate = r.t / r.v; best = i; } });
      if (rows.filter(function (r) { return r.kind === "ad" && r.v >= 20; }).length < 2) best = -1;
    }
    el.innerHTML = rows.slice(0, opts.max || 8).map(function (r, i) {
      var n = name(r);
      var v = Math.max(r.v, r.t);
      return '<div class="bd-row"><div class="bd-name" title="' + esc(n[0]) + '">' + esc(n[0]) + (n[1] ? "<small>" + esc(n[1]) + "</small>" : "") +
        (i === best ? '<span class="best">BEST</span>' : "") + "</div>" +
        '<div class="bd-val num"><b>' + fmt(r.t) + "</b> / " + fmt(r.v) + ' <span class="bd-ctr">' + pct(r.v ? r.t / r.v : null) + "</span></div>" +
        '<div class="bd-bars"><i class="t" style="width:' + (r.t / mx * 100).toFixed(1) + '%"></i><i class="v" style="width:' + (Math.max(0, v - r.t) / mx * 100).toFixed(1) + '%"></i></div></div>';
    }).join("");
  }

  function drawBreakdowns() {
    breakdown($("bAd"), data.byAd, function (r) { return [adName(r), r.campaign ? r.campaign.toUpperCase() : r.kind === "untagged" ? "No campaign name on the link" : ""]; }, { best: true, max: 12 });
    breakdown($("bGeo"), data.byCountry, function (r) { return [country(r.cc), r.city ? title(r.city) + (r.cities > 1 ? " +" + (r.cities - 1) : "") : ""]; }, { max: 10 });
    breakdown($("bApp"), data.byApp, function (r) { var a = APPS[r.k] || [title(r.k), ""]; return a; });
    breakdown($("bDev"), data.byDevice, function (r) { var a = DEVICES[r.k] || [title(r.k), ""]; return a; });
    breakdown($("bSrc"), data.bySource, function (r) { return [SOURCES[r.k] || r.k, ""]; });
    $("refs").innerHTML = data.refs.length ? "Referrers: " + data.refs.map(function (r) { return esc(r.k) + " <b>" + fmt(r.n) + "</b>"; }).join(" · ") : "";
  }

  function drawSpeed() {
    var s = data.speed;
    $("spMed").innerHTML = s.median == null ? "–" : secs(s.median) + "<small> s</small>";
    $("spP90").innerHTML = s.p90 == null ? "–" : secs(s.p90) + "<small> s</small>";
    /* 30 Nov 2026: the shared chart's bars (read a bar by hover, touch or the arrows; it was a title="" that a
       phone could not open). The first three (under 0.3 s) stay the lighter ones. Its own axis words are below it. */
    $("hist").innerHTML = window.HQChart ? HQChart.html(s.hist.map(function (n, i) {
      return { label: i < 10 ? (i / 10).toFixed(1) + "–" + ((i + 1) / 10).toFixed(1) + " s" : "1 s or more", vs: [n], hi: i < 3 };
    }), { kind: "bars", axes: false, label: "Visits by how fast the button was ready", series: [{ unit: "visits", unit1: "visit", tone: "grey" }] }) : "";
    $("spFast").textContent = s.fast.v ? pct(s.fast.t / s.fast.v) + " of " + fmt(s.fast.v) : "–";
    $("spSlow").textContent = s.slow.v ? pct(s.slow.t / s.slow.v) + " of " + fmt(s.slow.v) : "–";
  }

  function drawMeta() {
    var m = data.meta, total = m.sent + m.notSent;
    $("metaSub").textContent = "Of our " + fmt(total) + " counted Spotify taps.";
    $("mSent").innerHTML = total ? fmt(m.sent) + "<small> / " + fmt(total) + " · " + pct(m.sent / total, 0) + "</small>" : "–";
    $("mStack").innerHTML = total ? '<i style="width:' + (m.sent / total * 100) + '%;background:var(--spot)"></i><i style="width:' + (m.notSent / total * 100) + '%;background:var(--grey-mark)"></i>' : "";
    $("mS").textContent = fmt(m.sent);
    $("mN").textContent = fmt(m.notSent);
    $("mC").textContent = m.yes + m.no ? fmt(m.yes) + " / " + fmt(m.no) + " · " + pct(m.yes / (m.yes + m.no), 0) + " allow" : "–";
  }

  function fillFilters() {
    var ads = Object.create(null), ccs = Object.create(null);
    data.log.forEach(function (r) { ads[adValue(r)] = adName(r); ccs[r.country] = 1; });
    if (!(state.fAd in ads)) state.fAd = "";
    if (!(state.fCc in ccs)) state.fCc = "";
    $("fAd").innerHTML = '<option value="">Every source</option>' + Object.keys(ads).sort().map(function (a) {
      return '<option value="' + esc(a) + '"' + (a === state.fAd ? " selected" : "") + ">" + esc(ads[a]) + "</option>";
    }).join("");
    $("fCc").innerHTML = '<option value="">Every country</option>' + Object.keys(ccs).sort().map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.fCc ? " selected" : "") + ">" + esc(country(c)) + "</option>";
    }).join("");
    $("csv").href = "/api/admin/csv?" + query();
  }

  function drawLog() {
    pressed(document.querySelectorAll("#logTools .chip"), "data-f", state.filter);
    if ($("pgClear")) $("pgClear").hidden = !(state.fAd || state.fCc || state.filter !== "all");
    var rows = data.log.filter(function (r) {
      if (state.filter === "yes" && !window.HQLib.tappedAny(r)) return false;
      if (state.filter === "no" && window.HQLib.tappedAny(r)) return false;
      if (state.fAd && adValue(r) !== state.fAd) return false;
      if (state.fCc && r.country !== state.fCc) return false;
      return true;
    });
    var show = rows.slice(0, state.shown), tb = "", mb = "";
    show.forEach(function (r) {
      var tap = r.spotify ? '<span class="yes">Yes</span>' : '<span class="no">No</span>';
      var ret = (r.returning ? '<span class="ret">BACK</span>' : "") + (r.reloads ? '<span class="ret" title="reloaded within 30 min: counted once">×' + (r.reloads + 1) + "</span>" : "") +
        (r.bot ? '<span class="botTag">' + esc(BOTS[r.bot] || r.bot) + "</span>" : "");
      var where = (r.city ? title(r.city) + ", " : "") + (r.country && r.country !== "xx" ? r.country.toUpperCase() : "?");
      var dev = (DEVICES[r.device] || [title(r.device)])[0] + " · " + (APPS[r.app] || [title(r.app)])[0];
      var time = (window.HQLib ? window.HQLib.day(r.time.slice(0, 10)) : r.time.slice(0, 10)) + " " + r.time.slice(11, 16); /* v18: no US dates */
      var meta = r.meta === true ? " · Meta" : r.meta === false ? " · not to Meta" : "";
      var other = r.other.length ? '<div class="m">' + (r.spotify ? "also " : "tapped ") + esc(r.other.map(window.HQLib.platformName).join(", ")) + "</div>" : "";
      tb += "<tr><td class=\"num\">" + esc(time) + '</td><td><span class="vid">' + esc(r.visitor.slice(0, 4) + "…" + r.visitor.slice(-2)) + "</span>" + ret +
        "</td><td>" + esc(where) + "</td><td>" + esc(dev) + "</td><td>" + esc(adName(r)) + "</td><td>" + tap + "<small class=\"no\">" + esc(meta) + "</small>" + other +
        '</td><td class="num">' + (r.tapMs != null ? tapTime(r.tapMs) : '<span class="no">—</span>') + '</td><td class="num">' + (r.readyMs != null ? secs(r.readyMs) + " s" : "") + "</td></tr>";
      mb += '<div class="lr"><div><b>' + esc(where) + "</b> " + ret + '<div class="m">' + esc(time + " · " + dev + " · " + adName(r)) + "</div>" + other + "</div>" +
        '<div style="text-align:right">' + tap + '<div class="m">' + tapTime(r.tapMs) + "</div></div></div>";
    });
    var empty = data.log.length ? "No visits match these filters." : "No visits in this date range.";
    $("logBody").innerHTML = tb || '<tr><td colspan="8" class="empty">' + empty + '</td></tr>';
    $("mlog").innerHTML = mb || '<p class="empty">' + empty + '</p>';
    $("more").hidden = rows.length <= state.shown;
    $("logFoot").textContent = "Showing " + fmt(show.length) + " of " + fmt(rows.length) +
      (data.logTotal > data.log.length ? " (latest " + fmt(data.log.length) + " of " + fmt(data.logTotal) + " here; the CSV has every visit)" : "") +
      " · raw visits kept 90 days, then daily totals only";
  }

  window.HQPages = {
    load: function (first) { return load(first); },
    /* another range, Refresh, the 5-minute refresh. Only while Pages is on screen: otherwise the numbers are
       marked out of date and asked for when it is shown */
    reload: function () {
      state.shown = 50;
      if (!onScreen()) { outOfDate = true; return Promise.resolve(); }
      return load(!data || fromKept);
    },
    stale: function () { outOfDate = true; },
    /* once, when Home has drawn and the browser is idle (js/hq.js warmLater) */
    warm: function () { return outOfDate && !loading ? load(true) : Promise.resolve(); },
    /* 30 Nov 2026 (range speed): the picked page's numbers for the other ranges, asked for ahead, one at a time,
       and kept; nothing is drawn (js/hq.js prefetchRanges, after the page numbers of those ranges) */
    ahead: function (ranges) {
      var batch = asks, i = 0, FRESH = 5 * 60 * 1000;
      var step = function () {
        if (batch !== asks || i >= ranges.length) return;
        var q = query(null, ranges[i++]), k = HQ.rangeKept("pages", q);
        if (k && Date.now() - k.at < FRESH) return step();
        ask(q).then(step, step);
      };
      step();
    },
    /* Login replaces the shell. A response still in flight belongs to the old session. */
    stop: function () {
      clearInterval(timer);
      asks = {}; asking = null; loading = again = fromKept = false;
      data = null; shownQ = shownJson = askingQ = ""; outOfDate = true;
      state.fCc = state.fAd = ""; state.filter = "all"; state.shown = 50;
      $("pgBody").hidden = true; $("pgBody").inert = false; $("pgBody").classList.remove("busy");
      $("banner").hidden = true; $("pickImg").hidden = true; $("botN").textContent = "";
      $("link").innerHTML = ""; $("pgLoading").innerHTML = skeleton; $("pgLoading").hidden = false;
    },
  };
})();
