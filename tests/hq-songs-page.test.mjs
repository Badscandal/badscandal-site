/* HQ Songs: Songs and Upcoming are one tab (29 Nov 2026). Luke: "next update is to the song section we're going to
   merge it and the upcoming section, monthly listeners should be removed from here, the dispute section should be
   removed fully and it should be shown on the songs card if theres an issue … released means it's out bots should be
   able to trigger that i want you to call the page songs so inside there will include upcoming".
   This file is the PAGE: one Songs tab, one card per song for its life, the song's own page at #songs/<id>, five
   tabs and no More. The server side (the stored `out`, mark_released, the chase) is tests/hq-songs-released.test.mjs.
   Spec: docs/superpowers/specs/2026-11-29-hq-songs-design.md. Made-up names and numbers only: the repo is public. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), SHELL = read("js/hq-shell.js"), HQJS = read("js/hq.js"), STAFF = read("js/hq-staff.js"), MOTION = read("js/hq-motion.js"), LOOK = read("js/hq-look.js");
const TODAY = "2026-11-29";

/* a function's whole source, by name (braces counted) */
function fnSource(src, name) {
  const start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " is in the file");
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  return src.slice(start, i + 1);
}
const songsView = () => {
  const start = PAGE.indexOf('<section class="card view" id="songs">');
  assert.ok(start >= 0, "the #songs view is on the page");
  return PAGE.slice(start, PAGE.indexOf("</section>", start));
};
const css = () => PAGE.slice(PAGE.indexOf("<style>"), PAGE.lastIndexOf("</style>"));
const nav = () => PAGE.slice(PAGE.indexOf('<nav class="nav" id="nav"'), PAGE.indexOf("</nav>"));

/* a release as the desk's board gives it (slim), made up */
const rel = (id, title, date, over = {}) => ({ id, title, date, status: "scheduled", pack: {}, steps: [], counts: { done: 0, total: 3, late: 0, blocked: 0 }, daysToGo: L.day ? Math.round((Date.parse(date + "T12:00:00Z") - Date.parse(TODAY + "T12:00:00Z")) / 86400000) : null, ...over });
const board = (releases, over = {}) => ({ today: TODAY, releases, disputes: { items: [] }, sightings: { items: [] }, ...over });
const ids = (list) => list.map((x) => x.id);

/* ---------- the tab bar ---------- */

test("five tabs, the same five on the phone's bar and the desktop rail: Home, Songs, Pages, Team, Profiles; no Upcoming, no More", () => {
  const items = [...nav().matchAll(/<a href="#([a-z]+)" data-tab="([a-z]+)" class="t">[\s\S]*?<span>([^<]+)<\/span>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(items, [["today", "today", "Home"], ["songs", "songs", "Songs"], ["pages", "pages", "Pages"], ["team", "team", "Team"], ["profiles", "profiles", "Profiles"]]);
  assert.doesNotMatch(nav(), /Upcoming|More|nav-more|moreBtn/, "no Upcoming item and no More button");
  assert.doesNotMatch(PAGE, /id="moreSheet"|id="moreBtn"|id="moreDot"/, "the More sheet is gone");
  assert.doesNotMatch(PAGE, /data-tab="releases"|href="#releases/, "nothing on the page links to the old tab");
  /* every item shows on the phone: nothing is hidden behind a class, nothing reorders the bar */
  assert.doesNotMatch(css(), /\.nav \.x\{|\.nav a\.bar\d|\.nav-more/);
  assert.match(SHELL, /var TABS = \["today", "songs", "pages", "team", "profiles"\];/);
  assert.doesNotMatch(SHELL, /var MORE\b|moreBtn|moreSheet|openMore|closeMore/);
  /* the rail keeps its Log out; the phone's is at the foot of the "Where the numbers were read" panel */
  assert.match(nav(), /<button class="railfoot" id="logout" type="button">/);
  const health = PAGE.slice(PAGE.indexOf('id="healthSheet"'), PAGE.indexOf('<div class="cmd-scrim"'));
  assert.match(health, /<button class="hp-out" id="logout2" type="button">Log out<\/button>/);
  assert.match(css(), /@media\(min-width:900px\)\{#healthSheet \.hp-out\{display:none\}\}/, "desktop has the rail's own");
  assert.match(SHELL, /\$\("logout2"\)\.addEventListener\("click", function \(\) \{ closeHealth\(\); \$\("logout"\)\.click\(\); \}\);/);
});

test("the sliding nav pill follows the current tab only: there is no More button left to light", () => {
  const place = fnSource(MOTION, "placePill");
  assert.match(place, /nav\.querySelector\('\[aria-current="page"\]'\)/);
  assert.doesNotMatch(place, /nav-more/);
  assert.match(nav(), /<i class="nav-ind" aria-hidden="true"><\/i>$/, "the pill is still the nav's last child");
});

/* ---------- old addresses ---------- */

test("old addresses: #releases, #releases/<id>, #upcoming and a kept last tab open Songs (and that song's page); #songs/disputes opens Songs", () => {
  const alias = Function("return (" + SHELL.match(/var ALIAS = (\{[^}]*\});/)[1] + ")")();
  assert.equal(alias.releases, "songs"); assert.equal(alias.upcoming, "songs"); assert.equal(alias.disputes, "songs");
  assert.equal(alias.ads, "pages", "as before"); assert.equal(alias.growth, "today", "as before");
  const TABS = Function("return " + SHELL.match(/var TABS = (\[[^\]]*\]);/)[1])();
  assert.equal(TABS.includes("releases"), false);
  const run = (hash, last) => {
    const shown = [], location = { hash, pathname: "/hq", search: "" };
    vm.runInNewContext(fnSource(SHELL, "tabFromHash") + fnSource(SHELL, "route") + "; route();", { location, TABS, ALIAS: alias, KEY: "bs_hq_tab",
      localStorage: { getItem: () => last || null }, history: { replaceState: (a, b, url) => { location.hash = url.slice(url.indexOf("#")); } }, show: (t) => shown.push(t) });
    return { shown, hash: location.hash };
  };
  assert.deepEqual(run("#releases"), { shown: ["songs"], hash: "#songs" });
  assert.deepEqual(run("#upcoming"), { shown: ["songs"], hash: "#songs" });
  assert.deepEqual(run("#releases/touchme"), { shown: ["songs"], hash: "#songs/touchme" }, "a bookmark of one release opens that song's page");
  assert.deepEqual(run("#releases/new"), { shown: ["songs"], hash: "#songs/new" }, "the apps' New release");
  assert.deepEqual(run("#songs/disputes"), { shown: ["songs"], hash: "#songs" });
  assert.deepEqual(run("#disputes"), { shown: ["songs"], hash: "#songs" });
  assert.deepEqual(run("#songs/touchme"), { shown: ["songs"], hash: "#songs/touchme" }, "a song's own address is left alone");
  assert.deepEqual(run("", "releases"), { shown: ["songs"], hash: "#songs" }, "the last tab this device remembers");
  /* as before */
  assert.deepEqual(run("#ads/anything"), { shown: ["pages"], hash: "#pages" });
  assert.deepEqual(run("#growth/x"), { shown: ["today"], hash: "#today" });
  assert.deepEqual(run("#fans").shown, ["today"]);
  /* New song: both addresses open the form and leave #songs behind */
  assert.deepEqual(L.newReleaseRoute("#songs/new"), { open: true, replace: "#songs" });
  assert.deepEqual(L.newReleaseRoute("#releases/new"), { open: true, replace: "#songs" });
  assert.deepEqual(L.newReleaseRoute("#songs"), { open: false, replace: null });
});

/* ---------- the view ---------- */

test("one Songs view: no Upcoming view, no monthly listeners card, no disputes list; Coming up, Out, In the pipeline, Planning, Spotify for Artists, Cancelled, in that order", () => {
  assert.doesNotMatch(PAGE, /id="releases"/, "the Upcoming view is gone");
  assert.doesNotMatch(PAGE, /<h2>Upcoming<\/h2>/);
  assert.doesNotMatch(PAGE, /artistCard|disputeList/, "no monthly listeners card (it is on Home) and no disputes list");
  for (const src of [HQJS, STAFF, SHELL]) assert.doesNotMatch(src, /artistCard|disputeList|drawDisputes/);
  assert.doesNotMatch(HQJS, /artistLines\(/, "Songs does not draw the monthly listeners any more");
  const v = songsView();
  assert.match(v, /<h2>Songs<\/h2><button class="sendbtn" id="relNew" type="button"[^>]*>New song<\/button>/, "the title and New song");
  const order = ['id="relSample"', 'id="relForm"', 'id="relPage"', 'id="songsHome"', 'id="relNow"', ">Coming up</h3>", 'id="relDesk"', 'id="relList"', ">Out</h3>", 'id="songList"', ">In the pipeline</h3>", 'id="relPipe"',
    "<summary>Planning</summary>", 'id="relPlan"', ">Found in Spotify for Artists</h3>", 'id="relSpot"', 'id="relOut"'].map((x) => v.indexOf(x));
  assert.ok(order.every((n) => n >= 0), "every part is there: " + order.join(","));
  assert.deepEqual(order, order.slice().sort((a, b) => a - b), "in the order Luke approved");
  assert.match(v, /<details class="relfold planfold" id="relPlanFold" data-fold="planning"><summary>Planning<\/summary>/, "Planning is folded");
  assert.match(v, /<div id="relSpotWrap" hidden>/, "Spotify for Artists only when there is something");
  assert.match(fnSource(STAFF, "drawReleases"), /Cancelled \(" \+ sec\.cancelled\.length \+ "\)/, "Cancelled (n), folded, last");
  /* the date range matters on Songs (the Out cards' page numbers), so the header shows it there */
  assert.doesNotMatch(css(), /body\[data-view="(releases|songs)"\] \.rangebox/);
  /* both scripts draw into the one view from the one rule */
  assert.match(fnSource(HQJS, "songsNow"), /L\.songsSections\(staffBoard\(\), sheet, ov\)/);
  assert.match(fnSource(STAFF, "drawReleases"), /sec = HQ\.songs \? HQ\.songs\(\) : L\.songsSections\(board, sheet,/);
  assert.match(fnSource(HQJS, "drawSongs"), /sec\.out\.map\(outCard\)/);
  assert.match(STAFF, /\$\("songs"\)\.addEventListener\("click"/);
  assert.doesNotMatch(STAFF, /\$\("releases"\)/);
});

/* ---------- the rule: which song is where ---------- */

test("songsSections: a song whose day has come but nobody confirmed stays in Coming up as unconfirmed; it never moves to Out by itself", () => {
  const b = board([
    rel("later", "Later On", "2026-12-18"),
    rel("soon", "Soon Now", "2026-12-04"),
    rel("late", "Late Bloom", "2026-11-27"),            /* its day passed two days ago, nobody marked it */
    rel("today", "Today Song", TODAY),
    rel("draft", "A Draft", "2026-12-30", { status: "draft" }),
    rel("gone", "Gone Song", "2026-12-01", { status: "cancelled" }),
  ]);
  const s = L.songsSections(b, null, null);
  assert.deepEqual(ids(s.coming), ["late", "today", "soon", "later"], "soonest first, the unconfirmed ones on top");
  assert.deepEqual(s.coming.map((x) => x.state), ["unconfirmed", "unconfirmed", "coming", "coming"]);
  assert.deepEqual(s.coming.map((x) => x.unconfirmed), [true, true, false, false]);
  assert.deepEqual(ids(s.out), [], "nothing is out until someone says so");
  assert.deepEqual(ids(s.pipeline), ["draft"]);
  assert.deepEqual(ids(s.cancelled), ["gone"]);
  assert.equal(s.today, TODAY);
});

test("songsSections: out is what the desk says (outState), and for an older board the same rule worked out on the page", () => {
  const track = "https://open.spotify.com/track/0123456789abcdefABCDEF";
  const b = board([
    rel("marked", "Marked Song", "2026-11-20", { outState: "out", released: true, dayCame: true, out: { on: "2026-11-21", by: "Nova", link: track, at: "2026-11-21T10:00:00Z" } }),
    rel("server-unc", "Server Unconfirmed", "2026-11-25", { outState: "unconfirmed", released: false, dayCame: true }),
    rel("server-coming", "Server Coming", "2026-12-20", { outState: "coming", released: false, dayCame: false }),
    /* a board kept on this device from before outState: `released` still means "the day has come" */
    rel("old-already", "Old Already", "2026-10-02", { alreadyOut: true, released: true }),
    rel("old-prehq", "Old Pre HQ", "2026-10-09", { released: true, pack: { prehq: "Yes" } }),
    rel("old-live", "Old Live Step", "2026-11-13", { released: true, steps: [{ key: "live", status: "done", link: track }] }),
    rel("old-livenolink", "Old Live No Link", "2026-11-14", { released: true, steps: [{ key: "live", status: "done", link: "" }] }),
    rel("old-passed", "Old Passed", "2026-11-22", { released: true }),
    /* sent to the distributor before HQ, but its day is still ahead: not out yet, and never "not confirmed" */
    rel("old-prehq-ahead", "Old Pre HQ Ahead", "2026-12-12", { released: false, pack: { prehq: "Yes" } }),
  ]);
  const s = L.songsSections(b, null, null);
  assert.deepEqual(ids(s.out), ["marked", "old-live", "old-prehq", "old-already"], "newest first");
  assert.deepEqual(ids(s.coming), ["old-livenolink", "old-passed", "server-unc", "old-prehq-ahead", "server-coming"]);
  assert.deepEqual(s.coming.map((x) => x.state), ["unconfirmed", "unconfirmed", "unconfirmed", "coming", "coming"]);
  assert.deepEqual(s.out[0].out, b.releases[0].out, "the card has who confirmed it and when");
  /* the pieces of that rule */
  assert.equal(L.outStateOf(b.releases[0], TODAY), "out");
  assert.equal(L.outStateOf(rel("x", "X", "2026-11-01", { released: true }), TODAY), "unconfirmed");
  assert.equal(L.outStateOf(rel("x", "X", "2026-12-25"), TODAY), "coming");
  assert.equal(L.outStateOf(rel("x", "X", "2026-11-01", { status: "draft" }), TODAY), "coming", "a draft is not on its way out");
  assert.equal(L.dayCameOf(rel("x", "X", "2026-11-01", { dayCame: false }), TODAY), false, "the desk's own dayCame wins");
  assert.equal(L.dayCameOf(rel("x", "X", TODAY), TODAY), true);
  assert.equal(L.spotifyTrackOk(track), true);
  assert.equal(L.spotifyTrackOk("https://open.spotify.com/intl-pt/track/0123456789abcdefABCDEF?si=x"), true);
  assert.equal(L.spotifyTrackOk("https://open.spotify.com/artist/0123456789abcdefABCDEF"), false);
  assert.equal(L.spotifyTrackOk("https://example.com/track/0123456789abcdefABCDEF"), false);
});

test("songsSections: old songs are Out without anyone marking them: the sheet's own rows once their day has passed, songs with Spotify numbers, songs with a page of ours", () => {
  const sheet = { today: TODAY,
    releases: [
      { song: "Sheet Past", date: "2026-11-10", daysToGo: -19, steps: [] },
      { song: "Sheet Today", date: TODAY, daysToGo: 0, steps: [] },
      { song: "Sheet Ahead", date: "2026-12-11", daysToGo: 12, steps: [] },
      { song: "Desk Song", date: "2026-12-04", daysToGo: 5, desk: true, steps: [] },   /* the desk's own, merged into the sheet */
      { song: "Déjà Désk", date: "2026-12-05", daysToGo: 6, steps: [] },                /* the desk has it under the same name */
    ],
    songs: [{ song: "Sheet Past", streams: 1200, released: "2026-11-10" }, { song: "Numbers Only", streams: 300, released: null }, { song: "Deja Desk", streams: 5 }] };
  const ov = { songs: [{ id: "numbersonly", title: "Numbers only", date: "2026-09-04", cover: "/assets/made-up.webp", visits: 4, people: 3, taps: 1 },
    { id: "pageahead", title: "Page Ahead", date: "2026-12-25" }, { id: "pageold", title: "Page Old", date: "2026-08-01" }] };
  const b = board([rel("desksong", "Desk Song", "2026-12-04"), rel("dejadesk", "Deja Desk", "2026-12-05")]);
  const s = L.songsSections(b, sheet, ov);
  assert.deepEqual(s.coming.map((x) => [x.id, x.kind, x.state]), [["sheettoday", "sheet", "unconfirmed"], ["desksong", "desk", "coming"], ["dejadesk", "desk", "coming"], ["sheetahead", "sheet", "coming"], ["pageahead", "song", "coming"]]);
  assert.deepEqual(s.out.map((x) => [x.id, x.kind]), [["sheetpast", "sheet"], ["numbersonly", "song"], ["pageold", "song"]], "newest first; each song once");
  const all = s.coming.concat(s.out).map((x) => x.key);
  assert.equal(new Set(all).size, all.length, "no song is on the page twice");
  /* a card carries what it draws from: the sheet's numbers and our page, matched by name whatever the capitals or accents */
  const n = s.out[1];
  assert.equal(n.song.streams, 300); assert.equal(n.page.id, "numbersonly"); assert.equal(n.date, "2026-09-04");
  assert.equal(s.coming[2].song.streams, 5, "the desk's song finds its sheet numbers by name");
  /* without the desk at all, the sheet and our pages still fill the tab */
  const alone = L.songsSections(null, sheet, ov);
  assert.deepEqual(ids(alone.out), ["sheetpast", "numbersonly", "pageold"]);
  assert.ok(ids(alone.coming).includes("sheetahead"));
  assert.deepEqual(L.songsSections(null, null, null), { today: "", coming: [], out: [], pipeline: [], cancelled: [], spotify: [] });
  /* the sheet's own row: out from the day AFTER its release day (nobody can confirm it); the desk's word wins when it gives one */
  assert.equal(L.rowOutState({ date: "2026-11-28" }, TODAY), "out");
  assert.equal(L.rowOutState({ date: TODAY }, TODAY), "unconfirmed");
  assert.equal(L.rowOutState({ date: "2026-11-30" }, TODAY), "coming");
  assert.equal(L.rowOutState({ date: "2026-11-01", outState: "coming" }, TODAY), "coming");
  assert.equal(L.rowOutState({ daysToGo: -3 }, ""), "out");
});

test("songsSections: a released song with a step still open says that step on its card; Spotify for Artists lists only what Luke has to answer", () => {
  const next = { key: "lyrics", label: "Lyrics live", owner: "Verse", due: "2026-12-02", status: "todo" };
  const b = board([
    rel("open", "Open Step", "2026-11-24", { outState: "out", released: true, daysToGo: -5, counts: { done: 9, total: 10 }, next }),
    rel("done", "All Done", "2026-11-20", { outState: "out", released: true, daysToGo: -9, counts: { done: 10, total: 10 } }),
    rel("old", "Long Ago", "2026-10-01", { outState: "out", released: true, daysToGo: -59, counts: { done: 9, total: 10 }, next }),
  ], { sightings: { items: [{ key: "a", title: "Asked", state: "unknown" }, { key: "b", title: "Again", state: "retry" }, { key: "c", title: "Known", state: "pipeline" }, { key: "d", title: "Answered", state: "answered" }] } });
  const s = L.songsSections(b, null, null);
  assert.deepEqual(s.out.map((x) => [x.id, x.openStep]), [["open", "Next: lyrics · Verse · Wed 2 Dec"], ["done", ""], ["old", ""]], "an open step, for 14 days as the site's check");
  assert.deepEqual(s.spotify.map((x) => x.key), ["a", "b"]);
  assert.deepEqual(L.releaseLists(b, null).openOut.map((v) => v.id), ["open"], "releaseLists follows the same rule");
});

test("releaseLists goes by outState too: coming keeps the unconfirmed, out is only what is out", () => {
  const b = board([rel("u", "Unconfirmed", "2026-11-26"), rel("o", "Out Song", "2026-11-20", { outState: "out" }), rel("c", "Coming", "2026-12-10"), rel("d", "Draft", "", { status: "draft" })]);
  const sheet = { today: TODAY, releases: [{ song: "Row Past", date: "2026-11-01", daysToGo: -28 }, { song: "Row Ahead", date: "2026-12-12", daysToGo: 13 }] };
  const l = L.releaseLists(b, sheet);
  assert.deepEqual(l.coming.map((v) => v.id), ["u", "c"]);
  assert.deepEqual(l.out.map((v) => v.id), ["o"]);
  assert.deepEqual(l.pipeline.map((v) => v.id), ["d"]);
  assert.deepEqual(l.sheetOnly.map((r) => r.song), ["Row Ahead"]);
  assert.deepEqual(l.sheetOut.map((r) => r.song), ["Row Past"]);
});

/* ---------- the issue on the card ---------- */

test("songIssue: an open case is ONE red line on its song's card: the platform and what it is, where it stands, who is on it", () => {
  const cases = { items: [
    { id: "d1", song: "Cover Song", platform: "Spotify", type: "claim on the cover", status: "waiting on bot", owner: "Drop" },
    { id: "d2", song: "Wait Song", platform: "RouteNote", type: "moderation", status: "waiting on them", waitingOn: "RouteNote", owner: "Drop" },
    { id: "d3", song: "Luke Song", platform: "YouTube", type: "Content ID claim", status: "waiting on Luke", owner: "Laura" },
    { id: "d4", song: "Luke Song", platform: "RouteNote", type: "moderation", status: "waiting on them", owner: "Drop" },
    { id: "d5", song: "Closed Song", platform: "RouteNote", type: "moderation", status: "resolved", owner: "Drop" },
    { id: "d6", song: "Closed Song", platform: "YouTube", type: "claim", status: "ignored", owner: "Laura" },
    { id: "d7", song: "Test Song", platform: "TEST", type: "a test", status: "waiting on Luke", owner: "Nova" },
    { id: "d8", song: "Solved Song", platform: "Deezer", type: "wrong artist page", status: "solved - confirm", owner: "Atlas" },
  ] };
  assert.deepEqual(L.songIssue(cases, "Cover Song"), { text: "Spotify: claim on the cover · Drop is on the next step", tone: "red" });
  assert.deepEqual(L.songIssue(cases, "wait song"), { text: "RouteNote: moderation · waiting for RouteNote to answer · Drop is on it", tone: "red" });
  assert.deepEqual(L.songIssue(cases, "Luke Song"), { text: "YouTube: Content ID claim · needs your decision · Laura is on it · +1 more", tone: "red" }, "the one that needs him first");
  assert.deepEqual(L.songIssues(cases, "Luke Song").map((x) => x.id), ["d3", "d4"], "the card draws a line for each");
  assert.deepEqual(L.songIssue(cases, "Solved Song"), { text: "Deezer: wrong artist page · solved: confirm it · Atlas is on it", tone: "red" });
  assert.equal(L.songIssue(cases, "Closed Song"), null, "a closed case is not an issue");
  assert.equal(L.songIssue(cases, "Test Song"), null, "a TEST case is never shown");
  assert.equal(L.songIssue(cases, "No Such Song"), null);
  assert.equal(L.songIssue(null, "Cover Song"), null);
  assert.equal(L.songIssue(cases.items, "Cover Song").tone, "red", "a plain list works too");
  /* the sections carry it, on a Coming up card and on an Out card alike */
  const b = board([rel("coversong", "Cover Song", "2026-12-11"), rel("lukesong", "Luke Song", "2026-11-13", { outState: "out" })], { disputes: cases });
  const s = L.songsSections(b, null, null);
  assert.equal(s.coming[0].issue.text, "Spotify: claim on the cover · Drop is on the next step");
  assert.equal(s.out[0].issues.length, 2);
  /* the desk says which case belongs to which song (board.disputesBySong: the release's id, else the song's name
     as a key); the page uses that when it is there, and matches by name itself for an older board */
  const mapped = board([rel("coversong", "Cover Song", "2026-12-11"), rel("lukesong", "Luke Song", "2026-12-18")], { disputes: cases,
    disputesBySong: { coversong: [cases.items[2]], [L.titleKey("Sheet Song")]: [cases.items[1], cases.items[4], cases.items[6]] } });
  const ms = L.songsSections(mapped, { today: TODAY, songs: [{ song: "Sheet Song", streams: 4 }], releases: [] }, null);
  assert.deepEqual(ms.coming.map((x) => [x.id, x.issues.map((i) => i.id)]), [["coversong", ["d3"]], ["lukesong", []]], "the desk's word, not the names");
  assert.deepEqual(ms.out[0].cases.map((c) => c.id), ["d2"], "by the song's name as a key; a closed or TEST case is never drawn");
  assert.deepEqual(L.boardCases({ disputes: cases }, "Luke Song").map((c) => c.id), ["d3", "d4"], "an older board: by name");
  /* drawn: red for a case, amber for "Not confirmed out yet", on both kinds of card */
  const lines = fnSource(HQJS, "issueLines");
  assert.match(lines, /class="rc-issue red"/); assert.match(lines, /class="rc-issue amber"[^']*'?[^+]*Not confirmed out yet/);
  assert.match(fnSource(STAFF, "relCard"), /HQ\.issueLines\(it\)/);
  assert.match(fnSource(HQJS, "outCard"), /issueLines\(it\)/);
  assert.match(css(), /\.rc-issue\.red\{color:var\(--red\)\}/);
  assert.match(css(), /\.rc-issue\.amber\{color:var\(--amber,#FBBF24\)\}/);
});

/* ---------- the cards ---------- */

test("an Out card: Released <day> with a green dot, the streams, the rest under Numbers; its top opens the song's page", () => {
  const card = fnSource(HQJS, "outCard");
  assert.match(card, /id="song-' \+ esc\(it\.id\)/);
  assert.match(card, /<a class="sc-head" href="' \+ esc\(songHref\(it\)\)/, "the top of the card is the link to its page");
  assert.match(card, /<p class="sc-rel"><i class="sc-dot" aria-hidden="true"><\/i><span>Released/);
  assert.match(card, /it\.openStep \? '<p class="rc-next">'/, "a step still open after release is said on the card");
  assert.match(card, /<details class="fold"><summary>Numbers<\/summary>/);
  assert.match(css(), /\.sc-dot\{[^}]*background:var\(--spot\)/, "the dot is green");
  assert.match(HQJS, /var songHref = function \(it\) \{ return "#songs\/" \+ encodeURIComponent\(it\.id\); \};/);
  /* the day it came out is the day a bot confirmed, else its release day */
  const outDay = Function("return (" + fnSource(HQJS, "outDay").replace("function outDay", "function") + ")")();
  assert.equal(outDay({ out: { on: "2026-11-21" }, date: "2026-11-20" }), "2026-11-21");
  assert.equal(outDay({ out: null, date: "2026-11-20" }), "2026-11-20");
  /* the numbers are the ones the Songs card always had */
  const nums = fnSource(HQJS, "songNumbers");
  for (const words of ["streams · ", " listeners · ", " saves · ", " playlist adds", "Our page · ", "Real Spotify taps", "Meta spend · per tap"]) assert.ok(nums.includes(words), words);
  assert.doesNotMatch(nums.replace(/\/\*[\s\S]*?\*\//g, ""), /Royalt|profit/i, "money is not on HQ");
});

test("a Coming up card is the one-card-per-song Upcoming card, and its top opens the song's page instead of unfolding", () => {
  const card = fnSource(STAFF, "relCard");
  assert.match(card, /id="song-' \+ esc\(w\.sid\)/);
  assert.match(card, /<a class="rc-head" href="#songs\/' \+ esc\(w\.sid\)/);
  assert.doesNotMatch(card, /data-rel="fold"|aria-expanded|rc-body/, "nothing opens in place any more");
  const view = fnSource(STAFF, "relView");
  for (const part of ["L.cardPill(v, today, board)", "L.cardNext(v, today)", "trackHtml(v)", "chipsHtml(v)", "L.cardProblem(v, board, today)", "preflightHtml(v)"]) assert.ok(view.includes(part), part);
  /* what was inside the open card is the song's page now */
  for (const part of ["relStep(v, s)", "storeHtml(v)", "pitchHtml(v)", "approvalsHtml(v)", "packHtml(v)", "relPack(v)", 'data-rel="edit"', 'data-rel="date"', 'data-rel="cancel"']) assert.ok(view.includes(part), part);
  /* the pill and the day of a song nobody confirmed */
  const u = rel("u", "Unconfirmed", "2026-11-27");
  assert.deepEqual(L.cardPill(u, TODAY, null), { text: "", tone: "", icon: "" }, "no On track next to Not confirmed out yet");
  assert.equal(L.cardPill(rel("c", "Coming", "2026-12-10"), TODAY, null).text, "On track");
  assert.equal(L.cardPill(rel("u", "U", "2026-11-27", { counts: { done: 1, total: 3, late: 1, blocked: 0 } }), TODAY, null).text, "Late", "a real problem still shows");
  assert.equal(L.cardWhen(u, TODAY), "Fri 27 Nov · 2 days ago", "not 'out 2 days ago': nobody said it is out");
  assert.equal(L.cardWhen(rel("o", "Out", "2026-11-27", { outState: "out" }), TODAY), "Fri 27 Nov · out 2 days ago");
  assert.equal(L.cardWhen(rel("t", "T", TODAY), TODAY), "Sun 29 Nov · release day");
  assert.equal(L.releaseWhen("2026-11-27", TODAY, false, "unconfirmed"), "Fri 27 Nov · its release day was 2 days ago");
  assert.equal(L.releaseWhen("2026-11-27", TODAY, false, "out"), "Fri 27 Nov · Released 2 days ago");
  assert.equal(L.releaseWhen("2026-11-27", TODAY), "Fri 27 Nov · Released 2 days ago", "as before for a caller that says nothing");
  assert.equal(L.relPill(u, TODAY).rel, false, "not a Released pill");
  assert.equal(L.relPill(rel("o", "Out", "2026-11-27", { outState: "out" }), TODAY).text, "Released");
});

test("what meant 'the day has come' still goes by the day: the Release Radar chip and the files due soon stop on release day, marked or not", () => {
  const pitch = { status: "todo", deadline: "2026-11-25" };
  assert.equal(L.radarChip(rel("u", "U", "2026-11-27", { pitch }), TODAY), null, "an unconfirmed song is past its pitch");
  assert.equal(L.radarChip(rel("u", "U", "2026-11-27", { pitch, outState: "unconfirmed", dayCame: true, released: false }), TODAY), null, "the desk's dayCame, not its released");
  assert.ok(L.radarChip(rel("c", "C", "2026-12-06", { pitch: { status: "todo", deadline: "2026-11-30" } }), TODAY), "a song still to come keeps its countdown");
  const v = rel("u", "U", "2026-11-27", { outState: "unconfirmed", dayCame: true, released: false, packFilled: 3, packTotal: 9, missing: [{ key: "lyrics", short: "Lyrics", due: "2026-11-28", neededBy: "lyrics", step: "Lyrics live" }] });
  assert.equal(L.packLine(v, TODAY).items[0].attn, false);
  /* a question about a song nobody confirmed is still asked on the tab */
  const b = board([rel("u", "Unconfirmed", "2026-11-27")], { messages: [{ id: "m1", ask: "resubmit", release: "u", to: "Luke", from: "Drop", text: "ready?" }] });
  assert.equal(L.upcomingAsks(b, TODAY).length, 1);
  assert.equal(L.upcomingAsks(board([rel("o", "Out", "2026-11-27", { outState: "out" })], { messages: [{ id: "m1", ask: "resubmit", release: "o", to: "Luke", from: "Drop", text: "ready?" }] }), TODAY).length, 0);
});

/* ---------- the song's page ---------- */

test("the song's page opens at #songs/<id>: the release page, with the numbers on top once it is out", () => {
  assert.match(songsView(), /<div id="relPage" class="songpage sp-swap" hidden><\/div>/);
  /* which song an address means */
  const want = (hash) => vm.runInNewContext("var PLACES = { \"new\": 1, spotify: 1, disputes: 1, coming: 1, out: 1, pipeline: 1 };" + fnSource(STAFF, "pageWant") + "; pageWant();", { location: { hash }, decodeURIComponent });
  assert.equal(want("#songs/touchme"), "touchme");
  assert.equal(want("#releases/touchme"), "touchme", "an old link, before the shell has moved it");
  assert.equal(want("#songs"), ""); assert.equal(want("#songs/new"), "", "New song is not a song"); assert.equal(want("#songs/spotify"), "");
  assert.equal(want("#team/nova"), ""); assert.equal(want("#songs/<b>x"), "bx", "only letters, digits and dashes are read");
  const cases = { items: [{ id: "dmadeup1", song: "Page Song", platform: "RouteNote", type: "moderation", status: "waiting on them", owner: "Drop" },
    { id: "dorphan", song: "Nobody Has This", platform: "YouTube", type: "claim", status: "waiting on Luke", owner: "Laura" }] };
  const b = board([rel("pagesong", "Page Song", "2026-12-11"), rel("outsong", "Out Song", "2026-11-13", { outState: "out" })], { disputes: cases });
  const ov = { songs: [{ id: "out-song", title: "Out Song", date: "2026-11-13" }] };
  const sec = L.songsSections(b, null, ov);
  assert.equal(L.songFind(sec, "pagesong", cases).title, "Page Song", "by the desk's id");
  assert.equal(L.songFind(sec, "out-song", cases).id, "outsong", "by our page's slug");
  assert.equal(L.songFind(sec, "dmadeup1", cases).id, "pagesong", "by the id of a case about it (Home's dispute card links there)");
  const orphan = L.songFind(sec, "dorphan", cases);
  assert.deepEqual([orphan.state, orphan.title, orphan.caseId, orphan.issues.length], ["case", "Nobody Has This", "dorphan", 1], "a case about a song with no card still has a page: it is never lost");
  assert.equal(L.songFind(sec, "nothing", cases), null);
  assert.equal(L.songFind(sec, "", cases), null);
  /* the whole case is on the song's page: the case view Songs always had */
  const full = L.songCasesHtml(L.songFind(sec, "pagesong", cases).cases, { today: TODAY, releases: b.releases });
  assert.match(full, /<article class="tile dcase[^"]*" id="song-dmadeup1" data-case="dmadeup1">/);
  assert.match(full, /class="csteps"/); assert.match(full, /Waiting for RouteNote to answer/);
  assert.match(L.songCasesHtml(orphan.cases, {}), /data-case-do="confirm" data-case="dorphan"/, "Luke's Confirm / Ignore / Reply");
  assert.equal(L.songCasesHtml(L.songFind(sec, "outsong", cases).cases, {}), "");
  assert.equal(L.songCasesHtml(null), "");
  /* the page, top to bottom */
  const page = fnSource(STAFF, "songPageHtml");
  const order = ['class="sp-back" href="#songs"', 'id="rpTitle"', "<span>Released", "HQ.issueLines(it", "markHtml(v)", "HQ.songNumbers(it)", "L.songCasesHtml(it.cases", "Steps and details", "releasePageHtml(v, sheet)"].map((x) => page.indexOf(x));
  assert.ok(order.every((n) => n >= 0), order.join(","));
  assert.deepEqual(order, order.slice().sort((a, b2) => a - b2));
  assert.match(page, /if \(isOut \|\| \(!v && \(it\.song \|\| it\.page\)\)\)/, "the numbers only once it is out (or for a song the desk doesn't have)");
  assert.match(fnSource(STAFF, "releasePageHtml"), /L\.releasePage\(v, board\.today/, "still drawn from the same rule");
  /* the page or the lists, never both; written again only when it changed */
  const draw = fnSource(STAFF, "drawPage");
  assert.match(draw, /box\.hidden = !it; home\.hidden = !!it;/);
  assert.match(draw, /view\.classList\.toggle\("on-page", !!it\)/);
  assert.match(css(), /#songs\.on-page \.songs-head,#songs\.on-page #relSub,#songs\.on-page #relSample\{display:none\}/, "the page has the tab to itself");
  assert.match(draw, /if \(html === pageHtml\) return;/);
  assert.match(STAFF, /window\.addEventListener\("hashchange", function \(\) \{\s*var was = pageShown;\s*drawPage\(\);/);
  assert.match(fnSource(HQJS, "drawSongs"), /window\.HQStaff\.drawPage\(\)/, "the page follows the numbers");
  /* the shell jumps to a card only when it is on screen (the page has the tab to itself) */
  assert.match(fnSource(SHELL, "focusSub"), /if \(el && tab === "songs" && !\(el\.getClientRects && el\.getClientRects\(\)\.length\)\) \{\s*if \(el\.id === "song-" \+ sub\) return;/);
});

test("the release page's results are the song's numbers only once it IS out", () => {
  const song = { week: 900, prevWeek: 400 };
  const unc = L.releasePage(rel("u", "U", "2026-11-27"), TODAY, { fields: [], song });
  assert.deepEqual(unc.results, []);
  assert.equal(unc.when, "Fri 27 Nov · its release day was 2 days ago");
  const out = L.releasePage(rel("o", "O", "2026-11-27", { outState: "out" }), TODAY, { fields: [], song });
  assert.deepEqual(out.results, ["900 Spotify streams in the last 7 days (400 the 7 before)"]);
  assert.equal(out.when, "Fri 27 Nov · Released 2 days ago");
});

/* ---------- Mark released ---------- */

test("Mark released: on an unconfirmed song's page, asks for the Spotify track link, posts it to ONE route, and is off in the sample", () => {
  const ok = "https://open.spotify.com/track/0123456789abcdefABCDEF";
  assert.deepEqual(L.markReleasedBody("madeup", ok + "?si=abc123"), { ok: true, body: { id: "madeup", spotify_link: ok } }, "the share tail is cut off");
  assert.deepEqual(L.markReleasedBody("madeup", "  " + ok + " "), { ok: true, body: { id: "madeup", spotify_link: ok } });
  assert.equal(L.markReleasedBody("madeup", "").ok, false);
  assert.match(L.markReleasedBody("madeup", "").error, /Paste the song's Spotify link first/);
  assert.match(L.markReleasedBody("madeup", "https://open.spotify.com/album/0123456789abcdefABCDEF").error, /https:\/\/open\.spotify\.com\/track\//);
  assert.equal(L.markReleasedBody("madeup", "http://open.spotify.com/track/0123456789abcdefABCDEF").ok, false, "https only");
  /* the route is named in one place */
  assert.equal((STAFF.match(/var MARK_RELEASED = "released";/g) || []).length, 1);
  assert.equal((STAFF.match(/write\(MARK_RELEASED, mk\.body\)/g) || []).length, 1);
  for (const src of [STAFF, HQJS, read("js/hq-lib.js"), read("js/hq-phone.js")]) assert.doesNotMatch(src, /api\/staff\/released"|write\("released"/, "nowhere else");
  const box = fnSource(STAFF, "markHtml");
  assert.match(box, /data-rel="released"[^>]*' \+ \(HQ\.sample \? " disabled" : ""\) \+ ">Mark released<\/button>/, "disabled in the sample");
  assert.match(box, /type="url"[^>]*data-rellink=[^>]*placeholder="https:\/\/open\.spotify\.com\/track\/…"/);
  assert.match(box, /data-rel="released-yes"/);
  assert.match(fnSource(STAFF, "songPageHtml"), /it\.unconfirmed && v && board \? markHtml\(v\) : ""/, "only on a song that is not confirmed out");
  assert.match(fnSource(STAFF, "write"), /if \(HQ\.sample\) return Promise\.resolve\(\{ ok: false/, "and nothing is ever sent from the sample");
  /* the handler checks the link before anything is sent, and a refusal stays next to the button */
  const at = STAFF.indexOf('if (act === "released-yes"');
  const handler = STAFF.slice(at, STAFF.indexOf("return;\n    }", at));
  assert.ok(handler.indexOf("L.markReleasedBody(id, ui.rel.ask.link)") < handler.indexOf("write(MARK_RELEASED"));
  assert.match(handler, /if \(!mk\.ok\) \{ ui\.rel\.err\["out:" \+ id\] = mk\.error;/);
  assert.ok(STAFF.indexOf("if (HQ.sample) return;\n    /* 29 Nov 2026 (Songs): Luke confirms") > 0, "the sample stops before it");
  assert.match(songsView(), /marking a song released and answering are switched off here/);
});

/* ---------- Home and Search point at the one place ---------- */

test("Home, the calendar and Search open the song's page; nothing the page writes links to #releases", () => {
  for (const src of [HQJS, STAFF, LOOK, read("js/hq-lib.js"), read("js/hq-phone.js"), read("js/hq-cmd.js")]) {
    assert.equal(/href=\\?["']#releases|hash = "#releases|href: "#releases|"#releases\/" \+/.test(src), false, "no link to the old tab");
  }
  assert.match(LOOK, /<a class="rhero" href="#songs\/' \+ esc\(hero\.id\)/, "Home's current release");
  assert.match(fnSource(STAFF, "drawPlan"), /href="#songs\/' \+ esc\(safe\(x\.id\)\)/, "the calendar");
  const week = L.weekAhead({ today: TODAY, releases: [{ id: "madeup", title: "Made Up", date: "2026-12-02", status: "scheduled" }] });
  assert.equal(week.filter((x) => x.kind === "release")[0].href, "#songs/madeup");
  /* a place on Songs: the Spotify for Artists question (the shell jumps to id="songs-spotify") */
  assert.match(read("js/hq-lib.js"), /say what they are", href: "#songs\/spotify" \}\);/);
  assert.match(songsView(), /id="songs-spotify">Found in Spotify for Artists</);
  assert.match(fnSource(SHELL, "focusSub"), /document\.getElementById\(tab \+ "-" \+ sub\)/);
  const b = board([rel("madeup", "Made Up", "2026-12-11"), rel("outsong", "Out Song", "2026-11-13", { outState: "out" }), rel("unc", "Not Yet", "2026-11-27"), rel("draft", "Draft Song", "", { status: "draft" })], { staff: [] });
  const idx = L.cmdIndex({ board: b, songs: [{ name: "Made Up", id: "madeup" }, { name: "Sheet Only", id: "sheetonly" }] });
  const tabs = idx.filter((x) => x.kind === "tab").map((x) => x.label);
  assert.deepEqual(tabs, ["Home", "Songs", "Pages", "Profiles", "Team"]);
  assert.equal(idx.filter((x) => x.label === "New song")[0].href, "#songs/new");
  assert.deepEqual(idx.filter((x) => x.kind === "release").map((x) => [x.label, x.hint, x.href]),
    [["Made Up", "Coming up", "#songs/madeup"], ["Out Song", "Out", "#songs/outsong"], ["Not Yet", "Not confirmed out yet", "#songs/unc"], ["Draft Song", "In the pipeline", "#songs/draft"]]);
  assert.deepEqual(idx.filter((x) => x.kind === "song").map((x) => x.href), ["#songs/sheetonly"], "a song is listed once");
  for (const q of ["upcoming", "releases", "pipeline"]) assert.equal(L.cmdResults(idx, q)[0].label, "Songs", q + " finds Songs");
});

test("Home's current release does not say Out now for a song nobody has confirmed", async () => {
  await import("../js/hq-look.js");
  const V = globalThis.HQLook;
  const hero = (over) => V.releaseHero([{ id: "madeup", title: "Made Up", date: "2026-11-27", status: "scheduled", ...over }], TODAY, {});
  assert.equal(hero({ outState: "unconfirmed" }).when, "Not confirmed out yet");
  assert.equal(hero({ outState: "unconfirmed", date: TODAY }).when, "Release day");
  assert.equal(hero({ outState: "out" }).when, "Out now");
  assert.equal(hero({}).when, "Out now", "an older board says what it always said");
  assert.equal(hero({ outState: "coming", date: "2026-12-04" }).when, "5 days");
});

/* ---------- motion and the CSS rules the page keeps ---------- */

test("CSS: the 16px field rule is still the last rule, and the page's one new entrance sits under .view.m-enter inside MOTION A", () => {
  const c = css();
  assert.match(c, /@media \(max-width:899px\)\{input,select,textarea\{font-size:16px !important\}\}\s*$/);
  const a = c.slice(c.indexOf("/* ==== MOTION A"), c.indexOf("/* ==== end MOTION A ==== */"));
  assert.match(a, /\.view\.m-enter \.sp-swap\{animation:m-fade \.26s ease-out backwards\}/);
  assert.equal((c.match(/\.sp-swap\{/g) || []).length, 1, "nowhere else");
  assert.doesNotMatch(c, /#moreSheet|more-open|#artistCard|#releases /);
  /* no reduced-motion rule was added for it (HQ has none, by Luke's decision) */
  assert.doesNotMatch(c.slice(c.indexOf("/* ---------- Songs (29 Nov 2026"), c.indexOf(".relfold.planfold")), /prefers-reduced-motion/);
});
