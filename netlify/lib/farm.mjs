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
   Rules both sides keep: a phone does one thing at a time; never the same edit on two accounts of one platform; a post
   is never retried by itself (Retry is a person's button); pace = warm-up first, then 1 a day for 10 days, then 2.
   Never: @badscandal (the main account), @badscandalfanedits (Pamba runs it), YouTube (Laura). */
import { mutate } from "./staff.mjs";
import { EditsError } from "./edits.mjs";
import * as B from "./banks.mjs";
import * as P from "./posts.mjs";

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
export const FIRST = [{ platform: "tiktok", handle: "good_scandal" }, { platform: "instagram", handle: "badscandalfans" }];
export const SEARCH_DEFAULT = ["movie edits", "romantic movie edits", "movie flow edits", "romance movies"];
export const WINDOWS_DEFAULT = [["08:00", "11:00"], ["12:00", "15:00"], ["18:00", "21:00"], ["21:30", "23:30"]];
/* 8 Dec 2026 (Luke): "the timezone for these phones will be Ireland": warm-ups and posts at Irish times */
export const TZ_DEFAULT = "Europe/Dublin";
const TZ_OLD = "America/Sao_Paulo";
export const BY = "iPhone farm";
const SCHED_STATUS = ["scheduled", "in_progress", "posted", "verified", "not_visible", "failed", "being_fixed", "cancelled", "skipped"];
const FINAL = ["posted", "verified", "not_visible", "failed", "cancelled", "skipped"];
/* 8 Dec 2026 (contract §0): HQ is the scheduler and Claude writes the caption in HQ. A post item starts as needs_caption
   (with its exact time already picked); once its caption lands it is "scheduled" and only then handed to the farm. */
const OPEN = ["needs_caption", "scheduled", "in_progress", "being_fixed"];
const HANDED = ["scheduled", "in_progress", "being_fixed"];
const WAITING = ["needs_caption", "scheduled", "being_fixed"];
export const SPACING_MS = 30 * 60 * 1000;
export const FREEZE_MS = 10 * 60 * 1000;
export const LAST_HM = "23:40";
export const CAPTION_RETRY_MS = 10 * 60 * 1000;
const NOT_COUNTED = ["cancelled", "failed", "skipped", "not_visible"];
const ACC_STATUS = ["warming", "posting", "paused", "restricted", "signed_out", "wrong_account", "needs_setup"]; /* 8 Dec 2026: + wrong_account (farm-link) */
const ACT_KINDS = ["warming", "post", "health", "verify", "stats", "note"];
const ACT_STATUS = ["completed", "failed", "partial"];
const CMD_TYPES = ["cancel", "move", "retry", "pause", "resume", "run_health", "run_stats"];
const ID_RE = /^(tiktok|instagram):[a-z0-9._]{2,30}$/;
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
export const blocked = (id) => BLOCKED.includes(String(id || "").split(":")[1] || "");
export const newId = (prefix, now, rand = Math.random) => prefix + now.toString(36) + Math.floor(rand() * 36 ** 5).toString(36).padStart(5, "0");
export const accLabel = (id) => { const [p, h] = String(id).split(":"); return "@" + h + " (" + (B.PLATFORM_LABEL[p] || p) + ")"; };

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
export const hmOf = (t, tz) => new Intl.DateTimeFormat("en-GB", { timeZone: tzOk(tz) ? tz : TZ_DEFAULT, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));

/* ---------- settings ---------- */
export function defaultWarming() {
  return { on: true, sessionsPerDay: 3, minMinutes: 6, maxMinutes: 8, likesFromDay: 3, daysNeeded: 7, searchOn: true, searchTerms: SEARCH_DEFAULT.slice(), followOn: false };
}
/* 8 Dec 2026 (Luke): a new account only warms for its first week (no likes or saves on days 1-2), then posts once a week;
   "eventually we can see later": everyDays (1 = the per-day pace alone) is the gap between posting days */
export function defaultPosting() { return { on: true, everyDays: 7, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 }; }
export function cleanWarming(w, base) {
  const b = base || defaultWarming(), x = w && typeof w === "object" ? w : {};
  const minM = num(x.minMinutes, 3, 60, b.minMinutes);
  const terms = Array.isArray(x.searchTerms) ? x.searchTerms.map((t) => str(t, 40).toLowerCase()).filter((t, i, a) => t && a.indexOf(t) === i).slice(0, 12) : b.searchTerms;
  return {
    on: bool(x.on, b.on), sessionsPerDay: num(x.sessionsPerDay, 1, 6, b.sessionsPerDay), minMinutes: minM,
    maxMinutes: Math.max(minM, num(x.maxMinutes, 3, 60, Math.max(minM, b.maxMinutes))), likesFromDay: num(x.likesFromDay, 1, 14, b.likesFromDay),
    daysNeeded: num(x.daysNeeded, 0, 30, b.daysNeeded), searchOn: bool(x.searchOn, b.searchOn), searchTerms: terms, followOn: bool(x.followOn, b.followOn),
  };
}
export function cleanPosting(p, base) {
  const b = base || defaultPosting(), x = p && typeof p === "object" ? p : {};
  const max = num(x.maxPerDay, 1, 4, b.maxPerDay);
  return { on: bool(x.on, b.on), everyDays: num(x.everyDays, 1, 30, b.everyDays === undefined ? 7 : b.everyDays), perDayFirst10: Math.min(max, num(x.perDayFirst10, 0, 3, b.perDayFirst10)), perDayAfter: Math.min(max, num(x.perDayAfter, 0, 4, b.perDayAfter)), maxPerDay: max };
}
function newAccount(platform, handle, page) {
  return { id: idOf(platform, handle), platform, handle: handleOf(handle), page: page || null, phone: "", enabled: true, paused: false, warming: defaultWarming(), posting: defaultPosting() };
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
export async function readSettings(store) {
  const doc = await store.get(SETTINGS, { type: "json" }).catch(() => null);
  if (doc && Array.isArray(doc.accounts)) return { ...moveToIreland(doc), accounts: doc.accounts.filter((a) => a && ID_RE.test(a.id) && !blocked(a.id)) };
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
    doc.accounts = doc.accounts.filter((a) => a && ID_RE.test(a.id) && !blocked(a.id));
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
async function readAll(store) {
  const [settings, state, posts, commands] = await Promise.all([
    readSettings(store), store.get(STATE, { type: "json" }).catch(() => null),
    store.get(POSTS, { type: "json" }).catch(() => null), store.get(COMMANDS, { type: "json" }).catch(() => null)]);
  return { settings, state: state || { at: 0, phones: [], accounts: {}, schedule: {}, log: [] }, posts: list(posts), commands: list(commands) };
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
  return Math.min(p.maxPerDay, postDay < 10 ? p.perDayFirst10 : p.perDayAfter);
}
const dayOfItem = (it, tz) => it.day || (it.at ? dayOf(it.at, tz) : "");
const counted = (it) => !NOT_COUNTED.includes(it.status);
/* everyDays: no other post of the account (scheduled or done) within everyDays - 1 days of day d */
export function gapOk(acc, items, tz, d, exceptId) {
  const gap = ((acc.posting || {}).everyDays || 1) - 1;
  if (gap < 1) return true;
  return !items.some((it) => it.account === acc.id && it.id !== exceptId && counted(it) && Math.abs(daysBetween(dayOfItem(it, tz), d)) <= gap && dayOfItem(it, tz) !== d);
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
export function slotOk(t, acc, accounts, items, windows, tz, now, exceptId) {
  if (t < now + 15 * 60000) return false;
  const hm = hmOf(t, tz);
  if (hm > LAST_HM) return false;
  if (windows && windows.length && !windows.some((w) => hm >= w[0] && hm <= w[1])) return false;
  const mates = phoneMates(acc, accounts);
  return !items.some((it) => it.id !== exceptId && mates.includes(it.account) && counted(it) && it.at && Math.abs(it.at - t) < SPACING_MS);
}
/* a random free minute on a day (null when that day has none) */
export function pickAt(day, acc, accounts, items, windows, tz, now, exceptId, rand = Math.random) {
  const free = [];
  for (const w of windows && windows.length ? windows : WINDOWS_DEFAULT) {
    const a = zonedMs(day, w[0], tz), b = zonedMs(day, w[1] < LAST_HM ? w[1] : LAST_HM, tz);
    for (let t = a; t <= b; t += 60000) if (slotOk(t, acc, accounts, items, windows, tz, now, exceptId)) free.push(t);
  }
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}
/* the first day the pace allows that also has a free minute -> {day, at} or null */
export function nextSlot(acc, st, items, settings, now, exceptId, rand) {
  const tz = settings.timezone;
  let from = "";
  for (let i = 0; i < 90; i++) {
    const day = nextDay(acc, st, items, tz, now, exceptId, from);
    if (!day) return null;
    const at = pickAt(day, acc, settings.accounts, items, settings.windows, tz, now, exceptId, rand);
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
    charging: !!p.charging, wifi: !!p.wifi, busy: busy && busy.kind ? busy : null };
}
function cleanAccState(a, now) {
  if (!a || typeof a !== "object" || !ID_RE.test(String(a.id || "")) || blocked(a.id)) return null;
  return { id: a.id, page: str(a.page, 40) || null, phone: str(a.phone, 60), status: ACC_STATUS.includes(a.status) ? a.status : "needs_setup",
    warmDay: num(a.warmDay, 0, 365, 0), warmDaysNeeded: num(a.warmDaysNeeded, 0, 60, 7), postDay: num(a.postDay, 0, 3650, 0), nextSession: ms(a.nextSession, now) || null };
}
function cleanSched(s, now) {
  if (!s || typeof s !== "object" || !ITEM_RE.test(String(s.id || "")) || !ID_RE.test(String(s.account || "")) || blocked(s.account)) return null;
  if (!["warm", "post", "health", "stats", "verify"].includes(s.kind) || !SCHED_STATUS.includes(s.status)) return null;
  const at = ms(s.at, now);
  if (!at) return null;
  const it = { id: s.id, account: s.account, kind: s.kind, at, status: s.status };
  const note = str(s.note, 200); if (note) it.note = note;
  const url = str(s.postUrl, 300); if (/^https:\/\/(www\.)?(tiktok|instagram)\.com\//.test(url)) it.postUrl = url;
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
  }
  it.shots = Array.isArray(a.shots) ? a.shots.map((x) => String(x)).filter((x) => SHOT_RE.test(x)).slice(0, 30) : [];
  return it;
}
function cleanStats(s, now) {
  if (!s || typeof s !== "object") return null;
  const n = (k) => (s[k] == null ? null : num(s[k], 0, 1e12, null));
  const pct = (k) => (s[k] == null ? null : Math.min(100, Math.max(0, Math.round(Number(s[k]) * 10) / 10)));
  const out = { views: n("views"), likes: n("likes"), comments: n("comments"), shares: n("shares"), saves: n("saves"), retention5s: pct("retention5s"), retentionEnd: pct("retentionEnd"), readAt: ms(s.readAt, now) || now };
  return Object.values(out).some((v) => v != null) ? out : null;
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

  /* 1. the last word: phones, account statuses, the schedule (full replace per account it names) */
  await mutate(store, STATE, null, (cur) => {
    const st = cur && typeof cur === "object" ? cur : { accounts: {}, schedule: {}, log: [] };
    st.at = now; st.phones = phones;
    st.accounts = st.accounts && typeof st.accounts === "object" ? st.accounts : {};
    for (const a of accs) st.accounts[a.id] = { ...a, at: now };
    st.schedule = st.schedule && typeof st.schedule === "object" ? st.schedule : {};
    const named = new Set(accs.map((a) => a.id).concat(sched.map((s) => s.account)));
    for (const id of named) st.schedule[id] = sched.filter((s) => s.account === id).sort((x, y) => x.at - y.at).slice(0, 300);
    st.log = log.concat(Array.isArray(st.log) ? st.log : []).filter((l) => l.at > now - 7 * 86400000).slice(0, 100);
    return { replace: st };
  });

  /* 2. the activity, per account, once per id */
  const byAcc = {};
  for (const a of acts) (byAcc[a.account] = byAcc[a.account] || []).push(a);
  for (const [id, fresh] of Object.entries(byAcc)) {
    await mutate(store, actKey(id), { items: [] }, (doc) => {
      const cur = list(doc), have = new Set(cur.map((x) => x.id));
      const all = fresh.filter((x, i, arr) => !have.has(x.id) && arr.findIndex((y) => y.id === x.id) === i).concat(cur)
        .filter((x) => x.at > now - KEEP_MS).sort((x, y) => y.at - x.at).slice(0, MAX_ACT);
      return { replace: { items: all } };
    });
  }

  /* 3. HQ's post items: the farm's status, time and link (a person's cancel wins), then posted / verified / stats */
  const toMark = [];
  const postSched = sched.filter((s) => s.kind === "post");
  if (postSched.length || postUps.length) {
    await mutate(store, POSTS, { items: [] }, (doc) => {
      const items = list(doc);
      for (const s of postSched) {
        const it = items.find((x) => x.id === s.id);
        if (!it || it.status === "cancelled") continue;
        if (it.status === "needs_caption") continue; /* not handed out yet: an old report */
        if (it.status !== s.status) { it.status = s.status; it.updatedAt = now; }
        /* HQ picked the time; the farm may only be later (a busy phone): that real time is kept beside it */
        if (s.status !== "scheduled" && s.at !== it.at) it.ranAt = s.at;
        if (s.note) it.note = s.note;
        if (s.postUrl) it.postUrl = s.postUrl;
      }
      for (const u of postUps) {
        const it = items.find((x) => x.id === u.item);
        if (!it || it.status === "cancelled") continue;
        const postedAt = ms(u.postedAt, now);
        if (postedAt) it.postedAt = postedAt;
        const url = str(u.url, 300); if (/^https:\/\/(www\.)?(tiktok|instagram)\.com\//.test(url)) it.postUrl = url;
        if (["pending", "verified", "not_visible"].includes(u.verified)) {
          it.verified = u.verified;
          if (u.verified === "verified") it.status = "verified";
          if (u.verified === "not_visible") it.status = "not_visible";
        }
        if (postedAt && !FINAL.includes(it.status)) it.status = "posted";
        const stats = cleanStats(u.stats, now);
        if (stats) it.stats = stats;
        it.updatedAt = now;
        if ((it.status === "posted" || it.status === "verified") && !it.marked) { it.marked = true; toMark.push(it); }
      }
      return { replace: { items } };
    });
  }
  /* an autoposted edit is held in Ready to post until it is posted on every app its take waits for: say so for this one */
  for (const it of toMark) await P.markPosted(store, { name: it.edit, platform: it.platform, ...(it.postUrl ? { url: it.postUrl } : {}) }, now, BY).catch(() => {});

  /* 4. the acks: those commands are done */
  if (acks.length) await mutate(store, COMMANDS, { items: [] }, (doc) => ({ replace: { items: list(doc).filter((c) => !acks.includes(c.id)) } }));

  /* the answer: settings, commands still waiting, post items not finished (with their file) */
  const all = await readAll(store);
  const posts = [];
  for (const it of all.posts.filter((x) => HANDED.includes(x.status) && x.caption && x.at)) {
    const rec = await store.get("post/" + it.edit + ".json", { type: "json" }).catch(() => null);
    if (!rec) continue;
    posts.push({ item: it.id, account: it.account, edit: it.edit, at: it.at, caption: it.caption,
      file: { name: rec.name, size: rec.size, sha256: rec.sha256, parts: rec.chunks } });
  }
  return { ok: true, now, pollMs: 60000, settings: settingsOut(all.settings), commands: all.commands, posts };
}
function settingsOut(s) {
  return { timezone: s.timezone, windows: s.windows, accounts: s.accounts.filter((a) => a.enabled && !blocked(a.id)).map((a) => ({
    id: a.id, page: a.page, platform: a.platform, handle: a.handle, phone: a.phone || undefined, enabled: a.enabled, paused: !!a.paused, warming: a.warming, posting: a.posting })) };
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

/* GET farm/file/<edit>/part/<i> (worker key): a post item's video, only while an unfinished item names that edit */
export async function filePart(store, edit, i) {
  const items = list(await store.get(POSTS, { type: "json" }).catch(() => null));
  if (!items.some((it) => it.edit === edit && HANDED.includes(it.status))) return null;
  return P.part(store, edit, i);
}

/* ---------- Luke's side ---------- */
function schedRows(all, now) {
  const tz = all.settings.timezone;
  const rows = [];
  const hq = new Set(all.posts.map((p) => p.id));
  for (const [acc, items] of Object.entries(all.state.schedule || {})) for (const s of items || []) if (!(s.kind === "post" && hq.has(s.id))) rows.push({ ...s, account: acc });
  for (const p of all.posts) rows.push({ id: p.id, account: p.account, kind: "post", at: p.at || 0, day: p.day || (p.at ? dayOf(p.at, tz) : ""), status: p.status, edit: p.edit, caption: p.caption || "",
    captionBy: p.captionBy || "", captionError: p.captionError || "", frozen: !captionEditable(p, now), ranAt: p.ranAt || 0,
    postUrl: p.postUrl || "", note: p.note || "", stats: p.stats || null, verified: p.verified || "", hq: true });
  for (const r of rows) if (!r.day) r.day = r.at ? dayOf(r.at, tz) : "";
  return rows.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at || 0) - (b.at || 0)));
}
const health = (acts) => acts.find((a) => a.kind === "health") || null;
const totals = (posts) => posts.reduce((t, p) => {
  if (!p.stats) return t;
  for (const k of ["views", "likes", "comments", "shares", "saves"]) t[k] += Number(p.stats[k]) || 0;
  t.posts++; return t;
}, { posts: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0 });
async function pageNames(store) { const pages = await B.readPages(store); const o = {}; for (const p of pages) o[p.id] = p.name; return o; }

function accountRow(a, all, names, acts) {
  const st = accStatus(all.state, a.id);
  const posts = all.posts.filter((p) => p.account === a.id);
  const h = health(acts || []);
  const status = a.paused ? "paused" : st ? st.status : "needs_setup";
  return { ...a, label: accLabel(a.id), pageName: a.page ? names[a.page] || "" : "", status, warmDay: st ? st.warmDay : 0, warmDaysNeeded: a.warming.daysNeeded,
    postDay: st ? st.postDay : 0, nextSession: st ? st.nextSession : null, heard: st ? st.at : 0,
    scheduled: posts.filter((p) => OPEN.includes(p.status)).length, posted: posts.filter((p) => p.status === "posted" || p.status === "verified").length,
    totals: totals(posts), health: h ? { at: h.at, status: h.status, text: h.text } : null,
    needs: status === "restricted" ? "Restricted on " + (B.PLATFORM_LABEL[a.platform] || a.platform) + ": posting is paused." : status === "signed_out" ? "Signed out on the phone: sign it in again." :
      status === "wrong_account" ? "The phone is signed in to a different account: switch it back to @" + a.handle + "." : "" };
}
/* GET farm/overview -> phones, accounts, schedule, counts, online */
export async function overview(store, now) {
  const all = await readAll(store);
  const names = await pageNames(store);
  const acts = await Promise.all(all.settings.accounts.map((a) => store.get(actKey(a.id), { type: "json" }).catch(() => null).then((d) => list(d).slice(0, 20))));
  const accounts = all.settings.accounts.map((a, i) => accountRow(a, all, names, acts[i]));
  const schedule = schedRows(all, now);
  const by = (s) => schedule.filter((r) => s.includes(r.status)).length;
  return { now, timezone: all.settings.timezone, windows: all.settings.windows, online: !!all.state.at && now - all.state.at < ONLINE_MS, lastSync: all.state.at || 0,
    phones: (all.state.phones || []).map((p) => ({ ...p, accounts: all.settings.accounts.filter((a) => a.phone === p.udid).map((a) => a.id),
      next: schedule.find((r) => accounts.some((a) => a.phone === p.udid && a.id === r.account) && (r.status === "scheduled" || r.status === "needs_caption") && (r.at || 0) >= now) || null })),
    accounts, schedule, counts: { scheduled: by(["needs_caption", "scheduled", "being_fixed"]), running: by(["in_progress"]), posted: by(["posted", "verified"]), failed: by(["failed", "not_visible"]), cancelled: by(["cancelled", "skipped"]) },
    needs: accounts.filter((a) => a.needs).map((a) => ({ account: a.id, text: a.label + ": " + a.needs })), log: (all.state.log || []).slice(0, 30) };
}
/* GET farm/account?id= -> one account with its schedule, activity (shot urls) and posts */
export async function account(store, id, now) {
  if (!ID_RE.test(String(id || ""))) fail("Which account?", 404);
  const all = await readAll(store);
  const a = all.settings.accounts.find((x) => x.id === id);
  if (!a) fail("That account isn't on the farm.", 404);
  const names = await pageNames(store);
  const acts = list(await store.get(actKey(id), { type: "json" }).catch(() => null)).filter((x) => x.at > now - KEEP_MS).slice(0, 200);
  const shotUrl = (s) => "/api/edits/farm/shot/" + s;
  return { now, timezone: all.settings.timezone, account: accountRow(a, all, names, acts), schedule: schedRows(all, now).filter((r) => r.account === id),
    activity: acts.map((x) => ({ ...x, shots: (x.shots || []).map((s) => ({ id: s, url: shotUrl(s) })) })),
    posts: all.posts.filter((p) => p.account === id).sort((x, y) => (y.postedAt || y.createdAt || 0) - (x.postedAt || x.createdAt || 0)) };
}

/* POST farm/settings {account, warming?, posting?, enabled?, page?, phone?} (an unknown account is added: platform+handle) */
export async function saveSettings(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.account || "").toLowerCase().replace("@", "");
  if (!ID_RE.test(id)) fail("Which account? Like tiktok:good_scandal.");
  if (blocked(id)) fail(accLabel(id) + " is never run by the farm.", 403, "blocked");
  const out = await changeSettings(store, (doc, pages) => {
    let a = doc.accounts.find((x) => x.id === id);
    if (!a) { const [pl, h] = id.split(":"); if (!FARM_PLATFORMS.includes(pl)) fail("The farm runs TikTok and Instagram only."); a = newAccount(pl, h, null); doc.accounts.push(a); }
    if (b.warming) a.warming = cleanWarming(b.warming, a.warming);
    if (b.posting) a.posting = cleanPosting(b.posting, a.posting);
    if (typeof b.enabled === "boolean") a.enabled = b.enabled;
    if (b.page !== undefined) { const pg = pages.find((p) => p.id === b.page && !p.retired); if (b.page && !pg) fail("That account group isn't on HQ."); a.page = pg ? pg.id : null; }
    if (b.phone !== undefined) { const ph = str(b.phone, 60); if (ph && !/^[A-Za-z0-9-]{8,60}$/.test(ph)) fail("That isn't a phone id."); a.phone = ph; }
    return { ...a };
  });
  return { ok: true, account: out, at: now };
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
  await mutate(store, COMMANDS, { items: [] }, (doc) => ({ replace: { items: list(doc).concat([cmd]).slice(-500) } }));
  return cmd;
}
function farmItem(state, id) {
  for (const [acc, items] of Object.entries(state.schedule || {})) { const s = (items || []).find((x) => x.id === id); if (s) return { ...s, account: acc }; }
  return null;
}
const okItem = (v) => { const id = String(v || ""); if (!ITEM_RE.test(id)) fail("Which item?"); return id; };

/* POST farm/cancel {item}: frees the slot. A post the phone is on right now can't be stopped half way. */
export async function cancel(store, body, now, by) {
  const id = okItem(body && body.item);
  const all = await readAll(store);
  const hq = all.posts.find((p) => p.id === id);
  if (hq) {
    if (hq.status === "in_progress") fail("The phone is posting it right now: it can't be stopped half way.", 409, "running");
    if (!WAITING.includes(hq.status)) fail("It isn't waiting any more (" + hq.status.replace("_", " ") + ").", 409, "final");
    await mutate(store, POSTS, { items: [] }, (doc) => {
      const items = list(doc), it = items.find((x) => x.id === id);
      if (!it || it.status === "in_progress") fail("The phone just started it: it can't be stopped half way.", 409, "running");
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
  return { ok: true, item: id, status: "cancelled" };
}
/* POST farm/move {item, day | at}: HQ is the scheduler (contract §0). A post moves to an exact time (inside a window, not
   after 23:40, 30 min from the phone's other posts, the pace that day) or to a day (HQ picks a free minute on it).
   A farm item (a warm session) moves to a time. */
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
  if (hq) {
    if (!WAITING.includes(hq.status)) fail("Only a waiting post can be moved.", 409, "final");
    if (hq.at && hq.at - now < FREEZE_MS && hq.status !== "needs_caption") fail("It posts in under 10 minutes: too late to move it.", 409, "frozen");
    const acc = all.settings.accounts.find((a) => a.id === hq.account);
    if (!acc) fail("That account isn't on the farm any more.", 409, "gone");
    const st = accStatus(all.state, hq.account);
    const cap = allowedOn(acc, st, day, dayOf(now, tz));
    const n = all.posts.filter((p) => p.account === hq.account && p.id !== id && counted(p) && dayOfItem(p, tz) === day).length;
    if (!cap) fail(accLabel(hq.account) + " can't post on " + day + " yet: it is still warming up, or posting is off.", 409, "pace");
    if (!gapOk(acc, all.posts, tz, day, id)) fail(accLabel(hq.account) + " posts once every " + acc.posting.everyDays + " days: " + day + " is too close to its other post.", 409, "pace");
    if (n >= cap) fail(day + " already has " + n + (n === 1 ? " post" : " posts") + " for " + accLabel(hq.account) + ": the limit that day is " + cap + ".", 409, "pace");
    /* 8 Dec 2026: TikTok always goes first: an edit's Instagram post never before its TikTok post */
    const rank = (pl) => FARM_PLATFORMS.indexOf(pl);
    const pair = all.posts.find((p) => p.id !== id && p.edit === hq.edit && counted(p) && p.at && rank(p.platform) !== rank(hq.platform));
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
      it.day = day; it.at = at; it.updatedAt = now;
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
  const acc = all.settings.accounts.find((a) => a.id === hq.account);
  const slot = acc && nextSlot(acc, accStatus(all.state, hq.account), all.posts, all.settings, now, id, rand);
  if (!slot) fail("No day fits in the next 90 days: is posting on for " + accLabel(hq.account) + "?", 409, "pace");
  await mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it || !["failed", "not_visible"].includes(it.status)) fail("Only a failed post can be retried.", 409, "state");
    it.status = it.caption ? "scheduled" : "needs_caption"; it.day = slot.day; it.at = slot.at; delete it.ranAt; delete it.marked; it.retries = (it.retries || 0) + 1; it.updatedAt = now;
    return { replace: { items } };
  });
  await command(store, { type: "retry", item: id, at: slot.at }, now);
  return { ok: true, item: id, ...slot };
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

/* POST farm/autopost {name, page} (Content › Ready to post): the edit is taken for the page by the iPhone farm and one
   post item is made per farm account in that group (TikTok + Instagram), each at an exact time HQ picks (contract §0),
   waiting for its caption (needs_caption). Refused: the same edit already on another account of the same platform; a
   group with no farm accounts on. */
export async function autopost(store, body, now, titles, rand) {
  const b = body && typeof body === "object" ? body : {};
  const name = String(b.name || ""), page = String(b.page || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(name)) fail("Which edit?");
  const all = await readAll(store);
  const on = all.settings.accounts.filter((a) => a.page === page && a.enabled && !a.paused && FARM_PLATFORMS.includes(a.platform) && !blocked(a.id));
  if (!on.length) fail("No farm account in that group is on. Add the group's TikTok or Instagram on the farm first (Accounts › Farm).", 409, "noaccounts");
  /* one account per app (rule 2: never the same edit on two accounts of one platform): the group's least busy one */
  const busy = (id) => all.posts.filter((p) => p.account === id && OPEN.includes(p.status)).length;
  const accs = FARM_PLATFORMS.map((pl) => on.filter((a) => a.platform === pl).sort((x, y) => busy(x.id) - busy(y.id))[0]).filter(Boolean);
  for (const a of accs) {
    const clash = all.posts.find((p) => p.edit === name && p.platform === a.platform && counted(p));
    if (clash) fail(clash.account === a.id ? "It is already queued for " + accLabel(a.id) + "." : "It is already going to " + accLabel(clash.account) + ": the same edit never goes on two " + B.PLATFORM_LABEL[a.platform] + " accounts.", 409, "same-edit");
  }
  const rec = await store.get("post/" + name + ".json", { type: "json" }).catch(() => null);
  if (!rec) fail("That edit isn't in Ready to post any more.", 409, "gone");
  const items = all.posts.slice(), made = [];
  /* 8 Dec 2026 (Luke: "the post should always go to TikTok first"): accs is in FARM_PLATFORMS order (TikTok, then
     Instagram), and every later platform's time is picked after the earlier ones' (pickAt keeps 30 min on one phone) */
  let after = now;
  for (const a of accs) {
    const slot = nextSlot(a, accStatus(all.state, a.id), items, all.settings, after, null, rand);
    if (!slot) continue;
    const it = { id: newId("s", now, rand), account: a.id, platform: a.platform, page, edit: name, day: slot.day, at: slot.at, caption: "", status: "needs_caption", createdAt: now, by: BY };
    items.push(it); made.push(it);
    after = Math.max(after, slot.at + 60000);
  }
  if (!made.length) fail("No day fits in the next 90 days: posting may be off for this group.", 409, "pace");
  if (!(rec.state === "taken" || rec.state === "confirming") || !rec.taken || rec.taken.page !== page) {
    await P.take(store, { name, page, by: BY }, now, titles || {});
  }
  await mutate(store, POSTS, { items: [] }, (doc) => ({ replace: { items: list(doc).concat(made) } }));
  return { ok: true, edit: name, items: made };
}

/* ---------- captions (contract §0): Claude on the Mac writes them, HQ keeps them ---------- */
export function captionEditable(p, now) {
  if (!WAITING.includes(p.status)) return false;
  return !(p.at && p.at - now < FREEZE_MS);
}
/* for the Mac's poll: post items waiting for a caption (a failed try is asked again after 10 minutes) */
export async function waitingCaptions(store, now, max = 10) {
  const items = list(await store.get(POSTS, { type: "json" }).catch(() => null));
  const want = items.filter((p) => p.status === "needs_caption" && !(p.captionErrorAt && now - p.captionErrorAt < CAPTION_RETRY_MS)).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, max);
  if (!want.length) return [];
  const pages = await B.readPages(store);
  const out = [];
  for (const p of want) {
    const [rec, d] = await Promise.all([store.get("post/" + p.edit + ".json", { type: "json" }).catch(() => null), store.get("decision/" + p.edit + ".json", { type: "json" }).catch(() => null)]);
    const pg = pages.find((x) => x.id === p.page);
    const avoid = items.filter((x) => x.account === p.account && x.caption && x.id !== p.id).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 10).map((x) => x.caption);
    out.push({ item: p.id, platform: p.platform, account: p.account, edit: p.edit,
      recipe: { song: (rec && rec.song) || "", film: (rec && rec.film) || "", style: (rec && (rec.group || rec.line)) || "", vibe: (rec && rec.tone) || (d && d.vibe) || "", lang: (d && d.lang) || (rec && rec.lang) || "" },
      niche: pg ? pg.name : "", avoid });
  }
  return out;
}
/* POST captions/answer (worker key) {item, caption} | {item, error} */
export async function captionAnswer(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item);
  const caption = str(b.caption, 2200), error = str(b.error, 200);
  if (!caption && !error) fail("A caption or an error, please.");
  return mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it || it.status !== "needs_caption") fail("That post doesn't need a caption any more.", 409, "gone");
    if (caption) { it.caption = caption; it.captionBy = "Claude"; it.status = "scheduled"; delete it.captionError; delete it.captionErrorAt; }
    else { it.captionError = error; it.captionErrorAt = now; }
    it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, status: it.status } };
  });
}
/* POST farm/caption {item, caption} (Luke edits it) · POST farm/caption/new {item} (ask Claude again) */
export async function editCaption(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const id = okItem(b.item), caption = str(b.caption, 2200);
  if (!caption) fail("Write a caption, or press New caption.");
  return mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it) fail("That post isn't on the schedule.", 404);
    if (!captionEditable(it, now)) fail("Its caption is fixed now: it posts in under 10 minutes, or it already went.", 409, "frozen");
    it.caption = caption; it.captionBy = by || "you"; if (it.status === "needs_caption") it.status = "scheduled"; delete it.captionError; delete it.captionErrorAt; it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, caption, status: it.status } };
  });
}
export async function newCaption(store, body, now) {
  const id = okItem(body && body.item);
  return mutate(store, POSTS, { items: [] }, (doc) => {
    const items = list(doc), it = items.find((x) => x.id === id);
    if (!it) fail("That post isn't on the schedule.", 404);
    if (!captionEditable(it, now)) fail("Its caption is fixed now: it posts in under 10 minutes, or it already went.", 409, "frozen");
    it.caption = ""; it.status = "needs_caption"; delete it.captionBy; delete it.captionError; delete it.captionErrorAt; it.updatedAt = now;
    return { replace: { items }, value: { ok: true, item: id, status: it.status } };
  });
}

/* ---------- made-up data (?sample=1) ---------- */
export function sample(now) {
  const H = 3600000, D = 86400000, tz = TZ_DEFAULT, today = dayOf(now, tz);
  const tt = "tiktok:good_scandal", ig = "instagram:badscandalfans";
  const base = (id, pl, h) => ({ ...newAccount(pl, h, "pgsample01"), id, pageName: "Movie edits", label: accLabel(id) });
  const accounts = [
    { ...base(tt, "tiktok", "good_scandal"), status: "warming", warmDay: 3, warmDaysNeeded: 7, postDay: 0, nextSession: now + 2 * H, heard: now - 40000, scheduled: 0, posted: 0,
      totals: { posts: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0 }, health: { at: now - 5 * H, status: "completed", text: "No restrictions." }, needs: "" },
    { ...base(ig, "instagram", "badscandalfans"), status: "posting", warmDay: 7, warmDaysNeeded: 7, postDay: 4, nextSession: now + 3 * H, heard: now - 40000, scheduled: 2, posted: 3,
      totals: { posts: 3, views: 18400, likes: 1210, comments: 48, shares: 95, saves: 130 }, health: { at: now - 6 * H, status: "completed", text: "No restrictions." }, needs: "" },
  ];
  const schedule = [
    { id: "swarm1", account: tt, kind: "warm", at: now + 2 * H, day: today, status: "scheduled" },
    { id: "spost1", account: ig, kind: "post", at: now + 5 * H, day: today, status: "scheduled", edit: "sample-edit-1", caption: "Some loves are worth the wait. #movieedits #romance", captionBy: "Claude", hq: true },
    { id: "spost2", account: ig, kind: "post", at: now + 26 * H, day: addDays(today, 1), status: "needs_caption", edit: "sample-edit-2", caption: "", hq: true },
    { id: "spost0", account: ig, kind: "post", at: now - 20 * H, day: addDays(today, -1), status: "verified", edit: "sample-edit-0", caption: "", hq: true, postUrl: "https://www.instagram.com/reel/sample/",
      stats: { views: 9100, likes: 640, comments: 21, shares: 44, saves: 70, retention5s: 71, retentionEnd: 23, readAt: now - 2 * H }, verified: "verified" },
    { id: "spostf", account: ig, kind: "post", at: now - 44 * H, day: addDays(today, -2), status: "failed", edit: "sample-edit-f", note: "Instagram showed a pop-up the phone couldn't close.", hq: true },
  ];
  const activity = [
    { id: "sa1", account: tt, at: now - 3 * H, kind: "warming", status: "completed", durationSec: 420, summary: { videos: 31, likes: 0, saves: 0, follows: 0, searches: ["movie edits"] }, text: "Searched movie edits and watched 31 videos.", shots: [] },
    { id: "sa2", account: tt, at: now - 5 * H, kind: "health", status: "completed", text: "No restrictions.", shots: [] },
    { id: "sa3", account: tt, at: now - 9 * H, kind: "warming", status: "completed", durationSec: 380, summary: { videos: 24, likes: 0, saves: 0, follows: 0, searches: ["romantic movie edits"] }, text: "Searched romantic movie edits and watched 24 videos.", shots: [] },
  ];
  const phones = [{ udid: "00000000-SAMPLE0000000", name: "Farm 1", model: "iPhone 12", ios: "26.5", online: true, battery: 100, charging: true, wifi: false, busy: { kind: "warm", item: "swarm0", since: now - 4 * 60000 }, accounts: [tt, ig], next: schedule[0] }];
  return { sample: true, now, timezone: tz, windows: WINDOWS_DEFAULT, online: true, lastSync: now - 40000, phones, accounts, schedule,
    counts: { scheduled: 2, running: 0, posted: 1, failed: 1, cancelled: 0 }, needs: [], log: [], activity, sampleNote: "Made-up farm: nothing here is real." };
}
export function sampleAccount(now, id) {
  const s = sample(now);
  const a = s.accounts.find((x) => x.id === id) || s.accounts[0];
  return { sample: true, now, timezone: s.timezone, account: a, schedule: s.schedule.filter((r) => r.account === a.id), activity: s.activity.filter((x) => x.account === a.id),
    posts: s.schedule.filter((r) => r.account === a.id && r.kind === "post").map((r) => ({ id: r.id, account: r.account, edit: r.edit, status: r.status, day: r.day, at: r.at, stats: r.stats || null, postUrl: r.postUrl || "", verified: r.verified || "" })) };
}
