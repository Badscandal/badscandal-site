/* BADSCANDAL HQ · motion: look and feel (28 Nov 2026, Luke: "make it look modern and cool").
   Tab entrances, the sliding nav pill, press feedback, cards rising in, loading, and the answered-card
   check. HQ has NO reduced-motion fallbacks by Luke's decision (only he and Lilian use it).
   Spec: docs/superpowers/specs/2026-11-28-hq-motion-design.md

   The contract js/hq-numbers.js (and anything else that animates on HQ) builds on:
     window.HQMotion = { enter(viewEl), done(cardEl) -> Promise, busy(on) }
     - enter(view): class "m-enter" on that .view for 1000ms, then off. js/hq-shell.js calls it for the tab it
       shows, js/hq.js when the shell first shows, and this file once more when HQ's first numbers are in (the
       first hq:landed, which is the first answer drawn, or the first hq:refreshed if none was heard: 30 Nov
       2026). EVERY entrance rule in hq.html sits under .view.m-enter, so a redraw of the numbers
       (the 5-minute refresh, HQStaff.reload()) can never replay one.
     - right after the class is on, document hears the CustomEvent "hq:view" with detail { tab, view, again }.
       again = true when that view was already on screen and had its entrance (the first numbers landing on a
       page that drew this device's kept copy): the cards do not rise a second time.
     - done(card): the check draws on the card, the card folds away, and the promise is kept (660ms): the
       caller redraws THEN. done(null) is kept at once.
     - busy(on): body.hq-busy while a refresh runs (the line at the top); off within 400ms of busy(false).
   All the looks are CSS, in hq.html between the MOTION A markers. This file only says when. */
(function () {
  "use strict";
  var W = window, D = document;
  var ENTER_MS = 1000;   /* how long m-enter stays on a view */
  var STAGGER = 8;       /* the first 8 blocks rise 40ms apart (the CSS reads --i); the rest of the first screen rises with the 8th */
  var CHECK_MS = 400;    /* an answered card: the check has this long to itself ... */
  var DONE_MS = 660;     /* ... then the fold; done() is kept here, so the redraw starts within 700ms */
  var BUSY_END_MS = 380; /* the line's run to the end and its fade */

  function fire(name, detail) { try { D.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {} }
  function onScreen(el) { try { return !!el && !el.hidden && el.getClientRects().length > 0; } catch (e) { return false; } }

  /* ---------- a view comes in ---------- */
  var enterTimer = null, entered = null, lastView = null, lastPlayed = false, lastFull = false, marked = [], watch = null;

  /* The things that rise are the view's own blocks: a card, a title, a list. A plain <div> that only holds
     cards (#phoneHome, .pgrid, .relgrid, #dutyList...) is opened up, two levels at most, so its cards rise one
     by one and not as one slab. Read off the page as it is drawn: no list of ids to keep in step. */
  var SOLID_TAG = /^(ARTICLE|SECTION|DETAILS|FORM|TABLE|HEADER)$/, SOLID_CLASS = /(^|\s)(tile|t-card|htile|dcard|wallet)(\s|$)/;
  function solid(el) { return SOLID_TAG.test(el.tagName) || SOLID_CLASS.test(String(el.className || "")); }
  function blocks(view) {
    var out = [];
    (function walk(el, depth) {
      for (var c = el.firstElementChild; c && out.length < 120; c = c.nextElementSibling) {
        if (c.hidden) continue;
        var kids = c.children ? c.children.length : 0, open = false, k;
        if (c.tagName === "DIV" && !solid(c) && depth < 2 && kids) {
          open = kids >= 4;
          for (k = c.firstElementChild; k && !open; k = k.nextElementSibling) open = solid(k);
        }
        if (open) walk(c, depth + 1); else out.push(c);
      }
    })(view, 0);
    return out;
  }
  /* the phone's bar floats over the bottom of the page (--navpad, js/hq-shell.js): a card behind it is not on
     screen yet, so the first screen ends above it and the scroll reveal waits until a card clears it */
  function barInset() {
    try { var v = parseFloat(W.getComputedStyle(D.documentElement).getPropertyValue("--navpad")); return v > 40 ? Math.round(v - 40) : 0; } catch (e) { return 0; }
  }
  function unmark() {
    marked.forEach(function (el) { el.classList.remove("m-i"); el.style.removeProperty("--i"); });
    marked = [];
    if (watch) { try { watch.disconnect(); } catch (e) {} watch = null; }
  }
  /* cards further down rise as they scroll into view, once each. No IntersectionObserver: they are simply
     there (nothing is ever hidden waiting for this). The class comes off again, so a tab that is hidden and
     shown later has nothing left to replay. */
  function reveal(list, inset) {
    if (!list.length || typeof W.IntersectionObserver !== "function") return;
    var io = new W.IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        try { io.unobserve(el); } catch (e) {}
        el.classList.add("m-rise");
        setTimeout(function () { el.classList.remove("m-rise"); }, 600);
      });
    }, { rootMargin: "0px 0px -" + inset + "px 0px" });
    list.forEach(function (el) { io.observe(el); });
    watch = io;
  }
  function mark(view, flat) {
    var inset = barInset(), fold = (W.innerHeight || 800) - inset, n = 0, below = [];
    blocks(view).forEach(function (el) {
      var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!r || !(r.height > 0)) return; /* not drawn, or empty: it takes no place in the queue */
      if (r.top >= fold) { below.push(el); return; }
      el.style.setProperty("--i", String(Math.min(n, STAGGER - 1)));
      el.classList.add("m-i");
      marked.push(el);
      n++;
    });
    if (!flat) reveal(below, inset);
  }
  /* #songs/touchme, #team/nova: the page jumps to a card. A card that is still rising when the jump is
     measured lands 10px out, so on a deep link the cards only fade (m-flat) and nothing is revealed on scroll. */
  function deepLink() { try { return /^#[a-z]+\/./i.test(String(W.location.hash || "")); } catch (e) { return false; } }

  function enter(view) {
    if (!view || !view.classList) return;
    var shown = onScreen(view);
    /* the same view, already on screen with its entrance behind it: this is the numbers landing, not a tab change */
    var again = view === lastView && lastPlayed;
    var flat = deepLink();
    lastView = view; lastPlayed = shown || again;
    /* 28 Nov 2026: was the view already drawn (this device's kept copy) or still placeholders? */
    if (!again) lastFull = shown && !view.querySelector(".ph");
    clearTimeout(enterTimer);
    if (entered && entered !== view) { entered.classList.remove("m-enter"); entered.classList.remove("m-flat"); }
    if (!again) unmark();
    view.classList.add("m-enter");
    if (flat) view.classList.add("m-flat"); else view.classList.remove("m-flat");
    entered = view;
    if (shown && !again) { try { mark(view, flat); } catch (e) {} }
    enterTimer = setTimeout(function () {
      view.classList.remove("m-enter"); view.classList.remove("m-flat");
      /* the marks go with it; the scroll watch stays until the next view comes in */
      marked.forEach(function (el) { el.classList.remove("m-i"); el.style.removeProperty("--i"); });
      marked = [];
      if (entered === view) entered = null;
    }, ENTER_MS);
    fire("hq:view", { tab: view.id || "", view: view, again: again });
  }
  /* HQ's first numbers are in: the view on screen gets m-enter once more (charts draw, numbers roll). A
     refresh that ended on the login form does not count: the next one does. */
  var firstData = true;
  function firstNumbers() {
    if (!firstData) return;
    var v = D.querySelector(".view:not([hidden])");
    if (!onScreen(v)) return;
    firstData = false;
    /* 28 Nov 2026 (integration): the view came in already drawn from the kept copy and had its entrance: the
       fresh numbers are a redraw, so the charts don't draw in a second time (a changed number still rolls:
       js/hq-numbers.js hears hq:refreshed itself). Only a view that opened on placeholders enters again. */
    if (v === lastView && lastPlayed && lastFull) return;
    enter(v);
  }
  D.addEventListener("hq:refreshed", function () { placePill(); firstNumbers(); });
  /* 30 Nov 2026 (speed): js/hq.js now draws each answer the moment it lands and says "hq:landed" each time. The
     view enters again at the FIRST of them (its charts draw, its numbers roll, as that answer is drawn). The
     answers after it are redraws, so nothing is played twice when the last one is in. */
  D.addEventListener("hq:landed", firstNumbers);

  /* ---------- the nav pill slides ---------- */
  /* One <i class="nav-ind"> in the nav, moved under the current item with a transform (and given its size).
     On the phone's bar it slides sideways, on the desktop rail down the list. Until it is placed the old per-item
     pill stays (.has-ind). 29 Nov 2026 (Songs): the same five tabs are on the bar and the rail, so there is no
     More button left to light for a tab behind it. */
  var pillOn = false;
  function placePill() {
    var nav = D.getElementById("nav");
    var ind = nav && nav.querySelector(".nav-ind");
    if (!ind) return;
    var cur = nav.querySelector('[aria-current="page"]');
    if (!cur || !(cur.offsetWidth > 0)) { ind.style.opacity = "0"; nav.classList.remove("has-ind"); pillOn = false; return; }
    var first = !pillOn;
    if (first) ind.style.transition = "none"; /* the first place is a jump: it never flies in from the corner */
    ind.style.width = cur.offsetWidth + "px";
    ind.style.height = cur.offsetHeight + "px";
    ind.style.transform = "translateX(" + cur.offsetLeft + "px) translateY(" + cur.offsetTop + "px)";
    try { ind.style.borderRadius = W.getComputedStyle(cur).borderRadius || ""; } catch (e) {}
    ind.style.opacity = "1";
    nav.classList.add("has-ind");
    if (first) { void ind.offsetWidth; ind.style.transition = ""; pillOn = true; }
  }
  D.addEventListener("hq:view", placePill);
  ["resize", "orientationchange", "pageshow", "load"].forEach(function (t) { W.addEventListener(t, placePill); });
  try { if (W.ResizeObserver && D.getElementById("nav")) new W.ResizeObserver(placePill).observe(D.getElementById("nav")); } catch (e) {}

  /* ---------- press feedback ---------- */
  /* the shrink is CSS (:active). iPhone Safari only shows :active once something on the page listens for a touch. */
  try { D.addEventListener("touchstart", function () {}, { passive: true }); } catch (e) {}

  /* ---------- a refresh runs: the line at the top ---------- */
  var busyEnd = null;
  function busy(on) {
    var b = D.body;
    if (!b || !b.classList) return;
    if (on) {
      /* a new refresh while the last line is still finishing: a clean line from the start */
      if (busyEnd) { clearTimeout(busyEnd); busyEnd = null; b.classList.remove("hq-busy"); b.classList.remove("hq-busy-end"); void b.offsetWidth; }
      b.classList.add("hq-busy");
      return;
    }
    if (busyEnd || !b.classList.contains("hq-busy")) return; /* said twice (the button and js/hq.js): once is enough */
    b.classList.add("hq-busy-end");
    busyEnd = setTimeout(function () { busyEnd = null; b.classList.remove("hq-busy"); b.classList.remove("hq-busy-end"); }, BUSY_END_MS);
  }

  /* ---------- an answered card: the check, then the fold ---------- */
  var CHECK = '<span class="m-check" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><path pathLength="1" d="M15 24.5l6.5 6.5L33.5 18"/></svg></span>';
  function done(card) {
    return new Promise(function (keep) {
      if (!card || !card.classList) { keep(); return; }
      try {
        if (card.insertAdjacentHTML) card.insertAdjacentHTML("beforeend", CHECK);
        card.classList.add("m-done");
      } catch (e) { keep(); return; }
      setTimeout(function () {
        try {
          /* the fold needs a height to start from; this is the one place on HQ where a height moves */
          var h = card.getBoundingClientRect ? card.getBoundingClientRect().height : card.offsetHeight;
          card.style.boxSizing = "border-box";
          card.style.height = Math.round(h || 0) + "px";
          card.style.overflow = "hidden";
          void card.offsetHeight;
          card.classList.add("m-collapse");
        } catch (e) {}
      }, CHECK_MS);
      setTimeout(keep, DONE_MS);
    });
  }

  W.HQMotion = { enter: enter, done: done, busy: busy };
})();
