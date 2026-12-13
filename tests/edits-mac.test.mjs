/* HQ Edits: the Mac mini worker (Plan 1 "Doorbell", 2 Dec 2026). The contract both sides code to is
   mac-worker/CONTRACT.md on Luke's Mac (not in this repo). What it pins on the site:
   - POST /api/edits/poll (worker key): heartbeat + claim the oldest waiting job stamped for the Mac, one
     winner, own unfinished job back first; GET /api/edits/decisions (worker key); status can't reopen a
     finished job;
   - EDITS_WORKER_MODE=mac: Make never starts Cloud Run, stamps the job for the Mac and queues it;
   - EDITS_WAKE_URL (https://ntfy.sh/<topic>): the doorbell, rung after Make, decide and undo through
     ctx.after, with an empty body; a failed ring never fails anything;
   - the job keeps its model, the recipe and the decision log keep model, reference and job;
   - the Mac light (offline after 90 s) and "Mac mini stopped answering" (after 10 min) are worked out
     when shown, never stored.
   Drive is a fake, the Blob store is the in-memory desk, every name, id and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import * as E from "../netlify/lib/edits.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-02T18:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const WAKE = "https://ntfy.sh/madeuptopic_0123456789abcdefABCDEF-xyz";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const NAME = "touchme__movie-dialogue__3fa91c07";
const F = { main: "fileMAIN000001", prev: "filePREV000001", json: "fileJSON000001" };
const RECIPE = { id: NAME, song: "touchme", style: "movie-dialogue", variant: "ae-fable5", model: "fable5", ref: "7617209284463545630", job: "jmb1x2y3abcd",
  tone: "sensual", film: "a-made-up-film-1999", scene: "t6375-6390", land: 34.84, S: 14.7, U: 15.5, duration: 30.2, land_line: "a made-up lyric", path: "/Users/someone/x.mp4", modelId: "claude-made-up-9" };

function fakeDrive({ recipe = RECIPE } = {}) {
  const map = { "1 Review": "REVIEWFOLDER01", "0 Songs": "SONGSFOLDER001" };
  const calls = { moves: [], made: [], reads: 0 };
  const files = [
    { id: F.main, name: NAME + ".mp4", size: "9000000", createdTime: "2026-12-02T17:00:00Z" },
    { id: F.prev, name: NAME + ".preview.mp4", size: "1500000", createdTime: "2026-12-02T17:00:00Z" },
    { id: F.json, name: NAME + ".json", size: "900", createdTime: "2026-12-02T17:00:00Z" },
  ];
  return {
    calls,
    async path(root, p, make) { if (map[p]) return map[p]; if (!make) return null; calls.made.push(p); return (map[p] = "MADE" + calls.made.length + "FOLDER0"); },
    async list(id) { return id === map["1 Review"] ? files : []; },
    async folders(id) { return id === map["0 Songs"] ? [{ id: "FOLDERTOUCHME1", name: "touchme" }] : []; },
    async named(ids, name) { return name === "timings.json" && ids.includes("FOLDERTOUCHME1") ? [{ id: "timings1", parents: ["FOLDERTOUCHME1"] }] : []; },
    async move(f, to, from) { calls.moves.push([f, to, from]); },
    async readJSON() { calls.reads++; return { ...recipe }; },
    async stream() { return new Response(""); },
  };
}

const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER, ...o })[k];
const MAC = envOf({ EDITS_WORKER_MODE: "mac" });
const MAC_WAKE = envOf({ EDITS_WORKER_MODE: "mac", EDITS_WAKE_URL: WAKE });
const throwing = () => { throw new Error("no network in tests"); };

/* 6 Dec 2026 (HQ email logins, A1b; intended change): the login check reads the people list for the old two-part owner cookie too, so the handler gets its own admin-auth store (an empty one: email logins only is off) */
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, cookie = true, headers = {}, env, drv, store, fetchImpl, now = NOW, after } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: drv || fakeDrive(), now: () => now, fetch: fetchImpl || throwing, after, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const poll = (store, body = {}, o = {}) => call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, body: { worker: "mac-mini", v: 1, free: true, ...body }, env: MAC, ...o });
const status = (store, body, o = {}) => call("/api/edits/status", { method: "POST", cookie: false, headers: AUTH, store, body, ...o });
/* 5 Dec 2026 (style banks): every new job belongs to a style (POST jobs needs `preset`). make() goes through a made-up
   style with the same look it always asked for (Dialogue scene, touchme's heartbreak), seeded in the store first; the
   body it sends otherwise is unchanged. The preset is put in with the store's own setJSON, before anything is watched. */
const PRESET = { id: "ptest00001", family: "movie", name: "Test style", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false };
async function seedPreset(store) { if (store && !(await store.get("banks/presets.json"))) await store.setJSON("banks/presets.json", [PRESET]); }
const make = async (store, o = {}) => { await seedPreset(store); return call("/api/edits/jobs", { method: "POST", body: { preset: PRESET.id, song: "touchme", styles: ["movie-dialogue"], n: 2, ...(o.body || {}) }, store, env: o.env || MAC, fetchImpl: o.fetchImpl, after: o.after, now: o.now }); };
const job = (store, id) => store.get("jobs/" + id + ".json", { type: "json" });

/* ---------- the key ---------- */
test("poll and decisions: 404 with no worker key on Netlify, 401 with a wrong or missing key, 405 on the wrong method, Luke's login is not the worker", async () => {
  const store = memoryDesk();
  for (const [path, method] of [["/api/edits/poll", "POST"], ["/api/edits/decisions", "GET"]]) {
    const unset = await call(path, { method, cookie: false, headers: AUTH, env: envOf({ EDITS_WORKER_TOKEN: "" }), store, body: method === "POST" ? {} : undefined });
    assert.equal(unset.s, 404, path);
    assert.deepEqual(unset.j, { error: "Not found" });
    const wrong = await call(path, { method, cookie: false, headers: { authorization: "Bearer nope" }, store, body: method === "POST" ? {} : undefined });
    assert.equal(wrong.s, 401, path);
    assert.deepEqual(wrong.j, { error: "Wrong token" });
    const none = await call(path, { method, cookie: false, store, body: method === "POST" ? {} : undefined });
    assert.equal(none.s, 401, path);
    const luke = await call(path, { method, cookie: true, store, body: method === "POST" ? {} : undefined });
    assert.equal(luke.s, 401, path + ": the login cookie never opens a worker route");
  }
  const getPoll = await call("/api/edits/poll", { cookie: false, headers: AUTH, store });
  assert.equal(getPoll.s, 405);
  assert.deepEqual(getPoll.j, { error: "Use POST" });
  const postDec = await call("/api/edits/decisions", { method: "POST", cookie: false, headers: AUTH, store, body: {} });
  assert.equal(postDec.s, 405);
  assert.deepEqual(postDec.j, { error: "Use GET" });
  const who = await poll(store, { worker: "Mac Mini!" });
  assert.equal(who.s, 400);
  assert.deepEqual(who.j, { error: "Which worker?" });
  assert.equal(store._map.size, 0, "nothing was written by a refused call");
});

/* ---------- mac mode ---------- */
test("mac mode: Make never calls Cloud Run, stamps the job for the Mac and queues it; the estimate is Mac mini minutes", async () => {
  const store = memoryDesk();
  const gcp = { EDITS_WORKER_MODE: "mac", EDITS_GCP_PROJECT: "made-up-project", EDITS_REGION: "europe-west1", EDITS_JOB_NAME: "edits-worker" };
  const r = await make(store, { env: envOf(gcp), body: { n: 10 } });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.job.state, "waiting");
  assert.equal(r.j.job.for, "mac");
  assert.equal(r.j.job.words, "Waiting for the Mac mini");
  assert.equal(r.j.job.minutes, 150);
  assert.equal(r.j.job.model, "opus5");
  assert.deepEqual(await store.get("worker/queue.json", { type: "json" }), { waiting: [r.j.job.id], held: [], owners: {} });
  assert.equal(E.macMinutes(1), 30);
  assert.equal(E.macMinutes(2), 30);
  assert.equal(E.macMinutes(3), 45);
  const ov = await call("/api/edits/overview", { store, env: envOf(gcp) });
  assert.equal(ov.j.mode, "mac");
  assert.equal(ov.j.cloud, false, "in mac mode the cloud is not offered");
  assert.equal(ov.j.worker, null, "no light until the first poll");
  assert.deepEqual(ov.j.models.map((m) => [m.key, m.label]), [["opus5", "Opus 5"], ["fable5", "Fable 5"], ["half", "Half and half"]]);
});

test("without EDITS_WORKER_MODE the site behaves as today: the cloud starts, no queue, no Mac words", async () => {
  const store = memoryDesk();
  const r = await make(store, { env: envOf() });
  assert.equal(r.j.job.state, "waiting");
  assert.equal(r.j.job.words, "Waiting for the cloud worker");
  assert.equal(r.j.job.for, undefined);
  assert.equal(r.j.job.minutes, E.estimateMinutes(2, 31, ["movie-dialogue"]));
  assert.equal(await store.get("worker/queue.json"), null);
  const other = await make(store, { env: envOf({ EDITS_WORKER_MODE: "cloud" }) });
  assert.equal(other.j.job.for, undefined, "any other value is today's behaviour");
  const ov = await call("/api/edits/overview", { store });
  assert.equal(ov.j.mode, "cloud");
  /* a cloud job is never claimed by the Mac */
  const p = await poll(store, {}, { env: envOf() });
  assert.equal(p.s, 200, p.text);
  assert.equal(p.j.job, null);
  assert.equal(p.j.mode, "cloud");
});

/* ---------- the model ---------- */
test("Made by: Opus 5 by default, Fable 5 or Half and half, anything else is one plain sentence", async () => {
  const v = (o) => E.validateJob({ song: "touchme", styles: ["movie-dialogue"], n: 2, ...o }, ["touchme"]).job.model;
  for (const none of [undefined, null, ""]) assert.equal(v({ model: none }), "opus5");
  assert.equal(v({ model: "fable5" }), "fable5");
  assert.equal(v({ model: "half" }), "half");
  for (const bad of ["opus", "claude-opus-5-5", "Fable5", 5, ["opus5"]]) {
    assert.throws(() => v({ model: bad }), (e) => e instanceof E.EditsError && e.message === "Made by: Opus 5, Fable 5 or Half and half.");
  }
  const store = memoryDesk();
  const bad = await make(store, { body: { model: "gpt" } });
  assert.equal(bad.s, 400);
  assert.deepEqual(bad.j, { error: "Made by: Opus 5, Fable 5 or Half and half." });
  const ok = await make(store, { body: { model: "fable5" } });
  assert.equal((await job(store, ok.j.job.id)).model, "fable5", "the job keeps its model");
  assert.match(ok.j.job.line, /Fable 5/, "the jobs card names the model");
});

/* ---------- the poll and the claim ---------- */
test("a poll writes the heartbeat, claims the oldest waiting Mac job and says when the last decision was", async () => {
  const store = memoryDesk();
  const a = await make(store, { now: NOW - 3000 });
  const b = await make(store, { now: NOW - 2000 });
  const p = await poll(store, { note: "idle /Users/someone/secret", ae: true, stream: true, lanes: 9, claudeLoginExpires: "2026-12-31", claudeLoginDays: 29, extra: "x".repeat(50) });
  assert.equal(p.s, 200, p.text);
  assert.equal(p.j.ok, true);
  assert.equal(p.j.mode, "mac");
  assert.equal(p.j.resume, false);
  assert.equal(p.j.job.id, a.j.job.id, "oldest first");
  assert.equal(p.j.job.state, "claimed");
  assert.equal(p.j.job.worker, "mac-mini");
  assert.equal(p.j.job.attempts, 1);
  assert.equal(p.j.job.claimedAt, new Date(NOW).toISOString());
  assert.equal(p.j.job.beatAt, new Date(NOW).toISOString());
  assert.equal(p.j.lastDecisionAt, null);
  assert.equal(p.j.pollMs, 30000);
  assert.equal(p.j.now, NOW);
  const beat = await store.get("worker/beat.json", { type: "json" });
  assert.equal(beat.at, NOW);
  assert.equal(beat.name, "mac-mini");
  assert.equal(beat.lanes, 3, "lanes 1-3");
  assert.equal(beat.claudeLoginDays, 29);
  assert.equal(beat.note.includes("/Users"), false, "no paths in the note");
  assert.equal("extra" in beat, false, "only known fields");
  assert.deepEqual(await store.get("worker/queue.json", { type: "json" }), { waiting: [b.j.job.id], held: [a.j.job.id], owners: { [a.j.job.id]: "mac-mini" } });
  /* one job at a time: the next poll gives the same job back, it never claims the second */
  const again = await poll(store, { free: true });
  assert.equal(again.j.job.id, a.j.job.id);
  assert.equal(again.j.resume, true);
  assert.equal((await job(store, b.j.job.id)).state, "waiting");
  /* resume even when it says it is busy */
  const busy = await poll(store, { free: false });
  assert.equal(busy.j.job.id, a.j.job.id);
  assert.equal(busy.j.resume, true);
});

test("free:false is a heartbeat only and claims nothing", async () => {
  const store = memoryDesk();
  const a = await make(store);
  const p = await poll(store, { free: false });
  assert.equal(p.j.job, null);
  assert.equal((await job(store, a.j.job.id)).state, "waiting");
  assert.ok(await store.get("worker/beat.json", { type: "json" }));
});

test("two polls at once: one job, one winner", async () => {
  const store = memoryDesk();
  const a = await make(store);
  const [x, y] = await Promise.all([poll(store, { worker: "mac-mini" }), poll(store, { worker: "mac-mini-2" })]);
  assert.equal(x.s, 200, x.text);
  assert.equal(y.s, 200, y.text);
  const won = [x, y].filter((r) => r.j.job);
  assert.equal(won.length, 1, "exactly one claim");
  const kept = await job(store, a.j.job.id);
  assert.equal(kept.attempts, 1);
  assert.equal(kept.worker, won[0] === x ? "mac-mini" : "mac-mini-2");
  /* the same worker polling twice at once: still one claim; the second answer is the same job */
  const s2 = memoryDesk();
  const c = await make(s2);
  const [p, q] = await Promise.all([poll(s2), poll(s2)]);
  assert.equal((await job(s2, c.j.job.id)).attempts, 1);
  assert.equal(p.j.job.id, c.j.job.id);
  assert.equal(q.j.job.id, c.j.job.id);
  assert.equal([p, q].filter((r) => r.j.resume).length, 1);
});

test("a job that wasn't stamped for the Mac is never claimed, and the sweep puts a lost Mac job back in the queue", async () => {
  const store = memoryDesk();
  const old = await E.createJob(store, { song: "touchme", styles: ["movie-dialogue"], n: 2, lang: "en", seconds: 31, model: "opus5" }, NOW - 60000);
  await store.setJSON("worker/queue.json", { waiting: [old.id], held: [] });
  const p = await poll(store);
  assert.equal(p.j.job, null, "an old cloud job sitting in waiting is never started");
  assert.equal((await job(store, old.id)).state, "waiting");
  assert.deepEqual((await store.get("worker/queue.json", { type: "json" })).waiting, [], "it leaves the queue");
  /* a Mac job missing from the queue: only a sweep finds it */
  const lost = await E.createJob(store, { song: "touchme", styles: ["movie-dialogue"], n: 2, lang: "en", seconds: 31, model: "opus5" }, NOW - 1000, null, { mac: true });
  await store.setJSON("worker/queue.json", { waiting: [], held: [] });
  assert.equal((await poll(store)).j.job, null);
  const swept = await poll(store, { sweep: true });
  assert.equal(swept.j.job.id, lost.id);
  assert.equal((await poll(store, { sweep: true })).j.resume, true, "a sweep never queues a claimed job again");
});

/* Review 2 Dec 2026: a slow poll and the worker's retry overlapping must never hand one worker a second job */
test("one job at a time even when two polls of the same worker overlap: the second never claims the next job", async () => {
  const base = memoryDesk();
  const a = await make(base, { now: NOW - 3000 });
  const b = await make(base, { now: NOW - 2000 });
  /* P2 reads the queue (nothing held yet), then P1 runs to the end and claims A, then P2 carries on */
  let first = true, p1 = null;
  const store = { ...base, async get(k, o) {
    if (first && k === "worker/queue.json") { first = false; const before = await base.get(k, o); p1 = await poll(base); return before; }
    return base.get(k, o);
  } };
  const p2 = await poll(store);
  assert.equal(p1.j.job.id, a.j.job.id);
  assert.equal(p2.s, 200, p2.text);
  assert.equal(p2.j.job.id, a.j.job.id, "the job it already holds, never B");
  assert.equal(p2.j.resume, true);
  assert.equal((await job(base, b.j.job.id)).state, "waiting");
  const q = await base.get("worker/queue.json", { type: "json" });
  assert.deepEqual(q.held, [a.j.job.id]);
  assert.deepEqual(q.waiting, [b.j.job.id]);
  /* another worker still takes B */
  const other = await poll(base, { worker: "mac-mini-2" });
  assert.equal(other.j.job.id, b.j.job.id);
});

test("a held job that can't be read is never dropped: the poll answers 503 and the next poll gives it back", async () => {
  const base = memoryDesk();
  const a = await make(base);
  assert.equal((await poll(base)).j.job.id, a.j.job.id);
  let fails = 1;
  const store = { ...base, async get(k, o) {
    if (fails && k === "jobs/" + a.j.job.id + ".json") { fails--; throw new Error("502 from the store"); }
    return base.get(k, o);
  } };
  const bad = await poll(store);
  assert.equal(bad.s, 503, bad.text);
  assert.deepEqual((await base.get("worker/queue.json", { type: "json" })).held, [a.j.job.id], "still held");
  const again = await poll(store, { sweep: true });
  assert.equal(again.j.job.id, a.j.job.id);
  assert.equal(again.j.resume, true);
});

test("Make: a queue that can't be written never says Nothing was saved once the job is saved; the sweep queues it", async () => {
  const base = memoryDesk();
  const store = { ...base, async setJSON(k, v, o) { if (k === "worker/queue.json") return { modified: false }; return base.setJSON(k, v, o); } };
  const r = await make(store);
  assert.equal(r.s, 200, r.text);
  assert.doesNotMatch(r.text, /Nothing was saved/);
  const keys = (await base.list({ prefix: "jobs/" })).blobs;
  assert.equal(keys.length, 1);
  const p = await poll(base, { sweep: true });
  assert.equal(p.j.job.id, r.j.job.id);
});

test("a held job left waiting (a poll that died between the reservation and the claim) goes back to waiting on a sweep", async () => {
  const store = memoryDesk();
  const a = await make(store);
  await store.setJSON("worker/queue.json", { waiting: [], held: [a.j.job.id], owners: { [a.j.job.id]: "mac-mini-9" } });
  assert.equal((await poll(store)).j.job, null);
  const p = await poll(store, { sweep: true });
  assert.equal(p.j.job.id, a.j.job.id);
  assert.equal(p.j.job.worker, "mac-mini");
});

test("undo and final agree: undo refused from exactly 10 minutes on; a row is final only a minute later", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const d = await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "approve" }, store, drv });
  assert.equal(d.s, 200, d.text);
  const at10 = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store, now: NOW + E.UNDO_MS });
  assert.equal(at10.j.rows[0].final, false, "not final while an undo let in just before 10:00 may still be moving files");
  assert.ok(E.FINAL_MS >= E.UNDO_MS + 30000);
  const late = await call("/api/edits/undo", { method: "POST", body: { id: NAME }, store, drv, now: NOW + E.UNDO_MS });
  assert.equal(late.s, 409, late.text);
  const fin = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store, now: NOW + E.FINAL_MS });
  assert.equal(fin.j.rows[0].final, true);
});

test("a note keeps no path, even one with spaces in its folder names", () => {
  const out = E.cleanLine("render failed /Users/someone/Desktop/Made Up Folder/Some Machine/AE Things/clip.aep at frame 3");
  assert.equal(out.includes("/"), false, out);
  assert.equal(/Folder|Machine|AE Things|clip\.aep/.test(out), false, out);
  assert.match(out, /^render failed …/);
  assert.equal(E.cleanLine("2 of 10 done"), "2 of 10 done");
  assert.equal(E.cleanLine("idle ~/x/y"), "idle …");
});

/* ---------- status ---------- */
test("status: claimed only by the poll, the first rendering report moves it on, every report is a heartbeat with a note", async () => {
  const store = memoryDesk();
  const a = await make(store);
  const ignored = await status(store, { job: a.j.job.id, state: "claimed" });
  assert.equal(ignored.s, 200);
  assert.equal((await job(store, a.j.job.id)).state, "waiting", "the worker can't say claimed");
  await poll(store);
  const r = await status(store, { job: a.j.job.id, state: "rendering", done: 1, note: "planning edit 2" }, { now: NOW + 60000 });
  assert.equal(r.s, 200, r.text);
  const kept = await job(store, a.j.job.id);
  assert.equal(kept.state, "rendering");
  assert.equal(kept.note, "planning edit 2");
  assert.equal(kept.beatAt, new Date(NOW + 60000).toISOString());
  assert.equal(r.j.job.words, "Mac mini working: 1 of 2 · planning edit 2");
  await status(store, { job: a.j.job.id }, { now: NOW + 120000 });
  assert.equal((await job(store, a.j.job.id)).beatAt, new Date(NOW + 120000).toISOString());
});

test("a finished job can't be reopened: 409 before anything is saved; late edits alone are still added; it leaves held", async () => {
  const store = memoryDesk();
  const a = await make(store);
  await poll(store);
  const done = await status(store, { job: a.j.job.id, state: "done", done: 2 });
  assert.equal(done.j.job.words, "Done: 2 edits");
  assert.deepEqual((await store.get("worker/queue.json", { type: "json" })).held, [], "a finished job leaves held");
  for (const body of [{ state: "rendering" }, { done: 1 }, { error: "oops" }, { state: "failed", edits: [{ name: NAME, file: F.main, recipe: RECIPE }] }]) {
    const r = await status(store, { job: a.j.job.id, ...body });
    assert.equal(r.s, 409, JSON.stringify(body));
    assert.deepEqual(r.j, { error: "That job is finished and can't be reopened." });
  }
  assert.equal(await store.get("edit/" + NAME + ".json"), null, "nothing was saved with the refused report");
  assert.equal((await job(store, a.j.job.id)).state, "done");
  const late = await status(store, { job: a.j.job.id, edits: [{ name: NAME, file: F.main, preview: F.prev, recipe: RECIPE }] });
  assert.equal(late.s, 200, late.text);
  assert.deepEqual((await job(store, a.j.job.id)).edits, [NAME]);
  /* its own job is no longer handed back */
  assert.equal((await poll(store, { free: false })).j.job, null);
});

/* ---------- words, light and stale ---------- */
test("the jobs card words for a Mac job, and 'Mac mini stopped answering' after 10 silent minutes (worked out, never stored)", async () => {
  const base = { id: "jabcdef1", for: "mac", n: 10, total: 10, done: 3, styles: ["movie-dialogue"], model: "half" };
  assert.equal(E.jobWords({ ...base, state: "waiting" }), "Waiting for the Mac mini");
  assert.equal(E.jobWords({ ...base, state: "claimed" }), "Mac mini picked it up");
  assert.equal(E.jobWords({ ...base, state: "rendering" }), "Mac mini working: 3 of 10");
  assert.equal(E.jobWords({ ...base, state: "rendering", note: "rendering in After Effects" }), "Mac mini working: 3 of 10 · rendering in After Effects");
  assert.equal(E.jobWords({ ...base, state: "done", done: 8, error: "Made 8 of 10: two failed the checks" }), "Done: 8 edits");
  assert.equal(E.jobWords({ ...base, state: "waiting", for: undefined }), "Waiting for the cloud worker");
  assert.match(E.jobLine({ ...base, state: "waiting" }), /Half and half/);
  const fresh = { beat: { at: NOW - 9 * 60000 }, now: NOW }, quiet = { beat: { at: NOW - 10 * 60000 - 1 }, now: NOW };
  assert.equal(E.jobView({ ...base, state: "rendering" }, fresh).words, "Mac mini working: 3 of 10");
  assert.equal(E.jobView({ ...base, state: "rendering" }, quiet).words, "Mac mini stopped answering");
  assert.equal(E.jobView({ ...base, state: "claimed" }, { beat: null, now: NOW }).words, "Mac mini stopped answering");
  assert.equal(E.jobView({ ...base, state: "waiting" }, quiet).words, "Waiting for the Mac mini", "a waiting job just waits");
  assert.equal(E.jobView({ ...base, state: "done" }, quiet).words, "Done: 3 edits");

  const store = memoryDesk();
  const a = await make(store);
  await poll(store);
  const list = await call("/api/edits/jobs", { store, env: MAC, now: NOW + 11 * 60000 });
  assert.equal(list.j.jobs[0].words, "Mac mini stopped answering");
  assert.equal((await job(store, a.j.job.id)).state, "claimed", "stale is never stored");
  const back = await call("/api/edits/jobs", { store, env: MAC, now: NOW + 60000 });
  assert.equal(back.j.jobs[0].words, "Mac mini picked it up");
});

test("the Mac light: online after a poll, offline after 90 s of silence, Claude's login warning at 7 days, the last ring", async () => {
  const store = memoryDesk();
  await poll(store, { claudeLoginDays: 29, claudeLoginExpires: "2026-12-31", note: "idle" });
  const on = await call("/api/edits/overview", { store, env: MAC, now: NOW + 90000 });
  assert.equal(on.j.worker.online, true);
  assert.equal(on.j.worker.offlineSince, null);
  assert.equal(on.j.worker.loginWarn, false);
  assert.equal(on.j.worker.at, NOW);
  const off = await call("/api/edits/overview", { store, env: MAC, now: NOW + 90001 });
  assert.equal(off.j.worker.online, false);
  assert.equal(off.j.worker.offlineSince, NOW);
  assert.equal((await store.get("worker/beat.json", { type: "json" })).online, undefined, "the light is never stored");
  await poll(store, { claudeLoginDays: 7 });
  const warn = await call("/api/edits/overview", { store, env: MAC });
  assert.equal(warn.j.worker.loginWarn, true);
  const view = E.workerView({ name: "mac-mini", at: NOW, claudeLoginDays: null }, { at: NOW - 5, ok: true, status: 200, why: "make" }, NOW);
  assert.equal(view.loginWarn, false);
  assert.deepEqual(view.wake, { at: NOW - 5, ok: true, status: 200 });
  assert.equal(E.workerView(null, null, NOW), null);
});

/* ---------- the doorbell ---------- */
test("the doorbell rings once after Make, through ctx.after, with an empty body and no data; the result goes to worker/wake.json", async () => {
  const store = memoryDesk(), rings = [], later = [];
  const fetchImpl = async (url, init) => { rings.push({ url: String(url), init }); return new Response("{}", { status: 200 }); };
  const r = await make(store, { env: MAC_WAKE, fetchImpl, after: (p) => later.push(p) });
  assert.equal(r.s, 200, r.text);
  assert.equal(later.length, 1, "the ring goes through ctx.after");
  await Promise.all(later);
  assert.equal(rings.length, 1);
  assert.equal(rings[0].url, WAKE);
  assert.equal(rings[0].init.method, "POST");
  assert.equal(rings[0].init.body, "", "the ring carries nothing");
  assert.equal(rings[0].init.headers.Cache, "no");
  assert.equal(rings[0].init.headers.Firebase, "no");
  assert.ok(rings[0].init.signal, "a timeout");
  const wake = await store.get("worker/wake.json", { type: "json" });
  assert.deepEqual(wake, { at: NOW, ok: true, status: 200, why: "make" });
  assert.equal(JSON.stringify(wake).includes("ntfy"), false, "the address is never stored");
});

test("a failed ring never fails Make, decide or undo, and is written down as failed", async () => {
  const store = memoryDesk(), later = [];
  const r = await make(store, { env: MAC_WAKE, fetchImpl: throwing, after: (p) => later.push(p) });
  assert.equal(r.s, 200, r.text);
  await Promise.all(later);
  assert.deepEqual(await store.get("worker/wake.json", { type: "json" }), { at: NOW, ok: false, status: 0, why: "make" });
  const s2 = memoryDesk();
  const refused = await make(s2, { env: MAC_WAKE, fetchImpl: async () => new Response("", { status: 429 }), after: (p) => later.push(p) });
  assert.equal(refused.s, 200);
  await Promise.all(later);
  assert.equal((await s2.get("worker/wake.json", { type: "json" })).status, 429);
  /* no ctx.after: fired, its failure swallowed */
  const s3 = memoryDesk();
  const bare = await make(s3, { env: MAC_WAKE, fetchImpl: async () => { throw new Error("down"); } });
  assert.equal(bare.s, 200);
  /* decide and undo ring too, and never fail because of it */
  const s4 = memoryDesk(), drv = fakeDrive(), rang = [];
  const d = await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "reject", reason: "dark", note: "too dark" }, store: s4, drv, env: MAC_WAKE, fetchImpl: throwing, after: (p) => rang.push(p) });
  assert.equal(d.s, 200, d.text);
  const u = await call("/api/edits/undo", { method: "POST", body: { id: NAME }, store: s4, drv, env: MAC_WAKE, fetchImpl: throwing, after: (p) => rang.push(p) });
  assert.equal(u.s, 200, u.text);
  assert.equal(rang.length, 2);
  await Promise.all(rang);
  assert.equal((await s4.get("worker/wake.json", { type: "json" })).why, "undo");
});

test("no ring without EDITS_WAKE_URL, or with an address that isn't https://ntfy.sh/<long topic>", async () => {
  for (const url of [undefined, "", "http://ntfy.sh/madeuptopic_0123456789abcdefABCDEF-xyz", "https://example.com/madeuptopic_0123456789abcdefABCDEF", "https://ntfy.sh/short", "https://ntfy.sh/madeuptopic_0123456789abcdefABCDEF/extra"]) {
    const store = memoryDesk(), later = [], rings = [];
    const r = await make(store, { env: envOf({ EDITS_WORKER_MODE: "mac", EDITS_WAKE_URL: url }), fetchImpl: async (u) => { rings.push(u); return new Response(""); }, after: (p) => later.push(p) });
    assert.equal(r.s, 200, String(url));
    await Promise.all(later);
    assert.equal(rings.length, 0, String(url));
    assert.equal(await store.get("worker/wake.json"), null);
  }
  assert.equal(E.wakeUrl(() => WAKE), WAKE);
  /* without mac mode, Make never rings (today's behaviour) */
  const store = memoryDesk(), rings = [];
  await make(store, { env: envOf({ EDITS_WAKE_URL: WAKE }), fetchImpl: async (u) => { rings.push(u); return new Response(""); }, after: () => {} });
  assert.equal(rings.length, 0);
});

/* ---------- the recipe, the log and the decisions ---------- */
test("model, reference and job survive the recipe, reach the decision log and the scores; no lyric, path or model id", async () => {
  const clean = E.cleanRecipe(RECIPE);
  assert.equal(clean.model, "fable5");
  assert.equal(clean.ref, "7617209284463545630");
  assert.equal(clean.job, "jmb1x2y3abcd");
  assert.equal(clean.land_line, undefined);
  assert.equal(clean.path, undefined);
  assert.equal(clean.modelId, undefined);
  const store = memoryDesk(), drv = fakeDrive();
  const d = await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "reject", reason: "dark", note: "the middle is too dark" }, store, drv });
  assert.equal(d.s, 200, d.text);
  const [row] = await store.get("log/2026-12.json", { type: "json" });
  assert.equal(row.model, "fable5");
  assert.equal(row.ref, "7617209284463545630");
  assert.equal(row.job, "jmb1x2y3abcd");
  const rec = await store.get("decision/" + NAME + ".json", { type: "json" });
  assert.equal(rec.model, "fable5");
  assert.equal(rec.ref, "7617209284463545630");
  for (const bad of ["made-up lyric", "/Users/", "claude-made-up-9"]) assert.equal(JSON.stringify(row).includes(bad), false, bad);
  /* the job comes from what the worker told when the recipe has none */
  const s2 = memoryDesk(), drv2 = fakeDrive({ recipe: { ...RECIPE, job: undefined } });
  await s2.setJSON("edit/" + NAME + ".json", { name: NAME, file: F.main, job: "jtoldbyworker", recipe: E.cleanRecipe({ ...RECIPE, job: undefined }) });
  /* 7 Dec 2026 (bot uploads): a group is reviewed only once an account group handling it has a YouTube channel */
  const blocked = await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "approve" }, store: s2, drv: drv2 });
  assert.equal(blocked.s, 409); assert.equal(blocked.j.code, "needs-youtube"); assert.match(blocked.j.error, /is locked: Laura hasn't confirmed/);
  assert.equal(await s2.get("decision/" + NAME + ".json", { type: "json" }), null, "nothing decided");
  await s2.setJSON("banks/pages.json", [{ id: "pgsample01", family: "movie", styles: ["movie", "stock", "lines"], name: "Sample Page", tiktok: "", instagram: "", youtube: "example-page", warming: [], runBy: "", retired: false, access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "example-page" } } }]);
  await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "approve" }, store: s2, drv: drv2 });
  assert.equal((await s2.get("log/2026-12.json", { type: "json" }))[0].job, "jtoldbyworker");
  /* How it's learning: by model, by reference, by film; an old row with only the variant still counts by model */
  const s = E.scoresView([
    { choice: "approve", style: "movie-dialogue", model: "opus5", ref: "111", film: "film-a-2001" },
    { choice: "reject", reason: "dark", style: "movie-dialogue", model: "fable5", ref: "111", film: "film-a-2001" },
    { choice: "approve", style: "movie-dialogue", variant: "ae-fable5", film: "film-b-2002" },
  ], []);
  assert.deepEqual(s.models, [{ key: "fable5", approved: 1, rejected: 1, rate: 50 }, { key: "opus5", approved: 1, rejected: 0, rate: 100 }]);
  assert.deepEqual(s.refs, [{ key: "111", approved: 1, rejected: 1, rate: 50 }]);
  assert.deepEqual(s.films, [{ key: "film-a-2001", approved: 1, rejected: 1, rate: 50 }, { key: "film-b-2002", approved: 1, rejected: 0, rate: 100 }]);
});

test("decisions: behind the worker key, newest first, with name, model, reference, job and final; an undone one is gone; lastDecisionAt moves", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  await store.setJSON("log/2026-11.json", [{ id: "touchme__movie-dialogue__0ld00001", choice: "approve", reason: "", note: "", song: "touchme", style: "movie-dialogue", variant: "", at: NOW - 86400000 * 5 }]);
  const d = await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "reject", reason: "dark", note: "the middle is too dark" }, store, drv });
  assert.equal(d.s, 200, d.text);
  assert.equal((await store.get("worker/signal.json", { type: "json" })).lastDecisionAt, NOW);
  assert.equal((await poll(store)).j.lastDecisionAt, NOW);
  const r = await call("/api/edits/decisions?months=3", { cookie: false, headers: AUTH, store, now: NOW + 60000 });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j.rows.map((x) => x.name), [NAME, "touchme__movie-dialogue__0ld00001"]);
  const [x, old] = r.j.rows;
  assert.equal(x.id, NAME);
  assert.equal(x.choice, "reject");
  assert.equal(x.reason, "note", "2 Dec 2026: a reject is Luke's typed words; the Mac reads note");
  assert.equal(x.note, "the middle is too dark");
  assert.equal(x.model, "fable5");
  assert.equal(x.ref, "7617209284463545630");
  assert.equal(x.job, "jmb1x2y3abcd");
  assert.equal(x.film, "a-made-up-film-1999");
  assert.equal(x.final, false, "inside the 10-minute undo");
  assert.equal(old.final, true);
  assert.equal(old.model, "", "older decisions have no model");
  assert.equal(r.j.now, NOW + 60000);
  assert.equal(r.j.undoMinutes, 10);
  assert.equal(r.j.lastDecisionAt, NOW);
  const later = await call("/api/edits/decisions?months=1", { cookie: false, headers: AUTH, store, now: NOW + E.FINAL_MS });
  assert.deepEqual(later.j.rows.map((x) => [x.name, x.final]), [[NAME, true]], "months=1 reads this month only");
  /* undo: the row is gone, the signal moves */
  const u = await call("/api/edits/undo", { method: "POST", body: { id: NAME }, store, drv, now: NOW + 120000 });
  assert.equal(u.s, 200, u.text);
  assert.equal((await store.get("worker/signal.json", { type: "json" })).lastDecisionAt, NOW + 120000);
  const after = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store, now: NOW + 130000 });
  assert.deepEqual(after.j.rows.map((x) => x.name), ["touchme__movie-dialogue__0ld00001"]);
  assert.equal(JSON.stringify(after.j).includes("fileMAIN"), false, "no file ids");
});

/* ---------- the page ---------- */
test("HQ page: Made by (Opus 5 ticked), the Mac mini light, Claude's login warning, Mac minutes, jobs re-read after Make, new edits to load, By model / reference / film", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const make = js.slice(js.indexOf("function makeHtml"), js.indexOf("\n  function ", js.indexOf("function makeHtml") + 10));
  assert.match(make, /Made by/);
  /* 3 Dec 2026 (Make overhaul): Made by is a segmented control of real radios; the body takes the model picked */
  assert.match(make, /seg\("model"/);
  /* 7 Dec 2026 (Make rework): intended, every group's body carries model: m.model */
  assert.match(js, /model: m\.model/);
  assert.match(js, /model = keyIn\(ov\.models, mk\.model\) \? mk\.model : "opus5"/); /* 7 Dec 2026: part of a longer var line now */
  assert.match(js, /Mac mini online · idle/);
  assert.match(js, /Mac mini offline since /);
  assert.match(js, /The job waits until it is back\./);
  assert.match(js, /Claude's login on the Mac mini runs out in /);
  assert.match(js, /minutes on the Mac mini/);
  assert.match(js, /Math\.max\(30, n \* 15\)/);
  assert.match(js, /new edits · tap to load|new edit · tap to load/);
  for (const t of ["By model", "By reference", "By film"]) assert.ok(js.includes(t), t);
  assert.match(js, /when the Mac mini has made them/);
  /* the minute's check runs only while HQ has the focus and Luke touched it in the last 5 minutes */
  const check = js.slice(js.indexOf("function checkNew"), js.indexOf("\n  function ", js.indexOf("function checkNew") + 10));
  assert.match(check, /document\.hasFocus\(\)/);
  assert.match(check, /lastTouch/);
  /* after Make the jobs are read every 2 s for 30 s */
  assert.match(js, /2000/);
  assert.match(js, /30000/);
  /* Review stays blind: the card never names the model or the reference */
  const card = js.slice(js.indexOf("function card(it)"), js.indexOf("\n  function ", js.indexOf("function card(it)") + 10));
  assert.doesNotMatch(card, /model|\.ref\b/);
});

test("sample: a made-up Mac mini, Mac jobs and scores by model, reference and film", () => {
  const ov = Sample.sampleOverview(NOW);
  assert.equal(ov.mode, "mac");
  assert.equal(ov.worker.online, true);
  assert.ok(ov.jobs.some((j) => j.words === "Mac mini picked it up"));
  assert.ok(ov.jobs.some((j) => /^Mac mini working/.test(j.words)));
  const s = Sample.sampleScores();
  assert.ok(s.models.length && s.refs.length && s.films.length);
});

/* ---------- cancel (2 Dec 2026, Luke: "add the option to cancel edits, if we trigger the wrong one") ----------
   mac-worker/CANCEL.md (contract §12): POST /api/edits/cancel {job}, Luke only. waiting|queued|claimed|rendering ->
   "cancelled" (final). A Mac job a worker holds stays in held, "stopping", until the Mac acks {job, stopped:true}. */
const cancel = (store, id, o = {}) => call("/api/edits/cancel", { method: "POST", body: { job: id }, store, env: MAC, ...o });
const queue = (store) => store.get("worker/queue.json", { type: "json" });
/* a job claimed (and, with rendering, reported on) by the Mac */
async function claimed(store, { rendering = false } = {}) {
  const a = await make(store);
  await poll(store);
  if (rendering) await status(store, { job: a.j.job.id, state: "rendering", done: 1, note: "rendering edit 2" });
  return a.j.job.id;
}

test("cancel: Luke's login only (no cookie 401, the worker key 401, another origin 403); ?sample=1 saves nothing", async () => {
  const store = memoryDesk();
  const id = await claimed(store);
  const before = JSON.stringify([...store._map.entries()]);
  const none = await call("/api/edits/cancel", { method: "POST", cookie: false, body: { job: id }, store, env: MAC });
  assert.equal(none.s, 401);
  assert.deepEqual(none.j, { error: "Not logged in" });
  const worker = await call("/api/edits/cancel", { method: "POST", cookie: false, headers: AUTH, body: { job: id }, store, env: MAC });
  assert.equal(worker.s, 401, "the worker key can't cancel");
  const other = await call("/api/edits/cancel", { method: "POST", headers: { origin: "https://evil.example" }, body: { job: id }, store, env: MAC });
  assert.equal(other.s, 403);
  const sample = await call("/api/edits/cancel?sample=1", { method: "POST", body: { job: id }, store, env: MAC });
  assert.equal(sample.s, 200);
  assert.equal(sample.j.sample, true);
  assert.equal(sample.j.ok, false);
  assert.equal(JSON.stringify([...store._map.entries()]), before, "nothing was written");
  const get = await call("/api/edits/cancel", { store, env: MAC });
  assert.equal(get.s, 404, "a GET is not a cancel");
});

test("cancel: an unknown or bad job is 404; a done or failed job is 409 code finished and nothing is saved", async () => {
  const store = memoryDesk();
  for (const bad of ["jnothere123", "../x", "", 5]) {
    const r = await cancel(store, bad);
    assert.equal(r.s, 404, String(bad));
    assert.deepEqual(r.j, { error: "Unknown job." });
  }
  const id = await claimed(store);
  await status(store, { job: id, state: "done", done: 2 });
  const doneJob = JSON.stringify(await job(store, id));
  const r = await cancel(store, id);
  assert.equal(r.s, 409, r.text);
  assert.deepEqual(r.j, { error: "That job is finished and can't be cancelled.", code: "finished" });
  assert.equal(JSON.stringify(await job(store, id)), doneJob);
  const f = await claimed(store);
  await status(store, { job: f, state: "failed", error: "oops" });
  const rf = await cancel(store, f);
  assert.equal(rf.s, 409);
  assert.equal(rf.j.code, "finished");
  assert.equal((await job(store, f)).state, "failed");
});

test("cancel a waiting job: cancelled, not stopping, out of the queue, never claimed, no ring, the card says Cancelled", async () => {
  const store = memoryDesk(), later = [], rings = [];
  const a = await make(store, { now: NOW - 2000 });
  const r = await cancel(store, a.j.job.id, { env: MAC_WAKE, fetchImpl: async (u, i) => { rings.push(i); return new Response(""); }, after: (p) => later.push(p) });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.ok, true);
  assert.equal(r.j.job.state, "cancelled");
  assert.equal(r.j.job.stopping, false);
  assert.equal(r.j.job.words, "Cancelled");
  const kept = await job(store, a.j.job.id);
  assert.equal(kept.state, "cancelled");
  assert.equal(kept.cancelledAt, new Date(NOW).toISOString());
  assert.equal(kept.updatedAt, new Date(NOW).toISOString());
  assert.equal(kept.stopping, false);
  assert.deepEqual(await queue(store), { waiting: [], held: [], owners: {} });
  await Promise.all(later);
  assert.equal(rings.length, 0, "nobody needs telling about a job that never started");
  const p = await poll(store, { sweep: true });
  assert.equal(p.j.job, null);
  assert.deepEqual(p.j.cancel, [], "cancel is always a list");
  assert.equal((await job(store, a.j.job.id)).state, "cancelled");
});

test("cancel a claimed or rendering job: stopping, stays held, the doorbell rings once (empty, why cancel) and a failed ring never fails it", async () => {
  for (const rendering of [false, true]) {
    const store = memoryDesk(), later = [], rings = [];
    const id = await claimed(store, { rendering });
    const r = await cancel(store, id, { env: MAC_WAKE, now: NOW + 5000, fetchImpl: async (u, init) => { rings.push({ u: String(u), init }); return new Response("{}", { status: 200 }); }, after: (p) => later.push(p) });
    assert.equal(r.s, 200, r.text);
    assert.equal(r.j.job.state, "cancelled");
    assert.equal(r.j.job.stopping, true);
    assert.equal(r.j.job.words, "Cancelling… the Mac mini is stopping it");
    assert.deepEqual(await queue(store), { waiting: [], held: [id], owners: { [id]: "mac-mini" } }, "held: that is how the Mac is told");
    assert.equal(later.length, 1);
    await Promise.all(later);
    assert.equal(rings.length, 1);
    assert.equal(rings[0].u, WAKE);
    assert.equal(rings[0].init.body, "");
    assert.deepEqual(await store.get("worker/wake.json", { type: "json" }), { at: NOW + 5000, ok: true, status: 200, why: "cancel" });
  }
  const store = memoryDesk(), later = [];
  const id = await claimed(store);
  const r = await cancel(store, id, { env: MAC_WAKE, fetchImpl: throwing, after: (p) => later.push(p) });
  assert.equal(r.s, 200, r.text);
  await Promise.all(later);
  assert.equal((await store.get("worker/wake.json", { type: "json" })).ok, false);
  assert.equal((await job(store, id)).state, "cancelled");
});

test("cancel twice: the second answers 200 with the job as it is and writes nothing", async () => {
  const base = memoryDesk();
  const id = await claimed(base);
  const first = await cancel(base, id);
  assert.equal(first.s, 200);
  const writes = [];
  const store = { ...base, async setJSON(k, v, o) { writes.push(k); return base.setJSON(k, v, o); } };
  const again = await cancel(store, id, { now: NOW + 60000 });
  assert.equal(again.s, 200, again.text);
  assert.equal(again.j.ok, true);
  assert.equal(again.j.job.state, "cancelled");
  assert.equal(again.j.job.cancelledAt, new Date(NOW).toISOString(), "the first cancel's time");
  assert.deepEqual(writes, [], "no write");
});

test("poll: the Mac is told cancel:[id] (not resume), claims nothing while it is there, and the id stays held; another worker is not told", async () => {
  const store = memoryDesk();
  const id = await claimed(store);
  const next = await make(store, { now: NOW + 1000 });
  await cancel(store, id);
  const p = await poll(store, { free: true });
  assert.equal(p.s, 200, p.text);
  assert.deepEqual(p.j.cancel, [id]);
  assert.equal(p.j.job, null, "never handed back to resume");
  assert.equal(p.j.resume, false);
  assert.equal((await job(store, next.j.job.id)).state, "waiting", "no claim while a cancel is unanswered");
  assert.deepEqual((await queue(store)).held, [id]);
  const other = await poll(store, { worker: "mac-mini-2", free: false });
  assert.deepEqual(other.j.cancel, [], "only the worker holding it is told");
  assert.deepEqual((await queue(store)).held, [id], "another worker's poll never drops it");
  const again = await poll(store, { free: true, sweep: true });
  assert.deepEqual(again.j.cancel, [id], "told again until it acks");
});

test("poll: the claim branch never drops a held cancelled job that is still stopping", async () => {
  /* the held read sees it still waiting (a poll reserved it), then it is claimed and cancelled before this poll's claim */
  const base = memoryDesk();
  const id = await claimed(base);
  await cancel(base, id);
  const real = await job(base, id);
  let stale = true;
  const store = { ...base, async get(k, o) {
    if (stale && k === "jobs/" + id + ".json") { stale = false; return { ...real, state: "waiting", worker: undefined, stopping: undefined }; }
    return base.get(k, o);
  } };
  const p = await poll(store, { free: true });
  assert.equal(p.s, 200, p.text);
  assert.equal(p.j.job, null);
  assert.deepEqual((await queue(base)).held, [id], "still held: the Mac must still hear it");
  assert.deepEqual((await queue(base)).owners, { [id]: "mac-mini" });
  assert.deepEqual((await poll(base)).j.cancel, [id]);
});

test("status on a cancelled job: state, done, error or note -> 409 code cancelled, nothing saved; edits alone are saved", async () => {
  const store = memoryDesk();
  const id = await claimed(store, { rendering: true });
  await cancel(store, id);
  const before = JSON.stringify(await job(store, id));
  for (const body of [{ state: "rendering" }, { state: "done", done: 2 }, { done: 2 }, { error: "oops" }, { note: "rendering edit 3" }, { state: "failed", edits: [{ name: NAME, file: F.main, recipe: RECIPE }] }]) {
    const r = await status(store, { job: id, ...body });
    assert.equal(r.s, 409, JSON.stringify(body));
    assert.deepEqual(r.j, { error: "That job was cancelled.", code: "cancelled" });
  }
  assert.equal(await store.get("edit/" + NAME + ".json"), null, "edits in a refused body are not saved");
  assert.equal(JSON.stringify(await job(store, id)), before);
  const late = await status(store, { job: id, edits: [{ name: NAME, file: F.main, preview: F.prev, recipe: RECIPE }] });
  assert.equal(late.s, 200, late.text);
  assert.ok(await store.get("edit/" + NAME + ".json"));
  const kept = await job(store, id);
  assert.deepEqual(kept.edits, [NAME]);
  assert.equal(kept.state, "cancelled");
  assert.equal(kept.stopping, true, "edits alone are not the ack");
  /* the GET still shows it */
  const g = await call("/api/edits/status?job=" + id, { cookie: false, headers: AUTH, store });
  assert.equal(g.j.job.state, "cancelled");
});

/* review fix (2 Dec 2026): an older worker meets the cancel as a 409, goes quiet and never acks. Without an escape
   hatch the queue stayed blocked for good ("Cancelling…" forever, nothing else claimed). */
test("poll: an idle poll (free, no job) from the stopping job's worker, STOP_GRACE_MS after the cancel, is its ack and the next job is claimed", async () => {
  const store = memoryDesk();
  const id = await claimed(store, { rendering: true });
  const next = await make(store, { now: NOW + 1000 });
  await cancel(store, id, { now: NOW + 2000 });
  const t0 = NOW + 2000;
  /* still busy (not free, or still on the job): told, nothing claimed, however long it takes */
  for (const body of [{ free: false, job: id }, { free: true, job: id }, { free: false }]) {
    const p = await poll(store, { ...body, sweep: true }, { now: t0 + 24 * 3600 * 1000 });
    assert.deepEqual(p.j.cancel, [id], JSON.stringify(body));
    assert.equal(p.j.job, null);
  }
  /* idle, but the cancel is fresh: told again, no claim (the ack has time to arrive) */
  const fresh = await poll(store, { free: true }, { now: t0 + E.STOP_GRACE_MS - 1 });
  assert.deepEqual(fresh.j.cancel, [id]);
  assert.equal(fresh.j.job, null);
  assert.equal((await job(store, id)).stopping, true);
  /* another worker's idle poll is not this worker's ack */
  const other = await poll(store, { worker: "mac-mini-2", free: false }, { now: t0 + 3600 * 1000 });
  assert.deepEqual(other.j.cancel, []);
  assert.equal((await job(store, id)).stopping, true);
  /* idle and old enough: that is the ack; it leaves held and the same poll claims the next job */
  const at = t0 + E.STOP_GRACE_MS;
  const p = await poll(store, { free: true }, { now: at });
  assert.equal(p.s, 200, p.text);
  assert.deepEqual(p.j.cancel, []);
  assert.equal(p.j.job && p.j.job.id, next.j.job.id, "the queue moves again");
  const kept = await job(store, id);
  assert.equal(kept.state, "cancelled");
  assert.equal(kept.stopping, false);
  assert.equal(kept.stoppedAt, new Date(at).toISOString());
  assert.deepEqual((await queue(store)).held, [next.j.job.id]);
  /* the card stops saying Cancelling… */
  const list = await call("/api/edits/jobs", { store, env: MAC, now: at + 1000 });
  assert.equal(list.j.jobs.find((j) => j.id === id).words, "Cancelled");
  /* a late real ack from a new worker changes nothing and is not an error */
  const ack = await status(store, { job: id, stopped: true }, { now: at + 5000 });
  assert.equal(ack.s, 200, ack.text);
  assert.equal((await job(store, id)).stoppedAt, new Date(at).toISOString());
});

test("the Mac's ack {job, stopped:true}: stopping false, stoppedAt, leaves held, the next poll claims the next job; a second ack changes nothing", async () => {
  const store = memoryDesk();
  const id = await claimed(store, { rendering: true });
  const next = await make(store, { now: NOW + 1000 });
  await status(store, { job: id, edits: [{ name: NAME, file: F.main, preview: F.prev, recipe: RECIPE }] });
  await cancel(store, id);
  const ack = await status(store, { job: id, stopped: true }, { now: NOW + 9000 });
  assert.equal(ack.s, 200, ack.text);
  const kept = await job(store, id);
  assert.equal(kept.state, "cancelled");
  assert.equal(kept.stopping, false);
  assert.equal(kept.stoppedAt, new Date(NOW + 9000).toISOString());
  assert.equal(kept.beatAt, new Date(NOW + 9000).toISOString());
  assert.equal(ack.j.job.words, "Cancelled · 1 edit already in Review");
  assert.deepEqual((await queue(store)).held, []);
  const p = await poll(store, { free: true });
  assert.deepEqual(p.j.cancel, []);
  assert.equal(p.j.job.id, next.j.job.id, "free again: the next job is claimed");
  const writes = [];
  const wrapped = { ...store, async setJSON(k, v, o) { writes.push(k); return store.setJSON(k, v, o); } };
  const twice = await status(wrapped, { job: id, stopped: true }, { now: NOW + 20000 });
  assert.equal(twice.s, 200);
  assert.deepEqual(writes, [], "a repeated ack writes nothing");
  /* with edits already delivered, the ack may carry them */
  const s2 = memoryDesk();
  const id2 = await claimed(s2, { rendering: true });
  await cancel(s2, id2);
  const withEdits = await status(s2, { job: id2, stopped: true, edits: [{ name: NAME, file: F.main, preview: F.prev, recipe: RECIPE }] });
  assert.equal(withEdits.s, 200, withEdits.text);
  assert.deepEqual((await job(s2, id2)).edits, [NAME]);
  assert.equal((await job(s2, id2)).stopping, false);
});

test("an ack on a job that isn't cancelled writes nothing", async () => {
  const base = memoryDesk();
  const id = await claimed(base, { rendering: true });
  const before = JSON.stringify(await job(base, id));
  const writes = [];
  const store = { ...base, async setJSON(k, v, o) { writes.push(k); return base.setJSON(k, v, o); } };
  const r = await status(store, { job: id, stopped: true }, { now: NOW + 5000 });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(writes, []);
  assert.equal(JSON.stringify(await job(base, id)), before);
  assert.equal("stoppedAt" in (await job(base, id)), false);
});

test("cancel and claim at the same moment: either the claim never happens, or the Mac holds it and is told", async () => {
  for (let i = 0; i < 6; i++) {
    const store = memoryDesk();
    const a = await make(store);
    const [p, c] = await Promise.all(i % 2 ? [poll(store), cancel(store, a.j.job.id)] : [cancel(store, a.j.job.id), poll(store)].reverse());
    assert.equal(c.s, 200, c.text);
    assert.equal(p.s, 200, p.text);
    const j = await job(store, a.j.job.id), q = await queue(store);
    assert.equal(j.state, "cancelled");
    if (j.stopping) {
      assert.equal(j.worker, "mac-mini");
      assert.deepEqual(q.held, [a.j.job.id]);
      assert.deepEqual((await poll(store)).j.cancel, [a.j.job.id]);
    } else {
      assert.deepEqual(q.held, []);
      assert.deepEqual(q.waiting, []);
      const again = await poll(store);
      assert.equal(again.j.job, null);
      assert.deepEqual(again.j.cancel, []);
    }
  }
  /* cancel first: the claim skips it. claim first: the cancel says stopping */
  const s1 = memoryDesk();
  const a = await make(s1);
  await cancel(s1, a.j.job.id);
  assert.equal((await poll(s1)).j.job, null);
  assert.equal((await job(s1, a.j.job.id)).worker, undefined);
  const s2 = memoryDesk();
  const id = await claimed(s2);
  assert.equal((await cancel(s2, id)).j.job.stopping, true);
});

test("sweep: a stopping held id stays; a cancelled id left in waiting is dropped", async () => {
  const store = memoryDesk();
  const id = await claimed(store);
  await cancel(store, id);
  const w = await make(store, { now: NOW + 1000 });
  await cancel(store, w.j.job.id);
  await store.setJSON("worker/queue.json", { waiting: [w.j.job.id], held: [id], owners: { [id]: "mac-mini" } });
  const p = await poll(store, { free: false, sweep: true });
  assert.equal(p.s, 200, p.text);
  assert.deepEqual(await queue(store), { waiting: [], held: [id], owners: { [id]: "mac-mini" } });
  /* a cancelled held job that is not stopping leaves held like a finished one */
  await store.setJSON("jobs/" + id + ".json", { ...(await job(store, id)), stopping: false });
  await poll(store, { free: false });
  assert.deepEqual((await queue(store)).held, []);
});

test("the jobs card words for a cancelled job: Cancelling…, Cancelled · stopped when back (Mac stale), Cancelled · N edits already in Review", () => {
  const base = { id: "jabcdef1", for: "mac", n: 10, total: 10, done: 3, styles: ["movie-dialogue"], state: "cancelled", worker: "mac-mini" };
  const fresh = { beat: { at: NOW - 9 * 60000 }, now: NOW }, quiet = { beat: { at: NOW - 10 * 60000 - 1 }, now: NOW };
  assert.equal(E.jobWords({ ...base, stopping: true }, fresh), "Cancelling… the Mac mini is stopping it");
  assert.equal(E.jobWords({ ...base, stopping: true }, quiet), "Cancelled · the Mac mini stops it when it is back");
  assert.equal(E.jobWords({ ...base, stopping: true }, { beat: null, now: NOW }), "Cancelled · the Mac mini stops it when it is back");
  assert.equal(E.jobWords({ ...base, stopping: true }), "Cancelling… the Mac mini is stopping it", "without o the stale rule isn't applied");
  assert.equal(E.jobWords({ ...base, stopping: false }, fresh), "Cancelled");
  assert.equal(E.jobWords({ ...base, stopping: false, edits: ["a"] }, fresh), "Cancelled · 1 edit already in Review");
  assert.equal(E.jobWords({ ...base, stopping: false, edits: ["a", "b"] }, quiet), "Cancelled · 2 edits already in Review");
  assert.equal(E.jobWords({ ...base, for: undefined, stopping: false }), "Cancelled", "a cloud job too");
});

test("a queued cloud job can be cancelled; a late cloud status is 409 cancelled; without mac mode (or Drive) the cancel route still works and nothing else changes", async () => {
  const store = memoryDesk();
  const old = await E.createJob(store, { song: "touchme", styles: ["movie-dialogue"], n: 2, lang: "en", seconds: 31, model: "opus5" }, NOW - 60000);
  await status(store, { job: old.id, state: "queued" });
  assert.equal((await job(store, old.id)).state, "queued");
  const r = await cancel(store, old.id, { env: envOf({ GOOGLE_SA_KEY: "", EDITS_DRIVE_FOLDER_ID: "" }) });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.job.state, "cancelled");
  assert.equal(r.j.job.stopping, false);
  assert.equal(r.j.job.words, "Cancelled");
  const late = await status(store, { job: old.id, state: "rendering", done: 1 });
  assert.equal(late.s, 409);
  assert.equal(late.j.code, "cancelled");
  /* a waiting cloud job, no mac mode: no queue file appears */
  const c = await make(store, { env: envOf() });
  const rc = await cancel(store, c.j.job.id, { env: envOf() });
  assert.equal(rc.s, 200, rc.text);
  assert.equal(rc.j.job.state, "cancelled");
  assert.equal(await store.get("worker/queue.json"), null);
  /* a finished job leaves the 409 for the status call unchanged */
  const s2 = memoryDesk();
  const d = await claimed(s2);
  await status(s2, { job: d, state: "done", done: 2 });
  assert.deepEqual((await status(s2, { job: d, state: "rendering" })).j, { error: "That job is finished and can't be reopened." });
});

test("HQ page: a Cancel button on open jobs with an inline confirm (Yes, cancel / Keep it), no button on finished ones, the jobs followed after", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const jobs = js.slice(js.indexOf("function jobsHtml"), js.indexOf("function onlyScenes")); /* the card and its buttons (jobActs) */
  assert.match(jobs, /data-ejcancel/);
  assert.match(jobs, /waiting\|queued\|claimed\|rendering/);
  assert.match(jobs, /cancelled/, "a cancelled card gets the finished look");
  assert.match(js, /Cancel this job\? Edits already in Review stay\./);
  assert.match(js, /Yes, cancel/);
  assert.match(js, /Keep it/);
  assert.match(js, /post\("cancel", \{ job: /);
  assert.doesNotMatch(js, /window\.confirm|[^.\w]confirm\(/, "an inline confirm, never the browser's");
  const yes = js.slice(js.indexOf("function cancelJob"), js.indexOf("\n  function ", js.indexOf("function cancelJob") + 10));
  assert.match(yes, /followJobs\(/);
  assert.match(yes, /Sample: nothing is saved\./);
});

test("HQ page: a failed cancel keeps its words through a redraw (state.jerr), even when the job has just finished", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const src = js.slice(js.indexOf("function jobActs"), js.indexOf("function onlyScenes"));
  const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const state = { jcancel: "", jbusy: "", jerr: { id: "jaaaaaaa1", text: "That job is finished and can't be cancelled." } };
  const jobActs = new Function("state", "esc", src + "\nreturn jobActs;")(state, esc);
  const done = jobActs({ id: "jaaaaaaa1", state: "done" });
  assert.match(done, /data-jerr="jaaaaaaa1">That job is finished and can&#?\w*;?t be cancelled\.|data-jerr="jaaaaaaa1">That job is finished and can't be cancelled\./);
  assert.doesNotMatch(done, /hidden/);
  assert.match(jobActs({ id: "jaaaaaaa1", state: "rendering" }), /data-jerr="jaaaaaaa1">.*can't be cancelled/);
  assert.equal(jobActs({ id: "jbbbbbbb2", state: "done" }), "", "another finished card: nothing");
  assert.match(jobActs({ id: "jbbbbbbb2", state: "waiting" }), /data-jerr="jbbbbbbb2" hidden>/);
  state.jerr = null;
  assert.equal(jobActs({ id: "jaaaaaaa1", state: "done" }), "");
  /* the error lives in state, not only in the DOM; Cancel / Keep it / Yes clear it */
  const yes = js.slice(js.indexOf("function cancelJob"), js.indexOf("function followJobs"));
  assert.match(yes, /state\.jerr = \{ id: id, text: text \}/);
  assert.doesNotMatch(yes, /querySelector\('\[data-jerr/);
  assert.match(js, /data-ejcancel"\)\) \{[^}]*state\.jerr = null/);
  assert.match(js, /data-ejkeep"\)\) \{[^}]*state\.jerr = null/);
});

test("sample: one cancelled job", () => {
  const jobs = Sample.sampleJobs(NOW);
  const c = jobs.filter((j) => j.state === "cancelled");
  assert.equal(c.length, 1);
  assert.match(c[0].words, /^Cancelled/);
});

/* 2 Dec 2026: Reject is typed only. The Mac's learning reads note; the row keeps its shape (reason + note), an old
   row with a preset reason reads as before, and an approve can carry an optional note. */
test("decisions keep their row shape: typed reject (reason note), old preset row, approve with a note", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  await store.setJSON("log/2026-11.json", [{ id: "touchme__movie-dialogue__0ld00002", choice: "reject", reason: "dark", note: "", song: "touchme", style: "movie-dialogue", variant: "", at: NOW - 86400000 * 3 }]);
  const d = await call("/api/edits/decide", { method: "POST", body: { id: NAME, choice: "approve", note: "the look before the drop" }, store, drv });
  assert.equal(d.s, 200, d.text);
  const r = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store, now: NOW + 60000 });
  assert.equal(r.s, 200, r.text);
  const [mine, old] = r.j.rows;
  assert.deepEqual([mine.choice, mine.reason, mine.note], ["approve", "", "the look before the drop"]);
  assert.deepEqual([old.choice, old.reason, old.note], ["reject", "dark", ""]);
  for (const k of ["name", "id", "choice", "reason", "note", "model", "ref", "job", "song", "style", "film", "scene", "tone", "at", "final"]) assert.ok(k in mine && k in old, k);
});

test("Codex opt-in needs a live capable Mac and a single supported look. An older worker cannot claim it", async () => {
  const store=memoryDesk();
  const body={song:"touchme",mood:"sensual",genre:"romance",editStyle:"flow",n:1,model:"codex"};
  const push=(d={},now=NOW)=>call("/api/edits/jobs",{store,method:"POST",body:{...body,...d},env:MAC,now});
  assert.match((await push()).j.error,/offline/);
  await poll(store,{free:false,codex:true,styles:["flow","lyric","dialogue"]});
  assert.equal((await call("/api/edits/overview",{store,env:MAC})).j.models.at(-1).key,"codex");
  assert.match((await push({editStyle:"dialogue"})).j.error,/Flow/);
  assert.match((await push({look:"mix"})).j.error,/Flow/);
  assert.match((await push({},NOW+E.OFFLINE_MS+1)).j.error,/offline/);
  const made=await push();
  assert.equal(made.j.job?.model,"codex",made.j.error);
  assert.equal((await poll(store,{codex:false})).j.job,null);
  const got=(await poll(store,{codex:true})).j;
  assert.equal(got.job.id,made.j.job.id);
  assert.equal(got.job.model,"codex");
  assert.equal((await poll(store,{codex:false})).j.job,null);
});
