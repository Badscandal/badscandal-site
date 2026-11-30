/* A finished day's visit keys in ONE blob (30 Nov 2026, Luke: "make the whole hq app faster some things are
   slow to load").

   The visit counter keeps every event as a key (netlify/lib/stats.mjs), so the numbers are built from list()
   calls: one per UTC day. The 7-day overview listed 23 days' worth on every refresh (17 of visits, the rest of
   Meta's health keys), the Pages numbers 24, and a list is the slowest call the store has. But a day that is
   over never changes: the counter files a visit under the UTC day it happened on (hit.mjs, the server's clock).
   So the first time a finished day is listed, its keys are kept as one blob, `idx/<prefix><day>.json`
   { v: 1, day, made, keys: [...] }, and every later answer reads that with ONE get. Only today's days are
   still listed (they are still growing).

   What keeps it right:
     - a day is "finished" an hour after it ends in UTC (SEAL_MS): long after the last write can land;
     - it is the same list the store gave, key for key (the answers are the same, byte for byte);
     - the 90-day rule (privacy page): a day older than 80 days is never read from or written to an index
       (INDEX_MAX_DAYS), and netlify/functions/rollup.mjs deletes the index together with the raw keys, so
       nothing outlives the 90 days;
     - a list that fails throws, as before: a broken read is never kept as an empty day;
     - the made-up sample store and anything without a `scope` is listed as before, never indexed.
   A warm copy of a function also remembers the finished days it has read (they can't change), up to
   MEMORY_KEYS keys. Deploy previews have their own store and their own copies.

   dayView(store, o) = that store for ONE request: get() answers each blob once (netlify/lib/read-once.mjs),
   and day(prefix, utcDay, parse) gives the day's parsed keys, asked for once per request however many
   summaries want it. */
import { readOnce } from "./read-once.mjs";

export const SEAL_MS = 60 * 60 * 1000;
export const INDEX_MAX_DAYS = 80;
export const MEMORY_KEYS = 250000;
export const indexKey = (prefix, day) => `idx/${prefix}${day}.json`;

/* may this UTC day ("YYYY-MM-DD") be answered from its index at `now`? */
export function finished(day, now) {
  const end = Date.parse(day + "T00:00:00Z") + 86400000;
  return Number.isFinite(end) && now >= end + SEAL_MS && now - end <= INDEX_MAX_DAYS * 86400000;
}

const memory = new Map(); /* "<scope>|<prefix><day>" -> keys */
let held = 0;
function remember(k, keys) {
  if (memory.has(k)) return;
  memory.set(k, keys); held += keys.length;
  for (const [old, v] of memory) { if (held <= MEMORY_KEYS || old === k) break; memory.delete(old); held -= v.length; }
}
/* for the tests: a warm copy that has seen nothing */
export function forgetDays() { memory.clear(); held = 0; }

/* The keys under `<prefix><day>/`. scope: "" = always list (the sample, a test); after(promise): where the
   one-time index write may finish after the answer (context.waitUntil), else it is waited for. */
export async function dayKeys(store, prefix, day, { now = Date.now(), scope = "", after = null } = {}) {
  const list = async () => ((await store.list({ prefix: prefix + day + "/" })).blobs || []).map((b) => b.key);
  if (!scope || !finished(day, now)) return list();
  const k = scope + "|" + prefix + day;
  const known = memory.get(k);
  if (known) return known;
  let doc = null;
  try { doc = await store.get(indexKey(prefix, day), { type: "json" }); } catch {}
  let keys = doc && doc.v === 1 && doc.day === day && Array.isArray(doc.keys) ? doc.keys : null;
  if (!keys) {
    keys = await list();
    const saved = Promise.resolve(store.setJSON(indexKey(prefix, day), { v: 1, day, made: new Date(now).toISOString(), keys })).catch(() => {});
    if (typeof after === "function") after(saved); else await saved;
  }
  remember(k, keys);
  return keys;
}

/* o: { scope, now, after, meter } */
export function dayView(store, o = {}) {
  const view = readOnce(store, o.meter || null);
  /* which store this is ("production", "preview"; "" = never indexed): netlify/lib/visit-days.mjs keeps a
     finished day's sums only for a store that says so */
  view.scope = o.scope || "";
  const asked = new Map();
  view.day = (prefix, day, parse) => {
    const k = prefix + day;
    let p = asked.get(k);
    if (!p) {
      p = dayKeys(view, prefix, day, o).then((keys) => keys.map(parse));
      asked.set(k, p);
      p.catch(() => { if (asked.get(k) === p) asked.delete(k); });
    }
    return p;
  };
  return view;
}
