/* BADSCANDAL / Social Farm / Label (18 Nov 2026). The last choice is remembered on this device.
   BADSCANDAL is the dashboard as it is. Farm and Label draw their own Needs you, numbers and team.
   Sample mode can look, and it does not save. */
(function () {
  "use strict";
  var KEY = "bs_hq_ws";
  /* need(): js/hq-edits.js calls it when the Farm | Edits switch shows the Farm side (30 Nov 2026) */
  /* 6 Dec 2026 (Social Farm UI overhaul): redraw() and data() for the Farm's Today and Pages (js/hq-edits.js), which hold
     this script's parts: Needs you (#fmNeedsSlot), the numbers (#fmFarmNums), the accounts, posts and team (#fmFarmHand) */
  window.HQWorkspace = { current: function () { return current; }, need: function () { need(); }, redraw: function () { redraw(); }, data: function () { return last; } };
  var $ = function (id) { return document.getElementById(id); };
  var current = "badscandal";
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
    current = name === "farm" || name === "label" ? name : "badscandal";
    document.body.classList.toggle("ws-on", current !== "badscandal");
    /* 6 Dec 2026 (Social Farm UI overhaul): the Farm's own look and chrome hang off body.ws-farm, so Label stays as it is */
    document.body.classList.toggle("ws-farm", current === "farm");
    [].forEach.call(document.querySelectorAll("#wsSwitch [data-ws]"), function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-ws") === current ? "true" : "false");
    });
    try { localStorage.setItem(KEY, current); } catch (e) {}
    /* Social Farm › Edits (js/hq-edits.js, 25 Nov 2026) follows the switch */
    try { document.dispatchEvent(new CustomEvent("hq:ws", { detail: current })); } catch (e) {}
    if (window.HQShell) window.HQShell.show((location.hash || "#today").replace(/^#/, "").split("/")[0] || "today");
    if (current === "badscandal") { if ($("wsBody")) $("wsBody").innerHTML = ""; drawnFor = ""; last = null; return; }
    need();
  }

  /* one request per workspace at a time; an answer for a workspace Luke has since left is dropped */
  /* where a message goes: Label's body, or the Farm's Needs you slot */
  function msgTo(html) {
    if (current !== "farm") { var b = $("wsBody"); if (b) b.innerHTML = html; return; }
    ["fmNeedsSlot", "fmFarmHand"].forEach(function (id) { var el = $(id); if (el && !last) el.innerHTML = html; });
  }
  function load(silent) {
    var body = $("wsBody");
    if (!body) return;
    var ws = current;
    if (asking === ws) return;
    asking = ws; askedAt = Date.now(); behind = false;
    if (!silent && ws !== "farm") body.innerHTML = '<p>Loading…</p>';
    var sample = window.HQ && window.HQ.sample;
    var url = "/api/staff/workspace?ws=" + ws + (sample ? "&sample=1" : "");
    var ask = window.HQ && window.HQ.getJSON ? window.HQ.getJSON(url) : fetch(url, { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); });
    ask.then(function (res) {
      if (asking === ws) asking = "";
      if (ws !== current) return;
      if (!res || res.s === 401) { behind = true; msgTo("<p>Sign in to see this workspace.</p>"); return; }
      if (!res.j || res.j.workspace !== current) { behind = true; msgTo("<p>" + esc(res.j && res.j.error || "Could not load this workspace.") + "</p>"); return; }
      last = res.j; drawnFor = ws;
      redraw();
    }).catch(function () { if (asking === ws) asking = ""; if (ws !== current) return; behind = true; msgTo("<p>Could not load this workspace.</p>"); });
  }
  /* draw the answer already here (a card opened, its Edit box): nothing is asked */
  function redraw() {
    var body = $("wsBody"), sample = window.HQ && window.HQ.sample;
    if (!body || !last || last.workspace !== current) return;
    if (last.workspace === "farm") {
      /* 6 Dec 2026 (UI overhaul): the Farm's parts go where Today and Pages put their slots; wsBody stays empty */
      var parts = farmParts(last);
      [["fmNeedsSlot", parts.needs], ["fmFarmNums", parts.nums], ["fmFarmHand", parts.hand]].forEach(function (x) {
        var el = $(x[0]); if (!el || !x[1]) return;
        el.innerHTML = x[1]; bind(el, !!last.sample || sample);
      });
      return;
    }
    body.innerHTML = labelHtml(last);
    bind(body, !!last.sample || sample);
  }

  function stack(list, topOpen) {
    return (list || []).map(function (c, i) {
      var open = openCard ? openCard === c.id : (topOpen && i === 0);
      var money = c.money_at_risk && c.amount != null ? " · " + c.currency + " " + c.amount : "";
      var link = /^https:\/\//.test(c.link || "") ? '<p class="dmeta"><a href="' + esc(c.link) + '">' + esc(c.link) + "</a></p>" : "";
      return '<article class="dcard astack' + (open ? " open" : "") + '"><button class="astackbtn" type="button" data-wsopen="' + esc(c.id) + '"><b>' + esc(c.owner_bot || c.owner) + "</b> " + esc(c.preview || c.text) + esc(money) + "</button>" +
        '<div class="abody"' + (open ? "" : " hidden") + "><p>" + esc(c.text) + "</p>" +
        (c.recipient ? "<p>To " + esc(c.recipient) + "</p>" : "") + link +
        (c.deadline ? '<p class="dmeta">' + esc(c.deadline) + "</p>" : "") +
        '<p class="drec">' + esc(c.line) + "</p>" +
        '<div class="dacts"><button class="sendbtn" type="button" data-wschoice="yes" data-wsid="' + esc(c.id) + '">Yes</button>' +
        '<button class="copybtn" type="button" data-wschoice="no" data-wsid="' + esc(c.id) + '">No</button>' +
        '<button class="copybtn" type="button" data-wschoice="edit" data-wsid="' + esc(c.id) + '">Edit</button></div>' +
        (editing === c.id ? '<div class="aedit"><textarea class="fld" rows="4" maxlength="600" data-wsedit="' + esc(c.id) + '">' + esc(c.text) + '</textarea><button class="sendbtn" type="button" data-wssave="' + esc(c.id) + '">Save this version</button></div>' : "") +
        '<p class="ferr" data-wserr="' + esc(c.id) + '" hidden></p></div></article>';
    }).join("");
  }
  function needs(v) {
    var auto = v.auto || { header: "0 need you · nothing at risk", needsYou: [], held: [], waitingOnOthers: [] };
    var cards = auto.needsYou || [];
    if (current === "farm") return farmNeedsHtml(v, auto, cards);
    var h = '<div class="wscard" id="wsNeeds"><h2>Needs you</h2><p class="dhead">' + esc(auto.header || "0 need you · nothing at risk") + "</p>";
    h += stack(cards, true);
    if (auto.quiet && auto.held && auto.held.length) h += '<p class="dnone">Quiet hours until 08:00. These wait.</p>' + stack(auto.held, false);
    if (v.needs && v.needs.length) h += "<ul>" + v.needs.map(function (n) { return "<li>" + esc(n.text) + "</li>"; }).join("") + "</ul>";
    else if (!cards.length && !(auto.held && auto.held.length)) h += '<p class="dnone">Nothing is waiting on you.</p>';
    /* 25 Nov 2026 (Luke): what waits on the bots is not on Needs you */
    return h + "</div>";
  }
  /* 6 Dec 2026 (Social Farm UI overhaul, review A1-A3): the Farm's Needs you. The header counts everything under it (the
     server's farmNeeds), the cards held for the morning fold under "Waiting for 08:00", an account line says where to
     look, and the sample says why the buttons are off. Label's Needs you is the one above, as it was. */
  function farmNeedsHtml(v, auto, cards) {
    var held = auto.quiet && auto.held ? auto.held : [], lines = v.needs || [];
    var n = typeof auto.count === "number" ? auto.count : cards.length + held.length + lines.length;
    /* 6 Dec 2026 (fix round, review re-check #9, #13): a plain section with the mono label like the rest of the Farm
       (it was a card holding cards) */
    var h = '<section class="fmsec" id="wsNeeds"><h2 class="t-lbl">Needs you</h2><p class="dhead">' + esc(auto.header || n + " need you · nothing at risk") + "</p>";
    if ((v.sample || (window.HQ && window.HQ.sample)) && (cards.length || held.length)) h += '<p class="dnone">Sample: Yes, No and Edit are off.</p>';
    h += stack(cards, true);
    if (held.length) h += '<details class="fold fmheld"><summary>Waiting for 08:00 · ' + held.length + "</summary>" + stack(held, false) + "</details>";
    /* each line says where it is fixed: a low style -> Make more on it, a red edit -> where it waits, an account -> Accounts */
    h += lines.map(function (x) {
      var id = String(x.id || ""), btn = /^low:/.test(id) ? '<button type="button" class="copybtn" data-wsedits="make" data-wspreset="' + esc(id.slice(4)) + '">Make more</button>'
        : /^red:/.test(id) ? '<button type="button" class="copybtn" data-wsedits="waiting" data-wsto="post-' + esc(id.slice(4)) + '">See it</button>' /* 6 Dec 2026 (fix round): that edit */ : '<button type="button" class="copybtn" data-wsedits="pages" data-wsto="wsAccounts">See accounts</button>';
      return '<p class="fmrow"><span>' + esc(x.text) + "</span>" + btn + "</p>";
    }).join("");
    if (!n) h += '<p class="dnone">Nothing is waiting on you.</p>';
    return h + "</section>";
  }
  function plural(n, one, many) { var x = Number(n); return (isFinite(x) ? x : (n == null ? "not reported" : n)) + " " + (x === 1 ? one : many); }
  function team(v) {
    return '<div class="wscard"><h2>Team</h2><ul>' + v.team.map(function (t) { return "<li><b>" + esc(t.name) + "</b> — " + esc(t.role) + "</li>"; }).join("") + "</ul></div>";
  }

  /* 6 Dec 2026 (UI overhaul): the Farm side as parts for Today (Needs you) and Pages (numbers; recorded by hand + team).
     The forms stay behind their + folds. */
  function farmParts(v) {
    var roll = v.rollups || {};
    var songs = (roll.viewsPerSong || []).map(function (s) { return "<li><span>" + esc(s.song) + "</span><b>" + esc(plural(s.views, "view", "views")) + "</b></li>"; }).join("");
    var nums = '<div class="wscard fmnums"><p class="fmbig">' + esc(plural(v.numbers.accounts, "account", "accounts")) + " · " + esc(plural(v.numbers.posts, "post", "posts")) + " · " + esc(plural(v.numbers.views, "view", "views")) + '</p><p class="dmeta">Recorded by hand below.</p>' +
      (songs ? '<h3 class="fmh3">Views per song</h3><ul class="edrows">' + songs + "</ul>" : "") + "</div>";
    return { needs: needs(v), nums: nums, hand: handHtml(v) };
  }
  /* the Farm side's accounts and posts (recorded by hand), each with its form behind a + fold, then the team folded */
  function handHtml(v) {
    var accounts = v.accounts || [], posts = v.posts || [];
    var list = accounts.length ? accounts.map(function (a) {
      return '<article class="wscard fmacc"><p class="fmacch"><b>@' + esc(a.handle) + '</b><span class="fmpill s-' + esc(/^(active)$/.test(a.status) ? "ok" : /^(paused)$/.test(a.status) ? "warn" : "bad") + '">' + esc(a.status) + "</span></p>" +
        '<p class="dmeta">' + esc(a.platform) + " · " + esc(a.niche || "no niche yet") + " · songs: " + esc((a.songs || []).join(", ") || "none recorded") + " · owner " + esc(a.owner || "not set") + (a.created ? " · since " + esc(a.created) : "") + "</p></article>";
    }).join("") : '<p class="dnone">No other accounts. Record a TikTok, Instagram or YouTube page that already posts using our audio.</p>';
    var postList = posts.length ? '<ul class="edrows">' + posts.map(function (p) {
      return "<li><span>@" + esc(p.handle) + " · " + esc(p.song) + " · " + esc(p.contentType || "post") + "</span><b>" + esc(p.views == null ? "views not read" : plural(p.views, "view", "views")) + "</b><i>" + esc(p.date) + "</i></li>";
    }).join("") + "</ul>" : '<p class="dnone">No posts recorded yet. A post needs the account, the day, the song and the numbers you could read.</p>';
    var accountForm = '<form class="wscard" data-act="add_account"><h3>Record an account</h3><p>' + esc(v.recording) + "</p>" +
      '<label>Platform<select name="platform"><option>TikTok</option><option>Instagram</option><option>YouTube</option></select></label>' +
      field("Handle", "handle", "text", "without the @") + field("Niche", "niche", "text", "what it posts") + field("Songs", "songs", "text", "our songs, separated by commas") +
      field("Owner", "owner", "text", "person or bot") + '<label>Health<select name="status"><option>active</option><option>paused</option><option>restricted</option><option>banned</option></select></label>' +
      field("Created", "created", "date") + go("Record account") + '<p class="ferr" hidden></p></form>';
    var postForm = '<form class="wscard" data-act="add_post"><h3>Record a post</h3>' +
      field("Account", "account", "text", "the handle") + field("Date", "date", "date") + field("Song", "song", "text", "which of our songs") +
      field("Content type", "contentType", "text", "clip, photo, duet") + field("Views", "views", "text") + field("Likes", "likes", "text") +
      field("Shares", "shares", "text") + field("Saves", "saves", "text") + field("Follows", "follows", "text") + field("Link", "link", "url", "https://") +
      go("Record post") + '<p class="ferr" hidden></p></form>';
    return '<h3 class="fmh3" id="wsAccounts">Other accounts</h3>' + list + '<details class="fold"><summary>+ Record an account</summary>' + accountForm + "</details>" +
      '<h3 class="fmh3">Posts</h3>' + postList + '<details class="fold"><summary>+ Record a post</summary>' + postForm + "</details>" +
      '<details class="fold"><summary>Team</summary>' + team(v) + "</details>";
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

  function sendChoice(id, choice, text) {
    if (window.HQ && window.HQ.sample) return;
    var send = window.HQ && window.HQ.postJSON ? window.HQ.postJSON("/api/staff/card", { id: id, choice: choice, text: text || "" }) : Promise.resolve({ s: 0, j: {} });
    send.then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) { editing = ""; openCard = ""; load(true); return; }
      var p = document.querySelector('[data-wserr="' + id + '"]');
      if (p) { p.hidden = false; p.textContent = (res && res.j && res.j.error) || "Couldn't save that."; }
    }, function () {
      var p = document.querySelector('[data-wserr="' + id + '"]');
      if (p) { p.hidden = false; p.textContent = "No connection. Nothing was sent."; }
    });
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
    b.addEventListener("click", function () { apply(b.getAttribute("data-ws")); });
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
    var ed = ev.target.closest && ev.target.closest("[data-wsedits]");
    if (ed && window.HQEdits && window.HQEdits.go) { window.HQEdits.go(ed.getAttribute("data-wsedits"), ed.getAttribute("data-wspreset") || "", ed.getAttribute("data-wsto") || ""); return; }
    var go = ev.target.closest && ev.target.closest("[data-wsgo]");
    if (go) { var to = $(go.getAttribute("data-wsgo")); if (to && to.scrollIntoView) to.scrollIntoView({ block: "start" }); return; }
    var a = ev.target.closest && ev.target.closest("[data-wsopen],[data-wschoice],[data-wssave]");
    if (!a || current === "badscandal") return;
    if (a.hasAttribute("data-wsopen")) { openCard = a.getAttribute("data-wsopen"); redraw(); return; }
    if (window.HQ && window.HQ.sample) return;
    var id = a.getAttribute("data-wsid") || a.getAttribute("data-wssave");
    if (a.getAttribute("data-wschoice") === "edit") { editing = id; openCard = id; redraw(); return; }
    if (a.hasAttribute("data-wssave")) {
      var box = document.querySelector('[data-wsedit="' + id + '"]');
      sendChoice(id, "edit", box ? box.value : "");
      return;
    }
    if (a.getAttribute("data-wschoice") === "yes" || a.getAttribute("data-wschoice") === "no") sendChoice(id, a.getAttribute("data-wschoice"));
  });
  var saved = "badscandal";
  try { saved = localStorage.getItem(KEY) || "badscandal"; } catch (e) {}
  if (saved === "farm" || saved === "label") apply(saved);
  /* every script has run (this one runs before js/hq-edits.js): now the workspace on screen, if any, is read */
  var boot = function () { booted = true; need(); };
  if (document.readyState === "complete") boot(); else document.addEventListener("DOMContentLoaded", boot);
})();
