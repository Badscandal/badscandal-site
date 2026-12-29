/* HQ › Accounts › a YouTube account: what Laura did, recorded by Laura (8 Dec 2026). Luke: "the youtubes should also
   remove the run by luke or whoever section and we should have a green light letting us know laura is on it and health
   should also be recorded by laura, nothing should be recorded by hand for the yt either everything we need laura to do
   like recording and logging her activity when everything is posted she writes that and when she picked up the video and
   posted it in the youtube accounts activity section ... i want her to be able to add a note to the schedule on the day
   when she uploads the youtube video ... i also want to recevie notifications when videos are uploaded and confirmed."

   Kept here (no YouTube API: Laura says what she did, HQ keeps it and shows it):
     banks/lauralog.json   { items: [{id, at, page, kind, edit?, url?, text, ok}] }  her activity, newest last (LOG_MAX)
                           kind: push (HQ pushed her a due edit, 10 Dec 2026) | pickup (HQ handed her the edit) | upload (upload_done uploaded) | failed (upload_done
                           failed) | complete (post_complete) | issue (report_issue on YouTube) | health (youtube_health)
                           | note (schedule_note) | stats (log_youtube_stats: the channel's totals; the numbers themselves
                           are kept in farm/totals.json, totals.mjs)
     banks/ythealth.json   { items: [{id, at, page, state ok|warning|problem, subscribers?, views48h?, note, by}] }
     banks/schednotes.json { items: [{id, day, page?, edit?, note, by, at}] }   her notes on a day of the Schedule
   And on the staff desk store (the notifications list and the push):
     laura-news.json       { items: [{key, text, at}] }  "YouTube: Touch Me uploaded on @x", "All three posted: Touch Me";
                           staff.mjs waitingOnLuke shows each for NEWS_HOURS as a notification (nothing to answer), and
                           the push sweep (push.mjs) sends each key once, under its 10-minute and quiet-hours rules. */
import { mutate, secretIn, StaffError } from "./staff.mjs";
import { cleanLine } from "./edits.mjs";
import * as B from "./banks.mjs";
import * as T from "./totals.mjs";

export const LOG_KEY = "banks/lauralog.json";
export const HEALTH_KEY = "banks/ythealth.json";
export const NOTES_KEY = "banks/schednotes.json";
export const NEWS_KEY = "laura-news.json";
export const LOG_MAX = 1500, HEALTH_MAX = 400, NOTES_MAX = 600, NEWS_MAX = 60;
export const NEWS_HOURS = 48;
/* 8 Dec 2026: the green light was "checked HQ within ON_IT_MS"; since 10 Dec it follows HQ's pushes (lauraLight). Kept
   for the page's old field. */
export const ON_IT_MS = 2 * 3600000;
export const HEALTH_STATES = ["ok", "warning", "problem"];
const NOTHING_SAVED = "Nothing was saved.";
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const refuse = (m, code = "bad_request") => { throw new StaffError(m, code); };
const low = (s) => String(s || "").toLowerCase();
const items = (d) => (d && Array.isArray(d.items) ? d.items.filter((x) => x && typeof x === "object") : []);
const newId = (p, now) => p + now.toString(36) + Math.random().toString(36).slice(2, 6);
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const ieFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const ieParts = (ms) => Object.fromEntries(ieFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
const ieDay = (ms) => { const p = ieParts(ms); return p.year + "-" + p.month + "-" + p.day; };
const ieHm = (ms) => { const p = ieParts(ms); return p.hour + ":" + p.minute; };

export async function readLog(store) { return items(await store.get(LOG_KEY, { type: "json" }).catch(() => null)); }
export async function readHealth(store) { return items(await store.get(HEALTH_KEY, { type: "json" }).catch(() => null)); }
export async function readNotes(store) { return items(await store.get(NOTES_KEY, { type: "json" }).catch(() => null)); }

/* one line of her activity; a pickup is logged once per edit and niche (upload_queue hands it to her on every check) */
export async function logLaura(store, now, row) {
  const r = { id: newId("l", now), at: now, page: String(row.page || ""), kind: row.kind, text: cleanLine(row.text, 300), ok: row.ok !== false,
    ...(row.edit ? { edit: String(row.edit) } : {}), ...(row.url ? { url: String(row.url).slice(0, 300) } : {}), ...(row.by ? { by: String(row.by).slice(0, 20) } : {}) };
  let added = false;
  await mutate(store, LOG_KEY, { items: [] }, (doc) => {
    const l = items(doc);
    if (r.kind === "pickup" && l.some((x) => x.kind === "pickup" && x.edit === r.edit && x.page === r.page)) return { skip: true };
    l.push(r);
    added = true;
    return { replace: { items: l.slice(-LOG_MAX) } };
  }).catch(() => {});
  return added ? r : null;
}

/* 29 Dec 2026: names = the accounts' current handles: a renamed channel is found by its new @ too, and shown with it */
const findPage = (pages, g, names = null) => {
  const live = pages.filter((p) => !p.retired), h = low(String(g).replace(/^@+/, ""));
  return live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || (names ? live.find((p) => B.nameMatches(p, g, names)) : null) ||
    live.find((p) => p.youtube && (low(p.youtube) === h || low(B.shownHandle(p, "youtube", names)) === h)) || null;
};
const whoOk = (bot) => { if (!["Laura", "Nova"].includes(bot)) refuse("Only Laura records the YouTube channels (Nova may). " + NOTHING_SAVED, "not_allowed"); };
const count = (v, what) => {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[\s,]/g, ""));
  if (!Number.isInteger(n) || n < 0 || n > 1e10) refuse(what + ": a whole number as YouTube Studio shows it (no K or M), or leave it out. " + NOTHING_SAVED);
  return n;
};

/* youtube_health {page, subscribers?, views_48h?, state, note?}: what YouTube Studio shows for one niche's channel */
export async function youtubeHealth(store, now, a) {
  whoOk(a.bot);
  const state = low(a.state);
  if (!HEALTH_STATES.includes(state)) refuse("state: ok (nothing wrong), warning (something to watch: a dip, a limited video, a notice) or problem (a strike, a restriction, a video taken down, lost monetisation). " + NOTHING_SAVED);
  const names = await B.readHandleNames(store), page = findPage(await B.readPages(store), String(a.page == null ? "" : a.page).trim(), names), yt = page ? B.shownHandle(page, "youtube", names) : "";
  if (!page) refuse(`No niche called "${cleanLine(a.page, 40)}" on HQ. upload_queue lists them with their ids. ${NOTHING_SAVED}`, "not_found");
  if (!page.youtube) refuse(B.shownName(page, names) + " has no YouTube channel on HQ yet, so there is no health to record. Report it with report_issue type no_channel instead. " + NOTHING_SAVED);
  const subscribers = count(a.subscribers, "subscribers"), views48h = count(a.views_48h, "views_48h");
  const note = cleanLine(a.note, 200);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  if (state !== "ok" && !note) refuse("note: one line saying what YouTube Studio shows, for a warning or a problem. " + NOTHING_SAVED);
  const row = { id: newId("h", now), at: now, page: page.id, state, ...(subscribers != null ? { subscribers } : {}), ...(views48h != null ? { views48h } : {}), note, by: a.bot };
  await mutate(store, HEALTH_KEY, { items: [] }, (doc) => ({ replace: { items: items(doc).concat(row).slice(-HEALTH_MAX) } }));
  const bits = [subscribers != null ? subscribers + " subscribers" : "", views48h != null ? views48h + " views in 48 h" : ""].filter(Boolean);
  await logLaura(store, now, { page: page.id, kind: "health", by: a.bot, ok: state !== "problem", text: HEALTH_WORD[state] + (bits.length ? " · " + bits.join(" · ") : "") + (note ? ". " + note : "") });
  return { saved: true, page: page.id, name: B.shownName(page, names), channel: "@" + yt, state, ...(subscribers != null ? { subscribers } : {}), ...(views48h != null ? { views_48h: views48h } : {}),
    recorded: ieDay(now) + " " + ieHm(now) + " Irish time",
    status: "Recorded: " + HEALTH_WORD[state].toLowerCase() + " on @" + yt + ". It shows on its page in HQ › Accounts" + (state === "problem" ? ", red. If it stops you uploading, also report_issue." : "."),
    shown_on: "badscandal.com/hq, Accounts › @" + yt + " (YouTube)" };
}
export const HEALTH_WORD = { ok: "Healthy", warning: "Something to watch", problem: "A problem" };

/* log_youtube_stats {page, views, subscribers, videos?} (9 Dec 2026; Luke: "laura we must have her log all the youtube
   numbers so that views counter moves up daily"): the channel's totals as YouTube Studio shows them, once a day. Kept in
   farm/totals.json under youtube:<channel handle> (the same history as the phone's TikTok and Instagram reads; the
   newest of the Irish day wins) and logged in that channel's activity. */
export async function youtubeStats(store, now, a) {
  whoOk(a.bot);
  const names = await B.readHandleNames(store), page = findPage(await B.readPages(store), String(a.page == null ? "" : a.page).trim(), names), yt = page ? B.shownHandle(page, "youtube", names) : "";
  if (!page) refuse(`No niche called "${cleanLine(a.page, 40)}" on HQ. upload_queue lists them with their ids. ${NOTHING_SAVED}`, "not_found");
  if (!page.youtube) refuse(B.shownName(page, names) + " has no YouTube channel on HQ yet, so there are no numbers to log. Report it with report_issue type no_channel instead. " + NOTHING_SAVED);
  const views = count(a.views, "views"), subscribers = count(a.subscribers, "subscribers"), videos = count(a.videos, "videos");
  if (views == null) refuse("views: the channel's total views, a whole number as YouTube Studio shows it (Analytics › Overview, lifetime). Never an estimate. " + NOTHING_SAVED);
  if (subscribers == null) refuse("subscribers: the channel's subscribers, a whole number as YouTube Studio shows it. Never an estimate. " + NOTHING_SAVED);
  const account = "youtube:" + low(page.youtube);
  const totals = { followers: subscribers, views, ...(videos != null ? { posts: videos } : {}), at: now };
  await T.record(store, [{ account, totals, by: a.bot }], now);
  const fmt = (n) => n.toLocaleString("en-GB");
  const text = "Channel numbers: " + fmt(views) + " views · " + fmt(subscribers) + " subscribers" + (videos != null ? " · " + fmt(videos) + " videos" : "");
  await logLaura(store, now, { page: page.id, kind: "stats", by: a.bot, text });
  return { saved: true, page: page.id, name: B.shownName(page, names), channel: "@" + yt, account, views, subscribers, ...(videos != null ? { videos } : {}),
    day: ieDay(now), recorded: ieDay(now) + " " + ieHm(now) + " Irish time",
    status: "Logged for " + ieDay(now) + " on @" + yt + ". Logging again today replaces today's numbers. They count in HQ's Home views and show on the channel's page.",
    shown_on: "badscandal.com/hq, Accounts › Home (Views) and Accounts › @" + yt + " (YouTube)" };
}

/* schedule_note {day, page?, edit?, note}: a line on a day of the Schedule (what she did that day: an upload, a delay) */
export async function scheduleNote(store, now, a) {
  whoOk(a.bot);
  const today = ieDay(now);
  const day = String(a.day == null || a.day === "" ? today : a.day).trim();
  if (!DAY_RE.test(day) || Number.isNaN(Date.parse(day + "T12:00:00Z"))) refuse("day: YYYY-MM-DD, the Irish day it is about (today by default). " + NOTHING_SAVED);
  if (day < addDays(today, -7) || day > addDays(today, 1)) refuse("day: within the last 7 days, today or tomorrow. " + NOTHING_SAVED);
  const note = cleanLine(a.note, 300);
  if (!note) refuse("note: one or two lines saying what you did that day (e.g. \"Uploaded the Touch Me edit to @x at 14:05, public now\"). " + NOTHING_SAVED);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  let page = null, names = null;
  if (a.page != null && a.page !== "") {
    names = await B.readHandleNames(store);
    page = findPage(await B.readPages(store), String(a.page).trim(), names);
    if (!page) refuse(`No niche called "${cleanLine(a.page, 40)}" on HQ. Leave page out, or use an id from upload_queue. ${NOTHING_SAVED}`, "not_found");
  }
  const edit = a.edit == null || a.edit === "" ? "" : String(a.edit).trim();
  if (edit && !NAME_RE.test(edit)) refuse("edit: the edit id HQ gave you, or leave it out. " + NOTHING_SAVED);
  const row = { id: newId("n", now), day, note, by: a.bot, at: now, ...(page ? { page: page.id } : {}), ...(edit ? { edit } : {}) };
  await mutate(store, NOTES_KEY, { items: [] }, (doc) => ({ replace: { items: items(doc).concat(row).slice(-NOTES_MAX) } }));
  await logLaura(store, now, { page: page ? page.id : "", kind: "note", edit, by: a.bot, text: (day === today ? "" : "Note for " + day + ": ") + note });
  return { saved: true, id: row.id, day, ...(page ? { page: page.id, name: B.shownName(page, names) } : {}), ...(edit ? { edit } : {}),
    status: "Noted on " + day + " in the Schedule. Luke sees it when he opens that day.", shown_on: "badscandal.com/hq, Accounts › Schedule (Day view)" };
}

/* the light on a YouTube account. 10 Dec 2026 (HQ pushes her each video, yt-release.mjs pushInfo): it no longer depends
   on how often she checks. info = { lastAt: her last upload or answered push there, late: the push (ms) she hasn't
   uploaded within 30 minutes, red: the push of an edit that went red }. Green "Laura is on it" while nothing HQ pushed
   is overdue, amber "Laura hasn't answered HQ's push from HH:MM", red after two pushes, or when she lost access. */
export function lauraLight(page, info, now) {
  const i = typeof info === "number" ? { lastAt: info } : info || {};
  const acc = page ? B.accessOf(page, "youtube") : { state: "none" };
  if (page && !page.youtube) return { tone: "warn", state: "missing", text: "No YouTube channel yet: add it in Accounts" };
  if (acc.state === "lost") return { tone: "bad", state: "lost", text: "Laura lost access to this channel" + (acc.note ? ": " + acc.note : "") };
  if (acc.state !== "ok") return { tone: "warn", state: "waiting", text: "Waiting for Laura to confirm she can get into the channel" };
  const when = (t) => ieHm(t) + (ieDay(t) === ieDay(now) ? "" : " on " + ieDay(t));
  if (i.red) return { tone: "bad", state: "red", text: "Laura hasn't uploaded after two pushes from HQ (first " + when(i.red) + ")", at: i.red };
  if (i.late) return { tone: "warn", state: "late", text: "Laura hasn't answered HQ's push from " + when(i.late), at: i.late };
  return { tone: "ok", state: "on", text: "Laura is on it", ...(i.lastAt ? { at: i.lastAt } : {}) };
}

/* ---------- Luke's notifications (staff desk store) ---------- */
export async function addNews(staffStore, now, n) {
  if (!staffStore || !n || !n.key) return false;
  let added = false;
  await mutate(staffStore, NEWS_KEY, { items: [] }, (doc) => {
    const l = items(doc);
    if (l.some((x) => x.key === n.key)) return { skip: true };
    l.push({ key: String(n.key).slice(0, 160), text: cleanLine(n.text, 160), at: new Date(now).toISOString() });
    added = true;
    return { replace: { items: l.slice(-NEWS_MAX) } };
  }).catch(() => {});
  return added;
}
