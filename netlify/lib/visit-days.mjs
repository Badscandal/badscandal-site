/* The visits of a finished day, added up ONCE (30 Nov 2026, Luke: "the part of the site that's slow is when
   switching between all time / today / yesterday / custom etc. On Spotify for Artists it's so fast").

   Every number on Pages and Songs is built from the visit counter's keys (netlify/lib/stats.mjs), and until now
   every answer built them again from every key of every day in the range: "All time" read and summed seven
   weeks of keys, five times per song, on each switch. But a São Paulo day that is over never changes. So each
   finished day is summed once and kept as two blobs in the `stats` store:

     agg/<day>.json      { v: 1, day, made, last, pages: { <page>: { s, u, tu, sm, o, n, edge } } }
     agglog/<day>.json   { v: 1, day, pages: { <page>: [[start, row], …] } }      (the visit log's newest 300)

   and a range = its kept days added together + the raw keys of the days that are still open (today, and
   yesterday until its last UTC day is sealed). People are never added up: `u` is the day's visitor ids, and a
   range's people = the size of the union, as it always was (somebody who came on Monday and on Tuesday is one
   person over the two days).

   The answers are the SAME answers, not near ones. The one thing that ties two days together is a visit that
   runs across midnight: reloads within 30 minutes are one visit, and a tap belongs to the page load it came
   from. Summed day by day those would be counted twice or lose their tap. So a day keeps apart the few
   visitors who touch a midnight (`edge`: their raw keys, not their sums), found by looking at the day before
   and the day after: anybody (or any page load) with something on both sides of a midnight less than 30
   minutes apart, or a page load with events on both days. A range sums its `s` blocks and runs the edge keys
   of its days, together with the open days' keys, through the usual summarize(). Each list also remembers
   when a name first came into it (`o`), so equal rows come out in the order they always did.
   What can still differ, by one visit: a page left open across midnight and first touched AFTER that day was
   summed (22:00 São Paulo the next day at the earliest): the load stays a no-touch load on its day and the
   tap counts on its own day, exactly as when a range's edge falls between the two.

   The 90-day rule (privacy page): these blobs hold visitor ids, so they follow the raw keys. A day is summed
   and read only while its UTC days may be indexed (netlify/lib/day-index.mjs: finished and at most 80 days
   old), and netlify/functions/rollup.mjs deletes both blobs with the raw keys of the same day. "Show
   everyone" (bots too), the CSV and the made-up sample never use them: they are built from the keys as before.

   visits(store, o) loads what a request needs and gives summary(days, page, opts) (summarize()'s answer),
   log(s) and lastEventAt(). warmVisitDays() is the hourly job's part: every sealed day that has no sum yet. */
import { addDays, compact, loadKey, logRow, mergeSummary, SESSION_GAP, spDay, spDayFast, summarize, utcDaysFor } from "./admin.mjs";
import { finished } from "./day-index.mjs";
import { parseKey, PREFIX } from "./stats.mjs";

export const AGG_PREFIX = "agg/", LOG_PREFIX = "agglog/";
export const aggKey = (day) => AGG_PREFIX + day + ".json";
export const logKey = (day) => LOG_PREFIX + day + ".json";
export const LOG_ROWS = 300;
const VERSION = 1;

/* a visit key, parsed, with the key itself (the edge keys are kept as they are) */
export const parseEv = (key) => { const e = parseKey(key); if (e) e.k = key; return e; };
/* may this São Paulo day be answered from its sum at `now`? Its two UTC days must be over and sealed. */
export const sealed = (day, now) => finished(day, now) && finished(addDays(day, 1), now);

/* One UTC day's events. A dayView (netlify/lib/day-index.mjs) reads a finished day from its index; the
   made-up sample store is listed. */
export const dayEvents = (store, utcDay) => (typeof store.day === "function" ? store.day(PREFIX, utcDay, parseEv)
  : store.list({ prefix: PREFIX + utcDay + "/" }).then((r) => r.blobs.map((b) => parseEv(b.key)))).then((list) => list.filter(Boolean));

/* ---------- summing one day ---------- */

/* evA, evB: one page's events of two days in a row. -> the visitors who touch the midnight between them. */
export function crossers(evA, evB) {
  const out = new Set();
  if (!evA.length || !evB.length) return out;
  const parent = new Map();
  const find = (v) => { let r = v; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(v) !== r) { const n = parent.get(v); parent.set(v, r); v = n; } return r; };
  const loads = new Map(); /* page load -> { v: a visitor of it, on: 1 = day A, 2 = day B, 3 = both } */
  for (const [list, bit] of [[evA, 1], [evB, 2]]) for (const e of list) {
    if (!parent.has(e.visitor)) parent.set(e.visitor, e.visitor);
    const k = loadKey(e), l = loads.get(k);
    if (!l) loads.set(k, { v: e.visitor, on: bit });
    else { l.on |= bit; const a = find(l.v), b = find(e.visitor); if (a !== b) parent.set(a, b); }
  }
  const groups = new Map();
  const group = (v) => { const r = find(v); let g = groups.get(r); if (!g) groups.set(r, (g = { lastA: -Infinity, firstB: Infinity, cross: false })); return g; };
  for (const e of evA) { const g = group(e.visitor); if (e.ts > g.lastA) g.lastA = e.ts; }
  for (const e of evB) { const g = group(e.visitor); if (e.ts < g.firstB) g.firstB = e.ts; }
  for (const l of loads.values()) if (l.on === 3) group(l.v).cross = true;
  for (const v of parent.keys()) { const g = group(v); if (g.cross || g.firstB - g.lastA <= SESSION_GAP) out.add(v); }
  return out;
}

/* events: every parsed key of the day, the day before and the day after (any page). -> { agg, log } */
export function buildDay(events, day, now = Date.now()) {
  const before = addDays(day, -1), after = addDays(day, 1), pages = new Map();
  let last = 0, n = 0;
  for (const e of events) {
    if (!e || !e.ts) continue;
    const d = spDayFast(e.ts), slot = d === day ? 1 : d === before ? 0 : d === after ? 2 : -1;
    if (slot < 0) continue;
    let p = pages.get(e.page);
    if (!p) pages.set(e.page, (p = [[], [], []]));
    p[slot].push(e);
    if (slot === 1) { n++; if (e.ts > last) last = e.ts; }
  }
  const agg = { v: VERSION, day, made: new Date(now).toISOString(), events: n, last: last || null, pages: {} }, log = { v: VERSION, day, pages: {} };
  for (const [page, [prev, cur, next]] of pages) {
    if (!cur.length) continue;
    const cross = crossers(prev, cur);
    for (const v of crossers(cur, next)) cross.add(v);
    const local = [], edge = [];
    for (const e of cur) (cross.has(e.visitor) ? edge : local).push(e);
    const out = { edge: edge.map((e) => e.k) };
    if (local.length) {
      const s = summarize(local, [day], page), x = s._x;
      const rows = s._visits.filter((v) => v.hasView).sort((a, b) => b.ts - a.ts);
      Object.assign(out, { s: compact(s), u: [...x.visitors], tu: [...x.tapVisitors], sm: s.speed.samples.slice(), n: rows.length,
        o: Object.fromEntries(Object.entries(x.first).map(([name, m]) => [name, [...m]])) });
      if (rows.length) log.pages[page] = rows.slice(0, LOG_ROWS).map((v) => [v.ts, logRow(v)]);
    }
    agg.pages[page] = out;
  }
  return { agg, log };
}

/* ---------- kept in a warm copy of the function (a finished day's sum never changes) ---------- */
const memory = new Map(), logMemory = new Map(); /* "<scope>|<day>" -> doc */
const MEMORY_DAYS = 400, LOG_MEMORY_DAYS = 40;
const hold = (map, max, k, doc) => { if (map.size >= max) map.delete(map.keys().next().value); map.set(k, doc); };
export function forgetVisitDays() { memory.clear(); logMemory.clear(); }

const valid = (doc, day) => !!doc && doc.v === VERSION && doc.day === day && !!doc.pages && typeof doc.pages === "object";
async function aggOf(store, day) {
  const k = store.scope + "|" + day, known = memory.get(k);
  if (known) return known;
  let doc = null;
  try { doc = await store.get(aggKey(day), { type: "json" }); } catch {}
  if (!valid(doc, day)) return null;
  hold(memory, MEMORY_DAYS, k, doc);
  return doc;
}
async function logOf(store, day) {
  const k = store.scope + "|" + day, known = logMemory.get(k);
  if (known) return known;
  let doc = null;
  try { doc = await store.get(logKey(day), { type: "json" }); } catch {}
  if (!valid(doc, day)) return null;
  hold(logMemory, LOG_MEMORY_DAYS, k, doc);
  return doc;
}

/* Sum these days and keep them (newest first; stops starting new ones after budgetMs). store: a dayView. */
export async function buildDays(store, days, { now = Date.now(), budgetMs = 6000 } = {}) {
  const t0 = Date.now(), built = [], utcNow = new Date(now).toISOString().slice(0, 10);
  for (const day of [...new Set(days)].sort().reverse()) {
    if (Date.now() - t0 > budgetMs) break;
    if (!sealed(day, now)) continue;
    const utc = [-1, 0, 1, 2].map((n) => addDays(day, n)).filter((d) => d <= utcNow);
    const lists = await Promise.all(utc.map((d) => dayEvents(store, d)));
    const { agg, log } = buildDay(lists.flat(), day, now);
    /* the log first: a day's sums are never there without its log rows */
    await store.setJSON(logKey(day), log);
    await store.setJSON(aggKey(day), agg);
    if (store.scope) { hold(memory, MEMORY_DAYS, store.scope + "|" + day, agg); hold(logMemory, LOG_MEMORY_DAYS, store.scope + "|" + day, log); }
    built.push(day);
  }
  return built;
}

/* The hourly job: every sealed day of the last 80 that has no sum yet. store: a dayView with a scope. */
export async function warmVisitDays(store, { now = Date.now(), budgetMs = 8000, days = 80 } = {}) {
  const today = spDay(now), want = [];
  for (let i = 1; i <= days; i++) { const d = addDays(today, -i); if (sealed(d, now)) want.push(d); }
  if (!want.length) return [];
  const have = new Set(((await store.list({ prefix: AGG_PREFIX })).blobs || []).map((b) => b.key.slice(AGG_PREFIX.length, AGG_PREFIX.length + 10)));
  return buildDays(store, want.filter((d) => !have.has(d)), { now, budgetMs });
}

/* ---------- a request's visits ---------- */

const byFirst = (obj, first, pre = "") => {
  const keys = Object.keys(obj), at = (k) => { const t = first.get(pre + k); return t === undefined ? Infinity : t; };
  const sorted = keys.map((k, i) => [k, at(k), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  const out = {};
  for (const [k] of sorted) out[k] = obj[k];
  return out;
};
const LISTS = ["ads", "countries", "apps", "devices", "sources", "refs", "stores"];

/* o: { days: every São Paulo day a summary will be asked for, now, until: "nothing after this moment" (its day is
        always built from the keys), raw: true = no kept days at all (bots too, the CSV), later(fn): runs fn once
        the answer is out (summing the days that had no sum yet: never beside the answer itself), tail: also
        read the UTC day after the last day (the overview's "newest visit" looked there), logDays: the days whose
        visit log will be asked for (the newest three kept logs are read beside the sums, not after them) }
   -> { summary(days, page, opts), log(s), lastEventAt(), kept: n days answered from their sums } */
export async function visits(store, o = {}) {
  const now = o.now || Date.now(), days = [...new Set(o.days || [])].sort();
  const useKept = !o.raw && !!store.scope && typeof store.day === "function";
  const untilDay = o.until ? spDay(o.until) : "";
  const want = useKept ? days.filter((d) => d !== untilDay && sealed(d, now)) : [];
  const utcNow = new Date(now + 5 * 60000).toISOString().slice(0, 10);
  /* the sums and the open days' keys are asked for side by side; a day whose sum is not there yet is read from
     its keys in a second round (only until the hourly job, or this answer's own afterwards, has summed it) */
  const wantSet = new Set(want), open = days.filter((d) => !wantSet.has(d));
  const lists = new Map(); /* UTC day -> its events, on their way */
  const ask = (spDays, extra = []) => { for (const u of utcDaysFor(spDays).concat(extra)) if (u <= utcNow && !lists.has(u)) lists.set(u, dayEvents(store, u)); };
  ask(open, o.tail && days.length ? [addDays(days[days.length - 1], 1)] : []);
  if (useKept && o.logDays) for (const d of o.logDays.filter((x) => wantSet.has(x)).sort().slice(-3)) logOf(store, d).catch(() => {});
  const docs = await Promise.all(want.map((d) => aggOf(store, d)));
  const aggs = new Map(), missing = [];
  want.forEach((d, i) => { if (docs[i]) aggs.set(d, docs[i]); else missing.push(d); });
  ask(missing);
  const rawDays = new Set(open.concat(missing));
  const byPage = new Map();
  let last = 0;
  for (const list of await Promise.all([...lists.keys()].sort().map((u) => lists.get(u)))) for (const e of list) {
    if (e.ts > last) last = e.ts;
    e.spDay = spDayFast(e.ts);
    if (!rawDays.has(e.spDay)) continue;
    let l = byPage.get(e.page);
    if (!l) byPage.set(e.page, (l = []));
    l.push(e);
  }
  for (const a of aggs.values()) if (a.last > last) last = a.last;
  if (missing.length && typeof o.later === "function") o.later(() => buildDays(store, missing, { now, budgetMs: 2500 }).catch(() => {}));

  const edgeOf = (p) => p._edge || Object.defineProperty(p, "_edge", { value: (p.edge || []).map(parseEv).filter(Boolean), enumerable: false })._edge;
  function summary(spDays, page, opts = {}) {
    const until = opts.until || 0, cut = until ? spDay(until) : "";
    const used = [], usedDays = [], fromKeys = new Set();
    for (const d of spDays) {
      if (cut && d > cut) continue;
      const a = !opts.bots && d !== cut ? aggs.get(d) : null;
      if (a) { usedDays.push(d); if (a.pages[page]) used.push(a.pages[page]); continue; }
      if (!rawDays.has(d)) throw new Error("visits: " + d + " was not loaded from its keys");
      fromKeys.add(d);
    }
    const evs = [];
    for (const p of used) for (const e of edgeOf(p)) evs.push(e);
    for (const e of byPage.get(page) || []) if (fromKeys.has(e.spDay)) evs.push(e);
    const s = summarize(evs, spDays, page, opts);
    Object.defineProperty(s, "_kept", { value: { days: usedDays, page }, enumerable: false });
    if (!used.length) return s;
    const x = s._x;
    for (const p of used) {
      if (!p.s) continue;
      mergeSummary(s, p.s);
      for (const v of p.u) x.visitors.add(v);
      for (const v of p.tu) x.tapVisitors.add(v);
      for (const n of p.sm) s.speed.samples.push(n);
      for (const name of Object.keys(x.first)) for (const [k, t] of p.o[name] || []) { const m = x.first[name], was = m.get(k); if (was === undefined || t < was) m.set(k, t); }
    }
    /* people are a union, never a sum; and every list back in the order its names first came in */
    s.unique = x.visitors.size; s.tapUnique = x.tapVisitors.size;
    for (const name of LISTS) s[name] = byFirst(s[name], x.first[name]);
    s.hidden.reasons = byFirst(s.hidden.reasons, x.first.reasons);
    const country = new Map(); /* a country came into the cities list with its first city */
    for (const [k, t] of x.first.cities) { const cc = k.slice(0, k.indexOf("/")); if (!country.has(cc) || t < country.get(cc)) country.set(cc, t); }
    s.cities = byFirst(s.cities, country);
    for (const cc of Object.keys(s.cities)) s.cities[cc] = byFirst(s.cities[cc], x.first.cities, cc + "/");
    return s;
  }
  /* the visit log of a summary: its newest LOG_ROWS rows and how many there are in all */
  async function log(s) {
    const own = (s._visits || []).filter((v) => v.hasView).sort((a, b) => b.ts - a.ts);
    const k = s._kept;
    if (!k || !k.days.length) return null; /* built from the keys alone: dashboard() makes the rows itself */
    const rows = own.slice(0, LOG_ROWS).map((v) => [v.ts, logRow(v)]);
    let total = own.length, got = 0;
    const withRows = k.days.filter((d) => { const p = aggs.get(d).pages[k.page]; total += (p && p.n) || 0; return p && p.n; }).reverse();
    /* newest day first, three at a time, until 300 rows of the kept days are here: nothing older can be newer */
    for (let i = 0; i < withRows.length && got < LOG_ROWS; i += 3) {
      const docsL = await Promise.all(withRows.slice(i, i + 3).map((d) => logOf(store, d)));
      for (const doc of docsL) for (const r of (doc && doc.pages[k.page]) || []) { rows.push(r); got++; }
    }
    rows.sort((a, b) => b[0] - a[0]);
    return { rows: rows.slice(0, LOG_ROWS).map((r) => r[1]), total };
  }
  return { summary, log, lastEventAt: () => last || null, kept: aggs.size, fromKeys: rawDays.size };
}
