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
   Genre, Couple only), Language, How many, Made by. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var TAB_KEY = "bs_hq_farmtab", SUB_KEY = "bs_hq_editstab";
  var state = { tab: "edits", sub: "review", overview: null, review: null, scores: null, decided: {}, shown: 12, sound: "", busy: false, allArm: 0, why: "", like: "", fresh: null, follow: 0, jcancel: "", jbusy: "", jerr: null, posts: null, dl: {} };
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
  /* is the Edits side on screen: Social Farm is the workspace, Edits is the side picked, the page is in front */
  function shown() { var b = $("editsBody"); return inFarm() && state.tab === "edits" && !!b && !b.hidden && !document.hidden; }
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

  /* ---------- the Farm | Edits switch ---------- */
  function applyTab() {
    var on = inFarm();
    var tabs = $("farmTabs"), body = $("editsBody"), ws = $("wsBody");
    if (!tabs || !body) return;
    tabs.hidden = !on;
    var edits = on && state.tab === "edits";
    body.hidden = !edits;
    if (ws) ws.hidden = edits;
    [].forEach.call(tabs.querySelectorAll("[data-ft]"), function (b) { b.setAttribute("aria-selected", b.getAttribute("data-ft") === state.tab ? "true" : "false"); });
    /* 30 Nov 2026 (speed): the Edits side asks for its answers only when it is the side on screen; on the Farm
       side only the red count is asked for (once), and the workspace's own numbers (js/hq-workspaces.js) */
    if (edits) load(); else stopVideos();
    if (on && !edits) {
      if (!state.review) loadCount();
      if (window.HQWorkspace && window.HQWorkspace.need) window.HQWorkspace.need();
    }
  }
  function loadCount() {
    once("review").then(function (res) {
      if (res && res.s === 200 && res.j && res.j.items) { state.review = res.j.items; count(); }
    }).catch(function () {});
  }
  function count() {
    var n = (state.review || []).filter(function (it) { return !state.decided[it.id]; }).length;
    var c = $("editsCount");
    if (c) { c.textContent = n ? String(n) : ""; c.hidden = !n; }
  }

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
    if (state.sub !== "ready") loadPosts(); /* the count on the Ready to post tab */
  }
  function loadSub() {
    var sub = state.sub;
    if (sub === "review") {
      once("review").then(function (res) { state.review = res && res.s === 200 ? res.j.items || [] : { error: (res && res.j && res.j.error) || "Couldn't read 1 Review." }; count(); if (state.sub === "review") draw(); },
        /* no answer at all: say so instead of "Loading the edits…" for ever (a list already here stays) */
        function () { if (!state.review) { state.review = { error: "No connection. Try again in a moment." }; if (state.sub === "review") draw(); } });
      once("scores").then(function (res) { state.scores = res && res.s === 200 ? res.j : null; if (state.sub === "review") learnPatch(); }, function () {});
    }
    if (sub === "ready") loadPosts();
    if (sub === "jobs") once("jobs").then(function (res) { if (res && res.s === 200 && state.overview && !state.overview.error) { state.overview.jobs = res.j.jobs; } if (state.sub === "jobs") draw(); }, function () {});
  }

  /* ---------- drawing ---------- */
  var SUBS = [["review", "Review"], ["ready", "Ready to post"], ["make", "Make"], ["jobs", "Jobs"]];
  /* the three tabs and the notes above the list */
  function topHtml() {
    var ov = state.overview;
    var h = '<div class="edsubs" role="tablist" aria-label="Edits">' + SUBS.map(function (s) {
      var n = s[0] === "ready" ? readyCount() : 0;
      return '<button type="button" role="tab" data-esub="' + s[0] + '" aria-selected="' + (state.sub === s[0]) + '">' + esc(s[1]) + (n ? ' <span class="edcount">' + n + "</span>" : "") + "</button>";
    }).join("") + "</div>";
    if (sample()) h += '<p class="ednote">Sample: made-up edits, no video, nothing is saved.</p>';
    if (ov && ov.drive && !ov.drive.ok) h += '<p class="ednote edwarn">' + esc(ov.drive.why) + "</p>";
    if (ov && ov.error) h += '<p class="ednote edwarn">' + esc(ov.error) + "</p>";
    return h;
  }
  function draw() {
    var body = $("editsBody");
    if (!body) return;
    stopVideos();
    var ov = state.overview;
    body.innerHTML = '<div id="edTop">' + topHtml() + '</div><div id="edMain">' + (state.sub === "review" ? reviewHtml() : state.sub === "ready" ? readyHtml() : state.sub === "make" ? makeHtml(ov) : jobsHtml(ov)) + "</div>" +
      '<p class="edlive" id="edLive" aria-live="polite"></p>';
    if (state.sub === "review") watchVideos(body);
    if (state.sub === "make") estimate();
  }
  /* 30 Nov 2026 (speed): the overview landed. With the list of edits already on the page only the notes above
     it are drawn again: drawing the whole side again made every preview a new <video>, so a video that was
     loading (1 to 2 MB each) was dropped and asked for a second time. */
  function drawOverview() {
    var top = $("edTop");
    /* (the "How it's learning" fold names the styles from the overview, so it is drawn again too) */
    if (state.sub === "review" && top && document.querySelector("#editsBody .edgrid")) { top.innerHTML = topHtml(); learnPatch(); return; }
    draw();
  }

  function reviewHtml() {
    var items = state.review;
    if (!items) return '<p class="ednote">Loading the edits…</p>';
    if (items.error) return '<p class="ednote edwarn">' + esc(items.error) + "</p>";
    if (!items.length) return '<div class="wscard"><p>Nothing to review. Make some edits, and they land here ' + (mac() ? "when the Mac mini has made them" : "when the cloud has made them") + ".</p></div>" + '<div id="edNew">' + newHtml() + "</div>";
    var open = items.filter(function (it) { return !state.decided[it.id] || state.decided[it.id].undoUntil > Date.now(); });
    var list = open.slice(0, state.shown);
    var pending = list.filter(function (it) { return !state.decided[it.id]; });
    var h = '<div id="edLearn">' + learnHtml() + "</div>" + '<p class="edhead">' + headText() + "</p>" + '<div id="edNew">' + newHtml() + "</div>";
    h += '<div class="edgrid">' + list.map(card).join("") + "</div>";
    if (open.length > list.length) h += '<button type="button" class="copybtn edmore" data-emore="1">Show ' + Math.min(12, open.length - list.length) + " more</button>";
    if (pending.length > 1) h += '<button type="button" class="sendbtn edall" data-eall="1"' + (state.busy ? " disabled" : "") + ">" + (state.allArm ? "Tap again to approve all " + pending.length : "Approve all " + pending.length + " on screen") + "</button>";
    return h;
  }
  /* How it's learning (was the Scores tab): one line, tap for the detail */
  function learnHtml() {
    var s = state.scores;
    if (!s || s.error || !s.total) return "";
    return '<details class="fold edlearn"><summary>How it\'s learning: ' + (s.rate == null ? "—" : esc(s.rate) + "%") + " approved · " + esc(s.total) + " decisions</summary>" + scoresHtml(s) + "</details>";
  }
  function learnPatch() { var el = $("edLearn"); if (el) el.innerHTML = learnHtml(); }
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
    return (state.review || []).filter(function (it) { return !state.decided[it.id]; }).length + " waiting · newest first · tap a video for sound";
  }
  function cardClass(it) {
    var d = state.decided[it.id];
    return "edcard" + (d ? " done " + (d.choice === "approve" ? "ok" : "no") : "");
  }
  /* Luke's words, shortened for the card's result line (the whole note is saved) */
  function short(t) { t = String(t || ""); return t.length > 90 ? t.slice(0, 89) + "…" : t; }
  /* The buttons under a card: Approve (one tap) / Reject (opens the "Why?" box, typed only), "Approve with a note"
     (optional words), then the result with Undo. */
  function acts(it) {
    var d = state.decided[it.id];
    if (d) {
      return '<p class="edstate">' + (d.choice === "approve" ? "✓ Approved" + (d.note ? " · " + esc(short(d.note)) : "") : "✗ Rejected · " + esc(short(d.note))) + (d.saving ? '<span class="edsaving"> · saving…</span>' : "") + "</p>" +
        (d.saving ? "" : '<button type="button" class="copybtn" data-eundo="' + esc(it.id) + '">Undo</button>');
    }
    if (state.why === it.id) {
      return '<p class="edq">Why? (be specific: which moment, what\'s wrong)</p><textarea class="ednotein" data-enotefor="' + esc(it.id) + '" maxlength="1000" rows="3" placeholder="e.g. at 0:09 the song comes in before she finishes her line"></textarea>' +
        '<div class="edacts"><button type="button" class="edno" data-enote="' + esc(it.id) + '">Reject</button><button type="button" class="copybtn" data-ecancel="1">Back</button></div>';
    }
    if (state.like === it.id) {
      return '<p class="edq">What did you like? (optional)</p><textarea class="ednotein" data-elikefor="' + esc(it.id) + '" maxlength="1000" rows="2" placeholder="e.g. the pause before the drop"></textarea>' +
        '<div class="edacts"><button type="button" class="edok" data-elike="' + esc(it.id) + '">Approve</button><button type="button" class="copybtn" data-ecancel="1">Back</button></div>';
    }
    return '<div class="edacts"><button type="button" class="edok" data-eok="' + esc(it.id) + '">Approve</button><button type="button" class="edno" data-eno="' + esc(it.id) + '">Reject</button></div>' +
      '<button type="button" class="edlikebtn" data-elikeopen="' + esc(it.id) + '">Approve with a note</button>';
  }
  function card(it) {
    var vid = it.preview && it.preview.id
      ? '<video muted loop playsinline preload="none" data-src="' + esc("/api/edits/preview/" + it.preview.id) + '" data-eid="' + esc(it.id) + '"></video><span class="edsound" aria-hidden="true">' + (state.sound === it.id ? "Sound on" : "Muted") + "</span>"
      : '<div class="edblank">' + (sample() ? "Sample: no video" : "Preview not made") + "</div>";
    return '<article class="' + cardClass(it) + '" id="ed-' + esc(it.id) + '"><div class="edvid" data-etap="' + esc(it.id) + '">' + vid + "</div>" +
      '<p class="edline">' + esc(it.line || "") + "</p>" + (it.recipe && it.recipe.hook && it.recipe.hook.text ? '<p class="edhook">“' + esc(String(it.recipe.hook.text).replace(/^[“"]+|[”"]+$/g, "")) + "”</p>" : "") +
      '<div class="edfoot">' + acts(it) + '</div><p class="ferr" data-eerr="' + esc(it.id) + '" hidden></p></article>';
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
    var head = document.querySelector("#editsBody .edhead");
    if (head) head.textContent = headText();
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
  var LOOKS = [["dialogue", "Dialogue scene", "the film's subtitles on a card, then the song"], ["glow", "Full screen", "the scene fills the screen, glowing words, cut on the beat"], ["both", "Both", "they take turns"]];
  var SECS = [["mood", "Mood"], ["song", "Song"], ["genre", "Genre"], ["style", "Edit style"]];
  function lookStyles(look) { return look === "both" ? ["movie-dialogue", "movie-glow"] : [look === "glow" ? "movie-glow" : "movie-dialogue"]; }
  function own(o, k) { return !!o && typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k); }
  function keyIn(list, k) { return (list || []).some(function (x) { return x.key === k; }); }
  function labelIn(list, k) { var x = (list || []).filter(function (y) { return y.key === k; })[0]; return x ? x.label : ""; }
  function moodsOf(ov, slug) { var sm = ov.songMoods || {}; return own(sm, slug) && Array.isArray(sm[slug]) ? sm[slug] : []; }
  function moodWords(list) { return list.length ? (list.length === 1 ? list[0] : list.slice(0, -1).join(", ") + " or " + list[list.length - 1]) + " only" : "no moods set yet"; }
  function clampN(v, ov) { var n = parseInt(v, 10), max = (ov && ov.maxEdits) || 50; return isNaN(n) ? 10 : Math.max(1, Math.min(max, n)); }
  /* Everything Make shows, worked out from the overview and Luke's picks (mk). Pure: no page, no storage. */
  function makeModel(ov, mk) {
    ov = ov || {}; mk = mk || {};
    var songs = ov.songs || [], lib = (ov.worker && ov.worker.library) || {}, can = (ov.worker && ov.worker.styles) || [];
    var moods = (ov.moods || []).filter(function (m) { return songs.some(function (s) { return moodsOf(ov, s.slug).indexOf(m.key) >= 0; }); });
    var mood = keyIn(moods, mk.mood) ? mk.mood : "";
    var rows = songs.map(function (s) {
      var ms = moodsOf(ov, s.slug), ok = !!mood && ms.indexOf(mood) >= 0;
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
      return { key: es.key, label: es.label, short: es.short || es.label, hint: es.hint || "", options: es.options || [], styles: es.styles || [], ok: !why, soon: soon, why: why };
    });
    var es = genre ? styles.filter(function (s) { return s.key === mk.style && s.ok; })[0] || null : null;
    var look = LOOKS.some(function (l) { return l[0] === mk.look; }) ? mk.look : "dialogue";
    var caps = ov.captions || [];
    var caption = keyIn(caps, mk.caption) ? mk.caption : (caps[0] && caps[0].key) || "lyrics";
    var model = keyIn(ov.models, mk.model) ? mk.model : "opus5";
    var lang = keyIn(ov.langs, mk.lang) ? mk.lang : "en";
    var missing = !mood ? "Pick a mood" : !song ? "Pick a song" : !genre ? "Pick a genre" : !es ? "Pick a style" : "";
    var title = (rows.filter(function (r) { return r.slug === song; })[0] || {}).title || "";
    var styleWord = !es ? "" : es.key === "dialogue" ? (look === "both" ? "Dialogue + Full screen" : look === "glow" ? "Full screen" : "Dialogue scene") : es.short;
    var summary = [String(n), title, labelIn(moods, mood), labelIn(genres, genre), styleWord, es && es.options.indexOf("caption") >= 0 ? labelIn(caps, caption) : ""].filter(Boolean).join(" · ");
    return { moods: moods, mood: mood, songs: rows, song: song, genres: genres, genre: genre, styles: styles, style: es ? es.key : "", es: es, look: look, caption: caption,
      couple: mk.couple !== false, n: n, model: model, lang: lang, missing: missing, summary: summary, title: title };
  }
  /* A pick. Something that no longer fits is cleared and said in amber, never swapped silently. */
  function pick(ov, mk, name, value) {
    mk.warn = ""; mk.why = ""; mk.open = "";
    if (name === "n") { mk.n = clampN(value, ov); return mk; }
    if (name === "couple") { mk.couple = !!value; return mk; }
    mk[name] = value;
    var m = makeModel(ov, mk);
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
    return mk;
  }
  /* A pick from the page. By the arrow keys (a radio group moves AND picks on each press) the section stays open,
     so a keyboard user can move through the choices; a tap folds it (review, 3 Dec 2026). */
  function choose(ov, mk, name, value, byKeys) {
    pick(ov, mk, name, value);
    if (byKeys && /^(mood|song|genre|style)$/.test(name)) mk.open = name;
    return mk;
  }
  /* "Same as last time": what was asked last, checked against today's moods, songs and styles */
  function fromLast(ov, last) {
    last = last || {};
    var mk = { mood: last.mood, song: last.song, genre: last.genre, style: last.style, look: last.look, caption: last.caption, couple: last.couple !== false, n: last.n, model: last.model, lang: last.lang };
    var m = makeModel(ov, mk), warn = [];
    mk.mood = m.mood; mk.genre = m.genre; mk.n = m.n; mk.model = m.model; mk.lang = m.lang; mk.look = m.look; mk.caption = m.caption;
    if (last.song && m.song !== last.song) {
      var t = (m.songs.filter(function (r) { return r.slug === last.song; })[0] || {}).title;
      warn.push(t ? t + " doesn't fit " + (labelIn(m.moods, m.mood) || "that mood") : "Last time's song can't be made now");
    }
    mk.song = m.song === last.song ? m.song : "";
    if (last.style && m.style !== last.style) { var s = m.styles.filter(function (x) { return x.key === last.style; })[0]; if (s && s.why && m.genre) warn.push(s.short + ": " + s.why.toLowerCase().replace(/^song only |^dialogue scene /, "")); }
    mk.style = m.style === last.style ? m.style : "";
    mk.warn = warn.length ? warn.join(". ") + ", pick again" : "";
    return mk;
  }
  /* The body sent: the new fields, plus the old ones an old worker reads safely (styles, tone = mood, footage) */
  function makeBody(ov, mk) {
    var m = makeModel(ov, mk), b = { song: m.song, mood: m.mood, genre: m.genre, editStyle: m.style };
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
    var mk = state.mk || (state.mk = {}), m = makeModel(ov, mk);
    mk.song = m.song; mk.mood = m.mood; mk.genre = m.genre; mk.style = m.style; /* what was picked for you (one fitting song) sticks */
    var answers = { mood: labelIn(m.moods, m.mood), song: m.title, genre: labelIn(m.genres, m.genre), style: m.es ? m.es.short + (m.es.key === "lyric" ? " · " + labelIn(ov.captions, m.caption) : "") : "" };
    var first = ""; SECS.forEach(function (s) { if (!first && !answers[s[0]]) first = s[0]; });
    var isOpen = function (k) { return mk.open === k || first === k; };
    var h = '<form class="wscard edmake" id="edMake" novalidate><h3>Make edits</h3>';
    if (ov.mode === "mac") h += macLight(ov);
    var last = readLast();
    if (last && last.summary) h += '<button type="button" class="edlast" data-mklast="1"><span aria-hidden="true">↺</span> Same as last: ' + esc(last.summary) + "</button>";
    if (mk.warn) h += '<p class="ednote edwarn" role="status">' + esc(mk.warn) + "</p>";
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
      if (o.indexOf("look") >= 0) body += '<p class="edlab">Look</p>' + seg("look", LOOKS, m.look) + '<p class="ednote edsmall">' + esc(LOOKS.filter(function (l) { return l[0] === m.look; })[0][2]) + ".</p>";
      if (o.indexOf("caption") >= 0) body += '<p class="edlab">Captions</p>' + seg("caption", (ov.captions || []).map(function (c) { return [c.key, c.label]; }), m.caption) +
        '<p class="ednote edsmall">' + (m.caption === "lyrics" ? "The song's words, a few at a time, as they are sung." : m.caption === "line" ? "One line for the whole edit." : "No words on screen.") + "</p>";
      if (o.indexOf("couple") >= 0) body += '<label class="edcheck"><input type="checkbox" name="couple"' + (m.couple ? " checked" : "") + "><span>Couple only</span></label>" +
        '<p class="ednote edsmall">' + (m.es.key === "lyric" ? "The film's couple: their close-ups and the two of them." : "Only scenes where the couple talk to each other, and that make sense on their own.") + "</p>";
      /* 5 Dec 2026: a style with no options (Bad girl) says what it makes instead of an empty step */
      if (!body) body = '<p class="ednote edsmall">' + esc(m.es.hint.charAt(0).toUpperCase() + m.es.hint.slice(1)) + ". The Mac writes the line.</p>";
      h += '<section class="edsec open" data-mksec="opts"><fieldset><legend class="edsechead"><span class="edsn">5</span><span class="edst">' + esc(m.es.short) + "</span></legend>" + body + "</fieldset></section>";
    }
    /* Details: How many (a stepper, no keyboard), Made by, Language */
    h += '<section class="edsec open eddetails" data-mksec="n"><p class="edsechead"><span class="edst">How many</span></p><div class="edstep">' +
      '<button type="button" class="edround" data-mkn="-1" aria-label="One fewer">−</button><output class="ednum" aria-live="off">' + m.n + '</output><button type="button" class="edround" data-mkn="1" aria-label="One more">+</button>' +
      '<span class="edquick">' + [3, 5, 10, 20].map(function (q) { return '<button type="button" data-mkset="' + q + '"' + (q === m.n ? ' class="on"' : "") + ">" + q + "</button>"; }).join("") + "</span></div>" +
      '<input type="hidden" name="n" value="' + m.n + '"><p class="edest" id="edEst"></p></section>';
    /* 2 Dec 2026: who makes them on the Mac mini (one edit = one model; Half and half takes turns) */
    if (ov.mode === "mac") h += '<section class="edsec open eddetails" data-mksec="model"><p class="edsechead"><span class="edst">Made by</span></p>' + seg("model", (ov.models || []).map(function (x) { return [x.key, x.label]; }), m.model) + "</section>";
    h += '<label class="edlang">Language<select name="lang">' + (ov.langs || []).map(function (l) { return '<option value="' + esc(l.key) + '"' + (l.key === m.lang ? " selected" : "") + ">" + esc(l.label) + "</option>"; }).join("") + "</select></label>";
    if (!ov.cloud && ov.mode !== "mac") h += '<p class="ednote">The cloud worker isn\'t switched on yet: a job waits for it.</p>';
    var msg = state.mkMsg || {};
    h += '<p class="ferr" id="edMakeErr"' + (msg.err ? ">" + esc(msg.err) : " hidden>") + '</p><p class="fok" id="edMakeOk" role="status">' + esc(msg.ok || "") + "</p>";
    /* the Make bar: what will be asked for, and the button names what is still missing */
    h += '<div class="edbar"><p class="edsum">' + esc(m.missing ? m.summary.replace(/^\d+$/, "") || "Pick a mood to start" : m.summary) + "</p>" +
      '<button class="sendbtn" type="submit"' + ((ov.drive && !ov.drive.ok) || state.mkBusy ? " disabled" : "") + ">" + esc(state.mkBusy ? "Sending…" : m.missing || "Make " + m.n) + "</button></div>";
    return h + "</form>";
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
    var main = $("edMain");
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
    else if (w.job) h = '<p class="edlight on">Mac mini working: ' + esc(w.done || 0) + " of " + esc(w.total || 0) + "</p>";
    else h = '<p class="edlight on">Mac mini online · idle</p>';
    if (w && w.loginWarn) h += '<p class="ednote edwarn">' + "Claude's login on the Mac mini runs out in " + esc(w.claudeLoginDays) + (w.claudeLoginDays === 1 ? " day" : " days") + ". Log Claude in again on the Mac mini.</p>";
    return h;
  }
  /* The same rule as the server's estimateMinutes for dialogue scenes (about 31 s each). */
  function estimate() {
    var f = $("edMake"), out = $("edEst");
    if (!f || !out) return;
    var n = Math.max(0, Math.min(50, parseInt(f.elements.n.value, 10) || 0));
    if (mac()) { out.textContent = n ? "About " + Math.max(30, n * 15) + " minutes on the Mac mini for " + n + (n === 1 ? " edit." : " edits.") : ""; return; }
    var mins = Math.ceil((30 + n * 11) / 10);
    out.textContent = n ? "About " + mins + " cloud minutes for " + n + (n === 1 ? " edit." : " edits.") : "";
  }

  function jobsHtml(ov) {
    var jobs = (ov && ov.jobs) || [];
    if (!ov) return '<p class="ednote">Loading…</p>';
    if (!jobs.length) return '<div class="wscard"><p>No jobs yet. Make some edits.</p></div>';
    return '<div class="edjobs">' + jobs.map(function (j) {
      var bad = j.state === "failed", fin = j.state === "done";   /* 30 Nov 2026 (Luke): a finished job is outlined green */
      var gone = j.state === "cancelled";                          /* 2 Dec 2026: a cancelled job looks finished, in grey */
      return '<article class="wscard edjob' + (bad ? " bad" : fin ? " done" : gone ? " done cancelled" : "") + '"><p class="edjw">' + esc(j.words) + "</p><p>" + esc(songTitle(j.song)) + " · " + esc(j.line || (j.styles || []).map(styleWord).join(", ")) + " · " + esc(j.n) + " × " + (onlyScenes(j) ? "about 30" : esc(j.seconds)) + " s · " + esc((j.lang || "").toUpperCase()) + "</p>" + notesHtml(j) + '<p class="dmeta">' + esc(when(j.createdAt)) + (j.minutes ? " · about " + esc(j.minutes) + (j.for === "mac" ? " minutes on the Mac mini" : " cloud minutes") : "") + "</p>" + jobActs(j) + "</article>";
    }).join("") + "</div>";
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
    if (!/^(waiting|queued|claimed|rendering)$/.test(j.state || "")) return said ? err : "";
    if (state.jbusy === j.id) return '<p class="edq">Cancelling…</p>' + err;
    if (state.jcancel === j.id) {
      return '<p class="edq">Cancel this job? Edits already in Review stay.</p><div class="edacts"><button type="button" class="edno" data-ejyes="' + id + '">Yes, cancel</button>' +
        '<button type="button" class="copybtn" data-ejkeep="' + id + '">Keep it</button></div>' + err;
    }
    return '<div class="edacts"><button type="button" class="copybtn" data-ejcancel="' + id + '">Cancel</button></div>' + err;
  }
  function onlyScenes(j) { return !!(j.styles && j.styles.length && j.styles.every(function (x) { return x === "movie-dialogue" || x === "movie-glow" || x === "movie-lyric"; })); }
  function songTitle(slug) {
    var s = ((state.overview && state.overview.songs) || []).filter(function (x) { return x.slug === slug; })[0];
    return s ? s.title : slug;
  }
  function styleWord(key) {
    var parts = String(key || "").split(" · ");
    var st = ((state.overview && state.overview.styles) || []).filter(function (x) { return x.key === parts[0]; })[0];
    return (st ? st.label : parts[0]) + (parts[1] ? " (" + parts[1] + ")" : "");
  }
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
    h += table("By style", s.styles, "", styleWord);
    /* 2 Dec 2026: the Mac mini's edits, by who made them, which reference they copied, and the film */
    if ((s.models && s.models.length) || mac()) h += table("By model", s.models, "No Mac mini edits decided yet.", modelWord) + table("By reference", s.refs, "No Mac mini edits decided yet.") + table("By film", s.films, "No decisions yet.", filmWord);
    h += table("By hook", s.hooks) + table("By grade", s.grades);
    /* Luke's typed words, newest first (✗ why he rejected, ✓ what he liked) */
    if (s.notes && s.notes.length) h += '<div class="wscard"><h3>Your notes</h3><ul class="edrows">' + s.notes.map(function (n) { return "<li><span>" + (n.choice === "approve" ? "✓ " : "✗ ") + esc(n.note) + "</span><i>" + esc([n.hook, n.grade].filter(Boolean).join(" · ")) + "</i></li>"; }).join("") + "</ul></div>";
    /* the old preset reasons (before 2 Dec 2026), kept as history: only rows that have a count */
    if (s.reasons && s.reasons.length) h += '<div class="wscard"><h3>Why rejected (before typed reasons)</h3><ul class="edrows">' + s.reasons.map(function (r) { return "<li><span>" + esc(r.label) + "</span><b>" + esc(r.n) + "</b></li>"; }).join("") + "</ul></div>";
    h += '<div class="wscard"><h3>Spotify taps per farm page</h3>' + (s.pages && s.pages.length
      ? '<ul class="edrows">' + s.pages.map(function (p) { return "<li><span>" + esc(p.page) + "</span><b>" + esc(p.taps) + " taps</b><i>" + esc(p.visits) + " visits</i></li>"; }).join("") + "</ul><p class=\"dmeta\">Last 30 days, people only.</p>"
      : '<p class="dnone">No taps from farm pages yet. Each page\'s bio link is badscandal.com/&lt;song&gt;?utm_source=edits&amp;utm_content=&lt;page&gt;.</p>') + "</div>";
    return h;
  }

  /* ---------- Ready to post (3 Dec 2026) ---------- */
  function readyCount() { return Array.isArray(state.posts && state.posts.items) ? state.posts.items.filter(function (it) { return !gone(it.id); }).length : 0; }
  function gone(id) { var d = state.dl[id]; return !!(d && d.phase === "saved"); }
  function loadPosts() {
    once("posts").then(function (res) {
      if (res && res.s === 200 && res.j && res.j.items) {
        state.posts = res.j;
        /* a "Yes" from this page stays shown with its Undo until its time is up */
        (res.j.saving || []).forEach(function (x) { if (!state.dl[x.id] && x.canUndo) state.dl[x.id] = { phase: "saved", undoUntil: x.undoUntil, line: x.line }; });
      } else if (!state.posts) state.posts = { error: (res && res.j && res.j.error) || "Couldn't read Ready to post." };
      var top = $("edTop"); if (top) top.innerHTML = topHtml();
      if (state.sub === "ready") drawReady();
    }, function () { if (!state.posts) { state.posts = { error: "No connection. Try again in a moment." }; if (state.sub === "ready") drawReady(); } });
  }
  function drawReady() { var m = $("edMain"); if (m && state.sub === "ready") m.innerHTML = readyHtml(); var top = $("edTop"); if (top) top.innerHTML = topHtml(); }
  function mb(n) { return (Math.round((Number(n) || 0) / 104857.6) / 10) + " MB"; }
  function readyHtml() {
    var p = state.posts;
    if (!p) return '<p class="ednote">Loading…</p>';
    if (p.error) return '<p class="ednote edwarn">' + esc(p.error) + "</p>";
    var h = '<p class="edhead">Approved edits, clean of any tags, newest first. Download, save to your phone, post by hand.</p>';
    var saved = Object.keys(state.dl).filter(function (id) { return state.dl[id].phase === "saved"; });
    h += saved.map(function (id) {
      var d = state.dl[id], left = Math.max(0, Math.ceil(((d.undoUntil || 0) - Date.now()) / 60000));
      return '<div class="wscard edsaved"><p class="edstate">✓ Saved to your phone' + (d.line ? " · " + esc(d.line) : "") + "</p>" +
        (left > 0 ? '<p class="dmeta">It leaves HQ in ' + left + (left === 1 ? " minute" : " minutes") + ', and its Drive files move to 3 Used.</p><button type="button" class="copybtn" data-pundo="' + esc(id) + '"' + (d.busy ? " disabled" : "") + ">Undo</button>" : '<p class="dmeta">Gone from HQ.</p>') +
        '<p class="ferr" data-perr="' + esc(id) + '"' + (d.err ? ">" + esc(d.err) : " hidden>") + "</p></div>";
    }).join("");
    (p.saving || []).forEach(function (x) { if (x.tidyError && !state.dl[x.id]) h += '<p class="ednote edwarn">' + esc(x.fileName || "A saved edit") + ": tidying Drive failed (" + esc(x.tidyError) + "). HQ tries again by itself.</p>"; });
    var items = (p.items || []).filter(function (it) { return !gone(it.id); });
    if (!items.length) h += '<div class="wscard"><p>Nothing ready to post. An approved edit lands here about 15 minutes after you approve it (once its 10-minute undo is over), when the Mac mini has uploaded it.</p></div>';
    else h += '<div class="edgrid">' + items.map(postCard).join("") + "</div>";
    if (p.coming) h += '<p class="ednote">' + esc(p.coming) + (p.coming === 1 ? " more is" : " more are") + " on the way from the Mac mini.</p>";
    return h;
  }
  function postCard(it) {
    var id = esc(it.id);
    var vid = it.preview && !sample() ? '<video controls playsinline preload="none" src="' + esc(api("posts/" + encodeURIComponent(it.id) + "/preview")) + '"></video>' : '<div class="edblank">' + (sample() ? "Sample: no video" : "No preview") + "</div>";
    return '<article class="edcard edpost" id="post-' + id + '"><div class="edvid">' + vid + "</div>" +
      '<p class="edline">' + esc(it.title || it.song || "") + (it.line ? " · " + esc(it.line) : "") + '</p><p class="dmeta">' + esc(it.fileName) + " · " + esc(mb(it.size)) + " · ready " + esc(when(new Date(it.readyAt).toISOString())) + "</p>" +
      '<div class="edfoot" data-pfoot="' + id + '">' + postActs(it) + '</div><p class="ferr" data-perr="' + id + '" hidden></p></article>';
  }
  /* Download -> (pieces) -> Save to phone -> Saved to your phone? Yes / Not yet */
  function postActs(it) {
    var d = state.dl[it.id], id = esc(it.id);
    if (!d) return '<div class="edacts"><button type="button" class="edok" data-pdl="' + id + '">Download</button></div>';
    if (d.phase === "loading") return '<p class="edq">Downloading… ' + esc(d.got || 0) + " of " + esc(it.chunks) + "</p>";
    if (d.phase === "file") return '<div class="edacts"><button type="button" class="edok" data-psave="' + id + '">Save to phone</button></div><button type="button" class="edlikebtn" data-pfile="' + id + '">Download as a file instead</button>' + (d.note ? '<p class="dmeta">' + esc(d.note) + "</p>" : "");
    if (d.phase === "ask") return '<p class="edq">Saved to your phone?</p><div class="edacts"><button type="button" class="edok" data-pyes="' + id + '"' + (d.busy ? " disabled" : "") + ">" + (d.busy ? "Saving…" : "Yes") + '</button><button type="button" class="copybtn" data-pnot="' + id + '">Not yet</button></div>';
    return "";
  }
  function patchPost(id) {
    var it = postItem(id), foot = document.querySelector('[data-pfoot="' + id + '"]');
    if (it && foot) foot.innerHTML = postActs(it);
  }
  function postItem(id) { return ((state.posts && state.posts.items) || []).filter(function (x) { return x.id === id; })[0] || null; }
  function postErr(id, text) { var p = document.querySelector('[data-perr="' + id + '"]'); if (p) { p.hidden = !text; p.textContent = text || ""; } }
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
  function confirmSaved(id) {
    var d = state.dl[id];
    if (!d) return;
    var it = postItem(id);
    if (sample()) { postErr(id, "Sample: nothing is saved."); return; }
    d.busy = true; patchPost(id);
    post("posts/confirm", { name: id }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) {
        state.dl[id] = { phase: "saved", undoUntil: res.j.undoUntil || Date.now() + 120000, line: it ? [it.title, it.line].filter(Boolean).join(" · ") : "" };
        drawReady();
        setTimeout(function () { var x = state.dl[id]; if (x && x.phase === "saved" && Date.now() >= x.undoUntil) { if (state.posts && state.posts.items) state.posts.items = state.posts.items.filter(function (p) { return p.id !== id; }); delete state.dl[id]; if (state.sub === "ready") drawReady(); } }, (res.j.undoUntil || Date.now() + 120000) - Date.now() + 500);
        return;
      }
      d.busy = false; patchPost(id); postErr(id, (res && res.j && res.j.error) || "Couldn't save that. Nothing changed.");
    }, function () { d.busy = false; patchPost(id); postErr(id, "No connection. Nothing changed."); });
  }
  function undoSaved(id) {
    var d = state.dl[id];
    if (!d) return;
    d.busy = true; d.err = ""; drawReady();
    post("posts/unconfirm", { name: id }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok) { delete state.dl[id]; state.posts = null; loadPosts(); drawReady(); return; }
      d.busy = false; d.err = (res && res.j && res.j.error) || "Couldn't undo."; drawReady();
    }, function () { d.busy = false; d.err = "No connection. Nothing changed."; drawReady(); });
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
    if (sample()) { delete state.decided[id]; patch(id); showErr(id, "Sample: nothing is saved."); return Promise.resolve(false); }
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
    var list = (state.review || []).filter(function (it) { return !state.decided[it.id]; }).slice(0, state.shown);
    state.busy = true; state.allArm = 0;
    list.forEach(function (it) { mark(it.id, "approve"); });
    var btn = document.querySelector("#editsBody [data-eall]");
    if (btn) { btn.disabled = true; btn.textContent = "Saving " + list.length + "…"; }
    var i = 0;
    (function next() {
      if (i >= list.length) { state.busy = false; draw(); count(); return; }
      decide(list[i++].id, "approve").then(next);
    })();
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-ft],[data-esub],[data-eok],[data-eno],[data-elikeopen],[data-elike],[data-enote],[data-ecancel],[data-eundo],[data-etap],[data-emore],[data-eall],[data-enew],[data-ejcancel],[data-ejyes],[data-ejkeep],[data-pdl],[data-psave],[data-pfile],[data-pyes],[data-pnot],[data-pundo],[data-mkopen],[data-mkwhy],[data-mkn],[data-mkset],[data-mklast]");
    if (!t) return;
    if (t.hasAttribute("data-ft")) {
      state.tab = t.getAttribute("data-ft") === "edits" ? "edits" : "farm";
      try { localStorage.setItem(TAB_KEY, state.tab); } catch (e) {}
      applyTab(); return;
    }
    if (!t.closest("#editsBody")) return;
    if (t.hasAttribute("data-esub")) {
      state.sub = t.getAttribute("data-esub");
      try { localStorage.setItem(SUB_KEY, state.sub); } catch (e) {}
      draw(); loadSub(); return;
    }
    if (t.hasAttribute("data-etap")) { toggleSound(t.getAttribute("data-etap")); return; }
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
    if (t.hasAttribute("data-ejcancel")) { state.jcancel = t.getAttribute("data-ejcancel"); state.jerr = null; draw(); return; }
    if (t.hasAttribute("data-ejkeep")) { state.jcancel = ""; state.jerr = null; draw(); return; }
    if (t.hasAttribute("data-ejyes")) { cancelJob(t.getAttribute("data-ejyes")); return; }
    if (t.hasAttribute("data-emore")) { state.shown += 12; draw(); return; }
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
      if (sample()) { t.textContent = "Sample: nothing is saved."; return; }
      if (!state.allArm) { state.allArm = setTimeout(function () { state.allArm = 0; if (state.sub === "review") draw(); }, 4000); draw(); return; }
      clearTimeout(state.allArm); approveAll(); return;
    }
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
      t.disabled = true;
      post("undo", { id: uid }).then(function (res) {
        if (res && res.s === 200 && res.j && res.j.ok) { delete state.decided[uid]; patch(uid); return; }
        showErr(uid, (res && res.j && res.j.error) || "Couldn't undo.");
        t.disabled = false;
      }, function () { showErr(uid, "No connection. Nothing changed."); t.disabled = false; });
    }
  });
  /* Make: every pick draws Make again (the folding, the greyed songs, the bar); the real inputs stay the controls */
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (!(t.closest && t.closest("#edMake")) || !state.overview) return;
    var mk = state.mk || (state.mk = {});
    if (t.name === "couple") pick(state.overview, mk, "couple", t.checked);
    else if (t.name === "lang") mk.lang = t.value;
    else if (/^(mood|song|genre|style|look|caption|model)$/.test(t.name)) { choose(state.overview, mk, t.name, t.value, state.mkKeys); tap(); }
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
    if (!f || f.id !== "edMake") return;
    ev.preventDefault();
    var ov = state.overview, mk = state.mk || (state.mk = {});
    if (!ov || state.mkBusy) return;
    var m = makeModel(ov, mk);
    /* the button said what's missing: it opens that section instead of sending */
    if (m.missing) {
      var key = !m.mood ? "mood" : !m.song ? "song" : !m.genre ? "genre" : "style";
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
        state.mkMsg = { ok: "Asked for " + body.n + (body.n === 1 ? " edit" : " edits") + ". " + res.j.job.words + "." };
        try { localStorage.setItem(LAST_KEY, JSON.stringify({ mood: body.mood, song: body.song, genre: body.genre, style: body.editStyle, look: body.look, caption: body.caption, couple: body.couple, n: body.n, model: body.model, lang: body.lang, summary: m.summary })); } catch (e) {}
        if (state.overview && state.overview.jobs) state.overview.jobs.unshift(res.j.job);
        redrawMake();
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
      if (state.sub === "jobs") draw();
    }
    if (sample()) { state.jcancel = ""; shownErr("Sample: nothing is saved."); return; }
    state.jcancel = ""; state.jbusy = id; state.jerr = null; if (state.sub === "jobs") draw();
    post("cancel", { job: id }).then(function (res) {
      if (res && res.s === 200 && res.j && res.j.ok && res.j.job) {
        state.jbusy = "";
        var jobs = (state.overview && state.overview.jobs) || [];
        for (var i = 0; i < jobs.length; i++) if (jobs[i].id === id) jobs[i] = res.j.job;
        if (state.sub === "jobs") draw();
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
        if (state.sub === "jobs") draw();
      }, function () {});
    }, 2000);
  }
  /* Review: once a minute while it is on screen, look for new edits (offered, never drawn in by themselves) */
  setInterval(checkNew, 60000);
  document.addEventListener("hq:ws", applyTab);
  document.addEventListener("hq:refreshed", function () { if (inFarm() && state.tab === "edits" && state.sub !== "review") loadSub(); });
  /* behind another tab or app: the videos stop. Back in front on Review: what is on screen plays again
     (30 Nov 2026: they used to stay stopped until the list was drawn again) */
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { stopVideos(); return; }
    var body = $("editsBody");
    if (body && shown() && state.sub === "review" && !observer) watchVideos(body);
  });

  try { state.tab = localStorage.getItem(TAB_KEY) === "farm" ? "farm" : "edits"; } catch (e) {}
  try { var s = localStorage.getItem(SUB_KEY); if (/^(review|ready|make|jobs)$/.test(s || "")) state.sub = s; } catch (e) {}
  window.HQEdits = { apply: applyTab, state: function () { return state; },
    /* Make's rules, for the tests (tests/edits-make.test.mjs) */
    makeModel: makeModel, makeBody: makeBody, pick: pick, choose: choose, fromLast: fromLast, focusKey: focusKey,
    makeHtml: function (ov, mk) { if (mk) state.mk = mk; state.overview = ov; return makeHtml(ov); },
    jobsHtml: function (ov) { state.overview = ov; return jobsHtml(ov); } };
  applyTab();
})();
