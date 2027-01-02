/* HQ › Accounts › the iPhone farm (8 Dec 2026). Luke: "the account section should have a similar build to pamba like
   warmings scheduled, posts scheduled, ability to cancel etc, data on the posts". Contract: farm-link/FARM-HQ-CONTRACT.md
   on the Mac mini (not in this repo); the Pamba breakdown: Session Notes/2026-12-08-pamba-breakdown.md.

   Who owns what: HQ owns settings and intent (which accounts the farm runs, warming, search terms, pace, the post queue,
   a person's cancel / move / retry / pause); farm-link on the Mac mini owns what actually happened (times, results,
   screenshots, stats) and reports it with the worker key every minute (POST farm/sync). HQ never calls the Mac.

   Blob store "edits":
     farm/settings.json   { timezone, windows, accounts: [account settings], seeded }
     farm/state.json      { at, phones, accounts: {id: status}, schedule: {id: [items]}, log }   the last sync
     farm/act/<key>.json  { items: [activity, ...newest first] }  per account (newest 500, 60 days)
     farm/posts.json      { items: [post item] }                  HQ's post queue (autopost), with the farm's results
     farm/commands.json   { items: [command] }                    a person's actions, until the farm acks them
     farm/shots.json      { items: [{id, account, at}] }          + farm/shotbin/<id> (the JPEG bytes), 60 days
   Pamba round 2 (8 Dec 2026; contract "§ Pamba round 2"; Luke: "ok build all that now just no the ai avatar or comments"):
     farm/profiles.json   { accounts: {id: {current, last: {field: applied ms}, requests: [..newest 20]}} }  Edit profile
     farm/photos.json     { items: [{id, account, sha256, size, type, at}] } + farm/photo/<id> (JPEG/PNG bytes), 30 days
     farm/stories.json    { items: [story item] }                   stories (one picture or video <= 60 s, now or later)
     farm/storyfile/<id>.json {id, account, size, sha256, type, seconds, chunks, at} + farm/storypart/<id>/<i>
     farm/follows.json    { accounts: {id: {items: [{handle, status waiting|done|failed, at?, why?}], savedAt}} }
     farm/daily.json      { totals: {day: views on every farm post, read the first time that day} }  the daily summary
     farm/totals.json     { [accountId]: {day: {followers, views, likes, posts, at, by}} }  each account's own totals, one
                          row per Irish day (9 Dec 2026; the phone's sync accounts[].totals and Laura's log_youtube_stats)
   Rules both sides keep: a phone does one thing at a time; never the same edit on two accounts of one platform; a post
   is never retried by itself (Retry is a person's button); pace = warm-up first, then 1 a day for 10 days, then 2.
   Never: @badscandal (the main account) on any app; @badscandalfanedits on TikTok or Instagram (Pamba runs it).
   26 Dec 2026 (Luke: "remove all links to youtube API's we won't use them anymore"): every YouTube channel posts from a
   phone's YouTube app, the fan-edits channel too. A channel not on a phone yet holds its Shorts (see releaseHeld). */
import { createHash } from "node:crypto";
import { mutate } from "./staff.mjs";
import { EditsError } from "./edits.mjs";
import * as B from "./banks.mjs";
import * as P from "./posts.mjs";
import { stripStock, snapshot as draftSnapshot } from "./library-captions.mjs";
import * as T from "./totals.mjs";
import {readReleases as readShorts} from "./yt-release.mjs";
import * as H from "./hashtags.mjs";

/* 29 Dec 2026: a booking's hashtags. Each account takes the set saved for it on the upload (New post: planner.hashtags,
   "" = Luke cleared it for this post), else the set last used on that account. A Codex/Claude description never keeps
   hashtags of its own once Luke's are there. */
export function tagsFor(rec, accountId, last) {
  const saved = rec && rec.planner && rec.planner.hashtags;
  const own = saved && typeof saved === "object" && Object.hasOwn(saved, accountId) ? saved[accountId] : undefined;
  const raw = typeof own === "string" ? own : (last && last[accountId]) || "";
  const p = H.parseHashtags(raw);
  return p.over ? "" : p.text;
}
function withTags(snap, rec, accountId, last) {
  const tags = tagsFor(rec, accountId, last), out = { ...snap };
  if (!tags) return out;
  out.hashtags = tags;
  if (out.caption && ["codex", "claude"].includes(out.captionSource)) out.caption = H.stripHashtags(out.caption) || out.caption;
  return out;
}
const tagSets = (items) => Object.fromEntries(items.filter((p) => p && p.hashtags).map((p) => [p.account, p.hashtags]));

export const SETTINGS = "farm/settings.json";
export const STATE = "farm/state.json";
export const POSTS = "farm/posts.json";
export const COMMANDS = "farm/commands.json";
export const SHOTS = "farm/shots.json";
export const actKey = (id) => "farm/act/" + id.replace(":", "_") + ".json";
export const shotBin = (id) => "farm/shotbin/" + id;
export const KEEP_MS = 60 * 86400000;
export const MAX_ACT = 500;
export const ONLINE_MS = 3 * 60 * 1000;
export const SHOT_MAX = 250 * 1024;
export const BLOCKED = ["badscandal", "badscandalfanedits"];
export const FARM_PLATFORMS = ["tiktok", "instagram"];
/* 23 Dec 2026: every app a phone can run, in posting order. YouTube is on a phone only where Luke put it there
   (setYoutube below); a channel not on a phone yet posts nothing (its Shorts hold), so "is this a farm app" still asks
   FARM_PLATFORMS. */
export const PHONE_APPS = [...FARM_PLATFORMS, "youtube"];
/* 26 Dec 2026: on YouTube only the main account stays off the phones (no more Mac / API channels) */
export const BLOCKED_YOUTUBE = [BLOCKED[0]];
export const FIRST = [{ platform: "tiktok", handle: "good_scandal" }, { platform: "instagram", handle: "badscandalfans" }];
export const SEARCH_DEFAULT = ["movie edits", "romantic movie edits", "movie flow edits", "romance movies"];
export const WINDOWS_DEFAULT = [["08:00", "11:00"], ["12:00", "15:00"], ["18:00", "21:00"], ["21:30", "23:30"]];
/* 8 Dec 2026 (Luke): "the timezone for these phones will be Ireland": warm-ups and posts at Irish times */
export const TZ_DEFAULT = "Europe/Dublin";
const TZ_OLD = "America/Sao_Paulo";
export const BY = "iPhone farm";
/* 21 Dec 2026 (Luke: a past day "just showed warmings as cancelled"): a finished session, check or numbers read arrives as
   "completed". It was dropped here, so a past day kept only its cancelled rows. A post or story never ends "completed". */
const SCHED_STATUS = ["scheduled", "in_progress", "posted", "verified", "completed", "not_visible", "failed", "being_fixed", "cancelled", "skipped"];
const FINAL = ["posted", "verified", "not_visible", "failed", "cancelled", "skipped"];
/* 8 Dec 2026 (contract §0): HQ is the scheduler and Codex writes the caption in HQ. A post item starts as needs_caption
   (with its exact time already picked); once its caption lands it is "scheduled" and only then handed to the farm. */
const OPEN = ["needs_caption", "scheduled", "in_progress", "being_fixed"];
const HANDED = ["scheduled", "in_progress", "being_fixed"];
const WAITING = ["needs_caption", "scheduled", "being_fixed"];
export const SPACING_MS = 30 * 60 * 1000;
export const OFFER_AHEAD_MS = 10 * 60 * 1000;
export const FREEZE_MS = 10 * 60 * 1000;
export const LAST_HM = "23:40";
export const CAPTION_RETRY_MS = 10 * 60 * 1000;
const NOT_COUNTED = ["cancelled", "failed", "skipped", "not_visible"];
const ACC_STATUS = ["warming", "posting", "paused", "restricted", "signed_out", "wrong_account", "needs_setup", "banned", "track_only"]; /* 8 Dec 2026: + wrong_account (farm-link); + banned, track_only (Pamba round 2) */
const ACT_KINDS = ["warming", "post", "health", "verify", "stats", "note", "profile", "story", "follow", "archive", "delete"];
const ACT_STATUS = ["completed", "failed", "partial"];
const CMD_TYPES = ["cancel", "move", "retry", "mark_posted", "pause", "resume", "follow_resume", "run_health", "run_stats", "profile", "archive", "delete", "follow_list"];
const SCHED_KINDS = ["warm", "post", "health", "stats", "verify", "story", "profile", "follow", "archive", "delete"];
/* Pamba round 2: an account the phone finds signed out, banned, restricted or on another account stops posting by
   itself (settingsOut says paused, its posts and stories aren't handed out, autopost skips it) until the farm says
   otherwise; a Needs you line says what to do */
export const BAD_STATES = ["signed_out", "banned", "restricted", "wrong_account"];
export const PROFILES = "farm/profiles.json";
export const PHOTOS = "farm/photos.json";
export const STORIES = "farm/stories.json";
export const FOLLOWS = "farm/follows.json";
export const DAILY = "farm/daily.json";
export const photoBin = (id) => "farm/photo/" + id;
export const storyFile = (id) => "farm/storyfile/" + id + ".json";
export const storyPart = (id, i) => "farm/storypart/" + id + "/" + i;
export const NAME_DAYS = 7, USERNAME_DAYS = 30, LINK_DAYS = 7, LINK_FOLLOWERS = 1000;
export const BIO_MAX = { tiktok: 160, instagram: 150 };
export const NAME_MAX = { tiktok: 30, instagram: 64 };
export const COMMENT_MAX = { tiktok: 150, instagram: 2200 };
export const PHOTO_MAX = 3 * 1024 * 1024;
export const STORY_MAX = 100 * 1024 * 1024;
export const STORY_SECONDS = 60;
export const STORY_CHUNK = 3 * 1024 * 1024;
export const FOLLOW_MAX = 50;
const STORY_TYPES = ["image/jpeg", "image/png", "video/mp4", "video/quicktime"];
const ID_RE = /^(?:(?:tiktok|instagram):[a-z0-9._]{2,30}|youtube:[a-z0-9._-]{2,30})$/;
const HANDLE_RE = /^[a-z0-9._]{1,30}$/;
export const PROFILE_FIELDS = ["name", "username", "bio", "link", "photo"];
const FILE_RE = /^f[a-z0-9]{8,20}$/;
const ITEM_RE = /^[A-Za-z0-9_-]{4,40}$/;
const SHOT_RE = /^[A-Za-z0-9_-]{6,40}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const fail = (m, s = 400, code) => { throw new EditsError(m, s, code); };
const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const num = (v, lo, hi, d) => { const x = Number(v); return v === "" || v == null || !Number.isFinite(x) ? d : Math.min(hi, Math.max(lo, Math.round(x))); };
const ms = (v, now) => { const x = Number(v); return Number.isFinite(x) && x > 0 && x < now + 400 * 86400000 ? Math.round(x) : 0; };
const bool = (v, d) => (typeof v === "boolean" ? v : d);
const list = (d) => (d && Array.isArray(d.items) ? d.items.filter((x) => x && typeof x === "object") : []);
const handleOf = (h) => String(h || "").trim().replace(/^@/, "").toLowerCase();
export const idOf = (platform, handle) => platform + ":" + handleOf(handle);
export const blocked = (id) => { const [pl, h = ""] = String(id || "").split(":"); return (pl === "youtube" ? BLOCKED_YOUTUBE : BLOCKED).includes(h); };
export const newId = (prefix, now, rand = Math.random) => prefix + now.toString(36) + Math.floor(rand() * 36 ** 5).toString(36).padStart(5, "0");
/* 11 Dec 2026: "@<its CURRENT handle> (TikTok)": accs = the farm's accounts (or one account); the id's handle only when
   no current one is known (an id never changes when an account is renamed) */
export const accLabel = (id, accs) => {
  const [p] = String(id).split(":");
  const list = Array.isArray(accs) ? accs : accs && typeof accs === "object" ? [accs] : [];
  const a = list.find((x) => x && x.id === id);
  const h = a && a.handle ? String(a.handle).replace(/^@+/, "") : B.handleOfId(id, null);
  return "@" + h + " (" + (B.PLATFORM_LABEL[p] || p) + ")";
};

/* ---------- days in the farm's time zone ---------- */
export function tzOk(tz) { try { new Intl.DateTimeFormat("en-CA", { timeZone: tz }); return true; } catch { return false; } }
export function dayOf(t, tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tzOk(tz) ? tz : TZ_DEFAULT, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
}
export const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
/* the ms of a wall-clock time (day + "HH:MM") in a time zone */
function offsetAt(t, tz) {
  const parts = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t))) parts[x.type] = x.value;
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - Math.floor(t / 1000) * 1000;
}
export function zonedMs(day, hm, tz) {
  const z = tzOk(tz) ? tz : TZ_DEFAULT;
  const [y, m, d] = day.split("-").map(Number), [hh, mm] = hm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - offsetAt(guess, z);
  t = guess - offsetAt(t, z);
  return t;
}
const minuteClock=tz=>new Intl.DateTimeFormat("en-GB",{timeZone:tzOk(tz)?tz:TZ_DEFAULT,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export const hmOf = (t, tz) => minuteClock(tz).format(new Date(t));

/* ---------- settings ---------- */
export function defaultWarming() {
  return { on: true, sessionsPerDay: 3, minMinutes: 6, maxMinutes: 8, daysNeeded: 7, searchOn: true, searchTerms: SEARCH_DEFAULT.slice(), followOn: false,
    aroundPosts: { on: false, minutes: 5 } };
}
/* Pamba round 2: "extra scrolling around posts" (N minutes before and after each post), the follow list's pace (1 a day
   from warm-up day 8), track only (stats and health only), and the profile switches */
/* 19 Dec 2026 (Luke: "5 per week after day 8 of warming", "there should be an option to disable follows in the settings
   of the accounts section"): follows are no longer one a day from a typed list. The phone follows creators it meets in
   its normal sessions: follow {on, perWeek 0-7, fromDay 1-60}. on is the account's own switch (off unless turned on). A
   setting saved before ({on, perDay, fromDay}) still reads: perDay is dropped, on is kept only when it was true.
   engage {on, comments}: quiet engagement (reads comments, visits profiles) is on; comments (drafted by Codex) are off
   until turned on, and never go to the phone as on while engagement is off. */
export const FOLLOW_WEEK_MAX = 7;
export const defaultFollow = () => ({ on: false, perWeek: 5, fromDay: 8 });
export const defaultEngage = () => ({ on: true, comments: false });
const part = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
export function cleanFollow(f, base) {
  const b = { ...defaultFollow(), ...part(base) }, x = part(f), d = defaultFollow();
  return { on: bool(x.on, b.on === true), perWeek: num(x.perWeek, 0, FOLLOW_WEEK_MAX, num(b.perWeek, 0, FOLLOW_WEEK_MAX, d.perWeek)), fromDay: num(x.fromDay, 1, 60, num(b.fromDay, 1, 60, d.fromDay)) };
}
export function cleanEngage(e, base) {
  const b = { ...defaultEngage(), ...part(base) }, x = part(e);
  return { on: bool(x.on, b.on !== false), comments: bool(x.comments, b.comments === true) };
}
export const defaultSwitches = () => ({ blockAiComments: false, autoAppeal: false });
function cleanAround(x, b) {
  const base = b && typeof b === "object" ? b : { on: false, minutes: 5 }, v = x && typeof x === "object" ? x : {};
  return { on: bool(v.on, !!base.on), minutes: num(v.minutes, 1, 15, num(base.minutes, 1, 15, 5)) };
}
/* an account as saved before round 2 gets the new parts with their defaults */
/* 28 Dec 2026 (Luke: "It's okay for new accounts to like, save, and repost from day one on TikTok ... remove that even
   option to adjust that from the settings"): there is no "likes from day" setting. A value saved before is dropped when
   read; farm-link no longer asks for it (TikTok likes from day 1, Instagram keeps its own fixed ramp). */
function fill(a) {
  const w = a.warming && typeof a.warming === "object" ? a.warming : defaultWarming();
  a.warming = { ...defaultWarming(), ...w, aroundPosts: cleanAround(w.aroundPosts) };
  delete a.warming.likesFromDay;
  a.follow = cleanFollow(a.follow);
  a.engage = cleanEngage(a.engage);
  a.switches = { blockAiComments: !!(a.switches && a.switches.blockAiComments) && a.platform === "tiktok", autoAppeal: !!(a.switches && a.switches.autoAppeal) };
  a.trackOnly = !!a.trackOnly;
  if (!a.handle) a.handle = String(a.id).split(":")[1];
  return a;
}
/* 8 Dec 2026 (Luke): a new account only warms for its first week (no likes or saves on days 1-2), then posts once a week;
   "eventually we can see later": everyDays (1 = the per-day pace alone) is the gap between posting days */
export function defaultPosting() { return { on: true, everyDays: 7, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 }; }
/* 8 Dec 2026 (Luke: "we will never do more than 3 posts in a day per account every account"): the hard cap per account
   and day, whatever its settings say (a stored maxPerDay of 4 reads as 3); YouTube keeps the same cap (uploads.mjs) */
export const DAY_MAX = 3;
/* 28 Dec 2026: the posts-a-day pace is off; the code stays for reading old settings */
const PACE_ON = false;
export function cleanWarming(w, base) {
  const b = base || defaultWarming(), x = w && typeof w === "object" ? w : {};
  const minM = num(x.minMinutes, 3, 60, b.minMinutes);
  const terms = Array.isArray(x.searchTerms) ? x.searchTerms.map((t) => str(t, 40).toLowerCase()).filter((t, i, a) => t && a.indexOf(t) === i).slice(0, 12) : b.searchTerms;
  return {
    on: bool(x.on, b.on), sessionsPerDay: num(x.sessionsPerDay, 1, 6, b.sessionsPerDay), minMinutes: minM,
    maxMinutes: Math.max(minM, num(x.maxMinutes, 3, 60, Math.max(minM, b.maxMinutes))),
    daysNeeded: num(x.daysNeeded, 0, 30, b.daysNeeded), searchOn: bool(x.searchOn, b.searchOn), searchTerms: terms, followOn: bool(x.followOn, b.followOn),
    aroundPosts: cleanAround(x.aroundPosts, b.aroundPosts),
  };
}
/* 11 Dec 2026 (Luke: "lets make the settings make more sense do how often (one post every 1 days) it should give us the
   option to change posts amount too like 2 posts every x or 3 posts every x"): ONE control, "[N] posts every [X] days".
   Stored as posting.posts (N, 1-3) with posting.everyDays (X, 1-30). The scheduler puts at most N posts in any X days in
   a row and at most ceil(N / X) on one day (so 2 every 3 days goes out on two days, 3 every day is 3 that day), at the
   same random minutes inside the windows; never more than 3 a day. No first-10-days ramp in the new control.
   A setting saved before (no posts) keeps working exactly as it did (legacy, below): everyDays > 1 = one post on a day,
   then none for everyDays - 1 days; everyDays 1 = perDayFirst10 a day for the first 10 posting days, then perDayAfter,
   never above maxPerDay. It reads as the new words (paceOf) and turns into the new control the first time it is changed.
   The old fields are still written (farm-link's plan.account_settings reads them; it schedules nothing itself). */
export const POSTS_MAX = DAY_MAX;
export const EVERY_MAX = 30;
export const hasCount = (p) => !!p && Number.isInteger(p.posts) && p.posts >= 1;
export const perDayCap = (n, x) => Math.min(DAY_MAX, Math.ceil(n / Math.max(1, x)));
export function cleanPosting(p, base) {
  const b = base || defaultPosting(), x = p && typeof p === "object" ? p : {};
  const every = num(x.everyDays, 1, EVERY_MAX, b.everyDays === undefined ? 7 : b.everyDays);
  const want = x.posts != null && x.posts !== "" ? num(x.posts, 1, POSTS_MAX, 1) : hasCount(b) ? Math.min(POSTS_MAX, b.posts) : null;
  if (want != null) {
    const cap = perDayCap(want, every);
    return { on: bool(x.on, b.on), posts: want, everyDays: every, perDayFirst10: cap, perDayAfter: cap, maxPerDay: cap };
  }
  const max = Math.min(DAY_MAX, num(x.maxPerDay, 1, DAY_MAX, Math.min(DAY_MAX, b.maxPerDay)));
  return { on: bool(x.on, b.on), everyDays: every, perDayFirst10: Math.min(max, num(x.perDayFirst10, 0, DAY_MAX, Math.min(DAY_MAX, b.perDayFirst10))), perDayAfter: Math.min(max, num(x.perDayAfter, 0, DAY_MAX, Math.min(DAY_MAX, b.perDayAfter))), maxPerDay: max };
}
/* what a posting setting means, as the control shows it: {posts, everyDays, first10} (first10: an old setting's
   per-day pace for its first 10 posting days, when it differs; null otherwise) */
export function paceOf(p) {
  const x = p && typeof p === "object" ? p : defaultPosting();
  if (hasCount(x)) return { posts: Math.min(POSTS_MAX, x.posts), everyDays: Math.max(1, x.everyDays || 1), first10: null };
  const every = Math.max(1, Number(x.everyDays) || 1), max = Math.min(DAY_MAX, Number(x.maxPerDay) || DAY_MAX);
  if (every > 1) return { posts: 1, everyDays: every, first10: null };
  const after = Math.min(max, Number(x.perDayAfter) || 0), first = Math.min(max, Number(x.perDayFirst10) || 0);
  return { posts: after, everyDays: 1, first10: first !== after ? first : null };
}
/* "1 post every day", "2 posts every 3 days" */
export function paceWords(p) {
  const v = paceOf(p);
  const base = v.posts + (v.posts === 1 ? " post" : " posts") + " every " + (v.everyDays === 1 ? "day" : v.everyDays + " days");
  return v.first10 != null ? base + " (" + v.first10 + " a day for its first 10 posting days)" : base;
}
function newAccount(platform, handle, page) {
  return { id: idOf(platform, handle), platform, handle: handleOf(handle), page: page || null, phone: "", enabled: true, paused: false, warming: defaultWarming(), posting: defaultPosting(),
    /* 2 Jan 2027 (Luke: "follows those can always be on with new accounts, new accounts warming just can't post for first
       7 days"): a NEW account starts with follows on from its first day (engagement is on by default). Accounts already
       saved keep their own setting; defaultFollow (off) still fills a saved account that has no follow block */
    follow: { ...defaultFollow(), on: true, fromDay: 1 }, engage: defaultEngage(), switches: defaultSwitches(), trackOnly: false };
}
/* the first two accounts (Luke, 8 Dec 2026: "the first accounts to get working is good_scandal (tiktok) and
   badscandalfans (instagram)"), in the account group that holds them (matched by handle), else unassigned */
export function seed(pages) {
  const live = (pages || []).filter((p) => p && !p.retired);
  const accounts = FIRST.map((f) => {
    const pg = live.find((p) => handleOf(p[f.platform]) === f.handle);
    return newAccount(f.platform, f.handle, pg ? pg.id : null);
  });
  return { timezone: TZ_DEFAULT, tzMoved: true, windows: WINDOWS_DEFAULT.map((w) => w.slice()), accounts, seeded: true };
}
export async function readSettings(store, strict=false) {
  const doc = await store.get(SETTINGS, { type: "json",consistency:"strong" }).catch(e => {if(strict)throw e;return null;});
  if (doc && Array.isArray(doc.accounts)) return { ...moveToIreland(doc), accounts: doc.accounts.filter((a) => a && ID_RE.test(a.id) && !blocked(a.id)).map(fill) };
  return seed(await B.readPages(store));
}
/* settings saved before 8 Dec 2026 were on São Paulo time: moved to Ireland once (tzMoved), after that the person's choice */
function moveToIreland(doc) {
  if (doc && !doc.tzMoved) { if (!doc.timezone || doc.timezone === TZ_OLD) doc.timezone = TZ_DEFAULT; doc.tzMoved = true; }
  return doc;
}
async function changeSettings(store, fn) {
  const pages = await B.readPages(store);
  return mutate(store, SETTINGS, null, (cur) => {
    const doc = moveToIreland(cur && Array.isArray(cur.accounts) ? cur : seed(pages));
    doc.accounts = doc.accounts.filter((a) => a && ID_RE.test(a.id) && !blocked(a.id)).map(fill);
    const value = fn(doc, pages);
    return { replace: doc, value };
  });
}
function cleanWindows(w) {
  if (!Array.isArray(w)) return null;
  const out = w.slice(0, 6).map((x) => (Array.isArray(x) && HM_RE.test(x[0]) && HM_RE.test(x[1]) && x[0] < x[1] ? [x[0], x[1]] : null));
  return out.length && out.every(Boolean) ? out.sort((a, b) => (a[0] < b[0] ? -1 : 1)) : null;
}

/* ---------- reading the rest ---------- */
async function readAll(store, strict=false) {
  const get=key=>store.get(key,{type:"json",consistency:"strong"}).catch(e=>{if(strict)throw e;return null;});
  const [settings, state, posts, commands, stories] = await Promise.all([
    readSettings(store,strict),get(STATE),get(POSTS),get(COMMANDS),get(STORIES)]);
  const st = state || { at: 0, phones: [], accounts: {}, schedule: {}, log: [] };
  /* 8 Dec 2026 (Luke: "in the phones section it doesn't say what accounts are on the iphone 12"): an account set up
     on the Mac has no phone in HQ's settings, but the farm reports the phone it is on. Use that, so Phones lists its
     accounts and the 30-minute gap between posts on one phone counts both apps. */
  for (const a of settings.accounts || []) {
    const rep = st.accounts && st.accounts[a.id];
    if (!a.phone && rep && typeof rep.phone === "string" && rep.phone) a.phone = rep.phone;
  }
  return { settings, state: st, posts: list(posts), commands: list(commands), stories: list(stories) };
}
const accStatus = (state, id) => (state.accounts && state.accounts[id]) || null;

/* ---------- pace: the first day a post fits ---------- */
/* allowed posts on day d for an account: none while warming (the farm's warm-up not done), then perDayFirst10 for the
   account's first 10 posting days, then perDayAfter; never above maxPerDay; 0 when posting is off */
export function allowedOn(acc, st, day, today) {
  const p = acc.posting || defaultPosting(), w = acc.warming || defaultWarming();
  if (!p.on) return 0;
  const status = st && st.status;
  const warmLeft = status === "posting" ? 0 : Math.max(0, (w.daysNeeded || 0) - (st && Number.isFinite(st.warmDay) ? st.warmDay : 0));
  const start = addDays(today, warmLeft);
  if (day < start) return 0;
  const postDay = (status === "posting" && st && Number.isFinite(st.postDay) ? st.postDay : 0) + daysBetween(status === "posting" ? today : start, day);
  /* 28 Dec 2026 (Luke: "remove that daily feature ... i'll organise all the posting myself"): no posts-a-day cap and
     no "every X days" gap. Posting off and the warm-up still say 0; any other day takes as many as the person books
     (the 30 minutes between posts on one phone and nothing after 23:40 still hold). The old settings are kept, unused. */
  void postDay;
  return Infinity;
}
const dayOfItem = (it, tz) => it.day || (it.at ? dayOf(it.at, tz) : "");
const counted = (it) => !NOT_COUNTED.includes(it.status);
/* everyDays: no other post of the account (scheduled or done) within everyDays - 1 days of day d, the same day
   included. 8 Dec 2026: the same day used to be left to the daily cap, so once an account reached its 2-a-day
   stage a "once a week" account got two posts on one day (TikTok, Tue 22 Dec). */
export function gapOk(acc, items, tz, d, exceptId) {
  /* 28 Dec 2026: no gap between posting days any more (see allowedOn) */
  if (!PACE_ON) return true;
  const p = acc.posting || {};
  /* 11 Dec 2026: "N posts every X days": every run of X days that holds d keeps under N with one more post on d */
  if (hasCount(p)) {
    const x = Math.max(1, p.everyDays || 1);
    if (x === 1) return true;   /* the day's own cap (allowedOn) is N */
    const off = items.filter((it) => it.account === acc.id && it.id !== exceptId && counted(it)).map((it) => daysBetween(d, dayOfItem(it, tz))).filter((k) => Number.isFinite(k) && Math.abs(k) < x);
    for (let s = -(x - 1); s <= 0; s++) if (off.filter((k) => k >= s && k <= s + x - 1).length >= p.posts) return false;
    return true;
  }
  const gap = (p.everyDays || 1) - 1;
  if (gap < 1) return true;
  return !items.some((it) => it.account === acc.id && it.id !== exceptId && counted(it) && Math.abs(daysBetween(dayOfItem(it, tz), d)) <= gap);
}
export function nextDay(acc, st, items, tz, now, exceptId, from) {
  const today = dayOf(now, tz);
  for (let i = 0; i < 90; i++) {
    const d = addDays(today, i), cap = allowedOn(acc, st, d, today);
    if (!cap || (from && d < from) || !gapOk(acc, items, tz, d, exceptId)) continue;
    const n = items.filter((it) => it.account === acc.id && it.id !== exceptId && counted(it) && dayOfItem(it, tz) === d).length;
    if (n < cap) return d;
  }
  return null;
}
/* the posts that share a phone with this account (an account without a phone: only its own) */
function phoneMates(acc, accounts) { return acc.phone ? accounts.filter((a) => a.phone === acc.phone).map((a) => a.id) : [acc.id]; }
/* is a time free: inside a window, not after 23:40, in the future (15 min on), 30 min from every other post on the phone */
function minuteCheck(acc,accounts,items,windows,tz,now,exceptId){
  // One phone and formatter per search, even when showing a full day of choices.
  const mates=new Set(phoneMates(acc,accounts));
  const busy=items.filter(it=>it.id!==exceptId&&mates.has(it.account)&&counted(it)&&it.at).map(it=>it.at);
  const clock=minuteClock(tz);
  return t=>{
    if(t<now+15*60000)return false;
    const hm=clock.format(t);
    if(hm>LAST_HM || windows?.length&&!windows.some(([a,b])=>hm>=a&&hm<=b))return false;
    return !busy.some(at=>Math.abs(at-t)<SPACING_MS);
  };
}
export function slotOk(t, acc, accounts, items, windows, tz, now, exceptId) {
  return minuteCheck(acc,accounts,items,windows,tz,now,exceptId)(t);
}
function freeMinutes(day,acc,accounts,items,windows,tz,now,exceptId,minAt=0){
  const free = [],fits=minuteCheck(acc,accounts,items,windows,tz,now,exceptId);
  for (const w of windows && windows.length ? windows : WINDOWS_DEFAULT) {
    const a = zonedMs(day, w[0], tz), b = zonedMs(day, w[1] < LAST_HM ? w[1] : LAST_HM, tz);
    for (let t = a; t <= b; t += 60000) if (t > minAt && fits(t)) free.push(t);
  }
  return free;
}
/* a random free minute on a day (null when that day has none) */
export function pickAt(day, acc, accounts, items, windows, tz, now, exceptId, rand = Math.random, minAt = 0) {
  const free=freeMinutes(day,acc,accounts,items,windows,tz,now,exceptId,minAt);
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}
/* the first day the pace allows that also has a free minute -> {day, at} or null */
export function nextSlot(acc, st, items, settings, now, exceptId, rand, minAt = 0) {
  const tz = settings.timezone;
  let from = minAt ? dayOf(minAt, tz) : "";
  for (let i = 0; i < 90; i++) {
    const day = nextDay(acc, st, items, tz, now, exceptId, from);
    if (!day) return null;
    const at = pickAt(day, acc, settings.accounts, items, settings.windows, tz, now, exceptId, rand, minAt);
    if (at) return { day, at };
    from = addDays(day, 1);
  }
  return null;
}

/* ---------- the worker side: POST farm/sync ---------- */
function cleanPhone(p, now) {
  if (!p || typeof p !== "object") return null;
  const udid = str(p.udid, 60);
  if (!/^[A-Za-z0-9-]{8,60}$/.test(udid)) return null;
  const busy = p.busy && typeof p.busy === "object" ? { kind: str(p.busy.kind, 20), item: str(p.busy.item, 40), since: ms(p.busy.since, now) } : null;
  return { udid, name: str(p.name, 40), model: str(p.model, 40), ios: str(p.ios, 20), online: !!p.online, battery: p.battery == null ? null : num(p.battery, 0, 100, null),
    charging: !!p.charging, wifi: !!p.wifi, busy: busy && busy.kind ? busy : null, log: cleanPhoneLog(p.log, now) };
}
/* 10 Dec 2026 (Luke: "a log is added to the phone section, and it says what happened and how it was fixed"): the
   phone's own log, kept by farm-link and sent whole with the phone each sync. Newest first, at most 15 rows */
function cleanPhoneLog(log, now) {
  return (Array.isArray(log) ? log : []).slice(0, 15).map((r) => {
    if (!r || typeof r !== "object" || !SHOT_RE.test(String(r.id || "")) || !ID_RE.test(String(r.account || "")) || blocked(r.account)) return null;
    const at = ms(r.at, now);
    const what = str(r.what, 200);
    if (!at || at > now + 86400000 || !what) return null;
    const row = { id: r.id, at, account: r.account, what, fix: str(r.fix, 200), outcome: str(r.outcome, 120), tone: ["ok", "bad", "wait"].includes(r.tone) ? r.tone : "bad" };
    if (SHOT_RE.test(String(r.shot || ""))) row.shot = String(r.shot);
    return row;
  }).filter(Boolean);
}
function cleanAccState(a, now) {
  if (!a || typeof a !== "object" || !ID_RE.test(String(a.id || "")) || blocked(a.id)) return null;
  return { id: a.id, page: str(a.page, 40) || null, phone: str(a.phone, 60), status: ACC_STATUS.includes(a.status) ? a.status : "needs_setup",
    warmDay: num(a.warmDay, 0, 365, 0), warmDaysNeeded: num(a.warmDaysNeeded, 0, 60, 7), postDay: num(a.postDay, 0, 3650, 0), nextSession: ms(a.nextSession, now) || null, ...(a.nextKind ? { nextKind: str(a.nextKind, 24) } : {}),
    /* Pamba round 2 (HQ's addition): the followers the phone last read (the link rule needs them on TikTok) */
    ...(a.followers != null && Number.isFinite(Number(a.followers)) ? { followers: num(a.followers, 0, 1e10, 0) } : {}),
    ...(Number.isSafeInteger(a.followersAt) && a.followersAt>0 && a.followersAt<=now ? {followersAt:a.followersAt} : {}),
    /* 9 Dec 2026 (Luke: "checks the numbers once a day, the total"): the newest read of the account's own totals */
    ...(T.cleanTotals(a.totals, now) ? { totals: T.cleanTotals(a.totals, now) } : {}),
    /* 28 Dec 2026 (Luke: a Resume follows button): the farm's own follow stop, null when follows aren't stopped. An
       older farm-link doesn't send it: nothing is stored then */
    ...("followStopped" in a ? { followStopped: cleanFollowStop(a.followStopped, now) } : {}),
    /* 29 Dec 2026 (Luke: "the old names to be fixed"): a username changed on the phone (accounts[].renamed, see applyRenames) */
    ...(cleanRenamed(a.id, a.renamed, now) ? { renamed: cleanRenamed(a.id, a.renamed, now) } : {}) };
}
/* {from, to, at?}: two different valid usernames for the account's app (YouTube handles may have hyphens), else null */
export function cleanRenamed(id, v, now) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const pl = String(id || "").split(":")[0], re = pl === "youtube" ? /^[a-z0-9._-]{2,30}$/ : /^[a-z0-9._]{2,30}$/;
  const from = handleOf(v.from), to = handleOf(v.to);
  if (!re.test(from) || !re.test(to) || from === to) return null;
  const at = ms(v.at, now);
  return { from, to, ...(at && at <= now + 60000 ? { at } : {}) };
}
/* {reason (≤300), at (ms)|null} or null */
export function cleanFollowStop(v, now) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const reason = str(v.reason, 300);
  if (!reason) return null;
  const at = ms(v.at, now);
  return { reason, at: at && at <= now + 60000 ? at : null };
}
function cleanSched(s, now) {
  if (!s || typeof s !== "object" || !ITEM_RE.test(String(s.id || "")) || !ID_RE.test(String(s.account || "")) || blocked(s.account)) return null;
  if (!SCHED_KINDS.includes(s.kind) || !SCHED_STATUS.includes(s.status)) return null;
  if (s.status === "completed" && (s.kind === "post" || s.kind === "story")) return null;
  const at = ms(s.at, now);
  if (!at) return null;
  const it = { id: s.id, account: s.account, kind: s.kind, at, status: s.status };
  const note = str(s.note, 200); if (note) it.note = note;
  const url = str(s.postUrl, 300); if (/^https:\/\/(www\.)?(tiktok|instagram|youtube)\.com\//.test(url)) it.postUrl = url;
  return it;
}
function cleanAct(a, now) {
  if (!a || typeof a !== "object" || !SHOT_RE.test(String(a.id || "")) || !ID_RE.test(String(a.account || "")) || blocked(a.account)) return null;
  const at = ms(a.at, now);
  if (!at || at > now + 86400000 || !ACT_KINDS.includes(a.kind) || !ACT_STATUS.includes(a.status)) return null;
  const it = { id: a.id, account: a.account, at, kind: a.kind, status: a.status, text: str(a.text, 300) };
  if (a.durationSec != null) it.durationSec = num(a.durationSec, 0, 86400, 0);
  if (a.summary && typeof a.summary === "object") {
    const s = a.summary;
    it.summary = { videos: num(s.videos, 0, 10000, 0), likes: num(s.likes, 0, 10000, 0), saves: num(s.saves, 0, 10000, 0), follows: num(s.follows, 0, 1000, 0),
      searches: Array.isArray(s.searches) ? s.searches.map((t) => str(t, 40)).filter(Boolean).slice(0, 10) : [] };
    if(a.kind==="warming"){
      /* 28 Dec 2026 (Luke: "every session judges"): niche = videos judged on-niche, judged = videos the phone judged */
      for(const k of ["niche","judged","assessed","unsure","skippedActions","interruptedActions","commentReads","profileVisits","likesUnconfirmed","reposts","savesUnconfirmed","repostsUnconfirmed"])
        if(Number.isSafeInteger(s[k]) && s[k]>=0 && s[k]<=10000)it.summary[k]=s[k];
      if(!(it.summary.unsure<=it.summary.assessed))delete it.summary.unsure;
      if(!(it.summary.niche<=it.summary.judged)){delete it.summary.niche;delete it.summary.judged;}
      if(s.followUncertain===true)it.summary.followUncertain=true;
      /* 28 Dec 2026 (Luke: "make sure likes work"): the phone saw each of these likes land; older sessions only tried */
      if(s.likesChecked===true)it.summary.likesChecked=true;
    }
  }
  it.shots = Array.isArray(a.shots) ? a.shots.map((x) => String(x)).filter((x) => SHOT_RE.test(x)).slice(0, 30) : [];
  /* Pamba round 2: what each new kind carries */
  if (a.kind === "profile") {
    if (ITEM_RE.test(String(a.command || ""))) it.command = String(a.command);
    const f = a.fields && typeof a.fields === "object" ? a.fields : {};
    it.fields = {};
    for (const k of PROFILE_FIELDS) {
      const v = f[k];
      if (!v || typeof v !== "object" || !["applied", "failed"].includes(v.status)) continue;
      const o = { status: v.status };
      if (v.before != null) o.before = str(v.before, 300);
      if (v.after != null) o.after = str(v.after, 300);
      if (v.why != null && str(v.why, 200)) o.why = str(v.why, 200);
      it.fields[k] = o;
    }
  }
  if (a.kind === "follow") { const h = handleOf(a.handle); if (HANDLE_RE.test(h)) it.handle = h; }
  if (["story", "archive", "delete", "post"].includes(a.kind) && ITEM_RE.test(String(a.item || ""))) it.item = String(a.item);
  if ((a.kind === "health" || a.kind === "stats") && a.followers != null && Number.isFinite(Number(a.followers))) it.followers = num(a.followers, 0, 1e10, 0);
  if(it.followers!=null && Number.isSafeInteger(a.followersAt) && a.followersAt>0 && a.followersAt<=now)
    it.followersAt=a.followersAt;
  return it;
}
function cleanStats(s, now) {
  if (!s || typeof s !== "object") return null;
  const n = (k) => (s[k] == null ? null : num(s[k], 0, 1e12, null));
  const pct = (k) => (s[k] == null ? null : Math.min(100, Math.max(0, Math.round(Number(s[k]) * 10) / 10)));
  const out = { views: n("views"), likes: n("likes"), comments: n("comments"), shares: n("shares"), saves: n("saves"), retention5s: pct("retention5s"), retentionEnd: pct("retentionEnd"), readAt: ms(s.readAt, now) || now };
  for (const k of ["avgWatchSec","viewers","reposts","follows"])
    if(Number.isFinite(s[k]) && s[k]>=0 && s[k]<=1e12)out[k]=s[k];
  return out.readAt<=now && Object.entries(out).some(([k,v])=>k!=="readAt"&&Number.isFinite(v)) ? out : null;
}

// The schedule and the upload report travel together. A schedule is useful
// for progress, but cannot supply proof of a new upload or a profile match.
function samePostReport(it,u,now) {
  if ((u.account != null && u.account !== it.account) || (u.edit != null && u.edit !== it.edit) ||
      (u.kind != null && u.kind !== (it.kind || "post"))) return false;
  const postedAt=ms(u.postedAt,now);
  if (u.postedAt != null && (!Number.isSafeInteger(u.postedAt) || !postedAt || postedAt>now ||
      (it.postedAt && postedAt!==it.postedAt) || (it.createdAt && postedAt<it.createdAt))) return false;
  if (it.verified==="verified" && u.verified && u.verified!=="verified") return false;
  if (u.verified==="verified" && !postedAt && !it.postedAt) return false;
  if (u.basis==="caption" && u.verified==="verified" &&
      (!postedAt || !u.account || !u.edit || it.basis==="ambiguous")) return false;
  return true;
}
export const HAND_NOTE = "Marked posted in HQ";
/* a late Cancel that lost to the phone: the post is back, with what the farm says */
function uncancel(it, status, now) {
  it.status = status; it.updatedAt = now;
  it.note = "Cancelled too late: the phone had already started it.";
  delete it.cancelLate; delete it.cancelledBy;
}
function conflictingReports(items,postSched,postUps,now) {
  const conflicts=new Set(), byId=new Map(), reports=new Map(), states=new Set();
  for(const it of items) {
    if(byId.has(it.id))conflicts.add(it.id);
    byId.set(it.id,it);
  }
  for(const u of postUps) {
    const it=byId.get(u.item);
    if(!it) continue;
    if(reports.has(it.id) || !samePostReport(it,u,now))conflicts.add(it.id);
    reports.set(it.id,u);
  }
  for(const s of postSched) {
    const it=byId.get(s.id);
    if(!it) continue;
    if(states.has(it.id) || s.account!==it.account)conflicts.add(it.id);
    states.add(it.id);
    const u=reports.get(it.id);
    if(!["posted","verified","not_visible"].includes(s.status)) continue;
    const when=u?.postedAt || it.postedAt;
    const result=u?.verified || it.verified;
    if(!when || (s.status==="verified" && result!=="verified") ||
        (s.status==="not_visible" && result!=="not_visible") ||
        (s.status==="posted" && result==="not_visible")) conflicts.add(it.id);
  }
  return conflicts;
}

/* POST farm/sync (worker key) -> { ok, now, pollMs, settings, commands, posts } */
export async function sync(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const phones = (Array.isArray(b.phones) ? b.phones : []).slice(0, 12).map((p) => cleanPhone(p, now)).filter(Boolean);
  const accs = (Array.isArray(b.accounts) ? b.accounts : []).slice(0, 60).map((a) => cleanAccState(a, now)).filter(Boolean);
  const sched = (Array.isArray(b.schedule) ? b.schedule : []).slice(0, 3000).map((s) => cleanSched(s, now)).filter(Boolean);
  const acts = (Array.isArray(b.activity) ? b.activity : []).slice(0, 300).map((a) => cleanAct(a, now)).filter(Boolean);
  const postUps = (Array.isArray(b.posts) ? b.posts : []).slice(0, 200).filter((p) => p && typeof p === "object" && ITEM_RE.test(String(p.item || "")));
  const acks = (Array.isArray(b.acks) ? b.acks : []).map(String).filter((x) => ITEM_RE.test(x)).slice(0, 200);
  const log = (Array.isArray(b.log) ? b.log : []).slice(0, 50).map((l) => (l && typeof l === "object" ? { at: ms(l.at, now) || now, level: ["ok", "yellow", "red"].includes(l.level) ? l.level : "ok", text: str(l.text, 300) } : null)).filter((l) => l && l.text);

  /* 1. the last word: phones, account statuses, the schedule (full replace per account it names). Pamba round 2: when HQ
     first heard of each account (its days on the farm, for the profile link rule) and its followers (kept when a sync
     doesn't say; a health or stats activity row's followers count too) */
  const readFollowers = acts.filter((a) => a.followers != null).sort((x, y) => x.at - y.at);
  await mutate(store, STATE, null, (cur) => {
    const st = cur && typeof cur === "object" ? cur : { accounts: {}, schedule: {}, log: [] };
    st.at = now; st.phones = phones;
    st.accounts = st.accounts && typeof st.accounts === "object" ? st.accounts : {};
    for (const a of accs) {
      const prev = st.accounts[a.id] || {};
      const next = { ...a, at: now, firstSeen: prev.firstSeen || now };
      /* the account's totals: a sync that doesn't send them keeps the last ones (an older read never replaces a newer) */
      const freshTotals = a.totals && !(prev.totals && prev.totals.at > a.totals.at);
      if (!freshTotals) { if (prev.totals) next.totals = prev.totals; else delete next.totals; }
      // Only a measurement has a time. A heartbeat can repeat the same value indefinitely.
      const readings=[];
      if(prev.followersMeasured)readings.push([prev.followersAt,prev.followers]);
      if(a.followers!=null && a.followersAt)readings.push([a.followersAt,a.followers]);
      if(freshTotals && a.totals.followers!=null && a.totals.at<=now)readings.push([a.totals.at,a.totals.followers]);
      const latest=readings.sort((x,y)=>y[0]-x[0])[0];
      if(latest){[next.followersAt,next.followers]=latest;next.followersMeasured=true;}
      else {
        next.followersAt=0;
        if(a.followers==null && prev.followers!=null)next.followers=prev.followers;
        // A legacy undated value provides a lower bound for accepting delayed activity only.
        if(next.followers!=null)next.followersSeen=next.followers===prev.followers ? prev.followersSeen || now : now;
      }
      st.accounts[a.id] = next;
    }
    for (const r of readFollowers) {
      const x = st.accounts[r.account];
      const stamp=r.followersAt || r.at;
      if (x && stamp<=now && !((x.followersAt || x.followersSeen || 0) >= stamp)) { x.followers = r.followers; x.followersAt = stamp; x.followersMeasured=true; }
    }
    st.schedule = st.schedule && typeof st.schedule === "object" ? st.schedule : {};
    const named = new Set(accs.map((a) => a.id).concat(sched.map((s) => s.account)));
    for (const id of named) st.schedule[id] = sched.filter((s) => s.account === id).sort((x, y) => x.at - y.at).slice(0, 300);
    st.log = log.concat(Array.isArray(st.log) ? st.log : []).filter((l) => l.at > now - 7 * 86400000).slice(0, 100);
    return { replace: st };
  });

  /* 1a. 29 Dec 2026: usernames changed on the phone (outside HQ) become the accounts' handles */
  if (accs.some((a) => a.renamed)) await applyRenames(store, accs).catch(() => {});

  /* 1b. 9 Dec 2026: each account's totals, one row per Irish day (farm/totals.json, totals.mjs) */
  const reads = accs.filter((a) => a.totals).map((a) => ({ account: a.id, totals: a.totals, by: "phone" }));
  if (reads.length) await T.record(store, reads, now).catch(() => {});

  /* 2. the activity, per account, once per id (the new ones are kept apart: some of them change HQ's own records) */
  const byAcc = {}, added = [];
  for (const a of acts) (byAcc[a.account] = byAcc[a.account] || []).push(a);
  for (const [id, fresh] of Object.entries(byAcc)) {
    let aged = [];
    await mutate(store, actKey(id), { items: [] }, (doc) => {
      const cur = list(doc), have = new Set(cur.map((x) => x.id));
      const neu = fresh.filter((x, i, arr) => !have.has(x.id) && arr.findIndex((y) => y.id === x.id) === i);
      added.push(...neu);
      const sorted = neu.concat(cur).sort((x, y) => y.at - x.at);
      const all = sorted.filter((x) => x.at > now - KEEP_MS).slice(0, MAX_ACT);
      aged = sorted.filter((x) => !all.includes(x));
      return { replace: { items: all } };
    });
    /* 8 Dec 2026 (Accounts v3; Luke: the history is permanent): what leaves the live file (60 days, 500 rows) is kept
       by month, never dropped. The posts themselves (farm/posts.json) are never trimmed at all. */
    if (aged.length) await keepHistory(store, id, aged).catch(() => {});
  }

  /* 3. HQ's post items: the farm's status, time and link (a person's cancel wins), then posted / verified / stats.
     (26 Dec 2026: the youtubePing for Laura's Desk push is gone: every YouTube channel posts from a phone.) */
  const toMark = [];
  let conflicts = new Set();
  const postSched = sched.filter((s) => s.kind === "post");
  if (postSched.length || postUps.length) {
    /* the posts a person marked posted in HQ (the command is still waiting for this sync's ack) */
    const handMarks = new Set(!postUps.some((u) => u.verified === "reported") ? [] :
      list(await store.get(COMMANDS, { type: "json", consistency: "strong" }).catch(() => null)).filter((c) => c && c.type === "mark_posted").map((c) => c.item));
    await mutate(store, POSTS, { items: [] }, (doc) => {
      // mutate can repeat after a competing writer succeeds. Only the version
      // actually committed may mark a record or signal the Shorts dispatcher.
      toMark.length=0;
      const items = list(doc);
      conflicts=conflictingReports(items,postSched,postUps,now);
      for (const s of postSched) {
        if(conflicts.has(s.id))continue;
        const it = items.find((x) => x.id === s.id);
        if (it && it.status === "cancelled" && it.cancelLate) {
          /* 28 Dec 2026 (HQ audit): a Cancel pressed when the post's time had come can lose to the phone. The farm
             confirming the cancel settles it; a post the phone made all the same is recorded, never hidden. */
          if (s.status === "cancelled") delete it.cancelLate;
          else if (["posted","verified","not_visible"].includes(s.status) && (!s.account || s.account === it.account)) {
            uncancel(it, s.status, now);
            if (s.at !== it.at) it.ranAt = s.at;
            if (s.postUrl) it.postUrl = s.postUrl;
          }
          continue;
        }
        if (!it || it.status === "cancelled") continue;
        if (it.status === "needs_caption") continue; /* not handed out yet: an old report */
        // A delayed schedule snapshot cannot reopen a finished upload. Only retry
        // changes a terminal row back to waiting, after checking the earlier receipt.
        if (s.account && s.account !== it.account) continue;
        // A delayed phone snapshot must not turn a verified match back into an open check.
        if (it.verified === "verified" && s.status !== "verified") continue;
        if ((it.postedAt || it.postUrl) && ["failed","cancelled","skipped"].includes(s.status)) continue;
        if (OPEN.includes(s.status) && (FINAL.includes(it.status) || it.postedAt || it.postUrl ||
            ["verified","reported","unknown","not_visible"].includes(it.verified))) continue;
        if (s.status === "scheduled" && it.nowBinding && ["in_progress","being_fixed"].includes(it.status)) continue;
        /* 17 Dec 2026: after Retry the farm's next report can still carry the old attempt's failure (it has not read the
           retry yet). That put the post back to Failed, and the rule above then refused the farm's "scheduled" and
           "in progress", so HQ said Failed while the phone was posting. A failure from before the retry is ignored. */
        if (it.retriedAt && WAITING.includes(it.status) && ["failed","not_visible","skipped"].includes(s.status) && s.at < it.retriedAt) continue;
        if (it.status !== s.status) { it.status = s.status; it.updatedAt = now; }
        /* HQ picked the time; the farm may only be later (a busy phone): that real time is kept beside it */
        if (s.status !== "scheduled" && s.at !== it.at) it.ranAt = s.at;
        if (s.note) it.note = s.note;
        if (s.postUrl) it.postUrl = s.postUrl;
      }
      for (const u of postUps) {
        if(conflicts.has(u.item))continue;
        const it = items.find((x) => x.id === u.item);
        const postedAt = ms(u.postedAt, now);
        if (it && it.status === "cancelled" && it.cancelLate && postedAt && postedAt > (it.retriedAt || 0)) uncancel(it, "posted", now);
        if (!it || it.status === "cancelled" || it.status === "needs_caption") continue;
        if (postedAt) it.postedAt = postedAt;
        const url = str(u.url, 300); if (/^https:\/\/(www\.)?(tiktok|instagram|youtube)\.com\//.test(url)) it.postUrl = url;
        if (["link","caption","ambiguous","unavailable"].includes(u.basis)) it.basis = u.basis;
        if (["pending", "verified", "not_visible", "unknown", "reported"].includes(u.verified)) {
          it.verified = u.verified;
          if (u.verified === "verified") it.status = "verified";
          if (u.verified === "not_visible") it.status = "not_visible";
        }
        if (postedAt && !FINAL.includes(it.status)) it.status = "posted";
        /* 28 Dec 2026 (HQ audit): Mark posted comes back as this row alone when the post is older than the farm's
           2-day schedule report. "reported" with a time means posted, whatever HQ's status was. */
        if (u.verified === "reported" && postedAt && ["failed", "not_visible"].includes(it.status)) {
          it.status = "posted";
          if (handMarks.has(it.id)) it.note = HAND_NOTE;
        }
        const stats = cleanStats(u.stats, now);
        if (stats && stats.readAt >= (it.postedAt || 0) && (!it.stats || stats.readAt >= it.stats.readAt)) {
          it.stats = stats;
          const age = (stats.readAt - it.postedAt) / 3600000;
          const key = age >= 168 && age < 192 ? "7d" : age >= 72 && age < 96 ? "72h" : age >= 24 && age < 48 ? "24h" : null;
          if (key && !it.measures?.[key]) it.measures = { ...it.measures, [key]: stats };
        }
        it.updatedAt = now;
        if ((it.status === "posted" || it.status === "verified") && !it.marked) { it.marked = true; toMark.push(it); }
      }
      /* a post left failed / not visible although the phone reported it posted (before the rule above existed) */
      for (const it of items) if (["failed", "not_visible"].includes(it.status) && it.verified === "reported" && it.postedAt) {
        it.status = "posted"; it.updatedAt = now;
        if (!it.marked) { it.marked = true; toMark.push(it); }
      }
      return { replace: { items } };
    });
  }
  /* Pamba round 2: stories follow the same statuses (a person's cancel wins) */
  const storySched = sched.filter((s) => s.kind === "story");
  if (storySched.length) {
    await mutate(store, STORIES, { items: [] }, (doc) => {
      const items = list(doc);
      for (const s of storySched) {
        const it = items.find((x) => x.id === s.id);
        if (!it || it.status === "cancelled") continue;
        if (it.status !== s.status) { it.status = s.status; it.updatedAt = now; }
        if (s.status !== "scheduled" && s.at !== it.at) it.ranAt = s.at;
        if (s.note) it.note = s.note;
        if (s.postUrl) it.postUrl = s.postUrl;
      }
      return { replace: { items } };
    });
  }
  /* an autoposted edit is held in Ready to post until it is posted on every app its take waits for: say so for this one */
  for (const it of toMark) await P.markPosted(store, { name: it.edit, platform: it.platform, ...(it.postUrl ? { url: it.postUrl } : {}) }, now, BY).catch(() => {});

  /* 3b. Pamba round 2: what the new activity means for HQ's records (profile results, follows, archive / delete, stories) */
  if (added.length) await applyActivity(store, added, now);

  /* 4. the acks: those commands are done */
  if (acks.length) await mutate(store, COMMANDS, { items: [] }, (doc) => ({ replace: { items: list(doc).filter((c) => !acks.includes(c.id)) } }));

  /* the answer: settings, commands still waiting, post items not finished (with their file) */
  /* 9 Dec 2026 (Luke: "i changed the posting frequency ... and posting frequency is the same"): an account whose pace
     changed since its posts were planned (a change made before re-planning existed, or anywhere else) is re-planned */
  await replanStale(store, now).catch(() => null);
  /* 28 Dec 2026 (HQ audit): a failed read here answered the farm with the 2 seed accounts (unpaused) and no posts, and
     farm-link kept that as HQ's settings. Now the read is strict: the sync fails, and farm-link keeps what it has and
     sends the same batch again (nothing above is applied twice). */
  const all = await readAll(store, true);
  await keepDailyTotal(store, all, now).catch(() => {});
  const posts = [], allowedMoves = new Set(), reviewed = new Set(), holds = new Map();
  // Reviewed moves can be discarded once the owner cancels or the phone starts.
  // Never discard another writer's in-flight command on the strength of an old read.
  const obsolete = new Set(all.commands.filter(c => c.reviewed && !all.posts.some(p =>
    p.id === c.item && p.nowCommand === c.id && ["scheduled","needs_caption"].includes(p.status))).map(c => c.id));
  if (obsolete.size) await mutate(store, COMMANDS, {items:[]}, async doc => {
    const current = list(await store.get(POSTS, {type:"json",consistency:"strong"}));
    const items = list(doc).filter(c => !c.reviewed || !obsolete.has(c.id) ||
      current.some(p => p.id === c.item && p.nowCommand === c.id && ["scheduled","needs_caption"].includes(p.status)));
    return items.length === list(doc).length ? {skip:true} : {replace:{...doc,items}};
  }).catch(() => null);
  for (const p of all.posts) {
    if (!isReviewed(p)) continue;
    reviewed.add(p.id);
    if (p.status === "scheduled" && !p.nowPending) holds.set(p.id, true);
  }
  /* an account that can't post right now (signed out, banned, restricted, on another account, track only) gets nothing */
  const held = new Set(all.settings.accounts.filter((a) => a.trackOnly || BAD_STATES.includes((accStatus(all.state, a.id) || {}).status)).map((a) => a.id));
  /* 26 Dec 2026: a YouTube post whose channel isn't on a phone (any more) holds: it stays booked in HQ, never handed out */
  const pagesNow = await B.readPages(store).catch(() => null);
  if (pagesNow) for (const a of all.settings.accounts) if (a.platform === "youtube" && !pagesNow.some((p) => p.id === a.page && !p.retired && runsHere(a, p))) held.add(a.id);
  for (const it of all.posts.filter((x) => HANDED.includes(x.status) && x.caption && x.at && !held.has(x.account))) {
    if (it.nowPending || conflicts.has(it.id)) continue;
    const rec = await store.get("post/" + it.edit + ".json", { type: "json", consistency: "strong" }).catch(() => null);
    if (!rec) continue;
    if (reviewed.has(it.id)) {
      // Check the fresh booking and commands after the file read. Only send a
      // matching move alongside its media. A running phone only needs tracking.
      if (it.status !== "scheduled" || rec.name !== it.edit || rec.state !== "taken" ||
          !rec.taken || it.postedAt || it.postUrl || it.ranAt || it.verified || !it.nowBinding ||
          it.nowContent !== nowContent(it) || all.posts.filter(p => p.id === it.id).length !== 1) continue;
      try {
        const latest = await readAll(store, true);
        if (!latest.state.at || latest.posts.filter(p => p.id === it.id).length !== 1 ||
            JSON.stringify(latest.posts.find(p => p.id === it.id)) !== JSON.stringify(it) ||
            it.nowBinding !== nowBinding(it, latest, rec) ||
            latest.commands.filter(c => c.item === it.id).length > 1 ||
            latest.commands.filter(c => c.id === it.nowCommand).length > 1) continue;
        await guardNow(store, latest, [it], undefined, true, rec, now, true);
        if (it.nowCommand && latest.commands.some(c => c.id === it.nowCommand && c.reviewed &&
            c.type === "move" && c.at === it.at && c.item === it.id)) allowedMoves.add(it.nowCommand);
        holds.set(it.id, false);
      } catch {
        continue; // An inconclusive read must not stop unrelated work.
      }
    }
    const p = { item: it.id, account: it.account, edit: it.edit, at: it.at, caption: H.farmCaption(it, stripStock),
      file: phoneFile(it, rec) };
    if (it.coverSec != null) p.coverSec = it.coverSec;
    // The phone publishes media and captions only. Legacy comments stay in history.
    posts.push(p);
  }
  const stories = list(await store.get(STORIES, { type: "json" }).catch(() => null));
  for (const it of stories.filter((x) => HANDED.includes(x.status) && x.at && !held.has(x.account))) {
    posts.push({ item: it.id, kind: "story", account: it.account, edit: it.name, at: it.at, caption: it.caption || "",
      file: { name: it.name, size: it.size, sha256: it.sha256, parts: it.chunks, type: it.type } });
  }
  // Only write changes to a visible hold. Never change a newer decision.
  const differs = p => holds.has(p.id) && holds.get(p.id) !== !!p.nowHeld;
  if (all.posts.some(differs)) await mutate(store, POSTS, {items:[]}, doc => {
    let changed = false;
    for (const p of list(doc)) if (differs(p) && p.status === "scheduled" && p.nowBinding &&
        JSON.stringify(p) === JSON.stringify(all.posts.find(x => x.id === p.id))) {
      if (holds.get(p.id)) p.nowHeld = true; else delete p.nowHeld;
      changed = true;
    }
    return changed ? {replace:doc} : {skip:true};
  }).catch(() => null);
  const commands = all.commands.filter(c => c.reviewed ? allowedMoves.has(c.id) &&
    all.posts.some(p => p.id === c.item && p.at === c.at && p.nowCommand === c.id) :
    !(c.type === "move" && reviewed.has(c.item)))
    .map(c => c.reviewed ? { id:c.id, created:c.created, type:"move", item:c.item, at:c.at } : c);
  return { ok: true, now, pollMs: 60000, settings: settingsOut(all.settings, all.state), commands, posts };
}
/* what the phone is told: comments are never on while quiet engagement is off */
const engageOut = (e) => { const x = cleanEngage(e); return { on: x.on, comments: x.on && x.comments }; };
function settingsOut(s, state) {
  return { timezone: s.timezone, windows: s.windows, accounts: s.accounts.filter((a) => a.enabled && !blocked(a.id)).map((a) => {
    const bad = BAD_STATES.includes(((state && accStatus(state, a.id)) || {}).status) ? accStatus(state, a.id).status : "";
    return { id: a.id, page: a.page, platform: a.platform, handle: a.handle, phone: a.phone || undefined, enabled: a.enabled, paused: !!a.paused || !!bad,
      ...(bad ? { pausedWhy: bad } : {}), warming: a.warming, posting: a.posting, follow: cleanFollow(a.follow), engage: engageOut(a.engage), trackOnly: !!a.trackOnly, switches: a.switches };
  }) };
}
/* POST farm/shot (worker key) {id, account, at, jpeg: base64} -> {ok} */
export async function putShot(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id || ""), account = String(b.account || "");
  if (!SHOT_RE.test(id)) fail("Which screenshot?");
  if (!ID_RE.test(account) || blocked(account)) fail("Which account?");
  let bytes;
  try { bytes = Buffer.from(String(b.jpeg || ""), "base64"); } catch { fail("That isn't a picture."); }
  if (!bytes || bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail("A JPEG, please.");
  if (bytes.length > SHOT_MAX) fail("Too big: at most 250 KB.", 413);
  await store.set(shotBin(id), bytes);
  const gone = [];
  await mutate(store, SHOTS, { items: [] }, (doc) => {
    const cur = list(doc).filter((x) => x.id !== id);
    cur.unshift({ id, account, at: ms(b.at, now) || now });
    const keep = cur.filter((x) => x.at > now - KEEP_MS).slice(0, 20000);
    for (const x of cur) if (keep.indexOf(x) < 0) gone.push(x.id);
    return { replace: { items: keep } };
  });
  for (const g of gone.slice(0, 100)) await store.delete(shotBin(g)).catch(() => {});
  return { ok: true };
}
export async function shot(store, id) {
  if (!SHOT_RE.test(String(id || ""))) return null;
  const ab = await store.get(shotBin(id), { type: "arrayBuffer" }).catch(() => null);
  return ab ? new Uint8Array(ab) : null;
}

/* a phone's YouTube post gets the attached 9:16 version when the original isn't 9:16; every other post the original */
const phoneFile = (it, rec) => { const f = it.platform === "youtube" && P.hasShort(rec) ? rec.youtubeFile : null;
  return f ? { name: "ytshort-" + rec.name, size: f.size, sha256: f.sha256, parts: f.chunks } : { name: rec.name, size: rec.size, sha256: rec.sha256, parts: rec.chunks }; };
/* GET farm/file/<edit>/part/<i> (worker key): a post item's video, only while an unfinished item names that edit */
export async function filePart(store, edit, i) {
  /* 23 Dec 2026: that 9:16 version for the phone, only while its YouTube post waits */
  const yk = /^ytshort-(up[a-z0-9]+)$/.exec(edit);
  if (yk) {
    const [rec, doc] = await Promise.all(["post/" + yk[1] + ".json", POSTS].map((k) => store.get(k, { type: "json" }).catch(() => null)));
    const n = Number(i);
    if (!P.hasShort(rec) || !["taken", "confirming"].includes(rec.state) || !Number.isInteger(n) || n < 0 || n >= rec.youtubeFile.chunks ||
        !list(doc).some((x) => x.edit === yk[1] && x.platform === "youtube" && HANDED.includes(x.status))) return null;
    const bytes = await store.get(P.shortKey(yk[1], rec.youtubeFile, n), { type: "arrayBuffer" }).catch(() => null);
    return bytes ? new Uint8Array(bytes) : null;
  }
  /* Pamba round 2: a story's own file (name story-<file id>), only while its story waits */
  const sm = /^story-(f[a-z0-9]{8,20})$/.exec(String(edit || ""));
  if (sm) {
    const stories = list(await store.get(STORIES, { type: "json" }).catch(() => null));
    const it = stories.find((x) => x.file === sm[1] && HANDED.includes(x.status));
    const n = Number(i);
    if (!it || !Number.isInteger(n) || n < 0 || n >= it.chunks) return null;
    const ab = await store.get(storyPart(sm[1], n), { type: "arrayBuffer" }).catch(() => null);
    return ab ? new Uint8Array(ab) : null;
  }
  /* 8 Dec 2026 (Accounts v3; Luke: the video stays in HQ until Laura confirms): served for as long as the edit is in
     Going out (P.part: taken or said saved) and a farm post names it, so a Retry days later still finds its file. It
     was: only while an item was scheduled or running. */
  const items = list(await store.get(POSTS, { type: "json" }).catch(() => null));
  if (!items.some((it) => it.edit === edit && it.status !== "cancelled" && it.status !== "needs_caption")) return null;
  return P.part(store, edit, i);
}

/* ---------- Luke's side ---------- */
/* what the phone types, and a sentence when some of Luke's hashtags don't fit (29 Dec 2026) */
function sentOf(p) {
  const parts = H.farmParts(p, stripStock), tagsLeft = H.leftOffWords(parts, p.platform || String(p.account || "").split(":")[0]);
  return { sent: parts.text, ...(tagsLeft ? { tagsLeft } : {}) };
}
/* Luke is typing the description or the hashtags: over the app's caption limit together is his to fix now */
function fitsOrFail(it) {
  const parts = H.farmParts(it, stripStock);
  if (parts.why === "length") fail("The description and hashtags are over " + (H.CAPTION_LIMIT[it.platform] || 2200) + " characters together. Shorten the description or use fewer hashtags.");
  return parts;
}
function schedRows(all, now) {
  const tz = all.settings.timezone;
  const rows = [];
  const hq = new Set(all.posts.map((p) => p.id).concat((all.stories || []).map((x) => x.id)));
  const marks = new Set((all.commands || []).filter((c) => c && c.type === "mark_posted").map((c) => c.item));
  for (const [acc, items] of Object.entries(all.state.schedule || {})) for (const s of items || []) if (!((s.kind === "post" || s.kind === "story") && hq.has(s.id))) rows.push({ ...s, account: acc });
  for (const p of all.posts) rows.push({ id: p.id, account: p.account, platform: p.platform || String(p.account).split(":")[0], kind: "post", at: p.at || 0, day: p.day || (p.at ? dayOf(p.at, tz) : ""), status: p.status, edit: p.edit, caption: p.caption || "",
    hashtags: p.hashtags || "", ...sentOf(p),
    captionBy: p.captionBy || "", captionError: p.captionError || "", frozen: !captionEditable(p, now), ranAt: p.ranAt || 0,
    postUrl: p.postUrl || "", note: OPEN.includes(p.status) && (p.nowPending || p.nowHeld) ?
      (p.status === "in_progress" ? "The phone has started. Check the original run before taking action." : p.nowPending ? "Post now was interrupted. Check the phone, then cancel this booking if it has not started." :
        "Delivery held. Check the account, video and phone time before taking action.") : p.note || "", stats: p.stats || null, verified: p.verified || "", ...(p.basis ? {basis:p.basis} : {}), ...(p.measures ? {measures:p.measures} : {}), hq: true,
    /* Pamba round 2: the post's options, when it went out, an archive / delete from the phone */
    postedAt: p.postedAt || 0, coverSec: p.coverSec == null ? null : p.coverSec, firstComment: p.firstComment || "", dayOnly: !!p.dayOnly, postNow: p.postNow || null,
    ...(WAITING.includes(p.status) ? { reviewVersion: reviewVersion(p) } : {}),
    removal: p.removal || null, removed: p.removed || "",
    /* 28 Dec 2026: Mark posted pressed, waiting for the farm */
    ...(marks.has(p.id) ? { marking: true } : {}) });
  for (const x of all.stories || []) rows.push({ id: x.id, account: x.account, platform: String(x.account).split(":")[0], kind: "story", at: x.at || 0, day: x.at ? dayOf(x.at, tz) : "", status: x.status,
    fileType: x.type, seconds: x.seconds || 0, ranAt: x.ranAt || 0, note: x.note || "", postUrl: x.postUrl || "", frozen: !!(x.at && x.at - now < FREEZE_MS), hq: true });
  for (const r of rows) if (!r.day) r.day = r.at ? dayOf(r.at, tz) : "";
  /* 28 Dec 2026 (Luke: "any cancelled video should be removed from the farm it shouldnt show as cancelled it just causes
     clutter if i cancel it's gone"): nothing cancelled is listed anywhere in HQ (Calendar, account pages, Home). The
     stored record stays so the farm and the checks still know it was cancelled. */
  rows.splice(0, rows.length, ...rows.filter((r) => r.status !== "cancelled"));
  return rows.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at || 0) - (b.at || 0)));
}
const health = (acts) => acts.find((a) => a.kind === "health") || null;
const totals = (posts) => posts.reduce((t, p) => {
  if (!p.stats) return t;
  for (const k of ["views", "likes", "comments", "shares", "saves"]) t[k] += Number(p.stats[k]) || 0;
  t.posts++; return t;
}, { posts: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0 });
/* 11 Dec 2026: a niche's name with its accounts' current handles */
async function pageNames(store) { const [pages, nm] = await Promise.all([B.readPages(store), B.readHandleNames(store)]); const o = {}; for (const p of pages) o[p.id] = B.shownName(p, nm); return o; }

/* Pamba round 2: days on the farm = since HQ first heard of it from the farm, or the phone's own warm-up + posting
   days when that says more; 0 = not known yet */
export function daysOnFarm(st, now) {
  if (!st) return 0;
  const seen = st.firstSeen ? Math.floor((now - st.firstSeen) / 86400000) : 0;
  return Math.max(seen, (Number(st.warmDay) || 0) + (Number(st.postDay) || 0));
}
const NEEDS = {
  restricted: (a) => "Restricted on " + (B.PLATFORM_LABEL[a.platform] || a.platform) + ": posting is paused until it clears." + (a.switches && a.switches.autoAppeal ? " The phone appeals it by itself." : " Appeal it in the app, or turn on Auto-appeal."),
  banned: (a) => "Banned on " + (B.PLATFORM_LABEL[a.platform] || a.platform) + ": posting is paused. Check the app on the phone; appeal or replace the account.",
  signed_out: () => "Signed out on the phone: sign it in again. Posting is paused until then.",
  wrong_account: (a) => "The phone is signed in to a different account: switch it back to @" + a.handle + ". Posting is paused until then.",
};
function accountRow(a, all, names, acts) {
  const st = accStatus(all.state, a.id);
  const posts = all.posts.filter((p) => p.account === a.id);
  const h = health(acts || []);
  const farmSt = st ? st.status : "needs_setup";
  const bad = BAD_STATES.includes(farmSt) ? farmSt : "";
  /* a problem the phone saw wins over a person's pause or track only: it is what needs doing */
  const status = bad || (a.paused ? "paused" : a.trackOnly ? "track_only" : farmSt);
  const now = all.now || Date.now();
  return { ...a, label: "@" + a.handle + " (" + (B.PLATFORM_LABEL[a.platform] || a.platform) + ")", pageName: a.page ? names[a.page] || "" : "", status, warmDay: st ? st.warmDay : 0, warmDaysNeeded: a.warming.daysNeeded,
    postDay: st ? st.postDay : 0, nextSession: st ? st.nextSession : null, ...(st?.nextKind ? { nextKind: st.nextKind } : {}), heard: st ? st.at : 0, autoPaused: !!bad,
    followers: st && st.followers != null ? st.followers : null, followersAt: st && st.followersAt ? st.followersAt : 0, daysOnFarm: daysOnFarm(st, now),
    scheduled: posts.filter((p) => OPEN.includes(p.status)).length, posted: posts.filter((p) => p.status === "posted" || p.status === "verified").length,
    lastPost: posts.reduce((m, p) => Math.max(m, p.postedAt || 0), 0),
    totals: totals(posts), health: h ? { at: h.at, status: h.status, text: h.text } : null,
    followStop: followStopView(st, all.commands, a.id),
    needs: bad ? NEEDS[bad](a) : "" };
}
/* 28 Dec 2026 (Luke: a Resume follows button): the follow stop farm-link last reported, and whether a Resume follows is
   waiting for the farm (it shows as pending until farm-link acks it and reports the stop gone) */
function followStopView(st, commands, id) {
  const fs = st && st.followStopped;
  if (!fs || !fs.reason) return null;
  const wait = (commands || []).filter((c) => c && c.type === "follow_resume" && c.account === id).sort((x, y) => (y.created || 0) - (x.created || 0))[0];
  return { reason: fs.reason, at: fs.at || null, pending: !!wait, ...(wait ? { pendingSince: wait.created || 0 } : {}) };
}
/* GET farm/overview -> phones, accounts, schedule, counts, online */
export const histKey = (id, month) => "farm/acthist/" + id.replace(":", "_") + "/" + month + ".json";
async function keepHistory(store, id, rows) {
  const by = {};
  for (const x of rows) (by[new Date(x.at).toISOString().slice(0, 7)] = by[new Date(x.at).toISOString().slice(0, 7)] || []).push(x);
  for (const [month, part] of Object.entries(by)) {
    await mutate(store, histKey(id, month), { items: [] }, (doc) => {
      const cur = list(doc), have = new Set(cur.map((x) => x.id));
      return { replace: { items: cur.concat(part.filter((x) => !have.has(x.id))).sort((x, y) => y.at - x.at) } };
    });
  }
}
export const ACT_ALL = 40, ACT_ALL_MAX = 200;
export async function overview(store, now) {
  const all = await readAll(store);
  all.now = now;
  const names = await pageNames(store);
  const acts = await Promise.all(all.settings.accounts.map((a) => store.get(actKey(a.id), { type: "json" }).catch(() => null).then((d) => list(d).slice(0, ACT_ALL))));
  /* 8 Dec 2026 (Accounts v3, the Activity view across every account, like Pamba's): the newest rows of each account */
  const activity = acts.flat().sort((x, y) => y.at - x.at).slice(0, ACT_ALL_MAX).map((x) => ({ ...x, shots: (x.shots || []).map((s) => ({ id: s, url: "/api/edits/farm/shot/" + s })) }));
  const lastTags = await H.readLast(store);
  const accounts = all.settings.accounts.map((a, i) => {
    const row = accountRow(a, all, names, acts[i]);
    /* 29 Dec 2026: New post starts each account's hashtags box with the set it last used */
    row.lastHashtags = lastTags[a.id] || "";
    if (a.platform === "tiktok" && a.page && a.enabled !== false && !a.paused && !a.trackOnly && row.status === "posting" && a.posting?.on) {
      // Preview only. Use a deterministic picker so refreshes do not move the message.
      const slot = nextSlot(a,accStatus(all.state,a.id),all.posts,all.settings,now,null,()=>0.5);
      if (slot) row.openDay = slot.day;
    }
    return row;
  });
  const schedule = schedRows(all, now);
  const by = (s) => schedule.filter((r) => s.includes(r.status)).length;
  const daily = await dailySummary(store, now, all).catch(() => null);
  /* 9 Dec 2026: every account's totals (TikTok and Instagram from the phone, YouTube from Laura) and their sum */
  const totals = T.view(await T.read(store), now);
  return { now, timezone: all.settings.timezone, windows: all.settings.windows, perPhone: YOUTUBE_PER_PHONE /* 2 Jan 2027: the phone card's cap (hq-edits.js phCap) */, online: !!all.state.at && now - all.state.at < ONLINE_MS, lastSync: all.state.at || 0, daily, totals,
    phones: (all.state.phones || []).map((p) => ({ ...p, accounts: all.settings.accounts.filter((a) => a.phone === p.udid).map((a) => a.id),
      next: schedule.find((r) => accounts.some((a) => a.phone === p.udid && a.id === r.account) && (r.status === "scheduled" || r.status === "needs_caption") && (r.at || 0) >= now) || null })),
    accounts, schedule, counts: { scheduled: by(["needs_caption", "scheduled", "being_fixed"]), running: by(["in_progress"]), posted: by(["posted", "verified"]), failed: by(["failed", "not_visible"]), cancelled: by(["cancelled", "skipped"]) },
    needs: accounts.filter((a) => a.needs).map((a) => ({ account: a.id, text: a.label + ": " + a.needs })), log: (all.state.log || []).slice(0, 30), activity };
}
/* GET farm/account?id= -> one account with its schedule, activity (shot urls) and posts */
export async function account(store, id, now) {
  if (!ID_RE.test(String(id || ""))) fail("Which account?", 404);
  const all = await readAll(store);
  all.now = now;
  const a = all.settings.accounts.find((x) => x.id === id);
  if (!a) fail("That account isn't on the farm.", 404);
  const names = await pageNames(store);
  const acts = list(await store.get(actKey(id), { type: "json" }).catch(() => null)).filter((x) => x.at > now - KEEP_MS).slice(0, 200);
  const shotUrl = (s) => "/api/edits/farm/shot/" + s;
  const row = accountRow(a, all, names, acts);
  const [prof, follows] = await Promise.all([store.get(PROFILES, { type: "json" }).catch(() => null), store.get(FOLLOWS, { type: "json" }).catch(() => null)]);
  const pe = profEntry(prof, id);
  /* Pamba round 2: HQ's own profile requests sit in the activity beside the phone's results (newest first) */
  const reqActs = pe.requests.map((r) => ({ id: "req-" + r.id, account: id, at: r.at, kind: "profile", source: "hq", status: "requested", text: "Profile change asked for" + (r.by ? " by " + r.by : "") + ".",
    fields: r.fields, switches: r.switches || null, shots: [] }));
  const activity = acts.map((x) => ({ ...x, shots: (x.shots || []).map((s) => ({ id: s, url: shotUrl(s) })) })).concat(reqActs).sort((x, y) => y.at - x.at);
  return { now, timezone: all.settings.timezone, account: row, schedule: schedRows(all, now).filter((r) => r.account === id),
    activity, profile: profileView(row, pe, now, all.settings.timezone), follow: followView(row, followEntry(follows, id), all.settings.timezone, now),
    posts: all.posts.filter((p) => p.account === id).sort((x, y) => (y.postedAt || y.createdAt || 0) - (x.postedAt || x.createdAt || 0)) };
}

/* POST farm/settings {account, warming?, posting?, follow?, engage?, enabled?, trackOnly?, page?, phone?} (an unknown account is added: platform+handle) */
export async function saveSettings(store, body, now, rand = Math.random) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.account || "").toLowerCase().replace("@", "");
  if (!ID_RE.test(id)) fail("Which account? Like tiktok:yourhandle.");
  if (blocked(id)) fail(accLabel(id) + " is never run by the farm.", 403, "blocked");
  const out = await changeSettings(store, (doc, pages) => {
    let a = doc.accounts.find((x) => x.id === id);
    if (!a) { const [pl, h] = id.split(":"); if (!FARM_PLATFORMS.includes(pl)) fail(pl === "youtube" ? "Put the channel on a phone in Accounts first." : "The farm runs TikTok and Instagram only."); a = newAccount(pl, h, null); doc.accounts.push(a); }
    if (b.warming) a.warming = cleanWarming(b.warming, a.warming);
    if (b.posting) a.posting = cleanPosting(b.posting, a.posting);
    /* 19 Dec 2026: follows (on / off, how many a week, from which day) and engagement (quiet, comments) */
    if (b.follow && typeof b.follow === "object") a.follow = cleanFollow(b.follow, a.follow);
    if (b.engage && typeof b.engage === "object") a.engage = cleanEngage(b.engage, a.engage);
    if (typeof b.enabled === "boolean") a.enabled = b.enabled && a.platform === "youtube" && !pages.some((p) => p.id === a.page && !p.retired && runsHere(a, p)) ? fail("Put the channel on a phone in Accounts first.") : b.enabled;
    /* Pamba round 2: track only = the phone reads stats and checks health, nothing else (no warming, no posting) */
    if (typeof b.trackOnly === "boolean") a.trackOnly = b.trackOnly;
    if (b.page !== undefined) { const pg = pages.find((p) => p.id === b.page && !p.retired); if (b.page && !pg) fail("Those accounts aren't in HQ any more."); a.page = pg ? pg.id : null; }
    if (b.phone !== undefined) { const ph = str(b.phone, 60); if (ph && !/^[A-Za-z0-9-]{8,60}$/.test(ph)) fail("That isn't a phone id.");
      if (ph && a.platform === "youtube") oneChannel(doc.accounts, id, ph);
      a.phone = ph; }
    return { ...a };
  });
  /* 8 Dec 2026 (Luke: "when i change posting frequency do they auto sort?"): yes: the account's waiting posts are
     planned again at the new pace, oldest first, TikTok still before Instagram */
  /* 11 Dec 2026 (Luke: "nothing went out on herselfjournal ijstagram today its supposed to be running the same videos as
     tiktok" / "shouod be matched to tiktok"): a pace change, or Already warmed, plans the whole niche again, TikTok
     first, so its Instagram posts follow the TikTok ones to their new days instead of staying on the old ones */
  const replanned = b.posting || b.warming ? await replanNiche(store, id, now, rand) : [];
  if (b.posting) await mutate(store, PACE_PLANNED, {}, (doc) => ({ replace: { ...obj(doc), [id]: paceSig(out) } }));
  return { ok: true, account: out, at: now, ...(b.posting ? { replanned } : {}) };
}
/* a YouTube account posts from a phone only while its page says so; the other apps always do */
/* 29 Dec 2026: the channel is known by its id (the handle the page holds it under); a renamed channel (its handle is the
   new username, the page and the id keep the one it was added with) still runs here and keeps its booked Shorts */
const sameChannel = (a, page) => !!(page && page.youtube) && (a.id === idOf("youtube", page.youtube) || handleOf(page.youtube) === handleOf(a.handle));
const runsHere = (a, page) => a.platform !== "youtube" || (B.youtubeOnPhone(page) && sameChannel(a, page));
/* this edit's YouTube Short is a phone post: its channel is on a phone (26 Dec 2026: one taken before the channel went to
   the phone too; its held Short was booked on the phone then, releaseHeld) */
const phoneShort = (page) => B.youtubeOnPhone(page);
/* 26 Dec 2026 (Luke: two channels on one phone, "switch between the accounts by pressing the cogwheel"): the phone farm
   switches channels inside the YouTube app now, so a phone holds up to two, like its Instagram slots */
/* 2 Jan 2027 (Luke added a third profile on each app of one iPhone 12, YouTube included): three */
export const YOUTUBE_PER_PHONE = 3;
const oneChannel = (accounts, id, phone) => {
  const others = accounts.filter((a) => a.platform === "youtube" && a.id !== id && a.enabled && a.phone === phone);
  if (others.length >= YOUTUBE_PER_PHONE)
    fail("That phone already runs " + others.map((o) => accLabel(o.id, o)).join(", ").replace(/, ([^,]*)$/, " and $1") + ". A phone holds " + YOUTUBE_PER_PHONE + " YouTube channels.", 409, "phone");
};
/* POST accounts/youtube-phone {page, handle, phone} (the HQ owner): that page's YouTube channel runs in the YouTube app on this
   phone: warm-up first, then its Shorts after TikTok, like the page's other accounts. {page, phone: ""} takes it off.
   23 Dec 2026. 26 Dec 2026: the Shorts that held while the channel wasn't on a phone are booked on it now (releaseHeld). */
export async function setYoutube(store, body, now, rand = Math.random) {
  const b = body && typeof body === "object" ? body : {};
  const all = await readAll(store, true);
  const page = (await B.readPagesStrict(store)).find((p) => p.id === String(b.page || "") && !p.retired);
  if (!page) fail("Those accounts aren't in HQ any more.", 404, "unknown");
  const open = (id) => all.posts.some((p) => p.account === id && OPEN.includes(p.status));
  const was = B.youtubeOnPhone(page) ? idOf("youtube", page.youtube) : "";
  if (b.phone === "") {
    if (!was) fail("This channel isn't on a phone.");
    if (open(was)) fail("Cancel this channel's booked Shorts first.", 409, "scheduled");
    await changeSettings(store, (doc) => { const a = doc.accounts.find((x) => x.id === was); if (a) a.enabled = false; });
    return { ok: true, page: B.pageOut(await B.setYoutubePhone(store, now, page.id, "")) };
  }
  const phone = str(b.phone, 60), typed = B.cleanHandle(b.handle, "youtube");
  if (typed.length < 3) fail("Type the channel's @handle.");
  /* 29 Dec 2026: the channel's current @ (a renamed channel) is the same channel: its id, and the handle the page holds
     it under, stay the ones it was added with */
  const yts = all.settings.accounts.filter((a) => a.platform === "youtube");
  /* the channel whose @ is that now first, then the one added under it (one channel's current @ may be another's old one) */
  const known = yts.find((a) => handleOf(a.handle) === handleOf(typed)) || yts.find((a) => a.id === idOf("youtube", typed));
  const id = known ? known.id : idOf("youtube", typed), handle = known ? id.slice("youtube:".length) : typed;
  if (blocked(id)) fail(accLabel(id) + " is never run on a phone.", 403, "blocked");
  if (!(all.state.phones || []).some((p) => p.udid === phone)) fail("Pick one of the farm's phones.");
  oneChannel(all.settings.accounts.filter((a) => a.id !== was), id, phone);
  if (was && was !== id && open(was)) fail("Cancel this channel's booked Shorts first.", 409, "scheduled");
  const saved = await B.setYoutubePhone(store, now, page.id, handle);
  const account = await changeSettings(store, (doc) => {
    if (was && was !== id) { const old = doc.accounts.find((x) => x.id === was); if (old) old.enabled = false; }
    let a = doc.accounts.find((x) => x.id === id);
    if (!a) {
      a = newAccount("youtube", typed, page.id);
      /* the same searches and pace as the page's TikTok, so the three post the same videos at the same rate */
      const tt = doc.accounts.find((x) => x.page === page.id && x.platform === "tiktok" && x.enabled);
      if (tt) { a.warming = cleanWarming({ searchOn: tt.warming.searchOn, searchTerms: tt.warming.searchTerms }, a.warming); a.posting = cleanPosting(tt.posting, a.posting); }
      doc.accounts.push(a);
    }
    a.page = page.id; a.phone = phone; a.enabled = true;
    return { ...a };
  });
  const released = await releaseHeld(store, page.id, id, now, rand).catch(() => []);
  return { ok: true, page: B.pageOut(saved), account, released };
}
/* 26 Dec 2026 (Luke: until a channel is on a phone its YouTube posts hold, then they go out as normal): every edit still
   taken for this page that waits for YouTube (the take kept it: B.required) and has no YouTube booking, upload or
   sighting yet gets its phone post now, after its TikTok post, with the caption its TikTok (or Instagram) post has
   (none yet: Codex writes one, needs_caption). Oldest take first. -> the new post items */
const HELD_RECS = ["taken", "confirming"];
async function heldShorts(store, page, now) {
  const recs = (await B.postRecords(store)).filter((r) => HELD_RECS.includes(r.state) && r.taken && r.taken.page === page.id &&
    B.required(B.rowOfRecord(r), page).includes("youtube") && (!r.own || ["attached", "original"].includes(P.shortStatus(r))));
  if (!recs.length) return [];
  const from = Math.min(...recs.map((r) => Number(r.taken.at) || now));
  const months = B.monthsBetween(from - 86400000, now + 86400000);
  const [seen, ups] = await Promise.all([B.readSeen(store, months).catch(() => []),
    Promise.all(months.map((m) => store.get("banks/uploads/" + m + ".json", { type: "json" }).catch(() => null)))]);
  const uploaded = new Set(ups.flatMap((d) => (Array.isArray(d) ? d : [])).filter((u) => u && u.platform === "youtube" && u.result === "uploaded" && u.page === page.id).map((u) => u.edit));
  return recs.filter((r) => !uploaded.has(r.name) && !B.exactFor(B.rowOfRecord(r), seen, "youtube"))
    .sort((a, b) => Number(a.taken.at) - Number(b.taken.at));
}
export async function releaseHeld(store, pageId, accountId, now, rand = Math.random) {
  const page = (await B.readPagesStrict(store)).find((p) => p.id === pageId && !p.retired);
  if (!page || !B.youtubeOnPhone(page) || idOf("youtube", page.youtube) !== accountId) return [];
  const recs = await heldShorts(store, page, now);
  if (!recs.length) return [];
  const all = await readAll(store, true);
  const acc = all.settings.accounts.find((a) => a.id === accountId);
  if (!acc || !acc.enabled || !runsHere(acc, page)) return [];
  const made = [], lastTags = await H.readLast(store);
  await mutate(store, POSTS, { items: [] }, (doc) => {
    made.length = 0;
    const items = list(doc);
    for (const rec of recs) {
      const mates = items.filter((p) => p.edit === rec.name && p.kind !== "story" && p.status !== "cancelled");
      if (mates.some((p) => p.platform === "youtube" && counted(p))) continue;
      const tt = mates.filter((p) => p.page === page.id && counted(p)).sort((x, y) => PHONE_APPS.indexOf(x.platform) - PHONE_APPS.indexOf(y.platform));
      const words = tt.find((p) => p.caption) || null;
      const after = Math.max(now, ...tt.map((p) => (Number(p.postedAt || p.at) || 0) + MIN_GAP_PAIR));
      const slot = nextSlot(acc, accStatus(all.state, acc.id), items, all.settings, now, null, rand, after);
      if (!slot) continue;
      const it = { id: newId("s", now, rand), account: acc.id, platform: "youtube", page: page.id, edit: rec.name, day: slot.day, at: slot.at,
        caption: words ? words.caption : "", status: words ? "scheduled" : "needs_caption", ...(words && words.captionBy ? { captionBy: words.captionBy } : {}),
        createdAt: now, by: BY, heldFrom: Number(rec.taken.at) || 0 };
      /* 29 Dec 2026: the channel's own hashtags (saved on the upload, else its last set), else its group's */
      /* "" saved for the channel on the upload = Luke cleared it: no fallback to the group's tags then */
      const savedYt = rec && rec.planner && rec.planner.hashtags && typeof rec.planner.hashtags === "object" && Object.hasOwn(rec.planner.hashtags, acc.id);
      const ytTags = tagsFor(rec, acc.id, lastTags) || (!savedYt && words && words.hashtags) || "";
      if (ytTags) {
        it.hashtags = ytTags;
        /* a Codex/Claude description never keeps hashtags of its own once Luke's are there */
        if (it.caption && ["Codex", "Claude"].includes(it.captionBy)) it.caption = H.stripHashtags(it.caption) || it.caption;
      }
      /* a Calendar booking remembers its whole group: the Short joins it */
      if (tt.some((p) => p.calendarAccounts !== undefined)) {
        const group = tt.map((p) => p.account).concat(acc.id).sort();
        for (const p of tt) if (p.calendarAccounts !== undefined) p.calendarAccounts = group;
        it.calendarAccounts = group;
      }
      items.push(it); made.push(it);
    }
    return made.length ? { replace: { ...(doc && typeof doc === "object" ? doc : {}), items } } : { skip: true };
  });
  return made.map((it) => ({ id: it.id, edit: it.edit, day: it.day, at: it.at, status: it.status }));
}
const MIN_GAP_PAIR = 30 * 60000;
export const PACE_PLANNED = "farm/paceplanned.json";
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const paceSig = (a) => JSON.stringify(cleanPosting(a.posting || {}, a.posting || {}));
/* each account's waiting posts follow its current pace: re-planned once whenever the pace differs from the one they
   were planned at ({id: signature} in farm/paceplanned.json) */
export async function replanStale(store, now, rand = Math.random) {
  const s = await readSettings(store);
  const done = obj(await store.get(PACE_PLANNED, { type: "json" }).catch(() => null));
  const stale = s.accounts.filter((a) => a.enabled !== false && !blocked(a.id) && done[a.id] !== paceSig(a));
  if (!stale.length) return [];
  const moved = [];
  const ids = new Set(stale.map((a) => a.id));
  for (const a of s.accounts) if (a.enabled !== false && !blocked(a.id) && a.page && stale.some((x) => x.page === a.page)) ids.add(a.id);
  for (const a of s.accounts.filter((x) => ids.has(x.id)).sort((x, y) => PHONE_APPS.indexOf(x.platform) - PHONE_APPS.indexOf(y.platform))) moved.push(...(await replan(store, a.id, now, rand)));
  await mutate(store, PACE_PLANNED, {}, (doc) => {
    const d = obj(doc);
    for (const a of stale) d[a.id] = paceSig(a);
    return { replace: d };
  });
  return moved;
}
/* the account and the other farm accounts of its niche, TikTok first */
export async function replanNiche(store, id, now, rand = Math.random) {
  const s = await readSettings(store);
  const acc = s.accounts.find((a) => a.id === id);
  const mates = s.accounts.filter((a) => a.id === id || (acc && acc.page && a.page === acc.page && a.enabled !== false && !blocked(a.id)))
    .sort((x, y) => PHONE_APPS.indexOf(x.platform) - PHONE_APPS.indexOf(y.platform));
  let out = [];
  for (const a of mates) out = out.concat(await replan(store, a.id, now, rand));
  return out;
}
/* the waiting posts of one account (and the Instagram posts that must stay after its TikTok ones) at the earliest
   slots the pace allows; a post under 10 minutes away, or one Luke said to post now, stays */
export async function replan(store, id, now, rand = Math.random) {
  /* 28 Dec 2026 (Luke: "leave everything where it is ... i'll organise all the posting myself"): nothing moves a booked
     post by itself any more (a cancel no longer closes the gap, a settings change no longer re-plans). Without a
     posts-a-day cap a re-plan would pack every waiting post into the first free minutes. */
  if (!PACE_ON) return [];
  const all = await readAll(store);
  const S = all.settings, tz = S.timezone;
  const rank = (pl) => PHONE_APPS.indexOf(pl);
  const movable = (p) => WAITING.includes(p.status) && p.at && p.at - now >= FREEZE_MS && !p.postNow && !p.calendarPlaced;
  const pool = all.posts.map((p) => ({ ...p }));
  const changed = new Map();
  const place = (p) => {
    const acc = S.accounts.find((a) => a.id === p.account);
    if (!acc) return;
    const pair = pool.find((q) => q.id !== p.id && q.edit === p.edit && counted(q) && q.at && rank(q.platform) < rank(p.platform));
    const slot = nextSlot(acc, accStatus(all.state, p.account), pool, S, now, p.id, rand, pair ? pair.at + MIN_GAP_PAIR : 0);
    if (slot && slot.at !== p.at) { p.at = slot.at; p.day = slot.day; p.dayOnly = true; changed.set(p.id, p); }
  };
  const mine = pool.filter((p) => p.account === id && movable(p)).sort((x, y) => x.at - y.at);
  /* clear them first so each one can take an earlier day the old plan held */
  for (const p of mine) p.status = "cancelled";
  for (const p of mine) { p.status = all.posts.find((q) => q.id === p.id).status; place(p); }
  /* an Instagram post now before (or within 30 min of) its TikTok post moves after it */
  for (const p of pool.filter((x) => movable(x) && x.platform !== "tiktok").sort((x, y) => x.at - y.at)) {
    const tt = pool.find((q) => q.id !== p.id && q.edit === p.edit && counted(q) && q.at && rank(q.platform) < rank(p.platform));
    if (tt && p.at < tt.at + MIN_GAP_PAIR) place(p);
  }
  if (!changed.size) return [];
  const saved = await mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc);
    if (JSON.stringify(items) !== JSON.stringify(all.posts)) return {skip:true, value:false};
    for (const it of items) {
      const c = changed.get(it.id);
      if (c && movable(it)) { it.at = c.at; it.day = c.day; it.dayOnly = true; it.updatedAt = now; }
    }
    return { replace: { ...doc, items }, value:true };
  });
  if (!saved) return [];
  for (const c of changed.values()) await command(store, { type: "move", item: c.id, at: c.at }, now);
  return [...changed.values()].map((c) => ({ item: c.id, account: c.account, day: c.day, at: c.at }));
}
/* POST farm/settings/global {timezone?, windows?} */
export async function saveGlobal(store, body) {
  const b = body && typeof body === "object" ? body : {};
  const out = await changeSettings(store, (doc) => {
    if (b.timezone !== undefined) { if (!tzOk(String(b.timezone))) fail("That isn't a time zone, like America/Sao_Paulo or Europe/Dublin."); doc.timezone = String(b.timezone); }
    if (b.windows !== undefined) { const w = cleanWindows(b.windows); if (!w) fail("Each window is a start and end time, like 08:00 to 11:00."); doc.windows = w; }
    return { timezone: doc.timezone, windows: doc.windows };
  });
  return { ok: true, ...out };
}

async function command(store, c, now) {
  const cmd = { id: newId("c", now), created: now, ...c };
  if (!CMD_TYPES.includes(cmd.type)) fail("Unknown action.");
  await mutate(store, COMMANDS, { items: [] }, (doc) => {
    const items = list(doc).filter(x => !(c.type === "cancel" && x.reviewed && x.item === c.item));
    return {replace:{...doc,items:items.concat([cmd]).slice(-500)}};
  });
  return cmd;
}
function farmItem(state, id) {
  for (const [acc, items] of Object.entries(state.schedule || {})) { const s = (items || []).find((x) => x.id === id); if (s) return { ...s, account: acc }; }
  return null;
}
const okItem = (v) => { const id = String(v || ""); if (!ITEM_RE.test(id)) fail("Which item?"); return id; };

/* a post the farm has been given (a held Post now, or one still waiting for its caption, never left HQ) */
const handedOut = (p) => !!(p && p.status !== "needs_caption" && p.caption && p.at && !p.nowPending && !p.nowHeld);
export const START_LATE_MS = 40 * 60 * 1000; /* farm-link starts a post at most 30 minutes late (RUN_WINDOW), + its report */
function mayHaveStarted(p, all, now) {
  if (!handedOut(p) || p.status !== "scheduled" || p.at > now || now - p.at >= START_LATE_MS) return false;
  const row = ((all.state.schedule || {})[p.account] || []).find((s) => s.id === p.id);
  /* the farm has synced since and holds no such post (a held channel, an account that can't post): nothing to start */
  if (!row) return !((all.state.at || 0) > p.at);
  return !(row.status === "scheduled" && (accStatus(all.state, p.account)?.at || 0) > p.at);
}
/* POST farm/cancel {item}: frees the slot. A post the phone is on right now can't be stopped half way. */
export async function cancel(store, body, now, by) {
  const id = okItem(body && body.item);
  const all = await readAll(store);
  const hq = all.posts.find((p) => p.id === id);
  const story = !hq && all.stories.find((x) => x.id === id);
  if (story) {
    if (story.status === "in_progress") fail("The phone is posting it right now: it can't be stopped half way.", 409, "running");
    if (!WAITING.includes(story.status)) fail("It isn't waiting any more (" + story.status.replace("_", " ") + ").", 409, "final");
    await mutate(store, STORIES, { items: [] }, (doc) => {
      const items = list(doc), it = items.find((x) => x.id === id);
      if (!it || it.status === "in_progress") fail("The phone just started it: it can't be stopped half way.", 409, "running");
      it.status = "cancelled"; it.cancelledBy = by || ""; it.updatedAt = now;
      return { replace: { items } };
    });
  } else if (hq) {
    if (hq.status === "in_progress") fail("The phone is posting it right now: it can't be stopped half way.", 409, "running");
    if (!WAITING.includes(hq.status)) fail("It isn't waiting any more (" + hq.status.replace("_", " ") + ").", 409, "final");
    /* 28 Dec 2026 (HQ audit): HQ hears that a post started only at the farm's next sync. Once its time has come, a
       Cancel waits for a farm report made after that time which still says "scheduled"; without one (the phone may be
       on it) it is refused until the farm's late-start window is over. */
    if (mayHaveStarted(hq, all, now)) fail("Its time has come and the phone may be starting it. Wait a minute for the phone's report, then cancel it if it is still waiting.", 409, "starting");
    await mutate(store, POSTS, { items: [] }, (doc) => {
      const items = list(doc), it = items.find((x) => x.id === id);
      if (!it || it.status === "in_progress") fail("The phone just started it: it can't be stopped half way.", 409, "running");
      if (!WAITING.includes(it.status)) fail("It isn't waiting any more (" + it.status.replace("_", " ") + ").", 409, "final");
      /* a cancel this close to the time can still lose to the phone: sync records the post if it does */
      if (handedOut(it) && it.at - now < FREEZE_MS && now - it.at < START_LATE_MS) it.cancelLate = now; else delete it.cancelLate;
      it.status = "cancelled"; it.cancelledBy = by || ""; it.updatedAt = now;
      return { replace: { items } };
    });
  } else {
    const f = farmItem(all.state, id);
    if (!f) fail("That item isn't on the schedule.", 404);
    if (f.status === "in_progress") fail("The phone is on it right now.", 409, "running");
    if (f.status !== "scheduled") fail("It isn't waiting any more.", 409, "final");
    await mutate(store, STATE, null, (st) => {
      const it = st && st.schedule && (st.schedule[f.account] || []).find((x) => x.id === id);
      if (it) it.status = "cancelled";
      return { replace: st };
    });
  }
  await command(store, { type: "cancel", item: id }, now);
  /* 9 Dec 2026 (Luke: "yes", to "make cancelling close the gap"): the later posts of that niche's farm accounts move up
     to the earliest slots the pace allows, TikTok first so Instagram can follow it */
  let replanned = [];
  if (hq) {
    const acc = all.settings.accounts.find((a) => a.id === hq.account);
    const mates = all.settings.accounts.filter((a) => a.id === hq.account || (acc && acc.page && a.page === acc.page))
      .sort((x, y) => PHONE_APPS.indexOf(x.platform) - PHONE_APPS.indexOf(y.platform));
    for (const a of mates) replanned = replanned.concat(await replan(store, a.id, now).catch(() => []));
  }
  return { ok: true, item: id, status: "cancelled", ...(hq ? { replanned } : {}) };
}
/* POST farm/stopgoing {name, then: "ready" | "delete"} (9 Dec 2026, Luke: "an option to cancel the scheduled post - it
   should then ask if we want to delete the post or send it back to ready, if we delete the posts should reorganise and
   move backwards"). Every waiting post of that video (TikTok, Instagram) is cancelled (each cancel moves the niche's
   later posts up: cancel's own re-plan); then the video goes back to Ready (putBack) or leaves HQ (remove). One that is
   already out somewhere can't go back: then.stop = only its waiting posts are cancelled. */
export async function stopGoing(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const name = String(b.name || ""), then = String(b.then || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(name)) fail("Which video?");
  if (!["ready", "delete", "stop"].includes(then)) fail("Say what happens to it: back to Ready or delete.");
  const posts = list(await store.get(POSTS, { type: "json" }).catch(() => null)).filter((p) => p.edit === name);
  if (posts.some((p) => p.status === "in_progress")) fail("The phone is posting it right now: it can't be stopped half way.", 409, "running");
  const out = posts.filter((p) => ["posted", "verified"].includes(p.status));
  if (out.length && then !== "stop") fail("It's already out on " + out.map((p) => B.PLATFORM_LABEL[p.platform] || p.platform).join(" and ") + ": only the rest can be stopped.", 409, "posted");
  const waiting = posts.filter((p) => WAITING.includes(p.status)).sort((x, y) => PHONE_APPS.indexOf(y.platform) - PHONE_APPS.indexOf(x.platform));
  let cancelled = 0;
  for (const p of waiting) { await cancel(store, { item: p.id }, now, by); cancelled++; }
  if (then === "ready") await P.putBack(store, { name }, now, { force: true });
  else if (then === "delete") { await P.putBack(store, { name }, now, { force: true }).catch(() => null); await P.remove(store, { name }, now, by); }
  else if (!(await store.get(POSTS, { type: "json" }).catch(() => null) || { items: [] }).items.some((p) => p.edit === name && WAITING.includes(p.status))) await P.stopHeld(store, name, now, by);
  return { ok: true, name, then, cancelled };
}
/* POST farm/move {item, day | at}: HQ is the scheduler (contract §0). A post moves to an exact time (inside a window, not
   after 23:40, 30 min from the phone's other posts, the pace that day) or to a day (HQ picks a free minute on it).
   A farm item (a warm session) moves to a time. */
/* A Post now review names every phone account in publication order. A refresh,
   rename or second operator must not add another destination to that review. */
function nowChanged() {
  fail("The accounts or schedule changed. Review the current plan before posting.", 409, "changed");
}
function nowGroup(posts, edit) {
  return posts.filter((p) => p.edit === edit && p.kind !== "story" && WAITING.includes(p.status))
    .sort((x, y) => PHONE_APPS.indexOf(x.platform) - PHONE_APPS.indexOf(y.platform));
}
function reviewVersion(row) {
  return calDigest([row.id, row.edit, row.account, row.page, row.status, row.at, row.caption,
    row.coverSec, row.postNow?.at, row.updatedAt, ...(row.hashtags ? [row.hashtags] : [])]);
}
function checkNowTargets(targets, accounts, all, rows, edit) {
  if (!Array.isArray(targets) || targets.length !== accounts.length || !targets.length) nowChanged();
  accounts.forEach((a, i) => {
    const t = targets[i], r = rows && rows[i];
    const status = accStatus(all.state, a.id)?.status || "needs_setup";
    if (!t || t.account !== a.id || t.handle !== a.handle || t.page !== a.page ||
        t.phone !== (a.phone || "") || t.status !== status ||
        t.item !== (r?.id || "") || t.at !== (r?.at || 0) || t.edit !== (r?.edit || edit) || t.version !== (r ? reviewVersion(r) : "") ||
        t.stage !== (r?.status || "") || (r && (r.account !== a.id || r.platform !== a.platform))) nowChanged();
  });
}
/* 27 Dec 2026 (Luke: "it should override the limits if i press post now always, it should let me do that and begin"):
   Post now is the person's own call, so the daily maximum no longer refuses it. Booked times keep every limit. */
function nowCapacity() {}
function nowUncertain() {
  fail("This request may have been partly saved. Check the Library, Calendar and phone queue before trying again.", 409, "review");
}
// Local comparison only. Keep the approved routing and file identity out of the phone payload.
function isReviewed(p) {
  return !!(p.nowContent || p.nowBinding || p.nowPending || p.nowCommand || p.nowShorts);
}
function nowContent(p) {
  return calDigest([p.id, p.at, p.day, p.coverSec, p.caption, p.postNow?.at, ...(p.hashtags ? [p.hashtags] : [])]);
}
function nowBinding(p, all, rec) {
  const a = all.settings.accounts.find(x => x.id === p.account);
  return calDigest([p.id, p.edit, p.account, p.page, p.platform, a?.handle, a?.phone,
    rec.name, rec.sha256, rec.readyAt, B.isHers(rec), rec.taken?.at, rec.taken?.page, rec.taken?.platforms, p.nowShorts]);
}
// Reconcile the saved account with the current page and device.
function shortPlan(a, page, now) {
  const youtube = a.platform === "tiktok" && !B.youtubeOnPhone(page) && page.youtube || "";
  /* 26 Dec 2026: a channel not on a phone holds its Short ("linked": waits for a phone); no Mac route any more */
  const mode = !youtube ? "" : B.warmingOf(page).includes("youtube") ? "warming" : "linked";
  return { youtube, mode };
}
async function guardNow(store, all, group, targets, adding, rec, now, delivering = false) {
  const ids = group.map(p => p.account), accounts = pickedAccounts(ids, all);
  if (targets !== undefined) {
    checkNowTargets(targets, accounts, all, adding ? null : group, rec.name);
    if (targets.some(t => t.file !== rec.sha256 || t.ready !== (rec.readyAt || 0) ||
        t.taken !== (adding ? 0 : rec.taken?.at))) nowChanged();
  }
  const pages = await B.readPagesStrict(store);
  const family = B.groupOf(rec, await B.readPresets(store));
  if (!family || !/^[a-f0-9]{64}$/i.test(rec.sha256 || "") || accounts.length !== group.length ||
      new Set(group.map(p => p.id)).size !== group.length) nowChanged();
  if (!adding && !all.posts.some(p => p.edit === rec.name && p.page === rec.taken?.page &&
      p.kind !== "story" && counted(p))) nowChanged();
  const names = B.handleNames(all.settings.accounts);
  for (const [i, a] of accounts.entries()) {
    const p = group[i], st = accStatus(all.state, a.id), page = pages.find(pg => pg.id === a.page);
    const phone = farmItem(all.state, p.id);
    if (page && targets) {
      const expected = shortPlan(a, page, now), target = targets[i];
      if (expected.youtube !== target.youtube || expected.mode !== target.shortMode ||
          target.personal !== (B.isHers(rec) || rec.name.includes("__hj-photo__"))) nowChanged();
    }
    if (delivering && p.nowShorts && page &&
        calDigest(shortPlan(a, page, now)) !== p.nowShorts) nowChanged();
    if (!page || pages.filter(pg => pg.id === a.page).length !== 1 ||
        !B.mayPost(page, rec) || !B.mayTake(page, rec, family, pages) ||
        all.settings.accounts.filter(x => x.id === a.id).length !== 1 ||
        handleOf(B.shownHandle(page, a.platform, names)) !== handleOf(a.handle) ||
        !a.id.startsWith(a.platform + ":") || !HANDLE_RE.test(handleOf(a.handle)) || blocked(idOf(a.platform, a.handle)) ||
        !a.phone || !a.posting?.on || !["posting", "warming"].includes(st?.status) ||
        (st.phone && st.phone !== a.phone) || (st.page && st.page !== a.page) ||
        (rec.taken?.page === a.page && !rec.taken.platforms?.includes(a.platform)) ||
        p.account !== a.id || p.page !== a.page || p.platform !== a.platform ||
        (phone && ((adding && !delivering) || phone.account !== a.id || phone.status !== "scheduled" ||
          (phone.at !== p.at && !(delivering && phone.at === p.nowPrevious && p.nowCommand &&
           all.commands.some(c => c.id === p.nowCommand && c.reviewed && c.item === p.id && c.at === p.at))))))
      nowChanged();
  }
  if (adding && all.commands.some(c => group.some(p => (c.item === p.id &&
      !(delivering && c.reviewed && c.id === p.nowCommand && c.at === p.at)) ||
      (c.account === p.account && ["pause", "resume"].includes(c.type))))) nowChanged();
  if (!adding) checkMoveRoom(all.commands, group);
}
function checkMoveRoom(commands, group) {
  if (commands.length + group.length > 500 || commands.some(c =>
      group.some(p => c.item === p.id || (c.account === p.account && ["pause", "resume"].includes(c.type)))))
    nowChanged();
}
// The Library never saves a provisional schedule. Existing jobs keep their IDs.
async function saveNow(store, all, group, targets, now, by, adding, rec) {
  const edit = group[0].edit, tz = all.settings.timezone;
  const stamped = group.map((p, i) => {
    const at = now + (2 + 8 * i) * 60000;
    return { ...p, at, day: dayOf(at, tz), dayOnly: false, postNow: { by: by || "", at: now }, updatedAt: now };
  });
  const warmIds = group.filter(p => accStatus(all.state, p.account)?.status === "warming").map(p => p.account);
  // Keep the receipt on the same document the phone reads. Commit the whole group only
  // once the mappings, warm-up changes and both queued moves have been rechecked.
  const moves = adding ? [] : stamped.map(p => ({id:newId("c",now), created:now, type:"move", item:p.id, at:p.at, reviewed:true}));
  const staged = stamped.map((p,i) => {
    const target = targets?.[i];
    const row = { ...p, nowPending:true, ...(adding ? {} : {nowCommand:moves[i].id, nowPrevious:group[i].at}) };
    if (target && p.platform === "tiktok") row.nowShorts = calDigest({ youtube:target.youtube, mode:target.shortMode });
    row.nowBinding = nowBinding(row, all, rec);
    row.nowContent = nowContent(row);
    return row;
  });
  const recheck = async (committed = false, ours = null) => {
    const latest = await readAll(store, true);
    if (ours) {
      if (!ours.every(move => latest.commands.some(c => JSON.stringify(c) === JSON.stringify(move))) ||
          !warmIds.every(id => latest.settings.accounts.find(a => a.id === id)?.warming?.daysNeeded === 0)) nowChanged();
      latest.commands = latest.commands.filter(c => !ours.some(move => move.id === c.id));
    }
    const held = await store.get("post/" + edit + ".json", { type: "json", consistency: "strong" });
    if (latest.settings.timezone !== tz || held?.state !== "taken" || held.name !== edit || !held.taken ||
        held.sha256 !== rec.sha256 || JSON.stringify(held.taken) !== JSON.stringify(rec.taken)) nowChanged();
    await guardNow(store, latest, group, targets, adding, held, now);
    if (committed) {
      const current = nowGroup(latest.posts, edit);
      if (current.length !== stamped.length || current.some((p,i) =>
          p.id !== stamped[i].id || p.at !== stamped[i].at || p.account !== stamped[i].account ||
          p.page !== stamped[i].page || p.postNow?.at !== now)) nowChanged();
      nowCapacity(latest.posts, stamped, tz, now, false);
    }
  };
  await mutate(store, POSTS, { items: [] }, async doc => {
    const items = list(doc), current = nowGroup(items, edit);
    if (adding) {
      if (current.length || items.some(x => group.some(p => p.id === x.id ||
          (x.edit === edit && x.platform === p.platform && counted(x))))) nowChanged();
    } else if (JSON.stringify(current) !== JSON.stringify(group) ||
               group.some(p => items.filter(x => x.id === p.id).length !== 1)) nowChanged();
    nowCapacity(items, group, tz, now, adding);
    await recheck();
    return { replace: { ...doc, items: adding ? items.concat(staged) :
      items.map(p => staged.find(q => q.id === p.id) || p) } };
  });
  if (adding || warmIds.length) await recheck(true);
  if (warmIds.length) {
    await changeSettings(store, doc => {
      for (const a of doc.accounts) if (warmIds.includes(a.id)) {
        const prior = all.settings.accounts.find(x => x.id === a.id);
        if (!a.enabled || a.paused || a.trackOnly || a.handle !== prior.handle ||
            a.page !== prior.page || (a.phone && a.phone !== prior.phone)) nowChanged();
        a.warming = cleanWarming({ ...a.warming, daysNeeded: 0 }, a.warming);
      }
    });
  }
  // New items still await captions. They have never been handed to a phone.
  if (!adding) await mutate(store, COMMANDS, { items: [] }, async doc => {
    const commands = list(doc);
    checkMoveRoom(commands, group);
    await recheck();
    const latest = await store.get(POSTS, { type: "json", consistency: "strong" });
    if (JSON.stringify(nowGroup(list(latest), edit)) !== JSON.stringify(staged)) nowChanged();
    return { replace: { ...doc, items: commands.concat(moves) } };
  });
  await mutate(store, POSTS, {items:[]}, async doc => {
    const items = list(doc);
    if (JSON.stringify(nowGroup(items, edit)) !== JSON.stringify(staged)) nowChanged();
    nowCapacity(items, group, tz, now, false);
    await recheck(true, moves);
    for (const p of items) if (staged.some(x => x.id === p.id)) delete p.nowPending;
    return { replace:{...doc, items} };
  });
  return { ok: true, items: stamped, warmedUp: warmIds };
}
/* POST farm/postnow {item} (8 Dec 2026, Luke: "make it post now on Instagram and TikTok"): the edit's waiting posts on
   both apps go now, outside the windows and the 30-minute spacing: TikTok first (in 2 minutes), Instagram 8 minutes
   after it on the same phone (the phone does one at a time, so it really goes once TikTok is done). Posting now means
   the person says the account is ready: an account still warming gets its warm-up set to 0 days. The phone still posts
   in the app like a person (contract §0); a caption still being written goes as soon as it is there. */
export async function postNow(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item);
  const all = await readAll(store, true);
  const hq = all.posts.find((p) => p.id === id);
  if (!hq || hq.kind === "story") fail("Only a post can go now.", 404);
  if (!WAITING.includes(hq.status)) fail("Only a waiting post can go now.", 409, "final");
  const group = nowGroup(all.posts, hq.edit);
  if (group.some((p) => p.status === "being_fixed" || p.postedAt || p.verified === "unknown"))
    fail("An earlier attempt needs checking. Review the original post first.", 409, "review");
  if (b.confirmedItems !== undefined || group.some(p => p.nowPending || p.ranAt || p.postUrl || p.verified ||
      (p.postNow && [2, 10].some(m => p.at === p.postNow.at + m * 60000)))) nowChanged();
  const rec = await store.get("post/" + hq.edit + ".json", { type: "json", consistency: "strong" });
  if (rec?.state !== "taken" || !rec.taken) nowChanged();
  await guardNow(store, all, group, b.nowTargets, false, rec, now);
  const out = await saveNow(store, all, group, b.nowTargets, now, by, false, rec).catch(nowUncertain);
  return { ...out, items: out.items.map(p => ({ item: p.id, platform: p.platform, at: p.at })) };
}
export async function move(store, body, now, rand) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item);
  const all = await readAll(store);
  const tz = all.settings.timezone;
  let day = "", at = 0;
  /* {day, time: "HH:MM"} = that wall-clock time in the farm's time zone (the page shows farm times) */
  if (b.time != null) { if (!DAY_RE.test(String(b.day || "")) || !HM_RE.test(String(b.time))) fail("Pick a day and a time."); b.at = zonedMs(String(b.day), String(b.time), tz); }
  if (b.at != null) { at = ms(b.at, now); if (!at || at <= now + 60000) fail("Pick a time in the future."); day = dayOf(at, tz); }
  else { day = String(b.day || ""); if (!DAY_RE.test(day)) fail("Which day?"); if (day < dayOf(now, tz)) fail("That day is over."); }
  const hq = all.posts.find((p) => p.id === id);
  const story = !hq && all.stories.find((x) => x.id === id);
  if (story) {
    /* a story goes at the time asked (or a minute HQ picks that day), not after 23:40 */
    if (!WAITING.includes(story.status)) fail("Only a waiting story can be moved.", 409, "final");
    if (story.at && story.at - now < FREEZE_MS) fail("It posts in under 10 minutes: too late to move it.", 409, "frozen");
    if (!at) {
      const acc = all.settings.accounts.find((a) => a.id === story.account);
      at = acc ? pickAt(day, acc, all.settings.accounts, all.posts, all.settings.windows, tz, now, id, rand) : 0;
      if (!at) fail("No free minute left on " + day + " for that phone.", 409, "slot");
    }
    if (hmOf(at, tz) > LAST_HM) fail("Nothing posts after 23:40.", 409, "late");
    await mutate(store, STORIES, { items: [] }, (doc) => {
      const items = list(doc), it = items.find((x) => x.id === id);
      if (!it || !WAITING.includes(it.status)) fail("Only a waiting story can be moved.", 409, "final");
      it.at = at; it.updatedAt = now;
      return { replace: { items } };
    });
  } else if (hq) {
    if (hq.postNow || isReviewed(hq)) fail("Post now has already been confirmed. Check the phone before cancelling.", 409, "frozen");
    if (!WAITING.includes(hq.status)) fail("Only a waiting post can be moved.", 409, "final");
    if (hq.at && hq.at - now < FREEZE_MS && hq.status !== "needs_caption") fail("It posts in under 10 minutes: too late to move it.", 409, "frozen");
    const acc = all.settings.accounts.find((a) => a.id === hq.account);
    if (!acc) fail("That account isn't on the farm any more.", 409, "gone");
    const st = accStatus(all.state, hq.account);
    const cap = allowedOn(acc, st, day, dayOf(now, tz));
    const n = all.posts.filter((p) => p.account === hq.account && p.id !== id && counted(p) && dayOfItem(p, tz) === day).length;
    if (!cap) fail(accLabel(hq.account, all.settings.accounts) + " can't post on " + day + " yet: it is still warming up, or posting is off.", 409, "pace");
    void n;
    /* 8 Dec 2026: TikTok always goes first: an edit's Instagram post never before its TikTok post */
    const rank = (pl) => PHONE_APPS.indexOf(pl);
    /* 26 Dec 2026: only a sibling still waiting holds the order. One that already posted (the Instagram post went up,
       the TikTok post failed and was retried) can't be overtaken, and a retried TikTok post must still be movable */
    const pair = all.posts.find((p) => p.id !== id && p.edit === hq.edit && counted(p) && WAITING.includes(p.status) && p.at && rank(p.platform) !== rank(hq.platform));
    const orderOk = (t) => {
      if (pair && (rank(hq.platform) > rank(pair.platform) ? t <= pair.at : t >= pair.at)) {
        fail("TikTok always posts first: " + (rank(hq.platform) > rank(pair.platform) ? "move the Instagram post to after the TikTok one (" : "move the TikTok post to before the Instagram one (") + hmOf(pair.at, tz) + " on " + dayOf(pair.at, tz) + ").", 409, "order");
      }
    };
    if (at) {
      orderOk(at);
      if (hmOf(at, tz) > LAST_HM) fail("Nothing posts after 23:40.", 409, "late");
      if (!slotOk(at, acc, all.settings.accounts, all.posts, all.settings.windows, tz, now, id)) fail("That time is outside the posting windows, or within 30 minutes of another post on the same phone.", 409, "slot");
    } else {
      at = pickAt(day, acc, all.settings.accounts, all.posts, all.settings.windows, tz, now, id, rand);
      if (!at) fail("No free minute left on " + day + " for that phone.", 409, "slot");
      orderOk(at);
    }
    await mutate(store, POSTS, { items: [] }, (doc) => {
      const items = list(doc), it = items.find((x) => x.id === id);
      if (!it || !WAITING.includes(it.status)) fail("Only a waiting post can be moved.", 409, "final");
      if (JSON.stringify(items)!==JSON.stringify(all.posts)) fail("The schedule changed. Open the post again.",409,"stale");
      it.day = day; it.at = at; it.updatedAt = now;
      /* Pamba round 2: "any time that day" = the person picked only the day, HQ the minute (contract §0) */
      it.dayOnly = b.time == null && b.at == null;
      return { replace: { items } };
    });
  } else {
    const f = farmItem(all.state, id);
    if (!f) fail("That item isn't on the schedule.", 404);
    if (f.status !== "scheduled") fail("Only a waiting item can be moved.", 409, "final");
    if (!at) fail("Pick a time for it.");
  }
  await command(store, { type: "move", item: id, at }, now);
  return { ok: true, item: id, day, at };
}
/* POST farm/retry {item}: a failed (or not visible) post goes back on the schedule at the next free slot */
export async function retry(store, body, now, rand) {
  const id = okItem(body && body.item);
  const all = await readAll(store);
  const hq = all.posts.find((p) => p.id === id);
  if (!hq) fail("Only a post from HQ can be retried here.", 404);
  if (!["failed", "not_visible"].includes(hq.status)) fail("Only a failed post can be retried.", 409, "state");
  /* 28 Dec 2026 (HQ audit): Mark posted is waiting for the phone: a Retry beside it would book the post again */
  if (all.commands.some((c) => c && c.type === "mark_posted" && c.item === id)) fail("Mark posted is waiting for the phone. Wait for it to finish.", 409, "busy");
  const acc = all.settings.accounts.find((a) => a.id === hq.account);
  const slot = acc && nextSlot(acc, accStatus(all.state, hq.account), all.posts, all.settings, now, id, rand);
  if (!slot) fail("No day fits in the next 90 days: is posting on for " + accLabel(hq.account, all.settings.accounts) + "?", 409, "pace");
  await mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it || !["failed", "not_visible"].includes(it.status)) fail("Only a failed post can be retried.", 409, "state");
    /* 28 Dec 2026 (HQ audit): a post the phone or a person says is posted is never booked again */
    if (["reported", "verified"].includes(it.verified)) fail("It is recorded as posted: it can't be retried.", 409, "state");
    if ((it.verified === "unknown" || it.status === "not_visible") && body.checkedAbsent !== true)
      fail("Check the profile and phone schedule first. Only retry if the original post is absent.",409,"review");
    if (it.verified || it.postUrl) {
      it.attempts = [...(it.attempts || []), {at:it.postedAt || it.ranAt || it.at, verified:it.verified, url:it.postUrl, checkedAt:now}].slice(-10);
      delete it.verified; delete it.postUrl; delete it.basis; delete it.postedAt; delete it.stats; delete it.measures;
    }
    for (const k of ["nowContent","nowPending","nowBinding","nowHeld","nowCommand","nowShorts","nowPrevious","postNow"]) delete it[k];
    it.status = it.caption ? "scheduled" : "needs_caption"; it.day = slot.day; it.at = slot.at; delete it.ranAt; delete it.marked; it.retries = (it.retries || 0) + 1; it.retriedAt = now; it.updatedAt = now;
    return { replace: { items } };
  });
  await command(store, { type: "retry", item: id, at: slot.at }, now);
  return { ok: true, item: id, ...slot };
}
/* 28 Dec 2026 (Luke: Bike Queen's TikTok said "needs check" and only offered Retry, which posts it twice if it is live).
   POST farm/markposted {item}: a person checked the profile and the post is there. Only a post that needs a check (failed
   with verified "unknown", or not visible) is accepted; farm-link turns it into posted (verified "reported") and its next
   sync brings that back here. One waiting ask per post. */
export async function markPostedHand(store, body, now) {
  const id = okItem(body && body.item);
  const all = await readAll(store);
  const hq = all.posts.find((p) => p.id === id);
  if (!hq) fail("Only a post from HQ can be marked posted here.", 404);
  if (!(hq.status === "not_visible" || (hq.status === "failed" && hq.verified === "unknown")))
    fail("Only a post that needs a check can be marked posted.", 409, "state");
  const waiting = all.commands.find((c) => c && c.type === "mark_posted" && c.item === id);
  if (waiting) return { ok: true, item: id, pending: true, command: waiting.id };
  if (all.commands.some((c) => c && c.item === id && ["cancel", "retry", "postnow", "move"].includes(c.type)))
    fail("Wait for the phone to finish the previous command.", 409, "busy");
  const cmd = await command(store, { type: "mark_posted", item: id, account: hq.account, ...(hq.edit ? { edit: hq.edit } : {}) }, now);
  return { ok: true, item: id, pending: true, command: cmd.id };
}
/* POST farm/pause | farm/resume {account} */
export async function pause(store, body, now, on) {
  const id = String((body && body.account) || "");
  if (!ID_RE.test(id)) fail("Which account?");
  await changeSettings(store, (doc) => {
    const a = doc.accounts.find((x) => x.id === id);
    if (!a) fail("That account isn't on the farm.", 404);
    a.paused = on;
  });
  await command(store, { type: on ? "pause" : "resume", account: id }, now);
  return { ok: true, account: id, paused: on };
}

/* 28 Dec 2026 (Luke: "build the resume follows button"). POST farm/follows/resume {account}: asks farm-link to clear
   the account's follow stop (only that: not a pause, not the account's health). One waiting ask per account. */
export async function followResume(store, body, now) {
  const id = String((body && body.account) || "");
  if (!ID_RE.test(id)) fail("Which account?");
  if (blocked(id)) fail(accLabel(id) + " is never run by the farm.", 403, "blocked");
  const all = await readAll(store);
  if (!all.settings.accounts.some((x) => x.id === id)) fail("That account isn't on the farm.", 404);
  const waiting = all.commands.find((c) => c && c.type === "follow_resume" && c.account === id);
  if (waiting) return { ok: true, account: id, pending: true, command: waiting.id };
  const cmd = await command(store, { type: "follow_resume", account: id }, now);
  return { ok: true, account: id, pending: true, command: cmd.id };
}

/* POST farm/autopost {name, page} (Content › Ready to post): the edit is taken for the page by the iPhone farm and one
   post item is made per farm account in that group (TikTok + Instagram), each at an exact time HQ picks (contract §0),
   waiting for its caption (needs_caption). Refused: the same edit already on another account of the same platform; a
   group with no farm accounts on.
   8 Dec 2026 (Accounts v3; Luke: "literally make it like Pamba", where a video is scheduled to the accounts ticked):
   {name, accounts: [<account id>, …]} schedules it to exactly the accounts ticked, in one press. The rules stand:
   ONE account per app (rule 2: an app spots the same video on two of its accounts; a second one is refused in plain
   words), TikTok first and Instagram after it (the order below), never @badscandal / @badscandalfanedits, never YouTube
   (26 Dec 2026: its YouTube is ticked only when a phone runs the channel; else it holds). The take is for the record of the first account (TikTok's when there is
   one) and waits only for the apps ticked on it; an account ticked from another record gets its item under its own
   record. {…, now: true} then sends them out at once through postNow (TikTok in 2 minutes, Instagram 8 after). */
export async function autopost(store, body, now, titles, rand) {
  const b = body && typeof body === "object" ? body : {};
  const name = String(b.name || ""), page = String(b.page || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(name)) fail("Which edit?");
  if (b.now === true && (!Array.isArray(b.accounts) || b.accounts.some(id => typeof id !== "string") ||
      new Set(b.accounts.map(id => id.toLowerCase())).size !== b.accounts.length || (b.day != null && b.day !== ""))) nowChanged();
  if (b.now === true && b.reviewAt !== undefined &&
      (!Number.isSafeInteger(b.reviewAt) || b.reviewAt < now - 120000 || b.reviewAt > now + 30000)) nowChanged();
  const all = await readAll(store, b.now === true);
  const picked = Array.isArray(b.accounts) ? [...new Set(b.accounts.map((x) => String(x || "").toLowerCase()))] : null;
  if (picked) return autopostTo(store, b, name, picked, all, now, titles, rand);
  const pageNow = (await B.readPages(store)).find((p) => p.id === page);
  const on0 = all.settings.accounts.filter((a) => a.page === page && a.enabled && !a.paused && PHONE_APPS.includes(a.platform) && !blocked(a.id) && runsHere(a, pageNow));
  if (!on0.length) fail("No phone runs these accounts yet. Put the TikTok or the Instagram account on the iPhone farm first (Accounts).", 409, "noaccounts");
  /* Pamba round 2: never onto a track-only account, or one the phone found signed out, banned, restricted or switched */
  const on = on0.filter((a) => !a.trackOnly && !BAD_STATES.includes((accStatus(all.state, a.id) || {}).status));
  if (!on.length) fail("These accounts can't post right now (track only, or a problem on the phone: see Accounts).", 409, "noaccounts");
  /* Pamba round 2: the options (contract §0: HQ still picks the exact minute; the person may pick the day) */
  const opts = cleanOptions(b);
  const wantDay = b.day == null || b.day === "" ? "" : String(b.day);
  if (wantDay && (!DAY_RE.test(wantDay) || wantDay < dayOf(now, all.settings.timezone))) fail("Pick a day from today on.");
  /* one account per app (rule 2: never the same edit on two accounts of one platform): the group's least busy one */
  const busy = (id) => all.posts.filter((p) => p.account === id && OPEN.includes(p.status)).length;
  const accs = PHONE_APPS.map((pl) => on.filter((a) => a.platform === pl).sort((x, y) => busy(x.id) - busy(y.id))[0]).filter(Boolean);
  return autopostMake(store, b, name, accs, page, null, all, now, titles, rand, opts, wantDay);
}
/* the accounts ticked on the Library card: each one checked by name, one per app, in TikTok-then-Instagram order */
function pickedAccounts(picked,all) {
  if (!picked.length) fail("Tick the accounts it goes to.");
  if (picked.length > 6) fail("Tick one account per app.");
  const chosen = picked.map((id) => {
    if (!ID_RE.test(id)) fail("Which account?");
    if (blocked(id)) fail(accLabel(id, all.settings.accounts) + " is never run by the farm.", 403, "blocked");
    const a = all.settings.accounts.find((x) => x.id === id);
    if (/^youtube:/.test(id) && (!a || !a.enabled)) fail(accLabel(id, all.settings.accounts) + " isn't on a phone yet. Add this channel to a phone (Accounts) first.", 409, "noaccounts");
    if (!a || !a.enabled) fail(accLabel(id, all.settings.accounts) + " isn't on the iPhone farm. Put it on the farm first (Accounts), or download the video and post it by hand.", 409, "noaccounts");
    if (a.paused) fail(accLabel(id, all.settings.accounts) + " is paused. Resume it first (Accounts).", 409, "noaccounts");
    if (a.trackOnly) fail(accLabel(id, all.settings.accounts) + " is on track only: nothing is posted on it.", 409, "noaccounts");
    const bad = (accStatus(all.state, a.id) || {}).status;
    if (BAD_STATES.includes(bad)) fail(accLabel(id, all.settings.accounts) + " can't post right now: there is a problem on the phone (see Accounts).", 409, "noaccounts");
    if (!a.page) fail("Say what " + accLabel(id, all.settings.accounts) + " posts first (Accounts, Manage, Settings).", 409, "nopage");
    return a;
  });
  for (const pl of PHONE_APPS) {
    const same = chosen.filter((a) => a.platform === pl);
    if (same.length > 1) fail("Two " + B.PLATFORM_LABEL[pl] + " accounts never post the same video: " + B.PLATFORM_LABEL[pl] + " spots a repeat. Tick one of " + same.map((a) => "@" + a.handle).join(" and ") + ".", 409, "same-app");
  }
  return PHONE_APPS.map((pl) => chosen.find((a) => a.platform === pl)).filter(Boolean);
}
async function autopostTo(store, b, name, picked, all, now, titles, rand) {
  const accs=pickedAccounts(picked,all);
  if (b.now === true) {
    if (b.nowTargets !== undefined) checkNowTargets(b.nowTargets, accs, all, null, name);
    if (nowGroup(all.posts, name).length) nowChanged();
    nowCapacity(all.posts, accs.map((a) => ({ account: a.id })), all.settings.timezone, now, true);
  }
  const page = accs[0].page;
  /* an account from another record must post this kind of video too (the take checks its own record) */
  const others = accs.filter((a) => a.page !== page);
  if (others.length) {
    const [pages, presets, rec0] = await Promise.all([B.readPages(store), B.readPresets(store), store.get("post/" + name + ".json", { type: "json" }).catch(() => null)]);
    const kind = rec0 ? B.groupOf(rec0, presets) : "";
    for (const a of others) {
      const pg = pages.find((p) => p.id === a.page && !p.retired);
      if (!pg) fail("Say what " + accLabel(a.id, all.settings.accounts) + " posts first (Accounts, Manage, Settings).", 409, "nopage");
      /* 26 Dec 2026: a video uploaded for one named niche goes to its accounts only */
      if (kind === B.OWN_GROUP && !B.mayTake(pg, rec0, kind, pages)) fail(accLabel(a.id, all.settings.accounts) + " can't post it: it was uploaded for " + B.ownLabelOf(rec0, pages) + " only.", 409, "own");
      if (kind && !B.handlesStyle(pg, kind)) fail(accLabel(a.id, all.settings.accounts) + " doesn't post that kind of video. Untick it, or change what it posts (Accounts, Manage, Settings).", 409, "kind");
      /* 11 Dec 2026: keep personal media in its approved account group (banks.mjs mayPost) */
      if (rec0 && !B.mayPost(pg, rec0)) fail(accLabel(a.id, all.settings.accounts) + " never gets her photos & videos. Choose the approved account group.", 409, "hers");
      /* 11 Dec 2026 (the niche lock) */
      if (rec0 && kind && !B.mayTake(pg, rec0, kind, pages)) fail(accLabel(a.id, all.settings.accounts) + " doesn't get that kind of video: it is locked to other accounts (Accounts).", 409, "locked");
    }
  }
  const opts = cleanOptions(b);
  const wantDay = b.now === true || b.day == null || b.day === "" ? "" : String(b.day);
  if (wantDay && (!DAY_RE.test(wantDay) || wantDay < dayOf(now, all.settings.timezone))) fail("Pick a day from today on.");
  return autopostMake(store, b, name, accs, page, accs.filter((a) => a.page === page).map((a) => a.platform), all, now, titles, rand, opts, wantDay);
}
async function autopostMake(store, b, name, accs, page, takeFor, all, now, titles, rand, opts, wantDay) {
  const last = await H.readLast(store);
  for (const a of accs) {
    const clash = all.posts.find((p) => p.edit === name && p.platform === a.platform && counted(p));
    if (clash) fail(clash.account === a.id ? "It is already queued for " + accLabel(a.id, all.settings.accounts) + "." : "It is already going to " + accLabel(clash.account, all.settings.accounts) + ": the same edit never goes on two " + B.PLATFORM_LABEL[a.platform] + " accounts.", 409, "same-edit");
  }
  const rec = await store.get("post/" + name + ".json", { type: "json" }).catch(() => null);
  if (!rec) fail("That edit isn't in Ready to post any more.", 409, "gone");
  // The Library's automatic and immediate paths need the same pinned bytes as
  // a Calendar upload. Do not accept a companion hash supplied by a client.
  const shortPair=rec.own?await readyShortPair(store,rec,all,accs,now):null;  /* only its 9:16 hash, for the take */
  const items = all.posts.slice(), made = [];
  /* 8 Dec 2026 (Luke: "the post should always go to TikTok first"): accs is in FARM_PLATFORMS order (TikTok, then
     Instagram), and every later platform's time is picked after the earlier ones' (pickAt keeps 30 min on one phone) */
  let after = now;
  for (const a of accs) {
    let slot = null;
    if (wantDay && !made.length) {
      /* the first app (TikTok) on the day asked for, or a plain refusal; the later apps follow it as usual */
      const tz = all.settings.timezone, st = accStatus(all.state, a.id);
      const cap = allowedOn(a, st, wantDay, dayOf(now, tz));
      const n = items.filter((it) => it.account === a.id && counted(it) && dayOfItem(it, tz) === wantDay).length;
      if (!cap) fail(accLabel(a.id, all.settings.accounts) + " can't post on " + wantDay + " yet: it is still warming up, or posting is off.", 409, "pace");
      void n;
      const at = pickAt(wantDay, a, all.settings.accounts, items, all.settings.windows, tz, after, null, rand);
      if (!at) fail("No free minute left on " + wantDay + " for that phone.", 409, "slot");
      slot = { day: wantDay, at };
    } else slot = nextSlot(a, accStatus(all.state, a.id), items, all.settings, after, null, rand);
    if (!slot) continue;
    const it = { id: newId("s", now, rand), account: a.id, platform: a.platform, page: takeFor ? a.page : page, edit: name, day: slot.day, at: slot.at, ...withTags(draftSnapshot(rec,b), rec, a.id, last), createdAt: now, by: BY, ...(wantDay && !made.length ? { dayOnly: true } : {}) };
    if (opts.coverSec != null) it.coverSec = opts.coverSec;

    items.push(it); made.push(it);
    after = Math.max(after, slot.at + 60000);
  }
  if(shortPair && (made.length!==accs.length || made[0]?.platform!=="tiktok"))
    fail("No room for the full group. Check Calendar for available times.",409,"pace");
  if (b.now === true && made.length !== accs.length) fail("One selected account cannot post. Check the accounts before trying again.", 409, "pace");
  if (!made.length) fail("No day fits in the next 90 days: posting may be off for these accounts.", 409, "pace");
  if (b.now === true) {
    if (rec.state !== "ready" || rec.taken || rec.name !== name) nowChanged();
    if ((B.isHers(rec) || name.includes("__hj-photo__")) && b.photoConsent !== true)
      fail("Confirm permission for this personal video on the selected accounts.", 409, "consent");
    await guardNow(store, all, made, b.nowTargets, true, rec, now);
    if (!calFile(rec,name) || !await P.uploadComplete(store,rec)) nowChanged();
    // A take can succeed even when its reply is lost. Bind it to this request.
    // Once any booking exists its hold owns the file until explicitly cancelled.
    let taken;
    try {
      const claim = await P.take(store, { name, page, by: BY }, now, titles || {}, {
        platforms: takeFor, expected: rec, shortHash:shortPair?.shortHash, onReserve: value => { taken = value; }
      });
      const out = await saveNow(store, all, made, b.nowTargets, now, str(b.by, 40), true,
        { ...rec, taken: claim.taken });
      await H.remember(store, tagSets(made), now).catch(() => {});
      return { ...out, now: true, edit: name };
    } catch (err) {
      if (!taken) throw err;
      try {
        const latest = await calendarInput(store, {edit:name,op:"move"}, now, undefined, {ready:rec,taken});
        if (!await P.uploadComplete(store, rec) || latest.protectedEdits.has(name) ||
            latest.all.posts.some(p => p.edit === name && p.status !== "cancelled") ||
            made.some(p => farmItem(latest.all.state, p.id) || latest.all.commands.some(c => c.item === p.id)))
          nowUncertain();
        await P.putBack(store, {name}, now, {expectedTake:taken,expectedFile:rec});
      } catch { nowUncertain(); }
      fail("The plan changed before booking. The video is back in the Library. Review the current accounts and date.",409,"changed");
    }
  }
  if (!(rec.state === "taken" || rec.state === "confirming") || !rec.taken || rec.taken.page !== page) {
    await P.take(store, { name, page, by: BY }, now, titles || {}, { ...(takeFor?{platforms:takeFor}:{}), ...(rec.libraryCaption||rec.own?{expected:rec}:{}),shortHash:shortPair?.shortHash });
  }
  await mutate(store, POSTS, { items: [] }, (doc) => ({ replace: { items: list(doc).concat(made) } }));
  await H.remember(store, tagSets(made), now).catch(() => {});
  return { ok: true, edit: name, items: made };
}


// Calendar bookings keep their original IDs. Both phone apps move in one
// conditional write. The next sync supplies their revised times to take_posts.
const calDigest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const calBlank=()=>({ok:false,applied:false,rev:"",summary:"",changes:[],displaced:[],locked:[],youtube:[],holds:[],warnings:[],refusal:null});
function refuse(plan,code,text,candidates){
  return {...plan,ok:false,changes:[],rev:"",summary:text,refusal:{code,text,...(candidates?{candidates}:{})}};
}
const calName=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(v);
// Do not let tolerant dashboard readers discard evidence before a calendar write.
function calCheck(ok){
  if(!ok)fail("The calendar records are incomplete or changed. Reload and check the bookings.",409,"locked");
}
function calRows(rows){
  calCheck(Array.isArray(rows)&&rows.every(x=>x&&typeof x==="object"&&!Array.isArray(x)));
  return rows;
}
function calFile(rec,name){
  return rec?.name===name&&(!rec.own||Number.isSafeInteger(rec.size)&&rec.size>0&&rec.size<=P.MAX_BYTES&&
    rec.chunks===Math.ceil(rec.size/P.CHUNK_BYTES)&&/^[a-f0-9]{64}$/i.test(rec.sha256));
}
function calendarReader(fresh,doc){
  // Use the exact conditional-write document on a retry. The other documents
  // are freshly read on each attempt and are not part of that transaction.
  return {get:async key=>{
    const v=key===POSTS&&doc!==undefined?doc:await fresh(key);
    if(key===SETTINGS)calRows(v?.accounts);
    if(key===STATE){
      calCheck(v?.accounts&&v.schedule&&typeof v.schedule==="object"&&!Array.isArray(v.schedule));
      for(const rows of Object.values(v.schedule))calRows(rows);
    }
    if(key===B.PAGES_KEY)calRows(v);
    if(v!=null&&[POSTS,STORIES,COMMANDS].includes(key)){
      const rows=calRows(v.items);
      if(key===POSTS)calCheck(rows.every(p=>p.id&&p.edit&&p.account&&p.status));
      if(key===COMMANDS)calCheck(rows.every(c=>c.type));
    }
    return v;
  }};
}
function calendarPicks(b,all){
  if(!Array.isArray(b.accounts)||b.accounts.some(x=>typeof x!=="string"))fail("Pick the phone accounts first.");
  const accounts=pickedAccounts([...new Set(b.accounts.map(x=>x.toLowerCase()))],all);
  calCheck(accounts.length===b.accounts.length);
  return accounts;
}
async function calendarPair(b,rec,all,pages,accounts){
  // Bind the composer's exact group on preview, commit and every conditional retry.
  const {page,handle,source}=b.pair||{};
  const pg=pages.find(x=>x.id===page);
  if(B.youtubeOnPhone(pg)||b.pair?.phone)return phonePair(b.pair,rec,all,pg,accounts);
  /* 26 Dec 2026: no Mac / API route any more. A channel not on a phone is booked with its group all the same: TikTok and
     Instagram go out as usual, its Short holds until the channel is on a phone (releaseHeld) */
  if(!pg || pg.retired || !pg.youtube || pg.youtube!==handle || !B.livePlatforms(pg).includes("youtube") ||
      accounts[0]?.id!==source || accounts[0].platform!=="tiktok" || accounts.some(a=>a.page!==page))
    fail("The accounts in this group changed. Choose the group again.",409,"pair");
  // New post reserves both phone slots or neither. Reject stale, partial
  // choices on preview, confirmation and retries. Existing moves keep their destinations.
  /* 2 Jan 2027: + the upload categories (Couples & romance, Memes): banks.mjs booksWhole */
  if(B.booksWhole(rec.group,pg)){
    const live=B.livePlatforms(pg);
    for(const [index,platform] of ["tiktok","instagram"].entries()){
      const a=accounts[index], state=a && accStatus(all.state,a.id);
      if(!live.includes(platform) || !a || a.platform!==platform || a.id!==idOf(platform,pg[platform]) ||
         !a.phone || !a.posting?.on || state?.status!=="posting" ||
         (state.page && state.page!==page) || (state.phone && state.phone!==a.phone))
        fail("Check "+B.PLATFORM_LABEL[platform]+" in Farm and choose the full account group again.",409,"pair");
    }
  }
  return {page,handle,source,waiting:true};
}
/* 23 Dec 2026: a group whose channel a phone runs. Its YouTube is booked like the other phone accounts (or left out
   while it warms up), so there is no Mac route to pin: {phone: true} never reaches a booking. */
function phonePair(pair,rec,all,pg,accounts){
  const bad=t=>fail(t,409,"pair");
  if(!pg||pg.retired||!B.youtubeOnPhone(pg)||pair.phone!==true||pair.handle!==pg.youtube||accounts[0]?.id!==pair.source||
      accounts[0].platform!=="tiktok"||accounts.some(a=>a.page!==pg.id))bad("The accounts in this group changed. Choose the group again.");
  /* 26 Dec 2026: a named niche's own video books its whole group too (TikTok, then Instagram, then its phone YouTube) */
  const apps=accounts.map(a=>a.platform), whole=B.booksWhole(rec.group,pg); /* 2 Jan 2027: + the upload categories */
  if(whole&&!apps.includes("instagram"))bad("Check Instagram in Farm and choose the full account group again.");
  for(const a of accounts){
    const st=accStatus(all.state,a.id);
    if((whole||a.platform==="youtube")&&(!B.livePlatforms(pg).includes(a.platform)||a.id!==idOf(a.platform,pg[a.platform])||
        !a.phone||!a.posting?.on||st?.status!=="posting"||st.phone&&st.phone!==a.phone))
      bad("Check "+B.PLATFORM_LABEL[a.platform]+" in Farm and choose the full account group again.");
  }
  return {page:pg.id,handle:pg.youtube,source:pair.source,phone:true};
}
/* a group whose channel isn't on a phone still takes its Short with it (it holds until the channel is on a phone): an own
   upload needs its 9:16 version all the same, pinned to the take (P.take checks the same hash) */
async function readyShortPair(store,rec,all,accounts,now,pages=null,pair=null){
  pages=pages||await B.readPagesStrict(store);
  const page=pages.find(pg=>pg.id===accounts[0]?.page);
  if(!page || !B.livePlatforms(page).includes("youtube") || B.youtubeOnPhone(page))return null;
  const shortHash=await P.requireShort(store,rec);
  return shortHash?{...(pair||{}),shortHash}:pair;
}
function calendarDate(d,today){
  return typeof d==="string"&&DAY_RE.test(d)&&d>=today&&Number.isFinite(Date.parse(d))&&addDays(d,0)===d;
}
function calendarBlock(all,a,items,d,today){
  const tz=all.settings.timezone,label=B.PLATFORM_LABEL[a.platform];
  const cap=allowedOn(a,accStatus(all.state,a.id),d,today);
  if(!cap)return label+" is not ready to post on this date.";
  return "";
}
// A suggestion is never a reservation. The normal preview and conditional write
// independently recheck the file, caption, exact destinations and phone times.
/* 28 Dec 2026 (Luke: "i don't get told theres a limit, that it gives reccomendations"): when the day already has posts
   for these accounts, a suggestion (never a refusal): how many, and the next day in two weeks with none for any of them */
export function calendarAdvice(all,accounts,items,day,today){
  const tz=all.settings.timezone;
  const on=d=>accounts.map(a=>[a,items.filter(x=>x.account===a.id&&counted(x)&&dayOfItem(x,tz)===d).length]);
  const busy=on(day).filter(([,n])=>n>0);
  if(!busy.length)return {};
  const words=busy.map(([a,n])=>"@"+a.handle+" ("+B.PLATFORM_LABEL[a.platform]+") already has "+n+(n===1?" post":" posts")).join(", ");
  let freeDay="";
  for(let i=1;i<=14&&!freeDay;i++){
    const d=addDays(day,i);
    if(d>=today&&accounts.every(a=>allowedOn(a,accStatus(all.state,a.id),d,today))&&on(d).every(([,n])=>!n))freeDay=d;
  }
  return {advice:words+" that day."+(freeDay?" "+freeDay+" has none, if you'd like to spread them out.":""),freeDay,sameDay:busy.map(([a,n])=>({account:a.id,posts:n}))};
}
function calendarOpenings(all,accounts,requested,now,items){
  const S=all.settings,tz=S.timezone,today=dayOf(now,tz);
  const clock=minuteClock(tz);
  let reason="";
  for(let i=0;i<=30;i++){
    const day=addDays(requested,i);
    const block=accounts.map(a=>calendarBlock(all,a,items,day,today)).filter(Boolean).join(" ");
    if(block){if(!i)reason=block;continue;}
    /* 28 Dec 2026 (HQ audit): a time is offered from 25 minutes on, booked from 15: the first opening no longer
       expires while the review is read */
    const [tt,...later]=accounts.map(a=>freeMinutes(day,a,S.accounts,items,S.windows,tz,now+OFFER_AHEAD_MS,null).sort((a,b)=>a-b));
    // Both apps have distinct accounts. The pair gap also covers same-phone
    // spacing. Sweep both ordered lists just once, keeping the earliest follower.
    const times=[],seen=new Set(),at=later.map(()=>0);
    for(const t of tt){
      const hm=clock.format(t);
      if(seen.has(hm))continue;
      // A repeated clock minute at the autumn change must resolve to the same
      // instant as a typed time. Ordinary posting windows never span the change.
      if(hm<"03:00" && zonedMs(day,hm,tz)!==t)continue;
      let prev=t;
      for(const [k,free] of later.entries()){
        while(at[k]<free.length && free[at[k]]<prev+MIN_GAP_PAIR)at[k]++;
        prev=free[at[k]];
        if(prev===undefined)break;
      }
      if(prev===undefined)break;
      const next=pl=>{const k=accounts.findIndex(a=>a.platform===pl)-1;return k<0?"":clock.format(later[k][at[k]]);};
      times.push([hm,next("instagram"),...(next("youtube")?[next("youtube")]:[])]);
      seen.add(hm);
    }
    if(times.length)return {requested,day,times,reason,...calendarAdvice(all,accounts,items,day,today)};
    if(!i)reason=later.length?"No posting window has space for TikTok and then "+accounts.slice(1).map(a=>B.PLATFORM_LABEL[a.platform]).join(" and ")+" at least 30 minutes later.":"No time is free in the posting windows.";
  }
  return {requested,day:"",times:[],reason};
}
export async function calendarSlots(store,b,now){
  if(typeof b?.kind!=="string" || !b.pair || !Array.isArray(b.accounts) || !b.accounts.length)fail("Choose an account group.");
  const fresh=key=>store.get(key,{type:"json",consistency:"strong"});
  const strong=calendarReader(fresh);
  const [all,pages]=await Promise.all([readAll(strong,true),B.readPagesStrict(strong)]);
  /* 26 Dec 2026: + a named niche's own kind ("niche:<page id>"), from the pages as they are now */
  /* 26 Dec 2026: + a named niche's own kind ("niche:<page id>"), from the pages as they are now. A saved own video
     (edit) of a niche that has since been given a type still asks its own niche's times; the booking checks it again. */
  const own=b.kind.startsWith(B.OWN_KIND_PREFIX)?b.kind.slice(B.OWN_KIND_PREFIX.length):"";
  let kind=P.kindFor(b.kind,pages);
  if(!kind&&own&&calName(b.edit)){
    const rec=await fresh("post/"+b.edit+".json");
    if(rec?.state==="ready"&&B.ownPageOf(rec)===own)kind={key:b.kind,group:B.OWN_GROUP,ownPage:own};
  }
  if(!kind)fail("Choose an account group.");
  if(!calendarDate(b.day,dayOf(now,all.settings.timezone)))fail("Choose a date from today onwards.");
  const accounts=calendarPicks(b,all);
  const pair=await calendarPair(b,kind,all,pages,accounts);
  const pg=pages.find(x=>x.id===pair.page);
  if(!B.mayTake(pg,kind,kind.group,pages))fail("Choose a matching account group.",409,"pair");
  return calendarOpenings(all,accounts,b.day,now,[...all.posts,...all.stories.filter(counted)]);
}
async function calendarInput(store,b,now,doc,hold,scheduler){
  const fresh=key=>store.get(key,{type:"json",consistency:"strong"});
  const strong=calendarReader(fresh,doc);
  const [all,pages,presetRows,shorts,logs]=await Promise.all([
    readAll(strong,true),B.readPagesStrict(strong),fresh(B.PRESETS_KEY),
    readShorts({get:async key=>{
      const v=await fresh(key);
      if(v!=null)calCheck(calRows(v.items).every(r=>r.edit&&r.page));
      return v;
    }},true),
    Promise.all(B.monthsBetween(now-40*86400000,now+3*86400000).map(async m=>
      calRows((await fresh("banks/uploads/"+m+".json"))??[])))
  ]);
  const checkedPresets=calRows(presetRows??[]);
  const presets=await B.readPresets({get:async()=>checkedPresets});
  calCheck(logs.flat().every(x=>x.edit&&x.result));
  const protectedEdits=new Set([...shorts,...logs.flat().filter(x=>x&&x.result==="uploaded")].map(x=>x.edit));
  const day=b.day,edit=b.edit,adding=["add","replace"].includes(b.op);
  const names=new Set([edit,b.other,b.out,...all.posts.filter(p=>p.day===day&&counted(p)).map(p=>p.edit)].filter(calName));
  const records=new Map(await Promise.all([...names].map(async name=>[name,await fresh("post/"+name+".json")])));
  if(hold){
    // P.take changes state and adds taken (and can initialise a legacy preset).
    // Only normalise those fields after checking this is still the exact take.
    const current=records.get(edit),ready=hold.ready;
    calCheck(current?.state==="taken"&&calDigest(current.taken||null)===calDigest(hold.taken));
    const prior={...current,state:"ready"};
    delete prior.taken;
    if(!Object.hasOwn(ready,"presetId"))delete prior.presetId;
    calCheck(calDigest(prior)===calDigest(ready));
    records.set(edit,ready);
  }
  const rec=records.get(edit);
  if(scheduler && (!rec?.own || rec.uploaderId!==scheduler.id || rec.by!==scheduler.name || !rec.libraryCaption))
    fail("Use a video you uploaded through New post with your own login.",403,"forbidden");
  let accounts=null,options={};
  if(adding){
    accounts=calendarPicks(b,all);
    if(hold){
      const page=pages.find(x=>x.id===accounts[0].page);
      const picks=accounts.filter(a=>a.page===accounts[0].page).map(a=>a.platform);
      calCheck(page&&hold.taken.page===page.id&&calDigest(hold.taken.platforms)===
        calDigest(B.livePlatforms(page).filter(pl=>pl==="youtube"&&!B.youtubeOnPhone(page)||picks.includes(pl))));
    }
    options=cleanOptions(b);
    draftSnapshot(rec,b);
    if(b.pair!==undefined){
      if(!rec?.own || !rec.libraryCaption)fail("Choose a video from New post.",409,"pair");
      options.pair=await calendarPair(b,rec,all,pages,accounts);
      if(b.time!==undefined && (typeof b.time!=="string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)))
        fail("Choose a valid posting time.",400,"time");
      if(B.isHers(rec) && b.photoConsent!==true)fail("Confirm permission to share this personal footage.",409,"consent");
      if(b.time)options.time=b.time;
    }
    if(rec?.own){
      const shortPair=await readyShortPair(store,rec,all,accounts,now,pages,options.pair);
      if(shortPair)options.pair=shortPair;
    }
    if(rec?.state!=="ready"||!calFile(rec,edit)||rec.taken)fail("This video is no longer available in the Library.",409,"gone");
    /* 26 Dec 2026: the Library is stored; only a video uploaded in New post is booked */
    if(!rec.own && await B.libraryStored(store))fail("The Library is stored. Upload the video in New post.",409,"stored");
    const group=B.groupOf(rec,presets);
    for(const a of accounts){
      const page=pages.find(p=>p.id===a.page);
      if(!group||!page||!B.mayPost(page,rec)||!B.mayTake(page,rec,group,pages))
        fail("Pick accounts that accept this type of video in Accounts.",409,"locked");
    }
  }
  const lastTags=adding?await H.readLast(store):{};
  return {all,pages,presets,protectedEdits,records,adding,accounts,options,scheduler,lastTags};
}

async function calReview(store,ctx,plan){
  if(!plan.ok)return plan;
  // Compare destinations separately from date, caption and other revision changes.
  // Never send a device identifier to the calendar sheet.
  plan.destinationRev=calDigest([
    plan.changes.map(c=>{
      const a=ctx.all.settings.accounts.find(x=>x.id===c.account);
      return [c.edit,c.account,c.handle,a.page,a.phone];
    }).sort(),
    plan.youtube.map(y=>[y.edit,y.handle]).sort()
  ]);
  const edits=[...new Set(plan.changes.map(c=>c.edit))];
  const complete=await Promise.all(edits.map(e=>P.uploadComplete(store,ctx.records.get(e))));
  return complete.every(Boolean)?plan:refuse(calBlank(),"locked","An uploaded video is incomplete. Check the Library before moving it.");
}

function calendarBuild(ctx,b,now,posts){
  const {all,pages,protectedEdits,records,adding,accounts,options}=ctx;
  const S=all.settings,tz=S.timezone,today=dayOf(now,tz),plan=calBlank();
  const {edit,day,op}=b;
  const reject=(code,t)=>({plan:refuse(plan,code,t)});
  const valid=d=>calendarDate(d,today);
  if(!valid(day))return reject("date","Choose a valid date from today onwards.");
  const byApp=(a,b)=>PHONE_APPS.indexOf(a.platform)-PHONE_APPS.indexOf(b.platform);
  const group=name=>posts.filter(p=>p.edit===name&&p.status!=="cancelled").sort(byApp);
  const title=name=>String(records.get(name)?.title||records.get(name)?.film||name).slice(0,160);
  const account=p=>S.accounts.find(a=>a.id===p.account);
  const label=p=>({edit:p.edit,title:title(p.edit),app:p.platform,account:p.account,handle:account(p).handle});
  const when=p=>({day:dayOfItem(p,tz),at:hmOf(p.at,tz)});
  const names=B.handleNames(S.accounts);
  const pageOf=p=>pages.find(x=>x.id===p.page);
  const active=p=>{
    const a=account(p),pg=pageOf(p),st=accStatus(all.state,p.account),rec=records.get(p.edit);
    return a&&a.enabled&&!a.paused&&!a.trackOnly&&!blocked(a.id)&&a.platform===p.platform&&a.page===p.page&&
      a.phone&&st&&(!st.phone||st.phone===a.phone)&&!BAD_STATES.includes(st.status)&&
      a.id.startsWith(a.platform+":")&&handleOf(a.handle)&&
      S.accounts.filter(x=>x.id===a.id).length===1&&pages.filter(x=>x.id===p.page).length===1&&
      B.livePlatforms(pg).includes(p.platform)&&handleOf(B.shownHandle(pg,p.platform,names))===handleOf(a.handle)&&
      B.mayPost(pg,rec)&&B.mayTake(pg,rec,B.groupOf(rec,ctx.presets),pages);
  };
  const membership=rows=>rows.map(x=>x.account).sort();
  const required=p=>B.required(B.rowOfRecord(records.get(p.edit)),pageOf(p));
  function lockReason(name){
    const rows=group(name);
    if(protectedEdits.has(name))return "This video already has an upload or a YouTube handoff.";
    if(!rows.length)return "This video is no longer scheduled.";
    if(rows.some(p=>!p.id||posts.filter(x=>x.id===p.id).length!==1))return "Check the booking IDs before moving this video.";
    if(new Set(rows.map(p=>p.platform)).size!==rows.length)return "Check duplicate bookings first.";
    const rec=records.get(name);
    if(!calFile(rec,name)||rec.state!=="taken"||!rec.taken)return "This Library copy is no longer waiting for the phone.";
    const owner=rows.find(p=>p.page===rec.taken.page);
    const expected=rec.taken.platforms;
    if(!owner||!Array.isArray(expected)||expected.some(pl=>(FARM_PLATFORMS.includes(pl)||pl==="youtube"&&phoneShort(pageOf(owner),rec))&&
       !rows.some(p=>p.page===owner.page&&p.platform===pl))||
       rows.some(p=>p.page===owner.page&&!expected.includes(p.platform)||
         p.calendarAccounts!==undefined&&calDigest(p.calendarAccounts)!==calDigest(membership(rows))))
      return "Check all linked bookings before moving this video.";
    for(const p of rows){
      const phone=farmItem(all.state,p.id);
      if(!["scheduled","needs_caption"].includes(p.status)||p.postedAt||p.postUrl||p.ranAt||(p.verified&&p.verified!=="pending")||p.postNow||
          phone&&phone.status!=="scheduled")return "This post has already started or needs review.";
      if(!Number.isFinite(p.at)||p.day&&p.day!==dayOf(p.at,tz)||
         phone&&(phone.account!==p.account||phone.postUrl||phone.kind!=="post"||!Number.isFinite(phone.at))||
         Object.values(all.state.schedule||{}).flat().filter(x=>x.id===p.id).length>1)
        return "Check the phone booking and its date before moving this video.";
      if(!p.at||p.at-now<FREEZE_MS||phone&&phone.at-now<FREEZE_MS)return "This post is too close to its scheduled time.";
      if(!active(p))return "Check the account and its phone before moving this video.";
      if(all.commands.some(c=>c.item===p.id&&["cancel","retry","postnow","move"].includes(c.type)))return "Wait for the phone to finish the previous command.";
    }
    return "";
  }
  const moving=adding?accounts.map(a=>({edit,account:a.id,platform:a.platform,page:a.page,
      ...withTags(draftSnapshot(records.get(edit),b),records.get(edit),a.id,ctx.lastTags),by:BY,...(options.coverSec!=null?{coverSec:options.coverSec}:{})})):group(edit);
  if(adding){
    if(!moving.every(active))return reject("locked","Check each selected account and phone first.");
    if(protectedEdits.has(edit)||group(edit).length)return reject("same-edit","This video already has a booking or an upload.");
  }else{
    const reason=lockReason(edit);
    if(reason){plan.locked.push({edit,title:title(edit),app:moving[0]?.platform||"",reason});return reject("locked",reason);}
    if(moving.every(p=>dayOfItem(p,tz)===day))return reject("same-day","Choose a different day for this video.");
  }
  const old=op==="swap"?b.other:b.out;
  const targets=new Set(posts.filter(p=>p.edit!==edit&&counted(p)&&dayOfItem(p,tz)===day&&moving.some(x=>x.account===p.account)).map(p=>p.edit));
  const multi=old==="@day";
  if(multi&&(b.then!=="auto"||targets.size<2||targets.size>6))return reject("changed","Open the day again and check the bookings.");
  const displaced=old&&!multi?group(old):[];
  if(old&&!multi&&(!targets.has(old)||!calName(old)))return reject("changed","That video is no longer on the selected day for these accounts.");
  const dates=new Set(multi?[edit,...targets]:[edit,old].filter(Boolean));
  const fixed=posts.filter(p=>!dates.has(p.edit)||p.status==="cancelled");
  const pool=[...fixed,...all.stories.filter(p=>counted(p))];
  function place(rows,d,existing,preferred=[],early=false){
    const made=[],items=existing.slice();
    let after=0;
    for(const p of rows){
      const a=account(p);
      if(calendarBlock(all,a,items,d,today))return null;
      const prev=preferred.find(x=>x.account===p.account)||p;
      let at=!early&&prev.at?zonedMs(d,hmOf(prev.at,tz),tz):0;
      // Try the previous wall-clock time, then a reproducible early slot.
      if(options.time && rows===moving && p.platform==="tiktok"){
        at=zonedMs(d,options.time,tz);
        if(!at || hmOf(at,tz)!==options.time || !slotOk(at,a,S.accounts,items,S.windows,tz,now,null))return null;
      }else if(!at||at<after||!slotOk(at,a,S.accounts,items,S.windows,tz,now,null))
        at=pickAt(d,a,S.accounts,items,S.windows,tz,now,null,()=>0,after-1);
      if(!at||dayOf(at,tz)!==d)return !early&&made.length?place(rows,d,existing,[],true):null;
      // The take alone only lists apps on the first page. Remember cross-page picks too.
      const timed=options.pair && options.time && rows===moving && p.platform==="tiktok";
      const next={...p,at,day:d,dayOnly:!timed,calendarPlaced:true,calendarAccounts:membership(rows),updatedAt:now};
      made.push(next);items.push(next);after=at+MIN_GAP_PAIR;
    }
    return made;
  }
  function nextAvailable(rows,items){
    for(let i=1;i<=90;i++){
      const result=place(rows,addDays(day,i),items);
      if(result)return result;
    }
    return null;
  }
  // Sometimes yesterday's Instagram and today's TikTok occupy the same day.
  // Present the complete set of moves for approval with no hidden cancels.
  function multiPlan(){
    const base=pool.filter(x=>!targets.has(x.edit));
    const placed=place(moving,day,base);
    if(!placed)return null;
    const later=[];
    for(const name of [...targets].sort((a,b)=>group(a)[0]?.at-group(b)[0]?.at)){
      if(lockReason(name))return null;
      const dest=nextAvailable(group(name),base.concat(placed,later));
      if(!dest)return null;
      later.push(...dest);
    }
    return {placed,later};
  }
  if(!old && !ctx.scheduler){
    for(const name of targets){
      const reason=lockReason(name),rows=group(name);
      if(reason){plan.locked.push({edit:name,title:title(name),app:rows[0]?.platform||"",reason});continue;}
      const rest=pool.filter(x=>x.edit!==name);
      const put=place(moving,day,rest,rows);
      if(!put)continue;
      const auto=nextAvailable(rows,rest.concat(put));
      plan.displaced.push({edit:name,title:title(name),choices:auto?["auto","day"]:["day"],autoDay:auto?.[0]?.day||"",days:[]});
    }
  }else if(old && !multi){
    const reason=lockReason(old);
    if(reason){plan.locked.push({edit:old,title:title(old),app:displaced[0]?.platform||"",reason});return reject("locked",reason);}
  }
  if(op==="swap"&&!old)return reject("other","Choose the video to swap with.");
  const grouped=multi?multiPlan():null;
  const first=multi?grouped?.placed:place(moving,day,pool,displaced);
  if(!first||op==="replace"&&!old){
    if(op==="add" && options.pair && !old)plan.availability=calendarOpenings(all,accounts,day,now,pool);
    if(ctx.scheduler)return reject("occupied","That slot is unavailable. Choose another time or day.");
    if(!old&&!plan.displaced.length&&targets.size>1&&targets.size<=6&&multiPlan())
      plan.displaced.push({edit:"@day",title:[...targets].map(title).join(" + "),choices:["auto"],days:[]});
    if(plan.displaced.length)return {plan:refuse(plan,"occupied","Choose a video to move out of this day.",plan.displaced)};
    if(plan.locked.length)return reject("locked",plan.locked[0].reason);
    if(plan.availability)return reject("pace",plan.availability.reason||"Choose an available TikTok time or let HQ choose.");
    return reject("pace",options.time?"That time is unavailable. Try another minute or let HQ pick a slot.":"No time fits every selected account that day. Check phone spacing (30 minutes) and the warm-up.");
  }
  let rest=grouped?.later||[];
  if(old&&!multi){
    const requested=op==="swap"?dayOfItem(moving[0],tz):b.thenDay;
    if(op!=="swap"&&!["day","auto"].includes(b.then))return reject("choose","Choose where the other video should go.");
    if(op!=="swap"&&b.then==="auto")rest=nextAvailable(displaced,pool.concat(first));
    else{
      if(!valid(requested)||requested===day)return reject("date","Choose a different date for the displaced video.");
      rest=place(displaced,requested,pool.concat(first),op==="swap"?moving:[]);
    }
    if(!rest)return reject("pace","The other video cannot fit. Choose a different date for it.");
  }
  const changed=first.concat(rest);
  for(const p of changed){
    const was=p.id&&posts.find(x=>x.id===p.id);
    plan.changes.push({...label(p),kind:was?"move":"new",from:was?when(was):null,to:when(p)});
    const owner=records.get(p.edit)?.taken?.page||accounts?.[0]?.page;
    if(p.page===owner&&required(p).includes("youtube")&&!B.youtubeOnPhone(pageOf(p))&&!plan.youtube.some(x=>x.edit===p.edit))
      plan.youtube.push({edit:p.edit,title:title(p.edit),handle:pageOf(p).youtube,shown:B.shownHandle(pageOf(p),"youtube",names),follows:p.day});
  }
  if(options.pair?.handle&&!options.pair.phone&&!plan.youtube.some(x=>x.edit===edit&&x.handle===options.pair.handle))
    return reject("pair","The YouTube destination changed. Check this pair before scheduling.");
  /* 26 Dec 2026: a channel not on a phone holds its Short until it is (TikTok and Instagram go out as usual) */
  for(const y of plan.youtube)plan.warnings.push("YouTube @"+(y.shown||y.handle)+" isn't on a phone yet: its Short waits until you add the channel to a phone (Accounts).");
  if(changed.some(p=>!p.caption))plan.warnings.push("A caption is still needed before the phone can post.");
  plan.summary=multi?"Move "+dates.size+" videos and keep their linked accounts together?":old?"Move both videos and keep their linked accounts together?":(adding?"Schedule ":"Move ")+title(edit)+" on "+day+"?";
  plan.ok=true;
  plan.rev=calDigest([op,day,b.then||"",options,tz,plan.changes,changed.map(p=>[
      p.id,p.at,p.page,p.account,account(p).handle,account(p).phone,required(p),pageOf(p).youtube]),
    posts.filter(p=>dates.has(p.edit)),[...dates].map(k=>records.get(k)),plan.youtube]);
  return {plan,changed};
}

/* 15 Dec 2026: several waiting videos moved in one confirmation. Moves only: every video goes through
   calendarBuild in order against the bookings as the earlier moves leave them, so each keeps every
   protection of a single move. One refusal refuses them all; a taken day is never resolved here.
   One write, one combined rev, never a cancel, nothing taken from or returned to the Library. */
export const BATCH_MAX=6;
async function calendarBatch(store,b,now,apply){
  const moves=Array.isArray(b.moves)?b.moves:[];
  if(moves.length<2||moves.length>BATCH_MAX||moves.some(m=>!m||typeof m!=="object"||!calName(m.edit)||typeof m.day!=="string")||
      new Set(moves.map(m=>m.edit)).size!==moves.length)
    return refuse(calBlank(),"request","Choose two to "+BATCH_MAX+" different videos and a day for each.");
  const steps=moves.map(m=>({op:"move",edit:m.edit,day:m.day}));
  async function readBatch(doc){
    const ctx=await calendarInput(store,steps[0],now,doc);
    const names=new Set();
    for(const s of steps){
      names.add(s.edit);
      for(const p of ctx.all.posts)if(p.day===s.day&&counted(p)&&calName(p.edit))names.add(p.edit);
    }
    const missing=[...names].filter(n=>!ctx.records.has(n));
    const extra=await Promise.all(missing.map(async n=>[n,await store.get("post/"+n+".json",{type:"json",consistency:"strong"})]));
    return {...ctx,records:new Map([...ctx.records,...extra])};
  }
  const build=(ctx,posts)=>{
    const title=name=>String(ctx.records.get(name)?.title||ctx.records.get(name)?.film||name).slice(0,160);
    let cur=posts;
    const plan=calBlank(),revs=[];
    for(const s of steps){
      const r=calendarBuild(ctx,s,now,cur);
      if(!r.plan.ok){
        const code=r.plan.refusal?.code||"changed";
        const why=code==="occupied"?"That day is taken for its accounts. Move it on its own to choose what gives way.":r.plan.refusal?.text||"It cannot move there.";
        return {plan:{...refuse(plan,code,title(s.edit)+": "+why),locked:r.plan.locked,failed:s.edit}};
      }
      const by=new Map(r.changed.map(x=>[x.id,x]));
      cur=cur.map(x=>by.get(x.id)||x);
      plan.changes.push(...r.plan.changes);
      plan.youtube.push(...r.plan.youtube);
      for(const w of r.plan.warnings)if(!plan.warnings.includes(w))plan.warnings.push(w);
      revs.push(r.plan.rev);
    }
    plan.ok=true;
    plan.summary="Move "+steps.length+" videos and keep their linked accounts together?";
    plan.rev=calDigest(["batch",steps,revs]);
    return {plan,posts:cur};
  };
  let ctx;
  try{ctx=await readBatch();}
  catch(e){if(e instanceof EditsError)return refuse(calBlank(),e.code||"account",e.message);throw e;}
  const preview=await calReview(store,ctx,build(ctx,ctx.all.posts).plan);
  if(!apply)return preview;
  if(!preview.ok||!preview.rev||preview.rev!==b.rev)return {...preview,stale:true};
  return mutate(store,POSTS,{items:[]},async doc=>{
    let next;
    try{next=await readBatch(doc);}
    catch(e){return calConflict(e);}
    const r=build(next,next.all.posts);
    r.plan=await calReview(store,next,r.plan);
    if(!r.plan.ok||r.plan.rev!==b.rev)return {skip:true,value:{...r.plan,stale:true}};
    return {replace:{...doc,items:r.posts},value:{...r.plan,summary:"Moved "+steps.length+" videos.",applied:true}};
  });
}

function calConflict(e){
  if(!(e instanceof EditsError))throw e;
  return {skip:true,value:{...refuse(calBlank(),e.code||"changed",e.message),stale:true}};
}

// Only the signed-in server session may supply this scope. "add" with an out field
// could displace another booking, so delegated requests accept just the composer fields.
const composerFields=new Set(["op","edit","day","time","pair","accounts","captionVersion","photoConsent","rev"]);
export async function calendar(store,body,now,apply=false,titles={},scheduler=null){
  const b=body&&typeof body==="object"?body:{};
  if(scheduler && (scheduler.scheduleOwn!==true || !scheduler.id || b.op!=="add" ||
      !b.pair || typeof b.pair!=="object" || Array.isArray(b.pair) || Object.keys(b).some(k=>!composerFields.has(k))))
    fail("You can only book your own video with a channel pair through New post.",403,"forbidden");
  if(b.accounts!==undefined&&!["add","replace"].includes(b.op)||b.op==="batch"&&Array.isArray(b.moves)&&b.moves.some(m=>m?.accounts!==undefined))
    return refuse(calBlank(),"request","Move the whole video with all its linked accounts.");
  if(b.op==="batch")return calendarBatch(store,b,now,apply);
  if(!calName(b.edit)||!["move","swap","add","replace"].includes(b.op)||b.out&&b.out!=="@day"&&!calName(b.out)||b.other&&!calName(b.other))
    return refuse(calBlank(),"request","Choose the video and the change to make.");
  let ctx;
  try{ctx=await calendarInput(store,b,now,undefined,undefined,scheduler);}
  catch(e){if(scheduler && e.code==="forbidden")throw e; if(e instanceof EditsError)return refuse(calBlank(),e.code||"account",e.message);throw e;}
  const preview=await calReview(store,ctx,calendarBuild(ctx,b,now,ctx.all.posts).plan);
  if(!apply)return preview;
  if(!preview.ok||!preview.rev||preview.rev!==b.rev)return {...preview,stale:true};
  const page=ctx.accounts?.[0]?.page;
  let taken;
  if(ctx.adding){
    const platforms=ctx.accounts.filter(a=>a.page===page).map(a=>a.platform);
    const result=await P.take(store,{name:b.edit,page,by:BY},now,titles,{platforms,expected:ctx.records.get(b.edit),shortHash:ctx.options.pair?.shortHash});
    taken=result.taken;
  }
  // Optimistic retries are pure. The times in the approved preview must
  // match the current document on EVERY iteration. Never issue a cancel.
  const hold=taken?{taken,ready:ctx.records.get(b.edit)}:null;
  // A read failure before a write or a definite version conflict is reversible.
  // A lost write reply requires reconciliation, even if a later read looks empty.
  let uncertain=false,booked=[];
  const conditional={
    getWithMetadata:(...args)=>store.getWithMetadata(...args),
    setJSON:async(...args)=>{
      uncertain=true;
      const response=await store.setJSON(...args);
      if(response?.modified===false)uncertain=false;
      return response;
    }
  };
  const result=await mutate(conditional,POSTS,{items:[]},async doc=>{
    let current;
    try{current=await calendarInput(store,b,now,doc,hold,scheduler);}
    catch(e){return calConflict(e);}
    const items=current.all.posts;
    const {plan:built,changed}=calendarBuild(current,b,now,items);
    const plan=await calReview(store,current,built);
    if(!plan.ok||plan.rev!==b.rev)return {skip:true,value:{...plan,stale:true}};
    const byId=new Map(changed.filter(x=>x.id).map(x=>[x.id,x]));
    const next=items.map(x=>byId.get(x.id)||x);
    for(const p of changed)if(!p.id){
      const id=newId("s",now+next.length);
      if(next.some(x=>x.id===id))return {skip:true,value:refuse(calBlank(),"conflict","Booking changed. Preview the day again.")};
      next.push({...p,id,createdAt:now});
    }
    const summary=plan.changes.some(x=>x.kind==="new")?"Scheduled for "+b.day+".":"Moved to "+b.day+".";
    booked=changed.filter(x=>!x.id);
    return {replace:{...doc,items:next},value:{...plan,summary,applied:true}};
  }).catch(e=>{
    if(!taken||uncertain)throw e;
    return {...refuse(calBlank(),"changed","Could not confirm the booking. Check the calendar and try again."),stale:true};
  });
  // Release only our own reservation on a definite conflict. An ambiguous
  // network reply must never put an already booked file back on the shelf.
  if(taken&&!result.applied){
    // A competing booking or handoff must keep its file. If evidence is
    // incomplete, hold for review instead of advertising it as available.
    try{
      const latest=await calendarInput(store,{edit:b.edit,day:b.day,op:"move"},now,undefined,hold);
      if(!await P.uploadComplete(store,hold.ready)||latest.protectedEdits.has(b.edit)||latest.all.posts.some(p=>p.edit===b.edit&&p.status!=="cancelled"))
        return {...refuse(calBlank(),"held","Check this Library booking and its handoffs before retrying."),stale:true};
      await P.putBack(store,{name:b.edit},now,{expectedTake:taken});
    }catch{
      return {...refuse(calBlank(),"held","Check the Library and calendar before retrying. The return could not be verified."),stale:true};
    }
    // putBack changes the Library history included in the revision.
    if(result.ok)return {...await calendar(store,b,now,false,titles,scheduler),stale:true};
  }
  if(result.applied)await H.remember(store,tagSets(booked),now).catch(()=>{});
  return result;
}

/* ---------- captions (contract §0): Codex on the Mac writes them, HQ keeps them ---------- */
export function captionEditable(p, now) {
  if (isReviewed(p) || !WAITING.includes(p.status)) return false;
  return !(p.at && p.at - now < FREEZE_MS);
}
/* for the Mac's poll: post items waiting for a caption (a failed try is asked again after 10 minutes) */
export async function waitingCaptions(store, now, max = 10) {
  const items = list(await store.get(POSTS, { type: "json" }).catch(() => null));
  const want = items.filter((p) => p.status === "needs_caption" && !p.nowPending && !(p.captionErrorAt && now - p.captionErrorAt < CAPTION_RETRY_MS)).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, max);
  if (!want.length) return [];
  const [pages, hn] = await Promise.all([B.readPages(store), B.readHandleNames(store)]);
  const out = [];
  for (const p of want) {
    const [rec, d] = await Promise.all([store.get("post/" + p.edit + ".json", { type: "json" }).catch(() => null), store.get("decision/" + p.edit + ".json", { type: "json" }).catch(() => null)]);
    const pg = pages.find((x) => x.id === p.page);
    const avoid = items.filter((x) => x.account === p.account && x.caption && x.id !== p.id).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 10).map((x) => H.stripHashtags(x.caption)).filter(Boolean);
    /* 29 Dec 2026: Codex writes the description only; Luke types the hashtags (hashtags: false) */
    out.push({ item: p.id, platform: p.platform, account: p.account, edit: p.edit, hashtags: false,
      recipe: { song: (rec && rec.song) || "", film: (rec && rec.film) || "", style: (rec && (rec.group || rec.line)) || "", vibe: (rec && rec.tone) || (d && d.vibe) || "", lang: (d && d.lang) || (rec && rec.lang) || "" },
      niche: pg ? B.shownName(pg, hn) : "", avoid });
  }
  return out;
}
/* 11 Dec 2026 (Luke: "remvoe the story blocks hashtag from everything that should never be added" / "it still has all
   the story boocks hashtags why"): no caption ever names a stock library, whoever wrote it (the worker, Luke, a phone) */
export { stripStock };
/* POST captions/answer (worker key) {item, caption} | {item, error} */
export async function captionAnswer(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item);
  /* 29 Dec 2026: whatever hashtags the writer still adds are taken out: they come from Luke only */
  const raw = str(b.caption, 2200), caption = stripStock(H.stripHashtags(raw));
  /* an answer that was only hashtags is a failed try (asked again after CAPTION_RETRY_MS), never a refusal the Mac
     would repeat on every poll */
  const error = str(b.error, 200) || (!caption && raw.trim() ? "Wrote only hashtags, no description." : "");
  if (!caption && !error) fail("A caption or an error, please.");
  return mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it || it.status !== "needs_caption") fail("That post doesn't need a caption any more.", 409, "gone");
    if (it.nowPending || (isReviewed(it) && (it.nowContent !== nowContent(it) || it.caption)))
      fail("This booking changed. Wait for the next caption request.",409,"changed");
    if (caption) { it.caption = caption; it.captionBy = b.provider==="codex"?"Codex":"Claude"; it.status = "scheduled"; delete it.captionError; delete it.captionErrorAt; }
    else { it.captionError = error; it.captionErrorAt = now; }
    if (isReviewed(it)) it.nowContent = nowContent(it);
    it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, status: it.status } };
  });
}
/* POST farm/caption {item, caption} (Luke edits it) · POST farm/caption/new {item} (ask Codex again) */
export async function editCaption(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item), caption = stripStock(str(b.caption, 2200));
  if (!caption) fail("Write a caption, or press New caption.");
  const tags = b.hashtags === undefined ? undefined : H.cleanHashtags(b.hashtags);
  const out = await mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it) fail("That post isn't on the schedule.", 404);
    if (!captionEditable(it, now)) fail("Its caption is fixed now: it posts in under 10 minutes, or it already went.", 409, "frozen");
    it.caption = caption; it.captionBy = by || "you"; delete it.captionSource; delete it.captionVersion; if (it.status === "needs_caption") it.status = "scheduled"; delete it.captionError; delete it.captionErrorAt; it.updatedAt = now;
    if (tags !== undefined) { if (tags) it.hashtags = tags; else delete it.hashtags; }
    fitsOrFail(it);
    return { replace: { items }, value: { ok: true, item: id, caption, hashtags: it.hashtags || "", ...sentOf(it), status: it.status, account: it.account } };
  });
  if (tags) await H.remember(store, { [out.account]: tags }, now).catch(() => {});
  delete out.account;
  return out;
}
/* POST farm/hashtags {item, hashtags} (29 Dec 2026): Luke's hashtags for one scheduled post, editable while its caption
   is ("" = none on this post). The farm types the description, a blank line, then these. */
export async function editHashtags(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item), tags = H.cleanHashtags(b.hashtags == null ? "" : b.hashtags);
  const out = await mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it) fail("That post isn't on the schedule.", 404);
    if (!captionEditable(it, now)) fail("Its hashtags are fixed now: it posts in under 10 minutes, or it already went.", 409, "frozen");
    if ((it.hashtags || "") === tags) return { skip: true, value: { ok: true, item: id, hashtags: tags, ...sentOf(it), status: it.status, account: it.account } };
    if (tags) it.hashtags = tags; else delete it.hashtags;
    fitsOrFail(it);
    it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, hashtags: tags, ...sentOf(it), status: it.status, account: it.account } };
  });
  if (tags) await H.remember(store, { [out.account]: tags }, now).catch(() => {});
  delete out.account;
  return out;
}
/* GET farm/hashtags -> {accounts: {id: "#a #b"}} each account's last hashtags (New post starts with them) */
export async function lastHashtags(store) {
  return { ok: true, accounts: await H.readLast(store) };
}
export async function newCaption(store, body, now) {
  const id = okItem(body && body.item);
  return mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it) fail("That post isn't on the schedule.", 404);
    if (!captionEditable(it, now)) fail("Its caption is fixed now: it posts in under 10 minutes, or it already went.", 409, "frozen");
    it.caption = ""; it.status = "needs_caption"; delete it.captionSource; delete it.captionVersion; delete it.captionBy; delete it.captionError; delete it.captionErrorAt; it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, status: it.status } };
  });
}

/* ---------- Pamba round 2 (8 Dec 2026; contract "§ Pamba round 2"). Luke: "ok build all that now just no the ai
   avatar or comments we don't need that go". Edit profile, stories, the follow list, archive / delete from the phone,
   post options, the daily summary. Every change is done on the phone, in the real app, by farm-link; HQ keeps the
   intent and the rules, and shows what the phone reports. ---------- */
const DAY_MS = 86400000;
const PHOTO_RE = /^p[a-z0-9]{8,20}$/;
const USER_RE = { tiktok: /^[a-z0-9._]{2,24}$/, instagram: /^[a-z0-9._]{1,30}$/ };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const chars = (s) => [...String(s || "")].length;
/* text that keeps its line breaks (a bio, a first comment) */
const text = (v, n) => [...String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim()].slice(0, n).join("");
const platLabel = (p) => B.PLATFORM_LABEL[p] || p;
const accountOf = (all, id) => {
  if (!ID_RE.test(String(id || ""))) fail("Which account?");
  if (blocked(id)) fail(accLabel(id) + " is never run by the farm.", 403, "blocked");
  const a = all.settings.accounts.find((x) => x.id === id);
  if (!a) fail("That account isn't on the farm.", 404);
  return a;
};

/* the post options: a cover frame (seconds into the video) and a first comment the phone posts right after */
function cleanOptions(b) {
  const out = {};
  if (b.coverSec === null || b.coverSec === "") out.coverSec = null;
  else if (b.coverSec !== undefined) {
    const x = Number(b.coverSec);
    if (!Number.isFinite(x) || x < 0 || x > 600) fail("The cover frame is a number of seconds into the video, like 2.5.");
    out.coverSec = Math.round(x * 10) / 10;
  }
  if (b.firstComment !== undefined) {
    if (text(b.firstComment, 2200)) fail("Automatic comments are disabled.",409,"comments_disabled");
    out.firstComment = "";
  }
  return out;
}
/* POST farm/options {item, coverSec?, firstComment?} (until 10 minutes before, like the caption) */
export async function setOptions(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item), o = cleanOptions(b);
  return mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it) fail("That post isn't on the schedule.", 404);
    if (!captionEditable(it, now)) fail("Its options are fixed now: it posts in under 10 minutes, or it already went.", 409, "frozen");
    const max = COMMENT_MAX[it.platform] || 150;
    if (o.firstComment && chars(o.firstComment) > max) fail("A first comment on " + platLabel(it.platform) + " is at most " + max + " characters.");
    if ("coverSec" in o) { if (o.coverSec == null) delete it.coverSec; else it.coverSec = o.coverSec; }
    if (o.firstComment !== undefined) { if (o.firstComment) it.firstComment = o.firstComment; else delete it.firstComment; }
    it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, coverSec: it.coverSec == null ? null : it.coverSec, firstComment: it.firstComment || "" } };
  });
}

/* ---- Edit profile ---- */
function entryIn(d, id) {
  d.accounts = d.accounts && typeof d.accounts === "object" ? d.accounts : {};
  const e = d.accounts[id] && typeof d.accounts[id] === "object" ? d.accounts[id] : {};
  e.current = e.current && typeof e.current === "object" ? e.current : {};
  e.last = e.last && typeof e.last === "object" ? e.last : {};
  e.requests = Array.isArray(e.requests) ? e.requests : [];
  d.accounts[id] = e;
  return e;
}
function profEntry(doc, id) { return entryIn(JSON.parse(JSON.stringify(doc && typeof doc === "object" ? doc : {})), id); }
const pendingField = (pe, k) => pe.requests.some((r) => r.fields && r.fields[k] && r.fields[k].status === "requested");
const BLOCKS_PROFILE = ["signed_out", "banned", "wrong_account"];
/* what may change now, and when a locked field opens (name 7 days, username 30 days, from the last APPLIED change;
   a link once the account is 7 days on the farm and, on TikTok, has 1,000 followers) */
export function profileRules(row, pe, now, tz) {
  const r = {};
  const when = (t) => dayOf(t, tz);
  if (BLOCKS_PROFILE.includes(row.status)) {
    const why = (NEEDS[row.status] ? NEEDS[row.status](row).split(":")[0] : "A problem on the phone") + ": profile changes wait until it's fixed.";
    for (const k of PROFILE_FIELDS) r[k] = { open: false, why };
    return r;
  }
  const cool = (k, days, word) => {
    const t = pe.last[k];
    if (t && t + days * DAY_MS > now) { const at = t + days * DAY_MS; return { open: false, opensAt: at, why: platLabel(row.platform) + " lets the " + word + " change once every " + days + " days: next on " + when(at) + "." }; }
    return { open: true };
  };
  r.name = cool("name", NAME_DAYS, "name");
  r.username = cool("username", USERNAME_DAYS, "username");
  r.bio = { open: true, max: BIO_MAX[row.platform] || 150 };
  r.photo = { open: true };
  const days = row.daysOnFarm || 0;
  if (days < LINK_DAYS) r.link = { open: false, opensAt: now + (LINK_DAYS - days) * DAY_MS, why: "A link can be added once the account has been on the farm 7 days (" + days + " so far): from " + when(now + (LINK_DAYS - days) * DAY_MS) + "." };
  else if (row.platform === "tiktok" && row.followers == null) r.link = { open: false, why: "TikTok needs 1,000 followers for a link, and the phone hasn't read the followers yet." };
  else if (row.platform === "tiktok" && row.followers < LINK_FOLLOWERS) r.link = { open: false, why: "TikTok needs 1,000 followers for a link: it has " + row.followers + "." };
  else r.link = { open: true };
  for (const k of PROFILE_FIELDS) if (pendingField(pe, k)) r[k].pending = true;
  return r;
}
export function profileView(row, pe, now, tz) {
  return { current: { ...pe.current, username: row.handle }, switches: row.switches, rules: profileRules(row, pe, now, tz),
    limits: { name: NAME_MAX[row.platform] || 30, bio: BIO_MAX[row.platform] || 150, link: 200 }, last: pe.last, requests: pe.requests.slice(0, 10) };
}
/* POST farm/profile/photo {account, image_base64} -> {ok, photo: {id, sha256, size, type}} (JPEG or PNG, <= 3 MB) */
export async function putPhoto(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const all = await readAll(store);
  const a = accountOf(all, String(b.account || ""));
  const raw = String(b.image_base64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (!raw) fail("Pick a picture.");
  if (raw.length > Math.ceil(PHOTO_MAX / 3) * 4 + 8) fail("The picture is over 3 MB.", 413);
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length < 100 || bytes.length > PHOTO_MAX) fail("The picture is over 3 MB, or empty.", 413);
  const type = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? "image/jpeg" : bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? "image/png" : "";
  if (!type) fail("A JPEG or PNG, please.");
  const id = newId("p", now), photo = { id, sha256: sha(bytes), size: bytes.length, type };
  await store.set(photoBin(id), bytes);
  const gone = [];
  await mutate(store, PHOTOS, { items: [] }, (doc) => {
    const cur = [{ ...photo, account: a.id, at: now }].concat(list(doc).filter((x) => x.id !== id));
    const keep = cur.filter((x) => x.at > now - 30 * DAY_MS).slice(0, 200);
    for (const x of cur) if (keep.indexOf(x) < 0) gone.push(x.id);
    return { replace: { items: keep } };
  });
  for (const g of gone.slice(0, 50)) await store.delete(photoBin(g)).catch(() => {});
  return { ok: true, photo };
}
/* GET farm/profile-photo/<id> (worker key) and farm/photo/<id> (Luke): the bytes and their type */
export async function photo(store, id) {
  if (!PHOTO_RE.test(String(id || ""))) return null;
  const meta = list(await store.get(PHOTOS, { type: "json" }).catch(() => null)).find((x) => x.id === id);
  if (!meta) return null;
  const ab = await store.get(photoBin(id), { type: "arrayBuffer" }).catch(() => null);
  return ab ? { bytes: new Uint8Array(ab), type: meta.type } : null;
}
/* POST farm/profile {account, fields: {name?, username?, bio?, link?, photo? (id)}, switches?: {blockAiComments?, autoAppeal?}}
   -> ONE profile command for the phone (an earlier one it hasn't picked up yet is replaced) */
export async function saveProfile(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const all = await readAll(store);
  all.now = now;
  const a = accountOf(all, String(b.account || ""));
  const row = accountRow(a, all, {}, []);
  const tz = all.settings.timezone;
  const pe = profEntry(await store.get(PROFILES, { type: "json" }).catch(() => null), a.id);
  const rules = profileRules(row, pe, now, tz);
  const f = b.fields && typeof b.fields === "object" ? b.fields : {};
  const fields = {}, want = (k) => { if (!rules[k].open) fail(rules[k].why, 409, "locked"); };
  if (f.name !== undefined) {
    const v = str(f.name, 200);
    if (!v) fail("Write a name.");
    if (chars(v) > NAME_MAX[a.platform]) fail("A " + platLabel(a.platform) + " name is at most " + NAME_MAX[a.platform] + " characters.");
    if (v !== pe.current.name) { want("name"); fields.name = v; }
  }
  if (f.username !== undefined) {
    const v = handleOf(f.username);
    if (!USER_RE[a.platform].test(v) || /^\.|\.$|\.\./.test(v)) fail("A " + platLabel(a.platform) + " username is letters, numbers, dots and underscores" + (a.platform === "tiktok" ? ", 2 to 24 of them." : ", up to 30."));
    if (blocked(idOf(a.platform, v))) fail("@" + v + " is never run by the farm.", 403, "blocked");
    if (all.settings.accounts.some((x) => x.id !== a.id && x.platform === a.platform && x.handle === v)) fail("Another farm account is @" + v + ".");
    if (v !== a.handle) { want("username"); fields.username = v; }
  }
  if (f.bio !== undefined) {
    const v = text(f.bio, 1000);
    if (chars(v) > BIO_MAX[a.platform]) fail("A " + platLabel(a.platform) + " bio is at most " + BIO_MAX[a.platform] + " characters.");
    if (v !== (pe.current.bio || "")) fields.bio = v;
  }
  if (f.link !== undefined) {
    let v = str(f.link, 300);
    if (v && !/^https?:\/\//i.test(v)) v = "https://" + v;
    if (v && (v.length > 200 || !/^https?:\/\/[^\s/]+\.[^\s/]{2,}(\/\S*)?$/i.test(v))) fail("That isn't a web link, like https://badscandal.com.");
    if (v !== (pe.current.link || "")) { if (v) want("link"); fields.link = v; }
  }
  if (f.photo !== undefined && f.photo !== null && f.photo !== "") {
    const id = String(f.photo);
    const p = PHOTO_RE.test(id) && list(await store.get(PHOTOS, { type: "json" }).catch(() => null)).find((x) => x.id === id && x.account === a.id);
    if (!p) fail("Upload the picture again.");
    fields.photo = { id: p.id, sha256: p.sha256, size: p.size };
  }
  const sw = b.switches && typeof b.switches === "object" ? b.switches : {}, switches = {};
  if (typeof sw.blockAiComments === "boolean" && sw.blockAiComments !== a.switches.blockAiComments) {
    if (a.platform !== "tiktok") fail("Block AI comments is a TikTok setting.");
    switches.blockAiComments = sw.blockAiComments;
  }
  if (typeof sw.autoAppeal === "boolean" && sw.autoAppeal !== a.switches.autoAppeal) switches.autoAppeal = sw.autoAppeal;
  if (Object.keys(fields).length && BLOCKS_PROFILE.includes(row.status)) fail(rules.name.why, 409, "state");
  if (!Object.keys(fields).length && !Object.keys(switches).length) fail("Nothing changed.");
  const cmd = { id: newId("c", now), created: now, type: "profile", account: a.id, fields, ...(Object.keys(switches).length ? { switches } : {}) };
  const replaced = [];
  await mutate(store, COMMANDS, { items: [] }, (doc) => {
    const items = list(doc);
    replaced.length = 0;
    for (const c of items) if (c.type === "profile" && c.account === a.id) replaced.push(c.id);
    return { replace: { items: items.filter((c) => !(c.type === "profile" && c.account === a.id)).concat([cmd]).slice(-500) } };
  });
  if (Object.keys(switches).length) await changeSettings(store, (doc) => { const x = doc.accounts.find((y) => y.id === a.id); if (x) x.switches = { ...x.switches, ...switches }; });
  await mutate(store, PROFILES, { accounts: {} }, (doc) => {
    const d = doc && typeof doc === "object" ? doc : { accounts: {} }, e = entryIn(d, a.id);
    for (const r of e.requests) if (replaced.includes(r.id)) for (const v of Object.values(r.fields || {})) if (v.status === "requested") v.status = "replaced";
    const rf = {};
    for (const [k, v] of Object.entries(fields)) rf[k] = { after: k === "photo" ? v.id : v, before: k === "username" ? a.handle : k === "photo" ? e.current.photo || "" : e.current[k] == null ? null : e.current[k], status: "requested" };
    e.requests.unshift({ id: cmd.id, at: now, by: by || "", fields: rf, ...(Object.keys(switches).length ? { switches } : {}) });
    e.requests = e.requests.slice(0, 20);
    return { replace: d };
  });
  return { ok: true, command: cmd.id, fields: Object.keys(fields), switches, replaced: replaced.length };
}

/* ---- the follow list: the phone follows at most 1 a day, only from warm-up day 8 ----
   19 Dec 2026: optional. Follows no longer need it (the account's follow setting, above); it stays for accounts named
   by hand. Saving it no longer flips the account's follows on or off: that is the switch in Settings. ---- */
export function parseHandles(v) {
  const parts = (Array.isArray(v) ? v.join("\n") : String(v == null ? "" : v)).split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 200);
  const ok = [], bad = [];
  for (const p of parts) {
    const m = /(?:tiktok\.com\/@|instagram\.com\/)([A-Za-z0-9._]+)/i.exec(p);
    const h = handleOf(m ? m[1] : p);
    if (HANDLE_RE.test(h) && !/^\./.test(h)) { if (!ok.includes(h)) ok.push(h); } else bad.push(str(p, 60));
  }
  return { ok, bad };
}
function followEntry(doc, id) {
  const e = doc && doc.accounts && doc.accounts[id];
  return { items: e && Array.isArray(e.items) ? e.items : [], savedAt: (e && e.savedAt) || 0 };
}
export function followView(row, e, tz, now) {
  const today = dayOf(now, tz);
  const warm = row.status === "warming" || row.status === "needs_setup";
  const fs = cleanFollow(row.follow);
  const left = warm ? Math.max(0, fs.fromDay - (row.warmDay || 0)) : 0;
  return { items: e.items, waiting: e.items.filter((x) => x.status === "waiting").length, done: e.items.filter((x) => x.status === "done").length,
    failed: e.items.filter((x) => x.status === "failed").length, startsDay: addDays(today, left), started: !left && !row.trackOnly, on: fs.on && !row.trackOnly, perWeek: fs.perWeek, fromDay: fs.fromDay, savedAt: e.savedAt };
}
/* POST farm/follow {account, handles: "one per line" | [..]} -> the waiting list is replaced (follow_list command) */
export async function saveFollows(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const all = await readAll(store);
  const a = accountOf(all, String(b.account || ""));
  if (a.trackOnly) fail("Track only: the phone doesn't follow anyone from this account.", 409, "track_only");
  const { ok, bad } = parseHandles(b.handles);
  const list0 = ok.filter((h) => h !== a.handle);
  if (!list0.length && bad.length) fail("Those don't look like accounts: " + bad.slice(0, 3).join(", ") + ". One @username or profile link per line.");
  if (list0.length > FOLLOW_MAX) fail("At most " + FOLLOW_MAX + " accounts wait at a time (" + list0.length + " given).");
  const out = await mutate(store, FOLLOWS, { accounts: {} }, (doc) => {
    const d = doc && typeof doc === "object" ? doc : { accounts: {} };
    d.accounts = d.accounts && typeof d.accounts === "object" ? d.accounts : {};
    const old = followEntry(d, a.id).items;
    const done = new Set(old.filter((x) => x.status === "done").map((x) => x.handle));
    const waiting = list0.filter((h) => !done.has(h));
    d.accounts[a.id] = { items: waiting.map((h) => ({ handle: h, status: "waiting", addedAt: now })).concat(old.filter((x) => x.status !== "waiting")).slice(0, 150), savedAt: now };
    return { replace: d, value: { waiting, already: list0.length - waiting.length } };
  });
  const cmd = { id: newId("c", now), created: now, type: "follow_list", account: a.id, handles: out.waiting };
  await mutate(store, COMMANDS, { items: [] }, (doc) => ({ replace: { items: list(doc).filter((c) => !(c.type === "follow_list" && c.account === a.id)).concat([cmd]).slice(-500) } }));
  return { ok: true, waiting: out.waiting.length, already: out.already, skipped: bad };
}

/* ---- archive / delete a post from the phone ---- */
/* POST farm/remove {item, type: archive|delete} (after the person's "Yes") -> an archive / delete command */
export async function removePost(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item), type = b.type === "archive" || b.type === "delete" ? b.type : fail("Archive or delete?");
  const it = await mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), x = items.find((y) => y.id === id);
    if (!x) fail("That post isn't on the schedule.", 404);
    if (!["posted", "verified"].includes(x.status)) fail("Only a posted video can be archived or deleted.", 409, "state");
    if (x.removed) fail("It is already " + (x.removed === "archive" ? "archived" : "deleted") + ".", 409, "done");
    if (x.removal && x.removal.status === "requested") fail("The phone is already on it.", 409, "pending");
    x.removal = { type, status: "requested", at: now, by: by || "" }; x.updatedAt = now;
    return { replace: { items }, value: { ...x } };
  });
  const cmd = await command(store, { type, account: it.account, item: id, postUrl: it.postUrl || "", caption: H.farmCaption(it, stripStock), postedAt: it.postedAt || 0 }, now);
  return { ok: true, item: id, type, command: cmd.id };
}

/* ---- stories: one picture or video (<= 60 s), now or at a time ---- */
/* POST farm/story/begin {account, size, sha256, type, seconds?} -> {ok, file, chunk, chunks} */
export async function storyBegin(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const all = await readAll(store);
  const a = accountOf(all, String(b.account || ""));
  if (a.trackOnly) fail("Track only: nothing is posted on this account.", 409, "track_only");
  const size = Number(b.size), type = String(b.type || ""), hash = String(b.sha256 || "").toLowerCase();
  if (!STORY_TYPES.includes(type)) fail("A story is one JPEG or PNG picture, or one MP4 or MOV video.");
  if (!Number.isInteger(size) || size < 100) fail("That file is empty.");
  if (size > STORY_MAX) fail("A story file is at most 100 MB.", 413);
  if (!/^[0-9a-f]{64}$/.test(hash)) fail("The file's check (sha256) is missing.");
  const video = type.startsWith("video/");
  const seconds = video ? Number(b.seconds) : 0;
  if (video && !(seconds > 0)) fail("How long is the video?");
  if (video && seconds > STORY_SECONDS + 0.5) fail("A story video is at most 60 seconds (this one is " + Math.round(seconds) + ").");
  const id = newId("f", now), chunks = Math.ceil(size / STORY_CHUNK);
  await store.setJSON(storyFile(id), { id, account: a.id, size, sha256: hash, type, seconds: Math.round(seconds * 10) / 10, chunks, at: now });
  return { ok: true, file: id, chunk: STORY_CHUNK, chunks };
}
/* POST farm/story/chunk?file=&i= (raw bytes, x-chunk-sha256) */
export async function storyChunk(store, file, i, bytes, given) {
  if (!FILE_RE.test(String(file || ""))) fail("Which file?");
  const rec = await store.get(storyFile(file), { type: "json" }).catch(() => null);
  if (!rec) fail("Start the upload again.", 404);
  const n = Number(i);
  if (!Number.isInteger(n) || n < 0 || n >= rec.chunks) fail("Which piece?");
  const len = n < rec.chunks - 1 ? STORY_CHUNK : rec.size - STORY_CHUNK * (rec.chunks - 1);
  if (bytes.length !== len) fail("That piece is the wrong size.");
  if (!/^[0-9a-f]{64}$/.test(String(given || "")) || sha(bytes) !== given) fail("That piece didn't arrive whole: send it again.");
  await store.set(storyPart(file, n), bytes);
  return { ok: true, i: n };
}
/* POST farm/story {account, file, now: true | day + time | at} -> the story item (status scheduled, handed to the farm) */
export async function storyCreate(store, body, now, by, rand) {
  const b = body && typeof body === "object" ? body : {};
  const all = await readAll(store);
  const a = accountOf(all, String(b.account || ""));
  if (a.trackOnly) fail("Track only: nothing is posted on this account.", 409, "track_only");
  const file = String(b.file || "");
  const rec = FILE_RE.test(file) ? await store.get(storyFile(file), { type: "json" }).catch(() => null) : null;
  if (!rec || rec.account !== a.id) fail("Upload the file again.", 404);
  const tz = all.settings.timezone;
  let at = 0;
  if (b.now === true) at = now + 2 * 60000;
  else {
    if (b.time != null) { if (!DAY_RE.test(String(b.day || "")) || !HM_RE.test(String(b.time))) fail("Pick a day and a time."); at = zonedMs(String(b.day), String(b.time), tz); }
    else at = ms(b.at, now);
    if (!at || at < now + 60000) fail("Pick a time in the future.");
    if (at > now + 30 * DAY_MS) fail("Up to 30 days ahead.");
    if (hmOf(at, tz) > LAST_HM) fail("Nothing posts after 23:40.", 409, "late");
  }
  /* the whole file, checked once */
  const h = createHash("sha256");
  for (let i = 0; i < rec.chunks; i++) {
    const ab = await store.get(storyPart(file, i), { type: "arrayBuffer" }).catch(() => null);
    if (!ab) fail("The file didn't arrive whole: send it again.", 409, "incomplete");
    h.update(new Uint8Array(ab));
  }
  if (h.digest("hex") !== rec.sha256) fail("The file didn't arrive whole: send it again.", 409, "incomplete");
  const item = { id: newId("s", now, rand), kind: "story", account: a.id, platform: a.platform, file, name: "story-" + file, type: rec.type, size: rec.size, sha256: rec.sha256,
    chunks: rec.chunks, seconds: rec.seconds || 0, at, status: "scheduled", createdAt: now, by: by || "" };
  await mutate(store, STORIES, { items: [] }, (doc) => ({ replace: { items: list(doc).concat([item]).slice(-300) } }));
  return { ok: true, item };
}

/* 29 Dec 2026 (Luke renamed @good_scandal, @badscandalfans and movieeditsguru to @movieeditguru on the phone itself):
   farm-link's sync says renamed {from, to} for an account; HQ's handle follows it ONCE, the same effect as an applied
   username change (applyActivity). The id stays (it keys posts, history and settings). Only while the stored handle is
   still `from` (so a sync repeating it changes nothing, and a later rename made in HQ wins); never a blocked account or a
   blocked new handle; never a handle another account on the same app already has. -> the ids changed */
export async function applyRenames(store, accs) {
  const want = (accs || []).filter((a) => a && a.renamed && !blocked(a.id));
  if (!want.length) return [];
  /* every sync repeats the record: the settings are written only when one still applies */
  const cur = await readSettings(store, true);
  if (!want.some((r) => cur.accounts.some((a) => a.id === r.id && handleOf(a.handle) === r.renamed.from))) return [];
  const changed = [];
  await changeSettings(store, (doc) => {
    changed.length = 0;
    for (const r of want) {
      const a = doc.accounts.find((x) => x.id === r.id), { from, to } = r.renamed;
      if (!a || handleOf(a.handle) !== from || blocked(idOf(a.platform, to))) continue;
      if (doc.accounts.some((x) => x !== a && x.platform === a.platform && handleOf(x.handle) === to)) continue;
      a.handle = to;
      changed.push(a.id);
    }
  });
  return changed;
}

/* ---- what the phone's new activity means for HQ's records ---- */
async function applyActivity(store, added, now) {
  const prof = added.filter((x) => x.kind === "profile").sort((x, y) => x.at - y.at);
  const fol = added.filter((x) => x.kind === "follow" && x.handle);
  const rem = added.filter((x) => (x.kind === "archive" || x.kind === "delete") && x.item);
  const sto = added.filter((x) => x.kind === "story" && x.item);
  if (prof.length) {
    const renames = [];
    await mutate(store, PROFILES, { accounts: {} }, (doc) => {
      const d = doc && typeof doc === "object" ? doc : { accounts: {} };
      renames.length = 0;
      for (const x of prof) {
        const e = entryIn(d, x.account);
        const req = (x.command && e.requests.find((r) => r.id === x.command)) || null;
        for (const [k, v] of Object.entries(x.fields || {})) {
          const rf = req && req.fields && req.fields[k];
          if (rf) {
            rf.status = v.status; rf.at = x.at;
            if (k !== "photo") { if (v.before != null) rf.before = v.before; if (v.after != null) rf.after = v.after; }
            if (v.why) rf.why = v.why; else delete rf.why;
          }
          if (v.status !== "applied") continue;
          e.last[k] = x.at;
          const after = k === "photo" ? (rf ? rf.after : undefined) : v.after != null ? v.after : rf ? rf.after : undefined;
          if (after !== undefined) e.current[k] = after;
          if (k === "username" && after) renames.push({ id: x.account, handle: handleOf(after) });
        }
        if (req) { req.shots = (req.shots || []).concat(x.shots || []).slice(0, 30); req.doneAt = x.at; }
      }
      return { replace: d };
    });
    /* the id stays (it is the key everywhere); the account's handle is the new username from now on */
    for (const r of renames) {
      if (!HANDLE_RE.test(r.handle) || blocked(idOf(String(r.id).split(":")[0], r.handle))) continue;
      await changeSettings(store, (doc) => { const a = doc.accounts.find((y) => y.id === r.id); if (a) a.handle = r.handle; }).catch(() => {});
    }
  }
  if (fol.length) {
    await mutate(store, FOLLOWS, { accounts: {} }, (doc) => {
      const d = doc && typeof doc === "object" ? doc : { accounts: {} };
      d.accounts = d.accounts && typeof d.accounts === "object" ? d.accounts : {};
      for (const x of fol) {
        const e = d.accounts[x.account] = followEntry(d, x.account);
        let it = e.items.find((y) => y.handle === x.handle && y.status === "waiting") || e.items.find((y) => y.handle === x.handle);
        if (!it) { it = { handle: x.handle }; e.items.unshift(it); }
        it.status = x.status === "completed" ? "done" : "failed"; it.at = x.at;
        if (it.status === "failed" && x.text) it.why = x.text; else delete it.why;
        e.items = e.items.slice(0, 150);
      }
      return { replace: d };
    });
  }
  if (rem.length) {
    await mutate(store, POSTS, { items: [] }, (doc) => {
      const items = list(doc);
      for (const x of rem) {
        const it = items.find((y) => y.id === x.item);
        if (!it) continue;
        it.removal = { ...(it.removal || { type: x.kind }), type: x.kind, status: x.status === "completed" ? "done" : "failed", doneAt: x.at, ...(x.status !== "completed" && x.text ? { why: x.text } : {}) };
        if (x.status === "completed") it.removed = x.kind;
        it.updatedAt = now;
      }
      return { replace: { items } };
    });
  }
  if (sto.length) {
    await mutate(store, STORIES, { items: [] }, (doc) => {
      const items = list(doc);
      for (const x of sto) {
        const it = items.find((y) => y.id === x.item);
        if (!it || it.status === "cancelled" || FINAL.includes(it.status)) continue;
        it.status = x.status === "completed" ? "posted" : "failed"; it.ranAt = x.at; it.updatedAt = now;
        if (x.text && x.status !== "completed") it.note = x.text;
      }
      return { replace: { items } };
    });
  }
}

/* ---- the daily summary (an HQ card, and one push at ~09:00 Irish time from the hourly push job) ---- */
const viewsNow = (posts) => posts.reduce((t, p) => t + ((p.stats && Number(p.stats.views)) || 0), 0);
/* the views on every farm post, the first time each day it is read (yesterday's views = today's first - yesterday's first) */
async function keepDailyTotal(store, all, now) {
  const day = dayOf(now, all.settings.timezone);
  const doc = await store.get(DAILY, { type: "json" }).catch(() => null);
  if (doc && doc.totals && doc.totals[day] != null) return;
  const total = viewsNow(all.posts);
  await mutate(store, DAILY, { totals: {} }, (d) => {
    const x = d && typeof d === "object" && d.totals && typeof d.totals === "object" ? d : { totals: {} };
    if (x.totals[day] != null) return { skip: true };
    x.totals[day] = total;
    for (const k of Object.keys(x.totals).sort().slice(0, -60)) delete x.totals[k];
    return { replace: x };
  });
}
export async function dailySummary(store, now, all0) {
  const all = all0 || (await readAll(store));
  const tz = all.settings.timezone, today = dayOf(now, tz), day = addDays(today, -1);
  const accs = all.settings.accounts;
  const acts = (await Promise.all(accs.map((a) => store.get(actKey(a.id), { type: "json" }).catch(() => null).then((d) => list(d))))).flat().filter((x) => dayOf(x.at, tz) === day);
  const sessions = acts.filter((x) => x.kind === "warming");
  const posts = all.posts.filter((p) => p.postedAt && dayOf(p.postedAt, tz) === day);
  const stories = (all.stories || []).filter((x) => (x.status === "posted" || x.status === "verified") && dayOf(x.ranAt || x.at, tz) === day);
  const totals = ((await store.get(DAILY, { type: "json" }).catch(() => null)) || {}).totals || {};
  const views = totals[today] != null && totals[day] != null ? Math.max(0, totals[today] - totals[day]) : null;
  const label = (id) => { const a = accs.find((x) => x.id === id); return a ? "@" + a.handle : accLabel(id); };
  const problems = [];
  for (const x of acts.filter((y) => y.status === "failed")) problems.push(label(x.account) + ": " + ({ warming: "a warming session", post: "a post", health: "the health check", profile: "a profile change", story: "a story", follow: "a follow", archive: "an archive", delete: "a delete", verify: "a check", stats: "reading the numbers" }[x.kind] || x.kind) + " failed" + (x.text ? " (" + x.text.slice(0, 80) + ")" : "") + ".");
  for (const p of all.posts.filter((y) => (y.status === "failed" || y.status === "not_visible") && y.at && dayOf(y.at, tz) === day)) problems.push(label(p.account) + ": a post " + (p.status === "failed" ? "failed" : "isn't visible") + ".");
  for (const a of accs) { const st = accStatus(all.state, a.id); if (st && BAD_STATES.includes(st.status)) problems.push(label(a.id) + ": " + NEEDS[st.status](a).split(":")[0].toLowerCase() + "."); }
  const k = (n) => (n >= 1e6 ? Math.round(n / 1e5) / 10 + "M" : n >= 1e3 ? Math.round(n / 100) / 10 + "K" : String(n));
  const pl = (n, one, many) => n + " " + (n === 1 ? one : many);
  const bits = [pl(sessions.length, "session", "sessions"), pl(posts.length, "post", "posts")];
  if (stories.length) bits.push(pl(stories.length, "story", "stories"));
  if (views != null) bits.push("+" + k(views) + " views");
  bits.push(problems.length ? pl(problems.length, "problem", "problems") : "no problems");
  return { day, sessions: sessions.length, sessionsOk: sessions.filter((x) => x.status === "completed").length, minutes: Math.round(sessions.reduce((t, x) => t + (x.durationSec || 0), 0) / 60),
    posts: posts.length, stories: stories.length, views, viewsTotal: viewsNow(all.posts), problems: problems.slice(0, 8), more: Math.max(0, problems.length - 8),
    empty: !sessions.length && !posts.length && !stories.length && !problems.length, text: "Farm yesterday: " + bits.join(" · ") };
}

/* ---------- made-up data (?sample=1) ---------- */
export function sample(now) {
  const H = 3600000, D = 86400000, tz = TZ_DEFAULT, today = dayOf(now, tz);
  /* 8 Dec 2026 (Accounts v3): the made-up farm runs the made-up records' own accounts (edits-sample.mjs SAMPLE_PAGES:
     pgsample01 = @example_page on TikTok, Instagram and YouTube; pgsample02 = @example_page_two), so the sample's
     Library offers Schedule and its Accounts list is one story. It was three handles no sample record had. */
  const tt = "tiktok:example_page", ig = "instagram:example_page", t2 = "tiktok:example_page_two";
  const base = (id, pl, h, pg) => ({ ...newAccount(pl, h, pg || "pgsample01"), id, phone: "00000000-SAMPLE0000000", pageName: "Movie edits", label: accLabel(id) });
  const zero = { posts: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0 };
  const accounts = [
    { ...base(tt, "tiktok", "example_page"), status: "warming", warmDay: 3, warmDaysNeeded: 7, postDay: 0, nextSession: now + 2 * H, heard: now - 40000, scheduled: 0, posted: 0,
      followers: 212, followersAt: now - 5 * H, daysOnFarm: 3, autoPaused: false, lastPost: 0,
      totals: zero, health: { at: now - 5 * H, status: "completed", text: "No restrictions." }, needs: "" },
    { ...base(ig, "instagram", "example_page"), status: "posting", warmDay: 7, warmDaysNeeded: 7, postDay: 4, nextSession: now + 3 * H, heard: now - 40000, scheduled: 2, posted: 5,
      followers: 1840, followersAt: now - 6 * H, daysOnFarm: 12, autoPaused: false, lastPost: now - 20 * H,
      warming: { ...defaultWarming(), aroundPosts: { on: true, minutes: 5 } }, follow: { ...defaultFollow(), on: true }, switches: { blockAiComments: false, autoAppeal: true },
      totals: { posts: 5, views: 73400, likes: 5210, comments: 148, shares: 395, saves: 530 }, health: { at: now - 6 * H, status: "completed", text: "No restrictions." }, needs: "" },
    /* Pamba round 2: an account the phone found signed out (paused by itself), and one on track only */
    { ...base(t2, "tiktok", "example_page_two", "pgsample02"), status: "signed_out", warmDay: 9, warmDaysNeeded: 7, postDay: 2, nextSession: null, heard: now - 40000, scheduled: 0, posted: 1,
      followers: null, followersAt: 0, daysOnFarm: 11, autoPaused: true, lastPost: now - 3 * D, trackOnly: false,
      totals: zero, health: { at: now - 4 * H, status: "failed", text: "Signed out." }, needs: NEEDS.signed_out() },
  ];
  const post = (id, acc, h, o) => ({ id, account: acc, platform: acc.split(":")[0], kind: "post", at: now + h * H, day: dayOf(now + h * H, tz), hq: true, caption: "", captionBy: "", frozen: false, ranAt: 0, postUrl: "", note: "", stats: null, verified: "",
    postedAt: 0, coverSec: null, firstComment: "", dayOnly: false, removal: null, removed: "", ...o });
  const st = (v, l, c, sh, sv) => ({ views: v, likes: l, comments: c, shares: sh, saves: sv, retention5s: 70, retentionEnd: 22, readAt: now - 2 * H });
  const schedule = [
    { id: "swarm0", account: tt, kind: "warm", at: now - 4 * 60000, day: today, status: "in_progress" },
    { id: "swarm1", account: tt, kind: "warm", at: now + 2 * H + 15 * 60000, day: dayOf(now + 2 * H + 15 * 60000, tz), status: "scheduled" },
    { id: "swarm2", account: ig, kind: "warm", at: now + 3 * H, day: dayOf(now + 3 * H, tz), status: "scheduled" },
    { id: "swarmf", account: ig, kind: "warm", at: now - 7 * H, day: dayOf(now - 7 * H, tz), status: "failed", note: "The phone lost the app half way." },
    post("spost1", ig, 5, { status: "scheduled", edit: "sample-edit-1", caption: "Some loves are worth the wait.", hashtags: "#movieedits #romance", sent: "Some loves are worth the wait.\n\n#movieedits #romance", captionBy: "Codex", coverSec: 2.5, firstComment: "Which film is this? 👀", dayOnly: true }),
    post("spost2", ig, 26, { status: "needs_caption", edit: "sample-edit-2" }),
    { id: "sstory1", account: ig, platform: "instagram", kind: "story", at: now + 7 * H, day: dayOf(now + 7 * H, tz), status: "scheduled", fileType: "video/mp4", seconds: 14, hq: true, frozen: false, ranAt: 0, note: "", postUrl: "" },
    post("spost0", ig, -20, { status: "verified", edit: "sample-edit-0", postUrl: "https://www.instagram.com/reel/sample/", postedAt: now - 20 * H, verified: "verified", stats: st(9100, 640, 21, 44, 70) }),
    post("spost9", ig, -50, { status: "verified", edit: "sample-edit-9", postedAt: now - 50 * H, verified: "verified", stats: st(41200, 3100, 77, 260, 340) }),
    post("spost8", ig, -98, { status: "posted", edit: "sample-edit-8", postedAt: now - 98 * H, stats: st(8800, 610, 19, 40, 55), removal: { type: "archive", status: "done", at: now - 30 * H, doneAt: now - 29 * H }, removed: "archive" }),
    post("spost7", ig, -170, { status: "verified", edit: "sample-edit-7", postedAt: now - 170 * H, verified: "verified", stats: st(7600, 480, 17, 29, 38) }),
    post("spost6", t2, -72, { status: "verified", edit: "sample-edit-6", postedAt: now - 72 * H, verified: "verified", stats: st(6700, 380, 14, 22, 27) }),
    post("spostf", ig, -44, { status: "failed", edit: "sample-edit-f", note: "Instagram showed a pop-up the phone couldn't close." }),
  ];
  const activity = [
    { id: "sa1", account: tt, at: now - 3 * H, kind: "warming", status: "completed", durationSec: 420, summary: { videos: 31, likes: 0, saves: 0, follows: 0, searches: ["movie edits"] }, text: "Searched movie edits and watched 31 videos.", shots: [] },
    { id: "sa2", account: tt, at: now - 5 * H, kind: "health", status: "completed", text: "No restrictions.", shots: [] },
    { id: "sa3", account: tt, at: now - 9 * H, kind: "warming", status: "completed", durationSec: 380, summary: { videos: 24, likes: 0, saves: 0, follows: 0, searches: ["romantic movie edits"] }, text: "Searched romantic movie edits and watched 24 videos.", shots: [] },
    { id: "sa4", account: tt, at: now - 26 * H, kind: "profile", status: "partial", command: "csample01", text: "Bio and picture changed; the name has to wait.",
      fields: { bio: { status: "applied", before: "", after: "Movie edits every week 🎬" }, photo: { status: "applied" }, name: { status: "failed", why: "TikTok said the name was changed recently." } }, shots: [] },
    { id: "req-csample02", account: tt, at: now - 2 * H, kind: "profile", source: "hq", status: "requested", text: "Profile change asked for by Luke.", fields: { link: { after: "https://badscandal.com", status: "requested" } }, shots: [] },
    { id: "sa5", account: ig, at: now - 28 * H, kind: "follow", status: "completed", handle: "sample_creator", text: "Followed @sample_creator.", shots: [] },
    { id: "sa6", account: ig, at: now - 29 * H, kind: "archive", status: "completed", item: "spost8", text: "Archived the post.", shots: [] },
  ];
  const phones = [{ udid: "00000000-SAMPLE0000000", name: "Farm 1", model: "iPhone 12", ios: "26.5", online: true, battery: 100, charging: true, wifi: false, busy: { kind: "warm", item: "swarm0", since: now - 4 * 60000 }, accounts: [tt, ig, t2], next: schedule[1] }];
  const daily = { day: addDays(today, -1), sessions: 9, sessionsOk: 8, minutes: 62, posts: 1, stories: 0, views: 9100, viewsTotal: 73400, problems: ["@example_page_two: signed out on the phone."], more: 0, empty: false,
    text: "Farm yesterday: 9 sessions · 1 post · +9.1K views · 1 problem" };
  /* 9 Dec 2026: made-up totals, 14 days of them (the phone's reads; YouTube's from Laura) */
  const tdoc = {};
  const grow = (id, f0, v0, df, dv, by, at) => { tdoc[id] = {}; for (let i = 13; i >= 0; i--) { const t = at - i * D; tdoc[id][T.ieDay(t)] = { followers: f0 - df * i, views: v0 - dv * i, ...(by === "Laura" ? {} : { likes: Math.round((v0 - dv * i) / 14) }), posts: 5, at: t, by }; } };
  grow(tt, 212, 1900, 6, 120, "phone", now - 5 * H);
  grow(ig, 1840, 73400, 31, 2100, "phone", now - 6 * H);
  grow("youtube:example_page", 1240, 18600, 12, 640, "Laura", now - 3 * H);
  const totals = T.view(tdoc, now);
  return { sample: true, now, timezone: tz, windows: WINDOWS_DEFAULT, online: true, lastSync: now - 40000, phones, accounts, schedule, daily, totals,
    counts: { scheduled: 3, running: 0, posted: 5, failed: 1, cancelled: 0 }, needs: [{ account: t2, text: accLabel(t2) + ": " + NEEDS.signed_out() }], log: [], activity, sampleNote: "Made-up farm: nothing here is real." };
}
export function sampleAccount(now, id) {
  const s = sample(now);
  const a = s.accounts.find((x) => x.id === id) || s.accounts[0];
  const pe = { current: a.platform === "tiktok" ? { name: "Example Page", bio: "Movie edits every week 🎬" } : { name: "Example Page", bio: "Fan edits", link: "https://example.com" },
    last: a.platform === "tiktok" ? { bio: now - 26 * 3600000, photo: now - 26 * 3600000, name: now - 3 * 86400000 } : {}, requests: [] };
  const follow = a.id === "instagram:example_page"
    ? { items: [{ handle: "sample_creator", status: "done", at: now - 28 * 3600000 }, { handle: "another_editor", status: "waiting" }, { handle: "third_page", status: "waiting" }, { handle: "gone_page", status: "failed", why: "That account doesn't exist.", at: now - 52 * 3600000 }], savedAt: now - 3 * 86400000 }
    : { items: [], savedAt: 0 };
  return { sample: true, now, timezone: s.timezone, account: a, schedule: s.schedule.filter((r) => r.account === a.id), activity: s.activity.filter((x) => x.account === a.id),
    profile: profileView(a, pe, now, s.timezone), follow: followView(a, follow, s.timezone, now),
    posts: s.schedule.filter((r) => r.account === a.id && r.kind === "post").map((r) => ({ id: r.id, account: r.account, edit: r.edit, status: r.status, day: r.day, at: r.at, postedAt: r.postedAt || 0, stats: r.stats || null, postUrl: r.postUrl || "", verified: r.verified || "", removed: r.removed || "" })) };
}
