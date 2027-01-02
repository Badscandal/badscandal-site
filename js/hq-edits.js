/* HQ › Farm (js/hq-edits.js): the Farm workspace's screens. Home (what needs you, what each iPhone is doing, what is
   next, Settings and records), Accounts (one row per social account, each with its own page), Calendar (the farm's
   schedule, New post, moving and batch moving bookings) and Phones (the iPhone farm and the Mac mini).
   Server: /api/edits/* (netlify/functions/edits.mjs; the farm's routes under farm/*). Phone first: 44 px targets.
   ?sample=1 shows made-up data and saves nothing.
   History: this file began on 25 Nov 2026 as Social Farm › Edits (Review, Make, Jobs, then Ready to post / the
   Library). 28 Dec 2026 (Luke: "we can fully delete the old content section now (its currently hidden) its useless,
   we're going to aim to function more like pamba"): that Content workspace (Review, Library, Make, Jobs, Film
   downloads, Full screen) is deleted; it is in git history. New post still uses the Library's data (Ready videos,
   own uploads, caption drafts) through /api/edits/posts. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var TAB_KEY = "bs_hq_farmtab", SUB_KEY = "bs_hq_editstab";
  var state = { af: null, rp: null, sub: "home", mcOpen: true, overview: null, scores: null, posts: null, taking: {}, track: null, setup: null };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function sample() { return !!(window.HQ && window.HQ.sample); }
  function api(path) { return "/api/edits/" + path + (sample() ? (path.indexOf("?") < 0 ? "?" : "&") + "sample=1" : ""); }
  function get(path) {
    if (window.HQ && window.HQ.getJSON) return window.HQ.getJSON(api(path));
    return fetch(api(path), { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); });
  }
  /* 30 Nov 2026 (Luke: "make the whole hq app faster"): ONE request per answer at a time. Opening HQ in Social
     Farm asked for /api/edits/review twice (the list, and the red count on the switch): whoever asks while one
     is on its way shares it. */
  var asking = {};
  function once(path) {
    if (!asking[path]) {
      var task = asking[path] = get(path);
      var done = function () { if (asking[path] === task) asking[path] = null; };
      task.then(done, done);
    }
    return asking[path];
  }
  function post(path, body) {
    if (window.HQ && window.HQ.postJSON) return window.HQ.postJSON(api(path), body);
    return Promise.resolve({ s: 0, j: {} });
  }
  function inFarm() { return !!(window.HQWorkspace && (!window.HQWorkspace.ready || window.HQWorkspace.ready()) && window.HQWorkspace.current() === "farm"); }

  /* ---------- the Farm's own navigation ----------
     The Farm has its own bar (desktop: the left rail), the same look as BADSCANDAL's: Home · Accounts (key "farm": one
     row per social account, each with its own page) · Calendar (key "sched") · Phones (the iPhone farm and the Mac mini).
     state.sub is the area, remembered on this device (ACC_KEY).
     28 Dec 2026 (Luke: "we can fully delete the old content section now (its currently hidden) its useless, we're going
     to aim to function more like pamba"): Content (Review, Library, Make; off the bar since 26 Dec) is deleted. Its keys
     are only old places now (OLD_AREAS, and the older tab names in LEGACY): a link or a remembered place in them opens
     Farm, anything about a post the Calendar, the rest Home (farmOnly). An old saved "pages" or "setup" (the old Groups
     view) opens Home. */
  var AREAS = [["home", "Home"], ["farm", "Accounts"], ["sched", "Calendar"], ["phones", "Phones"]];
  var OLD_AREAS = ["review", "post", "make"];
  var ACC_AREAS = ["home", "farm", "sched", "phones"], ACC_KEY = "bs_hq_accarea";
  function isAccArea(a) { return ACC_AREAS.indexOf(a) >= 0; }
  function wsMode() { var W = window.HQWorkspace; return W && W.mode ? W.mode() : "content"; }
  /* the area fits the Farm: a place that is not a Farm area opens its remembered one, else Home */
  function fitMode() {
    var acc = wsMode() === "accounts";
    if (acc === isAccArea(state.sub)) return;
    var k = null; try { k = localStorage.getItem(acc ? ACC_KEY : SUB_KEY); } catch (e) {}
    var pl = placeOf(k);
    state.sub = pl && isAccArea(pl[0]) === acc ? pl[0] : "home";
  }
  var LEGACY = { ready: ["post", "ready"], posted: ["post", "done"], jobs: ["make", ""], setup: ["home", ""], pages: ["home", ""], today: ["review", ""], farm: ["review", ""], styles: ["post", "ready"] };
  function areaWord(a) { var x = AREAS.filter(function (y) { return y[0] === a; })[0]; return x ? x[1] : ""; }
  /* an area (or an old tab name) to [area, ""] */
  function placeOf(v) {
    return farmOnly(placeOf0(v));
  }
  function placeOf0(v) {
    if (AREAS.some(function (a) { return a[0] === v; }) || OLD_AREAS.indexOf(v) >= 0) return [v, ""];
    if (/^(waiting|done)$/.test(v || "")) return ["post", v];
    return LEGACY[v] || null;
  }
  /* 26 Dec 2026 (Luke: "remove the content section from HQ ... we only need the farm section"): a link or a remembered
     place in Content opens Farm: anything about a post opens Calendar, the rest Home. */
  function farmOnly(pl) {
    if (!pl || isAccArea(pl[0])) return pl;
    return [pl[0] === "post" ? "sched" : "home", ""];
  }
  function saveArea() {
    try { localStorage.setItem(ACC_KEY, state.sub); localStorage.setItem(TAB_KEY, "edits"); } catch (e) {}
  }
  // Share the compact touch layout with CSS, including after rotation.
  function phoneLayout() {
    return (!window.HQApp || window.HQApp.platform === "ios") && document.body &&
      window.getComputedStyle?.(document.body).getPropertyValue("--hq-phone").trim() === "1";
  }
  function phoneBounds() {
    var header = document.querySelector("#shell .hdr"), nav = $("farmNav");
    return { top:(header?.getBoundingClientRect().bottom || 0) + 8,
      bottom:Math.min(window.innerHeight, nav?.getBoundingClientRect().top || window.innerHeight) - 8 };
  }
  // Only an explicit trip from an Accounts list row has a return point.
  var accountOrigin = null;
  function accountButton(id) {
    return document.querySelector('.aclist .acmain[data-fmacc="' + CSS.escape(id) + '"]');
  }
  function returnToAccount(origin) {
    if (!origin || state.sub !== "farm" || !phoneLayout()) return;
    var filter = document.querySelector('.acfilt [aria-pressed="true"]');
    var row = state.alTab === origin.tab && accountButton(origin.id);
    var target = row || filter;
    if (!target) return;
    target.focus({preventScroll:true});
    var bounds = phoneBounds(), rect = target.getBoundingClientRect();
    var y = row ? Math.max(bounds.top, Math.min(origin.top, bounds.bottom - rect.height)) : bounds.top;
    window.scrollBy({top:rect.top - y, behavior:"instant"});
  }
  /* go to an area; to = an element id to bring into view once it is drawn */
  function setArea(v, part, to) {
    accountOrigin = null;
    var pl = placeOf(v) || ["home", ""];
    var was = state.sub;
    state.homeSet = pl[0] === "home" && /^fm(Learn|LearnSec|Numbers|Team|StartOver|Account)$/.test(to || ""); /* 23 Dec 2026: a link to something kept in Settings opens it */
    state.sub = pl[0];
    /* 8 Dec 2026: an area of the other half switches the top tab (state.sub is set first, so fitMode keeps it) */
    var W = window.HQWorkspace;
    if (W && W.select && W.current && W.current() === "farm" && isAccArea(state.sub) !== (wsMode() === "accounts")) W.select(isAccArea(state.sub) ? "accounts" : "farm");
    if (to === "fmLearn") state.learnOpen = true; /* 6 Dec 2026 (fix round): it stays open when the scores land */
    saveArea();
    stopVideos();
    draw(); loadSub(); navMark();
    if (was !== state.sub && !to) { try { window.scrollTo(0, 0); } catch (e) {} }
    if (to) bringIn(to, 0);
  }
  function bringIn(id, tries) {
    var el = $(id);
    if (el && el.scrollIntoView) { if (el.tagName === "DETAILS") el.open = true; el.scrollIntoView({ block: /^post-/.test(id) ? "center" : "start" }); return; }
    if ((tries || 0) < 10) setTimeout(function () { bringIn(id, (tries || 0) + 1); }, 250);
  }
  /* the bar's current item and its badges */
  function navMark() {
    var inSection = inFarm(), label = $("hqSection");
    if (label && inSection) label.textContent = areaWord(state.sub);
    [].forEach.call(document.querySelectorAll("#farmNav [data-farea]"), function (b) {
      if (inSection && b.getAttribute("data-farea") === state.sub) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    navBadges();
  }
  function badge(id, n, kind, label) {
    var c = $(id);
    if (!c) return;
    c.textContent = n ? String(n) : "";
    c.hidden = !n;
    c.className = "nbadge fmb-" + kind;
    if (label && n) c.setAttribute("aria-label", label); else c.removeAttribute("aria-label");
  }
  function navBadges() {
    /* Accounts v2: Home's number is what needs you (red when something is broken); Home redraws as answers land */
    var homeItems=homeNeeds();
    if(state.sub==="home")rememberNeeds(homeItems);
    var hn=needView(homeItems).shown;
    if (window.HQ && window.HQ.suite && state.farm && !state.farm.error && !state.farmStale) {
      document.dispatchEvent(new CustomEvent("hq:home", {detail:{count:hn.length}}));
    }
    badge("fmHomeDot", hn.length, hn.some(function (x) { return x.tone === "bad"; }) ? "red" : "warn", hn.length + (hn.length === 1 ? " thing needs you" : " things need you"));
    if (state.sub === "home") { var hm = $("fmHomeBody"); if (hm) replaceHome(hm); }
  }
  function applyTab() {
    var on = inFarm();
    if (!on) accountOrigin = null;
    var body = $("editsBody"), ws = $("wsBody");
    if (!body) return;
    body.hidden = !on;
    if (ws) ws.hidden = on;
    var nav = $("farmNav"); if (nav) nav.hidden = !on && !(window.HQ && window.HQ.suite);
    if (on) fitMode();
    if (on) load(); else stopVideos();
    navMark();
  }
  /* does the Farm's own Needs you / numbers (js/hq-workspaces.js) have a place on screen: Today or Pages */
  /* Only Home and Accounts use manually recorded history. */
  function wantsWs() { return inFarm() && (state.sub === "home" || state.sub === "farm") && !!$("editsBody") && !$("editsBody").hidden; }

  /* ---------- loading ---------- */
  function load() {
    var body = $("editsBody");
    if (!body) return;
    draw();
    once("overview").then(function (res) {
      if (!res || res.s === 401) { state.overview = { error: "Sign in to see the edits." }; drawOverview(); return; }
      state.overview = res.j || { error: "Couldn't load the edits." };
      drawOverview();
    }).catch(function () { state.overview = { error: "No connection. Try again in a moment." }; drawOverview(); });
    loadSub();
    /* Keep Library, Published and Home up to date from other areas. */
    loadPosts(); loadTracking();
    /* 6 Dec 2026 (Pages re-review #4): the styles and pages (small) on every area, so the Pages and Styles counts on the
       bar show without opening them */
    if (state.sub !== "farm" && state.sub !== "home") loadSetup();
  }
  function loadSub() {
    var sub = state.sub;
    if (sub === "home") once("scores").then(function (res) { state.scores = res && res.s === 200 ? res.j : null; learnPatch(); if (state.sub === "home") { var nm = $("fmFarmNums"); if (nm) nm.innerHTML = numbersHtml(); } }, function () {});
    if (sub === "farm" || sub === "home") loadSetup(); /* Accounts v2: the list is drawn from the records and the farm */
    if (sub === "home") askMe();
    if (sub === "phones" && state.mcOpen) loadMc(); /* 8 Dec 2026: the Mac mini box opens with Phones */
    /* 8 Dec 2026 (the iPhone farm): Farm, Schedule and Phones read the farm */
    if (sub === "farm" || sub === "sched" || sub === "phones" || sub === "home") loadFarm();
    if (sub === "farm" && state.facc) loadFacc(state.facc);
    /* Home and Accounts draw the workspace's own parts (the accounts, numbers, team) */
    if (sub === "home" || sub === "farm") wsDraw();
  }
  function wsDraw() { var W = window.HQWorkspace; if (W && W.need) W.need(); if (W && W.redraw) W.redraw(); }

  /* ---------- drawing ---------- */
  function missingCount() {
    var t = state.track;
    if (!t || !t.counts || t.error) return 0;
    var closed = (t.pages || []).reduce(function (n, page) {
      return n + (page.items || []).filter(function (item) { return item.state === "missing" && item.postState === "used"; }).length;
    }, 0);
    return Math.max(0, (Number(t.counts.missing) || 0) - closed);
  }
  /* the area's title and the notes above it */
  function topHtml() {
    var ov = state.overview, sub = state.sub;
    var subline = sub === "farm" ? '<p class="vsub" id="fmAccHead">' + esc(accHead()) + "</p>" : "";
    var h = '<div class="vhead fmhead"><h1>' + esc(areaWord(sub)) + "</h1>" + subline + "</div>";
    if (sample()) h += '<p class="ednote">Sample: made-up edits, no video, nothing is saved.</p>';
    if (ov && ov.drive && !ov.drive.ok) h += '<p class="ednote edwarn">' + esc(ov.drive.why) + "</p>";
    if (ov && ov.error) h += '<p class="ednote edwarn">' + esc(ov.error) + "</p>";
    return h;
  }
  /* WebKit can clamp the viewport to the top while it tears down a long list, even
     before replacement markup is laid out. Reserve its space until the new children
     are in place. If the result is shorter, let the browser clamp to its real end. */
  function replaceHere(node, html) {
    var active = document.activeElement;
    var refocus = active?.matches?.(".aclist .acmain[data-fmacc], [data-fmaccback], .acfilt [data-alpl], .actabs [data-actab], .cs-calendar .cs-head") &&
      node.contains(active) && phoneLayout();
    replaceContent(node, html);
    // Keep focus through report redraws without replaying a navigation scroll.
    if (!refocus) return;
    var same;
    if (active.matches(".cs-head")) {
      same = node.querySelector(".cs-calendar .cs-head");
      if (same) same.tabIndex = -1;
    } else if (active.hasAttribute("data-fmaccback")) same = node.querySelector("[data-fmaccback]");
    else if (active.hasAttribute("data-actab")) same = node.querySelector('.actabs [aria-selected="true"]');
    else {
      var id = active.getAttribute("data-fmacc");
      same = (id && accountButton(id)) || node.querySelector('.acfilt [aria-pressed="true"]');
    }
    if (same) same.focus({preventScroll:true});
  }
  function replaceContent(node, html) {
    var y = window.scrollY, x = window.scrollX || 0;
    if (!(y > 0) || !node.style || !node.getBoundingClientRect) { node.innerHTML = html; return; }
    var old = node.style.minHeight, height = node.getBoundingClientRect().height;
    if (height > 0) node.style.minHeight = Math.ceil(height) + "px";
    try { node.innerHTML = html; }
    finally { node.style.minHeight = old; }
    if (window.scrollY !== y && window.scrollTo) window.scrollTo({ left:x, top:y, behavior:"instant" });
  }
  function draw() {
    var body = $("editsBody");
    if (!body) return;
    stopVideos();
    replaceHere(body, '<div id="edTop">' + topHtml() + '</div><div id="edMain" class="fm-' + esc(state.sub) + '">' + mainHtml() + "</div>" +
      '<p class="edlive" id="edLive" aria-live="polite"></p>');
    if (state.sub === "home") { var W = window.HQWorkspace; if (W && W.redraw) W.redraw(); }
    navMark();
  }
  /* the overview landed */
  function drawOverview() { draw(); }
  /* ---------- Calendar search (14 Dec 2026): what was typed is kept per place; every word must be found ---------- */
  function ccQ(where) { return String((state.ccQ || {})[where] || "").toLowerCase().trim(); }
  function ccHas(text, q) { text = String(text || "").toLowerCase(); return q.split(/\s+/).every(function (w) { return text.indexOf(w) >= 0; }); }
  function ccFind(where, label) {
    return '<label class="cc-find"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.5 13.5 17 17"/></svg><input type="search" data-ccq="' + where + '" value="' + esc((state.ccQ || {})[where] || "") + '" placeholder="Search" aria-label="' + label + '" autocomplete="off" enterkeyhint="search"></label>';
  }
  /* a redraw under the search box gives the box its focus and caret back */
  function ccHold() { var a = document.activeElement; return a && a.hasAttribute && a.hasAttribute("data-ccq") ? { k: a.getAttribute("data-ccq"), a: a.selectionStart, b: a.selectionEnd } : null; }
  function ccBack(h) {
    var el = h && document.querySelector('[data-ccq="' + h.k + '"]');
    if (!el || !el.focus) return;
    el.focus({ preventScroll: true });
    try { el.setSelectionRange(h.a, h.b); } catch (e) {}
  }
  var ccT = 0;
  function ccTyped(ev) {
    var t = ev.target;
    if (!t || !t.hasAttribute || !t.hasAttribute("data-ccq") || !inFarm()) return;
    (state.ccQ = state.ccQ || {})[t.getAttribute("data-ccq")] = t.value;
    if (t.getAttribute("data-ccq") === "sched") state.csFocus = "";
    if (ev.isComposing) return;
    clearTimeout(ccT);
    ccT = setTimeout(function () { if (state.sub === "sched") farmPatch(); }, 160);
  }
  document.addEventListener("input", ccTyped);
  document.addEventListener("compositionend", ccTyped);
  /* How it's learning (was the Scores tab): one line, tap for the detail */
  function learnHtml() {
    var s = state.scores;
    if (!s) return '<p class="ednote">Loading…</p>';
    if (s.error || !s.total) return '<p class="dnone">No decisions yet.</p>';
    return '<details class="fold edlearn" id="fmLearn"' + (state.learnOpen ? " open" : "") + '><summary>How it\'s learning: ' + (s.rate == null ? "—" : esc(s.rate) + "%") + " approved · " + esc(s.total) + " decisions</summary>" + scoresHtml(s) + "</details>";
  }
  function learnPatch() { var el = $("edLearn"); if (el) el.innerHTML = learnHtml(); }
  /* the edit machine runs on the Mac mini (How it's learning's By model table) */
  function mac() { return !!(state.overview && state.overview.mode === "mac"); }
  function groupKeyOfStyle(st) { st = String(st || ""); return st === "anime-flow" ? "anime" : st === "stock-badgirl" ? "stock" : st === "hj-photo" ? "stock" /* 11 Dec 2026: her photos & videos are Female power (English) */ : /^movie-/.test(st) ? "movie" : ""; }

  /* the edit groups' names (an account's niche words use them) */
  var GROUPS_DEF = [{ key: "movie", label: "Movie edits", hint: "Portrait · 9:16" }, { key: "anime", label: "Anime Edits", hint: "Music or timed lyrics" }, { key: "stock", label: "Female power (English)", hint: "one toxic line over black-and-white stock, English" },
    /* 2 Jan 2027: the upload categories (netlify/lib/edits.mjs GROUPS upload: true) */
    { key: "couples", label: "Couples & romance", hint: "your own uploads: couples and romance" }, { key: "memes", label: "Memes", hint: "your own uploads: funny videos and memes" }];

  function tap() { try { if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8); } catch (e) {} }
  /* The Mac mini light (2 Dec 2026): offline after 90 s without a poll (the server works it out). */
  function hm(ms) { var d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }


  function songTitle(slug) {
    var s = ((state.overview && state.overview.songs) || []).filter(function (x) { return x.slug === slug; })[0];
    return s ? s.title : slug;
  }
  /* 6 Dec 2026 (Pages round, persona): readable names only in How it's learning. A variant like "ae-opus5" reads
     "made by Opus 5"; a key with no name is said in words ("warm-film" -> "Warm film"); a reference (a video id) has no
     name, so it is numbered and folded under Details */
  function styleWord(key) {
    var parts = String(key || "").split(" · ");
    var st = ((state.overview && state.overview.styles) || []).filter(function (x) { return x.key === parts[0]; })[0];
    var v = parts[1] ? /^ae-(.+)$/.exec(parts[1]) : null;
    return (st ? st.label : plainWord(parts[0])) + (parts[1] ? " (" + (v ? "made by " + modelWord(v[1]) : plainWord(parts[1])) + ")" : "");
  }
  function plainWord(key) { var w = String(key || "").replace(/[-_]+/g, " ").trim(); return w ? w.charAt(0).toUpperCase() + w.slice(1) : ""; }
  function modelWord(key) {
    var m = ((state.overview && state.overview.models) || []).filter(function (x) { return x.key === key; })[0];
    return m ? m.label : key === "opus5" ? "Opus 5" : key === "fable5" ? "Fable 5" : key;
  }
  /* "the-notebook-2004-1" -> "The Notebook (2004)" (the server's filmWords, short) */
  function filmWord(slug) {
    /* 7 Dec 2026 (Luke): old Bad girl edits say "storyblocks"; the footage is AI (MAGI) now */
    if (String(slug || "").toLowerCase() === "storyblocks") return "AI footage";
    var parts = String(slug || "").toLowerCase().split("-").filter(Boolean), tail = "";
    for (var i = 1; i < parts.length; i++) {
      if (/^(19|20)\d\d$/.test(parts[i])) { tail = " (" + parts[i] + ")"; parts.length = i; break; }
      if (/^s\d{1,2}e\d{1,3}$/.test(parts[i])) { tail = " " + parts[i].toUpperCase(); parts.length = i; break; }
    }
    return parts.map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ") + tail;
  }
  function table(title, rows, emptyWord, label) {
    if (!rows || !rows.length) return '<div class="wscard"><h3>' + esc(title) + '</h3><p class="dnone">' + esc(emptyWord || "No decisions yet.") + "</p></div>";
    return '<div class="wscard"><h3>' + esc(title) + '</h3><ul class="edrows">' + rows.map(function (r) {
      return "<li><span>" + esc(label ? label(r.key) : r.key) + "</span><b>" + (r.rate == null ? "—" : esc(r.rate) + "%") + '</b><i>' + esc(r.approved) + " ✓ · " + esc(r.rejected) + " ✗</i></li>";
    }).join("") + "</ul></div>";
  }
  function scoresHtml(s) {
    if (!s) return '<p class="ednote">Loading…</p>';
    if (s.error) return '<p class="ednote edwarn">' + esc(s.error) + "</p>";
    var h = '<div class="wscard"><h3>Approved</h3><p class="ednum">' + (s.rate == null ? "—" : esc(s.rate) + "%") + "</p><p>" + esc(s.approved) + " of " + esc(s.total) + " edits in the last 3 months.</p></div>";
    /* 6 Dec 2026 (Pages fix round): counted from each edit's recipe (the decision log has no style names), so it says so */
    h += table("By edit look", s.styles, "", styleWord).replace("</h3>", '</h3><p class="dmeta">What each edit was made as. Your style names (Movie edits 1…) aren\'t counted here.</p>');
    /* 2 Dec 2026: the Mac mini's edits, by who made them, which reference they copied, and the film */
    if ((s.models && s.models.length) || mac()) h += table("By model", s.models, "No Mac mini edits decided yet.", modelWord) + table("By film", s.films, "No decisions yet.", filmWord);
    h += table("By hook", s.hooks, "", plainWord) + table("By colour grade", s.grades, "", plainWord);
    if (s.refs && s.refs.length) { var rn = s.refs.map(function (r) { return r.key; }); h += '<details class="fold"><summary>Details: by reference video</summary>' + table("By reference video", s.refs, "", function (k) { return "Reference " + (rn.indexOf(k) + 1); }) + "</details>"; }
    /* Luke's typed words, newest first (✗ why he rejected, ✓ what he liked) */
    if (s.notes && s.notes.length) h += '<div class="wscard"><h3>Your notes</h3><ul class="edrows">' + s.notes.map(function (n) { return "<li><span>" + (n.choice === "approve" ? "✓ " : "✗ ") + esc(n.note) + "</span><i>" + esc([n.hook, n.grade].filter(Boolean).join(" · ")) + "</i></li>"; }).join("") + "</ul></div>";
    /* the old preset reasons (before 2 Dec 2026), kept as history: only rows that have a count */
    if (s.reasons && s.reasons.length) h += '<div class="wscard"><h3>Why rejected (before typed reasons)</h3><ul class="edrows">' + s.reasons.map(function (r) { return "<li><span>" + esc(r.label) + "</span><b>" + esc(r.n) + "</b></li>"; }).join("") + "</ul></div>";
    return h;
  }

  /* ---------- Ready: the videos New post chooses from (3 Dec 2026; read from /api/edits/posts) ---------- */
  // Reuse Calendar's destinations once per kind, even for a large Ready shelf.
  function readyAccounts() {
    var p = state.posts, seen = new Set(), ids = new Set();
    if (!uploadAvailable() || fz() !== "Europe/Dublin" || !Array.isArray(p?.items) ||
        !p.pages?.length || (p.me && p.me !== me().name)) return ids;
    p.items.forEach(function (it) {
      if (!it?.own || !it.canResumeBooking || !it.draft || it.planner?.shelf === "draft") return;
      var kind = JSON.stringify([it.family || bankKey(it), !!it.hers, it.ownPage]);
      if (seen.has(kind)) return;
      seen.add(kind);
      plannerPairs(it).forEach(function (pair) {
        var page = pair.tt.set;
        if (!pair.available || !groupPhoneReady(pair.tt, page) ||
            (pair.tt.page.notSet && !ownNiche(pair.tt.page))) return;
        ids.add(pair.tt.id);
        if (groupPhoneReady(pair.ig, page)) ids.add(pair.ig.id);
        if (pair.yt) ids.add(pair.yt.id);
      });
    });
    return ids;
  }
  var postRead = 0, uploadSession = 0;
  function loadPosts() {
    var mark=draftEpoch, read=++postRead;
    once("posts").then(function (res) {
      if(read!==postRead)return;
      if(mark!==draftEpoch){asking.posts=null;loadPosts();return;}
      if (res && res.s === 200 && res.j && res.j.items && (!me() || !res.j.me || res.j.me===me().name)) {
        state.posts = res.j;
        if (state.fMsg?.autoBatch) {
          var receipt = automaticJobs(state.posts).find(function (job) { return job.batch === state.fMsg.autoBatch; });
          if (receipt) {
            state.fMsg = null;
            if (receipt.booked && state.sub === "sched" && !document.hidden) loadFarm(true);
          }
        }
        if(window.HQCalendar)window.HQCalendar.counts(state.posts);
        // The schedule can arrive before the files that give its uploads titles.
        if(state.sub==="sched" && state.farm && !state.fBusy && !state.fEdit && !state.fMove && !state.fOpt &&
           !document.activeElement?.closest?.(".cs-calendar :is(input,textarea,select)"))farmPatch();
      } else if (!state.posts) state.posts = { error: (res && res.j && res.j.error) || "Couldn't read Ready to post." };
      navBadges();
      if(composer && !(state.up && state.up.busy) && !draftForms[composer.id])composerDraw();

    }, function () { if (read===postRead && !state.posts) state.posts = { error: "No connection. Try again in a moment." }; });
  }
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  /* 7 Dec 2026 (Make rework): one bank per GROUP (the server files each edit by its style) */
  function bankKey(it) { return it && it.group ? it.group : it && groupKeyOfStyle(it.style) ? groupKeyOfStyle(it.style) : "unsorted"; }
  /* the account groups an edit may go to: live groups that handle its style (7 Dec 2026, Accounts: a group may handle
     several; a page from before, with no styles, handles its own family) */
  /* 11 Dec 2026 (Luke: "the niche is not set for those new phones ... set it that those are not set yet"): a niche
     "Not set yet" (pg.notSet) posts nothing: it is never offered content, never asked to lock; it just warms up */
  var NOTSET_WORD = "Not set yet: just warming up";
  function stylesOfPg(pg) { if (pg && pg.notSet) return []; return pg && Array.isArray(pg.styles) && pg.styles.length ? pg.styles : pg && pg.family ? [pg.family] : []; }
  /* The server supplies effective personal-media eligibility, including any previous exclusions. */
  function mayGet(pg, it) { return !(it && it.hers) || !!(pg && pg.herPhotos); }
  /* 11 Dec 2026 (the niche lock, netlify/lib/banks.mjs mayTake): a type locked to niches is offered only to them */
  function lockedOf(pg) { return pg && Array.isArray(pg.locked) ? pg.locked : []; }
  function lockedAnywhere(pages, fam) { return (pages || []).some(function (x) { return x && !x.retired && lockedOf(x).indexOf(fam) >= 0; }); }
  /* 26 Dec 2026 (Luke: "if i want to add a video myself, which i will do a lot, for the new niches"): a video
     uploaded for one named "Not set yet" niche is filed under "niche:<page id>" (banks.mjs ownBanks / mayTake): only that
     niche's accounts are ever offered it */
  function ownFam(fam) { return typeof fam === "string" && fam.indexOf("niche:") === 0 ? fam.slice(6) : ""; }
  function mayTakeIn(pages, pg, it) {
    var fam = it.family || bankKey(it), own = ownFam(fam) || (it && it.ownPage) || "";
    if (own) return !!pg && !pg.retired && pg.id === own;
    if (!mayGet(pg, it)) return false;
    if (it && it.hers) return true;
    return !lockedAnywhere(pages, fam) || lockedOf(pg).indexOf(fam) >= 0;
  }
  /* Who is posting = the person logged in (5 Dec 2026, stage A1: separate logins). The server records the take under the
     login whatever the page sends; GET posts says who that is (me), else the page's own login line (HQ.me). */
  function poster() {
    var p = state.posts;
    if (p && typeof p.me === "string" && p.me) return p.me;
    return (window.HQ && window.HQ.me && window.HQ.me.name) || "";
  }
  /* 8 Dec 2026 (YouTube follows the farm): the "not enough approved for tomorrow" lines are gone (no posts a day) */
  // Legacy bylines come from saved assignments and operational events. Filter
  // those fields only. Handles, creative work, captions and user input are data.
  function displayOwner(name) {
    var value=String(name || "").trim();
    return /^(?:Grok|Nova|Alfred|Ledger|Sheet|Steve|Kevin|Laura|Atlas|Drop|Verse|Webmaster|Forge|Licence|Spark)(?:[ -]bot)?$/i.test(value) ? "" : value;
  }
  function statusWords(value,fallback) {
    var text=String(value || "").trim();
    if (/(?:^|[^@.\w])(?:Grok|Nova|Alfred|Steve|Kevin|Laura|Webmaster|Forge|bots?)\b/i.test(text))
      return fallback || "Open the original post to check its status.";
    return text;
  }
  // A Library draft is private to this exact Ready file. Keep unfinished typing
  // in memory and refresh only the caption, leaving the player and picks intact.
  var draftForms = Object.create(null), draftBusy = Object.create(null), draftPoll = Object.create(null);
  var draftErrors = Object.create(null), draftEpoch = 0;
  function captionsOn() { return !sample() && !!((state.posts && state.posts.libraryCaptions) || (state.overview && state.overview.libraryCaptions)); }
  function draftMay(it) {
    var m=me();
    var p=state.posts||{};
    return !!(it && it.own && it.draft && (p.canEditDrafts===true || (p.me && it.by===p.me) || (m && (m.owner || it.by===m.name))));
  }
  function draftBlocked(it) {
    return !!(it && it.draft && (it.draft.state!=="ready" || !it.draft.text || draftForms[it.id] || draftBusy[it.id]));
  }
  function draftBody(it) {
    var d=it.draft, id=esc(it.id), editable=draftMay(it), form=draftForms[it.id], busy=draftBusy[it.id];
    var wait=d.state==="pending", ready=d.state==="ready", stalled=wait && Date.now()-d.updatedAt>=4*60000;
    function btn(action,label,main) {
      return '<button type="button" class="'+(main?'edok':'copybtn')+'" data-draft="'+action+'" data-video="'+id+'"'+(busy?' disabled':'')+'>'+esc(label)+'</button>';
    }
    var h='<div class="libcaphead"><strong>Caption</strong>';
    if(ready && (d.source==="codex"||d.source==="claude"))h+='<small class="dmeta">'+(d.source==="codex"?"Draft by Codex":"Earlier draft")+'</small>';
    else if(ready && displayOwner(d.by))h+='<small class="dmeta">Saved by '+esc(d.by)+'</small>';
    h+='</div>';
    if(form && editable) {
      if(form.conflict)h+='<div role="alert" class="dmeta">Another edit was saved. Check it here before saving yours.'+(d.text?'<p>'+esc(d.text)+'</p>':'')+'</div>';
      h+='<label class="fmfld"><span class="sr-only">Video caption</span><textarea rows="4" maxlength="2200" aria-label="Video caption" data-draft-input="'+id+'"'+(busy?' disabled':'')+'>'+esc(form.value)+'</textarea></label>';
      h+='<small class="dmeta" data-draft-count>'+form.value.length+' / 2200</small>';
      h+='<div class="libcapbtns">'+btn('save',busy?'Saving…':'Save caption',true)+btn('cancel','Cancel')+'</div>';
    } else {
      h+='<div role="status">'+(ready?'<p class="libcaptext">'+esc(d.text)+'</p>':
        '<p class="dmeta">'+esc(wait?(stalled?'Waiting for the Mac. Retry or write your own.':'Codex is drafting your caption…'):d.reason||'Write a caption before scheduling.')+'</p>')+'</div>';
      if(editable) {
        h+='<div class="libcapbtns">'+btn('edit',ready?'Edit':'Write my own')+(!wait||stalled?btn('rewrite',ready?'Rewrite':'Retry'):'')+
           (d.undo?btn('undo','Undo'):'')+'</div>';
      }
      if(ready && d.studioCheck)h+='<p class="ednote" role="status">Some symbols need a manual check for YouTube Shorts. You can keep them or edit the caption.</p>';
      if(ready && (d.source==="codex"||d.source==="claude"))h+='<small class="dmeta">Based on '+esc(d.frames)+' video '+(d.frames===1?'frame':'frames')+'. Schedule to use this caption.</small>';
    }
    if(draftErrors[it.id])h+='<p class="ferr" role="alert">'+esc(draftErrors[it.id])+'</p>';
    return h;
  }
  function draftHtml(it) {
    if(!it.own || !it.draft)return "";
    return '<section class="libcaption" data-libcaption="'+esc(it.id)+'" aria-label="Caption for '+esc(it.title||'your video')+'">'+draftBody(it)+'</section>';
  }
  function draftPatch(it,focus) {
    if(composer && composer.id===it.id){
      composerDraw();
      var dest=focus && $("pwComposer") && $("pwComposer").querySelector(focus);
      if(dest)dest.focus({preventScroll:true});return;
    }
    var card=$("post-"+it.id), slot=card && card.querySelector("[data-libcaption]");
    if(!slot)return;
    replaceHere(slot,draftBody(it));
    var target=focus && slot.querySelector(focus);
    if(target && target.focus)target.focus({preventScroll:true});
  }
  /* 26 Dec 2026 (Luke, writing his own caption on the phone: "the keyboard hides everything"): while a box in the
     upload window is being typed in, the window fits the space above the phone's keyboard (visualViewport) and keeps
     the caption box and its Save button in sight. A caption box on a Ready card is scrolled into sight the same way. */
  function typingBox(a) {
    return !!(a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && !/^(checkbox|radio|file|button|submit|range)$/i.test(a.type||""));
  }
  function keepInSight(box,a,bottom) {
    var wrap=a.closest(".libcaption")||a, r=wrap.getBoundingClientRect(), top=box?box.getBoundingClientRect().top:0;
    if(r.height>bottom-top-16)r={top:a.getBoundingClientRect().top,bottom:a.getBoundingClientRect().bottom};
    var d=r.bottom>bottom-8?Math.min(r.bottom-bottom+8,r.top-top-8):r.top<top+8?r.top-top-8:0;
    if(!d)return;
    if(box)box.scrollTop+=d;else window.scrollBy(0,d);
  }
  function composerKeyboard() {
    var vv=window.visualViewport, a=document.activeElement, el=$("pwComposer");
    if(!vv)return;
    var kb=typingBox(a) && vv.height<window.innerHeight-120;
    var inBox=!!(el && el.open && a && el.contains(a));
    if(el){
      el.classList.toggle("pw-kb",kb && inBox);
      if(kb && inBox){
        el.style.setProperty("--pw-kb-top",Math.round(vv.offsetTop)+"px");
        el.style.setProperty("--pw-kb-h",Math.round(vv.height)+"px");
      } else {el.style.removeProperty("--pw-kb-top");el.style.removeProperty("--pw-kb-h");}
    }
    if(!kb)return;
    if(inBox){
      var foot=el.querySelector("footer"), fb=el.getBoundingClientRect().bottom-(foot?foot.getBoundingClientRect().height:0);
      keepInSight(el,a,fb);
    } else if(a.closest && a.closest(".libcaption")) keepInSight(null,a,vv.offsetTop+vv.height);
  }
  if(window.visualViewport){
    var kbLater=function(){setTimeout(composerKeyboard,60);};
    window.visualViewport.addEventListener("resize",composerKeyboard);
    window.visualViewport.addEventListener("scroll",composerKeyboard);
    document.addEventListener("focusin",kbLater);
    document.addEventListener("focusout",kbLater);
  }
  function draftAct(id,action) {
    var it=postItem(id), f=draftForms[id];
    if(!draftMay(it)||sample()||draftBusy[id]||state.taking[id])return;
    delete draftErrors[id];
    if(action==="edit"){
      draftForms[id]={value:it.draft.text||"",version:it.draft.version};
      draftPatch(it,"textarea");return;
    }
    if(action==="cancel"){ delete draftForms[id]; draftPatch(it,'[data-draft="edit"]'); return; }
    var b={name:id,version:it.draft.version,action:action};
    if(action==="save"){
      if(!f || !f.value.trim()) { draftErrors[id]="Write a caption before saving."; draftPatch(it,"textarea"); return; }
      b.caption=f.value.trim();
      b.version=f.version;
    }
    var epoch=++draftEpoch;
    draftBusy[id]=epoch; draftPatch(it);
    function done(res) {
      if(draftBusy[id]!==epoch)return;
      delete draftBusy[id];
      var curr=postItem(id), j=res && res.j;
      if(!curr || !curr.draft)return;
      if(res && res.s===200 && j && j.name===id && j.draft){
        draftEpoch++;delete draftForms[id]; curr.draft=j.draft;
      } else {
        draftErrors[id]=(j && j.error)||"Couldn’t save this caption. Your text is still here.";
        if(res && res.s===409 && f && j && j.code==="changed"){
          get("posts/caption?name="+encodeURIComponent(id)).then(function(latest){
            var row=postItem(id), v=latest && latest.j;
            if(row && draftForms[id]===f && !draftBusy[id] && latest.s===200 && v && v.name===id && v.draft){
              draftEpoch++;
              row.draft=v.draft; f.version=v.draft.version; f.conflict=true;
              delete draftErrors[id];draftPatch(row,"textarea");
            }
          }).catch(function(){});
        } else if(res && res.s===409){ asking.posts=null; loadPosts(); }
      }
      draftPatch(curr,draftForms[id]?"textarea":'[data-draft="edit"]');
    }
    post("posts/caption",b).then(done,function(){done(null);});
  }
  function automaticJobs(posts) {
    if (!me()?.name || posts?.me !== me().name || !canCompose() || !Array.isArray(posts.automatic)) return [];
    return posts.automatic.filter(function (job) {
      return job && job.batch && ["writing","scheduling","attention","checking","done"].includes(job.state) &&
        Number.isSafeInteger(job.count) && job.count > 0 && Number.isSafeInteger(job.booked) && job.booked >= 0 && job.booked <= job.count;
    });
  }
  function automaticPending(job) { return job.state === "writing" || job.state === "scheduling"; }
  function canReadAutomatic() {
    return state.sub === "sched" && inFarm() && !document.hidden && canCompose() && !asking.posts &&
      !state.cal && !state.fBusy && !state.fEdit && !state.fMove && !state.fOpt && !state.fArm &&
      !window.HQCalendar?.busy?.() && !document.querySelector("dialog[open]") &&
      !document.activeElement?.closest?.(".cs-calendar :is(input,textarea,select)") &&
      ![].some.call(document.querySelectorAll(".cs-calendar .cc-pv video"), function (v) { return !v.paused; });
  }
  // The timer only watches jobs accepted by HQ. Closing Calendar never stops scheduling.
  var nextAutomaticRead = 0;
  function automaticTick() {
    var path = "posts/auto-plan", now = Date.now(), posts = state.posts;
    if (!posts?.autoPlan || asking[path] || now < nextAutomaticRead || state.sub !== "sched") return;
    var pending = automaticJobs(posts).filter(automaticPending);
    if (!(pending.length || state.fMsg?.autoUntil > now) || !canReadAutomatic()) return;
    nextAutomaticRead = now + (pending.length && pending.every(function (job) { return now - job.updatedAt > 60000; }) ? 30000 : 10000);
    var mark = postRead, editor = editorKey();
    once(path).then(function (res) {
      // The upload dialog can have opened or the editor changed during a read.
      if (posts !== state.posts || mark !== postRead || editor !== editorKey() || !canReadAutomatic()) return;
      if (res?.s === 401 || res?.s === 403 || res?.j?.me && res.j.me !== me()?.name) return uploadsHost().accessLost(res);
      if (res?.s !== 200 || !Array.isArray(res.j?.automatic) || res.j.me !== me()?.name) return;
      var jobs = automaticJobs(res.j);
      var refresh = pending.some(function (old) {
        var job = jobs.find(function (j) { return j.batch === old.batch; });
        return !job || !automaticPending(job) || job.booked !== old.booked;
      });
      if (state.fMsg?.autoBatch && jobs.some(function (j) { return j.batch === state.fMsg.autoBatch; })) {
        state.fMsg = null;
        refresh = true;
      }
      var changed = JSON.stringify(posts.automatic) !== JSON.stringify(jobs);
      posts.automatic = jobs;
      if (refresh) { loadPosts(); loadFarm(true); }
      else if (changed) farmPatch();
    }, function () {});
  }
  function draftTick() {
    automaticTick();
    if(sample()||!(composer && composer.id && !state.cal && inFarm() && !document.hidden))return;
    var active=(state.posts && state.posts.items||[]).filter(function(it){
      return it.draft && it.draft.state==="pending" && !draftBusy[it.id] && !draftForms[it.id] &&
        !draftPoll[it.id] && $("post-"+it.id);
    });
    active.slice(0,4).forEach(function(it){
      var id=it.id,v=it.draft.version;
      draftPoll[id]=true;
      get("posts/caption?name="+encodeURIComponent(id)).then(function(res){
        delete draftPoll[id];
        var curr=postItem(id),j=res && res.j;
        if(!curr || !curr.draft || curr.draft.version!==v || draftBusy[id] || draftForms[id])return;
        if(res.s===409){ asking.posts=null;loadPosts();return; }
        if(res.s!==200 || !j || j.name!==id || !j.draft)return;
        if(j.draft.version===v && Date.now()-it.draft.updatedAt<240000)return;
        if(curr.draft.version!==j.draft.version)draftEpoch++;
        curr.draft=j.draft;draftPatch(curr);
      },function(){delete draftPoll[id];});
    });
  }
  setInterval(draftTick,6000);
  /* ---- Accounts v3 (8 Dec 2026): one press schedules a video to the accounts ticked (Pamba ticks accounts too) ----
     The accounts offered are the ones a phone can post to now and that post this kind of video. The rules of the farm
     stand and are said on the card: ONE account per app for a video (ticking a second TikTok unticks the first: an
     app spots the same video on two of its accounts), TikTok goes first and Instagram after it, YouTube is Laura's
     (she posts the same video there), and an account no phone runs is posted by hand from the download. */
  /* PHONE_PL: every app a phone can post. YouTube only where the page's channel is on a phone (23 Dec 2026) */
  var PHONE_PL = ["tiktok", "instagram", "youtube"], BAD_ACC = ["signed_out", "banned", "restricted", "wrong_account"];
  function schedAccounts(it) {
    var p = state.posts, kind = it.family || bankKey(it);
    return accountRows((p && p.pages) || [], state.farm, null, []).filter(function (r) {
      return !!r.set && (ownFam(kind) ? r.set === ownFam(kind) : r.styles.indexOf(kind) >= 0) && mayTakeIn((p && p.pages) || [], ((p && p.pages) || []).filter(function (x) { return x.id === r.set; })[0], it) && !!r.farm && r.canSchedule && !r.neverFarm && BAD_ACC.indexOf(r.farm.status) < 0 && PHONE_PL.indexOf(r.platform) >= 0;
    }).sort(function (a, b) { return PHONE_PL.indexOf(a.platform) - PHONE_PL.indexOf(b.platform) || a.i - b.i; });
  }
  /* ---- Accounts v3: upload a video straight into the Library (Pamba's "Upload a video"); it lands in Ready ---- */
  var UP_MAX = 200 * 1024 * 1024;
  /* 11 Dec 2026 (Luke: "on a video upload it should ask us what category it is for"): a required choice, nothing picked
     first; "· her photos & videos" files it under Female power (English) as hers (posts.mjs OWN_KINDS) */
  var UP_KINDS_DEF = [{ key: "movie", label: "Movie edits" }, { key: "anime", label: "Anime Edits" }, { key: "stock", label: "Female power (English)" }, { key: "stock-hers", label: "Female power (English) · her photos & videos" },
    { key: "couples", label: "Couples & romance" }, { key: "memes", label: "Memes" }]; /* 2 Jan 2027: posts.mjs OWN_KINDS */
  function upKinds() { var p = state.posts; return p && Array.isArray(p.uploadKinds) && p.uploadKinds.length ? p.uploadKinds : UP_KINDS_DEF; }
  var UP_GROUP = { "stock-hers": "stock" };
  var ownPreviewUrl = "";
  function selectUploadFile(file) {
    if (ownPreviewUrl) URL.revokeObjectURL(ownPreviewUrl);
    ownPreviewUrl = ""; state.upFile = file;
    if (file && file.size <= UP_MAX && (/^video\/(mp4|quicktime)$/.test(file.type || "") || /\.(mp4|mov|m4v)$/i.test(file.name || ""))) {
      try { ownPreviewUrl = URL.createObjectURL(file); } catch (e) {}
    }
    if(composer)measureOriginal(composer,ownPreviewUrl);
  }
  document.addEventListener("hq:login",function(){state.cal=null;});
  function upRedraw() { if(composer)composerDraw(); }
  function upSay(text, pc) { var u = state.up; if (!u) return; u.text = text; u.pc = pc == null ? null : pc; upRedraw(); }
  /* a small JPEG of an early frame, made on the device, for the card's poster ("" when the browser can't) */
  function grabPoster(file) {
    return new Promise(function (ok) {
      var done = false, timer;
      function fin(x) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (v) v.onloadeddata = v.onseeked = v.onerror = null;
        if (url) { try { URL.revokeObjectURL(url); } catch (e) {} }
        ok(x || "");
      }
      try {
        var v = document.createElement("video"), url = URL.createObjectURL(file);
        v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
        v.onloadeddata = function () { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch (e) { fin(""); } };
        v.onseeked = function () {
          try {
            var w = 360, hh = Math.round(w * v.videoHeight / (v.videoWidth || 1)) || 640, c = document.createElement("canvas");
            c.width = w; c.height = hh; c.getContext("2d").drawImage(v, 0, 0, w, hh);
            var d = c.toDataURL("image/jpeg", 0.6); fin(d.length < 88000 ? d : "");
          } catch (e) { fin(""); }
        };
        v.onerror = function () { fin(""); };
        if (!done) timer = setTimeout(function () { fin(""); }, 4000);
      } catch (e) { fin(""); }
    });
  }
  // Only an unfinished chunk can be interrupted. A retry asks the server which chunks it kept.
  function sendPiece(name, k, h, piece, shortHash) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var opts = { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream", "x-chunk-sha256": h }, body: piece };
    var timer;
    if (ctrl) {
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { ctrl.abort(); }, 120000);
    }
    var route=shortHash?"posts/upload/short/chunk?sha256="+shortHash+"&":"posts/upload/chunk?";
    return fetch(api(route+"name="+encodeURIComponent(name)+"&i="+k), opts)
      .then(function (r) {
        if (!r.ok) return r.json().then(function (j) {
          throw new Error((j && j.error) || "A piece didn't arrive.");
        }, function () { throw new Error("A piece didn't arrive."); });
      }).then(function () { clearTimeout(timer); }, function (e) {
        clearTimeout(timer);
        if (ctrl && ctrl.signal.aborted) throw new Error("The connection stalled. Try again to continue from the pieces HQ kept.");
        throw e;
      });
  }
  function sendUpload() {
    var u = state.up, file = state.upFile;
    function current() { return state.up === u && state.upFile === file; }
    var STALE = {};
    function check() { if (!current()) throw STALE; }
    var say = upSay;
    if (!u || u.busy) return Promise.resolve(false);
    var fail = function (t) { u.busy = false; u.err = t; u.text = ""; u.pc = null; upRedraw(); return false; };
    if (!file) return Promise.resolve(fail("Choose the video first."));
    if (!/^video\/(mp4|quicktime)$/.test(file.type || "") && !/\.(mp4|mov|m4v)$/i.test(file.name || "")) return Promise.resolve(fail("That isn't a video HQ can take: MP4 or MOV."));
    if (file.size > UP_MAX) return Promise.resolve(fail("That video is too big: up to 200 MB."));
    if (!u.kind || !upKinds().some(function (x) { return x.key === u.kind; })) return Promise.resolve(fail("Choose a category first: what is it?"));
    if (sample()) return Promise.resolve(fail("Sample: nothing is saved."));
    var type = file.type === "video/quicktime" || /\.mov$/i.test(file.name || "") ? "video/quicktime" : "video/mp4";
    var draftRequested = !!u.showCodex && u.codex!==false;
    u.busy = true; u.err = ""; u.pause = false; u.last = false; u.paused = null; say("Reading the file…");
    var PAUSED = {};
    return Promise.all([readBuf(file), grabPoster(file)]).then(function (got) {
      check();
      var buf = got[0], poster = got[1];
      if(composer && poster)composer.poster=poster;
      return sha256(buf).then(function (whole) {
        check();
        var body = { size: buf.byteLength, sha256: whole, kind: u.kind, title: u.title || "", song: u.song || "", type: type };
        if (poster) body.poster = poster;
        return post("posts/upload/begin", body).then(function (res) {
          check();
          /* HQ already holds this exact video (an earlier upload finished, even if its answer never arrived here):
             that is the end of the job, not an error, and nothing is added again */
          if (res && res.s === 409 && res.j && res.j.code === "exists") {
            if(composer)return fail("This video is already in HQ: nothing was added twice. Choose it with Choose from Ready.");
            state.up = null; selectUploadFile(null);
            asking["posts"] = null; loadPosts(); upRedraw();
            return true;
          }
          if (!(res && res.s === 200 && res.j && res.j.ok)) throw new Error((res && res.j && res.j.error) || "Couldn't start the upload.");
          var name = res.j.name, size = res.j.chunk, n = res.j.chunks, have = res.j.have || [], i = 0;
          var next = function () {
            check();
            while (i < n && have.indexOf(i) >= 0) i++;
            if (i >= n) return Promise.resolve();
            /* a pause lands between pieces: the one being sent finishes, the next is not started */
            if (u.pause) { u.paused = { have: n - missingFrom(i, n, have), of: n }; throw PAUSED; }
            var k = i, piece = buf.slice(k * size, Math.min(buf.byteLength, (k + 1) * size));
            say("Uploading… " + Math.round(k / n * 100) + "%", Math.round(k / n * 100));
            return sha256(piece).then(function (h) {
              check();
              return sendPiece(name, k, h, piece);
            }).then(function () { i = k + 1; return next(); });
          };
          return next().then(function () {
            check();
            if (u.pause) { u.paused = { have: n, of: n }; throw PAUSED; }
            /* from here it cannot be paused: the last step saves the video, and saving is not undone from this form */
            u.last = true;
            say("Checking it…", 100);
            var confirmation = { name: name };
            if(composer)confirmation.calendar=true;
            if (draftRequested) confirmation.codex=true;
            if (res.j.revision) confirmation.revision = res.j.revision || 0;
            return post("posts/upload/commit", confirmation).then(null, function () { return null; }).then(function (r2) {
              check();
              /* no answer, or a server fault, on the last step: the video may or may not be saved. Say exactly that;
                 Try again asks HQ first (begin answers "already in the Library" when it was) */
              if (!r2 || !r2.s || r2.s >= 500) throw new Error("HQ did not confirm the last step, so it may or may not be saved. Press Try again: HQ checks first and never adds it twice.");
              if (!(r2 && r2.s === 200 && r2.j && r2.j.ok)) throw new Error((r2 && r2.j && r2.j.error) || "Couldn't finish the upload.");
              if(composer){
                composer.id=name;state.up=null;
                if(composer.shortFile)return saveShort(composer);
                asking.posts=null;loadPosts();composerDraw();return true;
              }
              state.up = null; selectUploadFile(null);
              asking["posts"] = null; loadPosts(); upRedraw();
              return true;
            });
          });
        });
      });
    }).then(null, function (e) {
      if (e === STALE || !current()) return false;
      u.last = false;
      if (e === PAUSED) { u.busy = false; u.pause = false; u.err = ""; u.text = ""; u.pc = null; upRedraw(); return false; }
      u.pause = false;
      return fail((e && e.message) || "Couldn't upload it. Try again.");
    });
  }
  function missingFrom(i, n, have) { var m = 0; for (var k = i; k < n; k++) if (have.indexOf(k) < 0) m++; return m; }
  /* "@a (TikTok) · @b (Instagram) · @c (YouTube)": the accounts that post the same videos */
  function setLine(pg) { return PLATS.filter(function (x) { return pg && pg[x[0]]; }).map(function (x) { return "@" + hOf(pg, x[0]) + " (" + x[1] + ")"; }).join(" · "); }
  /* 11 Dec 2026 (Luke: "tiktok in the review section on female power still shows the old handle"): an account's CURRENT
     handle (the server's pg.shown, else the farm's own record), never the one it was added with; ids stay as they are */
  function hOf(pg, pl) {
    var h = pg && pg[pl];
    if (!h) return "";
    if (pg.shown && pg.shown[pl]) return pg.shown[pl];
    var f = state.farm && !state.farm.error ? state.farm.accounts || [] : [], id = aid(pl, h), a = f.filter(function (x) { return x && x.id === id; })[0];
    return a && a.handle ? a.handle : h;
  }
  /* an edit by id: in the bank (items) or taken by this page or another (taken) */
  function postWhere(id) {
    var p = state.posts || {}, a = (p.items || []).filter(function (x) { return x.id === id; })[0];
    if (a) return { it: a, taken: false };
    var b = (p.taken || []).filter(function (x) { return x.id === id; })[0];
    return b ? { it: b, taken: true } : null;
  }
  function postItem(id) { var w = postWhere(id); return w ? w.it : null; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }

  /* ---------- Posted (5 Dec 2026): every take per page, and whether the bots saw it posted ---------- */
  function loadTracking() {
    once("tracking").then(function (res) {
      if (res && res.s === 200 && res.j && Array.isArray(res.j.pages)) state.track = res.j;
      else if (!state.track || state.track.error) state.track = { error: (res && res.j && res.j.error) || "Couldn't read Posted." };
      navBadges();
    }, function () { if (!state.track) state.track = { error: "No connection. Try again in a moment." }; });
  }
  /* bytes in words */
  function dlBytes(n) {
    n = Number(n) || 0;
    var u = ["B", "KB", "MB", "GB", "TB"], i = 0;
    while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
    return (i && n < 10 ? n.toFixed(1) : Math.round(n)) + " " + u[i];
  }

  /* ---------- Mac mini (8 Dec 2026; netlify/lib/machine.mjs) ----------
     Luke: "if it powercuts ... it turns back on itself and unlocks and all the things turn back on and it stores a log to
     the HQ app". A fold in Phones: a dot (heard from in the last 20 minutes or not), its last start and why,
     a light per service and the newest 20 events. Read when the fold opens and every 30 s while it is open. */
  var MC_NAMES = { magnetdown: "MagnetDown", "mac-worker": "Edit worker", "farm.web": "Farm dashboard", "farm.appium": "Appium", "farm.worker": "Farm worker", "farm.wda-service": "WDA", farmlink: "farm-link", postgres: "Database" };
  function mcAgo(at, now) {
    var m = Math.max(0, Math.round((now - at) / 60000));
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    var h = Math.floor(m / 60);
    return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
  }
  function mcWhen(at, now) {
    var d = new Date(at), t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    return new Date(now).toDateString() === d.toDateString() ? t : d.getDate() + " " + MONTHS[d.getMonth()] + " " + t;
  }
  function mcHtml(d, now) {
    now = now || Date.now();
    if (!d) return '<p class="dmeta">Checking the Mac mini…</p>';
    if (d.error) return '<p class="ednote edwarn">' + esc(d.error) + "</p>";
    var last = d.last || {}, h = "";
    h += '<p class="dmeta fmdlapp"><span class="fmpill ' + (d.online ? "s-ok" : "s-bad") + '">' + (d.online ? "On" : "Not heard from") + "</span> " +
      (last.at ? "Last heard " + esc(mcAgo(last.at, now)) + "." : "The Mac mini hasn't sent anything yet.") + "</p>";
    var b = last.lastBoot;
    if (b) h += '<p class="fmmcboot">Started ' + esc(mcWhen(b.at, now)) + (b.cause ? " after " + esc(b.cause) : "") + "</p>";
    var sv = last.services || {}, keys = Object.keys(sv);
    if (keys.length) h += '<p class="fmmcsvc">' + keys.map(function (k) { return '<span class="fmmcs ' + (sv[k] === "ok" ? "ok" : "down") + '"><i></i>' + esc(MC_NAMES[k] || k) + "</span>"; }).join("") + "</p>";
    if (last.disk != null) h += '<p class="dmeta">' + esc(String(last.disk)) + " GB free</p>";
    var ev = (d.events || []).slice(0, 20);
    h += ev.length ? '<ol class="fmmclog">' + ev.map(function (e) {
      return '<li class="lv-' + esc(e.level) + '"><i></i><time>' + esc(mcWhen(e.at, now)) + "</time> " + esc(e.text) + "</li>";
    }).join("") + "</ol>" : '<p class="dmeta">Nothing logged yet.</p>';
    return h;
  }
  function mcCountWords() {
    var d = state.mc;
    if (!d || d.error) return "";
    /* 9 Dec 2026 (Luke saw "needs a look" with everything running): a red line from last night, already followed by
       "Back up", no longer counts. Needs a look = a service down now, or a red event in the last hour */
    var sv = (d.last && d.last.services) || {}, now = Date.now();
    var red = Object.keys(sv).some(function (k) { return sv[k] !== "ok"; }) ||
      (d.events || []).slice(0, 20).some(function (e) { return e.level === "red" && now - (Number(e.at) || 0) < 3600000; });
    return d.online ? (red ? " · needs a look" : " · on") : " · not heard from";
  }
  function mcPatch() {
    var b = $("fmMcBody"), c = $("fmMcCount");
    if (b) b.innerHTML = mcHtml(state.mc);
    if (c) c.textContent = mcCountWords();
  }
  function loadMc() {
    return once("machine").then(function (res) {
      if (res && res.s === 200 && res.j) state.mc = res.j;
      else if (!state.mc) state.mc = { error: (res && res.j && res.j.error) || "Couldn't read the Mac mini's log." };
      mcPatch();
    }, function () { if (!state.mc) { state.mc = { error: "No connection. Try again in a moment." }; mcPatch(); } });
  }
  document.addEventListener("toggle", function (ev) {
    var t = ev.target;
    if (!t || !t.classList || !t.classList.contains("fmmcfold")) return;
    state.mcOpen = t.open;
    if (t.open) loadMc();
  }, true);
  setInterval(function () {
    if (!inFarm() || state.sub !== "phones" || document.hidden || !state.mcOpen || !$("fmMcBody")) return;
    loadMc();
  }, 30000);

  /* ---------- the iPhone farm (8 Dec 2026; netlify/lib/farm.mjs, farm-link/FARM-HQ-CONTRACT.md) ----------
     Luke: "the account section should have a similar build to pamba like warmings scheduled, posts scheduled, ability to
     cancel etc, data on the posts". Accounts › Farm: each account the iPhones run (warming day X of 7, next session,
     health), and its own page (warming, search terms, pace, activity with screenshots, its posts with their numbers).
     Accounts › Schedule: everything planned, list or week, Scheduled · Posted · Failed · Cancelled, with Cancel, Move,
     Retry and each post's caption (editable in HQ until 10 minutes before). Accounts ›
     Phones: each phone and the Mac mini. Times are the farm's own (its time zone), never the browser's. */
  /* 28 Dec 2026 (Luke: "if i cancel it's gone"): nothing cancelled is listed; a skipped farm task has its own tab, shown only when there is one */
  var FS_TABS = [["scheduled", "Scheduled"], ["posted", "Done"], ["failed", "Failed"], ["skipped", "Skipped"]]; /* Accounts v3: "Done" (a finished warm-up session is here too, not only posts) */
  var FS_WORD = { needs_caption: "Writing caption", scheduled: "Scheduled", in_progress: "Posting now", being_fixed: "Checking", posted: "Posted", verified: "Verified", completed: "Completed", not_visible: "Not visible", failed: "Failed", cancelled: "Cancelled", skipped: "Skipped" };
  var FK_WORD = { youtube: "YouTube", warm: "Warming", post: "Post", health: "Health check", stats: "Reading numbers", verify: "Checking it's live", story: "Story", profile: "Profile change", follow: "Follow", archive: "Archive", "delete": "Delete" };
  var FA_WORD = { warming: "Warming up", posting: "Posting", paused: "Paused", restricted: "Restricted", signed_out: "Signed out", wrong_account: "Wrong account", needs_setup: "Being set up", banned: "Banned", track_only: "Track only" };
  var FA_TONE = { warming: "s-warn", posting: "s-ok", paused: "s-warn", restricted: "s-bad", signed_out: "s-bad", wrong_account: "s-bad", needs_setup: "", banned: "s-bad", track_only: "" };
  /* Pamba round 2 (8 Dec 2026): the calendar's status filter, one colour per status group */
  var FS_GROUPS = [["scheduled", "Scheduled"], ["running", "In progress"], ["reported", "Reported"], ["posted", "Posted"], ["review", "Needs check"], ["failed", "Failed"], ["skipped", "Skipped"], ["removed", "Removed"]];
  var FS_GRP = { needs_caption: "scheduled", scheduled: "scheduled", in_progress: "running", being_fixed: "running", posted: "posted", verified: "posted", completed: "posted", not_visible: "failed", failed: "failed", cancelled: "skipped", skipped: "skipped" };
  var PL_WORD = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
  function fz() { return (state.farm && state.farm.timezone) || "Europe/Dublin"; } /* Accounts v3: Irish time before the farm's answer lands too (it was São Paulo) */
  function fTime(ms) { try { return new Intl.DateTimeFormat("en-GB", { timeZone: fz(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms)); } catch (e) { return hm(ms); } }
  function fDay(ms) { try { return new Intl.DateTimeFormat("en-CA", { timeZone: fz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
  function fNum(n) { n = Number(n) || 0; return n >= 1e6 ? (Math.round(n / 1e5) / 10) + "M" : n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? (Math.round(n / 100) / 10) + "K" : String(n); }
  function fAcc(id) {
    var a = state.farm && (state.farm.accounts || []).filter(function (x) { return x.id === id; })[0];
    if (a) return a.label;
    return /^youtube:/.test(String(id || "")) ? "@" + String(id).slice(8) + " (YouTube)" : id;
  }
  /* ---- 8 Dec 2026 (YouTube follows the farm; Luke: "make sure laura is on it"): Laura's side of Accounts, from
     farm/overview's youtube: each channel's light (green: checked within 2 hours and access fine; amber: she hasn't
     checked since; red: access lost), her daily health check, her activity, the YouTube rows on the schedule (the
     same day as the farm's posts, after them) and her notes for the day. Nothing here is pressed by hand. */
  var YT_HEALTH = { ok: ["s-ok", "Healthy"], warning: ["s-warn", "Something to watch"], problem: ["s-bad", "A problem"] };
  function ytData() { var f = state.farm; return f && !f.error && f.youtube ? f.youtube : null; }
  function ytChan(id) { var y = ytData(); return y ? (y.channels || []).filter(function (c) { return c.id === id; })[0] || null : null; }
  function ytRows() { var y = ytData(); return y && Array.isArray(y.rows) ? y.rows : []; }
  function ytActs() { var y = ytData(); return y && Array.isArray(y.activity) ? y.activity.filter(function(x){
    return !/^(yt_push|yt_pickup)$/.test(x.kind) && !(x.kind==="yt_note" && x.by && !displayOwner(x.by));
  }).map(function(x){return Object.assign({},x,{by:displayOwner(x.by),text:statusWords(x.text)});}) : []; }
  function ytNotes() { var y = ytData(); return y && Array.isArray(y.notes) ? y.notes.filter(function(n){return (!n.by || displayOwner(n.by)) && statusWords(n.note)===n.note;}) : []; }
  function ytAccs() { var y = ytData(); return y ? (y.channels || []).map(function (c) { return { id: c.id, label: "@" + c.handle + " (YouTube)" }; }) : []; }
  function ytLabel(r) { return r.label || String(r.edit || "").replace(/-/g, " "); }
  function ytHealthHtml(c) {
    var hs = c && c.healthLog && c.healthLog.length ? c.healthLog : c && c.health ? [c.health] : [];
    if (!hs.length) return '<p class="dmeta">No channel health report yet.</p>';
    var one = function (x, first) {
      var w = YT_HEALTH[x.state] || ["", x.state], bits = [];
      if (x.subscribers != null) bits.push(fNum(x.subscribers) + " subscribers");
      if (x.views48h != null) bits.push(fNum(x.views48h) + " views in 48 h");
      return '<li class="ythl' + (first ? " ythl1" : "") + '"><span class="fmpill ' + w[0] + '">' + esc(w[1]) + "</span> <small class=\"dmeta\">" + esc(dayWord(fDay(x.at)) + " " + fTime(x.at)) + (displayOwner(x.by) ? " · " + esc(x.by) : "") + "</small>" +
        (bits.length ? '<p class="dmeta">' + esc(bits.join(" · ")) + "</p>" : "") + (x.note ? "<p>" + esc(statusWords(x.note)) + "</p>" : "") + "</li>";
    };
    return '<ul class="ythealth">' + hs.slice(0, 5).map(function (x, i) { return one(x, !i); }).join("") + "</ul>";
  }
  function ytCardHtml(r) { return ytCardMain(r) + ytPhoneCard(r); }
  /* 26 Dec 2026 (Luke: "remove all links to youtube API's"): a channel that isn't on a phone has one state: it needs adding
     to a phone, and its Shorts hold until then */
  function ytCardMain(r) {
    var c = ytChan(r.id);
    return '<section class="wscard ytcard"' + (r.needs ? ' role="alert"' : "") + '><h2 class="t-lbl">YouTube</h2><p>'+esc(r.needs || r.line)+
      '</p>'+ (r.page ? upLines(r.page,"youtube") : "") +'</section>'+
      '<section class="wscard"><h2 class="t-lbl">Channel health</h2>'+ytHealthHtml(c)+'</section>';
  }
  /* 23 Dec 2026 (Luke: "integrate it to the farm in the same way"): the owner puts this niche's channel on an iPhone.
     The @ can be changed here: it is the channel signed in on that phone. Its held Shorts are booked on it then. */
  function ytPhoneCard(r) {
    var f = state.farm, phs = f && !f.error && f.phones || [];
    if (sample() || !r.page || r.farm || r.neverFarm || !phs.length || f.canManageYoutube !== true) return "";
    var d = state.ytp && state.ytp.id === r.id ? state.ytp : {}, sib = (f.accounts || []).filter(function (a) { return a.page === r.page.id && a.phone; })[0];
    var h = d.handle != null ? d.handle : r.handle, cur = d.phone != null ? d.phone : sib ? sib.phone : "";
    return '<section class="wscard"><h2 class="t-lbl">Run it on an iPhone</h2><p class="dmeta">The phone warms the channel up for 7 days, then posts its Shorts after TikTok. Shorts that waited for a phone are booked on it too.</p>' +
      '<label class="fmfld">Channel signed in on that iPhone<span class="fmat">@<input type="text" id="ytpHandle" data-ytp="handle" maxlength="31" autocapitalize="none" autocomplete="off" spellcheck="false" value="' + esc(h) + '"></span></label>' +
      '<label class="fmfld">iPhone<select id="ytpPhone" data-ytp="phone"><option value="">Choose a phone</option>' + phs.map(function (p) {
        return '<option value="' + esc(p.udid) + '"' + (p.udid === cur ? " selected" : "") + ">" + esc((p.name || "iPhone") + (p.model ? " · " + p.model : "")) + "</option>"; }).join("") + "</select></label>" +
      '<div class="edacts"><button type="button" class="copybtn" data-ytphone="on"' + (state.fBusy ? " disabled" : "") + ">Run YouTube on this iPhone</button></div></section>";
  }
  function ytRowHtml(r, oneAcc, inAgenda) {
    var y = r.yt || {}, out = calOutcome(r);
    var tone = out === "published" ? "s-ok" : out === "failed" ? "s-bad" : out === "review" || y.over ? "s-warn" : "";
    var word = out || r.status !== "scheduled" ? calWord(r) : y.hold === "phone" ? "Needs a phone" : y.over ? "Next day" : "After TikTok and Instagram";
    var h = '<li class="fmsrow fmyt s-' + esc(r.status) + " g-" + calGroup(r) + '"><div class="fmsrh"><time>' + (r.at ? esc(fTime(r.at)) : "—") + "</time> <b>YouTube</b>" + (oneAcc ? "" : " · " + esc(fAcc(r.account))) +
      ' <span class="fmpill ' + tone + '">' + esc(word) + "</span>" + (y.url ? ' <a class="fm-text" href="' + esc(y.url) + '" target="_blank" rel="noopener">Open ›</a>' : "") + "</div>";
    var detail = r.status === "posted" && y.uploadedAt ? "Uploaded " + fTime(y.uploadedAt) : out === "failed" || out === "review" ? "" : statusWords(y.text,"Awaiting YouTube confirmation");
    h += '<p class="dmeta">' + esc(ytLabel(r)) + (detail ? " · " + esc(detail) : "") + "</p>";
    if (!inAgenda) h += calReasonHtml(r);
    if (y.stats && y.publishedAt) h += '<p class="dmeta">Public count checked '+esc(dayWord(fDay(y.stats.readAt))+' '+fTime(y.stats.readAt))+'</p>';
    if (y.stats) h += '<p class="dmeta">' + ["views", "likes", "comments"].filter(function (k) { return y.stats[k] != null; }).map(function (k) { return esc(fNum(y.stats[k])) + " " + k; }).join(" · ") + "</p>";
    var after = (r.after || []).map(function (a) { return (PL_WORD[a.platform] || a.platform) + " " + (a.status === "posted" || a.status === "verified" ? "up " + fTime(a.at) : (FS_WORD[a.status] || a.status).toLowerCase() + (a.at ? " " + fTime(a.at) : "")); });
    if (after.length) h += '<p class="dmeta edsmall">' + esc(after.join(" · ")) + "</p>";
    return h + "</li>";
  }
  /* the Day view's "Done this day": Laura's uploads, completions and notes for that day */
  function ytDoneHtml(d, acc) {
    var mine = function (x) { return !acc || x.account === acc; };
    var notes = ytNotes().filter(function (n) { return n.day === d && mine(n); });
    var acts = ytActs().filter(function (x) { return fDay(x.at) === d && mine(x) && /^yt_(upload|complete|failed|issue)$/.test(x.kind); });
    if (!notes.length && !acts.length) return "";
    var items = acts.map(function (x) { return { at: x.at, html: "<b>" + esc(ACT_KIND[x.kind] || x.kind) + "</b> · " + esc(fAcc(x.account)) + " · " + esc(x.text) + (x.url ? ' <a class="fm-text" href="' + esc(x.url) + '" target="_blank" rel="noopener">Open ›</a>' : "") }; })
      .concat(notes.map(function (n) { return { at: n.at, html: "<b>Note</b>" + (n.account ? " · " + esc(fAcc(n.account)) : "") + " · " + esc(n.note) }; }))
      .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    return '<section class="fmdone"><h3 class="fmday">Done this day</h3><ul class="fmdonel">' + items.map(function (x) { return "<li><time>" + esc(fTime(x.at)) + "</time> <span>" + x.html + "</span></li>"; }).join("") + "</ul></section>";
  }
  function platOf(r) { return r.platform || String(r.account || "").split(":")[0]; }
  function farmUpdate(j, why) {
    if (j) {
      state.farm = j;
      state.farmAsOf = Date.now();
      state.farmStale = false;
    } else if (state.farm && !state.farm.error) state.farmStale = true;
    else state.farm = { error: why || "Couldn't read the farm." };
    window.HQCalendar?.checkSession();
    nowPatch();
    if (state.sub === "sched" && state.farm && !state.farm.error && (state.fEdit || state.fMove || state.fOpt) && !state.fBusy && !state.fMsg && !state.farmStale) {
      // A late background response must not erase a field being typed.
      if (document.querySelector("#fmFarmBody form:is([data-fmcapform],[data-fmmoveform],[data-fmoptform])")) return;
    }
    farmPatch();
  }
  // A poll started before a booking may finish after the receipt refresh.
  // Share an in-flight read, but only the latest request may update Calendar.
  var latestOverview;
  function readOverview(fresh) {
    if (fresh) asking["farm/overview"] = null;
    latestOverview = once("farm/overview");
    return latestOverview;
  }
  function loadFarm(fresh) {
    var request = readOverview(fresh);
    return request.then(function (res) {
      if (request !== latestOverview) return;
      farmUpdate(res && res.s === 200 && res.j || null, res && res.j && res.j.error);
    }, function () {
      if (request === latestOverview) farmUpdate(null, "No connection. Try again in a moment.");
    });
  }
  function loadFacc(id) {
    /* Accounts v2: only an account the iPhone farm runs has a farm page to read (YouTube and by-hand accounts don't) */
    var r0 = accRow(id);
    /* 25 Dec 2026: a YouTube channel the farm runs on an iPhone has a farm page too (its warming, posting, Engagement) */
    if ((/^youtube:/.test(id) && !(r0 && r0.farm)) || (r0 && !r0.farm && state.farm && !state.farm.error)) { state.faccData = null; farmPatch(); return Promise.resolve(); }
    /* 11 Dec 2026 (Luke: "when settin the posts it bugs a bit make it instant its glitchy it kept resetting"): an answer
       asked for before a setting was saved, or while one is still saving, is old: it would put the old value back */
    var t0 = Date.now();
    return get("farm/account?id=" + encodeURIComponent(id)).then(function (res) {
      if (stale(t0, id)) return;
      state.faccData = res && res.s === 200 && res.j ? res.j : { error: (res && res.j && res.j.error) || "Couldn't read that account." };
      farmPatch();
    }, function () { if (stale(t0, id)) return; state.faccData = { error: "No connection. Try again in a moment." }; farmPatch(); });
  }
  document.addEventListener("toggle", function (ev) {
    var t = ev.target;
    if (t && t.isConnected && t.hasAttribute && t.hasAttribute("data-csevent")) {
      var open = state.csOpen || (state.csOpen = Object.create(null));
      open[t.getAttribute("data-csevent")] = t.open;
    }
  }, true);
  function closeScheduleForm(key, button) {
    var id = state[key];
    if (state.fErr && state.fErr.id === id) state.fErr = null;
    state[key] = "";
    farmPatch();
    var node = $("fmFarmBody");
    if (node && id && node.querySelector) {
      var opener = node.querySelector("[" + button + '="' + CSS.escape(id) + '"]');
      if (opener) opener.focus({preventScroll:true});
    }
  }
  function scheduleFields(node) {
    if (!node.querySelectorAll) return;
    var active = document.activeElement;
    node.querySelectorAll("[data-fmcapform],[data-fmmoveform],[data-fmoptform]").forEach(function(form) {
      var key = ["data-fmcapform","data-fmmoveform","data-fmoptform"].find(function(k) { return form.hasAttribute(k); });
      var id = form.getAttribute(key);
      if (id !== ({ "data-fmcapform":state.fEdit, "data-fmmoveform":state.fMove, "data-fmoptform":state.fOpt })[key]) return;
      var draft = state.csFields || (state.csFields = Object.create(null));
      var fields = draft[key] = { id:id, values:[] };
      form.querySelectorAll("input[id],select[id],textarea[id]").forEach(function(field) {
        fields.values.push({ id:field.id, value:field.value, focus:field===active, start:field.selectionStart, end:field.selectionEnd });
      });
    });
  }
  function restoreFields(node) {
    if (!state.csFields || !node.querySelectorAll) return;
    Object.keys(state.csFields).forEach(function(key) {
      var draft = state.csFields[key];
      var now = ({"data-fmcapform":state.fEdit, "data-fmmoveform":state.fMove, "data-fmoptform":state.fOpt})[key];
      if (now !== draft.id) { delete state.csFields[key]; return; }
      var form = node.querySelector("[" + key + '="' + CSS.escape(draft.id) + '"]');
      draft.values.forEach(function (x) {
        var field = form && form.querySelector("#" + CSS.escape(x.id));
        var focus = x.focus; x.focus = false;
        if (!field) return;
        if (field.tagName==="SELECT" && !Array.from(field.options).some(function(o) { return o.value === x.value; })) return;
        field.value=x.value;
        if (focus) {
          field.focus({ preventScroll:true });
          if (typeof x.start === "number") field.setSelectionRange(x.start,x.end);
        }
      });
    });
  }
  /* 23 Dec 2026 (Farm tidy): a fold you opened stays open when the page redraws itself */
  function fold(key, cls, title, body) {
    return '<details class="fold ' + cls + '" data-fold="' + esc(key) + '"' + ((state.folds || {})[key] ? " open" : "") + "><summary>" + title + "</summary>" + body + "</details>";
  }
  // Overview refreshes replace the actual buttons, including an open dialog's
  // launcher. Match the same account, shelf, date slot or new-post button.
  function restoreUploadFocus(scope, previous) {
    if (!scope || !previous?.hasAttribute) return;
    var account = previous.hasAttribute("data-acpost");
    if (!account && !previous.hasAttribute("data-calupload")) return;
    var target = Array.from(scope.querySelectorAll(account ? "[data-acpost]" : "[data-calupload]")).find(function (node) {
      return node.className === previous.className && ["acpost","shelf","calupload","pwTime"].every(function (key) {
        return node.dataset[key] === previous.dataset[key];
      });
    });
    if (target) target.focus({preventScroll:true});
  }
  function farmPatch() {
    var m = $("fmFarmBody");
    if (m && (state.sub === "farm" || state.sub === "sched" || state.sub === "phones")) {
      var active = document.activeElement, keep, summary;
      if (state.sub === "sched") scheduleFields(m);
      if (state.sub === "sched" && active && active.closest && active.closest(".cs-calendar")) {
        var event = active.closest("[data-csevent]");
        if (event && active.tagName === "SUMMARY") summary = event.getAttribute("data-csevent");
        keep = ["data-fmcapedit","data-fmmove","data-fmopt","data-fmsday","data-fmstab","data-csfocus","data-csphone","data-csday","data-csbooked","data-csupload","data-csplat","data-cstools","data-csremove","data-csreset","data-csneeds","data-fmsnav","data-fmsview","data-fmsfilter","data-fsacc","data-csdate"].find(function(k) { return active.hasAttribute(k); });
      }
      var cq = ccHold();
      replaceHere(m, farmBodyHtml());
      ccBack(cq);
      if (state.sub === "sched") restoreFields(m);
      restoreUploadFocus(m, active);
      if (summary && m.querySelector) {
        var head=m.querySelector('[data-csevent="' + CSS.escape(summary) + '"] > summary');
        if (head) head.focus({preventScroll:true});
      }
      if (keep && m.querySelector) {
        var same = m.querySelector("[" + keep + "]" + (active.getAttribute(keep) ? "[" + keep + '="' + CSS.escape(active.getAttribute(keep)) + '"]' : ""));
        if (same) same.focus({ preventScroll:true });
      }
    }
    /* Accounts v2: what needs you is counted on Home (it was a number on Phones) */
    var hd = $("fmAccHead"); if (hd && state.sub === "farm") hd.textContent = accHead();
    navBadges();
  }
  function farmMsgHtml() { var m = state.fMsg; return m ? '<p class="ednote ' + (m.ok ? "" : "edwarn") + '" role="status">' + esc(m.text) + "</p>" : ""; }
  function needsHtml(f) {
    var items=(f.needs||[]).map(function(x){return {key:accountNotice(x.account,x.text),text:statusWords(x.text),tone:"bad",go:'data-fmacc="'+esc(x.account)+'"'};});
    return items.length?needsPanel(items,true,true):"";
  }
  function farmLight(f) {
    if (state.farmStale) return state.sub==="sched" ? "" : '<p class="ednote edwarn">Unable to refresh. Showing last known phone information.</p>';
    return '<p class="dmeta fmdlapp"><span class="fmpill ' + (f.online ? "s-ok" : "s-bad") + '">' + (f.online ? "Farm on" : "Farm not heard from") + "</span> " +
      (f.lastSync ? "Updated " + esc(mcAgo(f.lastSync, f.now || Date.now())) : "Waiting for the Mac mini") + " · " + esc(fz().replace("_", " ")) + "</p>";
  }
  /* Pamba round 2: yesterday on the farm (the same words as the 09:00 push) */
  function dailyHtml(d) {
    if (!d) return "";
    var bits = [[d.sessions, "sessions", d.sessionsOk !== d.sessions ? d.sessionsOk + " went fine" : ""], [d.posts, "posts", ""], [d.views == null ? "—" : "+" + fNum(d.views), "views", d.views == null ? "not known yet" : ""]];
    if (d.stories) bits.push([d.stories, "stories", ""]);
    return '<section class="wscard fmdaily" aria-label="Yesterday"><h2 class="t-lbl">Yesterday · ' + esc(dayWord(d.day)) + '</h2><div class="fmdtiles">' + bits.map(function (b) {
      return '<p><b>' + esc(b[0]) + "</b><span>" + esc(b[1]) + (b[2] ? " · " + esc(b[2]) : "") + "</span></p>";
    }).join("") + "</div>" + (d.problems && d.problems.length ? '<ul class="fmdprob">' + d.problems.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + (d.more ? "<li>…and " + esc(d.more) + " more</li>" : "") + "</ul>" : '<p class="dmeta">No problems.</p>') +
      '<p class="dmeta edsmall">This goes to your phone once a day at 09:00 Irish time.</p></section>';
  }
  /* Pamba round 2: every farm post with its numbers, a date range, the outlier marked */
  var VR = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["all", "All"]];
  function videosOf(rows, range, now) {
    var from = range === "all" ? 0 : now - Number(range) * 86400000;
    return rows.filter(function (r) { return r.kind === "post" && r.hq && (r.status === "posted" || r.status === "verified" || r.removed) && (r.postedAt || r.at) >= from; })
      .sort(function (a, b) { return (b.postedAt || b.at) - (a.postedAt || a.at); });
  }
  function outlierOf(vids) {
    var v = vids.filter(function (r) { return r.stats && r.stats.views != null; }).map(function (r) { return Number(r.stats.views) || 0; }).sort(function (a, b) { return a - b; });
    if (v.length < 3) return null;
    var med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2, top = v[v.length - 1];
    if (!(top >= 2 * med && top > 0)) return null;
    var hit = vids.filter(function (r) { return r.stats && Number(r.stats.views) === top; })[0];
    return hit ? { id: hit.id, x: med ? Math.round(top / med * 10) / 10 : 0 } : null;
  }
  function videosHtml(f) {
    var range = state.fvRange || "30", vids = videosOf(f.schedule || [], range, f.now || Date.now()), out = outlierOf(vids);
    var seg = '<div class="fmseg fmvr" role="tablist" aria-label="Date range">' + VR.map(function (x) { return '<button type="button" role="tab" aria-selected="' + (x[0] === range) + '" data-fmvr="' + x[0] + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>";
    var h = '<section class="wscard fmvideos" aria-label="All videos"><h2 class="t-lbl">All videos</h2>' + seg;
    if (!vids.length) return h + '<p class="dmeta">No farm post in this range yet.</p></section>';
    var tot = { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 };
    vids.forEach(function (r) { var s = r.stats || {}; for (var k in tot) tot[k] += Number(s[k]) || 0; });
    h += '<p class="dmeta">' + esc(vids.length) + (vids.length === 1 ? " video" : " videos") + " · " + esc(fNum(tot.views)) + " views · " + esc(fNum(tot.likes)) + " likes" + (out ? " · the outlier has " + esc(out.x) + "× the usual views" : "") + "</p>";
    h += fold("all-video-results", "acresults", "Results by video", '<div class="fmtwrap"><table class="fmstats fmvtab"><thead><tr><th>Posted</th><th>Account</th><th>Views</th><th>Likes</th><th>Comments</th><th>Shares</th><th>Saves</th></tr></thead><tbody>' + vids.map(function (r) {
      var s = r.stats || {}, isOut = out && out.id === r.id, when = r.postedAt || r.at;
      var c = function (k) { return "<td>" + (s[k] == null ? "—" : esc(fNum(s[k]))) + "</td>"; };
      return '<tr class="' + (isOut ? "fmout" : "") + '"><td>' + (r.postUrl ? '<a href="' + esc(r.postUrl) + '" target="_blank" rel="noopener">' + esc(dayWord(fDay(when))) + "</a>" : esc(dayWord(fDay(when)))) +
        (isOut ? ' <span class="fmpill s-acc">Outlier</span>' : "") + (r.removed ? ' <span class="fmpill">' + (r.removed === "archive" ? "Archived" : "Deleted") + "</span>" : "") + "</td><td>" + esc(fAcc(r.account)) + "</td>" + c("views") + c("likes") + c("comments") + c("shares") + c("saves") + "</tr>";
    }).join("") + "</tbody></table></div>") + "</section>";
    return h;
  }
  function farmAccountsHtml(f) {
    if (state.facc) return accountPageHtml(state.faccData);
    if (state.fview === "activity") return activityAllHtml(f);
    return accountsListHtml(f);
  }
  function chip(t, on) { return '<span class="fmchip">' + esc(t) + (on ? ' <button type="button" class="fmchipx" aria-label="Remove ' + esc(t) + '" data-fmterm="' + esc(t) + '">×</button>' : "") + "</span>"; }
  function wsel(name, v, lo, hi) { return sel(name, v, lo, hi).replace('data-fmset="', 'data-fmwset="'); }
  /* 11 Dec 2026: How often (posts every days): both selects send both numbers */
  function paceSel(name, v, lo, hi) { var h = '<select data-fmpace="' + name + '" aria-label="' + (name === "posts" ? "Posts" : "Every how many days") + '">'; for (var i = lo; i <= hi; i++) h += '<option value="' + i + '"' + (i === v ? " selected" : "") + ">" + i + "</option>"; return h + "</select>"; }
  function paceOf(p) {
    var x = p || {}, every, max;
    if (x.posts >= 1) return { posts: Math.min(3, x.posts), everyDays: Math.max(1, x.everyDays || 1), first10: null };
    every = Math.max(1, Number(x.everyDays) || 1); max = Math.min(3, Number(x.maxPerDay) || 3);
    if (every > 1) return { posts: 1, everyDays: every, first10: null };
    var after = Math.min(max, Number(x.perDayAfter) || 0), first = Math.min(max, Number(x.perDayFirst10) || 0);
    return { posts: after, everyDays: 1, first10: first !== after ? first : null };
  }
  function paceWords(p) {
    var v = paceOf(p), b = v.posts + (v.posts === 1 ? " post" : " posts") + " every " + (v.everyDays === 1 ? "day" : v.everyDays + " days");
    return v.first10 != null ? b + " (" + v.first10 + " a day for its first 10 posting days)" : b;
  }
  function sel(name, v, lo, hi) { var h = '<select data-fmset="' + name + '">'; for (var i = lo; i <= hi; i++) h += '<option value="' + i + '"' + (i === v ? " selected" : "") + ">" + i + "</option>"; return h + "</select>"; }
  /* ---- Pamba round 2: Edit profile (done on the phone, in the real app) ---- */
  var PF_WORD = { name: "Name", username: "Username", bio: "Bio", link: "Link", photo: "Picture" };
  function lockNote(r) { return r && !r.open ? '<p class="fmlock">' + esc(r.why || "Locked for now.") + "</p>" : r && r.pending ? '<p class="fmlock">A change is waiting for the phone.</p>' : ""; }
  function profileHtml(d) {
    var a = d.account, p = d.profile || { current: {}, rules: {}, limits: {} }, c = p.current || {}, ru = p.rules || {}, li = p.limits || {}, dr = state.fDraft || {}, tt = a.platform === "tiktok";
    var v = function (k) { return dr[k] != null ? dr[k] : c[k] != null ? c[k] : ""; };
    var dis = function (k) { return ru[k] && !ru[k].open ? " disabled" : ""; };
    var ph = state.fPhoto && state.fPhoto.account === a.id ? state.fPhoto : null;
    var busy = state.fBusy === "profile";
    var h = '<form class="wscard fmprof" data-fmprofform="1" aria-label="Edit profile"><h2 class="t-lbl">Edit profile</h2><p class="dmeta">Done on the phone, in the real ' + esc(PL_WORD[a.platform] || "") + " app, about 2 minutes after it picks it up. Only what you change is sent.</p>";
    h += '<div class="fmpfph"><span class="fmpfimg">' + (ph ? '<img alt="New picture" src="' + esc(ph.preview) + '">' : c.photo ? '<img alt="Current picture" src="' + esc(api("farm/photo/" + c.photo)) + '">' : "<i>No picture yet</i>") + "</span>" +
      '<label class="copybtn fmfile">' + (ph ? "Pick another picture" : "Upload a picture") + '<input type="file" accept="image/jpeg,image/png" data-fmphoto="1"' + dis("photo") + "></label>" + (state.fUp && state.fUp.kind === "photo" ? '<span class="dmeta">' + esc(state.fUp.text) + "</span>" : "") + "</div>" + lockNote(ru.photo);
    h += '<label class="fmfld">Name<input type="text" id="fmPfName" data-fmpf="name" maxlength="' + esc(li.name || 30) + '" value="' + esc(v("name")) + '"' + dis("name") + "></label>" + lockNote(ru.name) + '<p class="dmeta edsmall">Changes once every 7 days.</p>';
    h += '<label class="fmfld">Username<span class="fmat">@<input type="text" id="fmPfUser" data-fmpf="username" maxlength="' + (tt ? 24 : 30) + '" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(v("username")) + '"' + dis("username") + "></span></label>" + lockNote(ru.username) + '<p class="dmeta edsmall">Changes once every 30 days. The account stays the same account in HQ.</p>';
    var bio = String(v("bio") || ""), max = li.bio || (tt ? 160 : 150);
    h += '<label class="fmfld">Bio <small class="dmeta" id="fmPfBioN">' + esc(Array.from(bio).length) + "/" + esc(max) + '</small><textarea id="fmPfBio" data-fmpf="bio" rows="3" maxlength="' + esc(max) + '"' + dis("bio") + ">" + esc(bio) + "</textarea></label>" + lockNote(ru.bio);
    h += '<label class="fmfld">Link<input type="url" id="fmPfLink" data-fmpf="link" maxlength="200" placeholder="https://badscandal.com" value="' + esc(v("link")) + '"' + dis("link") + "></label>" + lockNote(ru.link) +
      '<p class="dmeta edsmall">' + (tt ? "TikTok shows a link from 1,000 followers, and only once the account is 7 days on the farm." : "Instagram allows a link once the account is 7 days on the farm.") + "</p>";
    var sw = a.switches || {}, swv = function (k) { return state.fSw && state.fSw[k] != null ? state.fSw[k] : !!sw[k]; };
    if (tt) h += '<label class="fmswitch"><input type="checkbox" data-fmsw="blockAiComments"' + (swv("blockAiComments") ? " checked" : "") + "> <span><b>Block AI comments</b><small class=\"dmeta\">TikTok's own filter, set on the phone (up to 20 minutes).</small></span></label>";
    h += '<label class="fmswitch"><input type="checkbox" data-fmsw="autoAppeal"' + (swv("autoAppeal") ? " checked" : "") + "> <span><b>Auto-appeal restrictions</b><small class=\"dmeta\">The daily health check appeals each restriction it finds, once.</small></span></label>";
    h += '<div class="edacts"><button type="submit" class="edok"' + (busy ? " disabled" : "") + ">Save</button><button type=\"button\" class=\"copybtn\" data-fmpanel=\"\">Close</button></div>";
    if (state.fErr && state.fErr.id === "profile") h += '<p class="ednote edwarn">' + esc(state.fErr.text) + "</p>";
    return h + "</form>";
  }
  /* ---- Pamba round 2: Post a story (one picture or video up to 60 s, now or later) ---- */
  function storyHtml(d) {
    var a = d.account, up = state.fUp && state.fUp.kind === "story" ? state.fUp : null, f = state.fStory && state.fStory.account === a.id ? state.fStory : null;
    var when = state.fStoryWhen || "now", today = fDay(Date.now()), opts = "";
    for (var i = 0; i < 14; i++) { var dd = dayShift(today, i); opts += '<option value="' + dd + '">' + esc(dayWord(dd)) + "</option>"; }
    var h = '<form class="wscard fmstory" data-fmstoryform="1" aria-label="Post a story"><h2 class="t-lbl">Post a story</h2><p class="dmeta">One picture or one video up to 60 seconds. Everyone can see it for 24 hours. ' + (a.platform === "tiktok" ? "TikTok stories take no link, song or highlight." : "") + "</p>";
    h += '<label class="copybtn fmfile">' + (f ? "Pick another file" : "Pick a picture or video") + '<input type="file" accept="image/jpeg,image/png,video/mp4,video/quicktime" data-fmstoryfile="1"></label>';
    if (f) h += '<p class="dmeta">' + esc(f.name) + " · " + esc(dlBytes(f.size)) + (f.seconds ? " · " + esc(Math.round(f.seconds)) + " s" : "") + "</p>";
    if (up) h += '<p class="dmeta" role="status">' + esc(up.text) + "</p>";
    h += '<div class="fmseg" role="radiogroup" aria-label="When"><button type="button" role="radio" aria-checked="' + (when === "now") + '" aria-selected="' + (when === "now") + '" data-fmstorywhen="now">Now</button><button type="button" role="radio" aria-checked="' + (when === "later") + '" aria-selected="' + (when === "later") + '" data-fmstorywhen="later">Later</button></div>';
    if (when === "later") h += '<div class="fmmove"><label>Day <select id="fmStDay">' + opts + '</select></label><label>Time <input type="time" id="fmStTime" value="19:00"></label></div><p class="dmeta edsmall">Irish time. Nothing goes out after 23:40.</p>';
    h += '<div class="edacts"><button type="submit" class="edok"' + (!f || state.fBusy === "story" ? " disabled" : "") + ">" + (when === "now" ? "Post story" : "Schedule story") + '</button><button type="button" class="copybtn" data-fmpanel="">Close</button></div>';
    if (state.fErr && state.fErr.id === "story") h += '<p class="ednote edwarn">' + esc(state.fErr.text) + "</p>";
    return h + "</form>";
  }
  /* ---- Pamba round 2: the follow list (1 a day, from warm-up day 8) ---- */
  var FW_WORD = { waiting: "Waiting", done: "Followed", failed: "Failed" };
  function followHtml(d) {
    var a = d.account, fo = d.follow || { items: [] }, its = fo.items || [];
    /* 19 Dec 2026: the list is optional (the phone follows creators it meets while scrolling: Settings › Follows) */
    var h = '<section class="wscard fmfollow" aria-label="Specific accounts to follow, optional"><h2 class="t-lbl">Specific accounts to follow, optional</h2>' +
      '<p class="dmeta">This list is saved for reference. Automatic scheduling from the list is inactive.</p>';
    if (a.trackOnly) return h + '<p class="ednote">Track only: this account follows nobody.</p></section>';
    if (a.follow && a.follow.on === false) h += '<p class="ednote">Follows are off for this account.</p>';
    h += '<form data-fmfollowform="1"><label class="fmfld">One @username or profile link per line (up to 50)<textarea id="fmFollowIn" rows="4" autocapitalize="off" spellcheck="false" placeholder="@movie_edits_page">' +
      esc(its.filter(function (x) { return x.status === "waiting"; }).map(function (x) { return "@" + x.handle; }).join("\n")) + '</textarea></label><div class="edacts"><button type="submit" class="edok"' + (state.fBusy === "follow" ? " disabled" : "") + '>Save the list</button><button type="button" class="copybtn" data-fmpanel="">Close</button></div></form>';
    if (state.fErr && state.fErr.id === "follow") h += '<p class="ednote edwarn">' + esc(state.fErr.text) + "</p>";
    if (its.length) h += '<p class="dmeta">' + esc(fo.waiting || 0) + " waiting · " + esc(fo.done || 0) + " followed · " + esc(fo.failed || 0) + ' failed</p><ol class="fmfq">' + its.map(function (x) {
      return '<li class="fq-' + esc(x.status) + '"><b>@' + esc(x.handle) + '</b> <span class="fmpill ' + (x.status === "done" ? "s-ok" : x.status === "failed" ? "s-bad" : "") + '">' + esc(FW_WORD[x.status] || x.status) + "</span>" +
        (x.at ? ' <small class="dmeta">' + esc(dayWord(fDay(x.at))) + "</small>" : "") + (x.why ? '<small class="dmeta"> ' + esc(x.why) + "</small>" : "") + "</li>";
    }).join("") + "</ol>";
    return h + "</section>";
  }
  /* 19 Dec 2026 (Luke: "5 per week after day 8 of warming", "there should be an option to disable follows in the settings
     of the accounts section"): Settings › Follows (on / off, how many a week) and Engagement (quiet engagement, comments).
     The words are the setting in plain English; track only follows nobody */
  function followWords(f, trackOnly) {
    var n = f.perWeek, day = f.fromDay;
    if (trackOnly) return "Track only: this account follows nobody.";
    /* 19 Dec 2026: each week draws its own number, from two fewer up to the setting (5 means 3, 4 or 5), and only
       creators in the account's niche are followed */
    var lo = Math.max(1, n - 2), many = lo === n ? String(n) : lo + " to " + n, who = (n === 1 ? " creator" : " creators") + " in its niche a week";
    if (!f.on) return "Follows nobody. When on, it follows " + many + who + " that it meets while scrolling, from day " + day + " on the farm.";
    if (!n) return "Set to 0 a week: follows nobody.";
    return "Follows " + many + who + " that it meets while scrolling, from day " + day + " on the farm.";
  }
  /* 28 Dec 2026 (Luke: "build the resume follows button"): the farm can stop an account's follows by itself (a warning
     on screen, a follow it couldn't confirm) even while the switch is on. Say why, and let Luke resume them. After the
     press it says it is waiting until the farm reports the stop gone */
  function followStopWords(fs) { return "Follows stopped: " + String(fs.reason || "").replace(/\s+/g, " ").trim(); }
  function followStopHtml(a) {
    var fs = a && a.followStop;
    if (!fs || !fs.reason) return "";
    return '<div class="fmrow fmfollowstop"><span><b>Follows stopped</b> <span class="fmpill s-warn">' + (fs.pending ? "Resuming" : "Stopped") + '</span><small class="dmeta"> ' +
      esc(String(fs.reason)) + (fs.at ? " (" + esc(fTime(fs.at)) + ")" : "") + (fs.pending ? " Resume sent: waiting for the farm to pick it up." : "") + "</small></span>" +
      (fs.pending ? "" : '<button type="button" class="copybtn" data-fmfollowresume="' + esc(a.id) + '">Resume follows</button>') + "</div>";
  }
  function followSetOf(a) {
    var f = a.follow || {}, w = Number(f.perWeek), d = Number(f.fromDay);
    return { on: f.on === true, perWeek: f.perWeek != null && w >= 0 && w <= 7 ? Math.round(w) : 5, fromDay: d >= 1 && d <= 60 ? Math.round(d) : 8 };
  }
  function engageSetOf(a) { var e = a.engage || {}; return { on: e.on !== false, comments: e.comments === true }; }
  function followSetHtml(a) {
    var f = followSetOf(a), e = engageSetOf(a), on = f.on && !a.trackOnly, h = "", wk = "", yt = a.platform === "youtube";   // the farm never follows or comments on YouTube
    for (var i = 0; i <= 7; i++) wk += '<option value="' + i + '"' + (i === f.perWeek ? " selected" : "") + ">" + i + "</option>";
    if (!yt) h += '<div class="fmrow fmfollowset"><span><b>Follows</b> <span class="fmpill ' + (on ? "s-ok" : "") + '">' + (on ? "On" : "Off") + '</span><small class="dmeta"> ' + esc(followWords(f, a.trackOnly)) + "</small></span>" +
      (a.trackOnly ? "" : '<label>Per week <select data-fmfollowweek="1" aria-label="Follows per week">' + wk + "</select></label>" +
        '<button type="button" class="copybtn" data-fmfollow="' + (f.on ? "off" : "on") + '">' + (f.on ? "Turn follows off" : "Turn follows on") + "</button>") + "</div>";
    if (!yt) h += followStopHtml(a);
    h += '<div class="fmrow fmengage"><span><b>Engagement</b> <span class="fmpill ' + (e.on ? "s-ok" : "") + '">' + (e.on ? "On" : "Off") + '</span><small class="dmeta"> ' +
      (yt ? (e.on ? "Allows likes during warm-ups." : "Off. Warm-ups only watch and search.") : e.on ? "Allows optional actions during sessions. Follows and comments also need their own switches." : "Off. Sessions can browse and search. Optional interactions are disabled.") + "</small></span>" +
      '<button type="button" class="copybtn" data-fmengage="' + (e.on ? "off" : "on") + '">' + (e.on ? "Turn engagement off" : "Turn engagement on") + "</button></div>";
    if (yt) return h;
    var con = e.comments && e.on;
    h += '<div class="fmrow fmcomments"><span><b>Comments</b> <span class="fmpill ' + (con ? "s-warn" : "") + '">' + (con ? "On" : "Off") + '</span><small class="dmeta"> ' +
      (e.comments ? "Codex drafts comments." + (e.on ? "" : " None are left while engagement is off.") : "Codex drafts comments. Off until you turn it on.") + "</small></span>" +
      '<button type="button" class="copybtn" data-fmcomments="' + (e.comments ? "off" : "on") + '">' + (e.comments ? "Turn comments off" : "Turn comments on") + "</button></div>";
    return h;
  }
  /* Settings › Warming and posting (the iPhone farm's own settings for this account) */
  function accFarmSetHtml(a, activity) {
    var w = a.warming || {}, p = a.posting || {}, warm = a.status === "warming" || a.status === "needs_setup", ap = w.aroundPosts || { on: false, minutes: 5 }, h = "";
    h += '<section class="wscard"><h2 class="t-lbl">Warming and posting</h2>';
    /* 9 Dec 2026 (Luke: "this phone will have more than one account"): which phone runs it; the farm adds the account
       to that phone and switches to it before every task */
    var phs = (state.farm && state.farm.phones) || [], cur = a.phone || "";
    h += '<div class="fmrow fmpace"><b>Phone</b><select aria-label="Phone that runs this account" data-fmphone="1">' +
      (cur ? "" : '<option value="" selected>Choose a phone</option>') +
      phs.map(function (p) { return '<option value="' + esc(p.udid) + '"' + (p.udid === cur ? " selected" : "") + ">" + esc((p.name || "iPhone") + (p.model ? " · " + p.model : "")) + "</option>"; }).join("") +
      (cur && !phs.some(function (p) { return p.udid === cur; }) ? '<option value="' + esc(cur) + '" selected>A phone not reporting right now</option>' : "") +
      "</select></div>" +
      '<p class="dmeta edsmall">Sign the account in on that phone yourself (the app\'s Add account). Until it is, the account shows "Not signed in on the phone yet".</p>';
    h += '<div class="fmrow"><span><b>Track only</b> <span class="fmpill ' + (a.trackOnly ? "s-warn" : "") + '">' + (a.trackOnly ? "On" : "Off") + '</span><small class="dmeta"> Numbers and health checks only: no warming, no posting.</small></span>' +
      '<button type="button" class="copybtn" data-fmtrack="' + (a.trackOnly ? "off" : "on") + '">' + (a.trackOnly ? "Turn track only off" : "Turn track only on") + "</button></div>";
    h += '<div class="fmrow"><span><b>Warming</b> <span class="fmpill ' + (w.on ? "s-ok" : "") + '">' + (w.on ? "On" : "Off") + "</span>" +
      (warm ? " · day " + esc(a.warmDay || 0) + " of " + esc(w.daysNeeded) : " · done") + (a.nextSession ? " · next session " + esc(fTime(a.nextSession)) : "") + "</span>" +
      '<button type="button" class="copybtn" data-fmwarm="' + (w.on ? "off" : "on") + '">' + (w.on ? "Turn warming off" : "Turn warming on") + "</button></div>";
    /* 8 Dec 2026 (Luke: "this account is already warmed"): skip the warm-up, or set how many days it needs */
    h += '<div class="fmrow fmpace"><b>Warm-up</b><label>Days before posting ' + wsel("daysNeeded", w.daysNeeded, 0, 14) + "</label>" +
      (warm ? '<button type="button" class="copybtn" data-fmwarmed="1">Already warmed: start posting</button>' : "") + "</div>";
    h += '<p class="dmeta">' + esc(w.sessionsPerDay) + " sessions a day, " + esc(w.minMinutes) + "–" + esc(w.maxMinutes) + " minutes each.</p>";
    h += followSetHtml(a);
    /* Pamba round 2: "extra scrolling around posts" */
    var mins = ""; for (var mi = 1; mi <= 15; mi++) mins += '<option value="' + mi + '"' + (mi === ap.minutes ? " selected" : "") + ">" + mi + "</option>";
    h += '<div class="fmrow"><span><b>Extra scrolling around posts</b> <span class="fmpill ' + (ap.on ? "s-ok" : "") + '">' + (ap.on ? "On" : "Off") + '</span><small class="dmeta"> Scrolls the feed before and after each post, like a person.</small></span>' +
      '<label>Minutes <select data-fmaround="1">' + mins + "</select></label>" +
      '<button type="button" class="copybtn" data-fmaroundon="' + (ap.on ? "off" : "on") + '">' + (ap.on ? "Turn off" : "Turn on") + "</button></div>";
    h += '<div class="fmrow"><span><b>Search while warming</b></span><button type="button" class="copybtn" data-fmsearch="' + (w.searchOn ? "off" : "on") + '">' + (w.searchOn ? "On · turn off" : "Off · turn on") + "</button></div>";
    var terms = w.searchTerms || [];
    var recent = (activity || []).filter(function (x) { return x.kind === "warming" && x.account === a.id; })
      .sort(function (x, y) { return y.at - x.at; }).slice(0, 5);
    var tip = !w.searchOn ? "Search is off. Saved terms are kept." : !terms.length ? "Add a term to start searching." :
      a.platform === "instagram" ? "Each session tries one saved term. If no result opens, the phone uses Reels." :
      "Each session tries one or two saved terms. If no result opens, the phone uses For You.";
    h += '<div class="fm-search-log"><p>' + esc(tip) + '</p>';
    if (recent.length) {
      h += '<strong>Recent warm-ups</strong>';
      recent.forEach(function (x) {
        var opened = (x.summary || {}).searches || [];
        h += '<div><time>' + esc(fTime(x.at)) + '</time><span>' +
          (x.status === "failed" ? "Failed · " : "") +
          (opened.length ? "Opened results for " + esc(opened.join(" · ")) : "No search confirmed") + '</span></div>';
      });
    } else h += '<small>No recent warm-up reports</small>';
    h += '</div>';
    h += '<p class="fmchips">' + (w.searchTerms || []).map(function (t) { return chip(t, true); }).join("") + '</p><form class="fmaddterm" data-fmaddterm="1"><input type="text" maxlength="40" placeholder="Add a search term" aria-label="Add a search term" id="fmTermIn"><button type="submit" class="copybtn">Add</button></form>';
    /* 28 Dec 2026 (Luke: "remove that daily feature ... i'll organise all the posting myself"): no How often control.
       The Calendar is where posts are planned: any number a day, with a suggestion when a day already has some */
    h += '<p class="ednote edsmall">You plan the posts in the Calendar: as many a day as you book. When a day already has posts for an account, HQ suggests a free day. Posts stay 30 minutes apart on one phone and never go after 23:40, Irish time.</p>';
    h += '<div class="fmrow"><span><b>Posting</b> ' + (a.paused ? '<span class="fmpill s-warn">Paused</span>' : a.autoPaused ? '<span class="fmpill s-bad">Paused by itself</span>' : '<span class="fmpill s-ok">On</span>') + "</span>" +
      '<button type="button" class="copybtn" data-fmpause="' + (a.paused ? "resume" : "pause") + '">' + (a.paused ? "Resume this account" : "Pause this account") + "</button></div>";
    if (a.health) h += '<p class="dmeta">Health check ' + esc(fTime(a.health.at)) + ": " + esc(statusWords(a.health.text || a.health.status)) + "</p>";
    h += "</section>";
    return h;
  }
  /* ---------- Accounts v2 (8 Dec 2026) ----------
     Luke: "the content and accounts section is super fucked up, please review Pamba, let's get rid of the groups thing
     that's confusing ... literally make it like Pamba and somehow integrate our content system".
     Accounts is account-centric, like Pamba: Home (what needs you, what is coming up) · Accounts (ONE row per social
     account: its app, status, who or which phone runs it, what happens next; Post and Manage on the row) · Schedule ·
     Phones. An account's page has Overview · Schedule · Activity · Settings. The word "group" is gone: the stored page
     record (banks/pages.json) is still what Laura's uploads, the banks and the takes read, but a person only sees two
     account settings made from it, "What it posts" and "Same videos as" (netlify/lib/accounts.mjs keeps the record).
     Content › Library (it was Post) is the video library: pick a video, pick the accounts, Schedule. */
  var AV_PL = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["youtube", "YouTube"]];
  var AV_WORD = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
  var NEVER_FARM = ["badscandal", "badscandalfanedits"];
  /* 26 Dec 2026: on YouTube only the main account stays off the phones (farm.mjs BLOCKED_YOUTUBE) */
  function neverOn(pl, h) { return (pl === "youtube" ? NEVER_FARM.slice(0, 1) : NEVER_FARM).indexOf(h) >= 0; }
  var AC_TABS = [["overview", "Overview"], ["schedule", "Schedule"], ["activity", "Activity"], ["settings", "Settings"]];
  function aid(pl, h) { return pl + ":" + normH(h); }
  function famWord(k) { var f = ((state.setup && state.setup.families) || []).concat(GROUPS_DEF).filter(function (x) { return x.key === k; })[0]; return f ? f.label : ""; }
  function profileUrl(pl, h) { return pl === "tiktok" ? "https://www.tiktok.com/@" + h : pl === "youtube" ? "https://www.youtube.com/@" + h : "https://www.instagram.com/" + h + "/"; }
  /* "today 19:12", "tomorrow 08:20", "Thu 10 Dec 19:12" (the farm's own time) */
  function whenWord(at) {
    var d = fDay(at), t = fDay(Date.now());
    return (d === t ? "today" : d === dayShift(t, 1) ? "tomorrow" : dayWord(d)) + " " + fTime(at);
  }
  /* Accounts v3 (Luke: "warming sessions like Pamba"): "in 2 h 15 min" for what is coming, "started 12 min ago" for what
     is running; both tick on screen every 20 seconds without a redraw */
  function inWord(at, now) {
    var m = Math.round((Number(at) - (now || Date.now())) / 60000);
    if (m <= 0) return "any moment now";
    var hh = Math.floor(m / 60), dd = Math.floor(hh / 24);
    return "in " + (dd ? dd + " d" + (hh % 24 ? " " + (hh % 24) + " h" : "") : hh ? hh + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min");
  }
  function sinceWord(at, now) {
    var m = Math.max(0, Math.round(((now || Date.now()) - Number(at)) / 60000));
    return "started " + (m < 1 ? "just now" : m < 60 ? m + " min ago" : Math.floor(m / 60) + " h " + (m % 60) + " min ago");
  }
  function cdHtml(at) { return '<span class="fmcd" data-cd="' + esc(Number(at)) + '">' + esc(inWord(at)) + "</span>"; }
  function sinceHtml(at) { return '<span class="fmcd fmlive" data-since="' + esc(Number(at)) + '">' + esc(sinceWord(at)) + "</span>"; }
  function liveTick() {
    if (!document.querySelectorAll || document.hidden) return;
    [].forEach.call(document.querySelectorAll("#editsBody [data-cd]"), function (el) { el.textContent = inWord(Number(el.getAttribute("data-cd"))); });
    [].forEach.call(document.querySelectorAll("#editsBody [data-since]"), function (el) { el.textContent = sinceWord(Number(el.getAttribute("data-since"))); });
  }
  setInterval(liveTick, 20000);
  /* the phone working on a schedule row right now (farm-link's phones[].busy), and an account's phone */
  function busyOf(id) { var ph = ((state.farm && state.farm.phones) || []).filter(function (p) { return p.busy && p.busy.item === id; })[0]; return ph ? ph.busy : null; }
  function phoneOf(acc) {
    var f = state.farm || {}, a = (f.accounts || []).filter(function (x) { return x.id === acc; })[0], ph = a && a.phone ? (f.phones || []).filter(function (p) { return p.udid === a.phone; })[0] : null;
    return ph ? ph.name || ph.model || "iPhone" : "";
  }
  /* a schedule row's state in plain words: Scheduled · Running now · Done · Failed (a post keeps its own words) */
  var SW_WORD = { scheduled: "Scheduled", in_progress: "Running now", being_fixed: "Checking", posted: "Done", verified: "Done", completed: "Done", failed: "Failed", not_visible: "Failed", cancelled: "Cancelled", skipped: "Skipped", needs_caption: "Scheduled" };
  /* 17 Dec 2026: Post now was confirmed and the phone has not started yet. The row says Starting, then Posting now,
     then its result, and sits on top of the Calendar list and Activity under "Running now". */
  function startingNow(r) { return !!r && r.kind === "post" && !!r.postNow && r.status === "scheduled"; }
  function rowWord(r) {
    if (startingNow(r)) return "Starting";
    if (r.kind === "post" && r.platform && r.status === "posted") return r.platform === "tiktok" ? "Phone reported posted" : "Posted · awaiting match";
    if (r.kind === "post" && r.status === "verified") return "Profile matched";
    if (r.kind === "post" && r.status === "being_fixed" && r.platform === "tiktok") return "Unknown · check manually";
    return r.kind === "post" || r.kind === "story" ? FS_WORD[r.status] || r.status : SW_WORD[r.status] || r.status; }
  function rowLive(r) {
    if (r.status === "in_progress") { var b = busyOf(r.id); return " " + sinceHtml((b && b.since) || r.ranAt || r.at); }
    if ((r.status === "scheduled" || r.status === "needs_caption") && r.at && r.at > Date.now()) return " " + cdHtml(r.at);
    return "";
  }
  function mateWords(list) { return list.map(function (m) { return "@" + m.handle + " (" + (AV_WORD[m.platform] || m.platform) + ")"; }).join(" and "); }
  /* pure: ONE row per social account (exported for the tests). pages = the stored records, farm = GET farm/overview,
     uploads = GET setup's uploads (Laura's day per record and app), desk = the accounts recorded by hand. */
  function accountRows(pages, farm, uploads, desk) {
    var rows = [], seen = {}, f = farm && !farm.error ? farm : null, now = (f && f.now) || Date.now();
    var facc = {}, phones = {}, sched = (f && f.schedule) || [];
    ((f && f.accounts) || []).forEach(function (a) { if (a && a.id) facc[a.id] = a; });
    ((f && f.phones) || []).forEach(function (p) { phones[p.udid] = p; });
    var nextPost = function (id) { return sched.filter(function (r) { return r.account === id && r.kind === "post" && (r.status === "scheduled" || r.status === "needs_caption") && r.at > now; }).sort(function (a, b) { return a.at - b.at; })[0] || null; };
    /* 28 Dec 2026 (HQ audit): a post whose time has passed is not "Next": it is said as overdue beside the real next step */
    var latePost = function (id) { return sched.filter(function (r) { return r.account === id && r.kind === "post" && (r.status === "scheduled" || r.status === "needs_caption") && r.at && r.at <= now - 15 * 60000; }).sort(function (a, b) { return a.at - b.at; })[0] || null; };
    (pages || []).filter(function (p) { return p && !p.retired; }).forEach(function (p) {
      var mates = AV_PL.filter(function (x) { return p[x[0]]; }).map(function (x) { return { id: aid(x[0], p[x[0]]), platform: x[0], handle: hOf(p, x[0]) }; });
      mates.forEach(function (m) {
        if (seen[m.id]) return;
        var a = facc[m.id], U = uploads && uploads.pages && uploads.pages[p.id];
        rows.push({ id: m.id, platform: m.platform, handle: (a && a.handle) || hOf(p, m.platform) || m.handle, set: p.id, page: p, styles: stylesOfPg(p), sameAs: mates.filter(function (o) { return o.id !== m.id; }), runBy: displayOwner(p.runBy),
          perDay: (p.freq && Number(p.freq[m.platform])) || 0, notReady: (Array.isArray(p.warming) ? p.warming : []).indexOf(m.platform) >= 0, farm: a && a.enabled !== false ? a : null, up: U && U[m.platform] ? U[m.platform] : null });
        seen[m.id] = 1;
      });
    });
    /* on the farm with no record yet (set up before Accounts v2, or the sample) */
    Object.keys(facc).forEach(function (id) {
      var a = facc[id];
      if (seen[id] || a.enabled === false) return;
      rows.push({ id: id, platform: a.platform || id.split(":")[0], handle: a.handle || id.split(":")[1], set: "", page: null, styles: [], sameAs: [], runBy: "", perDay: 0, notReady: false, farm: a, up: null });
      seen[id] = 1;
    });
    /* only recorded by hand (the desk): numbers, no videos from HQ */
    (desk || []).filter(function (d) { return d && !d.retired && d.handle; }).forEach(function (d) {
      var pl = String(d.platform || "").toLowerCase(), id = aid(pl, d.handle);
      if (seen[id]) { rows.forEach(function (r) { if (r.id === id) r.desk = d; }); return; }
      rows.push({ id: id, platform: pl, handle: normH(d.handle), set: "", page: null, styles: [], sameAs: [], runBy: displayOwner(d.owner), perDay: 0, notReady: false, farm: null, up: null, desk: d, tracked: true });
      seen[id] = 1;
    });
    rows.forEach(function (r, i) { r.i = i; accFacts(r, phones, nextPost(r.id), now); var lp = r.farm && latePost(r.id); if (lp) r.overdue = { at: lp.at, status: lp.status }; });
    var rank = { bad: 0, warn: 1, ok: 2, neu: 3 };
    return rows.sort(function (a, b) { return rank[a.tone] - rank[b.tone] || a.i - b.i; });
  }
  /* a row's pill, who runs it, its one line and what happens next */
  function accFacts(r, phones, np, now) {
    var a = r.farm, pl = r.platform;
    r.app = AV_WORD[pl] || pl; r.neverFarm = neverOn(pl, normH(r.handle)) || neverOn(pl, normH(String(r.id || "").split(":")[1])); r.next = null; r.needs = ""; r.line = "";
    if (a) {
      var warm = a.status === "warming" || a.status === "needs_setup", ph = a.phone ? phones[a.phone] : null;
      r.tone = { "s-ok": "ok", "s-warn": "warn", "s-bad": "bad" }[FA_TONE[a.status] || ""] || "neu";
      r.pill = a.status === "warming" ? "Warming up · day " + (a.warmDay || 0) + " of " + (a.warmDaysNeeded || 7) : FA_WORD[a.status] || a.status;
      if (postingOff(a)) { r.tone = "neu"; r.pill = "Posting is off"; }
      /* 8 Dec 2026 (Luke): always say which phone runs it; a phone the farm named but isn't reporting right now still shows */
      r.runner = "iPhone farm" + (ph ? " · " + (ph.name || ph.model || "iPhone") : a.phone ? " · iPhone (not reporting right now)" : " · no phone yet");
      r.needs = statusWords(a.needs);
      r.line = a.trackOnly ? "Numbers and health checks only: nothing is posted" : a.status === "needs_setup" ? "Waiting for the phone to sign it in" : warm ? "Posting starts when the warm-up is done"
        : (a.scheduled || 0) + " scheduled · " + (a.posted || 0) + " posted" + (a.followers != null ? " · " + fNum(a.followers) + " followers" : "");
      var ws = a.nextSession && a.nextSession > now ? a.nextSession : 0;
      if (np && (!ws || np.at <= ws)) r.next = { at: np.at, word: "Post" };
      else if (ws) r.next = { at: ws, word: ({ verify: "Check post", stats: "Read stats", post: "Post", story: "Story", health: "Account check", warm: "Warm-up", scroll: "Scroll session" })[a.nextKind] || (warm ? "Warm-up" : "Scheduled task") };
      r.canSchedule = a.enabled !== false && !a.paused && !a.trackOnly && !a.autoPaused;
    } else if (pl === "youtube") {
      /* 26 Dec 2026: every channel posts from a phone; one not on a phone yet holds its Shorts */
      r.runner = "YouTube";
      if (r.neverFarm) { r.tone = "neu"; r.pill = "Posted by hand"; r.line = "A main account: never on the iPhone farm"; }
      else { r.tone = "warn"; r.pill = "Add to a phone"; r.line = "Add this channel to a phone. Its Shorts wait until then; TikTok and Instagram post as usual."; r.needs = r.line; }
    } else if (r.tracked) {
      var st = r.desk ? String(r.desk.status || "") : "";
      r.tone = st === "banned" || st === "restricted" ? "bad" : st === "paused" ? "warn" : "neu";
      r.pill = r.tone === "neu" ? "Tracked by hand" : st.charAt(0).toUpperCase() + st.slice(1);
      r.runner = r.runBy || "By hand"; r.line = "Numbers only: it gets no videos from HQ";
    } else {
      r.tone = "neu"; r.pill = r.notReady ? "Not ready for posts yet" : "Posted by hand"; r.runner = r.runBy || "By hand";
      r.line = r.neverFarm ? "A main account: never on the iPhone farm" : "Not on a phone: post on it yourself";
    }
    /* Accounts v3: the health a person set by hand (restricted, banned, paused) shows on the row and on Home */
    var hs = r.desk ? String(r.desk.status || "") : "";
    if (hs === "banned" || hs === "restricted") { r.tone = "bad"; if (!a) r.pill = hs === "banned" ? "Banned" : "Restricted"; if (!r.needs) r.needs = "Marked " + hs + " by hand."; }
    else if (hs === "paused" && !a && !r.tracked && r.tone !== "bad") { r.tone = "warn"; r.pill = "Paused"; }
    var iss = (r.up && r.up.issues) || [];
    if (iss.length) { var worst = iss.filter(function (i) { return i.tone === "bad"; })[0] || iss[0]; r.tone = worst.tone === "bad" ? "bad" : r.tone === "bad" ? "bad" : "warn"; if (!r.needs) r.needs = statusWords(worst.label) + "."; }
    return r;
  }
  function allRows() {
    var su = state.setup && !state.setup.error ? state.setup : null, d = wsData();
    return accountRows(su ? su.pages : [], state.farm, su ? su.uploads : null, d ? d.accounts : []);
  }
  function accRow(id) { return allRows().filter(function (r) { return r.id === id; })[0] || null; }
  function appTag(r) { return '<i class="acapp pl-' + esc(r.platform) + '">' + esc(r.app) + "</i>"; }
  /* 23 Dec 2026 (Farm tidy; Luke, 19 Dec: name the iPhone and the app, handles are often placeholders). The handle
     always follows, because one phone can hold two accounts of the same app. YouTube and by-hand accounts have no phone. */
  function placeOfAcc(id) {
    var f = state.farm && !state.farm.error ? state.farm : {}, a = (f.accounts || []).filter(function (x) { return x.id === id; })[0];
    if (!a || !a.phone) return "";
    var ph = (f.phones || []).filter(function (p) { return p.udid === a.phone; })[0];
    return ph ? phoneName(ph.name || ph.model) : "";
  }
  function namedAcc(id, fallback) {
    var place = placeOfAcc(id), a = place && fAccRec(id), pl = String(id).split(":")[0];
    return place ? place + " · " + (AV_WORD[pl] || pl) + " (@" + (a.handle || String(id).split(":").slice(1).join(":")) + ")" : fallback || fAcc(id);
  }
  function fAccRec(id) { return ((state.farm && state.farm.accounts) || []).filter(function (x) { return x.id === id; })[0] || {}; }
  /* views gained over the last 7 days of readings, and over the 7 before. Only readings that can be compared, only while
     the latest is under 3 days old, and never a guess: null when a reading is missing. */
  function viewsTrend(id) {
    var f = state.farm && !state.farm.error ? state.farm : null, all = f && f.totals && f.totals.accounts, t = all && all[id];
    var pts = ((t && t.series) || []).filter(function (x) { return x.views != null && x.comparable !== false; }).map(function (x) { return { d: Date.parse(x.day + "T12:00:00Z") / 86400000, v: Number(x.views) }; });
    if (pts.length < 2) return null;
    var last = pts[pts.length - 1], now = ((f.now || Date.now()) / 86400000);
    if (now - last.d > 3) return null;
    var near = function (d) { return pts.filter(function (x) { return Math.abs(x.d - d) <= 1; }).sort(function (a, b) { return Math.abs(a.d - d) - Math.abs(b.d - d); })[0] || null; };
    var a = near(last.d - 7), b = near(last.d - 14);
    if (!a || last.v < a.v) return null;
    var gain = Math.round((last.v - a.v) / (last.d - a.d) * 7);
    var prev = b && a.v >= b.v ? Math.round((a.v - b.v) / (a.d - b.d) * 7) : null;
    return { gain: gain, prev: prev, dir: prev == null ? "" : gain > prev * 1.1 ? "up" : gain < prev * 0.9 ? "down" : "flat" };
  }
  /* where the account's totals can't be compared week to week (most phone readings), what its own posts of the last 7 days
     have been read at. No arrow there: a newer post has simply had less time. */
  function postViews(id) {
    var f = state.farm && !state.farm.error ? state.farm : null, from = ((f && f.now) || Date.now()) - 7 * 86400000, n = 0, v = 0;
    ((f && f.schedule) || []).forEach(function (r) {
      if (r.account !== id || r.kind !== "post" || r.removed || !/^(posted|verified)$/.test(r.status) || (r.postedAt || r.at || 0) < from || !r.stats || r.stats.views == null) return;
      n++; v += Number(r.stats.views) || 0;
    });
    return n ? { n: n, views: v } : null;
  }
  function trendHtml(id) {
    var t = viewsTrend(id), p = t ? null : postViews(id);
    if (p) return '<span class="actrend"><b>' + esc(fNum(p.views)) + "</b> views <small>on " + p.n + (p.n === 1 ? " post" : " posts") + " from the last 7 days</small></span>";
    if (!t) return '<span class="actrend dmeta ac-empty-views" title="No recent views to compare"><span class="sr">No recent views to compare</span></span>';
    return '<span class="actrend"><b>+' + esc(fNum(t.gain)) + "</b> views in 7 days" + (t.dir ? ' <small class="tr-' + t.dir + '">' + (t.dir === "up" ? "↑ up from " : t.dir === "down" ? "↓ down from " : "→ level with ") + esc(fNum(t.prev)) + " the week before</small>" : "") + "</span>";
  }
  function postingOff(a) {
    return !!a && !a.trackOnly && a.status === "posting" && a.posting && a.posting.on === false;
  }
  function nextAccountLine(r, compact) {
    var action = r.next.word, when = whenWord(r.next.at);
    if (postingOff(r.farm) && (action === "Post" || action === "Story")) return (action === "Story" ? "Story booked " : "Booked ") + when;
    return (compact ? "Next: " + action.toLowerCase() : action) + " " + when;
  }
  /* 28 Dec 2026 (HQ audit): a booked post whose time has passed and that has not gone out */
  function overdueWords(r) { return "Post overdue since " + whenWord(r.overdue.at) + (r.overdue.status === "needs_caption" ? " (no caption yet)" : ""); }
  function accRowHtml(r, inNiche) {
    var id = esc(r.id), posts = r.styles.map(famWord).filter(Boolean).join(", ");
    /* inside a niche the heading already says what it posts and which accounts share its videos */
    var meta = inNiche === true ? "" : (posts ? "Posts " + posts : r.page && r.page.notSet ? (ownNiche(r.page) || NOTSET_WORD) : r.tracked ? "" : "What it posts isn't set yet") + (r.sameAs.length ? (posts || !r.tracked ? " · " : "") + "same videos as " + mateWords(r.sameAs) : "");
    var place = r.farm ? placeOfAcc(r.id) || (r.farm.phone ? "iPhone not reporting" : "No phone yet") : "";
    var next = r.next ? nextAccountLine(r, true) : r.line;
    if (r.overdue) next = overdueWords(r) + (r.next ? " · " + next : "");
    if (!r.farm && !r.neverFarm && r.platform === "youtube" && r.needs === r.line) next = "Shorts are on hold.";
    var reason = r.needs && r.needs !== r.line;
    var key = "ac-" + needHash(r.id);
    var description = [key + "-status", key + "-next", reason && key + "-needs", key + "-views", meta && key + "-posts"].filter(Boolean).join(" ");
    /* 23 Dec 2026 (Farm tidy): the whole row opens the account; Post a video is the first button on its page */
    return '<article class="acrow t-' + r.tone + '"><button type="button" class="acmain" data-fmacc="' + id + '" aria-label="Open ' + esc((place ? place + ", " : "") + "@" + r.handle + " on " + r.app) + '" aria-describedby="' + description + '">' +
      '<span class="acname">' + appTag(r) + (place ? "<b>" + esc(place) + '</b><small class="achandle">@' + esc(r.handle) + "</small>" : "<b>@" + esc(r.handle) + "</b>") + "</span>" +
      '<span class="acstat" id="' + key + '-status"><span class="fmpill s-' + r.tone + '">' + esc(r.pill) + "</span></span>" +
      '<span class="acwho" id="' + key + '-views">' + (r.farm || r.platform === "youtube" ? trendHtml(r.id) : '<span class="dmeta">' + esc(r.runner === "By hand" ? "Run by hand" : "Run by " + r.runner) + "</span>") + "</span>" +
      '<span class="acnext dmeta" id="' + key + '-next">' + esc(next) + "</span>" +
      (meta ? '<span class="acposts dmeta" id="' + key + '-posts">' + esc(meta) + "</span>" : "") +
      (reason ? '<span class="acneed" id="' + key + '-needs">' + esc(r.needs) + "</span>" : "") + '<i class="acgo" aria-hidden="true">›</i></button></article>';
  }
  /* the sets a new or moved account may join: every other record with no account on that app yet */
  function sameChoices(pl, ownSet) {
    var su = state.setup && !state.setup.error ? state.setup : null;
    return ((su && su.pages) || []).filter(function (p) { return p && !p.retired && p.id !== ownSet && !p[pl] && AV_PL.some(function (x) { return p[x[0]]; }); }).map(function (p) {
      var has = AV_PL.filter(function (x) { return p[x[0]]; });
      return { value: aid(has[0][0], p[has[0][0]]), label: has.map(function (x) { return "@" + hOf(p, x[0]) + " (" + x[1] + ")"; }).join(" + "), styles: stylesOfPg(p) };
    });
  }
  function famChecks(name, on, dis) {
    var fams = (state.setup && state.setup.families && state.setup.families.length ? state.setup.families : GROUPS_DEF);
    return '<div class="acchecks" role="group" aria-label="What it posts">' + fams.map(function (f) {
      return '<label class="fmswitch"><input type="checkbox" ' + name + '="' + esc(f.key) + '"' + (on.indexOf(f.key) >= 0 ? " checked" : "") + (dis ? " disabled" : "") + "> <span><b>" + esc(f.label) + "</b></span></label>";
    }).join("") + "</div>";
  }
  function perDaySel(attr, v) { var h = "<select " + attr + ">"; for (var i = 0; i <= 10; i++) h += '<option value="' + i + '"' + (i === (Number(v) || 0) ? " selected" : "") + ">" + (i ? i : "Not set") + "</option>"; return h + "</select>"; }
  /* + Add account: the app, its @handle, what it posts, and (optional) the account whose videos it also posts */
  /* + Add account opens a new niche: its three handles at once (one may be left out for now; the niche then shows
     what is missing). "Add one account" is the single form below (an app, its handle, Numbers only). */
  function addNicheHtml() {
    var f = state.addAcc, hs = f.handles || {}, never = function (h) { return NEVER_FARM.indexOf(normH(h)) >= 0; };
    var h = '<form class="wscard acadd" data-acaddform="1" novalidate aria-label="Add a niche"><h2 class="t-lbl">Add a niche</h2>' +
      '<p class="dmeta edsmall">A niche is three accounts that post the same videos: TikTok and Instagram (the iPhone farm posts them) and YouTube (Shorts after TikTok). Leave one empty if it doesn\'t exist yet: the niche shows it as missing until you add it.</p>';
    h += AV_PL.map(function (x) {
      return '<label class="fmfld">' + esc(x[1]) + (x[0] === "youtube" ? " channel" : "") + '<span class="fmat">@<input type="text" id="acAddH-' + x[0] + '" data-acaddh="' + x[0] + '" maxlength="31" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" value="' + esc(hs[x[0]] || "") + '" placeholder="' + (x[0] === "youtube" ? "the_channel" : "the_account") + '"></span></label>';
    }).join("");
    h += '<p class="fmfldl">What it posts</p>' + famChecks("data-acaddpost", f.posts || [], false);
    var farmable = ["tiktok", "instagram"].filter(function (pl) { return hs[pl] && !never(hs[pl]); });
    if (["tiktok", "instagram"].some(function (pl) { return hs[pl] && never(hs[pl]); })) h += '<p class="ednote">A main account is never put on the iPhone farm. It is listed as posted by hand.</p>';
    if (farmable.length || !(hs.tiktok || hs.instagram)) h += '<label class="fmswitch"><input type="checkbox" data-acadd="farm"' + (f.farm !== false ? " checked" : "") + "> <span><b>Run TikTok and Instagram on the iPhone farm</b><small class=\"dmeta\">They warm up for 7 days, then post once a week. Untick to post them by hand.</small></span></label>";
    h += '<p class="dmeta edsmall">Add the YouTube channel to a phone in Accounts: its Shorts wait until then, after TikTok.</p>';
    if (f.err) h += '<p class="ednote edwarn" role="alert">' + esc(f.err) + "</p>";
    return h + '<div class="edacts"><button type="submit" class="edok"' + (f.busy ? " disabled" : "") + ">" + (f.busy ? "Adding…" : "Add the niche") + '</button><button type="button" class="copybtn" data-acaddx="1">Cancel</button></div>' +
      '<p class="edsmall"><button type="button" class="fm-text" data-acaddone="1">Add one account on its own, or one HQ only keeps numbers for</button></p></form>';
  }
  function addAccHtml() {
    if (state.addAcc && state.addAcc.niche) return addNicheHtml();
    var f = state.addAcc, pl = f.platform, ch = sameChoices(pl, ""), pick = ch.filter(function (c) { return c.value === f.sameAs; })[0];
    var never = NEVER_FARM.indexOf(normH(f.handle)) >= 0;
    var h = '<form class="wscard acadd" data-acaddform="1" novalidate aria-label="Add an account"><h2 class="t-lbl">Add an account</h2>';
    var forN = f.forSet ? nicheList((state.setup && state.setup.pages) || []).filter(function (n) { return n.id === f.forSet; })[0] : null;
    if (forN) h += '<p class="acfornote">For the niche <b>' + esc(forN.name) + "</b>: " + esc(forN.missing.map(function (m) { return "Missing: " + (MISS_WORD[m] || m); }).join(" · ")) + ".</p>";
    h += '<div class="fmseg" role="radiogroup" aria-label="App">' + AV_PL.map(function (x) { return '<button type="button" role="radio" aria-checked="' + (x[0] === pl) + '" aria-selected="' + (x[0] === pl) + '" data-acaddpl="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>";
    h += '<label class="fmfld">Its @handle<span class="fmat">@<input type="text" id="acAddHandle" data-acadd="handle" maxlength="31" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" value="' + esc(f.handle || "") + '" placeholder="the_account"></span></label>';
    /* Accounts v3: an account HQ only keeps numbers for (it was Track only in the old view) */
    h += '<label class="fmswitch"><input type="checkbox" data-acadd="track"' + (f.track ? " checked" : "") + "> <span><b>Numbers only</b><small class=\"dmeta\">HQ keeps its numbers and health; it gets no videos.</small></span></label>";
    if (f.track) {
      if (f.err) h += '<p class="ednote edwarn" role="alert">' + esc(f.err) + "</p>";
      return h + '<div class="edacts"><button type="submit" class="edok"' + (f.busy ? " disabled" : "") + ">" + (f.busy ? "Adding…" : "Add account") + '</button><button type="button" class="copybtn" data-acaddx="1">Cancel</button></div></form>';
    }
    h += '<label class="fmfld">Posts the same videos as<select data-acadd="sameAs"><option value="">Nobody: it gets its own videos</option>' + ch.map(function (c) { return '<option value="' + esc(c.value) + '"' + (c.value === f.sameAs ? " selected" : "") + ">" + esc(c.label) + "</option>"; }).join("") + "</select></label>" +
      '<p class="dmeta edsmall">One TikTok, one Instagram and one YouTube can post the same videos. Two accounts on the same app never do.</p>';
    if (pick) h += '<p class="dmeta">It posts what ' + esc(pick.label.split(" + ")[0]) + " posts: " + esc(pick.styles.map(famWord).filter(Boolean).join(", ")) + ".</p>";
    else h += '<p class="fmfldl">What it posts</p>' + famChecks("data-acaddpost", f.posts || [], false);
    if (pl === "youtube") h += '<p class="dmeta edsmall">Add the YouTube channel to a phone in Accounts: its Shorts wait until then, after TikTok.</p>';
    else if (never) h += '<p class="ednote">@' + esc(normH(f.handle)) + " is a main account: it is never put on the iPhone farm. It is listed as posted by hand.</p>";
    else h += '<label class="fmswitch"><input type="checkbox" data-acadd="farm"' + (f.farm !== false ? " checked" : "") + "> <span><b>Run it on the iPhone farm</b><small class=\"dmeta\">It warms up for 7 days, then posts once a week. Untick to post it by hand.</small></span></label>";
    if (f.err) h += '<p class="ednote edwarn" role="alert">' + esc(f.err) + "</p>";
    return h + '<div class="edacts"><button type="submit" class="edok"' + (f.busy ? " disabled" : "") + ">" + (f.busy ? "Adding…" : "Add account") + '</button><button type="button" class="copybtn" data-acaddx="1">Cancel</button></div></form>';
  }
  /* ---- a niche is three accounts (8 Dec 2026, Luke: "we should have three acounts per niche youtube instagram tiktok
     laura oversees youtube"): its TikTok and Instagram, posted by the iPhone farm, and its YouTube channel, posted by
     Laura. A niche is one stored record; it is named by what it posts (the record's own name is never shown), with its
     first handle added when two niches post the same. A missing app is an amber line with a button into + Add account. */
  var MISS_WORD = { tiktok: "add the TikTok account", instagram: "add the Instagram account", youtube: "add the YouTube channel" };
  /* 25 Dec 2026 (Luke: "set the niche to its name, the not set yet doesn't need to be there, it is set"): a niche that
     posts no HQ video type yet but was given its own name (not just an @handle) is shown by that name */
  function ownNiche(p) { var n = p && p.notSet && typeof (p.shownName || p.name) === "string" ? (p.shownName || p.name).trim() : ""; return n && n.charAt(0) !== "@" ? n : ""; }   /* 29 Dec 2026: the name with the current @ */
  function postsWord(p) { if (ownNiche(p)) return ownNiche(p); if (p && p.notSet) return NOTSET_WORD; return stylesOfPg(p).map(famWord).filter(Boolean).join(", ") || "What it posts isn't set"; }
  // 19 Dec: stock and personal footage are two sources for the same destination.
  function journalGroup(p) { return !!p && p.herPhotos === true && stylesOfPg(p).indexOf("stock") >= 0; }
  function nicheName(p, pages) {
    var w = postsWord(p), twin = (pages || []).some(function (o) { return o && !o.retired && o.id !== p.id && AV_PL.some(function (x) { return o[x[0]]; }) && postsWord(o) === w; });
    var first = AV_PL.filter(function (x) { return p[x[0]]; })[0];
    // Identify same-style groups before renaming their headings so lock warnings keep every handle.
    if (journalGroup(p) && stylesOfPg(p).length === 1) w = "Herself Journal";
    return twin && first ? w + " · @" + hOf(p, first[0]) : w;   /* 11 Dec 2026: the current handle */
  }
  /* pure (exported for the tests): every live niche with a handle, its name and the apps it is missing, in app order */
  function nicheList(pages) {
    return (pages || []).filter(function (p) { return p && !p.retired && AV_PL.some(function (x) { return p[x[0]]; }); }).map(function (p) {
      return { id: p.id, page: p, name: nicheName(p, pages), missing: AV_PL.filter(function (x) { return !p[x[0]]; }).map(function (x) { return x[0]; }) };
    });
  }
  function missHtml(n, pl) {
    var app = (AV_PL.filter(function (x) { return x[0] === pl; })[0] || [pl, pl])[1];
    return '<div class="acmiss t-warn" role="note"><span class="acname"><i class="acapp pl-' + esc(pl) + '">' + esc(app) + '</i></span><span class="acmisst">Missing: ' + esc(MISS_WORD[pl] || "add it") + "</span>" +
      '<div class="acacts"><button type="button" class="copybtn" data-acaddfor="' + esc(n.id + "|" + pl) + '" aria-label="Add the ' + esc(app) + " account for " + esc(n.name) + '">Add it</button></div></div>';
  }
  function nicheHtml(n, rows) {
    var mine = AV_PL.map(function (x) { return [x[0], rows.filter(function (r) { return r.set === n.id && r.platform === x[0]; })[0] || null]; });
    var have = mine.filter(function (m) { return m[1]; }).length;
    return '<section class="acniche' + (n.missing.length ? " acniche-miss" : "") + '" aria-label="' + esc("Niche: " + n.name) + '"><h3 class="acnichet"><b>' + esc(n.name) + '</b><small class="dmeta">' +
      (have === 3 ? "TikTok · Instagram · YouTube" : have + " of 3 accounts") + "</small></h3>" +
      mine.map(function (m) { return m[1] ? accRowHtml(m[1], true) : missHtml(n, m[0]); }).join("") + lockFoldHtml(n.page) + "</section>";
  }
  /* 23 Dec 2026 (Farm tidy): the lock questions sat above every niche's accounts. Same buttons, folded under them. */
  function lockFoldHtml(pg) {
    var body = lockRowHtml(pg);
    if (!body) return "";
    var all = stylesOfPg(pg), n = all.filter(function (k) { return lockedOf(pg).indexOf(k) >= 0; }).length;
    return fold("lock-" + pg.id, "aclockf", "Niche lock <small>" + (n === all.length ? "Locked to these accounts" : n ? n + " of " + all.length + " locked" : "Not locked") + "</small>", body);
  }
  /* 11 Dec 2026 (Luke: "once an instagram account and tiktok account exist in one type of content it asks lock to these
     accounts and that niche is locked in"): per type the niche posts, "Lock <type> to these accounts?" (it has a TikTok
     and an Instagram), or "<type> is locked to these accounts" with Unlock. Buttons for Luke's login only. */
  function lockAskHtml(pg, type) {
    var m = me(), k = pg.id + "|" + type;
    if (!m || !m.owner || (state.lockNo || {})[k] || lockedOf(pg).indexOf(type) >= 0 || !pg.tiktok || !pg.instagram || stylesOfPg(pg).indexOf(type) < 0) return "";
    return '<div class="ednote aclock" role="group" aria-label="' + esc("Lock " + famWord(type)) + '"><p class="edq">Lock ' + esc(famWord(type)) + " to these accounts? <b>" + esc(setLine(pg)) + "</b></p>" +
      '<p class="dmeta edsmall">' + esc(famWord(type)) + " then only ever goes to them (and to any other niche you lock it to).</p>" +
      '<div class="edacts"><button type="button" class="edok" data-aclock="' + esc(k) + '|on"' + (state.fBusy === "aclock" ? " disabled" : "") + ">Yes, lock it</button>" +
      '<button type="button" class="copybtn" data-aclockno="' + esc(k) + '">Not now</button></div></div>';
  }
  function lockRowHtml(pg) {
    if (!pg) return "";
    var m = me(), h = "";
    stylesOfPg(pg).forEach(function (type) {
      if (lockedOf(pg).indexOf(type) >= 0) {
        h += '<div class="fmrow aclocked"><span><b>' + esc(famWord(type)) + '</b> <span class="fmpill s-ok">Locked to these accounts</span></span>' +
          (m && m.owner ? '<button type="button" class="copybtn" data-aclock="' + esc(pg.id + "|" + type) + '|off"' + (state.fBusy === "aclock" ? " disabled" : "") + ">Unlock</button>" : "") + "</div>";
      } else h += lockAskHtml(pg, type);
    });
    return h;
  }
  function nichesHtml(rows, pages) {
    var ns = nicheList(pages), ids = {}, rank = { bad: 0, warn: 1, ok: 2, neu: 3 };
    ns.forEach(function (n) {
      ids[n.id] = 1;
      n.rank = rows.filter(function (r) { return r.set === n.id; }).reduce(function (k, r) { return Math.min(k, rank[r.tone] != null ? rank[r.tone] : 3); }, n.missing.length ? 1 : 3);
    });
    ns = ns.map(function (n, i) { n.i = i; return n; }).sort(function (a, b) {
      // Within a severity, show an incomplete posting group before a complete one.
      var missing=function(n){return !n.page.notSet && n.missing.length ? 1 : 0;};
      return a.rank - b.rank || missing(b) - missing(a) || a.i - b.i;
    });
    var rest = rows.filter(function (r) { return !r.set || !ids[r.set]; });
    return ns.map(function (n) { return nicheHtml(n, rows); }).join("") +
      (rest.length ? '<section class="acniche acother" aria-label="Other accounts"><h3 class="acnichet"><b>Other accounts</b><small class="dmeta">not in a niche</small></h3>' + rest.map(accRowHtml).join("") + "</section>" : "");
  }
  function accountsListHtml(f) {
    var rows = allRows(), tab = rows.some(function (r) { return r.platform === state.alTab; }) ? state.alTab : "all", su = state.setup;
    var shown = tab === "all" ? rows : rows.filter(function (r) { return r.platform === tab; });
    var chips = '<div class="fmfilt acfilt" role="group" aria-label="App">' + [["all", "All"]].concat(AV_PL).map(function (x) {
      var n = x[0] === "all" ? rows.length : rows.filter(function (r) { return r.platform === x[0]; }).length;
      return x[0] !== "all" && !n ? "" : '<button type="button" class="copybtn' + (tab === x[0] ? " on" : "") + '" data-alpl="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + esc(x[1]) + " · " + n + "</button>";
    }).join("") + "</div>";
    var h = farmLight(f) + farmMsgHtml();
    h += state.addAcc ? addAccHtml() : '<div class="achead">' + chips + '<span class="acheadbtns"><button type="button" class="copybtn" data-acview="activity">Activity</button><button type="button" class="sendbtn acaddbtn" data-acaddopen="1">+ Add account</button></span></div>';
    if (su && su.error) h += '<p class="ednote edwarn">' + esc(su.error) + "</p>";
    if (!rows.length) h += '<div class="wscard"><p>' + (su ? "No account yet. Add your first TikTok, Instagram or YouTube account." : "Loading the accounts…") + "</p></div>";
    else h += '<div class="aclist">' + (state.addAcc ? "" : '<p class="achdr" aria-hidden="true"><span>Account</span><span>Status</span><span>Views</span><span>Next</span></p>') + (tab === "all" ? nichesHtml(rows, su && !su.error ? su.pages : []) : shown.map(accRowHtml).join("")) + "</div>";
    if (!state.addAcc && (tab === "all" || tab === "youtube")) h += channelSummaryHtml(f);
    return h + videosHtml(f);
  }
  /* 26 Dec 2026: how many YouTube channels are on a phone; the rest each say they need adding to one */
  function channelSummaryHtml(f) {
    var channels = f && f.youtube && f.youtube.channels;
    if (!Array.isArray(channels) || !channels.length) return "";
    var on=channels.filter(function(c){return c.phone;}), off=channels.filter(function(c){return !c.phone;});
    return '<section class="wscard yt-summary" aria-label="YouTube on the phones"><h2 class="t-lbl">YouTube on the phones</h2>'+
      '<p class="lyline">'+on.length+' of '+channels.length+(channels.length === 1 ? ' channel' : ' channels')+' on a phone</p>'+(off.length ? '<p class="lywhy">Shorts wait until you add these channels to a phone.</p><ul class="lylist">'+
      off.map(function(c){
        return '<li class="lyrow"><div class="lytext"><button class="fm-text" type="button" data-fmacc="'+esc(c.id)+'">@'+esc(c.handle)+
          '</button></div><span class="fmpill s-warn">Add to a phone</span></li>';
      }).join("")+'</ul>' : "")+'</section>';
  }
  function accTabsHtml(tabs, cur) {
    return '<div class="fmseg actabs" role="tablist" aria-label="Account">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === cur) + '" data-actab="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>";
  }
  function accVideosHtml(r) {
    var posts = r.styles.map(famWord).filter(Boolean).join(", ");
    return '<section class="wscard"><h2 class="t-lbl">Videos</h2><p>' + (posts ? "Posts <b>" + esc(posts) + "</b>" : r.page && r.page.notSet ? esc(ownNiche(r.page) || NOTSET_WORD) : "What it posts isn't set yet") + (r.sameAs.length ? " · the same videos as " + esc(mateWords(r.sameAs)) : " · its own videos") + ".</p>" +
      '<div class="edacts"><button type="button" class="copybtn" data-actab="settings">Edit video settings</button></div></section>';
  }
  function accOverviewHtml(r, d) {
    var a = d && d.account ? d.account : r.farm, h = "";
    if (a) {
      var w = a.warming || {}, warm = a.status === "warming" || a.status === "needs_setup", need = Number(w.daysNeeded != null ? w.daysNeeded : a.warmDaysNeeded) || 0, day = Math.min(Number(a.warmDay) || 0, need);
      h += '<section class="wscard acnextc"><h2 class="t-lbl">What happens next</h2>';
      if (r.overdue) h += '<p class="edwarn">' + esc(overdueWords(r)) + ". Cancel or move it in the Calendar.</p>";
      h += "<p><b>" + (r.next ? esc(nextAccountLine(r, false)) : a.trackOnly ? "Nothing: track only" : a.paused || a.autoPaused ? "Nothing: posting is paused" : "Nothing planned yet") + "</b></p>";
      if (warm && need) h += '<p class="dmeta">Warm-up day ' + esc(day) + " of " + esc(need) + ' · posting starts after it</p><div class="acbar" role="img" aria-label="Warm-up day ' + esc(day) + " of " + esc(need) + '"><i style="width:' + Math.round(day / need * 100) + '%"></i></div>';
      else if (!a.trackOnly) h += '<p class="dmeta">' + esc(a.scheduled || 0) + " scheduled · " + esc(a.posted || 0) + " posted" + (a.lastPost ? " · last post " + esc(dayWord(fDay(a.lastPost))) : "") + "</p>";
      /* 11 Dec 2026: how often, in plain words ("2 posts every 3 days") */
      /* 28 Dec 2026: no posts-a-day pace any more; only say when posting is off */
      if (!a.trackOnly && a.posting && a.posting.on === false) h += '<p class="dmeta acpace">Posting is off <button type="button" class="fm-text" data-actab="settings">Posting settings</button></p>';
      if (a.health) h += '<p class="dmeta">Health check ' + esc(dayWord(fDay(a.health.at))) + " " + esc(fTime(a.health.at)) + ": " + esc(statusWords(a.health.text || a.health.status)) + "</p>";
      h += "</section>";
    } else if (r.platform === "youtube") {
      h += ytCardHtml(r);
    } else if (!r.tracked) {
      h += '<section class="wscard"><h2 class="t-lbl">Posted by hand</h2><p>' + esc(r.line) + ".</p>" + (r.page ? upLines(r.page, r.platform) : "") +
        (r.neverFarm ? "" : '<div class="edacts"><button type="button" class="copybtn" data-acfarm="on"' + (state.fBusy === "acfarm" ? " disabled" : "") + ">Put it on the iPhone farm</button></div><p class=\"dmeta edsmall\">The phone warms it up for 7 days, then posts for you.</p>") + "</section>";
    } else {
      h += accTrackedHtml(r);
    }
    if (!r.tracked) h += accVideosHtml(r);
    if (a) {
      var t = a.totals || {};
      h += '<section class="wscard"><h2 class="t-lbl">Numbers</h2><div class="fmdtiles">' + [[a.followers != null ? fNum(a.followers) : "—", "followers"], [fNum(t.views || 0), "views"], [fNum(t.likes || 0), "likes"], [t.posts || 0, "posts"]].map(function (b) { return "<p><b>" + esc(b[0]) + "</b><span>" + esc(b[1]) + "</span></p>"; }).join("") + "</div>";
      var posts = ((d && d.posts) || []).filter(function (x) { return x.stats; });
      if (posts.length) h += fold("post-results-" + r.id, "acresults", "Results by post <small>" + posts.length + "</small>", '<div class="fmtwrap"><table class="fmstats"><thead><tr><th>Post</th><th>Views</th><th>Likes</th><th>Comments</th><th>Shares</th><th>Saves</th><th>Still watching at the end</th></tr></thead><tbody>' + posts.map(function (x) {
        var s = x.stats;
        return "<tr><td>" + (x.postUrl ? '<a href="' + esc(x.postUrl) + '" target="_blank" rel="noopener">' + esc(x.day || "") + "</a>" : esc(x.day || "")) + (x.verified === "verified" ? ' <span class="fmpill s-ok">Verified</span>' : "") + "</td><td>" + esc(fNum(s.views)) + "</td><td>" + esc(fNum(s.likes)) + "</td><td>" + esc(fNum(s.comments)) + "</td><td>" + esc(fNum(s.shares)) + "</td><td>" + esc(fNum(s.saves)) + "</td><td>" + (s.retentionEnd != null ? esc(s.retentionEnd) + "%" : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>");
      h += "</section>";
    }
    /* 8 Dec 2026: Laura keeps YouTube's record (her uploads and health checks): nothing to record by hand there */
    return h + (r.platform === "youtube" && !a ? "" : accRecordsHtml(r));
  }
  /* Settings › Videos: what it posts, which accounts post the same videos, posts a day (YouTube and by hand) */
  function accVideoSetHtml(r) {
    if (r.tracked) return "";
    var ch = sameChoices(r.platform, r.set), cur = r.sameAs.length ? r.sameAs[0].id : "", dr = state.acSet && state.acSet.id === r.id ? state.acSet : {};
    var same = dr.sameAs != null ? dr.sameAs : cur, posts = dr.posts || r.styles;
    var h = '<form class="wscard acset" data-acsetform="' + esc(r.id) + '" novalidate aria-label="Videos"><h2 class="t-lbl">Videos</h2><p class="fmfldl">What it posts</p>' + famChecks("data-acsetpost", posts, false) +
      /* 11 Dec 2026: "Not set yet": the niche posts nothing (it just warms up) until Luke ticks what it posts */
      '<label class="fmswitch"><input type="checkbox" data-acsetnone="1"' + ((dr.none != null ? dr.none : r.page && r.page.notSet) ? " checked" : "") + '> <span><b>Not set yet</b> <small class="dmeta">just warming up: it gets no videos until you tick what it posts</small></span></label>';
    if (r.sameAs.length) h += '<p class="dmeta edsmall">' + esc(mateWords(r.sameAs)) + (r.sameAs.length === 1 ? " posts" : " post") + " the same videos, so this changes there too.</p>";
    h += '<label class="fmfld">Posts the same videos as<select data-acset="sameAs"><option value=""' + (same === "" ? " selected" : "") + ">Nobody: it gets its own videos</option>" +
      (r.sameAs.length ? '<option value="' + esc(cur) + '"' + (same === cur ? " selected" : "") + ">" + esc(mateWords(r.sameAs)) + "</option>" : "") +
      ch.map(function (c) { return '<option value="' + esc(c.value) + '"' + (same === c.value ? " selected" : "") + ">" + esc(c.label) + "</option>"; }).join("") + "</select></label>";
    /* 8 Dec 2026 (Luke: "we need to remove posts a day not set"): no Videos a day box; YouTube follows the farm */
    if (r.platform === "youtube" && !r.farm) h += '<p class="dmeta edsmall">Add this channel to a phone: its Shorts wait until then, then post after TikTok.</p>';
    if (!r.farm) {
      h += '<label class="fmswitch"><input type="checkbox" data-acset="notReady"' + ((dr.notReady != null ? dr.notReady : r.notReady) ? " checked" : "") + "> <span><b>Not ready for posts yet</b><small class=\"dmeta\">Nothing is handed to it until you untick this.</small></span></label>";
    }
    /* 8 Dec 2026 (Luke): "we can remove the run by part in there": Settings shows the phone (above), no Run by box */
    if (state.fErr && state.fErr.id === "acset") h += '<p class="ednote edwarn" role="alert">' + esc(state.fErr.text) + "</p>";
    return h + '<div class="edacts"><button type="submit" class="edok"' + (state.fBusy === "acset" ? " disabled" : "") + ">Save</button></div></form>";
  }
  function accRemoveHtml(r) {
    if (r.tracked) return "";
    var arm = state.acRm === r.id, h = '<section class="wscard acdanger"><h2 class="t-lbl">Take it out of HQ</h2>';
    if (r.farm && !arm && r.platform === "youtube") h += state.farm && state.farm.canManageYoutube === true ? '<div class="fmrow"><span><b>iPhone farm</b><small class="dmeta"> Stop the phone running it. Its Shorts hold until it is on a phone again.</small></span><button type="button" class="copybtn" data-ytphone="off"' + (state.fBusy ? " disabled" : "") + ">Take it off the farm</button></div>" : "";
    else if (r.farm && !arm) h += '<div class="fmrow"><span><b>iPhone farm</b><small class="dmeta"> Stop the phone running it and post it by hand instead.</small></span><button type="button" class="copybtn" data-acfarm="off"' + (state.fBusy === "acfarm" ? " disabled" : "") + ">Take it off the farm</button></div>";
    h += arm ? '<p class="edq">Remove @' + esc(r.handle) + " from HQ? Its old posts and numbers stay. Nothing is deleted on " + esc(r.app) + '.</p><div class="edacts"><button type="button" class="edno" data-acrmyes="' + esc(r.id) + '"' + (state.fBusy === "acrm" ? " disabled" : "") + '>Yes, remove it</button><button type="button" class="copybtn" data-acrmno="1">Keep it</button></div>'
      : '<button type="button" class="fm-text fm-dangertext" data-acrm="' + esc(r.id) + '">Remove this account</button>';
    if (state.fErr && state.fErr.id === "acrm") h += '<p class="ednote edwarn" role="alert">' + esc(state.fErr.text) + "</p>";
    return h + "</section>";
  }
  function accountPageHtml(d) {
    var back = '<button type="button" class="fm-text" data-fmaccback="1">‹ All accounts</button>';
    var r = accRow(state.facc || (d && d.account && d.account.id) || "");
    if (!r && d && d.account) r = accountRows([], { accounts: [d.account], phones: [], schedule: d.schedule || [], now: d.now }, null, [])[0];
    if (!r) return back + (d && d.error ? '<p class="ednote edwarn">' + esc(d.error) + "</p>" : '<p class="dmeta">Opening the account…</p>');
    if (r.farm && d && d.error) return back + '<p class="ednote edwarn">' + esc(d.error) + "</p>";
    var a = d && d.account ? d.account : r.farm, panels = a && r.platform !== "youtube", panel = panels ? state.fPanel || "" : "", needs = (a && a.needs) || r.needs;
    var yt = !a && r.platform === "youtube";
    var tabs = a || yt ? AC_TABS : AC_TABS.filter(function (t) { return t[0] === "overview" || t[0] === "settings"; });
    var tab = tabs.some(function (t) { return t[0] === state.acTab; }) ? state.acTab : "overview";
    var h = back + '<section class="wscard fmaccpage"><div class="fmacth"><h2>' + appTag(r) + " @" + esc(r.handle) + '</h2><span class="fmpill s-' + r.tone + '">' + esc(r.pill) + "</span></div>";
    h += '<p class="dmeta">' + esc(r.runner) + (r.runBy && !yt && r.runner.indexOf(r.runBy) < 0 ? " · run by " + esc(r.runBy) : "") + (a ? " · " + (a.followers != null ? esc(fNum(a.followers)) + " followers" + (a.followersAt ? " (read " + esc(mcAgo(a.followersAt, Date.now())) + ")" : "") : "followers not read yet") + " · " + esc(a.daysOnFarm || 0) + (a.daysOnFarm === 1 ? " day" : " days") + " on the farm" : "") +
      ' · <a class="fm-text" href="' + esc(profileUrl(r.platform, r.handle)) + '" target="_blank" rel="noopener">Open on ' + esc(r.app) + " ↗</a></p>" + accTotalsLine(r.id) + farmMsgHtml();
    // The YouTube overview already opens with this exact notice.
    if (needs && !(yt && tab === "overview" && needs === r.needs)) h += '<p class="ednote edwarn" role="alert">' + esc(needs) + "</p>";
    /* the three things done on the phone (Pamba's account page buttons); the farm does none of them on YouTube */
    h += '<div class="edacts fmaccbtns">' + (r.tracked ? "" : '<button type="button" class="edok" data-acpost="' + esc(r.id) + '">Post a video</button>') + (panels ? [["profile", "Edit profile"], ["story", "Post a story"], ["follow", "Follow list"]].map(function (x) {
      return '<button type="button" class="copybtn" data-fmpanel="' + (panel === x[0] ? "" : x[0]) + '" aria-expanded="' + (panel === x[0]) + '">' + esc(x[1]) + "</button>";
    }).join("") : "") + "</div>";
    h += "</section>";
    if (a && !d) return h + '<p class="dmeta">Opening the account…</p>';
    if (panel === "profile") h += profileHtml(d);
    if (panel === "story") h += storyHtml(d);
    if (panel === "follow") h += followHtml(d);
    h += accTabsHtml(tabs, tab);
    if (yt && tab === "schedule") h += '<section class="wscard"><h2 class="t-lbl">Schedule</h2>' + scheduleListHtml(ytRows().filter(function (x) { return x.account === r.id; }), true) + "</section>";
    else if (yt && tab === "activity") h += '<section class="wscard"><h2 class="t-lbl">Activity</h2><p class="dmeta">Recent uploads and channel checks.</p>' + activityHtml(ytActs().filter(function (x) { return x.account === r.id; }), { rows: [] }) + "</section>";
    else if (tab === "schedule") h += '<section class="wscard"><h2 class="t-lbl">Schedule</h2>' + scheduleListHtml(d.schedule || [], true) + "</section>";
    else if (tab === "activity") h += '<section class="wscard"><h2 class="t-lbl">Activity</h2>' + activityHtml(d.activity || [], { rows: d.schedule || [] }) + "</section>";
    else if (tab === "settings") h += accVideoSetHtml(r) + (a ? accFarmSetHtml(a, d.activity) : "") + accRemoveHtml(r);
    else h += accOverviewHtml(r, d);
    return h;
  }
  /* ---- Home: what needs you, what is coming up, what the phones did (Pamba's Home) ---- */
  // Dismiss only the notices that were visible when the button was pressed.
  // Local storage contains opaque fingerprints under a per-login key. No account
  // names, captions, card bodies, review decisions or posting state are saved here.
  var needsCache = Object.create(null), lastNeeds=Object.create(null);
  function needHash(s) {
    var a=2166136261,b=333555777;
    for(var i=0;i<s.length;i++){
      a=Math.imul(a^s.charCodeAt(i),16777619);
      b=Math.imul(b^s.charCodeAt(s.length-1-i),2246822519);
    }
    return (a>>>0).toString(36)+"-"+(b>>>0).toString(36);
  }
  function needsKey() {
    var name=me() && me().name || state.posts && state.posts.me;
    return sample()?"sample":name?"hq.inbox.v2."+needHash(String(name)):"session";
  }
  function mutedIds() {
    var key=needsKey();
    if(needsCache[key])return needsCache[key];
    var ids=[];
    try{if(key!=="session" && key!=="sample") ids=JSON.parse(localStorage.getItem(key)||"[]");}catch(e){}
    needsCache[key]=Array.isArray(ids)?ids.filter(function(x){return typeof x==="string" && /^[a-z0-9]+-[a-z0-9]+$/.test(x);}).slice(-500):[];
    return needsCache[key];
  }
  function saveMuted(ids) {
    var key=needsKey();
    needsCache[key]=ids.slice(-500);
    try{if(key!=="session" && key!=="sample")localStorage.setItem(key,JSON.stringify(needsCache[key]));}catch(e){}
  }
  function needView(items) {
    var hidden=mutedIds(), cleared=[],shown=[];
    items.forEach(function(n){(hidden.indexOf(n.key)>=0 ? cleared : shown).push(n);});
    return {shown:shown,cleared:cleared};
  }
  function rememberNeeds(items){
    // Retire a dismissal when the same login observes the problem resolved.
    // Incomplete refreshes must not bring back previously cleared alerts.
    var f=state.farm, key=needsKey();
    if(key==="session" || !f || f.error || state.farmStale || !f.online ||
       !state.setup || state.setup.error || !state.posts || state.posts.error ||
       !state.track || state.track.error)return;
    var active=items.map(function(x){return x.key;}), before=lastNeeds[key]||[];
    var stored=mutedIds(), kept=stored.filter(function(id){return before.indexOf(id)<0 || active.indexOf(id)>=0;});
    if(kept.length!==stored.length)saveMuted(kept);
    lastNeeds[key]=active;
  }
  function accountNotice(account,text) {
    var match=((state.farm && state.farm.accounts)||[]).filter(function(a){return a.id===account;})[0];
    return needHash(JSON.stringify(["account",account,match && match.status,match && match.needs || text,match && match.health && match.health.at]));
  }
  function needsPanel(items,calendar,confirmed) {
    var inbox=needView(items), active=inbox.shown, old=inbox.cleared, total=active.length;
    /* 23 Dec 2026 (Farm tidy): Home shows what is broken plus enough to make five; the rest is one tap. Clear only ever
       clears the lines on screen. */
    var bad=active.filter(function(n){return n.tone==="bad";}).length, room=Math.max(5,bad), more=!calendar && total>room+1;
    if(more && !state.needsAll)active=active.slice(0,room);
    var list=function(rows){return rows.map(function(x){return x.key;}).join(" ");};
    var h='<section class="wscard '+(calendar?'fmneeds':'hmneeds')+(active.length?' has':'')+'">'+
      '<div class="hmneeds-head"><h2 class="t-lbl">Needs you'+(total?" · "+total:"")+'</h2>'+
      (active.length?'<button type="button" class="copybtn" data-needs-clear="'+list(active)+'" aria-label="Clear all visible alerts">'+(active.length<total?"Clear these":"Clear all")+'</button>':'')+'</div>';
    if(active.length) h+='<ul class="hmlist">'+active.map(function(n){
      return '<li'+(n.act?' class="hmneedact"':'')+'><button type="button" class="hmneed n-'+n.tone+'" '+n.go+'><i></i><span>'+esc(n.text)+'</span><b>›</b></button>'+(n.act||'')+'</li>';
    }).join("")+'</ul>';
    else h+='<p class="dmeta" role="status">'+(old.length?"No new alerts.":confirmed?"Nothing needs you.":"Waiting for a fresh report.")+'</p>';
    if(more)h+='<button type="button" class="fm-text hmmoreb" data-needsall aria-expanded="'+!!state.needsAll+'">'+(state.needsAll?"Show fewer":"Show "+(total-active.length)+" more")+'</button>';
    if(old.length)h+='<div class="hmrestore"><small class="dmeta">'+old.length+' cleared here</small><button type="button" class="copybtn" data-needs-restore="'+list(old)+'">Restore</button></div>';
    return h+'</section>';
  }
  function changeNeeds(button){
    var clear=button.hasAttribute("data-needs-clear"), key=clear?"data-needs-clear":"data-needs-restore";
    var ids=button.getAttribute(key).split(" ").filter(function(id){return /^[a-z0-9]+-[a-z0-9]+$/.test(id);});
    var stored=mutedIds().filter(function(id){return ids.indexOf(id)<0;});
    saveMuted(clear?stored.concat(ids):stored);
    var calendar=!!button.closest(".fmneeds");
    if(calendar)farmPatch();else navBadges();
    var next=document.querySelector((calendar?".fmneeds":".hmneeds")+(clear?" [data-needs-restore]":" [data-needs-clear]"));
    if(next && next.focus)next.focus({preventScroll:true});
  }
  function accountCheck() {
    var f=state.farm, setup=state.setup, rows=allRows(), bad={}, waiting=false, count=0;
    var since=state.farmAsOf?Math.max(0,Date.now()-state.farmAsOf):0;
    var age=f && Number.isFinite(f.lastSync) && Number.isFinite(f.now)?f.now-f.lastSync:NaN;
    if(!f || f.error || !f.online || state.farmStale || !setup || setup.error ||
       !Number.isFinite(age) || age<0 || age+since>=180000)waiting=true;
    var phones=f && !f.error && f.phones || [], seen=Object.create(null);
    phones.forEach(function(p){if(p.online)seen[p.udid]=true;});
    var health=Object.create(null);
    if(f && !f.error)phones.forEach(function(p){
      var checks=phoneChecks(p,f);
      Object.keys(checks).forEach(function(k){health[k]=checks[k].state;});
    });
    rows.forEach(function(r){
      var a=r.farm, yt=r.platform==="youtube";
      if(r.needs || r.tone==="bad" || (a && (a.autoPaused || BAD_ACC.indexOf(a.status)>=0 || health[r.id]==="bad"))){
        bad[r.id]=true;return;
      }
      if(a) {
        count++;
        if(!a.phone || !seen[a.phone] || !a.status || a.status==="needs_setup" || !a.heard ||
           !health[r.id] || health[r.id]!=="ok" || !a.health || !Number.isFinite(a.health.at) || a.health.at<=0 || a.health.at>(f.now||Date.now()))waiting=true;
      } else if(yt && !r.tracked) {
        count++;
        if(r.tone!=="ok")waiting=true;
      }
    });
    var n=Object.keys(bad).length;
    if(n)return {state:"error",bad:Object.keys(bad),text:n+(n===1?" account needs attention":" accounts need attention")};
    if(waiting || !count)return {state:"waiting",text:!f?"Checking accounts…":!count?"No accounts checked":"Waiting for a fresh check"};
    return {state:"ok",text:"All accounts OK"};
  }
  function homeNeeds() {
    var out = [], f = state.farm && !state.farm.error ? state.farm : null, now = (f && f.now) || Date.now(), rows = allRows();
    var add = function (tone, text, go, key, act) { var n = { tone: tone, text: text, go: go, key:key||needHash(tone+"|"+go+"|"+text) }; if (act) n.act = act; out.push(n); };
    rows.forEach(function (r) {
      if (!r.needs) return;
      var hint = !r.farm && !r.neverFarm && r.platform === "youtube" && r.needs === r.line ?
        "Add this channel to a phone to start Shorts." : r.needs;
      add(r.tone === "bad" ? "bad" : "warn", namedAcc(r.id, "@" + r.handle + " (" + r.app + ")") + ": " + hint, 'data-fmacc="' + esc(r.id) + '"',accountNotice(r.id,r.needs));
    });
    /* 23 Dec 2026 (Farm tidy): the Account checks row is gone from Home, so an account it flagged that has no line of its
       own yet gets one here */
    var flagged = accountCheck().bad || [];
    rows.forEach(function (r) { if (!r.needs && flagged.indexOf(r.id) >= 0) add("bad", namedAcc(r.id, "@" + r.handle + " (" + r.app + ")") + ": its last check found a problem.", 'data-fmacc="' + esc(r.id) + '"', accountNotice(r.id, "check")); });
    /* 28 Dec 2026 (Luke: a Resume follows button): follows the farm stopped by itself, with the button beside it */
    rows.forEach(function (r) {
      var fs = r.farm && r.farm.followStop;
      if (!fs || !fs.reason || r.platform === "youtube") return;
      var who = namedAcc(r.id, "@" + r.handle + " (" + r.app + ")");
      add("warn", who + ": " + followStopWords(fs) + (fs.pending ? " Resume sent: waiting for the farm." : ""), 'data-fmacc="' + esc(r.id) + '"',
        needHash(JSON.stringify(["followstop", r.id, fs.reason, fs.at, !!fs.pending])),
        fs.pending ? "" : '<button type="button" class="copybtn" data-fmfollowresume="' + esc(r.id) + '" aria-label="Resume follows on ' + esc(who) + '">Resume follows</button>');
    });
    /* 8 Dec 2026: a niche is three accounts; each one it lacks is said, with the button into + Add account */
    var su0 = state.setup && !state.setup.error ? state.setup : null;
    nicheList(su0 ? su0.pages : []).forEach(function (n) {
      // A group with no content yet is deliberately warming up. It can
      // still be completed in Accounts, but has no YouTube work to unblock.
      if (n.page.notSet) return;
      n.missing.forEach(function (pl) {
        add("warn", n.name + (pl === "youtube" ? ": add a YouTube channel" : ": no " + (pl === "tiktok" ? "TikTok" : "Instagram") + " account yet, the phones can't post it"), 'data-acaddfor="' + esc(n.id + "|" + pl) + '"');
      });
    });
    if (f) {
      if (!f.online && (f.accounts || []).length) add("bad", f.lastSync ? "The iPhone farm hasn't checked in since " + mcAgo(f.lastSync, now) + "." : "The iPhone farm hasn't checked in yet.", 'data-farea="phones"',needHash("offline|"+f.lastSync));
      var failed = (f.schedule || []).filter(function (x) { return x.kind === "post" && (x.status === "failed" || x.status === "not_visible") && (x.at || 0) > now - 3 * 86400000; });
      failed.forEach(function (x) { add("bad", "A post on " + namedAcc(x.account) + " " + (x.verified==="unknown"?"couldn’t be confirmed":x.status === "failed" ? "failed" : "isn't visible") + (x.day ? " (" + dayWord(x.day) + ")" : "") + ". Check the account before any retry.", 'data-farea="sched" data-hmtab="failed"',needHash(JSON.stringify([x.id,x.account,x.at,x.status,x.verified,x.ranAt]))); });
      var lib=SU(), live=lib && lib.suiteNow && lib.suiteNow(f,{max:4});
      if(live){
        var behind=live.late.concat(live.unconfirmed);
        if(behind.length)add("warn",behind.length+(behind.length===1?" booking is":" bookings are")+(live.late.length?" running late.":" awaiting a phone report."),'data-farea="sched"',needHash("late|"+behind.map(function(x){return x.id+x.at;}).sort().join("|")));
        if(live.phonesOff && f.online)add("bad",live.phonesOff+(live.phonesOff===1?" phone is":" phones are")+" offline.",'data-farea="phones"',needHash("phone|"+live.phones.filter(function(x){return !x.online;}).map(function(x){return x.udid;}).sort().join("|")));
      }
    }
    var red = missingCount();
    if (red) {
      var missing=[];
      (state.track.pages||[]).forEach(function(page){(page.items||[]).forEach(function(item){
        if(item.state==="missing" && item.postState!=="used")missing.push([page.id,item.id||item.edit||item.name,item.takenAt||item.at]);
      });});
      add("bad",red+(red===1?" video was":" videos were")+" taken but not seen posted after 48 hours.",'data-farea="sched"',needHash(JSON.stringify(["missing",red,missing.sort()])));
    }
    // A summary count can lag behind a confirmed booking in the same report.
    var booked = new Set();
    if (f) (f.schedule || []).concat(ytRows()).forEach(function (row) {
      if (calPost(row) && !row.removed && (["scheduled","needs_caption","being_fixed","in_progress"].includes(row.status) ||
          calOutcome(row) === "scheduled")) booked.add(row.account);
    });
    var ready = readyAccounts();
    rows.forEach(function (r) {
      if (r.needs || booked.has(r.id) || !ready.has(r.id)) return;
      var a = r.farm;
      if (a && r.set && (r.styles.length || ownNiche(r.page)) && r.canSchedule &&
          !postingOff(a) && !(a.scheduled > 0)) {
        /* the key is the one it had before the iPhone's name was added, so a line already cleared stays cleared */
        var go = 'data-acpost="' + esc(r.id) + '"', was = "@" + r.handle + " (" + r.app + ") has nothing scheduled.";
        add("warn", namedAcc(r.id, "@" + r.handle + " (" + r.app + ")") + " has nothing scheduled.", go, needHash("warn|" + go + "|" + was));
      }
    });
    var rank = { bad: 0, warn: 1, acc: 2 };
    return out.sort(function (x, y) { return rank[x.tone] - rank[y.tone]; });
  }
  /* 23 Dec 2026 (Farm tidy; Luke: quality of life). Home is four things: what needs you, what each iPhone is doing, what is
     next, this week. The accounts list, Account checks and Yesterday repeated other places (Accounts, Needs you,
     Accounts › Activity). What is not daily (numbers kept by hand, owners, learning, logins, Start over) is one tap away
     in Settings, the same blocks with the same buttons. */
  function homeHtml() {
    if (state.homeSet) return '<div class="fmfarm hmset"><button type="button" class="fm-text" data-hmset="">‹ Farm home</button><h2 class="hmseth" id="hmSetHead" tabindex="-1">Settings and records</h2></div>' + homeMoreHtml();
    return '<div class="fmfarm hmwrap" id="fmHomeBody">' + homeLiveHtml() + '</div><p class="hmsetlink"><button type="button" class="fm-text" data-hmset="1">Settings and records ›</button></p>';
  }
  /* each iPhone in one line: what it does now, else what it does next */
  function homePhonesHtml(f, now) {
    var ph = (f.phones || []).slice().sort(function (a, b) { return phoneName(a.name).localeCompare(phoneName(b.name)); }), check = accountCheck();
    var short = function (id) { var a = fAccRec(id), pl = String(id).split(":")[0]; return (AV_WORD[pl] || pl) + " @" + (a.handle || String(id).split(":").slice(1).join(":")); };
    return '<section class="wscard hmphones"><div class="hmphhead"><h2 class="t-lbl">iPhones</h2><small class="dmeta">' + (state.farmStale ? "Last known" : (f.online ? "Farm on" : "Farm not heard from") + (f.lastSync ? " · heard " + esc(mcAgo(f.lastSync, now)) : "")) + "</small></div>" +
      (ph.length ? '<ul class="hmphs">' + ph.map(function (p) {
        var busy = p.busy, c = phoneColour(p.name), item = busy && busy.item ? (f.schedule || []).filter(function (x) { return x.id === busy.item; })[0] : null;
        var line = !p.online ? "Not connected to the Mac mini" : busy ? esc(FK_WORD[busy.kind] || busy.kind) + (item ? " · " + esc(short(item.account)) : "") + (busy.since ? " · " + sinceHtml(busy.since) : "")
          : p.next && p.next.at ? "Free · next " + esc((FK_WORD[p.next.kind] || p.next.kind).toLowerCase()) + " " + esc(whenWord(p.next.at)) : "Free";
        return '<li><button type="button" class="hmph" data-farea="phones"><span class="fmphdot' + (c ? " ph-" + c : "") + '" aria-hidden="true"></span><span class="hmphid"><b>' + esc(phoneName(p.name || p.model)) + "</b><small>" + line + "</small>" + (p.wifi ? '<small class="edwarn">On Wi-Fi: turn it off on this phone</small>' : "") + "</span>" +
          '<span class="fmpill ' + (!p.online ? "s-bad" : busy ? "s-run" : "s-ok") + '">' + (!p.online ? "Offline" : busy ? "Working" : "Online") + "</span></button></li>";
      }).join("") + "</ul>" : '<p class="dmeta">No phone has checked in yet.</p>') +
      (check.state === "waiting" && allRows().length ? '<p class="dmeta">Account checks: ' + esc(check.text.charAt(0).toLowerCase() + check.text.slice(1)) + ".</p>" : "") + "</section>";
  }
  // Only an immediate post needs a seconds counter. Keep the ordinary countdowns in minutes.
  function cdWord(at) {
    var s = Math.round(((at || 0) - Date.now()) / 1000);
    return s > 0 ? "starts in " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") : "Waiting for the phone";
  }
  var cdTimer = null;
  function cdTick() {
    var els = document.querySelectorAll("[data-home-cd]");
    if (!els.length) { clearInterval(cdTimer); cdTimer = null; return; }
    els.forEach(function (el) {
      var word = cdWord(+el.getAttribute("data-home-cd"));
      if (el.textContent !== word) el.textContent = word;
    });
  }
  function homeNowHtml(rows) {
    if (!rows.length) return "";
    return '<section class="wscard hmnow" aria-live="polite"><h2 class="t-lbl">Posting now</h2><ol class="hmup">' + rows.map(function (r) {
      var st = r.status, out = calOutcome(r), line;
      if (out === "review" || out === "failed") line = '<span class="fmpill s-bad">Not confirmed</span> <small class="dmeta">Check the profile before any retry.</small>';
      else if (out === "published") line = '<span class="fmpill s-ok">Profile matched</span>';
      else if (out === "removed") line = '<span class="fmpill">' + esc(calWord(r)) + '</span>';
      else if (out === "reported" || st === "reported") line = '<span class="fmpill">Phone reported</span>';
      else if (st === "scheduled" || st === "needs_caption") {
        if (!cdTimer) cdTimer = setInterval(cdTick, 1000);
        line = '<small class="dmeta" role="timer" aria-live="off" data-home-cd="' + esc(r.at || 0) + '">' + esc(cdWord(r.at)) + "</small>" + (st === "needs_caption" ? ' <small class="dmeta">· preparing the caption</small>' : "");
      } else if (st === "in_progress") line = '<span class="fmpill s-run">On the phone now</span>';
      else line = '<small class="dmeta">' + esc(calWord(r)) + "</small>";
      return '<li class="g-' + esc(FS_GRP[st] || "scheduled") + '"><i></i><time>' + esc(r.at ? fTime(r.at) : "—") + "</time><span><b>" + esc(namedAcc(r.account)) + "</b> " + line + "</span></li>";
    }).join("") + '</ol></section>';
  }
  function homeOpenDays(accounts, now) {
    var cover = accounts.filter(function (a) { return typeof a.openDay === "string" && a.openDay; }).sort(function (a, b) { return a.openDay.localeCompare(b.openDay); });
    if (!cover.length) return "";
    var today = Date.parse(fDay(now));
    var lines = cover.map(function (a) {
      var days = Math.max(0, Math.round((Date.parse(a.openDay) - today) / 86400000));
      var until = days ? days + (days === 1 ? " day" : " days") + " covered" : "nothing booked today";
      var day = esc(dayWord(a.openDay));
      if (cover.length === 1) return '<p class="dmeta hmopen"><b>First open day</b> · @' + esc(a.handle) + " " + day + " (" + until + ")</p>";
      var app = AV_WORD[a.platform || String(a.id).split(":")[0]];
      return "<li><span>@" + esc(a.handle) + (app ? " · " + esc(app) : "") + '<br><small class="dmeta">' + until + "</small></span><b>" + day + "</b></li>";
    });
    if (cover.length === 1) return lines[0];
    return fold("open-days", "hmopen", "First open day <small>" + esc(dayWord(cover[0].openDay)) + " · By account</small>", '<ul class="edrows">' + lines.join("") + "</ul>");
  }
  function homeLiveHtml() {
    var f = state.farm, ok = f && !f.error, now = (ok && f.now) || Date.now(), rows = allRows(), report = window.HQReport, h = "";
    if (!ok && f && f.error) h = '<p class="ednote edwarn" role="status">' + esc(f.error) + "</p>";
    if (state.farmStale) h += '<p class="ednote edwarn">Unable to refresh. Showing last known phone information.</p>';
    var schedule = ok ? f.schedule || [] : [];
    var immediate = schedule.filter(function (r) {
      return r.kind === "post" && r.status !== "cancelled" && r.postNow && (r.postNow.at || 0) > now - 45 * 60000;
    }).sort(function (a,b) { return a.at - b.at; });
    h += homeNowHtml(immediate) + needsPanel(homeNeeds(), false, ok && !state.farmStale && f.online) + farmMsgHtml();
    var openLine = ok ? homeOpenDays(f.accounts || [], now) : "";
    // Keep four places for upcoming work after accounting for the two live sections.
    var shownRuns = (ok ? f.phones || [] : []).map(function (p) { return p.online && p.busy ? p.busy.item : ""; });
    var up = schedule.filter(function (r) {
      return (r.status === "scheduled" || r.status === "needs_caption" || r.status === "in_progress") && (r.at || 0) > now - 30 * 60000 &&
        immediate.indexOf(r) < 0 && !(r.status === "in_progress" && shownRuns.indexOf(r.id) >= 0);
    }).sort(function (a,b) { return a.at - b.at; }).slice(0, 4);
    var empty = !ok ? (f ? "Schedule unavailable." : "Loading schedule…") : immediate.length || shownRuns.some(Boolean) ? "Nothing else on the schedule." : "Nothing on the schedule.";
    var title = '<h2 class="t-lbl">Coming up</h2>';
    if (canCompose()) title = '<div class="hmphhead hmup-head">' + title + '<button type="button" class="edok" data-calupload="' + esc(fDay(Date.now())) + '">+ New post</button></div>';
    h += '<div class="hmgrid">' + (ok ? homePhonesHtml(f, now) : "") + '<section class="wscard">' + title + (up.length ? '<ol class="hmup">' + up.map(function (r) {
      return '<li class="g-' + esc(FS_GRP[r.status] || "scheduled") + '"><i></i><time>' + esc(r.at ? whenWord(r.at) : "—") + "</time><span><b>" + esc(FK_WORD[r.kind] || r.kind) + "</b> " + esc(namedAcc(r.account)) + (r.status === "needs_caption" ? ' <small class="dmeta">Preparing the caption</small>' : "") + (r.status === "in_progress" ? ' <span class="fmpill s-run">Running now</span>' : "") + (r.postNow && r.status !== "in_progress" ? ' <span class="fmpill s-run">Post now</span>' : "") + ' <small class="dmeta">' + rowLive(r) + "</small></span></li>";
    }).join("") + "</ol>" : '<p class="dmeta">' + empty + "</p>") + openLine + '<div class="edacts hmlinks"><button type="button" class="fm-text" data-farea="sched">Open the calendar ›</button><button type="button" class="fm-text" data-farea="farm" data-acview="activity">All activity ›</button></div></section></div>';
    h += report ? report.weekHtml(ok ? report.week(f, rows) : null, weekState()) : "";
    return h;
  }
  /* 23 Dec 2026: this was on Home; it is about the phones' connection, so it is said on Phones */
  function onePhoneHtml(f) {
    var phone = (f.schedule || []).filter(function (r) { return /^(scheduled|needs_caption|in_progress)$/.test(r.status) && r.kind === "post" && r.platform !== "youtube"; });
    var phones = (f.accounts || []).filter(function (a) { return a.phone && phone.some(function (r) { return r.account === a.id; }); }).map(function (a) { return a.phone; });
    return phones.length && phone.length > 1 && phones.every(function (id) { return id === phones[0]; }) ? '<p class="ednote edwarn">One phone carries all ' + phone.length + " scheduled posts. Check it before changing its connection.</p>" : "";
  }
  // Keep the drill-down through status refreshes without writing preferences.
  function weekState() {
    var panel=$("fmHomeBody"), open={open:false,platforms:{}};
    if (!panel || !panel.querySelectorAll) return open;
    open.open=!!panel.querySelector("[data-week-total][open]");
    [].forEach.call(panel.querySelectorAll("[data-week-platform][open]"),function(el){
      open.platforms[el.getAttribute("data-week-platform")]=true;
    });
    return open;
  }
  function replaceHome(hm) {
    var active=document.activeElement, key=null;
    if(active && active.closest && hm.contains && hm.contains(active) && active.tagName==="SUMMARY"){
      var d=active.closest("[data-week-total],[data-week-platform],[data-fold=open-days]");
      if(d)key=d.getAttribute("data-week-platform")||d.getAttribute("data-fold")||"total";
    }
    replaceHere(hm,homeLiveHtml());
    restoreUploadFocus(hm, active);
    if(key){
      var summary=hm.querySelector(key==="total"?"[data-week-total]>summary":key==="open-days"?"[data-fold=open-days]>summary":'[data-week-platform="'+key+'"]>summary');
      if(summary)summary.focus({preventScroll:true});
    }
  }
  /* an account's own totals on its page: "1.2K followers · 73.4K views · read today 21:14 by the phone" */
  function accTotalsLine(id) {
    var all = state.farm && !state.farm.error && state.farm.totals ? state.farm.totals.accounts : null, t = all && all[id], l = t && t.latest;
    if (!l) return "";
    var yt = /^youtube:/.test(id), bits = [];
    if (l.followers != null) bits.push(fNum(l.followers) + (yt ? " subscribers" : " followers"));
    if (l.views != null) bits.push(fNum(l.views) + " views" + (l.viewScope==="sample" ? " on sampled posts" : l.by==="phone" && !l.viewScope ? " (unverified)" : ""));
    if (l.posts != null) bits.push(fNum(l.posts) + (yt ? " videos" : " posts"));
    var by = !l.by || l.by === "phone" ? "read " + whenWord(l.at) + " by the phone" : "read " + whenWord(l.at);
    return '<p class="dmeta actotals">' + esc(bits.concat(by).join(" · ")) + "</p>";
  }
  var FST_WORD = { requested: "asked for", applied: "applied on the phone", failed: "failed", replaced: "replaced by a newer change" };
  function profileLines(x) {
    var f = x.fields || {}, out = [];
    Object.keys(f).forEach(function (k) {
      var v = f[k] || {}, ba = k === "photo" ? "new picture" : (v.before != null && v.before !== "" ? "“" + v.before + "” → " : "") + (v.after != null ? "“" + (v.after === "" ? "(empty)" : v.after) + "”" : "");
      out.push('<span class="fmpfl pf-' + esc(v.status || "") + '">' + esc(PF_WORD[k] || k) + (ba ? ": " + esc(ba) : "") + " · " + esc(FST_WORD[v.status] || v.status || "") + (v.why ? " (" + esc(v.why) + ")" : "") + "</span>");
    });
    if (x.switches) Object.keys(x.switches).forEach(function (k) { out.push('<span class="fmpfl">' + esc(k === "blockAiComments" ? "Block AI comments" : "Auto-appeal restrictions") + ": " + (x.switches[k] ? "on" : "off") + "</span>"); });
    return out.join("");
  }
  /* ---- Accounts v3 (8 Dec 2026; Luke: "the activity section like pamba has is solid") ----
     One feed, newest first, by day: the time, a dot, what it was (Warming session · 6 min), a pill with how it ended
     (Completed, Failed, Partly done; a health check says what it found), a line of what happened (20 videos · 2 likes ·
     searched "movie edits" · followed @x), the account and its phone when the feed covers every account, and its
     screenshots (the first three, the rest behind "View all"). On top: what is running now ("started 12 min ago") and
     what comes next with a countdown. Posts are in it for good: a post row is drawn from HQ's own post record (never
     trimmed), with its caption, link, result and numbers; the phone's sessions are kept 60 days here (then by month on
     the server). Filter: All · Sessions · Posts · Checks · Profile and follows. */
  var ACT_KIND = { yt_push: "Sent for publishing", yt_pickup: "Picked up from HQ", yt_upload: "Uploaded to YouTube", yt_complete: "Completed", yt_failed: "Upload failed", yt_issue: "Issue", yt_health: "Channel health", yt_stats: "Channel numbers", yt_note: "Note", yt_handback: "Handed back", warming: "Warming session", post: "Post", health: "Health check", verify: "Checked it's live", stats: "Read the numbers", note: "Note", profile: "Profile updated", story: "Story", follow: "Followed", archive: "Archived a post", "delete": "Deleted a post" };
  var ACT_TYPE = { yt_push: "posts", yt_pickup: "posts", yt_upload: "posts", yt_complete: "posts", yt_failed: "posts", yt_handback: "posts", yt_issue: "checks", yt_health: "checks", yt_stats: "checks", yt_note: "checks", warming: "sessions", post: "posts", story: "posts", archive: "posts", "delete": "posts", health: "checks", verify: "checks", stats: "checks", note: "checks", profile: "changes", follow: "changes" };
  var ACT_FILT = [["all", "All"], ["sessions", "Sessions"], ["posts", "Posts"], ["checks", "Checks"], ["changes", "Profile and follows"]];
  var ACT_PILL = { completed: ["s-ok", "Completed"], failed: ["s-bad", "Failed"], partial: ["s-warn", "Partly done"], requested: ["s-warn", "Asked for"] };
  /* the past of the feed: the phone's activity rows, plus every post HQ has a record of (joined by its item id) */
  function feedOf(items, rows) {
    var posts = {}, used = {};
    (rows || []).forEach(function (r) { if (r.kind === "post" && /^(posted|verified|failed|not_visible)$/.test(r.status)) posts[r.id] = r; });
    var out = (items || []).map(function (x) { var o = {}; Object.keys(x).forEach(function (k) { o[k] = x[k]; }); if (x.kind === "post" && x.item && posts[x.item] && posts[x.item].account===x.account) { o.row = posts[x.item]; used[x.item] = 1; } return o; });
    Object.keys(posts).forEach(function (id) {
      if (used[id]) return;
      var r = posts[id], okp = r.status === "posted" || r.status === "verified";
      out.push({ id: "post-" + id, account: r.account, at: r.postedAt || r.ranAt || r.at || 0, kind: "post", status: okp ? "completed" : "failed", text: okp ? "" : r.note || "", row: r, shots: [] });
    });
    return out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function shotsHtml(shots) {
    shots = shots || [];
    if (!shots.length) return "";
    /* 9 Dec 2026 (Luke: "if i click them i want them to open so i can see it"): each one opens full size in HQ */
    var img = function (sh) { return '<button type="button" class="fmshot" data-shot="' + esc(sh.url) + '" aria-label="Open the screenshot"><img loading="lazy" alt="Screenshot" src="' + esc(sh.url) + '"></button>'; };
    return '<span class="fmshots">' + shots.slice(0, 3).map(img).join("") + "</span>" +
      (shots.length > 3 ? '<details class="fold actmore"><summary>3 of ' + shots.length + " screenshots · View all</summary><span class=\"fmshots\">" + shots.slice(3, 30).map(img).join("") + "</span></details>" : "");
  }
  /* the screenshot viewer: the picture fitted to the screen; × , Esc or a tap beside the picture closes it. The phone
     sends one size (a JPEG up to 250 KB, GET farm/shot/<id>): the thumbnail is that same picture, so it opens as is. */
  var shotView = null;
  function shotViewHtml(url) {
    return '<button type="button" class="shotx" data-shotclose="1" aria-label="Close the screenshot">×</button><img class="shotimg" alt="Screenshot from the phone" src="' + esc(url) + '">';
  }
  function shotOpen(url, from) {
    if (shotView) shotClose();
    if (!url || !document.body || !document.createElement) return null;
    var root = document.createElement("div");
    root.className = "shotview";
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Screenshot");
    root.innerHTML = shotViewHtml(url);
    document.body.appendChild(root);
    shotView = { root: root, from: from || null };
    document.documentElement.classList.add("shot-open");
    var x = root.querySelector("[data-shotclose]"); if (x && x.focus) x.focus();
    return shotView;
  }
  function shotClose() {
    var V = shotView; if (!V) return null;
    shotView = null;
    if (V.root.parentNode) V.root.parentNode.removeChild(V.root);
    document.documentElement.classList.remove("shot-open");
    if (V.from && V.from.focus) V.from.focus();
    return V;
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest("[data-shot]");
    if (b && !(shotView && shotView.root.contains(b))) { ev.preventDefault(); ev.stopPropagation(); shotOpen(b.getAttribute("data-shot"), b); return; }
    var V = shotView;
    if (!V || !V.root.contains(ev.target)) return;
    /* the picture itself stays open; the × and anything around the picture close it */
    if (!(ev.target.classList && ev.target.classList.contains("shotimg"))) { ev.preventDefault(); ev.stopPropagation(); shotClose(); }
  }, true);
  document.addEventListener("keydown", function (ev) {
    var V = shotView; if (!V) return;
    if (ev.key === "Escape") { ev.preventDefault(); shotClose(); return; }
    /* the × is the one thing to press: Tab stays on it */
    if (ev.key === "Tab") { ev.preventDefault(); var x = V.root.querySelector("[data-shotclose]"); if (x && x.focus) x.focus(); }
  }, true);
  function actRowHtml(x, all) {
    var s = x.summary, bits = [], r = x.row;
    if (all) { bits.push(fAcc(x.account)); var ph = phoneOf(x.account); if (ph) bits.push(ph); else if (/^yt_/.test(x.kind)) bits.push("YouTube"); }
    if (s) { bits.push(s.videos + (s.videos === 1 ? " video" : " videos"));
      /* 28 Dec 2026 (Luke: "every session judges"): the share of judged videos that were on the niche */
      if (s.judged > 0 && s.niche != null) bits.push("niche " + Math.round(100 * s.niche / s.judged) + "%");
      /* 28 Dec 2026 (Luke: "make sure likes work"): a checked session's likes are ones the phone saw land */
      bits.push(s.likesChecked ? (s.likes || 0) + (s.likes === 1 ? " like" : " likes") + (s.likesUnconfirmed ? " (" + s.likesUnconfirmed + " unconfirmed)" : "") : (s.likes || 0) + (s.likes === 1 ? " like attempt" : " like attempts")); /* 28 Dec 2026: saves and reposts are confirmed on screen in checked sessions */
      if (s.saves) bits.push(s.saves + (s.likesChecked ? (s.saves === 1 ? " save" : " saves") : (s.saves === 1 ? " save attempt" : " save attempts")));
      if (s.reposts) bits.push(s.reposts + (s.reposts === 1 ? " repost" : " reposts"));
      if (s.savesUnconfirmed || s.repostsUnconfirmed) bits.push([s.savesUnconfirmed ? s.savesUnconfirmed + (s.savesUnconfirmed === 1 ? " save" : " saves") : "", s.repostsUnconfirmed ? s.repostsUnconfirmed + (s.repostsUnconfirmed === 1 ? " repost" : " reposts") : ""].filter(Boolean).join(" and ") + " unconfirmed");
      if(s.assessed!=null)bits.push(s.assessed+" assessed");
      if(s.unsure)bits.push(s.unsure+" uncertain");
      if(s.commentReads)bits.push(s.commentReads+" comment sections read");
      if(s.profileVisits)bits.push(s.profileVisits+" profile visits");
      if(s.skippedActions)bits.push(s.skippedActions+" skipped");
      if(s.interruptedActions)bits.push(s.interruptedActions+" interrupted");
      if(s.followUncertain)bits.push("Follow unconfirmed · held for review");
      if (s.follows) bits.push(s.follows + (s.follows === 1 ? " follow" : " follows")); if (s.searches && s.searches.length) bits.push("searched “" + s.searches.join("”, “") + "”"); }
    if (x.kind === "follow" && x.handle) bits.push("@" + x.handle);
    if (x.followers != null) bits.push(fNum(x.followers) + " followers");
    if ((x.shots || []).length) bits.push(x.shots.length + (x.shots.length === 1 ? " screenshot" : " screenshots"));
    var kind = x.source === "hq" ? "Profile change asked for" : x.kind === "follow" && x.status === "failed" ? "Follow failed" : ACT_KIND[x.kind] || x.kind;
    var pill = ACT_PILL[x.status] || ["", x.status || ""], word = pill[1];
    if(x.kind==="warming" && s && s.followUncertain && x.status==="completed"){
      pill=["s-warn","Review"]; word=pill[1];
    }
    /* a health check's pill says what it found (Pamba: "No restrictions"); a post's says where it stands */
    if (x.kind === "health" && x.status === "completed" && x.text && x.text.length <= 32) word = statusWords(x.text,"Account check").replace(/\.$/, "");
    if (r) {
      // Use the same evidence as Calendar. A phone report alone is still awaiting a profile check.
      var outcome = calOutcome(r);
      word = outcome === "published" ? "Verified" : outcome === "removed" ? "" : calWord(r);
      pill = [outcome === "failed" ? "s-bad" : outcome === "review" ? "s-warn" : outcome === "published" ? "s-ok" : "", word];
    }
    var lv = pill[0] === "s-bad" ? "red" : pill[0] === "s-warn" ? "yellow" : pill[0] ? "ok" : "next";
    var h = '<li class="pact lv-' + lv + '"><time>' + esc(fTime(x.at)) + '</time><i aria-hidden="true"></i><div class="pacb"><p class="pach"><b>' + esc(kind) + "</b>" + (x.durationSec ? '<span class="dmeta"> · ' + (x.durationSec % 60 ? Math.floor(x.durationSec / 60) + "m " + (x.durationSec % 60) + "s" : (x.durationSec / 60) + " min") + "</span>" : "") +
      (word ? ' <span class="fmpill ' + pill[0] + '">' + esc(word) + "</span>" : "") + (r && r.removed ? ' <span class="fmpill">' + (r.removed === "archive" ? "Archived" : "Deleted") + "</span>" : "") +
      (r && r.postUrl ? ' <a class="fm-text" href="' + esc(r.postUrl) + '" target="_blank" rel="noopener">Open ›</a>' : "") +
      (!r && x.url && /^https:\/\//.test(x.url) ? ' <a class="fm-text" href="' + esc(x.url) + '" target="_blank" rel="noopener">Open ›</a>' : "") + "</p>";
    if (bits.length) h += '<p class="dmeta">' + esc(bits.join(" · ")) + "</p>";
    if (x.text && x.source !== "hq" && !(x.kind === "health" && word !== pill[1] && pill[1] === "Completed")) h += '<p class="dmeta">' + esc(statusWords(x.text)) + "</p>";
    if (r && r.caption) h += '<p class="fmcap"><small class="fmcapl">' + esc(PL_WORD[platOf(r)] || "") + " caption</small> " + esc(r.caption) + (displayOwner(r.captionBy) ? ' <small class="dmeta">by ' + esc(r.captionBy) + "</small>" : "") + "</p>";
    if (r && r.hashtags) h += '<p class="fmcap fmtags"><small class="fmcapl">Hashtags</small> ' + esc(r.hashtags) + "</p>";
    if (r && r.note && r.note !== x.text) h += '<p class="dmeta">' + esc(statusWords(r.note)) + "</p>";
    if(r && r.stats && r.stats.avgWatchSec!=null) h+='<p class="dmeta">'+esc(r.stats.avgWatchSec)+"s average watch time</p>";
    if (r && r.stats) h += '<p class="dmeta">' + (r.stats.views==null?"—":esc(fNum(r.stats.views))) + " views · " + (r.stats.likes==null?"—":esc(fNum(r.stats.likes))) + " likes · " + (r.stats.comments==null?"—":esc(fNum(r.stats.comments))) + " comments · " + (r.stats.shares==null?"—":esc(fNum(r.stats.shares))) + " shares · " + (r.stats.saves==null?"—":esc(fNum(r.stats.saves))) + " saves</p>";
    if (x.kind === "profile") h += '<span class="fmpfls">' + profileLines(x) + "</span>";
    return h + shotsHtml(x.shots) + "</div></li>";
  }
  /* what is running and what comes next (from the schedule), above the feed */
  function actNowHtml(rows, all) {
    var now = Date.now(), run = (rows || []).filter(function (r) { return r.status === "in_progress" || r.status === "being_fixed" || startingNow(r); });
    var next = (rows || []).filter(function (r) { return (r.status === "scheduled" || r.status === "needs_caption") && (r.at || 0) > now && !startingNow(r); }).sort(function (a, b) { return a.at - b.at; }).slice(0, all ? 6 : 4);
    if (!run.length && !next.length) return "";
    var line = function (r, live) {
      var ph = all ? phoneOf(r.account) : "";
      return '<li class="pact ' + (live ? "lv-run" : "lv-next") + '"><time>' + esc(r.at ? fTime(r.at) : "—") + '</time><i aria-hidden="true"></i><div class="pacb"><p class="pach"><b>' + esc(r.kind === "warm" ? "Warming session" : FK_WORD[r.kind] || r.kind) + "</b>" +
        ' <span class="fmpill ' + (live ? "s-run" : "") + '">' + esc(live && r.status === "in_progress" ? (r.kind === "post" ? "Posting now" : "Running now") : rowWord(r)) + "</span> " + '<small class="dmeta">' + rowLive(r) + "</small></p>" +
        (all || r.at ? '<p class="dmeta">' + esc([all ? fAcc(r.account) : "", ph, live ? "" : r.at ? whenWord(r.at) : ""].filter(Boolean).join(" · ")) + "</p>" : "") + "</div></li>";
    };
    return (run.length ? '<h3 class="fmday">Running now</h3><ol class="pacl">' + run.map(function (r) { return line(r, true); }).join("") + "</ol>" : "") +
      (next.length ? '<h3 class="fmday">Coming up</h3><ol class="pacl">' + next.map(function (r) { return line(r, false); }).join("") + "</ol>" : "");
  }
  function activityHtml(items, opts) {
    opts = opts || {};
    var all = !!opts.all, feed = feedOf(items || [], opts.rows);
    var tab = feed.some(function (x) { return (ACT_TYPE[x.kind] || "checks") === state.actF; }) ? state.actF : "all";
    var count = function (k) { return k === "all" ? feed.length : feed.filter(function (x) { return (ACT_TYPE[x.kind] || "checks") === k; }).length; };
    var chips = feed.length ? '<div class="fmfilt actfilt" role="group" aria-label="Show">' + ACT_FILT.map(function (x) {
      var n = count(x[0]);
      return x[0] !== "all" && !n ? "" : '<button type="button" class="copybtn' + (tab === x[0] ? " on" : "") + '" data-actf="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + esc(x[1]) + " · " + n + "</button>";
    }).join("") + "</div>" : "";
    var shown = tab === "all" ? feed : feed.filter(function (x) { return (ACT_TYPE[x.kind] || "checks") === tab; });
    var top = tab === "all" || tab === "sessions" || tab === "posts" ? actNowHtml((opts.rows || []).filter(function (r) { return tab === "all" || (tab === "posts") === (r.kind === "post" || r.kind === "story"); }), all) : "";
    if (!feed.length && !top) return '<p class="dmeta">Nothing yet. The phone\'s sessions, posts and health checks show here.</p>';
    var by = {}, days = [], today = fDay(Date.now());
    shown.forEach(function (x) { var k = fDay(x.at); if (!by[k]) { by[k] = []; days.push(k); } by[k].push(x); });
    return chips + top + days.map(function (k) {
      return '<h3 class="fmday">' + esc(k === today ? "Today" : k === dayShift(today, -1) ? "Yesterday" : dayWord(k)) + '</h3><ol class="pacl">' + by[k].map(function (x) { return actRowHtml(x, all); }).join("") + "</ol>";
    }).join("");
  }
  /* the Activity view across every account (from Home and from Accounts), with an account filter */
  function activityAllHtml(f) {
    var accs = (f.accounts || []).concat(ytAccs()), fa = accs.some(function (a) { return a.id === state.actAcc; }) ? state.actAcc : "";
    var items = (f.activity || []).concat(ytActs()).filter(function (x) { return !fa || x.account === fa; }), rows = (f.schedule || []).filter(function (r) { return !fa || r.account === fa; });
    var pick = accs.length > 1 ? '<label class="fmsacc">Account <select data-actacc="1"><option value="">All accounts</option>' + accs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === fa ? " selected" : "") + ">" + esc(a.label) + "</option>"; }).join("") + "</select></label>" : "";
    return '<button type="button" class="fm-text" data-acview="">‹ All accounts</button>' + farmLight(f) + dailyHtml(f.daily) + '<section class="wscard"><h2 class="t-lbl">Activity</h2><p class="dmeta">Phone activity and YouTube publishing history. Up to 40 events per phone account (200 total). Open an account for older events.</p>' + pick + activityHtml(items, { rows: rows, all: true }) + "</section>";
  }
  /* a post's options: cover frame, first comment, "any time that day" (Pamba round 2) */
  function optLine(r) {
    var b = [];
    if (r.coverSec != null) b.push("cover at " + r.coverSec + " s");
    if (r.firstComment) b.push("first comment: “" + r.firstComment + "”");
    if (r.dayOnly) b.push("any time that day (HQ picked the minute)");
    return b.length ? '<p class="dmeta fmopts">' + esc(b.join(" · ")) + "</p>" : "";
  }
  function removalLine(r) {
    var m = r.removal;
    if (!m) return "";
    var w = m.type === "archive" ? "Archive" : "Delete";
    if (m.status === "requested") return '<p class="dmeta">' + w + " asked for: waiting for the phone.</p>";
    if (m.status === "done") return '<p class="dmeta">' + (m.type === "archive" ? "Archived" : "Deleted") + " on the phone" + (m.doneAt ? " " + esc(dayWord(fDay(m.doneAt))) + " " + esc(fTime(m.doneAt)) : "") + ".</p>";
    return '<p class="ednote edwarn">' + w + " failed" + (m.why ? ": " + esc(m.why) : "") + ".</p>";
  }
  /* 2 Jan 2027: a tag may be emoji (#💕), as netlify/lib/hashtags.mjs */
  function hasTag(text) { return /(^|\s)#[\p{L}\p{M}\p{N}_\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F]*[\p{L}\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(String(text || "")); }
  /* one schedule row: the time, what, the account, its status; a post's caption and the person's buttons */
  function schedRowHtml(r, oneAcc, inAgenda) {
    if (r.kind === "youtube") return ytRowHtml(r, oneAcc, inAgenda);
    var out = calOutcome(r), issue = out === "failed" || out === "review";
    var tone = out === "failed" ? "s-bad" : out === "review" ? "s-warn" : calGroup(r) === "posted" ? "s-ok" : r.status === "in_progress" || startingNow(r) ? "s-run" : "";
    var id = esc(r.id), arm = state.fArm === r.id, busy = state.fBusy === r.id, h = "", pl = PL_WORD[platOf(r)] || "";
    var waiting = r.status === "needs_caption" || r.status === "scheduled" || r.status === "being_fixed";
    h += '<li class="fmsrow s-' + esc(r.status) + " g-" + calGroup(r) + '"><div class="fmsrh"><time>' + (r.at ? esc(fTime(r.at)) : "—") + "</time> <b>" + esc(FK_WORD[r.kind] || r.kind) + "</b>" + (oneAcc ? "" : " · " + esc(fAcc(r.account))) +
      ' <span class="fmpill ' + tone + '">' + esc(inAgenda && out === "published" ? "Profile matched" : calWord(r)) + "</span>" + rowLive(r) +
      (r.postUrl ? ' <a class="fm-text" href="' + esc(r.postUrl) + '" target="_blank" rel="noopener">Open ›</a>' : "") + "</div>";
    if (!inAgenda && issue) h += calReasonHtml(r);
    if (r.kind === "post") {
      /* each app has its own post item and its own caption (Pamba round 2: said plainly) */
      /* 29 Dec 2026 (Luke: "we should always control the hashtags"): the caption is the description; the hashtags are
         Luke's own, kept apart, and the farm types them after it. Old posts without hashtags show as they always did. */
      if (state.fEdit === r.id) h += '<form class="fmcapedit" data-fmcapform="' + id + '"' + (r.caption ? "" : ' data-fmcapnone="1"') + '><label class="fmfld">' + esc(pl) + ' caption<textarea id="fmCapIn" maxlength="2200" rows="3">' + esc(r.caption || "") + '</textarea></label>' +
        '<label class="fmfld">Hashtags <small class="dmeta">typed after the description, like #movieedit #scene</small><input id="fmTagsIn" maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(r.hashtags || "") + '"></label>' +
        '<div class="edacts"><button type="submit" class="edok"' + (busy ? " disabled" : "") + '>Save caption</button><button type="button" class="copybtn" data-fmcapx="1">Cancel</button></div></form>';
      else h += '<p class="fmcap">' + (r.caption ? '<small class="fmcapl">' + esc(pl) + " caption</small> " + esc(r.caption) + ' <small class="dmeta">' + (displayOwner(r.captionBy) ? "by " + esc(r.captionBy) : "") + "</small>" : r.status === "needs_caption" ? '<span class="dmeta">Preparing the caption for ' + esc(pl) + "…" + (r.captionError ? " (last try: " + esc(statusWords(r.captionError,"Caption needs review")) + ")" : "") + "</span>" : "") + "</p>" +
        (r.hashtags ? '<p class="fmcap fmtags"><small class="fmcapl">Hashtags</small> ' + esc(r.hashtags) + "</p>" :
          r.hq && waiting && !r.frozen && !hasTag(r.caption) ? '<p class="dmeta">No hashtags on this post. Edit caption to add yours.</p>' : "") +
        (r.tagsLeft && waiting ? '<p class="dmeta">' + esc(r.tagsLeft) + "</p>" : "");
      h += optLine(r);
      if (r.ranAt && r.ranAt !== r.at) h += '<p class="dmeta">The phone was busy: it went at ' + esc(fTime(r.ranAt)) + ".</p>";
      if (!issue && r.note) h += '<p class="dmeta">' + esc(statusWords(r.note)) + "</p>";
      if (r.measures) h += '<p class="dmeta">' + ["24h","72h","7d"].map(function (k) { var sample = r.measures[k]; return k + " · " + (sample && sample.views != null ? esc(fNum(sample.views)) + " views" : "no reading"); }).join(" · ") + "</p>";
      if(r.stats && r.stats.avgWatchSec!=null) h+='<p class="dmeta">'+esc(r.stats.avgWatchSec)+"s average watch time</p>";
      if (r.stats) h += '<p class="dmeta">' + (r.stats.views==null?"—":esc(fNum(r.stats.views))) + " views · " + (r.stats.likes==null?"—":esc(fNum(r.stats.likes))) + " likes · " + (r.stats.comments==null?"—":esc(fNum(r.stats.comments))) + " comments · " + (r.stats.shares==null?"—":esc(fNum(r.stats.shares))) + " shares · " + (r.stats.saves==null?"—":esc(fNum(r.stats.saves))) + " saves</p>";
      h += removalLine(r);
    }
    if (r.kind === "story") {
      h += '<p class="dmeta">' + (String(r.fileType || "").indexOf("video") === 0 ? "Video" + (r.seconds ? " · " + esc(Math.round(r.seconds)) + " s" : "") : "Picture") + " · everyone, 24 hours</p>";
      if (r.ranAt && r.ranAt !== r.at) h += '<p class="dmeta">It went at ' + esc(fTime(r.ranAt)) + ".</p>";
      if (!issue && r.note) h += '<p class="dmeta">' + esc(statusWords(r.note)) + "</p>";
    }
    if (state.fMove === r.id) {
      var day0 = r.day || fDay(Date.now()), opts = "";
      for (var i = 0; i < 14; i++) { var dd = dayShift(fDay(Date.now()), i); opts += '<option value="' + dd + '"' + (dd === day0 ? " selected" : "") + ">" + esc(dayWord(dd)) + "</option>"; }
      if (day0 > dayShift(fDay(Date.now()), 13)) opts += '<option value="' + esc(day0) + '" selected>' + esc(dayWord(day0)) + "</option>";
      h += '<form class="fmmove" data-fmmoveform="' + id + '"><label>Day <select id="fmMoveDay">' + opts + '</select></label><label>Time <input type="time" id="fmMoveTime" value="' + (r.at && !r.dayOnly ? esc(fTime(r.at)) : "") + '"></label>' +
        '<div class="edacts"><button type="submit" class="edok"' + (busy ? " disabled" : "") + '>Move</button><button type="button" class="copybtn" data-fmmovex="1">Keep it</button></div><p class="dmeta">Leave the time empty for any time that day: HQ picks a free minute.</p></form>';
    } else if (state.fOpt === r.id) {
      h += '<form class="fmoptform" data-fmoptform="' + id + '"><label class="fmfld">Cover frame <small class="dmeta">seconds into the video, empty = the app\'s choice</small><input type="number" id="fmOptCover" min="0" max="600" step="0.1" inputmode="decimal" value="' + (r.coverSec != null ? esc(r.coverSec) : "") + '"></label>' +
        '<p class="dmeta">Automatic comments are disabled.</p>' +
        '<div class="edacts"><button type="submit" class="edok"' + (busy ? " disabled" : "") + '>Save options</button><button type="button" class="copybtn" data-fmoptx="1">Cancel</button></div></form>';
    } else if (state.fRm && state.fRm.id === r.id) {
      var del = state.fRm.type === "delete";
      h += '<p class="edq">' + (del ? "Delete this post from " + esc(pl) + "? It can't be brought back." : "Archive this post on " + esc(pl) + "? It is hidden from the profile, not deleted.") + "</p><div class=\"edacts\"><button type=\"button\" class=\"edno\" data-fmrmyes=\"" + id + '"' + (busy ? " disabled" : "") + ">" + (del ? "Yes, delete it" : "Yes, archive it") + '</button><button type="button" class="copybtn" data-fmrmno="1">Keep it</button></div>';
    } else if (arm) {
      h += '<p class="edq">Cancel this ' + esc((FK_WORD[r.kind] || "").toLowerCase()) + "?</p><div class=\"edacts\"><button type=\"button\" class=\"edno\" data-fmcancelyes=\"" + id + '"' + (busy ? " disabled" : "") + '>Yes, cancel it</button><button type="button" class="copybtn" data-fmcancelno="1">Keep it</button></div>';
    } else {
      var b = [];
      if (r.kind === "post" && r.hq && waiting && !r.frozen) { b.push('<button type="button" class="copybtn" data-fmcapedit="' + id + '">Edit caption</button>'); b.push('<button type="button" class="copybtn" data-fmcapnew="' + id + '">New caption</button>'); b.push('<button type="button" class="copybtn" data-fmopt="' + id + '">Options</button>'); }
      if (calMovable(r)) b.push('<button type="button" class="copybtn" data-calmove="' + esc(r.edit) + '" data-calfrom="' + esc(r.day || (r.at ? fDay(r.at) : "")) + '" data-caltitle="' + esc(r.label || r.title || calFileTitle(r)) + '">Move video to another day</button>');
      if (waiting && !r.postNow && !((r.kind === "post" || r.kind === "story") && r.frozen && r.status !== "needs_caption")) b.push('<button type="button" class="copybtn" data-fmmove="' + id + '">' + (calMovable(r) ? "Change only this account’s time" : "Move") + "</button>");
      /* 15 Dec 2026 (clarity round 2): two moves on one row: say which one keeps the video's accounts together */
      if (calMovable(r) && waiting) b.push('<p class="dmeta su-movehint">Move video takes every account of this video to the new day, with a preview first. Change only this account’s time leaves the others where they are.</p>');
      if (r.kind === "post" && r.hq && waiting && r.status !== "being_fixed" && !r.postedAt && r.verified !== "unknown" && !(r.postNow && r.at && r.at - Date.now() < 15 * 60000)) b.push('<button type="button" class="edok" data-fmnow="' + id + '">Post now</button>');
      if (waiting || r.status === "scheduled") b.push('<button type="button" class="copybtn" data-fmcancel="' + id + '">Cancel</button>');
      if (r.verified === "unknown" || r.status === "not_visible") h += '<label class="edq"><input type="checkbox" id="absent-' + id + '" data-fmabsent="' + id + '"' + (state.fAbsent && state.fAbsent[r.id] ? " checked" : "") + '> I checked the profile and phone schedule. The original post is absent.</label>';
      if (r.verified === "unknown") h += '<p class="edwarn">The profile check is inconclusive. Check the post link and phone schedule.</p>';
      if (r.basis === "link" || r.basis === "caption") h += '<p class="ednote">Matched by ' + esc(r.basis) + '</p>';
      if (r.kind === "post" && r.hq && (r.status === "failed" || r.status === "not_visible")) b.push('<button type="button" class="edok" data-fmretry="' + id + '"' + (r.verified === "unknown" || r.status === "not_visible" ? ' data-needscheck="1"' : "") + (busy || r.marking || (state.fMarked && Date.now() - (state.fMarked[r.id] || 0) < 90000) ? " disabled" : "") + ">Retry</button>");
      /* 28 Dec 2026 (Luke: Bike Queen's TikTok said "needs check" with only Retry, a double post if it is live): Mark
         posted, in two presses, for a post a person found on the profile. Waiting for the farm, it says so. */
      if (r.kind === "post" && r.hq && (r.status === "not_visible" || (r.status === "failed" && r.verified === "unknown"))) {
        if (r.marking || (state.fMarked && Date.now() - (state.fMarked[r.id] || 0) < 90000)) b.push('<span class="dmeta">Marking posted…</span>');
        else if (state.fMark === r.id) b.push('<button type="button" class="copybtn" data-fmmarkyes="' + id + '"' + (busy ? " disabled" : "") + ">Sure? It’s on the app</button>");
        else b.push('<button type="button" class="copybtn" data-fmmark="' + id + '"' + (busy ? " disabled" : "") + ">Mark posted</button>");
      }
      /* Pamba round 2: archive or delete a posted video, on the phone */
      if (r.kind === "post" && r.hq && (r.status === "posted" || r.status === "verified") && !r.removed && !(r.removal && r.removal.status === "requested")) {
        b.push('<button type="button" class="copybtn" data-fmrm="archive|' + id + '">Archive on ' + esc(pl) + "</button>");
        b.push('<button type="button" class="copybtn" data-fmrm="delete|' + id + '">Delete from ' + esc(pl) + "</button>");
      }
      if (b.length) h += '<div class="edacts fmsacts">' + b.join("") + "</div>";
    }
    if (state.fErr && state.fErr.id === r.id) h += '<p class="ednote edwarn">' + esc(state.fErr.text) + "</p>";
    return h + "</li>";
  }
  function visibleScheduleItem(r) { return r.status !== "cancelled" || !calPost(r); }
  function scheduleListHtml(rows, oneAcc) {
    if (oneAcc) rows = rows.filter(visibleScheduleItem);
    var tab = state.fsTab || "scheduled";
    var shown = rows.filter(function (r) { return calTab(r) === tab; });
    var hasReview = rows.some(function (r) { return calOutcome(r) === "review"; });
    var seg = '<div class="fmseg" role="tablist" aria-label="Schedule">' + FS_TABS.filter(function (t) { return t[0] !== "skipped" || tab === "skipped" || rows.some(function (r) { return calTab(r) === "skipped"; }); }).map(function (t) {
      var n = rows.filter(function (r) { return calTab(r) === t[0]; }).length;
      return '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" data-fmstab="' + t[0] + '">' + (hasReview && t[0] === "failed" ? "Issues" : esc(t[1])) + (n ? " <i>" + n + "</i>" : "") + "</button>";
    }).join("") + "</div>";
    if (!shown.length) return seg + '<p class="dmeta">Nothing here.</p>';
    if (tab !== "scheduled") shown = shown.slice().reverse();
    /* what the phones are doing this minute sits on top, not somewhere down the day's list */
    var live = tab === "scheduled" ? shown.filter(function (r) { return r.status === "in_progress" || startingNow(r); }) : [];
    if (live.length) shown = shown.filter(function (r) { return live.indexOf(r) < 0; });
    seg += live.length ? '<h3 class="fmday">Running now</h3><ol class="fmsched">' + live.map(function (r) { return schedRowHtml(r, oneAcc); }).join("") + "</ol>" : "";
    var by = {}, days = [];
    shown.forEach(function (r) { var k = r.day || (r.at ? fDay(r.at) : ""); if (!by[k]) { by[k] = []; days.push(k); } by[k].push(r); });
    return seg + days.map(function (k) { return '<h3 class="fmday">' + esc(k ? dayWord(k) : "No day yet") + '</h3><ol class="fmsched">' + by[k].map(function (r) { return schedRowHtml(r, oneAcc); }).join("") + "</ol>"; }).join("");
  }
  /* ---- Pamba round 2: the calendar (Day / Week / Month) with a status filter, one colour per status ---- */
  function shownRows(rows) { var hide = state.fsHide || {}; return rows.filter(function (r) { return !hide[calGroup(r)]; }); }
  function rowDay(r) { return r.day || (r.at ? fDay(r.at) : ""); }
  function weekStart(d) { var w = new Date(d + "T12:00:00Z").getUTCDay(); return dayShift(d, -((w + 6) % 7)); }
  function filterHtml(rows) {
    var hide = state.fsHide || {};
    var groups = FS_GROUPS.filter(function (g) {
      return !/^(review|reported|removed|skipped)$/.test(g[0]) || hide[g[0]] || rows.some(function (r) { return calGroup(r) === g[0]; });
    });
    return '<div class="fmfilter" role="group" aria-label="Show">' + groups.map(function (g) {
      return '<button type="button" class="fmfchip g-' + g[0] + '" aria-pressed="' + !hide[g[0]] + '" data-fmsfilter="' + g[0] + '"><i></i>' + esc(g[1]) + "</button>";
    }).join("") + "</div>";
  }
  function calNav(label) {
    return '<div class="cs-nav"><b>' + esc(label) + '</b><button type="button" data-fmsnav="-1" aria-label="Earlier">‹</button><button type="button" data-fmsnav="0">Today</button><button type="button" data-fmsnav="1" aria-label="Later">›</button></div>';
  }
  // Keep the Week strip and the first result together where they fit.
  // On a very short screen, give the focused agenda heading priority.
  function revealPhoneWeek(heading) {
    var calendar = heading.closest(".cs-calendar");
    var week = calendar?.querySelector(".cs-week");
    if (!week) return false;
    var first = calendar.querySelector(".cs-event summary, .cs-empty");
    var bounds = phoneBounds(), room = bounds.bottom - bounds.top;
    var head = heading.getBoundingClientRect(), start = week.getBoundingClientRect().top;
    var end = first?.getBoundingClientRect().bottom || head.bottom;
    if (head.bottom - start > room) start = head.top;
    if (end - start > room) end = head.bottom;
    var delta = start < bounds.top ? start - bounds.top : Math.max(0, end - bounds.bottom);
    if (delta) window.scrollBy({top:delta, behavior:"instant"});
    return true;
  }
  // The agenda sits below the grid and is the only list of posts on phones.
  // A new date should open with posts when available, even after viewing Tasks.
  function revealCalendarDate(d, daily) {
    state.fsDay = d;
    state.csFocus = "";
    if (daily) state.fsView = "day";
    farmPatch();
    var heading = document.querySelector(daily ? ".cs-calendar .cs-nav" : ".cs-calendar .cs-head");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
      if (daily || !phoneLayout() || !revealPhoneWeek(heading)) heading.scrollIntoView({block:"start"});
    }
  }
  function calPlatform(r) { return r.kind === "youtube" ? "youtube" : platOf(r); }
  function calPost(r) { return /^(post|story|youtube)$/.test(r.kind); }
  /* Calendar only. A phone report, a profile match and a future public time are different evidence.
     Leave the booking itself untouched, including its retry and duplicate protection. */
  function calOutcome(r) {
    if (!calPost(r)) return r.status === "failed" ? "failed" : "";
    if (r.removed) return "removed";
    if (FS_GRP[r.status] === "skipped") return "";
    var y = r.yt || {};
    if (y.review || r.status === "not_visible" || r.verified === "not_visible" || r.verified === "unknown") return "review";
    if (r.status === "failed") return "failed";
    if (r.kind === "youtube" && r.status === "posted") {
      if (r.at > ((state.farm || {}).now || Date.now())) return "scheduled";
      if (!r.at || y.publicCheck === "unavailable" || y.publicCheck === "scheduled") return "review";
      if (y.publicCheck === "confirmed" && y.url) return "published";
      return y.url || y.uploadedAt ? "reported" : "review";
    }
    if (r.status === "verified" || (r.status === "posted" && r.verified === "verified")) return "published";
    return r.status === "posted" ? "reported" : "";
  }
  function calGroup(r) {
    var outcome = calOutcome(r);
    if (outcome === "removed") return "removed";
    if (outcome === "published") return "posted";
    return outcome || FS_GRP[r.status] || "scheduled";
  }
  function calTab(r) {
    var g = calGroup(r);
    if (g === "review") return "failed";
    if (g === "reported" || r.removed) return "posted";
    return g === "running" ? "scheduled" : g;
  }
  function calWord(r) {
    var out = calOutcome(r);
    if (out === "removed") return r.removed === "archive" ? "Archived" : "Deleted";
    /* 28 Dec 2026 (HQ audit): a person marked it posted in HQ: the phone reported nothing */
    if (out === "reported") return r.kind === "youtube" ? "Upload reported" : r.note === "Marked posted in HQ" ? "Marked posted in HQ" : "Phone reported";
    if (out === "review") return "Needs check";
    if (out === "published") return "Published";
    if (out === "scheduled") return "Scheduled";
    return calFollow(r) || rowWord(r);
  }
  function calNote(value) {
    var s = String(value || "").replace(/\s+/g, " ").trim();
    if (/\b(?:bearer|password|authorization|cookie|secret|token|api[ _-]?key|traceback)\b|(?:access|refresh)[_-]?token|[A-Za-z0-9_-]{32,}/i.test(s)) return "";
    s = s.replace(/https?:\/\/\S+|\S+@\S+\.\S+/gi, "[hidden]").replace(/^Review required\s*·\s*/i, "");
    s = s.replace(/^(?:Laura|Steve|Kevin|Nova)(?: couldn't upload it)?\s*:\s*/i, "");
    if (/^(?:(?:.* couldn't upload it)|(?:upload |post )?failed|unknown|error|review required)[.!:]?$/i.test(s)) return "";
    if (statusWords(s)!==s) return "";
    return s.length > 220 ? s.slice(0, 217) + "…" : s;
  }
  function calWhy(r) {
    var out = calOutcome(r);
    if (out !== "failed" && out !== "review") return "";
    var yt = r.kind === "youtube", y = r.yt || {};
    var note = calNote(r.note) || (yt && (y.review || out === "failed") && calNote(y.text));
    if (note) return note;
    if (yt && y.publicCheck === "unavailable") return "HQ could not open the public link. Check the original YouTube video ID in Accounts.";
    if (yt && y.publicCheck === "scheduled") return "The scheduled time has passed. YouTube publication is still unconfirmed.";
    if (out === "review") return yt ? "Check the existing upload in Accounts before retrying." :
      "The profile check couldn’t confirm this post. Check the original before retrying.";
    /* No fuzzy matches by title or account. An earlier attempt for the same booking must not explain a retry. */
    if (!yt && r.id && r.account && (r.ranAt || r.at)) {
      var first = Math.max(r.ranAt || 0, r.at || 0);
      var act = ((state.farm || {}).activity || []).find(function (a) {
        return a.item === r.id && a.account === r.account && a.kind === r.kind && a.at >= first;
      }); /* The overview is newest first. Never look past a later success or partial result. */
      var reason = act && act.status === "failed" && calNote(act.text);
      if (reason) return reason;
    }
    return "No reason recorded. " + (yt ? "Check the original YouTube video ID. Do not upload again." : "Check the phone run before retrying.");
  }
  function calReasonHtml(r) {
    var why = calWhy(r);
    return why ? '<span class="cs-why">' + esc(why) + '</span>' : "";
  }
  function calMarks(rows) {
    var counts = { failed: 0, review: 0, published: 0 };
    rows.forEach(function (r) { var out = calOutcome(r); if (out in counts) counts[out]++; });
    var signs = { failed: "!", review: "?", published: "✓" };
    var marks = Object.keys(counts).filter(function (k) { return counts[k]; }).map(function (k) {
      return '<span class="cs-mark is-' + k + '">' + signs[k] + counts[k] + '</span>';
    }).join("");
    var label = [counts.published ? counts.published + " published" : "", failureSummary(rows)].filter(Boolean).join(", ");
    return { html: marks ? '<small class="cs-marks" aria-hidden="true" title="' + esc(label) + '">' + marks + '</small>' : "",
      label: label ? ", " + label : "" };
  }
  // The time grid contains only posts. Keep tasks visible as their own count,
  // including when a day contains nothing but warm-ups.
  function calDayCounts(rows, month) {
    var posts = rows.filter(calPost).length, tasks = rows.length - posts, marks = calMarks(rows);
    var labels = [];
    function count(n, kind) {
      var word = kind + (n === 1 ? "" : "s");
      labels.push(n + " " + word);
      return '<span class="cs-count-' + kind + '">' + n + '<span> ' + word + '</span></span>';
    }
    var counts = count(posts, "post") + (tasks ? count(tasks, "task") : "");
    return { label: labels.join(", ") + marks.label, html: '<small class="cs-counts" aria-hidden="true">' +
      (month && !rows.length ? "" : counts) + marks.html + '</small>' };
  }
  function calCountKey() {
    return '<div class="cs-count-key" aria-hidden="true"><span class="cs-count-post">Posts</span><span class="cs-count-task">Tasks</span></div>';
  }
  function calTitle(r) {
    if(calPlatform(r)==="youtube")return r.label || r.title || calFileTitle(r) || ytLabel(r);
    var p=state.posts, file=r.edit&&p&&!p.error&&(p.taken||[]).concat(p.items||[]).find(function(x){return x.id===r.edit;});
    return r.label || r.title || file&&file.title || r.caption || FK_WORD[r.kind] || r.kind;
  }
  /* 14 Dec 2026: gaps. How many posts each app has booked on a day (a failed or cancelled one doesn't count), and the
     apps left open: only from today on, and only an app the iPhones post to with an account ready to post (YouTube
     follows the other two by itself). `plats` = { all: the apps in view, open: the ones that can be filled }. */
  /* 15 Dec 2026 (clarity round 3): a video uploaded by hand has no label on its booking, so the move sheet named it by
     its internal key. Its Library title is used (never the caption: the sheet names the video, not the post). */
  function calFileTitle(r) {
    var p = state.posts, file = r && r.edit && p && !p.error ? (p.taken || []).concat(p.items || []).filter(function (x) { return x.id === r.edit; })[0] : null;
    return file ? file.title || songTitle(file.song) || "" : "";
  }
  /* a date the server wrote as 2026-12-20 is said the way the page says dates */
  function calSay(text) { return String(text || "").replace(/\b\d{4}-\d{2}-\d{2}\b/g, function (d) { return calDayOk(d) || /^\d{4}-\d{2}-\d{2}$/.test(d) ? dayWord(d) : d; }); }
  function calCover(rows, d) {
    var c = {};
    rows.forEach(function (r) { var g = FS_GRP[r.status] || "scheduled"; if (calPost(r) && rowDay(r) === d && g !== "failed" && g !== "skipped") { var p = calPlatform(r); c[p] = (c[p] || 0) + 1; } });
    return c;
  }
  function calOpenSlots(rows, d, plats) {
    if (!plats || !plats.open.length || d < fDay(Date.now())) return [];
    var c = calCover(rows, d);
    return plats.open.filter(function (p) { return !c[p]; });
  }
  function calPlats(accs, fa) {
    var mine = accs.filter(function (a) { return !fa || a.id === fa; }), of = function (a) { return a.platform || String(a.id).split(":")[0]; };
    var all = AV_PL.map(function (x) { return x[0]; }).filter(function (p) { return (!state.fsPlatform || state.fsPlatform === p) && mine.some(function (a) { return of(a) === p; }); });
    return { all: all, open: all.filter(function (p) { return PHONE_PL.indexOf(p) >= 0 && mine.some(function (a) { return of(a) === p && a.status === "posting" && !a.paused && !a.autoPaused && !a.trackOnly && !postingOff(a) && a.enabled !== false; }); }) };
  }
  function platWords(list) { return list.map(function (p) { return AV_WORD[p] || p; }).join(" · "); }
  /* the video behind a booking, while the Library still holds it: its first frame on the row, the clip when it is opened */
  function calEdit(r) {
    var p = state.posts;
    if (!r.edit || sample() || !p || p.error) return null;
    var it = (p.taken || []).concat(p.items || []).filter(function (x) { return x.id === r.edit; })[0];
    return it && it.preview ? { poster: api("posts/" + encodeURIComponent(it.id) + "/poster"), src: api("posts/" + encodeURIComponent(it.id) + "/preview") } : null;
  }
  /* A linked edit can span different dates. Use only its exact library key.
     These links describe bookings and never trigger another upload. */
  function calRoutes(rows) {
    var map = new Map();
    rows.forEach(function (r) {
      if (!r.edit || !calPost(r) || !visibleScheduleItem(r)) return;
      var group = map.get(r.edit) || [];
      group.push(r);
      map.set(r.edit, group);
    });
    map.forEach(function (group) { group.sort(function(a,b) { return (a.at || 0) - (b.at || 0) || Number(a.kind === "youtube") - Number(b.kind === "youtube"); }); });
    return map;
  }
  function calFollow(r) {
    if (r.kind !== "youtube" || r.status !== "scheduled") return "";
    var y = r.yt || {};
    return y.review ? "Review required" : y.hold === "phone" ? "Needs a phone" : "After both posts";
  }
  function calRouteHtml(row, group) {
    if (!group || group.length < 2) return "";
    return '<div class="cs-route"><b>Same edit across accounts</b><ul>' + group.map(function (r) {
      var pl = calPlatform(r), date = rowDay(r), follow = calFollow(r);
      var time = follow || (r.at ? (date !== rowDay(row) ? dayWord(date) + " · " : "") + fTime(r.at) : "Time pending");
      var status = follow ? "" : calWord(r);
      return '<li class="pl-' + esc(pl) + '"' + (row === r ? ' aria-current="true"' : "") + '><i></i><span>' +
        esc(pl === "youtube" ? "YouTube" : PL_WORD[pl] || pl) + ' · ' + esc(String(fAcc(r.account)).replace(/ \([^)]*\)$/, "")) +
        '</span><small>' + esc(time + (status ? " · " + status : "")) + "</small></li>";
    }).join("") + "</ul></div>";
  }
  function failureSummary(rows) {
    var counts = { post: 0, "warm-up": 0, task: 0, review: 0 };
    rows.forEach(function (r) {
      var out = calOutcome(r);
      if (out === "review") counts.review++;
      if (out === "failed") counts[calPost(r) ? "post" : r.kind === "warm" ? "warm-up" : "task"]++;
    });
    return Object.keys(counts).filter(function (key) { return counts[key]; }).map(function (key) {
      var n = counts[key], plural = n === 1 ? "" : "s";
      return key === "review" ? n + " post" + plural + " to verify" : n + " failed " + key + plural;
    }).join(" · ");
  }
  function calAgenda(rows, d, single, plats) {
    var gap = calOpenSlots(rows, d, plats);
    var routes = calRoutes(((state.farm || {}).schedule || []).concat(ytRows()));
    var day = shownRows(rows).filter(function (r) { return rowDay(r) === d; });
    var posts = day.filter(calPost), tasks = day.filter(function (r) { return !calPost(r); });
    var issues = { posts: failureSummary(posts), tasks: failureSummary(tasks) }, summary = failureSummary(day);
    var published = posts.filter(function (r) { return calOutcome(r) === "published"; }).length;
    var active = state.csFocus || (posts.length ? "posts" : "all");
    var its = active === "posts" ? posts : active === "tasks" ? tasks : day;
    var done = active !== "tasks" && !state.csPhone && (!state.fsPlatform || state.fsPlatform === "youtube") && (!state.fsAcc || /^youtube:/.test(state.fsAcc)) ? ytDoneHtml(d, state.fsAcc) : "";
    var next = its.find(function (r) { return r.at >= Date.now() && r.status === "scheduled" && r.kind !== "youtube"; });
    var picks = [["posts",posts.length + (posts.length === 1 ? " post" : " posts")],["tasks",tasks.length + (tasks.length === 1 ? " task" : " tasks")],["all","All " + day.length]];
    return '<div class="cs-head"><strong>' + (single ? "Agenda" : esc(dayWord(d))) + '</strong><div class="cs-picks" role="group" aria-label="Agenda contents">' +
      picks.map(function (item) { return '<button type="button" data-csfocus="' + item[0] + '" aria-pressed="' + (active === item[0]) + '">' + item[1] + (issues[item[0]] ? '<i role="img" aria-label="' + issues[item[0]] + '" title="' + issues[item[0]] + '"></i>' : "") + "</button>"; }).join("") + '</div></div>' +
      (published || summary ? '<div class="cs-outcomes">' +
        (published ? '<p class="cs-published">' + published + ' published</p>' : "") +
        (summary ? '<p class="ednote edwarn">' + summary + '</p>' : "") + '</div>' : "") +
      (its.length ? '<div class="cs-agenda">' + its.map(function (r) {
        var g = calGroup(r), p = calPlatform(r), out = calOutcome(r), follow = calFollow(r);
        var title = calTitle(r), vid = calEdit(r);
        var word = calWord(r);
        var id = r.id || [r.account, r.at, r.kind].join("-");
        var open = (state.csOpen || {})[id] || !!r.id && [state.fArm,state.fEdit,state.fOpt,state.fMove].indexOf(r.id) >= 0;
        var drag = calMovable(r) ? ' draggable="true" data-caldrag="' + esc(r.edit) + '" data-caltitle="' + esc(title) + '"' : "";
        return '<details class="cs-event pl-' + esc(p) + '" data-csevent="' + esc(id) + '"' + drag + (open ? " open" : "") + '><summary' + (out ? ' data-outcome="' + out + '"' : "") + '>' +
          '<time>' + (follow ? "Then" : r.at ? esc(fTime(r.at)) : "—") + (r === next ? "<small>Next</small>" : "") + '</time><i></i>' +
          '<span>' + (vid ? '<i class="cc-thumb" style="background-image:url(&quot;' + esc(vid.poster) + '&quot;)"></i>' : "") + '<b>' + esc(title) + '</b><small><em>' + esc(p === "youtube" ? "YouTube" : PL_WORD[p] || p) + '</em> · ' + esc(String(fAcc(r.account)).replace(/ \([^)]*\)$/, "")) + "</small></span>" +
          '<strong class="cs-status g-' + g + '">' + esc(word) + '</strong>' + calReasonHtml(r) + '</summary>' + calRouteHtml(r, routes.get(r.edit)) +
          (vid ? '<div class="cc-pv"><video controls playsinline preload="none" poster="' + esc(vid.poster) + '" src="' + esc(vid.src) + '"></video></div>' : "") + '<ol class="fmsched">' + schedRowHtml(r, false, true) + "</ol></details>";
      }).join("") + "</div>" : '<p class="cs-empty">No ' + (active === "all" ? "items" : active) + ' for this day' + (state.csPhone || state.fsPlatform || state.fsAcc || ccQ("sched") || Object.values(state.fsHide || {}).some(Boolean) ? " with these filters" : "") + ".</p>") + done +
      (gap.length ? '<div class="cc-gap" role="status"><span><b>Open</b> · ' + esc(platWords(gap)) + '</span></div>' : "") +
      (canCompose() && plats && calDayOk(d) ? '<div class="cal-add"><button type="button" data-calupload="' + esc(d) + '">Upload your own video</button></div>' : "");
  }
  function dayViewHtml(rows, d, plats) { return calNav(dayWord(d) + " " + d.slice(0, 4)) + calAgenda(rows, d, true, plats); }
  function dayNoted(d) { return !state.csPhone && (!state.fsPlatform || state.fsPlatform === "youtube") && ytNotes().some(function (n) { return n.day === d && (!state.fsAcc || n.account === state.fsAcc); }); }
  // A file drop starts the same resumable upload as Ready. Only the existing calendar
  // review can reserve a slot. The browser never creates a YouTube job itself.
  var composer = null;
  // Only the New post flow can use this narrower permission. Library moves and replacements stay separate.
  function canCompose() { return calMay() || (!sample() && !!state.farm && state.farm.canScheduleOwn === true); }
  function plannerGrid(rows, start, day) {
    var visible=shownRows(rows).filter(calPost), today=fDay(Date.now()), cells=[];
    for(var i=0;i<7;i++)cells.push(dayShift(start,i));
    var bands=[[0,12,"Morning"],[12,17,"Afternoon"],[17,20,"Evening"],[20,24,"Night"]];
    return '<div class="pw-grid" aria-label="Weekly posting times">'+bands.map(function(b){
      return '<div class="pw-hour"><b>'+b[2]+'</b>'+(b[0]?b[0]+':00':'Before 12')+'</div>'+cells.map(function(date){
        var items=visible.filter(function(r){
          var h=r.at?Number(fTime(r.at).slice(0,2)):0;
          return rowDay(r)===date && h>=b[0] && h<b[1];
        });
        var more=items.length-2;
        if(more>0){
          var problem=items.find(function(r){return calTab(r)==="failed";});
          items=items.slice(0,2);
          if(problem && items.indexOf(problem)<0)items[1]=problem;
        }
        var add=canCompose() && calDayOk(date) && (date!==today || Number(fTime(Date.now()).slice(0,2))<b[1]);
        var at=["10:00","14:00","18:00","21:00"][bands.indexOf(b)];
        if(date===today && at<=fTime(Date.now()+900000))at="";
        return '<div class="pw-cell'+(date===day?' pw-selected':'')+'"'+(add?' data-pw-drop="'+date+'" data-pw-time="'+at+'"':'')+'>'+
          items.map(function(r){
            var pl=calPlatform(r), name=calTitle(r), key=r.id||[r.account,r.at,r.kind].join("-");
            return '<button type="button" class="pw-post g-'+esc(calGroup(r))+'" data-pw-event="'+esc(key)+'" data-pw-day="'+date+'" title="'+esc([name,fAcc(r.account),calWord(r)].filter(Boolean).join(" · "))+'">'+
              '<span><time>'+(calFollow(r)?"Then":r.at?esc(fTime(r.at)):"—")+'</time><em>'+esc(pl==='youtube'?'YouTube':PL_WORD[pl]||pl)+'</em></span>'+
              '<b>'+esc(name)+'</b><small>'+esc(calWord(r))+'</small></button>';
          }).join("")+(more>0?'<button type="button" class="pw-more" data-fmsday="'+date+'">+'+more+' more</button>':"")+(add?'<button type="button" class="pw-add" data-calupload="'+date+'" data-pw-time="'+at+'" aria-label="Add video on '+esc(dayWord(date))+' '+b[2].toLowerCase()+'">+</button>':"")+'</div>';
      }).join("");
    }).join("")+'</div>';
  }
  function groupPhoneReady(row,page) {
    var phone=row&&row.farm;
    return !!(phone && !row.notReady && phone.page===page && phone.phone && phone.status==="posting" &&
      !(phone.posting && phone.posting.on===false));
  }
  /* 26 Dec 2026: why an account of a named niche's group can't post yet ("" = Check in Farm, as before) */
  function stillWarming(r) { return !!r && (r.notReady || !!r.farm && (r.farm.status === "warming" || r.farm.status === "needs_setup")); }
  function plannerPairs(it) {
    var out=[], kinds=upKinds().slice();
    // 26 Dec 2026: a saved own video keeps its niche's group after that niche is given a type.
    if(it && ownFam(it.family) && !kinds.some(function(k){return k.key===it.family;}))kinds.push({key:it.family,label:it.groupLabel||"Own videos"});
    kinds.forEach(function(k){
      var family=UP_GROUP[k.key]||k.key, personal=k.key==="stock-hers", own=ownFam(family);
      if(it && ((it.family||bankKey(it))!==family || !!it.hers!==personal))return;
      var list=schedAccounts(it||{family:family,hers:personal});
      list.filter(function(a){return a.platform==="tiktok";}).forEach(function(a){
        var journal=family==="stock" && journalGroup(a.page);
        // 2 Jan 2027: the upload categories book the whole group too (banks.mjs WHOLE_GROUPS)
        var grouped=journal || family==="anime" || family==="movie" || family==="couples" || family==="memes" || !!own;
        // New files use the protective personal-media path. Saved drafts keep their recorded kind.
        if(journal && !it && !personal)return;
        var phone=!!a.page.youtubePhone;
        // 26 Dec 2026: a channel not on a phone still books its group: TikTok and Instagram go out, its Short holds.
        var held=!phone && !!a.page.youtube && (a.page.warming||[]).indexOf("youtube")<0;
        if(!held && !phone)return;
        var ig=list.find(function(x){return x.set===a.set && x.platform==="instagram";});
        // A channel on a phone joins the booking once it is posting. Until then its niche books without it.
        var yt=phone && list.find(function(x){return x.set===a.set && x.platform==="youtube";}) || null;
        var ytOn=!!yt && groupPhoneReady(yt,a.set);
        var issue="";
        var warm=false;
        if(grouped){
          // 2 Jan 2027: an upload category's niche in its warm-up says so too (Memes warms for 7 days first)
          var says=!!own || family==="couples" || family==="memes";
          if(!groupPhoneReady(ig,a.set)){issue="Check Instagram";if(says&&stillWarming(ig)){issue="Instagram still warming up";warm=true;}}
          if(!groupPhoneReady(a,a.set)){issue="Check TikTok";warm=false;if(says&&stillWarming(a)){issue="TikTok still warming up";warm=true;}}
        }
        // Pin the entire selected group across draft processing, refreshes and retries.
        var key=[k.key,a.set,a.id,phone ? "phone" : "held",a.page.youtube,phone ? (ytOn ? yt.id : "later") : "",grouped ? (ig && ig.id || "missing") : ""].join("|");
        out.push({key:key,kind:k.key,label:journal?"Herself Journal":k.label,tt:a,ig:ig,
          grouped:grouped,available:!issue,issue:issue,warm:warm,phone:phone,held:held,yt:ytOn ? yt : null,ytShown:hOf(a.page,"youtube"),
          pair:phone ? {page:a.set,source:a.id,handle:a.page.youtube,phone:true} : {page:a.set,source:a.id,handle:a.page.youtube}});
      });
    });
    return out;
  }
  function heldWords(x) { return "YouTube @"+(x.ytShown||x.pair.handle)+" isn't on a phone yet: its Short waits until you add the channel to a phone (Accounts)."; }
  function plannerRoute(x,includeIg,off) {
    if(!x)return "";
    if(x.phone)return '<div class="pw-route pw-group"><div><b>TikTok</b> @'+esc(x.tt.handle)+'</div>'+
      (x.grouped?'<div><b>Instagram</b> '+(x.ig?'@'+esc(x.ig.handle):'Unavailable')+'</div>':"")+
      (x.yt?'<div><b>YouTube</b> @'+esc(x.ytShown||x.pair.handle)+'</div>':"")+
      '<span>All on the phone, at least 30 minutes apart, TikTok first.'+(x.yt?"":" YouTube @"+esc(x.ytShown||x.pair.handle)+" isn't posting yet, so this video won't go there.")+'</span></div>'+
      (!x.grouped&&x.ig?'<label class="pw-ig"><input type="checkbox" data-pw-input="ig"'+(includeIg?" checked":"")+off+'> Include Instagram @'+esc(x.ig.handle)+' on phone</label>':"");
    if(x.grouped)return '<div class="pw-route pw-group">'+
      '<div><b>TikTok</b> @'+esc(x.tt.handle)+'</div>'+
      '<div><b>Instagram</b> '+(x.ig?'@'+esc(x.ig.handle):'Unavailable')+'</div>'+
      '<div><b>YouTube</b> @'+esc(x.ytShown||x.pair.handle)+' · needs a phone</div>'+
      '<span>TikTok first, then Instagram on the phone. '+esc(heldWords(x))+'</span></div>';
    return '<div class="pw-route"><b>TikTok</b> @'+esc(x.tt.handle)+'<span>'+esc(heldWords(x))+'</span></div>'+
      (x.ig?'<label class="pw-ig"><input type="checkbox" data-pw-input="ig"'+(includeIg?" checked":"")+off+'> Include Instagram @'+esc(x.ig.handle)+' on phone</label>':"");
  }
  function clearShort(c){
    if(c.shortUrl)URL.revokeObjectURL(c.shortUrl);
    c.shortUrl="";c.shortFile=null;c.shortFrame=null;c.shortError="";c.shortProgress="";
  }
  function wideFrame(f){return !!f&&Math.abs(f.width*9/(16*f.height)-1)<=0.005;}
  function verticalFrame(f){return !!f&&Math.abs(f.width*16/(9*f.height)-1)<=0.005&&f.seconds>0&&f.seconds<=180;}
  function needsShort(f){return !!f&&(!verticalFrame(f)||f.audio===false);}
  function measureVideo(url,done){
    var v=document.createElement("video"),timer=setTimeout(function(){finish(null);},15000);
    function finish(frame){
      if(!timer)return;
      clearTimeout(timer);timer=null;v.onloadedmetadata=v.onerror=null;
      v.removeAttribute("src");v.load();done(frame);
    }
    v.preload="metadata";v.muted=true;v.playsInline=true;
    v.onloadedmetadata=function(){finish(v.videoWidth&&v.videoHeight?
      {width:v.videoWidth,height:v.videoHeight,seconds:v.duration}:null);};
    v.onerror=function(){finish(null);};v.src=url;
  }
  function measureOriginal(c,url){
    clearShort(c);c.frame=null;c.frameError="";c.attached=false;
    var check=c.measurement={};
    if(!url){
      if(state.upFile)c.frameError="Choose an MP4 or MOV up to 200 MB.";
      return;
    }
    measureVideo(url,function(frame){
      if(composer!==c||c.measurement!==check)return;
      c.frame=frame;
      if(!frame)c.frameError="Cannot read the video dimensions. Try a standard MP4 or MOV.";
      composerDraw();
    });
  }
  function selectShort(file){
    var c=composer;
    if(!c||!file||c.sending||c.attached||!needsShort(c.frame)||state.up&&state.up.busy)return;
    clearShort(c);c.err="";
    if(!file.size||file.size>UP_MAX||!(/^video\/(mp4|quicktime)$/.test(file.type)||/\.(mp4|mov|m4v)$/i.test(file.name))){
      c.shortError="Choose an MP4 or MOV up to 200 MB.";composerDraw();return;
    }
    c.shortFile=file;
    var url=c.shortUrl=URL.createObjectURL(file);
    composerDraw();
    measureVideo(url,function(frame){
      if(composer!==c||url!==c.shortUrl)return;
      if(!verticalFrame(frame)){
        clearShort(c);
        c.shortError=!frame?"Cannot read this file. Choose another video.":frame.seconds>180?
          "Choose a Short up to 3 minutes.":"This file is "+frame.width+" × "+frame.height+". Choose a 9:16 version.";
      }else c.shortFrame=frame;
      composerDraw();
    });
  }
  function videoReady(c){
    var f=c.frame;
    return !!f && (!needsShort(f)||c.attached||verticalFrame(c.shortFrame));
  }
  function youtubeFileHtml(c,off){
    if(!c.frame)return (state.upFile||c.id)?'<small role="status">'+esc(c.frameError||"Checking video dimensions…")+'</small>':"";
    if(!needsShort(c.frame))return '<small role="status">YouTube Short · 9:16 original</small>';
    var why=c.frame.seconds>180?"The original is over 3 minutes. ":c.frame.audio===false?"The original has no audio. ":"";
    return '<section class="pw-short" data-pw-short-drop aria-label="YouTube version">'+
      (c.shortUrl&&c.shortFrame?'<video playsinline controls preload="metadata" src="'+esc(c.shortUrl)+'"></video>':"")+
      '<div><b>YouTube Short · 9:16</b><small>'+why+'Phone accounts keep the '+(wideFrame(c.frame)?'16:9 ':'')+'original.</small>'+
      (c.attached?'<small role="status">✓ Vertical version saved</small>':
       '<label class="pw-choose">'+(c.shortFile?"Replace Short":"Add 9:16 video")+'<input data-pw-short type="file" accept="video/mp4,video/quicktime,.mov,.mp4,.m4v" required'+off+'></label>'+
       '<small role="status"'+(c.shortError?' class="pw-info"':'')+'>'+esc(c.shortError||c.shortProgress||
          (c.shortFile?(c.shortFrame?c.shortFile.name:"Checking video…"):"Required · up to 3 min · 200 MB · with audio"))+'</small>')+
      '</div></section>';
  }
  async function saveShort(c){
    if(c.sending||!c.id||c.attached||!c.shortFile||!verticalFrame(c.shortFrame))return;
    var file=c.shortFile;
    function progress(text){
      if(composer!==c||c.shortFile!==file)throw Error("Upload closed.");
      c.shortProgress=text;composerDraw();
    }
    async function request(action,body){
      var r=await post("posts/upload/short/"+action,body);
      if(!r||r.s!==200||!r.j||!r.j.ok)throw Error(r&&r.j&&r.j.error||"Try saving the Short again.");
      return r.j;
    }
    c.sending=true;c.shortError="";
    try{
      progress("Reading YouTube version…");
      var buf=await readBuf(file),hash=await sha256(buf);
      progress("Starting YouTube upload…");
      var info=await request("begin",{name:c.id,sha256:hash,size:file.size});
      if(!info.already){
        for(var i=0;i<info.chunks;i++){
          if(info.have.includes(i))continue;
          var piece=buf.slice(i*info.chunk,(i+1)*info.chunk),h=await sha256(piece);
          progress("Uploading Short… "+Math.round(i/info.chunks*100)+"%");
          await sendPiece(c.id,i,h,piece,hash);
        }
        progress("Checking YouTube version…");
        await request("commit",{name:c.id,sha256:hash});
      }
      c.attached=true;
    }catch(e){c.shortError=e.message||"Try saving the Short again.";}
    finally{
      c.sending=false;c.shortProgress="";
      if(composer===c){
        if(c.libraryShort&&c.attached){
          composerClose();
        }
        asking.posts=null;loadPosts();composerDraw();
      }
    }
  }
  // Calendar owns the dialog. Reuse this workspace's account and media permissions,
  // current session and existing booking endpoints, including for a dropped batch.
  function uploadsHost() {
    var session=uploadSession, editor=me() && me().name;
    function active(){return session===uploadSession && inFarm() && !sample() && !!editor && me() && me().name===editor && canCompose();}
    // A session can expire in another tab before HQ refreshes its identity.
    // Invalidate all pending media reads and writes as soon as the server says so.
    function accessLost(res){
      if(session!==uploadSession)return;
      forgetDrafts();
      state.fMsg={ok:false,text:res?.upload ?
        "Upload stopped before scheduling. Check your login, then look in Drafts and Ready before trying again." :
        "Calendar access changed. Check your login, Calendar and saved videos before trying again."};
      farmPatch();
      if(res?.upload){
        var warning=document.querySelector("#fmFarmBody .edwarn[role=status]");
        if(warning){warning.tabIndex=-1;warning.focus({preventScroll:true});warning.scrollIntoView({block:"nearest"});}
      }
      if(res?.s===401)window.HQ?.authFail?.(res);
      else window.HQ?.loadMe?.();
    }
    function rejected(res,identity){
      if(!active())return true;
      if(res && (res.s===401 || res.s===403 || res.j?.sessionChanged ||
          identity && res.s===200 && res.j?.me && res.j.me!==editor)){
        accessLost(res);return true;
      }
      return false;
    }
    function selectPosts(day){
      if(day)state.fsDay=day;
      clearCalendarScope();
      state.fsTab="scheduled";
      state.csFocus="posts";
      if(day || state.fsView==="list")state.fsView="day";
    }
    return {
      active:active, owner:calMay, zone:fz, api:api, pairs:plannerPairs, ready:groupPhoneReady, targets:nowSelection, nowIssue:nowIssue,
      accessLost:accessLost,
      restoreLauncher:function(button){
        if (active()) restoreUploadFocus($(state.sub === "home" ? "fmHomeBody" : "fmFarmBody"),button);
      },
      post:async function(path,body){
        if(!active())return null;
        var res=await post(path,body);
        if((path.startsWith("posts/") || res?.s===401) && rejected(res))return null;
        return res;
      },
      today:function(){return fDay(Date.now());}, valid:calDayOk, format:dayWord, shift:dayShift,
      stale:function(){return state.farmStale || !state.farm || !!state.farm.error;},
      posts:function(){return state.posts;},
      existing:function(ids,day){
        var booked = (state.farm.schedule||[]).filter(function(r){
          return r.kind==="post" && rowDay(r)===day && ids.includes(r.account) &&
            !["cancelled","failed","skipped","removed"].includes(r.status);
        });
        return new Set(booked.map(function(r){return r.edit||r.id;})).size;
      },
      captions:async function(ids){
        if(!active())return null;
        var res=await get("posts/caption?names="+encodeURIComponent(ids.join(",")));
        if(rejected(res,true) || res?.s!==200 || !res.j || res.j.me!==editor)return null;
        return res.j.drafts;
      },
      showCalendar:function(day){
        if(!active())return;
        selectPosts(day);
        setArea("sched");
        var nav=state.fMsg?.autoBatch && document.querySelector(".cs-calendar [data-csupload]");
        if(!nav && day)nav=document.querySelector(".cs-calendar .cs-nav");
        if(nav){
          nav.tabIndex=-1;
          nav.focus({preventScroll:true});
          nav.scrollIntoView({block:"start"});
        }
      },
      refresh:async function(farm){
        if(!active())return null;
        var read=++postRead;
        asking.posts=null;
        var overview=farm ? readOverview(true) : null;
        var results=await Promise.all([get("posts"),overview]);
        if(!active())return null;
        var res=results[0], f=results[1];
        if(rejected(res,true) || farm && rejected(f) || res?.s!==200 || !res.j || !Array.isArray(res.j.items) || res.j.me!==editor)return null;
        if(read!==postRead)return null;
        // A regular poll can overtake a slow video list. Reuse its response
        // for the account check without another request or an older snapshot.
        if(farm && overview!==latestOverview){
          overview=latestOverview;
          f=await overview;
          if(rejected(f) || read!==postRead || overview!==latestOverview)return null;
        }
        state.posts=res.j;
        window.HQCalendar.counts(state.posts);
        if(farm)farmUpdate(f && f.s===200 && f.j || null);
        return res.j;
      },
      finish:function(day,message,items,warning,batch){
        if(!active())return;
        if(nowTimer){clearInterval(nowTimer);nowTimer=null;}
        if(day)selectPosts(day);
        state.fMsg={ok:!warning && (!!day || !!batch),text:message};
        if(batch){state.fMsg.autoBatch=batch;state.fMsg.autoUntil=Date.now()+60000;nextAutomaticRead=0;}
        asking.posts=null;
        loadPosts();loadFarm(true);farmPatch();
        if(items && items.length)nowCountdown(items);
      }
    };
  }
  // Search opens the same composer as Calendar. Recheck permissions after a
  // refresh, and only carry a selected day when the calendar is visible.
  function uploadAvailable() {
    return !!(inFarm() && me()?.name && canCompose() && state.farm && !state.farm.error &&
      !state.farmStale && window.HQCalendar);
  }
  function canOpenUpload() {
    return uploadAvailable() && !document.querySelector("dialog[open]");
  }
  function openUpload(tab) {
    if (!canOpenUpload() || !["upload", "draft", "ready"].includes(tab)) return;
    var day = state.sub === "sched" && calDayOk(state.fsDay) ? state.fsDay : fDay(Date.now());
    composerOpen(day, "", null, tab);
  }
  function composerOpen(day,time,file,shelf) {
    if(!inFarm()||!canCompose()||composer)return;
    if(window.HQCalendar){
      window.HQCalendar.open(uploadsHost(),{day:day,time:time,files:file ? [].concat(file) : [],tab:shelf});
      return;
    }
    if(state.up && (state.upFile||state.up.title||state.up.busy)){
      state.fMsg={ok:false,text:"Finish the upload in Ready before starting another."};farmPatch();return;
    }
    composer={day:calDayOk(day)?day:fDay(Date.now()),time:time||"",key:"",id:"",ig:false,back:document.activeElement};
    state.up={kind:"",title:"",song:"",showCodex:true,codex:true};
    selectUploadFile(Array.isArray(file)?file[0]:file||null);
    composerDraw();
    asking.posts=null;loadPosts();
  }
  function composerClose(keep) {
    var c=composer, el=$("pwComposer");
    if(!c||c.sending||state.up&&state.up.busy)return;
    if(el){if(el.open)el.close();el.innerHTML="";}
    if(keep)return;
    clearShort(c);composer=null;
    if(!c.libraryShort){
      if(c.id && draftForms[c.id])delete draftForms[c.id];
      state.up=null;selectUploadFile(null);
    }
    if(c.back&&c.back.isConnected)c.back.focus({preventScroll:true});
  }
  function composerAccounts(c,x) {
    return (x.grouped || c.ig ? [x.tt.id,x.ig.id] : [x.tt.id]).concat(x.yt ? [x.yt.id] : []);
  }
  // The server returns every valid minute and its first Instagram follow-up.
  // Show quick picks, quarter hours and the edges of each gap. Keep manual input.
  function slotPicker(a,time,off,review) {
    var rows=a.times, later=a.day!==a.requested, zone=esc(fz().replace("_"," "));
    var h='<div class="pw-slots">';
    if(a.reason)h+='<div class="pw-reason">'+esc(a.reason)+'</div>';
    /* 28 Dec 2026: a suggestion, never a limit: the day already has posts for these accounts */
    if(a.advice)h+='<div class="pw-advice">'+esc(a.advice)+(a.freeDay?' <button type="button" data-pw-suggest="'+esc(a.freeDay)+'"'+off+'>Use '+esc(dayWord(a.freeDay))+'</button>':"")+'</div>';
    if(!rows.length)return h+'<span>No free time in the next 30 days. Check posting is on and the warm-up is done in Accounts.</span></div>';
    var chosen=!later && time && rows.find(function(r){return r[0]===time;});
    if(!later && time && !chosen)h+='<div class="pw-reason">'+esc(time)+' is unavailable for this group. Pick another time.</div>';
    if(later)h+='<strong>Next opening · '+esc(dayWord(a.day))+'</strong>';
    h+='<div class="pw-slots-head"><b>Available TikTok times</b><span>'+zone+'</span></div>';
    function minute(r){return Number(r[0].slice(0,2))*60+Number(r[0].slice(3));}
    var choices=rows.filter(function(r,i){
      var m=minute(r);
      return r===chosen || m%15===0 || !i || i===rows.length-1 || m-minute(rows[i-1])>1 || minute(rows[i+1])-m>1;
    });
    var quick=choices;
    if(choices.length>4){
      if(time){
        var at=minute([time]);
        quick=choices.slice().sort(function(l,r){return Math.abs(minute(l)-at)-Math.abs(minute(r)-at);}).slice(0,4)
          .sort(function(l,r){return minute(l)-minute(r);});
      }else{
        quick=[0,1,2,3].map(function(i){return choices[Math.round(i*(choices.length-1)/3)];});
      }
    }
    h+='<div class="pw-quick" role="group" aria-label="Available TikTok times">'+quick.map(function(r){
      return '<button type="button" data-slot="'+esc(r[0])+'" aria-pressed="'+(r===chosen)+'"'+off+'>'+esc(r[0])+'</button>';
    }).join("")+'</div><div class="pw-slot-actions">';
    h+='<button type="button" data-slot="" aria-pressed="'+(!later&&!time)+'"'+off+'>Let HQ choose</button>';
    if(choices.length>4)h+='<select data-slot-more aria-label="More available TikTok times"'+off+'><option value="">More times</option>'+
      choices.map(function(r){return '<option value="'+esc(r[0])+'">'+esc(r[0]+(r[1]?" · IG "+r[1]:"")+(r[2]?" · YT "+r[2]:""))+'</option>';}).join("")+'</select>';
    var show=chosen||(!later&&!time&&rows[0]);
    return h+'</div><span>'+(show?esc((chosen?"":"HQ suggests ")+"TikTok "+show[0]+(show[1]?" · Instagram "+show[1]:"")+(show[2]?" · YouTube "+show[2]:"")):
      later?"Choose a time to switch to "+esc(dayWord(a.day))+".":review?"Choose a time to review the updated schedule.":"You can also type a different minute.")+'</span></div>';
  }
  function slotPanel(c,off) {
    if(c.slots)return slotPicker(c.slots,c.time,off);
    if(c.slotError)return '<small>'+esc(c.slotError)+'</small><button type="button" data-slot-retry'+off+'>Check times again</button>';
    return '<small>Checking available times…</small>';
  }
  function checkSlots(c,x) {
    var body=x&&(!(x.grouped||c.ig)||x.ig)&&calDayOk(c.day)&&!state.farmStale ? {kind:x.kind,day:c.day,accounts:composerAccounts(c,x),pair:x.pair}:null;
    // 26 Dec 2026: a saved own video names itself, so its niche's times still come after that niche gets a type.
    if(body&&c.id&&ownFam(x.kind))body.edit=c.id;
    var key=body&&JSON.stringify(body);
    if(key===c.slotKey && (c.checking || Date.now()-c.slotAt<30000))return;
    c.slotKey=key;c.slots=null;c.slotError="";c.checking=body;
    if(!body)return;
    function done(res){
      if(composer!==c||c.checking!==body||state.cal)return;
      c.checking=null;c.slotAt=Date.now();
      var a=res&&res.j;
      if(res && res.s===200 && a && a.requested===body.day && Array.isArray(a.times))c.slots=a;
      else c.slotError=a&&a.error||"Couldn’t load available times.";
      // Only replace the choices. Do not disturb a focused time field or the video.
      var el=$("pwSlots");
      if(el)el.innerHTML=slotPanel(c,c.sending||state.up&&state.up.busy?" disabled":"");
    }
    post("calendar/slots",body).then(done,function(){done(null);});
  }
  /* 28 Dec 2026: "Use <day>" from a suggestion: the same group on that day, HQ picks the times again */
  function suggestDay(d) {
    if(!calDayOk(d))return;
    var c=state.cal;
    if(c){ if(c.busy||c.from!=="composer")return; c.req.day=d; delete c.req.time; c.cands=[];c.pick={};c.needsRoom=false; calPlan(); return; }
    if(composer && !composer.sending && !(state.up&&state.up.busy)){ composer.day=d;composer.time="";composer.err=""; composerDraw(); }
  }
  function chooseSlot(value) {
    var c=state.cal, a=c ? c.plan&&c.plan.availability : composer&&composer.slots;
    if(!a || !a.times.length || !calDayOk(a.day) || value&&!a.times.some(function(r){return r[0]===value;}))return;
    if(c){
      if(c.busy||c.from!=="composer"||a.requested!==c.req.day)return;
      c.req.day=a.day;
      if(value)c.req.time=value;else delete c.req.time;
      c.cands=[];c.pick={};c.needsRoom=false;
      calPlan();
    }else if(composer && a.requested===composer.day && !composer.sending && !(state.up&&state.up.busy)){
      composer.day=a.day;composer.time=value;composer.err="";
      composerDraw();
    }
  }
  function composerDraw() {
    var c=composer;
    if(!c||state.cal)return;
    var el=$("pwComposer");
    if(!el){
      el=document.createElement("dialog");el.id="pwComposer";el.setAttribute("aria-labelledby","pwTitle");document.body.appendChild(el);
      el.addEventListener("cancel",function(e){e.preventDefault();composerClose();});
    }
    var it=c.id&&postItem(c.id), u=state.up||{}, busy=u.busy||c.sending, off=busy?" disabled":"";
    el.classList.toggle("pw-library-short",!!c.libraryShort);
    if(c.libraryShort){
      var eligible=it && it.canAddShort && !postWhere(c.id).taken;
      el.innerHTML='<header><div><small>LIBRARY · READY</small><h2 id="pwTitle">Add YouTube Short</h2></div><button type="button" data-pw-close aria-label="Close"'+off+'>×</button></header>'+
        '<div class="pw-attach"><strong>'+esc(it&&it.title||"Saved video")+'</strong>'+
        (eligible?youtubeFileHtml(c,off):'<p role="status">This video changed. Check Ready again.</p>')+'</div>'+
        '<footer><button type="button" data-pw-close'+off+'>Cancel</button><button type="button" class="pw-primary" data-pw-next'+
        (!busy&&eligible&&verticalFrame(c.shortFrame)?"":" disabled")+'>'+(busy?"Saving…":"Save Short")+'</button></footer>';
      if(!el.open)el.showModal();
      return;
    }
    if(it&&it.frame){c.frame=it.frame;if(it.hasShort)c.attached=true;}
    var pairs=plannerPairs(it), picked=pairs.find(function(x){return x.key===c.key;});
    // Display each unique group once. Retain the channel name when two groups share a label.
    function groupLabel(x){
      var unique=x.grouped && !pairs.some(function(y){return y!==x && y.label===x.label;});
      return x.label+(unique?"":" · @"+(x.ytShown||x.pair.handle))+(x.issue?" · "+x.issue:"");
    }
    var active=picked && picked.available;
    checkSlots(c,active ? picked : null);
    var saved=!c.id && !state.upFile && !busy && state.posts && state.posts.items ?
      state.posts.items.filter(function(it){return it.canResumeBooking && it.draft;}) : [];
    var file=state.upFile, id=esc(c.id), loaded=!!state.posts && !state.posts.error;
    var attaching=c.id&&needsShort(c.frame)&&!c.attached;
    var can=!!(videoReady(c) && active && calDayOk(c.day) && !busy && !state.farmStale &&
      (c.id?it && it.shortStatus!=="check" && !postWhere(c.id).taken && (attaching||it.draft && !draftBlocked(it)):file && captionsOn()));
    var msg=c.err||u.err||(!loaded?(state.posts&&state.posts.error || "Checking available accounts…"):
      state.farmStale?"Connection lost. Refresh the calendar before continuing.":
      !captionsOn()&&!c.id?"Codex captions are unavailable. Try again when the Mac is connected.":
      !pairs.length?"No eligible groups. Check the phone accounts in Farm.":
      c.key&&!active?(picked ? picked.issue+(picked.warm?": posting starts when the warm-up is done.":" in Farm.") : "These accounts changed. Choose the group again."):
      c.id&&!it?"Looking up your saved video in Ready…":
      c.id&&postWhere(c.id).taken?"Already reserved. Check the existing booking.":
      c.id&&it.shortStatus==="check"?"HQ could not verify this file. Check the original upload in Ready.":
      c.id&&!it.draft?"Caption unavailable. Your video is saved in Ready.":"");
    var previous=el.scrollTop, focus=document.activeElement, key=focus&&focus.getAttribute("data-pw-input");
    var oldVideo=el.querySelector(".pw-video video"), same=oldVideo && oldVideo.src===ownPreviewUrl;
    var oldShort=el.querySelector(".pw-short video");
    el.classList.toggle("pw-saved",!!c.id);
    el.innerHTML='<header><div><small>CALENDAR</small><h2 id="pwTitle">'+(c.id?"Review post":"New post")+'</h2></div><button type="button" data-pw-close aria-label="Close"'+off+'>×</button></header>'+
      '<div class="pw-content"><div class="pw-video" data-pw-media>'+
      (c.saved?'<b>'+esc(it&&it.title||"Saved in Ready")+'</b><small>'+id+'</small>':file && ownPreviewUrl?'<video playsinline controls preload="metadata"'+(same?'':' src="'+esc(ownPreviewUrl)+'"')+'></video>':'<b>Drop a video here</b><small>MP4 or MOV · up to 200 MB</small>')+
      (!c.id?'<label class="pw-choose">'+(file?"Replace video":"Choose video")+'<input type="file" accept="video/mp4,video/quicktime,.mov,.mp4,.m4v" data-upfile'+off+'></label>':"")+
      (file?'<small>'+esc(file.name)+'</small>':"")+'</div><div class="pw-options">'+
      youtubeFileHtml(c,off)+
      (saved.length?'<label>Choose from Ready<select data-pw-input="saved"><option value="">Choose a saved video</option>'+
        saved.map(function(it){return '<option value="'+esc(it.id)+'">'+esc((it.title||"Uploaded video")+" · "+it.id)+'</option>';}).join("")+'</select></label>':"")+
      '<label>Account group<select data-pw-input="key"'+off+'><option value="">Choose accounts</option>'+
      pairs.map(function(x){return '<option value="'+esc(x.key)+'"'+(x.key===c.key?" selected":"")+(x.available?"":" disabled")+'>'+esc(groupLabel(x))+'</option>';}).join("")+
      '</select></label>'+plannerRoute(picked,c.ig,off)+
      '<div class="pw-when"><label>Date<input type="date" data-pw-input="day" min="'+fDay(Date.now())+'" value="'+esc(c.day)+'"'+off+'></label>'+
      '<label>TikTok time<input type="time" data-pw-input="time" value="'+esc(c.time)+'"'+off+'></label></div>'+
      (c.slotKey?'<div id="pwSlots" aria-live="polite">'+slotPanel(c,off)+'</div>':'<small>'+esc(fz().replace("_"," "))+' · Choose a group and date to see available times.</small>')+
      (it&&it.hers?'<label class="pw-ig"><input type="checkbox" data-pw-input="rights"'+(c.rights?" checked":"")+'> I have permission to publish this footage.</label>':"")+
      (it?'<div id="post-'+id+'">'+draftHtml(it)+'</div>':!c.id?'<p>Codex will use up to 8 frames and the category to draft your description. You add the hashtags. You can edit both before scheduling.</p>':"")+
      (u.text?'<div role="status">'+esc(u.text)+'</div>':"")+(msg?'<div role="status" class="pw-info">'+esc(msg)+'</div>':"")+
      '</div></div><footer><button type="button" data-pw-close'+off+'>'+(c.id?"Keep in Ready":"Cancel")+'</button>'+
      (u.busy&&!u.last?'<button type="button" data-pw-pause'+(u.pause?" disabled":"")+'>Pause</button>':"")+
      /* 27 Dec 2026 (Luke: "a post now option there rather than setting time"): once the video is drafted, Post now sends
         it at once, through the same confirm and the same farm/autopost {now} as the Ready card's Go now */
      (composerNowOk(c,it,false)?'<button type="button" class="pw-now" data-pw-now'+(c.goNow||busy||(it&&it.hers&&!c.rights)?" disabled":"")+'>'+(c.goNow?(c.id?"Drafting caption…":"Uploading…"):c.id?"Post now":"Upload & post now")+'</button>':"")+
      '<button type="button" class="pw-primary" data-pw-next'+(can&&(attaching||!it||!it.hers||c.rights)?"":" disabled")+'>'+(busy?"Uploading…":attaching?"Save Short":c.id?"Review schedule":u.paused?"Resume":"Upload & draft")+'</button></footer>';
    if(same && el.querySelector("video"))el.querySelector("video").replaceWith(oldVideo);
    if(c.id && c.poster && el.querySelector("video"))el.querySelector("video").poster=c.poster;
    if(oldShort&&oldShort.src===c.shortUrl&&el.querySelector(".pw-short video"))el.querySelector(".pw-short video").replaceWith(oldShort);
    if(!el.open)el.showModal();
    el.scrollTop=previous;
    if(c.goNow&&!c.nowSent&&c.id&&it&&it.draft)setTimeout(composerGoNow,0);
    if(key){var target=el.querySelector('[data-pw-input="'+key+'"]');if(target)target.focus({preventScroll:true});}
  }
  /* 27 Dec 2026 (Luke: "it should override the limits if i press post now always ... like pamba if i press it, it
     starts a countdown"): Post now shows once a video and an account group are chosen, whatever the time picker says
     about daily limits (those only shape booked times; the server never applies them to a post now). A new video is
     uploaded and drafted first, then it goes. The press is the go: no second confirm. */
  function composerNowOk(c,it,attaching) {
    return !!(c && !attaching && !c.libraryShort && calMay() && !sample() && c.key && (c.id || state.upFile));
  }
  function composerPair(c,it) {
    return plannerPairs(it).find(function(p){return p.key===c.key;});
  }
  function composerNow() {
    var c=composer;if(!c||c.sending||c.goNow||state.cal)return;
    var it=c.id&&postItem(c.id);
    if(!composerNowOk(c,it,false))return;
    var x=composerPair(c,it);
    if(!x){c.err="Choose the accounts first.";composerDraw();return;}
    if(!x.available){c.err=x.issue||"These accounts can't post right now.";composerDraw();return;}
    if(it&&it.hers&&!c.rights){c.err="Confirm permission for this footage first.";composerDraw();return;}
    c.err="";c.goNow=true;
    if(!c.id){
      if(!captionsOn()||!state.up||state.up.busy){c.goNow=false;c.err="Wait for the video to finish loading, then press Post now again.";composerDraw();return;}
      state.up.kind=x.kind;state.up.codex=true;state.up.showCodex=true;
      state.fMsg={ok:true,text:"Uploading… it posts as soon as the caption is drafted."};farmPatch();
      composerDraw();sendUpload();return;
    }
    composerDraw();composerGoNow();
  }
  /* called from composerDraw too: once the uploaded video has its caption, it goes */
  function composerGoNow() {
    var c=composer;if(!c||!c.goNow||c.nowSent||!c.id)return;
    var it=postItem(c.id);
    if(!it||!it.draft)return;   /* the caption is still being drafted: composerDraw calls back when it lands */
    if(postWhere(c.id).taken){c.goNow=false;c.err="It is already booked. Use Post now on its row in the Calendar.";composerDraw();return;}
    var x=composerPair(c,it);
    if(!x||!x.available){c.goNow=false;c.err=(x&&x.issue)||"Choose the accounts again.";composerDraw();return;}
    var accounts=composerAccounts(c,x), note="";
    if(x.yt&&needsShort(c.frame)&&!c.attached){accounts=accounts.filter(function(id){return id!==x.yt.id;});note=" YouTube waits for its 9:16 Short: add it from Ready.";}
    var targets=nowSelection(accounts,null,c.id);
    if(!targets){c.goNow=false;c.err="One of these accounts can't post right now (paused, or a problem on its phone). See Accounts.";composerDraw();return;}
    c.nowSent=true;
    var ab={name:c.id,now:true,nowTargets:targets,reviewAt:Date.now(),captionVersion:it.draft.version,accounts:targets.map(function(t){return t.account;})};
    if(it.hers&&c.rights)ab.photoConsent=true;
    state.nowNote=note;
    composerClose();
    sendCard(ab.name,ab,true);
  }
  /* the countdown above the Calendar: each app's start time, then "posting" */
  var nowTimer=null;
  function nowCountdown(items) {
    if(nowTimer)clearInterval(nowTimer);
    var note=state.nowNote||"";state.nowNote="";
    var tick=function(){
      var t=Date.now(), left=items.filter(function(x){return x.at>t-90000;});
      var parts=items.map(function(x){
        var s=Math.round((x.at-t)/1000);
          return fAcc(x.account)+(s>0?" starts in "+Math.floor(s/60)+":"+String(s%60).padStart(2,"0"):" · check Calendar");
      });
      state.fMsg={ok:true,text:"Posting now · "+parts.join(" · ")+"."+note};
      if(!left.length){clearInterval(nowTimer);nowTimer=null;state.fMsg={ok:true,text:"Post now accepted. Follow each post in Calendar."+note};}
      farmPatch();
    };
    tick();nowTimer=setInterval(tick,1000);
  }
  function composerNext() {
    var c=composer;if(!c||c.sending||!videoReady(c)||state.cal)return;
    if(c.libraryShort){saveShort(c);return;}
    if(!canCompose()||!calDayOk(c.day))return;
    var it=c.id&&postItem(c.id),x=plannerPairs(it).find(function(p){return p.key===c.key&&p.available;});
    if(!x||(x.grouped||c.ig)&&!x.ig){c.err="Check the selected accounts again.";composerDraw();return;}
    if(!c.id){
      if(!captionsOn()||!state.up||state.up.busy)return;
      state.up.kind=x.kind;state.up.codex=true;state.up.showCodex=true;sendUpload();return;
    }
    if(needsShort(c.frame)&&!c.attached){saveShort(c);return;}
    if(!it||postWhere(c.id).taken||!it.draft||draftBlocked(it)||it.hers&&!c.rights||state.farmStale)return;
    var req={op:"add",edit:c.id,day:c.day,accounts:composerAccounts(c,x),pair:x.pair,captionVersion:it.draft.version};
    if(it.hers && c.rights)req.photoConsent=true;
    if(c.time)req.time=c.time;
    composerClose(true);
    calAsk(req,it.title||"Your video","composer");
  }
  document.addEventListener("change",function(e){
    var t=e.target,field=t&&t.getAttribute&&t.getAttribute("data-pw-input");
    if(t&&t.hasAttribute&&t.hasAttribute("data-slot-more")){if(t.value)chooseSlot(t.value);return;}
    if(t&&t.hasAttribute&&t.hasAttribute("data-pw-short")){selectShort(t.files&&t.files[0]);return;}
    if(field==="saved" && composer && !composer.id && !state.upFile && canCompose()){
      var saved=postItem(t.value);
      if(!saved || !saved.canResumeBooking || !saved.draft || postWhere(t.value).taken)return;
      composer.id=t.value;composer.saved=true;composer.key="";composer.ig=false;composer.rights=false;
      composer.err="";state.up=null;
      if(saved.frame){composer.frame=saved.frame;composer.attached=!!saved.hasShort;}
      else measureOriginal(composer,api("posts/"+encodeURIComponent(saved.id)+"/preview"));
      composerDraw();return;
    }
    if(!field||!composer||!["key","ig","day","time","rights"].includes(field))return;
    composer[field]=t.type==="checkbox"?t.checked:t.value;composer.err="";
    if(field==="key"){composer.ig=false;composer.rights=false;}
    composerDraw();
  });
  document.addEventListener("click",function(e){
    var t=e.target&&e.target.closest&&e.target.closest("[data-pw-event],[data-pw-close],[data-pw-next],[data-pw-now],[data-slot],[data-pw-suggest],[data-slot-retry],[data-pw-pause]");
    if(!t||!t.hasAttribute)return;
    if(t.hasAttribute("data-pw-event")){
      var id=t.getAttribute("data-pw-event");
      state.fsDay=t.getAttribute("data-pw-day");state.csFocus="posts";
      (state.csOpen=state.csOpen||{})[id]=true;farmPatch();
      var event=document.querySelector('[data-csevent="'+CSS.escape(id)+'"]');
      if(event){event.open=true;event.querySelector("summary").focus({preventScroll:true});event.scrollIntoView({block:"nearest"});}
    }else if(t.hasAttribute("data-pw-close"))composerClose();
    else if(t.hasAttribute("data-pw-next"))composerNext();
    else if(t.hasAttribute("data-pw-now"))composerNow();
    else if(t.hasAttribute("data-slot"))chooseSlot(t.getAttribute("data-slot"));
    else if(t.hasAttribute("data-pw-suggest"))suggestDay(t.getAttribute("data-pw-suggest"));
    else if(composer && t.hasAttribute("data-slot-retry")){composer.slotKey=null;composerDraw();}
    else if(t.hasAttribute("data-pw-pause")&&state.up){state.up.pause=true;composerDraw();}
  });
  ["dragover","dragleave","drop"].forEach(function(action){
    document.addEventListener(action,function(e){
      var t=e.target&&e.target.closest&&e.target.closest("[data-pw-drop],[data-pw-media],[data-pw-short-drop]");
      if(!t||!e.dataTransfer||Array.from(e.dataTransfer.types||[]).indexOf("Files")<0)return;
      e.preventDefault();t.classList.toggle("pw-hover",action==="dragover");
      if(action!=="drop")return;
      var file=e.dataTransfer.files[0];if(!file)return;
      if(t.hasAttribute("data-pw-short-drop"))selectShort(file);
      else if(t.hasAttribute("data-pw-drop"))composerOpen(t.getAttribute("data-pw-drop"),t.getAttribute("data-pw-time"),Array.from(e.dataTransfer.files));
      else if(composer&&!composer.id&&state.up&&!state.up.busy){selectUploadFile(file);state.up.err="";composerDraw();}
    });
  });
  function weekHtml(rows, d, plats) {
    var s = weekStart(d), today = fDay(Date.now()), end = dayShift(s, 6), openDays = 0;
    var label = (+s.slice(8)) + (s.slice(0,7) === end.slice(0,7) ? "" : " " + MONTHS[+s.slice(5,7)-1]) + " – " + dayWord(end).slice(4) + " " + end.slice(0,4);
    var h = calNav(label) + calCountKey() + '<div class="cs-week" role="group" aria-label="Week starting ' + s + '">', notes = "";
    var vis = shownRows(rows);
    for (var i = 0; i < 7; i++) {
      var dd = dayShift(s, i), its = vis.filter(function (r) { return rowDay(r) === dd; });
      var counts = calDayCounts(its);
      var groups = FS_GROUPS.map(function (g) {
        var n = its.filter(function (r) { return calGroup(r) === g[0]; }).length;
        return n ? '<i class="fmcit g-' + g[0] + '" style="flex:' + n + '" title="' + (g[0] === "failed" ? failureSummary(its) : n + " " + g[1]) + '"></i>' : "";
      }).join("");
      /* 14 Dec 2026: a dot per app in view: lit when a post is booked that day, a ring when the day is still open */
      var cov = plats ? calCover(its, dd) : {}, gap = calOpenSlots(rows, dd, plats);
      if (gap.length) openDays++;
      h += '<button type="button" data-csday="' + dd + '" aria-pressed="' + (dd === d) + '"' + (dd === today ? ' aria-current="date"' : "") + ' aria-label="' + esc(dayWord(dd)) + ", " + counts.label + (gap.length ? ", open: " + esc(platWords(gap)) : "") + '"' + (gap.length ? ' data-ccgap="' + gap.length + '"' : "") + '>' +
        '<span>' + DAYS[(i+1)%7] + '</span><b>' + Number(dd.slice(8)) + '</b>' + counts.html + '<em>' + groups + "</em>" +
        (plats && plats.all.length ? '<span class="cc-cov" aria-hidden="true">' + plats.all.map(function (p) { return '<i class="pl-' + p + (cov[p] ? " on" : gap.indexOf(p) >= 0 ? " gap" : "") + '"></i>'; }).join("") + "</span>" : "") + "</button>";
      if (dayNoted(dd)) notes += '<span>' + esc(dayWord(dd)) + ' · <button type="button" class="fm-text fmnoted" data-fmsday="' + dd + '">Channel notes ›</button></span>';
    }
    return h + "</div>" + plannerGrid(rows,s,d) + (openDays ? '<p class="cc-gaps">' + openDays + (openDays === 1 ? " open day" : " open days") + "</p>" : "") + calAgenda(rows, d, false, plats) + (notes ? '<div class="cs-notes">' + notes + "</div>" : "");
  }
  /* 15 Dec 2026: the month marks the days still open (from today on), a day is picked in place and its agenda sits
     under the grid with the same Add and Upload buttons as the week; the next open days are listed to plan from. */
  function monthHtml(rows, d, plats) {
    var sel = d || fDay(Date.now()), first = sel.slice(0, 8) + "01", s = weekStart(first), today = fDay(Date.now()), month = first.slice(0, 7), vis = shownRows(rows), openDays = 0, shown = false;
    var md = new Date(first + "T12:00:00Z"), h = calNav(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][md.getUTCMonth()] + " " + md.getUTCFullYear());
    h += calCountKey() + '<div class="fmmonth" role="group" aria-label="' + esc(month) + '"><div class="fmmhead" aria-hidden="true">' + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>";
    for (var i = 0; i < 42; i++) {
      var dd = dayShift(s, i);
      if (i % 7 === 0 && i && dd.slice(0, 7) !== month) break;
      var its = vis.filter(function (r) { return rowDay(r) === dd; }), gap = calOpenSlots(rows, dd, plats);
      var grp = {}, counts = calDayCounts(its, true); its.forEach(function (r) { var g = calGroup(r); grp[g] = (grp[g] || 0) + 1; });
      if (gap.length && dd.slice(0, 7) === month) openDays++;
      if (dd === sel) shown = true;
      h += '<button type="button" class="fmmday' + (dd.slice(0, 7) !== month ? " fmout2" : "") + (dd === today ? " fmtoday" : "") + (gap.length ? " su-gap" : "") + '" data-csday="' + dd + '" aria-pressed="' + (dd === sel) + '"' + (dd === today ? ' aria-current="date"' : "") + ' aria-label="' + esc(dayWord(dd) + ": " + counts.label + (gap.length ? ", open: " + platWords(gap) : "")) + '"><b>' + Number(dd.slice(8)) + "</b>" + (dayNoted(dd) ? '<small class="fmmnote" aria-hidden="true">✎</small>' : "") +
        counts.html + '<span class="fmmdots">' + FS_GROUPS.filter(function (g) { return grp[g[0]]; }).map(function (g) { return '<i class="g-' + g[0] + '">' + (grp[g[0]] > 1 ? grp[g[0]] : "") + "</i>"; }).join("") + "</span></button>";
    }
    h += "</div>";
    var sugg = suOpenDays(rows, plats, 4), batch = calBatchItems().length;
    if (openDays) h += '<p class="cc-gaps">' + openDays + (openDays === 1 ? " open day" : " open days") + " this month · ringed</p>";
    if (sugg.length || batch >= 2) h += '<div class="su-plan">' + (sugg.length ? '<div class="su-sugg" role="group" aria-label="Suggested open days"><b>Next open days</b>' + sugg.map(function (x) {
      return '<button type="button" data-csday="' + x.day + '" aria-pressed="' + (x.day === sel) + '"><span>' + esc(dayWord(x.day)) + "</span><small>" + esc(platWords(x.apps)) + "</small></button>"; }).join("") + "</div>" : "") +
      (batch >= 2 ? '<button type="button" class="copybtn" data-calbatch="1">Move several videos</button>' : "") + "</div>";
    return h + (shown ? calAgenda(rows, sel, false, plats) : "");
  }
  var SV = [["list", "List"], ["day", "Day"], ["week", "Week"], ["month", "Month"]];
  var CS_APPS = [["","All"],["tiktok","TikTok"],["instagram","Instagram"],["youtube","YouTube"]];
  // A directed jump from Home, Phones or a booking receipt takes precedence over an old search.
  function clearCalendarScope() {
    state.fsPlatform = state.csPhone = state.fsAcc = state.csFocus = "";
    state.fsHide = {};
    state.csTools = false;
    if (state.ccQ) state.ccQ.sched = "";
  }
  function calendarFilters(view, rows, day, phone, account, pickPhone, pickAcc, apps) {
    var chips = [], hidden = state.fsHide || {};
    function add(key, label) {
      chips.push('<button type="button" data-csremove="' + key + '" aria-label="Clear ' + (key === "phone" || key === "account" ? key + " filter · " : "") + esc(label) + '"><span>' + esc(label) + '</span> ×</button>');
    }
    if (phone) add("phone", phoneName(phone.name));
    if (account) add("account", fAcc(account));
    var platforms = apps.map(function (x) {
      var on = (state.fsPlatform || "") === x[0];
      if (on && x[0]) add("app", x[1]);
      return '<button type="button" class="pl-' + x[0] + '" data-csplat="' + x[0] + '" aria-pressed="' + on + '">' + (x[0] ? "<i></i>" : "") + x[1] + "</button>";
    }).join("");
    if (ccQ("sched")) add("search", "“" + state.ccQ.sched.trim() + "”");
    if (view !== "list") FS_GROUPS.forEach(function (g) {
      if (hidden[g[0]]) add(g[0], "Hidden · " + g[1]);
    });
    var toggle = '<button class="cs-filter" type="button" data-cstools aria-expanded="' + !!state.csTools + '" aria-controls="csFilters">' +
      '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6h5m4 0h7M2 14h10m4 0h2"/><circle cx="9" cy="6" r="2"/><circle cx="14" cy="14" r="2"/></svg>' +
      '<span><span class="cs-find-word">Search &amp; </span>Filters</span>' + (chips.length ? " · " + chips.length : "") + "</button>";
    var panel = '<div id="csFilters" class="cs-options" role="group" aria-label="Calendar filters"' + (state.csTools ? "" : " hidden") + '>' +
      ccFind("sched", "Search the calendar") + '<div class="cs-channels" role="group" aria-label="Platform">' + platforms + '</div>' +
      pickPhone + pickAcc + (view === "list" ? "" : '<label>Go to date <input type="date" data-csdate value="' + day + '"></label>' + filterHtml(rows)) +
      '<button type="button" data-cstools>Show results</button></div>';
    var active = chips.length ? '<div class="cs-active" role="group" aria-label="Active filters">' + chips.join("") +
      (chips.length > 1 ? '<button type="button" data-csreset>Clear all</button>' : "") + '</div>' : "";
    return { toggle:toggle, panel:panel + active };
  }
  function automaticHtml(day) {
    // Keep active jobs and exceptions visible. One recent completion is enough.
    var jobs = automaticJobs(state.posts), shownDone = false;
    var notice = state.fMsg?.autoBatch && state.fMsg;
    var html = notice ? '<div class="cs-upload-status' + (notice.ok ? '' : ' warn') + '"><span>' +
      esc(notice.text) + (notice.ok ? '<small>You can close this tab.</small>' : '') + '</span></div>' : '';
    html += jobs.map(function (job) {
      var text, action = "", warning = false;
      var count = plural(job.count, "video", "videos");
      if (job.state === "writing") {
        text = job.count === 1 ? "Codex is writing a caption" : "Codex is writing captions · " + count;
        /* 28 Dec 2026 (HQ audit): an accepted batch can be stopped while it waits for its captions (two presses) */
        if (!sample()) action = state.fAutoStop === job.batch ? '<button type="button" data-autostopyes="' + esc(job.batch) + '"' + (state.fBusy === "autostop" ? " disabled" : "") + '>Sure? The videos stay in Drafts</button>' :
          '<button type="button" data-autostop="' + esc(job.batch) + '">Stop</button>';
      }
      else if (job.state === "scheduling") text = job.booked ? "Scheduling · " + fmtN(job.booked) + " of " + count + " booked" : "Scheduling " + count;
      else if (job.state === "checking") {
        warning = true;
        text = "Booking not confirmed. Check Calendar before trying again.";
      } else if (job.state === "attention") {
        warning = true;
        text = job.issues === 1 ? "1 video needs attention" : plural(job.issues, "video", "videos") + " need attention";
        if (job.booked > 0) text += " · " + fmtN(job.booked) + " booked";
        action = '<button type="button" data-calupload="' + day + '" data-shelf="draft">Open Drafts</button>';
      } else {
        if (shownDone || notice || job.booked !== job.count || !Number.isSafeInteger(job.posts) || job.posts < job.count) return "";
        shownDone = true;
        text = count + " scheduled · " + plural(job.posts, "post", "posts");
        if (calendarDate(job.firstDay)) action = '<button type="button" data-csbooked="' + job.firstDay + '">View ' + esc(dayWord(job.firstDay)) + '</button>';
      }
      return '<div class="cs-upload-status' + (warning ? ' warn' : '') + '"><span>' + esc(text) +
        (automaticPending(job) ? '<small>You can close this tab. HQ will finish scheduling automatically.</small>' :
          job.state === "attention" && job.reason ? '<small>' + esc(job.reason) + '</small>' : '') + '</span>' + action + '</div>';
    }).join("");
    return html ? '<div data-csupload role="status" tabindex="-1" aria-atomic="true">' + html + '</div>' : "";
  }
  function schedHtml(f) {
    var view = state.fsView || "week", accounts = f.accounts || [];
    var known = new Set(accounts.map(function (a) { return a.id; }));
    var accs = accounts.concat(ytAccs().filter(function (a) { return !known.has(a.id); }));
    var phones = (f.phones || []).filter(function(p) { return !!p.udid; });
    var phone = phones.find(function(p) { return p.udid === state.csPhone; });
    if (!phone) state.csPhone = "";
    var ids = phone && phoneIds(phone, f);
    var showYoutube = !phone || ids.some(function (id) { return /^youtube:/.test(id); });
    var apps = CS_APPS.filter(function (x) { return showYoutube || x[0] !== "youtube"; });
    if (!showYoutube && state.fsPlatform === "youtube") state.fsPlatform = "";
    if (phone) accs = accs.filter(function(a) { return ids.indexOf(a.id) >= 0; });
    var fa = accs.some(function (a) { return a.id === state.fsAcc; }) ? state.fsAcc : "";
    var pickPhone = phones.length ? '<label>Device <select data-csphone><option value="">All devices</option>' + phones.map(function(p) {
      return '<option value="' + esc(p.udid) + '"' + (p === phone ? ' selected' : '') + '>' + esc(phoneName(p.name)) + '</option>';
    }).join('') + '</select></label>' : "";
    var rows = (f.schedule || []).concat(ytRows()).filter(function (r) { return visibleScheduleItem(r) && (!phone || ids.indexOf(r.account) >= 0) && (!fa || r.account === fa); }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }), d = state.fsDay || fDay(Date.now());
    var pickAcc = accs.length > 1 ? '<label class="fmsacc">Account <select data-fsacc="1"><option value="">All accounts</option>' + accs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === fa ? " selected" : "") + ">" + esc(a.label) + "</option>"; }).join("") + "</select></label>" : "";
    if (!fa) state.fsAcc = "";
    if (state.fsPlatform) rows = rows.filter(function (r) { return calPlatform(r) === state.fsPlatform; });
    /* 14 Dec 2026: search (title, caption, account, the edit's key); while searching no day is called open */
    var q = ccQ("sched"), plats = q ? null : calPlats(accs, fa);
    if (q) rows = rows.filter(function (r) { return ccHas([calTitle(r), r.caption, fAcc(r.account), r.edit].join(" "), q); });
    var body = view === "day" ? dayViewHtml(rows, d, plats) : view === "week" ? weekHtml(rows, d, plats) : view === "month" ? monthHtml(rows, d, plats) : scheduleListHtml(rows, false);
    /* 26 Dec 2026: the channels not on a phone yet, whose Shorts hold */
    var offPhone = !phone && (!state.fsPlatform || state.fsPlatform === "youtube") ?
      ((ytData()||{}).channels||[]).filter(function(y){return !y.phone && (!fa||fa===y.id);}) : [];
    var scoped = (f.needs || []).filter(function (x) { return (!phone || ids.indexOf(x.account) >= 0) && (!fa || fa === x.account) && (!state.fsPlatform || calPlatform(x) === state.fsPlatform); });
    var visibleNeeds=needView(scoped.map(function(x){return {key:accountNotice(x.account,x.text)};}));
    var n=visibleNeeds.shown.length, cleared=visibleNeeds.cleared.length;
    var filters=calendarFilters(view,rows,d,phone,fa,pickPhone,pickAcc,apps);
    var uploadDay=calDayOk(d) ? d : fDay(Date.now());
    return (state.fMsg?.autoBatch ? "" : farmMsgHtml()) + '<section class="cs-calendar">' +
      '<div class="cs-top">' + (canCompose()?'<div class="pw-tools">' +
        (window.HQCalendar?window.HQCalendar.toolbar(state.posts,uploadDay):"")+
        '<button type="button" class="pw-primary" data-calupload="'+uploadDay+'">+ New post</button></div>':"") +
      '<div class="cs-tools"><div class="fmseg fmview" role="tablist" aria-label="View">' + SV.map(function (x) { return '<button type="button" role="tab" aria-selected="' + (view === x[0]) + '" data-fmsview="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      filters.toggle + "</div></div>" + filters.panel +
      '<div class="cs-info"><span class="' + (f.online && !state.farmStale ? "cs-on" : "cs-off") + '">' + (state.farmStale ? "Last known" : f.online ? "Farm on" : "Farm offline") + "</span>" + (f.lastSync && !state.farmStale ? " · heard " + esc(mcAgo(f.lastSync, f.now || Date.now())) : "") + " · " + esc(fz().replace("_"," ")) + (n||cleared ? '<button type="button" data-csneeds aria-expanded="' + !!state.csNeeds + '">' + (n?n+(n === 1 ? " needs attention" : " need attention"):cleared+" cleared") + " ›</button>" : "") + "</div>" +
      automaticHtml(uploadDay) +
      (offPhone.length && canCompose()?'<p class="pw-alert" role="status">Shorts on hold · Add '+offPhone.map(function(y){return "@"+esc(y.handle);}).join(", ")+' to a phone.</p>':"")+
      (state.csNeeds ? needsHtml({ needs: scoped }) : "") + body +
      (view === "week" ? '<div class="cs-foot"><button type="button" data-fmstab="posted">View history</button></div>' : "") + "</section>";
  }
  /* 26 Dec 2026 (Luke: "we also need to add the youtube to the phones, right now it shows tiktok instagram"): a phone
     has YouTube slots too, counted like TikTok and Instagram (two a phone) */
  var SLOT_PL = ["tiktok", "instagram", "youtube"], SLOT_APP = ["TikTok", "Instagram", "YouTube"];
  /* 2 Jan 2027 (Luke put a third TikTok, Instagram and YouTube profile on one iPhone 12): the target stays two accounts per
     app on a phone (26 Dec rule); a phone that already holds a third shows that third slot, up to the farm's cap
     (farm.mjs YOUTUBE_PER_PHONE, sent as f.perPhone). Open slots only count up to two, so no phone is offered a third. */
  var PH_TARGET = 2;
  function phCap(f) { var c = f && Number(f.perPhone); return c >= PH_TARGET ? c : 3; }
  /* 26 Dec 2026 (Luke: "those accounts have been changed into the new ones, so we can remove those"): an account
     switched off in Accounts (removed) is not on its phone's card any more: not in its slots, its list, its checks,
     its runs or its log. The farm still keeps its record. */
  function livePhones(f) {
    var off = {}, accounts = (f.accounts || []).filter(function (a) { if (a && a.enabled === false) { off[a.id] = 1; return false; } return true; });
    var keep = function (r) { return !(r && off[r.account]); };
    return Object.assign({}, f, { accounts: accounts, schedule: (f.schedule || []).filter(keep), phones: (f.phones || []).map(function (p) {
      return Object.assign({}, p, { accounts: (p.accounts || []).filter(function (id) { return !off[id]; }), log: (p.log || []).filter(keep), next: p.next && off[p.next.account] ? null : p.next });
    }) });
  }
  function phoneIds(p, f) {
    var ids = new Set((p.accounts || []).concat((f.accounts || []).filter(function (a) { return p.udid && a.phone === p.udid; }).map(function (a) { return a.id; })));
    return Array.from(ids);
  }
  function phoneSlots(p, f) {
    var ids = phoneIds(p, f);
    return SLOT_PL.map(function (pl) { return ids.filter(function (id) { return String(id).split(":")[0] === pl; }).length; });
  }
  function slotHtml(p, f) {
    var cap = phCap(f);
    return '<div class="cs-slots">' + phoneSlots(p, f).map(function (n, i) {
      var slots = Math.max(PH_TARGET, Math.min(n, cap)), marks = ""; for (var k = 1; k <= slots; k++) marks += '<i class="' + (n >= k ? "used" : "") + '"></i>';
      return '<div class="pl-' + SLOT_PL[i] + '"><b>' + SLOT_APP[i] + '</b><span>' + n + ' / ' + slots + '</span><em>' + marks + '</em><small>' + (n > slots ? "Over target" : n === slots ? "Full" : (slots-n) + " open") + "</small></div>";
    }).join("") + "</div>";
  }
  /* 10 Dec 2026 (Luke: "in the phones section make each phone clearer"): one card per phone, read top to bottom:
     which phone (its colour and a tidy name), what it is doing right now, each account on it (its app, where it is in
     its timeline, a link to its page), today's runs (done / still to come / failed) and what comes next. */
  var PH_COLOURS = [["blue", "Blue"], ["white", "White"], ["black", "Black"], ["red", "Red"], ["green", "Green"], ["pink", "Pink"], ["purple", "Purple"], ["gold", "Gold"], ["silver", "Silver"]];
  function phoneColour(name) { var n = String(name || "").toLowerCase(); for (var i = 0; i < PH_COLOURS.length; i++) if (n.indexOf(PH_COLOURS[i][0]) >= 0) return PH_COLOURS[i][0]; return ""; }
  /* "Blue Iphone13" -> "Blue iPhone 13", "Iphone 12 (black)" -> "Black iPhone 12".
     2 Jan 2027: a number after the model is kept, so three iPhone 12s read apart: "Farm iPhone 12 (3)" -> "iPhone 12 (3)" */
  function phoneName(name) {
    var n = String(name || "").replace(/\s+/g, " ").trim(), c = phoneColour(n), model = /iphone\s*(\d+(\s*(pro max|pro|plus|mini))?)/i.exec(n);
    if (!model) return n || "iPhone";
    var word = c ? PH_COLOURS.filter(function (x) { return x[0] === c; })[0][1] + " " : "";
    var nth = /\((\d{1,2})\)\s*$/.exec(n);
    return word + "iPhone " + model[1].replace(/\s+/g, " ").replace(/\b(pro|max|plus|mini)\b/gi, function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }) + (nth ? " (" + nth[1] + ")" : "");
  }
  var PH_DONE = ["posted", "verified", "completed"], PH_OPEN = ["scheduled", "needs_caption", "in_progress", "being_fixed"];
  function phoneToday(p, f) {
    var accs = phoneIds(p, f), today = fDay(f.now || Date.now()), out = { done: 0, left: 0, reported: 0, issues: [] };
    (f.schedule || []).forEach(function (r) {
      if (accs.indexOf(r.account) < 0 || (r.day || (r.at ? fDay(r.at) : "")) !== today) return;
      var outcome = calOutcome(r);
      if (outcome === "review" || FS_GRP[r.status] === "failed") out.issues.push(r);
      else if (outcome === "scheduled") out.left++;
      else if (outcome === "reported" || r.status === "reported") out.reported++;
      else if (PH_DONE.indexOf(r.status) >= 0) out.done++;
      else if (PH_OPEN.indexOf(r.status) >= 0) out.left++;
    });
    return out;
  }
  function phoneAccStage(a) {
    if (!a) return { text: "Being set up", tone: "" };
    if (a.status === "warming") return { text: "Warming up" + (a.warmDaysNeeded ? " · day " + Math.max(1, a.warmDay || 1) + " of " + a.warmDaysNeeded : ""), tone: "s-warn" };
    if (postingOff(a)) return { text: "Posting is off", tone: "" };
    if (a.status === "posting") return { text: "Posting" + (a.postDay ? " · day " + a.postDay : ""), tone: "s-ok" };
    return { text: FA_WORD[a.status] || a.status || "Being set up", tone: FA_TONE[a.status] || "" };
  }
  function phoneCard(p, f) {
    var c = phoneColour(p.name), accs = phoneIds(p, f).map(function (id) { return (f.accounts || []).filter(function (a) { return a.id === id; })[0] || { id: id, label: fAcc(id) }; });
    var state3 = !p.online ? ["Offline", "s-bad"] : p.busy ? ["Working", "s-ok"] : ["Online", "s-ok"];
    var title = phoneName(p.name || p.model), model = String(p.model || "").trim();
    var showModel = model && !title.toLowerCase().replace(/\s+/g, "").endsWith(model.toLowerCase().replace(/\s+/g, ""));
    var facts = [showModel ? model : "", p.ios ? "iOS " + p.ios : "", p.battery != null ? "Battery " + p.battery + "%" + (p.charging ? ", charging" : "") : ""].filter(Boolean).join(" · ");
    var current = p.busy && p.busy.item && busyAccount(p.busy.item, f);
    var now = !p.online ? "Not connected to the Mac mini right now." : p.busy ? (FK_WORD[p.busy.kind] || p.busy.kind) + (current ? " · " + current : "") + (p.busy.since ? " · since " + fTime(p.busy.since) : "") : "Free";
    var t = phoneToday(p, f), todayBits = [t.done ? t.done + " done" : "", t.reported ? t.reported + " reported by phone" : "", t.left ? t.left + " still to come" : "", failureSummary(t.issues)].filter(Boolean);
    var h = '<section class="wscard fmph fmph2' + (c ? " ph-" + c : "") + '" aria-label="' + esc(title) + '">' +
      '<header class="fmphh"><span class="fmphdot" aria-hidden="true"></span><div class="fmphid"><h2>' + esc(title) + "</h2>" + (facts ? '<p class="dmeta">' + esc(facts) + "</p>" : "") + "</div>" +
      '<span class="fmpill ' + state3[1] + '">' + state3[0] + "</span></header>" +
      (p.wifi ? '<p class="ednote edwarn">On Wi-Fi: the farm wants mobile data only. Turn Wi-Fi off on this phone.</p>' : "") +
      '<div class="fmph-nowgroup"><p class="fmphnow"><span>Now</span>' + esc(now) + "</p>" +
      '<p class="fmphline"><span>Today</span>' + esc(todayBits.length ? todayBits.join(" · ") : "Nothing planned yet") + "</p>";
    if (p.next) {
      var at = p.next.at, day = at && fDay(at);
      var when = at ? (day === fDay(f.now || Date.now()) ? " at " : " · " + dayWord(day) + " ") + fTime(at) : "";
      h += '<p class="fmphline"><span>Next</span>' + esc((FK_WORD[p.next.kind] || p.next.kind) + " · " + fAcc(p.next.account) + when) + "</p>";
    }
    h += "</div>" + phoneFixHtml(p, f);
    if (p.udid && accs.length) h += '<button type="button" class="cs-phjump" aria-label="View phone schedule for ' + esc(title) + '" data-csphonejump="' + esc(p.udid) + '">View phone schedule <i aria-hidden="true">→</i></button>';
    h += slotHtml(p, f);
    /* 15 Dec 2026 (clarity round 3): each account is listed once, with its last health check on its own row (they were
       listed again in a second "Account checks" list) */
    var chk = phoneChecks(p, f);
    h += accs.length ? '<ul class="fmphaccs">' + accs.map(function (a) {
      var st = phoneAccStage(a.status ? a : null), pl = String(a.id).split(":")[0], ck = chk[a.id];
      return '<li><button type="button" class="fmphacc" data-fmacc="' + esc(a.id) + '"><span class="fmphpl pl-' + esc(pl) + '">' + esc(AV_WORD[pl] || pl) + "</span><b>@" + esc(a.handle || String(a.id).split(":")[1]) + "</b>" +
        '<span class="fmpill ' + st.tone + '">' + esc(st.text) + "</span><i aria-hidden=\"true\">›</i></button>" + (ck ? '<p class="su-chk c-' + ck.state + '"><span>Health check</span>' + esc(ck.text) + "</p>" : "") + "</li>";
    }).join("") + "</ul>" : '<p class="dmeta">No account on it yet.</p>';
    return h + phoneHistoryHtml(p, f) + "</section>";
  }
  /* 10 Dec 2026 (Luke: "a log is added to the phone section, and it says what happened and how it was fixed"):
     each problem on the phone, newest first: what happened, how it was fixed, how it ended, and the screen Codex saw */
  var PL_TONE = { ok: ["Fixed", "s-ok"], wait: ["Fixing", "s-warn"], bad: ["Not fixed", "s-bad"] };
  function phoneLogRow(r, f) {
    var t = PL_TONE[r.tone] || PL_TONE.bad;
    return '<li class="fmplrow"><p class="fmplhead"><span class="fmpill ' + t[1] + '">' + t[0] + "</span><b>" + esc(logWhen(r.at, f)) + "</b><span>" + esc(logAcc(r.account)) + "</span></p>" +
      '<p class="fmplline"><span>What happened</span>' + esc(r.what) + "</p>" +
      (r.fix ? '<p class="fmplline"><span>How it was fixed</span>' + esc(r.fix) + "</p>" : "") +
      (r.outcome ? '<p class="fmplline"><span>Then</span>' + esc(r.outcome) + "</p>" : "") +
      (r.shot ? '<p class="fmplline"><span></span><a href="/api/edits/farm/shot/' + encodeURIComponent(r.shot) + '" target="_blank" rel="noopener">See the screen</a></p>' : "") + "</li>";
  }
  function logAcc(id) {   /* 11 Dec 2026: the account's current handle, the id's only when none is known */
    var pl = String(id).split(":")[0], f = state.farm && !state.farm.error ? state.farm.accounts || [] : [], a = f.filter(function (x) { return x && x.id === id; })[0];
    return "@" + ((a && a.handle) || String(id).split(":").slice(1).join(":")) + " (" + (AV_WORD[pl] || pl) + ")";
  }
  function phoneLogHtml(p, f) {
    var log = (p.log || []).slice().sort(function (a, b) { return b.at - a.at; });
    var h = '<div class="fmplog"><h3 class="fmplh">Log</h3>';
    if (!log.length) return h + '<p class="dmeta">Nothing has gone wrong on this phone lately.</p></div>';
    h += '<ul class="fmpllist">' + log.slice(0, 3).map(function (r) { return phoneLogRow(r, f); }).join("") + "</ul>";
    if (log.length > 3) h += '<details class="fmplmore"><summary>' + (log.length - 3) + " older</summary><ul class=\"fmpllist\">" + log.slice(3).map(function (r) { return phoneLogRow(r, f); }).join("") + "</ul></details>";
    return h + "</div>";
  }
  function logWhen(at, f) {
    try {
      var o = { timeZone: fz() }, day = function (ms) { return new Intl.DateTimeFormat("en-GB", Object.assign({ year: "numeric", month: "2-digit", day: "2-digit" }, o)).format(new Date(ms)); };
      var now = (f && f.now) || Date.now();
      if (day(at) === day(now)) return "Today " + fTime(at);
      if (day(at) === day(now - 86400000)) return "Yesterday " + fTime(at);
      return new Intl.DateTimeFormat("en-GB", Object.assign({ weekday: "short", day: "numeric", month: "short" }, o)).format(new Date(at)) + " " + fTime(at);
    } catch (e) { return fTime(at); }
  }
  function busyAccount(item, f) { var r = (f.schedule || []).filter(function (x) { return x.id === item; })[0]; return r ? fAcc(r.account) : ""; }
  function phonesListHtml(f) {
    f = livePhones(f);
    var ph = (f.phones || []).slice().sort(function (a, b) { return phoneName(a.name).localeCompare(phoneName(b.name)); });
    var free = ph.reduce(function (a, p) { return phoneSlots(p, f).map(function (n, i) { return a[i] + Math.max(0, PH_TARGET-n); }); }, [0,0,0]);
    if (!ph.length) return farmLight(f) + '<section class="wscard fmph"><h2 class="t-lbl">iPhone farm</h2><p>No phone has checked in yet. Check the connection to the Mac mini.</p></section>';
    var connected = ph.filter(function (p) { return p.online; }).length;
    var availability = connected === ph.length ? "" : "<small>Slot counts include offline phones.</small>";
    var status = ph.length === 1 ? "1 iPhone " + (connected ? "online" : "offline") : connected + " of " + ph.length + " iPhones online";
    var summary = '<div class="cs-fleet"><strong>' + (state.farmStale || !f.online ? "Last report · " : "") + status +
      '</strong> · Open slots <b>' + free[0] + ' TikTok</b> <b>' + free[1] + ' Instagram</b> <b>' + free[2] + ' YouTube</b>' + availability + '</div>';
    var help = fold("how", "su-how", "How the phones work", '<p class="dmeta">Allow two accounts per app on each phone. A phone that already has a third signed in shows a third slot. The Mac mini runs posts, warm-ups and checks.</p><p class="dmeta su-own">You handle cables, sign-ins and appeals. Pause or resume an account on its own page.</p>');
    return farmLight(f) + summary + onePhoneHtml(f) + ph.map(function (p) { return phoneCard(p, f); }).join("") + help;
  }
  function farmBodyHtml() {
    var f = state.farm;
    if (!f) return '<p class="dmeta">Checking the iPhone farm…</p>';
    if (f.error) return '<p class="ednote edwarn">' + esc(f.error) + "</p>";
    if (state.sub === "sched") return (state.farmStale ? '<div class="cs-stale" role="status">Calendar refresh failed. Showing the last schedule' + (state.farmAsOf ? " from " + esc(fTime(state.farmAsOf)) : "") + '.<button type="button" data-csrefresh>Refresh</button></div>' : "") + schedHtml(f);
    if (state.sub === "phones") return phonesListHtml(f);
    return farmAccountsHtml(f);
  }
  function accHead() {
    var rows = allRows(), n = rows.filter(function (r) { return r.tone === "bad" || r.needs; }).length;
    return rows.length ? rows.length + (rows.length === 1 ? " account" : " accounts") + " · " + (n ? n + (n === 1 ? " needs you" : " need you") : "all fine") : "";
  }
  /* a form of Accounts v2 is being filled: nothing redraws under the thumb */
  function acTyping() { return !!state.addAcc || !!(state.facc && state.acTab === "settings") || !!state.acRm || !!state.rp || !!state.af; }
  function farmAreaHtml() { return '<div class="fmfarm" id="fmFarmBody">' + farmBodyHtml() + "</div>"; }
  /* the person's actions */
  // The immediate service estimates +2, +10 and +18. Never ask it to end
  // account warm-up, turn Posting on or put an app beyond today's cutoff.
  function nowIssue(ids) {
    var accounts=(state.farm && state.farm.accounts)||[];
    if(ids.some(function(id){
      var a=accounts.find(function(row){return row.id===id;});
      return !a || a.status!=="posting" || (a.posting && a.posting.on===false);
    }))return "Post now needs an account that has finished warming up with Posting on.";
    var now=Date.now(), last=now+(2+8*(ids.length-1))*60000;
    if(fz()!=="Europe/Dublin" || fDay(last)!==fDay(now) || fTime(last)>"23:40")
      return "Post now would go past 23:40 Irish time. Choose the next opening.";
    return "";
  }
  /* Never treat an earlier Schedule click as public confirmation. */
  var nowReview = null;
  function nowSelection(ids, rows, edit) {
    var f = state.farm || {}, targets = [];
    var media = postItem(edit);
    if (!ids.length || f.error || !media || !media.sha256) return null;
    PHONE_PL.forEach(function (pl) {
      ids.forEach(function (id) {
        var a = (f.accounts || []).filter(function (x) { return x.id === id && x.platform === pl; })[0];
        if (!a || a.paused || a.trackOnly || a.enabled === false || BAD_ACC.indexOf(a.status) >= 0) return;
        var r = rows && rows.filter(function (x) { return x.account === id; })[0];
        var page = pl === "tiktok" && (state.posts.pages || []).filter(function (x) { return x.id === a.page; })[0];
        var yt = page && !page.youtubePhone && page.youtube || "";
        var mode = !yt ? "" : (page.warming || []).indexOf("youtube") >= 0 ? "warming" : "linked";
        targets.push({ account: id, handle: a.handle, page: a.page, phone: a.phone || "", status: a.status,
          item: r ? r.id : "", at: r ? r.at || 0 : 0, edit: edit, stage: r ? r.status : "",
          version: r ? r.reviewVersion : "", youtube: yt, shortMode: mode,
          personal: !!(media.hers || media.style === "hj-photo" || edit.indexOf("__hj-photo__") >= 0), file: media.sha256, ready: media.readyAt || 0, taken: media.takenAt || 0 });
      });
    });
    return targets.length === ids.length ? targets : null;
  }
  function nowGroup(id) {
    var rows = ((state.farm || {}).schedule || []).filter(function (r) {
      return r.kind === "post" && r.hq && r.edit && ["needs_caption", "scheduled", "being_fixed"].indexOf(r.status) >= 0;
    });
    var row = rows.filter(function (x) { return x.id === id; })[0];
    if (!row) return null;
    var group = rows.filter(function (x) { return x.edit === row.edit; });
    if (group.some(function (x) { return x.status === "being_fixed" || x.postedAt || x.verified === "unknown"; })) return null;
    var ids=group.map(function (x) { return x.account; });
    return nowIssue(ids)?null:nowSelection(ids, group, row.edit);
  }
  function nowAsk(trigger, title, read, send, changed) {
    if (nowReview || sample()) return;
    var targets = read();
    if (!targets) { changed(); return; }
    var check = JSON.stringify(targets), opened = Date.now(), page = location.href;
    var modal = document.createElement("dialog");
    if (typeof modal.showModal !== "function") { changed(); return; }
    nowReview = modal;
    modal.setAttribute("data-now-review", "");
    modal.setAttribute("aria-labelledby", "now-title");
    modal.setAttribute("aria-describedby", "now-details");
    var linked = targets.filter(function (a) { return a.youtube; })[0], detail = "";
    if (linked) {
      var lpg = ((state.posts && state.posts.pages) || []).filter(function (x) { return x.id === linked.page; })[0];
      var channel = "YouTube @" + ((lpg && hOf(lpg, "youtube")) || linked.youtube.replace(/^@/, ""));   /* 29 Dec 2026: its current @ */
      detail = linked.shortMode === "warming" ? channel + " is on hold while it warms up." : channel + " isn't on a phone yet: its Short waits until it is.";
    }
    modal.innerHTML = '<h2 id="now-title">Post now?</h2><p class="now-video">' + esc(title || "Selected video") + '</p>' +
      '<div id="now-details"><ol>' + targets.map(function (a, i) {
        return '<li><b>' + esc(fAcc(a.account)) + '</b><span>In about ' + (2 + 8 * i) + ' min</span></li>';
      }).join("") + '</ol><p>This skips the usual posting windows.' + (detail ? " " + esc(detail) : "") + '</p>' +
      '</div><div class="now-actions"><button type="button" data-now-no autofocus>Not now</button><button type="button" data-now-yes>Yes, post now</button></div>';
    var no = modal.querySelector("[data-now-no]"), yes = modal.querySelector("[data-now-yes]");
    function close() {
      if (nowReview !== modal) return;
      nowReview = null;
      window.removeEventListener("hashchange", close);
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", hide);
      if (modal.open) modal.close();
      modal.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }
    function hide() { if (document.hidden) close(); }
    no.onclick = close;
    modal.addEventListener("cancel", function (ev) { ev.preventDefault(); close(); });
    modal.addEventListener("close", close);
    modal.addEventListener("keydown", function (ev) { ev.stopPropagation(); });
    yes.onclick = function () {
      if (!modal.open || nowReview !== modal || yes.disabled) return;
      yes.disabled = true;
      var valid = !sample() && !document.hidden && location.href === page && inFarm() && trigger.isConnected &&
        !trigger.disabled && Date.now() >= opened && Date.now() - opened <= 90000 && JSON.stringify(read()) === check;
      close();
      if (!valid) { changed(); return; }
      send(targets, opened);
    };
    document.body.appendChild(modal);
    window.addEventListener("hashchange", close);
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", hide);
    try { modal.showModal(); no.focus(); } catch (_) { close(); changed(); }
  }
  function nowStale() { return "Check the latest accounts and timing, then confirm again. Nothing was sent."; }
  function askRowNow(button, id) {
    if (state.fBusy || nowReview) return;
    var row = ((state.farm || {}).schedule || []).filter(function (x) { return x.id === id; })[0];
    /* 27 Dec 2026: a video uploaded in New post ("up…") is never in the Library list: don't wait for it there */
    if (!sample() && row && !/^up[a-z0-9]{6,22}$/.test(row.edit || "") && !postItem(row.edit)) {
      state.fBusy = true;
      var mark=draftEpoch;
      once("posts").then(function (res) {
        state.fBusy = false;
        if(mark!==draftEpoch){state.fErr={id:id,text:nowStale()};asking.posts=null;loadPosts();farmPatch();return;}
        if (res && res.s === 200 && res.j && res.j.items) state.posts = res.j;
        if (button.isConnected && postItem(row.edit)) { askRowNow(button, id); return; }
        state.fErr = { id: id, text: nowStale() }; farmPatch();
      }, function () { state.fBusy = false; state.fErr = { id: id, text: nowStale() }; farmPatch(); });
      return;
    }
    var group = nowGroup(id), it = group && postItem(group[0].edit);
    if (sample()) { state.fMsg = { ok: false, text: "Sample mode. Nothing was sent." }; farmPatch(); return; }
    nowAsk(button, it && (it.title || songTitle(it.song)) || (group && group[0].edit),
      function () { return state.fBusy ? null : nowGroup(id); },
      function (targets, opened) {
        fAct("farm/postnow", { item: id, nowTargets: targets, reviewAt: opened }, id, "Queued for " +
          targets.map(function (a) { return fAcc(a.account); }).join(" and ") + ".");
      }, function () { state.fErr = { id: id, text: nowStale() }; farmPatch(); });
  }
  function sendCard(eid, ab, fromCalendar) {
    if (sample() || state.taking[eid]) return;
    state.taking[eid] = true; state.autoMsg = null; draw();
    post("farm/autopost", ab).then(function (res) {
      state.taking[eid] = false;
      if (res && res.s === 200 && res.j && res.j.ok) {
        var its = res.j.items || [];
        state.autoMsg = { id: eid, ok: true, text: (res.j.now ? "✓ Going now: " : "✓ Scheduled: ") + its.map(function (x) { return fAcc(x.account) + " " + dayWord(x.day) + " " + fTime(x.at); }).join(" · ") + ". Check captions in Calendar." };
        /* 14 Dec 2026: the calendar opens on the day just filled */
        if (ab.day) state.fsDay = ab.day;
        loadPosts(); loadFarm();
      } else state.autoMsg = { id: eid, ok: false, text: (res && res.j && res.j.error) || "Couldn't schedule it. Try again." };
      /* sent from the Calendar's Post now: say it in the Calendar too (with the times it goes at) */
      if (fromCalendar) {
        if (state.autoMsg.ok) nowCountdown((res.j.items || []).filter(function (x) { return x.at; }));
        else { state.fMsg = { ok: false, text: state.autoMsg.text + " Nothing was sent." }; farmPatch(); }
      }
      draw();
    }, function () { state.taking[eid] = false; state.autoMsg = { id: eid, ok: false, text: "No connection. Try again." };
      if (fromCalendar) { state.fMsg = { ok: false, text: "No connection. Nothing was sent. Try again." }; farmPatch(); }
      draw(); });
  }
  function fAct(path, body, id, okText) {
    if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return Promise.resolve(false); }
    state.fBusy = id || "x"; state.fErr = null; farmPatch();
    return post(path, body).then(function (res) {
      state.fBusy = "";
      if (res && res.s === 200 && res.j && res.j.ok) {
        state.fArm = ""; state.fMove = ""; state.fEdit = ""; state.fOpt = ""; state.fRm = null;
        state.fMsg = okText ? { ok: true, text: okText } : null;
        if ((path === "farm/cancel" || path === "farm/move") && automaticJobs(state.posts).length) {
          // A move or cancellation invalidates old receipts. Keep watching other
          // uploads even if this refresh loses its connection.
          state.posts.automatic = automaticJobs(state.posts).filter(automaticPending);
          asking.posts = null;
          loadPosts();
        }
        loadFarm(); if (state.facc) loadFacc(state.facc);
        return true;
      }
      var text = (res && res.j && res.j.error) || "Couldn't do that. Try again.";
      if (id) state.fErr = { id: id, text: text }; else state.fMsg = { ok: false, text: text };
      farmPatch(); return false;
    }, function () { state.fBusy = ""; state.fMsg = { ok: false, text: "No connection. Try again." }; farmPatch(); return false; });
  }
  /* a setting shows at once: it goes into what's on screen before it is sent, and nothing old may overwrite it */
  function stale(t0, id) { return id !== state.facc || (state.fSaving || 0) > 0 || t0 < (state.fSaveAt || 0); }
  function putLocal(o, part) {
    for (var k in part) {
      if (part[k] && typeof part[k] === "object" && !Array.isArray(part[k])) { if (!o[k] || typeof o[k] !== "object") o[k] = {}; putLocal(o[k], part[k]); }
      else o[k] = part[k];
    }
  }
  function fSettings(part) {
    var a = state.faccData && state.faccData.account;
    if (!a) return;
    var body = { account: a.id }; for (var k in part) body[k] = part[k];
    putLocal(a, part);
    /* "[N] posts every [X] days" replaces the older per-day fields, so what's on screen reads the new pace at once */
    if (part.posting && (part.posting.posts != null || part.posting.everyDays != null) && a.posting) { delete a.posting.perDayFirst10; delete a.posting.perDayAfter; delete a.posting.maxPerDay; }
    if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
    state.fSaving = (state.fSaving || 0) + 1; state.fSaveAt = Date.now();
    state.fMsg = { ok: true, text: "Saving…" }; farmPatch();
    post("farm/settings", body).then(function (res) {
      state.fSaving = Math.max(0, state.fSaving - 1);
      if (res && res.s === 200 && res.j && res.j.ok) {
        state.fMsg = { ok: true, text: "✓ Saved. The farm picks it up within a minute." };
        if (!state.fSaving) { farmPatch(); loadFarm(); if (state.facc) loadFacc(state.facc); }
        return;
      }
      state.fMsg = { ok: false, text: ((res && res.j && res.j.error) || "Couldn't save that.") + " It's back to what was saved." };
      state.fSaveAt = 0; if (!state.fSaving && state.facc) loadFacc(state.facc); else farmPatch();
    }, function () {
      state.fSaving = Math.max(0, state.fSaving - 1);
      state.fMsg = { ok: false, text: "No connection, so that wasn't saved. It's back to what was saved." };
      state.fSaveAt = 0; if (!state.fSaving && state.facc) loadFacc(state.facc); else farmPatch();
    });
  }
  /* ---- Pamba round 2: files from the person's phone or computer ---- */
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function sha256(buf) { return crypto.subtle.digest("SHA-256", buf).then(hex); }
  function readBuf(file) { return file.arrayBuffer ? file.arrayBuffer() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsArrayBuffer(file); }); }
  function upText(kind, text) { state.fUp = text ? { kind: kind, text: text } : null; farmPatch(); }
  /* a profile picture: a big one is made smaller first (1080 px, JPEG), then sent as base64 */
  function shrinkPicture(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, 1080 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", 0.9));
      };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error("That picture can't be read.")); };
      img.src = url;
    });
  }
  function sendPhoto(file) {
    var a = state.faccData && state.faccData.account;
    if (!a || !file) return;
    if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
    if (!/^image\/(jpeg|png)$/.test(file.type)) { state.fErr = { id: "profile", text: "A JPEG or PNG, please." }; farmPatch(); return; }
    upText("photo", "Getting the picture ready…");
    var small = file.size <= 1.5 * 1024 * 1024 ? new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(file); }) : shrinkPicture(file);
    small.then(function (dataUrl) {
      upText("photo", "Uploading…");
      return post("farm/profile/photo", { account: a.id, image_base64: dataUrl }).then(function (res) {
        if (res && res.s === 200 && res.j && res.j.ok) { state.fPhoto = { account: a.id, id: res.j.photo.id, preview: dataUrl }; upText("photo", "Ready: press Save to send it to the phone."); }
        else { state.fErr = { id: "profile", text: (res && res.j && res.j.error) || "Couldn't upload it." }; upText("photo", ""); }
      });
    }).then(null, function (e) { state.fErr = { id: "profile", text: (e && e.message) || "Couldn't upload it." }; upText("photo", ""); });
  }
  function saveProfile() {
    var d = state.faccData, a = d && d.account;
    if (!a) return;
    var c = (d.profile && d.profile.current) || {}, ru = (d.profile && d.profile.rules) || {}, fields = {}, sw = {};
    [["name", "fmPfName"], ["username", "fmPfUser"], ["bio", "fmPfBio"], ["link", "fmPfLink"]].forEach(function (x) {
      var el = $(x[1]); if (!el || el.disabled) return;
      var v = String(el.value || "").trim(), cur = String(c[x[0]] == null ? "" : c[x[0]]);
      if (x[0] === "username") v = v.replace(/^@/, "").toLowerCase();
      if (v !== cur && (ru[x[0]] || {}).open !== false) fields[x[0]] = v;
    });
    if (state.fPhoto && state.fPhoto.account === a.id) fields.photo = state.fPhoto.id;
    var cur = a.switches || {};
    if (state.fSw) Object.keys(state.fSw).forEach(function (k) { if (!!state.fSw[k] !== !!cur[k]) sw[k] = !!state.fSw[k]; });
    if (!Object.keys(fields).length && !Object.keys(sw).length) { state.fErr = { id: "profile", text: "Nothing changed." }; farmPatch(); return; }
    var body = { account: a.id, fields: fields }; if (Object.keys(sw).length) body.switches = sw;
    fAct("farm/profile", body, "profile", "✓ Sent to the phone. The result shows in Activity.").then(function (ok) { if (ok) { state.fPanel = ""; state.fDraft = null; state.fPhoto = null; state.fSw = null; state.fUp = null; farmPatch(); } });
  }
  /* a story: hashed, sent in 3 MB pieces, checked whole by HQ, then scheduled */
  function pickStory(file) {
    var a = state.faccData && state.faccData.account;
    if (!a || !file) return;
    if (!/^(image\/(jpeg|png)|video\/(mp4|quicktime))$/.test(file.type)) { state.fErr = { id: "story", text: "One JPEG or PNG picture, or one MP4 or MOV video." }; farmPatch(); return; }
    if (file.size > 100 * 1024 * 1024) { state.fErr = { id: "story", text: "A story file is at most 100 MB." }; farmPatch(); return; }
    state.fErr = null;
    var done = function (sec) { state.fStory = { account: a.id, file: file, name: file.name, size: file.size, type: file.type, seconds: sec || 0 }; farmPatch(); };
    if (file.type.indexOf("video/") !== 0) { done(0); return; }
    var v = document.createElement("video"), url = URL.createObjectURL(file);
    v.preload = "metadata";
    v.onloadedmetadata = function () { URL.revokeObjectURL(url); if (v.duration > 60.5) { state.fStory = null; state.fErr = { id: "story", text: "A story video is at most 60 seconds (this one is " + Math.round(v.duration) + ")." }; farmPatch(); return; } done(v.duration); };
    v.onerror = function () { URL.revokeObjectURL(url); state.fErr = { id: "story", text: "That video can't be read here." }; farmPatch(); };
    v.src = url;
  }
  function sendStory() {
    var a = state.faccData && state.faccData.account, f = state.fStory;
    if (!a || !f || f.account !== a.id) return;
    if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
    var when = state.fStoryWhen || "now", dEl = $("fmStDay"), tEl = $("fmStTime");
    var at = when === "now" ? { now: true } : { day: dEl ? dEl.value : "", time: tEl ? tEl.value : "" };
    if (when !== "now" && !at.time) { state.fErr = { id: "story", text: "Pick a time." }; farmPatch(); return; }
    state.fBusy = "story"; state.fErr = null; upText("story", "Reading the file…");
    var fail2 = function (t) { state.fBusy = ""; state.fErr = { id: "story", text: t }; upText("story", ""); };
    readBuf(f.file).then(function (buf) {
      return sha256(buf).then(function (whole) {
        return post("farm/story/begin", { account: a.id, size: buf.byteLength, sha256: whole, type: f.type, seconds: f.seconds || 0 }).then(function (res) {
          if (!(res && res.s === 200 && res.j && res.j.ok)) throw new Error((res && res.j && res.j.error) || "Couldn't start the upload.");
          var file = res.j.file, size = res.j.chunk, n = res.j.chunks, i = 0;
          var next = function () {
            if (i >= n) return Promise.resolve();
            var piece = buf.slice(i * size, Math.min(buf.byteLength, (i + 1) * size));
            upText("story", "Uploading " + (i + 1) + " of " + n + "…");
            return sha256(piece).then(function (h) {
              return fetch(api("farm/story/chunk?file=" + encodeURIComponent(file) + "&i=" + i), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream", "x-chunk-sha256": h }, body: piece });
            }).then(function (r) { if (!r.ok) return r.json().then(function (j) { throw new Error((j && j.error) || "A piece didn't arrive."); }); i++; return next(); });
          };
          return next().then(function () {
            upText("story", "Checking it…");
            var body = { account: a.id, file: file }; for (var k in at) body[k] = at[k];
            return post("farm/story", body).then(function (r2) {
              if (!(r2 && r2.s === 200 && r2.j && r2.j.ok)) throw new Error((r2 && r2.j && r2.j.error) || "Couldn't schedule it.");
              state.fBusy = ""; state.fStory = null; state.fPanel = ""; state.fUp = null;
              state.fMsg = { ok: true, text: when === "now" ? "✓ The phone posts the story in a few minutes." : "✓ Story scheduled for " + dayWord(at.day) + " " + at.time + "." };
              loadFarm(); loadFacc(a.id);
            });
          });
        });
      });
    }).then(null, function (e) { fail2((e && e.message) || "Couldn't upload it. Try again."); });
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-fmacc],[data-fmaccback],[data-fmstab],[data-fmsview],[data-fmcancel],[data-fmcancelyes],[data-fmcancelno],[data-fmmove],[data-fmnow],[data-fmmovex],[data-fmretry],[data-fmcapedit],[data-fmcapx],[data-fmcapnew],[data-fmwarm],[data-fmwarmed],[data-fmsearch],[data-fmterm],[data-fmpause],[data-fmfollowresume],[data-fmmark],[data-fmmarkyes],[data-autostop],[data-autostopyes]," +
      "[data-csrefresh],[data-csfocus],[data-csphonejump],[data-csallacc],[data-cstools],[data-csneeds],[data-csday],[data-csbooked],[data-csreset],[data-csremove],[data-csplat],[data-fmpanel],[data-fmtrack],[data-fmfollow],[data-fmengage],[data-fmcomments],[data-fmaroundon],[data-fmopt],[data-fmoptx],[data-fmrm],[data-fmrmyes],[data-fmrmno],[data-fmsfilter],[data-fmsnav],[data-fmsday],[data-fmvr],[data-fmstorywhen]");
    if (!t || !inFarm()) return;
    var g = function (k) { return t.getAttribute(k); };
    if (t.hasAttribute("data-fmacc")) {
      accountOrigin = state.sub === "farm" && t.matches?.(".aclist .acmain[data-fmacc]") && phoneLayout()
        ? { id:g("data-fmacc"), tab:state.alTab, top:t.getBoundingClientRect().top } : null;
      state.fview = ""; state.rp = null; state.af = null; state.facc = g("data-fmacc"); state.faccData = null;
      state.fMsg = null; state.fPanel = ""; state.acTab = "overview"; state.acRm = ""; state.acSet = null; state.addAcc = null; state.fErr = null;
      if (state.sub !== "farm") setArea("farm"); else farmPatch();
      if (accountOrigin) {
        document.querySelector("[data-fmaccback]")?.focus({preventScroll:true});
        window.scrollTo({top:0, behavior:"instant"});
      }
      loadFacc(state.facc);
      return;
    }
    if (t.hasAttribute("data-fmfollowresume")) { fAct("farm/follows/resume", { account: g("data-fmfollowresume") }, "", "✓ Resume follows sent. The farm picks it up within a minute."); return; }
    if (t.hasAttribute("data-fmaccback")) {
      var origin = accountOrigin?.id === state.facc && accountOrigin;
      accountOrigin = null;
      state.rp = null; state.af = null; state.facc = ""; state.faccData = null; state.fMsg = null; state.fPanel = ""; state.acRm = ""; state.acSet = null;
      farmPatch();
      returnToAccount(origin);
      return;
    }
    if (t.hasAttribute("data-csrefresh")) { loadFarm(); return; }
    if (t.hasAttribute("data-csphonejump")) {
      if (state.sub === "phones") clearCalendarScope();
      state.csPhone = g("data-csphonejump");
      if (state.sub === "phones") {
        state.csFocus = "all";
        state.fsDay = fDay(Date.now()); state.fsView = "week"; setArea("sched");
      } else { state.csFocus = ""; farmPatch(); }
      return;
    }
    if (t.hasAttribute("data-csallacc")) { state.fsAcc = state.csFocus = ""; farmPatch(); return; }
    if (t.hasAttribute("data-csfocus")) { state.csFocus = g("data-csfocus"); farmPatch(); return; }
    if (t.hasAttribute("data-cstools")) {
      state.csTools = !state.csTools;
      farmPatch();
      if (!state.csTools) {
        var toggle = document.querySelector(".cs-calendar .cs-filter");
        if (toggle && toggle.scrollIntoView) toggle.scrollIntoView({block:"nearest"});
      }
      return;
    }
    if (t.hasAttribute("data-csneeds")) { state.csNeeds = !state.csNeeds; farmPatch(); return; }
    if (t.hasAttribute("data-csbooked")) {
      var bookedDay = g("data-csbooked");
      if (!canCompose() || !calendarDate(bookedDay)) return;
      clearCalendarScope();
      state.fsTab = "scheduled";
      revealCalendarDate(bookedDay, true);
      loadFarm(true);
      return;
    }
    if (t.hasAttribute("data-csday")) {
      revealCalendarDate(g("data-csday"),false);
      return;
    }
    if (t.hasAttribute("data-csremove") || t.hasAttribute("data-csreset")) {
      var key = g("data-csremove");
      if (!key || key === "app") state.fsPlatform = "";
      if (!key || key === "account") state.fsAcc = "";
      if (!key || key === "phone") state.csPhone = "";
      if ((!key || key === "search") && state.ccQ) state.ccQ.sched = "";
      if (!key) state.fsHide = {};
      else if (state.fsHide && FS_GROUPS.some(function (item) { return item[0] === key; })) delete state.fsHide[key];
      state.csFocus = "";
      farmPatch();
      var filters = document.querySelector(".cs-calendar .cs-filter");
      if (filters) filters.focus({preventScroll:true});
      return;
    }
    if (t.hasAttribute("data-csplat")) { state.fsPlatform = g("data-csplat"); state.csFocus = ""; if (state.fsPlatform && state.fsAcc && !state.fsAcc.startsWith(state.fsPlatform + ":")) state.fsAcc = ""; farmPatch(); return; }
    if (t.hasAttribute("data-fmstab")) { state.fsView = "list"; state.fsTab = g("data-fmstab"); farmPatch(); return; }
    if (t.hasAttribute("data-fmsview")) { state.fsView = g("data-fmsview"); farmPatch(); return; }
    /* the calendar: filter, earlier / today / later, a day opens its Day view */
    if (t.hasAttribute("data-fmsfilter")) { var hide = state.fsHide || (state.fsHide = {}); hide[g("data-fmsfilter")] = !hide[g("data-fmsfilter")]; state.csFocus = ""; farmPatch(); return; }
    if (t.hasAttribute("data-fmsnav")) {
      var st0 = Number(g("data-fmsnav")), v0 = state.fsView || "week", d0 = state.fsDay || fDay(Date.now());
      if (!st0) state.fsDay = fDay(Date.now());
      else if (v0 === "month") { var md = new Date(d0.slice(0, 8) + "01T12:00:00Z"); md.setUTCMonth(md.getUTCMonth() + st0); state.fsDay = md.toISOString().slice(0, 10); }
      else state.fsDay = dayShift(d0, st0 * (v0 === "week" ? 7 : 1));
      if (state.fsDay !== d0) state.csFocus = "";
      farmPatch(); return;
    }
    if (t.hasAttribute("data-fmsday")) {
      revealCalendarDate(g("data-fmsday"),true);
      return;
    }
    if (t.hasAttribute("data-fmvr")) { state.fvRange = g("data-fmvr"); farmPatch(); return; }
    if (t.hasAttribute("data-fmcancel")) { state.fArm = g("data-fmcancel"); state.fMove = ""; state.fOpt = ""; state.fRm = null; farmPatch(); return; }
    if (t.hasAttribute("data-fmcancelno")) { state.fArm = ""; farmPatch(); return; }
    if (t.hasAttribute("data-fmcancelyes")) { fAct("farm/cancel", { item: g("data-fmcancelyes") }, g("data-fmcancelyes"), "✓ Cancelled: the slot is free."); return; }
    if (t.hasAttribute("data-fmmove")) { state.fMove = g("data-fmmove"); state.fArm = ""; state.fOpt = ""; state.fRm = null; farmPatch(); return; }
    if (t.hasAttribute("data-fmmovex")) { closeScheduleForm("fMove","data-fmmove"); return; }
    if (t.hasAttribute("data-fmopt")) { state.fOpt = g("data-fmopt"); state.fMove = ""; state.fArm = ""; state.fRm = null; farmPatch(); return; }
    if (t.hasAttribute("data-fmoptx")) { closeScheduleForm("fOpt","data-fmopt"); return; }
    if (t.hasAttribute("data-fmrm")) { var rm = g("data-fmrm").split("|"); state.fRm = { type: rm[0], id: rm[1] }; state.fArm = ""; state.fMove = ""; state.fOpt = ""; farmPatch(); return; }
    if (t.hasAttribute("data-fmrmno")) { state.fRm = null; farmPatch(); return; }
    if (t.hasAttribute("data-fmrmyes")) { var rr = state.fRm || {}; fAct("farm/remove", { item: g("data-fmrmyes"), type: rr.type }, g("data-fmrmyes"), rr.type === "delete" ? "✓ The phone deletes it in the next few minutes." : "✓ The phone archives it in the next few minutes."); return; }
    if (t.hasAttribute("data-fmnow")) { askRowNow(t, g("data-fmnow")); return; }
    if (t.hasAttribute("data-autostop")) { state.fAutoStop = g("data-autostop"); farmPatch(); return; }
    if (t.hasAttribute("data-autostopyes")) {
      var stopBatch = g("data-autostopyes");
      state.fBusy = "autostop"; farmPatch();
      post("posts/auto-plan", { stop: true, batch: stopBatch }).then(function (res) {
        state.fBusy = ""; state.fAutoStop = "";
        state.fMsg = res && res.s === 200 && res.j && res.j.ok ? { ok: true, text: "✓ Stopped. The videos stay in Drafts." } : { ok: false, text: (res && res.j && res.j.error) || "Couldn't stop it. Try again." };
        asking.posts = null; asking["posts/auto-plan"] = null; nextAutomaticRead = 0;
        loadPosts(); farmPatch();
      }, function () { state.fBusy = ""; state.fMsg = { ok: false, text: "No connection. Try again." }; farmPatch(); });
      return;
    }
    if (t.hasAttribute("data-fmmark")) { state.fMark = g("data-fmmark"); state.fErr = null; farmPatch(); return; }
    if (t.hasAttribute("data-fmmarkyes")) { var mk = g("data-fmmarkyes"); fAct("farm/markposted", { item: mk }, mk, "✓ Marking posted: the farm picks it up within a minute.").then(function (ok) { if (ok) (state.fMarked || (state.fMarked = {}))[mk] = Date.now(); if (state.fMark === mk) state.fMark = ""; farmPatch(); }); return; }
    if (t.hasAttribute("data-fmretry")) {
      var check = t.hasAttribute("data-needscheck");
      var rid = g("data-fmretry"), checked = $("absent-" + rid);
      /* 28 Dec 2026 (HQ audit): an unticked box said nothing (a dead button on a phone); the tick now survives a refresh */
      if (check && !(checked ? checked.checked : state.fAbsent && state.fAbsent[rid])) { state.fErr = { id: rid, text: "Tick the box first: check the profile and the phone schedule, and retry only if the original post is absent." }; farmPatch(); return; }
      fAct("farm/retry", { item: rid, checkedAbsent:check }, rid, "✓ Back on the schedule.").then(function (ok) { if (ok && state.fAbsent) delete state.fAbsent[rid]; }); return; }
    if (t.hasAttribute("data-fmcapedit")) { state.fEdit = g("data-fmcapedit"); farmPatch(); var c = $("fmCapIn"); if (c) c.focus({ preventScroll:true }); return; }
    if (t.hasAttribute("data-fmcapx")) { closeScheduleForm("fEdit","data-fmcapedit"); return; }
    if (t.hasAttribute("data-fmcapnew")) { fAct("farm/caption/new", { item: g("data-fmcapnew") }, g("data-fmcapnew"), "✓ Preparing a new caption."); return; }
    if (t.hasAttribute("data-fmpanel")) { state.fPanel = g("data-fmpanel"); state.fErr = null; state.fDraft = null; state.fSw = null; state.fUp = null; farmPatch(); return; }
    if (t.hasAttribute("data-fmstorywhen")) { state.fStoryWhen = g("data-fmstorywhen"); farmPatch(); return; }
    var a = state.faccData && state.faccData.account;
    if (t.hasAttribute("data-fmtrack") && a) { fSettings({ trackOnly: g("data-fmtrack") === "on" }); return; }
    if (t.hasAttribute("data-fmfollow") && a) { fSettings({ follow: { on: g("data-fmfollow") === "on" } }); return; }
    if (t.hasAttribute("data-fmengage") && a) { fSettings({ engage: { on: g("data-fmengage") === "on" } }); return; }
    if (t.hasAttribute("data-fmcomments") && a) { fSettings({ engage: { comments: g("data-fmcomments") === "on" } }); return; }
    if (t.hasAttribute("data-fmaroundon") && a) { fSettings({ warming: { aroundPosts: { on: g("data-fmaroundon") === "on" } } }); return; }
    if (t.hasAttribute("data-fmwarm") && a) { fSettings({ warming: { on: g("data-fmwarm") === "on" } }); return; }
    if (t.hasAttribute("data-fmwarmed") && a) { fSettings({ warming: { daysNeeded: 0 } }); return; }
    if (t.hasAttribute("data-fmsearch") && a) { fSettings({ warming: { searchOn: g("data-fmsearch") === "on" } }); return; }
    if (t.hasAttribute("data-fmterm") && a) { var rest = (a.warming.searchTerms || []).filter(function (x) { return x !== g("data-fmterm"); }); fSettings({ warming: { searchTerms: rest } }); return; }
    if (t.hasAttribute("data-fmpause") && a) { fAct("farm/" + g("data-fmpause"), { account: a.id }, "", g("data-fmpause") === "pause" ? "✓ Paused: nothing new is posted on it." : "✓ Resumed."); return; }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (!t || !t.hasAttribute || !inFarm()) return;
    if (t.hasAttribute("data-fmabsent")) { (state.fAbsent = state.fAbsent || {})[t.getAttribute("data-fmabsent")] = !!t.checked; if (t.checked && state.fErr && state.fErr.id === t.getAttribute("data-fmabsent")) { state.fErr = null; farmPatch(); } return; }
    if (t.hasAttribute("data-fmphoto")) { sendPhoto(t.files && t.files[0]); return; }
    if (t.hasAttribute("data-fmstoryfile")) { pickStory(t.files && t.files[0]); return; }
    if (t.hasAttribute("data-fmsw")) { (state.fSw = state.fSw || {})[t.getAttribute("data-fmsw")] = !!t.checked; return; }
    if (t.hasAttribute("data-fmphone")) { if (t.value) fSettings({ phone: t.value }); return; }
    if (t.hasAttribute("data-fmfollowweek")) { fSettings({ follow: { perWeek: Number(t.value) } }); return; }
    if (t.hasAttribute("data-fmaround")) { fSettings({ warming: { aroundPosts: { minutes: Number(t.value) } } }); return; }
    if (t.hasAttribute("data-fmwset")) { var w = {}; w[t.getAttribute("data-fmwset")] = Number(t.value); fSettings({ warming: w }); return; }
    if (t.hasAttribute("data-fmpace")) {
      var box = t.closest ? t.closest(".fmevery") : null, other = box ? box.querySelector('[data-fmpace="' + (t.getAttribute("data-fmpace") === "posts" ? "everyDays" : "posts") + '"]') : null, pv = {};
      pv[t.getAttribute("data-fmpace")] = Number(t.value);
      if (other) pv[other.getAttribute("data-fmpace")] = Number(other.value);
      fSettings({ posting: pv });
      return;
    }
    if (!t.hasAttribute("data-fmset")) return;
    var o = {}; o[t.getAttribute("data-fmset")] = Number(t.value);
    fSettings({ posting: o });
  });
  /* the profile form keeps what was typed through a redraw (a picture upload redraws it) */
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (!t || !t.hasAttribute || !t.hasAttribute("data-fmpf")) return;
    (state.fDraft = state.fDraft || {})[t.getAttribute("data-fmpf")] = t.value;
    if (t.id === "fmPfBio") { var n = $("fmPfBioN"), mx = t.getAttribute("maxlength"); if (n) n.textContent = Array.from(t.value).length + "/" + mx; }
  });
  document.addEventListener("submit", function (ev) {
    var f = ev.target;
    if (!f || !f.hasAttribute || !inFarm()) return;
    if (f.hasAttribute("data-fmprofform")) { ev.preventDefault(); saveProfile(); return; }
    if (f.hasAttribute("data-fmstoryform")) { ev.preventDefault(); sendStory(); return; }
    if (f.hasAttribute("data-fmfollowform")) {
      ev.preventDefault();
      var fa = state.faccData && state.faccData.account, fi = $("fmFollowIn");
      if (fa) fAct("farm/follow", { account: fa.id, handles: fi ? fi.value : "" }, "follow", "✓ Saved: the phone follows one of these a day.");
      return;
    }
    if (f.hasAttribute("data-fmoptform")) {
      ev.preventDefault();
      var oid = f.getAttribute("data-fmoptform"), cv = $("fmOptCover"), cm = null;
      fAct("farm/options", { item: oid, coverSec: cv && cv.value !== "" ? Number(cv.value) : null, firstComment: cm ? cm.value : "" }, oid, "✓ Options saved.");
      return;
    }
    if (f.hasAttribute("data-fmaddterm")) {
      ev.preventDefault();
      var a = state.faccData && state.faccData.account, i = $("fmTermIn"), v = i ? String(i.value || "").trim().toLowerCase() : "";
      if (a && v) fSettings({ warming: { searchTerms: (a.warming.searchTerms || []).concat([v]) } });
      return;
    }
    if (f.hasAttribute("data-fmcapform")) {
      ev.preventDefault();
      var id = f.getAttribute("data-fmcapform"), c = $("fmCapIn"), tg = $("fmTagsIn");
      var words = c ? c.value.trim() : "", tags = tg ? tg.value : "";
      /* no description yet (Codex still writing it): save just the hashtags. A description Luke cleared goes to
         farm/caption, which says to write one or press New caption. */
      if (!words && f.hasAttribute("data-fmcapnone")) fAct("farm/hashtags", { item: id, hashtags: tags }, id, "✓ Hashtags saved.");
      else fAct("farm/caption", { item: id, caption: words, hashtags: tags }, id, "✓ Caption saved.");
      return;
    }
    if (f.hasAttribute("data-fmmoveform")) {
      ev.preventDefault();
      var mid = f.getAttribute("data-fmmoveform"), d = $("fmMoveDay"), tm = $("fmMoveTime");
      var body = { item: mid, day: d ? d.value : "" };
      if (tm && tm.value) body.time = tm.value;
      fAct("farm/move", body, mid, "✓ Moved.");
    }
  });
  setInterval(function () {
    if (!inFarm() || document.hidden || !(state.sub === "farm" || state.sub === "sched" || state.sub === "phones" || state.sub === "home")) return;
    if (state.cal || state.fArm || state.fRm || nowReview || state.fPanel || state.fBusy || (state.sub === "farm" && acTyping())) return;
    if ([].some.call(document.querySelectorAll(".cs-calendar .cc-pv video"), function (v) { return !v.paused; })) return; /* 14 Dec 2026: never redraw under a preview that is playing */
    if ((state.fMove || state.fEdit || state.fOpt) && (state.sub !== "sched" || document.querySelector("#fmFarmBody form:is([data-fmcapform],[data-fmmoveform],[data-fmoptform])"))) return; /* never redraw under a form being filled */
    loadFarm(); if (state.sub === "farm" && state.facc) loadFacc(state.facc);
  }, 30000);
  /* ---- Calendar actions (14 Dec 2026): schedule a Library video on a chosen day, move a video to another day, make
     room on a taken day. The page states what is wanted; the server answers with a preview (calendar/plan) and only
     that preview's `rev` is applied (calendar/apply). The page never picks a time. Owner only, never in the sample.
     The sheet lives outside every redrawn area, so a refresh never closes it or loses a choice. ---- */
  var calSeq = 0;
  function calMay() { var m = me(); return !sample() && (m ? m.owner === true : !!state.farm && state.farm.canManageYoutube === true); }
  // A receipt may cross midnight. It can still open yesterday, but a new booking cannot.
  function calendarDate(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || "") && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d; }
  function calDayOk(d) { return calendarDate(d) && d >= fDay(Date.now()); }
  /* a booking the owner may move as a whole video: an HQ post still waiting, not about to go */
  function calMovable(r) {
    return !!r && r.kind === "post" && !!r.edit && !!r.hq && !r.frozen && !r.postNow && (r.status === "needs_caption" || r.status === "scheduled") && calMay();
  }
  /* what is sent: the request, plus the choice about the video that gives way */
  function calBody(c) {
    if (c.batch) return { op: "batch", moves: calBatchMoves(c.items) };
    var q = c.req, k = c.pick || {}, b = { op: q.op, edit: q.edit, day: q.day };
    if (q.accounts) b.accounts = q.accounts.slice();
    if(q.captionVersion)b.captionVersion=q.captionVersion;
    if(q.pair)b.pair=q.pair;
    if(q.photoConsent)b.photoConsent=true;
    if(q.time)b.time=q.time;
    if (q.coverSec != null) b.coverSec = q.coverSec;
    if (k.out) {
      if (k.then === "swap") { b.op = "swap"; b.other = k.out; }
      else { if (q.op === "add") b.op = "replace"; b.out = k.out; b.then = k.then === "day" ? "day" : "auto"; if (b.then === "day") b.thenDay = k.thenDay || ""; }
    }
    return b;
  }
  function calReady(c) {
    if (c.batch) { var mv = calBatchMoves(c.items); return mv.length >= 2 && mv.length <= CAL_BATCH && mv.every(function (x) { return calDayOk(x.day); }); }
    var k = c.pick || {}; return calDayOk(c.req.day) && !(k.out && k.then === "day" && !calDayOk(k.thenDay)); }
  function calIsPlan(j) { return !!j && typeof j === "object" && Array.isArray(j.changes); }
  function calAsk(req, title, from) {
    if (!req || !req.edit) return false;
    if (!calMay() && !(canCompose() && from==="composer" && req.op==="add" && req.pair)) return false;
    state.cal = { req: req, title: title || "", from: from || "calendar", pick: {}, plan: null, cands: [], busy: "", err: "", stale: false, back: document.activeElement || null };
    calPlan(); return true;
  }
  function calClose() {
    var c = state.cal; if (!c || c.busy === "apply") return;
    calSeq++; state.cal = null; calDraw();
    if(c.from==="composer" && composer){composer.day=c.req.day;composer.time=c.req.time||"";composer.slotKey=null;composerDraw();return;}
    try { if (c.back && c.back.isConnected && c.back.focus) c.back.focus({preventScroll:true}); } catch (e) {}
  }
  function calTake(c, res, applying) {
    var j = res && res.j;
    c.busy = "";
    if (applying && res && res.s === 200 && j && j.applied === true) { calDone(c, j); return; }
    if (calIsPlan(j)) {
      if (!calMay() && j.refusal && j.refusal.code==="occupied") {
        j.refusal={code:"occupied",text:"That slot is unavailable. Choose another time or day."};
        j.displaced=[];
      }
      c.stale = !!j.stale || res.s === 409;
      c.destinationChanged = !!(applying && c.stale && c.plan && c.plan.destinationRev && j.destinationRev && c.plan.destinationRev !== j.destinationRev);
      c.plan = j; c.err = "";
      var list = j.refusal && Array.isArray(j.refusal.candidates) && j.refusal.candidates.length ? j.refusal.candidates : Array.isArray(j.displaced) ? j.displaced : [];
      if (!c.pick.out) { c.needsRoom = !!(j.refusal && j.refusal.code === "occupied"); c.cands = list; }
      if (applying && !c.stale && !(j.refusal && j.refusal.text)) c.err = "That wasn't saved. Check the plan and confirm again.";
    } else c.err = (j && (j.error || (j.refusal && j.refusal.text))) || (res && res.s ? "Couldn't check that. Try again." : "No connection. Try again.");
    calDraw();
    // A long sheet can leave the revised destinations above the sticky Confirm button.
    if (applying && c.stale) {
      var sheet = $("calSheet"), notice = sheet && sheet.querySelector(".cal-warn");
      if (notice) { notice.focus({ preventScroll: true }); notice.scrollIntoView({ block: "start" }); }
    }
  }
  function calPlan() {
    var c = state.cal; if (!c) return;
    var n = ++calSeq;
    c.stale = false;
    if (!calReady(c)) { c.busy = ""; c.plan = null; c.err = ""; calDraw(); return; }
    c.busy = "plan"; c.plan = null; c.err = ""; calDraw();
    post("calendar/plan", calBody(c)).then(function (res) { if (n === calSeq && state.cal === c) calTake(c, res, false); },
      function () { if (n === calSeq && state.cal === c) { c.busy = ""; c.err = "No connection. Try again."; calDraw(); } });
  }
  function calApply() {
    var c = state.cal, p = c && c.plan;
    if (!c || c.busy || c.err || !p || p.ok !== true || !p.rev || !calReady(c)) return;
    var n = ++calSeq, b = calBody(c);
    b.rev = p.rev; c.busy = "apply"; c.err = ""; c.stale = false; calDraw();
    post("calendar/apply", b).then(function (res) { if (n === calSeq && state.cal === c) calTake(c, res, true); },
      function () { if (n === calSeq && state.cal === c) { c.busy = ""; c.err = "No connection. Nothing was confirmed: check the calendar before trying again."; calDraw(); } });
  }
  function calDone(c, j) {
    if (c.batch) { calSeq++; state.cal = null; calDraw(); state.fMsg = { ok: true, text: "✓ " + (j.summary && !/\?$/.test(j.summary) ? j.summary : "Moved.") }; loadPosts(); loadFarm(); draw(); return; }
    var text = "✓ " + (j.summary && !/\?$/.test(j.summary) ? calSay(j.summary) : c.req.op === "add" ? "Scheduled for " + dayWord(c.req.day) + "." : "Moved to " + dayWord(c.req.day) + ".");
    calSeq++; state.cal = null; calDraw();
    if(c.from==="composer")composerClose();
    state.fsDay = c.req.day; state.fMsg = { ok: true, text: text };
    if (c.req.op === "add") {
      state.autoMsg = { id: c.req.edit, ok: true, text: text };
    }
    loadPosts(); loadFarm(); draw();
  }
  function calWhen(x) { return x && x.day ? dayWord(x.day) + (x.at ? " " + x.at : "") : ""; }
  function calName(x, c) { return x.title || (x.edit === c.req.edit && c.title) || "This video"; }
  // Use the reviewed plan even when the device still has older account names.
  function calHandle(x) {
    var h = String(x.handle || "").trim().replace(/^@+/, "");
    return h ? "@" + h : x.account ? "Account ID " + x.account : "Channel name unavailable";
  }
  function calChangesHtml(c, p) {
    var by = [], seen = Object.create(null);
    (p.changes || []).forEach(function (x) { var k = x.edit || ""; if (!seen[k]) { seen[k] = { name: calName(x, c), rows: [] }; by.push(seen[k]); } seen[k].rows.push(x); });
    if (!by.length) return "";
    (p.youtube || []).forEach(function (x) { if (seen[x.edit]) seen[x.edit].channel = x; });
    return '<div class="cal-changes"><p class="cal-h">What will change</p>' + by.map(function (g) {
      return '<div class="cal-edit"><b>' + esc(g.name) + "</b><ul>" + g.rows.map(function (x) {
        var app = PL_WORD[x.app] || x.app || "", acc = calHandle(x);
        var from = calWhen(x.from), to = calWhen(x.to);
        return '<li class="k-' + esc(x.kind || "") + '"><span>' + esc([app, acc].filter(Boolean).join(" · ")) + "</span><strong>" +
          (x.kind === "new" || !from ? "New · " + esc(to) : esc(from) + ' <i aria-hidden="true">→</i><span class="cal-sr"> moves to </span> ' + esc(to)) + "</strong></li>";
      }).join("") + (g.channel ? '<li class="cal-yt"><span>YouTube · ' + esc(calHandle(g.channel)) +
        "</span><strong>Waits for a phone</strong></li>" : "") + "</ul></div>";
    }).join("") + "</div>";
  }
  function calCandsHtml(c, p) {
    var list = c.cands || [], k = c.pick || {}, must = !!c.needsRoom || !!(p && p.refusal && p.refusal.code === "occupied");
    if (!calMay() || !list.length) return "";
    var min = fDay(Date.now()), dis = c.busy === "apply" ? " disabled" : "";
    var h = '<fieldset class="cal-cands"><legend>' + (must ? (p && p.availability ? "Or move an existing booking" : "This day is taken. Choose what moves") : "Make room on this day (optional)") + "</legend>";
    if (!must) h += '<label class="cal-opt"><input type="radio" name="calout" value=""' + (k.out ? "" : " checked") + dis + "><span>Leave everything else where it is</span></label>";
    list.forEach(function (x) {
      var id = esc(x.edit), name = esc(x.title || "the other video"), ch = Array.isArray(x.choices) ? x.choices : ["auto", "day"], on = k.out === x.edit;
      // A replacement may have moved again since the choices first appeared.
      var row = on && p && p.changes.find(function (r) { return r.edit === x.edit; });
      var autoDay = !k.out ? x.autoDay : k.then === "auto" && row && row.to && row.to.day;
      if (row && row.title) name = esc(row.title);
      if (ch.indexOf("auto") >= 0) h += '<label class="cal-opt"><input type="radio" name="calout" value="' + id + '|auto"' + (on && k.then === "auto" ? " checked" : "") + dis + "><span>Move <b>" + name + "</b> to the next available date" + (autoDay ? " · " + esc(dayWord(autoDay)) : "") + "</span></label>";
      if (ch.indexOf("day") >= 0) h += '<label class="cal-opt"><input type="radio" name="calout" value="' + id + '|day"' + (on && k.then === "day" ? " checked" : "") + dis + "><span>Move <b>" + name + "</b> to a day I choose</span></label>" +
        (on && k.then === "day" ? '<label class="cal-day cal-in">New day for ' + name + '<input type="date" data-calthen min="' + min + '" value="' + esc(k.thenDay || "") + '"' + dis + "></label>" : "");
      if (c.req.op === "move" && x.edit !== "@day") h += '<label class="cal-opt"><input type="radio" name="calout" value="' + id + '|swap"' + (on && k.then === "swap" ? " checked" : "") + dis + "><span>Swap days with <b>" + name + "</b></span></label>";
    });
    return h + "</fieldset>";
  }
  function calListHtml(cls, head, list, line) {
    return list && list.length ? '<div class="cal-list ' + cls + '"><p class="cal-h">' + head + "</p><ul>" + list.map(function (x) { return "<li>" + line(x) + "</li>"; }).join("") + "</ul></div>" : "";
  }
  function calSheetHtml(c) {
    c = c || state.cal;
    if (!c) return "";
    var p = c.plan, q = c.req, min = fDay(Date.now()), busy = c.busy, lock = busy === "apply" ? " disabled" : "";
    var destinations = (q.accounts || []).length + (q.pair && q.pair.handle && !q.pair.phone ? 1 : 0);
    var head = c.batch ? "Move several videos" : q.op === "add" ? "Schedule on a day" : "Move to another day", chips = "";
    for (var i = 0; i < 7; i++) { var dd = dayShift(min, i); chips += '<button type="button" data-calday="' + dd + '" aria-pressed="' + (dd === q.day) + '"' + lock + "><span>" + DAYS[new Date(dd + "T12:00:00Z").getUTCDay()] + "</span><b>" + Number(dd.slice(8)) + "</b></button>"; }
    var h = '<div class="cal-scrim" data-calx="1"></div><section class="cal-card" role="dialog" aria-modal="true" aria-labelledby="calTitle" tabindex="-1">' +
      '<header><h2 id="calTitle">' + head + '</h2><button type="button" class="cal-x" data-calx="1" aria-label="Close">×</button></header>' +
      (c.batch ? calBatchTopHtml(c, lock) : '<p class="cal-what"><b>' + esc(c.title || "This video") + "</b>" + (destinations ? " · " + esc(destinations) + (destinations === 1 ? " account" : " accounts") : "") + "</p>" +
      '<div class="cal-days" role="group" aria-label="Day">' + chips + "</div>" +
      '<label class="cal-day">Or pick a date <input type="date" data-caldate min="' + min + '" value="' + esc(q.day || "") + '"' + lock + "></label>");
    if (!c.batch && !calDayOk(q.day)) h += '<p class="cal-note">Choose today or a later date.</p>';
    h += '<div class="cal-plan" aria-live="polite">';
    if (c.stale) h += '<p class="cal-warn" role="alert" tabindex="-1">' +
      (c.destinationChanged ? "A destination changed. Check the phone accounts and linked channels below before confirming again." :
        "This changed while you were looking. The calendar change wasn’t applied." + (p && p.ok ? " Review the new plan before confirming again." : "")) + "</p>";
    if (busy === "plan") h += '<p class="cal-note">Checking the calendar…</p>';
    if (p) {
      if(c.from==="composer" && p.refusal && p.availability)h+=slotPicker(p.availability,q.time,lock,true);
      else if (p.refusal && p.refusal.text && !(p.refusal.code === "occupied" && (c.cands || []).length)) h += '<p class="cal-warn" role="alert">' + esc(p.refusal.text) + "</p>";
      else if (p.ok && p.summary) h += '<p class="cal-sum">' + esc(calSay(p.summary)) + "</p>";
      h += calChangesHtml(c, p);
    }
    h += calCandsHtml(c, p);
    if (c.pick && c.pick.out && c.pick.then === "day" && !calDayOk(c.pick.thenDay)) h += '<p class="cal-note">Pick the new day for the video that moves.</p>';
    if (p) {
      h += calListHtml("cal-locked", "Can't be moved", p.locked, function (x) { return "<b>" + esc(x.title || x.edit || "") + "</b>" + (x.app ? " · " + esc(PL_WORD[x.app] || x.app) : "") + (x.reason ? " · " + esc(x.reason) : ""); }) +
        calListHtml("cal-holds", "Waiting", p.holds, function (x) { return (x.title || x.edit ? "<b>" + esc(x.title || x.edit) + "</b> · " : "") + esc(x.reason || ""); }) +
        calListHtml("cal-warns", "Before you confirm", p.warnings, function (x) { return esc(x); });
    }
    if (c.err) h += '<p class="cal-warn" role="alert">' + esc(c.err) + "</p>";
    var can = !!p && p.ok === true && !!p.rev && !busy && !c.err && calReady(c);
    return h + '</div><footer><button type="button" class="edok" data-calgo="1"' + (can ? "" : " disabled") + ">" + (busy === "apply" ? "Saving…" : c.stale && can ? "Confirm the new plan" : "Confirm") +
      '</button><button type="button" class="copybtn" data-calx="1">' + (busy === "apply" ? "Close" : "Cancel") + '</button></footer><p class="cal-foot">Nothing changes until you confirm. '+(p&&p.availability?"":c.req&&c.req.time?"The selected TikTok time is fixed.":"HQ picks the minute.")+'</p></section>';
  }
  function calDraw() {
    if (!document.body || !document.createElement) return;
    var el = $("calSheet"), c = state.cal;
    if (!c) { if (el) { el.hidden = true; el.innerHTML = ""; } return; }
    if (!el) { el = document.createElement("div"); el.id = "calSheet"; el.className = "cal-sheet"; document.body.appendChild(el); }
    var a = document.activeElement, key = a && el.contains(a) ? (a.getAttribute("data-calkey") || (a.hasAttribute("data-calbday") ? "b:" + a.getAttribute("data-calbday") : a.hasAttribute("data-calbweek") ? "w:" + a.getAttribute("data-calbweek") : a.hasAttribute("data-caldate") ? "date" : a.hasAttribute("data-calthen") ? "then" : a.name === "calout" ? "out:" + a.value : a.hasAttribute("data-calday") ? "day:" + a.getAttribute("data-calday") : a.hasAttribute("data-calgo") ? "go" : "")) : null;
    var card = el.querySelector(".cal-card"), top = card ? card.scrollTop : 0, first = el.hidden || !card;
    el.hidden = false; el.innerHTML = calSheetHtml(c);
    card = el.querySelector(".cal-card"); if (card) card.scrollTop = top;
    var f = key && key.indexOf("b:") === 0 ? el.querySelector('[data-calbday="' + CSS.escape(key.slice(2)) + '"]') : key && key.indexOf("w:") === 0 ? el.querySelector('[data-calbweek="' + CSS.escape(key.slice(2)) + '"]') : key === "date" ? el.querySelector("[data-caldate]") : key === "then" ? el.querySelector("[data-calthen]") : key === "go" ? el.querySelector("[data-calgo]") :
      key && key.indexOf("out:") === 0 ? [].filter.call(el.querySelectorAll('input[name="calout"]'), function (x) { return x.value === key.slice(4); })[0] :
      key && key.indexOf("day:") === 0 ? el.querySelector('[data-calday="' + key.slice(4) + '"]') : null;
    if (f && !f.disabled) f.focus({ preventScroll: true }); else if (first || key != null) { if (card) card.focus({ preventScroll: true }); }
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest && ev.target.closest("[data-calx],[data-calgo],[data-calday],[data-calmove],[data-calupload]");
    if (!t) return;
    if (t.hasAttribute("data-calupload")) {
      if (!inFarm() || sample()) return;
      var ud = t.getAttribute("data-calupload");
      if(canCompose() && document.createElement && typeof HTMLDialogElement!=="undefined")composerOpen(ud,t.getAttribute("data-pw-time"),null,t.getAttribute("data-shelf"));
      return;
    }
    if (t.hasAttribute("data-calmove")) {
      if (!inFarm()) return;
      var from = t.getAttribute("data-calfrom") || "", next = dayShift(from && from >= fDay(Date.now()) ? from : fDay(Date.now()), 1);
      calAsk({ op: "move", edit: t.getAttribute("data-calmove"), day: calDayOk(next) ? next : "" }, t.getAttribute("data-caltitle") || "", "calendar");
      return;
    }
    var c = state.cal; if (!c) return;
    if (t.hasAttribute("data-calx")) { calClose(); return; }
    if (c.busy === "apply") return;
    if (t.hasAttribute("data-calgo")) { calApply(); return; }
    if (t.hasAttribute("data-calday")) { c.req.day = t.getAttribute("data-calday"); c.cands = []; c.pick = {}; calPlan(); }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target, c = state.cal;
    if (!c || !t || !t.hasAttribute || c.busy === "apply") return;
    if (t.hasAttribute("data-caldate")) { c.req.day = t.value; c.cands = []; c.pick = {}; calPlan(); return; }
    if (t.hasAttribute("data-calthen")) { c.pick.thenDay = t.value; calPlan(); return; }
    if (t.name === "calout") {
      var v = String(t.value || "").split("|"), then = v.pop(), out = v.join("|");
      c.pick = out ? { out: out, then: then, thenDay: then === "day" && c.pick.out === out ? c.pick.thenDay || "" : "" } : {};
      calPlan();
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (!state.cal || ev.key !== "Escape") return;
    ev.preventDefault(); calClose();
  });
  /* desktop: drag a waiting video onto a day of the week strip or the month */
  var calDrag = null;
  function calDropDay(ev) {
    var t = ev.target && ev.target.closest && ev.target.closest("[data-csday],[data-fmsday]");
    var d = t && (t.getAttribute("data-csday") || t.getAttribute("data-fmsday"));
    return t && calDayOk(d) ? { el: t, day: d } : null;
  }
  document.addEventListener("dragstart", function (ev) {
    var t = ev.target && ev.target.closest && ev.target.closest("[data-caldrag]");
    if (!t || !calMay()) return;
    calDrag = { edit: t.getAttribute("data-caldrag"), title: t.getAttribute("data-caltitle") || "" };
    try { ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", calDrag.title || "video"); } catch (e) {}
  });
  document.addEventListener("dragover", function (ev) {
    if (!calDrag) return;
    var on = calDropDay(ev), was = document.querySelector(".cal-over");
    if (was && (!on || was !== on.el)) was.classList.remove("cal-over");
    if (!on) return;
    ev.preventDefault(); on.el.classList.add("cal-over");
    try { ev.dataTransfer.dropEffect = "move"; } catch (e) {}
  });
  document.addEventListener("drop", function (ev) {
    var d = calDrag, on = d && calDropDay(ev), was = document.querySelector(".cal-over");
    if (was) was.classList.remove("cal-over");
    calDrag = null;
    if (!on) return;
    ev.preventDefault();
    calAsk({ op: "move", edit: d.edit, day: on.day }, d.title, "calendar");
  });
  document.addEventListener("dragend", function () { calDrag = null; var was = document.querySelector(".cal-over"); if (was) was.classList.remove("cal-over"); });
  /* ---------- The suite (15 Dec 2026) ----------
     Now and next, a phone's causes and recovery steps, what to make next, what performed, the month's open days and
     several videos moved under one confirmation. The rules are js/hq-lib.js (HQLib.suite…); this only words and draws
     them from answers already on the page. Nothing here sends a command to a phone. */
  function SU() { return window.HQLib && window.HQLib.suiteNow ? window.HQLib : null; }
  function suMac() { var O = window.HQOperators; return O && O.info ? O.info() : null; }
  function suRow(x, word, sub, tone) {
    return '<li><button type="button" class="su-row' + (tone ? " t-" + tone : "") + '" data-sugo="sched"' + (x.day ? ' data-suday="' + esc(x.day) + '"' : "") + (x.account ? ' data-suacc="' + esc(x.account) + '"' : "") + "><time>" +
      esc(x.at ? whenWord(x.at) : x.day ? dayWord(x.day) : "—") + "</time><span><b>" + esc(word) + "</b> " + esc(fAcc(x.account)) + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><i aria-hidden="true">›</i></button></li>';
  }
  function suGroup(title, list, o) {
    if (!list.length) return "";
    var word = function (x) { return FK_WORD[x.kind] || x.kind; };
    return '<div class="su-grp"><h3>' + esc(title) + " · " + list.length + "</h3>" + (o.note ? '<p class="dmeta">' + esc(o.note) + "</p>" : "") + '<ul class="su-list">' +
      list.slice(0, 4).map(function (x) { return suRow(x, word(x), o.sub ? o.sub(x) : "", o.tone); }).join("") + "</ul>" +
      (list.length > 4 ? '<button type="button" class="fm-text" data-sugo="sched" data-sutab="' + (o.tab || "scheduled") + '">All ' + list.length + " ›</button>" : "") + "</div>";
  }
  /* place = "home" (BADSCANDAL Home: everything) or "accounts" (Accounts Home: its own Coming up lists what is next) */
  function nowInner(place) {
    var L = SU(), f = state.farm, head = '<section class="wscard su-now" aria-label="Now and next"><h2 class="t-lbl">Now and next</h2>';
    if (!L) return "";
    if (!f) return head + '<p class="dmeta">Checking the farm…</p></section>';
    if (f.error) return head + '<p class="su-head t-warn"><i></i><span>The farm could not be read, so nothing here is confirmed.</span></p><button type="button" class="copybtn" data-surefresh>Try again</button></section>';
    var v = L.suiteNow(f, { mac: suMac(), max: 4 }), on = v.phones.length - v.phonesOff, acc = place === "accounts";
    /* Accounts Home: Needs you (below) already lists each failed post, a post to verify and a silent farm, so this card
       does not say them a second time there: it adds only what Needs you has no line for */
    if (acc) { v.failed = []; v.verify = []; v.running = []; /* Coming up marks what is running */ v.tone = v.unconfirmed.length || v.late.length || v.phonesOff ? "warn" : "ok"; }
    var headLine = acc && !v.unconfirmed.length && !v.late.length ? "" : L.suiteNowHead(v);
    /* 15 Dec 2026 (clarity round 2): on Accounts Home the farm light and Account checks above already say who is
       reporting, and Coming up has the calendar link: this card shows only when a post is unconfirmed, late, not
       matched or running, and then only that */
    if (acc && !v.unconfirmed.length && !v.late.length && !v.pending.length && !v.running.length && !v.phonesOff) return "";
    var fw = { fresh: "Farm reporting", stale: "Farm silent for " + v.farm.age, never: "Farm not connected yet" }[v.farm.state];
    if (acc) head = head.replace(/Now and next/g, "Posting updates");
    var h = head.replace("su-now", "su-now t-" + v.tone) + (headLine ? '<p class="su-head t-' + v.tone + '"><i></i><span>' + esc(headLine) + "</span></p>" : "");
    if (!acc || v.phonesOff) h += '<ul class="su-fresh" aria-label="Reports">' + (acc ? "" : '<li class="f-' + v.farm.state + '"><i></i>' + esc(fw) + (state.farmStale && state.farmAsOf ? " · last answer " + esc(fTime(state.farmAsOf)) : "") + "</li>");
    if (v.phones.length && (!acc || v.phonesOff)) h += '<li class="f-' + (v.phonesOff ? "stale" : "fresh") + '"><button type="button" data-sugo="phones"><i></i>' + on + " of " + v.phones.length + (v.phones.length === 1 ? " phone" : " phones") + " online ›</button></li>";
    if (v.mac && !acc) h += '<li class="f-' + v.mac.state + '"><i></i>' + esc({ fresh: "YouTube publisher reporting", stale: "YouTube publisher silent for " + v.mac.age, never: "No report from the YouTube publisher yet" }[v.mac.state]) + "</li>";
    if (!acc || v.phonesOff) h += "</ul>";
    h += suGroup("Failed", v.failed, { tone: "bad", tab: "failed", note: "The phone reported these as failed. Look at the profile before any retry.", sub: function (x) { return x.note; } });
    h += suGroup("To verify", v.verify, { tone: "warn", tab: "failed", note: "The phone could not confirm these. They may be live: check the profile.", sub: function (x) { return x.note; } });
    h += suGroup("Unconfirmed", v.unconfirmed, { tone: "warn", note: "Past their time with no farm report since. Not failed: unknown until the farm reports." });
    h += suGroup("Late", v.late, { tone: "warn", note: "Past their time and the phone has not started them." });
    // A profile signal belongs to the individual Calendar entry. A reported post alone needs no action.
    h += suGroup("Running now", v.running, {});
    if (!acc) {
      h += suGroup("Next posts", v.next, { sub: function (x) { return x.caption === "needed" ? "Caption still being written" : ""; } });
      if (!v.next.length) h += '<p class="dmeta">No post is booked.</p>';
      else if (v.more) h += '<p class="dmeta">+' + v.more + " more booked</p>";
    }
    return h + (acc ? "" : '<div class="edacts su-links"><button type="button" class="fm-text" data-sugo="sched">Open the calendar ›</button></div>') + "</section>";
  }
  function nowHtml(place) { return '<div data-su-now="' + place + '">' + nowInner(place) + "</div>"; }
  function nowPatch() {
    if (!document.querySelectorAll) return;
    [].forEach.call(document.querySelectorAll("[data-su-now]"), function (el) {
      var html = nowInner(el.getAttribute("data-su-now")), a = document.activeElement, was = a && el.contains && el.contains(a) ? a : null;
      if (el.innerHTML === html) return;
      var key = was ? ["data-sugo", "data-suday", "data-suacc", "data-sutab"].map(function (k) { return was.hasAttribute(k) ? "[" + k + '="' + CSS.escape(was.getAttribute(k)) + '"]' : ""; }).join("") : "";
      el.innerHTML = html;
      if (key) { var next = el.querySelector(key) || el.querySelector("button"); if (next) next.focus({ preventScroll: true }); }
    });
  }
  /* BADSCANDAL Home asks for the farm's answer itself (at most every 3 minutes, and at HQ's own refresh) */
  var suAsked = 0;
  function nowCard(place) {
    if (!inFarm() && Date.now() - suAsked > 180000) { suAsked = Date.now(); loadFarm(); }
    return nowHtml(place || "home");
  }
  var SU_RUN = { warming: "Warm-up", warm: "Warm-up", health: "Health check", profile: "Profile change", follow: "Follow", archive: "Archive", "delete": "Delete", post: "Post", story: "Story", stats: "Reading numbers", verify: "Checking it's live" };
  var SU_RUN_ST = { completed: "done", failed: "failed", partial: "partly done", requested: "asked for", in_progress: "running" };
  function phoneChecks(p, f) {
    var L = SU(), out = {};
    if (!L) return out;
    L.suitePhone(p, f, {}).checks.forEach(function (c) {
      out[c.account] = { state: c.state, text: c.state === "none" ? "None reported yet" : c.state === "stale" ? "Stale: last one " + c.age + " ago" + (c.text ? " · then: " + c.text : "") : c.age + " ago" + (c.text ? " · " + c.text : "") };
    });
    return out;
  }
  function phoneFixHtml(p, f) {
    var L = SU();
    if (!L) return "";
    /* the card's own Wi-Fi line and its log below already say those two */
    var v = L.suitePhone(p, f, { today: fDay(f.now || Date.now()), skip: ["wifi"] }); /* 23 Dec 2026: the log is folded, so an unfixed problem in it is said here */
    /* 15 Dec 2026 (clarity round 2): scan order. Something to fix: it is the first thing, with its steps. Nothing to
       fix: one line. Checks fold away while they are routine and open, marked, when the evidence is stale or missing.
       The "who runs this" sentence is said once for the whole page (phonesListHtml), not on every card. */
    /* 15 Dec 2026 (clarity round 3): green is said only on fresh positive evidence: no fault AND every account's check
       recent and clear. A check that is missing or stale is not "nothing to fix": it is said as not confirmed, without
       a green mark, and each account's row above carries its own check. */
    var h = '<div class="su-fix">', odd = v.checks.filter(function (c) { return c.state !== "ok"; }).length;
    if (!v.causes.length) h += !v.checks.length ? "" : !odd ? '<p class="su-clear"><i aria-hidden="true"></i>Nothing to fix: every account check is recent and clear.</p>'
      : '<p class="su-unsure"><i aria-hidden="true"></i>Waiting for ' + odd + " of " + v.checks.length + (v.checks.length === 1 ? " account check" : " account checks") + ". No fault reported.</p>";
    else h += '<h3 class="fmplh">What to do · ' + v.causes.length + '</h3><ol class="su-causes">' + v.causes.map(function (c) {
      return '<li class="t-' + c.tone + '"><p><b>' + esc(c.what) + "</b></p><ol>" + c.steps.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol><small>" +
        (c.who === "phone" ? "The phone handles this by itself." : "Needs you at the phone.") + "</small>" +
        (c.account ? '<button type="button" class="fm-text" data-fmacc="' + esc(c.account) + '">Open the account ›</button>' : c.key === "runs" && p.udid ? '<button type="button" class="fm-text" data-csphonejump="' + esc(p.udid) + '">Open its schedule ›</button>' : "") + "</li>";
    }).join("") + "</ol>";
    return h + "</div>";
  }
  function phoneHistoryHtml(p, f) {
    var L = SU(), runs = L ? L.suitePhone(p, f, {}).runs : [], log = (p.log || []).length;
    return fold("hist-" + (p.udid || p.name || ""), "su-runs", "History <small>" + runs.length + (runs.length === 1 ? " run" : " recent runs") + " · " + (log ? log + (log === 1 ? " problem" : " problems") : "no problems") + "</small>",
      (runs.length ? '<h3 class="fmplh">Recent runs</h3><ol>' + runs.map(function (r) {
        return "<li><time>" + esc(logWhen(r.at, f)) + "</time><span><b>" + esc(SU_RUN[r.kind] || r.kind) + "</b> " + esc(String(fAcc(r.account)).replace(/ \([^)]*\)$/, "")) + " · " + esc(SU_RUN_ST[r.status] || r.status) + (r.text ? "<small>" + esc(r.text) + "</small>" : "") + "</span></li>";
      }).join("") + "</ol>" : "") + phoneLogHtml(p, f));
  }
  /* the month: open days from today on, and the videos that can move together */
  function suOpenDays(rows, plats, max) {
    var out = [], t = fDay(Date.now());
    if (!plats || !plats.open.length) return out;
    for (var i = 0; i < 28 && out.length < (max || 4); i++) { var dd = dayShift(t, i), gap = calOpenSlots(rows, dd, plats); if (gap.length) out.push({ day: dd, apps: gap }); }
    return out;
  }
  var CAL_BATCH = 6;
  function calBatchItems() {
    var f = state.farm, month = (state.fsDay || fDay(Date.now())).slice(0, 7), seen = {}, out = [];
    if (!f || f.error || !calMay()) return out;
    (f.schedule || []).slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).forEach(function (r) {
      if (!calMovable(r) || seen[r.edit] || rowDay(r).slice(0, 7) !== month) return;
      seen[r.edit] = 1; out.push({ edit: r.edit, title: calTitle(r), from: rowDay(r), day: rowDay(r) });
    });
    return out.slice(0, 12);
  }
  /* pure: the moves in an order the server can apply one after another (a video leaving a day goes before the one arriving on it) */
  function calBatchMoves(items) {
    var left = (items || []).filter(function (x) { return x && x.edit && x.day && x.day !== x.from; }), out = [];
    while (left.length) {
      var i = left.findIndex(function (m) { return !left.some(function (o) { return o !== m && o.from === m.day; }); });
      out.push(left.splice(i < 0 ? 0 : i, 1)[0]);
    }
    return out.map(function (m) { return { edit: m.edit, day: m.day }; });
  }
  function calBatchOpen() {
    var items = calBatchItems();
    if (items.length < 2) return false;
    state.cal = { batch: true, items: items, req: { op: "batch", edit: "", day: "" }, title: "", from: "calendar", pick: {}, plan: null, cands: [], busy: "", err: "", stale: false, back: document.activeElement || null };
    calDraw(); return true;
  }
  function calBatchTopHtml(c, lock) {
    var min = fDay(Date.now()), n = calBatchMoves(c.items).length;
    return '<p class="cal-what">Give two to ' + CAL_BATCH + " videos a new day. The others stay where they are.</p><ul class=\"cal-batch\">" + c.items.map(function (x) {
      var moved = x.day !== x.from;
      return '<li' + (moved ? ' class="on"' : "") + '><label><span><b>' + esc(x.title || x.edit) + "</b><small>Now " + esc(dayWord(x.from)) + '</small></span><input type="date" data-calbday="' + esc(x.edit) + '" min="' + min + '" value="' + esc(x.day) + '" aria-label="New day for ' + esc(x.title || x.edit) + '"' + lock + "></label>" +
        '<button type="button" class="fm-text" data-calbweek="' + esc(x.edit) + '"' + lock + ' aria-label="Move ' + esc(x.title || x.edit) + ' one week later">+1 week</button>' +
        (moved ? '<button type="button" class="fm-text" data-calbkeep="' + esc(x.edit) + '"' + lock + ' aria-label="Keep ' + esc(x.title || x.edit) + ' on its day">Keep</button>' : "") + "</li>";
    }).join("") + "</ul>" + (n < 2 ? '<p class="cal-note">Change the day of at least two videos. For one video, use Move on its own row.</p>' : n > CAL_BATCH ? '<p class="cal-note">' + CAL_BATCH + " videos at most in one go. Keep some on their day.</p>" : "");
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest && ev.target.closest("[data-sugo],[data-surefresh],[data-calbatch],[data-calbweek],[data-calbkeep]");
    if (!t) return;
    if (t.hasAttribute("data-surefresh")) { loadFarm(); return; }
    if (t.hasAttribute("data-calbatch")) { if (inFarm()) calBatchOpen(); return; }
    if (t.hasAttribute("data-calbweek") || t.hasAttribute("data-calbkeep")) {
      var c = state.cal, id = t.getAttribute("data-calbweek") || t.getAttribute("data-calbkeep");
      if (!c || !c.batch || c.busy === "apply") return;
      var it = c.items.filter(function (x) { return x.edit === id; })[0];
      if (!it) return;
      it.day = t.hasAttribute("data-calbkeep") ? it.from : dayShift(it.day || it.from, 7);
      calPlan(); return;
    }
    var area = t.getAttribute("data-sugo"), W = window.HQWorkspace;
    if (!placeOf(area)) return;
    if (area === "sched") {
      var d = t.getAttribute("data-suday"), tab = t.getAttribute("data-sutab");
      clearCalendarScope();
      state.fsAcc = t.getAttribute("data-suacc") || "";
      if (tab) { state.fsView = "list"; state.fsTab = tab; }
      else if (d) { state.fsView = "day"; state.fsDay = d; state.csFocus = ""; }
    }
    state.sub = area;
    if (W && W.select && W.current && W.current() !== "farm") W.select(isAccArea(area) ? "accounts" : "farm");
    setArea(area);
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target, c = state.cal;
    if (!c || !c.batch || !t || !t.hasAttribute || !t.hasAttribute("data-calbday") || c.busy === "apply") return;
    var it = c.items.filter(function (x) { return x.edit === t.getAttribute("data-calbday"); })[0];
    if (it) { it.day = t.value || it.from; calPlan(); }
  });
  document.addEventListener("hq:ops", nowPatch);
  document.addEventListener("hq:refreshed", function () { if (!inFarm() && document.querySelector && document.querySelector("[data-su-now]")) { suAsked = Date.now(); loadFarm(); } });
  /* 8 Dec 2026 (Accounts › Phones): each farm phone (it was "coming soon") and the Mac mini box, open */
  function phonesHtml() {
    var operations = window.HQOperators ? HQOperators.place("phones") : "";
    return '<div class="fmphones">' + operations + farmAreaHtml() +
      '<section class="fmdl fmmc" id="fmMc" aria-label="Mac mini"><details class="fold fmmcfold"' + (state.mcOpen ? " open" : "") + '><summary>Mac mini<span class="fmdlcount" id="fmMcCount">' + esc(mcCountWords()) + '</span></summary><div id="fmMcBody">' + mcHtml(state.mc) + "</div></details></section></div>";
  }
  function mainHtml() {
    var s = state.sub;
    if (s === "home") return homeHtml(); /* Accounts v2 */
    if (s === "phones") return phonesHtml();
    return farmAreaHtml(); /* 8 Dec 2026: the iPhone farm (Accounts and Schedule) */
  }
  function drawMain() {
    var m = $("edMain");
    if (!m) return;
    var cq = ccHold();
    replaceHere(m, mainHtml());
    ccBack(cq);
    if (state.sub === "home") { var W = window.HQWorkspace; if (W && W.redraw) W.redraw(); }
  }
  var PLATS = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["youtube", "YouTube"]]; /* 7 Dec 2026 (Accounts): + YouTube */
  function dayShift(day, n) { var d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayWord(day) { var d = new Date(day + "T12:00:00Z"); return isNaN(d.getTime()) ? day : DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]; }

  /* ---------- Set up (5 Dec 2026): styles and pages ---------- */
  function loadSetup() {
    once("setup").then(function (res) {
      if (res && res.s === 200 && res.j && Array.isArray(res.j.pages)) state.setup = res.j; /* 7 Dec 2026: pages (presets are gone from HQ) */
      else if (!state.setup || state.setup.error) state.setup = { error: (res && res.j && res.j.error) || "Couldn't read the accounts." };
      /* a form being typed in is never drawn again under the thumb */
      if (state.sub === "farm" && !acTyping()) farmPatch();
      else navBadges();

    }, function () { if (!state.setup) { state.setup = { error: "No connection. Try again in a moment." }; if (state.sub === "farm") farmPatch(); } });
  }
  /* 8 Dec 2026 (Accounts v3): the group form, the Pages list and their cards are gone (an account is added and changed
     in Accounts; netlify/lib/accounts.mjs keeps the stored record). What is left here is shared by the account page. */
  function normH(h) { return String(h == null ? "" : h).replace(/^@+/, "").trim().toLowerCase(); }
  function wsData() { var W = window.HQWorkspace; var d = W && W.data ? W.data() : null; return d && d.workspace === "farm" ? d : null; }
  function plural(n, one, many) { return fmtN(n) + " " + (Number(n) === 1 ? one : many); }
  function fmtN(n) { var x = Number(n) || 0; try { return x.toLocaleString("en-GB"); } catch (e) { return String(x); } }
  /* "2026-11-01" -> "1 Nov" (the year only when it isn't this one) */
  function shortDay(day) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day || ""));
    if (!m) return String(day || "");
    return Number(m[3]) + " " + MONTHS[Number(m[2]) - 1] + (Number(m[1]) !== new Date().getFullYear() ? " " + m[1] : "");
  }
  /* 8 Dec 2026 (the bots' round 2): per account its day (GET setup's uploads, uploads.mjs accountStatus): one line
     ("Today 3/4 up (2 scheduled, 1 live), next slot 17:00. Tomorrow 0/4.", tapping it lists the slots and links), the
     approved count against what is needed through tomorrow, posted vs seen live, the bot's issues with Mark fixed, and
     when the bot last checked it. Green 4/4, amber while slots are open and edits wait, red when nothing is approved. */
  var SLOT_WORD = { open: "open", reserved: "reserved", scheduled: "scheduled", live: "live" };
  function upLines(p, only) {
    var U = state.setup && state.setup.uploads, all = U && U.pages && U.pages[p.id];
    if (!all) return "";
    var h = "";
    PLATS.forEach(function (x) {
      var st = all[x[0]];
      if (!st || (only && x[0] !== only)) return;
      var tone = { ok: "s-ok", warn: "s-warn", bad: "s-bad", neu: "s-neu" }[st.tone] || "s-neu", line = esc(x[1]) + ": " + esc(statusWords(st.text));
      var slots = [].concat(st.today && st.today.slots ? st.today.slots.map(function (o) { return ["Today", o]; }) : [], st.tomorrow && st.tomorrow.slots ? st.tomorrow.slots.map(function (o) { return ["Tomorrow", o]; }) : []);
      h += slots.length ? '<details class="fold fmup"><summary><i class="fmhd ' + tone + '" aria-hidden="true"></i>' + line + "</summary><ul class=\"edrows\">" + slots.map(function (q) {
        var o = q[1];
        return "<li><span>" + q[0] + " " + esc(o.time) + "</span><b>" + (o.url && /^https:\/\//.test(o.url) ? '<a href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(SLOT_WORD[o.state] || o.state) + "</a>" : esc(SLOT_WORD[o.state] || o.state)) +
          (o.link === "not_found" ? " · link didn't open" : "") + (o.originalSound ? " · original sound" : "") + "</b></li>";
      }).join("") + "</ul></details>" : '<p class="dmeta fmup"><i class="fmhd ' + tone + '" aria-hidden="true"></i>' + line + "</p>";
      if (st.unseen) h += '<p class="dmeta s-warn">' + esc(x[1]) + ": " + esc(plural(st.posted, "post", "posts")) + " logged today, " + esc(st.seen_live) + " seen live</p>";
      (st.issues || []).forEach(function (i) {
        h += '<div class="fmissue t-' + esc(i.tone) + '"><p><b>' + esc(x[1]) + ": " + esc(statusWords(i.label,"Posting issue")) + "</b>" + (i.times > 1 ? " · " + esc(i.times) + " times" : "") + "</p><p class=\"edsmall\">" + esc(statusWords(i.note)) +
          (i.tone === "bad" ? " Uploads here are paused." : " Clears after the next good upload.") + "</p><div class=\"edacts\">" +
          (i.shot ? '<a class="copybtn" href="/api/edits/issues/' + esc(i.id) + '/shot" target="_blank" rel="noopener">Screenshot</a>' : "") +
          '<button type="button" class="copybtn" data-issuefix="' + esc(i.id) + '">Mark fixed</button></div>' + (state.issueErr && state.issueErr.id === i.id ? '<p class="ferr">' + esc(state.issueErr.text) + "</p>" : "") + "</div>";
      });
    });
    return h;
  }
  function fixIssue(id) {
    state.issueErr = null;
    post("issues/fix", { id: id }).then(function (res) {
      if (res && res.s === 200) { state.setup = null; loadSetup(); return; }
      state.issueErr = { id: id, text: (res && res.j && res.j.error) || "Couldn't mark it fixed. Try again." }; farmPatch();
    }, function () { state.issueErr = { id: id, text: "No connection. Try again." }; farmPatch(); });
  }
  /* ---- Accounts v3 (8 Dec 2026): what only the old Groups view held, on the account's own page ----
     Recorded by hand: the account's health (active, paused, restricted, banned: a person sets it when the app says so),
     the posts recorded by hand (the desk's rows, joined by app + handle) and + Record a post. An account HQ only keeps
     numbers for has its details here too (niche, songs, who runs it), Stop tracking, and "Give it videos from HQ". */
  var HEALTH = ["active", "paused", "restricted", "banned"];
  function deskPosts(r) { var d = wsData(); return r && r.desk && d ? (d.posts || []).filter(function (q) { return q.accountId === r.desk.id; }) : []; }
  function deskTotals(r) {
    var d = wsData(), per = d && d.rollups && d.rollups.perAccount, x = r && r.desk && per ? per[r.desk.id] : null, ps = deskPosts(r);
    return x ? { posts: Number(x.posts) || 0, views: Number(x.views) || 0 } : { posts: ps.length, views: ps.reduce(function (n, q) { return n + (Number(q.views) || 0); }, 0) };
  }
  function accRecordsHtml(r) {
    var d = r.desk, ps = deskPosts(r).slice(0, 5), t = deskTotals(r), id = esc(r.id);
    var h = '<section class="wscard acrec" id="acRec"><h2 class="t-lbl">Recorded by hand</h2>';
    h += '<label class="fmhealth">Health<select data-achealth="' + id + '"' + (state.fBusy === "achealth" ? " disabled" : "") + ">" + HEALTH.map(function (x) { return "<option" + ((d ? d.status || "active" : "active") === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>";
    h += '<p class="dmeta edsmall">Set it when the app says so. Restricted or banned turns the account red and puts it on Home.</p>';
    h += '<p class="fmfldl">Posts recorded by hand' + (t.posts ? " · " + esc(plural(t.posts, "post", "posts")) + " · " + esc(plural(t.views, "view", "views")) : "") + "</p>";
    h += ps.length ? '<ul class="edrows">' + ps.map(function (q) {
      return "<li><span>" + esc(shortDay(q.date)) + (q.song ? " · " + esc(q.song) : "") + (q.contentType ? " · " + esc(q.contentType) : "") + (q.link && /^https:\/\//.test(q.link) ? ' · <a class="fm-text" href="' + esc(q.link) + '" target="_blank" rel="noopener">Open ↗</a>' : "") + "</span><b>" + (q.views == null ? "views not read" : esc(plural(q.views, "view", "views"))) + "</b></li>";
    }).join("") + "</ul>" : '<p class="dnone">None recorded by hand yet.' + (r.tracked ? "" : " The videos HQ sent it are under Activity.") + "</p>";
    h += state.rp && state.rp.id === r.id ? recPostFormHtml(r) : '<button type="button" class="fm-text" data-acrecpost="' + id + '">+ Record a post</button>';
    if (state.fErr && state.fErr.id === "acrec") h += '<p class="ednote edwarn" role="alert">' + esc(state.fErr.text) + "</p>";
    return h + "</section>";
  }
  function recPostFormHtml(r) {
    var rp = state.rp, v = rp.vals || {}, songs = ((state.overview && state.overview.songs) || []).map(function (x) { return x.title; });
    var f = function (label, name, type, ph, num) { return '<label class="fmfld">' + esc(label) + '<input name="' + name + '" type="' + (type || "text") + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ' value="' + esc(v[name] != null ? v[name] : name === "date" ? localDay() : "") + '"' + (num ? ' inputmode="numeric"' : "") + "></label>"; };
    return '<form class="acrecform" data-acrecform="' + esc(r.id) + '" novalidate aria-label="Record a post"><p class="fmfldl">Record a post on @' + esc(r.handle) + " (" + esc(r.app) + ")</p>" +
      f("Date", "date", "date") + '<label class="fmfld">Song<input name="song" list="acRecSongs" placeholder="which of our songs" value="' + esc(v.song || "") + '"></label><datalist id="acRecSongs">' + songs.map(function (t) { return '<option value="' + esc(t) + '">'; }).join("") + "</datalist>" +
      f("Kind of post", "contentType", "text", "clip, photo, duet") + '<div class="fmgrid2">' + f("Views", "views", "text", "", 1) + f("Likes", "likes", "text", "", 1) + f("Shares", "shares", "text", "", 1) + f("Saves", "saves", "text", "", 1) + f("Follows", "follows", "text", "", 1) + "</div>" +
      f("Link", "link", "url", "https://") + (rp.err ? '<p class="ednote edwarn" role="alert">' + esc(rp.err) + "</p>" : "") +
      '<div class="edacts"><button type="submit" class="edok"' + (rp.busy ? " disabled" : "") + ">" + (rp.busy ? "Saving…" : "Save post") + '</button><button type="button" class="copybtn" data-acrecx="1">Cancel</button></div></form>';
  }
  function accTrackedHtml(r) {
    var d = r.desk || {}, af = state.af && state.af.id === r.id ? state.af : { niche: d.niche || "", songs: (d.songs || []).join(", "), owner: displayOwner(d.owner) }, id = esc(r.id);
    var h = '<form class="wscard actrack" data-actrackform="' + id + '" novalidate aria-label="Tracked by hand"><h2 class="t-lbl">Tracked by hand</h2><p>HQ keeps its numbers and its health. It gets no videos from HQ.</p>' +
      '<label class="fmfld">What it posts <small class="dmeta">in a few words</small><input type="text" data-actr="niche" maxlength="80" value="' + esc(af.niche) + '"></label>' +
      '<label class="fmfld">Our songs it uses <small class="dmeta">separated by commas</small><input type="text" data-actr="songs" maxlength="200" value="' + esc(af.songs) + '"></label>' +
      '<label class="fmfld">Run by<input type="text" data-actr="owner" list="acRunByList2" maxlength="40" autocomplete="off" value="' + esc(af.owner) + '"></label><datalist id="acRunByList2">' + teamNames("").map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + "</datalist>";
    if (state.fErr && state.fErr.id === "actrack") h += '<p class="ednote edwarn" role="alert">' + esc(state.fErr.text) + "</p>";
    h += '<div class="edacts"><button type="submit" class="edok"' + (state.fBusy === "actrack" ? " disabled" : "") + '>Save</button><button type="button" class="copybtn" data-acgive="' + id + '">Give it videos from HQ</button></div>';
    h += state.acRm === r.id ? '<p class="edq">Stop tracking @' + esc(r.handle) + '? Its recorded posts stay; it leaves the list and the numbers.</p><div class="edacts"><button type="button" class="edno" data-actrackrmyes="' + id + '">Stop tracking</button><button type="button" class="copybtn" data-acrmno="1">Keep it</button></div>'
      : '<button type="button" class="fm-text fm-dangertext" data-acrm="' + id + '">Stop tracking this account</button>';
    return h + "</form>";
  }
  /* the device's own day (toISOString is the UTC day: tomorrow, late in the evening in Brazil) */
  function localDay() { var d = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); }
  /* Run by: a picker of the people who run pages (HQ's posters), keeping a name already saved that isn't one of them */
  /* 6 Dec 2026 (Pages fix round, persona): ONE list of who runs pages: HQ's posters, everyone a page is run by and every
     tracked account's owner. Team shows it and Run by offers it. */
  function teamNames(cur) {
    var su = state.setup || {}, d = wsData(), names = [];
    var add = function (n) { n = displayOwner(n); if (n && names.indexOf(n) < 0) names.push(n); };
    (su.posters || []).forEach(add);
    (su.pages || []).filter(function (p) { return !p.retired; }).forEach(function (p) { add(p.runBy); });
    (d ? d.accounts || [] : []).filter(function (a) { return !a.retired; }).forEach(function (a) { add(a.owner); });
    add(cur);
    return names;
  }
  /* Accounts v3: the foot of Home holds what the old Groups view kept at its end: the numbers recorded by hand, who
     runs the accounts, How it's learning, your login and Start over. It is drawn once (the live part above it is
     redrawn as answers land), so a fold stays open and the START OVER box keeps what was typed. */
  function homeMoreHtml() {
    return '<div class="hmmore" id="fmHomeMore"><section class="wscard hmnums" id="fmNumbers"><h2 class="t-lbl">Numbers kept by hand</h2><div id="fmFarmNums">' + numbersHtml() + "</div></section>" +
      '<section class="fmsec" id="fmTeam"><div id="fmFarmTeam">' + teamHtml() + "</div></section>" +
      '<section class="fmsec" id="fmLearnSec"><div id="edLearn">' + learnHtml() + "</div></section>" +
      accountHtml() + '<div id="fmStartOver">' + startOverHtml() + "</div>" +
      '<p class="fmfoot">These accounts are kept separate from the official BADSCANDAL accounts and ad accounts.</p></div>';
  }
  function numbersHtml() {
    var d = wsData(), W = window.HQWorkspace;
    var notice = W && W.unavailable && W.unavailable() ? '<p class="ednote" role="status">Couldn’t refresh account history. ' +
      (d ? "Showing the last report. " : "") + '<button type="button" class="fm-text" data-retry-history>Try again</button></p>' : "";
    if (!d) return notice || '<p class="ednote">Loading…</p>';
    var nm = d.numbers || {}, roll = d.rollups || {};
    var songs = (roll.viewsPerSong || []).map(function (x) { return "<li><span>" + esc(x.song) + "</span><b>" + esc(plural(x.views, "view", "views")) + "</b></li>"; }).join("");
    return notice + '<p class="fmbig">' + esc(plural(allRows().length, "account", "accounts")) + " · " + esc(plural(nm.posts, "post", "posts")) + " recorded · " + esc(plural(nm.views, "view", "views")) + "</p>" +
      '<p class="dmeta">Posts recorded by hand. Record one on an account\'s page (tap it in Accounts, then Overview). What the phones posted is counted on Home and on each account.</p>' +
      (songs ? '<details class="fold"><summary>Views per song</summary><ul class="edrows">' + songs + "</ul></details>" : "") + tapsHtml();
  }
  /* Spotify taps per account, from each account's bio link (a link that names an account HQ doesn't list says so) */
  function tapsHtml() {
    var sc = state.scores;
    if (!sc || sc.error || !Array.isArray(sc.pages)) return "";
    var known = allRows().map(function (r) { return normH(r.handle); });
    ((state.setup && state.setup.pages) || []).filter(function (p) { return !p.retired; }).forEach(function (p) { known.push(normH(p.name)); });
    var rows = sc.pages.map(function (p) { var on = known.indexOf(normH(p.page)) >= 0; return "<li><span>" + esc(p.page) + (on ? "" : ' <small class="dmeta">not in Accounts</small>') + "</span><b>" + esc(plural(p.taps, "tap", "taps")) + "</b><i>" + esc(plural(p.visits, "visit", "visits")) + "</i></li>"; }).join("");
    return '<details class="fold"><summary>Spotify taps per account</summary>' + (rows ? '<ul class="edrows">' + rows + '</ul><p class="dmeta">Last 30 days, people only, from each account\'s bio link.</p>'
      : '<p class="dnone">No taps from these accounts yet. Each account\'s bio link is badscandal.com/&lt;song&gt;?utm_source=edits&amp;utm_content=&lt;account&gt;.</p>') + "</details>";
  }
  function teamHtml() {
    var names = teamNames(""), rows = allRows();
    if (!names.length) return "";
    return '<details class="fold"><summary>Account owners · ' + names.length + '</summary><ul class="edrows">' +
      names.map(function(n){
        var k=rows.filter(function(r){return r.runBy===n;}).length;
        return '<li><b>'+esc(n)+'</b><i>'+esc(plural(k,"account","accounts"))+'</i></li>';
      }).join("") + '</ul></details>';
  }
  /* the workspace answer landed (js/hq-workspaces.js): the badges, the account list or page, and Home's numbers follow */
  function pagesPatch() {
    navBadges();
    if (state.sub === "farm" && !acTyping()) { var fb = $("fmFarmBody"); if (fb) replaceHere(fb, farmBodyHtml()); }
    var hd = $("fmAccHead"); if (hd && state.sub === "farm") hd.textContent = accHead();
    if (state.sub !== "home") return;
    var nn = $("fmFarmNums"); if (nn) nn.innerHTML = numbersHtml();
    var tm = $("fmFarmTeam"); if (tm) tm.innerHTML = teamHtml();
  }
  /* desk writes for the recorded accounts (POST /api/staff/workspace); the answer is read again after */
  function deskAct(body) {
    if (sample()) return Promise.resolve({ s: 0, j: { error: "Sample: nothing is saved." } });
    var b = { workspace: "farm" }; Object.keys(body).forEach(function (k) { b[k] = body[k]; });
    var send = window.HQ && window.HQ.postJSON ? window.HQ.postJSON("/api/staff/workspace", b) : Promise.resolve({ s: 0, j: {} });
    return send.then(function (res) {
      if (res && res.s === 200 && res.j && !res.j.error) { var W = window.HQWorkspace; if (W && W.reload) W.reload(); }
      return res;
    }, function () { return { s: 0, j: { error: "No connection. Nothing changed." } }; });
  }

  /* 6 Dec 2026 (Social Farm UI overhaul): the header's Sources button (where "Logged in as" and Log out live) is hidden in
     the Farm, so who is logged in, People (admins) and Log out are here. The buttons press the header's own. */
  function me() { return (window.HQ && window.HQ.me) || null; }
  function accountHtml() {
    var m = me(), who = (m && m.name) || poster();
    return '<section class="fmaccount" id="fmAccount" aria-label="Your login"><p class="fmwho">' + (who ? "Logged in as <b>" + esc(who) + "</b>" : "Logged in") + "</p>" +
      '<div class="fmacts">' + (m && m.role === "admin" ? '<button type="button" class="copybtn" data-fmpeople="1">Who can log in to HQ</button>' : "") + '<button type="button" class="copybtn" data-fmlogout="1">Log out</button></div></section>';
  }
  /* 7 Dec 2026 (Start over; Luke: "i wanna start over once the new dashboard is built with the new edit ui"): Luke's own
     login only (me.owner; the server checks again). A closed fold at the very end of Pages, plain words, and the delete
     button stays off until START OVER is typed. It deletes what is WAITING in HQ (Ready, Waiting, the Review list), never
     what was posted, the pages, the decisions or Drive (netlify/lib/posts.mjs startOver). */
  var SO_WORDS = "START OVER";
  function soTyped(v) { return String(v || "").replace(/\s+/g, " ").trim().toUpperCase() === SO_WORDS; }
  function startOverHtml() {
    var m = me();
    if (!m || !m.owner) return "";
    var so = state.so || {}, ok = soTyped(so.typed);
    return '<details class="fold fmso"' + (so.open ? " open" : "") + '><summary>Start over</summary><div class="fmsobody">' +
      "<p>Deletes every video still waiting in HQ: everything in <b>Ready</b> (what New post chooses from) and everything booked but not yet out. " +
      "What was already posted, your accounts, the history of what you approved, and Google Drive stay as they are.</p>" +
      '<p class="fm-dangertext">This can\'t be undone.</p>' +
      '<label class="fmsolbl" for="fmSoIn">Type ' + SO_WORDS + " to confirm</label>" +
      '<input id="fmSoIn" class="fmsoin" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' + SO_WORDS + '" value="' + esc(so.typed || "") + '"' + (so.busy ? " disabled" : "") + ">" +
      '<button type="button" class="fm-danger" data-soyes="1"' + (ok && !so.busy ? "" : " disabled") + ">" + (so.busy ? "Deleting…" : "Delete everything waiting") + "</button>" +
      (so.msg ? '<p class="fmsomsg" role="status">' + esc(so.msg) + "</p>" : "") +
      (so.err ? '<p class="fmsomsg fm-dangertext" role="alert">' + esc(so.err) + "</p>" : "") +
      "</div></details>";
  }
  function startOverRedraw() { var el = $("fmStartOver"); if (el) el.innerHTML = startOverHtml(); }
  function startOver() {
    var so = state.so || (state.so = {});
    if (so.busy || !soTyped(so.typed)) return;
    so.busy = true; so.err = ""; so.msg = ""; startOverRedraw();
    post("posts/startover", { confirm: SO_WORDS }).then(function (res) {
      var j = (res && res.j) || {};
      so.busy = false;
      if (res && res.s === 200 && j.ok) {
        var n = Number(j.removed) || 0;
        so.typed = ""; so.msg = n ? "Done: " + n + (n === 1 ? " edit" : " edits") + " deleted. HQ is clean." : "Nothing was waiting: HQ is already clean.";
        state.posts = null;
        asking["posts"] = null;
        loadPosts(); loadTracking();
        once("overview").then(function (r2) { if (r2 && r2.s === 200 && r2.j && !r2.j.error) state.overview = r2.j; }, function () {});
      } else so.err = j.error || "That didn't work. Nothing was deleted.";
      startOverRedraw();
    }, function () { so.busy = false; so.err = "No connection. Nothing was deleted."; startOverRedraw(); });
  }
  function askMe() {
    if (me() || state.meAsked || !(window.HQ && window.HQ.getJSON)) return;
    state.meAsked = true;
    window.HQ.getJSON("/api/admin/session").then(function (r) {
      if (r && r.s === 200 && r.j && r.j.me && window.HQ) { window.HQ.me = r.j.me; var a = $("fmAccount"); if (a) a.outerHTML = accountHtml(); startOverRedraw(); }
    }, function () {});
  }

  /* a redraw, or leaving the Farm, stops any preview playing in it */
  function stopVideos() {
    [].forEach.call(document.querySelectorAll("#editsBody video"), function (v) { try { v.pause(); } catch (e) {} });
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (ev) {
    var notice=ev.target.closest && ev.target.closest("#editsBody [data-needs-clear],#editsBody [data-needs-restore]");
    if(notice && notice.hasAttribute && (notice.hasAttribute("data-needs-clear")||notice.hasAttribute("data-needs-restore"))){changeNeeds(notice);return;}
    var draftButton=ev.target.closest && ev.target.closest("[data-libcaption] [data-draft]");
    if(draftButton && draftButton.getAttribute && draftButton.hasAttribute && draftButton.hasAttribute("data-draft")){
      draftAct(draftButton.getAttribute("data-video"),draftButton.getAttribute("data-draft"));return;
    }
    var t = ev.target.closest && ev.target.closest("[data-farea],[data-hmset],[data-needsall],[data-fmlogout],[data-fmpeople],[data-soyes],[data-issuefix],[data-retry-history]");
    if (!t) return;
    /* the Farm's bar (outside #editsBody), a tile or a link to an area */
    if (t.hasAttribute("data-farea")) {
      if (!inFarm()) return;
      tap();
      var area = t.getAttribute("data-farea");
      var repeat = state.sub === area && t.closest("#farmNav") && phoneLayout();
      if (area === "farm" && !t.hasAttribute("data-fmacc")) {
        state.facc = ""; state.faccData = null; state.fPanel = "";
        state.fview = t.getAttribute("data-acview") || ""; state.rp = null; state.af = null;
      }
      setArea(area);
      if (repeat) window.scrollTo({top:0, behavior:"instant"});
      return;
    }
    if (t.hasAttribute("data-needsall") && t.closest("#editsBody")) {
      state.needsAll = !state.needsAll; navBadges();
      var nb = document.querySelector("[data-needsall]"); if (nb && nb.focus) nb.focus({ preventScroll: true });
      return;
    }
    if (t.hasAttribute("data-hmset") && t.closest("#editsBody")) {
      state.homeSet = !!t.getAttribute("data-hmset"); drawMain();
      try { window.scrollTo(0, 0); } catch (e) {}
      var hf = state.homeSet ? $("hmSetHead") : document.querySelector("[data-hmset]"); if (hf && hf.focus) hf.focus({ preventScroll: true });
      return;
    }
    if (t.hasAttribute("data-retry-history")) { window.HQWorkspace.reload(); return; }
    if (t.hasAttribute("data-fmlogout") && t.closest("#farmNav")) { var lo0 = $("logout"); if (lo0) lo0.click(); return; }
    if (!t.closest("#editsBody")) return;
    if (t.hasAttribute("data-fmlogout")) { var lo = $("logout"); if (lo) lo.click(); return; }
    if (t.hasAttribute("data-fmpeople")) { var pb = $("peopleBtn"); if (pb) pb.click(); return; }
    if (t.hasAttribute("data-soyes")) { startOver(); return; }
    if (t.hasAttribute("data-issuefix")) { fixIssue(t.getAttribute("data-issuefix")); return; }
  });
  /* a folded part stays as Luke left it when the page is drawn again */
  document.addEventListener("toggle", function (ev) { var d = ev.target; if (d && d.id === "fmLearn") state.learnOpen = !!d.open; if (d && d.getAttribute && d.getAttribute("data-fold")) (state.folds || (state.folds = {}))[d.getAttribute("data-fold")] = !!d.open; if (d && d.classList && d.classList.contains("fmso")) (state.so || (state.so = {})).open = !!d.open; }, true);
  /* typing in Set up's forms is kept as it goes (never drawn again under the thumb); the save button follows the name */
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if(t && t.hasAttribute && t.hasAttribute("data-draft-input")){
      var form=draftForms[t.getAttribute("data-draft-input")];
      if(form){form.value=t.value;var label=t.closest(".libcaption").querySelector("[data-draft-count]");if(label)label.textContent=t.value.length+" / 2200";}
      return;
    }
    /* 7 Dec 2026 (Start over): the delete button turns on only once START OVER is typed (not drawn again under the thumb) */
    if (t && t.id === "fmSoIn") { (state.so || (state.so = {})).typed = t.value; var sb = document.querySelector("[data-soyes]"); if (sb) sb.disabled = !soTyped(t.value); return; }
  });
  /* New post's file picker (the composer draws it) */
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if(t && t.hasAttribute && t.hasAttribute("data-upfile")){
      if(t.files && t.files[0] && state.up && !state.up.busy && composer){selectUploadFile(t.files[0]);state.up.err="";upRedraw();}
    }
  });
  document.addEventListener("hq:ws", applyTab);
  function editorKey(){
    var u=me();
    return u && JSON.stringify([u.id,u.name,u.owner,u.role,u.scheduleOwn]);
  }
  var lastEditor=editorKey();
  document.addEventListener("hq:me", function () {
    var next=editorKey();
    if(lastEditor && lastEditor!==next){
      forgetDrafts();
      if(next && inFarm()){ loadPosts(); loadFarm(true); }
    }
    lastEditor=next;
    ((state.posts && state.posts.items)||[]).forEach(function(it){if(it.draft && !draftForms[it.id] && !draftBusy[it.id])draftPatch(it);});
    var a = $("fmAccount"); if (a) a.outerHTML = accountHtml(); startOverRedraw();
  });
  var awaitingLogin = false;
  function forgetDrafts() {
    accountOrigin = null;
    if(nowTimer){clearInterval(nowTimer);nowTimer=null;}
    uploadSession++;postRead++;asking.posts=null;state.posts=null;
    if(state.fMsg?.autoBatch)state.fMsg=null;
    asking["posts/auto-plan"]=null;nextAutomaticRead=0;
    asking["farm/overview"]=latestOverview=null;
    // A previous editor's upload permission does not apply to a new session.
    if (state.farm && state.farm.canScheduleOwn) state.farm = Object.assign({}, state.farm, { canScheduleOwn:false });
    if(window.HQCalendar){window.HQCalendar.reset();window.HQCalendar.counts(null);}
    selectUploadFile(null);state.up=null;
    if(composer){composerClose();if(state.cal && state.cal.from==="composer"){calSeq++;state.cal=null;calDraw();}}
    needsCache=Object.create(null);lastNeeds=Object.create(null);
    draftForms=Object.create(null);draftBusy=Object.create(null);draftErrors=Object.create(null);
    draftPoll=Object.create(null);draftEpoch++;
  }
  document.addEventListener("hq:logout",forgetDrafts);
  document.addEventListener("hq:login", function () { forgetDrafts();awaitingLogin = true; });
  document.addEventListener("hq:refreshed", function (ev) {
    if (!inFarm()) return;
    if (awaitingLogin && ev && ev.detail && ev.detail.loggedIn) {
      awaitingLogin = false;
      load();
    } else loadSub();
  });

  /* the area is remembered; an old tab opens its new place in Farm, nothing saved (or something unknown) opens Home */
  try {
    var s = localStorage.getItem(SUB_KEY), pl = placeOf(s);
    /* 26 Dec 2026: Content is gone, so the place Farm last had open (ACC_KEY) is the one to reopen */
    if (localStorage.getItem(TAB_KEY) === "farm" || !pl || !isAccArea(placeOf0(s) ? placeOf0(s)[0] : "")) { var acc0 = placeOf(localStorage.getItem(ACC_KEY)); pl = acc0 && isAccArea(acc0[0]) ? acc0 : ["home", ""]; s = ""; }
    state.sub = pl[0];
  } catch (e) {}
  /* 6 Dec 2026 (Social Farm UI overhaul): a Needs you line opens the screen that fixes it */
  function go(sub, preset, to) {
    var pl = placeOf(sub) || ["home", ""];
    setArea(pl[0], pl[1], to);
  }
  /* ---------- Accounts v2: the person's taps (add, change, remove an account; the list's filter; an account's tabs) ---------- */
  function acSend(path, body, busyId, okText, then) {
    if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
    state.fBusy = busyId; state.fErr = null; state.fMsg = null; farmPatch();
    var bad = function (text) { state.fBusy = ""; if (busyId === "acset" || busyId === "acrm") state.fErr = { id: busyId, text: text }; else state.fMsg = { ok: false, text: text }; farmPatch(); };
    post(path, body).then(function (res) {
      if (!(res && res.s === 200 && res.j && res.j.ok)) { bad((res && res.j && res.j.error) || "Couldn't save that. Try again."); return; }
      state.fBusy = ""; state.acSet = null; state.acRm = ""; state.fMsg = { ok: true, text: okText };
      if (then) then(res.j);
      farmPatch(); loadSetup(); loadFarm(); if (state.facc) loadFacc(state.facc);
    }, function () { bad("No connection. Try again."); });
  }
  function readSetForm(form) {
    var q = function (sel) { return form.querySelector(sel); }, posts = [];
    [].forEach.call(form.querySelectorAll("[data-acsetpost]"), function (c) { if (c.checked) posts.push(c.getAttribute("data-acsetpost")); });
    var none = q("[data-acsetnone]"), isNone = !!(none && none.checked);
    if (isNone) posts = [];
    var same = q('[data-acset="sameAs"]'), per = null, nr = q('[data-acset="notReady"]'); /* 8 Dec 2026: no Videos a day box */
    var rb = q('[data-acset="runBy"]');
    return { id: form.getAttribute("data-acsetform"), posts: posts, none: isNone, sameAs: same ? same.value : "", perDay: per ? Number(per.value) : null, notReady: nr ? !!nr.checked : null, runBy: rb ? String(rb.value || "").replace(/\s+/g, " ").trim() : undefined };   /* no box (8 Dec 2026): left out, the saved name stays */
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-ytphone],[data-aclock],[data-aclockno],[data-acaddopen],[data-acaddnew],[data-acaddfor],[data-acaddone],[data-acaddx],[data-acaddpl],[data-alpl],[data-actab],[data-acpost],[data-acfarm],[data-acrm],[data-acrmyes],[data-acrmno],[data-hmtab],[data-hmactab],[data-acview],[data-acrecpost],[data-acrecx],[data-acgive],[data-actrackrmyes],[data-actf]");
    if (!t || !inFarm()) return;
    var g = function (k) { return t.getAttribute(k); };
    if (t.hasAttribute("data-ytphone")) {
      var yr = accRow(state.facc), yon = g("data-ytphone") === "on";
      if (!yr || !yr.page || state.fBusy) return;
      var yb = { page: yr.page.id, phone: yon ? String(($("ytpPhone") || {}).value || "") : "" };
      if (yon) {
        yb.handle = normH(($("ytpHandle") || {}).value || "");
        if (!yb.handle || !yb.phone) { state.fMsg = { ok: false, text: yb.handle ? "Choose the iPhone." : "Type the channel's @handle." }; farmPatch(); return; }
      }
      acSend("accounts/youtube-phone", yb, "ytphone", yon ? "✓ @" + yb.handle + " is on the iPhone farm: it warms up for 7 days, then the phone posts its Shorts, the ones that waited too." : "✓ Off the farm: this niche's Shorts hold until it is on a phone again.", function () {
        state.ytp = null; state.facc = ""; state.faccData = null; state.acTab = "overview"; loadPosts();
      });
      return;
    }
    /* Home's lines land on the right tab (the area or the account was opened by the handlers above) */
    if (t.hasAttribute("data-hmtab")) { clearCalendarScope(); state.fsTab = g("data-hmtab"); state.fsView = "list"; farmPatch(); return; }
    if (t.hasAttribute("data-hmactab")) { state.acTab = g("data-hmactab"); farmPatch(); return; }
    /* Accounts v3: the Activity view across every account; the feed's filter; the records kept by hand */
    if (t.hasAttribute("data-actf")) { state.actF = g("data-actf"); farmPatch(); return; }
    if (t.hasAttribute("data-acview")) { if (t.hasAttribute("data-farea")) return; state.fview = g("data-acview"); state.addAcc = null; farmPatch(); return; }
    if (t.hasAttribute("data-acrecpost")) { state.rp = { id: g("data-acrecpost") }; state.fErr = null; farmPatch(); var sg = document.querySelector("[data-acrecform] input[name=song]"); if (sg && sg.focus) sg.focus(); return; }
    if (t.hasAttribute("data-acrecx")) { state.rp = null; farmPatch(); return; }
    if (t.hasAttribute("data-acgive")) {
      var gr = accRow(g("data-acgive")); if (!gr) return;
      state.addAcc = { platform: gr.platform, handle: gr.handle, posts: [], sameAs: "", farm: true, perDay: 0, err: "", busy: false };
      state.facc = ""; state.faccData = null; state.fMsg = null; state.af = null; farmPatch(); return;
    }
    if (t.hasAttribute("data-actrackrmyes")) {
      var tr0 = accRow(g("data-actrackrmyes")); if (!tr0 || !tr0.desk) return;
      state.acRm = "";
      deskAct({ action: "retire_account", id: tr0.desk.id, retired: true }).then(function (res) {
        if (res && res.s === 200 && res.j && !res.j.error) { state.facc = ""; state.faccData = null; state.af = null; state.fMsg = { ok: true, text: "✓ Stopped tracking @" + tr0.handle + ". Its recorded posts stay." }; }
        else state.fMsg = { ok: false, text: (res && res.j && res.j.error) || "Couldn't change that. Nothing changed." };
        farmPatch();
      });
      return;
    }
    /* 8 Dec 2026 (three accounts per niche): + Add account opens a new niche (its three handles); a niche's "Missing"
       button (in Accounts or on Home) opens the single form for that niche and app, joined to the niche's accounts */
    if (t.hasAttribute("data-acaddopen") || t.hasAttribute("data-acaddnew")) {
      state.addAcc = { niche: true, handles: {}, platform: "tiktok", handle: "", posts: [], sameAs: "", farm: true, perDay: 0, err: "", busy: false };
      state.facc = ""; state.faccData = null; state.fMsg = null; state.fview = "";
      if (state.sub !== "farm") setArea("farm"); else farmPatch();
      var hi = $("acAddH-tiktok"); if (hi && hi.focus) hi.focus();
      return;
    }
    if (t.hasAttribute("data-acaddfor")) {
      var fp = String(g("data-acaddfor") || "").split("|"), su1 = state.setup && !state.setup.error ? state.setup : null;
      var npg = ((su1 && su1.pages) || []).filter(function (x) { return x && x.id === fp[0] && !x.retired; })[0];
      var mate = npg ? AV_PL.filter(function (x) { return npg[x[0]] && x[0] !== fp[1]; })[0] : null;
      state.addAcc = { platform: AV_PL.some(function (x) { return x[0] === fp[1]; }) ? fp[1] : "youtube", handle: "", posts: [], sameAs: mate ? aid(mate[0], npg[mate[0]]) : "", forSet: npg ? npg.id : "", farm: true, perDay: 0, err: "", busy: false };
      state.facc = ""; state.faccData = null; state.fMsg = null; state.fview = "";
      if (state.sub !== "farm") setArea("farm"); else farmPatch();
      var hf = $("acAddHandle"); if (hf && hf.focus) hf.focus();
      return;
    }
    if (t.hasAttribute("data-acaddone")) {
      state.addAcc = { platform: "tiktok", handle: "", posts: (state.addAcc && state.addAcc.posts) || [], sameAs: "", farm: true, perDay: 0, err: "", busy: false };
      farmPatch(); var h1 = $("acAddHandle"); if (h1 && h1.focus) h1.focus();
      return;
    }
    if (t.hasAttribute("data-acaddx")) { state.addAcc = null; farmPatch(); return; }
    if (t.hasAttribute("data-acaddpl")) { if (state.addAcc) { state.addAcc.platform = g("data-acaddpl"); state.addAcc.sameAs = ""; state.addAcc.forSet = ""; state.addAcc.err = ""; } farmPatch(); return; }
    if (t.hasAttribute("data-alpl")) { state.alTab = g("data-alpl"); farmPatch(); return; }
    if (t.hasAttribute("data-aclockno")) { (state.lockNo = state.lockNo || {})[g("data-aclockno")] = 1; farmPatch(); return; }
    if (t.hasAttribute("data-aclock")) {
      var lv = g("data-aclock").split("|"), lon = lv[2] === "on";
      acSend("pages/lock", { id: lv[0], type: lv[1], on: lon }, "aclock", lon ? "✓ Locked: " + famWord(lv[1]) + " only goes to these accounts now." : "✓ Unlocked: " + famWord(lv[1]) + " can go to every niche that posts it again.", function () { asking["posts"] = null; loadPosts(); });
      return;
    }
    if (t.hasAttribute("data-actab")) { state.acTab = g("data-actab"); state.fErr = null; state.acRm = ""; farmPatch(); return; }
    if (t.hasAttribute("data-acpost")) {
      var r = accRow(g("data-acpost"));
      if (r && r.set && !r.neverFarm && canOpenUpload() && (r.styles.length || ownNiche(r.page))) {
        if (state.sub === "home" && readyAccounts().has(r.id)) openUpload("ready");
        else window.HQCalendar.open(uploadsHost(), { day:fDay(Date.now()), account:r.id });
        return;
      }
      if (r && r.set && ownNiche(r.page)) { setArea("sched"); return; }
      if (!r || !r.set || !r.styles.length) { state.facc = g("data-acpost"); state.faccData = null; state.acTab = "settings"; state.fMsg = { ok: false, text: "Say what it posts first, then pick a video." }; if (state.sub !== "farm") setArea("farm"); else farmPatch(); loadFacc(state.facc); return; }
      setArea("sched");
      return;
    }
    var id = state.facc;
    if (t.hasAttribute("data-acfarm") && id) { var on = g("data-acfarm") === "on"; acSend("accounts/save", { id: id, farm: on }, "acfarm", on ? "✓ On the iPhone farm: it warms up for 7 days, then the phone posts for you." : "✓ Off the farm: it is posted by hand now."); return; }
    if (t.hasAttribute("data-acrm")) { state.acRm = g("data-acrm"); state.fErr = null; farmPatch(); return; }
    if (t.hasAttribute("data-acrmno")) { state.acRm = ""; farmPatch(); return; }
    if (t.hasAttribute("data-acrmyes")) { acSend("accounts/remove", { id: g("data-acrmyes") }, "acrm", "✓ Removed from HQ.", function () { state.facc = ""; state.faccData = null; }); return; }
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute("data-acadd") === "handle" && state.addAcc) state.addAcc.handle = t.value;
    if (t && t.getAttribute && t.getAttribute("data-acaddh") && state.addAcc && state.addAcc.niche) { state.addAcc.handles = state.addAcc.handles || {}; state.addAcc.handles[t.getAttribute("data-acaddh")] = t.value; }
    /* the channel and phone chosen for YouTube survive a redraw (a select fires "input" too) */
    if (t && t.getAttribute && t.getAttribute("data-ytp") && state.facc) {
      if (!state.ytp || state.ytp.id !== state.facc) state.ytp = { id: state.facc };
      state.ytp[t.getAttribute("data-ytp")] = t.value;
    }
    /* Accounts v3: a tracked account's details are kept as they are typed */
    if (t && t.hasAttribute && t.hasAttribute("data-actr")) {
      var tf = t.closest && t.closest("[data-actrackform]"), tid = tf ? tf.getAttribute("data-actrackform") : "";
      if (!state.af || state.af.id !== tid) { var q0 = function (k) { var el = tf.querySelector('[data-actr="' + k + '"]'); return el ? el.value : ""; }; state.af = { id: tid, niche: q0("niche"), songs: q0("songs"), owner: q0("owner") }; }
      state.af[t.getAttribute("data-actr")] = t.value;
    }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target, f = state.addAcc;
    if (!t || !t.hasAttribute || !inFarm()) return;
    if (t.hasAttribute("data-csphone")) { state.csPhone = t.value; state.fsPlatform = state.fsAcc = state.csFocus = ""; farmPatch(); return; }
    if (t.hasAttribute("data-csdate") && /^\d{4}-\d\d-\d\d$/.test(t.value)) { state.fsDay = t.value; state.csFocus = ""; if (state.fsView === "month") state.fsView = "day"; farmPatch(); return; }
    if (t.hasAttribute("data-fsacc")) { if (t.value) state.fsPlatform = ""; state.csFocus = ""; state.fsAcc = t.value; farmPatch(); return; }
    if (t.hasAttribute("data-actacc")) { state.actAcc = t.value; farmPatch(); return; }
    /* Accounts v3: an account's health, set by hand on its page (the desk's update_account, or add_account the first time) */
    if (t.hasAttribute("data-achealth")) {
      var hr = accRow(t.getAttribute("data-achealth")), hv = t.value;
      if (!hr) return;
      if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
      state.fBusy = "achealth"; t.disabled = true;
      deskAct(hr.desk ? { action: "update_account", id: hr.desk.id, status: hv } : { action: "add_account", platform: hr.app, handle: hr.handle, owner: hr.runBy || "", status: hv }).then(function (res) {
        state.fBusy = "";
        state.fMsg = res && res.s === 200 && res.j && !res.j.error ? { ok: true, text: "✓ Health saved: " + hv + "." } : { ok: false, text: (res && res.j && res.j.error) || "Couldn't save that. Nothing changed." };
        farmPatch();
      });
      return;
    }
    if (f && t.hasAttribute("data-acadd")) {
      var k = t.getAttribute("data-acadd");
      f[k] = t.type === "checkbox" ? !!t.checked : k === "perDay" ? Number(t.value) : t.value;
      f.err = ""; farmPatch(); return;
    }
    if (f && t.hasAttribute("data-acaddpost")) { var key = t.getAttribute("data-acaddpost"); f.posts = (f.posts || []).filter(function (x) { return x !== key; }); if (t.checked) f.posts.push(key); return; }
    var form = t.closest && t.closest("[data-acsetform]");
    if (form) { state.acSet = readSetForm(form); if (t.getAttribute("data-acset") === "sameAs") farmPatch(); }
  });
  document.addEventListener("submit", function (ev) {
    var f = ev.target;
    if (!f || !f.hasAttribute || !inFarm()) return;
    if (f.hasAttribute("data-acaddform")) {
      ev.preventDefault();
      var a = state.addAcc; if (!a || a.busy) return;
      var h = normH(a.handle), bad = function (text) { a.busy = false; a.err = text; farmPatch(); };
      if (a.niche) {
        var nb = { posts: a.posts || [] }, got = [];
        AV_PL.forEach(function (x) { var v = normH((a.handles || {})[x[0]]); nb[x[0]] = v; if (v) got.push(x); });
        if (!got.length) { bad("Type at least one @handle: its TikTok, its Instagram or its YouTube channel."); return; }
        if (got.some(function (x) { return nb[x[0]].length < 2; })) { bad("A handle is 2 to 30 characters."); return; }
        if (!nb.posts.length) { bad("Tick what it posts."); return; }
        if (sample()) { bad("Sample: nothing is saved."); return; }
        if (nb.youtube && a.perDay) nb.perDay = a.perDay;
        nb.farm = a.farm !== false;
        a.busy = true; a.err = ""; farmPatch();
        post("accounts/niche", nb).then(function (res) {
          if (!(res && res.s === 200 && res.j && res.j.ok)) { bad((res && res.j && res.j.error) || "Couldn't add it. Try again."); return; }
          var miss = (res.j.missing || []).map(function (m) { return m === "youtube" ? "the YouTube channel" : m === "tiktok" ? "the TikTok account" : "the Instagram account"; });
          state.addAcc = null;
          state.fMsg = { ok: true, text: "✓ Niche added: " + got.map(function (x) { return "@" + nb[x[0]] + " (" + x[1] + ")"; }).join(", ") + "." + (miss.length ? " Still missing: " + miss.join(" and ") + "." : "") };
          farmPatch(); loadSetup(); loadFarm();
        }, function () { bad("No connection. Try again."); });
        return;
      }
      if (h.length < 2) { bad("Type its @handle."); return; }
      if (a.track) {
        if (sample()) { bad("Sample: nothing is saved."); return; }
        a.busy = true; a.err = ""; farmPatch();
        deskAct({ action: "add_account", platform: AV_WORD[a.platform], handle: h, owner: poster(), status: "active" }).then(function (res) {
          if (!(res && res.s === 200 && res.j && !res.j.error)) { bad((res && res.j && res.j.error) || "Couldn't add it. Try again."); return; }
          state.addAcc = null; state.fMsg = { ok: true, text: "✓ @" + h + " added: numbers only." }; farmPatch();
        });
        return;
      }
      if (!a.sameAs && !(a.posts || []).length) { bad("Tick what it posts."); return; }
      if (sample()) { bad("Sample: nothing is saved."); return; }
      var body = { platform: a.platform, handle: h, sameAs: a.sameAs || "" };
      if (!a.sameAs) body.posts = a.posts;
      if (a.platform === "youtube") { if (a.perDay) body.perDay = a.perDay; }
      else if (NEVER_FARM.indexOf(h) < 0) body.farm = a.farm !== false;
      a.busy = true; a.err = ""; farmPatch();
      post("accounts/save", body).then(function (res) {
        if (!(res && res.s === 200 && res.j && res.j.ok)) { bad((res && res.j && res.j.error) || "Couldn't add it. Try again."); return; }
        var acc = res.j.account || {};
        state.addAcc = null;
        state.fMsg = { ok: true, text: "✓ @" + h + " added. " + (a.platform === "youtube" ? "Add the channel to a phone to post its Shorts." : acc.onFarm ? "The iPhone farm warms it up for 7 days, then posts once a week." : "It is posted by hand.") };
        farmPatch(); loadSetup(); loadFarm();
      }, function () { bad("No connection. Try again."); });
      return;
    }
    /* Accounts v3: a post recorded by hand (the desk's add_post; the account's row is made when it has none) */
    if (f.hasAttribute("data-acrecform")) {
      ev.preventDefault();
      var rr = accRow(f.getAttribute("data-acrecform")), rp = state.rp;
      if (!rr || !rp || rp.busy) return;
      var rb = { action: "add_post", platform: rr.app, handle: rr.handle, create: true, owner: rr.runBy || "" }, vals = {};
      ["date", "song", "contentType", "views", "likes", "shares", "saves", "follows", "link"].forEach(function (k) { if (f.elements[k]) { rb[k] = f.elements[k].value; vals[k] = f.elements[k].value; } });
      rp.vals = vals;
      if (!String(rb.song || "").trim()) { rp.err = "Which of our songs did it use?"; farmPatch(); return; }
      if (sample()) { state.rp = null; state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
      rp.busy = true; rp.err = ""; farmPatch();
      deskAct(rb).then(function (res) {
        rp.busy = false;
        if (res && res.s === 200 && res.j && !res.j.error) { state.rp = null; state.fMsg = { ok: true, text: "✓ Post saved." }; }
        else rp.err = (res && res.j && res.j.error) || "Couldn't save that. Nothing changed.";
        farmPatch();
      });
      return;
    }
    if (f.hasAttribute("data-actrackform")) {
      ev.preventDefault();
      var tk = accRow(f.getAttribute("data-actrackform"));
      if (!tk || !tk.desk) return;
      var qv = function (k) { var el = f.querySelector('[data-actr="' + k + '"]'); return el ? el.value : ""; };
      if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return; }
      state.fBusy = "actrack"; state.fErr = null; farmPatch();
      var change = { action: "update_account", id: tk.desk.id, niche: qv("niche"), songs: qv("songs"), status: tk.desk.status || "active" };
      // Saving a different field cannot clear an owner omitted by the display.
      if(qv("owner")!==displayOwner(tk.desk.owner))change.owner=qv("owner");
      deskAct(change).then(function (res) {
        state.fBusy = "";
        if (res && res.s === 200 && res.j && !res.j.error) { state.af = null; state.fMsg = { ok: true, text: "✓ Saved." }; }
        else state.fErr = { id: "actrack", text: (res && res.j && res.j.error) || "Couldn't save that. Nothing changed." };
        farmPatch();
      });
      return;
    }
    if (f.hasAttribute("data-acsetform")) {
      ev.preventDefault();
      var v = readSetForm(f), r = accRow(v.id);
      if (!r) return;
      if (!v.posts.length && !v.none) { state.fErr = { id: "acset", text: "Tick what it posts, or Not set yet." }; state.acSet = v; farmPatch(); return; }
      /* joining other accounts' videos: it posts what they post, so its own ticks aren't sent */
      var cur = r.sameAs.length ? r.sameAs[0].id : "", b = { id: v.id };
      if (v.sameAs !== cur) b.sameAs = v.sameAs;
      if (!(v.sameAs !== cur && v.sameAs)) b.posts = v.posts;
      if (v.perDay != null) b.perDay = v.perDay;
      if (v.notReady != null) b.notReady = v.notReady;
      if (v.runBy != null && v.runBy !== (r.runBy || "")) b.runBy = v.runBy;
      acSend("accounts/save", b, "acset", "✓ Saved.");
    }
  });
  /* 28 Dec 2026 (HQ audit): work a reload would lose (a story or upload being sent, an open edit / move / options /
     cancel form, a profile draft). js/hq.js asks before it reloads for a new version. */
  function editsBusy() { var s = state; return !!(s.fBusy || (s.up && s.up.busy) || s.fEdit || s.fMove || s.fOpt || s.fArm || s.fDraft); }
  window.HQEdits = { busy: editsBusy, calWord: calWord, accountCheck:accountCheck, poster: poster, scoresHtml: scoresHtml, dlBytes: dlBytes, schedAccounts: schedAccounts, lockRowHtml: lockRowHtml, lockAskHtml: lockAskHtml, mayTakeIn: mayTakeIn, plannerPairs: plannerPairs, plannerRoute: plannerRoute, mayGet: mayGet, sendUpload: sendUpload,apply: applyTab, state: function () { return state; }, go: go,
    /* 15 Dec 2026: the suite (tests/hq-suite-dec15.test.mjs) */
    nowCard: nowCard, suite: { nowHtml: nowHtml, phoneFixHtml: phoneFixHtml, monthHtml: monthHtml, openDays: suOpenDays, batchItems: calBatchItems, batchMoves: calBatchMoves, batchOpen: calBatchOpen, mainHtml: mainHtml },
    topHtml: topHtml,
    setArea: setArea, wantsWs: wantsWs, navBadges: navBadges,
    pagesPatch: pagesPatch,
    /* 8 Dec 2026 (Mac mini log), for tests/edits-machine.test.mjs */
    mcHtml: mcHtml, mcAgo: mcAgo, mcCountWords: mcCountWords,
    /* 8 Dec 2026 (Content · Accounts), for tests/edits-content-accounts.test.mjs */
    phonesHtml: phonesHtml, farmBodyHtml: farmBodyHtml, schedRowHtml: schedRowHtml, accountPageHtml: accountPageHtml,
    /* 8 Dec 2026 (Accounts v2), for tests/hq-accounts-v2-page.test.mjs */
    /* 8 Dec 2026 (Accounts v3), for tests/hq-accounts-v3-page.test.mjs */
    paceOf: paceOf, paceWords: paceWords,
    inWord: inWord, sinceWord: sinceWord, feedOf: feedOf, activityAllHtml: activityAllHtml, accRecordsHtml: accRecordsHtml, accTrackedHtml: accTrackedHtml, homeMoreHtml: homeMoreHtml, homeLiveHtml: homeLiveHtml, viewsTrend: viewsTrend, namedAcc: namedAcc,
    numbersHtml: numbersHtml, teamHtml: teamHtml, accVideoSetHtml: accVideoSetHtml, accFarmSetHtml: accFarmSetHtml, areas: function () { return AREAS.map(function (a) { return a[0]; }); },
    accountRows: accountRows, accRowHtml: accRowHtml, phoneCard: phoneCard, phoneName: phoneName, phoneLogHtml: phoneLogHtml, phonesListHtml: phonesListHtml, nicheList: nicheList, nichesHtml: nichesHtml, addNicheHtml: addNicheHtml, accountsListHtml: accountsListHtml, channelSummaryHtml: channelSummaryHtml, homeHtml: homeHtml, homeNeeds: homeNeeds, addAccHtml: addAccHtml, sameChoices: sameChoices, accHead: accHead,
    /* 8 Dec 2026 (Pamba round 2), for tests/edits-farm-pamba2-page.test.mjs */
    canOpenUpload: canOpenUpload, openUpload: openUpload, schedHtml: schedHtml, profileHtml: profileHtml, storyHtml: storyHtml, followHtml: followHtml, followSetHtml: followSetHtml, followWords: followWords, videosHtml: videosHtml, videosOf: videosOf, outlierOf: outlierOf, dailyHtml: dailyHtml, activityHtml: activityHtml, isAccArea: isAccArea, fitMode: fitMode, placeOf: placeOf,
    /* 9 Dec 2026 (account totals, the screenshot viewer), for tests/hq-account-totals.test.mjs */
    accTotalsLine: accTotalsLine, shotsHtml: shotsHtml, shotViewHtml: shotViewHtml, shotOpen: shotOpen, shotClose: shotClose, shotState: function () { return shotView; },
    /* 14 Dec 2026 (calendar actions), for tests/calendar-actions-ui.test.mjs */
    cal: { may: calMay, open: calAsk, close: calClose, body: calBody, html: calSheetHtml, plan: calPlan, apply: calApply, movable: calMovable, dayOk: calDayOk },
    calCover: calCover, calOpen: calOpenSlots, calPlats: calPlats };
  applyTab();
})();
