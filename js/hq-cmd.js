/* BADSCANDAL HQ · Search (the HQ redesign, 12 Nov 2026). One bar that jumps anywhere: a tab, a song, a
   bot, a release, a message waiting on Luke, or an action (New song, Refresh, Data health, Copy today's
   summary). Open it with ⌘K / Ctrl+K, "/" (when not typing), or the magnifier in the header. Built only
   from what the page already loaded (HQStaff.board(), HQ.songIndex()); it never asks the server. The
   rules (what is listed, what matches) are js/hq-lib.js cmdIndex / cmdResults, tested in
   tests/hq-cmd.test.mjs. Arrow keys move, Enter opens, Escape closes; focus goes back where it was. */
(function () {
  "use strict";
  var HQ = window.HQ, L = window.HQLib;
  var $ = function (id) { return document.getElementById(id); };
  var box = $("cmdBox"), input = $("cmdInput"), list = $("cmdList"), scrim = $("cmdScrim"), btn = $("cmdBtn");
  if (!HQ || !L || !box || !input || !list) return;
  var focused = HQ.suite || window.HQWorkspace && window.HQWorkspace.focused;
  if (focused) {
    input.placeholder = "Find a section…";
    if (btn) { btn.title = HQ.suite ? "Search HQ" : "Find a section"; btn.setAttribute("aria-label",HQ.suite?"Search HQ":"Search Farm"); }
  }
  input.setAttribute("aria-label", "Search HQ");
  var esc = HQ.esc, items = [], shown = [], active = 0, back = null;
  var ICON = { tab: "#", action: "→", message: "!", song: "♪", release: "◷", bot: "@" };

  /* Use the same switch and tabs as a tap. Never index arbitrary data-farea
     buttons inside cards, where a click could select a specific account.
     28 Dec 2026: Content (Review, Make, Library) is deleted; only Farm's places are listed. */
  var destinations = [
    ["accounts", "home", "Farm home", "farm accounts overview"],
    ["accounts", "farm", "Accounts", "social profiles"],
    ["accounts", "sched", "Calendar", "schedule scheduled posts"],
    ["accounts", "phones", "Phones", focused ? "devices workers mac farm" : "devices"]
  ];
  function usable(el) { return el && !el.hidden && !el.disabled && el.getAttribute("aria-disabled") !== "true"; }
  function workspace(ws) { return document.querySelector('#wsSwitch [data-ws="' + ws + '"]'); }
  function area(key) { return document.querySelector('#farmNav [data-farea="' + key + '"]'); }
  function navigation() {
    if (!$("wsSwitch") || $("wsSwitch").hidden || !$("farmNav")) return [];
    return destinations.filter(function (d) { return usable(workspace(d[0])) && usable(area(d[1])); }).map(function (d) {
      var home = HQ.suite && d[1] === "home";
      return { kind: "tab", label: home ? "Home" : d[2], hint: "Farm", words: home ? "farm home " + d[3] : d[3], ws: d[0], area: d[1] };
    });
  }
  function canOpenUpload() {
    var edits = window.HQEdits;
    return HQ.suite && edits && typeof edits.canOpenUpload === "function" &&
      typeof edits.openUpload === "function" && edits.canOpenUpload();
  }
  function highlight(i, scroll) {
    var old = $("cmd-o" + active);
    if (old) old.setAttribute("aria-selected", "false");
    active = i;
    var on = $("cmd-o" + active);
    if (!shown.length || !on) { input.removeAttribute("aria-activedescendant"); return; }
    input.setAttribute("aria-activedescendant", on.id);
    on.setAttribute("aria-selected", "true");
    if (scroll && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
  }
  function draw() {
    shown = L.cmdResults(items, input.value, 8);
    if (active >= shown.length) active = 0;
    list.innerHTML = shown.length ? shown.map(function (x, i) {
      return '<li id="cmd-o' + i + '" role="option" data-i="' + i + '" class="cmd-o k-' + esc(x.kind) + '" aria-selected="' + (i === active) + '"><span class="cmd-k" aria-hidden="true">' + esc(ICON[x.kind] || "·") +
        '</span><span class="cmd-l">' + esc(x.label) + '</span><span class="cmd-h">' + esc(x.hint || "") + "</span></li>";
    }).join("") : '<li class="cmd-none" role="option" aria-disabled="true">Nothing found. Try ' + (focused ? 'Calendar or Phones.' : 'a song, a bot or a tab.') + '</li>';
    highlight(active, true);
  }
  var exit = $("cmdClose");
  if (exit) {
    exit.addEventListener("click", function () { close(); });
    exit.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" || ev.key === "Tab") {
        ev.preventDefault(); ev.stopPropagation();
        if (ev.key === "Tab") input.focus(); else close();
      }
    });
  }
  function open() {
    if (!box.hidden) { input.focus(); return; }
    if ($("shell") && $("shell").hidden) return; /* only once logged in */
    if (document.querySelector('[role="dialog"]:not([hidden]):not(#cmdBox)') || (HQ.suite && document.querySelector("dialog[open]"))) return;
    back = document.activeElement;
    items = focused ? [] : L.cmdIndex({ board: window.HQStaff ? window.HQStaff.board() : null, songs: HQ.songIndex ? HQ.songIndex() : [] });
    items = items.concat(navigation());
    if (HQ.suite && usable(workspace("badscandal"))) items.push({kind:"tab",label:"Ads",hint:"BADSCANDAL",words:"campaigns spend reporting",ws:"badscandal"});
    if (HQ.suite) {
      var upload = canOpenUpload();
      input.placeholder = upload ? "Find a section or action…" : "Find a section…";
      if (upload) items.push(
        { kind:"action", label:"New post", hint:"Calendar", words:"bulk upload videos caption hashtags post now", upload:"upload" },
        { kind:"action", label:"Drafts", hint:"Calendar", words:"unfinished", upload:"draft" },
        { kind:"action", label:"Ready", hint:"Calendar", words:"saved videos", upload:"ready" }
      );
    }
    input.value = ""; active = 0;
    box.hidden = false; if (scrim) scrim.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
    draw();
    input.focus();
  }
  function close(keepFocus) {
    if (box.hidden) return;
    box.hidden = true; if (scrim) scrim.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
    if (!keepFocus && back && back.focus) back.focus({ preventScroll: true });
    back = null;
  }
  function choose(x) {
    if (!x || box.hidden || ($("shell") && $("shell").hidden)) return;
    close();
    if (x.upload) {
      if (canOpenUpload()) window.HQEdits.openUpload(x.upload);
      return;
    }
    if (x.ws) {
      var sw = workspace(x.ws);
      if (!usable(sw) || $("wsSwitch").hidden) return;
      if (HQ.suite && x.ws === "badscandal") {
        var ads = document.querySelector("#farmNav [data-hqads]");
        if (usable(ads) && !$("farmNav").hidden) { ads.click(); return; }
      }
      if (sw.getAttribute("aria-selected") !== "true") sw.click();
      if (x.ws === "badscandal") return;
      var tab = area(x.area);
      if (sw.getAttribute("aria-selected") === "true" && usable(tab) && !$("farmNav").hidden) {
        tab.click(); tab.focus({ preventScroll: true });
      }
      return;
    }
    if (x.href) {
      if (location.hash === x.href) window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = x.href;
      return;
    }
    var target = { refresh: "refresh", health: "healthBtn", copy: "copySummary" }[x.action];
    if (target && $(target)) $(target).click();
  }

  input.addEventListener("input", function () { active = 0; draw(); });
  input.addEventListener("keydown", function (ev) {
    if (ev.isComposing) return;
    if (ev.key === "Tab") {
      ev.preventDefault(); ev.stopPropagation();
      if (exit) exit.focus(); else close();
      return;
    }
    if (ev.key === "ArrowDown") { ev.preventDefault(); if (shown.length) { highlight((active + 1) % shown.length, true); } }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); if (shown.length) { highlight((active - 1 + shown.length) % shown.length, true); } }
    else if (ev.key === "Enter") { ev.preventDefault(); choose(shown[active]); }
    else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); }
  });
  list.addEventListener("mousemove", function (ev) {
    var li = ev.target.closest && ev.target.closest("[data-i]");
    if (li && Number(li.getAttribute("data-i")) !== active) { highlight(Number(li.getAttribute("data-i")), false); }
  });
  list.addEventListener("click", function (ev) { var li = ev.target.closest && ev.target.closest("[data-i]"); if (li) choose(shown[Number(li.getAttribute("data-i"))]); });
  if (scrim) scrim.addEventListener("click", function () { close(); });
  if (btn) btn.addEventListener("click", function () { if (box.hidden) open(); else close(); });
  document.addEventListener("hq:login", function () {
    close(true); back = null; items = []; shown = [];
    list.innerHTML = ""; input.value = ""; input.removeAttribute("aria-activedescendant");
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.isComposing || ev.defaultPrevented || ev.repeat) return;
    if (!box.hidden && ev.key === "Escape") { ev.preventDefault(); close(); return; }
    var k = (ev.key || "").toLowerCase();
    if ((ev.metaKey || ev.ctrlKey) && k === "k") { ev.preventDefault(); if (box.hidden) open(); else close(); return; }
    var t = ev.target, typing = t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ""));
    if (k === "/" && !typing && box.hidden && !ev.metaKey && !ev.ctrlKey && !ev.altKey) { ev.preventDefault(); open(); }
  });
  window.addEventListener("hashchange", function () { close(true); });
  window.HQCmd = { open: open, close: close };
})();
