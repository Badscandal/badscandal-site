import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { room, NOW, sha, accounts } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import * as F from "../netlify/lib/farm.mjs";

const source = readFileSync(new URL("../js/hq-calendar-plan.js", import.meta.url), "utf8");
const { preview, book } = runInNewContext(source + "; window.HQCalendarPlan", { window: {} });
const start = "2026-12-29";
const date = n => F.addDays(start, n);
const dayCounts = rows => Object.values(rows.reduce((days, r) => {
  if (r.ok) days[r.day] = (days[r.day] || 0) + 1;
  return days;
}, {}));
const plain = x => JSON.parse(JSON.stringify(x));

// Use the site's real route handlers with an isolated memory store. No worker,
// network, phone or credentials. The account group and file bytes are synthetic.
async function fixture(n, { held = false, wide = false } = {}) {
  const { s, send } = await room();
  const get = k => s.get(k, { type: "json" });
  const posts = async () => (await get(F.POSTS))?.items || [];
  const calls = [];
  async function request(path, body) {
    calls.push({ path, body });
    const r = await send(path, body);
    return { s: r.status, j: await r.json() };
  }
  async function ok(path, body) {
    const r = await request(path, body);
    assert.equal(r.s, 200, JSON.stringify(r.j).slice(0, 250));
    return r.j;
  }
  const [page] = await get("banks/pages.json");
  const phone = (await get(F.SETTINGS)).accounts.find(a => a.id === accounts[0]).phone;
  const pair = { page: page.id, source: accounts[0], handle: "example-shorts" };
  const selected = [...accounts];
  if (held) await s.setJSON("banks/pages.json", [{ ...page, youtube: pair.handle }]);
  else {
    await F.setYoutube(s, { page: page.id, handle: pair.handle, phone }, NOW - 1000);
    const st = await get(F.STATE), yt = "youtube:" + pair.handle;
    st.accounts[yt] = { ...st.accounts[accounts[0]], phone, status: "posting" };
    await s.setJSON(F.STATE, st);
    selected.push(yt);
    pair.phone = true;
  }
  const items = [];
  for (let i = 0; i < n; i++) {
    const bytes = movie(wide ? 1920 : 1080, wide ? 1080 : 1920, false, 15, true, i + 1);
    const { name } = await ok("posts/upload/begin", { kind: "movie", size: bytes.length, sha256: sha(bytes) });
    await ok("posts/upload/chunk?name=" + name + "&i=0", bytes);
    await ok("posts/upload/commit", { name, codex: true, calendar: true });
    const [job] = await C.waiting(s, NOW);
    await C.answer(s, { ...job, provider: "codex", caption: "Example number " + i + " #film", frames: 4 }, NOW);
    const captionVersion = (await C.status(s, name)).draft.version;
    items.push({ id: name, kind: "movie", accounts: selected, pair, captionVersion,
      phones: selected.map(() => phone), handles: selected.map(id => id.split(":")[1]) });
  }
  calls.length = 0;
  return { s, get, posts, request, ok, items, calls, start };
}

test("30 uploads: daily counts, Irish dates and one confirmation for 90 posts leave an existing booking intact", async () => {
  const x = await fixture(31);
  const old = await preview({ ...x, items: [x.items.shift()] });
  assert.equal(old.placed, 1, JSON.stringify(old.rows));
  assert.equal((await book({ ...x, rows: old.rows })).booked, 1);
  const prior = structuredClone(await x.posts());
  for (const [pace, days, estimated] of [[0, 4, false], [1, 30, true], [2, 15, true]]) {
    x.calls.length = 0;
    const short = await preview({ ...x, pace, end: start });
    assert.equal(short.finishBy, date(days - 1));
    assert.equal(short.finishEstimated, estimated);
    assert.equal(short.overflow, 30 - (pace || 7));
    assert(x.calls.filter(c => c.path === "calendar/slots").length <= 5, "extension is bounded");
    assert.equal(x.calls.filter(c => c.path === "calendar/plan").length, short.placed);
    assert.deepEqual(await x.posts(), prior, "extended dates are a suggestion only");
  }
  for (const pace of [1, 2, 5]) {
    x.calls.length = 0;
    const seen = [];
    const result = await preview({ ...x, pace, spread: true, onProgress: (done, total) => seen.push([done, total]) });
    assert.equal(result.placed, 30, JSON.stringify(result.rows.filter(r => !r.ok)));
    assert.equal(result.finishBy, "");
    assert.equal(result.firstDay, start);
    assert.equal(result.lastDay, date(30 / pace - 1));
    assert.deepEqual(dayCounts(result.rows), Array(30 / pace).fill(pace));
    assert.equal(result.posts, 90);
    assert.deepEqual(seen.at(-1), [30, 30]);
    assert.equal(x.calls.filter(c => c.path === "calendar/slots").length, 30 / pace);
    assert.equal(x.calls.filter(c => c.path === "calendar/plan").length, 30);
    assert.deepEqual(await x.posts(), prior, "previews never book");
    if (pace === 5) {
      const progress = [];
      const booked = await book({ ...x, rows: result.rows, onProgress: (done, total, row) => progress.push(row.status) });
      assert.equal(booked.booked, 30, JSON.stringify(booked.rows.filter(r => r.status !== "booked")));
      assert.equal(booked.posts, 90);
      assert.deepEqual(progress, Array(30).fill("booked"));
      assert.equal(x.calls.filter(c => c.path === "calendar/apply").length, 30);
      assert(x.calls.every(c => c.path === "calendar/slots" || (c.body.op === "add" && !c.body.out)));
      const posts = await x.posts();
      assert.equal(posts.length, 93);
      assert.deepEqual(posts.slice(0, 3), prior);
      for (const row of result.rows) {
        const group = posts.filter(p => p.edit === row.id);
        assert.deepEqual(group.map(p => p.platform), ["tiktok", "instagram", "youtube"]);
        assert.deepEqual(group.map(p => F.hmOf(p.at, "Europe/Dublin")), plain(row.times));
        assert(group.every(p => p.day === row.day));
      }
      const sorted = posts.sort((a, b) => a.at - b.at);
      assert(sorted.every((p, i) => !i || p.at - sorted[i - 1].at >= F.SPACING_MS));
    }
  }
});

test("next available has no invented daily limit, pins take priority and manual times never slide", async () => {
  const x = await fixture(12);
  x.items[8].time = "08:00";
  x.items[9].time = "08:00";
  x.items[10].time = "23:41";
  x.items[11].day = date(2);
  const result = await preview(x);
  assert.equal(result.rows[8].time, "08:00");
  assert.equal(result.rows[8].day, start);
  assert.equal(result.rows[9].code, "time");
  assert.equal(result.rows[10].code, "time");
  assert.equal(result.rows[11].day, date(2));
  assert.equal(result.rows[0].time, "09:30");
  assert.equal(result.rows.filter(r => r.ok && r.day === start).length, 8);
  assert.equal(result.rows[7].day, date(1));
  assert.equal((await book({ ...x, rows: result.rows })).booked, 10);
  assert.equal((await x.posts()).length, 30);
});

test("range: spread sparsely, reuse earlier gaps on a full last day, never cross the selected end", async () => {
  const x = await fixture(11);
  const spread = await preview({ ...x, items: x.items.slice(0, 3), range: true, end: date(8) });
  assert.deepEqual(plain(spread.rows.map(r => r.day)), [start, date(4), date(8)]);
  const bounded = await preview({ ...x, items: x.items.slice(0, 9), end: start });
  assert.equal(bounded.placed, 8);
  assert.equal(bounded.overflow, 1);
  assert.equal(bounded.finishBy, date(1));
  assert.equal(bounded.finishEstimated, false);
  assert.equal(bounded.rows.at(-1).code, "overflow");
  const booked = await book({ ...x, rows: bounded.rows });
  assert.equal(booked.booked, 8);
  assert.equal(booked.rows.at(-1).status, "blocked");
  assert((await x.posts()).every(p => p.day === start));
  const previous = F.addDays(start, -1);
  const replacement = await preview({ ...x, items: x.items.slice(-3), start: previous, end: start, range: true });
  assert.equal(replacement.placed, 3);
  assert.equal(replacement.lastDay, previous, "the last day is full, use the earlier day");
  assert.equal((await book({ ...x, rows: replacement.rows })).booked, 3);
});

test("spreading fits a pinned day and a flexible video together without overriding a pinned time", async () => {
  const x = await fixture(2);
  const config = await x.get(F.SETTINGS);
  config.windows = [["11:15", "13:45"]];
  await x.s.setJSON(F.SETTINGS, config);
  x.items[0].day = start;
  for (const range of [true, false]) {
    x.calls.length = 0;
    const progress = [];
    const result = await preview({ ...x, end: start, range, pace: range ? 0 : 2, spread: true,
      onSlots: done => progress.push(done) });
    assert.deepEqual(progress, [1, 2]);
    assert.equal(result.placed, 2);
    assert.equal(result.overflow, 0);
    assert.equal(result.finishBy, "");
    assert.deepEqual(plain(result.rows.map(r => r.times)), [["11:15", "11:45", "12:15"], ["12:45", "13:15", "13:45"]]);
    assert.deepEqual(x.calls.map(c => c.path), ["calendar/slots", "calendar/plan", "calendar/plan"]);
  }
  x.items[0].time = "12:00";
  const pinned = await preview({ ...x, end: start, pace: 2, spread: true });
  assert.equal(pinned.rows[0].time, "12:00");
  assert.equal(pinned.overflow, 1);
  assert.equal(pinned.finishBy, date(1));
  assert.equal((await x.posts()).length, 0);
});

test("spreading into a full last day retries earlier gaps using the same slots and leaves booked posts alone", async () => {
  const x = await fixture(4);
  const config = await x.get(F.SETTINGS);
  config.windows = [["11:15", "13:45"]];
  await x.s.setJSON(F.SETTINGS, config);
  const fill = await preview({ ...x, items: x.items.splice(2), start: date(1) });
  assert.equal((await book({ ...x, rows: fill.rows })).booked, 2);
  const prior = structuredClone(await x.posts());
  x.calls.length = 0;
  const result = await preview({ ...x, range: true, end: date(1), spread: true });
  assert.equal(result.placed, 2);
  assert.equal(result.overflow, 0);
  assert.equal(result.lastDay, start);
  assert.equal(result.finishBy, "");
  assert.deepEqual(plain(result.rows.map(r => r.times)), [["11:15", "11:45", "12:15"], ["12:45", "13:15", "13:45"]]);
  assert.deepEqual(x.calls.filter(c => c.path === "calendar/slots").map(c => c.body.day), [start, date(1)]);
  assert.equal((await book({ ...x, rows: result.rows })).booked, 2);
  assert.deepEqual((await x.posts()).slice(0, 6), prior);
});

test("held channel is labelled, excluded from scheduled count and requires a valid Short", async () => {
  const x = await fixture(2, { held: true });
  const p = await preview(x);
  assert.equal(p.placed, 2);
  assert.equal(p.posts, 4);
  assert(p.rows.every(r => r.held && r.warnings.length && r.times.length === 2));
  assert.equal((await book({ ...x, rows: p.rows })).posts, 4);
  assert((await x.posts()).every(p => p.platform !== "youtube"));
  const missing = await fixture(1, { held: true, wide: true });
  const blocked = await preview(missing);
  assert.equal(blocked.placed, 0);
  assert.match(blocked.rows[0].reason, /9:16/);
  assert.equal((await book({ ...missing, rows: blocked.rows })).booked, 0);
});

test("same-phone conflict on a follower or stale caption blocks only the affected rows", async () => {
  const x = await fixture(4);
  const planned = await preview({ ...x, items: x.items.slice(0, 3), pace: 1 });
  const other = await preview({ ...x, items: [{ ...x.items[3], time: "08:30" }] });
  assert.equal((await book({ ...x, rows: other.rows })).booked, 1);
  await x.ok("posts/caption", { action: "save", name: x.items[1].id, version: x.items[1].captionVersion, caption: "Handwritten" });
  const done = await book({ ...x, rows: planned.rows });
  assert.deepEqual(plain(done.rows.map(r => r.status)), ["blocked", "blocked", "booked"]);
  assert.equal((await x.posts()).length, 6);
  assert.deepEqual(x.calls.filter(c => c.path === "calendar/apply").map(c => c.body.edit), [x.items[3].id, x.items[2].id]);
});

test("saved draft metadata is bound to the review and never copied to a booked post", async () => {
  const x = await fixture(2);
  const setDay = (item, version, day) => x.ok("posts/planner", { name: item.id, version,
    planner: { shelf: "draft", voice: "first", batch: "samples", day, pace: 2 } });
  const saved = await setDay(x.items[0], 0, start);
  await setDay(x.items[1], 0, start);
  const { rows } = await preview(x);
  assert.equal(rows.filter(r => r.ok).length, 2);
  await setDay(x.items[0], saved.planner.version, date(1));
  const done = await book({ ...x, rows });
  assert.deepEqual(plain(done.rows.map(r => r.status)), ["blocked", "booked"]);
  const posts = await x.posts();
  assert.equal(posts.length, 3);
  for (const p of posts) {
    assert.equal(p.edit, x.items[1].id);
    for (const k of ["planner", "voice", "batch", "pace", "shelf"]) assert(!Object.hasOwn(p, k));
  }
});

test("an apply admitted by the server but missing its response stops the run and cannot be replayed", async () => {
  const x = await fixture(3);
  const { rows } = await preview(x);
  let count = 0;
  const request = async (path, body) => {
    const reply = await x.request(path, body);
    if (path === "calendar/apply" && ++count === 2) throw Error("offline");
    return reply;
  };
  const done = await book({ request, rows });
  assert.equal(done.uncertain, true);
  assert.deepEqual(plain(done.rows.map(r => r.status)), ["booked", "uncertain", "skipped"]);
  assert.equal((await x.posts()).length, 6);
  assert.equal((await book({ request, rows })).booked, 0);
  assert.equal(count, 2);
});

test("changing posting eligibility, cancelling during the recheck or a second click cannot force a write", async () => {
  const x = await fixture(3);
  const a = await preview(x), b = await preview(x);
  let live = true;
  const pending = book({ rows: a.rows, current: () => live, request: async (path, body) => {
    assert.equal(path, "calendar/plan");
    live = false;
    return x.request(path, body);
  } });
  assert.equal((await book({ ...x, rows: a.rows })).booked, 0);
  assert.equal((await pending).cancelled, true);
  const st = await x.get(F.STATE);
  st.accounts[accounts[0]].status = "warming";
  await x.s.setJSON(F.STATE, st);
  assert.equal((await book({ ...x, rows: b.rows })).booked, 0);
  assert.equal((await preview(x)).placed, 0);
  assert.equal(x.calls.filter(c => c.path === "calendar/apply").length, 0);
});

test("if another booking takes an opening during apply, nothing moves and the other rows can complete", async () => {
  const x = await fixture(3);
  const { rows } = await preview({ ...x, items: x.items.slice(0, 2), pace: 1 });
  const competing = await preview({ ...x, items: x.items.slice(2) });
  let rival;
  const done = await book({ rows, request: async (path, body) => {
    if (path === "calendar/apply" && !rival) rival = await book({ ...x, rows: competing.rows });
    return x.request(path, body);
  } });
  assert.equal(rival.booked, 1);
  assert.deepEqual(plain(done.rows.map(r => r.status)), ["blocked", "booked"]);
  assert.equal(done.uncertain, false);
  const posts = await x.posts();
  assert.deepEqual(posts.map(p => p.edit), [...Array(3).fill(x.items[2].id), ...Array(3).fill(x.items[1].id)]);
  assert((await x.ok("posts")).items.some(f => f.id === x.items[0].id && f.canResumeBooking));
});

test("rechecks the actual preview, ignores extraneous request fields, refuses moved or changed destinations", async () => {
  const x = await fixture(4);
  Object.assign(x.items[0], { op: "replace", out: "other", then: "auto", firstComment: "no" });
  const { rows } = await preview(x);
  assert(rows.every(r => r.ok && Object.isFrozen(r) && Object.isFrozen(r.accounts)));
  const forged = await book({ ...x, rows: plain(rows) });
  assert.equal(forged.booked, 0);
  const done = await book({ rows, request: async (path, body) => {
    const r = await x.request(path, body);
    if (path === "calendar/plan") {
      if (body.edit === rows[1].id) r.j.changes[0].kind = "move";
      if (body.edit === rows[2].id) r.j.destinationRev = "changed";
      if (body.edit === rows[3].id) r.j.changes.at(-1).handle = "another";
    }
    return r;
  } });
  assert.equal(done.booked, 1);
  const writes = x.calls.filter(c => c.path === "calendar/apply");
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.edit, x.items[0].id);
  assert.deepEqual(Object.keys(writes[0].body).sort(), ["accounts", "captionVersion", "day", "edit", "op", "pair", "rev", "time"]);
  assert.equal(writes[0].body.op, "add");
});

test("preview cancellation and incomplete input can never be used to apply earlier rows", async () => {
  const x = await fixture(3);
  let live = true;
  const cancelled = await preview({ ...x, current: () => live, onProgress: () => { live = false; } });
  assert.equal(cancelled.cancelled, true);
  assert.equal(x.calls.filter(c => c.path === "calendar/plan").length, 1);
  assert.equal((await book({ ...x, rows: cancelled.rows })).booked, 0);
  x.calls.length = 0;
  const [a, b, c] = x.items;
  const invalid = await preview({ ...x, items: [a, a, { ...b, captionVersion: "" }, { ...c, accounts: [...accounts].reverse() }] });
  assert.deepEqual(plain(invalid.rows.map(r => r.code)), ["duplicate", "duplicate", "caption", "group"]);
  assert.equal((await preview({ ...x, end: "2026-02-31" })).placed, 0);
  assert.equal((await preview({ ...x, range: true })).placed, 0);
  assert.equal((await preview({ ...x, pace: -1 })).placed, 0);
  assert.equal(x.calls.length, 0);
});

test("different phones may share a minute. Shared or unknown phones keep their 30 minutes across groups", async () => {
  const x = await fixture(2);
  for (const [first, second, expected] of [["one", "two", "08:00"], ["one", "one", "09:30"], ["one", "", "09:30"]]) {
    const items = x.items.map((item, i) => ({ ...item, phones: item.accounts.map(() => i ? second : first) }));
    // Test a different open group on another phone. Both slot queries have the same valid minutes.
    items[1].accounts = items[1].accounts.map(id => id + "2");
    items[1].pair = { ...items[1].pair, page: "second", source: items[1].accounts[0], handle: "example-shorts2" };
    items[1].handles = items[1].handles.map(h => h + "2");
    const r = await preview({ start, items, request: async (path, body) => {
      if (path === "calendar/slots") return x.request(path, { ...body, pair: items[0].pair, accounts: items[0].accounts });
      if (path !== "calendar/plan") throw Error("unexpected write");
      const res = await x.request(path, { ...body, pair: items[0].pair, accounts: items[0].accounts });
      if (body.edit === items[1].id) res.j.changes.forEach((c, i) => {
        c.account = items[1].accounts[i];
        c.handle = items[1].handles[i];
      });
      return res;
    } });
    assert.equal(r.placed, 2);
    assert.equal(r.rows[1].time, expected);
  }
});

test("Dublin clock change, next-day cutoff and narrow windows preserve real time between posts", async () => {
  const x = await fixture(2);
  const config = await x.get(F.SETTINGS);
  config.windows = [["00:00", "04:00"], ["22:00", "23:59"]];
  await x.s.setJSON(F.SETTINGS, config);
  const spring = await preview({ ...x, start: "2027-03-28" });
  assert.equal(spring.placed, 2);
  const planned = spring.rows.flatMap(row => row.times.map(t => F.zonedMs(row.day, t, "Europe/Dublin")));
  assert(planned.every((at, i) => !i || at - planned[i - 1] >= F.SPACING_MS));
  const midnight = await preview({ ...x, items: [{ ...x.items[0], time: "22:40" }, { ...x.items[1], day: date(1) }] });
  assert.equal(midnight.rows[0].times.at(-1), "23:40");
  assert.equal(midnight.rows[1].time, "00:10");
  assert.equal((await book({ ...x, rows: midnight.rows })).booked, 2);
});

test("no connection during a read stops later requests without claiming any booking was uncertain", async () => {
  const x = await fixture(3);
  const { rows } = await preview(x);
  let requests = 0;
  const offline = async () => { requests++; throw Error("offline"); };
  const done = await book({ rows, request: offline });
  assert.equal(done.uncertain, false);
  assert.deepEqual(plain(done.rows.map(r => r.status)), ["blocked", "skipped", "skipped"]);
  assert.equal(requests, 1);
  const result = await preview({ ...x, pace: 1, request: offline });
  assert.equal(result.placed, 0);
  assert(result.rows.every(r => r.code === "connection"));
  assert.equal(requests, 2);
  assert.equal((await x.posts()).length, 0);
});

test("lost access and busy responses stop a batch after one failed read", async () => {
  const x = await fixture(3);
  for (const s of [401, 403, 429, 503]) {
    let requests = 0;
    const request = async (path, body) => {
      if (path === "calendar/slots") return x.request(path, body);
      requests++;
      return { s, j: {} };
    };
    const result = await preview({ ...x, request });
    assert.equal(requests, 1);
    assert(result.rows.every(row => row.code === "connection" && row.reason === result.rows[0].reason));
    const { rows } = await preview(x);
    const done = await book({ rows, request });
    assert.equal(requests, 2);
    assert.deepEqual(plain(done.rows.map(r => r.status)), ["blocked", "skipped", "skipped"]);
    assert.equal(done.uncertain, false);
  }
  assert.equal((await x.posts()).length, 0);
});
