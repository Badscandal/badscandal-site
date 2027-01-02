/* BADSCANDAL HQ: the one dashboard (11 Nov 2026; /admin, /admin.html and /stats 301 here).
   This file: the login (the same /api/admin/login password, cookie and lockout as /admin had), the
   sheet side (/api/hq/data: Today, the followers on Home, Releases, Team, the combined cap) and the
   all-songs page side (/api/admin/overview: Today's yesterday, Songs, the ad spend on Pages). The Pages
   section is js/hq-pages.js (/api/admin/data), which uses window.HQ from here.
   The staff desk (/api/staff/board: Team's bot cards, Messages) is js/hq-staff.js.
   Speed: the answers are asked for at the same time and each section is drawn the moment its own
   answer arrives, Today first. ?sample=1 = made-up numbers everywhere, under the SAMPLE banner.
   30 Nov 2026 (Luke: "make the whole hq app faster"): opening asks only for what the view on screen needs:
   the desk and the sheet first, then Instagram and the page numbers. Home is drawn the moment each of them
   lands (it used to wait for every answer, the Pages numbers included). The Pages numbers, the other
   workspaces, the Edits and the Profiles pictures are asked for when their view is shown (see warmLater).
   The page still can't change an ad, a post, the sheet or any money. The ONLY things it writes
   (11 Nov 2026, js/hq-staff.js) are Luke's own messages on the board, the bots' key switch and the
   release pipeline (a release's files and details, sending it, its date, its steps) on the desk. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var sample = /[?&]sample=1/.test(location.search);
  var sheet = null, ov = null, started = false;
  var suite = !!(document.body && document.body.dataset && document.body.dataset.hqMode === "ads-content-farm");
  /* A late success, error or retry must never reopen a signed-out shell. */
  var visit = 0, keepalive = null, sheetRead = 0, ownerRead = 0;
  function inVisit(fn) {
    var at = visit;
    return function (value) { if (visit === at) return fn(value); };
  }

  /* ---------- helpers (shared with hq-pages.js through window.HQ) ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(n) { return n == null ? "–" : Math.round(Number(n)).toLocaleString("en-US"); }
  function signed(n) { return n == null ? "–" : (n > 0 ? "+" : "") + fmt(n); }
  function money(n, cur) {
    if (n == null) return "–";
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD", currencyDisplay: "code" }).format(n); }
    catch (e) { return Number(n).toFixed(2) + " " + (cur || ""); }
  }
  /* one rule with js/hq-lib.js: a Sheet deadline that isn't YYYY-MM-DD is shown as written (A1, 17 Nov 2026) */
  var L = window.HQLib;
  function day(d) { return d ? L.day(d) : "–"; }
  function spToday() { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function monthName(m) { return new Date(m + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }); }
  function link(url, text) { return /^https:\/\//.test(url || "") ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>" : esc(text); }
  function spark(series, opts) {
    if (!window.HQChart) return "";
    return HQChart.html(series, opts || { label: "Streams per day", unit: "streams", unit1: "stream" });
  }
  function amounts(o) { var k = Object.keys(o || {}); return k.length ? k.map(function (c) { return money(o[c], c); }).join(" + ") : "–"; }
  function flat(block) {
    var t = {};
    Object.keys(block || {}).forEach(function (c) { Object.keys(block[c]).forEach(function (cur) { t[cur] = Math.round(((t[cur] || 0) + block[c][cur]) * 100) / 100; }); });
    return t;
  }
  function ago(ms) {
    var m = Math.round(ms / 60000);
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    var h = Math.round(m / 60);
    return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
  }
  function ordinal(n) { var x = ["th", "st", "nd", "rd"], v = n % 100; return n + (x[(v - 20) % 10] || x[v] || x[0]); }
  function adKey(s) { var v = String(s || ""); try { v = v.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {} return v.toLowerCase().replace(/[^a-z0-9]/g, ""); }
  /* phones: each wide-table row becomes a card, every value labelled from the header row */
  function stack(id) {
    var t = $(id), rows = t.rows, head = [], r, c;
    if (!rows.length || !rows[0].querySelector("th")) return;
    rows[0].className = "hd";
    for (c = 0; c < rows[0].cells.length; c++) head.push(rows[0].cells[c].textContent);
    for (r = 1; r < rows.length; r++) for (c = 0; c < rows[r].cells.length; c++) {
      var td = rows[r].cells[c], v = document.createElement("div");
      while (td.firstChild) v.appendChild(td.firstChild);
      td.appendChild(v); td.setAttribute("data-l", head[c] || "");
    }
  }
  function getJSON(url, tried) {
    var at = visit;
    return fetch(url, { credentials: "same-origin", cache: "no-store" })
      .then(function (r) {
        /* one 401 is retried once (18 Nov 2026): a phone sometimes drops the cookie on a single call */
        if (r.status === 401 && !tried) return new Promise(function (ok) { setTimeout(ok, 600); }).then(function () { return at === visit ? getJSON(url, 1) : { s: 401, u: url }; });
        return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j, u: url }; });
      });
  }

  /* the page's only writes (js/hq-staff.js): same cookie, our own origin; answers like getJSON */
  function postJSON(url, body) {
    return fetch(url, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j, u: url }; }); });
  }
  /* plain text to the clipboard, with the old-browser fallback */
  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) {} document.body.removeChild(t); }
  }
  /* a table and the glass tile around it: an empty table hides its tile (and its heading) */
  function setTable(id, html) {
    var t = $(id), wrap = t.closest("[data-wrap]") || t.closest(".tile");
    t.innerHTML = html || "";
    if (wrap) wrap.hidden = !html;
    if (html) stack(id);
  }
  function staffBoard() { return window.HQStaff ? window.HQStaff.board() : null; }

  /* ---------- the range shared by Songs and Pages (the ad spend is on Pages since 29 Nov 2026) ---------- */
  /* São Paulo "today" and the 1st of its month, for "This month" (a custom range under the hood) */
  function spToday() { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  var state = { range: "7d", from: "", to: "" };
  try {
    var saved = JSON.parse(localStorage.getItem("bs_admin_view") || "{}");
    /* 24 Nov 2026 (Luke): "All time" replaced "This month" (30 days is already the month); a saved "month" opens on 30 days */
    /* 30 Nov 2026: + Yesterday (Luke named it) */
    if (/^(today|yesterday|7d|30d|all)$/.test(saved.range)) state.range = saved.range;
    if (saved.range === "month") state.range = "30d";
  } catch (e) {}
  /* range: one of the named ranges instead of the one picked (for asking ahead, see prefetchRanges) */
  function rangeQuery(range) {
    var q = new URLSearchParams({ range: range || state.range });
    if (!range && state.range === "custom") { if (state.from) q.set("from", state.from); if (state.to) q.set("to", state.to); }
    if (sample) q.set("sample", "1");
    return q;
  }
  function syncRangeSelects() {
    var v = state.range;
    [].forEach.call(document.querySelectorAll("[data-range]"), function (s) { s.value = v; });
    var c = $("rangeCustom");
    if (c) { c.hidden = v !== "custom"; if (state.from) $("rFrom").value = state.from; if (state.to) $("rTo").value = state.to; }
  }
  /* range: today | yesterday | 7d | 30d | all | custom (from, to)
     30 Nov 2026 (Luke: "the part of the site that's slow is when switching between all time / today / yesterday /
     custom etc. On Spotify for Artists it's so fast"): the range's LAST answer on this device is drawn at once
     (showKeptOverview, and js/hq-pages.js does the same for the picked page), with no placeholders and nothing
     dimmed; the fresh numbers are asked for once, quietly, and replace it only if they differ. */
  function setRange(range, from, to) {
    state.range = range; state.from = from || state.from; state.to = to || state.to;
    try { var v = JSON.parse(localStorage.getItem("bs_admin_view") || "{}"); v.range = range; localStorage.setItem("bs_admin_view", JSON.stringify(v)); } catch (e) {}
    syncRangeSelects();
    showKeptOverview();
    loadOverview();
    if (window.HQPages) window.HQPages.reload();
  }
  document.addEventListener("change", function (ev) {
    if (!ev.target.matches) return;
    if (ev.target.matches("[data-range]")) {
      var v = ev.target.value;
      if (v === "custom") { $("rangeCustom").hidden = false; $("rFrom").value = state.from || spToday().slice(0, 8) + "01"; $("rTo").value = state.to || spToday(); $("rFrom").focus(); return; }
      setRange(v);
    }
    if (ev.target.id === "rFrom" || ev.target.id === "rTo") { var f = $("rFrom").value, t = $("rTo").value; if (f && t) setRange("custom", f <= t ? f : t, f <= t ? t : f); }
  });

  /* ---------- login (same endpoint, password, cookie and lockout as before) ---------- */
  /* why the login appeared (A1, 17 Nov 2026: "HQ signs me out after about 3 minutes"): the Log out button,
     or an answer saying "not logged in" while HQ was showing. Kept on this device (not swept by Log out) and
     said on the login form for a day, so the next sign-out can be traced; a good login clears it. */
  var SIGNOUT = "bs_hq_signout";
  function noteSignout(why, what) { try { localStorage.setItem(SIGNOUT, JSON.stringify({ at: Date.now(), why: why, what: what || "" })); } catch (e) {} }
  function signoutLine() { try { return L.signoutWords(JSON.parse(localStorage.getItem(SIGNOUT) || "null"), Date.now()); } catch (e) { return ""; } }
  /* 6 Dec 2026 (A1b, email logins only; Luke: "on lilians hq app it says posting as luke how can we sign us both out ...
     i'll sign in with [my email] and make my own password on first sign in and it should let her do the same").
     emailOnly comes from GET /api/admin/login when the form is shown: then the email box is required. A first sign-in
     (email + the old HQ password) answers {setPassword, token, name}: the form switches to "Make your own password"
     in this same screen (no new page, no window: the apps' web view) and posts it to /api/admin/password/set. */
  var loginMode = { emailOnly: false }, firstTok = null;
  function setLoginMode(on) {
    loginMode.emailOnly = !!on;
    $("em").required = loginMode.emailOnly;
    $("emHint").textContent = L.firstTimeHint(loginMode.emailOnly);
  }
  /* 6 Dec 2026 (review): how this device last signed in ("email" or "shared"), so a phone or app that was on the shared
     password and was signed out by the switch is told why (Lilian's app said "the sheet numbers answered not logged in") */
  var WAY = "bs_hq_way";
  function noteWay(w) { try { localStorage.setItem(WAY, w); } catch (e) {} }
  function switchedLine() {
    var way = "", rec = null, cur = $("err").textContent;
    try { way = localStorage.getItem(WAY) || ""; rec = JSON.parse(localStorage.getItem(SIGNOUT) || "null"); } catch (e) {}
    if (way !== "shared") return "";
    if (!cur || (cur === signoutLine() && !(rec && rec.why === "button"))) return L.switchedNote();
    return "";
  }
  function askLoginMode() {
    return fetch("/api/admin/login", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || typeof j.emailOnly !== "boolean") return;
        setLoginMode(j.emailOnly);
        var why = j.emailOnly ? switchedLine() : "";
        if (why && $("setPwForm").hidden) $("err").textContent = why;
      }, function () {});
  }
  function showPwStep(on) {
    $("loginForm").hidden = !!on; $("setPwForm").hidden = !on;
    if (!on) { firstTok = null; $("np1").value = ""; $("np2").value = ""; $("npErr").textContent = ""; showPw(false); }
  }
  function showPw(on) {
    $("np1").type = on ? "text" : "password"; $("np2").type = on ? "text" : "password";
    $("npShow").setAttribute("aria-pressed", on ? "true" : "false");
    $("npShow").textContent = on ? "Hide the passwords" : "Show the passwords";
  }
  var signedOutOfSuite=false;
  function showLogin(msg) {
    if(suite && !$("shell").hidden)signedOutOfSuite=true;
    visit++;
    clearInterval(keepalive); keepalive = null;
    $("shell").hidden = true;
    ovAsk = {}; rmem = {}; ovShown = ""; net = {};
    dataOkAt = sheetNetAt = ovNetAt = 0;
    sheet = ov = ig = null; lastSummary = "";
    igBusy = capBusy = capAsk = false; igMsg = capNote = capErr = "";
    if ($("igBox")) $("igBox").innerHTML = "";
    closePeople(); if (!suite) closeRelease();
    ppl = newPeople(); $("peopleBody").innerHTML = "";
    if (me) setMe(null);
    $("login").hidden = false; $("boot").hidden = true;
    showPwStep(false);
    $("err").textContent = msg || signoutLine();
    clearInterval(timer);
    started = false;
    if (window.HQPages) window.HQPages.stop();
    askLoginMode();
    setTimeout(function () { if ($("login").hidden) return; (loginMode.emailOnly && !$("em").value ? $("em") : $("pw")).focus(); }, 50);
    /* the HQ apps (js/hq-app.js, 12 Nov 2026): the login form is showing */
    try { document.dispatchEvent(new CustomEvent("hq:login")); } catch (e) {}
  }
  function showShell() {
    var was = $("shell").hidden;
    $("login").hidden = true; $("shell").hidden = false; $("boot").hidden = true;
    /* the bar's padding, the nav pill and the charts measured themselves while the shell was hidden: let them
       measure again (28 Nov 2026: the CRT wordmark this was first written for is gone from HQ) */
    if (was) setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 0);
    /* 28 Nov 2026 (motion): the shell has just come on screen, so the tab it opens on eases in now. The
       show() that picked the tab ran while the shell was still hidden, where nothing can be seen moving. */
    if (was && window.HQMotion && window.HQMotion.enter) window.HQMotion.enter(document.querySelector(".view:not([hidden])"));
  }
  $("loginForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var btn = $("go");
    btn.disabled = true;
    $("err").textContent = "";
    /* 5 Dec 2026 (separate logins): your own email + password; an empty email = the shared password (Luke) */
    var email = String($("em").value || "").trim();
    if (loginMode.emailOnly && !email) { btn.disabled = false; $("err").textContent = "Sign in with your email."; $("em").focus(); return; }
    fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email: $("em").value, password: $("pw").value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (res) {
        btn.disabled = false;
        /* 6 Dec 2026 (A1b): the first sign-in with the old HQ password: no session yet, make your own password */
        if (res.s === 200 && res.j.setPassword && res.j.token) {
          $("pw").value = ""; firstTok = res.j.token;
          $("npWho").textContent = "For " + (res.j.name || "you") + ". From now on you sign in with " + email + " and this password.";
          $("npEm").value = email;
          showPwStep(true); $("np1").focus();
          return;
        }
        if (res.s === 200) { $("pw").value = ""; try { localStorage.removeItem(SIGNOUT); } catch (e) {} noteWay(email ? "email" : "shared"); setMe(res.j.me || null); start(); return; }
        var tries = res.j.left != null ? " " + res.j.left + " tries left." : "";
        if (res.s === 401 && res.j.code === "need_email") { setLoginMode(true); $("err").textContent = "Sign in with your email." + tries; $("em").focus(); return; }
        if (res.s === 401) $("err").textContent = (email ? "Wrong email or password." : "Wrong password.") + tries;
        else $("err").textContent = res.j.error || "Couldn't log in (" + res.s + ").";
      })
      .catch(function () { btn.disabled = false; $("err").textContent = "No connection. Try again."; });
  });
  $("npShow").addEventListener("click", function () { showPw($("np1").type === "password"); });
  $("npBack").addEventListener("click", function () { showPwStep(false); $("pw").focus(); });
  $("setPwForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var a = $("np1").value, b = $("np2").value, bad = L.newPasswordProblem(a, b);
    $("npErr").textContent = bad;
    if (bad) { (bad.indexOf("same") >= 0 ? $("np2") : $("np1")).focus(); return; }
    if (!firstTok) { showLogin("Sign in again with your email and the old HQ password."); return; }
    var go = $("npGo"); go.disabled = true; go.textContent = "Saving…";
    fetch("/api/admin/password/set", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ token: firstTok, password: a }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (res) {
        go.disabled = false; go.textContent = "Save and open HQ";
        if (res.s === 200 && res.j.ok) { showPwStep(false); try { localStorage.removeItem(SIGNOUT); } catch (e) {} noteWay("email"); setMe(res.j.me || null); start(); return; }
        /* the token is good for 10 minutes and once */
        if (res.s === 410) { showLogin("That took longer than 10 minutes. Sign in again with your email and the old HQ password."); return; }
        $("npErr").textContent = res.j.error || "Couldn't save it (" + res.s + "). Try again.";
      })
      .catch(function () { go.disabled = false; go.textContent = "Save and open HQ"; $("npErr").textContent = "No connection. Try again."; });
  });
  /* Logging out forgets the numbers kept on this device too (every bs_hq_last_* and bs_hq_seen):
     without a session, even offline, the page must not show the last numbers again. */
  function forget() {
    sheet = null; ov = null; ig = null; warmed = false; curSeen = null; sinceShown = false; net = {};
    rmem = {}; ovShown = ""; prefetchAt = 0;
    if (window.HQStaff) window.HQStaff.clear();
    try {
      var gone = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && (k.indexOf("bs_hq_last_") === 0 || k === SEEN)) gone.push(k); }
      gone.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
  }
  /* inside the HQ apps, the device stops getting alerts first (js/hq-app.js: unregister while the login
     still works, then the app clears its badge); in a browser that is nothing */
  $("logout").addEventListener("click", function () {
    noteSignout("button");
    var first = window.HQAppPage && window.HQAppPage.beforeLogout ? window.HQAppPage.beforeLogout() : null;
    Promise.resolve(first).catch(function () {})
      .then(function () { return fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" }).catch(function () {}); })
      .then(function () { forget(); setMe(null); closePeople(); showLogin(""); });
  });

  /* ---------- who is logged in, and People (5 Dec 2026, separate logins) ---------- */
  /* me = {name, role, owner} from the login or GET /api/admin/session. Shown in the Sources panel ("Logged in as
     Lilian") with the People button for admins. People: add a person (name, email; role Admin is the only one in this
     stage) -> a one-time link to copy and send yourself (48 hours, used once), the list, Turn off / Turn on, New link.
     Every write goes through postJSON (our own origin). The sample shows made-up people and saves nothing. */
  /* 6 Dec 2026 (review: messages showed where Luke couldn't see them, at the very top or bottom of a long sheet):
     ppl.at says which box the last action came from ("owner", "change", "add", "out", "row:<id>"; "" = the top), its
     answer (how, link, err, ok) is drawn inside that box, and ppl.scroll brings it into view once after the draw. */
  function newPeople() { return { list: null, err: "", ok: "", link: null, busy: "", arm: "", how: "", emailOnly: false, signedOutAt: "", canChange: false, armOut: false, armClear: "", armCalendar: "", armCo: "", change: false, at: "", scroll: false }; }
  var me = null, ppl = newPeople(), peopleFrom = null, peopleRead = 0;
  function setMe(m) {
    me = m && m.name ? m : null;
    if (window.HQ) window.HQ.me = me;
    $("meRow").hidden = !me;
    $("meLine").textContent = me ? "Logged in as " + me.name : "";
    $("peopleBtn").hidden = !(me && me.role === "admin");
    try { document.dispatchEvent(new CustomEvent("hq:me", { detail: me })); } catch (e) {}
  }
  function loadMe() {
    var read = ++ownerRead;
    return getJSON("/api/admin/session").then(inVisit(function (r) {
      if (read === ownerRead && r && r.s === 200 && r.j && r.j.me) setMe(r.j.me);
    }), function () {});
  }
  var PQ = sample ? "?sample=1" : "";
  function peopleWhen(ms) {
    var h = Math.max(0, Math.round((ms - Date.now()) / 3600000));
    return h >= 1 ? "for " + h + (h === 1 ? " more hour" : " more hours") : "for less than an hour";
  }
  /* 6 Dec 2026 (A1b): someone with no password yet signs in with their email and the old HQ password the first time */
  function personState(p) {
    if (p.disabled) return '<span class="pp-state off">Turned off: can\'t log in</span>';
    /* 6 Dec 2026 (review): your own row speaks to you */
    if (p.you) return '<span class="pp-state">' + (p.hasPassword ? "You have your own password" : "No password yet: you sign in with your email and the old HQ password the first time, then make your own") + "</span>";
    if (!p.hasPassword) return '<span class="pp-state">No password yet: signs in with their email and the old HQ password the first time' + (p.link ? " (or the one-time link, " + esc(peopleWhen(p.link.exp)) + ")" : "") + "</span>";
    return '<span class="pp-state">Has their own password' + (p.link ? " · a one-time link is waiting (" + esc(peopleWhen(p.link.exp)) + ")" : "") + "</span>";
  }
  function ownerRow() { return (ppl.list || []).filter(function (p) { return p.owner; })[0] || null; }
  function youRow() { return (ppl.list || []).filter(function (p) { return p.you; })[0] || null; }
  /* the last action's answer, inside the box it came from */
  function ppMsgs(where) {
    if (ppl.at !== where) return "";
    var h = "";
    if (ppl.how) h += '<p class="pp-how pp-msg" role="status">' + esc(ppl.how) + "</p>";
    if (ppl.link) h += '<div class="pp-link pp-msg" role="status"><p>Send this link to ' + esc(ppl.link.name) + " yourself. It works once, for 48 hours, and sets their password.</p><code id=\"ppLink\">" + esc(ppl.link.url) + '</code><button type="button" class="pp-btn main" data-ppcopy="1">' + (ppl.link.copied ? "Copied" : "Copy the link") + "</button></div>";
    if (ppl.err) h += '<p class="pp-err pp-msg" role="alert">' + esc(ppl.err) + "</p>";
    if (ppl.ok) h += '<p class="pp-ok pp-msg" role="status">' + esc(ppl.ok) + "</p>";
    return h;
  }
  function peopleHtml() {
    /* 2 Jan 2027 (co-owner; Luke: "lilian is an owner like me she get's everything i have"): owner = owner rights (Luke
       or a co-owner: capabilities); luke = Luke himself (identity: his own email, his login's link and password, and
       giving or taking owner rights). */
    var mine = ownerRow(), owner = !!(me && me.owner), luke = owner && !me.coOwner, busy = function (k) { return ppl.busy === k ? " disabled" : ""; };
    var h = '<p class="pp-lead">' + (me ? "You're logged in as " + esc(me.name) + ". " : "") + esc(L.peopleLead({ emailOnly: ppl.emailOnly, owner: luke, ownerEmail: mine ? mine.email : "" })) + "</p>";
    /* 2 Jan 2027 (Luke: "i don't see an option to add her as owner in people"): a People page from an older HQ never
       shows silently. When the live version is newer (checkVersion, asked when People opens) it says so, with Reload. */
    if (newVersion && !sample) h += '<p class="pp-how" role="status">A newer HQ is out. This page may be missing something new. <button type="button" class="pp-btn main" data-ppreload="1">Reload</button></p>';
    h += ppMsgs("");
    /* 1. Your email (Luke only) */
    if (luke && ppl.list !== null) {
      h += '<form class="pp-box" id="ppOwnerForm" novalidate><h3>Your email</h3>' +
        "<p>" + (mine ? (mine.hasPassword ? "You sign in with " + esc(mine.email) + " and your own password." : "Sign in with " + esc(mine.email) + " and the old HQ password the first time, then make your own.") : "Step 1. The email you'll sign in with. Only you can set or change it.") + "</p>" +
        '<label for="ppOwnerEmail">Your email</label><input id="ppOwnerEmail" type="email" inputmode="email" autocapitalize="off" spellcheck="false" autocomplete="email" value="' + esc(mine ? mine.email : "") + '">' +
        /* 6 Dec 2026 (review): once you have your own password, moving your email needs it */
        (mine && mine.hasPassword ? '<label for="ppOwnerCur">Your password (only needed to change your email)</label><input id="ppOwnerCur" type="password" autocomplete="current-password">' : "") +
        '<button type="submit" class="pp-btn main"' + busy("owner") + ">" + (ppl.busy === "owner" ? "Saving…" : mine ? "Change my email" : "Save my email") + "</button>" + ppMsgs("owner") + "</form>";
    }
    /* Change my password (signed in with an email) */
    if (ppl.canChange) {
      var you = youRow();
      if (!ppl.change) h += '<div class="pp-box"><h3>Your password</h3><button type="button" class="pp-btn" data-ppchange="1">Change my password</button>' + ppMsgs("change") + "</div>";
      else h += '<form class="pp-box" id="ppChangeForm" novalidate><h3>Change my password</h3><p>Your other phones, Macs and apps are signed out. This one stays signed in.</p>' +
        /* 6 Dec 2026 (review): which saved login this is, for iCloud Keychain and Chrome (not shown, not tabbed to) */
        '<input class="sr" type="email" name="username" autocomplete="username" tabindex="-1" aria-hidden="true" readonly value="' + esc(you ? you.email : "") + '">' +
        '<label for="ppCur">Current password</label><input id="ppCur" type="password" autocomplete="current-password">' +
        '<label for="ppNew1">New password (at least 10 characters)</label><input id="ppNew1" type="password" autocomplete="new-password" minlength="10" maxlength="200">' +
        '<label for="ppNew2">The same new password again</label><input id="ppNew2" type="password" autocomplete="new-password" minlength="10" maxlength="200">' +
        '<button type="submit" class="pp-btn main"' + busy("change") + ">" + (ppl.busy === "change" ? "Saving…" : "Save my new password") + '</button> <button type="button" class="pp-btn" data-ppchangeno="1">Not now</button>' + ppMsgs("change") + "</form>";
    }
    if (ppl.list === null) h += '<p class="pp-lead">Loading…</p>';
    else if (!ppl.list.length) h += '<p class="pp-lead">Nobody has their own login yet.</p>';
    else h += '<ul class="pp-list">' + ppl.list.map(function (p) {
      var b = ppl.busy === p.id ? " disabled" : "", acts = "";
      if (p.disabled) acts = '<button type="button" class="pp-btn" data-ppon="' + esc(p.id) + '"' + b + ">Turn on</button>";
      else if (ppl.arm === p.id) acts = '<button type="button" class="pp-btn main" data-ppoffyes="' + esc(p.id) + '"' + b + '>Yes, turn off</button><button type="button" class="pp-btn" data-ppoffno="1">Keep</button>';
      else if (ppl.armClear === p.id) acts = '<button type="button" class="pp-btn main" data-ppclearyes="' + esc(p.id) + '"' + b + '>Yes, reset it</button><button type="button" class="pp-btn" data-ppclearno="1">Keep</button>';
      else if (ppl.armCo === p.id) acts = '<span class="pp-state">' + esc(L.coOwnerQuestion(p)) + '</span>' +
        '<button type="button" class="pp-btn main" data-ppcoyes="' + esc(p.id) + '" data-on="' + (p.coOwner ? "no" : "yes") + '"' + b + ">" + (p.coOwner ? "Yes, take owner rights" : "Yes, give owner rights") + '</button><button type="button" class="pp-btn" data-ppcono="1">Cancel</button>';
      else if (!p.you) acts =
        /* 2 Jan 2027 (co-owner): the server refuses these to anyone who may not (Luke's password to a co-owner, a co-owner's
           login to anyone without owner rights); the page doesn't offer them */
        ((p.owner && !luke) || (p.coOwner && !owner) ? "" : '<button type="button" class="pp-btn" data-ppclear="' + esc(p.id) + '"' + b + ">Reset password</button>") +
        /* 6 Dec 2026 (review): a link for Luke's own login only from Luke (the server refuses anyone else) */
        ((p.owner && !luke) || (p.coOwner && !owner) || p.scheduleOwn ? "" : '<button type="button" class="pp-btn" data-ppreset="' + esc(p.id) + '"' + b + ">Or send a one-time link</button>") +
        (p.owner || (p.coOwner && !luke) ? "" : '<button type="button" class="pp-btn" data-ppoff="' + esc(p.id) + '"' + b + ">Turn off</button>");
      /* 2 Jan 2027: "Owner rights", Luke only */
      /* 2 Jan 2027 (Luke: "i don't see an option to add her as owner in people", then "just add the button so i can press
         it and give her admin access anyway"): Luke decides, whatever the login's state. Every turned-on login that isn't
         his own shows it, whatever its role, password or open link (the confirm says what applies; the server makes the
         login an admin with owner rights). A turned-off login shows Turn on first. */
      if (luke && !sample && !p.owner && !p.you && !p.disabled && ppl.arm !== p.id && ppl.armClear !== p.id && ppl.armCalendar !== p.id && ppl.armCo !== p.id)
        acts += '<button type="button" class="pp-btn" data-ppco="' + esc(p.id) + '"' + b + ">" + (p.coOwner ? "Take owner rights" : "Give owner rights") + "</button>";
      if (owner && !sample && !p.owner && !p.coOwner && !p.you && !p.disabled && p.hasPassword && !p.link && ppl.arm !== p.id && ppl.armClear !== p.id && ppl.armCo !== p.id) {
        if (ppl.armCalendar === p.id) {
          acts = '<span class="pp-state">' + esc(p.scheduleOwn ? "Remove scheduling for " + p.name + "? Existing bookings will stay in place." :
            "Allow " + p.name + " to schedule their own uploads? Confirmed bookings will publish automatically. This gives no owner controls.") + '</span>' +
            '<button type="button" class="pp-btn main" data-ppconfirmcal="' + esc(p.id) + '" data-allow="' + (p.scheduleOwn ? "no" : "yes") + '"' + b + '>' +
            (p.scheduleOwn ? "Yes, remove scheduling" : "Yes, allow scheduling") + '</button><button type="button" class="pp-btn" data-ppcancelcal="1">Cancel</button>';
        } else acts += '<button type="button" class="pp-btn" data-ppcalendar="' + esc(p.id) + '"' + b + '>' +
          (p.scheduleOwn ? "Remove scheduling" : "Allow scheduling") + '</button>';
      }
      return '<li class="pp-row"><span class="pp-name">' + esc(p.name) + (p.you ? " (you)" : "") + '</span><span class="pp-sub">' + esc(p.email) + (p.role === "creator" ? " · Creator" : " · Admin") + (p.owner ? " · Owner" : p.coOwner ? " · Owner rights" : "") + "</span>" + personState(p) +
        (p.coOwner ? '<span class="pp-state">' + esc(L.coOwnerLine(p)) + "</span>" : "") +
        (p.scheduleOwn ? '<span class="pp-state">Calendar · Can schedule own uploads</span>' : "") +
        (ppl.arm === p.id ? '<span class="pp-state">Turn off ' + esc(p.name) + "? They're logged out everywhere at once.</span>" : "") +
        (ppl.armClear === p.id ? '<span class="pp-state">Reset ' + esc(p.name) + "'s password? They're signed out everywhere, then sign in with their email and the old HQ password and make a new one.</span>" : "") +
        (acts ? '<div class="pp-acts">' + acts + "</div>" : "") + ppMsgs("row:" + p.id) + "</li>";
    }).join("") + "</ul>";
    h += '<form class="pp-form" id="ppForm" novalidate><h3>' + (ppl.emailOnly ? "Add a person" : "Step 2. Add a person") + "</h3>" +
      '<label for="ppName">Name</label><input id="ppName" name="name" maxlength="40" autocomplete="off" required>' +
      '<label for="ppEmail">Email (what they log in with)</label><input id="ppEmail" name="email" type="email" inputmode="email" autocapitalize="off" spellcheck="false" autocomplete="off" required>' +
      '<p class="pp-role">Role: Admin (creator accounts come later). They sign in with this email and the old HQ password the first time, then make their own.</p>' +
      '<button type="submit" class="pp-btn main"' + busy("add") + ">" + (ppl.busy === "add" ? "Adding…" : "Add them") + "</button>" + ppMsgs("add") + "</form>";
    /* 3. Sign everyone out (Luke only, once his email is saved) */
    if (owner && ppl.list !== null) {
      var ready = !!(mine && mine.email);
      h += '<div class="pp-box' + (ppl.armOut ? " warn" : "") + '"><h3>' + (ppl.emailOnly ? "Sign everyone out" : "Step 3. Sign everyone out") + "</h3>" +
        "<p>" + (ppl.emailOnly ? "Email logins only" + (ppl.signedOutAt ? " since " + esc(new Date(ppl.signedOutAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) : "") + ". You can press it again: everyone is signed out again." : ready ? "After this the shared password alone opens nothing." : "Save your email first (step 1), so you can still sign in afterwards.") + "</p>";
      if (ppl.armOut) h += "<p><b>" + esc(L.signOutConfirm()) + '</b></p><button type="button" class="pp-btn main" data-ppoutyes="1"' + busy("out") + ">" + (ppl.busy === "out" ? "Signing everyone out…" : "Yes, sign everyone out") + '</button> <button type="button" class="pp-btn" data-ppoutno="1">Not now</button>';
      else h += '<button type="button" class="pp-btn" data-ppout="1"' + (ready ? "" : " disabled") + ">Sign everyone out and use email logins only</button>";
      h += ppMsgs("out") + "</div>";
    }
    return h;
  }
  /* every input in People keeps what was typed when the sheet is drawn again */
  function drawPeople() {
    var keep = document.activeElement && document.activeElement.id, vals = {};
    var ins = $("peopleBody").querySelectorAll("input[id]");
    for (var i = 0; i < ins.length; i++) vals[ins[i].id] = ins[i].value;
    $("peopleBody").innerHTML = peopleHtml();
    Object.keys(vals).forEach(function (k) { if ($(k) && vals[k] !== "") $(k).value = vals[k]; });
    if (keep && $(keep)) focusQuiet(keep);
    /* the answer to the last tap, brought into view once (6 Dec 2026, review) */
    if (ppl.scroll) {
      ppl.scroll = false;
      var m = $("peopleBody").querySelector(".pp-msg");
      if (m && m.scrollIntoView) m.scrollIntoView({ block: "nearest" });
    }
  }
  function focusQuiet(id) { var el = $(id); if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  /* a check on this device failed: say it in that box and put the cursor back without scrolling it away */
  function ppSay(at, err, field) { ppl.at = at; ppl.err = err; ppl.ok = ""; ppl.how = ""; ppl.link = null; ppl.scroll = true; drawPeople(); if (field) focusQuiet(field); }
  function loadPeople() {
    var read = ++peopleRead;
    return getJSON("/api/admin/people" + PQ).then(function (r) {
      if (read !== peopleRead || $("peopleSheet").hidden) return;
      if (r.s === 200 && r.j && Array.isArray(r.j.people)) {
        ppl.list = r.j.people; ppl.emailOnly = !!r.j.emailOnly; ppl.signedOutAt = r.j.signedOutAt || ""; ppl.canChange = !!r.j.canChange;
        if (r.j.me) setMe(r.j.me);
      }
      else { ppl.list = ppl.list || []; ppl.at = ""; ppl.err = (r.j && r.j.error) || "Couldn't read People (" + r.s + ")."; ppl.scroll = true; }
      drawPeople();
    }, function () { if (read !== peopleRead || $("peopleSheet").hidden) return; ppl.list = ppl.list || []; ppl.at = ""; ppl.err = "No connection. Try again."; ppl.scroll = true; drawPeople(); });
  }
  function openPeople() {
    peopleFrom = document.activeElement;
    var hs = $("healthSheet"); if (hs && !hs.hidden) { peopleFrom = $("healthBtn"); hs.hidden = true; $("healthBtn").setAttribute("aria-expanded", "false"); }
    ppl.err = ""; ppl.ok = ""; ppl.arm = ""; ppl.armClear = ""; ppl.armCalendar = ""; ppl.armOut = false; ppl.how = ""; ppl.change = false; ppl.at = ""; ppl.link = null;
    $("peopleSheet").hidden = false; $("scrim").hidden = false;
    drawPeople(); loadPeople();
    checkVersion(function () { if (!$("peopleSheet").hidden) drawPeople(); }, true);
    $("peopleClose").focus();
  }
  function closePeople() {
    if ($("peopleSheet").hidden) return;
    peopleRead++;
    $("peopleSheet").hidden = true; $("scrim").hidden = true;
    ppl.link = null; ppl.how = "";
    if (peopleFrom && peopleFrom.focus) peopleFrom.focus();
  }
  function peopleSend(path, body, busy, at, done) {
    ppl.busy = busy; ppl.at = at; ppl.err = ""; ppl.ok = ""; ppl.how = ""; ppl.link = null; drawPeople();
    var stateAtSend = ppl;
    peopleRead++;
    return postJSON("/api/admin/" + path + PQ, body).then(function (r) {
      if (stateAtSend !== ppl) return;
      ppl.busy = ""; ppl.scroll = true;
      if (r.j && r.j.sample) { ppl.err = "Sample: nothing is saved."; drawPeople(); return; }
      if (r.s !== 200 || !r.j || !r.j.ok) { ppl.err = (r.j && r.j.error) || "Couldn't save that (" + r.s + "). Nothing changed."; drawPeople(); return; }
      if (done(r.j) === false) return;
      loadPeople();
    }, function () { if (stateAtSend !== ppl) return; ppl.busy = ""; ppl.scroll = true; ppl.err = "No connection. Nothing changed."; drawPeople(); });
  }
  /* who is logged in is asked for when the Sources panel opens (and comes with the login and the 2-minute session
     touch), never on opening HQ: the first answers stay the four the tabs read (tests/hq-speed-page.test.mjs) */
  $("healthBtn").addEventListener("click", function () { if (!me) loadMe(); if (!suite) drawAbout(); });
  $("peopleBtn").addEventListener("click", openPeople);
  $("peopleClose").addEventListener("click", closePeople);
  $("scrim").addEventListener("click", closePeople);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !$("peopleSheet").hidden) closePeople(); });
  $("peopleBody").addEventListener("submit", function (ev) {
    var id = ev.target.id;
    if (id !== "ppForm" && id !== "ppOwnerForm" && id !== "ppChangeForm") return;
    ev.preventDefault();
    if (id === "ppOwnerForm") {
      var mail = $("ppOwnerEmail").value.trim(), had = ownerRow(), ownCur = $("ppOwnerCur") ? $("ppOwnerCur").value : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { ppSay("owner", "Write the email you'll sign in with.", "ppOwnerEmail"); return; }
      if (had && had.hasPassword && had.email !== mail.toLowerCase() && !ownCur) { ppSay("owner", "Type your own password to change your email.", "ppOwnerCur"); return; }
      peopleSend("people/owner", ownCur ? { email: mail, current: ownCur } : { email: mail }, "owner", "owner", function () {
        if ($("ppOwnerCur")) $("ppOwnerCur").value = "";
        ppl.ok = had && had.hasPassword ? "Saved. Sign in with " + mail + " and your own password from now on." : "Saved. Sign in with " + mail + " from now on (the old HQ password the first time).";
      });
      return;
    }
    if (id === "ppChangeForm") {
      var cur = $("ppCur").value, a = $("ppNew1").value, b = $("ppNew2").value, bad = L.newPasswordProblem(a, b);
      if (!cur) { ppSay("change", "Write your current password.", "ppCur"); return; }
      if (bad) { ppSay("change", bad, bad.indexOf("same") >= 0 ? "ppNew2" : "ppNew1"); return; }
      peopleSend("password/change", { current: cur, password: a }, "change", "change", function () {
        ppl.change = false; ["ppCur", "ppNew1", "ppNew2"].forEach(function (k) { if ($(k)) $(k).value = ""; });
        ppl.ok = "Your password is changed. Your other phones, Macs and apps are signed out; this one stays signed in.";
      });
      return;
    }
    var name = $("ppName").value.trim(), email = $("ppEmail").value.trim();
    if (!name) { ppSay("add", "Write their name.", "ppName"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { ppSay("add", "Write the email they'll log in with.", "ppEmail"); return; }
    peopleSend("people", { name: name, email: email, role: "admin" }, "add", "add", function (j) {
      ppl.how = j.how || ""; ppl.link = null;
      $("ppName").value = ""; $("ppEmail").value = "";
    });
  });
  $("peopleBody").addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("button");
    if (!t) return;
    var attr = function (k) { return t.getAttribute(k); };
    if (t.hasAttribute("data-ppreload")) { try { location.reload(); } catch (e) {} return; }
    if (t.hasAttribute("data-ppcopy") && ppl.link) { copyText(ppl.link.url, function () { ppl.link.copied = true; drawPeople(); }); return; }
    if (t.hasAttribute("data-ppcancelcal")) { ppl.armCalendar = ""; drawPeople(); return; }
    /* 2 Jan 2027: Owner rights (Luke only; the server checks again) */
    if (t.hasAttribute("data-ppcono")) { ppl.armCo = ""; drawPeople(); return; }
    if (t.hasAttribute("data-ppco") && me && me.owner && !me.coOwner && !sample && !ppl.busy) {
      ppl.armCo = attr("data-ppco"); ppl.arm = ""; ppl.armClear = ""; ppl.armCalendar = ""; drawPeople(); return;
    }
    if (t.hasAttribute("data-ppcoyes") && me && me.owner && !me.coOwner && !sample && !ppl.busy) {
      var co = (ppl.list || []).find(function (x) { return x.id === attr("data-ppcoyes"); }), give = attr("data-on") === "yes";
      if (!co || co.owner || co.you || ppl.armCo !== co.id || !!co.coOwner === give) return;
      ppl.armCo = "";
      peopleSend("people/coowner", { id: co.id, on: give }, co.id, "row:" + co.id, function (j) { ppl.ok = L.coOwnerDone(j.person); });
      return;
    }
    if (t.hasAttribute("data-ppcalendar") && me && me.owner && !sample && !ppl.busy) {
      ppl.armCalendar = attr("data-ppcalendar"); ppl.arm = ""; ppl.armClear = ""; drawPeople(); return;
    }
    if (t.hasAttribute("data-ppconfirmcal") && me && me.owner && !sample && !ppl.busy) {
      var target = (ppl.list || []).find(function (x) { return x.id === attr("data-ppconfirmcal"); });
      var allow = attr("data-allow") === "yes";
      if (!target || target.owner || target.disabled || target.you || ppl.armCalendar !== target.id || !!target.scheduleOwn === allow) return;
      ppl.armCalendar = "";
      peopleSend("people/calendar", { id: target.id, allowed: allow }, target.id, "row:" + target.id, function (j) {
        ppl.ok = j.person.name + (j.person.scheduleOwn ? " can schedule their own uploads." : " no longer has access to New post.");
      });
      return;
    }
    if (t.hasAttribute("data-ppreset")) {
      var p = (ppl.list || []).filter(function (x) { return x.id === attr("data-ppreset"); })[0];
      peopleSend("people/reset", { id: attr("data-ppreset") }, attr("data-ppreset"), "row:" + attr("data-ppreset"), function (j) { ppl.how = ""; ppl.link = { name: (j.person && j.person.name) || (p && p.name) || "them", url: j.link, copied: false }; });
      return;
    }
    if (t.hasAttribute("data-ppoff")) { ppl.arm = attr("data-ppoff"); ppl.armClear = ""; drawPeople(); return; }
    if (t.hasAttribute("data-ppoffno")) { ppl.arm = ""; drawPeople(); return; }
    if (t.hasAttribute("data-ppoffyes")) { var id = attr("data-ppoffyes"); peopleSend("people/disable", { id: id, disabled: true }, id, "row:" + id, function (j) { ppl.arm = ""; ppl.ok = j.person.name + " is turned off and logged out everywhere."; }); return; }
    if (t.hasAttribute("data-ppon")) { var on = attr("data-ppon"); peopleSend("people/disable", { id: on, disabled: false }, on, "row:" + on, function (j) { ppl.ok = j.person.name + " can log in again with their password."; }); return; }
    /* 6 Dec 2026 (A1b): Reset password (someone else), Change my password, Sign everyone out */
    if (t.hasAttribute("data-ppclear")) { ppl.armClear = attr("data-ppclear"); ppl.arm = ""; drawPeople(); return; }
    if (t.hasAttribute("data-ppclearno")) { ppl.armClear = ""; drawPeople(); return; }
    if (t.hasAttribute("data-ppclearyes")) { var cid = attr("data-ppclearyes"), was = (ppl.list || []).find(function (x) { return x.id === cid; }); peopleSend("people/clear", { id: cid }, cid, "row:" + cid, function (j) { ppl.armClear = ""; ppl.link = null; ppl.how = j.how || ""; ppl.ok = j.person.name + " is signed out everywhere." + (was && was.coOwner && !j.person.coOwner ? " Owner rights are off until they make their new password; give them again then." : ""); }); return; }
    if (t.hasAttribute("data-ppchange")) { ppl.change = true; ppl.err = ""; ppl.ok = ""; drawPeople(); if ($("ppCur")) $("ppCur").focus(); return; }
    if (t.hasAttribute("data-ppchangeno")) { ppl.change = false; drawPeople(); return; }
    if (t.hasAttribute("data-ppout")) { ppl.armOut = true; drawPeople(); return; }
    if (t.hasAttribute("data-ppoutno")) { ppl.armOut = false; drawPeople(); return; }
    if (t.hasAttribute("data-ppoutyes")) {
      peopleSend("people/signout-all", {}, "out", "out", function () {
        /* this device is signed out too (the answer cleared its cookie): straight to the login, email required */
        ppl.armOut = false; setLoginMode(true);
        forget(); setMe(null); closePeople(); showLogin("Everyone is signed out. Sign in with your email: the old HQ password the first time, then make your own.");
        return false;
      });
      return;
    }
  });
  /* any 401 / 503 from any of the three answers lands here.
     One endpoint saying "not logged in" is not a sign-out (18 Nov 2026: phones were dropped after a
     few minutes when a single answer 401'd). getJSON already retries that call once. Two different
     answers, or the same one twice in a refresh, is a real sign-out. The password stays in the form. */
  var denied = {};
  function authFail(res) {
    // The session and scoped reads already retry a missing cookie once.
    if (suite && (res.s === 401 || res.s === 403)) {
      showLogin(res.s === 403 ? "This login does not have access to HQ." : "");
      return true;
    }
    if (res.s === 401) {
      var path = String(res.u || "").split("?")[0];
      denied[path] = (denied[path] || 0) + 1;
      if (Object.keys(denied).length < 2 && denied[path] < 2) return false;
      if (!$("shell").hidden) noteSignout("401", res.u);
      showLogin("");
      return true;
    }
    if (res.s === 503 && /ADMIN_KEY/.test((res.j && res.j.error) || "")) { showLogin("The password isn't set on Netlify yet (ADMIN_KEY)."); return true; }
    return false;
  }

  /* ---------- loading: three answers in parallel, each drawn as it lands ---------- */
  var EVERY = 5 * 60 * 1000, timer = null, lastRefresh = 0, sheetProblem = "";
  /* when HQ's own data last answered with a good login (the sheet or the overview, 200): the HQ apps
     take "logged in" from this, never from another answer (js/hq-app.js, 12 Nov 2026) */
  var dataOkAt = 0, sheetNetAt = 0, ovNetAt = 0;
  function start() {
    // When a second person signs in, start with a fresh document. A previous
    // account's in-memory media and delayed requests must not cross sessions.
    if(signedOutOfSuite){location.reload();return;}
    started = true;
    /* never a blank black page: a device that has numbers kept (so it was logged in) gets the shell
       at once; a first visit sees "Loading…" until the first answer says who it is */
    var known = !suite && !!(kept("bs_hq_last_sheet") || kept("bs_hq_last_ov") || kept("bs_hq_last_staff"));
    if (!known) $("boot").hidden = !$("shell").hidden;
    $("sample").hidden = !sample;
    syncRangeSelects();
    /* 30 Nov 2026 (speed): the kept copies are drawn BEFORE the shell is shown, Home included, so the page comes
       on already drawn and has its entrance once (it used to come on as placeholders and be filled in after) */
    if (!suite) drawKept();
    if (known) showShell();
    refresh();
    clearInterval(timer);
    timer = setInterval(function () { if (!document.hidden) refresh(); }, EVERY);
    /* while the page is open, touch the login cookie so a phone does not drop it mid-task.
       Still the same HttpOnly cookie: nothing readable is stored here. */
    clearInterval(keepalive);
    keepalive = setInterval(function () {
      if (document.hidden || $("shell").hidden) return;
      var read = ++ownerRead;
      getJSON("/api/admin/session").then(inVisit(function (r) {
        if (read !== ownerRead) return;
        if (suite && r && r.s===200 && r.j && r.j.me && r.j.me.role!=="admin") authFail({s:403});
        else if (r && (r.s === 401 || suite && r.s===403)) authFail(r);
        else if (r && r.s === 200 && r.j && r.j.me) setMe(r.j.me);
      }), function () {});
    }, 2 * 60 * 1000);
  }
  /* 26 Nov 2026 (Luke: "it loads kinda slowly when you go to the needs you page"): on opening, this device's last
     good answers are drawn AT ONCE (Needs you, Today, Team…), and the fresh ones replace them as they land.
     Before, every section showed grey placeholders until the network answered. The header says "updating…"
     until then. Never in the sample; logging out forgets the copies (bs_hq_last_*). */
  function drawKept() {
    if (sample) return;
    var ks = kept("bs_hq_last_sheet"), ko = kept("bs_hq_last_ov", rangeQuery().toString()), any = false;
    if (ks && !sheet && ks.j.connected) { sheet = ks.j; any = true; try { drawSheet(); } catch (e) { drewBadly("the kept sheet", e); } }
    if (ko && !ov) { ov = ko.j; any = true; try { drawOverview(); } catch (e) { drewBadly("the kept page numbers", e); } }
    if (window.HQStaff && window.HQStaff.showKept) { try { if (window.HQStaff.showKept()) any = true; } catch (e) { drewBadly("the kept desk", e); } }
    /* 30 Nov 2026: the last Instagram read too (Home's best post), and Home itself: it is drawn from these copies */
    var ki = kept("bs_hq_last_ig");
    if (ki && !ig) { ig = ki.j; any = true; try { drawInstagram(); } catch (e) { drewBadly("the kept Instagram read", e); } }
    if (any) { $("when").textContent = "updating…"; drawHome(); }
  }
  /* 30 Nov 2026 (speed): Home (js/hq-phone.js) is drawn the moment an answer it uses has been drawn: the desk
     (questions, notifications), the sheet (followers), Instagram (the best post), the page numbers (alerts,
     covers). It used to be drawn only once EVERY answer of the refresh was back, so Home waited for the slowest
     one. A draw with nothing new changes nothing on the page (HQPhone.draw is quiet). "hq:landed" tells
     js/hq-motion.js that the first numbers are on the page. */
  function drawHome() {
    var P = window.HQPhone;
    if (P && P.draw) { try { P.draw(); } catch (e) { drewBadly("Home", e); } }
  }
  function landed() {
    drawHome();
    try { document.dispatchEvent(new CustomEvent("hq:landed")); } catch (e) {}
  }
  /* which view is on screen: a tab's id, or "workspace" while Social Farm or Label covers the tabs */
  function viewNow() {
    var b = document.body;
    return b.classList.contains("ws-on") ? "workspace" : (b.getAttribute("data-view") || "today");
  }
  /* every 5 minutes while the page is on screen; coming back after longer than that refreshes at once */
  document.addEventListener("visibilitychange", function () { if (!document.hidden && started && Date.now() - lastRefresh > EVERY) refresh(); });

  /* 30 Nov 2026 (Luke: "my phone still has 8 notifications so it didnt sync": the phone app was still showing an HQ
     from before two deploys, because an app kept in memory never reloads its page). HQ checks the version that is
     live (the hash in hq-sw.js, the same one on every script url) when it comes back on screen and at each refresh.
     A different one means a new HQ is out: the page reloads itself the next time it comes back on screen, or at
     once when nothing is being typed and it has only just come back. Never in the sample, never mid-typing. */
  var myVersion = (function () {
    var el = document.querySelector('script[src*="hq-lib.js?v="]');
    var m = el && /[?&]v=([0-9a-f]+)/.exec(el.getAttribute("src") || "");
    return m ? m[1] : "";
  })();
  var versionAt = 0, newVersion = "";
  function typing() {
    if (window.HQCalendar?.busy()) return true;
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || "")) return true;
    return [].some.call(document.querySelectorAll("textarea"), function (t) { return !!String(t.value || "").trim() && t.offsetParent !== null; });
  }
  function reloadIfNew() {
    if (!newVersion || typing()) return false;
    var desk = window.HQStaff;
    if (desk && desk.pendingEdits && desk.pendingEdits()) return false;
    /* 28 Dec 2026 (HQ audit): never under Farm work in progress (a story or video being sent, an open move, edit or
       options form, a profile draft) or an open dialog: the reload waits for the next time HQ comes back on screen */
    var farm = window.HQEdits;
    if (farm && farm.busy && farm.busy()) return false;
    if (document.querySelector("dialog[open]")) return false;
    try { location.reload(); } catch (e) {}
    return true;
  }
  /* 2 Jan 2027 (review): opening People always asks (force), so a deploy in the last minute is never missed there;
     the other checks keep the one-a-minute limit */
  function checkVersion(then, force) {
    if (sample || !myVersion || !window.fetch || (!force && Date.now() - versionAt < 60000)) return;
    versionAt = Date.now();
    fetch("/hq-sw.js?check=" + versionAt, { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = /var V = "([0-9a-f]+)"/.exec(t || "");
      if (!m || m[1] === myVersion) return;
      newVersion = m[1];
      try { if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (g) { if (g) g.update(); }, function () {}); } catch (e) {}
      if (then) then();
    }, function () {});
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (reloadIfNew()) return;
    checkVersion(reloadIfNew);
  });
  document.addEventListener("hq:refreshed", function () { checkVersion(null); });
  // Verify the live session first. Never boot with a cached desk or request the
  // old board. A second 401 is already checked by getJSON, including on mobile.
  var suiteRead = 0;
  function refreshSuite() {
    var ticket = ++suiteRead, read = ++ownerRead, startedAt = lastRefresh = Date.now(), at = visit;
    var M = window.HQMotion;
    if (M && M.busy) M.busy(true);
    function current() { return ticket === suiteRead && at === visit; }
    function unavailable() {
      if (!current()) return;
      if (!$("shell").hidden) {
        $("netBar").hidden = false;
        $("netMsg").textContent = "Couldn’t refresh HQ. Showing the last results.";
      } else {
        $("boot").hidden = false;
        $("boot").innerHTML = 'Couldn’t reach HQ. <button class="copybtn" type="button" id="sessionRetry">Try again</button>';
        $("sessionRetry").onclick = refresh;
      }
    }
    return getJSON("/api/admin/session").then(function(res) {
      if (!current()) return;
      if (res.s === 401 || res.s === 403 || res.s === 200 && res.j && res.j.me && res.j.me.role !== "admin") {
        showLogin(res.s === 403 || res.s === 200 ? "This login does not have access to HQ." : "");
        return;
      }
      if (res.s !== 200 || !res.j || !res.j.me) { unavailable(); return; }
      if (read === ownerRead) setMe(res.j.me);
      $("netBar").hidden = true;
      showShell();
      document.dispatchEvent(new CustomEvent("hq:refreshed", {detail:{ loggedIn:true, startedAt:startedAt }}));
      document.dispatchEvent(new CustomEvent("hq:landed"));
    }, unavailable).finally(function() { if (ticket === suiteRead && M && M.busy) M.busy(false); });
  }
  function refresh() {
    if (suite) return refreshSuite();
    denied = {};
    var at = visit, startedAt = lastRefresh = Date.now();
    /* 28 Nov 2026 (motion): the thin line at the top runs while the answers are on their way: the button, the
       5-minute refresh, Retry and coming back to the page all pass through here, and all end in after() */
    var M = window.HQMotion;
    if (M && M.busy) M.busy(true);
    /* the board may be the only answer that came back: Today still says what it knows */
    var after = function () {
      if (M && M.busy) M.busy(false);
      if (at !== visit) return;
      drawDataHealth(); if (sheet || ov) drawSince(); else drawBriefing();
      /* the HQ apps (js/hq-app.js, 12 Nov 2026): the answers are in. loggedIn = HQ's own data answered
         with a good login during THIS refresh and the login form isn't showing; startedAt lets the page
         drop a refresh that began before a Log out */
      var loggedIn = dataOkAt >= startedAt && $("login").hidden;
      /* 30 Nov 2026 (clears sync): sheetOk / ovOk = that answer came from the network during THIS refresh (not
         a kept copy, not an older one): js/hq-phone.js only tells the desk an alert went away when both are */
      try { document.dispatchEvent(new CustomEvent("hq:refreshed", { detail: { loggedIn: loggedIn, startedAt: startedAt, sheetOk: sheetNetAt >= startedAt, ovOk: ovNetAt >= startedAt } })); } catch (e) {}
    };
    /* 30 Nov 2026 (speed): only what the view on screen needs, in the order Home needs it: the desk and the
       sheet first (questions, notifications, followers), Instagram and the page numbers right after. The Pages
       numbers (/api/admin/data, the slowest answer) are asked for only while Pages is on screen, and then first
       (a link straight to #pages); otherwise they are marked old and asked for when Pages is shown. */
    var P = window.HQPages, view = viewNow(), asks = [];
    if (P && view === "pages") asks.push(P.reload()); else if (P && P.stale) P.stale();
    asks.push(window.HQStaff ? window.HQStaff.reload() : null, loadSheet());
    /* while Social Farm or Label covers the tabs, the desk and the sheet are still asked for at once (the login,
       the red number, the app's badge); Instagram and the page numbers, which only the covered tabs read, go
       once those two are back, so they are not beside what the workspace itself is asking for */
    if (view === "workspace" && window.HQWorkspace && window.HQWorkspace.focused) {
      // Retain the two independent session checks and refresh events used by the app.
      return Promise.all(asks).then(after, after);
    }
    if (view === "workspace") {
      var rest = inVisit(function () { return Promise.all([loadInstagram(), loadOverview()]); });
      return Promise.all(asks).then(rest, rest).then(after, after).then(warmLater);
    }
    asks.push(loadInstagram(), loadOverview());
    return Promise.all(asks).then(after, after).then(warmLater);
  }
  /* Once, after the first answers are drawn and the browser has nothing to do: the Pages numbers, so the tab
     opens on fresh numbers. Never beside the first requests, not on a connection set to save data, and not
     while another workspace covers the tabs. */
  var warmed = false;
  function whenIdle(go, ms) { if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, ms || 1200); }
  function warmLater() {
    if (!started || $("shell").hidden) return;
    /* a later refresh: the other ranges are asked for again only when their copies are half an hour old */
    if (warmed) { if (prefetchAt) whenIdle(prefetchRanges); return; }
    warmed = true;
    var go = function () {
      var P = window.HQPages, c = navigator.connection;
      if (!P || !P.warm || !started || $("shell").hidden || (c && c.saveData) || viewNow() === "workspace") return;
      var next = function () { whenIdle(prefetchRanges); };
      Promise.resolve(P.warm()).then(next, next);
    };
    whenIdle(go);
  }
  /* 30 Nov 2026 (range speed): once the first view has drawn and the browser is idle, the OTHER ranges are asked
     for ahead (Today, Yesterday, 7 days, 30 days, All time), one request at a time, the page numbers first and
     then the picked page's, and kept (rangeKeep). So the first switch to any of them already has numbers to
     draw. Not on a connection set to save data, not while a workspace covers the tabs, and at most every 30
     minutes (a copy under 5 minutes old is not asked for again). Nothing is drawn by this. */
  var PRESETS = ["today", "yesterday", "7d", "30d", "all"], prefetchAt = 0, AHEAD_EVERY = 30 * 60 * 1000, AHEAD_FRESH = 5 * 60 * 1000;
  function prefetchRanges() {
    var c = navigator.connection;
    if (!started || $("shell").hidden || (c && c.saveData) || viewNow() === "workspace") return;
    if (prefetchAt && Date.now() - prefetchAt < AHEAD_EVERY) return;
    prefetchAt = Date.now();
    var at = visit;
    var list = PRESETS.filter(function (r) { return r !== state.range; }), i = 0;
    var step = function () {
      if (at !== visit || !started || $("shell").hidden) return;
      if (i >= list.length) { if (window.HQPages && window.HQPages.ahead) window.HQPages.ahead(list); return; }
      var q = rangeQuery(list[i++]).toString(), k = rangeKept("ov", q);
      if (k && Date.now() - k.at < AHEAD_FRESH) return step();
      askOverview(q).then(step, step);
    };
    step();
  }

  /* ---------- the last good numbers, kept on this device for offline ("as of <time>") ---------- */
  function keep(key, q, j) { if (sample) return; try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), q: q, j: j })); } catch (e) {} }
  function kept(key, q) { if (sample) return null; try { var v = JSON.parse(localStorage.getItem(key) || "null"); return v && v.j && (q == null || v.q === q) ? v : null; } catch (e) { return null; } }
  /* ---------- each range's last answer (30 Nov 2026, range speed) ----------
     kind "ov" (the page numbers) or "pages" (one page's numbers); q = the request's own query, so a range, a page
     and "Show everyone" each have their copy. In memory for this visit, and on this device (localStorage
     "bs_hq_last_r:<kind>:<q>", swept by Log out with every bs_hq_last_*): the newest RANGE_MAX of a kind, the
     oldest dropped first, and dropped at once if the device says its storage is full. The sample keeps them in
     memory only. */
  var RK = "bs_hq_last_r:", RIDX = "bs_hq_last_ridx", RANGE_MAX = { ov: 8, pages: 8 }, rmem = {};
  function rangeIndex() { try { return JSON.parse(localStorage.getItem(RIDX) || "{}") || {}; } catch (e) { return {}; } }
  function rangeTrim(kind, max, keepKey) {
    try {
      var idx = rangeIndex(), pre = RK + kind + ":", mine = [], i, k;
      for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k && k.indexOf(pre) === 0 && k !== keepKey) mine.push(k); }
      mine.sort(function (a, b) { return (idx[a] || 0) - (idx[b] || 0); }); /* one the list does not know is the oldest */
      while (mine.length > max - 1) { var gone = mine.shift(); localStorage.removeItem(gone); delete idx[gone]; }
      localStorage.setItem(RIDX, JSON.stringify(idx));
    } catch (e) {}
  }
  function rangeKeep(kind, q, j) {
    var rec = { at: Date.now(), q: q, j: j };
    rmem[kind + "|" + q] = rec;
    if (sample) return;
    var key = RK + kind + ":" + q, text;
    try { text = JSON.stringify(rec); } catch (e) { return; }
    try { var idx = rangeIndex(); idx[key] = rec.at; localStorage.setItem(RIDX, JSON.stringify(idx)); } catch (e) {}
    try { localStorage.setItem(key, text); }
    catch (e) { rangeTrim(kind, 2, key); try { localStorage.setItem(key, text); } catch (x) {} }
    rangeTrim(kind, RANGE_MAX[kind] || 8, key);
  }
  function rangeKept(kind, q) {
    var m = rmem[kind + "|" + q];
    if (m) return m;
    if (sample) return null;
    try { var v = JSON.parse(localStorage.getItem(RK + kind + ":" + q) || "null"); if (v && v.j && v.q === q) { rmem[kind + "|" + q] = v; return v; } } catch (e) {}
    return null;
  }
  /* an answer without the parts that change on every read (when it was made, how long ago Meta was read): two
     answers with the same numbers give the same text, so the page is not drawn again for nothing */
  function stable(j) {
    try {
      return JSON.stringify(j, function (k, v) {
        if (k === "generated" || k === "agoMs" || k === "fetched") return undefined;
        if (k === "metaKey" && v) return v.state;
        return v;
      });
    } catch (e) { return ""; }
  }
  var net = {}; /* part -> { msg, asOf } */
  function hhmm(at) { return new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }); }
  function netState(part, msg, asOf) {
    if (msg) net[part] = { msg: msg, asOf: asOf || null }; else delete net[part];
    var parts = Object.keys(net), bar = $("netBar");
    bar.hidden = !parts.length;
    if (!parts.length) { $("dot").className = "livedot"; return; }
    /* a side section failing (Pages, the desk) must not paint the whole app Offline while the sheet is fine */
    var core = parts.filter(function (k) { return k === "sheet" || k === "ov"; });
    var offline = core.length > 0 && core.every(function (k) { return net[k].msg === "offline"; });
    if (!core.length && parts.every(function (k) { return net[k].msg === "offline"; })) {
      bar.hidden = true; $("dot").className = "livedot"; return;
    }
    var asOf = parts.map(function (k) { return net[k].asOf; }).filter(Boolean).sort()[0];
    bar.className = "netbar" + (offline ? " offline" : "");
    $("netMsg").textContent = offline ? (asOf ? "Offline · showing the numbers as of " + hhmm(asOf) + " SP" : "Offline · no numbers saved on this device yet")
      : parts.map(function (k) { return net[k].msg === "offline" ? "" : net[k].msg; }).filter(Boolean).join(" ") + (asOf ? " Showing the numbers as of " + hhmm(asOf) + " SP." : "");
    $("dot").className = "livedot off";
    $("when").textContent = offline ? "offline" : "problem";
  }
  $("retry").addEventListener("click", function () { refresh(); });
  if (suite) {
    // Drop legacy, per-device private page copies only. Keep drafts, preferences
    // and version checks. Do not mount the retired artist listeners.
    try {
      ["sheet","staff","ig","ov"].forEach(function(k){ localStorage.removeItem("bs_hq_last_"+k); });
    } catch (e) {}
    window.HQ = {suite:true, sample:sample, esc:esc, fmt:fmt, money:money, day:day, ago:ago,
      getJSON:getJSON, postJSON:postJSON, authFail:authFail, loadMe:loadMe, copyText:copyText,
      refresh:refresh, link:link, stack:stack, me:me};
    document.addEventListener("DOMContentLoaded", start);
    return;
  }

  /* v18 (21 Nov 2026, Forge: "Offline as of 20:23 SP" on every screen while online): a section that fails to
     DRAW is not the network. Only a request that got no answer says Offline; a drawing error is logged. */
  function drewBadly(part, e) {
    try { console.error("HQ: drawing " + part + " failed", e); } catch (x) {}
  }
  function loadSheet() {
    var at = visit, read = ++sheetRead, answered = false;
    return getJSON("/api/hq/data" + (sample ? "?sample=1" : "")).then(function (res) {
      if (at !== visit || read !== sheetRead) return;
      answered = true;
      if (authFail(res)) return;
      if (res.s === 200) dataOkAt = Date.now();
      showShell();
      $("sample").hidden = !sample;
      if (res.s !== 200) {
        var old = kept("bs_hq_last_sheet");
        if (old) { sheet = old.j; drawSheet(); landed(); }
        sheetProblem = "Couldn't load (" + res.s + ")";
        netState("sheet", "Couldn't load the sheet numbers (" + res.s + ").", old && old.at);
        return;
      }
      netState("sheet", null);
      if (res.j.error) { sheetProblem = "Can't be read: " + res.j.error; offSheet("Couldn't read the sheet: " + res.j.error + "."); return; }
      if (!res.j.connected) { sheetProblem = "Not connected (" + (res.j.need || []).join(", ") + " missing on Netlify)"; offSheet("The sheet sections read the bots' \"BADSCANDAL HQ\" sheet. Still to add on Netlify: " + (res.j.need || []).join(" and ") + "."); return; }
      sheetProblem = "";
      $("sheetOff").hidden = true;
      sheet = res.j; sheetNetAt = Date.now();
      keep("bs_hq_last_sheet", "", sheet);
      drawSheet();
      landed();
    }).catch(function (e) {
      if (at !== visit || read !== sheetRead) return;
      if (answered) { drewBadly("the sheet", e); return; }
      /* no answer at all (offline, or the request died): ALWAYS show the shell, with the last good
         numbers if this device has them, else the "Offline · no numbers saved" line. Never black. */
      var old = kept("bs_hq_last_sheet");
      showShell();
      if (old && !sheet) { sheet = old.j; drawSheet(); landed(); }
      netState("sheet", "offline", old && old.at);
    });
  }
  function offSheet(msg) {
    sheet = null;
    $("sheetOff").hidden = false; $("sheetOffMsg").textContent = msg;
    /* 29 Nov 2026 (Home): the Growth & Fans tab is gone, with its error lines, its list and the fan table */
    ["errToday", "errSongs", "errReleases", "errTeam"].forEach(function (id) { $(id).hidden = true; });
    $("relList").innerHTML = '<p class="empty">This fills in once the sheet is connected.</p>';
    ["teamTable", "taskTable"].forEach(function (id) { setTable(id, ""); });
    $("teamSub").textContent = "";
    drawLive();
    drawSongs(); drawAdsTop();
    if (window.HQStaff) window.HQStaff.drawReleases(); /* the desk's releases don't need the sheet */
  }
  $("showSample").addEventListener("click", function () { location.search = "?sample=1"; });

  /* one request per range at a time, whoever asks (a switch, the refresh, asking ahead); every good answer is kept */
  var ovAsk = {}, ovShown = "";
  function askOverview(q) {
    if (ovAsk[q]) return ovAsk[q];
    var batch = ovAsk;
    return (batch[q] = getJSON("/api/admin/overview?" + q).then(function (res) {
      delete batch[q];
      if (batch !== ovAsk) return res;
      if (res.s === 200 && res.j) rangeKeep("ov", q, res.j);
      return res;
    }, function (e) { delete batch[q]; throw e; }));
  }
  /* the picked range's last answer, drawn at once (a switch). Home is drawn from it too, quietly. */
  function showKeptOverview() {
    var k = rangeKept("ov", rangeQuery().toString());
    if (!k) return false;
    ov = k.j;
    try { drawOverview(); } catch (e) { drewBadly("the kept page numbers", e); }
    drawHome();
    return true;
  }
  function loadOverview() {
    var q = rangeQuery().toString();
    /* the range may change while this is on its way (two quick picks, or the 5-minute refresh): an
       answer for an older range is dropped, the newer request draws */
    var stale = function () { return q !== rangeQuery().toString(); };
    var at = visit, answered = false;
    return askOverview(q).then(function (res) {
      if (at !== visit) return;
      answered = true;
      if (authFail(res)) return;
      if (res.s === 200) dataOkAt = Date.now();
      showShell();
      if (stale()) return;
      if (res.s !== 200) {
        var old = kept("bs_hq_last_ov", q);
        if (old) { ov = old.j; drawOverview(); }
        netState("ov", "Couldn't load the page numbers (" + res.s + ").", old && old.at);
        return;
      }
      netState("ov", null);
      /* the very numbers that are on the page (this range's kept copy, or the last refresh): nothing is drawn
         again, only the lines that tell the time */
      var same = !!ovShown && !!ov && stable(res.j) === ovShown;
      ov = res.j; ovNetAt = Date.now();
      keep("bs_hq_last_ov", q, ov);
      $("when").textContent = (sample ? "sample · " : "live · ") + hhmm(Date.now()) + " SP";
      if (same) drawDataHealth(); else drawOverview();
      landed();
    }).catch(function (e) {
      if (at !== visit) return;
      showShell();
      if (answered) { drewBadly("the page numbers", e); return; }
      if (stale()) return;
      var old = kept("bs_hq_last_ov", q);
      if (old) { ov = old.j; drawOverview(); }
      netState("ov", "offline", old && old.at);
    });
  }
  /* 28 Nov 2026 (HQ motion): the big numbers just drawn roll when they are new or changed (a new date range, the
     first numbers in); a redraw with the same numbers does nothing, and a hidden tab waits (js/hq-numbers.js) */
  function drawOverview() { ovShown = ""; drawBriefing(); drawSongs(); drawAdsTop(); drawDataHealth(); drawPickDot(); if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan(); ovShown = stable(ov); }

  /* ---------- Data health: Sheet, Meta, page counter, exchange rate (one dot in the header) ---------- */
  function drawAbout() {
    var box = $("hqAboutInfo"); if (!box) return;
    var a = window.HQApp || {}, info = [a.platform ? (a.platform === "ios" ? "iPhone" : "Mac") + " " + (a.version || "unknown version") + " · build " + (a.build || "unknown") : "Browser"];
    var s = document.querySelector && document.querySelector('script[src*="hq-edits.js?v="]');
    var revision = s && String(s.src).match(/[?&]v=([a-f0-9]+)/);
    info.push("Web " + (revision ? revision[1] : "unknown"));
    var at = sheet && (sheet.readAt || (sheet.health && sheet.health.sheetAt));
    info.push(at && isFinite(new Date(at).getTime()) ? "Sheet synced " + new Date(at).toLocaleString() : "Sheet sync unconfirmed");
    if (a.platform) {
      info.push(a.platform === "ios" ? "Save to Photos " + (a.saveVideo ? "available" : "unconfirmed") : "File picker " + (a.filePicker || "unconfirmed"));
      info.push("Notifications " + (a.notifications || "unconfirmed"));
    }
    box.textContent = info.join(" · ");
  }
  function drawDataHealth() {
    drawAbout();
    var H = window.HQStaff, o = { sheet: sheet, sheetProblem: sheetProblem, ov: ov, board: staffBoard(), boardProblem: H ? H.problem() : "" };
    var rows = window.HQLib.healthRows(o);
    var st = window.HQLib.healthState(rows);
    $("hDot").className = "hdot " + st;
    /* one line in the pill (24 Nov 2026): "Sources OK" / "Check sources" / "Sources partly read" */
    if ($("hWord")) $("hWord").textContent = st === "ok" ? "Sources OK" : st === "bad" ? "Check sources" : "Sources partly read";
    $("healthBtn").setAttribute("aria-label", "Data health: " + (st === "bad" ? "something needs attention" : st === "ok" ? "all fine" : "not everything read yet"));
    $("healthRows").innerHTML = rows.map(function (r) {
      return '<li class="' + r.state + '"><i class="' + r.state + '" aria-hidden="true"></i><b>' + esc(r.label) + "</b><span>" + esc(r.text) + "</span></li>";
    }).join("");
  }

  /* ---------- sheet errors: say so instead of looking empty ---------- */
  /* 24 Nov 2026, Luke: "lets fully remove the money section": no Royalties or Income tab, no Money section */
  /* 29 Nov 2026 (Home): the follower numbers are on Home, so a Growth error is said there; Fans has no page */
  var TAB_SECTIONS = { Growth: ["errToday"], Songs: ["errSongs"],
    Releases: ["errReleases", "errToday"], Tasks: ["errTeam", "errToday"], Spend: ["errAds"] };
  function drawSheetErrors() {
    var msgs = {};
    var errs = (sheet && sheet.sheetErrors) || {};
    Object.keys(errs).forEach(function (tab) {
      var e = errs[tab];
      var line = e.readable ? "Part of the " + tab + " tab can't be read: the sheet shows an error (" + e.first + " in " + e.cells + " cell" + (e.cells > 1 ? "s" : "") + "). The rest is shown."
        : tab + " can't be read: the sheet shows an error (" + e.first + "). Fix the tab in the sheet and it comes back here.";
      (TAB_SECTIONS[tab] || []).forEach(function (id) { (msgs[id] = msgs[id] || []).push(line); });
    });
    ["errToday", "errSongs", "errAds", "errReleases", "errTeam"].forEach(function (id) {
      $(id).hidden = !msgs[id]; $(id).textContent = (msgs[id] || []).join(" ");
    });
  }
  function broken(tab) { var e = sheet && sheet.sheetErrors && sheet.sheetErrors[tab]; return !!(e && !e.readable); }

  /* 26 Nov 2026: each tab draws on its own, so one that throws can't stop the others on that pass */
  function drawSheet() {
    [drawSheetErrors, drawToday, drawBriefing, drawSongs, drawAdsTop, drawReleases, drawTeam, drawDataHealth].forEach(function (draw) {
      try { draw(); } catch (e) { if (window.console) console.error("HQ: " + (draw.name || "a tab") + " couldn't be drawn", e); }
    });
    if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan(); /* 28 Nov 2026 (HQ motion): as in drawOverview */
  }

  /* ---------- Today ---------- */
  function capMessage(c) {
    /* 25 Nov 2026: Luke's call for this month (keep running past the stop line): amber, never red; spent, left and pace stay */
    if (c.status === "lukes_call") return L.capCallMessage(c);
    var msg = { ok: money(c.left, c.currency) + " left.", warn: "Getting close: past " + money(c.warn, c.currency) + ".", stop: "Past " + money(c.stop, c.currency) + ": every ad should be off for the rest of the month.", over: "OVER the cap. Every ad must be off now." }[c.status] || "";
    if (c.status === "ok" && c.perDay > 0) msg += " At " + money(c.perDay, c.currency) + " a day " + (c.stopDay ? "the " + fmt(c.stop) + " line comes around day " + c.stopDay + "." : "the month ends under the line.");
    if (c.override && c.overrideLine) msg += " " + c.overrideLine + ".";
    return msg;
  }
  function paintBar(c, fill, warn, stop) {
    var p = function (n) { return Math.min(100, (n / c.amount) * 100) + "%"; };
    $(fill).style.width = p(c.spent); $(warn).style.left = p(c.warn); $(stop).style.left = p(c.stop);
  }
  /* " · on time" only when nothing is late, blocked or warned about (A1, 17 Nov 2026) */
  function nextTrouble(t) {
    var bits = [];
    if (t.late) bits.push(t.late + " step" + (t.late > 1 ? "s" : "") + " late");
    if (t.blocked) bits.push(t.blocked + " blocked");
    if (t.warnings && !t.late) bits.push(t.warnings + " warning" + (t.warnings > 1 ? "s" : ""));
    return bits.length ? ' · <span class="attn">' + esc(bits.join(" · ")) + "</span>" : " · on time";
  }
  function drawToday() {
    var c = sheet.money.cap, call = c.status === "lukes_call", attn = c.status !== "ok" && !call;
    $("capMonth").textContent = monthName(c.month);
    $("todaySub").textContent = day(sheet.today);
    $("capTile").className = "t-card t-cap " + c.status;
    $("capSpent").innerHTML = esc(money(c.spent, c.currency)) + " <small>of " + esc(fmt(c.amount)) + "</small>";
    paintBar(c, "capFill", "capWarn", "capStop");
    var line = call ? c.overrideLine : { ok: money(c.left, c.currency) + " left", warn: "Past " + fmt(c.warn) + ": getting close", stop: "Past " + fmt(c.stop) + ": every ad should be off", over: "Over the cap: every ad must be off now" }[c.status] || "";
    var pace = c.status === "ok" && c.perDay > 0 ? (c.stopDay ? "At this pace the " + fmt(c.stop) + " line comes on the " + ordinal(c.stopDay) + "." : "On pace to stay under " + fmt(c.stop) + ".") : "";
    if (call) pace = L.capCallPace(c);
    $("capShort").innerHTML = '<b class="' + (attn ? "attn" : call ? "amber" : "") + '">' + esc(line) + "</b>" + (pace ? " · " + esc(pace) : "");
    var n = sheet.next;
    $("nextSong").textContent = broken("Releases") ? "Can't be read" : n ? n.song : "None set";
    $("nextMsg").innerHTML = broken("Releases") ? '<span class="attn">The Releases tab in the sheet shows an error.</span>' : n ? "<b>" + (n.daysToGo === 0 ? "Out today" : n.daysToGo + " day" + (n.daysToGo === 1 ? "" : "s")) + "</b> · " + esc(day(n.date)) +
      nextTrouble(L.releaseTrouble(n)) : "Tell Nova the next song and a Friday.";
    var mine = sheet.team.forLuke;
    $("forLuke").innerHTML = broken("Tasks") ? '<p class="empty2 attn">The Tasks tab can\'t be read.</p>' : mine.length ? '<ul class="t-list">' + mine.slice(0, 4).map(function (x) {
      return '<li class="' + (x.late ? "late" : "") + '"><span>' + esc(x.task) + '</span><span class="when">' + (x.late ? "late · " : "") + esc(x.deadline ? day(x.deadline) : "") + "</span></li>"; }).join("") + "</ul>"
      : '<p class="empty2">No tasks on your list.</p>';
    var du = sheet.team.duties;
    $("dutyBig").innerHTML = broken("Tasks") ? "–" : du.total ? du.done + " <small>of " + du.total + " done</small>" : "–";
    $("dutyMsg").innerHTML = broken("Tasks") ? '<span class="attn">The Tasks tab can\'t be read.</span>' : !du.total ? "No duties logged for today." :
      (du.blocked ? '<span class="attn">' + du.blocked + " blocked</span> · " : "") + (du.late ? '<span class="attn">' + du.late + " late</span> · " : "") + (du.total - du.done - du.blocked - (du.late || 0)) + " to do";
    $("nextTile").disabled = !n || broken("Releases");
  }
  /* ---------- Today as a morning briefing (Stage 2): the rules are in js/hq-lib.js ---------- */
  var lastSummary = "";
  function drawBriefing() {
    var board = staffBoard();
    if (!sheet && !ov && !board) return;
    var L = window.HQLib;
    /* the site's own twice-daily check: one quiet line under the briefing, opening its message */
    var chk = board && board.report ? L.siteCheckLine(board.report, board.today) : "";
    /* 25 Nov 2026: the site check's line linked to the Messages tab, which is gone; Alfred passes it on */
    $("siteCheck").hidden = true;
    void chk;
    var att = L.attention({ sheet: sheet, ov: ov, board: board }), br = L.briefing({ sheet: sheet, ov: ov, attention: att }), ti = L.tiles({ sheet: sheet, ov: ov });
    var lead = br.slice(0, 1), rest = br.slice(1);
    $("brief").innerHTML = lead.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("") +
      (rest.length ? '<details class="fold"><summary>The rest of the note</summary>' + rest.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("") + "</details>" : "");
    /* 29 Nov 2026 (Home): the "Needs attention" card is gone from here. The same alerts are notifications on
       Home (js/hq-phone.js, HQLib.clientNotes); the briefing and the copied summary still count them. */
    $("tilesRange").textContent = ov ? "· " + (ov.range === "today" ? "today" : ov.range === "yesterday" ? "yesterday" : ov.range === "custom" ? day(ov.from) + " to " + day(ov.to) : "last " + ov.days + " days") + " for ads and taps" : "";
    $("tiles").innerHTML = ti.map(function (x) {
      var arrow = x.change.dir === "up" ? "▲ " : x.change.dir === "down" ? "▼ " : "";
      return '<div class="htile"><p class="hl">' + esc(x.label) + '</p><p class="hv' + (x.green ? " green" : "") + '">' + esc(x.value) + "</p>" +
        '<p class="hc"><b>' + arrow + esc(x.change.text) + "</b> " + esc(x.vs) + "</p>" + trend(x) + "</div>";
    }).join("");
    lastSummary = L.summaryText({ date: sheet ? day(sheet.today) : day(spToday()), briefing: br, attention: att, tiles: ti });
  }
  /* the shared chart. Streams, taps and spend add up; a listener or follower count, or a cost per tap, does not.
     30 Nov 2026: the row under a chart is the TILE'S own number and the same period before (x.sum, HQLib.tiles),
     never halves of the line; the reader says what a point counts ("Sun 29 Nov · 18 taps"). */
  var TREND_UNIT = { taps: ["taps", "tap"], streams: ["streams", "stream"], listeners: ["listeners", "listener"], cpt: ["a tap", "a tap"] };
  function trend(x) {
    if (!window.HQChart) return "";
    var moneyKey = x.key === "spend" || x.key === "cpt";
    var level = /^f:/.test(x.key); /* a follower count: a running total, like Home's cards */
    var unit = TREND_UNIT[x.key] || (level ? [/youtube/i.test(x.key) ? "subscribers" : "followers", ""] : ["", ""]);
    return HQChart.html(x.series, {
      label: x.label,
      sum: x.sum || null,
      /* 30 Nov 2026: the follower tiles fit their own numbers, as the same counts do on Home (from 0 they were
         a flat line along the top of the box). Everything that is counted per day keeps its 0. */
      fit: level,
      unit: unit[0], unit1: unit[1],
      tone: x.green ? "spot" : "accent",
      currency: moneyKey && ov && ov.spend ? (ov.spend.currency || "") : ""
    });
  }
  /* "Since you last looked": compared with the picture saved when the last visit ended (this device) */
  var SEEN = "bs_hq_seen", sinceShown = false;
  function drawSince() {
    var L = window.HQLib, cur = L.snapshot({ sheet: sheet, ov: ov }), prev = null;
    if (sample) { /* made-up: as if the last visit was 9 hours ago */
      prev = JSON.parse(JSON.stringify(cur)); prev.at = Date.now() - 9 * 3600000;
      var song = Object.keys(prev.streams || {})[0], plat = Object.keys(prev.followers || {})[0];
      if (song) prev.streams[song] -= 1240; if (plat) prev.followers[plat] -= 21;
      if (prev.capSpent != null) prev.capSpent = Math.round((prev.capSpent - 27.48) * 100) / 100;
    } else { try { prev = JSON.parse(localStorage.getItem(SEEN) || "null"); } catch (e) {} }
    if (!sinceShown || sample) {
      var list = L.changesSince(prev, cur);
      $("sinceCard").hidden = !prev;
      if (prev) {
        $("sinceWhen").textContent = "· " + L.ago(Date.now() - prev.at);
        $("sinceList").innerHTML = list.length ? list.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") : "<li>Nothing new since then.</li>";
      }
      sinceShown = true;
    }
    curSeen = cur;
  }
  var curSeen = null;
  function saveSeen() { if (curSeen && !sample) try { localStorage.setItem(SEEN, JSON.stringify(curSeen)); } catch (e) {} }
  document.addEventListener("visibilitychange", function () { if (document.hidden) saveSeen(); });
  window.addEventListener("pagehide", saveSeen);
  $("copySummary").addEventListener("click", function () {
    if (!lastSummary) return;
    copyText(lastSummary, function () { $("copied").textContent = "Copied. Paste it into WhatsApp."; setTimeout(function () { $("copied").textContent = ""; }, 4000); });
  });

  /* ---------- Pages: the picker's live dot (29 Nov 2026, Luke) ----------
     It was one tile per song page (L6, 17 Nov 2026) and three page rows above them: "the information in those cards
     just repeats everywhere else". Now a dot before the song's name in the picker: green when that page is live,
     grey when it is not, and it follows the song he switches to. Rule: HQLib.pageLive (the tiles' own Page line);
     the songs come with the overview, the build states with the board. */
  function drawPickDot() {
    var dot = $("pickDot"), sel = $("link");
    if (!dot || !sel) return;
    var id = sel.value, b = staffBoard();
    var s = id === "home" ? { id: "home" } : ((ov && ov.songs) || []).filter(function (x) { return x.id === id; })[0];
    var today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    var v = L.pageLive(s, { today: today, now: Date.now(), builds: b && b.pageBuilds });
    dot.className = v.cls; dot.title = v.words; dot.setAttribute("aria-label", v.words);
  }
  document.addEventListener("change", function (ev) { if (ev.target && ev.target.id === "link") drawPickDot(); });

  /* ---------- Songs (29 Nov 2026, Luke: "merge it and the upcoming section … call the page songs") ----------
     One tab, one card per song for its whole life. The lists and their order are HQLib.songsSections (pure, tested):
     Coming up, Out, In the pipeline, cancelled, Spotify for Artists. This file draws the OUT cards (#songList: the
     sheet's Spotify numbers + our page + Meta, one card each, "Released <day>" with a green dot, an open case as
     one red line) and the cards of songs the desk doesn't have; js/hq-staff.js draws everything that comes from the
     desk and the song's own page (#songs/<id>). Gone from here: the Spotify monthly listeners card (it is on Home)
     and the disputes list (the whole case is on the song's page). */
  function songsNow() { return L.songsSections(staffBoard(), sheet, ov); }
  function songToday() { var b = staffBoard(); return (b && b.today) || (sheet && sheet.today) || spToday(); }
  var songHref = function (it) { return "#songs/" + encodeURIComponent(it.id); };
  /* the red line(s) for the song's open cases, and the amber one while nobody has confirmed it is out (casesOnly:
     the song's page says that itself, next to Mark released) */
  function issueLines(it, casesOnly) {
    return (it.issues || []).map(function (x) { return '<p class="rc-issue red"><i aria-hidden="true">!</i><span>' + esc(x.text) + "</span></p>"; }).join("") +
      (it.unconfirmed && !casesOnly ? '<p class="rc-issue amber"><i aria-hidden="true">!</i><span>Not confirmed out yet</span></p>' : "");
  }
  /* a song's numbers: { big, more }. The big line is the streams; more = the trend, the chart, listeners / saves /
     adds, our page for the header's range, the real Spotify taps, Meta spend and cost per tap. */
  function songNumbers(it) {
    var s = it.song, p = it.page, name = it.title, sp = null;
    if (ov && ov.spend && ov.spend.connected && !ov.spend.error) sp = ov.spend.songs.filter(function (x) { return adKey(x.title) === adKey(name); })[0] || null;
    var cur = ov && ov.spend ? ov.spend.currency : "";
    var rangeTxt = !ov ? "" : ov.range === "today" ? "today" : ov.range === "yesterday" ? "yesterday" : ov.range === "custom" ? ov.days + " days" : "last " + ov.days + " days";
    var big = s ? '<div class="big num">' + fmt(s.streams) + " <small>streams · " + esc(day(s.lastDay)) + "</small></div>" : "";
    var more = "";
    if (s) more += '<div class="d">' + signed(s.dayChange) + " vs the day before · " + fmt(s.week) + " in 7 days" + (s.prevWeek != null ? " (" + fmt(s.prevWeek) + " the 7 before)" : "") + "</div>" + spark(s.series, { label: name + " streams per day", unit: "streams", unit1: "stream" }) +
      '<div class="d">' + fmt(s.listeners) + " listeners · " + fmt(s.saves) + " saves · " + fmt(s.adds) + " playlist adds" + (s.stale > 3 ? ' · <b style="color:var(--paper)">not logged for ' + s.stale + " days</b>" : "") + "</div>";
    else more += '<p class="d" style="margin:8px 0">' + (broken("Songs") ? "The Songs tab can't be read." : sheet ? "No Spotify rows in the sheet yet." : "") + "</p>";
    if (!p && ov) more += '<div class="kv" style="margin-top:8px"><span>Our page</span><b>no song page for this one</b></div>';
    else more += '<div class="kv" style="margin-top:8px"><span>Our page · ' + esc(rangeTxt || "…") + "</span><b>" + (p ? fmt(p.visits) + " visits · " + fmt(p.people) + " people" : "–") + "</b></div>" +
      '<div class="kv"><span>Real Spotify taps</span><b>' + (p ? fmt(p.taps) : "–") + "</b></div>" +
      '<div class="kv"><span>Meta spend · per tap</span><b>' + (sp ? esc(money(sp.spend, cur)) + " · " + esc(money(sp.cpt, cur)) : ov && ov.spend && !ov.spend.connected ? "not connected" : "–") + "</b></div>";
    /* 24 Nov 2026, Luke: money is no longer on HQ: no "Royalties so far" and no per-song profit here */
    var rw = it.state === "out" ? L.releaseWords(outDay(it), songToday()) : null;
    if (rw && rw.out) more += '<div class="kv"><span>' + esc(rw.label) + "</span><b>" + esc(rw.line) + "</b></div>";
    return { big: big, more: more };
  }
  /* the day it came out: the day a bot confirmed (out.on), else its release day */
  function outDay(it) { var on = it.out && String(it.out.on || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(on || "") ? on : it.date; }
  function songCover(it) {
    var p = it.page, v = it.release, s = it.song;
    /* 30 Nov 2026 (speed): a cover is fetched when its card is near the screen, not while Songs is hidden */
    if (p && p.cover) return '<img class="cover" src="' + esc(p.cover) + '" alt="" loading="lazy" decoding="async">';
    if (v && v.artworkUrl) return '<img class="cover rcover" src="' + esc(L.artworkThumb(v.artworkUrl)) + '" data-art="' + esc(v.artworkUrl) + '" alt="" loading="lazy" decoding="async">';
    return s && s.cover ? '<img class="cover" src="' + esc(s.cover) + '" alt="" loading="lazy" decoding="async">' : "";
  }
  /* whose song it is (v2, 11 Nov 2026, Luke: "the current songs section should include if the song is a
     collaborative release with a label like magic and the split of the song"): from the team's desk; not
     recorded yet = "Add its details", which opens the form with the title and day in */
  function dealLine(it) {
    var deal = L.songDeal(it.title, it.song, staffBoard());
    if (deal === undefined) return "";
    var dw = L.dealWords(deal);
    return '<p class="sdeal' + (dw.known ? "" : " no") + '">' + esc(dw.text) + (dw.known ? "" : ' <button class="linkbtn" type="button" data-adddeal="' + esc(dw.id) + '" data-title="' + esc(it.title) + '" data-date="' + esc(it.date) + '">Add its details</button>') + "</p>";
  }
  /* an Out card: the top opens the song's page; "Released <day>" with the green dot; an open case in red; a step
     still open after release; whose song it is; the streams; the rest under Numbers */
  function outCard(it) {
    var desk = staffBoard() || {}, today = songToday(), n = songNumbers(it), d = outDay(it);
    var tp = L.trendPill(it.song), pill = !tp ? "" : '<span class="pill' + (tp.cls ? " " + tp.cls : "") + '">' + esc(tp.text) + "</span>"; /* v18: with its baseline */
    var mark = L.songMark(desk.disputes, it.title, today, desk.releases);
    return '<article class="tile songcard' + (mark.tone ? " tone-" + mark.tone : "") + '" id="song-' + esc(it.id) + '">' +
      '<a class="sc-head" href="' + esc(songHref(it)) + '">' + (songCover(it) || '<span class="rc-cover none" style="width:48px;height:48px" aria-hidden="true"></span>') + "<h3>" + esc(it.title) + '</h3><span class="rc-chev" aria-hidden="true"></span><span class="sr"> Open the song\'s page</span></a>' +
      '<p class="sc-rel"><i class="sc-dot" aria-hidden="true"></i><span>Released' + (d ? " " + esc(day(d)) : "") + "</span>" + pill + "</p>" +
      issueLines(it) +
      (it.openStep ? '<p class="rc-next">' + esc(it.openStep) + "</p>" : !it.issues.length && mark.badge ? '<p class="dbadge">' + esc(mark.badge) + "</p>" : "") +
      dealLine(it) + n.big +
      '<details class="fold"><summary>Numbers</summary>' + n.more + "</details></article>";
  }
  /* a Coming up card for a song the desk does not have: the sheet's own row (its steps), or just our song page */
  function comingCard(it) {
    if (it.row) return sheetReleaseCard(it.row, { item: it });
    var n = it.date ? L.releaseWords(it.date, songToday()) : null;
    return '<article class="tile songcard" id="song-' + esc(it.id) + '"><a class="sc-head" href="' + esc(songHref(it)) + '">' + (songCover(it) || '<span class="rc-cover none" style="width:48px;height:48px" aria-hidden="true"></span>') +
      "<h3>" + esc(it.title) + '</h3><span class="rc-chev" aria-hidden="true"></span></a>' +
      '<p class="d" style="margin-top:8px">' + esc(it.date ? day(it.date) + (n && !n.out ? " · in " + (-n.days) + " day" + (n.days === -1 ? "" : "s") : "") : "No release day yet") + " · our song page is up, the team has no record of it yet</p>" +
      issueLines(it) + dealLine(it) + "</article>";
  }
  function drawSongs() {
    var sec = songsNow(), any = !!(ov || sheet || staffBoard());
    $("songList").innerHTML = sec.out.length ? sec.out.map(outCard).join("") : '<p class="empty">' + (any ? "No song is out yet." : "Loading…") + "</p>";
    /* the song's page shows the same numbers: it follows the range and every refresh */
    if (window.HQStaff && window.HQStaff.drawPage) window.HQStaff.drawPage();
  }

  /* ---------- Ad spend, on Pages (29 Nov 2026, Luke: "ads and pages should be the same"): Ad spend per song
     (#adsSongList: tap a song for its spend and, later, its return) where Bots & you was, and the month's total
     with the cap (#adsTotal) as the last card. It was the Ads tab (24 Nov 2026), which is gone, and so is Meta
     events health ("it works smoothly"). The rule is HQLib.adsBySong; this only draws. ---------- */
  function drawAdsTop() {
    if (!$("adsTotal")) return;
    var rows = (sheet && sheet.money && sheet.money.rows) || [];
    var v = L.adsBySong({ ov: ov, rows: rows });
    $("adsRange").textContent = (v.rangeWords ? v.rangeWords + " · " : "") + "Meta, Google and TikTok. Each amount in its own currency.";
    $("adsTotalNum").textContent = v.ready ? v.totalLine : "–";
    $("adsPlat").textContent = !v.ready ? "Loading…" : v.platforms.length ? v.platforms.map(function (p) { return p.platform + " " + p.line; }).join(" · ") : "No ad spend in this period.";
    /* the month against the USD 1,000 cap (the bots' rule), small under the total */
    var capBox = $("adsCap");
    if (!sheet || !sheet.money || !sheet.money.cap) { capBox.className = "adscap"; $("capSpent2").textContent = "–"; $("capMonth2").textContent = "This month"; $("capMsg").textContent = "The monthly cap needs the team's sheet."; }
    else {
      var c = sheet.money.cap;
      capBox.className = "adscap " + c.status;
      $("capMonth2").textContent = monthName(c.month) + " · against the cap";
      $("capSpent2").textContent = money(c.spent, c.currency) + " of " + money(c.amount, c.currency) + " · " + c.pct + "%";
      paintBar(c, "capFill2", "capWarn2", "capStop2");
      $("capMsg").textContent = capMessage(c) + (c.estimated ? " The total is an estimate." : "");
    }
    drawCapCall();
    var box = $("adsSongList");
    if (!v.ready) { box.innerHTML = '<div class="ph"></div><div class="ph"></div>'; return; }
    var open = {};
    [].forEach.call(box.querySelectorAll("details[open]"), function (d) { open[d.id] = true; });
    var kv = function (k, val, cls) { return '<div class="keyrow"><span>' + esc(k) + "</span><b" + (cls ? ' class="' + cls + '"' : "") + ">" + esc(val) + "</b></div>"; };
    var item = function (s, unl) {
      var id = "ads-" + (unl ? "unlinked" : s.key.replace(/[^a-z0-9-]/g, ""));
      var h = '<details class="adsong' + (unl ? " unl" : "") + '" id="' + id + '"' + (open[id] ? " open" : "") + "><summary><span class=\"t\">" + esc(unl ? "Not linked to a song" : s.title) + '</span><span class="a num">' + esc(s.line) + "</span></summary><div class=\"body\">";
      h += kv("Ad spend", s.line);
      if (s.platforms.length > 1 || (s.platforms[0] && s.platforms[0].platform !== "Meta")) h += '<p class="d">' + esc(s.platforms.map(function (p) { return p.platform + " " + p.line; }).join(" · ")) + "</p>";
      if (unl) return h + '<p class="d">Spend that no ad or row ties to one song (an ad without the song in its name that nobody has visited from yet, or a day logged without a song).</p></div></details>';
      h += kv("Real Spotify taps", fmt(s.taps)) + kv("Cost per tap", s.cpt);
      h += kv("Return", s.returnLine, "ret");
      if (s.ads.length) h += '<ul class="ads">' + s.ads.map(function (a) { return "<li>" + esc(a.name) + " · " + esc(a.line) + "</li>"; }).join("") + "</ul>";
      return h + "</div></details>";
    };
    var h = v.songs.map(function (s) { return item(s, false); }).join("") + (v.unlinked ? item(v.unlinked, true) : "");
    if (v.empty) h = '<p class="empty2">No ad spend in this period.</p>';
    if (v.metaNote) h += '<p class="note">' + esc(v.metaNote) + "</p>";
    box.innerHTML = h;
  }
  /* 25 Nov 2026: Luke's call on the month's cap. Only Luke sets it (POST /api/staff/capover, his login), for this
     month only. HQ then stops warning about 750 / 900 and the bots report only. Nothing here changes an ad. */
  var capAsk = false, capBusy = false, capErr = "", capNote = "";
  function drawCapCall() {
    var el = $("capCall"); if (!el) return;
    var c = sheet && sheet.money && sheet.money.cap;
    if (!c) { el.innerHTML = ""; return; }
    var dis = sample || capBusy ? " disabled" : "";
    var h = "";
    if (c.override) {
      h = '<p class="capcall-on">' + esc(L.capCallOn(c)) + '</p><button class="linkbtn" type="button" data-capcall="off"' + dis + ">Take it back: warn at " + esc(fmt(c.stop)) + " again</button>";
    } else if (!capAsk) {
      h = '<button class="copybtn" type="button" data-capcall="ask"' + dis + ">Keep ads running past the stop line this month</button>";
    } else {
      h = '<div class="confirm" role="group"><label class="flbl" for="capNote">A short note (why)</label><input class="fld" id="capNote" maxlength="140" autocomplete="off" placeholder="e.g. Me Dá Seu Body campaign" value="' + esc(capNote) + '">' +
        "<p>" + esc(L.capCallQuestion(c)) + "</p>" +
        '<button class="sendbtn" type="button" data-capcall="yes"' + dis + ">" + (capBusy ? "Saving…" : "Yes, keep them running") + '</button><button class="copybtn" type="button" data-capcall="cancel">Cancel</button></div>';
    }
    if (sample) h += '<p class="d">The sample: this is switched off here.</p>';
    el.innerHTML = h + (capErr ? '<p class="ferr" role="alert">' + esc(capErr) + "</p>" : "");
  }
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "capNote") capNote = ev.target.value; });
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-capcall]") : null;
    if (!b) return;
    var act = b.getAttribute("data-capcall");
    capErr = "";
    if (act === "ask") { capAsk = true; drawCapCall(); var f = $("capNote"); if (f) f.focus(); return; }
    if (act === "cancel") { capAsk = false; drawCapCall(); return; }
    if (sample || capBusy) return;
    capBusy = true; drawCapCall();
    var at = visit;
    postJSON("/api/staff/capover", act === "off" ? { off: true } : { note: capNote }).then(function (res) {
      if (at !== visit) return;
      capBusy = false;
      if (res && res.s === 200 && res.j && res.j.ok) { capAsk = false; capNote = ""; refresh(); return; }
      capErr = (res && res.j && res.j.error) || "Couldn't save that."; drawCapCall();
    }, function () { if (at !== visit) return; capBusy = false; capErr = "No connection. Nothing was saved."; drawCapCall(); });
  });

  /* ---------- the Instagram reader (B4, 17 Nov 2026) ----------
     29 Nov 2026 (Home): the Growth & Fans tab is gone, and so are the fan inbox, "needs a reply", the newest
     comments and the countries. The reader itself stays (it feeds the post ranking on Home and Instagram's
     followers); its box is at the bottom of Profiles: the status line, the connect form, Read now /
     Disconnect, and our own accounts. */
  var ig = null, igMsg = "", igBusy = false;
  function loadInstagram() {
    var at = visit;
    return getJSON("/api/hq/instagram" + (sample ? "?sample=1" : "")).then(function (res) {
      if (visit !== at) return;
      if (res.s === 200) { ig = res.j; keep("bs_hq_last_ig", "", ig); }
      drawInstagram();
      if (res.s === 200) landed(); /* Home's best post */
    }, function () { if (visit === at) drawInstagram(); });
  }
  function drawInstagram() {
    var box = $("igBox"); if (!box) return;
    if (!ig) { box.innerHTML = ""; return; }
    /* A background reader refresh must not erase a partially typed key. */
    var entry = $("igKey");
    if (entry && entry.value && !igBusy && !(ig.status && ig.status.connected)) return;
    var st = ig.status || {}, line = L.igStatusLine(st, Date.now()), dis = sample || igBusy ? " disabled" : "";
    var h = '<h3 class="sech">Instagram reader</h3><p class="sub' + (st.lastError ? " igerr" : "") + '">' + esc(line) + "</p>";
    if (!st.connected || st.errorKind === "refused") {
      h += '<div class="tile"><p class="d">Paste the key from Meta (the Graph API Explorer key after "Extend Access Token", or the Instagram setup\u2019s "Generate token"). HQ checks it with Instagram and keeps it to itself; a Facebook key is swapped for the Page\u2019s own key, which doesn\u2019t run out. Read-only: it can never post or change anything.</p>' +
        '<form class="igform" id="igForm" autocomplete="off"><input type="password" id="igKey" placeholder="The Instagram key" aria-label="The Instagram key"' + dis + '><button class="sendbtn" type="submit"' + dis + ">" + (igBusy ? "Checking…" : "Connect Instagram") + "</button></form>" +
        (igMsg ? '<p class="d" role="status">' + esc(igMsg) + "</p>" : "") + "</div>";
    } else {
      h += '<p class="d"><button class="copybtn" type="button" id="igRead"' + dis + ">" + (igBusy ? "Reading…" : "Read now") + '</button> <button class="linkbtn" type="button" id="igOff"' + dis + ">Disconnect</button>" + (igMsg ? " " + esc(igMsg) : "") + "</p>";
    }
    /* our own accounts (Nova keeps the list with the instagram tool; Luke sees it here) */
    if (st.connected) h += '<details class="tile" style="margin:12px 0"><summary>Our own accounts (' + (ig.own || []).length + "): their comments don\u2019t count</summary>" +
      '<p class="d">' + esc((ig.own || []).map(function (x) { return "@" + x; }).join(", ")) + '</p><p class="d muted">Nova keeps this list (the connected account is always on it). Ask Nova to add or remove one.</p>' +
      ((ig.ownLog || []).length ? '<ul class="igcomments">' + ig.ownLog.slice(0, 10).map(function (x) { return "<li>" + esc(L.deskWhen(x.at, sheet && sheet.today) + " · " + x.by + " " + (x.action === "add" ? "added" : "removed") + " @" + x.handle) + ' <span class="lbl">' + esc(x.reason) + "</span></li>"; }).join("") + "</ul>" : "") + "</details>";
    box.innerHTML = h;
  }
  document.addEventListener("submit", function (ev) {
    if (!ev.target || ev.target.id !== "igForm") return;
    ev.preventDefault();
    var v = ($("igKey").value || "").trim(); if (!v || sample || igBusy) return;
    igBusy = true; igMsg = ""; drawInstagram();
    var at = visit;
    postJSON("/api/hq/instagram/key", { token: v }).then(function (res) {
      if (at !== visit) return;
      igBusy = false; igMsg = res.s === 200 ? "Connected @" + res.j.username + (res.j.read ? "." : ". The first read didn't work yet: " + (res.j.error || "")) : (res.j && res.j.error) || "Couldn't connect (" + res.s + ").";
      return loadInstagram();
    }, function () { if (at !== visit) return; igBusy = false; igMsg = "No connection. Try again."; drawInstagram(); });
  });
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (sample || igBusy || !t || (t.id !== "igRead" && t.id !== "igOff")) return;
    igBusy = true; igMsg = ""; drawInstagram();
    var at = visit;
    postJSON("/api/hq/instagram/" + (t.id === "igRead" ? "sync" : "disconnect"), {}).then(function (res) {
      if (at !== visit) return;
      igBusy = false; igMsg = res.s === 200 && res.j && res.j.ok ? (t.id === "igOff" ? "Disconnected." : "Read just now.") : (res.j && res.j.error) || "Couldn't read (" + res.s + ").";
      return loadInstagram();
    }, function () { if (at !== visit) return; igBusy = false; igMsg = "No connection. Try again."; drawInstagram(); });
  });

  /* ---------- Releases, Team (the sheet) ----------
     29 Nov 2026 (Home): drawGrowth and drawFans went with the Growth & Fans tab. The follower cards are drawn
     on Home (js/hq-phone.js drawHome, HQLib.homeStatsHtml in js/hq-growth.js). */
  /* Releases (11 Nov 2026): js/hq-staff.js draws the tab from the team's desk (the pipeline, the
     form) and asks for the sheet's own cards for the songs the desk doesn't have. Without the desk,
     the sheet's list as before (it already carries the desk's scheduled releases, hq.mjs mergeReleases). */
  function drawReleases() {
    if (window.HQStaff && window.HQStaff.drawReleases()) return;
    /* without the desk: the sheet's songs still to come (the ones that are out are Out cards: drawSongs) */
    var sec = songsNow();
    $("relDesk").innerHTML = ""; $("relPipe").innerHTML = ""; $("relOut").innerHTML = "";
    $("relSpot").innerHTML = ""; if ($("relSpotWrap")) $("relSpotWrap").hidden = true;
    $("relList").innerHTML = broken("Releases") ? '<p class="empty">See the note above.</p>' : sec.coming.length ? sec.coming.map(comingCard).join("") : '<p class="empty">Nothing coming in the sheet yet.</p>';
    if (window.HQStaff && window.HQStaff.drawPage) window.HQStaff.drawPage();
  }
  /* a row of the sheet's Releases tab (a song the desk doesn't have). o.item = its Songs item (the card then has the
     song's address and its lines); o.page = drawn on the song's own page. 29 Nov 2026 (Songs): "Released" only for
     a song that IS out; on its release day it says so and "Not confirmed out yet". */
  function sheetReleaseCard(r, o) {
    o = o || {};
    var it = o.item || null, state = it ? it.state : L.rowOutState(r, songToday()), isOut = state === "out";
    var n = typeof r.daysToGo === "number" ? r.daysToGo : null;
    var when = !r.date || n == null ? "No date yet" : n > 0 ? n + " days to go" : n === 0 ? "release day" : (isOut ? "released " : "") + (-n) + " day" + (n === -1 ? "" : "s") + " ago";
    /* once it is out the card says Released; "On time" / "N late" are about getting there */
    var tr = L.releaseTrouble(r); /* "On time" only with nothing late, blocked or warned about (A1, 17 Nov 2026) */
    var title = it && !o.page ? '<a href="' + esc(songHref(it)) + '">' + esc(r.song) + "</a>" : esc(r.song);
    return '<div class="tile"' + (it && !o.page ? ' id="song-' + esc(it.id) + '"' : "") + '><div class="row"><h3>' + title + "</h3>" + (isOut ? '<span class="pill rel">Released</span>' : tr.late ? '<span class="pill warn">' + tr.late + " late</span>"
      : tr.blocked ? '<span class="pill warn">' + tr.blocked + " blocked</span>" : tr.warnings ? '<span class="pill warn">' + tr.warnings + " warning" + (tr.warnings > 1 ? "s" : "") + "</span>" : state === "unconfirmed" ? "" : '<span class="pill">On time</span>') + "</div>" +
      '<div class="d" style="margin-top:6px">' + esc(day(r.date)) + " · " + when + (r.status && !(r.daysToGo <= 0 && /^(out|released|live)$/i.test(r.status)) ? " · " + esc(r.status) : "") + (r.weekday && r.weekday !== "Fri" && r.daysToGo > 0 ? " · not a Friday" : "") + "</div>" +
      (it && !o.page ? issueLines(it) : "") +
      /* v2: the pitch waits (never late) while the latest Spotify for Artists report doesn't show the song;
         a step the label delivers is not ours */
      '<ul class="steps">' + (r.steps || []).map(function (s) { return '<li class="' + (s.done && !s.skipped ? "done" : s.late ? "late" : "") + '"><span class="dot"></span><span>' + esc(s.label) + ' <span class="lbl">' + esc(s.owner) + '</span></span><span class="w' + (s.waiting && !s.done ? " wait" : "") + '">' +
        (s.skipped ? "not ours" : s.done ? "done" : s.waiting && !s.late ? esc((s.waitingFor === "spotify-window" || s.waitingText === "waiting on Spotify") ? "Waits until Spotify lists it, about 7 days before release" : (s.waitingText || "waiting")) : esc(day(s.due)) + (s.late ? " · late" : "")) + "</span></li>"; }).join("") + "</ul>" +
      (r.notes ? '<div class="d" style="margin-top:8px">' + esc(r.notes) + "</div>" : "") +
      '<button class="rel-btn" type="button" data-release="' + esc(r.song) + '">See what\'s missing ›</button></div>';
  }
  var TASK_WORD = { todo: "To do", doing: "Doing", blocked: "Blocked", waiting: "Waiting", review: "In review" }; /* sentence case: no shouting pills */
  function drawTeam() {
    var t = sheet.team, du = t.duties;
    $("teamSub").textContent = broken("Tasks") ? "" : t.tasks.length + " open task" + (t.tasks.length === 1 ? "" : "s") + " · " + t.late + " late · " + t.blocked + " blocked · today's duties " + du.done + " of " + du.total + " done";
    drawLive();
    setTable("teamTable", t.team.length ? "<tr><th>Who</th><th class='r'>Open</th><th class='r'>Late</th><th class='r'>Blocked</th><th>Last logged a number</th></tr>" + t.team.map(function (o) {
      return "<tr><td><b>" + esc(o.owner) + "</b></td><td class='r'>" + o.open + "</td><td class='r'>" + (o.late ? "<b>" + o.late + "</b>" : 0) + "</td><td class='r'>" + (o.blocked ? "<b>" + o.blocked + "</b>" : 0) + "</td><td>" + (o.lastLogged ? esc(day(o.lastLogged)) + (o.quiet > 2 ? " · <b>quiet " + o.quiet + " days</b>" : "") : "–") + "</td></tr>";
    }).join("") : "");
    setTable("taskTable", t.tasks.length ? "<tr><th>Task</th><th>Owner</th><th>Deadline</th><th>Status</th></tr>" + t.tasks.map(function (x) {
      return "<tr><td>" + (x.late ? "<b>" + esc(x.task) + "</b>" : esc(x.task)) + (x.blocker ? "<small>Blocked: " + esc(x.blocker) + "</small>" : x.note ? "<small>" + esc(x.by || x.owner) + ": " + esc(x.note) + "</small>" : "") + "</td><td>" + esc(x.owner) + "</td><td>" + esc(x.deadline ? day(x.deadline) : "–") + (x.late ? " · <b class='attn'>late</b>" : "") + "</td><td><span class='mlabel" + (x.status === "blocked" ? " mine" : "") + "'>" + esc(TASK_WORD[x.status] || x.status) + "</span></td></tr>";
    }).join("") : broken("Tasks") ? "" : '<tr><td class="empty">No open tasks in the sheet.</td></tr>');
  }

  /* ---------- Team, without the staff desk: what the sheet alone gives ----------
     Normally js/hq-staff.js draws Team's cards (one per bot on the roster) and the live log from
     /api/staff/board. This is the fallback for when that answer isn't there: a card per bot that has a
     duty row or an update in the sheet. Same card, same words (HQLib.dutyWhen), one state pill. */
  function spAgo(at) { var ms = window.HQLib.spMs(at); return ms ? window.HQLib.ago(Date.now() - ms) : ""; }
  function drawLive() {
    if (window.HQStaff && window.HQStaff.drawWorkers()) return; /* the staff desk drew it */
    var L = window.HQLib;
    $("connCard").hidden = true; if ($("connFold")) $("connFold").hidden = true; if ($("teamSum")) $("teamSum").innerHTML = "";
    if (!sheet) {
      $("liveNote").hidden = true;
      $("dutyList").innerHTML = '<p class="empty">This fills in once the sheet is connected.</p>';
      $("liveFeed").innerHTML = '<li><span class="t">–</span><span class="m">No live log yet.</span></li>';
      return;
    }
    var du = sheet.team.duties, live = sheet.team.live || { ready: false, feed: [], bots: [] };
    var names = {};
    du.byOwner.forEach(function (o) { names[o.owner] = { duties: o }; });
    live.bots.forEach(function (b) { (names[b.bot] = names[b.bot] || {}).last = b; });
    var cards = Object.keys(names).map(function (n) {
      var o = names[n].duties, last = names[n].last, today = last && last.lastAt.slice(0, 10) === sheet.today;
      var st = o ? (o.blocked ? "blocked" : o.late ? "late" : !o.todo ? "done" : today && last.status === "working" ? "working" : "todo") : today && (last.status === "blocked" || last.status === "error") ? "blocked" : "idle";
      return { name: n, state: st, duties: o ? o.items : [], last: last };
    });
    $("liveNote").hidden = live.ready;
    $("liveNote").textContent = "The bots' live log isn't in the sheet yet (Nova has been asked to add it). Until then this shows today's duties only.";
    if (broken("Tasks")) $("dutyList").innerHTML = '<p class="empty">See the note above.</p>';
    else $("dutyList").innerHTML = cards.length ? L.sortWorkers(cards).map(function (w) {
      return '<article class="tile botcard" id="team-' + esc(L.slug(w.name)) + '"><div class="bhead"><h3>' + esc(w.name) + '</h3><span class="bstate ' + w.state + '">' + esc(L.workerLabel(w.state)) + "</span></div>" +
        (w.duties.length ? '<ul class="bduties">' + w.duties.map(function (d) {
          return '<li class="' + (d.status === "blocked" || d.late ? "bad" : d.status === "done" ? "done" : "") + '"><span class="bt">' + esc(d.task) + (d.blocker ? "<small>Blocked: " + esc(d.blocker) + "</small>" : "") + (d.gaps ? "<small>" + esc(window.HQLib.dutyGapsLine(d)) + "</small>" : "") + '</span><span class="bw">' + esc(L.dutyWhen(d)) + "</span></li>"; }).join("") + "</ul>" : "") +
        (w.last ? '<p class="blast"><b>' + esc(spAgo(w.last.lastAt)) + "</b> " + (w.last.link ? link(w.last.link, w.last.message) : esc(w.last.message)) + "</p>" : "") + "</article>";
    }).join("") : '<p class="empty">No duties for today yet. Nova sets them every morning at 08:05.</p>';
    drawFeed(live.ready ? live.feed : null, sheet.today);
  }
  /* the live log (Team). feed: [{at "YYYY-MM-DD HH:MM" São Paulo, bot, status, message, link}], null = there is none yet */
  function feedWhen(u, today) {
    var raw = u && (u.at || u.sp) || "";
    if (!raw || /^invalid date$/i.test(String(raw))) return "not reported";
    return L.deskWhen(raw, today);
  }
  function feedLi(u, today) {
    var st = /^(done|working|blocked|error|info)$/.test(u.status) ? u.status : "info";
    var said = L.screenText ? L.screenText(u.message) : u.message;
    return '<li class="' + st + (st === "done" ? " quiet-done" : "") + '"><span class="t">' + esc(feedWhen(u, today)) + '</span><span class="m"><b>' + esc(u.bot) + "</b> " +
      (u.link ? link(u.link, said) : esc(said)) + "</span></li>";
  }
  function drawFeed(feed, today) {
    if (!feed) { $("liveFeed").innerHTML = '<li><span class="t">–</span><span class="m">No live log yet.</span></li>'; return; }
    if (!feed.length) { $("liveFeed").innerHTML = '<li><span class="t">–</span><span class="m">Nothing logged yet.</span></li>'; return; }
    $("liveFeed").innerHTML = L.quietFeed(feed).slice(0, 20).map(function (g) {
      var more = g.older.length ? '<details class="feedmore"><summary>' + g.older.length + " earlier</summary><ul>" + g.older.map(function (u) { return feedLi(u, today); }).join("") + "</ul></details>" : "";
      return feedLi(g.latest, today).replace("</li>", more + "</li>");
    }).join("");
  }

  /* ---------- the release panel: what's missing, then what's done ---------- */
  var detailFrom = null;
  /* the steps counted back from release day, from the desk's own list (never hard-coded here) */
  function stepsLine() { var b = staffBoard(); return b && b.releaseSteps ? window.HQLib.stepsSummary(b.releaseSteps) : ""; }
  function openRelease(song) {
    if (!sheet) return;
    var r = (sheet.releases || []).filter(function (x) { return x.song === song; })[0];
    var d = window.HQLib.releaseDetail(r, sheet.today);
    if (!d) return;
    var when = d.date ? (d.daysToGo > 0 ? d.daysToGo + " day" + (d.daysToGo === 1 ? "" : "s") + " to go" : d.daysToGo === 0 ? "out today" : "out " + (-d.daysToGo) + " days ago") : "no date yet";
    var step = function (x) {
      return '<li class="' + (x.done ? "done" : x.late ? "late" : "") + '"><i aria-hidden="true"></i><b>' + esc(x.label) + '</b><span class="w">' + esc(x.when) + "</span>" +
        '<span class="o">' + esc(x.owner) + (x.due ? " · due " + esc(day(x.due)) : "") + "</span>" + (x.note ? '<span class="n">' + esc(x.note) + "</span>" : "") + "</li>";
    };
    $("detailBody").innerHTML = '<h2 class="d-title" id="detailTitle">' + esc(d.song) + "</h2>" +
      '<p class="d-sub">' + esc(day(d.date)) + " · " + esc(when) + (d.status ? " · " + esc(d.status) : "") + (d.weekday && d.weekday !== "Fri" && d.daysToGo > 0 ? ' · <span class="attn">not a Friday</span>' : "") + "</p>" +
      '<p class="d-sum' + (d.missing.some(function (x) { return x.late; }) ? " attn" : "") + '">' + esc(d.summary) + "</p>" +
      (d.missing.length ? '<h3 class="d-h">What\'s missing</h3><ul class="d-steps">' + d.missing.map(step).join("") + "</ul>" : '<p class="d-sum">Nothing missing: every step is done.</p>') +
      (d.done.length ? '<h3 class="d-h">Done</h3><ul class="d-steps">' + d.done.map(step).join("") + "</ul>" : "") +
      (d.notes ? '<p class="d-notes">' + esc(d.notes) + "</p>" : "") +
      (stepsLine() ? '<p class="d-notes">' + esc(stepsLine()) + "</p>" : "");
    detailFrom = document.activeElement;
    $("detailSheet").hidden = false; $("scrim").hidden = false;
    $("detailClose").focus();
  }
  function closeRelease() {
    if ($("detailSheet").hidden) return;
    $("detailSheet").hidden = true; $("scrim").hidden = true;
    if (detailFrom && detailFrom.focus) detailFrom.focus();
  }
  $("nextTile").addEventListener("click", function () { if (sheet && sheet.next) openRelease(sheet.next.song); });
  document.addEventListener("click", function (ev) { var b = ev.target.closest && ev.target.closest("[data-release]"); if (b) openRelease(b.getAttribute("data-release")); });
  /* Songs: "Add its details" for a song whose deal isn't recorded (v2): the song form, at the top of Songs */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-adddeal]");
    if (b && window.HQStaff) window.HQStaff.addDetails({ id: b.getAttribute("data-adddeal"), title: b.getAttribute("data-title"), date: b.getAttribute("data-date") });
  });
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-case-do]");
    if (!b) return;
    var id = b.getAttribute("data-case"), act = b.getAttribute("data-case-do");
    var msg = document.querySelector('[data-case-msg="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (act === "respond") {
      var box = document.querySelector('[data-case-reply="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (box) box.hidden = false;
      var more = b.closest && b.closest("article") && b.closest("article").querySelector("details.dcase-more");
      if (more) more.open = true;
      return;
    }
    var choice = act === "send" ? "respond" : act;
    var text = "";
    if (choice === "respond") {
      var ta = document.querySelector('[data-case-text="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      text = ta ? ta.value : "";
    }
    if (sample) { if (msg) msg.textContent = "This is the sample: nothing is sent."; return; }
    b.disabled = true;
    var at = visit;
    postJSON("/api/staff/case", { id: id, choice: choice, text: text }).then(function (res) {
      if (at !== visit) return;
      b.disabled = false;
      if (res.s === 200 && res.j && res.j.ok) { if (window.HQStaff) window.HQStaff.reload(); return; }
      if (msg) msg.textContent = (res.j && res.j.error) || "Couldn't save that. Try again.";
    }, function () { if (at !== visit) return; b.disabled = false; if (msg) msg.textContent = "Couldn't save that. Try again."; });
  });
  $("detailClose").addEventListener("click", closeRelease);
  $("scrim").addEventListener("click", closeRelease);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closeRelease(); });
  window.addEventListener("hashchange", closeRelease);

  /* 26 Nov 2026: what the header's range is, in words (Upcoming says it next to a song's people and taps, since the picker is hidden there) */
  function rangeWords() {
    var r = state.range;
    return r === "today" ? "today" : r === "yesterday" ? "yesterday" : r === "7d" ? "last 7 days" : r === "30d" ? "last 30 days" : r === "all" ? "all time" : r === "custom" && state.from && state.to ? day(state.from) + " to " + day(state.to) : "this period";
  }
  window.HQ = { sample: sample, state: state, setRange: setRange, rangeWords: rangeWords, refresh: refresh, net: function (p, m, a) { netState(p, m, a); }, keep: keep, kept: kept, rangeKeep: rangeKeep, rangeKept: rangeKept, stable: stable, showLogin: showLogin, showShell: showShell, me: null, openPeople: function () { openPeople(); }, rangeQuery: rangeQuery,
    esc: esc, fmt: fmt, money: money, day: day, ago: ago, getJSON: getJSON, authFail: authFail, loadMe: loadMe,
    /* for js/hq-staff.js (11 Nov 2026) */
    postJSON: postJSON, copyText: copyText, link: link, stack: stack, drawFeed: drawFeed, sheet: function () { return sheet; },
    sheetReleaseCard: sheetReleaseCard, releasesBroken: function () { return broken("Releases"); },
    /* Songs (29 Nov 2026), for js/hq-staff.js: the lists, a card for a song the desk doesn't have, a song's numbers
       and cover, its issue lines */
    songs: songsNow, comingCard: comingCard, songNumbers: songNumbers, songCover: songCover, issueLines: issueLines, dealLine: dealLine, outDay: outDay,
    /* the songs as Songs names them (id = the song's address, #songs/<id>): for Search (js/hq-cmd.js) */
    songIndex: function () {
      var sec = songsNow();
      return sec.coming.concat(sec.out).map(function (it) { return { name: it.title, id: it.id }; });
    },
    /* the staff desk answered (or was cleared): Today's attention, the site-check line and Data health read it.
       29 Nov 2026 (Songs): the Out cards come from the desk too, so they are drawn again whatever else has answered. */
    boardChanged: function () { drawSongs(); if (sheet || ov) drawBriefing(); drawDataHealth(); drawPickDot(); if (!staffBoard()) drawLive(); landed(); },
    /* js/hq-pages.js fills the picker: the dot follows the page it opens on */
    pickDot: drawPickDot,
    overview: function () { return ov; }, instagram: function () { return ig; } };
  /* hq-pages.js is loaded with defer right after this file: start once both are in */
  document.addEventListener("DOMContentLoaded", start);
})();
