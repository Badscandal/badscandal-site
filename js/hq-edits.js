/* Social Farm › Edits (25 Nov 2026). The edit machine's screens: Review (watch, approve, reject, undo;
   how it's learning folds in at the top), Make (ask the cloud for movie dialogue edits), Jobs.
   28 Nov 2026 (Luke): simpler; movie edits only (romance first); a rejected card gets a red border. Server: /api/edits/* (netlify/functions/edits.mjs).
   Shown only in the Social Farm workspace, behind the Farm | Edits switch. Phone first: 44 px targets.
   ?sample=1 shows made-up edits and saves nothing.
   2 Dec 2026 (the Mac mini worker, Plan 1 "Doorbell"): when the overview says mode "mac", Make shows the Mac mini
   light, a "Made by" choice (Opus 5 ticked, Fable 5, Half and half), Claude's login warning and the estimate in
   minutes on the Mac mini; after Make the jobs are read every 2 s for 30 s. Review checks for new edits once a
   minute (only while HQ has the focus and was touched in the last 5 minutes) and only offers them ("N new edits · tap to load"); the card never names the model (Luke judges blind).
   How it's learning gains By model, By reference and By film.
   2 Dec 2026 (Luke: "add the option to cancel edits, if we trigger the wrong one"; mac-worker/CANCEL.md): an open
   job's card has a Cancel button that asks first, inline ("Cancel this job? Edits already in Review stay." Yes,
   cancel / Keep it). Yes posts cancel {job}; the card shows the answer's words, then the jobs are read every 2 s
   for 30 s so "Cancelling…" turns into "Cancelled" by itself. Edits already in Review stay.
   2 Dec 2026 (Luke: "remove all the options for why we reject it we must only type why"): Reject opens one box,
   "Why? (be specific: which moment, what's wrong)", and can't be sent empty. Approve stays one tap; "Approve with a
   note" opens an optional "What did you like?" box. Up to 1000 characters. No preset reason buttons anywhere.
   3 Dec 2026 (Luke: "no bots will ever take anything from the google drive folder"): a fourth tab, Ready to post. The
   Mac mini uploads every approved edit into HQ, stripped of every tag (mac-worker/READY-TO-POST.md); here Luke watches
   its preview, taps Download (the file comes in 3 MiB pieces, the most a function can answer, checked against its
   sha256), then "Save to phone" (the share sheet with the file, so it lands in Photos; a plain download where the
   phone can't share files), then answers "Saved to your phone?". Yes hides it at once and, after a 2-minute Undo, HQ
   deletes it and moves its Drive files to 3 Used. Make (same day): Song, Style type (Romantic first: Look, Tone,
   Genre, Couple only), Language, How many, Made by.
   5 Dec 2026 (Luke: "yes they can log the was it posted, start with c"; spec
   docs/superpowers/specs/2026-12-05-hq-style-banks-design.md): six tabs, Review · Ready to post · Posted · Make · Jobs ·
   Set up. A STYLE (code: preset) is a saved set of Make's options inside a FAMILY ("Movie edits"); Make starts from
   "Which style are you filling?" and locks what the style sets. Review and Jobs cards say [Style]. Ready to post is one
   CONTENT BANK per style: whoever posts is the person logged in ("Posting as Lilian"; 5 Dec 2026, separate logins:
   it was a Luke / Lilian choice remembered on the device, bs_hq_poster) and picks the page (only that family's pages; picked for you when there is one); Take moves the edit out of the bank for
   everyone, then the download starts. "Taken, not saved yet" keeps Saved? Yes / Download again / Put it back. Posted
   shows each page's takes: amber Downloaded, a green tick per platform a bot matched (with its link), light green when
   the page only posted that day, red 48 h after the take with nothing seen. Set up adds, edits and retires styles and
   pages. A style below its low-stock line says so in amber on every tab ("Make more" opens Make on it).
   5 Dec 2026 additions (spec §13). Luke: "i think nothing should be deleted from the HQ until that edit is confirmed as
   posted for that song a download should still be avaialbe in case we miss it, so for instance posted to ig and not
   tiktok it should be held until it's also posted there. and then it's green". "Taken, waiting to be posted" holds
   every taken edit (said saved or not) until it is posted on every platform its take waits for: each card says where it
   was seen ("Posted on Instagram · waiting for TikTok"), keeps Download again, Saved? Yes (a marker, with its 2-minute
   Undo; the card stays), Put it back, and "Mark posted on <Platform>" (asks first; for a post no bot could match).
   Posted offers the same mark. Warming up (Luke: "right now it's warming up, so we won't be posting there
   yet"): Set up's page form has "Still warming up: not posting here yet" under each handle; the list and Posted say
   "TikTok warming up"; the take says "Post on Instagram only: TikTok is warming up." */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var TAB_KEY = "bs_hq_farmtab", SUB_KEY = "bs_hq_editstab";
  var state = { pgOpen: {}, adding: "", af: null, rp: null, accArm: "", thrBusy: "", pgFlash: "", sub: "review", post: "ready", overview: null, review: null, scores: null, decided: {}, shown: 12, sound: "", busy: false, allArm: 0, why: "", like: "", fresh: null, follow: 0, jcancel: "", jbusy: "", jerr: null, posts: null, dl: {},
    /* 5 Dec 2026 (style banks): the bank shown, who is posting, the page picked per edit, a take on its way, the line
       above the bank, the put-back asking, Posted's answer, Set up's answer and its two forms */
    bank: "", pick: {}, sortPick: {}, taking: {}, readyMsg: "", pbArm: "", track: null, setup: null, sf: null, pf: null, suArm: "", suMsg: null, suErr: "", suBusy: false,
    /* 5 Dec 2026 (hold until posted): the "Mark posted on <platform>" asking ("<edit>|<platform>") and one on its way */
    markArm: "", marking: "" };
  var observer = null;
  var NOTE_MIN = 5; /* the server's NOTE_MIN (netlify/lib/edits.mjs): a reject needs a few words */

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
      var done = function () { asking[path] = null; };
      asking[path] = get(path);
      asking[path].then(done, done);
    }
    return asking[path];
  }
  /* is Review on screen: Social Farm is the workspace, Review is the area picked (6 Dec 2026: it was the Edits side), the
     page is in front */
  function shown() { var b = $("editsBody"); return inFarm() && state.sub === "review" && !!b && !b.hidden && !document.hidden; }
  function post(path, body) {
    if (window.HQ && window.HQ.postJSON) return window.HQ.postJSON(api(path), body);
    return Promise.resolve({ s: 0, j: {} });
  }
  function when(iso) {
    var t = Date.parse(iso || "");
    if (!t) return "";
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    if (m < 60 * 24) return Math.round(m / 60) + " h ago";
    return Math.round(m / 1440) + (Math.round(m / 1440) === 1 ? " day ago" : " days ago");
  }
  function inFarm() { return !!(window.HQWorkspace && window.HQWorkspace.current() === "farm"); }

  /* ---------- the Farm's own navigation (6 Dec 2026, Social Farm UI overhaul) ----------
     Luke: "its a clusterfuck right now very confusing to navigate". The Farm | Edits switch and the six Edits tabs (three
     stacked rows of the same lavender pills) are gone. The Farm has its own bottom bar (desktop: the left rail), the same
     look as BADSCANDAL's: Today · Review · Post · Make · Pages. state.sub is the area; Post has three parts, Ready ·
     Waiting · Done (state.post). What moved where:
       Farm side (Needs you)              -> Today (with the Mac mini light and three tiles)
       Ready to post / Posted             -> Post › Ready + Waiting (the held edits) / Post › Done
       Jobs                               -> under Make
       Set up + the Farm side's accounts, posts, numbers, team, and How it's learning -> Pages
     Old saved values open the right place: bs_hq_editstab "ready" -> Post › Ready, "posted" -> Post › Done, "jobs" -> Make
     (at its jobs), "setup" -> Pages; bs_hq_farmtab "farm" -> Today. */
  /* 6 Dec 2026 (Pages round; Luke: "daily is unnecessary in here i think the accounts should be one and separate pages
     and styles"): Today is gone (four of its five blocks repeated what Make, Post and the badges show; its bots' cards
     are at the top of Review), and Styles is its own area. Review is the default. Old saved values: today and the old
     Farm side -> Review, pages and setup -> Pages, anything unknown -> Review. */
  var AREAS = [["review", "Review"], ["post", "Post"], ["make", "Make"], ["pages", "Pages"], ["styles", "Styles"]];
  var POSTS3 = [["ready", "Ready"], ["waiting", "Waiting"], ["done", "Done"]];
  var POST_KEY = "bs_hq_posttab";
  var LEGACY = { ready: ["post", "ready"], posted: ["post", "done"], jobs: ["make", ""], setup: ["pages", ""], today: ["review", ""], farm: ["review", ""] };
  function areaWord(a) { var x = AREAS.filter(function (y) { return y[0] === a; })[0]; return x ? x[1] : ""; }
  /* an area (or an old tab name) to [area, post part] */
  function placeOf(v) {
    if (AREAS.some(function (a) { return a[0] === v; })) return [v, ""];
    if (/^(waiting|done)$/.test(v || "")) return ["post", v];
    return LEGACY[v] || null;
  }
  function saveArea() {
    try { localStorage.setItem(SUB_KEY, state.sub); localStorage.setItem(TAB_KEY, "edits"); localStorage.setItem(POST_KEY, state.post); } catch (e) {}
  }
  /* go to an area (and a Post part); to = an element id to bring into view once it is drawn */
  function setArea(v, part, to) {
    var pl = placeOf(v) || ["review", ""];
    var was = state.sub;
    if (pl[0] !== was) state.suMsg = null; /* 6 Dec 2026 (Pages fix round): a status line stays in the area it was said in */
    state.sub = pl[0];
    if (part || pl[1]) state.post = part || pl[1];
    if (v === "jobs") to = to || "edJobs";
    if (to === "fmLearn") state.learnOpen = true; /* 6 Dec 2026 (fix round): it stays open when the scores land */
    /* 6 Dec 2026 (fix round): an edit to show (Today's "See it") is marked for a few seconds */
    if (to && /^post-/.test(to)) { state.flash = to.slice(5); clearTimeout(state.flashT); state.flashT = setTimeout(function () { state.flash = ""; var f = document.querySelector(".fmflash"); if (f) f.classList.remove("fmflash"); }, 4000); }
    saveArea();
    stopVideos();
    /* 6 Dec 2026 (fix round, review re-check #11): Ready · Waiting · Done switch with what is already here (the lists are
       minutes fresh, the refresh keeps them so); only a first visit asks */
    var have = was === "post" && state.sub === "post" && state.posts && !state.posts.error && state.track && !state.track.error;
    draw(); if (!have) loadSub(); navMark();
    if (was !== state.sub || !to) { try { window.scrollTo(0, 0); } catch (e) {} }
    if (to) bringIn(to, 0);
  }
  function bringIn(id, tries) {
    var el = $(id);
    if (el && el.scrollIntoView) { if (el.tagName === "DETAILS") el.open = true; el.scrollIntoView({ block: /^post-/.test(id) ? "center" : "start" }); return; }
    if ((tries || 0) < 10) setTimeout(function () { bringIn(id, (tries || 0) + 1); }, 250);
  }
  /* the bar's current item and its badges */
  function navMark() {
    [].forEach.call(document.querySelectorAll("#farmNav [data-farea]"), function (b) {
      if (b.getAttribute("data-farea") === state.sub) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    navBadges();
  }
  /* 6 Dec 2026 (review N3, persona 14): a count is not an error. Review's count is accent (waiting on you); Post's is red
     only when something is overdue (nothing seen 48 h after it was taken), else a quiet count of what is ready. */
  function badge(id, n, kind, label) {
    var c = $(id);
    if (!c) return;
    c.textContent = n ? String(n) : "";
    c.hidden = !n;
    c.className = "nbadge fmb-" + kind;
    if (label && n) c.setAttribute("aria-label", label); else c.removeAttribute("aria-label");
  }
  function navBadges() {
    var red = missingCount();
    /* 6 Dec 2026 (Pages round): Review counts the bots' cards too (they are at its top now); Pages has a red dot when a
       page needs a look (banned, restricted, paused, overdue), Styles an amber one when a style is low */
    var W = window.HQWorkspace, bots = W && W.botCount ? W.botCount() : 0, rv = reviewCount() + bots;
    badge("editsCount", rv, "acc", reviewCount() + " to review" + (bots ? ", " + bots + " from the bots" : ""));
    /* 6 Dec 2026 (Pages fix round): a count or nothing; red when a page is banned, restricted or overdue, amber when only
       paused */
    var su = state.setup, rows = su && !su.error ? pagesRows() : [];
    var bad = rows.filter(function (r) { return r.tone === "bad"; }).length, look = needsLook(rows), low = lowList().length;
    badge("fmPagesDot", look, bad ? "red" : "warn", look + (look === 1 ? " page needs a look" : " pages need a look"));
    badge("fmStylesDot", low, "warn", low + (low === 1 ? " style is low" : " styles are low"));
    /* 6 Dec 2026 (fix round, review re-check #2): one Waiting number everywhere (bar, Post's part, Today's tile): how
       many edits wait to be posted, in a quiet badge; overdue is a red dot on it and said as its own count */
    var held = heldCount(), el = $("fmPostCount");
    badge("fmPostCount", held, "neu", held + " waiting to be posted" + (red ? ", " + red + " overdue" : ""));
    if (el && el.classList) el.classList.toggle("fm-late", !!(held && red));
  }
  function applyTab() {
    var on = inFarm();
    var body = $("editsBody"), ws = $("wsBody");
    if (!body) return;
    body.hidden = !on;
    if (ws) ws.hidden = on;
    var nav = $("farmNav"); if (nav) nav.hidden = !on;
    if (on) load(); else stopVideos();
    navMark();
  }
  function reviewCount() { return Array.isArray(state.review) ? state.review.filter(function (it) { return !state.decided[it.id]; }).length : 0; }
  function loadCount() {
    once("review").then(function (res) {
      if (res && res.s === 200 && res.j && res.j.items) { state.review = res.j.items; count(); }
    }).catch(function () {});
  }
  function count() {
    navBadges();
    var h = $("edHeadN"); if (h && state.sub === "review") h.textContent = headText();
  }
  /* does the Farm's own Needs you / numbers (js/hq-workspaces.js) have a place on screen: Today or Pages */
  /* 6 Dec 2026 (Pages round): Review (the bots' cards) and Pages (the recorded accounts, numbers, team) */
  function wantsWs() { return inFarm() && (state.sub === "review" || state.sub === "pages") && !!$("editsBody") && !$("editsBody").hidden; }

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
    /* the badges on the bar: Review's count, Post's (ready, or red when something is overdue) */
    if (state.sub !== "post" && state.sub !== "pages") { loadPosts(); loadTracking(); }
    /* 6 Dec 2026 (Pages re-review #4): the styles and pages (small) on every area, so the Pages and Styles counts on the
       bar show without opening them */
    if (state.sub !== "pages" && state.sub !== "styles") loadSetup();
    if (state.sub !== "review" && !state.review) loadCount();
  }
  function loadSub() {
    var sub = state.sub;
    if (sub === "review") {
      once("review").then(function (res) { state.review = res && res.s === 200 ? res.j.items || [] : { error: (res && res.j && res.j.error) || "Couldn't read the review list." }; count(); if (state.sub === "review") draw(); },
        /* no answer at all: say so instead of "Loading the edits…" for ever (a list already here stays) */
        function () { if (!state.review) { state.review = { error: "No connection. Try again in a moment." }; if (state.sub === "review") draw(); } });
    }
    if (sub === "review" || sub === "styles" || sub === "pages") once("scores").then(function (res) { state.scores = res && res.s === 200 ? res.j : null; learnPatch(); if (state.sub === "pages") { var nm = $("fmFarmNums"); if (nm) nm.innerHTML = numbersHtml(); } }, function () {});
    if (sub === "post" || sub === "pages") { loadPosts(); loadTracking(); }
    if (sub === "pages" || sub === "styles") loadSetup();
    if (sub === "pages") askMe();
    if (sub === "make") loadDl();
    if (sub === "make") once("jobs").then(function (res) { if (res && res.s === 200 && state.overview && !state.overview.error) { state.overview.jobs = res.j.jobs; } drawJobs(); }, function () {});
    /* Review and Pages draw the workspace's own parts (the bots' cards; the accounts, numbers, team) */
    if (sub === "review" || sub === "pages") wsDraw();
  }
  function wsDraw() { var W = window.HQWorkspace; if (W && W.need) W.need(); if (W && W.redraw) W.redraw(); }

  /* ---------- drawing ---------- */
  function missingCount() { var t = state.track; return t && t.counts && !t.error ? Number(t.counts.missing) || 0 : 0; }
  /* the low-stock lines: Ready to post's answer when it is here (fresher), else the overview's */
  function lowList() {
    var p = state.posts, ov = state.overview;
    if (p && Array.isArray(p.low)) return p.low;
    return ov && Array.isArray(ov.low) ? ov.low : [];
  }
  function lowHtml(list) {
    return (list || []).map(function (x) {
      return '<p class="edlowline" role="status"><span><b aria-hidden="true">⚠</b> ' + esc(x.text) + '</span><button type="button" class="copybtn" data-elowmake="' + esc(x.presetId) + '">Make more</button></p>';
    }).join("");
  }
  /* Post's three parts, each with its count (Waiting's is red only when something is overdue) */
  function postSegHtml() {
    var held = heldCount(), red = missingCount();
    return '<div class="fmseg" role="tablist" aria-label="Post">' + POSTS3.map(function (x) {
      var n = x[0] === "ready" ? readyCount() : x[0] === "waiting" ? held : 0;
      var late = x[0] === "waiting" && red;
      return '<button type="button" role="tab" data-fpost="' + x[0] + '" aria-selected="' + (state.post === x[0]) + '">' + esc(x[1]) +
        (n ? ' <span class="fmcount fmb-neu' + (late ? " fm-late" : "") + '"' + (late ? ' aria-label="' + n + " waiting, " + red + ' overdue"' : "") + ">" + n + "</span>" : "") + "</button>";
    }).join("") + "</div>";
  }
  function heldCount() { var p = state.posts; return p && Array.isArray(p.taken) ? p.taken.length : 0; }
  /* the area's title and the notes above it */
  function topHtml() {
    var ov = state.overview, sub = state.sub, who = poster();
    /* 6 Dec 2026 (Pages round): "Posting as" is said on Post (Today is gone); Pages and Styles say how they are doing */
    var subline = sub === "review" ? '<p class="vsub" id="edHeadN">' + esc(headText()) + "</p>"
      : sub === "post" && who ? '<p class="vsub">Posting as <b>' + esc(who) + "</b></p>"
      : sub === "pages" ? '<p class="vsub" id="fmPagesHead">' + esc(pagesHead()) + "</p>"
      : sub === "styles" ? '<p class="vsub">' + esc(stylesHead()) + "</p>" : "";
    var h = '<div class="vhead fmhead"><h1>' + esc(areaWord(sub)) + "</h1>" + subline + "</div>";
    if (sub === "post") h += postSegHtml();
    if (sample()) h += '<p class="ednote">Sample: made-up edits, no video, nothing is saved.</p>';
    if (ov && ov.drive && !ov.drive.ok) h += '<p class="ednote edwarn">' + esc(ov.drive.why) + "</p>";
    if (ov && ov.error) h += '<p class="ednote edwarn">' + esc(ov.error) + "</p>";
    /* 6 Dec 2026 (Social Farm UI overhaul, review N5): the low-stock line only where "Make more" makes sense (Today lists
       it under Needs you) */
    /* 6 Dec 2026 (fix round): the low line is on Make (and in Today's Needs you); on Ready the bank chip's "low" says it */
    /* 6 Dec 2026 (Pages fix round): not on Styles, where the low style's card (sorted first) says it once */
    if (sub === "make") h += lowHtml(lowList());
    return h;
  }
  function draw() {
    var body = $("editsBody");
    if (!body) return;
    stopVideos();
    body.innerHTML = '<div id="edTop">' + topHtml() + '</div><div id="edMain" class="fm-' + esc(state.sub) + '">' + mainHtml() + "</div>" +
      '<p class="edlive" id="edLive" aria-live="polite"></p>';
    if (state.sub === "review") watchVideos(body);
    if (state.sub === "make") estimate();
    if (state.sub === "review" || state.sub === "pages") { var W = window.HQWorkspace; if (W && W.redraw) W.redraw(); }
    navMark();
  }
  function drawTop() { var top = $("edTop"); if (top) top.innerHTML = topHtml(); navBadges(); }
  /* 30 Nov 2026 (speed): the overview landed. With the list of edits already on the page only the notes above
     it are drawn again: drawing the whole side again made every preview a new <video>, so a video that was
     loading (1 to 2 MB each) was dropped and asked for a second time. */
  function drawOverview() {
    var top = $("edTop");
    if (state.sub === "review" && top && document.querySelector("#editsBody .edgrid")) { drawTop(); patchLines(); return; }
    draw();
  }
  /* 6 Dec 2026 (Pages round): the bots' Yes / No / Edit cards (Today's one job of its own) come first, in #fmBotsSlot
     (js/hq-workspaces.js fills it; it is empty when no card needs you) */
  function reviewHtml() { return '<div id="fmBotsSlot">' + botsHtml() + "</div>" + reviewList(); }
  function botsHtml() { var W = window.HQWorkspace; return W && W.botsHtml ? W.botsHtml() : ""; }
  /* ---------- Review by genre (7 Dec 2026, Luke: "in the review category lets set it up that we can review by genre") ----------
     A row of chips over the cards: All · Romance · Drama · Female power · Girl Power (BR) (· Other), only the genres
     with edits waiting, each with its count; no row when only one genre is waiting. A chip shows that genre's edits
     only, and "Approve all N on screen" acts on what is shown. The choice is kept on the phone (GENRE_KEY) through a
     refresh and every decision; when its genre has nothing left waiting, Review goes back to All. The genre is the
     server's (netlify/lib/edits.mjs reviewGenre); a card from an older answer is filed here by the same rule. */
  var GENRE_KEY = "bs_hq_review_genre";
  var GENRE_LIST = [["romance", "Romance"], ["drama", "Drama"], ["femalepower", "Female power"], ["girlpowerbr", "Girl Power (BR)"]];
  function genreOf(it) {
    var g = it && it.genre, r = (it && it.recipe) || {};
    var known = function (k) { return GENRE_LIST.some(function (x) { return x[0] === k; }); };
    if (known(g)) return g;
    if (known(r.genre)) return r.genre;
    if (r.style === "stock-badgirl") return "femalepower";
    if (r.style === "gp-line") return "girlpowerbr";
    return "other";
  }
  /* pure: the chips (genres with edits waiting, in Make's order, Other last), the genre in force and the cards it shows.
     `decided` = the cards already approved or rejected (they keep their place while their Undo lasts, but aren't counted) */
  function reviewByGenre(items, decided, sel, labels) {
    items = Array.isArray(items) ? items : []; decided = decided || {};
    var n = {};
    items.forEach(function (it) { if (!decided[it.id]) { var g = genreOf(it); n[g] = (n[g] || 0) + 1; } });
    var chips = GENRE_LIST.concat([["other", "Other"]]).filter(function (x) { return n[x[0]]; }).map(function (x) {
      return { key: x[0], label: (x[0] !== "other" && labelIn(labels, x[0])) || x[1], n: n[x[0]] };
    });
    if (chips.length < 2) chips = [];
    var on = sel && sel !== "all" && chips.some(function (c) { return c.key === sel; }) ? sel : "all";
    var total = 0; chips.forEach(function (c) { total += c.n; });
    return { chips: chips, sel: on, total: total, items: on === "all" ? items : items.filter(function (it) { return genreOf(it) === on; }) };
  }
  function readGenre() { try { return localStorage.getItem(GENRE_KEY) || "all"; } catch (e) { return "all"; } }
  function saveGenre(g) { state.genre = g; try { localStorage.setItem(GENRE_KEY, g); } catch (e) {} }
  /* the view in force; a genre left with nothing waiting goes back to All (only once the list is here and holds edits) */
  function genreView() {
    var items = Array.isArray(state.review) ? state.review : [];
    if (state.genre == null) state.genre = readGenre();
    var v = reviewByGenre(items, state.decided, state.genre, state.overview && state.overview.genres);
    if (v.sel !== state.genre && items.length) saveGenre(v.sel);
    return v;
  }
  function genreHtml(v) {
    v = v || genreView();
    if (!v.chips.length) return "";
    var chip = function (key, label, n) {
      return '<button type="button" class="edbank' + (v.sel === key ? " on" : "") + '" data-egenre="' + esc(key) + '" aria-pressed="' + (v.sel === key) + '"><span>' + esc(label) + '</span><b class="edbn">' + n + "</b></button>";
    };
    return '<div class="edbanks edgenres" role="group" aria-label="Review by genre">' + chip("all", "All", v.total) + v.chips.map(function (c) { return chip(c.key, c.label, c.n); }).join("") + "</div>";
  }
  /* after a decision: the counts change in place; a genre just emptied draws Review again (on All) */
  function genrePatch() {
    var before = state.genre, v = genreView();
    if (v.sel !== before && state.sub === "review" && !state.busy) { draw(); return; }  /* Approve all draws once at its end */
    var el = $("edGenres"); if (el) el.innerHTML = genreHtml(v);
  }
  function setGenre(g) {
    saveGenre(g || "all"); state.shown = 12; state.allArm = 0;
    draw();
  }
  function reviewList() {
    var items = state.review;
    if (!items) return '<p class="ednote">Loading the edits…</p>';
    if (items.error) return '<p class="ednote edwarn">' + esc(items.error) + "</p>";
    if (!items.length) return '<div class="wscard"><p>Nothing to review. Make some edits, and they land here ' + (mac() ? "when the Mac mini has made them" : "when the cloud has made them") + ".</p></div>" + '<div id="edNew">' + newHtml() + "</div>";
    var gv = genreView();
    var open = gv.items.filter(function (it) { return !state.decided[it.id] || state.decided[it.id].undoUntil > Date.now(); });
    var list = open.slice(0, state.shown);
    var pending = list.filter(function (it) { return !state.decided[it.id]; });
    var h = '<div id="edNew">' + newHtml() + "</div>";
    h += '<div id="edGenres">' + genreHtml(gv) + "</div>";
    h += '<div class="edgrid">' + list.map(card).join("") + "</div>";
    if (open.length > list.length) h += '<button type="button" class="copybtn edmore" data-emore="1">Show ' + Math.min(12, open.length - list.length) + " more</button>";
    h += '<div id="edAll">' + allHtml(pending.length) + "</div>";
    /* 6 Dec 2026 (UI overhaul): How it's learning lives in Pages › Numbers; one line here opens it */
    return h + '<div id="edLearnLink">' + learnLinkHtml() + "</div>";
  }
  /* 6 Dec 2026 (Social Farm UI overhaul, review R6 + persona): "Approve all on screen" was the loudest button on Review
     and a second tap 4 s later approved a dozen edits. It is a secondary button now and asks in a row of its own:
     Approve all N (primary) or Cancel; nothing times out under the thumb. */
  function allHtml(n) {
    if (n == null) n = onScreen().length;
    if (n < 2) return "";
    if (state.allArm) return '<div class="fmconfirm" role="group" aria-label="Approve all"><p class="edq">Approve all ' + n + ' edits on screen? Each one can still be undone for a while.</p><div class="edacts">' +
      '<button type="button" class="sendbtn" data-eallyes="1"' + (state.busy ? " disabled" : "") + ">Approve all " + n + '</button><button type="button" class="fm-text" data-eallno="1">Cancel</button></div></div>';
    return '<button type="button" class="copybtn edall" data-eall="1"' + (state.busy ? " disabled" : "") + ">Approve all " + n + " on screen…</button>";
  }
  /* the waiting cards on screen: the genre's (7 Dec 2026: Approve all acts on what is shown, never a hidden genre) */
  function onScreen() { return genreView().items.filter(function (it) { return !state.decided[it.id]; }).slice(0, state.shown); }
  function allPatch() { var el = $("edAll"); if (el) el.innerHTML = allHtml(); }
  function learnLinkHtml() {
    var s = state.scores;
    if (!s || s.error || !s.total) return "";
    return '<button type="button" class="fm-text fmlearnlink" data-farea="styles" data-fto="fmLearn">' + (s.rate == null ? "—" : esc(s.rate) + "%") + " approved · see how it's learning ›</button>";
  }
  /* How it's learning (was the Scores tab): one line, tap for the detail */
  function learnHtml() {
    var s = state.scores;
    if (!s) return '<p class="ednote">Loading…</p>';
    if (s.error || !s.total) return '<p class="dnone">No decisions yet.</p>';
    return '<details class="fold edlearn" id="fmLearn"' + (state.learnOpen || state.sub === "styles" ? " open" : "") /* open by default in Styles, its report (6 Dec 2026) */ + '><summary>How it\'s learning: ' + (s.rate == null ? "—" : esc(s.rate) + "%") + " approved · " + esc(s.total) + " decisions</summary>" + scoresHtml(s) + "</details>";
  }
  function learnPatch() { var el = $("edLearn"); if (el) el.innerHTML = learnHtml(); var k = $("edLearnLink"); if (k) k.innerHTML = learnLinkHtml(); }
  /* 2 Dec 2026: new edits found by the minute's check wait behind one button, so nothing moves under Luke's thumb */
  function mac() { return !!(state.overview && state.overview.mode === "mac"); }
  function newCount() {
    if (!state.fresh || !Array.isArray(state.review)) return 0;
    var have = {};
    state.review.forEach(function (it) { have[it.id] = 1; });
    return state.fresh.filter(function (it) { return !have[it.id]; }).length;
  }
  function newHtml() {
    var n = newCount();
    return n ? '<button type="button" class="copybtn ednew" data-enew="1">' + n + (n === 1 ? " new edit · tap to load" : " new edits · tap to load") + "</button>" : "";
  }
  /* Each check is a function call + a Drive list (Plan 1's call budget), so it runs only while HQ has the focus
     and Luke touched it in the last 5 minutes: a window left open behind others asks nothing. */
  var lastTouch = Date.now();
  ["pointerdown", "keydown", "wheel", "touchstart", "focus"].forEach(function (ev) { window.addEventListener(ev, function () { lastTouch = Date.now(); }, { passive: true, capture: true }); });
  function checkNew() {
    if (!shown() || state.sub !== "review" || !Array.isArray(state.review) || sample()) return;
    if (!document.hasFocus() || Date.now() - lastTouch > 5 * 60000) return;
    once("review").then(function (res) {
      if (!res || res.s !== 200 || !res.j || !res.j.items) return;
      state.fresh = res.j.items;
      var el = $("edNew");
      if (el) el.innerHTML = newHtml();
    }, function () {});
  }
  function headText() {
    /* 6 Dec 2026 (UI overhaul, review R1): just the number ("newest first · tap a video for sound" was said every time) */
    var n = Array.isArray(state.review) ? reviewCount() : 0;
    /* 6 Dec 2026 (Pages fix round): the same number as the bar's badge (edits + the bots' cards) */
    var W = window.HQWorkspace, bots = W && W.botCount ? W.botCount() : 0, tail = bots ? " · " + bots + " from the bots" : "";
    return n ? n + " to review" + tail : Array.isArray(state.review) ? (bots ? bots + " from the bots" : "Nothing to review") : "";
  }
  function cardClass(it) {
    var d = state.decided[it.id];
    var wide = it.recipe && it.recipe.style === "movie-flow" ? " wide" : "";  /* 6 Dec 2026: a flow edit is 16:9 */
    return "edcard" + wide + (d ? " done " + (d.choice === "approve" ? "ok" : "no") : "");
  }
  /* Luke's words, shortened for the card's result line (the whole note is saved) */
  function short(t) { t = String(t || ""); return t.length > 90 ? t.slice(0, 89) + "…" : t; }
  /* The buttons under a card: Approve (one tap) / Reject (opens the "Why?" box, typed only), "Approve with a note"
     (optional words), then the result with Undo. */
  function acts(it) {
    var d = state.decided[it.id];
    if (d) {
      /* 6 Dec 2026 (UI overhaul, persona): the decision is said in big letters on its own line, its note under it, and
         Undo beside it, so a decided card can't be mistaken for one still waiting */
      return '<div class="eddecided"><p class="edstate" role="status">' + (d.choice === "approve" ? "✓ Approved" : "✗ Rejected") + (d.saving ? '<span class="edsaving"> · saving…</span>' : "") + (d.sample ? '<span class="edsaving"> · sample, not saved</span>' : "") + "</p>" +
        (d.saving ? "" : '<button type="button" class="copybtn" data-eundo="' + esc(it.id) + '">Undo</button>') + "</div>" +
        (d.note ? '<p class="ednoteq">' + esc(short(d.note)) + "</p>" : "");
    }
    if (state.why === it.id) {
      /* 6 Dec 2026 (UI overhaul, persona): one clear "Send reject" (it read as a second Reject), a short placeholder that
         fits a phone, Back as plain text */
      return '<label class="edq" for="ednote-' + esc(it.id) + '">Why? Which moment, what\'s wrong</label><textarea class="ednotein" id="ednote-' + esc(it.id) + '" data-enotefor="' + esc(it.id) + '" maxlength="1000" rows="3" placeholder="e.g. at 0:09 the song cuts in early"></textarea>' +
        '<div class="edacts"><button type="button" class="fm-danger" data-enote="' + esc(it.id) + '">Send reject</button><button type="button" class="fm-text" data-ecancel="1">Back</button></div>';
    }
    if (state.like === it.id) {
      return '<p class="edq">What did you like? (optional)</p><textarea class="ednotein" data-elikefor="' + esc(it.id) + '" maxlength="1000" rows="2" placeholder="e.g. the pause before the drop"></textarea>' +
        '<div class="edacts"><button type="button" class="edok" data-elike="' + esc(it.id) + '">Approve</button><button type="button" class="fm-text" data-ecancel="1">Back</button></div>';
    }
    return '<div class="edacts"><button type="button" class="edok" data-eok="' + esc(it.id) + '">Approve</button><button type="button" class="edno" data-eno="' + esc(it.id) + '">Reject</button></div>' +
      '<button type="button" class="edlikebtn fm-text" data-elikeopen="' + esc(it.id) + '">Approve with a note</button>';
  }
  function card(it) {
    var vid = it.preview && it.preview.id
      ? '<video muted loop playsinline preload="none" data-src="' + esc("/api/edits/preview/" + it.preview.id) + '" data-eid="' + esc(it.id) + '"></video><span class="edsound" aria-hidden="true">' + (state.sound === it.id ? "Sound on" : "Muted") + "</span>"
      : '<div class="edblank">' + (sample() ? "Sample: no video" : "Preview not made") + "</div>";
    return '<article class="' + cardClass(it) + '" id="ed-' + esc(it.id) + '"><div class="edvid" data-etap="' + esc(it.id) + '">' + vid + "</div>" +
      /* 6 Dec 2026 (UI overhaul, review R2): the style pill and the song stay in view; how it was made (font, grade,
         clips) and the caption are behind Details */
      '<p class="edline">' + lineHtml(it) + "</p>" + (it.recipe && it.recipe.hook && it.recipe.hook.text ? '<p class="edhook">“' + esc(String(it.recipe.hook.text).replace(/^[“"]+|[”"]+$/g, "")) + "”</p>" : "") +
      (cardLine(it).rest || (it.recipe && it.recipe.post) ? '<details class="fold eddet"><summary>Details</summary>' + (cardLine(it).rest ? '<p class="edsmall">' + esc(cardLine(it).rest) + "</p>" : "") +
        (it.recipe && it.recipe.post ? '<p class="edcaption"><span>Post caption:</span> ' + esc(String(it.recipe.post)) + "</p>" : "") + "</details>" : "") +
      '<div class="edfoot">' + acts(it) + '</div><p class="ferr" data-eerr="' + esc(it.id) + '" hidden></p></article>';
  }
  /* 5 Dec 2026 (style banks): "[Movie edits 1] " in front of a card's line ("[Unsorted] " for an edit from before styles).
     6 Dec 2026 (UI overhaul, review R2): a pill, no brackets; an edit from before styles says "No style yet" */
  function styleTag(name) { return name ? (name === "Unsorted" ? '<b class="edtag is-none">No style yet</b> ' : '<b class="edtag">' + esc(name) + "</b> ") : ""; }
  /* 6 Dec 2026 (fix round, review re-check #1): what Luke judges an edit by stays on the card: the song's title (never
     its slug), the film and the mood; only how it was made (style variant, hook, grade, clips, opener) goes behind
     Details. The server's line (recipeLine) starts with the film for scene edits and with the song's slug for the
     others, so the card is built from the recipe, and the line's leftover parts are the details. */
  function toneWord(k) {
    var ov = state.overview || {};
    return labelIn(ov.tones, k) || labelIn(ov.moods, k) || (k ? String(k).charAt(0).toUpperCase() + String(k).slice(1) : "");
  }
  function cardLine(it) {
    var r = it.recipe || {}, line = String(it.line || ""), parts = line ? line.split(" · ") : [];
    if (!r.style || (!r.song && !r.film)) return { head: line, rest: "" };
    var low = function (x) { return String(x || "").toLowerCase(); };
    var film = r.film ? (parts.filter(function (p) { return low(p) === low(filmWord(r.film)); })[0] || filmWord(r.film)) : "";
    var tone = r.tone ? toneWord(r.tone) : "";
    var drop = [low(r.song), low(film), low(tone), low(songTitle(r.song))];
    var rest = parts.filter(function (p) { return drop.indexOf(low(p)) < 0; });
    return { head: [r.song ? songTitle(r.song) : "", film, tone].filter(Boolean).join(" · "), rest: rest.join(" · ") };
  }
  function lineHtml(it) { return styleTag(it.presetName) + esc(cardLine(it).head); }
  /* the song titles come with the overview, which can land after the list: then only the lines are written again
     (the videos are left alone) */
  function patchLines() {
    (Array.isArray(state.review) ? state.review : []).forEach(function (it) {
      var el = $("ed-" + it.id), ln = el && el.querySelector(".edline");
      if (ln) ln.innerHTML = lineHtml(it);
    });
  }
  /* Redraw ONE card (its border and buttons) without touching the others, so their videos keep playing. */
  function patch(id) {
    var el = $("ed-" + id), it = (state.review || []).filter(function (x) { return x.id === id; })[0];
    count();
    if (!el || !it) return;
    el.className = cardClass(it);
    var foot = el.querySelector(".edfoot");
    if (foot) foot.innerHTML = acts(it);
    var err = el.querySelector("[data-eerr]");
    if (err) { err.hidden = true; err.textContent = ""; }
    var head = $("edHeadN");
    if (head) head.textContent = headText();
    allPatch();
    genrePatch();
  }

  /* ---------- Make (3 Dec 2026 overhaul; mac-worker/MAKE-OVERHAUL.md + MAKE-UI-RESEARCH.md) ----------
     Luke: "make the category force the song" (Love You + Heartbreak was off vibe) and "once you select the song and
     genre of edit, it then asks for edit style". One page, phone first: Mood tiles -> Song cards -> Genre chips ->
     Edit style cards -> that style's options -> How many -> Made by, with a Make bar pinned to the bottom. A section
     opens when the one before it has an answer; an answered one folds to one line ("Mood · Sensual ›", tap to change).
     A song that doesn't fit the mood stays visible, grey, with its reason; exactly one fitting song is picked for you.
     Every list comes from the overview (moods, songMoods, genres, editStyles, captions, worker.styles,
     worker.library): nothing here names a song or a mood. The server checks every pair again (the page is a help). */
  var LAST_KEY = "hq.make.last";
  /* 6 Dec 2026 (Pages round, persona): the look was also called "Dialogue scene", the edit style's name; it is the
     subtitle card */
  var LOOKS = [["dialogue", "Subtitle card", "the film's subtitles on a card, then the song"], ["glow", "Full screen", "the scene fills the screen, glowing words, cut on the beat"], ["both", "Both", "they take turns"],
    /* 7 Dec 2026: Retro film (movie-retro). The 4th item is the word the Mac mini must list in its poll's styles before
       the look is offered (like an edit style's needsWorker) */
    ["retro", "Retro film", "the scene in a rounded vintage-TV window, grain and scratches, italic words appearing one by one", "retro"]];
  var SECS = [["mood", "Mood"], ["song", "Song"], ["genre", "Genre"], ["style", "Edit style"]];
  function lookStyles(look) { return look === "both" ? ["movie-dialogue", "movie-glow"] : [look === "glow" ? "movie-glow" : look === "retro" ? "movie-retro" : "movie-dialogue"]; }
  /* the looks offered: a look the Mac mini hasn't said it can make is left out, unless it is the one already set (keep) */
  function looksFor(ov, keep) {
    var can = (ov && ov.worker && ov.worker.styles) || [];
    return LOOKS.filter(function (l) { return !l[3] || can.indexOf(l[3]) >= 0 || l[0] === keep; });
  }
  function lookRow(look) { return LOOKS.filter(function (l) { return l[0] === look; })[0] || LOOKS[0]; }
  /* 7 Dec 2026 (Luke's rule): the moods a song takes in one edit style (the overview's editStyles carry songMoods: Dialogue
     scene + Love You is Sexy only), and the style's own words when it narrows that song and the mood is out */
  function styleSongMoods(ov, slug, esKey) {
    var es = (ov.editStyles || []).filter(function (x) { return x.key === esKey; })[0], all = moodsOf(ov, slug);
    var per = es && es.songMoods;
    return own(per, slug) && Array.isArray(per[slug]) ? per[slug].filter(function (x) { return all.indexOf(x) >= 0; }) : all;
  }
  function styleSongWhy(ov, slug, esKey, mood) {
    var es = (ov.editStyles || []).filter(function (x) { return x.key === esKey; })[0];
    if (!es || !own(es.songMoods, slug) || !mood || styleSongMoods(ov, slug, esKey).indexOf(mood) >= 0) return "";
    return es.songRule || (es.short || es.label) + " doesn't take this song with a " + mood + " mood";
  }
  function own(o, k) { return !!o && typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k); }
  function keyIn(list, k) { return (list || []).some(function (x) { return x.key === k; }); }
  function labelIn(list, k) { var x = (list || []).filter(function (y) { return y.key === k; })[0]; return x ? x.label : ""; }
  function moodsOf(ov, slug) { var sm = ov.songMoods || {}; return own(sm, slug) && Array.isArray(sm[slug]) ? sm[slug] : []; }
  /* 6 Dec 2026 (fix round): a song with no moods says what to do (its moods are set in HQ's code, netlify/lib/moods.mjs) */
  function moodWords(list) { return list.length ? (list.length === 1 ? list[0] : list.slice(0, -1).join(", ") + " or " + list[list.length - 1]) + " only" : "no moods set yet (ask for its moods to be added)"; }
  function clampN(v, ov) { var n = parseInt(v, 10), max = (ov && ov.maxEdits) || 50; return isNaN(n) ? 10 : Math.max(1, Math.min(max, n)); }
  /* 5 Dec 2026 (style banks): a style's renderer looks back to Make's Look ("both" when it has the two) */
  function lookOf(styles) {
    styles = styles || [];
    var d = styles.indexOf("movie-dialogue") >= 0, g = styles.indexOf("movie-glow") >= 0, r = styles.indexOf("movie-retro") >= 0;
    return d && g ? "both" : g ? "glow" : r ? "retro" : "dialogue";
  }
  /* the styles Make offers: the overview's, retired ones left out; null = an overview from before styles */
  function livePresets(ov) { return ov && Array.isArray(ov.presets) ? ov.presets.filter(function (p) { return p && !p.retired; }) : null; }
  /* Everything Make shows, worked out from the overview and Luke's picks (mk). Pure: no page, no storage.
     5 Dec 2026 (style banks): with styles in the overview, Make starts from one; its mood, genre, edit style, look,
     captions and Couple only come from the style (mk's own picks of those are ignored), so only the song and the
     details are asked. An overview without a styles list (from before the change) keeps the free Make: the server
     then refuses with its own sentence ("Pick which style you're filling first. (Reload HQ…)"). */
  function makeModel(ov, mk) {
    ov = ov || {}; mk = mk || {};
    var presets = livePresets(ov), preset = presets ? presets.filter(function (p) { return p.id === mk.preset; })[0] || null : null;
    if (preset) {
      var pf = preset.fields || {};
      mk = { song: mk.song, n: mk.n, model: mk.model, lang: mk.lang, mood: pf.mood, genre: pf.genre, style: pf.editStyle, look: lookOf(pf.styles), caption: pf.caption || mk.caption, couple: pf.couple !== false };
    }
    /* 6 Dec 2026: a style with no song (Girl Power (BR)): no mood, no song, its own language */
    var nsx = preset ? (ov.editStyles || []).filter(function (x) { return x.key === (preset.fields || {}).editStyle && x.noSong; })[0] || null : null;
    var songs = ov.songs || [], lib = (ov.worker && ov.worker.library) || {}, can = (ov.worker && ov.worker.styles) || [];
    var moods = (ov.moods || []).filter(function (m) { return songs.some(function (s) { return moodsOf(ov, s.slug).indexOf(m.key) >= 0; }); });
    var mood = keyIn(moods, mk.mood) ? mk.mood : "";
    /* 7 Dec 2026: with a style picked, its edit style may narrow a song (Luke's rule: a Dialogue scene takes Love You with
       Sexy only); the song stays grey with the rule's words */
    var presetEs = preset ? (preset.fields || {}).editStyle : "";
    var rows = songs.map(function (s) {
      var ms = moodsOf(ov, s.slug), ok = !!mood && ms.indexOf(mood) >= 0;
      var rule = ok && presetEs ? styleSongWhy(ov, s.slug, presetEs, mood) : "";
      if (rule) return { slug: s.slug, title: s.title, moods: styleSongMoods(ov, s.slug, presetEs), ok: false, why: s.title + " · " + rule };
      return { slug: s.slug, title: s.title, moods: ms, ok: ok, why: ok ? "" : s.title + " · " + moodWords(ms) };
    });
    var fit = rows.filter(function (r) { return r.ok; });
    var song = !mood ? "" : fit.some(function (r) { return r.slug === mk.song; }) ? mk.song : fit.length === 1 ? fit[0].slug : "";
    var n = clampN(mk.n, ov);
    var genres = (ov.genres || []).map(function (g) {
      var l = own(lib, g.key) ? lib[g.key] : null, free = l && typeof l.freeTonight === "number" ? l.freeTonight : null;
      return { key: g.key, label: g.label, note: g.note || "", left: free != null && free < 2 * n ? free : null };
    });
    var genre = keyIn(genres, mk.genre) ? mk.genre : "";
    var styles = (ov.editStyles || []).filter(function (es) { return !genre || (es.genres || []).indexOf(genre) >= 0; }).map(function (es) {
      var soon = !!es.needsWorker && can.indexOf(es.needsWorker) < 0;
      var why = soon ? "Coming soon" : mood && (es.moods || []).indexOf(mood) < 0 ? (es.short || es.label) + " isn't made for a " + mood + " mood" : "";
      /* 7 Dec 2026 (Luke's rule): the free Make picks the song before the edit style, so the style says it */
      if (!why && song) why = styleSongWhy(ov, song, es.key, mood);
      return { key: es.key, label: es.label, short: es.short || es.label, hint: es.hint || "", options: es.options || [], styles: es.styles || [], ok: !why, soon: soon, why: why };
    });
    var es = genre ? styles.filter(function (s) { return s.key === mk.style && s.ok; })[0] || null : null;
    /* 7 Dec 2026: a look the Mac can't make yet (Retro film) isn't offered by the free Make; a style keeps its own look
       and says it is blocked below */
    var look = looksFor(ov, preset ? mk.look : "").some(function (l) { return l[0] === mk.look; }) ? mk.look : "dialogue";
    var caps = ov.captions || [];
    var caption = keyIn(caps, mk.caption) ? mk.caption : (caps[0] && caps[0].key) || "lyrics";
    var model = keyIn(ov.models, mk.model) ? mk.model : "opus5";
    var lang = nsx ? nsx.lang : keyIn(ov.langs, mk.lang) ? mk.lang : "en";
    var missing = !mood ? "Pick a mood" : !song ? "Pick a song" : !genre ? "Pick a genre" : !es ? "Pick a style" : "";
    /* with styles: the style first; a style no song fits, or one the Mac can't make yet, says so */
    var blocked = "";
    if (presets) {
      var want = preset ? styles.filter(function (s) { return s.key === (preset.fields || {}).editStyle; })[0] : null;
      if (preset && !mood && !nsx) blocked = "No song is set for " + (labelIn(ov.moods, (preset.fields || {}).mood) || "this style's mood") + " yet, so " + preset.name + " can't be made.";
      else if (preset && want && !want.ok) blocked = want.soon ? want.label + " is coming soon: the Mac mini can't make it yet." : want.why + ".";
      else if (preset && want && want.options.indexOf("look") >= 0 && looksFor(ov, "").every(function (l) { return l[0] !== look; })) blocked = lookRow(look)[1] + " is coming soon: the Mac mini can't make it yet.";
      missing = !preset ? (presets.length ? "Pick a style" : "Make a style first") : blocked ? "Can't make this style yet" : !song && !nsx ? "Pick a song" : !genre || !es ? "Can't make this style yet" : "";
    }
    var title = (rows.filter(function (r) { return r.slug === song; })[0] || {}).title || "";
    var styleWord = !es ? "" : es.key === "dialogue" ? (look === "both" ? "Dialogue + Full screen" : look === "glow" ? "Full screen" : look === "retro" ? "Retro film" : "Dialogue scene") : es.short;
    var summary = preset ? [String(n), title, preset.name].filter(Boolean).join(" · ")
      : [String(n), title, labelIn(moods, mood), labelIn(genres, genre), styleWord, es && es.options.indexOf("caption") >= 0 ? labelIn(caps, caption) : ""].filter(Boolean).join(" · ");
    return { moods: moods, mood: mood, songs: rows, song: song, genres: genres, genre: genre, styles: styles, style: es ? es.key : "", es: es, look: look, caption: caption,
      couple: mk.couple !== false, n: n, model: model, lang: lang, missing: missing, summary: summary, title: title,
      presets: presets, preset: preset, blocked: blocked, styleWord: styleWord, nsx: nsx };
  }
  /* A pick. Something that no longer fits is cleared and said in amber, never swapped silently. */
  function pick(ov, mk, name, value) {
    mk.warn = ""; mk.why = ""; mk.open = "";
    if (name === "n") { mk.n = clampN(value, ov); return mk; }
    if (name === "couple") { mk.couple = !!value; return mk; }
    mk[name] = value;
    var m = makeModel(ov, mk);
    /* 5 Dec 2026: another style: a song that doesn't fit its mood is cleared and said, as with a mood */
    if (name === "preset" && mk.song && m.song !== mk.song) {
      var was = (m.songs.filter(function (r) { return r.slug === mk.song; })[0] || {}).title || mk.song;
      mk.warn = was + " doesn't fit " + (m.preset ? m.preset.name : "that style") + (m.song ? ", so " + m.title + " is picked" : ", pick a song");
      mk.song = m.song;
    }
    if (name === "mood") {
      var warn = [];
      /* review (3 Dec 2026): when exactly one other song fits, the page picks it, so the line says so (it used to
         say "pick a song" while the song had already changed); every reason is said, not only the first */
      if (mk.song && m.song !== mk.song) {
        var t = (m.songs.filter(function (r) { return r.slug === mk.song; })[0] || {}).title || mk.song;
        warn.push(t + " doesn't fit " + labelIn(m.moods, value) + (m.song ? ", so " + m.title + " is picked" : ", pick a song"));
        mk.song = m.song;
      }
      if (mk.style && !m.style) { warn.push((m.styles.filter(function (s) { return s.key === mk.style; })[0] || {}).why + ", pick a style"); mk.style = ""; }
      mk.warn = warn.join(". ");
    }
    if (name === "genre" && mk.style && !m.style) mk.style = "";
    /* 7 Dec 2026 (Luke's rule): another song can rule the picked edit style out (Love You + a Sensual Dialogue scene) */
    if (name === "song" && mk.style && !m.style) {
      var gone = m.styles.filter(function (s) { return s.key === mk.style; })[0];
      if (gone && gone.why) mk.warn = gone.why + ", pick a style";
      mk.style = "";
    }
    return mk;
  }
  /* A pick from the page. By the arrow keys (a radio group moves AND picks on each press) the section stays open,
     so a keyboard user can move through the choices; a tap folds it (review, 3 Dec 2026). */
  function choose(ov, mk, name, value, byKeys) {
    pick(ov, mk, name, value);
    if (byKeys && /^(preset|mood|song|genre|style)$/.test(name)) mk.open = name;
    return mk;
  }
  /* "Same as last time": what was asked last, checked against today's moods, songs and styles */
  function fromLast(ov, last) {
    last = last || {};
    var mk = { mood: last.mood, song: last.song, genre: last.genre, style: last.style, look: last.look, caption: last.caption, couple: last.couple !== false, n: last.n, model: last.model, lang: last.lang };
    /* 5 Dec 2026: the style too (a style retired or gone since is said, and Luke picks again) */
    var live = livePresets(ov), warn = [];
    if (live) {
      mk.preset = live.some(function (p) { return p.id === last.preset; }) ? last.preset : "";
      if (!mk.preset) warn.push(last.preset ? "Last time's style isn't on HQ any more" : "Last time was before styles");
    }
    var m = makeModel(ov, mk);
    mk.mood = m.mood; mk.genre = m.genre; mk.n = m.n; mk.model = m.model; mk.lang = m.lang; mk.look = m.look; mk.caption = m.caption;
    if (last.song && m.song !== last.song && (!live || mk.preset)) {
      var t = (m.songs.filter(function (r) { return r.slug === last.song; })[0] || {}).title;
      warn.push(t ? t + " doesn't fit " + (m.preset ? m.preset.name : labelIn(m.moods, m.mood) || "that mood") : "Last time's song can't be made now");
    }
    mk.song = m.song === last.song ? m.song : "";
    if (last.style && m.style !== last.style) { var s = m.styles.filter(function (x) { return x.key === last.style; })[0]; if (s && s.why && m.genre) warn.push(s.short + ": " + s.why.toLowerCase().replace(/^song only |^dialogue scene /, "")); }
    mk.style = m.style === last.style ? m.style : "";
    mk.warn = warn.length ? warn.join(". ") + ", pick again" : "";
    return mk;
  }
  /* The body sent: the new fields, plus the old ones an old worker reads safely (styles, tone = mood, footage) */
  function makeBody(ov, mk) {
    var m = makeModel(ov, mk);
    /* 5 Dec 2026 (style banks): the style's id; the server fills the job's fields from it (its fields win) */
    if (m.preset) return { preset: m.preset.id, song: m.song, n: m.n, lang: m.lang, model: m.model };
    var b = { song: m.song, mood: m.mood, genre: m.genre, editStyle: m.style };
    var opts = (m.es && m.es.options) || [];
    if (opts.indexOf("look") >= 0) b.look = m.look;
    if (opts.indexOf("caption") >= 0) b.caption = m.caption;
    b.couple = m.couple; b.n = m.n; b.lang = m.lang; b.model = m.model;
    b.styles = m.style === "dialogue" ? lookStyles(m.look) : ((m.es && m.es.styles) || []).slice(0, 1);
    b.seconds = 31; b.tone = m.mood; b.footage = m.genre === "romance" ? "romance" : "all";
    return b;
  }
  function readLast() { try { var x = JSON.parse(localStorage.getItem(LAST_KEY) || "null"); return x && typeof x === "object" ? x : null; } catch (e) { return null; } }
  /* one section: locked (still to come), folded (answered: one line, tap to change) or open */
  function sec(key, num, title, answer, body, open) {
    if (!answer && !open) return '<section class="edsec locked" data-mksec="' + key + '"><p class="edsechead"><span class="edsn">' + num + '</span><span class="edst">' + esc(title) + "</span></p></section>";
    if (answer && !open) return '<section class="edsec done" data-mksec="' + key + '"><button type="button" class="edsechead" data-mkopen="' + key + '" aria-expanded="false"><span class="edsn">' + num + '</span><span class="edst">' + esc(title) + "</span><b>" + esc(answer) + '</b><i aria-hidden="true">›</i></button></section>';
    /* answered and opened again: the header is a toggle that folds it (aria-expanded true) */
    if (answer) return '<section class="edsec open" data-mksec="' + key + '"><fieldset><legend class="edleg"><button type="button" class="edsechead" data-mkopen="' + key + '" aria-expanded="true"><span class="edsn">' + num + '</span><span class="edst">' + esc(title) + "</span><b>" + esc(answer) + '</b><i aria-hidden="true">⌄</i></button></legend>' + body + "</fieldset></section>";
    return '<section class="edsec open" data-mksec="' + key + '"><fieldset><legend class="edsechead"><span class="edsn">' + num + '</span><span class="edst">' + esc(title) + "</span></legend>" + body + "</fieldset></section>";
  }
  function radio(name, value, on) { return '<input class="vh" type="radio" name="' + name + '" value="' + esc(value) + '"' + (on ? " checked" : "") + ">"; }
  function seg(name, list, cur) {
    return '<div class="edseg" role="presentation">' + list.map(function (x) { return '<label class="' + (x[0] === cur ? "on" : "") + '">' + radio(name, x[0], x[0] === cur) + "<span>" + esc(x[1]) + "</span></label>"; }).join("") + "</div>";
  }
  function makeHtml(ov) {
    if (!ov) return '<p class="ednote">Loading…</p>';
    if (ov.error) return "";
    if (!(ov.songs || []).length) return '<div class="wscard"><p>No song is ready yet. A song can be made once its folder in Drive has <b>timings.json</b> (0 Songs/&lt;song&gt;/).</p></div>';
    var mk = state.mk || (state.mk = {}), m = makeModel(ov, mk), h;
    /* 5 Dec 2026 (style banks): the style first (makeStyledHtml), then the same details and Make bar */
    if (m.presets && !m.presets.length) return firstStyleHtml();
    if (m.presets) h = makeStyledHtml(ov, mk, m);
    else {
      mk.song = m.song; mk.mood = m.mood; mk.genre = m.genre; mk.style = m.style; /* what was picked for you (one fitting song) sticks */
      var answers = { mood: labelIn(m.moods, m.mood), song: m.title, genre: labelIn(m.genres, m.genre), style: m.es ? m.es.short + (m.es.key === "lyric" ? " · " + labelIn(ov.captions, m.caption) : "") : "" };
      var first = ""; SECS.forEach(function (s) { if (!first && !answers[s[0]]) first = s[0]; });
      var isOpen = function (k) { return mk.open === k || first === k; };
      h = makeHead(ov, mk);
      /* 1 Mood */
      h += sec("mood", 1, "Mood", answers.mood, '<div class="edtiles">' + m.moods.map(function (x) {
        return '<label class="edtile' + (x.key === m.mood ? " on" : "") + '">' + radio("mood", x.key, x.key === m.mood) + "<b>" + esc(x.label) + "</b>" + (x.hint ? "<small>" + esc(x.hint) + "</small>" : "") + "</label>";
      }).join("") + "</div>", isOpen("mood"));
      /* 2 Song: the ones that don't fit stay, grey, with the reason (aria-disabled, so they can still be reached and say why) */
      h += sec("song", 2, "Song", m.mood ? answers.song : "", '<div class="edsongs">' + m.songs.map(function (s) {
        if (!s.ok) return '<button type="button" class="edsong off' + (mk.why === s.slug ? " said" : "") + '" aria-disabled="true" data-mkwhy="' + esc(s.slug) + '"><b>' + esc(s.title) + '</b><span class="edwhy">' + esc(s.why) + "</span></button>";
        return '<label class="edsong' + (s.slug === m.song ? " on" : "") + '">' + radio("song", s.slug, s.slug === m.song) + "<b>" + esc(s.title) + '</b><span class="edpills">' + s.moods.map(function (x) { return "<i>" + esc(x) + "</i>"; }).join("") + "</span></label>";
      }).join("") + "</div>", m.mood && isOpen("song"));
      /* 3 Genre: TV shows are inside each genre */
      h += sec("genre", 3, "Genre", m.song ? answers.genre : "", '<div class="edchips">' + m.genres.map(function (g) {
        return '<label class="edchip' + (g.key === m.genre ? " on" : "") + '">' + radio("genre", g.key, g.key === m.genre) + "<span>" + esc(g.label) + "</span>" + (g.left != null ? '<small class="edleft">' + esc(g.left) + (g.left === 1 ? " film" : " films") + " left tonight</small>" : "") + "</label>";
      }).join("") + '</div><p class="ednote edsmall">' + esc((m.genres.filter(function (g) { return g.key === m.genre; })[0] || {}).note || "Films and TV shows of that genre.") + "</p>", m.song && isOpen("genre"));
      /* 4 Edit style: only the styles that apply to the genre; one the Mac can't make yet says Coming soon */
      h += sec("style", 4, "Edit style", m.genre ? answers.style : "", '<div class="edstyles">' + m.styles.map(function (s) {
        var thumb = '<span class="edthumb ' + esc(s.key) + '" aria-hidden="true"><span class="edth-pic"></span><span class="edth-cap"></span></span>';
        if (!s.ok) return '<button type="button" class="edstyle off' + (mk.why === "style:" + s.key ? " said" : "") + '" aria-disabled="true" data-mkwhy="style:' + esc(s.key) + '">' + thumb + "<b>" + esc(s.label) + '</b><small class="' + (s.soon ? "edsoonpill" : "edwhy") + '">' + esc(s.why) + "</small></button>";
        return '<label class="edstyle' + (s.key === m.style ? " on" : "") + '">' + radio("style", s.key, s.key === m.style) + thumb + "<b>" + esc(s.label) + "</b><small>" + esc(s.hint) + "</small></label>";
      }).join("") + "</div>", m.genre && isOpen("style"));
      /* 5 the style's options */
      if (m.es) {
        var o = m.es.options, body = "";
        if (o.indexOf("look") >= 0) body += '<p class="edlab">Look</p>' + seg("look", looksFor(ov, ""), m.look) + '<p class="ednote edsmall">' + esc(lookRow(m.look)[2]) + ".</p>";
        if (o.indexOf("caption") >= 0) body += '<p class="edlab">Captions</p>' + seg("caption", (ov.captions || []).map(function (c) { return [c.key, c.label]; }), m.caption) +
          '<p class="ednote edsmall">' + (m.caption === "lyrics" ? "The song's words, a few at a time, as they are sung." : m.caption === "line" ? "One line for the whole edit." : "No words on screen.") + "</p>";
        if (o.indexOf("couple") >= 0) body += '<label class="edcheck"><input type="checkbox" name="couple"' + (m.couple ? " checked" : "") + "><span>Couple only</span></label>" +
          '<p class="ednote edsmall">' + (m.es.key === "lyric" ? "The film's couple: their close-ups and the two of them." : "Only scenes where the couple talk to each other, and that make sense on their own.") + "</p>";
        /* 5 Dec 2026: a style with no options (Bad girl) says what it makes instead of an empty step */
        if (!body) body = '<p class="ednote edsmall">' + esc(m.es.hint.charAt(0).toUpperCase() + m.es.hint.slice(1)) + ". The Mac writes the line.</p>";
        h += '<section class="edsec open" data-mksec="opts"><fieldset><legend class="edsechead"><span class="edsn">5</span><span class="edst">' + esc(m.es.short) + "</span></legend>" + body + "</fieldset></section>";
      }
    }
    /* Details: How many (a stepper, no keyboard), Made by, Language */
    /* 6 Dec 2026 (UI overhaul, review M3): the steps after the style are numbered on, so the count doesn't stop at 2 */
    var nn = m.presets ? (m.nsx ? 2 : 3) : m.es ? 6 : 5;
    h += '<section class="edsec open eddetails" data-mksec="n"><p class="edsechead"><span class="edsn">' + nn + '</span><span class="edst">How many</span></p><div class="edstep">' +
      '<button type="button" class="edround" data-mkn="-1" aria-label="One fewer">−</button><output class="ednum" aria-live="off">' + m.n + '</output><button type="button" class="edround" data-mkn="1" aria-label="One more">+</button>' +
      '<span class="edquick">' + [3, 5, 10, 20].map(function (q) { return '<button type="button" data-mkset="' + q + '"' + (q === m.n ? ' class="on"' : "") + ">" + q + "</button>"; }).join("") + "</span></div>" +
      '<input type="hidden" name="n" value="' + m.n + '"><p class="edest" id="edEst"></p></section>';
    /* 2 Dec 2026: who makes them on the Mac mini (one edit = one model; Half and half takes turns) */
    /* 6 Dec 2026 (fix round): the model names say what they are */
    if (ov.mode === "mac") h += '<section class="edsec open eddetails" data-mksec="model"><p class="edsechead"><span class="edsn">' + (nn + 1) + '</span><span class="edst">Made by</span></p>' + seg("model", (ov.models || []).map(function (x) { return [x.key, x.label]; }), m.model) +
      '<p class="ednote edsmall">Which AI on the Mac mini plans the edits. Half and half takes turns, so you can compare them in Review.</p></section>';
    if (m.nsx) h += '<p class="edlang">Language <b>' + esc(labelIn(ov.langs, m.lang) || m.lang) + "</b> <small>(" + esc(m.nsx.short) + " is " + esc(labelIn(ov.langs, m.lang) || m.lang) + " only. Silent: the sound is picked when it's posted.)</small></p>";
    else h += '<label class="edlang">Language<select name="lang">' + (ov.langs || []).map(function (l) { return '<option value="' + esc(l.key) + '"' + (l.key === m.lang ? " selected" : "") + ">" + esc(l.label) + "</option>"; }).join("") + "</select></label>";
    if (!ov.cloud && ov.mode !== "mac") h += '<p class="ednote">The cloud worker isn\'t switched on yet: a job waits for it.</p>';
    var msg = state.mkMsg || {};
    h += '<p class="ferr" id="edMakeErr"' + (msg.err ? ">" + esc(msg.err) : " hidden>") + '</p><p class="fok" id="edMakeOk" role="status">' + esc(msg.ok || "") + "</p>";
    /* the Make bar: what will be asked for, and the button names what is still missing */
    h += '<div class="edbar"><p class="edsum">' + esc(m.missing ? m.summary.replace(/^\d+$/, "") || (m.presets ? "Pick a style to start" : "Pick a mood to start") : m.summary) + "</p>" +
      '<button class="sendbtn" type="submit"' + ((ov.drive && !ov.drive.ok) || state.mkBusy ? " disabled" : "") + ">" + esc(state.mkBusy ? "Sending…" : m.missing || "Make " + m.n) + "</button></div>";
    return h + "</form>";
  }
  /* Make's form opening: the Mac mini light, Same as last, the amber line */
  function makeHead(ov, mk) {
    /* 6 Dec 2026 (UI overhaul): the page's title says Make; the Mac mini's line is the first thing in the form */
    var h = '<form class="wscard edmake" id="edMake" novalidate><h2 class="vh">Make edits</h2>';
    if (ov.mode === "mac") h += macLight(ov);
    var last = readLast();
    if (last && last.summary) h += '<button type="button" class="edlast" data-mklast="1"><span aria-hidden="true">↺</span> Same as last: ' + esc(last.summary) + "</button>";
    if (mk.warn) h += '<p class="ednote edwarn" role="status">' + esc(mk.warn) + "</p>";
    return h;
  }
  function firstStyleHtml() {
    return '<div class="wscard edfirst"><h3>Make edits</h3><p>Every edit now belongs to a style: a saved set of Make\'s options (mood, genre, edit style, look), with its own row in Post › Ready.</p>' +
      '<button type="button" class="sendbtn" data-esub="styles">Make a style first</button></div>';
  }
  /* 5 Dec 2026 (style banks): Make starts from "Which style are you filling?". The style's mood, genre, edit style and
     options are shown answered and locked ("Set in the style. Change it in Styles."); then the song (only songs that
     fit the style's mood stay pickable, the rest grey with the reason), How many, Made by, Language, the Make bar. */
  function makeStyledHtml(ov, mk, m) {
    var pr = m.preset;
    mk.song = m.song; /* the one fitting song picked for you sticks */
    var first = !pr ? "preset" : !m.blocked && !m.song && !m.nsx ? "song" : "";
    var isOpen = function (k) { return mk.open === k || first === k; };
    var h = makeHead(ov, mk);
    /* 1 Style (6 Dec 2026, UI overhaul: it asked "Which style are you filling?") */
    h += sec("preset", 1, "Style", pr ? pr.name : "", '<div class="edstyles edpresets">' + m.presets.map(function (p) {
      return '<label class="edstyle edpreset' + (pr && p.id === pr.id ? " on" : "") + (p.low ? " low" : "") + '">' + radio("preset", p.id, !!pr && p.id === pr.id) + "<b>" + esc(p.name) + "</b><small>" + esc(p.line || "") + "</small>" +
        '<span class="edready">' + esc(Number(p.ready) || 0) + " ready" + (p.low ? ' <i class="edlowpill">low</i>' : "") + "</span></label>";
    }).join("") + "</div>", isOpen("preset"));
    if (pr) {
      /* 6 Dec 2026 (UI overhaul, review M2): a small lock instead of a "Set" pill on every line (they looked like buttons) */
      var f = pr.fields || {}, lock = '<i class="edlock" title="Set in the style"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span class="vh">Set in the style</span></i>';
      var fixed = function (key, title, answer) { return '<section class="edsec done fixed" data-mksec="' + key + '"><p class="edsechead"><span class="edst">' + esc(title) + "</span><b>" + esc(answer) + "</b>" + lock + "</p></section>"; };
      h += '<div class="edfixed">' + (m.nsx ? "" : fixed("mood", "Mood", labelIn(ov.moods, f.mood) || f.mood || "")) + fixed("genre", "Genre", labelIn(ov.genres, f.genre) || f.genre || "");
      var esx = (ov.editStyles || []).filter(function (x) { return x.key === f.editStyle; })[0];
      h += fixed("style", "Edit style", esx ? esx.short || esx.label : f.editStyle || "");
      var opts = [];
      if (esx && (esx.options || []).indexOf("look") >= 0) opts.push(lookRow(m.look)[1]);
      if (esx && (esx.options || []).indexOf("caption") >= 0) opts.push(labelIn(ov.captions, m.caption));
      if (esx && (esx.options || []).indexOf("couple") >= 0) opts.push(m.couple ? "Couple only" : "Any scene");
      h += fixed("opts", "Options", opts.filter(Boolean).join(" · ")) + '<p class="ednote edsmall">Set in the style. Change it in Styles.</p></div>';
      if (m.blocked) h += '<p class="ednote edwarn" role="status">' + esc(m.blocked) + "</p>";
    }
    /* 2 Song: the songs the style's mood allows; the others grey with the reason (none for a style with no song) */
    if (!m.nsx) h += sec("song", 2, "Song", pr && !m.blocked ? m.title : "", '<div class="edsongs">' + m.songs.map(function (s) {
      if (!s.ok) return '<button type="button" class="edsong off' + (mk.why === s.slug ? " said" : "") + '" aria-disabled="true" data-mkwhy="' + esc(s.slug) + '"><b>' + esc(s.title) + '</b><span class="edwhy">' + esc(s.why) + "</span></button>";
      return '<label class="edsong' + (s.slug === m.song ? " on" : "") + '">' + radio("song", s.slug, s.slug === m.song) + "<b>" + esc(s.title) + '</b><span class="edpills">' + s.moods.map(function (x) { return "<i>" + esc(x) + "</i>"; }).join("") + "</span></label>";
    }).join("") + "</div>", !!pr && !m.blocked && isOpen("song"));
    return h;
  }
  /* The selector that finds a control again after Make is drawn again (review, 3 Dec 2026: the stepper, the quick
     picks, the grey choices and Same as last have no name, so the focus fell to <body> after every tap). */
  function focusKey(a) {
    if (!a || !a.getAttribute) return "";
    if (a.name) return '[name="' + a.name + '"]' + (a.type === "radio" ? '[value="' + a.value + '"]' : "");
    var keys = ["data-mkopen", "data-mkn", "data-mkset", "data-mkwhy"];
    for (var i = 0; i < keys.length; i++) { var v = a.getAttribute(keys[i]); if (v != null) return "[" + keys[i] + '="' + v + '"]'; }
    return a.getAttribute("data-mklast") != null ? "[data-mklast]" : "";
  }
  /* draw Make again after a pick, keeping the focus where it was; say is read out by the steady live region */
  function redrawMake(say) {
    var main = $("fmMakeForm");
    if (!main || state.sub !== "make") return;
    var a = document.activeElement, keep = a && a.closest && a.closest("#edMake") ? focusKey(a) : "";
    main.innerHTML = makeHtml(state.overview);
    estimate();
    var f = keep && main.querySelector(keep);
    if (!f && keep) f = main.querySelector(".edsec.open input:not([type=hidden]), .edsec.open [data-mkwhy], #edMake .sendbtn");
    if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
    var live = $("edLive");
    if (live && say) { live.textContent = ""; live.textContent = say; }
  }
  function tap() { try { if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8); } catch (e) {} }
  /* The Mac mini light (2 Dec 2026): offline after 90 s without a poll (the server works it out). */
  function hm(ms) { var d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function macLight(ov) {
    var w = ov.worker, h;
    if (!w) h = '<p class="edlight off">The Mac mini hasn\'t checked in yet. A job waits until it does.</p>';
    else if (!w.online) h = '<p class="edlight off">Mac mini offline since ' + esc(hm(w.offlineSince)) + ". The job waits until it is back.</p>";
    else if (w.job) h = '<p class="edlight on">Mac mini is making edits: ' + esc(w.done || 0) + " of " + esc(w.total || 0) + " done</p>"; /* 6 Dec 2026 (UI overhaul): plainer */
    else h = '<p class="edlight on">Mac mini online · idle</p>';
    if (w && w.loginWarn) h += '<p class="ednote edwarn">' + "Claude's login on the Mac mini runs out in " + esc(w.claudeLoginDays) + (w.claudeLoginDays === 1 ? " day" : " days") + ". Log Claude in again on the Mac mini.</p>";
    return h;
  }
  /* The same rule as the server's estimateMinutes for dialogue scenes (about 31 s each). */
  function estimate() {
    var f = $("edMake"), out = $("edEst");
    if (!f || !out || !f.elements || !f.elements.n) return;
    var n = Math.max(0, Math.min(50, parseInt(f.elements.n.value, 10) || 0));
    if (mac()) { out.textContent = n ? "About " + Math.max(30, n * 15) + " minutes on the Mac mini for " + n + (n === 1 ? " edit." : " edits.") : ""; return; }
    var mins = Math.ceil((30 + n * 11) / 10);
    out.textContent = n ? "About " + mins + " cloud minutes for " + n + (n === 1 ? " edit." : " edits.") : "";
  }

  /* 6 Dec 2026 (Social Farm UI overhaul, review J1-J3 + persona): Jobs in the order that matters: running, waiting,
     failed, then the finished ones folded ("Finished · N"). Only the job the Mac mini says it is on looks running (a
     claimed job the Mac isn't on waits); without a Mac mini (the cloud), a claimed or rendering job is running. Each
     job: a status pill and a 4 px edge, the song in view, how it was made behind Details; a failed job made from a
     style that is still live offers Make again (the same style, song, number, language and model). */
  /* 6 Dec 2026 (fix round): a job the Mac picked up but isn't on says "Picked up" (it said Waiting next to "Mac mini
     picked it up") */
  var JOB_PILL = { run: "Running", wait: "Waiting", got: "Picked up", bad: "Failed", done: "Done", gone: "Cancelled" };
  function jobKind(ov, j) {
    var st = j.state || "";
    if (st === "failed") return "bad";
    if (st === "done") return "done";
    if (st === "cancelled") return "gone";
    var w = ov && ov.worker;
    if (ov && ov.mode === "mac") return w && w.online && w.job === j.id ? "run" : /^(claimed|rendering)$/.test(st) ? "got" : "wait";
    return /^(claimed|rendering)$/.test(st) ? "run" : "wait";
  }
  function jobsHtml(ov) {
    var jobs = (ov && ov.jobs) || [];
    if (!ov) return '<p class="ednote">Loading…</p>';
    if (!jobs.length) return '<div class="wscard"><p>No jobs yet. Make some edits.</p></div>';
    var order = { run: 0, got: 1, wait: 1.5, bad: 2, done: 3, gone: 3 }, rows = jobs.map(function (j, i) { return { j: j, k: jobKind(ov, j), i: i }; });
    /* 6 Dec 2026 (fix round): the job just asked for is first, marked, under a line saying it was sent */
    var top = function (r) { return r.j.id === state.newJob ? -1 : order[r.k]; };
    rows.sort(function (a, b) { return top(a) - top(b) || a.i - b.i; });
    var open = rows.filter(function (r) { return order[r.k] < 3; }), fin = rows.filter(function (r) { return order[r.k] === 3; });
    var nj = state.newJob && rows.filter(function (r) { return r.j.id === state.newJob; })[0];
    var h = nj ? '<p class="fok fmsent" role="status">✓ Asked for ' + esc(nj.j.n) + (Number(nj.j.n) === 1 ? " edit" : " edits") + ". It's the first job below.</p>" : "";
    h += '<div class="edjobs">' + open.map(function (r) { return jobCard(ov, r.j, r.k); }).join("") + "</div>";
    if (fin.length) h += '<details class="fold fmfin"' + (state.finOpen || !open.length ? " open" : "") + '><summary>Finished · ' + fin.length + '</summary><div class="edjobs">' + fin.map(function (r) { return jobCard(ov, r.j, r.k); }).join("") + "</div></details>";
    return h;
  }
  function jobCard(ov, j, k) {
    var cls = { run: " run", wait: " wait", got: " wait", bad: " bad", done: " done", gone: " done cancelled" }[k];
    var spec = [esc(j.line || (j.styles || []).map(styleWord).join(", ")), esc(j.n) + " × " + (onlyScenes(j) ? "about 30" : esc(j.seconds)) + " s", esc((j.lang || "").toUpperCase())].filter(Boolean).join(" · ");
    return '<article class="wscard edjob' + cls + (j.id === state.newJob ? " edjnew" : "") + '" id="job-' + esc(j.id) + '"><p class="edjhead"><span class="fmpill ' + (k === "bad" ? "s-bad" : k === "done" ? "s-ok" : k === "run" ? "s-acc" : "") + '">' + JOB_PILL[k] + '</span><span class="edjw">' + esc(j.words) + "</span></p>" +
      "<p>" + styleTag(presetName(ov, j.presetId)) + esc(songTitle(j.song)) + " · " + esc(j.n) + (Number(j.n) === 1 ? " edit" : " edits") + "</p>" + notesHtml(j) +
      '<details class="fold eddet"><summary>Details</summary><p class="edsmall">' + spec + "</p></details>" +
      '<p class="dmeta">' + esc(when(j.createdAt)) + (j.minutes ? " · about " + esc(j.minutes) + (j.for === "mac" ? " minutes on the Mac mini" : " cloud minutes") : "") + "</p>" + jobActs(j) + againHtml(ov, j, k) + "</article>";
  }
  /* Make again: only for a failed job from a style that is still live (it reuses Make's own call, POST jobs) */
  function canAgain(ov, j) {
    if (!j || j.state !== "failed" || !j.presetId || !(Number(j.n) > 0)) return false;
    return ((ov && ov.presets) || []).some(function (p) { return p.id === j.presetId && !p.retired; });
  }
  function againHtml(ov, j, k) {
    if (k !== "bad" || !canAgain(ov, j)) return "";
    var busy = state.jagain === j.id;
    return '<div class="edacts one"><button type="button" class="copybtn" data-ejagain="' + esc(j.id) + '"' + (busy ? " disabled" : "") + ">" + (busy ? "Sending…" : "Make again") + "</button></div>";
  }
  function makeAgain(id) {
    var ov = state.overview, j = ov && (ov.jobs || []).filter(function (x) { return x.id === id; })[0];
    if (!canAgain(ov, j) || state.jagain) return Promise.resolve(false);
    if (sample()) { state.jerr = { id: id, text: "Sample: nothing is saved." }; drawJobs(); return Promise.resolve(false); }
    state.jagain = id; state.jerr = null; drawJobs();
    var body = { preset: j.presetId, song: j.song || "", n: Number(j.n), lang: j.lang || "", model: j.model || "" };
    return post("jobs", body).then(function (res) {
      state.jagain = "";
      if (res && res.s === 200 && res.j && res.j.ok && res.j.job) {
        if (state.overview && state.overview.jobs) state.overview.jobs.unshift(res.j.job);
        drawJobs(); followJobs(res.j.job.id); return true;
      }
      state.jerr = { id: id, text: (res && res.j && res.j.error) || "Couldn't send that. Nothing was asked." }; drawJobs(); return false;
    }, function () { state.jagain = ""; state.jerr = { id: id, text: "No connection. Nothing was asked." }; drawJobs(); return false; });
  }

  /* 5 Dec 2026: a job's style by its id, from the overview ("" for a job from before styles: no tag) */
  function presetName(ov, id) { var p = id && ov && Array.isArray(ov.presets) ? ov.presets.filter(function (x) { return x.id === id; })[0] : null; return p ? p.name : ""; }
  /* 3 Dec 2026 (Make overhaul): the Mac's notes on a job: red = a problem with it (refused, ran out of films, made
     fewer), yellow = a suggestion (add films, feeling stale). The server orders them, red first. */
  function notesHtml(j) {
    var list = Array.isArray(j.notes) ? j.notes : [];
    if (!list.length) return "";
    return '<ul class="ednotes">' + list.map(function (n) {
      var red = n.level === "red";
      return '<li><span class="ednb ' + (red ? "red" : "yellow") + '" role="img" aria-label="' + (red ? "Problem" : "Suggestion") + '"></span><span>' + esc(n.text) + "</span></li>";
    }).join("") + "</ul>";
  }
  /* Cancel (2 Dec 2026): only on an open job, and it asks first (inline, never the browser's own box) */
  function jobActs(j) {
    /* a cancel that failed keeps its words in state.jerr, so the 2 s follow and hq:refreshed redraws keep them
       (and a job that has just finished still says why it wasn't cancelled) */
    var said = state.jerr && state.jerr.id === j.id ? state.jerr.text : "";
    var id = esc(j.id), err = '<p class="ferr" data-jerr="' + id + '"' + (said ? ">" + esc(said) : " hidden>") + "</p>";
    if (!/^(waiting|queued|claimed|rendering)$/.test(j.state || "")) return said ? err : "";
    if (state.jbusy === j.id) return '<p class="edq">Cancelling…</p>' + err;
    if (state.jcancel === j.id) {
      return '<p class="edq">Cancel this job? Edits already in Review stay.</p><div class="edacts"><button type="button" class="fm-danger" data-ejyes="' + id + '">Yes, cancel</button>' +
        '<button type="button" class="copybtn" data-ejkeep="' + id + '">Keep it</button></div>' + err;
    }
    return '<div class="edacts one"><button type="button" class="fm-text" data-ejcancel="' + id + '">Cancel this job</button></div>' + err;
  }
  function onlyScenes(j) { return !!(j.styles && j.styles.length && j.styles.every(function (x) { return x === "movie-dialogue" || x === "movie-glow" || x === "movie-lyric" || x === "movie-retro"; })); } /* 7 Dec 2026: + Retro film */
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

  /* ---------- Ready to post (3 Dec 2026; one content bank per style since 5 Dec 2026) ---------- */
  function readyCount() { return Array.isArray(state.posts && state.posts.items) ? state.posts.items.filter(function (it) { return !gone(it.id); }).length : 0; }
  /* 5 Dec 2026 (hold until posted): a saved edit no longer leaves the page, so nothing is "gone" from it any more */
  function gone(id) { return false; }
  function loadPosts() {
    once("posts").then(function (res) {
      if (res && res.s === 200 && res.j && res.j.items) {
        state.posts = res.j;
      } else if (!state.posts) state.posts = { error: (res && res.j && res.j.error) || "Couldn't read Ready to post." };
      if (state.sub === "post") drawReady(); else navBadges();
    }, function () { if (!state.posts) { state.posts = { error: "No connection. Try again in a moment." }; if (state.sub === "post") drawReady(); } });
  }
  /* Post (or Today's tiles) drawn again after a take, a save, an answer */
  function drawReady() { if (state.sub === "post") { drawMain(); drawTop(); } else navBadges(); }
  function mb(n) { return (Math.round((Number(n) || 0) / 104857.6) / 10) + " MB"; }
  /* "2 h ago" from a time in ms */
  function ago(ms) { var t = Number(ms); return t ? when(new Date(t).toISOString()) : ""; }
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  /* "Fri 4 Dec 14:20" (this device's clock) */
  function takenWhen(ms) { var d = new Date(Number(ms)); return isNaN(d.getTime()) ? "" : DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + hm(d.getTime()); }
  function bankKey(it) { return it && it.presetId ? it.presetId : "unsorted"; }
  /* The banks shown: the server's list, counted from what is on the page (an edit taken here leaves at once); a
     retired style only while it still holds edits; Unsorted only when it has some. Low = under the style's line. */
  function bankList(p) {
    var n = {};
    ((p && p.items) || []).forEach(function (it) { if (!gone(it.id)) { var k = bankKey(it); n[k] = (n[k] || 0) + 1; } });
    return ((p && p.banks) || []).map(function (b) {
      var c = n[b.id] || 0, thr = Number(b.threshold) || 0;
      return { id: b.id, name: b.name, family: b.family || "", familyLabel: b.familyLabel || "", ready: c, threshold: thr, retired: !!b.retired, low: b.id !== "unsorted" && !b.retired && thr > 0 && c < thr };
    }).filter(function (b) { return b.id === "unsorted" || b.retired ? b.ready > 0 : true; });
  }
  function currentBank(banks) {
    return banks.filter(function (b) { return b.id === state.bank; })[0] || banks.filter(function (b) { return b.ready > 0; })[0] || banks[0] || null;
  }
  function bankItems(p, id) { return ((p && p.items) || []).filter(function (it) { return !gone(it.id) && bankKey(it) === id; }); }
  /* the pages an edit may go to: live pages of its style's family, never another family's */
  function pagesFor(p, family) { return ((p && p.pages) || []).filter(function (pg) { return pg.family === family && !pg.retired && !!family; }); }
  /* the page it is for: picked for you when the family has one page */
  function pageFor(p, it) {
    var list = pagesFor(p, it.family);
    if (list.length === 1) return list[0].id;
    var k = state.pick[it.id];
    return list.some(function (x) { return x.id === k; }) ? k : "";
  }
  function familyWord(fam) {
    var b = ((state.posts && state.posts.banks) || []).filter(function (x) { return x.family === fam && x.familyLabel; })[0];
    var f = ((state.overview && state.overview.families) || []).filter(function (x) { return x.key === fam; })[0];
    return (b && b.familyLabel) || (f && f.label) || "this type";
  }
  /* Who is posting = the person logged in (5 Dec 2026, stage A1: separate logins). The server records the take under the
     login whatever the page sends; GET posts says who that is (me), else the page's own login line (HQ.me). */
  function poster() {
    var p = state.posts;
    if (p && typeof p.me === "string" && p.me) return p.me;
    return (window.HQ && window.HQ.me && window.HQ.me.name) || "";
  }
  /* the styles an Unsorted edit can move to (live ones) */
  function sortPresets() {
    var ov = state.overview, list = ov && Array.isArray(ov.presets) ? ov.presets : ((state.posts && state.posts.banks) || []).filter(function (b) { return b.id !== "unsorted"; });
    return list.filter(function (x) { return !x.retired; });
  }
  function readyHtml() {
    var p = state.posts;
    if (!p) return '<p class="ednote">Loading…</p>';
    if (p.error) return '<p class="ednote edwarn">' + esc(p.error) + "</p>";
    var h = '<p class="edhead">Approved edits, clean of any tags, one bank per style. Take one for a page, save it to your phone, post it by hand.</p>';
    (p.saving || []).forEach(function (x) { if (x.tidyError) h += '<p class="ednote edwarn">' + esc(x.fileName || "A saved edit") + ": tidying Drive failed (" + esc(x.tidyError) + "). HQ tries again by itself.</p>"; });
    /* 5 Dec 2026 (hold until posted): every taken edit, saved or not, until it is posted everywhere; on top, so a
       download in progress is never under the bank. It was "Taken, not saved yet". */
    var banks = bankList(p), b = currentBank(banks);
    if (!banks.length || !b) {
      h += '<div class="wscard"><p>Nothing ready to post. An approved edit lands here about 15 minutes after you approve it (once its 10-minute undo is over), when the Mac mini has uploaded it.</p></div>';
    } else {
      h += '<div class="edbanks" role="group" aria-label="Content banks">' + banks.map(function (x) {
        return '<button type="button" class="edbank' + (x.id === b.id ? " on" : "") + (x.low ? " low" : "") + '" data-pbank="' + esc(x.id) + '" aria-pressed="' + (x.id === b.id) + '"><span>' + esc(x.name) + (x.retired ? " · retired" : "") + '</span><b class="edbn">' + x.ready + "</b>" +
          (x.low ? '<i class="edlowpill" aria-label="running low">low</i>' : "") + "</button>";
      }).join("") + "</div>";
      if (state.readyMsg) h += '<p class="ednote edwarn" role="status">' + esc(state.readyMsg) + "</p>";
      var items = bankItems(p, b.id);
      if (!items.length) h += '<div class="wscard"><p>Nothing in ' + esc(b.name) + " right now.</p>" + (b.id !== "unsorted" && !b.retired ? '<button type="button" class="copybtn" data-elowmake="' + esc(b.id) + '">Make more</button>' : "") + "</div>";
      else h += '<p class="edhead">' + esc(b.name) + (b.familyLabel ? " · " + esc(b.familyLabel) : "") + " · " + items.length + " ready · newest first</p>" + '<div class="edgrid' + (state.swap ? " edswap" : "") + '">' + items.map(postCard).join("") + "</div>";
      state.swap = false; /* the cards rise in once, after a bank was tapped; a refresh never replays it */
    }
    if (p.coming) h += '<p class="ednote">' + esc(p.coming) + (p.coming === 1 ? " more is" : " more are") + " on the way from the Mac mini.</p>";
    return h;
  }
  /* Post › Waiting (6 Dec 2026, UI overhaul): every taken edit, saved or not, until it is posted everywhere (it was the
     "Taken, waiting to be posted" list above the bank, and the same edits again on Posted). Red ones first. */
  function waitingHtml() {
    var p = state.posts;
    if (!p) return '<p class="ednote">Loading…</p>';
    if (p.error) return '<p class="ednote edwarn">' + esc(p.error) + "</p>";
    var taken = heldSorted(p.taken || []), h = "";
    (p.saving || []).forEach(function (x) { if (x.tidyError) h += '<p class="ednote edwarn">' + esc(x.fileName || "A saved edit") + ": tidying Drive failed (" + esc(x.tidyError) + "). HQ tries again by itself.</p>"; });
    if (state.readyMsg) h += '<p class="ednote edwarn" role="status">' + esc(state.readyMsg) + "</p>";
    if (!taken.length) return h + '<div class="wscard"><p>Nothing waiting to be posted. Take an edit in Ready, and it waits here until it is posted on every platform.</p><button type="button" class="copybtn" data-fpost="ready">Go to Ready</button></div>';
    return h + '<p class="edhead">Waiting to be posted · ' + taken.length + '</p><p class="ednote edsmall">Each one stays here to download again until it is posted on every platform.</p><div class="edtakenlist">' + taken.map(takenCard).join("") + "</div>";
  }
  /* red first (nothing seen 48 h after the take), then the newest take */
  function worstOf(it) { var pl = Array.isArray(it.platforms) ? it.platforms : []; return pl.some(function (x) { return x.state === "missing"; }) ? "missing" : pl.length && pl.every(function (x) { return x.state === "posted"; }) ? "posted" : "waiting"; }
  function heldSorted(list) {
    return list.slice().sort(function (a, b) { return (worstOf(b) === "missing") - (worstOf(a) === "missing") || (Number(b.takenAt) || 0) - (Number(a.takenAt) || 0); });
  }
  function postCard(it) {
    var id = esc(it.id);
    var vid = it.preview && !sample() ? '<video controls playsinline preload="none" src="' + esc(api("posts/" + encodeURIComponent(it.id) + "/preview")) + '"></video>' : '<div class="edblank">' + (sample() ? "Sample: no video" : "No preview") + "</div>";
    return '<article class="edcard edpost" id="post-' + id + '"><div class="edvid">' + vid + "</div>" +
      /* 6 Dec 2026 (Social Farm UI overhaul, review P1): the song and when it was ready stay in view; the file name,
         size and how it was made are behind Details */
      '<p class="edline">' + esc(it.title || songTitle(it.song) || "") + '</p><p class="dmeta">Ready ' + esc(ago(it.readyAt)) + "</p>" +
      '<details class="fold eddet"><summary>Details</summary><p class="edsmall">' + (it.line ? esc(it.line) + " · " : "") + esc(it.fileName) + " · " + esc(mb(it.size)) + "</p></details>" +
      '<div class="edfoot" data-pfoot="' + id + '">' + postActs(it) + '</div><p class="ferr" data-perr="' + id + '" hidden></p></article>';
  }
  /* A ready edit: the page it is for (only its family's; picked for you when there is one), then Take it and download.
     An Unsorted edit (from before styles) is moved into a style first. No page in the family: Set up. */
  function postActs(it) {
    var id = esc(it.id);
    if (!it.presetId) {
      var opts = sortPresets();
      if (!opts.length) return '<p class="edq">Make a style first, then move it into one.</p><button type="button" class="copybtn edwide" data-esub="styles">Styles</button>'; /* 6 Dec 2026 (Pages round): styles have their own place */
      return '<label class="edfor">Move to a style<select data-psortsel="' + id + '"><option value="">Pick a style</option>' + opts.map(function (x) {
        return '<option value="' + esc(x.id) + '"' + (state.sortPick[it.id] === x.id ? " selected" : "") + ">" + esc(x.name) + "</option>";
      }).join("") + '</select></label><div class="edacts one"><button type="button" class="edok" data-psort="' + id + '"' + (state.taking[it.id] ? " disabled" : "") + ">" + (state.taking[it.id] ? "Moving…" : "Move it") + "</button></div>";
    }
    var pages = pagesFor(state.posts, it.family), h = "";
    if (!pages.length) return '<p class="edq">No ' + esc(familyWord(it.family)) + ' page yet.</p><button type="button" class="copybtn edwide" data-esub="pages">Add a page for ' + esc(familyWord(it.family)) + " first</button>";
    var pg = pageFor(state.posts, it), busy = state.taking[it.id];
    if (pages.length === 1) h += '<p class="edfor1">For <b>' + esc(pages[0].name) + "</b></p>";
    else h += '<label class="edfor">For<select data-ppage="' + id + '"><option value="">Pick the page</option>' + pages.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === pg ? " selected" : "") + ">" + esc(x.name) + "</option>";
    }).join("") + "</select></label>";
    var wn = warmNote(pages.filter(function (x) { return x.id === pg; })[0]);
    if (wn) h += '<p class="ednote edsmall edwarmnote">' + esc(wn) + "</p>";
    return h + '<div class="edacts one"><button type="button" class="edok" data-ptake="' + id + '"' + (busy ? " disabled" : "") + ">" + (busy ? "Taking…" : "Take it and download") + "</button></div>";
  }
  /* "Post on Instagram only: TikTok is warming up." under the page choice (5 Dec 2026, warming up) */
  function warmNote(pg) {
    var w = pg && Array.isArray(pg.warming) ? pg.warming : [];
    if (!w.length) return "";
    var label = function (k) { var x = PLATS.filter(function (y) { return y[0] === k; })[0]; return x ? x[1] : k; };
    var warm = w.map(label).join(" and "), live = PLATS.filter(function (x) { return pg[x[0]] && w.indexOf(x[0]) < 0; }).map(function (x) { return x[1]; });
    /* 6 Dec 2026 (fix round): plain words for "warming up" (Lilian reads it too) */
    return live.length ? "Post on " + live.join(" and ") + " only: " + warm + (w.length === 1 ? " isn't" : " aren't") + " ready for posts yet." : warm + (w.length === 1 ? " isn't" : " aren't") + " ready for posts yet: nothing to post there.";
  }
  /* one platform line, the same as Posted's (a link only when it is https) */
  function platLi(pl) {
    var link = pl.state === "posted" && /^https:\/\//.test(pl.url || "") ? ' <a href="' + esc(pl.url) + '" target="_blank" rel="noopener noreferrer">Open ↗</a>' : "";
    return '<li class="edplat p-' + esc(pl.state) + '"><span class="edpi" aria-hidden="true">' + (PICON[pl.state] || "·") + "</span><span>" + esc(pl.words) + link + "</span></li>";
  }
  /* a HELD edit (5 Dec 2026: taken, saved or not, until it is posted everywhere): who took it for which page, where it
     was seen, then the download's steps or Download again / Saved? Yes or Undo / Put it back / Mark posted on <platform> */
  function takenCard(it) {
    var id = esc(it.id);
    var fresh = state.arrive === it.id; if (fresh) state.arrive = "";
    var plats = Array.isArray(it.platforms) ? it.platforms : [];
    var worst = plats.some(function (x) { return x.state === "missing"; }) ? "missing" : plats.length && plats.every(function (x) { return x.state === "posted"; }) ? "posted" : "waiting";
    return '<article class="wscard edtakenc' + (it.saved ? " edsavedc" : "") + (worst === "missing" ? " edredc" : "") + (fresh ? " edarrive" : "") + (state.flash === it.id ? " fmflash" : "") + '" id="post-' + id + '"><p class="edline"><b>' + esc(it.title || songTitle(it.song) || "") + "</b>" + (it.line ? " · " + esc(it.line) : "") + "</p>" +
      '<p class="dmeta">' + styleTag(it.presetName) + esc([it.by, it.pageName, ago(it.takenAt)].filter(Boolean).join(" · ")) + "</p>" +
      (it.held ? '<p class="edheld s-' + worst + '">' + esc(it.held) + "</p>" : "") +
      (plats.length ? '<ul class="edplats">' + plats.map(platLi).join("") + "</ul>" : "") +
      (it.saved ? '<p class="edstate edsavedl">✓ Saved to a phone</p>' : "") +
      (it.tidyError ? '<p class="ednote edwarn">Tidying Drive failed (' + esc(it.tidyError) + "). HQ tries again by itself.</p>" : "") +
      '<div class="edfoot" data-pfoot="' + id + '">' + takenActs(it) + '</div><p class="ferr" data-perr="' + id + '" hidden></p></article>';
  }
  function takenActs(it) {
    var d = state.dl[it.id], id = esc(it.id);
    if (d) return dlActs(it, d);
    if (state.pbArm === it.id) return backAsk(it.id, it.presetName);
    var ask = markAsk(it.id); if (ask) return ask;
    var posted = (it.platforms || []).some(function (x) { return x.state === "posted"; });
    var undo = it.saved && it.canUndo && Date.now() < (it.undoUntil || 0);
    /* posted somewhere already means it was saved: no "Saved? Yes" then (review, 5 Dec 2026).
       6 Dec 2026 (fix round, persona): the one filled button is the real next step, Mark posted on <platform>; Download
       again and Put it back are quieter; "is it saved?" is a quiet question at the end (it only keeps the file safe) */
    var h = markButtons(it.id, it.markable, true);
    h += '<div class="edacts"><button type="button" class="copybtn" data-pdl="' + id + '">Download again</button>' + (!it.saved && !posted ? '<button type="button" class="fm-text" data-pback="' + id + '">Put it back</button>' : "") + "</div>";
    if (!it.saved && !posted) h += '<p class="edsavedq">Is it saved on your phone? <button type="button" class="fm-text" data-pyes="' + id + '">Yes, it\'s saved</button></p>';
    else if (undo) h += '<div class="edacts one"><button type="button" class="fm-text" data-pundo="' + id + '">Undo "Saved"</button></div>';
    return h;
  }
  /* "Mark posted on TikTok" per platform not posted yet; it asks first (5 Dec 2026) */
  function markButtons(id, list, next) {
    list = Array.isArray(list) ? list : [];
    if (!list.length) return "";
    return '<div class="edacts edmarks' + (list.length === 1 ? " one" : "") + '">' + list.map(function (x) {
      var key = id + "|" + x.platform, busy = state.marking === key;
      return '<button type="button" class="' + (next ? "edok" : "copybtn") + '" data-pmark="' + esc(key) + '"' + (busy ? " disabled" : "") + ">" + esc(busy ? "Marking…" : "Mark posted on " + x.label) + "</button>";
    }).join("") + "</div>";
  }
  function markAsk(id) {
    var k = state.markArm, i = k.lastIndexOf("|");
    if (!k || k.slice(0, i) !== id) return "";
    var pl = k.slice(i + 1), label = (PLATS.filter(function (x) { return x[0] === pl; })[0] || [pl, pl])[1];
    return '<p class="edq">Mark as posted on ' + esc(label) + "? It leaves HQ once every platform is posted.</p>" +
      '<div class="edacts"><button type="button" class="edok" data-pmarkyes="' + esc(k) + '">Mark posted</button><button type="button" class="copybtn" data-pmarkno="1">Not yet</button></div>';
  }
  function backAsk(id, bank) {
    return '<p class="edq">Put it back in ' + esc(bank || "its bank") + "? Anyone can take it again.</p>" +
      '<div class="edacts"><button type="button" class="fm-danger" data-pbackyes="' + esc(id) + '">Put it back</button><button type="button" class="copybtn" data-pbackno="' + esc(id) + '">Keep it</button></div>';
  }
  /* Download -> (pieces) -> Save to phone -> Saved to your phone? Yes / Not yet */
  function dlActs(it, d) {
    var id = esc(it.id);
    if (d.phase === "loading") return '<p class="edq">Downloading… ' + esc(d.got || 0) + " of " + esc(it.chunks) + "</p>";
    if (d.phase === "file") return '<div class="edacts one"><button type="button" class="edok" data-psave="' + id + '">Save to phone</button></div><button type="button" class="edlikebtn" data-pfile="' + id + '">Download as a file instead</button>' + (d.note ? '<p class="dmeta">' + esc(d.note) + "</p>" : "");
    if (d.phase === "ask") return '<p class="edq">Saved to your phone?</p><div class="edacts"><button type="button" class="edok" data-pyes="' + id + '"' + (d.busy ? " disabled" : "") + ">" + (d.busy ? "Saving…" : "Yes") + '</button><button type="button" class="copybtn" data-pnot="' + id + '"' + (d.file ? "" : " hidden") + ">Not yet</button></div>";
    return "";
  }
  function patchPost(id) {
    var w = postWhere(id), foot = document.querySelector('[data-pfoot="' + id + '"]');
    if (w && foot) foot.innerHTML = w.taken ? takenActs(w.it) : postActs(w.it);
  }
  /* an edit by id: in the bank (items) or taken by this page or another (taken) */
  function postWhere(id) {
    var p = state.posts || {}, a = (p.items || []).filter(function (x) { return x.id === id; })[0];
    if (a) return { it: a, taken: false };
    var b = (p.taken || []).filter(function (x) { return x.id === id; })[0];
    return b ? { it: b, taken: true } : null;
  }
  function postItem(id) { var w = postWhere(id); return w ? w.it : null; }
  function postErr(id, text) { var p = document.querySelector('[data-perr="' + id + '"]'); if (p) { p.hidden = !text; p.textContent = text || ""; } }
  /* Take it (5 Dec 2026): POST posts/take {name, page, by}. It leaves the bank for everyone at once; the answer's post
     goes under "Taken, waiting to be posted" (the bank's list no longer has it) and the download starts. Someone faster: the
     card goes, with their name. The sample takes nothing and downloads nothing. */
  function take(id) {
    var it = postItem(id);
    if (!it || state.taking[id]) return Promise.resolve(false);
    var by = poster(), page = pageFor(state.posts, it);
    if (!page) { postErr(id, "Pick the page it's for."); return Promise.resolve(false); }
    state.taking[id] = 1; state.readyMsg = ""; postErr(id, ""); patchPost(id);
    /* no `by`: the server takes it under the login */
    return post("posts/take", { name: id, page: page }).then(function (res) {
      delete state.taking[id];
      var j = (res && res.j) || {};
      if (j.sample) { patchPost(id); postErr(id, "Sample: nothing is taken, and there is no video to download."); return false; }
      if (res && res.s === 200 && j.ok) {
        var p = state.posts, tk = j.post || it, at = j.taken || {};
        var row = {}; Object.keys(tk).forEach(function (k) { row[k] = tk[k]; });
        row.page = row.page || at.page || page; row.pageName = row.pageName || at.pageName || ""; row.by = row.by || at.by || by; row.takenAt = row.takenAt || at.at || Date.now(); row.state = "taken";
        if (!row.presetName) row.presetName = it.presetName;
        p.items = (p.items || []).filter(function (x) { return x.id !== id; });
        p.taken = [row].concat((p.taken || []).filter(function (x) { return x.id !== id; }));
        var card = $("post-" + id), fold = window.HQMotion && window.HQMotion.done && card ? window.HQMotion.done(card) : Promise.resolve();
        return Promise.resolve(fold).then(function () {
          /* 6 Dec 2026 (UI overhaul): a taken edit waits in Post › Waiting; the page goes there with it */
          state.arrive = id; state.post = "waiting"; saveArea(); drawReady();
          download(id);
          var el = $("post-" + id); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: "center" }); } catch (e) {} }
          return true;
        });
      }
      if (res && res.s === 409 && (j.code === "taken" || j.code === "gone")) {
        state.posts.items = (state.posts.items || []).filter(function (x) { return x.id !== id; });
        state.readyMsg = j.error || "Someone just took that one."; drawReady(); loadPosts(); return false;
      }
      if (res && res.s === 409 && j.code === "unsorted") { state.readyMsg = j.error || "Move it into a style first."; state.posts = null; loadPosts(); drawReady(); return false; }
      patchPost(id); postErr(id, j.error || "Couldn't take it. Nothing changed."); return false;
    }, function () { delete state.taking[id]; patchPost(id); postErr(id, "No connection. Nothing changed."); return false; });
  }
  /* Put it back (an admin): a taken edit goes back in its bank, for a download that failed or was abandoned */
  function putBack(id) {
    state.pbArm = "";
    if (sample()) { redrawHere(); postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    return post("posts/putback", { name: id }).then(function (res) {
      var j = (res && res.j) || {};
      if (res && res.s === 200 && j.ok) {
        delete state.dl[id]; state.readyMsg = "";
        state.posts = null; loadPosts(); if (state.track) loadTracking(); redrawHere(); return true;
      }
      redrawHere(); postErr(id, j.error || "Couldn't put it back. Nothing changed."); return false;
    }, function () { redrawHere(); postErr(id, "No connection. Nothing changed."); return false; });
  }
  /* an Unsorted edit moves into a style's bank */
  function sortPost(id) {
    var preset = state.sortPick[id];
    if (!preset) { postErr(id, "Pick the style it belongs to."); return Promise.resolve(false); }
    if (sample()) { postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    state.taking[id] = 1; patchPost(id);
    return post("posts/sort", { name: id, preset: preset }).then(function (res) {
      delete state.taking[id];
      if (res && res.s === 200 && res.j && res.j.ok) { state.bank = preset; state.posts = null; loadPosts(); drawReady(); return true; }
      patchPost(id); postErr(id, (res && res.j && res.j.error) || "Couldn't move it. Nothing changed."); return false;
    }, function () { delete state.taking[id]; patchPost(id); postErr(id, "No connection. Nothing changed."); return false; });
  }
  /* Ready to post or Posted, whichever is on screen */
  function redrawHere() { if (state.sub === "post") drawReady(); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  /* one 401 is retried once after 600 ms, like HQ.getJSON: a phone sometimes drops the cookie on a single call */
  function fetchPiece(id, i, tries, re401) {
    return fetch(api("posts/" + encodeURIComponent(id) + "/part/" + i), { credentials: "same-origin", cache: "no-store" }).then(function (r) {
      if (r.status === 404) throw new Error("gone");
      if (r.status === 401 && !re401) return new Promise(function (ok) { setTimeout(ok, 600); }).then(function () { return fetchPiece(id, i, tries, 1); });
      if (r.status === 401) throw new Error("login");
      if (!r.ok) throw new Error("http");
      return r.arrayBuffer();
    }).catch(function (e) { if (tries > 1 && e.message !== "gone" && e.message !== "login") return fetchPiece(id, i, tries - 1); throw e; });
  }
  /* the pieces one after another (one function answer each), put together and checked against size and sha256 */
  function download(id) {
    var it = postItem(id);
    if (!it) return;
    if (sample()) { postErr(id, "Sample: there is no video to download."); return; }
    var d = state.dl[id] = { phase: "loading", got: 0 }, parts = [];
    postErr(id, ""); patchPost(id);
    var i = 0;
    (function next() {
      if (i >= it.chunks) return Promise.resolve();
      return fetchPiece(id, i, 3).then(function (ab) { parts.push(ab); d.got = ++i; patchPost(id); return next(); });
    })().then(function () {
      var blob = new Blob(parts, { type: "video/mp4" });
      parts = null;
      if (blob.size !== it.size) throw new Error("size");
      if (!(window.crypto && crypto.subtle && blob.arrayBuffer)) return blob;
      return blob.arrayBuffer().then(function (ab) { return crypto.subtle.digest("SHA-256", ab); }).then(function (h) { if (hex(h) !== it.sha256) throw new Error("size"); return blob; });
    }).then(function (blob) {
      var file;
      try { file = new File([blob], it.fileName, { type: "video/mp4" }); } catch (e) { file = blob; file.name = it.fileName; }
      state.dl[id] = { phase: "file", file: file };
      patchPost(id);
    }).catch(function (e) {
      delete state.dl[id]; patchPost(id);
      postErr(id, e.message === "gone" ? "It isn't in HQ any more." : e.message === "login" ? "Sign in again, then download." : e.message === "size" ? "The download came in damaged. Try again." : "The download stopped (no connection?). Try again.");
      if (e.message === "gone") { state.posts = null; loadPosts(); }
    });
  }
  /* A fresh tap (a share sheet needs one): the share sheet with the file ("Save Video" puts it in Photos), else a plain download */
  function saveToPhone(id, plainOnly) {
    var d = state.dl[id];
    if (!d || !d.file) return;
    var f = d.file;
    function asked() { state.dl[id] = { phase: "ask", file: f }; patchPost(id); }
    function plain() {
      var u = URL.createObjectURL(f), a = document.createElement("a");
      a.href = u; a.download = f.name || "video.mp4"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 120000);
      asked();
    }
    var can = false;
    try { can = !plainOnly && !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] })); } catch (e) { can = false; }
    if (!can) { plain(); return; }
    navigator.share({ files: [f] }).then(asked, function (e) {
      if (e && e.name === "AbortError") { d.note = "Not saved. Tap Save to phone again, then Save Video."; patchPost(id); return; }
      plain();
    });
  }
  /* Saved to your phone? Yes: from the download's question, or straight from the held card (a page that was reloaded,
     or another device, says Yes without downloading the whole file again; 5 Dec 2026). 5 Dec 2026 (hold until posted):
     the card stays, marked saved, with its Undo for 2 minutes; it leaves once it is posted everywhere. */
  function confirmSaved(id) {
    var d = state.dl[id], fresh = !d;
    if (fresh) d = state.dl[id] = { phase: "ask" };
    if (sample()) { if (fresh) delete state.dl[id]; patchPost(id); postErr(id, "Sample: nothing is saved."); return; }
    d.busy = true; patchPost(id);
    post("posts/confirm", { name: id }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) {
        var until = res.j.undoUntil || Date.now() + 120000, it = postItem(id);
        delete state.dl[id];
        if (it) { it.saved = true; it.canUndo = true; it.undoUntil = until; it.state = "confirming"; }
        drawReady();
        setTimeout(function () { var x = postItem(id); if (x && x.saved && Date.now() >= (x.undoUntil || 0)) { x.canUndo = false; if (state.sub === "post") drawReady(); } }, until - Date.now() + 500);
        loadPosts();
        return;
      }
      if (fresh) delete state.dl[id]; else d.busy = false;
      patchPost(id); postErr(id, (res && res.j && res.j.error) || "Couldn't save that. Nothing changed.");
      if (res && res.j && res.j.code === "take-first") { state.posts = null; loadPosts(); }
    }, function () { if (fresh) delete state.dl[id]; else d.busy = false; patchPost(id); postErr(id, "No connection. Nothing changed."); });
  }
  /* Undo "Saved" (within its 2 minutes): the card is no longer marked saved */
  function undoSaved(id) {
    if (sample()) { postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    return post("posts/unconfirm", { name: id }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) { var it = postItem(id); if (it) { it.saved = false; it.canUndo = false; it.state = "taken"; } drawReady(); loadPosts(); return true; }
      patchPost(id); postErr(id, (res && res.j && res.j.error) || "Couldn't undo."); return false;
    }, function () { patchPost(id); postErr(id, "No connection. Nothing changed."); return false; });
  }
  /* "Mark posted on <platform>" (5 Dec 2026): POST posts/posted {name, platform}, for a post no bot could match. The
     server writes it under the login's name; once every platform is posted the edit moves to 3 Used. */
  function markPosted(key) {
    var i = String(key).lastIndexOf("|"), id = key.slice(0, i), pl = key.slice(i + 1);
    state.markArm = "";
    if (sample()) { redrawHere(); postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    state.marking = key; redrawHere();
    return post("posts/posted", { name: id, platform: pl }).then(function (res) {
      state.marking = "";
      var j = (res && res.j) || {};
      if (res && res.s === 200 && j.ok) { loadPosts(); loadTracking(); redrawHere(); return true; }
      redrawHere(); postErr(id, j.error || "Couldn't mark it. Nothing changed."); return false;
    }, function () { state.marking = ""; redrawHere(); postErr(id, "No connection. Nothing changed."); return false; });
  }

  /* ---------- Posted (5 Dec 2026): every take per page, and whether the bots saw it posted ---------- */
  function loadTracking() {
    once("tracking").then(function (res) {
      if (res && res.s === 200 && res.j && Array.isArray(res.j.pages)) state.track = res.j;
      else if (!state.track || state.track.error) state.track = { error: (res && res.j && res.j.error) || "Couldn't read Posted." };
      if (state.sub === "post") { drawMain(); drawTop(); } else { navBadges(); if (state.sub === "pages") pagesPatch(); }
    }, function () { if (!state.track) { state.track = { error: "No connection. Try again in a moment." }; if (state.sub === "post") drawMain(); } });
  }
  /* ---------- Downloads (6 Dec 2026; netlify/lib/downloads.mjs) ----------
     Luke: "in the social farm page theres an option to add a download link i add it there and it instantly goes to the
     mac mini and begins downloading in the open torrent app on the desktop". A box in Make (beside the jobs, where work
     is sent to the Mac): paste a magnet link, Send to the Mac mini. HQ rings the doorbell and MagnetDown (the torrent
     app on the Mac's desktop) starts it within a second or two and reports back: each card shows the name, a progress
     bar, %, down and up speed, peers, seeds, time left and the state. Read every 3 s while one is open and Make is on
     screen, every 15 s otherwise. Stop asks first; Clear takes a finished one off the list. Files stay on the Mac. */
  var DL_WORDS = { waiting: "Waiting for the Mac", sent: "On the Mac · starting", downloading: "Downloading", seeding: "Seeding", paused: "Paused", done: "Done", error: "Error", stopping: "Stopping…", stopped: "Stopped" };
  var DL_PILL = { downloading: "s-acc", seeding: "s-ok", done: "s-ok", error: "s-bad", paused: "s-warn", stopping: "s-warn", stopped: "s-neu" };
  var DL_OPEN = ["waiting", "sent", "downloading", "seeding", "paused", "stopping"];
  function dlBytes(n) {
    n = Number(n) || 0;
    var u = ["B", "KB", "MB", "GB", "TB"], i = 0;
    while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
    return (i && n < 10 ? n.toFixed(1) : Math.round(n)) + " " + u[i];
  }
  function dlEta(s) {
    if (s == null || !(s >= 0)) return "∞";
    if (s < 60) return Math.max(1, Math.round(s)) + " s";
    var m = Math.round(s / 60);
    if (m < 60) return m + " min";
    var h = Math.floor(m / 60);
    return h < 48 ? h + " h " + (m % 60) + " min" : Math.round(h / 24) + " days";
  }
  function dlAppHtml() {
    var d = state.dl2;
    if (!d) return '<p class="dmeta">Checking the Mac mini…</p>';
    if (d.error) return '<p class="ednote edwarn">' + esc(d.error) + "</p>";
    var on = d.app && d.app.online;
    return '<p class="dmeta fmdlapp"><span class="fmpill ' + (on ? "s-ok" : "s-warn") + '">' + (on ? "MagnetDown open" : "MagnetDown closed") + "</span> " +
      (on ? "Links start on the Mac mini within a few seconds." : "Links wait here and start as soon as MagnetDown opens on the Mac mini.") + "</p>";
  }
  function dlCard(it) {
    var pct = Math.max(0, Math.min(100, (Number(it.progress) || 0) * 100));
    var pctText = (pct >= 100 ? "100" : pct.toFixed(1)) + "%";
    var live = it.state === "downloading" || it.state === "seeding";
    var bits = [pctText];
    if (it.size) bits.push(dlBytes(it.size));
    if (live) { bits.push("↓ " + dlBytes(it.down) + "/s", "↑ " + dlBytes(it.up) + "/s", it.peers + " peers", it.seeds + " seeds"); }
    if (it.state === "downloading") bits.push(dlEta(it.eta) + " left");
    var noPeers = it.state === "downloading" && !it.peers && !it.down;
    var note = it.note || (noPeers ? "Searching for peers…" : "");
    var arm = state.dlArm === it.id, busy = state.dlBusy === it.id;
    var acts = "";
    if (DL_OPEN.indexOf(it.state) >= 0 && it.state !== "stopping") {
      acts = arm ? '<div class="edacts"><p class="edq">Stop this download? Files already on the Mac stay.</p><button type="button" class="fm-danger" data-dlstopyes="' + esc(it.id) + '"' + (busy ? " disabled" : "") + '>Yes, stop</button><button type="button" class="fm-text" data-dlstopno="1">Keep it</button></div>'
        : '<div class="edacts one"><button type="button" class="fm-text" data-dlstop="' + esc(it.id) + '">Stop</button></div>';
    } else if (it.state !== "stopping") acts = '<div class="edacts one"><button type="button" class="fm-text" data-dlclear="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">Clear</button></div>";
    return '<article class="wscard fmdlcard s-' + esc(it.state) + '" id="dl-' + esc(it.id) + '"><p class="edjhead"><span class="fmpill ' + (DL_PILL[it.state] || "") + '">' + esc(DL_WORDS[it.state] || it.state) + '</span></p>' +
      '<p class="fmdlname">' + esc(it.name || "Getting the name…") + "</p>" +
      '<div class="fmdlbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
      '<p class="dmeta">' + esc(bits.join(" · ")) + "</p>" + (note ? '<p class="edsmall">' + esc(note) + "</p>" : "") +
      (state.dlErr && state.dlErr.id === it.id ? '<p class="ednote edwarn" role="alert">' + esc(state.dlErr.text) + "</p>" : "") + acts + "</article>";
  }
  function dlListHtml() {
    var d = state.dl2;
    if (!d || d.error) return "";
    var items = d.items || [];
    if (!items.length) return '<div class="wscard"><p>Nothing yet. Paste a magnet link above.</p></div>';
    var open = items.filter(function (x) { return DL_OPEN.indexOf(x.state) >= 0; }), fin = items.filter(function (x) { return DL_OPEN.indexOf(x.state) < 0; });
    var h = '<div class="edjobs">' + open.map(dlCard).join("") + "</div>";
    if (fin.length) h += '<details class="fold fmfin"' + (state.dlFinOpen || !open.length ? " open" : "") + ' id="fmDlFin"><summary>Finished · ' + fin.length + '</summary><div class="edjobs">' + fin.map(dlCard).join("") + "</div></details>";
    return h;
  }
  function dlHtml() {
    var busy = state.dlSending;
    return '<form class="fmdlform" id="fmDlForm" autocomplete="off"><label class="edq" for="fmDlLink">Paste a magnet link</label>' +
      '<div class="fmdlrow"><input id="fmDlLink" name="dllink" type="text" inputmode="url" spellcheck="false" autocapitalize="off" placeholder="magnet:?xt=urn:btih:…" value="' + esc(state.dlLink || "") + '">' +
      '<button type="submit" class="copybtn sendbtn"' + (busy ? " disabled" : "") + ">" + (busy ? "Sending…" : "Send to Mac mini") + "</button></div>" +
      '<p id="fmDlMsg" role="status">' + (state.dlMsg ? '<span class="' + (state.dlMsg.ok ? "fok" : "ednote edwarn") + '">' + esc(state.dlMsg.text) + "</span>" : "") + "</p></form>" +
      '<div id="fmDlApp">' + dlAppHtml() + '</div><div id="fmDlList">' + dlListHtml() + "</div>";
  }
  function dlPatch() {
    var a = $("fmDlApp"), l = $("fmDlList"), m = $("fmDlMsg");
    if (a) a.innerHTML = dlAppHtml();
    if (l) { var f = $("fmDlFin"); if (f) state.dlFinOpen = f.open; l.innerHTML = dlListHtml(); }
    if (m) m.innerHTML = state.dlMsg ? '<span class="' + (state.dlMsg.ok ? "fok" : "ednote edwarn") + '">' + esc(state.dlMsg.text) + "</span>" : "";
    var b = document.querySelector("#fmDlForm button[type=submit]");
    if (b) { b.disabled = !!state.dlSending; b.textContent = state.dlSending ? "Sending…" : "Send to Mac mini"; }
  }
  function loadDl() {
    return once("downloads").then(function (res) {
      if (res && res.s === 200 && res.j) state.dl2 = res.j;
      else if (!state.dl2) state.dl2 = { error: (res && res.j && res.j.error) || "Couldn't read the downloads." };
      dlPatch();
    }, function () { if (!state.dl2) { state.dl2 = { error: "No connection. Try again in a moment." }; dlPatch(); } });
  }
  function sendDl() {
    var inp = $("fmDlLink"), link = String((inp && inp.value) || state.dlLink || "").trim();
    if (state.dlSending) return Promise.resolve(false);
    if (!link) { state.dlMsg = { ok: false, text: "Paste a magnet link first." }; dlPatch(); return Promise.resolve(false); }
    if (sample()) { state.dlMsg = { ok: false, text: "Sample: nothing is saved." }; dlPatch(); return Promise.resolve(false); }
    state.dlSending = true; state.dlMsg = null; dlPatch();
    return post("downloads", { link: link }).then(function (res) {
      state.dlSending = false;
      if (res && res.s === 200 && res.j && res.j.ok) {
        state.dlLink = ""; if (inp) inp.value = "";
        state.dlMsg = { ok: true, text: "✓ Sent to the Mac mini" + (res.j.item && res.j.item.name ? ": " + res.j.item.name : "") + "." };
        if (state.dl2 && state.dl2.items && res.j.item) state.dl2.items.unshift(res.j.item);
        dlPatch(); dlFollow(); return true;
      }
      state.dlMsg = { ok: false, text: (res && res.j && res.j.error) || "Couldn't send that. Nothing was sent." }; dlPatch(); return false;
    }, function () { state.dlSending = false; state.dlMsg = { ok: false, text: "No connection. Nothing was sent." }; dlPatch(); return false; });
  }
  function dlAct(path, id) {
    if (sample()) { state.dlErr = { id: id, text: "Sample: nothing is saved." }; dlPatch(); return Promise.resolve(false); }
    state.dlBusy = id; state.dlErr = null; dlPatch();
    return post(path, { id: id }).then(function (res) {
      state.dlBusy = ""; state.dlArm = "";
      if (res && res.s === 200 && res.j && res.j.ok) { loadDl(); dlFollow(); return true; }
      state.dlErr = { id: id, text: (res && res.j && res.j.error) || "Couldn't do that. Try again." }; dlPatch(); return false;
    }, function () { state.dlBusy = ""; state.dlErr = { id: id, text: "No connection. Try again." }; dlPatch(); return false; });
  }
  /* right after a send or a stop, read every second for 20 s, so "Waiting for the Mac" turns into "Downloading" */
  function dlFollow() {
    clearInterval(state.dlFollowT); var n = 0;
    state.dlFollowT = setInterval(function () { if (++n > 20 || state.sub !== "make") { clearInterval(state.dlFollowT); return; } loadDl(); }, 1000);
  }
  var dlTick = 0;
  setInterval(function () {
    if (!inFarm() || state.sub !== "make" || document.hidden || !$("fmDlList")) return;
    var items = (state.dl2 && state.dl2.items) || [];
    var live = items.some(function (x) { return DL_OPEN.indexOf(x.state) >= 0; });
    dlTick++;
    if (live || dlTick % 5 === 0) loadDl();
  }, 3000);
  document.addEventListener("submit", function (ev) {
    if (!ev.target || ev.target.id !== "fmDlForm") return;
    ev.preventDefault(); sendDl();
  });
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "fmDlLink") state.dlLink = ev.target.value; });
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-dlstop],[data-dlstopyes],[data-dlstopno],[data-dlclear]");
    if (!t || !t.closest("#fmDl")) return;
    if (t.hasAttribute("data-dlstop")) { state.dlArm = t.getAttribute("data-dlstop"); dlPatch(); return; }
    if (t.hasAttribute("data-dlstopno")) { state.dlArm = ""; dlPatch(); return; }
    if (t.hasAttribute("data-dlstopyes")) { dlAct("downloads/stop", t.getAttribute("data-dlstopyes")); return; }
    if (t.hasAttribute("data-dlclear")) { dlAct("downloads/clear", t.getAttribute("data-dlclear")); }
  });

  function mainHtml() {
    var ov = state.overview, s = state.sub;
    if (s === "review") return reviewHtml();
    if (s === "styles") return stylesHtml(state.setup, ov);
    if (s === "post") return state.post === "done" ? trackingHtml(state.track, true) : state.post === "waiting" ? waitingHtml() : readyHtml();
    if (s === "make") return '<div class="fmmake"><div id="fmMakeForm">' + makeHtml(ov) + '</div><div class="fmside"><section class="fmdl" id="fmDl" aria-label="Downloads"><h2 class="t-lbl">Downloads</h2><div id="fmDlBody">' + dlHtml() + '</div></section><section class="fmjobs" id="edJobs" aria-label="Jobs"><h2 class="t-lbl">Jobs</h2><div id="edJobsBody">' + jobsHtml(ov) + "</div></section></div></div>";
    return pagesHtml(state.setup, ov);
  }
  function drawMain() {
    var m = $("edMain");
    if (!m) return;
    m.innerHTML = mainHtml();
    if (state.sub === "review" || state.sub === "pages") { var W = window.HQWorkspace; if (W && W.redraw) W.redraw(); }
  }
  function drawJobs() { var j = $("edJobsBody"); if (j && state.sub === "make") j.innerHTML = jobsHtml(state.overview); }
  var PLATS = [["tiktok", "TikTok"], ["instagram", "Instagram"]];
  var TALLY = [["missing", "Red"], ["downloaded", "Downloaded"], ["posted", "Posted"], ["day", "Posted that day"], ["nohandle", "No handle"]];
  function dayShift(day, n) { var d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayWord(day) { var d = new Date(day + "T12:00:00Z"); return isNaN(d.getTime()) ? day : DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]; }
  /* "Kevin checked TikTok today 10:12: nothing posted" (the latest look per platform) */
  function checkLine(pg, t) {
    return PLATS.filter(function (x) { return pg[x[0]]; }).map(function (x) {
      var c = pg.checks && pg.checks[x[0]];
      if (!c) return "No bot has checked " + x[1] + " yet";
      var when2 = c.day === t.today ? "today " + hm(c.at) : c.day === dayShift(t.today, -1) ? "yesterday" : dayWord(c.day);
      /* 6 Dec 2026 (Pages fix round, persona): a name alone (Kevin, Steve) didn't say it was the bot checking the page */
      return (c.bot ? "The bot " + c.bot : "A bot") + " checked " + x[1] + " " + when2 + ": " + (c.match === "exact" ? "matched a video" : c.match === "day" ? "the page posted" : "nothing posted");
    }).join(" · ");
  }
  var PICON = { posted: "✓", day: "◐", missing: "!", waiting: "·" };
  function trackItem(it) {
    var plats = it.platforms || {}, keys = PLATS.filter(function (x) { return plats[x[0]]; });
    /* 5 Dec 2026 (hold until posted): where its file is (it was " · not saved yet" / " · saved") */
    var post2 = it.postState === "taken" ? " · held in HQ until it's posted everywhere" : it.postState === "confirming" ? " · saved to a phone, held in HQ until it's posted everywhere"
      : it.postState === "finishing" ? " · leaving HQ" : it.postState === "used" ? (it.state === "posted" ? " · posted everywhere" : " · done") : "";
    var h = '<article class="edtrk s-' + esc(it.state) + '"><div class="edtrkh"><p class="edtrkt"><b>' + esc(it.title) + "</b>" + (it.line ? " · " + esc(it.line) : "") + " " + styleTag(it.presetName) + "</p>" +
      '<span class="edpill s-' + esc(it.state) + '">' + esc(it.words) + "</span></div>" +
      '<p class="dmeta">Taken by ' + esc(it.by) + " · " + esc(takenWhen(it.at)) + post2 + "</p>";
    if (keys.length) h += '<ul class="edplats">' + keys.map(function (x) { return platLi(plats[x[0]]); }).join("") + "</ul>";
    var ask = markAsk(it.edit);
    if (ask) h += ask;
    else if (it.canPutBack && state.pbArm === it.edit) h += backAsk(it.edit, it.presetName);
    else {
      if (it.canPutBack) h += '<div class="edacts one"><button type="button" class="fm-text" data-pback="' + esc(it.edit) + '">Put it back</button></div>';
      h += markButtons(it.edit, it.markable);
    }
    return h + '<p class="ferr" data-perr="' + esc(it.edit) + '" hidden></p></article>';
  }
  /* done (Post › Done, 6 Dec 2026): only what has left Waiting (posted everywhere, or done); the held ones are in Waiting */
  function heldItem(it) { return it.postState === "taken" || it.postState === "confirming"; }
  function trackingHtml(t, done) {
    if (!t) return '<p class="ednote">Loading…</p>';
    if (t.error) return '<p class="ednote edwarn">' + esc(t.error) + "</p>";
    if (done) t = { now: t.now, today: t.today, days: t.days, counts: {}, pages: (t.pages || []).map(function (pg) { var o = {}; Object.keys(pg).forEach(function (k) { o[k] = pg[k]; }); o.items = (pg.items || []).filter(function (it) { return !heldItem(it); }); o.held = (pg.items || []).length - o.items.length; return o; }) };
    var c = t.counts || {};
    /* 6 Dec 2026 (UI overhaul, review D1): Done says what it is in one line (no tally: its counts are the held ones,
       which are in Waiting); each page's bot check line is folded */
    var h = done ? '<p class="edhead">What was posted in the last ' + esc(t.days || 30) + " days, by page.</p>"
      : '<p class="edhead">Every edit taken for a page in the last ' + esc(t.days || 30) + " days, and whether it was seen posted. Red: nothing seen 48 h after it was taken.</p>";
    var tally = TALLY.filter(function (x) { return Number(c[x[0]]) > 0; });
    if (tally.length) h += '<div class="edtally">' + tally.map(function (x) { return '<span class="edtl s-' + x[0] + '"><b>' + esc(c[x[0]]) + "</b> " + x[1] + "</span>"; }).join("") + "</div>";
    var pages = t.pages || [];
    if (!pages.length) return h + '<div class="wscard"><p>No pages yet. Add your first fan page in Pages.</p><button type="button" class="copybtn" data-esub="pages">Pages</button></div>';
    return h + pages.map(function (pg) {
      var warm = Array.isArray(pg.warming) ? pg.warming : [];
      var hand = PLATS.filter(function (x) { return pg[x[0]]; }).map(function (x) { return x[1] + " @" + esc(pg[x[0]]) + (warm.indexOf(x[0]) >= 0 ? " · " + x[1] + " not ready for posts yet" : ""); });
      var cl = checkLine(pg, t);
      return '<section class="wscard edtrkpage"><h3>' + esc(pg.name) + (pg.retired ? ' <span class="edret">retired</span>' : "") + "</h3>" +
        '<p class="dmeta">' + (hand.length ? hand.join(" · ") : "No handle yet") + (pg.runBy ? " · run by " + esc(pg.runBy) : "") + "</p>" +
        (cl ? '<details class="fold edcheckfold"><summary>Last checked</summary><p class="edchecks">' + esc(cl) + "</p></details>" : "") +
        ((pg.items || []).length ? '<div class="edtrks">' + pg.items.map(trackItem).join("") + "</div>" : '<p class="dnone">' + (done ? "Nothing posted for this page in the last " : "Nothing taken for this page in the last ") + esc(t.days || 30) + " days.</p>") +
        (done && pg.held ? '<button type="button" class="fm-text" data-fpost="waiting">' + esc(pg.held) + (pg.held === 1 ? " more is" : " more are") + " waiting to be posted ›</button>" : "") + "</section>";
    }).join("");
  }

  /* ---------- Set up (5 Dec 2026): styles and pages ---------- */
  function loadSetup() {
    once("setup").then(function (res) {
      if (res && res.s === 200 && res.j && Array.isArray(res.j.presets)) state.setup = res.j;
      else if (!state.setup || state.setup.error) state.setup = { error: (res && res.j && res.j.error) || "Couldn't read the styles and pages." };
      /* a form being typed in is never drawn again under the thumb */
      if ((state.sub === "pages" || state.sub === "styles") && !state.sf && !state.pf && !state.af && !state.rp) { drawMain(); drawTop(); }
      else navBadges();
    }, function () { if (!state.setup) { state.setup = { error: "No connection. Try again in a moment." }; if (state.sub === "pages" || state.sub === "styles") drawMain(); } });
  }
  function clampThr(v, dflt) { var n = parseInt(v, 10); return isNaN(n) ? (dflt == null ? 5 : dflt) : Math.max(0, Math.min(100, n)); }
  /* The style form's model: the family's edit styles only, and only the options the edit style shows (Make's own
     lists and wording). Pure. */
  function styleModel(ov, su, sf) {
    ov = ov || {}; su = su || {}; sf = sf || {};
    var fam = (su.families || []).filter(function (f) { return f.key === sf.family; })[0] || { key: sf.family, label: "", editStyles: [] };
    var moods = ov.moods || [], genres = ov.genres || [], can = (ov.worker && ov.worker.styles) || [];
    var mood = keyIn(moods, sf.mood) ? sf.mood : "", genre = keyIn(genres, sf.genre) ? sf.genre : "";
    /* 6 Dec 2026: a family whose edit styles have no song (Girl Power (BR)): no mood, the style's own genre */
    var famStyles = (ov.editStyles || []).filter(function (es) { return (fam.editStyles || []).indexOf(es.key) >= 0; });
    var noSong = !!famStyles.length && famStyles.every(function (es) { return es.noSong; });
    var sfStyle = noSong && !sf.style ? famStyles[0].key : sf.style;
    if (noSong) { mood = ""; genre = (famStyles.filter(function (es) { return es.key === sfStyle; })[0] || famStyles[0]).genres[0]; }
    var styles = (ov.editStyles || []).filter(function (es) { return (fam.editStyles || []).indexOf(es.key) >= 0 && (!genre || (es.genres || []).indexOf(genre) >= 0); }).map(function (es) {
      var why = mood && (es.moods || []).indexOf(mood) < 0 ? (es.short || es.label) + " isn't made for a " + mood + " mood" : "";
      return { key: es.key, label: es.label, short: es.short || es.label, hint: es.hint || "", options: es.options || [], styles: es.styles || [], ok: !why, why: why, soon: !!es.needsWorker && can.indexOf(es.needsWorker) < 0 };
    });
    var es = styles.filter(function (x) { return x.key === sfStyle && x.ok; })[0] || null;
    var look = looksFor(ov, sf.look).some(function (l) { return l[0] === sf.look; }) ? sf.look : "dialogue";
    var caps = ov.captions || [], caption = keyIn(caps, sf.caption) ? sf.caption : (caps[0] && caps[0].key) || "lyrics";
    var name = String(sf.name || "").replace(/\s+/g, " ").trim();
    var threshold = clampThr(sf.threshold, su.defaultThreshold == null ? 5 : su.defaultThreshold);
    var missing = name.length < 2 ? "Name it" : !mood && !noSong ? "Pick a mood" : !genre ? "Pick a genre" : !es ? "Pick an edit style" : "";
    return { noSong: noSong, family: fam, moods: moods, mood: mood, genres: genres, genre: genre, styles: styles, es: es, look: look, caption: caption, couple: sf.couple !== false, name: name, threshold: threshold, missing: missing };
  }
  /* POST presets {id?, family, name, fields, threshold}: fields = exactly Make's options for that edit style */
  function styleBody(ov, su, sf) {
    var m = styleModel(ov, su, sf), f = { mood: m.mood, genre: m.genre, editStyle: m.es ? m.es.key : "" };
    var o = (m.es && m.es.options) || [];
    f.styles = m.es && m.es.key === "dialogue" ? lookStyles(m.look) : ((m.es && m.es.styles) || []).slice(0, 1);
    if (o.indexOf("caption") >= 0) f.caption = m.caption;
    f.couple = m.couple;
    var b = { family: m.family.key, name: m.name, fields: f, threshold: m.threshold };
    if (sf && sf.id) b.id = sf.id;
    return b;
  }
  /* POST pages {id?, family, name, tiktok, instagram, warming, runBy} (a leading @ is fine: the server drops it).
     5 Dec 2026: warming = the platforms ticked "Still warming up" that have a handle typed */
  function pageBody(pf) {
    pf = pf || {};
    var t = function (v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim(); };
    var b = { family: pf.family, name: t(pf.name), tiktok: t(pf.tiktok).replace(/\s/g, ""), instagram: t(pf.instagram).replace(/\s/g, ""), runBy: t(pf.runBy) };
    var w = Array.isArray(pf.warming) ? pf.warming : [];
    b.warming = PLATS.filter(function (x) { return w.indexOf(x[0]) >= 0 && !!b[x[0]]; }).map(function (x) { return x[0]; });
    if (pf.id) b.id = pf.id;
    return b;
  }
  function styleFromPreset(p) {
    var f = p.fields || {};
    return { id: p.id, family: p.family, name: p.name, mood: f.mood, genre: f.genre, style: f.editStyle, look: lookOf(f.styles), caption: f.caption, couple: f.couple !== false, threshold: p.threshold };
  }
  function pageFromPage(p) { return { id: p.id, family: p.family, name: p.name, tiktok: p.tiktok || "", instagram: p.instagram || "", warming: Array.isArray(p.warming) ? p.warming.slice() : [], runBy: p.runBy || "" }; }
  /* the save row: one label always; off with a hint until the form is complete */
  function saveRow(label, missing) {
    return (missing && !state.suBusy ? '<p class="ednote edsmall fmhint" id="edSuHint">' + esc(missing) + " to save.</p>" : '<p class="ednote edsmall fmhint" id="edSuHint" hidden></p>') +
      '<div class="edacts"><button type="submit" class="edok"' + (state.suBusy || missing ? " disabled" : "") + ">" + esc(state.suBusy ? "Saving…" : label) + '</button><button type="button" class="fm-text" data-sucancel="1">Cancel</button></div>';
  }
  /* Retire, at the foot of Edit: asks first, in place */
  function retireRow(kind, id, name) {
    var key = kind + ":" + id;
    if (state.suArm === key) return '<p class="edq">' + (kind === "s" ? "Retire " + esc(name) + "? Make stops offering it; edits already in its row in Post › Ready can still be taken." : "Retire " + esc(name) + "? It stops getting edits; what it already took stays in Post › Done.") + "</p>" +
      '<div class="edacts"><button type="button" class="fm-danger" data-suretireyes="' + esc(key) + '">Retire</button><button type="button" class="copybtn" data-suretireno="1">Keep it</button></div>';
    return '<button type="button" class="fm-text fm-dangertext" data-suretire="' + esc(key) + '">' + (kind === "s" ? "Retire this style" : "Retire this page") + "</button>";
  }
  function formErr() { return '<p class="ferr" id="edSuErr"' + (state.suErr ? ">" + esc(state.suErr) : " hidden>") + "</p>"; }
  function styleFormHtml(ov, su) {
    var sf = state.sf, m = styleModel(ov, su, sf), was = sf.id ? ((su.presets || []).filter(function (p) { return p.id === sf.id; })[0] || {}).name : "";
    var h = '<form class="wscard edsuform" id="edStyleForm" novalidate><h4>' + (sf.id ? "Edit " + esc(was || "the style") : "New " + esc(m.family.label || "") + " style") + "</h4>";
    /* 6 Dec 2026 (Pages round, persona): a style has no song on purpose; it says so instead of looking like it's missing */
    if (!m.noSong) h += '<p class="ednote edsmall">You pick the song each time you Make.</p>';
    h += '<label>Name<input name="sfname" maxlength="40" autocomplete="off" value="' + esc(sf.name || "") + '" placeholder="e.g. ' + esc((m.family.label || "Style") + " " + (((su.presets || []).filter(function (p) { return p.family === sf.family; }).length) + 1)) + '"></label>';
    if (!m.noSong) h += '<p class="edlab">Mood</p><div class="edtiles">' + m.moods.map(function (x) {
      return '<label class="edtile' + (x.key === m.mood ? " on" : "") + '">' + radio("sfmood", x.key, x.key === m.mood) + "<b>" + esc(x.label) + "</b>" + (x.hint ? "<small>" + esc(x.hint) + "</small>" : "") + "</label>";
    }).join("") + "</div>";
    if (!m.noSong) h += '<p class="edlab">Genre</p><div class="edchips">' + m.genres.map(function (g) {
      return '<label class="edchip' + (g.key === m.genre ? " on" : "") + '">' + radio("sfgenre", g.key, g.key === m.genre) + "<span>" + esc(g.label) + "</span></label>";
    }).join("") + "</div>";
    h += '<p class="edlab">Edit style</p><div class="edstyles">' + m.styles.map(function (s) {
      if (!s.ok) return '<p class="edstyle off" aria-disabled="true"><b>' + esc(s.label) + '</b><small class="edwhy">' + esc(s.why) + "</small></p>";
      return '<label class="edstyle' + (m.es && s.key === m.es.key ? " on" : "") + '">' + radio("sfstyle", s.key, !!m.es && s.key === m.es.key) + "<b>" + esc(s.label) + "</b><small>" + esc(s.hint) + "</small>" + (s.soon ? '<small class="edsoonpill">The Mac mini can\'t make it yet</small>' : "") + "</label>";
    }).join("") + "</div>";
    if (m.es) {
      var o = m.es.options;
      if (o.indexOf("look") >= 0) h += '<p class="edlab">Look</p>' + seg("sflook", looksFor(ov, m.look), m.look) + '<p class="ednote edsmall">' + esc(lookRow(m.look)[2]) + ".</p>";
      if (o.indexOf("caption") >= 0) h += '<p class="edlab">Captions</p>' + seg("sfcaption", (ov.captions || []).map(function (c) { return [c.key, c.label]; }), m.caption);
      if (o.indexOf("couple") >= 0) h += '<label class="edcheck"><input type="checkbox" name="sfcouple"' + (m.couple ? " checked" : "") + "><span>Couple only</span></label>";
    }
    h += '<p class="edlab">Low-stock warning</p><div class="edstep"><button type="button" class="edround" data-sfthr="-1" aria-label="One fewer">−</button><output class="ednum">' + m.threshold + '</output><button type="button" class="edround" data-sfthr="1" aria-label="One more">+</button></div>' +
      '<p class="ednote edsmall">' + (m.threshold ? "HQ warns when fewer than " + m.threshold + " are ready." : "Never warns.") + "</p>";
    /* 6 Dec 2026 (Pages round): the button keeps its name ("Save style"), off with a hint line until the form is complete;
       Retire is at the foot of Edit (it asks first) */
    return h + formErr() + saveRow("Save style", m.missing) + (sf.id ? retireRow("s", sf.id, was) : "") + "</form>";
  }
  function pageFormHtml(su) {
    var pf = state.pf, fams = su.families || [], fam = fams.filter(function (f) { return f.key === pf.family; })[0] || {};
    var was = pf.id ? ((su.pages || []).filter(function (p) { return p.id === pf.id; })[0] || {}).name : "";
    var h = '<form class="wscard edsuform" id="edPageForm" novalidate>' + (pf.id ? "<h4>Edit " + esc(was || "the page") + "</h4>" : state.adding ? "" : "<h4>New page</h4>");
    /* 6 Dec 2026 (fix round): one plain word, "type", for what the code calls a family */
    if (!pf.id && fams.length > 1) h += '<p class="edlab">Type</p>' + seg("pffamily", fams.map(function (f) { return [f.key, f.label]; }), pf.family);
    else h += '<p class="dmeta">Type: <b>' + esc(fam.label || "") + "</b>" + (pf.id ? " (a page keeps its type)" : "") + "</p>";
    h += '<label>Page name<input name="pfname" maxlength="40" autocomplete="off" value="' + esc(pf.name || "") + '" placeholder="The page\'s name"></label>';
    /* 5 Dec 2026 (warming up): under each handle, "Still warming up: not posting here yet" */
    var warm = Array.isArray(pf.warming) ? pf.warming : [];
    var wbox = function (pl) { return '<label class="edcheck edwarm"><input type="checkbox" name="pfwarm_' + pl + '"' + (warm.indexOf(pl) >= 0 ? " checked" : "") + "><span>Not ready for posts yet (no edits, no checks)</span></label>"; };
    h += '<label>TikTok handle<input name="pftiktok" maxlength="31" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(pf.tiktok || "") + '" placeholder="e.g. example_page"></label>' + wbox("tiktok");
    h += '<label>Instagram handle<input name="pfinstagram" maxlength="31" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(pf.instagram || "") + '" placeholder="e.g. example_page"></label>' + wbox("instagram");
    h += '<p class="ednote edsmall">The @ is optional. Leave one empty if the page isn\'t on that app. The same video goes to both, each with its own description. A handle not ready for posts yet gets no edits to post and isn\'t checked until you untick it.</p>';
    /* 6 Dec 2026 (Pages round): Run by is a picker of the people who run pages (a name saved before stays offered) */
    h += runByHtml("pfrunby", pf.runBy || "", teamNames(pf.runBy || ""));
    var b = pageBody(pf), missing = b.name.length < 2 ? "Name it" : "";
    return h + formErr() + saveRow("Save page", missing) + (pf.id ? retireRow("p", pf.id, was) : "") + "</form>";
  }
  /* Set up's styles and pages (both, in that order), as Pages draws them */
  function setupHtml(su, ov) {
    if (!su) return '<p class="ednote">Loading…</p>';
    if (su.error) return '<p class="ednote edwarn">' + esc(su.error) + "</p>";
    return stylesHtml(su, ov) + pagesListHtml(su); /* 6 Dec 2026 (Pages round): Styles, then the Pages list */
  }
  function suMsgHtml() { return state.suMsg ? '<p class="ednote' + (state.suMsg.err ? " edwarn" : " edok2") + '" role="status">' + esc(state.suMsg.text) + "</p>" : ""; }
  /* ---------- Pages and Styles (6 Dec 2026, Pages round; reviewer/REVIEW.md "## Pages round") ----------
     Luke: "the accounts should be one and separate pages and styles". Pages is ONE list: the fan pages (banks/pages.json,
     they get our edits) joined with the accounts recorded by hand or by the bots (ws/farm/accounts.json, the desk) on
     platform + handle (no @, any case). Nothing is moved or copied between the two stores: the join is drawn here, so
     the bots' log_growth, posting_check and post_seen work as before. A retired page claims nothing; a handle that
     changed simply lets its old account show on its own; YouTube accounts and pages that only use our audio show as
     "Recorded only". Styles is its own area. */
  function normH(h) { return String(h == null ? "" : h).replace(/^@+/, "").trim().toLowerCase(); }
  function wsData() { var W = window.HQWorkspace; var d = W && W.data ? W.data() : null; return d && d.workspace === "farm" ? d : null; }
  /* pure: the rows of the Pages list (exported for the tests) */
  function farmList(pages, accounts, posts, track, per) {
    accounts = (accounts || []).filter(function (a) { return a && !a.retired; }); posts = posts || []; pages = pages || [];
    var claimed = {}, rows = [];
    var tpages = (track && Array.isArray(track.pages)) ? track.pages : [];
    pages.filter(function (p) { return p && !p.retired; }).forEach(function (p) {
      var acc = {}, ids = [];
      PLATS.forEach(function (x) {
        if (!p[x[0]]) return;
        var a = accounts.filter(function (y) { return !claimed[y.id] && String(y.platform || "").toLowerCase() === x[0] && normH(y.handle) === normH(p[x[0]]); })[0];
        if (a) { acc[x[0]] = a; claimed[a.id] = 1; ids.push(a.id); }
      });
      var mine = posts.filter(function (q) { return ids.indexOf(q.accountId) >= 0; });
      rows.push(rowFacts({ kind: "page", key: "p:" + p.id, page: p, accounts: acc, posts: mine, per: per, track: tpages.filter(function (t) { return t.id === p.id; })[0] || null }));
    });
    accounts.filter(function (a) { return !claimed[a.id]; }).forEach(function (a) {
      rows.push(rowFacts({ kind: "recorded", key: "a:" + a.id, account: a, accounts: {}, posts: posts.filter(function (q) { return q.accountId === a.id; }), per: per, track: null }));
    });
    var rank = { bad: 0, warn: 1, ok: 2, warm: 3, neu: 4 };
    return rows.sort(function (a, b) { return rank[a.tone] - rank[b.tone] || a.title.toLowerCase().localeCompare(b.title.toLowerCase()); });
  }
  /* a row's status (one pill), its numbers and its title */
  function rowFacts(r) {
    var items = (r.track && r.track.items) || [];
    r.posted = items.filter(function (i) { return i.state === "posted" || i.state === "day"; }).length;
    /* 6 Dec 2026 (Pages re-review #7): waiting leaves out the overdue ones (they are said on their own) */
    r.waiting = items.filter(function (i) { return (i.postState === "taken" || i.postState === "confirming") && i.state !== "missing"; }).length;
    r.overdue = items.filter(function (i) { return i.state === "missing"; }).length;
    var accs = r.kind === "page" ? Object.keys(r.accounts).map(function (k) { return r.accounts[k]; }) : [r.account];
    /* (#3) the totals per account from the server (every post; the list it sends is the latest 40) */
    if (r.per) { r.views = 0; r.recorded = 0; accs.forEach(function (a) { var x = r.per[a.id]; if (x) { r.views += Number(x.views) || 0; r.recorded += Number(x.posts) || 0; } }); }
    else { r.views = r.posts.reduce(function (n, q) { return n + (Number(q.views) || 0); }, 0); r.recorded = r.posts.length; }
    delete r.per;
    var worst = accs.filter(function (a) { return a.status === "banned"; })[0] || accs.filter(function (a) { return a.status === "restricted"; })[0];
    var paused = accs.filter(function (a) { return a.status === "paused"; })[0];
    if (r.kind === "page") {
      var p = r.page, live = PLATS.filter(function (x) { return p[x[0]]; }), warm = Array.isArray(p.warming) ? p.warming : [];
      r.title = p.name || ("@" + (p.tiktok || p.instagram || ""));
      r.runBy = p.runBy || (accs[0] && accs[0].owner) || "";
      if (worst) { r.tone = "bad"; r.pill = worst.status === "banned" ? "Banned" : "Restricted"; }
      else if (r.overdue) { r.tone = "bad"; r.pill = "Overdue " + r.overdue; }
      else if (paused) { r.tone = "warn"; r.pill = "Paused"; }
      else if (live.length && live.every(function (x) { return warm.indexOf(x[0]) >= 0; })) { r.tone = "warm"; r.pill = "Warming up"; }
      else if (!live.length) { r.tone = "neu"; r.pill = "No handle yet"; }
      else { r.tone = "ok"; r.pill = "Posting"; }
    } else {
      var a = r.account;
      r.title = "@" + a.handle; r.runBy = a.owner || "";
      if (worst) { r.tone = "bad"; r.pill = worst.status === "banned" ? "Banned" : "Restricted"; }
      else if (paused) { r.tone = "warn"; r.pill = "Paused"; }
      else { r.tone = "neu"; r.pill = "Track only"; } /* 6 Dec 2026 (Pages fix round): one name, as in + Add a page */
    }
    return r;
  }
  function pagesRows() { var su = state.setup, d = wsData(); return farmList(su && !su.error ? su.pages : [], d ? d.accounts : [], d ? d.posts : [], state.track && !state.track.error ? state.track : null, d && d.rollups ? d.rollups.perAccount : null); }
  function needsLook(rows) { return rows.filter(function (r) { return r.tone === "bad" || r.tone === "warn"; }).length; }
  function pagesHead() {
    if (!state.setup || state.setup.error) return "";
    var rows = pagesRows(), n = needsLook(rows);
    return plural(rows.length, "page", "pages") + " · " + (n ? n + (n === 1 ? " needs a look" : " need a look") : "all fine");
  }
  function plural(n, one, many) { return fmtN(n) + " " + (Number(n) === 1 ? one : many); }
  function fmtN(n) { var x = Number(n) || 0; try { return x.toLocaleString("en-GB"); } catch (e) { return String(x); } }
  /* "2026-11-01" -> "1 Nov" (the year only when it isn't this one) */
  function shortDay(day) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day || ""));
    if (!m) return String(day || "");
    return Number(m[3]) + " " + MONTHS[Number(m[2]) - 1] + (Number(m[1]) !== new Date().getFullYear() ? " " + m[1] : "");
  }
  var PLAT_WORD = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
  /* one chip per platform, with a health dot */
  function chipHtml(pl, handle, acc, warm, check) {
    var tone = "neu", word = "";
    if (acc && (acc.status === "banned" || acc.status === "restricted")) { tone = "bad"; word = acc.status; }
    else if (warm) { tone = "warn"; word = "not ready for posts yet"; }
    /* 6 Dec 2026 (Pages fix round): the state word sits on its own line in the chip (it wrapped mid-handle) */
    else if (acc && acc.status === "paused") { tone = "warn"; word = "paused"; }
    else if (check || (acc && acc.status === "active")) tone = "ok";
    return '<span class="fmchip' + (word ? " fmchip2" : "") + '"><i class="fmhd s-' + tone + '" aria-hidden="true"></i>' + esc(PLAT_WORD[pl] || pl) + " @" + esc(handle) + (word ? ' <em class="s-' + tone + '">' + esc(word) + "</em>" : "") + "</span>";
  }
  function rowChips(r) {
    if (r.kind === "recorded") { var a = r.account, pl = String(a.platform || "").toLowerCase(); return chipHtml(pl, a.handle, a, false, null); }
    var p = r.page, warm = Array.isArray(p.warming) ? p.warming : [];
    var h = PLATS.filter(function (x) { return p[x[0]]; }).map(function (x) { return chipHtml(x[0], p[x[0]], r.accounts[x[0]], warm.indexOf(x[0]) >= 0, r.track && r.track.checks && r.track.checks[x[0]]); }).join("");
    return h || '<span class="fmchip"><i class="fmhd s-neu" aria-hidden="true"></i>No handle yet</span>';
  }
  /* 6 Dec 2026 (Pages fix round, persona): two kinds of numbers, said apart: our edits (taken in Post, seen posted by the
     bots) and the posts recorded by hand or in the bots' growth notes */
  function rowMeta(r) {
    var tag = r.kind === "page" ? famLabelOf(r.page.family) : "", top = [];
    if (tag) top.push(esc(tag));
    if (r.runBy) top.push("Run by " + esc(r.runBy));
    var h = top.length ? '<p class="dmeta">' + top.join(" · ") + "</p>" : "";
    var ed = [];
    if (r.posted) ed.push(fmtN(r.posted) + " posted");
    if (r.waiting) ed.push(fmtN(r.waiting) + " waiting");
    if (r.overdue) ed.push(fmtN(r.overdue) + " overdue");
    if (ed.length) h += '<p class="dmeta">Our edits, last ' + esc((state.track && state.track.days) || 30) + " days: " + ed.join(" · ") + "</p>";
    if (r.recorded) h += '<p class="dmeta">Recorded by hand: ' + esc(plural(r.recorded, "post", "posts")) + " · " + esc(plural(r.views, "view", "views")) + "</p>";
    return h;
  }
  function famLabelOf(k) { var f = ((state.setup && state.setup.families) || []).filter(function (x) { return x.key === k; })[0]; return f ? f.label : ""; }
  function pageRowHtml(r) {
    if (r.kind === "page" && state.pf && state.pf.id === r.page.id) return pageFormHtml(state.setup);
    if (r.kind === "recorded" && state.af && state.af.id === r.account.id) return accFormHtml();
    var open = !!state.pgOpen[r.key], key = esc(r.key), flash = state.pgFlash === r.key ? " fmflash" : "";
    var pill = { ok: "s-ok", bad: "s-bad", warn: "s-warn", warm: "s-neu", neu: "s-neu" }[r.tone];
    /* 6 Dec 2026 (Pages fix round): the type moved to the meta line, so the pill stays beside the name on a phone */
    return '<article class="fmpage t-' + r.tone + flash + '" id="pg-' + key.replace(/[^a-zA-Z0-9_-]/g, "_") + '"><p class="fmpgh"><b>' + esc(r.title) + "</b>" + '<span class="fmpill ' + pill + '">' + esc(r.pill) + "</span></p>" +
      '<p class="fmchips">' + rowChips(r) + "</p>" + rowMeta(r) +
      '<div class="edacts"><button type="button" class="copybtn" data-pgopen="' + key + '" aria-expanded="' + open + '">' + (open ? "Hide details" : "Details") + '</button><button type="button" class="copybtn" data-pgedit="' + key + '">Edit</button></div>' +
      (open ? detailsHtml(r) : "") + "</article>";
  }
  function detailsHtml(r) {
    var h = '<div class="fmdet">', t = state.track;
    if (r.kind === "page" && r.track && t) { var cl = checkLine(r.track, t); if (cl) h += '<p class="edsmall">' + esc(cl) + ".</p>"; }
    var accs = r.kind === "page" ? Object.keys(r.accounts).map(function (k) { return r.accounts[k]; }) : [r.account];
    /* 6 Dec 2026 (Pages re-review #5): a fan page's handle with no account row yet gets the same Health select; picking
       one records the account with that health */
    if (r.kind === "page") PLATS.forEach(function (x) {
      if (!r.page[x[0]] || r.accounts[x[0]]) return;
      h += '<p class="edsmall"><b>' + esc(x[1]) + " @" + esc(r.page[x[0]]) + '</b></p><label class="fmhealth">Health<select data-pghealthnew="' + esc(x[1] + "|" + r.page[x[0]] + "|" + (r.runBy || "")) + '">' + ["active", "paused", "restricted", "banned"].map(function (s2) { return "<option>" + s2 + "</option>"; }).join("") + "</select></label>";
    });
    accs.forEach(function (a) {
      var facts = [a.niche ? esc(a.niche) : "", (a.songs || []).length ? "songs: " + esc(a.songs.join(", ")) : "", a.created ? "since " + esc(shortDay(a.created)) : ""].filter(Boolean).join(" · ");
      h += '<p class="edsmall"><b>' + esc(PLAT_WORD[String(a.platform).toLowerCase()] || a.platform) + " @" + esc(a.handle) + "</b>" + (facts ? " · " + facts : "") + "</p>" +
        '<label class="fmhealth">Health<select data-pghealth="' + esc(a.id) + '">' + ["active", "paused", "restricted", "banned"].map(function (s) { return "<option" + (a.status === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>";
    });
    var ps = r.posts.slice(0, 5);
    h += '<p class="edlab fmreclab">Posts recorded by hand</p>';
    h += ps.length ? '<ul class="edrows">' + ps.map(function (q) {
      return "<li><span>" + esc(PLAT_WORD[String(q.platform).toLowerCase()] || q.platform) + " · " + esc(shortDay(q.date)) + " · " + esc(q.song || "") + (q.contentType ? " · " + esc(q.contentType) : "") + "</span><b>" + (q.views == null ? "views not read" : esc(plural(q.views, "view", "views"))) + "</b></li>";
    }).join("") + "</ul>" : '<p class="dnone">None recorded by hand yet.' + (r.kind === "page" && (r.posted || r.waiting) ? " Our edits it posted are counted above and listed in Post › Done." : "") + "</p>";
    h += state.rp && state.rp.key === r.key ? postFormHtml(r) : '<button type="button" class="fm-text" data-pgpost="' + esc(r.key) + '">+ Record a post</button>';
    if (r.kind === "page") h += '<button type="button" class="fm-text" data-farea="post" data-fpost="done">See its edits in Post › Done ›</button>';
    else if (/^(tiktok|instagram)$/i.test(r.account.platform)) h += '<p class="edsmall">Doesn\'t get our edits.</p><button type="button" class="copybtn" data-pggive="' + esc(r.account.id) + '">Give it our edits</button>';
    return h + "</div>";
  }
  /* Record a post, from a card: the platform is one of the card's handles; create:true makes the account row for a fan
     page's handle that has none yet */
  function postFormHtml(r) {
    var hs = r.kind === "page" ? PLATS.filter(function (x) { return r.page[x[0]]; }).map(function (x) { return [x[1], r.page[x[0]]]; }) : [[r.account.platform, r.account.handle]];
    var songs = ((state.overview && state.overview.songs) || []).map(function (s) { return s.title; });
    var f = function (label, name, type, ph, val) { return "<label>" + esc(label) + '<input name="' + name + '" type="' + (type || "text") + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + (val ? ' value="' + esc(val) + '"' : "") + (type === "text" && /views|likes|shares|saves|follows/.test(name) ? ' inputmode="numeric"' : "") + "></label>"; };
    return '<form class="edsuform fmpostform" id="fmPostForm" data-key="' + esc(r.key) + '" novalidate><h4>Record a post</h4>' +
      '<label>Account<select name="acct">' + hs.map(function (x, i) { return '<option value="' + i + '">' + esc(x[0]) + " @" + esc(x[1]) + "</option>"; }).join("") + "</select></label>" +
      f("Date", "date", "date", "", localDay()) +
      '<label>Song<input name="song" list="fmSongs" placeholder="which of our songs"></label><datalist id="fmSongs">' + songs.map(function (t) { return '<option value="' + esc(t) + '">'; }).join("") + "</datalist>" +
      f("Content type", "contentType", "text", "clip, photo, duet") + '<div class="fmgrid2">' + f("Views", "views", "text") + f("Likes", "likes", "text") + f("Shares", "shares", "text") + f("Saves", "saves", "text") + f("Follows", "follows", "text") + "</div>" +
      f("Link", "link", "url", "https://") + '<p class="ferr" id="fmPostErr"' + (state.rp.err ? ">" + esc(state.rp.err) : " hidden>") + "</p>" +
      '<div class="edacts"><button type="submit" class="edok"' + (state.rp.busy ? " disabled" : "") + ">" + (state.rp.busy ? "Saving…" : "Save post") + '</button><button type="button" class="fm-text" data-pgpostno="1">Cancel</button></div></form>';
  }
  /* the device's own day (toISOString is the UTC day: tomorrow, late in the evening in Brazil) */
  function localDay() { var d = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); }
  /* Track only: an account recorded by hand (add_account), or one being corrected (update_account) */
  function accFormHtml() {
    var af = state.af, team = teamNames(af.owner);
    var h = '<form class="wscard edsuform" id="fmAccForm" novalidate>' + (af.id ? "<h4>Edit @" + esc(af.handle) + "</h4>" : "");
    if (!af.id) h += '<label>Platform<select name="afplatform">' + ["TikTok", "Instagram", "YouTube"].map(function (p) { return "<option" + (af.platform === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select></label>" +
      '<label>Handle<input name="afhandle" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(af.handle || "") + '" placeholder="e.g. example_page"></label><p class="ednote edsmall">The @ is optional.</p>';
    h += '<label>Niche<input name="afniche" maxlength="80" value="' + esc(af.niche || "") + '" placeholder="what it posts"></label>' +
      '<label>Songs<input name="afsongs" maxlength="200" value="' + esc(af.songs || "") + '" placeholder="our songs, separated by commas"></label>' +
      runByHtml("afowner", af.owner, team) +
      '<label>Health<select name="afstatus">' + ["active", "paused", "restricted", "banned"].map(function (s) { return "<option" + ((af.status || "active") === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>";
    if (!af.id) { var d = wsData(); h += '<p class="ednote edsmall">' + esc((d && d.recording) || "This only records a page that already exists.") + "</p>"; }
    var ok = af.id || normH(af.handle).length >= 2;
    h += '<p class="ferr" id="fmAccErr"' + (af.err ? ">" + esc(af.err) : " hidden>") + "</p>" + (ok ? "" : '<p class="ednote edsmall fmhint">Type the handle to save.</p>') +
      '<div class="edacts"><button type="submit" class="edok"' + (af.busy || !ok ? " disabled" : "") + ">" + (af.busy ? "Saving…" : "Save page") + '</button><button type="button" class="fm-text" data-sucancel="1">Cancel</button></div>';
    if (af.id) h += state.accArm === af.id ? '<p class="edq">Stop tracking @' + esc(af.handle) + "? Its posts stay; it leaves the numbers.</p><div class=\"edacts\"><button type=\"button\" class=\"fm-danger\" data-accretireyes=\"" + esc(af.id) + '">Stop tracking</button><button type="button" class="copybtn" data-accretireno="1">Keep it</button></div>'
      : '<button type="button" class="fm-text fm-dangertext" data-accretire="' + esc(af.id) + '">Stop tracking</button>';
    return h + "</form>";
  }
  /* Run by: a picker of the people who run pages (HQ's posters), keeping a name already saved that isn't one of them */
  /* 6 Dec 2026 (Pages fix round, persona): ONE list of who runs pages: HQ's posters, everyone a page is run by and every
     tracked account's owner. Team shows it and Run by offers it. */
  function teamNames(cur) {
    var su = state.setup || {}, d = wsData(), names = [];
    var add = function (n) { n = String(n || "").trim(); if (n && names.indexOf(n) < 0) names.push(n); };
    (su.posters || []).forEach(add);
    (su.pages || []).filter(function (p) { return !p.retired; }).forEach(function (p) { add(p.runBy); });
    (d ? d.accounts || [] : []).filter(function (a) { return !a.retired; }).forEach(function (a) { add(a.owner); });
    add(cur);
    return names;
  }
  function runByHtml(name, cur, names) {
    if (!names.length) return '<label>Run by<input name="' + name + '" maxlength="40" value="' + esc(cur || "") + '"></label>';
    return '<label>Run by<select name="' + name + '"><option value="">Nobody yet</option>' + names.map(function (n) { return '<option' + (n === cur ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select></label>";
  }
  function pagesListHtml(su) {
    var rows = pagesRows(), h = "";
    if (state.adding) h += addFormHtml(su);
    else h += '<button type="button" class="' + (rows.length ? "copybtn" : "sendbtn") + ' fmadd" data-pgadd="1">+ Add a page</button>';
    if (!rows.length && !state.adding) h += '<p class="dnone">No pages yet. Add one: a page that gets our edits, or one you only track.</p>';
    h += rows.map(pageRowHtml).join("");
    var oldPg = (su.pages || []).filter(function (p) { return p.retired; }), d = wsData(), oldAcc = d ? (d.accounts || []).filter(function (a) { return a.retired; }) : [];
    if (oldPg.length || oldAcc.length) h += '<details class="fold edretired"><summary>Retired · ' + (oldPg.length + oldAcc.length) + "</summary>" +
      oldPg.map(function (p) { return '<p class="fmrow"><span>' + esc(p.name) + ' <small class="dmeta">' + esc(famLabelOf(p.family)) + '</small></span><button type="button" class="copybtn" data-suback="p:' + esc(p.id) + '">Bring back</button></p>'; }).join("") +
      oldAcc.map(function (a) { return '<p class="fmrow"><span>@' + esc(a.handle) + ' <small class="dmeta">' + esc(a.platform) + '</small></span><button type="button" class="copybtn" data-accback="' + esc(a.id) + '">Bring back</button></p>'; }).join("") + "</details>";
    return h;
  }
  /* + Add a page: "Gets our edits" (a fan page, Set up's page form) or "Track only" (an account recorded by hand) */
  function addFormHtml(su) {
    var mode = state.adding;
    /* 6 Dec 2026 (Pages fix round, persona): the choice under the New page heading, one line each */
    var h = '<div class="fmaddbox"><h4>New page</h4><div class="edseg fmaddseg" role="radiogroup" aria-label="What kind of page">' + [["edits", "Gets our edits"], ["track", "Track only"]].map(function (x) {
      return '<button type="button" class="' + (mode === x[0] ? "on" : "") + '" data-pgaddmode="' + x[0] + '" aria-pressed="' + (mode === x[0]) + '">' + x[1] + "</button>";
    }).join("") + '</div><p class="edsmall fmaddwhy"><b>Gets our edits:</b> HQ hands it edits to post and the bots check it posted them.<br><b>Track only:</b> just its numbers, recorded by hand or by the bots; no edits from HQ.</p>';
    if (mode === "edits") h += pageFormHtml(su) + '<p class="ednote edsmall">Already tracked? Its numbers join this page by handle.</p>';
    else h += accFormHtml();
    return h + "</div>";
  }
  function pagesHtml(su, ov) {
    var h = suMsgHtml();
    var body = function (f) { return !su ? '<p class="ednote">Loading…</p>' : su.error ? '<p class="ednote edwarn">' + esc(su.error) + "</p>" : f(); };
    h += '<section class="fmsec" id="fmPagesList">' + body(function () { return pagesListHtml(su); }) + "</section>";
    h += '<section class="fmsec" id="fmNumbers"><h2 class="t-lbl">Numbers</h2><div id="fmFarmNums">' + numbersHtml() + "</div></section>";
    h += '<section class="fmsec" id="fmTeam"><div id="fmFarmTeam">' + teamHtml() + "</div></section>";
    h += accountHtml();
    h += '<p class="fmfoot">Social Farm pages are kept separate from the official BADSCANDAL accounts and ad accounts.</p>';
    return h;
  }
  function numbersHtml() {
    var d = wsData();
    if (!d) return '<p class="ednote">Loading…</p>';
    var rows = pagesRows(), nm = d.numbers || {}, roll = d.rollups || {};
    var songs = (roll.viewsPerSong || []).map(function (s) { return "<li><span>" + esc(s.song) + "</span><b>" + esc(plural(s.views, "view", "views")) + "</b></li>"; }).join("");
    return '<p class="fmbig">' + esc(plural(rows.length, "page", "pages")) + " · " + esc(plural(nm.posts, "post", "posts")) + " recorded · " + esc(plural(nm.views, "view", "views")) + "</p>" +
      '<p class="dmeta">Posts recorded by hand or by the bots\' growth notes. The edits the bots saw posted are on each page.</p>' +
      (songs ? '<details class="fold"><summary>Views per song</summary><ul class="edrows">' + songs + "</ul></details>" : "") + tapsHtml();
  }
  /* 6 Dec 2026 (Pages fix round, persona): Spotify taps per page live with the numbers (they were in How it's learning).
     A bio link names a page that isn't on the list: said so */
  function tapsHtml() {
    var sc = state.scores;
    if (!sc || sc.error || !Array.isArray(sc.pages)) return "";
    var su = state.setup || {}, d = wsData(), known = [];
    (su.pages || []).filter(function (p) { return !p.retired; }).forEach(function (p) { known.push(normH(p.tiktok), normH(p.instagram), normH(p.name)); });
    (d ? d.accounts || [] : []).filter(function (a) { return !a.retired; }).forEach(function (a) { known.push(normH(a.handle)); });
    var rows = sc.pages.map(function (p) { var on = known.indexOf(normH(p.page)) >= 0; return "<li><span>" + esc(p.page) + (on ? "" : ' <small class="dmeta">not on the farm list</small>') + "</span><b>" + esc(plural(p.taps, "tap", "taps")) + "</b><i>" + esc(plural(p.visits, "visit", "visits")) + "</i></li>"; }).join("");
    return '<details class="fold"><summary>Spotify taps per page</summary>' + (rows ? '<ul class="edrows">' + rows + '</ul><p class="dmeta">Last 30 days, people only, from each page\'s bio link.</p>'
      : '<p class="dnone">No taps from farm pages yet. Each page\'s bio link is badscandal.com/&lt;song&gt;?utm_source=edits&amp;utm_content=&lt;page&gt;.</p>') + "</details>";
  }
  /* Team: who runs pages (the names Run by offers) and who records them (the bots). People, the logins, is under Your
     login (admins only). */
  function teamHtml() {
    var d = wsData(), names = teamNames(""), bots = d ? (d.team || []) : [];
    var runs = function (n) { return pagesRows().filter(function (r) { return r.runBy === n; }).length; };
    return '<details class="fold"><summary>Team: who runs pages · ' + names.length + "</summary>" +
      (names.length ? '<ul class="edrows">' + names.map(function (n) { var k = runs(n); return "<li><span><b>" + esc(n) + "</b></span><i>" + (k ? esc(plural(k, "page", "pages")) : "no page yet") + "</i></li>"; }).join("") + "</ul>" : '<p class="dnone">Nobody yet.</p>') +
      '<p class="dmeta">Run by offers these names.</p>' +
      (bots.length ? '<p class="edlab">The bots that check and record pages</p><ul class="edrows">' + bots.map(function (t) { return "<li><span><b>" + esc(t.name) + "</b></span><i>" + esc(t.role) + "</i></li>"; }).join("") + "</ul>" : "") + "</details>";
  }
  /* the workspace answer landed (js/hq-workspaces.js): the list, the numbers, the team and the badges follow */
  function pagesPatch() {
    navBadges();
    if (state.sub !== "pages") return;
    var hd = $("fmPagesHead"); if (hd) hd.textContent = pagesHead();
    if (state.pf || state.af || state.rp || state.adding) { var n = $("fmFarmNums"); if (n) n.innerHTML = numbersHtml(); return; }
    var l = $("fmPagesList"), su = state.setup;
    if (l && su && !su.error) l.innerHTML = pagesListHtml(su);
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

  /* ---------- Styles (its own area) ---------- */
  function stylesHead() {
    var su = state.setup;
    if (!su || su.error) return "";
    var live = (su.presets || []).filter(function (p) { return !p.retired; }), low = live.filter(function (p) { return p.low; }).length;
    return plural(live.length, "style", "styles") + " · " + (low ? low + " low" : "all stocked");
  }
  function stylesHtml(su, ov) {
    var h = suMsgHtml();
    if (!su) return h + '<p class="ednote">Loading…</p>';
    if (su.error) return h + '<p class="ednote edwarn">' + esc(su.error) + "</p>";
    var fams = su.families || [], presets = su.presets || [], busy = !!state.sf;
    var any = presets.some(function (p) { return !p.retired; });
    if (!any && !state.sf) h += '<p class="dnone">No styles yet. A style is a saved set of Make\'s options; Make fills one at a time and its edits get their own row in Post › Ready.</p>';
    var old = presets.filter(function (p) { return p.retired; });
    fams.forEach(function (f) {
      var live = presets.filter(function (p) { return p.family === f.key && !p.retired; }).sort(function (a, b) { return (b.low ? 1 : 0) - (a.low ? 1 : 0); });
      var forming = state.sf && !state.sf.id && state.sf.family === f.key;
      if (!live.length && !forming) {
        h += '<p class="fmemptyrow"><span>' + esc(f.label) + ": no style yet</span>" + (busy ? "" : '<button type="button" class="fm-text" data-sunew="s:' + esc(f.key) + '">+ Add</button>') + "</p>";
        return;
      }
      h += '<section class="fmsec fmfam"><h2 class="t-lbl">' + esc(f.label) + '</h2><div class="fmstylegrid">';
      if (forming) h += styleFormHtml(ov, su);
      h += live.map(function (p) { return state.sf && state.sf.id === p.id ? styleFormHtml(ov, su) : styleCard(p); }).join("");
      h += "</div>" + (busy ? "" : '<button type="button" class="fm-text" data-sunew="s:' + esc(f.key) + '">+ New ' + esc(f.label) + " style</button>") + "</section>";
    });
    if (old.length) h += '<details class="fold edretired"><summary>Retired styles · ' + old.length + "</summary>" + old.map(function (p) { return '<p class="fmrow"><span>' + esc(p.name) + '</span><button type="button" class="copybtn" data-suback="s:' + esc(p.id) + '">Bring back</button></p>'; }).join("") + "</details>";
    h += '<section class="fmsec" id="fmLearnSec"><div id="edLearn">' + learnHtml() + "</div></section>";
    return h;
  }
  /* a style card: name (+ low), what it is, a stock meter, Make more, and the low-stock number changed right here */
  function styleCard(p) {
    var thr = Number(p.threshold) || 0, ready = Number(p.ready) || 0, busy = state.thrBusy === p.id;
    var fill = Math.max(0, Math.min(100, Math.round(100 * ready / Math.max(1, thr ? thr * 2 : Math.max(ready, 10)))));
    var tone = ready === 0 && thr ? "bad" : p.low ? "warn" : "ok";
    return '<article class="fmstyle t-' + (p.low ? "warn" : "ok") + '" id="st-' + esc(p.id) + '"><p class="fmpgh"><b>' + esc(p.name) + "</b>" + (p.low ? '<span class="fmpill s-warn">low</span>' : "") + "</p>" +
      '<p class="edsul">' + esc(p.line || "") + "</p>" +
      '<div class="fmmeter s-' + tone + '" role="img" aria-label="' + esc(ready) + ' ready"><i style="width:' + fill + '%"></i></div>' +
      '<div class="fmstock"><span><b>' + esc(fmtN(ready)) + " ready</b> · " + (thr ? "warns under" : "never warns") + "</span>" +
      '<span class="fmthr"><button type="button" class="edround" data-sthr="' + esc(p.id) + '|-1" aria-label="Warn at one fewer"' + (busy || thr <= 0 ? " disabled" : "") + '>−</button><output aria-live="polite">' + esc(thr) + '</output><button type="button" class="edround" data-sthr="' + esc(p.id) + '|1" aria-label="Warn at one more"' + (busy ? " disabled" : "") + ">+</button></span></div>" +
      '<div class="edacts"><button type="button" class="' + (p.low ? "edok" : "copybtn") + '" data-elowmake="' + esc(p.id) + '">Make more</button><button type="button" class="copybtn" data-suedit="s:' + esc(p.id) + '">Edit</button></div></article>';
  }
  /* the low-stock number, saved on its own: the style as it is with the new number (POST presets) */
  function setThreshold(id, delta) {
    var su = state.setup, p = su && (su.presets || []).filter(function (x) { return x.id === id; })[0];
    if (!p || state.thrBusy) return Promise.resolve(false);
    var thr = clampThr((Number(p.threshold) || 0) + delta, 5);
    if (sample()) { p.threshold = thr; p.low = thr > 0 && (Number(p.ready) || 0) < thr; state.suMsg = { text: "Sample: changed here only, nothing is saved." }; drawMain(); return Promise.resolve(false); }
    state.thrBusy = id; drawMain();
    return post("presets", { id: p.id, family: p.family, name: p.name, fields: p.fields, threshold: thr }).then(function (res) {
      state.thrBusy = "";
      if (res && res.s === 200 && res.j && res.j.ok) { p.threshold = thr; p.low = thr > 0 && (Number(p.ready) || 0) < thr; state.suMsg = { text: p.name + " warns under " + thr + " now." }; drawMain(); afterSetup(); return true; }
      state.suMsg = { err: true, text: (res && res.j && res.j.error) || "Couldn't save that. Nothing changed." }; drawMain(); return false;
    }, function () { state.thrBusy = ""; state.suMsg = { err: true, text: "No connection. Nothing changed." }; drawMain(); return false; });
  }
  /* 6 Dec 2026 (Social Farm UI overhaul): the header's Sources button (where "Logged in as" and Log out live) is hidden in
     the Farm, so who is logged in, People (admins) and Log out are here. The buttons press the header's own. */
  function me() { return (window.HQ && window.HQ.me) || null; }
  function accountHtml() {
    var m = me(), who = (m && m.name) || poster();
    return '<section class="fmaccount" id="fmAccount" aria-label="Your login"><p class="fmwho">' + (who ? "Logged in as <b>" + esc(who) + "</b>" : "Logged in") + "</p>" +
      '<div class="fmacts">' + (m && m.role === "admin" ? '<button type="button" class="copybtn" data-fmpeople="1">Who can log in to HQ</button>' : "") + '<button type="button" class="copybtn" data-fmlogout="1">Log out</button></div></section>';
  }
  function askMe() {
    if (me() || state.meAsked || !(window.HQ && window.HQ.getJSON)) return;
    state.meAsked = true;
    window.HQ.getJSON("/api/admin/session").then(function (r) {
      if (r && r.s === 200 && r.j && r.j.me && window.HQ) { window.HQ.me = r.j.me; var a = $("fmAccount"); if (a) a.outerHTML = accountHtml(); }
    }, function () {});
  }
  /* after a style or page changed: Set up, Make's styles (the overview) and the banks read again */
  function afterSetup() {
    state.setup = state.setup && !state.setup.error ? state.setup : null;
    loadSetup();
    once("overview").then(function (res) { if (res && res.s === 200 && res.j && !res.j.error) { state.overview = res.j; var top = $("edTop"); if (top) top.innerHTML = topHtml(); } }, function () {});
    loadPosts();
  }
  function setupDone(text) { state.sf = null; state.pf = null; state.af = null; state.adding = ""; state.suErr = ""; state.suArm = ""; state.suMsg = { text: text }; drawMain(); afterSetup(); }
  function saveForm(kind) {
    var ov = state.overview, su = state.setup;
    if (!su || state.suBusy) return Promise.resolve(false);
    var body, path;
    if (kind === "style") {
      var m = styleModel(ov, su, state.sf);
      if (m.missing) { state.suErr = m.missing + " first."; drawMain(); return Promise.resolve(false); }
      body = styleBody(ov, su, state.sf); path = "presets";
    } else {
      body = pageBody(state.pf); path = "pages";
      if (body.name.length < 2) { state.suErr = "Give the page a name first."; drawMain(); return Promise.resolve(false); }
    }
    if (sample()) { setupDone("Sample: nothing was saved. A real save closes the form like this."); return Promise.resolve(false); } /* 6 Dec 2026 (Pages fix round) */
    state.suBusy = true; state.suErr = ""; drawMain();
    return post(path, body).then(function (res) {
      state.suBusy = false;
      if (res && res.s === 200 && res.j && res.j.ok) { setupDone("Saved " + body.name + "."); return true; }
      state.suErr = (res && res.j && res.j.error) || "Couldn't save that. Nothing changed."; drawMain(); return false;
    }, function () { state.suBusy = false; state.suErr = "No connection. Nothing changed."; drawMain(); return false; });
  }
  /* retire or bring back: key "s:<id>" (a style) or "p:<id>" (a page) */
  function retire(key, retired) {
    var kind = key.slice(0, 1), id = key.slice(2);
    state.suArm = "";
    if (sample()) { setupDone("Sample: nothing was saved. A real retire closes the form like this."); return Promise.resolve(false); }
    return post(kind === "s" ? "presets/retire" : "pages/retire", { id: id, retired: retired }).then(function (res) {
      var x = res && res.j && (res.j.preset || res.j.page);
      if (res && res.s === 200 && res.j && res.j.ok) { setupDone((x && x.name ? x.name : "It") + (retired ? " is retired." : " is back.")); return true; }
      state.suMsg = { err: true, text: (res && res.j && res.j.error) || "Couldn't change that. Nothing changed." }; drawMain(); return false;
    }, function () { state.suMsg = { err: true, text: "No connection. Nothing changed." }; drawMain(); return false; });
  }

  /* 6 Dec 2026 (Pages round): Track only (add_account) or Edit of a recorded account (update_account) */
  function saveAccount() {
    var af = state.af;
    if (!af || af.busy) return Promise.resolve(false);
    var body = af.id ? { action: "update_account", id: af.id, niche: af.niche || "", songs: af.songs || "", owner: af.owner || "", status: af.status || "active" }
      : { action: "add_account", platform: af.platform || "TikTok", handle: normH(af.handle), niche: af.niche || "", songs: af.songs || "", owner: af.owner || "", status: af.status || "active" };
    if (!af.id && normH(af.handle).length < 2) { af.err = "Type the handle first."; drawMain(); return Promise.resolve(false); }
    if (sample()) { state.af = null; state.adding = ""; state.suMsg = { text: "Sample: nothing was saved. A real save closes the form like this." }; drawMain(); return Promise.resolve(false); }
    af.busy = true; af.err = ""; drawMain();
    return deskAct(body).then(function (res) {
      af.busy = false;
      if (res && res.s === 200 && res.j && !res.j.error) { var a = res.j.account || {}; state.af = null; state.adding = ""; state.suMsg = { text: (a.broughtBack ? "@" + a.handle + " was under Retired: it's tracked again." : "Saved @" + (a.handle || body.handle || af.handle) + ".") }; state.pgFlash = a.id ? "a:" + a.id : ""; drawMain(); return true; }
      af.err = (res && res.j && res.j.error) || "Couldn't save that. Nothing changed."; drawMain(); return false;
    });
  }
  function savePost(f) {
    var rp = state.rp, r = rp && pagesRows().filter(function (x) { return x.key === rp.key; })[0];
    if (!r || rp.busy) return Promise.resolve(false);
    var hs = r.kind === "page" ? PLATS.filter(function (x) { return r.page[x[0]]; }).map(function (x) { return [x[1], r.page[x[0]]]; }) : [[r.account.platform, r.account.handle]];
    var pick2 = hs[Number(f.elements.acct.value) || 0] || hs[0];
    var body = { action: "add_post", platform: pick2[0], handle: pick2[1], create: true, owner: r.runBy || "" };
    ["date", "song", "contentType", "views", "likes", "shares", "saves", "follows", "link"].forEach(function (k) { if (f.elements[k]) body[k] = f.elements[k].value; });
    if (!String(body.song || "").trim()) { rp.err = "Which of our songs did it use?"; drawMain(); return Promise.resolve(false); }
    if (sample()) { state.rp = null; state.suMsg = { text: "Sample: nothing was saved. A real save closes the form like this." }; drawMain(); return Promise.resolve(false); }
    rp.busy = true; rp.err = ""; drawMain();
    return deskAct(body).then(function (res) {
      rp.busy = false;
      if (res && res.s === 200 && res.j && !res.j.error) { state.rp = null; state.suMsg = { text: "Post saved." }; drawMain(); return true; }
      rp.err = (res && res.j && res.j.error) || "Couldn't save that. Nothing changed."; drawMain(); return false;
    });
  }

  /* ---------- videos: play what's on screen, muted; tap for sound ---------- */
  function stopVideos() {
    if (observer) { observer.disconnect(); observer = null; }
    [].forEach.call(document.querySelectorAll("#editsBody video"), function (v) { try { v.pause(); } catch (e) {} });
  }
  function watchVideos(root) {
    var vids = root.querySelectorAll("video[data-src]");
    if (!vids.length) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* 30 Nov 2026 (speed): a preview is fetched ONLY when its card is on screen and the Edits side is the one
       shown (the videos carry preload="none" and their address in data-src until then). A browser that cannot
       say what is on screen used to fetch every preview at once: now it fetches none until one is tapped. */
    if (!("IntersectionObserver" in window)) return;
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting && en.intersectionRatio >= 0.5 && shown()) {
          if (!v.getAttribute("src")) v.src = v.getAttribute("data-src");
          if (!reduce || state.sound === v.getAttribute("data-eid")) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        } else { try { v.pause(); } catch (e) {} }
      });
    }, { threshold: [0, 0.5] });
    [].forEach.call(vids, function (v) { observer.observe(v); });
  }
  function toggleSound(id) {
    state.sound = state.sound === id ? "" : id;
    [].forEach.call(document.querySelectorAll("#editsBody video[data-eid]"), function (v) {
      var on = v.getAttribute("data-eid") === state.sound;
      v.muted = !on;
      var tag = v.parentNode.querySelector(".edsound");
      if (tag) tag.textContent = on ? "Sound on" : "Muted";
      if (on) { if (!v.getAttribute("src")) v.src = v.getAttribute("data-src"); v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    });
  }

  /* ---------- decisions ---------- */
  function showErr(id, text) {
    var p = document.querySelector('[data-eerr="' + id + '"]');
    if (p) { p.hidden = false; p.textContent = text; }
  }
  /* A tap shows its result at once (green border for Approve); the save runs behind it, and a failed save puts the card back. */
  function mark(id, choice, note) {
    state.decided[id] = { choice: choice, note: note || "", undoUntil: Date.now() + 600000, saving: true };
    if (state.why === id) state.why = "";
    if (state.like === id) state.like = "";
    patch(id);
  }
  function decide(id, choice, note) {
    /* 6 Dec 2026 (fix round, persona): the sample shows the decision on the card too (it took it back at once, so a tap
       seemed to do nothing), said as a sample; nothing is sent */
    if (sample()) { var sd = state.decided[id]; if (sd) { sd.saving = false; sd.sample = true; } patch(id); return Promise.resolve(false); }
    function failed(text) { delete state.decided[id]; patch(id); showErr(id, text); return false; }
    return post("decide", { id: id, choice: choice, note: note || "" }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) {
        var d = state.decided[id];
        if (d) { d.saving = false; d.undoUntil = res.j.undoUntil || Date.now() + 600000; }
        patch(id);
        setTimeout(function () { if (state.sub === "review") draw(); count(); }, 600000 + 500);
        return true;
      }
      return failed((res && res.j && res.j.error) || "Couldn't save that. Nothing changed.");
    }, function () { return failed("No connection. Nothing changed."); });
  }
  function approveAll() {
    var list = onScreen();
    state.busy = true; state.allArm = 0;
    list.forEach(function (it) { mark(it.id, "approve"); });
    var btn = document.querySelector("#editsBody [data-eallyes]");
    if (btn) { btn.disabled = true; btn.textContent = "Saving " + list.length + "…"; }
    var i = 0;
    (function next() {
      if (i >= list.length) { state.busy = false; draw(); count(); return; }
      decide(list[i++].id, "approve").then(next);
    })();
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-farea],[data-fpost],[data-esub],[data-eok],[data-eno],[data-elikeopen],[data-elike],[data-enote],[data-ecancel],[data-eundo],[data-etap],[data-emore],[data-egenre],[data-eall],[data-eallyes],[data-eallno],[data-enew],[data-ejcancel],[data-ejyes],[data-ejkeep],[data-ejagain],[data-pdl],[data-psave],[data-pfile],[data-pyes],[data-pnot],[data-pundo],[data-mkopen],[data-mkwhy],[data-mkn],[data-mkset],[data-mklast]," +
      "[data-fmlogout],[data-fmpeople],[data-elowmake],[data-pbank],[data-ptake],[data-pback],[data-pbackyes],[data-pbackno],[data-psort],[data-pmark],[data-pmarkyes],[data-pmarkno],[data-sunew],[data-suedit],[data-suretire],[data-suretireyes],[data-suretireno],[data-suback],[data-sucancel],[data-sfthr]," +
      "[data-pgopen],[data-pgedit],[data-pgadd],[data-pgaddmode],[data-pgpost],[data-pgpostno],[data-pggive],[data-accretire],[data-accretireyes],[data-accretireno],[data-accback],[data-sthr]");
    if (!t) return;
    /* the Farm's bar (outside #editsBody), a tile or a link to an area, a Post part */
    if (t.hasAttribute("data-farea")) { if (!inFarm()) return; tap(); setArea(t.getAttribute("data-farea"), t.getAttribute("data-fpost") || "", t.getAttribute("data-fto") || ""); return; }
    if (t.hasAttribute("data-fpost") && t.closest("#editsBody")) { state.post = t.getAttribute("data-fpost"); state.readyMsg = ""; tap(); setArea("post", state.post); return; }
    if (t.hasAttribute("data-fmlogout") && t.closest("#farmNav")) { var lo0 = $("logout"); if (lo0) lo0.click(); return; }
    if (!t.closest("#editsBody")) return;
    /* an old tab name inside a card ("Set up", "Make a style first"): its new place */
    if (t.hasAttribute("data-esub")) { setArea(t.getAttribute("data-esub")); return; }
    if (t.hasAttribute("data-etap")) { toggleSound(t.getAttribute("data-etap")); return; }
    if (t.hasAttribute("data-fmlogout")) { var lo = $("logout"); if (lo) lo.click(); return; }
    if (t.hasAttribute("data-fmpeople")) { var pb = $("peopleBtn"); if (pb) pb.click(); return; }
    /* 5 Dec 2026 (style banks) */
    if (t.hasAttribute("data-elowmake")) { makeMore(t.getAttribute("data-elowmake")); return; }
    if (t.hasAttribute("data-pbank")) { var nb = t.getAttribute("data-pbank"); state.swap = nb !== state.bank; state.bank = nb; state.readyMsg = ""; tap(); drawReady(); return; }
    if (t.hasAttribute("data-ptake")) { take(t.getAttribute("data-ptake")); return; }
    if (t.hasAttribute("data-pback")) { state.pbArm = t.getAttribute("data-pback"); redrawHere(); return; }
    if (t.hasAttribute("data-pbackno")) { state.pbArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pbackyes")) { putBack(t.getAttribute("data-pbackyes")); return; }
    if (t.hasAttribute("data-psort")) { sortPost(t.getAttribute("data-psort")); return; }
    /* 5 Dec 2026: Mark posted on <platform> asks first, in place */
    if (t.hasAttribute("data-pmark")) { state.markArm = t.getAttribute("data-pmark"); state.pbArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pmarkno")) { state.markArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pmarkyes")) { markPosted(t.getAttribute("data-pmarkyes")); return; }
    /* 6 Dec 2026 (Pages round): the Pages list and the Styles cards */
    if (t.hasAttribute("data-pgopen")) { var ok = t.getAttribute("data-pgopen"); state.pgOpen[ok] = !state.pgOpen[ok]; if (!state.pgOpen[ok] && state.rp && state.rp.key === ok) state.rp = null; drawMain(); return; }
    if (t.hasAttribute("data-pgedit")) {
      var gk = t.getAttribute("data-pgedit"), gid = gk.slice(2), su2 = state.setup || {}, dd = wsData();
      state.suMsg = null; state.suErr = ""; state.suArm = ""; state.adding = ""; state.sf = null; state.pf = null; state.af = null;
      if (gk.charAt(0) === "p") { var pg2 = (su2.pages || []).filter(function (x) { return x.id === gid; })[0]; if (pg2) state.pf = pageFromPage(pg2); }
      else { var ac = dd && (dd.accounts || []).filter(function (x) { return x.id === gid; })[0]; if (ac) state.af = { id: ac.id, platform: ac.platform, handle: ac.handle, niche: ac.niche || "", songs: (ac.songs || []).join(", "), owner: ac.owner || "", status: ac.status }; }
      drawMain(); return;
    }
    if (t.hasAttribute("data-pgadd")) { state.suMsg = null; state.suErr = ""; state.sf = null; state.af = null; state.adding = "edits"; var fams2 = (state.setup && state.setup.families) || []; state.pf = { family: fams2[0] ? fams2[0].key : "", runBy: poster() }; drawMain(); var fi = document.querySelector("#edPageForm input[name=pfname]"); if (fi && fi.focus) fi.focus(); return; }
    if (t.hasAttribute("data-pgaddmode")) {
      /* 6 Dec 2026 (Pages re-review #10): only the handle crosses over, and only to the box of its own app; the rest is cleared */
      var md = t.getAttribute("data-pgaddmode"), fromPf = state.pf, fromAf = state.af;
      if (md === state.adding) return;
      state.adding = md; state.suErr = "";
      if (md === "edits") {
        var fams3 = (state.setup && state.setup.families) || [];
        state.pf = { family: fams3[0] ? fams3[0].key : "", runBy: (fromAf && fromAf.owner) || poster(), name: "", tiktok: "", instagram: "" };
        if (fromAf && fromAf.handle && /^(TikTok|Instagram)$/.test(fromAf.platform)) state.pf[fromAf.platform.toLowerCase()] = normH(fromAf.handle);
        state.af = null;
      } else {
        var ph = fromPf && fromPf.tiktok ? ["TikTok", fromPf.tiktok] : fromPf && fromPf.instagram ? ["Instagram", fromPf.instagram] : ["TikTok", ""];
        state.af = { platform: ph[0], handle: normH(ph[1]), owner: (fromPf && fromPf.runBy) || poster(), status: "active" };
        state.pf = null;
      }
      drawMain(); return;
    }
    if (t.hasAttribute("data-pgpost")) { state.rp = { key: t.getAttribute("data-pgpost") }; drawMain(); var pf2 = document.querySelector("#fmPostForm input[name=song]"); if (pf2 && pf2.focus) pf2.focus(); return; }
    if (t.hasAttribute("data-pgpostno")) { state.rp = null; drawMain(); return; }
    if (t.hasAttribute("data-pggive")) {
      var gd = wsData(), ga = gd && (gd.accounts || []).filter(function (x) { return x.id === t.getAttribute("data-pggive"); })[0];
      if (!ga) return;
      var fams4 = (state.setup && state.setup.families) || [], np = { family: fams4[0] ? fams4[0].key : "", runBy: ga.owner || poster(), name: "" };
      np[String(ga.platform).toLowerCase()] = ga.handle;
      state.adding = "edits"; state.af = null; state.pf = np; state.suMsg = null; drawMain(); try { window.scrollTo(0, 0); } catch (e) {} return;
    }
    if (t.hasAttribute("data-accretire")) { state.accArm = t.getAttribute("data-accretire"); drawMain(); return; }
    if (t.hasAttribute("data-accretireno")) { state.accArm = ""; drawMain(); return; }
    if (t.hasAttribute("data-accretireyes") || t.hasAttribute("data-accback")) {
      var rid = t.getAttribute("data-accretireyes") || t.getAttribute("data-accback"), back = t.hasAttribute("data-accback");
      state.accArm = "";
      deskAct({ action: "retire_account", id: rid, retired: !back }).then(function (res) {
        if (res && res.s === 200 && res.j && !res.j.error) { state.af = null; state.suMsg = { text: back ? "It's tracked again." : "Stopped tracking it. Its posts stay." }; }
        else state.suMsg = { err: true, text: (res && res.j && res.j.error) || "Couldn't change that. Nothing changed." };
        drawMain();
      });
      return;
    }
    if (t.hasAttribute("data-sthr")) { var th = t.getAttribute("data-sthr").split("|"); tap(); setThreshold(th[0], parseInt(th[1], 10)); return; }
    if (t.hasAttribute("data-sunew")) {
      var nk = t.getAttribute("data-sunew"), fam = nk.slice(2);
      state.suMsg = null; state.suErr = "";
      if (nk.charAt(0) === "s") state.sf = { family: fam, couple: true, threshold: (state.setup && state.setup.defaultThreshold) || 5 };
      else state.pf = { family: fam, runBy: poster() };
      drawMain();
      var first = document.querySelector("#edStyleForm input[name=sfname], #edPageForm input[name=pfname]"); if (first && first.focus) first.focus();
      return;
    }
    if (t.hasAttribute("data-suedit")) {
      var ek = t.getAttribute("data-suedit"), eid = ek.slice(2), su = state.setup || {};
      state.suMsg = null; state.suErr = ""; state.suArm = "";
      if (ek.charAt(0) === "s") { var pr = (su.presets || []).filter(function (x) { return x.id === eid; })[0]; if (pr) state.sf = styleFromPreset(pr); }
      else { var pg = (su.pages || []).filter(function (x) { return x.id === eid; })[0]; if (pg) state.pf = pageFromPage(pg); }
      drawMain(); return;
    }
    if (t.hasAttribute("data-suretire")) { state.suArm = t.getAttribute("data-suretire"); drawMain(); return; }
    if (t.hasAttribute("data-suretireno")) { state.suArm = ""; drawMain(); return; }
    if (t.hasAttribute("data-suretireyes")) { retire(t.getAttribute("data-suretireyes"), true); return; }
    if (t.hasAttribute("data-suback")) { retire(t.getAttribute("data-suback"), false); return; }
    if (t.hasAttribute("data-sucancel")) { state.sf = null; state.pf = null; state.af = null; state.adding = ""; state.suErr = ""; state.suArm = ""; drawMain(); return; }
    if (t.hasAttribute("data-sfthr")) {
      if (!state.sf) return;
      var m0 = styleModel(state.overview, state.setup, state.sf);
      state.sf.threshold = clampThr(m0.threshold + parseInt(t.getAttribute("data-sfthr"), 10), 5); tap(); redrawForm("[data-sfthr=\"" + t.getAttribute("data-sfthr") + "\"]"); return;
    }
    /* Make (3 Dec 2026): reopen an answered section, say why a grey choice can't be picked, How many, Same as last */
    if (t.hasAttribute("data-mkopen") || t.hasAttribute("data-mkwhy") || t.hasAttribute("data-mkn") || t.hasAttribute("data-mkset") || t.hasAttribute("data-mklast")) {
      var ov = state.overview, mk = state.mk || (state.mk = {});
      if (!ov) return;
      if (t.hasAttribute("data-mkopen")) { var k = t.getAttribute("data-mkopen"); mk.open = mk.open === k ? "" : k; }
      else if (t.hasAttribute("data-mkwhy")) mk.why = t.getAttribute("data-mkwhy");
      else if (t.hasAttribute("data-mkn")) pick(ov, mk, "n", makeModel(ov, mk).n + parseInt(t.getAttribute("data-mkn"), 10));
      else if (t.hasAttribute("data-mkset")) pick(ov, mk, "n", t.getAttribute("data-mkset"));
      else { var last = readLast(); if (last) state.mk = fromLast(ov, last); }
      var said = t.hasAttribute("data-mkn") || t.hasAttribute("data-mkset") ? makeModel(ov, mk).n + (makeModel(ov, mk).n === 1 ? " edit" : " edits") : "";
      tap(); state.mkMsg = null; redrawMake(said); return;
    }
    if (t.hasAttribute("data-pdl")) { download(t.getAttribute("data-pdl")); return; }
    if (t.hasAttribute("data-psave")) { saveToPhone(t.getAttribute("data-psave")); return; }
    if (t.hasAttribute("data-pfile")) { saveToPhone(t.getAttribute("data-pfile"), true); return; }
    if (t.hasAttribute("data-pyes")) { confirmSaved(t.getAttribute("data-pyes")); return; }
    if (t.hasAttribute("data-pnot")) { var nd = state.dl[t.getAttribute("data-pnot")]; if (nd) { nd.phase = "file"; nd.note = ""; patchPost(t.getAttribute("data-pnot")); } return; }
    if (t.hasAttribute("data-pundo")) { undoSaved(t.getAttribute("data-pundo")); return; }
    if (t.hasAttribute("data-ejagain")) { makeAgain(t.getAttribute("data-ejagain")); return; }
    if (t.hasAttribute("data-ejcancel")) { state.jcancel = t.getAttribute("data-ejcancel"); state.jerr = null; drawJobs(); return; }
    if (t.hasAttribute("data-ejkeep")) { state.jcancel = ""; state.jerr = null; drawJobs(); return; }
    if (t.hasAttribute("data-ejyes")) { cancelJob(t.getAttribute("data-ejyes")); return; }
    if (t.hasAttribute("data-emore")) { state.shown += 12; draw(); return; }
    if (t.hasAttribute("data-egenre")) { tap(); setGenre(t.getAttribute("data-egenre")); return; }
    if (t.hasAttribute("data-enew")) {
      if (!state.fresh) return;
      /* the new list, plus any card decided a moment ago (it keeps its Undo while it can) */
      var ids = {};
      state.fresh.forEach(function (x) { ids[x.id] = 1; });
      var kept = (state.review || []).filter(function (x) { return !ids[x.id] && state.decided[x.id]; });
      state.review = state.fresh.concat(kept); state.fresh = null; count(); draw(); return;
    }
    if (t.hasAttribute("data-eall")) {
      if (state.busy) return;
      state.allArm = 1; allPatch(); return; /* 6 Dec 2026 (fix round): the sample can try it too (it marks the cards, sends nothing) */
    }
    if (t.hasAttribute("data-eallno")) { state.allArm = 0; allPatch(); return; }
    if (t.hasAttribute("data-eallyes")) { if (!state.busy) approveAll(); return; }
    if (t.hasAttribute("data-eok")) { var id = t.getAttribute("data-eok"); mark(id, "approve"); patch(id); decide(id, "approve"); return; }
    if (t.hasAttribute("data-eno") || t.hasAttribute("data-elikeopen")) {
      /* one box open at a time: Reject's "Why?" or Approve's optional note */
      var was = [state.why, state.like], nowId = t.getAttribute(t.hasAttribute("data-eno") ? "data-eno" : "data-elikeopen");
      state.why = t.hasAttribute("data-eno") ? nowId : ""; state.like = state.why ? "" : nowId;
      was.forEach(function (w) { if (w && w !== nowId) patch(w); });
      patch(nowId);
      var box = document.querySelector('[data-' + (state.why ? "enotefor" : "elikefor") + '="' + nowId + '"]');
      if (box) box.focus();
      return;
    }
    if (t.hasAttribute("data-ecancel")) { var back = [state.why, state.like]; state.why = ""; state.like = ""; back.forEach(function (w) { if (w) patch(w); }); return; }
    if (t.hasAttribute("data-enote")) {
      var nid = t.getAttribute("data-enote"), inp = document.querySelector('[data-enotefor="' + nid + '"]');
      var note = inp ? inp.value.replace(/\s+/g, " ").trim() : "";
      if (note.length < NOTE_MIN) { showErr(nid, "Say why you're rejecting it: which moment, what's wrong."); if (inp) inp.focus(); return; }
      mark(nid, "reject", note); decide(nid, "reject", note); return;
    }
    if (t.hasAttribute("data-elike")) {
      var lid = t.getAttribute("data-elike"), lin = document.querySelector('[data-elikefor="' + lid + '"]');
      var liked = lin ? lin.value.replace(/\s+/g, " ").trim() : "";
      mark(lid, "approve", liked); decide(lid, "approve", liked); return;
    }
    if (t.hasAttribute("data-eundo")) {
      var uid = t.getAttribute("data-eundo");
      if (state.decided[uid] && state.decided[uid].sample) { delete state.decided[uid]; patch(uid); return; }
      t.disabled = true;
      post("undo", { id: uid }).then(function (res) {
        if (res && res.s === 200 && res.j && res.j.ok) { delete state.decided[uid]; patch(uid); return; }
        showErr(uid, (res && res.j && res.j.error) || "Couldn't undo.");
        t.disabled = false;
      }, function () { showErr(uid, "No connection. Nothing changed."); t.disabled = false; });
    }
  });
  /* 5 Dec 2026: "Make more" on a low-stock line: Make, on that style */
  function makeMore(id) {
    var mk = state.mk || (state.mk = {});
    if (state.overview) pick(state.overview, mk, "preset", id); else mk.preset = id;
    mk.open = ""; state.mkMsg = null;
    setArea("make");
  }
  /* 6 Dec 2026 (UI overhaul): the folded "Waiting to be posted" list stays as Luke left it when the page is drawn again */
  document.addEventListener("toggle", function (ev) { var d = ev.target; if (d && d.classList && d.classList.contains("edtakenlist")) state.heldOpen = !!d.open; if (d && d.classList && d.classList.contains("fmfin")) state.finOpen = !!d.open; if (d && d.id === "fmLearn") state.learnOpen = !!d.open; }, true);
  /* Set up's forms: draw again after a pick, the focus back on the same control */
  function redrawForm(sel) {
    var a = document.activeElement, keep = sel || (a && a.name ? '[name="' + a.name + '"]' + (a.type === "radio" ? '[value="' + a.value + '"]' : "") : "");
    drawMain();
    var f = keep && document.querySelector("#edMain " + keep);
    if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }
  /* typing in Set up's forms is kept as it goes (never drawn again under the thumb); the save button follows the name */
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (!t || !t.name || !(t.closest && t.closest("#edStyleForm, #edPageForm, #fmAccForm"))) return;
    if (t.closest("#fmAccForm")) {
      var amap = { afhandle: "handle", afniche: "niche", afsongs: "songs", afowner: "owner" };
      if (amap[t.name] && state.af) state.af[amap[t.name]] = t.value;
      var ab = document.querySelector("#fmAccForm button[type=submit]");
      if (ab && state.af && !state.af.id && !state.af.busy) { var okA = normH(state.af.handle).length >= 2; ab.disabled = !okA; var hn = document.querySelector("#fmAccForm .fmhint"); if (hn) hn.hidden = okA; }
      return;
    }
    if (t.name === "sfname" && state.sf) state.sf.name = t.value;
    var pmap = { pfname: "name", pftiktok: "tiktok", pfinstagram: "instagram", pfrunby: "runBy" };
    if (pmap[t.name] && state.pf) state.pf[pmap[t.name]] = t.value;
    /* 6 Dec 2026 (Pages round): the button keeps its name; it turns on, and the hint goes, once the form is complete */
    var btn = document.querySelector("#edMain .edsuform:not(#fmAccForm) button[type=submit]"), hint = $("edSuHint");
    if (btn && !state.suBusy) {
      var miss = state.sf ? styleModel(state.overview, state.setup, state.sf).missing : pageBody(state.pf).name.length < 2 ? "Name it" : "";
      btn.disabled = !!miss;
      if (hint) { hint.hidden = !miss; hint.textContent = miss ? miss + " to save." : ""; }
    }
  });
  /* Make: every pick draws Make again (the folding, the greyed songs, the bar); the real inputs stay the controls */
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    /* 5 Dec 2026: Ready to post's page and style pickers; Set up's choices */
    /* the take's warming note follows the page picked (5 Dec 2026) */
    if (t && t.hasAttribute && t.hasAttribute("data-ppage")) { var pid = t.getAttribute("data-ppage"); state.pick[pid] = t.value; patchPost(pid); postErr(pid, ""); return; }
    if (t && t.hasAttribute && t.hasAttribute("data-psortsel")) { state.sortPick[t.getAttribute("data-psortsel")] = t.value; return; }
    /* 6 Dec 2026 (Pages round): a handle's health, changed right in its page's details (update_account) */
    if (t && t.hasAttribute && t.hasAttribute("data-pghealth")) {
      var hid = t.getAttribute("data-pghealth"), hv = t.value; t.disabled = true;
      deskAct({ action: "update_account", id: hid, status: hv }).then(function (res) {
        state.suMsg = res && res.s === 200 && res.j && !res.j.error ? { text: "Health saved: " + hv + "." } : { err: true, text: (res && res.j && res.j.error) || "Couldn't save that. Nothing changed." };
        drawMain();
      });
      return;
    }
    if (t && t.hasAttribute && t.hasAttribute("data-pghealthnew")) {
      var hn = t.getAttribute("data-pghealthnew").split("|"), hv2 = t.value; t.disabled = true;
      deskAct({ action: "add_account", platform: hn[0], handle: hn[1], owner: hn[2] || "", status: hv2 }).then(function (res) {
        state.suMsg = res && res.s === 200 && res.j && !res.j.error ? { text: "Health saved: " + hv2 + "." } : { err: true, text: (res && res.j && res.j.error) || "Couldn't save that. Nothing changed." };
        drawMain();
      });
      return;
    }
    if (t && t.closest && t.closest("#fmAccForm") && state.af) { if (t.name === "afplatform") state.af.platform = t.value; else if (t.name === "afstatus") state.af.status = t.value; else if (t.name === "afowner") state.af.owner = t.value; return; }
    if (t && t.closest && t.closest("#edStyleForm") && state.sf) {
      var smap = { sfmood: "mood", sfgenre: "genre", sfstyle: "style", sflook: "look", sfcaption: "caption" };
      if (smap[t.name]) state.sf[smap[t.name]] = t.value; else if (t.name === "sfcouple") state.sf.couple = t.checked; else return;
      state.suErr = ""; tap(); redrawForm(); return;
    }
    if (t && t.closest && t.closest("#edPageForm") && state.pf) {
      if (t.name === "pffamily") { state.pf.family = t.value; redrawForm(); }
      var wm = /^pfwarm_(tiktok|instagram)$/.exec(t.name || "");
      if (wm) { var wl = (state.pf.warming || []).filter(function (x) { return x !== wm[1]; }); if (t.checked) wl.push(wm[1]); state.pf.warming = wl; tap(); }
      return;
    }
    if (!(t.closest && t.closest("#edMake")) || !state.overview) return;
    var mk = state.mk || (state.mk = {});
    if (t.name === "couple") pick(state.overview, mk, "couple", t.checked);
    else if (t.name === "lang") mk.lang = t.value;
    else if (/^(preset|mood|song|genre|style|look|caption|model)$/.test(t.name)) { choose(state.overview, mk, t.name, t.value, state.mkKeys); tap(); }
    else return;
    state.mkMsg = null;
    redrawMake();
  });
  /* an arrow key in Make's choice groups (the change it fires keeps the section open); a pointer folds as before */
  document.addEventListener("keydown", function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest("#edMake")) state.mkKeys = /^(Arrow| $|Spacebar$)/.test(ev.key || "");
  }, true);
  document.addEventListener("pointerdown", function () { state.mkKeys = false; }, true);
  document.addEventListener("submit", function (ev) {
    var f = ev.target;
    if (f && (f.id === "edStyleForm" || f.id === "edPageForm")) { ev.preventDefault(); saveForm(f.id === "edStyleForm" ? "style" : "page"); return; }
    if (f && f.id === "fmAccForm") { ev.preventDefault(); saveAccount(); return; }
    if (f && f.id === "fmPostForm") { ev.preventDefault(); savePost(f); return; }
    if (!f || f.id !== "edMake") return;
    ev.preventDefault();
    var ov = state.overview, mk = state.mk || (state.mk = {});
    if (!ov || state.mkBusy) return;
    var m = makeModel(ov, mk);
    /* the button said what's missing: it opens that section instead of sending */
    if (m.missing) {
      /* 5 Dec 2026: with styles, the style or the song (a style that can't be made says why above) */
      var key = m.presets ? (!m.preset || m.blocked ? "preset" : "song") : !m.mood ? "mood" : !m.song ? "song" : !m.genre ? "genre" : "style";
      if (m.presets && !m.presets.length) { setArea("styles"); return; }
      mk.open = key; state.mkMsg = null; redrawMake();
      var el = document.querySelector('#edMake [data-mksec="' + key + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
      var first = el && el.querySelector("input, [data-mkwhy]");
      if (first) first.focus();
      return;
    }
    if (sample()) { state.mkMsg = { err: "Sample: nothing is saved." }; redrawMake(); return; }
    var body = makeBody(ov, mk);
    state.mkBusy = true; state.mkMsg = null; redrawMake();
    post("jobs", body).then(function (res) {
      state.mkBusy = false;
      if (res && res.s === 200 && res.j && res.j.ok) {
        /* 6 Dec 2026 (UI overhaul): say where it went (the job is the first one under Jobs) */
        state.mkMsg = { ok: "Asked for " + body.n + (body.n === 1 ? " edit" : " edits") + ". " + res.j.job.words + ". It's at the top of Jobs below." };
        try { localStorage.setItem(LAST_KEY, JSON.stringify(body.preset ? { preset: body.preset, song: body.song, n: body.n, model: body.model, lang: body.lang, summary: m.summary } : { mood: body.mood, song: body.song, genre: body.genre, style: body.editStyle, look: body.look, caption: body.caption, couple: body.couple, n: body.n, model: body.model, lang: body.lang, summary: m.summary })); } catch (e) {}
        if (state.overview && state.overview.jobs) state.overview.jobs.unshift(res.j.job);
        state.newJob = res.j.job.id;
        redrawMake(); drawJobs();
        var nj = $("job-" + res.j.job.id); if (nj && nj.scrollIntoView) nj.scrollIntoView({ block: "center", behavior: "smooth" });
        followJobs(res.j.job.id);
        return;
      }
      state.mkMsg = { err: (res && res.j && res.j.error) || "Couldn't send that. Nothing was asked." }; redrawMake();
    }, function () { state.mkBusy = false; state.mkMsg = { err: "No connection. Nothing was asked." }; redrawMake(); });
  });
  /* Yes, cancel: the answer's words go on the card at once, then the jobs are followed (Cancelling… -> Cancelled) */
  function cancelJob(id) {
    function shownErr(text) {
      state.jbusy = ""; state.jerr = { id: id, text: text };
      drawJobs();
    }
    if (sample()) { state.jcancel = ""; shownErr("Sample: nothing is saved."); return; }
    state.jcancel = ""; state.jbusy = id; state.jerr = null; drawJobs();
    post("cancel", { job: id }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok && res.j.job) {
        state.jbusy = "";
        var jobs = (state.overview && state.overview.jobs) || [];
        for (var i = 0; i < jobs.length; i++) if (jobs[i].id === id) jobs[i] = res.j.job;
        drawJobs();
        followJobs(id);
        return;
      }
      shownErr((res && res.j && res.j.error) || "Couldn't cancel that. Nothing changed.");
    }, function () { shownErr("No connection. Nothing changed."); });
  }
  /* After Make (2 Dec 2026): the jobs are read every 2 s for 30 s, so "Mac mini picked it up" shows within seconds. */
  function followJobs(id) {
    if (state.follow) clearInterval(state.follow);
    var until = Date.now() + 30000;
    state.follow = setInterval(function () {
      if (Date.now() > until || document.hidden) { clearInterval(state.follow); state.follow = 0; return; }
      once("jobs").then(function (res) {
        if (!res || res.s !== 200 || !res.j || !state.overview || state.overview.error) return;
        state.overview.jobs = res.j.jobs;
        var j = (res.j.jobs || []).filter(function (x) { return x.id === id; })[0], ok = $("edMakeOk");
        if (j && state.mkMsg && state.mkMsg.ok) state.mkMsg.ok = "Asked for " + j.n + (j.n === 1 ? " edit" : " edits") + ". " + j.words + ".";
        if (j && ok && state.sub === "make") ok.textContent = state.mkMsg && state.mkMsg.ok || ok.textContent;
        drawJobs();
      }, function () {});
    }, 2000);
  }
  /* Review: once a minute while it is on screen, look for new edits (offered, never drawn in by themselves) */
  setInterval(checkNew, 60000);
  document.addEventListener("hq:ws", applyTab);
  document.addEventListener("hq:me", function () { var a = $("fmAccount"); if (a) a.outerHTML = accountHtml(); });
  document.addEventListener("hq:refreshed", function () { if (inFarm() && state.sub !== "review") loadSub(); });
  /* behind another tab or app: the videos stop. Back in front on Review: what is on screen plays again
     (30 Nov 2026: they used to stay stopped until the list was drawn again) */
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { stopVideos(); return; }
    var body = $("editsBody");
    if (body && shown() && state.sub === "review" && !observer) watchVideos(body);
  });

  /* 5 Dec 2026: Posted and Set up are remembered too. 6 Dec 2026 (UI overhaul): the area is remembered; an old tab opens
     its new place, the old Farm side opens Today, nothing saved (or something unknown) opens Today */
  try {
    var ps = localStorage.getItem(POST_KEY); if (/^(ready|waiting|done)$/.test(ps || "")) state.post = ps;
    var s = localStorage.getItem(SUB_KEY), pl = placeOf(s);
    if (localStorage.getItem(TAB_KEY) === "farm" || !pl) state.sub = "review";
    else { state.sub = pl[0]; if (pl[1]) state.post = pl[1]; if (s === "jobs") setTimeout(function () { bringIn("edJobs", 0); }, 600); }
  } catch (e) {}
  /* 6 Dec 2026 (Social Farm UI overhaul): a Needs you line opens the screen that fixes it */
  function go(sub, preset, to) {
    if (preset) { makeMore(preset); return; }
    var pl = placeOf(sub) || ["review", ""];
    setArea(pl[0], pl[1], to);
  }
  window.HQEdits = { apply: applyTab, state: function () { return state; }, go: go,
    /* Make's rules, for the tests (tests/edits-make.test.mjs) */
    makeModel: makeModel, makeBody: makeBody, pick: pick, choose: choose, fromLast: fromLast, focusKey: focusKey,
    makeHtml: function (ov, mk) { if (mk) state.mk = mk; state.overview = ov; return makeHtml(ov); },
    jobsHtml: function (ov) { state.overview = ov; return jobsHtml(ov); },
    makeAgain: makeAgain,
    /* 5 Dec 2026 (style banks), for tests/edits-banks-page.test.mjs */
    /* 7 Dec 2026 (Review by genre), for tests/edits-review-genre.test.mjs */
    reviewByGenre: reviewByGenre, genreOf: genreOf, reviewList: reviewList, onScreen: onScreen, setGenre: setGenre,
    topHtml: topHtml, reviewCard: card, allHtml: allHtml, bankList: bankList, pagesFor: pagesFor, pageFor: pageFor, poster: poster,
    readyHtml: function (posts) { if (posts !== undefined) state.posts = posts; return readyHtml(); },
    waitingHtml: function (posts) { if (posts !== undefined) state.posts = posts; return waitingHtml(); },
    trackingHtml: function (t, done) { state.track = t; return trackingHtml(t, done); },
    pagesHtml: function (su, ov) { if (su !== undefined) state.setup = su; if (ov) state.overview = ov; return pagesHtml(state.setup, ov || state.overview); },
    setArea: setArea, wantsWs: wantsWs, navBadges: navBadges,
    /* 6 Dec 2026 (Pages round) */
    farmList: farmList, stylesHtml: function (su, ov) { if (su !== undefined) state.setup = su; if (ov) state.overview = ov; return stylesHtml(state.setup, ov || state.overview); },
    pagesPatch: pagesPatch, setThreshold: setThreshold, saveAccount: saveAccount, retireRow: retireRow, scoresHtml: scoresHtml,
    setupHtml: function (su, ov) { state.setup = su; if (ov) state.overview = ov; return setupHtml(su, ov || state.overview); },
    styleModel: styleModel, styleBody: styleBody, pageBody: pageBody, styleFromPreset: styleFromPreset,
    take: take, putBack: putBack, sortPost: sortPost, confirmSaved: confirmSaved, saveForm: saveForm, retire: retire, makeMore: makeMore,
    /* 5 Dec 2026 (hold until posted, warming up) */
    markPosted: markPosted, undoSaved: undoSaved, warmNote: warmNote, pageFromPage: pageFromPage,
    /* 6 Dec 2026 (Downloads), for tests/edits-downloads.test.mjs */
    dlHtml: function (d) { if (d !== undefined) state.dl2 = d; return dlHtml(); }, dlCard: dlCard, sendDl: sendDl, dlEta: dlEta, dlBytes: dlBytes };
  applyTab();
})();
