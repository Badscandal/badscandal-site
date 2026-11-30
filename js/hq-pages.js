/* BADSCANDAL HQ · the Pages section (11 Nov 2026): everything /admin used to show per page. Moved here
   from js/admin.js when /admin became part of /hq (/admin now 301s to /hq). Talks to the SAME,
   unchanged endpoints: GET /api/admin/data (the numbers), GET /api/admin/csv (the visit log
   download). The login, the range shared with Songs, and the helpers come from js/hq.js (window.HQ).
   Hand-rolled: no libraries, charts are plain SVG. Bots are hidden by default ("Show everyone" asks
   for bots=1).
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
  var GREY = "#5A5A5A", GREEN = "#1ED760";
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
  function keptFirst(q) {
    if (data && shownQ === q) return false;
    var k = (HQ.rangeKept && HQ.rangeKept("pages", q)) || HQ.kept("bs_hq_last_pages", q);
    if (!k) return false;
    put(k.j, q, true);
    return true;
  }
  function ask(q) {
    if (asks[q]) return asks[q];
    return (asks[q] = HQ.getJSON("/api/admin/data?" + q).then(function (res) {
      delete asks[q];
      if (res.s === 200 && res.j && HQ.rangeKeep) {
        var j = cut(res.j, KEPT_LOG);
        HQ.rangeKeep("pages", q, j);
        /* asked with no page named (the first numbers of a visit): they are also the answer for the page they opened */
        if (res.j.link && /(^|&)link=(&|$)/.test(q)) HQ.rangeKeep("pages", q.replace(/(^|&)link=(?=&|$)/, "$1link=" + encodeURIComponent(res.j.link)), j);
      }
      return res;
    }, function (e) { delete asks[q]; throw e; }));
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
  function dayLabel(d, short) {
    var dt = new Date(d + "T12:00:00Z");
    var wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getUTCDay()];
    return short ? String(dt.getUTCDate()) : wd + " " + dt.getUTCDate();
  }
  function longDay(d) {
    return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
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
  function load(quiet) {
    var q = query();
    if (loading && askingQ === q) { again = true; return asking || Promise.resolve(); }
    loading = true; outOfDate = false; askingQ = q; again = false;
    var hadKept = onScreen() ? keptFirst(q) : false;
    /* dimmed only when somebody asked for other numbers and there is nothing of them to show yet */
    $("pgBody").classList.toggle("busy", !quiet && !!data && !hadKept);
    var mine = asking = ask(q).then(function (res) {
      /* another page or range was picked meanwhile: this answer is kept (ask), not drawn; the newer request draws */
      if (askingQ !== q || asking !== mine) return;
      loading = false; asking = null;
      $("pgBody").classList.remove("busy");
      if (HQ.authFail(res)) { outOfDate = true; return; }
      if (res.s !== 200) {
        outOfDate = true;
        var old = HQ.kept("bs_hq_last_pages", q);
        if (old && !data) put(old.j, q, true);
        HQ.net("pages", "Couldn't load the Pages numbers (" + res.s + ").", old && old.at);
        return;
      }
      HQ.net("pages", null);
      HQ.showShell();
      HQ.keep("bs_hq_last_pages", q, cut(res.j, 400));
      /* the numbers on the page are this question's and the fresh ones are the very same: the page is left as it is */
      if (data && shownQ === q && shownJson && sig(res.j) === shownJson) { data = res.j; fromKept = false; } else put(res.j, q, false);
      if (again) { again = false; return load(false); }
    }).catch(function () {
      if (askingQ !== q || asking !== mine) return;
      loading = false; asking = null; outOfDate = true;
      $("pgBody").classList.remove("busy");
      var old = HQ.kept("bs_hq_last_pages", q);
      if (old && !data) put(old.j, q, true);
      HQ.net("pages", "offline", old && old.at);
    });
    return asking;
  }
  /* Pages has just been shown: the kept copy at once, and fresh numbers if the ones here are out of date */
  function need() {
    keptFirst(query());
    if (outOfDate && !loading) load(true);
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
  $("seg").addEventListener("click", function (ev) {
    var b = ev.target.closest("button");
    if (!b) return;
    state.unit = b.getAttribute("data-u");
    [].forEach.call($("seg").children, function (x) { x.classList.toggle("on", x === b); });
    drawSeries();
  });
  $("logTools").addEventListener("click", function (ev) {
    var c = ev.target.closest(".chip");
    if (!c) return;
    state.filter = c.getAttribute("data-f");
    [].forEach.call(document.querySelectorAll("#logTools .chip"), function (x) { x.classList.toggle("on", x === c); });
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

  window.addEventListener("resize", function () { if (data) { clearTimeout(window.__rs); window.__rs = setTimeout(drawSeries, 150); } });

  /* ---------- render ---------- */
  function render() {
    var sel = $("link");
    sel.innerHTML = data.links.map(function (l) { return '<option value="' + esc(l.id) + '"' + (l.id === data.link ? " selected" : "") + ">" + esc(l.title) + "</option>"; }).join("");
    var cur = data.links.filter(function (l) { return l.id === data.link; })[0];
    if (cur && cur.cover) $("pickImg").src = cur.cover;
    $("tHumans").classList.toggle("on", !state.bots);
    $("tBots").classList.toggle("on", state.bots);
    $("botN").textContent = fmt((data.hidden || {}).visits || 0);
    banner(data.bots ? "Showing bots too: every number below includes the " + fmt(data.hidden.visits) + " bot visits. <button class=\"ghost\" id=\"hideBots\" type=\"button\">Humans only</button>" : "", true);
    /* 29 Nov 2026: the picker's dot says whether the page it now shows is live (js/hq.js drawPickDot) */
    if (HQ.pickDot) HQ.pickDot();
    drawKpis(); drawFunnel(); drawSeries(); drawBreakdowns(); drawSpeed(); drawMeta(); drawCpt(); fillFilters(); drawLog();
  }

  /* the cost per tap KPI for the picked page (every song's ad spend is further down, in Ad spend per song) */
  function drawCpt() {
    var sp = data.spend;
    $("cptCard").classList.toggle("muted", !(sp && sp.connected && !sp.error));
    if (!sp || !sp.connected || sp.error) {
      $("kCpt").textContent = "–";
      $("dCpt").textContent = !sp ? "no ads on this page" : sp.error ? "Meta spend: " + sp.error : "Meta spend not connected";
      return;
    }
    $("kCpt").innerHTML = sp.song.cpt == null ? "–" : esc(HQ.money(sp.song.cpt, sp.currency));
    $("dCpt").textContent = HQ.money(sp.song.spend, sp.currency) + " spent · " + fmt(sp.song.taps) + " real taps";
  }

  function noAdSpend() {
    var sp = data && data.spend;
    return !(sp && sp.connected && !sp.error && sp.song && Number(sp.song.spend) > 0);
  }

  function delta(cur, prev, isRate) {
    if (noAdSpend()) return "";
    if (cur == null || prev == null || data.range === "all") return ""; /* All time has no period before it */
    var vs = "<em> vs " + (data.range === "today" ? "yesterday by this time" : "previous " + (data.days === 1 ? "day" : data.days + " days")) + "</em>";
    if (isRate) {
      var pts = (cur - prev) * 100;
      if (!prev && !cur) return "";
      return '<span class="' + (pts >= 0 ? "up" : "dn") + '">' + (pts >= 0 ? "+" : "") + pts.toFixed(1) + " pts</span>" + vs;
    }
    if (!prev) return cur ? '<span class="up">new</span>' + vs : "";
    var ch = (cur - prev) / prev * 100;
    return '<span class="' + (ch >= 0 ? "up" : "dn") + '">' + (ch >= 0 ? "+" : "") + ch.toFixed(0) + "%</span>" + vs;
  }

  function mountChart(id, values, opts) {
    var el = $(id);
    if (!el || !window.HQChart) return;
    var hour = data.spark && data.spark.unit === "hour";
    var rows = hour ? ((data.series && data.series.hour) || []) : ((data.series && data.series.day) || []);
    var series = (values || []).map(function (v, i) {
      var r = rows[i] || {};
      if (hour) return { label: String(r.h == null ? i : r.h).padStart(2, "0") + ":00", v: v };
      return { d: r.d || "", v: v };
    });
    el.innerHTML = HQChart.html(series, opts) || "";
  }

  function drawKpis() {
    var k = data.kpis, p = k.prev;
    $("kTaps").textContent = fmt(k.taps);
    $("kVisits").textContent = fmt(k.visits);
    $("kUnique").textContent = fmt(k.unique);
    $("kCtr").innerHTML = k.ctr == null ? "–" : (k.ctr * 100).toFixed(1) + "<small>%</small>";
    $("dTaps").innerHTML = delta(k.taps, p.taps);
    $("dVisits").innerHTML = delta(k.visits, p.visits);
    $("dUnique").innerHTML = delta(k.unique, p.unique);
    $("dCtr").innerHTML = k.ctr == null || p.ctr == null ? "" : delta(k.ctr, p.ctr, true);
    mountChart("sTaps", data.spark.taps, { label: "Spotify taps", totals: true, tone: "spot" });
    mountChart("sVisits", data.spark.visits, { label: "Visits", totals: true });
    mountChart("sUnique", data.spark.unique || data.spark.visits, { label: "People", totals: true });
    mountChart("sCtr", data.spark.ctr, { label: "Click-through", totals: false, format: "rate" });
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
    var names = { apple: "Apple", youtube: "YouTube", deezer: "Deezer", amazon: "Amazon", soundcloud: "SoundCloud", instagram: "Instagram", tiktok: "TikTok", email: "Email" };
    $("stores").hidden = !f.other; /* song pages are Spotify-only; the home page also has other links */
    $("stores").innerHTML = Object.keys(names).map(function (k) { return names[k] + "<b>" + fmt(f.stores[k] || 0) + "</b>"; }).join("");
    $("ctr1").textContent = pct(data.kpis.ctr);
    $("ctr2").textContent = pct(data.kpis.ctrUnique);
  }

  /* Grouped bars, one axis (people). Day view for multi-day ranges, hour-of-day otherwise. */
  function drawSeries() {
    if (!data) return;
    var svg = $("ts"), tip = $("tip");
    tip.hidden = true;
    var unit = data.days === 1 ? "hour" : state.unit;
    [].forEach.call($("seg").children, function (x) { x.classList.toggle("on", x.getAttribute("data-u") === unit); });
    $("seg").hidden = data.days === 1;
    $("tsSub").textContent = unit === "hour" ? (data.days === 1 ? "By hour, São Paulo time." : "By hour of day, all " + data.days + " days added up. São Paulo time.") : "Per day, São Paulo time.";
    var rows = unit === "hour"
      ? data.series.hour.map(function (r) { return { label: String(r.h).padStart(2, "0"), tip: String(r.h).padStart(2, "0") + ":00–" + String(r.h).padStart(2, "0") + ":59", v: r.v, t: r.t }; })
      : data.series.day.map(function (r) { return { label: dayLabel(r.d, data.days > 10), tip: longDay(r.d), v: r.v, t: r.t }; });
    var W = Math.round(svg.getBoundingClientRect().width) || 640, H = W < 500 ? 230 : 220, L = 44, B = 28, T = 10;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var mx = Math.max.apply(0, rows.map(function (r) { return Math.max(r.v, r.t); }).concat([1]));
    var step = Math.pow(10, Math.floor(Math.log10(mx)));
    var nice = [1, 2, 2.5, 5, 10].map(function (m) { return m * step; }).filter(function (s) { return mx / s <= 5; })[0] || step * 10;
    var top = Math.ceil(mx / nice) * nice, ph = H - B - T, cw = (W - L) / rows.length, out = "";
    for (var g = 0; g <= top; g += nice) {
      var y = H - B - g / top * ph;
      out += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#1F1F1F"/>' +
        '<text x="' + (L - 8) + '" y="' + (y + 3.5) + '" fill="#6E6E6E" font-family="DM Mono,monospace" font-size="13" text-anchor="end">' + fmt(g) + "</text>";
    }
    var every = Math.ceil(rows.length / Math.max(4, Math.floor((W - L) / 34)));
    var bw = Math.max(2, Math.min(22, cw * 0.32));
    function bar(x, h, color) {
      if (h <= 0) return "";
      var r = Math.min(4, bw / 2, h);
      return '<path d="M' + x + " " + (H - B) + "V" + (H - B - h + r) + "q0 -" + r + " " + r + " -" + r + "h" + (bw - 2 * r) + "q" + r + " 0 " + r + " " + r + "V" + (H - B) + 'Z" fill="' + color + '"/>';
    }
    rows.forEach(function (r, i) {
      var cx = L + i * cw + cw / 2;
      out += '<rect class="hit" data-i="' + i + '" x="' + (L + i * cw) + '" y="' + T + '" width="' + cw + '" height="' + ph + '" fill="#fff" opacity="0"/>';
      out += bar(cx - bw - 1, r.v / top * ph, GREY) + bar(cx + 1, r.t / top * ph, GREEN);
      if (i % every === 0) out += '<text x="' + cx + '" y="' + (H - 6) + '" fill="#8A8A8A" font-family="DM Mono,monospace" font-size="13" text-anchor="middle">' + esc(r.label) + "</text>";
    });
    svg.innerHTML = out;

    var card = svg.closest(".tile");
    function show(i) {
      var r = rows[i];
      if (!r) return;
      [].forEach.call(svg.querySelectorAll(".hit"), function (h) { h.setAttribute("opacity", +h.getAttribute("data-i") === i ? ".05" : "0"); });
      tip.innerHTML = '<div class="lbl">' + esc(r.tip) + "</div><b>" + fmt(r.v) + '</b> visits · <b style="color:#0a8a3a">' + fmt(r.t) + "</b> taps · " + pct(r.v ? r.t / r.v : null);
      tip.hidden = false;
      var sr = svg.getBoundingClientRect(), cr = card.getBoundingClientRect();
      var x = sr.left - cr.left + (L + i * cw + cw / 2) * (sr.width / W);
      var tw = tip.offsetWidth;
      tip.style.left = Math.max(8, Math.min(cr.width - tw - 8, x - tw / 2)) + "px";
      tip.style.top = (sr.top - cr.top + 4) + "px";
    }
    svg.onpointermove = svg.onpointerdown = function (ev) {
      var sr = svg.getBoundingClientRect(), x = (ev.clientX - sr.left) * (W / sr.width);
      show(Math.floor((x - L) / cw));
    };
    svg.onpointerleave = function (ev) { if (ev.pointerType === "mouse") { tip.hidden = true; [].forEach.call(svg.querySelectorAll(".hit"), function (h) { h.setAttribute("opacity", "0"); }); } };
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
    var mx = Math.max.apply(0, s.hist.concat([1]));
    $("hist").innerHTML = s.hist.map(function (n, i) {
      return '<i class="' + (i < 3 ? "f" : "") + '" style="height:' + (n / mx * 100).toFixed(1) + '%" title="' + (i < 10 ? (i / 10).toFixed(1) + "–" + ((i + 1) / 10).toFixed(1) + " s" : "1 s+") + ": " + n + '"></i>';
    }).join("");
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
    var ads = {}, ccs = {};
    data.log.forEach(function (r) { ads[adValue(r)] = adName(r); ccs[r.country] = 1; });
    $("fAd").innerHTML = '<option value="">Every source</option>' + Object.keys(ads).sort().map(function (a) {
      return '<option value="' + esc(a) + '"' + (a === state.fAd ? " selected" : "") + ">" + esc(ads[a]) + "</option>";
    }).join("");
    $("fCc").innerHTML = '<option value="">Every country</option>' + Object.keys(ccs).sort().map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.fCc ? " selected" : "") + ">" + esc(country(c)) + "</option>";
    }).join("");
    $("csv").href = "/api/admin/csv?" + query();
  }

  function drawLog() {
    var rows = data.log.filter(function (r) {
      if (state.filter === "yes" && !r.spotify) return false;
      if (state.filter === "no" && r.spotify) return false;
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
      var other = r.other.length ? '<div class="m">also ' + esc(r.other.join(", ")) + "</div>" : "";
      tb += "<tr><td class=\"num\">" + esc(time) + '</td><td><span class="vid">' + esc(r.visitor.slice(0, 4) + "…" + r.visitor.slice(-2)) + "</span>" + ret +
        "</td><td>" + esc(where) + "</td><td>" + esc(dev) + "</td><td>" + esc(adName(r)) + "</td><td>" + tap + "<small class=\"no\">" + esc(meta) + "</small>" + other +
        '</td><td class="num">' + (r.tapMs != null ? tapTime(r.tapMs) : '<span class="no">—</span>') + '</td><td class="num">' + (r.readyMs != null ? secs(r.readyMs) + " s" : "") + "</td></tr>";
      mb += '<div class="lr"><div><b>' + esc(where) + "</b> " + ret + '<div class="m">' + esc(time + " · " + dev + " · " + adName(r)) + "</div>" + other + "</div>" +
        '<div style="text-align:right">' + tap + '<div class="m">' + tapTime(r.tapMs) + "</div></div></div>";
    });
    $("logBody").innerHTML = tb || '<tr><td colspan="8" class="empty">No visits match.</td></tr>';
    $("mlog").innerHTML = mb || '<p class="empty">No visits match.</p>';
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
      var i = 0, FRESH = 5 * 60 * 1000;
      var step = function () {
        if (i >= ranges.length) return;
        var q = query(null, ranges[i++]), k = HQ.rangeKept("pages", q);
        if (k && Date.now() - k.at < FRESH) return step();
        ask(q).then(step, step);
      };
      step();
    },
    stop: function () { clearInterval(timer); },
  };
})();
