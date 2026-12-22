/* Meta's ad numbers kept BY DAY (30 Nov 2026, Luke: "the part of the site that's slow is when switching between
   all time / today / yesterday / custom etc. On Spotify for Artists it's so fast").

   Before: every date range was its own question to Meta, kept for an hour under that exact range
   (`insights/<account>/<since>_<until>.json`). Pick a range nobody had picked in the last hour and the answer
   waited for Meta: 1 to 3.5 seconds, measured live. But Meta was already asked per day (time_increment=1): a
   range's rows are simply the rows of its days. So the rows are now kept per São Paulo day, a calendar month
   to a blob in the `meta-cache` store:

     days/<account>/<level>/<YYYY-MM>.json   { v: 1, month, days: { "<day>": { at, rows } } }

   and ANY range, preset or custom, is put together from its days. Nothing is summed differently: the very
   same per-day rows go through the very same sums (spendReport, monthReport), in day order, so a range's totals
   are what they were. A day with no ads is kept too (rows: []), so it is not asked for again.

   How old a day's copy may be (states, see stateOf):
     today                        fresh for 10 minutes; up to 75 minutes it is still shown AT ONCE while a new
                                  read runs after the answer (context.waitUntil); older than that is read first
     a finished day, not settled  Meta still corrects a day for a while after it ends (and the ad account's day
                                  need not end when São Paulo's does): re-read hourly, by the hourly job or
                                  after an answer, until a read made 72 hours after the day ended
     settled                      kept for good. Once a night the hourly job reads the last 35 days again, so
                                  a late correction by Meta still arrives.
   A day with no copy at all is the only thing a switch ever waits for (the first time a range is seen); the
   hourly job (netlify/functions/pushhourly.mjs -> warmMetaDays) keeps the last 90 days there.

   READ-ONLY towards Meta, as before: the one GET in netlify/lib/metaspend.mjs fetchInsights(). Every real read
   updates the key's health record (netlify/lib/metaread.mjs). A read that fails never replaces a day: the copy
   that is there is shown, however old; only a day with no copy at all makes the answer an error. */
import { fetchInsights } from "./metaspend.mjs";
import { noteHealth } from "./metaread.mjs";
import { addDays, spDay, spHour } from "./admin.mjs";

export const TODAY_MS = 10 * 60 * 1000;        /* today's copy is fresh this long */
export const TODAY_MAX_MS = 75 * 60 * 1000;    /* ...and shown while being re-read up to this old */
export const OPEN_MS = 60 * 60 * 1000;         /* a finished, unsettled day: fresh for an hour */
export const OPEN_MAX_MS = 6 * 60 * 60 * 1000; /* ...and shown while being re-read up to this old */
export const SETTLE_MS = 72 * 60 * 60 * 1000;  /* a read made this long after the day ended is kept for good */
export const SPAN_DAYS = 45;                   /* one question to Meta covers at most this many days */
export const WARM_DAYS = 90;                   /* what the hourly job keeps there (ad level) */
export const SWEEP_DAYS = 35;                  /* ...and reads again once a night */
export const SWEEP_HOUR = 4;                   /* São Paulo hour of that nightly read */

export const monthKey = (account, level, month) => `days/${account}/${level}/${month}.json`;

/* settled days a warm copy of the function has already read (they never change again) */
const memory = new Map(); /* "<account>|<level>|<day>" -> { at, rows } */
const mem = (account, level, day) => account + "|" + level + "|" + day;
export function forgetMetaDays() { memory.clear(); }

const settled = (day, at) => spDay(at - SETTLE_MS) > day;
/* none | kept | fresh | soft (show it, read again after the answer) | old (read first) */
export function stateOf(day, entry, now, today = spDay(now)) {
  if (!entry || !Array.isArray(entry.rows)) return "none";
  if (settled(day, entry.at)) return "kept";
  const age = now - entry.at, isToday = day >= today;
  if (age <= (isToday ? TODAY_MS : OPEN_MS)) return "fresh";
  return age <= (isToday ? TODAY_MAX_MS : OPEN_MAX_MS) ? "soft" : "old";
}

/* days -> [[since, until], …]: days next to each other (or 3 apart at most) are one question, never more than
   SPAN_DAYS long. Newest span first. */
export function spans(days, max = SPAN_DAYS) {
  const out = [];
  for (const d of [...new Set(days)].sort()) {
    const cur = out[out.length - 1];
    if (cur && d <= addDays(cur[1], 3) && d < addDays(cur[0], max)) cur[1] = d; else out.push([d, d]);
  }
  return out.reverse();
}
const daysIn = (since, until) => { const out = []; for (let d = since; d <= until && out.length < 800; d = addDays(d, 1)) out.push(d); return out; };

async function monthDoc(cache, account, level, month) {
  let doc = null;
  try { doc = await cache.get(monthKey(account, level, month), { type: "json" }); } catch {}
  return doc && doc.v === 1 && doc.days && typeof doc.days === "object" ? doc : null;
}
function remember(account, level, day, entry) {
  if (!settled(day, entry.at)) return;
  if (memory.size > 4000) memory.clear();
  memory.set(mem(account, level, day), entry);
}

/* What is kept for these days: Map day -> { at, rows }. A month whose wanted days are all remembered is not read. */
async function kept(cache, account, level, days) {
  const have = new Map(), months = new Set();
  for (const d of days) { const e = memory.get(mem(account, level, d)); if (e) have.set(d, e); else months.add(d.slice(0, 7)); }
  const docs = await Promise.all([...months].map((m) => monthDoc(cache, account, level, m)));
  for (const doc of docs) {
    if (!doc) continue;
    for (const d of days) {
      const e = doc.days[d];
      if (!e || !Array.isArray(e.rows) || have.has(d)) continue;
      have.set(d, e); remember(account, level, d, e);
    }
  }
  return have;
}

/* Fresh days into their month blobs. The blob is read again just before the write and the NEWER read of each
   day wins, so two writers at once (a page and the hourly job) never put an older day back. */
async function save(cache, account, level, fresh) {
  const byMonth = new Map();
  for (const [d, e] of fresh) { const m = d.slice(0, 7); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push([d, e]); }
  await Promise.all([...byMonth].map(async ([month, list]) => {
    const doc = (await monthDoc(cache, account, level, month)) || { v: 1, month, days: {} };
    for (const [d, e] of list) if (!doc.days[d] || !(doc.days[d].at > e.at)) doc.days[d] = e;
    try { await cache.setJSON(monthKey(account, level, month), doc); } catch {}
  }));
  for (const [d, e] of fresh) remember(account, level, d, e);
}

/* Ask Meta for these spans (side by side) and keep what comes back. -> { fresh: Map day -> entry, error, code } */
async function ask({ cache, token, account, level, list, now, fetchImpl }) {
  const fresh = new Map();
  let error = null, code = null;
  const got = await Promise.all(list.map(([since, until]) => fetchInsights(token, account, since, until, fetchImpl, level).then((r) => ({ since, until, r }))));
  for (const { since, until, r } of got) {
    if (r.error) { error = r.error; code = r.code || null; continue; }
    const byDay = new Map(daysIn(since, until).map((d) => [d, []]));
    for (const row of r.rows) if (byDay.has(row.day)) byDay.get(row.day).push(row);
    for (const [d, rows] of byDay) fresh.set(d, { at: now, rows });
  }
  if (got.length) await noteHealth(cache, error && !fresh.size ? { ok: false, at: now, code, error } : { ok: true, at: now });
  if (fresh.size) await save(cache, account, level, fresh);
  return { fresh, error, code };
}

/* The rows of these São Paulo days, from the kept days. Meta is asked only for a day with no copy (or one too old
   to show); a day that is merely due is shown as it is and read again after the answer (after = context.waitUntil;
   with no `after` it is read first). offline: never ask (the made-up sample).
   -> { rows, at, asked, cached } | { error, code } */
export async function readDays({ cache, token, account, level = "ad", days, now = Date.now(), after = null, fetchImpl = fetch, offline = false }) {
  const today = spDay(now);
  const want = [...new Set(days)].filter((d) => d <= today).sort();
  const have = await kept(cache, account, level, want);
  const hard = [], soft = [];
  for (const d of want) {
    const st = stateOf(d, have.get(d), now, today);
    if (st === "none" || st === "old") hard.push(d); else if (st === "soft") soft.push(d);
  }
  let asked = 0;
  if (!offline && token) {
    const later = typeof after === "function" ? soft : [];
    const first = later.length ? hard : hard.concat(soft);
    if (first.length) {
      asked++;
      const r = await ask({ cache, token, account, level, list: spans(first), now, fetchImpl });
      for (const [d, e] of r.fresh) if (want.includes(d)) have.set(d, e);
      /* Meta said no: the copies that are there are shown, however old; a day with none makes this an error */
      if (r.error && want.some((d) => !have.has(d))) return { error: r.error, code: r.code };
    }
    if (later.length) after(ask({ cache, token, account, level, list: spans(later), now, fetchImpl }).catch(() => {}));
  }
  const rows = [];
  let newest = 0;
  for (const d of want) { const e = have.get(d); if (!e) continue; for (const r of e.rows) rows.push(r); if (e.at > newest) newest = e.at; }
  const t = have.get(today);
  return { rows, at: t && want.includes(today) ? t.at : newest || now, asked, cached: !asked };
}

/* The hourly job: today and the unsettled days are read again (one question per level), days with no copy are
   filled in (newest first, `maxCalls` questions a run at most), and at SWEEP_HOUR the last SWEEP_DAYS are read
   again whatever their state. levels: { ad: [days], account: [days] } (default: 90 days of ads, this month of
   the whole account, which is what the month's total reads). -> { ad: { asked, days, error }, account: {…} } */
export async function warmMetaDays({ cache, token, account, now = Date.now(), fetchImpl = fetch, maxCalls = 3, levels = null }) {
  const out = {};
  if (!token) return out;
  const today = spDay(now), sweep = spHour(now) === SWEEP_HOUR;
  const want = levels || { ad: daysIn(addDays(today, 1 - WARM_DAYS), today), account: daysIn(today.slice(0, 8) + "01", today) };
  for (const level of Object.keys(want)) {
    const days = want[level], have = await kept(cache, account, level, days), sweepFrom = addDays(today, -SWEEP_DAYS);
    const need = days.filter((d) => { const st = stateOf(d, have.get(d), now, today); return (st !== "kept" && st !== "fresh") || (sweep && d >= sweepFrom && st !== "fresh"); });
    const list = spans(need).slice(0, maxCalls);
    if (!list.length) { out[level] = { asked: 0, days: 0, error: null }; continue; }
    const r = await ask({ cache, token, account, level, list, now, fetchImpl });
    out[level] = { asked: list.length, days: r.fresh.size, error: r.error };
  }
  return out;
}
