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
test("genres are Romance, Drama and Female power (no TV, no Comedy); edit styles Dialogue scene, Song only, Bad girl; captions Lyrics / One line / None", () => {
  assert.deepEqual(E.GENRES.map((g) => [g.key, g.label]), [["romance", "Romance"], ["drama", "Drama"], ["femalepower", "Female power"], ["girlpowerbr", "Girl Power (BR)"]]);
  assert.deepEqual(E.EDIT_STYLES.map((s) => [s.key, s.label, s.short]), [["dialogue", "Dialogue scene", "Dialogue scene"], ["lyric", "Song only · lyric captions", "Song only"], ["badgirl", "Bad girl · one caption", "Bad girl"], ["flow", "Flow edit · slow motion", "Flow edit"], ["girlpower", "Girl Power (BR) · one line", "Girl Power (BR)"]]);
  const [dia, lyr] = E.EDIT_STYLES;
  assert.deepEqual(dia.genres, ["romance", "drama"]); assert.deepEqual(lyr.genres, ["romance", "drama"]);
  assert.deepEqual(dia.styles, ["movie-dialogue", "movie-glow", "movie-retro"]); /* 7 Dec 2026: intended, + Retro film */ assert.deepEqual(lyr.styles, ["movie-lyric"]);
  assert.deepEqual(dia.options, ["look", "couple"]); assert.deepEqual(lyr.options, ["caption", "couple"]);
  assert.deepEqual(dia.moods, ["sensual", "sexy", "heartbreak"]);
  assert.deepEqual(lyr.moods, ["heartbreak", "sensual"], "Sexy + Song only is not offered (whoisjax is sad and longing)");
  assert.equal(lyr.needsWorker, "lyric"); assert.equal(dia.needsWorker, undefined);
  assert.deepEqual(E.CAPTIONS.map((c) => c.key), ["lyrics", "line", "none"]);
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
  no({ ...NEW, mood: "heartbreak" }, /^Dialogue scenes use Touch Me for Sensual and Heartbreak \(Luke's rule\)\.$/);
  no({ ...NEW, song: "touchme", mood: "sexy" }, /^Touch Me is heartbreak or sensual only, not sexy\.$/);
  assert.equal(v({ ...NEW, song: "touchme", mood: "heartbreak" }).mood, "heartbreak");
  no({ ...NEW, mood: "happy" }, /^Mood: Sensual, Sexy or Heartbreak\.$/);
  no({ ...NEW, mood: undefined }, /^Mood: Sensual, Sexy or Heartbreak\.$/, "the new page always says a mood");
  no({ ...NEW, genre: "comedy" }, /^Genre: Romance, Drama, Female power or Girl Power \(BR\)\.$/);
  no({ ...NEW, genre: "tv" }, /^Genre: Romance, Drama, Female power or Girl Power \(BR\)\.$/);
  no({ ...NEW, editStyle: "club" }, /^Edit style: Dialogue scene, Song only, Bad girl, Flow edit or Girl Power \(BR\)\.$/);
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
  no({ ...L, caption: "karaoke" }, /^Captions: Lyrics, One line or None\.$/, LYRIC_OK);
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
  no({ ...old, song: "loveyou", tone: "sensual" }, /^Dialogue scenes use Touch Me for Sensual and Heartbreak \(Luke's rule\)\.$/);
  assert.equal(v({ ...old, song: "loveyou", tone: "sensual", styles: ["movie-glow", "movie-card"] }).tone, "sensual", "not only dialogue scenes: the song's own moods");
  /* Mix stays Mix: the job carries songMoods (createJob), so the Mac alternates only within them */
  assert.equal(v({ ...old, song: "loveyou", tone: "" }).tone, "");
});

test("every job carries the song's moods and an empty notes list (old bodies too); the Mix job on Love You stores tone '' + songMoods", async () => {
  const store = memoryDesk();
  /* 5 Dec 2026 (style banks): the old body can't come through the route any more (no style: 400), so its job is made
     the way the route made it: E.validateJob (unchanged), then E.createJob */
  assert.equal((await make(store, { song: "loveyou", styles: ["movie-dialogue"], tone: "" })).s, 400);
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
  assert.equal(fresh.j.job.line, "Sexy · Romance · Dialogue scene · Couple only · Opus 5");
});

test("Make: Love You + Heartbreak is 400 and nothing is saved, by the new body and the old; Song only waits for the Mac's poll", async () => {
  const store = memoryDesk();
  /* 5 Dec 2026 (style banks): the new body comes through a style; the old body is checked on E.validateJob (the route
     refuses it for having no style); "nothing is saved" = no job (the made-up styles are the test's own) */
  const a = await make(store, { preset: await styled(store, HEARTBREAK), song: "loveyou" });
  /* 7 Dec 2026: intended, a Dialogue scene style says Luke's rule */
  assert.equal(a.s, 400); assert.deepEqual(a.j, { error: "Dialogue scenes use Touch Me for Sensual and Heartbreak (Luke's rule)." });
  assert.throws(() => E.validateJob({ song: "loveyou", styles: ["movie-dialogue"], tone: "heartbreak", n: 2 }, SONGS), /^EditsError: Love you is sensual or sexy only, not heartbreak\.$/);
  const b = await make(store, { song: "loveyou", styles: ["movie-dialogue"], tone: "heartbreak" });
  assert.equal(b.s, 400); assert.deepEqual(b.j, { error: "Pick which style you're filling first. (Reload HQ if you don't see the choice.)" });
  assert.deepEqual([...store._map.keys()].filter((k) => k !== "banks/presets.json"), []);
  const L = { preset: await styled(store, { mood: "heartbreak", genre: "romance", editStyle: "lyric", styles: ["movie-lyric"], caption: "lyrics" }), song: "touchme", n: 5 };
  const early = await make(store, L);
  assert.equal(early.s, 400); assert.deepEqual(early.j, { error: "Song only isn't ready on the Mac mini yet." });
  assert.equal((await poll(store, { styles: ["dialogue"] })).s, 200);
  assert.equal((await make(store, L)).s, 400, "a poll without lyric doesn't open it");
  assert.equal((await poll(store, { styles: ["dialogue", "lyric"] })).s, 200);
  const ok = await make(store, L);
  assert.equal(ok.s, 200, ok.text);
  assert.equal(ok.j.job.line, "Heartbreak · Romance · Song only · Lyrics · Couple only · Opus 5");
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
  assert.deepEqual(r.j.genres.map((g) => g.key), ["romance", "drama", "femalepower", "girlpowerbr"]);
  assert.deepEqual(r.j.editStyles.map((s) => s.key), ["dialogue", "lyric", "badgirl", "flow", "girlpower"]);
  assert.deepEqual(r.j.captions.map((c) => c.key), ["lyrics", "line", "none"]);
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
  const r = await status(store, { job: id, state: "rendering", done: 1, notes: [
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
  const fin = await status(store, { job: id, state: "done", done: 6, error: "Made 6 of 10: no unused romance film left tonight.", notes: [{ level: "red", text: "Made 6 of 10: no unused romance film left tonight." }] });
  assert.equal(fin.s, 200, fin.text);
  const late = await status(store, { job: id, notes: [{ level: "yellow", text: "Add films: romance is running out." }] });
  assert.equal(late.s, 200, late.text);
  const j = await store.get("jobs/" + id + ".json", { type: "json" });
  assert.equal(j.state, "done");
  assert.deepEqual(j.notes.map((n) => n.level + ":" + n.text), ["red:Made 6 of 10: no unused romance film left tonight.", "yellow:Add films: romance is running out."]);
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
  const short = E.jobView({ ...base, done: 6, error: "Made 6 of 10: no unused romance film left tonight", notes: [{ level: "red", text: "Made 6 of 10: no unused romance film left tonight.", at: 5 }, { level: "yellow", text: "Add films: romance is running out.", at: 5 }] });
  assert.deepEqual(short.notes.map((n) => n.level), ["red", "yellow"]);
  const checksShort = E.jobView({ ...base, done: 6, error: "Made 6 of 10: it failed its checks twice (x)", notes: [{ level: "red", text: "Made 6 of 10.", at: 5 }] });
  assert.equal(checksShort.notes.length, 1);
  /* a failed job already says its error in its words ("Failed: Refused: …"): the red note with the same words (a
     full stop either way) isn't said again; a different red note stays */
  const refused = E.jobView({ ...base, state: "failed", done: 0, error: "Refused: Love You is never heartbreak (sensual or sexy only).", notes: [{ level: "red", text: "Refused: Love You is never heartbreak (sensual or sexy only).", at: 5 }] });
  assert.match(refused.words, /^Failed: Refused: Love You is never heartbreak/);
  assert.deepEqual(refused.notes, []);
  const zero = E.jobView({ ...base, state: "failed", done: 0, error: "No romance film left tonight: made 0", notes: [{ level: "red", text: "No romance film left tonight: made 0.", at: 5 }, { level: "yellow", text: "Add films: romance is running out.", at: 5 }] });
  assert.deepEqual(zero.notes.map((n) => n.text), ["Add films: romance is running out."]);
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
  worker: { online: true, styles: ["dialogue"], library: { romance: { films: 14, freeTonight: 12 }, drama: { films: 6, freeTonight: 3 } } }, jobs: [] });

test("page: Make asks Mood first, then Song, Genre, Edit style, its options, How many, Made by; the Make bar names what's missing", () => {
  const { E: P } = page();
  const html = P.makeHtml(OV(), {});
  const at = (k) => html.indexOf('data-mksec="' + k + '"');
  const order = ["mood", "song", "genre", "style", "n", "model"].map(at);
  assert.ok(order.every((x) => x >= 0), JSON.stringify(order));
  assert.deepEqual(order.slice().sort((a, b) => a - b), order, "Mood before Song before Genre before Style");
  assert.match(html, /class="edbar"/);
  assert.match(html, />Pick a mood</);
  assert.doesNotMatch(html, /<select name="song"/, "songs are cards, not a dropdown");
  assert.doesNotMatch(html, /Mix/, "no Mix tile");
  assert.doesNotMatch(html, /TV shows|Comedy/);
  for (const m of ["Sensual", "Sexy", "Heartbreak"]) assert.match(html, new RegExp(">" + m + "<"));
});

test("page: a song that doesn't fit the mood stays visible but grey with its reason; one fitting song is picked for you", () => {
  const { E: P } = page();
  /* (Touch Me is picked for you and its section folds; opened again, the grey songs say why) */
  assert.match(P.makeHtml(OV(), { mood: "heartbreak" }), /data-mkopen="song"[^>]*>[\s\S]*?<b>Touch Me<\/b>/);
  const html = P.makeHtml(OV(), { mood: "heartbreak", open: "song" });
  assert.match(html, /aria-disabled="true"[^>]*data-mkwhy="loveyou"|data-mkwhy="loveyou"[^>]*aria-disabled="true"/);
  assert.match(html, /Love You · sensual or sexy only/);
  assert.match(html, /Me Dá Seu Body · no moods set yet/);
  const m = P.makeModel(OV(), { mood: "heartbreak" });
  assert.equal(m.song, "touchme", "only Touch Me fits Heartbreak: picked");
  assert.deepEqual(m.songs.map((s) => [s.slug, s.ok]), [["loveyou", false], ["medaseubody", false], ["touchme", true]]);
  const sexy = P.makeModel(OV(), { mood: "sexy" });
  assert.equal(sexy.song, "loveyou");
  const sens = P.makeModel(OV(), { mood: "sensual" });
  assert.equal(sens.song, "", "two fit Sensual: Luke picks");
  assert.equal(sens.missing, "Pick a song");
  /* a mood no Make-able song allows isn't shown */
  const ov = OV(); ov.songs = [{ slug: "touchme", title: "Touch Me" }];
  assert.deepEqual(P.makeModel(ov, {}).moods.map((x) => x.key), ["sensual", "heartbreak"]);
});

test("page: changing the mood clears a song that no longer fits and says so in amber (a swap to the only fit is said, never silent)", () => {
  const { E: P } = page();
  /* exactly one other song fits: it is picked and the amber line says so (review, 3 Dec 2026: it said "pick a song") */
  const mk = { mood: "sexy", song: "loveyou", genre: "romance", style: "dialogue" };
  P.pick(OV(), mk, "mood", "heartbreak");
  assert.equal(mk.song, "touchme");
  assert.equal(mk.warn, "Love You doesn't fit Heartbreak, so Touch Me is picked");
  assert.equal(P.makeModel(OV(), mk).song, "touchme");
  /* the song and the style both go: both reasons are said */
  const ov = OV(); ov.worker.styles = ["dialogue", "lyric"];
  const both = { mood: "heartbreak", song: "touchme", genre: "romance", style: "lyric" };
  P.pick(ov, both, "mood", "sexy");
  assert.equal(both.song, "loveyou"); assert.equal(both.style, "");
  assert.equal(both.warn, "Touch Me doesn't fit Sexy, so Love You is picked. Song only isn't made for a sexy mood, pick a style");
  /* two songs fit the new mood: cleared, Luke picks */
  const two = OV(); two.songMoods = { ...M.SONG_MOODS, medaseubody: ["sexy"] };
  const mk2 = { mood: "heartbreak", song: "touchme" };
  P.pick(two, mk2, "mood", "sexy");
  assert.equal(mk2.song, "");
  assert.equal(mk2.warn, "Touch Me doesn't fit Sexy, pick a song");
});

test("page (a11y): arrow keys in a choice group pick without folding it; an opened answered section has a close toggle (aria-expanded true)", () => {
  const { E: P } = page();
  /* by keys: the section stays open, so the next arrow press moves on */
  const mk = {};
  P.choose(OV(), mk, "mood", "sexy", true);
  assert.equal(mk.mood, "sexy"); assert.equal(mk.open, "mood");
  const html = P.makeHtml(OV(), mk);
  assert.match(html, /data-mksec="mood"><fieldset><legend[^>]*><button type="button" class="edsechead" data-mkopen="mood" aria-expanded="true"/);
  assert.match(html, /name="mood" value="heartbreak"/, "the other moods are still there");
  /* by tap: it folds as before */
  const tapped = {};
  P.choose(OV(), tapped, "mood", "sexy", false);
  assert.equal(tapped.open, "");
  assert.match(P.makeHtml(OV(), tapped), /data-mkopen="mood" aria-expanded="false"/);
  /* How many: a steady live region says the count (the redrawn <output> is not live) */
  const n = P.makeHtml(OV(), { mood: "sexy" });
  assert.doesNotMatch(n, /<output[^>]*aria-live="polite"/);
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
  /* the open-section toggle is drawn under the same selector, folded or open */
  assert.match(P.makeHtml(OV(), { mood: "sexy" }), /data-mkopen="mood"/);
  assert.match(P.makeHtml(OV(), { mood: "sexy", open: "mood" }), /data-mkopen="mood"/);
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

test("page: genre chips show films left tonight when fewer than twice How many; Song only says Coming soon until the Mac can make it, and isn't offered with Sexy", () => {
  const { E: P } = page();
  const html = P.makeHtml(OV(), { mood: "heartbreak", song: "touchme", n: 5 });
  assert.match(html, /3 films left tonight/);
  assert.doesNotMatch(html, /12 films left tonight/);
  const st = P.makeHtml(OV(), { mood: "heartbreak", song: "touchme", genre: "drama" });
  assert.match(st, /Dialogue scene/);
  assert.match(st, /Song only · lyric captions[\s\S]{0,400}Coming soon/);
  const m = P.makeModel(OV(), { mood: "heartbreak", song: "touchme", genre: "drama" });
  assert.deepEqual(m.styles.map((s) => [s.key, s.ok]), [["dialogue", true], ["lyric", false], ["flow", false]]);
  assert.match(st, /Flow edit · slow motion[\s\S]{0,400}Coming soon/);
  const ov = OV(); ov.worker.styles = ["dialogue", "lyric"];
  assert.deepEqual(P.makeModel(ov, { mood: "heartbreak", song: "touchme", genre: "drama" }).styles.map((s) => s.ok), [true, true, false]);
  ov.worker.styles = ["dialogue", "lyric", "flow"];
  assert.deepEqual(P.makeModel(ov, { mood: "heartbreak", song: "touchme", genre: "drama" }).styles.map((s) => s.ok), [true, true, true]);
  ov.worker.styles = ["dialogue", "lyric"];
  const sexy = P.makeModel(ov, { mood: "sexy", song: "loveyou", genre: "romance" });
  assert.equal(sexy.styles.find((s) => s.key === "lyric").ok, false);
  assert.match(sexy.styles.find((s) => s.key === "lyric").why, /sexy/);
});

test("page: the style's options (Look for Dialogue scene, Captions for Song only, Couple only for both); the body sent; the summary", () => {
  const { E: P } = page();
  const ov = OV(); ov.worker.styles = ["dialogue", "lyric"];
  const dia = P.makeHtml(ov, { mood: "sexy", song: "loveyou", genre: "romance", style: "dialogue" }); /* 7 Dec 2026: intended, Sexy (Luke's rule) */
  assert.match(dia, /name="look"/); assert.doesNotMatch(dia, /name="caption"/); assert.match(dia, /name="couple"/);
  const lyr = P.makeHtml(ov, { mood: "heartbreak", song: "touchme", genre: "drama", style: "lyric" });
  assert.match(lyr, /name="caption"/); assert.doesNotMatch(lyr, /name="look"/); assert.match(lyr, /name="couple"/);
  const mk = { mood: "heartbreak", song: "touchme", genre: "drama", style: "lyric", caption: "line", couple: false, n: 5, model: "fable5" };
  const m = P.makeModel(ov, mk);
  assert.equal(m.missing, "");
  assert.equal(m.summary, "5 · Touch Me · Heartbreak · Drama · Song only · One line");
  const body = P.makeBody(ov, mk);
  assert.deepEqual(JSON.parse(JSON.stringify(body)), { song: "touchme", mood: "heartbreak", genre: "drama", editStyle: "lyric", caption: "line", couple: false, n: 5, lang: "en", model: "fable5", styles: ["movie-lyric"], seconds: 31, tone: "heartbreak", footage: "all" });
  const d = P.makeBody(ov, { mood: "sexy", song: "loveyou", genre: "romance", style: "dialogue", look: "both" });
  assert.deepEqual(JSON.parse(JSON.stringify(d.styles)), ["movie-dialogue", "movie-glow"]);
  assert.equal(d.look, "both"); assert.equal("caption" in d, false); assert.equal(d.couple, true); assert.equal(d.n, 10);
  /* every answer the server checks is checked again there: the page is never the only guard */
  assert.doesNotThrow(() => E.validateJob(body, SONGS, LYRIC_OK));
  assert.doesNotThrow(() => E.validateJob(d, SONGS));
});

test("page: 'Same as last time' fills what still fits and drops what doesn't, with the amber line", () => {
  const { E: P } = page();
  const mk = P.fromLast(OV(), { mood: "heartbreak", song: "loveyou", genre: "romance", style: "lyric", caption: "lyrics", n: 7, model: "opus5" });
  assert.equal(mk.mood, "heartbreak");
  assert.equal(mk.song, "", "Love You doesn't fit Heartbreak any more");
  assert.equal(mk.style, "", "Song only isn't ready on this Mac");
  assert.equal(mk.n, 7);
  assert.match(mk.warn, /Love You doesn't fit Heartbreak/);
  assert.equal(P.fromLast(OV(), { mood: "happy", n: 999 }).mood, "");
  assert.equal(P.fromLast(OV(), { mood: "happy", n: 999 }).n, 50);
});

test("page: the Jobs card shows notes as a red or amber badge with its words (red first), with an accessible name", () => {
  const { E: P } = page();
  const ov = OV();
  ov.jobs = [E.jobView({ id: "jabc123", song: "touchme", n: 10, total: 10, done: 6, state: "done", styles: ["movie-lyric"], mood: "heartbreak", genre: "romance", editStyle: "lyric", caption: "lyrics", tone: "heartbreak", footage: "romance", couple: true,
    notes: [{ level: "yellow", text: "Add films: romance is running out.", at: 2 }, { level: "red", text: "Made 6 of 10: no unused romance film left tonight.", at: 1 }], createdAt: "2026-12-03T10:00:00.000Z" })];
  const html = P.jobsHtml(ov);
  assert.match(html, /class="ednotes"/);
  assert.match(html, /ednb red" role="img" aria-label="Problem"/);
  assert.match(html, /ednb yellow" role="img" aria-label="Suggestion"/);
  assert.ok(html.indexOf("Made 6 of 10") < html.indexOf("Add films"));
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
test("Female power + Bad girl: a 10 s stock job (footage stock, no couple), Sexy only (never Touch Me), only once the Mac says badgirl", () => {
  assert.deepEqual(v(BG, BAD_OK), { song: "loveyou", styles: ["stock-badgirl"], n: 3, lang: "en", seconds: 10, tone: "sexy", footage: "stock", model: "opus5", mood: "sexy", genre: "femalepower", editStyle: "badgirl" });
  /* 6 Dec 2026 (Luke): never Touch Me with these clips, "it's not sexy or badass" */
  assert.deepEqual(E.EDIT_STYLES.find((s) => s.key === "badgirl").moods, ["sexy"]);
  no({ ...BG, song: "touchme", mood: "heartbreak" }, /^Bad girl isn't made for a heartbreak mood\.$/, BAD_OK);
  no({ ...BG, song: "touchme", mood: "sensual" }, /^Bad girl isn't made for a sensual mood\.$/, BAD_OK);
  no({ ...BG, song: "touchme", mood: "sexy" }, /^Touch Me is heartbreak or sensual only, not sexy\.$/, BAD_OK);
  no({ ...BG, mood: "sensual" }, /^Bad girl isn't made for a sensual mood\.$/, BAD_OK);
  assert.equal("couple" in v({ ...BG, couple: false }, BAD_OK), false, "a stock edit has no film couple");
  assert.equal("caption" in v({ ...BG, caption: "line" }, BAD_OK), false, "the Mac writes the line");
  no({ ...BG, mood: "heartbreak" }, /^Love you is sensual or sexy only, not heartbreak\.$/, BAD_OK);
  no(BG, /^Bad girl isn't ready on the Mac mini yet\.$/);
  no(BG, /^Bad girl isn't ready on the Mac mini yet\.$/, LYRIC_OK);
  no({ ...BG, genre: "romance" }, /^Bad girl doesn't apply to Romance\.$/, BAD_OK);
  no({ ...BG, editStyle: "dialogue" }, /^Dialogue scene doesn't apply to Female power\.$/, BAD_OK);
  no({ ...BG, styles: ["movie-lyric"] }, /isn't part of Bad girl/, BAD_OK);
  /* an old page can't ask for it */
  no({ song: "loveyou", styles: ["stock-badgirl"], n: 2 }, /^Bad girl needs the new Make page: reload HQ\.$/);
  /* the job card */
  const j = { ...v(BG, BAD_OK), for: "mac" };
  assert.equal(E.jobLine(j), "Sexy · Female power · Bad girl · Opus 5");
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
  no({ ...FL, genre: "femalepower" }, /^Flow edit doesn't apply to Female power\.$/, FLOW_OK);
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
