/* Posting and farm fixes from the HQ audit (28 Dec 2026). What it pins (netlify/lib/farm.mjs):
   - Mark posted on a post older than the farm's 2-day schedule report: the posts row alone ({postedAt, verified
     "reported"}, no schedule row) makes it posted, and a post recorded as posted is never retried;
   - Retry is refused while a Mark posted command waits for the phone;
   - Cancel once the post's time has come waits for a farm report made after that time; a late cancel that lost to the
     phone is recorded as the post it became (never hidden); a cancel made well ahead still wins;
   - a failed settings / posts read during farm/sync fails the sync (no answer built from the seed accounts).
   Every name and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const LOGINS = memoryDesk();
const TT = "tiktok:made_up_queen";
const PHONE = "00008101-0000000000000AAA";
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];

async function call(path, { method = "GET", body, store, worker = false, now = NOW } = {}) {
  const h = worker ? { authorization: "Bearer " + WORKER } : { cookie: "__Host-bs_admin=" + (await makeSession(ADMIN, now)) };
  if (!worker && method === "POST") h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  let j = null; try { j = JSON.parse(await res.text()); } catch {}
  return { s: res.status, j };
}
const OLD = NOW - 4 * 86400000;
const post = (id, o = {}) => ({ id, account: TT, platform: "tiktok", edit: "made-up-edit-" + id, day: "2026-12-24", at: OLD, caption: "made up",
  status: "failed", verified: "unknown", createdAt: OLD - 86400000, ...o });
async function farmStore(items, accounts) {
  const store = memoryDesk();
  await store.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, accounts: accounts || [{ id: TT, platform: "tiktok", handle: "made_up_queen", page: null, enabled: true, phone: PHONE }] });
  await store.setJSON(F.POSTS, { items });
  return store;
}
const itemOf = async (store, id) => (await store.get(F.POSTS, { type: "json" })).items.find((x) => x.id === id);
const commands = async (store) => ((await store.get(F.COMMANDS, { type: "json" })) || { items: [] }).items;
const rowOf = async (store, id, now = NOW) => (await F.overview(store, now)).schedule.find((r) => r.id === id);
const beat = (store, now, more = {}) => F.sync(store, { phones: [], accounts: [{ id: TT, status: "posting" }], schedule: [], ...more }, now);

test("Mark posted on a post older than 2 days: the posts row alone makes it posted, and it can't be retried", async () => {
  const store = await farmStore([post("pcheck01"), post("pnotvis01", { status: "not_visible", verified: "not_visible", postedAt: OLD })]);
  const a = await F.markPostedHand(store, { item: "pcheck01" }, NOW);
  const b = await F.markPostedHand(store, { item: "pnotvis01" }, NOW);
  /* farm-link reports no schedule row for a post this old: only the posts rows and the acks */
  await beat(store, NOW + 60000, { acks: [a.command, b.command], posts: [
    { item: "pcheck01", account: TT, edit: "made-up-edit-pcheck01", postedAt: OLD + 60000, verified: "reported" },
    { item: "pnotvis01", account: TT, edit: "made-up-edit-pnotvis01", postedAt: OLD, verified: "reported" }] });
  for (const id of ["pcheck01", "pnotvis01"]) {
    const it = await itemOf(store, id);
    assert.deepEqual([it.status, it.verified, it.note], ["posted", "reported", F.HAND_NOTE], id);
    assert.equal((await rowOf(store, id, NOW + 61000)).status, "posted");
    await assert.rejects(F.markPostedHand(store, { item: id }, NOW + 62000), /needs a check/);
    await assert.rejects(F.retry(store, { item: id, checkedAbsent: true }, NOW + 62000), /Only a failed post/);
  }
  assert.equal((await commands(store)).length, 0);
});

test("a phone's own \"reported\" row is not labelled as marked by hand; an old failed + reported record heals on the next sync", async () => {
  const store = await farmStore([post("pphone01"), post("pstuck01", { verified: "reported", postedAt: OLD + 60000 })]);
  /* stuck before the fix: failed, yet the phone reported it posted. Retry is refused, the next sync makes it posted */
  const r = await call("/api/edits/farm/retry", { method: "POST", store, body: { item: "pstuck01", checkedAbsent: true } });
  assert.deepEqual([r.s, r.j.code], [409, "state"]);
  assert.match(r.j.error, /recorded as posted/);
  await beat(store, NOW + 60000, { posts: [{ item: "pphone01", account: TT, edit: "made-up-edit-pphone01", postedAt: OLD + 60000, verified: "reported" }] });
  const phone = await itemOf(store, "pphone01"), stuck = await itemOf(store, "pstuck01");
  assert.deepEqual([phone.status, phone.verified, phone.note], ["posted", "reported", undefined]);
  assert.equal(stuck.status, "posted");
  assert.equal((await commands(store)).length, 0, "nothing was queued");
});

test("Retry is refused while Mark posted waits for the phone", async () => {
  const store = await farmStore([post("pcheck01", { at: NOW - 3 * 3600000, day: "2026-12-28" })]);
  await F.markPostedHand(store, { item: "pcheck01" }, NOW);
  const r = await call("/api/edits/farm/retry", { method: "POST", store, body: { item: "pcheck01", checkedAbsent: true } });
  assert.deepEqual([r.s, r.j.code], [409, "busy"]);
  assert.deepEqual((await commands(store)).map((c) => c.type), ["mark_posted"]);
  assert.equal((await itemOf(store, "pcheck01")).status, "failed", "nothing was booked again");
});

const waiting = (id, at, o = {}) => post(id, { status: "scheduled", verified: "", at, day: "2026-12-28", createdAt: NOW - 86400000, ...o });
const sched = (id, at, status, o = {}) => ({ id, account: TT, kind: "post", at, status, ...o });

test("Cancel once the post's time has come: refused until the farm says it is still waiting; a cancel that lost to the phone is recorded", async () => {
  const at = NOW - 30000;
  const store = await farmStore([waiting("pstart01", at)]);
  await beat(store, at - 20000, { schedule: [sched("pstart01", at, "scheduled")] });
  /* HQ last heard from the farm before the post's time: the phone may be on it */
  let r = await call("/api/edits/farm/cancel", { method: "POST", store, body: { item: "pstart01" } });
  assert.deepEqual([r.s, r.j.code], [409, "starting"]);
  assert.equal((await itemOf(store, "pstart01")).status, "scheduled");
  assert.equal((await commands(store)).length, 0);
  /* a report made after its time still says scheduled (a busy phone): now it can be cancelled */
  await beat(store, NOW + 1000, { schedule: [sched("pstart01", at, "scheduled")] });
  r = await call("/api/edits/farm/cancel", { method: "POST", store, body: { item: "pstart01" }, now: NOW + 2000 });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal(await rowOf(store, "pstart01", NOW + 3000), undefined, "a cancelled post is hidden");
  /* the phone started it all the same before it read the cancel: the post is recorded, not hidden */
  await beat(store, NOW + 60000, { schedule: [sched("pstart01", at, "in_progress")] });
  assert.equal((await itemOf(store, "pstart01")).status, "cancelled", "still unsettled while it runs");
  await beat(store, NOW + 120000, { schedule: [sched("pstart01", at + 40000, "posted")],
    posts: [{ item: "pstart01", account: TT, edit: "made-up-edit-pstart01", postedAt: NOW + 90000, verified: "verified", url: "https://www.tiktok.com/@made_up_queen/video/1" }] });
  const it = await itemOf(store, "pstart01");
  assert.deepEqual([it.status, it.verified, it.postedAt, it.postUrl, it.cancelLate, it.cancelledBy], ["verified", "verified", NOW + 90000, "https://www.tiktok.com/@made_up_queen/video/1", undefined, undefined]);
  assert.match(it.note, /Cancelled too late/);
  assert.equal((await rowOf(store, "pstart01", NOW + 121000)).status, "verified");
});

test("Cancel: the farm confirming a late cancel settles it; a cancel made well ahead always wins; an unsent post is never held", async () => {
  const at = NOW - 30000;
  const store = await farmStore([waiting("plate01", at), waiting("pahead01", NOW + 3 * 3600000), waiting("pnocap01", at, { status: "needs_caption", caption: "" }),
    waiting("pold01", NOW - 41 * 60000), waiting("pheld01", at)]);
  /* the farm was never given pheld01 (a held channel): before any sync after its time the cancel waits, after one it goes */
  await assert.rejects(F.cancel(store, { item: "pheld01" }, NOW, "Luke"), /may be starting it/);
  await beat(store, NOW + 1000, { schedule: [sched("plate01", at, "scheduled")] });
  for (const id of ["plate01", "pahead01", "pnocap01", "pold01", "pheld01"]) await F.cancel(store, { item: id }, NOW + 2000, "Luke");
  assert.deepEqual((await Promise.all(["plate01", "pahead01", "pnocap01", "pold01", "pheld01"].map((id) => itemOf(store, id)))).map((x) => [x.status, !!x.cancelLate]),
    [["cancelled", true], ["cancelled", false], ["cancelled", false], ["cancelled", false], ["cancelled", true]]);
  await beat(store, NOW + 60000, { schedule: [sched("plate01", at, "cancelled")] });
  assert.equal((await itemOf(store, "plate01")).cancelLate, undefined, "the farm confirmed the cancel");
  /* a posted report after that, or for a cancel made hours ahead, changes nothing: a person's cancel wins */
  await beat(store, NOW + 120000, { posts: ["plate01", "pahead01"].map((id) => ({ item: id, account: TT, edit: "made-up-edit-" + id, postedAt: NOW + 90000, verified: "reported" })) });
  for (const id of ["plate01", "pahead01"]) assert.deepEqual([(await itemOf(store, id)).status, (await itemOf(store, id)).postedAt], ["cancelled", undefined], id);
});

test("farm/sync fails when settings or posts can't be read: the farm is never answered with the seed accounts", async () => {
  const QUEEN = { id: TT, platform: "tiktok", handle: "made_up_queen", page: null, enabled: true, phone: PHONE, paused: true };
  for (const key of [F.SETTINGS, F.POSTS, F.COMMANDS]) {
    const store = await farmStore([waiting("pwait01", NOW + 3600000)], [QUEEN]);
    let broken = true;
    const flaky = { ...store, get: (k, o) => (broken && k === key ? Promise.reject(new Error("made-up 502")) : store.get(k, o)), setJSON: (...a) => store.setJSON(...a) };
    for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(store) || {})) if (typeof store[name] === "function" && !(name in flaky)) flaky[name] = store[name].bind(store);
    await assert.rejects(F.sync(flaky, { phones: [], accounts: [{ id: TT, status: "posting" }], schedule: [] }, NOW), /made-up 502/, key);
    const r = await call("/api/edits/farm/sync", { method: "POST", store: flaky, worker: true, body: { phones: [], accounts: [{ id: TT, status: "posting" }], schedule: [] } });
    assert.ok(r.s >= 500, key + " answers " + r.s);
    assert.notEqual(r.j && r.j.ok, true);
    /* the read works again: the real account, still paused */
    broken = false;
    const out = await F.sync(flaky, { phones: [], accounts: [{ id: TT, status: "posting" }], schedule: [] }, NOW + 60000);
    assert.deepEqual(out.settings.accounts.map((a) => [a.id, a.paused]), [[TT, true]]);
  }
});
