/* HQ Make: the Retro film look and Luke's Love You rule (7 Dec 2026).
   1. Retro film (renderer style movie-retro, made by the Mac mini): a third Look under Edit style "Dialogue scene", the
      scene in a rounded vintage-TV window, grain and scratches, italic words appearing one by one. 31 s, film footage,
      takes tone and footage like Full screen. Offered only once the Mac's poll lists "retro" in its styles; the server
      refuses it before that. Subtitle card, Full screen and Both behave exactly as before.
   2. Luke rejected 10 of 12 Love You dialogue edits ("use touch me for romantics"): a Dialogue scene takes Love You with
      Sexy only. Love You + Sensual or Heartbreak for a Dialogue scene isn't offered on Make and validateJob refuses it
      with "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)." Other edit styles are unchanged.
   Every name, id and key here is made up; the store is the in-memory desk, Drive a fake. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const SONGS = ["loveyou", "touchme", "medaseubody"];
const RETRO_OK = { workerStyles: ["dialogue", "retro"] };
const RULE = /^Dialogue scenes use Touch Me for Sensual and Heartbreak \(Luke's rule\)\.$/;
const DIA = { song: "touchme", mood: "heartbreak", genre: "romance", editStyle: "dialogue", n: 4 };
const v = (b, o) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));
const clone = (x) => JSON.parse(JSON.stringify(x));

/* ---------- 1. Retro film, the server ---------- */
test("Retro film is a style (label, hint, needs the Mac's word), a 31 s scene with film footage, and one of the Dialogue scene's looks", () => {
  const st = E.STYLES.find((s) => s.key === "movie-retro");
  assert.equal(st.label, "Retro film");
  assert.equal(st.needsWorker, "retro");
  assert.equal(E.RETRO, "movie-retro");
  assert.ok(E.SCENE_STYLES.includes("movie-retro"));
  assert.deepEqual(E.EDIT_STYLES.find((x) => x.key === "dialogue").styles, ["movie-dialogue", "movie-glow", "movie-retro"]);
  assert.equal(E.estimateMinutes(10, 15, ["movie-retro"]), E.estimateMinutes(10, 15, ["movie-glow"]), "costs what a Full screen edit costs");
  assert.equal(E.styleLabel("movie-retro"), "Retro film");
});

test("validateJob: a Dialogue scene with the Retro film look is a 31 s job with the mood as tone and the genre's footage, once the Mac says retro", () => {
  const b = { ...DIA, styles: ["movie-retro"] };
  assert.deepEqual(v(b, RETRO_OK), { song: "touchme", styles: ["movie-retro"], n: 4, lang: "en", seconds: 31, tone: "heartbreak", footage: "romance", couple: true, model: "opus5", mood: "heartbreak", genre: "romance", editStyle: "dialogue" });
  assert.equal(v({ ...b, genre: "drama" }, RETRO_OK).footage, "all");
  assert.equal(v({ ...b, couple: false }, RETRO_OK).couple, false);
  /* until the Mac's poll lists "retro" */
  no(b, /^Retro film isn't ready on the Mac mini yet\.$/);
  no(b, /^Retro film isn't ready on the Mac mini yet\.$/, { workerStyles: ["dialogue", "lyric"] });
  /* the other looks never wait for it */
  assert.deepEqual(v({ ...DIA, styles: ["movie-dialogue"] }).styles, ["movie-dialogue"]);
  assert.deepEqual(v({ ...DIA, styles: ["movie-glow"] }).styles, ["movie-glow"]);
  assert.deepEqual(v({ ...DIA, styles: ["movie-dialogue", "movie-glow"] }).styles, ["movie-dialogue", "movie-glow"]);
  /* not part of another edit style; an old page can't ask for it */
  no({ ...DIA, editStyle: "lyric", styles: ["movie-retro"] }, /isn't part of Song only/, { workerStyles: ["lyric", "retro"] });
  no({ song: "touchme", styles: ["movie-retro"], tone: "heartbreak", n: 2 }, /^Retro film needs the new Make page: reload HQ\.$/);
});

test("Retro film on the cards: the job line, the recipe line (film · mood · Retro film), the recipe kept", () => {
  assert.equal(E.jobLine({ ...v({ ...DIA, styles: ["movie-retro"] }, RETRO_OK), for: "mac" }), "Heartbreak · Romance · Retro film · Couple only · Opus 5");
  const r = E.cleanRecipe({ style: "movie-retro", film: "the-notebook-2004-1", tone: "heartbreak", scene: "the-notebook-2004-1/s003" });
  assert.equal(E.recipeLine(r), "The Notebook (2004) · Heartbreak · Retro film");
  assert.equal(E.recipeLine({ style: "movie-glow", film: "the-notebook-2004-1", tone: "heartbreak" }), "The Notebook (2004) · Heartbreak · Full screen", "unchanged");
  assert.equal(E.recipeLine({ style: "movie-dialogue", film: "the-notebook-2004-1", tone: "heartbreak" }), "The Notebook (2004) · Heartbreak", "unchanged");
});

test("a style (bank) may use the Retro film look; its line says so", () => {
  const f = B.cleanFields("movie", { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-retro"], couple: true });
  assert.deepEqual(f.styles, ["movie-retro"]);
  assert.equal(B.presetLine({ fields: f }), "Dialogue scene · Heartbreak · Romance · Retro film · Couple only");
});

/* ---------- 1. Retro film, the page ---------- */
function page() {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const mem = {};
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx);
  vm.runInContext(js, ctx);
  return win.HQEdits;
}
const OV = (styles = ["dialogue"]) => ({ mode: "mac", drive: { ok: true }, songs: [{ slug: "loveyou", title: "Love You" }, { slug: "medaseubody", title: "Me Dá Seu Body" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  worker: { online: true, styles, library: {} }, jobs: [] });
const FREE = { mood: "heartbreak", song: "touchme", genre: "romance", style: "dialogue" };

test("page: the Look offers Retro film only once the Mac's poll says retro; it sends styles [movie-retro]; the other looks are as before", () => {
  const P = page();
  const off = P.makeHtml(OV(), { ...FREE, look: "retro" });
  assert.match(off, /name="look" value="dialogue"/); assert.match(off, /name="look" value="glow"/); assert.match(off, /name="look" value="both"/);
  assert.doesNotMatch(off, /value="retro"/, "not offered before the Mac says retro");
  assert.equal(P.makeModel(OV(), { ...FREE, look: "retro" }).look, "dialogue", "a retro pick the Mac can't make falls back to the subtitle card");
  const ov = OV(["dialogue", "retro"]);
  const on = P.makeHtml(ov, { ...FREE, look: "retro" });
  assert.match(on, /<label class="on"><input class="vh" type="radio" name="look" value="retro" checked><span>Retro film<\/span><\/label>/);
  assert.match(on, /the scene in a rounded vintage-TV window, grain and scratches, italic words appearing one by one\./);
  const m = P.makeModel(ov, { ...FREE, look: "retro" });
  assert.equal(m.look, "retro"); assert.equal(m.missing, "");
  assert.equal(m.summary, "10 · Touch Me · Heartbreak · Romance · Retro film");
  const body = clone(P.makeBody(ov, { ...FREE, look: "retro", n: 3 }));
  assert.deepEqual(body.styles, ["movie-retro"]); assert.equal(body.look, "retro");
  assert.doesNotThrow(() => E.validateJob(body, SONGS, RETRO_OK), "the server takes what the page sends");
  /* the looks that were there behave exactly as before */
  assert.deepEqual(clone(P.makeBody(ov, { ...FREE, look: "dialogue" }).styles), ["movie-dialogue"]);
  assert.deepEqual(clone(P.makeBody(ov, { ...FREE, look: "glow" }).styles), ["movie-glow"]);
  assert.deepEqual(clone(P.makeBody(ov, { ...FREE, look: "both" }).styles), ["movie-dialogue", "movie-glow"]);
  assert.deepEqual(clone(P.makeBody(ov, { ...FREE }).styles), ["movie-dialogue"]);
});

test("page: a style with the Retro film look shows it locked, and is blocked until the Mac says retro", () => {
  const P = page();
  const preset = { id: "pretro001", family: "movie", name: "Retro test", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-retro"], couple: true }, threshold: 5, retired: false, ready: 0, low: false, line: "" };
  const withP = (styles) => ({ ...OV(styles), presets: [preset] });
  const blocked = P.makeModel(withP(["dialogue"]), { preset: "pretro001" });
  assert.equal(blocked.look, "retro");
  assert.equal(blocked.blocked, "Retro film is coming soon: the Mac mini can't make it yet.");
  assert.equal(blocked.missing, "Can't make this style yet");
  const ok = P.makeModel(withP(["dialogue", "retro"]), { preset: "pretro001" });
  assert.equal(ok.blocked, ""); assert.equal(ok.song, "touchme"); assert.equal(ok.missing, "");
  assert.match(P.makeHtml(withP(["dialogue", "retro"]), { preset: "pretro001" }), /<span class="edst">Options<\/span><b>Retro film · Couple only<\/b>/);
  /* a Full screen style isn't touched by the Mac's word */
  assert.equal(P.makeModel(withP(["dialogue"]), { preset: "pretro001" }).look, "retro");
  const glow = { ...preset, id: "pglow0001", fields: { ...preset.fields, styles: ["movie-glow"] } };
  assert.equal(P.makeModel({ ...OV(["dialogue"]), presets: [glow] }, { preset: "pglow0001" }).blocked, "");
});

test("page: the style form offers Retro film once the Mac says retro and saves it as styles [movie-retro]; an existing retro style keeps it", () => {
  const P = page();
  const su = { families: B.FAMILIES, presets: [], defaultThreshold: 5 };
  const sf = { family: "movie", name: "Retro one", mood: "heartbreak", genre: "romance", style: "dialogue", look: "retro" };
  assert.equal(P.styleModel(OV(["dialogue", "retro"]), su, sf).look, "retro");
  const body = clone(P.styleBody(OV(["dialogue", "retro"]), su, sf));
  assert.deepEqual(body.fields.styles, ["movie-retro"]);
  assert.doesNotThrow(() => B.cleanFields(body.family, body.fields));
  /* a style already saved with it keeps it while the Mac is away (it is read back from the style) */
  const back = P.styleFromPreset({ id: "pretro001", family: "movie", name: "Retro test", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-retro"], couple: true }, threshold: 5 });
  assert.equal(back.look, "retro");
  assert.equal(P.styleModel(OV(["dialogue"]), su, back).look, "retro");
  assert.equal(P.styleFromPreset({ id: "p2", family: "movie", name: "x", fields: { styles: ["movie-dialogue", "movie-glow"] } }).look, "both", "unchanged");
});

test("page: a job of Retro film edits only counts as scenes (no length asked); the sample Mac mini says retro", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /function onlyScenes\(j\) \{[^\n]*x === "movie-retro"/);
  assert.ok(Sample.sampleOverview(NOW).worker.styles.includes("retro"));
});

/* ---------- 2. Luke's rule: a Dialogue scene takes Love You with Sexy only ---------- */
test("the table: Dialogue scene narrows Love You to Sexy; every other edit style keeps the song's own moods", () => {
  assert.deepEqual(M.songMoodsFor("loveyou", "dialogue"), ["sexy"]);
  assert.deepEqual(M.songMoodsFor("touchme", "dialogue"), ["heartbreak", "sensual"]);
  assert.deepEqual(M.songMoodsFor("loveyou", "lyric"), ["sensual", "sexy"]);
  assert.deepEqual(M.songMoodsFor("loveyou", "badgirl"), ["sensual", "sexy"]);
  assert.deepEqual(M.songMoodsFor("loveyou", ""), ["sensual", "sexy"]);
  assert.equal(M.styleSongRefusal("loveyou", "dialogue", "sensual"), "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule).");
  assert.equal(M.styleSongRefusal("loveyou", "dialogue", "sexy"), "");
  assert.equal(M.styleSongRefusal("touchme", "dialogue", "sensual"), "");
  assert.equal(M.styleSongRefusal("loveyou", "flow", "sensual"), "");
  /* Make reads it from the overview's edit styles */
  const dia = E.EDIT_STYLES.find((x) => x.key === "dialogue");
  assert.deepEqual(dia.songMoods, { loveyou: ["sexy"] });
  assert.equal(dia.songRule, "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)");
});

test("validateJob: Love You + Sensual or Heartbreak for a Dialogue scene is refused with Luke's rule, in every look; Love You + Sexy and Touch Me are fine", () => {
  const LY = { song: "loveyou", genre: "romance", editStyle: "dialogue", n: 3 };
  for (const styles of [["movie-dialogue"], ["movie-glow"], ["movie-dialogue", "movie-glow"], ["movie-retro"]]) {
    no({ ...LY, mood: "sensual", styles }, RULE, RETRO_OK);
    no({ ...LY, mood: "heartbreak", styles }, RULE, RETRO_OK);
    assert.equal(v({ ...LY, mood: "sexy", styles }, RETRO_OK).mood, "sexy");
  }
  assert.equal(v({ ...LY, song: "touchme", mood: "sensual" }).mood, "sensual");
  assert.equal(v({ ...LY, song: "touchme", mood: "heartbreak" }).mood, "heartbreak");
  /* other edit styles are unchanged */
  assert.equal(v({ ...LY, mood: "sensual", editStyle: "lyric", styles: ["movie-lyric"] }, { workerStyles: ["lyric"] }).mood, "sensual", "Song only still takes Love You + Sensual");
  assert.equal(v({ ...LY, mood: "sensual", editStyle: "flow", styles: ["movie-flow"] }, { workerStyles: ["flow"] }).mood, "sensual", "Flow edit still takes Love You + Sensual");
  assert.equal(v({ ...LY, mood: "sexy", genre: "femalepower", editStyle: "badgirl" }, { workerStyles: ["badgirl"] }).mood, "sexy");
  no({ ...LY, mood: "heartbreak", editStyle: "lyric", styles: ["movie-lyric"] }, /^Love you is sensual or sexy only, not heartbreak\.$/, { workerStyles: ["lyric"] });
});

test("a Love You dialogue job carries songMoods [sexy] (the Mac takes turns only within it); other jobs carry the song's own", () => {
  assert.deepEqual(E.jobSongMoods({ song: "loveyou", editStyle: "dialogue" }), ["sexy"]);
  assert.deepEqual(E.jobSongMoods({ song: "loveyou", editStyle: "lyric" }), ["sensual", "sexy"]);
  assert.deepEqual(E.jobSongMoods({ song: "loveyou", styles: ["movie-glow"] }), ["sexy"], "an old page's job of dialogue looks");
  assert.deepEqual(E.jobSongMoods({ song: "loveyou", styles: ["movie-card"] }), ["sensual", "sexy"]);
  assert.deepEqual(E.jobSongMoods({ song: "touchme", editStyle: "dialogue" }), ["heartbreak", "sensual"]);
});

test("page: a Sensual Dialogue scene style greys Love You out with Luke's rule and picks Touch Me; Song only still offers Love You", () => {
  const P = page();
  const sens = { id: "psens0001", family: "movie", name: "Sensual dialogue", fields: { mood: "sensual", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false, ready: 0, low: false, line: "" };
  const lyr = { id: "plyr00001", family: "movie", name: "Sensual song only", fields: { mood: "sensual", genre: "romance", editStyle: "lyric", styles: ["movie-lyric"], caption: "lyrics", couple: true }, threshold: 5, retired: false, ready: 0, low: false, line: "" };
  const sexy = { ...sens, id: "psexy0001", name: "Sexy dialogue", fields: { ...sens.fields, mood: "sexy" } };
  const ov = { ...OV(["dialogue", "lyric"]), presets: [sens, lyr, sexy] };
  const m = P.makeModel(ov, { preset: "psens0001", song: "loveyou" });
  assert.equal(m.song, "touchme");
  const ly = m.songs.find((s) => s.slug === "loveyou");
  assert.equal(ly.ok, false); assert.equal(ly.why, "Love You · Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)");
  const html = P.makeHtml(ov, { preset: "psens0001", open: "song" });
  assert.match(html, /aria-disabled="true" data-mkwhy="loveyou"><b>Love You<\/b><span class="edwhy">Love You · Dialogue scenes use Touch Me for Sensual and Heartbreak \(Luke&#39;s rule\)<\/span>/);
  assert.doesNotMatch(html, /name="song" value="loveyou"/);
  /* Song only and a Sexy dialogue style: unchanged */
  const l = P.makeModel(ov, { preset: "plyr00001" });
  assert.equal(l.songs.find((s) => s.slug === "loveyou").ok, true); assert.equal(l.song, "");
  const x = P.makeModel(ov, { preset: "psexy0001" });
  assert.equal(x.song, "loveyou");
  /* switching to the sensual dialogue style from Love You says so in amber */
  const mk = { preset: "psexy0001", song: "loveyou" };
  P.pick(ov, mk, "preset", "psens0001");
  assert.equal(mk.song, "touchme"); assert.equal(mk.warn, "Love You doesn't fit Sensual dialogue, so Touch Me is picked");
});

test("page (free Make): with Love You + Sensual, Dialogue scene is grey with Luke's rule; picking Love You after it clears the style in amber", () => {
  const P = page();
  const ov = OV(["dialogue", "lyric"]);
  const m = P.makeModel(ov, { mood: "sensual", song: "loveyou", genre: "romance" });
  const dia = m.styles.find((s) => s.key === "dialogue");
  assert.equal(dia.ok, false); assert.equal(dia.why, "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)");
  assert.equal(m.styles.find((s) => s.key === "lyric").ok, true);
  assert.equal(P.makeModel(ov, { mood: "sexy", song: "loveyou", genre: "romance" }).styles.find((s) => s.key === "dialogue").ok, true);
  assert.equal(P.makeModel(ov, { mood: "sensual", song: "touchme", genre: "romance" }).styles.find((s) => s.key === "dialogue").ok, true);
  const mk = { mood: "sensual", song: "touchme", genre: "romance", style: "dialogue" };
  P.pick(ov, mk, "song", "loveyou");
  assert.equal(mk.style, "");
  assert.equal(mk.warn, "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule), pick a style");
});

/* ---------- the route: Make with a style, before and after the Mac's poll says retro ---------- */
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
function fakeDrive() {
  const folders = SONGS.map((s, i) => ({ id: "FOLDERSONG000" + i, name: s }));
  return {
    async path(root, p) { return p === "0 Songs" ? "SONGSFOLDER001" : p === "1 Review" ? "REVIEWFOLDER01" : null; },
    async list() { return []; },
    async folders(id) { return id === "SONGSFOLDER001" ? folders : []; },
    async named(ids, name) { return name === "timings.json" ? folders.filter((f) => ids.includes(f.id)).map((f, i) => ({ id: "timings" + i, parents: [f.id] })) : []; },
    async move() {}, async readJSON() { return {}; }, async stream() { return new Response(""); },
  };
}
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: '{"client_email":"x@example.com","private_key":"made-up"}', EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, cookie = true, headers = {}, store } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW));
  if (cookie && method === "POST") h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, drive: fakeDrive(), now: () => NOW, fetch: () => { throw new Error("no network"); }, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
async function styled(store, id, fields) {
  const list = (await store.get("banks/presets.json", { type: "json" })) || [];
  list.push({ id, family: "movie", name: "Test style " + id, fields: { couple: true, ...fields }, threshold: 5, retired: false });
  await store.setJSON("banks/presets.json", list);
  return id;
}

test("route: a Retro film style is refused until the Mac's poll lists retro, then made (31 s, songMoods of the song); Love You + Sensual dialogue is 400 with Luke's rule", async () => {
  const store = memoryDesk();
  const poll = (styles) => call("/api/edits/poll", { method: "POST", cookie: false, headers: { authorization: "Bearer " + WORKER }, store, body: { worker: "mac-mini", v: 2, free: false, styles } });
  const make = (body) => call("/api/edits/jobs", { method: "POST", store, body: { n: 2, ...body } });
  const retro = await styled(store, "pretro001", { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-retro"] });
  assert.equal((await poll(["dialogue", "lyric"])).s, 200);
  const early = await make({ preset: retro, song: "touchme" });
  assert.equal(early.s, 400); assert.deepEqual(early.j, { error: "Retro film isn't ready on the Mac mini yet." });
  assert.equal((await poll(["dialogue", "lyric", "retro"])).s, 200);
  const ok = await make({ preset: retro, song: "touchme" });
  assert.equal(ok.s, 200, ok.text);
  const j = await store.get("jobs/" + ok.j.job.id + ".json", { type: "json" });
  assert.deepEqual(j.styles, ["movie-retro"]); assert.equal(j.seconds, 31); assert.equal(j.footage, "romance"); assert.equal(j.tone, "heartbreak");
  assert.deepEqual(j.songMoods, ["heartbreak", "sensual"]);
  const sens = await styled(store, "psens0001", { mood: "sensual", genre: "romance", editStyle: "dialogue", styles: ["movie-glow"] });
  const bad = await make({ preset: sens, song: "loveyou" });
  assert.equal(bad.s, 400); assert.deepEqual(bad.j, { error: "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)." });
  const sexy = await make({ preset: await styled(store, "psexy0001", { mood: "sexy", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"] }), song: "loveyou" });
  assert.equal(sexy.s, 200, sexy.text);
  assert.deepEqual((await store.get("jobs/" + sexy.j.job.id + ".json", { type: "json" })).songMoods, ["sexy"]);
});

// 7 Dec 2026: flow edits record their Smooth Echo transition (trans, trans_at) so approvals can be learned per transition
test("a flow recipe keeps trans and trans_at", async () => {
  const { cleanRecipe } = await import("../netlify/lib/edits.mjs");
  const r = cleanRecipe({ id: "touchme__movie-flow__0a1b2c3d", song: "touchme", style: "movie-flow", look: "centre", trans: "echo", trans_at: [-9, 27, "x"] });
  assert.equal(r.trans, "echo");
  assert.deepEqual(r.trans_at, [-9, 27]);
  assert.equal(cleanRecipe({ id: "a", song: "b", style: "movie-flow" }).trans_at, undefined);
});
