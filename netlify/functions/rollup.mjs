/* Daily at 06:00 UTC: the 90-day rule from the privacy page. Raw visit keys older than 90 days
   are folded into one daily-totals blob per UTC day (daily/<day>.json, counts only: no visitor
   ids, no visit log) and then deleted. The admin portal merges these back in for old ranges
   (netlify/functions/admin.mjs). Scheduled functions only run on the published production
   deploy, so this never touches preview data. Bots are left out of the daily totals (only their
   count survives, under "hidden"). The Meta health keys (mh/…, netlify/functions/capi.mjs) are
   simply deleted after 90 days. So are the day's two index blobs (30 Nov 2026, netlify/lib/day-index.mjs:
   idx/ev/<day>.json and idx/mh/<day>.json hold the same keys as the raw records, so they go on the same day;
   the portal stops reading them at 80 days). And the days' SUMS (30 Nov 2026, netlify/lib/visit-days.mjs:
   agg/<day>.json and agglog/<day>.json hold visitor ids and the newest log rows): a São Paulo day's sum is
   built from the keys of its own UTC day and the first three hours of the next, so when a UTC day's raw
   keys go, the sums of that day and of the day before go with them. */
import { getStore } from "@netlify/blobs";
import { compact, LINKS, summarize, spDay } from "../lib/admin.mjs";
import { HEALTH_PREFIX } from "../lib/capi.mjs";
import { dayOf, parseKey, PREFIX } from "../lib/stats.mjs";
import { indexKey } from "../lib/day-index.mjs";
import { aggKey, logKey } from "../lib/visit-days.mjs";

const KEEP_DAYS = 90;
const SCAN_DAYS = 30; /* looks at days 91..120 back; normally only one has raw keys left */
const PAGES = [...new Set(LINKS.map((l) => l.id).concat("listen"))];

export default async () => {
  const store = getStore("stats");
  const now = Date.now();
  for (let i = KEEP_DAYS + 1; i <= KEEP_DAYS + SCAN_DAYS; i++) {
    const day = dayOf(now - i * 86400000);
    await rollDay(store, day);
  }
};

/* one UTC day past the 90: its index blobs and the sums that hold its visitors deleted, its health keys deleted,
   its visits folded and deleted */
export async function rollDay(store, day) {
  await Promise.all([PREFIX, HEALTH_PREFIX].map((p) => Promise.resolve(store.delete(indexKey(p, day))).catch(() => {})));
  const before = new Date(Date.parse(day + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
  await Promise.all([aggKey(day), logKey(day), aggKey(before), logKey(before)].map((k) => Promise.resolve(store.delete(k)).catch(() => {})));
  const health = (await store.list({ prefix: HEALTH_PREFIX + day + "/" })).blobs;
  for (let j = 0; j < health.length; j += 50) {
    await Promise.all(health.slice(j, j + 50).map((b) => store.delete(b.key)));
  }
  const { blobs } = await store.list({ prefix: PREFIX + day + "/" });
  if (!blobs.length) return;

  const events = blobs.map((b) => parseKey(b.key)).filter(Boolean);
  const spDays = [...new Set(events.map((e) => spDay(e.ts)))].sort();
  const out = { day, made: new Date().toISOString(), events: events.length, pages: {} };
  for (const p of PAGES) {
    const s = summarize(events, spDays, p);
    if (s.visits || s.taps) out.pages[p] = compact(s);
  }
  /* If a rollup for this day already exists (a run that died half-way), keep the bigger one
     rather than double-counting. */
  const existing = await store.get("daily/" + day + ".json", { type: "json" }).catch(() => null);
  if (!existing || existing.events < out.events) await store.setJSON("daily/" + day + ".json", out);

  for (let j = 0; j < blobs.length; j += 50) {
    await Promise.all(blobs.slice(j, j + 50).map((b) => store.delete(b.key)));
  }
  console.log(`rollup ${day}: ${events.length} events folded`);
}

export const config = { schedule: "0 6 * * *" };
