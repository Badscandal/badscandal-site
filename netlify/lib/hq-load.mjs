/* Reads everything /hq's sheet side shows and builds the answer of /api/hq/data (moved out of
   netlify/functions/hq.mjs on 11 Nov 2026 so the staff connector and the site's own check read the
   very same picture). READ-ONLY: the bots' Google Sheet, Meta's own spend, the ECB rates. The one
   new input is the staff desk (netlify/lib/staff.mjs): the bots' connector updates join the sheet's
   Updates tab and can finish or block today's duties.

   loadHq({ cache, desk, env, now, sample, fresh, fetchImpl, later }) -> the JSON body:
     { connected:false, need:[…] } | { connected:true, error } | { connected:true, …hqModel(), metaKey, health, readAt, generated }
   cache = the "meta-cache" store, desk = the "staff" store (may be null), env = (name) => value. */
import { fetchMonthAverage } from "./fx.mjs";
import { readTabs } from "./gsheets.mjs";
import { hqModel, HQ_TABS } from "./hq.mjs";
import { sampleMeta, sampleSheets } from "./hq-sample.mjs";
import { EXPIRED_CODE, keyHealth, readKeyHealth, readMeta } from "./metaread.mjs";
import { DEFAULT_ACCOUNT } from "./metaspend.mjs";
import { dutyOverlay, getCapOverride, getRoster, getSightings, getTaskOverlay, listGrowth, listReleases, listSpend, listUpdates, offHqNames, releaseView, spDay, spHM } from "./staff.mjs";
import { sampleReleases, sampleSightings } from "./staff-sample.mjs";

/* the sheet is read at most every 2 minutes so the bots' live updates show quickly; one batch read
   + one small read of the optional "Updates" tab, well inside Google's limits */
export const SHEET_TTL = 2 * 60 * 1000;
/* 26 Nov 2026 (Luke: "it loads kinda slowly when you go to the needs you page"): opening /hq after a break
   used to wait for Google every time (the copy is older than 2 minutes then). Now the page's own reads
   (`later` given: /api/hq/data and /api/staff/board) answer at once with a copy up to 15 minutes old and
   read the sheet again in the background; the next refresh has it. Older than that, or `fresh`, or a bot's
   tool call (no `later`), it still waits for Google. The bots' connector updates are live either way
   (they are on the desk, not the sheet). */
export const SHEET_STALE_OK = 15 * 60 * 1000;

/* one read of the sheet: the main tabs, the bots' live log and the team's fixed rate, all three at once
   (they used to be two rounds) */
async function readSheet(rawKey, sheetId, fetchImpl) {
  const [read, up, rt] = await Promise.all([readTabs(rawKey, sheetId, HQ_TABS, fetchImpl), readTabs(rawKey, sheetId, ["Updates"], fetchImpl), readTabs(rawKey, sheetId, ["Rates"], fetchImpl)]);
  /* a missing "Updates" tab must never break the rest; so is the team's fixed monthly rate (batch 4, 15 Nov
     2026: tab "Rates", B1 = USD per 1 EUR) */
  if (!read.error) {
    read.sheets.Updates = up.error ? null : up.sheets.Updates || [];
    read.sheets.Rates = rt.error ? null : rt.sheets.Rates || [];
  }
  return read;
}

/* one month's average rates: the copy, or a new read when it is too old. Never throws. -> { at, fx } | null */
async function rateOf(cache, m, today, fetchImpl) {
  const key = `fx/${m}.json`;
  let got = null;
  try { got = await cache.get(key, { type: "json" }); } catch {}
  /* a past month is final only if it was read after the month ended; a copy cached mid-month
     would freeze that month's average without its last days */
  const fresh = got && (m < today.slice(0, 7) ? spDay(got.at).slice(0, 7) > m : Date.now() - got.at < 12 * 3600 * 1000);
  if (!fresh) {
    const fx = await fetchMonthAverage(m, today, fetchImpl);
    if (!fx.error) { got = { at: Date.now(), fx }; try { await cache.setJSON(key, got); } catch {} }
  }
  return got || null;
}
/* started: { <month>: rateOf() already on its way } (30 Nov 2026: this month's is asked for with the sheet's copy) */
async function rates(cache, months, today, fetchImpl, started = {}) {
  const out = {}, at = {};
  await Promise.all(months.slice(0, 8).map(async (m) => {
    const got = await (started[m] || rateOf(cache, m, today, fetchImpl));
    if (got) { out[m] = got.fx; at[m] = got.at; }
  }));
  return { fx: out, at };
}

/* For /hq's "Data health" panel: when the sheet was read and how fresh this month's rate is. */
function healthFor(sheetAt, r, today) {
  const m = today.slice(0, 7), fx = r.fx[m];
  return { sheetAt: sheetAt ? new Date(sheetAt).toISOString() : null,
    fx: fx && fx.USD ? { month: m, rate: fx.USD, days: fx.days || null, at: r.at[m] ? new Date(r.at[m]).toISOString() : null } : null };
}

/* Meta's own spend for the whole ad account, the 1st of last month .. today (read-only GET, cached an
   hour in meta-cache). -> the `meta` argument of hqModel(). */
async function metaForHq(cache, today, env, asked) {
  const token = env("META_ADS_TOKEN");
  if (!token) return { ok: false, reason: "META_ADS_TOKEN is not set on Netlify" };
  const account = (env("META_AD_ACCOUNT_ID") || DEFAULT_ACCOUNT).replace(/\D/g, "");
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  const since = (m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`) + "-01";
  const r = await readMeta({ cache, token, account, since, until: today, level: "account", key: `hq/${account}/${since}_${today}.json` });
  /* asked(): Meta itself was asked just now (not the hour's copy), so the key's health record was written again */
  if (!r.cached && typeof asked === "function") asked();
  if (r.error) { console.error("hq meta: " + r.error); return { ok: false, reason: r.error, expired: r.code === EXPIRED_CODE }; }
  return { ok: true, rows: r.rows, since, until: today, at: r.at };
}

const monthsIn = (sheets, today) => {
  const set = new Set([today.slice(0, 7)]);
  for (const tab of ["Spend"]) for (const r of (sheets[tab] || []).slice(1)) {
    const m = String(r[0] || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
  }
  return [...set].sort().reverse();
};

/* what the bots said through the connector over the last three days, and the desk's releases (11 Nov
   2026: the scheduled ones join the sheet's Releases tab, hq.mjs mergeReleases; every one that isn't
   cancelled tells Songs whose song it is, songs[].deal), and Atlas's last Spotify for Artists report
   (the sheet's own late pitch waits while the song isn't there); never breaks the page */
const live = (list, today, sightings) => list.filter((r) => r && r.status !== "cancelled").map((r) => releaseView(r, today, { sightings }));
async function staffSide(desk, now) {
  if (!desk) return null;
  try {
    const [updates, releases, sightings, taskOverlay, spend, growth, roster, capOver] = await Promise.all([listUpdates(desk, now, 3), listReleases(desk).catch(() => []), getSightings(desk).catch(() => undefined), getTaskOverlay(desk).catch(() => null),
      listSpend(desk, now).catch(() => []), listGrowth(desk, now).catch(() => []), getRoster(desk).catch(() => null), getCapOverride(desk, spDay(now).slice(0, 7)).catch(() => null)]);
    /* 25 Nov 2026: off-HQ bots (offHq on the roster) and Luke's cap call for this month */
    const offHq = offHqNames(roster);
    /* undefined = the report could not be read: the sheet's late pitch is then left as the sheet says */
    return { updates, overlay: dutyOverlay(updates, spDay(now), offHq), offHq, capOver, taskOverlay, releases: live(releases, spDay(now), sightings || null), now, spend, growth, ...(sightings === undefined ? {} : { sightings }) };
  } catch { return null; }
}

/* 30 Nov 2026 (HQ speed, Luke: "make the whole hq app faster"): what doesn't need the sheet no longer waits for
   it. The desk's side (a dozen blobs), Meta's spend, the key's health record and this month's exchange rate
   start together with the sheet's copy (older months' rates come from the sheet). It was: the copy, THEN
   those, THEN the key record; and after a long break Google THEN Meta, one after the other. The key line still
   reflects this answer's own Meta read: when Meta itself was asked just now, its record is read again after.
   timing(name, promise) -> the promise: the caller's stopwatch for Server-Timing (google, meta, fx, deskside). */
export async function loadHq({ cache, desk = null, env, now = Date.now(), sample = false, fresh = false, fetchImpl, later = null, timing = null }) {
  const lap = typeof timing === "function" ? timing : (name, p) => p;
  const today = spDay(now);
  const rawKey = env("GOOGLE_SA_KEY"), sheetId = env("HQ_SHEET_ID");
  if (sample || !rawKey || !sheetId) {
    if (!sample) return { connected: false, need: [!rawKey && "GOOGLE_SA_KEY", !sheetId && "HQ_SHEET_ID"].filter(Boolean) };
    const sheets = sampleSheets(today, now);
    const r = await rates(cache, monthsIn(sheets, today), today, fetchImpl);
    /* the made-up desk releases join the made-up sheet, so the sample shows one list as the real page does */
    return { connected: true, sample: true, ...hqModel(sheets, today, r.fx, sampleMeta(sheets, today), spHM(now), { releases: live(sampleReleases(now), today, sampleSightings(now)), sightings: sampleSightings(now), now }), health: healthFor(now - 4 * 60000, r, today),
      metaKey: { state: "ok", text: "Meta key: reading OK, last read 12 min ago (sample)" }, generated: new Date(now).toISOString() };
  }
  let metaAsked = false;
  const quiet = (p) => { p.catch(() => {}); return p; };
  const staffP = quiet(lap("deskside", staffSide(desk, now)));
  const metaP = quiet(lap("meta", metaForHq(cache, today, env, () => { metaAsked = true; }).catch((e) => ({ ok: false, reason: "Couldn't read Meta (" + (e?.name || "error") + ")" }))));
  const keyP = quiet(readKeyHealth(cache));
  /* this month's rate is always wanted; the other months come from the sheet's Spend tab */
  const fxStarted = { [today.slice(0, 7)]: rateOf(cache, today.slice(0, 7), today, fetchImpl) };
  let got = null;
  try { got = await cache.get("hq/sheets.json", { type: "json" }); } catch {}
  let readError = "";
  const age = got ? now - got.at : Infinity;
  if (!fresh && age > SHEET_TTL && age <= SHEET_STALE_OK && typeof later === "function") {
    /* the copy now, the new read in the background (see SHEET_STALE_OK) */
    later(readSheet(rawKey, sheetId, fetchImpl).then(async (read) => {
      if (read.error) { console.error("hq sheet (background): " + read.error); return; }
      try { await cache.setJSON("hq/sheets.json", { at: Math.max(now, Date.now()), sheets: read.sheets }); } catch {}
    }).catch(() => {}));
  } else if (!got || age > SHEET_TTL || fresh) {
    const read = await lap("google", readSheet(rawKey, sheetId, fetchImpl));
    if (read.error) {
      console.error("hq sheet: " + read.error);
      if (!got) return { connected: true, error: read.error };
      readError = read.error; /* the older copy is shown, and the answer says so */
    } else {
      got = { at: now, sheets: read.sheets };
      try { await cache.setJSON("hq/sheets.json", got); } catch {}
    }
  }
  const [fxr, meta, staff, keyBefore] = await Promise.all([lap("fx", rates(cache, monthsIn(got.sheets, today), today, fetchImpl, fxStarted)), metaP, staffP, keyP]);
  const metaKey = keyHealth(metaAsked ? await readKeyHealth(cache) : keyBefore, !!env("META_ADS_TOKEN"));
  return { connected: true, ...hqModel(got.sheets, today, fxr.fx, meta, spHM(now), staff), metaKey, health: healthFor(got.at, fxr, today),
    readAt: new Date(got.at).toISOString(), generated: new Date(now).toISOString(), ...(readError ? { staleBecause: readError } : {}) };
}
