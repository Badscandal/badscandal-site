/* Girl Power (BR) (6 Dec 2026, Luke's HQ section brief). One locked 6 s clip of her, a fresh Brazilian Portuguese line
   burned in above her; no song (silent, the sound is picked at posting), no mood, no film; Portuguese only; every post
   comes to Review, nothing posts on its own. What it pins:
   - the server: editStyle girlpower makes a job with no song and no mood, lang pt, style gp-line, 6 s, only once the
     Mac says girlpower; English is refused; the genre is its own;
   - a style (Set up) in the Female power (Brazil) family has no mood: only its edit style; its line says Português;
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
const GP_OK = { codex:true, forDirect:true, workerStyles: ["dialogue", "lyric", "flow", "girlpower"] };
const GPB = { editStyle: "girlpower", genre: "girlpowerbr", n: 3 };
const v = (b, o) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));
const clone = (x) => JSON.parse(JSON.stringify(x));

test("server: a Girl Power job has no song and no mood, is Portuguese, gp-line, 6 s, and waits for the Mac's word", () => {
  assert.deepEqual(v(GPB, GP_OK), { song: "", styles: ["gp-line"], n: 3, lang: "pt", seconds: 6, tone: "", footage: "all", model: "opus5", mood: "", genre: "girlpowerbr", editStyle: "girlpower" });
  assert.equal(v({ editStyle: "girlpower", n: 1 }, GP_OK).genre, "girlpowerbr", "the genre is its own when left out");
  assert.equal(v({ ...GPB, lang: "pt", song: "touchme", mood: "sexy" }, GP_OK).song, "", "a sent song or mood is ignored");
  no({ ...GPB, lang: "en" }, /^Female power \(Brazil\) is Português only\.$/, GP_OK);
  no({ ...GPB, genre: "romance" }, /^Female power \(Brazil\) doesn't apply to Romance\.$/, GP_OK);
  no(GPB, /^Female power \(Brazil\) isn't ready on the Mac mini yet\.$/);
  no({ ...GPB, n: 0 }, /^How many/, GP_OK);
  no({ ...GPB, model: "gpt" }, /^Made by/, GP_OK);
  const j = v(GPB, GP_OK);
  assert.equal(E.jobLine({ ...j, for: "mac" }), "Female power (Brazil) · Português · Opus 5");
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

test("Set up: a Female power (Brazil) style has no mood; its line says Português; Make's body passes the server", async () => {
  /* 7 Dec 2026 (Make rework): intended change, the family is named as Make's card names the group */
  assert.deepEqual(B.FAMILIES.find((f) => f.key === "lines"), { key: "lines", label: "Female power (Brazil)", editStyles: ["girlpower"] });
  assert.deepEqual(B.cleanFields("lines", { editStyle: "girlpower" }), { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] });
  assert.deepEqual(B.cleanFields("lines", { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"], couple: true }), { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] });
  assert.throws(() => B.cleanFields("lines", { mood: "sexy", editStyle: "girlpower" }), /has no mood/);
  assert.throws(() => B.cleanFields("lines", { editStyle: "girlpower", genre: "romance" }), /doesn't apply to Romance/);
  assert.throws(() => B.cleanFields("movie", { editStyle: "girlpower" }), /isn't part of Movie edits/);
  assert.throws(() => B.cleanFields("lines", { mood: "sensual", genre: "romance", editStyle: "dialogue" }), /isn't part of Female power \(Brazil\)/);
  const s = memoryDesk();
  const p = await B.savePreset(s, NOW, { family: "lines", name: "Girl Power 1", fields: { editStyle: "girlpower" } });
  assert.equal(B.presetLine(p), "Female power (Brazil) · Português");
  const body = B.presetBody({ preset: p.id, song: "", n: 2, lang: "pt", model: "fable5" }, p);
  assert.deepEqual(v(body, GP_OK), { song: "", styles: ["gp-line"], n: 2, lang: "pt", seconds: 6, tone: "", footage: "all", model: "fable5", mood: "", genre: "girlpowerbr", editStyle: "girlpower" });
});

test("recipe: the post caption is kept (up to 300 characters), the review line says Girl Power", () => {
  const post = "Quem entendeu, entendeu. " + "x".repeat(400);
  const r = E.cleanRecipe({ id: "girlpower__gp-line__0a1b2c3d", song: "girlpower", style: "gp-line", lang: "pt", hook: { id: "gp", text: "Uma linha inventada para o teste." }, post });
  assert.equal(r.post.length, 300);
  assert.equal(r.hook.text, "Uma linha inventada para o teste.");
  assert.equal(E.recipeLine(r), "Female power (Brazil) · Portuguese line");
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
const GPP = { id: "pgp00001", family: "lines", name: "Girl Power 1", fields: { mood: "", genre: "girlpowerbr", editStyle: "girlpower", styles: ["gp-line"] }, threshold: 5, ready: 0, line: "Female power (Brazil) · Português" };
const OV = (can) => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  presets: [GPP], worker: { styles: can || ["dialogue", "lyric", "flow", "girlpower"], library: {} } });

/* 7 Dec 2026 (Make rework): intended change. No styles: Make's "Girl Power (BR)" card is picked instead; it still asks no
   song and no language, says it's silent, and sends the edit style with lang pt (by the server) plus the captions. */
test("page: Make's Female power (Brazil) card asks no song and no language, says it's silent, and sends editStyle girlpower with its captions", () => {
  const P = page();
  const m = P.makeModel(OV(), { group: "lines", lang: "en", song: "touchme" });
  assert.equal(m.group, "lines");
  assert.equal(m.missing, "");
  assert.equal(m.lang, "pt");
  assert.equal(m.song, "");
  const html = P.makeHtml(OV(), { group: "lines" });
  assert.doesNotMatch(html, /data-mksec="song"/);
  assert.doesNotMatch(html, /data-mksec="vibe"|data-mksec="look"/);
  assert.doesNotMatch(html, /<select name="lang"/);
  assert.match(html, /silent \(the sound is picked when it's posted\)/);
  assert.match(html, /data-mksec="captions"/);
  assert.match(html, />Make 10</);
  const body = clone(P.makeBody(OV(), { group: "lines", n: 4, lang: "en", model: "codex" }));
  assert.deepEqual(body, { editStyle: "girlpower", genre: "girlpowerbr", n: 4, model: "codex", captions: [] });
  assert.deepEqual(v(body, GP_OK), { song: "", styles: ["gp-line"], n: 4, lang: "pt", seconds: 6, tone: "", footage: "all", model: "codex", mood: "", genre: "girlpowerbr", editStyle: "girlpower" });
  /* before the Mac says girlpower: the card is grey and says why, on the card */
  const soon = P.makeModel(OV(["dialogue"]), { group: "lines" });
  assert.equal(soon.group, "");
  assert.equal(soon.groups.find((g) => g.key === "lines").why, "The Mac mini can't make it yet");
  assert.match(P.makeHtml(OV(["dialogue"]), {}), /<button type="button" class="edstyle mkgroup off" aria-disabled="true" data-mkwhy="group:lines"><b>Female power \(Brazil\)<\/b><small class="edwhy">The Mac mini can&#39;t make it yet<\/small>/);
});

/* 7 Dec 2026 (Make rework): intended change, the style form is gone with the Styles area. An old Girl Power (BR) style
   stays stored and still reads on the server (above); "Make more" from a low line opens Make on the group itself. */
test("page: no style form; Make more opens Make on the Female power (Brazil) group", () => {
  const P = page();
  assert.equal(P.styleModel, undefined);
  assert.equal(P.setupHtml, undefined);
  P.state().overview = OV();
  P.makeMore("lines");
  assert.equal(P.state().mk.group, "lines");
  P.makeMore("pgp00001");
  assert.equal(P.state().mk.group, "lines", "an old style id changes nothing");
});

test("page: a Girl Power review card shows the line and the post caption", () => {
  const P = page();
  const it = { id: "girlpower__gp-line__0a1b2c3d", line: "Female power (Brazil) · Portuguese line", presetName: "Girl Power 1",
    recipe: { style: "gp-line", hook: { id: "gp", text: "Uma linha inventada." }, post: "Legenda inventada #teste" } };
  const html = P.reviewCard(it);
  assert.match(html, /<p class="edhook">“Uma linha inventada\.”<\/p>/);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended, the caption's class is edcaption (edpost dimmed Ready to post's cards) */
  assert.match(html, /<p class="edcaption"><span>Post caption:<\/span> Legenda inventada #teste<\/p>/);
});
