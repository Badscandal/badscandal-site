/* The HQ apps' hourly push job (12 Nov 2026), at five past every hour, published site only:
   1. a sweep: anything waiting on Luke that was never alerted (a song that showed in Spotify for Artists, something a
      quiet sweep missed) alerts now, under the same once / flood / quiet-hours rules;
   2. the 08:00 summary: each device whose own clock says 08:xx and that had alerts go silently overnight
      gets ONE "Overnight: 2 questions · 1 notification" (29 Nov 2026: the words are questions and notifications).
   3. the song-page builds (A2, 17 Nov 2026): how each build sent in the last 3 days ended; a failed one tells
      the bot that asked "Not done: <why>" (netlify/lib/staff.mjs checkSongBuilds).
   4. automatic chasing (A4, 17 Nov 2026): a late duty or release step gets ONE reminder to its bot; still
      late 2 hours later, Nova gets ONE message to chase or escalate (07:00-22:00 São Paulo; S.chaseLate).
      It runs first (29 Nov 2026) and closes its own "still hasn't done" messages once the work is done.
      29 Nov 2026 (Songs): the day after a release day, a song nobody has confirmed out joins it, once (Nova is
      reminded to mark_released with the Spotify link; 2 hours later Luke is told).
   5. Meta's own spend (B3, 17 Nov 2026): the last 7 finished days, account level, read-only (cached an hour),
      one Meta row a day on the desk by HQ (S.recordMetaSpend), from 07:00 São Paulo; no key: nothing.
   6. the Instagram reader (B4, 17 Nov 2026): followers to the desk, post numbers at 6 h / 1 day / 1 week, comments
      every 3 hours, countries daily; renews its own key weekly. Not connected: nothing.
   7. L5 watchers: Verse's release-day note (once, São Paulo). RouteNote mail only when a mailbox is connected,
      which it is not: the job does not invent a status and does not email anyone.
   8. the kept days (30 Nov 2026, range speed: Luke, "the part of the site that's slow is when switching between
      all time / today / yesterday / custom"): every finished day's visits that have no sum yet are summed
      (netlify/lib/visit-days.mjs), and Meta's days are kept warm (netlify/lib/meta-days.mjs: today and the
      days Meta may still correct are read again, days with no copy are filled in for the last 90 days, and
      once a night the last 35 are read again). READ-ONLY towards Meta, like every read here. So switching
      the date range on /hq never waits for Meta. It runs last: nothing above waits for it.
   9. (5 Dec 2026, before the sweep) red fan-page edits: one message from HQ to Luke and Lilian (banks.mjs redAlerts).
  9b. (11 Dec 2026, before the sweep) Laura's YouTube lights: a channel turned red or orange -> one desk message to
      Laura and an item on Luke's list (laura-lights.mjs syncLauraLights).
  10. (8 Dec 2026, Pamba round 2) the iPhone farm's daily summary: one push per device from 09:00 Irish time
      (push.mjs farmDaily, the numbers from farm.mjs dailySummary; the same card is on HQ › Accounts › Farm).
   Logic: netlify/lib/push.mjs. No key or no device: it does nothing. */
import { getStore } from "@netlify/blobs";
import { farmDaily, morning, sweep } from "../lib/push.mjs";
import { dailySummary } from "../lib/farm.mjs";
import * as S from "../lib/staff.mjs";
import { BOTS } from "../lib/offhq.mjs";
import { readSongReport } from "../lib/github.mjs";
import { profileAlerts } from "../lib/profile-images.mjs";
import { needsDesk } from "../lib/needs.mjs";
import { syncInstagram } from "../lib/instagram.mjs";
import { syncAdPosts } from "../lib/postrank.mjs";
import { loadHq } from "../lib/hq-load.mjs";
import { readMeta } from "../lib/metaread.mjs";
import { DEFAULT_ACCOUNT } from "../lib/metaspend.mjs";
import { dayView } from "../lib/day-index.mjs";
import { warmMetaDays } from "../lib/meta-days.mjs";
import { warmVisitDays } from "../lib/visit-days.mjs";
import { redAlerts } from "../lib/banks.mjs";
import { syncLauraLights } from "../lib/laura-lights.mjs";

/* 22 Dec 2026: the bots are retired (BOTS in offhq.mjs), so chasing, Laura's lights, Verse's note, the profile ask and
   the song-build notes are skipped. The numbers, the farm, your alerts and the kept days run as before. */
export default async () => {
  const now = Date.now();
  const store = getStore({ name: "staff", consistency: "strong" });
  const env = (k) => Netlify.env.get(k);
  let loaded = null;
  /* the desk with Luke's open cards and the account health: the same "waiting on you" list as the phone */
  const desk = () => loaded || (loaded = needsDesk(store, now, { ig: getStore({ name: "instagram", consistency: "strong" }) }));
  /* 29 Nov 2026 (Home): chasing runs BEFORE the push sweep. It first closes HQ's "still hasn't done"
     notifications whose duty or step is done by now (S.chaseSettle, any hour), so the sweep never alerts on one
     that is already moot; and when it closed or sent one, the desk is read again for the sweep. */
  if (!BOTS.closed) try {
    const d = await desk();
    const hq = await loadHq({ cache: getStore("meta-cache"), desk: store, env, now }).catch(() => null);
    const today = S.spDay(now), sightings = d.sightings || null;
    const releases = (d.releases || []).map((r) => S.releaseView(r, today, { sightings })).filter(S.releaseActive);
    const c = await S.chaseLate(store, now, d.roster || S.DEFAULT_ROSTER, { hq: hq && hq.team ? hq : null, releases, allReleases: d.releases || [], messages: d.messages || [] });
    if (c.nudged.length || c.escalated.length || c.cleared.length) console.log(`chasing: ${c.nudged.length} reminded, ${c.escalated.length} to Nova, ${c.cleared.length} closed`);
    if (c.escalated.length || c.cleared.length) loaded = null;
  } catch (e) {
    console.error("chasing failed", e?.name || "Error");
  }
  /* 5 Dec 2026 (red messages; Luke: "someone should get a message if there's an issue me or lilian"): a held fan-page
     edit nothing was seen of 48 h after it was taken -> ONE message from HQ to Luke (the shared admin inbox Lilian reads
     too), once per edit, take and platform (netlify/lib/banks.mjs redAlerts). BEFORE the sweep, so this run pushes it. */
  try {
    const r = await redAlerts(getStore({ name: "edits", consistency: "strong" }), store, now, (await desk()).roster || S.DEFAULT_ROSTER);
    if (r.sent) { console.log(`red edits: 1 message (${r.fresh} new red)`); loaded = null; }
    else if (r.failed) console.error(`red edits: the message failed (${r.fresh} new red), tried again next hour`);
  } catch (e) {
    console.error("red edits check failed", e?.name || "Error");
  }
  /* 11 Dec 2026 (Luke: "a section in accounts for laura all the youtube accounts on file ... red light ... green light ...
     orange light and a notification to be sent"): a YouTube channel whose light just turned red or orange -> ONE desk
     message from HQ to Laura saying what to fix, and an item on Luke's list (netlify/lib/laura-lights.mjs). BEFORE the
     sweep, so this run pushes it; green again closes both. */
  if (!BOTS.closed) try {
    const r = await syncLauraLights(getStore({ name: "edits", consistency: "strong" }), store, now, (await desk()).roster || S.DEFAULT_ROSTER);
    if (r.fresh.length || r.cleared.length) { console.log(`laura lights: ${r.fresh.length} turned red or orange, ${r.cleared.length} green again`); loaded = null; }
  } catch (e) {
    console.error("laura lights check failed", e?.name || "Error");
  }
  try {
    const s = await sweep(store, now, { desk, env });
    console.log(`push hourly sweep: ${s.skipped || `${s.newKeys.length} new, ${s.buzzed} buzzed, ${s.silent} silent`}`);
  } catch (e) {
    console.error("push hourly sweep failed", e?.name || "Error");
  }
  try {
    const edits = getStore({ name: "edits", consistency: "strong" });
    const f = await farmDaily(store, now, { env, summary: () => dailySummary(edits, now) });
    if (f.sent) console.log(`farm daily summary: ${f.sent} sent`);
  } catch (e) {
    console.error("farm daily summary failed", e?.name || "Error");
  }
  try {
    const m = await morning(store, now, { desk, env });
    if (m.sent) console.log(`push morning summary: ${m.sent} sent`);
  } catch (e) {
    console.error("push morning summary failed", e?.name || "Error");
  }
  try {
    const token = env("META_ADS_TOKEN");
    if (token && S.spHM(now) >= "07:00") {
      const account = (env("META_AD_ACCOUNT_ID") || DEFAULT_ACCOUNT).replace(/\D/g, "");
      const today = S.spDay(now), day = (n) => new Date(Date.parse(today + "T12:00:00Z") - n * 86400000).toISOString().slice(0, 10);
      const since = day(7), until = day(1);
      const r = await readMeta({ cache: getStore("meta-cache"), token, account, since, until, level: "account", key: `rec/${account}/${since}_${until}.json` });
      if (r.error) console.error("meta spend record: " + r.error);
      else { const w = await S.recordMetaSpend(store, now, (await desk()).roster || S.DEFAULT_ROSTER, r.rows, { since, until }); if (w.added || w.updated) console.log(`meta spend record: ${w.added} added, ${w.updated} updated`); }
    }
  } catch (e) {
    console.error("meta spend record failed", e?.name || "Error");
  }
  try {
    const igStore = getStore({ name: "instagram", consistency: "strong" });
    const k = await igStore.get("key.json", { type: "json" }).catch(() => null);
    if (k && k.token) {
      const roster = (await desk()).roster || S.DEFAULT_ROSTER;
      const r = await syncInstagram({ store: igStore, now, logGrowth: (row) => S.logGrowth(store, now, roster, { by: "HQ", date: S.spDay(now), ...row }) });
      if (!r.ok) console.error("instagram read: " + (r.kind || "error"));
      else if (r.snapshots || r.newComments) console.log(`instagram read: ${r.snapshots} post numbers, ${r.newComments} new comments`);
      /* L2: the ads that boost each post (read-only, the same ads_read key, once an hour) */
      const a = await syncAdPosts({ store: igStore, token: env("META_ADS_TOKEN"), account: (env("META_AD_ACCOUNT_ID") || DEFAULT_ACCOUNT).replace(/\D/g, ""), now });
      if (a.error) console.error("ad posts read: " + a.kind);
    }
  } catch (e) {
    console.error("instagram read failed", e?.name || "Error");
  }
  if (!BOTS.closed) try {
    const roster = (await desk()).roster || S.DEFAULT_ROSTER;
    const notes = await S.verseReleaseDay(store, now, roster);
    const sent = notes.filter((x) => x.sent).length;
    if (sent) console.log(`verse release day: ${sent} note${sent === 1 ? "" : "s"}`);
    const mail = S.routeNoteMailSource();
    if (mail.connected && mail.messages.length) {
      const applied = await S.applyRouteNoteMail(store, now, roster, mail.messages);
      const n = applied.filter((x) => x.applied).length;
      if (n) console.log(`routenote mail: ${n} applied`);
    }
  } catch (e) {
    console.error("watchers failed", e?.name || "Error");
  }
  if (!BOTS.closed) try {
    /* a profile image open more than a day asks Luke once (moved here from profile_jobs, which is a list) */
    const r = await profileAlerts(store, now, (await desk()).roster || S.DEFAULT_ROSTER);
    if (r && r.asked) console.log("profile jobs: asked Luke about a stuck job");
  } catch (e) {
    console.error("profile jobs check failed", e?.name || "Error");
  }
  if (!BOTS.closed) try {
    S.useSongReports((id) => readSongReport(id));
    const b = await S.checkSongBuilds(store, now, (await desk()).roster || S.DEFAULT_ROSTER);
    if (b.length) console.log(`song builds: ${b.length} report${b.length === 1 ? "" : "s"} read, ${b.filter((x) => !x.ok).length} not done`);
  } catch (e) {
    console.error("song builds check failed", e?.name || "Error");
  }
  await keepDays({ env, now, stats: getStore("stats"), cache: getStore("meta-cache") });
};

/* step 8: the visits' sums and Meta's days, for instant range switches. Never throws. */
export async function keepDays({ env, now, stats, cache, fetchImpl = fetch }) {
  const out = { visits: [], meta: {} };
  try {
    out.visits = await warmVisitDays(dayView(stats, { scope: "production", now }), { now, budgetMs: 8000 });
    if (out.visits.length) console.log(`kept days: ${out.visits.length} day${out.visits.length === 1 ? "" : "s"} of visits summed`);
  } catch (e) {
    console.error("kept days: summing the visits failed", e?.name || "Error");
  }
  try {
    const token = env("META_ADS_TOKEN");
    if (token) {
      out.meta = await warmMetaDays({ cache, token, account: (env("META_AD_ACCOUNT_ID") || DEFAULT_ACCOUNT).replace(/\D/g, ""), now, fetchImpl });
      for (const level of Object.keys(out.meta)) if (out.meta[level].error) console.error("kept days: meta " + level + ": " + out.meta[level].error); /* scrubbed: never the token */
    }
  } catch (e) {
    console.error("kept days: reading Meta failed", e?.name || "Error");
  }
  return out;
}

export const config = { schedule: "5 * * * *" };
