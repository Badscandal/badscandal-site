/* Home's stats (29 Nov 2026). This file was the Growth & Fans page (19 Nov 2026); Luke: "the needs you section
   should include sections from growth". What is left of it is the follower cards, now on Home under the
   notifications: TikTok, Instagram, YouTube (subscribers), Spotify, each with the big number, today and 7 days,
   and its chart; then the Spotify monthly listeners card (the numbers of the Songs card).
   A missing number is "not reported". Nothing here invents a zero. */
(function (g) {
  "use strict";
  var L = g.HQLib || (g.HQLib = {});
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function miss() { return '<span class="gmiss">not reported</span>'; }
  function has(v) { return v != null && v !== "" && isFinite(Number(v)); }
  function num(v) { return has(v) ? esc(Number(v).toLocaleString("en-US")) : miss(); }
  function signed(v) {
    if (!has(v)) return miss();
    var n = Number(v);
    return esc((n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-US"));
  }
  function platId(name) {
    var k = String(name || "").toLowerCase().replace(/[^a-z]/g, "");
    if (k === "ig" || k.indexOf("instagram") >= 0) return "instagram";
    if (k === "tt" || k.indexOf("tiktok") >= 0) return "tiktok";
    if (k === "yt" || k.indexOf("youtube") >= 0) return "youtube";
    if (k.indexOf("spotify") >= 0) return "spotify";
    return k || "";
  }
  var ORDER = ["tiktok", "instagram", "youtube", "spotify"];
  var LABEL = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify" };
  function unitOf(id) { return id === "youtube" ? "Subscribers" : "Followers"; }

  /* one platform: p = its line of sheet.growth ({ platform, followers, day, d7 | week, series }), or nothing */
  function followerCard(id, p) {
    var unit = unitOf(id), name = LABEL[id];
    var week = p && (p.d7 != null ? p.d7 : p.week);
    /* 28 Nov 2026 (HQ motion): followers and subscribers are running totals, so their chart fits its own numbers
       (fit: true; a month of growth is visible). Daily counts elsewhere keep their 0. */
    var chart = g.HQChart && p && p.series ? g.HQChart.html(p.series, { label: name + " " + unit.toLowerCase(), unit: unit.toLowerCase(), fit: true }) : "";
    return '<article class="tile ghead p-' + id + '"><h3>' + esc(name) + "</h3>" +
      '<p class="lbl">' + unit + "</p>" +
      '<div class="big num">' + num(p && p.followers) + "</div>" +
      '<p class="d">Today ' + signed(p && p.day) + " · 7 days " + signed(week) + "</p>" + chart +
      "</article>";
  }
  /* the artist's Spotify monthly listeners: the Songs card's numbers (HQLib.artistLines) */
  function listenersCard(artist) {
    var al = L.artistLines ? L.artistLines(artist) : null;
    var chart = g.HQChart && al && artist && artist.series ? g.HQChart.html(artist.series, { label: "Monthly listeners", unit: "listeners" }) : "";
    return '<article class="tile ghead hlisten"><h3>Spotify monthly listeners</h3>' +
      '<p class="lbl">The artist, all songs</p>' +
      '<div class="big num">' + (al ? esc(al.big) : miss()) + "</div>" +
      (al && al.sub ? '<p class="d">' + esc(al.sub) + "</p>" : "") + chart +
      "</article>";
  }
  /* input: { growth | platforms: sheet.growth, artist: sheet.artist } */
  function homeStatsHtml(input) {
    input = input || {};
    var byId = {};
    (input.growth || input.platforms || []).forEach(function (p) { var id = p && platId(p.platform); if (id && !byId[id]) byId[id] = p; });
    return '<section class="hstats" aria-label="Followers and listeners">' +
      ORDER.map(function (id) { return followerCard(id, byId[id] || null); }).join("") +
      listenersCard(input.artist || null) + "</section>";
  }
  L.homeStatsHtml = homeStatsHtml;
})(typeof globalThis !== "undefined" ? globalThis : this);
