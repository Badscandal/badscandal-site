// 19 Dec 2026. Survivors joins Touch Me for Romance and Heartbreak. Love You keeps its dialogue limits.
import {requestCut,editor,DIRECT,statusOf,reviewed} from "./direct-fixture.mjs";
/* HQ Make overhaul (3 Dec 2026). Luke: "lets make the category force the song so the edits made last night dont fit
   because love you is the song there love you and heartbreak dont work super off vibe" + "once you select the song and
   genre of edit, it then asks for edit style". Design: mac-worker/MAKE-OVERHAUL.md (+ CONTRACT.md section 14) on Luke's
   Mac, not in this repo. What it pins on the site:
   - Make = Mood -> Song -> Genre -> Edit style -> its options -> How many -> Made by, with a Make bar;
   - the server refuses a mood the song doesn't allow (also through an old page's tone), a style that doesn't apply to
     the genre, Song only with Sexy, Song only before the Mac says it can make it; every job carries songMoods;
   - the Mac's poll may say which styles it makes and how many films are left per genre (worker/beat.json);
   - status takes notes [{level red|yellow, text}] (merged, deduped, newest 8), shown on the Jobs card; an old
     "Made X of N" is shown as a red note.
   Drive is a fake, the Blob store is the in-memory desk, every name, id and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-03T20:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const SONGS = ["loveyou", "touchme", "medaseubody"];
const LYRIC_OK = { workerStyles: ["dialogue", "lyric"] };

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
/* a made-up service account key shape is enough: the fake Drive never signs anything */
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: '{"client_email":"x@example.com","private_key":"made-up"}', EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac", ...o })[k];
/* 6 Dec 2026 (HQ email logins, A1b; intended change): the login check reads the people list for the old two-part owner cookie too, so the handler gets its own admin-auth store (an empty one: email logins only is off) */
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, cookie = true, headers = {}, store, now = NOW, env } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  if (method === "POST" && path === "/api/edits/jobs") body=requestCut(body);
  if (method === "POST" && path === "/api/edits/poll") body={...editor,...body};
  if (method === "POST" && path === "/api/edits/status") body=statusOf(body);
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: fakeDrive(), now: () => now, fetch: () => { throw new Error("no network"); }, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const poll = (store, body = {}) => call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, body: { worker: "mac-mini", v: 2, free: false, ...body } });
const status = (store, body) => call("/api/edits/status", { method: "POST", cookie: false, headers: AUTH, store, body });
const make = (store, body) => call("/api/edits/jobs", { method: "POST", store, body: { n: 2, ...body } });
/* 5 Dec 2026 (style banks): every new job belongs to a style (POST jobs needs `preset`). styled() puts a made-up style
   with these Make options straight into the store and gives its id; Make then sends {preset, song, n}. */
let styleN = 0;
async function styled(store, fields) {
  const list = (await store.get("banks/presets.json", { type: "json" })) || [];
  const id = "ptest" + String(++styleN).padStart(5, "0");
  list.push({ id, family: "movie", name: "Test style " + styleN, fields: { couple: true, ...fields }, threshold: 5, retired: false });
  await store.setJSON("banks/presets.json", list);
  return id;
}
const HEARTBREAK = { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"] };
/* 7 Dec 2026 (Luke's rule, netlify/lib/moods.mjs STYLE_SONG_MOODS): intended change, a Dialogue scene takes Love You with
   Sexy only, so the plain new body is Love You + Sexy (it was + Sensual) */
const NEW = { song: "loveyou", mood: "sexy", genre: "romance", editStyle: "dialogue", look: "dialogue", styles: ["movie-dialogue"], n: 5 };
const v = (b, o) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));

/* ---------- the lists ---------- */
test("genres are Romance, Drama and Female power (no TV, no Comedy); edit styles Dialogue scene, Song only, Female power (English); captions Lyrics / One line / None", () => {
  assert.deepEqual(E.GENRES.map((g) => [g.key, g.label]), [["romance", "Romance"], ["drama", "Drama"], ["anime", "Anime Edits"], ["femalepower", "Female power (English)"]]); /* 19 Dec 2026: Female power (Brazil) is gone */
  assert.deepEqual(E.EDIT_STYLES.map((s) => [s.key, s.label, s.short]), [["dialogue", "Dialogue scene", "Dialogue scene"], ["lyric", "Song only · lyric captions", "Song only"], ["badgirl", "Female power (English) · one caption", "Female power (English)"], ["flow", "Flow edit · slow motion", "Flow edit"], ["anime", "Anime Edits", "Anime Edits"], ["journal", "Female power (English) · her photos & videos", "Her photos & videos"]]); /* 11 Dec 2026: + Her photos & videos (edit style journal, part of Female power (English)) */
  const [dia, lyr] = E.EDIT_STYLES;
  assert.deepEqual(dia.genres, ["romance", "drama"]); assert.deepEqual(lyr.genres, ["romance", "drama"]);
  assert.deepEqual(dia.styles, ["movie-dialogue", "movie-glow", "movie-retro"]); /* 7 Dec 2026: intended, + Retro film */ assert.deepEqual(lyr.styles, ["movie-lyric"]);
  assert.deepEqual(dia.options, ["look", "couple"]); assert.deepEqual(lyr.options, ["caption", "couple"]);
  assert.deepEqual(dia.moods, ["sensual", "sexy", "heartbreak"]);
  assert.deepEqual(lyr.moods, ["heartbreak", "sensual"], "Sexy + Song only is not offered (whoisjax is sad and longing)");
  assert.equal(lyr.needsWorker, "lyric"); assert.equal(dia.needsWorker, undefined);
  assert.deepEqual(E.CAPTIONS.map((c) => c.key), ["lyrics", "line", "none", "mix"]);
  assert.deepEqual(E.STYLES.find((s) => s.key === "movie-lyric").label, "Song only");
  assert.ok(E.SCENE_STYLES.includes("movie-lyric"), "31 s, film footage");
  /* the old lists stay for old pages and old jobs */
  assert.deepEqual(E.TONES.map((t) => t.key), ["", "heartbreak", "sensual"]);
  assert.ok(E.STYLE_TYPES.find((t) => t.key === "romantic"));
});

/* ---------- the new body ---------- */
test("new body: Love You + Sexy + Romance + Dialogue scene is a job with mood, genre, editStyle; tone = mood, footage from the genre", () => {
  assert.deepEqual(v(NEW), { song: "loveyou", styles: ["movie-dialogue"], n: 5, lang: "en", seconds: 31, tone: "sexy", footage: "romance", couple: true, model: "opus5", mood: "sexy", genre: "romance", editStyle: "dialogue" });
  assert.equal(v({ ...NEW, song: "touchme", mood: "sensual" }).tone, "sensual");
  assert.equal(v({ ...NEW, genre: "drama" }).footage, "all", "drama -> all (the worker deals by genre)");
  assert.deepEqual(v({ ...NEW, styles: ["movie-dialogue", "movie-glow"] }).styles, ["movie-dialogue", "movie-glow"]);
  assert.deepEqual(v({ ...NEW, styles: undefined }).styles, ["movie-dialogue"], "no styles = the style's first");
  assert.equal(v({ ...NEW, couple: false }).couple, false);
  assert.equal("caption" in v(NEW), false, "a caption only for Song only");
  /* tone and footage sent by the page are ignored: the mood and the genre say it */
  assert.equal(v({ ...NEW, tone: "heartbreak", footage: "tv" }).tone, "sexy");
});

test("Love You + Heartbreak is refused with a plain sentence built from the table (the title from songs.json); Touch Me + Sexy too", () => {
  /* 7 Dec 2026: intended, a Dialogue scene says Luke's rule first (Love You is Sexy only there) */
  no({ ...NEW, mood: "heartbreak" }, /^Choose Touch Me or Survivors for a romantic or heartbreak scene\.$/);
  no({ ...NEW, song: "touchme", mood: "sexy" }, /^Touch Me is heartbreak or sensual only, not sexy\.$/);
  assert.equal(v({ ...NEW, song: "touchme", mood: "heartbreak" }).mood, "heartbreak");
  no({ ...NEW, mood: "happy" }, /^Mood: Sensual, Sexy or Heartbreak\.$/);
  no({ ...NEW, mood: undefined }, /^Mood: Sensual, Sexy or Heartbreak\.$/, "the new page always says a mood");
  no({ ...NEW, genre: "comedy" }, /^Genre: Romance, Drama, Anime Edits or Female power \(English\)\.$/);
  no({ ...NEW, genre: "tv" }, /^Genre: Romance, Drama, Anime Edits or Female power \(English\)\.$/);
  no({ ...NEW, editStyle: "club" }, /^Edit style: Dialogue scene, Song only, Female power \(English\), Flow edit, Anime Edits or Her photos & videos\.$/);
  no({ ...NEW, editStyle: "girlpower" }, /^Edit style: Dialogue scene, Song only, Female power \(English\), Flow edit, Anime Edits or Her photos & videos\.$/); /* 19 Dec 2026: gone */
  no({ ...NEW, genre: "girlpowerbr" }, /^Genre: Romance, Drama, Anime Edits or Female power \(English\)\.$/); /* 11 Dec 2026: + Her photos & videos (edit style journal, part of Female power (English)) */
  no({ ...NEW, styles: ["vibe-wall"] }, /isn't part of Dialogue scene/);
  no({ ...NEW, styles: ["movie-lyric"] }, /isn't part of Dialogue scene/);
});

test("a song with no moods set can't be made, by either body", () => {
  no({ ...NEW, song: "medaseubody" }, /^Me Dá Seu Body has no moods set yet\.$/);
  no({ song: "medaseubody", styles: ["movie-dialogue"], n: 2 }, /has no moods set yet/);
  /* no timings still comes first */
  no({ ...NEW, song: "nightdrive" }, /no timings yet/);
});

test("Song only: lyric captions (default Lyrics), Couple only, Romance or Drama; never Sexy; only once the Mac says it can make it", () => {
  const L = { ...NEW, song: "touchme", mood: "heartbreak", editStyle: "lyric", styles: ["movie-lyric"], look: null };
  assert.deepEqual(v(L, LYRIC_OK), { song: "touchme", styles: ["movie-lyric"], n: 5, lang: "en", seconds: 31, tone: "heartbreak", footage: "romance", couple: true, model: "opus5", mood: "heartbreak", genre: "romance", editStyle: "lyric", caption: "lyrics" });
  assert.deepEqual(v({ ...L, styles: undefined }, LYRIC_OK).styles, ["movie-lyric"]);
  assert.equal(v({ ...L, caption: "line" }, LYRIC_OK).caption, "line");
  assert.equal(v({ ...L, caption: "none" }, LYRIC_OK).caption, "none");
  assert.equal(v({ ...L, caption: "" }, LYRIC_OK).caption, "lyrics");
  assert.equal(v({ ...L, caption:"mix" },LYRIC_OK).caption,"mix");
  no({ ...L, caption: "karaoke" }, /^Captions: Lyrics, One line, None or Mix\.$/, LYRIC_OK);
  assert.equal(v({ ...L, song: "loveyou", mood: "sensual" }, LYRIC_OK).mood, "sensual", "Love You can use Song only with Sensual");
  no({ ...L, song: "loveyou", mood: "sexy" }, /^Song only isn't made for a sexy mood\.$/, LYRIC_OK);
  no({ ...L, styles: ["movie-dialogue"] }, /isn't part of Song only/, LYRIC_OK);
  /* until the Mac's poll lists "lyric" */
  no(L, /^Song only isn't ready on the Mac mini yet\.$/);
  no(L, /^Song only isn't ready on the Mac mini yet\.$/, { workerStyles: ["dialogue"] });
  no(L, /^Song only isn't ready on the Mac mini yet\.$/, { workerStyles: "lyric" });
});

test("a style that doesn't apply to the genre is refused (a test-only third genre)", () => {
  E.GENRES.push({ key: "thriller", label: "Thriller" });
  try {
    no({ ...NEW, genre: "thriller" }, /^Dialogue scene doesn't apply to Thriller\.$/);
  } finally { E.GENRES.pop(); }
  assert.equal(E.GENRES.length, 4);
});

/* ---------- the old body (a page still cached) ---------- */
test("old body: read as before, but its tone must fit the song (Love You can't get heartbreak by any path)", () => {
  const old = { song: "touchme", styles: ["movie-dialogue"], n: 4, tone: "heartbreak", footage: "romance" };
  assert.deepEqual(v(old), { song: "touchme", styles: ["movie-dialogue"], n: 4, lang: "en", seconds: 31, tone: "heartbreak", footage: "romance", couple: true, model: "opus5" });
  no({ ...old, song: "loveyou" }, /^Love you is sensual or sexy only, not heartbreak\.$/);
  no({ ...old, song: "loveyou", type: "romantic" }, /^Love you is sensual or sexy only, not heartbreak\.$/);
  /* 7 Dec 2026: intended, an old page's dialogue scenes follow Luke's rule too (Love You is Sexy only there) */
  no({ ...old, song: "loveyou", tone: "sensual" }, /^Choose Touch Me or Survivors for a romantic or heartbreak scene\.$/);
  assert.equal(v({ ...old, song: "loveyou", tone: "sensual", styles: ["movie-glow", "movie-card"] }).tone, "sensual", "not only dialogue scenes: the song's own moods");
  /* Mix stays Mix: the job carries songMoods (createJob), so the Mac alternates only within them */
  assert.equal(v({ ...old, song: "loveyou", tone: "" }).tone, "");
});

test("every job carries the song's moods and an empty notes list (old bodies too); the Mix job on Love You stores tone '' + songMoods", async () => {
  const store = memoryDesk();
  /* 5 Dec 2026 (style banks): the old body can't come through the route any more (no style: 400), so its job is made
     the way the route made it: E.validateJob (unchanged), then E.createJob */
  /* 7 Dec 2026 (Make rework): intended change, the old body comes through the route again (no style needed): 200 */
  const viaRoute = await make(store, { song:"loveyou",editStyle:"dialogue",genre:"romance",mood:"sexy",styles:["movie-dialogue"] });
  assert.equal(viaRoute.s, 200, viaRoute.text);
  assert.deepEqual((await store.get("jobs/" + viaRoute.j.job.id + ".json", { type: "json" })).songMoods, ["sexy"]);
  const mix = { j: { job: await E.createJob(store, E.validateJob({ song: "loveyou", styles: ["movie-dialogue"], tone: "", n: 2 }, SONGS).job, NOW, null, { mac: true }) } };
  const saved = await store.get("jobs/" + mix.j.job.id + ".json", { type: "json" });
  assert.equal(saved.tone, "");
  assert.deepEqual(saved.songMoods, ["sexy"], "7 Dec 2026: intended, a dialogue scene's Love You is Sexy only (Luke's rule)");
  assert.deepEqual(saved.notes, []);
  /* 7 Dec 2026: intended, Sexy (a Sensual Dialogue scene can't take Love You any more: Luke's rule) */
  const fresh = await make(store, { preset: await styled(store, { mood: "sexy", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"] }), song: "loveyou", n: 5 });
  assert.equal(fresh.s, 200, fresh.text);
  const j = await store.get("jobs/" + fresh.j.job.id + ".json", { type: "json" });
  assert.equal(j.mood, "sexy"); assert.equal(j.genre, "romance"); assert.equal(j.editStyle, "dialogue");
  assert.deepEqual(j.songMoods, ["sexy"]);
  assert.equal(fresh.j.job.line, "Sexy · Romance · Dialogue scene · Couple only · Codex");
});

test("Make: Love You + Heartbreak is 400 and nothing is saved, by the new body and the old; Song only waits for the Mac's poll", async () => {
  const store = memoryDesk();
  /* 5 Dec 2026 (style banks): the new body comes through a style; the old body is checked on E.validateJob (the route
     refuses it for having no style); "nothing is saved" = no job (the made-up styles are the test's own) */
  const a = await make(store, { preset: await styled(store, HEARTBREAK), song: "loveyou" });
  /* 7 Dec 2026: intended, a Dialogue scene style says Luke's rule */
  assert.equal(a.s, 400); assert.deepEqual(a.j, { error: "Choose Touch Me or Survivors for a romantic or heartbreak scene." });
  assert.throws(() => E.validateJob({ song: "loveyou", styles: ["movie-dialogue"], tone: "heartbreak", n: 2 }, SONGS), /^EditsError: Love you is sensual or sexy only, not heartbreak\.$/);
  /* 7 Dec 2026 (Make rework): intended change, the old body is checked by the route itself now (no style needed) */
  const b = await make(store, { song: "loveyou", styles: ["movie-dialogue"], tone: "heartbreak" });
  assert.equal(b.s,400); assert.match(b.j.error,/Choose Movie/);
  /* and the new Make's body (a vibe): Heartbreak on Love You is refused with the same rule */
  const c = await make(store, { vibe: "heartbreak", editStyle: "dialogue", styles: ["movie-dialogue"], song: "loveyou" });
  assert.equal(c.s, 400); assert.deepEqual(c.j, { error: "Choose Touch Me or Survivors for a romantic or heartbreak scene." });
  assert.deepEqual([...store._map.keys()].filter((k) => k !== "banks/presets.json"), []);
  const L = { preset: await styled(store, { mood: "heartbreak", genre: "romance", editStyle: "lyric", styles: ["movie-lyric"], caption: "lyrics" }), song: "touchme", n: 5 };
  const early = await make(store, L);
  assert.equal(early.s, 400); assert.deepEqual(early.j, { error: "Song only isn't ready on the Mac mini yet." });
  assert.equal((await poll(store, { styles: ["dialogue"] })).s, 200);
  assert.equal((await make(store, L)).s, 400, "a poll without lyric doesn't open it");
  assert.equal((await poll(store, { styles: ["dialogue", "lyric"] })).s, 200);
  const ok = await make(store, L);
  assert.equal(ok.s, 200, ok.text);
  assert.equal(ok.j.job.line, "Heartbreak · Romance · Song only · Lyrics · Couple only · Codex");
  assert.equal(ok.j.job.seconds, 31);
});

/* ---------- the Mac's poll: styles and films left ---------- */
test("poll: v, styles and library are cleaned into worker/beat.json and shown on the overview's worker", async () => {
  const store = memoryDesk();
  await poll(store, { styles: ["dialogue", "lyric", "BAD style", "lyric", 3], library: { romance: { films: 14, freeTonight: 7 }, drama: { films: 6.6, freeTonight: -2 }, "Bad Key": { films: 1 }, tv: "x", huge: { films: 5000, freeTonight: 4 } } });
  const beat = await store.get(E.BEAT, { type: "json" });
  assert.equal(beat.v, 2);
  assert.deepEqual(beat.styles, ["dialogue", "lyric"]);
  assert.deepEqual(beat.library, { romance: { films: 14, freeTonight: 7 }, drama: { films: 7, freeTonight: 0 }, huge: { films: 999, freeTonight: 4 } });
  const w = E.workerView(beat, null, NOW);
  assert.deepEqual(w.styles, ["dialogue", "lyric"]);
  assert.deepEqual(w.library.romance, { films: 14, freeTonight: 7 });
  /* an old worker says nothing: no styles, no library */
  await poll(store, { v: 1 });
  const old = await store.get(E.BEAT, { type: "json" });
  assert.deepEqual(old.styles, []); assert.deepEqual(old.library, {});
  assert.deepEqual(E.workerView(old, null, NOW).styles, []);
});

test("overview: moods, songMoods, genres, editStyles, captions for the page (also in the sample)", async () => {
  const store = memoryDesk();
  const r = await call("/api/edits/overview", { store });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j.moods.map((m) => m.key), ["sensual", "sexy", "heartbreak"]);
  assert.deepEqual(r.j.songMoods, M.SONG_MOODS);
  assert.deepEqual(r.j.genres.map((g) => g.key), ["romance", "drama", "anime", "femalepower"]);
  assert.deepEqual(r.j.editStyles.map((s) => s.key), ["dialogue", "lyric", "badgirl", "flow", "anime", "journal"]); /* 11 Dec 2026: + Her photos & videos (edit style journal, part of Female power (English)) */
  assert.deepEqual(r.j.captions.map((c) => c.key), ["lyrics", "line", "none", "mix"]);
  assert.deepEqual(r.j.songs.map((s) => s.slug).sort(), ["loveyou", "medaseubody", "touchme"]);
  const s = await call("/api/edits/overview?sample=1", { store });
  assert.deepEqual(s.j.songMoods, M.SONG_MOODS);
  assert.ok(s.j.songs.some((x) => x.slug === "loveyou"), "the sample has Love You, so the grey song shows");
  assert.ok(Array.isArray(s.j.worker.styles) && s.j.worker.library.romance);
  assert.equal(store._map.size, 0, "the overview writes nothing");
});

/* ---------- job notes ---------- */
async function rendering(store) {
  /* 5 Dec 2026 (style banks): through a style; it was the old body (movie-dialogue, heartbreak) */
  const m = await make(store, { preset: await styled(store, HEARTBREAK), song: "touchme" });
  await poll(store, { free: true });
  return m.j.job.id;
}
test("status notes: red/yellow only, cleaned (no paths, 140 characters), at most 5 per call, deduped, newest 8 kept, each stamped", async () => {
  const store = memoryDesk();
  const id = await rendering(store);
  const r = await status(store, { job: id, state: "rendering", done: 1, edits: reviewed(id, "touchme", "movie-dialogue"), notes: [
    { level: "yellow", text: "Only 7 romance films left tonight for 5 edits: add some new films." },
    { level: "red", text: "2 edits failed their checks, see /Users/someone/Edit Machine/x.aep" },
    { level: "blue", text: "dropped" }, { level: "red", text: "" }, { level: "red", text: "x".repeat(300) }, { level: "yellow", text: "sixth, past the five" },
  ] });
  assert.equal(r.s, 200, r.text);
  let j = await store.get("jobs/" + id + ".json", { type: "json" });
  assert.deepEqual(j.notes.map((n) => n.level), ["yellow", "red", "red"]);
  assert.equal(j.notes[1].text, "2 edits failed their checks, see …");
  assert.equal(j.notes[2].text.length, 140);
  assert.ok(j.notes.every((n) => n.at === NOW));
  /* the same note again is not added twice */
  await status(store, { job: id, notes: [{ level: "yellow", text: "Only 7 romance films left tonight for 5 edits: add some new films." }] });
  j = await store.get("jobs/" + id + ".json", { type: "json" });
  assert.equal(j.notes.length, 3);
  for (let i = 0; i < 3; i++) await status(store, { job: id, notes: [1, 2, 3].map((k) => ({ level: "yellow", text: "note " + i + "-" + k })) });
  j = await store.get("jobs/" + id + ".json", { type: "json" });
  assert.equal(j.notes.length, 8);
  assert.equal(j.notes[7].text, "note 2-3", "the newest kept");
  /* not a list: ignored */
  assert.equal((await status(store, { job: id, notes: "red: oops" })).s, 200);
});

test("notes come with the finishing call and after it; a cancelled job refuses them", async () => {
  const store = memoryDesk();
  const id = await rendering(store);
  const fin = await status(store, { job: id, state:"done", done:2, edits:reviewed(id,"touchme","movie-dialogue",2),error:"Made 6 of 10: 4 edits failed their checks.", notes: [{ level: "red", text: "Made 6 of 10: 4 edits failed their checks." }] });
  assert.equal(fin.s, 200, fin.text);
  const late = await status(store, { job: id, notes: [{ level: "yellow", text: "Try another look: romance feels samey." }] });
  assert.equal(late.s, 200, late.text);
  const j = await store.get("jobs/" + id + ".json", { type: "json" });
  assert.equal(j.state, "done");
  assert.deepEqual(j.notes.map((n) => n.level + ":" + n.text), ["red:Made 6 of 10: 4 edits failed their checks.", "yellow:Try another look: romance feels samey."]);
  /* the answer's job view: red first; the old error isn't said twice */
  assert.deepEqual(late.j.job.notes.map((n) => n.level), ["red", "yellow"]);
  /* still can't be reopened */
  assert.equal((await status(store, { job: id, state: "rendering", notes: [{ level: "red", text: "x" }] })).s, 409);
  /* cancelled: 409 code cancelled, nothing saved */
  const id2 = await rendering(store);
  await call("/api/edits/cancel", { method: "POST", store, body: { job: id2 } });
  const before = JSON.stringify(await store.get("jobs/" + id2 + ".json", { type: "json" }));
  const c = await status(store, { job: id2, notes: [{ level: "red", text: "Refused" }] });
  assert.equal(c.s, 409); assert.equal(c.j.code, "cancelled");
  assert.equal(JSON.stringify(await store.get("jobs/" + id2 + ".json", { type: "json" })), before);
});

test("jobView: notes cleaned and ordered red first then newest; an old 'Made X of N' on a done job shows as a red note (nothing stored)", () => {
  const base = { id: "jabc123", song: "touchme", n: 10, total: 10, styles: ["movie-dialogue"], tone: "", footage: "all", state: "done", done: 8, updatedAt: "2026-12-03T10:00:00.000Z" };
  const old = E.jobView({ ...base, error: "Made 8 of 10: two failed the checks" });
  assert.deepEqual(old.notes, [{ level: "red", text: "Made 8 of 10: two failed the checks", at: Date.parse(base.updatedAt) }]);
  assert.deepEqual(E.jobView({ ...base, error: "" }).notes, []);
  assert.deepEqual(E.jobView({ ...base, state: "failed", error: "Made 0" }).notes, [], "a failed job says it in its words");
  const mixed = E.jobView({ ...base, error: "", notes: [{ level: "yellow", text: "a", at: 1 }, { level: "red", text: "b", at: 2 }, { level: "yellow", text: "c", at: 3 }, { level: "green", text: "d", at: 4 }, "junk"] });
  assert.deepEqual(mixed.notes.map((n) => n.text), ["b", "c", "a"]);
  /* the Mac's own red note with the same words is not doubled */
  const both = E.jobView({ ...base, error: "Made 8 of 10: x", notes: [{ level: "red", text: "Made 8 of 10: x", at: 5 }] });
  assert.equal(both.notes.length, 1);
  /* review (3 Dec 2026): the worker's error and its red note never match word for word ("Made 6 of 10: why" vs
     "Made 6 of 10: why." or "Made 6 of 10."): any red note from the Mac means the old error isn't added */
  const short = E.jobView({ ...base, done: 6, error: "Made 6 of 10: 4 edits failed their checks", notes: [{ level: "red", text: "Made 6 of 10: 4 edits failed their checks.", at: 5 }, { level: "yellow", text: "Try another look: romance feels samey.", at: 5 }] });
  assert.deepEqual(short.notes.map((n) => n.level), ["red", "yellow"]);
  const checksShort = E.jobView({ ...base, done: 6, error: "Made 6 of 10: it failed its checks twice (x)", notes: [{ level: "red", text: "Made 6 of 10.", at: 5 }] });
  assert.equal(checksShort.notes.length, 1);
  /* a failed job already says its error in its words ("Failed: Refused: …"): the red note with the same words (a
     full stop either way) isn't said again; a different red note stays */
  const refused = E.jobView({ ...base, state: "failed", done: 0, error: "Refused: Love You is never heartbreak (sensual or sexy only).", notes: [{ level: "red", text: "Refused: Love You is never heartbreak (sensual or sexy only).", at: 5 }] });
  assert.match(refused.words, /^Failed: Refused: Love You is never heartbreak/);
  assert.deepEqual(refused.notes, []);
  const zero = E.jobView({ ...base, state: "failed", done: 0, error: "Made 0 of 10: the Mac mini stopped", notes: [{ level: "red", text: "Made 0 of 10: the Mac mini stopped.", at: 5 }, { level: "yellow", text: "Try another look: romance feels samey.", at: 5 }] });
  assert.deepEqual(zero.notes.map((n) => n.text), ["Try another look: romance feels samey."]);
  const other = E.jobView({ ...base, state: "failed", done: 0, error: "Mac mini crashed", notes: [{ level: "red", text: "1 edit failed its checks.", at: 5 }] });
  assert.equal(other.notes.length, 1);
});

/* ---------- the page (js/hq-edits.js, run in a sandbox) ---------- */
function page() {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const mem = {};
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx);
  vm.runInContext(js, ctx);
  return { E: win.HQEdits, mem };
}
const OV = () => ({ mode: "mac", drive: { ok: true }, songs: [{ slug: "loveyou", title: "Love You" }, { slug: "medaseubody", title: "Me Dá Seu Body" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  vibes: E.VIBES, looks: E.LOOKS, captionMax: E.CAPTION_MAX, /* 7 Dec 2026 (Make rework): the overview's new lists */
  worker: { online: true, styles: ["dialogue"], library: { romance: { films: 14, freeTonight: 12 }, drama: { films: 6, freeTonight: 3 } } }, jobs: [] });

/* 7 Dec 2026 (Make rework): intended change, the old Mood -> Song -> Genre -> Edit style page is gone. Luke: "movie edits
   grouped into one", "remove all the yellow warnings at the top (they already show on the card)". Make asks what you're
   making (three cards), then Movie edits asks Vibe, Look, Couple only, Song, How many, Made by, Language. Anything that
   can't be picked stays on screen, grey, with its reason ON its card; a cleared choice is said in its own section. */
test("page: Make asks what you're making first (three cards), then Vibe, Look, Song, How many, Made by, Language; the Make bar names what's missing", () => {
  const { E: P } = page();
  const first = P.makeHtml(OV(), {});
  assert.match(first, /data-mksec="group"/);
  assert.doesNotMatch(first, /data-mksec="vibe"/);
  /* 7 Dec 2026 (Make chooser): intended change, the chooser has no Make bar (a card opens its group's screen) */
  assert.doesNotMatch(first, /class="edbar"|class="sendbtn"/);
  assert.match(first, /data-mkgo="movie"/);
  for (const g of ["Movie edits", "Anime Edits", "Female power \\(English\\)"]) assert.match(first, new RegExp("<b>" + g + "</b>"));
  assert.doesNotMatch(first, /Brazil|group:lines|data-mkgo="lines"/, "19 Dec 2026: Female power (Brazil) is gone from Make");
  /* the Mac here can't make Bad girl: grey with the reason on the card, never a banner */
  assert.match(first, /data-mkwhy="group:stock"><b>Female power \(English\)<\/b><small class="edwhy">The Mac mini can&#39;t make it yet</);
  assert.doesNotMatch(first, /class="ednote edwarn"/, "no warning line when nothing blocks Make");
  const html = P.makeHtml(OV(), { group: "movie" });
  const at = (k) => html.indexOf('data-mksec="' + k + '"');
  /* 7 Dec 2026 (Make chooser): intended change, a group's screen shows only that group (no group cards on it) */
  assert.equal(at("group"), -1);
  const order = ["model", "vibe", "look", "song", "n", "lang"].map(at);
  assert.ok(order.every((x) => x >= 0), JSON.stringify(order));
  assert.deepEqual(order.slice().sort((a, b) => a - b), order, "in Luke's order");
  assert.match(html, />Pick a vibe</);
  assert.doesNotMatch(html, /<select name="song"/, "songs are cards, not a dropdown");
  assert.doesNotMatch(html, /radio\("mood"|name="mood"|name="genre"/);
  for (const v of ["Romance", "Heartbreak", "Drama", "Bad ass"]) assert.match(html, new RegExp("<b>" + v + "</b>"));
  for (const l of ["Subtitle card", "Full screen", "Retro film", "Song only", "Flow edit 16:9", "Mix"]) assert.match(html, new RegExp("<b>" + l + "</b>"));
});

test("page: a look that can't be made is grey with its reason (the Mac's word, or not made for the vibe); Mix needs two that fit", () => {
  const { E: P } = page();
  const why = (ov, vibe) => Object.fromEntries(P.makeModel(ov, { group: "movie", vibe }).looks.map((l) => [l.key, l.why]));
  assert.deepEqual(why(OV(), "heartbreak"), { dialogue: "", glow: "", retro: "The Mac mini can't make it yet", lyric: "The Mac mini can't make it yet", flow: "The Mac mini can't make it yet", flowtall: "The Mac mini can't make it yet", mix: "" });   /* 8 Dec 2026: + Flow edit 9:16 */
  const ov = OV(); ov.worker.styles = ["dialogue", "lyric", "flow", "retro"];
  assert.deepEqual(why(ov, "badass"), { dialogue: "", glow: "", retro: "", lyric: "Not made for Bad ass", flow: "", flowtall: "The Mac mini can't make it yet", mix: "" });
  const html = P.makeHtml(ov, { group: "movie", vibe: "badass" });
  assert.match(html, /data-mkwhy="look:lyric"><b>Song only<\/b><small class="edwhy">Not made for Bad ass<\/small>/);
  /* before a vibe is picked the looks aren't greyed (the reason depends on the vibe) and can't be picked yet */
  assert.equal(P.makeModel(ov, { group: "movie", look: "dialogue" }).look, "");
  /* a Mac that makes only one look: Mix can't take turns */
  const one = OV(); one.worker.styles = []; one.editStyles = E.EDIT_STYLES.map((e) => e.key === "dialogue" ? e : { ...e, needsWorker: "never" });
  one.looks = E.LOOKS.filter((l) => l.key !== "glow");
  const mix = P.makeModel(one, { group: "movie", vibe: "heartbreak" }).looks.find((l) => l.key === "mix");
  assert.deepEqual([mix.ok, mix.why], [false, "Fewer than two looks fit Heartbreak"]);
});

test("page: a song that doesn't fit the vibe and look stays visible but grey with its reason; one fitting song is picked for you", () => {
  const { E: P } = page();
  const mk = { group: "movie", vibe: "heartbreak", look: "dialogue" };
  const m = P.makeModel(OV(), mk);
  assert.equal(m.song, "touchme", "only Touch Me fits Heartbreak: picked");
  assert.deepEqual(m.songs.map((x) => [x.slug, x.ok]), [["loveyou", false], ["medaseubody", false], ["touchme", true]]);
  const html = P.makeHtml(OV(), mk);
  assert.match(html, /data-mkwhy="song:loveyou"><b>Love You<\/b><span class="edwhy">Love You · Choose Touch Me or Survivors for a romantic or heartbreak scene/);
  assert.match(html, /Me Dá Seu Body · no moods set yet/);
  assert.equal(P.makeModel(OV(), { group: "movie", vibe: "badass", look: "dialogue" }).song, "loveyou", "Bad ass (sexy): Love You");
  /* no look yet: the songs are shown but not offered */
  assert.equal(P.makeModel(OV(), { group: "movie", vibe: "heartbreak" }).missing, "Pick a look");
  assert.equal(P.makeModel(OV(), { group: "movie", vibe: "heartbreak", look: "dialogue" }).missing, "");
});

test("page: a new vibe clears a look or song that no longer fits, and says so in that section (never at the top)", () => {
  const { E: P } = page();
  const ov = OV(); ov.worker.styles = ["dialogue", "lyric"];
  const mk = { group: "movie", vibe: "heartbreak", look: "lyric", song: "touchme" };
  P.pick(ov, mk, "vibe", "badass");
  assert.equal(mk.look, "");
  assert.deepEqual(JSON.parse(JSON.stringify(mk.note)), { sec: "look", text: "Song only: not made for bad ass. Pick another look." });
  const html = P.makeHtml(ov, mk);
  assert.ok(html.indexOf("mknote") > html.indexOf('data-mksec="look"'), "the note sits in the Look section");
  assert.ok(html.indexOf("mknote") < html.indexOf('data-mksec="song"'));
  /* the song swaps to the only fit, and that is said too */
  const mk2 = { group: "movie", vibe: "badass", look: "dialogue", song: "loveyou" };
  P.pick(OV(), mk2, "vibe", "heartbreak");
  assert.equal(mk2.song, "touchme");
  assert.deepEqual(JSON.parse(JSON.stringify(mk2.note)), { sec: "song", text: "Love You doesn't fit this, so Touch Me is picked." });
});

test("page (a11y): after a redraw the focus goes back to the same control, buttons with no name included", () => {
  const { E: P } = page();
  const el = (attrs, extra = {}) => ({ getAttribute: (k) => (k in attrs ? attrs[k] : null), hasAttribute: (k) => k in attrs, ...extra });
  assert.equal(P.focusKey(el({ "data-mkn": "1" })), '[data-mkn="1"]');
  assert.equal(P.focusKey(el({ "data-mkn": "-1" })), '[data-mkn="-1"]');
  assert.equal(P.focusKey(el({ "data-mkset": "5" })), '[data-mkset="5"]');
  assert.equal(P.focusKey(el({ "data-mkwhy": "loveyou" })), '[data-mkwhy="loveyou"]');
  assert.equal(P.focusKey(el({ "data-mkopen": "mood" })), '[data-mkopen="mood"]');
  assert.equal(P.focusKey(el({ "data-mklast": "1" })), "[data-mklast]");
  assert.equal(P.focusKey(el({}, { name: "mood", type: "radio", value: "sexy" })), '[name="mood"][value="sexy"]');
  assert.equal(P.focusKey(el({}, { name: "couple", type: "checkbox" })), '[name="couple"]');
  assert.equal(P.focusKey(el({})), "");
  /* 7 Dec 2026 (Make rework): every step is always open now (no fold toggle); a grey card says why under its own key */
  assert.match(P.makeHtml(OV(), { group: "movie", vibe: "heartbreak" }), /data-mkwhy="look:retro"/);
  assert.doesNotMatch(P.makeHtml(OV(), { group: "movie" }), /data-mkopen=/);
});

test("css: the Make bar sits on the bottom edge in the Farm workspace (no tab bar there); 44 px pills; amber readable in light mode", () => {
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(css, /body\.ws-on \.nav\{display:none\}/);
  assert.doesNotMatch(css, /@media\(max-width:899px\)\{\.edbar\{bottom:calc\(61px/, "the 61 px lift floated the bar over nothing");
  assert.match(css, /body:not\(\.ws-on\) \.edbar\{bottom:calc\(84px \+ env\(safe-area-inset-bottom\)\)/, "where the pill nav shows, above it");
  /* 6 Dec 2026 (Social Farm UI overhaul, fix round): intended, the Farm has its own bar, so on a phone the Make bar is the
     end of the form there (two stacked bars hid the steps) */
  assert.match(css, /@media\(max-width:899px\)\{body\.ws-farm \.edbar\{position:static;/);
  assert.match(css, /#workspace \.edseg label\{[^}]*min-height:44px/);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, amber is the --warn token, dark amber (#92400e, about 7:1) in
     the light scheme; the picked chip is a soft accent now (not dark), so its count is amber like the others */
  const light = css.slice(css.indexOf("@media (prefers-color-scheme: light)"));
  const block = light.slice(0, light.indexOf("\n}\n") + 3);
  assert.match(block, /--warn:#92400e/);
  assert.match(css, /\.edleft,[^{]*\{color:var\(--warn\)\}|\.edleft[^{]*\{color:var\(--warn\)\}/);
  assert.match(css, /\.ednb\.yellow\{background:var\(--warn\)/);
  assert.match(css, /#workspace \.edchip\.on \.edleft\{color:var\(--warn\)\}/);
});

/* 7 Dec 2026 (Make rework): intended change, the body is {vibe, look or editStyle + styles, song, couple, n, lang, model};
   the server maps the vibe to mood and genre. Mix sends look "mix" and the server makes one job per edit style. */
test("page: the body sent for one look and for Mix; both pass the server's own checks; the summary", () => {
  const { E: P } = page();
  const ov = OV(); ov.worker.styles = ["dialogue", "lyric"];
  const mk = { group: "movie", vibe: "heartbreak", look: "lyric", song: "touchme", couple: false, n: 5, model: "fable5" };
  const m = P.makeModel(ov, mk);
  assert.equal(m.missing, "");
  assert.equal(m.summary, "5 · Heartbreak · Song only · Touch Me · Codex");
  assert.equal(m.coupleShown, true);
  const body = JSON.parse(JSON.stringify(P.makeBody(ov, mk)));
  assert.deepEqual(body, { vibe: "heartbreak", song: "touchme", couple: false, n: 5, lang: "en", model: "codex", editStyle: "lyric", styles: ["movie-lyric"] });
  const one = E.validateJobs(body, SONGS, {...LYRIC_OK,codex:true,forDirect:true}).jobs;
  assert.deepEqual(one.map((j) => [j.mood, j.genre, j.editStyle, j.n, j.couple]), [["heartbreak", "romance", "lyric", 5, false]]);
  /* Mix: Subtitle card, Full screen and Song only fit Heartbreak on this Mac; the server splits it by edit style */
  const mix = { group: "movie", vibe: "heartbreak", look: "mix", song: "touchme", n: 6 };
  assert.deepEqual(P.makeModel(ov, mix).mix.map((l) => l.key), ["dialogue", "glow", "lyric"]);
  const mb = JSON.parse(JSON.stringify(P.makeBody(ov, mix)));
  assert.deepEqual(mb, { vibe: "heartbreak", song: "touchme", couple: true, n: 6, lang: "en", model: "codex", look: "mix" });
  const jobs = E.validateJobs(mb, SONGS, {...LYRIC_OK,codex:true,forDirect:true}).jobs;
  assert.deepEqual(jobs.map((j) => [j.editStyle, j.styles.join("+"), j.n]), [["dialogue", "movie-dialogue+movie-glow", 4], ["lyric", "movie-lyric", 2]]);
  /* Flow takes no Couple only: the step isn't shown for it */
  const fl = OV(); fl.worker.styles = ["dialogue", "flow"];
  assert.equal(P.makeModel(fl, { group: "movie", vibe: "drama", look: "flow" }).coupleShown, false);
  assert.doesNotMatch(P.makeHtml(fl, { group: "movie", vibe: "drama", look: "flow" }), /data-mksec="couple"/);
});

test("page: 'Same as last time' fills what still fits and drops what doesn't", () => {
  const { E: P } = page();
  const mk = P.fromLast(OV(), { group: "movie", vibe: "heartbreak", look: "lyric", song: "loveyou", n: 7, model: "opus5" });
  assert.equal(mk.group, "movie");
  assert.equal(mk.vibe, "heartbreak");
  assert.equal(mk.look, "", "Song only isn't ready on this Mac");
  assert.equal(mk.n, 7);
  const kept = P.fromLast(OV(), { group: "movie", vibe: "heartbreak", look: "dialogue", song: "loveyou" });
  assert.equal(kept.song, "touchme", "Love You doesn't fit Heartbreak: the only fit is picked");
  assert.equal(P.fromLast(OV(), { group: "flow", n: 999 }).group, "");
  assert.equal(P.fromLast(OV(), { group: "flow", n: 999 }).n, 50);
});

test("page: the Jobs card shows notes as a red or amber badge with its words (red first), with an accessible name", () => {
  const { E: P } = page();
  const ov = OV();
  ov.jobs = [E.jobView({ id: "jabc123", song: "touchme", n: 10, total: 10, done: 6, state: "done", styles: ["movie-lyric"], mood: "heartbreak", genre: "romance", editStyle: "lyric", caption: "lyrics", tone: "heartbreak", footage: "romance", couple: true,
    notes: [{ level: "yellow", text: "Try another look: romance feels samey.", at: 2 }, { level: "red", text: "Made 6 of 10: 4 edits failed their checks.", at: 1 }], createdAt: "2026-12-03T10:00:00.000Z" })];
  const html = P.jobsHtml(ov);
  assert.match(html, /class="ednotes"/);
  assert.match(html, /ednb red" role="img" aria-label="Problem"/);
  assert.match(html, /ednb yellow" role="img" aria-label="Suggestion"/);
  assert.ok(html.indexOf("Made 6 of 10") < html.indexOf("Try another look"));
  assert.match(html, /Heartbreak · Romance · Song only · Lyrics/);
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(css, /\.ednb\.red\{[^}]*var\(--red/);
  assert.match(css, /\.ednb\.yellow\{[^}]*var\(--amber/);
  assert.match(css, /\.edbar\{[^}]*position:sticky/);
  assert.match(css, /\.edbar\{[^}]*env\(safe-area-inset-bottom\)/);
});

test("sample: a Song only job with a red and a yellow note, and Love You among the songs", () => {
  const jobs = Sample.sampleJobs(NOW);
  const noted = jobs.find((j) => j.notes && j.notes.some((n) => n.level === "red") && j.notes.some((n) => n.level === "yellow"));
  assert.ok(noted, "one red and one yellow example");
  assert.ok(jobs.some((j) => j.editStyle === "lyric"));
  assert.ok(Sample.sampleOverview(NOW).songs.some((s) => s.slug === "loveyou"));
});

test("recipes keep genre and caption; a Song only edit reads as film · mood · Song only", () => {
  const r = E.cleanRecipe({ style: "movie-lyric", film: "the-notebook-2004-1", tone: "heartbreak", genre: "romance", caption: "lyrics", ref: "7562960997250551047" });
  assert.equal(r.genre, "romance"); assert.equal(r.caption, "lyrics");
  assert.equal(E.recipeLine(r), "The Notebook (2004) · Heartbreak · Song only");
});

/* ---------- Female power (5 Dec 2026, Luke: "add this to the HQ in the make section as female power") ---------- */
const BAD_OK = { workerStyles: ["dialogue", "lyric", "badgirl"] };
const BG = { song: "loveyou", mood: "sexy", genre: "femalepower", editStyle: "badgirl", n: 3 };
test("Female power + Female power (English): a 10 s stock job (footage stock, no couple), Sexy only (never Touch Me), only once the Mac says badgirl", () => {
  assert.deepEqual(v(BG, BAD_OK), { song: "loveyou", styles: ["stock-badgirl"], n: 3, lang: "en", seconds: 10, tone: "sexy", footage: "stock", model: "opus5", mood: "sexy", genre: "femalepower", editStyle: "badgirl" });
  /* 6 Dec 2026 (Luke): never Touch Me with these clips, "it's not sexy or badass" */
  assert.deepEqual(E.EDIT_STYLES.find((s) => s.key === "badgirl").moods, ["sexy"]);
  no({ ...BG, song: "touchme", mood: "heartbreak" }, /^Female power \(English\) isn't made for a heartbreak mood\.$/, BAD_OK);
  no({ ...BG, song: "touchme", mood: "sensual" }, /^Female power \(English\) isn't made for a sensual mood\.$/, BAD_OK);
  no({ ...BG, song: "touchme", mood: "sexy" }, /^Touch Me is heartbreak or sensual only, not sexy\.$/, BAD_OK);
  no({ ...BG, mood: "sensual" }, /^Female power \(English\) isn't made for a sensual mood\.$/, BAD_OK);
  assert.equal("couple" in v({ ...BG, couple: false }, BAD_OK), false, "a stock edit has no film couple");
  assert.equal("caption" in v({ ...BG, caption: "line" }, BAD_OK), false, "the Mac writes the line");
  no({ ...BG, mood: "heartbreak" }, /^Love you is sensual or sexy only, not heartbreak\.$/, BAD_OK);
  no(BG, /^Female power \(English\) isn't ready on the Mac mini yet\.$/);
  no(BG, /^Female power \(English\) isn't ready on the Mac mini yet\.$/, LYRIC_OK);
  no({ ...BG, genre: "romance" }, /^Female power \(English\) doesn't apply to Romance\.$/, BAD_OK);
  no({ ...BG, editStyle: "dialogue" }, /^Dialogue scene doesn't apply to Female power \(English\)\.$/, BAD_OK);
  no({ ...BG, styles: ["movie-lyric"] }, /isn't part of Female power \(English\)/, BAD_OK);
  /* an old page can't ask for it */
  no({ song: "loveyou", styles: ["stock-badgirl"], n: 2 }, /^Female power \(English\) needs the new Make page: reload HQ\.$/);
  /* the job card */
  const j = { ...v(BG, BAD_OK), for: "mac" };
  assert.equal(E.jobLine(j), "Sexy · Female power (English) · Opus 5");
  /* existing styles' jobs read as before */
  assert.equal(v(NEW).seconds, 31); assert.equal(v(NEW).couple, true);
  assert.equal(E.GENRES.find((g) => g.key === "femalepower").note, "Storyblocks stock clips, black and white.");
});

const FLOW_OK = { workerStyles: ["dialogue", "lyric", "flow"] };
const FL = { song: "touchme", mood: "sensual", genre: "romance", editStyle: "flow", n: 2 };
test("Flow edit: a 37 s 16:9 film job (no options, no couple), Romance or Drama, any mood the song has, only once the Mac says flow", () => {
  assert.deepEqual(v(FL, FLOW_OK), { song: "touchme", styles: ["movie-flow"], n: 2, lang: "en", seconds: 37, tone: "sensual", footage: "romance", model: "opus5", mood: "sensual", genre: "romance", editStyle: "flow" });
  assert.equal(v({ ...FL, genre: "drama", mood: "heartbreak" }, FLOW_OK).footage, "all");
  assert.equal(v({ ...FL, song: "loveyou", mood: "sexy" }, FLOW_OK).mood, "sexy");
  no({ ...FL, mood: "sexy" }, /^Touch Me is heartbreak or sensual only, not sexy\.$/, FLOW_OK);
  no({ ...FL, genre: "femalepower" }, /^Flow edit doesn't apply to Female power \(English\)\.$/, FLOW_OK);
  no({ ...FL, styles: ["movie-lyric"] }, /isn't part of Flow edit/, FLOW_OK);
  assert.equal("couple" in v({ ...FL, couple: false }, FLOW_OK), false);
  assert.equal("caption" in v({ ...FL, caption: "line" }, FLOW_OK), false, "the Mac picks the look");
  no(FL, /^Flow edit isn't ready on the Mac mini yet\.$/);
  no(FL, /^Flow edit isn't ready on the Mac mini yet\.$/, LYRIC_OK);
  no({ song: "touchme", styles: ["movie-flow"], n: 2 }, /^Flow edit needs the new Make page: reload HQ\.$/);
  /* its recipe keeps the look, and the review line says it */
  const r = E.cleanRecipe({ style: "movie-flow", film: "pride-and-prejudice-2005", tone: "sensual", look: "kinetic", seconds: 37 });
  assert.equal(r.look, "kinetic");
  assert.equal(E.recipeLine(r), "Pride and Prejudice (2005) · Sensual · Flow edit (kinetic words)");
  assert.equal(E.recipeLine({ ...r, look: "trailer" }), "Pride and Prejudice (2005) · Sensual · Flow edit (title card)");
});

/* 7 Dec 2026 (Make chooser). Luke: "when we pick one it opens a screen for that and we can go back or continue to make it
   shouldnt keep showing all the genre options". The chooser: one card per group, nothing else. A group's screen: ‹ Back,
   its name, only its own options, Make N at the bottom. After Make: a confirmation with Jobs, more of the same, back. */
test("page: Make chooser -> a group's own screen (Back, only its options, Make N) -> the confirmation", () => {
  const { E: P } = page();
  const ov = OV(); ov.worker.styles = ["dialogue", "badgirl"];
  const ch = P.makeHtml(ov, {});
  assert.match(ch, /class="wscard edmake mk-chooser"/);
  assert.deepEqual([...ch.matchAll(/data-mkgo="([a-z]+)"/g)].map((m) => m[1]), ["movie", "stock"]);
  assert.doesNotMatch(ch, /data-mkback|name="vibe"|name="look"|data-mksec="n"|data-mksec="captions"|name="model"/, "nothing to set on the chooser");
  /* Movie edits: its own options only */
  const mv = P.makeHtml(ov, { group: "movie", vibe: "heartbreak", look: "dialogue" });
  assert.match(mv, /class="wscard edmake mk-group"/);
  assert.match(mv, /data-mkback="1"><span aria-hidden="true">‹<\/span> Back<\/button>/);
  assert.match(mv, /<h2 class="mkh" tabindex="-1">Movie edits<\/h2>/);
  assert.doesNotMatch(mv, /data-mkgo=|data-mksec="group"|data-mksec="captions"|Female power \(English\)|Girl Power/);
  assert.match(mv, /<button class="sendbtn" type="submit">Send to Codex<\/button>/);
  /* Bad girl: captions, no vibe, look or song choices, no other group */
  P.ideasOf("badgirl").loaded = true; /* no ideas call here */
  const bg = P.makeHtml(ov, { group: "stock" });
  assert.match(bg, /<h2 class="mkh" tabindex="-1">Female power \(English\)<\/h2>/);
  assert.match(bg, /data-mksec="captions"/);
  assert.doesNotMatch(bg, /data-mkgo=|name="vibe"|name="look"|Movie edits|Girl Power/);
  /* a group that can't be made falls back to the chooser */
  assert.match(P.makeHtml(OV(), { group: "stock" }), /mk-chooser/);
  /* after Make: the confirmation (See it in Jobs, Make more, Back to start); the picks are kept */
  P.state().mkDone = { group: "stock" }; P.state().mkMsg = { ok: "Asked for 3 edits. Waiting for the Mac mini." };
  const done = P.makeHtml(ov, { group: "stock", n: 3 });
  assert.match(done, /class="wscard edmake mk-done"/);
  assert.match(done, /id="edMakeOk" role="status">✓ Asked for 3 edits\. Waiting for the Mac mini\.</);
  for (const a of ['data-mkjobs="1">See it in Jobs', 'data-mkmore="1">Make more Female power (English)', 'data-mkback="1">Back to start']) assert.ok(done.includes(a), a);
  assert.doesNotMatch(done, /data-mksec=/);
  P.state().mkDone = null; P.state().mkMsg = null;
  /* the body sent is unchanged by the new screens */
  assert.deepEqual(JSON.parse(JSON.stringify(P.makeBody(ov, { group: "stock", n: 3 }))), { editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 3, lang: "en", model:"codex", captions: [] });
});

test("page: Make chooser wiring (back gesture via history, one Jobs panel available on every screen, the group kept this visit only)", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(js, /history\.pushState\(\{ hqMake: 1 \}/);
  assert.match(js, /addEventListener\("popstate"/);
  assert.match(js, /\[data-mkgo\],\[data-mkback\],\[data-mkjobs\],\[data-mkmore\]/);
  assert.doesNotMatch(css, /#workspace \.fmmake\.mkin \.fmside\{display:none/);
  assert.match(js, /id="mkPanels"[\s\S]*?id="edJobs"[\s\S]*?id="fmDl"[\s\S]*?id="fmMakeForm"/);
  assert.match(css, /#workspace \.mkback\{[^}]*min-height:44px/);
  assert.doesNotMatch(js.slice(js.indexOf("function mkOpen"), js.indexOf("function mkTop")), /localStorage/, "the open group isn't saved between visits");
});

test("Codex handles every look and stale settings cannot select an old maker",()=>{
  const {E:P}=page(), ov=OV();
  Object.assign(ov.worker,{...editor,online:true,codex:true,styles:["dialogue","flow","flowtall","lyric","badgirl","journal"]});
  for (const mk of [
    {group:"movie",vibe:"heartbreak",look:"flowtall",song:"touchme"},
    {group:"movie",vibe:"heartbreak",look:"lyric",song:"touchme"},
    {group:"stock",fpSrc:"stock"}
  ]) {
    assert.equal(P.makeModel(ov,mk).model,"codex");
    const selected={...mk,model:"codex"};
    const m=P.makeModel(ov,selected);
    assert.ok(m.codexStyle && m.codexReady,JSON.stringify(mk));
    assert.equal(P.makeBody(ov,selected).model,"codex");
  }
  assert.equal(P.makeModel(ov,{group:"movie",vibe:"heartbreak",look:"dialogue",model:"codex"}).makerError,"");
  ov.worker.direct=0;
  const stale=P.makeModel(ov,{group:"movie",model:"opus5"});
  assert.equal(stale.model,"codex");
  assert.equal(stale.codexReady,false);
  assert.match(P.makeHtml(ov,{group:"movie",model:"half"}),/Requests wait for the Mac/);
});
test("Look preview cannot record an unavailable pick, and the final summary names the chosen maker",()=>{
  const {E:P}=page(),ov=OV();
  const initial=P.makeHtml(ov,{group:"movie"});
  assert.match(initial,/cs-preview-look/);assert.doesNotMatch(initial,/name="look"/);
  const selected=P.makeHtml(ov,{group:"movie",vibe:"heartbreak",look:"dialogue"});
  assert.doesNotMatch(selected,/cs-preview-look/);
  assert.match(selected,/class="edsum">[^<]*Codex/);
});

test("Anime Edits offers two rhythms and restores the chosen editor and treatment", async () => {
  const {E:P} = page(), ov = OV();
  const beat = { ae:true, codex:true, styles:["anime","flow","lyric"], library:{ anime:{films:1,freeTonight:1} } };
  Object.assign(ov.worker,beat);
  assert.match(P.makeHtml(ov,{}),/data-mkgo="anime"/);
  assert.equal(P.makeModel(ov,{group:"anime"}).n,1);
  const old = {group:"movie",n:20};
  P.pick(ov,old,"group","anime");
  assert.equal(P.makeModel(ov,old).n,1);
  const mk = {group:"anime",model:"codex",n:1,song:"touchme",treatment:"loop"};
  const html = P.makeHtml(ov,mk);
  assert.match(html,/value="loop" checked/);
  assert.match(html,/Direct with Codex/);assert.doesNotMatch(html,/name="model"/);
  assert.match(html,/12.6 s · 15 shots/);
  assert.match(html,/17.4 s · 21 shots/);
  assert.doesNotMatch(html,/Me Dá Seu Body|name="couple"|name="vibe"/);
  const body = P.makeBody(ov, P.fromLast(ov,mk));
  assert.equal(body.treatment,"loop");
  assert.equal(body.model,"codex");
  const store = memoryDesk();
  await poll(store,beat);
  await store.setJSON("worker/cut-references.json", {anime:[
    {ratio:"9:16",look:"Cinema",seconds:15,count:20,speed:1,transitions:2,captions:0,music:true}
  ]});
  const r = await make(store,body);
  assert.equal(r.s,200,r.text);
  assert.equal(r.j.job.group,"anime");
  assert.match(r.j.job.line || E.jobLine(r.j.job),/Pose loop/);
  for (const change of [{ae:false},{styles:[]},{library:{}},{codex:false}]) {
    const unsuitable = await poll(store,{...beat,...change,free:true});
    assert.equal(unsuitable.s,200);
    assert.equal(unsuitable.j.job,null);
  }
  const task = (await poll(store,{...beat,free:true})).j.job;
  assert.equal(task.model,"codex");
  assert.equal(task.genre,"anime");
  assert.equal(task.cutReferences,undefined);
  assert.equal(task.direction.reference.source,"library");
  assert.equal(E.cleanRecipe({...task,style:"anime-flow"}).treatment,"loop");
  assert.equal(task.treatment,"loop");
  assert.equal(task.frame,"tall");
  assert.deepEqual(task.styles,["anime-flow"]);
  assert.equal(E.groupOfStyle(task.styles[0]),"anime");
  assert.equal(E.reviewGenre(task),"anime");
  const filtered = P.reviewByGenre([{id:"a",recipe:{style:"anime-flow"}},{id:"b",genre:"drama"}],{},"anime");
  assert.deepEqual(Array.from(filtered.items, it => it.id),["a"]);
  assert.match(E.recipeLine({...task,style:"anime-flow"}),/Pose loop/);
  const cfg = {workerStyles:["anime"],codex:true,animeSources:1};
  for (const change of [{genre:"romance"},{treatment:"mix"},{caption:"lyrics"},{song:"medaseubody"},{styles:["movie-flow"]},{frame:"wide"}]) {
    assert.throws(()=>E.validateJob({...body,...change}, SONGS, cfg), E.EditsError);
  }
  assert.throws(()=>E.validateJob(body,SONGS,{...cfg,animeSources:0}), /ANIMATIONS/);
  assert.throws(()=>E.validateJob({song:"touchme",n:1,styles:["anime-flow"]},SONGS,cfg), /Anime Edits/);
  ov.worker.library = {};
  assert.match(P.makeHtml(ov,{}),/Add footage/);
  assert.equal(P.makeModel(ov,mk).group,"");
});

test("Movie Edits keeps all compatible looks and never changes maker", () => {
  const {E:P} = page(), ov = OV();
  Object.assign(ov.worker,{...editor,online:true,codex:true,styles:["dialogue","flow","flowtall","lyric"]});
  const mk = {group:"movie"};
  const first = P.makeHtml(ov,mk);
  assert.match(first,/Direct with Codex/);assert.doesNotMatch(first,/name="model"|Opus|Fable/);
  Object.assign(mk,{vibe:"heartbreak",look:"dialogue",song:"touchme"});
  P.pick(ov,mk,"model","codex");
  assert.equal(mk.look,"dialogue");
  assert.equal(P.makeBody(ov,mk).model,"codex");
  P.pick(ov,mk,"look","flowtall");
  assert.equal(P.makeBody(ov,mk).model,"codex");
  P.pick(ov,mk,"model","opus5");
  assert.equal(P.makeBody(ov,mk).model,"codex");
  assert.ok(P.makeModel(ov,mk).looks.some(l=>l.key==="dialogue" && l.ok));
});

test("Reference-based Anime Edits are selectable only on a capable Mac and survive dispatch",async()=>{
 const {E:P}=page(),ov=OV();
 const old={ae:true,codex:true,styles:["anime"],library:{anime:{films:1,freeTonight:1}}};
 const current={...old,styles:["anime","animelearned"]};
 Object.assign(ov.worker,old);
 const partial = P.makeHtml(ov,{group:"anime"});
 assert.equal((partial.match(/data-mkwhy="treatment:/g)||[]).length,6);
 assert.equal((partial.match(/name="treatment"/g)||[]).length,2);
 const remembered={group:"anime",model:"codex",n:1,song:"touchme",treatment:"reel"};
 const restored=P.fromLast(ov,remembered);
 assert.equal(restored.treatment,"reel");
 assert.match(P.makeModel(ov,restored).missing,/available rhythm/);
 assert.equal(P.makeBody(ov,restored),null);
 assert.match(P.makeHtml(ov,restored),/Reel is unavailable/);
 Object.assign(ov.worker,{online:false});
 const offline=P.makeHtml(ov,{});
 assert.match(offline,/Reel · Rush · Lyric reel · Lyric rush · Impact · Pose loop/);
 assert.doesNotMatch(offline,/data-mkgo="anime"/);
 Object.assign(ov.worker,{online:true},current);
 assert.equal(P.makeBody(ov,restored).treatment,"reel");
 Object.assign(ov.worker,old);
 assert.doesNotMatch(P.makeHtml(ov,{group:"anime"}),/value="lyric-reel"/);
 for(const song of ["touchme","loveyou"])for(const [treatment,name,count] of [["reel","Reel",15],["rush","Rush",24],["lyric-reel","Lyric reel",14],["lyric-rush","Lyric rush",22]]){
   Object.assign(ov.worker,current);
   const pick={group:"anime",model:"codex",n:1,song,treatment};
   const html=P.makeHtml(ov,pick);
   assert.ok(html.includes('value="'+treatment+'" checked'),treatment);
   assert.ok(html.includes(count+' shots'));
   if(treatment.startsWith('lyric'))assert.doesNotMatch(html,/No captions/);
   const body=P.makeBody(ov,P.fromLast(ov,pick));
   assert.equal(body.treatment,treatment);
   const store=memoryDesk();
   await poll(store,old);
   assert.notEqual((await make(store,body)).s,200);
   await poll(store,current);
   const result=await make(store,body);
   assert.equal(result.s,200,result.text);
   assert.ok(E.jobLine(result.j.job).includes(name));
   assert.equal((await poll(store,{...old,free:true})).j.job,null);
   const task=(await poll(store,{...current,free:true})).j.job;
   assert.equal(task.treatment,treatment);assert.equal(task.song,song);
   assert.equal(E.cleanRecipe({...task,style:"anime-flow"}).treatment,treatment);
   assert.ok(E.recipeLine({...task,style:"anime-flow"}).includes(name));
 }
});

test("Sparks stays separate, waits for a verified renderer and survives a full Mac heartbeat",async()=>{
 const {E:P}=page(),ov=OV(),old={ae:true,codex:true,styles:["anime","animelearned"],library:{anime:{films:1,freeTonight:1}}};
 const current={...old,styles:["dialogue","lyric","flow","badgirl","retro","flowtall","journal","anime","animelearned","animesparks"]};
 for(const [song,seconds,preview] of [["touchme",38,"37.7"],["loveyou",39,"38.7"]]){
  const selection={group:"anime",model:"codex",n:1,song,treatment:"sparks"};
  Object.assign(ov.worker,old);
  assert.match(P.makeHtml(ov,selection),/Sparks is unavailable/);
  assert.equal(P.makeBody(ov,selection),null);
  Object.assign(ov.worker,current);
  const html=P.makeHtml(ov,selection);
  assert.match(html,/value="sparks" checked/);
  assert.match(html,/Landscape in a phone video · Timed lyrics/);assert.doesNotMatch(html,/Music only · No captions/);
  assert.ok(html.includes(preview+" s · 46 shots"));assert.match(html,/Turn your phone/);
  const body=P.makeBody(ov,P.fromLast(ov,selection)),store=memoryDesk();
  await poll(store,old);assert.notEqual((await make(store,body)).s,200);
  await poll(store,current);
  const result=await make(store,body);
  assert.equal(result.s,200,result.text);
  assert.match(E.jobLine(result.j.job),/Sparks/);
  assert.equal((await poll(store,{...old,free:true})).j.job,null);
  const task=(await poll(store,{...current,free:true})).j.job;
  assert.equal(task.treatment,"sparks");assert.equal(task.seconds,seconds);assert.equal(task.frame,"tall");
  assert.equal(E.cleanRecipe({...task,style:"anime-flow"}).treatment,"sparks");
  assert.match(E.recipeLine({...task,style:"anime-flow"}),/Sparks/);
 }
});

test("The owner can watch both originals without touching Make settings or waiting for the worker", () => {
  const { E: pageApi } = page(), ov = OV();
  const choice = { group: "anime", model: "codex", song: "loveyou", treatment: "keepsake", n: 1 };
  Object.assign(ov.worker, { ae: true, codex: true, styles: ["anime", "animelearned"], library: { anime: { films: 1, freeTonight: 1 } } });
  assert.equal(pageApi.makeBody(ov, choice), null);
  assert.doesNotMatch(pageApi.makeHtml(ov, choice), /data-mkref/);
  ov.canPlayReferences = true;
  for (const state of [{}, choice]) {
    const html = pageApi.makeHtml(ov, state);
    assert.match(html, /Approved references/);
    for (const kind of ["sparks", "keepsake"]) {
      assert.equal(html.split('data-mkref="' + kind + '"').length, 2);
      assert.match(html, new RegExp('<button type="button"[^>]+data-mkref="' + kind + '"'));
    }
    assert.doesNotMatch(html, /<video|drive\.google\.com|\/api\/edits\/references/);
  }
  assert.equal(pageApi.makeBody(ov, choice), null, "preview access cannot unlock a generator");
  assert.doesNotMatch(pageApi.makeHtml(ov, { group: "movie" }), /data-mkref/);
});

test("Keepsake carries its own timing and renderer requirement through Make, claim and review", async () => {
  const {E:P}=page(), ov=OV();
  const older={ae:true,codex:true,styles:["anime","animelearned","animesparks"],library:{anime:{films:4,freeTonight:2}}};
  const mac={...older,styles:[...older.styles,"animekeepsake"]};
  for (const [song,seconds,preview] of [["loveyou",32,"31.6"],["touchme",30,"29.6"]]) {
    const selection={group:"anime",model:"codex",n:1,song,treatment:"keepsake"};
    Object.assign(ov.worker,older);
    assert.match(P.makeHtml(ov,selection),/Keepsake is unavailable/);
    assert.equal(P.makeBody(ov,selection),null);
    Object.assign(ov.worker,mac);
    const html=P.makeHtml(ov,selection);
    assert.match(html,/value="keepsake" checked/);
    assert.match(html,/value="sparks"/);
    assert.ok(html.includes(preview+" s · 29 shots"));
    assert.match(html,/Landscape in a phone video · Timed lyrics/);
    const body=P.makeBody(ov,P.fromLast(ov,selection)), store=memoryDesk();
    await poll(store,older);
    assert.notEqual((await make(store,body)).s,200);
    await poll(store,mac);
    const result=await make(store,body);
    assert.equal(result.s,200,result.text);
    assert.match(E.jobLine(result.j.job),/Keepsake/);
    assert.equal((await poll(store,{...older,free:true})).j.job,null);
    const task=(await poll(store,{...mac,free:true})).j.job;
    assert.equal(task.treatment,"keepsake");
    assert.equal(task.seconds,seconds);
    assert.equal(task.frame,"tall");
    const recipe=E.cleanRecipe({...task,style:"anime-flow"});
    assert.equal(recipe.treatment,"keepsake");
    assert.match(E.recipeLine({...task,...recipe}),/Keepsake/);
  }
});
test("a dropped file is checked before sending bytes, including long MOV headers and truncated exports",async()=>{
  const {E: maker}=page();
  function atom(type,payload,long=false){
    const header=Buffer.alloc(long?16:8);
    header.writeUInt32BE(long?1:header.length+payload.length);
    header.write(type,4,"ascii");
    if(long)header.writeBigUInt64BE(BigInt(header.length+payload.length),8);
    return Buffer.concat([header,payload]);
  }
  for(const wide of [true,false]){
    const movie=seconds=>{
      const h=Buffer.alloc(64);
      if(wide){h.writeUInt8(1);h.writeBigUInt64BE(BigInt(Math.round(seconds*10000)),24);}
      else h.writeUInt32BE(Math.round(seconds*10000),16);
      h.writeUInt32BE(10000,wide?20:12);
      return new Blob([atom("ftyp",Buffer.from("isom")),atom("mdat",Buffer.alloc(142),wide),
        atom("moov",Buffer.concat([atom("free",Buffer.alloc(4)),atom("mvhd",h,wide)]))]);
    };
    for(const n of [.5,9.875,240])await maker.checkReference(movie(n));
    for(const n of [.3,240.1,900])await assert.rejects(maker.checkReference(movie(n)),/4 minutes/);
    const ok=movie(36);
    for(const f of [ok.slice(0,ok.size-1),ok.slice(0,28),new Blob(["wrong file format"])])
      await assert.rejects(maker.checkReference(f),/incomplete/);
    const f=ok.slice(0,17);
    const mk={brief:{file:f,group:"anime"}};
    await assert.rejects(maker.requestEdit(mk,{direct:true,group:"anime",treatment:"sparks"},{}),/incomplete/);
    assert(mk.brief.invalid && !mk.submission);
  }
});
