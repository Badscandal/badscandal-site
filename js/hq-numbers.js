/* BADSCANDAL HQ · motion: numbers and moments (28 Nov 2026). Rolling numbers, charts that draw in, the
   Release Radar flip, the Upcoming bar filling, the disputes stage line, release day.
   Spec: docs/superpowers/specs/2026-11-28-hq-motion-design.md

   This file is the rolling numbers. Everything else on that list is CSS (hq.html, the MOTION B block) on markup
   the drawing code already makes (js/hq-chart.js, js/hq-staff.js trackHtml / chipsHtml / relCard, HQLib's
   dispute card): those entrances play only under `.view.m-enter`, the class js/hq-motion.js puts on a tab for a
   second when it is shown, so the 5-minute refresh and a board reload never replay them.

   Rolling numbers (28 Nov 2026, Luke: "modern and cool"): the big numbers (the follower totals, Home's headline
   "2 questions · 5 notifications" (29 Nov 2026; it was "11 need you · 9 to check"), every .big tile) roll like an
   odometer the FIRST time they are on screen and whenever their value changes. The rules that keep it honest:
   - Words and formatting are never touched. Each digit becomes a column (HQLib.odoPlan says where it starts and
     ends); the digit itself stays real text and the strip of 0-9 it rolls through is CSS (::before), so
     textContent, copy and tests still read the plain number.
   - Screen readers get the plain value: aria-label on the wrapper, every column aria-hidden.
   - A redraw with the same value does nothing: the page redraws innerHTML all the time (autorefresh, a board
     reload, opening a card), so the last value shown is remembered per place on the page, not on the element.
   - Only what is on screen rolls: a number on a hidden tab keeps its roll for when the tab is shown.
   - When the roll has landed the wrapper is taken away again: the page is exactly as it was drawn.
   No MutationObserver: the shell says when a tab is shown (hq:view), HQ says when numbers landed (hq:refreshed),
   and the code that draws numbers asks for a scan in the same pass (js/hq.js drawSheet / drawOverview,
   js/hq-pages.js show, js/hq-phone.js drawHome), so a number is never seen standing still first and never
   rolls minutes after it changed. */
(function (g) {
  "use strict";
  var doc = g.document;
  /* the numbers that roll: every big number on a tab, and Home's headline */
  var SEL = ".view .big, .view .pulse-n";
  var ROLL_MS = 900, STEP_MS = 30;
  var seen = {}; /* place on the page -> { text, nodes: the direct text it held } */

  function lib() { return g.HQLib || null; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /* where this number lives: its own id, else the nearest thing with an id and its place among that thing's
     numbers. A redraw makes new elements; the place stays. */
  function keyOf(el) {
    if (el.id) return "#" + el.id;
    var p = el.parentNode, hops = 0;
    while (p && !p.id && hops++ < 40) p = p.parentNode;
    if (!p || !p.id || !p.querySelectorAll) return "";
    var list = p.querySelectorAll(SEL);
    for (var i = 0; i < list.length; i++) if (list[i] === el) return "#" + p.id + "/" + i;
    return "";
  }
  function onScreen(el) {
    var view = el.closest ? el.closest(".view") : null;
    if (view && view.hidden) return false;
    return el.offsetParent !== null; /* null = inside something not drawn (a hidden tab, the login screen) */
  }
  function textKids(el) {
    var out = [], kids = el.childNodes || [];
    for (var i = 0; i < kids.length; i++) if (kids[i].nodeType === 3) out.push(kids[i]);
    return out;
  }
  /* -> true when a roll started. Rolls only the element's own text (a unit in <small>, "not reported" in its
     span are left alone). */
  function roll(el) {
    var L = lib();
    if (!el || !doc || !L || !L.odoPlan || !el.getAttribute) return false;
    var text = el.textContent;
    if (!/\d/.test(text || "")) return false; /* a dash, a placeholder: not marked, the real number still rolls */
    var held = el.getAttribute("data-odo");
    if (held === text) return false; /* this element already shows this value */
    var key = keyOf(el), was = key ? seen[key] : null;
    var kids = textKids(el), now = kids.map(function (n) { return n.nodeValue; });
    el.setAttribute("data-odo", text);
    if (key) seen[key] = { text: text, nodes: now };
    if (held == null && was && was.text === text) return false; /* redrawn in the same place with the same value */
    var before = was && was.nodes && was.nodes.length === now.length ? was.nodes : null;
    if (held != null && !before && kids.length === 1) before = [held];
    var started = false;
    kids.forEach(function (node, k) {
      var value = node.nodeValue;
      if (!/\d/.test(value)) return;
      var plan = L.odoPlan(before ? before[k] : undefined, value), far = 0, moves = false;
      var html = plan.map(function (p) {
        if (!p.digit) return esc(p.d);
        if (p.from !== p.to) { moves = true; if (p.i > far) far = p.i; }
        return '<span class="odo-d" aria-hidden="true" style="--from:' + p.from + ";--to:" + p.to + ";--i:" + p.i + '">' + p.d + "</span>";
      }).join("");
      if (!moves) return;
      var wrap = doc.createElement("span");
      wrap.className = "odo";
      /* role=img: the label is read as one thing ("4,361"), and the columns under it are not read at all */
      wrap.setAttribute("role", "img");
      wrap.setAttribute("aria-label", value.replace(/\s+/g, " ").trim());
      wrap.innerHTML = html;
      el.replaceChild(wrap, node);
      void wrap.offsetWidth; /* the columns are laid out at their start before they are told to go */
      wrap.className = "odo go";
      started = true;
      /* landed: the wrapper goes and the plain text is back, exactly as it was drawn */
      g.setTimeout(function () {
        if (wrap.parentNode) wrap.parentNode.replaceChild(doc.createTextNode(value), wrap);
      }, ROLL_MS + far * STEP_MS + 120);
    });
    return started;
  }
  /* roll every number under root (default: the page) that is on screen. -> how many started */
  function scan(root) {
    if (!doc) return 0;
    var from = root && root.querySelectorAll ? root : doc, n = 0, list;
    try { list = from.querySelectorAll(SEL); } catch (e) { return 0; }
    for (var i = 0; i < list.length; i++) {
      try { if (onScreen(list[i]) && roll(list[i])) n++; } catch (e) {}
    }
    return n;
  }
  function soon() { g.setTimeout(function () { scan(); }, 0); }

  if (doc && doc.addEventListener) {
    /* a tab was shown (js/hq-motion.js, right after it adds m-enter): roll what is in it, now, so the number
       is never seen standing still first; and once more after anything else that listens has drawn */
    doc.addEventListener("hq:view", function (ev) { scan(ev && ev.detail && ev.detail.view); soon(); });
    /* an answer went through: "11 need you" ticks down once the page has redrawn */
    doc.addEventListener("hq:decided", soon);
    /* HQ's numbers landed. The tabs draw inside this same event, so this listener is added LAST (when the page
       is ready, after every script has added its own) and so runs after their draws. */
    var late = function () { doc.addEventListener("hq:refreshed", function () { scan(); soon(); }); };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", late); else late();
    /* no js/hq-motion.js (an old cached copy of the page): a tab change still rolls its numbers */
    if (g.addEventListener) g.addEventListener("hashchange", soon);
  }

  g.HQNumbers = { roll: roll, scan: scan };
})(typeof window !== "undefined" ? window : this);
