/* Social Farm › Edits (25 Nov 2026). The edit machine's screens: Review (watch, approve, reject, undo;
   how it's learning folds in at the top), Make (ask the cloud for movie dialogue edits), Jobs.
   28 Nov 2026 (Luke): simpler; movie edits only (romance first); a rejected card gets a red border. Server: /api/edits/* (netlify/functions/edits.mjs).
   Shown only in the Social Farm workspace, behind the Farm | Edits switch. Phone first: 44 px targets.
   ?sample=1 shows made-up edits and saves nothing.
   2 Dec 2026 (the Mac mini worker, Plan 1 "Doorbell"): when the overview says mode "mac", Make shows the Mac mini
   connection and the assigned editor. After Make the jobs are read every 2 s for 30 s. Review checks for new edits once a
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
   sha256), then "Save to camera roll" on an iPhone (the share sheet with the file, so it lands in Photos; a plain download where the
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
   "TikTok warming up"; the take says "Post on Instagram only: TikTok is warming up."
   7 Dec 2026 (Make rework; Luke: "I want to do away with the need for us to categorise things, things auto-categorised"
   and "remove all the yellow warnings at the top"): no Styles area, no saved styles. Every edit is filed under its GROUP
   (Movie edits · Anime Edits · Female power (English)) by its style alone: Review cards carry the group as their tag (the chips stay
   by genre), Post › Ready has one bank per group with its low-stock line set right there (− / +), Post › Done is grouped.
   Make is one screen: pick the group (three cards), then its own choices (Movie edits: Vibe, Look, Couple only, Song;
   Female power (English): its captions), How many, Made by, Language. What can't be picked is grey with its reason
   on its card; nothing is said in a banner at the top. Captions: one line per edit from the Mac mini's ideas, Next / Edit /
   Remove per line, + Add my own, More ideas.
   7 Dec 2026 (Accounts; Luke: "the pages section change that to accounts. add a youtube account to every option. we
   also need an option to add a style that these accounts handle and we can group 3 accounts together for different
   edits etc."): the Pages area is called Accounts (its key stays "pages"). A fan page is an ACCOUNT GROUP: a name, up to
   3 accounts (one handle each on TikTok, Instagram, YouTube) and the styles it handles (one or more groups of edits).
   Post › Ready offers the account groups that handle the edit's style, each with its handles small; taking it is for
   every account in the group. Mark posted asks which of the group's accounts it went up on (one or several). No bot
   checks YouTube yet: it is marked by hand, and said so. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var TAB_KEY = "bs_hq_farmtab", SUB_KEY = "bs_hq_editstab";
  var state = { pgOpen: {}, adding: "", af: null, rp: null, accArm: "", thrBusy: "", pgFlash: "", sub: "home", post: "ready", mcOpen: true, overview: null, review: null, scores: null, decided: {}, shown: 12, sound: "", busy: false, allArm: 0, why: "", like: "", fresh: null, follow: 0, jcancel: "", jbusy: "", jerr: null, posts: null, dl: {},
    /* 5 Dec 2026 (style banks): the bank shown, who is posting, the page picked per edit, a take on its way, the line
       above the bank, the put-back asking, Posted's answer, Set up's answer and its two forms */
    bank: "", pick: {}, sortPick: {}, taking: {}, readyMsg: "", pbArm: "", delArm: "", delBusy: "", goF: { niche: "", account: "" }, goArm: "", goBusy: "", track: null, setup: null, sf: null, pf: null, suArm: "", suMsg: null, suErr: "", suBusy: false,
    /* 5 Dec 2026 (hold until posted): the "Mark posted on <platform>" asking ("<edit>|<platform>") and one on its way */
    markArm: "", marking: "",
    /* 7 Dec 2026 (Accounts): Mark posted asks which of the group's accounts it went up on: {<edit>: [platforms ticked]} */
    markSel: {} };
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
      var task = asking[path] = get(path);
      var done = function () { if (asking[path] === task) asking[path] = null; };
      task.then(done, done);
    }
    return asking[path];
  }
  /* is Review on screen: Social Farm is the workspace, Review is the area picked (6 Dec 2026: it was the Edits side), the
     page is in front */
  /* 8 Dec 2026 (Luke: "the post page in social farm let's make the previews load there well so we can see them"): Post's
     cards load like Review's: the first frame at once, then the clips on screen one at a time */
  function vidSub() { return state.sub === "review" || state.sub === "post"; }
  function shown() { var b = $("editsBody"); return inFarm() && vidSub() && !!b && !b.hidden && !document.hidden; }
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
  function inFarm() { return !!(window.HQWorkspace && (!window.HQWorkspace.ready || window.HQWorkspace.ready()) && window.HQWorkspace.current() === "farm"); }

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
  /* 7 Dec 2026 (Make rework, Luke: "REMOVE the Styles tab"): four areas. An old saved "styles" opens Post › Ready (where
     each group's stock and low-stock line now are); How it's learning moved to Pages. */
  /* 7 Dec 2026 (Accounts, Luke: "the pages section change that to accounts"): the area is called Accounts; its key stays
     "pages" (remembered places, links and tests use it) */
  /* 8 Dec 2026 (Accounts v2; Luke: "let's get rid of the groups thing that's confusing ... literally make it like Pamba"):
     Content is Review · Library (it was Post; its key stays "post") · Make. Accounts is Home · Accounts (key "farm": one
     row per social account) · Schedule · Phones. "pages" (the old Groups area) is off the bar: it is "Records", the
     numbers kept by hand, reached from the bottom of Accounts. */
  var AREAS = [["review", "Review"], ["post", "Library"], ["make", "Make"], ["home", "Home"], ["farm", "Accounts"], ["sched", "Calendar"], ["phones", "Phones"]]; /* 15 Dec 2026 (clarity): one name per place: Calendar (it was Schedule here, Calendar on the compass) */
  /* 8 Dec 2026 (Accounts v3; Luke: "no groups anywhere"): the old Groups view ("pages", last called Records) is gone.
     What only it held moved: an account's health and the posts recorded by hand are on its page (Overview › Recorded
     by hand), the numbers kept by hand, the team, How it's learning, your login and Start over are at the foot of
     Home, and an account that is only tracked is added with + Add account › Numbers only. An old saved "pages" or
     "setup" opens Home. */
  /* 8 Dec 2026 (Luke: "the social farm should be content and the 'label' should be changed to accounts ... the accounts
     section will have everything related to this setup"): the top switch has Content and Accounts. Content's areas are
     Review, Post and Make; Accounts' are the account groups ("pages") and Phones (the iPhone farm and the Mac mini, which
     moved here from under Make's Film downloads). Each half remembers its own area (SUB_KEY, ACC_KEY); going to an area
     of the other half (a Needs you line, a link) switches the tab. */
  /* 8 Dec 2026 (the Pamba build): + Farm (the accounts the iPhones run, each with its own page) and Schedule */
  var ACC_AREAS = ["home", "farm", "sched", "phones"], ACC_KEY = "bs_hq_accarea";
  function isAccArea(a) { return ACC_AREAS.indexOf(a) >= 0; }
  function wsMode() { var W = window.HQWorkspace; return W && W.mode ? W.mode() : "content"; }
  /* the area fits the half on screen: Accounts opens its remembered area (groups first), Content its own (Review first) */
  function fitMode() {
    var acc = wsMode() === "accounts";
    if (acc === isAccArea(state.sub)) return;
    var k = null; try { k = localStorage.getItem(acc ? ACC_KEY : SUB_KEY); } catch (e) {}
    var pl = placeOf(k);
    /* Accounts v2: Accounts opens on Home; a remembered "pages" (the old Groups area) opens Home too */
    state.sub = pl && isAccArea(pl[0]) === acc ? pl[0] : "home";
    if (pl && pl[1] && !acc) state.post = pl[1];
  }
  var POSTS3 = [["ready", "Ready"], ["waiting", "Going out"], ["done", "Published"]]; /* Accounts v2: the Library's three shelves (keys unchanged) */
  var POST_KEY = "bs_hq_posttab";
  var LEGACY = { ready: ["post", "ready"], posted: ["post", "done"], jobs: ["make", ""], setup: ["home", ""], pages: ["home", ""], today: ["review", ""], farm: ["review", ""], styles: ["post", "ready"] };
  function areaWord(a) { var x = AREAS.filter(function (y) { return y[0] === a; })[0]; return x ? x[1] : ""; }
  /* an area (or an old tab name) to [area, post part] */
  function placeOf(v) {
    return farmOnly(placeOf0(v));
  }
  function placeOf0(v) {
    if (AREAS.some(function (a) { return a[0] === v; })) return [v, ""];
    if (/^(waiting|done)$/.test(v || "")) return ["post", v];
    return LEGACY[v] || null;
  }
  /* 26 Dec 2026 (Luke: "remove the content section from HQ ... we only need the farm section"): Review, Library and Make
     are gone. A link or a remembered place in them opens Farm: anything about a post opens Calendar, the rest Home. */
  function farmOnly(pl) {
    if (!pl || isAccArea(pl[0])) return pl;
    return [pl[0] === "post" ? "sched" : "home", ""];
  }
  function saveArea() {
    try { localStorage.setItem(isAccArea(state.sub) ? ACC_KEY : SUB_KEY, state.sub); localStorage.setItem(TAB_KEY, "edits"); localStorage.setItem(POST_KEY, state.post); } catch (e) {}
  }
  /* go to an area (and a Post part); to = an element id to bring into view once it is drawn */
  function setArea(v, part, to) {
    var pl = placeOf(v) || ["home", ""];
    var was = state.sub;
    if (pl[0] !== was) { state.suMsg = null; state.readyOk = ""; state.ccIns = false; state.ccLearn = false; } /* 15 Dec 2026 (clarity): Insights does not follow you to the next place */ /* 6 Dec 2026 (Pages fix round): a status line stays in the area it was said in */
    state.homeSet = pl[0] === "home" && /^fm(Learn|LearnSec|Numbers|Team|StartOver|Account)$/.test(to || ""); /* 23 Dec 2026: a link to something kept in Settings opens it */
    state.sub = pl[0];
    if (part || pl[1]) state.post = part || pl[1];
    /* 8 Dec 2026: an area of the other half switches the top tab (state.sub is set first, so fitMode keeps it) */
    var W = window.HQWorkspace;
    if (W && W.select && W.current && W.current() === "farm" && isAccArea(state.sub) !== (wsMode() === "accounts")) W.select(isAccArea(state.sub) ? "accounts" : "farm");
    if (was !== state.sub) { state.mkPanel = ""; state.finOpen = false; state.dlFinOpen = false; }
    if (v === "jobs") to = to || "edJobs";
    if (state.sub === "make" && (to === "edJobs" || to === "fmDl")) state.mkPanel = to;
    if (to === "fmLearn") state.learnOpen = true; /* 6 Dec 2026 (fix round): it stays open when the scores land */
    /* 6 Dec 2026 (fix round): an edit to show (Today's "See it") is marked for a few seconds */
    if (to && /^post-/.test(to)) { state.flash = to.slice(5); clearTimeout(state.flashT); state.flashT = setTimeout(function () { state.flash = ""; var f = document.querySelector(".fmflash"); if (f) f.classList.remove("fmflash"); }, 4000); }
    saveArea();
    stopVideos();
    /* 6 Dec 2026 (fix round, review re-check #11): Ready · Waiting · Done switch with what is already here (the lists are
       minutes fresh, the refresh keeps them so); only a first visit asks */
    var have = was === "post" && state.sub === "post" && state.posts && !state.posts.error && state.track && !state.track.error;
    draw(); if (!have) loadSub(); navMark();
    if (was !== state.sub && !to) { try { window.scrollTo(0, 0); } catch (e) {} }
    if (to) bringIn(to, 0);
  }
  function bringIn(id, tries) {
    if (state.sub === "make" && (id === "edJobs" || id === "fmDl")) makePanel(id, false);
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
  function badge(id, n, kind, label) {
    var c = $(id);
    if (!c) return;
    c.textContent = n ? String(n) : "";
    c.hidden = !n;
    c.className = "nbadge fmb-" + kind;
    if (label && n) c.setAttribute("aria-label", label); else c.removeAttribute("aria-label");
  }
  function navBadges() {
    var rv = reviewCount();
    badge("editsCount", rv, "acc", rv + " to review");
    /* Accounts v2: Home's number is what needs you (red when something is broken); Home redraws as answers land */
    var homeItems=homeNeeds();
    if(state.sub==="home")rememberNeeds(homeItems);
    var hn=needView(homeItems).shown;
    if (window.HQ && window.HQ.suite && state.farm && !state.farm.error && !state.farmStale) {
      document.dispatchEvent(new CustomEvent("hq:home", {detail:{count:hn.length}}));
    }
    badge("fmHomeDot", hn.length, hn.some(function (x) { return x.tone === "bad"; }) ? "red" : "warn", hn.length + (hn.length === 1 ? " thing needs you" : " things need you"));
    if (state.sub === "home") { var hm = $("fmHomeBody"); if (hm) replaceHome(hm); }
    var held = heldCount();
    badge("fmPostCount", held, "neu", held + " waiting to be posted");
    ccPatch();
  }
  function applyTab() {
    var on = inFarm();
    var body = $("editsBody"), ws = $("wsBody");
    if (!body) return;
    body.hidden = !on;
    if (ws) ws.hidden = on;
    var nav = $("farmNav"); if (nav) nav.hidden = !on && !(window.HQ && window.HQ.suite);
    if (on) fitMode();
    if (on) load(); else stopVideos();
    navMark();
  }
  /* 7 Dec 2026 (bot uploads): which groups can't be reviewed yet (no YouTube channel) and which are short for tomorrow */
  var gateVersion = 0;
  function readReview() {
    var version = gateVersion;
    return once("review").then(function (res) {
      // An older request may still carry clips we need. Its channel permissions expired at assignment.
      if (version === gateVersion || !res || !res.j) return res;
      return Object.assign({}, res, { j: Object.assign({}, res.j, { needsChannel: state.needsChannel }) });
    });
  }
  function reviewMeta(j) {
    var before = JSON.stringify(state.needsChannel || []);
    state.needsChannel = Array.isArray(j.needsChannel) ? j.needsChannel : [];
    return before !== JSON.stringify(state.needsChannel);
  }
  function applyStudioReview(result) {
    if (!Array.isArray(result.needsChannel)) return;
    gateVersion++;
    asking.review = null;
    if (reviewMeta(result) && state.sub === "review" && Array.isArray(state.review)) draw();
  }
  function channelMissing(group) { return group ? (state.needsChannel || []).filter(function (x) { return x.group === group; })[0] || null : null; }
  function reviewCount() { return Array.isArray(state.review) ? state.review.filter(function (it) { return !state.decided[it.id]; }).length : 0; }
  function loadCount() {
    readReview().then(function (res) {
      if (res && res.s === 200 && res.j && res.j.items) { state.review = res.j.items; reviewMeta(res.j); count(); }
    }).catch(function () {});
  }
  function count() {
    navBadges();
    var h = $("edHeadN"); if (h && state.sub === "review") h.textContent = headText();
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
    if (state.sub !== "post") { loadPosts(); loadTracking(); }
    /* 6 Dec 2026 (Pages re-review #4): the styles and pages (small) on every area, so the Pages and Styles counts on the
       bar show without opening them */
    if (state.sub !== "farm" && state.sub !== "home") loadSetup();
    if (state.sub !== "review" && !state.review) loadCount();
  }
  function loadSub() {
    var sub = state.sub;
    if (sub === "review") {
      readReview().then(function (res) { if (res && res.s === 200 && res.j) reviewMeta(res.j); state.review = res && res.s === 200 ? res.j.items || [] : { error: (res && res.j && res.j.error) || "Couldn't read the review list." }; count(); if (state.sub === "review") draw(); },
        /* no answer at all: say so instead of "Loading the edits…" for ever (a list already here stays) */
        function () { if (!state.review) { state.review = { error: "No connection. Try again in a moment." }; if (state.sub === "review") draw(); } });
    }
    if (sub === "review" || sub === "home") once("scores").then(function (res) { state.scores = res && res.s === 200 ? res.j : null; learnPatch(); if (state.sub === "home") { var nm = $("fmFarmNums"); if (nm) nm.innerHTML = numbersHtml(); } }, function () {});
    if (sub === "post") { loadPosts(); loadTracking(); }
    if (sub === "farm" || sub === "home") loadSetup(); /* Accounts v2: the list is drawn from the records and the farm */
    if (sub === "home") askMe();
    if (sub === "make") loadDl();
    if (sub === "phones" && state.mcOpen) loadMc(); /* 8 Dec 2026: the Mac mini box opens with Phones */
    /* 8 Dec 2026 (the iPhone farm): Farm, Schedule and Phones read the farm; Post reads it for its Autopost button */
    if (sub === "farm" || sub === "sched" || sub === "phones" || sub === "post" || sub === "home") loadFarm();
    if (sub === "farm" && state.facc) loadFacc(state.facc);
    if (sub === "make") once("jobs").then(function (res) { if (res && res.s === 200 && state.overview && !state.overview.error) { state.overview.jobs = res.j.jobs; } drawJobs(); }, function () {});
    /* Review and Pages draw the workspace's own parts (the bots' cards; the accounts, numbers, team) */
    if (sub === "review" || sub === "home" || sub === "farm") wsDraw();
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
  // Count the same videos that Going out displays, even when tracking has older gaps.
  function postSegHtml() {
    var held = heldCount();
    return '<div class="fmseg" role="tablist" aria-label="Post">' + POSTS3.map(function (x) {
      var n = x[0] === "ready" ? readyCount() : x[0] === "waiting" ? held : 0;
      return '<button type="button" role="tab" data-fpost="' + x[0] + '" aria-selected="' + (state.post === x[0]) + '">' + esc(x[1]) +
        (n ? ' <span class="fmcount fmb-neu">' + n + "</span>" : "") + "</button>";
    }).join("") + "</div>";
  }
  function heldCount() { var p = state.posts; return p && Array.isArray(p.taken) ? p.taken.filter(stillGoing).length : 0; }
  /* 9 Dec 2026 (Luke: "when something has gone out, we should remove it ... going out should just contain upcoming or
     in process"): a video is in Going out only while one of its apps is still waiting or posting; once it is out (or
     failed), the calendar keeps it */
  function stillGoing(it) { return lightsOf(it).some(function (x) { return x.state === "waiting"; }); }
  /* the area's title and the notes above it */
  function topHtml() {
    var ov = state.overview, sub = state.sub, who = poster();
    /* 6 Dec 2026 (Pages round): "Posting as" is said on Post (Today is gone); Pages and Styles say how they are doing */
    var subline = sub === "review" ? '<p class="vsub" id="edHeadN">' + esc(headText()) + "</p>"
      : sub === "post" && who ? '<p class="vsub">Posting as <b>' + esc(who) + "</b></p>"
      : sub === "farm" ? '<p class="vsub" id="fmAccHead">' + esc(accHead()) + "</p>" : "";
    var h = '<div class="vhead fmhead"><h1>' + esc(areaWord(sub)) + "</h1>" + subline + "</div>";
    if (sub === "post") h += postSegHtml();
    if (sample()) h += '<p class="ednote">Sample: made-up edits, no video, nothing is saved.</p>';
    /* 7 Dec 2026 (Make rework, Luke: "remove all the yellow warnings at the top"): on Make it is said inside the card */
    if (ov && ov.drive && !ov.drive.ok && sub !== "make") h += '<p class="ednote edwarn">' + esc(ov.drive.why) + "</p>";
    if (ov && ov.error) h += '<p class="ednote edwarn">' + esc(ov.error) + "</p>";
    /* 6 Dec 2026 (Social Farm UI overhaul, review N5): the low-stock line only where "Make more" makes sense (Today lists
       it under Needs you) */
    /* 6 Dec 2026 (fix round): the low line is on Make (and in Today's Needs you); on Ready the bank chip's "low" says it */
    /* 7 Dec 2026 (Make rework): never on Make any more (Luke: "remove all the yellow warnings at the top (they already
       show on the card)"): a low group says "low" on its Make card and on its bank in Post › Ready */
    return h;
  }
  /* WebKit can clamp the viewport to the top while it tears down a long list, even
     before replacement markup is laid out. Reserve its space until the new children
     are in place. If the result is shorter, let the browser clamp to its real end. */
  function replaceHere(node, html) {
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
    replaceHere(body, '<div id="ccNav">' + compassHtml() + '</div><div id="edTop">' + topHtml() + '</div><div id="edMain" class="fm-' + esc(state.sub) + '">' + mainHtml() + "</div>" +
      '<p class="edlive" id="edLive" aria-live="polite"></p>');
    if (vidSub()) { adopt(body); watchVideos(body); }
    if (state.sub === "make") estimate();
    if (state.sub === "review" || state.sub === "home") { var W = window.HQWorkspace; if (W && W.redraw) W.redraw(); }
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
  /* ---------- Content compass (14 Dec 2026) ----------
     One row above every Content area and the Calendar: Review · Create · Library · Calendar · Published ·
     Insights, each with its true number from answers already on the page (nothing new is asked for; a number not
     known yet is left out, never shown as 0). Insights opens in place and reads the scores and the farm once. */
  var CC = [["review", "Review"], ["make", "Make"], ["post", "Library"], ["sched", "Calendar"], ["done", "Published"], ["insights", "Insights"]];
  var CC_TO = { post: 'data-farea="post" data-fpost="ready"', done: 'data-farea="post" data-fpost="done"' };
  /* 23 Dec 2026 (Farm tidy): never in the Farm. The Calendar carried Content's own menu; the top switch is the way back. */
  function ccShown() { return !isAccArea(state.sub); }
  function ccCounts() {
    var W = window.HQWorkspace, p = state.posts, t = state.track, ov = state.overview, s = state.scores, c = {};
    if (Array.isArray(state.review)) c.review = { n: reviewCount(), word: "to review" };
    if (ov && Array.isArray(ov.jobs)) c.make = { n: ov.jobs.filter(function (j) { return !/^(done|failed|cancelled)$/.test(j.state || ""); }).length, word: "in progress" };
    if (p && !p.error) { c.post = { n: readyCount(), word: "ready" }; c.sched = { n: heldCount(), word: "going out" }; }
    if (t && !t.error) c.done = { n: (t.pages || []).reduce(function (n, pg) { return n + (pg.items || []).filter(function (it) { return !heldItem(it); }).length; }, 0), word: "posted in " + (t.days || 30) + " days" };
    if (s && !s.error && s.total && s.rate != null) c.insights = { n: s.rate + "%", word: "approved" };
    return c;
  }
  function ccBadge(k, v) {
    var n = v && v.n ? v.n : "";
    return '<b data-ccn="' + k + '"' + (n ? ' aria-label="' + esc(n + " " + v.word) + '"' : " hidden") + ">" + esc(n) + "</b>";
  }
  function compassHtml() {
    if (!ccShown()) return "";
    var c = ccCounts(), cur = state.sub === "post" && state.post === "done" ? "done" : state.sub;
    /* 15 Dec 2026 (clarity): the bar below already holds Review, Library and Make, so in Content this row holds only
       what the bar lacks (Calendar, Published, Insights). No place is offered twice on one screen. */
    /* 15 Dec 2026 (clarity round 4): on the Library the Published shelf is a tab on the same screen, so the row does not
       offer it a second time there (two controls for one place, and both could read as selected) */
    var inLib = state.sub === "post";
    var list = CC.filter(function (x) { return !/^(review|make|post)$/.test(x[0]) && !(inLib && x[0] === "done"); });
    return '<nav class="cc-nav" aria-label="More in Content">' + list.map(function (x) {
      var k = x[0];
      return '<button type="button" ' + (k === "insights" ? 'data-ccins aria-expanded="' + !!state.ccIns + '"' : CC_TO[k] || 'data-farea="' + k + '"') + (k === cur ? ' aria-current="page"' : "") + "><span>" + x[1] + "</span>" + ccBadge(k, c[k]) + "</button>";
    }).join("") + "</nav>" + (state.ccIns ? '<section class="cc-ins" id="ccIns" aria-label="Insights">' + insightsHtml() + "</section>" : "");
  }
  /* the numbers change in place: the buttons (and the focus on them) stay */
  function ccPatch(changePeriod) {
    var nav = $("ccNav");
    if (!nav || !nav.querySelectorAll) return;
    var c = ccCounts();
    [].forEach.call(nav.querySelectorAll("[data-ccn]"), function (b) { var k = b.getAttribute && b.getAttribute("data-ccn"); if (k) b.outerHTML = ccBadge(k, c[k]); });
    var ins = $("ccIns"), a = document.activeElement;
    if (ins && (changePeriod === true || !(a && ins.contains && ins.contains(a)))) ins.innerHTML = insightsHtml();
  }
  /* Insights: how review is going and the last 7 days of posts, with the two places that hold the detail */
  function insightsHtml() {
    var s = state.scores, f = state.farm && !state.farm.error ? state.farm : null, now = (f && f.now) || Date.now(), from = now - 7 * 86400000;
    var cell = function (label, big, sub, cls) { return "<div><dt>" + label + "</dt><dd" + (cls ? ' class="' + cls + '"' : "") + ">" + big + '</dd><dd class="cc-sub">' + (sub || "") + "</dd></div>"; };
    var h = cell("Approved", !s ? "…" : s.error || !s.total || s.rate == null ? "—" : esc(s.rate) + "%", s && s.total ? esc(s.total) + " decisions" : "");
    if (!f) h += cell("Published · 7 days", state.farm ? "—" : "…", "");
    else {
      var out = (f.schedule || []).concat(ytRows()).filter(function (r) { return calPost(r) && FS_GRP[r.status] === "posted" && (r.postedAt || r.at || 0) >= from; });
      var vids = videosOf(f.schedule || [], "7", now).filter(function (r) { return r.stats && r.stats.views != null; }), views = 0, top = null, odd = outlierOf(vids);
      vids.forEach(function (r) { var v = Number(r.stats.views) || 0; views += v; if (!top || v > Number(top.stats.views)) top = r; });
      h += cell("Published · 7 days", out.length, AV_PL.map(function (x) { return x[1] + " " + out.filter(function (r) { return calPlatform(r) === x[0]; }).length; }).join(" · "));
      h += cell("Views · 7 days", vids.length ? esc(fNum(views)) : "—", vids.length ? vids.length + (vids.length === 1 ? " video read" : " videos read") : "");
      if (top) h += cell("Top video", esc(short(calTitle(top))), esc(fNum(top.stats.views)) + " views" + (odd && odd.id === top.id ? " · " + esc(odd.x) + "× usual" : "") + " · " + esc(fAcc(top.account)) +
        (top.postUrl ? ' · <a href="' + esc(top.postUrl) + '" target="_blank" rel="noopener">Open ›</a>' : ""), "cc-title");
    }
    /* 15 Dec 2026 (clarity): review's detail opens here (it was a jump to Accounts Home, with no way back on the bar) */
    var learn = s && !s.error && s.total ? '<details class="fold cc-learn" id="ccLearn"' + (state.ccLearn ? " open" : "") + "><summary>Review decisions in detail</summary>" + scoresHtml(s) + "</details>" : "";
    return "<dl>" + h + "</dl>" + perfHtml() + learn + '<p><button type="button" class="fm-text" data-farea="farm">Videos by account ›</button></p>';
  }
  function ccInsights() {
    state.ccIns = !state.ccIns;
    if (state.ccIns && !state.scores) once("scores").then(function (res) { state.scores = res && res.s === 200 ? res.j : { error: "Couldn't read the scores." }; learnPatch(); ccPatch(); }, function () {});
    if (state.ccIns && !state.farm) loadFarm();
    var nav = $("ccNav");
    if (nav) { nav.innerHTML = compassHtml(); var b = nav.querySelector && nav.querySelector("[data-ccins]"); if (b && b.focus) b.focus({ preventScroll: true }); }
  }
  /* 15 Dec 2026 (clarity): "see how it's learning" (Review) opens Insights where you are, with the review detail unfolded */
  function insightsOpen() {
    state.ccLearn = true;
    if (!state.ccIns) ccInsights(); else { var nav = $("ccNav"); if (nav) nav.innerHTML = compassHtml(); }
    var ins = $("ccIns"); if (ins && ins.scrollIntoView) ins.scrollIntoView({ block: "start" });
    return !!state.ccIns;
  }
  /* search (Library, Calendar): what was typed is kept per place; every word must be found */
  function ccQ(where) { return String((state.ccQ || {})[where] || "").toLowerCase().trim(); }
  function ccHas(text, q) { text = String(text || "").toLowerCase(); return q.split(/\s+/).every(function (w) { return text.indexOf(w) >= 0; }); }
  function ccMatch(it, q) { return !q || ccHas([it.title, it.song ? songTitle(it.song) : "", it.line, it.fileName, groupWord(it)].join(" "), q); }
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
    if (ev.isComposing) return;
    clearTimeout(ccT);
    ccT = setTimeout(function () { if (state.sub === "sched") farmPatch(); else if (state.sub === "post") drawMain(); }, 160);
  }
  document.addEventListener("input", ccTyped);
  document.addEventListener("compositionend", ccTyped);
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-ccins],[data-ccinsopen],[data-ccfill],[data-ccdayx]");
    if (!t || !inFarm() || !t.closest("#editsBody")) return;
    if (t.hasAttribute("data-ccinsopen")) { insightsOpen(); return; }
    if (t.hasAttribute("data-ccins")) { ccInsights(); return; }
    if (t.hasAttribute("data-ccdayx")) { state.ccDay = ""; drawMain(); return; }
    /* an open day on the calendar: the Library, with that day picked on every card's When */
    var d = t.getAttribute("data-ccfill"), today = fDay(Date.now());
    state.ccDay = calDayOk(d) ? d : "";
    state.readyMsg = ""; setArea("post", "ready");
  });
  function reviewHtml() { return reviewList(); }
  /* ---------- Review by genre (7 Dec 2026, Luke: "in the review category lets set it up that we can review by genre") ----------
     A row of chips over the cards: All · Romance · Drama · Female power (· Other), only the genres
     with edits waiting, each with its count; no row when only one genre is waiting. A chip shows that genre's edits
     only, and "Approve all N on screen" acts on what is shown. The choice is kept on the phone (GENRE_KEY) through a
     refresh and every decision; when its genre has nothing left waiting, Review goes back to All. The genre is the
     server's (netlify/lib/edits.mjs reviewGenre); a card from an older answer is filed here by the same rule. */
  var GENRE_KEY = "bs_hq_review_genre";
  var GENRE_LIST = [["romance", "Romance"], ["drama", "Drama"], ["anime", "Anime Edits"], ["femalepower", "Female power (English)"]]; /* 19 Dec 2026: Female power (Brazil) is gone */
  /* 7 Dec 2026 (Farm UI round 2): the chip says the GROUP's name where a genre is one group (Make, Post and the cards call
     it "Bad girl"; the server's genre label "Female power" read as a fourth kind of edit) */
  var CHIP_WORDS = { femalepower: "Female power (English)" };
  function genreOf(it) {
    var g = it && it.genre, r = (it && it.recipe) || {};
    var known = function (k) { return GENRE_LIST.some(function (x) { return x[0] === k; }); };
    if (known(g)) return g;
    if (known(r.genre)) return r.genre;
    if (r.style === "stock-badgirl" || r.style === "hj-photo") return "femalepower"; /* 11 Dec 2026: Herself Journal is Female power (English) */
    if (r.style === "anime-flow") return "anime";
    return "other";
  }
  /* pure: the chips (genres with edits waiting, in Make's order, Other last), the genre in force and the cards it shows.
     `decided` = the cards already approved or rejected (they keep their place while their Undo lasts, but aren't counted) */
  function reviewByGenre(items, decided, sel, labels) {
    items = Array.isArray(items) ? items : []; decided = decided || {};
    var n = {};
    items.forEach(function (it) { if (!decided[it.id]) { var g = genreOf(it); n[g] = (n[g] || 0) + 1; } });
    var chips = GENRE_LIST.concat([["other", "Other"]]).filter(function (x) { return n[x[0]]; }).map(function (x) {
      return { key: x[0], label: CHIP_WORDS[x[0]] || (x[0] !== "other" && labelIn(labels, x[0])) || x[1], n: n[x[0]] };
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
    if (!items.length) return '<div class="wscard"><p>Nothing to review. Make some edits, and they land here ' + (mac() ? "when the Mac mini has made them" : "when the cloud has made them") + ".</p>" + reviewNextHtml(true) + "</div>" + '<div id="edNew">' + newHtml() + "</div>";
    var gv = genreView();
    var open = gv.items.filter(function (it) { return !state.decided[it.id] || state.decided[it.id].undoUntil > Date.now(); });
    var list = open.slice(0, state.shown);
    var pending = list.filter(function (it) { return !state.decided[it.id]; });
    var h = '<div id="edNew">' + newHtml() + "</div>";
    h += '<div id="edGenres">' + genreHtml(gv) + "</div>";
    /* 7 Dec 2026 (Luke: "we cannot review anything in a genre that doesn't have a youtube account"; "a message will appear
       above that genre if we havent approved enough") */
    var gsel = gv.sel && gv.sel !== "all" ? gv.sel : null;
    (state.needsChannel || []).forEach(function (x) {
      if ((!gsel || x.group === gsel) && open.some(function (it) { return it.group === x.group; })) h += '<div class="fmshort fmnochan" role="status"><span>' + esc(x.text) + '</span><button type="button" class="copybtn" data-farea="farm">Accounts</button></div>';
    });
    h += '<div class="edgrid">' + list.map(card).join("") + "</div>";
    if (open.length > list.length) h += '<button type="button" class="copybtn edmore" data-emore="1">Show ' + Math.min(12, open.length - list.length) + " more</button>";
    if (!pending.length) h += '<div class="wscard su-next" role="status"><p>Everything here is decided. An approved video reaches the Library about 15 minutes after you approve it.</p>' + reviewNextHtml(false) + "</div>";
    h += '<div id="edAll">' + allHtml(pending.filter(eligibleForBatch).length) + "</div>";
    /* 6 Dec 2026 (UI overhaul): How it's learning lives in Pages › Numbers; one line here opens it */
    return h + '<div id="edLearnLink">' + learnLinkHtml() + "</div>";
  }
  /* 15 Dec 2026 (clarity round 2): with nothing left to decide, Review says what to do next instead of ending:
     schedule what is ready (when something is), else make more */
  function reviewNextHtml(empty) {
    var n = readyCount();
    return '<div class="edacts su-nextacts">' + (n ? '<button type="button" class="edok" data-farea="post" data-fpost="ready">Schedule ' + n + (n === 1 ? " ready video" : " ready videos") + "</button>" : "") +
      '<button type="button" class="' + (n ? "copybtn" : "edok") + '" data-farea="make">' + (empty ? "Make edits" : "Make more") + "</button></div>";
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
  /* Slice before filtering. A held video and a decided card with Undo still occupy their slots.
     The final button authorises only the exact, still-mounted set that opened the question. */
  function eligibleForBatch(it) {
    var change=state.changes && state.changes[it.id];
    return !state.decided[it.id] && !channelMissing(it.group) && !it.changesRequested &&
      !(change && (change.busy || change.sent || change.error)) && !draftOf("change",it.id).trim() &&
      state.why!==it.id && state.like!==it.id;
  }
  function onScreen() {
    var list=genreView().items.filter(function(it){
      var d=state.decided[it.id];
      return !d || d.undoUntil>Date.now();
    }).slice(0,state.shown);
    var grid=document.querySelector && document.querySelector("#edMain.fm-review .edgrid");
    if (grid && grid.querySelectorAll) {
      var ids=Array.from(grid.querySelectorAll("article.edcard[id]")).map(function(node){return node.id.slice(3);});
      list=list.filter(function(it){return ids.indexOf(it.id)>=0;});
    }
    return list.filter(eligibleForBatch);
  }
  function reviewSelection(list) {
    return JSON.stringify(list.map(function(it){ return [it.id,it.job,it.preview && it.preview.id]; }));
  }
  function allPatch() { var el = $("edAll"); if (el) el.innerHTML = allHtml(); }
  function learnLinkHtml() {
    var s = state.scores;
    if (!s || s.error || !s.total) return "";
    return '<button type="button" class="fm-text fmlearnlink" data-ccinsopen="1">' + (s.rate == null ? "—" : esc(s.rate) + "%") + " approved · see how it's learning ›</button>";
  }
  /* How it's learning (was the Scores tab): one line, tap for the detail */
  function learnHtml() {
    var s = state.scores;
    if (!s) return '<p class="ednote">Loading…</p>';
    if (s.error || !s.total) return '<p class="dnone">No decisions yet.</p>';
    return '<details class="fold edlearn" id="fmLearn"' + (state.learnOpen ? " open" : "") + '><summary>How it\'s learning: ' + (s.rate == null ? "—" : esc(s.rate) + "%") + " approved · " + esc(s.total) + " decisions</summary>" + scoresHtml(s) + "</details>";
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
    readReview().then(function (res) {
      if (!res || res.s !== 200 || !res.j || !res.j.items) return;
      var gatesChanged = reviewMeta(res.j);
      state.fresh = res.j.items;
      if (gatesChanged && state.sub === "review") { draw(); return; }
      var el = $("edNew");
      if (el) el.innerHTML = newHtml();
    }, function () {});
  }
  function headText() {
    /* 6 Dec 2026 (UI overhaul, review R1): just the number ("newest first · tap a video for sound" was said every time) */
    var n = Array.isArray(state.review) ? reviewCount() : 0;
    return n ? n + " to review" : Array.isArray(state.review) ? "Nothing to review" : "";
  }
  function cardClass(it) {
    var d = state.decided[it.id];
    var wide = it.recipe && it.recipe.style === "movie-flow" && it.recipe.frame !== "tall" ? " wide" : "";  /* 6 Dec 2026: a flow edit is 16:9 */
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
    if (state.changes && state.changes[it.id] && state.changes[it.id].busy) return revisionBox(it);
    if (state.why === it.id) {
      /* 6 Dec 2026 (UI overhaul, persona): one clear "Send reject" (it read as a second Reject), a short placeholder that
         fits a phone, Back as plain text */
      return '<label class="edq" for="ednote-' + esc(it.id) + '">Why? Which moment, what\'s wrong</label><textarea class="ednotein" id="ednote-' + esc(it.id) + '" data-enotefor="' + esc(it.id) + '" maxlength="1000" rows="3" placeholder="e.g. at 0:09 the song cuts in early">' + esc(draftOf("why", it.id)) + "</textarea>" +
        '<label class="edq">What should change? <select id="edscope-' + esc(it.id) + '" data-escopefor="' + esc(it.id) + '">' + [["", "Use the usual footage rule"], ["scene", "Retire scene"], ["caption", "Fix caption only"], ["music", "Change music only"], ["look", "Retire look and scene"]].map(function (o) { return '<option value="' + o[0] + '"' + (draftOf("scope", it.id) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
        '<div class="edacts"><button type="button" class="fm-danger" data-enote="' + esc(it.id) + '">Send reject</button><button type="button" class="fm-text" data-ecancel="1">Back</button></div>';
    }
    if (state.like === it.id) {
      return '<p class="edq">What did you like? (optional)</p><textarea class="ednotein" data-elikefor="' + esc(it.id) + '" maxlength="1000" rows="2" placeholder="e.g. the pause before the drop">' + esc(draftOf("like", it.id)) + "</textarea>" +
        '<div class="edacts"><button type="button" class="edok" data-elike="' + esc(it.id) + '">Approve</button><button type="button" class="fm-text" data-ecancel="1">Back</button></div>';
    }
    var nc = channelMissing(it.group);
    if (nc) return '<p class="ednote edwarn">Set up a YouTube channel for ' + esc(nc.label) + " in Accounts first, then review it.</p>";
    return '<div class="edacts"><button type="button" class="edok" data-eok="' + esc(it.id) + '">Approve</button><button type="button" class="edno" data-eno="' + esc(it.id) + '">Reject</button></div>' +
      '<button type="button" class="edlikebtn fm-text" data-elikeopen="' + esc(it.id) + '">Approve with a note</button>' + revisionBox(it);
  }
  function revisionBox(it) {
    if (sample()) return "";
    var sent=state.changes && state.changes[it.id];
    if (it.changesRequested || (sent && sent.sent)) return '<p class="ednote" role="status">Changes requested · Follow the new cut in Jobs</p>';
    if (!it.canRevise || !it.job || !it.preview) return "";
    var draft=draftOf("change",it.id), err=sent && sent.error;
    if (sent && sent.busy) return '<p class="ednote" role="status">Sending your changes…</p>';
    return '<details class="fold eddet cs-revise"'+(draft || err ? ' open':'')+'><summary>Ask Codex for changes</summary>'+
      '<label>What should change?<textarea class="ednotein" data-change-for="'+esc(it.id)+'" maxlength="1200" rows="3" placeholder="Time, shot or effect to revisit">'+esc(draft)+'</textarea></label>'+
      '<p class="edsmall">This keeps the original in Review and continues its editing session.</p>'+
      '<button class="copybtn" type="button" data-revise="'+esc(it.id)+'">Request a new cut</button><p class="ednote" role="status">'+esc(err||"")+'</p></details>';
  }
  document.addEventListener("click",function(e){
    var button=e.target && e.target.closest && e.target.closest("[data-revise]");
    if (!button || button.disabled || sample()) return;
    var id=button.getAttribute("data-revise");
    var it=(Array.isArray(state.review)?state.review:[]).find(function(item){return item.id===id;});
    if (!it || !it.canRevise || !it.job || it.changesRequested || state.decided[id]) return;
    var box=button.closest(".cs-revise"), area=box.querySelector("textarea"), status=box.querySelector("[role=status]");
    var text=area.value.trim();
    if (!text) {area.focus();status.textContent="Add a note first.";return;}
    state.changes=state.changes||Object.create(null);
    var old=state.changes[id];
    if (old && (old.busy || old.sent)) return;
    var change=old && old.text===text ? old : {text:text,request:requestId()};
    draftSet("change",id,area.value);
    state.changes[id]=change; change.busy=true; change.error="";state.allArm=0;
    patch(id);
    function done(message) {
      if (!state.changes || state.changes[id]!==change) return;
      change.busy=false;change.error=message;
      if (!message) {change.sent=true;draftSet("change",id,"");}
      if (state.sub==="review") patch(id);
    }
    post("direction/revise",{job:it.job,edit:id,feedback:text,request:change.request}).then(function(res){
      if (!res || res.s!==200 || !res.j || !res.j.ok) return done((res && res.j && res.j.error)||"Check Jobs or retry the same note.");
      done("");
    },function(){done("Check Jobs or retry the same note.");});
  });
  function card(it) {
    var vid = it.preview && it.preview.id
      /* 8 Dec 2026 (preview speed): + the Mac's first frame as the poster (shown the moment the list lands), + Full screen */
      ? '<video muted loop playsinline preload="none" data-src="' + esc("/api/edits/preview/" + it.preview.id) + '" data-eid="' + esc(it.id) + '"' + (posterOf(it) ? ' poster="' + esc(posterOf(it)) + '"' : "") + '></video><span class="edsound" aria-hidden="true">' + (state.sound === it.id ? "Sound on" : "Muted") + "</span>" + fullBtn(it.id, "review")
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
  function styleTag(name) { return name ? (name === "Unsorted" || name === "Not sorted" ? '<b class="edtag is-none">Not sorted</b> ' : '<b class="edtag">' + esc(name) + "</b> ") : ""; }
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
  /* 7 Dec 2026 (Make rework): the tag is the edit's group (Movie edits, Bad girl, Girl Power (BR)), from its style */
  function lineHtml(it) { return styleTag(groupWord(it)) + esc(cardLine(it).head); }
  var GROUP_WORD = { anime: "Anime Edits", movie: "Movie edits", stock: "Female power (English)" };
  function groupKeyOfStyle(st) { st = String(st || ""); return st === "anime-flow" ? "anime" : st === "stock-badgirl" ? "stock" : st === "hj-photo" ? "stock" /* 11 Dec 2026: her photos & videos are Female power (English) */ : /^movie-/.test(st) ? "movie" : ""; }
  function groupWord(it) {
    if (!it) return "";
    if (it.groupLabel) return it.groupLabel;
    var g = it.group || groupKeyOfStyle(it.recipe && it.recipe.style) || groupKeyOfStyle(it.style);
    return GROUP_WORD[g] || "";
  }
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
    if (foot) replaceHere(foot,acts(it));
    var err = el.querySelector("[data-eerr]");
    if (err) { err.hidden = true; err.textContent = ""; }
    var head = $("edHeadN");
    if (head) head.textContent = headText();
    allPatch();
    genrePatch();
  }

  /* ---------- Make (7 Dec 2026 rework; the Make rework contract) ----------
     Luke: "remove all the yellow warnings at the top (they already show on the card); movie edits grouped into one; I
     want to do away with the need for us to categorise things". One screen, no saved styles: 1 What are you making?
     (big cards: Movie edits · Anime Edits · Female power (English)), then that group's own choices, each always open:
       Movie edits: Vibe (Romance · Heartbreak · Drama · Bad ass) -> Look (Subtitle card · Full screen · Retro film · Song
         only · Flow edit 9:16 · Mix) -> Couple only (where it applies) -> Song -> How many -> Made by -> Language
       Female power (English): (Love You, black and white) Captions -> How many -> Made by
     Anything that can't be picked stays on screen, grey, with its reason ON its card (a look the Mac mini can't make
     yet, a look not made for the vibe, a song that doesn't fit). Nothing is said in a banner at the top. Every list comes
     from the overview (groups, vibes, looks, editStyles, songMoods, worker.styles); the server checks it all again. */
  var LAST_KEY = "hq.make.direct1"; /* 7 Dec 2026: the new shape (hq.make.last, the old one, is left alone) */
  var GROUPS_DEF = [{ key: "movie", label: "Movie edits", hint: "Portrait · 9:16" }, { key: "anime", label: "Anime Edits", hint: "Music or timed lyrics" }, { key: "stock", label: "Female power (English)", hint: "one toxic line over black-and-white stock, English" }];
  /* 19 Dec 2026 (Luke: "fully remove the brazilian female power from the hq farm the accounts section and from the creator
     section remove it all"): Female power (Brazil) (group "lines") and its photo picker are gone from Make */
  /* the caption ideas' family per group (netlify/lib/ideas.mjs) and the edit style each group makes when it has one */
  /* 11 Dec 2026 (Luke: "female power and herself journal are mixed same thing … just needs options in make"): "journal" is
     no group any more, only the caption slot of Female power (English) on "Her photos & videos" (m.capGroup), so its
     ideas (family journal, longer lines) follow the source picked */
  var IDEA_FAM = { stock: "badgirl", journal: "journal" }, GROUP_ES = { stock: "badgirl" };
  var FP_SRC = [{ key: "stock", label: "Stock footage", hint: "one toxic line over black-and-white stock, as today" }, { key: "her", label: "Her photos & videos", hint: "one caption on her own photos or videos: you pick them, the height, the font" }];
  /* 11 Dec 2026: the longest caption line per idea family (Herself Journal's are longer) */
  function capMax(fam) { var ov = state.overview || {}; return fam === "journal" ? (ov.journalMax || 420) : (ov.captionMax || 160); }
  var MIX_KEY = "mix", NEXT_MOVIE = "hq.movie.next";
  function orderedGuides(rows,first) {
    if (!first) try { first=localStorage.getItem(NEXT_MOVIE); } catch (e) {}
    var i=rows.findIndex(function (r) { return r.key===first; });
    return i>0 ? rows.slice(i).concat(rows.slice(0,i)) : rows;
  }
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
  function groupsOf(ov) { return (ov && Array.isArray(ov.groups) && ov.groups.length ? ov.groups : GROUPS_DEF); }
  function esOf(ov, key) { return ((ov && ov.editStyles) || []).filter(function (x) { return x.key === key; })[0] || null; }
  function vibeIn(ov, k) { return ((ov && ov.vibes) || []).filter(function (v) { return v.key === k; })[0] || null; }
  function lookIn(ov, k) { return ((ov && ov.looks) || []).filter(function (l) { return l.key === k; })[0] || null; }
  function canMake(ov, word) { var can = (ov && ov.worker && ov.worker.styles) || []; return !word || can.indexOf(word) >= 0; }
  /* the same rules as the server's lookRefusal / vibeSongMoods / songRefusal (netlify/lib/edits.mjs) */
  function lookWhy(ov, lk, vibe) {
    var l = lookIn(ov, lk), es = l && esOf(ov, l.editStyle), v = vibeIn(ov, vibe);
    if (!l || !es) return "Not offered";
    if (!canMake(ov, l.needsWorker) || !canMake(ov, es.needsWorker)) return "The Mac mini can't make it yet";
    if (v && (es.genres || []).indexOf(v.genre) < 0) return "Not made for " + v.label;
    if (v && v.mood && (es.moods || []).indexOf(v.mood) < 0) return "Not made for " + v.label;
    if (v && !v.mood && !(es.moods || []).some(function (m) { return (v.fits || []).indexOf(m) >= 0; })) return "Not made for " + v.label;
    return "";
  }
  function vibeMoods(ov, slug, esKey, vibe) {
    var v = vibeIn(ov, vibe), ms = styleSongMoods(ov, slug, esKey);
    if (!v) return [];
    return v.mood ? (ms.indexOf(v.mood) >= 0 ? [v.mood] : []) : ms.filter(function (m) { return (v.fits || []).indexOf(m) >= 0; });
  }
  function songWhy(ov, slug, lk, vibe) {
    var l = lookIn(ov, lk), v = vibeIn(ov, vibe);
    if (!l || !v || vibeMoods(ov, slug, l.editStyle, vibe).length) return "";
    if (!moodsOf(ov, slug).length) return "no moods set yet";
    var rule = v.mood ? styleSongWhy(ov, slug, l.editStyle, v.mood) : "";
    return rule || "doesn't fit " + v.label;
  }
  /* Mix: the looks that fit the vibe (and the song, once there is one) */
  function mixOf(ov, vibe, slug) {
    return ((ov && ov.looks) || []).filter(function (l) { return !l.noMix && !lookWhy(ov, l.key, vibe) && (!slug || !songWhy(ov, slug, l.key, vibe)); });
  }
  function clampN(v, ov) { var n = parseInt(v, 10), max = (ov && ov.maxEdits) || 50; return isNaN(n) ? 10 : Math.max(1, Math.min(max, n)); }
  /* the captions picked for a group (Bad girl, Girl Power (BR)): [{text, own}] */
  function capsOf(group) { var f = IDEA_FAM[group]; if (!f) return []; state.caps = state.caps || {}; return state.caps[f] || (state.caps[f] = []); }
  /* Everything Make shows, worked out from the overview and the picks (mk). Pure apart from reading the captions. */
  var REFERENCE_CUTS = [
    { key: "reel", label: "Reel", hint: "Instagram · Open on one strong detail. Accelerate through a colour change and finish in motion.", beats: [7,3,2,2,1,1,2,1,1,2,1,1,1,2,1] },
    { key: "rush", label: "Rush", hint: "TikTok · Match direction through a fast run of close-ups, then let the final pose land.", beats: [3,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,1,2,2,3] },
    { key: "lyric-reel", label: "Lyric reel", hint: "Instagram · Hold on an expression. Let the words of the song lead each cut.", beats: [4,4,3,5,4,3,4,5,3,4,4,4,5,7], love: [4,5,6,4,4,5,3,4,3,4,3,4,5,6] },
    { key: "lyric-rush", label: "Lyric rush", hint: "TikTok · Shorter phrases and moving type over a quicker sequence of gestures.", beats: [4,3,4,4,2,2,4,2,2,4,2,2,3,3,2,2,2,3,2,2,2,3], love: [4,4,3,4,4,4,2,2,4,2,2,3,2,2,3,2,2,2,2,2,2,3] },
  ];
  var KEEPSAKE_CUT = { key: "keepsake", label: "Keepsake", hint: "Turn your phone · Four memories build to a falling shot. The kick turns the picture orange.",
    beats: [4,4,3,3,1,4,3,2,3,1,4,2,2,4,3,2,1,1,1,1,1,1,1,1,1,1,2,3,3],
    love: [4,4,3,3,2,3,3,3,2,2,4,2,2,4,3,2,1,1,1,1,1,1,1,1,1,1,2,3,3] };
  var SPARKS_CUT = { key: "sparks", label: "Sparks", hint: "Turn your phone · Lyrics weave through the picture, then the kick starts a rapid montage.", beats: [3,2,2,3,2,2,2,2,2,2,2,3,2,3,2,3,3,2,1,2,1,1,1,1,1,2,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2], love: [3,2,2,4,2,1,3,2,2,1,2,4,2,3,2,3,3,2,1,2,1,1,1,1,1,2,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2] };
  var ANIME_CUTS = [
    { key: "impact", label: "Impact", hint: "Hold a detail, hit the beat and cut fast. Return to the opening colour.", beats: [4,2,1,1,1,1,2,2,1,1,2,2,1,1,4] },
    { key: "loop", label: "Pose loop", hint: "Build from a gesture to a close-up. Match poses in a repeating one, one, two rhythm.", beats: [6,4,2,1,1,2,1,1,2,1,1,2,1,1,2,1,1,2,1,1,2] }
  ];
  function animeChoices(ov) {
    var usual = canMake(ov,"animelearned") ? REFERENCE_CUTS.concat(ANIME_CUTS) : ANIME_CUTS;
    if (canMake(ov,"animelearned") && canMake(ov,"animesparks")) usual = usual.concat(SPARKS_CUT);
    if (canMake(ov,"animelearned") && canMake(ov,"animekeepsake")) usual = usual.concat(KEEPSAKE_CUT);
    return [SPARKS_CUT,KEEPSAKE_CUT].filter(function(x){return usual.includes(x);}).concat(usual.filter(function(x){return x!==SPARKS_CUT && x!==KEEPSAKE_CUT;}));
  }
  /* 15 Dec 2026: every rhythm is always listed. One this Mac cannot make yet comes after the ones it can, as a grey
     card with its reason: it is not a radio, so it can be neither chosen nor sent (animeChoices still decides both). */
  var ANIME_WAIT = "Waiting for this rhythm on the Mac";
  function animeCards(ov) {
    var can = animeChoices(ov);
    return can.concat(REFERENCE_CUTS.concat(ANIME_CUTS,SPARKS_CUT,KEEPSAKE_CUT).filter(function (c) { return can.indexOf(c) < 0; }).map(function (c) {
      return { key: c.key, label: c.label, hint: c.hint, beats: c.beats, love: c.love, why: ANIME_WAIT };
    }));
  }
  function animeBeats(song,cut) { return song==="loveyou" && cut.love ? cut.love : cut.beats; }
  function animeSeconds(song, cut, ov) {
    var frames=ov && ov.animeFrames && ov.animeFrames[song];
    if (frames && Number.isInteger(frames[cut.key])) return (frames[cut.key]/30).toFixed(1);
    // Include the end of the music, even after the last visible shot.
    if (cut.key === "keepsake") return ((song === "loveyou" ? 948 : 888) / 30).toFixed(1);
    if (cut.key === "sparks") return ((song === "loveyou" ? 1160 : 1130) / 30).toFixed(1);
    return (Math.round(animeBeats(song,cut).reduce(function (a,b) { return a+b; }, 0) * (song === "loveyou" ? 0.4918 : 0.48387)*30)/30).toFixed(1);
  }
  function makeModel(ov, mk) {
    ov = ov || {}; mk = mk || {};
    var songs = (ov.songs || []).filter(function (row) {
      return row.slug!=="survivors" || canMake(ov,"survivors");
    }), n = clampN(["movie","anime"].includes(mk.group) && mk.n == null ? 1 : mk.n, ov), model = "codex";
    /* the group cards: one the Mac can't make, or with no song to make it with, is grey with its reason */
    var bg = esOf(ov, "badgirl"), hj = esOf(ov, "journal");
    var bgSongs = songs.filter(function (s) { return bg && (bg.moods || []).some(function (m) { return styleSongMoods(ov, s.slug, "badgirl").indexOf(m) >= 0; }); });
    /* 11 Dec 2026: Herself Journal takes Female power (English)'s song rule (Sexy only: Love You) */
    var hjSongs = songs.filter(function (s) { return hj && (hj.moods || []).some(function (m) { return styleSongMoods(ov, s.slug, "journal").indexOf(m) >= 0; }); });
    var bgWhy = !bg ? "Not offered" : !canMake(ov, bg.needsWorker) ? "The Mac mini can't make it yet" : !bgSongs.length ? "No song with a Sexy mood is ready" : "";
    var hjWhy = !hj ? "Not offered" : !canMake(ov, hj.needsWorker) ? "The Mac mini can't make it yet" : !hjSongs.length ? "No song with a Sexy mood is ready" : "";
    var animeSongs = songs.filter(function (s) { return (["touchme","loveyou"].includes(s.slug) || own(ov.animeFrames,s.slug)) && moodsOf(ov,s.slug).length; });
    var worker = ov.worker || {}, anime = (worker.library || {}).anime;
    var groups = groupsOf(ov).map(function (g) {
      var why = "";
      if (g.key === "anime") why = !esOf(ov,"anime") || !canMake(ov,"anime") ? "Waiting for Anime Edits on the Mac" :
        !worker.online || !worker.ae ? "Waiting for the Mac and After Effects" :
        !anime || !anime.films ? "Add footage to Films/ANIMATIONS/Anime on the Mac" : !animeSongs.length ? "No song has a beat grid yet" : "";
      if (g.key === "movie" && !songs.length) why = "No song is ready yet";
      /* 11 Dec 2026: Female power (English) opens when either source can be made (stock or her photos & videos) */
      if (g.key === "stock") why = bgWhy && hjWhy ? bgWhy : "";
      /* 7 Dec 2026 (Make chooser): a group the worker offers that Make has no screen for yet is shown, grey, with why */
      if (!/^(movie|anime|stock)$/.test(g.key)) why = "Make can't ask for this one yet";
      return { key: g.key, label: g.label, hint: g.hint || "", ready: Number(g.ready) || 0, low: !!g.low, ok: !why, why: why };
    });
    var grp = groups.filter(function (g) { return g.key === mk.group && g.ok; })[0] || null, group = grp ? grp.key : "";
    var m = { groups: groups, group: group, n: n, model: model, lang: "en", missing: "", summary: "", vibes: [], vibe: "", looks: [], look: "", songs: [], song: "", couple: mk.couple !== false, coupleShown: false, mix: [], title: "", captions: [] };
    if (!group) { m.missing = "Pick what to make"; return m; }
    if (group === "anime") {
      m.songs = animeSongs;
      var track = animeSongs.find(function (s) { return s.slug === mk.song; }) || animeSongs[0];
      var available = animeChoices(ov), cut = available.find(function (a) { return a.key === mk.treatment; }) || available.find(function (a) { return a.key === "sparks"; }) || available[0];
      var asked = mk.treatment && mk.treatment !== cut.key && animeCards(ov).find(function (a) { return a.key === mk.treatment && a.why; });
      if (asked) {
        cut = asked;
        m.missing = "Choose an available rhythm";
        m.treatmentNote = asked.label + " is unavailable. Choose a different rhythm or wait for the Mac.";
      }
      m.treatment = cut.key;
      m.song = track.slug; m.title = track.title;
      m.mood = moodsOf(ov,m.song)[0];
      m.sources = anime.films;
      m.summary = [n, "Anime Edits", cut.label, m.title, animeSeconds(m.song,cut,ov) + " s"].join(" · ");
      return makerChoice(ov, mk, m);
    }
    if (group === "movie") {
      m.vibes = (ov.vibes || []).slice();
      m.vibe = keyIn(m.vibes, mk.vibe) ? mk.vibe : "";
      var mixAll = mixOf(ov, m.vibe, "");
      var custom=!!(mk.brief && mk.brief.group==="movie" && mk.brief.file);
      m.guided=mixAll.length===4 && mixAll.every(function (l) { return l.reference; });
      m.custom=custom;
      m.looks = (ov.looks || []).map(function (l) { var why = m.vibe ? lookWhy(ov, l.key, m.vibe) : ""; return { key: l.key, label: l.label, hint: l.hint || "", ok: !why, why: why }; });
      m.looks.push({ key: MIX_KEY, label: "Mix", hint: mixAll.length > 1 ? "takes turns: " + mixAll.map(function (l) { return l.label; }).join(", ") : "takes turns between the looks that fit", ok: !m.vibe || mixAll.length > 1, why: m.vibe && mixAll.length < 2 ? "Fewer than two looks fit " + labelIn(m.vibes, m.vibe) : "" });
      m.look = m.vibe && m.looks.some(function (l) { return l.key === mk.look && l.ok; }) ? mk.look : "";
      m.songs = songs.map(function (s) {
        var why = !m.look ? "" : m.look === MIX_KEY ? (mixOf(ov, m.vibe, s.slug).length ? "" : "doesn't fit " + labelIn(m.vibes, m.vibe)) : songWhy(ov, s.slug, m.look, m.vibe);
        return { slug: s.slug, title: s.title, moods: moodsOf(ov, s.slug), ok: !!m.look && !why, why: why ? s.title + " · " + why : "" };
      });
      var fit = m.songs.filter(function (r) { return r.ok; });
      m.song = fit.some(function (r) { return r.slug === mk.song; }) ? mk.song : fit.length === 1 ? fit[0].slug : "";
      m.mix = m.look === MIX_KEY ? mixOf(ov, m.vibe, m.song) : [];
      var picked=lookIn(ov,m.look);
      m.reference=custom ? "file" : m.look===MIX_KEY && m.guided ? "movie-mix" :
        (picked && picked.reference) || "library";
      if (m.reference==="movie-mix") m.mix=orderedGuides(m.mix,mk.submission && mk.submission.first);
      m.waitingLibrary=!!(mk.boundLook && mk.boundLook===mk.look && !m.guided && !custom);
      var dl = function (k) { var l = lookIn(ov, k); return !!l && (l.editStyle === "dialogue" || l.editStyle === "lyric"); };
      m.coupleShown = m.look === MIX_KEY ? m.mix.some(function (l) { return dl(l.key); }) : dl(m.look);
      m.lang = keyIn(ov.langs, mk.lang) ? mk.lang : "en";
      m.missing = !m.vibe ? "Pick a vibe" : !m.look ? "Pick a look" : !m.song ? "Pick a song" : "";
      m.title = (m.songs.filter(function (r) { return r.slug === m.song; })[0] || {}).title || "";
      var lookWord = m.look === MIX_KEY ? "Mix" : labelIn(m.looks, m.look);
      m.summary = [String(n), labelIn(m.vibes, m.vibe), lookWord, m.title].filter(Boolean).join(" · ");
      return makerChoice(ov, mk, m);
    }
    /* Bad girl: Love You (the only song with Sexy today), English */
    if (group === "stock") {
      /* 11 Dec 2026 (Luke: "female power and herself journal are mixed same thing … just needs options in make"): what the
         caption goes on: Stock footage (edit style badgirl, as before) or Her photos & videos (edit style journal: Love You,
         English, her own photos or videos, a caption height, a font, a colour). One that can't be made is grey with why. */
      m.srcs = FP_SRC.map(function (x) { var why = x.key === "her" ? hjWhy : bgWhy; return { key: x.key, label: x.label, hint: x.hint, ok: !why, why: why }; });
      m.src = mk.fpSrc === "her" && !hjWhy ? "her" : mk.fpSrc === "stock" && !bgWhy ? "stock" : !bgWhy ? "stock" : "her";
      var srcSongs = m.src === "her" ? hjSongs : bgSongs;
      m.songs = srcSongs.map(function (s) { return { slug: s.slug, title: s.title, moods: moodsOf(ov, s.slug), ok: true, why: "" }; });
      m.song = m.songs.some(function (r) { return r.slug === mk.song; }) ? mk.song : m.songs.length === 1 ? m.songs[0].slug : "";
      m.title = (m.songs.filter(function (r) { return r.slug === m.song; })[0] || {}).title || "";
      if (m.src === "her") { m.hj = hjModel(ov, mk); m.capGroup = "journal"; }
      m.missing = !m.song ? "Pick a song" : m.hj ? m.hj.missing : "";
    }
    /* slot i = edit i; an empty slot is "" (the Mac writes that one); trailing empties are left off (7 Dec 2026) */
    m.capGroup = m.capGroup || group;
    m.captions = capsOf(m.capGroup).slice(0, n).map(function (c) { return (c && c.text) || ""; });
    while (m.captions.length && !m.captions[m.captions.length - 1]) m.captions.pop();
    var mine = m.captions.filter(Boolean).length;
    m.summary = [String(n), grp.label, m.hj ? "Her photos & videos" : "", m.title, m.hj ? m.hj.word : "", mine ? mine + (mine === 1 ? " caption" : " captions") : ""].filter(Boolean).join(" · ");
    return makerChoice(ov, mk, m);
  }
  // Briefs remain local to the current form. Attaching media does not request, approve or post an edit.
  var DIRECT = "codex-direct-1", makerEpoch = 0;
  function makerChoice(ov, mk, m) {
    var w=ov.worker || {};
    m.direct=m.group==="movie" || m.group==="anime";
    m.model="codex";
    m.codexStyle=true;
    m.codexReady=!!(w.online && w.codex && (m.direct ? w.ae && w.direct===1 : w.female===1));
    m.makerError=ov.mode && ov.mode!=="mac" ? "Waiting for the Mac mini" : "";
    if (m.direct && mk.brief && mk.brief.group===m.group && mk.brief.invalid) m.makerError="Check the reference";
    if (m.waitingLibrary) {
      m.missing=m.makerError=m.summary="Waiting for the Movie library on the Mac";
      m.look=""; m.song=""; m.reference="";
    }
    m.waitingSong=m.direct && mk.song==="survivors" && !m.songs.some(function (s) { return s.slug==="survivors"; });
    if (m.waitingSong) {
      m.missing=m.makerError="Waiting for Survivors on the Mac";
      m.song=""; m.title=""; m.summary=m.makerError;
    }
    if (!m.missing && m.makerError) m.missing=m.makerError;
    if (m.direct) m.summary+=" · Codex";
    return m;
  }
  function defaultReference(m) {
    if (m.group==="movie" && m.reference && m.reference!=="file") return m.reference;
    return m.group==="anime" && ["sparks","keepsake"].indexOf(m.treatment)!==-1 ? m.treatment : "library";
  }
  function requestId() {
    return hex(crypto.getRandomValues(new Uint8Array(16)));
  }
  function briefOf(mk, group) {
    if (!mk.brief || mk.brief.group!==group) mk.brief={group:group};
    return mk.brief;
  }
  function directionHtml(ov,m,mk) {
    var box='<div class="cs-direction">';
    if (!m.direct) return box+'<p class="ednote">The Female Power worker makes these edits on the Mac mini.'+
      (m.codexReady?'':' The request waits until it reconnects.')+'</p></div>';
    var brief=briefOf(mk,m.group);
    var file=brief.file, ref=defaultReference(m);
    var title=ref==="sparks"?"Sparks · Touch Me":ref==="keepsake"?"Keepsake · Love You":"A matching library reference";
    if (m.group==="movie" && m.guided) {
      if (ref==="movie-mix") title="Mix · "+m.mix[0].label+" first";
      else if (ref!=="library") title=labelIn(ov.looks,ref);
      else if (!m.look) title="Choose a look below";
    }
    box+='<p class="cs-session"><i'+(m.codexReady?' class="ready"':'')+'></i><b>Codex + After Effects</b><span>'+
      (m.codexReady?'Ready':'Requests wait for the Mac')+'</span></p>';
    box+='<p class="cs-copy">Codex studies the reference, picks footage from Drive and checks the rendered cut before Review.</p>';
    if (ov.canDirect) {
      box+='<label class="cs-file" data-direction-file><input type="file" id="directionFile" accept="video/mp4,video/quicktime,.mov,.mp4,.m4v"'+(state.mkBusy?' disabled':'')+'>'+
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 16V4m-5 5 5-5 5 5M4 15v4h16v-4"/></svg><span><b>'+
        (file?esc(file.name):'Drop a reference or choose a video')+'</b><small>'+
        (file?'Your video sets the look · '+esc(file.size<1048576 ? Math.max(1,Math.ceil(file.size/1024))+' KB' : (file.size/1048576).toFixed(1)+' MB'):'MP4, MOV or M4V · Private · Up to 4 min and 600 MB')+'</small></span></label>';
      if (file || brief.invalid) box+='<button type="button" class="fm-text" data-direction-clear>'+(file?"Remove reference":"Use "+esc(title))+"</button>";
    }
    var format=m.group==="anime" && (ref==="sparks" || ref==="keepsake") ? "Turn your phone to watch" : "Portrait · 9:16";
    if (!brief.invalid) box+='<p class="cs-reference-name">'+(file ? (m.group==="movie" || ref==="library"?'':(ref==="sparks"?"Sparks":"Keepsake")+' rhythm · ') : 'Reference · <b>'+esc(title)+'</b> · ')+format+'</p>';
    box+='<p id="directionProgress" role="status">'+esc(brief.message || "")+'</p>';
    box+='<div class="cs-brief"><label>Film or episode<input type="text" data-direction="film" maxlength="140" autocomplete="off" placeholder="Let Codex choose" value="'+esc(brief.film||"")+'"></label>'+
      '<label>Direction<textarea data-direction="note" rows="2" maxlength="1200" placeholder="Optional · Moments, masks or effects to match">'+esc(brief.note||"")+'</textarea></label></div>';
    return box+"</div>";
  }
  function selectDirection(file) {
    var mk=state.mk;
    if (!mk || state.mkBusy || !state.overview || !state.overview.canDirect || !/^(movie|anime)$/.test(mk.group)) return;
    var b=briefOf(mk,mk.group);
    if (file && (!/\.(mp4|mov|m4v)$/i.test(file.name) || file.size<16 || file.size>600*1048576)) {
      b.file=null; b.transfer=null; b.ready=null; b.invalid=true; b.message="Choose one MP4, MOV or M4V up to 600 MB.";
      delete mk.submission;
    } else {
      b.file=file; b.invalid=false; b.message=""; b.transfer=null; b.ready=null;
      delete mk.submission;
    }
    state.mkMsg=null;
    redrawMake();
  }
  function referenceProgress(brief,text) {
    brief.message=text;
    var el=$("directionProgress");
    if (el && state.mk && state.mk.brief===brief) el.textContent=text;
  }
  // Inspect tiny container headers locally. MOV and HEVC references need not play
  // in this browser. The Mac still verifies the actual streams and every byte.
  async function checkReference(file) {
    var bad="This reference looks incomplete. Choose the original MP4, MOV or M4V.";
    var offset=0, movie=false, media=false, duration=0;
    async function box(at,end) {
      if(at+8>end)throw Error(bad);
      var bytes=new DataView(await file.slice(at,Math.min(end,at+16)).arrayBuffer());
      var length=bytes.getUint32(0),head=length===1?16:8;
      if(bytes.byteLength<head)throw Error(bad);
      if(length===1)length=bytes.getUint32(8)*4294967296+bytes.getUint32(12);
      else if(length===0)length=end-at;
      if(length<head || length>end-at)throw Error(bad);
      return {type:String.fromCharCode(bytes.getUint8(4),bytes.getUint8(5),bytes.getUint8(6),bytes.getUint8(7)),begin:at+head,end:at+length};
    }
    for(var count=0;offset<file.size && count<64;count++){
      var item=await box(offset,file.size);
      if(!offset && item.type!=="ftyp")throw Error(bad);
      if(item.type==="mdat" && item.end>item.begin)media=true;
      if(item.type==="moov"){
        movie=true;
        var pos=item.begin;
        for(var i=0;pos<item.end && i<24;i++){
          var child=await box(pos,item.end);
          if(child.type==="mvhd"){
            var h=new DataView(await file.slice(child.begin,Math.min(child.end,child.begin+32)).arrayBuffer());
            if(h.byteLength<20)throw Error(bad);
            var long=h.getUint8(0)===1;
            if(long && h.byteLength<32)throw Error(bad);
            var rate=h.getUint32(long?20:12);
            var ticks=long?h.getUint32(24)*4294967296+h.getUint32(28):h.getUint32(16);
            if(rate && ticks>0 && ticks<Number.MAX_SAFE_INTEGER && ticks!==4294967295)duration=ticks/rate;
            break;
          }
          pos=child.end;
        }
      }
      offset=item.end;
      if(movie && media)break;
    }
    if(offset===file.size && (!movie || !media))throw Error(bad);
    if(duration && (duration<0.5 || duration>240))
      throw Error("Choose a reference from half a second to 4 minutes long.");
  }
  async function referenceChunk(url,buf,digest) {
    var ctrl=typeof AbortController==="function"?new AbortController():null;
    var timer=ctrl?setTimeout(function(){ctrl.abort();},120000):null;
    try {
      return await fetch(url,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream","x-chunk-sha256":digest},
        body:buf,signal:ctrl?ctrl.signal:undefined});
    } finally {clearTimeout(timer);}
  }
  async function sendReference(brief) {
    if (brief.ready) return brief.ready;
    var file=brief.file,epoch=makerEpoch;
    function active(){if(epoch!==makerEpoch || brief.file!==file)throw Error("Select the reference again.");}
    var fail="The reference didn’t finish transferring. Try again to resume.";
    if (!brief.transfer) {
      referenceProgress(brief,"Checking the reference…");
      try { await checkReference(file); }
      catch(err){active();brief.invalid=true;referenceProgress(brief,err.message||"Check this reference.");throw err;}
      active();
      var begin=await post("direction/begin",{format:file.name.split(".").pop().toLowerCase(),size:file.size});
      active();
      if (begin.s!==200 || !begin.j.ok) throw Error(begin.j.error||fail);
      brief.transfer={id:begin.j.id,chunk:begin.j.chunkSize,parts:begin.j.parts,hashes:[]};
    }
    var tr=brief.transfer;
    while (tr.hashes.length<tr.parts) {
      var i=tr.hashes.length;
      referenceProgress(brief,"Reference · "+Math.floor(100*i/tr.parts)+"%");
      var buf=await file.slice(i*tr.chunk,(i+1)*tr.chunk).arrayBuffer(), digest=await sha256(buf);
      active();
      var put=await referenceChunk(api("direction/chunk?id="+encodeURIComponent(tr.id)+"&i="+i),buf,digest);
      active();
      if (!put.ok) {
        if (put.status===404 || put.status===409) brief.transfer=null;
        throw Error((await put.json()).error||fail);
      }
      tr.hashes.push(digest);
    }
    var fingerprint=await sha256(new TextEncoder().encode(tr.hashes.join("")));
    active();
    var final=await post("direction/finish",{id:tr.id,fingerprint:fingerprint});
    active();
    if (final.s!==200 || !final.j.ok || final.j.fingerprint!==fingerprint) {
      if (final.s===404 || final.s===409) brief.transfer=null;
      throw Error(final.j.error||fail);
    }
    referenceProgress(brief,"Reference verified");
    brief.ready={reference:"file",id:tr.id,fingerprint:fingerprint};
    return brief.ready;
  }
  async function requestEdit(mk,m,body) {
    var epoch=makerEpoch;
    body.makerPolicy=DIRECT;
    body.model="codex";
    if (m.direct) {
      var brief=briefOf(mk,m.group);
      if (brief.invalid) throw Error(brief.message);
      var custom=brief.file;
      var film=brief.film||"", note=brief.note||"";
      var ref=custom ? await sendReference(brief) : {reference:defaultReference(m)};
      if(epoch!==makerEpoch || !mk.brief || mk.brief!==brief)throw Error("Select the reference again.");
      body.direction=Object.assign({},ref,{film:film,note:note});
      if (ref.reference==="movie-mix") body.direction.first=m.mix[0].key;
    }
    // Retry an uncertain transport with the same request, including the verified file.
    var key=JSON.stringify(body);
    if (!mk.submission || mk.submission.key!==key) {
      mk.submission={key:key,id:mk.id || requestId(),first:body.direction?.first};
    }
    body.request=mk.submission.id;
    return post("jobs",body);
  }
  document.addEventListener("input",function(e){
    var field=e.target && e.target.getAttribute && e.target.getAttribute("data-direction");
    if (!state.mkBusy && state.mk && (field==="film" || field==="note")) briefOf(state.mk,state.mk.group)[field]=e.target.value;
  });
  document.addEventListener("change",function(e){
    var t=e.target;
    if (t && t.id==="directionFile" && t.files && t.files[0]) selectDirection(t.files[0]);
  });
  ["dragover","dragleave","drop"].forEach(function(kind){
    document.addEventListener(kind,function(e){
      var drop=e.target && e.target.closest && e.target.closest("[data-direction-file]");
      if (!drop) return;
      e.preventDefault();e.stopPropagation();
      drop.classList.toggle("hover",kind==="dragover");
      if (kind==="drop" && e.dataTransfer && e.dataTransfer.files) {
        var list=e.dataTransfer.files;
        selectDirection(list.length===1 ? list[0] : {name:"",size:0});
      }
    });
  });
  document.addEventListener("click",function(e){
    if (e.target && e.target.closest && e.target.closest("[data-direction-clear]")) selectDirection(null);
  });
  /* A pick. A choice that no longer fits is cleared, and the section it was in says so (never a banner at the top). */
  function pick(ov, mk, name, value) {
    mk.note = null; mk.why = "";
    if (name === "n") { mk.n = clampN(value, ov); return mk; }
    if (name === "couple") { mk.couple = !!value; return mk; }
    if (/^hj/.test(name)) return hjPick(ov, mk, name, value); /* 11 Dec 2026: Herself Journal */
    if (name === "fpsrc") { mk.fpSrc = value === "her" ? "her" : "stock"; return mk; } /* 11 Dec 2026: Stock footage | Her photos & videos */
    var before = makeModel(ov, mk);
    if (name === "group" && (value==="anime" || value==="movie") && mk.group!==value) mk.n=1;
    if (name==="group" && mk.brief && mk.brief.group!==value) { delete mk.brief; delete mk.submission; }
    if (name==="look") delete mk.boundLook;
    mk[name] = value;
    var m = makeModel(ov, mk);
    if (name === "vibe" && before.look && !m.look) {
      var gone = m.looks.filter(function (l) { return l.key === before.look; })[0];
      mk.note = { sec: "look", text: (gone ? gone.label + ": " + gone.why.toLowerCase() : "That look doesn't fit") + ". Pick another look." };
      mk.look = "";
    }
    if ((name === "vibe" || name === "look") && before.song && m.look && m.song !== before.song) {
      mk.note = { sec: "song", text: before.title + " doesn't fit this" + (m.song ? ", so " + m.title + " is picked." : ". Pick a song.") };
      mk.song = m.song;
    }
    return mk;
  }
  function choose(ov, mk, name, value) { return pick(ov, mk, name, value); }
  /* "Same as last time": what was asked last, checked against today's lists (anything that no longer fits is left out) */
  function fromLast(ov, last) {
    last = last || {};
    var mk = { group: last.group === "journal" ? "stock" : last.group, fpSrc: last.group === "journal" ? "her" : last.fpSrc, treatment: last.treatment, lyricMode: last.lyricMode, vibe: last.vibe, look: last.look==="flowtall" && !lookIn(ov,"flowtall") ? "flow" : last.look, song: last.song, couple: last.couple !== false, n: last.n, model: last.model, lang: last.lang, photo: Array.isArray(last.photo) ? last.photo.slice() : last.photo };
    /* 11 Dec 2026: Herself Journal's picks come back too (what's gone from the Mac's list is left out) */
    mk.boundLook=last.boundLook;
    var lh = last.hj && typeof last.hj === "object" ? last.hj : null;
    if (lh) { mk.hjKind = lh.kind; mk.hjPick = lh.pick; mk.hjOne = lh.one; mk.hjSet = Array.isArray(lh.set) ? lh.set.slice() : []; mk.hjY = lh.y; mk.hjFont = lh.font; mk.hjColor = lh.color; }
    var m = makeModel(ov, mk);
    var out = { group: m.group, fpSrc: m.src, treatment: m.treatment, lyricMode: mk.lyricMode, vibe: m.vibe, look: m.look, song: m.song, couple: m.couple, n: m.n, model: m.model, lang: m.lang };
    if (m.waitingLibrary) { out.look=last.look; out.boundLook=last.look; }
    if (m.waitingSong || m.waitingLibrary) out.song=last.song;
    if (last.customReference && m.direct && ov.canDirect) out.brief={group:m.group,invalid:true,message:"Your last reference was private. Attach it again or choose the reference above."};
    else if (last.privateNote && m.direct) out.brief={group:m.group,message:"Your private film choice and direction weren’t saved. Add them again if needed."};
    if (m.hj) { out.hjKind = m.hj.kind; out.hjPick = m.hj.pick; out.hjOne = m.hj.one; out.hjSet = m.hj.set.slice(); out.hjY = m.hj.y; out.hjFont = m.hj.font; out.hjColor = m.hj.color; }
    return out;
  }
  /* The body sent (POST jobs). Movie edits: the vibe and the look (the server maps them to the fields the Mac reads);
     Mix sends look "mix" (the server makes one job per edit style). Female power (English): the edit style and the
     captions (slot i = edit i; empty ones are left out: the Mac writes those). */
  function makeBody(ov, mk) {
    var m = makeModel(ov, mk);
    if (m.treatmentNote || m.waitingSong || m.waitingLibrary) return null;
    if (m.group === "anime") return { editStyle: "anime", genre: "anime", treatment: m.treatment, song: m.song, mood: m.mood, n: m.n, lang: "en", model: m.model };
    if (m.group === "movie") {
      var b = { vibe: m.vibe, song: m.song, couple: m.couple, n: m.n, lang: m.lang, model: m.model };
      if (m.look === MIX_KEY) b.look = MIX_KEY;
      else { var l = lookIn(ov, m.look); b.editStyle = l ? l.editStyle : ""; b.styles = l ? [l.style] : []; if (l && l.frame) b.frame = l.frame; if (l && l.editStyle === "lyric" && mk.lyricMode) b.caption = mk.lyricMode; /* 8 Dec 2026: Flow edit 9:16 */ }
      return b;
    }
    if (m.group === "stock" && !m.hj) return { editStyle: "badgirl", song: m.song, mood: "sexy", genre: "femalepower", n: m.n, lang: "en", model: m.model, captions: m.captions };
    /* 11 Dec 2026: Herself Journal (netlify/lib/edits.mjs hjFieldsOf checks every field again) */
    if (m.group === "stock" && m.hj) return { editStyle: "journal", song: m.song, mood: "sexy", genre: "femalepower", n: m.n, lang: "en", model: m.model, captions: m.captions,
      media: { kind: m.hj.media.kind, pick: m.hj.media.pick, ids: m.hj.media.ids.slice() }, captionY: m.hj.y, font: m.hj.font, color: m.hj.color };
    return {};
  }
  function readLast() { try { var x = JSON.parse(localStorage.getItem(LAST_KEY) || "null"); return x && typeof x === "object" ? x : null; } catch (e) { return null; } }
  function radio(name, value, on) { return '<input class="vh" type="radio" name="' + name + '" value="' + esc(value) + '"' + (on ? " checked" : "") + ">"; }
  function seg(name, list, cur) {
    return '<div class="edseg" role="presentation">' + list.map(function (x) { return '<label class="' + (x[0] === cur ? "on" : "") + '">' + radio(name, x[0], x[0] === cur) + "<span>" + esc(x[1]) + "</span></label>"; }).join("") + "</div>";
  }
  /* one open step: its number, its title, what's in it, and (only here) a line about a choice that was just cleared */
  function step(key, num, title, body, mk) {
    var note = mk && mk.note && mk.note.sec === key ? '<p class="ednote edsmall mknote" role="status">' + esc(mk.note.text) + "</p>" : "";
    return '<section class="edsec open" data-mksec="' + key + '"><fieldset><legend class="edsechead">' + (num ? '<span class="edsn">' + num + "</span>" : "") + '<span class="edst">' + esc(title) + "</span></legend>" + note + body + "</fieldset></section>";
  }
  /* a card to pick: a radio inside a label, or (can't be picked) a grey button that says why when tapped */
  function choiceCard(cls, name, key, label, hint, on, why, extra, said) {
    if (why) return '<button type="button" class="' + cls + " off" + (said ? " said" : "") + '" aria-disabled="true" data-mkwhy="' + esc(name + ":" + key) + '"><b>' + esc(label) + '</b><small class="edwhy">' + esc(why) + "</small>" + (extra || "") + "</button>";
    return '<label class="' + cls + (on ? " on" : "") + '">' + radio(name, key, on) + "<b>" + esc(label) + "</b>" + (hint ? "<small>" + esc(hint) + "</small>" : "") + (extra || "") + "</label>";
  }
  // Viewing an original must never select a treatment or submit the Make form.
  var REFERENCE_FILMS = [
    { key: "sparks", name: "Sparks", song: "Touch Me", duration: "37.7 s" },
    { key: "keepsake", name: "Keepsake", song: "Love You", duration: "31.6 s" }
  ];
  function approvedReferences(ov) {
    if (sample() || !ov.canPlayReferences) return "";
    return '<section class="cs-refs" aria-label="Approved references"><h3>Approved references</h3><div>' +
      REFERENCE_FILMS.map(function (film) {
        return '<button type="button" data-mkref="' + film.key + '" aria-haspopup="dialog" aria-label="Play ' + film.name + ' · ' + film.song + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.7a1 1 0 0 1 1.5-.86L21 11.13a1 1 0 0 1 0 1.74L8.5 20.16A1 1 0 0 1 7 19.3Z"/></svg>' +
          '<span><b>' + film.name + '</b><small>' + film.song + ' · ' + film.duration + '</small></span></button>';
      }).join("") + "</div></section>";
  }
  function watchReference(slot) {
    var film = REFERENCE_FILMS.find(function (item) { return item.key === slot; });
    var guide=state.overview && lookIn(state.overview,slot);
    if (!film && guide && guide.reference===slot) film={key:slot,name:guide.label,song:guide.song,portrait:true};
    if (!film || sample() || !state.overview || !state.overview.canPlayReferences || $("csReference")) return;
    var modal = document.createElement("dialog");
    modal.id = "csReference";
    if (film.portrait) modal.className="cs-portrait";
    modal.setAttribute("aria-labelledby", "csReferenceTitle");
    modal.innerHTML = '<div><header><h2 id="csReferenceTitle">' + esc(film.name) + ' · ' + esc(film.song) + '</h2>' +
      '<button type="button" aria-label="Close reference">Close</button></header>' +
      '<video playsinline controls aria-labelledby="csReferenceTitle"></video>' +
      '<p role="status">Loading original…</p></div>';
    var video = modal.querySelector("video"), message = modal.querySelector("p");
    modal.querySelector("button").onclick = function () { modal.close(); };
    modal.onclick = function (event) { if (event.target === modal) modal.close(); };
    function dismiss() { modal.close(); }
    function pauseHidden() { if (document.hidden) video.pause(); }
    document.addEventListener("hq:login", dismiss);
    document.addEventListener("visibilitychange", pauseHidden);
    window.addEventListener("pagehide", dismiss);
    modal.onclose = function () {
      document.removeEventListener("hq:login", dismiss);
      document.removeEventListener("visibilitychange", pauseHidden);
      window.removeEventListener("pagehide", dismiss);
      video.pause(); video.removeAttribute("src"); video.load(); modal.remove();
    };
    video.onloadeddata = function () { message.hidden = true; };
    video.onerror = function () {
      message.textContent = "Couldn’t load the original. Check your connection and sign in again if needed.";
      message.hidden = false;
    };
    document.body.appendChild(modal);
    modal.showModal();
    video.src = api("references/" + encodeURIComponent(film.key));
    video.play().catch(function () {}); // The native controls remain available if the browser blocks autoplay.
  }
  function creativeBar(ov) {
    var w = ov.worker || {}, cap = w.capacity || {}, refs = ov.cutReferences || {};
    var pool = [["romance","Romance"],["drama","Drama"],["badass","Bad ass"],["stock","Stock"]].map(function (x) {
      return '<div><b>' + (Number.isInteger(cap[x[0]]) ? esc(cap[x[0]]) : "—") + '</b><small>' + x[1] + "</small></div>";
    }).join("");
    var sources = upKinds().filter(function (x) { return refs[x.key]; }).map(function (x) {
      var r = refs[x.key];
      return '<li><b>' + esc(x.label) + "</b><span>" + esc(r.samples) + (r.samples === 1 ? " cut" : " cuts") + " · " + esc(r.ratio) + " · " + esc(r.look) +
        " · " + esc(r.secondsPerClip) + "s / shot · " + esc(r.speed) + "×</span></li>";
    }).join("");
    var badge = w.online && w.direct===1 && w.ae ? "Direct with Codex ready" : "Waiting for direct editing";
    /* 14 Dec 2026: Library and Calendar are on the compass above */
    return '<div class="cs-shortcuts">' +
      '<button type="button" data-cstoolbox aria-expanded="' + !!state.csToolbox + '">Studio tools <span aria-hidden="true">' + (state.csToolbox ? "−" : "+") + "</span></button></div>" +
      '<section class="cs-toolbox"' + (state.csToolbox ? "" : " hidden") + '><h3>Mac mini <small>' + badge + (w.online && w.ae ? " · After Effects ready" : "") + '</small></h3>' +
      '<p>Available sources' + (cap.at ? " · checked " + esc(ago(cap.at)) : " · waiting for a scan") + '</p><div class="cs-pool">' + pool + '</div>' +
      '<p>Estimates account for recent use. Choosing a source still needs a shot check.</p>' +
      '<h3>Saved examples</h3>' + (sources ? '<ul>' + sources + "</ul>" : '<p>No saved examples yet. Review generated edits to guide future choices.</p>') +
      '<p>Reference uploads stay separate from the Library. Review decisions are tracked separately.</p>' +
      '<div class="cs-shortcuts"><button type="button" data-cslearning>Review results</button><button type="button" data-farea="phones">Phone slots</button></div></section>';
  }
  function lookArt(k, ready) {
    var shapes = {
      dialogue:'<rect x="4" y="6" width="32" height="22" rx="3"/><path d="M8 16l5-4 5 4 5-6 7 6M10 21h20m-16 3h12"/>',
      glow:'<rect x="11" y="2" width="18" height="30" rx="3"/><path d="M16 21h8m-8 3h6M5 10h3M32 10h3M20 7v9m-4-4.5h8"/>',
      retro:'<rect x="4" y="7" width="32" height="22" rx="6"/><rect x="8" y="11" width="18" height="14" rx="3"/><path d="M30 14h2m-2 4h2M16 3l4 4 4-4"/>',
      lyric:'<rect x="6" y="4" width="28" height="26" rx="4"/><path d="M11 17h2m2-4v8m3-12v16m4-13v10m3-8v6m3-3h1"/>',
      flow:'<rect x="11" y="2" width="18" height="30" rx="3"/><path d="M14 24l4-6 3 3 3-5 2 4"/><circle cx="18" cy="11" r="2"/>',
      flowtall:'<rect x="11" y="2" width="18" height="30" rx="3"/><path d="M14 24l4-6 3 3 3-5 2 4"/><circle cx="18" cy="11" r="2"/>',
      mix:'<path d="M4 10h5c8 0 11 14 19 14h7m-5-5 5 5-5 5M4 24h5c3 0 5-2 7-5m7-5c2-3 3-4 6-4h6m-5-5 5 5-5 5"/>'
    };
    return '<span class="cs-look" aria-hidden="true"><svg viewBox="0 0 40 34">' + (shapes[k] || shapes.mix) + '</svg>' +
      (ready ? '<i>Codex</i>' : '') + '</span>';
  }
  function movieCards(ov,m,mk) {
    var tiles="", other="", mix=m.looks.find(function(l){return l.key===MIX_KEY;});
    m.looks.forEach(function (l) {
      if (l.key===MIX_KEY) return;
      var guide=lookIn(ov,l.key);
      var selected=l.key===m.look;
      var choice=m.vibe ? choiceCard("edstyle","look",l.key,l.label,l.hint,selected,l.why,
        guide.reference ? "" : lookArt(l.key,false),mk.why==="look:"+l.key) :
        '<div class="cs-preview-look">'+(guide.reference?"":lookArt(l.key,false))+'<b>'+esc(l.label)+'</b></div>';
      if (!guide.reference) {other+=choice; return;}
      var play= !sample() && ov.canPlayReferences;
      var caption=esc(l.label)+" · "+esc(guide.song);
      tiles+='<div class="mv-choice'+(selected?' selected':'')+'" data-film="'+esc(l.key)+'">'+
        (play?'<button type="button" class="mv-clip" data-mkref="'+esc(l.key)+'" aria-label="Play '+caption+'" aria-haspopup="dialog">'+
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.7a1 1 0 0 1 1.5-.86L21 11.13a1 1 0 0 1 0 1.74L8.5 20.16A1 1 0 0 1 7 19.3Z"/></svg>'+
          '<span>Preview</span><small>'+esc(guide.seconds)+'s</small></button>':'')+choice+'</div>';
    });
    var copy=m.custom?"Use your reference with different editing styles.":
      "Takes turns across all four looks. Each cut uses fresh footage.";
    if (m.reference==="movie-mix") {
      var order=m.mix.slice(0,m.n).map(function(x){return x.label;}).join(" → ");
      copy=(m.n===1?"Next up · ":"")+order+(m.n>m.mix.length?" · then repeat":"");
    }
    var reminder=m.custom?'<p class="cs-hint">Your upload guides the edit. Remove it to use one of these originals.</p>':"";
    return makerLegend(m)+reminder+'<div class="mv-films">'+tiles+'</div>'+
      (m.vibe?'<div class="mv-mix">'+choiceCard("edstyle","look",MIX_KEY,m.custom?"Mix with my video":"Mix",copy,
       m.look===MIX_KEY,mix.why,lookArt("mix",false),mk.why==="look:mix")+'</div>':'')+
      '<div class="edstyles mklooks mv-other">'+other+'</div>';
  }
  function makerLegend(m) {
    return m.vibe ? "" : '<p class="cs-hint">Choose a vibe to unlock the looks that fit it.</p>';
  }
  function makeHtml(ov) {
    if (!ov) return '<p class="ednote">Loading…</p>';
    if (ov.error) return "";
    var mk = state.mk || (state.mk = {}), m = makeModel(ov, mk);
    // A reconnect must never silently swap an assigned master or switch back to an old look.
    if (m.group==="movie" && !m.waitingLibrary) {
      if (!m.waitingSong) mk.song=m.song;
      mk.look=m.look;
      mk.boundLook=m.guided && !m.custom && m.reference!=="library" ? m.look : "";
    }
    if (m.group==="stock" || (m.group==="anime" && !m.waitingSong)) mk.song=m.song;
    /* 7 Dec 2026 (Make chooser). Luke: "the make section should give the options of what to select and when we pick one
       it opens a screen for that and we can go back or continue to make it shouldnt keep showing all the genre options".
       Three screens: the chooser (one card per group, nothing else to pick), a group's own screen (‹ Back, only that
       group's options, Make N at the bottom), and after Make a short confirmation (Jobs, make more, back to start). */
    var scr = mkScreen(), grp = m.groups.filter(function (g) { return g.key === m.group; })[0];
    var h = '<form class="wscard edmake mk-' + scr + '" id="edMake" novalidate'+(state.mkBusy?' aria-busy="true" inert':"")+">";
    if (scr === "chooser") {
      h += '<h2 class="vh">Make edits</h2>';
      var last = readLast();
      if (last && last.summary) h += '<button type="button" class="edlast" data-mklast="1"><span aria-hidden="true">↺</span> Same as last: ' + esc(last.summary) + "</button>";
      /* each card opens its group's screen (a button: it goes somewhere, it isn't a setting); a grey one says why */
      h += step("group", 0, "What are you making?", '<div class="mkgroups">' + m.groups.map(function (g) {
        var stock = '<span class="edready">' + esc(g.ready) + " ready" + (g.low ? ' <i class="edlowpill">low</i>' : "") + "</span>";
        if (g.key === "anime" && g.why) {
          stock = '<small class="cs-rhythm-list">' + REFERENCE_CUTS.concat(ANIME_CUTS,SPARKS_CUT,KEEPSAKE_CUT).map(function (c) { return esc(c.label); }).join(" · ") + "</small>" + stock;
        }
        if (g.why) return choiceCard("edstyle mkgroup", "group", g.key, g.label, g.hint, false, g.why, stock, mk.why === "group:" + g.key);
        return '<button type="button" class="edstyle mkgroup" data-mkgo="' + esc(g.key) + '"><b>' + esc(g.label) + "</b>" + (g.hint ? "<small>" + esc(g.hint) + "</small>" : "") + stock + '<span class="mkgo" aria-hidden="true">›</span></button>';
      }).join("") + "</div>", mk);
      return h + approvedReferences(ov) + creativeBar(ov) + makeStops(ov) + "</form>";
    }
    var head = '<div class="mktop"><button type="button" class="mkback" data-mkback="1"><span aria-hidden="true">‹</span> Back</button></div>' +
      '<h2 class="mkh" tabindex="-1">' + esc(grp ? grp.label : "Make") + "</h2>";
    if (scr === "done") {
      var said = state.mkMsg || {};
      return h + head + '<p class="fok mkdoneok" id="edMakeOk" role="status">✓ ' + esc(said.ok || "Sent.") + "</p>" +
        '<div class="mkdoneacts"><button type="button" class="sendbtn" data-mkjobs="1">See it in Jobs</button>' +
        '<button type="button" class="copybtn" data-mkmore="1">Make more ' + esc(grp ? grp.label : "") + "</button>" +
        '<button type="button" class="copybtn" data-mkback="1">Back to start</button></div></form>';
    }
    h += head + (grp && grp.hint ? '<p class="ednote edsmall mkhint">' + esc(grp.hint) + " · " + esc(grp.ready) + " ready" + (grp.low ? ' <i class="edlowpill">low</i>' : "") + "</p>" : "");
    if (m.group === "anime") h += approvedReferences(ov);
    var num = 1;
    if (m.group) h+=step("model",num++,m.direct?"Direct with Codex":"Female Power",directionHtml(ov,m,mk),mk);
    if (m.group === "movie") {
      h += step("vibe", num++, "Vibe", '<div class="edtiles mkvibes">' + m.vibes.map(function (v) {
        return '<label class="edtile' + (v.key === m.vibe ? " on" : "") + '">' + radio("vibe", v.key, v.key === m.vibe) + "<b>" + esc(v.label) + "</b>" + (v.hint ? "<small>" + esc(v.hint) + "</small>" : "") + "</label>";
      }).join("") + "</div>", mk);
      h += step("look", num++, "Look", m.guided ? movieCards(ov,m,mk) : makerLegend(m) + '<div class="edstyles mklooks">' + m.looks.map(function (l) {
        if (!m.vibe) return '<div class="cs-preview-look">' + lookArt(l.key, false) + '<b>' + esc(l.label) + '</b></div>';
        var art = lookArt(l.key, false);
        return choiceCard("edstyle", "look", l.key, l.label, l.hint, l.key === m.look, l.why, art, mk.why === "look:" + l.key);
      }).join("") + "</div>" + (m.look === MIX_KEY && m.mix.length ? '<p class="ednote edsmall">Mix: the Mac mini takes turns between ' + esc(m.mix.map(function (l) { return l.label; }).join(", ")) + ".</p>" : ""), mk);
      if (m.look === "lyric") h += step("lyricMode", num++, "Song treatment", seg("lyricMode", [["lyrics","Lyrics"],["line","One line"],["none","No text"],["mix","Mix"]], mk.lyricMode || "lyrics") +
        '<p class="ednote edsmall">' + (mk.lyricMode === "mix" ? "Rotates seven treatments. Some open with a film line before the song." : "Music only. Codex fits the layout to the footage.") + '</p>',mk);
      if (m.coupleShown) h += step("couple", num++, "Couple only", '<label class="edcheck"><input type="checkbox" name="couple"' + (m.couple ? " checked" : "") + "><span>Only the film's couple</span></label>" +
        '<p class="ednote edsmall">Scenes with the two of them, that make sense on their own.' + (m.look === MIX_KEY && !m.guided ? " (Flow edits use any moment.)" : "") + "</p>", mk);
      h += step("song", num++, "Song", (m.look ? "" : '<p class="ednote edsmall">Pick a look first: then the songs that fit it.</p>') + '<div class="edsongs">' + m.songs.map(function (s) {
        if (m.look && !s.ok) return '<button type="button" class="edsong off' + (mk.why === "song:" + s.slug ? " said" : "") + '" aria-disabled="true" data-mkwhy="song:' + esc(s.slug) + '"><b>' + esc(s.title) + '</b><span class="edwhy">' + esc(s.why) + "</span></button>";
        if (!m.look) return '<p class="edsong off" aria-disabled="true"><b>' + esc(s.title) + "</b></p>";
        return '<label class="edsong' + (s.slug === m.song ? " on" : "") + '">' + radio("song", s.slug, s.slug === m.song) + "<b>" + esc(s.title) + "</b></label>";
      }).join("") + "</div>", mk);
    }
    if (m.group === "anime") {
      h += step("treatment", num++, "Cut rhythm", '<div class="edstyles cs-anime">' + animeCards(ov).map(function (cut) {
        var bars = animeBeats(m.song,cut).map(function (n) { return '<i class="cs-beat-' + n + '"></i>'; }).join("");
        return choiceCard("edstyle", "treatment", cut.key, cut.label, cut.hint, m.treatment === cut.key, cut.why || "",
          cut.why ? "" : '<span class="cs-bars" aria-hidden="true">' + bars + '</span><small>' + animeSeconds(m.song,cut,ov) + ' s · ' + animeBeats(m.song,cut).length + ' shots</small>',
          mk.why === "treatment:" + cut.key);
      }).join("") + '</div>' + (m.treatmentNote ? '<p class="ednote edwarn edsmall" role="status">' + esc(m.treatmentNote) + "</p>" : "") + '<p class="ednote edsmall cs-anime-info">' + esc(m.sources) + (m.sources === 1 ? " anime source" : " anime sources") + ((m.treatment === "sparks" || m.treatment === "keepsake") ? " · Landscape in a phone video · Timed lyrics" : " · Full screen · " + (m.treatment.indexOf("lyric-")===0 ? "Song lyrics on screen" : "Music only · No captions")) + "</p>", mk);
      h += step("song", num++, "Song", seg("song", m.songs.map(function (s) { return [s.slug,s.title]; }),m.song),mk);
    }
    if (m.group === "stock") {
      /* 11 Dec 2026: first, what the caption goes on */
      h += step("fpsrc", num++, "Caption on", '<div class="edstyles mksrcs">' + m.srcs.map(function (x) {
        return choiceCard("edstyle", "fpsrc", x.key, x.label, x.hint, x.key === m.src, x.why, "", mk.why === "fpsrc:" + x.key);
      }).join("") + "</div>", mk);
    }
    if (m.group === "stock" && !m.hj) {
      if (m.songs.length > 1) h += step("song", num++, "Song", '<div class="edsongs">' + m.songs.map(function (s) {
        return '<label class="edsong' + (s.slug === m.song ? " on" : "") + '">' + radio("song", s.slug, s.slug === m.song) + "<b>" + esc(s.title) + "</b></label>";
      }).join("") + "</div>", mk);
      else h += '<p class="ednote edsmall mkfixed">' + esc(m.title || "Love You") + " · black and white stock · English. Nothing else to choose.</p>";
    }
    if (m.group === "stock" && m.hj) {
      if (m.songs.length > 1) h += step("song", num++, "Song", '<div class="edsongs">' + m.songs.map(function (s) {
        return '<label class="edsong' + (s.slug === m.song ? " on" : "") + '">' + radio("song", s.slug, s.slug === m.song) + "<b>" + esc(s.title) + "</b></label>";
      }).join("") + "</div>", mk);
      else h += '<p class="ednote edsmall mkfixed">' + esc(m.title || "Love You") + " · her own photos and videos · English.</p>";
    }
    if (m.group) {
      /* How many (a stepper, no keyboard), Made by, Language */
      h += step("n", num++, "How many", '<div class="edstep"><button type="button" class="edround" data-mkn="-1" aria-label="One fewer">−</button><output class="ednum" aria-live="off">' + m.n + '</output><button type="button" class="edround" data-mkn="1" aria-label="One more">+</button>' +
        '<span class="edquick">' + (m.guided && m.look===MIX_KEY ? [2, 3, 4, 8] : [3, 5, 10, 20]).map(function (q) { return '<button type="button" data-mkset="' + q + '"' + (q === m.n ? ' class="on"' : "") + ">" + q + "</button>"; }).join("") + "</span></div>" +
        '<input type="hidden" name="n" value="' + m.n + '"><p class="edest" id="edEst"></p>', mk);
      /* 7 Dec 2026 (phone check): the captions come after How many, so the lines follow the number picked */
      if (IDEA_FAM[m.capGroup]) h += step("captions", num++, "Captions", capsHtml(m.capGroup, m.n), mk);
      /* 11 Dec 2026: Herself Journal: photos or videos, which ones, where the caption sits, the font, the colour */
      if (m.hj) {
        h += step("hjkind", num++, "Photos or videos", seg("hjkind", HJ_KIND_DEF.map(function (k) { return [k[0], k[1]]; }), m.hj.kind), mk);
        h += step("hjwhich", num++, "Which ones", hjWhichHtml(m), mk);
        /* 11 Dec 2026 (Luke: "it's buggy and doesnt show up"): Add photos & videos is its own block under Which ones,
           drawn in every mode (Random, One, Rotate, any kind, an empty store, any How many) */
        h += hsSecHtml(m, mk);
        h += step("hjpos", num++, "Caption position", hjPosHtml(ov, m), mk);
        h += step("hjfont", num++, "Font", hjFontHtml(ov, m), mk);
        h += step("hjcolor", num++, "Colour", hjColorHtml(ov, m), mk);
      }
      if (m.group === "movie") h += step("lang", num++, "Language", '<label class="edlang"><span class="vh">Language</span><select name="lang">' + (ov.langs || []).map(function (l) { return '<option value="' + esc(l.key) + '"' + (l.key === m.lang ? " selected" : "") + ">" + esc(l.label) + "</option>"; }).join("") + "</select></label>", mk);
    }
    h += makeStops(ov);
    var msg = state.mkMsg || {};
    h += '<p class="ferr" id="edMakeErr"' + (msg.err ? ">" + esc(msg.err) : " hidden>") + '</p><p class="fok" id="edMakeOk" role="status">' + esc(msg.ok || "") + "</p>";
    /* the Make bar: what will be asked for, and the button names what is still missing */
    var sum = m.missing ? (m.group ? m.summary.replace(/^\d+( · )?/, "") : "") || "" : m.summary;
    h += '<div class="edbar"><p class="edsum">' + esc(sum) + "</p>" +
      '<button class="sendbtn" type="submit"' + ((ov.drive && !ov.drive.ok) || state.mkBusy ? " disabled" : "") + ">" + esc(state.mkBusy ? "Sending…" : m.missing || (m.direct ? "Send to Codex" : "Make " + m.n)) + "</button></div>";
    return h + "</form>";
  }

  /* the sharper ~360x640 previews the Mac mini sends (GET gp-previews) for her photos & videos */
  function gpPrevOf(p) {
    var g = state.gpPrev;
    var u = g && g.map && p.big ? g.map[p.id] : "";
    return typeof u === "string" && /^data:image\/jpeg;base64,/.test(u) ? u : "";
  }
  /* the previews, once per list of sigs; they go straight into the slides (no redraw: a swipe isn't interrupted) */
  function gpPrevLoad(photos) {
    var key = photos.map(function (p) { return p.id + ":" + p.big; }).join(",");
    if (!photos.some(function (p) { return p.big; }) || (state.gpPrev && state.gpPrev.key === key) || state.gpPrevAsk === key) return;
    state.gpPrevAsk = key;
    once("gp-previews").then(function (res) {
      state.gpPrevAsk = "";
      var map = res && res.s === 200 && res.j && res.j.previews && typeof res.j.previews === "object" ? res.j.previews : {};
      state.gpPrev = { key: key, map: map };
      var slides = document.querySelectorAll ? document.querySelectorAll("#edMake .mkpvslide[data-id]") : [];
      for (var i = 0; i < slides.length; i++) {
        var p = photos.filter(function (x) { return x.id === slides[i].getAttribute("data-id"); })[0], im = slides[i].querySelector("img"), u = p ? gpPrevOf(p) : "";
        if (u && im) im.src = u;
      }
      /* 11 Dec 2026: Herself Journal's preview takes its sharper picture too */
      var hi = document.querySelector ? document.querySelector("#edMake [data-hjimg]") : null, hp = hi && photos.filter(function (x) { return x.id === hi.getAttribute("data-hjimg"); })[0], hu = hp ? gpPrevOf(hp) : "";
      if (hu) hi.src = hu;
    }, function () { state.gpPrevAsk = ""; });
  }
  /* ---------- Herself Journal (11 Dec 2026) ----------
     Luke: "for the herself journal accounts they will use the female power english now … also added the same options to
     choose the photos or videos or have it random … i want the option to lower or raise the captions on the photo, that
     its not auto but we use the same font as in the female power right now, or we use the font in some of the other
     videos and photos right now, options to change fonts are there or we have the option to go with a suggested style
     based on the image". The Mac mini lists her photos and videos (overview worker.hjMedia: [{id, label, kind, thumb,
     sig, big}]). Make: Photos | Videos | Random; Random | One | Rotate between (a filmstrip of that kind); a slider for
     the caption's height over a 9:16 preview (the TikTok top bar shown faintly); the font (each name in its own look);
     the colour. The preview's fonts are only close: the Mac renders with the real ones. The server checks it all again
     (netlify/lib/edits.mjs hjFieldsOf). */
  var HJ_KIND_DEF = [["photo", "Photos"], ["video", "Videos"], ["any", "Random"]];
  var HJ_PICK_DEF = [["random", "Random"], ["one", "Choose one"], ["rotate", "Rotate between"]];  /* 11 Dec 2026: "One" -> "Choose one" (plainer) */
  var HJ_FONT_DEF = [
    { key: "suggest", label: "Suggested", hint: "Use the photo and past Herself Journal posts" },
    { key: "fp", label: "Female power", hint: "today's Female power (English) look: SF Pro, white, soft shadow" },
    { key: "edits", label: "Instagram Edits serif", hint: "a condensed serif" },
    { key: "classic", label: "TikTok Classic", hint: "TikTok's own caption font" },
    { key: "outline", label: "Bold outline", hint: "bold white letters, dark outline" },
    { key: "boldserif", label: "Heavy serif", hint: "a heavy serif, cream with a dark outline" },
    { key: "typewriter", label: "Typewriter", hint: "typewriter letters, yellow" },
    { key: "band", label: "Black band", hint: "white letters on a black band above the picture" }];
  var HJ_COLOR_DEF = [{ key: "auto", label: "Auto" }, { key: "yellow", label: "Yellow" }, { key: "orange", label: "Orange" }, { key: "white", label: "White" }, { key: "black", label: "Black" }, { key: "cream", label: "Cream" }];
  var HJ_SAMPLE_LINE = "The right one won't make you guess where you stand.";
  var HJ_ROTATE_MAX = 12;
  function hjFonts(ov) { return ov && Array.isArray(ov.hjFonts) && ov.hjFonts.length ? ov.hjFonts : HJ_FONT_DEF; }
  function hjColors(ov) { return ov && Array.isArray(ov.hjColors) && ov.hjColors.length ? ov.hjColors : HJ_COLOR_DEF; }
  function hjYOf(ov) { var y = (ov && ov.hjY) || {}; return { min: Number(y.min) || 4, max: Number(y.max) || 85, def: Number(y.def) || 12 }; }
  /* her photos and videos as the overview has them (a thumb only if it's a picture data URL) */
  function hjMediaOf(ov) {
    var list = (ov && ov.worker && Array.isArray(ov.worker.hjMedia)) ? ov.worker.hjMedia : [];
    return list.filter(function (p) { return p && typeof p.id === "string" && /^hj-[a-z0-9][a-z0-9-]{0,40}$/.test(p.id) && (p.kind === "photo" || p.kind === "video"); }).map(function (p) {
      return { id: p.id, label: String(p.label || p.id.slice(3)), kind: p.kind, thumb: typeof p.thumb === "string" && /^data:image\/(jpeg|svg\+xml)[;,]/.test(p.thumb) ? p.thumb : "",
        sig: typeof p.sig === "string" && /^[a-f0-9]{8,40}$/.test(p.sig) ? p.sig : "", big: typeof p.big === "string" && /^[a-f0-9]{8,40}$/.test(p.big) ? p.big : "" };
    });
  }
  function hjKindWord(kind, n) { return kind === "photo" ? (n === 1 ? "photo" : "photos") : kind === "video" ? (n === 1 ? "video" : "videos") : n === 1 ? "photo or video" : "photos and videos"; }
  /* everything the Herself Journal steps show, from the overview and the picks */
  function hjModel(ov, mk) {
    var all = hjMediaOf(ov), yr = hjYOf(ov);
    var kind = /^(photo|video|any)$/.test(mk.hjKind || "") ? mk.hjKind : "any";
    var items = all.filter(function (p) { return kind === "any" || p.kind === kind; }), ids = items.map(function (p) { return p.id; });
    var pick = /^(random|one|rotate)$/.test(mk.hjPick || "") ? mk.hjPick : "random";
    if (!items.length) pick = "random";
    else if (pick === "rotate" && items.length < 2) pick = "one";
    var one = ids.indexOf(mk.hjOne) >= 0 ? mk.hjOne : ids[0] || "";
    var set = (Array.isArray(mk.hjSet) ? mk.hjSet : []).filter(function (id, i, a) { return ids.indexOf(id) >= 0 && a.indexOf(id) === i; });
    var view = pick === "one" ? one : ids.indexOf(mk.hjView) >= 0 ? mk.hjView : pick === "rotate" && set.length ? set[0] : ids[0] || "";
    var y = parseInt(mk.hjY, 10); y = isNaN(y) ? yr.def : Math.max(yr.min, Math.min(yr.max, y));
    var font = keyIn(hjFonts(ov), mk.hjFont) ? mk.hjFont : "suggest", color = keyIn(hjColors(ov), mk.hjColor) ? mk.hjColor : "auto";
    var media = { kind: kind, pick: pick, ids: pick === "one" ? (one ? [one] : []) : pick === "rotate" ? set.slice() : [] };
    var missing = pick === "one" && !one ? "Pick a " + hjKindWord(kind, 1) : pick === "rotate" && set.length < 2 ? "Tick 2 or more" : pick === "rotate" && set.length > HJ_ROTATE_MAX ? "Tick " + HJ_ROTATE_MAX + " at most" : "";
    var cur = items.filter(function (p) { return p.id === view; })[0] || null;
    var word = pick === "one" ? (cur ? cur.label : "") : pick === "rotate" ? "Rotating " + set.length + " " + hjKindWord(kind, 2) : "Random " + hjKindWord(kind, 2);
    return { all: all, items: items, kind: kind, pick: pick, one: one, set: set, view: view, cur: cur, y: y, yr: yr, font: font, color: color, media: media, missing: missing, word: word };
  }
  /* a Herself Journal pick: hjkind, hjpick, hjone, hjset (tick or untick), hjview (‹ ›), hjy, hjfont, hjcolor */
  function hjPick(ov, mk, name, value) {
    var h = hjModel(ov, mk);
    if (name === "hjkind") mk.hjKind = value;
    else if (name === "hjpick") {
      mk.hjPick = value;
      /* Rotate starts with the picture on screen ticked; One takes the picture on screen */
      if (value === "rotate" && !h.set.length && h.view) mk.hjSet = [h.view];
      if (value === "one" && h.view) mk.hjOne = h.view;
    }
    else if (name === "hjone") { mk.hjOne = value; mk.hjView = value; }
    else if (name === "hjset") {
      var set = h.set.slice(), at = set.indexOf(value);
      if (at >= 0) set.splice(at, 1); else set.push(value);
      mk.hjSet = set; mk.hjView = value;
    }
    else if (name === "hjview") { mk.hjView = value; if (h.pick === "one") mk.hjOne = value; }
    else if (name === "hjy") { var y = parseInt(value, 10); if (!isNaN(y)) mk.hjY = Math.max(h.yr.min, Math.min(h.yr.max, y)); }
    else if (name === "hjfont") mk.hjFont = value;
    else if (name === "hjcolor") mk.hjColor = value;
    return mk;
  }
  /* ‹ › on the preview: the next picture of that kind (in One it becomes the one) */
  function hjStep(dir) {
    var ov = state.overview, mk = state.mk || (state.mk = {});
    if (!ov) return;
    var h = hjModel(ov, mk), ids = h.items.map(function (p) { return p.id; }), i = ids.indexOf(h.view) + dir;
    if (i < 0 || i >= ids.length) return;
    hjPick(ov, mk, "hjview", ids[i]); tap(); state.mkMsg = null;
    redrawMake(h.items[i].label + ", " + (i + 1) + " of " + ids.length);
  }
  /* the web fonts the preview uses, asked for only when the Herself Journal screen is drawn (one link each, so one
     that isn't there never stops the others); SF Pro and American Typewriter are on Apple devices already */
  function gpSerif() {
    if (state.gpSerif || typeof document.createElement !== "function" || !document.head) return;
    state.gpSerif = true;
    var l = document.createElement("link");
    l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Instrument+Serif&display=swap";
    document.head.appendChild(l);
  }
  function hjFontsLoad() {
    if (state.hjFontsAsked || typeof document.createElement !== "function" || !document.head) return;
    state.hjFontsAsked = true;
    gpSerif();
    ["family=Playfair+Display:wght@900", "family=TikTok+Sans:wght@500..800"].forEach(function (q) {
      var l = document.createElement("link");
      l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?" + q + "&display=swap";
      document.head.appendChild(l);
    });
  }
  function hjImg(p) { return p ? gpPrevOf(p) || p.thumb : ""; }
  function hjWhichHtml(m) { return hjWhichBody(m); }
  /* ---- 11 Dec 2026 (Luke: "give me an option to add our own photos to her photos & videos section in the make section
     because lilian has 10 videos and 20 photos she wants to add"): "Add photos & videos", Luke's or Lilian's login.
     Many files at once, one after the other, in 3 MB pieces (netlify/lib/hjstore.mjs); each file says how far it is,
     one that fails never stops the rest. They wait in HQ until the Mac mini's next poll puts them in the Store folder
     (a HEIC photo as a JPG); then they show here. "Remove from the store" moves the one on screen to the Store's Removed
     folder on the Mac (never deleted). ---- */
  var HS_MAX = 600 * 1024 * 1024, HS_EXT = /\.(jpe?g|png|webp|heic|heif|mp4|mov|m4v)$/i;
  /* 11 Dec 2026 (hs-fixes; Luke: "it takes time for the option to drop in"): the page often doesn't know who is logged in
     yet (HQ.me only arrived after a fresh login, People, or the 2-minute session check), so the button waited for it.
     Now it shows at once unless the login is KNOWN to be someone else; the server still refuses anyone but Luke or
     Lilian (403, said on the file's row). The sample shows it too; it saves nothing there. */
  function hsMay() { var m = me(); if (!m || sample()) return true; return m.owner === true || /^lilian\b/i.test(String(m.name || "").trim()); }
  function hsState() { return state.hs || (state.hs = { rows: [], busy: false, list: null, asked: false, rmArm: "", msg: "" }); }
  function hsLoad() {
    var hs = hsState();
    if (sample()) { hs.list = { items: [], removing: [] }; return; }
    get("hjstore").then(function (r) { if (r && r.s === 200 && r.j) { hs.list = r.j; hsPaint(); } }, function () {});
  }
  function hsBoxHtml() {
    var hs = hsState(), out = "";
    if (hs.rows.length) {
      out += '<ul class="hsrows">' + hs.rows.map(function (r) {
        var word = r.state === "done" ? "✓ Added: on its way to the Mac mini" : r.state === "failed" ? "Didn't upload: " + r.err : r.state === "sending" ? "Uploading… " + (r.pc || 0) + "%" : "Waiting";
        return '<li class="hsrow hs-' + esc(r.state) + '"><b>' + esc(r.name) + '</b> <span class="dmeta">' + esc(mb(r.size)) + "</span>" +
          (r.state === "sending" ? '<progress max="100" value="' + (r.pc || 0) + '"></progress>' : "") + '<span class="hsword">' + esc(word) + "</span></li>";
      }).join("") + "</ul>";
      var bad = hs.rows.filter(function (r) { return r.state === "failed"; });
      if (!hs.busy && bad.length) out += '<p class="ednote edbad" role="alert">' + esc(bad.length + (bad.length === 1 ? " file" : " files") + " didn't upload: " + bad.map(function (r) { return r.name; }).join(", ") + ". Pick " + (bad.length === 1 ? "it" : "them") + " again to try once more.") + "</p>";
    }
    var l = hs.list, wait = l ? (l.items || []).filter(function (x) { return x.state === "ready"; }) : [], failed = l ? (l.items || []).filter(function (x) { return x.state === "failed"; }) : [];
    if (wait.length) out += '<p class="ednote edsmall" role="status">' + esc(wait.length + (wait.length === 1 ? " file is" : " files are") + " waiting for the Mac mini: they show here a minute or two after it takes them.") + "</p>";
    if (failed.length) out += '<p class="ednote edbad">' + esc("The Mac mini couldn't add " + failed.map(function (x) { return x.name + (x.error ? " (" + x.error + ")" : ""); }).join(", ") + ".") + "</p>";
    if (hs.msg) out += '<p class="ednote edsmall" role="status">' + esc(hs.msg) + "</p>";
    return out;
  }
  function hsPaint() { var box = typeof document.getElementById === "function" ? document.getElementById("hsBox") : null; if (box) box.innerHTML = hsBoxHtml(); else redrawMake(); }
  /* the file input lives once on the page, outside Make: Make is drawn again on every tap and every refresh, and an
     input drawn inside it was replaced while the picker was open (the files picked then went nowhere) */
  var HS_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,.heic,.heif,.mov,.m4v";
  function hsInput() {
    var hs = hsState(), el = hs.input;
    if (!el && typeof document.getElementById === "function") el = document.getElementById("hsFiles");
    if (!el && typeof document.createElement === "function" && document.body && document.body.appendChild) {
      el = document.createElement("input");
      el.type = "file"; el.multiple = true; el.id = "hsFiles"; el.accept = HS_ACCEPT;
      if (el.setAttribute) { el.setAttribute("data-hsfiles", "1"); el.setAttribute("tabindex", "-1"); el.setAttribute("aria-hidden", "true"); }
      if (el.style) el.style.cssText = "position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0.01;overflow:hidden;z-index:-1";
      document.body.appendChild(el);
    }
    if (el) { hs.input = el; el.disabled = !!hs.busy; }
    return el;
  }
  function hsSecHtml(m, mk) { return hsMay() ? step("hsadd", 0, "Add to her store", hsHtml(m), mk) : ""; }
  function hsHtml(m) {
    if (!hsMay()) return "";
    var hs = hsState(), h = m && m.hj, cur = h && h.cur, removing = hs.list && hs.list.removing ? hs.list.removing : [];
    if (!hs.asked) { hs.asked = true; hsLoad(); askMe(); }
    hsInput();
    /* a real button that opens the picker on the first tap (a label pointing at an input outside Make) */
    var out = '<div class="hsadd"><button type="button" class="copybtn edwide hsbtn' + (hs.busy ? " dis" : "") + '" data-hspick="1"' + (hs.busy ? ' aria-disabled="true"' : "") + ">" + (hs.busy ? "Uploading…" : "Add photos &amp; videos") + "</button>" +
      '<p class="dmeta edsmall hsnote">Photos (JPG, PNG, HEIC) and videos (MP4, MOV, up to 600 MB each), as many as you like at once. The Mac mini adds them to her store.</p>' +
      '<div id="hsBox" aria-live="polite">' + hsBoxHtml() + "</div>";
    if (cur && h.pick !== "random") {
      if (removing.indexOf(cur.id) >= 0) out += '<p class="dmeta edsmall">' + esc(cur.label) + " is being moved out of the store.</p>";
      else if (hs.rmArm === cur.id) out += '<p class="edq">Remove ' + esc(cur.label) + ' from her store? The Mac mini moves it to the Removed folder; nothing is deleted.</p><div class="edacts"><button type="button" class="edok" data-hsrm="' + esc(cur.id) + '">Yes, remove it</button><button type="button" class="copybtn" data-hsrmno="1">Keep it</button></div>';
      else out += '<button type="button" class="fm-text" data-hsrmarm="' + esc(cur.id) + '">Remove ' + esc(cur.label) + " from the store</button>";
    }
    return out + "</div>";
  }
  function hsSendOne(r, file) {
    return post("hjstore/begin", { name: file.name, size: file.size }).then(function (res) {
      if (!(res && res.s === 200 && res.j && res.j.ok)) throw new Error((res && res.j && res.j.error) || "couldn't start");
      var id = res.j.id, size = res.j.chunk, n = res.j.chunks, i = 0;
      var next = function () {
        if (i >= n) return Promise.resolve();
        var k = i, blob = file.slice(k * size, Math.min(file.size, (k + 1) * size));
        return readBuf(blob).then(function (buf) {
          return sha256(buf).then(function (h) {
            return fetch(api("hjstore/chunk?id=" + encodeURIComponent(id) + "&i=" + k), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream", "x-chunk-sha256": h }, body: buf });
          });
        }).then(function (resp) {
          if (!resp.ok) return resp.json().then(function (j) { throw new Error((j && j.error) || "a piece didn't arrive"); }, function () { throw new Error("a piece didn't arrive"); });
          i = k + 1; r.pc = Math.round(i / n * 100); hsPaint();
          return next();
        });
      };
      return next().then(function () { return post("hjstore/finish", { id: id }); }).then(function (f) {
        if (!(f && f.s === 200 && f.j && f.j.ok)) throw new Error((f && f.j && f.j.error) || "couldn't finish");
      });
    });
  }
  function hsSend(files) {
    var hs = hsState();
    if (hs.busy || !files || !files.length) return Promise.resolve(false);
    hs.msg = "";
    if (sample()) { hs.msg = "Sample: nothing is saved."; hsPaint(); return Promise.resolve(false); }
    var list = Array.prototype.slice.call(files);
    hs.rows = list.map(function (f) {
      var bad = !HS_EXT.test(f.name || "") ? "not a photo or video the store takes (JPG, PNG, HEIC, WEBP, MP4 or MOV)" : f.size > HS_MAX ? "too big: up to 600 MB" : !f.size ? "the file is empty" : "";
      return { name: f.name || "file", size: f.size || 0, state: bad ? "failed" : "waiting", err: bad, pc: 0 };
    });
    hs.busy = true; redrawMake();
    var i = 0;
    var step = function () {
      while (i < list.length && hs.rows[i].state === "failed") i++;
      if (i >= list.length) return Promise.resolve();
      var r = hs.rows[i], f = list[i]; i++;
      r.state = "sending"; hsPaint();
      return hsSendOne(r, f).then(function () { r.state = "done"; }, function (e) { r.state = "failed"; r.err = (e && e.message) || "try again"; }).then(function () { hsPaint(); return step(); });
    };
    return step().then(function () {
      hs.busy = false;
      var ok = hs.rows.filter(function (r) { return r.state === "done"; }).length;
      hs.msg = ok ? "✓ " + ok + (ok === 1 ? " file" : " files") + " added. The Mac mini puts them in her store at its next check (about a minute)." : "";
      hsLoad(); redrawMake();
      return true;
    });
  }
  function hjWhichBody(m) {
    var h = m.hj, kw = hjKindWord(h.kind, 2);
    if (!h.all.length) return '<p class="ednote edsmall hjnone" role="status">The Mac mini hasn\'t listed her photos yet. Random still works: the Mac mini picks from what it has.</p>';
    if (!h.items.length) return '<p class="ednote edsmall hjnone" role="status">The Mac mini hasn\'t listed any of her ' + esc(kw) + " yet. Random still works: the Mac mini picks from what it has.</p>";
    var picks = HJ_PICK_DEF.filter(function (p) { return p[0] !== "rotate" || h.items.length > 1; });
    var out = '<div class="mkpmode">' + seg("hjpick", picks, h.pick) + "</div>";
    if (h.pick === "random") return out + '<p class="ednote edsmall mkpsay" role="status">The Mac mini picks one of her ' + esc(kw) + " (" + h.items.length + ") at random each time, never one it used lately.</p>";
    var rot = h.pick === "rotate";
    out += '<div class="mkstrip hjstrip' + (rot ? " mkrot" : "") + '">' + h.items.map(function (p) {
      var on = rot ? h.set.indexOf(p.id) >= 0 : p.id === h.one, src = p.thumb || hjImg(p);
      var input = rot ? '<input class="vh" type="checkbox" name="hjset" value="' + esc(p.id) + '"' + (on ? " checked" : "") + ">" : radio("hjone", p.id, on);
      return '<label class="mkthumb' + (on ? " on" : "") + (p.id === h.view ? " view" : "") + '">' + input +
        '<span class="mkpimg">' + (src ? '<img src="' + esc(src) + '" alt="" width="54" height="96" loading="lazy" decoding="async">' : '<span class="mkpnone" aria-hidden="true">?</span>') +
        (p.kind === "video" ? '<span class="hjplay" aria-hidden="true">▶</span>' : "") + "</span>" +
        "<b>" + esc(p.label) + (p.kind === "video" ? '<span class="vh"> (video)</span>' : "") + "</b></label>";
    }).join("") + "</div>";
    var picked = h.items.filter(function (p) { return h.set.indexOf(p.id) >= 0; });
    var say = !rot ? "Tap one to choose it. Every edit in this batch uses this " + hjKindWord(h.cur ? h.cur.kind : h.kind, 1) + "." :
      picked.length < 2 ? "Tick two or more: the Mac mini takes turns through them." :
      picked.length > HJ_ROTATE_MAX ? "Tick " + HJ_ROTATE_MAX + " at most." :
      "The Mac mini takes turns through these " + picked.length + ", never the same one twice in a row.";
    return out + '<p class="ednote edsmall mkpsay" role="status">' + esc(say) + "</p>";
  }
  /* Enter or Space on the button opens the picker (a tap opens it through the label) */
  /* 11 Dec 2026 (Luke: "when lilians presses add photos and videos it doesnt work nothing happens"): the button opens
     the picker itself, inside the tap, before any other handler (capture) can redraw Make under it. A label pointing at
     an input elsewhere is not enough on iPhone Safari. */
  function hsOpen(ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest("[data-hspick]") : null;
    if (!t) return;
    ev.preventDefault(); ev.stopPropagation();
    var el = hsInput();
    if (!el || el.disabled || hsState().busy) return;
    el.click();
  }
  document.addEventListener("click", hsOpen, true);
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t && t.hasAttribute && t.hasAttribute("data-hsfiles")) { var fl = t.files; hsSend(fl); try { t.value = ""; } catch (e) {} }
  });
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest && ev.target.closest("[data-hsrmarm],[data-hsrmno],[data-hsrm]");
    if (!t) return;
    var hs = hsState();
    if (t.hasAttribute("data-hsrmarm")) { hs.rmArm = t.getAttribute("data-hsrmarm"); redrawMake(); return; }
    if (t.hasAttribute("data-hsrmno")) { hs.rmArm = ""; redrawMake(); return; }
    var id = t.getAttribute("data-hsrm");
    if (sample()) { hs.rmArm = ""; hs.msg = "Sample: nothing is saved."; redrawMake(); return; }
    post("hjstore/remove", { media: id }).then(function (r) {
      hs.rmArm = "";
      hs.msg = r && r.s === 200 && r.j && r.j.ok ? "✓ The Mac mini moves it out of her store at its next check." : (r && r.j && r.j.error) || "Couldn't remove it. Try again.";
      hsLoad(); redrawMake();
    });
  });
  /* the slider and the live 9:16 preview: the picture on screen with a sample caption at that height, in that font and colour */
  function hjPosHtml(ov, m) {
    var h = m.hj, line = (m.captions || []).filter(Boolean)[0] || HJ_SAMPLE_LINE, src = hjImg(h.cur), n = h.items.length, i = h.items.indexOf(h.cur);
    hjFontsLoad(); gpPrevLoad(h.all);
    var out = '<div class="hjy"><span aria-hidden="true">Higher</span><label class="vh" for="hjyin">Caption position</label>' +
      '<input id="hjyin" type="range" name="hjy" min="' + h.yr.min + '" max="' + h.yr.max + '" step="1" value="' + h.y + '" aria-valuetext="' + h.y + '% from the top">' +
      '<span aria-hidden="true">Lower</span></div>';
    out += '<div class="hjpv hjf-' + esc(h.font) + " hjc-" + esc(h.color) + '" data-hjpv="1">' +
      (src ? '<img data-hjimg="' + esc(h.cur.id) + '" src="' + esc(src) + '" alt="" decoding="async">' : '<span class="mkpvnone">' + (h.all.length ? "No picture yet" : "Her photo goes here") + "</span>") +
      '<span class="hjbar" aria-hidden="true"></span>' +
      '<p class="hjline" data-hjline="1" aria-hidden="true" style="top:' + h.y + '%"><span>' + esc(line) + "</span></p>" +
      /* 15 Dec 2026 (Luke: the play and preview "buttons" on the photo don't work): they were labels that looked like
         buttons. HQ has only a video's first frame, so the play mark is gone. Preview is a real button now (Luke: "preview should
         bring up the instagram overlay and tiktok overlay that we did previously"): it opens Full screen (reelOpenItems)
         on this picture with the caption where the slider put it. */
      (src ? '<button type="button" class="hjtag" data-hjfull="1" aria-label="Preview full screen with the TikTok or Instagram buttons over it">' +
        '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        (h.cur && h.cur.kind === "video" ? "Preview · first frame" : "Preview") + "</button>" : "");
    if (n > 1) out += '<button type="button" class="mkpvarrow mkprev" data-hjv="-1" aria-label="Previous picture"' + (i <= 0 ? ' aria-disabled="true"' : "") + '><span aria-hidden="true">‹</span></button>' +
      '<button type="button" class="mkpvarrow mknext" data-hjv="1" aria-label="Next picture"' + (i >= n - 1 ? ' aria-disabled="true"' : "") + '><span aria-hidden="true">›</span></button>';
    out += "</div>";
    if (h.cur) out += '<p class="mkpvcap"><b>' + esc(h.cur.label) + "</b>" + (n > 1 ? '<span class="mkpvpos">' + (i + 1) + " of " + n + "</span>" : "") + "</p>";
    return out + '<p class="ednote edsmall" data-hjysay="1">Top of the caption: ' + h.y + "% down. TikTok's search bar covers the shaded strip at the top.</p>";
  }
  /* what Full screen shows for the picture on screen: a still (no video in HQ) with the caption at that height, in that
     font and colour; the app's own caption line under it reads the same words */
  function hjReelItem(ov, mk) {
    var m = makeModel(ov, mk), h = m.hj, src = h && hjImg(h.cur);
    if (!src) return null;
    var line = (m.captions || []).filter(Boolean)[0] || HJ_SAMPLE_LINE;
    return { id: "make-" + h.cur.id, where: "make", url: "", group: "stock", caption: line, line: h.cur.label + (h.cur.kind === "video" ? " · first frame" : ""),
      still: { src: src, line: line, y: h.y, font: h.font, color: h.color } };
  }
  function hjFull(from) {
    var it = state.overview ? hjReelItem(state.overview, state.mk || {}) : null;
    if (it) { tap(); reelOpenItems([it], 0, from); }
  }
  function reelStillHtml(st) {
    return '<div class="hjpv hjstill hjf-' + esc(st.font) + " hjc-" + esc(st.color) + '"><img src="' + esc(st.src) + '" alt="">' +
      '<p class="hjline" style="top:' + st.y + '%"><span>' + esc(st.line) + "</span></p></div>";
  }
  /* a still has no video: this stands in for one, so the rest of Full screen needs no second path */
  function reelStillV() {
    return { still: true, paused: false, muted: true, duration: 0, currentTime: 0, parentNode: null, play: function () {}, pause: function () {}, load: function () {},
      addEventListener: function () {}, removeEventListener: function () {}, getAttribute: function () { return null; }, removeAttribute: function () {} };
  }
  function hjFontHtml(ov, m) {
    return '<div class="hjfonts">' + hjFonts(ov).map(function (f) {
      var on = f.key === m.hj.font;
      return '<label class="edchip hjfont hjf-' + esc(f.key) + (on ? " on" : "") + '">' + radio("hjfont", f.key, on) + '<b class="hjfname">' + esc(f.label) + "</b>" + (f.key === "suggest" && f.hint ? "<small>" + esc(f.hint) + "</small>" : "") + "</label>";
    }).join("") + "</div>";
  }
  function hjColorHtml(ov, m) {
    var said = m.hj.color === "auto" ? (m.hj.font === "suggest" ? "Auto colour follows the suggested font." : "Auto: the font's own colour.") : "";
    return '<div class="hjcolors">' + hjColors(ov).map(function (c) {
      var on = c.key === m.hj.color;
      return '<label class="edchip hjcolor' + (on ? " on" : "") + '">' + radio("hjcolor", c.key, on) + '<span class="hjsw hjsw-' + esc(c.key) + '" aria-hidden="true"></span><b>' + esc(c.label) + "</b></label>";
    }).join("") + "</div>" + (said ? '<p class="ednote edsmall">' + esc(said) + "</p>" : "");
  }
  /* the slider moving: only the preview's caption and the words under it follow (Make is drawn again when it's let go) */
  function hjSlide(v) {
    var y = parseInt(v, 10);
    if (isNaN(y)) return;
    var ln = document.querySelector && document.querySelector("#edMake [data-hjline]"), say = document.querySelector && document.querySelector("#edMake [data-hjysay]");
    if (ln && ln.style) ln.style.top = y + "%";
    if (say) say.textContent = "Top of the caption: " + y + "% down. TikTok's search bar covers the shaded strip at the top.";
  }
  /* Show current blockers here on the chooser and each group's own screen. */
  function makeStops(ov) {
    var w = ov.worker, stop = "", h = "";
    if (ov.drive && !ov.drive.ok) stop = ov.drive.why;
    else if (ov.mode && ov.mode!=="mac") stop="Make needs the Mac mini.";
    if (stop) h += '<p class="ednote edwarn" role="status">' + esc(stop) + "</p>";

    if (ov.mode === "mac") h += macLight(ov);
    if (w && w.diskGiB != null) h += '<p class="ednote' + (w.diskGiB < w.reserveGiB + 15 ? " edwarn" : "") + '">' + esc(w.diskGiB) + " GiB free · " + esc(w.reserveGiB) + " GiB reserved for the Mac" + (w.diskGiB < w.reserveGiB + 15 ? " · Check storage before a new batch" : "") + "</p>";
    return h;
  }
  /* 7 Dec 2026 (Make chooser): which Make screen is up. The group open lives in state.mk only (this visit), so the next
     visit starts on the chooser; a group that can't be made any more falls back to the chooser. */
  function mkScreen() {
    var mk = state.mk || {}, ov = state.overview;
    if (!mk.group || !ov || ov.error || !makeModel(ov, mk).group) return "chooser";
    return state.mkDone ? "done" : "group";
  }
  /* the phone's back gesture closes a group's screen: opening one adds a history entry (same address) */
  function mkPush() {
    try { if (typeof history !== "undefined" && history.pushState && !(history.state && history.state.hqMake)) history.pushState({ hqMake: 1 }, "", location.href); } catch (e) {}
  }
  function mkOpen(key) {
    var ov = state.overview, mk = state.mk || (state.mk = {});
    if (!ov) return;
    choose(ov, mk, "group", key);
    if (!makeModel(ov, mk).group) { mk.group = ""; return; }
    state.mkDone = null; state.mkMsg = null; state.capEdit = null;
    mkPush(); redrawMake(); mkTop(".mkh");
  }
  /* back to the chooser (the picks inside the group are kept for this visit) */
  function mkClose() {
    var mk = state.mk || (state.mk = {}), was = mk.group;
    mk.group = ""; mk.why = ""; state.mkDone = null; state.mkMsg = null; state.capEdit = null;
    redrawMake(); mkTop(was ? '[data-mkgo="' + was + '"]' : "");
  }
  function mkTop(sel) {
    var f = sel && document.querySelector("#edMake " + sel);
    if (f && f.scrollIntoView) f.scrollIntoView({ block: "nearest" });
    if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }
  function mkBack() {
    if (typeof history !== "undefined" && history.state && history.state.hqMake) { try { history.back(); return; } catch (e) {} }
    mkClose();
  }
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("popstate", function (ev) {
    if (state.sub === "make" && mkScreen() !== "chooser" && !(ev.state && ev.state.hqMake)) mkClose();
  });

  /* ---------- Captions (7 Dec 2026; Bad girl and Girl Power (BR); netlify/lib/ideas.mjs) ----------
     Luke: "Girl Power BR has suggested captions but we can also add a custom caption, or rotate through captions we don't
     like". One line per edit, filled from the Mac mini's ideas. Each line: Next (a fresh idea; the skipped one is saved as
     "don't like" and never comes back), Edit (your own words), Remove (the Mac writes that one). "+ Add my own" adds a
     line; "More ideas" asks the Mac mini for a new batch (it answers in a minute or so). An empty slot: the Mac writes
     that edit's line itself, as before. */
  function ideasOf(fam) { state.ideas = state.ideas || {}; return state.ideas[fam] || (state.ideas[fam] = { request: null, dislikes: [], loaded: false, busy: false, msg: "" }); }
  var low2 = function (x) { return String(x || "").replace(/\s+/g, " ").trim().toLowerCase(); };
  /* the ideas not used, not skipped, not already on a line */
  function ideaPool(fam, caps) {
    var I = ideasOf(fam), lines = I.request && Array.isArray(I.request.lines) ? I.request.lines : [];
    var no = I.dislikes.map(low2).concat(caps.map(function (c) { return low2(c.text); }));
    return lines.filter(function (l) { return no.indexOf(low2(l)) < 0; });
  }
  /* empty slots (up to n) take the next ideas; extra lines past n stay kept but aren't sent */
  function fillCaps(group, n) {
    var fam = IDEA_FAM[group]; if (!fam) return;
    var caps = capsOf(group), pool = ideaPool(fam, caps);
    while (caps.length < n && pool.length) caps.push({ text: pool.shift(), own: false });
  }
  function capsHtml(group, n) {
    var fam = IDEA_FAM[group], I = ideasOf(fam);
    if (!I.loaded) loadIdeas(fam, n);
    fillCaps(group, n);
    var caps = capsOf(group), ed = state.capEdit && state.capEdit.fam === fam ? state.capEdit.i : -1;
    var h = '<p class="ednote edsmall">One line per edit. <b>Next</b> swaps a line you don\'t like (it won\'t come back). An empty line: the Mac mini writes it.</p><ol class="mkcaps">';
    for (var i = 0; i < Math.min(n, Math.max(caps.length, ed + 1)); i++) {
      var c = caps[i];
      if (i === ed) {
        h += '<li class="mkcap mkcapedit"><label class="vh" for="mkcapin">Line for edit ' + (i + 1) + '</label><textarea id="mkcapin" data-capin="' + i + '" maxlength="' + capMax(fam) + '" rows="2" placeholder="Type the line">' + esc(c ? c.text : "") + "</textarea>" +
          '<div class="edacts"><button type="button" class="edok" data-capok="' + i + '">Use this line</button><button type="button" class="fm-text" data-capcancel="1">Cancel</button></div></li>';
      } else if (c && c.text) {
        h += '<li class="mkcap"><p class="mkcapt"><span class="mkcapn">' + (i + 1) + "</span>" + esc(c.text) + (c.own ? ' <small class="mkown">yours</small>' : "") + "</p>" +
          '<div class="mkcapacts"><button type="button" class="copybtn" data-capnext="' + i + '">Next</button><button type="button" class="copybtn" data-capedit="' + i + '">Edit</button><button type="button" class="fm-text" data-capdel="' + i + '" aria-label="Remove line ' + (i + 1) + '">Remove</button></div></li>';
      }
    }
    h += "</ol>";
    var filled = caps.slice(0, n).filter(function (c) { return c && c.text; }).length, rest = n - filled;
    if (rest > 0) h += '<p class="mkcaprest">' + (filled ? (rest === 1 ? "1 more edit" : rest + " more edits") : rest === 1 ? "The edit" : "All " + rest + " edits") + ": the Mac mini writes " + (rest === 1 ? "its line" : "their lines") + ".</p>";
    var waiting = I.request && I.request.state === "waiting";
    /* 8 Dec 2026 (Luke: "the caption samples weren't showing up"): a request still being written is followed again
       whenever Make is drawn (it used to be followed once: leaving Make or the phone sleeping stopped it for good, so the
       Mac's answer never showed and "Writing ideas…" stayed). One older than IDEAS_STALE_MS no longer blocks More ideas. */
    if (waiting && !I.follow) followIdeas(fam);
    if (waiting && Number(I.request.at) && Date.now() - Number(I.request.at) > IDEAS_STALE_MS) waiting = false;
    h += '<div class="edacts mkcapbtns"><button type="button" class="copybtn" data-capadd="1">+ Add my own</button><button type="button" class="copybtn" data-capmore="1"' + (waiting || I.busy ? " disabled" : "") + ">" + (waiting ? "Writing ideas…" : "More ideas") + "</button></div>";
    var say = I.msg || (waiting ? "The Mac mini is writing new ideas. They fill the empty lines when they land." : I.request && I.request.state === "failed" ? "The Mac mini couldn't write ideas just now" + (I.request.error ? " (" + I.request.error + ")" : "") + ". Try More ideas again, or write your own." : !I.loaded ? "Getting ideas…" : !ideaPool(fam, caps).length && filled < n && !I.request ? "No ideas yet. Tap More ideas, or write your own." : "");
    if (say) h += '<p class="ednote edsmall" role="status">' + esc(say) + "</p>";
    return h;
  }
  /* GET ideas?family=; while a request waits, read again every 6 s for up to 4 minutes (only while Make is on screen) */
  function loadIdeas(fam, n) {
    var I = ideasOf(fam);
    if (I.loading) return;
    I.loading = true;
    once("ideas?family=" + fam).then(function (res) {
      I.loading = false; I.loaded = true;
      if (res && res.s === 200 && res.j) {
        I.request = res.j.request || null;
        I.dislikes = Array.isArray(res.j.dislikes) ? res.j.dislikes.concat(I.dislikes.filter(function (d) { return res.j.dislikes.indexOf(d) < 0; })) : I.dislikes;
        /* never asked before: ask once for a first batch */
        if (!I.request && !sample() && !I.asked) { I.asked = true; askIdeas(fam, Math.max(10, n || 10)); return; }
        if (I.request && I.request.state === "waiting") followIdeas(fam);
      } else I.msg = (res && res.j && res.j.error) || "Couldn't read the ideas.";
      redrawMake();
    }, function () { I.loading = false; I.loaded = true; I.msg = "No connection. Write your own lines, or try again in a moment."; redrawMake(); });
  }
  var IDEAS_STALE_MS = 5 * 60000;
  function followIdeas(fam) {
    var I = ideasOf(fam);
    if (I.follow) return;
    var until = Date.now() + 4 * 60000;
    /* 8 Dec 2026: while the page is hidden or Make isn't on screen it waits (no read), instead of stopping for good */
    I.follow = setInterval(function () {
      if (Date.now() > until) { clearInterval(I.follow); I.follow = 0; return; }
      if (document.hidden || state.sub !== "make") return;
      once("ideas?family=" + fam).then(function (res) {
        if (!res || res.s !== 200 || !res.j) return;
        I.request = res.j.request || I.request;
        if (!I.request || I.request.state !== "waiting") { clearInterval(I.follow); I.follow = 0; I.msg = I.request && I.request.state === "done" ? (I.request.lines.length ? I.request.lines.length + " new ideas." : "") : ""; redrawMake(); }
      }, function () {});
    }, 6000);
  }
  function askIdeas(fam, n) {
    var I = ideasOf(fam);
    if (sample()) { I.msg = "Sample: the Mac mini would write new ideas now. Next still works on the made-up ones."; redrawMake(); return Promise.resolve(false); }
    I.busy = true; I.msg = ""; redrawMake();
    return post("ideas", { family: fam, n: Math.max(1, Math.min(20, n || 10)) }).then(function (res) {
      I.busy = false;
      if (res && res.s === 200 && res.j && res.j.ok) { I.request = res.j.request; followIdeas(fam); redrawMake(); return true; }
      I.msg = (res && res.j && res.j.error) || "Couldn't ask for ideas. Nothing changed."; redrawMake(); return false;
    }, function () { I.busy = false; I.msg = "No connection. Nothing was asked."; redrawMake(); return false; });
  }
  /* Next: the line is skipped (saved as "don't like" when it was an idea) and the next idea takes its place */
  function capNext(group, i) {
    var fam = IDEA_FAM[group], I = ideasOf(fam), caps = capsOf(group), c = caps[i];
    if (!c) return;
    if (!c.own) {
      I.dislikes.push(c.text);
      if (!sample()) post("ideas/skip", { family: fam, line: c.text }).then(function () {}, function () {});
    }
    var pool = ideaPool(fam, caps);
    if (pool.length) { caps[i] = { text: pool[0], own: false }; I.msg = ""; }
    else { caps[i] = { text: "", removed: true }; I.msg = "No more ideas right now: that edit's line is the Mac mini's. Tap More ideas, or write your own."; }
  }
  /* The selector that finds a control again after Make is drawn again (review, 3 Dec 2026: the stepper, the quick
     picks, the grey choices and Same as last have no name, so the focus fell to <body> after every tap). */
  function focusKey(a) {
    if (!a || !a.getAttribute) return "";
    if (a.name) return '[name="' + a.name + '"]' + (a.type === "radio" || a.name === "hjset" ? '[value="' + a.value + '"]' : "");
    var keys = ["data-mkopen", "data-mkn", "data-mkset", "data-mkwhy", "data-mkgo", "data-hjv", "data-hjfull"];
    for (var i = 0; i < keys.length; i++) { var v = a.getAttribute(keys[i]); if (v != null) return "[" + keys[i] + '="' + v + '"]'; }
    return a.getAttribute("data-mklast") != null ? "[data-mklast]" : "";
  }
  /* draw Make again after a pick, keeping the focus where it was; say is read out by the steady live region */
  function redrawMake(say) {
    var main = $("fmMakeForm");
    if (!main || state.sub !== "make") return;
    var a = document.activeElement, keep = a && a.closest && a.closest("#edMake") ? focusKey(a) : "";
    replaceHere(main, makeHtml(state.overview));
    /* The activity panels live above the form on every screen. */
    var scr = mkScreen();
    if (main.parentNode && main.parentNode.classList) main.parentNode.classList.toggle("mkin", scr === "group");
    if (scr !== "chooser") mkPush();
    estimate();
    var f = keep && main.querySelector(keep);
    if (!f && keep) f = main.querySelector(".edsec.open input:not([type=hidden]), .edsec.open [data-mkwhy], #edMake .sendbtn");
    if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
    var live = $("edLive");
    if (live && say) { live.textContent = ""; live.textContent = say; }
    makeActivityPatch();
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
    return h;
  }
  /* The same rule as the server's estimateMinutes for dialogue scenes (about 31 s each). */
  function estimate() {
    var f = $("edMake"), out = $("edEst");
    if (!f || !out || !f.elements || !f.elements.n) return;
    var n = Math.max(0, Math.min(50, parseInt(f.elements.n.value, 10) || 0));
    if (mac()) {
      var request = state.overview ? makeBody(state.overview, state.mk || {}) || {} : {};
      var style = request.editStyle, maker = state.overview && state.overview.worker;
      if (["movie","anime"].includes(state.mk && state.mk.group)) { out.textContent="Each cut gets its own session and a visual check. Follow progress in Jobs."; return; }
      var rate = { journal:0.5, badgirl:3.2 }[style];
      out.textContent = n ? (rate ? "About " + Math.ceil(rate * n) + " min of editing" : "About " + Math.max(30, n * 15) + " min as a rough estimate") + " on the Mac mini for " + n + (n === 1 ? " edit" : " edits") + ". Queue, After Effects waits and Drive delivery are extra." : "";
      if (maker && n && maker.online) {
        var category = style === "badgirl" ? "stock" : request.vibe === "heartbreak" ? "romance" : request.vibe;
        var count = maker.capacity && maker.capacity[category];
        var space = maker.diskGiB == null ? null : Math.max(0, Math.floor((maker.diskGiB - maker.reserveGiB)/1.5));
        var target = Math.min(n, count == null ? n : count, space == null ? n : space);
        if (count != null) out.textContent += " " + count + (category === "stock" ? " eligible stock clips." : " distinct fresh titles.");
        if (space != null) out.textContent += " Plan for at least " + (n*1.5) + " GiB of working space.";
        if (target < n) out.textContent += " Suggested batch " + target + ". Check available footage and storage before making more.";
      }
      return;
    }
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
    h += clearAllHtml(jobs);
    h += '<div class="edjobs">' + open.map(function (r) { return jobCard(ov, r.j, r.k); }).join("") + "</div>";
    if (fin.length) h += '<details class="fold fmfin"' + (state.finOpen ? " open" : "") + '><summary>Finished · ' + fin.length + '</summary><div class="edjobs">' + fin.map(function (r) { return jobCard(ov, r.j, r.k); }).join("") + "</div></details>";
    return h;
  }
  function jobCard(ov, j, k) {
    var longFailure = k === "bad" && String(j.words || "").length > 96;
    var partial = k === "done" && j.done != null && Number(j.done) < Number(j.n);
    var cls = { run: " run", wait: " wait", got: " wait", bad: " bad", done: " done", gone: " done cancelled" }[k];
    var spec = [esc(j.line || (j.styles || []).map(styleWord).join(", ")), esc(j.n) + " × " + (onlyScenes(j) ? "about 30" : esc(j.seconds)) + " s", esc((j.lang || "").toUpperCase())].filter(Boolean).join(" · ");
    return '<article class="wscard edjob' + cls + (j.id === state.newJob ? " edjnew" : "") + '" id="job-' + esc(j.id) + '"><p class="edjhead"><span class="fmpill ' + (k === "bad" || partial ? "s-bad" : k === "done" ? "s-ok" : k === "run" ? "s-acc" : "") + '">' + (partial ? "Partial" : JOB_PILL[k]) + '</span><span class="edjw">' + esc(longFailure ? (/fresh eyes failed/i.test(j.words) ? "Didn’t pass the final review" : "Couldn’t finish this job") : partial ? j.done + " of " + j.n + " delivered · " + (j.n - j.done) + " short" : j.words) + "</span></p>" +
      "<p>" + styleTag(j.groupLabel || GROUP_WORD[j.group] || "") + esc(j.song ? songTitle(j.song) : "") + " · " + esc(j.n) + (Number(j.n) === 1 ? " edit" : " edits") + "</p>" + notesHtml(j) +
      '<details class="fold eddet"><summary>' + (longFailure ? "What happened" : "Details") + '</summary>' + (longFailure ? '<p class="edsmall cs-job-reason">' + esc(j.words) + '</p>' : '') + '<p class="edsmall">' + spec + "</p></details>" +
      '<p class="dmeta">' + esc(when(j.createdAt)) + (j.minutes ? " · about " + esc(j.minutes) + (j.for === "mac" ? " minutes on the Mac mini" : " cloud minutes") : "") + "</p>" + jobActs(j) + againHtml(ov, j, k) + "</article>";
  }
  /* Make again: only for a failed job (it reuses Make's own call, POST jobs, with the job's own choices).
     7 Dec 2026 (Make rework): no style needed; a job from before edit styles (no editStyle) can't be asked again */
  function canAgain(ov, j) {
    return !!j && j.state==="failed" && Number(j.n)>0 && !!j.editStyle && !j.done && !(j.edits && j.edits.length) &&
      (j.route!==DIRECT || !!ov.canDirect) && (j.editStyle!=="anime" || !!j.treatment) && j.editStyle!=="girlpower"; /* 19 Dec 2026: Female power (Brazil) is gone */
  }
  function againBody(j) {
    var b = { editStyle: j.editStyle, styles: (j.styles || []).slice(), n: Number(j.n), lang: j.lang || "", model:"codex" };
    if (j.editStyle==="anime") b.treatment=j.treatment;
    if (j.song) b.song = j.song;
    if (j.vibe) b.vibe = j.vibe; else { if (j.mood) b.mood = j.mood; if (j.genre) b.genre = j.genre; }
    if (j.couple === false || j.couple === true) b.couple = j.couple;
    if (j.caption) b.caption = j.caption;
    if (j.frame && j.editStyle==="flow") b.frame = j.frame; /* 8 Dec 2026: a 9:16 flow job is made again as 9:16 */
    if (Array.isArray(j.captions) && j.captions.length) b.captions = j.captions.slice();
    /* 11 Dec 2026: a Herself Journal job is made again with its own picture, height, font and colour */
    if (j.editStyle === "journal") { if (j.media) b.media = { kind: j.media.kind, pick: j.media.pick, ids: (j.media.ids || []).slice() }; if (j.captionY != null) b.captionY = j.captionY; if (j.font) b.font = j.font; if (j.color) b.color = j.color; }
    return b;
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
    state.retries=state.retries||Object.create(null);
    var retry=state.retries[id] || (state.retries[id]={id:requestId()});
    var body=againBody(j), group=j.editStyle==="anime"?"anime":"movie";
    var direct=["anime","flow","dialogue","lyric"].includes(j.editStyle);
    var sent=j.route===DIRECT ? post("direction/retry",{job:id,request:retry.id}) :
      requestEdit(retry,{group:group,direct:direct,treatment:body.treatment},body);
    return sent.then(function (res) {
      state.jagain = "";
      if (res && res.s === 200 && res.j && res.j.ok && res.j.job) {
        if (state.overview && state.overview.jobs) state.overview.jobs.unshift(res.j.job);
        drawJobs(); followJobs(res.j.job.id); return true;
      }
      state.jerr = { id: id, text: (res && res.j && res.j.error) || "Couldn't send that. Nothing was asked." }; drawJobs(); return false;
    }, function () { state.jagain = ""; state.jerr = { id: id, text: "Check Jobs or retry the same request." }; drawJobs(); return false; });
  }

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
    if (canClear(j)) {
      if (state.jbusy === j.id) return '<p class="edq">Clearing…</p>' + err;
      return '<div class="edacts one"><button type="button" class="fm-text" data-ejclear="' + id + '" aria-label="Clear this job from the list">Clear</button></div>' + err;
    }
    if (!/^(waiting|queued|claimed|rendering)$/.test(j.state || "")) return said ? err : "";
    if (state.jbusy === j.id) return '<p class="edq">Cancelling…</p>' + err;
    if (state.jcancel === j.id) {
      return '<p class="edq">Cancel this job? Edits already in Review stay.</p><div class="edacts"><button type="button" class="fm-danger" data-ejyes="' + id + '">Yes, cancel</button>' +
        '<button type="button" class="copybtn" data-ejkeep="' + id + '">Keep it</button></div>' + err;
    }
    return '<div class="edacts one"><button type="button" class="fm-text" data-ejcancel="' + id + '">Cancel this job</button></div>' + err;
  }
  /* 11 Dec 2026 (Luke: "add me the option to cancel the job failed things, because they clutter"): a failed or
     cancelled job can be cleared from the list (the server keeps the record; the Mac mini is untouched). A done job
     stays: it folds under Finished and leads to Review. A cancel the Mac mini is still stopping can't be cleared yet. */
  function canClear(j) { return !!j && (j.state === "failed" || (j.state === "cancelled" && !j.stopping)); }
  function clearAllHtml(jobs) {
    var n = (jobs || []).filter(canClear).length;
    if (n < 2) return "";
    var said = state.jerr && state.jerr.id === "*clear" ? state.jerr.text : "";
    var err = '<p class="ferr" data-jerr="*clear"' + (said ? ">" + esc(said) : " hidden>") + "</p>";
    if (state.jbusy === "*clear") return '<div class="edclrall"><p class="edq">Clearing…</p></div>';
    if (state.jclearAll) {
      return '<div class="edclrall"><p class="edq">Clear ' + n + ' failed jobs? They leave this list. Edits already in Review stay.</p><div class="edacts"><button type="button" class="fm-danger" data-ejclrallyes="1">Yes, clear ' + n + '</button>' +
        '<button type="button" class="copybtn" data-ejclrallno="1">Keep them</button></div>' + err + "</div>";
    }
    return '<div class="edclrall"><div class="edacts one"><button type="button" class="fm-text" data-ejclrall="1">Clear all failed (' + n + ")</button></div>" + err + "</div>";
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

  /* ---------- Ready to post (3 Dec 2026; one content bank per style since 5 Dec 2026) ---------- */
  function readyCount() { return Array.isArray(state.posts && state.posts.items) ? state.posts.items.filter(function (it) { return !gone(it.id); }).length : 0; }
  /* 5 Dec 2026 (hold until posted): a saved edit no longer leaves the page, so nothing is "gone" from it any more */
  function gone(id) { return false; }
  function loadPosts() {
    var mark=draftEpoch;
    once("posts").then(function (res) {
      if(mark!==draftEpoch){asking.posts=null;loadPosts();return;}
      if (res && res.s === 200 && res.j && res.j.items) {
        state.posts = res.j;
      } else if (!state.posts) state.posts = { error: (res && res.j && res.j.error) || "Couldn't read Ready to post." };
      if (state.sub === "post") drawReady(); else navBadges();
      if(composer && !(state.up && state.up.busy) && !draftForms[composer.id])composerDraw();

    }, function () { if (!state.posts) { state.posts = { error: "No connection. Try again in a moment." }; if (state.sub === "post") drawReady(); } });
  }
  /* Post (or Today's tiles) drawn again after a take, a save, an answer */
  function drawReady() { if (state.sub === "post") { if (typingInReady()) { drawTop(); return; } drawMain(); drawTop(); } else navBadges(); }
  function mb(n) { return (Math.round((Number(n) || 0) / 104857.6) / 10) + " MB"; }
  /* "2 h ago" from a time in ms */
  function ago(ms) { var t = Number(ms); return t ? when(new Date(t).toISOString()) : ""; }
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  /* "Fri 4 Dec 14:20" (this device's clock) */
  /* 8 Dec 2026 (the bots' round 3, Kevin: every time with its zone): "Mon 7 Dec 17:01 SP", São Paulo's clock */
  function spWhen(ms) {
    var d = new Date(Number(ms));
    if (isNaN(d.getTime())) return "";
    try {
      var f = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).forEach(function (x) { f[x.type] = x.value; });
      return f.weekday + " " + f.day + " " + f.month + " " + f.hour + ":" + f.minute + " SP";
    } catch (e) { return takenWhen(ms); }
  }
  var RED_HOURS = 48;   /* banks.mjs RED_MS: nothing seen 48 h after the take = overdue */
  function takenWhen(ms) { var d = new Date(Number(ms)); return isNaN(d.getTime()) ? "" : DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + hm(d.getTime()); }
  /* 7 Dec 2026 (Make rework): one bank per GROUP (the server files each edit by its style) */
  function bankKey(it) { return it && it.group ? it.group : it && groupKeyOfStyle(it.style) ? groupKeyOfStyle(it.style) : "unsorted"; }
  /* The banks shown: the server's list, counted from what is on the page (an edit taken here leaves at once); a
     retired style only while it still holds edits; Unsorted only when it has some. Low = under the style's line. */
  function bankList(p) {
    var n = {};
    ((p && p.items) || []).forEach(function (it) { if (!gone(it.id)) { var k = bankKey(it); n[k] = (n[k] || 0) + 1; } });
    return ((p && p.banks) || []).map(function (b) {
      var c = n[b.id] || 0, thr = Number(b.threshold) || 0;
      /* 26 Dec 2026: own = a named niche's own bank (banks.mjs ownBanks): no Make, no low-stock line */
      return { id: b.id, name: b.name, family: b.family || "", familyLabel: b.familyLabel || "", ready: c, threshold: thr, retired: !!b.retired, own: !!b.ownPage, low: b.id !== "unsorted" && !b.ownPage && !b.retired && thr > 0 && c < thr };
    }).filter(function (b) { return b.id === "unsorted" || b.retired ? b.ready > 0 : true; });
  }
  function currentBank(banks) {
    return banks.filter(function (b) { return b.id === state.bank; })[0] || banks.filter(function (b) { return b.ready > 0; })[0] || banks[0] || null;
  }
  function bankItems(p, id) { return ((p && p.items) || []).filter(function (it) { return !gone(it.id) && bankKey(it) === id; }); }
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
  function pagesForItem(p, it) { var all = (p && p.pages) || []; return pagesFor(p, it.family || bankKey(it)).filter(function (pg) { return mayTakeIn(all, pg, it); }); }
  function pagesFor(p, family) { var own = ownFam(family); return ((p && p.pages) || []).filter(function (pg) { return !!family && !pg.retired && (own ? pg.id === own : stylesOfPg(pg).indexOf(family) >= 0); }); }
  /* "TikTok @a · YouTube @b", small under a group's name */
  function handlesLine(pg) { return PLATS.filter(function (x) { return pg && pg[x[0]]; }).map(function (x) { return x[1] + " @" + hOf(pg, x[0]); }).join(" · "); }
  /* the page it is for: picked for you when the family has one page */
  function pageFor(p, it) {
    var list = pagesForItem(p, it);
    if (list.length === 1) return list[0].id;
    var k = state.pick[it.id] || state.postFor; /* Accounts v2: the account whose Post button brought you here */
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
  /* the groups an edit HQ can't file by itself can go to */
  function sortGroups() {
    var p = state.posts, list = p && Array.isArray(p.groups) && p.groups.length ? p.groups : GROUPS_DEF;
    return list.map(function (g) { return { id: g.key, name: g.label }; });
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
  function readyHtml() {
    var p = state.posts;
    if (!p) return '<p class="ednote">Loading…</p>';
    if (p.error) return '<p class="ednote edwarn">' + esc(p.error) + "</p>";
    /* 7 Dec 2026 (Farm UI round 2): one short line (it was two lines about tags and filing, every visit) */
    var h = '<p class="edhead">Pick a video, tick the accounts, tap Schedule. You can check the caption before it goes out.</p>' +
      /* 15 Dec 2026 (clarity round 2): two labelled starts: bring a new video in, or pick one already here */
      '<h2 class="t-lbl su-lbl">New video</h2>' + uploadHtml() + (state.up ? "" : '<p class="dmeta su-newnote">Upload one or more finished videos to Ready. To have one made instead, use <button type="button" class="fm-text" data-farea="make">Make ›</button></p>') + handHtml() + '<h2 class="t-lbl su-lbl">From the Library</h2>';
    /* Accounts v2: came here from an account's Post button: its accounts are picked on every card */
    var forPg = state.postFor ? ((p.pages || []).filter(function (x) { return x.id === state.postFor; })[0] || null) : null;
    if (forPg) h += '<p class="ednote acfor" role="status">Picking a video for <b>' + esc(setLine(forPg)) + '</b> <button type="button" class="fm-text" data-acforx="1">Clear</button></p>';
    /* 14 Dec 2026: came here from an open day on the calendar: that day is picked on every card's When */
    if (state.ccDay && state.ccDay < fDay(Date.now())) state.ccDay = "";
    if (state.ccDay) h += '<p class="ednote acfor" role="status">Scheduling for <b>' + esc(dayWord(state.ccDay)) + '</b> <button type="button" class="fm-text" data-ccdayx>Clear</button></p>';
    (p.saving || []).forEach(function (x) { if (x.tidyError) h += '<p class="ednote edwarn">' + esc(x.fileName || "A saved edit") + ": tidying Drive failed (" + esc(x.tidyError) + "). HQ tries again by itself.</p>"; });
    /* 5 Dec 2026 (hold until posted): every taken edit, saved or not, until it is posted everywhere; on top, so a
       download in progress is never under the bank. It was "Taken, not saved yet". */
    var banks = bankList(p), b = currentBank(banks);
    if (!banks.length || !b) {
      h += '<div class="wscard"><p>Nothing ready to post. An approved edit lands here about 15 minutes after you approve it (once its 10-minute undo is over), when the Mac mini has uploaded it.</p></div>';
    } else {
      /* 15 Dec 2026 (clarity round 3): the stock in one line before the shelves */
      var lowN = banks.filter(function (x) { return x.low; }).length, allN = banks.reduce(function (n, x) { return n + x.ready; }, 0);
      h += '<p class="dmeta su-stockline">' + allN + (allN === 1 ? " video" : " videos") + " ready in " + banks.length + (banks.length === 1 ? " category" : " categories") + (lowN ? " · " + lowN + " running low" : "") + "</p>";
      h += '<div class="edbanks" role="group" aria-label="Content banks">' + banks.map(function (x) {
        return '<button type="button" class="edbank' + (x.id === b.id ? " on" : "") + (x.low ? " low" : "") + '" data-pbank="' + esc(x.id) + '" aria-pressed="' + (x.id === b.id) + '"><span>' + esc(x.name) + (x.retired ? " · retired" : "") + '</span><b class="edbn">' + x.ready + "</b>" +
          (x.low ? '<i class="edlowpill" aria-label="running low">low</i>' : "") + "</button>";
      }).join("") + "</div>";
      /* 14 Dec 2026: search every bank at once (title, song, how it was made, file name) */
      var q = ccQ("post"), all = (p.items || []).filter(function (it) { return !gone(it.id); });
      if (all.length > 4 || q) h += ccFind("post", "Search the library");
      if (state.readyMsg) h += '<p class="ednote edwarn" role="status">' + esc(state.readyMsg) + "</p>";
      if (state.readyOk) h += '<p class="ednote edok2 acfor" role="status">' + esc(state.readyOk) + ' <button type="button" class="fm-text" data-farea="sched">Open the calendar ›</button></p>';
      if (state.upOk) h += '<p class="ednote edok2" role="status">' + esc(state.upOk) + "</p>";

      /* 11 Dec 2026 (the niche lock): a type nobody locked yet asks, per niche that has a TikTok and an Instagram for it */
      if (b.id !== "unsorted" && !lockedAnywhere(p.pages, b.id)) (p.pages || []).forEach(function (x) { if (!x.retired) h += lockAskHtml(x, b.id); });
      if (p.hersLine && b.id === "stock") h += '<p class="ednote edwarn edhersline" role="status">' + esc(p.hersLine) + "</p>";
      var items = q ? all.filter(function (it) { return ccMatch(it, q); }) : bankItems(p, b.id);
      /* 7 Dec 2026 (Make rework): the group's low-stock line is set right here (it was on each style in Styles).
         7 Dec 2026 (Farm UI round 2): the edits come first; a low group says so in one amber line with Make more on top,
         and the setting itself (warn me below N) sits under the cards: it is changed once in a while, not every visit. */
      /* how long the shelf in view lasts at the posting pace  when that is known */
      var mn = !q && coverModel(), cov = mn ? mn.filter(function (r) { return r.id === b.id; })[0] : null;
      if (cov && cov.takers && cov.cover != null) h += '<p class="dmeta su-cover">' + esc(cov.why) + "</p>";
      if (b.low && items.length && !q) h += '<div class="fmlowtop" role="status"><span>Running low: ' + esc(b.ready) + " ready.</span>" + '<button type="button" class="copybtn" data-elowmake="' + esc(b.id) + '">Make more</button></div>';
      if (q) h += '<p class="edhead" role="status">' + items.length + " of " + all.length + " ready</p>" + (items.length ? '<div class="edgrid">' + items.map(postCard).join("") + "</div>" : "");
      else if (!items.length) h += '<div class="wscard"><p>Nothing in ' + esc(b.name) + " right now.</p>" + (b.id !== "unsorted" && !b.own ? '<button type="button" class="edok" data-elowmake="' + esc(b.id) + '">Make more</button>' : "") + "</div>";
      else h += '<p class="edhead">' + esc(b.name) + " · " + items.length + " ready · newest first</p>" + '<div class="edgrid' + (state.swap ? " edswap" : "") + '">' + items.map(postCard).join("") + "</div>";
      h += bankStockHtml(b);
      state.swap = false; /* the cards rise in once, after a bank was tapped; a refresh never replays it */
    }
    if (p.coming) h += '<p class="ednote">' + esc(p.coming) + (p.coming === 1 ? " more is" : " more are") + " on the way from the Mac mini.</p>";
    return h;
  }
  /* the bank's stock line: N ready, warns under T (− / +), Make more when it is low */
  function bankStockHtml(b) {
    if (!b || b.id === "unsorted" || b.own) return "";
    var thr = Number(b.threshold) || 0, busy = state.thrBusy === b.id;
    return '<div class="fmstock mkstock' + (b.low ? " is-low" : "") + '"><span><b>' + esc(b.name) + "</b> · " + (thr ? "warn me when fewer than this are ready" : "no low-stock warning") + "</span>" +
      '<span class="fmthr"><button type="button" class="edround" data-pgthr="' + esc(b.id) + '|-1" aria-label="Warn at one fewer"' + (busy || thr <= 0 ? " disabled" : "") + '>−</button><output aria-live="polite">' + esc(thr) + '</output><button type="button" class="edround" data-pgthr="' + esc(b.id) + '|1" aria-label="Warn at one more"' + (busy ? " disabled" : "") + ">+</button></span></div>";
  }
  // Going out lists active videos. Calendar keeps the results.
  function waitingHtml() {
    var p = state.posts;
    if (!p) return '<p class="ednote">Loading…</p>';
    if (p.error) return '<p class="ednote edwarn">' + esc(p.error) + "</p>";
    var all = heldSorted((p.taken || []).filter(stillGoing)), taken = all.filter(goMatch), h = "";
    if (!state.farm && typeof loadFarm === "function") loadFarm();
    (p.saving || []).forEach(function (x) { if (x.tidyError) h += '<p class="ednote edwarn">' + esc(x.fileName || "A saved edit") + ": tidying Drive failed (" + esc(x.tidyError) + "). HQ tries again by itself.</p>"; });
    if (state.readyMsg) h += '<p class="ednote edwarn" role="status">' + esc(state.readyMsg) + "</p>";
    if (!all.length) return h + '<div class="wscard"><p>Nothing is going out. Schedule a video in Ready or check Calendar for results.</p></div>';
    /* Accounts v3 (Luke: "in the going out section we don't need to mark anything as posted ... there should be no
       options for me to press anything in going out, that is pure information"): no button, no filter, no download
       here. Each video shows three lights (TikTok · Instagram · YouTube) and anything Laura reported about it; she
       completes it (post_complete) once all three are up, and it moves to Posted. */
    return h + '<p class="edhead">Going out · ' + taken.length + (taken.length !== all.length ? " of " + all.length : "") + '</p><p class="ednote edsmall">Upcoming and active posts in Dublin time. See Calendar for results.</p>' +
      goFilters(all) + (taken.length ? '<div class="edtakenlist">' + taken.map(takenCard).join("") + "</div>" : '<div class="wscard"><p>Nothing going out for that choice.</p></div>');
  }
  /* red first (nothing seen 48 h after the take), then the newest take */
  function worstOf(it) { var pl = Array.isArray(it.platforms) ? it.platforms : []; return pl.some(function (x) { return x.state === "missing"; }) ? "missing" : pl.length && pl.every(function (x) { return x.state === "posted"; }) ? "posted" : "waiting"; }
  function heldSorted(list) {
    return list.slice().sort(function (a, b) { return (worstOf(b) === "missing") - (worstOf(a) === "missing") || (Number(b.takenAt) || 0) - (Number(a.takenAt) || 0); });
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
      if(ready && d.studioCheck && !(ytData() && (ytData().channels||[]).some(function(y){return y.api;})))h+='<p class="ednote" role="status">Some symbols need a manual check for YouTube Shorts. You can keep them or edit the caption.</p>';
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
    var btn=card.querySelector("[data-fmauto]");
    if(btn){
      var active=tickedFor(it,schedAccounts(it)), when=card.querySelector(".fmao-day");
      btn.disabled=!!state.taking[it.id] || !active.length || draftBlocked(it) || shortBlocked(it,active);
      btn.textContent=active.length && when && when.value==="now"?"Post now":btn.getAttribute("data-label")||"Schedule";
    }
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
  function draftTick() {
    if(sample()||!(composer && composer.id && !state.cal && inFarm() && !document.hidden) && (!shown()||state.sub!=="post"||state.post!=="ready"))return;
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
  function postCard(it) {
    var id = esc(it.id);
    /* 8 Dec 2026: + Full screen (with the app's buttons over it) */
    /* 8 Dec 2026: the Mac's first frame as the poster (posts/<name>/poster), the clip loaded only while the card is on
       screen, muted and looping like Review; a tap turns the sound on */
    var vid = it.preview && !sample() ? '<video muted loop playsinline preload="none" data-src="' + esc(api("posts/" + encodeURIComponent(it.id) + "/preview")) + '" data-eid="' + id + '" poster="' + esc(api("posts/" + encodeURIComponent(it.id) + "/poster")) + '"></video><span class="edsound" aria-hidden="true">' + (state.sound === it.id ? "Sound on" : "Muted") + "</span>" + fullBtn(it.id, "post") : '<div class="edblank">' + (sample() ? "Sample: no video" : "No preview") + "</div>";
    return '<article class="edcard edpost" id="post-' + id + '"><div class="edvid"' + (it.preview && !sample() ? ' data-etap="' + id + '"' : "") + ">" + vid + "</div>" +
      /* 6 Dec 2026 (Social Farm UI overhaul, review P1): the song and when it was ready stay in view; the file name,
         size and how it was made are behind Details */
      '<p class="edline">' + esc(it.title || songTitle(it.song) || "") + '</p><p class="dmeta">' + (it.hers ? '<span class="fmpill edhers">Her photos &amp; videos</span> ' : "") + "Ready " + esc(ago(it.readyAt)) + "</p>" +
      '<details class="fold eddet"><summary>Details</summary><p class="edsmall">' + (it.line ? esc(it.line) + " · " : "") + esc(it.fileName) + " · " + esc(mb(it.size)) + "</p></details>" +
      draftHtml(it) + '<div class="edfoot" data-pfoot="' + id + '">' + postActs(it) + '</div>' + delHtml(it) + '<p class="ferr" data-perr="' + id + '" hidden></p></article>';
  }
  /* A ready edit: the account group it is for (only groups that handle its style; picked for you when there is one), then
     Take it and download. An Unsorted edit (from before styles) is moved into a style first. No group for it: Accounts.
     7 Dec 2026 (Accounts): each choice shows the group's handles small under its name (it goes to all of them). */
  function postActs(it) {
    return readyShortHtml(it) + postControls(it);
  }
  function readyShortHtml(it){
    if(!it.own)return "";
    var status=it.shortStatus, ok=status==="original"||status==="attached", add=status==="needed"&&it.canAddShort;
    var label=status==="original"?"9:16 original":status==="attached"?"9:16 attached":status==="needed"?"9:16 needed":"Check video";
    return '<div class="ready-short'+(ok?' is-ready':'')+'"><b>YouTube Short</b><span>'+label+'</span>'+
      (ok?"":add?'<button type="button" data-ready-short="'+esc(it.id)+'"'+(state.taking[it.id]||state.up&&state.up.busy?' disabled':'')+'>Add 9:16 video</button>':
        '<small>'+(status==="needed"?"Ask the uploader to attach a 9:16 video.":"HQ could not verify the YouTube file. Check the upload.")+'</small>')+'</div>';
  }
  function shortBlocked(it,on){
    if(!it.own||it.shortStatus==="attached"||it.shortStatus==="original")return false;
    var group=cardPage(it,schedAccounts(it),on);
    return (state.posts.pages||[]).some(function(p){return p.id===group&&p.youtube&&(p.warming||[]).indexOf("youtube")<0;});
  }
  function postControls(it) {
    var id = esc(it.id);
    /* 7 Dec 2026 (Make rework): an edit HQ can't file by its style (a very old one) is given its group by hand */
    if (bankKey(it) === "unsorted") {
      var opts = sortGroups();
      return '<label class="edfor">What is it?<select data-psortsel="' + id + '"><option value="">Pick what it is</option>' + opts.map(function (x) {
        return '<option value="' + esc(x.id) + '"' + (state.sortPick[it.id] === x.id ? " selected" : "") + ">" + esc(x.name) + "</option>";
      }).join("") + '</select></label><div class="edacts one"><button type="button" class="edok" data-psort="' + id + '"' + (state.taking[it.id] ? " disabled" : "") + ">" + (state.taking[it.id] ? "Filing…" : "File it") + "</button></div>";
    }
    /* Accounts v2: the choice is the accounts themselves ("@a (TikTok) · @b (Instagram) · @c (YouTube)": the ones that
       post the same videos), never a group's name. With a phone behind them the one button is Schedule; downloading it
       to post by hand stays as a quiet second way. With no phone, Take it and download is the button, as before. */
    var pages = pagesForItem(state.posts, it);
    /* 11 Dec 2026 (Luke: "there should be the options to select accounts there in the library and once we do it asks us
       to lock"): Luke picks the accounts right here, then the card asks to lock */
    var pk = pickStep(it, pages);
    if (pk.html && !pk.below) return pk.html;
    return (pk.html || "") + postActsPlain(it, pages);
  }
  function postActsPlain(it, pages) {
    var id = esc(it.id), h = "";
    if (!pages.length && it.hers) return '<p class="edq edhersnone">' + esc(HERS_NONE) + '</p><button type="button" class="copybtn edwide" data-farea="farm">Open Accounts</button>';
    if (!pages.length) return '<p class="edq">No account posts ' + esc(familyWord(it.family)) + ' yet.</p><button type="button" class="copybtn edwide" data-farea="farm" data-acaddnew="1">Add an account for ' + esc(familyWord(it.family)) + " first</button>";
    /* Accounts v3: with a phone behind them the choice is the accounts themselves, each with its own tick */
    var tickable = schedAccounts(it);
    if (tickable.length) return tickHtml(it, tickable, pages);
    var pg = pageFor(state.posts, it), busy = state.taking[it.id];
    if (pages.length === 1) h += '<p class="edfor1">Post to <b>' + esc(setLine(pages[0]) || pages[0].name) + "</b></p>";
    /* 7 Dec 2026 (Farm UI round 2; persona: "truncated selects"): up to four choices are buttons with their whole
       name (one tap, never cut off in the narrow column beside the video); more than four stay a list to pick from */
    else if (pages.length <= 4) h += '<p class="edfor">Post to</p><div class="fmpgpick" role="radiogroup" aria-label="Which accounts">' + pages.map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (x.id === pg) + '" class="fmpgp' + (x.id === pg ? " on" : "") + '" data-ppick="' + id + "|" + esc(x.id) + '"><span>' + esc(setLine(x) || x.name) + "</span></button>";
    }).join("") + "</div>";
    else h += '<label class="edfor">Post to<select data-ppage="' + id + '"><option value="">Pick the accounts</option>' + pages.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === pg ? " selected" : "") + ">" + esc(setLine(x) || x.name) + "</option>";
    }).join("") + "</select></label>";
    var wn = warmNote(pages.filter(function (x) { return x.id === pg; })[0]);
    if (wn) h += '<p class="ednote edsmall edwarmnote">' + esc(wn) + "</p>";
    return h + '<div class="edacts one"><button type="button" class="edok" data-ptake="' + id + '"' + (busy ? " disabled" : "") + ">" + (busy ? "Taking…" : "Take it and download") + "</button></div>" +
      (pg ? '<p class="dmeta edsmall edbyhandwhy">No phone runs these accounts yet: download it and post it yourself.</p>' : "");
  }
  /* ---- 11 Dec 2026: the Library card's own account pick, then the lock (Luke: "theres two new videos in female power
     english and i just see open accounts there should be the options to select accounts there in the library and once
     we do it asks us to lock and then everything is organised automatically once we choose the correct instagram and
     tiktok"; and "female powerenglish and her photos are all part of herself journal just two differnt styles").
     Shown to Luke's login when the card's type has nowhere to go, and on a Female power (English) card (either style)
     until one niche gets her photos & videos AND has Female power (English) locked to it. One TikTok and one
     Instagram (a YouTube if he likes) of ONE niche: POST pages/pick, then "Lock ... to @x (Instagram) and @y (TikTok)?"
     right on the card (POST pages/lock). The niches that would stop getting the type are named before he says yes. */
  function typeOf(it) { return it.hers ? "stock" : it.family || bankKey(it); }
  function fpDone(pages) { return (pages || []).some(function (x) { return x && !x.retired && x.herPhotos === true && lockedOf(x).indexOf("stock") >= 0; }); }
  function pickRows() {
    var p = state.posts, pages = (p && p.pages) || [];
    return accountRows(pages, state.farm && !state.farm.error ? state.farm : null, null, []).filter(function (r) { return !!r.set && !r.tracked && AV_PL.some(function (x) { return x[0] === r.platform; }); });
  }
  function pickWord(type) { return type === "stock" ? famWord("stock") + ", stock and her photos," : famWord(type); }
  function pickStep(it, pages) {
    var m = me(), type = typeOf(it), all = (state.posts && state.posts.pages) || [];
    if (!m || !m.owner || type === "unsorted") return {};
    state.pick = state.pick || {}; state.pickAsk = state.pickAsk || {}; state.pickSkip = state.pickSkip || {};
    var askId = state.pickAsk[type], askPg = askId ? all.filter(function (x) { return x.id === askId && !x.retired; })[0] : null;
    if (askPg && lockedOf(askPg).indexOf(type) < 0) return { html: pickAskHtml(askPg, type, all), below: true };
    if (state.pickSkip[type]) return {};
    /* 11 Dec 2026 (Luke: "i don't want to change a setting just make it work"): the pick is only for a card with nowhere
       to go; a card that has niches (her photos go to a Female power (English) niche by default) is the normal card */
    if (pages.length) return {};
    return { html: pickHtml(it, type, all, pages), below: false };
  }
  function pickAskHtml(pg, type, all) {
    var k = pg.id + "|" + type, busy = state.fBusy === "aclock";
    var who = ["instagram", "tiktok", "youtube"].filter(function (pl) { return pg[pl]; }).map(function (pl) { return "@" + hOf(pg, pl) + " (" + AV_WORD[pl] + ")"; });
    var lose = all.filter(function (x) { return x && !x.retired && x.id !== pg.id && stylesOfPg(x).indexOf(type) >= 0; });
    return '<div class="ednote aclock edpick" role="group" aria-label="' + esc("Lock " + famWord(type)) + '"><p class="edq">Lock ' + esc(pickWord(type)) + " to " + esc(who.join(" and ")) + "?</p>" +
      '<p class="dmeta edsmall">' + esc(type === "stock" ? "Both styles will only go to these accounts." : famWord(type) + " will only go to these accounts.") + "</p>" +
      (lose.length ? '<ul class="edsmall edpicklose">' + lose.map(function (x) { return "<li>" + esc(nicheName(x, all)) + " will stop getting " + esc(famWord(type)) + ".</li>"; }).join("") + "</ul>" : "") +
      '<div class="edacts"><button type="button" class="edok" data-aclock="' + esc(k) + '|on"' + (busy ? " disabled" : "") + ">Yes, lock it</button>" +
      '<button type="button" class="copybtn" data-pknot="' + esc(type) + '">Not now</button></div></div>';
  }
  function pickHtml(it, type, all, pages) {
    var id = esc(it.id), cur = state.pick[it.id] || { ids: [] }, rows = pickRows(), busy = state.fBusy === "pkgo";
    var h = '<div class="edpick" role="group" aria-label="Pick the accounts"><p class="edq">' + esc(type === "stock" ? "Which accounts get " + famWord("stock") + " (stock and her photos)?" : "Which accounts post " + famWord(type) + "?") + "</p>" +
      '<p class="dmeta edsmall">Tick one Instagram and one TikTok from the same niche (a YouTube too if you like).</p>';
    if (!rows.length) return h + '<p class="dmeta">No accounts on HQ yet.</p><button type="button" class="copybtn edwide" data-farea="farm" data-acaddnew="1">Add an account first</button></div>';
    var sets = [];
    rows.forEach(function (r) { if (sets.indexOf(r.set) < 0) sets.push(r.set); });
    sets.forEach(function (sid) {
      var pg = all.filter(function (x) { return x.id === sid; })[0];
      h += '<div class="edpickset"><p class="dmeta edsmall"><b>' + esc(pg ? nicheName(pg, all) : "") + '</b></p><div class="actick">' + rows.filter(function (r) { return r.set === sid; }).map(function (r) {
        var yes = cur.ids.indexOf(r.id) >= 0;
        return '<label class="actk' + (yes ? " on" : "") + '"><input type="checkbox" data-pkpick="' + id + "|" + esc(r.id) + '"' + (yes ? " checked" : "") + (busy ? " disabled" : "") + "><span>" + appTag(r) + "<b>@" + esc(r.handle) + "</b></span></label>";
      }).join("") + "</div></div>";
    });
    if (cur.err) h += '<p class="ednote edbad" role="alert">' + esc(cur.err) + "</p>";
    (cur.suggest || []).forEach(function (sid) {
      var pg = all.filter(function (x) { return x.id === sid; })[0];
      if (pg) h += '<button type="button" class="copybtn edwide" data-pkuse="' + id + "|" + esc(sid) + '">Use ' + esc(setLine(pg)) + "</button>";
    });
    var plOf = function (x) { return String(x).split(":")[0]; }, ok = cur.ids.some(function (x) { return plOf(x) === "tiktok"; }) && cur.ids.some(function (x) { return plOf(x) === "instagram"; });
    h += '<div class="edacts"><button type="button" class="edok" data-pkgo="' + id + '"' + (ok && !busy ? "" : " disabled") + ">" + (busy ? "Saving…" : "Use these accounts") + "</button>" +
      (pages.length ? '<button type="button" class="copybtn" data-pknot="' + esc(type) + '">Not now</button>' : "") + "</div></div>";
    return h;
  }
  function pickTick(itId, accId) {
    state.pick = state.pick || {};
    var cur = (state.pick[itId] = state.pick[itId] || { ids: [] }), pl = String(accId).split(":")[0];
    cur.err = ""; cur.suggest = [];
    if (cur.ids.indexOf(accId) >= 0) cur.ids = cur.ids.filter(function (x) { return x !== accId; });
    else cur.ids = cur.ids.filter(function (x) { return String(x).split(":")[0] !== pl; }).concat(accId);
  }
  function pickSend(it) {
    state.pick = state.pick || {}; state.pickAsk = state.pickAsk || {};
    var cur = (state.pick[it.id] = state.pick[it.id] || { ids: [] }), type = typeOf(it);
    if (sample()) { cur.err = "Sample: nothing is saved."; drawMain(); return; }
    state.fBusy = "pkgo"; drawMain();
    post("pages/pick", { type: type, hers: !!it.hers, accounts: cur.ids }).then(function (res) {
      state.fBusy = "";
      if (!(res && res.s === 200 && res.j && res.j.ok)) { cur.err = (res && res.j && res.j.error) || "Couldn't save that. Try again."; cur.suggest = (res && res.j && res.j.suggest) || []; drawMain(); return; }
      delete state.pick[it.id]; state.pickAsk[type] = res.j.page.id;
      asking["posts"] = null; loadPosts(); drawMain();
    }, function () { state.fBusy = ""; cur.err = "No connection. Try again."; drawMain(); });
  }
  /* ---- Accounts v3 (8 Dec 2026): one press schedules a video to the accounts ticked (Pamba ticks accounts too) ----
     The accounts offered are the ones a phone can post to now and that post this kind of video. The rules of the farm
     stand and are said on the card: ONE account per app for a video (ticking a second TikTok unticks the first: an
     app spots the same video on two of its accounts), TikTok goes first and Instagram after it, YouTube is Laura's
     (she posts the same video there), and an account no phone runs is posted by hand from the download. */
  /* PHONE_PL: every app a phone can post. YouTube only where the page's channel is on a phone (23 Dec 2026) */
  var FARM_PL = ["tiktok", "instagram"], PHONE_PL = ["tiktok", "instagram", "youtube"], BAD_ACC = ["signed_out", "banned", "restricted", "wrong_account"];
  function schedAccounts(it) {
    var p = state.posts, kind = it.family || bankKey(it);
    return accountRows((p && p.pages) || [], state.farm, null, []).filter(function (r) {
      return !!r.set && (ownFam(kind) ? r.set === ownFam(kind) : r.styles.indexOf(kind) >= 0) && mayTakeIn((p && p.pages) || [], ((p && p.pages) || []).filter(function (x) { return x.id === r.set; })[0], it) && !!r.farm && r.canSchedule && !r.neverFarm && BAD_ACC.indexOf(r.farm.status) < 0 && PHONE_PL.indexOf(r.platform) >= 0;
    }).sort(function (a, b) { return PHONE_PL.indexOf(a.platform) - PHONE_PL.indexOf(b.platform) || a.i - b.i; });
  }
  /* the accounts ticked on a card: what the person ticked, else one per app (the picked record's, or the only one there is) */
  function tickedFor(it, list) {
    var ids = list.map(function (r) { return r.id; }), cur = (state.tick || {})[it.id];
    if (cur) return cur.filter(function (x) { return ids.indexOf(x) >= 0; });
    var pg = pageFor(state.posts, it), pool = pg ? list.filter(function (r) { return r.set === pg; }) : list, out = [];
    PHONE_PL.forEach(function (pl) { var c = pool.filter(function (r) { return r.platform === pl; }); if (c.length === 1) out.push(c[0].id); });
    return out;
  }
  /* the record the take is for: the first ticked account's (TikTok's when there is one) */
  function cardPage(it, list, on) {
    var first = list.filter(function (r) { return on.indexOf(r.id) >= 0; })[0];
    return first ? first.set : pageFor(state.posts, it);
  }
  function tickHtml(it, list, pages) {
    var id = esc(it.id), on = tickedFor(it, list), busy = state.taking[it.id];
    var h = '<p class="edfor">Post to</p><div class="actick" role="group" aria-label="Accounts">' + list.map(function (r) {
      var yes = on.indexOf(r.id) >= 0, warm = r.farm.status === "warming" || r.farm.status === "needs_setup";
      return '<label class="actk' + (yes ? " on" : "") + '"><input type="checkbox" data-ptick="' + id + "|" + esc(r.id) + '"' + (yes ? " checked" : "") + (busy ? " disabled" : "") + "><span>" + appTag(r) + "<b>@" + esc(r.handle) + "</b>" +
        (warm ? '<small class="dmeta">' + esc(r.pill) + "</small>" : "") + "</span></label>";
    }).join("") + "</div>";
    if (FARM_PL.some(function (pl) { return list.filter(function (r) { return r.platform === pl; }).length > 1; })) h += '<p class="dmeta edsmall">One TikTok and one Instagram per video: the apps spot a repeat.</p>';
    var pgId = cardPage(it, list, on), pg = pages.filter(function (x) { return x.id === pgId; })[0], also = [];
    var target = list.filter(function (r) { return on.indexOf(r.id) >= 0; }).map(function (r) { return "@" + r.handle + " (" + AV_WORD[r.platform] + ")"; });
    if (pg && pg.youtube && !pg.youtubePhone && (pg.warming || []).indexOf("youtube") < 0) {
      if (pg.macShorts && on.some(function (a) { return a.indexOf("tiktok:") === 0; })) also.push(pg.macShorts === "review" ? "YouTube (@" + pg.youtube + ") is held: its channel needs a check first." : "The Mac posts it on YouTube (@" + pg.youtube + ") after TikTok" + (pg.macShorts === "private" ? ", as a private test." : ", as a public Short."));
      else if (on.length && pg.macShorts) also.push("Select TikTok to include the Short for @" + pg.youtube + ".");
      else if (on.length) also.push("Check the YouTube connection for @" + pg.youtube + " in Accounts.");
    }
    /* 15 Dec 2026 (clarity round 4): the "Recipients" line is gone. It repeated the accounts ticked right above it and
       named YouTube as "conditional" beside a second sentence saying who posts YouTube. One statement is left: the
       ticks say where the phone posts, and one line says who posts YouTube and when (Laura, or the Mac, or held). */
    if (it.hers || it.style === "hj-photo" || it.id.indexOf("__hj-photo__") >= 0) h += '<label class="edq"><input type="checkbox" id="photo-consent-' + id + '"> Allow this personal photo or video on the listed accounts</label>';
    if (pg) FARM_PL.forEach(function (pl) { if (pg[pl] && !list.some(function (r) { return r.set === pg.id && r.platform === pl; })) also.push("@" + hOf(pg, pl) + " (" + AV_WORD[pl] + ") isn't on a phone: download it to post there."); });
    if (also.length) h += '<p class="dmeta edsmall actalso">' + esc(also.join(" ")) + "</p>";
    h += autoBtn(it, on) + '<button type="button" class="fm-text edbyhand" data-ptake="' + id + '"' + (busy ? " disabled" : "") + ">" + (busy ? "Taking…" : "Or download it and post by hand") + "</button>";
    /* accounts no phone runs that post this kind too: the download can be for them instead */
    var hs = pages.filter(function (x) { return !list.some(function (r) { return r.set === x.id; }); }), hp = (state.hand || {})[it.id] || "";
    if (hs.length) h += '<div class="fmpgpick edhandpick" role="group" aria-label="By hand, for">' + hs.map(function (x) {
      return '<button type="button" class="fmpgp' + (x.id === hp ? " on" : "") + '" aria-pressed="' + (x.id === hp) + '" data-phand="' + id + "|" + esc(x.id) + '"><span>By hand for ' + esc(setLine(x) || x.name) + "</span></button>";
    }).join("") + "</div>";
    return h;
  }
  /* ---- Accounts v3: upload a video straight into the Library (Pamba's "Upload a video"); it lands in Ready ---- */
  var UP_MAX = 200 * 1024 * 1024;
  var HERS_NONE = "Her photos & videos: no niche gets these yet. Check the account group for Female power (English) in Accounts.";
  /* 11 Dec 2026 (Luke: "on a video upload it should ask us what category it is for"): a required choice, nothing picked
     first; "· her photos & videos" files it under Female power (English) as hers (posts.mjs OWN_KINDS) */
  var UP_KINDS_DEF = [{ key: "movie", label: "Movie edits" }, { key: "anime", label: "Anime Edits" }, { key: "stock", label: "Female power (English)" }, { key: "stock-hers", label: "Female power (English) · her photos & videos" }];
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
  // Only Ready accepts multiple files. Use the same resumable upload one at a
  // time. A pause or an uncertain result stops the queue at the current file.
  function libraryFiles(u,files) {
    if(!u||u.busy||!files.length)return;
    u.arm=false;u.paused=null;u.err="";u.text="";u.pc=null;u.index=0;
    u.batch=files.length>1 ? Array.from(files,function(file){
      return {file:file,title:file.name.replace(/\.[^.]+$/,"").slice(0,80)};
    }):null;
    selectUploadFile(files[0]);
    upRedraw();
  }
  function batchHtml(u) {
    var rows=u.batch;
    return '<div class="up-queue"><strong>Video '+(u.index+1)+' of '+rows.length+'</strong>'+
      '<small class="dmeta">One category and song for the batch. Each video has its own Library title.</small><ol>'+
      rows.map(function(row,i){
        var old=i<u.index, lock=old||u.busy?" disabled":"";
        var status=row.status||(i===u.index?(u.err?"Check file":u.paused?"Paused":u.busy?"Uploading":"Next"):"Queued");
        return '<li><div><span>'+esc(row.file.name)+'</span><b>'+esc(status)+'</b></div>'+
          (old?"":'<div><input type="text" data-up-title="'+i+'" aria-label="Library title for video '+(i+1)+'" maxlength="80" value="'+esc(row.title)+'"'+lock+'>'+
          (!u.busy && rows.length-u.index>1?'<button type="button" class="copybtn" data-up-remove="'+i+'" aria-label="Remove '+esc(row.file.name)+' from this batch">×</button>':"")+'</div>')+'</li>';
      }).join("")+'</ol></div>';
  }
  function batchNext(u,duplicate) {
    var rows=u.batch,row=rows[u.index];
    row.status=duplicate?"Already in Library":"In Ready";
    u.index++;
    if(u.index<rows.length){
      u.busy=false;u.last=false;
      selectUploadFile(rows[u.index].file);
      return sendUpload();
    }
    var n=rows.filter(function(r){return r.status==="In Ready";}).length;
    state.bank=UP_GROUP[u.kind]||u.kind;
    state.up=null;selectUploadFile(null);
    state.upOk=n+" added to Ready"+(rows.length>n?" · "+(rows.length-n)+" already in the Library":"")+". Review and schedule each video below.";
    asking.posts=null;loadPosts();upRedraw();
    return true;
  }
  function uploadHtml() {
    var u = state.up;
    if (!u) return '<div class="upbar"><button type="button" class="copybtn" data-upopen="1">+ Upload videos</button></div>';
    var kinds = upKinds(), songs = (state.overview && state.overview.songs) || [], f = state.upFile;
    var h = '<form class="wscard upform" data-upform="1" novalidate aria-label="Upload videos"><h2 class="t-lbl">Upload videos</h2>';
    h += '<label class="fmfld">' + (f ? "Replace selection" : "Choose one or more videos") + ' <small class="dmeta">MP4 or MOV, up to 200 MB each</small><input type="file" data-upfile="1" accept="video/mp4,video/quicktime,.mp4,.mov,.m4v" multiple' + (u.busy ? " disabled" : "") + "></label>";
    if(u.batch)h+=batchHtml(u);
    else if (f) h += '<p class="dmeta upname">' + esc(f.name) + " · " + esc(f.size < 1048576 ? "<1 MB" : mb(f.size)) + "</p>";
    if (!u.batch && f && ownPreviewUrl && !u.busy) h += '<video class="own-preview" controls playsinline preload="metadata" aria-label="Preview your video" src="'+esc(ownPreviewUrl)+'"></video>';
    h += '<label class="fmfld">What is it? <small class="dmeta">required</small><select data-up="kind" required aria-required="true"' + (u.busy ? " disabled" : "") + '><option value=""' + (u.kind ? "" : " selected") + ">Choose a category</option>" + kinds.map(function (x) { return '<option value="' + esc(x.key) + '"' + (u.kind === x.key ? " selected" : "") + ">" + esc(x.label) + "</option>"; }).join("") + "</select></label>";
    if(!u.batch)h += '<label class="fmfld">Name it <small class="dmeta">optional: what its card says</small><input type="text" data-up="title" maxlength="80" value="' + esc(u.title || "") + '"' + (u.busy ? " disabled" : "") + "></label>";
    if (songs.length) h += '<label class="fmfld">Song <small class="dmeta">optional: the sound to post it with</small><select data-up="song"' + (u.busy ? " disabled" : "") + '><option value="">No song</option>' + songs.map(function (x) { var k = x.slug || x.id || ""; return k ? '<option value="' + esc(k) + '"' + (u.song === k ? " selected" : "") + ">" + esc(x.title || k) + "</option>" : ""; }).join("") + "</select></label>";
    if (!u.busy && !(u.batch&&u.index)) u.showCodex=captionsOn();
    if (u.showCodex) h += '<label class="libopt"><input type="checkbox" data-up-draft="1"'+(u.codex===false?'':' checked')+(u.busy?' disabled':'')+'><span>Draft a caption with Codex<small class="dmeta">Codex sees up to 8 stills, the category and your song choice. Review or edit the caption in Ready.</small></span></label>';
    if (u.text) h += '<p class="dmeta" role="status" id="upText">' + (u.batch ? (u.index+1)+" of "+u.batch.length+" · ":"") + esc(u.text) + "</p>" + (u.pc != null ? '<div class="dlbar" role="progressbar" aria-label="Upload" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + u.pc + '"><i style="width:' + u.pc + '%"></i></div>' : "");
    if (u.err) h += '<p class="ednote edwarn" role="alert">' + (u.batch ? esc(f.name)+" · ":"") + esc(u.err) + "</p>";
    /* 15 Dec 2026 (clarity round 4): what a stop means, said where it happens. HQ keeps the pieces it has for 6 hours
       and matches the video by its fingerprint, so Resume, Try again, or choosing the same file after a reload all
       continue from there, and a video already saved is never added a second time. Nothing is kept on this device. */
    if (u.paused && !u.busy) h += '<p class="ednote uppaused" role="status">Paused: ' + esc(u.paused.have) + " of " + esc(u.paused.of) + (u.paused.of === 1 ? " piece is" : " pieces are") + " saved on HQ. " + (u.batch?"Resume continues with this video.":"Nothing is in the Library yet. Resume continues from there.") + "</p>";
    if ((u.paused || u.err) && !u.busy) h += '<p class="dmeta edsmall upkeep">HQ keeps what it has for 6 hours. If this page reloads, choose the same file again: it continues, and a saved video is never added twice.</p>';
    return h + '<p class="dmeta edsmall">Your upload goes straight to Ready. You decide when to schedule it. If needed, add the 9:16 YouTube version on its card.</p><div class="edacts"><button type="submit" class="edok"' + (u.busy ? " disabled" : "") + ">" + (u.busy ? "Uploading…" : u.paused ? "Resume" : u.err ? "Try again" : u.batch ? "Upload "+(u.batch.length-u.index)+(u.batch.length-u.index===1?" video":" videos") : "Upload") + "</button>" +
      (u.busy ? '<button type="button" class="copybtn" data-uppause="1"' + (u.pause || u.last ? " disabled" : "") + ">" + (u.last ? "Finishing…" : u.pause ? "Pausing after this piece…" : "Pause") + "</button>" : "") +
      (u.arm && !u.busy ? '</div><div class="fmconfirm" role="group" aria-label="Discard this upload"><p class="edq">' + (u.batch ? "Discard the remaining files? Videos already saved stay in Ready." : "Discard this upload? The chosen file and name are dropped. " + (u.paused || u.err ? "Check Ready before retrying. Unfinished pieces expire after 6 hours." : "Nothing has been sent.")) + '</p><div class="edacts"><button type="button" class="fm-danger" data-upx="yes">Discard</button><button type="button" class="copybtn" data-upx="no">Keep it</button></div>' :
        '<button type="button" class="copybtn" data-upx="1"' + (u.busy ? " disabled" : "") + ">Cancel</button>") + "</div></form>";
  }
  function upRedraw() { if(composer){composerDraw();return;} if (state.sub === "post" && state.post === "ready") drawMain(); }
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
        var body = { size: buf.byteLength, sha256: whole, kind: u.kind, title: u.batch ? u.batch[u.index].title : u.title || "", song: u.song || "", type: type };
        if (poster) body.poster = poster;
        return post("posts/upload/begin", body).then(function (res) {
          check();
          /* HQ already holds this exact video (an earlier upload finished, even if its answer never arrived here):
             that is the end of the job, not an error, and nothing is added again */
          if (res && res.s === 409 && res.j && res.j.code === "exists") {
            if(composer)return fail("This video is already in the Library. Open Ready or Going out to check it. Nothing was added twice.");
            if(u.batch)return batchNext(u,true);
            state.up = null; selectUploadFile(null); state.upOk = "✓ This video is already in the Library: nothing was added twice. Look for it in Ready or Going out.";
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
              if(u.batch)return batchNext(u,false);
              var kindName = (upKinds().filter(function (x) { return x.key === u.kind; })[0] || {}).label || "";
              state.bank = UP_GROUP[u.kind] || u.kind; state.up = null; selectUploadFile(null); state.upOk = "✓ Uploaded. It is in Ready" + (kindName ? " under " + kindName : "") + (confirmation.codex ? ". Codex is drafting the caption." : ". Select accounts and choose Schedule.");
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
  /* ---- Accounts v3: a video a person took to post by hand keeps its download here, in Ready (Going out is information
     only: Luke, "there should be no options for me to press anything in going out") ---- */
  function handList() { var p = state.posts; return heldSorted((p && p.taken) || []).filter(function (it) { return it.byHand || state.dl[it.id]; }); }
  function handHtml() {
    var list = handList();
    if (!list.length) return "";
    var open = state.handOpen || list.some(function (it) { return state.dl[it.id] || state.markArm === it.id || state.pbArm === it.id; });
    return '<details class="fold edhand"' + (open ? " open" : "") + "><summary>Taken to post by hand · " + list.length + '</summary><p class="dmeta edsmall">Download it, post it yourself, then mark where it went up. It also shows in Going out until it is up everywhere.</p>' + list.map(function (it) {
      var id = esc(it.id);
      return '<article class="wscard edtakenc edhandc" id="post-' + id + '"><p class="edline"><b>' + esc(it.title || songTitle(it.song) || "") + "</b></p>" +
        '<p class="dmeta">' + esc([takenFor(it), it.takenAt ? "taken " + ago(it.takenAt) : ""].filter(Boolean).join(" · ")) + "</p>" +
        (it.saved ? '<p class="edstate edsavedl">✓ Saved to a phone</p>' : "") +
        '<div class="edfoot" data-pfoot="' + id + '">' + takenActs(it) + '</div><p class="ferr" data-perr="' + id + '" hidden></p></article>';
    }).join("") + "</details>";
  }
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
  /* Accounts v2: who a taken video is for, said as its accounts (the record's own name only when it can't be found) */
  function takenFor(it) {
    var pg = ((state.posts && state.posts.pages) || []).filter(function (x) { return x.id === it.page; })[0];
    return (pg && setLine(pg)) || it.pageName || "";
  }
  /* a HELD edit (5 Dec 2026: taken, saved or not, until it is posted everywhere): who took it for which page, where it
     was seen, then the download's steps or Download again / Saved? Yes or Undo / Put it back / Mark posted on <platform> */
  /* one light: posted (green), waiting (amber), problem (red), none (grey: not on that app, or not going there) */
  function lightHtml(x) {
    var st = /^(posted|waiting|problem|none|missing)$/.test(x.state) ? x.state : "waiting";
    var when = x.at ? (x.ahead ? whenWord(x.at) : dayWord(fDay(x.at)) + " " + fTime(x.at)) : "";
    var detail=st==="problem" ? calNote(x.text) || "Posting issue. Check the original post." :
      statusWords(x.text,st==="waiting"?"Waiting for confirmation":"Check the original post.");
    var link = st === "posted" && /^https:\/\//.test(x.url || "") ? ' <a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">Open ↗</a>' : "";
    return '<li class="golight l-' + st + '"><i aria-hidden="true"></i><span class="gol"><b>' + esc(x.label) + "</b>" + (x.handle ? ' <small class="dmeta">@' + esc(x.handle) + "</small>" : "") + '</span><span class="got">' + esc(detail) + (when ? " · " + esc(when) : "") +
      (st === "waiting" && x.ahead && x.at > Date.now() ? " " + cdHtml(x.at) : "") + link + "</span></li>";
  }
  /* the lights of a held video: the server's (GET posts), else made from its platforms (an older answer, the sample) */
  function lightsOf(it) {
    if (Array.isArray(it.lights) && it.lights.length) return it.lights;
    var by = {}; (it.platforms || []).forEach(function (p) { by[p.platform] = p; });
    var pg = ((state.posts && state.posts.pages) || []).filter(function (x) { return x.id === it.page; })[0] || {};
    return PLATS.map(function (x) {
      var p = by[x[0]];
      /* 8 Dec 2026: every niche has a YouTube channel, so a niche without one is amber (it never stops Laura completing it) */
      if (!p && !pg[x[0]] && x[0] === "youtube" && pg.id) return { platform: x[0], label: x[1], handle: "", state: "missing", text: "No YouTube channel yet: add it in Accounts" };
      if (!p) return { platform: x[0], label: x[1], handle: pg[x[0]] || "", state: "none", text: !pg[x[0]] ? "No " + x[1] + " account" : (pg.warming || []).indexOf(x[0]) >= 0 ? "Not ready for posts yet" : x[0] === "youtube" ? "Sent before this YouTube channel was ready" : "Not going there" };
      return { platform: x[0], label: x[1], handle: pg[x[0]] || "", state: p.state === "posted" ? "posted" : p.state === "missing" ? "problem" : "waiting", text: p.state === "posted" ? "Posted" : p.state === "missing" ? "Nothing seen 48 hours after it was taken" : x[0] === "youtube" ? "Awaiting YouTube confirmation" : "Waiting", url: p.url || "" };
    });
  }
  /* 9 Dec 2026 (Luke: "in that going out section we should also be able to view by genre or niche or account"; then
     "niche and genre are the same thing remove genre"): Niche and Account */
  function goAccounts(it) { return lightsOf(it).filter(function (x) { return x.handle; }).map(function (x) { return { key: x.platform + ":" + x.handle, label: "@" + x.handle + " (" + x.label + ")" }; }); }
  function goMatch(it) {
    var f = state.goF || {};
    if (f.niche && it.page !== f.niche) return false;
    if (f.account && !goAccounts(it).some(function (a) { return a.key === f.account; })) return false;
    return true;
  }
  function goFilters(all) {
    var f = state.goF || {}, niches = {}, accs = {};
    all.forEach(function (it) {
      if (it.page) niches[it.page] = it.pageName || it.page;
      goAccounts(it).forEach(function (a) { accs[a.key] = a.label; });
    });
    function sel(key, word, map) {
      var ks = Object.keys(map).sort(function (a, b) { return String(map[a]).localeCompare(String(map[b])); });
      return '<label class="gofil"><span>' + word + '</span><select data-gof="' + key + '"><option value="">All</option>' + ks.map(function (k) { return '<option value="' + esc(k) + '"' + (f[key] === k ? " selected" : "") + ">" + esc(map[k]) + "</option>"; }).join("") + "</select></label>";
    }
    return '<div class="gofils" role="group" aria-label="Show">' + sel("niche", "Niche", niches) + sel("account", "Account", accs) + "</div>";
  }
  /* 9 Dec 2026 (Luke: "show the exact content going out and the date, who approved it"): each app's post time from
     the farm's schedule; YouTube goes after them, by Laura */
  function goTimes(it) {
    var rows = ((state.farm && state.farm.schedule) || []).filter(function (r) { return r.kind === "post" && r.edit === it.id && r.status !== "cancelled"; })
      .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    return rows.map(function (r) {
      var out = r.status === "posted" || r.status === "verified";
      return "<li><b>" + esc(fAcc(r.account)) + "</b> " + esc(out ? "out " + whenWord(r.at) : r.status === "in_progress" ? "posting now" : r.at ? whenWord(r.at) : "time being picked") + "</li>";
    }).join("");
  }
  /* out somewhere already: a phone posted it, or a bot saw it posted (a video posted by hand) */
  function goPosted(it) {
    return lightsOf(it).some(function (x) { return x.state === "posted"; }) ||
      ((state.farm && state.farm.schedule) || []).some(function (r) { return r.kind === "post" && r.edit === it.id && (r.status === "posted" || r.status === "verified"); });
  }
  function goCancelHtml(it) {
    var id = esc(it.id), busy = state.goBusy === it.id;
    if (state.goArm !== it.id) return '<div class="edacts one"><button type="button" class="fm-text" data-gocancel="' + id + '">Cancel this post</button></div>';
    if (goPosted(it)) return '<div class="goask"><p class="edq">It\'s already out on one app. Stop the rest of its posts? The later posts move up into the gap.</p><div class="edacts"><button type="button" class="fm-danger" data-gothen="' + id + '|stop"' + (busy ? " disabled" : "") + ">" + (busy ? "Stopping…" : "Stop the rest") + '</button><button type="button" class="copybtn" data-gokeep="' + id + '">Keep it</button></div></div>';
    return '<div class="goask"><p class="edq">Cancel this video\'s posts? The later posts move up into the gap. Then:</p><div class="edacts gothen"><button type="button" class="edok" data-gothen="' + id + '|ready"' + (busy ? " disabled" : "") + ">Send it back to Ready</button>" +
      '<button type="button" class="fm-danger" data-gothen="' + id + '|delete"' + (busy ? " disabled" : "") + ">Delete it</button>" + '<button type="button" class="copybtn" data-gokeep="' + id + '">Keep it going</button></div>' + (busy ? '<p class="dmeta">Cancelling…</p>' : "") + "</div>";
  }
  function goStop(id, then) {
    if (sample()) { state.goArm = ""; redrawHere(); postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    state.goBusy = id; redrawHere();
    return post("farm/stopgoing", { name: id, then: then }).then(function (res) {
      var j = (res && res.j) || {};
      state.goBusy = "";
      if (res && res.s === 200 && j.ok) { state.goArm = ""; state.posts = null; loadPosts(); if (typeof loadFarm === "function") loadFarm(); redrawHere(); return true; }
      redrawHere(); postErr(id, j.error || "Couldn't cancel it. Nothing changed."); return false;
    }, function () { state.goBusy = ""; redrawHere(); postErr(id, "No connection. Nothing changed."); return false; });
  }
  function takenCard(it) {
    var id = esc(it.id), lights = lightsOf(it), issues = Array.isArray(it.issues) ? it.issues : [];
    var on = lights.filter(function (x) { return x.state !== "none" && x.state !== "missing"; });
    var bad = issues.length || on.some(function (x) { return x.state === "problem"; }), green = on.length && on.every(function (x) { return x.state === "posted"; }) && !issues.length;
    return '<article class="wscard edtakenc gocard' + (bad ? " edredc" : green ? " gogreen" : "") + (state.flash === it.id ? " fmflash" : "") + '" id="go-' + id + '"><p class="edline"><b>' + esc(it.title || songTitle(it.song) || "") + "</b></p>" +
      '<p class="dmeta">' + styleTag(it.presetName) + esc([takenFor(it), it.takenAt ? "sent " + dayWord(fDay(it.takenAt)) + " " + fTime(it.takenAt) + " (" + ago(it.takenAt) + ")" : "", displayOwner(it.by) ? "by " + displayOwner(it.by) : ""].filter(Boolean).join(" · ")) + "</p>" +
      (it.shortStatus?readyShortHtml(it):"") + goVid(it) + (goTimes(it) ? '<ul class="gotimes" aria-label="When it goes out">' + goTimes(it) + "</ul>" : "") +
      '<p class="dmeta edsmall goappr">' + esc([displayOwner(it.approvedBy) ? (it.uploaded ? "Uploaded by " : "Approved by ") + it.approvedBy + (it.approvedAt ? " " + dayWord(fDay(it.approvedAt)) : "") : it.approvedAt ? "Approved " + dayWord(fDay(it.approvedAt)) : "", it.groupLabel ? it.groupLabel : ""].filter(Boolean).join(" · ")) + "</p>" +
      /* 11 Dec 2026 (Luke: "why is the top one red we need to give reasons for things"): the app that turned the card red
         is listed first with its reason; it used to be left out (only waiting / missing apps were listed) */
      '<ul class="golights" aria-label="Still to go out">' + lights.filter(function (x) { return x.state === "problem"; }).concat(lights.filter(function (x) { return x.state === "waiting" || x.state === "missing"; })).map(lightHtml).join("") + "</ul>" +
      (bad && !issues.length && !lights.some(function (x) { return x.state === "problem"; }) ? '<p class="goissue" role="alert"><b>Something went wrong with this post.</b> HQ didn\'t get a reason: look in Phones for the account\'s last run.</p>' : "") +
      (lights.some(function (x) { return x.state === "posted"; }) ? '<p class="dmeta edsmall">Already out on ' + esc(lights.filter(function (x) { return x.state === "posted"; }).map(function (x) { return x.label; }).join(" and ")) + ".</p>" : "") +
      issues.map(function (i) { return '<p class="goissue" role="alert"><b>' + esc(statusWords(i.label,"Posting issue")) + "</b> " + esc(statusWords(i.note)) + (i.at ? ' <small class="dmeta">' + esc(dayWord(fDay(i.at)) + " " + fTime(i.at)) + "</small>" : "") + "</p>"; }).join("") +
      (green ? '<p class="gonext">All platforms confirmed. Waiting for the Library to update.</p>' : "") +
      (it.tidyError ? '<p class="ednote edwarn">Tidying Drive failed (' + esc(it.tidyError) + "). HQ tries again by itself.</p>" : "") +
      goCancelHtml(it) + '<p class="ferr" data-perr="' + esc(it.id) + '" hidden></p></article>';
  }
  /* the video itself, as on Ready: the Mac's first frame, the clip played only when tapped */
  function goVid(it) {
    if (!it.preview || sample()) return "";
    var id = esc(it.id);
    return '<div class="edvid govid" data-etap="' + id + '"><video muted loop playsinline preload="none" data-src="' + esc(api("posts/" + encodeURIComponent(it.id) + "/preview")) + '" data-eid="' + id + '" poster="' + esc(api("posts/" + encodeURIComponent(it.id) + "/poster")) + '"></video></div>';
  }
  function takenActs(it) {
    var d = state.dl[it.id], id = esc(it.id);
    if (d) return dlActs(it, d);
    if (state.pbArm === it.id) return backAsk(it.id, it.presetName);
    var ask = markAsk(it.id, it.markable); if (ask) return ask;
    var posted = (it.platforms || []).some(function (x) { return x.state === "posted"; });
    var undo = it.saved && it.canUndo && Date.now() < (it.undoUntil || 0);
    /* posted somewhere already means it was saved: no "Saved? Yes" then (review, 5 Dec 2026).
       6 Dec 2026 (fix round, persona): the one filled button is the real next step, Mark posted on <platform>; Download
       again and Put it back are quieter; "is it saved?" is a quiet question at the end (it only keeps the file safe) */
    var h = markButtons(it.id, it.markable, true);
    h += '<div class="edacts"><button type="button" class="copybtn" data-pdl="' + id + '">Download again</button>' + (!posted ? '<button type="button" class="fm-text" data-pback="' + id + '">Put it back</button>' : "") + "</div>";   /* 8 Dec 2026: a saved one too, while it is posted nowhere (it sat as "taken by" forever) */
    if (!it.saved && !posted) h += '<p class="edsavedq">Is it saved on your phone? <button type="button" class="fm-text" data-pyes="' + id + '">Yes, it\'s saved</button></p>';
    else if (undo) h += '<div class="edacts one"><button type="button" class="fm-text" data-pundo="' + id + '">Undo "Saved"</button></div>';
    return h;
  }
  /* "Mark posted" (5 Dec 2026: one button per platform). 7 Dec 2026 (Accounts, Luke: "group 3 accounts together"): ONE
     button; it asks which of the group's accounts it went up on (one or several), each with its handle. One account
     left: "Mark posted on TikTok", as before. */
  function markButtons(id, list, next) {
    list = Array.isArray(list) ? list : [];
    if (!list.length) return "";
    var busy = state.marking === id;
    return '<div class="edacts edmarks one"><button type="button" class="' + (next ? "edok" : "copybtn") + '" data-pmark="' + esc(id) + '"' + (busy ? " disabled" : "") + ">" +
      esc(busy ? "Marking…" : list.length === 1 ? "Mark posted on " + list[0].label : "Mark posted…") + "</button></div>";
  }
  function markPicked(id, list) {
    var sel = state.markSel[id];
    if (!sel) sel = list.length === 1 ? [list[0].platform] : [];
    return sel.filter(function (pl) { return list.some(function (x) { return x.platform === pl; }); });
  }
  function markAsk(id, list) {
    if (!state.markArm || state.markArm !== id) return "";
    list = Array.isArray(list) ? list : [];
    var sel = markPicked(id, list);
    var boxes = list.length > 1 ? '<div class="fmmarkpick" role="group" aria-label="Which accounts">' + list.map(function (x) {
      var on = sel.indexOf(x.platform) >= 0;
      return '<label class="edcheck fmmarkbox"><input type="checkbox" data-pmarkpl="' + esc(id + "|" + x.platform) + '"' + (on ? " checked" : "") + "><span><b>" + esc(x.label) + "</b>" + (x.handle ? " @" + esc(x.handle) : "") + "</span></label>";
    }).join("") + "</div>" : "";
    var q = list.length > 1 ? "Where did it go up? Tick each account." : "Mark as posted on " + esc(list[0] ? list[0].label + (list[0].handle ? " @" + list[0].handle : "") : "") + "?";
    return '<p class="edq">' + q + " It leaves HQ once every account has it.</p>" + boxes +
      '<div class="edacts"><button type="button" class="edok" data-pmarkyes="' + esc(id) + '"' + (sel.length ? "" : " disabled") + ">" + (sel.length > 1 ? "Mark posted on " + sel.length + " accounts" : "Mark posted") + '</button><button type="button" class="copybtn" data-pmarkno="1">Not yet</button></div>';
  }
  function backAsk(id, bank) {
    return '<p class="edq">Put it back in ' + esc(bank || "its bank") + "? Anyone can take it again.</p>" +
      '<div class="edacts"><button type="button" class="fm-danger" data-pbackyes="' + esc(id) + '">Put it back</button><button type="button" class="copybtn" data-pbackno="' + esc(id) + '">Keep it</button></div>';
  }
  /* Download -> (pieces) -> Save to phone -> Saved to your phone? Yes / Not yet */
  function dlActs(it, d) {
    var id = esc(it.id);
    /* 8 Dec 2026 (Luke: "percentage instead of download 1 of 8"): bytes in / the file's size */
    if (d.phase === "loading") { var pc = dlPercent(d, it); return '<p class="edq">Downloading… ' + pc + '%</p><div class="dlbar" role="progressbar" aria-label="Download" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div>'; }
    /* 8 Dec 2026: inside the HQ app that saves by itself: "Save to Photos", one tap, no share sheet */
    if (d.phase === "file" && phoneKind() === "ios" && appSaves()) return '<div class="edacts one"><button type="button" class="edok" data-psave="' + id + '"' + (d.saving ? " disabled" : "") + ">" + (d.saving ? "Saving to Photos…" : "Save to Photos") + "</button></div>" + (d.note && !d.saving ? '<p class="dmeta">' + esc(d.note) + "</p>" : "");
    if (d.phase === "file") return '<div class="edacts one"><button type="button" class="edok" data-psave="' + id + '">' + (phoneKind() === "ios" ? "Save to camera roll" : "Save to phone") + '</button></div>' + (phoneKind() === "ios" ? '<p class="dmeta">Then tap Save Video.</p>' : "") + '<button type="button" class="edlikebtn" data-pfile="' + id + '">Download as a file instead</button>' + (d.note ? '<p class="dmeta">' + esc(d.note) + "</p>" : "");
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
    var tl = schedAccounts(it), by = poster(), page = tl.length ? (state.hand || {})[id] || cardPage(it, tl, tickedFor(it, tl)) : pageFor(state.posts, it);
    if (!page) { postErr(id, tl.length ? "Tick the accounts it's for." : "Pick the accounts it's for."); return Promise.resolve(false); }
    state.taking[id] = 1; state.readyMsg = ""; postErr(id, ""); patchPost(id);
    /* no `by`: the server takes it under the login */
    return post("posts/take", { name: id, page: page }).then(function (res) {
      delete state.taking[id];
      var j = (res && res.j) || {};
      if (j.sample) { patchPost(id); postErr(id, "Sample: nothing is taken, and there is no video to download."); return false; }
      if (res && res.s === 200 && j.ok) {
        var p = state.posts, tk = j.post || it, at = j.taken || {};
        var row = {}; Object.keys(tk).forEach(function (k) { row[k] = tk[k]; });
        row.page = row.page || at.page || page; row.pageName = row.pageName || at.pageName || ""; row.by = row.by || at.by || by; row.takenAt = row.takenAt || at.at || Date.now(); row.state = "taken"; row.byHand = true;
        if (!row.presetName) row.presetName = it.presetName;
        p.items = (p.items || []).filter(function (x) { return x.id !== id; });
        p.taken = [row].concat((p.taken || []).filter(function (x) { return x.id !== id; }));
        var card = $("post-" + id), fold = window.HQMotion && window.HQMotion.done && card ? window.HQMotion.done(card) : Promise.resolve();
        return Promise.resolve(fold).then(function () {
          /* Accounts v3: a video taken to post by hand stays here, at the top of Ready, with its download (Going out
             is information only). It was: the page went to Waiting with it. */
          state.arrive = id; state.handOpen = true; drawReady();
          download(id);
          var el = $("post-" + id); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: "center" }); } catch (e) {} }
          return true;
        });
      }
      if (res && res.s === 409 && (j.code === "taken" || j.code === "gone")) {
        state.posts.items = (state.posts.items || []).filter(function (x) { return x.id !== id; });
        state.readyMsg = j.error || "Someone just took that one."; drawReady(); loadPosts(); return false;
      }
      if (res && res.s === 409 && j.code === "unsorted") { state.readyMsg = j.error || "Say what it is first."; state.posts = null; loadPosts(); drawReady(); return false; }
      patchPost(id); postErr(id, j.error || "Couldn't take it. Nothing changed."); return false;
    }, function () { delete state.taking[id]; patchPost(id); postErr(id, "No connection. Nothing changed."); return false; });
  }
  /* 9 Dec 2026 (Luke: "delete things from the ready section ... in case we change mind or make some updates later"):
     a quiet Delete under each Ready card, asked once; the video leaves HQ (its Drive original stays) */
  function delHtml(it) {
    var id = esc(it.id);
    if (state.delArm === it.id) return '<div class="eddelask"><p class="edq">Delete this video from Ready? It leaves HQ and won\'t come back. The original stays in Drive.</p>' +
      '<div class="edacts"><button type="button" class="fm-danger" data-pdelyes="' + id + '"' + (state.delBusy === it.id ? " disabled" : "") + ">" + (state.delBusy === it.id ? "Deleting…" : "Delete") + '</button><button type="button" class="copybtn" data-pdelno="' + id + '">Keep it</button></div></div>';
    return '<div class="edacts one eddel"><button type="button" class="fm-text" data-pdel="' + id + '">Delete</button></div>';
  }
  function delPost(id) {
    if (sample()) { state.delArm = ""; redrawHere(); postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    state.delBusy = id; redrawHere();
    return post("posts/delete", { name: id }).then(function (res) {
      var j = (res && res.j) || {};
      state.delBusy = ""; state.delArm = "";
      if (res && res.s === 200 && j.ok) { state.posts = null; loadPosts(); redrawHere(); return true; }
      redrawHere(); postErr(id, j.error || "Couldn't delete it. Nothing changed."); return false;
    }, function () { state.delBusy = ""; redrawHere(); postErr(id, "No connection. Nothing changed."); return false; });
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
  /* an edit HQ couldn't file goes into a group's bank (7 Dec 2026: posts/sort {name, group}) */
  function sortPost(id) {
    var group = state.sortPick[id];
    if (!group) { postErr(id, "Say what it is."); return Promise.resolve(false); }
    if (sample()) { postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    state.taking[id] = 1; patchPost(id);
    return post("posts/sort", { name: id, group: group }).then(function (res) {
      delete state.taking[id];
      if (res && res.s === 200 && res.j && res.j.ok) { state.bank = group; state.posts = null; loadPosts(); drawReady(); return true; }
      patchPost(id); postErr(id, (res && res.j && res.j.error) || "Couldn't move it. Nothing changed."); return false;
    }, function () { delete state.taking[id]; patchPost(id); postErr(id, "No connection. Nothing changed."); return false; });
  }
  /* Ready to post or Posted, whichever is on screen */
  function redrawHere() { if (state.sub === "post") drawReady(); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  /* one 401 is retried once after 600 ms, like HQ.getJSON: a phone sometimes drops the cookie on a single call */
  function dlPercent(d, it) {
    var total = Number(it.size) || 0, got = (Number(d.bytes) || 0) + (Number(d.part) || 0);
    var pc = total ? Math.floor(got * 100 / total) : Math.floor((Number(d.got) || 0) * 100 / (Number(it.chunks) || 1));
    return Math.max(0, Math.min(100, pc));
  }
  /* a piece read as it arrives, so the percentage moves inside a piece too (onBytes(bytes so far of this piece)) */
  function readBody(r, onBytes) {
    if (!onBytes || !r.body || !r.body.getReader) return r.arrayBuffer();
    var rd = r.body.getReader(), chunks = [], n = 0;
    return (function pump() {
      return rd.read().then(function (x) {
        if (x.done) { var out = new Uint8Array(n), o = 0; chunks.forEach(function (c) { out.set(c, o); o += c.length; }); return out.buffer; }
        chunks.push(x.value); n += x.value.length; onBytes(n); return pump();
      });
    })();
  }
  function fetchPiece(id, i, tries, re401, onBytes) {
    if (onBytes) onBytes(0);
    return fetch(api("posts/" + encodeURIComponent(id) + "/part/" + i), { credentials: "same-origin", cache: "no-store" }).then(function (r) {
      if (r.status === 404) throw new Error("gone");
      if (r.status === 401 && !re401) return new Promise(function (ok) { setTimeout(ok, 600); }).then(function () { return fetchPiece(id, i, tries, 1, onBytes); });
      if (r.status === 401) throw new Error("login");
      if (!r.ok) throw new Error("http");
      return readBody(r, onBytes);
    }).catch(function (e) { if (tries > 1 && e.message !== "gone" && e.message !== "login") return fetchPiece(id, i, tries - 1, 0, onBytes); throw e; });
  }
  /* the pieces one after another (one function answer each), put together and checked against size and sha256 */
  function download(id) {
    var it = postItem(id);
    if (!it) return;
    if (sample()) { postErr(id, "Sample: there is no video to download."); return; }
    var d = state.dl[id] = { phase: "loading", got: 0, bytes: 0, part: 0 }, parts = [], shown = -1;
    var moved = function (n) { d.part = n; var pc = dlPercent(d, it); if (pc !== shown) { shown = pc; patchPost(id); } };
    postErr(id, ""); patchPost(id);
    var i = 0;
    (function next() {
      if (i >= it.chunks) return Promise.resolve();
      return fetchPiece(id, i, 3, 0, moved).then(function (ab) { parts.push(ab); d.bytes += ab.byteLength; d.part = 0; d.got = ++i; moved(0); return next(); });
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
  /* A fresh tap (a share sheet needs one). 7 Dec 2026 (Luke: "when we download one it comes to our phones as a file we
     want it to save to camera roll"): iPhone -> the share sheet with the file, whose "Save Video" puts it in Photos; a
     failed or missing share sheet no longer quietly downloads a file (that went to Files) -- it says why and how, and
     "Download as a file instead" stays. Android -> a plain download (the Gallery / Photos shows the Download folder; its
     share sheet has no Save). A computer -> a plain download. */
  function phoneKind() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
    if (/Android/.test(ua)) return "android";
    return "computer";
  }
  function saveToPhone(id, plainOnly) {
    var d = state.dl[id];
    if (!d || !d.file) return;
    var f = d.file, kind = phoneKind();
    function asked() { state.dl[id] = { phase: "ask", file: f }; patchPost(id); }
    function note(t) { d.note = t; patchPost(id); }
    function plain() {
      var u = URL.createObjectURL(f), a = document.createElement("a");
      a.href = u; a.download = f.name || "video.mp4"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 120000);
      asked();
    }
    if (plainOnly || kind !== "ios") { plain(); return; }
    if (appSaves()) { appSave(id, f); return; }
    var can = false;
    try { can = !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] })); } catch (e) { can = false; }
    if (!can) { note("This browser can't save to your camera roll. Open HQ in Safari, then tap Save to camera roll."); return; }
    navigator.share({ files: [f] }).then(asked, function (e) {
      if (e && e.name === "AbortError") { note("Not saved. Tap Save to camera roll again, then Save Video."); return; }
      note("Your phone didn't open Save Video" + (e && e.name ? " (" + String(e.name) + ")" : "") + ". Tap Save to camera roll again.");
    });
  }
  /* 8 Dec 2026 (Luke: "i want it straight to the photos when we click it"). Inside the HQ iPhone app, iOS's share
     sheet offers only Save to Files (the app had no Photos permission), so the app saves the video itself: when it says
     it can (window.HQApp.saveVideo === true), the file goes to it in 2 MB pieces of base64
     ({type: "saveVideo", job, i, n, name, size, data}) and the app answers with the "hqapp" event
     {type: "videoSaved", job, ok, error}. Saved = marked saved at once (with its Undo), no question asked. An app
     without it (an older build) keeps the share sheet. */
  var APP_PIECE = 2 * 1024 * 1024, APP_WAIT_MS = 90000;
  function appSaves() {
    var A = typeof window !== "undefined" ? window.HQApp : null;
    return !!(A && A.platform === "ios" && A.saveVideo === true && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.hqApp);
  }
  function appSave(id, f) {
    var d = state.dl[id], job = String(id) + "." + Date.now(), n = Math.max(1, Math.ceil(f.size / APP_PIECE)), i = 0, done = false, timer = 0;
    function note(t) { var x = state.dl[id]; if (x) { x.note = t; x.saving = false; patchPost(id); } }
    function finish(ok, why) {
      if (done) return;
      done = true; clearTimeout(timer); window.removeEventListener("hqapp", answer);
      if (ok) { confirmSaved(id); return; }
      note("Not saved to Photos" + (why ? " (" + String(why).slice(0, 80) + ")" : "") + ". Tap Save to camera roll again.");
    }
    function answer(ev) { var m = ev && ev.detail; if (m && m.type === "videoSaved" && m.job === job) finish(m.ok === true, m.error); }
    function send() {
      if (done || i >= n) return;
      var r = new FileReader();
      r.onload = function () {
        var b64 = String(r.result || ""), c = b64.indexOf(",");
        try { window.webkit.messageHandlers.hqApp.postMessage({ type: "saveVideo", job: job, i: i, n: n, name: f.name || "video.mp4", size: f.size, data: c >= 0 ? b64.slice(c + 1) : b64 }); }
        catch (e) { finish(false, "the app didn't take it"); return; }
        i++; send();
      };
      r.onerror = function () { finish(false, "couldn't read the video"); };
      r.readAsDataURL(f.slice(i * APP_PIECE, (i + 1) * APP_PIECE));
    }
    if (d) { d.saving = true; d.note = "Saving to Photos…"; patchPost(id); }
    window.addEventListener("hqapp", answer);
    timer = setTimeout(function () { finish(false, "no answer from the app"); }, APP_WAIT_MS);
    send();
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
     server writes it under the login's name; once every platform is posted the edit moves to 3 Used.
     7 Dec 2026 (Accounts): the accounts ticked go together, {name, platforms}; "<edit>|<platform>" still marks one. */
  function markList(id) {
    var w = postWhere(id);
    if (w) return w.it.markable || [];
    var t = state.track, out = [];
    ((t && t.pages) || []).forEach(function (pg) { (pg.items || []).forEach(function (it) { if (it.edit === id) out = it.markable || []; }); });
    return out;
  }
  function markPosted(key) {
    key = String(key);
    var i = key.lastIndexOf("|"), one = i > 0 && /^(tiktok|instagram|youtube)$/.test(key.slice(i + 1));
    var id = one ? key.slice(0, i) : key, pls = one ? [key.slice(i + 1)] : markPicked(id, markList(id));
    state.markArm = "";
    if (!pls.length) { redrawHere(); return Promise.resolve(false); }
    if (sample()) { delete state.markSel[id]; redrawHere(); postErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
    state.marking = id; delete state.markSel[id]; redrawHere();
    return post("posts/posted", pls.length === 1 ? { name: id, platform: pls[0] } : { name: id, platforms: pls }).then(function (res) {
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
      if (state.sub === "post") { drawMain(); drawTop(); } else navBadges();
    }, function () { if (!state.track) { state.track = { error: "No connection. Try again in a moment." }; if (state.sub === "post") drawMain(); } });
  }
  /* ---------- Downloads (6 Dec 2026; netlify/lib/downloads.mjs) ----------
     Luke: "in the social farm page theres an option to add a download link i add it there and it instantly goes to the
     mac mini and begins downloading in the open torrent app on the desktop". A box in Make (beside the jobs, where work
     is sent to the Mac): paste a magnet link, Send to the Mac mini. HQ rings the doorbell and MagnetDown (the torrent
     app on the Mac's desktop) starts it within a second or two and reports back: each card shows the name, a progress
     bar, %, down and up speed, peers, seeds, time left and the state. Read every 3 s while one is open and Make is on
     screen, every 15 s otherwise. Stop asks first; Clear takes a finished one off the list. Files stay on the Mac.
     7 Dec 2026 (Luke: "once something finishes downloading we shouldn't seed it. change it to completed in HQ"):
     MagnetDown never seeds; a finished download is reported "done" and shows Completed (100%, its size). */
  var DL_WORDS = { waiting: "Waiting for the Mac", sent: "On the Mac · starting", downloading: "Downloading", seeding: "Seeding", paused: "Paused", done: "Completed", error: "Error", stopping: "Stopping…", stopped: "Stopped" };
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
    if (fin.length) h += '<details class="fold fmfin"' + (state.dlFinOpen ? " open" : "") + ' id="fmDlFin"><summary>Finished · ' + fin.length + '</summary><div class="edjobs">' + fin.map(dlCard).join("") + "</div></details>";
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
  /* the fold's count: "2 going" (downloading, seeding, waiting...), or nothing */
  function dlCountWords() {
    var d = state.dl2, n = d && Array.isArray(d.items) ? d.items.filter(function (x) { return DL_OPEN.indexOf(x.state) >= 0; }).length : 0;
    return n ? " · " + n + " going" : "";
  }
  function dlPatch() {
    makeActivityPatch();
    var a = $("fmDlApp"), l = $("fmDlList"), m = $("fmDlMsg");
    if (a) a.innerHTML = dlAppHtml();
    if (l) { var f = $("fmDlFin"); if (f) state.dlFinOpen = f.open; replaceHere(l, dlListHtml()); }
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

  /* ---------- Mac mini (8 Dec 2026; netlify/lib/machine.mjs) ----------
     Luke: "if it powercuts ... it turns back on itself and unlocks and all the things turn back on and it stores a log to
     the HQ app". A fold under Film downloads: a dot (heard from in the last 20 minutes or not), its last start and why,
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
  var FS_TABS = [["scheduled", "Scheduled"], ["posted", "Done"], ["failed", "Failed"], ["cancelled", "Cancelled"]]; /* Accounts v3: "Done" (a finished warm-up session is here too, not only posts) */
  var FS_WORD = { needs_caption: "Writing caption", scheduled: "Scheduled", in_progress: "Posting now", being_fixed: "Checking", posted: "Posted", verified: "Verified", completed: "Completed", not_visible: "Not visible", failed: "Failed", cancelled: "Cancelled", skipped: "Skipped" };
  var FK_WORD = { youtube: "YouTube", warm: "Warming", post: "Post", health: "Health check", stats: "Reading numbers", verify: "Checking it's live", story: "Story", profile: "Profile change", follow: "Follow", archive: "Archive", "delete": "Delete" };
  var FA_WORD = { warming: "Warming up", posting: "Posting", paused: "Paused", restricted: "Restricted", signed_out: "Signed out", wrong_account: "Wrong account", needs_setup: "Being set up", banned: "Banned", track_only: "Track only" };
  var FA_TONE = { warming: "s-warn", posting: "s-ok", paused: "s-warn", restricted: "s-bad", signed_out: "s-bad", wrong_account: "s-bad", needs_setup: "", banned: "s-bad", track_only: "" };
  /* Pamba round 2 (8 Dec 2026): the calendar's status filter, one colour per status group */
  var FS_GROUPS = [["scheduled", "Scheduled"], ["running", "In progress"], ["reported", "Reported"], ["posted", "Posted"], ["review", "Needs check"], ["failed", "Failed"], ["cancelled", "Cancelled"], ["removed", "Removed"]];
  var FS_GRP = { needs_caption: "scheduled", scheduled: "scheduled", in_progress: "running", being_fixed: "running", posted: "posted", verified: "posted", completed: "posted", not_visible: "failed", failed: "failed", cancelled: "cancelled", skipped: "cancelled" };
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
  function studioCard(r,c) {
    var pg=r.page, active=c && c.studio, disabled=state.fBusy ? " disabled" : "";
    if (!c || !pg || sample()) return "";
    var h='<section class="wscard"><h2 class="t-lbl">YouTube on Mac mini</h2>';
    if (!state.farm || state.farm.canManageStudio!==true) return h+'<p class="dmeta">Only the HQ owner can change YouTube publishing.</p></section>';
    if (!pg.tiktok) return h+'<p class="dmeta">Pair a TikTok account before switching Shorts.</p></section>';
    if (!active && (pg.warming || []).indexOf("tiktok")>=0) {
      var sources=(state.farm.accounts || []).filter(function(a){return a.page===c.page && a.platform==="tiktok" && a.status==="posting" && a.posted>0;});
      if (!state.farm.online || sources.length!==1) return h+'<p class="dmeta">The phone must confirm active TikTok posting before switching.</p></section>';
      h+='<p class="dmeta">The phone is posting. This page still shows an older warm-up flag. Only matching TikTok bookings can move to the Mac. Phone settings stay unchanged.</p>';
    }
    var access=(pg.access || {}).youtube || {}, observed=!active && c.studioCheck;
    var key=active ? active.channelId : access.channelId || "";
    var action=function(op,word) {return '<button type="button" class="copybtn" data-studioroute="'+op+'"'+disabled+'>'+esc(word)+'</button>';};
    h+='<p>From @'+esc(hOf(pg,"tiktok") || pg.tiktok)+' on TikTok to @'+esc(c.handle)+' on YouTube</p>';
    if (active) {
      h+='<p class="dmeta">'+(active.paused ? "Paused" : "Public Shorts after TikTok")+' · '+esc(key)+'</p><p class="dmeta">'+esc(active.scheduled)+' matching bookings at handover. Review earlier attempts separately.</p>';
      if (c.replacement && !active.paused) {
        h+='<p>The Mac verified <b>@'+esc(c.replacement.handle)+'</b> through the YouTube API. Only future bookings will follow this channel. Older jobs stay with their original channel for review.</p>'+
          '<label class="fmfld">New YouTube channel ID<input id="nextChannelId" autocomplete="off" maxlength="24"></label>'+
          action("replace","Switch future posts to @"+esc(c.replacement.handle));
      }
      h+=active.paused ? action("resume","Resume Shorts") : action("pause","Pause Shorts");
    } else {
      if (access.state==="lost") return h+'<p class="dmeta">Restore YouTube access before moving Shorts.</p></section>';
      if ((pg.warming || []).indexOf("youtube")>=0) return h+'<p class="dmeta">YouTube is still warming up.</p></section>';
      if (observed) {
        h+='<p class="dmeta">The Mac checked this channel at '+esc(fTime(observed.at))+' with '+esc(observed.role)+' access. Enter the YouTube channel ID within 10 minutes to confirm. Public Shorts will follow new TikTok posts.</p>';
      } else if (access.state==="waiting") {
        return h+'<p class="dmeta">Connect this channel to the YouTube API on the Mac mini, then refresh Accounts.</p></section>';
      } else h+='<p class="dmeta">New work and matching future bookings move to this Mac. Public Shorts follow a confirmed TikTok within the posting window. Earlier attempts stay on their original route.</p>';
      h+='<label class="fmfld">Verified YouTube channel ID<input id="studioChannelId" autocomplete="off" maxlength="24" value="'+esc(key)+'"></label>';
      h+=action("enable",observed ? "Confirm and move public Shorts to Mac mini" : "Move public Shorts to Mac mini");
    }
    return h+"</section>";
  }
  function publicReceipt(light,now) {
    return !!(light && Number.isSafeInteger(light.verifiedAt) && light.verifiedAt>0 &&
      light.verifiedAt<=now && /^[a-zA-Z0-9_-]{11}$/.test(light.videoId||""));
  }
  function connectionLabel(c) {
    if (!c || !c.studio) return "Channel not paired";
    if (c.studio.paused) return "Publishing paused";
    if (c.light && /^(access|lost|reconnect|paused|offline)$/.test(c.light.state)) return "Check connection";
    return c.api==="ready" ? "API connected" : c.api==="check" ? "Check API access" : "Awaiting API check";
  }
  // A phone can have a free slot that leaves little time for YouTube.
  // Show the nearest affected TikTok only. This never changes the calendar,
  // authorises a transfer or marks an account disconnected.
  function youtubeTiming(c,f) {
    var y=f && f.youtube, hours=y && /^(\d\d:\d\d) to (\d\d:\d\d)$/.exec(y.pushWindow);
    if (!hours || !Number.isFinite(f.now) || y.error || !Array.isArray(y.rows) || !c.studio || c.studio.paused) return "";
    var zone="Europe/Dublin", clock=new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    var first, when;
    function mins(hm){return Number(hm.slice(0,2))*60+Number(hm.slice(3));}
    y.rows.forEach(function(r){
      if (!r || r.kind!=="youtube" || r.account!==c.id || r.status!=="scheduled" ||
          !r.yt || r.yt.review || r.yt.by!=="Mac Mini" || !Array.isArray(r.after)) return;
      r.after.forEach(function(p){
        if (!p || p.platform!=="tiktok" || p.status!=="scheduled" || !Number.isSafeInteger(p.at) ||
            p.at<=f.now || p.at>8640000000000000 || (first && p.at>=first)) return;
        var hm=clock.format(p.at);
        // An advisory in the final 15 minutes. The actual publishing window stays unchanged.
        if (mins(hours[2])-mins(hm)<15) {first=p.at;when=hm;}
      });
    });
    if (!first) return "";
    var day=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",timeZone:zone}).format(first);
    var timing=when>hours[2] ? "falls outside the YouTube window ending at " : "leaves little time for YouTube before the cutoff at ";
    return '<p class="edwarn dmeta" data-yt-timing>TikTok on '+esc(day)+' at '+esc(when)+' '+timing+esc(hours[2])+' Dublin. Check Calendar for an earlier time.</p>';
  }
  function ytPerformance(id,rows,now) {
    var recent=rows.filter(function(r){
      var y=r.yt||{}, at=y.publishedAt||y.uploadedAt;
      return r.account===id && r.status==="posted" && y.publicCheck==="confirmed" && !y.review &&
        /^https:\/\/www\.youtube\.com\/shorts\/[\w-]{11}$/.test(y.url||"") && at && at<=now && now-at<=21*86400000;
    });
    if(!recent.length)return '<p class="dmeta">Waiting for the first confirmed Short.</p>';
    var list=recent.filter(function(r){var y=r.yt;return y.publishedAt && y.stats &&
      Number.isSafeInteger(y.stats.views) && y.stats.views>=0 && y.stats.readAt>=y.publishedAt && y.stats.readAt<=now;})
      .sort(function(a,b){return b.yt.publishedAt-a.yt.publishedAt;});
    var h='<details class="wscard yt-counts"><summary>Shorts performance <span>'+list.length+' of '+recent.length+' measured</span></summary>'+
      '<p class="dmeta">Last 21 days · Counts checked for nine days after publication. A dash means no reading within an hour of that milestone.</p>';
    if(!list.length)h+='<p class="dmeta">Waiting for the first verified view count.</p>';
    list.forEach(function(r){
      var y=r.yt,s=y.stats,mark=y.measures||{};
      var late=now-s.readAt>7200000 && now-y.publishedAt<9*86400000;
      h+='<div class="yt-result"><div><a class="fm-text" target="_blank" rel="noopener noreferrer" href="'+esc(y.url)+'">'+
        esc(ytLabel(r))+'</a><p class="dmeta">'+esc(dayWord(fDay(y.publishedAt))+" "+fTime(y.publishedAt))+' · <b>'+esc(fNum(s.views))+
        ' views</b></p><p class="dmeta">Read '+esc(dayWord(fDay(s.readAt))+" "+fTime(s.readAt))+
        (late?' <strong>Check overdue</strong>':'')+'</p></div><div class="yt-marks">'+
        ["24h","72h","7d"].map(function(k){return '<span>'+k+' <b>'+(mark[k]?esc(fNum(mark[k].views)):"—")+'</b></span>';}).join("")+
        '</div></div>';
    });
    return h+'</details>';
  }
  function ytCardHtml(r) { return ytCardMain(r) + ytPhoneCard(r); }
  function ytCardMain(r) {
    var c = ytChan(r.id), L = c && c.light;
    var control=studioCard(r,c);
    if (c && c.studioCheck && !c.studio && control) return control;
    if (c && c.studio) {
      var proof = publicReceipt(L,state.farm.now) ?
        '<p><a class="copybtn" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/shorts/' + esc(L.videoId) + '">Last public Short ↗</a> · ' + esc(dayWord(fDay(L.verifiedAt)) + " " + fTime(L.verifiedAt)) + '</p>' : "";
      var seen = L && L.checkedAt ? " · Mac checked in " + dayWord(fDay(L.checkedAt)) + " " + fTime(L.checkedAt) : "";
      return control+'<section class="wscard ytcard"><h2 class="t-lbl">YouTube API</h2><p class="ytlight"><i class="fmhd s-' +
        esc(r.tone) + '" aria-hidden="true"></i><b>' + esc(r.pill) + '</b></p><p>' + esc(r.needs || r.line) + '</p>' + proof + youtubeTiming(c,state.farm) +
        '<p class="dmeta">' + esc(connectionLabel(c)) + ' · ' + esc(c.today || 0) + ' uploaded today' + esc(seen) + '</p><p class="dmeta">After TikTok · 08:00 to 23:30 Irish time · at least 10 minutes apart · up to three per day.</p></section>'+ytPerformance(r.id,ytRows(),state.farm.now);
    }
    return control+'<section class="wscard ytcard"><h2 class="t-lbl">YouTube</h2><p>'+esc(r.needs || r.line)+
      '</p>'+ (r.page ? upLines(r.page,"youtube") : "") +'</section>'+
      '<section class="wscard"><h2 class="t-lbl">Channel health</h2>'+ytHealthHtml(c)+'</section>';
  }
  /* 23 Dec 2026 (Luke: "integrate it to the farm in the same way"): the owner puts this niche's channel on an iPhone.
     The @ can be changed here: it is the channel signed in on that phone. The Mac then stops uploading for it. */
  function ytPhoneCard(r) {
    var f = state.farm, phs = f && !f.error && f.phones || [];
    if (sample() || !r.page || r.farm || r.neverFarm || !phs.length || f.canManageStudio !== true) return "";
    var d = state.ytp && state.ytp.id === r.id ? state.ytp : {}, sib = (f.accounts || []).filter(function (a) { return a.page === r.page.id && a.phone; })[0];
    var h = d.handle != null ? d.handle : r.handle, cur = d.phone != null ? d.phone : sib ? sib.phone : "";
    return '<section class="wscard"><h2 class="t-lbl">Run it on an iPhone</h2><p class="dmeta">The phone warms the channel up for 7 days, then posts its Shorts after TikTok. The Mac stops uploading for this niche.</p>' +
      '<label class="fmfld">Channel signed in on that iPhone<span class="fmat">@<input type="text" id="ytpHandle" data-ytp="handle" maxlength="31" autocapitalize="none" autocomplete="off" spellcheck="false" value="' + esc(h) + '"></span></label>' +
      '<label class="fmfld">iPhone<select id="ytpPhone" data-ytp="phone"><option value="">Choose a phone</option>' + phs.map(function (p) {
        return '<option value="' + esc(p.udid) + '"' + (p.udid === cur ? " selected" : "") + ">" + esc((p.name || "iPhone") + (p.model ? " · " + p.model : "")) + "</option>"; }).join("") + "</select></label>" +
      '<div class="edacts"><button type="button" class="copybtn" data-ytphone="on"' + (state.fBusy ? " disabled" : "") + ">Run YouTube on this iPhone</button></div></section>";
  }
  function ytRowHtml(r, oneAcc, inAgenda) {
    var y = r.yt || {}, out = calOutcome(r);
    var tone = out === "published" ? "s-ok" : out === "failed" ? "s-bad" : out === "review" || y.over ? "s-warn" : "";
    var word = out || r.status !== "scheduled" ? calWord(r) : y.over ? "Next day" : y.by === "Mac Mini" ? calFollow(r) : "After TikTok and Instagram";
    var h = '<li class="fmsrow fmyt s-' + esc(r.status) + " g-" + calGroup(r) + '"><div class="fmsrh"><time>' + (r.at ? esc(fTime(r.at)) : "—") + "</time> <b>YouTube</b>" + (oneAcc ? "" : " · " + esc(fAcc(r.account))) +
      ' <span class="fmpill ' + tone + '">' + esc(word) + "</span>" + (y.url ? ' <a class="fm-text" href="' + esc(y.url) + '" target="_blank" rel="noopener">Open ›</a>' : "") + "</div>";
    var detail = r.status === "posted" && y.uploadedAt ? "Uploaded " + fTime(y.uploadedAt) : out === "failed" || out === "review" || calWaitingOnFailure(r) ? "" : statusWords(y.text,"Awaiting YouTube confirmation");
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
    var awaitingFarm=!state.farm||state.farm.error;
    if (j) {
      state.farm = j;
      state.farmAsOf = Date.now();
      state.farmStale = false;
    } else if (state.farm && !state.farm.error) state.farmStale = true;
    else state.farm = { error: why || "Couldn't read the farm." };
    if (state.sub==="post" && state.posts && awaitingFarm && !state.up && !state.cal) drawReady();
    nowPatch();
    if (state.sub === "sched" && state.farm && !state.farm.error && (state.fEdit || state.fMove || state.fOpt) && !state.fBusy && !state.fMsg && !state.farmStale) {
      // A late background response must not erase a field being typed.
      if (document.querySelector("#fmFarmBody form:is([data-fmcapform],[data-fmmoveform],[data-fmoptform])")) return;
    }
    farmPatch();
  }
  function loadFarm() {
    return once("farm/overview").then(function (res) {
      farmUpdate(res && res.s === 200 && res.j || null, res && res.j && res.j.error);
    }, function () { farmUpdate(null, "No connection. Try again in a moment."); });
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
  function farmPatch() {
    var m = $("fmFarmBody");
    if (m && (state.sub === "farm" || state.sub === "sched" || state.sub === "phones")) {
      var active = document.activeElement, keep, summary;
      if (state.sub === "sched") scheduleFields(m);
      if (state.sub === "sched" && active && active.closest && active.closest(".cs-calendar")) {
        var event = active.closest("[data-csevent]");
        if (event && active.tagName === "SUMMARY") summary = event.getAttribute("data-csevent");
        keep = ["data-fmcapedit","data-fmmove","data-fmopt","data-fmsday","data-fmstab","data-csfocus","data-csphone","data-csday","data-csplat","data-cstools","data-csneeds","data-fmsnav","data-fmsview","data-fmsfilter","data-fsacc","data-csdate"].find(function(k) { return active.hasAttribute(k); });
      }
      var cq = ccHold();
      replaceHere(m, farmBodyHtml());
      ccBack(cq);
      if (state.sub === "sched") restoreFields(m);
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
      (f.lastSync ? "Last heard " + esc(mcAgo(f.lastSync, f.now || Date.now())) + "." : "farm-link on the Mac mini hasn't checked in yet.") + " Times are " + esc(fz().replace("_", " ")) + " time.</p>";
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
    h += '<div class="fmtwrap"><table class="fmstats fmvtab"><thead><tr><th>Posted</th><th>Account</th><th>Views</th><th>Likes</th><th>Comments</th><th>Shares</th><th>Saves</th></tr></thead><tbody>' + vids.map(function (r) {
      var s = r.stats || {}, isOut = out && out.id === r.id, when = r.postedAt || r.at;
      var c = function (k) { return "<td>" + (s[k] == null ? "—" : esc(fNum(s[k]))) + "</td>"; };
      return '<tr class="' + (isOut ? "fmout" : "") + '"><td>' + (r.postUrl ? '<a href="' + esc(r.postUrl) + '" target="_blank" rel="noopener">' + esc(dayWord(fDay(when))) + "</a>" : esc(dayWord(fDay(when)))) +
        (isOut ? ' <span class="fmpill s-acc">Outlier</span>' : "") + (r.removed ? ' <span class="fmpill">' + (r.removed === "archive" ? "Archived" : "Deleted") + "</span>" : "") + "</td><td>" + esc(fAcc(r.account)) + "</td>" + c("views") + c("likes") + c("comments") + c("shares") + c("saves") + "</tr>";
    }).join("") + "</tbody></table></div></section>";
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
    h += '<p class="dmeta">' + esc(w.sessionsPerDay) + " sessions a day, " + esc(w.minMinutes) + "–" + esc(w.maxMinutes) + " minutes each. Likes from day " + esc(w.likesFromDay) + ".</p>";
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
    /* 11 Dec 2026 (Luke: "do how often (one post every 1 days) it should give us the option to change posts amount too like
       2 posts every x or 3 posts every x"): one control, "[N] posts every [X] days" (netlify/lib/farm.mjs paceOf) */
    var pc = paceOf(p);
    h += '<div class="fmrow fmpace fmevery"><b>How often</b><label><span class="vh">Posts </span>' + paceSel("posts", pc.posts, 1, 3) + "</label><span>" + (pc.posts === 1 ? "post" : "posts") + " every</span><label><span class=\"vh\">Days </span>" +
      paceSel("everyDays", pc.everyDays, 1, 30) + "</label><span>" + (pc.everyDays === 1 ? "day" : "days") + "</span></div>";
    h += '<p class="dmeta fmpacesay">' + esc(paceWords(p)) + ".</p>";
    if (pc.first10 != null) h += '<p class="dmeta edsmall">An older setting: ' + esc(pc.first10) + " a day in its first 10 posting days. Changing How often drops that.</p>";
    h += '<p class="ednote edsmall">A new account warms for its first week (no likes or saves on days 1 and 2), then posts once a week. Each post goes out at a random minute inside the posting windows, spread over the days, 30 minutes apart on one phone, never after 23:40, Irish time. No account ever posts more than 3 a day.</p>';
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
    var nextPost = function (id) { return sched.filter(function (r) { return r.account === id && r.kind === "post" && (r.status === "scheduled" || r.status === "needs_caption") && r.at; }).sort(function (a, b) { return a.at - b.at; })[0] || null; };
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
    rows.forEach(function (r, i) { r.i = i; accFacts(r, phones, nextPost(r.id), now); });
    var rank = { bad: 0, warn: 1, ok: 2, neu: 3 };
    return rows.sort(function (a, b) { return rank[a.tone] - rank[b.tone] || a.i - b.i; });
  }
  /* a row's pill, who runs it, its one line and what happens next */
  function accFacts(r, phones, np, now) {
    var a = r.farm, pl = r.platform;
    r.app = AV_WORD[pl] || pl; r.neverFarm = NEVER_FARM.indexOf(normH(r.handle)) >= 0 || NEVER_FARM.indexOf(normH(String(r.id || "").split(":")[1])) >= 0; r.next = null; r.needs = ""; r.line = "";
    if (a) {
      var warm = a.status === "warming" || a.status === "needs_setup", ph = a.phone ? phones[a.phone] : null;
      r.tone = { "s-ok": "ok", "s-warn": "warn", "s-bad": "bad" }[FA_TONE[a.status] || ""] || "neu";
      r.pill = a.status === "warming" ? "Warming up · day " + (a.warmDay || 0) + " of " + (a.warmDaysNeeded || 7) : FA_WORD[a.status] || a.status;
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
      var ac = (r.page && r.page.access && r.page.access.youtube) || {state:"waiting"};
      var channel=ytChan(r.id), studio=channel && channel.studio, lt=channel && channel.light;
      r.runner=studio ? "Mac mini · YouTube API" : "YouTube";
      r.tone="warn"; r.pill="Check channel"; r.line="Pair the channel to enable public Shorts after TikTok.";
      if (studio || r.page && r.page.macShorts) {
        var signal=studio && lt && lt.reason ? lt : null;
        r.pill=signal ? statusWords(signal.text,"Needs review") : "Checking YouTube";
        r.tone=signal ? signal.tone : "warn";
        r.line=signal ? statusWords(signal.reason,"Check the YouTube connection in Accounts.") : "Waiting for a fresh channel check.";
        if (studio && studio.paused) {r.tone="warn";r.pill="Paused";r.line="Public Shorts are paused.";}
        else if (channel && channel.api==="check" && r.tone!=="bad") {
          r.tone="warn";r.pill="Check API access";r.line="Verify this channel on the Mac mini before publishing.";
        }
        if (signal && signal.state==="first" && connectionLabel(channel)==="API connected") {
          r.pill="First Short pending";r.line="Waiting for the first confirmed public Short.";
        }
        if (signal && signal.state==="blocked" && connectionLabel(channel)==="API connected") {
          r.pill="Upload on hold";
          r.line=statusWords(signal.reason);
        }
        if (r.tone==="ok" && connectionLabel(channel)!=="API connected") {
          r.pill="Check API access";r.tone="warn";r.line="Waiting for a fresh channel check.";
        } else if (r.tone==="ok" && !publicReceipt(lt,now)) {
          r.pill="Awaiting confirmation";r.tone="warn";r.line="Waiting for a confirmed public Short.";
        }
      } else if (channel && channel.studioCheck && ac.state==="waiting") {
        r.pill="Confirm in Accounts";r.line="The owner can confirm the channel ID.";
      }
      if(ac.state==="lost" || lt && lt.state==="lost") {
        r.tone="bad";r.pill="Check access";r.line="Check channel access before publishing.";
      }
      r.needs=r.tone==="ok" || r.pill==="First Short pending" && connectionLabel(channel)==="API connected" ? "" : r.line;
    } else if (r.tracked) {
      var st = r.desk ? String(r.desk.status || "") : "";
      r.tone = st === "banned" || st === "restricted" ? "bad" : st === "paused" ? "warn" : "neu";
      r.pill = r.tone === "neu" ? "Tracked by hand" : st.charAt(0).toUpperCase() + st.slice(1);
      r.runner = r.runBy || "By hand"; r.line = "Numbers only: it gets no videos from HQ";
    } else {
      r.tone = "neu"; r.pill = r.notReady ? "Not ready for posts yet" : "Posted by hand"; r.runner = r.runBy || "By hand";
      r.line = r.neverFarm ? "A main account: never on the iPhone farm" : "Not on a phone: download from the Library and post it yourself";
    }
    /* Accounts v3: the health a person set by hand (restricted, banned, paused) shows on the row and on Home */
    var hs = r.desk ? String(r.desk.status || "") : "";
    if (hs === "banned" || hs === "restricted") { r.tone = "bad"; if (!a) r.pill = hs === "banned" ? "Banned" : "Restricted"; if (!r.needs) r.needs = "Marked " + hs + " by hand."; }
    else if (hs === "paused" && !a && !r.tracked && r.tone !== "bad") { r.tone = "warn"; r.pill = "Paused"; }
    var iss = (r.up && r.up.issues) || [];
    if (iss.length) { var worst = iss.filter(function (i) { return i.tone === "bad"; })[0] || iss[0]; r.tone = worst.tone === "bad" ? "bad" : r.tone === "bad" ? "bad" : "warn"; if (!r.needs) r.needs = statusWords(worst.label) + "."; }
    if (pl==="youtube" && studio && r.tone!=="ok" && r.pill==="Verified working") r.pill="Needs review";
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
    if (!t) return '<span class="actrend dmeta">No recent views to compare</span>';
    return '<span class="actrend"><b>+' + esc(fNum(t.gain)) + "</b> views in 7 days" + (t.dir ? ' <small class="tr-' + t.dir + '">' + (t.dir === "up" ? "↑ up from " : t.dir === "down" ? "↓ down from " : "→ level with ") + esc(fNum(t.prev)) + " the week before</small>" : "") + "</span>";
  }
  function accRowHtml(r, inNiche) {
    var id = esc(r.id), posts = r.styles.map(famWord).filter(Boolean).join(", ");
    /* inside a niche the heading already says what it posts and which accounts share its videos */
    var meta = inNiche === true ? "" : (posts ? "Posts " + posts : r.page && r.page.notSet ? (ownNiche(r.page) || NOTSET_WORD) : r.tracked ? "" : "What it posts isn't set yet") + (r.sameAs.length ? (posts || !r.tracked ? " · " : "") + "same videos as " + mateWords(r.sameAs) : "");
    var place = r.farm ? placeOfAcc(r.id) || (r.farm.phone ? "iPhone not reporting" : "No phone yet") : "";
    var pace = r.farm && !r.farm.trackOnly && r.farm.posting && r.farm.status === "posting" ? (r.farm.posting.on === false ? "Posting is off" : paceWords(r.farm.posting)) : "";
    var next = r.next ? "Next: " + r.next.word.toLowerCase() + " " + whenWord(r.next.at) : r.line;
    /* 23 Dec 2026 (Farm tidy): the whole row opens the account; Post a video is the first button on its page */
    return '<article class="acrow t-' + r.tone + '"><button type="button" class="acmain" data-fmacc="' + id + '" aria-label="Open ' + esc((place ? place + ", " : "") + "@" + r.handle + " on " + r.app) + '">' +
      '<span class="acname">' + appTag(r) + (place ? "<b>" + esc(place) + '</b><small class="achandle">@' + esc(r.handle) + "</small>" : "<b>@" + esc(r.handle) + "</b>") + "</span>" +
      '<span class="acstat"><span class="fmpill s-' + r.tone + '">' + esc(r.pill) + "</span></span>" +
      '<span class="acwho">' + (r.farm || r.platform === "youtube" ? trendHtml(r.id) : '<span class="dmeta">' + esc(r.runner === "By hand" ? "Run by hand" : "Run by " + r.runner) + "</span>") + "</span>" +
      '<span class="acnext dmeta">' + esc(next) + (pace ? "<small>" + esc(pace) + "</small>" : "") + "</span>" +
      (meta ? '<span class="acposts dmeta">' + esc(meta) + "</span>" : "") +
      (r.needs && r.needs!==r.line ? '<span class="acneed">' + esc(r.needs) + "</span>" : "") + '<i class="acgo" aria-hidden="true">›</i></button></article>';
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
    h += '<p class="dmeta edsmall">Paired Shorts use the YouTube API after TikTok is confirmed. Connect the channel before scheduling.</p>';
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
    if (pl === "youtube") h += '<p class="dmeta edsmall">Paired Shorts use the YouTube API after TikTok is confirmed. Connect the channel before scheduling.</p>';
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
  function ownNiche(p) { var n = p && p.notSet && typeof p.name === "string" ? p.name.trim() : ""; return n && n.charAt(0) !== "@" ? n : ""; }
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
  function phoneCheckHtml(pg) {
    if (!journalGroup(pg) || !state.farm || state.farm.canManageStudio !== true ||
        !lockedOf(pg).includes("stock") || !pg.tiktok || !pg.instagram || !pg.youtube) return "";
    var flags=(pg.warming||[]).filter(function(pl){return FARM_PL.indexOf(pl)>=0;});
    if (!flags.length) return "";
    var channel=ytChan(aid("youtube",pg.youtube));
    if (!channel || !channel.studio || channel.studio.paused || channel.source!==aid("tiktok",pg.tiktok)) return "";
    var label=flags.map(function(pl){return AV_WORD[pl];}).join(" and ");
    var proof={page:pg.id,source:channel.source,instagram:aid("instagram",pg.instagram),
      youtube:pg.youtube,channelId:channel.studio.channelId,warming:flags};
    return '<div class="edq"><p>Calendar still shows '+esc(label)+' as warming up. Verify recent posts to update Calendar.</p>'+
      '<div class="edacts"><button type="button" class="copybtn" data-phoneproof="'+esc(JSON.stringify(proof))+'"'+
      (state.fBusy?" disabled":"")+'>Verify phones</button></div></div>';
  }
  function nicheHtml(n, rows) {
    var mine = AV_PL.map(function (x) { return [x[0], rows.filter(function (r) { return r.set === n.id && r.platform === x[0]; })[0] || null]; });
    var have = mine.filter(function (m) { return m[1]; }).length;
    return '<section class="acniche' + (n.missing.length ? " acniche-miss" : "") + '" aria-label="' + esc("Niche: " + n.name) + '"><h3 class="acnichet"><b>' + esc(n.name) + '</b><small class="dmeta">' +
      (have === 3 ? "TikTok · Instagram · YouTube" : have + " of 3 accounts") + "</small></h3>" + phoneCheckHtml(n.page) +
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
    var rows = allRows(), tab = state.alTab || "all", su = state.setup;
    var shown = tab === "all" ? rows : rows.filter(function (r) { return r.platform === tab; });
    var chips = '<div class="fmfilt acfilt" role="group" aria-label="App">' + [["all", "All"]].concat(AV_PL).map(function (x) {
      var n = x[0] === "all" ? rows.length : rows.filter(function (r) { return r.platform === x[0]; }).length;
      return x[0] !== "all" && !n ? "" : '<button type="button" class="copybtn' + (tab === x[0] ? " on" : "") + '" data-alpl="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + esc(x[1]) + " · " + n + "</button>";
    }).join("") + "</div>";
    var h = farmLight(f) + farmMsgHtml();
    h += state.addAcc ? addAccHtml() : '<div class="achead">' + chips + '<span class="acheadbtns"><button type="button" class="copybtn" data-acview="activity">Activity</button><button type="button" class="sendbtn acaddbtn" data-acaddopen="1">+ Add account</button></span></div>';
    if (!state.addAcc && tab === "all" && rows.length) h += '<p class="dmeta acnichenote">The phones post TikTok and Instagram. Each YouTube account shows who handles Shorts.</p>';
    if (su && su.error) h += '<p class="ednote edwarn">' + esc(su.error) + "</p>";
    if (!rows.length) h += '<div class="wscard"><p>' + (su ? "No account yet. Add your first TikTok, Instagram or YouTube account." : "Loading the accounts…") + "</p></div>";
    else h += '<div class="aclist">' + (state.addAcc ? "" : '<p class="achdr" aria-hidden="true"><span>Account</span><span>Status</span><span>Views</span><span>Next</span></p>') + (tab === "all" ? nichesHtml(rows, su && !su.error ? su.pages : []) : shown.map(accRowHtml).join("")) + "</div>";
    if (!state.addAcc && (tab === "all" || tab === "youtube")) h += channelSummaryHtml(f);
    return h + videosHtml(f) + '<p class="ednote edsmall">The phones handle TikTok and Instagram, and YouTube where you put it on a phone. The Mac handles connected YouTube Shorts.</p>';
  }
  // The publisher pulse reports access separately from the result of a transfer.
  // Never infer that a video is public from access, a due time, or a link alone.
  function channelSummaryHtml(f) {
    var channels = f && f.youtube && f.youtube.channels;
    if (!Array.isArray(channels) || !channels.length) return "";
    var connected=channels.filter(function(c){return connectionLabel(c)==="API connected";}).length;
    function priority(c) {
      var l=c.light || {};
      if (l.tone==="bad" || connectionLabel(c)!=="API connected") return 0;
      if (l.state==="first") return 2;
      if (l.tone==="ok" && publicReceipt(l,f.now)) return 3;
      return 1;
    }
    var list=channels.slice().sort(function(a,b){return priority(a)-priority(b);});
    return '<section class="wscard yt-summary" aria-label="YouTube publishing"><h2 class="t-lbl">YouTube publishing</h2>'+
      '<p class="lyline">'+connected+' of '+list.length+' channels connected to the API</p><ul class="lylist">'+
      list.map(function(c){
        var l=c.light||{}, status=connectionLabel(c), connected=status==="API connected";
        var confirmed=publicReceipt(l,f.now);
        var held=l.state==="blocked", reason=held ? statusWords(l.reason) : "";
        var text=!connected ? status : held ? "Upload on hold" :
          l.state==="first" ? "First Short pending" : l.tone==="ok" && confirmed ? "Public Short confirmed" :
          l.tone==="ok" ? "Awaiting confirmation" : statusWords(l.text,"Needs review") || "Needs review";
        var warning=l.tone!=="ok" || !connected || !confirmed;
        var tone=l.tone==="bad"?"s-bad":warning?"s-warn":"s-ok";
        if (!reason && l.tone!=="ok" && l.state!=="first" && l.state!=="blocked" && c.studio) reason=statusWords(l.reason);
        var detail=confirmed?"Last public Short "+dayWord(fDay(l.verifiedAt))+" "+fTime(l.verifiedAt):"";
        if (l.checkedAt) detail+=(detail?" · ":"")+"Checked "+whenWord(l.checkedAt);
        return '<li class="lyrow"><div class="lytext"><button class="fm-text" type="button" data-fmacc="'+esc(c.id)+'">@'+esc(c.handle)+
          '</button> <small class="dmeta">'+esc(connected?status:"")+'</small>'+
          (reason ? '<p class="lywhy">'+esc(reason)+'</p>' : "")+
          youtubeTiming(c,f)+(detail ? '<p class="dmeta">'+esc(detail)+'</p>' : "")+
          '</div><span class="fmpill '+tone+'">'+esc(text)+'</span></li>';
      }).join("")+'</ul><p class="dmeta edsmall">Each paired Short waits for its TikTok. A public result requires confirmation from YouTube and HQ.</p></section>';
  }
  function accTabsHtml(tabs, cur) {
    return '<div class="fmseg actabs" role="tablist" aria-label="Account">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === cur) + '" data-actab="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>";
  }
  function accVideosHtml(r) {
    var posts = r.styles.map(famWord).filter(Boolean).join(", ");
    return '<section class="wscard"><h2 class="t-lbl">Videos</h2><p>' + (posts ? "Posts <b>" + esc(posts) + "</b>" : r.page && r.page.notSet ? esc(ownNiche(r.page) || NOTSET_WORD) : "What it posts isn't set yet") + (r.sameAs.length ? " · the same videos as " + esc(mateWords(r.sameAs)) : " · its own videos") + ".</p>" +
      '<div class="edacts"><button type="button" class="copybtn" data-actab="settings">Change</button></div></section>';
  }
  function accOverviewHtml(r, d) {
    var a = d && d.account ? d.account : r.farm, h = "";
    if (a) {
      var w = a.warming || {}, warm = a.status === "warming" || a.status === "needs_setup", need = Number(w.daysNeeded != null ? w.daysNeeded : a.warmDaysNeeded) || 0, day = Math.min(Number(a.warmDay) || 0, need);
      h += '<section class="wscard acnextc"><h2 class="t-lbl">What happens next</h2>';
      h += "<p><b>" + (r.next ? esc(r.next.word) + " " + esc(whenWord(r.next.at)) : a.trackOnly ? "Nothing: track only" : a.paused || a.autoPaused ? "Nothing: posting is paused" : "Nothing planned yet") + "</b></p>";
      if (warm && need) h += '<p class="dmeta">Warm-up day ' + esc(day) + " of " + esc(need) + ' · posting starts after it</p><div class="acbar" role="img" aria-label="Warm-up day ' + esc(day) + " of " + esc(need) + '"><i style="width:' + Math.round(day / need * 100) + '%"></i></div>';
      else if (!a.trackOnly) h += '<p class="dmeta">' + esc(a.scheduled || 0) + " scheduled · " + esc(a.posted || 0) + " posted" + (a.lastPost ? " · last post " + esc(dayWord(fDay(a.lastPost))) : "") + "</p>";
      /* 11 Dec 2026: how often, in plain words ("2 posts every 3 days") */
      if (!a.trackOnly && a.posting) h += '<p class="dmeta acpace">Posts ' + esc(paceWords(a.posting)) + (a.posting.on === false ? " (posting is off)" : "") + ' <button type="button" class="fm-text" data-actab="settings">Change</button></p>';
      if (a.health) h += '<p class="dmeta">Health check ' + esc(dayWord(fDay(a.health.at))) + " " + esc(fTime(a.health.at)) + ": " + esc(statusWords(a.health.text || a.health.status)) + "</p>";
      h += '<div class="edacts"><button type="button" class="copybtn" data-actab="schedule">Its schedule</button><button type="button" class="copybtn" data-actab="activity">What the phone did</button></div></section>';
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
      if (posts.length) h += '<div class="fmtwrap"><table class="fmstats"><thead><tr><th>Post</th><th>Views</th><th>Likes</th><th>Comments</th><th>Shares</th><th>Saves</th><th>Still watching at the end</th></tr></thead><tbody>' + posts.map(function (x) {
        var s = x.stats;
        return "<tr><td>" + (x.postUrl ? '<a href="' + esc(x.postUrl) + '" target="_blank" rel="noopener">' + esc(x.day || "") + "</a>" : esc(x.day || "")) + (x.verified === "verified" ? ' <span class="fmpill s-ok">Verified</span>' : "") + "</td><td>" + esc(fNum(s.views)) + "</td><td>" + esc(fNum(s.likes)) + "</td><td>" + esc(fNum(s.comments)) + "</td><td>" + esc(fNum(s.shares)) + "</td><td>" + esc(fNum(s.saves)) + "</td><td>" + (s.retentionEnd != null ? esc(s.retentionEnd) + "%" : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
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
    if (r.platform === "youtube" && same !== cur) h += '<p class="dmeta edsmall">Check the YouTube connection again after moving the channel.</p>';
    /* 8 Dec 2026 (Luke: "we need to remove posts a day not set"): no Videos a day box; YouTube follows the farm */
    if (r.platform === "youtube" && !r.farm) h += '<p class="dmeta edsmall">Paired Shorts go public through the API only after a confirmed TikTok, up to three a day.</p>';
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
    if (r.farm && !arm && r.platform === "youtube") h += state.farm && state.farm.canManageStudio === true ? '<div class="fmrow"><span><b>iPhone farm</b><small class="dmeta"> Stop the phone running it. Nothing uploads Shorts for this niche until you choose what does.</small></span><button type="button" class="copybtn" data-ytphone="off"' + (state.fBusy ? " disabled" : "") + ">Take it off the farm</button></div>" : "";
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
    if (needs) h += '<p class="ednote edwarn" role="alert">' + esc(needs) + "</p>";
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
       !Array.isArray(state.review) || !state.track || state.track.error)return;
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
      return '<li><button type="button" class="hmneed n-'+n.tone+'" '+n.go+'><i></i><span>'+esc(n.text)+'</span><b>›</b></button></li>';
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
    var add = function (tone, text, go, key) { out.push({ tone: tone, text: text, go: go, key:key||needHash(tone+"|"+go+"|"+text) }); };
    rows.forEach(function (r) { if (r.needs) add(r.tone === "bad" ? "bad" : "warn", namedAcc(r.id, "@" + r.handle + " (" + r.app + ")") + ": " + r.needs, 'data-fmacc="' + esc(r.id) + '"',accountNotice(r.id,r.needs)); });
    /* 23 Dec 2026 (Farm tidy): the Account checks row is gone from Home, so an account it flagged that has no line of its
       own yet gets one here */
    var flagged = accountCheck().bad || [];
    rows.forEach(function (r) { if (!r.needs && flagged.indexOf(r.id) >= 0) add("bad", namedAcc(r.id, "@" + r.handle + " (" + r.app + ")") + ": its last check found a problem.", 'data-fmacc="' + esc(r.id) + '"', accountNotice(r.id, "check")); });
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
    var rv = reviewCount();
    /* 26 Dec 2026 (HQ is Farm only): no Review to send anyone to, and no Library stock to run low */
    if (false && rv) add("acc", rv + (rv === 1 ? " video" : " videos") + " to review.", 'data-farea="review"',needHash("review|"+state.review.filter(function(x){return !state.decided[x.id];}).map(function(x){return x.id;}).sort().join("|")));
    var red = missingCount();
    if (red) {
      var missing=[];
      (state.track.pages||[]).forEach(function(page){(page.items||[]).forEach(function(item){
        if(item.state==="missing" && item.postState!=="used")missing.push([page.id,item.id||item.edit||item.name,item.takenAt||item.at]);
      });});
      add("bad",red+(red===1?" video was":" videos were")+" taken but not seen posted after 48 hours.",'data-farea="sched"',needHash(JSON.stringify(["missing",red,missing.sort()])));
    }
    var p = state.posts && !state.posts.error ? state.posts : null;
    if (p) {
      /* a kind of video is "low" only when an account posts it (nobody is waiting for the others) */
      var wanted = {}; rows.forEach(function (r) { r.styles.forEach(function (k) { wanted[k] = 1; }); });
      bankList(p).filter(function (b) { return false && b.low && wanted[b.id]; }).forEach(function (b) { add("warn", b.name + " is running low: " + b.ready + " ready.", 'data-elowmake="' + esc(b.id) + '"'); });
    }
    rows.forEach(function (r) {
      if (r.needs) return;
      var a = r.farm;
      if (a && !r.notReady && !(r.page && r.page.notSet) && r.canSchedule && a.status === "posting" && !(a.scheduled > 0) && readyCount()) {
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
  function homeLiveHtml() {
    var f = state.farm, ok = f && !f.error, now = (ok && f.now) || Date.now(), rows = allRows(), report = window.HQReport, h = "";
    if (!ok && f && f.error) h = '<p class="ednote edwarn" role="status">' + esc(f.error) + "</p>";
    if (state.farmStale) h += '<p class="ednote edwarn">Unable to refresh. Showing last known phone information.</p>';
    h += needsPanel(homeNeeds(), false, ok && !state.farmStale && f.online) + farmMsgHtml();
    var cover = (ok ? f.accounts || [] : []).filter(function (a) { return a.openDay; });
    var openLine = cover.length ? '<p class="dmeta hmopen"><b>First open day</b> · ' + cover.map(function (a) {
      var days = Math.max(0, Math.round((Date.parse(a.openDay) - Date.parse(fDay(now))) / 86400000));
      return "@" + esc(a.handle) + " " + esc(dayWord(a.openDay)) + (days ? " (" + days + (days === 1 ? " day" : " days") + " covered)" : " (nothing booked today)");
    }).join(" · ") + "</p>" : "";
    /* what is running now is on its iPhone's line; here only what no reported phone is showing, then what comes next */
    var shownRuns = (ok ? f.phones || [] : []).map(function (p) { return p.online && p.busy ? p.busy.item : ""; });
    var up = ok ? (f.schedule || []).filter(function (r) { return (r.status === "scheduled" || r.status === "needs_caption" || r.status === "in_progress") && (r.at || 0) > now - 30 * 60000 && !(r.status === "in_progress" && shownRuns.indexOf(r.id) >= 0); }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).slice(0, 4) : [];
    h += '<div class="hmgrid">' + (ok ? homePhonesHtml(f, now) : "") + '<section class="wscard"><h2 class="t-lbl">Coming up</h2>' + (up.length ? '<ol class="hmup">' + up.map(function (r) {
      return '<li class="g-' + esc(FS_GRP[r.status] || "scheduled") + '"><i></i><time>' + esc(r.at ? whenWord(r.at) : "—") + "</time><span><b>" + esc(FK_WORD[r.kind] || r.kind) + "</b> " + esc(namedAcc(r.account)) + (r.status === "needs_caption" ? ' <small class="dmeta">Preparing the caption</small>' : "") + (r.status === "in_progress" ? ' <span class="fmpill s-run">Running now</span>' : "") + ' <small class="dmeta">' + rowLive(r) + "</small></span></li>";
    }).join("") + "</ol>" : '<p class="dmeta">' + (shownRuns.some(Boolean) ? "Nothing else on the schedule." : "Nothing on the schedule.") + "</p>") + openLine + '<div class="edacts hmlinks"><button type="button" class="fm-text" data-farea="sched">Open the calendar ›</button><button type="button" class="fm-text" data-farea="farm" data-acview="activity">All activity ›</button></div></section></div>';
    h += report ? report.weekHtml(ok ? report.week(f, rows) : null, weekState()) : "";
    /* 26 Dec 2026 (HQ is Farm only): Home's posting card opens New post; the Library, Review and Make are gone */
    if (canCompose()) h += '<section class="wscard hmpost"><p>Upload a video and book it into the Calendar.</p><div class="edacts"><button type="button" class="edok" data-calupload="' + esc(fDay(Date.now())) + '">+ New post</button></div></section>';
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
      var d=active.closest("[data-week-total],[data-week-platform]");
      if(d)key=d.getAttribute("data-week-platform")||"total";
    }
    replaceHere(hm,homeLiveHtml());
    if(key){
      var summary=hm.querySelector(key==="total"?"[data-week-total]>summary":'[data-week-platform="'+key+'"]>summary');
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
    if (s) { bits.push(s.videos + (s.videos === 1 ? " video" : " videos")); bits.push((s.likes || 0) + (s.likes === 1 ? " like attempt" : " like attempts")); if (s.saves) bits.push(s.saves + (s.saves === 1 ? " save attempt" : " save attempts"));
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
    if (r) { word = FS_WORD[r.status] || word; pill = [r.status === "failed" || r.status === "not_visible" ? "s-bad" : "s-ok", word]; }
    var lv = pill[0] === "s-bad" ? "red" : pill[0] === "s-warn" ? "yellow" : "ok";
    var h = '<li class="pact lv-' + lv + '"><time>' + esc(fTime(x.at)) + '</time><i aria-hidden="true"></i><div class="pacb"><p class="pach"><b>' + esc(kind) + "</b>" + (x.durationSec ? '<span class="dmeta"> · ' + (x.durationSec % 60 ? Math.floor(x.durationSec / 60) + "m " + (x.durationSec % 60) + "s" : (x.durationSec / 60) + " min") + "</span>" : "") +
      (word ? ' <span class="fmpill ' + pill[0] + '">' + esc(word) + "</span>" : "") + (r && r.removed ? ' <span class="fmpill">' + (r.removed === "archive" ? "Archived" : "Deleted") + "</span>" : "") +
      (r && r.postUrl ? ' <a class="fm-text" href="' + esc(r.postUrl) + '" target="_blank" rel="noopener">Open ›</a>' : "") +
      (!r && x.url && /^https:\/\//.test(x.url) ? ' <a class="fm-text" href="' + esc(x.url) + '" target="_blank" rel="noopener">Open ›</a>' : "") + "</p>";
    if (bits.length) h += '<p class="dmeta">' + esc(bits.join(" · ")) + "</p>";
    if (x.text && x.source !== "hq" && !(x.kind === "health" && word !== pill[1] && pill[1] === "Completed")) h += '<p class="dmeta">' + esc(statusWords(x.text)) + "</p>";
    if (r && r.caption) h += '<p class="fmcap"><small class="fmcapl">' + esc(PL_WORD[platOf(r)] || "") + " caption</small> " + esc(r.caption) + (displayOwner(r.captionBy) ? ' <small class="dmeta">by ' + esc(r.captionBy) + "</small>" : "") + "</p>";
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
        ' <span class="fmpill ' + (live ? "s-run" : "") + '">' + esc(live ? (startingNow(r) ? "Starting" : r.kind === "post" ? "Posting now" : "Running now") : rowWord(r)) + "</span> " + '<small class="dmeta">' + rowLive(r) + "</small></p>" +
        (all || r.at ? '<p class="dmeta">' + esc([all ? fAcc(r.account) : "", ph, live ? "" : r.at ? whenWord(r.at) : ""].filter(Boolean).join(" · ")) + "</p>" : "") + "</div></li>";
    };
    return (run.length ? '<h3 class="fmday">Running now</h3><ol class="pacl">' + run.map(function (r) { return line(r, true); }).join("") + "</ol>" : "") +
      (next.length ? '<h3 class="fmday">Coming up</h3><ol class="pacl">' + next.map(function (r) { return line(r, false); }).join("") + "</ol>" : "");
  }
  function activityHtml(items, opts) {
    opts = opts || {};
    var all = !!opts.all, feed = feedOf(items || [], opts.rows), tab = ACT_FILT.some(function (x) { return x[0] === state.actF; }) ? state.actF : "all";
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
    return chips + top + (shown.length ? days.map(function (k) {
      return '<h3 class="fmday">' + esc(k === today ? "Today" : k === dayShift(today, -1) ? "Yesterday" : dayWord(k)) + '</h3><ol class="pacl">' + by[k].map(function (x) { return actRowHtml(x, all); }).join("") + "</ol>";
    }).join("") : '<p class="dmeta">Nothing of that kind yet.</p>');
  }
  /* the Activity view across every account (from Home and from Accounts), with an account filter */
  function activityAllHtml(f) {
    var accs = (f.accounts || []).concat(ytAccs()), fa = accs.some(function (a) { return a.id === state.actAcc; }) ? state.actAcc : "";
    var items = (f.activity || []).concat(ytActs()).filter(function (x) { return !fa || x.account === fa; }), rows = (f.schedule || []).filter(function (r) { return !fa || r.account === fa; });
    var pick = accs.length > 1 ? '<label class="fmsacc">Account <select data-actacc="1"><option value="">All accounts</option>' + accs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === fa ? " selected" : "") + ">" + esc(a.label) + "</option>"; }).join("") + "</select></label>" : "";
    return '<button type="button" class="fm-text" data-acview="">‹ All accounts</button>' + farmLight(f) + dailyHtml(f.daily) + '<section class="wscard"><h2 class="t-lbl">Activity</h2><p class="dmeta">Phone activity and YouTube publishing history. Up to 40 recent events per phone account and 200 phone events overall. Open an account for older events.</p>' + pick + activityHtml(items, { rows: rows, all: true }) + "</section>";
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
      if (state.fEdit === r.id) h += '<form class="fmcapedit" data-fmcapform="' + id + '"><label class="fmfld">' + esc(pl) + ' caption<textarea id="fmCapIn" maxlength="2200" rows="3">' + esc(r.caption || "") + '</textarea></label><div class="edacts"><button type="submit" class="edok"' + (busy ? " disabled" : "") + '>Save caption</button><button type="button" class="copybtn" data-fmcapx="1">Cancel</button></div></form>';
      else h += '<p class="fmcap">' + (r.caption ? '<small class="fmcapl">' + esc(pl) + " caption</small> " + esc(r.caption) + ' <small class="dmeta">' + (displayOwner(r.captionBy) ? "by " + esc(r.captionBy) : "") + "</small>" : r.status === "needs_caption" ? '<span class="dmeta">Preparing the caption for ' + esc(pl) + "…" + (r.captionError ? " (last try: " + esc(statusWords(r.captionError,"Caption needs review")) + ")" : "") + "</span>" : "") + "</p>";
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
      if (r.verified === "unknown" || r.status === "not_visible") h += '<label class="edq"><input type="checkbox" id="absent-' + id + '"> I checked the profile and phone schedule. The original post is absent.</label>';
      if (r.verified === "unknown") h += '<p class="edwarn">The profile check is inconclusive. Check the post link and phone schedule.</p>';
      if (r.basis === "link" || r.basis === "caption") h += '<p class="ednote">Matched by ' + esc(r.basis) + '</p>';
      if (r.kind === "post" && r.hq && (r.status === "failed" || r.status === "not_visible")) b.push('<button type="button" class="edok" data-fmretry="' + id + '"' + (r.verified === "unknown" || r.status === "not_visible" ? ' data-needscheck="1"' : "") + (busy ? " disabled" : "") + ">Retry</button>");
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
  function scheduleListHtml(rows, oneAcc) {
    var tab = state.fsTab || "scheduled";
    var shown = rows.filter(function (r) { return calTab(r) === tab; });
    var hasReview = rows.some(function (r) { return calOutcome(r) === "review"; });
    var seg = '<div class="fmseg" role="tablist" aria-label="Schedule">' + FS_TABS.map(function (t) {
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
      return !/^(review|reported|removed)$/.test(g[0]) || hide[g[0]] || rows.some(function (r) { return calGroup(r) === g[0]; });
    });
    return '<div class="fmfilter" role="group" aria-label="Show">' + groups.map(function (g) {
      return '<button type="button" class="fmfchip g-' + g[0] + '" aria-pressed="' + !hide[g[0]] + '" data-fmsfilter="' + g[0] + '"><i></i>' + esc(g[1]) + "</button>";
    }).join("") + "</div>";
  }
  function calNav(label) {
    return '<div class="cs-nav"><b>' + esc(label) + '</b><button type="button" data-fmsnav="-1" aria-label="Earlier">‹</button><button type="button" data-fmsnav="0">Today</button><button type="button" data-fmsnav="1" aria-label="Later">›</button></div>';
  }
  function calPlatform(r) { return r.kind === "youtube" ? "youtube" : platOf(r); }
  function calPost(r) { return /^(post|story|youtube)$/.test(r.kind); }
  /* Calendar only. A phone report, a profile match and a future public time are different evidence.
     Leave the booking itself untouched, including its retry and duplicate protection. */
  function calOutcome(r) {
    if (!calPost(r)) return r.status === "failed" ? "failed" : "";
    if (r.removed) return "removed";
    if (FS_GRP[r.status] === "cancelled") return "";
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
    if (out === "reported") return r.kind === "youtube" ? "Upload reported" : "Phone reported";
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
    if (calWaitingOnFailure(r)) return "The linked TikTok post failed. YouTube is waiting for confirmation.";
    var out = calOutcome(r);
    if (out !== "failed" && out !== "review") return "";
    var yt = r.kind === "youtube", y = r.yt || {};
    var note = calNote(r.note) || (yt && (y.review || out === "failed") && calNote(y.text));
    if (note) return note;
    if (yt && y.by==="Mac Mini" && ytChan(r.account) && ytChan(r.account).api)return "Check the YouTube connection and the original video ID before retrying.";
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
  function calTitle(r) {
    if(calPlatform(r)==="youtube")return ytLabel(r);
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
    rows.forEach(function (r) { var g = FS_GRP[r.status] || "scheduled"; if (calPost(r) && rowDay(r) === d && g !== "failed" && g !== "cancelled") { var p = calPlatform(r); c[p] = (c[p] || 0) + 1; } });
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
    return { all: all, open: all.filter(function (p) { return PHONE_PL.indexOf(p) >= 0 && mine.some(function (a) { return of(a) === p && a.status === "posting" && !a.paused && a.enabled !== false; }); }) };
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
      if (!r.edit || !calPost(r)) return;
      var group = map.get(r.edit) || [];
      group.push(r);
      map.set(r.edit, group);
    });
    map.forEach(function (group) { group.sort(function(a,b) { return (a.at || 0) - (b.at || 0) || Number(a.kind === "youtube") - Number(b.kind === "youtube"); }); });
    return map;
  }
  function calWaitingOnFailure(r) {
    if (r.kind !== "youtube" || r.status !== "scheduled" || !r.yt || r.yt.by !== "Mac Mini" || r.yt.review || r.yt.release) return false;
    var source = (r.after || []).filter(function (a) { return a.platform === "tiktok"; });
    return source.length === 1 && source[0].status === "failed";
  }
  function calFollow(r) {
    if (r.kind !== "youtube" || r.status !== "scheduled") return "";
    var y = r.yt || {};
    if (calWaitingOnFailure(r)) return "Waiting for TikTok";
    return y.review ? "Review required" : y.by === "Mac Mini" ? "After TikTok" : "After both posts";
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
      /* 26 Dec 2026 (HQ is Farm only): the Library is stored, so a day offers only an upload */
      (gap.length ? '<div class="cc-gap" role="status"><span><b>Open</b> · ' + esc(platWords(gap)) + '</span></div>' : "") +
      (!sample() && plats && calDayOk(d) ? '<div class="cal-add"><button type="button" data-calupload="' + esc(d) + '">Upload your own video</button></div>' : "") +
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
      }).join("") + "</div>" : '<p class="cs-empty">No ' + (active === "all" ? "items" : active) + ' for this day' + (state.fsPlatform || state.fsAcc || ccQ("sched") || Object.values(state.fsHide || {}).some(Boolean) ? " with these filters" : "") + ".</p>") + done;
  }
  function dayViewHtml(rows, d, plats) { return calNav(dayWord(d) + " " + d.slice(0, 4)) + calAgenda(rows, d, true, plats); }
  function dayNoted(d) { return !state.csPhone && (!state.fsPlatform || state.fsPlatform === "youtube") && ytNotes().some(function (n) { return n.day === d && (!state.fsAcc || n.account === state.fsAcc); }); }
  // A file drop starts the same resumable upload as Ready. Only the existing calendar
  // review can reserve a slot. The browser never creates a YouTube job itself.
  var composer = null;
  // Only the New post flow can use this narrower permission. Library moves and replacements stay separate.
  function canCompose() { return calMay() || (!sample() && !!state.farm && state.farm.canScheduleOwn === true); }
  function plannerGrid(rows, start, day) {
    var visible=state.csFocus==="tasks"?[]:shownRows(rows).filter(calPost), today=fDay(Date.now()), cells=[];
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
    var out=[], channels=(ytData()||{}).channels||[], kinds=upKinds().slice();
    // 26 Dec 2026: a saved own video keeps its niche's group after that niche is given a type.
    if(it && ownFam(it.family) && !kinds.some(function(k){return k.key===it.family;}))kinds.push({key:it.family,label:it.groupLabel||"Own videos"});
    kinds.forEach(function(k){
      var family=UP_GROUP[k.key]||k.key, personal=k.key==="stock-hers", own=ownFam(family);
      if(it && ((it.family||bankKey(it))!==family || !!it.hers!==personal))return;
      var list=schedAccounts(it||{family:family,hers:personal});
      list.filter(function(a){return a.platform==="tiktok";}).forEach(function(a){
        var journal=family==="stock" && journalGroup(a.page);
        var grouped=journal || family==="anime" || family==="movie" || !!own;
        // New files use the protective personal-media path. Saved drafts keep their recorded kind.
        if(journal && !it && !personal)return;
        var phone=!!a.page.youtubePhone;
        var ch=phone ? null : channels.find(function(y){return y.page===a.set && y.studio && y.source===a.id && y.handle===a.page.youtube;});
        if(!ch && !phone)return;
        var ig=list.find(function(x){return x.set===a.set && x.platform==="instagram";});
        // A channel on a phone joins the booking once it is posting. Until then its niche books without it.
        var yt=phone && list.find(function(x){return x.set===a.set && x.platform==="youtube";}) || null;
        var ytOn=!!yt && groupPhoneReady(yt,a.set);
        var issue=phone || ch.api==="ready" && !ch.studio.paused && (ch.light||{}).state!=="access" ? "" : "Check YouTube access";
        var warm=false;
        if(grouped){
          if(!groupPhoneReady(ig,a.set)){issue="Check Instagram";if(own&&stillWarming(ig)){issue="Instagram still warming up";warm=true;}}
          if(!groupPhoneReady(a,a.set)){issue="Check TikTok";warm=false;if(own&&stillWarming(a)){issue="TikTok still warming up";warm=true;}}
        }
        // Pin the entire selected group across draft processing, refreshes and retries.
        var key=[k.key,a.set,a.id,phone ? "phone" : ch.studio.channelId,a.page.youtube,phone ? (ytOn ? yt.id : "later") : "",grouped ? (ig && ig.id || "missing") : ""].join("|");
        out.push({key:key,kind:k.key,label:journal?"Herself Journal":k.label,tt:a,ig:ig,
          grouped:grouped,available:!issue,issue:issue,warm:warm,phone:phone,yt:ytOn ? yt : null,
          pair:phone ? {page:a.set,source:a.id,handle:a.page.youtube,phone:true} : {page:a.set,source:a.id,handle:ch.handle,channelId:ch.studio.channelId}});
      });
    });
    return out;
  }
  function plannerRoute(x,includeIg,off) {
    if(!x)return "";
    if(x.phone)return '<div class="pw-route pw-group"><div><b>TikTok</b> @'+esc(x.tt.handle)+'</div>'+
      (x.grouped?'<div><b>Instagram</b> '+(x.ig?'@'+esc(x.ig.handle):'Unavailable')+'</div>':"")+
      (x.yt?'<div><b>YouTube</b> @'+esc(x.pair.handle)+'</div>':"")+
      '<span>All on the phone, at least 30 minutes apart, TikTok first.'+(x.yt?"":" YouTube @"+esc(x.pair.handle)+" isn't posting yet, so this video won't go there.")+'</span></div>'+
      (!x.grouped&&x.ig?'<label class="pw-ig"><input type="checkbox" data-pw-input="ig"'+(includeIg?" checked":"")+off+'> Include Instagram @'+esc(x.ig.handle)+' on phone</label>':"");
    if(x.grouped)return '<div class="pw-route pw-group">'+
      '<div><b>TikTok</b> @'+esc(x.tt.handle)+'</div>'+
      '<div><b>Instagram</b> '+(x.ig?'@'+esc(x.ig.handle):'Unavailable')+'</div>'+
      '<div><b>YouTube</b> @'+esc(x.pair.handle)+'</div>'+
      '<span>TikTok first, then Instagram on the phone. YouTube waits for TikTok confirmation.</span></div>';
    return '<div class="pw-route"><b>TikTok</b> @'+esc(x.tt.handle)+'<span>↓ After confirmation</span><b>YouTube</b> @'+esc(x.pair.handle)+'</div>'+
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
          state.upOk="✓ 9:16 Short saved in Ready.";
          composerClose();
        }
        asking.posts=null;loadPosts();composerDraw();
      }
    }
  }
  function openReadyShort(id){
    var it=postItem(id);
    if(composer||state.cal||sample()||state.up&&state.up.busy||!it||!it.canAddShort||it.shortStatus!=="needed"||postWhere(id).taken)return;
    composer={id:id,libraryShort:true,frame:it.frame,back:document.activeElement};
    composerDraw();
  }
  function composerOpen(day,time,file) {
    if(!inFarm()||!canCompose()||composer)return;
    if(state.up && (state.upFile||state.up.title||state.up.busy)){
      state.fMsg={ok:false,text:"Finish the upload in Ready before starting another."};farmPatch();return;
    }
    composer={day:calDayOk(day)?day:fDay(Date.now()),time:time||"",key:"",id:"",ig:false,back:document.activeElement};
    state.up={kind:"",title:"",song:"",showCodex:true,codex:true};
    selectUploadFile(file||null);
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
    if(!rows.length)return h+'<span>No openings in the next 30 days. Check the posting settings in Accounts.</span></div>';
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
      return x.label+(unique?"":" · @"+x.pair.handle)+(x.issue?" · "+x.issue:"");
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
      !pairs.length?"No eligible groups. Check API access and the phone accounts in Farm.":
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
      (it?'<div id="post-'+id+'">'+draftHtml(it)+'</div>':!c.id?'<p>Codex will use up to 8 frames and the category to draft your caption and hashtags. You can edit them before scheduling.</p>':"")+
      (u.text?'<div role="status">'+esc(u.text)+'</div>':"")+(msg?'<div role="status" class="pw-info">'+esc(msg)+'</div>':"")+
      '</div></div><footer><button type="button" data-pw-close'+off+'>'+(c.id?"Keep in Ready":"Cancel")+'</button>'+
      (u.busy&&!u.last?'<button type="button" data-pw-pause'+(u.pause?" disabled":"")+'>Pause</button>':"")+
      '<button type="button" class="pw-primary" data-pw-next'+(can&&(attaching||!it||!it.hers||c.rights)?"":" disabled")+'>'+(busy?"Uploading…":attaching?"Save Short":c.id?"Review schedule":u.paused?"Resume":"Upload & draft")+'</button></footer>';
    if(same && el.querySelector("video"))el.querySelector("video").replaceWith(oldVideo);
    if(c.id && c.poster && el.querySelector("video"))el.querySelector("video").poster=c.poster;
    if(oldShort&&oldShort.src===c.shortUrl&&el.querySelector(".pw-short video"))el.querySelector(".pw-short video").replaceWith(oldShort);
    if(!el.open)el.showModal();
    el.scrollTop=previous;
    if(key){var target=el.querySelector('[data-pw-input="'+key+'"]');if(target)target.focus({preventScroll:true});}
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
    var t=e.target&&e.target.closest&&e.target.closest("[data-ready-short],[data-pw-event],[data-pw-close],[data-pw-next],[data-slot],[data-slot-retry],[data-pw-pause]");
    if(!t||!t.hasAttribute)return;
    if(t.hasAttribute("data-ready-short")){openReadyShort(t.getAttribute("data-ready-short"));return;}
    if(t.hasAttribute("data-pw-event")){
      var id=t.getAttribute("data-pw-event");
      state.fsDay=t.getAttribute("data-pw-day");state.csFocus="posts";
      (state.csOpen=state.csOpen||{})[id]=true;farmPatch();
      var event=document.querySelector('[data-csevent="'+CSS.escape(id)+'"]');
      if(event){event.open=true;event.querySelector("summary").focus({preventScroll:true});event.scrollIntoView({block:"nearest"});}
    }else if(t.hasAttribute("data-pw-close"))composerClose();
    else if(t.hasAttribute("data-pw-next"))composerNext();
    else if(t.hasAttribute("data-slot"))chooseSlot(t.getAttribute("data-slot"));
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
      else if(t.hasAttribute("data-pw-drop"))composerOpen(t.getAttribute("data-pw-drop"),t.getAttribute("data-pw-time"),file);
      else if(composer&&!composer.id&&state.up&&!state.up.busy){selectUploadFile(file);state.up.err="";composerDraw();}
    });
  });
  function weekHtml(rows, d, plats) {
    var s = weekStart(d), today = fDay(Date.now()), end = dayShift(s, 6), openDays = 0;
    var label = (+s.slice(8)) + (s.slice(0,7) === end.slice(0,7) ? "" : " " + MONTHS[+s.slice(5,7)-1]) + " – " + dayWord(end).slice(4) + " " + end.slice(0,4);
    var h = calNav(label) + '<div class="cs-week" role="group" aria-label="Week starting ' + s + '">', notes = "";
    var vis = shownRows(rows);
    for (var i = 0; i < 7; i++) {
      var dd = dayShift(s, i), its = vis.filter(function (r) { return rowDay(r) === dd; });
      var marks = calMarks(its);
      var groups = FS_GROUPS.map(function (g) {
        var n = its.filter(function (r) { return calGroup(r) === g[0]; }).length;
        return n ? '<i class="fmcit g-' + g[0] + '" style="flex:' + n + '" title="' + (g[0] === "failed" ? failureSummary(its) : n + " " + g[1]) + '"></i>' : "";
      }).join("");
      /* 14 Dec 2026: a dot per app in view: lit when a post is booked that day, a ring when the day is still open */
      var cov = plats ? calCover(rows, dd) : {}, gap = calOpenSlots(rows, dd, plats);
      if (gap.length) openDays++;
      h += '<button type="button" data-csday="' + dd + '" aria-pressed="' + (dd === d) + '"' + (dd === today ? ' aria-current="date"' : "") + ' aria-label="' + esc(dayWord(dd)) + ", " + its.length + (its.length === 1 ? " item" : " items") + marks.label + (gap.length ? ", open: " + esc(platWords(gap)) : "") + '"' + (gap.length ? ' data-ccgap="' + gap.length + '"' : "") + '>' +
        '<span>' + DAYS[(i+1)%7] + '</span><b>' + Number(dd.slice(8)) + '</b>' + (marks.html || '<small>' + its.length + '<span>' + (its.length === 1 ? " item" : " items") + '</span></small>') + '<em>' + groups + "</em>" +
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
    h += '<div class="fmmonth" role="group" aria-label="' + esc(month) + '"><div class="fmmhead" aria-hidden="true">' + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>";
    for (var i = 0; i < 42; i++) {
      var dd = dayShift(s, i);
      if (i % 7 === 0 && i && dd.slice(0, 7) !== month) break;
      var its = vis.filter(function (r) { return rowDay(r) === dd; }), gap = calOpenSlots(rows, dd, plats);
      var grp = {}, marks = calMarks(its); its.forEach(function (r) { var g = calGroup(r); grp[g] = (grp[g] || 0) + 1; });
      if (gap.length && dd.slice(0, 7) === month) openDays++;
      if (dd === sel) shown = true;
      h += '<button type="button" class="fmmday' + (dd.slice(0, 7) !== month ? " fmout2" : "") + (dd === today ? " fmtoday" : "") + (gap.length ? " su-gap" : "") + '" data-csday="' + dd + '" aria-pressed="' + (dd === sel) + '"' + (dd === today ? ' aria-current="date"' : "") + ' aria-label="' + esc(dayWord(dd) + ": " + its.length + (its.length === 1 ? " item" : " items") + marks.label + (gap.length ? ", open: " + platWords(gap) : "")) + '"><b>' + Number(dd.slice(8)) + "</b>" + (dayNoted(dd) ? '<small class="fmmnote" aria-hidden="true">✎</small>' : "") +
        (marks.html || '<small class="cs-total">' + (its.length || "") + (its.length ? "<span>" + (its.length === 1 ? " item" : " items") + "</span>" : "") + '</small>') + '<span class="fmmdots">' + FS_GROUPS.filter(function (g) { return grp[g[0]]; }).map(function (g) { return '<i class="g-' + g[0] + '">' + (grp[g[0]] > 1 ? grp[g[0]] : "") + "</i>"; }).join("") + "</span></button>";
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
  function schedHtml(f) {
    var view = state.fsView || "week", accs = (f.accounts || []).concat(ytAccs());
    var phones = (f.phones || []).filter(function(p) { return !!p.udid; });
    var phone = phones.find(function(p) { return p.udid === state.csPhone; });
    if (!phone) state.csPhone = "";
    var ids = phone && phoneIds(phone, f);
    if (phone) accs = accs.filter(function(a) { return ids.indexOf(a.id) >= 0; });
    var fa = accs.some(function (a) { return a.id === state.fsAcc; }) ? state.fsAcc : "";
    var pickPhone = phones.length ? '<label>Device <select data-csphone><option value="">All devices</option>' + phones.map(function(p) {
      return '<option value="' + esc(p.udid) + '"' + (p === phone ? ' selected' : '') + '>' + esc(phoneName(p.name)) + '</option>';
    }).join('') + '</select></label>' : "";
    var rows = (f.schedule || []).concat(ytRows()).filter(function (r) { return (!phone || ids.indexOf(r.account) >= 0) && (!fa || r.account === fa); }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }), d = state.fsDay || fDay(Date.now());
    var pickAcc = accs.length > 1 ? '<label class="fmsacc">Account <select data-fsacc="1"><option value="">All accounts</option>' + accs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === fa ? " selected" : "") + ">" + esc(a.label) + "</option>"; }).join("") + "</select></label>" : "";
    if (!fa) state.fsAcc = "";
    if (state.fsPlatform) rows = rows.filter(function (r) { return calPlatform(r) === state.fsPlatform; });
    /* 14 Dec 2026: search (title, caption, account, the edit's key); while searching no day is called open */
    var q = ccQ("sched"), plats = q ? null : calPlats(accs, fa);
    if (q) rows = rows.filter(function (r) { return ccHas([calTitle(r), r.caption, fAcc(r.account), r.edit].join(" "), q); });
    var body = view === "day" ? dayViewHtml(rows, d, plats) : view === "week" ? weekHtml(rows, d, plats) : view === "month" ? monthHtml(rows, d, plats) : scheduleListHtml(rows, false);
    var offlinePairs=((ytData()||{}).channels||[]).filter(function(y){return y.api==="check" && y.studio && !y.studio.paused && (!fa||fa===y.source||fa===y.id);});
    var scoped = (f.needs || []).filter(function (x) { return (!phone || ids.indexOf(x.account) >= 0) && (!fa || fa === x.account) && (!state.fsPlatform || calPlatform(x) === state.fsPlatform); });
    var visibleNeeds=needView(scoped.map(function(x){return {key:accountNotice(x.account,x.text)};}));
    var n=visibleNeeds.shown.length, cleared=visibleNeeds.cleared.length, filters = (phone ? 1 : 0) + (fa ? 1 : 0) + (view === "list" ? 0 : Object.values(state.fsHide || {}).filter(Boolean).length);
    return farmMsgHtml() + '<section class="cs-calendar">' +
      (canCompose()?'<div class="pw-tools"><span>'+(view==="week"?"Drop a video into a time slot":"Choose a day to schedule a video")+'</span><button type="button" class="pw-primary" data-calupload="'+(calDayOk(d)?d:fDay(Date.now()))+'">+ New post</button></div>':"") +
      '<div class="cs-top"><div class="cs-tools"><div class="fmseg fmview" role="tablist" aria-label="View">' + SV.map(function (x) { return '<button type="button" role="tab" aria-selected="' + (view === x[0]) + '" data-fmsview="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<button class="cs-filter" type="button" data-cstools aria-expanded="' + !!state.csTools + '"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6h5m4 0h7M2 14h10m4 0h2"/><circle cx="9" cy="6" r="2"/><circle cx="14" cy="14" r="2"/></svg>Filters' + (filters ? " · " + filters : "") + "</button></div>" +
      '<div class="cs-options"' + (state.csTools ? "" : " hidden") + '>' + pickPhone + pickAcc + (view === "list" ? "" : filterHtml(rows) + '<label>Go to date <input type="date" data-csdate value="' + d + '"></label>') + '<button type="button" data-csreset>Reset</button></div>' +
      '<div class="cs-channels">' + [["","All"],["tiktok","TikTok"],["instagram","Instagram"],["youtube","YouTube"]].filter(function(x) { return !phone || x[0] !== "youtube"; }).map(function (x) { return '<button type="button" class="pl-' + x[0] + '" data-csplat="' + x[0] + '" aria-pressed="' + ((state.fsPlatform || "") === x[0]) + '">' + (x[0] ? "<i></i>" : "") + x[1] + "</button>"; }).join("") + '</div>' + ccFind("sched", "Search the calendar") +
      '</div>' + (phone || fa ? '<div class="cs-active">' + (phone ? '<button type="button" data-csphonejump="" aria-label="Clear phone filter">' + esc(phoneName(phone.name)) + ' ×</button>' : "") + (fa ? '<button type="button" data-csallacc aria-label="Clear account filter">' + esc(fAcc(fa)) + ' ×</button>' : "") + "</div>" : "") +
      '<div class="cs-info"><span class="' + (f.online && !state.farmStale ? "cs-on" : "cs-off") + '">' + (state.farmStale ? "Last known" : f.online ? "Farm on" : "Farm offline") + "</span>" + (f.lastSync && !state.farmStale ? " · heard " + esc(mcAgo(f.lastSync, f.now || Date.now())) : "") + " · " + esc(fz().replace("_"," ")) + (n||cleared ? '<button type="button" data-csneeds aria-expanded="' + !!state.csNeeds + '">' + (n?n+(n === 1 ? " needs attention" : " need attention"):cleared+" cleared") + " ›</button>" : "") + "</div>" +
      (offlinePairs.length && canCompose()?'<p class="pw-alert" role="status">Check YouTube access for '+offlinePairs.map(function(y){return "@"+esc(y.handle);}).join(", ")+'. TikTok bookings stay in place.</p>':"")+
      (state.csNeeds ? needsHtml({ needs: scoped }) : "") + body +
      /* 14 Dec 2026: Library and Create are on the compass above the calendar */
      (view === "week" ? '<div class="cs-foot"><button type="button" data-fmstab="posted">Done</button></div>' : "") + "</section>";
  }
  /* 26 Dec 2026 (Luke: "we also need to add the youtube to the phones, right now it shows tiktok instagram"): a phone
     has YouTube slots too, counted like TikTok and Instagram (two a phone) */
  var SLOT_PL = ["tiktok", "instagram", "youtube"], SLOT_APP = ["TikTok", "Instagram", "YouTube"];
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
    return '<div class="cs-slots">' + phoneSlots(p, f).map(function (n, i) {
      return '<div class="pl-' + SLOT_PL[i] + '"><b>' + SLOT_APP[i] + '</b><span>' + n + ' / 2</span><em><i class="' + (n ? "used" : "") + '"></i><i class="' + (n >= 2 ? "used" : "") + '"></i></em><small>' + (n > 2 ? "Over target" : n === 2 ? "Full" : (2-n) + " open") + "</small></div>";
    }).join("") + "</div>";
  }
  /* 10 Dec 2026 (Luke: "in the phones section make each phone clearer"): one card per phone, read top to bottom:
     which phone (its colour and a tidy name), what it is doing right now, each account on it (its app, where it is in
     its timeline, a link to its page), today's runs (done / still to come / failed) and what comes next. */
  var PH_COLOURS = [["blue", "Blue"], ["white", "White"], ["black", "Black"], ["red", "Red"], ["green", "Green"], ["pink", "Pink"], ["purple", "Purple"], ["gold", "Gold"], ["silver", "Silver"]];
  function phoneColour(name) { var n = String(name || "").toLowerCase(); for (var i = 0; i < PH_COLOURS.length; i++) if (n.indexOf(PH_COLOURS[i][0]) >= 0) return PH_COLOURS[i][0]; return ""; }
  /* "Blue Iphone13" -> "Blue iPhone 13", "Iphone 12 (black)" -> "Black iPhone 12" */
  function phoneName(name) {
    var n = String(name || "").replace(/\s+/g, " ").trim(), c = phoneColour(n), model = /iphone\s*(\d+(\s*(pro max|pro|plus|mini))?)/i.exec(n);
    if (!model) return n || "iPhone";
    var word = c ? PH_COLOURS.filter(function (x) { return x[0] === c; })[0][1] + " " : "";
    return word + "iPhone " + model[1].replace(/\s+/g, " ").replace(/\b(pro|max|plus|mini)\b/gi, function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); });
  }
  var PH_DONE = ["posted", "verified", "completed"], PH_OPEN = ["scheduled", "needs_caption", "in_progress", "being_fixed"];
  function phoneToday(p, f) {
    var accs = phoneIds(p, f), today = fDay(f.now || Date.now()), out = { done: 0, left: 0, issues: [] };
    (f.schedule || []).forEach(function (r) {
      if (accs.indexOf(r.account) < 0 || (r.day || (r.at ? fDay(r.at) : "")) !== today) return;
      if (PH_DONE.indexOf(r.status) >= 0) out.done++; else if (FS_GRP[r.status] === "failed") out.issues.push(r); else if (PH_OPEN.indexOf(r.status) >= 0) out.left++;
    });
    return out;
  }
  function phoneAccStage(a) {
    if (!a) return { text: "Being set up", tone: "" };
    if (a.status === "warming") return { text: "Warming up" + (a.warmDaysNeeded ? " · day " + Math.max(1, a.warmDay || 1) + " of " + a.warmDaysNeeded : ""), tone: "s-warn" };
    if (a.status === "posting") return { text: "Posting" + (a.postDay ? " · day " + a.postDay : ""), tone: "s-ok" };
    return { text: FA_WORD[a.status] || a.status || "Being set up", tone: FA_TONE[a.status] || "" };
  }
  function phoneCard(p, f) {
    var c = phoneColour(p.name), accs = phoneIds(p, f).map(function (id) { return (f.accounts || []).filter(function (a) { return a.id === id; })[0] || { id: id, label: fAcc(id) }; });
    var state3 = !p.online ? ["Offline", "s-bad"] : p.busy ? ["Working", "s-ok"] : ["Online", "s-ok"];
    var facts = [p.model, p.ios ? "iOS " + p.ios : "", p.battery != null ? "Battery " + p.battery + "%" + (p.charging ? ", charging" : "") : ""].filter(Boolean).join(" · ");
    var now = !p.online ? "Not connected to the Mac mini right now." : p.busy ? (FK_WORD[p.busy.kind] || p.busy.kind) + (p.busy.item && busyAccount(p.busy.item, f) ? " · " + busyAccount(p.busy.item, f) : "") + " · since " + fTime(p.busy.since) : "Free: waiting for its next run.";
    var t = phoneToday(p, f), todayBits = [t.done ? t.done + " done" : "", t.left ? t.left + " still to come" : "", failureSummary(t.issues)].filter(Boolean);
    var h = '<section class="wscard fmph fmph2' + (c ? " ph-" + c : "") + '">' +
      '<header class="fmphh"><span class="fmphdot" aria-hidden="true"></span><div class="fmphid"><h2>' + esc(phoneName(p.name)) + "</h2>" + (facts ? '<p class="dmeta">' + esc(facts) + "</p>" : "") + "</div>" +
      '<span class="fmpill ' + state3[1] + '">' + state3[0] + "</span></header>" +
      (p.wifi ? '<p class="ednote edwarn">On Wi-Fi: the farm wants mobile data only. Turn Wi-Fi off on this phone.</p>' : "") +
      '<p class="fmphnow"><span>Now</span>' + esc(now) + "</p>";
    /* 23 Dec 2026 (Farm tidy): what to do comes right after what it is doing; runs and the log are one History fold */
    h += phoneFixHtml(p, f) + slotHtml(p, f);
    /* 15 Dec 2026 (clarity round 3): each account is listed once, with its last health check on its own row (they were
       listed again in a second "Account checks" list) */
    var chk = phoneChecks(p, f);
    h += accs.length ? '<ul class="fmphaccs">' + accs.map(function (a) {
      var st = phoneAccStage(a.status ? a : null), pl = String(a.id).split(":")[0], ck = chk[a.id];
      return '<li><button type="button" class="fmphacc" data-fmacc="' + esc(a.id) + '"><span class="fmphpl pl-' + esc(pl) + '">' + esc(AV_WORD[pl] || pl) + "</span><b>@" + esc(a.handle || String(a.id).split(":")[1]) + "</b>" +
        '<span class="fmpill ' + st.tone + '">' + esc(st.text) + "</span><i aria-hidden=\"true\">›</i></button>" + (ck ? '<p class="su-chk c-' + ck.state + '"><span>Health check</span>' + esc(ck.text) + "</p>" : "") + "</li>";
    }).join("") + "</ul>" : '<p class="dmeta">No account on it yet.</p>';
    h += '<p class="fmphline"><span>Today</span>' + esc(todayBits.length ? todayBits.join(" · ") : "Nothing planned yet") + "</p>";
    if (p.next) h += '<p class="fmphline"><span>Next</span>' + esc((FK_WORD[p.next.kind] || p.next.kind) + " · " + fAcc(p.next.account) + (p.next.at ? " at " + fTime(p.next.at) : "")) + "</p>";
    if (p.udid && accs.length) h += '<button type="button" class="cs-phjump" data-csphonejump="' + esc(p.udid) + '">View phone schedule <i aria-hidden="true">→</i></button>';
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
    var free = ph.reduce(function (a, p) { return phoneSlots(p, f).map(function (n, i) { return a[i] + Math.max(0, 2-n); }); }, [0,0,0]);
    return farmLight(f) + (ph.length ? '<div class="cs-fleet"><strong>' + ph.length + (ph.length === 1 ? " iPhone" : " iPhones") + '</strong> · Open slots <b>' + free[0] + ' TikTok</b> <b>' + free[1] + ' Instagram</b> <b>' + free[2] + ' YouTube</b></div>' + fold("how", "su-how", "How the phones work", '<p class="dmeta">Planning for two accounts per app on each phone. Includes offline phones.</p><p class="dmeta su-own">The Mac mini runs every phone: posts, warm-ups and checks start by themselves. You handle cables, sign-ins and appeals. Pause or resume an account on its own page.</p>') + onePhoneHtml(f) + ph.map(function (p) { return phoneCard(p, f); }).join("") : '<section class="wscard fmph"><h2 class="t-lbl">iPhone farm</h2><p>No phone has checked in yet. The first, an iPhone 12, is being set up on the Mac mini.</p></section>');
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
  /* Post now changes the time and can end a warm-up. Never treat an earlier
     Schedule click or a retained select value as public confirmation. */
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
        var mode = !yt ? "" : (page.warming || []).indexOf("youtube") >= 0 ? "warming" : page.macShorts || "linked";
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
    return nowSelection(group.map(function (x) { return x.account; }), group, row.edit);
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
      var channel = "YouTube @" + linked.youtube.replace(/^@/, "");
      if (linked.shortMode === "private") detail = channel + " is set to a private test after TikTok.";
      else if (linked.shortMode === "public") detail = channel + " is set to a public Short after TikTok.";
      else if (linked.shortMode === "warming" || linked.shortMode === "review") detail = channel + " is on hold.";
      else detail = channel + " may follow TikTok.";
    }
    var warm = targets.filter(function (a) { return a.status !== "posting"; });
    modal.innerHTML = '<h2 id="now-title">Post now?</h2><p class="now-video">' + esc(title || "Selected video") + '</p>' +
      '<div id="now-details"><ol>' + targets.map(function (a, i) {
        return '<li><b>' + esc(fAcc(a.account)) + '</b><span>In about ' + (2 + 8 * i) + ' min</span></li>';
      }).join("") + '</ol><p>This skips the usual posting windows.' + (detail ? " " + esc(detail) : "") + '</p>' +
      (warm.length ? '<p class="now-warning">This also ends warm-up for ' + warm.map(function (a) { return esc(fAcc(a.account)); }).join(" and ") + '.</p>' : '') +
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
    if (!sample() && row && !postItem(row.edit)) {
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
  function sendCard(eid, ab) {
    if (sample() || state.taking[eid]) return;
    state.taking[eid] = true; state.autoMsg = null; draw();
    post("farm/autopost", ab).then(function (res) {
      state.taking[eid] = false;
      if (res && res.s === 200 && res.j && res.j.ok) {
        var its = res.j.items || [];
        state.autoMsg = { id: eid, ok: true, text: (res.j.now ? "✓ Going now: " : "✓ Scheduled: ") + its.map(function (x) { return fAcc(x.account) + " " + dayWord(x.day) + " " + fTime(x.at); }).join(" · ") + ". Check captions in Calendar." };
        state.readyOk = state.autoMsg.text; /* the card leaves the shelf: the line is said above it */
        delete (state.tick || {})[eid]; delete (state.autoPick || {})[eid];
        /* 14 Dec 2026: the calendar opens on the day just filled; the day asked for is done */
        if (ab.day) { state.fsDay = ab.day; if (ab.day === state.ccDay) state.ccDay = ""; }
        loadPosts(); loadFarm();
      } else state.autoMsg = { id: eid, ok: false, text: (res && res.j && res.j.error) || "Couldn't schedule it. Try again." };
      draw();
    }, function () { state.taking[eid] = false; state.autoMsg = { id: eid, ok: false, text: "No connection. Try again." }; draw(); });
  }
  function fAct(path, body, id, okText) {
    if (sample()) { state.fMsg = { ok: false, text: "Sample: nothing is saved." }; farmPatch(); return Promise.resolve(false); }
    state.fBusy = id || "x"; state.fErr = null; farmPatch();
    return post(path, body).then(function (res) {
      state.fBusy = "";
      if (res && res.s === 200 && res.j && res.j.ok) {
        state.fArm = ""; state.fMove = ""; state.fEdit = ""; state.fOpt = ""; state.fRm = null;
        state.fMsg = okText ? { ok: true, text: okText } : null;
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
    var t = ev.target.closest && ev.target.closest("[data-fmacc],[data-fmaccback],[data-fmstab],[data-fmsview],[data-fmcancel],[data-fmcancelyes],[data-fmcancelno],[data-fmmove],[data-fmnow],[data-fmmovex],[data-fmretry],[data-fmcapedit],[data-fmcapx],[data-fmcapnew],[data-fmwarm],[data-fmwarmed],[data-fmsearch],[data-fmterm],[data-fmpause],[data-fmauto]," +
      "[data-csrefresh],[data-csfocus],[data-csphonejump],[data-csallacc],[data-cstools],[data-csneeds],[data-csday],[data-csreset],[data-csplat],[data-fmpanel],[data-fmtrack],[data-fmfollow],[data-fmengage],[data-fmcomments],[data-fmaroundon],[data-fmopt],[data-fmoptx],[data-fmrm],[data-fmrmyes],[data-fmrmno],[data-fmsfilter],[data-fmsnav],[data-fmsday],[data-fmvr],[data-fmstorywhen]");
    if (!t || !inFarm()) return;
    var g = function (k) { return t.getAttribute(k); };
    if (t.hasAttribute("data-fmacc")) { state.fview = ""; state.rp = null; state.af = null; state.facc = g("data-fmacc"); state.faccData = null; state.fMsg = null; state.fPanel = ""; state.acTab = "overview"; state.acRm = ""; state.acSet = null; state.addAcc = null; state.fErr = null; if (state.sub !== "farm") setArea("farm"); else farmPatch(); loadFacc(state.facc); return; }
    if (t.hasAttribute("data-fmaccback")) { state.rp = null; state.af = null; state.facc = ""; state.faccData = null; state.fMsg = null; state.fPanel = ""; state.acRm = ""; state.acSet = null; farmPatch(); return; }
    if (t.hasAttribute("data-csrefresh")) { loadFarm(); return; }
    if (t.hasAttribute("data-csphonejump")) {
      state.csPhone = g("data-csphonejump");
      if (state.sub === "phones") {
        state.fsPlatform = state.fsAcc = ""; state.fsHide = {}; state.csFocus = "all";
        state.fsDay = fDay(Date.now()); state.fsView = "week"; state.csTools = false; setArea("sched");
      } else { state.csFocus = ""; farmPatch(); }
      return;
    }
    if (t.hasAttribute("data-csallacc")) { state.fsAcc = ""; farmPatch(); return; }
    if (t.hasAttribute("data-csfocus")) { state.csFocus = g("data-csfocus"); farmPatch(); return; }
    if (t.hasAttribute("data-cstools")) { state.csTools = !state.csTools; farmPatch(); return; }
    if (t.hasAttribute("data-csneeds")) { state.csNeeds = !state.csNeeds; farmPatch(); return; }
    if (t.hasAttribute("data-csday")) {
      state.fsDay = g("data-csday"); farmPatch();
      /* 15 Dec 2026: in the month the day's agenda is under the grid: bring it into view */
      if (state.fsView === "month") { var ag = document.querySelector(".cs-calendar .cs-head"); if (ag && ag.scrollIntoView) ag.scrollIntoView({ block: "nearest" }); }
      return;
    }
    if (t.hasAttribute("data-csreset")) { state.fsHide = {}; if (state.ccQ) state.ccQ.sched = ""; state.csPhone = state.csFocus = state.fsPlatform = state.fsAcc = ""; farmPatch(); return; }
    if (t.hasAttribute("data-csplat")) { state.fsPlatform = g("data-csplat"); if (state.fsPlatform === "youtube") state.csFocus = ""; if (state.fsPlatform && state.fsAcc && !state.fsAcc.startsWith(state.fsPlatform + ":")) state.fsAcc = ""; farmPatch(); return; }
    if (t.hasAttribute("data-fmstab")) { state.fsView = "list"; state.fsTab = g("data-fmstab"); farmPatch(); return; }
    if (t.hasAttribute("data-fmsview")) { state.fsView = g("data-fmsview"); farmPatch(); return; }
    /* the calendar: filter, earlier / today / later, a day opens its Day view */
    if (t.hasAttribute("data-fmsfilter")) { var hide = state.fsHide || (state.fsHide = {}); hide[g("data-fmsfilter")] = !hide[g("data-fmsfilter")]; farmPatch(); return; }
    if (t.hasAttribute("data-fmsnav")) {
      var st0 = Number(g("data-fmsnav")), v0 = state.fsView || "week", d0 = state.fsDay || fDay(Date.now());
      if (!st0) state.fsDay = fDay(Date.now());
      else if (v0 === "month") { var md = new Date(d0.slice(0, 8) + "01T12:00:00Z"); md.setUTCMonth(md.getUTCMonth() + st0); state.fsDay = md.toISOString().slice(0, 10); }
      else state.fsDay = dayShift(d0, st0 * (v0 === "week" ? 7 : 1));
      farmPatch(); return;
    }
    if (t.hasAttribute("data-fmsday")) {
      state.fsDay = g("data-fmsday"); state.fsView = "day"; farmPatch();
      var day = document.querySelector(".cs-calendar .cs-nav");
      if (day) { day.tabIndex = -1; day.focus({preventScroll:true}); day.scrollIntoView({block:"nearest"}); }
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
    if (t.hasAttribute("data-fmretry")) {
      var check = t.hasAttribute("data-needscheck");
      var checked = $("absent-" + g("data-fmretry"));
      if (check && !(checked && checked.checked)) { if (checked) checked.focus(); return; }
      fAct("farm/retry", { item: g("data-fmretry"), checkedAbsent:check }, g("data-fmretry"), "✓ Back on the schedule."); return; }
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
    if (t.hasAttribute("data-fmauto")) {
      var eid = g("data-fmauto"), eit = postItem(eid);
      if (!eit || state.taking[eid] || nowReview || t.disabled || draftBlocked(eit)) return;
      if (sample()) { state.autoMsg = { id: eid, ok: false, text: "Sample: nothing is saved." }; draw(); return; }
      /* Accounts v3: the accounts ticked on the card, in one press; a day, now, the cover frame, a first comment */
      var el0 = schedAccounts(eit), on0 = tickedFor(eit, el0);
      if(shortBlocked(eit,on0))return;
      if (!on0.length) { state.autoMsg = { id: eid, ok: false, text: "Tick the accounts it goes to." }; draw(); return; }
      if (eit.hers || eit.style === "hj-photo" || eid.indexOf("__hj-photo__") >= 0) {
        var consent = $("photo-consent-" + eid);
        if (!consent || !consent.checked) { if (consent) consent.focus(); return; }
      }
      var box = t.closest(".fmautowrap"), q = function (sel) { var el = box && box.querySelector(sel); return el ? String(el.value || "").trim() : ""; };
      var ab = { name: eid, accounts: on0 }, ad = q(".fmao-day"), ac = q(".fmao-cover"), am = "";
      if(eit.draft) ab.captionVersion=eit.draft.version;
      if (ad === "expired") { state.autoMsg = { id: eid, ok: false, text: "Choose a new date before scheduling." }; patchPost(eid); return; }
      if (ad === "now") ab.now = true; else if (ad) ab.day = ad;
      if (ac) ab.coverSec = Number(ac); if (am) ab.firstComment = am;
      if (ab.now) {
        nowAsk(t, eit.title || songTitle(eit.song) || eid, function () {
          var current = postItem(eid);
          if (!current || !postWhere(eid) || postWhere(eid).taken || state.taking[eid] || q(".fmao-day") !== "now" || q(".fmao-cover") !== ac ||
              (consent && !consent.checked) || (current.title || "") !== (eit.title || "") || draftBlocked(current) ||
              (current.draft && current.draft.version!==ab.captionVersion)) return null;
          return nowSelection(tickedFor(current, schedAccounts(current)), null, eid);
        }, function (targets, opened) {
          ab.nowTargets = targets;
          ab.reviewAt = opened;
          if (consent && consent.checked) ab.photoConsent = true;
          ab.accounts = targets.map(function (a) { return a.account; });
          sendCard(eid, ab);
        }, function () { state.autoMsg = { id: eid, ok: false, text: nowStale() }; patchPost(eid); });
        return;
      }
      /* A chosen day still uses the calendar preview. */
      if(ab.day==="pick") { if(!calMay())return;ab.day=fDay(Date.now()); }
      if (ab.day && calMay()) { state.autoMsg = null; calAsk({ op: "add", edit: eid, day: ab.day, accounts: on0, coverSec: ab.coverSec, captionVersion:ab.captionVersion }, eit.title || songTitle(eit.song) || "", "library"); return; }
      sendCard(eid, ab);
    }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (!t || !t.hasAttribute || !inFarm()) return;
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
      var id = f.getAttribute("data-fmcapform"), c = $("fmCapIn");
      fAct("farm/caption", { item: id, caption: c ? c.value : "" }, id, "✓ Caption saved.");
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
  /* Content › Ready to post: "Autopost on the iPhone farm" for a group with farm accounts. Pamba round 2: options under
     it (a day: HQ still picks the minute; the cover frame; a first comment). Ready drafts carry over. Other captions are requested for each app. */
  function autoBtn(it, on) {
    /* Accounts v3: `on` = the account ids ticked on the card (it was the record's id) */
    on = Array.isArray(on) ? on : [];
    var f = state.farm;
    if (!f || f.error) return "";
    var m = state.autoMsg && state.autoMsg.id === it.id ? '<p class="ednote ' + (state.autoMsg.ok ? "" : "edwarn") + '">' + esc(state.autoMsg.text) + "</p>" : "";
    var today = fDay(Date.now()), opts;
    /* 15 Dec 2026 (clarity round 3): what was chosen on this card (When, cover frame) is kept. A redraw of Ready (the
       5-minute refresh, an upload finishing, another card scheduled) put When back to "Next free time" without a
       word, so Schedule could go to a different day than the one picked. */
    var pk = (state.autoPick || {})[it.id] || {}, has = Object.prototype.hasOwnProperty.call(pk, "day"), want = has ? pk.day : state.ccDay || "";
    var expired = want && want !== "now" && want !== "pick" && want < today;
    opts = (expired ? '<option value="expired">Choose a new date</option>' : '') +
      '<option value="">Next free time</option><option value="now"' + (want === "now" ? " selected" : "") + ">Now · review before posting</option>";
    for (var i = 0; i < 14; i++) { var dd = dayShift(today, i); opts += '<option value="' + dd + '"' + (dd === want ? " selected" : "") + ">" + esc(dayWord(dd)) + "</option>"; }
    /* a day asked for from the calendar that is further out than the list */
    if (/^\d{4}-/.test(want) && want > dayShift(today, 13)) opts += '<option value="' + esc(want) + '" selected>' + esc(dayWord(want)) + "</option>";
    if (calMay()) opts += '<option value="pick"' + (want === "pick" ? " selected" : "") + ">Choose another date…</option>";
    var label = !on.length ? "Tick an account" : on.length > 1 ? "Schedule to " + on.length + " accounts" : "Schedule";
    /* Accounts v2: Schedule is the card's one button; when it goes is right above it, the rest is folded */
    return '<div class="fmautowrap"><label class="fmfld fmwhen">When <small class="dmeta">HQ picks the minute</small><select class="fmao-day">' + opts + "</select></label>" +
      '<button type="button" class="edok edwide" data-fmauto="' + esc(it.id) + '" data-label="' + esc(label) + '"' + (state.taking[it.id] || !on.length || draftBlocked(it) || shortBlocked(it,on) ? " disabled" : "") + ">" + (state.taking[it.id] ? "Scheduling…" : on.length && want === "now" ? "Post now" : label) + "</button>" +
      '<details class="fmautoopt"' + (pk.cover ? " open" : "") + '><summary>More options</summary>' +
      '<label class="fmfld">Cover frame <small class="dmeta">seconds into the video (optional)</small><input type="number" class="fmao-cover" min="0" max="600" step="0.1" inputmode="decimal"' + (pk.cover ? ' value="' + esc(pk.cover) + '"' : "") + "></label>" +
        '<p class="dmeta">Automatic comments are disabled.</p>' +
      '<p class="dmeta edsmall">' + (on.length > 1 ? 'TikTok first, then Instagram. ' : '') + 'Each app gets its own caption. Edit them in Calendar.</p></details></div>' + m;
  }
  /* ---- Calendar actions (14 Dec 2026): schedule a Library video on a chosen day, move a video to another day, make
     room on a taken day. The page states what is wanted; the server answers with a preview (calendar/plan) and only
     that preview's `rev` is applied (calendar/apply). The page never picks a time. Owner only, never in the sample.
     The sheet lives outside every redrawn area, so a refresh never closes it or loses a choice. ---- */
  var calSeq = 0;
  function calMay() { var m = me(); return !sample() && (m ? m.owner === true : !!state.farm && state.farm.canManageStudio === true); }
  function calDayOk(d) { var t = fDay(Date.now()); return /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d >= t && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d; }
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
      state.autoMsg = { id: c.req.edit, ok: true, text: text }; state.readyOk = text;
      delete (state.tick || {})[c.req.edit]; delete (state.autoPick || {})[c.req.edit];
      if (c.req.day === state.ccDay) state.ccDay = "";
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
        "</span><strong>" + (c.req && c.req.pair ? "After TikTok confirms, via API" : "Follows phone posts" +
          (g.channel.follows ? " planned for " + esc(dayWord(g.channel.follows)) : "")) + "</strong></li>" : "") + "</ul></div>";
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
    var destinations = (q.accounts || []).length + (q.pair && q.pair.channelId ? 1 : 0);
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
    var t = ev.target && ev.target.closest && ev.target.closest("[data-calx],[data-calgo],[data-calday],[data-calmove],[data-calupload],[data-caladd]");
    if (!t) return;
    if (t.hasAttribute("data-calupload")) {
      if (!inFarm() || sample()) return;
      var ud = t.getAttribute("data-calupload");
      if(canCompose() && document.createElement && typeof HTMLDialogElement!=="undefined"){
        composerOpen(ud,t.getAttribute("data-pw-time"));return;
      }
      state.ccDay = calDayOk(ud) ? ud : ""; state.up = state.up || { kind: "", title: "", song: "" }; state.upOk = ""; state.readyMsg = "";
      setArea("post", "ready"); return;
    }
    if (t.hasAttribute("data-caladd")) {
      /* a future date opens the Library, with that day picked on every card's When */
      if (!inFarm() || sample()) return;
      var ad0 = t.getAttribute("data-caladd");
      state.ccDay = calDayOk(ad0) ? ad0 : ""; state.readyMsg = ""; setArea("post", "ready"); return;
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
    return h + (acc ? "" : '<div class="edacts su-links"><button type="button" class="fm-text" data-sugo="sched">Open the calendar ›</button><button type="button" class="fm-text" data-sugo="post">Library ›</button></div>') + "</section>";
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
  /* an account's last health check in words, by account id: ok (recent and clear), stale, none, bad */
  /* a Library card's own choices, as they are made */
  function autoPickNote(ev) {
    var t = ev.target, box = t && t.closest && t.classList && (t.classList.contains("fmao-day") || t.classList.contains("fmao-cover")) ? t.closest(".fmautowrap") : null;
    var btn = box && box.querySelector && box.querySelector("[data-fmauto]"), id = btn && btn.getAttribute("data-fmauto");
    if (!id) return;
    var pk = (state.autoPick = state.autoPick || {})[id] || (state.autoPick[id] = {});
    if (t.classList.contains("fmao-day")) {
      pk.day = t.value;
      if (!btn.disabled) btn.textContent = t.value === "now" ? "Post now" : btn.getAttribute("data-label") || "Schedule";
    } else pk.cover = String(t.value || "").trim();
  }
  document.addEventListener("change", autoPickNote);
  document.addEventListener("input", autoPickNote);
  /* 15 Dec 2026 (clarity round 3): a background answer never redraws Ready under a field being typed in (the upload's
     name, a cover frame): what it brought is drawn at the next redraw, and every typed value is in state by then */
  function typingInReady() {
    var a = document.activeElement;
    return !!(a && a.closest && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName || "") && a.type !== "checkbox" && a.type !== "file" && a.closest("#editsBody .upform, #editsBody .fmautowrap, #editsBody .libcaption"));
  }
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
  /* one entry per niche that posts: the categories it takes and how many posts a day its fastest phone account needs */
  function suTakers() {
    var su = state.setup && !state.setup.error ? state.setup : null, f = state.farm && !state.farm.error ? state.farm : null;
    if (!su) return null;
    return (su.pages || []).filter(function (pg) { return pg && !pg.retired && !pg.notSet; }).map(function (pg) {
      var accs = f ? (f.accounts || []).filter(function (a) { return a.page === pg.id && a.status === "posting" && !a.paused && a.enabled !== false && !a.trackOnly; }) : [];
      var per = accs.map(function (a) { var v = paceOf(a.posting); return ((v.first10 != null && (a.postDay || 0) < 10 ? v.first10 : v.posts) || 0) / v.everyDays; }).filter(function (n) { return n > 0; });
      return { id: pg.id, styles: stylesOfPg(pg), perDay: per.length ? Math.max.apply(null, per) : null };
    }).filter(function (t) { return t.styles.length; });
  }
  function coverModel() {
    var L = SU(), p = state.posts && !state.posts.error ? state.posts : null, takers = suTakers();
    if (!L || !p || !takers) return null;
    return L.suiteMakeNext({ banks: bankList(p).filter(function (b) { return !b.own; }), takers: takers, approvals: L.suiteApprovals(state.scores && !state.scores.error ? state.scores : null, groupKeyOfStyle) });
  }
  /* Jobs and downloads have one home. These two controls reveal the real panels in place.
     Count refreshes leave focus, entered links and a manually opened history alone. */
  function makeCounts() {
    var ov = state.overview, jobs = ov && Array.isArray(ov.jobs) ? ov.jobs : null;
    var active = jobs ? jobs.filter(function (j) { return !/^(done|failed|cancelled)$/.test(j.state || ""); }).length : 0;
    var failed = jobs ? jobs.filter(function (j) { return j.state === "failed"; }).length : 0;
    return {
      edJobs: jobs ? (active ? active + " going" : "None going") + (failed ? " · " + failed + " failed" : "") : "Checking…",
      fmDl: state.dl2 && state.dl2.error ? "Unavailable" : dlCountWords().replace(/^ · /, "") || ""
    };
  }
  function makeJumpHtml() {
    var counts = makeCounts();
    return '<nav class="su-jump" aria-label="Make activity">' + ["edJobs", "fmDl"].map(function (id) {
      return '<button type="button" data-mkjump="' + id + '" aria-controls="' + id + '" aria-expanded="' + (state.mkPanel === id) + '"><span>' +
        (id === "edJobs" ? "Jobs" : "Film downloads") + '</span><small id="' + id + 'Count"' + (counts[id] ? "" : " hidden") + '>' + esc(counts[id]) + '</small></button>';
    }).join("") + "</nav>";
  }
  function makeActivityPatch() {
    if (state.sub !== "make") return;
    var counts = makeCounts(), side = $("mkPanels");
    if (side) side.hidden = !state.mkPanel;
    ["edJobs", "fmDl"].forEach(function (id) {
      var to = $(id), count = $(id + "Count"), on = state.mkPanel === id;
      if (count) {
        count.textContent = counts[id]; count.hidden = !counts[id];
        if (count.parentNode && count.parentNode.setAttribute) count.parentNode.setAttribute("aria-expanded", String(on));
      }
      if (to) to.hidden = !on;
    });
  }
  function makePanel(id, toggle) {
    if (id !== "edJobs" && id !== "fmDl") return;
    var choice = toggle && state.mkPanel === id ? "" : id;
    if (choice !== "edJobs") {
      state.finOpen = false;
      var fin = document.querySelector && document.querySelector("#edJobs details.fmfin");
      if (fin) fin.open = false;
    }
    if (choice !== "fmDl") {
      state.dlFinOpen = false;
      var downloads = $("fmDlFin");
      if (downloads) downloads.open = false;
    }
    state.mkPanel = choice;
    makeActivityPatch();
  }
  /* What performed: like-for-like views only, with what is not known said next to it */
  var SU_DIMS = [["category", "By category"], ["song", "By song"], ["time", "By posting time"], ["app", "By app"], ["edit", "Same video on several accounts"]];
  function perfName(dim, k) {
    if (dim === "category") return GROUP_WORD[k] || k;
    if (dim === "song") return songTitle(k);
    if (dim === "app") return AV_WORD[k] || k;
    if (dim === "edit") { var p = state.posts, it = p && !p.error ? (p.taken || []).concat(p.items || []).filter(function (x) { return x.id === k; })[0] : null; return short(it && it.title ? it.title + (it.line ? " · " + it.line : "") : k); }
    return k;
  }
  function perfHtml() {
    var L = SU(), f = state.farm && !state.farm.error ? state.farm : null;
    if (!L || !f) return "";
    var key = ["72h","7d"].includes(state.suPerf) ? state.suPerf : "24h", span = key === "7d" ? "7 days" : key === "72h" ? "72 hours" : "24 hours";
    var v = L.suitePerf(f.schedule || [], { now: f.now, measure: key, hourOf: function (ms) { return Number(fTime(ms).slice(0, 2)) || 0; }, groupOf: groupKeyOfStyle });
    var h = '<div class="su-perf"><div class="su-perfh"><h3>What performed</h3><div class="fmseg" role="group" aria-label="Views read after">' + [["24h", "24 hours"], ["72h", "72 hours"], ["7d", "7 days"]].map(function (x) { return '<button type="button" data-superf="' + x[0] + '" aria-pressed="' + (key === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div></div>";
    h += '<p class="dmeta">Views as read ' + span + " after posting, so every post is compared at the same age. " + (v.n ? v.n + (v.n === 1 ? " post" : " posts") + " measured · typical " + esc(fNum(v.median)) + " views (the middle one)." : "No readings yet for " + span + " after posting.") + "</p>";
    if (v.n && !v.enough) h += '<p class="ednote">Too few to compare: ' + v.min + " measured posts are needed in a group before it is ranked.</p>";
    if (v.n) SU_DIMS.forEach(function (d) {
      var rows = v.dims[d[0]];
      if (!rows.length) return;
      h += '<table class="su-tab"><caption>' + d[1] + (d[0] === "time" ? " · " + esc(fz().replace("_", " ")) : "") + '</caption><thead><tr><th scope="col">' + (d[0] === "edit" ? "Video" : d[1].replace(/^By /, "").replace(/^./, function (c) { return c.toUpperCase(); })) + '</th><th scope="col">Posts</th><th scope="col">Typical views</th><th scope="col">Against all</th></tr></thead><tbody>' +
        rows.slice(0, 6).map(function (r) {
          return '<tr><th scope="row">' + esc(perfName(d[0], r.key)) + "</th><td>" + r.n + "</td><td>" + esc(fNum(r.median)) + (r.n > 1 ? " <small>" + esc(fNum(r.min)) + "–" + esc(fNum(r.max)) + "</small>" : "") + "</td><td>" + (r.comparable && r.vs != null ? r.vs + "×" : "<small>too few</small>") + "</td></tr>";
        }).join("") + "</tbody></table>";
    });
    var u = v.unknown, bits = [];
    if (u.waiting) bits.push(u.waiting + " too new to read");
    if (u.unread) bits.push(u.unread + " with no reading at that age");
    if (u.source) bits.push(u.source + (u.source === 1 ? " uploaded video" : " uploaded videos") + " with no song or category on record");
    return h + '<p class="dmeta su-unk">' + (bits.length ? "Not counted or not known: " + esc(bits.join(" · ")) + ". " : "") + "Views by hook are unknown: a booking does not record the hook. Review approval by hook is in How it's learning.</p></div>";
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
    var t = ev.target && ev.target.closest && ev.target.closest("[data-sugo],[data-surefresh],[data-mkjump],[data-superf],[data-calbatch],[data-calbweek],[data-calbkeep]");
    if (!t) return;
    if (t.hasAttribute("data-surefresh")) { loadFarm(); return; }
    if (t.hasAttribute("data-superf")) { state.suPerf = ["72h","7d"].includes(t.getAttribute("data-superf")) ? t.getAttribute("data-superf") : "24h"; ccPatch(true); var b = document.querySelector && document.querySelector('[data-superf="' + state.suPerf + '"]'); if (b && b.focus) b.focus({ preventScroll: true }); return; }
    if (t.hasAttribute("data-mkjump")) { makePanel(t.getAttribute("data-mkjump"), true); return; }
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
      state.fsPlatform = ""; state.csPhone = ""; state.fsHide = {}; state.fsAcc = t.getAttribute("data-suacc") || "";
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
    var ov = state.overview, s = state.sub;
    if (s === "review") return reviewHtml();
    if (s === "post") return state.post === "done" ? trackingHtml(state.track, true) : state.post === "waiting" ? waitingHtml() : readyHtml();
    if (s === "make") return '<div id="mkTools">' + makeJumpHtml() + '</div>' +
      '<div class="fmside" id="mkPanels"' + (state.mkPanel ? "" : " hidden") + '>' +
      '<section class="fmjobs" id="edJobs" aria-label="Jobs"' + (state.mkPanel === "edJobs" ? "" : " hidden") + '><div id="edJobsBody">' + jobsHtml(ov) + '</div></section>' +
      '<section class="fmdl" id="fmDl" aria-label="Film downloads"' + (state.mkPanel === "fmDl" ? "" : " hidden") + '><div id="fmDlBody">' + dlHtml() + '</div></section></div>' +
      '<div class="fmmake' + (mkScreen() === "group" ? " mkin" : "") + '"><div id="fmMakeForm">' + makeHtml(ov) + "</div></div>";
    if (s === "home") return homeHtml(); /* Accounts v2 */
    if (s === "phones") return phonesHtml();
    return farmAreaHtml(); /* 8 Dec 2026: the iPhone farm (Accounts and Schedule) */
  }
  function drawMain() {
    var m = $("edMain");
    if (!m) return;
    if (state.sub === "post") stopVideos();
    var cq = ccHold();
    replaceHere(m, mainHtml());
    ccBack(cq);
    if (state.sub === "post") { adopt(m); watchVideos(m); }
    if (state.sub === "make" && mkScreen() !== "chooser") mkPush(); /* 7 Dec 2026 (Make chooser): back here this visit, on a group */
    if (state.sub === "review" || state.sub === "home") { var W = window.HQWorkspace; if (W && W.redraw) W.redraw(); }
  }
  function drawJobs() { var j = $("edJobsBody"); if (j && state.sub === "make") replaceHere(j, jobsHtml(state.overview)); makeActivityPatch(); }
  var PLATS = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["youtube", "YouTube"]]; /* 7 Dec 2026 (Accounts): + YouTube */
  var TALLY = [["missing", "Red"], ["downloaded", "Downloaded"], ["posted", "Posted"], ["day", "Posted that day"], ["nohandle", "No handle"]];
  function dayShift(day, n) { var d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayWord(day) { var d = new Date(day + "T12:00:00Z"); return isNaN(d.getTime()) ? day : DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]; }
  /* "Kevin checked TikTok today 10:12: nothing posted" (the latest look per platform) */
  function checkLine(pg, t) {
    return PLATS.filter(function (x) { return pg[x[0]]; }).map(function (x) {
      var c = pg.checks && pg.checks[x[0]];
      if (x[0] === "youtube") return c && c.match === "exact" ? "Last YouTube match on " + dayWord(c.day) : "No YouTube confirmation here yet. Check Calendar";
      if (!c) return "No " + x[1] + " check yet";
      var when2 = c.day === t.today ? "today " + hm(c.at) : c.day === dayShift(t.today, -1) ? "yesterday" : dayWord(c.day);
      /* 6 Dec 2026 (Pages fix round, persona): a name alone (Kevin, Steve) didn't say it was the bot checking the page */
      return x[1] + " checked" + " " + when2 + ": " + (c.match === "exact" ? "matched a video" : c.match === "day" ? "the account posted" : "nothing posted");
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
      '<p class="dmeta">Taken ' + (displayOwner(it.by) ? "by "+esc(it.by)+" · " : "") + esc(takenWhen(it.at)) + post2 + "</p>";
    if (keys.length) h += '<ul class="edplats">' + keys.map(function (x) { return platLi(plats[x[0]]); }).join("") + "</ul>";
    var ask = markAsk(it.edit, it.markable);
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
    var h = done ? '<p class="edhead">What was posted in the last ' + esc(t.days || 30) + " days, by what it is and the accounts it went to.</p>"
      : '<p class="edhead">Every video taken for its accounts in the last ' + esc(t.days || 30) + " days, and whether it was seen posted. Red: nothing seen 48 h after it was taken.</p>";
    var tally = TALLY.filter(function (x) { return Number(c[x[0]]) > 0; });
    if (tally.length) h += '<div class="edtally">' + tally.map(function (x) { return '<span class="edtl s-' + x[0] + '"><b>' + esc(c[x[0]]) + "</b> " + x[1] + "</span>"; }).join("") + "</div>";
    var pages = t.pages || [];
    if (!pages.length) return h + '<div class="wscard"><p>No accounts yet. Add your first one in Accounts.</p><button type="button" class="copybtn" data-farea="farm">Accounts</button></div>';
    /* 7 Dec 2026 (Make rework): grouped (Movie edits, Bad girl, Girl Power (BR)): a page posts one group's edits.
       7 Dec 2026 (Accounts): an account group that handles several styles shows under each, with that style's edits
       (an edit whose style it can't tell stays under the group's first style) */
    var order = ((t.groups && t.groups.length ? t.groups : GROUPS_DEF)).map(function (g) { return [g.key, g.label]; });
    var known = order.map(function (g) { return g[0]; });
    var styleOfItem = function (pg, it) { var st = stylesOfPg(pg), k = it.group || ""; if (!k) order.forEach(function (o) { if (o[1] === it.presetName) k = o[0]; }); return st.indexOf(k) >= 0 ? k : st[0]; };
    var byGroup = order.map(function (g) {
      return { key: g[0], label: g[1], pages: pages.filter(function (pg) { return stylesOfPg(pg).indexOf(g[0]) >= 0; }).map(function (pg) {
        if (stylesOfPg(pg).length < 2) return pg;
        var o = {}; Object.keys(pg).forEach(function (k) { o[k] = pg[k]; });
        o.items = (pg.items || []).filter(function (it) { return styleOfItem(pg, it) === g[0]; });
        return o;
      }) };
    });
    var rest = pages.filter(function (pg) { return !stylesOfPg(pg).some(function (k) { return known.indexOf(k) >= 0; }); });
    if (rest.length) byGroup.push({ key: "", label: "Other account groups", pages: rest });
    byGroup = byGroup.filter(function (g) { return g.pages.length; });
    return h + byGroup.map(function (g) {
      var n = 0; g.pages.forEach(function (pg) { n += (pg.items || []).length; });
      return '<section class="fmsec fmtrkgroup"><h2 class="t-lbl">' + esc(g.label) + " · " + n + "</h2>" + g.pages.map(trackPageHtml).join("") + "</section>";
    }).join("");
    function trackPageHtml(pg) {
      var warm = Array.isArray(pg.warming) ? pg.warming : [];
/* Accounts v2: the card is headed by its accounts (it was the group's name with the handles under it) */
      var hand = PLATS.filter(function (x) { return pg[x[0]] && warm.indexOf(x[0]) >= 0; }).map(function (x) { return x[1] + " not ready for posts yet"; });
      var cl = checkLine(pg, t);
      return '<section class="wscard edtrkpage"><h3>' + esc(setLine(pg) || pg.name) + (pg.retired ? ' <span class="edret">retired</span>' : "") + "</h3>" +
        '<p class="dmeta">' + [hand.join(" · "), setLine(pg) ? "" : "No handle yet", displayOwner(pg.runBy) ? "run by " + esc(displayOwner(pg.runBy)) : ""].filter(Boolean).join(" · ") + "</p>" +
        (cl ? '<details class="fold edcheckfold"><summary>Last checked</summary><p class="edchecks">' + esc(cl) + "</p></details>" : "") +
        ((pg.items || []).length ? '<div class="edtrks">' + pg.items.map(trackItem).join("") + "</div>" : '<p class="dnone">' + (done ? "Nothing posted here in the last " : "Nothing taken for these accounts in the last ") + esc(t.days || 30) + " days.</p>") +
        (done && pg.held ? '<button type="button" class="fm-text" data-fpost="waiting">' + esc(pg.held) + (pg.held === 1 ? " more is" : " more are") + " waiting to be posted ›</button>" : "") + "</section>";
    }
  }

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
  function clampThr(v, dflt) { var n = parseInt(v, 10); return isNaN(n) ? (dflt == null ? 5 : dflt) : Math.max(0, Math.min(100, n)); }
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
  var PLAT_WORD = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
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
    }).join("") + "</ul>" : '<p class="dnone">None recorded by hand yet.' + (r.tracked ? "" : " The videos HQ sent it are in Library › Posted and under Activity.") + "</p>";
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
      "<p>Deletes every video still waiting in HQ: everything in <b>Library › Ready</b> and <b>Library › Going out</b>, and the Review list. " +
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
        state.posts = null; state.review = null; state.decided = {};
        asking["posts"] = null; asking["review"] = null;
        loadPosts(); loadTracking(); loadCount();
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

  /* ---------- videos: play what's on screen, muted; tap for sound ----------
     8 Dec 2026 (Luke: "let's try to get all the previews to load quicker"). Measured on a throttled phone bench (4G:
     9 Mbps, 150 ms; docs/HANDOFF.md has the numbers): every card on screen started its whole preview at the same time
     (1.5 to 3.4 MB each), so the first card's first frame waited behind the others; a card was black until its video
     came in; and on Safari every redraw (Make and back, a genre chip) built new <video>s that fetched everything again.
     Now:
       · a card shows its poster (the Mac's first frame, it.poster) the moment the list lands;
       · the previews start ONE AT A TIME: the cards on screen first, top to bottom, the next one when the one before
         has its first frame (or after VQ_WAIT_MS); then, once every card on screen can play on, the first card below
         the screen is started (preload metadata), so a scroll starts at once; nothing further down is asked for;
       · a <video> that has started is kept (up to POOL_MAX, by its address) and put back into its card when the list
         is drawn again: what it has loaded is never fetched twice. */
  var POOL_MAX = 12, VQ_WAIT_MS = 2500;
  var pool = {}, poolOrder = [], vqBusy = null, vqTimer = 0;
  function posterOf(it) { var p = it && it.poster; return typeof p === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p) ? p : ""; }
  function inPage(el) { var de = document.documentElement; return !!(el && de && de.contains && de.contains(el)); }
  function vUrl(v) { return (v && v.getAttribute && v.getAttribute("data-src")) || ""; }
  function keep(v) {
    var u = vUrl(v);
    if (!u) return;
    pool[u] = v;
    poolOrder = poolOrder.filter(function (x) { return x !== u; });
    poolOrder.push(u);
    while (poolOrder.length > POOL_MAX) {
      var old = poolOrder.shift(), ov = pool[old];
      delete pool[old];
      /* one no longer on the page lets its bytes go */
      if (ov && !inPage(ov)) { try { ov.removeAttribute("src"); ov.load(); } catch (e) {} }
    }
  }
  /* the list was drawn again: each card gets back the <video> it had (same address), with what it has loaded */
  function adopt(root) {
    if (!root || !root.querySelectorAll) return;
    [].forEach.call(root.querySelectorAll("video[data-src]"), function (v) {
      var kept = pool[vUrl(v)];
      if (!kept || kept === v || !v.parentNode || (reel && reel.v === kept)) return;
      kept.muted = state.sound !== kept.getAttribute("data-eid");
      if (v.getAttribute("poster") && !kept.getAttribute("poster")) kept.setAttribute("poster", v.getAttribute("poster"));
      v.parentNode.replaceChild(kept, v);
    });
  }
  function reduceMotion() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function playCard(v) {
    if (reel || (reduceMotion() && state.sound !== v.getAttribute("data-eid"))) return;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function startVideo(v, how) {
    if (!v.getAttribute("src")) { v.preload = how; v.src = vUrl(v); }
    else if (how === "auto" && v.preload !== "auto") v.preload = "auto";
    keep(v);
  }
  /* the next preview to start: the first card on screen without one, else the first card below the last one on screen
     (its first bytes only). One at a time. */
  /* which one next: {v, how} / "wait" (the next card waits for the ones on screen) / null (nothing to start) */
  function vqPick(vids) {
    var next = null, last = -1;
    for (var i = 0; i < vids.length; i++) {
      if (!vids[i].__vis) continue;
      last = i;
      if (!next && (!vids[i].getAttribute("src") || vids[i].preload !== "auto")) next = vids[i];
    }
    if (next) return { v: next, how: "auto" };
    if (last < 0 || !vids[last + 1] || vids[last + 1].getAttribute("src")) return null;
    /* the next card waits until every card on screen can play on (it never takes their bandwidth) */
    if (vids.some(function (x) { return x.__vis && (x.readyState || 0) < 3 && !x.error; })) return "wait";
    return { v: vids[last + 1], how: "metadata" };
  }
  function vqPump() {
    if (vqBusy && inPage(vqBusy) && (vqBusy.readyState || 0) < 2 && !vqBusy.error) return;
    vqBusy = null; clearTimeout(vqTimer);
    var body = $("editsBody");
    if (!shown() || reel || !body) return;
    var pick = vqPick([].slice.call(body.querySelectorAll("video[data-src]")));
    if (pick === "wait") { vqTimer = setTimeout(vqPump, 800); return; }
    if (!pick) return;
    var next = pick.v, how = pick.how;
    var v = next, wasLoaded = (v.readyState || 0) >= 2;
    startVideo(v, how);
    if (how === "auto") playCard(v);
    if (wasLoaded) { vqPump(); return; }
    vqBusy = v;
    var done = function () {
      v.removeEventListener("loadeddata", done); v.removeEventListener("loadedmetadata", done); v.removeEventListener("error", done);
      if (vqBusy === v) { vqBusy = null; clearTimeout(vqTimer); vqPump(); }
    };
    v.addEventListener(how === "auto" ? "loadeddata" : "loadedmetadata", done);
    v.addEventListener("error", done);
    vqTimer = setTimeout(done, VQ_WAIT_MS);
  }
  function stopVideos() {
    if (observer) { observer.disconnect(); observer = null; }
    vqBusy = null; clearTimeout(vqTimer);
    [].forEach.call(document.querySelectorAll("#editsBody video"), function (v) { v.__vis = false; try { v.pause(); } catch (e) {} });
  }
  function watchVideos(root) {
    var vids = root.querySelectorAll("video[data-src]");
    if (!vids.length) return;
    /* 30 Nov 2026 (speed): a preview is fetched ONLY when its card is on screen and the Edits side is the one
       shown (the videos carry preload="none" and their address in data-src until then). A browser that cannot
       say what is on screen fetches none until one is tapped. */
    if (!("IntersectionObserver" in window)) return;
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        v.__vis = en.isIntersecting && en.intersectionRatio >= 0.5 && shown();
        if (v.__vis) { if (v.getAttribute("src") && v.preload === "auto") playCard(v); }
        else { try { v.pause(); } catch (e) {} }
      });
      vqPump();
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
      if (on) { startVideo(v, "auto"); v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    });
  }

  /* ---------- Full screen, with the app's buttons over it (8 Dec 2026) ----------
     Luke: "an option to view the preview in review at full screen with a tiktok and instagram layover". The Full screen
     button on a Review card (and on a Post › Ready card) opens the edit filling the phone (9:16; on a computer a phone-
     sized frame on a dark backdrop), playing with sound. A switch at the top: TikTok | Instagram | None (kept on this
     device, REEL_KEY). TikTok and Instagram draw that app's buttons over the video where the app puts them (measured from
     Luke's screenshots: the top tabs, the column of buttons on the right with counts, the name and caption bottom left,
     Follow / the red +, Instagram's progress line, the bar at the bottom) so the words burnt into the edit can be checked
     against what the app covers. The icons are drawn here (no app logos or files). The name is the account group's
     handle for that app when a group handles the edit's style (Accounts), else "yourpage"; the caption is the edit's
     post caption, else its on-screen line, else its song. None of the drawing takes a tap (pointer-events: none).
     Tap: pause / play (paused shows the controls: ✕, the switch, sound, and on Review the edit's place, Approve, Reject).
     Swipe up: the next edit on screen in Review. Swipe down: the one before (on the first, or in Ready: closes). Esc or
     ✕ closes; ↑ ↓ space and M on a keyboard. Approve takes two taps (it says "Tap again to approve"); Reject closes and
     opens the card's "Why?" box, the same as the card's own buttons (they are what the controls press). */
  var REEL_KEY = "bs_hq_reel_app", REEL_APPS = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["none", "None"]];
  var reel = null;
  function reelApp() { var a = ""; try { a = localStorage.getItem(REEL_KEY) || ""; } catch (e) {} return /^(tiktok|instagram|none)$/.test(a) ? a : "tiktok"; }
  function fullBtn(id, where) {
    return '<button type="button" class="edfull" data-efull="' + esc(id) + '" data-efullin="' + esc(where) + '" aria-label="Full screen">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
  }
  /* the group's handle on that app for an edit of this group (Accounts), else a made-up one */
  function reelHandle(group, app) {
    var pages = (state.setup && state.setup.pages) || (state.posts && state.posts.pages) || [];
    var pg = group ? pages.filter(function (p) { return p && !p.retired && stylesOfPg(p).indexOf(group) >= 0 && p[app]; })[0] : null;
    return pg ? String(pg[app]).replace(/^@+/, "") : "yourpage";
  }
  function reelItemOf(it, where) {
    var r = (it && it.recipe) || {}, hook = r.hook && r.hook.text ? String(r.hook.text).replace(/^[“"]+|[”"]+$/g, "") : "";
    var group = it.group || groupKeyOfStyle(r.style) || groupKeyOfStyle(it.style) || "";
    var url = where === "post" ? api("posts/" + encodeURIComponent(it.id) + "/preview") : it.preview && it.preview.id ? "/api/edits/preview/" + it.preview.id : "";
    return { id: it.id, where: where, url: url, poster: posterOf(it), group: group, wide: (r.style || it.style) === "movie-flow" && r.frame !== "tall",
      caption: String(where==="post" && it.draft ? (draftForms[it.id]||{}).value || it.draft.text || "" : r.post || it.post || hook || it.line || (r.song ? songTitle(r.song) : "") || "").replace(/\s+/g, " ").trim(),
      line: where === "post" ? String(it.title || songTitle(it.song) || "") : cardLine(it).head };
  }
  function reelList(where, id) {
    if (where === "post") {
      var all = ((state.posts && state.posts.items) || []).concat((state.posts && state.posts.taken) || []);
      var one = all.filter(function (x) { return x.id === id; })[0];
      return one ? [reelItemOf(one, "post")] : [];
    }
    var list = onScreen();
    if (!list.some(function (x) { return x.id === id; })) list = (Array.isArray(state.review) ? state.review : []).filter(function (x) { return x.id === id; });
    return list.filter(function (x) { return x.preview && x.preview.id; }).map(function (x) { return reelItemOf(x, "review"); });
  }
  /* made-up counts, the same every time for the same edit */
  function reelCounts(id) {
    var h = 2166136261;
    for (var i = 0; i < String(id).length; i++) { h ^= String(id).charCodeAt(i); h = Math.imul ? Math.imul(h, 16777619) >>> 0 : (h * 16777619) >>> 0; }
    var r = function (lo, hi) { h = (h * 1103515245 + 12345) >>> 0; return lo + (h % (hi - lo)); };
    var likes = r(800, 98000);
    return { likes: likes, comments: r(40, Math.max(60, Math.round(likes / 60))), saves: r(30, Math.max(50, Math.round(likes / 12))), shares: r(20, Math.max(40, Math.round(likes / 9))), reposts: r(60, Math.max(80, Math.round(likes / 14))) };
  }
  function kfmt(n, comma) {
    if (n >= 1e6) return (Math.round(n / 1e5) / 10) + "M";
    if (n >= 1e4) return (Math.round(n / 100) / 10) + "K";
    return comma && n >= 1000 ? Math.floor(n / 1000) + "," + String(n % 1000 + 1000).slice(1) : String(n);
  }
  /* the icons, drawn here in each app's manner (outline for Instagram, filled for TikTok) */
  var RI = {
    ttHeart: '<path d="M16 28.5S3 20.6 3 11.6C3 7.4 6.2 4.5 10 4.5c2.6 0 4.7 1.4 6 3.4 1.3-2 3.4-3.4 6-3.4 3.8 0 7 2.9 7 7.1 0 9-13 16.9-13 16.9z" fill="#fff"/>',
    ttComment: '<path d="M16 4C8.8 4 3 9 3 15.2c0 3.2 1.6 6.1 4.2 8.1L6.4 28.3l5.6-2.6c1.3.3 2.6.5 4 .5 7.2 0 13-5 13-11.1S23.2 4 16 4z" fill="#fff"/><circle cx="10.5" cy="15.3" r="1.9" fill="#8a8a8a"/><circle cx="16" cy="15.3" r="1.9" fill="#8a8a8a"/><circle cx="21.5" cy="15.3" r="1.9" fill="#8a8a8a"/>',
    ttSave: '<path d="M8 3.5h16c1.1 0 2 .9 2 2v23l-10-6.6L6 28.5v-23c0-1.1.9-2 2-2z" fill="#fff"/>',
    ttShare: '<path d="M18.5 4.5L30 15.3 18.5 26v-6.2C10.6 19.8 6.3 22.6 3 28c.8-8.4 5.5-15.3 15.5-16.4V4.5z" fill="#fff"/>',
    ttSearch: '<circle cx="14" cy="14" r="9" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M21 21l6.5 6.5" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>',
    ttLive: '<rect x="3" y="8" width="26" height="19" rx="4" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M11 3.5l5 4.5 5-4.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><text x="16" y="21.6" text-anchor="middle" font-size="8.6" font-weight="800" fill="#fff" font-family="-apple-system,Helvetica,Arial,sans-serif">LIVE</text>',
    ttHome: '<path d="M5 13.5L16 5l11 8.5V27a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 27z" fill="#fff"/><rect x="14.4" y="18" width="3.2" height="6" rx="1.2" fill="#000"/>',
    ttInbox: '<path d="M6 6h20a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-8l-5 4v-4H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="M10 13.5h12M10 18h7" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>',
    ttProfile: '<circle cx="16" cy="11" r="5.5" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M5.5 28c.8-5.6 5.3-8.5 10.5-8.5s9.7 2.9 10.5 8.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>',
    igHeart: '<path d="M16 27.5S3.5 20 3.5 11.8C3.5 7.7 6.6 5 10.2 5c2.5 0 4.6 1.3 5.8 3.3C17.2 6.3 19.3 5 21.8 5c3.6 0 6.7 2.7 6.7 6.8C28.5 20 16 27.5 16 27.5z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>',
    igComment: '<path d="M27.3 22.4A12 12 0 1 0 23 26.6l5.5 1.4z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>',
    igRepost: '<path d="M7 14.5v-2A4.5 4.5 0 0 1 11.5 8H25M21 4l4 4-4 4M25 17.5v2a4.5 4.5 0 0 1-4.5 4.5H7M11 28l-4-4 4-4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    igSend: '<path d="M28.5 4.5L3.8 11.6l9.7 5.1 5 9.8z M13.5 16.7l15-12.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>',
    igMore: '<path d="M6 12.5h20M10 19.5h12" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>',
    igPlus: '<path d="M16 5v22M5 16h22" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>',
    igFilter: '<path d="M4 10h8M20 10h8M4 22h12M24 22h4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M16 15s-4.5-2.8-4.5-5.7c0-1.6 1.2-2.8 2.6-2.8.8 0 1.5.4 1.9 1 .4-.6 1.1-1 1.9-1 1.4 0 2.6 1.2 2.6 2.8 0 2.9-4.5 5.7-4.5 5.7zM20 27s-4.5-2.8-4.5-5.7c0-1.6 1.2-2.8 2.6-2.8.8 0 1.5.4 1.9 1 .4-.6 1.1-1 1.9-1 1.4 0 2.6 1.2 2.6 2.8C24.5 24.2 20 27 20 27z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>',
    igHome: '<path d="M5 14L16 5l11 9v12.5a1.5 1.5 0 0 1-1.5 1.5H20v-8h-8v8H6.5A1.5 1.5 0 0 1 5 26.5z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>',
    igReels: '<rect x="4" y="4" width="24" height="24" rx="6" fill="#fff"/><path d="M13 11.2v9.6l8-4.8z" fill="#000"/>',
    igSearch: '<circle cx="14" cy="14" r="9.5" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M21.2 21.2l6.3 6.3" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>',
    chev: '<path d="M9 13l7 7 7-7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function ico(name, cls) { return '<svg class="' + (cls || "") + '" viewBox="0 0 32 32" aria-hidden="true">' + RI[name] + "</svg>"; }
  function avatarHtml(cls, handle) { return '<span class="' + cls + '"><span>' + esc(String(handle || "y").charAt(0).toUpperCase()) + "</span></span>"; }
  /* TikTok's "For You" screen and Instagram's Reels screen, over the video. Words only, no taps. */
  function reelChrome(app, it) {
    if (app === "none") return "";
    var c = reelCounts(it.id), handle = reelHandle(it.group, app), cap = it.caption;
    if (app === "tiktok") {
      return '<div class="rc rc-tt" aria-hidden="true">' +
        '<div class="tt-top">' + ico("ttLive", "tt-live") + '<span class="tt-tab">Community</span><span class="tt-tab">Following</span><span class="tt-tab on">For You</span>' + ico("ttSearch", "tt-search") + "</div>" +
        '<div class="tt-rail"><div class="tt-av">' + avatarHtml("tt-avc", handle) + '<span class="tt-plus">+</span></div>' +
          '<div class="tt-act">' + ico("ttHeart") + "<b>" + kfmt(c.likes, true) + '</b></div><div class="tt-act">' + ico("ttComment") + "<b>" + kfmt(c.comments, true) + "</b></div>" +
          '<div class="tt-act">' + ico("ttSave") + "<b>" + kfmt(c.saves, true) + '</b></div><div class="tt-act">' + ico("ttShare") + "<b>" + kfmt(c.shares, true) + "</b></div>" +
          '<div class="tt-disc"><span></span></div></div>' +
        '<div class="tt-meta"><p class="tt-name">' + esc(handle) + "</p>" + (cap ? '<p class="tt-cap"><span>' + esc(cap) + "</span></p>" : "") + "</div>" +
        '<div class="tt-nav"><span class="tt-ni on">' + ico("ttHome") + "<i>Home</i></span><span class=\"tt-ni\">" + avatarHtml("tt-fr", "f") + "<i>Friends</i></span>" +
          '<span class="tt-ni"><span class="tt-new"><b></b></span></span><span class="tt-ni">' + ico("ttInbox") + "<i>Inbox</i></span><span class=\"tt-ni\">" + ico("ttProfile") + "<i>Profile</i></span></div>" +
        "</div>";
    }
    return '<div class="rc rc-ig" aria-hidden="true">' +
      '<div class="ig-top">' + ico("igPlus", "ig-plus") + '<span class="ig-tabs"><b>Reels' + ico("chev", "ig-chev") + "</b><span>Friends</span></span>" + ico("igFilter", "ig-filter") + "</div>" +
      '<div class="ig-rail"><div class="ig-act">' + ico("igHeart") + "<b>" + kfmt(c.likes) + '</b></div><div class="ig-act">' + ico("igComment") + "<b>" + kfmt(c.comments, true) + "</b></div>" +
        '<div class="ig-act">' + ico("igRepost") + "<b>" + kfmt(c.reposts, true) + '</b></div><div class="ig-act">' + ico("igSend") + "<b>" + kfmt(c.shares, true) + "</b></div>" +
        '<div class="ig-act ig-more">' + ico("igMore") + '</div><span class="ig-audio">' + avatarHtml("ig-audioin", handle) + "</span></div>" +
      '<div class="ig-meta"><div class="ig-who">' + avatarHtml("ig-av", handle) + '<b class="ig-name">' + esc(handle) + '</b><span class="ig-follow">Follow</span></div>' +
        (cap ? '<p class="ig-cap">' + esc(cap) + "</p>" : "") + '<div class="ig-prog"><i data-reelprog></i></div></div>' +
      '<div class="ig-bar"><span class="ig-ni">' + ico("igHome") + '</span><span class="ig-ni on">' + ico("igReels") + '</span><span class="ig-ni">' + ico("igSend") + '</span><span class="ig-ni">' + ico("igSearch") + "</span><span class=\"ig-ni\">" + avatarHtml("ig-me", "m") + "</span></div>" +
      "</div>";
  }
  function reelUiHtml() {
    var R = reel, it = R.items[R.i], d = it.where === "review" ? state.decided[it.id] : null;
    var h = '<div class="rui-top"><button type="button" class="rui-btn" data-reelclose aria-label="Close full screen"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>' +
      '<div class="rui-seg" role="radiogroup" aria-label="Show the app\'s buttons">' + REEL_APPS.map(function (a) {
        return '<button type="button" role="radio" data-reelapp="' + a[0] + '" aria-checked="' + (R.app === a[0]) + '">' + a[1] + "</button>";
      }).join("") + "</div>" +
      (it.still ? '<span class="rui-gap" aria-hidden="true"></span>' : "") + '<button type="button" class="rui-btn" data-reelsound' + (it.still ? " hidden" : "") + ' aria-label="' + (R.muted ? "Sound off: turn it on" : "Sound on: turn it off") + '">' + (R.muted
        ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
        : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>') + "</button></div>";
    h += '<div class="rui-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34"><path d="M8 5.5v13l10.5-6.5z" fill="#fff"/></svg></div>';
    h += '<div class="rui-bottom"><div class="rui-row"><p class="rui-line">' + esc(it.line || "") + "</p>";
    if (R.items.length > 1) h += '<div class="rui-nav"><button type="button" class="rui-btn" data-reelstep="-1" aria-label="The edit before"' + (R.i ? "" : " disabled") + '><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span>' + (R.i + 1) + " of " + R.items.length + '</span><button type="button" class="rui-btn" data-reelstep="1" aria-label="The next edit"' + (R.i < R.items.length - 1 ? "" : " disabled") + '><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>';
    h += "</div>";
    if (it.where === "review") {
      if (d) h += '<p class="rui-done ' + (d.choice === "approve" ? "ok" : "no") + '" role="status">' + (d.choice === "approve" ? "✓ Approved" : "✗ Rejected") + "</p>";
      else h += '<div class="rui-acts"><button type="button" class="rui-ok' + (R.arm === it.id ? " armed" : "") + '" data-reelok>' + (R.arm === it.id ? "Tap again to approve" : "Approve") + '</button><button type="button" class="rui-no" data-reelno>Reject</button></div>';
    }
    return h + "</div>";
  }
  function reelDraw() {
    var R = reel; if (!R) return;
    var it = R.items[R.i];
    R.root.querySelector(".reel-chrome").innerHTML = reelChrome(R.app, it);
    R.root.querySelector(".reel-ui").innerHTML = reelUiHtml();
    R.phone.setAttribute("data-app", R.app);
    R.phone.classList.toggle("wide", !!it.wide);
    R.prog = R.root.querySelector("[data-reelprog]");
  }
  function reelUi(show) {
    var R = reel; if (!R) return;
    clearTimeout(R.hideT);
    R.phone.classList.toggle("ui-on", !!show);
    if (show && !R.v.paused) R.hideT = setTimeout(function () { if (reel === R && !R.v.paused) R.phone.classList.remove("ui-on"); }, 2600);
  }
  /* the edit's <video>: its card's own (with what it has loaded), else a new one */
  function reelVideo(it) {
    var v = it.url ? pool[it.url] : null;
    if (!v && it.where === "review") { var card0 = $("ed-" + it.id); v = card0 ? card0.querySelector("video[data-src]") : null; }
    if (v) {
      if (v.parentNode) { v.__home = v.parentNode; v.__homeNext = v.nextSibling; }
      if (!v.getAttribute("src")) { v.preload = "auto"; v.src = vUrl(v); }
    } else {
      v = document.createElement("video");
      v.setAttribute("playsinline", ""); v.loop = true; v.preload = "auto";
      if (it.poster) v.setAttribute("poster", it.poster);
      if (it.where === "review") { v.setAttribute("data-src", it.url); v.setAttribute("data-eid", it.id); }
      v.src = it.url;
    }
    if (it.where === "review") keep(v);
    return v;
  }
  function reelRelease(v) {
    if (!v) return;
    try { v.pause(); } catch (e) {}
    v.removeEventListener("play", reelState); v.removeEventListener("pause", reelState);
    v.muted = state.sound !== v.getAttribute("data-eid");
    var home = v.__home;
    v.__home = null;
    if (home && inPage(home) && !home.querySelector("video")) home.insertBefore(v, v.__homeNext && v.__homeNext.parentNode === home ? v.__homeNext : home.firstChild);
    else if (v.parentNode) v.parentNode.removeChild(v);
    if (!v.getAttribute("data-src")) { try { v.removeAttribute("src"); v.load(); } catch (e) {} }
  }
  function reelState() { var R = reel; if (!R) return; R.phone.classList.toggle("paused", R.v.paused); reelUi(R.v.paused); }
  function reelShow(i, dir) {
    var R = reel; if (!R) return;
    if (R.v) reelRelease(R.v);
    R.i = Math.max(0, Math.min(R.items.length - 1, i)); R.arm = "";
    var it = R.items[R.i], v = it.still ? reelStillV() : reelVideo(it);
    R.v = v;
    v.muted = R.muted; v.loop = true;
    R.stage.innerHTML = it.still ? reelStillHtml(it.still) : "";
    if (!it.still) R.stage.appendChild(v);
    R.phone.classList.toggle("still", !!it.still);
    if (dir) { R.stage.classList.remove("in-up", "in-down"); void R.stage.offsetWidth; R.stage.classList.add(dir > 0 ? "in-up" : "in-down"); }
    v.addEventListener("play", reelState); v.addEventListener("pause", reelState);
    reelDraw();
    try { v.currentTime = 0; } catch (e) {}
    var p = v.play();
    if (p && p.catch) p.catch(function () { if (reel === R && !R.muted) { R.muted = true; v.muted = true; reelDraw(); var q = v.play(); if (q && q.catch) q.catch(function () {}); } reelState(); });
    reelState(); reelUi(true);
  }
  function reelTick() {
    var R = reel; if (!R) return;
    if (R.prog && R.v && R.v.duration) R.prog.style.transform = "scaleX(" + Math.min(1, R.v.currentTime / R.v.duration) + ")";
    R.raf = requestAnimationFrame(reelTick);
  }
  function reelOpen(id, where, from) {
    var items = reelList(where, id), at = 0;
    items.forEach(function (x, k) { if (x.id === id) at = k; });
    reelOpenItems(items, at, from);
  }
  function reelOpenItems(items, at, from) {
    if (reel) reelClose();
    if (!items.length || !(items[at].url || items[at].still) || !document.body) return;
    stopVideos();
    var root = document.createElement("div");
    root.className = "reel";
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Full screen preview");
    root.innerHTML = '<div class="reel-phone"><div class="reel-status" aria-hidden="true"><b>9:41</b><svg viewBox="0 0 76 14" width="76" height="14"><rect x="0" y="9" width="3.4" height="4.5" rx="1" fill="#fff"/><rect x="5" y="6.5" width="3.4" height="7" rx="1" fill="#fff"/><rect x="10" y="4" width="3.4" height="9.5" rx="1" fill="#fff"/><rect x="15" y="1.5" width="3.4" height="12" rx="1" fill="#fff"/><path d="M24 5.2a10 10 0 0 1 14 0M26.6 8a6.2 6.2 0 0 1 8.8 0" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/><circle cx="31" cy="11.2" r="1.6" fill="#fff"/><rect x="45" y="1.5" width="25" height="11.5" rx="3.6" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/><rect x="47" y="3.5" width="17" height="7.5" rx="2" fill="#fff"/><path d="M71.8 5.5v3.6" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/></svg></div><div class="reel-stage"></div><div class="reel-chrome"></div><div class="reel-ui"></div><div class="reel-home" aria-hidden="true"></div></div>';
    document.body.appendChild(root);
    reel = { root: root, phone: root.querySelector(".reel-phone"), stage: root.querySelector(".reel-stage"), items: items, i: at, app: reelApp(), muted: false, from: from || null, arm: "", v: null };
    document.documentElement.classList.add("reel-open");
    reelFit();
    reelShow(at, 0);
    reel.raf = requestAnimationFrame(reelTick);
    var x = root.querySelector("[data-reelclose]"); if (x && x.focus) x.focus();
  }
  function reelClose() {
    var R = reel; if (!R) return;
    reel = null;
    cancelAnimationFrame(R.raf); clearTimeout(R.hideT); clearTimeout(R.armT);
    reelRelease(R.v);
    if (R.root.parentNode) R.root.parentNode.removeChild(R.root);
    document.documentElement.classList.remove("reel-open");
    var body = $("editsBody");
    if (body && vidSub()) { adopt(body); watchVideos(body); }
    if (R.from && inPage(R.from) && R.from.focus) R.from.focus();
    return R;
  }
  /* a computer: the 390 x 844 frame, scaled down to fit the window */
  function reelFit() { var R = reel; if (R) R.root.style.setProperty("--reel-k", String(Math.min(1, (window.innerHeight - 40) / 864, (window.innerWidth - 40) / 410))); }
  window.addEventListener("resize", reelFit);
  function reelStep(dir) {
    var R = reel; if (!R) return;
    if (R.i + dir < 0) { if (dir < 0) reelClose(); return; }
    if (R.i + dir > R.items.length - 1) { reelUi(true); return; }
    tap(); reelShow(R.i + dir, dir);
  }
  function reelSetApp(app) {
    var R = reel; if (!R || !/^(tiktok|instagram|none)$/.test(app)) return;
    R.app = app; try { localStorage.setItem(REEL_KEY, app); } catch (e) {}
    reelDraw(); reelUi(true);
  }
  function reelToggle() { var R = reel; if (!R) return; if (R.v.still) { reelUi(!R.phone.classList.contains("ui-on")); return; } if (R.v.paused) { var p = R.v.play(); if (p && p.catch) p.catch(function () {}); } else R.v.pause(); }
  /* Approve: the card's own Approve, on the second tap. Reject: closes and opens the card's "Why?" box. */
  function reelDecide(choice) {
    var R = reel; if (!R) return;
    var it = R.items[R.i];
    if (choice === "approve") {
      if (R.arm !== it.id) { R.arm = it.id; clearTimeout(R.armT); R.armT = setTimeout(function () { if (reel === R && R.arm === it.id) { R.arm = ""; reelDraw(); } }, 3500); reelDraw(); reelUi(true); return; }
      R.arm = ""; clearTimeout(R.armT);
      var ok = document.querySelector('#editsBody [data-eok="' + it.id + '"]');
      if (ok) ok.click();
      reelDraw(); reelUi(true);
      return;
    }
    reelClose();
    var no = document.querySelector('#editsBody [data-eno="' + it.id + '"]');
    if (no) { no.click(); var cardEl = $("ed-" + it.id); if (cardEl && cardEl.scrollIntoView) cardEl.scrollIntoView({ block: "center" }); }
  }
  /* taps and swipes on the full-screen view (the drawing takes none: pointer-events none in the CSS) */
  document.addEventListener("click", function (ev) {
    var fb = ev.target.closest && ev.target.closest("[data-efull]");
    if (fb && fb.closest("#editsBody")) { ev.preventDefault(); ev.stopPropagation(); reelOpen(fb.getAttribute("data-efull"), fb.getAttribute("data-efullin") || "review", fb); return; }
    var R = reel;
    if (!R || !R.root.contains(ev.target)) return;
    if (R.swiped) { R.swiped = false; return; }
    var t = ev.target.closest("[data-reelclose],[data-reelapp],[data-reelsound],[data-reelstep],[data-reelok],[data-reelno]");
    if (!t) { if (ev.target.closest(".reel-ui .rui-bottom,.reel-ui .rui-top")) return; reelToggle(); return; }
    if (t.hasAttribute("data-reelclose")) { reelClose(); return; }
    if (t.hasAttribute("data-reelapp")) { reelSetApp(t.getAttribute("data-reelapp")); return; }
    if (t.hasAttribute("data-reelsound")) { R.muted = !R.muted; R.v.muted = R.muted; if (!R.muted && R.v.paused) reelToggle(); reelDraw(); reelUi(true); return; }
    if (t.hasAttribute("data-reelstep")) { reelStep(Number(t.getAttribute("data-reelstep")) || 0); return; }
    if (t.hasAttribute("data-reelok")) { reelDecide("approve"); return; }
    if (t.hasAttribute("data-reelno")) { reelDecide("reject"); return; }
  }, true);
  document.addEventListener("pointerdown", function (ev) { var R = reel; if (!R || !R.root.contains(ev.target)) return; R.px = ev.clientX; R.py = ev.clientY; R.pt = Date.now(); R.swiped = false; }, true);
  document.addEventListener("pointerup", function (ev) {
    var R = reel; if (!R || R.py == null) return;
    var dx = ev.clientX - R.px, dy = ev.clientY - R.py; R.py = null;
    if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.3 && Date.now() - R.pt < 900) { R.swiped = true; setTimeout(function () { if (reel === R) R.swiped = false; }, 400); reelStep(dy < 0 ? 1 : -1); }
  }, true);
  document.addEventListener("keydown", function (ev) {
    var R = reel; if (!R) return;
    var k = ev.key || "";
    if (k === "Escape") { ev.preventDefault(); reelClose(); return; }
    if (ev.target && ev.target.closest && ev.target.closest(".reel button") && (k === " " || k === "Enter")) return;
    if (k === "ArrowDown" || k === "PageDown") { ev.preventDefault(); reelStep(1); }
    else if (k === "ArrowUp" || k === "PageUp") { ev.preventDefault(); reelStep(-1); }
    else if (k === " " || k === "k") { ev.preventDefault(); reelToggle(); }
    else if (k === "m" || k === "M") { R.muted = !R.muted; R.v.muted = R.muted; reelDraw(); reelUi(true); }
  }, true);

  /* ---------- decisions ---------- */
  /* 15 Dec 2026 (clarity round 2): what is typed into a Review box (why it is rejected, what was liked, the footage
     rule) is kept as it is typed. A redraw, Back, or a save that fails never loses it: a failed save reopens the box
     with the words still in it. It is dropped only once the decision is saved. */
  function draftOf(kind, id) { var d = state.drafts || {}; return d[kind + ":" + id] || ""; }
  function draftSet(kind, id, v) { (state.drafts = state.drafts || {})[kind + ":" + id] = v; }
  function draftDrop(id) { var d = state.drafts || {}; ["why", "like", "scope", "change"].forEach(function (k) { delete d[k + ":" + id]; }); }
  function draftTyped(ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.hasAttribute("data-enotefor")) draftSet("why", t.getAttribute("data-enotefor"), t.value);
    else if (t.hasAttribute("data-elikefor")) draftSet("like", t.getAttribute("data-elikefor"), t.value);
    else if (t.hasAttribute("data-escopefor")) draftSet("scope", t.getAttribute("data-escopefor"), t.value);
    else if (t.hasAttribute("data-change-for")) {
      var id=t.getAttribute("data-change-for");
      var had=!!draftOf("change",id).trim();
      draftSet("change",id,t.value);
      if (had!==!!t.value.trim() || state.allArm) {state.allArm=0;allPatch();}
    }
  }
  document.addEventListener("input", draftTyped);
  document.addEventListener("change", draftTyped);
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
  function decide(id, choice, note, scope) {
    /* 6 Dec 2026 (fix round, persona): the sample shows the decision on the card too (it took it back at once, so a tap
       seemed to do nothing), said as a sample; nothing is sent */
    if (sample()) { var sd = state.decided[id]; if (sd) { sd.saving = false; sd.sample = true; } patch(id); return Promise.resolve(false); }
    function failed(text) {
      delete state.decided[id];
      /* the box comes back with what was typed (a reject always has words; an approve only when a note was written) */
      if (choice === "reject" && note) { draftSet("why", id, draftOf("why", id) || note); state.why = id; state.like = ""; }
      else if (choice === "approve" && note) { draftSet("like", id, draftOf("like", id) || note); state.like = id; state.why = ""; }
      patch(id); showErr(id, text + (note ? " Your words are still here: send again when you are ready." : "")); return false;
    }
    return post("decide", { id: id, choice: choice, note: note || "", scope: scope || undefined }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) {
        var d = state.decided[id];
        if (d) { d.saving = false; d.undoUntil = res.j.undoUntil || Date.now() + 600000; }
        draftDrop(id);
        patch(id);
        setTimeout(function () { if (state.sub === "review") draw(); count(); }, 600000 + 500);
        return true;
      }
      return failed((res && res.j && res.j.error) || "Couldn't save that. Nothing changed.");
    }, function () { return failed("No connection. Nothing changed."); });
  }
  function approveAll() {
    var list = onScreen();
    if (list.length<2 || state.allArm!==reviewSelection(list)) { state.allArm=0; allPatch(); return; }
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
    var notice=ev.target.closest && ev.target.closest("#editsBody [data-needs-clear],#editsBody [data-needs-restore]");
    if(notice && notice.hasAttribute && (notice.hasAttribute("data-needs-clear")||notice.hasAttribute("data-needs-restore"))){changeNeeds(notice);return;}
    var draftButton=ev.target.closest && ev.target.closest("[data-libcaption] [data-draft]");
    if(draftButton && draftButton.getAttribute && draftButton.hasAttribute && draftButton.hasAttribute("data-draft")){
      draftAct(draftButton.getAttribute("data-video"),draftButton.getAttribute("data-draft"));return;
    }
    var ref = ev.target.closest && ev.target.closest("#edMake [data-mkref]");
    if (ref && ref.getAttribute) { watchReference(ref.getAttribute("data-mkref")); return; }
    var t = ev.target.closest && ev.target.closest("[data-farea],[data-hmset],[data-needsall],[data-fpost],[data-esub],[data-eok],[data-eno],[data-elikeopen],[data-elike],[data-enote],[data-ecancel],[data-eundo],[data-etap],[data-emore],[data-egenre],[data-eall],[data-eallyes],[data-eallno],[data-enew],[data-ejcancel],[data-ejyes],[data-ejkeep],[data-ejagain],[data-ejclear],[data-ejclrall],[data-ejclrallyes],[data-ejclrallno],[data-pdl],[data-psave],[data-pfile],[data-pyes],[data-pnot],[data-pundo],[data-cstoolbox],[data-cslearning],[data-mkopen],[data-mkwhy],[data-mkn],[data-mkset],[data-mklast],[data-mkgo],[data-mkback],[data-mkjobs],[data-mkmore],[data-hjv],[data-hjfull]," +
      "[data-fmlogout],[data-fmpeople],[data-elowmake],[data-pbank],[data-ptake],[data-gocancel],[data-gokeep],[data-gothen],[data-pdel],[data-pdelyes],[data-pdelno],[data-pback],[data-pbackyes],[data-pbackno],[data-psort],[data-pmark],[data-pmarkyes],[data-pmarkno],[data-pgthr],[data-capnext],[data-capedit],[data-capdel],[data-capok],[data-capcancel],[data-capadd],[data-capmore]," +
      "[data-soyes],[data-ppick],[data-phand],[data-issuefix],[data-waitpl],[data-upopen],[data-upx],[data-uppause],[data-up-remove]");
    if (!t) return;
    /* the Farm's bar (outside #editsBody), a tile or a link to an area, a Post part */
    if (t.hasAttribute("data-upopen") && inFarm()) { state.up = state.up || { kind: "", title: "", song: "" }; state.upOk = ""; if (!t.hasAttribute("data-farea")) { drawMain(); return; } }
    if(t.hasAttribute("data-up-remove") && t.closest("#editsBody")){
      var batch=state.up, idx=Number(t.getAttribute("data-up-remove"));
      if(!batch||batch.busy||!batch.batch||!batch.batch[idx]||idx<batch.index||batch.batch.length-batch.index<=1)return;
      batch.batch.splice(idx,1);
      if(idx===batch.index){
        batch.err="";batch.paused=null;batch.arm=false;
        selectUploadFile(batch.batch[idx].file);
      }
      upRedraw();return;
    }
    if (t.hasAttribute("data-uppause") && t.closest("#editsBody")) { var up0 = state.up; if (up0 && up0.busy && !up0.last && !up0.pause) { up0.pause = true; upRedraw(); } return; }
    if (t.hasAttribute("data-upx") && t.closest("#editsBody")) {
      /* 15 Dec 2026 (clarity round 3): with a file chosen or a name typed, Cancel asks once before discarding it */
      var ux = state.up;
      if (ux && !ux.arm && t.getAttribute("data-upx") !== "yes" && (state.upFile || ux.title)) { ux.arm = true; drawMain(); return; }
      if (ux && t.getAttribute("data-upx") === "no") { ux.arm = false; drawMain(); return; }
      state.up = null; selectUploadFile(null); drawMain(); return;
    }
    if (t.hasAttribute("data-farea")) { if (!inFarm()) return; tap(); if (t.getAttribute("data-farea") === "farm" && !t.hasAttribute("data-fmacc")) { state.facc = ""; state.faccData = null; state.fPanel = ""; state.fview = t.getAttribute("data-acview") || ""; state.rp = null; state.af = null; } setArea(t.getAttribute("data-farea"), t.getAttribute("data-fpost") || (t.getAttribute("data-farea") === "post" && state.sub !== "post" ? "ready" : ""), t.getAttribute("data-fto") || ""); return; }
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
    if (t.hasAttribute("data-waitpl") && t.closest("#editsBody")) { state.waitPl = t.getAttribute("data-waitpl"); drawMain(); return; }
    if (t.hasAttribute("data-fpost") && t.closest("#editsBody")) { state.post = t.getAttribute("data-fpost"); state.readyMsg = ""; tap(); setArea("post", state.post); return; }
    if (t.hasAttribute("data-retry-history")) { window.HQWorkspace.reload(); return; }
    if (t.hasAttribute("data-fmlogout") && t.closest("#farmNav")) { var lo0 = $("logout"); if (lo0) lo0.click(); return; }
    if (!t.closest("#editsBody")) return;
    if (t.hasAttribute("data-cstoolbox")) {
      state.csToolbox = !state.csToolbox; t.setAttribute("aria-expanded",state.csToolbox);
      t.querySelector("span").textContent = state.csToolbox ? "−" : "+";
      t.parentElement.nextElementSibling.hidden = !state.csToolbox; return;
    }
    if (t.hasAttribute("data-cslearning")) { state.learnOpen = true; setArea("home","","fmLearnSec"); return; }
    /* an old tab name inside a card ("Set up", "Make a style first"): its new place */
    if (t.hasAttribute("data-esub")) { setArea(t.getAttribute("data-esub")); return; }
    if (t.hasAttribute("data-etap")) { toggleSound(t.getAttribute("data-etap")); return; }
    if (t.hasAttribute("data-fmlogout")) { var lo = $("logout"); if (lo) lo.click(); return; }
    if (t.hasAttribute("data-fmpeople")) { var pb = $("peopleBtn"); if (pb) pb.click(); return; }
    if (t.hasAttribute("data-soyes")) { startOver(); return; }
    if (t.hasAttribute("data-phand")) { var ph0 = t.getAttribute("data-phand").split("|"); state.hand = state.hand || {}; state.hand[ph0[0]] = state.hand[ph0[0]] === ph0[1] ? "" : ph0[1]; tap(); patchPost(ph0[0]); postErr(ph0[0], ""); return; }
    if (t.hasAttribute("data-ppick")) { var pp = t.getAttribute("data-ppick").split("|"); state.pick[pp[0]] = pp[1]; tap(); patchPost(pp[0]); postErr(pp[0], ""); return; }
    /* 5 Dec 2026 (style banks) */
    if (t.hasAttribute("data-elowmake")) { makeMore(t.getAttribute("data-elowmake")); return; }
    if (t.hasAttribute("data-pbank")) { var nb = t.getAttribute("data-pbank"); state.swap = nb !== state.bank; state.bank = nb; state.readyMsg = ""; tap(); drawReady(); return; }
    if (t.hasAttribute("data-ptake")) { take(t.getAttribute("data-ptake")); return; }
    if (t.hasAttribute("data-gocancel")) { state.goArm = t.getAttribute("data-gocancel"); redrawHere(); return; }
    if (t.hasAttribute("data-gokeep")) { state.goArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-gothen")) { var gv = t.getAttribute("data-gothen").split("|"); goStop(gv[0], gv[1]); return; }
    if (t.hasAttribute("data-pdel")) { state.delArm = t.getAttribute("data-pdel"); redrawHere(); return; }
    if (t.hasAttribute("data-pdelno")) { state.delArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pdelyes")) { delPost(t.getAttribute("data-pdelyes")); return; }
    if (t.hasAttribute("data-pback")) { state.pbArm = t.getAttribute("data-pback"); redrawHere(); return; }
    if (t.hasAttribute("data-pbackno")) { state.pbArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pbackyes")) { putBack(t.getAttribute("data-pbackyes")); return; }
    if (t.hasAttribute("data-psort")) { sortPost(t.getAttribute("data-psort")); return; }
    /* 5 Dec 2026: Mark posted on <platform> asks first, in place */
    /* 7 Dec 2026 (Accounts): data-pmark is the edit; the ask lists the group's accounts to tick */
    if (t.hasAttribute("data-pmark")) { var mk0 = t.getAttribute("data-pmark"), mi = mk0.lastIndexOf("|"); if (mi > 0 && /^(tiktok|instagram|youtube)$/.test(mk0.slice(mi + 1))) { state.markSel[mk0.slice(0, mi)] = [mk0.slice(mi + 1)]; mk0 = mk0.slice(0, mi); } state.markArm = mk0; state.pbArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pmarkno")) { delete state.markSel[state.markArm]; state.markArm = ""; redrawHere(); return; }
    if (t.hasAttribute("data-pmarkyes")) { markPosted(t.getAttribute("data-pmarkyes")); return; }
    if (t.hasAttribute("data-issuefix")) { fixIssue(t.getAttribute("data-issuefix")); return; }
    /* 7 Dec 2026 (Make rework): a group's low-stock line, changed on its bank in Post › Ready */
    if (t.hasAttribute("data-pgthr")) { var th = t.getAttribute("data-pgthr").split("|"); tap(); setGroupThreshold(th[0], parseInt(th[1], 10)); return; }
    /* 7 Dec 2026 (Make rework): the caption lines (Bad girl, Girl Power (BR)) */
    if (/^data-cap/.test(capAttr(t))) { capTap(t); return; }
    /* 7 Dec 2026 (Make chooser): open a group's screen, back to the chooser, after Make: Jobs or more of the same */
    if (t.hasAttribute("data-mkgo")) { tap(); mkOpen(t.getAttribute("data-mkgo")); return; }
    if (t.hasAttribute("data-mkback")) { if (!state.mkBusy) { tap(); mkBack(); } return; }
    if (t.hasAttribute("data-mkjobs")) { bringIn("edJobs", 0); return; }
    if (t.hasAttribute("data-mkmore")) { tap(); state.mkDone = null; state.mkMsg = null; redrawMake(); mkTop(".mkh"); return; }
    /* Make (3 Dec 2026): reopen an answered section, say why a grey choice can't be picked, How many, Same as last */
    /* 11 Dec 2026: Herself Journal's preview ‹ › */
    if (t.hasAttribute("data-hjfull")) { hjFull(t); return; }
    if (t.hasAttribute("data-hjv")) { if (t.getAttribute("aria-disabled") !== "true") hjStep(parseInt(t.getAttribute("data-hjv"), 10)); return; }
    if (t.hasAttribute("data-mkopen") || t.hasAttribute("data-mkwhy") || t.hasAttribute("data-mkn") || t.hasAttribute("data-mkset") || t.hasAttribute("data-mklast")) {
      var ov = state.overview, mk = state.mk || (state.mk = {});
      if (!ov) return;
      if (t.hasAttribute("data-mkopen")) { var k = t.getAttribute("data-mkopen"); mk.open = mk.open === k ? "" : k; }
      else if (t.hasAttribute("data-mkwhy")) mk.why = t.getAttribute("data-mkwhy");
      else if (t.hasAttribute("data-mkn")) pick(ov, mk, "n", makeModel(ov, mk).n + parseInt(t.getAttribute("data-mkn"), 10));
      else if (t.hasAttribute("data-mkset")) pick(ov, mk, "n", t.getAttribute("data-mkset"));
      else { var last = readLast(); if (last) { state.mk = fromLast(ov, last); state.mkDone = null; if (state.mk.group) { tap(); state.mkMsg = null; mkPush(); redrawMake(); mkTop(".mkh"); return; } } }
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
    if (t.hasAttribute("data-ejclear")) { clearJobs({ job: t.getAttribute("data-ejclear") }); return; }
    if (t.hasAttribute("data-ejclrall")) { state.jclearAll = true; state.jerr = null; drawJobs(); return; }
    if (t.hasAttribute("data-ejclrallno")) { state.jclearAll = false; state.jerr = null; drawJobs(); return; }
    if (t.hasAttribute("data-ejclrallyes")) { clearJobs({ all: "failed" }); return; }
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
      state.allArm = reviewSelection(onScreen()); allPatch(); return; /* 6 Dec 2026 (fix round): the sample can try it too (it marks the cards, sends nothing) */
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
      var scope = $("edscope-" + nid); mark(nid, "reject", note); decide(nid, "reject", note, scope && scope.value); return;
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
  /* 5 Dec 2026: "Make more" on a low-stock line: Make, on that style. 7 Dec 2026 (Make rework): on that GROUP (a style
     id from an old answer is ignored: Make starts at "What are you making?") */
  function makeMore(id) {
    var mk = state.mk || (state.mk = {});
    if (/^(movie|anime|stock)$/.test(id || "")) { if (state.overview) pick(state.overview, mk, "group", id); else mk.group = id; }
    state.mkMsg = null; state.mkDone = null;
    setArea("make");
  }
  /* 7 Dec 2026 (Make rework): the caption buttons. i = the line's slot (0 = the first edit) */
  function capAttr(t) { var n = ["data-capnext", "data-capedit", "data-capdel", "data-capok", "data-capcancel", "data-capadd", "data-capmore"]; for (var i = 0; i < n.length; i++) if (t.hasAttribute(n[i])) return n[i]; return ""; }
  function capTap(t) {
    var ov = state.overview, mk = state.mk || (state.mk = {});
    if (!ov) return;
    var m = makeModel(ov, mk), fam = IDEA_FAM[m.capGroup];
    if (!fam) return;
    var a = capAttr(t), i = parseInt(t.getAttribute(a), 10), caps = capsOf(m.capGroup), say = "";
    if (a === "data-capnext") { capNext(m.capGroup, i); say = caps[i] && caps[i].text ? "Line " + (i + 1) + ": " + caps[i].text : "Line " + (i + 1) + ": the Mac mini writes it"; }
    else if (a === "data-capedit") { state.capEdit = { fam: fam, i: i }; state.capDraft = caps[i] ? caps[i].text : ""; }
    else if (a === "data-capdel") { caps[i] = { text: "", removed: true }; say = "Line " + (i + 1) + " removed: the Mac mini writes it"; }
    else if (a === "data-capcancel") { state.capEdit = null; }
    else if (a === "data-capok") {
      var box = document.querySelector('[data-capin="' + i + '"]'), txt = String(box ? box.value : state.capDraft || "").replace(/\s+/g, " ").trim();
      caps[i] = txt ? { text: txt.slice(0, capMax(fam)), own: true } : { text: "", removed: true };
      state.capEdit = null; say = txt ? "Line " + (i + 1) + " saved" : "";
    }
    else if (a === "data-capadd") {
      /* the first empty slot, else one more edit */
      var at = -1;
      for (var k = 0; k < Math.min(caps.length, m.n); k++) if (!caps[k] || !caps[k].text) { at = k; break; }
      if (at < 0) at = Math.min(caps.length, m.n);
      if (at >= m.n) { pick(ov, mk, "n", m.n + 1); at = m.n; }
      if (at >= caps.length) { while (caps.length < at) caps.push({ text: "", removed: true }); caps.splice(at, 0, { text: "", removed: true }); }
      state.capEdit = { fam: fam, i: at }; state.capDraft = "";
    }
    else if (a === "data-capmore") { askIdeas(fam, Math.max(5, Math.min(20, m.n))); return; }
    tap(); state.mkMsg = null; redrawMake(say);
    if (state.capEdit) { var b2 = document.getElementById("mkcapin"); if (b2 && b2.focus) { try { b2.focus({ preventScroll: true }); } catch (e) { b2.focus(); } } }
  }
  /* 7 Dec 2026 (Make rework): a group's low-stock line (POST groups {group, threshold}), from its bank in Post › Ready */
  function setGroupThreshold(key, delta) {
    var p = state.posts, g = p && (p.banks || []).filter(function (x) { return x.id === key; })[0];
    if (!g || state.thrBusy) return Promise.resolve(false);
    var thr = Math.max(0, Math.min(100, (Number(g.threshold) || 0) + delta));
    var apply = function () { g.threshold = thr; (p.groups || []).forEach(function (x) { if (x.key === key) x.threshold = thr; }); };
    if (sample()) { apply(); state.readyMsg = "Sample: changed here only, nothing is saved."; drawReady(); return Promise.resolve(false); }
    state.thrBusy = key; drawReady();
    return post("groups", { group: key, threshold: thr }).then(function (res) {
      state.thrBusy = "";
      if (res && res.s === 200 && res.j && res.j.ok) { apply(); state.readyMsg = ""; drawReady(); return true; }
      state.readyMsg = (res && res.j && res.j.error) || "Couldn't save that. Nothing changed."; drawReady(); return false;
    }, function () { state.thrBusy = ""; state.readyMsg = "No connection. Nothing changed."; drawReady(); return false; });
  }
  /* 6 Dec 2026 (UI overhaul): the folded "Waiting to be posted" list stays as Luke left it when the page is drawn again */
  document.addEventListener("toggle", function (ev) { var d = ev.target; if (d && d.classList && d.classList.contains("edhand")) state.handOpen = !!d.open; if (d && d.classList && d.classList.contains("edtakenlist")) state.heldOpen = !!d.open; if (d && d.classList && d.classList.contains("fmfin") && d.isConnected!==false) {
      if(d.id==="fmDlFin")state.dlFinOpen=state.mkPanel==="fmDl" && !!d.open;
      else state.finOpen=state.mkPanel==="edJobs" && !!d.open;
    } if (d && d.id === "fmLearn") state.learnOpen = !!d.open; if (d && d.id === "ccLearn") state.ccLearn = !!d.open; if (d && d.getAttribute && d.getAttribute("data-fold")) (state.folds || (state.folds = {}))[d.getAttribute("data-fold")] = !!d.open; if (d && d.classList && d.classList.contains("fmso")) (state.so || (state.so = {})).open = !!d.open; }, true);
  /* typing in Set up's forms is kept as it goes (never drawn again under the thumb); the save button follows the name */
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    /* 7 Dec 2026 (Make rework): a caption being typed is kept as it goes (never drawn again under the thumb) */
    if (t && t.hasAttribute && t.hasAttribute("data-capin")) { state.capDraft = t.value; return; }
    /* 11 Dec 2026: Herself Journal's caption height follows the slider live (kept, and Make drawn again, on change) */
    if (t && t.name === "hjy" && t.closest && t.closest("#edMake")) { hjSlide(t.value); if (state.mk) state.mk.hjY = parseInt(t.value, 10); return; }
    if(t && t.hasAttribute && t.hasAttribute("data-draft-input")){
      var form=draftForms[t.getAttribute("data-draft-input")];
      if(form){form.value=t.value;var label=t.closest(".libcaption").querySelector("[data-draft-count]");if(label)label.textContent=t.value.length+" / 2200";}
      return;
    }
    /* 7 Dec 2026 (Start over): the delete button turns on only once START OVER is typed (not drawn again under the thumb) */
    if (t && t.hasAttribute && t.hasAttribute("data-up") && state.up) { state.up[t.getAttribute("data-up")] = t.value; return; }
    if (t && t.id === "fmSoIn") { (state.so || (state.so = {})).typed = t.value; var sb = document.querySelector("[data-soyes]"); if (sb) sb.disabled = !soTyped(t.value); return; }
  });
  /* Make: every pick draws Make again (the folding, the greyed songs, the bar); the real inputs stay the controls */
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    /* 5 Dec 2026: Ready to post's page and style pickers; Set up's choices */
    /* the take's warming note follows the page picked (5 Dec 2026) */
    if (t && t.hasAttribute && t.hasAttribute("data-ppage")) { var pid = t.getAttribute("data-ppage"); state.pick[pid] = t.value; patchPost(pid); postErr(pid, ""); return; }
    if (t && t.hasAttribute && t.hasAttribute("data-psortsel")) { state.sortPick[t.getAttribute("data-psortsel")] = t.value; return; }
    if (t && t.hasAttribute && t.hasAttribute("data-gof")) { state.goF[t.getAttribute("data-gof")] = t.value; redrawHere(); return; }
    /* Accounts v3: an account ticked or unticked on a Library card (one per app: a second TikTok unticks the first);
       what was picked under it (when, cover, first comment) is kept through the redraw */
    if (t && t.hasAttribute && t.hasAttribute("data-ptick")) {
      var tv = t.getAttribute("data-ptick"), ti = tv.indexOf("|"), tid = tv.slice(0, ti), acc = tv.slice(ti + 1), tit = postItem(tid);
      if (!tit) return;
      var tlist = schedAccounts(tit), tpl = acc.split(":")[0];
      var cur2 = tickedFor(tit, tlist).filter(function (x) { return x !== acc && !(t.checked && x.split(":")[0] === tpl); });
      if (t.checked) cur2.push(acc);
      (state.tick = state.tick || {})[tid] = cur2;
      var foot = document.querySelector('[data-pfoot="' + tid + '"]'), keepV = {};
      [".fmao-day", ".fmao-cover", ".fmao-comment"].forEach(function (k) { var el = foot && foot.querySelector(k); if (el) keepV[k] = el.value; });
      tap(); patchPost(tid); postErr(tid, "");
      foot = document.querySelector('[data-pfoot="' + tid + '"]');
      Object.keys(keepV).forEach(function (k) { var el = foot && foot.querySelector(k); if (el) el.value = keepV[k]; });
      return;
    }
    if (t && t.classList && t.classList.contains("fmao-day")) return;
    if (t && t.hasAttribute && t.hasAttribute("data-up-draft") && state.up) { state.up.codex=t.checked;return; }
    if(t && t.hasAttribute && t.hasAttribute("data-up-title")){
      var row=state.up&&state.up.batch&&state.up.batch[Number(t.getAttribute("data-up-title"))];
      if(row&&!state.up.busy)row.title=t.value;
      return;
    }
    if(t && t.hasAttribute && t.hasAttribute("data-upfile")){
      if(t.files && t.files[0] && state.up && !state.up.busy){
        if(!composer)libraryFiles(state.up,t.files);
        else {selectUploadFile(t.files[0]);state.up.err="";upRedraw();}
      }
      return;
    }
    if (t && t.hasAttribute && t.hasAttribute("data-up") && state.up) { state.up[t.getAttribute("data-up")] = t.value; return; }
    /* 7 Dec 2026 (Accounts): an account ticked or unticked in Mark posted's ask */
    if (t && t.hasAttribute && t.hasAttribute("data-pmarkpl")) {
      var mp = t.getAttribute("data-pmarkpl"), mj = mp.lastIndexOf("|"), mid = mp.slice(0, mj), mpl = mp.slice(mj + 1);
      var cur0 = markPicked(mid, markList(mid)).filter(function (x) { return x !== mpl; });
      if (t.checked) cur0.push(mpl);
      state.markSel[mid] = cur0; tap(); redrawHere(); return;
    }
    if (!(t.closest && t.closest("#edMake")) || !state.overview) return;
    var mk = state.mk || (state.mk = {});
    if (t.name === "couple") pick(state.overview, mk, "couple", t.checked);
    else if (t.name === "lang") mk.lang = t.value;
    else if (/^(group|vibe|look|treatment|lyricMode|song|model|photo|photomode|photoset|fpsrc|hjkind|hjpick|hjone|hjset|hjy|hjfont|hjcolor)$/.test(t.name)) { choose(state.overview, mk, t.name, t.value); tap(); }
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
    if (f && f.hasAttribute && f.hasAttribute("data-upform")) { ev.preventDefault(); sendUpload(); return; }
    if (!f || f.id !== "edMake") return;
    ev.preventDefault();
    var ov = state.overview, mk = state.mk || (state.mk = {});
    if (!ov || state.mkBusy) return;
    var m = makeModel(ov, mk);
    /* the button said what's missing: it opens that section instead of sending */
    if (m.missing) {
      /* 7 Dec 2026 (Make rework): the step still to answer */
      var key = m.treatmentNote ? "treatment" : m.makerError && m.missing === m.makerError ? "model" : !m.group ? "group" : m.group === "movie" ? (!m.vibe ? "vibe" : !m.look ? "look" : "song") : m.group === "stock" && m.hj && m.song ? "hjwhich" : "song";
      state.mkMsg = null; redrawMake();
      var el = document.querySelector('#edMake [data-mksec="' + key + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
      var first = el && el.querySelector("input, [data-mkwhy]");
      if (first) first.focus();
      return;
    }
    if (sample()) { state.mkMsg = { err: "Sample: nothing is saved." }; redrawMake(); return; }
    var body = makeBody(ov, mk);
    state.mkBusy = true; state.mkMsg = null; redrawMake();
    var requestEpoch=makerEpoch;
    requestEdit(mk,m,body).then(function (res) {
      if (requestEpoch!==makerEpoch) return;
      state.mkBusy = false;
      if (res && res.s === 200 && res.j && res.j.ok) {
        /* 6 Dec 2026 (UI overhaul): say where it went (the job is the first one under Jobs) */
        /* 7 Dec 2026 (Make rework): Mix can make one job per edit style (res.j.jobs) */
        var made = Array.isArray(res.j.jobs) && res.j.jobs.length ? res.j.jobs : [res.j.job];
        state.mkMsg = { ok: "Asked for " + body.n + (body.n === 1 ? " edit" : " edits") + (made.length > 1 ? " in " + made.length + " jobs" : "") + ". " + res.j.job.words + ". " + (made.length > 1 ? "They're" : "It's") + " in Jobs." };
        if (body.direction && body.direction.reference==="movie-mix" && m.mix.length) {
          // Failed requests, retries and previews never advance the choice.
          try { localStorage.setItem(NEXT_MOVIE,m.mix[m.n % m.mix.length].key); } catch(e) {}
        }
        delete mk.submission; delete mk.brief;
        state.mkDone = { group: m.group }; /* 7 Dec 2026 (Make chooser): the confirmation screen */
        try { localStorage.setItem(LAST_KEY, JSON.stringify({ boundLook:mk.boundLook, customReference:body.direction?.reference==="file", privateNote:!!(body.direction?.film || body.direction?.note), group: m.group, fpSrc: m.src, treatment: m.treatment, lyricMode: mk.lyricMode, vibe: m.vibe, look: m.look, song: m.song, couple: m.couple, n: m.n, model: m.model, lang: m.lang, hj: m.hj ? { kind: m.hj.kind, pick: m.hj.pick, one: m.hj.one, set: m.hj.set, y: m.hj.y, font: m.hj.font, color: m.hj.color } : undefined, summary: m.summary })); } catch (e) {}
        /* the captions were used: the next Make starts from fresh ideas */
        if (IDEA_FAM[m.capGroup]) { state.caps[IDEA_FAM[m.capGroup]] = capsOf(m.capGroup).slice(m.n); }
        if (state.overview && state.overview.jobs) made.slice().reverse().forEach(function (j) { state.overview.jobs.unshift(j); });
        state.newJob = res.j.job.id;
        redrawMake(); drawJobs(); mkTop(".mkh");
        followJobs(res.j.job.id);
        return;
      }
      state.mkMsg = { err: (res && res.j && res.j.error) || "The reply was interrupted. Check Jobs or retry this same request." }; redrawMake();
    }, function (err) {
      if (requestEpoch!==makerEpoch) return;
      state.mkBusy=false;
      state.mkMsg={err:mk.submission ? "The answer was interrupted. Check Jobs or retry this same request." :
        (err && err.message || "Reference transfer paused. Retry to resume.")};
      redrawMake();
    });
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
  /* 11 Dec 2026: Clear (one job) and Clear all failed. The cleared jobs leave the list straight away. */
  function clearJobs(body) {
    var key = body && body.job ? body.job : "*clear";
    function shownErr(text) {
      state.jbusy = ""; state.jerr = { id: key, text: text };
      drawJobs();
    }
    state.jclearAll = false;
    if (sample()) { shownErr("Sample: nothing is saved."); return; }
    state.jbusy = key; state.jerr = null; drawJobs();
    post("jobs/clear", body).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) {
        state.jbusy = "";
        var gone = res.j.cleared || [];
        if (body.job && gone.indexOf(body.job) < 0) gone = gone.concat([body.job]);  /* cleared before: it goes too */
        if (state.overview && state.overview.jobs) state.overview.jobs = state.overview.jobs.filter(function (j) { return gone.indexOf(j.id) < 0; });
        drawJobs();
        return;
      }
      shownErr((res && res.j && res.j.error) || "Couldn't clear that. Nothing changed.");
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
        if (j && ok && state.sub === "make") ok.textContent = state.mkMsg && state.mkMsg.ok ? "✓ " + state.mkMsg.ok : ok.textContent;
        drawJobs();
      }, function () {});
    }, 2000);
  }
  /* Review: once a minute while it is on screen, look for new edits (offered, never drawn in by themselves) */
  setInterval(checkNew, 60000);
  document.addEventListener("hq:ws", applyTab);
  document.addEventListener("hq:me", function () {
    ((state.posts && state.posts.items)||[]).forEach(function(it){if(it.draft && !draftForms[it.id] && !draftBusy[it.id])draftPatch(it);});
    var a = $("fmAccount"); if (a) a.outerHTML = accountHtml(); startOverRedraw();
    /* 11 Dec 2026 (hs-fixes): the login is known now: Add photos & videos stays for Luke and Lilian, goes for anyone else */
    var sec = document.querySelector && document.querySelector('#edMake [data-mksec="hsadd"]');
    if (sec && !hsMay()) redrawMake();
  });
  var awaitingLogin = false;
  function forgetDrafts() {
    makerEpoch++;state.mkBusy=false;state.mkMsg=null;
    selectUploadFile(null);state.up=null;
    if(composer){composerClose();if(state.cal && state.cal.from==="composer"){calSeq++;state.cal=null;calDraw();}}
    needsCache=Object.create(null);lastNeeds=Object.create(null);
    draftForms=Object.create(null);draftBusy=Object.create(null);draftErrors=Object.create(null);
    draftPoll=Object.create(null);draftEpoch++;
    state.drafts=Object.create(null);state.changes=Object.create(null);state.retries=Object.create(null);
    state.allArm=0;state.why="";state.like="";
    if (state.mk) {delete state.mk.submission;delete state.mk.brief;}
  }
  document.addEventListener("hq:logout",forgetDrafts);
  document.addEventListener("hq:login", function () { forgetDrafts();awaitingLogin = true; });
  document.addEventListener("hq:refreshed", function (ev) {
    if (!inFarm()) return;
    if (awaitingLogin && ev && ev.detail && ev.detail.loggedIn) {
      awaitingLogin = false;
      load();
    } else if (state.sub !== "review") loadSub();
    else if (state.review && state.review.error) loadSub();
  });
  /* behind another tab or app: the videos stop. Back in front on Review: what is on screen plays again
     (30 Nov 2026: they used to stay stopped until the list was drawn again) */
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { stopVideos(); if (reel && reel.v) reel.v.pause(); return; }
    var body = $("editsBody");
    if (body && shown() && !observer) watchVideos(body);
  });

  /* 5 Dec 2026: Posted and Set up are remembered too. 6 Dec 2026 (UI overhaul): the area is remembered; an old tab opens
     its new place, the old Farm side opens Today, nothing saved (or something unknown) opens Today */
  try {
    var ps = localStorage.getItem(POST_KEY); if (/^(ready|waiting|done)$/.test(ps || "")) state.post = ps;
    var s = localStorage.getItem(SUB_KEY), pl = placeOf(s);
    /* 26 Dec 2026: Content is gone, so the place Farm last had open (ACC_KEY) is the one to reopen */
    if (localStorage.getItem(TAB_KEY) === "farm" || !pl || !isAccArea(placeOf0(s) ? placeOf0(s)[0] : "")) { var acc0 = placeOf(localStorage.getItem(ACC_KEY)); pl = acc0 && isAccArea(acc0[0]) ? acc0 : ["home", ""]; s = ""; }
    state.sub = pl[0]; if (pl[1]) state.post = pl[1];
  } catch (e) {}
  /* 6 Dec 2026 (Social Farm UI overhaul): a Needs you line opens the screen that fixes it */
  function go(sub, preset, to) {
    if (preset) { makeMore(preset); return; }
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
    var t = ev.target.closest && ev.target.closest("[data-phoneproof],[data-ytphone],[data-studioroute],[data-pknot],[data-pkpick],[data-pkuse],[data-pkgo],[data-aclock],[data-aclockno],[data-acaddopen],[data-acaddnew],[data-acaddfor],[data-acaddone],[data-acaddx],[data-acaddpl],[data-alpl],[data-actab],[data-acpost],[data-acfarm],[data-acrm],[data-acrmyes],[data-acrmno],[data-hmtab],[data-hmactab],[data-acforx],[data-acview],[data-acrecpost],[data-acrecx],[data-acgive],[data-actrackrmyes],[data-actf]");
    if (!t || !inFarm()) return;
    var g = function (k) { return t.getAttribute(k); };
    if (t.hasAttribute("data-phoneproof")) {
      if (!state.fBusy && state.farm && state.farm.canManageStudio === true)
        acSend("accounts/confirm-phones",JSON.parse(g("data-phoneproof")),"phoneproof","Verified both phone accounts. Calendar is up to date.",function(){loadPosts();});
      return;
    }
    if (t.hasAttribute("data-ytphone")) {
      var yr = accRow(state.facc), yon = g("data-ytphone") === "on";
      if (!yr || !yr.page || state.fBusy) return;
      var yb = { page: yr.page.id, phone: yon ? String(($("ytpPhone") || {}).value || "") : "" };
      if (yon) {
        yb.handle = normH(($("ytpHandle") || {}).value || "");
        if (!yb.handle || !yb.phone) { state.fMsg = { ok: false, text: yb.handle ? "Choose the iPhone." : "Type the channel's @handle." }; farmPatch(); return; }
      }
      acSend("accounts/youtube-phone", yb, "ytphone", yon ? "✓ @" + yb.handle + " is on the iPhone farm: it warms up for 7 days, then the phone posts its Shorts." : "✓ Off the farm: nothing uploads this niche's Shorts now.", function () {
        state.ytp = null; state.facc = ""; state.faccData = null; state.acTab = "overview"; loadPosts();
      });
      return;
    }
    if (t.hasAttribute("data-studioroute")) {
      var c=ytChan(state.facc), field=$("studioChannelId"), op=g("data-studioroute");
      if (!c || state.fBusy) return;
      var channel=c.studio ? c.studio.channelId : String(field && field.value || "").trim();
      if (!/^UC[a-zA-Z0-9_-]{22}$/.test(channel)) { state.fMsg={ok:false,text:"Enter the verified YouTube channel ID."}; farmPatch(); return; }
      var handover={page:c.page,handle:c.handle,channelId:channel,action:op};
      if (op==="enable" && c.studioCheck) handover.observedAt=c.studioCheck.at;
      if (op==="replace" && c.replacement) {
        handover.nextChannelId=String($("nextChannelId") && $("nextChannelId").value || "").trim();
        handover.nextHandle=c.replacement.handle;
        handover.observedAt=c.replacement.at;
      }
      acSend("accounts/studio",handover,"studioroute","YouTube routing saved.",function(res){
        applyStudioReview(res);
        if (op==="replace") {
          state.facc=""; state.faccData=null; state.acTab="overview";
          state.fMsg={ok:true,text:"Future posts will use @"+handover.nextHandle+" after the Mac checks in."};
          loadPosts();
          return;
        }
        state.fMsg={ok:true,text:res.active ? "YouTube assigned. Matching bookings at handover · "+res.scheduled : "YouTube assignment updated."};
      });
      return;
    }
    /* Home's lines land on the right tab (the area or the account was opened by the handlers above) */
    if (t.hasAttribute("data-hmtab")) { state.fsTab = g("data-hmtab"); state.fsView = "list"; state.fsAcc = state.fsPlatform = state.csPhone = ""; farmPatch(); return; }
    if (t.hasAttribute("data-hmactab")) { state.acTab = g("data-hmactab"); farmPatch(); return; }
    if (t.hasAttribute("data-acforx")) { state.postFor = ""; state.tick = {}; drawMain(); return; }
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
    if (t.hasAttribute("data-pknot")) { (state.pickSkip = state.pickSkip || {})[g("data-pknot")] = 1; if (state.pickAsk) delete state.pickAsk[g("data-pknot")]; drawMain(); return; }
    if (t.hasAttribute("data-pkpick")) { var pv = g("data-pkpick").split("|"); pickTick(pv[0], pv.slice(1).join("|")); drawMain(); return; }
    if (t.hasAttribute("data-pkuse")) {
      var uv = g("data-pkuse").split("|"), upg = ((state.posts && state.posts.pages) || []).filter(function (x) { return x.id === uv[1]; })[0];
      if (upg) (state.pick = state.pick || {})[uv[0]] = { ids: ["tiktok", "instagram"].filter(function (pl) { return upg[pl]; }).map(function (pl) { return aid(pl, upg[pl]); }) };
      drawMain(); return;
    }
    if (t.hasAttribute("data-pkgo")) { var git = ((state.posts && state.posts.items) || []).filter(function (x) { return x.id === g("data-pkgo"); })[0]; if (git) pickSend(git); return; }
    if (t.hasAttribute("data-aclockno")) { (state.lockNo = state.lockNo || {})[g("data-aclockno")] = 1; if (state.sub === "post") drawMain(); else farmPatch(); return; }
    if (t.hasAttribute("data-aclock")) {
      var lv = g("data-aclock").split("|"), lon = lv[2] === "on";
      acSend("pages/lock", { id: lv[0], type: lv[1], on: lon }, "aclock", lon ? "✓ Locked: " + famWord(lv[1]) + " only goes to these accounts now." : "✓ Unlocked: " + famWord(lv[1]) + " can go to every niche that posts it again.", function () { asking["posts"] = null; loadPosts(); });
      return;
    }
    if (t.hasAttribute("data-actab")) { state.acTab = g("data-actab"); state.fErr = null; state.acRm = ""; farmPatch(); return; }
    if (t.hasAttribute("data-acpost")) {
      /* Post on an account's row: the Library, with that account (and the ones that post the same videos) picked */
      var r = accRow(g("data-acpost"));
      /* 26 Dec 2026: a named niche Not set yet posts its own uploads: its own bank */
      if (r && r.set && ownNiche(r.page)) { state.postFor = r.set; state.bank = "niche:" + r.set; setArea("post", "ready"); return; }
      if (!r || !r.set || !r.styles.length) { state.facc = g("data-acpost"); state.faccData = null; state.acTab = "settings"; state.fMsg = { ok: false, text: "Say what it posts first, then pick a video." }; if (state.sub !== "farm") setArea("farm"); else farmPatch(); loadFacc(state.facc); return; }
      var banks = state.posts && !state.posts.error ? bankList(state.posts) : [];
      state.postFor = r.set;
      state.bank = r.styles.filter(function (k) { return banks.some(function (b) { return b.id === k && b.ready > 0; }); })[0] || r.styles[0];
      setArea("post", "ready");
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
    if (t.hasAttribute("data-csphone")) { state.csPhone = t.value; state.fsPlatform = state.fsAcc = ""; farmPatch(); return; }
    if (t.hasAttribute("data-csdate") && /^\d{4}-\d\d-\d\d$/.test(t.value)) { state.fsDay = t.value; if (state.fsView === "month") state.fsView = "day"; farmPatch(); return; }
    if (t.hasAttribute("data-fsacc")) { if (t.value) state.fsPlatform = ""; if (/^youtube:/.test(t.value)) state.csFocus = ""; state.fsAcc = t.value; farmPatch(); return; }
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
        state.fMsg = { ok: true, text: "✓ @" + h + " added. " + (a.platform === "youtube" ? "Connect the YouTube API before scheduling Shorts." : acc.onFarm ? "The iPhone farm warms it up for 7 days, then posts once a week." : "It is posted by hand.") };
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
  window.HQEdits = { accountCheck:accountCheck,apply: applyTab, state: function () { return state; }, go: go,
    /* 15 Dec 2026: the suite (tests/hq-suite-dec15.test.mjs) */
    nowCard: nowCard, suite: { nowHtml: nowHtml, phoneFixHtml: phoneFixHtml, coverModel: coverModel, makeJumpHtml: makeJumpHtml, makePanel: makePanel, acts: acts, takers: suTakers, perfHtml: perfHtml, monthHtml: monthHtml, openDays: suOpenDays, batchItems: calBatchItems, batchMoves: calBatchMoves, batchOpen: calBatchOpen, mainHtml: mainHtml },
    /* Make's rules, for the tests (tests/edits-make.test.mjs) */
    requestEdit:requestEdit, checkReference:checkReference, selectDirection:selectDirection, revisionBox:revisionBox,
    makeModel: makeModel, makeBody: makeBody, pick: pick, hjModel: hjModel, hjSlide: hjSlide, hjStep: hjStep, hjReelItem: hjReelItem, reelStillHtml: reelStillHtml, /* 11 Dec 2026: tests/edits-herself-journal.test.mjs */ choose: choose, fromLast: fromLast, focusKey: focusKey,
    makeHtml: function (ov, mk) { if (mk) state.mk = mk; state.overview = ov; return makeHtml(ov); },
    jobsHtml: function (ov) { state.overview = ov; return jobsHtml(ov); },
    canClear: canClear,
    clearAllHtml: clearAllHtml,
    clearJobs: clearJobs,
    jobsState: function () { return state; },
    makeAgain: makeAgain,
    /* 5 Dec 2026 (style banks), for tests/edits-banks-page.test.mjs */
    /* 7 Dec 2026 (Review by genre), for tests/edits-review-genre.test.mjs */
    reviewByGenre: reviewByGenre, genreOf: genreOf, reviewList: reviewList, onScreen: onScreen, setGenre: setGenre,
    topHtml: topHtml, reviewCard: card, allHtml: allHtml, bankList: bankList, pagesFor: pagesFor, pageFor: pageFor, poster: poster,
    readyHtml: function (posts) { if (posts !== undefined) state.posts = posts; return readyHtml(); },
    waitingHtml: function (posts) { if (posts !== undefined) state.posts = posts; return waitingHtml(); },
    trackingHtml: function (t, done) { state.track = t; return trackingHtml(t, done); },
    setArea: setArea, wantsWs: wantsWs, navBadges: navBadges,
    pagesPatch: pagesPatch, scoresHtml: scoresHtml,
    /* 7 Dec 2026 (Make rework), for tests/edits-make-rework.test.mjs */
    setGroupThreshold: setGroupThreshold, bankStockHtml: bankStockHtml, capTap: capTap, capNext: capNext, fillCaps: fillCaps, capsOf: capsOf, ideasOf: ideasOf, askIdeas: askIdeas, groupWord: groupWord, againBody: againBody,
    take: take, putBack: putBack, sortPost: sortPost, confirmSaved: confirmSaved, makeMore: makeMore,
    /* 5 Dec 2026 (hold until posted, warming up) */
    markPosted: markPosted, undoSaved: undoSaved, warmNote: warmNote,
    /* 6 Dec 2026 (Downloads), for tests/edits-downloads.test.mjs */
    dlHtml: function (d) { if (d !== undefined) state.dl2 = d; return dlHtml(); }, dlCard: dlCard, sendDl: sendDl, dlEta: dlEta, dlBytes: dlBytes,
    /* 8 Dec 2026 (Mac mini log), for tests/edits-machine.test.mjs */
    mcHtml: mcHtml, mcAgo: mcAgo, mcCountWords: mcCountWords,
    /* 8 Dec 2026 (Content · Accounts), for tests/edits-content-accounts.test.mjs */
    phonesHtml: phonesHtml, farmBodyHtml: farmBodyHtml, schedRowHtml: schedRowHtml, accountPageHtml: accountPageHtml, autoBtn: autoBtn,
    /* 8 Dec 2026 (Accounts v2), for tests/hq-accounts-v2-page.test.mjs */
    /* 8 Dec 2026 (Accounts v3), for tests/hq-accounts-v3-page.test.mjs */
    schedAccounts: schedAccounts, paceOf: paceOf, paceWords: paceWords, lockRowHtml: lockRowHtml, lockAskHtml: lockAskHtml, mayTakeIn: mayTakeIn, plannerPairs: plannerPairs, plannerRoute: plannerRoute, hsHtml: hsHtml, hsSend: hsSend, hsBoxHtml: hsBoxHtml, pickStep: pickStep, pickHtml: pickHtml, pickAskHtml: pickAskHtml, pickTick: pickTick, pickSend: pickSend, fpDone: fpDone, mayGet: mayGet, tickedFor: tickedFor, tickHtml: tickHtml, uploadHtml: uploadHtml, sendUpload: sendUpload, handHtml: handHtml, takenCard: takenCard, lightsOf: lightsOf,
    inWord: inWord, sinceWord: sinceWord, feedOf: feedOf, activityAllHtml: activityAllHtml, accRecordsHtml: accRecordsHtml, accTrackedHtml: accTrackedHtml, homeMoreHtml: homeMoreHtml, homeLiveHtml: homeLiveHtml, viewsTrend: viewsTrend, namedAcc: namedAcc,
    numbersHtml: numbersHtml, teamHtml: teamHtml, accVideoSetHtml: accVideoSetHtml, accFarmSetHtml: accFarmSetHtml, areas: function () { return AREAS.map(function (a) { return a[0]; }); },
    accountRows: accountRows, accRowHtml: accRowHtml, phoneCard: phoneCard, phoneName: phoneName, phoneLogHtml: phoneLogHtml, phonesListHtml: phonesListHtml, nicheList: nicheList, nichesHtml: nichesHtml, addNicheHtml: addNicheHtml, accountsListHtml: accountsListHtml, channelSummaryHtml: channelSummaryHtml, homeHtml: homeHtml, homeNeeds: homeNeeds, addAccHtml: addAccHtml, postActs: postActs, sameChoices: sameChoices, accHead: accHead,
    /* 8 Dec 2026 (Pamba round 2), for tests/edits-farm-pamba2-page.test.mjs */
    schedHtml: schedHtml, profileHtml: profileHtml, storyHtml: storyHtml, followHtml: followHtml, followSetHtml: followSetHtml, followWords: followWords, videosHtml: videosHtml, videosOf: videosOf, outlierOf: outlierOf, dailyHtml: dailyHtml, activityHtml: activityHtml, isAccArea: isAccArea, fitMode: fitMode, placeOf: placeOf,
    /* 8 Dec 2026 (preview speed, Full screen), for tests/edits-reel.test.mjs */
    /* 9 Dec 2026 (account totals, the screenshot viewer), for tests/hq-account-totals.test.mjs */
    accTotalsLine: accTotalsLine, shotsHtml: shotsHtml, shotViewHtml: shotViewHtml, shotOpen: shotOpen, shotClose: shotClose, shotState: function () { return shotView; },
    /* 14 Dec 2026 (Content compass, search, calendar gaps), for tests/content-compass.test.mjs */
    /* 14 Dec 2026 (calendar actions), for tests/calendar-actions-ui.test.mjs */
    cal: { may: calMay, open: calAsk, close: calClose, body: calBody, html: calSheetHtml, plan: calPlan, apply: calApply, movable: calMovable, dayOk: calDayOk },
    compassHtml: compassHtml, ccCounts: ccCounts, insightsHtml: insightsHtml, ccMatch: ccMatch, calCover: calCover, calOpen: calOpenSlots, calPlats: calPlats,
    vqPick: vqPick, posterOf: posterOf, reelChrome: reelChrome, reelHandle: reelHandle, reelItemOf: reelItemOf, reelCounts: reelCounts, kfmt: kfmt, reelApp: reelApp, fullBtn: fullBtn };
  applyTab();
})();
