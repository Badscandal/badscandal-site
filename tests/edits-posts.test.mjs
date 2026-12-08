/* HQ Edits › Ready to post (3 Dec 2026). Luke: no bot ever posts to Instagram and nobody touches Drive. An approved
   edit is uploaded by the Mac mini into HQ (worker key: upload/begin, upload/chunk, upload/commit, sha256 checked),
   Luke downloads it to his phone from "Ready to post" (his login only, in pieces under the function limits), says
   "Saved to your phone? Yes", and after a 2-minute undo HQ deletes the file and moves the Drive files to 3 Used.
   Also: Make's "Style type" (Romantic first). Contract: mac-worker/READY-TO-POST.md on Luke's Mac (not in this repo).
   Drive is a fake, the Blob store is the in-memory desk, every name, id and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import * as E from "../netlify/lib/edits.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-03T15:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const NAME = "touchme__movie-dialogue__a1b2c3d4";
const F = { mp4: "fileMP4000000001", prev: "filePREV00000001", json: "fileJSON00000001", appr: "APPROVEDFOLDER01", side: "MACHINEFOLDER001" };
const sha = (b) => createHash("sha256").update(b).digest("hex");

/* a made-up "video": 2.5 pieces long, so the last piece is short */
const BYTES = Buffer.alloc(P.CHUNK_BYTES * 2 + 12345);
for (let i = 0; i < BYTES.length; i++) BYTES[i] = (i * 7 + 3) & 255;

const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER, ...o })[k];
function fakeDrive() {
  const calls = { moves: [], made: [] };
  return {
    calls,
    async path(root, p, make) { if (!make) return null; calls.made.push(p); return "USED" + p.replace(/[^a-z0-9]/gi, "").slice(0, 20); },
    async move(f, to, from) { calls.moves.push([f, to, from]); },
    async stream(id, s, e) { return new Response("p".repeat(e - s + 1)); },
    async list() { return []; }, async folders() { return []; }, async named() { return []; },
  };
}
/* 6 Dec 2026 (HQ email logins, A1b; intended change): the login check reads the people list for the old two-part owner cookie too, so the handler gets its own admin-auth store (an empty one: email logins only is off) */
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, raw, cookie = true, origin = ORIGIN, headers = {}, env, drv, store, now = NOW, after } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (origin && method !== "GET") h.origin = origin;
  const req = new Request(ORIGIN + path, { method, headers: h, body: raw != null ? raw : body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: drv || fakeDrive(), now: () => now, fetch: () => { throw new Error("no network in tests"); }, stats: () => memoryDesk(), after });
  const buf = Buffer.from(await res.arrayBuffer());
  let j = null; try { j = JSON.parse(buf.toString()); } catch {}
  return { s: res.status, j, buf, res };
}
/* 5 Dec 2026 (style banks): an edit is downloaded only once it is TAKEN for a page (POST posts/take), so the approved
   edit belongs to a made-up style and a made-up page is on HQ (both put straight in the store) */
const PRESET = { id: "ptest00001", family: "movie", name: "Test style", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false };
const PAGE = { id: "pgtest00001", family: "movie", name: "Sample Fan Page", tiktok: "example_page", instagram: "", runBy: "Luke", retired: false };
/* 5 Dec 2026 (hold until posted everywhere): an edit leaves HQ only once it is posted on every platform its take waits
   for (PAGE: TikTok only). Here a person marks it posted by hand (POST posts/posted), the same exact sighting a bot's
   post_seen writes. */
const markPosted = (store, o = {}) => call("/api/edits/posts/posted", { method: "POST", store, body: { name: NAME, platform: "tiktok" }, ...o });
const takeIt = (store, o = {}) => call("/api/edits/posts/take", { method: "POST", store, body: { name: NAME, page: PAGE.id, by: "Luke" }, ...o });
async function approved(store, o = {}) {
  await store.setJSON("banks/presets.json", [PRESET]);
  await store.setJSON("banks/pages.json", [PAGE]);
  await store.setJSON("decision/" + NAME + ".json", {
    id: NAME, choice: "approve", song: "touchme", style: "movie-dialogue", film: "the-notebook-2004-1", tone: "heartbreak", at: NOW - E.FINAL_MS - 1000, presetId: PRESET.id,
    from: "REVIEWFOLDER01", to: F.appr, files: [F.mp4, F.prev, F.json], moves: [[F.mp4, F.appr], [F.prev, F.side], [F.json, F.side]], ...o,
  });
  await store.setJSON("log/2026-12.json", [{ id: NAME, choice: "approve", song: "touchme", at: NOW - E.FINAL_MS - 1000 }]);
}
const begin = (store, o = {}) => call("/api/edits/upload/begin", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME, size: BYTES.length, sha256: sha(BYTES), preview: F.prev, previewSize: 1500000, ...o } });
function piece(i) { return BYTES.subarray(i * P.CHUNK_BYTES, Math.min(BYTES.length, (i + 1) * P.CHUNK_BYTES)); }
const put = (store, i, bytes = piece(i), shaOf = sha(bytes)) => call("/api/edits/upload/chunk?name=" + NAME + "&i=" + i, { method: "PUT", cookie: false, headers: { ...AUTH, "content-type": "application/octet-stream", "x-chunk-sha256": shaOf }, raw: bytes, store });
async function uploadAll(store) {
  assert.equal((await begin(store)).s, 200);
  for (let i = 0; i < 3; i++) assert.equal((await put(store, i)).s, 200);
  return call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
}

/* ---------- the limits the design rests on ---------- */
/* 8 Dec 2026 (Accounts v3; Luke: "Laura ... marks it as complete"): posted everywhere is no longer enough to leave HQ.
   Laura's post_complete (rec.checked) closes it; these older tests stand in for her with this. */
const complete = async (store, name, at = NOW) => { const r = await store.get("post/" + name + ".json", { type: "json" }); r.checked = { by: "Laura", at }; await store.setJSON("post/" + name + ".json", r); };

test("a piece stays well under Netlify's 6 MB buffered body, even base64-encoded", () => {
  assert.equal(P.CHUNK_BYTES, 3 * 1024 * 1024);
  assert.ok(Math.ceil(P.CHUNK_BYTES / 3) * 4 < 6 * 1000 * 1000);
  assert.equal(P.CONFIRM_MS, 2 * 60 * 1000);
});

test("the file name on the phone is neutral: VID_<São Paulo date>_<time>.mp4, never the internal name", () => {
  assert.equal(P.neutralName(Date.parse("2026-12-03T15:04:05Z")), "VID_20261203_120405.mp4");
  assert.equal(P.neutralName(Date.parse("2026-12-04T01:00:00Z")), "VID_20261203_220000.mp4");
  assert.doesNotMatch(P.neutralName(NOW), /touchme|dialogue|ai|edit/i);
});

/* ---------- the worker uploads ---------- */
test("only the worker key uploads: no key 401, Luke's cookie alone 401, token unset 404", async () => {
  const store = memoryDesk();
  await approved(store);
  assert.equal((await call("/api/edits/upload/begin", { method: "POST", store, body: { name: NAME } })).s, 401);
  assert.equal((await call("/api/edits/upload/begin", { method: "POST", cookie: false, headers: { authorization: "Bearer wrong-token-000000000000" }, store, body: { name: NAME } })).s, 401);
  assert.equal((await call("/api/edits/upload/begin", { method: "POST", cookie: false, headers: AUTH, store, env: envOf({ EDITS_WORKER_TOKEN: "" }), body: { name: NAME } })).s, 404);
  /* and the worker key opens none of Luke's routes */
  for (const p of ["posts", "posts/" + NAME + "/part/0", "posts/" + NAME + "/preview"]) assert.equal((await call("/api/edits/" + p, { cookie: false, headers: AUTH, store })).s, 401, p);
  assert.equal((await call("/api/edits/posts/confirm", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } })).s, 401);
});

/* 6 Dec 2026 (intended change, Luke: "when we approve an edit it doesnt go to its corresponding area immediately"):
   a fresh approve, still in its undo, goes up at once (it was refused 409 not-final for 11 minutes) */
test("begin: any approved edit, a fresh one too; a reject or an unknown edit is refused", async () => {
  const store = memoryDesk();
  let r = await begin(store);
  assert.equal(r.s, 404); assert.equal(r.j.code, "not-approved");
  await approved(store, { choice: "reject" });
  assert.equal((await begin(store)).j.code, "not-approved");
  await approved(store, { at: NOW - 5000 });
  r = await begin(store);
  assert.equal(r.s, 200); assert.equal(r.j.state, "uploading");
  await store.delete("post/" + NAME + ".json");
  await approved(store);
  for (const bad of [{ size: 0 }, { size: P.MAX_BYTES + 1 }, { sha256: "abc" }, { name: "../x" }]) assert.equal((await begin(store, bad)).s, bad.name ? 400 : 400, JSON.stringify(bad));
  r = await begin(store);
  assert.equal(r.s, 200);
  assert.deepEqual({ state: r.j.state, chunks: r.j.chunks, chunk: r.j.chunk, have: r.j.have }, { state: "uploading", chunks: 3, chunk: P.CHUNK_BYTES, have: [] });
});

test("pieces are checked (index, length, sha256), a resumed upload says what it already has, commit re-hashes the whole file", async () => {
  const store = memoryDesk();
  await approved(store);
  await begin(store);
  assert.equal((await put(store, 3, piece(0))).s, 400);                                  /* no 4th piece */
  assert.equal((await put(store, 0, piece(0).subarray(1))).s, 400);                       /* short */
  const bad = await put(store, 0, piece(0), sha(Buffer.from("other")));
  assert.equal(bad.s, 400); assert.equal(bad.j.code, "hash");
  assert.equal((await put(store, 0)).s, 200);
  /* commit before every piece is in: 409 missing, with the list */
  let c = await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
  assert.equal(c.s, 409); assert.equal(c.j.code, "missing"); assert.deepEqual(c.j.missing, [1, 2]);
  /* the Mac restarts: begin again with the same file -> what it has */
  assert.deepEqual((await begin(store)).j.have, [0]);
  assert.equal((await put(store, 1)).s, 200);
  assert.equal((await put(store, 2)).s, 200);
  c = await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
  assert.equal(c.s, 200, c.buf.toString());
  assert.equal(c.j.state, "ready");
  assert.match(c.j.fileName, /^VID_\d{8}_\d{6}\.mp4$/);
  /* again: nothing changes */
  const again = await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
  assert.equal(again.j.state, "ready"); assert.equal(again.j.already, true);
  assert.equal((await begin(store)).j.state, "ready");
});

test("commit: a stored file that doesn't match the size and sha256 is thrown away and asked for again", async () => {
  const store = memoryDesk();
  await approved(store);
  await begin(store);
  for (let i = 0; i < 3; i++) await put(store, i);
  /* the store hands back something else for piece 1 */
  await store.set("postpart/" + NAME + "/1", Buffer.alloc(P.CHUNK_BYTES, 1));
  const c = await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
  assert.equal(c.s, 409); assert.equal(c.j.code, "hash");
  assert.equal((await store.list({ prefix: "postpart/" })).blobs.length, 0);
  assert.deepEqual((await begin(store)).j.have, []);
});

test("commit: a piece that can't be read just now keeps every piece (503), and the next commit marks it ready", async () => {
  const store = memoryDesk();
  await approved(store);
  await begin(store);
  for (let i = 0; i < 3; i++) await put(store, i);
  const get = store.get.bind(store);
  let glitch = true;
  store.get = async (k, o) => { if (glitch && k === "postpart/" + NAME + "/1") { glitch = false; throw new Error("blobs hiccup"); } return get(k, o); };
  const c = await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
  assert.equal(c.s, 503); assert.equal(c.j.code, "retry");
  assert.equal((await store.list({ prefix: "postpart/" })).blobs.length, 3);
  assert.equal((await store.get("post/" + NAME + ".json", { type: "json" })).state, "uploading");
  const again = await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } });
  assert.equal(again.s, 200); assert.equal(again.j.state, "ready");
});

/* ---------- Luke downloads ---------- */
test("Ready to post lists ready edits newest first, without the internal name in the file name; pieces put the file back together byte for byte", async () => {
  const store = memoryDesk();
  await approved(store);
  assert.equal((await uploadAll(store)).s, 200);
  /* an upload still on its way is counted, not listed */
  await store.setJSON("post/other__x__1.json", { name: "other__x__1", state: "uploading", size: 10, chunks: 1, got: {} });
  const l = await call("/api/edits/posts", { store });
  assert.equal(l.s, 200);
  assert.equal(l.j.items.length, 1);
  assert.equal(l.j.coming, 1);
  const it = l.j.items[0];
  assert.equal(it.id, NAME);
  assert.equal(it.size, BYTES.length);
  assert.equal(it.chunks, 3);
  assert.equal(it.sha256, sha(BYTES));
  assert.equal(it.line, "The Notebook (2004) · Heartbreak");
  assert.equal(it.song, "touchme");
  assert.equal(it.preview, true);
  assert.doesNotMatch(it.fileName, /touchme|dialogue/);
  /* 5 Dec 2026 (style banks): a ready edit's pieces aren't handed out; taking it for a page opens them */
  assert.equal((await call("/api/edits/posts/" + NAME + "/part/0", { store })).s, 404);
  assert.equal((await takeIt(store)).s, 200);
  const parts = [];
  for (let i = 0; i < it.chunks; i++) {
    const r = await call("/api/edits/posts/" + NAME + "/part/" + i, { store });
    assert.equal(r.s, 200);
    assert.equal(r.res.headers.get("content-type"), "application/octet-stream");
    assert.match(r.res.headers.get("cache-control"), /no-store/);
    parts.push(r.buf);
  }
  assert.ok(Buffer.concat(parts).equals(BYTES));
  assert.equal((await call("/api/edits/posts/" + NAME + "/part/3", { store })).s, 404);
  assert.equal((await call("/api/edits/posts/" + NAME + "/part/0", { store, cookie: false })).s, 401);
  /* the preview is streamed from Drive with Range, only for a ready post's own preview */
  const pv = await call("/api/edits/posts/" + NAME + "/preview", { store, headers: { range: "bytes=0-9" } });
  assert.equal(pv.s, 206); assert.equal(pv.buf.length, 10);
  assert.equal((await call("/api/edits/posts/nothing__here__1/preview", { store })).s, 404);
});

/* 5 Dec 2026 (hold until posted everywhere; Luke: "nothing should be deleted from the HQ until that edit is confirmed as
   posted"): "Saved? Yes" no longer hides the edit or deletes it after 2 minutes. It stays held (saved, with its undo)
   and leaves only once it is posted everywhere. It was: "Yes, saved: gone from the list at once, undo for 2 minutes,
   then the file is deleted and Drive moves to 3 Used/<song>/". */
test("Yes, saved: held in HQ with its 2-minute undo; once posted everywhere the file is deleted and Drive moves to 3 Used/<song>/", async () => {
  const store = memoryDesk();
  await approved(store);
  await uploadAll(store);
  const drv = fakeDrive();
  /* a GET from another site can't confirm, a POST from another origin is refused */
  assert.equal((await call("/api/edits/posts/confirm", { method: "POST", store, origin: "https://evil.example", body: { name: NAME } })).s, 403);
  /* 5 Dec 2026 (style banks): "Saved? Yes" comes after the take (from ready: 409 take-first) */
  const early = await call("/api/edits/posts/confirm", { method: "POST", store, body: { name: NAME } });
  assert.equal(early.s, 409); assert.equal(early.j.code, "take-first");
  assert.equal((await takeIt(store)).s, 200);
  let r = await call("/api/edits/posts/confirm", { method: "POST", store, body: { name: NAME } });
  assert.equal(r.s, 200); assert.equal(r.j.undoUntil, NOW + P.CONFIRM_MS);
  let l = await call("/api/edits/posts", { store, drv });
  assert.equal(l.j.items.length, 0);
  /* 5 Dec 2026: still held, said saved, with its undo (it was in `saving`, hidden) */
  assert.deepEqual(l.j.saving, []);
  assert.deepEqual(l.j.taken.map((x) => [x.id, x.saved, x.canUndo, x.undoUntil]), [[NAME, true, true, NOW + P.CONFIRM_MS]]);
  /* within 2 minutes nothing is finished, and undo brings it back */
  await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + 60000);
  assert.equal(drv.calls.moves.length, 0);
  r = await call("/api/edits/posts/unconfirm", { method: "POST", store, body: { name: NAME }, now: NOW + 60000 });
  assert.equal(r.s, 200);
  /* 5 Dec 2026 (style banks): undo goes back to taken (it was back to the ready list) */
  const back = (await call("/api/edits/posts", { store })).j;
  assert.equal(back.items.length, 0);
  assert.deepEqual(back.taken.map((x) => x.id), [NAME]);
  /* confirm again; undo after 2 minutes is refused */
  await call("/api/edits/posts/confirm", { method: "POST", store, body: { name: NAME } });
  r = await call("/api/edits/posts/unconfirm", { method: "POST", store, body: { name: NAME }, now: NOW + P.CONFIRM_MS });
  assert.equal(r.s, 409);
  /* 5 Dec 2026: past the undo but not posted yet: nothing leaves, and its pieces can still be downloaded */
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + P.CONFIRM_MS + 1), { finished: [], failed: [] });
  assert.equal((await call("/api/edits/posts/" + NAME + "/part/0", { store, now: NOW + P.CONFIRM_MS + 1 })).s, 200);
  assert.equal((await markPosted(store, { now: NOW + P.CONFIRM_MS })).j.everywhere, true);
  /* 8 Dec 2026 (Accounts v3): posted everywhere but not completed by Laura: it stays */
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + P.CONFIRM_MS + 1), { finished: [], failed: [] });
  await complete(store, NAME);
  /* the finish: Drive first, then the pieces, then the records */
  const done = await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + P.CONFIRM_MS + 1);
  assert.deepEqual(done, { finished: [NAME], failed: [] });
  assert.deepEqual(drv.calls.made, ["3 Used/touchme"]);
  assert.deepEqual(drv.calls.moves.map((m) => [m[0], m[2]]), [[F.mp4, F.appr], [F.prev, F.side], [F.json, F.side]]);
  assert.ok(drv.calls.moves.every((m) => m[1] === "USED3Usedtouchme"));
  assert.equal((await store.list({ prefix: "postpart/" })).blobs.length, 0);
  assert.equal(await store.get("post/" + NAME + ".json"), null);
  const used = await store.get("postused/" + NAME + ".json", { type: "json" });
  assert.equal(used.state, "used"); assert.equal(used.usedAt, NOW + P.CONFIRM_MS + 1);
  /* the Mac learns which ones were posted: the decision, the log and the decisions answer carry usedAt */
  assert.equal((await store.get("decision/" + NAME + ".json", { type: "json" })).usedAt, NOW + P.CONFIRM_MS + 1);
  const rows = await call("/api/edits/decisions", { cookie: false, headers: AUTH, store });
  assert.equal(rows.j.rows[0].usedAt, NOW + P.CONFIRM_MS + 1);
  assert.equal(rows.j.rows[0].posted, true);
  assert.equal(rows.j.lastDecisionAt, NOW + P.CONFIRM_MS + 1);
  /* a used edit is never uploaded again, and its pieces are gone for Luke */
  assert.equal((await begin(store)).j.state, "used");
  assert.equal((await call("/api/edits/posts/" + NAME + "/part/0", { store })).s, 404);
  assert.equal((await call("/api/edits/posts/confirm", { method: "POST", store, body: { name: NAME } })).s, 409);
  /* and nothing is done twice */
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + P.CONFIRM_MS + 99), { finished: [], failed: [] });
});

test("a Drive failure keeps the file in HQ (confirmed, hidden) and is tried again; a file missing from Drive is skipped", async () => {
  const store = memoryDesk();
  await approved(store);
  await uploadAll(store);
  await takeIt(store); /* 5 Dec 2026 (style banks): taken first */
  await call("/api/edits/posts/confirm", { method: "POST", store, body: { name: NAME } });
  await markPosted(store); /* 5 Dec 2026 (hold until posted everywhere): posted first */
  await complete(store, NAME);
  const broken = { ...fakeDrive(), async move() { throw new E.DriveError("Google Drive didn't answer in time"); } };
  const later = NOW + P.CONFIRM_MS + 1;
  assert.deepEqual(await P.finishDue(store, broken, "ROOTFOLDER0001", later), { finished: [], failed: [NAME] });
  assert.equal((await store.list({ prefix: "postpart/" })).blobs.length, 3);
  const rec = await store.get("post/" + NAME + ".json", { type: "json" });
  assert.equal(rec.state, "confirming"); assert.match(rec.tidyError, /didn't answer/);
  const l = await call("/api/edits/posts", { store, drv: broken, now: later });
  assert.equal(l.j.items.length, 0);
  /* 5 Dec 2026: the held card says so (it was saving[0]). 8 Dec 2026 (Accounts v3): an edit Laura completed has left
     Going out, so its tidy-up line is under saving again */
  assert.match(l.j.saving[0].tidyError, /didn't answer/);
  /* one file is gone from Drive (404): the others move and it finishes */
  const drv = fakeDrive();
  drv.move = async (f, to, from) => { if (f === F.json) throw new E.DriveError("The file wasn't found", 404); drv.calls.moves.push([f, to, from]); };
  /* it waits out its back-off first */
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", later + 1000), { finished: [], failed: [] });
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", later + P.tidyBackoff(1)), { finished: [NAME], failed: [] });
  assert.equal(drv.calls.moves.length, 2);
});

test("edits that keep failing to tidy back off and never block the others: oldest-tried first, a failed one waits longer each time", async () => {
  const store = memoryDesk();
  const mk = async (n, until) => {
    await store.setJSON("post/" + n + ".json", { name: n, state: "confirming", song: "touchme", size: 1, chunks: 1, confirmedAt: until - P.CONFIRM_MS, confirmUntil: until });
    await store.setJSON("decision/" + n + ".json", { id: n, choice: "approve", song: "touchme", at: NOW, to: F.appr, moves: [["file_" + n + "_00000", F.appr]] });
  };
  for (const n of ["a1", "a2", "a3", "z9"]) await mk(n, NOW);
  const drv = fakeDrive();
  drv.move = async (f, to, from) => { if (/^file_a/.test(f)) throw new E.DriveError("Forbidden", 403); drv.calls.moves.push([f, to, from]); };
  const finished = [];
  let failedRuns = 0;
  for (let k = 0; k < 5; k++) {
    const r = await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + 1 + k * 30000);
    finished.push(...r.finished);
    if (r.failed.length) failedRuns++;
  }
  /* z9 is tidied even though a1..a3 fail for good */
  assert.deepEqual(finished, ["z9"]);
  assert.equal(await store.get("post/z9.json"), null);
  /* and the failing ones are not retried on every 30 s poll */
  assert.ok(failedRuns < 5, "failing edits were retried on every run");
  const a1 = await store.get("post/a1.json", { type: "json" });
  assert.equal(a1.state, "confirming"); assert.ok(a1.tries >= 1); assert.ok(a1.nextTryAt > NOW + 1);
  /* back-off grows with each try and is capped */
  assert.ok(P.tidyBackoff(1) < P.tidyBackoff(2));
  assert.ok(P.tidyBackoff(50) <= 30 * 60 * 1000);
  /* once the back-off is over it is tried again */
  const r = await P.finishDue(store, fakeDrive(), "ROOTFOLDER0001", NOW + 60 * 60 * 1000);
  assert.deepEqual(r.finished.sort(), ["a1", "a2", "a3"]);
});

test("the Mac's poll finishes due confirmations after its answer (ctx.after), never slowing it", async () => {
  const store = memoryDesk();
  await approved(store);
  await uploadAll(store);
  await takeIt(store); /* 5 Dec 2026 (style banks): taken first */
  await call("/api/edits/posts/confirm", { method: "POST", store, body: { name: NAME } });
  await markPosted(store); /* 5 Dec 2026 (hold until posted everywhere): posted first */
  await complete(store, NAME);
  const later = [];
  const drv = fakeDrive();
  const r = await call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, drv, body: { worker: "mac-mini", free: true }, now: NOW + P.CONFIRM_MS + 5, after: (p) => later.push(p) });
  assert.equal(r.s, 200);
  assert.equal(later.length, 1);
  await Promise.all(later);
  assert.equal(drv.calls.moves.length, 3);
  assert.ok(await store.get("postused/" + NAME + ".json"));
});

test("the sample lists made-up posts and saves nothing", async () => {
  const store = memoryDesk();
  const l = await call("/api/edits/posts?sample=1", { store });
  assert.equal(l.s, 200); assert.equal(l.j.sample, true); assert.ok(l.j.items.length >= 2);
  assert.ok(l.j.items.every((x) => /^VID_\d{8}_\d{6}\.mp4$/.test(x.fileName)));
  assert.deepEqual(Sample.samplePosts(NOW).items.map((x) => x.id), l.j.items.map((x) => x.id));
  assert.equal((await call("/api/edits/posts/confirm?sample=1", { method: "POST", store, body: { name: l.j.items[0].id } })).j.sample, true);
  assert.equal(store._map.size, 0);
});

/* ---------- Make: Song, Style type, Language, How many, Made by ---------- */
test("Style type: Romantic is today's movie-dialogue look with its options; a type that isn't ready is refused; old jobs still read", () => {
  const romantic = E.STYLE_TYPES.find((t) => t.key === "romantic");
  assert.equal(romantic.ready, true);
  assert.deepEqual(romantic.styles, ["movie-dialogue", "movie-glow"]);
  assert.deepEqual(romantic.options, ["look", "tone", "footage", "couple"]);
  assert.ok(E.STYLE_TYPES.every((t) => /^[a-z-]{2,20}$/.test(t.key) && t.label));
  const job = (b) => E.validateJob({ song: "touchme", n: 2, ...b }, ["touchme"]).job;
  /* type alone = today's default look */
  assert.deepEqual(job({ type: "romantic" }), { song: "touchme", styles: ["movie-dialogue"], n: 2, lang: "en", seconds: 31, tone: "", footage: "all", couple: true, model: "opus5", type: "romantic" });
  assert.deepEqual(job({ type: "romantic", styles: ["movie-dialogue", "movie-glow"], tone: "sensual" }).styles, ["movie-dialogue", "movie-glow"]);
  assert.throws(() => job({ type: "romantic", styles: ["vibe-wall"] }), /isn't part of Romantic/);
  assert.throws(() => job({ type: "club" }), /Style type/);
  for (const t of E.STYLE_TYPES.filter((x) => !x.ready)) assert.throws(() => job({ type: t.key }), /coming soon/);
  /* no type = as before (the old page, the old tests) */
  assert.equal("type" in job({ styles: ["movie-dialogue"] }), false);
  assert.equal(E.jobLine({ styles: ["movie-dialogue"], type: "romantic", tone: "heartbreak" }), "Romantic · Dialogue scene · Heartbreak");
});

/* ---------- the page (js/hq-edits.js) ---------- */
test("the page: pieces fetched one by one and checked against size and sha256; Save to phone is its own tap (share sheet with the file, else a plain download); then Saved to your phone? Yes / Not yet, with Undo", async () => {
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /"posts\/" \+ encodeURIComponent\(id\) \+ "\/part\/" \+ i/);
  assert.match(js, /crypto\.subtle\.digest\("SHA-256"/);
  assert.match(js, /blob\.size !== it\.size/);
  assert.match(js, /new File\(\[blob\], it\.fileName, \{ type: "video\/mp4" \}\)/);
  /* the share sheet needs a fresh tap: it is never called right after the download's awaits */
  const save = js.slice(js.indexOf("function saveToPhone"), js.indexOf("function confirmSaved"));
  assert.match(save, /navigator\.canShare\(\{ files: \[f\] \}\)/);
  assert.match(save, /navigator\.share\(\{ files: \[f\] \}\)/);
  assert.match(save, /a\.download = /);
  assert.doesNotMatch(js.slice(js.indexOf("function download"), js.indexOf("function saveToPhone")), /navigator\.share/);
  assert.match(js, /Saved to your phone\?/);
  assert.match(js, /post\("posts\/confirm", \{ name: id \}\)/);
  assert.match(js, /post\("posts\/unconfirm", \{ name: id \}\)/);
  /* a phone sometimes drops the cookie on one call: a piece's 401 is retried once before "Sign in again" */
  const fp = js.slice(js.indexOf("function fetchPiece"), js.indexOf("function download"));
  assert.match(fp, /r\.status === 401 && !re401/);
  assert.match(fp, /setTimeout\(ok, 600\)/);
  /* never the internal name as the saved file's name */
  assert.doesNotMatch(save, /it\.id|\.name \+/);
});

/* 6 Dec 2026 (Luke: "seeing no preview on unsorted section"): an edit the Mac uploaded without its preview id still
   shows its preview: HQ finds <name>.preview.mp4 among the decision's own files in Drive, once, and keeps it. */
test("an upload without a preview id finds its preview in Drive once, keeps it, and says No preview when there is none", async () => {
  const store = memoryDesk();
  await approved(store, { presetId: "" });
  const lists = [];
  const drv = { ...fakeDrive(), async list(folder, o) { lists.push([folder, o && o.extra]); return folder === F.side ? [{ id: "fileNOTOURS00001", name: NAME + ".preview.mp4", size: "9" }, { id: F.prev, name: NAME + ".preview.mp4", size: "1500000" }] : []; } };
  assert.equal((await begin(store, { preview: undefined, previewSize: undefined })).s, 200);
  for (let i = 0; i < 3; i++) assert.equal((await put(store, i)).s, 200);
  assert.equal((await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } })).s, 200);
  const l = await call("/api/edits/posts", { store, drv });
  assert.equal(l.j.items[0].preview, true, "the card offers a preview before anyone looked");
  const pv = await call("/api/edits/posts/" + NAME + "/preview", { store, drv, headers: { range: "bytes=0-9" } });
  assert.equal(pv.s, 206); assert.equal(pv.buf.length, 10);
  assert.equal(lists[0][0], F.side, "it looks in the folder the preview was moved to");
  assert.match(lists[0][1], new RegExp("name = '" + NAME + "\\.preview\\.mp4'"));
  const rec = await store.get("post/" + NAME + ".json", { type: "json" });
  assert.equal(rec.preview, F.prev, "only a file that is one of the decision's own files");
  assert.equal(rec.previewSize, 1500000);
  const n = lists.length;
  assert.equal((await call("/api/edits/posts/" + NAME + "/preview", { store, drv, headers: { range: "bytes=0-9" } })).s, 206);
  assert.equal(lists.length, n, "kept: Drive is not asked again");
});

test("no preview in Drive: the card says No preview and Drive isn't asked again; a Drive error marks nothing", async () => {
  const store = memoryDesk();
  await approved(store, { presetId: "" });
  assert.equal((await begin(store, { preview: undefined, previewSize: undefined })).s, 200);
  for (let i = 0; i < 3; i++) assert.equal((await put(store, i)).s, 200);
  assert.equal((await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } })).s, 200);
  const broken = { ...fakeDrive(), async list() { throw new Error("Drive is down"); } };
  assert.equal((await call("/api/edits/posts/" + NAME + "/preview", { store, drv: broken })).s, 404);
  assert.equal((await store.get("post/" + NAME + ".json", { type: "json" })).previewMissing, undefined);
  let asked = 0;
  const empty = { ...fakeDrive(), async list() { asked++; return []; } };
  assert.equal((await call("/api/edits/posts/" + NAME + "/preview", { store, drv: empty })).s, 404);
  assert.equal((await store.get("post/" + NAME + ".json", { type: "json" })).previewMissing, true);
  const l = await call("/api/edits/posts", { store, drv: empty });
  assert.equal(l.j.items[0].preview, false);
  const before = asked;
  assert.equal((await call("/api/edits/posts/" + NAME + "/preview", { store, drv: empty })).s, 404);
  assert.equal(asked, before);
});

/* 6 Dec 2026: approve -> Ready to post at once; undo inside the 10 minutes takes it back out; never once someone took it */
const undoIt = (store, o = {}) => call("/api/edits/undo", { method: "POST", store, body: { id: NAME }, ...o });
test("a fresh approve is in Ready to post at once, and its undo takes it back out (file pieces too)", async () => {
  const store = memoryDesk();
  await approved(store, { at: NOW - 60000 });
  assert.equal((await uploadAll(store)).j.state, "ready");
  let l = await call("/api/edits/posts", { store });
  assert.deepEqual(l.j.items.map((x) => x.id), [NAME]);
  const u = await undoIt(store);
  assert.equal(u.s, 200);
  l = await call("/api/edits/posts", { store });
  assert.deepEqual(l.j.items, []);
  assert.equal(await store.get("post/" + NAME + ".json"), null);
  assert.deepEqual(((await store.list({ prefix: "postpart/" + NAME + "/" })).blobs || []).length, 0);
  /* the Mac can't put it back: the decision is gone */
  assert.equal((await begin(store)).j.code, "not-approved");
});
test("an undo mid-upload stops the upload: the next piece and the commit find nothing", async () => {
  const store = memoryDesk();
  await approved(store, { at: NOW - 60000 });
  assert.equal((await begin(store)).s, 200);
  assert.equal((await put(store, 0)).s, 200);
  assert.equal((await undoIt(store)).s, 200);
  assert.equal((await put(store, 1)).j.code, "not-begun");
  assert.equal((await call("/api/edits/upload/commit", { method: "POST", cookie: false, headers: AUTH, store, body: { name: NAME } })).j.code, "not-begun");
});
test("undo is refused once someone took the edit for posting, and nothing moves", async () => {
  const store = memoryDesk();
  await approved(store, { at: NOW - 60000 });
  await uploadAll(store);
  assert.equal((await takeIt(store)).s, 200);
  const drv = fakeDrive();
  const u = await undoIt(store, { drv });
  assert.equal(u.s, 409); assert.equal(u.j.code, "held"); assert.match(u.j.error, /Luke already took it/);
  assert.deepEqual(drv.calls.moves, []);
  assert.ok(await store.get("decision/" + NAME + ".json", { type: "json" }));
  assert.equal((await store.get("post/" + NAME + ".json", { type: "json" })).state, "taken");
});
test("an undo of an approve that never went up (or a reject) still works as before", async () => {
  const store = memoryDesk();
  await approved(store, { at: NOW - 60000 });
  assert.equal((await undoIt(store)).s, 200);
  await approved(store, { at: NOW - 60000, choice: "reject" });
  assert.equal((await undoIt(store)).s, 200);
});

/* 7 Dec 2026 (Luke: "when we download one it comes to our phones as a file we want it to save to camera roll"):
   an iPhone never falls back to a plain download by itself -- the share sheet ("Save Video") or a note saying why;
   Android and a computer download the file (the Gallery shows Downloads) */
test("Save to camera roll: iPhone share sheet only, never a silent file; Android/computer a plain download", async () => {
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const src = js.slice(js.indexOf("  function phoneKind"), js.indexOf("  /* Saved to your phone? Yes: from the download's question"));
  async function run(ua, opts = {}) {
    const clicks = [], shared = [];
    const navigator = { userAgent: ua, maxTouchPoints: opts.touch || 0,
      canShare: opts.noShare ? undefined : () => true,
      share: opts.noShare ? undefined : (x) => { shared.push(x); return opts.fail ? Promise.reject({ name: opts.fail }) : Promise.resolve(); } };
    const document = { createElement: () => ({ click() { clicks.push(this.download); }, remove() {} }), body: { appendChild() {} } };
    const URL = { createObjectURL: () => "blob:x", revokeObjectURL() {} };
    const state = { dl: { e1: { phase: "file", file: { name: "VID_1.mp4" } } } };
    const fn = new Function("navigator", "document", "URL", "state", "patchPost", "setTimeout", src + "; return { saveToPhone, phoneKind };");
    const api = fn(navigator, document, URL, state, () => {}, () => {});
    api.saveToPhone("e1", opts.plainOnly);
    await new Promise((r) => setImmediate(r));
    return { clicks, shared, d: state.dl.e1, kind: api.phoneKind() };
  }
  const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1";
  let r = await run(IOS);
  assert.equal(r.kind, "ios"); assert.equal(r.shared.length, 1); assert.equal(r.clicks.length, 0); assert.equal(r.d.phase, "ask");
  r = await run(IOS, { fail: "NotAllowedError" });
  assert.equal(r.clicks.length, 0); assert.equal(r.d.phase, "file"); assert.match(r.d.note, /didn't open Save Video \(NotAllowedError\)/);
  r = await run(IOS, { fail: "AbortError" });
  assert.equal(r.clicks.length, 0); assert.match(r.d.note, /Not saved/);
  r = await run(IOS, { noShare: true });
  assert.equal(r.clicks.length, 0); assert.match(r.d.note, /Open HQ in Safari/);
  r = await run(IOS, { plainOnly: true });
  assert.deepEqual(r.clicks, ["VID_1.mp4"]);
  r = await run("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15", { touch: 5 });
  assert.equal(r.kind, "ios"); assert.equal(r.shared.length, 1);
  r = await run("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile Safari/537.36");
  assert.equal(r.kind, "android"); assert.deepEqual(r.clicks, ["VID_1.mp4"]); assert.equal(r.shared.length, 0); assert.equal(r.d.phase, "ask");
  r = await run("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 Safari/537.36");
  assert.equal(r.kind, "computer"); assert.deepEqual(r.clicks, ["VID_1.mp4"]);
  assert.match(js, /"Save to camera roll" : "Save to phone"/);
  assert.match(js, /Then tap Save Video\./);
});

/* 8 Dec 2026 (Luke: "the post page in social farm let's make the previews load there well so we can see them"): a Post
   card's poster is the first frame the Mac sent with the edit, served behind the login; the card loads like Review's */
test("Post previews: posts/<name>/poster answers the Mac's first frame as a JPEG behind the login; none = 404", async () => {
  const store = memoryDesk();
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 7)]);
  await store.setJSON("edit/" + NAME + ".json", { name: NAME, file: "f", poster: "data:image/jpeg;base64," + jpg.toString("base64") });
  assert.equal((await call("/api/edits/posts/" + NAME + "/poster", { cookie: false, store })).s, 401);
  const r = await call("/api/edits/posts/" + NAME + "/poster", { store });
  assert.equal(r.s, 200); assert.equal(r.res.headers.get("content-type"), "image/jpeg");
  assert.match(r.res.headers.get("cache-control"), /^private/);
  assert.deepEqual(r.buf, jpg);
  assert.equal((await call("/api/edits/posts/nobody__here__x1/poster", { store })).s, 404);
  assert.equal((await call("/api/edits/posts/" + encodeURIComponent("../x") + "/poster", { store })).s, 404);
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const card = js.slice(js.indexOf("function postCard(it)"), js.indexOf("function postCard(it)") + 1500);
  assert.match(card, /muted loop playsinline preload="none" data-src="/);
  assert.match(card, /"\/poster"/);
  assert.match(card, /data-etap="/);
  assert.match(js, /function vidSub\(\) \{ return state\.sub === "review" \|\| state\.sub === "post"; \}/);
});

/* 8 Dec 2026 (Luke: "i want it straight to the photos when we click it"): inside the HQ app that says saveVideo, the
   file goes to the app in pieces and the app saves it to Photos; an older app keeps the share sheet */
test("Save to Photos: the page hands the video to the HQ app only when the app says it can", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /A\.platform === "ios" && A\.saveVideo === true && window\.webkit/);
  assert.match(js, /if \(appSaves\(\)\) \{ appSave\(id, f\); return; \}/);
  assert.match(js, /postMessage\(\{ type: "saveVideo", job: job, i: i, n: n, name: f\.name \|\| "video\.mp4", size: f\.size, data:/);
  assert.match(js, /m\.type === "videoSaved" && m\.job === job/);
  assert.match(js, /if \(ok\) \{ confirmSaved\(id\); return; \}/);
  assert.match(js, /"Save to Photos"/);
});
