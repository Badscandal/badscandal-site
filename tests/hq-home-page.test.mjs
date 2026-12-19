// 19 Dec 2026: Farm Home now owns the active badge. The artist Home, Profiles and Instagram controls have been retired.
/* HQ Home, the page (29 Nov 2026). Luke: "the needs you section should include sections from growth … needs you
   name can be changed to home, notifications can show up as red on the home … and the number … some things are
   not questions so they should appear as notifications"; then, on the order: "questions for you should appear at
   the top firstly, should be questions and then notifications. and then the stats and then the best post card".
   Spec: docs/superpowers/specs/2026-11-29-hq-home-design.md. Made-up names and numbers only: the repo is public. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

await import("../js/hq-lib.js");
await import("../js/hq-chart.js");
await import("../js/hq-growth.js");
await import("../js/hq-look.js");
const L = globalThis.HQLib, V = globalThis.HQLook;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), PHONE = read("js/hq-phone.js"), SHELL = read("js/hq-shell.js"), HQJS = read("js/hq.js");
const NOW = Date.parse("2026-11-29T15:00:00Z");

/* a function's whole source, by name (braces counted) */
function fnSource(src, name) {
  const start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " is in the file");
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  return src.slice(start, i + 1);
}
/* one <section class="card view" id="…"> … </section> of hq.html, nested sections counted */
function viewOf(id) {
  const start = PAGE.indexOf('<section class="card view' + (PAGE.includes('<section class="card view" id="' + id + '"') ? '" id="' + id + '"' : ' pg" id="' + id + '"'));
  assert.ok(start >= 0, "the #" + id + " view is on the page");
  const re = /<section\b|<\/section>/g; re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(PAGE))) { if (m[0] === "</section>") { if (--depth === 0) return PAGE.slice(start, m.index); } else depth++; }
  return PAGE.slice(start);
}

/* the items the page gets in board.needs.items; the group is left out on purpose where the page's own rule is tested */
const chase = { key: "m:m1", kind: "message", id: "m1", needs: "action", from: "HQ", to: "Nova", via: "message", done: true, at: "2026-11-29T13:00:00Z", href: "#messages/m1",
  text: "HQ needs you to do something", title: "Nova still hasn't done \"Reset the duties\" (due 08:05), 2 hours after HQ's reminder." };
const signin = { key: "sign:meta", kind: "signin", id: "meta", from: "Forge", to: "Forge", via: "mark", done: true, href: "#team", text: "Sign in to the made-up ads account", title: "Sign in to the made-up ads account" };
const action = { key: "m:m2", kind: "message", id: "m2", needs: "action", from: "Drop", to: "Drop", via: "message", done: true, at: "2026-11-29T14:30:00Z", href: "#messages/m2", title: "Send the made-up form back to the store" };
const decision = { key: "m:m3", kind: "message", id: "m3", needs: "decision", from: "Drop", type: "decision", title: "Keep the made-up release day?" };
const reply = { key: "m:m4", kind: "message", id: "m4", needs: "reply", from: "Atlas", type: "ask", title: "Which made-up cover do you want?" };

test("pulse words: questions and notifications, singular for one, and the caught-up line", () => {
  assert.equal(V.homePulse({ questions: 2, notes: 5 }).line, "2 questions · 5 notifications");
  assert.equal(V.homePulse({ questions: 1, notes: 1 }).line, "1 question · 1 notification");
  assert.equal(V.homePulse({ questions: [{}], notes: [] }).line, "1 question · 0 notifications", "the lists themselves can be handed over");
  const none = V.homePulse({ questions: 0, notes: 0 });
  assert.equal(none.caughtUp, true);
  assert.equal(none.line, "You're all caught up");
  assert.deepEqual([V.homePulse({ questions: 2, notes: 5 }).questions, V.homePulse({ questions: 2, notes: 5 }).notes], [2, 5]);
  assert.equal(V.homePulse({}).line, "You're all caught up");
  /* the headline keeps .pulse-n, the element js/hq-numbers.js rolls */
  assert.match(V.homeHtml({ pulse: V.homePulse({ questions: 2, notes: 5 }) }), /<p class="pulse-n">2 questions · 5 notifications<\/p>/);
  assert.match(read("js/hq-numbers.js"), /\.view \.pulse-n/);
  /* each part of the line is a number that can roll on its own */
  assert.deepEqual(L.odoPlan("2 questions · 5 notifications", "1 question · 5 notifications").filter((p) => p.digit).map((p) => p.from + ">" + p.to), ["2>1", "5>5"]);
});

test("question or notification: the page's own rule for a board without groups, and the server's word when it is there", () => {
  const g = (x) => L.needGroup(x);
  /* review focus 1: the duty chase (a message from HQ that needs an action) is a note, never a question */
  assert.equal(g(chase), "note");
  assert.equal(g({ kind: "message", from: "HQ", needs: "decision" }), "note", "any message from HQ, whatever it needs");
  assert.equal(g(action), "note", "a bot that only asks him to do something");
  assert.equal(g(decision), "question");
  assert.equal(g(reply), "question");
  for (const kind of ["card", "yes", "dispute", "spotify"]) assert.equal(g({ kind, from: "HQ" }), "question", kind);
  for (const kind of ["signin", "access", "account", "handle", "task"]) assert.equal(g({ kind }), "note", kind);
  /* the server's group wins over the page's rule */
  assert.equal(g({ kind: "task", group: "question" }), "question");
  assert.equal(g({ kind: "card", group: "note" }), "note");
  /* fans are off HQ: an item from an older copy of the board is on neither list */
  assert.equal(g({ kind: "fan", key: "fan:x", group: "question" }), "");
  const split = L.homeSplit([decision, chase, { kind: "fan", key: "fan:x" }, reply, signin]);
  assert.deepEqual(split.questions.map((x) => x.key), ["m:m3", "m:m4"]);
  assert.deepEqual(split.notes.map((x) => x.key), ["m:m1", "sign:meta"]);
});

test("note row: ✕ for information, Done for a to-do, Reply where a bot can take an answer; the text is escaped", () => {
  const hq = V.noteRowHtml(chase, { now: NOW });
  assert.match(hq, /^<li class="note tone-red" data-nk="m:m1">/, "a missed duty is red");
  assert.match(hq, /data-nact="clear"/);
  assert.match(hq, /aria-label="Clear"/);
  assert.doesNotMatch(hq, /data-nact="done"|data-nact="reply"/, "nothing to answer: a missed duty is not something he responds to");
  assert.match(hq, /<a class="note-t" href="#team">/, "the line opens where it lives");
  assert.match(hq, /<p class="note-m">HQ · 2 h ago<\/p>/, "who and when, small");
  const sign = V.noteRowHtml(signin, { now: NOW });
  assert.match(sign, /class="note tone-amber"/, "a to-do is a heads-up");
  assert.match(sign, /data-nact="done"/);
  assert.doesNotMatch(sign, /data-nact="clear"/);
  /* the server's note says what its row has */
  const both = V.noteRowHtml({ ...action, group: "note", type: "note", done: true, reply: true }, { now: NOW });
  assert.match(both, /data-nact="done"[^>]*>Done</);
  assert.match(both, /data-nact="reply"[^>]*>Reply</);
  assert.doesNotMatch(both, /<textarea/, "the reply box opens only on Reply");
  assert.match(V.noteRowHtml({ ...action, type: "note", done: true, reply: true }, { now: NOW, open: true }), /<textarea[^>]*data-nf="text"[^>]*data-nk="m:m2"/);
  const info = V.noteRowHtml({ ...action, type: "note", done: false, reply: false }, { now: NOW });
  assert.match(info, /data-nact="clear"/);
  assert.doesNotMatch(info, /data-nact="done"/);
  /* an account that needs a look (an older copy says href #growth): red, ✕, and no dead link */
  const acct = V.noteRowHtml({ key: "a:tiktok", kind: "account", id: "tiktok", type: "link", via: "", title: "TikTok needs a look", href: "#growth" });
  assert.match(acct, /class="note tone-red"/);
  assert.match(acct, /<span class="note-t">TikTok needs a look<\/span>/);
  assert.match(acct, /data-nact="clear"/);
  /* one of the page's own alerts: ✕ only, where it lives as the small text */
  /* 29 Nov 2026 (Luke: "ads and pages should be the same"): the cap alert opens the month's ad spend on Pages (it was #ads / "Ads") */
  const mine = L.clientNotes([{ key: "cap", text: "Ad spend is past 900", href: "#pages/spend" }], [], {})[0];
  const row = V.noteRowHtml(mine, { now: NOW });
  assert.match(row, /data-nk="x:cap"/);
  assert.match(row, /<a class="note-t" href="#pages\/spend">Ad spend is past 900<\/a>/);
  assert.match(row, /<p class="note-m">Pages<\/p>/);
  assert.match(row, /data-nact="clear"/);
  assert.doesNotMatch(row, /data-nact="done"|data-nact="reply"/);
  /* nothing a bot wrote is ever markup */
  const bad = V.noteRowHtml({ ...chase, key: 'k"><b>', title: "<b>bold</b> & <script>x</script>" }, { now: NOW });
  assert.doesNotMatch(bad, /<b>|<script>/);
  assert.match(bad, /&lt;b&gt;bold&lt;\/b&gt; &amp; &lt;script&gt;/);
  assert.equal(V.noteRowHtml(null), "");
});

test("the page's own alerts are notifications too: after the server's, never said twice, cleared until the words change", () => {
  const alerts = [
    { key: "msgs", text: "2 messages are waiting on you", href: "#messages" },
    { key: "spotify", text: "Spotify for Artists shows 1 song that didn't go through the pipeline: say what it is", href: "#releases/spotify" },
    { key: "cap", text: "Past the stop line on Luke's call: USD 910 of 1,000", href: "#pages/spend", tone: "amber" },
    { key: "dutylate:D-nova-1", text: "Nova's duty is late (due 08:05): Reset the duties", href: "#team" },
    { key: "duty:D-kevin-1", text: "Kevin's duty is blocked: the login expired", href: "#team" },
    { key: "quiet:Steve", text: "Steve hasn't logged a number for 4 days", href: "#team" },
    { key: "key", text: "The Meta key has expired: make a new one", href: "#health" },
  ];
  const notes = L.clientNotes(alerts, [chase], {});
  assert.deepEqual(notes.map((n) => n.key), ["x:cap", "x:duty:D-kevin-1", "x:quiet:Steve", "x:key"],
    "the messages and the Spotify line are already on Home; Nova's late duty is HQ's chase note");
  assert.deepEqual(notes.map((n) => n.tone), ["amber", "red", "amber", "red"]);
  assert.ok(notes.every((n) => n.local === true));
  assert.equal(notes.find((n) => n.key === "x:key").where, "Data health");
  /* without HQ's chase note the late duty is said by the page */
  assert.ok(L.clientNotes(alerts, [], {}).some((n) => n.key === "x:dutylate:D-nova-1"));
  assert.ok(L.clientNotes(alerts, [signin], {}).some((n) => n.key === "x:dutylate:D-nova-1"), "another bot's note is not a chase");
  /* cleared on this device: off the list while its words are the same, back when they change */
  const cleared = { "x:quiet:Steve": L.alertPrint("Steve hasn't logged a number for 4 days") };
  assert.equal(L.clientNotes(alerts, [chase], { "x:quiet:Steve": L.notePrint("Steve hasn't logged a number for 4 days") }).some((n) => n.key === "x:quiet:Steve"), false, "a print made before 30 Nov still counts while the words are exactly the same");
  assert.equal(L.clientNotes(alerts, [chase], cleared).some((n) => n.key === "x:quiet:Steve"), false);
  /* 30 Nov 2026: a number moving is the same alert (HQLib.alertPrint); new words show it again */
  const later = alerts.map((a) => (a.key === "quiet:Steve" ? { ...a, text: "Steve hasn't logged a number for 5 days" } : a));
  assert.equal(L.clientNotes(later, [chase], cleared).some((n) => n.key === "x:quiet:Steve"), false);
  const reworded = alerts.map((a) => (a.key === "quiet:Steve" ? { ...a, text: "Steve's sign-in has stopped working" } : a));
  assert.equal(L.clientNotes(reworded, [chase], cleared).some((n) => n.key === "x:quiet:Steve"), true);
  assert.notEqual(L.notePrint("a"), L.notePrint("b"));
  assert.deepEqual(L.clientNotes(null, null, null), []);
});

test("the red number: every row Home shows, after this device's clears", () => {
  const items = [decision, reply, chase, signin, action];
  const alerts = [{ key: "cap", text: "Ad spend is past 900", href: "#pages/spend" }, { key: "key", text: "The Meta key has expired: make a new one", href: "#health" }];
  assert.equal(L.homeCount(items, alerts, { "x:key": L.notePrint("The Meta key has expired: make a new one") }), 6, "2 questions + 3 notes + 2 alerts, 1 cleared");
  assert.equal(L.homeCount(items, alerts, {}), 7);
  assert.equal(L.homeCount([], [], {}), 0, "nothing: the pill is hidden");
  /* the pill is in the Home tab's own nav item, hidden until there is a number; the old sun is a house */
  const item = PAGE.match(/<button[^>]*data-farea="home"[^>]*>[^]*?<\/button>/)[0];
  assert.match(item, /<span>Home<\/span><i class="nbadge fmb-red" id="fmHomeDot" hidden><\/i>/);
  assert.doesNotMatch(PAGE,/id="homeBadge"/);
  assert.equal(PAGE.split('id="fmHomeDot"').length-1,1);
  const current=read("js/hq-edits.js");
  assert.match(current,/badge\("fmHomeDot", hn.length/);
  assert.match(current,/new CustomEvent\("hq:home", \{detail:\{count:hn.length/);
  // Preserve the dormant helper tests below.
  /* drawBadge: hidden at 0, the number when there is one */
  const el = { hidden: true, textContent: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  const box = { $: (id) => (id === "homeBadge" ? el : null), Math, Number, String };
  vm.runInNewContext(fnSource(PHONE, "drawBadge") + "; drawBadge(6);", box);
  assert.deepEqual([el.hidden, el.textContent], [false, "6"]);
  vm.runInNewContext(fnSource(PHONE, "drawBadge") + "; drawBadge(0);", box);
  assert.deepEqual([el.hidden, el.textContent], [true, ""]);
  vm.runInNewContext(fnSource(PHONE, "drawBadge") + "; drawBadge(140);", box);
  assert.equal(el.textContent, "99+");
  /* Home says its number to the apps' badge (js/hq-app.js), and the pill is drawn in the same pass */
  const draw = fnSource(PHONE, "drawHome");
  assert.match(draw, /drawBadge\(total\)/);
  assert.match(draw, /new CustomEvent\("hq:home", \{ detail: \{ count: total/);
});

test("home order: Questions for you, Notifications, the stats, Best post right now; no account dots", () => {
  const draw = fnSource(PHONE, "drawHome");
  const at = ["Questions for you", "Notifications", "homeStatsHtml", "Best post right now"].map((s) => draw.indexOf(s));
  assert.ok(at.every((i) => i >= 0), "all four are drawn: " + at.join(","));
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in Luke's order");
  assert.doesNotMatch(PHONE, /healthDots\(/);
  assert.doesNotMatch(PHONE, /class="adots"|#growth/);
  /* the markup keeps that order, with the milestones just under the stats and the release after the best post */
  const html = V.homeHtml({ pulse: V.homePulse({ questions: 1, notes: 1 }), questions: "<section>Q</section>", notes: "<section>N</section>", stats: '<section class="hstats"></section>',
    milestones: [{ line: "Made Up passed 100,000 streams", source: "Spotify streams logged" }], best: '<section class="bestnow"></section>', hero: { reported: true, id: "madeup", title: "Made Up", when: "3 days" } });
  const order = ['class="pulse-n"', "<section>Q", "<section>N", 'class="hstats"', 'class="miles"', 'class="bestnow"', 'class="rhero"'].map((s) => html.indexOf(s));
  assert.ok(order.every((i) => i >= 0), order.join(","));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  /* review focus 2: nothing waiting = the caught-up line, no empty headings (a part with nothing is "") */
  const empty = V.homeHtml({ pulse: V.homePulse({ questions: 0, notes: 0 }), questions: "", notes: "", stats: "", best: "", hero: { reported: false } });
  assert.match(empty, /<p class="pulse-n">You(?:'|&#39;)re all caught up<\/p>/);
  assert.doesNotMatch(empty, /Questions for you|Notifications/);
  assert.match(draw, /split\.questions\.length \? '<section[^']*aria-label="Questions for you"/, "the heading is only drawn with a question under it");
  assert.match(draw, /notes\.length \? '<section[^']*aria-label="Notifications"/);
});

test("stats: the four follower cards and the monthly listeners; a missing number says not reported, never 0", () => {
  const series = [{ d: "2026-11-26", v: 13200 }, { d: "2026-11-27", v: 13362 }, { d: "2026-11-28", v: 13509 }];
  const html = L.homeStatsHtml({ growth: [{ platform: "Instagram", followers: 13509, day: 147, d7: 1203, series }, { platform: "YouTube", followers: 1830, day: 0, week: -4 }],
    artist: { monthly: 52310, change: 310, changeDays: 7, brazil: 9870, brazilShare: 19, lastDay: "2026-11-28", series } });
  assert.match(html, /^<section class="hstats"/);
  assert.equal(html.split('<article class="tile ghead').length - 1, 5, "four follower cards and the listeners card");
  const card = (name) => html.slice(html.indexOf("<h3>" + name + "</h3>"), html.indexOf("</article>", html.indexOf("<h3>" + name + "</h3>")));
  assert.match(card("Instagram"), /<div class="big num">13,509<\/div>/);
  assert.match(card("Instagram"), /Today \+147 · 7 days \+1,203/);
  assert.match(card("Instagram"), /class="hqchart/, "its chart");
  assert.match(card("TikTok"), /<div class="big num"><span class="gmiss">not reported<\/span><\/div>/);
  assert.match(card("TikTok"), /Today <span class="gmiss">not reported<\/span> · 7 days <span class="gmiss">not reported<\/span>/);
  assert.match(card("YouTube"), /<p class="lbl">Subscribers<\/p>/);
  assert.match(card("YouTube"), /Today 0 · 7 days −4/, "a real zero is a zero; a week of the older shape still reads");
  assert.match(card("Spotify"), /not reported/);
  assert.match(card("Spotify monthly listeners"), /<div class="big num">52,310<\/div>/);
  assert.match(card("Spotify monthly listeners"), /\+310 in 7 days · Brazil 9,870 \(19%\) · logged Sat 28 Nov/);
  assert.doesNotMatch(html, /<div class="big num">0<\/div>/);
  /* in Luke's order: TikTok, Instagram, YouTube, Spotify, then the listeners */
  const at = ["<h3>TikTok", "<h3>Instagram", "<h3>YouTube", "<h3>Spotify</h3>", "<h3>Spotify monthly listeners"].map((s) => html.indexOf(s));
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  /* nothing logged at all: every card is there and says so */
  const bare = L.homeStatsHtml({});
  assert.equal(bare.split("not reported").length - 1 >= 5, true);
  assert.match(bare, /<h3>Spotify monthly listeners<\/h3>/);
  assert.doesNotMatch(bare, /<div class="big num">0</);
  /* the big numbers are .big, so js/hq-numbers.js rolls them */
  assert.match(read("js/hq-numbers.js"), /\.view \.big/);
  /* the file is the stats and nothing else */
  const growth = read("js/hq-growth.js");
  assert.doesNotMatch(growth, /growthHtml|posttable|What worked this week|Spark ideas|tiktokFans|fan_signals/);
});

test("best post right now: the top post and the runner-up, how fresh it is, and no Yes / No", () => {
  const ranking = { ranked: [
    { caption: "Made Up out now", song: "Made Up", link: "https://example.com/a", thumb: "https://example.com/a.jpg", rate: 0.12, views: 100, engaged: 12, likes: 8, comments: 1, saves: 2, shares: 1, deep: 0.03, paid: { spend: 4, currency: "USD", engaged: 10, costPerEng: 0.4 } },
    { caption: "Another clip", link: "https://example.com/b", rate: 0.05, views: 80, engaged: 4, likes: 3, comments: 1, saves: 0, shares: 0, deep: 0 },
  ] };
  /* a Forge decision is waiting: the card still has no buttons (the question is a card under Questions) */
  const pick = L.mondayPick(ranking, null, [{ title: "Made Up", cover: "/assets/made-up.jpg" }]);
  assert.equal(pick.decisionId, "");
  const html = V.bestPostHtml(pick, { title: "Best post right now", readAt: NOW - 25 * 60000, now: NOW });
  assert.match(html, /<h2 class="t-lbl">Best post right now<\/h2>/);
  assert.doesNotMatch(html, /data-decide|data-nact|<button/);
  assert.doesNotMatch(html, /Monday pick/);
  const fresh = html.match(/<p class="bfresh">([^<]*)<\/p>/);
  assert.ok(fresh, "one small line says how fresh it is");
  assert.match(fresh[1], /^Instagram read .* ago$/);
  assert.equal(fresh[1], "Instagram read 25 min ago");
  assert.match(html, /Top post/); assert.match(html, /Runner-up/);
  assert.match(html, /12\.00% engaged/);
  assert.match(html, /Cost per engagement: USD 0\.400/);
  assert.equal(html.split("Cost per engagement").length - 1, 1, "only on the boosted one");
  assert.match(html, /<img src="https:\/\/example\.com\/a\.jpg"/);
  /* never read: no made-up freshness; nothing ranked: no card */
  assert.doesNotMatch(V.bestPostHtml(pick, { now: NOW }), /Instagram read/);
  assert.equal(V.bestPostHtml(null, {}), "");
  assert.equal(V.bestPostHtml(L.mondayPick({ ranked: [] }, null, []), {}), "");
  /* the page hands over no decision, and takes the freshness from the reader's own status (the field the status line uses) */
  const best = fnSource(PHONE, "bestHtml");
  assert.match(best, /L\.mondayPick\(ranking, null, songs\)/);
  assert.match(best, /st\.lastOkAt/);
  assert.match(read("js/hq-lib.js"), /st\.lastOkAt \? "read " \+ ago\(/);
  assert.doesNotMatch(PHONE, /<h2>Monday pick|function mondayHtml|pick\.decisionId/);
});

test("the Growth & Fans tab is gone: no view, no nav item, and its old addresses open Home", () => {
  assert.doesNotMatch(PAGE, /id="growth"/);
  assert.doesNotMatch(PAGE, /href="#growth/);
  assert.doesNotMatch(PAGE, /data-tab="growth"/);
  /* 29 Nov 2026, later the same day (Luke: "ads and pages should be the same"): the Ads tab is gone as well */
  /* 29 Nov 2026, later again (Luke: "merge it and the upcoming section"): Upcoming is part of Songs; five tabs, no More */
  assert.match(SHELL, /var TABS = \["today", "songs", "pages", "team", "profiles"\];/);
  assert.doesNotMatch(SHELL, /var MORE\b/);
  /* review focus 3: #growth, #growth/fans and #fans land on Home, never a blank view. The shell's own route(), run. */
  const alias = Function("return (" + SHELL.match(/var ALIAS = (\{[^}]*\});/)[1] + ")")();
  assert.equal(alias.growth, "today");
  assert.equal(alias.fans, "today");
  for (const hash of ["#growth", "#growth/fans", "#growth/anything-else", "#fans"]) {
    const shown = [], location = { hash, pathname: "/hq", search: "" };
    const box = { location, TABS: ["today", "songs", "pages", "profiles", "releases", "team"], ALIAS: alias, KEY: "bs_hq_tab", localStorage: { getItem: () => null },
      history: { replaceState: (a, b, url) => { location.hash = url.slice(url.indexOf("#")); } }, show: (t) => shown.push(t) };
    vm.runInNewContext(fnSource(SHELL, "tabFromHash") + fnSource(SHELL, "route") + "; route();", box);
    assert.deepEqual(shown, ["today"], hash + " opens Home");
    assert.equal(location.hash, "#today", hash + " is rewritten");
  }
  /* a "last tab" of growth kept on this device opens Home too */
  const shown = [], location = { hash: "", pathname: "/hq", search: "" };
  vm.runInNewContext(fnSource(SHELL, "tabFromHash") + fnSource(SHELL, "route") + "; route();", { location, TABS: ["today", "songs"], ALIAS: alias, KEY: "bs_hq_tab",
    localStorage: { getItem: () => "growth" }, history: { replaceState: (a, b, url) => { location.hash = url.slice(url.indexOf("#")); } }, show: (t) => shown.push(t) });
  assert.deepEqual(shown, ["today"]);
  /* the tab's title and the view's heading */
  assert.doesNotMatch(PAGE, /id="todayTitle"|id="today"/);
  assert.doesNotMatch(PAGE, /id="attnCard"|id="attnList"/, "the Needs attention card is gone: those alerts are notifications");
  assert.doesNotMatch(HQJS, /"attnCard"|"attnList"|function drawGrowth|function drawFans|drawGrowth\(|drawFans\(/);
  /* Search knows Home, and no longer offers Growth & Fans or Fans */
  const tabs = L.cmdIndex({}).filter((x) => x.kind === "tab");
  assert.equal(tabs[0].label, "Home");
  assert.equal(tabs.some((x) => /growth|fans/i.test(x.href + x.label)), false);
  assert.equal(L.cmdResults(L.cmdIndex({}), "home")[0].href, "#today");
  assert.equal(L.cmdResults(L.cmdIndex({}), "followers")[0].href, "#today", "the follower numbers are found on Home");
});

test("The older Instagram reader has no account actions or Profiles host in Ads", () => {
  assert.doesNotMatch(PAGE,/id="(?:igBox|igForm|igRead|igOff|profiles)"/);
  const draw = fnSource(HQJS, "drawInstagram");
  for (const s of ["igStatusLine", 'id="igForm"', 'id="igRead"', 'id="igOff"', "Our own accounts"]) assert.ok(draw.includes(s), s);
  assert.doesNotMatch(draw, /needsReply|fanInbox|Newest comments|countries|Needs a reply/);
});

/* 30 Nov 2026 (clears sync, Luke: "if i delete notifications on my mac or on my phone it should sync across all
   devices"): the title said one of the page's alerts "never leaves this device". It is still kept on this device at
   once (what this test checks), and its ✕ is now ALSO posted to the desk as a mark: tests/hq-clear-sync.test.mjs. */
test("clearing a notification: ✕ tells no bot, Done on a to-do still does; one of the page's alerts is kept on this device at once", () => {
  const calls = [];
  const box = { HQ: { postJSON: (path, body) => { calls.push({ path, body: JSON.parse(JSON.stringify(body)) }); return "sent"; } }, String, window: {} };
  const send = (x, act, text) => { calls.length = 0; vm.runInNewContext(fnSource(PHONE, "nSend") + "; nSend(x, act, text);", { ...box, x, act, text }); return calls.slice(); };
  /* review focus 4 */
  assert.deepEqual(send(chase, "clear"), [{ path: "/api/staff/resolve", body: { id: "m1", note: "cleared" } }], "a message is settled as cleared: no new message");
  assert.deepEqual(send(signin, "clear"), [{ path: "/api/staff/need", body: { key: "sign:meta", choice: "clear", text: "Cleared" } }], "a mark with choice clear, and no `to`: nobody is told");
  assert.deepEqual(send({ key: "a:tiktok", kind: "account", via: "" }, "clear"), [{ path: "/api/staff/need", body: { key: "a:tiktok", choice: "clear", text: "Cleared" } }], "an account note can be cleared too");
  assert.deepEqual(send(signin, "done"), [{ path: "/api/staff/need", body: { key: "sign:meta", to: "Forge", text: "Done: Sign in to the made-up ads account", choice: "done" } }], "Done still tells the bot");
  assert.deepEqual(send(action, "done"), [{ path: "/api/staff/resolve", body: { id: "m2", note: "done" } }]);
  assert.doesNotMatch(fnSource(PHONE, "nSend"), /fan/i);
  /* the page's own alert: kept on this device (localStorage bs_hq_cleared) by keepHere, which sends nothing itself;
     the sample never writes there */
  assert.match(PHONE, /var CLEARED = "bs_hq_cleared"/);
  const store = {};
  const env = (sample) => ({ window: { HQ: { sample } }, HQ: { sample }, localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } }, JSON, Array, Object, Promise,
    CLEARED: "bs_hq_cleared", memCleared: {}, goneHere: {} });
  const src = fnSource(PHONE, "clearedMap") + fnSource(PHONE, "saveCleared") + fnSource(PHONE, "keepHere") + fnSource(PHONE, "forgetGone");
  const real = env(false);
  vm.runInNewContext(src + '; keepHere({ key: "x:cap", local: true, print: "abc" });', real);
  assert.deepEqual(JSON.parse(store.bs_hq_cleared), { "x:cap": "abc" });
  /* an alert that is no longer raised is forgotten, so the same alert another day shows again */
  vm.runInNewContext(src + '; var m = clearedMap(); forgetGone(m, [{ key: "key" }]);', real);
  assert.deepEqual(JSON.parse(store.bs_hq_cleared), {});
  const sample = env(true);
  vm.runInNewContext(src + '; keepHere({ key: "x:key", local: true, print: "p" }); keepHere({ key: "m:m1" }); var out = [clearedMap()["x:key"], goneHere["m:m1"]];', sample);
  assert.deepEqual(Array.from(sample.out), ["p", 1]);
  assert.deepEqual(JSON.parse(store.bs_hq_cleared), {}, "the sample left this device's real clears alone");
  /* the click: a clear kept here does not go through nSend (30 Nov 2026: its own post to the desk is pushClears,
     never in the sample), and Home is drawn again once the answer is in */
  assert.match(PHONE, /\(here \? keepHere\(x\) : nSend\(x, act, text\)\)/);
  assert.match(PHONE, /if \(here && x\.local && x\.print && !HQ\.sample\) pushClears\(/);
  assert.match(PHONE, /var here = !!nNote\[key\] && \(act === "done" \|\| act === "clear"\) && \(!!x\.local \|\| !!HQ\.sample\);/);
  assert.match(PHONE, /var redraw = function \(\) \{ if \(epoch !== homeEpoch\) return; unlock\(\); drawHome\(\);/);
  assert.match(PHONE, /b\.closest\("\.needcard, \.note"\)/, "the answered-card motion runs on a notification row too");
});

test("no fans on the page", () => {
  for (const f of ["hq.html", "js/hq.js", "js/hq-lib.js", "js/hq-look.js", "js/hq-phone.js", "js/hq-growth.js", "js/hq-shell.js", "js/hq-staff.js"]) {
    const src = read(f);
    for (const s of ["Fan inbox", "fanTable", "growth-fans", "fanInbox", "fanCards", "FAN_INTRO", "Fan question"]) assert.equal(src.includes(s), false, f + " has no " + s);
  }
  assert.equal(L.fanFlagWord, undefined);
  assert.equal(V.fanCards, undefined);
  assert.equal(L.tiktokFans, undefined);
});

test("the look: motion CSS stays between its markers, the 16px field rule is last, and the page scripts stay ES5", () => {
  const css = PAGE.slice(PAGE.indexOf("<style>"), PAGE.indexOf("</style>"));
  const a = css.indexOf("==== MOTION A"), aEnd = css.indexOf("==== end MOTION A"), bEnd = css.indexOf("==== end MOTION B");
  /* Home's one motion rule (the smaller check on a notification row) is inside MOTION A */
  const rule = css.indexOf(".note.m-done .m-check svg");
  assert.ok(rule > a && rule < aEnd);
  /* Home's own CSS has no animation or transition of its own */
  const home = css.slice(css.indexOf("/* ---------- Home (29 Nov 2026"), a);
  assert.ok(home.length > 500);
  assert.doesNotMatch(home, /animation|transition|@keyframes/);
  /* nothing under 13px on Home */
  for (const m of home.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, m[0]);
  assert.match(css.slice(bEnd).trim(), /@media \(max-width:899px\)\{input,select,textarea\{font-size:16px !important\}\}$/);
  for (const f of ["js/hq-phone.js", "js/hq-growth.js", "js/hq-look.js", "js/hq-shell.js", "js/hq-app.js"]) {
    const src = read(f).replace(/\/\*[^]*?\*\//g, "");
    assert.doesNotMatch(src, /=>|\b(?:let|const)\s|`/, f + " is ES5");
  }
});
