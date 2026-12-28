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


/* ---------- P3: [Style] on Review and Jobs ---------- */
/* 7 Dec 2026 (Make rework): intended change, the tag is the edit's GROUP, worked out from its style (Luke: "add the group
   as the card's tag"); the genre chips stay as they are. An edit whose group can't be told has no tag. */

/* ---------- P4: banks and the take ---------- */
/* 7 Dec 2026 (Make rework): intended change, one bank per GROUP (Luke: "post banks per group, with the low-stock threshold
   per group set in Post"); each bank has its stock line (N ready · warns under T, − / +) and Make more when low; "Not
   sorted" only while it holds an edit HQ can't file by its style */

/* 5 Dec 2026 (stage A1, separate logins): who posts is the person logged in, no longer a Luke / Lilian choice kept on
   the device (bs_hq_poster). GET posts says who that is (me); without it the page's own login line (HQ.me). */



/* 5 Dec 2026 (stage A1): "nobody picked as poster" is gone (the login is the poster); no page is still refused */


/* 5 Dec 2026 (hold until posted everywhere): it was "Taken, not saved yet"; the card no longer goes away on Yes, it is
   marked saved with its Undo and stays until the edit is posted everywhere */

/* 7 Dec 2026 (Make rework): intended change, an edit HQ can't file by its style is given its GROUP (posts/sort {name,
   group}); there is no style to move it into */

/* ---------- P5: Posted ---------- */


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

/* 8 Dec 2026 (Accounts v3): Mark posted is on Ready's "Taken to post by hand" cards (Going out has no button) */



/* ---------- the look ---------- */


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

/* 7 Dec 2026 (Make rework): intended change, Make again needs no style: it asks for the failed job's own choices again
   (vibe or mood and genre, edit style, looks, song, number, language, model, captions). A job from before edit styles
   (no editStyle) can't be asked again. */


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

/* 8 Dec 2026 (Accounts v3; Luke: no groups anywhere): the old Groups view is deleted, so this test of it went with it.
   What it held is tested where it lives now: tests/hq-accounts-v3-page.test.mjs (what it posts and Run by are account settings). */

/* 9 Dec 2026 (Luke: "add the option to delete things from the ready section") */

/* 9 Dec 2026 (Luke: "going out section should show the exact content going out and the date, who approved it and an
   option to cancel ... view by genre or niche or account") */


