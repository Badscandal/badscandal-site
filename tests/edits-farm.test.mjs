/* HQ › Accounts › the iPhone farm (8 Dec 2026, netlify/lib/farm.mjs; contract farm-link/FARM-HQ-CONTRACT.md).
   What it pins:
   - settings seed the two first accounts in the group that holds them; @badscandal and @badscandalfanedits never;
   - pace: nothing while warming, 1 a day for the first 10 posting days, then 2, never above the max;
   - HQ picks the exact time: inside a window, never after 23:40, 30 min from the phone's other posts;
   - autopost takes the edit for the group, makes one item per farm account (needs_caption), refuses the same edit on
     two accounts of one platform;
   - captions: the poll lists items waiting, captions/answer fills them (409 "gone" when not waiting), Luke edits or asks
     again, frozen 10 min before the time; only captioned items are handed to the farm;
   - sync: phones, statuses, schedule, activity once per id, a person's cancel wins, posted -> marked posted, acks;
   - cancel / move / retry / pause; screenshots; file pieces only while an item waits;
   - routes: worker key vs login, 404 without the token, sample.
   Every name and key is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../netlify/lib/farm.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z"); /* 18:00 in São Paulo */
const H = 3600000, MIN = 60000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac", ...o })[k];
const LOGINS = memoryDesk();
const TT = "tiktok:good_scandal", IG = "instagram:badscandalfans";
const PAGE = { id: "pgmovieedit1", name: "Movie edits", family: "movie", styles: ["movie"], tiktok: "good_scandal", instagram: "badscandalfans", youtube: "", runBy: "" };
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);

async function call(path, { method = "GET", body, cookie = true, headers = {}, env, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  const ct = res.headers.get("content-type") || "";
  const buf = new Uint8Array(await res.arrayBuffer());
  let j = null; if (/json/.test(ct)) { try { j = JSON.parse(Buffer.from(buf).toString()); } catch {} }
  return { s: res.status, j, buf, ct };
}
async function farmStore({ pages = [PAGE], ready = ["edit-a", "edit-b", "edit-c"] } = {}) {
  const store = memoryDesk();
  await store.setJSON("banks/pages.json", pages);
  for (const n of ready) {
    await store.setJSON("post/" + n + ".json", { name: n, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "touchme", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - H, presetId: null });
    await store.set("postpart/" + n + "/0", new Uint8Array(10).fill(7));
  }
  return store;
}
/* the farm says both accounts are posting, on one phone */
const posting = (extra = {}) => ({ phones: [{ udid: "00008101-0000000000000AAA", model: "iPhone 12", online: true, battery: 90, wifi: false }],
  accounts: [{ id: TT, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }, { id: IG, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }], ...extra });
async function onPhone(store) {
  await F.saveSettings(store, { account: TT, phone: "00008101-0000000000000AAA" }, NOW);
  await F.saveSettings(store, { account: IG, phone: "00008101-0000000000000AAA" }, NOW);
}

test("settings: the two first accounts are seeded in their group, blocked handles never", async () => {
  const store = await farmStore();
  const s = await F.readSettings(store);
  assert.deepEqual(s.accounts.map((a) => [a.id, a.page]), [[TT, PAGE.id], [IG, PAGE.id]]);
  assert.equal(s.timezone, "Europe/Dublin");
  assert.deepEqual(s.accounts[0].warming.searchTerms, F.SEARCH_DEFAULT);
  assert.equal(s.accounts[0].warming.minMinutes, 6);
  assert.equal(s.accounts[0].posting.perDayFirst10, 1);
  const none = await F.readSettings(await farmStore({ pages: [] }));
  assert.ok(none.accounts.every((a) => a.page === null), "unassigned when no group holds them");
  await assert.rejects(F.saveSettings(store, { account: "tiktok:badscandal" }, NOW), /never run by the farm/);
  await assert.rejects(F.saveSettings(store, { account: "tiktok:badscandalfanedits" }, NOW), /never run by the farm/);
  const r = await F.saveSettings(store, { account: TT, warming: { minMinutes: 2, maxMinutes: 99, searchTerms: [" Movie Edits ", "movie edits", "x".repeat(60)] }, posting: { maxPerDay: 9, perDayAfter: 4 } }, NOW);
  assert.equal(r.account.warming.minMinutes, 3);
  assert.equal(r.account.warming.maxMinutes, 60);
  assert.deepEqual(r.account.warming.searchTerms, ["movie edits", "x".repeat(40)]);
  assert.equal(r.account.posting.maxPerDay, 3, "8 Dec 2026 (Luke): never more than 3 posts a day per account (it was 4)");
  assert.equal(r.account.posting.perDayAfter, 3);
  await assert.rejects(F.saveGlobal(store, { timezone: "Mars/Base" }), /time zone/);
  assert.deepEqual((await F.saveGlobal(store, { timezone: "Europe/Dublin", windows: [["18:00", "21:00"], ["08:00", "11:00"]] })).windows, [["08:00", "11:00"], ["18:00", "21:00"]]);
});

test("pace: none while warming, 1 a day for 10 days, then 2, capped", () => {
  const acc = { posting: F.defaultPosting(), warming: F.defaultWarming() };
  const today = "2026-12-08";
  assert.equal(F.allowedOn(acc, { status: "warming", warmDay: 3 }, today, today), 0);
  assert.equal(F.allowedOn(acc, { status: "warming", warmDay: 3 }, "2026-12-12", today), 1, "warm-up done after 4 more days");
  assert.equal(F.allowedOn(acc, { status: "posting", postDay: 9 }, today, today), 1);
  assert.equal(F.allowedOn(acc, { status: "posting", postDay: 9 }, "2026-12-09", today), 2);
  assert.equal(F.allowedOn({ ...acc, posting: { ...acc.posting, perDayAfter: 4, maxPerDay: 3 } }, { status: "posting", postDay: 20 }, today, today), 3);
  assert.equal(F.allowedOn({ ...acc, posting: { ...acc.posting, on: false } }, { status: "posting", postDay: 20 }, today, today), 0);
});

test("autopost: taken for the group, one item per account at an exact time, needs a caption; the same edit never twice on a platform", async () => {
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const r = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  assert.equal(r.items.length, 2);
  for (const it of r.items) {
    assert.equal(it.status, "needs_caption");
    assert.ok(it.at > NOW + 15 * MIN);
    const hm = F.hmOf(it.at, "Europe/Dublin");
    assert.ok(F.WINDOWS_DEFAULT.some((w) => hm >= w[0] && hm <= w[1]) && hm <= "23:40", hm);
  }
  assert.ok(Math.abs(r.items[0].at - r.items[1].at) >= F.SPACING_MS, "30 min apart on one phone");
  assert.equal((await store.get("post/edit-a.json", { type: "json" })).state, "taken");
  await assert.rejects(F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand), /already queued/);
  /* a second edit the same day: 1 a day for the first 10 days, so it goes to tomorrow */
  const r2 = await F.autopost(store, { name: "edit-b", page: PAGE.id }, NOW, {}, rand);
  assert.ok(r2.items.every((it) => it.day > r.items[0].day));
  /* a group without farm accounts */
  await store.setJSON("banks/pages.json", [PAGE, { ...PAGE, id: "pgother00001", name: "Other", tiktok: "someoneelse", instagram: "" }]);
  await assert.rejects(F.autopost(store, { name: "edit-c", page: "pgother00001" }, NOW, {}, rand), /No phone runs these accounts yet/);
});

test("a group with two TikToks: one account per app; never the same edit on both", async () => {
  const store = await farmStore();
  await onPhone(store);
  await F.saveSettings(store, { account: "tiktok:second_page", page: PAGE.id }, NOW);
  await F.sync(store, posting(), NOW);
  const r = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  assert.deepEqual(r.items.map((x) => x.platform).sort(), ["instagram", "tiktok"], "one account per app");
  /* the same edit can't then go to the group's other TikTok */
  await F.cancel(store, { item: r.items.find((x) => x.platform === "instagram").id }, NOW);
  await assert.rejects(F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand), /two TikTok accounts|already/);
});

test("captions: listed for the Mac, answered once, edited, asked again, frozen 10 minutes before; only captioned items go to the farm", async () => {
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  let w = await F.waitingCaptions(store, NOW);
  assert.equal(w.length, 2);
  assert.equal(w[0].recipe.song, "touchme");
  assert.equal(w[0].niche, "Movie edits");
  assert.equal((await F.sync(store, posting(), NOW)).posts.length, 0, "nothing handed out without a caption");
  const [a, b] = items;
  assert.equal((await F.captionAnswer(store, { item: a.id, caption: "Some loves wait. #movieedits" }, NOW)).status, "scheduled");
  await assert.rejects(F.captionAnswer(store, { item: a.id, caption: "again" }, NOW), /doesn't need a caption/);
  await F.captionAnswer(store, { item: b.id, error: "Claude was busy" }, NOW);
  assert.equal((await F.waitingCaptions(store, NOW + MIN)).length, 0, "a failed try waits 10 minutes");
  assert.equal((await F.waitingCaptions(store, NOW + 11 * MIN)).length, 1);
  const out = await F.sync(store, posting(), NOW);
  assert.equal(out.posts.length, 1);
  assert.equal(out.posts[0].caption, "Some loves wait. #movieedits");
  assert.equal(out.posts[0].at, a.at);
  assert.equal(out.posts[0].file.sha256, "a".repeat(64));
  assert.equal((await F.editCaption(store, { item: a.id, caption: "Mine now" }, NOW, "Luke")).caption, "Mine now");
  assert.equal((await F.newCaption(store, { item: a.id }, NOW)).status, "needs_caption");
  await assert.rejects(F.editCaption(store, { item: b.id, caption: "late" }, b.at - 5 * MIN, "Luke"), /fixed now/);
});

test("sync: phones, statuses and schedule; activity once per id; posted marks the take; acks clear commands", async () => {
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const it = items.find((x) => x.account === IG);
  await F.captionAnswer(store, { item: it.id, caption: "cap" }, NOW);
  const act = { id: "act0001", account: TT, at: NOW - MIN, kind: "warming", status: "completed", durationSec: 400, summary: { videos: 30, likes: 0, searches: ["movie edits"] }, text: "Watched 30.", shots: ["shot0001", "bad id!"] };
  await F.sync(store, posting({ activity: [act, act, { ...act, account: "tiktok:badscandal" }] }), NOW);
  await F.sync(store, posting({ activity: [act] }), NOW);
  const acc = await F.account(store, TT, NOW);
  assert.equal(acc.activity.length, 1);
  assert.deepEqual(acc.activity[0].shots.map((s) => s.id), ["shot0001"]);
  /* the phone posted it: the schedule says verified, the post carries a link and stats */
  await F.sync(store, posting({ schedule: [{ id: it.id, account: IG, kind: "post", at: it.at + 5 * MIN, status: "verified" }],
    posts: [{ item: it.id, account: IG, edit: "edit-a", postedAt: it.at + 5 * MIN, url: "https://www.instagram.com/reel/abc/", verified: "verified", stats: { views: 1200, likes: 80 } }] }), it.at + 6 * MIN);
  const ov = await F.overview(store, it.at + 6 * MIN);
  const row = ov.schedule.find((r) => r.id === it.id);
  assert.equal(row.status, "verified");
  assert.equal(row.stats.views, 1200);
  assert.equal(ov.accounts.find((a) => a.id === IG).totals.views, 1200);
  const seen = await store.get("banks/seen/2026-12.json", { type: "json" });
  assert.ok((seen || []).some((x) => x.edit === "edit-a" && x.platform === "instagram" && x.bot === "iPhone farm"), "marked posted on Instagram");
  /* cancel -> a command until acked */
  const tt = items.find((x) => x.account === TT);
  await F.cancel(store, { item: tt.id }, NOW, "Luke");
  const ans = await F.sync(store, posting({ schedule: [{ id: tt.id, account: TT, kind: "post", at: tt.at, status: "scheduled" }] }), NOW);
  assert.equal(ans.commands.length, 1);
  assert.equal((await F.overview(store, NOW)).schedule.find((r) => r.id === tt.id).status, "cancelled", "a person's cancel wins");
  assert.equal((await F.sync(store, posting({ acks: [ans.commands[0].id] }), NOW)).commands.length, 0);
});

test("move, retry, pause; cancel refuses a post in progress", async () => {
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const [b, a] = items; /* a = the Instagram post: it may move later, never before its TikTok post (8 Dec 2026) */
  const day2 = F.addDays(a.day, 1);
  const tooClose = b.at + 10 * MIN;
  await assert.rejects(F.move(store, { item: a.id, at: tooClose }, NOW), /30 minutes|windows/);
  await assert.rejects(F.move(store, { item: a.id, at: F.zonedMs(day2, "23:50", "Europe/Dublin") }, NOW), /23:40/);
  const mv0 = await F.move(store, { item: a.id, day: day2, time: "09:15" }, NOW);
  assert.equal(F.hmOf(mv0.at, "Europe/Dublin"), "09:15", "a farm wall-clock time");
  const mv = await F.move(store, { item: a.id, day: day2 }, NOW, rand);
  assert.equal(mv.day, day2);
  await assert.rejects(F.move(store, { item: b.id, day: "2020-01-01" }, NOW), /over/);
  /* in progress: no cancel */
  await F.captionAnswer(store, { item: b.id, caption: "c" }, NOW);
  await F.sync(store, posting({ schedule: [{ id: b.id, account: b.account, kind: "post", at: b.at, status: "in_progress" }] }), NOW);
  await assert.rejects(F.cancel(store, { item: b.id }, NOW), /right now/);
  await F.sync(store, posting({ schedule: [{ id: b.id, account: b.account, kind: "post", at: b.at, status: "failed", note: "pop-up" }] }), NOW);
  const rt = await F.retry(store, { item: b.id }, NOW, rand);
  assert.ok(rt.at > NOW);
  assert.equal((await F.overview(store, NOW)).schedule.find((r) => r.id === b.id).status, "scheduled", "kept its caption");
  /* 17 Dec 2026: the farm's next report still carries the old attempt's failure; it must not undo the retry */
  const rowOf = async () => (await F.overview(store, NOW + 2 * MIN)).schedule.find((r) => r.id === b.id);
  await F.sync(store, posting({ schedule: [{ id: b.id, account: b.account, kind: "post", at: NOW - 5 * MIN, status: "failed", note: "pop-up" }] }), NOW + MIN);
  assert.equal((await rowOf()).status, "scheduled", "a failure from before the retry is ignored");
  await F.sync(store, posting({ schedule: [{ id: b.id, account: b.account, kind: "post", at: rt.at, status: "in_progress" }] }), NOW + 2 * MIN);
  assert.equal((await rowOf()).status, "in_progress", "the phone posting shows as posting");
  await F.sync(store, posting({ schedule: [{ id: b.id, account: b.account, kind: "post", at: NOW + 3 * MIN, status: "failed", note: "pop-up again" }] }), NOW + 4 * MIN);
  assert.equal((await rowOf()).status, "failed", "a new failure after the retry still counts");
  /* farm-link (8 Dec 2026): a phone signed in to another account is a Needs you line, like signed out */
  await F.sync(store, { ...posting(), accounts: [{ id: IG, phone: "00008101-0000000000000AAA", status: "wrong_account", warmDay: 7 }], schedule: [{ id: "v0001", account: IG, kind: "verify", at: NOW + H, status: "scheduled" }] }, NOW);
  const ov2 = await F.overview(store, NOW);
  assert.match(ov2.needs.map((x) => x.text).join(" "), /different account: switch it back to @badscandalfans/);
  assert.ok(ov2.schedule.some((r) => r.kind === "verify"));
  await F.pause(store, { account: TT }, NOW, true);
  assert.equal((await F.overview(store, NOW)).accounts.find((x) => x.id === TT).status, "paused");
});

test("screenshots and file pieces", async () => {
  const store = await farmStore();
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300, 1)]);
  await assert.rejects(F.putShot(store, { id: "s1", account: TT, jpeg: jpeg.toString("base64") }, NOW), /Which screenshot/);
  await assert.rejects(F.putShot(store, { id: "shot0001", account: TT, jpeg: Buffer.alloc(300).toString("base64") }, NOW), /JPEG/);
  await assert.rejects(F.putShot(store, { id: "shot0001", account: TT, jpeg: Buffer.concat([jpeg, Buffer.alloc(F.SHOT_MAX)]).toString("base64") }, NOW), /Too big/);
  assert.deepEqual(await F.putShot(store, { id: "shot0001", account: TT, at: NOW, jpeg: jpeg.toString("base64") }, NOW), { ok: true });
  assert.equal((await F.shot(store, "shot0001")).length, jpeg.length);
  assert.equal(await F.filePart(store, "edit-a", 0), null, "no item waits for it");
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const { items } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  assert.equal(await F.filePart(store, "edit-a", 0), null, "not before it has a caption");
  await F.captionAnswer(store, { item: items[0].id, caption: "c" }, NOW);
  assert.equal((await F.filePart(store, "edit-a", 0)).length, 10);
});

test("routes: the worker key and the login keep apart; 404 without a token; sample", async () => {
  const store = await farmStore();
  assert.equal((await call("/api/edits/farm/sync", { method: "POST", cookie: false, headers: AUTH, store, body: posting(), env: envOf({ EDITS_WORKER_TOKEN: undefined }) })).s, 404);
  assert.equal((await call("/api/edits/farm/sync", { method: "POST", cookie: false, headers: { authorization: "Bearer nope" }, store, body: posting() })).s, 401);
  const ok = await call("/api/edits/farm/sync", { method: "POST", cookie: false, headers: AUTH, store, body: posting() });
  assert.equal(ok.s, 200);
  assert.equal(ok.j.settings.accounts.length, 2);
  assert.equal((await call("/api/edits/farm/sync", { method: "POST", store, body: posting() })).s, 401, "the login can't sync");
  assert.equal((await call("/api/edits/farm/overview", { cookie: false, headers: AUTH, store })).s, 401, "the worker key can't read Luke's");
  const ov = await call("/api/edits/farm/overview", { store });
  assert.equal(ov.s, 200);
  assert.equal(ov.j.online, true);
  assert.equal(ov.j.phones[0].model, "iPhone 12");
  const ap = await call("/api/edits/farm/autopost", { method: "POST", store, body: { name: "edit-a", page: PAGE.id } });
  assert.equal(ap.s, 200);
  const poll = await call("/api/edits/poll", { method: "POST", cookie: false, headers: AUTH, store, body: { worker: "mac-mini", free: false } });
  assert.equal(poll.j.captions.length, 2);
  const ans = await call("/api/edits/captions/answer", { method: "POST", cookie: false, headers: AUTH, store, body: { item: poll.j.captions[0].item, caption: "x" } });
  assert.equal(ans.s, 200);
  const again = await call("/api/edits/captions/answer", { method: "POST", cookie: false, headers: AUTH, store, body: { item: poll.j.captions[0].item, caption: "x" } });
  assert.equal(again.s, 409); assert.equal(again.j.code, "gone");
  const part = await call("/api/edits/farm/file/edit-a/part/0", { cookie: false, headers: AUTH, store });
  assert.equal(part.s, 200); assert.equal(part.buf.length, 10);
  assert.equal((await call("/api/edits/farm/file/edit-b/part/0", { cookie: false, headers: AUTH, store })).s, 404);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300, 1)]);
  assert.equal((await call("/api/edits/farm/shot", { method: "POST", cookie: false, headers: AUTH, store, body: { id: "shot0002", account: TT, jpeg: jpeg.toString("base64") } })).s, 200);
  const img = await call("/api/edits/farm/shot/shot0002", { store });
  assert.equal(img.s, 200); assert.match(img.ct, /image\/jpeg/);
  assert.equal((await call("/api/edits/farm/shot/shot0002", { cookie: false, headers: AUTH, store })).s, 401);
  const acc = await call("/api/edits/farm/account?id=" + encodeURIComponent(TT), { store });
  assert.equal(acc.s, 200); assert.equal(acc.j.account.id, TT);
  assert.equal((await call("/api/edits/farm/account?id=tiktok%3Anobody", { store })).s, 404);
  const sm = await call("/api/edits/farm/overview?sample=1", { store });
  assert.equal(sm.j.sample, true); assert.ok(sm.j.accounts.length >= 2);
  /* 8 Dec 2026 (Accounts v3): the sample farm runs the sample records' accounts (@example_page), not real handles */
  assert.equal((await call("/api/edits/farm/account?sample=1&id=" + encodeURIComponent("instagram:example_page"), { store })).j.account.id, "instagram:example_page");
});

/* 8 Dec 2026 (Luke: "the post should always go to TikTok first") */
test("TikTok first: autopost always puts Instagram after TikTok, on one phone or two, and Move keeps the order", async () => {
  for (const seed of [1, 7, 42, 99, 123, 500, 777, 2026]) {
    seq = seed;
    for (const twoPhones of [false, true]) {
      const store = await farmStore();
      await onPhone(store);
      if (twoPhones) await F.saveSettings(store, { account: IG, phone: "00008101-0000000000000BBB" }, NOW);
      const sync = posting();
      if (twoPhones) { sync.phones.push({ udid: "00008101-0000000000000BBB", model: "iPhone 12", online: true }); sync.accounts[1].phone = "00008101-0000000000000BBB"; }
      await F.sync(store, sync, NOW);
      const r = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
      const tt = r.items.find((x) => x.platform === "tiktok"), ig = r.items.find((x) => x.platform === "instagram");
      assert.ok(tt && ig && ig.at > tt.at, "seed " + seed + (twoPhones ? " two phones" : "") + ": Instagram after TikTok");
    }
  }
  seq = 42;
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const r = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const tt = r.items.find((x) => x.platform === "tiktok"), ig = r.items.find((x) => x.platform === "instagram");
  await assert.rejects(F.move(store, { item: ig.id, at: tt.at - 40 * MIN }, NOW, rand), /TikTok always posts first/);
  await assert.rejects(F.move(store, { item: tt.id, at: ig.at + 40 * MIN }, NOW, rand), /TikTok always posts first/);
});

/* 8 Dec 2026 (Luke): Irish time; new accounts post once a week after the warm-up week */
test("Ireland: old São Paulo settings move to Europe/Dublin once; the person's later choice stays", async () => {
  const store = await farmStore();
  await store.setJSON(F.SETTINGS, { ...F.seed([PAGE]), timezone: "America/Sao_Paulo", tzMoved: undefined });
  assert.equal((await F.readSettings(store)).timezone, "Europe/Dublin");
  await F.saveGlobal(store, { timezone: "America/Sao_Paulo" });
  assert.equal((await F.readSettings(store)).timezone, "America/Sao_Paulo", "chosen after the move: kept");
  assert.equal(F.defaultPosting().everyDays, 7);
  assert.equal(F.defaultWarming().daysNeeded, 7);
  assert.equal(F.defaultWarming().likesFromDay, 3, "no likes or saves on days 1-2");
});

test("once a week: the next edit goes at least 7 days after the last post; everyDays 1 is the per-day pace", async () => {
  seq = 42;
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  const r1 = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const r2 = await F.autopost(store, { name: "edit-b", page: PAGE.id }, NOW, {}, rand);
  for (const pl of ["tiktok", "instagram"]) {
    const a = r1.items.find((x) => x.platform === pl), b = r2.items.find((x) => x.platform === pl);
    assert.ok(F.daysBetween(a.day, b.day) >= 7, pl + ": " + a.day + " then " + b.day);
  }
  const tt2 = r2.items.find((x) => x.platform === "tiktok");
  await assert.rejects(F.move(store, { item: tt2.id, day: F.addDays(r1.items[0].day, 2) }, NOW, rand), /posts 1 post every 7 days: .* is too close to its other posts/);  /* 11 Dec 2026 (posts every days; intended change): it said "once every 7 days" */
  await F.saveSettings(store, { account: TT, posting: { everyDays: 1 } }, NOW);
  const r3 = await F.autopost(store, { name: "edit-c", page: PAGE.id }, NOW, {}, rand);
  const tt3 = r3.items.find((x) => x.platform === "tiktok");
  assert.ok(F.daysBetween(r1.items[0].day, tt3.day) < 7, "daily pace again: " + tt3.day);
});

/* 8 Dec 2026 (Luke): "Laura posts the same videos to YouTube": an edit autoposted for the phones waits in Laura's
   upload_queue for the group's YouTube channel, and stays held until YouTube has it too */
test("Laura: an autoposted edit is in her YouTube queue for the same group", async () => {
  const page = { ...PAGE, youtube: "example-yt", freq: { youtube: 1 }, warming: [], access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "example-yt" } } };
  const store = await farmStore({ pages: [page] });
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const q = await U.uploadQueue(store, NOW, { bot: "Laura", secret: "made-up-admin-key-for-tests" });
  const g = q.groups.find((x) => x.page === PAGE.id);
  assert.ok(g, "the group is in Laura's queue");
  /* 10 Dec 2026 (HQ pushes Laura): only scheduled on the phones, so not released to her yet: it waits in coming_up
     (it used to be listed straight away) */
  assert.deepEqual(g.waiting_for_you, []);
  assert.match(g.coming_up, /^1 more for this channel: HQ pushes you each one when it is due/);
});

/* 8 Dec 2026 (Luke: "she sees what was uploaded ... the way the tiktok and instagram did it, her job is youtube"):
   Laura's item shows what the farm did per app (state, time, caption, link); YouTube waits until both are up */
test("Laura: a farm-posted edit carries the farm's caption and links, and YouTube waits for TikTok and Instagram", async () => {
  const page = { ...PAGE, youtube: "example-yt", freq: { youtube: 1 }, warming: [], access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "example-yt" } } };
  const store = await farmStore({ pages: [page] });
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const doc = await store.get(F.POSTS, { type: "json" });
  for (const it of doc.items) {
    it.caption = "Some goodbyes end you. #movieedits #badscandal";
    if (it.platform === "tiktok") Object.assign(it, { status: "posted", ranAt: NOW + 5 * MIN, postUrl: "https://www.tiktok.com/@example/video/1" });
  }
  await store.setJSON(F.POSTS, doc);
  /* 11 Dec 2026: while Instagram doesn't have it up, HQ doesn't release it; once both are up the same run releases it */
  const group = async (at) => (await U.uploadQueue(store, at, { bot: "Laura", secret: "made-up-admin-key-for-tests" })).groups.find((x) => x.page === PAGE.id);
  const tick = (at) => U.releaseTick(store, memoryDesk(), at, { rand: () => 0.5 });
  assert.equal((await tick(NOW + H)).planned, 0, "Instagram isn't up: nothing planned");
  assert.deepEqual((await group(NOW + H)).waiting_for_you, []);
  for (const it of doc.items) if (it.platform === "instagram") Object.assign(it, { status: "posted", ranAt: NOW + 15 * MIN });
  await store.setJSON(F.POSTS, doc);
  assert.equal((await tick(NOW + H)).planned, 1);
  const w = (await group(NOW + H)).waiting_for_you[0];
  assert.equal(w.farm.tiktok.state, "posted");
  assert.equal(w.farm.tiktok.link, "https://www.tiktok.com/@example/video/1");
  assert.equal(w.caption_used, "Some goodbyes end you. #movieedits #badscandal");
  assert.equal(w.farm.instagram.state, "posted");
  assert.match(w.youtube_after, /upload it now/);
  assert.equal(w.upload, "now");
  assert.match(w.download, /hq-get\.html#edit-a\./, "the video is still there for her");
});

/* 8 Dec 2026 (Luke: "make it post now on Instagram and TikTok") */
test("Post now: TikTok in 2 minutes, Instagram after it, outside the windows; a warming account counts as warmed", async () => {
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting({ accounts: [{ id: TT, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }, { id: IG, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }] }), NOW);
  const r = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  await F.sync(store, posting({ accounts: [{ id: TT, phone: "00008101-0000000000000AAA", status: "warming", warmDay: 1 }, { id: IG, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }] }), NOW);
  const ig = r.items.find((x) => x.platform === "instagram");
  const out = await F.postNow(store, { item: ig.id }, NOW, "Luke");
  const tt = out.items.find((x) => x.platform === "tiktok"), ig2 = out.items.find((x) => x.platform === "instagram");
  assert.equal(tt.at, NOW + 2 * MIN);
  assert.equal(ig2.at, NOW + 10 * MIN);
  assert.deepEqual(out.warmedUp, [TT]);
  assert.equal((await F.readSettings(store)).accounts.find((a) => a.id === TT).warming.daysNeeded, 0);
  const ov = await F.overview(store, NOW);
  assert.ok(ov.schedule.filter((x) => x.kind === "post").every((x) => x.postNow && x.postNow.by === "Luke"));
  await assert.rejects(F.postNow(store, { item: "snope000001" }, NOW, "Luke"), /Only a post/);
});

/* 8 Dec 2026: two TikTok posts landed on Tue 22 Dec for a once-a-week account in its 2-a-day stage */
test("once a week means one post that week, even on a day the cap would allow two", () => {
  const acc = { id: TT, posting: { on: true, everyDays: 7, maxPerDay: 3, perDayFirst10: 1, perDayAfter: 2 } };
  const items = [{ id: "a", account: TT, status: "scheduled", day: "2026-12-22" }];
  assert.equal(F.gapOk(acc, items, "Europe/Dublin", "2026-12-22"), false, "same day refused");
  assert.equal(F.gapOk(acc, items, "Europe/Dublin", "2026-12-29"), true, "seven days on is fine");
  assert.equal(F.gapOk(acc, items, "Europe/Dublin", "2026-12-22", "a"), true, "moving the post itself is fine");
  assert.equal(F.gapOk({ ...acc, posting: { ...acc.posting, everyDays: 1 } }, items, "Europe/Dublin", "2026-12-22"), true, "daily pace: the cap decides");
});

/* 8 Dec 2026 (Luke): "in the phones section it doesn't say what accounts are on the iphone 12" */
test("Phones: the accounts the farm reports on a phone are listed, without a phone set in HQ", async () => {
  const store = await farmStore();
  await F.sync(store, posting(), NOW);
  const o = await F.overview(store, NOW);
  assert.deepEqual(o.phones[0].accounts.sort(), [IG, TT].sort());
  assert.ok(o.phones[0].next === null || [IG, TT].includes(o.phones[0].next.account));
});

/* 8 Dec 2026 (Luke): "when i change posting frequency do they auto sort?" */
test("a new posting pace re-plans the waiting posts: closer together, TikTok still first", async () => {
  seq = 77;
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  await F.autopost(store, { name: "edit-b", page: PAGE.id }, NOW, {}, rand);
  const posts = async () => (await F.overview(store, NOW)).schedule.filter((x) => x.kind === "post");
  const gap = (ps, acc) => { const d = ps.filter((x) => x.account === acc).map((x) => x.day).sort(); return F.daysBetween(d[0], d[1]); };
  assert.ok(gap(await posts(), TT) >= 7, "weekly first");
  const r = await F.saveSettings(store, { account: TT, posting: { everyDays: 1, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 1 } }, NOW, rand);
  await F.saveSettings(store, { account: IG, posting: { everyDays: 1, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 1 } }, NOW, rand);
  assert.ok(Array.isArray(r.replanned) && r.replanned.length >= 1);
  const ps = await posts();
  assert.ok(gap(ps, TT) < 7 && gap(ps, IG) < 7, "daily now: " + JSON.stringify(ps.map((x) => [x.account, x.day])));
  for (const ig of ps.filter((x) => x.account === IG)) {
    const tt = ps.find((x) => x.account === TT && x.edit === ig.edit);
    assert.ok(ig.at > tt.at, "TikTok first for " + ig.edit);
  }
  const days = ps.filter((x) => x.account === TT).map((x) => x.day);
  assert.equal(new Set(days).size, days.length, "one a day");
  const again = await F.saveSettings(store, { account: TT, warming: { minMinutes: 6 } }, NOW, rand);
  assert.equal(again.replanned, undefined, "only a posting change re-plans");
});

/* 9 Dec 2026 (Luke: "i changed the posting frequency on the accounts and posting frequency is the same") */
test("a pace changed before re-planning existed is caught up on the next farm sync, once", async () => {
  seq = 91;
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  await F.autopost(store, { name: "edit-b", page: PAGE.id }, NOW, {}, rand);
  const tt = async () => (await F.overview(store, NOW)).schedule.filter((x) => x.kind === "post" && x.account === TT).map((x) => x.day).sort();
  const gap = (d) => F.daysBetween(d[0], d[1]);
  assert.ok(gap(await tt()) >= 7);
  /* the old way: the pace changed in the settings with no re-plan */
  const s = await store.get(F.SETTINGS, { type: "json" });
  for (const a of s.accounts) a.posting = { ...a.posting, everyDays: 2 };
  await store.setJSON(F.SETTINGS, s);
  await F.sync(store, posting(), NOW + 60000);
  const after = await tt();
  assert.ok(gap(after) >= 2 && gap(after) < 7, "every 2 days now: " + after);
  const before2 = JSON.stringify(after);
  await F.sync(store, posting(), NOW + 120000);
  assert.equal(JSON.stringify(await tt()), before2, "nothing moves again while the pace stays");
});

/* 9 Dec 2026 (Luke: "yes" to cancelling closing the gap) */
test("cancelling a post moves the niche's later posts up into the gap, TikTok still first", async () => {
  seq = 123;
  const store = await farmStore();
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  for (const n of ["edit-a", "edit-b", "edit-c"]) await F.autopost(store, { name: n, page: PAGE.id }, NOW, {}, rand);
  const posts = async () => (await F.overview(store, NOW)).schedule.filter((x) => x.kind === "post" && (x.status === "scheduled" || x.status === "needs_caption"));
  const before = await posts();
  const ttA = before.find((x) => x.account === TT && x.edit === "edit-a");
  const ttB = before.find((x) => x.account === TT && x.edit === "edit-b");
  const igB = before.find((x) => x.account === IG && x.edit === "edit-b");
  const out = await F.cancel(store, { item: ttA.id }, NOW, "Luke");
  assert.ok(Array.isArray(out.replanned) && out.replanned.length >= 1);
  const after = await posts();
  const ttB2 = after.find((x) => x.account === TT && x.edit === "edit-b"), igB2 = after.find((x) => x.account === IG && x.edit === "edit-b");
  assert.ok(ttB2.day < ttB.day, "edit-b's TikTok moved up: " + ttB.day + " -> " + ttB2.day);
  assert.ok(igB2.at > ttB2.at, "Instagram still after its TikTok");
  assert.ok(igB2.day <= igB.day);
  assert.equal(after.filter((x) => x.account === TT).length, 2);
});

/* 9 Dec 2026 (Luke: "an option to cancel the scheduled post - it should then ask if we want to delete the post or send
   it back to ready, if we delete the posts should reorganise and move backwards") */
test("Going out › Cancel: back to Ready or deleted, and the later posts move up; one already out only stops the rest", async () => {
  seq = 151;
  const store = await farmStore({ ready: ["edit-a", "edit-b", "edit-c", "edit-d"] });
  await onPhone(store);
  await F.sync(store, posting(), NOW);
  for (const n of ["edit-a", "edit-b", "edit-c", "edit-d"]) await F.autopost(store, { name: n, page: PAGE.id }, NOW, {}, rand);
  const waiting = async () => (await F.overview(store, NOW)).schedule.filter((x) => x.kind === "post" && (x.status === "scheduled" || x.status === "needs_caption"));
  const ttDay = async (edit) => (await waiting()).find((x) => x.account === TT && x.edit === edit).day;
  const bBefore = await ttDay("edit-b");
  /* back to Ready: its posts cancelled, the video ready again, the next one moves up */
  const r1 = await F.stopGoing(store, { name: "edit-a", then: "ready" }, NOW, "Luke");
  assert.equal(r1.cancelled, 2);
  assert.equal((await store.get("post/edit-a.json", { type: "json" })).state, "ready");
  assert.ok((await waiting()).every((x) => x.edit !== "edit-a"));
  assert.ok((await ttDay("edit-b")) < bBefore, "edit-b moved up into the gap");
  /* delete: gone from HQ for good */
  const cBefore = await ttDay("edit-c");
  await F.stopGoing(store, { name: "edit-b", then: "delete" }, NOW, "Luke");
  assert.equal(await store.get("post/edit-b.json", { type: "json" }), null);
  assert.ok((await ttDay("edit-c")) < cBefore, "edit-c moved up");
  assert.equal((await P.begin(store, { name: "edit-b", size: 10, sha256: "a".repeat(64) }, NOW)).state, "used", "never sent back by the Mac");
  /* out on TikTok already: back to Ready is refused, Stop the rest cancels Instagram only */
  const posts = await store.get(F.POSTS, { type: "json" });
  posts.items.find((x) => x.edit === "edit-d" && x.account === TT).status = "posted";
  await store.setJSON(F.POSTS, posts);
  await assert.rejects(F.stopGoing(store, { name: "edit-d", then: "ready" }, NOW, "Luke"), /already out on TikTok/);
  const r3 = await F.stopGoing(store, { name: "edit-d", then: "stop" }, NOW, "Luke");
  assert.equal(r3.cancelled, 1);
  assert.equal((await store.get("post/edit-d.json", { type: "json" })).state, "taken", "it stays for what is already out");
});

/* 9 Dec 2026 (Luke: "the female power wouldn't let me send it back to ready to post if i cancel this post") */
test("Going out › Cancel: a video taken by hand and said Saved goes back to Ready; Stop the rest takes a by-hand one out of Going out", async () => {
  const store = await farmStore({ ready: ["fp-a", "fp-b"] });
  for (const n of ["fp-a", "fp-b"]) {
    const r = await store.get("post/" + n + ".json", { type: "json" });
    Object.assign(r, { state: "confirming", confirmUntil: NOW + 60000, taken: { page: PAGE.id, pageName: "x", by: "Luke", at: NOW - 3600000, platforms: ["tiktok"] } });
    await store.setJSON("post/" + n + ".json", r);
  }
  const back = await F.stopGoing(store, { name: "fp-a", then: "ready" }, NOW, "Luke");
  assert.equal(back.cancelled, 0);
  const a = await store.get("post/fp-a.json", { type: "json" });
  assert.equal(a.state, "ready");
  assert.equal(a.taken, undefined);
  await F.stopGoing(store, { name: "fp-b", then: "stop" }, NOW, "Luke");
  const b = await store.get("post/fp-b.json", { type: "json" });
  assert.equal(b.checked.stopped, true, "it leaves Going out");
  assert.ok(P.isChecked(b));
});

/* Whole-video calendar changes. All stores and phone identities are local fixtures. */
const calDay="2026-12-10";
async function calSetup(){
  const s=await farmStore();await onPhone(s);await F.sync(s,posting(),NOW);return s;
}
async function book(s,edit,day){
  const b={op:"add",edit,accounts:[IG,TT],day};
  const p=await F.calendar(s,b,NOW);
  assert.equal(p.ok,true,JSON.stringify(p));
  const result=await F.calendar(s,{...b,rev:p.rev},NOW+1000,true);
  assert.equal(result.applied,true,JSON.stringify(result));
  return result;
}
const stored=async s=>(await s.get(F.POSTS,{type:"json"}))?.items||[];
test("Calendar preview takes nothing, replacement moves existing IDs together and requires a fresh confirmation",async()=>{
  const s=await calSetup();
  await book(s,"edit-a",calDay);
  const old=await stored(s);assert.equal(old.length,2);
  const b={op:"add",edit:"edit-b",accounts:[TT,IG],day:calDay,coverSec:2.5};
  const p=await F.calendar(s,b,NOW);
  assert.equal(p.refusal?.code,"occupied",JSON.stringify(p));assert.equal(p.displaced[0].autoDay,"2026-12-17");
  assert.deepEqual(await stored(s),old);
  assert.equal((await s.get("post/edit-b.json",{type:"json"})).state,"ready");
  const swap={...b,op:"replace",out:"edit-a",then:"auto"};
  const q=await F.calendar(s,swap,NOW);
  assert.equal(q.changes.length,4,JSON.stringify(q));assert.equal(q.applied,false);
  const manual={...swap,then:"day",thenDay:"2027-01-21"};
  const r=await F.calendar(s,manual,NOW);
  assert.equal(r.changes[2].to.day,manual.thenDay);
  assert.equal((await F.calendar(s,{...manual,rev:q.rev},NOW,true)).stale,true);
  const done=await F.calendar(s,{...manual,rev:r.rev},NOW+1000,true);
  assert.equal(done.applied,true);assert.deepEqual(done.changes,r.changes);
  const after=await stored(s);assert.equal(after.length,4);
  for(const item of old)assert.equal(after.find(x=>x.id===item.id).day,manual.thenDay);
  assert.equal(after[2].coverSec,2.5);assert.equal(after[2].status,"needs_caption");
  for(const i of [0,2]){assert.equal(after[i].platform,"tiktok");assert.ok(after[i+1].at-after[i].at>=F.SPACING_MS);}
  assert.equal((await F.calendar(s,{...manual,rev:r.rev},NOW+2000,true)).applied,false);
  await F.replanNiche(s,TT,NOW+60000);assert.deepEqual(await stored(s),after);
});
test("Calendar swaps, moves and phone refresh keep the original file, caption, post ID and spacing",async()=>{
  const s=await calSetup();await book(s,"edit-a",calDay);await book(s,"edit-b","2026-12-17");
  const rows=await stored(s);for(const r of rows){r.caption="Text "+r.edit;r.status="scheduled";}
  await s.setJSON(F.POSTS,{items:rows});
  const b={op:"swap",edit:"edit-a",other:"edit-b",day:"2026-12-17"};
  const p=await F.calendar(s,b,NOW);
  assert.ok(p.ok,JSON.stringify(p));
  const res=await F.calendar(s,{...b,rev:p.rev},NOW+4000,true);assert.ok(res.applied);
  for(const r of await stored(s)){
    assert.equal(r.day,r.edit==="edit-a"?b.day:calDay);assert.equal(r.caption,"Text "+r.edit);
    assert.ok(rows.some(x=>x.id===r.id&&x.account===r.account&&x.edit===r.edit));
  }
  const move={op:"move",edit:"edit-a",day:"2027-01-22"};
  const plan=await F.calendar(s,move,NOW+5000);
  assert.equal((await F.calendar(s,{...move,rev:plan.rev},NOW+6000,true)).applied,true);
  const response=await F.sync(s,posting({schedule:rows.map(r=>({...r,kind:"post"}))}),NOW+7000);
  const current=await stored(s);assert.equal(response.posts.length,4);
  for(const p of response.posts)assert.equal(p.at,current.find(x=>x.id===p.item).at);
});
test("Calendar refuses started siblings, imminent posts, independent Shorts and stale changes",async()=>{
  const s=await calSetup();await book(s,"edit-a",calDay);
  const old=await stored(s);
  const b={op:"move",edit:"edit-a",day:"2026-12-18"};
  const plan=await F.calendar(s,b,NOW);
  for(const patch of [{status:"in_progress"},{postUrl:"https://example.test/a"},{status:"posted"},{at:NOW+MIN},{postNow:true},{status:"failed"}]){
    const items=[old[0],{...old[1],...patch}];await s.setJSON(F.POSTS,{items});
    const result=await F.calendar(s,{...b,rev:plan.rev},NOW,true);
    assert.equal(result.applied,false);assert.equal(result.refusal.code,"locked");assert.deepEqual(await stored(s),items);
  }
  await s.setJSON(F.POSTS,{items:[old[0],{...old[1],caption:"changed"}]});
  const stale=await F.calendar(s,{...b,rev:plan.rev},NOW,true);
  assert.ok(stale.stale&&stale.ok&&!stale.applied&&stale.rev!==plan.rev);
  await s.setJSON("banks/ytreleases.json",{items:[{edit:"edit-a",page:PAGE.id,claimedAt:NOW}]});
  assert.equal((await F.calendar(s,b,NOW)).refusal.code,"locked");
});
test("Owner calendar API checks origin, sample, reserved media, stale revisions and dates",async()=>{
  const store=await calSetup();
  const body={op:"add",edit:"edit-a",accounts:[TT,IG],day:calDay};
  const plan="/api/edits/calendar/plan",apply="/api/edits/calendar/apply";
  const send=(path,input=body,opts={})=>call(path,{store,method:"POST",body:input,...opts});
  assert.equal((await send(plan,body,{cookie:false})).s,401);
  assert.equal((await send(apply,body,{headers:{origin:"https://example.test"}})).s,403);
  assert.equal((await send(apply+"?sample=1")).j.sample,true);
  for(const day of ["2026-13-44","2027-02-29","2026-12-07"])assert.equal((await send(plan,{...body,day})).j.ok,false);
  assert.equal((await send(plan,{...body,accounts:["youtube:test"]})).j.ok,false);
  const p=await send(plan);
  assert.equal(p.s,200,JSON.stringify(p.j));assert.ok(p.j.rev);assert.equal((await send(apply)).s,409);
  assert.deepEqual(await stored(store),[]);
  assert.equal((await send(apply,{...body,rev:p.j.rev})).j.applied,true);
});

test("Calendar handles two different edits on one day and a late first app without splitting their routes",async()=>{
  const s=await calSetup();
  for(const account of [TT,IG])await F.saveSettings(s,{account,posting:{everyDays:1,maxPerDay:1,perDayFirst10:1,perDayAfter:1}},NOW);
  await book(s,"edit-a",calDay);await book(s,"edit-b","2026-12-11");
  const rows=await stored(s);
  for(const [i,t] of ["10T23:19","11T09:00","11T23:22","12T10:00"].entries()){
    rows[i].at=Date.parse("2026-12-"+t+":00Z");rows[i].day=F.dayOf(rows[i].at,"Europe/Dublin");
  }
  await s.setJSON(F.POSTS,{items:rows});
  const b={op:"add",edit:"edit-c",day:calDay,accounts:[TT,IG]};
  const late=await F.calendar(s,b,NOW);
  assert.equal(late.displaced[0].edit,"edit-a");
  b.day="2026-12-11";
  const all=await F.calendar(s,b,NOW);
  assert.deepEqual(all.displaced[0].choices,["auto"]);assert.equal(all.displaced[0].edit,"@day");
  const a={...b,op:"replace",out:"@day",then:"auto"};
  const q=await F.calendar(s,a,NOW);
  assert.equal(q.changes.length,6);
  assert.equal((await F.calendar(s,{...a,rev:q.rev},NOW+500,true)).applied,true);
  const updated=await stored(s);
  assert.equal(new Set(updated.map(x=>x.id)).size,6);
  for(const name of ["edit-a","edit-b","edit-c"]){
    const [tt,ig]=updated.filter(x=>x.edit===name);
    assert.equal(tt.day,ig.day);assert.ok(ig.at>=tt.at+F.SPACING_MS);
  }
  const dup=updated.map(x=>({...x}));dup[1].id=dup[0].id;
  await s.setJSON(F.POSTS,{items:dup});
  assert.equal((await F.calendar(s,{op:"move",edit:dup[0].edit,day:"2027-01-21"},NOW)).refusal.code,"locked");
});

/* 15 Dec 2026: several waiting videos moved under one confirmation (op "batch"). Fixtures as above. */
test("Calendar batch: moves in order under one write, keeps ids, files and captions, and one refusal refuses all",async()=>{
  const s=await calSetup();
  await book(s,"edit-a",calDay);await book(s,"edit-b","2026-12-17");await book(s,"edit-c","2026-12-24");
  const rows=await stored(s);for(const r of rows){r.caption="Text "+r.edit;r.status="scheduled";}
  await s.setJSON(F.POSTS,{items:rows});
  const before=await stored(s);
  /* a taken day is never resolved inside a batch: the video is named and nothing is planned */
  const taken={op:"batch",moves:[{edit:"edit-a",day:"2026-12-17"},{edit:"edit-b",day:"2027-01-21"}]};
  const no=await F.calendar(s,taken,NOW);
  assert.equal(no.ok,false);assert.equal(no.refusal.code,"occupied");assert.match(no.summary,/taken/);assert.equal(no.failed,"edit-a");
  assert.deepEqual(no.changes,[]);assert.equal(no.rev,"");
  /* the same two moves in the other order fit: the earlier move frees the day */
  const b={op:"batch",moves:[{edit:"edit-b",day:"2027-01-21"},{edit:"edit-a",day:"2026-12-17"}]};
  const p=await F.calendar(s,b,NOW);
  assert.equal(p.ok,true,JSON.stringify(p));assert.equal(p.changes.length,4);assert.equal(p.applied,false);
  assert.ok(p.changes.every(c=>c.kind==="move"&&c.from&&c.to));
  assert.deepEqual(await stored(s),before,"a preview writes nothing");
  assert.equal((await F.calendar(s,{...b,rev:"x"},NOW,true)).stale,true);
  assert.deepEqual(await stored(s),before,"a wrong rev writes nothing");
  const done=await F.calendar(s,{...b,rev:p.rev},NOW+1000,true);
  assert.equal(done.applied,true,JSON.stringify(done));assert.deepEqual(done.changes,p.changes);
  const after=await stored(s);
  assert.equal(after.length,before.length,"no booking is added, cancelled or dropped");
  for(const r of after){
    const was=before.find(x=>x.id===r.id);
    assert.ok(was&&was.edit===r.edit&&was.account===r.account&&r.caption==="Text "+r.edit&&r.status==="scheduled");
    assert.equal(r.day,r.edit==="edit-a"?"2026-12-17":r.edit==="edit-b"?"2027-01-21":"2026-12-24");
  }
  for(const n of ["edit-a","edit-b","edit-c"])assert.equal((await s.get("post/"+n+".json",{type:"json"})).state,"taken","the Library copy is untouched");
  /* the approved rev is spent */
  const again=await F.calendar(s,{...b,rev:p.rev},NOW+2000,true);
  assert.equal(again.applied,false);assert.equal(again.stale,true);
  assert.deepEqual(await stored(s),after);
});
test("Calendar batch: request shape, single-move protections and a change between preview and confirm",async()=>{
  const s=await calSetup();
  await book(s,"edit-a",calDay);await book(s,"edit-b","2026-12-17");
  const bad=async moves=>(await F.calendar(s,{op:"batch",moves},NOW)).refusal?.code;
  assert.equal(await bad([{edit:"edit-a",day:"2027-01-07"}]),"request","one video is a plain move");
  assert.equal(await bad([{edit:"edit-a",day:"2027-01-07"},{edit:"edit-a",day:"2027-01-14"}]),"request","the same video twice");
  assert.equal(await bad(Array.from({length:F.BATCH_MAX+1},(_,i)=>({edit:"edit-"+i,day:"2027-01-07"}))),"request");
  assert.equal(await bad([{edit:"../x",day:"2027-01-07"},{edit:"edit-b",day:"2027-01-14"}]),"request");
  assert.equal(await bad([{edit:"edit-a",day:"2020-01-07"},{edit:"edit-b",day:"2027-01-14"}]),"date","a past day");
  assert.equal(await bad([{edit:"edit-a",day:calDay},{edit:"edit-b",day:"2027-01-14"}]),"same-day");
  assert.equal(await bad([{edit:"edit-a",day:"2027-01-07"},{edit:"edit-zz",day:"2027-01-14"}]),"locked","a video with no booking");
  /* too close together for the accounts' pace: the second move is refused, so is the first */
  assert.equal(await bad([{edit:"edit-a",day:"2027-01-07"},{edit:"edit-b",day:"2027-01-08"}]),"pace");
  const b={op:"batch",moves:[{edit:"edit-a",day:"2027-01-07"},{edit:"edit-b",day:"2027-01-14"}]};
  const p=await F.calendar(s,b,NOW);assert.equal(p.ok,true,JSON.stringify(p));
  /* one of the videos starts on the phone before the confirmation lands */
  const rows=await stored(s);rows.find(r=>r.edit==="edit-b").status="in_progress";
  await s.setJSON(F.POSTS,{items:rows});
  const late=await F.calendar(s,{...b,rev:p.rev},NOW+1000,true);
  assert.equal(late.applied,false);assert.equal(late.stale,true);assert.equal(late.refusal.code,"locked");
  assert.deepEqual(await stored(s),rows,"neither video moved");
});
test("Calendar batch: owner only over the route, and the sample never writes",async()=>{
  const s=await calSetup();
  await book(s,"edit-a",calDay);await book(s,"edit-b","2026-12-17");
  const before=await stored(s);
  const body={op:"batch",moves:[{edit:"edit-a",day:"2027-01-07"},{edit:"edit-b",day:"2027-01-14"}]};
  const plan=await call("/api/edits/calendar/plan",{method:"POST",body,store:s});
  assert.equal((await call("/api/edits/calendar/plan",{method:"POST",body,store:s,cookie:false})).s,401);
  assert.equal(plan.s,200);assert.equal(plan.j.ok,true,JSON.stringify(plan.j));
  const stale=await call("/api/edits/calendar/apply",{method:"POST",body:{...body,rev:"nope"},store:s});
  assert.equal(stale.s,409);
  const noOrigin=await call("/api/edits/calendar/apply",{method:"POST",body:{...body,rev:plan.j.rev},store:s,headers:{origin:"https://example.com"}});
  assert.ok(noOrigin.s===403);
  const sample=await call("/api/edits/calendar/apply?sample=1",{method:"POST",body:{...body,rev:plan.j.rev},store:s});
  assert.ok(sample.j.sample===true&&!sample.j.applied);
  assert.deepEqual(await stored(s),before);
  const ok=await call("/api/edits/calendar/apply",{method:"POST",body:{...body,rev:plan.j.rev},store:s});
  assert.equal(ok.s,200);assert.equal(ok.j.applied,true);
});
