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


/* ---------- 2. the page: the row, the filter, Approve all, the kept choice ---------- */


