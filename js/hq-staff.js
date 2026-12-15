/* BADSCANDAL HQ · the staff desk on the page (11 Nov 2026). One answer, /api/staff/board (same login
   cookie as everything else; netlify/functions/staff.mjs), drawn in three places:
     Team      the connector strip, ONE card per bot on the roster (also the ones with no duty today),
               the live log
     Messages  what waits on Luke, a box to write, the whole board as threads
   Every rule and every sentence is in js/hq-lib.js (tested); this file
   only draws and sends.

     Songs     (11 Nov 2026: the release pipeline, then the Upcoming tab; part of Songs since 29 Nov 2026)
               a card per release on the desk (Coming up, In the pipeline), the song's own page at
               #songs/<id> with its files and details and every bot's step, the form to start / finish /
               send one, and Luke's "Mark released"
   Today's "Needs attention", the site-check line and Data health read the same answer through
   js/hq.js (HQ.boardChanged).

   THE ONLY WRITES ON /hq ARE HERE: Luke's own messages (send, answer, mark as done), the bots' key
   switch, his Yes / No / Edit on an action card, the "taps count as Luke's yes" switch, one webhook
   address per bot, the release pipeline, and the profile photo and banner he uploads on Profiles.
   Nothing here can touch an ad, a post, the sheet or any money. Nothing is sent to a platform.
   In /hq?sample=1 nothing is sent at all and the page says so.

   Everything on the board was typed by a bot or a person: it is ALWAYS escaped (esc), never put in
   the page as HTML, and a link is only a link when it starts with https://. */
(function () {
  "use strict";
  var HQ = window.HQ, L = window.HQLib;
  var $ = function (id) { return document.getElementById(id); };
  var esc = HQ.esc;
  var KEY = "bs_hq_last_staff"; /* the last good board, kept on this device (never the sample) */
  var board = null, problem = "", tried = false, goodAt = null, loading = null;
  /* 30 Nov 2026 (clears sync): when the board on screen last came from the network in this visit (0 = never: it
     is this device's kept copy, or there is none) */
  var netAt = 0;
  /* what is open / typed / in flight. Kept OUTSIDE the page so the 5-minute refresh can redraw
     without losing a half-written reply or closing what Luke opened. */
  var ui = fresh();
  function fresh() {
    return { reply: "", ask: null, drafts: {}, err: {}, busy: "", open: {}, why: {}, allThreads: false, keyAsk: false, keyErr: "", keyBusy: false,
      /* replies that visibly land (11 Nov 2026): what Luke just answered (id -> the line in its place)
         and the line under a thread he answered on the board */
      landed: {}, tsent: {},
      /* the release pipeline: busy / error / the inline question per card, notes, open disclosures, the form */
      rel: { busy: "", err: {}, ask: null, note: {}, open: {}, fold: {}, full: {}, loading: {}, tried: {}, time: "", shut: {} }, form: null,
      /* planning (14 Nov 2026): the month shown and the day picked on the calendar */
      cal: { ym: "", sel: "" }, hookDraft: {}, tapAsk: false, tapErr: "", tapBusy: false,
      /* In Spotify for Artists (v2): the question being answered, the label typed, what was answered */
      spot: { k: "", answer: "", label: "", busy: "", err: {}, done: {} } };
  }
  var PEOPLE = ["Luke", "Claude", "HQ", "all"];
  var KEEP_MS = 10 * 60000; /* how long "Sent to Nova at 17:03" stays in the place of what was answered */
  var safe = function (s) { return String(s == null ? "" : s).replace(/[^a-z0-9]/gi, ""); };
  var cap = function (s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };

  /* ---------- loading: with the other answers, on start and on every refresh ---------- */
  /* fresh (after a write): never reuse an answer asked for BEFORE the write was saved; wait for it, then ask
     again. 24 Nov 2026, Luke: "lets fully remove the money section": Revolut's state is no longer asked for. */
  /* the fields are asked once (they don't change); a New release waiting for them opens as soon as they land */
  /* 30 Nov 2026 (speed): /api/staff/fields was asked for every time HQ opened. Only a New song form opened
     BEFORE the desk has answered reads it (the desk's own answer carries the same fields), so it is asked for
     when such a form is waiting (openNew asks the first time; a refresh asks again while it still waits). */
  function reload(fresh) { if (!fields && ui.pendingNew) loadFields().then(pendingNew, pendingNew); return reloadBoard(fresh); }
  function reloadBoard(fresh) {
    var desk = ui;
    if (loading) return fresh ? loading.then(function () { if (desk === ui) return reloadBoard(); }) : loading;
    loading = HQ.getJSON("/api/staff/board" + (HQ.sample ? "?sample=1" : "")).then(function (res) {
      if (desk !== ui) return;
      loading = null; tried = true;
      if (HQ.authFail(res)) return;
      HQ.showShell();
      if (res.s !== 200 || !res.j || !Array.isArray(res.j.staff)) { failed("Couldn't load (" + res.s + ")", "Couldn't load the team's desk (" + res.s + ")."); return; }
      board = res.j; problem = ""; goodAt = Date.now(); netAt = goodAt;
      HQ.net("staff", null);
      HQ.keep(KEY, "", board);
      draw();
    }, function () { if (desk !== ui) return; loading = null; tried = true; failed("No connection", "offline"); });
    return loading;
  }
  /* the release covers from the Artwork link (26 Nov 2026, netlify/lib/artwork.mjs). The small copy comes from
     /.netlify/images; if that fails, the site's own copy; if that fails too, the card drops the picture and
     says why ("share it as Anyone with the link"), asked once per address: artWhy[address] = the reason (1 while
     it is being asked). */
  var artWhy = {};
  document.addEventListener("error", function (ev) {
    var t = ev.target;
    if (!t || t.tagName !== "IMG" || !t.classList || !t.classList.contains("rcover")) return;
    var orig = t.getAttribute("data-art");
    if (orig && t.getAttribute("src") !== orig) { t.setAttribute("src", orig); return; }
    var src = orig || t.getAttribute("src") || "";
    if (src.indexOf("/api/staff/artwork/") !== 0 || artWhy[src]) { if (t.parentNode) t.parentNode.removeChild(t); return; }
    artWhy[src] = 1;
    if (t.parentNode) t.parentNode.removeChild(t);
    HQ.getJSON(src + "?why=1").then(function (res) {
      artWhy[src] = res && res.j && res.j.why ? res.j.why : res && res.s === 200 ? "" : "The Artwork link couldn't be shown.";
      if (artWhy[src] === "") { delete artWhy[src]; return; }
      drawReleases();
    }, function () { artWhy[src] = 1; });
  }, true);
  /* on opening (26 Nov 2026, speed): this device's last good board is drawn at once, before the network answers;
     the fresh board replaces it as soon as it lands. -> true when something was drawn. */
  function showKept() {
    if (board || HQ.sample) return false;
    var old = HQ.kept(KEY);
    if (!old || !old.j || !Array.isArray(old.j.staff)) return false;
    board = old.j; goodAt = old.at;
    draw();
    return true;
  }
  /* A failed board never breaks the page: the last good one stays (or this device's kept copy),
     else Team falls back to the sheet and Messages offers Retry. */
  function failed(why, msg) {
    var old = HQ.kept(KEY);
    if (!board && old) { board = old.j; goodAt = old.at; }
    problem = why;
    HQ.net("staff", msg, board ? goodAt : null);
    draw();
  }
  function clear() {
    loading = fieldsLoading = null; sending = profBusy = false;
    relById = {}; rnPacks = {}; shown = []; artWhy = {}; byId = {};
    pfUi = { ask: "", busy: "", sent: {}, err: {} }; profSeen = false;
    ["profPhotoPrev", "profBannerPrev"].forEach(function (id) {
      var box = $(id);
      if (box) { box.innerHTML = ""; box.hidden = true; box.removeAttribute("data-local"); }
    });
    ["autoCard", "connCard", "profStrip", "profPhotoProg", "profBannerProg", "profSum", "teamSum"].forEach(function (id) {
      if ($(id)) $(id).textContent = "";
    });
    $("msgSend").disabled = !!HQ.sample; $("msgSend").textContent = "Send";
    board = null; problem = ""; tried = false; goodAt = null; netAt = 0; ui = fresh(); fields = null; fieldsFailed = false;
    $("msgText").value = ""; counter(); $("msgErr").textContent = ""; $("msgOk").textContent = "";
    $("waitList").innerHTML = $("threadList").innerHTML = $("dutyList").innerHTML = '<div class="ph"></div>';
    $("answeredList").innerHTML = ""; $("answeredCard").hidden = true;
    $("relForm").hidden = true; $("relForm").innerHTML = ""; $("relDesk").innerHTML = $("relOut").innerHTML = $("relPipe").innerHTML = $("relSpot").innerHTML = ""; if ($("relSpotWrap")) $("relSpotWrap").hidden = true; $("relMsg").textContent = "";
    $("relPage").innerHTML = ""; $("relPage").hidden = true; $("songsHome").hidden = false; pageHtml = null; pageShown = ""; handoffKey = "";
    draw();
  }
  function draw() {
    drawWorkers(); drawMessages(); drawBadges(); drawReleases(); drawProfiles();
    /* New release waiting for the desk; Save and Send wake up when it lands (only then: a refresh must not
       redraw the buttons under Luke's finger) */
    pendingNew(); if (ui.form && ui.form.footFor !== footKey()) drawFoot();
    HQ.boardChanged(); /* Today's attention + site check, Data health, and Team's fallback when there is no board */
  }

  /* ---------- the page's writes ---------- */
  /* -> { ok, j } | { ok:false, error: a plain sentence to show next to the button, j: the answer (a
     release that can't be sent yet names its missing fields in j.missing) } */
  function write(path, body) {
    if (HQ.sample) return Promise.resolve({ ok: false, error: "This is the sample: nothing is sent." });
    var desk = ui;
    return HQ.postJSON("/api/staff/" + path, body).then(function (res) {
      if (desk !== ui) return null;
      if (HQ.authFail(res)) return null;
      if (res.s === 200 && res.j && res.j.ok) return { ok: true, j: res.j };
      return { ok: false, j: res.j || {}, error: (res.j && typeof res.j.error === "string" && res.j.error) || "Couldn't save that (" + res.s + "). Try again." };
    }, function () { return desk === ui ? { ok: false, error: "No confirmation. Refresh to check before trying again." } : null; });
  }
  var off = function () { return HQ.sample ? " disabled" : ""; };

  /* ================= Team ================= */
  function drawConnector() {
    var c = L.connectorLine(board, Date.now()), el = $("connCard");
    var ask = ui.keyAsk
      ? '<div class="confirm" role="group" aria-label="Confirm"><p>' + (c.on ? "Switch the bots' key off? No bot will be able to send updates, messages or payments until you switch it back on."
        : "Switch the bots' key back on? The bots can send updates, messages and payments again.") + '</p><div class="conn-acts"><button class="sendbtn" type="button" data-key="yes"' + (ui.keyBusy ? " disabled" : "") + ">" +
        (ui.keyBusy ? "Switching…" : c.on ? "Yes, switch it off" : "Yes, switch it on") + '</button><button class="copybtn" type="button" data-key="no"' + (ui.keyBusy ? " disabled" : "") + ">Cancel</button></div></div>"
      : '<div class="conn-acts"><button class="copybtn" type="button" data-key="ask"' + off() + ">" + (c.on ? "Switch the bots' key off" : "Switch it back on") + "</button>" +
        (HQ.sample ? '<span class="fok">Sample: the switch does nothing here.</span>' : "") + "</div>";
    el.hidden = false;
    if ($("connFold")) { $("connFold").hidden = false; $("connState").textContent = c.on ? "on" : "OFF"; $("connState").className = c.on ? "" : "off"; if (!c.on) $("connFold").open = true; }
    el.innerHTML = '<p class="conn-line"><b class="' + (c.on ? "" : "off") + '">' + (c.on ? "Connection on" : "Connection off") + "</b> · " + esc(c.rest) + "</p>" +
      c.notes.map(function (n) { return '<p class="conn-note">' + esc(n) + "</p>"; }).join("") + ask + '<p class="ferr" role="alert">' + esc(ui.keyErr) + "</p>";
  }
  var shown = []; /* the bots as drawn (for "Copy message for Nova") */
  /* Team, simpler (13 Nov 2026, Luke: "the team section … making more sense being simpler and better"):
     the bots in three groups (HQLib.teamGroups). Stuck ones get a short card saying only what is wrong
     (botProblems) and "Copy message for Nova"; everyone else is one line (botNext). Every card and line
     opens to everything about that bot (botDetail). Deep link #team/<bot> opens it. */
  function botDetail(w) {
    var now = Date.now(), lastMs = w.last ? L.spMs(w.last.at) : null;
    var counts = L.workerCounts(w), sched = (w.schedule || []).filter(function (x) { return x && x.what; });
    var why = [];
    if (w.why) why.push("<p>" + esc(w.why) + "</p>");
    if (sched.length) why.push("<p><b>Every day</b>" + sched.map(function (x) { return esc((x.time ? x.time + " · " : "") + x.what); }).join("<br>") + "</p>");
    else if (w.duty) why.push("<p><b>Every day</b>" + esc((w.time ? w.time + " · " : "") + w.duty) + "</p>");
    if (w.writes) why.push("<p><b>Writes</b>" + esc(w.writes) + "</p>");
    if (w.access) why.push("<p><b>Access</b>" + esc(w.access) + "</p>");
    if (w.blockers) why.push("<p><b>" + (w.blockersStale ? "Old, still true?" : "Known blockers") + "</b>" + esc(w.blockers) + "</p>");
    return ((w.duties || []).length ? '<p class="bsub">Today\'s duties</p><ul class="bduties">' + w.duties.map(function (d) {
        return '<li class="' + (d.status === "blocked" || d.late ? "bad" : d.status === "done" ? "done" : "") + '"><span class="bt">' + esc(d.task) + (d.blocker ? "<small>Blocked: " + esc(d.blocker) + "</small>" : "") + (d.gaps ? "<small>" + esc(window.HQLib.dutyGapsLine(d)) + "</small>" : "") +
          '</span><span class="bw">' + esc(L.dutyWhen(d)) + "</span></li>"; }).join("") + "</ul>" : "") +
      relSteps(w) +
      (w.last ? '<p class="blast"><b>' + esc(lastMs ? L.ago(now - lastMs) : L.screenText(w.last.at, 40)) + "</b> " + HQ.link(w.last.link, L.screenText(w.last.message)) + "</p>" : "") +
      (w.card && w.card.workingOn ? '<p class="bline"><b>Working on</b><span>' + esc(w.card.workingOn) + "</span></p>" : "") +
      (w.card && w.card.needs ? '<p class="bline need"><b>Needs</b><span>' + esc(w.card.needs) + "</span></p>" : "") +
      '<p class="bmeta">' + (counts ? "<span>" + esc(counts) + "</span>" : "") + "<span>" + esc(L.seenLine(w, now)) + "</span></p>" +
      '<div class="bwhytext"><p class="bsub">Why this bot</p>' + (why.length ? why.join("") : "<p>Nothing is written down for this bot yet.</p>") + "</div>";
  }
  var head = function (w) {
    return '<span class="bn"><b>' + esc(w.name) + "</b>" + (w.role ? "<small>" + esc(w.role) + "</small>" : "") + "</span>";
  };
  function stuckCard(w) {
    var id = L.slug(w.name), probs = L.botProblems(w, board.today);
    return '<article class="tile stuckcard" id="team-' + esc(id) + '"><div class="bhead">' + head(w) + '<span class="bstate ' + w.state + '">' + esc(L.workerLabel(w.state)) + "</span></div>" +
      (probs.length ? '<ul class="bprobs">' + probs.map(function (p) { return "<li><b>" + esc(p.what) + "</b><span>" + esc(p.why) + "</span></li>"; }).join("") + "</ul>" : "") +
      (w.card && w.card.needs ? '<p class="bneed"><b>Needs</b>' + esc(w.card.needs) + "</p>" : "") +
      '<button class="copybtn" type="button" data-nova="' + esc(id) + '">Copy message for Nova</button>' +
      '<details class="bmore" data-why="' + esc(id) + '"' + (ui.why[id] ? " open" : "") + "><summary>Everything about " + esc(w.name) + "</summary>" + botDetail(w) + "</details></article>";
  }
  function botRow(w) {
    var id = L.slug(w.name);
    return '<details class="botrow' + (w.state === "done" ? " is-done" : "") + '" id="team-' + esc(id) + '" data-why="' + esc(id) + '"' + (ui.why[id] ? " open" : "") + '><summary><span class="bdot ' + w.state + '" aria-hidden="true"></span>' + head(w) +
      '<span class="bl">' + esc(L.botNext(w, board.today)) + '</span><span class="bstate ' + w.state + '">' + esc(L.workerLabel(w.state)) + '</span></summary><div class="browbody">' + botDetail(w) + "</div></details>";
  }
  /* a bot's open release steps, under its duties: the same words as the release card */
  function relSteps(w) {
    var list = w.releaseSteps || [];
    if (!list.length) return "";
    return '<p class="bsub">Release steps</p><ul class="bduties">' + list.map(function (s) {
      var st = L.stepState(s, board.today);
      return '<li class="' + (st.bad ? "bad" : "") + '"><span class="bt">' + esc(s.label) + '<small>' + esc(s.title) + (s.due && !st.waiting ? " · due " + esc(L.day(s.due)) : "") + "</small>" +
        '</span><span class="bw">' + esc(st.text) + "</span></li>";
    }).join("") + "</ul>";
  }
  /* -> true when the board drew Team (js/hq.js falls back to the sheet's duty rows when it didn't) */
  function drawWorkers() {
    if (!board) return false;
    var sheet = HQ.sheet();
    drawConnector();
    $("liveNote").hidden = board.hqRead !== false;
    $("liveNote").textContent = "The sheet isn't being read right now, so today's duties and open tasks are missing from these cards.";
    shown = L.sortWorkers((board.staff || []).map(function (w) { return L.workerView(w, sheet, board.today); }));
    var g = L.teamGroups(shown), c = L.teamCounts(shown);
    $("teamSum").innerHTML = !shown.length ? "" :
      '<div class="ts' + (c.stuck ? " bad" : "") + '"><b>' + c.stuck + "</b><span>Stuck</span></div>" +
      '<div class="ts' + (c.quiet ? " warn" : "") + '"><b>' + c.quiet + "</b><span>Haven't checked in</span></div>" +
      '<div class="ts ok"><b>' + c.onTrack + "</b><span>On track</span></div>";
    $("dutyList").innerHTML = !shown.length ? '<p class="empty">No bots are on the list yet.</p>' :
      (g.stuck.length ? '<h3 class="lblh">Stuck</h3><p class="secsub">Copy a message for Nova or open a card for details.</p><div class="botgrid">' + g.stuck.map(stuckCard).join("") + "</div>"
        : '<p class="allgood">' + esc(L.taskListLine(sheet && sheet.team)) + "</p>") +
      (g.quiet.length ? '<h3 class="lblh">Haven\'t checked in today</h3><div class="botlist">' + g.quiet.map(botRow).join("") + "</div>" : "") +
      (g.onTrack.length ? '<h3 class="lblh">On track</h3><div class="botlist">' + g.onTrack.map(botRow).join("") + "</div>" : "");
    HQ.drawFeed(L.liveFeed(board, sheet), board.today);
    drawOthers();
    /* Do not replace a live credential field on a periodic redraw. Never
       copy a key into markup or storage. */
    if (!autoEl || ![].some.call(autoEl.querySelectorAll("[data-hook-key]"), function (field) { return !!field.value; })) drawAuto();
    return true;
  }
  /* 25 Nov 2026 (Luke: "any info regarding bots should only be in the team section"): Waiting on others
     moved here from Needs you, folded */
  /* 25 Nov 2026: one quiet line for the bots that work outside HQ now (offHq on the roster) */
  function drawOffHq() {
    var el = $("offHqLine"); if (!el) return;
    var names = (board && board.offHq) || [];
    el.hidden = !names.length;
    el.textContent = names.length ? L.offHqLine(names) : "";
  }
  function drawOthers() {
    drawOffHq();
    var el = $("othersFold"); if (!el) return;
    var items = (board && board.auto && board.auto.waitingOnOthers) || [];
    el.hidden = !items.length;
    $("othersN").textContent = items.length;
    $("othersList").innerHTML = items.map(function (it) {
      var meta = [];
      if (it.ticket) meta.push(it.ticket);
      if (it.days != null) meta.push(L.waitedWords(it.days));
      return '<li class="' + (it.tone === "bad" ? "bad" : "") + '"><b>' + esc(it.name) + "</b> " + esc(it.text) + (meta.length ? "<small>" + esc(meta.join(" · ")) + "</small>" : "") + "</li>";
    }).join("");
  }
  function drawAuto() {
    var el = $("autoCard"); if (!el || !board || !board.auto) { if (el) el.hidden = true; return; }
    var a = board.auto, taps = !!a.tapsCountAsYes;
    el.hidden = false;
    var rows = (a.webhooks || []).map(function (w) {
      var draft = ui.hookDraft[w.bot];
      /* 10 Dec 2026: the key the bot's app checks (sent as Authorization: Bearer); never shown back, only "key saved" */
      return '<label class="flbl">' + esc(w.bot) + (w.on ? " · " + esc(w.host) + (w.keyOn ? " · key saved" : " · no key") : " · off") +
        '<input class="fld" type="url" inputmode="url" autocomplete="off" data-hook="' + esc(w.bot) + '" placeholder="https://" value="' + esc(draft != null ? draft : "") + '"' + off() + '></label>' +
        '<label class="flbl">Key' + '<input class="fld" type="password" autocomplete="new-password" spellcheck="false" data-hook-key="' + esc(w.bot) + '" placeholder="' + (w.keyOn ? "Saved: paste a new one to replace it" : "The key the bot's app gives you") + '"' + off() + '></label>' +
        '<button class="copybtn" type="button" data-hook-save="' + esc(w.bot) + '"' + off() + ">Save</button>";
    }).join("");
    var ask = ui.tapAsk ? '<div class="confirm" role="group"><p>A Yes on a card will count as your yes, except payments and signatures, which you still do yourself. HQ will not change ads.</p><button class="sendbtn" type="button" data-taps="yes"' + (ui.tapBusy ? " disabled" : "") + '>Yes, switch it on</button><button class="copybtn" type="button" data-taps="cancel">Cancel</button></div>' : "";
    el.innerHTML = '<h3 class="lblh">One-tap cards</h3><p>' + esc(a.tapsLine || "") + "</p>" +
      (taps ? '<button class="copybtn" type="button" data-taps="off"' + off() + ">Switch taps off</button>" : '<button class="copybtn" type="button" data-taps="on"' + off() + ">Taps count as my yes</button>") +
      ask + '<h3 class="lblh">Wake a bot\'s app</h3><p>Paste the https address and the key the bot\'s app gives you. With the address saved, a key alone replaces the key. Save with both empty to switch it off.</p>' + /* v18: was "Desk push", five sentences */
      rows + '<p class="ferr" role="alert">' + esc(ui.tapErr) + "</p>";
  }
  var autoEl = $("autoCard");
  if (autoEl) {
    autoEl.addEventListener("input", function (ev) {
      var b = ev.target.getAttribute && ev.target.getAttribute("data-hook");
      if (b) ui.hookDraft[b] = ev.target.value;
    });
    autoEl.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("button");
      if (!b || HQ.sample) return;
      var taps = b.getAttribute("data-taps"), who = b.getAttribute("data-hook-save");
      if (taps && ui.tapBusy) return;
      if (taps === "on") { ui.tapAsk = true; ui.tapErr = ""; drawAuto(); return; }
      if (taps === "cancel") { ui.tapAsk = false; drawAuto(); return; }
      if (taps === "yes" || taps === "off") {
        ui.tapBusy = true; drawAuto();
        write("auto", { tapsCountAsYes: taps === "yes" }).then(function (r) {
          if (!r) return;
          ui.tapBusy = false; ui.tapAsk = false;
          if (!r.ok) { ui.tapErr = r.error; drawAuto(); return; }
          ui.tapErr = ""; reload();
        });
        return;
      }
      if (who) {
        if (b.disabled) return;
        b.disabled = true;
        var input = autoEl.querySelector('[data-hook="' + who + '"]');
        var url = input ? input.value.trim() : "";
        var kin = autoEl.querySelector('[data-hook-key="' + who + '"]');
        var key = kin ? kin.value.trim() : "";
        write("auto", { webhook: key ? { bot: who, url: url, key: key } : { bot: who, url: url } }).then(function (r) {
          if (!r) return;
          b.disabled = false;
          if (kin && kin.value.trim() === key) kin.value = "";
          if (!r.ok) { ui.tapErr = r.error; drawAuto(); return; }
          if (input && input.value.trim() === url) delete ui.hookDraft[who];
          ui.tapErr = ""; reload();
        });
      }
    });
  }
  $("team").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("button");
    if (!b) return;
    var slug = b.getAttribute("data-nova"), key = b.getAttribute("data-key");
    if (slug) {
      var w = shown.filter(function (x) { return L.slug(x.name) === slug; })[0];
      if (w) HQ.copyText(L.novaMessage(w), function () { b.textContent = "Copied. Paste it to Nova."; setTimeout(function () { b.textContent = "Copy message for Nova"; }, 3500); });
      return;
    }
    if (!key || !board || HQ.sample) return;
    if (key === "ask") { ui.keyWasOn = L.connectorLine(board, Date.now()).on; ui.keyAsk = true; ui.keyErr = ""; drawConnector(); var no = $("connCard").querySelector('[data-key="no"]'); if (no) no.focus(); return; }
    if (key === "no") { ui.keyAsk = false; drawConnector(); var ask = $("connCard").querySelector('[data-key="ask"]'); if (ask) ask.focus(); return; }
    if (key === "yes" && !ui.keyBusy && ui.keyAsk) {
      if (ui.keyWasOn !== L.connectorLine(board, Date.now()).on) {
        ui.keyAsk = false; ui.keyErr = "Connection changed. Review the current setting first.";
        drawConnector(); return;
      }
      var want = !ui.keyWasOn;
      ui.keyBusy = true; drawConnector();
      write("config", { botsOn: want }).then(function (r) {
        if (!r) return;
        ui.keyBusy = false;
        if (!r.ok) { ui.keyErr = r.error; drawConnector(); return; }
        ui.keyAsk = false; ui.keyErr = "";
        if (board && board.connector && r.j.config) { board.connector.botsOn = r.j.config.botsOn; board.connector.changedAt = r.j.config.changedAt; draw(); }
        reload();
      });
    }
  });
  /* remember which "Why this bot" is open (toggle doesn't bubble: listen on the way down) */
  $("dutyList").addEventListener("toggle", function (ev) { var id = ev.target.getAttribute && ev.target.getAttribute("data-why"); if (id) ui.why[id] = ev.target.open; }, true);

  /* ================= Messages ================= */
  var byId = {};
  function when(m) { var at = Date.parse(m.at), w = L.spWhen(m.sp, board.today) || L.spWhen(m.at, board.today), a = isFinite(at) ? L.ago(Date.now() - at) : ""; return w + (w && a ? " · " : "") + a; }
  function errLine(k) { return '<p class="ferr" role="alert">' + esc(ui.err[k] || "") + "</p>"; }
  function replyBox(k, m) {
    var to = m.from === "Luke" ? (m.to === "all" ? "everyone" : m.to) : m.from, busy = ui.busy === k;
    return '<div class="mreply"><label class="flbl" for="re-' + esc(safe(k)) + '">Your reply to ' + esc(to) + '</label><textarea class="fld" id="re-' + esc(safe(k)) + '" data-f="' + esc(k) + '" maxlength="1500" rows="3"' + (busy ? " disabled" : "") + ">" +
      esc(ui.drafts[k] || "") + '</textarea><div class="macts"><button class="sendbtn" type="button" data-act="send" data-k="' + esc(k) + '"' + (busy ? " disabled" : "") + ">" + (busy ? "Sending…" : "Send reply") +
      '</button><button class="copybtn" type="button" data-act="cancel" data-k="' + esc(k) + '"' + (busy ? " disabled" : "") + ">Cancel</button></div></div>";
  }
  function waitItem(m) {
    var k = "w:" + m.id, busy = ui.busy === k, dis = HQ.sample || busy ? " disabled" : "";
    var root = byId[L.threadRoot(board, m)], about = m.re && root && root.id !== m.id ? '<p class="mabout">About: “' + esc(String(root.text).split("\n")[0].slice(0, 90)) + (root.text.length > 90 ? "…" : "") + "”</p>" : "";
    var opts = "";
    if (m.needs === "decision" && (m.options || []).length) {
      opts = ui.ask && ui.ask.k === k && m.options[ui.ask.i] != null
        ? '<div class="confirm" role="group" aria-label="Confirm your answer"><p>' + (m.proposal ? esc(L.proposalConfirm(m, m.options[ui.ask.i])) : "Answer “" + esc(m.options[ui.ask.i]) + "”? " + esc(m.from) + " will see it, and this is marked as done.") + '</p><div class="conn-acts"><button class="sendbtn" type="button" data-act="opt-yes" data-k="' + esc(k) + '"' + dis + ">" +
          (busy ? "Sending…" : "Send this answer") + '</button><button class="copybtn" type="button" data-act="opt-no" data-k="' + esc(k) + '"' + dis + ">Cancel</button></div></div>"
        : '<div class="mopts">' + m.options.map(function (o, i) { var rec = i === L.recommendedOption(m); return '<button class="copybtn' + (rec ? " rec" : "") + '" type="button" data-act="opt" data-k="' + esc(k) + '" data-i="' + i + '"' + dis + ">" + esc(o) + (rec ? ' <span class="rectag">recommended</span>' : "") + "</button>"; }).join("") + "</div>";
    }
    /* A3 (17 Nov 2026): Luke's decisions inbox: the recommendations (Nova's first), above the options */
    var recs = L.recommendLines(m);
    if (recs.length) opts = '<ul class="mrec">' + recs.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" + opts;
    /* numbered questions (14 Nov 2026): one answer box per open question, one button for them all */
    var qs = L.questionLines(m), qhtml = "";
    if (qs.length) {
      qhtml = '<ol class="mqs">' + qs.map(function (q) {
        var f = "qa:" + m.id + ":" + q.n;
        return "<li><p class=\"mq\">" + esc(q.q) + "</p>" + (q.open
          ? '<label class="flbl" for="' + esc(safe(f)) + '">Your answer to question ' + q.n + '</label><textarea class="fld" rows="2" maxlength="600" id="' + esc(safe(f)) + '" data-f="' + esc(f) + '"' + dis + ">" + esc(ui.drafts[f] || "") + "</textarea>"
          : '<p class="ma">' + esc(q.answer) + "</p>") + "</li>";
      }).join("") + "</ol>" + '<p class="mabout">' + esc(L.questionsLeft(m)) + '</p><div class="macts"><button class="sendbtn" type="button" data-act="qsend" data-k="' + esc(k) + '"' + dis + ">" + (busy ? "Sending…" : "Send answers") + "</button></div>";
    }
    /* batch 3: what Luke is asked to approve (the pitch in full; the lyrics are in the pack), and Drop's resubmit question */
    var ap = m.approval ? '<div class="mappr"><p class="mq">' + esc((m.approval.what === "pitch" ? "The pitch for " : "The final lyrics of ") + m.approval.title) + "</p>" +
      (m.approval.text ? '<blockquote class="mpitch">' + esc(m.approval.text) + "</blockquote>" : '<p class="mabout">The lyrics as they are in Files and details (Upcoming › ' + esc(m.approval.title) + " › See the files and details).</p>") + "</div>" : "";
    /* 16 Nov 2026: a bot's proposal lists every change, from and to; nothing changes before "Yes, correct" */
    var pr = L.proposalRows(m);
    if (pr.length) ap += '<div class="mappr"><p class="mq">' + esc(m.proposal.action === "add" ? "The new song" : m.proposal.action === "profile" ? "The new image" : "What changes on " + m.proposal.title) + '</p><dl class="mprop">' +
      pr.map(function (r) { return "<dt>" + esc(r.label) + "</dt><dd>" + (r.from ? '<s>' + esc(r.from) + "</s> → " : "") + esc(r.to) + "</dd>"; }).join("") + "</dl>" +
      (m.proposal.send ? '<p class="mabout">Then it goes to the team: every bot gets its steps.</p>' : "") + "</div>";
    var tag = m.approval ? " · approval" : m.proposal ? " · is this correct?" : m.ask === "resubmit" ? " · ready to resubmit" : "";
    return '<article class="wmsg" id="wait-' + esc(safe(m.id)) + '"><p class="mhead"><span><b>' + esc(m.from) + "</b> " + esc(L.needWords(m)) + esc(tag) + (m.about ? " · about " + esc(m.about) : "") + '</span><span class="mtime">' + esc(when(m)) + "</span></p>" + about +
      '<p class="mtext">' + esc(L.screenText(m.text)) + "</p>" + ap + opts + qhtml +
      (ui.reply === k ? replyBox(k, m) : '<div class="macts"><button class="copybtn" type="button" data-act="reply" data-k="' + esc(k) + '"' + dis + '>Reply</button><button class="copybtn" type="button" data-act="done" data-k="' + esc(k) + '"' + dis + ">" +
        (busy ? "Saving…" : "Mark as done") + "</button></div>") + errLine(k) + "</article>";
  }
  /* what took the place of an item Luke answered: where it went and when (it stays 10 minutes) */
  function landedItem(x) {
    var first = String(x.m.text || "").split("\n")[0];
    return '<p class="landed" role="status" tabindex="-1" id="wait-' + esc(safe(x.m.id)) + '"><span>' + esc(x.line) +
      '<span class="lsub">' + esc(x.m.from + ": “" + first.slice(0, 80) + (first.length > 80 || String(x.m.text).indexOf("\n") >= 0 ? "…" : "") + "”") + "</span></span></p>";
  }
  /* "Read by Nova 17:10" / "Not read yet" / "Read by 7 of 12" on a message (nothing when nobody can read it) */
  function seenMark(m) { var s = L.seenWords(m, board.today); return s ? '<span class="mseen' + (s.seen ? " yes" : "") + '">' + esc(s.text) + "</span>" : ""; }
  function head(m) {
    var lab = L.waitLabel(m);
    return '<p class="mhead"><span><b>' + esc(m.from) + "</b>" + (m.via ? " (via " + esc(m.via) + ")" : "") + ' <span class="arrow">→</span> <b>' + esc(m.to === "all" ? "Everyone" : m.to) + '</b></span><span class="mtime">' + esc(when(m)) + "</span>" +
      (lab ? '<span class="mlabel' + (lab.mine ? " mine" : lab.open ? " open" : "") + '">' + esc(lab.text) + "</span>" : "") + seenMark(m) + "</p>";
  }
  /* "You answered": the last two days, each with when it went and whether the bot has READ it since */
  function drawAnswered() {
    var list = L.answeredList(board);
    $("answeredCard").hidden = !list.length;
    $("answeredList").innerHTML = list.map(function (a) {
      /* the time is in the "Sent 17:03 · …" line under it, not twice */
      return '<li><p class="mhead"><span><b>' + esc(a.who) + "</b> " + esc(a.asked) + "</span>" + (a.status ? "" : '<span class="mtime">' + esc(a.when) + "</span>") + "</p>" +
        '<p class="aq">' + esc(a.their) + '</p><p class="ay">' + esc(a.say) + "</p>" +
        /* "Sent 17:03 · Read by Ledger 17:10" (v2: read, from the bot's read marker) */
        (a.status ? '<p class="aseen' + (a.seen && a.seen.seen ? " yes" : "") + '">' + esc(a.status) + "</p>" + (a.seen && a.seen.note ? '<span class="anote">' + esc(a.seen.note) + "</span>" : "") : "") + "</li>";
    }).join("");
  }
  function thread(th) {
    var id = safe(th.id), k = "b:" + th.id;
    if (th.kind === "report") {
      var p = L.reportParts(th.text, 8), open = !!ui.open[id];
      return '<article class="t-card thread report" id="messages-' + esc(id) + '"><p class="mhead"><span><b>Site check</b></span><span class="mtime">' + esc(when(th)) + '</span></p><p class="rtitle">' + esc(p.title) + "</p>" +
        (p.head ? '<p class="mtext">' + esc(open && p.rest ? p.head + "\n" + p.rest : p.head) + "</p>" : "") +
        (p.rest ? '<button class="linkbtn" type="button" data-act="more" data-k="' + esc(k) + '" aria-expanded="' + open + '">' + (open ? "Show less" : "Show all (" + p.more + " more line" + (p.more === 1 ? "" : "s") + ")") + "</button>" : "") + "</article>";
    }
    var tq = L.questionLines(th);
    var body = L.screenText(th.text);
    var words = body.split(" ").filter(Boolean);
    var short = words.slice(0, 12).join(" ");
    var folded = th.resolved
      ? '<p class="mtext">' + esc(short) + "</p>" + (words.length > 12 ? '<details class="answered"><summary>Show more</summary><p class="mtext">' + esc(body) + "</p></details>" : "")
      : '<p class="mtext">' + esc(body) + "</p>";
    return '<article class="t-card thread" id="messages-' + esc(id) + '">' + head(th) + (th.about ? '<p class="mabout">About ' + esc(th.about) + "</p>" : "") + folded +
      (tq.length ? '<ol class="mqs">' + tq.map(function (q) { return '<li><p class="mq">' + esc(q.q) + '</p><p class="ma' + (q.open ? " open" : "") + '">' + esc(q.open ? "No answer yet" : q.answer) + "</p></li>"; }).join("") + "</ol>" : "") +
      ((th.options || []).length ? '<p class="mabout">Choices: ' + esc(th.options.join(" · ")) + "</p>" : "") +
      ((th.replies || []).length ? '<ul class="treplies">' + th.replies.map(function (r) { return "<li>" + head(r) + '<p class="mtext">' + esc(L.screenText(r.text)) + "</p></li>"; }).join("") + "</ul>" : "") +
      (ui.tsent[k] && Date.now() - ui.tsent[k].at < KEEP_MS ? '<p class="landed tsent" role="status"><span>' + esc(ui.tsent[k].line) + "</span></p>" : "") +
      (ui.reply === k ? replyBox(k, th) + errLine(k) : '<div class="tfoot"><button class="linkbtn" type="button" data-act="reply" data-k="' + esc(k) + '"' + off() + ">Reply</button></div>" + errLine(k)) + "</article>";
  }
  function drawMessages() {
    $("msgSample").hidden = !HQ.sample;
    $("msgFail").hidden = !!board || !tried;
    $("msgBody").hidden = !board && tried;
    if (!board) return;
    /* who Luke can write to (keeps his pick) */
    var to = $("msgTo"), cur = to.value;
    to.innerHTML = L.composeNames(board.names).map(function (n) { return '<option value="' + esc(n.value) + '">' + esc(n.label) + "</option>"; }).join("");
    if ([].some.call(to.options, function (o) { return o.value === cur; })) to.value = cur;
    ["msgTo", "msgNeeds", "msgText", "msgSend"].forEach(function (id) { $(id).disabled = HQ.sample; });
    syncNeeds();
    byId = {};
    (board.messages || []).forEach(function (th) { byId[th.id] = th; (th.replies || []).forEach(function (r) { byId[r.id] = r; }); });
    var wait = waitingNow();
    wait.forEach(function (m) { byId[m.id] = byId[m.id] || m; });
    /* what Luke just answered stays in its place as one line ("Sent to Nova at 17:03") */
    var stubs = Object.keys(ui.landed).map(function (id) { return ui.landed[id]; }).filter(function (x) { return Date.now() - x.at < KEEP_MS; });
    var rows = wait.map(function (m) { return { at: m.at, html: waitItem(m) }; }).concat(stubs.map(function (x) { return { at: x.m.at, html: landedItem(x) }; }))
      .sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    /* a redraw must not steal the reply Luke is typing: remember where the caret was */
    var act = document.activeElement, fk = act && act.getAttribute ? act.getAttribute("data-f") : null, s0 = fk ? act.selectionStart : 0, s1 = fk ? act.selectionEnd : 0;
    $("waitCard").classList.toggle("has", wait.length > 0);
    $("waitList").innerHTML = rows.length ? rows.map(function (x) { return x.html; }).join("") : '<p class="empty2">Nothing is waiting on you.</p>';
    drawAnswered();
    var all = board.messages || [], list = ui.allThreads ? all : all.slice(0, 25);
    $("threadList").innerHTML = (all.length ? list.map(thread).join("") : '<p class="empty2">No messages yet. They show up here when a bot or you write one.</p>') +
      (all.length > list.length ? '<button class="copybtn more-row" type="button" data-act="older">Show older messages (' + (all.length - list.length) + ")</button>" : "");
    if (fk) { var el = $("messages").querySelector('[data-f="' + fk.replace(/[^a-z0-9:]/gi, "") + '"]'); if (el) { el.focus(); try { el.setSelectionRange(s0, s1); } catch (e) {} } }
  }
  /* what still waits on Luke: the board's list without what he has just answered (the board may not
     have caught up yet). Only for 10 minutes: after that the board's own word counts again, so the badge,
     this list and Today's "Needs attention" can never disagree for good. */
  function waitingNow() { return ((board && board.waiting && board.waiting.luke) || []).filter(function (m) { var x = ui.landed[m.id]; return !(x && Date.now() - x.at < KEEP_MS); }); }
  function drawBadges() {
    var n = board ? waitingNow().length : 0;
    /* 25 Nov 2026: the Messages tab is gone, so only its (hidden) list keeps a count; More has no dot for it */
    ["msgBadge", "msgBadge2", "waitN"].forEach(function (id) { var el = $(id); if (!el) return; el.hidden = !n; el.textContent = n; el.setAttribute("aria-label", n + " waiting on you"); });
  }
  function focusIn(sel) { var el = $("messages").querySelector(sel); if (el) el.focus(); }
  /* answer a message, to whoever wrote it, filed under THAT message (11 Nov 2026: it used to be filed under
     the first message of its thread, which closed an unrelated request at the top of the thread). The desk
     shows answers at any depth in their thread, and settles the message itself: the answer says
     settled: true when it did. note = the option Luke picked, kept with the closed message. */
  function answer(m, text, note, answers) {
    var body = { to: m.from === "Luke" ? m.to : m.from, text: text, needs: "none", re: m.id, note: note || "" };
    if (answers) body.answers = answers;
    return write("message", body);
  }
  var waitsOnLuke = function (x) { return !!x && !x.resolved && x.to === "Luke" && !!x.needs && x.needs !== "none"; };
  $("messages").addEventListener("input", function (ev) { var k = ev.target.getAttribute && ev.target.getAttribute("data-f"); if (k) ui.drafts[k] = ev.target.value; });
  $("messages").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-act]");
    if (!b || !board) return;
    var act = b.getAttribute("data-act"), k = b.getAttribute("data-k") || "", m = byId[k.slice(2)];
    if (act === "older") { ui.allThreads = true; drawMessages(); return; }
    if (act === "more") { var id = safe(k.slice(2)); ui.open[id] = !ui.open[id]; drawMessages(); focusIn('[data-act="more"][data-k="' + k.replace(/[^a-z0-9:]/gi, "") + '"]'); return; }
    if (!m || HQ.sample || ui.busy) return;
    var sel = function (a) { return '[data-act="' + a + '"][data-k="' + k.replace(/[^a-z0-9:]/gi, "") + '"]'; };
    /* it landed: the item leaves "Waiting on you" at once, a line takes its place, and "You answered"
       lists it before the board has even caught up */
    var land = function (x, kind, text) { /* x = the message that was answered or settled */
      var now = Date.now(), iso = new Date(now).toISOString();
      ui.landed[x.id] = { m: x, at: now, line: L.sentLine(kind, x.from, now, text) };
      if (board.waiting && board.waiting.luke) board.waiting.luke = board.waiting.luke.filter(function (y) { return y.id !== x.id; });
      var rep = { by: "Luke", kind: kind === "reply" ? "reply" : "settled", text: kind === "done" ? "Marked as done" : text, at: iso, sp: L.spStampOf(now), seen: PEOPLE.indexOf(x.from) >= 0 ? null : false, seenAt: null };
      board.answered = [{ id: x.id, from: x.from, to: x.to, text: x.text, needs: x.needs, at: x.at, sp: x.sp, reply: rep }].concat((board.answered || []).filter(function (a) { return a.id !== x.id; })).slice(0, 10);
      ui.reply = ""; ui.ask = null;
      draw(); /* the badge, Today's attention and the list, all at once */
      var el = $("wait-" + safe(x.id)); if (el && k.charAt(0) === "w") el.focus();
    };
    /* sent, but the desk couldn't close what it answers: said in the same place, never hidden */
    var stillWaiting = function (x, what) {
      ui.err[k] = what + " went to " + x.from + " at " + L.spStampOf(Date.now()).slice(11, 16) + ", but it is still waiting on you: the desk couldn't close it. Press Mark as done when it's finished.";
      drawMessages();
    };
    var settle = function (r, after) { /* one write came back */
      ui.busy = "";
      if (!r.ok) { ui.err[k] = r.error; drawMessages(); return false; }
      delete ui.err[k];
      if (after) after();
      return true;
    };
    if (act === "reply") { ui.reply = k; ui.ask = null; delete ui.err[k]; drawMessages(); focusIn('[data-f="' + k.replace(/[^a-z0-9:]/gi, "") + '"]'); }
    else if (act === "cancel") { ui.reply = ""; delete ui.err[k]; drawMessages(); focusIn(sel("reply")); }
    else if (act === "opt") { ui.ask = { k: k, i: Number(b.getAttribute("data-i")) }; ui.reply = ""; delete ui.err[k]; drawMessages(); focusIn(sel("opt-yes")); }
    else if (act === "opt-no") { ui.ask = null; drawMessages(); }
    else if (act === "done") {
      ui.busy = k; drawMessages();
      write("resolve", { id: m.id }).then(function (r) {
        if (r && settle(r)) { land(m, "done"); reload(); }
      });
    }
    else if (act === "send") {
      var text = String(ui.drafts[k] || "").trim();
      if (text.length < 2) { ui.err[k] = "Write your reply first."; drawMessages(); focusIn('[data-f="' + k.replace(/[^a-z0-9:]/gi, "") + '"]'); return; }
      ui.busy = k; drawMessages();
      /* from a thread on the board: the question in it that waits on Luke, else its first message */
      var target = k.charAt(0) === "b" ? L.answerTarget(m) : m, waits = waitsOnLuke(target);
      answer(target, text).then(function (r) {
        if (!r) return;
        if (!settle(r, function () { delete ui.drafts[k]; ui.reply = ""; })) return;
        var to = target.from === "Luke" ? target.to : target.from;
        if (k.charAt(0) === "b") ui.tsent[k] = { at: Date.now(), line: L.sentLine("reply", to, Date.now()) };
        if (waits && r.j.settled) land(target, "reply", text);
        else if (waits) stillWaiting(target, "Your reply");
        else drawMessages();
        reload();
      });
    }
    else if (act === "qsend") {
      var got = {}, lines = [];
      L.questionLines(m).forEach(function (q) { var t = String(ui.drafts["qa:" + m.id + ":" + q.n] || "").trim(); if (q.open && t) { got[q.n] = t; lines.push(q.n + ". " + t); } });
      if (!lines.length) { ui.err[k] = "Write at least one answer first."; drawMessages(); return; }
      ui.busy = k; drawMessages();
      answer(m, lines.join("\n"), "", got).then(function (r) {
        if (!r) return;
        if (!settle(r, function () { Object.keys(got).forEach(function (n) { delete ui.drafts["qa:" + m.id + ":" + n]; }); })) return;
        if (r.j.settled) land(m, "reply", lines.join("\n"));
        else stillWaiting(m, "Your answers");
        reload();
      });
    }
    else if (act === "opt-yes" && ui.ask && ui.ask.k === k) {
      var choice = (m.options || [])[ui.ask.i];
      if (choice == null) return;
      ui.busy = k; drawMessages();
      /* one write: the answer, and the desk closes the decision with the option as its note. A one-letter
         option ("A") is sent as "Answer: A" (the board takes nothing shorter than 2 characters). */
      var said = String(choice).trim().length < 2 ? "Answer: " + choice : String(choice);
      answer(m, said, String(choice).slice(0, 240)).then(function (r) {
        if (!r) return;
        if (!settle(r)) return;
        ui.ask = null;
        if (r.j.settled) land(m, "option", choice);
        else stillWaiting(m, "Your answer “" + choice + "”");
        reload();
      });
    }
  });

  /* the box to write a new message */
  function counter() { $("msgCount").textContent = $("msgText").value.length + " / 1500"; }
  function syncNeeds() {
    var all = $("msgTo").value === "all";
    if (all) $("msgNeeds").value = "none";
    $("msgNeeds").disabled = all || HQ.sample;
    $("msgHint").hidden = !all;
  }
  $("msgText").addEventListener("input", function () { counter(); $("msgOk").textContent = ""; });
  $("msgTo").addEventListener("change", syncNeeds);
  var sending = false;
  $("composeForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (HQ.sample || sending) return;
    var text = $("msgText").value.trim(), to = $("msgTo").value, needs = to === "all" ? "none" : $("msgNeeds").value, btn = $("msgSend");
    $("msgOk").textContent = "";
    if (text.length < 2) { $("msgErr").textContent = "Write the message first."; $("msgText").focus(); return; }
    sending = true; btn.disabled = true; btn.textContent = "Sending…"; $("msgErr").textContent = "";
    write("message", { to: to, text: text, needs: needs }).then(function (r) {
      if (!r) return;
      sending = false; btn.disabled = false; btn.textContent = "Send";
      if (!r.ok) { $("msgErr").textContent = r.error; return; } /* the text stays in the box */
      if ($("msgText").value.trim() === text) $("msgText").value = "";
      counter();
      /* stays until Luke starts the next one: he can see it went, and when */
      $("msgOk").textContent = L.sentLine("message", to, Date.now());
      reload();
    });
  });
  /* Needs you / Monday / lyrics: one tap sends the message's own option through the same write as Messages.
     The Messages tab keeps its confirm step (this ignores clicks inside #messages). */
  function findMsg(id) {
    var hit = null;
    var walk = function (m) { if (!m || hit) return; if (m.id === id) hit = m; (m.replies || []).forEach(walk); };
    ((board && board.messages) || []).forEach(walk);
    ((board && board.waiting && board.waiting.luke) || []).forEach(function (m) { if (m && m.id === id) hit = m; });
    return hit;
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-decide]");
    if (!b || (b.closest && b.closest("#messages")) || !board || HQ.sample) return;
    var choice = b.getAttribute("data-choice") || "", m = findMsg(b.getAttribute("data-decide"));
    if (!m || (m.options || []).indexOf(choice) < 0) return;
    var said = String(choice).trim().length < 2 ? "Answer: " + choice : String(choice);
    var card = b.closest && b.closest(".wallet");
    /* 28 Nov 2026 (integration): the card now stays on screen while the answer travels, so EVERY answer on it is
       switched off, not just the one tapped (a second, different answer must not go out), and back on only if
       the answer failed */
    var btns = card && card.querySelectorAll ? [].slice.call(card.querySelectorAll("[data-decide]")) : [];
    if (btns.indexOf(b) < 0) btns.push(b);
    var lock = function (on) { btns.forEach(function (x) { x.disabled = on; }); };
    lock(true);
    /* 28 Nov 2026 (motion): the card is no longer hidden the moment the button is tapped (the button is off
       while the answer travels). Once the answer is SAVED the card draws its check and folds away
       (HQMotion.done, 660ms), and only then is it hidden and the desk read again. A failed answer: nothing new. */
    answer(m, said, String(choice).slice(0, 240)).then(function (r) {
      if (!r) return;
      if (!r.ok) {
        lock(false);
        if (card) card.classList.remove("gone");
        try { document.dispatchEvent(new CustomEvent("hq:decided", { detail: { ok: false, error: r.error || "That didn't send." } })); } catch (e) {}
        var n = document.createElement("p"); n.className = "ferr"; n.setAttribute("role", "alert"); n.textContent = r.error || "That didn't send."; b.insertAdjacentElement("afterend", n); return;
      }
      try { document.dispatchEvent(new CustomEvent("hq:decided", { detail: { ok: true, id: m.id } })); } catch (e) {}
      var fin = function () {
        if (card) card.classList.add("gone");
        var again = reload();
        /* the counts roll to their new numbers once the fresh desk is drawn (js/hq-numbers.js) */
        if (again && again.then) again.then(function () { var N = window.HQNumbers; if (N && N.scan) N.scan(); }, function () {});
      };
      var M = window.HQMotion;
      if (M && M.done) M.done(card).then(fin, fin); else fin();
    });
  });
  $("msgRetry").addEventListener("click", function () { reload(); });

  /* ================= Releases: the release pipeline (11 Nov 2026) =================
     Luke: "when a new song is ready we want all the info every bot needs ... and that they auto
     schedule it ... and the pitch is handled later". One card per release on the desk (drafts too):
     its files and details, then every step with its owner, date and state. The form is built from
     board.packFields, so a field added on the desk shows here by itself. Writes: /api/staff/release
     (save), release/send, release/date, release/cancel, release/step. The sheet's own release rows
     keep their card (HQ.sheetReleaseCard) when the desk doesn't have that song. */
  var relById = {};
  /* what Luke typed and hasn't saved stays on this device, one copy per release (L.formKey); logout
     clears every bs_hq_last_* */
  function relFields() { return (board && board.packFields) || (fields && fields.packFields) || []; }
  /* New release opens before the board is there (12 Nov 2026, the HQ apps: "#releases/new" from a cold
     start). GET /api/staff/fields gives the form its fields, steps and today without reading the desk;
     only Save and Send wait for the board ("Loading the team…"). */
  var fields = null, fieldsLoading = null, fieldsFailed = false;
  function loadFields() {
    if (fields) return Promise.resolve(fields);
    if (fieldsLoading) return fieldsLoading;
    fieldsFailed = false; /* a new try: an old failure doesn't count while it is on its way */
    var desk = ui;
    fieldsLoading = HQ.getJSON("/api/staff/fields").then(function (res) {
      if (desk !== ui) return null;
      fieldsLoading = null;
      /* a 401 here is left to the board's own answer, which shows the login */
      if (res.s === 200 && res.j && Array.isArray(res.j.packFields) && res.j.packFields.length) { fields = res.j; fieldsFailed = false; } else fieldsFailed = true;
      return fields;
    }, function () { if (desk !== ui) return null; fieldsLoading = null; fieldsFailed = true; return null; });
    return fieldsLoading;
  }
  function formBase() { return board || fields || { today: "", releaseSteps: [] }; }
  /* the form can't be opened at all only when BOTH the board and the fields failed */
  function bothFailed() { return fieldsFailed && tried && !board; }
  var NEEDS_DESK = "The form needs the team's desk, which couldn't be loaded. Try Refresh.";
  /* New release: the empty song form. A new form already open (with what Luke typed) is kept: it is
     scrolled to, never wiped. */
  function openNew() {
    if (ui.form && !ui.form.id) { $("relForm").scrollIntoView({ block: "start" }); var t = $("rf-title"); if (t) t.focus({ preventScroll: true }); return; }
    if (relFields().length) { ui.pendingNew = false; openForm(""); return; }
    ui.pendingNew = true;
    var desk = ui;
    $("relMsg").textContent = "Opening the form…";
    loadFields().then(pendingNew, pendingNew);
    setTimeout(function () {
      if (desk === ui && ui.pendingNew && !relFields().length) $("relMsg").textContent = "Still waiting for the form. Try Refresh.";
    }, 12000);
  }
  function pendingNew() {
    if (!ui.pendingNew) return;
    if (!/^#songs\/?$/.test(location.hash) || document.body.classList.contains("ws-on")) { ui.pendingNew = false; $("relMsg").textContent = ""; return; }
    if (relFields().length) { ui.pendingNew = false; openForm(""); return; }
    if (bothFailed()) { ui.pendingNew = false; $("relMsg").textContent = NEEDS_DESK; }
  }
  /* #songs/new, and the older #releases/new (the iPhone's "New release", the Mac's ⌘N / Dock / menu bar, a
     bookmark): open the form, then put #songs back, so the same address works again next time. This listener runs BEFORE
     the shell's (this file loads first), and the shell then shows the tab and scrolls to the top; so the
     form opens on the next tick, after that, and its scroll wins. */
  function routeNew() {
    var r = L.newReleaseRoute(location.hash);
    if (!r.open) return;
    try { history.replaceState(history.state, "", location.pathname + location.search + r.replace); } catch (e) {}
    var desk = ui;
    setTimeout(function () {
      if (desk === ui && /^#songs\/?$/.test(location.hash) && !document.body.classList.contains("ws-on")) openNew();
    }, 0);
  }
  window.addEventListener("hashchange", routeNew);
  document.addEventListener("DOMContentLoaded", routeNew);
  function hhmm(ms) { return L.spStampOf(ms).slice(11, 16); }
  var isLink = function (v) { return /^https:\/\//.test(String(v || "")); };
  function outLink(url, text, cls) { return isLink(url) ? '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>" : esc(text); }
  /* The board's copy of a release has no lyrics and no change log (11 Nov 2026: they made every refresh
     heavy). The whole release is asked for when Luke opens its details or its form, and kept while it is
     current (same updatedAt as the board's copy). */
  /* a fetched copy is shown once it is here. One retry if the board has moved on, then it stops
     saying "Opening…" (18 Nov 2026: the song panel could sit on that word). */
  function fullOf(v) {
    if (!v) return null;
    if (!v.slim) return v;
    var f = ui.rel.full[v.id];
    if (!f) return null;
    if (v.updatedAt && f.updatedAt && String(f.updatedAt) < String(v.updatedAt) && !ui.rel.tried[v.id]) {
      ui.rel.tried[v.id] = 1; delete ui.rel.full[v.id]; return null;
    }
    return f;
  }
  function loadFull(id) {
    var v = relById[id];
    if (!v || fullOf(v)) return Promise.resolve(fullOf(v));
    if (ui.rel.loading[id]) return ui.rel.loading[id];
    var desk = ui, timer;
    var limit = new Promise(function (resolve) {
      timer = setTimeout(function () { resolve(null); }, 12000);
    });
    var read = HQ.getJSON("/api/staff/release?id=" + encodeURIComponent(id) + (HQ.sample ? "&sample=1" : ""));
    /* Settle the callers as well as the card on timeout. A much later response
       cannot open an old editor or delete a newer request for the same song. */
    var pending = ui.rel.loading[id] = Promise.race([read, limit]).then(function (res) {
      clearTimeout(timer);
      if (ui !== desk || ui.rel.loading[id] !== pending) return null;
      delete ui.rel.loading[id];
      if (res && HQ.authFail(res)) return null;
      if (!res || res.s !== 200 || !res.j || !res.j.release || res.j.release.id !== id) {
        ui.rel.err[id] = res ? "Couldn't open the details (" + res.s + "). Try again." : "Opening took too long. Try again.";
        drawReleases(); return null;
      }
      ui.rel.full[id] = res.j.release; delete ui.rel.err[id];
      drawReleases();
      return res.j.release;
    }, function () {
      clearTimeout(timer);
      if (ui !== desk || ui.rel.loading[id] !== pending) return null;
      delete ui.rel.loading[id];
      ui.rel.err[id] = "No connection. Try opening the details again.";
      drawReleases(); return null;
    });
    return pending;
  }
  var editRequest = 0;
  function cancelOpening() {
    editRequest++;
    if ($("relMsg").textContent === "Opening the details…") $("relMsg").textContent = "";
  }
  window.addEventListener("hashchange", cancelOpening);
  document.addEventListener("hq:ws", cancelOpening);
  function openWhenReady(id, button, ready) {
    var desk = ui, intent = ++editRequest, field = ui.rel.focusField;
    ui.rel.focusField = "";
    if (button) { button.disabled = true; button.setAttribute("aria-busy", "true"); }
    $("relMsg").textContent = "Opening the details…";
    loadFull(id).then(function (full) {
      if (button) { button.disabled = false; button.removeAttribute("aria-busy"); }
      if (ui !== desk || intent !== editRequest) return;
      $("relMsg").textContent = "";
      if (!full || !fullOf(relById[id])) {
        $("relMsg").textContent = ui.rel.err[id] || "Couldn't open the details. Try again.";
        return;
      }
      ui.rel.focusField = field;
      ready();
    });
  }
  function putRelease(v) {
    if (!board || !v) return;
    if (!v.slim) ui.rel.full[v.id] = v; /* a write answers with the whole release */
    var list = board.releases || (board.releases = []), i = list.map(function (x) { return x.id; }).indexOf(v.id);
    if (i >= 0) list[i] = v; else list.unshift(v);
    relById[v.id] = v;
  }

  /* one step of the pipeline: owner, due date, state in words, the bot's note and link; Luke's own step
     has "Mark as done", every other one a small "Mark done" / "Reopen" for Luke */
  function relStep(v, s) {
    var st = L.stepState(s, board.today), mine = s.owner === "Luke", k = v.id + ":" + s.key, busy = ui.rel.busy === "step:" + k, dis = HQ.sample || busy ? " disabled" : "";
    var btn = "", sb = L.stepButton(v, s);
    if (sb) {
      var attrs = ' type="button" data-rel="step" data-id="' + esc(v.id) + '" data-step="' + esc(s.key) + '" data-to="' + sb.to + '"' + dis;
      btn = '<button class="' + (sb.main ? "copybtn" : "linkbtn") + '"' + attrs + ">" + (busy ? "Saving…" : esc(sb.text)) + "</button>";
    }
    var lk = isLink(s.link) ? outLink(s.link, "Open the link", "rl") : "";
    /* v2: a step that is not ours (skipped) or that waits for Spotify for Artists has no due date that
       means anything: none is shown, and its note is already in its words */
    var quiet = st.skipped || st.waiting, look = L.stepLook(s, board.today);
    /* 26 Nov 2026: one meaning per colour, always with an icon: done ✓ green, to do ○ grey, waiting ◷ grey, blocked or late ! red */
    return '<li class="' + (st.done ? "done" : st.bad ? "bad" : st.skipped ? "skip" : st.waiting ? "wait" : "todo") + '"><i class="si" aria-hidden="true">' + esc(look.icon) + '</i><div class="rs"><b>' + esc(s.label) + '<span class="sr"> (' + esc(look.word) + ")</span></b>" +
      '<span class="ro">' + esc((mine ? "You" : s.owner) + (s.due && !quiet ? " · due " + L.day(s.due) : "")) + "</span>" +
      '<span class="rline"><span class="rw">' + esc(cap(st.text)) + "</span>" + (lk || btn ? '<span class="racts2">' + lk + btn + "</span>" : "") + "</span>" +
      (s.note && !st.bad && !st.waiting && !st.skipped && !L.staleDoneNote(s) ? '<span class="rn">' + esc(s.note) + "</span>" : "") + "</div></li>";
  }
  /* the inline questions under a card: a new release day, or cancelling */
  function relAsk(v) {
    var a = ui.rel.ask, busy = ui.rel.busy === "ask:" + v.id, dis = HQ.sample || busy ? " disabled" : "";
    if (!a || a.id !== v.id) return "";
    if (a.kind === "date") {
      var dn = L.releaseDayNote(a.date, board.today, { move: true }), ok = a.date && !dn.bad && a.date !== v.date;
      return '<div class="confirm" role="group" aria-label="Change the release day"><label class="flbl" for="rd-' + esc(safe(v.id)) + '">New release day</label>' +
        '<input class="fld" type="date" id="rd-' + esc(safe(v.id)) + '" data-reldate="' + esc(v.id) + '" min="' + esc(board.today) + '" value="' + esc(a.date || "") + '"' + (busy ? " disabled" : "") + ">" +
        (dn.line ? '<p class="rdn' + (dn.bad ? " attn" : "") + '">' + esc([dn.line].concat(dn.notes).join(". ").replace(/\.\./g, ".")) + "</p>" : "") +
        (ok ? "<p>" + esc(L.moveQuestion(v.title, v.date, a.date)) + "</p>" : "") +
        '<div class="conn-acts"><button class="sendbtn" type="button" data-rel="date-yes" data-id="' + esc(v.id) + '"' + (ok ? dis : " disabled") + ">" + (busy ? "Moving…" : "Yes, move it") + "</button>" +
        '<button class="copybtn" type="button" data-rel="no" data-id="' + esc(v.id) + '"' + (busy ? " disabled" : "") + ">Keep the date</button></div></div>";
    }
    return '<div class="confirm" role="group" aria-label="Cancel the release"><p>' + esc(L.cancelQuestion(v)) + "</p>" +
      '<div class="conn-acts"><button class="sendbtn" type="button" data-rel="cancel-yes" data-id="' + esc(v.id) + '"' + dis + ">" + (busy ? "Cancelling…" : "Yes, cancel it") + "</button>" +
      '<button class="copybtn" type="button" data-rel="no" data-id="' + esc(v.id) + '"' + (busy ? " disabled" : "") + ">Keep it</button></div></div>";
  }
  /* "See the files and details": every filled field, read-only (lyrics in their own scrolling box,
     links only when https://), then the latest changes */
  function relPack(v) {
    var whole = fullOf(v), open = !!ui.rel.open[v.id];
    if (open && !whole && !ui.rel.err[v.id]) loadFull(v.id); /* after a failure, only a new tap asks again */
    if (!whole) return '<details class="bwhy" data-relopen="' + esc(v.id) + '"' + (open ? " open" : "") + "><summary>See the files and details</summary><p>" + (ui.rel.err[v.id] ? "Close and open it again to retry." : "Opening…") + "</p></details>";
    v = whole;
    var filled = relFields().filter(function (f) { return v.pack && v.pack[f.key] != null && String(v.pack[f.key]) !== ""; });
    var dl = filled.length ? '<dl class="rpackdl">' + filled.map(function (f) {
      var val = String(v.pack[f.key]);
      return "<dt>" + esc(f.label) + "</dt><dd>" + (f.kind === "link" ? outLink(val, val) : f.key === "lyrics" ? '<div class="lyr" tabindex="0" aria-label="Lyrics">' + esc(val) + "</div>" : esc(val)) + "</dd>";
    }).join("") + "</dl>" : "<p>Nothing filled in yet.</p>";
    var log = (v.log || []).slice(0, 6);
    return '<details class="bwhy" data-relopen="' + esc(v.id) + '"' + (ui.rel.open[v.id] ? " open" : "") + "><summary>See the files and details</summary>" + dl +
      (log.length ? '<p class="bsub">Latest changes</p><ul class="rlog">' + log.map(function (x) { return "<li><span>" + esc(L.spWhen(L.spStampOf(x.at), board.today)) + " · </span>" + esc(x.what) + "</li>"; }).join("") + "</ul>" : "") + "</details>";
  }
  /* the card's line about the files and details (both kinds of card) */
  function packHtml(v) {
    var pk = L.packLine(v, board.today);
    return '<div class="rpack"><b>Files and details</b><span>' + esc(pk.filled) + (pk.items.length ? " · still missing:" : "") + "</span>" +
      (pk.items.length ? "<ul>" + pk.items.map(function (x) { return "<li" + (x.attn ? ' class="attn"' : "") + ">" + esc(x.text) + "</li>"; }).join("") + (pk.more ? "<li>+" + pk.more + " more (see " + (v.status === "draft" ? "Finish and send" : "Edit the details") + ")</li>" : "") + "</ul>" : "") + "</div>";
  }
  /* whose song it is, under the date (v2) */
  function dealHtml(v) { var d = L.dealWords(v.deal); return '<p class="rdeal' + (d.known ? "" : " no") + '">' + esc(d.known ? d.text : "Whose release it is: not filled in yet") + "</p>"; }
  /* In the pipeline: a draft Luke is still filling. Title, its day, whose it is, what is still missing,
     "Finish and send". A draft whose day has passed says that sending records it as already out. */
  /* a draft's planned day, judged by the team's rule (14 Nov 2026): too close, too near another song, not a
     Friday; with something wrong (or no day yet), the better days, one tap away */
  function planHtml(v, today) {
    var advice = L.planAdvice(v.date, today, board.releases, { except: v.id });
    var better = !v.date || advice.some(function (a) { return a.bad; }) ? L.suggestDates(today, board.releases, { except: v.id, n: 3 }) : [];
    return advice.map(function (a) { return '<p class="dnote' + (a.bad ? " bad" : " q") + '">' + esc(a.text) + "</p>"; }).join("") +
      (better.length ? '<div class="pchips"><span class="pchips-l">' + (v.date ? "Better days:" : "Suggested days:") + "</span>" + better.map(function (x) {
        return '<button class="pchip' + (x.best ? " best" : "") + '" type="button" data-plan="use" data-id="' + esc(v.id) + '" data-date="' + esc(x.date) + '">' + esc(x.words) + "<small>" + esc(x.weeks + " weeks" + (x.note ? " · holidays" : "")) + "</small></button>";
      }).join("") + "</div>" : "");
  }
  function pipeCard(v, onPage) {
    var today = board.today, off = HQ.sample ? " disabled" : "", asking = ui.rel.ask && ui.rel.ask.id === v.id, past = !!v.date && v.date < today;
    var advice = L.planAdvice(v.date, today, board.releases, { except: v.id }), bad = advice.filter(function (a) { return a.bad; });
    var better = !v.date || bad.length ? L.suggestDates(today, board.releases, { except: v.id, n: 3 }) : [];
    var pk = L.packLine(v, today), miss = (v.missing || []).length;
    return '<article class="tile relcard"' + (onPage ? "" : ' id="song-' + esc(safe(v.id)) + '"') + '><div class="bhead"><div><h3>' + esc(v.title) + "</h3>" +
      '<p class="rwhen">' + esc(L.releaseWhen(v.date, today, true)) + "</p>" + dealHtml(v) + "</div>" + '<span class="pill">Draft</span></div>' +
      (ui.rel.note[v.id] ? '<p class="rdone" role="status">' + esc(ui.rel.note[v.id]) + "</p>" : "") +
      (past ? '<p class="rstat">' + esc(L.whereLine(v)) + "</p>" : "") +
      /* the overhaul: one line for the files (what is still missing, by name), the day's problems in red with
         better days one tap away; everything filled in is under "See the files and details" */
      '<p class="rstat' + (pk.attn ? " bad" : "") + '">' + esc(pk.filled + (miss ? " · still missing: " + pk.items.map(function (x) { return x.text; }).join(", ") + (pk.more ? " +" + pk.more + " more" : "") : " · ready to send")) + "</p>" +
      preflightHtml(v) +
      advice.map(function (a) { return '<p class="dnote' + (a.bad ? " bad" : " q") + '">' + esc(a.text) + "</p>"; }).join("") +
      (better.length ? '<div class="pchips"><span class="pchips-l">' + (v.date ? "Better days:" : "Suggested days:") + "</span>" + better.map(function (x) {
        return '<button class="pchip' + (x.best ? " best" : "") + '" type="button" data-plan="use" data-id="' + esc(v.id) + '" data-date="' + esc(x.date) + '">' + esc(x.words) + "<small>" + esc(x.weeks + " weeks" + (x.note ? " · holidays" : "")) + "</small></button>";
      }).join("") + "</div>" : "") +
      (asking ? relAsk(v) : '<div class="racts"><button class="sendbtn" type="button" data-rel="edit" data-id="' + esc(v.id) + '">Finish and send</button>' +
        '<button class="linkbtn" type="button" data-rel="cancel" data-id="' + esc(v.id) + '"' + off + ">Cancel the draft</button></div>") +
      '<p class="ferr" role="alert">' + esc(ui.rel.err[v.id] || "") + "</p>" +
      relPack(v) + "</article>";
  }
  /* ---------- batch 3 (14 Nov 2026): the distributor's history, Luke's approvals, "ready to resubmit" ---------- */
  /* where the song is at the distributor, then its history folded (Drop's moderation log) */
  function storeHtml(v) {
    /* 26 Nov 2026 (Luke's review: say the problem once): the distributor's word and day only; a rejection's
       reason is on the step it blocks (and on the card's problem line), not again here */
    var st = v.store, line = st && st.status ? L.storeLine({ status: st.status, since: st.since }) : L.storeLine(st), rows = L.storeRows(st);
    if (!line) return "";
    return '<div class="rstore"><p class="rstore-now' + (st.status === "rejected" ? " bad" : "") + '">' + esc(line) + "</p>" +
      (rows.length > 1 ? '<details class="bwhy" data-fold="store:' + esc(v.id) + '"' + (ui.rel.fold["store:" + v.id] ? " open" : "") + "><summary>What the distributor said</summary><ul class=\"slog\">" +
        rows.map(function (r) {
          return '<li><span class="sl-d">' + esc(r.day) + '</span><b class="sl-w' + (r.tone ? " " + r.tone : "") + '">' + esc(r.word) + "</b></li>";
        }).join("") + "</ul></details>" : "") + "</div>";
  }
  /* Luke's two approvals; he can approve the final lyrics here (the pitch comes from Atlas, as a question
     with its text), and take an approval back. Each asks first. */
  function approvalsHtml(v) {
    if (v.status !== "scheduled") return "";
    var a = ui.rel.ask, busy = ui.rel.busy === "ask:" + v.id, dis = HQ.sample || busy ? " disabled" : "";
    var hasLyrics = !!(v.lyricsChars || (v.pack && v.pack.lyrics));
    var rows = L.approvalLines(v).map(function (x) {
      var undo = L.approvalUndo(x), btn = "";
      if (undo) btn = '<button class="linkbtn" type="button" data-rel="unapprove" data-id="' + esc(v.id) + '" data-what="' + x.key + '"' + dis + ">" + esc(undo) + "</button>";
      else if (x.key === "lyrics" && hasLyrics && !x.ok) btn = '<button class="copybtn" type="button" data-rel="approve" data-id="' + esc(v.id) + '" data-what="lyrics"' + dis + ">" + (x.stale ? "Approve them again" : "Approve the final lyrics") + "</button>";
      return '<li class="' + (x.ok ? "ok" : x.stale ? "stale" : "") + '"><span>' + esc(x.text) + "</span>" + (btn ? '<span class="racts2">' + btn + "</span>" : "") + "</li>";
    }).join("");
    var conf = "";
    if (a && a.id === v.id && (a.kind === "approve" || a.kind === "unapprove")) {
      var which = a.what === "pitch" ? "pitch" : "lyrics";
      var q = a.kind === "approve" ? "Approve the lyrics of " + v.title + " as they are in Files and details now? Verse sees that they are final." : "Take back your approval of the " + (which === "pitch" ? "pitch" : "final lyrics") + " of " + v.title + "?";
      conf = '<div class="confirm" role="group" aria-label="Confirm"><p>' + esc(q) + '</p><div class="conn-acts"><button class="sendbtn" type="button" data-rel="' + a.kind + '-yes" data-id="' + esc(v.id) + '"' + dis + ">" +
        (busy ? "Saving…" : a.kind === "approve" ? "Yes, approve" : "Yes, take back the " + which) + '</button><button class="copybtn" type="button" data-rel="no" data-id="' + esc(v.id) + '"' + (busy ? " disabled" : "") + ">Cancel</button></div></div>";
    }
    return '<div class="rappr"><b>Your approvals</b><ul>' + rows + "</ul>" + conf + "</div>";
  }
  /* Drop asks whether to resubmit a rejected song: Yes / Not yet, right on the card (it is also in Waiting on
     you); the answer goes back to Drop like any answer */
  function resubmitHtml(v) {
    var m = L.resubmitAsk(board, v.id);
    if (!m) return "";
    var a = ui.rel.ask, busy = ui.rel.busy === "ask:" + v.id, dis = HQ.sample || busy ? " disabled" : "";
    var picked = a && a.id === v.id && a.kind === "resubmit" ? (m.options || [])[a.i] : null;
    return '<div class="rask" role="group" aria-label="Ready to resubmit?"><p class="rask-h"><b>Ready to resubmit?</b> ' + esc(m.from) + " asks</p><p>" + esc(m.text) + "</p>" +
      (picked != null ? '<div class="confirm"><p>Answer “' + esc(picked) + "”? " + esc(m.from) + ' will see it.</p><div class="conn-acts"><button class="sendbtn" type="button" data-rel="resubmit-yes" data-id="' + esc(v.id) + '"' + dis + ">" + (busy ? "Sending…" : "Send this answer") + "</button>" +
        '<button class="copybtn" type="button" data-rel="no" data-id="' + esc(v.id) + '"' + (busy ? " disabled" : "") + ">Cancel</button></div></div>"
        : '<div class="mopts">' + (m.options || []).map(function (o, i) { return '<button class="copybtn" type="button" data-rel="resubmit" data-id="' + esc(v.id) + '" data-i="' + i + '"' + dis + ">" + esc(o) + "</button>"; }).join("") + "</div>") + "</div>";
  }
  /* L7: the pitch line on an Upcoming card (not pitched / pitched with the day / missed) and any editorial playlists */
  function pitchHtml(v) {
    var p = v && v.pitch;
    if (!p || (!p.line && !(p.editorial || []).length)) return "";
    var eds = (p.editorial || []).map(function (e) { return e.name + (e.date ? " (" + L.day(e.date) + ")" : ""); });
    return '<p class="rpitch' + (p.status === "missed" ? " bad" : "") + '">' + esc(p.line || "") +
      (eds.length ? "<span>Editorial: " + esc(eds.join(" · ")) + "</span>" : "") + "</p>";
  }
  /* Coming up: ONE card per song (26 Nov 2026, Luke's review: each song showed twice, as a compact row with its own
     dots and again as a full card with a ring and nine dots, and a rejection was said up to six times).
     Closed: the cover (56 px, beside the title), the title, "Wed 9 Dec · 13 days", ONE pill, ONE "Next:" line, a thin
     bar from 3 weeks out to the release day, the Release Radar countdown, the four asset chips, and the most urgent
     problem once, with its button. Open (tap the top): every step (the reason sits on its step), what the distributor
     said, the approvals, the files and details, and the buttons. Remembered per song (ui.rel.fold "card:<id>"). */
  function trackHtml(v) {
    var t = L.relTrack(v, board.today);
    if (!t) return "";
    /* 28 Nov 2026 (HQ motion): the part of the bar from 3 weeks out up to today (.rc-fill, --to = today's share of
       the bar) fills in when the card appears; no today on the bar, no fill. CSS: hq.html, MOTION B. */
    return '<div class="rc-track" role="img" aria-label="' + esc(t.text) + '"><span class="rc-rail"></span>' +
      (t.today != null ? '<span class="rc-fill" style="--to:' + (t.today / 100).toFixed(3) + '"></span>' : "") +
      t.ticks.map(function (x) { return '<i class="rc-tick ' + x.tone + '" style="left:' + x.pct + '%" title="' + esc(x.label) + '"></i>'; }).join("") +
      (t.today != null ? '<b class="rc-today" style="left:' + t.today + '%"></b>' : "") + "</div>" +
      '<p class="rc-ends" aria-hidden="true"><span>3 weeks out</span>' + (t.today != null && t.today >= 26 && t.today <= 74 ? '<span class="rc-tl" style="left:' + t.today + '%">Today</span>' : "") + "<span>Release day</span></p>";
  }
  function chipsHtml(v) {
    var radar = L.radarChip(v, board.today), live = v.status === "scheduled" && !L.songOut(v, board.today);
    var assets = live ? L.assetChips(v).map(function (a) {
      return a.ok ? '<span class="rc-chip ok"><i aria-hidden="true">✓</i>' + esc(a.label) + '<span class="sr"> is filled in</span></span>'
        : '<button class="rc-chip no" type="button" data-rel="asset" data-id="' + esc(v.id) + '" data-field="' + esc(a.key) + '"><i aria-hidden="true">○</i>' + esc(a.label) + '<span class="sr">: missing, add it</span></button>';
    }).join("") : "";
    if (!radar && !assets) return "";
    /* 28 Nov 2026 (HQ motion): the days number of the countdown is its own piece (.flip), so it flips in when the
       card appears. Same words, same order; a chip with no countdown number is drawn as before. */
    var rp = radar ? L.radarParts(radar) : null;
    var radarWords = rp ? "<span>" + esc(rp.pre) + '<b class="flip"><span class="flip-n">' + esc(rp.num) + "</span></b>" + esc(rp.post) + "</span>" : radar ? esc(radar.text) : "";
    return '<div class="rc-chips">' + (radar ? '<span class="rc-chip radar' + (radar.bad ? " bad" : "") + '"><i aria-hidden="true">' + (radar.bad ? "!" : "◷") + "</i>" + radarWords + "</span>" : "") + assets + "</div>";
  }
  /* 29 Nov 2026 (Songs, Luke: "merge it and the upcoming section"): the card no longer opens in place. Its top is a
     link to the song's own page (#songs/<id>), where everything that was inside the open card now is: every step,
     what the distributor said, the approvals, the files and details and the buttons. relView works both out once. */
  function relView(v) {
    var today = board.today, isOut = L.songOut(v, today), live = v.status === "scheduled" && !isOut, off = HQ.sample ? " disabled" : "", sid = safe(v.id);
    var pill = L.cardPill(v, today, board), nx = L.cardNext(v, today), prob = L.cardProblem(v, board, today);
    var acts = ['<div class="racts-main"><button class="copybtn" type="button" data-rel="edit" data-id="' + esc(v.id) + '">Edit the details</button></div>'];
    if (live) acts.push('<div class="racts-more"><button class="linkbtn" type="button" data-rel="date" data-id="' + esc(v.id) + '"' + off + ">Change the date</button>" +
      '<button class="linkbtn danger" type="button" data-rel="cancel" data-id="' + esc(v.id) + '"' + off + ">Cancel release</button></div>");
    var asking = ui.rel.ask && ui.rel.ask.id === v.id && (ui.rel.ask.kind === "date" || ui.rel.ask.kind === "cancel"), wg = L.warnGroups(v);
    var allDone = isOut && v.counts && v.counts.total && v.counts.done === v.counts.total;
    var g = L.stepGroups(v, board.releaseSteps);
    var stepList = function (list) { return '<ol class="rsteps" aria-label="Steps">' + list.map(function (s) { return relStep(v, s); }).join("") + "</ol>"; };
    var steps = allDone ? '<p class="rnote">All ' + v.counts.total + " steps done.</p>"
      : (g.open.length ? '<p class="bsub">Still to do (' + g.open.length + ")</p>" + stepList(g.open) : "") +
        (g.done.length ? '<details class="bwhy" data-fold="done:' + esc(v.id) + '"' + (ui.rel.fold["done:" + v.id] ? " open" : "") + "><summary>Done or not ours (" + g.done.length + ")</summary>" + stepList(g.done) + "</details>" : "");
    var sheetSong = (HQ.sheet() && HQ.sheet().songs || []).filter(function (s) { return L.titleKey(s.song) === L.titleKey(v.title); })[0];
    var pageSong = (HQ.overview && HQ.overview() && HQ.overview().songs || []).filter(function (s) { return L.titleKey(s.title) === L.titleKey(v.title); })[0];
    /* the cover (26 Nov 2026): the song page's, else the release's own Artwork link (the site's copy of it, made
       small by /.netlify/images), else the sheet's. An Artwork link that can't be opened says why on the song's page. */
    var art = v.artworkUrl && !artWhy[v.artworkUrl] ? v.artworkUrl : "", pageCover = pageSong && pageSong.cover;
    var cover = pageCover || (art ? L.artworkThumb(art) : "") || (sheetSong && sheetSong.cover) || "";
    var face = L.releaseFace(v, today, { cover: cover, taps: pageSong ? pageSong.taps : null, people: pageSong ? pageSong.people : null, spend: "", mail: board && board.mail });
    var tapN = face.taps == null ? null : Number(String(face.taps).replace(/,/g, ""));
    var statBits = [face.people != null ? L.fmt(face.people) + " people" : "", face.taps != null ? L.fmt(face.taps) + " Spotify tap" + (tapN === 1 ? "" : "s") : ""].filter(Boolean);
    var stats = statBits.length ? '<p class="rstats">' + esc(statBits.join(" · ")) + ' <span class="rc-range">(' + esc(HQ.rangeWords ? HQ.rangeWords() : "this period") + ")</span></p>" : "";
    var mark = L.songMark(board && board.disputes, v.title, today, [v]);
    /* on the page: the warnings that are not about one step (those are said on the step) and not the headline */
    var badIn = face.prehq ? [] : wg.bad.filter(function (w) { return !L.stepWarning(w, v) && !(prob && prob.kind === "bad" && prob.text === w); });
    var cautionIn = face.prehq ? [] : wg.caution;
    var problem = !prob ? "" : prob.kind === "resubmit" ? resubmitHtml(v)
      : '<p class="rc-prob"><i aria-hidden="true">!</i><span>' + esc(prob.text) + "</span>" + (prob.more ? '<a class="rmore" href="#songs/' + esc(sid) + '">+' + prob.more + " more</a>" : "") + "</p>";
    /* 30 Nov 2026 (speed): loading="lazy": a cover is fetched when its card is near the screen, not while Songs is hidden */
    var coverHtml = face.cover ? '<img class="rcover rc-cover" src="' + esc(face.cover) + '" alt=""' + (!pageCover && art && face.cover !== art ? ' data-art="' + esc(art) + '"' : "") + ' loading="lazy" decoding="async">' : '<span class="rc-cover none" aria-hidden="true"></span>';
    return { sid: sid, tone: mark.tone, dayOut: L.releaseDay(v, today), cover: coverHtml, when: face.prehq ? face.when + " · pre-HQ" : L.cardWhen(v, today), pill: pill, out: isOut,
      /* under the top, on the card and on the page: ONE "Next:" line, the bar (until its day), the chips, the problem once */
      rest: (nx && !face.prehq && !allDone ? '<p class="rc-next">' + esc(nx.text) + "</p>" : "") +
        (live && !L.dayCameOf(v, today) ? trackHtml(v) : "") + chipsHtml(v) +
        (ui.rel.note[v.id] ? '<p class="rdone" role="status">' + esc(ui.rel.note[v.id]) + "</p>" : "") +
        problem + preflightHtml(v),
      body: '<div class="rc-body" id="rcb-' + esc(sid) + '">' +
        (mark.badge && !/dispute/.test(mark.badge) ? '<p class="dbadge">' + esc(mark.badge) + "</p>" : "") + dealHtml(v) +
        (!pageCover && v.artworkUrl && artWhy[v.artworkUrl] && artWhy[v.artworkUrl] !== 1 ? '<p class="rdist rcoverwhy">Cover: ' + esc(artWhy[v.artworkUrl]) + "</p>" : "") +
        (face.distributor && !/ISRC|UPC/i.test(face.distributor) && !(v.store && v.store.status) ? '<p class="rdist">' + esc(face.distributor) + "</p>" : "") +
        (face.mailLine && !/^RouteNote email: (not connected|not reported)$/.test(face.mailLine) ? '<p class="rdist">' + esc(face.mailLine) + "</p>" : "") + (isOut ? "" : stats) +
        (badIn.length ? '<ul class="rwarn" aria-label="Warnings">' + badIn.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
        (cautionIn.length ? '<ul class="rwarn note" aria-label="Notes">' + cautionIn.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
        steps + storeHtml(v) + pitchHtml(v) + approvalsHtml(v) + packHtml(v) + relPack(v) +
        (asking ? relAsk(v) : '<div class="racts racts-card">' + acts.join("") + "</div>") +
        '<p class="ferr" role="alert">' + esc(ui.rel.err[v.id] || "") + "</p></div>" };
  }
  /* Coming up: ONE card per song (26 Nov 2026). The cover (56 px, beside the title), the title, "Wed 9 Dec · 13
     days", ONE pill, ONE "Next:" line, a thin bar from 3 weeks out to the release day, the Release Radar countdown,
     the four asset chips, the most urgent problem once with its button; then (29 Nov 2026) an open case about the
     song in red, and "Not confirmed out yet" in amber once its day has come and no bot has confirmed it is out.
     it = the song's item from HQLib.songsSections. */
  function relCard(it) {
    var v = it.release, w = relView(v);
    /* 28 Nov 2026 (HQ motion): on the day the song comes out its card gets a slowly turning edge (rc-today-out:
       accent colours, never red) */
    return '<article class="tile relcard rc' + (w.tone ? " tone-" + w.tone : "") + (w.dayOut ? " rc-today-out" : "") + '" id="song-' + esc(w.sid) + '">' +
      '<a class="rc-head" href="#songs/' + esc(w.sid) + '">' + w.cover +
      '<span class="rc-t"><b class="rc-title">' + esc(v.title) + '</b><span class="rc-when">' + esc(w.when) + "</span></span>" +
      (w.pill.text ? '<span class="rc-pill ' + w.pill.tone + '">' + (w.pill.icon ? '<i aria-hidden="true">' + esc(w.pill.icon) + "</i>" : "") + esc(w.pill.text) + "</span>" : "") +
      '<span class="rc-chev" aria-hidden="true"></span><span class="sr"> Open the song\'s page: every step and detail</span></a>' +
      w.rest + HQ.issueLines(it) +
      '<p class="ferr" role="alert">' + esc(ui.rel.err[v.id] || "") + "</p></article>";
  }
  /* THE ONE PLACE the page names the route Luke's "Mark released" posts to: POST /api/staff/released
     { id, spotify_link } (the body is HQLib.markReleasedBody). The bots do the same with their mark_released tool. */
  var MARK_RELEASED = "released";
  /* a song whose day has come that no bot has confirmed as out: Luke can confirm it himself, with its Spotify link */
  function markHtml(v) {
    var a = ui.rel.ask, on = a && a.id === v.id && a.kind === "released", busy = ui.rel.busy === "ask:" + v.id, dis = HQ.sample || busy ? " disabled" : "", sid = safe(v.id);
    var h = '<div class="sp-mark" role="group" aria-label="Mark released"><p><b>Not confirmed out yet.</b> No bot has confirmed that ' + esc(v.title) + " is out. If it is on Spotify, mark it released with its Spotify link.</p>";
    if (!on) return h + '<button class="sendbtn" type="button" data-rel="released" data-id="' + esc(v.id) + '"' + (HQ.sample ? " disabled" : "") + ">Mark released</button>" +
      (HQ.sample ? '<p class="fok" style="margin:10px 0 0">The sample: this is switched off here.</p>' : "") +
      '<p class="ferr" role="alert">' + esc(ui.rel.err["out:" + v.id] || "") + "</p></div>";
    return h + '<label class="flbl" for="rl-' + esc(sid) + '">The song\'s Spotify link</label>' +
      '<input class="fld" type="url" inputmode="url" id="rl-' + esc(sid) + '" data-rellink="' + esc(v.id) + '" placeholder="https://open.spotify.com/track/…" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" value="' + esc(a.link || "") + '"' + (busy ? " disabled" : "") + ">" +
      '<div class="conn-acts"><button class="sendbtn" type="button" data-rel="released-yes" data-id="' + esc(v.id) + '"' + dis + ">" + (busy ? "Saving…" : "Yes, it is out") + "</button>" +
      '<button class="copybtn" type="button" data-rel="no" data-id="' + esc(v.id) + '"' + (busy ? " disabled" : "") + ">Cancel</button></div>" +
      '<p class="ferr" role="alert">' + esc(ui.rel.err["out:" + v.id] || "") + "</p></div>";
  }
  /* Needs you (the overhaul): what on this tab waits on Luke, first; each one opens its card (or the message,
     or Spotify for Artists). Nothing waiting: the line says so, quietly. */
  function drawNow() {
    var el = $("relNow");
    if (!el) return;
    var asks = L.upcomingAsks(board, board.today), late = 0;
    (board.releases || []).forEach(function (r) {
      if (r.status !== "scheduled" || r.alreadyOut) return;
      (r.steps || []).forEach(function (st) { if (st.due && st.due < board.today && st.status !== "done" && st.status !== "skipped" && !st.waiting) late++; });
    });
    el.innerHTML = asks.length ? '<section class="tile relnow" aria-labelledby="relNowH"><h3 class="lblh" id="relNowH">Needs you (' + asks.length + ")</h3><ul>" + asks.map(function (x) {
      return '<li><button class="relnow-i" type="button" data-now="' + esc(x.go) + '" data-id="' + esc(x.id) + '"' + (x.msg ? ' data-msg="' + esc(x.msg) + '"' : "") + "><span>" + esc(x.text) + '</span><span aria-hidden="true">›</span></button></li>';
    }).join("") + "</ul></section>" : '<p class="relnow-ok">No decision is waiting on you.</p>';
    if (late) el.innerHTML += '<p class="ednote edwarn">Team deadlines · ' + late + (late === 1 ? ' release step is overdue.' : ' release steps are overdue.') + '</p>';
  }
  /* ---------- Planning (14 Nov 2026, Luke: "a calender with team reccomendations … scheduled correctly well
     in advance … when i upload it should suggest dates") ----------
     On Songs, folded under In the pipeline (29 Nov 2026; it was at the top of Upcoming): the next good release days (HQLib.suggestDates; a draft with no day yet, like
     Survivors, gets "Use Fri 18 Dec for Survivors"), the calendar (HQLib.calendarMonth: release days and
     every open step on its day; tap a day for its list), and how long things take (HQLib.PLAN_TIMELINE). */
  /* A6 (17 Nov 2026): the pre-flight list (artist spelling, links, file types), folded under one amber line */
  function preflightHtml(v) {
    var line = L.preflightLine(v);
    return line ? '<details class="rpre" data-fold="pre:' + esc(v.id) + '"' + (ui.rel.fold["pre:" + v.id] ? " open" : "") + "><summary>" + esc(line) + '</summary><ul class="rwarn">' +
      v.preflight.map(function (x) { return "<li>" + esc(x.text) + "</li>"; }).join("") + "</ul></details>" : "";
  }
  function drawPlan() {
    var el = $("relPlan");
    if (!el || !board || !Array.isArray(board.releases)) return;
    var today = board.today, rels = board.releases;
    var sugg = L.suggestDates(today, rels);
    var noDay = rels.filter(function (v) { return v.status === "draft" && !v.date; });
    var nextHtml = '<section class="tile plan-next"><h3 class="lblh">Next good release days</h3><p class="secsub">Fridays at least ' + (L.PLAN_RULE.recommend / 7) + " weeks out and 2 weeks clear of every other song.</p>" +
      '<div class="pchips">' + sugg.map(function (x) {
        return '<button class="pchip' + (x.best ? " best" : "") + '" type="button" data-plan="new" data-date="' + esc(x.date) + '">' + esc(x.words) + "<small>" + esc(x.weeks + " weeks" + (x.note ? " · holidays" : "")) + "</small></button>";
      }).join("") + "</div>" +
      noDay.map(function (v) {
        var s = L.suggestDates(today, rels, { except: v.id, n: 1 })[0];
        return s ? '<p class="plan-draft"><b>' + esc(v.title) + "</b> has no release day yet. " + '<button class="linkbtn" type="button" data-plan="use" data-id="' + esc(v.id) + '" data-date="' + esc(s.date) + '">Use ' + esc(s.words) + " for " + esc(v.title) + "</button></p>" : "";
      }).join("") + (HQ.sample ? '<p class="fok">Sample: the form opens, nothing is saved.</p>' : "") + "</section>";
    /* 26 Nov 2026 (Luke's review): the calendar opens on the month of the next release, not this month */
    var m = L.calendarMonth(ui.cal.ym || L.calendarStart(rels, today), rels, today);
    var sel = ui.cal.sel && m.weeks.some(function (w) { return w.some(function (c) { return c.date === ui.cal.sel; }); }) ? ui.cal.sel : "";
    var cell = function (c) {
      var rel = c.items.filter(function (x) { return x.kind === "release"; }), steps = c.items.filter(function (x) { return x.kind === "step"; });
      var late = steps.some(function (x) { return x.late; });
      return '<button class="cday' + (c.inMonth ? "" : " out") + (c.today ? " now" : "") + (c.date === sel ? " sel" : "") + (rel.length ? " rel" : "") + '" type="button" data-cal="' + esc(c.date) + '" aria-label="' +
        esc(L.day(c.date) + (rel.length ? ", release: " + rel.map(function (x) { return x.title; }).join(", ") : "") + (steps.length ? ", " + steps.length + " step" + (steps.length === 1 ? "" : "s") : "")) + '">' +
        '<span class="cn">' + c.day + "</span>" +
        rel.map(function (x) { return '<span class="crel' + (x.draft ? " draft" : "") + '">' + esc(x.title) + "</span>"; }).join("") +
        (steps.length ? '<span class="cdots' + (late ? " late" : "") + '">' + steps.slice(0, 4).map(function () { return "<i></i>"; }).join("") + (steps.length > 4 ? "+" : "") + "</span>" : "") + "</button>";
    };
    var selCell = sel ? m.weeks.reduce(function (a, w) { return a.concat(w); }, []).filter(function (c) { return c.date === sel; })[0] : null;
    var dayList = selCell ? '<div class="cal-day"><h4>' + esc(L.day(sel)) + "</h4>" + (selCell.items.length ? '<ul class="cal-items">' + selCell.items.map(function (x) {
        return x.kind === "release" ? '<li class="r"><a href="#songs/' + esc(safe(x.id)) + '"><b>' + esc(x.title) + "</b> comes out" + (x.draft ? " (draft: not sent yet)" : "") + "</a></li>"
          : '<li class="' + (x.late ? "late" : "") + '"><a href="#songs/' + esc(safe(x.id)) + '"><b>' + esc(x.owner) + "</b> · " + esc(x.label) + " · " + esc(x.title) + (x.late ? " · late" : "") + "</a></li>";
      }).join("") + "</ul>" : '<p class="empty2">Nothing due that day.</p>') + "</div>" : '<p class="cal-hint">Tap a day to see what is due.</p>';
    var calHtml = '<section class="tile plan-cal" aria-labelledby="calTitle"><div class="cal-head"><button class="iconbtn" type="button" data-calnav="' + esc(m.prev) + '" aria-label="Previous month">‹</button>' +
      '<h3 id="calTitle">' + esc(m.title) + '</h3><button class="iconbtn" type="button" data-calnav="' + esc(m.next) + '" aria-label="Next month">›</button></div>' +
      '<div class="cal-grid" role="grid"><span class="cw">Mon</span><span class="cw">Tue</span><span class="cw">Wed</span><span class="cw">Thu</span><span class="cw">Fri</span><span class="cw">Sat</span><span class="cw">Sun</span>' +
      m.weeks.map(function (w) { return w.map(cell).join(""); }).join("") + "</div>" +
      '<p class="cal-key"><span class="k rel">Release day</span><span class="k dot">Team steps due</span><span class="k late">Late</span></p>' + dayList + "</section>";
    var timeHtml = '<details class="tile plan-time"' + (ui.rel.fold.timeline ? " open" : "") + ' data-fold="timeline"><summary>How long things take, and the team\'s rule</summary><ul class="tl">' +
      L.PLAN_TIMELINE.map(function (x) { return "<li><b>" + esc(x.what) + "</b><span>" + esc(x.time) + "</span></li>"; }).join("") + "</ul>" +
      '<p class="tl-rule"><b>The team\'s rule:</b> Drop sends a song to RouteNote 4 weeks before its release day (3 weeks at the very least), songs come out on Fridays, and there are 2 weeks between two songs: a week as Out now, then a week as the next one. Atlas pitches the day the song shows in Spotify for Artists.</p></details>';
    /* 23 Nov 2026 (Luke): the six-week list and the pitch tile are off this tab: the calendar shows the
       weeks, and each song's steps show its pitch. (L.sixWeeks / L.pitchBlock stay for the bots' tools.) */
    el.innerHTML = '<div class="plangrid">' + nextHtml + calHtml + "</div>" + timeHtml;
  }
  /* the release page (17 Nov 2026): the whole release in one view. Since 29 Nov 2026 it is the last part of the
     song's own page (songPageHtml): is it ready, the checklist, the ad plan, every field with its state. */
  function releasePageHtml(v, sheet) {
    var song = sheet && (sheet.songs || []).filter(function (x) { return L.titleKey(x.song) === L.titleKey(v.title); })[0];
    var p = L.releasePage(v, board.today, { fields: board.packFields || [], song: song });
    var GROUPS = { deal: "Whose release", files: "Files", stores: "For the stores", lyrics: "Lyrics", pitch: "For the pitch", later: "Filled by the team", notes: "Notes" };
    var cls = { filled: "", missing: "st-missing", "needed later": "st-later", optional: "st-opt", "not needed": "st-none" };
    var groups = {}; p.fields.forEach(function (f) { (groups[f.group] || (groups[f.group] = [])).push(f); });
    var show = function (f) { return f.state === "filled" ? (/^https:\/\//.test(f.value) ? '<a href="' + esc(f.value) + '" target="_blank" rel="noopener">link</a>' : esc(f.value.length > 160 ? f.value.slice(0, 159) + "…" : f.value)) : '<span class="' + cls[f.state] + '">' + esc(f.state) + "</span>"; };
    return '<article class="tile rpage" aria-label="The whole release"><p class="sp-h">The whole release</p>' +
      '<p class="rpready ' + (p.ready ? "ok" : "no") + '">' + esc(p.ready ? "Ready: everything is done" : p.readyText) + "</p>" +
      '<ul class="rpcheck">' + p.checklist.map(function (c) { return '<li class="' + (c.ok ? "ok" : "no") + '"><span class="mk">' + (c.ok ? "✓" : "○") + "</span><span>" + esc(c.text) + "</span></li>"; }).join("") + "</ul>" +
      '<div class="rpsec"><p class="t-lbl">Ad plan</p>' + (p.adPlan ? '<p class="rpplan">' + esc(p.adPlan) + "</p>" : '<p class="rnote">Not written yet. Add your notes under Edit the details (Ad plan).</p>') + "</div>" +
      Object.keys(groups).map(function (g) { return '<div class="rpsec"><p class="t-lbl">' + esc(GROUPS[g] || g) + '</p><dl class="rpfields">' + groups[g].map(function (f) { return "<dt>" + esc(f.label) + "</dt><dd>" + show(f) + "</dd>"; }).join("") + "</dl></div>"; }).join("") +
      "</article>";
  }
  /* ---------- the song's page, #songs/<id> (29 Nov 2026) ----------
     Opened by tapping a card. Top to bottom: Back to Songs · the song (cover, title, its day; "Released <day>" with
     the green dot once it is out; an open case in red; "Not confirmed out yet" with Luke's Mark released) · once out,
     its numbers · the open cases in full (the stages, the issue, Confirm / Ignore / Reply) · every step and the
     buttons (what the open Upcoming card held) · the whole release (ready or not, the checklist, the ad plan, every
     field). A song the desk doesn't have shows what the sheet and our page know. Which song an address means is
     HQLib.songFind: the desk's id, our page's slug, the song's name, or the id of a case about it. */
  var PLACES = { "new": 1, spotify: 1, disputes: 1, coming: 1, out: 1, pipeline: 1 }; /* #songs/<place>, not a song */
  function pageWant() {
    var p = String(location.hash || "").replace(/^#/, "").split("/");
    /* #releases/<id> too: this file hears a new address before the shell has moved it to #songs/<id> */
    if ((p[0] !== "songs" && p[0] !== "releases" && p[0] !== "upcoming") || !p[1]) return "";
    var sub = p[1];
    try { sub = decodeURIComponent(sub); } catch (e) {}
    sub = sub.replace(/[^a-z0-9-]/gi, "");
    return PLACES[sub] ? "" : sub;
  }
  function openSong(id) { if (id) location.hash = "#songs/" + String(id).replace(/[^a-z0-9-]/gi, ""); }
  /* RouteNote tile (owner only). HQ never collects a password, code or consent to terms, and never treats a
     press here as proof of a sign-in or pairing: the Mac reports what it saw (v.access) and this only shows it. */
  var rnPacks={};
  function distPanel(v) {
    if (!v || v.status!=="scheduled" || !(HQ.sample || HQ.me && HQ.me.owner)) return "";
    rnPacks[v.id]={wav:v.pack&&v.pack.wav,artwork:v.pack&&v.pack.artwork,other:v.workspace==="label"||!!(v.pack&&v.pack.kind&&v.pack.kind!=="Self-release")};
    return '<section class="tile rn-box" data-rnid="'+esc(v.id)+'"><h3>RouteNote</h3><p>Verify the master, cover and delivery details on the Mac before creating a draft.</p>' +
      (HQ.sample?'<small>Sample only · No delivery</small>':'<button type="button" class="copybtn" data-rn="load">Check handoff</button>')+'</section>';
  }
  var rnNames={requested:"Waiting for the Mac",checked:"Files checked",authorised:"Draft creation authorised",
    creating:"Creation started · verify before continuing",saved:"Draft reference saved",prepared:"Draft verified",
    cleared:"Submission authorised",submitting:"Submitting · verify the receipt",submitted:"Submission receipt saved",
    blocked:"Check the inputs",reconcile:"Reconcile in RouteNote",revoked:"Request withdrawn",retained:"Draft retained · automatic handling stopped"};
  var rnFieldNames={artist:"Primary artist",label:"Label credit",stores:"Stores",territories:"Territories"};
  var rnSourceNames={language:"Language",explicit:"Explicit lyrics",genre:"Genre",subgenre:"Subgenre",version:"Version",writers:"Writers",
    producers:"Producers",featuring:"Featuring",primary:"Primary artists",copyright:"Copyright"};
  var rnAccessText={
    "human-check":"RouteNote is asking for a human check. Only you can complete it, in Chrome on the Mac. The Mac stops there every time.",
    "sign-in":"RouteNote needs a sign-in in Chrome on the Mac. Open can use Chrome’s saved login. HQ never sees the password.",
    identity:"The Mac could not match the account shown in RouteNote. Sign in to the right distributor account in Chrome on the Mac.",
    forbidden:"RouteNote refused access on the Mac. Do not keep retrying. Check the account in Chrome before asking for another check.",
    catalogue:"The Mac has not checked the RouteNote account and catalogue yet.",
    expired:"The last catalogue check is too old. It needs checking again.",
    invalid:"The access record on the Mac needs review at the Mac. Nothing can be requested from HQ until it is fixed.",
    paired:"The Mac reported that the account and a known release matched."};
  var rnModes={catalogue:"Catalogue checked only. The Mac is not assigned to any release.",
    assisted:"Assisted. You work in Chrome on the Mac. The Mac prepares and checks the files.",
    automatic:"Automatic. The Mac works in Chrome, only after each of your approvals below."};
  var rnAsk={open:"open RouteNote in Chrome on the Mac",verify:"check the visible account and catalogue",enable:"assign the Mac"};
  /* what the Mac reported about RouteNote access, read strictly: anything unclear counts as not ready */
  function rnAccess(v) {
    var a=v&&v.access; if(!a||typeof a!=="object") return null;
    var status=typeof a.status==="string"&&Object.prototype.hasOwnProperty.call(rnAccessText,a.status)?a.status:"unknown";
    var mode=["catalogue","assisted","automatic"].indexOf(a.mode)>=0?a.mode:null;
    var q=a.request, req=null, pending=false;
    if(q!=null){
      if(typeof q==="object"&&Object.prototype.hasOwnProperty.call(rnAsk,q.action)&&["queued","working","done","blocked","expired"].indexOf(q.state)>=0)
        req={action:q.action,state:q.state};
      pending=!req||req.state==="queued"||req.state==="working";
    }
    var revision=Number.isSafeInteger(a.revision)&&a.revision>=0?a.revision:null;
    var j=v.job, js=j&&j.state, held=!!j&&(["creating","saved","submitting","reconcile"].indexOf(js)>=0||["authorised","cleared"].indexOf(js)>=0&&j.expires>Date.now());
    var other=!!(rnPacks[v.id]&&rnPacks[v.id].other)||Array.isArray(v.reasons)&&v.reasons.indexOf("Only a scheduled self-release can enter this queue.")>=0;
    var step=status==="paired"?(mode==="assisted"||mode==="automatic"?4:3):["catalogue","expired"].indexOf(status)>=0?2:["human-check","sign-in","identity","forbidden"].indexOf(status)>=0?1:0;
    return {status:status,mode:mode,req:req,pending:pending,revision:revision,step:step,at:typeof a.at==="number"&&a.at>0?a.at:0,
      held:held,other:other,
      offer:!!v.online&&status!=="unknown"&&status!=="invalid"&&revision!==null&&!pending&&!other,
      ready:status==="paired"&&(mode==="assisted"||mode==="automatic")&&!pending};
  }
  function rnButton(k,t,quiet){return '<button type="button" class="copybtn'+(quiet?" rn-quiet":"")+'" data-rn="'+k+'">'+t+'</button>';}
  function rnTick(attr,t){return '<label class="rn-agree"><input type="checkbox" '+attr+'><span>'+esc(t)+'</span></label>';}
  function rnAccessHtml(v,ax) {
    var names=["Sign in on the Mac","Check the catalogue","Assign the Mac"], h='<div class="rn-access"><p class="rn-h">Access to RouteNote</p>';
    h+='<ol class="rn-steps">'+names.map(function(n,i){
      var k=i+1, cls=ax.step>k?"rn-done":ax.step===k?"rn-now":"";
      return '<li'+(cls?' class="'+cls+'"':"")+'>'+n+(cls==="rn-done"?' <span>· done</span>':cls==="rn-now"?' <span>· next</span>':"")+'</li>';
    }).join("")+'</ol>';
    h+='<p class="rn-dim">The Mac is pinned to one RouteNote account. HQ has no sign-in fields and never asks for a password, a code or consent to terms.</p>';
    h+='<p><strong>'+esc(ax.status==="unknown"?(ax.at?"The Mac’s last RouteNote access report is too old. Waiting for a new one.":"The Mac has not reported its RouteNote access yet."):rnAccessText[ax.status])+'</strong></p>';
    if(ax.status==="paired")h+='<p>'+esc(ax.mode?rnModes[ax.mode]:"The Mac did not say how it is assigned.")+'</p>';
    if(ax.at)h+='<p class="rn-dim">Last reported by the Mac '+esc(new Date(ax.at).toLocaleString())+'</p>';
    if(ax.pending){
      h+='<p role="alert">'+(ax.req?'Asked the Mac to '+esc(rnAsk[ax.req.action])+'. '+(ax.req.state==="working"?"The Mac is working on it.":"It is waiting for the Mac."):"A request to the Mac is open.")+
         ' This is an access request only. It approves no draft and no submission. Nothing else can be asked until it finishes. Press Refresh to see the result. No time is promised.</p>';
    }else if(ax.req){
      h+='<p class="rn-dim">Last request, to '+esc(rnAsk[ax.req.action])+': '+
        (ax.req.state==="done"?"the Mac finished it. The status above is what the Mac found, not this press."
          :ax.req.state==="blocked"?"the Mac could not do it. The status above is what the Mac reported."
          :"it ran out without a result from the Mac. Look at Chrome on the Mac before asking again.")+'</p>';
    }
    if(!v.online){
      h+='<p>The Mac is not connected. These steps wait until it is back.</p>';
    }else if(ax.other){
      h+='<p>Access requests are made from a scheduled self-release, not from this one.</p>';
    }else if(ax.offer){
      if(v.operator==="studio"||v.operator==="occupied")h+='<p>The Mac browser is in use. A request may run out before it is free. Refresh to see.</p>';
      if(ax.step===1||ax.step===2){
        h+='<p><b>Next:</b> open RouteNote on the Mac, then ask for the check once you can see the account.</p>'+
          rnButton("open","Open RouteNote on the Mac")+
          '<p class="rn-dim">Opens the official RouteNote page in Chrome on the Mac. Chrome may fill its saved login for this one account. The password is never read. It stops at any human check and uploads nothing.</p>'+
          rnTick("data-rnverify","RouteNote is signed in on the Mac. I can see the correct distributor account and this artist’s releases in its catalogue.")+
          rnButton("verify","I’ve signed in · ask the Mac to check")+
          '<p class="rn-dim">A separate step. Opening or signing in proves nothing: the Mac compares the visible account and a known release, and the result shows here after a refresh.</p>';
      }else if(ax.step===3&&ax.mode==="catalogue"&&ax.held){
        h+='<p><b>Next:</b> finish or withdraw the open approval or transfer on this release. The Mac cannot be assigned while one is open.</p>'+rnButton("open","Open RouteNote on the Mac",true);
      }else if(ax.step===3&&ax.mode==="catalogue"){
        h+='<p><b>Next:</b> assign the Mac, or leave uploads with the previous uploader.</p>'+
          rnTick("data-rnenable","Assign the Mac to work automatically in Chrome only for releases I explicitly approve here. I have confirmed this is allowed for my account. This does not approve a draft or a submission.")+
          rnButton("enable","Assign the Mac")+rnButton("open","Open RouteNote on the Mac",true);
      }else h+=rnButton("open","Open RouteNote on the Mac",true);
    }
    return h+'</div>';
  }
  function rnLink(u,t){return typeof u==="string"&&/^https:\/\/(drive|docs)\.google\.com\/[^\s"'<>]+$/.test(u)?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+t+'</a>':t;}
  function distContent(v) {
    var j=v.job, st=j&&j.state, prior={}, ax=rnAccess(v), reasons=Array.isArray(v.reasons)?v.reasons:[];
    /* the saved release's own credits first, then what was sent with this request */
    [v.defaults,j&&j.inputs].forEach(function(o){if(o&&typeof o==="object")Object.keys(o).forEach(function(k){if(typeof o[k]==="string"&&o[k])prior[k]=o[k];});});
    /* the server only accepts the primary artists saved on the release */
    var saved=v.source&&v.source.fields&&v.source.fields.primary;
    if(typeof saved==="string"&&saved)prior.artist=saved;
    var sent=j&&j.inputs&&typeof j.inputs==="object"?j.inputs:{}, src=v.source&&typeof v.source==="object"?v.source:null;
    var open=!ax||ax.ready, pk=rnPacks[v.id]||{};
    var h='<h3>RouteNote</h3><p><strong>'+esc(j?rnNames[st]||"Check this request":"Preflight")+'</strong> · '+(v.online?"Mac connected":"Waiting for the Mac")+'</p>';
    var status={catalogue:"Check the signed-in distributor account and catalogue on the Mac.",drive:"Waiting for the media drive.",
      studio:"The browser is reserved for a scheduled Short.",occupied:"The Mac browser is busy.",
      review:"An earlier operation needs a receipt check.",available:"Mac ready for the next check."};
    if(v.online&&status[v.operator]&&!(ax&&v.operator==="catalogue"))h+='<p>'+esc(status[v.operator])+'</p>';
    if(ax)h+=rnAccessHtml(v,ax);
    var button=rnButton;
    function consent(t){return rnTick("data-consent",t);}
    var stage=!j||st==="revoked"||st==="blocked"?1:st==="requested"?1:["checked","authorised","creating","saved"].indexOf(st)>=0?2:["prepared","cleared","submitting"].indexOf(st)>=0?3:st==="submitted"?4:0;
    h+='<p class="rn-h">This release</p>';
    if(stage)h+='<ol class="rn-steps">'+["Check files on the Mac","One draft","One submission"].map(function(n,i){
      var k=i+1, cls=stage>k?"rn-done":stage===k?"rn-now":"";
      return '<li'+(cls?' class="'+cls+'"':"")+'>'+n+(cls==="rn-done"?' <span>· done</span>':"")+'</li>';
    }).join("")+'</ol>';
    h+='<p class="rn-dim">The Mac uses only the two Drive links saved in this release’s Files and details: '+rnLink(pk.wav,"master")+' and '+rnLink(pk.artwork,"artwork")+'. Nothing is picked by name.</p>';
    if(j&&j.ref)h+='<p>Draft reference <b>'+esc(j.ref)+'</b></p>';
    if(j&&j.note)h+='<p>'+esc(j.note)+'</p>';
    if(j&&j.files)h+='<details><summary>Verified files and delivery</summary>'+Object.keys(j.files).map(function(k){
      return '<p>'+esc(k)+' · '+esc((j.files[k].bytes/1000000).toFixed(2))+' MB</p><code>'+esc(j.files[k].sha256)+'</code>';
    }).join("")+Object.keys(sent).map(function(k){return '<p>'+esc(rnFieldNames[k]||k)+' · '+esc(sent[k])+'</p>';}).join("")+'</details>';
    if(src){
      var sf=src.fields&&typeof src.fields==="object"?src.fields:{}, rows=Object.keys(sf).filter(function(k){return typeof sf[k]==="string"&&sf[k];});
      if(src.title||src.day||rows.length)h+='<details><summary>Saved credits on this release</summary>'+
        (src.title?'<p>Title · '+esc(src.title)+'</p>':"")+(src.day?'<p>Release day · '+esc(src.day)+'</p>':"")+
        rows.map(function(k){return '<p>'+esc(rnSourceNames[k]||k)+' · '+esc(sf[k])+'</p>';}).join("")+
        '<p class="rn-dim">Read from the saved release. Change them in Files and details, not here.</p></details>';
    }
    if(reasons.length) h+='<p>Fix these in the release first:</p><ul>'+reasons.map(function(r){return '<li>'+esc(r)+'</li>';}).join("")+'</ul>';
    if(j&&j.stale)h+='<p role="alert">Release details changed. Review the existing request before continuing.</p>';
    if(j&&j.expires&&["requested","authorised","cleared"].indexOf(st)>=0)h+='<p>Window ends '+esc(new Date(j.expires).toLocaleString())+'</p>';
    if(!reasons.length && v.online){
      var wants=!j||st==="revoked"||st==="blocked"?1:!j.stale&&st==="checked"?2:!j.stale&&st==="prepared"?3:0;
      if(wants&&!open){
        h+='<p>'+(ax.pending?"Waiting for the Mac to finish the access request above. ":ax.status==="unknown"?"Waiting for the Mac’s access report. ":"Finish the access steps above first. ")+
          (wants===1?"The file check":wants===2?"Allowing a draft":"Authorising a submission")+' is offered once the Mac is assigned and no access request is open.</p>';
      }else if(wants===1){
        h+='<p>Choose the exact store credits and destinations. Use a stereo 16-bit, 44.1 kHz WAV or FLAC and a 3000 × 3000 RGB JPEG under 25 MB in the shared Tracks folder. The Mac checks both Drive files before any upload.</p>';
        [["artist","Primary artist"],["label","Label credit"],["stores","Stores"],["territories","Territories"]].forEach(function(f){
          h+='<label>'+f[1]+'<input autocomplete="off" type="text" maxlength="300" data-rnfield="'+f[0]+'" value="'+esc(prior[f[0]]||"")+'"></label>';
        });
        h+=button("prepare","Check files on Mac");
      }else if(wants===2){
        h+=consent("I have checked the credits and rights. The previous uploader has stopped for this release. Prepare one free draft only.")+button("draft","Allow one draft");
      }else if(wants===3){
        h+=consent("I reviewed this exact draft, date, stores, territory and rights. I authorise one free submission in the next 30 minutes.")+button("approve","Authorise this submission");
      }
    }
    if(["requested","checked","authorised","cleared"].indexOf(st)>=0)h+=button("revoke",st==="cleared"?"Withdraw approval":"Withdraw request");
    if(j&&j.recovery){
      var r=j.recovery, choices=[];
      if(r.submissionStarted&&j.ref)choices.push(["receipt","I verified the submission receipt for this exact reference."]);
      if(!r.hasReceipt&&!j.stale&&st!=="prepared"&&(!r.submissionStarted||r.expired))
        choices.push(["draft",r.submissionStarted?"I verified the saved draft and confirmed that no submission is pending or complete.":"I verified the exact saved draft and all its details."]);
      if(!r.submissionStarted&&!r.hasReceipt&&j.ref)choices.push(["retain","Keep this draft locked and stop automatic handling for this release."]);
      if(!r.submissionStarted&&!r.hasReceipt&&!j.ref&&r.expired)choices.push(["absent","No draft, transfer or receipt exists. Close this expired attempt."]);
      h+='<details class="rn-recovery"><summary>Check an interrupted handoff</summary>'+
         '<p>Check the RouteNote catalogue, pending transfers and receipts. This only records the result in HQ. A verified draft still needs separate submission approval.</p>';
      if(choices.length){
        h+='<label>Retype the exact reference if one exists<input type="text" autocomplete="off" maxlength="60" data-rnref></label>';
        h+=choices.map(function(c){return '<label class="rn-agree"><input type="radio" name="rn-'+esc(v.id)+'" value="'+c[0]+'" data-outcome><span>'+c[1]+'</span></label>';}).join("");
        h+='<label class="rn-agree"><input type="checkbox" data-checked><span>I confirmed the operator stopped and checked this release in RouteNote.</span></label>'+button("resolve","Record verified result");
      }else h+='<p>Keep this attempt on hold. Check again when its window ends or after reconciling changed release details.</p>';
      h+='</details>';
    }
    return h+button("load","Refresh",true)+'<p role="status"></p>';
  }
  /* text the owner typed and has not sent: kept across a refresh where the same field is still shown.
     Ticks are never kept: every consent is given again on the screen it applies to. */
  function rnTyped(box) {
    var out={any:false,fields:{},ref:null};
    [].forEach.call(box.querySelectorAll("[data-rnfield],[data-rnref]"),function(el){
      if(el.value===el.defaultValue)return;
      out.any=true;
      if(el.dataset.rnfield)out.fields[el.dataset.rnfield]=el.value;else out.ref=el.value;
    });
    return out;
  }
  /* take what is typed now: a field cleared back to its saved value is forgotten too. With no field on
     screen (the "No confirmation" view) the earlier copy is kept. */
  function rnKeep(box,attempt) {
    if(!box.querySelector("[data-rnfield],[data-rnref]"))return;
    var t=rnTyped(box); t.attempt=attempt||"";
    box.typed=t.any?t:null;
  }
  function rnDraw(box,report) {
    box.innerHTML=distContent(report);
    var t=box.typed; if(!t)return;
    /* typed for one attempt never lands in another */
    if(t.attempt!==(report&&report.job&&report.job.attempt||"")){box.typed=null;return;}
    [].forEach.call(box.querySelectorAll("[data-rnfield],[data-rnref]"),function(el){
      var k=el.dataset.rnfield, val=k?t.fields[k]:t.ref;
      if(typeof val==="string")el.value=val;
    });
  }
  document.addEventListener("input",function(e){
    var box=e.target.closest&&e.target.closest("[data-rnid]");
    if(!box||box.busy)return;
    box.warned=false;
    if (e.target.hasAttribute && (e.target.hasAttribute("data-outcome") || e.target.hasAttribute("data-rnref"))) {
      var checked=box.querySelector("[data-checked]");
      if(checked)checked.checked=false;
    }
    var status=box.querySelector('[role="status"]');
    if(status)status.textContent="";
  });
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-rn]");if(!b||b.disabled||!window.HQ||HQ.sample||!HQ.me||!HQ.me.owner)return;
    var box=b.closest("[data-rnid]");if(!box||box.busy)return;
    var action=b.dataset.rn,id=box.dataset.rnid,old=box.report||{},j=old.job||{},msg=box.querySelector('[role="status"]')||{};
    var a={id:id,action:action,revision:j.revision||0,attempt:j.attempt||"",base:old.base,proof:j.proof,ref:j.ref};
    var ax=rnAccess(old), typed=rnTyped(box);
    if(["load","open","verify","enable","prepare","draft","approve","revoke","resolve"].indexOf(action)<0)return;
    if(["open","verify","enable"].indexOf(action)>=0){
      if(!ax||!ax.offer){msg.textContent="Refresh the status first.";return;}
      if(action==="verify"){
        if(ax.step!==1&&ax.step!==2){msg.textContent="Refresh the status first.";return;}
        var seen=box.querySelector("[data-rnverify]");
        if(!seen||!seen.checked){msg.textContent="Tick the box once RouteNote is signed in and you can see the account and its catalogue.";return;}
      }
      if(action==="enable"){
        if(ax.status!=="paired"||ax.mode!=="catalogue"){msg.textContent="Refresh the status first.";return;}
        if(ax.held){msg.textContent="Finish or withdraw the open approval or transfer first.";return;}
        var agreed=box.querySelector("[data-rnenable]");
        if(!agreed||!agreed.checked){msg.textContent="Tick the box to assign the Mac.";return;}
      }
      a={id:id,action:action,base:old.base,attempt:j.attempt||"",revision:j.revision||0,accessRevision:ax.revision};
      if(action==="verify")a.catalogueChecked=true;
      if(action==="enable")a.operatorConfirmed=true;
    }
    if(["prepare","draft","approve"].indexOf(action)>=0&&ax&&!ax.ready){msg.textContent="Finish the RouteNote access steps first.";return;}
    if(action==="load"&&typed.any&&!box.warned){
      box.warned=true;
      msg.textContent="You have typed details that are not sent. Refresh keeps them only where the same field is still shown. Press Refresh again to continue.";
      return;
    }
    if(action==="resolve"){
      var selection=box.querySelector("[data-outcome]:checked"),ref=box.querySelector("[data-rnref]").value.trim();
      if(!selection||!box.querySelector("[data-checked]").checked){msg.textContent="Check the catalogue and choose the verified outcome.";return;}
      if(selection.value==="absent"?ref:(!/^[A-Za-z0-9_-]{4,60}$/.test(ref)||j.ref&&ref!==j.ref)){
        msg.textContent="Check the reference against the selected outcome.";return;
      }
      a.outcome=selection.value;a.ref=ref;a.operatorStopped=true;a.catalogueChecked=true;
      a.noDraft=a.outcome==="absent";a.draftVerified=a.outcome==="draft";
      a.submissionAbsent=a.draftVerified&&!!j.recovery.submissionStarted;
      a.receiptVerified=a.outcome==="receipt";
    }
    if(["draft","approve"].indexOf(action)>=0){
      if(!box.querySelector("[data-consent]").checked){msg.textContent="Confirm the details above first.";return;}
      a.takeover=true;
    }
    if(action==="prepare"){
      a.inputs={};var missing=false;
      [].forEach.call(box.querySelectorAll("[data-rnfield]"),function(el){var value=el.value.trim();if(!value)missing=true;a.inputs[el.dataset.rnfield]=value;});
      if(missing){msg.textContent="Complete all four fields.";return;}
    }
    rnKeep(box,j.attempt);
    box.busy=true;box.warned=false;b.disabled=true;
    /* Lock just the handoff inputs while an answer can replace the tile. */
    [].forEach.call(box.querySelectorAll("input,button"),function(el){el.disabled=true;});
    msg.textContent=action==="load"?"Checking handoff…":"Waiting for confirmation…";
    function failed(){
      rnKeep(box,j.attempt);
      box.busy=false;box.report=null;
      box.innerHTML='<h3>RouteNote</h3><p role="status">No confirmation. Refresh the saved status before taking another action.'+(box.typed?" What you typed is kept on this page and returns if the same field is shown.":"")+'</p><button class="copybtn" data-rn="load" type="button">Refresh handoff</button>';
    }
    var req=action==="load"?HQ.getJSON("/api/staff/distribution?id="+encodeURIComponent(id)):HQ.postJSON("/api/staff/distribution",a);
    req.then(function(r){
      if(r&&r.s===409&&r.j&&typeof r.j.error==="string"){
        failed();
        box.querySelector('[role="status"]').textContent=r.j.error.slice(0,240)+" Refresh the handoff before trying again.";
        return;
      }
      if(!r||r.s!==200||!r.j||!r.j.ok||r.j.id!==id){failed();return;}
      rnKeep(box,j.attempt);
      if(action==="prepare"||action==="resolve")box.typed=null;
      box.report=r.j;box.busy=false;rnDraw(box,r.j);
    }).catch(failed);
  });
  function songPageHtml(it) {
    var v = it.release, sheet = HQ.sheet(), today = (board && board.today) || (sheet && sheet.today) || "";
    var isOut = it.state === "out", w = v && v.status === "scheduled" && board ? relView(v) : null;
    var d = isOut ? HQ.outDay(it) : "", conf = it.out || null, rw = d ? L.releaseWords(d, today) : null;
    /* once it is out the Released line says its day (and how long ago), so the line under the title is not said twice */
    var when = isOut ? "" : w ? w.when : v && v.status === "draft" ? L.releaseWhen(v.date, today, true) : v && v.status === "cancelled" ? "Cancelled" : it.date ? L.day(it.date) : it.state === "case" ? "" : "No release day yet";
    var cover = w ? w.cover : (HQ.songCover(it) || '<span class="rc-cover none" aria-hidden="true"></span>').replace('class="cover', 'class="rc-cover cover');
    var h = '<a class="sp-back" href="#songs">Songs</a>';
    h += '<article class="tile sp-top' + (w && w.tone ? " tone-" + w.tone : "") + (w && w.dayOut ? " relcard rc-today-out" : "") + '" aria-labelledby="rpTitle"><div class="sp-head">' + cover +
      '<div><h3 id="rpTitle">' + esc(it.title) + "</h3>" + (when ? '<p class="rwhen">' + esc(when) + "</p>" : "") + "</div></div>" +
      (isOut ? '<p class="sc-rel"><i class="sc-dot" aria-hidden="true"></i><span>Released' + (d ? " " + esc(rw && rw.out ? rw.line : L.day(d)) : "") + (conf && conf.by ? " · confirmed by " + esc(conf.by === "Luke" ? "you" : conf.by) : "") + "</span>" +
        (conf && isLink(conf.link) ? outLink(conf.link, "Open in Spotify", "rl") : "") + "</p>" : "") +
      HQ.issueLines(it, !!(it.unconfirmed && v && board)) +
      (it.unconfirmed && v && board ? markHtml(v) : "") +
      (w ? w.rest : "") + (v ? "" : HQ.dealLine(it)) + "</article>";
    /* once it is out: its numbers on top */
    if (isOut || (!v && (it.song || it.page))) {
      var n = HQ.songNumbers(it);
      h += '<section class="tile sp-nums" aria-label="Numbers"><p class="sp-h">Numbers</p>' + n.big + n.more + "</section>";
    }
    var full = L.songCasesHtml(it.cases, { today: today, releases: (board && board.releases) || [] });
    h += full || (it.state === "case" ? '<p class="empty2">That case is closed.</p>' : "");
    if (v && board) {
      if (w) h += distPanel(v) + '<section class="tile relcard rc open" aria-label="Steps and details"><p class="sp-h">Steps and details</p>' + w.body + "</section>" + releasePageHtml(v, sheet);
      else if (v.status === "draft") h += pipeCard(v, true) + releasePageHtml(v, sheet);
    } else if (it.row) h += HQ.sheetReleaseCard(it.row, { item: it, page: true });
    return h;
  }
  var pageHtml = null, pageShown = "", checkingOwner = false, handoffKey = "";
  /* Only unrelated redraws may reuse the loaded handoff. A different owner,
     release revision, or sample view starts again at the handoff check. */
  function handoffIdentity(it) {
    var v = it && it.release, me = HQ.me;
    if (!v || !board || v.status !== "scheduled" || HQ.sample || !me || !me.owner) return "";
    return JSON.stringify([me.name, me.role, it.id, v]);
  }
  function replaceSong(box, html, key) {
    var tile = key && key === handoffKey && box.querySelector("[data-rnid]");
    var act = document.activeElement;
    var keep = act && box.contains(act) && (act.id || (tile && tile.contains(act))) ?
      { id: act.id, a: act.selectionStart, b: act.selectionEnd } : null;
    box.innerHTML = html; pageHtml = html; handoffKey = key;
    var slot = tile && box.querySelector("[data-rnid]");
    if (slot && slot.dataset.rnid === tile.dataset.rnid) {
      /* Text and in-flight requests stay attached. Consent never carries over. */
      [].forEach.call(tile.querySelectorAll('input[type="checkbox"]'), function (c) { c.checked = false; });
      slot.replaceWith(tile);
    }
    if (!keep) return;
    var el = keep.id ? document.getElementById(keep.id) : act;
    if (!el || !box.contains(el)) return;
    el.focus({ preventScroll: true });
    try { if (keep.a != null) el.setSelectionRange(keep.a, keep.b); } catch (e) {}
  }
  document.addEventListener("hq:me",function(){if(pageShown)drawPage();});
  document.addEventListener("hq:login", function () {
    /* Keep a pre-login request for a blank form, never its previous contents. */
    var requested = !!ui.pendingNew && !ui.form;
    clear();
    ui.pendingNew = requested;
  });
  /* draws the song's page, or the lists when the address names no song. Called with every redraw; the page is only
     written again when it changed, so a refresh never restarts its entrance or takes the caret out of a field. */
  function drawPage() {
    var box = $("relPage"), home = $("songsHome");
    if (!box || !home) return;
    var want = pageWant(), it = want && HQ.songs ? L.songFind(HQ.songs(), want, board && board.disputes) : null;
    if(it && !HQ.sample && !HQ.me && HQ.loadMe && !checkingOwner && $("login").hidden) {
      checkingOwner=true;
      HQ.loadMe().finally(function(){checkingOwner=false;});
    }
    var html = it ? songPageHtml(it) : "";
    pageShown = it ? it.id : "";
    box.hidden = !it; home.hidden = !!it;
    var view = $("songs"); if (view && view.classList) view.classList.toggle("on-page", !!it); /* the page has the tab to itself */
    var key = handoffIdentity(it);
    if (key !== handoffKey) pageHtml = null;
    if (html === pageHtml) return;
    replaceSong(box, html, key);
  }
  /* the address changed: a card was tapped (the page), or Back (the lists, at the card he came from). This runs
     before the shell's own listener, which then scrolls the tab to the top. */
  window.addEventListener("hashchange", function () {
    var was = pageShown;
    drawPage();
    if (was && !pageShown && /^#songs\/?$/.test(location.hash || "")) setTimeout(function () { var el = $("song-" + safe(was)); if (el && el.getClientRects().length) el.scrollIntoView({ block: "center" }); }, 0);
  });
  /* -> true when the desk drew the tab (js/hq.js draws the sheet's list when it didn't) */
  function drawReleases() {
    if (!board || !Array.isArray(board.releases)) return false;
    var sheet = HQ.sheet(), sec = HQ.songs ? HQ.songs() : L.songsSections(board, sheet, HQ.overview ? HQ.overview() : null);
    relById = {}; board.releases.forEach(function (v) { relById[v.id] = v; });
    $("relSample").hidden = !HQ.sample;
    var desk = sec.coming.filter(function (it) { return it.kind === "desk"; }), loose = sec.coming.filter(function (it) { return it.kind !== "desk"; });
    $("relPipe").innerHTML = sec.pipeline.length ? sec.pipeline.map(function (it) { return pipeCard(it.release); }).join("") : '<p class="empty2">Nothing is being prepared right now. Start one with New song.</p>';
    /* Coming up: sent to the team, soonest first; a song whose day has come stays here until a bot (or Luke) confirms it is out */
    $("relDesk").innerHTML = desk.map(relCard).join("");
    if (sheet && HQ.releasesBroken()) $("relList").innerHTML = '<p class="empty">See the note above.</p>';
    else $("relList").innerHTML = loose.map(HQ.comingCard).join("") ||
      (desk.length ? "" : (board.releases || []).some(function (r) { return r && r.status === "scheduled"; }) ? '<p class="empty2">Nothing is coming up right now.</p>'
        : '<p class="empty2">Nothing has been sent to the team yet. A song moves here from “In the pipeline” when you send it.</p>');
    $("relOut").innerHTML = sec.cancelled.length ? '<details class="relfold" data-fold="cancelled"' + (ui.rel.fold.cancelled ? " open" : "") + "><summary>Cancelled (" + sec.cancelled.length + ")</summary>" + sec.cancelled.map(function (it) {
        return '<p class="rcanc"><b>' + esc(it.title) + "</b> · " + esc(it.release.date ? L.day(it.release.date) : "no release day") + "</p>"; }).join("") + "</details>" : "";
    drawSpotify();
    drawPlan();
    drawNow();
    drawPage();
    return true;
  }

  /* ---------- In Spotify for Artists (v2, 11 Nov 2026) ----------
     What Atlas last saw there as upcoming (board.sightings). A song in the pipeline is listed quietly; a
     song that didn't go through it is a QUESTION for Luke, on the page (not a message), with the four
     answers. "With a label" asks the label's name in place; every answer is confirmed in place first.
     The only write: POST /api/staff/sighting (Luke only; off in the sample). */
  function spotQ(x, choices) {
    var S = ui.spot, id = safe(x.key), q = L.sightQuestion(x), mine = S.k === x.key && S.answer, busy = S.busy === x.key;
    var body;
    if (mine) {
      var dis = HQ.sample || busy ? " disabled" : "", self = S.answer === "self" || S.answer === "label";
      body = '<div class="confirm" role="group" aria-label="Confirm your answer">' +
        (S.answer === "label" ? '<label class="flbl" for="spl-' + esc(id) + '">The label\'s name</label><input class="fld" id="spl-' + esc(id) + '" data-splabel="' + esc(x.key) + '" maxlength="120" autocomplete="off" value="' + esc(S.label) + '"' + (busy ? " disabled" : "") + ">" : "") +
        '<p id="spc-' + esc(id) + '">' + esc(L.sightConfirm(x, S.answer, S.label.trim())) + "</p>" +
        '<div class="conn-acts"><button class="sendbtn" type="button" data-sp="yes" data-k="' + esc(x.key) + '"' + dis + ">" + (busy ? "Sending…" : self ? "Yes, start the draft" : S.answer === "it" ? "Yes, it is that song" : "Yes, tell Nova") + "</button>" +
        '<button class="copybtn" type="button" data-sp="no" data-k="' + esc(x.key) + '"' + (busy ? " disabled" : "") + ">Cancel</button></div></div>";
    } else body = '<div class="mopts spopts">' +
      /* a song in the pipeline under another title (review, 11 Nov 2026): a fifth answer, first */
      (x.near ? '<button class="copybtn" type="button" data-sp="pick" data-k="' + esc(x.key) + '" data-a="it"' + (HQ.sample ? " disabled" : "") + ">" + esc("It is " + x.near.title) + "</button>" : "") +
      choices.map(function (c) {
      return '<button class="copybtn" type="button" data-sp="pick" data-k="' + esc(x.key) + '" data-a="' + esc(c.answer) + '"' + (HQ.sample ? " disabled" : "") + ">" + esc(c.text) + "</button>"; }).join("") + "</div>";
    return '<div class="spq" id="spq-' + esc(id) + '"><p class="spt"><b>' + esc(q.title) + "</b>" + esc(q.rest) + "</p>" + (x.shownAs ? '<p class="sps">Shown there as: ' + esc(x.shownAs) + "</p>" : "") +
      body + '<p class="ferr" role="alert">' + esc(S.err[x.key] || "") + "</p></div>";
  }
  function spotRow(x) {
    var r = L.sightRow(x), d = ui.spot.done[x.key], fresh = d && Date.now() - d.at < KEEP_MS;
    return '<li class="' + (x.state === "answered" ? "q" : "") + '"><span class="spr"><b>' + esc(r.title) + "</b> · " + esc(r.when) + "</span>" +
      '<span class="spw">' + (x.state === "pipeline" && r.id && relById[r.id] ? '<button class="linkbtn" type="button" data-sp="go" data-id="' + esc(r.id) + '">' + esc(r.text) + "</button>" : esc(r.text)) + "</span>" +
      (r.shown ? '<span class="sps">Shown there as: ' + esc(r.shown) + "</span>" : "") +
      /* the message to Nova never went (review, 11 Nov 2026): the same answer, sent again */
      (r.retry ? '<div class="conn-acts"><button class="copybtn" type="button" data-sp="resend" data-k="' + esc(x.key) + '"' + (HQ.sample || ui.spot.busy === x.key ? " disabled" : "") + ">" + (ui.spot.busy === x.key ? "Sending…" : "Send it to Nova again") + "</button></div>" +
        '<p class="ferr" role="alert">' + esc(ui.spot.err[x.key] || "") + "</p>" : "") +
      (fresh ? (d.fail ? '<p class="ferr" role="alert">' + esc(d.line) + "</p>" : '<p class="landed tsent" role="status"><span>' + esc(d.line) + "</span></p>") : "") + "</li>";
  }
  /* 23 Nov 2026 (Luke: "remove … in spotify for artists, that's clearly handled in the drop down of steps"):
     a song in the pipeline shows there through its own steps, so this part shows ONLY a song that did not go
     through Upcoming (his question), one whose message to Nova has to go again, or an answer just given. */
  function drawSpotify() {
    var el = $("relSpot"), wrap = $("relSpotWrap"), sv = board && board.sightings, items = (sv && sv.items) || [];
    var fresh = function (x) { var d = ui.spot.done[x.key]; return !!(d && Date.now() - d.at < KEEP_MS); };
    var ask = items.filter(function (x) { return x.state === "unknown"; });
    var rest = items.filter(function (x) { return x.state === "retry"; }).concat(items.filter(function (x) { return x.state !== "unknown" && x.state !== "retry" && fresh(x); }));
    var choices = sv && sv.choices && sv.choices.length ? sv.choices : [];
    if (wrap) wrap.hidden = !(ask.length || rest.length);
    el.innerHTML = ask.length || rest.length ? '<div class="tile spotcard">' +
      (ask.length ? '<div class="spasks">' + ask.map(function (x) { return spotQ(x, choices); }).join("") + "</div>" : "") +
      (rest.length ? '<ul class="splist">' + rest.map(spotRow).join("") + "</ul>" : "") + "</div>" : "";
  }
  $("relSpot").addEventListener("input", function (ev) {
    var k = ev.target.getAttribute && ev.target.getAttribute("data-splabel"), S = ui.spot;
    if (!k || S.k !== k) return;
    S.label = ev.target.value;
    if (S.err[k]) { delete S.err[k]; var fe = $("spq-" + safe(k)).querySelector(".ferr"); if (fe) fe.textContent = ""; }
    var x = ((board && board.sightings && board.sightings.items) || []).filter(function (i) { return i.key === k; })[0], p = $("spc-" + safe(k));
    if (x && p) p.textContent = L.sightConfirm(x, S.answer, S.label.trim());
  });
  $("relSpot").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-sp]");
    if (!b || !board || !board.sightings) return;
    var act = b.getAttribute("data-sp"), k = b.getAttribute("data-k") || "", S = ui.spot, sk = safe(k);
    if (act === "go") { openSong(b.getAttribute("data-id")); return; }
    var x = (board.sightings.items || []).filter(function (i) { return i.key === k; })[0];
    if (!x || S.busy) return;
    var focus = function (sel) { var el = $("relSpot").querySelector(sel); if (el) el.focus(); };
    if (act === "pick") {
      if (HQ.sample) return;
      S.k = k; S.answer = b.getAttribute("data-a"); S.label = ""; delete S.err[k]; drawSpotify();
      focus(S.answer === "label" ? "#spl-" + sk : '[data-sp="no"][data-k]');
      return;
    }
    if (act === "no") { S.k = ""; S.answer = ""; S.label = ""; drawSpotify(); focus("#spq-" + sk + " [data-sp=pick]"); return; }
    var answer, label;
    if (act === "resend") {
      /* the same answer again: the desk sends the message it could not send before */
      if (HQ.sample || x.state !== "retry" || !x.answer) return;
      answer = x.answer.answer; label = x.answer.label || "";
    } else {
      if (act !== "yes" || S.k !== k || HQ.sample) return;
      answer = S.answer; label = S.label.trim();
    }
    if (answer === "label" && label.length < 2) { S.err[k] = "Write the label's name first."; drawSpotify(); focus("#spl-" + sk); return; }
    if (answer === "it" && !x.near) return;
    S.busy = k; drawSpotify();
    write("sighting", { key: k, answer: answer, label: answer === "label" ? label : "", id: answer === "it" ? x.near.id : "" }).then(function (r) {
      if (!r) return;
      S.busy = "";
      if (!r.ok) { S.err[k] = r.error; drawSpotify(); return; }
      delete S.err[k];
      if (r.j.sightings) board.sightings = r.j.sightings;
      if (r.j.release) putRelease(r.j.release);
      /* fail: the answer is kept but the message to Nova didn't go: said in red, never with a tick */
      S.done[k] = { at: Date.now(), line: L.sightDone(x.title, answer, !!r.j.told, Date.now()), fail: (answer === "notmine" || answer === "mistake") && !r.j.told };
      S.k = ""; S.answer = ""; S.label = "";
      draw();
      reload();
    });
  });
  function jumpTo(id) {
    var el = $("song-" + safe(id));
    if (!el || !el.getClientRects().length) return; /* its page is open: the card is not on screen */
    el.scrollIntoView({ block: "start" });
    el.classList.add("pulse"); setTimeout(function () { el.classList.remove("pulse"); }, 1600);
  }
  function relDone(r, id, after) { /* one release write came back */
    ui.rel.busy = "";
    if (!r.ok) { ui.rel.err[id] = r.error; drawReleases(); return; }
    delete ui.rel.err[id];
    if (r.j && r.j.release) putRelease(r.j.release);
    if (after) after(r.j || {});
    drawReleases(); HQ.boardChanged();
    reload();
  }
  /* Needs you: each item opens its card (unfolded), the message, or Spotify for Artists */
  $("relNow").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-now]");
    if (!b) return;
    var go = b.getAttribute("data-now"), id = b.getAttribute("data-id");
    if (go === "message") { location.hash = "#messages/" + (b.getAttribute("data-msg") || ""); return; }
    if (go === "spotify") { var sp = $("songs-spotify"); if (sp) sp.scrollIntoView({ block: "start" }); return; }
    openSong(id);
  });
  $("songs").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-rel]");
    if (!b || !board) return;
    var act = b.getAttribute("data-rel"), id = b.getAttribute("data-id") || "", v = relById[id];
    /* an asset chip that is ○: Edit the details, at that field */
    if (act === "edit") ui.rel.focusField = "";
    if (act === "asset") { ui.rel.focusField = b.getAttribute("data-field") || ""; act = "edit"; }
    var focusSel = function (sel) { var el = $("songs").querySelector(sel); if (el) el.focus(); };
    var sid = id.replace(/[^a-z0-9]/gi, "");
    if (act === "edit") {
      /* the form needs the whole release (the lyrics too), or saving it would look like clearing them */
      if (relById[id] && !fullOf(relById[id])) { openWhenReady(id, b, function () { openForm(id); }); return; }
      openForm(id); return;
    }
    if (!v || ui.rel.busy) return;
    if (act === "no") { ui.rel.ask = null; delete ui.rel.err["out:" + id]; drawReleases(); focusSel('[data-rel="date"][data-id="' + sid + '"], [data-rel="cancel"][data-id="' + sid + '"], [data-rel="released"][data-id="' + sid + '"]'); return; }
    if (HQ.sample) return;
    /* 29 Nov 2026 (Songs): Luke confirms a song is out himself, with its Spotify link (the bots use mark_released) */
    if (act === "released") {
      var known = v.pack && L.spotifyTrackOk(v.pack.spotifyTrack) ? String(v.pack.spotifyTrack) : "";
      ui.rel.ask = { id: id, kind: "released", link: known }; delete ui.rel.err["out:" + id]; drawReleases(); focusSel("#rl-" + sid); return;
    }
    if (act === "released-yes" && ui.rel.ask && ui.rel.ask.id === id && ui.rel.ask.kind === "released") {
      var mk = L.markReleasedBody(id, ui.rel.ask.link);
      if (!mk.ok) { ui.rel.err["out:" + id] = mk.error; drawReleases(); focusSel("#rl-" + sid); return; }
      delete ui.rel.err["out:" + id];
      ui.rel.busy = "ask:" + id; drawReleases();
      write(MARK_RELEASED, mk.body).then(function (r) {
        if (!r) return;
        if (!r.ok) { ui.rel.busy = ""; ui.rel.err["out:" + id] = r.error; drawReleases(); return; }
        relDone(r, id, function () { ui.rel.ask = null; ui.rel.note[id] = "Marked released at " + hhmm(Date.now()) + "."; });
      });
      return;
    }
    if (act === "date") { ui.rel.ask = { id: id, kind: "date", date: "" }; delete ui.rel.err[id]; drawReleases(); focusSel('[data-reldate="' + sid + '"]'); return; }
    if (act === "cancel") { ui.rel.ask = { id: id, kind: "cancel" }; delete ui.rel.err[id]; drawReleases(); focusSel('[data-rel="no"][data-id="' + sid + '"]'); return; }
    if (act === "date-yes" && ui.rel.ask && ui.rel.ask.id === id && ui.rel.ask.date) {
      var to = ui.rel.ask.date, from = v.date;
      ui.rel.busy = "ask:" + id; drawReleases();
      write("release/date", { id: id, date: to }).then(function (r) {
        if (!r) return;
        relDone(r, id, function (j) { ui.rel.ask = null; ui.rel.note[id] = "Moved from " + L.day(from) + " to " + L.day(to) + " at " + hhmm(Date.now()) + ". Every step that isn't done has a new date." + (j.told ? " The team was told." : ""); });
      });
    }
    /* batch 3: approve / take back (Luke only: POST release/approve), and the answer to "ready to resubmit?" */
    if (act === "approve" || act === "unapprove") { ui.rel.ask = { id: id, kind: act, what: b.getAttribute("data-what") === "pitch" ? "pitch" : "lyrics" }; delete ui.rel.err[id]; drawReleases(); focusSel('[data-rel="' + act + '-yes"][data-id="' + sid + '"]'); return; }
    if ((act === "approve-yes" || act === "unapprove-yes") && ui.rel.ask && ui.rel.ask.id === id) {
      var what = ui.rel.ask.what, back = act === "unapprove-yes";
      ui.rel.busy = "ask:" + id; drawReleases();
      write("release/approve", { id: id, what: what, withdraw: back }).then(function (r) {
        if (!r) return;
        relDone(r, id, function () { ui.rel.ask = null; ui.rel.note[id] = (back ? "Approval taken back" : "Final lyrics approved") + " at " + hhmm(Date.now()) + "."; });
      });
      return;
    }
    if (act === "resubmit") { ui.rel.ask = { id: id, kind: "resubmit", i: Number(b.getAttribute("data-i")) }; delete ui.rel.err[id]; drawReleases(); focusSel('[data-rel="resubmit-yes"][data-id="' + sid + '"]'); return; }
    if (act === "resubmit-yes" && ui.rel.ask && ui.rel.ask.id === id) {
      var m = L.resubmitAsk(board, id), pick = m && (m.options || [])[ui.rel.ask.i];
      if (!m || pick == null) return;
      ui.rel.busy = "ask:" + id; drawReleases();
      write("message", { to: m.from, text: String(pick), needs: "none", re: m.id, note: String(pick).slice(0, 240) }).then(function (r) {
        if (!r) return;
        relDone(r, id, function () { ui.rel.ask = null; m.resolved = { by: "Luke", at: new Date().toISOString(), note: pick }; ui.rel.note[id] = "Sent to " + m.from + " at " + hhmm(Date.now()) + ": " + pick + "."; });
      });
      return;
    }
    if (act === "cancel-yes" && ui.rel.ask && ui.rel.ask.id === id) {
      ui.rel.busy = "ask:" + id; drawReleases();
      write("release/cancel", { id: id }).then(function (r) {
        if (!r) return;
        relDone(r, id, function (j) {
          ui.rel.ask = null; $("relMsg").textContent = v.title + " is cancelled." + (j.told ? " The team was told to stop working on it." : "");
          if (pageShown) location.hash = "#songs"; /* its page was open: back to the lists, where it is now under Cancelled */
        });
      });
    }
    if (act === "step") {
      var key = b.getAttribute("data-step"), want = b.getAttribute("data-to") === "todo" ? "todo" : "done";
      var st = (v.steps || []).filter(function (x) { return x.key === key; })[0];
      if (!st) return;
      ui.rel.busy = "step:" + id + ":" + key; drawReleases();
      /* the bot's own note stays with its step; a "blocked" note doesn't outlive the block */
      write("release/step", { id: id, step: key, status: want, note: st.status === "blocked" ? "" : st.note || "", link: "" }).then(function (r) {
        if (r) relDone(r, id);
      });
    }
  });
  $("songs").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-calnav],[data-cal],[data-plan]");
    if (!b || !board) return;
    var nav = b.getAttribute("data-calnav"), d = b.getAttribute("data-cal"), plan = b.getAttribute("data-plan"), date = b.getAttribute("data-date") || "";
    if (nav) { ui.cal.ym = nav; ui.cal.sel = ""; drawPlan(); var again = $("relPlan").querySelector('[data-calnav="' + nav.replace(/[^0-9-]/g, "") + '"]') || $("calTitle"); if (again && again.focus) again.focus(); return; }
    if (d) { ui.cal.sel = ui.cal.sel === d ? "" : d; drawPlan(); var c = $("relPlan").querySelector('[data-cal="' + d.replace(/[^0-9-]/g, "") + '"]'); if (c) c.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    if (ui.form && ui.form.busy) return;
    if (plan === "new") {
      /* a new song on that day; a new form already open keeps what was typed and takes the day */
      if (ui.form && !ui.form.id) { ui.form.date = date; releaseEdited(ui.form); drawForm(); keepForm(); $("relForm").scrollIntoView({ block: "start" }); return; }
      openForm("", { date: date }); return;
    }
    if (plan === "use") {
      var id = b.getAttribute("data-id");
      var go = function () { openForm(id); if (ui.form && ui.form.id === id && ui.form.status !== "scheduled" && !ui.form.busy) { ui.form.date = date; releaseEdited(ui.form); drawForm(); keepForm(); } };
      if (relById[id] && fullOf(relById[id])) go(); else openWhenReady(id, b, go);
    }
  });
  $("songs").addEventListener("change", function (ev) {
    var id = ev.target.getAttribute && ev.target.getAttribute("data-reldate");
    if (!id || !ui.rel.ask || ui.rel.ask.id !== id) return;
    ui.rel.ask.date = ev.target.value; drawReleases();
  });
  /* the Spotify link being typed for Mark released is kept, so a redraw never loses it */
  $("songs").addEventListener("input", function (ev) {
    var id = ev.target.getAttribute && ev.target.getAttribute("data-rellink");
    if (!id || !ui.rel.ask || ui.rel.ask.id !== id || ui.rel.ask.kind !== "released") return;
    ui.rel.ask.link = ev.target.value;
  });
  /* remember which disclosures are open (toggle doesn't bubble: listen on the way down) */
  $("songs").addEventListener("toggle", function (ev) {
    var t = ev.target, id = t.getAttribute && t.getAttribute("data-relopen"), fold = t.getAttribute && t.getAttribute("data-fold"), fg = t.getAttribute && t.getAttribute("data-fg");
    if (id) { ui.rel.open[id] = t.open; if (t.open && relById[id] && !fullOf(relById[id])) { delete ui.rel.err[id]; loadFull(id); } }
    if (fold) ui.rel.fold[fold] = t.open;
    if (fg && ui.form) ui.form.open[fg] = t.open;
  }, true);

  /* ---------- the form: start a release, finish a draft, or change one that went out ---------- */
  function keepForm() { if (HQ.sample || !ui.form) return; try { localStorage.setItem(L.formKey(ui.form.id), JSON.stringify({ id: ui.form.id, title: ui.form.title, date: ui.form.date, vals: ui.form.vals, at: Date.now() })); } catch (e) {} }
  function forgetForm(id) { try { localStorage.removeItem(L.formKey(id)); } catch (e) {} }
  /* preset (v2, Songs' "Add its details"): { title, date } for a new one, filled in already */
  function openForm(id, preset) {
    cancelOpening();
    if (ui.form && (ui.form.busy || (id && ui.form.id === id))) {
      $("relForm").scrollIntoView({ block: "start" });
      if (ui.form.busy) return;
      var existing = ui.rel.focusField; ui.rel.focusField = "";
      var row = existing && $("relForm").querySelector('[data-ff="' + existing.replace(/[^a-z0-9]/gi, "") + '"]');
      var group = row && row.closest("details"); if (group) group.open = true;
      var field = row && row.querySelector("input,textarea,select");
      if (field) field.focus();
      return;
    }
    if (!relFields().length || (id && !board)) { $("relMsg").textContent = id || bothFailed() ? NEEDS_DESK : "Loading the team…"; return; }
    var v = id ? fullOf(relById[id]) : null, vals = {};
    if (id && !v) { $("relMsg").textContent = "Couldn't open that release's details. Try again."; return; }
    relFields().forEach(function (f) { vals[f.key] = v && v.pack && v.pack[f.key] != null ? String(v.pack[f.key]) : ""; });
    var F = ui.form = { id: v ? v.id : "", status: v ? v.status : "draft", title: v ? v.title : "", date: (v && v.date) || "", orig: { title: v ? v.title : "", date: (v && v.date) || "", vals: JSON.parse(JSON.stringify(vals)) },
      vals: vals, later: false, open: {}, miss: [], err: "", ok: "", busy: "", ask: false, anyway: null };
    if (!v && preset) { F.title = String(preset.title || ""); F.date = /^\d{4}-\d{2}-\d{2}$/.test(preset.date || "") ? preset.date : ""; }
    /* what Luke typed last time and didn't save comes back (this device only; for another song's
       "Add its details" it stays where it is) */
    var kept = null;
    if (!HQ.sample) try { kept = JSON.parse(localStorage.getItem(L.formKey(F.id)) || "null"); } catch (e) {}
    if (kept && preset && !v && L.titleKey(kept.title) !== L.titleKey(F.title)) kept = null;
    if (kept && kept.id === F.id && kept.vals) {
      F.title = kept.title || F.title; if (F.status !== "scheduled") F.date = kept.date || ""; Object.keys(kept.vals).forEach(function (k) { if (k in F.vals) F.vals[k] = String(kept.vals[k] || ""); });
      F.ok = "What you typed last time is back. It isn't saved until you press Save or Send.";
    }
    $("relMsg").textContent = "";
    drawForm();
    $("relForm").inert = false; $("relForm").hidden = false; $("relNew").setAttribute("aria-expanded", "true");
    $("relForm").scrollIntoView({ block: "start" });
    var t = $("rf-title"), want = ui.rel.focusField; ui.rel.focusField = "";
    /* from an asset chip: straight to that field (its section opened) */
    var at = want ? $("relForm").querySelector('[data-ff="' + want.replace(/[^a-z0-9]/gi, "") + '"]') : null;
    if (at) { var fd = at.closest("details"); if (fd) fd.open = true; var inp = at.querySelector("input,textarea,select"); at.scrollIntoView({ block: "center" }); if (inp) inp.focus({ preventScroll: true }); return; }
    if (t) t.focus({ preventScroll: true });
  }
  function closeForm(keep) {
    if (!keep && ui.form) forgetForm(ui.form.id);
    ui.form = null;
    $("relForm").hidden = true; $("relForm").innerHTML = ""; $("relNew").setAttribute("aria-expanded", "false");
  }
  /* the release day has passed: a song already out, recorded for whose song it is (v2) */
  var outNow = function (F) { return F.status !== "scheduled" && /^\d{4}-\d{2}-\d{2}$/.test(F.date || "") && F.date < formBase().today; };
  /* "needed to send" follows the desk's rule: the label and the split only "With a label" (v2) */
  var NEED = function (f) { return L.needWord(f, ui.form.vals, formBase().releaseSteps, outNow(ui.form)); };
  function fieldHtml(f) {
    var F = ui.form, id = "rf-" + safe(f.key), val = F.vals[f.key] || "", need = NEED(f), hint = f.hint ? '<p class="fhint" id="' + id + '-h">' + esc(f.hint) + "</p>" : "";
    if (!L.fieldShown(f, F.vals)) return "";
    var desc = f.hint ? ' aria-describedby="' + id + '-h"' : "", miss = F.miss.indexOf(f.key) >= 0 ? " miss" : "";
    if (f.group === "later" && !F.later) /* the team fills these: read-only until Luke asks to change them */
      return '<div class="ff" data-ff="' + esc(f.key) + '"><p class="flbl">' + esc(f.label) + '</p><p class="ro-v' + (val ? "" : " none") + '">' + (val ? (f.kind === "link" ? outLink(val, val) : esc(val)) : esc(L.fillWho(f))) + "</p></div>";
    var lbl = esc(f.label) + (need ? ' <span class="req">' + esc(need) + "</span>" : "");
    if (f.kind === "choice")
      return '<fieldset class="ff' + miss + '" data-ff="' + esc(f.key) + '"><legend class="flbl">' + lbl + "</legend>" + hint + '<div class="chooser">' + (f.choices || []).map(function (c) {
        return '<label><input type="radio" name="' + id + '" value="' + esc(c) + '" data-rf="' + esc(f.key) + '"' + (val === c ? " checked" : "") + desc + "><span>" + esc(c) + "</span></label>"; }).join("") + "</div></fieldset>";
    var common = ' class="fld' + (f.key === "lyrics" ? " lyrics" : "") + '" id="' + id + '" data-rf="' + esc(f.key) + '" maxlength="' + (f.max || 200) + '"' + desc;
    /* 26 Nov 2026 (Luke's review): genre, second genre and language are picked, not typed, so a typo can't get a
       song rejected by the stores. What he used before is on top; "Other…" takes anything else. */
    var pl = f.kind === "line" ? L.pickList(f.key, board ? board.releases : []) : null;
    if (pl) {
      var all = pl.used.concat(pl.rest).map(function (x) { return x.toLowerCase(); });
      var other = !!(F.other && F.other[f.key]) || (!!val && all.indexOf(val.toLowerCase()) < 0);
      var opt = function (x) { return '<option value="' + esc(x) + '"' + (!other && val.toLowerCase() === x.toLowerCase() ? " selected" : "") + ">" + esc(x) + "</option>"; };
      var sel = '<select class="fld" id="' + id + '" data-rf="' + esc(f.key) + '" data-pick="' + esc(f.key) + '"' + desc + '><option value="">Choose…</option>' +
        (pl.used.length ? '<optgroup label="Used before">' + pl.used.map(opt).join("") + '</optgroup><optgroup label="All">' + pl.rest.map(opt).join("") + "</optgroup>" : pl.rest.map(opt).join("")) +
        '<option value="__other"' + (other ? " selected" : "") + ">Other…</option></select>" +
        (other ? '<input type="text" autocomplete="off" class="fld fother" id="' + id + '-o" data-rf="' + esc(f.key) + '" maxlength="' + (f.max || 200) + '" aria-label="' + esc(f.short || f.label) + ', in your own words" value="' + esc(val) + '">' : "");
      return '<div class="ff' + miss + '" data-ff="' + esc(f.key) + '"><label class="flbl" for="' + id + '">' + lbl + "</label>" + hint + sel + "</div>";
    }
    var input = f.kind === "text" ? "<textarea" + common + ' rows="' + (f.key === "lyrics" ? 10 : 4) + '">' + esc(val) + "</textarea>"
      : f.kind === "link" ? '<input type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="https://"' + common + ' value="' + esc(val) + '">'
      : '<input type="text" autocomplete="off"' + common + ' value="' + esc(val) + '">';
    return '<div class="ff' + miss + (f.kind === "text" ? " wide" : "") + '" data-ff="' + esc(f.key) + '"><label class="flbl" for="' + id + '">' + lbl + "</label>" + hint + input + "</div>";
  }
  function dayNoteHtml() {
    var F = ui.form;
    if (F.status === "scheduled") return '<p class="dnote q">' + (F.date && F.date <= formBase().today ? "Out already." : "Already with the team. To move it, use Change the date on its card: that moves every open step and tells the team.") + "</p>";
    var today = formBase().today, dn = L.releaseDayNote(F.date, today);
    /* a day ahead: the team's advice (planAdvice: too close, another song too near, not a Friday,
       the holidays) instead of the older notes; a day gone: "already out" as before */
    var advice = dn.out || dn.bad ? dn.notes.map(function (n) { return { bad: dn.bad, text: n }; }) : L.planAdvice(F.date, today, board ? board.releases : [], { except: F.id });
    var sugg = board ? L.suggestDates(today, board.releases, { except: F.id }) : [];
    return (dn.line ? '<p class="dnote' + (dn.bad ? " bad" : "") + '">' + esc(dn.line) + "</p>" : "") +
      advice.map(function (a) { return '<p class="dnote' + (a.bad ? " bad" : " q") + '">' + esc(a.text) + "</p>"; }).join("") +
      (sugg.length && (!F.date || advice.some(function (a) { return a.bad; })) ? '<div class="pchips"><span class="pchips-l">' + (F.date ? "Better days:" : "Suggested days:") + "</span>" + sugg.map(function (x) {
        return '<button class="pchip' + (x.best ? " best" : "") + '" type="button" data-rf-act="pickdate" data-date="' + esc(x.date) + '">' + esc(x.words) + "<small>" + esc(x.weeks + " weeks" + (x.note ? " · holidays" : "")) + "</small></button>";
      }).join("") + "</div>" : "");
  }
  function drawForm() {
    var F = ui.form;
    if (!F) return;
    var sched = F.status === "scheduled", out = outNow(F), need = out ? "needed to record it" : "needed to send", miss = function (k) { return F.miss.indexOf(k) >= 0 ? " miss" : ""; };
    var h = '<h3 id="rfTitleH">' + (F.id ? (sched ? "Edit " : "Finish ") + esc(F.orig.title || F.title) : "New song") + "</h3>" +
      '<p class="rf-sub">' + (sched ? "The team will see saved changes at its next check-in."
        : out ? "Already released. Complete “Whose release is it” to record the song without notifying the team."
        : "Save a draft at any time. Complete the marked fields to send it to the team.") + "</p>" +
      '<div class="ffrow"><div class="ff' + miss("title") + '" data-ff="title"><label class="flbl" for="rf-title">Title <span class="req">' + need + '</span></label><input class="fld" id="rf-title" data-rf="title" maxlength="120" autocomplete="off" value="' + esc(F.title) + '"></div>' +
      /* no lower limit (v2): a day that has passed records a song that is already out */
      '<div class="ff' + miss("date") + '" data-ff="date"><label class="flbl" for="rf-date">Release day <span class="req">' + need + '</span></label><input class="fld" type="date" id="rf-date" data-rf="date" value="' + esc(F.date) + '"' + (sched ? " disabled" : "") + ' aria-describedby="rfDay"><div id="rfDay" aria-live="polite">' + dayNoteHtml() + "</div></div></div>";
    h += copyHtml();
    L.formGroups(relFields()).forEach(function (g) {
      var body = g.fields.map(fieldHtml).join("") + (g.key === "later" && !F.later ? '<button class="linkbtn" type="button" data-rf-act="later">Change these yourself</button>' : "");
      /* "Whose release is it", the files and the store details are always open; the rest fold */
      if (g.key === "deal" || g.key === "files" || g.key === "stores") { h += '<section class="fgroup' + (g.key === "deal" ? " fdeal" : "") + '" data-fsec="' + g.key + '"><h4>' + esc(g.title) + '</h4><div class="fbody ffrow">' + body + "</div></section>"; return; }
      var n = g.fields.filter(function (f) { return F.vals[f.key]; }).length, want = g.fields.some(function (f) { return F.miss.indexOf(f.key) >= 0; });
      var open = F.open[g.key] != null ? F.open[g.key] : want || (g.key === "lyrics" && !!F.vals.lyrics);
      h += '<details class="fgroup" data-fg="' + g.key + '"' + (open || want ? " open" : "") + "><summary>" + esc(g.title) + '<span class="gs">' + n + " of " + g.fields.length + " filled</span></summary><div class=\"fbody\">" + body + "</div></details>";
    });
    $("relForm").innerHTML = h + '<div class="rf-foot" id="rfFoot"></div>';
    drawFoot();
  }
  /* 26 Nov 2026 (Luke's review: Survivors' draft was "2 of 20 filled", and most of the missing fields are the same every
     time): "Copy from a previous song" fills the writers, producers, primary artists, copyright line, language,
     genre, second genre, explicit and self-release or label from a song he picks (the last one sent first). Only
     empty fields are filled. Title, date, files, lyrics and pitch notes stay empty. */
  function copyHtml() {
    var F = ui.form;
    if (!F || F.status === "scheduled" || !board) return "";
    var src = L.copySources(board.releases, F.id);
    if (!src.length) return "";
    var pick = F.copyFrom && src.some(function (x) { return x.id === F.copyFrom; }) ? F.copyFrom : src[0].id;
    return '<div class="rf-copy"><label class="flbl" for="rf-copyfrom">Copy from a previous song</label><div class="rf-copyrow"><select class="fld" id="rf-copyfrom" data-rf-copy>' +
      src.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === pick ? " selected" : "") + ">" + esc(x.title + (x.sent ? "" : " (draft)")) + "</option>"; }).join("") +
      '</select><button class="copybtn" type="button" data-rf-act="copy">Copy</button></div>' +
      '<p class="fhint">Fills blank credits, copyright, language, genre, explicit rating and release type. Keeps your title, date, files, lyrics and pitch notes.</p>' +
      (F.copyOk ? '<p class="fok" role="status">' + esc(F.copyOk) + "</p>" : "") + "</div>";
  }
  function footKey() { return (board ? "b" : "") + (tried ? "t" : ""); }
  function drawFoot() {
    var F = ui.form, el = $("rfFoot");
    if (!F || !el) return;
    F.footFor = footKey();
    var sched = F.status === "scheduled", dis = HQ.sample || F.busy || !board ? " disabled" : "", out = outNow(F);
    var h = (F.err ? '<p class="ferr" role="alert">' + esc(F.err) + "</p>" : "") + (F.ok ? '<p class="fok" role="status">' + esc(F.ok) + "</p>" : "");
    if (F.anyway) /* refused with something missing (v2): fill it in, or send anyway (it stays on the card as a warning) */
      h += '<div class="confirm" role="group" aria-label="Send anyway?"><p>' + esc(L.missingSentence(F.anyway, true) + " What you typed is saved.") + '</p><div class="conn-acts"><button class="sendbtn" type="button" data-rf-act="anyway-yes"' + dis + ">" +
        (F.busy === "send" ? "Sending…" : out ? "Record it anyway" : "Send anyway") + '</button><button class="copybtn" type="button" data-rf-act="anyway-no"' + (F.busy ? " disabled" : "") + ">Not yet</button></div></div>";
    else if (F.ask) h += '<div class="confirm" role="group" aria-label="Confirm sending"><p>' + esc(L.sendQuestion(F.title, F.date, formBase().today)) + '</p><div class="conn-acts"><button class="sendbtn" type="button" data-rf-act="send-yes"' + dis + ">" + (F.busy === "send" ? "Sending…" : out ? "Yes, record it" : "Yes, send it") + '</button><button class="copybtn" type="button" data-rf-act="send-no"' + (F.busy ? " disabled" : "") + ">Not yet</button></div></div>";
    else h += '<div class="conn-acts">' + (sched ? "" : '<button class="sendbtn" type="button" data-rf-act="send"' + dis + ">" + (F.busy === "send" ? "Saving…" : esc(L.sendButton(F.date, formBase().today))) + "</button>") +
      '<button class="copybtn" type="button" data-rf-act="save"' + dis + ">" + (F.busy === "save" ? "Saving…" : sched ? "Save changes" : "Save for later") + "</button>" +
      '<button class="linkbtn" type="button" data-rf-act="close"' + (F.busy ? " disabled" : "") + ">Close</button></div>";
    if (HQ.sample) h += '<p class="fok" style="margin:12px 0 0">This is the sample: saving and sending are switched off here.</p>';
    else if (!board) h += '<p class="fok" role="status" style="margin:12px 0 0">' + (tried ? "Couldn't load the team's desk yet, so Save and Send wait for it. Try Refresh." : "Loading the team…") + "</p>";
    el.innerHTML = h;
  }
  function markMiss() {
    var F = ui.form;
    [].forEach.call($("relForm").querySelectorAll("[data-ff]"), function (el) { el.classList.toggle("miss", F.miss.indexOf(el.getAttribute("data-ff")) >= 0); });
    [].forEach.call($("relForm").querySelectorAll("details[data-fg]"), function (d) { if (d.querySelector(".miss")) d.open = true; });
  }
  function focusFirstMiss() {
    var el = $("relForm").querySelector(".miss input, .miss textarea");
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: "center" }); }
  }
  /* The confirmation describes one saved version. Every input path, including
     suggested dates, copy and custom options, must retire it before editing. */
  function releaseEdited(F) {
    if (!F.ask && !F.anyway) return;
    F.ask = false; F.anyway = null;
    drawFoot();
  }
  /* save (and, for Send, then check what's missing and ask before it goes) */
  function saveForm(thenSend) {
    var F = ui.form;
    if (!F || HQ.sample || F.busy || !board) return;
    F.title = F.title.trim(); F.ok = ""; F.err = ""; F.anyway = null;
    if (!F.title) { F.err = "Give the release its title first."; F.miss = ["title"]; drawFoot(); markMiss(); focusFirstMiss(); return; }
    var body = { title: F.title, pack: L.packChanges(relFields(), F.orig.vals, F.vals) };
    if (F.id) body.id = F.id;
    /* a release that went out keeps its date here ("Change the date" moves it and tells the team) */
    if (F.status !== "scheduled" && (!F.id || F.date !== F.orig.date)) body.date = F.date || "";
    var submitted = JSON.stringify(F.vals);
    var savedDate = F.date;
    F.busy = thenSend ? "send" : "save"; drawFoot();
    write("release", body).then(function (r) {
      if (!r) return;
      F.busy = "";
      if (ui.form !== F) return;
      if (!r.ok) { F.err = r.error; drawFoot(); return; }
      var v = r.j.release;
      putRelease(v); forgetForm(F.id); /* the copy under its old key ("new" for a release just started) */
      F.id = v.id; F.status = v.status; F.orig = { title: v.title, date: v.date || "", vals: JSON.parse(submitted) };
      if (F.title !== body.title || F.date !== savedDate || JSON.stringify(F.vals) !== submitted) {
        F.ask = false; F.anyway = null;
        F.ok = "Saved the earlier version. Save your newer edits before continuing.";
        keepForm(); drawFoot(); drawReleases();
        return;
      }
      if (!thenSend) {
        ui.rel.note[v.id] = "Saved at " + hhmm(Date.now()) + "." + (v.status === "draft" ? " Not sent to the team yet." : "");
        closeForm(); drawReleases(); jumpTo(v.id); reload(); return;
      }
      var miss = (v.missing || []).filter(function (m) { return m.required; });
      drawReleases();
      if (miss.length) {
        F.miss = miss.map(function (m) { return m.key; });
        /* v2: "Send anyway" is offered, except without a release day (nothing could be dated) */
        if (L.canSendAnyway(miss)) { F.anyway = miss; F.err = ""; drawFoot(); markMiss(); var no = $("relForm").querySelector('[data-rf-act="anyway-no"]'); if (no) no.focus(); }
        else { F.err = L.missingSentence(miss) + " What you typed is saved."; drawFoot(); markMiss(); focusFirstMiss(); }
        return;
      }
      F.miss = []; F.ask = true; markMiss(); drawFoot();
      var y = $("relForm").querySelector('[data-rf-act="send-yes"]'); if (y) y.focus();
    });
  }
  /* anyway (v2): sent with what is still missing, which stays on the card as a warning */
  function sendForm(anyway) {
    var F = ui.form;
    if (!F || !F.id || HQ.sample || F.busy || !board) return;
    if (anyway ? !F.anyway : !F.ask) return;
    F.busy = "send"; drawFoot();
    /* The final submission already refers to the saved version. */
    $("relForm").inert = true;
    write("release/send", anyway ? { id: F.id, anyway: true } : { id: F.id }).then(function (r) {
      if (!r) return;
      F.busy = "";
      if (ui.form !== F) return;
      $("relForm").inert = false;
      if (!r.ok) {
        var keys = r.j && Array.isArray(r.j.missing) ? r.j.missing : [];
        F.ask = false; F.miss = keys;
        var short = function (k) { var f = relFields().filter(function (x) { return x.key === k; })[0]; return { key: k, short: k === "date" ? "Release day" : f ? f.short || f.label : k, required: true }; };
        if (r.j && r.j.canSendAnyway && keys.length && !anyway) { F.anyway = keys.map(short); F.err = ""; } else { F.anyway = null; F.err = r.error; }
        drawFoot(); markMiss(); if (!F.anyway) focusFirstMiss();
        return;
      }
      putRelease(r.j.release);
      var id = r.j.release.id, note = L.sentNote(r.j, Date.now(), relFields());
      ui.rel.note[id] = note;
      closeForm(); drawReleases(); HQ.boardChanged();
      /* recorded as already out: it is in the "Out" line, not a card; say it at the top */
      if (r.j.alreadyOut) { $("relMsg").textContent = r.j.release.title + ": " + note; $("relMsg").scrollIntoView({ block: "center" }); } else jumpTo(id);
      reload();
    });
  }
  $("relNew").addEventListener("click", openNew);
  $("relForm").addEventListener("input", onFormInput);
  $("relForm").addEventListener("change", onFormInput);
  function onFormInput(ev) {
    var F = ui.form, el = ev.target, k = el.getAttribute && el.getAttribute("data-rf");
    if (!F || !k) return;
    if (el.type === "radio" && !el.checked) return;
    /* a pick list: "Other…" opens a box for his own words; a listed value closes it */
    var pk = el.getAttribute("data-pick");
    if (pk && ev.type === "change") {
      releaseEdited(F);
      F.other = F.other || {};
      var wasOther = !!F.other[pk] || (!!F.vals[pk] && el.querySelector('option[value="' + String(F.vals[pk]).replace(/["\\]/g, "") + '"]') == null);
      if (el.value === "__other") { F.other[pk] = true; drawForm(); markMiss(); var ob = $("rf-" + safe(pk) + "-o"); if (ob) ob.focus({ preventScroll: true }); keepForm(); return; }
      F.other[pk] = false; F.vals[pk] = el.value;
      if (wasOther) { drawForm(); markMiss(); var sb = $("rf-" + safe(pk)); if (sb) sb.focus({ preventScroll: true }); }
      if (F.miss.indexOf(pk) >= 0 && el.value) { F.miss = F.miss.filter(function (x) { return x !== pk; }); var pw = el.closest("[data-ff]"); if (pw) pw.classList.remove("miss"); }
      keepForm(); return;
    }
    if (pk) return; /* a select's input event: its change event does the work */
    var wasOut = outNow(F);
    if (k === "title" || k === "date") F[k] = el.value; else F.vals[k] = el.value;
    if (k === "date") $("rfDay").innerHTML = dayNoteHtml();
    releaseEdited(F);
    /* the label and the split come and go with "With a label"; a day in the past (a song already out)
       changes what is needed: the form is drawn again, the caret kept where it was */
    if ((k === "kind" && ev.type === "change") || (k === "date" && wasOut !== outNow(F))) {
      drawForm(); markMiss();
      var back = $("relForm").querySelector(k === "kind" ? 'input[data-rf="kind"]:checked' : "#rf-date"); if (back) back.focus({ preventScroll: true });
    }
    if (F.miss.indexOf(k) >= 0 && String(el.value).trim()) { F.miss = F.miss.filter(function (x) { return x !== k; }); var w = el.closest("[data-ff]"); if (w) w.classList.remove("miss"); }
    keepForm();
  }
  $("relForm").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-rf-act]");
    if (!b || !ui.form) return;
    var act = b.getAttribute("data-rf-act");
    if (act === "copy") {
      var CF = ui.form, sel = $("rf-copyfrom"), src = sel && relById[sel.value];
      if (!src) return;
      CF.copyFrom = src.id;
      var got = L.copyValues(src, CF.vals), word = function (k) { var f = relFields().filter(function (x) { return x.key === k; })[0]; return f ? f.short || f.label : k; };
      CF.vals = got.vals; CF.other = {};
      CF.miss = CF.miss.filter(function (k) { return got.filled.indexOf(k) < 0; });
      CF.copyOk = got.filled.length ? "Copied from " + src.title + ": " + got.filled.map(word).join(", ") + "." + (got.kept.length ? " Kept what you had typed in " + got.kept.map(word).join(", ") + "." : "") + " Check them, then Save."
        : "Nothing to copy from " + src.title + ": those fields are filled already.";
      releaseEdited(CF);
      drawForm(); markMiss(); keepForm();
      var cb = $("relForm").querySelector('[data-rf-act="copy"]'); if (cb) cb.focus({ preventScroll: true });
      return;
    }
    if (act === "pickdate") {
      /* a suggested day (14 Nov 2026): set it, as if typed in the date field */
      var F = ui.form, d = b.getAttribute("data-date") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || F.status === "scheduled") return;
      F.date = d; var inp = $("rf-date"); if (inp) inp.value = d;
      if (F.miss.indexOf("date") >= 0) { F.miss = F.miss.filter(function (x) { return x !== "date"; }); markMiss(); }
      releaseEdited(F);
      $("rfDay").innerHTML = dayNoteHtml(); keepForm();
      if (inp) inp.focus({ preventScroll: true });
      return;
    }
    if (act === "later") { ui.form.later = true; ui.form.open.later = true; drawForm(); var i = $("relForm").querySelector('details[data-fg="later"] input'); if (i) i.focus(); }
    else if (act === "close") { var id = ui.form.id; closeForm(true); if (id) jumpTo(id); else $("relNew").focus(); }
    else if (act === "save") saveForm(false);
    else if (act === "send") saveForm(true);
    else if (act === "send-yes") sendForm(false);
    else if (act === "anyway-yes") sendForm(true);
    else if (act === "anyway-no") { ui.form.anyway = null; drawFoot(); focusFirstMiss(); }
    else if (act === "send-no") { ui.form.ask = false; drawFoot(); var s = $("relForm").querySelector('[data-rf-act="send"]'); if (s) s.focus(); }
  });
  $("relForm").addEventListener("submit", function (ev) { ev.preventDefault(); });

  /* Songs' "Add its details" (v2, 11 Nov 2026): o = { id, title, date }. id = the desk already has the
     song (recorded before whose release it was asked): its own form; else a new one with the title and
     the day filled in. The form is at the top of Songs (it was on Upcoming), above the lists and a song's page. */
  function addDetails(o) {
    o = o || {};
    if (location.hash.split("/")[0] !== "#songs") location.hash = "#songs";
    var desk = ui;
    setTimeout(function () {
      if (desk !== ui || location.hash.split("/")[0] !== "#songs" || document.body.classList.contains("ws-on")) return;
      if (!board) { $("relMsg").textContent = "The form needs the team's desk, which couldn't be loaded. Try Refresh."; return; }
      var id = o.id && relById[o.id] ? o.id : "";
      if (!id) { openForm("", { title: o.title, date: o.date }); return; }
      if (fullOf(relById[id])) { openForm(id); return; }
      openWhenReady(id, null, function () { openForm(id); });
    }, 80);
  }

  /* L12: one card per platform. The sentences come from HQLib.profileBlocks. Links only when https. */
  function shortUrl(u) {
    var s = String(u || "").replace(/^https:\/\//, "");
    return s.length > 72 ? s.slice(0, 69) + "…" : s;
  }
  /* Profiles v2 (21 Nov 2026, Luke): one line of counts, a strip with every platform's photo (coloured by
     what matters most), then one card per platform. Each image: a thumbnail, ONE state, one line, Answer /
     Open, and the size rule folded away. The words come from HQLib.profileBlocks / profileOverview. */
  /* the sample's own-file pictures (a made-up screenshot) ask with ?sample=1, which always answers 404: the tile
     falls back to the initials and never shows the real desk's picture (24 Nov 2026) */
  /* 30 Nov 2026 (speed): Luke's own uploads (master-…, slot-…) are asked for under ONE address everywhere on the
     page, ?view=1 (shown, not a download): the same picture is a thumbnail on several cards AND the big preview,
     and two addresses made the browser fetch it twice. A bot's screenshot (shot-…) keeps its plain address. */
  function pSrc(src) {
    var s = String(src || "");
    if (!/^\/api\/staff\/profile-file\//.test(s)) return src;
    if (HQ.sample) return s + "?sample=1";
    return /^\/api\/staff\/profile-file\/(master|slot)-[a-z0-9-]+$/.test(s) ? s + "?view=1" : s;
  }
  /* loading="lazy": a picture on a tab that is not shown, or far down the page, is not asked for (30 Nov 2026:
     decoding="async" too, so a big one never holds up the page) */
  function pImg(src) {
    return src ? '<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-pthumb src="' + esc(pSrc(src)) + '">' : "";
  }
  /* Profiles, checked (24 Nov 2026, Luke): his two uploads on top; the strip of rings (green = a bot checked the
     public profile and it shows his upload, yellow = a login or one image missing, red = photo AND banner missing,
     grey = nothing uploaded yet); a ring opens that platform's card in "Every platform": what is wrong, which bot,
     when it checked, its screenshot, Try again (straight to the bot) and Open <platform>. Problems are sorted out
     in the bot's own chat, so there is no reply box and no Needs you item. Words from HQLib. */
  var pfUi = { ask: "", busy: "", sent: {}, err: {} };
  /* 30 Nov 2026 (speed): the two previews at the top of Profiles are Luke's own uploads at full size (the photo
     is about 700 KB) and were fetched every time HQ opened, on whatever tab. They are put on the page only once
     Profiles has been shown (profSeen: hq:view, or Profiles being the tab on screen), as ?view=1 (shown, not a
     download), lazily, with the size of their box so nothing moves when they land. */
  var profSeen = false;
  var PREV_SIZE = { photo: [220, 220], banner: [640, 360] };
  function profOnScreen() { var b = document.body; return !!(b && b.classList && b.getAttribute) && !b.classList.contains("ws-on") && b.getAttribute("data-view") === "profiles"; }
  function masterPrev(boxId, kind, saved) {
    var box = $(boxId);
    if (!box || box.getAttribute("data-local")) return;
    if (!saved) { box.hidden = true; box.innerHTML = ""; return; }
    if (HQ.sample) { box.hidden = true; return; }
    if (!profSeen && !profOnScreen()) return; /* not yet: Profiles has not been looked at */
    profSeen = true;
    var src = "/api/staff/profile-file/master-" + kind + "?view=1", size = PREV_SIZE[kind] || PREV_SIZE.photo;
    box.hidden = false;
    if (!box.querySelector("img")) box.innerHTML = '<img alt="" data-pthumb loading="lazy" decoding="async" width="' + size[0] + '" height="' + size[1] + '" src="' + esc(src) + '">' + (kind === "photo" ? '<i class="safe"></i>' : "");
  }
  /* Profiles is shown for the first time: its two previews are drawn now */
  document.addEventListener("hq:view", function (ev) {
    if (profSeen || !ev || !ev.detail || ev.detail.tab !== "profiles") return;
    profSeen = true;
    drawProfiles();
  });
  function pfActs(p) {
    var r = p.retry || {};
    var acts = "";
    if (r.can) {
      if (pfUi.ask === p.id) acts += '<div class="confirm pf-confirm" role="group" aria-label="Confirm"><p>' + esc(L.profileRetryAsk(p)) + '</p><div class="pf-acts"><button class="sendbtn" type="button" data-pfretry-yes="' + esc(p.id) + '"' + (pfUi.busy === p.id ? " disabled" : "") + ">" + (pfUi.busy === p.id ? "Sending…" : "Yes, ask " + esc(p.bot)) + '</button><button class="copybtn" type="button" data-pfretry-no="' + esc(p.id) + '">Cancel</button></div></div>';
      else acts += '<button class="copybtn" type="button" data-pfretry="' + esc(p.id) + '"' + off() + ">Try again</button>";
    }
    if (p.page) acts += '<a class="pf-open" href="' + esc(p.page) + '" target="_blank" rel="noopener noreferrer">Open ' + esc(p.platform) + " ↗</a>";
    var said = pfUi.err[p.id] || pfUi.sent[p.id] || (r.can && r.at ? L.profileRetrySent(r.bot, r.at) : "");
    return (acts ? '<div class="pf-acts">' + acts + "</div>" : "") + (said ? '<p class="pf-msg" role="status">' + esc(said) + "</p>" : "");
  }
  function drawProfiles() {
    var el = $("profList");
    if (!el) return;
    if (!board || !board.profiles) {
      el.innerHTML = problem || board ? '<p class="empty2">' + esc(problem || "Profile checks are unavailable.") +
        ' <button type="button" class="copybtn" data-profile-reload>Retry</button></p>' : '<div class="ph big"></div>';
      return;
    }
    var b = L.profileBlocks(board.profiles);
    var o = L.profileOverview(b);
    if ($("profSum")) $("profSum").textContent = o.line;
    if ($("profStrip")) $("profStrip").innerHTML = o.chips.map(function (c) {
      return '<a class="pf-chip pf-t-' + esc(c.tone) + '" href="' + esc(c.href) + '" data-pfgo="' + esc(c.id) + '" aria-label="' + esc(c.platform + ": " + c.headline) + '"><span class="pf-av">' + esc(c.initials) + pImg(c.thumb) + '</span><span class="pf-n">' + esc(c.label || c.platform) + "</span></a>";
    }).join("");
    var pv = board.profiles.masters || {};
    if ($("profPhotoLine")) $("profPhotoLine").textContent = b.masters && b.masters.photo ? b.masters.photo + ". Only scaled down, never cropped." : "Not uploaded yet. Only scaled down, never cropped.";
    if ($("profBannerLine")) $("profBannerLine").textContent = b.masters && b.masters.banner ? b.masters.banner + ". A bot adapts the banner with AI when a platform needs a different shape." : "Not uploaded yet. A bot adapts the banner with AI when a platform needs a different shape.";
    masterPrev("profPhotoPrev", "photo", !!pv.photo);
    masterPrev("profBannerPrev", "banner", !!pv.banner);
    el.innerHTML = b.platforms.map(function (p) {
      var chip = o.chips.filter(function (c) { return c.id === p.id; })[0] || { initials: "" };
      return '<article class="t-card pf-card pf-c-' + esc(p.tone) + '" id="profiles-' + esc(p.id) + '"><header class="pf-head"><span class="pf-av pf-t-' + esc(p.tone) + '">' + esc(chip.initials) + pImg(p.ring) + "</span><div><h3>" + esc(p.platform) + '</h3><p class="pf-headline pf-t-' + esc(p.tone) + '">' + esc(p.headline) + '</p><p class="secsub">' + esc(p.ownerLine) + "</p></div></header>" +
        p.slots.map(function (s) {
          var st = s.state || { tone: "none", label: "", line: "" };
          var ratio = !s.circle && s.exactW > 0 && s.exactH > 0 ? ' style="aspect-ratio:' + Number(s.exactW) + " / " + Number(s.exactH) + '"' : "";
          var empty = s.has ? "No image yet" : "No screenshot yet";
          var thumb = '<div class="pf-thumb ' + (s.circle ? "pf-round" : "pf-wide") + (s.thumb ? "" : " empty") + " pf-t-" + esc(st.tone) + '"' + (s.thumb ? ratio : "") + ">" + (s.thumb ? pImg(s.thumb) : s.circle ? "" : "<span>" + empty + "</span>") + "</div>";
          /* the bot's screenshot opens full size */
          if (!s.has && s.shot) thumb = '<a class="pf-shotlink" href="' + esc(pSrc(s.shot)) + '" target="_blank" rel="noopener" aria-label="Open the screenshot of the ' + esc(p.platform + " " + String(s.kind || "").toLowerCase()) + '">' + thumb + "</a>";
          var size = s.exactW > 0 && s.exactH > 0 ? s.exactW + " × " + s.exactH : "";
          var rule = '<details class="pf-rule"><summary>Size rule</summary><p>' + esc(s.rule) + "</p></details>";
          var shotNote = !s.has && s.shot ? '<p class="pf-line">Screenshot of what the profile shows. Tap it to see it full size.</p>' : "";
          return '<div class="pf-slot' + (s.circle ? "" : " wide") + '">' + thumb + '<div class="pf-info"><p class="pf-kind">' + esc(s.kind) + (size ? "<small>" + esc(size) + "</small>" : "") + "</p>" +
            '<p class="pf-state pf-t-' + esc(st.tone) + '"><i></i>' + esc(st.label) + "</p>" + (st.line ? '<p class="pf-line">' + esc(st.line) + "</p>" : "") + shotNote + rule + "</div></div>";
        }).join("") + pfActs(p) + "</article>";
    }).join("");
  }
  /* a ring opens "Every platform" at that platform's card */
  function pfFocus(id) {
    var all = $("profiles-all"), card = $("profiles-" + id);
    if (!card) return;
    if (all && !all.open) all.open = true;
    card.setAttribute("tabindex", "-1");
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: "start" });
    card.classList.add("pulse");
    setTimeout(function () { card.classList.remove("pulse"); }, 1600);
  }
  function pfReturn(id, selector) {
    var card = $("profiles-" + id), item = card && card.querySelector(selector);
    if (item) item.focus({ preventScroll: true });
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest ? ev.target : null;
    if (!t) return;
    var retry = t.closest("[data-profile-reload]");
    if (retry) {
      if (!retry.disabled) { retry.disabled = true; retry.textContent = "Checking…"; reload(); }
      return;
    }
    var go = t.closest("[data-pfgo]");
    if (go) {
      ev.preventDefault();
      var gid = go.getAttribute("data-pfgo");
      try { history.replaceState(null, "", location.pathname + location.search + "#profiles/" + gid); } catch (e) {}
      pfFocus(gid);
      return;
    }
    var ask = t.closest("[data-pfretry]");
    if (ask) { if (HQ.sample) return; pfUi.ask = ask.getAttribute("data-pfretry"); delete pfUi.err[pfUi.ask]; drawProfiles(); pfReturn(pfUi.ask, "[data-pfretry-no]"); return; }
    var no = t.closest("[data-pfretry-no]");
    if (no) { pfUi.ask = ""; drawProfiles(); pfReturn(no.getAttribute("data-pfretry-no"), "[data-pfretry]"); return; }
    var yes = t.closest("[data-pfretry-yes]");
    if (!yes || pfUi.busy || HQ.sample || yes.getAttribute("data-pfretry-yes") !== pfUi.ask) return;
    var id = yes.getAttribute("data-pfretry-yes");
    pfUi.busy = id; drawProfiles();
    write("profile-retry", { platform: id }).then(function (r) {
      if (!r) return;
      pfUi.busy = ""; pfUi.ask = "";
      if (!r.ok) pfUi.err[id] = r.error || "That didn't send. Try again.";
      else { delete pfUi.err[id]; pfUi.sent[id] = L.profileRetrySent(r.j.to, r.j.at || Date.now()); }
      drawProfiles();
      if (r.ok) reload(true);
    });
  });
  /* a thumbnail that won't load (an expired platform link, a file not stored yet) becomes a plain tile */
  document.addEventListener("error", function (ev) {
    var t = ev.target;
    if (!t || t.tagName !== "IMG" || !t.hasAttribute("data-pthumb")) return;
    var box = t.parentNode;
    t.parentNode.removeChild(t);
    if (box && box.classList && box.classList.contains("pf-thumb")) { box.classList.add("empty"); box.removeAttribute("style"); if (box.classList.contains("pf-wide") && !box.textContent) box.innerHTML = "<span>Preview not available</span>"; }
  }, true);

  /* Luke's master upload. The sized copies are drawn here, in the browser, and only scaled down. */
  var profBusy = false;
  function profSay(id, text) { var n = $(id); if (n) n.textContent = text || ""; }
  function loadImage(file) {
    return new Promise(function (ok, bad) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); ok(img); };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error("unreadable")); };
      img.src = url;
    });
  }
  function canvasJpeg(img, w, h, q) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var g = c.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, w, h);
    return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/jpeg", q); });
  }
  function blobB64(blob) {
    return new Promise(function (ok, bad) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(",")[1] || ""); };
      r.onerror = function () { bad(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function postPic(url, body, onProg) {
    return new Promise(function (ok, bad) {
      var x = new XMLHttpRequest();
      x.open("POST", url);
      x.withCredentials = true;
      x.setRequestHeader("Content-Type", "application/json");
      x.upload.onprogress = function (e) { if (e.lengthComputable && onProg) onProg(e.loaded / e.total); };
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} ok({ s: x.status, j: j }); };
      x.onerror = function () { bad(new Error("network")); };
      x.send(JSON.stringify(body));
    });
  }
  function showLocal(boxId, img, circle) {
    var box = $(boxId);
    if (!box) return;
    box.hidden = false;
    box.setAttribute("data-local", "1"); /* the picture just chosen stays until the page reloads */
    box.className = "profprev" + (circle ? " circle" : " banner");
    box.innerHTML = "";
    var el = document.createElement("img");
    el.alt = "";
    var c = document.createElement("canvas");
    var edge = Math.max(img.naturalWidth, img.naturalHeight) || 1;
    var scale = Math.min(1, 480 / edge);
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    var g = c.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    el.src = c.toDataURL("image/jpeg", 0.8);
    box.appendChild(el);
    if (circle) { var i = document.createElement("i"); i.className = "safe"; box.appendChild(i); }
  }
  async function sizedCopy(img, w, h, mb) {
    var cap = Math.min(mb || 4, 3.6) * 1024 * 1024;
    var qs = [0.92, 0.85, 0.75, 0.6];
    var blob = null;
    for (var i = 0; i < qs.length; i++) {
      blob = await canvasJpeg(img, w, h, qs[i]);
      if (blob && blob.size <= cap) return blob;
    }
    return blob && blob.size <= cap ? blob : null;
  }
  async function takeMaster(kind, input) {
    var prog = kind === "photo" ? "profPhotoProg" : "profBannerProg";
    var box = kind === "photo" ? "profPhotoPrev" : "profBannerPrev";
    var file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (HQ.sample) { profSay(prog, "This is the sample. Uploads are switched off."); return; }
    if (profBusy) { profSay(prog, "Still working on the last picture."); return; }
    profBusy = true;
    var desk = ui, stored = false, missed = 0;
    try {
      profSay(prog, "Reading the picture…");
      var img = await loadImage(file);
      if (desk !== ui) return;
      if (!img.naturalWidth || !img.naturalHeight) throw new Error("unreadable");

      var edge = Math.max(img.naturalWidth, img.naturalHeight);
      var scale = Math.min(1, 3000 / edge);
      var mw = Math.max(1, Math.round(img.naturalWidth * scale));
      var mh = Math.max(1, Math.round(img.naturalHeight * scale));
      profSay(prog, "Preparing the master…");
      var master = null, q, qualities = [0.92, 0.85, 0.75, 0.62];
      for (q = 0; q < qualities.length; q++) {
        master = await canvasJpeg(img, mw, mh, qualities[q]);
        if (desk !== ui) return;
        if (master && master.size <= 3.6 * 1024 * 1024) break;
      }
      if (!master || master.size > 3.6 * 1024 * 1024) throw new Error("large");
      profSay(prog, "Uploading… 0%");
      var main = await blobB64(master);
      if (desk !== ui) return;
      var up = await postPic("/api/staff/profile-master", { kind: kind, image_base64: main }, function (p) {
        if (desk !== ui) return;
        profSay(prog, "Uploading… " + Math.round(p * 100) + "%");
      });
      if (desk !== ui) return;
      if (up.s !== 200 || !up.j || !up.j.ok) throw new Error((up.j && up.j.error) || "The master was not saved.");
      stored = true;
      showLocal(box, img, kind === "photo");
      var slots = (up.j && up.j.slots) || [];
      var made = 0, skipped = 0;
      for (var i = 0; i < slots.length; i++) {
        var s = slots[i];
        if (!s.fit || !s.out) { skipped++; continue; }
        profSay(prog, "Making the " + s.platform + " " + String(s.kind || "").toLowerCase() + "…");
        var copy = await sizedCopy(img, s.out[0], s.out[1], s.mb);
        if (desk !== ui) return;
        if (!copy) { missed++; profSay(prog, s.platform + " came out over the size limit. The others still go through."); continue; }
        var image = await blobB64(copy);
        if (desk !== ui) return;
        var saved = await postPic("/api/staff/profile-version", { slot: s.id, image_base64: image }, function (p) {
          if (desk !== ui) return;
          profSay(prog, s.platform + "… " + Math.round(p * 100) + "%");
        });
        if (desk !== ui) return;
        if (saved.s !== 200 || !saved.j || !saved.j.ok) throw new Error((saved.j && saved.j.error) || ("Could not save " + s.platform));
        made++;
      }
      profSay(prog, missed ? "Master saved. " + made + " ready. " + missed + " over the size limit. " + skipped + " need a different shape." : made ? "Saved. " + made + " sized " + (made === 1 ? "copy is" : "copies are") + " ready." + (skipped ? " " + skipped + " need a new shape, and nothing was cropped." : "") : "Saved. Nothing was cropped. The platforms that need a different shape are marked below.");
      await reload(true);
    } catch (e) {
      if (desk !== ui) return;
      if (stored) {
        profSay(prog, "Master saved. Couldn’t confirm every platform copy. Check the platform list.");
        reload(true);
      } else profSay(prog, e && e.message === "unreadable" ? "That file could not be read. Use a JPG or PNG from your camera roll." : e && e.message === "large" ? "That picture is too big to send from this phone. Try a smaller one." : e && e.message === "network" ? "The upload did not finish. Try again." : (e && e.message) || "That picture was not saved.");
    }
    if (desk === ui) profBusy = false;
  }
  function bindProfiles() {
    var photo = $("profPhoto"), banner = $("profBanner");
    if (photo) photo.addEventListener("change", function () { takeMaster("photo", photo); });
    if (banner) banner.addEventListener("change", function () { takeMaster("banner", banner); });
  }
  bindProfiles();

  function pendingEdits() {
    if (ui.form || profBusy || sending) return true;
    var tile = $("relPage").querySelector("[data-rnid]");
    return !!(tile && (tile.busy || tile.typed || rnTyped(tile).any));
  }
  window.HQStaff = { pendingEdits: pendingEdits, rn: { content: distContent, access: rnAccess, panel: distPanel }, reload: reload, showKept: showKept, clear: clear, drawWorkers: drawWorkers, drawReleases: drawReleases, drawPage: drawPage, addDetails: addDetails, board: function () { return board; }, netAt: function () { return netAt; }, problem: function () { return problem; } };
})();
