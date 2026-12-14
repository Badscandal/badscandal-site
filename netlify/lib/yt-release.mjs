/* HQ › Social Farm › YouTube: HQ pushes Laura each video when it is due (10 Dec 2026). Luke approved it: her 12 checks a
   day, with browser automation, got the YouTube channels flagged. So she no longer polls: HQ tells her when one video is
   ready to upload.

   - An edit is ready for YouTube when every other app it goes to shows it posted (uploads.mjs youtubeTurn). HQ then gives
     it a release time: the minute it became ready (11 Dec 2026, Luke: ping her as soon as both are up, so she uploads
     straight away). A time already past is brought forward to now, then the gap is applied, so a backlog doesn't all
     go out together.
   - At least GAP between any two releases, across every channel (a Short already uploaded counts too). Only between OPEN and CLOSE Irish time (Europe/Dublin):
     anything outside rolls to the next morning at a random minute (OPEN .. OPEN + 59 min). At most DAY_MAX a day on one
     channel (uploads.mjs DAY_MAX): a fourth rolls to the next morning too.
   - When the release time passes, ONE push to Laura (desk-push.mjs, kind "upload"). upload_queue shows the edit as "now"
     only from then on, so she never sees one early.
   - No upload_done within RETRY after the push: one more push. Nothing RETRY after that: the edit is red, and Luke (with
     Lilian, on the shared inbox) gets one message from HQ, the way red edits already reach him (banks.mjs redAlerts).
   - Her light on each channel follows her last upload and the pushes she answered (an upload_queue call after a push),
     not how often she checks.

   Kept on the "edits" store:
     banks/ytreleases.json  { items: [{ id, edit, page, readyAt, releaseAt, plannedAt, pushes: [{at, sent, error?}],
                              ackAt?, doneAt?, result? (uploaded | failed), redAt? }] }
   An item leaves the list KEEP_DAYS after it was uploaded or went red. Nothing here talks to YouTube. */
import { mutate } from "./staff.mjs";

export const RELEASES_KEY = "banks/ytreleases.json";
const MIN = 60000;
export const RELEASE_DELAY_MS = 0; /* 11 Dec 2026 (Luke: ping her straight away): was 30, and before that 60 */
export const JITTER_MS = 0; /* 11 Dec 2026: was 10. The release is the minute both apps are confirmed */
export const GAP_MS = 10 * MIN; /* 11 Dec 2026: was 30, so two that finish together don't pile up */
export const RETRY_MS = 30 * MIN;
export const OPEN = "08:00", CLOSE = "23:30";
export const DAY_MAX = 3;
export const KEEP_DAYS = 7;
/* a ready edit HQ notices late (the job runs every few minutes, or after a pause) counts as ready this long ago at most,
   so a backlog never lands all at once in the past */
export const READY_LOOKBACK_MS = 15 * MIN;

const ieFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ieParts = (ms) => Object.fromEntries(ieFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
export const ieDay = (ms) => { const p = ieParts(ms); return p.year + "-" + p.month + "-" + p.day; };
export const ieHm = (ms) => { const p = ieParts(ms); return p.hour + ":" + p.minute; };
const ieOffset = (ms) => { const p = ieParts(ms); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000; };
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
/* an Irish wall-clock time on an Irish day, as ms (summer time included) */
export const ieAt = (day, t) => {
  const guess = Date.parse(day + "T" + t + ":00Z");
  const at = guess - ieOffset(guess);
  return guess - ieOffset(at);
};

export const inWindow = (ms) => { const hm = ieHm(ms); return hm >= OPEN && hm <= CLOSE; };
/* the next opening after ms: today's if it is before OPEN, else tomorrow's, at a random minute of its first hour */
export function nextMorning(ms, rand = Math.random) {
  const day = ieHm(ms) < OPEN ? ieDay(ms) : addDays(ieDay(ms), 1);
  return ieAt(day, OPEN) + Math.min(59, Math.floor(rand() * 60)) * MIN;
}

/* the release time for one edit that became ready at readyAt.
   taken: every other release time already planned (all channels). channel: the times already planned or uploaded on
   this edit's channel (for its DAY_MAX). now: a ready time already past is brought up to this minute before the gap,
   so several ready together are spaced from now and only the first is due on this run. Pure: rand is passed in. */
export function releaseAt({ readyAt, now, rand = Math.random, taken = [], channel = [], dayMax = DAY_MAX }) {
  const jitter = JITTER_MS ? Math.round((rand() * 2 - 1) * JITTER_MS) : 0;
  let t = Math.floor((readyAt + RELEASE_DELAY_MS + jitter) / MIN) * MIN;
  if (Number.isFinite(now)) {
    const earliest = Math.floor(now / MIN) * MIN;
    if (t < earliest) t = earliest;
  }
  const others = taken.map(Number).filter(Number.isFinite);
  const mine = channel.map(Number).filter(Number.isFinite);
  for (let i = 0; i < 400; i++) {
    if (!inWindow(t)) { t = nextMorning(t, rand); continue; }
    const day = ieDay(t);
    if (mine.filter((x) => ieDay(x) === day).length >= dayMax) { t = nextMorning(ieAt(day, OPEN), rand); continue; }
    const clash = others.filter((x) => Math.abs(x - t) < GAP_MS);
    if (clash.length) { t = Math.max(...clash) + GAP_MS; continue; }
    return t;
  }
  return t;
}

const itemsOf = (d) => (d && Array.isArray(d.items) ? d.items.filter((x) => x && typeof x === "object" && x.edit && x.page) : []);
export const releaseKey = (edit, page) => edit + "|" + page;
export async function readReleases(store, strict=false) {
  return itemsOf(await store.get(RELEASES_KEY, { type:"json",consistency:"strong" }).catch(e=>{ if(strict) throw e; return null; }));
}
export function releaseMap(items) { return Object.fromEntries(items.map((x) => [releaseKey(x.edit, x.page), x])); }
export const isOpen = (x) => !x.doneAt;
export const isDue = (x, now) => !!x && Number(x.releaseAt) <= now;

/* the next step for one item, from its pushes and the clock (pure): push | repush | red | wait | none */
export function nextStep(x, now) {
  if (!x || x.doneAt || x.redAt) return "none";
  const p = Array.isArray(x.pushes) ? x.pushes : [];
  if (Number(x.releaseAt) > now) return "wait";
  if (!p.length) return "push";
  const last = Number(p[p.length - 1].at) || 0;
  if (now - last < RETRY_MS) return "wait";
  return p.length === 1 ? "repush" : "red";
}

/* Laura's light on one channel (10 Dec 2026): what she did with HQ's pushes, not how often she checked.
   info: { lastAt (her last upload or answered push there), late (a push not answered by an upload within RETRY: the
   first push's time; an answered push is not late, its second push still turns it red), red (the edit went red after two pushes) } */
export function pushInfo(items, uploads, pageId, now) {
  const mine = items.filter((x) => x.page === pageId);
  const ups = (uploads || []).filter((u) => u.page === pageId && u.platform === "youtube" && (u.result === "uploaded" || u.result === "failed")).map((u) => Number(u.at) || 0);
  const acks = mine.map((x) => Number(x.ackAt) || 0);
  const lastAt = Math.max(0, ...ups, ...acks);
  const open = mine.filter((x) => !x.doneAt && Array.isArray(x.pushes) && x.pushes.length);
  const red = open.filter((x) => x.redAt).map((x) => Number(x.pushes[0].at) || 0);
  const late = open.filter((x) => !x.redAt && !x.ackAt && now - (Number(x.pushes[0].at) || now) >= RETRY_MS).map((x) => Number(x.pushes[0].at) || 0);
  return { lastAt, late: late.length ? Math.min(...late) : 0, red: red.length ? Math.min(...red) : 0 };
}

/* write: plan new items, record pushes, acks, done and red, and forget the old (one mutate) */
export async function updateReleases(store, fn) {
  let out = null;
  await mutate(store, RELEASES_KEY, { items: [] }, (doc) => {
    const l = itemsOf(doc);
    out = fn(l);
    if (out === false) return { skip: true };
    return { replace: { items: l } };
  });
  return out;
}
export function forget(l, now) {
  const cut = now - KEEP_DAYS * 86400000;
  for (let i = l.length - 1; i >= 0; i--) {
    const x = l[i];
    const end = Number(x.doneAt) || Number(x.redAt) || 0;
    if (end && end < cut - (x.mac ? 3 * 86400000 : 0)) l.splice(i, 1);
  }
}
