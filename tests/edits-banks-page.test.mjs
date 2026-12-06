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
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return { P: win.HQEdits, mem, posts, fetched, win };
}
const OV = () => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "medaseubody", title: "Me Dá Seu Body" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50 });
const POSTS = () => clone(Sample.samplePosts(NOW));

/* ---------- P1: tabs, low stock, the remembered tab ---------- */
/* 6 Dec 2026 (Social Farm UI overhaul): intended change. The six tabs are the Farm's bar (hq.html #farmNav: Today · Review ·
   Post · Make · Pages; tests/edits.test.mjs); Post's parts carry the counts: Ready 10, Waiting 7 in red (3 overdue). The
   low-stock line is on Make and Post › Ready only. */
test("Post: Ready · Waiting · Done with their counts (overdue is a red dot on Waiting's number); each low style says so with Make more, on Make only", () => {
  const { P } = page();
  P.readyHtml(POSTS());
  P.trackingHtml(clone(Sample.sampleTracking(NOW)));
  P.state().sub = "post"; P.state().post = "ready";
  const top = P.topHtml();
  assert.match(top, /<h1>Post<\/h1>/);
  assert.deepEqual([...top.matchAll(/data-fpost="([a-z]+)"/g)].map((m) => m[1]), ["ready", "waiting", "done"]);
  assert.match(top, /data-fpost="ready" aria-selected="true">Ready <span class="fmcount fmb-neu">10<\/span>/, "7 + 2 + 1 unsorted ready");
  const red = Sample.sampleTracking(NOW).counts.missing;
  assert.ok(red >= 2);
  /* 6 Dec 2026 (fix round): intended, Waiting's number is neutral like everywhere; overdue is a red dot said in its label;
     the low line is on Make only (Today says it in Needs you, Ready's bank chip says low) */
  assert.match(top, new RegExp('data-fpost="waiting" aria-selected="false">Waiting <span class="fmcount fmb-neu fm-late" aria-label="7 waiting, ' + red + ' overdue">7</span>'));
  assert.doesNotMatch(top, /edlowline/);
  P.state().sub = "make";
  assert.match(P.topHtml(), /class="edlowline" role="status"><span><b aria-hidden="true">⚠<\/b> Movie edits 2 is running low: 2 ready<\/span><button type="button" class="copybtn" data-elowmake="psample02">Make more<\/button>/);
  assert.doesNotMatch(P.topHtml(), /Movie edits 1 is running low/, "7 ready is not under 5");
  for (const [sub, post] of [["post", "ready"], ["review", "ready"], ["post", "waiting"], ["post", "done"], ["pages", "ready"], ["today", "ready"]]) {
    P.state().sub = sub; P.state().post = post;
    assert.doesNotMatch(P.topHtml(), /edlowline/, sub + " " + post);
  }
  P.state().sub = "make";
  assert.match(P.topHtml(), /edlowline/);
});

/* 6 Dec 2026 (Social Farm UI overhaul): intended change. The area is remembered; an old saved tab opens its new place,
   the old Farm side opens Today, nothing saved or something unknown opens Today. */
/* 6 Dec 2026 (Pages round): intended, Today is gone; Review is the default and the old Farm / Today places open it */
test("the remembered place: old tabs open their new place (Posted -> Post › Done, Set up -> Pages, Jobs -> Make), Farm and Today -> Review", () => {
  const at = (ls) => { const st = page({ ls }).P.state(); return st.sub + (st.sub === "post" ? "/" + st.post : ""); };
  assert.equal(at({ bs_hq_editstab: "posted" }), "post/done");
  assert.equal(at({ bs_hq_editstab: "ready" }), "post/ready");
  assert.equal(at({ bs_hq_editstab: "setup" }), "pages");
  assert.equal(at({ bs_hq_editstab: "jobs" }), "make");
  assert.equal(at({ bs_hq_editstab: "review" }), "review");
  assert.equal(at({ bs_hq_editstab: "make" }), "make");
  assert.equal(at({ bs_hq_editstab: "review", bs_hq_farmtab: "farm" }), "review", "the Farm side was the last one shown");
  assert.equal(at({ bs_hq_editstab: "today" }), "review");
  assert.equal(at({ bs_hq_editstab: "styles" }), "styles");
  assert.equal(at({ bs_hq_editstab: "stock" }), "review");
  assert.equal(at({}), "review");
  assert.equal(at({ bs_hq_editstab: "post", bs_hq_posttab: "waiting" }), "post/waiting");
  /* going somewhere keeps it, and the old Farm flag no longer wins */
  const p = page({ ls: { bs_hq_farmtab: "farm" } });
  p.P.setArea("post", "done");
  assert.deepEqual([p.mem.bs_hq_editstab, p.mem.bs_hq_posttab, p.mem.bs_hq_farmtab], ["post", "done", "edits"]);
  p.P.setArea("setup");
  assert.equal(p.P.state().sub, "pages", "an old name still finds its place");
});

/* ---------- P2: Make starts from a style ---------- */
test("Make: 'Which style are you filling?' first (name, what it is, N ready, low); a retired style is not offered", () => {
  const { P } = page();
  const html = P.makeHtml(OV(), {});
  const at = (k) => html.indexOf('data-mksec="' + k + '"');
  assert.ok(at("preset") >= 0 && at("preset") < at("song") && at("song") < at("n"), "style, then song, then How many");
  assert.match(html, /<span class="edst">Style<\/span>/); /* 6 Dec 2026 (Social Farm UI overhaul): intended, it asked "Which style are you filling?" */
  assert.match(html, /name="preset" value="psample01"[\s\S]*?<b>Movie edits 1<\/b><small>Dialogue scene · Heartbreak · Romance · Couple only<\/small><span class="edready">7 ready<\/span>/);
  assert.match(html, /<b>Movie edits 2<\/b>[\s\S]*?2 ready <i class="edlowpill">low<\/i>/);
  assert.doesNotMatch(html, /Movie edits 3/, "retired");
  assert.doesNotMatch(html, /name="mood"/, "the mood comes from the style");
  assert.match(html, />Pick a style</);
  assert.equal(P.makeModel(OV(), {}).missing, "Pick a style");
});

test("Make: picking a style fills and locks its mood, genre, edit style and options; only songs of its mood can be picked; the body is {preset, song, n, lang, model}", () => {
  const { P } = page();
  const html = P.makeHtml(OV(), { preset: "psample01", mood: "sexy", genre: "drama" });
  for (const [k, word] of [["mood", "Heartbreak"], ["genre", "Romance"], ["style", "Dialogue scene"], ["opts", "Subtitle card · Couple only"]]) {
    assert.match(html, new RegExp('data-mksec="' + k + '"><p class="edsechead"><span class="edst">[^<]+</span><b>' + word + "</b>"), k);
    assert.doesNotMatch(html, new RegExp('data-mkopen="' + k + '"'), k + " is locked, not a button");
  }
  assert.match(html, /Set in the style\. Change it in Styles\./); /* 6 Dec 2026 (Pages round): styles have their own area */
  const m = P.makeModel(OV(), { preset: "psample01", mood: "sexy" });
  assert.equal(m.mood, "heartbreak", "Luke's own old mood pick is ignored");
  assert.equal(m.song, "touchme", "Touch Me is the only heartbreak song: picked for you");
  assert.deepEqual(m.songs.map((s) => [s.slug, s.ok]), [["loveyou", false], ["medaseubody", false], ["touchme", true]]);
  assert.equal(m.missing, "");
  assert.equal(m.summary, "10 · Touch Me · Movie edits 1");
  assert.deepEqual(clone(P.makeBody(OV(), { preset: "psample01", n: 4, lang: "pt", model: "fable5" })), { preset: "psample01", song: "touchme", n: 4, lang: "pt", model: "fable5" });
  /* Movie edits 2 is a sensual Dialogue scene. 7 Dec 2026: intended change (Luke's rule: a Dialogue scene takes Love You
     with Sexy only), Love You is grey with the rule's words, so Touch Me is the one song and is picked for you */
  const two = P.makeModel(OV(), { preset: "psample02" });
  assert.equal(two.song, "touchme"); assert.equal(two.missing, ""); assert.equal(two.look, "glow");
  assert.deepEqual(clone(two.songs.find((s) => s.slug === "loveyou")), { slug: "loveyou", title: "Love You", moods: ["sexy"], ok: false, why: "Love You · Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)" });
  /* the server takes that body: the style's fields win, then Make's own checks */
  const b = B.presetBody(P.makeBody(OV(), { preset: "psample01" }), Sample.samplePresets()[0]);
  assert.doesNotThrow(() => E.validateJob(b, ["loveyou", "touchme", "medaseubody"]));
});

test("Make: another style clears a song that doesn't fit it (said in amber); no style yet -> Make a style first -> Styles; Same as last keeps the style", () => {
  const { P } = page();
  const mk = { preset: "psample02", song: "loveyou" };
  P.pick(OV(), mk, "preset", "psample01");
  assert.equal(mk.song, "touchme");
  assert.equal(mk.warn, "Love You doesn't fit Movie edits 1, so Touch Me is picked");
  const none = { ...OV(), presets: [] };
  const html = P.makeHtml(none, {});
  assert.match(html, /data-esub="styles">Make a style first</);
  assert.doesNotMatch(html, /id="edMake"/);
  assert.equal(P.makeModel(none, {}).missing, "Make a style first");
  const last = P.fromLast(OV(), { preset: "psample01", song: "touchme", n: 6, model: "opus5", lang: "en" });
  assert.equal(last.preset, "psample01"); assert.equal(last.song, "touchme"); assert.equal(last.warn, "");
  const gone = P.fromLast(OV(), { preset: "psample03", song: "touchme" });
  assert.equal(gone.preset, ""); assert.match(gone.warn, /Last time's style isn't on HQ any more/);
});

test("Make: a style whose edit style the Mac can't make yet says so and can't be sent", () => {
  const { P } = page();
  const ov = OV();
  ov.worker = { ...ov.worker, styles: ["dialogue"] };
  ov.presets = [...ov.presets, { id: "psample09", family: "movie", name: "Lyric test", fields: { mood: "heartbreak", genre: "romance", editStyle: "lyric", styles: ["movie-lyric"], caption: "line", couple: true }, threshold: 5, retired: false, ready: 0, low: true, line: "" }];
  const m = P.makeModel(ov, { preset: "psample09" });
  assert.equal(m.missing, "Can't make this style yet");
  assert.match(m.blocked, /coming soon: the Mac mini can't make it yet/);
});

/* ---------- P3: [Style] on Review and Jobs ---------- */
test("Review: a card's line starts with its style in brackets ([Unsorted] for an edit from before styles); Jobs: [Style] before the line, nothing for an old job", () => {
  const { P } = page();
  const items = Sample.sampleReview(NOW);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, the style is a pill without brackets; no style yet says so */
  assert.match(P.reviewCard(items[0]), /<p class="edline"><b class="edtag">Movie edits 1<\/b> /);
  assert.match(P.reviewCard(items[1]), /<p class="edline"><b class="edtag">Movie edits 2<\/b> /);
  assert.match(P.reviewCard(items[2]), /<p class="edline"><b class="edtag is-none">No style yet<\/b> /);
  const html = P.jobsHtml(OV());
  assert.match(html, /<b class="edtag">Movie edits 1<\/b> Touch Me/);
  assert.match(html, /<b class="edtag">Movie edits 2<\/b> Touch Me/);
  const old = html.split("<article").find((a) => /Me Dá Seu Body|medaseubody/.test(a));
  assert.ok(old && !/edtag/.test(old), "a job from before styles has no tag");
});

/* ---------- P4: banks and the take ---------- */
test("Ready to post: one bank chip per style with its count and a low mark; Unsorted only when it holds edits; a retired style only while it still has some", () => {
  const { P } = page();
  const p = POSTS();
  assert.deepEqual(P.bankList(p).map((b) => [b.id, b.ready, b.low]), [["psample01", 7, false], ["psample02", 2, true], ["unsorted", 1, false]]);
  const html = P.readyHtml(p);
  assert.match(html, /data-pbank="psample01" aria-pressed="true"><span>Movie edits 1<\/span><b class="edbn">7<\/b>/);
  assert.match(html, /class="edbank low" data-pbank="psample02"[^>]*><span>Movie edits 2<\/span><b class="edbn">2<\/b><i class="edlowpill" aria-label="running low">low<\/i>/);
  assert.match(html, /data-pbank="unsorted"[^>]*><span>Unsorted<\/span><b class="edbn">1<\/b>/);
  assert.equal((html.match(/class="edcard edpost"/g) || []).length, 7, "the first bank's 7 edits");
  /* a retired style that still holds edits stays, marked; one with none goes; Unsorted at 0 goes */
  const q = POSTS();
  q.banks = q.banks.concat([{ id: "psample03", name: "Movie edits 3", family: "movie", familyLabel: "Movie edits", ready: 1, threshold: 5, low: false, retired: true }]);
  q.items[0].presetId = "psample03";
  q.items = q.items.filter((it) => it.presetId !== null);
  const list = P.bankList(q);
  assert.ok(list.some((b) => b.id === "psample03" && b.retired && b.ready === 1));
  assert.ok(!list.some((b) => b.id === "unsorted"));
  assert.match(P.readyHtml(q), /Movie edits 3 · retired/);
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
  assert.match(html, /<label class="edfor">For<select data-ppage="[^"]+"><option value="">Pick the page<\/option><option value="pgsample01">Sample Fan Page<\/option><option value="pgsample02">Second Sample Page<\/option><\/select>/);
  assert.doesNotMatch(html, /Flow Sample Page/);
  const one = POSTS(); one.pages = one.pages.slice(0, 1);
  assert.equal(P.pageFor(one, it), "pgsample01");
  assert.match(P.readyHtml(one), /<p class="edfor1">For <b>Sample Fan Page<\/b><\/p>/);
  const none = POSTS(); none.pages = [];
  assert.match(P.readyHtml(none), /data-esub="pages">Add a page for Movie edits first</);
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
  assert.match(P.waitingHtml(), /Waiting to be posted · 8/);
  assert.match(P.waitingHtml(), /Downloading… 0 of 9/);
  assert.equal(P.state().post, "waiting", "the page follows the edit to Post › Waiting");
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
  const html = P.waitingHtml(clone(Sample.samplePosts(Date.now())));
  const at = html.indexOf('id="post-touchme__movie-dialogue__s940"');
  const card = html.slice(html.lastIndexOf("<article", at), html.indexOf("</article>", at));
  /* 6 Dec 2026: the sample is pinned to NOW but "ago" is worked out from the real clock, so hours turn into days */
  assert.match(card, /<b class="edtag">Movie edits 1<\/b> Lilian · Second Sample Page · \d+ (h|days?) ago/);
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
  const after = P.waitingHtml(), at2 = after.indexOf('id="post-touchme__movie-dialogue__s940"');
  const card2 = after.slice(after.lastIndexOf("<article", at2), after.indexOf("</article>", at2));
  assert.match(card2, /✓ Saved to a phone/);
  assert.match(card2, /data-pundo="touchme__movie-dialogue__s940">Undo "Saved"</);
  assert.doesNotMatch(card2, /data-pyes=|data-pback=/, "no second Yes, and a saved edit isn't put back");
  assert.match(card2, /data-pdl="touchme__movie-dialogue__s940">Download again</, "still downloadable");
  /* put back asks first, in place */
  const b = page();
  b.P.waitingHtml(POSTS());
  b.P.state().pbArm = "touchme__movie-dialogue__s940";
  assert.match(b.P.waitingHtml(), /Put it back in Movie edits 1\? Anyone can take it again\.[\s\S]*data-pbackyes="touchme__movie-dialogue__s940"/);
  await b.P.putBack("touchme__movie-dialogue__s940");
  assert.deepEqual(b.posts[0], { url: "/api/edits/posts/putback", body: { name: "touchme__movie-dialogue__s940" } });
});

test("Unsorted: 'Move to a style' (posts/sort {name, preset}), never a Take button", async () => {
  const { P, posts } = page();
  const p = POSTS();
  P.state().bank = "unsorted";
  P.state().overview = OV();
  const html = P.readyHtml(p);
  assert.match(html, /<label class="edfor">Move to a style<select data-psortsel="touchme__movie-dialogue__s930"><option value="">Pick a style<\/option><option value="psample01">Movie edits 1<\/option><option value="psample02">Movie edits 2<\/option><\/select>/);
  assert.doesNotMatch(html.slice(html.indexOf("edgrid")), /data-ptake=/);
  P.state().sortPick["touchme__movie-dialogue__s930"] = "psample02";
  await P.sortPost("touchme__movie-dialogue__s930");
  assert.deepEqual(posts[0], { url: "/api/edits/posts/sort", body: { name: "touchme__movie-dialogue__s930", preset: "psample02" } });
});

/* ---------- P5: Posted ---------- */
test("Posted: one card per page (handles, run by, the last check per platform); every state in its colour; a green tick inside a red item; links only https", () => {
  const { P } = page();
  const t = clone(Sample.sampleTracking(NOW));
  const html = P.trackingHtml(t);
  assert.match(html, /<h3>Sample Fan Page<\/h3><p class="dmeta">TikTok @example_page · Instagram @example_page · run by Luke<\/p>/);
  /* 5 Dec 2026 (warming up): the sample's second page has an Instagram still warming up (it had no Instagram) */
  assert.match(html, /<h3>Second Sample Page<\/h3><p class="dmeta">TikTok @example_page_two · Instagram @example_page_two · Instagram not ready for posts yet · run by Lilian<\/p>/); /* 6 Dec 2026 (Social Farm UI overhaul, fix round): intended, plain words for "warming up" */
  assert.match(html, /Old Sample Page <span class="edret">retired<\/span>[\s\S]*?No handle yet/);
  /* 6 Dec 2026 (Pages fix round, persona): intended, it says they are the bots */
  assert.match(html, /The bot Kevin checked TikTok today \d\d:\d\d: matched a video · The bot Steve checked Instagram (today \d\d:\d\d|yesterday): nothing posted/);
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
  assert.match(P.trackingHtml({ now: NOW, today: "2026-12-05", days: 30, pages: [], counts: {} }), /Add your first fan page in Pages[\s\S]*data-esub="pages"/);
  const one = { now: NOW, today: "2026-12-05", days: 30, counts: {}, pages: [{ id: "pgsample01", family: "movie", name: "Sample Fan Page", tiktok: "example_page", instagram: "", runBy: "Luke", retired: false, checks: { tiktok: null, instagram: null }, items: [] }] };
  const html = P.trackingHtml(one);
  assert.match(html, /No bot has checked TikTok yet/);
  assert.match(html, /Nothing taken for this page in the last 30 days\./);
});

/* ---------- Set up ---------- */
/* 6 Dec 2026 (Pages round): intended, Styles is its own area (stock cards: a meter, N ready, the low-stock number on the
   card, Make more; low ones first; a type with no style yet is one line with + Add) and Pages is one list of page cards
   (a status pill, one chip per handle, "not ready for posts yet" on the right handle). Retire moved into Edit. */
test("Styles: by type, low first, a stock card each (meter, N ready, the warn-under number, Make more); an empty type is one line with + Add; retired folded", () => {
  const { P } = page();
  const html = P.stylesHtml(clone(Sample.sampleSetup()), OV());
  assert.match(html, /<h2 class="t-lbl">Movie edits<\/h2>/);
  assert.ok(html.indexOf("Movie edits 2") < html.indexOf("Movie edits 1"), "the low one first");
  assert.match(html, /<b>Movie edits 2<\/b><span class="fmpill s-warn">low<\/span>/);
  assert.match(html, /<b>Movie edits 1<\/b><\/p><p class="edsul">Dialogue scene · Heartbreak · Romance · Couple only<\/p><div class="fmmeter s-ok"[^>]*><i style="width:70%"><\/i><\/div><div class="fmstock"><span><b>7 ready<\/b> · warns under<\/span>/);
  assert.match(html, /data-sthr="psample01\|-1"[^>]*>−<\/button><output aria-live="polite">5<\/output>/);
  assert.match(html, /class="edok" data-elowmake="psample02">Make more</);
  assert.match(html, /<p class="fmemptyrow"><span>Stock edits: no style yet<\/span><button type="button" class="fm-text" data-sunew="s:stock">\+ Add<\/button><\/p>/);
  assert.match(html, /<p class="fmemptyrow"><span>Girl Power \(BR\) lines: no style yet<\/span>/);
  assert.match(html, /Retired styles · 1<\/summary>[\s\S]*Movie edits 3[\s\S]*data-suback="s:psample03">Bring back/);
  assert.match(html, /data-sunew="s:movie">\+ New Movie edits style/);
  assert.doesNotMatch(html, /data-suretire=/, "Retire is inside Edit");
  /* Retire, inside Edit, asks first and says where the taken edits are */
  P.state().suArm = "p:pgsample01";
  assert.match(P.retireRow("p", "pgsample01", "Sample Fan Page"), /Retire Sample Fan Page\? It stops getting edits; what it already took stays in Post › Done\./);
  P.state().suArm = "";
});

test("Pages: one card per page (pill, a chip per handle, run by); not ready for posts yet on the right handle; retired folded; + Add a page", () => {
  const { P } = page();
  const html = P.setupHtml(clone(Sample.sampleSetup()), OV());
  assert.match(html, /data-pgadd="1">\+ Add a page</);
  /* 6 Dec 2026 (Pages fix round): intended, the type is on the meta line (the pill stays beside the name) */
  assert.match(html, /<b>Sample Fan Page<\/b><span class="fmpill s-ok">Posting<\/span><\/p><p class="fmchips"><span class="fmchip"><i class="fmhd s-neu" aria-hidden="true"><\/i>TikTok @example_page<\/span><span class="fmchip"><i class="fmhd s-neu" aria-hidden="true"><\/i>Instagram @example_page<\/span><\/p><p class="dmeta">Movie edits · Run by Luke<\/p>/);
  assert.match(html, /TikTok @example_page_two<\/span><span class="fmchip fmchip2"><i class="fmhd s-warn" aria-hidden="true"><\/i>Instagram @example_page_two <em class="s-warn">not ready for posts yet<\/em>/);
  assert.match(html, /Retired · 1<\/summary>[\s\S]*Old Sample Page[\s\S]*data-suback="p:pgsample03"/);
});

/* 6 Dec 2026 (Pages round): the one list joins the fan pages and the recorded accounts on platform + handle (no @, any
   case), in the page only; nothing is moved between the two stores */
test("Pages: farmList joins fan pages and recorded accounts by platform + handle; a retired page claims nothing; needs a look first", () => {
  const { P } = page();
  const pages = [
    { id: "pg1", family: "movie", name: "Page One", tiktok: "Example_Page", instagram: "example_page", warming: [], runBy: "Luke" },
    { id: "pg2", family: "movie", name: "Page Two", tiktok: "page_two", instagram: "", warming: ["tiktok"], runBy: "" },
    { id: "pg3", family: "movie", name: "Old Page", tiktok: "old_page", instagram: "", retired: true },
  ];
  const accounts = [
    { id: "a1", platform: "TikTok", handle: "@example_page", status: "active", owner: "Nova" },
    { id: "a2", platform: "Instagram", handle: "EXAMPLE_PAGE", status: "restricted" },
    { id: "a3", platform: "TikTok", handle: "old_page", status: "active", owner: "Nova" },
    { id: "a4", platform: "YouTube", handle: "example_page", status: "active" },
    { id: "a5", platform: "TikTok", handle: "gone_page", status: "banned", retired: true },
  ];
  const posts = [{ id: "x1", accountId: "a1", views: 1200 }, { id: "x2", accountId: "a2", views: 300 }, { id: "x3", accountId: "a4", views: 5 }];
  const rows = clone(P.farmList(pages, accounts, posts, null));
  assert.deepEqual(rows.map((r) => [r.key, r.pill]), [["p:pg1", "Restricted"], ["p:pg2", "Warming up"], ["a:a4", "Track only"], ["a:a3", "Track only"]]);
  assert.deepEqual(Object.keys(rows[0].accounts).sort(), ["instagram", "tiktok"]);
  assert.equal(rows[0].views, 1500);
  assert.equal(rows[0].runBy, "Luke");
  assert.equal(rows[3].title, "@old_page", "a retired page claims nothing: its account shows on its own");
  assert.ok(!rows.some((r) => r.key === "a:a5"), "a retired account is not listed");
  /* overdue from the tracking: red */
  const track = { days: 30, pages: [{ id: "pg2", checks: {}, items: [{ state: "missing" }, { state: "posted" }, { state: "downloaded", postState: "taken" }] }] };
  const r2 = clone(P.farmList(pages, accounts, posts, track)).find((r) => r.key === "p:pg2");
  assert.deepEqual([r2.tone, r2.pill, r2.posted, r2.waiting, r2.overdue], ["bad", "Overdue 1", 1, 1, 1]);
});

test("Set up: the style form offers the family's edit styles and only the options that edit style shows; its body passes the server's own checks", () => {
  const { P } = page();
  const ov = OV(), su = clone(Sample.sampleSetup());
  const m = P.styleModel(ov, su, { family: "movie", name: "Movie edits 4", mood: "sexy", genre: "romance", style: "lyric" });
  assert.deepEqual(m.styles.map((s) => [s.key, s.ok]), [["dialogue", true], ["lyric", false], ["flow", true]], "Song only isn't made for sexy");
  assert.equal(m.missing, "Pick an edit style");
  const sf = { family: "movie", name: "  Movie   edits 4 ", mood: "sensual", genre: "romance", style: "dialogue", look: "both", couple: false, threshold: 3 };
  P.state().sf = sf;
  const html = P.setupHtml(su, ov);
  assert.match(html, /id="edStyleForm"/);
  assert.match(html, /name="sflook"/); assert.doesNotMatch(html, /name="sfcaption"/); assert.match(html, /name="sfcouple"/);
  assert.match(html, />Save style</);
  const body = clone(P.styleBody(ov, su, sf));
  assert.deepEqual(body, { family: "movie", name: "Movie edits 4", fields: { mood: "sensual", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue", "movie-glow"], couple: false }, threshold: 3 });
  assert.doesNotThrow(() => B.cleanFields("movie", body.fields));
  const lyric = { family: "movie", name: "Lyric one", mood: "heartbreak", genre: "drama", style: "lyric", caption: "line" };
  P.state().sf = lyric;
  const lh = P.setupHtml(su, ov);
  assert.match(lh, /name="sfcaption"/); assert.doesNotMatch(lh, /name="sflook"/);
  const lb = clone(P.styleBody(ov, su, lyric));
  assert.deepEqual(lb.fields, { mood: "heartbreak", genre: "drama", editStyle: "lyric", styles: ["movie-lyric"], caption: "line", couple: true });
  assert.equal(lb.threshold, 5, "the default line");
  assert.doesNotThrow(() => B.cleanFields("movie", lb.fields));
  /* editing keeps its id and reads its look back */
  const back = P.styleFromPreset(Sample.samplePresets()[1]);
  assert.equal(back.look, "glow");
  assert.equal(clone(P.styleBody(ov, su, back)).id, "psample02");
  assert.deepEqual(clone(P.styleBody(ov, su, back)).fields.styles, ["movie-glow"]);
});

test("Set up: saving posts presets / pages; retire and bring back post the retire routes; the sample saves nothing", async () => {
  const { P, posts } = page();
  const ov = OV(), su = clone(Sample.sampleSetup());
  P.setupHtml(su, ov);
  P.state().sf = { family: "movie", name: "Movie edits 4", mood: "heartbreak", genre: "romance", style: "dialogue", look: "dialogue", couple: true, threshold: 0 };
  await P.saveForm("style");
  assert.equal(posts[0].url, "/api/edits/presets");
  assert.equal(posts[0].body.threshold, 0, "0 = never warn");
  P.state().pf = { family: "movie", name: " Sample Fan Page 2 ", tiktok: "@example_page_three", instagram: "", runBy: "Lilian" };
  await P.saveForm("page");
  /* 5 Dec 2026 (warming up): the body carries warming (none ticked) */
  assert.deepEqual(posts[1], { url: "/api/edits/pages", body: { family: "movie", name: "Sample Fan Page 2", tiktok: "@example_page_three", instagram: "", runBy: "Lilian", warming: [] } });
  await P.retire("s:psample02", true);
  await P.retire("p:pgsample03", false);
  assert.deepEqual(posts.slice(2), [{ url: "/api/edits/presets/retire", body: { id: "psample02", retired: true } }, { url: "/api/edits/pages/retire", body: { id: "pgsample03", retired: false } }]);
  assert.deepEqual(clone(P.pageBody({ id: "pgsample01", family: "movie", name: "x y", tiktok: " example_page ", instagram: "example _page", runBy: "" })), { family: "movie", name: "x y", tiktok: "example_page", instagram: "example_page", runBy: "", warming: [], id: "pgsample01" });
  const s = page({ sample: true });
  s.P.setupHtml(su, ov);
  s.P.state().pf = { family: "movie", name: "Sample Fan Page 2" };
  assert.equal(await s.P.saveForm("page"), false);
  assert.equal(await s.P.retire("s:psample01", true), false);
  assert.equal(s.posts.length, 0);
});

/* ---------- 5 Dec 2026: hold until posted everywhere, Mark posted, warming up (spec §13) ---------- */
const cardOf = (html, id) => { const at = html.indexOf('id="post-' + id + '"'); return html.slice(html.lastIndexOf("<article", at), html.indexOf("</article>", at)); };
test("held cards: each says where it was seen; posted on Instagram waiting for TikTok keeps Download again and offers Mark posted on TikTok but no Put back; saved shows ✓ and no Yes; red is red", () => {
  const { P } = page();
/* 6 Dec 2026 (Social Farm UI overhaul): intended change, the held edits are Post › Waiting (they were above the bank in Ready to post) */
  const html = P.waitingHtml(POSTS());
  /* review, 5 Dec 2026: the held cards are the same made-up edits as Posted's held items (seven; it was four) */
  assert.match(html, /Waiting to be posted · 7/);
  assert.doesNotMatch(P.readyHtml(), /edtakenc/, "Ready shows the bank only");
  assert.ok(html.indexOf("medaseubody__movie-dialogue__s945") < html.indexOf("touchme__movie-dialogue__s941"), "red ones first");
  assert.match(html, /stays here to download again until it is posted on every platform/);
  const ig = cardOf(html, "touchme__movie-dialogue__s941");
  assert.match(ig, /class="edheld s-waiting">Posted on Instagram · waiting for TikTok</);
  assert.match(ig, /class="edplat p-posted">[\s\S]*?Posted on Instagram/);
  assert.match(ig, /data-pdl="touchme__movie-dialogue__s941">Download again</);
  assert.match(ig, /data-pmark="touchme__movie-dialogue__s941\|tiktok">Mark posted on TikTok</);
  assert.doesNotMatch(ig, /data-pback=/, "seen posted: never put back");
  assert.doesNotMatch(ig, /data-pmark="[^"]*\|instagram"/);
  /* review, 5 Dec 2026: posted somewhere means saved: no "Saved to your phone? Yes" on it */
  assert.doesNotMatch(ig, /data-pyes=/);
  const saved = cardOf(html, "touchme__movie-dialogue__s942");
  assert.match(saved, /✓ Saved to a phone/);
  assert.doesNotMatch(saved, /data-pyes=/);
  /* review, 5 Dec 2026: the sample's red held edits are Posted's red items (s943 posted on TikTok, red on Instagram;
     s945 and s946 nothing seen) */
  const red = cardOf(html, "medaseubody__movie-dialogue__s945");
  assert.match(red, /class="wscard edtakenc[^"]*edredc/);
  assert.match(red, /class="edheld s-missing">Not posted yet · nothing seen 48 h after it was taken</);
  const half = cardOf(html, "touchme__movie-dialogue__s943");
  assert.match(half, /class="wscard edtakenc[^"]*edredc/);
  assert.match(half, /class="edheld s-missing">Posted on TikTok · nothing seen on Instagram 48 h after it was taken</);
  /* each red held card is a red item on Posted and a red line on Farm Home */
  const tr = Sample.sampleTracking(NOW), redPosted = tr.pages.flatMap((pg) => pg.items).filter((i) => i.state === "missing").map((i) => i.edit).sort();
  const redHeld = POSTS().taken.filter((x) => x.platforms.some((pl) => pl.state === "missing")).map((x) => x.id).sort();
  assert.deepEqual(redHeld, redPosted);
  assert.deepEqual(Sample.sampleRed(NOW).map((x) => x.id.slice(4)).sort(), redPosted);
});

test("Mark posted asks first in place (Not yet cancels), then posts posts/posted {name, platform} and reloads; a refusal says the server's sentence; the sample saves nothing", async () => {
  const { P, posts } = page({ answer: (url) => (url === "/api/edits/posts/posted" ? { s: 200, j: { ok: true, id: "touchme__movie-dialogue__s941", platform: "tiktok", everywhere: true } } : { s: 200, j: { ok: true } }) });
  P.waitingHtml(POSTS());
  P.state().markArm = "touchme__movie-dialogue__s941|tiktok";
  const ask = cardOf(P.waitingHtml(), "touchme__movie-dialogue__s941");
  assert.match(ask, /Mark as posted on TikTok\? It leaves HQ once every platform is posted\./ /* 6 Dec 2026 (UI overhaul): intended, no Drive folder names */);
  assert.match(ask, /data-pmarkyes="touchme__movie-dialogue__s941\|tiktok">Mark posted</);
  assert.match(ask, /data-pmarkno="1">Not yet</);
  assert.equal(await P.markPosted("touchme__movie-dialogue__s941|tiktok"), true);
  assert.deepEqual(posts[0], { url: "/api/edits/posts/posted", body: { name: "touchme__movie-dialogue__s941", platform: "tiktok" } });
  assert.equal(P.state().markArm, "");
  const no = page({ answer: () => ({ s: 400, j: { error: "This edit doesn't wait for TikTok: only Instagram.", code: "platform" } }) });
  no.P.waitingHtml(POSTS());
  assert.equal(await no.P.markPosted("touchme__movie-dialogue__s941|tiktok"), false);
  const s = page({ sample: true });
  s.P.waitingHtml(POSTS());
  assert.equal(await s.P.markPosted("touchme__movie-dialogue__s941|tiktok"), false);
  assert.equal(s.posts.length, 0);
});

test("Posted: a held item offers Mark posted on each platform not posted yet and says it's held in HQ; a used one says it moved to 3 Used", () => {
  const { P } = page();
  const t = clone(Sample.sampleTracking(NOW));
  const html = P.trackingHtml(t);
  assert.match(html, /held in HQ until it's posted everywhere/);
  assert.match(html, /· posted everywhere</); /* 6 Dec 2026 (UI overhaul): intended, no Drive folder names ("moved to 3 Used") */
  const marks = t.pages.flatMap((pg) => pg.items).reduce((n, it) => n + (it.markable || []).length, 0);
  assert.ok(marks >= 1);
  assert.equal((html.match(/data-pmark="/g) || []).length, marks);
});

test("warming up: Set up's page form has the checkbox under each handle; ticking it sends warming (only with a handle typed); the take says where to post", () => {
  const { P } = page();
  const su = clone(Sample.sampleSetup());
  P.setupHtml(su, OV());
  P.state().pf = P.pageFromPage(su.pages.find((x) => x.name === "Second Sample Page"));
  const form = P.setupHtml(su, OV());
  assert.match(form, /<label class="edcheck edwarm"><input type="checkbox" name="pfwarm_tiktok"><span>Not ready for posts yet \(no edits, no checks\)<\/span><\/label>/);
  assert.match(form, /<label class="edcheck edwarm"><input type="checkbox" name="pfwarm_instagram" checked><span>Not ready for posts yet \(no edits, no checks\)<\/span><\/label>/);
  assert.deepEqual(clone(P.pageBody({ family: "movie", name: "x", tiktok: "example_warm", instagram: "", warming: ["tiktok", "instagram"] })).warming, ["tiktok"]);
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
    { id: "jfail", state: "failed", words: "Failed: made-up reason", song: "s1", n: 4, lang: "en", model: "opus5", presetId: "psample01", createdAt: 2 },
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

test("Jobs: Make again on a failed job from a live style posts Make's own call (style, song, number, language, model)", async () => {
  const { P, posts } = page({ answer: () => ({ s: 200, j: { ok: true, job: { id: "jnew", state: "waiting", words: "Waiting for the Mac mini", song: "s1", n: 4, lang: "en", createdAt: 7 } } }) });
  const ov = JOBS_OV(), html = P.jobsHtml(ov);
  assert.match(html, /data-ejagain="jfail">Make again</);
  assert.doesNotMatch(html, /data-ejagain="jfail2"/, "its style is retired");
  assert.doesNotMatch(html, /data-ejagain="j(done|run|claim|gone)"/);
  assert.equal(await P.makeAgain("jfail"), true);
  assert.deepEqual(posts[0], { url: "/api/edits/jobs", body: { preset: "psample01", song: "s1", n: 4, lang: "en", model: "opus5" } });
  assert.equal(P.state().overview.jobs[0].id, "jnew", "the new job is listed");
  assert.equal(await P.makeAgain("jfail2"), false);
  assert.equal(posts.length, 1, "nothing asked for a retired style");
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
test("Pages fix round: bar counts from Review, Review header = badge, one Team list, Health for a bare handle, Track only, Add switching", () => {
  const el = () => ({ hidden: true, textContent: "", className: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, classList: { toggle() {} } });
  const els = { fmPagesDot: el(), fmStylesDot: el(), editsCount: el(), fmPostCount: el() };
  const { P, win } = page({ els });
  const farm = { workspace: "farm", accounts: [{ id: "fa1", platform: "TikTok", handle: "made.up.track", status: "active", owner: "Nova" }], posts: [], rollups: { perAccount: { fa1: { posts: 45, views: 4500 } } }, team: [] };
  win.HQWorkspace = { data: () => farm, botCount: () => 1 };
  const st = P.state();
  st.sub = "review"; st.review = [{ id: "e1" }, { id: "e2" }];
  st.setup = clone(Sample.sampleSetup()); st.track = clone(Sample.sampleTracking(NOW)); st.overview = OV();
  P.navBadges();
  assert.equal(els.fmPagesDot.hidden, false);
  assert.match(els.fmPagesDot.className, /fmb-red/);
  assert.equal(els.fmPagesDot.textContent, "2", "two sample pages are overdue");
  assert.equal(els.fmStylesDot.textContent, "1");
  assert.equal(els.editsCount.textContent, "3");
  assert.match(P.topHtml(), /2 to review · 1 from the bots/);
  /* Team and Run by: everyone a page is run by and every owner */
  st.sub = "pages";
  const html = P.setupHtml(st.setup, OV());
  assert.match(html, /<span class="fmpill s-neu">Track only<\/span>/);
  assert.match(html, /Recorded by hand: 45 posts · 4,500 views/, "every post, from the server's totals");
  st.pf = P.pageFromPage(st.setup.pages[0]);
  const form = P.setupHtml(st.setup, OV());
  for (const n of ["Luke", "Lilian", "Nova"]) assert.match(form, new RegExp("<option[^>]*>" + n + "</option>"), n);
  st.pf = null;
  /* a fan page's handle with no account row: the same Health select, saved as add_account */
  st.pgOpen["p:pgsample01"] = true;
  assert.match(P.setupHtml(st.setup, OV()), /data-pghealthnew="TikTok\|example_page\|Luke"/);
});
