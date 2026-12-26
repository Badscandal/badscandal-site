import {requestCut} from "./direct-fixture.mjs";
/* Social Farm › Edits (25 Nov 2026): netlify/lib/edits.mjs, netlify/lib/gdrive.mjs, netlify/functions/edits.mjs.
   Drive is a fake (never Google); the Blob store is the in-memory desk. Every name and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import * as E from "../netlify/lib/edits.mjs";
import { DriveError, accessToken, drive, forgetTokens, parseRange } from "../netlify/lib/gdrive.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-11-25T15:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PEM = privateKey.export({ type: "pkcs8", format: "pem" });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: PEM });
const ORIGIN = "https://badscandal.com";

const F = { main: "fileMAIN000001", prev: "filePREV000001", json: "fileJSON000001", main2: "fileMAIN000002", prev2: "filePREV000002" };
const RECIPE = { id: "a1", song: "touchme", style: "movie-card", variant: "serif", grade: "warm-film", hook: { id: "let-go", text: "made-up caption" }, clips: ["m1", "m2"], shots: [{ secret: "x" }], path: "/Users/someone/x.mp4" };

function fakeDrive({ files, recipe = RECIPE, folders } = {}) {
  const map = { "1 Review": "REVIEWFOLDER01", "0 Songs": "SONGSFOLDER001", "0 Clips/Movies": "MOVIESFOLDER01", ...(folders || {}) };
  const calls = { moves: [], made: [], streams: [], reads: 0 };
  files = files || [
    { id: F.main, name: "touchme__movie-card__a1.mp4", size: "9000000", createdTime: "2026-11-25T14:00:00Z" },
    { id: F.prev, name: "touchme__movie-card__a1.preview.mp4", size: "1500000", createdTime: "2026-11-25T14:00:00Z" },
    { id: F.json, name: "touchme__movie-card__a1.json", size: "900", createdTime: "2026-11-25T14:00:00Z" },
    { id: F.main2, name: "touchme__vibe-wall__b2.mp4", size: "8000000", createdTime: "2026-11-25T14:30:00Z" },
    { id: F.prev2, name: "touchme__vibe-wall__b2.preview.mp4", size: "1200000", createdTime: "2026-11-25T14:30:00Z" },
  ];
  return {
    calls,
    async path(root, p, make) { if (map[p]) return map[p]; if (!make) return null; calls.made.push(p); return (map[p] = "MADE" + calls.made.length + "FOLDER0"); },
    async list(id) { return id === map["1 Review"] ? files : id === map["0 Clips/Movies"] ? [{ id: "film1", name: "A Film.mkv" }] : []; },
    async folders(id) { return id === map["0 Songs"] ? [{ id: "FOLDERTOUCHME1", name: "touchme" }, { id: "FOLDERNOTIME01", name: "medaseubody" }] : []; },
    async named(ids, name) { return name === "timings.json" && ids.includes("FOLDERTOUCHME1") ? [{ id: "timings1", parents: ["FOLDERTOUCHME1"] }] : []; },
    async move(f, to, from) { calls.moves.push([f, to, from]); },
    async readJSON() { calls.reads++; return { ...recipe }; },
    async stream(id, s, e) { calls.streams.push([id, s, e]); return new Response("x".repeat(e - s + 1)); },
  };
}

/* 5 Dec 2026 (style banks): every new job belongs to a style; a made-up one, put straight in the store */
const PRESET = { id: "ptest00001", family: "movie", name: "Test style", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false };
const seedPreset = (store) => store.setJSON("banks/presets.json", [PRESET]);
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER, ...o })[k];
/* 6 Dec 2026 (HQ email logins, A1b; intended change): the login check reads the people list for the old two-part owner cookie too, so the handler gets its own admin-auth store (an empty one: email logins only is off) */
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, cookie = true, origin = ORIGIN, headers = {}, env, drv, store, fetchImpl, stats } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW));
  if (origin && method === "POST") h.origin = origin;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: drv, now: () => NOW, fetch: fetchImpl || (() => { throw new Error("no network in tests"); }), stats: () => stats || memoryDesk() });
  const text = res.status === 206 || (res.headers.get("content-type") || "").startsWith("video") ? await res.text() : await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text, res };
}

/* ---------- making a job ---------- */
test("a job is checked: a song with timings, known styles, 1-50, en/pt/es, 15 or 31 s", () => {
  /* 26 Nov 2026: every job now also carries tone ("" = Mix) and footage ("all" = everything) for the dialogue scenes */
  const ok = E.validateJob({ song: "touchme", styles: ["vibe-wall", "movie-card", "vibe-wall"], n: 12, lang: "pt", seconds: 31 }, ["touchme"]);
  assert.deepEqual(ok.job, { song: "touchme", styles: ["vibe-wall", "movie-card"], n: 12, lang: "pt", seconds: 31, tone: "", footage: "all", model: "opus5" });
  /* 2 Dec 2026: every job also carries `model` (Made by, the Mac mini; Opus 5 when not said). Intended. */
  assert.deepEqual(E.validateJob({ song: "touchme", styles: "vibe-bigword", n: 1 }, ["touchme"]).job, { song: "touchme", styles: ["vibe-bigword"], n: 1, lang: "en", seconds: 15, tone: "", footage: "all", model: "opus5" });
  const no = (b, re) => assert.throws(() => E.validateJob(b, ["touchme"]), (e) => e instanceof E.EditsError && re.test(e.message));
  no({ song: "medaseubody", styles: ["vibe-wall"], n: 2 }, /no timings yet/);
  no({ song: "", styles: ["vibe-wall"], n: 2 }, /Pick a song/);
  no({ song: "touchme", styles: [], n: 2 }, /at least one style/);
  no({ song: "touchme", styles: ["tiktok-dance"], n: 2 }, /Unknown style: tiktok-dance/);
  for (const n of [0, 51, 1.5, "ten", null]) no({ song: "touchme", styles: ["vibe-wall"], n }, /from 1 to 50/);
  no({ song: "touchme", styles: ["vibe-wall"], n: 2, lang: "fr" }, /Language/);
  no({ song: "touchme", styles: ["vibe-wall"], n: 2, seconds: 20 }, /15 or 31/);
  assert.equal(E.estimateMinutes(10, 15), 9);
  assert.equal(E.estimateMinutes(10, 31), 14);
});

/* ---------- the dialogue scene style (26 Nov 2026): tone, footage, its own length ---------- */
test("tone is Mix, Heartbreak or Sensual and footage is Romance films, TV shows or Everything; anything else is a plain sentence", () => {
  const job = (o) => E.validateJob({ song: "touchme", styles: ["movie-dialogue"], n: 4, ...o }, ["touchme"]).job;
  assert.equal(job({ tone: "heartbreak" }).tone, "heartbreak");
  assert.equal(job({ tone: "sensual" }).tone, "sensual");
  for (const mix of ["", null, undefined]) assert.equal(job({ tone: mix }).tone, "", "no tone = Mix, which alternates");
  assert.equal(job({ footage: "romance" }).footage, "romance");
  assert.equal(job({ footage: "tv" }).footage, "tv");
  assert.equal(job({ footage: "all" }).footage, "all");
  for (const any of ["", null, undefined]) assert.equal(job({ footage: any }).footage, "all", "no footage = everything");
  const no = (b, re) => assert.throws(() => E.validateJob({ song: "touchme", styles: ["movie-dialogue"], n: 4, ...b }, ["touchme"]), (e) => e instanceof E.EditsError && re.test(e.message));
  for (const tone of ["happy", "Heartbreak", "mix", 3, ["sensual"]]) no({ tone }, /^Tone: Mix, Heartbreak or Sensual\.$/);
  for (const footage of ["movies", "Romance Movies", "TV SHOWS", 1, {}]) no({ footage }, /^Footage: Romance films, TV shows or Everything\.$/);
  /* a wrong value is refused even where it wouldn't be used */
  no({ styles: ["vibe-wall"], tone: "angry" }, /^Tone:/);
  /* tone only means something for dialogue scenes, footage for dialogue scenes and movie cards */
  const vibe = E.validateJob({ song: "touchme", styles: ["vibe-wall"], n: 2, tone: "sensual", footage: "tv" }, ["touchme"]).job;
  assert.equal(vibe.tone, "");
  assert.equal(vibe.footage, "all");
  const card = E.validateJob({ song: "touchme", styles: ["movie-card"], n: 2, tone: "sensual", footage: "tv" }, ["touchme"]).job;
  assert.equal(card.tone, "");
  assert.equal(card.footage, "tv");
  /* 2 Dec 2026: + model (Made by; Opus 5 when not said). Intended. */
  assert.deepEqual(job({ tone: "sensual", footage: "tv", lang: "pt" }), { song: "touchme", styles: ["movie-dialogue"], n: 4, lang: "pt", seconds: 31, tone: "sensual", footage: "tv", couple: true, model: "opus5" });
  assert.deepEqual(E.STYLES.find((s) => s.key === "movie-dialogue"), { key: "movie-dialogue", label: "Dialogue scene", hint: "one film scene, then the song comes in under it" });
  assert.deepEqual(E.TONES.map((t) => [t.key, t.label]), [["", "Mix"], ["heartbreak", "Heartbreak"], ["sensual", "Sensual"]]);
  assert.deepEqual(E.FOOTAGE.map((f) => [f.key, f.label]), [["romance", "Romance films"], ["tv", "TV shows"], ["all", "Everything"]]);
});

test("the scene sets the length: a dialogue-only job is 31 s whatever was picked, and the estimate counts it as 31 s", () => {
  const job = (o) => E.validateJob({ song: "touchme", n: 10, ...o }, ["touchme"]).job;
  assert.equal(job({ styles: ["movie-dialogue"] }).seconds, 31);
  assert.equal(job({ styles: ["movie-dialogue"], seconds: 15 }).seconds, 31);
  assert.equal(job({ styles: ["movie-dialogue"], seconds: 31 }).seconds, 31);
  /* with other styles too, the length picked is for those; the dialogue scenes stay about 30 s */
  assert.equal(job({ styles: ["movie-dialogue", "vibe-wall"], seconds: 15 }).seconds, 15);
  assert.equal(job({ styles: ["vibe-wall"] }).seconds, 15);
  assert.throws(() => job({ styles: ["movie-dialogue"], seconds: 20 }), /15 or 31/);
  assert.equal(E.estimateMinutes(10, 15, ["movie-dialogue"]), E.estimateMinutes(10, 31), "a dialogue scene costs what a 31 s edit costs");
  assert.equal(E.estimateMinutes(10, 15, ["movie-dialogue"]), 14);
  assert.equal(E.estimateMinutes(10, 15, ["movie-dialogue", "vibe-wall"]), 12, "half the edits at 31 s, half at 15 s");
  assert.equal(E.estimateMinutes(10, 15, ["vibe-wall"]), 9);
  assert.equal(E.estimateMinutes(10, 15), 9, "the old two-argument call is unchanged");
});

test("the job card says the style, the tone and the footage in words", async () => {
  const base = { song: "touchme", n: 4, lang: "en", seconds: 31, state: "waiting" };
  assert.equal(E.jobLine({ ...base, styles: ["movie-dialogue"], tone: "heartbreak", footage: "romance" }), "Dialogue scene · Heartbreak · Romance films");
  assert.equal(E.jobLine({ ...base, styles: ["movie-dialogue"], tone: "sensual", footage: "tv" }), "Dialogue scene · Sensual · TV shows");
  assert.equal(E.jobLine({ ...base, styles: ["movie-dialogue"], tone: "", footage: "all" }), "Dialogue scene", "Mix and Everything are the defaults: not said");
  assert.equal(E.jobLine({ ...base, styles: ["vibe-wall", "movie-card"], tone: "", footage: "tv" }), "Wall, Movie card · TV shows");
  assert.equal(E.jobLine({ ...base, styles: ["vibe-bigword"] }), "Big word", "a job from before 26 Nov has no tone or footage");
  /* 5 Dec 2026 (style banks): POST jobs needs a style now, so the old page's body (styles, tone, footage) is checked on
     E.validateJob itself (pure and unchanged), and the route says the old body without a style is a 400 */
  const old = E.validateJob({ song: "touchme", styles: ["movie-dialogue"], n: 3, seconds: 15, tone: "heartbreak", footage: "romance" }, ["touchme"]).job;
  assert.equal(old.seconds, 31);
  assert.equal(old.tone, "heartbreak");
  assert.equal(old.footage, "romance");
  assert.equal(E.jobLine(old), "Dialogue scene · Heartbreak · Romance films");
  assert.throws(() => E.validateJob({ song: "touchme", styles: ["movie-dialogue"], n: 3, tone: "angry" }, ["touchme"]), /^EditsError: Tone: Mix, Heartbreak or Sensual\.$/);
  const store = memoryDesk(), drv = fakeDrive();
  /* 7 Dec 2026 (Make rework): intended change, POST jobs needs no style any more: the old body is taken as it is (its
     own store here, so the list below holds only the style's job) and the job is stamped with its group */
  const taken = await call("/api/edits/jobs", { method: "POST", body: { song: "touchme", styles: ["movie-dialogue"], n: 3, seconds: 15, tone: "heartbreak", footage: "romance" }, store: memoryDesk(), drv });
  assert.equal(taken.s,409,"no new cloud job from an outdated Make screen");
  /* the stored job, the list and the answer to POST all carry the line (a job made from a style) */
  await seedPreset(store);
  const r = await call("/api/edits/jobs", { method: "POST", body:requestCut({preset:PRESET.id,song:"touchme",n:3}),store,drv,env:envOf({EDITS_WORKER_MODE:"mac"}) });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.job.seconds, 31);
  assert.equal(r.j.job.tone, "heartbreak");
  assert.equal(r.j.job.footage, "romance");
  assert.equal(r.j.job.minutes,null);
  assert.equal(r.j.job.line, "Heartbreak · Romance · Dialogue scene · Couple only · Codex");
  const kept = await store.get("jobs/" + r.j.job.id + ".json", { type: "json" });
  assert.equal(kept.tone, "heartbreak");
  assert.equal(kept.footage, "romance");
  assert.equal(kept.presetId, PRESET.id);
  assert.equal(kept.line, undefined, "the words are made when listed, not stored");
  const list = await call("/api/edits/jobs", { store, drv });
  assert.equal(list.j.jobs[0].line, "Heartbreak · Romance · Dialogue scene · Couple only · Codex");
});

test("a dialogue recipe reads well on the review card and keeps its tone and film, never the lines", () => {
  const raw = {
    id: "c3", song: "touchme", style: "movie-dialogue", layout: "card", lang: "en", tone: "heartbreak", seconds: 31, variant: null, grade: "night-blue",
    scene: "the-notebook-2004-1/s003", film: "the-notebook-2004-1", film_start: 4123.5, hook: { id: "quote", text: "made-up line" }, clips: ["the-notebook-2004-1/s003"],
    land_line: "a made-up lyric", dialogue: ["made-up film line one", "made-up film line two"], shots: [{ t0: 0, t1: 3, src: "x" }],
  };
  const r = E.cleanRecipe(raw);
  assert.equal(r.tone, "heartbreak");
  assert.equal(r.film, "the-notebook-2004-1");
  assert.equal(r.scene, "the-notebook-2004-1/s003");
  for (const k of ["land_line", "dialogue", "shots", "variant"]) assert.equal(r[k], undefined, k + " is not kept (lyrics and film lines stay in Drive)");
  /* 28 Nov 2026 (Luke: simpler): a dialogue card says just the film and the tone */
  assert.equal(E.recipeLine(r), "The Notebook (2004) · Heartbreak");
  assert.equal(E.recipeLine({ ...r, tone: "sensual", film: "one-tree-hill-s08e04-we-all-fall-down", hook: { id: "late-night", text: "x" } }), "One Tree Hill S08E04 · Sensual");
  assert.equal(E.filmWords("the-notebook-2004-1"), "The Notebook (2004)");
  assert.equal(E.filmWords("titanic-1997-1080"), "Titanic (1997)");
  assert.equal(E.filmWords("la-la-land"), "La La Land");
  assert.equal(E.filmWords("storyblocks"), "AI footage");   // 7 Dec 2026: Female power (English) footage is AI now
  assert.equal(E.filmWords("gossip-girl-s01e01-pilot"), "Gossip Girl S01E01");
  assert.equal(E.filmWords("me-before-you-2016"), "Me Before You (2016)");
  assert.equal(E.filmWords("a-walk-to-remember-2002"), "A Walk to Remember (2002)");
  assert.equal(E.filmWords(""), "");
  /* the movie card's line is unchanged */
  assert.equal(E.recipeLine(E.cleanRecipe(RECIPE)), "touchme · Movie card (serif) · hook let-go · warm-film · 2 clips");
});

test("POST jobs waits for Codex on the Mac", async () => {
  /* 5 Dec 2026 (style banks): through a style (POST jobs needs one); it was the old body with styles movie-card */
  const store = memoryDesk(), drv = fakeDrive();
  await seedPreset(store);
  const r = await call("/api/edits/jobs", { method: "POST", body:requestCut({preset:PRESET.id,song:"touchme",n:3}),store,drv,env:envOf({EDITS_WORKER_MODE:"mac"}) });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.job.state, "waiting");
  assert.equal(r.j.job.words, "Waiting for Codex and After Effects");
  const kept = await store.get("jobs/" + r.j.job.id + ".json", { type: "json" });
  assert.equal(kept.total, 3);
  const bad = await call("/api/edits/jobs", { method: "POST", body:requestCut({preset:PRESET.id,song:"medaseubody",n:3}),store,drv,env:envOf({EDITS_WORKER_MODE:"mac"}) });
  assert.equal(bad.s, 400);
  assert.match(bad.j.error, /no timings yet/);
  const list = await call("/api/edits/jobs", { store, drv });
  assert.equal(list.j.jobs.length, 1);
});

test("configured Cloud Run cannot receive a request for a movie", async () => {
  forgetTokens();
  const store = memoryDesk(), drv = fakeDrive(), asked = [];
  const fetchImpl = async (url, init) => {
    asked.push({ url: String(url), body: init && init.body ? String(init.body) : "" });
    if (String(url).includes("oauth2")) return Response.json({ access_token: "made-up-access", expires_in: 3600 });
    return Response.json({ name: "operation" });
  };
  const env = envOf({ EDITS_GCP_PROJECT: "made-up-project", EDITS_REGION: "europe-west1", EDITS_JOB_NAME: "edits-worker" });
  /* 5 Dec 2026 (style banks): through a style (POST jobs needs one); it was the old body with styles vibe-wall */
  await seedPreset(store);
  const r = await call("/api/edits/jobs", { method: "POST", body: { preset: PRESET.id, song: "touchme", n: 2 }, store, drv, env, fetchImpl });
  assert.equal(r.s,409);
  assert.deepEqual(asked,[]);
  assert.equal((await store.list({prefix:"jobs/"})).blobs.length,0);
});

/* ---------- the login ---------- */
test("401 without the login, on every one of Luke's routes", async () => {
  for (const [path, method] of [["/api/edits/overview", "GET"], ["/api/edits/review", "GET"], ["/api/edits/jobs", "POST"], ["/api/edits/decide", "POST"], ["/api/edits/undo", "POST"], [`/api/edits/preview/${F.prev}`, "GET"], ["/api/edits/stock", "GET"], ["/api/edits/scores", "GET"], ["/api/edits/overview?sample=1", "GET"]]) {
    const drv = fakeDrive();
    const r = await call(path, { method, cookie: false, body: method === "POST" ? {} : undefined, store: memoryDesk(), drv });
    assert.equal(r.s, 401, path);
    assert.equal(drv.calls.moves.length + drv.calls.streams.length, 0);
  }
  const wrongSite = await call("/api/edits/decide", { method: "POST", origin: "https://example.com", body: { id: "x", choice: "approve" }, store: memoryDesk(), drv: fakeDrive() });
  assert.equal(wrongSite.s, 403);
  const noOrigin = await call("/api/edits/decide", { method: "POST", origin: "", body: { id: "x", choice: "approve" }, store: memoryDesk(), drv: fakeDrive() });
  assert.equal(noOrigin.s, 403);
});

/* ---------- the worker's token ---------- */
test("the worker token: 404 when unset, 401 when wrong, constant-time check, then the job and its results", async () => {
  const store = memoryDesk();
  const unset = await call("/api/edits/status?job=jabc1234", { cookie: false, env: envOf({ EDITS_WORKER_TOKEN: "" }), store, headers: { authorization: "Bearer " + WORKER } });
  assert.equal(unset.s, 404);
  const wrong = await call("/api/edits/status?job=jabc1234", { cookie: false, store, headers: { authorization: "Bearer nope" } });
  assert.equal(wrong.s, 401);
  const cookieOnly = await call("/api/edits/status?job=jabc1234", { cookie: true, store });
  assert.equal(cookieOnly.s, 401, "Luke's login is not the worker");
  assert.equal(E.workerOk("Bearer " + WORKER, WORKER), true);
  assert.equal(E.workerOk(WORKER, WORKER), true);
  assert.equal(E.workerOk("Bearer " + WORKER + "x", WORKER), false);
  assert.equal(E.workerOk("", WORKER), false);
  assert.equal(E.workerOk("Bearer x", ""), false);
  assert.match(readFileSync(new URL("../netlify/lib/edits.mjs", import.meta.url), "utf8"), /sameString\(h\(given\), h\(token\)\)/);

  const job = await E.createJob(store, { song: "touchme", styles: ["vibe-wall"], n: 2, lang: "en", seconds: 15 }, NOW);
  const auth = { authorization: "Bearer " + WORKER };
  const got = await call("/api/edits/status?job=" + job.id, { cookie: false, store, headers: auth });
  assert.equal(got.s, 200);
  assert.equal(got.j.job.song, "touchme");
  const post = await call("/api/edits/status", { method: "POST", cookie: false, origin: "", store, headers: auth, body: {
    job: job.id, state: "rendering", done: 1,
    edits: [{ name: "touchme__vibe-wall__b2", file: F.main2, preview: F.prev2, recipe: RECIPE }, { name: "../evil", file: "x" }],
    stock: { songs: { touchme: { vibe: 40, "movie-card": 12 } }, filmsWaiting: 1 },
  } });
  assert.equal(post.s, 200, post.text);
  assert.equal(post.j.saved, 1);
  assert.equal(post.j.job.words, "Rendering 1 of 2");
  const rec = await store.get("edit/touchme__vibe-wall__b2.json", { type: "json" });
  assert.equal(rec.recipe.style, "movie-card");
  assert.equal(rec.recipe.path, undefined, "only known recipe fields are kept");
  assert.equal(rec.recipe.shots, undefined);
  const unknown = await call("/api/edits/status", { method: "POST", cookie: false, store, headers: auth, body: { job: "jnothere99", state: "done" } });
  assert.equal(unknown.s, 404);
});

/* ---------- review, approve, reject, undo ---------- */
test("the review list groups the three files, reads a recipe once, and is newest first", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const r = await call("/api/edits/review", { store, drv });
  assert.equal(r.s, 200);
  assert.deepEqual(r.j.items.map((i) => i.id), ["touchme__vibe-wall__b2", "touchme__movie-card__a1"]);
  const a = r.j.items[1];
  assert.equal(a.preview.id, F.prev);
  assert.equal(a.line, "touchme · Movie card (serif) · hook let-go · warm-film · 2 clips");
  assert.equal(a.recipe.path, undefined);
  assert.equal(r.j.items[0].line, "Recipe not read yet", "no .json and the worker hasn't said");
  await call("/api/edits/review", { store, drv });
  assert.equal(drv.calls.reads, 1, "the recipe is kept after the first read");
});

/* 27 Nov 2026, Luke: "in the approved folder i don't want any preview ... just the final version". Only the
   video goes to 2 Approved/<song>/; its preview and recipe go to 8 Machine files/approved/<song>/. */
test("approve puts only the video in 2 Approved/<song>/ and the machine's files in 8 Machine files; undo puts each back", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const r = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "approve" }, store, drv });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(drv.calls.made, ["2 Approved/touchme", "8 Machine files/approved/touchme"]);
  const to = "MADE1FOLDER0", side = "MADE2FOLDER0";
  assert.deepEqual(drv.calls.moves, [[F.main, to, "REVIEWFOLDER01"], [F.prev, side, "REVIEWFOLDER01"], [F.json, side, "REVIEWFOLDER01"]]);
  const again = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "reject", note: "the clip is weak" }, store, drv });
  assert.equal(again.s, 409);
  assert.match(again.j.error, /Already approved/);
  const log = await store.get("log/2026-11.json", { type: "json" });
  assert.equal(log.length, 1);
  assert.equal(log[0].style, "movie-card");

  const u = await call("/api/edits/undo", { method: "POST", body: { id: "touchme__movie-card__a1" }, store, drv });
  assert.equal(u.s, 200, u.text);
  assert.deepEqual(drv.calls.moves.slice(3), [[F.main, "REVIEWFOLDER01", to], [F.prev, "REVIEWFOLDER01", side], [F.json, "REVIEWFOLDER01", side]]);
  assert.deepEqual(await store.get("log/2026-11.json", { type: "json" }), []);
  assert.equal(await store.get("decision/touchme__movie-card__a1.json"), null);
});

test("undo of a decision saved before 27 Nov (all files in one folder) still works", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  await store.setJSON("decision/touchme__movie-card__a1.json", { id: "touchme__movie-card__a1", choice: "approve", at: NOW - 1000, from: "REVIEWFOLDER01", to: "OLDFOLDER0001", files: [F.main, F.prev, F.json] });
  const u = await call("/api/edits/undo", { method: "POST", body: { id: "touchme__movie-card__a1" }, store, drv });
  assert.equal(u.s, 200, u.text);
  assert.deepEqual(drv.calls.moves, [[F.main, "REVIEWFOLDER01", "OLDFOLDER0001"], [F.prev, "REVIEWFOLDER01", "OLDFOLDER0001"], [F.json, "REVIEWFOLDER01", "OLDFOLDER0001"]]);
});

/* 2 Dec 2026 (Luke): "remove all the options for why we reject it we must only type why". A reject carries his words. */
test("reject needs Luke's words and moves to 9 Rejected/; undo after 10 minutes is refused", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const no = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "reject" }, store, drv });
  assert.equal(no.s, 400);
  assert.match(no.j.error, /^Say why you're rejecting it/);
  assert.doesNotMatch(no.j.error, /wrong timing|weak clip|off-vibe/i, "no preset list in the answer");
  assert.equal(drv.calls.moves.length, 0);
  const r = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "reject", note: "the words at 0:08 are too small to read" }, store, drv });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(drv.calls.made, ["9 Rejected"]);
  assert.ok(drv.calls.moves.every((m) => m[1] === "MADE1FOLDER0" && m[2] === "REVIEWFOLDER01"));
  const late = await handleEdits(new Request(ORIGIN + "/api/edits/undo", { method: "POST", headers: { origin: ORIGIN, cookie: "__Host-bs_admin=" + (await makeSession(ADMIN, NOW)) }, body: JSON.stringify({ id: "touchme__movie-card__a1" }) }),
    { env: envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: drv, now: () => NOW + E.UNDO_MS + 1000 });
  assert.equal(late.status, 409);
  const gone = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__nothere__z9", choice: "approve" }, store, drv });
  assert.equal(gone.s, 404);
});

test("a Drive failure part way puts the moved files back and frees the decision", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  let n = 0;
  const move = drv.move;
  drv.move = async (f, to, from) => { if (++n === 2) throw new DriveError("Google Drive didn't answer in time"); return move(f, to, from); };
  const r = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "approve" }, store, drv });
  assert.equal(r.s, 502);
  assert.equal(r.j.error, "Google Drive didn't answer in time");
  assert.deepEqual(drv.calls.moves.at(-1), [F.main, "REVIEWFOLDER01", "MADE1FOLDER0"]);
  assert.equal(await store.get("decision/touchme__movie-card__a1.json"), null);
});

/* ---------- previews ---------- */
test("Range: one range, open ends capped, suffix ranges, impossible ranges refused", () => {
  assert.deepEqual(parseRange("bytes=0-1", 1000), { start: 0, end: 1, partial: true });
  assert.deepEqual(parseRange("bytes=100-", 1000), { start: 100, end: 999, partial: true });
  assert.deepEqual(parseRange("bytes=-100", 1000), { start: 900, end: 999, partial: true });
  assert.deepEqual(parseRange("bytes=0-5000", 1000), { start: 0, end: 999, partial: true });
  assert.deepEqual(parseRange(null, 1000), { start: 0, end: 999, partial: false });
  assert.deepEqual(parseRange(null, 10, 4), { start: 0, end: 3, partial: true });
  assert.deepEqual(parseRange("bytes=0-", 10, 4), { start: 0, end: 3, partial: true });
  for (const bad of ["bytes=1000-", "bytes=5-2", "bytes=-0", "bytes=-", "bytes=0-1,5-6", "items=0-1", "bytes=a-b"]) assert.equal(parseRange(bad, 1000), null, bad);
  assert.equal(parseRange("bytes=0-1", 0), null);
});

test("the preview route streams only previews in the review list, with Range and a private cache", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const r = await call(`/api/edits/preview/${F.prev}`, { headers: { range: "bytes=0-9" }, store, drv });
  assert.equal(r.s, 206);
  assert.equal(r.res.headers.get("content-range"), "bytes 0-9/1500000");
  assert.equal(r.res.headers.get("accept-ranges"), "bytes");
  assert.equal(r.res.headers.get("cache-control"), "private, max-age=300");
  assert.equal(r.res.headers.get("content-type"), "video/mp4");
  assert.equal(r.text.length, 10);
  for (const id of [F.main, F.json, "someoneElsesFile01", "../../etc"]) {
    const no = await call("/api/edits/preview/" + id, { store, drv });
    assert.equal(no.s, 404, id);
  }
  assert.deepEqual(drv.calls.streams, [[F.prev, 0, 9]]);
  const bad = await call(`/api/edits/preview/${F.prev}`, { headers: { range: "bytes=9999999-" }, store, drv });
  assert.equal(bad.s, 416);
});

/* ---------- sample, setup, stock, scores ---------- */
test("sample mode never calls Google, never opens the store and never saves", async () => {
  let fetched = 0, opened = 0;
  const fetchImpl = async () => { fetched++; throw new Error("no"); };
  const trap = new Proxy({}, { get() { opened++; return () => { throw new Error("store opened"); }; } });
  const drv = new Proxy({}, { get() { opened++; return () => { throw new Error("drive used"); }; } });
  for (const p of ["overview", "jobs", "review", "stock", "scores"]) {
    const r = await call("/api/edits/" + p + "?sample=1", { store: trap, drv, fetchImpl });
    assert.equal(r.s, 200, p);
    assert.equal(r.j.sample || r.j.jobs ? true : false, true, p);
  }
  const post = await call("/api/edits/decide?sample=1", { method: "POST", body: { id: "x", choice: "approve" }, store: trap, drv, fetchImpl });
  assert.equal(post.j.ok, false);
  assert.match(post.j.error, /nothing is saved/);
  assert.equal(fetched, 0);
  assert.equal(opened, 0);
});

test("without the Drive folder set, HQ says so instead of failing", async () => {
  const r = await call("/api/edits/overview", { env: envOf({ EDITS_DRIVE_FOLDER_ID: "" }), store: memoryDesk() });
  assert.equal(r.s, 200);
  assert.equal(r.j.drive.ok, false);
  assert.match(r.j.drive.why, /EDITS_DRIVE_FOLDER_ID/);
  const rev = await call("/api/edits/review", { env: envOf({ EDITS_DRIVE_FOLDER_ID: "" }), store: memoryDesk() });
  assert.equal(rev.s, 503);
  const ov = await call("/api/edits/overview", { store: memoryDesk(), drv: fakeDrive() });
  assert.deepEqual(ov.j.songs, [{ slug: "touchme", title: "Touch Me" }]);
  assert.equal(ov.j.styles.length, 13); /* 19 Dec 2026: - Female power (Brazil) (gp-line is gone); 11 Dec 2026: + Her photos & videos (hj-photo);  7 Dec 2026: + Retro film (movie-retro); 6 Dec: + Girl Power (gp-line); 26 Nov 2026: Dialogue scene added (it was 5); 30 Nov: Full screen; 3 Dec: Song only (movie-lyric); 5 Dec: Female power (English) (stock-badgirl); 6 Dec: Flow edit (movie-flow) */
  assert.deepEqual(ov.j.tones.map((t) => t.label), ["Mix", "Heartbreak", "Sensual"]);
  assert.deepEqual(ov.j.footage.map((f) => f.label), ["Romance films", "TV shows", "Everything"]);
});

test("stock warns under 30 unused clips; scores count approvals and taps per farm page", async () => {
  const v = E.stockView({ at: NOW, songs: { touchme: { vibe: 80, "movie-card": 12 } } }, [{ slug: "touchme", title: "Touch Me" }, { slug: "loveyou", title: "Love you" }], 2);
  assert.equal(v.songs[0].warn, "Touch Me has 12 unused for movie-card: add footage");
  assert.equal(v.songs[1].per, null);
  assert.equal(v.filmsWaiting, 2);
  const s = E.scoresView(
    [{ choice: "approve", style: "vibe-wall", variant: "plain", hook: "our-song", grade: "red" }, { choice: "reject", reason: "timing", style: "vibe-wall", hook: "our-song", grade: "red" }],
    [{ src: "edits", type: "view", content: "pagea", page: "touchme" }, { src: "edits", type: "click", target: "spotify", content: "pagea", page: "touchme" }, { src: "meta", type: "click", target: "spotify", content: "ad", page: "touchme" }],
  );
  assert.deepEqual(s.styles, [{ key: "vibe-wall", approved: 1, rejected: 1, rate: 50 }]);
  assert.deepEqual(s.reasons, [{ key: "timing", label: "Wrong timing", n: 1 }]);
  assert.deepEqual(s.pages, [{ page: "pagea", visits: 1, taps: 1, songs: ["touchme"] }]);

  const stats = memoryDesk();
  await stats.set("ev/2026-11-25/click/touchme/edits/spotify/br/v1/1764082800000-abc123/pv1/-/lovecore/sao-paulo/phone/ios/safari/instagram/-/900/0/0/-/-", "");
  await stats.set("ev/2026-11-25/click/touchme/edits/spotify/br/v2/1764082800000-abc124/pv2/-/lovecore/ashburn/phone/ios/safari/-/-/900/0/0/dc-aws/-", "");
  const r = await call("/api/edits/scores", { store: memoryDesk(), drv: fakeDrive(), stats });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j.pages, [{ page: "lovecore", visits: 0, taps: 1, songs: ["touchme"] }], "the data-centre tap is not counted");
});

/* ---------- Drive itself, and the key ---------- */
test("gdrive: one token reused, shared-drive flags on, a 403 names the service account, never the key", async () => {
  forgetTokens();
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push({ url: String(url), init });
    if (String(url).includes("oauth2")) return Response.json({ access_token: "made-up-access", expires_in: 3600 });
    if (String(url).includes("REFUSED")) return new Response("{}", { status: 403 });
    return Response.json({ files: [{ id: "a", name: "1 Review", mimeType: "application/vnd.google-apps.folder" }] });
  };
  const d = drive(SA, fetchImpl);
  const files = await d.list("ROOT'S");
  assert.equal(files.length, 1);
  await d.list("ROOT2");
  assert.equal(asked.filter((a) => a.url.includes("oauth2")).length, 1, "the token is reused");
  const listUrl = decodeURIComponent(asked[1].url);
  assert.match(listUrl, /supportsAllDrives=true/);
  assert.match(listUrl, /includeItemsFromAllDrives=true/);
  assert.match(listUrl, /'ROOT\\'S' in parents and trashed = false/);
  assert.equal(asked[1].init.headers.Authorization, "Bearer made-up-access");
  await assert.rejects(d.list("REFUSED"), (e) => e instanceof DriveError && /isn't shared with edits@example-project/.test(e.message) && !e.message.includes("PRIVATE KEY"));
  await d.move("fileX", "TO", "FROM");
  const mv = asked.at(-1);
  assert.equal(mv.init.method, "PATCH");
  assert.match(mv.url, /addParents=TO&removeParents=FROM/);
  await assert.rejects(accessToken("not json", undefined, fetchImpl), /isn't a service-account JSON key/);
});

test("no secret reaches a log line", async () => {
  forgetTokens();
  const lines = [];
  const keep = { error: console.error, log: console.log, warn: console.warn };
  console.error = console.log = console.warn = (...a) => lines.push(a.map(String).join(" "));
  try {
    const boom = async () => { const e = new Error("boom " + SA + " " + WORKER); throw e; };
    await call("/api/edits/review", { store: memoryDesk(), drv: { path: boom } });
    await call("/api/edits/overview", { store: memoryDesk(), fetchImpl: async () => { throw new Error(SA); } });
    await call("/api/edits/status", { method: "POST", cookie: false, store: memoryDesk(), headers: { authorization: "Bearer " + WORKER }, body: { job: "jabc12345" } });
  } finally { Object.assign(console, keep); }
  const all = lines.join("\n");
  for (const secret of [PEM.split("\n")[1], WORKER, ADMIN, "made-up-access"]) assert.ok(!all.includes(secret), "a secret was logged");
  for (const f of ["../netlify/lib/edits.mjs", "../netlify/lib/gdrive.mjs", "../netlify/functions/edits.mjs"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    for (const m of src.matchAll(/console\.(log|error|warn)\(([^)]*)\)/g)) assert.doesNotMatch(m[2], /key|token|SA|secret|e\.message|\be\b\)/i, f + ": " + m[0]);
  }
});

test("robots keeps /api/edits/ out of search; the page never sees the key", () => {
  assert.match(readFileSync(new URL("../robots.txt", import.meta.url), "utf8"), /Disallow: \/api\/edits\//);
  const ui = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(ui, /GOOGLE_SA_KEY|EDITS_WORKER_TOKEN|private_key/);
});

/* 26 Nov 2026 the reject had seven preset reasons. 2 Dec 2026 (Luke): "remove all the options for why we reject it
   we must only type why, because the options there don't explain much". The old keys stay readable (old rows). */
test("reject is typed only: no note or a too-short one is refused in plain words, a preset alone is not enough", async () => {
  assert.deepEqual(E.REASONS.map((r) => r.key), ["timing", "clip", "dark", "text", "vibe", "repeat", "other"], "kept to label old rows");
  assert.ok(E.NOTE_MIN >= 3 && E.NOTE_MIN <= 10);
  for (const body of [{}, { note: "   " }, { note: "no" }, { reason: "dark" }, { reason: "other", note: "  " }]) {
    const store = memoryDesk(), drv = fakeDrive();
    const r = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "reject", ...body }, store, drv });
    assert.equal(r.s, 400, JSON.stringify(body));
    assert.match(r.j.error, /^Say why you're rejecting it: which moment, what's wrong\./);
    assert.equal(drv.calls.moves.length, 0);
    assert.equal(await store.get("decision/touchme__movie-card__a1.json"), null);
  }
});

test("a reject keeps Luke's words (one plain line, up to 1000 characters) with reason \"note\"", async () => {
  assert.equal(E.NOTE_MAX, 1000);
  const store = memoryDesk(), drv = fakeDrive();
  const long = "  at 0:12\u0007 the   cut lands\n before she finishes the line " + "x".repeat(1500);
  const r = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "reject", reason: "dark", note: long }, store, drv });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.reason, "note", "an old client's preset is ignored: the words are the reason");
  const saved = await store.get("decision/touchme__movie-card__a1.json", { type: "json" });
  assert.equal(saved.reason, "note");
  assert.ok(saved.note.startsWith("at 0:12 the cut lands before she finishes the line x"));
  assert.equal(saved.note.length, 1000);
  const log = await store.get("log/2026-11.json", { type: "json" });
  assert.equal(log[0].note, saved.note);
  assert.equal(log[0].reason, "note");
});

test("approve stays one tap; an optional note on approve is kept (same cap), empty is fine", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const plain = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "approve" }, store, drv });
  assert.equal(plain.s, 200, plain.text);
  assert.equal(plain.j.note, "");
  assert.equal(plain.j.reason, "");
  const store2 = memoryDesk(), drv2 = fakeDrive();
  const liked = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "approve", reason: "dark", note: "  the  look before the drop\n " + "y".repeat(1200) } , store: store2, drv: drv2 });
  assert.equal(liked.s, 200, liked.text);
  const [l] = await store2.get("log/2026-11.json", { type: "json" });
  assert.equal(l.choice, "approve");
  assert.equal(l.reason, "", "an approve has no reason");
  assert.ok(l.note.startsWith("the look before the drop y"));
  assert.equal(l.note.length, 1000);
});

test("scores: old preset rows still count under their labels, typed rejects add no preset row, notes list both choices", () => {
  const s = E.scoresView([
    { choice: "reject", reason: "other", note: "older note", hook: "quote", grade: "red", at: 1 },
    { choice: "approve", hook: "quote", grade: "red", at: 2 },
    { choice: "reject", reason: "dark", hook: "try-again", grade: "night-blue", at: 3 },
    { choice: "reject", reason: "other", note: "not sensual", hook: "the-pull", grade: "red", at: 4 },
    { choice: "reject", reason: "note", note: "the song comes in too early", hook: "quote", grade: "red", at: 5 },
    { choice: "approve", reason: "", note: "loved the look before the drop", hook: "quote", grade: "red", at: 6 },
  ], []);
  assert.deepEqual(s.notes, [
    { choice: "approve", note: "loved the look before the drop", hook: "quote", grade: "red", at: 6 },
    { choice: "reject", note: "the song comes in too early", hook: "quote", grade: "red", at: 5 },
    { choice: "reject", note: "not sensual", hook: "the-pull", grade: "red", at: 4 },
    { choice: "reject", note: "older note", hook: "quote", grade: "red", at: 1 },
  ]);
  assert.deepEqual(s.reasons.map((r) => r.label).sort(), ["Something else", "Too dark"], "no row for typed rejects");
  assert.equal(s.total, 6);
});

test("Review: Reject opens a box only (no preset buttons), Approve is one tap, an optional note on approve", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /Why\? \(be specific: which moment, what's wrong\)/);
  assert.match(js, /What did you like\? \(optional\)/);
  assert.match(js, /maxlength="1000"/);
  assert.doesNotMatch(js, /data-ereason/, "no preset reason buttons");
  assert.doesNotMatch(js, /overview && state\.overview\.reasons/, "the page never draws the preset list");
  assert.match(js, /data-enote=/);
  assert.match(js, /Your notes/);
  const eok = js.slice(js.indexOf('hasAttribute("data-eok")'), js.indexOf('hasAttribute("data-eno")'));
  assert.match(eok, /decide\(id, "approve"/, "Approve saves on the first tap");
});

/* 26 Nov 2026: Luke: approvals quicker, and a green border when approved. */
test("Review: a tap marks the card at once (green when approved) and only that card is redrawn", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(html, /#workspace \.edcard\.ok\{[^}]*var\(--ok\)/); /* 6 Dec 2026 (UI overhaul): intended, a green edge, no glow */
  assert.match(js, /function patch\(id\)/);
  const eok = js.slice(js.indexOf('hasAttribute("data-eok")'), js.indexOf('hasAttribute("data-eno")'));
  assert.doesNotMatch(eok, /draw\(\)|redraw\(/, "approving never redraws the whole list");
  assert.match(eok, /patch\(/);
});

/* 27 Nov 2026 (Fable review): the machine can only learn from a decision if the log says what was in the
   edit: which film and scene, the tone, the caption, the song part and the lengths. */
test("a decision logs what the machine needs to learn: film, scene, tone, caption, song part, lengths", async () => {
  const recipe = { id: "d1", song: "touchme", style: "movie-dialogue", variant: "caps", grade: "night-blue", tone: "heartbreak",
    film: "titanic-1997-1080", scene: "titanic-1997-1080/s012", clips: ["titanic-1997-1080/s012"],
    hook: { id: "quote", text: "“I'll never let go.”" }, land_line: "a made-up lyric", land_key: "a made-up lyric", land: 118.733,
    S: 14.2, U: 8.8, duration: 23.0, path: "/work/secret/path.mp4" };
  const store = memoryDesk(), drv = fakeDrive({ recipe });
  const r = await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "reject", note: "too dark in the middle" }, store, drv });
  assert.equal(r.s, 200, r.text);
  const [l] = await store.get("log/2026-11.json", { type: "json" });
  assert.deepEqual({ film: l.film, scene: l.scene, tone: l.tone, caption: l.caption, land: l.land, S: l.S, U: l.U, duration: l.duration },
    { film: "titanic-1997-1080", scene: "titanic-1997-1080/s012", tone: "heartbreak", caption: "“I'll never let go.”",
      land: 118.733, S: 14.2, U: 8.8, duration: 23.0 });
  assert.equal(l.reason, "note"); // 2 Dec 2026: rejects are typed, reason "note"
  assert.equal(l.note, "too dark in the middle");
  assert.equal(JSON.stringify(l).includes("/work/"), false, "no file paths in the log");
  assert.equal(JSON.stringify(l).includes("made-up lyric"), false, "no lyrics in the log: the song part is kept as a time");
  // an older movie-card recipe still logs, with the new fields simply empty
  const store2 = memoryDesk(), drv2 = fakeDrive();
  await call("/api/edits/decide", { method: "POST", body: { id: "touchme__movie-card__a1", choice: "approve" }, store: store2, drv: drv2 });
  const [old] = await store2.get("log/2026-11.json", { type: "json" });
  assert.equal(old.style, "movie-card");
  assert.equal(old.film, "");
  assert.equal(old.S, null);
});

/* 28 Nov 2026 (Luke): "make it simpler, easier to use, and anything that gets rejected gets a red bar around it".
   The machine makes movie dialogue edits only now (romance first), and learns from his approvals and rejections. */
test("Review: a rejected card gets a red border (approved stays green)", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, a 4 px edge in the status colour instead of a glowing border */
  assert.match(html, /#workspace \.edcard\.no\{[^}]*border:\.5px solid var\(--bad-line\);[^}]*box-shadow:inset 4px 0 0 var\(--bad\)/);
  assert.match(html, /#workspace \.edcard\.ok\{[^}]*box-shadow:inset 4px 0 0 var\(--ok\)/);
  assert.match(js, /"no"\)/, "a rejected card has the class no");
});

/* 3 Dec 2026: a fourth screen, Ready to post (tests/edits-posts.test.mjs); two by two on a phone, four in a row from 520 px.
   5 Dec 2026 (style banks): intended new behaviour: six screens, Review · Ready to post · Posted · Make · Jobs · Set up;
   Posted and Set up are remembered too (an old saved Stock or Scores tab still opens Review).
   5 Dec 2026 (review fix): intended new behaviour: no hidden sideways row (it hid Make on a 390 px phone); all six
   always in view: 2 x 3 on a phone, 3 x 2 from 520 px, six in a row from 760 px. The bank chips wrap too. */
/* 6 Dec 2026 (Social Farm UI overhaul): intended change. The six Edits tabs (2 x 3 pills on a phone) under a Farm | Edits
   switch are gone: the Farm has its own bar like BADSCANDAL's, Today · Review · Post · Make · Pages; Post holds Ready ·
   Waiting · Done, Jobs sit under Make, Set up is in Pages; How it's learning is in Pages too (one line on Review). */
/* 6 Dec 2026 (Pages round): intended, Luke: "daily is unnecessary ... separate pages and styles". Today is gone; the bar
   is Review · Post · Make · Pages · Styles; How it's learning is in Styles. */
/* 7 Dec 2026 (Make rework): intended, Luke: "REMOVE the Styles tab". Four areas: Review · Post · Make · Pages; How it's
   learning is in Pages. */
test("the Farm has four areas on its own bar: Review, Post (Ready · Waiting · Done), Make (with Jobs), Pages", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  /* 7 Dec 2026 (Accounts): intended, Luke: "the pages section change that to accounts" (the key stays "pages") */
  /* 8 Dec 2026 (Content · Accounts): intended. Accounts is its own tab; its areas are the groups ("pages", now called
     Groups) and Phones; the bar shows Review · Post · Make under Content (hq.html's CSS hides the other half) */
  /* 8 Dec 2026 (the Pamba build): intended. Accounts gains Farm (the accounts the iPhones run) and Schedule */
  /* 8 Dec 2026 (Accounts v2): intended, Luke: "let's get rid of the groups thing that's confusing ... make it like
     Pamba". Post reads Library; Accounts is Home · Accounts · Schedule · Phones; "pages" is off the bar (Records) */
  assert.match(js, /var AREAS = \[\["review", "Review"\], \["post", "Library"\], \["make", "Make"\], \["home", "Home"\], \["farm", "Accounts"\], \["sched", "Calendar"\], \["phones", "Phones"\]\];/); /* 15 Dec 2026 (clarity round): one name per place: the heading and the bar say Calendar, as the compass did (it was Schedule here) */ /* 8 Dec 2026 (Accounts v3): the old Groups view ("pages", Records) is deleted */
  assert.doesNotMatch(js, /function pagesHtml|function pageFormHtml|function farmList|data-pgadd|\["pages", "Records"\]/, "the Groups view and its forms are gone");
  assert.doesNotMatch(js, /function stylesHtml|function styleFormHtml|fmStylesDot/, "the Styles area and its form are gone");
  /* 15 Dec 2026 (clarity round): the third shelf reads Published, the word the compass uses for the same place (it was Posted); its key is unchanged */
  assert.match(js, /var POSTS3 = \[\["ready", "Ready"\], \["waiting", "Going out"\], \["done", "Published"\]\];/);
  assert.match(js, /How it's learning/);
  assert.doesNotMatch(js, /function stockHtml/);
  assert.deepEqual([...html.matchAll(/<button[^>]*data-farea="([a-z]+)"/g)].map((m) => m[1]), ["review", "post", "make", "home", "farm", "sched", "phones"]);
  assert.doesNotMatch(html, /fmStylesDot/);
  assert.match(html, /<nav class="nav fmnav" id="farmNav"/);
  assert.match(html, /body\.ws-farm #farmNav\{display:flex\}/);
  assert.doesNotMatch(html, /id="farmTabs"|class="edsubs"|\.edsubs\{/, "the old switch and tabs are gone");
  assert.match(html, /\.edbanks\{display:flex;flex-wrap:wrap;/);
  assert.doesNotMatch(html, /\.edbanks\{[^}]*overflow-x:auto/);
  assert.match(html, /\.edplat a\{[^}]*min-height:44px;min-width:44px;/, "the Open link is a 44 px target");
});

/* 3 Dec 2026 (Make overhaul): Make no longer asks Tone or Footage. It asks Mood (which limits the songs), Song, Genre
   (Romance or Drama, TV shows inside each), Edit style and its options; the full rules are in tests/edits-make.test.mjs.
   The job still carries tone (= the mood), footage (from the genre) and seconds 31, so an old worker reads it safely. */
/* 7 Dec 2026 (Make rework): intended change. Make asks what you're making first (three group cards); Movie edits then asks
   Vibe, Look, Song (no Mood, Genre or Edit style pickers: the vibe and the look stand for them, and the server maps them,
   tests/edits-make-rework.test.mjs). The job still carries tone, footage and seconds 31 for an old worker. */
test("Make: the group first, then Vibe, Look and Song for Movie edits (no Mood, Genre or Edit style pickers); the body sends vibe and look", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const form = js.slice(js.indexOf("function makeHtml"), js.indexOf("function jobsHtml"));
  assert.doesNotMatch(form, /name="styles"|name="seconds"|name="tone"|name="footage"|radio\("mood"|radio\("genre"/, "no style boxes, no length, no tone, no footage, no mood, no genre");
  for (const n of ["group", "vibe", "look", "song"]) assert.match(form, new RegExp('step\\("' + n + '"'));
  const body = js.slice(js.indexOf("function makeBody"), js.indexOf("function readLast"));
  assert.match(body, /var b = \{ vibe: m\.vibe, song: m\.song, couple: m\.couple, n: m\.n, lang: m\.lang, model: m\.model \}/);
  assert.match(body, /if \(m\.look === MIX_KEY\) b\.look = MIX_KEY;/);
  const job = E.validateJob({ vibe: "heartbreak", editStyle: "dialogue", styles: ["movie-dialogue"], song: "touchme", n: 3 }, ["touchme"]).job;
  assert.deepEqual([job.seconds, job.tone, job.footage, job.mood, job.genre, job.vibe], [31, "heartbreak", "romance", "heartbreak", "romance", "heartbreak"]);
});

/* ---------- Full screen (30 Nov 2026, Luke): the scene fills the screen, glowing words, cut on the beat ---------- */
test("Full screen is a style of its own that tells a film scene, like the dialogue scene", () => {
  assert.deepEqual(E.STYLES.find((s) => s.key === "movie-glow"), { key: "movie-glow", label: "Full screen", hint: "the scene full screen, glowing words, cut on the beat" });
  const job = (o) => E.validateJob({ song: "touchme", n: 4, ...o }, ["touchme"]).job;
  const glow = job({ styles: ["movie-glow"], tone: "sensual", footage: "tv", seconds: 15 });
  assert.equal(glow.seconds, 31, "the scene sets the length");
  assert.equal(glow.tone, "sensual", "tone counts for full screen");
  assert.equal(glow.footage, "tv", "footage counts for full screen");
  const both = job({ styles: ["movie-dialogue", "movie-glow"], tone: "heartbreak", seconds: 15 });
  assert.equal(both.seconds, 31, "both scene looks: still about 30 s");
  assert.equal(both.tone, "heartbreak");
  assert.equal(E.estimateMinutes(10, 15, ["movie-glow"]), 14, "a full screen edit costs what a dialogue scene costs");
  assert.equal(E.estimateMinutes(10, 15, ["movie-dialogue", "movie-glow"]), 14);
  assert.equal(E.recipeLine({ style: "movie-glow", film: "the-notebook-2004-1", tone: "heartbreak" }), "The Notebook (2004) · Heartbreak · Full screen");
  assert.equal(E.jobLine({ song: "touchme", n: 4, styles: ["movie-glow"], tone: "", footage: "all" }), "Full screen");
});

/* 7 Dec 2026 (Make rework): intended change. Look is its own step for Movie edits, from the overview's looks (Subtitle
   card, Full screen, Retro film, Song only, Flow edit 16:9) plus Mix (takes turns between the looks that fit) */
test("Make: Look offers the overview's looks plus Mix; a look that can't be picked is grey with its reason on the card", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const form = js.slice(js.indexOf("function makeHtml"), js.indexOf("function jobsHtml"));
  assert.match(form, /step\("look", num\+\+, "Look"/);
  assert.match(js, /m\.looks\.push\(\{ key: MIX_KEY, label: "Mix"/);
  assert.match(js, /function choiceCard\(cls, name, key, label, hint, on, why, extra, said\) \{\n    if \(why\) return '<button type="button" class="' \+ cls \+ " off"/);
  assert.match(js, /function onlyScenes\(j\) \{ return !!\(j\.styles && j\.styles\.length && j\.styles\.every\(/);
  assert.deepEqual(E.LOOKS.map((l) => l.label), ["Subtitle card", "Full screen", "Retro film", "Song only", "Flow edit 16:9", "Flow edit 9:16"]);   /* 8 Dec 2026: + 9:16 */
});

/* 6 Dec 2026 (Social Farm UI overhaul): intended change. The Farm | Edits switch is gone; the old Farm side opens Today
   (tests/edits-banks-page.test.mjs checks every old saved value) */
/* 6 Dec 2026 (Pages round): intended, Today is gone: Review */
/* 26 Dec 2026 (HQ is Farm only): intended, Review is gone: the old Farm side, nothing saved or a Content place reopens
   Farm's own remembered area, else Home (tests/edits-banks-page.test.mjs runs every old saved value) */
test("Social Farm opens on Farm's remembered area (else Home) when the old Farm side was the last one picked", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /if \(localStorage\.getItem\(TAB_KEY\) === "farm" \|\| !pl \|\| !isAccArea\(/);
  assert.match(js, /var acc0 = placeOf\(localStorage\.getItem\(ACC_KEY\)\); pl = acc0 && isAccArea\(acc0\[0\]\) \? acc0 : \["home", ""\]/);
  assert.doesNotMatch(js, /state\.sub = "review"/);
});

/* 6 Dec 2026 (Social Farm UI overhaul): intended new words, they are in Pages › Recorded by hand */
/* 6 Dec 2026 (Pages round): intended, the account form is "+ Add a page › Track only" and Record a post is on each
   page's card (Details); both live in js/hq-edits.js now */
/* 8 Dec 2026 (Accounts v3): intended, the Groups view is gone: an account HQ only keeps numbers for is "+ Add account ›
   Numbers only", and Record a post is on the account's own page (Overview › Recorded by hand) */
test("Accounts: Numbers only is in + Add account and + Record a post is on the account's page, one form each", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /data-acadd="track"/); assert.match(js, /<b>Numbers only<\/b>/);
  assert.match(js, /\+ Record a post</);
  assert.match(js, /action: "add_post", platform: rr\.app, handle: rr\.handle, create: true/);
  assert.match(js, /action: "add_account", platform: AV_WORD\[a\.platform\], handle: h/);
});

/* 30 Nov 2026 (Luke): "when jobs are completed i want the Jobs [card] to be green ... around it". */
test("Jobs: a finished job gets the same green border as an approved edit", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, the same green 4 px edge as an approved edit (no glow) */
  assert.match(html, /#workspace \.edjob\.done\{[^}]*box-shadow:inset 4px 0 0 var\(--ok\)/);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended, the job's kind is worked out in jobKind and drawn by jobCard */
  const kind = js.slice(js.indexOf("function jobKind"), js.indexOf("\n  function ", js.indexOf("function jobKind") + 10));
  assert.match(kind, /st === "done"/);
  assert.match(js, /done: " done"/, "a finished job card has the class done");
});


/* 1 Dec 2026 (Luke): "a lot of the videos make no sense, sometimes it's just talk with friends". Make gets
   Couple only at the bottom, on by default: the scene is the film's couple talking to each other. */
test("Couple only: on unless Make turns it off, and only for scenes", () => {
  const job = (o) => E.validateJob({ song: "touchme", styles: ["movie-dialogue"], n: 4, ...o }, ["touchme"]).job;
  for (const on of [undefined, null, true, "true", ""]) assert.equal(job({ couple: on }).couple, true);
  for (const off of [false, "false"]) assert.equal(job({ couple: off }).couple, false);
  assert.equal(job({ styles: ["movie-glow"], couple: false }).couple, false);
  assert.equal("couple" in E.validateJob({ song: "touchme", styles: ["vibe-wall"], n: 2, couple: false }, ["touchme"]).job, false);
  const base = { song: "touchme", n: 4, lang: "en", seconds: 31, state: "waiting", styles: ["movie-dialogue"], tone: "", footage: "all" };
  assert.equal(E.jobLine({ ...base, couple: true }), "Dialogue scene", "the default isn't said");
  assert.equal(E.jobLine({ ...base, couple: false }), "Dialogue scene · Any scene");
});

/* 3 Dec 2026 (Make overhaul): Couple only is an option of both edit styles, ticked unless Luke turns it off; then How many
   (a stepper), Made by and Language. Style type (Romantic) is no longer asked: the server still reads an old page's type.
   7 Dec 2026 (Make rework): intended, the new order: group, Vibe, Look, Couple only (where it applies), Song, How many,
   Made by, Language */
test("Make: Couple only (ticked) where it applies, with the editor first, followed by Vibe, Look, Couple only, Song, How many and Language", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const make = js.slice(js.indexOf("function makeHtml"), js.indexOf("\n  function ", js.indexOf("function makeHtml") + 10));
  assert.match(make, /type="checkbox" name="couple"' \+ \(m\.couple \? " checked" : ""\)/);
  const at = (n) => make.indexOf(n);
  const order = ['step("group"', 'step("model"', 'step("vibe"', 'step("look"', 'step("couple"', 'step("song"', 'step("n"', 'step("lang"'].map(at);
  assert.ok(order.every((x) => x > 0), JSON.stringify(order));
  assert.deepEqual(order.slice().sort((a, b) => a - b), order, "in Luke's order");
  assert.match(js, /mk\.couple !== false/);
  assert.match(make, /Coming soon|s\.why/);
});


/* 8 Dec 2026 (Luke: "we also need to create a 9:16 version for fullscreen like the flow edits") */
test("Flow edit 9:16: frame tall only for a flow job the Mac can make; kept on the job, the recipe and its lines; never in Mix", () => {
  const SONGS = ["touchme", "loveyou"];
  const base = { vibe: "heartbreak", song: "touchme", n: 2, model: "opus5", editStyle: "flow", styles: ["movie-flow"], frame: "tall" };
  assert.throws(() => E.validateJobs(base, SONGS, { workerStyles: ["flow"] }), /Flow edit 9:16: the Mac mini can't make it yet/);
  const j = E.validateJobs(base, SONGS, { workerStyles: ["flow", "flowtall"] }).jobs[0];
  assert.equal(j.frame, "tall");
  assert.match(E.jobLine(j), /Flow edit 9:16/);
  assert.throws(() => E.validateJobs({ ...base, frame: "square" }, SONGS, { workerStyles: ["flow", "flowtall"] }), /Only a Flow edit can be 9:16/);
  assert.throws(() => E.validateJobs({ ...base, editStyle: "dialogue", styles: ["movie-dialogue"] }, SONGS, { workerStyles: ["dialogue", "flowtall"] }), /Only a Flow edit can be 9:16/);
  const wide = E.validateJobs({ ...base, frame: undefined }, SONGS, { workerStyles: ["flow", "flowtall"] }).jobs[0];
  assert.equal(wide.frame, undefined);
  assert.equal(E.cleanRecipe({ style: "movie-flow", frame: "tall" }).frame, "tall");
  assert.match(E.recipeLine({ style: "movie-flow", film: "a-made-up-film-2004", tone: "heartbreak", look: "centre", frame: "tall" }), /Flow edit 9:16 \(centred words\)/);
  assert.ok(!E.mixLooks("touchme", "heartbreak", ["dialogue", "lyric", "flow", "retro", "flowtall"]).some((l) => l.key === "flowtall"));
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /if \(l && l\.frame\) b\.frame = l\.frame;/);
  assert.match(js, /if \(j\.frame && j\.editStyle==="flow"\) b\.frame = j\.frame;/);
  assert.match(js, /return !l\.noMix && !lookWhy/);
});
