// 19 Dec 2026: Checks and issue details remain visible with the platform and timestamp. Remove only Grok attribution.
/* HQ Edits › style banks, the PAGE (5 Dec 2026). Luke: "yes they can log the was it posted, start with c".
   Spec docs/superpowers/specs/2026-12-05-hq-style-banks-design.md §11, plan P1-P5. js/hq-edits.js runs in a sandbox
   (like tests/edits-make.test.mjs) against the server's own made-up sample answers (netlify/lib/edits-sample.mjs), so
   the page is checked against the shapes the server really sends. Every style, page and handle here is made up
   ("Sample Fan Page", example_page). What it pins:
   - six tabs (Review · Ready to post · Posted · Make · Jobs · Set up), Posted's red count, the low-stock lines with
     "Make more", Posted and Set up remembered as the tab;
   - Make starts from "Which style are you filling?", locks what the style sets, offers only the songs of its mood and
     sends {preset, song, n, lang, model};
   - Review and Jobs cards say [Style];
   - Ready to post = one bank per style with counts and a low mark; who is posting is remembered on the device (never in
     the sample); the page list is the bank's family only, picked for you when there is one; Take posts {name, page, by}
     and the download starts on the post the take answered; 409 / 503 / sample; "Taken, not saved yet" offers Saved? Yes
     (posts/confirm, no download needed), Download again and Put it back; Unsorted is moved, never taken;
   - Posted: one card per page, every state in its colour, a green tick per platform, links only https, Put back only
     when canPutBack;
   - Set up: the style form offers the family's edit styles and only that edit style's options, and its body is what the
     server's own checks accept; the page form's body. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";

const NOW = Date.parse("2026-12-05T15:00:00Z");
const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
const HTML = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));

/* the page in a sandbox: HQ.postJSON answers from `answer`, fetch records the pieces asked for */
function page({ ls = {}, sample = false, answer, els } = {}) {
  const mem = { ...ls }, posts = [], fetched = [];
  const doc = { getElementById: (id) => (els && els[id]) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample, postJSON: (url, body) => { posts.push({ url, body: clone(body) }); return Promise.resolve(answer ? answer(url, body) : { s: 200, j: { ok: true } }); } };
  const fetchStub = (url) => { fetched.push(url); return new Promise(() => {}); };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, fetch: fetchStub,
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc; win.fetch = fetchStub;
  ctx.crypto=globalThis.crypto;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return { P: win.HQEdits, mem, posts, fetched, win };
}
const OV = () => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "medaseubody", title: "Me Dá Seu Body" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  vibes: E.VIBES, looks: E.LOOKS }); /* 7 Dec 2026 (Make rework) */
const POSTS = () => clone(Sample.samplePosts(NOW));

/* ---------- P1: tabs, low stock, the remembered tab ---------- */
/* 6 Dec 2026 (Social Farm UI overhaul): intended change. The six tabs are the Farm's bar (hq.html #farmNav: Today · Review ·
   Post · Make · Pages; tests/edits.test.mjs); Post's parts carry the counts: Ready 10, Waiting 7 in red (3 overdue). The
   low-stock line is on Make and Post › Ready only. */
/* 7 Dec 2026 (Make rework): intended change. Ready counts every group's edits (10 + 2 + 1); the low-stock line is no
   longer drawn at the top of any area (Luke: "remove all the yellow warnings at the top (they already show on the
   card)"): a low group says "low" on its bank in Post › Ready and on its card in Make. */
/* 8 Dec 2026 (Accounts v2): intended, Post is the Library and its shelves read Ready · Going out · Posted (the keys stay) */
// 19 Dec 2026: only active videos count in Going out. Calendar keeps the outcomes.
test("Library counts only its current videos and keeps low-stock details off the header", () => {
  const { P } = page();
  P.readyHtml(POSTS());
  P.trackingHtml(clone(Sample.sampleTracking(NOW)));
  P.state().sub = "post"; P.state().post = "ready";
  const top = P.topHtml();
  assert.match(top, /<h1>Library<\/h1>/);
  assert.deepEqual([...top.matchAll(/data-fpost="([a-z]+)"/g)].map((m) => m[1]), ["ready", "waiting", "done"]);
  assert.match(top, /data-fpost="ready" aria-selected="true">Ready <span class="fmcount fmb-neu">13<\/span>/, "10 movie + 2 Female power (English) + 1 Anime Edits");
  const red = Sample.sampleTracking(NOW).counts.missing;
  assert.ok(red >= 2);
  assert.match(top, /data-fpost="waiting" aria-selected="false">Going out <span class="fmcount fmb-neu">4<\/span>/);
  assert.doesNotMatch(top,/fm-late|overdue/);
  for (const [sub, post] of [["post", "ready"], ["review", "ready"], ["post", "waiting"], ["post", "done"], ["pages", "ready"], ["make", "ready"]]) {
    P.state().sub = sub; P.state().post = post;
    assert.doesNotMatch(P.topHtml(), /edlowline|running low/, sub + " " + post);
  }
  /* on Make, a low group says so on its own card */
  P.state().sub = "make";
  const make = P.makeHtml({ ...OV(), groups: Sample.sampleBanks().groups, worker: { online: true, styles: ["dialogue", "badgirl"], library: {} } }, {});
  assert.match(make, /<b>Female power \(English\)<\/b><small>[^<]*<\/small><span class="edready">2 ready <i class="edlowpill">low<\/i><\/span>/);
  assert.match(make, /<b>Movie edits<\/b><small>[^<]*<\/small><span class="edready">10 ready<\/span>/);
});

/* 6 Dec 2026 (Social Farm UI overhaul): intended change. The area is remembered; an old saved tab opens its new place,
   the old Farm side opens Today, nothing saved or something unknown opens Today. */
/* 6 Dec 2026 (Pages round): intended, Today is gone; Review is the default and the old Farm / Today places open it */
/* 26 Dec 2026 (HQ is Farm only): intended change. Review, Library and Make are gone: a remembered place in them (and
   nothing saved, and the old Farm flag) reopens the place Farm last had open, else Home. A Farm place is kept. */
test("the remembered place: Content's old places reopen Farm's own remembered place, else Home; a Farm place is kept", () => {
  const at = (ls) => page({ ls }).P.state().sub;
  for (const old of ["posted", "ready", "waiting", "styles", "jobs", "review", "make", "today", "stock", "post"]) {
    assert.equal(at({ bs_hq_editstab: old }), "home", old);
    assert.equal(at({ bs_hq_editstab: old, bs_hq_accarea: "phones" }), "phones", old + " with Farm's Phones remembered");
  }
  assert.equal(at({ bs_hq_editstab: "post", bs_hq_posttab: "waiting", bs_hq_accarea: "sched" }), "sched");
  assert.equal(at({ bs_hq_editstab: "review", bs_hq_farmtab: "farm" }), "home", "the old Farm side was the last one shown");
  assert.equal(at({ bs_hq_editstab: "sched", bs_hq_farmtab: "farm", bs_hq_accarea: "phones" }), "phones", "the old Farm flag reopens Farm's own place");
  assert.equal(at({}), "home");
  assert.equal(at({ bs_hq_accarea: "sched" }), "sched");
  assert.equal(at({ bs_hq_accarea: "pages" }), "home", "an old Groups place opens Home");
  assert.equal(at({ bs_hq_editstab: "setup", bs_hq_accarea: "phones" }), "home", "the old Set up names Home itself");
  assert.equal(at({ bs_hq_editstab: "phones" }), "phones");
  assert.equal(at({ bs_hq_editstab: "sched" }), "sched");
  /* going somewhere keeps it in Farm's own key, and the old Farm flag no longer wins */
  const p = page({ ls: { bs_hq_farmtab: "farm" } });
  p.P.setArea("post", "done");
  assert.equal(p.P.state().sub, "sched");
  assert.deepEqual([p.mem.bs_hq_accarea, p.mem.bs_hq_farmtab], ["sched", "edits"]);
  p.P.setArea("setup");
  assert.equal(p.P.state().sub, "home", "an old name still finds its place");
  p.P.setArea("make");
  assert.equal(p.P.state().sub, "home");
});

/* ---------- P2: Make (7 Dec 2026, Make rework: intended change) ----------
   Make no longer starts from a style (Luke: "remove the need for presets"): it starts from the group. The full Make rules
   are in tests/edits-make.test.mjs; here: the group cards, that an old style id changes nothing, and that Female power (English) picks
   its one song for you. */
test("Make: 'What are you making?' first (the group cards with N ready and low); no style choice anywhere", () => {
  const { P } = page();
  const ov = { ...OV(), groups: Sample.sampleBanks().groups, worker: { online: true, styles: ["dialogue", "badgirl"], library: {} } };
  const html = P.makeHtml(ov, {});
  assert.match(html, /<span class="edst">What are you making\?<\/span>/);
  /* 7 Dec 2026 (Make chooser): intended change, each card is a button that opens its group's screen (no Make bar here) */
  assert.deepEqual([...html.matchAll(/data-mkgo="([a-z]+)"/g)].map((m) => m[1]), ["movie", "stock"]);
  assert.doesNotMatch(html, /Brazil|data-mkgo="lines"/, "19 Dec 2026: Female power (Brazil) is gone from Make");
  assert.doesNotMatch(html, /name="preset"|Movie edits 1|Make a style first/);
  assert.doesNotMatch(html, /class="sendbtn"/);
  assert.equal(P.makeModel(ov, { preset: "psample01" }).missing, "Pick what to make", "an old style id is ignored");
  /* Bad girl: Love You (the one Sexy song) is picked for you; English, black and white; the body passes the server */
  const bg = P.makeModel(ov, { group: "stock" });
  assert.deepEqual([bg.song, bg.missing, bg.lang], ["loveyou", "", "en"]);
  const body = clone(P.makeBody(ov, { group: "stock", n: 3 }));
  assert.deepEqual(body, { editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 3, lang: "en", model: "codex", captions: [] });
  assert.doesNotThrow(() => E.validateJob(body, ["loveyou", "touchme", "medaseubody"], { codex:true, forDirect:true, workerStyles: ["dialogue", "badgirl"] }));
  assert.match(P.makeHtml(ov, { group: "stock" }), /Love You · black and white stock · English\. Nothing else to choose\./);
});

test("Make: a group the Mac can't make yet is grey with its reason on its card and can't be picked", () => {
  const { P } = page();
  const ov = { ...OV(), worker: { online: true, styles: ["dialogue"], library: {} } };
  const m = P.makeModel(ov, { group: "stock" });
  assert.equal(m.group, "");
  assert.equal(m.groups.find((g) => g.key === "stock").why, "The Mac mini can't make it yet");
  assert.equal(m.groups.find((g) => g.key === "movie").why, "");
});

/* ---------- P3: [Style] on Review and Jobs ---------- */
/* 7 Dec 2026 (Make rework): intended change, the tag is the edit's GROUP, worked out from its style (Luke: "add the group
   as the card's tag"); the genre chips stay as they are. An edit whose group can't be told has no tag. */
test("Review: a card's line starts with its group (Movie edits, Female power (English), Anime Edits); Jobs: the group before the line", () => {
  const { P } = page();
  const items = Sample.sampleReview(NOW);
  const card = (id) => P.reviewCard(items.find((i) => i.id === id));
  assert.match(card("touchme__movie-dialogue__s900"), /<p class="edline"><b class="edtag">Movie edits<\/b> /);
  assert.match(card("medaseubody__movie-card__s902"), /<p class="edline"><b class="edtag">Movie edits<\/b> /, "an edit from before styles is filed all the same");
  assert.match(card("touchme__stock-badgirl__s909"), /<p class="edline"><b class="edtag">Female power \(English\)<\/b> /, "its old style said Movie edits 1: the style wins");
  assert.match(card("touchme__anime-flow__s910"), /<p class="edline"><b class="edtag">Anime Edits<\/b> /);
  /* 19 Dec 2026: an old Female power (Brazil) edit keeps the name the server gives it (edits.mjs RETIRED_GROUPS) */
  assert.equal(P.groupWord({ groupLabel: "Female power (Brazil)", recipe: { style: "gp-line" } }), "Female power (Brazil)");
  assert.doesNotMatch(card("touchme__vibe-bigword__s903"), /edtag/);
  /* without a groupLabel from the server, the page works it out from the recipe's style */
  assert.equal(P.groupWord({ recipe: { style: "stock-badgirl" } }), "Female power (English)");
  assert.equal(P.groupWord({ style: "movie-flow" }), "Movie edits");
  const html = P.jobsHtml(OV());
  assert.match(html, /<b class="edtag">Movie edits<\/b> Touch Me/);
  assert.match(html, /<b class="edtag">Female power \(English\)<\/b> Love You/);
});

/* ---------- P4: banks and the take ---------- */
/* 7 Dec 2026 (Make rework): intended change, one bank per GROUP (Luke: "post banks per group, with the low-stock threshold
   per group set in Post"); each bank has its stock line (N ready · warns under T, − / +) and Make more when low; "Not
   sorted" only while it holds an edit HQ can't file by its style */
test("Ready to post: one bank chip per group with its count and a low mark; its low-stock line set right there; Not sorted only when it holds edits", async () => {
  const { P, posts } = page();
  const p = POSTS();
  assert.deepEqual(P.bankList(p).map((b) => [b.id, b.ready, b.low]), [["movie", 10, false], ["anime", 1, false], ["stock", 2, true]]);
  const html = P.readyHtml(p);
  assert.match(html, /data-pbank="movie" aria-pressed="true"><span>Movie edits<\/span><b class="edbn">10<\/b>/);
  assert.match(html, /class="edbank low" data-pbank="stock"[^>]*><span>Female power \(English\)<\/span><b class="edbn">2<\/b><i class="edlowpill" aria-label="running low">low<\/i>/);
  assert.doesNotMatch(html, /data-pbank="unsorted"/);
  assert.equal((html.match(/class="edcard edpost"/g) || []).length, 10, "the first bank's 10 edits");
  /* 7 Dec 2026 (Farm UI round 2): intended, the setting is said plainly and sits under the cards */
  assert.match(html, /class="edcard edpost"[\s\S]*<b>Movie edits<\/b> · warn me when fewer than this are ready<\/span><span class="fmthr"><button type="button" class="edround" data-pgthr="movie\|-1"/);
  /* the low bank: one amber line on top with Make more (opens Make on that group), the setting under the cards */
  P.state().bank = "stock";
  assert.match(P.readyHtml(), /class="fmlowtop" role="status"><span>Running low: 2 ready\.<\/span><button type="button" class="copybtn" data-elowmake="stock">Make more<[\s\S]*?class="edcard edpost"[\s\S]*class="fmstock mkstock is-low"/);
  /* + raises the line: POST groups {group, threshold} */
  P.state().posts = p;
  await P.setGroupThreshold("stock", 1);
  assert.deepEqual(posts.at(-1), { url: "/api/edits/groups", body: { group: "stock", threshold: 6 } });
  assert.equal(P.bankList(P.state().posts).find((b) => b.id === "stock").threshold, 6);
  /* an edit HQ can't file: Not sorted, offered while it holds one */
  const q = POSTS();
  q.items[0] = { ...q.items[0], group: "", style: "", presetName: "Not sorted" };
  q.banks = q.banks.concat([{ id: "unsorted", name: "Not sorted", family: "", familyLabel: "", ready: 1, threshold: 0, low: false, retired: false }]);
  assert.ok(P.bankList(q).some((b) => b.id === "unsorted" && b.ready === 1));
  assert.match(P.readyHtml(q), /data-pbank="unsorted"[^>]*><span>Not sorted<\/span><b class="edbn">1<\/b>/);
});

/* 5 Dec 2026 (stage A1, separate logins): who posts is the person logged in, no longer a Luke / Lilian choice kept on
   the device (bs_hq_poster). GET posts says who that is (me); without it the page's own login line (HQ.me). */
test("Posting as: the logged-in person (GET posts' me, else HQ.me); no choice, nothing kept on the device", () => {
  const a = page();
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, "Posting as" is said once, under Today's title (it floated
     between the bank chips and the list) */
  a.P.readyHtml({ ...POSTS(), me: "Lilian" });
  a.P.state().sub = "post"; /* 6 Dec 2026 (Pages round): intended, under Post's title now that Today is gone */
  assert.equal(a.P.topHtml().includes('<p class="vsub">Posting as <b>Lilian</b></p>'), true);
  assert.doesNotMatch(a.P.readyHtml(), /Posting as/);
  assert.equal(a.P.poster(), "Lilian");
  assert.doesNotMatch(a.P.readyHtml(), /data-pposter|Who is posting/);
  assert.equal(a.P.setPoster, undefined, "nothing to pick");
  assert.equal(a.mem.bs_hq_poster, undefined);
  const b = page();
  b.P.readyHtml(POSTS());
  assert.equal(b.P.poster(), "", "not known yet: no line");
  b.P.state().sub = "post";
  assert.doesNotMatch(b.P.topHtml(), /Posting as/);
});

test("the page an edit is for: only live pages of its style's family (never another family's); picked for you when there is one", () => {
  const { P } = page();
  const p = POSTS();
  assert.deepEqual(P.pagesFor(p, "movie").map((x) => x.name), ["Sample Fan Page", "Second Sample Page"]);
  p.pages.push({ id: "pgflow0001", family: "flow", name: "Flow Sample Page", tiktok: "", instagram: "", runBy: "" });
  assert.ok(!P.pagesFor(p, "movie").some((x) => x.family === "flow"));
  const it = p.items.find((x) => x.presetId === "psample01");
  assert.equal(P.pageFor(p, it), "", "two movie pages: pick one");
  const html = P.readyHtml(p);
  /* 7 Dec 2026 (Farm UI round 2): intended, up to four pages are buttons with their whole name; more stay a list */
  /* 8 Dec 2026 (Accounts v2): intended, the choice is the accounts themselves (the ones that post the same videos),
     never a group's name */
  assert.match(html, /<p class="edfor">Post to<\/p><div class="fmpgpick" role="radiogroup" aria-label="Which accounts"><button type="button" role="radio" aria-checked="false" class="fmpgp" data-ppick="[^"|]+\|pgsample01"><span>@example_page \(TikTok\) · @example_page \(Instagram\) · @example_page \(YouTube\)<\/span><\/button><button type="button" role="radio" aria-checked="false" class="fmpgp" data-ppick="[^"|]+\|pgsample02"><span>@example_page_two \(TikTok\) · @example_page_two \(Instagram\)<\/span><\/button><\/div>/);
  assert.doesNotMatch(html, /Sample Fan Page|account group/, "no group name on a card");
  P.state().pick[it.id] = "pgsample02";
  assert.match(P.readyHtml(p), new RegExp('aria-checked="true" class="fmpgp on" data-ppick="' + it.id + '\\|pgsample02"><span>@example_page_two \\(TikTok\\)'));
  const many = POSTS();
  for (let i = 3; i <= 5; i++) many.pages.push({ id: "pgsample0" + i, family: "movie", name: "Sample Page " + i, tiktok: "", instagram: "", runBy: "" });
  assert.match(P.readyHtml(many), /<label class="edfor">Post to<select data-ppage="[^"]+"><option value="">Pick the accounts<\/option><option value="pgsample01">@example_page \(TikTok\) · @example_page \(Instagram\) · @example_page \(YouTube\)<\/option>/);
  assert.doesNotMatch(html, /Flow Sample Page/);
  const one = POSTS(); one.pages = one.pages.slice(0, 1);
  assert.equal(P.pageFor(one, it), "pgsample01");
  assert.match(P.readyHtml(one), /<p class="edfor1">Post to <b>@example_page \(TikTok\) · @example_page \(Instagram\) · @example_page \(YouTube\)<\/b><\/p>/);
  const none = POSTS(); none.pages = [];
  assert.match(P.readyHtml(none), /data-farea="farm" data-acaddnew="1">Add an account for Movie edits first</);
  /* 7 Dec 2026 (Accounts): a group that handles several styles is offered for each; a page from before (no styles) for its family */
  assert.deepEqual(P.pagesFor(p, "stock").map((x) => x.name), ["Sample Fan Page", "Sample Bad Girl Page"]);
  assert.deepEqual(P.pagesFor({ pages: [{ id: "pgold", family: "anime", name: "Old" }] }, "anime").map((x) => x.name), ["Old"]);
  assert.doesNotMatch(P.readyHtml(none), /data-ptake=/);
});

test("Take: posts {name, page}; the edit leaves the bank and the download starts on the post the take answered", async () => {
  const p = POSTS();
  const it = p.items.find((x) => x.presetId === "psample01");
  const answer = (url, body) => (url.startsWith("/api/edits/posts/take")
    ? { s: 200, j: { ok: true, id: body.name, taken: { page: body.page, pageName: "Sample Fan Page", family: "movie", by: body.by, at: NOW }, post: { ...it, page: body.page, pageName: "Sample Fan Page", by: body.by, takenAt: NOW, state: "taken" } } }
    : { s: 200, j: { ok: true } });
  /* 5 Dec 2026 (stage A1): no `by` in the body: the server takes it under the login */
  const { P, posts, fetched } = page({ answer });
  P.readyHtml({ ...p, me: "Luke" });
  P.state().pick[it.id] = "pgsample01";
  assert.equal(await P.take(it.id), true);
  assert.deepEqual(posts.map((x) => [x.url, x.body]), [["/api/edits/posts/take", { name: it.id, page: "pgsample01" }]]);
  assert.deepEqual(fetched, ["/api/edits/posts/" + encodeURIComponent(it.id) + "/part/0"], "the download found the edit under taken");
  const st = P.state().posts;
  assert.ok(!st.items.some((x) => x.id === it.id));
  assert.equal(st.taken[0].id, it.id);
  /* 5 Dec 2026 (hold until posted everywhere): the section is "Taken, waiting to be posted" and holds every taken edit
     (the sample has seven held, so eight with this one; review 5 Dec 2026: the held cards are Posted's held items now);
     it was "Taken, not saved yet · 2" */
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, the held list is folded under the bank as "Waiting to be posted" */
  /* 8 Dec 2026 (Accounts v3; Luke: "no options for me to press anything in going out"): a video taken to post by hand
     keeps its download at the top of Ready ("Taken to post by hand"); Going out lists it too, with no button */
  assert.match(P.handHtml(), /<details class="fold edhand" open><summary>Taken to post by hand · 8<\/summary>/);
  assert.match(P.waitingHtml(), /Going out · \d+/);
  /* 8 Dec 2026 (Luke): a percentage and a bar, not "0 of 9" */
  assert.match(P.handHtml(), /Downloading… 0%<\/p><div class="dlbar" role="progressbar"[^>]*aria-valuenow="0"><i style="width:0%"><\/i><\/div>/);
  /* 9 Dec 2026 (Luke: "an option to cancel the scheduled post"): Cancel is the one button; no download, no mark */
  assert.doesNotMatch(P.waitingHtml(), /Downloading|data-pdl|data-pmark|data-pback|data-pyes/, "no download or mark in Going out");
  assert.equal(P.state().post, "ready", "the page stays in Ready, with the download");
});

/* 5 Dec 2026 (stage A1): "nobody picked as poster" is gone (the login is the poster); no page is still refused */
test("Take: no page -> said on the card, nothing sent; the sample takes nothing and downloads nothing", async () => {
  const p = POSTS();
  const it = p.items.find((x) => x.presetId === "psample01");
  const b = page();
  b.P.readyHtml(POSTS());
  assert.equal(await b.P.take(it.id), false, "two pages, none picked");
  assert.equal(b.posts.length, 0);
  const s = page({ sample: true, answer: () => ({ s: 200, j: { ok: false, sample: true, error: "This is the sample: nothing is saved." } }) });
  s.P.readyHtml(POSTS());
  s.P.state().pick[it.id] = "pgsample02";
  assert.equal(await s.P.take(it.id), false);
  assert.equal(s.posts.length, 1);
  assert.equal(s.fetched.length, 0, "no download in the sample");
  assert.ok(s.P.state().posts.items.some((x) => x.id === it.id), "still in its bank");
  assert.equal(s.mem.bs_hq_poster, undefined);
});

test("Take: someone was faster (409 taken) -> the card goes with their sentence; 503 -> the card stays", async () => {
  const p = POSTS();
  const it = p.items.find((x) => x.presetId === "psample01");
  const late = page({ answer: () => ({ s: 409, j: { error: "Lilian just took this one for Second Sample Page.", code: "taken", by: "Lilian" } }) });
  late.P.readyHtml(p);
  late.P.state().pick[it.id] = "pgsample01";
  await late.P.take(it.id);
  assert.ok(!late.P.state().posts.items.some((x) => x.id === it.id));
  assert.equal(late.P.state().readyMsg, "Lilian just took this one for Second Sample Page.");
  assert.equal(late.fetched.filter((u) => /\/part\//.test(u)).length, 0, "no download (the list is read again)");
  const busy = page({ answer: () => ({ s: 503, j: { error: "Couldn't take it just now: nothing changed. Try again.", code: "retry" } }) });
  busy.P.readyHtml(POSTS());
  busy.P.state().pick[it.id] = "pgsample01";
  assert.equal(await busy.P.take(it.id), false);
  assert.ok(busy.P.state().posts.items.some((x) => x.id === it.id), "still there to try again");
  assert.equal(busy.fetched.filter((u) => /\/part\//.test(u)).length, 0);
});

/* 5 Dec 2026 (hold until posted everywhere): it was "Taken, not saved yet"; the card no longer goes away on Yes, it is
   marked saved with its Undo and stays until the edit is posted everywhere */
test("Taken, waiting to be posted: Saved to your phone? Yes (posts/confirm, no download needed), Download again, Put it back (asks first, then posts/putback)", async () => {
  const { P, posts } = page({ answer: (url) => (url.includes("confirm") ? { s: 200, j: { ok: true, undoUntil: Date.now() + 120000 } } : { s: 200, j: { ok: true } }) });
/* 6 Dec 2026 (Social Farm UI overhaul): intended change, the held edits are Post › Waiting (they were above the bank in Ready to post) */
  /* 7 Dec 2026: the held edits made from the real clock (the card's age is worked out from it: "2 h ago" from NOW read
     "1 day ago" once the day of NOW had passed) */
  /* 8 Dec 2026 (Accounts v3): these buttons are on Ready's "Taken to post by hand" cards (Going out has none) */
  const html = P.readyHtml(clone(Sample.samplePosts(Date.now())));
  const at = html.indexOf('id="post-touchme__movie-dialogue__s940"');
  const card = html.slice(html.lastIndexOf("<article", at), html.indexOf("</article>", at));
  /* 6 Dec 2026: the sample is pinned to NOW but "ago" is worked out from the real clock, so hours turn into days */
  /* 7 Dec 2026 (Make rework): intended change, the tag is the group */
  /* 8 Dec 2026 (the bots' round 3): who took it, and when in São Paulo time */
  assert.match(card, /@example_page_two \(TikTok\) · @example_page_two \(Instagram\) · taken \d+ (h|days?) ago/);
  /* 6 Dec 2026 (Social Farm UI overhaul, fix round): intended change, "is it saved?" is a quiet question at the end, and
     Mark posted is the filled button */
  assert.match(card, /<p class="edsavedq">Is it saved on your phone\? <button type="button" class="fm-text" data-pyes="touchme__movie-dialogue__s940">Yes, it's saved</);
  assert.match(card, /data-pdl="touchme__movie-dialogue__s940">Download again</);
  assert.match(card, /data-pback="touchme__movie-dialogue__s940">Put it back</);
  P.confirmSaved("touchme__movie-dialogue__s940");
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(posts[0], { url: "/api/edits/posts/confirm", body: { name: "touchme__movie-dialogue__s940" } });
  /* 5 Dec 2026: still on the page, marked saved, with its Undo (it was hidden behind a "Saved" note) */
  assert.equal(P.state().dl["touchme__movie-dialogue__s940"], undefined);
  const after = P.readyHtml(), at2 = after.indexOf('id="post-touchme__movie-dialogue__s940"');
  const card2 = after.slice(after.lastIndexOf("<article", at2), after.indexOf("</article>", at2));
  assert.match(card2, /✓ Saved to a phone/);
  assert.match(card2, /data-pundo="touchme__movie-dialogue__s940">Undo "Saved"</);
  assert.doesNotMatch(card2, /data-pyes=/, "no second Yes");
  /* 8 Dec 2026 (the bots' round 3, Laura: "taken by Lilian" edits sat for good): saved but posted nowhere can go back */
  assert.match(card2, /data-pback=/, "a saved edit posted nowhere can be put back");
  assert.match(card2, /data-pdl="touchme__movie-dialogue__s940">Download again</, "still downloadable");
  /* put back asks first, in place */
  const b = page();
  b.P.readyHtml(POSTS());
  b.P.state().pbArm = "touchme__movie-dialogue__s940";
  assert.match(b.P.readyHtml(), /Put it back in Movie edits\? Anyone can take it again\.[\s\S]*data-pbackyes="touchme__movie-dialogue__s940"/);
  await b.P.putBack("touchme__movie-dialogue__s940");
  assert.deepEqual(b.posts[0], { url: "/api/edits/posts/putback", body: { name: "touchme__movie-dialogue__s940" } });
});

/* 7 Dec 2026 (Make rework): intended change, an edit HQ can't file by its style is given its GROUP (posts/sort {name,
   group}); there is no style to move it into */
test("Not sorted: 'What is it?' (posts/sort {name, group}), never a Take button", async () => {
  const { P, posts } = page();
  const p = POSTS();
  const id = "touchme__movie-dialogue__s930";
  const it = p.items.find((x) => x.id === id);
  Object.assign(it, { group: "", style: "", family: "", presetName: "Not sorted" });
  p.banks = p.banks.concat([{ id: "unsorted", name: "Not sorted", family: "", familyLabel: "", ready: 1, threshold: 0, low: false, retired: false }]);
  P.state().bank = "unsorted";
  P.state().overview = OV();
  const html = P.readyHtml(p);
  assert.match(html, new RegExp('<label class="edfor">What is it\\?<select data-psortsel="' + id + '"><option value="">Pick what it is</option><option value="movie">Movie edits</option><option value="anime">Anime Edits</option><option value="stock">Female power \\(English\\)</option></select>'));
  assert.doesNotMatch(html.slice(html.indexOf("edgrid")), /data-ptake=/);
  await P.sortPost(id);
  assert.equal(posts.length, 0, "nothing picked: nothing sent");
  P.state().sortPick[id] = "movie";
  await P.sortPost(id);
  assert.deepEqual(posts[0], { url: "/api/edits/posts/sort", body: { name: id, group: "movie" } });
});

/* ---------- P5: Posted ---------- */
test("Posted: one card per page (handles, run by, the last check per platform); every state in its colour; a green tick inside a red item; links only https", () => {
  const { P } = page();
  const t = clone(Sample.sampleTracking(NOW));
  const html = P.trackingHtml(t);
  /* 7 Dec 2026 (Accounts): intended, its YouTube too, and a group that handles two styles shows under each */
  assert.match(html, /<h3>@example_page \(TikTok\) · @example_page \(Instagram\) · @example_page \(YouTube\)<\/h3><p class="dmeta">run by Luke<\/p>/);
  assert.equal((html.match(/<h3>@example_page \(TikTok\) · @example_page \(Instagram\) · @example_page \(YouTube\)<\/h3>/g) || []).length, 2, "under Movie edits and under Female power (English)");
  assert.match(html, /No YouTube confirmation here yet|Last YouTube match on/);
  /* 5 Dec 2026 (warming up): the sample's second page has an Instagram still warming up (it had no Instagram) */
  assert.match(html, /<h3>@example_page_two \(TikTok\) · @example_page_two \(Instagram\)<\/h3><p class="dmeta">Instagram not ready for posts yet · run by Lilian<\/p>/); /* 8 Dec 2026 (Accounts v2): intended, headed by its accounts */ /* 6 Dec 2026 (Social Farm UI overhaul, fix round): intended, plain words for "warming up" */
  assert.match(html, /Old Sample Page <span class="edret">retired<\/span>[\s\S]*?No handle yet/);
  /* 6 Dec 2026 (Pages fix round, persona): intended, it says they are the bots */
  assert.match(html, /TikTok checked today \d\d:\d\d: matched a video · Instagram checked (today \d\d:\d\d|yesterday): nothing posted/);
  for (const s of ["downloaded", "posted", "day", "missing", "nohandle"]) assert.match(html, new RegExp('class="edtrk s-' + s + '"'), s);
  assert.match(html, /class="edpill s-day">Page posted that day, video not matched</);
  assert.match(html, /class="edpill s-missing">Posted on TikTok · nothing seen on Instagram after 48 h</);
  /* the TikTok tick inside the red item */
  const red = html.split('<article class="edtrk s-missing"').find((a) => /Posted on TikTok · nothing seen/.test(a));
  assert.match(red, /class="edplat p-posted"><span class="edpi" aria-hidden="true">✓<\/span><span>Posted on TikTok <a href="https:\/\/www\.tiktok\.com\/@example_page\/video\/0+3" target="_blank" rel="noopener noreferrer">Open ↗<\/a>/);
  assert.match(red, /class="edplat p-missing">[\s\S]*?Instagram: nothing seen after 48 h</);
  assert.match(html, /TikTok: nothing seen after 48 h · nobody has checked since it was taken/);
  assert.match(html, /class="edtally"><span class="edtl s-missing"><b>3<\/b> Red<\/span>/);
  /* a link that isn't https is never a link */
  const bad = clone(t);
  bad.pages[0].items[0].platforms.tiktok = { state: "posted", words: "Posted on TikTok", url: "javascript:alert(1)", at: NOW, bot: "Kevin", checked: true };
  assert.doesNotMatch(P.trackingHtml(bad), /javascript:/);
  /* Put back only where the server says it can go back */
  const can = t.pages.flatMap((pg) => pg.items).filter((it) => it.canPutBack).length;
  assert.ok(can >= 1);
  assert.equal((html.match(/data-pback="/g) || []).length, can);
});

test("Posted: no page yet -> Pages; a page with no takes says so", () => {
  const { P } = page();
  /* 7 Dec 2026 (Accounts): intended new words */
  assert.match(P.trackingHtml({ now: NOW, today: "2026-12-05", days: 30, pages: [], counts: {} }), /Add your first one in Accounts[\s\S]*data-farea="farm">Accounts</); /* 8 Dec 2026 (Accounts v2): the account list */
  const one = { now: NOW, today: "2026-12-05", days: 30, counts: {}, pages: [{ id: "pgsample01", family: "movie", name: "Sample Fan Page", tiktok: "example_page", instagram: "", runBy: "Luke", retired: false, checks: { tiktok: null, instagram: null }, items: [] }] };
  const html = P.trackingHtml(one);
  assert.match(html, /No TikTok check yet/);
  assert.match(html, /Nothing taken for these accounts in the last 30 days\./);
});

/* ---------- Set up ---------- */
/* 7 Dec 2026 (Make rework): intended change, the Styles area is gone (Luke: "REMOVE the Styles tab"): each group's stock
   and low-stock line are on its bank in Post › Ready (tested above); How it's learning moved to Pages; Retire, inside a
   page's Edit, asks first as before. */
/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (How it's learning is at the foot of Home). */

/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (one row per account; add an account). */

/* 6 Dec 2026 (Pages round): the one list joins the fan pages and the recorded accounts on platform + handle (no @, any
   case), in the page only; nothing is moved between the two stores */
/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (accountRows joins the records, the farm and the accounts kept by hand). */

/* 7 Dec 2026 (Make rework): intended change, only pages are saved here now (the style form went with the Styles area) */
/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (an account is saved with accounts/save: tests/accounts-v2.test.mjs). */

/* ---------- 5 Dec 2026: hold until posted everywhere, Mark posted, warming up (spec §13) ---------- */
const cardOf = (html, id) => { const at = html.indexOf('id="post-' + id + '"'); return html.slice(html.lastIndexOf("<article", at), html.indexOf("</article>", at)); };
/* 8 Dec 2026 (Accounts v3; Luke: "in the going out section we don't need to mark anything as posted ... there should be no
   options for me to press anything in going out, that is pure information"): intended change. Going out's cards carry
   three lights and no button; Download again, Mark posted, Saved and Put it back are on Ready's "Taken to post by hand"
   cards for a video a person took (the routes are unchanged). */
const goCardOf = (html, id) => { const at = html.indexOf('id="go-' + id + '"'); return html.slice(html.lastIndexOf("<article", at), html.indexOf("</article>", at)); };
test("Going out is information only, and only what is still to go out: no button; the by-hand buttons are on Ready's cards", () => {
  const { P } = page();
  const html = P.waitingHtml(POSTS());
  /* review, 5 Dec 2026: the held cards are the same made-up edits as Posted's held items (seven; it was four) */
  /* 9 Dec 2026 (Luke: "going out should just contain upcoming or in process"): 4 of the 7 have an app still to go */
  assert.match(html, /Going out · 4/);
  // 19 Dec 2026: the short note identifies active work and points to Calendar for results.
  assert.match(html, /Upcoming and active posts in Dublin time\. See Calendar for results\./);
  assert.doesNotMatch(html, /<input|data-pmark|data-pdl|data-pback|data-pyes|data-pundo|data-waitpl/, "no download or mark");
  /* 9 Dec 2026: the one thing to press on a card is Cancel this post (asked before anything happens); filters at the top */
  assert.match(html, /data-gocancel="touchme__movie-dialogue__s941">Cancel this post<\/button>/);
  assert.match(html, /<select data-gof="niche">[\s\S]*<select data-gof="account">/);
  assert.doesNotMatch(html, /data-gof="genre"/, "niche and genre are the same thing (Luke)");
  /* 9 Dec 2026 (Luke: "when something has gone out, we should remove it ... the calender section can show us the history
     and any errors"): a card shows only the apps still to go; what is out is one quiet line; a video with nothing left
     to go (all out, or failed) is not in Going out */
  const ig = goCardOf(html, "touchme__movie-dialogue__s941");
  assert.match(ig, /<li class="golight l-waiting"><i aria-hidden="true"><\/i><span class="gol"><b>TikTok<\/b> <small class="dmeta">@example_page<\/small><\/span><span class="got">Waiting/);
  assert.doesNotMatch(ig, /l-posted|l-none|l-problem/, "only what is still to go (and an amber missing channel)");
  assert.match(ig, /Already out on Instagram\./);
  assert.doesNotMatch(html, /medaseubody__movie-dialogue__s945/, "nothing left to go (failed): the calendar has it");
  assert.doesNotMatch(html, /touchme__movie-dialogue__s943/, "out on TikTok, failed on Instagram: not going out any more");
  /* the server's lights win when it sends them; an issue Laura reported shows on a video still going out */
  const p2 = POSTS();
  Object.assign(p2.taken.find((x) => x.id === "touchme__movie-dialogue__s941"), { lights: [
    { platform: "tiktok", label: "TikTok", handle: "example_page", state: "problem", text: "The phone couldn't post it: a pop-up", at: NOW },
    { platform: "instagram", label: "Instagram", handle: "example_page", state: "posted", text: "Posted", at: NOW, url: "https://www.instagram.com/reel/EXAMPLE0001/" },
    { platform: "youtube", label: "YouTube", handle: "example_page", state: "waiting", text: "Waiting for Laura" }],
    issues: [{ id: "i1", platform: "youtube", label: "Sound dropped", note: "It shows original sound <b>", by: "Laura", at: NOW }] });
  const withIssue = goCardOf(P.waitingHtml(p2), "touchme__movie-dialogue__s941");
  assert.match(withIssue, /l-waiting">[\s\S]*?<b>YouTube<\/b>/);
  assert.match(withIssue, /<p class="goissue" role="alert"><b>Sound dropped<\/b> It shows original sound &lt;b&gt;/);
  assert.match(withIssue, /edredc/);
  const g = p2.taken.find((x) => x.id === "touchme__movie-dialogue__s942");
  g.lights = ["tiktok", "instagram", "youtube"].map((pl) => ({ platform: pl, label: pl, handle: "example_page", state: "posted", text: "Posted", at: NOW })); g.issues = [];
  assert.doesNotMatch(P.waitingHtml(p2), /touchme__movie-dialogue__s942/, "out everywhere: it leaves Going out");
  /* Ready: the same videos, taken by a person, with their buttons */
  const ready = P.readyHtml(POSTS());
  assert.match(ready, /<details class="fold edhand"><summary>Taken to post by hand · 7<\/summary>/);
  const hand = cardOf(ready, "touchme__movie-dialogue__s941");
  assert.match(hand, /data-pdl="touchme__movie-dialogue__s941">Download again</);
  /* 7 Dec 2026 (Accounts): intended, one Mark posted button per edit; with one account left it names it */
  assert.match(hand, /data-pmark="touchme__movie-dialogue__s941">Mark posted on TikTok</);
  assert.doesNotMatch(hand, /data-pback=/, "seen posted: never put back");
  assert.doesNotMatch(hand, /data-pyes=/, "posted somewhere means saved");
  const saved = cardOf(ready, "touchme__movie-dialogue__s942");
  assert.match(saved, /✓ Saved to a phone/);
  assert.doesNotMatch(saved, /data-pyes=/);
  /* a video the iPhone farm or Laura took is not there: nobody posts it by hand */
  const p3 = POSTS(); p3.taken.forEach((x) => { x.byHand = false; });
  assert.doesNotMatch(P.readyHtml(p3), /edhand/);
  /* each red held card is a red item on Posted and a red line on Farm Home */
  const tr = Sample.sampleTracking(NOW), redPosted = tr.pages.flatMap((pg) => pg.items).filter((i) => i.state === "missing").map((i) => i.edit).sort();
  const redHeld = POSTS().taken.filter((x) => x.platforms.some((pl) => pl.state === "missing")).map((x) => x.id).sort();
  assert.deepEqual(redHeld, redPosted);
  assert.deepEqual(Sample.sampleRed(NOW).map((x) => x.id.slice(4)).sort(), redPosted);
});

/* 8 Dec 2026 (Accounts v3): Mark posted is on Ready's "Taken to post by hand" cards (Going out has no button) */
test("Mark posted asks first in place (Not yet cancels), then posts posts/posted {name, platform} and reloads; a refusal says the server's sentence; the sample saves nothing", async () => {
  const { P, posts } = page({ answer: (url) => (url === "/api/edits/posts/posted" ? { s: 200, j: { ok: true, id: "touchme__movie-dialogue__s941", platform: "tiktok", everywhere: true } } : { s: 200, j: { ok: true } }) });
  P.readyHtml(POSTS());
  /* 7 Dec 2026 (Accounts): intended, the ask is per edit; one account left is ticked for you and named with its handle */
  P.state().markArm = "touchme__movie-dialogue__s941";
  const ask = cardOf(P.readyHtml(), "touchme__movie-dialogue__s941");
  assert.match(ask, /Mark as posted on TikTok @example_page\? It leaves HQ once every account has it\./ /* 6 Dec 2026 (UI overhaul): intended, no Drive folder names */);
  assert.match(ask, /data-pmarkyes="touchme__movie-dialogue__s941">Mark posted</);
  assert.match(ask, /data-pmarkno="1">Not yet</);
  assert.equal(await P.markPosted("touchme__movie-dialogue__s941|tiktok"), true);
  assert.deepEqual(posts[0], { url: "/api/edits/posts/posted", body: { name: "touchme__movie-dialogue__s941", platform: "tiktok" } });
  assert.equal(P.state().markArm, "");
  const no = page({ answer: () => ({ s: 400, j: { error: "This edit doesn't wait for TikTok: only Instagram.", code: "platform" } }) });
  no.P.readyHtml(POSTS());
  assert.equal(await no.P.markPosted("touchme__movie-dialogue__s941|tiktok"), false);
  const s = page({ sample: true });
  s.P.readyHtml(POSTS());
  assert.equal(await s.P.markPosted("touchme__movie-dialogue__s941|tiktok"), false);
  assert.equal(s.posts.length, 0);
});

test("Posted: a held item offers Mark posted on each platform not posted yet and says it's held in HQ; a used one says it moved to 3 Used", () => {
  const { P } = page();
  const t = clone(Sample.sampleTracking(NOW));
  const html = P.trackingHtml(t);
  assert.match(html, /held in HQ until it's posted everywhere/);
  assert.match(html, /· posted everywhere</); /* 6 Dec 2026 (UI overhaul): intended, no Drive folder names ("moved to 3 Used") */
  /* 7 Dec 2026 (Accounts): intended, one Mark posted button per held item (it asks which accounts) */
  const marks = t.pages.flatMap((pg) => pg.items).filter((it) => (it.markable || []).length).length;
  assert.ok(marks >= 1);
  assert.equal((html.match(/data-pmark="/g) || []).length, marks);
});

test("warming up: Set up's page form has the checkbox under each handle; ticking it sends warming (only with a handle typed); the take says where to post", () => {
  const { P } = page();
  /* 8 Dec 2026 (Accounts v3): the group form with its boxes is gone; "Not ready for posts yet" is an account setting
     (Manage › Settings), sent with accounts/save: tests/hq-accounts-v2-page.test.mjs */
  assert.equal(P.warmNote({ tiktok: "example_warm", instagram: "example_warm", warming: ["tiktok"] }), "Post on Instagram only: TikTok isn't ready for posts yet."); /* 6 Dec 2026 (Social Farm UI overhaul, fix round): intended, plain words for "warming up" */
  assert.equal(P.warmNote({ tiktok: "example_warm", instagram: "", warming: ["tiktok"] }), "TikTok isn't ready for posts yet: nothing to post there.");
  assert.equal(P.warmNote({ tiktok: "example_page", instagram: "", warming: [] }), "");
  /* the take: the note under the page picked */
  const p = POSTS();
  const it = p.items.find((x) => x.presetId === "psample01");
  P.state().pick[it.id] = "pgsample02";
  assert.match(P.readyHtml(p), /class="ednote edsmall edwarmnote">Post on TikTok only: Instagram isn&#39;t ready for posts yet\.</);
});

/* ---------- the look ---------- */
test("css: the new Edits parts keep HQ's rules: nothing under 13 px, 44 px taps for the chips and the poster buttons, the state colours", () => {
  const start = HTML.indexOf("/* Style banks, fan pages and \"was it posted?\"");
  assert.ok(start > 0);
  const block = HTML.slice(start, HTML.indexOf("/* the phone look", start));
  for (const m of block.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, "font " + m[0]);
  assert.match(block, /\.edbank\{[^}]*min-height:44px/);
  assert.match(block, /\.edseg button\{[^}]*min-height:44px/);
  assert.match(block, /\.edtrk\.s-downloaded::before\{background:var\(--amber/);
  assert.match(block, /\.edtrk\.s-posted::before\{background:#22c55e/);
  assert.match(block, /\.edtrk\.s-day::before\{background:#86efac/);
  assert.match(block, /\.edtrk\.s-missing::before\{background:var\(--red\)/);
  assert.doesNotMatch(block, /prefers-reduced-motion/, "HQ has no reduced-motion rule");
});


/* ---------- 6 Dec 2026 (Social Farm UI overhaul): Jobs in order, only the real running one looks running, Make again ---------- */
const JOBS_OV = (o = {}) => ({ mode: "mac", worker: { online: true, job: "jrun" }, songs: [], presets: [{ id: "psample01", name: "Movie edits 1" }, { id: "pold", name: "Old style", retired: true }],
  jobs: [
    { id: "jdone", state: "done", words: "Done: 3 edits", song: "s1", n: 3, lang: "en", createdAt: 1 },
    { id: "jfail", state: "failed", words: "Failed: made-up reason", song: "s1", n: 4, lang: "en", model: "opus5", presetId: "psample01", createdAt: 2,
      vibe: "heartbreak", mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, /* 7 Dec 2026: Make again reads the job's own choices */
    { id: "jclaim", state: "claimed", words: "Mac mini picked it up", song: "s1", n: 2, lang: "en", createdAt: 3 },
    { id: "jrun", state: "rendering", words: "Mac mini working: 1 of 2", song: "s1", n: 2, lang: "en", createdAt: 4 },
    { id: "jgone", state: "cancelled", words: "Cancelled", song: "s1", n: 2, lang: "en", createdAt: 5 },
    { id: "jfail2", state: "failed", words: "Failed: another made-up reason", song: "s1", n: 2, lang: "en", presetId: "pold", createdAt: 6 },
  ], ...o });
test("Jobs: running, waiting, failed, then the finished ones folded; only the job the Mac mini is on looks running", () => {
  const { P } = page();
  const html = P.jobsHtml(JOBS_OV());
  const order = ["jrun", "jclaim", "jfail", "jfail2"].map((id) => html.indexOf(id === "jrun" ? "Mac mini working: 1 of 2" : id === "jclaim" ? "Mac mini picked it up" : id === "jfail" ? "Failed: made-up reason" : "Failed: another"));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), "running, waiting, failed");
  const fold = html.indexOf('<details class="fold fmfin"');
  assert.ok(fold > order[3], "finished after the failed ones");
  assert.match(html.slice(fold), /<summary>Finished · 2<\/summary>[\s\S]*Done: 3 edits[\s\S]*Cancelled/);
  assert.equal((html.match(/class="wscard edjob run"/g) || []).length, 1, "one running job");
  assert.match(html, /class="wscard edjob run" id="job-jrun"><p class="edjhead"><span class="fmpill s-acc">Running<\/span><span class="edjw">Mac mini working: 1 of 2/);
  /* fix round: the pill matches the words */
  assert.match(html, /class="wscard edjob wait" id="job-jclaim"><p class="edjhead"><span class="fmpill ">Picked up<\/span><span class="edjw">Mac mini picked it up/, "claimed, but the Mac isn't on it");
  /* the Mac mini offline: nothing looks running */
  assert.doesNotMatch(P.jobsHtml(JOBS_OV({ worker: { online: false, job: "jrun" } })), /edjob run/);
  /* the cloud: a claimed or rendering job is running */
  assert.equal((P.jobsHtml(JOBS_OV({ mode: "cloud", worker: null })).match(/edjob run/g) || []).length, 2);
});

/* 7 Dec 2026 (Make rework): intended change, Make again needs no style: it asks for the failed job's own choices again
   (vibe or mood and genre, edit style, looks, song, number, language, model, captions). A job from before edit styles
   (no editStyle) can't be asked again. */
test("Jobs: Make again on a failed job posts Make's own call with the job's own choices; an old job without an edit style can't", async () => {
  const { P, posts } = page({ answer: () => ({ s: 200, j: { ok: true, job: { id: "jnew", state: "waiting", words: "Waiting for the Mac mini", song: "s1", n: 4, lang: "en", createdAt: 7 } } }) });
  const ov = JOBS_OV(), html = P.jobsHtml(ov);
  assert.match(html, /data-ejagain="jfail">Make again</);
  assert.doesNotMatch(html, /data-ejagain="jfail2"/, "from before edit styles");
  assert.doesNotMatch(html, /data-ejagain="j(done|run|claim|gone)"/);
  assert.equal(await P.makeAgain("jfail"), true);
  assert.match(posts[0].body.request,/^[a-f0-9]{32}$/);
  assert.deepEqual(posts[0], { url: "/api/edits/jobs", body: { editStyle: "dialogue", styles: ["movie-dialogue"], n: 4, lang: "en", model:"codex",request:posts[0].body.request,makerPolicy:"codex-direct-1",direction:{reference:"library",film:"",note:""}, song: "s1", vibe: "heartbreak", couple: true } });
  assert.equal(P.state().overview.jobs[0].id, "jnew", "the new job is listed");
  assert.equal(await P.makeAgain("jfail2"), false);
  assert.equal(posts.length, 1, "nothing asked for an old job");
  assert.deepEqual(clone(P.againBody({ editStyle: "badgirl", styles: ["stock-badgirl"], n: 2, song: "loveyou", mood: "sexy", genre: "femalepower", captions: ["a made-up line", ""] })),
    { editStyle: "badgirl", styles: ["stock-badgirl"], n: 2, lang: "", model: "codex", song: "loveyou", mood: "sexy", genre: "femalepower", captions: ["a made-up line", ""] });
  const s = page({ sample: true });
  s.P.jobsHtml(JOBS_OV());
  assert.equal(await s.P.makeAgain("jfail"), false);
  assert.equal(s.posts.length, 0, "the sample saves nothing");
});

test("Review: Approve all asks in a row of its own (no 4 s second tap); Reject's box sends with Send reject", () => {
  const { P } = page();
  const items = clone(Sample.sampleReview ? Sample.sampleReview(NOW) : []);
  P.state().review = items.length ? items : [{ id: "a1", line: "x" }, { id: "a2", line: "y" }];
  P.state().shown = 12;
  const n = P.state().review.length;
  assert.match(P.allHtml(), new RegExp('<button type="button" class="copybtn edall" data-eall="1">Approve all ' + n + " on screen…</button>"));
  P.state().allArm = 1;
  assert.match(P.allHtml(), new RegExp('data-eallyes="1">Approve all ' + n + '</button><button type="button" class="fm-text" data-eallno="1">Cancel</button>'));
  P.state().allArm = 0;
  const it = P.state().review[0];
  P.state().why = it.id;
  const card = P.reviewCard(it);
  assert.match(card, /class="fm-danger" data-enote="[^"]+">Send reject</);
  assert.match(card, /placeholder="e\.g\. at 0:09 the song cuts in early"/);
  assert.match(card, /class="fm-text" data-ecancel="1">Back</);
  P.state().why = "";
  P.state().decided[it.id] = { choice: "approve", undoUntil: Date.now() + 60000 };
  assert.match(P.reviewCard(it), /<p class="edstate" role="status">✓ Approved<\/p><button type="button" class="copybtn" data-eundo="/);
});

/* 6 Dec 2026 (Pages round, persona): How it's learning says names, never raw keys; a reference video (an id) is numbered
   and folded under Details */
test("How it's learning: readable names (made by Opus 5, Warm film, Let go); references numbered under Details, never their id", () => {
  const { P } = page();
  const row = (key) => ({ key, rate: 50, approved: 1, rejected: 1 });
  const html = P.scoresHtml({ rate: 50, approved: 2, total: 4, styles: [row("movie-dialogue · ae-opus5")], models: [row("opus5")], refs: [row("7000000000000000001"), row("7000000000000000002")], films: [], hooks: [row("let-go")], grades: [row("warm-film")] });
  assert.match(html, /\(made by Opus 5\)/);
  assert.match(html, /<span>Let go<\/span>/);
  assert.match(html, /<span>Warm film<\/span>/);
  assert.match(html, /<summary>Details: by reference video<\/summary>[\s\S]*<span>Reference 1<\/span>[\s\S]*<span>Reference 2<\/span>/);
  assert.doesNotMatch(html, /7000000000000000001|warm-film|ae-opus5/);
});

/* 6 Dec 2026 (Pages fix round): the Pages and Styles counts on the bar show from any area (re-review #4); Review's header
   counts the bots' cards like its badge; one Team list (posters, every Run by, every owner) feeds Run by; a bare handle has
   its Health select; Track only is the one name; switching Add keeps only the handle, in its own app's box */
/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (the team, an account's health, Numbers only, Record a post). */

/* ---------- 7 Dec 2026 (Accounts): account groups, YouTube, Mark posted on several accounts ----------
   Luke: "the pages section change that to accounts. add a youtube account to every option. we also need an option to
   add a style that these accounts handle and we can group 3 accounts together for different edits etc." */
/* 8 Dec 2026 (Accounts v3): Mark posted is on Ready's "Taken to post by hand" cards (Going out has no button) */
test("Accounts: Mark posted asks which of the group's accounts it went up on (each with its handle), nothing ticked until you tick; the ticked ones go together", async () => {
  const id = "touchme__movie-dialogue__s942";
  const { P, posts } = page({ answer: (url) => (url === "/api/edits/posts/posted" ? { s: 200, j: { ok: true, id, platform: "tiktok", platforms: ["tiktok", "youtube"], everywhere: false } } : { s: 200, j: { ok: true } }) });
  const html = P.readyHtml(POSTS());
  const card = cardOf(html, id);
  assert.ok(POSTS().taken.find((x) => x.id === id).platforms.some((x) => x.platform === "youtube" && x.state !== "posted"), "the saved sample edit waits for its accounts' YouTube too");
  assert.match(card, new RegExp('data-pmark="' + id + '">Mark posted…<'));
  P.state().markArm = id;
  const ask = cardOf(P.readyHtml(), id);
  assert.match(ask, /Where did it go up\? Tick each account\./);
  for (const [pl, label] of [["tiktok", "TikTok"], ["instagram", "Instagram"], ["youtube", "YouTube"]]) assert.match(ask, new RegExp('<input type="checkbox" data-pmarkpl="' + id + "\\|" + pl + '"><span><b>' + label + "</b> @example_page</span>"));
  assert.match(ask, new RegExp('data-pmarkyes="' + id + '" disabled>Mark posted<'), "nothing ticked yet: off");
  P.state().markSel[id] = ["tiktok", "youtube"];
  assert.match(cardOf(P.readyHtml(), id), new RegExp('data-pmarkyes="' + id + '">Mark posted on 2 accounts<'));
  assert.equal(await P.markPosted(id), true);
  assert.deepEqual(posts[0], { url: "/api/edits/posts/posted", body: { name: id, platforms: ["tiktok", "youtube"] } });
  assert.equal(P.state().markArm, "");
});

/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (what it posts and Run by are account settings). */

/* 9 Dec 2026 (Luke: "add the option to delete things from the ready section") */
test("Ready: each card has a quiet Delete, asked once before anything goes", () => {
  const { P } = page();
  const ready = P.readyHtml(POSTS());
  const m = /data-pdel="([^"]+)">Delete<\/button>/.exec(ready);
  assert.ok(m, "a Delete on the Ready cards");
  assert.doesNotMatch(ready, /data-pdelyes/, "nothing deletes without the question");
  P.state().delArm = m[1];
  const ask = P.readyHtml(POSTS());
  assert.match(ask, /Delete this video from Ready\? It leaves HQ and won't come back\. The original stays in Drive\./);
  assert.match(ask, new RegExp('data-pdelyes="' + m[1] + '">Delete</button><button type="button" class="copybtn" data-pdelno="' + m[1] + '">Keep it</button>'));
});

/* 9 Dec 2026 (Luke: "going out section should show the exact content going out and the date, who approved it and an
   option to cancel ... view by genre or niche or account") */
test("Going out: when each app posts it, who approved it, Cancel asks Ready or Delete, filters by niche / genre / account", () => {
  const { P } = page();
  const p = POSTS();
  const it = p.taken.find((x) => x.id === "touchme__movie-dialogue__s941");
  Object.assign(it, { approvedBy: "Luke", approvedAt: Date.UTC(2026, 11, 7, 12), lights: [
    { platform: "tiktok", label: "TikTok", handle: "example_page", state: "waiting", text: "Waiting" },
    { platform: "instagram", label: "Instagram", handle: "example_page", state: "waiting", text: "Waiting" }] });
  P.state().farm = { schedule: [{ id: "x1", kind: "post", edit: it.id, account: "tiktok:example_page", at: Date.UTC(2026, 11, 10, 10, 23), status: "scheduled" }], accounts: [{ id: "tiktok:example_page", label: "@example_page (TikTok)" }] };
  let html = P.waitingHtml(p);
  const card = goCardOf(html, it.id);
  assert.match(card, /<ul class="gotimes" aria-label="When it goes out"><li><b>@example_page \(TikTok\)<\/b> [^<]*10:23<\/li><\/ul>/);
  assert.match(card, /Approved by Luke Mon 7 Dec/);
  /* out somewhere already (a bot saw it, or a phone posted it): only Stop the rest (9 Dec 2026, the Female power one) */
  const half = p.taken.find((x) => x.id === "touchme__movie-dialogue__s942");
  half.lights = [{ platform: "tiktok", label: "TikTok", handle: "example_page", state: "posted", text: "Posted" },
    { platform: "instagram", label: "Instagram", handle: "example_page", state: "waiting", text: "Waiting" }];
  half.issues = [];
  P.state().goArm = half.id;
  const h2 = goCardOf(P.waitingHtml(p), half.id);
  assert.match(h2, /data-gothen="touchme__movie-dialogue__s942\|stop">Stop the rest<\/button>/);
  assert.doesNotMatch(h2, /\|ready"/, "out somewhere already: never back to Ready");
  P.state().goArm = "";
  P.state().goArm = it.id;
  const ask = goCardOf(P.waitingHtml(p), it.id);
  assert.match(ask, /Cancel this video&#39;s posts\? The later posts move up into the gap\.|Cancel this video's posts\? The later posts move up into the gap\./);
  assert.match(ask, /data-gothen="touchme__movie-dialogue__s941\|ready">Send it back to Ready<\/button><button type="button" class="fm-danger" data-gothen="touchme__movie-dialogue__s941\|delete">Delete it<\/button>/);
  P.state().goArm = "";
  /* the filters narrow the list */
  const total = Number(/Going out · (\d+)/.exec(html)[1]);
  P.state().goF = { niche: it.page, account: "" };
  html = P.waitingHtml(p);
  const shown = (html.match(/class="wscard edtakenc gocard/g) || []).length;
  assert.ok(shown >= 1 && shown <= total);
  assert.ok(/Going out · \d+( of \d+)?/.test(html));
  P.state().goF = { niche: "pg-nothing", account: "" };
  assert.match(P.waitingHtml(p), /Nothing going out for that choice\./);
  P.state().goF = { niche: "", account: "" };
});

// 19 Dec 2026: remove the duplicate panel without dropping verification data or alerts.
test("Library keeps active cards without repeating open or closed checks. Home links to Calendar", () => {
  const { P } = page(), t = clone(Sample.sampleTracking(NOW));
  const pg = t.pages.find(pg => pg.youtube);
  const item = t.pages.flatMap(pg=>pg.items).find(i=>i.state==="missing");
  t.pages=[pg];
  pg.checks.youtube={match:"exact",day:t.today,at:NOW};
  pg.items=["taken","used"].map((postState,i)=>({...item,postState,title:"Edit "+i,platforms:{youtube:{state:"missing",dueAt:NOW-200000000}}}));
  t.counts.missing=2;
  assert.match(P.trackingHtml(t),/Last YouTube match on/);
  const html=P.waitingHtml(POSTS());
  assert.match(html,/Going out · 4/);
  assert.doesNotMatch(html,/Posts to verify|Closed without confirmation|Edit [01]\b|YouTube due/);
  P.state().sub="post"; P.state().post="waiting";
  assert.doesNotMatch(P.topHtml(),/overdue|fm-late/);
  const empty=P.waitingHtml({...POSTS(),taken:[]});
  assert.match(empty,/Nothing is going out/);
  assert.doesNotMatch(empty,/Posts to verify|Closed without confirmation|Edit [01]\b/);
  assert.match(P.topHtml(),/data-fpost="waiting" aria-selected="true">Going out<\/button>/);
  const alert=P.homeNeeds().find(x=>x.text.includes("not seen posted after 48 hours"));
  assert.match(alert.text,/^1 video was/);
  assert.equal(alert.go,'data-farea="sched"');
  assert.equal(t.counts.missing,2);
  assert.equal(t.pages[0].items.length,2);
});

test("Library navigation counts only the active cards even when tracking shows older checks",()=>{
  const attrs={},badge={setAttribute(k,v){attrs[k]=v;},removeAttribute(k){delete attrs[k];}};
  const {P}=page({els:{fmPostCount:badge}});
  P.trackingHtml(clone(Sample.sampleTracking(NOW)));
  P.waitingHtml(POSTS());P.navBadges();
  assert.equal(attrs["aria-label"],"4 waiting to be posted");
  assert.equal(badge.textContent,"4");
  P.waitingHtml({...POSTS(),taken:[]});P.navBadges();
  assert.equal(badge.hidden,true);
  assert.equal(attrs["aria-label"],undefined);
});
