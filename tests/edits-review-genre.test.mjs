/* HQ Social Farm › Review by genre (7 Dec 2026, Luke: "in the review category lets set it up that we can review by genre").
   1. The server files each review card under a genre: the recipe's genre (the Mac mini stamps it), else its renderer
      style's (stock-badgirl = Female power, anime-flow = Anime Edits), else "other". /api/edits/review sends it.
      19 Dec 2026: Female power (Brazil) (genre girlpowerbr) is gone; an old gp-line edit is filed under "other".
   2. Review shows a row of chips (All · Romance · Drama · Anime Edits · Female power · Other), only the genres with
      edits waiting, each with its count, no row when one genre only. A chip shows that genre's cards; "Approve all N on
      screen" acts on those only; the choice is kept on the phone and goes back to All when its genre empties.
   Every name, id and key here is made up; the store is the in-memory desk, Drive a fake. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
const HTML = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));

function page({ ls = {} } = {}) {
  const mem = { ...ls };
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample: true, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return { P: win.HQEdits, mem };
}
const item = (id, recipe, genre) => ({ id, recipe, line: "x", ...(genre !== undefined ? { genre } : {}) });
const LABELS = E.GENRES;

/* ---------- 1. the server ---------- */
test("reviewGenre: the recipe's genre, else Female power (English) = Female power, Anime Edits by style, else other (an old Female power (Brazil) line too)", () => {
  assert.equal(E.reviewGenre({ style: "movie-dialogue", genre: "romance" }), "romance");
  assert.equal(E.reviewGenre({ style: "movie-lyric", genre: "drama" }), "drama");
  assert.equal(E.reviewGenre({ style: "stock-badgirl", genre: "femalepower" }), "femalepower");
  assert.equal(E.reviewGenre({ style: "stock-badgirl" }), "femalepower");
  assert.equal(E.reviewGenre({ style: "anime-flow" }), "anime");
  assert.equal(E.reviewGenre({ style: "gp-line" }), "other", "19 Dec 2026: that genre is gone");
  assert.equal(E.reviewGenre({ style: "gp-line", genre: "girlpowerbr" }), "other", "an old recipe's stamped genre is never passed on");
  assert.equal(E.reviewGenre({ style: "movie-dialogue" }), "other");
  assert.equal(E.reviewGenre({ style: "movie-dialogue", genre: "comedy" }), "other", "an unknown genre is never passed on");
  assert.equal(E.reviewGenre(null), "other");
  assert.equal(E.reviewGenre({}), "other");
  assert.ok(E.cleanRecipe({ style: "movie-dialogue", genre: "drama" }).genre === "drama", "the recipe keeps its genre");
});

test("reviewList: each item carries its genre (from what the worker told, the kept copy or Drive)", async () => {
  const store = memoryDesk(), files = [];
  const names = ["touchme__movie-dialogue__a01", "loveyou__stock-badgirl__a02", "gp__gp-line__a03", "touchme__movie-glow__a04"];
  names.forEach((n, i) => {
    const t = new Date(NOW - i * 60000).toISOString();
    files.push({ id: "fileMAIN0000" + i, name: n + ".mp4", size: "9000000", createdTime: t }, { id: "fileJSON0000" + i, name: n + ".json", size: "900", createdTime: t });
  });
  await store.setJSON("edit/" + names[0] + ".json", { recipe: { style: "movie-dialogue", song: "touchme", film: "a-made-up-film-2004", genre: "drama" } });
  await store.setJSON("recipe/" + names[1] + ".json", { style: "stock-badgirl", song: "loveyou" });
  const drv = { path: async () => "REVIEWFOLDER01", list: async () => files,
    readJSON: async (id) => (id === "fileJSON00002" ? { style: "gp-line", song: "" } : { style: "movie-glow", song: "touchme", film: "x-2001", genre: "romance" }) };
  const { items } = await E.reviewList(store, drv, "ROOTFOLDER0001", NOW);
  assert.deepEqual(items.map((x) => [x.id, x.genre]), [[names[0], "drama"], [names[1], "femalepower"], [names[2], "other"], [names[3], "romance"]]); /* 19 Dec 2026: an old Female power (Brazil) line is Other */
});

test("?sample=1: Review's made-up edits are in at least three genres (so the chips show), each with its genre", () => {
  const items = Sample.sampleReview(NOW);
  const by = {};
  for (const it of items) { assert.equal(it.genre, E.reviewGenre(it.recipe), it.id); by[it.genre] = (by[it.genre] || 0) + 1; }
  assert.ok(Object.keys(by).filter((k) => k !== "other").length >= 3, JSON.stringify(by));
  assert.ok(by.femalepower >= 2 && by.anime >= 1 && !by.girlpowerbr && by.romance >= 1 && by.drama >= 1, JSON.stringify(by));
});

/* ---------- 2. the page: the pure filter ---------- */
test("reviewByGenre: chips for the genres waiting, in Make's order with Other last, counts without decided cards; one genre = no chips", () => {
  const { P } = page();
  const items = [item("a", { style: "movie-dialogue", genre: "drama" }, "drama"), item("b", { style: "stock-badgirl" }), item("c", { style: "movie-dialogue" }, "other"),
    item("d", { style: "movie-glow" }, "romance"), item("e", { style: "anime-flow" }, "anime"), item("f", { style: "stock-badgirl", genre: "femalepower" })];
  const v = P.reviewByGenre(items, {}, "all", LABELS);
  assert.deepEqual(clone(v.chips), [{ key: "romance", label: "Romance", n: 1 }, { key: "drama", label: "Drama", n: 1 }, { key: "anime", label: "Anime Edits", n: 1 },
    { key: "femalepower", label: "Female power (English)", n: 2 }, /* 7 Dec 2026 (Farm UI round 2): intended, the group's name */ { key: "other", label: "Other", n: 1 }]);
  assert.equal(v.sel, "all"); assert.equal(v.total, 6); assert.equal(v.items.length, 6);
  /* a genre picked: its cards only */
  const fp = P.reviewByGenre(items, {}, "femalepower", LABELS);
  assert.equal(fp.sel, "femalepower"); assert.deepEqual(fp.items.map((x) => x.id), ["b", "f"]);
  /* decided cards aren't counted (they stay listed while their Undo lasts) */
  const d = P.reviewByGenre(items, { b: { choice: "approve" } }, "femalepower", LABELS);
  assert.equal(d.chips.find((c) => c.key === "femalepower").n, 1); assert.deepEqual(d.items.map((x) => x.id), ["b", "f"]);
  /* a genre with nothing waiting (or unknown) -> All */
  assert.equal(P.reviewByGenre(items, { b: {}, f: {} }, "femalepower", LABELS).sel, "all");
  assert.equal(P.reviewByGenre(items, {}, "western", LABELS).sel, "all");
  /* one genre only: no chips, everything shown */
  const one = P.reviewByGenre([items[1], items[5]], {}, "femalepower", LABELS);
  assert.deepEqual(clone(one.chips), []); assert.equal(one.sel, "all"); assert.equal(one.items.length, 2);
  assert.deepEqual(clone(P.reviewByGenre([], {}, "drama").chips), []);
  /* the labels without the overview still read right */
  assert.equal(P.reviewByGenre(items, {}, "all").chips.find((c) => c.key === "anime").label, "Anime Edits");
  /* 19 Dec 2026: an old Female power (Brazil) card (an answer still cached says girlpowerbr) gets no chip of its own: Other */
  const old = P.reviewByGenre(items.concat([item("g", { style: "gp-line" }, "girlpowerbr")]), {}, "girlpowerbr", LABELS);
  assert.equal(old.sel, "all"); assert.ok(!old.chips.some((c) => c.key === "girlpowerbr")); assert.equal(old.chips.find((c) => c.key === "other").n, 2);
});

test("genreOf: the server's genre, else the recipe's, else Female power (English) / Anime Edits by style, else Other", () => {
  const { P } = page();
  assert.equal(P.genreOf(item("a", { genre: "drama" }, "romance")), "romance");
  assert.equal(P.genreOf(item("a", { genre: "drama" })), "drama");
  assert.equal(P.genreOf(item("a", { style: "stock-badgirl" })), "femalepower");
  assert.equal(P.genreOf(item("a", { style: "anime-flow" })), "anime");
  assert.equal(P.genreOf(item("a", { style: "gp-line" })), "other", "19 Dec 2026: Female power (Brazil) is gone");
  assert.equal(P.genreOf(item("a", { style: "gp-line", genre: "girlpowerbr" }, "girlpowerbr")), "other");
  assert.equal(P.genreOf(item("a", { style: "movie-dialogue" })), "other");
  assert.equal(P.genreOf(item("a", {}, "other")), "other");
  assert.equal(P.genreOf({ id: "a" }), "other");
});

/* ---------- 2. the page: the row, the filter, Approve all, the kept choice ---------- */
test("Review: the chip row (All first, counts, the pick pressed), the cards of the genre only, Approve all counts what is shown", () => {
  const { P, mem } = page();
  const items = clone(Sample.sampleReview(NOW));
  P.state().review = items;
  P.state().overview = { genres: E.GENRES };
  const all = P.reviewList();
  assert.match(all, /<div class="edbanks edgenres" role="group" aria-label="Review by genre">/);
  const n = items.length, fp = items.filter((x) => x.genre === "femalepower").length;
  assert.match(all, new RegExp('class="edbank on" data-egenre="all" aria-pressed="true"><span>All</span><b class="edbn">' + n + "</b>"));
  assert.match(all, new RegExp('data-egenre="femalepower" aria-pressed="false"><span>Female power \\(English\\)</span><b class="edbn">' + fp + "</b>"));
  assert.deepEqual([...all.matchAll(/data-egenre="([a-z]+)"/g)].map((m) => m[1]), ["all", "romance", "drama", "anime", "femalepower", "other"]);
  assert.equal((all.match(/<article class="edcard/g) || []).length, Math.min(12, n));
  assert.match(P.allHtml(), new RegExp("Approve all " + Math.min(12, n) + " on screen"));
  /* Female power picked: its cards, its count on Approve all, remembered */
  P.setGenre("femalepower");
  assert.equal(mem.bs_hq_review_genre, "femalepower");
  const one = P.reviewList();
  assert.match(one, /class="edbank on" data-egenre="femalepower" aria-pressed="true">/);
  assert.equal((one.match(/<article class="edcard/g) || []).length, fp);
  for (const it of items.filter((x) => x.genre !== "femalepower")) assert.ok(!one.includes('id="ed-' + it.id + '"'), it.id + " is hidden");
  assert.match(P.allHtml(), new RegExp("Approve all " + fp + " on screen"));
  assert.deepEqual(P.onScreen().map((x) => x.genre), Array(fp).fill("femalepower"), "Approve all would approve these only");
  /* the row is in hq.html's chip look (the bank chips: 44 px, light and dark) */
  assert.match(HTML, /\.edbank\{[^}]*min-height:44px/);
});

test("Review: the choice survives a reload; approving the genre's last card goes back to All, kept on the phone", () => {
  const items = clone(Sample.sampleReview(NOW));
  const { P, mem } = page({ ls: { bs_hq_review_genre: "anime" } });
  P.state().review = items;
  const html = P.reviewList();
  assert.match(html, /class="edbank on" data-egenre="anime" aria-pressed="true">/);
  const gp = items.filter((x) => x.genre === "anime");
  assert.equal(gp.length, 1);
  assert.equal((html.match(/<article class="edcard/g) || []).length, gp.length);
  /* every Anime Edits card decided: All again, kept */
  for (const it of gp) P.state().decided[it.id] = { choice: "approve", undoUntil: Date.now() + 60000 };
  const back = P.reviewList();
  assert.match(back, /class="edbank on" data-egenre="all" aria-pressed="true">/);
  assert.doesNotMatch(back, /data-egenre="anime"/);
  assert.equal(mem.bs_hq_review_genre, "all");
  /* a list still loading or empty never changes the kept choice */
  const s = page({ ls: { bs_hq_review_genre: "drama" } });
  s.P.state().review = null; s.P.reviewList();
  s.P.state().review = []; s.P.reviewList();
  assert.equal(s.mem.bs_hq_review_genre, "drama");
});

test("Approve all never fills gaps with cards behind Show more, including during Undo and revisions",()=>{
  const {P}=page(), s=P.state();
  s.shown=12;
  s.review=Array.from({length:13},(_,i)=>({...item("example"+i,{style:"movie-lyric"},"romance"),group:i===2?"anime":"movie"}));
  s.decided={example1:{choice:"reject",undoUntil:Date.now()+60000}};
  s.needsChannel=[{group:"anime",label:"Anime",text:"Channel pending"}];
  s.review[3].changesRequested=true;
  s.drafts={"change:example4":"Hold on her hand."};
  s.changes={example5:{busy:true}};
  s.why="example6";
  const list=P.reviewList();
  assert.ok(list.includes('id="ed-example11"'));
  assert.ok(!list.includes('id="ed-example12"'));
  const scheduled=Array.from(P.onScreen(),it=>it.id);
  assert.deepEqual(scheduled,["example0","example7","example8","example9","example10","example11"]);
  assert.match(list,/Approve all 6 on screen/);
  assert.match(P.allHtml(),/Approve all 6 on screen/);
  s.shown=24;
  assert.ok(P.onScreen().some(it=>it.id==="example12"));
});
