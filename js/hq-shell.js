/* BADSCANDAL HQ · the shell (11 Nov 2026, Step 0 of the new look): tabs with their own address
   (#today, #songs, … — the back button works), the bottom bar on phones and the left rail on desktop
   (the same five on both since 29 Nov 2026: Home, Songs, Pages, Team, Profiles; no More sheet), and
   the refresh button. The last tab is remembered on this device. The data itself is js/hq.js +
   js/hq-pages.js + js/hq-staff.js. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* 25 Nov 2026 (Luke: "messages section is pointless"): Messages is no longer a tab. What waits on him is
     on Needs you, and so is "You answered". #messages and #messages/<id> (push alerts, old links) land there. */
  /* 29 Nov 2026 (Luke): Needs you is Home (its id stays "today", so #today and every link keep working), and
     the Growth & Fans tab is gone: its follower cards are on Home. */
  /* 29 Nov 2026 (Luke: "ads and pages should be the same"): the Ads tab is gone. What the ads cost is on Pages
     (per song, then the month's spend at the bottom), and #ads opens Pages. */
  /* 29 Nov 2026 (Luke: "merge it and the upcoming section … call the page songs"): Upcoming is part of Songs, so
     there are five tabs and all five fit the phone's bar: the More button and its sheet are gone. */
  var TABS = ["today", "songs", "pages", "team", "profiles"];
  /* addresses that moved. 29 Nov 2026: #growth, #growth/<anything> and #fans (old links, bookmarks, a kept
     "last tab") open Home: route() looks at the first part of the address only, so a deeper one lands too. */
  /* 24 Nov 2026: #rights and #money (removed) land on Home, and #disputes on Songs' disputes */
  /* 29 Nov 2026: #ads and #ads/<anything> open Pages, and so does a kept "last tab" of ads */
  /* 29 Nov 2026 (Songs): #releases, #releases/<id> and #upcoming (old links, the bots' messages, the apps' "New
     release", a kept "last tab") open Songs, and a release's own address opens that song's page: route() keeps
     the part after the first "/" for those two (#releases/touchme -> #songs/touchme, #releases/new -> #songs/new).
     The disputes list is gone (a case is a line on its song's card): #disputes and #songs/disputes open Songs. */
  var ALIAS = { growth: "today", fans: "today", ads: "pages", rights: "today", money: "today", disputes: "songs", messages: "today", releases: "songs", upcoming: "songs" };
  var KEY = "bs_hq_tab";

  function tabFromHash() {
    var t = (location.hash || "").replace(/^#/, "").split("/")[0];
    return TABS.indexOf(t) >= 0 ? t : "";
  }
  /* #songs/touchme -> the Touch Me card, #team/nova -> Nova's card, #messages/<id> -> that message
     (it may still be loading: try again for a few seconds). A plain jump: the page no longer
     smooth-scrolls, and scroll-padding-top (hq.html) keeps the card clear of the header, so there is
     no second scrollBy to cancel the first. */
  var jump = 0;
  function subFromHash() {
    var p = (location.hash || "").split("/");
    try {
      var sub = decodeURIComponent(p[1] || "");
      return p[0] === "#today" && sub.indexOf("message-") === 0 ? sub : sub.replace(/[^a-z0-9-]/gi, "");
    } catch (e) { return ""; }
  }
  function specialTarget(tab, sub) {
    if (!tab || !sub) return null;
    if (tab === "today" && sub.indexOf("message-") === 0) {
      var key = "m:" + sub.slice(8);
      return [].find.call(document.querySelectorAll("#today .needcard[data-nk], #today .note[data-nk]"), function (node) {
        return node.getAttribute("data-nk") === key;
      });
    }
    return tab === "songs" ? $("song-" + sub) : null;
  }
  function focusSub(tab, sub, tries, token) {
    if (!sub || token !== jump || document.body.classList.contains("ws-on") || sub !== subFromHash()) return;
    /* 29 Nov 2026 (Songs): #songs/<id> is that song's page (js/hq-staff.js draws it; the tab was already scrolled
       to the top), so a card is only jumped to when it is on screen. A place on a tab is id="<tab>-<place>"
       (#songs/spotify, #pages/spend). */
    var el = specialTarget(tab, sub) || document.getElementById(tab + "-" + sub);
    if (el && tab === "songs" && !(el.getClientRects && el.getClientRects().length)) {
      if (el.id === "song-" + sub) return; /* the song's page is open: its card is not on screen */
      el = null;                           /* a place that is not shown yet (Spotify for Artists before the desk answers): try again */
    }
    /* 24 Nov 2026: a card inside a folded part (#profiles/<id> -> Every platform) opens that part first */
    var fold = el && el.parentNode && el.parentNode.closest ? el.parentNode.closest("details") : null;
    while (fold) {
      fold.open = true;
      fold = fold.parentNode && fold.parentNode.closest ? fold.parentNode.closest("details") : null;
    }
    if (el) { if (el.tagName === "DETAILS") el.open = true; el.scrollIntoView({ block: "start" }); el.classList.add("pulse"); setTimeout(function () { el.classList.remove("pulse"); }, 1600); return; }
    if (tries < 20) setTimeout(function () { focusSub(tab, sub, tries + 1, token); }, 300);
  }
  function show(tab) {
    var wsOn = document.body.classList.contains("ws-on");
    TABS.forEach(function (t) { var v = $(t); if (v) v.hidden = wsOn || t !== tab; });
    var ws = $("workspace"); if (ws) ws.hidden = !wsOn;
    [].forEach.call(document.querySelectorAll("[data-tab]"), function (a) {
      if (a.getAttribute("data-tab") === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    /* 26 Nov 2026: the page knows its tab (the date range hides on Upcoming, Team and Profiles: it changes nothing there) */
    document.body.setAttribute("data-view", tab);
    document.body.classList.remove("hdr-hide");
    try { localStorage.setItem(KEY, tab); } catch (e) {}
    closeHealth();
    window.scrollTo(0, 0);
    focusSub(tab, subFromHash(), 0, ++jump);
    /* the chart in Pages measures itself: redraw once it is visible */
    if (tab === "pages") window.dispatchEvent(new Event("resize"));
    /* 28 Nov 2026 (Luke: "modern and cool"): the view eases in and the nav pill slides to it (js/hq-motion.js).
       After the jump to a deep link above, so the jump is measured with nothing moving. Not while another
       workspace covers the tabs. */
    var M = window.HQMotion;
    if (M && M.enter && !wsOn) M.enter($(tab));
  }
  function route() {
    var parts = (location.hash || "").replace(/^#/, "").split("/"), moved = ALIAS[parts[0]];
    /* a release's old address keeps its song: #releases/<id> -> #songs/<id> */
    if (moved && /^(releases|upcoming)$/.test(parts[0]) && parts[1]) moved += "/" + parts.slice(1).join("/");
    if (!moved && parts[0] === "songs" && parts[1] === "disputes") moved = "songs";
    if (parts[0] === "messages" && parts[1]) moved += "/message-" + parts[1];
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
  // Only one router owns links. The workspace switch takes over while the desk is parked.
  var focused = document.body.dataset && /^(ads-)?content-farm$/.test(document.body.dataset.hqMode);
  if (!focused) window.addEventListener("hashchange", route);
  /* 26 Nov 2026 (Luke's review: the header and the bar took about a third of the phone's screen): on the phone the
     header slides away while scrolling down past 150px and comes back on any scroll up (CSS: body.hdr-hide, no
     slide with reduced motion). Not while a field is being typed in, or near the top. */
  var lastY = 0, ticking = false, HIDE_AFTER = 150;
  function onScroll() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset || 0, b = document.body, dy = y - lastY;
    var typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    /* 8 Dec 2026 (Liquid Glass): the header is clear at the very top and lifts off as glass once the page moves */
    b.classList.toggle("hq-scrolled", y > 6);
    if (y <= HIDE_AFTER || dy < 0) b.classList.remove("hdr-hide");
    else if (dy > 4 && !typing && window.matchMedia && window.matchMedia("(max-width: 899px)").matches) b.classList.add("hdr-hide");
    if (Math.abs(dy) > 4 || y <= HIDE_AFTER) lastY = y;
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; (window.requestAnimationFrame || setTimeout)(onScroll); } }, { passive: true });
  /* 8 Dec 2026 (Liquid Glass): with a mouse, the light on a glass panel follows the pointer. The panel under the
     pointer gets its place in --mx / --my and the class "lit" (hq.html draws the highlight); the one left loses it.
     Never on a touch screen, and one measure a frame at most. */
  var GLASS = ".t-card,.tile,.htile,.dcard,.edcard,.fmpage,.mpick,.wscard,.brief", lit = null, litEv = null;
  function light() {
    var e = litEv; litEv = null;
    var el = e && e.target && e.target.closest ? e.target.closest(GLASS) : null;
    if (lit && lit !== el && lit.classList) lit.classList.remove("lit");
    lit = el;
    if (!el || !el.getBoundingClientRect || !el.style) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty("--mx", Math.round(e.clientX - r.left) + "px");
    el.style.setProperty("--my", Math.round(e.clientY - r.top) + "px");
    el.classList.add("lit");
  }
  if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches && document.addEventListener) {
    document.addEventListener("pointermove", function (e) { var first = !litEv; litEv = e; if (first) (window.requestAnimationFrame || setTimeout)(light); }, { passive: true });
  }
  /* a deep link opened from scratch (#songs/touchme, #team/nova…) jumps before the numbers
     above it have loaded, and they then push it out of view: once HQ's first load is in, jump again */
  var firstLoad = true;
  document.addEventListener("hq:refreshed", function () {
    if (!firstLoad) return;
    firstLoad = false;
    var tab = tabFromHash(), sub = subFromHash();
    var el = tab && sub && (specialTarget(tab, sub) || $(tab + "-" + sub));
    if (el && el.getClientRects && el.getClientRects().length) el.scrollIntoView({ block: "start" });
  });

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
  /* 29 Nov 2026: the More sheet is gone, and Log out was in it on the phone (the rail's own button is desktop
     only). The phone's Log out is now at the foot of the "Where the numbers were read" panel. */
  if ($("logout2")) $("logout2").addEventListener("click", function () { closeHealth(); $("logout").click(); });

  /* Account controls are reachable on mobile from Ads as well as Farm Home. */
  var accountButton=$("adAccount"), backToAccount=null;
  function openHealth() {
    $("healthSheet").setAttribute("aria-modal", "true");
    $("healthSheet").hidden = false; $("scrim").hidden = false;
    $("healthBtn").setAttribute("aria-expanded", "true");
    if(accountButton)accountButton.setAttribute("aria-expanded","true");
    $("healthSheet").scrollTop = 0;
    ($("healthClose") || $("healthRefresh")).focus({ preventScroll: true });
  }
  function closeHealth() { if ($("healthSheet").hidden) return; $("healthSheet").hidden = true; $("scrim").hidden = true; $("healthBtn").setAttribute("aria-expanded", "false"); if(accountButton)accountButton.setAttribute("aria-expanded","false"); }
  $("healthBtn").addEventListener("click", function () {
    backToAccount=null;
    if ($("healthSheet").hidden) openHealth(); else closeHealth();
  });
  if(accountButton)accountButton.addEventListener("click",function(){
    backToAccount=accountButton;
    if($("healthSheet").hidden)openHealth();else dismissHealth();
  });
  function dismissHealth() {
    if ($("healthSheet").hidden) return;
    closeHealth();
    (backToAccount||$("healthBtn")).focus();
  }
  if ($("healthClose")) $("healthClose").addEventListener("click", dismissHealth);
  $("scrim").addEventListener("click", dismissHealth);
  document.addEventListener("keydown", function (ev) {
    if (ev.defaultPrevented || ev.isComposing) return;
    if (ev.key === "Escape") { dismissHealth(); return; }
    if (ev.key !== "Tab") return;
    var sheet = [$("peopleSheet"), $("detailSheet"), $("healthSheet")].filter(function (el) { return el && !el.hidden; })[0];
    if (!sheet) return;
    var stops = [].filter.call(sheet.querySelectorAll("a[href],button,input,textarea,select,summary,[tabindex]"), function (el) {
      return !el.disabled && el.tabIndex >= 0 && el.getClientRects().length;
    });
    if (!stops.length) return;
    var i = stops.indexOf(document.activeElement);
    if (i < 0 || (ev.shiftKey ? i === 0 : i === stops.length - 1)) {
      ev.preventDefault();
      stops[ev.shiftKey ? stops.length - 1 : 0].focus();
    }
  });
  document.addEventListener("hq:login", function () { jump++; closeHealth(); });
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

  /* Remember whether a tab was actually requested before route() fills in
     a missing hash. Refreshing a workspace should stay in that workspace. */
  var linked = !!(tabFromHash() || ALIAS[(location.hash || "").slice(1).split("/")[0]]);
  try { if (history.state && history.state.hqWorkspaceHash === location.hash) linked = false; } catch (e) {}
  window.HQShell = { show: show, linked: linked, tabFromHash: tabFromHash };
  if (!focused) route();

  /* Installable on the home screen (hq.webmanifest) and opens without signal: hq-sw.js keeps a copy
     of this page and its scripts (never the numbers: those come from this device's last good copy). */
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/hq-sw.js", { scope: "/hq" }).catch(function () {}); });
  }
})();
