/* BADSCANDAL / Social Farm / Label (18 Nov 2026; 8 Dec 2026: BADSCANDAL · Content · Accounts, Label hidden: LABEL_ON). The last choice is remembered on this device.
   BADSCANDAL is the dashboard as it is. Farm and Label draw their own Needs you, numbers and team.
   Sample mode can look, and it does not save. */
(function () {
  "use strict";
  var KEY = "bs_hq_ws";
  /* 8 Dec 2026: Label hidden, kept for review (Luke: "remove label from the top of the app fully, store it for now, we will
     review it later"). Its code, data and /api/staff/workspace?ws=label stay as they are; only the switch button is not
     drawn and "label" can't be picked. To bring Label back: set LABEL_ON = true (this script adds the button again). */
  var LABEL_ON = false;
  // Remove data-hq-mode from the page to restore the artist desk and its shortcuts.
  var focused = document.body.dataset && document.body.dataset.hqMode === "content-farm";
  function focusTab(saved) {
    var hash = location.hash;
    if (hash === "#farm" || hash === "#accounts") return "accounts";
    if (hash === "#content") return "farm";
    return saved === "accounts" ? "accounts" : "farm";
  }
  if (LABEL_ON) {
    var sw = document.getElementById("wsSwitch");
    if (sw && !sw.querySelector('[data-ws="label"]')) {
      var lb = document.createElement("button");
      lb.type = "button"; lb.setAttribute("role", "tab"); lb.setAttribute("data-ws", "label"); lb.setAttribute("aria-selected", "false"); lb.textContent = "Label";
      sw.appendChild(lb);
    }
  }
  /* need(): js/hq-edits.js calls it when the Farm | Edits switch shows the Farm side (30 Nov 2026) */
  /* 6 Dec 2026 (Social Farm UI overhaul): redraw() and data() for the Farm's Today and Pages (js/hq-edits.js), which hold
     this script's parts: Needs you (#fmNeedsSlot), the numbers (#fmFarmNums), the accounts, posts and team (#fmFarmHand) */
  /* 6 Dec 2026 (Pages round): Today is gone. botsHtml() is the bots' Yes / No / Edit cards at the top of Review; the
     recorded accounts, posts, numbers and team are drawn by js/hq-edits.js (Pages joins them with the fan pages), which
     data() hands over; reload() reads the workspace again after a write there */
  /* 6 Dec 2026 (Pages re-review #6): what is typed in a bot card's Edit box survives a redraw (Review redraws often) */
  var drafts = Object.create(null), saving = Object.create(null), errors = Object.create(null);
  var session = 0, request = 0, notice = "";
  function resetInbox() {
    request++; session++; asking = ""; askedAt = 0;
    drawnFor = notice = openCard = editing = ""; last = null; behind = true;
    drafts = Object.create(null); saving = Object.create(null); errors = Object.create(null);
    ["fmBotsSlot", "fmFarmNums", "wsBody"].forEach(function (name) { var el = $(name); if (el) el.innerHTML = ""; });
  }
  document.addEventListener("hq:login", resetInbox);
  document.addEventListener("input", function (ev) { var t = ev.target; if (t && t.getAttribute && t.hasAttribute("data-wsedit")) drafts[t.getAttribute("data-wsedit")] = t.value; });
  /* 8 Dec 2026 (Luke: "the social farm should be content and the 'label' should be changed to accounts"): the switch is
     BADSCANDAL · Content · Accounts · Label. Content and Accounts are two halves of the one Farm workspace (current() stays
     "farm", the same /api/staff/workspace?ws=farm answer): Content makes and handles the edits (Review, Post, Make),
     Accounts runs the accounts (the account groups, Phones, the Mac mini). mode() says which half; select() picks a tab. */
  window.HQWorkspace = { focused: !!focused, current: function () { return current; }, mode: function () { return sel === "accounts" ? "accounts" : "content"; },
    select: function (name) { if (name !== sel) apply(name); }, need: function () { need(); }, redraw: function () { redraw(); }, data: function () { return last; },
    botsHtml: function () { return current === "farm" ? warning() + (last && last.workspace === "farm" ? farmBotsHtml(last) : "") : ""; },
    botKeys: function () { return last && last.auto ? (last.auto.needsYou||[]).map(function(x){return x.id||x.key||x.at||x.title;}).sort().join("|") : ""; },
    botCount: function () { return current === "farm" && last && last.workspace === "farm" && last.auto ? (last.auto.needsYou || []).length : 0; },
    reload: function () { invalidate(); need(); } };
  var $ = function (id) { return document.getElementById(id); };
  var current = "badscandal", sel = "badscandal";
  var openCard = "", editing = "";
  /* 30 Nov 2026 (Luke: "make the whole hq app faster"): /api/staff/workspace was asked for twice when HQ opened
     in Social Farm (once here, once more when HQ's first refresh ended), and also while the Edits side covered
     it. Now it is asked for when the workspace's own body is ON SCREEN and has nothing current: once on opening,
     again at a later refresh (the 5 minutes, the button), after a save, and when another workspace is picked.
     Opening a card or its Edit box draws from the answer already here: no request.
     booted: the page's scripts have all run (js/hq-edits.js decides whether the Edits side covers the body). */
  var booted = false, askedAt = 0, drawnFor = "", behind = true, asking = "", last = null;
  /* the Farm: Today or Pages is on screen (js/hq-edits.js says); Label: its body */
  function onScreen() {
    if (current === "farm") return !!(window.HQEdits && window.HQEdits.wantsWs && window.HQEdits.wantsWs());
    var b = $("wsBody"); return current !== "badscandal" && !!b && !b.hidden;
  }
  function need() {
    if (!booted || !onScreen()) return;
    if (drawnFor === current && !behind) return;
    load(drawnFor === current);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function money(v) {
    if (v === "not reported" || v == null) return "not reported";
    if (!v.length) return "not reported";
    return v.map(function (x) { return x.currency + " " + Number(x.amount).toFixed(2); }).join(", ");
  }
  function field(label, name, type, placeholder) {
    return '<label>' + esc(label) + '<input name="' + name + '" type="' + (type || "text") + '" placeholder="' + esc(placeholder || "") + '"></label>';
  }
  function go(label) { return '<button class="wsgo" type="submit">' + esc(label) + '</button>'; }

  function apply(name) {
    if (focused && name !== "accounts") name = "farm";
    sel = name === "farm" || name === "accounts" || (LABEL_ON && name === "label") ? name : "badscandal";
    current = sel === "accounts" ? "farm" : sel;
    document.body.classList.toggle("ws-on", current !== "badscandal");
    document.body.classList.toggle("ws-accounts", sel === "accounts");
    /* 6 Dec 2026 (Social Farm UI overhaul): the Farm's own look and chrome hang off body.ws-farm, so Label stays as it is */
    document.body.classList.toggle("ws-farm", current === "farm");
    [].forEach.call(document.querySelectorAll("#wsSwitch [data-ws]"), function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-ws") === sel ? "true" : "false");
      b.tabIndex = b.getAttribute("data-ws") === sel ? 0 : -1;
    });
    try { localStorage.setItem(KEY, sel); } catch (e) {}
    try {
      var state = Object.assign({}, history.state || {});
      if (current === "badscandal") delete state.hqWorkspaceHash;
      else state.hqWorkspaceHash = location.hash;
      if (focused) {
        var next = sel === "accounts" ? "#farm" : "#content";
        state.hqWorkspaceHash = next;
        history.replaceState(state, "", location.pathname + location.search + next);
      } else history.replaceState(state, "");
    } catch (e) {}
    /* Social Farm › Edits (js/hq-edits.js, 25 Nov 2026) follows the switch */
    try { document.dispatchEvent(new CustomEvent("hq:ws", { detail: current, mode: sel })); } catch (e) {}
    if (window.HQShell) window.HQShell.show(focused ? "today" : (location.hash || "#today").replace(/^#/, "").split("/")[0] || "today");
    if (current === "badscandal") { if ($("wsBody")) $("wsBody").innerHTML = ""; drawnFor = ""; last = null; return; }
    need();
  }

  /* one request per workspace at a time; an answer for a workspace Luke has since left is dropped */
  /* where a message goes: Label's body, or the Farm's Needs you slot */
  function invalidate() {
    // A read already in flight cannot confirm an action that completed after it started.
    request++; asking = ""; behind = true;
  }
  function warning() {
    return notice ? '<div class="workspace-warning" role="status"><span>' + esc(notice) +
      '</span><button type="button" class="copybtn" data-wsretry>Try again</button></div>' : "";
  }
  function failedLoad(msg) {
    behind = true;
    notice = msg;
    if (last) { redraw(); return; }
    var box = current === "farm" ? $("fmBotsSlot") : $("wsBody");
    if (box) box.innerHTML = warning();
  }
  function load(silent) {
    var body = $("wsBody");
    if (!body) return;
    var ws = current;
    if (asking === ws || ws === "badscandal") return;
    var ticket = ++request;
    asking = ws; askedAt = Date.now(); behind = false;
    if (!silent && ws !== "farm") body.innerHTML = '<p>Loading…</p>';
    var sample = window.HQ && window.HQ.sample;
    var url = "/api/staff/workspace?ws=" + ws + (sample ? "&sample=1" : "");
    var ask = window.HQ && window.HQ.getJSON ? window.HQ.getJSON(url) : fetch(url, { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); });
    ask.then(function (res) {
      if (ticket !== request) return;
      asking = "";
      if (ws !== current) return;
      if (res && (res.s === 401 || res.s === 403)) {
        resetInbox(); failedLoad("Sign in again to see this workspace."); return;
      }
      if (!res || res.s !== 200 || !res.j || res.j.workspace !== current) {
        failedLoad("Could not check the latest requests."); return;
      }
      last = res.j; drawnFor = ws; notice = "";
      redraw();
    }).catch(function () {
      if (ticket !== request) return;
      asking = "";
      if (ws === current) failedLoad("Could not refresh the requests. Check your connection.");
    });
  }
  /* draw the answer already here (a card opened, its Edit box): nothing is asked */
  function redraw() {
    var body = $("wsBody"), sample = window.HQ && window.HQ.sample;
    if (!body || !last || last.workspace !== current) return;
    if (last.workspace === "farm") {
      /* 6 Dec 2026 (Pages round): the bots' cards go to the top of Review; Pages draws the rest itself; wsBody stays empty */
      var el = $("fmBotsSlot");
      if (el) {
        var active = document.activeElement;
        var keep = active && el.contains && el.contains(active) && active.getAttribute("data-wsedit");
        var start = keep && active.selectionStart, end = keep && active.selectionEnd;
        var held = el.querySelector && el.querySelector(".fmheld");
        var expanded = held && held.open;
        el.innerHTML = warning() + farmBotsHtml(last);
        bind(el, !!last.sample || sample);
        held = el.querySelector && el.querySelector(".fmheld");
        if (held && expanded) held.open = true;
        if (keep) {
          var field = cardControl("data-wsedit", keep);
          if (field && !field.disabled) {
            field.focus({ preventScroll: true });
            if (field.setSelectionRange) field.setSelectionRange(start, end);
          }
        }
      }
      if (window.HQEdits && window.HQEdits.pagesPatch) window.HQEdits.pagesPatch();
      return;
    }
    body.innerHTML = warning() + labelHtml(last);
    bind(body, !!last.sample || sample);
  }

  function stack(list, topOpen) {
    return (list || []).map(function (c, i) {
      var open = openCard ? openCard === c.id : (topOpen && i === 0);
      var busy = !!saving[c.id], error = errors[c.id] || "";
      var off = busy || notice || (last && last.sample) || (window.HQ && window.HQ.sample) ? " disabled" : "";
      var money = c.money_at_risk && c.amount != null ? " · " + c.currency + " " + c.amount : "";
      var link = /^https:\/\//.test(c.link || "") ? '<p class="dmeta"><a href="' + esc(c.link) + '">' + esc(c.link) + "</a></p>" : "";
      return '<article class="dcard astack' + (open ? " open" : "") + '"><button class="astackbtn" aria-expanded="' + open + '" type="button" data-wsopen="' + esc(c.id) + '"><b>' + esc(c.owner_bot || c.owner) + "</b> " + esc(c.preview || c.text) + esc(money) + "</button>" +
        /* 6 Dec 2026 (Pages round): the text once (the button already shows it when the preview is the whole text) */
        '<div class="abody"' + (open ? "" : " hidden") + ">" + (c.preview && c.preview !== c.text ? "<p>" + esc(c.text) + "</p>" : "") +
        (c.recipient ? "<p>To " + esc(c.recipient) + "</p>" : "") + link +
        (c.deadline ? '<p class="dmeta">' + esc(c.deadline) + "</p>" : "") +
        '<p class="drec">' + esc(c.line) + "</p>" +
        '<div class="dacts"><button class="sendbtn" type="button"' + off + ' data-wschoice="yes" data-wsid="' + esc(c.id) + '">Yes</button>' +
        '<button class="copybtn" type="button"' + off + ' data-wschoice="no" data-wsid="' + esc(c.id) + '">No</button>' +
        '<button class="copybtn" type="button"' + off + ' data-wschoice="edit" data-wsid="' + esc(c.id) + '">Edit</button></div>' +
        (editing === c.id ? '<div class="aedit"><textarea class="fld" rows="4" maxlength="600" aria-label="Edited reply"' + off + ' data-wsedit="' + esc(c.id) + '">' + esc(drafts[c.id] != null ? drafts[c.id] : c.text) + '</textarea><button class="sendbtn" type="button"' + off + ' data-wssave="' + esc(c.id) + '">Save this version</button></div>' : "") +
        '<p class="ferr" role="status" data-wserr="' + esc(c.id) + '"' + (busy || error ? "" : " hidden") + '>' +
        (busy ? "Saving…" : esc(error)) + '</p></div></article>';
    }).join("");
  }
  function needs(v) {
    var auto = v.auto || { header: "0 need you · nothing at risk", needsYou: [], held: [], waitingOnOthers: [] };
    var cards = auto.needsYou || [];
    var h = '<div class="wscard" id="wsNeeds"><h2>Needs you</h2><p class="dhead">' + esc(auto.header || "0 need you · nothing at risk") + "</p>";
    h += stack(cards, true);
    if (auto.quiet && auto.held && auto.held.length) h += '<p class="dnone">Quiet hours until 08:00. These wait.</p>' + stack(auto.held, false);
    if (v.needs && v.needs.length) h += "<ul>" + v.needs.map(function (n) { return "<li>" + esc(n.text) + "</li>"; }).join("") + "</ul>";
    else if (!cards.length && !(auto.held && auto.held.length)) h += '<p class="dnone">Nothing is waiting on you.</p>';
    /* 25 Nov 2026 (Luke): what waits on the bots is not on Needs you */
    return h + "</div>";
  }
  /* 6 Dec 2026 (Pages round): "From the bots", at the top of Review: the cards that need a Yes, No or Edit (the first
     open), the ones held for 08:00 folded under them. Nothing at all when no card needs you. The other Needs you lines
     (low styles, overdue edits, accounts) are shown where they are fixed (Make and Styles, Post › Waiting, the page's
     card); the server keeps them for the bots' tools. */
  function farmBotsHtml(v) {
    var auto = v.auto || {}, cards = auto.needsYou || [], held = auto.quiet && auto.held ? auto.held : [];
    if (!cards.length && !held.length) return "";
    var h = '<section class="fmsec fmbots" id="wsNeeds"><h2 class="t-lbl">From the bots · ' + (cards.length + held.length) + "</h2>";
    if (auto.money && auto.money !== "nothing at risk") h += '<p class="dhead fmrisk">' + esc(auto.money) + "</p>";
    if ((v.sample || (window.HQ && window.HQ.sample)) && (cards.length || held.length)) h += '<p class="dnone">Sample: Yes, No and Edit are off.</p>';
    h += stack(cards, true);
    if (held.length) h += '<details class="fold fmheld"><summary>Waiting for 08:00 · ' + held.length + "</summary>" + stack(held, false) + "</details>";
    return h + "</section>";
  }
  function plural(n, one, many) { var x = Number(n); return (isFinite(x) ? x : (n == null ? "not reported" : n)) + " " + (x === 1 ? one : many); }
  function team(v) {
    return '<div class="wscard"><h2>Team</h2><ul>' + v.team.map(function (t) { return "<li><b>" + esc(t.name) + "</b> — " + esc(t.role) + "</li>"; }).join("") + "</ul></div>";
  }

  function stepCard(s) {
    var extra = "";
    var state = s.status;
    if (s.key === "licence") {
      state = s.shown || (s.status === "licensed" ? "licensed" : "waiting on licence");
      extra = "<p>Proof " + esc(s.proof_link || "not set") + "</p><p>Order " + esc(s.esl_order_number || "not set") + "</p><p>PDF " + esc(s.licence_pdf_url || "not set") + "</p><p>Folder " + esc(s.drive_folder_url || "not set") + "</p><p>Original: " + esc(s.original_title || "not set") + "</p><p>Writers: " + esc(s.original_writers || "not known") + " · Publisher: " + esc(s.original_publisher || "not known") + "</p>" + (s.flag_reason ? "<p>Flag: " + esc(s.flag_reason) + "</p>" : "") + "<p>Only the Licence bot or Nova can mark this, after Luke says yes for this song. HQ does not take or send payment. The licence is paid outside HQ, and this page only records it.</p>";
    }
    return '<article class="wsstep' + (s.status === "blocked" ? " blocked" : "") + '"><h3>' + esc(s.label) + '</h3><p>' + esc(s.owner_bot || s.owner) + " · " + esc(state) + "</p>" + (s.note ? "<p>" + esc(s.note) + "</p>" : "") + extra + "</article>";
  }
  function labelHtml(v) {
    var genres = v.genres || [];
    var blocks = genres.map(function (g) {
      var aliases = (g.aliases || []).map(function (a) { return "<li>" + esc(a.name || "Main alias — name not set") + (a.main ? " (main)" : "") + (a.s4a ? "" : " · no S4A access yet") + "</li>"; }).join("") || "<li>No alias yet.</li>";
      var rel = (g.releases || []).map(function (r) {
        return '<article class="wscard"><h3>' + esc(r.title) + "</h3><p>" + esc(r.date) + " · cover</p><div class=\"wssteps\">" + r.steps.map(stepCard).join("") + "</div></article>";
      }).join("") || '<p>No cover releases yet. Add one when the audio, the artwork and the canvas are ready. Label releases are covers only.</p>';
      var pl = g.playlist || { name: "", url: "", owner_bot: "", status: "not set up" };
      var st = g.stats || {};
      return '<section class="wscard"><h2>' + esc(g.name) + "</h2><h3>Aliases</h3><ul>" + aliases + "</ul>" +
        '<form data-act="add_alias"><input type="hidden" name="genre" value="' + esc(g.name) + '">' + field("Another alias", "name", "text", "artist name") + go("Add alias") + '<p class="ferr" hidden></p></form>' +
        "<h3>Playlist</h3><p>Name: " + esc(pl.name || "not set") + "</p><p>Link: " + esc(pl.url || "not set") + "</p><p>Owner: " + esc(pl.owner_bot || "not set") + '</p><p>Status: ' + esc(pl.status) + "</p><p>A playlist bot will fill this later. It is not set up.</p>" +
        "<h3>Covers</h3>" + rel +
        '<form data-act="create_release"><input type="hidden" name="genre" value="' + esc(g.name) + '">' + field("Cover title", "title", "text") + field("Release day", "date", "date") + go("Add cover") + '<p class="ferr" hidden></p></form>' +
        "<h3>Numbers</h3><p>Releases: " + esc(st.releases) + "</p><p>Spend: " + esc(money(st.spend)) + "</p><p>Streams: " + esc(st.streams) + "</p>" +
        ((g.trends || []).length ? "<h3>Trends</h3><ul>" + g.trends.map(function (t) { return "<li>" + esc(t.date) + " · " + esc(t.direction) + " · " + esc(t.note || "") + "</li>"; }).join("") + "</ul>" : "<h3>Trends</h3><p>No trend recorded yet. Add a source, a date and whether it is rising or falling.</p>") +
        "</section>";
    }).join("");
    var research = (v.research || []).length ? "<ul>" + v.research.map(function (r) { return "<li>" + esc(r.name) + (r.score == null ? "" : " · " + esc(r.score)) + "</li>"; }).join("") + "</ul>" : "<p>No candidate genres yet. Add a name, a score and a note.</p>";
    var nWord = function (n, one, many) { var x = Number(n); return (isFinite(x) ? x : (n == null ? "not reported" : n)) + " " + (x === 1 ? one : many); };
    return needs(v) + '<div class="wscard"><h2>Numbers</h2><p>' + esc(nWord(v.numbers.genres, "genre", "genres")) + " · " + esc(nWord(v.numbers.releases, "cover", "covers")) + "</p><p>" + esc(v.payments) + "</p></div>" + team(v) + blocks +
      '<form class="wscard" data-act="add_genre"><h2>Add genre</h2>' + field("Genre", "name", "text", "a genre to add") + go("Add genre") + '<p class="ferr" hidden></p></form>' +
      '<form class="wscard" data-act="research"><h2>Genre research</h2>' + field("Name", "name", "text") + field("Score", "score", "text", "0 to 100") + field("Notes", "notes", "text") + field("Source", "source", "url", "https://") + go("Add candidate") + '<p class="ferr" hidden></p></form>' +
      research;
  }

  function cardControl(attr, id) {
    return [].find.call(document.querySelectorAll("[" + attr + "]"), function (node) { return node.getAttribute(attr) === id; });
  }
  function sendChoice(id, choice, text) {
    if (!id || saving[id] || notice || !last || last.sample || !window.HQ || HQ.sample || !HQ.postJSON) return;
    if (choice === "edit" && (!text || !text.trim())) {
      errors[id] = "Enter a reply first."; redraw(); return;
    }
    var epoch = session;
    saving[id] = true; delete errors[id]; redraw();
    function fail(msg) {
      if (epoch !== session) return;
      delete saving[id]; errors[id] = msg; redraw();
    }
    HQ.postJSON("/api/staff/card", { id: id, choice: choice, text: text || "" }).then(function (res) {
      if (epoch !== session) return;
      if (!res || res.s !== 200 || !res.j || !res.j.ok) {
        fail((res && res.j && res.j.error) || "Could not confirm. Check the latest requests before trying again.");
        return;
      }
      delete saving[id]; delete drafts[id]; delete errors[id];
      if (editing === id) editing = "";
      if (openCard === id) openCard = "";
      if (last && last.auto) {
        ["needsYou", "held"].forEach(function (key) {
          if (Array.isArray(last.auto[key])) last.auto[key] = last.auto[key].filter(function (x) { return x.id !== id; });
        });
      }
      invalidate(); redraw(); need();
    }, function () { fail("Connection lost. Refresh to check whether the reply was saved."); });
  }
  function bind(root, sample) {
    if (sample) [].forEach.call(root.querySelectorAll("#wsNeeds .dacts button, #wsNeeds .aedit button, #wsNeeds textarea"), function (el) { el.disabled = true; });
    if (!root.querySelectorAll) return;
    [].forEach.call(root.querySelectorAll("form"), function (form) {
      if (sample) {
        [].forEach.call(form.querySelectorAll("input,select,button"), function (el) { el.disabled = true; });
        var p = document.createElement("p"); p.textContent = "Sample: nothing is saved."; form.appendChild(p); return;
      }
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var data = { workspace: current, action: form.getAttribute("data-act") };
        [].forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.value; });
        var err = form.querySelector(".ferr");
        var send = window.HQ && window.HQ.postJSON ? window.HQ.postJSON("/api/staff/workspace", data) : Promise.resolve({ s: 0, j: {} });
        send.then(function (res) {
          if (!res || res.s >= 400 || (res.j && res.j.error)) { if (err) { err.hidden = false; err.textContent = (res.j && res.j.error) || "Could not save that."; } return; }
          load(true);
        });
      });
    });
  }

  [].forEach.call(document.querySelectorAll("#wsSwitch [data-ws]"), function (b) {
    b.tabIndex = b.getAttribute("data-ws") === sel ? 0 : -1;
    if (focused && b.getAttribute("data-ws") === "badscandal") {
      b.hidden = true;
      b.tabIndex = -1;
      return;
    }
    if (focused && b.getAttribute("data-ws") === "accounts") b.textContent = "Farm";
    b.addEventListener("click", function () { apply(b.getAttribute("data-ws")); });
    b.addEventListener("keydown", function (ev) {
      if (ev.altKey || ev.metaKey || ev.ctrlKey || ev.isComposing || ev.defaultPrevented) return;
      var key = ev.key;
      if (["Home", "End", "ArrowLeft", "ArrowRight"].indexOf(key) < 0) return;
      var tabs = [].filter.call(document.querySelectorAll("#wsSwitch [data-ws]"), function (node) {
        return !node.hidden && !node.disabled && node.getAttribute("aria-disabled") !== "true";
      });
      var at = tabs.indexOf(b);
      if (at < 0) return;
      ev.preventDefault();
      var to = key === "Home" ? 0 : key === "End" ? tabs.length - 1 :
        (at + (key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length;
      tabs[to].click();
      tabs[to].focus({ preventScroll: true });
    });
  });
  /* a refresh ended (the 5 minutes, the button): the workspace on screen is read again, quietly. Not the refresh
     HQ opened with: the workspace was asked for during it (askedAt is not before its start). */
  document.addEventListener("hq:refreshed", function (ev) {
    if (current === "badscandal") return;
    var d = (ev && ev.detail) || {};
    if (typeof d.startedAt === "number" && askedAt >= d.startedAt) return;
    behind = true;
    need();
  });
  document.addEventListener("click", function (ev) {
    if (ev.target.closest && ev.target.closest("[data-wsretry]")) { need(); return; }
    var ed = ev.target.closest && ev.target.closest("[data-wsedits]");
    if (ed && window.HQEdits && window.HQEdits.go) { window.HQEdits.go(ed.getAttribute("data-wsedits"), ed.getAttribute("data-wspreset") || "", ed.getAttribute("data-wsto") || ""); return; }
    var go = ev.target.closest && ev.target.closest("[data-wsgo]");
    if (go) { var to = $(go.getAttribute("data-wsgo")); if (to && to.scrollIntoView) to.scrollIntoView({ block: "start" }); return; }
    var a = ev.target.closest && ev.target.closest("[data-wsopen],[data-wschoice],[data-wssave]");
    if (!a || current === "badscandal") return;
    if (a.hasAttribute("data-wsopen")) { openCard = a.getAttribute("data-wsopen"); redraw(); return; }
    if (!last || notice || last.sample || (window.HQ && window.HQ.sample)) return;
    var id = a.getAttribute("data-wsid") || a.getAttribute("data-wssave");
    if (!id || saving[id]) return;
    if (a.getAttribute("data-wschoice") === "edit") { editing = id; openCard = id; redraw(); return; }
    if (a.hasAttribute("data-wssave")) {
      var box = cardControl("data-wsedit", id);
      sendChoice(id, "edit", box ? box.value : "");
      return;
    }
    if (a.getAttribute("data-wschoice") === "yes" || a.getAttribute("data-wschoice") === "no") sendChoice(id, a.getAttribute("data-wschoice"));
  });
  var saved = "badscandal";
  try { saved = localStorage.getItem(KEY) || "badscandal"; } catch (e) {}
  /* 8 Dec 2026: "farm" (saved before the rename) opens Content, which kept its key */
  /* 8 Dec 2026: a saved "label" opens BADSCANDAL while Label is hidden (and the saved choice is put right) */
  if (focused) {
    var mark = document.querySelector(".hdr .mark");
    if (mark) { mark.setAttribute("href","#content"); mark.setAttribute("aria-label","HQ Content"); }
    if ($("farmNav")) $("farmNav").setAttribute("aria-label","Content and Farm");
    apply(focusTab(saved));
  } else if (saved === "label" && !LABEL_ON) { try { localStorage.setItem(KEY, "badscandal"); } catch (e) {} }
  else if (!(window.HQShell && window.HQShell.linked) && (saved === "farm" || saved === "accounts" || saved === "label")) apply(saved);
  if (window.addEventListener) window.addEventListener("hashchange", function () {
    if (focused) { apply(focusTab(sel)); return; }
    if (current !== "badscandal" && window.HQShell && window.HQShell.tabFromHash && window.HQShell.tabFromHash()) apply("badscandal");
  });
  /* every script has run (this one runs before js/hq-edits.js): now the workspace on screen, if any, is read */
  var boot = function () { booted = true; need(); };
  if (document.readyState === "complete") boot(); else document.addEventListener("DOMContentLoaded", boot);
})();
