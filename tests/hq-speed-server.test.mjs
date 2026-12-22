/* HQ speed, the server (30 Nov 2026, Luke: "make the whole hq app faster some things are slow to load").
   The real handlers run against a SLOW stand-in for the Blob store (tests/fixtures/slow-blobs.mjs: every read,
   list and write waits, and is logged), so these tests see what a request costs: how many blobs it reads, whether
   it reads them side by side, whether it reads one twice, and that a write is on the very next answer.
   Every name, id, number and key here is made up; nothing leaves this machine. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

const FAKE = new URL("./fixtures/slow-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const { slow } = await import("./fixtures/slow-blobs.mjs");
const MS = 20;
slow.ms.get = slow.ms.list = slow.ms.set = MS;

const ENV = { ADMIN_KEY: "made-up-password", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", GOOGLE_SA_KEY: "made-up, never parsed: the sheet's copy is fresh", HQ_SHEET_ID: "made-up-sheet", META_ADS_TOKEN: "made-up-token" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
/* every call out is counted and answered with something made up (Meta: no rows; the rates: one day) */
const out = [];
let metaAnswer = () => new Response(JSON.stringify({ data: [] }), { status: 200 });
globalThis.fetch = async (u) => {
  const url = String(u);
  out.push(url.split("?")[0]);
  if (url.includes("graph.facebook.com")) return metaAnswer();
  if (url.includes("frankfurter")) return new Response(JSON.stringify({ base: "EUR", rates: { "2026-11-03": { USD: 1.1, GBP: 0.85, BRL: 6.1, DKK: 7.4 } } }), { status: 200 });
  return new Response("{}", { status: 500 });
};

const S = await import("../netlify/lib/staff.mjs");
const { memoryDesk } = await import("../netlify/lib/staff-sample.mjs");
const { meter, readOnce, timingPart } = await import("../netlify/lib/read-once.mjs");
const { packingFor, reply, PACK_FROM } = await import("../netlify/lib/respond.mjs");
const D = await import("../netlify/lib/day-index.mjs");
const { forgetVisitDays } = await import("../netlify/lib/visit-days.mjs");
const { forgetMetaDays } = await import("../netlify/lib/meta-days.mjs");
const { needsDesk } = await import("../netlify/lib/needs.mjs");
const { loadHq } = await import("../netlify/lib/hq-load.mjs");
const { KEY_HEALTH } = await import("../netlify/lib/metaread.mjs");
const { eventKey, PREFIX } = await import("../netlify/lib/stats.mjs");
const { healthKey, HEALTH_PREFIX } = await import("../netlify/lib/capi.mjs");
const { makeSession, sessionCookie } = await import("../netlify/lib/session.mjs");
const { SONGS } = await import("../netlify/lib/songs.mjs");
const E = await import("../netlify/lib/edits.mjs");
const { drive, forgetTokens, PATH_KEEP_MS } = await import("../netlify/lib/gdrive.mjs");
const { default: staff } = await import("../netlify/functions/staff.mjs");
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { default: hq } = await import("../netlify/functions/hq.mjs");
const { rollDay } = await import("../netlify/functions/rollup.mjs");
const { handleEdits } = await import("../netlify/functions/edits.mjs");

const NOW = Date.now();
const ORIGIN = "https://badscandal.com";
const cookie = sessionCookie(await makeSession(ENV.ADMIN_KEY)).split(";")[0];
const later = [];
const ctx = { ip: "203.0.113.5", deploy: { context: "production" }, waitUntil: (p) => { later.push(Promise.resolve(p).catch(() => {})); } };
const get = (fn, path, headers = {}) => fn(new Request(ORIGIN + path, { headers: { cookie, ...headers } }), ctx);
const post = (fn, path, body) => fn(new Request(ORIGIN + path, { method: "POST", headers: { cookie, origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify(body) }), ctx);
const settle = async () => { await Promise.all(later.splice(0)); };

/* one answer, measured: its wall time, what the same calls would cost in a row, and whether every blob call
   was already on its way before the first one came back (ONE round) */
async function measured(ask) {
  slow.reset(); out.length = 0;
  const t0 = performance.now();
  const res = await ask();
  const text = await res.text();
  /* 6 Dec 2026 (HQ email logins, stage A1b; intended change): the login check now reads the people document for the old
     two-part owner cookie too (it is refused once "email logins only" is on), as it already did for a person's cookie.
     That ONE read comes before the data, so it is kept out of the rounds measured here and checked on its own. */
  const all = slow.log.slice(), logins = all.filter((r) => r.store === "admin-auth");
  assert.ok(logins.length <= 1 && logins.every((r) => r.op === "get" && r.key === "auth/users.json"), "the login check is one read: " + JSON.stringify(logins.map((r) => r.key)));
  const ms = performance.now() - t0, log = all.filter((r) => r.store !== "admin-auth"), rep = slow.report(log);
  await settle();
  const calls = log.filter((r) => r.t1 !== null);
  const oneRound = calls.length > 0 && Math.max(...calls.map((r) => r.t0)) < Math.min(...calls.map((r) => r.t1));
  return { res, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })(), ms, log, rep, oneRound, out: out.slice() };
}
const listedTwice = (log) => { const seen = new Set(), twice = []; for (const r of log) if (r.op === "list") { const k = r.store + "|" + r.key; if (seen.has(k)) twice.push(k); else seen.add(k); } return twice; };

/* ---------- a made-up desk and three weeks of made-up visits ---------- */
const desk = slow.seed("staff"), cache = slow.seed("meta-cache"), stats = slow.seed("stats");
const roster = await S.getRoster(desk);
for (let i = 0; i < 5; i++) await S.sendMessage(desk, NOW - (i + 1) * 3600000, roster, { from: "Nova", to: "Luke", text: "A made-up question number " + i, needs: i % 2 ? "reply" : "none" });
for (const bot of ["Nova", "Atlas", "Kevin"]) await S.postUpdate(desk, NOW - 600000, roster, { bot, status: "working", message: "A made-up update" });
const freshSheet = () => cache.setJSON("hq/sheets.json", { at: Date.now() - 30000, sheets: { Growth: [], Songs: [], Fans: [], Releases: [], Tasks: [], Spend: [], Updates: [], Rates: [] } });
await freshSheet();
const PAGE = SONGS[0].slug;
for (let d = 0; d < 20; d++) for (let i = 0; i < 40; i++) {
  /* ten minutes back, so no visit sits on the edge of "the same stretch of the period before" while the tests run */
  const ts = NOW - 600000 - d * 86400000 - i * 1800000, v = "v" + String(1000 + ((d * 40 + i) % 90));
  await stats.set(eventKey({ type: "view", page: PAGE, src: "meta", country: "br", visitor: v, pv: "p" + d + "x" + i, content: "made-up-ad-" + (i % 3), device: "phone", os: "ios", browser: "safari", app: "ig", ms: 300, ret: 0, bot: "-", fb: 1 }, ts, "r" + i), "");
  if (i % 2 === 0) await stats.set(eventKey({ type: "act", page: PAGE, src: "meta", target: "touch", country: "br", visitor: v, pv: "p" + d + "x" + i, bot: "-" }, ts + 900, "a" + i), "");
  if (i % 4 === 0) await stats.set(eventKey({ type: "click", page: PAGE, src: "meta", target: "spotify", country: "br", visitor: v, pv: "p" + d + "x" + i, ms: 2500, meta: 1, bot: "-" }, ts + 2500, "c" + i), "");
  if (i % 5 === 0) await stats.set(healthKey({ events: "pv.vc", sent: 2, received: 2, result: "ok", page: PAGE }, ts, "h" + i), "");
}

/* ---------- the view that reads each blob once ---------- */
test("readOnce: one read per blob for one request, each reader its own copy, a write or a failure is never kept", async () => {
  const inner = memoryDesk(); let reads = 0, fail = false;
  const store = { ...inner, get: async (k, o) => { reads++; if (fail) throw new Error("the store is down"); return inner.get(k, o); }, getWithMetadata: async (k, o) => { reads++; return inner.getWithMetadata(k, o); } };
  await inner.setJSON("a.json", { n: 1, list: [1] });
  const m = meter(), view = readOnce(store, m);
  assert.equal(readOnce(view), view, "a view of a view is the same view");
  const [x, y] = await Promise.all([view.get("a.json", { type: "json" }), view.get("a.json", { type: "json" })]);
  assert.equal(reads, 1, "two readers at once, one read");
  assert.deepEqual(x, { n: 1, list: [1] }); assert.notEqual(x, y);
  x.list.push(2); x.n = 9;
  assert.deepEqual(await view.get("a.json", { type: "json" }), { n: 1, list: [1] }, "one reader changing its copy changes nobody else's");
  assert.equal(reads, 1); assert.equal(m.reused, 2); assert.equal(m.n, 1);
  /* a write through the view: the next read goes to the store */
  await view.setJSON("a.json", { n: 2 });
  assert.deepEqual(await view.get("a.json", { type: "json" }), { n: 2 }); assert.equal(reads, 2);
  await view.delete("a.json");
  assert.equal(await view.get("a.json", { type: "json" }), null); assert.equal(reads, 3);
  /* "couldn't read" is never kept as an answer */
  fail = true;
  await assert.rejects(view.get("b.json", { type: "json" }), /down/);
  fail = false; await inner.setJSON("b.json", { ok: true });
  assert.deepEqual(await view.get("b.json", { type: "json" }), { ok: true });
  /* pictures are never kept; a watch-only view (once: false) keeps nothing at all */
  await inner.set("pic", Buffer.from([1, 2, 3])); const before = reads;
  await view.get("pic", { type: "arrayBuffer" }); await view.get("pic", { type: "arrayBuffer" });
  assert.equal(reads, before + 2);
  const watch = readOnce(store, meter(), { once: false }); const b2 = reads;
  await watch.get("b.json", { type: "json" }); await watch.get("b.json", { type: "json" });
  assert.equal(reads, b2 + 2); assert.equal(watch.readsOnce, false);
  /* the next request's view starts from nothing */
  await inner.setJSON("b.json", { ok: "changed by someone else" });
  assert.deepEqual(await readOnce(store).get("b.json", { type: "json" }), { ok: "changed by someone else" });
});

test("readOnce: 'write only if unchanged' still works through the view (two writers at once both land)", async () => {
  const view = readOnce(memoryDesk());
  const add = (who) => S.mutate(view, "list.json", [], (list) => { list.push(who); return { value: who }; });
  await Promise.all([add("one"), add("two"), add("three")]);
  assert.deepEqual((await view.get("list.json", { type: "json" })).sort(), ["one", "three", "two"]);
  assert.equal(timingPart("blobs", 12.4, `3 calls, 1 reused; "x"`), 'blobs;dur=12;desc="3 calls, 1 reused x"');
});

/* ---------- the board ---------- */
test("the board asks for everything at once: one round, each blob once, far under the reads' sum", async () => {
  await get(staff, "/api/staff/board"); await settle(); /* the first one fetches Meta's copy and this month's rate */
  await freshSheet();
  const r = await measured(() => get(staff, "/api/staff/board"));
  assert.equal(r.res.status, 200);
  assert.equal(r.json.hqRead, true, "the sheet side was read too (from its copy)");
  assert.deepEqual(r.out, [], "nothing was fetched: the copies answered");
  assert.ok(r.rep.reads >= 40, "the board reads " + r.rep.reads + " blobs");
  assert.deepEqual(r.rep.twice, [], "no blob is read twice");
  assert.equal(r.rep.lists, 0); assert.equal(r.rep.writes, 0, "a board is a read: nothing is written");
  assert.ok(r.oneRound, "every read was on its way before the first one came back (it was eight rounds)");
  assert.ok(r.ms < r.rep.sum / 4, `${Math.round(r.ms)} ms for reads worth ${r.rep.sum} ms one after another`);
  const timing = r.res.headers.get("server-timing");
  for (const part of ["blobs;dur=", "meta;dur=", "desk;dur=", "sheet;dur=", "health;dur=", "needs;dur=", "total;dur=", "send;dur="]) assert.ok(timing.includes(part), part + " in " + timing);
  assert.match(timing, /blobs;dur=\d+;desc="\d+ calls, \d+ reused"/);
  assert.equal(r.res.headers.get("cache-control"), "no-store");
});

test("a write is on the very next board, and on the next count of what waits on Luke", async () => {
  const before = (await measured(() => get(staff, "/api/staff/board"))).json;
  assert.ok(!JSON.stringify(before.messages).includes("Said just now"));
  const sent = await post(staff, "/api/staff/message", { to: "Nova", text: "Said just now, in a made-up test", needs: "none" });
  assert.equal(sent.status, 200); await settle();
  const after = await measured(() => get(staff, "/api/staff/board"));
  assert.ok(JSON.stringify(after.json.messages).includes("Said just now, in a made-up test"), "Luke's message is on the next board");
  assert.deepEqual(after.rep.twice, []);
  /* a bot asks Luke something straight on the desk: the next board counts it, the next sweep's desk has it */
  const n0 = after.json.needs.total, w0 = (await needsDesk(slow.store("staff"), Date.now())).messages.length;
  await S.sendMessage(desk, Date.now(), roster, { from: "Atlas", to: "Luke", text: "A new made-up question", needs: "decision", options: ["Yes", "No"] });
  const next = (await measured(() => get(staff, "/api/staff/board"))).json;
  assert.equal(next.needs.total, n0 + 1, "Needs you went up by one on the very next board");
  assert.equal((await needsDesk(slow.store("staff"), Date.now())).messages.length, w0 + 1, "and the push sweep's desk sees it");
  const waiting = await (await get(hq, "/api/hq/push/waiting")).json();
  assert.ok(waiting.count >= 1); assert.ok(waiting.items.some((x) => /Atlas/.test(x.text)));
  /* Luke answers it: gone from the count on the next board */
  const q = next.messages.find((m) => m.text === "A new made-up question");
  assert.equal((await post(staff, "/api/staff/message", { to: "Atlas", text: "Yes", re: q.id, note: "Yes" })).status, 200); await settle();
  assert.equal((await measured(() => get(staff, "/api/staff/board"))).json.needs.total, n0);
});

test("what waits on Luke (the phone's count, the push sweep) is read in one round too", async () => {
  const r = await measured(() => get(hq, "/api/hq/push/waiting"));
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.rep.twice, []); assert.ok(r.oneRound);
  assert.ok(r.ms < r.rep.sum / 4, `${Math.round(r.ms)} ms for ${r.rep.sum} ms of reads`);
});

/* ---------- the sheet side ---------- */
test("the sheet side starts everything with the sheet's copy, and the key line still reflects this answer's own Meta read", async () => {
  await freshSheet();
  const r = await measured(() => get(hq, "/api/hq/data"));
  assert.equal(r.res.status, 200); assert.equal(r.json.connected, true);
  assert.ok(r.oneRound, "the desk's side, Meta's copy, the key record and this month's rate no longer wait for the sheet's copy");
  assert.deepEqual(r.out, []);
  assert.equal(r.log.filter((x) => x.key === KEY_HEALTH).length, 1, "Meta's copy answered, so the key record is read once");
  assert.match(r.res.headers.get("server-timing"), /blobs;dur=\d+;desc="\d+ calls", meta;dur=\d+/);
  /* Meta's copy is gone and Meta says the key has expired: THIS answer already says so */
  const c = memoryDesk(), env = (k) => ENV[k];
  await c.setJSON("hq/sheets.json", { at: NOW - 30000, sheets: { Growth: [], Songs: [], Fans: [], Releases: [], Tasks: [], Spend: [] } });
  await c.setJSON(KEY_HEALTH, { ok: true, at: NOW - 3600000, lastOk: NOW - 3600000 });
  metaAnswer = () => new Response(JSON.stringify({ error: { message: "The session has expired", code: 190 } }), { status: 400 });
  try {
    const a = await loadHq({ cache: c, env, now: NOW });
    assert.equal(a.metaKey.state, "expired", "the record written by this answer's read is the one shown");
  } finally { metaAnswer = () => new Response(JSON.stringify({ data: [] }), { status: 200 }); }
});

/* ---------- the visit numbers ---------- */
const sums = (j) => JSON.stringify([j.songs, j.yesterday, j.prev, j.series, j.recent, j.spend, j.cap && j.cap.spent, j.health && j.health.today, j.from, j.to, j.days]);

test("overview: a finished day is listed once ever, then read from its index; the numbers are the same", async () => {
  D.forgetDays();
  const cold = await measured(() => get(admin, "/api/admin/overview?range=7d"));
  assert.equal(cold.res.status, 200);
  assert.ok(cold.rep.lists >= 20, "the first answer lists every day (" + cold.rep.lists + ")");
  assert.deepEqual(listedTwice(cold.log), []);
  assert.ok(cold.json.songs.find((s) => s.id === PAGE).visits > 0, "the made-up visits are counted");
  const indexed = [...stats._map.keys()].filter((k) => k.startsWith("idx/"));
  assert.ok(indexed.length >= 15 && indexed.some((k) => k.startsWith("idx/ev/")) && indexed.some((k) => k.startsWith("idx/mh/")), "each finished day now has its index blob");
  /* the same warm copy of the function: it remembers the finished days */
  const warm = await measured(() => get(admin, "/api/admin/overview?range=7d"));
  assert.ok(warm.rep.lists <= 6, "only the days still growing are listed (" + warm.rep.lists + ")");
  assert.equal(sums(warm.json), sums(cold.json), "the same numbers from the index as from the lists");
  assert.deepEqual(warm.out, [], "Meta's copy answered");
  assert.ok(warm.oneRound, "the visits, Meta's rows, the cap, the health keys and the key record go out together");
  assert.ok(warm.ms < warm.rep.sum, `${Math.round(warm.ms)} ms < ${warm.rep.sum} ms`);
  /* another copy of the function (it remembers nothing): one get per finished day, still one round */
  D.forgetDays(); forgetVisitDays(); forgetMetaDays();
  const fresh = await measured(() => get(admin, "/api/admin/overview?range=7d"));
  assert.ok(fresh.rep.lists <= 6); assert.equal(fresh.rep.writes, 0);
  /* 30 Nov 2026 (range speed, intended): the visits of a finished day now come from its SUM (agg/<day>.json,
     netlify/lib/visit-days.mjs), made after the first answer, so a new copy reads one small blob per finished
     day: the sum for the visits, the index for Meta's health keys. It was the index for both. */
  assert.ok(fresh.log.filter((x) => x.op === "get" && (x.key.startsWith("idx/") || x.key.startsWith("agg/"))).length >= 15);
  assert.ok(fresh.log.some((x) => x.op === "get" && x.key.startsWith("agg/")), "the finished days' visits come from their sums");
  assert.deepEqual(fresh.rep.twice, []);
  assert.equal(sums(fresh.json), sums(cold.json));
  assert.ok(fresh.oneRound);
  assert.ok(fresh.ms < fresh.rep.sum / 4, `${Math.round(fresh.ms)} ms for calls worth ${fresh.rep.sum} ms one after another`);
  assert.match(fresh.res.headers.get("server-timing"), /blobs;dur=\d+;desc="\d+ calls, \d+ reused", meta;dur=\d+;desc="from the kept days", total;dur=\d+, send;dur=/);
});

test("a visit made just now is on the next overview and the next Pages numbers (today is never indexed)", async () => {
  const visits = async () => (await (await get(admin, "/api/admin/overview?range=7d")).json()).songs.find((s) => s.id === PAGE);
  const a = await visits();
  const ts = Date.now(), v = "vnewmadeup01";
  await stats.set(eventKey({ type: "view", page: PAGE, src: "direct", country: "br", visitor: v, pv: "pnewmadeup", bot: "-" }, ts, "n1"), "");
  await stats.set(eventKey({ type: "act", page: PAGE, src: "direct", target: "touch", country: "br", visitor: v, pv: "pnewmadeup", bot: "-" }, ts + 500, "n2"), "");
  const b = await visits();
  assert.equal(b.visits, a.visits + 1); assert.equal(b.people, a.people + 1);
  await settle();
});

test("the Pages numbers: this range, the one before and the health keys in one round, no day asked for twice", async () => {
  D.forgetDays();
  for (const k of [...stats._map.keys()]) if (k.startsWith("idx/")) stats._map.delete(k);
  const cold = await measured(() => get(admin, "/api/admin/data?range=7d&link=" + PAGE));
  assert.equal(cold.res.status, 200);
  assert.deepEqual(listedTwice(cold.log), [], "the day both ranges touch is listed once (it was listed twice)");
  D.forgetDays();
  const r = await measured(() => get(admin, "/api/admin/data?range=7d&link=" + PAGE));
  assert.ok(r.oneRound, "it was two rounds of lists and a read in a row");
  assert.deepEqual(r.rep.twice, []); assert.ok(r.rep.lists <= 6);
  assert.ok(r.ms < r.rep.sum / 4, `${Math.round(r.ms)} ms for ${r.rep.sum} ms`);
  const strip = (j) => JSON.stringify({ ...j, generated: 0, metaKey: 0, health: j.health && { ...j.health, last: 0, lastErrorFull: 0 } });
  assert.equal(strip(r.json), strip(cold.json), "the same answer from the index as from the lists");
  assert.ok(r.json.kpis || r.json.visits !== undefined || Object.keys(r.json).length > 5);
});

test("the day index: only finished days, never past 80 days, never without a scope; the 90-day rollup deletes it", async () => {
  const day = (n) => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
  const end = Date.parse(day(1) + "T00:00:00Z") + 86400000;
  assert.equal(D.finished(day(1), end + D.SEAL_MS - 1), false, "not within an hour of the day ending");
  assert.equal(D.finished(day(1), end + D.SEAL_MS), true);
  assert.equal(D.finished(day(0), NOW), false, "never today");
  assert.equal(D.finished(day(D.INDEX_MAX_DAYS + 2), NOW), false, "never a day the 90-day rule is about to fold");
  assert.equal(D.finished("not-a-day", NOW), false);
  assert.equal(D.indexKey(PREFIX, "2026-11-01"), "idx/ev/2026-11-01.json"); assert.equal(D.indexKey(HEALTH_PREFIX, "2026-11-01"), "idx/mh/2026-11-01.json");
  const s = memoryDesk(), d5 = day(5), old = day(85);
  await s.set(PREFIX + d5 + "/a", ""); await s.set(PREFIX + d5 + "/b", ""); await s.set(PREFIX + old + "/z", "");
  let lists = 0; const counted = { ...s, list: async (o) => { lists++; return s.list(o); } };
  D.forgetDays();
  /* no scope (the sample, a test's own store): listed every time, nothing written */
  assert.deepEqual(await D.dayKeys(counted, PREFIX, d5, { now: NOW }), [PREFIX + d5 + "/a", PREFIX + d5 + "/b"]);
  assert.equal(await s.get(D.indexKey(PREFIX, d5)), null); assert.equal(lists, 1);
  /* with a scope: listed once, kept, then one get (another copy of the function) or nothing (the same copy) */
  assert.equal((await D.dayKeys(counted, PREFIX, d5, { now: NOW, scope: "t1" })).length, 2); assert.equal(lists, 2);
  const doc = await s.get(D.indexKey(PREFIX, d5), { type: "json" });
  assert.equal(doc.v, 1); assert.equal(doc.day, d5); assert.deepEqual(doc.keys, [PREFIX + d5 + "/a", PREFIX + d5 + "/b"]);
  assert.equal((await D.dayKeys(counted, PREFIX, d5, { now: NOW, scope: "t1" })).length, 2); assert.equal(lists, 2, "remembered");
  D.forgetDays();
  assert.equal((await D.dayKeys(counted, PREFIX, d5, { now: NOW, scope: "t1" })).length, 2); assert.equal(lists, 2, "from the index blob");
  /* a broken index is not believed; a failing list throws and nothing is kept */
  await s.setJSON(D.indexKey(PREFIX, d5), { v: 1, day: "another-day", keys: ["x"] }); D.forgetDays();
  assert.equal((await D.dayKeys(counted, PREFIX, d5, { now: NOW, scope: "t1" })).length, 2); assert.equal(lists, 3);
  D.forgetDays(); await s.delete(D.indexKey(PREFIX, day(6)));
  await assert.rejects(D.dayKeys({ ...s, list: async () => { throw new Error("the store is down"); } }, PREFIX, day(6), { now: NOW, scope: "t1" }), /down/);
  assert.equal(await s.get(D.indexKey(PREFIX, day(6))), null, "a failed list is never kept as an empty day");
  /* a day past 80: its index (even if one is there) is ignored, and none is written */
  await s.setJSON(D.indexKey(PREFIX, old), { v: 1, day: old, keys: ["stale"] });
  assert.deepEqual(await D.dayKeys(counted, PREFIX, old, { now: NOW, scope: "t1" }), [PREFIX + old + "/z"]);
  /* the 90-day rule: the rollup deletes both index blobs with the raw keys */
  const d95 = day(95);
  await s.set(PREFIX + d95 + "/k", ""); await s.setJSON(D.indexKey(PREFIX, d95), { v: 1, day: d95, keys: [PREFIX + d95 + "/k"] }); await s.setJSON(D.indexKey(HEALTH_PREFIX, d95), { v: 1, day: d95, keys: [] });
  await rollDay(s, d95);
  assert.equal(await s.get(D.indexKey(PREFIX, d95)), null); assert.equal(await s.get(D.indexKey(HEALTH_PREFIX, d95)), null);
  assert.equal((await s.list({ prefix: PREFIX + d95 + "/" })).blobs.length, 0, "and the raw keys, as before");
  D.forgetDays();
});

/* ---------- Edits ---------- */
test("Edits review: the recipes are read side by side, the answer is the same", async () => {
  const store = slow.store("edits-review"), seed = slow.seed("edits-review"), files = [], N = 12;
  for (let i = 0; i < N; i++) {
    const n = "touchme__movie-dialogue__m" + String(i).padStart(2, "0"), t = new Date(NOW - i * 60000).toISOString();
    files.push({ id: "fileMAIN0000" + i, name: n + ".mp4", size: "9000000", createdTime: t }, { id: "filePREV0000" + i, name: n + ".preview.mp4", size: "1500000", createdTime: t }, { id: "fileJSON0000" + i, name: n + ".json", size: "900", createdTime: t });
    if (i % 3 === 0) await seed.setJSON("edit/" + n + ".json", { recipe: { style: "movie-dialogue", song: "touchme", film: "a-made-up-film-2004", tone: "heartbreak" } });
    if (i % 3 === 1) await seed.setJSON("recipe/" + n + ".json", { style: "movie-dialogue", song: "touchme", film: "another-made-up-film-1999", tone: "sensual" });
  }
  let driveReads = 0;
  const drv = { path: async () => "REVIEWFOLDER01", list: async () => files, readJSON: async () => { driveReads++; return { style: "movie-dialogue", song: "touchme", film: "a-third-made-up-film-2011" }; } };
  const ask = () => handleEdits(new Request(ORIGIN + "/api/edits/review", { headers: { cookie } }), { env: (k) => ({ ...ENV, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001" })[k], prod: false, store: () => store, drive: drv });
  const r = await measured(ask);
  assert.equal(r.res.status, 200); assert.equal(r.json.items.length, N);
  assert.equal(driveReads, 4, "only the edits with no recipe anywhere are read from Drive");
  assert.deepEqual(r.json.items.slice(0, 3).map((x) => x.line), ["A Made Up Film (2004) · Heartbreak", "Another Made Up Film (1999) · Sensual", "A Third Made Up Film (2011)"]);
  /* 7 Dec 2026 (bot uploads): + 1, the account groups (which groups have no YouTube channel; no Posts a day set, so no more) */
  assert.equal(r.rep.reads, N + 9, "what the worker told for each, then the kept copy for the 8 without, then the account groups");
  assert.ok(r.ms < r.rep.sum / 2, `${Math.round(r.ms)} ms for ${r.rep.sum} ms of calls (it was one after another)`);
  assert.match(r.res.headers.get("server-timing"), /blobs;dur=\d+;desc="\d+ calls", drive;dur=\d+;desc="6 calls", total;dur=\d+/);
  assert.equal(Object.keys((await seed.get("review.json", { type: "json" })).previews).length, N, "the previews that may be streamed are saved as before");
  /* the second time the four are on the desk: Drive is not read again, the answer is the same */
  const again = await measured(ask);
  assert.equal(driveReads, 4); assert.equal(again.text, r.text);
  /* maxReads still caps Drive, in the list's order */
  const s2 = memoryDesk(); let n2 = 0;
  const got = await E.reviewList(s2, { ...drv, readJSON: async () => { n2++; return { style: "movie-dialogue", song: "touchme", film: "x-2001" }; } }, "ROOTFOLDER0001", NOW, { maxReads: 2 });
  assert.equal(n2, 2); assert.deepEqual(got.items.map((x) => (x.recipe.style ? 1 : 0)).slice(0, 4), [1, 1, 0, 0]);
});

test("Drive: a folder that was found is not looked up again for 10 minutes; a made one and a 404 are never kept", async () => {
  forgetTokens();
  const asked = [];
  let refuse = false;
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes("oauth2")) return Response.json({ access_token: "made-up-access", expires_in: 3600 });
    asked.push(decodeURIComponent(u));
    if (refuse) return new Response("{}", { status: 404 });
    return Response.json({ files: [{ id: "REVIEWFOLDER01", name: "1 Review", mimeType: "application/vnd.google-apps.folder" }] });
  };
  const { generateKeyPairSync } = await import("node:crypto");
  const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }) });
  const d = drive(SA, fetchImpl);
  assert.equal(await d.path("ROOTFOLDER0001", "1 Review"), "REVIEWFOLDER01"); assert.equal(asked.length, 1);
  assert.equal(await d.path("ROOTFOLDER0001", "1 Review"), "REVIEWFOLDER01"); assert.equal(asked.length, 1, "kept");
  assert.equal(await drive(SA, fetchImpl).path("ROOTFOLDER0001", "1 Review"), "REVIEWFOLDER01"); assert.equal(asked.length, 1, "the next request's client too");
  assert.equal(await d.path("ROOTFOLDER0001", "Not There"), null); assert.equal(await d.path("ROOTFOLDER0001", "Not There"), null);
  assert.equal(asked.length, 3, "'not there' is asked again every time");
  await d.path("ROOTFOLDER0001", "1 Review", true); assert.equal(asked.length, 4, "a folder that may be made (approving an edit) is always looked up");
  refuse = true;
  await assert.rejects(d.list("REVIEWFOLDER01"), /wasn't found/);
  refuse = false;
  await d.path("ROOTFOLDER0001", "1 Review"); assert.equal(asked.length, 6, "after a 404 every folder is looked up again");
  assert.equal(PATH_KEEP_MS, 10 * 60 * 1000);
  forgetTokens();
});

/* ---------- the answer itself ---------- */
test("big JSON answers go out packed when the browser asks; the plain text is unchanged", async () => {
  assert.equal(packingFor("gzip, deflate, br"), "br"); assert.equal(packingFor("gzip, deflate"), "gzip");
  assert.equal(packingFor("br;q=0, gzip;q=0.5"), "gzip"); assert.equal(packingFor("identity"), ""); assert.equal(packingFor(null), ""); assert.equal(packingFor("GZIP"), "gzip");
  const data = { text: "a made-up line ".repeat(400), n: [1, 2, 3], accents: "Me Dá Seu Body ✓" };
  const plain = reply(new Request(ORIGIN + "/x"), 200, data, { "Cache-Control": "no-store" });
  assert.equal(plain.headers.get("content-encoding"), null); assert.equal(plain.headers.get("vary"), "Accept-Encoding");
  assert.equal(plain.headers.get("content-type"), "application/json; charset=utf-8"); assert.equal(plain.headers.get("server-timing"), null);
  assert.equal(await plain.text(), JSON.stringify(data));
  for (const [enc, unpack] of [["br", brotliDecompressSync], ["gzip", gunzipSync]]) {
    const res = reply(new Request(ORIGIN + "/x", { headers: { "accept-encoding": enc } }), 200, data, { "Cache-Control": "no-store" }, ["total;dur=5"]);
    assert.equal(res.headers.get("content-encoding"), enc); assert.equal(res.headers.get("vary"), "Accept-Encoding"); assert.equal(res.headers.get("cache-control"), "no-store");
    const body = Buffer.from(await res.arrayBuffer());
    assert.ok(body.length < JSON.stringify(data).length / 5);
    assert.equal(unpack(body).toString("utf8"), JSON.stringify(data), "unpacked, it is the same text byte for byte");
    assert.match(res.headers.get("server-timing"), new RegExp('^total;dur=5, send;dur=\\d+;desc="[0-9.]+ KB to [0-9.]+ KB ' + enc + '"$'));
  }
  const small = reply(new Request(ORIGIN + "/x", { headers: { "accept-encoding": "br" } }), 401, { error: "Not logged in" });
  assert.equal(small.headers.get("content-encoding"), null, "under " + PACK_FROM + " bytes is not worth packing");
  assert.equal(small.status, 401);
  /* the real board, asked the way a browser asks */
  const packed = await get(staff, "/api/staff/board", { "accept-encoding": "gzip, deflate, br" });
  assert.equal(packed.headers.get("content-encoding"), "br");
  const bytes = Buffer.from(await packed.arrayBuffer());
  const board = JSON.parse(brotliDecompressSync(bytes).toString("utf8"));
  assert.ok(Array.isArray(board.messages) && board.needs);
  assert.match(packed.headers.get("server-timing"), /send;dur=\d+;desc="\d+ KB to [0-9.]+ KB br"/);
  for (const [fn, path] of [[admin, "/api/admin/data?range=7d&link=" + PAGE], [admin, "/api/admin/overview?range=7d"], [hq, "/api/hq/data"]]) {
    const res = await get(fn, path, { "accept-encoding": "br" });
    assert.equal(res.headers.get("content-encoding"), "br", path);
    assert.ok(JSON.parse(brotliDecompressSync(Buffer.from(await res.arrayBuffer())).toString("utf8")), path);
  }
  await settle();
});
