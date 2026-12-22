import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import {movie} from "./clip-fixture.mjs";
/* HQ › Accounts v3 on the server (8 Dec 2026). Luke: "literally make it like Pamba", then, the same day: "in the going
   out section we don't need to mark anything as posted. Laura, once she handles YouTube and sees all the lights are
   green, marks it as complete"; "keep the video in HQ until Laura confirms"; "post history is kept". What it pins:
   - Schedule to the accounts ticked (farm/autopost {name, accounts}): one press, TikTok first then Instagram, ONE account
     per app (a second TikTok is refused in plain words), never YouTube or a main account, an account from another
     record under its own record, the take waits only for the apps ticked (and YouTube, Laura's), `now` goes through
     Post now; the old {name, page} call is unchanged;
   - Upload a video straight into the Library (posts/upload/begin|chunk|commit behind the login): it lands as Ready
     with its kind, name and song, resumes, refuses a repeat, plays from its own bytes by Range, and is then scheduled
     like any other; the worker key can't use it and the sample saves nothing;
   - Going out's lights (TikTok · Instagram · YouTube: posted, waiting, problem) and the issue reported for an edit;
   - post_complete: refused until every light is green and no issue is open; then "checked by Laura", the edit leaves
     Going out, and only then may the tidy-up take its video; the farm can fetch the file for a Retry until then;
   - history: posts are never trimmed; activity that leaves the live file is kept by month; Activity across accounts;
   - the sample: its farm accounts are the sample records' accounts.
   Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { DEFAULT_ROSTER } from "../netlify/lib/staff.mjs";
import { TOOLS, toolsFor, instructionsFor, callTool } from "../netlify/lib/staff-tools.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z");
const H = 3600000, MIN = 60000;
const ADMIN = "made-up-admin-password", WORKER = "made-up-worker-token-0123456789", ORIGIN = "https://badscandal.com";
const envOf = () => (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
const LOGINS = memoryDesk();
const PH = "00008101-0000000000000AAA";
const TT = "tiktok:made_up_edits", IG = "instagram:made_up_fans", TT2 = "tiktok:made_up_second", IG3 = "instagram:made_up_solo";
const PAGE = { id: "pgmadeup0001", name: "An old name", family: "movie", styles: ["movie"], tiktok: "made_up_edits", instagram: "made_up_fans", youtube: "made_up_shorts", runBy: "", retired: false,
  access: { youtube: { state: "ok", by: "Laura", at: NOW - H, handle: "made_up_shorts" } }, freq: { youtube: 2 } };
const PAGE2 = { id: "pgmadeup0002", name: "Another old name", family: "movie", styles: ["movie"], tiktok: "made_up_second", instagram: "", youtube: "", runBy: "", retired: false };
const PAGE3 = { id: "pgmadeup0003", name: "A third old name", family: "movie", styles: ["movie"], tiktok: "", instagram: "made_up_solo", youtube: "", runBy: "", retired: false };
const PAGE4 = { id: "pgmadeup0004", name: "Power", family: "stock", styles: ["stock"], tiktok: "", instagram: "made_up_power", youtube: "", runBy: "", retired: false };
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);
const sha = (b) => createHash("sha256").update(b).digest("hex");

async function call(path, { method = "GET", body, raw, cookie = true, headers = {}, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: raw != null ? raw : body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf(), prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  const buf = new Uint8Array(await res.arrayBuffer());
  let j = null; if (/json/.test(res.headers.get("content-type") || "")) { try { j = JSON.parse(Buffer.from(buf).toString()); } catch {} }
  return { s: res.status, j, buf, headers: res.headers };
}
async function farmStore({ pages = [PAGE, PAGE2, PAGE3, PAGE4], ready = ["edit-a", "edit-b", "edit-c", "edit-d"] } = {}) {
  const store = memoryDesk();
  await store.setJSON("banks/pages.json", pages);
  for (const n of ready) {
    await store.setJSON("post/" + n + ".json", { name: n, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "touchme", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - H, presetId: null, fileName: "VID_1.mp4" });
    await store.set("postpart/" + n + "/0", new Uint8Array(10).fill(7));
  }
  for (const [id, pg] of [[TT, PAGE.id], [IG, PAGE.id], [TT2, PAGE2.id], [IG3, PAGE3.id], ["instagram:made_up_power", PAGE4.id]]) await F.saveSettings(store, { account: id, phone: PH, page: pg }, NOW);
  await F.sync(store, { phones: [{ udid: PH, model: "iPhone 12", online: true, battery: 90, wifi: false }],
    accounts: [TT, IG, TT2, IG3, "instagram:made_up_power"].map((id) => ({ id, phone: PH, status: "posting", warmDay: 7, postDay: 0 })) }, NOW);
  return store;
}
const rec = (store, name) => store.get("post/" + name + ".json", { type: "json" });
const posts = async (store) => ((await store.get(F.POSTS, { type: "json" })) || { items: [] }).items;

/* ---------- 1. Schedule to the accounts ticked ---------- */
test("Schedule to the accounts ticked: one press, TikTok first then Instagram, YouTube left to Laura; the take waits for what was ticked", async () => {
  const store = await farmStore();
  const r = await F.autopost(store, { name: "edit-a", accounts: [IG, TT] }, NOW, {}, rand);
  assert.equal(r.ok, true);
  assert.deepEqual(r.items.map((x) => [x.account, x.page, x.status]), [[TT, PAGE.id, "needs_caption"], [IG, PAGE.id, "needs_caption"]], "TikTok's item first, whatever the order ticked");
  assert.ok(r.items[1].at > r.items[0].at, "Instagram goes after TikTok");
  const a = await rec(store, "edit-a");
  assert.deepEqual([a.state, a.taken.page, a.taken.by, a.taken.platforms], ["taken", PAGE.id, F.BY, ["tiktok", "instagram", "youtube"]], "YouTube stays in: Laura posts it");
  /* only TikTok ticked: Instagram of the same record is not waited for; nothing is made for it */
  const one = await F.autopost(store, { name: "edit-b", accounts: [TT] }, NOW, {}, rand);
  assert.deepEqual(one.items.map((x) => x.account), [TT]);
  assert.deepEqual((await rec(store, "edit-b")).taken.platforms, ["tiktok", "youtube"]);
  /* an account from another record (their apps differ): its item sits under its own record; the take is TikTok's */
  const mix = await F.autopost(store, { name: "edit-c", accounts: [IG3, TT2] }, NOW, {}, rand);
  assert.deepEqual(mix.items.map((x) => [x.account, x.page]), [[TT2, PAGE2.id], [IG3, PAGE3.id]]);
  assert.deepEqual([(await rec(store, "edit-c")).taken.page, (await rec(store, "edit-c")).taken.platforms], [PAGE2.id, ["tiktok"]]);
  /* the route takes the same body */
  const viaRoute = await call("/api/edits/farm/autopost", { method: "POST", store, body: { name: "edit-d", accounts: [IG] } });
  assert.deepEqual([viaRoute.s, viaRoute.j.items.map((x) => x.account)], [200, [IG]]);
  /* the old call (a record's id) still works as it did */
  const old = await farmStore({ ready: ["edit-z"] });
  const o = await F.autopost(old, { name: "edit-z", page: PAGE.id }, NOW, {}, rand);
  assert.deepEqual(o.items.map((x) => x.account), [TT, IG]);
  assert.deepEqual((await rec(old, "edit-z")).taken.platforms, ["tiktok", "instagram", "youtube"]);
});

test("Schedule refusals, each in plain words and with nothing made: two accounts of one app, YouTube, a main account, not on the farm, the wrong kind, nothing ticked", async () => {
  const store = await farmStore();
  const no = async (accounts, re, extra = {}) => { await assert.rejects(F.autopost(store, { name: "edit-a", accounts, ...extra }, NOW, {}, rand), re); };
  await no([TT, TT2], /Two TikTok accounts never post the same video: TikTok spots a repeat\. Tick one of @made_up_edits and @made_up_second\./);
  await no([], /Tick the accounts it goes to\./);
  await no(["youtube:made_up_shorts"], /The iPhone farm never posts on YouTube: Laura posts it there\./);
  await no(["tiktok:badscandal"], /@badscandal \(TikTok\) is never run by the farm\./);
  await no(["instagram:badscandalfanedits"], /never run by the farm/);
  await no(["tiktok:made_up_nobody"], /@made_up_nobody \(TikTok\) isn't on the iPhone farm\./);
  await no([TT, "instagram:made_up_power"], /@made_up_power \(Instagram\) doesn't post that kind of video\./);
  await no([TT], /Pick a day from today on\./, { day: "2020-01-01" });
  await F.pause(store, { account: IG }, NOW, true);
  await no([IG], /@made_up_fans \(Instagram\) is paused\. Resume it first/);
  await F.saveSettings(store, { account: IG3, trackOnly: true }, NOW);
  await no([IG3], /track only/);
  assert.equal((await posts(store)).length, 0, "nothing was put on the schedule");
  assert.equal((await rec(store, "edit-a")).state, "ready", "and the video is still in Ready");
  for (const m of [/group/i]) for (const text of ["Two TikTok accounts never post the same video", "Tick the accounts it goes to."]) assert.doesNotMatch(text, m);
  /* the same video already on a TikTok account: a second TikTok is refused later too (rule 2) */
  await F.autopost(store, { name: "edit-a", accounts: [TT] }, NOW, {}, rand);
  await assert.rejects(F.autopost(store, { name: "edit-a", accounts: [TT2] }, NOW, {}, rand), /already going to @made_up_edits \(TikTok\): the same edit never goes on two TikTok accounts/);
});

test("Schedule with now: the ticked accounts go out through Post now (TikTok in 2 minutes, Instagram 8 after), in one press", async () => {
  const store = await farmStore();
  const r = await F.autopost(store, { name: "edit-a", accounts: [TT, IG], now: true, by: "Luke" }, NOW, {}, rand);
  assert.equal(r.now, true);
  assert.deepEqual(r.items.map((x) => [x.account, x.at - NOW]), [[TT, 2 * MIN], [IG, 10 * MIN]]);
  const saved = await posts(store);
  assert.deepEqual(saved.map((x) => [x.account, x.at - NOW, !!x.postNow]), [[TT, 2 * MIN, true], [IG, 10 * MIN, true]]);
});

/* ---------- 2. Upload a video straight into the Library ---------- */
const bytesOf = (n, fill) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (fill + i) % 251; return b; };
async function upload(store, bytes, body = {}, { stopAfter = Infinity } = {}) {
  const b = await call("/api/edits/posts/upload/begin", { method: "POST", store, body: { size: bytes.length, sha256: sha(bytes), kind: "movie", ...body } });
  if (b.s !== 200) return b;
  let sent = 0;
  for (let i = 0; i < b.j.chunks; i++) {
    if (b.j.have.includes(i)) continue;
    if (sent >= stopAfter) return b;
    const piece = bytes.subarray(i * b.j.chunk, Math.min(bytes.length, (i + 1) * b.j.chunk));
    const c = await call("/api/edits/posts/upload/chunk?name=" + b.j.name + "&i=" + i, { method: "POST", store, raw: piece, headers: { "content-type": "application/octet-stream", "x-chunk-sha256": sha(piece) } });
    assert.equal(c.s, 200, JSON.stringify(c.j));
    sent++;
  }
  const done = await call("/api/edits/posts/upload/commit", { method: "POST", store, body: { name: b.j.name } });
  return { ...done, name: b.j.name, begin: b.j };
}
test("Upload a video: it lands in Ready with its kind, name and song; it plays from its own bytes; it is scheduled like any other", async () => {
  const store = await farmStore({ ready: [] });
  // 19 Dec: preserve the two-piece range test with a verifiable vertical original.
  const bytes = movie(1080,1920,false,25,true,P.CHUNK_BYTES + 1234 - movie(1080,1920,false,25,true,0).length);
  const poster = "data:image/jpeg;base64," + Buffer.from(bytesOf(300, 9)).toString("base64");
  const up = await upload(store, bytes, { title: "  A made-up   upload <b> ", song: "touchme", type: "video/quicktime", poster });
  assert.deepEqual([up.s, up.j.state, up.j.group], [200, "ready", "movie"]);
  assert.match(up.name, /^up[a-z0-9]{8,}$/);
  assert.match(up.j.fileName, /^VID_\d{8}_\d{6}\.mov$/, "a camera-roll MOV keeps its ending");
  const list = await call("/api/edits/posts", { store });
  const it = list.j.items.find((x) => x.id === up.name);
  assert.deepEqual([it.title, it.own, it.by, it.group, it.family, it.song, it.preview, it.size], ["A made-up upload b", true, "Luke", "movie", "movie", "touchme", true, bytes.length]);
  assert.equal(list.j.banks.find((x) => x.id === "movie").ready, 1);
  assert.equal(list.j.coming, 0);
  /* its preview is the file itself, a piece per Range request */
  const head = await call("/api/edits/posts/" + up.name + "/preview", { store, headers: { range: "bytes=0-1" } });
  assert.deepEqual([head.s, head.headers.get("content-range"), head.headers.get("content-type"), [...head.buf]], [206, "bytes 0-1/" + bytes.length, "video/quicktime", [...bytes.subarray(0, 2)]]);
  const mid = await call("/api/edits/posts/" + up.name + "/preview", { store, headers: { range: "bytes=100-" } });
  assert.deepEqual([mid.s, mid.headers.get("content-range"), mid.buf.length], [206, "bytes 100-" + (P.CHUNK_BYTES - 1) + "/" + bytes.length, P.CHUNK_BYTES - 100], "to the end of the piece it starts in");
  const tail = await call("/api/edits/posts/" + up.name + "/preview", { store, headers: { range: "bytes=" + P.CHUNK_BYTES + "-" } });
  assert.deepEqual([tail.s, [...tail.buf.subarray(0, 3)]], [206, [...bytes.subarray(P.CHUNK_BYTES, P.CHUNK_BYTES + 3)]]);
  assert.equal((await call("/api/edits/posts/" + up.name + "/preview", { store, headers: { range: "bytes=" + bytes.length + "-" } })).s, 416);
  const pic = await call("/api/edits/posts/" + up.name + "/poster", { store });
  assert.deepEqual([pic.s, pic.headers.get("content-type"), pic.buf.length], [200, "image/jpeg", 300]);
  /* scheduled like any other video: the take, the farm's items, the file the phone fetches once it has a caption */
  const r = await call("/api/edits/farm/autopost", { method: "POST", store, body: { name: up.name, accounts: [TT, IG] } });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.deepEqual([(await rec(store, up.name)).state, (await rec(store, up.name)).taken.page], ["taken", PAGE.id]);
  const row = (await B.readTaken(store, [new Date(NOW).toISOString().slice(0, 7)])).find((x) => x.edit === up.name);
  assert.equal(row.title, "A made-up upload b", "the take row carries its name");
  assert.equal(await F.filePart(store, up.name, 0), null, "not before it has a caption");
  await F.captionAnswer(store, { item: r.j.items[0].id, caption: "A made-up caption" }, NOW);
  assert.equal((await F.filePart(store, up.name, 1)).length, 1234);
});

test("Upload: resumes, refuses a repeat and bad files, drops one left unfinished; only a login may; the sample saves nothing", async () => {
  const store = await farmStore({ ready: [] });
  const bytes = bytesOf(2 * P.CHUNK_BYTES + 5, 11);
  const first = await upload(store, bytes, {}, { stopAfter: 1 });
  assert.deepEqual([first.j.chunks, first.j.have], [3, []]);
  assert.equal((await call("/api/edits/posts", { store })).j.coming, 0, "a person's own upload isn't 'on the way from the Mac mini'");
  assert.equal((await call("/api/edits/posts/upload/commit", { method: "POST", store, body: { name: first.j.name } })).s, 409, "pieces still missing");
  const again = await upload(store, bytes);
  assert.deepEqual([again.name, again.begin.resumed, again.begin.have, again.j.state], [first.j.name, true, [0], "ready"], "the same file by the same person carries on");
  const rep = await call("/api/edits/posts/upload/begin", { method: "POST", store, body: { size: bytes.length, sha256: sha(bytes), kind: "movie" } });
  assert.deepEqual([rep.s, rep.j.error, rep.j.code], [409, "That video is already in the Library.", "exists"]);
  const bad = async (body, re) => { const r = await call("/api/edits/posts/upload/begin", { method: "POST", store, body: { size: 10, sha256: "b".repeat(64), kind: "movie", ...body } }); assert.equal(r.s, 400); assert.match(r.j.error, re); };
  /* 11 Dec 2026 (upload category; intended change): the sentence names the four categories, her photos & videos included */
  await bad({ kind: "nope" }, /Choose a category: Movie edits, Anime Edits, Female power \(English\) or Female power \(English\) · her photos & videos\./);
  await bad({ kind: "lines" }, /Choose a category: /); /* 19 Dec 2026: Female power (Brazil) is gone: no upload takes it */
  await bad({ size: P.MAX_BYTES + 1 }, /too big: up to 200 MB/);
  await bad({ type: "image/png" }, /A video file: MP4 or MOV\./);
  await bad({ sha256: "zz" }, /sha256/);
  /* a damaged piece is refused; a piece for the Mac's own upload can't come in through the login */
  const b2 = await call("/api/edits/posts/upload/begin", { method: "POST", store, body: { size: 10, sha256: "c".repeat(64), kind: "stock", song: "not-a-song" } });
  const wrong = await call("/api/edits/posts/upload/chunk?name=" + b2.j.name + "&i=0", { method: "POST", store, raw: new Uint8Array(10), headers: { "x-chunk-sha256": "d".repeat(64) } });
  assert.deepEqual([wrong.s, wrong.j.code], [400, "hash"]);
  assert.equal((await rec(store, b2.j.name)).song, "", "a song HQ doesn't know is dropped");
  await store.setJSON("post/mac-edit.json", { name: "mac-edit", state: "uploading", size: 10, chunks: 1, sha256: "e".repeat(64), got: {} });
  const notMine = await call("/api/edits/posts/upload/chunk?name=mac-edit&i=0", { method: "POST", store, raw: new Uint8Array(10), headers: { "x-chunk-sha256": sha(new Uint8Array(10)) } });
  assert.equal(notMine.s, 404);
  /* one left unfinished for more than 6 hours goes at the next begin */
  const later = NOW + P.OWN_STALE_MS + MIN;
  const b3 = await call("/api/edits/posts/upload/begin", { method: "POST", store, now: later, body: { size: 20, sha256: "f".repeat(64), kind: "movie" } });
  assert.equal(b3.s, 200);
  assert.equal(await rec(store, b2.j.name), null);
  /* no login, the worker key, the sample */
  assert.equal((await call("/api/edits/posts/upload/begin", { method: "POST", store, cookie: false, headers: { origin: ORIGIN }, body: {} })).s, 401);
  assert.equal((await call("/api/edits/posts/upload/begin", { method: "POST", store, cookie: false, headers: { authorization: "Bearer " + WORKER, origin: ORIGIN }, body: {} })).s, 401);
  const before = (await store.list({ prefix: "post/" })).blobs.length;
  const sm = await call("/api/edits/posts/upload/begin?sample=1", { method: "POST", store, body: { size: 10, sha256: "a".repeat(64), kind: "movie" } });
  assert.deepEqual([sm.j.ok, sm.j.sample], [false, true]);
  assert.equal((await store.list({ prefix: "post/" })).blobs.length, before);
});

/* ---------- 3. Going out's lights, and Laura's post_complete ---------- */
async function goingOut(store, name = "edit-a") {
  const r = await F.autopost(store, { name, accounts: [TT, IG] }, NOW, {}, rand);
  for (const it of r.items) await F.captionAnswer(store, { item: it.id, caption: "A made-up caption" }, NOW);
  return r.items;
}
const lightsOf = async (store, name, now = NOW) => { const l = await call("/api/edits/posts", { store, now }); const t = l.j.taken.find((x) => x.id === name); return t ? { ...Object.fromEntries(t.lights.map((x) => [x.platform, x.state])), t } : null; };
const farmPosted = (store, it, at, url) => F.sync(store, { schedule: [{ id: it.id, account: it.account, kind: "post", at, status: "posted", postUrl: url }], posts: [{ item: it.id, account: it.account, edit: it.edit, postedAt: at, url, verified: "pending" }] }, at);

test("Going out: three lights per video (posted, waiting, problem) and the issue Laura reported for it; nothing leaves before she completes it", async () => {
  const store = await farmStore();
  const [tt, ig] = await goingOut(store);
  let l = await lightsOf(store, "edit-a");
  assert.deepEqual([l.tiktok, l.instagram, l.youtube, l.t.green, l.t.byHand], ["waiting", "waiting", "waiting", false, false]);
  assert.deepEqual([l.t.lights[0].text, l.t.lights[0].ahead, l.t.lights[0].handle, l.t.lights[2].text], ["Scheduled", true, "made_up_edits", "Laura posts it after TikTok and Instagram"]); /* 8 Dec 2026: YouTube follows the farm */
  /* TikTok posted by the phone; Instagram failed */
  await farmPosted(store, tt, NOW + H, "https://www.tiktok.com/@made_up_edits/video/1");
  await F.sync(store, { schedule: [{ id: ig.id, account: IG, kind: "post", at: NOW + 2 * H, status: "failed", note: "A pop-up the phone couldn't close." }] }, NOW + 2 * H);
  l = await lightsOf(store, "edit-a", NOW + 2 * H);
  assert.deepEqual([l.tiktok, l.instagram, l.youtube], ["posted", "problem", "waiting"]);
  assert.equal(l.t.lights[0].url, "https://www.tiktok.com/@made_up_edits/video/1");
  assert.match(l.t.lights[1].text, /The phone couldn't post it: A pop-up the phone couldn't close\./);
  /* the phone can still fetch the video for a Retry (it was served only while an item was scheduled or running) */
  assert.ok(await F.filePart(store, "edit-a", 0), "kept and served while it is in Going out");
  /* Laura reports a problem with this very edit: a red line, and the light of that app turns red */
  const iss = await U.reportIssue(store, NOW + 2 * H, { bot: "Laura", page: PAGE.id, type: "other", note: "The Short was rejected", edit: "edit-a" });
  l = await lightsOf(store, "edit-a", NOW + 2 * H);
  assert.deepEqual([l.youtube, l.t.issues.map((i) => [i.by, i.note])], ["problem", [["Laura", "The Short was rejected"]]]);
  await assert.rejects(U.postComplete(store, NOW + 2 * H, { bot: "Laura", edit: "edit-a" }), /Not complete yet: Instagram \(problem: The phone couldn't post it[^)]*\), YouTube \(problem: [^)]*\)\. Every light has to be green first\. If something went wrong, use report_issue with this edit/);
  /* Instagram retried and posted; Laura uploads the Short; the issue is still open */
  await F.retry(store, { item: ig.id }, NOW + 3 * H, rand);
  await farmPosted(store, ig, NOW + 4 * H, "https://www.instagram.com/reel/MADEUP1/");
  await U.uploadDone(store, NOW + 5 * H, { bot: "Laura", edit: "edit-a", url: "https://www.youtube.com/shorts/madeup00001", fetchFn: async () => ({ status: 200 }) });
  /* (her good upload cleared the amber issue by itself, as before; a new one on this edit keeps it open) */
  assert.ok(iss.issue);
  const iss2 = await U.reportIssue(store, NOW + 5 * H, { bot: "Laura", page: PAGE.id, type: "other", note: "The Short shows the wrong cover", edit: "edit-a" });
  await assert.rejects(U.postComplete(store, NOW + 5 * H, { bot: "Laura", edit: "edit-a" }), /There is an open issue on this edit \(Other: The Short shows the wrong cover\)/);
  await U.fixIssue(store, NOW + 5 * H, { id: iss2.issue, by: "Luke" });
  l = await lightsOf(store, "edit-a", NOW + 5 * H);
  assert.deepEqual([l.tiktok, l.instagram, l.youtube, l.t.green], ["posted", "posted", "posted", true]);
  /* all three up, not completed: it stays in Going out with its video, whatever the tidy-up is asked */
  const drv = { calls: [], async path() { return "used-folder"; }, async move(f) { this.calls.push(f); }, async list() { return []; } };
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + 6 * H), { finished: [], failed: [] });
  assert.ok(await P.part(store, "edit-a", 0), "Laura can still download it");
  assert.ok(await F.filePart(store, "edit-a", 0));
  /* only Laura (or Nova) completes; the page check; a secret */
  await assert.rejects(U.postComplete(store, NOW + 6 * H, { bot: "Kevin", edit: "edit-a" }), /Laura/);
  await assert.rejects(U.postComplete(store, NOW + 6 * H, { bot: "Laura", edit: "edit-a", page: "pgsomewhere" }), /went out for An old name, not pgsomewhere/);
  await assert.rejects(U.postComplete(store, NOW + 6 * H, { bot: "Laura", edit: "edit-nope" }), /isn't in Going out/);
  await assert.rejects(U.postComplete(store, NOW + 6 * H, { bot: "Laura", edit: "edit-a", note: "my password is hunter2" }), /password/);
  const done = await U.postComplete(store, NOW + 6 * H, { bot: "Laura", edit: "edit-a", note: "all three checked" });
  assert.deepEqual([done.saved, done.checked_by], [true, "Laura"]);
  assert.match(done.status, /Complete: checked by Laura\. It left Going out and shows in Posted/);
  assert.deepEqual((await rec(store, "edit-a")).checked, { by: "Laura", at: NOW + 6 * H, note: "all three checked" });
  assert.equal(await lightsOf(store, "edit-a", NOW + 6 * H), null, "out of Going out at once");
  const tr = await B.trackingView(store, NOW + 6 * H);
  const item = tr.pages.find((p) => p.id === PAGE.id).items.find((x) => x.edit === "edit-a");
  assert.deepEqual([item.postState, item.state, item.held], ["finishing", "posted", false], "in Posted");
  assert.equal((await U.postComplete(store, NOW + 6 * H + 1, { bot: "Laura", edit: "edit-a" })).already, true);
  /* now the tidy-up may take the video; the records stay as history */
  assert.deepEqual(await P.finishDue(store, drv, "ROOTFOLDER0001", NOW + 6 * H + 2), { finished: ["edit-a"], failed: [] });
  assert.equal(await P.part(store, "edit-a", 0), null);
  const used = await store.get("postused/edit-a.json", { type: "json" });
  assert.deepEqual([used.state, used.checked.by], ["used", "Laura"]);
});

test("post_complete on the connector: Laura's tool, said in her instructions; upload_queue lists what is in Going out with its lights", async () => {
  const names = (bot) => toolsFor(bot, DEFAULT_ROSTER).map((t) => t.name);
  assert.ok(names("Laura").includes("post_complete"));
  assert.ok(!names("Kevin").includes("post_complete") && !names("Steve").includes("post_complete"));
  assert.match(instructionsFor("Laura", DEFAULT_ROSTER), /you are the one who completes every edit in Going out[\s\S]*post_complete[\s\S]*report_issue/);
  const store = await farmStore();
  const [tt, ig] = await goingOut(store);
  const ctx = { edits: () => store, linkSecret: "made-up-link-secret" };
  let q = await U.uploadQueue(store, NOW, { bot: "Laura", secret: "made-up-link-secret" });
  assert.deepEqual(q.going_out.map((x) => [x.edit, x.lights.tiktok, x.next]), [["edit-a", "waiting: Scheduled", "Wait: not everything is up yet."]]);
  await farmPosted(store, tt, NOW + H, "https://www.tiktok.com/@made_up_edits/video/1");
  await farmPosted(store, ig, NOW + 2 * H, "https://www.instagram.com/reel/MADEUP1/");
  await U.uploadDone(store, NOW + 3 * H, { bot: "Laura", edit: "edit-a", url: "https://www.youtube.com/shorts/madeup00001", fetchFn: async () => ({ status: 200 }) });
  q = await U.uploadQueue(store, NOW + 3 * H, { bot: "Laura", secret: "made-up-link-secret" });
  assert.deepEqual([q.going_out[0].lights, q.going_out[0].next], [{ tiktok: "posted", instagram: "posted", youtube: "posted" }, "All green: call post_complete with this edit."]);
  const desk = memoryDesk();
  const tool = TOOLS.find((t) => t.name === "post_complete");
  const r = await callTool(tool, { bot: "Laura", edit: "edit-a" }, { store: desk, now: NOW + 3 * H, role: "bot", hq: async () => null, ...ctx });
  assert.equal(r.saved, true);
  assert.equal((await U.uploadQueue(store, NOW + 3 * H, { bot: "Laura", secret: "made-up-link-secret" })).going_out.length, 0);
  const off = await callTool(tool, { bot: "Laura", edit: "edit-a" }, { store: desk, now: NOW, role: "bot", hq: async () => null }).catch((e) => e);
  assert.match(String((off && (off.message || off.error)) || JSON.stringify(off)), /aren't connected/);
});

test("an account with no YouTube: Laura completes it once TikTok and Instagram are up; a video taken by hand shows as by hand", async () => {
  const store = await farmStore();
  const r = await F.autopost(store, { name: "edit-a", accounts: [TT2] }, NOW, {}, rand);
  await F.captionAnswer(store, { item: r.items[0].id, caption: "A made-up caption" }, NOW);
  let l = await lightsOf(store, "edit-a");
  /* 8 Dec 2026 (three accounts per niche): the missing YouTube channel is amber, and it never stops post_complete */
  assert.deepEqual([l.tiktok, l.instagram, l.youtube, l.t.lights[2].text], ["waiting", "none", "missing", "No YouTube channel yet: add it in Accounts"]);
  await assert.rejects(U.postComplete(store, NOW, { bot: "Laura", edit: "edit-a" }), /Not complete yet: TikTok \(Scheduled\)/);
  await farmPosted(store, r.items[0], NOW + H, "https://www.tiktok.com/@made_up_second/video/2");
  assert.equal((await U.postComplete(store, NOW + 2 * H, { bot: "Laura", edit: "edit-a" })).saved, true);
  const by = await call("/api/edits/posts/take", { method: "POST", store, body: { name: "edit-b", page: PAGE3.id } });
  assert.equal(by.s, 200);
  l = await lightsOf(store, "edit-b");
  assert.deepEqual([l.t.byHand, l.instagram, l.t.lights[1].text], [true, "waiting", "Waiting"]);
});

/* ---------- 4. history ---------- */
test("history is kept: a post is never trimmed from HQ's record; activity that leaves the live file is kept by month; Activity across accounts", async () => {
  const store = await farmStore();
  const [tt] = await goingOut(store);
  await farmPosted(store, tt, NOW + H, "https://www.tiktok.com/@made_up_edits/video/1");
  /* a year of syncs later the post is still there, with its caption, link and when it went */
  const far = NOW + 400 * 86400000;
  await F.sync(store, { accounts: [{ id: TT, phone: PH, status: "posting", warmDay: 7, postDay: 300 }], posts: [{ item: tt.id, account: TT, edit: "edit-a", postedAt: NOW + H, verified: "verified", stats: { views: 1200, likes: 40, comments: 2, shares: 1, saves: 3, readAt: far } }] }, far);
  const kept = (await posts(store)).find((x) => x.id === tt.id);
  assert.deepEqual([kept.status, kept.caption, kept.postUrl, kept.postedAt, kept.stats.views], ["verified", "A made-up caption", "https://www.tiktok.com/@made_up_edits/video/1", NOW + H, 1200]);
  const ov = await F.overview(store, far);
  assert.ok(ov.schedule.some((x) => x.id === tt.id && x.kind === "post" && x.status === "verified"), "and on the schedule the page draws its history from");
  /* activity: 60 days in the live file, then by month, never dropped */
  const act = (id, at) => ({ id, account: TT, at, kind: "warming", status: "completed", durationSec: 400, summary: { videos: 20, likes: 1, saves: 0, follows: 0, searches: ["movie edits"] }, text: "A made-up session.", shots: [] });
  await F.sync(store, { activity: [act("actold0001", NOW), act("actold0002", NOW + MIN)] }, NOW + 2 * MIN);
  const later = NOW + F.KEEP_MS + H;
  await F.sync(store, { activity: [act("actnew0001", later - MIN)] }, later);
  const live = (await store.get(F.actKey(TT), { type: "json" })).items.map((x) => x.id);
  assert.deepEqual(live, ["actnew0001"]);
  const hist = (await store.get(F.histKey(TT, new Date(NOW).toISOString().slice(0, 7)), { type: "json" })).items.map((x) => x.id);
  assert.deepEqual(hist.sort(), ["actold0001", "actold0002"]);
  await F.sync(store, { activity: [act("actnew0002", later)] }, later + MIN);
  assert.equal((await store.get(F.histKey(TT, new Date(NOW).toISOString().slice(0, 7)), { type: "json" })).items.length, 2, "kept once");
  /* the Activity view across every account: the newest rows of each, with their screenshots' addresses */
  await F.sync(store, { activity: [{ id: "actig00001", account: IG, at: later, kind: "health", status: "completed", text: "No restrictions.", shots: ["shotmade01"] }] }, later + 2 * MIN);
  const all = (await F.overview(store, later + 3 * MIN)).activity;
  assert.deepEqual(all.map((x) => [x.id, x.account]), [["actnew0002", TT], ["actig00001", IG], ["actnew0001", TT]]);
  assert.deepEqual(all[1].shots, [{ id: "shotmade01", url: "/api/edits/farm/shot/shotmade01" }]);
});

/* ---------- 5. the sample is one story ---------- */
test("?sample=1: the made-up farm runs the made-up records' own accounts, so the sample's Library can Schedule; it shows a session running and a countdown's worth of schedule", async () => {
  const f = F.sample(NOW), pages = Sample.samplePages().filter((p) => !p.retired);
  for (const a of f.accounts) {
    const pg = pages.find((p) => p.id === a.page);
    assert.ok(pg, a.id + " is on a sample record");
    assert.equal(pg[a.platform], a.handle, a.id + " is that record's own " + a.platform + " account");
  }
  assert.ok(f.accounts.every((a) => !/badscandal|good_scandal/.test(a.id)), "no real handle in the sample");
  assert.doesNotMatch(JSON.stringify(f), /good_scandal|badscandalfans|sample_second/);
  const movie = pages.filter((p) => B.stylesOf(p).includes("movie")).map((p) => p.id);
  assert.ok(f.accounts.some((a) => movie.includes(a.page) && a.enabled && !a.paused && a.status === "posting"), "an account that can be scheduled to posts the sample's Movie edits");
  const run = f.schedule.find((r) => r.status === "in_progress");
  assert.equal(f.phones[0].busy.item, run.id, "the phone is busy with the running session");
  assert.ok(f.schedule.some((r) => r.kind === "warm" && r.status === "scheduled" && r.at > NOW) && f.schedule.some((r) => r.kind === "warm" && r.status === "failed"));
  assert.ok(Array.isArray(f.activity) && f.activity.length > 3);
  assert.ok(Sample.samplePosts(NOW).taken.every((t) => t.byHand === true));
  const acc = F.sampleAccount(NOW, "instagram:example_page");
  assert.equal(acc.account.id, "instagram:example_page");
});

const nowReview = async (store, ids, rows, edit="edit-a") => {
  const media=await store.get("post/"+edit+".json",{type:"json"});
  const pages=await store.get("banks/pages.json",{type:"json"});
  const overview = await F.overview(store, NOW);
  return ids.map((id) => {
    const a = overview.accounts.find((x) => x.id === id);
    const r = rows?.find((x) => x.account === id);
    return {account:id, handle:a.handle, page:a.page, phone:a.phone || "", status:a.status,
      item:r?.id || "", at:r?.at || 0, edit, stage:r?.status || "",
      version:overview.schedule.find(x=>r?.id === x.id)?.reviewVersion || "",
      youtube:a.platform==="tiktok" ? pages.find(p=>p.id===a.page)?.youtube || "" : "",
      shortMode:a.platform==="tiktok" && pages.find(p=>p.id===a.page)?.youtube ? "linked" : "",
      personal:!!media.hers, file:media.sha256, ready:media.readyAt || 0, taken:media.taken?.at || 0};
  });
};

test("a stale or absent immediate-post review cannot take a video, queue it or warm accounts", async () => {
  const store = await farmStore(), accounts=[TT, IG], nowTargets=await nowReview(store, accounts);
  const post=body=>call("/api/edits/farm/autopost",{method:"POST",store,body:{name:"edit-a",accounts,now:true,reviewAt:NOW,...body}});
  const before=await F.readSettings(store);
  for(const bad of [{},{nowTargets,reviewAt:NOW-121000},{nowTargets,reviewAt:NOW+60000},{nowTargets:[]},{nowTargets:nowTargets.slice(1)},{nowTargets:nowTargets.slice().reverse()},
      ...["status","account","phone","page","handle","item","edit","stage","at","file","version","ready","taken","personal","youtube","shortMode"].map(key=>({nowTargets:[{...nowTargets[0],[key]:"stale"},nowTargets[1]]}))]){
    const response=await post(bad);
    assert.equal(response.s,409,JSON.stringify(response.j));
  }
  assert.equal((await posts(store)).length,0);
  assert.equal((await store.get("post/edit-a.json",{type:"json"})).state,"ready");
  assert.deepEqual(await F.readSettings(store),before);
  const result=await post({nowTargets});
  assert.equal(result.s,200,JSON.stringify(result.j));
  assert.deepEqual(result.j.items.map(r=>[r.account,r.at-NOW]),[[TT,2*MIN],[IG,10*MIN]]);
  assert.equal((await post({nowTargets})).s,409);
  assert.equal((await posts(store)).length,2);
});

test("immediate review on a waiting video must match all its bookings, including the time", async()=>{
  const store=await farmStore();
  const {items}=await F.autopost(store,{name:"edit-a",accounts:[TT,IG]},NOW,{},rand);
  const targets=await nowReview(store,[TT,IG],items);
  const ask=extra=>call("/api/edits/farm/postnow",{method:"POST",store,body:{item:items[0].id,reviewAt:NOW,...extra}});
  const saved=await posts(store);
  assert.equal((await ask({})).s,409);
  assert.equal((await ask({nowTargets:[targets[0]]})).s,409);
  assert.equal((await ask({nowTargets:[targets[0],{...targets[1],at:NOW}]})).s,409);
  assert.deepEqual(await posts(store),saved);
  assert.equal((await ask({nowTargets:targets})).s,200);
  assert.equal((await ask({nowTargets:targets})).s,409);
});

test("reviewing Instagram alone cannot move a previously queued TikTok into Now", async()=>{
  const store=await farmStore();
  const {items}=await F.autopost(store,{name:"edit-a",accounts:[TT]},NOW,{},rand);
  const before=await posts(store);
  await assert.rejects(F.autopost(store,{name:"edit-a",accounts:[IG],now:true,nowTargets:await nowReview(store,[IG])},NOW,{},rand),/changed/);
  assert.deepEqual(await posts(store),before);
  assert.equal((await posts(store))[0].id,items[0].id);
  const result=await F.autopost(store,{name:"edit-b",accounts:[IG],now:true,nowTargets:await nowReview(store,[IG],null,"edit-b")},NOW,{},rand);
  assert.deepEqual(result.items.map(x=>[x.account,x.at-NOW]),[[IG,2*MIN]]);
});

test("a waiting row under review cannot be posted again through Post now", async()=>{
  const store=await farmStore();
  const {items}=await F.autopost(store,{name:"edit-a",accounts:[TT]},NOW,{},rand);
  const prior={...items[0],status:"being_fixed",verified:"unknown"};
  await store.setJSON(F.POSTS,{items:[prior]});
  await assert.rejects(F.postNow(store,{item:prior.id},NOW),/earlier attempt/);
  assert.deepEqual(await posts(store),[prior]);
});

test("Post now checks the daily cap on the actual day of each app before taking a file",async()=>{
  for(const [clock,full] of [["2026-12-08T15:00:00Z",TT],["2026-12-08T23:55:00Z",IG]]){
    const store=await farmStore(), now=Date.parse(clock), day=full===TT?"2026-12-08":"2026-12-09";
    const rows=[1,2,3].map(i=>({id:"sold000000"+i,edit:"another"+i,account:full,platform:full.split(":")[0],
      day,at:Date.parse(day+"T12:00:00Z")+i*H,status:"scheduled",page:PAGE.id,caption:"Scheduled"}));
    await store.setJSON(F.POSTS,{items:rows});
    const oldSettings=await F.readSettings(store);
    await assert.rejects(F.autopost(store,{name:"edit-a",accounts:[TT,IG],now:true},now,{},rand),/already has 3 posts/);
    assert.deepEqual(await posts(store),rows);
    assert.equal((await store.get("post/edit-a.json",{type:"json"})).state,"ready");
    assert.deepEqual(await F.readSettings(store),oldSettings);
  }
});

async function confirmedPair() {
  const store = await farmStore(), accounts = [TT,IG];
  const result = await F.autopost(store,{name:"edit-a",accounts},NOW,{},rand);
  const items = result.items.map(p=>({...p,caption:"A clear horizon",status:"scheduled"}));
  await store.setJSON(F.POSTS,{items});
  const body = {item:items[0].id,nowTargets:await nowReview(store,accounts,items)};
  return {store,items,body};
}

test("a lost command save leaves both posts on hold and cancellation removes reviewed moves",async()=>{
  for (const committed of [false,true]) {
    const {store,items,body}=await confirmedPair();
    const save=store.setJSON.bind(store);
    let interrupted=false;
    store.setJSON=async (key,value,opts)=>{
      if (!interrupted && key===F.COMMANDS) {
        interrupted=true;
        if(committed)await save(key,value,opts);
        throw Error("interrupted");
      }
      return save(key,value,opts);
    };
    await assert.rejects(F.postNow(store,body,NOW,"owner"),/partly saved/);
    assert.ok(interrupted);
    await assert.rejects(F.postNow(store,body,NOW+1,"owner"),/changed/);
    assert.ok((await posts(store)).every(p=>p.nowPending));
    for (const answer of [await F.sync(store,{},NOW+1),await F.sync(store,{},NOW+2)]) {
      assert.deepEqual(answer.posts,[]);
      assert.deepEqual(answer.commands,[]);
    }
    const overview=await F.overview(store,NOW+3);
    assert.ok(items.every(p=>overview.schedule.some(x=>x.id===p.id&&/interrupted/.test(x.note))));
    for (const p of items) await F.cancel(store,{item:p.id},NOW+4,"owner");
    const out=await F.sync(store,{},NOW+5);
    assert.equal(out.commands.filter(x=>x.type==="cancel").length,2);
    assert.deepEqual(out.posts,[]);
    assert.ok((await store.get(F.COMMANDS,{type:"json"})).items.every(c=>!c.reviewed));
  }
});

test("only matching confirmed moves accompany the booking and a late schedule cannot reopen a receipt",async()=>{
  const {store,body}=await confirmedPair();
  const result=await F.postNow(store,body,NOW,"owner");
  const a=await F.sync(store,{},NOW+1),b=await F.sync(store,{},NOW+2);
  assert.equal(a.posts.length,2);
  assert.equal(a.commands.length,2);
  assert.deepEqual(a.commands,b.commands);
  assert.ok(a.commands.every(c=>a.posts.some(p=>p.item===c.item&&p.at===c.at)));
  assert.equal(JSON.stringify(a).includes("nowBinding"),false);
  const r=result.items[0];
  const done=await F.sync(store,{acks:a.commands.map(c=>c.id),posts:[{item:r.item,postedAt:r.at,verified:"verified"}]},r.at+MIN);
  assert.ok(done.posts.every(p=>p.item!==r.item));
  const later=await F.sync(store,{schedule:[{id:r.item,kind:"post",account:TT,status:"scheduled",at:r.at}]},r.at+MIN+1000);
  assert.deepEqual(later.commands,[]);
  assert.ok(later.posts.every(p=>p.item!==r.item));
  assert.equal((await posts(store)).find(p=>p.id===r.item).status,"verified");
});

test("a changed file, caption, channel, or account is held and cannot send an independent move",async()=>{
  for(const field of ["file","caption","channel","account"]) {
    const {store,items,body}=await confirmedPair();
    await F.postNow(store,body,NOW,"owner");
    if(field==="file")await store.setJSON("post/edit-a.json",{...await rec(store,"edit-a"),sha256:"c".repeat(64)});
    if(field==="caption")await store.setJSON(F.POSTS,{items:(await posts(store)).map(p=>({...p,caption:"Replaced"}))});
    if(field==="channel")await store.setJSON("banks/pages.json",[{...PAGE,youtube:"another_example"},PAGE2,PAGE3,PAGE4]);
    if(field==="account"){
      const settings=await F.readSettings(store);
      settings.accounts.find(x=>x.id===TT).handle="another_example";
      await store.setJSON(F.SETTINGS,settings);
    }
    const answer=await F.sync(store,{},NOW+1000);
    assert.ok(!answer.posts.some(p=>p.item===items[0].id),field);
    assert.ok(!answer.commands.some(p=>p.item===items[0].id),field);
    const current=(await F.overview(store,NOW+2000)).schedule.find(p=>p.id===items[0].id);
    assert.match(current.note,/held/);
  }
});

test("a reservation without a booking returns to the Library only while its exact ownership is intact",async()=>{
  for(const race of ["no booking","lost reply","different owner","different file"]){
    const store=await farmStore(), accounts=[TT], nowTargets=await nowReview(store,accounts);
    const save=store.setJSON.bind(store);
    let fired=false;
    store.setJSON=async(k,v,o)=>{
      if(!fired&&k==="post/edit-a.json"&&v.state==="taken"){
        fired=true;
        const out=await save(k,v,o);
        if(race==="lost reply")throw Error("reply lost");
        if(race==="different owner")await save(k,{...v,taken:{...v.taken,reservation:"rival"}});
        if(race==="different file")await save(k,{...v,sha256:"d".repeat(64)});
        return out;
      }
      if(k===F.POSTS)throw Error("booking not written");
      return save(k,v,o);
    };
    await assert.rejects(F.autopost(store,{name:"edit-a",accounts,now:true,nowTargets},NOW,{},rand));
    assert.ok(fired);
    assert.deepEqual(await posts(store),[]);
    assert.equal((await rec(store,"edit-a")).state,race.startsWith("different")?"taken":"ready",race);
  }
});

test("the first requested caption unlocks a reviewed row and earlier edits cannot change it",async()=>{
  const store=await farmStore(), accounts=[TT,IG];
  const {items}=await F.autopost(store,{name:"edit-a",accounts},NOW,{},rand);
  const nowTargets=await nowReview(store,accounts,items);
  await F.postNow(store,{item:items[0].id,nowTargets},NOW,"owner");
  const item=items[1].id;
  await assert.rejects(F.move(store,{item,day:"2026-12-20"},NOW+1,rand),/confirmed/);
  await F.captionAnswer(store,{item,caption:"For this moment"},NOW+2);
  await assert.rejects(F.editCaption(store,{item,caption:"new text"},NOW-1,"owner"),/fixed/);
  const answer=await F.sync(store,{},NOW+3);
  assert.deepEqual(answer.posts.map(x=>[x.item,x.caption]),[[item,"For this moment"]]);
  assert.deepEqual(answer.commands.map(x=>x.item),[item]);
});
