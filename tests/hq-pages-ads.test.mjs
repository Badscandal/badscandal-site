/* Pages and Ads are one page (29 Nov 2026). Luke: "ads and pages should be the same ads just shows the amount spent
   so let's just move that to the bottom of the page, we can also condense the pages section … instead of having a
   live thing at the top to indicate the page is live we instead should just put a green dot here that shows its live
   … so each song i switch between shows it's live because otherwise the information in those cards just repeats
   everywhere else … bots and you section can be removed and thats where we can put the total ad spend per song, and
   meta events health can go … it's pointless to have since it works smoothly".
   Made-up names and numbers only: the repo is public. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), SHELL = read("js/hq-shell.js"), HQJS = read("js/hq.js"), PAGESJS = read("js/hq-pages.js");
const NOW = Date.parse("2026-11-29T15:00:00Z");

/* a function's whole source, by name (braces counted) */
function fnSource(src, name) {
  const start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " is in the file");
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  return src.slice(start, i + 1);
}
/* the #pages view, from its opening tag to its closing one */
function pagesView() {
  const start = PAGE.indexOf('<section class="card view pg" id="pages">');
  assert.ok(start >= 0, "the #pages view is on the page");
  return PAGE.slice(start, PAGE.indexOf("</section>", start));
}
const css = () => PAGE.slice(PAGE.indexOf("<style>"), PAGE.lastIndexOf("</style>"));

test("the Ads tab is gone: no view, no nav item, nothing on the page links to it", () => {
  assert.doesNotMatch(PAGE, /id="ads"/, "no Ads view");
  assert.doesNotMatch(PAGE, /href="#ads"/, "no link to it");
  assert.doesNotMatch(PAGE, /data-tab="ads"/, "not in the rail, the bar or the More sheet");
  /* 29 Nov 2026, later (Luke: "merge it and the upcoming section"): Upcoming is part of Songs, so five tabs fit the
     phone's bar and the More sheet is gone: Pages is on the bar itself */
  assert.match(SHELL, /var TABS = \["today", "songs", "pages", "team", "profiles"\];/);
  assert.doesNotMatch(SHELL, /var MORE\b/);
  assert.doesNotMatch(PAGE, /id="moreSheet"/);
  assert.equal(PAGE.split('data-tab="pages"').length - 1, 1, "once, in the nav");
  /* Home's cap card opens the month's ad spend on Pages */
  assert.match(PAGE, /<a class="t-card t-cap" id="capTile" href="#pages\/spend">/);
});

test("old #ads links, bookmarks and a kept last tab open Pages", () => {
  const alias = Function("return (" + SHELL.match(/var ALIAS = (\{[^}]*\});/)[1] + ")")();
  assert.equal(alias.ads, "pages");
  const TABS = Function("return " + SHELL.match(/var TABS = (\[[^\]]*\]);/)[1])();
  assert.equal(TABS.includes("ads"), false);
  const run = (hash, last) => {
    const shown = [], location = { hash, pathname: "/hq", search: "" };
    vm.runInNewContext(fnSource(SHELL, "tabFromHash") + fnSource(SHELL, "route") + "; route();", { location, TABS, ALIAS: alias, KEY: "bs_hq_tab",
      localStorage: { getItem: () => last || null }, history: { replaceState: (a, b, url) => { location.hash = url.slice(url.indexOf("#")); } }, show: (t) => shown.push(t) });
    return { shown, hash: location.hash };
  };
  for (const hash of ["#ads", "#ads/anything"]) assert.deepEqual(run(hash), { shown: ["pages"], hash: "#pages" }, hash);
  assert.deepEqual(run("", "ads"), { shown: ["pages"], hash: "#pages" }, "the last tab this device remembers");
  assert.deepEqual(run("", "growth").shown, ["today"], "as before");
  assert.deepEqual(run("", "nonsense").shown, ["today"]);
  assert.deepEqual(run("#pages/spend"), { shown: ["pages"], hash: "#pages/spend" }, "a place on Pages keeps its address");
});

test("Search has no Ads tab; its words find Pages", () => {
  const tabs = L.cmdIndex({}).filter((x) => x.kind === "tab");
  assert.deepEqual(tabs.map((x) => x.href), ["#today", "#songs", "#pages", "#profiles", "#team"]); /* 29 Nov 2026: no Upcoming tab (part of Songs) */
  for (const q of ["pages", "ad spend", "cap", "visits"]) assert.equal(L.cmdResults(L.cmdIndex({}), q)[0].href, "#pages", q);
});

test("the page's alerts about ads open Pages: the cap at the month's spend, an ad at the songs' list", () => {
  const cap = { status: "stop", spent: 910, amount: 1000, warn: 750, stop: 900, currency: "USD" };
  const sheet = { money: { cap, metaSource: { from: "meta", mismatch: ["2026-11-20"] } }, releases: [], sheetErrors: { Spend: { first: "#REF!" } }, team: {} };
  const ov = { recent: { ads7: [{ ad: "Clip 3", spend: 17.5, taps: 0, currency: "USD" }], days: [{ spend: 12, taps: 0 }] }, yesterday: { currency: "USD" } };
  const a = L.attention({ sheet, ov });
  const href = (k) => (a.find((x) => x.key === k) || {}).href;
  assert.equal(a.some((x) => /^#ads/.test(x.href || "")), false, "nothing opens the tab that is gone");
  assert.equal(href("cap"), "#pages/spend");
  assert.equal(href("mismatch"), "#pages/spend");
  assert.equal(href("sheet:Spend"), "#pages/spend");
  assert.equal(href("ad:Clip 3"), "#pages/adsongs");
  assert.equal(href("ytaps"), "#pages/adsongs");
  for (const status of ["lukes_call", "over", "warn"]) {
    assert.equal(L.attention({ sheet: { ...sheet, money: { cap: { ...cap, status } } } }).find((x) => x.key === "cap").href, "#pages/spend", status);
  }
  /* on Home it says where it lives: Pages */
  const note = L.clientNotes(a.filter((x) => x.key === "cap"), [], {})[0];
  assert.equal(note.where, "Pages");
  assert.equal(note.href, "#pages/spend");
  /* Monday's ad check in the next 7 days */
  const week = L.weekAhead({ today: "2026-11-18", releases: [], homeCard: null });
  assert.deepEqual(week.map((x) => [x.kind, x.href]), [["ads", "#pages/adsongs"]]);
  /* both places are on the page, each on its own card's heading (js/hq-shell.js focusSub jumps to "pages-" + the place) */
  const view = pagesView();
  assert.ok(view.indexOf('id="pages-adsongs"') > view.indexOf('id="adsSongs"') && view.indexOf('id="pages-adsongs"') < view.indexOf('id="adsSongList"'));
  assert.ok(view.indexOf('id="pages-spend"') > view.indexOf('id="adsTotal"') && view.indexOf('id="pages-spend"') < view.indexOf('id="adsTotalNum"'));
});

test("Pages, top to bottom: the picker with its dot, people only, the page's numbers, ad spend per song, the visit log, the month's ad spend", () => {
  const view = pagesView();
  const at = (s) => view.indexOf(s);
  const order = ['class="picker"', 'id="tHumans"', 'id="kTaps"', 'id="mSent"', 'id="adsSongList"', 'id="logBody"', 'id="adsTotal"'];
  for (const s of order) assert.ok(at(s) > 0, s + " is inside #pages");
  assert.deepEqual(order.map(at), order.map(at).sort((a, b) => a - b), "in this order");
  assert.equal(PAGE.split('id="adsSongList"').length - 1, 1);
  assert.equal(PAGE.split('id="adsTotal"').length - 1, 1);
  /* the per-song card says what it is */
  assert.match(view, /<h3 id="pages-adsongs">Ad spend per song<\/h3><p class="sub">Tap a song to see what its ads cost\./);
  /* the month's ad spend keeps every part: total, platforms, the cap bar with its two marks, the message, Luke's call */
  const total = view.slice(at('id="adsTotal"'));
  for (const id of ["adsRange", "adsTotalNum", "adsPlat", "adsCap", "capMonth2", "capSpent2", "capFill2", "capWarn2", "capStop2", "capMsg", "capCall"]) assert.match(total, new RegExp('id="' + id + '"'), id);
  assert.match(total, /<h3 id="pages-spend">Total ad spend<\/h3>/);
  /* a Spend tab that can't be read is said here now */
  assert.ok(at('id="errAds"') > 0);
  /* the subtitle fits the new page; people only / everyone stays */
  assert.match(view, /<h2>Pages<\/h2><p class="sub">Our song pages, people only, then what the ads cost\. The date range is at the top\.<\/p>/);
  assert.match(view, /<button type="button" id="tHumans" class="on">Humans only<\/button><button type="button" id="tBots">Show everyone \(incl\. bots\)<b id="botN">0<\/b><\/button>/);
});

test("the ad cards are drawn as before: per song with its taps, cost and ads; Luke's call is display only", () => {
  const draw = fnSource(HQJS, "drawAdsTop");
  assert.match(draw, /L\.adsBySong\(\{ ov: ov, rows: rows \}\)/);
  assert.match(draw, /paintBar\(c, "capFill2", "capWarn2", "capStop2"\)/);
  assert.match(draw, /drawCapCall\(\);/);
  assert.match(draw, /kv\("Real Spotify taps", fmt\(s\.taps\)\) \+ kv\("Cost per tap", s\.cpt\)/);
  assert.match(HQJS, /function drawOverview\(\) \{[^\n]*drawAdsTop\(\);/);
  assert.ok(fnSource(HQJS, "drawSheet").includes("drawAdsTop"), "drawn again when the sheet answers");
  /* Luke's call: his own note to the desk, nothing else. It never names an ad, a campaign or Meta. */
  const call = HQJS.slice(HQJS.indexOf("function drawCapCall("), HQJS.indexOf("/* ---------- the Instagram reader"));
  assert.equal((call.match(/postJSON\(/g) || []).length, 1);
  assert.match(call, /postJSON\("\/api\/staff\/capover", act === "off" \? \{ off: true \} : \{ note: capNote \}\)/);
  assert.doesNotMatch(call, /graph\.facebook|\/api\/admin|pause|campaign_id/i);
  assert.match(call, /if \(sample \|\| capBusy\) return;/, "switched off in the sample");
});

test("Meta events health is gone from the page; the server still keeps the record", () => {
  assert.doesNotMatch(PAGE, /id="healthCard"|Meta events health/);
  for (const id of ["mstat", "mstatTxt", "hPill", "hSent", "hRec", "hErr", "hTaps", "hRangeLbl", "hRange", "hBlocked", "hLastOk", "hLastErr", "hErrMsg", "hTest"]) {
    assert.doesNotMatch(PAGE, new RegExp('id="' + id + '"'), id);
    assert.equal(HQJS.includes('$("' + id + '")'), false, "js/hq.js no longer reaches for #" + id);
  }
  assert.doesNotMatch(HQJS, /function drawHealth\(|drawHealth\(\)/);
  assert.doesNotMatch(css(), /\.mstat\b|\.pg \.trio\b|\.pg \.warnbox\b/, "its CSS went with it");
  /* the header's "Sources" panel is another thing and stays */
  assert.match(PAGE, /id="healthSheet"/); assert.match(HQJS, /function drawDataHealth\(/);
  assert.match(read("netlify/functions/admin.mjs"), /loadHealth\(env\.stats, r\.days\)/, "the server's part is untouched");
});

test("Bots & you is gone; a device already set not to count stays not counted", () => {
  assert.doesNotMatch(PAGE, /Bots &amp; you|Bots & you/);
  for (const id of ["bHidden", "bReasons", "botsBtn", "meState", "meBtn"]) {
    assert.doesNotMatch(PAGE, new RegExp('id="' + id + '"'), id);
    assert.equal(PAGESJS.includes('$("' + id + '")'), false, "js/hq-pages.js no longer reaches for #" + id);
  }
  assert.doesNotMatch(PAGE, /nostat=1/, "the Instagram note went with the card");
  assert.doesNotMatch(PAGESJS, /function drawBots\(|drawBots\(\)|\/api\/admin\/exclude"/);
  assert.doesNotMatch(css(), /\.me-state\b/);
  /* the toggle still asks for bots=1 and is remembered */
  assert.match(PAGESJS, /if \(state\.bots\) q\.set\("bots", "1"\);/);
  assert.match(PAGESJS, /\$\("tBots"\)\.addEventListener\("click"/);
  /* the counting itself: the song pages and the home page still file this browser's visits as "me", the server
     still reads its cookie, and ?nostat=1 / ?nostat=0 on a page still sets and clears it */
  for (const f of ["js/song.js", "js/count.js"]) { assert.match(read(f), /bs_nostat/, f); assert.match(read(f), /q\.has\("nostat"\)/, f); }
  assert.match(read("netlify/functions/hit.mjs"), /readCookie\(req\.headers\.get\("cookie"\), "bs_nostat"\) === "1" \? "me"/);
  assert.match(read("netlify/functions/admin.mjs"), /const NOSTAT = "bs_nostat";/);
});

test("the three page rows and the three Song pages cards are gone", () => {
  assert.doesNotMatch(PAGE, /id="songTiles"|class="songtiles"/);
  assert.doesNotMatch(css(), /#songTiles|\.songtiles|\.stile\b|\.siterow\b/);
  assert.doesNotMatch(HQJS, /function drawSongTiles\(|drawSongTiles\(\)|siteRows|class="siterow"|class="sth"|stpick/);
  assert.equal(globalThis.HQLook && globalThis.HQLook.siteRows, undefined);
});

const song = (o) => ({ id: "glassheart", title: "Glass Heart", date: "2026-10-30", track: true, people: 30, taps: 9, ...o });
test("pageLive: green when the page is live, grey when it is not (the rule the Song pages cards used)", () => {
  const o = { today: "2026-11-29", now: NOW, builds: [] };
  assert.deepEqual(L.pageLive(song(), o), { live: true, cls: "livedot", words: "Live" });
  /* live with a change waiting on his yes: still live */
  const waiting = L.pageLive(song(), { ...o, builds: [{ slug: "glassheart", state: "waiting on Luke" }] });
  assert.equal(waiting.live, true); assert.equal(waiting.cls, "livedot");
  assert.equal(waiting.words, "Live · a change is waiting on your yes");
  /* before its day the page is up too (the countdown) */
  assert.equal(L.pageLive(song({ date: "2026-12-11", track: false }), o).live, true);
  /* on its way, or the last change failed: not said to be live */
  const going = L.pageLive(song(), { ...o, builds: [{ slug: "glassheart", state: "sent to GitHub 11-29 10:00: not live yet" }] });
  assert.deepEqual([going.live, going.cls], [false, "livedot off"]);
  assert.match(going.words, /^Going live: sent to GitHub/);
  const failed = L.pageLive(song(), { ...o, builds: [{ slug: "glassheart", state: "not done: the cover could not be read" }] });
  assert.deepEqual([failed.live, failed.cls], [false, "livedot off"]);
  assert.match(failed.words, /^The last change didn't go live: the cover could not be read/);
  /* another song's build says nothing about this one */
  assert.equal(L.pageLive(song(), { ...o, builds: [{ slug: "papermoon", state: "not done: x" }] }).live, true);
  /* a page with no day and no build is not set up; nothing known yet is grey, never green */
  assert.deepEqual(L.pageLive({ id: "newone", title: "New One", date: "" }, o), { live: false, cls: "livedot off", words: "Not set up yet" });
  assert.deepEqual(L.pageLive(null, o), { live: false, cls: "livedot off", words: "Not live" });
  assert.deepEqual(L.pageLive(undefined), { live: false, cls: "livedot off", words: "Not live" });
  /* the home page is the site itself */
  assert.deepEqual(L.pageLive({ id: "home" }, o), { live: true, cls: "livedot", words: "Live" });
});

test("the picker carries the dot, before the song's name, and it follows the song he picks", () => {
  assert.match(pagesView(), /<label class="picker"><img id="pickImg" alt=""><i class="livedot off" id="pickDot" role="img" aria-label="Not live"><\/i><select id="link" aria-label="Page"><\/select><\/label>/);
  /* drawPickDot, run: the overview's songs, the board's builds, the select's value */
  const dot = { className: "livedot off", title: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const sel = { value: "glassheart" };
  const box = { $: (id) => (id === "pickDot" ? dot : id === "link" ? sel : null), L, Date,
    ov: { songs: [song(), song({ id: "papermoon", title: "Paper Moon" })] },
    board: { pageBuilds: [{ slug: "papermoon", state: "sent to GitHub 11-29 10:00: not live yet" }] } };
  box.staffBoard = () => box.board;
  vm.runInNewContext(fnSource(HQJS, "drawPickDot") + "; this.draw = drawPickDot;", box);
  box.draw();
  assert.equal(dot.className, "livedot"); assert.equal(dot.attrs["aria-label"], "Live"); assert.equal(dot.title, "Live");
  sel.value = "papermoon"; box.draw();
  assert.equal(dot.className, "livedot off", "the other song's page is not live yet");
  assert.match(dot.attrs["aria-label"], /^Going live/);
  sel.value = "home"; box.draw();
  assert.equal(dot.className, "livedot");
  sel.value = "glassheart"; box.ov = null; box.draw();
  assert.equal(dot.className, "livedot off", "nothing read yet: grey, never a guess");
  /* nothing throws when the picker is not on the page */
  box.$ = () => null; box.draw();
  /* drawn with the overview, when the desk answers, when the Pages numbers arrive and the moment he switches */
  assert.match(HQJS, /function drawOverview\(\) \{[^\n]*drawPickDot\(\);/);
  assert.match(HQJS, /boardChanged: function \(\) \{[^\n]*drawPickDot\(\);/);
  assert.match(HQJS, /pickDot: drawPickDot/);
  assert.match(fnSource(PAGESJS, "render"), /if \(HQ\.pickDot\) HQ\.pickDot\(\);/);
  assert.match(HQJS, /ev\.target\.id === "link"\) drawPickDot\(\);/);
  /* green and grey are the page's own live dot */
  assert.match(css(), /\.livedot\{[^}]*background:var\(--spot\)/);
  assert.match(css(), /\.livedot\.off\{background:var\(--silver\)\}/);
});

test("nothing left on HQ says Ads › …: the Instagram box is on Profiles", () => {
  for (const f of ["hq.html", "js/hq.js", "js/hq-lib.js", "js/hq-look.js", "js/hq-phone.js", "js/hq-staff.js", "js/hq-pages.js", "netlify/lib/instagram.mjs", "netlify/lib/staff-tools.mjs"]) {
    assert.doesNotMatch(read(f), /Ads ›/, f);
  }
  assert.match(read("netlify/lib/instagram.mjs"), /paste the key in HQ \(Profiles › Instagram\)/);
});

test("the 16px field rule is still the last rule in the style", () => {
  assert.match(css().trim(), /@media \(max-width:899px\)\{input,select,textarea\{font-size:16px !important\}\}$/);
});
