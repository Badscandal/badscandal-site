/* 10 Dec 2026 (Luke approved): HQ pushes Laura each fan-page video when it is due, instead of her checking 12 times a day.
   11 Dec 2026 (Luke: ping her straight away): the release clock is the minute TikTok and Instagram are both up, 10 min
   apart across every channel, 08:00–23:30 Irish time, 3 a day per channel. One push, one re-push, the red note to Luke,
   and the per-bot Desk push key (Bearer + HMAC, never shown back). Every page, handle, address and key here is made up.
   26 Dec 2026: YouTube posts from the iPhones; the pushes are gone. The pure clock and the Desk key stay pinned. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import * as S from "../netlify/lib/staff.mjs";
import * as C from "../netlify/lib/action-cards.mjs";
import { pingBody, pingHeaders } from "../netlify/lib/desk-push.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as R from "../netlify/lib/yt-release.mjs";

const MIN = 60000, H = 3600000;
const NOW = Date.parse("2026-12-08T12:00:00Z"); /* 12:00 in Ireland (winter, GMT) */
const KEY = "made-up-hook-key";
const HOOK = "https://example.com/routine/made-up-path";
const ed = (n) => "touchme__movie-dialogue__r" + n;

/* ---------- the clock (pure) ---------- */
test("the minute both are confirmed, on the minute, and a time already past comes forward to now", () => {
  const readyAt = R.ieAt("2026-12-08", "12:00");
  assert.equal(R.RELEASE_DELAY_MS, 0);
  assert.equal(R.JITTER_MS, 0);
  assert.equal(R.GAP_MS, 10 * MIN);
  assert.equal(R.releaseAt({ readyAt, rand: () => 0.5, taken: [], channel: [] }), readyAt);
  assert.equal(R.releaseAt({ readyAt: readyAt + 40000, now: readyAt + 40000, rand: () => 0, taken: [], channel: [] }), readyAt);
  assert.equal(R.releaseAt({ readyAt: readyAt - 20 * MIN, now: readyAt, rand: () => 0.5, taken: [], channel: [] }), readyAt);
});

test("10 minutes between any two releases, across channels; exactly 10 stays, 9 moves", () => {
  const first = R.ieAt("2026-12-08", "12:00");
  const t1 = R.releaseAt({ readyAt: first, now: first, rand: () => 0.5, taken: [], channel: [] });
  assert.equal(t1, first);
  const beside = R.releaseAt({ readyAt: first - 9 * MIN, now: first - 9 * MIN, rand: () => 0.5, taken: [t1], channel: [] });
  assert.equal(beside, t1 + 10 * MIN, "9 minutes is too close, so it moves to 10 after the other one");
  const exact = R.releaseAt({ readyAt: first, now: first, rand: () => 0.5, taken: [first - 10 * MIN], channel: [] });
  assert.equal(exact, first, "exactly 10 minutes apart is allowed");
  let taken = [];
  for (let i = 0; i < 5; i++) taken.push(R.releaseAt({ readyAt: first, now: first, rand: () => 0.5, taken, channel: [] }));
  for (let i = 1; i < taken.length; i++) assert.ok(taken[i] - taken[i - 1] >= 10 * MIN);
});

test("only 08:00 to 23:30 Irish time: 23:30 stays, 23:31 and anything before 08:00 roll to a morning minute", () => {
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "23:30")), true);
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "23:31")), false);
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "07:59")), false);
  assert.equal(R.inWindow(R.ieAt("2026-12-08", "08:00")), true);
  const stays = R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:30"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(stays, R.ieAt("2026-12-08", "23:30"));
  const late = R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:31"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(R.ieDay(late), "2026-12-09");
  assert.equal(R.ieHm(late), "08:30");
  const early = R.releaseAt({ readyAt: R.ieAt("2026-12-08", "06:10"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(R.ieDay(early), "2026-12-08", "before 08:00 rolls to the same morning");
  assert.equal(R.ieHm(early), "08:30");
  assert.equal(R.ieHm(R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:31"), rand: () => 0, taken: [], channel: [] })), "08:00");
  assert.equal(R.ieHm(R.releaseAt({ readyAt: R.ieAt("2026-12-08", "23:31"), rand: () => 0.999, taken: [], channel: [] })), "08:59");
});

test("summer time: an Irish evening that misses 23:30 lands at 08:30 Irish the next morning", () => {
  assert.equal(R.ieAt("2026-07-15", "12:00"), Date.parse("2026-07-15T11:00:00Z"), "Ireland is an hour ahead in July");
  assert.equal(R.ieAt("2026-12-08", "12:00"), Date.parse("2026-12-08T12:00:00Z"), "and on GMT in December");
  assert.equal(R.releaseAt({ readyAt: R.ieAt("2026-07-15", "23:10"), rand: () => 0.5, taken: [], channel: [] }), R.ieAt("2026-07-15", "23:10"));
  const late = R.releaseAt({ readyAt: R.ieAt("2026-07-15", "23:31"), rand: () => 0.5, taken: [], channel: [] });
  assert.equal(late, Date.parse("2026-07-16T07:30:00Z"));
  assert.equal(R.ieDay(late) + " " + R.ieHm(late), "2026-07-16 08:30");
});

test("3 a day on one channel: the fourth goes to the next morning; another channel is not blocked by it", () => {
  const readyAt = R.ieAt("2026-12-08", "12:00");
  const mine = [];
  for (let i = 0; i < 4; i++) mine.push(R.releaseAt({ readyAt, now: readyAt, rand: () => 0.5, taken: mine, channel: mine }));
  assert.deepEqual(mine.slice(0, 3).map(R.ieDay), ["2026-12-08", "2026-12-08", "2026-12-08"]);
  assert.equal(R.ieDay(mine[3]) + " " + R.ieHm(mine[3]), "2026-12-09 08:30");
  const other = R.releaseAt({ readyAt, now: readyAt, rand: () => 0.5, taken: mine, channel: [] });
  assert.equal(R.ieDay(other), "2026-12-08", "the other channel still has its 3");
  assert.ok(mine.every((t) => Math.abs(t - other) >= 10 * MIN));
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

/* 26 Dec 2026: no YouTube API and no Laura YouTube pushes. The clock above stays for old stored releases; nothing runs it */
test("nothing pushes Laura a Short any more, and the Team page's key field is still never filled back in", () => {
  assert.throws(() => readFileSync(new URL("../netlify/functions/ytrelease.mjs", import.meta.url), "utf8"), /ENOENT/);
  const edits = readFileSync(new URL("../netlify/functions/edits.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(edits, /youtubePing|runRelease/);
  assert.equal(typeof U.releaseTick, "undefined");
  const js = readFileSync(new URL("../js/hq-staff.js", import.meta.url), "utf8");
  assert.match(js, /data-hook-key/);
  assert.match(js, /type="password"/);
  assert.match(js, /key: key/);
  assert.doesNotMatch(js, /value="'\s*\+\s*esc\(w\.key\)/);
});
