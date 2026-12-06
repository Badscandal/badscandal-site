/* Girl Power (BR) (6 Dec 2026, Luke's HQ section brief). One locked 6 s clip of her, a fresh Brazilian Portuguese line
   burned in above her; no song (silent, the sound is picked at posting), no mood, no film; Portuguese only; every post
   comes to Review, nothing posts on its own. What it pins:
   - the server: editStyle girlpower makes a job with no song and no mood, lang pt, style gp-line, 6 s, only once the
     Mac says girlpower; English is refused; the genre is its own;
   - a style (Set up) in the Girl Power (BR) family has no mood: only its edit style; its line says Português;
   - the recipe keeps the post caption (longer than other fields), the review line says Girl Power, the card shows the
     line and the post caption;
   - the page: Make with a Girl Power style asks no song and no language, and sends {preset, song "", lang pt}.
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
const GP_OK = { workerStyles: ["dialogue", "lyric", "flow", "girlpower"] };
const GPB = { editStyle: "girlpower", genre: "girlpowerbr", n: 3 };
const v = (b, o) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));
const clone = (x) => JSON.parse(JSON.stringify(x));

test("server: a Girl Power job has no song and no mood, is Portuguese, gp-line, 6 s, and waits for the Mac's word", () => {
  assert.deepEqual(v(GPB, GP_OK), { song: "", styles: ["gp-line"], n: 3, lang: "pt", seconds: 6, tone: "", footage: "all", model: "opus5", mood: "", genre: "girlpowerbr", editStyle: "girlpower" });
  assert.equal(v({ editStyle: "girlpower", n: 1 }, GP_OK).genre, "girlpowerbr", "the genre is its own when left out");
  assert.equal(v({ ...GPB, lang: "pt", song: "touchme", mood: "sexy" }, GP_OK).song, "", "a sent song or mood is ignored");
  no({ ...GPB, lang: "en" }, /^Girl Power \(BR\) is Português only\.$/, GP_OK);
  no({ ...GPB, genre: "romance" }, /^Girl Power \(BR\) doesn't apply to Romance\.$/, GP_OK);
  no(GPB, /^Girl Power \(BR\) isn't ready on the Mac mini yet\.$/);
  no({ ...GPB, n: 0 }, /^How many/, GP_OK);
  no({ ...GPB, model: "gpt" }, /^Made by/, GP_OK);
  const j = v(GPB, GP_OK);
  assert.equal(E.jobLine({ ...j, for: "mac" }), "Girl Power (BR) · Português · Opus 5");
  /* the other styles still need their song */
  assert.throws(() => E.validateJob({ editStyle: "flow", genre: "romance", mood: "sensual", n: 1 }, SONGS, GP_OK), /^EditsError: Pick a song\.$/);
});

test("the job is saved with no song moods and goes to the Mac", async () => {
  const s = memoryDesk();
  const job = await E.createJob(s, v(GPB, GP_OK), NOW, null, { mac: true });
  assert.equal(job.for, "mac");
  assert.deepEqual(job.songMoods, []);
  assert.equal(job.song, "");
});

test("Set up: a Girl Power (BR) style has no mood; its line says Português; Make's body passes the server", async () => {
  assert.deepEqual(B.FAMILIES.find((f) => f.key === "lines"), { key: "lines", label: "Girl Power (BR) lines", editStyles: ["girlpower"] });
  assert.deepEqual(B.cleanFields("lines", { editStyle: "girlpower" }), { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] });
  assert.deepEqual(B.cleanFields("lines", { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"], couple: true }), { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] });
  assert.throws(() => B.cleanFields("lines", { mood: "sexy", editStyle: "girlpower" }), /has no mood/);
  assert.throws(() => B.cleanFields("lines", { editStyle: "girlpower", genre: "romance" }), /doesn't apply to Romance/);
  assert.throws(() => B.cleanFields("movie", { editStyle: "girlpower" }), /isn't part of Movie edits/);
  assert.throws(() => B.cleanFields("lines", { mood: "sensual", genre: "romance", editStyle: "dialogue" }), /isn't part of Girl Power/);
  const s = memoryDesk();
  const p = await B.savePreset(s, NOW, { family: "lines", name: "Girl Power 1", fields: { editStyle: "girlpower" } });
  assert.equal(B.presetLine(p), "Girl Power (BR) · Português");
  const body = B.presetBody({ preset: p.id, song: "", n: 2, lang: "pt", model: "fable5" }, p);
  assert.deepEqual(v(body, GP_OK), { song: "", styles: ["gp-line"], n: 2, lang: "pt", seconds: 6, tone: "", footage: "all", model: "fable5", mood: "", genre: "girlpowerbr", editStyle: "girlpower" });
});

test("recipe: the post caption is kept (up to 300 characters), the review line says Girl Power", () => {
  const post = "Quem entendeu, entendeu. " + "x".repeat(400);
  const r = E.cleanRecipe({ id: "girlpower__gp-line__0a1b2c3d", song: "girlpower", style: "gp-line", lang: "pt", hook: { id: "gp", text: "Uma linha inventada para o teste." }, post });
  assert.equal(r.post.length, 300);
  assert.equal(r.hook.text, "Uma linha inventada para o teste.");
  assert.equal(E.recipeLine(r), "Girl Power (BR) · Portuguese line");
  assert.ok(E.STYLE_KEYS.includes("gp-line"));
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
const GPP = { id: "pgp00001", family: "lines", name: "Girl Power 1", fields: { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] }, threshold: 5, ready: 0, line: "Girl Power (BR) · Português" };
const OV = (can) => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  presets: [GPP], worker: { styles: can || ["dialogue", "lyric", "flow", "girlpower"], library: {} } });

test("page: Make with a Girl Power style asks no song and no language, says it's silent, and sends song \"\" and lang pt", () => {
  const P = page();
  const m = P.makeModel(OV(), { preset: "pgp00001", lang: "en", song: "touchme" });
  assert.equal(m.missing, "");
  assert.equal(m.lang, "pt");
  assert.equal(m.song, "");
  assert.equal(m.blocked, "");
  const html = P.makeHtml(OV(), { preset: "pgp00001" });
  assert.doesNotMatch(html, /data-mksec="song"/);
  assert.doesNotMatch(html, /data-mksec="mood"/);
  assert.doesNotMatch(html, /<select name="lang"/);
  assert.match(html, /Language <b>Português<\/b>/);
  assert.match(html, /Silent: the sound is picked when it's posted/);
  assert.match(html, />Make 10</);
  assert.deepEqual(clone(P.makeBody(OV(), { preset: "pgp00001", n: 4, lang: "en", model: "fable5" })), { preset: "pgp00001", song: "", n: 4, lang: "pt", model: "fable5" });
  /* before the Mac says girlpower: it can't be made yet, and says why */
  const soon = P.makeModel(OV(["dialogue"]), { preset: "pgp00001" });
  assert.match(soon.blocked, /coming soon/);
});

test("page: Set up's Girl Power (BR) form asks only the name; its body passes the server's checks", () => {
  const P = page();
  const ov = OV(), su = { families: B.FAMILIES, presets: [], pages: [], posters: ["Luke"], defaultThreshold: 5 };
  const sf = { family: "lines", name: "Girl Power 2" };
  const m = P.styleModel(ov, su, sf);
  assert.equal(m.missing, "");
  assert.equal(m.es.key, "girlpower");
  assert.equal(sf.style, undefined, "the model doesn't write to the form");
  P.state().sf = sf;
  const html = P.setupHtml(su, ov);
  assert.doesNotMatch(html, /name="sfmood"/);
  assert.doesNotMatch(html, /name="sfgenre"/);
  const body = clone(P.styleBody(ov, su, sf));
  assert.deepEqual(B.cleanFields(body.family, body.fields), { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] });
});

test("page: a Girl Power review card shows the line and the post caption", () => {
  const P = page();
  const it = { id: "girlpower__gp-line__0a1b2c3d", line: "Girl Power (BR) · Portuguese line", presetName: "Girl Power 1",
    recipe: { style: "gp-line", hook: { id: "gp", text: "Uma linha inventada." }, post: "Legenda inventada #teste" } };
  const html = P.reviewCard(it);
  assert.match(html, /<p class="edhook">“Uma linha inventada\.”<\/p>/);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended, the caption's class is edcaption (edpost dimmed Ready to post's cards) */
  assert.match(html, /<p class="edcaption"><span>Post caption:<\/span> Legenda inventada #teste<\/p>/);
});
