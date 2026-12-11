/* HQ Edits: clearing failed jobs from Make's list (11 Dec 2026, Luke: "add me the option to cancel the job failed
   things, because they clutter"). What it pins:
   - POST /api/edits/jobs/clear { job } | { all: "failed" }: Luke's login only, same origin; ?sample=1 writes nothing;
   - only a failed or cancelled job can be cleared: an open job, a done job and a cancel the Mac mini is still
     stopping are 409 (code "open") and nothing is written; an unknown job is 404;
   - the record is never deleted and its state is untouched (cleared: true + clearedAt are added), so the Mac mini's
     poll and the states it reads are the same;
   - GET jobs and the overview leave cleared jobs out;
   - the page: a Clear button on failed and cancelled cards (not done ones), and "Clear all failed" with one inline
     confirm when there are 2 or more.
   The Blob store is the in-memory desk; every name, id and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-11T18:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const MAC = (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
/* no Google key: the overview answers without Drive (the jobs are still there) */
const NODRIVE = (k) => (k === "GOOGLE_SA_KEY" ? undefined : MAC(k));
const LOGINS = memoryDesk();
const throwing = () => { throw new Error("no network in tests"); };

function fakeDrive() {
  const map = { "1 Review": "REVIEWFOLDER01", "0 Songs": "SONGSFOLDER001" };
  return {
    async path(root, p) { return map[p] || null; },
    async list() { return []; },
    async folders(id) { return id === map["0 Songs"] ? [{ id: "FOLDERTOUCHME1", name: "touchme" }] : []; },
    async named(ids, name) { return name === "timings.json" && ids.includes("FOLDERTOUCHME1") ? [{ id: "timings1", parents: ["FOLDERTOUCHME1"] }] : []; },
    async move() {}, async readJSON() { return {}; }, async stream() { return new Response(""); },
  };
}
async function call(path, { method = "GET", body, cookie = true, headers = {}, env = MAC, store } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env, prod: false, store: () => store, auth: () => LOGINS, drive: fakeDrive(), now: () => NOW, fetch: throwing, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const clear = (store, body, o = {}) => call("/api/edits/jobs/clear", { method: "POST", body, store, ...o });
const job = (store, id) => store.get("jobs/" + id + ".json", { type: "json" });
const snap = (store) => JSON.stringify([...store._map.entries()]);

/* jobs put straight in the store, as the Mac mini leaves them */
const at = (m) => new Date(NOW - m * 60000).toISOString();
const J = (id, state, extra = {}) => ({ id, state, for: "mac", song: "touchme", styles: ["movie-dialogue"], n: 2, seconds: 30, lang: "en", createdAt: at(60), updatedAt: at(30), ...extra });
async function seed(store, jobs) { for (const j of jobs) await store.setJSON("jobs/" + j.id + ".json", j); }
const FAILED1 = J("jclr0001", "failed", { error: "made-up render error" });
const FAILED2 = J("jclr0002", "failed", { error: "another made-up error" });
const GONE = J("jclr0003", "cancelled", { cancelledAt: at(20) });
const DONE = J("jclr0004", "done", { done: 2 });
const WAITING = J("jclr0005", "waiting");
const RENDERING = J("jclr0006", "rendering", { worker: "mac-mini" });
const STOPPING = J("jclr0007", "cancelled", { worker: "mac-mini", stopping: true, cancelledAt: at(1) });
const ALL = [FAILED1, FAILED2, GONE, DONE, WAITING, RENDERING, STOPPING];

test("jobs/clear: Luke's login only (no cookie 401, the worker key 401, another origin 403); ?sample=1 writes nothing; GET is not a clear", async () => {
  const store = memoryDesk();
  await seed(store, ALL);
  const before = snap(store);
  const none = await call("/api/edits/jobs/clear", { method: "POST", cookie: false, body: { job: FAILED1.id }, store });
  assert.equal(none.s, 401);
  const worker = await call("/api/edits/jobs/clear", { method: "POST", cookie: false, headers: AUTH, body: { job: FAILED1.id }, store });
  assert.equal(worker.s, 401, "the worker key can't clear");
  const other = await clear(store, { job: FAILED1.id }, { headers: { origin: "https://evil.example" } });
  assert.equal(other.s, 403);
  const sample = await call("/api/edits/jobs/clear?sample=1", { method: "POST", body: { all: "failed" }, store });
  assert.equal(sample.s, 200);
  assert.equal(sample.j.sample, true);
  assert.equal(sample.j.ok, false);
  assert.equal(snap(store), before, "nothing was written");
  assert.equal((await call("/api/edits/jobs/clear", { store })).s, 404);
});

test("jobs/clear {job}: a failed job is marked cleared + clearedAt; state and everything else stay; a second clear writes nothing", async () => {
  const store = memoryDesk();
  await seed(store, ALL);
  const r = await clear(store, { job: FAILED1.id });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j, { ok: true, cleared: [FAILED1.id] });
  assert.deepEqual(await job(store, FAILED1.id), { ...FAILED1, cleared: true, clearedAt: new Date(NOW).toISOString() });
  const before = snap(store);
  const again = await clear(store, { job: FAILED1.id });
  assert.equal(again.s, 200);
  assert.deepEqual(again.j, { ok: true, cleared: [] });
  assert.equal(snap(store), before);
  const c = await clear(store, { job: GONE.id });
  assert.deepEqual(c.j.cleared, [GONE.id], "a cancelled job can be cleared too");
  assert.equal((await job(store, GONE.id)).state, "cancelled");
});

test("jobs/clear: open, done and still-stopping jobs are 409 code open (plain words); unknown is 404; a bad body is 400; nothing is written", async () => {
  const store = memoryDesk();
  await seed(store, ALL);
  const before = snap(store);
  for (const [j, words] of [[WAITING, /still open\. Cancel it first/], [RENDERING, /still open/], [DONE, /finished fine: it stays/], [STOPPING, /still stopping/]]) {
    const r = await clear(store, { job: j.id });
    assert.equal(r.s, 409, j.id);
    assert.equal(r.j.code, "open");
    assert.match(r.j.error, words);
  }
  for (const bad of ["jnothere123", "../x", "", 5, undefined]) {
    const r = await clear(store, { job: bad });
    assert.equal(r.s, 404, String(bad));
    assert.deepEqual(r.j, { error: "Unknown job." });
  }
  assert.equal((await clear(store, { all: "done" })).s, 400);
  assert.equal(snap(store), before);
});

test("jobs/clear {all: \"failed\"}: every failed and cancelled job (not a stopping one, never open or done ones)", async () => {
  const store = memoryDesk();
  await seed(store, ALL);
  const r = await clear(store, { all: "failed" });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j.cleared.slice().sort(), [FAILED1.id, FAILED2.id, GONE.id]);
  for (const j of [DONE, WAITING, RENDERING, STOPPING]) assert.deepEqual(await job(store, j.id), j, j.id + " untouched");
  assert.deepEqual((await clear(store, { all: "failed" })).j, { ok: true, cleared: [] }, "nothing left to clear");
});

test("GET jobs and the overview leave cleared jobs out (and still fill up to 20 from older ones)", async () => {
  const store = memoryDesk();
  const many = Array.from({ length: 25 }, (_, i) => J("jaold" + String(i).padStart(4, "0"), "done"));
  await seed(store, [...many, ...ALL]);
  await clear(store, { all: "failed" });
  const ids = (await call("/api/edits/jobs", { store })).j.jobs.map((j) => j.id);
  assert.equal(ids.length, 20);
  for (const gone of [FAILED1.id, FAILED2.id, GONE.id]) assert.ok(!ids.includes(gone), gone);
  assert.ok(ids.includes(WAITING.id) && ids.includes(STOPPING.id) && ids.includes(DONE.id));
  const ov = await call("/api/edits/overview", { store, env: NODRIVE });
  assert.equal(ov.s, 200, ov.text);
  assert.deepEqual(ov.j.jobs.map((j) => j.id), ids);
  assert.equal((await E.listJobs(store, 20)).filter((j) => j.cleared).length, 0);
});

test("the Mac mini is untouched: the poll still claims the waiting job; a cleared job's state reads the same", async () => {
  const store = memoryDesk();
  await seed(store, [FAILED1, WAITING]);
  await store.setJSON("worker/queue.json", { waiting: [WAITING.id], held: [], owners: {} });
  await clear(store, { job: FAILED1.id });
  const p = await call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, body: { worker: "mac-mini", v: 1, free: true } });
  assert.equal(p.s, 200, p.text);
  assert.equal(p.j.job.id, WAITING.id);
  assert.equal(p.j.job.state, "claimed");
  assert.equal(p.j.job.cleared, undefined);
  assert.equal((await job(store, FAILED1.id)).state, "failed", "the record and its state stay");
});

test("docs: the route is in edits.mjs's header comment", () => {
  const src = readFileSync(new URL("../netlify/functions/edits.mjs", import.meta.url), "utf8");
  assert.match(src.slice(0, src.indexOf("import ")), /POST \/api\/edits\/jobs\/clear/);
});

/* ---------- the page ---------- */
function page(postJSON) {
  const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const mem = {};
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample: false, postJSON: postJSON || (() => Promise.resolve({ s: 200, j: { ok: true, cleared: [] } })) };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc; win.fetch = ctx.fetch;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return win.HQEdits;
}
const OV = (jobs) => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac", jobs: jobs.map((j) => E.jobView(j)) });
const card = (h, id) => { const i = h.indexOf('id="job-' + id + '"'); return h.slice(i, h.indexOf("</article>", i)); };

test("page: Clear on failed and cancelled cards only (not done, open or stopping); 44 px text button", () => {
  const P = page();
  const h = P.jobsHtml(OV(ALL));
  for (const j of [FAILED1, FAILED2, GONE]) assert.match(card(h, j.id), new RegExp('data-ejclear="' + j.id + '"'), j.id);
  for (const j of [DONE, WAITING, RENDERING, STOPPING]) assert.doesNotMatch(card(h, j.id), /data-ejclear/, j.id);
  assert.match(card(h, FAILED1.id), /class="fm-text" data-ejclear="jclr0001"[^>]*>Clear<\/button>/);
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(css, /\.fm-text\{[^}]*min-height:44px/);
});

test("page: Clear all failed shows with 2 or more, asks once (Clear N failed jobs?), then posts {all: failed} and drops them", async () => {
  const sent = [];
  const P = page((u, b) => { sent.push([u, b]); return Promise.resolve({ s: 200, j: { ok: true, cleared: [FAILED1.id, FAILED2.id, GONE.id] } }); });
  assert.equal(P.clearAllHtml([E.jobView(FAILED1), E.jobView(DONE)]), "", "one failed job: no Clear all");
  const ov = OV(ALL);
  let h = P.jobsHtml(ov);
  assert.match(h, /data-ejclrall="1">Clear all failed \(3\)<\/button>/);
  assert.ok(h.indexOf("data-ejclrall") < h.indexOf('class="edjobs"'), "above the list");
  P.jobsState().jclearAll = true;
  h = P.jobsHtml(ov);
  assert.match(h, /Clear 3 failed jobs\?/);
  assert.match(h, /data-ejclrallyes="1">Yes, clear 3<\/button>/);
  assert.match(h, /data-ejclrallno="1">Keep them<\/button>/);
  P.clearJobs({ all: "failed" });
  await new Promise((r) => setImmediate(r));
  assert.equal(sent.length, 1);
  assert.match(sent[0][0], /jobs\/clear$/);
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0][1])), { all: "failed" });
  const left = P.jobsState().overview.jobs.map((j) => j.id);
  assert.deepEqual(left.sort(), [DONE.id, WAITING.id, RENDERING.id, STOPPING.id].sort());
  assert.equal(P.jobsState().jclearAll, false);
});

test("page: one Clear posts {job}; a refusal keeps its words on the card", async () => {
  const P = page(() => Promise.resolve({ s: 409, j: { error: "That job is still open. Cancel it first, then clear it.", code: "open" } }));
  const ov = OV([FAILED1, DONE]);
  P.jobsHtml(ov);
  P.clearJobs({ job: FAILED1.id });
  await new Promise((r) => setImmediate(r));
  const h = P.jobsHtml(ov);
  assert.match(card(h, FAILED1.id), /class="ferr" data-jerr="jclr0001">That job is still open/);
  assert.equal(P.jobsState().overview.jobs.length, 2, "nothing dropped");
});
