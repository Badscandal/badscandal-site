/* BADSCANDAL HQ · the opening screen (18 Nov 2026; Home since 29 Nov 2026).
   Draws Home (the questions, the notifications, the follower numbers, the best post), the week, the
   spend gauge and the lyrics card from data the page already has. Yes / No go through the same
   message write as Messages (the listener in js/hq-staff.js). Nothing here can pause an ad, post, or
   store a password. */
(function () {
  "use strict";
  var L = window.HQLib;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return window.HQ ? HQ.esc(s) : String(s == null ? "" : s); };
  /* 24 Nov 2026 (Luke): "remove the night quiet thing that's pointless": no button, nothing hidden at night */
  var LATER = "bs_hq_later";
  var openCard = "", editing = "";

  function snoozed(id) {
    try { var o = JSON.parse(localStorage.getItem(LATER) || "{}"); return o[id] && o[id] > Date.now(); } catch (e) { return false; }
  }
  function snooze(id) {
    try {
      var o = JSON.parse(localStorage.getItem(LATER) || "{}");
      o[id] = Date.now() + 6 * 3600000;
      localStorage.setItem(LATER, JSON.stringify(o));
    } catch (e) {}
    draw();
  }

  function spark(series, name) {
    if (!window.HQChart) return "";
    return HQChart.html(series, { label: (name || "Followers") + " followers", unit: "followers" });
  }
  function fmt(n) { return n == null || !isFinite(Number(n)) ? "–" : Math.round(Number(n)).toLocaleString("en-US"); }
  function signed(n) { if (n == null || !isFinite(n)) return ""; return (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n)); }

  function gaugeHtml(g) {
    if (!g || !g.reported) return '<p class="gauge-miss">Ad spend this month: not reported</p>';
    var max = g.amount || 1, parts = g.parts || [], sum = parts.reduce(function (a, p) { return a + p.amount; }, 0);
    var segs = parts.map(function (p) { return '<i class="g-' + esc(L.slug(p.name)) + '" style="width:' + Math.max(0, p.amount / max * 100).toFixed(2) + '%" title="' + esc(p.name + " " + L.money(p.amount, g.currency)) + '"></i>'; }).join("");
    var rest = Math.max(0, g.spent - sum);
    if (rest > 0.5) segs += '<i class="g-rest" style="width:' + (rest / max * 100).toFixed(2) + '%"></i>';
    var marks = '<b class="gw" style="left:' + (g.warn / max * 100) + '%"></b><b class="gs" style="left:' + (g.stop / max * 100) + '%"></b>';
    var legend = parts.map(function (p) { return '<span><i class="g-' + esc(L.slug(p.name)) + '"></i>' + esc(p.name) + " " + esc(L.money(p.amount, g.currency)) + "</span>"; }).join("");
    var gap = g.gaps && g.gaps.length ? '<button class="gapbtn" type="button" aria-expanded="false">Days not read</button><p class="gapwhy" hidden>' + esc(g.gaps.join("; ")) + "</p>" : "";
    return '<div class="gauge" aria-label="' + esc(g.label) + '"><p class="gauge-n"><b>' + esc(g.label) + '</b>' + (g.asOf ? '<span>as of ' + esc(g.asOf) + "</span>" : '<span>750 · 900</span>') + "</p>" +
      '<div class="gbar" role="img">' + segs + marks + "</div>" +
      (legend ? '<p class="gleg">' + legend + "</p>" : "") + gap + "</div>";
  }

  function cardButtons(c) {
    var dis = HQ.sample ? " disabled" : "";
    var yesLabel = c.lyrics ? "Yes, correct" : "Yes";
    var h = '<div class="dacts">';
    if (c.yes) h += '<button class="sendbtn" type="button" data-decide="' + esc(c.id) + '" data-choice="' + esc(c.yes) + '"' + dis + ">" + esc(yesLabel) + (c.yes !== yesLabel ? '<small>' + esc(c.yes) + "</small>" : "") + "</button>";
    if (c.no) h += '<button class="copybtn" type="button" data-decide="' + esc(c.id) + '" data-choice="' + esc(c.no) + '"' + dis + ">No<small>" + esc(c.no) + "</small></button>";
    if (c.later) h += '<button class="copybtn" type="button" data-decide="' + esc(c.id) + '" data-choice="' + esc(c.later) + '"' + dis + ">Later</button>";
    else h += '<button class="copybtn" type="button" data-snooze="' + esc(c.id) + '">Later</button>';
    return h + "</div>";
  }

  var openId = "";
  function walletCard(c, open) {
    var when = c.deadline ? L.day(c.deadline) : "";
    var meta = [c.amount, when].filter(Boolean).join(" · ");
    var diff = "";
    if (c.lyrics && window.HQLook) {
      var d = HQLook.lyricsDiff(c.before, c.after);
      diff = d.ready ? '<div class="ldiff">' + d.rows.map(function (row) {
        return '<p class="ld ' + row.kind + '">' + esc(row.text || " ") + "</p>";
      }).join("") + "</div>" : '<p class="lyr-wait">' + esc(d.line) + "</p>";
    }
    return '<article class="wallet" data-card="' + esc(c.id) + '"><button type="button" class="whead" data-wallet aria-expanded="' + (open ? "true" : "false") + '"><span>' + esc(c.from || "Decision") + "</span><span class=\"wmeta\">" + esc(meta || "Tap to open") + "</span></button>" +
      '<div class="wbody"' + (open ? "" : " hidden") + "><p>" + esc(c.text || c.line || "") + "</p>" + diff +
      (c.recommended ? '<p class="drec">Recommended: ' + esc(c.recommended) + "</p>" : "") + cardButtons(c) + "</div></article>";
  }
  function stackHtml(list, topOpen) {
    return (list || []).map(function (c, i) {
      var open = openCard ? openCard === c.id : (topOpen && i === 0);
      var money = c.money_at_risk && c.amount != null ? " · " + c.currency + " " + c.amount : "";
      var link = /^https:\/\//.test(c.link || "") ? '<p class="dmeta"><a href="' + esc(c.link) + '">' + esc(c.link) + "</a></p>" : "";
      var dis = window.HQ && HQ.sample ? " disabled" : "";
      return '<article class="dcard astack' + (open ? " open" : "") + '"><button class="astackbtn" type="button" data-aopen="' + esc(c.id) + '"><b>' + esc(c.owner_bot || c.owner) + "</b> " + esc(c.preview || c.text) + esc(money) + "</button>" +
        '<div class="abody"' + (open ? "" : " hidden") + "><p>" + esc(c.text) + "</p>" +
        (c.recipient ? "<p>To " + esc(c.recipient) + "</p>" : "") + link +
        (c.deadline ? '<p class="dmeta">' + esc(c.deadline) + "</p>" : "") +
        '<p class="drec">' + esc(c.line) + "</p>" +
        '<div class="dacts"><button class="sendbtn" type="button" data-achoice="yes" data-aid="' + esc(c.id) + '"' + dis + ">Yes</button>" +
        '<button class="copybtn" type="button" data-achoice="no" data-aid="' + esc(c.id) + '"' + dis + ">No</button>" +
        '<button class="copybtn" type="button" data-achoice="edit" data-aid="' + esc(c.id) + '"' + dis + ">Edit</button></div>" +
        (editing === c.id ? '<div class="aedit"><textarea class="fld" rows="4" maxlength="600" data-aedit="' + esc(c.id) + '">' + esc(c.text) + '</textarea><button class="sendbtn" type="button" data-asave="' + esc(c.id) + '"' + dis + ">Save this version</button></div>" : "") +
        '<p class="ferr" data-aerr="' + esc(c.id) + '"></p></div></article>';
    }).join("");
  }
  /* questions stay tappable; a task's reason is its own muted line, never glued to the title */
  function youHtml(items, wallets, openId) {
    var rows = items.map(function (it) {
      if (it.kind === "question" && wallets[it.id]) return '<li class="you-card">' + walletCard(wallets[it.id], it.id === openId) + "</li>";
      var reason = it.reason ? '<p class="why">' + esc(it.reason) + "</p>" : "";
      var code = /^T-/i.test(String(it.id || "")) ? "" : it.id;
      return '<li class="tone-' + esc(it.tone || "") + '"><a href="' + esc(it.href || "#today") + '">' + (code ? "<b>" + esc(code) + "</b> " : "") + esc(it.title) + "</a>" + reason + "</li>";
    }).join("");
    return '<section class="waitlane you" aria-label="Waiting on you"><h2>Waiting on you</h2><ul>' + rows + "</ul></section>";
  }
  function sendChoice(id, choice, text) {
    if (!window.HQ || HQ.sample) return;
    HQ.postJSON("/api/staff/card", { id: id, choice: choice, text: text || "" }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) { editing = ""; openCard = ""; if (window.HQStaff && HQStaff.reload) HQStaff.reload(); return; }
      var p = document.querySelector('[data-aerr="' + id + '"]');
      if (p) p.textContent = (res && res.j && res.j.error) || "Couldn't save that.";
    }, function () {
      var p = document.querySelector('[data-aerr="' + id + '"]');
      if (p) p.textContent = "No connection. Nothing was sent.";
    });
  }

  /* ---------- Home (29 Nov 2026) ----------
     Luke: "questions for you should appear at the top firstly, should be questions and then notifications. and
     then the stats and then the best post card thats already there."
     What this device cleared. One of the page's own alerts (HQLib.clientNotes) is not a message on the desk, so
     its ✕ is kept here: { "x:<the alert's key>": the print of its words }. It stays off Home until its words
     change, or until the alert has gone away by itself (then it is forgotten, so the same alert tomorrow shows
     again). The sample keeps its clears for this page only, and never in localStorage.
     30 Nov 2026 (Luke: "if i delete notifications on my mac or on my phone it should sync across all devices"):
     the same ✕ is ALSO posted to the desk as a mark (/api/staff/need { key, choice: "clear", print }; nobody is
     told), and every board hands the marks back as board.needs.cleared. Home leaves an alert out when its print
     is the one kept here OR the one on the desk (HQLib.clearedFor). The copy here is what makes the ✕ instant
     and work offline; a clear the desk does not have yet is posted when Home is drawn (HQLib.clearPlan), which
     is also how the clears each device made before this reach the others. SENT = the clears of this device the
     desk is known to have held: one of those the desk no longer has was forgotten there (the alert went away),
     so it is forgotten here too. */
  var CLEARED = "bs_hq_cleared", SENT = "bs_hq_cleared_sent", memCleared = {}, goneHere = {}, moreOpen = false;
  /* asked: a post already made (or on its way) for this key and print; again: the ones that got no answer, tried
     once more after the next refresh; refused: the desk said no (not asked again in this visit); held: posts the
     desk took since the board on screen was asked for */
  var asked = {}, again = {}, refused = {}, held = {}, lastAlerts = { list: [], full: false };
  function retryClears() { Object.keys(again).forEach(function (k) { delete asked[k]; }); again = {}; }
  function clearedMap() {
    if (window.HQ && HQ.sample) return memCleared;
    try { var o = JSON.parse(localStorage.getItem(CLEARED) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
  }
  function saveCleared(map) {
    if (window.HQ && HQ.sample) { memCleared = map; return; }
    try { localStorage.setItem(CLEARED, JSON.stringify(map)); } catch (e) {}
  }
  function sentMap() {
    if (window.HQ && HQ.sample) return {};
    try { var o = JSON.parse(localStorage.getItem(SENT) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
  }
  function saveSent(map) {
    if (window.HQ && HQ.sample) return;
    try { localStorage.setItem(SENT, JSON.stringify(map)); } catch (e) {}
  }
  /* the alerts cleared on any device, as the board gave them: { "x:<key>": print } */
  function deskCleared(board) {
    var c = board && board.needs && board.needs.cleared;
    return c && typeof c === "object" && !Array.isArray(c) ? c : {};
  }
  function boardNow() { var S = window.HQStaff; return S && S.board ? S.board() : null; }
  function reloadDesk() { var S = window.HQStaff; return S && S.reload ? S.reload(true) : null; }
  function saved(res) { return !!(res && res.s === 200 && res.j && res.j.ok); }
  /* Clears to the desk: [{ key, print }]. Nothing is sent in the sample. A clear the desk took is written down
     (SENT) and counts as held until a board asked for AFTER it is on screen; then the desk is read once more, so
     this device's kept copy has it too (after "wait", when one is given: the row's leaving motion is not cut short by
     that board landing). A failed post changes nothing: the copy here still hides the alert, and the next
     refresh tries again. */
  function pushClears(list, wait) {
    if (!window.HQ || HQ.sample || !HQ.postJSON || !list || !list.length) return Promise.resolve(false);
    var before = boardNow();
    return Promise.all(list.map(function (x) {
      asked[x.key] = x.print;
      return HQ.postJSON("/api/staff/need", { key: x.key, choice: "clear", print: x.print, text: "Cleared" }).then(function (res) {
        if (!saved(res)) { if (res && res.s === 400) refused[x.key] = x.print; else again[x.key] = 1; return false; }
        if (clearedMap()[x.key] === x.print) { var sent = sentMap(); sent[x.key] = x.print; saveSent(sent); }
        held[x.key] = { print: x.print, board: before, settled: false };
        return true;
      }, function () { again[x.key] = 1; return false; });
    })).then(function (oks) {
      if (!oks.some(Boolean)) return false;
      var settle = function () { list.forEach(function (x) { if (held[x.key] && held[x.key].print === x.print) held[x.key].settled = true; }); };
      var read = function () { var r = reloadDesk(); if (r && r.then) r.then(settle, settle); else settle(); };
      if (wait && wait.then) wait.then(read, read); else read();
      return true;
    });
  }
  /* each time Home is drawn with a board: what the desk holds against what is kept here (HQLib.clearPlan) */
  function syncCleared(board, alerts, local) {
    if (!board || !window.HQ || HQ.sample || !L.clearPlan) return;
    var S = window.HQStaff, heldNow = {};
    Object.keys(held).forEach(function (k) { var h = held[k]; if (h.settled && h.board !== board) delete held[k]; else heldNow[k] = h.print; });
    var sent = sentMap();
    var plan = L.clearPlan({ attention: alerts, local: local, sent: sent, server: deskCleared(board), held: heldNow, fresh: !!(S && S.netAt && S.netAt()) });
    if (plan.drop.length) { plan.drop.forEach(function (k) { delete local[k]; }); saveCleared(local); }
    if (JSON.stringify(plan.sent) !== JSON.stringify(sent)) saveSent(plan.sent);
    var todo = plan.push.filter(function (x) { return asked[x.key] !== x.print && refused[x.key] !== x.print; });
    if (todo.length) pushClears(todo);
  }
  /* After a refresh in which the sheet, the page numbers AND the desk all answered from the network: an alert the
     desk holds as cleared that is no longer raised at all is forgotten there ({ choice: "forget" }, only while
     the desk still holds that print), so the same alert another day shows again on every device. Never from a
     kept copy or a half-answered refresh (those raise fewer alerts), never in the sample. */
  function forgetOnDesk(d) {
    var S = window.HQStaff, board = boardNow();
    if (!board || !window.HQ || HQ.sample || !HQ.postJSON || !L.clearGone) return;
    if (!d || !d.loggedIn || !d.sheetOk || !d.ovOk || !lastAlerts.full) return;
    if (!(S && S.netAt && S.netAt() >= d.startedAt)) return;
    var gone = L.clearGone(lastAlerts.list, deskCleared(board)).filter(function (x) { return asked["f:" + x.key] !== x.print && !held[x.key]; });
    if (!gone.length) return;
    Promise.all(gone.map(function (x) {
      asked["f:" + x.key] = x.print;
      return HQ.postJSON("/api/staff/need", { key: x.key, choice: "forget", print: x.print }).then(function (res) {
        if (!saved(res) && !(res && res.s === 400)) again["f:" + x.key] = 1;
        return saved(res);
      }, function () { again["f:" + x.key] = 1; return false; });
    })).then(function (oks) { if (oks.some(Boolean)) reloadDesk(); });
  }
  /* an alert that is no longer raised is forgotten; only once every answer is in (a half-loaded page raises fewer) */
  function forgetGone(map, alerts) {
    var live = {}, changed = false;
    (alerts || []).forEach(function (a) { if (a && a.key) live["x:" + a.key] = 1; });
    Object.keys(map).forEach(function (k) { if (!live[k]) { delete map[k]; changed = true; } });
    if (changed) saveCleared(map);
  }
  /* kept on this device at once: ✕ on one of the page's own alerts (the click then posts it to the desk as
     well, pushClears), and any Done or ✕ in the sample (nothing is sent there) */
  function keepHere(x) {
    if (x.local) { var map = clearedMap(); map[x.key] = x.print; saveCleared(map); }
    else goneHere[x.key] = 1;
    return Promise.resolve({ s: 200, j: { ok: true } });
  }
  /* the red number on the Home tab (the phone's bar and the desktop rail): hidden at 0 */
  function drawBadge(n) {
    var b = $("homeBadge"); if (!b) return;
    n = Math.max(0, Math.floor(Number(n) || 0));
    b.hidden = !n;
    b.textContent = n ? (n > 99 ? "99+" : String(n)) : "";
    if (n) b.setAttribute("aria-label", n + (n === 1 ? " thing" : " things") + " on Home"); else b.removeAttribute("aria-label");
  }
  var lastHome = null;
  /* 30 Nov 2026 (speed): Home is drawn each time an answer lands (js/hq.js landed()), not once at the end, so
     most of those draws have nothing new. A QUIET draw (the answers landing, the 5-minute refresh) that would
     put the very same page there leaves it alone: nothing flickers, no chart draws in a second time, a field
     keeps its cursor. A draw Luke caused (a tap, an answer saved) always draws. */
  var homeHtml = null, homeEpoch = 0, pendingAction = Object.create(null);
  var unfolded = Object.create(null);
  function rememberQuestions(el) {
    if (!el || !el.querySelectorAll) return;
    [].forEach.call(el.querySelectorAll("[data-home-question]"), function (node) {
      unfolded[node.getAttribute("data-home-question")] = !!node.open;
    });
  }
  document.addEventListener("click", function (ev) {
    var jump = ev.target && ev.target.closest && ev.target.closest("[data-home-jump]");
    if (!jump || !jump.getAttribute) return;
    var k = jump.getAttribute("data-home-jump");
    if (["questions", "notes", "work"].indexOf(k) === -1) return;
    var group = $("home-" + k);
    if (!group || !group.scrollIntoView) return;
    group.scrollIntoView({ block: "start" });
    if (group.focus) group.focus({ preventScroll: true });
  });
  function drawHome(quiet) {
    var el = $("phoneHome"); if (!el || !window.HQ) return;
    var focused = document.activeElement;
    if (quiet === true && focused && focused.hasAttribute && focused.hasAttribute("data-nf") && el.contains && el.contains(focused)) return;
    rememberQuestions(el);
    var V = window.HQLook;
    var board = window.HQStaff && HQStaff.board ? HQStaff.board() : null;
    var sheet = HQ.sheet ? HQ.sheet() : null;
    var ov = HQ.overview ? HQ.overview() : null;
    if (!V) { el.innerHTML = '<p class="look-empty">The layout did not load. <button type="button" class="sendbtn" data-look-retry>Retry</button></p>'; return; }
    var sample = !!HQ.sample, now = Date.now();
    /* ONE list (board.needs.items, the same one needs_you gives the bots), split in two: what he answers, and
       what he should know. An older copy of the board has no group on its items: HQLib.needGroup has the rule. */
    var items = board && board.needs && Array.isArray(board.needs.items) ? board.needs.items : null;
    var split = L.homeSplit(items || []);
    var serverNotes = split.notes.filter(function (x) { return !goneHere[x.key]; });
    var alerts = [], alertsOk = true;
    try { alerts = L.attention({ sheet: sheet, ov: ov, board: board }); } catch (e) { alerts = []; alertsOk = false; }
    var cleared = clearedMap();
    /* 30 Nov 2026: a clear kept here before numbers stopped counting gets its new print (HQLib.renewPrints) */
    if (alertsOk && L.renewPrints && L.renewPrints(alerts, cleared)) saveCleared(cleared);
    /* 30 Nov 2026: an attention() that threw raised nothing, which is not "every alert went away" */
    var full = !!(sheet && ov && board && alertsOk);
    if (full) forgetGone(cleared, alerts);
    lastAlerts = { list: alerts, full: full };
    /* 30 Nov 2026 (clears sync): what the desk holds against what is kept here, then ONE map of what is cleared
       on any device (the print must still match) */
    if (alertsOk) syncCleared(board, alerts, cleared);
    if (L.clearedFor) cleared = L.clearedFor(alerts, cleared, deskCleared(board));
    /* the page's own alerts come after the server's notes; a duty HQ is already chasing is not said twice */
    var notes = serverNotes.concat(L.clientNotes(alerts, serverNotes, cleared));
    var qN = split.questions.length;
    /* a board with no list at all (a very old copy): the server's count still heads the page */
    if (!items && board) {
      var allWaiting = (board.waiting && board.waiting.luke) || [];
      qN = board.needs && typeof board.needs.total === "number" ? board.needs.total : V.needTotal({ messages: allWaiting, sightings: board.sightings, auto: board.auto, healthNeeds: [] }).total;
    }
    var pulse = V.homePulse({ questions: qN, notes: notes.length });
    var today = (board && board.today) || (sheet && sheet.today) || "";
    nItems = Object.create(null); nNote = Object.create(null);
    /* 1. what he answers: one card each (HQLook.needCardHtml). No heading when there is none. */
    var questions = split.questions.length ? '<section class="hsec" aria-label="Questions for you"><h2 class="t-lbl">Questions for you <b>· ' + split.questions.length + "</b></h2>" + askHtml(split.questions) + "</section>" : "";
    if (!items && qN > 0) {
      questions += '<section class="home-retry"><p>HQ has a question count but could not load the details.</p><button class="copybtn" type="button" data-look-retry>Reload questions</button></section>';
    }
    /* 2. what he should know: one compact row each (HQLook.noteRowHtml). The first six, the rest behind a fold. */
    var row = function (x) {
      if (!x || !x.key) return "";
      nItems[x.key] = x; nNote[x.key] = 1;
      return V.noteRowHtml(x, { sample: sample, open: !!nOpen[x.key], draft: nDraft[x.key], now: now });
    };
    var team = sheet && sheet.team;
    if (team && (team.late || team.blocked)) {
      questions += '<section class="hsec" aria-label="Team action"><h2 class="t-lbl">Team action · São Paulo</h2><a class="dmeta" href="#team">' + esc(team.late || 0) + ' late · ' + esc(team.blocked || 0) + ' blocked · Open Team ›</a></section>';
    }
    var groups = Object.create(null), order = [];
    notes.forEach(function (x) {
      var k = x.incident || x.issueId || (x.title && x.text ? [x.from || x.bot || "", x.title, x.text].join("|") : x.key);
      if (!groups[k]) { order.push(k); groups[k] = []; }
      groups[k].push(x);
    });
    function groupHtml(k) {
      var list = groups[k].slice().sort(function (a,b) { return (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0); });
      return row(list[0]) + (list.length > 1 ? '<li><details><summary>' + (list.length - 1) + ' earlier updates</summary><ul class="notes">' + list.slice(1).map(row).join("") + '</ul></details></li>' : "");
    }
    var SHOW = 6, first = order.slice(0, SHOW), rest = order.slice(SHOW);
    var noteList = notes.length ? '<section class="hsec" aria-label="Notifications"><h2 class="t-lbl">Notifications <b>· ' + notes.length + '</b></h2><ul class="notes">' + first.map(groupHtml).join("") + "</ul>" +
      (rest.length ? '<details class="notes-more"' + (moreOpen ? " open" : "") + "><summary>" + rest.length + ' more</summary><ul class="notes">' + rest.map(groupHtml).join("") + "</ul></details>" : "") + "</section>" : "";
    /* 3. how the audience is doing: the follower cards and the monthly listeners (js/hq-growth.js) */
    var stats = sheet && L.homeStatsHtml ? L.homeStatsHtml({ growth: sheet.growth, artist: sheet.artist }) : "";
    var covers = {};
    ((ov && ov.songs) || []).forEach(function (s) { if (s && s.title) covers[s.title] = s.cover || ""; });
    var hero = V.releaseHero((board && board.releases) || [], today, covers);
    var miles = V.milestones((sheet && sheet.songs) || []);
    /* 4. the best post (it was "Monday pick"): information only, as fresh as the last Instagram read */
    var best = bestHtml("Best post right now", now);
    var status = window.HQOperators ? HQOperators.place("home") : "";
    /* 15 Dec 2026: what is posting now and next, with failed, to verify and unconfirmed kept apart (js/hq-edits.js) */
    if (window.HQEdits && HQEdits.nowCard) status += HQEdits.nowCard("home");
    var html = V.homeHtml({ pulse: pulse, questions: questions, notes: noteList, operations: status, unreadable: !items, stats: stats, milestones: miles, best: best, hero: hero });
    if (!(quiet === true && html === homeHtml && el.firstChild)) {
      el.innerHTML = html; homeHtml = html;
      /* 28 Nov 2026 (HQ motion): "2 questions · 5 notifications" rolls the first time it is on screen and when a
         count changes (after an answer it ticks down); a redraw with the same counts does nothing (js/hq-numbers.js) */
      if (window.HQNumbers && window.HQNumbers.scan) window.HQNumbers.scan(el);
    }
    /* the red number: every row Home shows. Only once the desk has answered (before that it is not known). */
    var total = pulse.questions + pulse.notes;
    if (board) {
      drawBadge(total);
      /* the HQ apps' badge is this same number while HQ is open (js/hq-app.js) */
      if (lastHome !== total) { lastHome = total; try { document.dispatchEvent(new CustomEvent("hq:home", { detail: { count: total, questions: pulse.questions, notes: pulse.notes } })); } catch (e) {} }
    }
    var ads = $("adsGauge");
    if (ads) ads.innerHTML = gaugeHtml(L.spendGauge(sheet && sheet.money && sheet.money.cap));
  }
  /* the fold under the first six notifications stays as he left it across redraws */
  document.addEventListener("toggle", function (ev) {
    var t = ev.target;
    if (t && t.classList && t.classList.contains("notes-more")) moreOpen = !!t.open;
  }, true);
  /* logged out: the number goes with the rest */
  document.addEventListener("hq:login", function () {
    lastHome = homeHtml = null; homeEpoch++;
    pendingAction = Object.create(null); unfolded = Object.create(null);
    nOpen = Object.create(null); nDraft = Object.create(null); nItems = Object.create(null); nNote = Object.create(null);
    var home = $("phoneHome"); if (home) home.innerHTML = "";
    drawBadge(0);
  });

  /* v18 (21 Nov 2026, Luke): one card per item of the ONE list (board.needs.items). A decision is one short
     question with Yes / No / Reply; the email opens only on Reply and can be edited. An ask has a reply box,
     plus Done when it is an action. Answers are recorded the way they were before (needCard's "via"). The
     drawing is HQLook.needCardHtml; what a tap sends is below. Typing survives the 5-minute refresh. */
  /* 29 Nov 2026 (Home): nItems holds the questions AND the notifications (drawHome empties it once, before
     both lists are drawn); nNote says which keys are notifications */
  var nOpen = Object.create(null), nDraft = Object.create(null), nItems = Object.create(null), nNote = Object.create(null);
  function askHtml(items) {
    var V = window.HQLook;
    return (items || []).map(function (x, i) {
      if (!x || !x.key) return "";
      nItems[x.key] = x;
      var card = V.needCardHtml(x, { first: i === 0, open: !!nOpen[x.key], draft: nDraft[x.key], sample: !!(window.HQ && HQ.sample) });
      if (i === 0 || !x.title && !x.text) return card;
      var sender = x.from || x.to || "";
      return '<details class="home-question" data-home-question="' + esc(x.key) + '"' +
        (unfolded[x.key] ? " open" : "") + '><summary><span>' +
        (sender ? '<small>' + esc(sender) + '</small>' : '') + esc(x.title || x.text) +
        '</span></summary>' + card + '</details>';
    }).join("");
  }
  function nErr(key, text) {
    var p = document.querySelector('[data-nerr="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]');
    if (p) p.textContent = text || "";
  }
  function nFields(key) {
    var x = nItems[key] || {};
    var sel = function (f) { return document.querySelector('[data-nk="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"][data-nf="' + f + '"]'); };
    if (x.email) {
      var e = {};
      ["to", "cc", "subject", "body"].forEach(function (f) { var el = sel(f); e[f] = el ? String(el.value || "") : ""; });
      return { email: e, text: window.HQLook.needEmailText(e) };
    }
    var t = sel("text");
    return { text: t ? String(t.value || "").trim() : "" };
  }
  /* one tap -> one write, the same endpoints as before v18 */
  function nSend(x, act, text) {
    var j = function (path, body) { return HQ.postJSON(path, body); };
    /* 29 Nov 2026 (Home): ✕ on a notification clears it and tells no bot. A message is settled as "cleared";
       anything else gets its mark (choice "clear": the desk records the mark and sends nothing). */
    if (act === "clear") return x.via === "message" ? j("/api/staff/resolve", { id: x.id, note: "cleared" }) : j("/api/staff/need", { key: x.key, choice: "clear", text: "Cleared" });
    if (x.via === "message") {
      if (act === "done") return j("/api/staff/resolve", { id: x.id, note: "done" });
      var said = act === "yes" ? x.yes.choice : act === "no" ? x.no.choice : text;
      if (act !== "send" && String(said).trim().length < 2) said = "Answer: " + said;
      return j("/api/staff/message", { to: x.to, text: said, needs: "none", re: x.id, note: act === "send" ? "" : String((act === "yes" ? x.yes : x.no).choice).slice(0, 240) });
    }
    if (x.via === "case") {
      var c = act === "yes" ? x.yes : act === "no" ? x.no : { choice: "respond" };
      return j("/api/staff/case", { id: x.id, choice: c.choice, text: act === "send" ? text : (c.text || "") });
    }
    if (x.via === "card") return j("/api/staff/card", { id: x.id, choice: act === "send" ? "edit" : act, text: act === "send" ? text : "" });
    /* mark: a sign-in, access, a task, a bot waiting on his yes */
    var body = { key: x.key, to: x.to };
    if (act === "yes" || act === "no") { body.text = (act === "yes" ? x.yes : x.no).text || (act === "yes" ? "Yes" : "No"); body.choice = act; }
    else if (act === "done") { body.text = "Done: " + (x.title || x.text || ""); body.choice = "done"; }
    else { body.text = text; body.done = x.type === "decision"; body.choice = "reply"; }
    return j("/api/staff/need", body);
  }
  document.addEventListener("input", function (ev) {
    var el = ev.target;
    var key = el && el.getAttribute && el.getAttribute("data-nk"), f = el && el.getAttribute && el.getAttribute("data-nf");
    if (!key || !f) return;
    if (f === "text") nDraft[key] = String(el.value || "");
    else { var d = nDraft[key] && typeof nDraft[key] === "object" ? nDraft[key] : Object.assign({}, (nItems[key] || {}).email || {}); d[f] = String(el.value || ""); nDraft[key] = d; }
  });
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-nact]");
    if (!b || !window.HQ) return;
    var key = b.getAttribute("data-nk"), act = b.getAttribute("data-nact"), x = nItems[key];
    if (!x || pendingAction[key] || ["reply", "send", "yes", "no", "clear", "done"].indexOf(act) === -1) return;
    if ((act === "yes" && !x.yes) || (act === "no" && !x.no)) return;
    if (act === "reply") {
      nOpen[key] = !nOpen[key]; drawHome();
      if (nOpen[key]) { var first = document.querySelector('[data-nk="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"][data-nf]'); if (first) first.focus(); }
      return;
    }
    /* 29 Nov 2026 (Home): ✕ on one of the page's own alerts is kept on this device, and so is a notification's
       Done or ✕ in the sample (so the row can be seen leaving): the row leaves at once, without waiting for
       the desk. 30 Nov 2026: the alert's ✕ is then posted to the desk too (below), never in the sample. */
    var here = !!nNote[key] && (act === "done" || act === "clear") && (!!x.local || !!HQ.sample);
    if (HQ.sample && !here) { nErr(key, "This is the sample: nothing is sent."); return; }
    var text = "";
    if (act === "send") {
      text = nFields(key).text;
      if (String(text).replace(/^(To|CC|Subject|Body):\s*$/gim, "").trim().length < 2) { nErr(key, "Write the reply first."); return; }
    }
    var epoch = homeEpoch;
    pendingAction[key] = true;
    function unlock() {
      if (epoch !== homeEpoch) return;
      delete pendingAction[key];
      b.disabled = false;
      if (card && card.removeAttribute) card.removeAttribute("aria-busy");
    }
    b.disabled = true; nErr(key, "");
    var card = b.closest && b.closest(".needcard, .note");
    if (card && card.setAttribute) card.setAttribute("aria-busy", "true");
    /* 30 Nov 2026 (clears sync): the same ✕, on the desk, so the alert is gone on his other devices too. The desk
       is read again only once the row has left (rowLeft, called in fin below). */
    var rowLeft = null;
    if (here && x.local && x.print && !HQ.sample) pushClears([{ key: x.key, print: x.print }], new Promise(function (done) { rowLeft = done; }));
    (here ? keepHere(x) : nSend(x, act, text)).then(function (res) {
      if (epoch !== homeEpoch) { if (rowLeft) rowLeft(); return; }
      if (res && res.s === 200 && res.j && res.j.ok !== false) {
        delete nOpen[key]; delete nDraft[key]; delete unfolded[key];
        try { document.dispatchEvent(new CustomEvent("hq:decided", { detail: { ok: true, id: x.id, say: act === "clear" ? "Cleared" : "" } })); } catch (e) {}
        /* 28 Nov 2026 (motion, Luke: "modern and cool"): the answer is saved, so the card draws its check and
           folds away (HQMotion.done, 660ms) and only THEN is it hidden and the list asked for again; when the
           fresh list is drawn the count at the top rolls down to its new number. Only here: an answer that did
           not save shows its sentence below and the card stays as it was. */
        /* 29 Nov 2026 (Home): Home is drawn again with the fresh list (it was only hidden until the next
           refresh), so the row is gone, the counts roll down and the red number follows. A clear kept on this
           device changes nothing on the desk: Home alone is drawn again. */
        var fin = function () {
          if (epoch !== homeEpoch) { if (rowLeft) rowLeft(); return; }
          if (card) {
            card.classList.add("gone");
            var fold = card.closest && card.closest("[data-home-question]");
            if (fold) fold.hidden = true;
          }
          var again = here ? null : (window.HQStaff && HQStaff.reload ? HQStaff.reload(true) : null);
          var redraw = function () { if (epoch !== homeEpoch) return; unlock(); drawHome(); var N = window.HQNumbers; if (N && N.scan) N.scan(); };
          if (here) redraw(); else if (again && again.then) again.then(redraw, unlock); else unlock();
          if (rowLeft) rowLeft();
        };
        var M = window.HQMotion;
        if (M && M.done) M.done(card).then(fin, fin); else fin();
        return;
      }
      unlock(); nErr(key, (res && res.j && res.j.error) || "That didn't send. Nothing changed.");
    }, function () { if (epoch === homeEpoch) { unlock(); nErr(key, "Connection lost. Check the latest status before retrying."); } });
  });

  /* "Best post right now" (29 Nov 2026; it was "Monday pick"): the top ranked Instagram post and the runner-up
     from the ranking the page already has (the server reads Instagram every hour and ranks again on every
     request; HQ asks on every 5-minute refresh). No Yes / No: a question about it is a card under Questions.
     The drawing is HQLook.bestPostHtml. */
  function bestHtml(title, now) {
    var ig = window.HQ && HQ.instagram ? HQ.instagram() : null;
    var ranking = ig && ig.ranking;
    if (!ranking || !(ranking.ranked || []).length || !window.HQLook) return "";
    var songs = [];
    var ov = HQ.overview && HQ.overview();
    var sheet = HQ.sheet && HQ.sheet();
    ((ov && ov.songs) || []).forEach(function (s) { songs.push({ title: s.title, cover: s.cover || "" }); });
    ((sheet && sheet.songs) || []).forEach(function (s) { if (!songs.some(function (x) { return x.title === s.song; })) songs.push({ title: s.song, cover: s.cover || "" }); });
    var st = ig.status || {};
    return HQLook.bestPostHtml(L.mondayPick(ranking, null, songs), { title: title, readAt: st.lastOkAt || st.lastRead || null, now: now });
  }

  /* the lyrics card is walletCard() with the diff (18 Nov 2026: the unused lyricsCard()/loadLyrics() were removed) */

  function drawWeek() {
    var el = $("weekAhead"); if (!el || !window.HQ) return;
    var board = window.HQStaff && HQStaff.board ? HQStaff.board() : null;
    var ov = HQ.overview ? HQ.overview() : null;
    var today = (board && board.today) || (HQ.sheet() && HQ.sheet().today) || "";
    var items = L.weekAhead({ today: today, releases: (board && board.releases) || [], homeCard: (ov && ov.homeCard) || null });
    el.innerHTML = items.length ? '<h2 class="t-lbl">Next 7 days</h2><ol class="week">' + items.map(function (x) {
      return '<li class="wk ' + esc(x.kind) + '"><a href="' + esc(x.href) + '"><i></i><span>' + esc(L.day(x.date)) + "</span><b>" + esc(x.title) + "</b></a></li>";
    }).join("") + "</ol>" : "";
  }

  function drawTeam() {
    var el = $("teamStrip"); if (!el || !window.HQStaff || !HQStaff.board || !HQStaff.board()) return;
    var sheet = HQ.sheet ? HQ.sheet() : null;
    var workers = (HQStaff.board().staff || []).map(function (w) { return L.workerView(w, sheet, HQStaff.board().today); });
    var dots = L.teamDots(workers);
    el.innerHTML = dots.length ? '<div class="dots" role="group" aria-label="Team status">' + dots.map(function (d) {
      return '<button class="dotbtn ' + d.tone + '" type="button" data-dot="' + esc(d.slug) + '" aria-label="' + esc(d.name + ", " + d.label) + '"><i></i><span>' + esc(d.name) + "</span></button>";
    }).join("") + "</div>" : "";
  }

  function draw(quiet) { drawHome(quiet === true); drawWeek(); drawTeam(); }

  /* the answers are in (and every 5 minutes): quietly, see drawHome. 30 Nov 2026: a clear that did not reach the
     desk is tried again now, and the desk is told which cleared alerts went away by themselves. */
  document.addEventListener("hq:refreshed", function (ev) { retryClears(); draw(true); forgetOnDesk(ev && ev.detail); });
  /* 30 Nov 2026 (clears sync): coming back to HQ (he just cleared something on the other device) reads the desk
     again when the board on screen is more than half a minute old; the full refresh keeps its 5 minutes */
  document.addEventListener("visibilitychange", function () {
    var S = window.HQStaff;
    if (document.hidden || !S || !S.reload || !S.netAt || !boardNow()) return;
    if (Date.now() - S.netAt() > 30000) S.reload();
  });
  /* 30 Nov 2026 (speed): js/hq.js draws Home through this the moment the desk, the sheet, Instagram or the page
     numbers land, and from this device's kept copies before the shell is shown */
  window.HQPhone = { draw: function () { draw(true); } };
  /* a post picture whose Instagram link has expired: the song's cover, else a plain tile (18 Nov 2026) */
  document.addEventListener("error", function (ev) {
    var t = ev.target;
    if (!t || t.tagName !== "IMG" || !t.hasAttribute("data-fallback")) return;
    var f = t.getAttribute("data-fallback");
    t.removeAttribute("data-fallback");
    if (f) { t.src = f; return; }
    var s = document.createElement("span"); s.className = "nothumb"; t.parentNode && t.parentNode.replaceChild(s, t);
  }, true);
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("[data-aopen],[data-achoice],[data-asave]");
    if (a) {
      if (a.hasAttribute("data-aopen")) { openCard = a.getAttribute("data-aopen"); drawHome(); return; }
      var id = a.getAttribute("data-aid") || a.getAttribute("data-asave");
      if (a.getAttribute("data-achoice") === "edit") { editing = id; openCard = id; drawHome(); return; }
      if (a.hasAttribute("data-asave")) {
        var box = document.querySelector('[data-aedit="' + id + '"]');
        sendChoice(id, "edit", box ? box.value : "");
        return;
      }
      if (a.getAttribute("data-achoice") === "yes" || a.getAttribute("data-achoice") === "no") sendChoice(id, a.getAttribute("data-achoice"));
      return;
    }
    var t = ev.target.closest && ev.target.closest("[data-expand],[data-wallet],[data-snooze],[data-dot],[data-source],.gapbtn");
    if (!t) return;
    if (t.hasAttribute("data-wallet")) {
      var card = t.closest(".wallet");
      openId = card && card.getAttribute("data-card") === openId ? "" : (card ? card.getAttribute("data-card") : "");
      draw();
      return;
    }
    if (t.hasAttribute("data-source")) {
      var was = t.getAttribute("data-said");
      if (was) { t.textContent = "Source"; t.removeAttribute("data-said"); }
      else { t.setAttribute("data-said", "1"); t.textContent = t.getAttribute("data-source"); }
      return;
    }
    if (t.hasAttribute("data-expand")) {
      var p = t.previousElementSibling;
      if (p) p.classList.toggle("open");
      t.textContent = p && p.classList.contains("open") ? "Less" : "More";
      return;
    }
    if (t.hasAttribute("data-snooze")) { snooze(t.getAttribute("data-snooze")); return; }
    if (t.classList.contains("gapbtn")) {
      var why = t.nextElementSibling;
      if (why) { why.hidden = !why.hidden; t.setAttribute("aria-expanded", why.hidden ? "false" : "true"); }
      return;
    }
    var slug = t.getAttribute("data-dot");
    if (!slug) return;
    var card = document.getElementById("team-" + slug);
    if (card) { card.classList.add("pin"); card.open = true; card.hidden = false; card.scrollIntoView({ block: "nearest" }); }
    if (location.hash !== "#team") location.hash = "#team";
  });

  function toast(msg) {
    var t = $("lookToast");
    if (!t) {
      t = document.createElement("p");
      t.id = "lookToast";
      t.className = "look-toast";
      t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2400);
  }
  document.addEventListener("hq:decided", function (ev) {
    var d = (ev && ev.detail) || {};
    toast(d.ok ? (d.say || "Done") : (d.error || "That didn't send"));
  });
  var swipe = null;
  document.addEventListener("pointerdown", function (ev) {
    var card = ev.target.closest && ev.target.closest(".wallet");
    if (!card || (ev.target.closest && ev.target.closest("button, a, textarea, input"))) return;
    swipe = { x: ev.clientX, y: ev.clientY, card: card };
  });
  document.addEventListener("pointerup", function (ev) {
    if (!swipe) return;
    var dx = ev.clientX - swipe.x, dy = ev.clientY - swipe.y, card = swipe.card;
    swipe = null;
    var btn = null;
    if (dy > 72 && dy > Math.abs(dx)) btn = card.querySelector("[data-snooze]");
    else if (dx > 72 && Math.abs(dx) > Math.abs(dy)) btn = card.querySelector(".sendbtn");
    else if (dx < -72 && Math.abs(dx) > Math.abs(dy)) btn = card.querySelector("[data-decide].copybtn");
    if (!btn && dy > 72) { snooze(card.getAttribute("data-card")); toast("Snoozed"); return; }
    if (btn && !btn.disabled) btn.click();
  });
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-look-retry]");
    if (b && window.HQ && HQ.refresh) HQ.refresh();
  });
})();

/* Read-only checks on the studio Mac. Control requests affect only the indicated check. */
(function(){
  "use strict";
  var info=null, seen=0, inflight=false, generation=0, message="", busy="", failed=false, expanded={}, selected={}, only={};
  var labels={
    coordination:["Services","Checks the farm, media drives, editing tools and saved receipts."],
    recovery:["Restart & backup","Checks the Mac startup record and the most recent restore test."],
    instagram:["Instagram","Checks account assignments and recent posting evidence."],
    tiktok:["TikTok","Checks phone assignments, recent activity and overdue posts."],
    shorts:["YouTube Shorts","Checks channel pairing and the open Studio ticket. Check again never uploads a file."],
    inbox:["Daily brief","Looks for the current briefing in the São Paulo workday."],
    ideas:["Creative directions","Ranks styles with five or more decisions for the next brief."],
    distribution:["RouteNote","Checks distributor replies and store confirmations separately from approval."],
    artwork:["Store listings","Checks evidence for the current release across the stores."],
    web:["Release pages","Checks the landing page and the destination of the track link."],
    ads:["Campaign report","Checks for current campaign reporting. This cannot spend money."],
    lyrics:["Lyrics","Checks delivery evidence for the current release."],
    rights:["Rights","Checks the recognition and ownership records for the current release."],
    capacity:["Footage & storage","Checks the media inventory and free space on the Mac."],
    learning:["Editor feedback","Summarizes review decisions and which revisions were accepted."]
  };
  function age(at){
    if (!at) return "No report";
    var min=Math.max(0,Math.floor(((info.now||Date.now())+Date.now()-seen-at)/60000));
    return min<1?"Just now":min<60?min+"m ago":min<1440?Math.floor(min/60)+"h ago":Math.floor(min/1440)+"d ago";
  }
  function online() {
    if (!info || failed || !info.online) return false;
    if (!info.now || !info.at) return !!info.online;
    var elapsed = info.now + Date.now() - seen - info.at;
    return elapsed >= 0 && elapsed < 12 * 60000;
  }
  function status(j) {
    if (failed) return "unknown";
    return j.paused?"paused":!online()?"offline":j.pending?"queued":!j.result?"waiting":j.stale?"stale":
      j.result.state==="ok"&&info.owner&&!info.sample&&!HQ.sample&&j.work&&Number.isSafeInteger(j.work.needs)&&j.work.needs>0?"review":j.result.state;
  }
  var words={unknown:"Unconfirmed",ok:"Clear",review:"Review",error:"Error",waiting:"No evidence",offline:"Offline",paused:"Paused",queued:"Queued",stale:"Overdue"};
  function good(j){return status(j)==="ok";}
  function needs(j){return !good(j)&&!j.paused&&status(j)!=="queued";}
  function workReport(j){
    var w=j.work;
    if(!w||failed||!info.owner||info.sample||HQ.sample||j.paused||j.pending||!Number.isSafeInteger(w.at))return "";
    var names={accounts:"Enabled accounts",reported:"Reported by phone · 7 days",matched:"Profile matches",attention:"Posts to inspect",
      pending:"Awaiting proof",routines:"Routine checks to review",measured:"Fresh follower counts",assignment:"Check assignment",
      officialFollowers:"Official followers",ranked:"Comparable official posts",movieGap:"Movie edits needed",englishGap:"English edits needed",
      decisions:"Review decisions",ideas:"Creative proposals",paired:"Channels connected",booked:"Bookings",unpaired:"Unpaired channels",
      held:"Held drafts",captions:"Caption holds",recorded:"Evidence recorded",today:"Bookings today",tomorrow:"Tomorrow",
      services:"Services checked",failing:"Services down",unknown:"Unknown",channels:"Active channels",commits:"Main branch updates",
      clean:"Clean checkout",groups:"Groups",comparable:"Comparable groups",auditOpen:"Evidence to collect",
      pageMatch:"Page match",home:"Home page",landing:"Song page",track:"Direct link",due:"Due"};
    var ideas={match:"Instagram · Begin mid-turn. Match the eyeline across two locations and loop back on the turn.",
      pause:"TikTok · Open with the reply, reveal the question and cut to the first downbeat.",
      ink:"YouTube · Match a small gesture into a wide shot. Return to the opening silhouette.",
      note:"Instagram · A half-finished note. Change one detail with each phrase.",
      exit:"TikTok · Cut from an empty chair to a walk through the door.",
      light:"Instagram · Start in a reflection. Reveal the subject on the last word.",
      street:"TikTok · Streetlights from a moving window with one still line of text."};
    var values=w.values||{}, bits=[];
    Object.keys(names).forEach(function(k){
      if(!Number.isSafeInteger(values[k])||values[k]<0)return;
      var flag=["pageMatch","home","landing","track","due","clean","recorded"].indexOf(k)>=0;
      var v=flag?(values[k]?"Yes":"No"):values[k].toLocaleString("en-IE");
      bits.push("<div><dt>"+names[k]+"</dt><dd>"+v+"</dd></div>");
    });
    var options=j.id==="ideas"&&Array.isArray(w.ideas)?w.ideas.filter(function(k){return typeof k==="string"&&Object.prototype.hasOwnProperty.call(ideas,k);}).map(function(k){return "<li>"+ideas[k]+"</li>";}):[];
    return '<div class="work-report"><strong>Mac report · '+age(w.at)+'</strong>'+
      (bits.length?'<dl>'+bits.join("")+'</dl>':'')+(options.length?'<details class="op-ideas"><summary>See creative proposals</summary><ul>'+options.join("")+'</ul></details>':'')+
      (Number.isSafeInteger(w.needs)&&w.needs>0?'<p>'+w.needs+(w.needs===1?" open item":" open items")+' in the private Mac report.</p>':'')+'</div>';
  }
  function render(area) {
    // Farm Home reflects the accounts themselves. Worker history and controls live under Phones.
    if(area==="accounts"){
      var check=window.HQEdits && window.HQEdits.accountCheck ? window.HQEdits.accountCheck() : {state:"waiting",text:"Checking accounts…"};
      if(check.state==="ok" && (failed || !online()))check={state:"waiting",text:"Waiting for a fresh report"};
      return '<section class="op-box"><button type="button" class="op-head" data-farea="farm"><i data-os="'+check.state+'"></i><strong>Account checks</strong><span>'+check.text+'</span><b aria-hidden="true">›</b></button></section>';
    }
    if (!info) return failed?'<div class="op-box"><button type="button" class="op-head" data-op="refresh">Worker reports unavailable · Retry</button></div>':"";
    var rows=info.jobs.filter(function(j){return Object.prototype.hasOwnProperty.call(labels,j.id) &&
      (area!=="phones"||["tiktok","instagram","shorts","coordination","ideas","capacity","learning"].indexOf(j.id)>=0);});
    var alerts=rows.filter(needs), ok=rows.filter(good).length, paused=rows.filter(function(j){return j.paused;}).length;
    var active=expanded[area]===true, list=only[area]?alerts:rows;
    var title="Mac workers";
    var summary=failed?"Refresh failed":!online()?(info.at?"Mac offline":"Awaiting first report"):alerts.length?alerts.length+" to review":ok===rows.length?"All clear":ok+" clear";
    var h='<section class="op-box"><button type="button" data-op="show" aria-expanded="'+active+'" class="op-head"><i data-os="'+(failed||!online()?"error":alerts.length?"review":ok===rows.length?"ok":"waiting")+'"></i><strong>'+title+'</strong><span>'+summary+'</span><b aria-hidden="true">'+(active?"−":"+")+'</b></button>';
    if (!active)return h+'</section>';
    h+='<div class="op-well"><div class="op-tools"><small>'+ok+' of '+rows.length+' clear · '+(paused?paused+' paused · ':'')+age(info.at)+'</small><button type="button" data-op="refresh"'+(busy?' disabled':'')+'>Refresh</button></div>';
    if(info.owner && !info.sample && !HQ.sample)h+='<p>Pausing a check leaves scheduled posts running.</p>';
    if (alerts.length || only[area]) h+='<button type="button" class="op-filter" data-op="filter" aria-pressed="'+!!only[area]+'">'+(only[area]?"Show all":"Needs attention only")+'</button>';
    if(message)h+='<p role="status">'+message+'</p>';
    if(!list.length)h+='<p>No checks need attention.</p>';
    list.forEach(function(j){
      var open=selected[area]===j.id,s=status(j),r=j.result;
      h+='<div class="op-job"><button type="button" data-op="detail" data-id="'+j.id+'" aria-expanded="'+open+'"><i data-os="'+s+'"></i><strong>'+labels[j.id][0]+'</strong><span>'+words[s]+'</span></button>';
      if(open){
        var why=window.HQLib&&HQLib.suiteCheckWhy?HQLib.suiteCheckWhy(s,j,info):"";
        if(s==="unknown")why="Refresh to check the latest result.";
        if(s==="review"&&r&&r.state==="ok")why="The Mac report still has open items.";
        h+='<div class="op-desc"><p>'+labels[j.id][1]+'</p>'+(why?'<p class="op-why">'+why+'</p>':'')+'<small>'+(j.minutes?'Every '+j.minutes+' min · ':'')+(r?age(r.at)+' · '+r.checked+' checked'+(r.issues?' · '+r.issues+' flagged':''):'Awaiting evidence')+'</small>';
        h+=workReport(j);
        var history=(j.history||[]).filter(function(result){return !r||result.at!==r.at;});
        if(history.length)h+='<details class="op-history"><summary>Previous checks</summary><ol aria-label="Recent results, latest first">'+history.map(function(result){
          return '<li><i data-os="'+result.state+'"></i>'+words[result.state]+' · '+age(result.at)+'</li>';
        }).join("")+'</ol></details>';
        if(info.owner && !info.sample && !HQ.sample){
          var attr=' type="button" data-id="'+j.id+'" data-version="'+j.version+'"'+(failed||busy?' disabled':'');
          if(!j.paused)h+='<button'+attr+' data-op="check"'+(j.pending?' disabled':'')+'>'+(j.pending?"Check queued":"Check again")+'</button>';
          h+='<button'+attr+' data-op="'+(j.paused?"resume":"pause")+'">'+(j.paused?"Resume check":"Pause check")+'</button>';
        }
        h+='</div>';
      }
      h+='</div>';
    });
    return h+'</div></section>';
  }
  function paint(){
    if(!document.querySelectorAll)return;
    [].forEach.call(document.querySelectorAll("[data-ops-panel]"),function(el){
      var a=el.getAttribute("data-ops-panel"),f=document.activeElement,was=f&&el.contains(f);
      var html=render(a); if(el.innerHTML===html)return;
      var folds=el.querySelectorAll ? el.querySelectorAll(".op-job details[open]") : [];
      var keep=Array.prototype.map.call(folds,function(node){var head=node.closest(".op-job").querySelector("[data-id]");return head.dataset.id+" "+node.className;});
      el.innerHTML=html;
      if(keep.length)[].forEach.call(el.querySelectorAll(".op-job details"),function(node){
        var head=node.closest(".op-job").querySelector("[data-id]");
        if(keep.indexOf(head.dataset.id+" "+node.className)>=0)node.open=true;
      });
      if(was && f.hasAttribute("data-op")){var next=el.querySelector('[data-op="'+f.getAttribute("data-op")+'"]'+(f.dataset.id?'[data-id="'+f.dataset.id+'"]':"")) || el.querySelector("button");
        if(next)next.focus({preventScroll:true});}
    });
  }
  function load(force){
    if(busy||!window.HQ||!HQ.getJSON||inflight||(!force&&Date.now()-seen<180000))return;
    var gen=++generation; inflight=true;
    HQ.getJSON("/api/edits/operators"+(HQ.sample?"?sample=1":"")).then(function(r){
      if(gen!==generation)return;
      if (r && (r.s===401 || r.s===403)) { info=null; selected={}; expanded={}; only={}; message=""; }
      if(!r||r.s!==200||!r.j||!Array.isArray(r.j.jobs))throw Error();
      info=r.j; seen=Date.now(); failed=false; inflight=false;paint();try{document.dispatchEvent(new CustomEvent("hq:ops"));}catch(e){}
    }).catch(function(){if(gen===generation){inflight=false; failed=true; seen=Date.now();paint();}});
  }
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-op]");if(!b)return;
    var box=b.closest("[data-ops-panel]");if(!box)return;
    var area=box.dataset.opsPanel,action=b.dataset.op,id=b.dataset.id;
    if(action==="refresh"){if(busy)return;message="";load(true);return;}
    if(action==="show"){expanded[area]=!expanded[area];if(expanded[area])load(false);}
    else if(action==="filter") only[area]=!only[area];
    else if(action==="detail")selected[area]=selected[area]===id?"":id;
    else if(["check","resume","pause"].indexOf(action)>=0 && !busy && !failed && info && info.owner && !info.sample && !HQ.sample){
      var gen=++generation; inflight=false; busy=id; message="Saving…";
      HQ.postJSON("/api/edits/operators/control",{id:id,version:Number(b.dataset.version),action:action}).then(function(r){
        if(gen!==generation)return;
        busy="";failed=!(r&&r.s===200&&r.j&&r.j.ok);message=!failed?(action==="pause"?"Check paused.":"Check requested for the next Mac connection."):"Could not confirm. Refresh to check the latest state.";load(true);paint();
      },function(){if(gen===generation){busy="";message="No confirmation. Refresh before trying again.";failed=true;paint();}});
    }
    paint();
  });
  document.addEventListener("hq:login",function(){generation++;info=null;failed=inflight=false;seen=0;message=busy="";expanded={};selected={};only={};paint();});
  document.addEventListener("hq:landed",function(){if(!busy)load(false);});
  document.addEventListener("hq:refreshed",function(){if(!busy)load(false);});
  /* info(): whether the studio Mac is reporting, for Now and next (15 Dec 2026) */
  window.HQOperators={place:function(area){return '<div data-ops-panel="'+area+'">'+render(area)+'</div>';},
    info:function(){return info&&!failed?{online:online(),at:Number(info.at)||0}:null;}};
})();
