/* Switching the date range, fast (30 Nov 2026, Luke: "the part of the site that's slow is when switching between
   all time / today / yesterday / custom etc. On Spotify for Artists it's so fast — can we improve that speed?").

   Measured live before this: a range nobody had picked in the last hour waited for Meta (30 days 3.5 s, a custom
   fortnight 1.2 s), and the page waited for the answer before it drew anything. Now:
     1. Meta's rows are kept BY DAY (netlify/lib/meta-days.mjs): any range, preset or custom, is its days put
        together, with the very same rows and sums as one read of the whole range; a switch asks Meta nothing;
     2. a finished day's visits are summed once (netlify/lib/visit-days.mjs): a range = its kept days + the open
        days' keys, the SAME answer as from every key (visits across midnight included), people = a union;
     3. the sums hold visitor ids, so the 90-day rollup deletes them with the raw keys;
     4. the hourly job keeps both there;
     5. the page keeps each range's last answer, draws it at once on a switch, asks once, quietly, and asks for the
        other ranges ahead when the browser is idle. "Yesterday" is a range.
   Every name, id, key and number here is made up; nothing leaves this machine. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import vm from "node:vm";

/* 28 Dec 2026 (HQ audit): this file read the real clock, and the "All" range starts on a fixed day (ALL_FROM) while the
   hourly job sums the last 80 days: from 31 Dec 2026 the suite went red with no code change. The clock here starts at a
   fixed moment inside those 80 days and runs on from it (so timings still pass), whatever the real date is. */
{
  const Real = Date, shift = Real.parse("2026-12-20T15:00:00Z") - Real.now();
  globalThis.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); }
    static now() { return Real.now() + shift; }
  };
}

const FAKE = new URL("./fixtures/slow-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const { slow } = await import("./fixtures/slow-blobs.mjs");
slow.ms.get = slow.ms.list = slow.ms.set = 0;

const ENV = { ADMIN_KEY: "made-up-password", META_ADS_TOKEN: "made-up-token" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };

/* ---------- a made-up Meta: per day three ads (ad level) or one row (account level), a day with no ads ---------- */
const ADS = ["made-up-ad-0", "made-up-ad-1", "made-up-ad-2"];
const cents = (day, i) => { let h = 7 + i; for (const c of day) h = (h * 31 + c.charCodeAt(0)) % 9973; return 10 + (h % 1990); };
const QUIET_DAY = (d) => d.endsWith("-05"); /* no ad ran on the 5th of a month */
const meta = { calls: [], fail: false };
const metaAnswer = (u) => {
  const url = new URL(String(u)), { since, until } = JSON.parse(url.searchParams.get("time_range")), level = url.searchParams.get("level");
  meta.calls.push({ since, until, level });
  if (meta.fail) return new Response(JSON.stringify({ error: { message: "A made-up refusal", code: 17 } }), { status: 400 });
  const data = [];
  for (let d = since, n = 0; d <= until && n < 900; d = A.addDays(d, 1), n++) {
    if (QUIET_DAY(d)) continue;
    if (level === "account") data.push({ date_start: d, spend: ((cents(d, 0) + cents(d, 1) + cents(d, 2)) / 100).toFixed(2), account_currency: "USD" });
    else ADS.forEach((ad, i) => data.push({ date_start: d, ad_name: ad, adset_name: "made-up set", campaign_name: "made-up campaign", spend: (cents(d, i) / 100).toFixed(2), account_currency: "USD", impressions: String(cents(d, i) * 9), reach: String(cents(d, i) * 7), inline_link_clicks: String(cents(d, i) % 97) }));
  }
  return new Response(JSON.stringify({ data }), { status: 200 });
};
const fakeMeta = async (u) => metaAnswer(u);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => {
  const url = String(u);
  if (url.includes("graph.facebook.com")) return metaAnswer(url);
  if (url.includes("frankfurter")) return new Response(JSON.stringify({ base: "EUR", rates: { "2026-11-03": { USD: 1.1, GBP: 0.85, BRL: 6.1 } } }), { status: 200 });
  return new Response("{}", { status: 500 });
};

const A = await import("../netlify/lib/admin.mjs");
const { memoryDesk } = await import("../netlify/lib/staff-sample.mjs");
const { readMeta } = await import("../netlify/lib/metaread.mjs");
const { capReport, spendReport } = await import("../netlify/lib/metaspend.mjs");
const MD = await import("../netlify/lib/meta-days.mjs");
const VD = await import("../netlify/lib/visit-days.mjs");
const D = await import("../netlify/lib/day-index.mjs");
const { eventKey } = await import("../netlify/lib/stats.mjs");
const { madeUpVisits } = await import("./fixtures/made-up-visits.mjs");
const { makeSession, sessionCookie } = await import("../netlify/lib/session.mjs");
const { SONGS } = await import("../netlify/lib/songs.mjs");
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { rollDay } = await import("../netlify/functions/rollup.mjs");
const { keepDays } = await import("../netlify/functions/pushhourly.mjs");

const ACCOUNT = "100000000000001"; /* a made-up ad account */
const span = (from, to) => { const out = []; for (let d = from; d <= to; d = A.addDays(d, 1)) out.push(d); return out; };
const forgetAll = () => { D.forgetDays(); MD.forgetMetaDays(); VD.forgetVisitDays(); };

/* ================= 1. Meta by day ================= */

/* a moment in the afternoon of 20 Nov 2026, São Paulo */
const T = Date.parse("2026-11-20T18:00:00Z"), TODAY = "2026-11-20", YDAY = "2026-11-19";
const RANGES = { today: [TODAY, TODAY], yesterday: [YDAY, YDAY], "7 days": ["2026-11-14", TODAY], "30 days": ["2026-10-22", TODAY], "all time": ["2026-10-11", TODAY],
  "custom 1 to 15 Nov": ["2026-11-01", "2026-11-15"], "custom, one old day": ["2026-11-05", "2026-11-05"], "custom across two months": ["2026-10-28", "2026-11-03"] };
const songs = [{ id: "songa", title: "Made-up Ad", taps: 40, tapsByAd: { madeupad0: 25, madeupad1: 15 }, tapsByDay: { "2026-11-14": 7, "2026-11-19": 9, [TODAY]: 3 } }, { id: "songb", title: "Another Song", taps: 4, tapsByAd: {}, tapsByDay: {} }];

test("a range put together from kept days = the old one read of that range: the same rows, the same spend per ad, song, day and currency", async () => {
  MD.forgetMetaDays();
  const cache = memoryDesk();
  /* every day is read once (as the hourly job does), then each range is put together from the kept days */
  await MD.warmMetaDays({ cache, token: "t", account: ACCOUNT, now: T, fetchImpl: fakeMeta, maxCalls: 9, levels: { ad: span("2026-10-11", TODAY), account: span("2026-10-11", TODAY) } });
  for (const [name, [since, until]] of Object.entries(RANGES)) {
    const old = await readMeta({ cache: memoryDesk(), token: "t", account: ACCOUNT, since, until, level: "ad", key: `insights/${ACCOUNT}/${since}_${until}.json`, fetchImpl: fakeMeta, now: T });
    meta.calls.length = 0;
    const kept = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: span(since, until), now: T, fetchImpl: fakeMeta });
    assert.deepEqual(meta.calls, [], name + ": nothing is asked of Meta");
    assert.deepEqual(kept.rows, old.rows, name + ": the very same rows, in the same order");
    for (const cur of ["songa", "songb", ""]) assert.deepEqual(spendReport(kept.rows, songs, cur), spendReport(old.rows, songs, cur), name + ": spend per ad, per day, per song, the total and the currency");
    /* the whole account (the cap): the same again */
    const oldCap = await readMeta({ cache: memoryDesk(), token: "t", account: ACCOUNT, since, until, level: "account", key: "cap/x.json", fetchImpl: fakeMeta, now: T });
    const keptCap = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "account", days: span(since, until), now: T, fetchImpl: fakeMeta });
    assert.deepEqual(capReport(keptCap.rows, until), capReport(oldCap.rows, until), name + ": the cap's sums");
  }
  /* day sums: a range's total is its days' totals added up, in the account's own currency, to the cent */
  const all = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: span("2026-11-01", "2026-11-15"), now: T, fetchImpl: fakeMeta });
  const perDay = spendReport(all.rows, [], "").allDays;
  assert.equal(perDay.length, 14, "the 5th had no ad: it is a kept day with no rows, not a day to ask for again");
  assert.equal(Math.round(perDay.reduce((n, d) => n + d.spend * 100, 0)), Math.round(spendReport(all.rows, songs, "songa").total * 100));
  assert.equal(spendReport(all.rows, songs, "songa").currency, "USD");
});

test("Meta's days are kept a calendar month to a blob, and a warm copy of the function does not read a settled month again", async () => {
  MD.forgetMetaDays();
  const inner = memoryDesk(); let gets = 0;
  const cache = { ...inner, get: async (k, o) => { gets++; return inner.get(k, o); } };
  meta.calls.length = 0;
  const first = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: span("2026-10-28", "2026-11-03"), now: T, fetchImpl: fakeMeta });
  assert.deepEqual(meta.calls, [{ since: "2026-10-28", until: "2026-11-03", level: "ad" }], "days with no copy: ONE question for the span");
  assert.equal(first.asked, 1);
  assert.deepEqual([...inner._map.keys()].filter((k) => k.startsWith("days/")).sort(), [`days/${ACCOUNT}/ad/2026-10.json`, `days/${ACCOUNT}/ad/2026-11.json`]);
  const doc = await inner.get(MD.monthKey(ACCOUNT, "ad", "2026-11"), { type: "json" });
  assert.deepEqual(Object.keys(doc.days), ["2026-11-01", "2026-11-02", "2026-11-03"]);
  assert.equal(doc.days["2026-11-02"].rows.length, 3); assert.equal(doc.days["2026-11-02"].at, T);
  /* the same warm copy: those days are settled (read more than 72 h after they ended), so not even the blob is read */
  gets = 0; meta.calls.length = 0;
  const again = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: span("2026-10-28", "2026-11-03"), now: T + 60000, fetchImpl: fakeMeta });
  assert.equal(gets, 0); assert.deepEqual(meta.calls, []); assert.deepEqual(again.rows, first.rows); assert.equal(again.cached, true);
  /* another copy of the function: two blobs, still nothing asked of Meta */
  MD.forgetMetaDays(); gets = 0;
  await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: span("2026-10-28", "2026-11-03"), now: T + 60000, fetchImpl: fakeMeta });
  assert.equal(gets, 2); assert.deepEqual(meta.calls, []);
});

test("how old a day may be: today 10 minutes (shown at once and read after the answer up to 75), a finished day hourly until it is settled, then for good", async () => {
  MD.forgetMetaDays();
  const cache = memoryDesk(), later = [];
  const read = (now, days, after = (p) => later.push(p)) => MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days, now, after, fetchImpl: fakeMeta });
  await read(T, [YDAY, TODAY]);
  meta.calls.length = 0;
  /* 9 minutes on: fresh */
  await read(T + 9 * 60000, [YDAY, TODAY]);
  assert.deepEqual(meta.calls, []); assert.equal(later.length, 0);
  /* 20 minutes on: today's copy is shown AT ONCE, and read again after the answer */
  const soft = await read(T + 20 * 60000, [YDAY, TODAY]);
  assert.equal(soft.asked, 0, "the answer did not wait for Meta"); assert.equal(soft.at, T, "it says how old today's numbers are");
  assert.equal(later.length, 1); await Promise.all(later.splice(0));
  assert.deepEqual(meta.calls, [{ since: TODAY, until: TODAY, level: "ad" }], "one day asked for, after the answer");
  assert.equal((await read(T + 21 * 60000, [TODAY])).at > T, true, "and the next answer has the newer read");
  /* no way to work after the answer (no waitUntil): the due day is read first */
  meta.calls.length = 0;
  const waited = await read(T + 45 * 60000, [TODAY], null);
  assert.equal(waited.asked, 1); assert.equal(meta.calls.length, 1);
  /* two hours on, nobody looked meanwhile: today's copy is too old to show, yesterday's is shown and read again after */
  meta.calls.length = 0;
  const old = await read(T + 3 * 3600000, [YDAY, TODAY]);
  assert.equal(old.asked, 1); assert.deepEqual(meta.calls[0], { since: TODAY, until: TODAY, level: "ad" }, "only today is waited for");
  await Promise.all(later.splice(0));
  assert.deepEqual(meta.calls[1], { since: YDAY, until: YDAY, level: "ad" });
  /* the states by themselves */
  const at = (iso) => Date.parse(iso);
  assert.equal(MD.stateOf("2026-11-10", null, T), "none");
  assert.equal(MD.stateOf("2026-11-10", { at: at("2026-11-12T12:00:00Z"), rows: [] }, T), "old", "read 33 h after it ended: Meta may still correct it");
  assert.equal(MD.stateOf("2026-11-10", { at: at("2026-11-14T04:00:00Z"), rows: [] }, T), "kept", "read 73 h after it ended (03:00 UTC on the 11th): for good");
  assert.equal(MD.stateOf(YDAY, { at: T - 30 * 60000, rows: [] }, T), "fresh");
  assert.equal(MD.stateOf(YDAY, { at: T - 2 * 3600000, rows: [] }, T), "soft");
  assert.equal(MD.stateOf(YDAY, { at: T - 7 * 3600000, rows: [] }, T), "old");
  assert.equal(MD.stateOf(TODAY, { at: T - 11 * 60000, rows: [] }, T), "soft");
  assert.equal(MD.stateOf(TODAY, { at: T - 76 * 60000, rows: [] }, T), "old");
});

test("Meta says no: the kept days are shown however old; a day with no copy at all makes the answer an error; nothing kept is replaced", async () => {
  MD.forgetMetaDays();
  const cache = memoryDesk();
  const before = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: [YDAY, TODAY], now: T, fetchImpl: fakeMeta });
  meta.fail = true;
  try {
    const stale = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: [YDAY, TODAY], now: T + 5 * 3600000, fetchImpl: fakeMeta });
    assert.equal(stale.error, undefined); assert.deepEqual(stale.rows, before.rows); assert.equal(stale.at, T, "and it says when those numbers were read");
    const gap = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: ["2026-11-17", YDAY, TODAY], now: T + 5 * 3600000, fetchImpl: fakeMeta });
    assert.match(gap.error, /made-up refusal/); assert.equal(gap.rows, undefined);
    const health = await cache.get("meta-key/health.json", { type: "json" });
    assert.equal(health.ok, false, "the key line knows about the refusal"); assert.equal(health.lastOk, T);
  } finally { meta.fail = false; }
  assert.equal((await cache.get(MD.monthKey(ACCOUNT, "ad", "2026-11"), { type: "json" })).days[TODAY].at, T);
  /* the made-up sample never asks, whatever is missing */
  meta.calls.length = 0;
  const off = await MD.readDays({ cache: memoryDesk(), token: "sample", account: "0", level: "ad", days: [YDAY, TODAY], now: T, fetchImpl: fakeMeta, offline: true });
  assert.deepEqual(off.rows, []); assert.deepEqual(meta.calls, []);
});

test("the hourly job keeps 90 days of ads and this month of the whole account there, a few questions a run, newest first; then only what can still change", async () => {
  MD.forgetMetaDays();
  const cache = memoryDesk();
  meta.calls.length = 0;
  const first = await MD.warmMetaDays({ cache, token: "t", account: ACCOUNT, now: T, fetchImpl: fakeMeta });
  const ad = meta.calls.filter((c) => c.level === "ad"), acct = meta.calls.filter((c) => c.level === "account");
  assert.deepEqual(ad, [{ since: "2026-10-07", until: TODAY, level: "ad" }, { since: "2026-08-23", until: "2026-10-06", level: "ad" }], "90 days in two questions of at most 45 days, the newest first");
  assert.deepEqual(acct, [{ since: "2026-11-01", until: TODAY, level: "account" }], "the cap's month in one");
  assert.equal(first.ad.days, 90); assert.equal(first.account.days, 20);
  assert.deepEqual(MD.spans(["2026-11-01", "2026-11-02", "2026-11-09", "2026-11-20"]), [["2026-11-20", "2026-11-20"], ["2026-11-09", "2026-11-09"], ["2026-11-01", "2026-11-02"]]);
  /* an hour later: today and the three days Meta may still correct, one question per level */
  meta.calls.length = 0;
  await MD.warmMetaDays({ cache, token: "t", account: ACCOUNT, now: T + 3600000 + 60000, fetchImpl: fakeMeta });
  assert.deepEqual(meta.calls, [{ since: "2026-11-17", until: TODAY, level: "ad" }, { since: "2026-11-17", until: TODAY, level: "account" }]);
  /* five minutes after that: nothing is due */
  meta.calls.length = 0;
  await MD.warmMetaDays({ cache, token: "t", account: ACCOUNT, now: T + 3600000 + 6 * 60000, fetchImpl: fakeMeta });
  assert.deepEqual(meta.calls, []);
  /* 04:00 São Paulo: the last 35 days are read again, so a late correction by Meta arrives */
  const night = Date.parse("2026-11-21T07:05:00Z");
  await MD.warmMetaDays({ cache, token: "t", account: ACCOUNT, now: night, fetchImpl: fakeMeta });
  assert.deepEqual(meta.calls.filter((c) => c.level === "ad"), [{ since: "2026-10-17", until: "2026-11-21", level: "ad" }]);
  /* no key: nothing */
  meta.calls.length = 0;
  assert.deepEqual(await MD.warmMetaDays({ cache, token: "", account: ACCOUNT, now: night, fetchImpl: fakeMeta }), {});
  assert.deepEqual(meta.calls, []);
  /* and after it, a page that switches through every range asks Meta nothing */
  MD.forgetMetaDays();
  for (const [name, [since, until]] of Object.entries(RANGES)) {
    const r = await MD.readDays({ cache, token: "t", account: ACCOUNT, level: "ad", days: span(since, until), now: night + 5 * 60000, fetchImpl: fakeMeta, after: () => assert.fail(name + ": nothing is due") });
    assert.equal(r.asked, 0, name); assert.equal(r.error, undefined);
  }
  assert.deepEqual(meta.calls, []);
});

/* ================= 2. the visits by day ================= */

const PAGES = ["songa", "songb", "home"];
/* a store of made-up visits as it is at `now`, with every sealed day summed */
async function madeUpStore(seed, now, opts = {}) {
  const store = memoryDesk();
  for (const k of madeUpVisits({ now, days: 16, perDay: 45, pages: PAGES, seed, ...opts })) await store.set(k, "");
  forgetAll();
  const view = () => D.dayView(store, { scope: "made-up-" + seed, now });
  const built = await VD.warmVisitDays(view(), { now, budgetMs: 60000 });
  return { store, view, built, today: A.spDay(now), day: (n) => A.addDays(A.spDay(now), -n) };
}
/* everything the Pages answer and the overview take from a summary, as text */
async function shown(V, days, prev, page, until) {
  const cur = V.summary(days, page), pv = V.summary(prev, page, { until }), sums = [A.compact(cur), A.compact(pv), A.adTaps(cur)];
  const log = await V.log(cur);
  if (log) cur._log = log;
  return JSON.stringify({ page: A.dashboard(cur, pv, days, page), sums });
}

test("any range from the kept days = the same range from every key: byte for byte, today, yesterday, presets and custom, visits across midnight included", async () => {
  /* six made-up stores at different times of day (yesterday is still open before 22:00 São Paulo, kept after) */
  const times = ["15:00", "02:10", "23:30", "03:20", "00:40", "12:00"];
  let checked = 0, edges = 0, fromSums = 0;
  for (let seed = 1; seed <= times.length; seed++) {
    const now = Date.parse("2026-11-20T" + times[seed - 1] + ":00Z"), S = await madeUpStore(seed, now);
    const docs = [...S.store._map.keys()].filter((k) => k.startsWith("agg/"));
    for (const k of docs) for (const p of Object.values((await S.store.get(k, { type: "json" })).pages)) edges += p.edge.length;
    /* [first day, last day] counted back from today: today, yesterday, 7 days, 14 days, custom ranges */
    for (const [a, b] of [[0, 0], [1, 1], [2, 2], [6, 0], [13, 0], [9, 3], [5, 5], [4, 3], [12, 8], [3, 1], [1, 0], [7, 7], [8, 2]]) {
      const days = span(S.day(a), S.day(b)), len = days.length, prev = span(S.day(a + len), S.day(b + len)), until = b === 0 ? now - len * 86400000 : undefined;
      const all = [...new Set([...prev, ...days])];
      const keys = await VD.visits(S.view(), { days: all, now, until, raw: true });
      const kept = await VD.visits(S.view(), { days: all, now, until, logDays: days });
      assert.equal(keys.kept, 0);
      fromSums += kept.kept;
      for (const page of PAGES) { assert.equal(await shown(kept, days, prev, page, until), await shown(keys, days, prev, page, until), `store ${seed}, ${S.day(a)} to ${S.day(b)}, ${page}`); checked++; }
    }
  }
  assert.equal(checked, 6 * 13 * 3);
  assert.ok(fromSums > 400, "the ranges really were put together from the kept days (" + fromSums + ")");
  assert.ok(edges > 100, "and the made-up visits really cross midnight: their keys are kept apart (" + edges + ")");
});

test("people are the union of the days, never their sum; a visit across midnight is one visit, with its tap", async () => {
  const now = Date.parse("2026-11-20T15:00:00Z"), store = memoryDesk(), view = () => D.dayView(store, { scope: "made-up-union", now });
  const put = (type, visitor, pv, ts, extra = {}) => store.set(eventKey({ type, page: "songa", src: "meta", country: "br", visitor, pv, bot: "-", target: type === "click" ? "spotify" : type === "act" ? "touch" : undefined, ...extra }, ts, "r" + ts), "");
  const noon = (d) => Date.parse(d + "T15:00:00Z"), midnight17 = Date.parse("2026-11-17T03:00:00Z");
  /* one person on the 15th, 16th and 17th; another only on the 16th */
  for (const [d, v] of [["2026-11-15", "vanna"], ["2026-11-16", "vanna"], ["2026-11-17", "vanna"], ["2026-11-16", "vbento"]]) {
    await put("view", v, "p" + d + v, noon(d)); await put("act", v, "p" + d + v, noon(d) + 900);
  }
  /* a third opens the page two minutes before the midnight of the 17th, touches and taps after it, and reloads */
  await put("view", "vcaio", "pcaio1", midnight17 - 120000);
  await put("act", "vcaio", "pcaio1", midnight17 + 30000);
  await put("click", "vcaio", "pcaio1", midnight17 + 60000, { meta: 1, ms: 2500 });
  await put("view", "vcaio", "pcaio2", midnight17 + 10 * 60000); await put("act", "vcaio", "pcaio2", midnight17 + 10 * 60000 + 500);
  forgetAll();
  assert.deepEqual((await VD.warmVisitDays(view(), { now, budgetMs: 60000 })).filter((d) => d >= "2026-11-15" && d <= "2026-11-17").sort(), ["2026-11-15", "2026-11-16", "2026-11-17"]);
  const days = ["2026-11-15", "2026-11-16", "2026-11-17"];
  const V = await VD.visits(view(), { days, now });
  assert.equal(V.kept, 3, "all three days come from their sums");
  const s = V.summary(days, "songa");
  assert.equal(s.unique, 3, "Anna came on three days and is one person");
  assert.deepEqual(days.map((d) => s.days[d].u), [1, 3, 1], "each day by itself: 1, 3 and 1 people (Caio's visit began on the 16th), which add up to 5");
  assert.equal(s.visits, 5, "Caio's two loads either side of midnight are ONE visit (a reload within 30 minutes), not two");
  assert.equal(s.taps, 1); assert.equal(s.tapUnique, 1); assert.equal(s.reloads, 1);
  assert.equal(s.days["2026-11-16"].v, 3, "his visit counts on the day it began"); assert.equal(s.days["2026-11-17"].t, 1, "his tap on the day he tapped");
  /* one day at a time the same split as from the keys: the 16th has his page view (touched after midnight: not counted that day) */
  const one = await VD.visits(view(), { days, now, raw: true });
  for (const d of days) assert.equal(JSON.stringify(A.compact(V.summary([d], "songa"))), JSON.stringify(A.compact(one.summary([d], "songa"))), d);
  /* how it is kept: Caio's keys apart on both days, everybody else summed, the day's visitor ids for the union */
  const agg16 = JSON.parse(JSON.stringify(await store.get(VD.aggKey("2026-11-16"), { type: "json" }))).pages.songa;
  assert.equal(agg16.edge.length, 1); assert.match(agg16.edge[0], /\/vcaio\//);
  assert.deepEqual(agg16.u.slice().sort(), ["vanna", "vbento"]); assert.equal(agg16.s.visits, 2);
  const agg17 = (await store.get(VD.aggKey("2026-11-17"), { type: "json" })).pages.songa;
  assert.equal(agg17.edge.length, 4); assert.deepEqual(agg17.u, ["vanna"]);
  /* the plain rule that finds them */
  const ev = (visitor, pv, ts) => ({ visitor, pv, ts });
  assert.deepEqual([...VD.crossers([ev("a", "p1", 1000)], [ev("a", "p2", 1000 + 29 * 60000)])], ["a"], "29 minutes apart across midnight");
  assert.deepEqual([...VD.crossers([ev("a", "p1", 1000)], [ev("a", "p2", 1000 + 31 * 60000)])], [], "31 minutes: two visits anyway");
  assert.deepEqual([...VD.crossers([ev("a", "p1", 1000)], [ev("a", "p1", 1000 + 5 * 3600000)])], ["a"], "one page load on both days, however far apart");
  assert.deepEqual([...VD.crossers([ev("a", "p1", 1000), ev("b", "p9", 500)], [ev("c", "p1", 1000 + 5 * 3600000)])].sort(), ["a", "c"], "two ids on that page load: both");
});

test("the visit log of a range from the kept days: its newest 300 rows and the full count, read from at most the newest days", async () => {
  const now = Date.parse("2026-11-20T15:00:00Z"), S = await madeUpStore(9, now, { perDay: 260, people: 500 });
  const days = span(S.day(13), S.day(0));
  const keys = await VD.visits(S.view(), { days, now, raw: true }), kept = await VD.visits(S.view(), { days, now, logDays: days });
  const a = keys.summary(days, "songa"), b = kept.summary(days, "songa"), log = await kept.log(b);
  assert.equal(await keys.log(a), null, "built from the keys alone: the rows are made as before");
  assert.equal(log.rows.length, 300); assert.equal(log.total, A.visitLog(a).length); assert.ok(log.total > 600);
  assert.deepEqual(log.rows, A.visitLog(a).slice(0, 300));
  const store = S.store, logBlobs = [...store._map.keys()].filter((k) => k.startsWith("agglog/"));
  assert.ok(logBlobs.length >= 12);
  /* the Pages answer takes the ready-made rows and count */
  b._log = log;
  const d = A.dashboard(b, kept.summary([], "songa"), days, "songa");
  assert.equal(d.log.length, 300); assert.equal(d.logTotal, log.total);
});

test("the sums hold visitor ids: they are never kept or read past 80 days, bots and the CSV never use them, and the 90-day rollup deletes them with the raw keys", async () => {
  const now = Date.parse("2026-11-20T15:00:00Z");
  assert.equal(VD.sealed("2026-11-19", now), false, "yesterday is still open: its last UTC day is today");
  assert.equal(VD.sealed("2026-11-18", now), true);
  assert.equal(VD.sealed("2026-11-19", Date.parse("2026-11-21T01:00:00Z")), true, "sealed an hour after its last UTC day ended (22:00 São Paulo)");
  assert.equal(VD.sealed("2026-08-25", now), false, "86 days old: read from its keys, never from a sum");
  const store = memoryDesk();
  const old = Date.parse("2026-08-25T15:00:00Z"), recent = Date.parse("2026-11-10T15:00:00Z");
  for (const ts of [old, recent]) for (const [type, target] of [["view", undefined], ["act", "touch"]]) await store.set(eventKey({ type, target, page: "songa", src: "meta", country: "br", visitor: "vmadeup", pv: "p" + ts, bot: "-" }, ts + (type === "act" ? 500 : 0), "r" + type), "");
  forgetAll();
  const log = [], watched = { ...store, get: async (k, o) => { log.push(k); return store.get(k, o); } };
  const view = () => D.dayView(watched, { scope: "made-up-old", now });
  const built = await VD.warmVisitDays(view(), { now, budgetMs: 60000 });
  assert.ok(built.includes("2026-11-10")); assert.ok(!built.some((d) => d < "2026-08-31"), "nothing older than 80 days is summed");
  assert.deepEqual(await VD.buildDays(view(), ["2026-08-25", "2026-11-19"], { now }), [], "nor a day that is not sealed");
  assert.equal(store._map.has(VD.aggKey("2026-08-25")), false);
  /* a range reaching back past 80 days: that day comes from its keys, and its sum is not even looked for */
  forgetAll(); log.length = 0;
  const V = await VD.visits(view(), { days: ["2026-08-25", "2026-11-10"], now });
  assert.equal(V.summary(["2026-08-25", "2026-11-10"], "songa").visits, 2);
  assert.ok(log.includes(VD.aggKey("2026-11-10"))); assert.ok(!log.includes(VD.aggKey("2026-08-25")));
  /* "Show everyone" and the CSV: the keys alone */
  forgetAll(); log.length = 0;
  const raw = await VD.visits(view(), { days: ["2026-11-10"], now, raw: true });
  assert.equal(raw.summary(["2026-11-10"], "songa", { bots: true }).visits, 1);
  assert.equal(log.filter((k) => k.startsWith("agg")).length, 0);
  assert.throws(() => V.summary(["2026-11-10"], "songa", { bots: true }), /not loaded from its keys/, "a kept day can never answer for the bots by mistake");
  /* a store that is not a named real one (the made-up sample): never summed, never read from a sum */
  const plain = await VD.visits(D.dayView(store, { now }), { days: ["2026-11-10"], now });
  assert.equal(plain.kept, 0); assert.equal(plain.summary(["2026-11-10"], "songa").visits, 1);
  /* the rollup: a UTC day's raw keys go, and with them the sums of that São Paulo day and of the one before
     (which ends three hours into it) */
  for (const d of ["2026-11-09", "2026-11-10", "2026-11-11"]) assert.ok(store._map.has(VD.aggKey(d)) && store._map.has(VD.logKey(d)), d + " was summed");
  await rollDay(store, "2026-11-10");
  for (const d of ["2026-11-09", "2026-11-10"]) { assert.equal(store._map.has(VD.aggKey(d)), false, d); assert.equal(store._map.has(VD.logKey(d)), false, d); }
  assert.ok(store._map.has(VD.aggKey("2026-11-11")), "the next day's sum goes with its own keys");
  assert.equal([...store._map.keys()].filter((k) => k.startsWith("ev/2026-11-10/")).length, 0);
  assert.match(readFileSync(new URL("../netlify/functions/rollup.mjs", import.meta.url), "utf8"), /aggKey\(day\), logKey\(day\), aggKey\(before\), logKey\(before\)/);
});

/* ================= 3. the answers themselves ================= */

const NOW = Date.now(), ORIGIN = "https://badscandal.com", SONG = SONGS[0].slug;
const cookie = sessionCookie(await makeSession(ENV.ADMIN_KEY)).split(";")[0];
const later = [];
const ctx = { ip: "203.0.113.5", deploy: { context: "production" }, waitUntil: (p) => { later.push(Promise.resolve(p).catch(() => {})); } };
const plain = { ip: "203.0.113.5", deploy: { context: "production" } };
const settle = async () => { while (later.length) await Promise.all(later.splice(0)); };
async function asked(path) {
  slow.reset(); meta.calls.length = 0;
  const res = await admin(new Request(ORIGIN + path, { headers: { cookie } }), ctx), text = await res.text();
  const log = slow.log.slice(), calls = meta.calls.slice();
  await settle();
  return { res, json: JSON.parse(text), log, meta: calls, lists: log.filter((r) => r.op === "list").length, timing: res.headers.get("server-timing") || "" };
}
const stats = slow.seed("stats"), metaCache = slow.seed("meta-cache");
for (const k of madeUpVisits({ now: NOW, days: 40, perDay: 30, pages: [SONG, (SONGS[1] || SONGS[0]).slug, "home"], seed: 77 })) await stats.set(k, "");
const today = A.spDay(NOW), yday = A.addDays(today, -1);
const QUERIES = { today: "range=today", yesterday: "range=yesterday", "7d": "range=7d", "30d": "range=30d", all: "range=all", custom: `range=custom&from=${A.addDays(today, -19)}&to=${A.addDays(today, -6)}` };
/* an answer without what changes from one read to the next (the moment, how long ago Meta was read) */
const numbers = (j) => JSON.stringify(j, (k, v) => (["generated", "fetched", "metaKey", "agoMs", "last", "lastErrorFull"].includes(k) ? undefined : v));

test("after the hourly job, a switch through every range asks Meta nothing, lists only today, and gives the very numbers it gave from the keys", async () => {
  forgetAll();
  const before = {};
  for (const [name, q] of Object.entries(QUERIES)) {
    /* a function copy that remembers nothing and a store with no sums yet: every day from its keys */
    for (const k of [...stats._map.keys()]) if (k.startsWith("agg")) stats._map.delete(k);
    forgetAll();
    slow.reset(); meta.calls.length = 0;
    /* (no waitUntil here, so nothing is summed behind these answers: the hourly job does it below) */
    const o = await admin(new Request(ORIGIN + "/api/admin/overview?" + q, { headers: { cookie } }), plain), ov = await o.json();
    assert.equal([...stats._map.keys()].filter((k) => k.startsWith("agg")).length, 0);
    const d = await admin(new Request(ORIGIN + "/api/admin/data?link=" + SONG + "&" + q, { headers: { cookie } }), plain), data = await d.json();
    before[name] = { ov, data };
    assert.equal(o.status, 200); assert.equal(d.status, 200);
  }
  await settle();
  for (const k of [...stats._map.keys()]) if (k.startsWith("agg")) stats._map.delete(k);
  forgetAll();
  const kept = await keepDays({ env: (k) => ENV[k], now: Date.now(), stats: slow.seed("stats"), cache: metaCache, fetchImpl: fakeMeta });
  assert.ok(kept.visits.length >= 35, kept.visits.length + " days of visits summed");
  assert.equal(kept.meta.ad.error, null);
  for (const [name, q] of Object.entries(QUERIES)) {
    for (const [what, path] of [["ov", "/api/admin/overview?" + q], ["data", "/api/admin/data?link=" + SONG + "&" + q]]) {
      const r = await asked(path);
      assert.equal(r.res.status, 200);
      assert.deepEqual(r.meta, [], name + " " + what + ": Meta is not asked");
      assert.ok(r.lists <= 4, name + " " + what + ": only the days still growing are listed (" + r.lists + ")");
      assert.match(r.timing, /meta;dur=\d+;desc="from the kept days"/);
      assert.equal(numbers(r.json), numbers(before[name][what]), name + " " + what + ": the same numbers as from the keys");
      if (what === "ov" && name !== "today") assert.ok(r.log.some((x) => x.op === "get" && x.key.startsWith("agg/")) || r.log.every((x) => !x.key.startsWith("idx/ev/")), "from the sums");
    }
  }
  /* something really was counted and spent in those answers */
  assert.ok(before.all.ov.songs.find((s) => s.id === SONG).visits > 100);
  assert.ok(before["30d"].ov.spend.total > 0); assert.equal(before["30d"].ov.spend.currency, "USD");
  assert.ok(before["30d"].data.spend.connected); assert.ok(before.all.data.log.length > 50);
});

test("Yesterday is a range: one finished day against the day before, the same numbers as picking that day by hand", async () => {
  assert.deepEqual(A.resolveRange({ range: "yesterday" }, Date.parse("2026-11-20T18:00:00Z")), { range: "yesterday", days: ["2026-11-19"], prev: ["2026-11-18"] });
  assert.deepEqual(A.resolveRange({ range: "yesterday" }, Date.parse("2026-11-20T02:00:00Z")).days, ["2026-11-18"], "São Paulo's yesterday, not UTC's");
  const y = await asked("/api/admin/overview?range=yesterday"), c = await asked(`/api/admin/overview?range=custom&from=${yday}&to=${yday}`);
  assert.equal(y.json.range, "yesterday"); assert.equal(y.json.days, 1); assert.equal(y.json.from, yday); assert.equal(y.json.to, yday);
  assert.equal(numbers({ ...y.json, range: "" }), numbers({ ...c.json, range: "" }));
  assert.equal(y.json.prev.days, 1); assert.notEqual(y.json.prev.visits, null, "it has a day before to compare with");
  const p = await asked("/api/admin/data?range=yesterday&link=" + SONG);
  assert.equal(p.json.range, "yesterday"); assert.equal(p.json.spark.unit, "hour", "one day: by the hour");
  /* the made-up sample too, without Meta or a real store */
  meta.calls.length = 0;
  const s = await asked("/api/admin/overview?range=yesterday&sample=1");
  assert.equal(s.json.sample, true); assert.equal(s.json.range, "yesterday"); assert.ok(s.json.spend.total > 0); assert.deepEqual(s.meta, []);
  const week = await asked("/api/admin/overview?range=7d&sample=1"), month = await asked("/api/admin/overview?range=30d&sample=1");
  const dayOf = (j, d) => j.spend.days.find((x) => x.d === d).spend;
  assert.equal(dayOf(week.json, yday), dayOf(month.json, yday), "a made-up day costs the same in every range");
});

test("a day's sum that is not there yet is no problem: the answer comes from its keys, and the day is summed AFTER the answer", async () => {
  await settle();
  const day = A.addDays(today, -4);
  stats._map.delete(VD.aggKey(day)); stats._map.delete(VD.logKey(day));
  forgetAll();
  slow.reset(); meta.calls.length = 0;
  const res = await admin(new Request(ORIGIN + "/api/admin/overview?range=7d", { headers: { cookie } }), ctx);
  assert.equal(res.status, 200);
  assert.equal(slow.log.filter((r) => r.op === "set" && r.key === VD.aggKey(day)).length, 0, "not while the answer is being built");
  assert.equal(stats._map.has(VD.aggKey(day)), false);
  await settle();
  assert.equal(stats._map.has(VD.aggKey(day)), true, "summed once the answer was out");
  assert.equal(stats._map.has(VD.logKey(day)), true);
  /* the hourly step never throws, with or without a key */
  const nothing = await keepDays({ env: () => "", now: Date.now(), stats: slow.seed("stats"), cache: metaCache, fetchImpl: fakeMeta });
  assert.deepEqual(nothing.meta, {}); assert.deepEqual(nothing.visits, []);
  const broken = await keepDays({ env: (k) => ENV[k], now: Date.now(), stats: { list: async () => { throw new Error("made-up outage"); } }, cache: { get: async () => { throw new Error("made-up outage"); }, setJSON: async () => {} }, fetchImpl: async () => { throw new Error("no network"); } });
  assert.deepEqual(broken.visits, []);
  assert.match(readFileSync(new URL("../netlify/functions/pushhourly.mjs", import.meta.url), "utf8"), /await keepDays\(\{ env, now, stats: getStore\("stats"\), cache: getStore\("meta-cache"\) \}\);\n\};/, "it runs last in the hourly job");
});

/* ================= 4. the page ================= */

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), HQJS = read("js/hq.js"), STAFF = read("js/hq-staff.js"), PAGESJS = read("js/hq-pages.js"), WS = read("js/hq-workspaces.js"), EDITS = read("js/hq-edits.js");
const sample = async (path) => (await admin(new Request(ORIGIN + path, { headers: { cookie } }), { ip: "203.0.113.5", deploy: { context: "production" } })).json();
const PRESETS = ["today", "yesterday", "7d", "30d", "all"];
const OV = {}, PG = {};
for (const r of PRESETS) { OV[r] = await sample("/api/admin/overview?sample=1&range=" + r); PG[r] = await sample("/api/admin/data?sample=1&link=touchme&range=" + r); }
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
globalThis.fetch = realFetch;

/* a made-up page for the scripts to run in (as in tests/hq-speed-page.test.mjs) */
function element(id, page) {
  const cls = new Set(), attrs = {}, on = {};
  let html = "";
  const el = {
    id, hidden: false, textContent: "", value: "", disabled: false, style: {}, dataset: {}, children: [], rows: [], elements: [], options: [], sets: 0, q: {},
    classList: { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c),
      toggle: (c, want) => { const put = want === undefined ? !cls.has(c) : !!want; if (put) cls.add(c); else cls.delete(c); return put; } },
    addEventListener: (t, f) => (on[t] = on[t] || []).push(f), removeEventListener() {},
    setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => (k in attrs ? attrs[k] : null), removeAttribute: (k) => { delete attrs[k]; }, hasAttribute: (k) => k in attrs,
    querySelector: (sel) => (el.q[sel] && el.q[sel][0]) || null, querySelectorAll: (sel) => el.q[sel] || [],
    closest: () => null, focus() {}, click() {}, scrollIntoView() {}, appendChild() {}, removeChild() {}, insertAdjacentHTML() {},
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 640, height: 200 }), getClientRects: () => [1], on
  };
  Object.defineProperty(el, "innerHTML", { get: () => html, set: (v) => { html = String(v); el.sets++; if (page) page.drawn.push(id); } });
  Object.defineProperty(el, "firstChild", { get: () => (html ? {} : null) });
  return el;
}
/* o: view, ls ({key: value} on this device), answer(url) -> { s, j } | a promise of one | undefined (never answers) */
function makePage(o = {}) {
  const page = { calls: [], drawn: [], timers: [], idle: [], els: {} };
  const docOn = {};
  const store = new Map(Object.entries(o.ls || {}));
  const get = (id) => page.els[id] || (page.els[id] = element(id, page));
  const body = element("body", page);
  body.setAttribute("data-view", o.view || "today");
  const document = {
    body, readyState: "interactive", hidden: false, activeElement: null, documentElement: element("html", page),
    getElementById: get, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (t, f) => (docOn[t] = docOn[t] || []).push(f),
    dispatchEvent: (ev) => { (docOn[ev.type] || []).slice().forEach((f) => f(ev)); return true; },
    createElement: () => element("x", page)
  };
  const sandbox = {
    document, location: { hash: "#" + (o.view || "today"), pathname: "/hq", search: "", protocol: "https:", origin: ORIGIN }, navigator: o.navigator || {}, console: { error() {}, log() {}, warn() {} },
    history: { state: null, replaceState() {} },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { if (o.full && String(v).length > o.full) throw new Error("QuotaExceededError"); store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); },
      key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } },
    fetch: (url, init) => {
      page.calls.push((init && init.method === "POST" ? "POST " : "") + String(url));
      const a = o.answer ? o.answer(String(url)) : undefined;
      if (!a) return new Promise(() => {});
      return Promise.resolve(a).then((x) => ({ status: x.s || 200, json: async () => x.j }));
    },
    setTimeout: (f, ms) => { page.timers.push({ f, ms: ms || 0 }); return page.timers.length; },
    clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, dispatchEvent() { return true; },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = (init && init.detail) || null; } },
    Event: class { constructor(type) { this.type = type; } },
    URLSearchParams, URL, Intl, Promise, Date, Math, JSON, Number, String, Object, Array, RegExp, isFinite, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    HQLib: L
  };
  sandbox.requestIdleCallback = (f) => { page.idle.push(f); return page.idle.length; };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const [name, src] of [["js/hq.js", HQJS], ["js/hq-staff.js", STAFF], ["js/hq-workspaces.js", WS], ["js/hq-edits.js", EDITS], ["js/hq-pages.js", PAGESJS]]) vm.runInContext(src, sandbox, { filename: name });
  Object.assign(page, {
    sandbox, body, store, el: get, HQ: sandbox.HQ,
    ready: async () => { document.dispatchEvent({ type: "DOMContentLoaded" }); await flush(); },
    show: async (tab) => { body.setAttribute("data-view", tab); document.dispatchEvent({ type: "hq:view", detail: { tab, view: get(tab), again: false } }); await flush(); },
    api: (path) => page.calls.filter((u) => u.startsWith(path)),
    /* the browser is idle: every waiting job runs, and the ones they queue, until none is left */
    idleAll: async () => { for (let i = 0; i < 40 && page.idle.length; i++) { page.idle.splice(0).forEach((f) => f()); await flush(); } }
  });
  return page;
}
const rangeOf = (u) => new URL(ORIGIN + u).searchParams.get("range");
/* the made-up answers for every range; `hold` = the ranges whose answer waits until release(range) */
function answers(hold = [], change = null) {
  const waiting = {};
  const fn = (u) => {
    const base = u.split("?")[0], r = rangeOf(u);
    if (base !== "/api/admin/overview" && base !== "/api/admin/data") return { s: 500, j: {} };
    const j = base === "/api/admin/overview" ? OV[r] : PG[r];
    const out = { s: 200, j: change ? change(base, r, j) : j };
    if (!hold.includes(r)) return out;
    return new Promise((ok) => { (waiting[base + "|" + r] = waiting[base + "|" + r] || []).push(() => ok(out)); });
  };
  fn.release = async (base, r) => { (waiting[base + "|" + r] || []).splice(0).forEach((f) => f()); await flush(); };
  return fn;
}

test("the picker has Yesterday, and the page says it in words", () => {
  const sel = PAGE.slice(PAGE.indexOf('<select id="rangeSel"'), PAGE.indexOf("</select>", PAGE.indexOf('<select id="rangeSel"')));
  assert.deepEqual([...sel.matchAll(/<option value="([^"]+)">([^<]+)</g)].map((m) => m[1] + ":" + m[2]), ["today:Today", "yesterday:Yesterday", "7d:7 days", "30d:30 days", "all:All time", "custom:Custom"]);
  assert.match(HQJS, /\/\^\(today\|yesterday\|7d\|30d\|all\)\$\/\.test\(saved\.range\)/, "a saved Yesterday opens on Yesterday");
  assert.equal(L.adsBySong({ ov: OV.yesterday, rows: [] }).rangeWords, "Yesterday");
  assert.equal(L.tiles({ sheet: null, ov: OV.yesterday })[0].vs, "vs the day before");
  assert.equal(L.tiles({ sheet: null, ov: OV["7d"] })[0].vs, "vs the 7 days before");
});

test("a switch draws the range's kept numbers AT ONCE, before any answer, nothing dimmed, asks once, and does not draw the same numbers twice", async () => {
  const a = answers(["30d"]);
  const p = makePage({ view: "pages", answer: a });
  await p.ready();
  assert.equal(p.el("tilesRange").textContent, "· last 7 days for ads and taps");
  /* 30 days was looked at before: its last answers are kept (here: put there as an earlier visit would have) */
  p.HQ.rangeKeep("ov", "range=30d", OV["30d"]);
  p.HQ.rangeKeep("pages", "range=30d&link=touchme", PG["30d"]);
  const taps7 = p.el("kTaps").textContent, tiles = p.el("tiles").sets, funnel = p.el("funnel").sets;
  p.calls.length = 0;
  p.HQ.setRange("30d");
  /* no flush yet: this is the same tick as the tap */
  assert.equal(p.el("tilesRange").textContent, "· last 30 days for ads and taps", "the page numbers of 30 days are on the page");
  assert.equal(p.el("tiles").sets, tiles + 1);
  assert.equal(p.el("funnel").sets, funnel + 1, "and the picked page's");
  assert.notEqual(p.el("kTaps").textContent, taps7);
  assert.equal(p.el("kTaps").textContent, Math.round(PG["30d"].kpis.taps).toLocaleString("en-US"));
  assert.equal(p.el("pgBody").classList.contains("busy"), false, "nothing is dimmed");
  assert.equal(p.el("pgLoading").hidden, true, "no placeholders");
  await flush();
  assert.deepEqual(p.calls, ["/api/admin/overview?range=30d", "/api/admin/data?range=30d&link=touchme"], "one quiet request each");
  /* the fresh answers are the same numbers (made a moment later): nothing is drawn again */
  const again = (j) => ({ ...j, generated: "2026-11-30T12:00:00.000Z" });
  OV["30d"] = again(OV["30d"]); PG["30d"] = again(PG["30d"]);
  await a.release("/api/admin/overview", "30d"); await a.release("/api/admin/data", "30d");
  assert.equal(p.el("tiles").sets, tiles + 1, "the same page numbers: left as they are");
  assert.equal(p.el("funnel").sets, funnel + 1, "the same Pages numbers: left as they are");
  assert.deepEqual(p.calls.length, 2, "and nothing was asked twice");
  /* back to 7 days: its numbers were kept when they arrived, so they are back at once too */
  p.calls.length = 0;
  p.HQ.setRange("7d");
  assert.equal(p.el("tilesRange").textContent, "· last 7 days for ads and taps");
  assert.equal(p.el("kTaps").textContent, taps7);
  assert.equal(p.el("pgBody").classList.contains("busy"), false);
  await flush();
  assert.deepEqual(p.calls, ["/api/admin/overview?range=7d", "/api/admin/data?range=7d&link=touchme"]);
});

test("fresh numbers that differ replace the kept ones; a range never seen keeps the old numbers up (dimmed on Pages) until its answer", async () => {
  const more = (base, r, j) => (r !== "30d" ? j : base === "/api/admin/data" ? { ...j, kpis: { ...j.kpis, taps: j.kpis.taps + 7 } } : { ...j, songs: j.songs.map((s, i) => (i ? s : { ...s, taps: s.taps + 7 })) });
  const a = answers(["30d", "all"], more);
  const p = makePage({ view: "pages", answer: a });
  await p.ready();
  p.HQ.rangeKeep("ov", "range=30d", OV["30d"]); p.HQ.rangeKeep("pages", "range=30d&link=touchme", PG["30d"]);
  p.HQ.setRange("30d"); await flush();
  const tiles = p.el("tiles").sets, funnel = p.el("funnel").sets;
  await a.release("/api/admin/overview", "30d"); await a.release("/api/admin/data", "30d");
  assert.equal(p.el("tiles").sets, tiles + 1, "other numbers: drawn");
  assert.equal(p.el("funnel").sets, funnel + 1);
  assert.equal(p.el("kTaps").textContent, Math.round(PG["30d"].kpis.taps + 7).toLocaleString("en-US"));
  /* All time was never looked at on this device: nothing to draw yet */
  const before = p.el("kTaps").textContent, f2 = p.el("funnel").sets;
  p.HQ.setRange("all"); await flush();
  assert.equal(p.el("kTaps").textContent, before); assert.equal(p.el("funnel").sets, f2);
  assert.equal(p.el("pgBody").classList.contains("busy"), true, "the numbers on the page are another range's: dimmed until All time answers");
  await a.release("/api/admin/data", "all"); await a.release("/api/admin/overview", "all");
  assert.equal(p.el("pgBody").classList.contains("busy"), false);
  assert.equal(p.el("kTaps").textContent, Math.round(PG.all.kpis.taps).toLocaleString("en-US"));
  assert.equal(p.el("tilesRange").textContent, "· last " + OV.all.days + " days for ads and taps");
});

test("two quick picks: the second range is asked for at once and drawn; the first one's late answer is kept, not drawn", async () => {
  const a = answers(["today", "yesterday"]);
  const p = makePage({ view: "pages", answer: a });
  await p.ready();
  p.calls.length = 0;
  p.HQ.setRange("today"); await flush();
  p.HQ.setRange("yesterday"); await flush();
  assert.deepEqual(p.api("/api/admin/data"), ["/api/admin/data?range=today&link=touchme", "/api/admin/data?range=yesterday&link=touchme"], "Yesterday did not wait for Today's answer");
  await a.release("/api/admin/data", "yesterday"); await a.release("/api/admin/overview", "yesterday");
  const funnel = p.el("funnel").sets, tiles = p.el("tiles").sets;
  assert.equal(p.el("kTaps").textContent, Math.round(PG.yesterday.kpis.taps).toLocaleString("en-US"));
  assert.equal(p.el("tilesRange").textContent, "· yesterday for ads and taps");
  /* Today's answers arrive late */
  await a.release("/api/admin/data", "today"); await a.release("/api/admin/overview", "today");
  assert.equal(p.el("funnel").sets, funnel, "not drawn over Yesterday"); assert.equal(p.el("tiles").sets, tiles);
  assert.equal(p.el("kTaps").textContent, Math.round(PG.yesterday.kpis.taps).toLocaleString("en-US"));
  /* but kept: going to Today now draws them at once */
  p.HQ.setRange("today");
  assert.equal(p.el("kTaps").textContent, Math.round(PG.today.kpis.taps).toLocaleString("en-US"));
  assert.equal(p.el("tilesRange").textContent, "· today for ads and taps");
});

test("when the first view has drawn and the browser is idle, the other ranges are asked for ahead, one at a time, and kept; never with Save-Data", async () => {
  const a = answers();
  const p = makePage({ view: "today", answer: a });
  await p.ready();
  assert.deepEqual(p.api("/api/admin/overview"), ["/api/admin/overview?range=7d"], "opening asks for the picked range only");
  assert.equal(p.api("/api/admin/data").length, 0);
  const tiles = p.el("tiles").sets;
  await p.idleAll();
  assert.deepEqual(p.api("/api/admin/overview").slice(1), ["today", "yesterday", "30d", "all"].map((r) => "/api/admin/overview?range=" + r), "the other four, in the picker's order");
  assert.deepEqual(p.api("/api/admin/data"), ["7d", "today", "yesterday", "30d", "all"].map((r) => "/api/admin/data?range=" + r + "&link=" + (r === "7d" ? "" : "touchme")), "then the picked page: its own range first (the warm-up), then the others");
  assert.equal(p.el("tiles").sets, tiles, "nothing of it is drawn");
  for (const r of PRESETS) { assert.ok(p.HQ.rangeKept("ov", "range=" + r), r + " page numbers kept"); if (r !== "7d") assert.ok(p.HQ.rangeKept("pages", "range=" + r + "&link=touchme"), r + " Pages numbers kept"); }
  /* on this device too, the log cut short, the newest eight of a kind, and Log out forgets them */
  const keys = [...p.store.keys()].filter((k) => k.startsWith("bs_hq_last_r:"));
  assert.equal(keys.filter((k) => k.startsWith("bs_hq_last_r:ov:")).length, 5);
  assert.ok(JSON.parse(p.store.get("bs_hq_last_r:pages:range=all&link=touchme")).j.log.length <= 150);
  /* so the first switch to any of them already has numbers: drawn in the same tick */
  p.HQ.setRange("all");
  assert.equal(p.el("tilesRange").textContent, "· last " + OV.all.days + " days for ads and taps");
  /* the next refresh does not ask ahead again (the copies are minutes old) */
  const n = p.calls.length;
  await p.HQ.refresh(); await flush(); await p.idleAll();
  assert.deepEqual(p.calls.slice(n).filter((u) => u.startsWith("/api/admin/") && rangeOf(u) !== "all"), []);
  /* one request at a time: the next range waits for the answer before it */
  const slowA = answers(["today"]);
  const q = makePage({ view: "today", answer: slowA });
  await q.ready(); await q.idleAll();
  assert.deepEqual(q.api("/api/admin/overview"), ["/api/admin/overview?range=7d", "/api/admin/overview?range=today"]);
  await slowA.release("/api/admin/overview", "today"); await q.idleAll();
  assert.equal(q.api("/api/admin/overview").length, 5);
  /* a connection set to save data is left alone */
  const saver = makePage({ view: "today", navigator: { connection: { saveData: true } }, answer: answers() });
  await saver.ready(); await saver.idleAll();
  assert.deepEqual(saver.api("/api/admin/overview"), ["/api/admin/overview?range=7d"]); assert.equal(saver.api("/api/admin/data").length, 0);
});

test("the kept ranges live on the device between visits, never in the sample, are trimmed when the device is full, and Log out forgets them", async () => {
  /* a new visit: 30 days comes back from this device before the network answers */
  const kept = { "bs_hq_last_r:ov:range=30d": JSON.stringify({ at: Date.now() - 3600000, q: "range=30d", j: OV["30d"] }), "bs_hq_last_r:pages:range=30d&link=touchme": JSON.stringify({ at: Date.now() - 3600000, q: "range=30d&link=touchme", j: PG["30d"] }),
    bs_admin_view: JSON.stringify({ range: "7d", link: "touchme" }), bs_hq_last_ov: JSON.stringify({ at: Date.now() - 60000, q: "range=7d", j: OV["7d"] }) };
  const p = makePage({ view: "pages", ls: kept });
  await p.ready();
  p.HQ.setRange("30d");
  assert.equal(p.el("tilesRange").textContent, "· last 30 days for ads and taps");
  assert.equal(p.el("kTaps").textContent, Math.round(PG["30d"].kpis.taps).toLocaleString("en-US"));
  /* only the newest eight of a kind stay on the device */
  for (let i = 0; i < 12; i++) p.HQ.rangeKeep("ov", "range=custom&from=2026-10-" + String(10 + i) + "&to=2026-10-30", OV["7d"]);
  assert.equal([...p.store.keys()].filter((k) => k.startsWith("bs_hq_last_r:ov:")).length, 8);
  assert.ok(p.HQ.rangeKept("ov", "range=custom&from=2026-10-21&to=2026-10-30"), "the newest is there");
  /* a device that says it is full: the page carries on, the copy stays in memory for this visit */
  const full = makePage({ view: "today", full: 2000 });
  await full.ready();
  full.HQ.rangeKeep("ov", "range=30d", OV["30d"]);
  assert.ok(full.HQ.rangeKept("ov", "range=30d")); assert.equal([...full.store.keys()].filter((k) => k.startsWith("bs_hq_last_r:")).length, 0);
  /* Log out sweeps every bs_hq_last_* key, these included, and the memory */
  assert.match(HQJS, /k\.indexOf\("bs_hq_last_"\) === 0/);
  assert.match(HQJS, /function forget\(\) \{[\s\S]{0,400}rmem = \{\};/);
  for (const k of ["bs_hq_last_r:", "bs_hq_last_ridx"]) assert.ok(k.startsWith("bs_hq_last_"));
  /* two answers with the same numbers are the same text whatever the moment they were made */
  assert.equal(p.HQ.stable({ a: 1, generated: "x", spend: { total: 2, fetched: "10:00" }, metaKey: { state: "ok", text: "read 3 min ago" }, health: { last: { agoMs: 5 } } }),
    p.HQ.stable({ a: 1, generated: "y", spend: { total: 2, fetched: "10:05" }, metaKey: { state: "ok", text: "read 8 min ago" }, health: { last: { agoMs: 9 } } }));
  assert.notEqual(p.HQ.stable({ a: 1 }), p.HQ.stable({ a: 2 }));
});

test("the charts' drawing code is untouched by this: the Pages script still draws through show() and HQNumbers rolls what changed", () => {
  assert.match(PAGESJS, /function show\(j\) \{[\s\S]{0,700}window\.HQNumbers\.scan\(\$\("pages"\)\)/);
  assert.match(PAGESJS, /function put\(j, q, kept\) \{ var now = query\(\) === q; show\(j\);/);
  assert.doesNotMatch(HQJS + PAGESJS, /prefers-reduced-motion/);
});
