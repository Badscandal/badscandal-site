import {requestCut,editor,DIRECT,statusOf,reviewed} from "./direct-fixture.mjs";
/* HQ › Social Farm › Edits: style banks through the routes (stage C, 5 Dec 2026; netlify/functions/edits.mjs,
   netlify/lib/posts.mjs, netlify/lib/banks.mjs). Luke: "start with c". Spec:
   docs/superpowers/specs/2026-12-05-hq-style-banks-design.md.
   Pinned here: styles and pages are Luke's login only; Make needs a style; the Mac mini's contract is unchanged (no
   presetId in what it reads); decide carries the job's style; Review and Ready to post are labelled by style
   (Unsorted for old edits); taking an edit for a page has one winner; put back, sort, the tracking page; ?sample=1
   writes nothing. Drive is a fake, the Blob store is the in-memory desk, every name, id and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import * as B from "../netlify/lib/banks.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import * as People from "../netlify/lib/people.mjs";

const NOW = Date.parse("2026-12-05T15:00:00Z");
const H = 3600000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const JOB = "jmb1x2y3abcd";
const NAME = "touchme__movie-dialogue__3fa91c07";
const F = { main: "fileMAIN000001", prev: "filePREV000001", json: "fileJSON000001" };
const RECIPE = { id: NAME, song: "touchme", style: "movie-dialogue", model: "fable5", ref: "7617209284463545630", job: JOB, tone: "heartbreak", film: "a-made-up-film-1999", scene: "t6375-6390", duration: 30.2 };
function fakeDrive({ recipe = RECIPE } = {}) {
  const map = { "1 Review": "REVIEWFOLDER01", "0 Songs": "SONGSFOLDER001" };
  const files = [
    { id: F.main, name: NAME + ".mp4", size: "9000000", createdTime: "2026-12-05T14:00:00Z" },
    { id: F.prev, name: NAME + ".preview.mp4", size: "1500000", createdTime: "2026-12-05T14:00:00Z" },
    { id: F.json, name: NAME + ".json", size: "900", createdTime: "2026-12-05T14:00:00Z" },
  ];
  return {
    async path(root, p, make) { if (map[p]) return map[p]; if (!make) return null; return (map[p] = "MADE" + p.length + "FOLDER0"); },
    async list(id) { return id === map["1 Review"] ? files : []; },
    async folders(id) { return id === map["0 Songs"] ? [{ id: "FOLDERTOUCHME1", name: "touchme" }] : []; },
    async named(ids, name) { return name === "timings.json" && ids.includes("FOLDERTOUCHME1") ? [{ id: "timings1", parents: ["FOLDERTOUCHME1"] }] : []; },
    async move() {}, async readJSON() { return { ...recipe }; }, async stream() { return new Response(""); },
  };
}
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER, ...o })[k];
const MAC = envOf({ EDITS_WORKER_MODE: "mac" });
const NO_DRIVE = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER })[k];
/* 5 Dec 2026 (stage A1, separate logins): a second admin with her own login (a made-up email), in the admin-auth
   store the edits route reads through ctx.auth. Before, the page said who was posting; now the login does. */
const LOGINS = memoryDesk();
const LILIAN = await (async () => {
  /* 6 Dec 2026 (HQ email logins, A1b): adding makes no link any more; the one-time link is its own step */
  const { person } = await People.addPerson(LOGINS, NOW - H, { name: "Lilian", email: "lilian@example.com", role: "admin" });
  const { token } = await People.newLink(LOGINS, NOW - H, { id: person.id });
  return People.setPassword(LOGINS, NOW - H, { token, password: "a made up password 1" });
})();
async function call(path, { method = "GET", body, cookie = true, origin = ORIGIN, headers = {}, env, drv, store, now = NOW, as = null } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now, as ? { id: as.id, pv: as.pv } : null));
  if (origin && method !== "GET") h.origin = origin;
  if (method === "POST" && path === "/api/edits/jobs") body=requestCut(body);
  if (method === "POST" && path === "/api/edits/poll") body={...editor,...body};
  if (method === "POST" && path === "/api/edits/status") body=statusOf(body);
  if (method === "GET" && path.startsWith("/api/edits/status?job=")) path+="&worker=mac-mini&route="+DIRECT;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null || method === "GET" ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: drv || fakeDrive(), now: () => now, fetch: () => { throw new Error("no network in tests"); }, stats: () => memoryDesk(), after: () => {} });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const post = (store, path, body, o = {}) => call("/api/edits/" + path, { method: "POST", store, body, ...o });
const HB = { mood: "heartbreak", genre: "romance", editStyle: "dialogue" };
async function styleAndPage(store) {
  const p = (await post(store, "presets", { family: "movie", name: "Movie edits 1", fields: HB })).j.preset;
  const pg = (await post(store, "pages", { family: "movie", name: "Sample Fan Page", tiktok: "@example_page", instagram: "example_page", runBy: "Luke" })).j.page;
  return { p, pg };
}
/* a ready edit in Ready to post (the record as the Mac's upload/commit leaves it) */
const ready = (store, name, o = {}) => store.setJSON("post/" + name + ".json", { name, state: "ready", song: "touchme", line: "A Made Up Film (1999) · Heartbreak", film: "a-made-up-film-1999",
  fileName: "IMG_0001.mp4", size: 100, chunks: 1, sha256: "0".repeat(64), readyAt: NOW - H, ...o });
const rec = (store, name) => store.get("post/" + name + ".json", { type: "json" });

/* ---------- who may ---------- */
test("styles, pages, setup, tracking, take, put back, sort: Luke's login only (no cookie 401, the worker key 401, another origin 403)", async () => {
  const store = memoryDesk();
  for (const [path, method] of [["setup", "GET"], ["tracking", "GET"], ["presets", "POST"], ["presets/retire", "POST"], ["pages", "POST"], ["pages/retire", "POST"], ["posts/take", "POST"], ["posts/putback", "POST"], ["posts/sort", "POST"]]) {
    assert.equal((await call("/api/edits/" + path, { method, cookie: false, body: {}, store })).s, 401, path);
    assert.equal((await call("/api/edits/" + path, { method, cookie: false, headers: AUTH, body: {}, store })).s, 401, path + " with the worker key");
    if (method === "POST") assert.equal((await call("/api/edits/" + path, { method, origin: "https://example.com", body: {}, store })).s, 403, path + " from another site");
  }
  assert.equal(store._map.size, 0);
});

test("setup + presets + pages: made, edited, retired; the answers the page draws; a refusal is 400 with its sentence; all without Drive set up", async () => {
  const store = memoryDesk();
  const empty = await call("/api/edits/setup", { store, env: NO_DRIVE });
  assert.equal(empty.s, 200, empty.text);
  /* 7 Dec 2026 (Make rework): intended change, setup also says the three groups (each with its low-stock line) */
  assert.deepEqual(empty.j.groups.map((g) => [g.key, g.label, g.threshold, g.ready]), [["movie", "Movie edits", 5, 0], ["anime", "Anime Edits", 0, 0], ["stock", "Female power (English)", 5, 0], ["couples", "Couples & romance", 0, 0], ["memes", "Memes", 0, 0]]); /* 2 Jan 2027: + the upload categories */
  delete empty.j.groups;
  assert.deepEqual(empty.j.uploads, { pages: {}, checked: {}, issues: [], max: 3 }, "8 Dec 2026: each account's day (none yet); no posts-a-day slots, at most 3 a day"); delete empty.j.uploads;
  assert.deepEqual(empty.j, { families: B.FAMILIES, presets: [], pages: [], posters: ["Luke", "Lilian"], defaultThreshold: 5 });
  const made = await post(store, "presets", { family: "movie", name: "Movie edits 1", fields: HB }, { env: NO_DRIVE });
  assert.equal(made.s, 200, made.text); assert.equal(made.j.ok, true); assert.equal(made.j.preset.name, "Movie edits 1");
  const bad = await post(store, "presets", { family: "movie", name: "Movie edits 2", fields: { ...HB, grade: "x" } }, { env: NO_DRIVE });
  assert.equal(bad.s, 400); assert.equal(bad.j.error, "Unknown setting: grade. Nothing was saved.");
  const pg = await post(store, "pages", { family: "movie", name: "Sample Fan Page", tiktok: "@example_page", runBy: "Luke" }, { env: NO_DRIVE });
  assert.equal(pg.s, 200, pg.text); assert.equal(pg.j.page.tiktok, "example_page");
  const dup = await post(store, "pages", { family: "movie", name: "Second Sample Page", tiktok: "example_page" }, { env: NO_DRIVE });
  assert.equal(dup.s, 400); assert.equal(dup.j.error, "@example_page on TikTok is already Sample Fan Page.");
  const s = (await call("/api/edits/setup", { store, env: NO_DRIVE })).j;
  /* 7 Dec 2026 (Make rework): intended change, an old style is shown read-only (no stock of its own: stock is per group) */
  assert.deepEqual(s.presets.map((p) => [p.name, p.ready, p.low, p.line]), [["Movie edits 1", 0, false, "Dialogue scene · Heartbreak · Romance · Couple only"]]);
  assert.deepEqual(s.pages.map((p) => [p.name, p.tiktok, p.instagram, p.runBy]), [["Sample Fan Page", "example_page", "", "Luke"]]);
  const r = await post(store, "presets/retire", { id: made.j.preset.id, retired: true }, { env: NO_DRIVE });
  assert.equal(r.j.preset.retired, true);
  assert.equal((await post(store, "pages/retire", { id: pg.j.page.id, retired: true }, { env: NO_DRIVE })).j.page.retired, true);
  /* the overview carries the families, the styles and the low lines for Make */
  const ov = await call("/api/edits/overview", { store });
  /* 7 Dec 2026 (Make rework): intended change, the low lines are the groups' (an empty store: all three are under 5) */
  assert.deepEqual(ov.j.families, B.FAMILIES); assert.equal(ov.j.presets.length, 1); assert.deepEqual(ov.j.low.map((x) => x.group), ["movie", "stock"]);
});

/* ---------- Make ---------- */
/* 7 Dec 2026 (Make rework): intended change, Make no longer needs a style (Luke: "remove the need for presets"): a body
   without one is checked as it is and the job is stamped with its group. An old page that still sends a style gets the
   old behaviour (its fields win, presetId kept), and an unknown or retired one is still refused. */
test("Make needs no style (the job is stamped with its group); an old page's style still wins its fields; unknown or retired is 400 and nothing is saved", async () => {
  const store = memoryDesk();
  const none = await post(store, "jobs", { song: "touchme", editStyle:"dialogue",genre:"romance",mood:"heartbreak",styles: ["movie-dialogue"], n: 2 }, { env: MAC });
  assert.equal(none.s, 200, none.text); assert.equal(none.j.job.group, "movie"); assert.equal(none.j.job.groupLabel, "Movie edits"); assert.equal(none.j.job.presetId, undefined);
  const unknown = await post(store, "jobs", { preset: "pnothere0001", song: "touchme", n: 2 });
  assert.equal(unknown.s, 400); assert.match(unknown.j.error, /isn't on HQ any more/);
  const { p } = await styleAndPage(store);
  const before = (await store.list({ prefix: "jobs/" })).blobs.length;
  const job = await post(store, "jobs", { preset: p.id, song: "touchme", n: 2, mood: "sensual" }, { env: MAC });
  assert.equal(job.s, 200, job.text);
  assert.equal(job.j.job.presetId, p.id, "Luke's answer keeps it");
  assert.equal(job.j.job.mood, "heartbreak", "the style's options win over anything sent with it");
  const kept = await store.get("jobs/" + job.j.job.id + ".json", { type: "json" });
  assert.equal(kept.presetId, p.id); assert.equal(kept.editStyle, "dialogue");
  assert.equal((await call("/api/edits/jobs", { store })).j.jobs.find((x) => x.id === job.j.job.id).presetId, p.id, "Luke's GET jobs keeps it"); /* 7 Dec 2026: two jobs now, found by id */
  await post(store, "presets/retire", { id: p.id, retired: true });
  const retired = await post(store, "jobs", { preset: p.id, song: "touchme", n: 2 }, { env: MAC });
  assert.equal(retired.s, 400); assert.match(retired.j.error, /retired/);
  assert.equal((await store.list({ prefix: "jobs/" })).blobs.length, before + 1, "only the good one was saved");
});

test("the direct worker contract: poll, GET status and POST status hand the job over without presetId; decisions rows never carry it", async () => {
  const store = memoryDesk();
  const { p } = await styleAndPage(store);
  const made = await post(store, "jobs", { preset: p.id, song: "touchme", n: 2 }, { env: MAC });
  const id = made.j.job.id;
  const poll = await call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, body: { worker: "mac-mini", v: 1, free: true }, env: MAC });
  assert.equal(poll.s, 200, poll.text);
  assert.equal(poll.j.job.id, id);
  assert.ok(!("presetId" in poll.j.job), "poll");
  assert.equal(poll.j.job.mood, "heartbreak", "the options the Mac reads are all still there");
  const got = await call("/api/edits/status?job=" + id, { cookie: false, headers: AUTH, store, env: MAC });
  assert.equal(got.s, 200, got.text); assert.ok(!("presetId" in got.j.job), "GET status");
  const upd = await call("/api/edits/status", { method: "POST", cookie: false, headers: AUTH, store, env: MAC, body: { job: id, state: "rendering", done: 1, edits: reviewed(id, "touchme", "movie-dialogue") } });
  assert.equal(upd.s, 200, upd.text); assert.ok(!("presetId" in upd.j.job), "POST status");
  assert.equal((await store.get("jobs/" + id + ".json", { type: "json" })).presetId, p.id, "still stored");
  /* decide puts the job's style on the decision; the month log and the worker's rows never have it */
  await store.setJSON("jobs/" + JOB + ".json", { id: JOB, presetId: p.id, state: "done" });
  const d = await post(store, "decide", { id: NAME, choice: "approve" });
  assert.equal(d.s, 200, d.text);
  assert.equal((await store.get("decision/" + NAME + ".json", { type: "json" })).presetId, p.id);
  assert.ok(!JSON.stringify(await store.get("log/2026-12.json", { type: "json" })).includes("presetId"));
  const rows = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store });
  assert.equal(rows.s, 200); assert.ok(!("presetId" in rows.j.rows[0]));
});

/* 5 Dec 2026 (stage A1, separate logins; tests/hq-logins.test.mjs covers the login itself): the person's NAME goes on
   what they do here, and the Mac mini's copy of a job never carries it */
test("names on records: Make job, decision and take are the logged-in person's; the Mac never sees `by`; a body's `by` is ignored", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  const made = await post(store, "jobs", { preset: p.id, song: "touchme", n: 2 }, { env: MAC, as: LILIAN });
  assert.equal(made.s, 200, made.text);
  const id = made.j.job.id;
  assert.equal((await store.get("jobs/" + id + ".json", { type: "json" })).by, "Lilian");
  const poll = await call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, body: { worker: "mac-mini", v: 1, free: true }, env: MAC });
  assert.equal(poll.j.job.id, id); assert.ok(!("by" in poll.j.job), "the Mac's copy has no by");
  const got = await call("/api/edits/status?job=" + id, { cookie: false, headers: AUTH, store, env: MAC });
  assert.ok(!("by" in got.j.job), "GET status");
  /* the owner's (ADMIN_KEY) login is Luke */
  const mine = await post(store, "jobs", { preset: p.id, song: "touchme", n: 1 }, { env: MAC });
  assert.equal((await store.get("jobs/" + mine.j.job.id + ".json", { type: "json" })).by, "Luke");
  /* decide */
  await store.setJSON("jobs/" + JOB + ".json", { id: JOB, presetId: p.id, state: "done" });
  assert.equal((await post(store, "decide", { id: NAME, choice: "approve" }, { as: LILIAN })).s, 200);
  assert.equal((await store.get("decision/" + NAME + ".json", { type: "json" })).by, "Lilian");
  assert.ok(!JSON.stringify(await store.get("log/2026-12.json", { type: "json" })).includes("Lilian"), "the month log is unchanged");
  const rows = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store });
  assert.ok(!("by" in rows.j.rows[0]), "the Mac's decision rows are unchanged");
  /* take: whoever is logged in, whatever the body says; GET posts says who that is */
  await ready(store, "touchme__movie-dialogue__second1", { presetId: p.id });
  const list = await call("/api/edits/posts", { store, as: LILIAN });
  assert.equal(list.j.me, "Lilian");
  assert.equal((await call("/api/edits/posts", { store })).j.me, "Luke");
  const t = await post(store, "posts/take", { name: "touchme__movie-dialogue__second1", page: pg.id, by: "Luke" }, { as: LILIAN });
  assert.equal(t.s, 200, t.text); assert.equal(t.j.post.by, "Lilian");
  assert.equal((await store.get(B.takenKey("2026-12"), { type: "json" }))[0].by, "Lilian");
  /* the sample says who is logged in too, and writes nothing */
  assert.equal((await call("/api/edits/posts?sample=1", { store, as: LILIAN })).j.me, "Lilian");
});

test("Review: every edit says its style (from its job), an edit with no job or an unknown style says Unsorted", async () => {
  const store = memoryDesk();
  const { p } = await styleAndPage(store);
  await store.setJSON("jobs/" + JOB + ".json", { id: JOB, presetId: p.id });
  const r = await call("/api/edits/review", { store });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual([r.j.items[0].presetId, r.j.items[0].presetName], [p.id, "Movie edits 1"]);
  await store.setJSON("jobs/" + JOB + ".json", { id: JOB, presetId: "pgone000001" });
  const u = await call("/api/edits/review", { store });
  assert.deepEqual([u.j.items[0].presetId, u.j.items[0].presetName], ["", "Unsorted"]);
  const old = await call("/api/edits/review", { store: memoryDesk(), drv: fakeDrive({ recipe: { ...RECIPE, job: "" } }) });
  assert.deepEqual([old.j.items[0].presetId, old.j.items[0].presetName], ["", "Unsorted"]);
});

/* ---------- Ready to post ---------- */
test("GET posts: items with their style, the banks, taken, low, pages and posters; a legacy record is resolved once from its decision and written back", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  await store.setJSON("jobs/" + JOB + ".json", { id: JOB, presetId: p.id });
  await store.setJSON("decision/touchme__movie-dialogue__old1.json", { id: "touchme__movie-dialogue__old1", choice: "approve", job: JOB });
  await store.setJSON("decision/touchme__movie-dialogue__old2.json", { id: "touchme__movie-dialogue__old2", choice: "approve" });
  await ready(store, "touchme__movie-dialogue__old1");
  await ready(store, "touchme__movie-dialogue__old2");
  await ready(store, "touchme__movie-dialogue__gone", { presetId: "pgone000001" });
  const r = await call("/api/edits/posts", { store });
  assert.equal(r.s, 200, r.text);
  /* 7 Dec 2026 (Make rework): intended change, an item is named by its GROUP (here from its old style's family); one whose
     group can't be told is "Not sorted" */
  const by = Object.fromEntries(r.j.items.map((i) => [i.id, [i.presetId, i.presetName, i.family, i.group]]));
  assert.deepEqual(by, { "touchme__movie-dialogue__old1": [p.id, "Movie edits", "movie", "movie"], "touchme__movie-dialogue__old2": [null, "Not sorted", "", ""], "touchme__movie-dialogue__gone": [null, "Not sorted", "", ""] });
  assert.equal((await rec(store, "touchme__movie-dialogue__old1")).presetId, p.id, "written back");
  assert.ok(Object.prototype.hasOwnProperty.call(await rec(store, "touchme__movie-dialogue__old2"), "presetId"));
  assert.equal((await rec(store, "touchme__movie-dialogue__old2")).presetId, null, "no job: Unsorted, decided once");
  /* 7 Dec 2026 (Make rework): intended change, one bank per group (all three), low per group */
  assert.deepEqual(r.j.banks.map((b) => [b.id, b.ready, b.low]), [["movie", 1, true], ["anime", 0, false], ["stock", 0, true], ["couples", 0, false], ["memes", 0, false], ["unsorted", 2, false]]);
  assert.deepEqual(r.j.low[0], { group: "movie", presetId: "movie", name: "Movie edits", ready: 1, threshold: 5, text: "Movie edits is running low: 1 ready" });
  assert.deepEqual(r.j.groups.map((g) => [g.key, g.threshold]), [["movie", 5], ["anime", 0], ["stock", 5], ["couples", 0], ["memes", 0]]);
  assert.deepEqual(r.j.pages.map((x) => x.id), [pg.id]);
  assert.deepEqual(r.j.posters, ["Luke", "Lilian"]);
  assert.deepEqual(r.j.taken, []);
});

test("two people take the same edit at once: one wins, the other hears who took it and for which page; one take row", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  const two = (await post(store, "pages", { family: "movie", name: "Second Sample Page", tiktok: "example_page_two" })).j.page;
  await ready(store, NAME, { presetId: p.id });
  const [a, b] = await Promise.all([post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke" }), post(store, "posts/take", { name: NAME, page: two.id }, { as: LILIAN })]);
  const win = a.s === 200 ? a : b, lose = a.s === 200 ? b : a;
  assert.equal(win.s, 200, win.text); assert.equal(lose.s, 409, lose.text);
  assert.equal(lose.j.code, "taken");
  const who = win === a ? ["Luke", pg] : ["Lilian", two];
  /* 8 Dec 2026 (Accounts v3): said as the accounts it was taken for, never the record's name */
  assert.equal(lose.j.error, who[0] + " just took this one for " + B.PLATFORMS.filter((pl) => who[1][pl]).map((pl) => "@" + who[1][pl] + " (" + B.PLATFORM_LABEL[pl] + ")").join(" · ") + ".");
  assert.deepEqual([lose.j.by, lose.j.page, lose.j.pageName], [who[0], who[1].id, who[1].name]);
  /* 7 Dec 2026 (Make rework): intended change, the post is named by its group */
  assert.deepEqual([win.j.ok, win.j.id, win.j.post.state, win.j.post.presetName, win.j.post.pageName, win.j.post.by], [true, NAME, "taken", "Movie edits", who[1].name, who[0]]);
  const rows = await store.get(B.takenKey("2026-12"), { type: "json" });
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].edit, rows[0].page, rows[0].by, rows[0].presetId, rows[0].back], [NAME, who[1].id, who[0], p.id, null]);
  const list = (await call("/api/edits/posts", { store })).j;
  assert.deepEqual([list.items.length, list.taken.length, list.taken[0].id], [0, 1, NAME]);
});

test("take refusals: who posts, the page, a retired page, Unsorted (also a style no longer on HQ), family isolation, an edit already gone", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  await ready(store, NAME, { presetId: p.id });
  const t = (body) => post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke", ...body });
  /* 5 Dec 2026 (stage A1): who posts is the login now, a `by` in the body is ignored (tests/hq-logins.test.mjs), so
     "Who is posting: Luke or Lilian." can no longer happen from the page */
  let r = await t({ page: "pgnothere000" }); assert.equal(r.s, 400); assert.equal(r.j.code, "page");
  /* another family's page (a made-up second family, put straight into the store) */
  await store.setJSON(B.PAGES_KEY, [...(await B.readPages(store)), { id: "pgflow00001", family: "flow", name: "Flow Page", tiktok: "example_flow", instagram: "", runBy: "", retired: false }]);
  B.FAMILIES.push({ key: "flow", label: "Flow edits", editStyles: ["dialogue"] });
  try {
    r = await t({ page: "pgflow00001" });
    /* 7 Dec 2026 (Make rework): intended change, the group's name, not the style's */
    assert.equal(r.s, 400); assert.equal(r.j.error, "@example_flow (TikTok) doesn't post Movie edits. Pick accounts that do."); /* 8 Dec 2026 (Accounts v3): no "group" */ /* 7 Dec 2026 (Accounts): intended new words */
  } finally { B.FAMILIES.pop(); }
  assert.equal((await rec(store, NAME)).state, "ready");
  await ready(store, "touchme__movie-dialogue__uns1", { presetId: null });
  await ready(store, "touchme__movie-dialogue__uns2", { presetId: "pgone000001" });
  for (const n of ["touchme__movie-dialogue__uns1", "touchme__movie-dialogue__uns2"]) {
    r = await post(store, "posts/take", { name: n, page: pg.id, by: "Luke" });
    /* 7 Dec 2026 (Make rework): intended change, an edit whose group can't be told is given its group first */
    assert.equal(r.s, 409, n); assert.equal(r.j.code, "unsorted"); assert.equal(r.j.error, "HQ can't tell what kind of video this is: say what it is first.");
  }
  r = await post(store, "posts/take", { name: "touchme__movie-dialogue__nothere", page: pg.id, by: "Luke" });
  assert.equal(r.s, 409); assert.equal(r.j.code, "gone");
  await post(store, "pages/retire", { id: pg.id, retired: true });
  r = await t({}); assert.equal(r.s, 409); assert.equal(r.j.code, "retired");
  assert.equal(await store.get(B.takenKey("2026-12")), null, "no take row from any refusal");  /* 7 Dec 2026 (Make rework): an edit with a style is filed by it, whatever its old style says */
  await post(store, "pages/retire", { id: pg.id, retired: false });
  await ready(store, "touchme__movie-dialogue__uns3", { presetId: "pgone000001", style: "movie-dialogue" });
  assert.equal((await post(store, "posts/take", { name: "touchme__movie-dialogue__uns3", page: pg.id, by: "Luke" })).s, 200);
});

test("a take row that can't be written undoes the take: 503 retry, the edit is ready again, nothing half done", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  await ready(store, NAME, { presetId: p.id });
  const real = store.setJSON.bind(store);
  store.setJSON = async (k, v, o) => { if (String(k).startsWith("banks/taken/")) throw new Error("the store is down"); return real(k, v, o); };
  const r = await post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke" });
  store.setJSON = real;
  assert.equal(r.s, 503, r.text); assert.equal(r.j.code, "retry"); assert.equal(r.j.error, "Couldn't take it just now: nothing changed. Try again.");
  const back = await rec(store, NAME);
  assert.equal(back.state, "ready"); assert.equal(back.taken, undefined);
  assert.equal((await post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke" })).s, 200, "and it can be taken after");
});

test("pieces and Saved come after the take; undo goes back to taken; put back returns it to its bank (not once posted or saved)", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  await ready(store, NAME, { presetId: p.id });
  await store.setJSON("postpart/" + NAME + "/0", "x");
  assert.equal((await call("/api/edits/posts/" + NAME + "/part/0", { store })).s, 404, "a ready edit's bytes aren't handed out");
  const early = await post(store, "posts/confirm", { name: NAME });
  assert.equal(early.s, 409); assert.equal(early.j.code, "take-first");
  /* 5 Dec 2026 (stage A1): Lilian takes it with her own login (it was by: "Lilian" from the page) */
  assert.equal((await post(store, "posts/take", { name: NAME, page: pg.id }, { as: LILIAN })).s, 200);
  assert.equal((await post(store, "posts/confirm", { name: NAME })).s, 200);
  let pb = await post(store, "posts/putback", { name: NAME });
  assert.equal(pb.s, 409); assert.equal(pb.j.code, "confirming");
  const un = await post(store, "posts/unconfirm", { name: NAME }, { now: NOW + 30000 });
  assert.deepEqual([un.s, un.j.state], [200, "taken"]);
  pb = await post(store, "posts/putback", { name: NAME });
  assert.equal(pb.s, 200, pb.text);
  const r1 = await rec(store, NAME);
  assert.equal(r1.state, "ready"); assert.equal(r1.putBacks.length, 1); assert.equal(r1.putBacks[0].by, "Lilian");
  assert.equal((await store.get(B.takenKey("2026-12"), { type: "json" }))[0].back, NOW, "the row says it went back");
  assert.equal((await post(store, "posts/putback", { name: NAME })).j.code, "ready");
  /* taken again, and a bot saw it posted: it can't go back */
  assert.equal((await post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke" }, { now: NOW + H })).s, 200);
  await store.setJSON(B.seenKey("2026-12"), [{ page: pg.id, platform: "tiktok", match: "exact", edit: NAME, url: "", day: "2026-12-05", bot: "Kevin", at: NOW + 2 * H, note: "" }]);
  pb = await post(store, "posts/putback", { name: NAME }, { now: NOW + 3 * H });
  assert.equal(pb.s, 409); assert.equal(pb.j.code, "posted"); assert.equal(pb.j.error, "Kevin saw it posted on TikTok: it can't go back in the bank.");
});

/* 7 Dec 2026 (Make rework): intended change, sort files an edit into a GROUP ({name, group}); an old page's {preset} still
   works (it files into that style's family, and the answer says the group too) */
test("sort files a ready edit into a group (Not sorted, mostly) or, from an old page, a live style; never a taken one, never into a retired style", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  await ready(store, "touchme__movie-dialogue__g1", { presetId: null });
  let g = await post(store, "posts/sort", { name: "touchme__movie-dialogue__g1", group: "stock" });
  assert.equal(g.s, 200, g.text); assert.deepEqual(g.j, { ok: true, id: "touchme__movie-dialogue__g1", group: "stock" });
  assert.equal((await rec(store, "touchme__movie-dialogue__g1")).group, "stock");
  assert.equal((await call("/api/edits/posts", { store })).j.items.find((i) => i.id === "touchme__movie-dialogue__g1").presetName, "Female power (English)");
  g = await post(store, "posts/sort", { name: "touchme__movie-dialogue__g1", group: "flow" });
  assert.equal(g.s, 400);
  await ready(store, NAME, { presetId: null });
  let r = await post(store, "posts/sort", { name: NAME, preset: p.id });
  assert.equal(r.s, 200, r.text); assert.deepEqual(r.j, { ok: true, id: NAME, group: "movie", presetId: p.id });
  assert.equal((await rec(store, NAME)).presetId, p.id);
  assert.equal((await post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke" })).s, 200);
  r = await post(store, "posts/sort", { name: NAME, preset: p.id });
  assert.equal(r.s, 409); assert.equal(r.j.code, "gone");
  await post(store, "presets/retire", { id: p.id, retired: true });
  r = await post(store, "posts/sort", { name: NAME, preset: p.id });
  assert.equal(r.s, 400); assert.match(r.j.error, /retired/);
});

test("GET tracking: every take per page with its posted status; days 1..60", async () => {
  const store = memoryDesk();
  const { p, pg } = await styleAndPage(store);
  await ready(store, NAME, { presetId: p.id });
  await post(store, "posts/take", { name: NAME, page: pg.id, by: "Luke" }, { now: NOW - 49 * H });
  const t = await call("/api/edits/tracking?days=7", { store });
  assert.equal(t.s, 200, t.text);
  assert.equal(t.j.days, 7);
  assert.deepEqual(t.j.pages.map((x) => x.name), ["Sample Fan Page"]);
  const it = t.j.pages[0].items[0];
  /* 7 Dec 2026 (Make rework): intended change, a take is named by its group */
  assert.deepEqual([it.edit, it.state, it.by, it.presetName, Object.keys(it.platforms)], [NAME, "missing", "Luke", "Movie edits", ["tiktok", "instagram"]]);
  assert.deepEqual(t.j.groups.map((g) => g.key), ["movie", "anime", "stock", "couples", "memes"]);
  assert.deepEqual(t.j.counts, { downloaded: 0, posted: 0, day: 0, missing: 1, nohandle: 0 });
});

test("?sample=1: setup, posts, tracking, overview and review answer made-up data; every POST saves nothing; no store is written", async () => {
  const store = memoryDesk();
  for (const sub of ["setup", "posts", "tracking", "overview", "review"]) {
    const r = await call("/api/edits/" + sub + "?sample=1", { store });
    assert.equal(r.s, 200, sub + " " + r.text);
  }
  const setup = (await call("/api/edits/setup?sample=1", { store })).j;
  assert.equal(setup.sample, true);
  /* 7 Dec 2026 (Make rework): intended change, a made-up page per group, so Post shows every group's pages */
  assert.deepEqual(setup.pages.map((p) => [p.name, p.family]), [["Sample Fan Page", "movie"], ["Second Sample Page", "movie"], ["Old Sample Page", "movie"], ["Sample Bad Girl Page", "stock"], ["Sample Anime Page", "anime"]]);
  assert.ok(setup.pages.every((p) => !p.tiktok || /^example_/.test(p.tiktok)), "made-up handles only");
  const tr = (await call("/api/edits/tracking?sample=1", { store })).j;
  /* review, 5 Dec 2026: Posted's held items are the Ready to post sample's held edits, so one more is downloaded (3; it was 2) */
  assert.deepEqual(tr.counts, { downloaded: 3, posted: 1, day: 1, missing: 3, nohandle: 1 });
  const posts = (await call("/api/edits/posts?sample=1", { store })).j;
  /* 5 Dec 2026 (hold until posted everywhere): four held cards (not posted yet, posted on Instagram and waiting for
     TikTok, said saved, red); it was one */
  /* 7 Dec 2026 (Make rework): intended change, the banks are the three groups; Bad girl and Girl Power (BR) are low */
  assert.ok(posts.banks.length && posts.taken.length === 7, "review, 5 Dec 2026: seven held, the same edits as Posted's held items");
  assert.deepEqual(posts.banks.map((b) => [b.id, b.ready, b.low]), [["movie", 10, false], ["anime", 1, false], ["stock", 2, true], ["couples", 0, false], ["memes", 0, false]]);
  assert.deepEqual(posts.low.map((x) => x.group), ["stock"]);
  for (const path of ["presets", "presets/retire", "pages", "pages/retire", "posts/take", "posts/putback", "posts/sort", "posts/posted", "groups", "ideas", "ideas/skip"]) {
    const r = await post(store, path + "?sample=1", { family: "movie", name: NAME, fields: HB, page: "pgsample01", by: "Luke", preset: "psample01" });
    assert.deepEqual([r.s, r.j.ok, r.j.sample], [200, false, true], path);
  }
  assert.equal(store._map.size, 0, "the sample never writes");
});
