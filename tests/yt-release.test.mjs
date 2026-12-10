/* 10 Dec 2026 (Luke approved): HQ pushes Laura each fan-page video when it is due, instead of her checking 12 times a day.
   The release clock (about 30 minutes after TikTok and Instagram, ±10 min, 30 min apart across every channel, 08:00–23:30
   Irish time, 3 a day per channel), the one push and the one re-push, the red note to Luke, and the per-bot Desk push
   key (Bearer + HMAC, never shown back). Every page, handle, address and key here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import * as S from "../netlify/lib/staff.mjs";
import * as C from "../netlify/lib/action-cards.mjs";
import { pingBody, pingHeaders, signBody } from "../netlify/lib/desk-push.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as R from "../netlify/lib/yt-release.mjs";
import * as LA from "../netlify/lib/laura.mjs";
import { POSTS } from "../netlify/lib/farm.mjs";

const MIN = 60000, H = 3600000;
const NOW = Date.parse("2026-12-08T12:00:00Z"); /* 12:00 in Ireland (winter, GMT) */
const KEY = "made-up-hook-key";
const HOOK = "https://example.com/routine/made-up-path";
const hmac = (key, raw) => "sha256=" + createHmac("sha256", key).update(raw).digest("hex");

const page = (id, yt) => ({ id, family: "movie", styles: ["movie"], name: "Made Up " + id, tiktok: id + "tt", instagram: id + "ig", youtube: yt, warming: [], runBy: "Luke", retired: false,
  access: { youtube: { state: "ok", by: "Laura", at: 1, handle: yt } } });
const ed = (n) => "touchme__movie-dialogue__r" + n;
const rec = (name, pageId, at) => ({ name, state: "taken", size: 6, chunks: 1, sha256: "a".repeat(64), song: "touchme", style: "movie-dialogue", film: "a-made-up-film-2004", line: "A Made Up Film (2004)", presetId: null, readyAt: at - 10 * H, fileName: "VID_20261207_100000.mp4",
  taken: { page: pageId, pageName: "Made Up " + pageId, family: "movie", by: "Farm", at, platforms: ["tiktok", "instagram", "youtube"] } });

/* n edits, posted on TikTok and Instagram well before `at`, spread over one or more pages (round robin) */
async function ready(n, pages, at = NOW) {
  const s = memoryDesk();
  const ps = pages.map((p, i) => page(p.id, p.yt));
  await s.setJSON(B.PAGES_KEY, ps);
  await s.setJSON(B.PRESETS_KEY, []);
  const items = [];
  for (let i = 1; i <= n; i++) {
    const p = ps[(i - 1) % ps.length];
    const took = at - (6 + i) * H;
    await s.setJSON("post/" + ed(i) + ".json", rec(ed(i), p.id, took));
    for (const pl of ["tiktok", "instagram"]) {
      items.push({ id: "fp" + i + pl, edit: ed(i), page: p.id, account: pl + ":" + p[pl], platform: pl, kind: "post", status: "posted", at: took + H, ranAt: took + H,
        caption: "A made up line. #movieedits", postUrl: "https://www.tiktok.com/@" + p.tiktok + "/video/" + i });
    }
  }
  await s.setJSON(POSTS, { items });
  return s;
}
const one = (at) => ready(1, [{ id: "pgmade0001", yt: "made-up-yt" }], at);
const hook = (d, key = KEY) => C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: HOOK, ...(key ? { key } : {}) } });
const items = (s) => R.readReleases(s);

/* ---------- the clock (pure) ---------- */
test("about 30 minutes after it is ready, give or take 10 minutes, on the minute", () => {
  const readyAt = R.ieAt("2026-12-08", "12:00");
  const at = (rand) => R.releaseAt({ readyAt, rand, taken: [], channel: [] });
  assert.equal(at(() => 0.5) - readyAt, 30 * MIN);
  assert.equal(at(() => 0) - readyAt, 20 * MIN);
  assert.equal(at(() => 1) - readyAt, 40 * MIN);
  for (const x of [0, 0.2, 0.5, 0.8, 1]) {
    const d = at(() => x) - readyAt;
    assert.ok(d >= 20 * MIN && d <= 40 * MIN, d);
    assert.equal(at(() => x) % MIN, 0);
  }
});

test("30 minutes between any two releases, across channels; exactly 30 stays, 29 moves", () => {
  const first = R.ieAt("2026-12-08", "12:00");
  const t1 = R.releaseAt({ readyAt: first - 30 * MIN, rand: () => 0.5, taken: [], channel: [] });
  assert.equal(t1, first);
  const beside = R.releaseAt({ readyAt: first - MIN, rand: () => 0.5, taken: [t1], channel: [] });
  assert.equal(beside, t1 + 30 * MIN, "29 minutes is too close, so it moves to 30 after the other one");
  const exact = R.releaseAt({ readyAt: first - 30 * MIN, rand: () => 0.5, taken: [first - 30 * MIN], channel: [] });
  assert.equal(exact, first, "exactly 30 minutes apart is allowed");
  let taken = [];
  for (let i = 0; i < 5; i++) taken.push(R.releaseAt({ readyAt: first - 30 * MIN, rand: () => 0.5, taken, channel: [] }));
  for (let i = 1; i < taken.length; i++) assert.ok(taken[i] - taken[i - 1] >= 30 * MIN);
});

test("only 08:00 to 23:30 Irish time: 23:30 stays, 23:31 and anything before 08:00 roll to a morning minute", () => {
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "23:30")), true);
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "23:31")), false);
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "07:59")), false);
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "08:00")), true);
  const stays = R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:00"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(stays, R.ieAt("2026-12-08", "23:30"));
  const late = R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:01"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(R.ieDay(late), "2026-12-09");
  assert.equal(R.ieHm(late), "08:30");
  const early = R.releaseAt({ readyAt: R.ieAt("2026-12-08", "06:10"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(R.ieDay(early), "2026-12-08", "before 08:00 rolls to the same morning");
  assert.equal(R.ieHm(early), "08:30");
  /* rand 0 is 10 minutes early, so 23:00 would land at 23:20 and stay; 23:15 still misses the window */
  assert.equal(R.ieHm(R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:15"), rand: () => 0, taken: [], channel: [] })), "08:00");
  assert.equal(R.ieHm(R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:15"), rand: () => 0.999, taken: [], channel: [] })), "08:59");
});

test("summer time: an Irish evening that misses 23:30 lands at 08:30 Irish the next morning", () => {
  assert.equal(R.ieAt("2026-07-15", "12:00"), Date.parse("2026-07-15T11:00:00Z"), "Ireland is an hour ahead in July");
  assert.equal(R.ieAt("2026-12-08", "12:00"), Date.parse("2026-12-08T12:00:00Z"), "and on GMT in December");
  const late = R.releaseAt({ readyAt: R.ieAt("2026-07-15", "23:10"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(late, Date.parse("2026-07-16T07:30:00Z"));
  assert.equal(R.ieDay(late) + " " + R.ieHm(late), "2026-07-16 08:30");
});

test("3 a day on one channel: the fourth goes to the next morning; another channel is not blocked by it", () => {
  const readyAt = R.ieAt("2026-12-08", "12:00");
  const mine = [];
  for (let i = 0; i < 4; i++) mine.push(R.releaseAt({ readyAt, rand: () => 0.5, taken: mine, channel: mine }));
  assert.deepEqual(mine.slice(0, 3).map(R.ieDay), ["2026-12-08", "2026-12-08", "2026-12-08"]);
  assert.equal(R.ieDay(mine[3]) + " " + R.ieHm(mine[3]), "2026-12-09 08:30");
  const other = R.releaseAt({ readyAt, rand: () => 0.5, taken: mine, channel: [] });
  assert.equal(R.ieDay(other), "2026-12-08", "the other channel still has its 3");
  assert.ok(mine.every((t) => Math.abs(t - other) >= 30 * MIN));
});

test("the next step: one push, one re-push 30 minutes later, then red", () => {
  const x = { releaseAt: NOW, pushes: [] };
  assert.equal(R.nextStep(x, NOW - MIN), "wait");
  assert.equal(R.nextStep(x, NOW), "push");
  x.pushes.push({ at: NOW });
  assert.equal(R.nextStep(x, NOW + 29 * MIN), "wait");
  assert.equal(R.nextStep(x, NOW + 30 * MIN), "repush");
  x.pushes.push({ at: NOW + 30 * MIN });
  assert.equal(R.nextStep(x, NOW + 59 * MIN), "wait");
  assert.equal(R.nextStep(x, NOW + 60 * MIN), "red");
  assert.equal(R.nextStep({ ...x, doneAt: NOW }, NOW + 60 * MIN), "none");
  assert.equal(R.nextStep({ ...x, redAt: NOW }, NOW + 90 * MIN), "none");
});

test("an old finished release is forgotten after 7 days", () => {
  const l = [{ edit: "a", page: "p", doneAt: NOW - 8 * 86400000 }, { edit: "b", page: "p", redAt: NOW - 86400000 }, { edit: "c", page: "p", releaseAt: NOW }];
  R.forget(l, NOW);
  assert.deepEqual(l.map((x) => x.edit), ["b", "c"]);
});

/* ---------- the job ---------- */
test("a ready edit is pushed once its release time passes: Bearer, the signature and the video, and not before", async () => {
  const s = await one(NOW);
  const d = memoryDesk();
  await hook(d);
  const sent = [];
  const fetch = async (url, init) => { sent.push({ url, init }); return { status: 204 }; };
  const early = await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(early.planned, 1);
  assert.equal(early.pushed, 0);
  assert.equal(sent.length, 0);
  const rel = (await items(s))[0];
  assert.equal(R.ieHm(rel.releaseAt), "09:15"); /* planned at 09:00, ready counted from 08:45, plus 30 minutes */
  const before = await U.uploadQueue(s, rel.releaseAt - MIN, { bot: "Laura", secret: "made-up-admin-key-for-tests" });
  assert.deepEqual(before.groups[0].waiting_for_you, []);
  assert.match(before.groups[0].coming_up, /the next at 09:15/);
  const go = await U.releaseTick(s, d, rel.releaseAt, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(go.pushed, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, HOOK);
  assert.equal(sent[0].init.method, "POST");
  assert.equal(sent[0].init.redirect, "manual");
  const raw = sent[0].init.body;
  assert.equal(sent[0].init.headers["content-type"], "application/json");
  assert.equal(sent[0].init.headers.authorization, "Bearer " + KEY);
  assert.equal(sent[0].init.headers["x-hub-signature-256"], hmac(KEY, raw));
  assert.equal(signBody(KEY, raw), hmac(KEY, raw));
  const body = JSON.parse(raw);
  assert.equal(body.desk, "badscandal");
  assert.equal(body.kind, "upload");
  assert.equal(body.bot, "Laura");
  assert.equal(body.id, rel.id);
  assert.equal(body.at, new Date(rel.releaseAt).toISOString());
  assert.equal(body.edit, ed(1));
  assert.equal(body.channel, "@made-up-yt");
  assert.equal(body.attempt, 1);
  assert.equal(body.title_source, "A made up line. #movieedits");
  assert.match(body.next, /upload_queue/);
  assert.match(body.next, /upload_done/);
  assert.equal(JSON.stringify(body).includes(KEY), false);
  const q = await U.uploadQueue(s, rel.releaseAt + MIN, { bot: "Laura", secret: "made-up-admin-key-for-tests", push: rel.id });
  assert.equal(q.groups[0].waiting_for_you[0].upload, "now");
  assert.equal(q.groups[0].waiting_for_you[0].released, "09:15");
  assert.match(q.push, /Got it: push .+ answered/);
  assert.ok((await items(s))[0].ackAt, "opening the queue answers the push");
  const info = R.pushInfo(await items(s), [], "pgmade0001", rel.releaseAt + 40 * MIN);
  assert.equal(info.late, 0, "an answered push is not a late one");
  assert.equal(LA.lauraLight(page("pgmade0001", "made-up-yt"), info, rel.releaseAt + 40 * MIN).tone, "ok");
});

test("no upload within 30 minutes: one more push; still nothing 30 minutes later: red, and Luke is told once", async () => {
  const s = await one(NOW);
  const d = memoryDesk();
  await hook(d);
  let n = 0;
  const fetch = async () => { n++; return { status: 204 }; };
  await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5, fetchImpl: fetch });
  const rel = (await items(s))[0];
  await U.releaseTick(s, d, rel.releaseAt, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal((await U.releaseTick(s, d, rel.releaseAt + 29 * MIN, { rand: () => 0.5, fetchImpl: fetch })).repushed, 0);
  assert.equal((await U.releaseTick(s, d, rel.releaseAt + 30 * MIN, { rand: () => 0.5, fetchImpl: fetch })).repushed, 1);
  assert.equal(n, 2);
  assert.equal((await items(s))[0].pushes[1].sent, true);
  const red = await U.releaseTick(s, d, rel.releaseAt + 60 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(red.red, 1);
  assert.equal(red.told, true);
  assert.equal(n, 2, "red is a note to Luke, not a third push");
  const msgs = (await S.listMessages(d, rel.releaseAt + 60 * MIN)).filter((m) => m.from === "HQ" && m.to === "Luke");
  assert.equal(msgs.length, 1);
  assert.match(msgs[0].text, /YouTube is red/);
  assert.match(msgs[0].text, /no upload after two pushes/);
  assert.equal(msgs[0].needs, "action");
  const again = await U.releaseTick(s, d, rel.releaseAt + 70 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(again.red, 0);
  assert.equal((await S.listMessages(d, rel.releaseAt + 70 * MIN)).filter((m) => m.from === "HQ").length, 1, "Luke is told once");
  const late = R.pushInfo(await items(s), [], "pgmade0001", rel.releaseAt + 70 * MIN);
  assert.equal(LA.lauraLight(page("pgmade0001", "made-up-yt"), late, rel.releaseAt + 70 * MIN).tone, "bad");
});

test("an unanswered push is amber; upload_done stops the re-push", async () => {
  const s = await one(NOW);
  const d = memoryDesk();
  await hook(d);
  const fetch = async () => ({ status: 204 });
  await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5, fetchImpl: fetch });
  const rel = (await items(s))[0];
  await U.releaseTick(s, d, rel.releaseAt, { rand: () => 0.5, fetchImpl: fetch });
  const late = R.pushInfo(await items(s), [], "pgmade0001", rel.releaseAt + 40 * MIN);
  assert.equal(late.late, rel.releaseAt);
  assert.match(LA.lauraLight(page("pgmade0001", "made-up-yt"), late, rel.releaseAt + 40 * MIN).text, /hasn't answered HQ's push from 09:15/);
  await U.uploadDone(s, rel.releaseAt + 10 * MIN, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/madeUp00001" });
  const after = await U.releaseTick(s, d, rel.releaseAt + 40 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(after.repushed, 0);
  assert.equal(after.done, 1);
  const q = await U.uploadQueue(s, rel.releaseAt + 41 * MIN, { bot: "Laura", secret: "x", push: rel.id });
  assert.match(q.push, /settled already/);
  assert.equal(q.groups[0].waiting_for_you.length, 0);
});

test("a failed upload is pushed again later; a second failure is red", async () => {
  const s = await one(NOW);
  const d = memoryDesk();
  await hook(d);
  const fetch = async () => ({ status: 204 });
  await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5, fetchImpl: fetch });
  const rel = (await items(s))[0];
  await U.releaseTick(s, d, rel.releaseAt, { rand: () => 0.5, fetchImpl: fetch });
  await U.uploadDone(s, rel.releaseAt + 5 * MIN, { bot: "Laura", edit: ed(1), result: "failed", note: "Studio said processing failed" });
  const moved = await U.releaseTick(s, d, rel.releaseAt + 6 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(moved.red, 0);
  const again = (await items(s))[0];
  assert.ok(again.releaseAt > rel.releaseAt + 6 * MIN, "it gets a new time");
  assert.deepEqual(again.pushes, []);
  await U.releaseTick(s, d, again.releaseAt, { rand: () => 0.5, fetchImpl: fetch });
  await U.uploadDone(s, again.releaseAt + MIN, { bot: "Laura", edit: ed(1), result: "failed", note: "Studio said no again" });
  const red = await U.releaseTick(s, d, again.releaseAt + 2 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(red.told, true);
  const msg = (await S.listMessages(d, again.releaseAt + 2 * MIN)).find((m) => m.from === "HQ");
  assert.match(msg.text, /couldn't upload it twice/);
  assert.match(msg.text, /Studio said no again/);
});

test("no Desk push address: nothing is sent, and the red note says so", async () => {
  const s = await one(NOW);
  const d = memoryDesk();
  let n = 0;
  const fetch = async () => { n++; return { status: 204 }; };
  await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5, fetchImpl: fetch });
  const rel = (await items(s))[0];
  await U.releaseTick(s, d, rel.releaseAt, { rand: () => 0.5, fetchImpl: fetch });
  assert.equal(n, 0);
  assert.equal((await items(s))[0].pushes[0].error, "off");
  await U.releaseTick(s, d, rel.releaseAt + 30 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  await U.releaseTick(s, d, rel.releaseAt + 60 * MIN, { rand: () => 0.5, fetchImpl: fetch });
  const msg = (await S.listMessages(d, rel.releaseAt + 60 * MIN)).find((m) => m.from === "HQ");
  assert.match(msg.text, /Desk push address isn't saved/);
});

test("a paused channel is not planned, and one paused after planning is not pushed", async () => {
  const s = await one(NOW);
  const d = memoryDesk();
  await U.reportIssue(s, NOW - 4 * H, { bot: "Laura", page: "pgmade0001", type: "lost_access", note: "The channel asks for a new sign-in" });
  assert.equal((await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5 })).planned, 0);
  const s2 = await one(NOW);
  await U.releaseTick(s2, d, NOW - 3 * H, { rand: () => 0.5 });
  const rel = (await items(s2))[0];
  await U.reportIssue(s2, rel.releaseAt - H, { bot: "Laura", page: "pgmade0001", type: "lost_access", note: "The channel asks for a new sign-in" });
  let n = 0;
  const go = await U.releaseTick(s2, d, rel.releaseAt, { rand: () => 0.5, fetchImpl: async () => { n++; return { status: 204 }; } });
  assert.equal(go.pushed, 0);
  assert.equal(n, 0);
});

test("two channels land 30 minutes apart, a fourth on one channel waits for the morning, and an upload already out holds the gap", async () => {
  const s = await ready(2, [{ id: "pgmade0001", yt: "made-up-yt" }, { id: "pgmade0002", yt: "made-up-yt-2" }], NOW);
  const d = memoryDesk();
  await U.releaseTick(s, d, NOW - 3 * H, { rand: () => 0.5 });
  const got = await items(s);
  assert.equal(got.length, 2);
  assert.notEqual(got[0].id, got[1].id);
  assert.equal(Math.abs(got[0].releaseAt - got[1].releaseAt), 30 * MIN);
  const four = await ready(4, [{ id: "pgmade0001", yt: "made-up-yt" }], NOW);
  await four.setJSON(U.uploadsKey("2026-12"), [{ edit: "touchme__movie-dialogue__old1", page: "pgother9999", platform: "youtube", bot: "Laura", at: R.ieAt("2026-12-08", "09:30"), result: "uploaded", url: "https://www.youtube.com/shorts/madeUpOld1" }]);
  await U.releaseTick(four, d, NOW - 3 * H, { rand: () => 0.5 });
  const times = (await items(four)).map((x) => x.releaseAt).sort((a, b) => a - b);
  assert.equal(times.length, 4);
  assert.equal(R.ieHm(times[0]), "10:00", "09:15 was 15 minutes before the 09:30 upload, so it moved to 10:00");
  for (let i = 1; i < 3; i++) assert.ok(times[i] - times[i - 1] >= 30 * MIN);
  assert.equal(R.ieDay(times[3]) + " " + R.ieHm(times[3]), "2026-12-09 08:30");
  assert.equal(new Set(times.map(R.ieDay).filter((x) => x === "2026-12-08")).size, 1);
  assert.equal(times.filter((t) => R.ieDay(t) === "2026-12-08").length, 3);
});

/* ---------- the key ---------- */
test("the Desk push key is saved beside the address, sent as Bearer, and never given back", async () => {
  const d = memoryDesk();
  await assert.rejects(C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: HOOK, key: "short" } }), /too short/);
  await assert.rejects(C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: HOOK, key: "made up key 1234" } }), /spaces/);
  await assert.rejects(C.setAuto(d, NOW, { by: "Forge", webhook: { bot: "Laura", url: HOOK, key: KEY } }), /Only Luke/);
  await C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: HOOK, key: "Bearer " + KEY } });
  const stored = await C.getAuto(d);
  assert.equal(stored.webhooks.Laura.key, KEY, "a pasted Bearer prefix is not part of the key");
  assert.equal(stored.webhooks.Laura.url, HOOK);
  const pub = C.autoPublic(stored, S.DEFAULT_ROSTER);
  const row = pub.webhooks.find((w) => w.bot === "Laura");
  assert.equal(row.keyOn, true);
  assert.equal(row.on, true);
  assert.equal(JSON.stringify(pub).includes(KEY), false);
  assert.equal(JSON.stringify(pub).includes("made-up-path"), false);
  await C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: "", key: "made-up-key-2" } });
  assert.equal((await C.getAuto(d)).webhooks.Laura.url, HOOK, "a key alone replaces the key");
  assert.equal((await C.getAuto(d)).webhooks.Laura.key, "made-up-key-2");
  await C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: "https://example.com/routine/made-up-new" } });
  assert.equal((await C.getAuto(d)).webhooks.Laura.key, "made-up-key-2", "a new address keeps the key");
  await C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: "" } });
  assert.equal((await C.getAuto(d)).webhooks.Laura, undefined);
  assert.equal(C.autoPublic(await C.getAuto(d), S.DEFAULT_ROSTER).webhooks.find((w) => w.bot === "Laura").keyOn, false);
  await assert.rejects(C.setAuto(d, NOW, { by: "Luke", webhook: { bot: "Laura", url: "", key: KEY } }), /https address first/);
  const headers = pingHeaders(KEY, "{\"a\":1}");
  assert.equal(headers["content-type"], "application/json");
  assert.equal(headers.authorization, "Bearer " + KEY);
  assert.equal(pingHeaders("", "{}").authorization, undefined, "no key, no header");
  const body = pingBody({ bot: "Laura", kind: "upload", id: "y1", at: "2026-12-08T09:45:00.000Z", extra: { desk: "nope", kind: "nope", edit: ed(1) } });
  assert.equal(body.desk, "badscandal");
  assert.equal(body.kind, "upload");
  assert.equal(body.edit, ed(1));
});

test("the push runs every 5 minutes, and the Team page has a key field that is never filled back in", () => {
  const fn = readFileSync(new URL("../netlify/functions/ytrelease.mjs", import.meta.url), "utf8");
  assert.match(fn, /schedule: "\*\/5 \* \* \* \*"/);
  assert.match(fn, /releaseTick/);
  const js = readFileSync(new URL("../js/hq-staff.js", import.meta.url), "utf8");
  assert.match(js, /data-hook-key/);
  assert.match(js, /type="password"/);
  assert.match(js, /key: key/);
  assert.doesNotMatch(js, /value="'\s*\+\s*esc\(w\.key\)/);
});
