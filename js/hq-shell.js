/* BADSCANDAL HQ · the shell (11 Nov 2026, Step 0 of the new look): tabs with their own address
   (#today, #songs, … — the back button works), the bottom bar on phones (Home, Upcoming, Team,
   Songs, More) and the left rail on desktop, the More sheet, and the refresh button. The last tab is
   remembered on this device. The data itself is js/hq.js + js/hq-pages.js + js/hq-staff.js.
   Messages (the staff desk, 11 Nov 2026) is the tenth tab: in the rail, and in More on phones. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* 25 Nov 2026 (Luke: "messages section is pointless"): Messages is no longer a tab. What waits on him is
     on Needs you, and so is "You answered". #messages and #messages/<id> (push alerts, old links) land there. */
  /* 29 Nov 2026 (Luke): Needs you is Home (its id stays "today", so #today and every link keep working), and
     the Growth & Fans tab is gone: its follower cards are on Home. */
  /* 29 Nov 2026 (Luke: "ads and pages should be the same"): the Ads tab is gone. What the ads cost is on Pages
     (per song, then the month's spend at the bottom), and #ads opens Pages. */
  var TABS = ["today", "songs", "pages", "profiles", "releases", "team"];
  /* pages and profiles sit behind More on the phone; releases and team are on the bar (18 Nov 2026). 24 Nov 2026
     (Luke): Rights and Money are gone, and Songs takes Money's place on the bar. The desktop rail lists every tab. */
  var MORE = ["pages", "profiles"];
  /* addresses that moved. 29 Nov 2026: #growth, #growth/<anything> and #fans (old links, bookmarks, a kept
     "last tab") open Home: route() looks at the first part of the address only, so a deeper one lands too. */
  /* 24 Nov 2026: #rights and #money (removed) land on Home, and #disputes on Songs' disputes */
  /* 29 Nov 2026: #ads and #ads/<anything> open Pages, and so does a kept "last tab" of ads */
  var ALIAS = { growth: "today", fans: "today", ads: "pages", rights: "today", money: "today", disputes: "songs/disputes", messages: "today" };
  var KEY = "bs_hq_tab";

  function tabFromHash() {
    var t = (location.hash || "").replace(/^#/, "").split("/")[0];
    return TABS.indexOf(t) >= 0 ? t : "";
  }
  /* #songs/touchme -> the Touch Me card, #team/nova -> Nova's card, #messages/<id> -> that message
     (it may still be loading: try again for a few seconds). A plain jump: the page no longer
     smooth-scrolls, and scroll-padding-top (hq.html) keeps the card clear of the header, so there is
     no second scrollBy to cancel the first. */
  function subFromHash() { var p = (location.hash || "").replace(/^#/, "").split("/"); return p[1] ? decodeURIComponent(p[1]).replace(/[^a-z0-9-]/gi, "") : ""; }
  function focusSub(tab, sub, tries) {
    var el = sub && (document.getElementById((tab === "songs" ? "song-" : tab + "-") + sub) || (sub === "disputes" ? document.getElementById("disputeList") : null));
    /* 24 Nov 2026: a card inside a folded part (#profiles/<id> -> Every platform) opens that part first */
    var fold = el && el.parentNode && el.parentNode.closest ? el.parentNode.closest("details") : null;
    if (fold && !fold.open) fold.open = true;
    if (el) { if (el.tagName === "DETAILS") el.open = true; el.scrollIntoView({ block: "start" }); el.classList.add("pulse"); setTimeout(function () { el.classList.remove("pulse"); }, 1600); return; }
    if (sub && (tries || 0) < 20) setTimeout(function () { focusSub(tab, sub, (tries || 0) + 1); }, 300);
  }
  function show(tab) {
    var wsOn = document.body.classList.contains("ws-on");
    TABS.forEach(function (t) { var v = $(t); if (v) v.hidden = wsOn || t !== tab; });
    var ws = $("workspace"); if (ws) ws.hidden = !wsOn;
    [].forEach.call(document.querySelectorAll("[data-tab]"), function (a) {
      if (a.getAttribute("data-tab") === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    $("moreBtn").classList.toggle("on", MORE.indexOf(tab) >= 0);
    /* 26 Nov 2026: the page knows its tab (the date range hides on Upcoming, Team and Profiles: it changes nothing there) */
    document.body.setAttribute("data-view", tab);
    document.body.classList.remove("hdr-hide");
    try { localStorage.setItem(KEY, tab); } catch (e) {}
    closeMore(); closeHealth();
    window.scrollTo(0, 0);
    focusSub(tab, subFromHash());
    /* the chart in Pages measures itself: redraw once it is visible */
    if (tab === "pages") window.dispatchEvent(new Event("resize"));
    /* 28 Nov 2026 (Luke: "modern and cool"): the view eases in and the nav pill slides to it (js/hq-motion.js).
       After the jump to a deep link above, so the jump is measured with nothing moving. Not while another
       workspace covers the tabs. */
    var M = window.HQMotion;
    if (M && M.enter && !wsOn) M.enter($(tab));
  }
  function route() {
    var moved = ALIAS[(location.hash || "").replace(/^#/, "").split("/")[0]];
    if (moved) history.replaceState(null, "", location.pathname + location.search + "#" + moved);
    var t = tabFromHash();
    if (!t) {
      var last = "today";
      try { last = localStorage.getItem(KEY) || "today"; } catch (e) {}
      if (ALIAS[last]) last = ALIAS[last]; /* a tab that moved since this device last opened HQ */
      if (TABS.indexOf(last) < 0) last = "today";
      history.replaceState(null, "", location.pathname + location.search + "#" + last);
      t = last;
    }
    show(t);
  }
  window.addEventListener("hashchange", route);
  /* 26 Nov 2026 (Luke's review: the header and the bar took about a third of the phone's screen): on the phone the
     header slides away while scrolling down past 150px and comes back on any scroll up (CSS: body.hdr-hide, no
     slide with reduced motion). Not while a field is being typed in, the More sheet is open, or near the top. */
  var lastY = 0, ticking = false, HIDE_AFTER = 150;
  function onScroll() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset || 0, b = document.body, dy = y - lastY;
    var typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (y <= HIDE_AFTER || dy < 0 || b.classList.contains("more-open")) b.classList.remove("hdr-hide");
    else if (dy > 4 && !typing && window.matchMedia && window.matchMedia("(max-width: 899px)").matches) b.classList.add("hdr-hide");
    if (Math.abs(dy) > 4 || y <= HIDE_AFTER) lastY = y;
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; (window.requestAnimationFrame || setTimeout)(onScroll); } }, { passive: true });
  /* a deep link opened from scratch (#songs/touchme, #team/nova…) jumps before the numbers
     above it have loaded, and they then push it out of view: once HQ's first load is in, jump again */
  var firstLoad = true;
  document.addEventListener("hq:refreshed", function () {
    if (!firstLoad) return;
    firstLoad = false;
    var tab = tabFromHash(), sub = subFromHash();
    var el = tab && sub && document.getElementById((tab === "songs" ? "song-" : tab + "-") + sub);
    if (el) el.scrollIntoView({ block: "start" });
  });

  /* More (phones) */
  /* A1 (17 Nov 2026): the sheet used to cover the bar, with Log out exactly where the More button was, so a
     second tap on More ("close it") logged Luke out. Now the bar stays on top while the sheet is open
     (body.more-open), the sheet's items end above it, and More closes it again. */
  function openMore() { $("moreSheet").hidden = false; $("scrim").hidden = false; document.body.classList.add("more-open"); $("moreBtn").setAttribute("aria-expanded", "true"); var a = $("moreSheet").querySelector("a"); if (a) a.focus(); }
  function closeMore() { $("moreSheet").hidden = true; $("scrim").hidden = true; document.body.classList.remove("more-open"); $("moreBtn").setAttribute("aria-expanded", "false"); }
  $("nav").addEventListener("click", function (ev) { var a = ev.target.closest && ev.target.closest("a[data-tab]"); if (a && !$("moreSheet").hidden) closeMore(); });

  /* A1 (17 Nov 2026): the space under every page on phones follows the bottom bar's REAL height and place
     (--navpad, HQLib.navPad), so the bar never covers the end of a page whatever the phone, the text size or
     the app around it. The CSS keeps its fixed 112 px as the least. Desktop's rail: 0. */
  var L = window.HQLib;
  function sizeNav() {
    var n = $("nav"); if (!n || !L) return;
    var vv = window.visualViewport;
    var vh = vv ? Math.round(vv.height + vv.offsetTop) : window.innerHeight;
    var r = n.getBoundingClientRect();
    var bar = r.height > 0 && r.width > window.innerWidth / 2 && r.bottom > vh - 80; /* the phone's bar, not the rail */
    /* +36: the pill floats above the bottom edge, and its shadow was still covering the last card */
    document.documentElement.style.setProperty("--navpad", (bar ? L.navPad(r, vh) + 36 : 0) + "px");
  }
  window.addEventListener("resize", sizeNav);
  window.addEventListener("orientationchange", sizeNav);
  window.addEventListener("pageshow", sizeNav);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", sizeNav);
  if (window.ResizeObserver) try { new ResizeObserver(sizeNav).observe($("nav")); } catch (e) {}
  document.addEventListener("hq:refreshed", sizeNav);
  sizeNav();
  $("moreBtn").addEventListener("click", function () { if ($("moreSheet").hidden) openMore(); else closeMore(); });
  $("scrim").addEventListener("click", closeMore);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !$("moreSheet").hidden) { closeMore(); $("moreBtn").focus(); } });
  $("logout2").addEventListener("click", function () { closeMore(); $("logout").click(); });

  /* Data health panel */
  function openHealth() { closeMore(); $("healthSheet").hidden = false; $("scrim").hidden = false; $("healthBtn").setAttribute("aria-expanded", "true"); $("healthRefresh").focus(); }
  function closeHealth() { if ($("healthSheet").hidden) return; $("healthSheet").hidden = true; $("scrim").hidden = true; $("healthBtn").setAttribute("aria-expanded", "false"); }
  $("healthBtn").addEventListener("click", function () { if ($("healthSheet").hidden) openHealth(); else closeHealth(); });
  $("scrim").addEventListener("click", closeHealth);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !$("healthSheet").hidden) { closeHealth(); $("healthBtn").focus(); } });
  $("healthRefresh").addEventListener("click", function () { $("refresh").click(); });
  /* "Needs attention" items about the Meta key open this panel instead of a tab */
  document.addEventListener("click", function (ev) { var a = ev.target.closest && ev.target.closest("[data-health]"); if (a) { ev.preventDefault(); openHealth(); } });

  /* refresh: spins until every answer is back */
  /* 28 Nov 2026 (motion): the line at the top runs with it (HQMotion.busy), and the icon finishes the turn it is
     on instead of snapping back to the start (each turn eases in and out in the CSS; 950ms is one turn and a bit,
     for a browser that never says a turn ended). */
  $("refresh").addEventListener("click", function () {
    var b = $("refresh"), M = window.HQMotion;
    if (b.classList.contains("spin") || !window.HQ || !window.HQ.refresh) return;
    b.classList.add("spin");
    if (M && M.busy) M.busy(true);
    var stop = function () {
      if (M && M.busy) M.busy(false);
      var svg = b.querySelector && b.querySelector("svg"), ended = false;
      var end = function () {
        if (ended) return;
        ended = true;
        b.classList.remove("spin");
        if (svg && svg.removeEventListener) svg.removeEventListener("animationiteration", end);
      };
      if (svg && svg.addEventListener) { svg.addEventListener("animationiteration", end); setTimeout(end, 950); } else end();
    };
    window.HQ.refresh().then(stop, stop);
  });

  window.HQShell = { show: show };
  route();

  /* Installable on the home screen (hq.webmanifest) and opens without signal: hq-sw.js keeps a copy
     of this page and its scripts (never the numbers: those come from this device's last good copy). */
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/hq-sw.js", { scope: "/hq" }).catch(function () {}); });
  }
})();
