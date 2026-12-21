/* HQ › Accounts: each account's own totals, one row per Irish day (9 Dec 2026). Luke: "the farm at some point during the
   day goes to the accounts it runs and checks the numbers once a day, the total" and "laura we must have her log all the
   youtube numbers so that views counter moves up daily".

   Who reads them:
     TikTok / Instagram  the phone (farm-link): POST farm/sync accounts[].totals {followers?, views?, likes?, posts?, readAt}
                         = the newest read the phone made of that account's profile and posts (readAt in ms)
     YouTube             Laura (staff tool log_youtube_stats {page, views, subscribers, videos?}), what Studio shows

   Blob store "edits":
     farm/totals.json  { [accountId]: { "YYYY-MM-DD": {followers?, views?, likes?, posts?, at, by} } }
                       accountId = tiktok:<handle> | instagram:<handle> | youtube:<channel handle>; the day is the Irish
                       day of the read (Europe/Dublin); one row per account per day (the newest read that day wins);
                       KEEP_DAYS days kept.
   GET farm/overview carries totals: { accounts: {id: {latest, series}}, sum: {views, today, accounts, day} } (view()). */
import { mutate } from "./staff.mjs";

export const TOTALS_KEY = "farm/totals.json";
export const KEEP_DAYS = 120;
export const SERIES_DAYS = 30;
export const FIELDS = ["followers", "views", "likes", "posts"];
const ID_RE = /^(tiktok|instagram|youtube):[a-z0-9._-]{2,40}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ieFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" });
export const ieDay = (t) => { const p = Object.fromEntries(ieFmt.formatToParts(new Date(t)).map((x) => [x.type, x.value])); return p.year + "-" + p.month + "-" + p.day; };
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const count = (v) => { if (v == null || v === "") return null; const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(1e13, Math.round(x)) : null; };

/* one read, cleaned: the numbers it has (at least one) and when; null when there is nothing to keep */
export function cleanTotals(t, now) {
  if (!t || typeof t !== "object") return null;
  const out = {};
  for (const k of FIELDS) { const n = count(t[k]); if (n != null) out[k] = n; }
  if (!Object.keys(out).length) return null;
  if(["grid","sample"].includes(t.viewScope))out.viewScope=t.viewScope;
  const r = Number(t.readAt);
  /* a read from the future (more than a few minutes) or older than the history is not kept */
  out.at = Number.isFinite(r) && r > 0 ? Math.round(r) : now;
  if (out.at > now + 10 * 60000 || out.at < now - KEEP_DAYS * 86400000) return null;
  return out;
}

/* keep reads: [{account, totals (clean), by}] -> one row per account per Irish day, the newest read that day wins */
export async function record(store, reads, now) {
  const rows = (reads || []).filter((x) => x && ID_RE.test(String(x.account || "")) && x.totals && x.totals.at);
  if (!rows.length) return { kept: 0 };
  let kept = 0;
  await mutate(store, TOTALS_KEY, {}, (doc) => {
    const d = obj(doc), from = addDays(ieDay(now), -(KEEP_DAYS - 1));
    let changed = false;
    for (const r of rows) {
      const acc = obj(d[r.account]), day = ieDay(r.totals.at), cur = acc[day];
      if (day < from || (cur && Number(cur.at) > r.totals.at)) continue;
      acc[day] = { ...r.totals, ...(r.by ? { by: String(r.by).slice(0, 20) } : {}) };
      d[r.account] = acc; changed = true; kept++;
    }
    for (const id of Object.keys(d)) {
      const acc = obj(d[id]);
      for (const k of Object.keys(acc)) if (!DAY_RE.test(k) || k < from) { delete acc[k]; changed = true; }
      if (!Object.keys(acc).length) { delete d[id]; changed = true; }
    }
    return changed ? { replace: d } : { skip: true };
  });
  return { kept };
}
export async function read(store) { return obj(await store.get(TOTALS_KEY, { type: "json" }).catch(() => null)); }

/* what the page shows: per account its latest read and the last SERIES_DAYS days; the sum of every account's newest
   views, and how much that grew today (each account's newest minus its newest before today; an account with nothing
   before today adds nothing to "today") */
export function view(doc, now) {
  const d = obj(doc), today = ieDay(now), from = addDays(today, -(SERIES_DAYS - 1));
  const accounts = {};
  let views = 0, before = 0, grown = 0, n = 0;
  for (const id of Object.keys(d).sort()) {
    if (!ID_RE.test(id)) continue;
    const acc = obj(d[id]), days = Object.keys(acc).filter((k) => DAY_RE.test(k) && acc[k] && typeof acc[k] === "object").sort();
    if (!days.length) continue;
    const last = days[days.length - 1], latest = { day: last, ...acc[last] };
    accounts[id] = { latest, series: days.filter((k) => k >= from).map((k) => ({ day: k, views: acc[k].views == null ? null : acc[k].views,
      ...(acc[k].by==="phone" && (acc[k].viewScope!=="grid" || !id.startsWith("tiktok:")) ? {comparable:false} : {}), followers: acc[k].followers == null ? null : acc[k].followers })) };
    if (latest.views == null) continue;
    n++; views += latest.views;
    const prev = days.filter((k) => k < today && acc[k].views != null).pop();
    if (prev && last === today) { before += acc[prev].views; grown += latest.views; }
  }
  return { accounts, sum: { views, today: Math.max(0, grown - before), accounts: n, day: today } };
}
