/* HQ › Accounts, Pamba round 2 (8 Dec 2026, netlify/lib/farm.mjs; contract farm-link/FARM-HQ-CONTRACT.md
   "§ Pamba round 2"). Luke: "ok build all that now just no the ai avatar or comments we don't need that go".
   What it pins:
   - Edit profile: the rules (name 7 days, username 30 days from the last APPLIED change; a link from 7 days on the farm
     and, on TikTok, 1,000 followers; bio 160 / 150), enforced on the server; ONE profile command per save (an earlier
     one not picked up yet is replaced); the phone's results land in the history and move the clocks; a username
     change keeps the account id; the switches are settings for the phone; signed out / banned refuse;
   - the profile picture: JPEG / PNG only, served to the worker key and the login;
   - stories: begin / pieces / create, a video over 60 s refused, handed to the farm as kind "story" with its file,
     the file only while it waits, cancel and move;
   - the follow list: pasted handles, at most 50 waiting, a follow_list command, done / failed from the phone;
   - archive / delete: only a posted video, one command, done from the phone;
   - post options: cover frame, first comment (in the farm's answer), a day picked by the person;
   - account states: banned / signed out pause posting by themselves, a Needs you line; track only;
   - extra scrolling around posts; the daily summary and its one push a day.
   Every name and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as F from "../netlify/lib/farm.mjs";
import * as PU from "../netlify/lib/push.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z");
const H = 3600000, MIN = 60000, D = 86400000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac", ...o })[k];
const LOGINS = memoryDesk();
const TT = "tiktok:good_scandal", IG = "instagram:badscandalfans";
const PHONE = "00008101-0000000000000AAA";
const PAGE = { id: "pgmovieedit1", name: "Movie edits", family: "movie", styles: ["movie"], tiktok: "good_scandal", instagram: "badscandalfans", youtube: "", runBy: "" };
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 3)]);

async function call(path, { method = "GET", body, raw, cookie = true, headers = {}, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: raw != null ? raw : body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf(), prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  const ct = res.headers.get("content-type") || "";
  const buf = new Uint8Array(await res.arrayBuffer());
  let j = null; if (/json/.test(ct)) { try { j = JSON.parse(Buffer.from(buf).toString()); } catch {} }
  return { s: res.status, j, buf, ct };
}
async function farmStore() {
  const store = memoryDesk();
  await store.setJSON("banks/pages.json", [PAGE]);
  for (const n of ["edit-a", "edit-b"]) {
    await store.setJSON("post/" + n + ".json", { name: n, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "touchme", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - H, presetId: null });
    await store.set("postpart/" + n + "/0", new Uint8Array(10).fill(7));
  }
  await F.saveSettings(store, { account: TT, phone: PHONE }, NOW);
  await F.saveSettings(store, { account: IG, phone: PHONE }, NOW);
  return store;
}
const accs = (o = {}) => [{ id: TT, phone: PHONE, status: "posting", warmDay: 7, postDay: 0, ...(o[TT] || {}) }, { id: IG, phone: PHONE, status: "posting", warmDay: 7, postDay: 0, ...(o[IG] || {}) }];
const sync = (store, extra = {}, now = NOW, o = {}) => F.sync(store, { phones: [{ udid: PHONE, model: "iPhone 12", online: true }], accounts: accs(o), ...extra }, now);
const cmds = async (store) => (await store.get(F.COMMANDS, { type: "json" })).items;

test("profile rules: name 7 days and username 30 days from the last applied change; a link after 7 days and 1,000 TikTok followers", async () => {
  const store = await farmStore();
  await sync(store, {}, NOW, { [TT]: { status: "warming", warmDay: 2 } });
  let p = (await F.account(store, TT, NOW)).profile;
  assert.equal(p.rules.name.open, true);
  assert.equal(p.rules.link.open, false);
  assert.match(p.rules.link.why, /7 days/);
  assert.equal(p.limits.bio, 160);
  assert.equal((await F.account(store, IG, NOW)).profile.limits.bio, 150);
  /* 8 days later, followers not read yet: still locked, with the reason */
  await sync(store, {}, NOW + 8 * D);
  p = (await F.account(store, TT, NOW + 8 * D)).profile;
  assert.match(p.rules.link.why, /hasn't read the followers/);
  await sync(store, {}, NOW + 8 * D, { [TT]: { followers: 640 } });
  assert.match((await F.account(store, TT, NOW + 8 * D)).profile.rules.link.why, /has 640/);
  /* a health check reads 1,200 followers: the link opens; Instagram needs no followers */
  await sync(store, { activity: [{ id: "acthealth0", account: TT, at: NOW + 8 * D - MIN, kind: "health", status: "completed", text: "ok", followers: 5, shots: [] }] }, NOW + 8 * D);
  assert.match((await F.account(store, TT, NOW + 8 * D)).profile.rules.link.why, /has 640/, "an older reading doesn't win");
  await sync(store, { activity: [{ id: "acthealth1", account: TT, at: NOW + 8 * D + MIN, kind: "health", status: "completed", text: "ok", followers: 1200, shots: [] }] }, NOW + 8 * D + 2 * MIN);
  assert.equal((await F.account(store, TT, NOW + 8 * D)).profile.rules.link.open, true);
  assert.equal((await F.account(store, IG, NOW + 8 * D)).profile.rules.link.open, true);
  /* server-side: a locked link is refused */
  const fresh = await farmStore();
  await sync(fresh, {}, NOW, { [IG]: { status: "warming", warmDay: 1 } });
  await assert.rejects(F.saveProfile(fresh, { account: IG, fields: { link: "badscandal.com" } }, NOW, "Luke"), /7 days/);
  const ok = await F.saveProfile(store, { account: TT, fields: { link: "badscandal.com/touchme" } }, NOW + 8 * D, "Luke");
  assert.deepEqual(ok.fields, ["link"]);
  assert.equal((await cmds(store)).find((x) => x.type === "profile").fields.link, "https://badscandal.com/touchme");
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { link: "not a link" } }, NOW + 8 * D, "Luke"), /web link/);
});

test("profile: ONE command per save, replaced while unpicked; validated; the phone's results move the clocks and keep the id", async () => {
  const store = await farmStore();
  await sync(store);
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { bio: "x".repeat(161) } }, NOW, "Luke"), /at most 160/);
  await assert.rejects(F.saveProfile(store, { account: IG, fields: { bio: "x".repeat(151) } }, NOW, "Luke"), /at most 150/);
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { username: "Bad Name!" } }, NOW, "Luke"), /letters, numbers/);
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { username: "badscandal" } }, NOW, "Luke"), /never run by the farm/);
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { username: "@Good_Scandal" } }, NOW, "Luke"), /Nothing changed/, "its own name is no change");
  await assert.rejects(F.saveProfile(store, { account: TT }, NOW, "Luke"), /Nothing changed/);
  await assert.rejects(F.saveProfile(store, { account: IG, switches: { blockAiComments: true } }, NOW, "Luke"), /TikTok setting/);
  const r1 = await F.saveProfile(store, { account: TT, fields: { name: "Good Scandal", bio: "Line one\nLine two" } }, NOW, "Luke");
  const r2 = await F.saveProfile(store, { account: TT, fields: { name: "Good Scandal 2", username: "good_scandal_x" }, switches: { blockAiComments: true, autoAppeal: true } }, NOW + MIN, "Luke");
  assert.equal(r2.replaced, 1);
  const c = (await cmds(store)).filter((x) => x.type === "profile");
  assert.equal(c.length, 1, "one command for the account");
  assert.deepEqual(c[0].fields, { name: "Good Scandal 2", username: "good_scandal_x" });
  assert.deepEqual(c[0].switches, { blockAiComments: true, autoAppeal: true });
  const out = await sync(store);
  assert.deepEqual(out.settings.accounts.find((a) => a.id === TT).switches, { blockAiComments: true, autoAppeal: true });
  assert.equal(out.commands.find((x) => x.type === "profile").id, r2.command);
  let acc = await F.account(store, TT, NOW + 2 * MIN);
  assert.equal(acc.profile.requests[1].fields.name.status, "replaced");
  assert.ok(acc.profile.rules.name.pending, "waiting for the phone");
  assert.ok(acc.activity.some((x) => x.source === "hq" && x.kind === "profile"), "the ask shows in Activity");
  /* the phone: name applied, username applied, with a screenshot */
  await sync(store, { acks: [r2.command], activity: [{ id: "actprof01", account: TT, at: NOW + 5 * MIN, kind: "profile", status: "completed", command: r2.command, text: "Done.",
    fields: { name: { status: "applied", before: "good_scandal", after: "Good Scandal 2" }, username: { status: "applied", before: "good_scandal", after: "good_scandal_x" }, bio: { status: "bogus" } }, shots: ["shotprof1"] }] }, NOW + 6 * MIN);
  acc = await F.account(store, TT, NOW + 6 * MIN);
  assert.equal(acc.account.id, TT, "the id stays");
  assert.equal(acc.account.handle, "good_scandal_x");
  assert.equal(acc.account.label, "@good_scandal_x (TikTok)");
  assert.equal(acc.profile.current.name, "Good Scandal 2");
  assert.equal(acc.profile.requests[0].fields.name.status, "applied");
  assert.deepEqual(acc.profile.requests[0].shots, ["shotprof1"]);
  assert.equal(acc.profile.rules.name.open, false);
  assert.match(acc.profile.rules.name.why, /once every 7 days: next on 2026-12-15/);
  assert.match(acc.profile.rules.username.why, /once every 30 days/);
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { name: "Again" } }, NOW + 6 * D, "Luke"), /once every 7 days/);
  assert.ok((await F.saveProfile(store, { account: TT, fields: { name: "Again" } }, NOW + 8 * D, "Luke")).ok, "open again after 7 days");
  /* a failed field says why */
  await sync(store, { activity: [{ id: "actprof02", account: TT, at: NOW + 8 * D + MIN, kind: "profile", status: "failed", command: (await cmds(store)).find((x) => x.type === "profile").id, fields: { name: { status: "failed", why: "TikTok refused the name." } }, shots: [] }] }, NOW + 8 * D + 2 * MIN);
  assert.equal((await F.account(store, TT, NOW + 8 * D + 3 * MIN)).profile.requests[0].fields.name.why, "TikTok refused the name.");
  /* signed out: no profile changes */
  await sync(store, {}, NOW + 9 * D, { [TT]: { status: "signed_out" } });
  await assert.rejects(F.saveProfile(store, { account: TT, fields: { bio: "hi" } }, NOW + 9 * D, "Luke"), /Signed out/);
});

test("profile picture: JPEG or PNG; one command carries its id, sha256 and size; worker and login can fetch it", async () => {
  const store = await farmStore();
  await assert.rejects(F.putPhoto(store, { account: TT, image_base64: Buffer.alloc(400, 1).toString("base64") }, NOW), /JPEG or PNG/);
  const up = await call("/api/edits/farm/profile/photo", { method: "POST", store, body: { account: TT, image_base64: "data:image/jpeg;base64," + JPEG.toString("base64") } });
  assert.equal(up.s, 200);
  const ph = up.j.photo;
  assert.equal(ph.sha256, sha(JPEG)); assert.equal(ph.size, JPEG.length); assert.equal(ph.type, "image/jpeg");
  await assert.rejects(F.saveProfile(store, { account: IG, fields: { photo: ph.id } }, NOW, "Luke"), /Upload the picture again/, "another account's picture");
  await F.saveProfile(store, { account: TT, fields: { photo: ph.id } }, NOW, "Luke");
  assert.deepEqual((await cmds(store)).find((x) => x.type === "profile").fields.photo, { id: ph.id, sha256: ph.sha256, size: ph.size });
  const w = await call("/api/edits/farm/profile-photo/" + ph.id, { cookie: false, headers: AUTH, store });
  assert.equal(w.s, 200); assert.equal(w.ct, "image/jpeg"); assert.equal(sha(Buffer.from(w.buf)), ph.sha256);
  assert.equal((await call("/api/edits/farm/profile-photo/" + ph.id, { store })).s, 401, "the login can't use the worker route");
  assert.equal((await call("/api/edits/farm/photo/" + ph.id, { store })).s, 200);
  assert.equal((await call("/api/edits/farm/photo/" + ph.id, { cookie: false, headers: AUTH, store })).s, 401);
  assert.equal((await call("/api/edits/farm/profile-photo/pnope12345678", { cookie: false, headers: AUTH, store })).s, 404);
});

test("stories: pieces, a whole-file check, handed to the farm as kind story with its file; cancel and move", async () => {
  const store = await farmStore();
  await sync(store);
  await assert.rejects(F.storyBegin(store, { account: TT, size: 5000, sha256: "b".repeat(64), type: "video/mp4", seconds: 75 }, NOW), /at most 60 seconds/);
  await assert.rejects(F.storyBegin(store, { account: TT, size: 5000, sha256: "b".repeat(64), type: "image/gif" }, NOW), /JPEG or PNG picture/);
  const bytes = Buffer.alloc(F.STORY_CHUNK + 500, 9); bytes[0] = 1;
  const begin = await call("/api/edits/farm/story/begin", { method: "POST", store, body: { account: TT, size: bytes.length, sha256: sha(bytes), type: "video/mp4", seconds: 14.2 } });
  assert.equal(begin.s, 200); assert.equal(begin.j.chunks, 2);
  const file = begin.j.file;
  const p0 = bytes.subarray(0, F.STORY_CHUNK), p1 = bytes.subarray(F.STORY_CHUNK);
  assert.equal((await call("/api/edits/farm/story/chunk?file=" + file + "&i=0", { method: "POST", store, raw: p0, headers: { "x-chunk-sha256": "0".repeat(64) } })).s, 400, "a broken piece");
  assert.equal((await call("/api/edits/farm/story/chunk?file=" + file + "&i=0", { method: "POST", store, raw: p0, headers: { "x-chunk-sha256": sha(p0) } })).s, 200);
  await assert.rejects(F.storyCreate(store, { account: TT, file, now: true }, NOW, "Luke"), /didn't arrive whole/);
  assert.equal((await call("/api/edits/farm/story/chunk?file=" + file + "&i=1", { method: "POST", store, raw: p1, headers: { "x-chunk-sha256": sha(p1) } })).s, 200);
  await assert.rejects(F.storyCreate(store, { account: IG, file, now: true }, NOW, "Luke"), /Upload the file again/);
  await assert.rejects(F.storyCreate(store, { account: TT, file, day: "2026-12-09", time: "23:55" }, NOW, "Luke"), /23:40/);
  const later = await F.storyCreate(store, { account: TT, file, day: "2026-12-09", time: "12:30" }, NOW, "Luke", rand);
  assert.equal(F.hmOf(later.item.at, "Europe/Dublin"), "12:30");
  const nowItem = (await call("/api/edits/farm/story", { method: "POST", store, body: { account: TT, file, now: true } })).j.item;
  assert.equal(nowItem.status, "scheduled");
  const ans = await sync(store);
  const st = ans.posts.filter((p) => p.kind === "story");
  assert.equal(st.length, 2);
  assert.deepEqual(st[0].file, { name: "story-" + file, size: bytes.length, sha256: sha(bytes), parts: 2, type: "video/mp4" });
  const part = await call("/api/edits/farm/file/story-" + file + "/part/1", { cookie: false, headers: AUTH, store });
  assert.equal(part.s, 200); assert.equal(part.buf.length, 500);
  /* in the schedule like a post; move it; cancel it */
  const row = (await F.overview(store, NOW)).schedule.find((r) => r.id === later.item.id);
  assert.equal(row.kind, "story");
  const mv = await F.move(store, { item: later.item.id, day: "2026-12-10", time: "10:00" }, NOW);
  assert.equal(F.hmOf(mv.at, "Europe/Dublin"), "10:00");
  await F.cancel(store, { item: later.item.id }, NOW, "Luke");
  await F.cancel(store, { item: nowItem.id }, NOW, "Luke");
  assert.equal((await sync(store)).posts.filter((p) => p.kind === "story").length, 0);
  assert.equal((await call("/api/edits/farm/file/story-" + file + "/part/0", { cookie: false, headers: AUTH, store })).s, 404, "not once nothing waits for it");
  /* the phone posts a story: the schedule status and the activity row */
  const s3 = await F.storyCreate(store, { account: TT, file, now: true }, NOW, "Luke", rand);
  await sync(store, { schedule: [{ id: s3.item.id, account: TT, kind: "story", at: s3.item.at, status: "in_progress" }] });
  assert.equal((await F.overview(store, NOW)).schedule.find((r) => r.id === s3.item.id).status, "in_progress");
  await sync(store, { activity: [{ id: "actstory1", account: TT, at: NOW + 3 * MIN, kind: "story", status: "completed", item: s3.item.id, text: "Story posted.", shots: [] }] }, NOW + 4 * MIN);
  assert.equal((await F.overview(store, NOW + 4 * MIN)).schedule.find((r) => r.id === s3.item.id).status, "posted");
});

test("follow list: pasted handles and links, at most 50 waiting, one follow_list command, done / failed from the phone", async () => {
  const store = await farmStore();
  await sync(store, {}, NOW, { [TT]: { status: "warming", warmDay: 3 } });
  assert.deepEqual(F.parseHandles("@One_Page\nhttps://www.tiktok.com/@two.page?x=1, three_page  @one_page !!!").ok, ["one_page", "two.page", "three_page"]);
  await assert.rejects(F.saveFollows(store, { account: TT, handles: Array.from({ length: 51 }, (_, i) => "page" + i).join("\n") }, NOW), /At most 50/);
  await assert.rejects(F.saveFollows(store, { account: TT, handles: "!!! ???" }, NOW), /don't look like accounts/);
  const r = await call("/api/edits/farm/follow", { method: "POST", store, body: { account: TT, handles: "@one_page\n@two_page\ngood_scandal" } });
  assert.equal(r.s, 200); assert.equal(r.j.waiting, 2);
  await F.saveFollows(store, { account: TT, handles: "@one_page\n@two_page\n@three_page" }, NOW);
  const c = (await cmds(store)).filter((x) => x.type === "follow_list");
  assert.equal(c.length, 1, "the list is replaced");
  assert.deepEqual(c[0].handles, ["one_page", "two_page", "three_page"]);
  const out = await sync(store, {}, NOW, { [TT]: { status: "warming", warmDay: 3 } });
  /* 19 Dec 2026 (intended change): the list is optional and saving it no longer turns the account's follows on; that
     is the switch in Settings (tests/farm-follow-setting.test.mjs). It was {on: true, perDay: 1, fromDay: 8}. */
  /* 2 Jan 2027 (Luke): a new account starts with follows on from day 1 */
  assert.deepEqual(out.settings.accounts.find((a) => a.id === TT).follow, { on: true, perWeek: 5, fromDay: 1 });
  let f = (await F.account(store, TT, NOW)).follow;
  assert.equal(f.startsDay, "2026-12-08", "from day 1 (2 Jan 2027: new accounts follow from their first day)");
  assert.equal(f.started, true, "2 Jan 2027: follows on from day 1, so they have started");
  await sync(store, { activity: [{ id: "actfol001", account: TT, at: NOW + H, kind: "follow", status: "completed", handle: "@one_page", text: "Followed.", shots: [] },
    { id: "actfol002", account: TT, at: NOW + 2 * H, kind: "follow", status: "failed", handle: "two_page", text: "No such account.", shots: [] }] }, NOW + 3 * H, { [TT]: { status: "warming", warmDay: 3 } });
  f = (await F.account(store, TT, NOW + 3 * H)).follow;
  assert.deepEqual(f.items.map((x) => x.handle + ":" + x.status).sort(), ["one_page:done", "three_page:waiting", "two_page:failed"]);
  assert.equal(f.items.find((x) => x.handle === "two_page").why, "No such account.");
  /* saved again: what's done stays done (not asked again) */
  const again = await F.saveFollows(store, { account: TT, handles: "one_page four_page" }, NOW + 4 * H);
  assert.equal(again.waiting, 1); assert.equal(again.already, 1);
});

test("archive / delete: only a posted video; one command with the link; the phone's result marks it", async () => {
  const store = await farmStore();
  await sync(store);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const it = items.find((x) => x.account === IG);
  await assert.rejects(F.removePost(store, { item: it.id, type: "archive" }, NOW, "Luke"), /Only a posted video/);
  await F.captionAnswer(store, { item: it.id, caption: "cap" }, NOW);
  await sync(store, { posts: [{ item: it.id, account: IG, edit: "edit-a", postedAt: it.at + MIN, url: "https://www.instagram.com/reel/abc/", verified: "verified" }] }, it.at + 2 * MIN);
  await assert.rejects(F.removePost(store, { item: it.id, type: "burn" }, NOW, "Luke"), /Archive or delete/);
  const r = await call("/api/edits/farm/remove", { method: "POST", store, body: { item: it.id, type: "archive" } });
  assert.equal(r.s, 200);
  const c = (await cmds(store)).find((x) => x.type === "archive");
  assert.equal(c.account, IG); assert.equal(c.item, it.id); assert.equal(c.postUrl, "https://www.instagram.com/reel/abc/"); assert.equal(c.caption, "cap");
  await assert.rejects(F.removePost(store, { item: it.id, type: "delete" }, NOW, "Luke"), /already on it/);
  await sync(store, { activity: [{ id: "actarch01", account: IG, at: NOW + H, kind: "archive", status: "completed", item: it.id, text: "Archived.", shots: [] }] }, NOW + H);
  const row = (await F.overview(store, NOW + H)).schedule.find((x) => x.id === it.id);
  assert.equal(row.removed, "archive"); assert.equal(row.removal.status, "done");
  await assert.rejects(F.removePost(store, { item: it.id, type: "delete" }, NOW, "Luke"), /already archived/);
});

test("post options: cover frame and first comment go to the farm; a day the person picks (HQ picks the minute)", async () => {
  const store = await farmStore();
  await sync(store);
  await assert.rejects(F.autopost(store, { name: "edit-a", page: PAGE.id, day: "2020-01-01" }, NOW, {}, rand), /from today on/);
  const day = "2026-12-11";
  await assert.rejects(F.autopost(store, { name:"edit-a",page:PAGE.id,day,firstComment:"Which film?" },NOW,{},rand), /Automatic comments are disabled/);
  const r = await F.autopost(store, { name: "edit-a", page: PAGE.id, day, coverSec: "2.55" }, NOW, {}, rand);
  const tt = r.items.find((x) => x.platform === "tiktok");
  assert.equal(tt.day, day); assert.equal(tt.dayOnly, true); assert.equal(tt.coverSec, 2.6); assert.equal(tt.firstComment, undefined);
  await assert.rejects(F.setOptions(store, { item: tt.id, coverSec: -1 }, NOW), /seconds into the video/);
  await assert.rejects(F.setOptions(store, { item: tt.id, firstComment: "x".repeat(151) }, NOW), /Automatic comments are disabled/);
  const o = await call("/api/edits/farm/options", { method: "POST", store, body: { item: tt.id, coverSec: 1, firstComment: "" } });
  assert.equal(o.s, 200); assert.equal(o.j.coverSec, 1); assert.equal(o.j.firstComment, "");
  await F.captionAnswer(store, { item: tt.id, caption: "cap" }, NOW);
  const p = (await sync(store)).posts.find((x) => x.item === tt.id);
  assert.equal(p.coverSec, 1); assert.equal(p.firstComment, undefined);
  await assert.rejects(F.setOptions(store, { item: tt.id, firstComment: "First!" }, NOW), /Automatic comments are disabled/);
  assert.equal((await sync(store)).posts.find((x) => x.item === tt.id).firstComment, undefined);
  await assert.rejects(F.setOptions(store, { item: tt.id, coverSec: 3 }, tt.at - 5 * MIN), /fixed now/);
  /* a move with a day only = "any time that day" */
  const ig = r.items.find((x) => x.platform === "instagram");
  const mv = await F.move(store, { item: ig.id, day: F.addDays(ig.day, 7) }, NOW, rand);
  assert.ok(mv.at);
  assert.equal((await F.overview(store, NOW)).schedule.find((x) => x.id === ig.id).dayOnly, true);
});

test("account states pause posting by themselves; track only; extra scrolling around posts", async () => {
  const store = await farmStore();
  await sync(store);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  for (const it of items) await F.captionAnswer(store, { item: it.id, caption: "c" }, NOW);
  assert.equal((await sync(store)).posts.length, 2);
  const out = await sync(store, {}, NOW, { [IG]: { status: "banned" } });
  const igS = out.settings.accounts.find((a) => a.id === IG);
  assert.equal(igS.paused, true); assert.equal(igS.pausedWhy, "banned");
  assert.deepEqual(out.posts.map((p) => p.account), [TT], "nothing handed to a banned account");
  const ov = await F.overview(store, NOW);
  assert.equal(ov.accounts.find((a) => a.id === IG).status, "banned");
  assert.match(ov.needs.map((x) => x.text).join(" "), /Banned on Instagram: posting is paused/);
  await assert.rejects(F.autopost(store, { name: "edit-b", page: PAGE.id }, NOW, {}, rand).then((r) => { if (r.items.some((x) => x.account === IG)) throw new Error("onto a banned account"); throw new Error("ok"); }), /ok/);
  /* it comes back: posting resumes by itself */
  const back = await sync(store, {}, NOW, { [IG]: { status: "posting" } });
  assert.equal(back.settings.accounts.find((a) => a.id === IG).paused, false);
  /* track only: stats and health, nothing posted */
  await call("/api/edits/farm/settings", { method: "POST", store, body: { account: TT, trackOnly: true, warming: { aroundPosts: { on: true, minutes: 99 } } } });
  const t = await sync(store);
  const ttS = t.settings.accounts.find((a) => a.id === TT);
  assert.equal(ttS.trackOnly, true);
  assert.deepEqual(ttS.warming.aroundPosts, { on: true, minutes: 15 });
  assert.equal(t.settings.accounts.find((a) => a.id === IG).warming.aroundPosts.minutes, 5, "default 5 minutes");
  assert.ok(!t.posts.some((p) => p.account === TT));
  assert.equal((await F.overview(store, NOW)).accounts.find((a) => a.id === TT).status, "track_only");
  await assert.rejects(F.storyBegin(store, { account: TT, size: 500, sha256: "c".repeat(64), type: "image/jpeg" }, NOW), /Track only/);
  await assert.rejects(F.saveFollows(store, { account: TT, handles: "someone" }, NOW), /Track only/);
});

test("daily summary: yesterday's sessions, posts, views and problems; one push per device from 09:00 Irish", async () => {
  const store = await farmStore();
  const day1 = Date.parse("2026-12-08T08:00:00Z"); /* 08:00 Dublin */
  await sync(store, {}, day1);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, day1, {}, rand);
  const it = items.find((x) => x.account === IG);
  await F.captionAnswer(store, { item: it.id, caption: "c" }, day1);
  await sync(store, {
    activity: [{ id: "actw0001", account: TT, at: day1 + 2 * H, kind: "warming", status: "completed", durationSec: 400, summary: { videos: 20 }, text: "", shots: [] },
      { id: "actw0002", account: TT, at: day1 + 5 * H, kind: "warming", status: "failed", text: "TikTok froze.", shots: [] }],
    posts: [{ item: it.id, account: IG, edit: "edit-a", postedAt: day1 + 6 * H, verified: "verified", stats: { views: 900 } }] }, day1 + 7 * H);
  const next = day1 + D + H; /* 09:00 Dublin the day after */
  await sync(store, { posts: [{ item: it.id, account: IG, edit: "edit-a", stats: { views: 1500 } }] }, next);
  const s = await F.dailySummary(store, next);
  assert.equal(s.day, "2026-12-08");
  assert.equal(s.sessions, 2); assert.equal(s.sessionsOk, 1); assert.equal(s.posts, 1);
  assert.equal(s.views, 1500, "the views gained since the first read of yesterday");
  assert.match(s.problems.join(" "), /@good_scandal: a warming session failed \(TikTok froze\.\)/);
  assert.equal(s.text, "Farm yesterday: 2 sessions · 1 post · +1.5K views · 1 problem");
  assert.ok((await F.overview(store, next)).daily.text.startsWith("Farm yesterday"));
  /* the push: once per device, from 09:00 Dublin, not in the device's own quiet hours */
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const KEY = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  const env = (k) => ({ APNS_KEY: KEY, APNS_KEY_ID: "TESTKEY123", APNS_TEAM_ID: "TEAMTEST12" })[k];
  const desk = memoryDesk(), calls = [];
  const send = async (dev, payload) => { calls.push({ token: dev.token, payload }); return { status: 200, reason: "", dead: false }; };
  await PU.registerDevice(desk, next, { token: "a".repeat(64), platform: "ios", env: "sandbox", app: "com.badscandal.hq", tz: "Europe/Dublin" });
  await PU.registerDevice(desk, next, { token: "b".repeat(64), platform: "ios", env: "sandbox", app: "com.badscandal.hq", tz: "America/Sao_Paulo" });
  assert.equal((await PU.farmDaily(desk, next - 2 * H, { env, send, summary: s })).sent, 0, "before 09:00 Dublin");
  assert.equal((await PU.farmDaily(desk, next, { env, send, summary: s })).sent, 1, "Brazil is still in its quiet hours");
  assert.equal(calls[0].payload.aps.alert.body, s.text);
  assert.equal((await PU.farmDaily(desk, next + H, { env, send, summary: s })).sent, 0, "once");
  assert.equal((await PU.farmDaily(desk, next + 3 * H, { env, send, summary: s })).sent, 1, "Brazil at its 09:00");
  assert.equal(calls[1].token, "b".repeat(64));
  assert.equal((await PU.farmDaily(desk, next + 4 * H, { env, send, summary: { ...s, day: "2026-12-08" } })).sent, 0);
  assert.equal((await PU.farmDaily(memoryDesk(), next, { env, send, summary: { ...s, empty: true } })).sent, 0);
});

test("routes keep worker and login apart; the sample shows every new part", async () => {
  const store = await farmStore();
  for (const p of ["farm/profile", "farm/follow", "farm/remove", "farm/options", "farm/story/begin", "farm/story", "farm/profile/photo"]) {
    assert.equal((await call("/api/edits/" + p, { method: "POST", cookie: false, headers: AUTH, store, body: {} })).s, 401, p + ": not the worker key");
  }
  const noOrigin = await call("/api/edits/farm/story/chunk?file=fabcdefgh12&i=0", { method: "POST", store, raw: Buffer.alloc(10), headers: { origin: "https://elsewhere.example" } });
  assert.equal(noOrigin.s, 403);
  const ov = (await call("/api/edits/farm/overview?sample=1", { store })).j;
  assert.ok(ov.daily && ov.daily.text);
  assert.ok(ov.schedule.some((r) => r.kind === "story"));
  assert.ok(ov.schedule.some((r) => r.removed === "archive"));
  assert.ok(ov.schedule.some((r) => r.firstComment && r.coverSec != null && r.dayOnly));
  assert.ok(ov.accounts.some((a) => a.status === "signed_out" && a.autoPaused));
  assert.ok(ov.needs.length);
  assert.ok(ov.schedule.filter((r) => r.stats).length >= 5, "enough posts for the all-videos table");
  /* 8 Dec 2026 (Accounts v3): the sample farm runs the sample records' accounts (@example_page), not real handles */
  const tt = (await call("/api/edits/farm/account?sample=1&id=" + encodeURIComponent("tiktok:example_page"), { store })).j;
  assert.equal(tt.profile.rules.link.open, false);
  assert.equal(tt.profile.rules.name.open, false);
  assert.ok(tt.activity.some((x) => x.kind === "profile" && x.fields));
  const ig = (await call("/api/edits/farm/account?sample=1&id=" + encodeURIComponent("instagram:example_page"), { store })).j;
  assert.ok(ig.follow.items.some((x) => x.status === "failed"));
  assert.equal(ig.account.warming.aroundPosts.on, true);
});
