/* 19 Dec 2026. Page analytics belong to Ads. Keep the Pages measurements,
   charts and filters, with the current workspace's range and login lifecycle.
   No persistent report cache and no requests from Content or Farm. */
(function () {
  "use strict";
  var HQ = window.HQ;
  var $ = function (id) { return document.getElementById(id); };
  if (!HQ || !HQ.suite || !$("trafficPanel")) return;
  var esc = HQ.esc;
  var state = { link: "", unit: "day", filter: "all", fAd: "", fCc: "", shown: 50, bots: false };
  var data = null, comparison = null, period = "", ticket = 0, pending = false;
  var select = $("pagePick"), panel = $("trafficPanel"), status = $("trafficStatus");

  function query() {
    var q = new URLSearchParams(period);
    if (state.link) q.set("link", state.link);
    if (state.bots) q.set("bots", "1");
    if (HQ.sample) q.set("sample", "1");
    return q.toString();
  }
  function resetFilters() {
    state.filter = "all"; state.fAd = state.fCc = ""; state.shown = 50;
  }
  function clearReport() {
    data = null;
    $("pgBody").hidden = true;
    $("csv").removeAttribute("href");
    $("trafficPeriod").textContent = $("trafficExcluded").textContent = "";
    // Only the nodes filled by a report. Retain the controls, listeners and chosen page.
    ["logBody","mlog","logCount","logFoot","fAd","fCc","kTaps","kVisits","kUnique","kCtr","kCpt",
      "dTaps","dVisits","dUnique","dCtr","dCpt","sTaps","sVisits","sUnique","sCtr","sCpt","ts","tsSub",
      "funnel","ctr1","ctr2","platforms","byCreative","bGeo","bApp","bDev","bSrc","refs","hist",
      "spMed","spP90","spFast","spSlow","metaSub","mSent","mStack","mS","mN","mC","pageRows"]
      .forEach(function (id) { $(id).innerHTML = ""; });
  }
  function invalidate(logout) {
    ++ticket; pending = false; period = ""; comparison = null;
    panel.removeAttribute("aria-busy"); status.textContent = "";
    clearReport(); $("pageControls").hidden = true;
    if (logout) {
      state.link = ""; state.unit = "day"; state.bots = false; resetFilters();
      select.innerHTML = ""; $("pageCover").removeAttribute("src");
      ["pageLog","audience","comparePages","trafficBreakdown"].forEach(function (id) {
        var details = $(id);
        if (details) details.open = false;
      });
    }
  }
  function syncPicker() {
    var cur = data && data.links.find(function (l) { return l.id === state.link; });
    if (cur) {
      var options = data.links.map(function (l) {
        return '<option value="' + esc(l.id) + '">' + esc(l.title) + '</option>';
      }).join("");
      if (select.innerHTML !== options) select.innerHTML = options;
      select.value = cur.id;
      var cover = $("pageCover");
      if (cur.cover && /^\/(?![\/\\])/.test(cur.cover)) {
        if (cover.getAttribute("src") !== cur.cover) cover.setAttribute("src", cur.cover);
        cover.hidden = false;
      } else cover.hidden = true;
      var live = window.HQLib.pageLive(cur);
      $("pageState").className = live.cls;
      $("pageState").title = live.words;
      $("pageState").setAttribute("aria-label", live.words);
      $("pageControls").hidden = false;
    }
    ["peopleOnly","allTraffic"].forEach(function (id, i) {
      var selected = !!i === state.bots;
      $(id).classList.toggle("on", selected);
      $(id).setAttribute("aria-pressed", String(selected));
    });
  }
  function matches(j) {
    var p = new URLSearchParams(period);
    return j && Array.isArray(j.links) && j.links.some(function (l) { return l.id === j.link; }) &&
      (!state.link || j.link === state.link) && !!j.bots === state.bots && !!j.sample === !!HQ.sample &&
      j.range === p.get("range") && j.from && j.to && j.days > 0 &&
      (j.range !== "custom" || (j.from === p.get("from") && j.to === p.get("to"))) &&
      j.kpis && j.spark && j.funnel && j.series && j.speed && j.meta && Array.isArray(j.log);
  }
  function load(params, force) {
    var range = params.toString();
    if (!range || (pending && !force && period === range)) return;
    if (period !== range) { period = range; comparison = null; resetFilters(); }
    var id = ++ticket, fresh = !matches(data);
    if (fresh) { clearReport(); status.textContent = "Loading page visits…"; }
    var q = query();
    pending = true;
    panel.setAttribute("aria-busy", "true");
    return HQ.getJSON("/api/admin/data?" + q).then(function (res) {
      if (id !== ticket) return;
      if (res && (res.s === 401 || res.s === 403)) {
        invalidate(true);
        if (HQ.authFail) HQ.authFail(res);
        return;
      }
      if (!res || res.s !== 200 || !matches(res.j)) throw Error("Page report unavailable");
      // A routine refresh must not reset a chart reader, an open visit filter
      // or keyboard focus when only the generation timestamp changed.
      if (!fresh && data && JSON.stringify(Object.assign({}, data, {generated:res.j.generated})) === JSON.stringify(res.j)) return;
      data = res.j;
      state.link = data.link;
      syncPicker();
      draw();
      $("pgBody").hidden = false;
      status.textContent = "";
    }).catch(function () {
      if (id !== ticket) return;
      clearReport();
      status.innerHTML = 'Page visits unavailable. <button class="copybtn" type="button" id="retryTraffic">Try again</button>';
    }).finally(function () {
      if (id === ticket) { pending = false; panel.removeAttribute("aria-busy"); }
    });
  }
  function choose(link, all) {
    if (!period || (link === state.link && all === state.bots)) return;
    state.link = link; state.bots = all;
    resetFilters(); syncPicker();
    load(period, true);
  }
  function compare(overview) {
    comparison = overview;
    if (data) drawComparison();
  }
  function drawComparison() {
    var o = comparison;
    var ready = o && o.range === data.range && o.from === data.from && o.to === data.to &&
      Array.isArray(o.pages) && o.pages.length && !!o.sample === !!HQ.sample;
    $("comparePages").hidden = !ready;
    if (!ready) { $("pageRows").innerHTML = ""; return; }
    var rows = '<div class="page-row"><span>Song</span><span>Visits</span><span>Spotify taps</span><span>CTR</span></div>';
    rows += o.pages.map(function (r) {
      var current = state.link === r.id;
      var rate = pct(r.visits ? r.taps / r.visits : null);
      var label = r.title + ", " + fmt(r.visits) + " visits, " + fmt(r.taps) + " Spotify taps, " + rate + " click-through";
      return '<button type="button" class="page-row" data-choose-page="' + esc(r.id) + '" aria-label="' + esc(label) +
        '" aria-current="' + current + '"><strong>' + esc(r.title) + '</strong><span>' + fmt(r.visits) +
        '</span><b>' + fmt(r.taps) + '</b><span>' + rate + '</span></button>';
    }).join("");
    if ($("pageRows").innerHTML !== rows) $("pageRows").innerHTML = rows;
  }
  function draw() {
    var day = window.HQLib.day;
    $("trafficPeriod").textContent = day(data.from) + (data.days > 1 ? " – " + day(data.to) : "") + " · São Paulo";
    var hidden = data.hidden.visits;
    $("trafficExcluded").textContent = hidden ? fmt(hidden) + " automated or test " + (hidden === 1 ? "visit " : "visits ") +
      (state.bots ? "included" : "excluded") : "";
    drawComparison(); drawKpis(); drawFunnel(); drawPlatforms(); drawSeries(); drawBreakdowns();
    drawSpeed(); drawMeta(); drawCpt(); fillFilters(); drawLog();
  }
  $("pageCover").addEventListener("error", function () { this.hidden = true; });
  select.addEventListener("change", function () { choose(select.value, state.bots); });
  $("peopleOnly").addEventListener("click", function () { choose(state.link, false); });
  $("allTraffic").addEventListener("click", function () { choose(state.link, true); });
  status.addEventListener("click", function (ev) { if (ev.target.id === "retryTraffic") load(period, true); });
  $("pageRows").addEventListener("click", function (ev) {
    var row = ev.target.closest("[data-choose-page]");
    if (!row) return;
    $("comparePages").open = false;
    select.focus({preventScroll:true});
    var picker = $("pageControls");
    if (picker.getBoundingClientRect().top < 70) picker.firstElementChild.scrollIntoView({block:"start"});
    choose(row.getAttribute("data-choose-page"), false);
  });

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
    "dc-town": "DC town", ua: "Automated browser", webdriver: "Script", headless: "Headless", notouch: "No touchscreen", hidden: "Never shown",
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
  /* the cost per tap KPI for the picked page (every song's ad spend is further down, in Ad spend per song) */
  function drawCpt() {
    var sp = data.spend;
    $("cptCard").classList.toggle("muted", !(sp && sp.connected && !sp.error));
    $("sCpt").innerHTML = "";
    if (!sp || !sp.connected || sp.error) {
      $("kCpt").textContent = "–";
      $("dCpt").textContent = !sp ? "No ads on this page" : sp.error ? "Meta spend unavailable" : "Meta spend not connected";
      return;
    }
    if (sp.song.spend > 0 && !/^[A-Z]{3}$/.test(sp.currency || "")) {
      $("kCpt").textContent = "–"; $("dCpt").textContent = "Missing spend currency"; return;
    }
    $("kCpt").textContent = sp.song.cpt == null ? "–" : HQ.money(sp.song.cpt, sp.currency);
    $("dCpt").textContent = sp.song.spend > 0
      ? HQ.money(sp.song.spend, sp.currency) + " spent · " + fmt(sp.song.taps) + " taps by people"
      : "No Meta spend for this song";
    /* 30 Nov 2026: its own chart, a day's spend ÷ that day's real taps. A day with no taps (or no spend) has no
       cost per tap: it is a gap in the line, never 0. A one-day range has no line (Meta's spend is by the day). */
    if (!window.HQChart || data.days === 1) return;
    var series = window.HQLib.cptSeries((data.series && data.series.day) || [], sp.days);
    $("sCpt").innerHTML = HQChart.html(series, { label: "Cost per tap", currency: sp.currency || "", unit: "a tap" }) || "";
  }

  /* the line under a big number. 30 Nov 2026: one rule for every card (HQLib.compare): a period before that is
     too small to compare gives the plain difference ("+2,427 vs the previous 7 days") or "New this week", and no
     percentage has more than three digits ("×24"). It read "+242700% vs previous 7 days" on a page one week old. */
  function delta(cur, prev, isRate) {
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
      : '<p class="empty">No visits for these dates. Try another page or date range.</p>';
    if ($("tapRates")) $("tapRates").hidden = !v && !f.spotify;
    $("ctr1").textContent = pct(data.kpis.ctr);
    $("ctr2").textContent = pct(data.kpis.ctrUnique);
  }

  /* Hide the comparison when Spotify is the only store on the page. */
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
    $("tsSub").textContent = unit === "hour" ? (data.days === 1 ? "Hourly · São Paulo" : "Hourly totals across " + data.days + " days · São Paulo") : "Daily · São Paulo";
    var rows = unit === "hour"
      ? data.series.hour.map(function (r) { var h = String(r.h).padStart(2, "0"); return { label: h + ":00", tip: h + ":00–" + h + ":59", vs: [r.v, r.t] }; })
      : data.series.day.map(function (r) { return { d: r.d, vs: [r.v, r.t] }; });
    $("ts").innerHTML = HQChart.html(rows, { kind: "bars", label: "Visits and Spotify taps " + (unit === "hour" ? "by hour" : "per day"), ratio: true,
      series: [{ unit: "visits", unit1: "visit", tone: "grey" }, { unit: "taps", unit1: "tap", tone: "spot" }] });
  }

  function breakdown(el, rows, name, opts) {
    opts = opts || {};
    if (!rows.length) { el.innerHTML = '<p class="empty">No data for these dates.</p>'; return; }
    var mx = Math.max.apply(0, rows.map(function (r) { return Math.max(r.v, r.t); }).concat(1));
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
    if ($("trafficBreakdown")) $("trafficBreakdown").hidden = !data.byAd.length && !data.byCountry.length;
    breakdown($("byCreative"), data.byAd, function (r) { return [adName(r), r.campaign ? r.campaign.toUpperCase() : r.kind === "untagged" ? "No campaign name on the link" : ""]; }, { best: true, max: 12 });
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
    // Daily totals can outlive individual visit details. Keep the CSV available.
    $("logCount").textContent = data.log.length ? fmt(data.logTotal) + (data.logTotal === 1 ? " visit" : " visits") : "No details available";
    $("fAd").hidden = $("fCc").hidden = !data.log.length;
    [].forEach.call(document.querySelectorAll("#logTools .chip"), function (chip) { chip.hidden = !data.log.length; });
  }

  function drawLog() {
    pressed(document.querySelectorAll("#logTools .chip"), "data-f", state.filter);
    var filtered = data.log.length > 0 && !!(state.fAd || state.fCc || state.filter !== "all");
    if ($("pgClear")) $("pgClear").hidden = !filtered;
    var rows = data.log.filter(function (r) {
      if (state.filter === "yes" && !window.HQLib.tappedAny(r)) return false;
      if (state.filter === "no" && window.HQLib.tappedAny(r)) return false;
      if (state.fAd && adValue(r) !== state.fAd) return false;
      if (state.fCc && r.country !== state.fCc) return false;
      return true;
    });
    var show = rows.slice(0, state.shown), tb = "", mb = "";
    show.forEach(function (r) {
      // The Tapped filter includes every store, even when there was no Spotify tap.
      var stores = (r.spotify ? ["Spotify"] : []).concat(r.other.map(window.HQLib.platformName));
      var tapped = window.HQLib.tappedAny(r);
      var storeNames = esc(stores.join(" · "));
      var none = '<span class="no">No tap</span>';
      var ret = (r.returning ? '<span class="ret">BACK</span>' : "") + (r.reloads ? '<span class="ret" title="reloaded within 30 min: counted once">×' + (r.reloads + 1) + "</span>" : "") +
        (r.bot ? '<span class="traffic-tag">' + esc(BOTS[r.bot] || r.bot) + "</span>" : "");
      var where = (r.city ? title(r.city) + ", " : "") + (r.country && r.country !== "xx" ? r.country.toUpperCase() : "?");
      var dev = (DEVICES[r.device] || [title(r.device)])[0] + " · " + (APPS[r.app] || [title(r.app)])[0];
      var time = (window.HQLib ? window.HQLib.day(r.time.slice(0, 10)) : r.time.slice(0, 10)) + " " + r.time.slice(11, 16); /* v18: no US dates */
      var meta = r.meta === true ? " · Spotify tap sent to Meta" : r.meta === false ? " · Spotify tap not sent to Meta" : "";
      var tap = tapped ? '<span class="yes">' + storeNames + '</span>' : none;
      tb += "<tr><td class=\"num\">" + esc(time) + '</td><td><span class="vid">' + esc(r.tag) + "</span>" + ret +
        "</td><td>" + esc(where) + "</td><td>" + esc(dev) + "</td><td>" + esc(adName(r)) + "</td><td>" + tap + "<small class=\"no\">" + esc(meta) + "</small>" +
        '</td><td class="num">' + (r.tapMs != null ? tapTime(r.tapMs) : '<span class="no">—</span>') + '</td><td class="num">' + (r.readyMs != null ? secs(r.readyMs) + " s" : '<span class="no">—</span>') + "</td></tr>";
      var ready = r.readyMs == null ? "" : " · Ready in " + secs(r.readyMs) + " s";
      var result = tapped ? '<span class="yes">Tapped</span>' : none;
      var storeLine = tapped ? '<div class="m">' + storeNames + '</div>' : "";
      var elapsed = (stores.length > 1 && r.tapMs != null ? "Spotify " : "") + tapTime(r.tapMs);
      mb += '<div class="lr"><div><b>' + esc(where) + "</b> " + ret + '<div class="m">' + esc(time + " · " + dev + " · " + adName(r)) + '</div><div class="m">' + esc(r.tag + ready + meta) + "</div>" + storeLine + "</div>" +
        '<div style="text-align:right">' + result + '<div class="m">' + elapsed + "</div></div></div>";
    });
    var empty = filtered ? "No matches. Clear filters to see all visits." : "No visit details for these dates.";
    $("logBody").innerHTML = tb || '<tr><td colspan="8" class="empty">' + empty + '</td></tr>';
    $("mlog").innerHTML = mb || '<p class="empty">' + empty + '</p>';
    $("more").hidden = rows.length <= state.shown;
    $("logFoot").textContent = !data.log.length ? "" : "Showing " + fmt(show.length) + " of " + fmt(rows.length) +
      (filtered ? " matching" : "") + (rows.length === 1 ? " visit" : " visits") +
      (data.logTotal > data.log.length ? " · Latest " + fmt(data.log.length) + " of " + fmt(data.logTotal) + " available here" : "");
  }

  window.HQTraffic = { load: load, compare: compare, invalidate: invalidate };
})();
