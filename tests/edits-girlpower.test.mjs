/* Female power (Brazil) ("Girl Power (BR)", 6 Dec 2026) was removed on 19 Dec 2026 (Luke: "fully remove the brazilian
   female power from the hq farm the accounts section and from the creator section remove it all"). Nothing offers it and
   nothing new takes it (tests/edits-brazil-removed.test.mjs). What this file still pins is that an edit, a job or a
   style saved BEFORE that day still reads:
   - the recipe keeps the post caption, its review line still says Female power (Brazil), its card shows the line and
     the post caption;
   - an old job still files under the group "lines" and reads the group's old name;
   - a new job, style (Set up) or Make pick for it is refused.
   Every style, id and line here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-06T15:00:00Z");
const SONGS = ["loveyou", "touchme"];
const no = (b, re, o) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));
const clone = (x) => JSON.parse(JSON.stringify(x));

test("server: a Female power (Brazil) job is refused, even when an older Mac still says it can make it", () => {
  const GP_OK = { codex:true, forDirect:true, workerStyles: ["dialogue", "lyric", "flow", "girlpower"] };
  const STYLE = /^Edit style: Dialogue scene, Song only, Female power \(English\), Flow edit, Anime Edits or Her photos & videos\.$/;
  /* the body an old cached page sends (no song): refused like any job without one; with a song, mood and genre: by its edit style */
  no({ editStyle: "girlpower", genre: "girlpowerbr", n: 3, captions: [] }, /^Pick a song\.$/, GP_OK);
  no({ editStyle: "girlpower", n: 1, lang: "pt" }, /^Pick a song\.$/, GP_OK);
  no({ editStyle: "girlpower", song: "touchme", mood: "heartbreak", genre: "girlpowerbr", n: 1 }, /^Genre: Romance, Drama, Anime Edits or Female power \(English\)\.$/, GP_OK);
  no({ editStyle: "girlpower", song: "touchme", mood: "heartbreak", genre: "romance", n: 1 }, STYLE, GP_OK);
  no({ song: "touchme", styles: ["gp-line"], n: 1 }, /^Unknown style: gp-line\.$/, GP_OK);
  /* the other styles are as before */
  assert.throws(() => E.validateJob({ editStyle: "flow", genre: "romance", mood: "sensual", n: 1 }, SONGS, GP_OK), /^EditsError: Pick a song\.$/);
});

test("Set up: no Female power (Brazil) family; a style for it is refused", async () => {
  assert.equal(B.FAMILIES.find((f) => f.key === "lines"), undefined);
  assert.throws(() => B.cleanFields("movie", { mood: "sexy", genre: "romance", editStyle: "girlpower" }), /^EditsError: Edit style: /);
  await assert.rejects(B.savePreset(memoryDesk(), NOW, { family: "lines", name: "Girl Power 1", fields: { editStyle: "girlpower" } }), /^EditsError: Family: Movie edits, Anime Edits, Female power \(English\), Couples & romance or Memes\.$/);
});

/* ---------- made before 19 Dec 2026: still reads ---------- */
test("recipe: the post caption is kept (up to 300 characters), the review line says Girl Power", () => {
  const post = "Quem entendeu, entendeu. " + "x".repeat(400);
  const r = E.cleanRecipe({ id: "girlpower__gp-line__0a1b2c3d", song: "girlpower", style: "gp-line", lang: "pt", hook: { id: "gp", text: "Uma linha inventada para o teste." }, post });
  assert.equal(r.post.length, 300);
  assert.equal(r.hook.text, "Uma linha inventada para o teste.");
  assert.equal(E.recipeLine(r), "Female power (Brazil) · Portuguese line");
  assert.ok(!E.STYLE_KEYS.includes("gp-line"), "19 Dec 2026: no new job may ask for it");
});

test("an old job still files under its group and reads the group's old name", () => {
  const old = { id: "jold0000001", for: "mac", song: "", styles: ["gp-line"], n: 3, lang: "pt", seconds: 6, tone: "", footage: "all", model: "codex", mood: "", genre: "girlpowerbr", editStyle: "girlpower",
    state: "done", done: 3, total: 3, edits: [], error: "", createdAt: new Date(NOW).toISOString() };
  const view = E.jobView(old, { beat: null, now: NOW });
  assert.deepEqual([view.group, view.groupLabel, view.words], ["lines", "Female power (Brazil)", "Done: 3 edits"]);
  assert.equal(E.groupOfJob({ editStyle: "girlpower" }), "lines");
  assert.equal(E.groupOfStyle("gp-line"), "lines");
});

/* ---------- the page ---------- */
const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
function page() {
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample: false, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return win.HQEdits;
}
const OV = (can) => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  worker: { styles: can || ["dialogue", "lyric", "flow", "girlpower"], library: {} } });


