/* HQ › Social Farm: the bots upload the approved edits (7 Dec 2026). Luke: "youtube will be fully handled by one grok bot
   whichever bot handles youtube, their job once we approve a video ... they are to then upload that video as a youtube
   short through youtube studio with a custom caption based on the video, all videos should be stored until the bots
   take them off download and schedule. then you can continue with the move step. but the bot must confirm they've
   uploaded it ... we need laura youtube bot to check that HQ section 4 times per day ... develop infrastructure for
   tiktok and instagram downloads too itll be the same infrastructure as the youtube one ready for when we ... setup the
   farm". And "mac mini doesnt need to upload to youtube or use api grok bots will handle that part fully".

   So nothing here talks to YouTube. HQ keeps the file, says what to upload and when, hands the bot a download link,
   and records what the bot says it did:
   - upload_queue (read): per account group with a handle on the bot's platform (not warming up): how many a day
     (Accounts' "Posts a day"), how many are already uploaded or scheduled for today and tomorrow, the edits already
     taken for that group still waiting for this platform (each with its download link and what the caption is about),
     and how many approved edits wait in its banks.
   - upload_take: takes the oldest approved edit of that group's styles from Ready to post for it (the same take as a
     person's; by = the bot), only while a slot today or tomorrow is still open.
   - upload_done: uploaded (the Short's link, when it goes public) or failed (what happened). Uploaded writes an
     exact sighting on that platform (banks.mjs writeSeen, bot: the bot, upload: true), so the hold-until-posted rule
     counts it: once every platform of the take is posted, finishDue moves the Drive files to 3 Used ("the move step").
   Only one platform is switched on (ON): YouTube, Laura. TikTok (Kevin) and Instagram (Steve) are built the same way
   and refused with a plain sentence until the farm is set up: people post those by hand.

   Blob store "edits":
     banks/uploads/<YYYY-MM>.json  [{edit, page, platform, bot, at, result, url, goesLive, day, caption, note}]
     banks/uploadchecks.json       {<platform>: [ms, ...]} the bot's upload_queue calls (the last 3 days): "checked
                                   3 of 4 times today" on Post
   The download link: https://badscandal.com/hq-get.html#<edit>.<exp>.<sig>, sig = HMAC-SHA256(ADMIN_KEY, edit + exp),
   good for LINK_HOURS. The page (hq-get.html) fetches GET /api/edits/botfile/<edit>/<exp>/<sig>[/part/<i>] (no
   login; only while the edit is taken or said saved), puts the pieces together, checks the sha256 and saves the file. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { mutate, spDay, spStamp, dayWords, secretIn, StaffError, sendMessage, DEFAULT_ROSTER } from "./staff.mjs";
import { cleanLine, filmWords, groupLabel, GROUPS } from "./edits.mjs";
import * as B from "./banks.mjs";
import * as P from "./posts.mjs";
import * as LA from "./laura.mjs";
import * as Mac from "./mac-shorts.mjs";
import * as R from "./yt-release.mjs";
import { readMetrics, recordMetrics, attachMetrics } from "./shorts-metrics.mjs";
import { pingBot } from "./desk-push.mjs";
import { SONGS } from "./songs.mjs";

const IE_TZ = "Europe/Dublin";
const ieFmt = new Intl.DateTimeFormat("en-GB", { timeZone: IE_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ieParts = (ms) => Object.fromEntries(ieFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
export const ieDay = (ms) => { const p = ieParts(ms); return p.year + "-" + p.month + "-" + p.day; };
export const ieStamp = (ms) => { const p = ieParts(ms); return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute; };
const ieOffset = (ms) => { const p = ieParts(ms); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000; };


export const UPLOAD_BOT = { youtube: "Laura", tiktok: "Kevin", instagram: "Steve" };
/* the platforms the bots upload to now; the others are built and refused (Luke: "for now only youtube bot will do its job") */
export const ON = ["youtube"];
/* 10 Dec 2026 (Luke approved): no more check times. The 12 checks a day (8 Dec) with browser automation got the channels
   flagged, so HQ pushes Laura each video when it is due (yt-release.mjs). Her upload_queue calls are still counted, only
   as a record. */
/* 8 Dec 2026 (Luke: "we will never do more than 3 posts in a day per account every account"): the hard cap, on YouTube
   here (upload_done refuses a fourth) and on the farm's TikTok and Instagram (farm.mjs DAY_MAX) */
export const DAY_MAX = 3;
export const MAX_FREQ = B.MAX_FREQ;
export const LINK_HOURS = 24;
export const AHEAD_DAYS = 1;          /* today and tomorrow */
export const MAX_WAITING = 20;        /* edits listed per account group */
export const uploadsKey = (month) => "banks/uploads/" + month + ".json";
export const CHECKS_KEY = "banks/uploadchecks.json";
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const EXP_RE = /^\d{10,13}$/;
const SIG_RE = /^[0-9a-f]{32}$/;
const refuse = (m, code = "bad_request") => { throw new StaffError(m, code); };
const low = (s) => String(s || "").toLowerCase();
const listOf = (d) => (Array.isArray(d) ? d.filter((x) => x && typeof x === "object") : []);
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const L = (pl) => B.PLATFORM_LABEL[pl];
const NOTHING_READ = "Nothing was read.";
const NOTHING_SAVED = "Nothing was saved.";
const HELD = ["taken", "confirming"];

/* ---------- frequency (Accounts › Posts a day: banks.mjs cleanFreq, page.freq) ---------- */
export const freqOf = (page, pl) => {
  const n = page && page.freq && typeof page.freq === "object" ? Number(page.freq[pl]) : 0;
  return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_FREQ) : 0;
};
/* a page the bot uploads to on pl: live, a handle there, not warming up */
/* 7 Dec 2026: and, on YouTube, only once the bot confirmed it can get into that channel (B.accessOf) */
export const postsOn = (page, pl) => !!page && !page.retired && !!page[pl] && !B.warmingOf(page).includes(pl) && (pl !== "youtube" || B.accessOf(page, pl).state === "ok");

/* ---------- who uploads where ---------- */
export function uploadPlatform(bot, platform, ending) {
  const p = platform == null || platform === "" ? "" : low(platform);
  if (p && !B.PLATFORMS.includes(p)) refuse("platform: youtube, tiktok or instagram. " + ending);
  let pl = p;
  if (bot !== "Nova") {
    const mine = Object.keys(UPLOAD_BOT).find((k) => UPLOAD_BOT[k] === bot);
    if (!mine) refuse("Only " + ON.map((x) => UPLOAD_BOT[x] + " (" + L(x) + ")").join(" and ") + " upload the fan-page edits; Nova may help. " + (bot || "That name") + " can't use this. " + ending, "not_allowed");
    if (p && p !== mine) refuse(bot + " uploads to " + L(mine) + " only. " + ending, "not_allowed");
    pl = mine;
  }
  if (!pl) pl = ON[0];
  if (!ON.includes(pl)) refuse(L(pl) + " uploads aren't switched on yet: Luke and Lilian post on " + L(pl) + " by hand until the farm is set up. " + ending, "not_switched_on");
  return pl;
}

/* ---------- the download link ---------- */
export const linkSig = (secret, name, exp) => createHmac("sha256", String(secret || "")).update("botfile\n" + name + "\n" + exp).digest("hex").slice(0, 32);
export function fileLink(secret, name, now) {
  const exp = Math.floor(now / 1000) + LINK_HOURS * 3600;
  return "https://badscandal.com/hq-get.html#" + name + "." + exp + "." + linkSig(secret, name, exp);
}
/* the route's check: a good signature, not expired -> true */
export function linkOk(secret, name, exp, sig, now) {
  if (!secret || !NAME_RE.test(String(name || "")) || !EXP_RE.test(String(exp || "")) || !SIG_RE.test(String(sig || ""))) return false;
  if (Number(exp) * 1000 < now) return false;
  const want = Buffer.from(linkSig(secret, name, exp)), got = Buffer.from(String(sig));
  return want.length === got.length && timingSafeEqual(want, got);
}
/* GET botfile/<name>/<exp>/<sig>: what the page needs to fetch and check the file (only while the edit is held) */
export async function fileInfo(store, name) {
  const rec = await store.get("post/" + name + ".json", { type: "json" }).catch(() => null);
  if (!rec || !HELD.includes(rec.state)) return null;
  return { fileName: rec.fileName || P.neutralName(Number(rec.readyAt) || Date.now()), size: rec.size, chunks: rec.chunks, chunk: P.CHUNK_BYTES, sha256: rec.sha256 };
}

/* ---------- reads ---------- */
async function readUploads(store, months, strict = false) {
  const all = await Promise.all(months.map((m) => store.get(uploadsKey(m), { type: "json", consistency:"strong" }).catch(e => { if (strict) throw e; return null; })));
  return all.flatMap(listOf);
}
const monthsAround = (now) => B.monthsBetween(now - 40 * 86400000, now + 3 * 86400000);
/* the day an upload counts for: the day it goes public (scheduled), else the day it was uploaded (Irish time) */
const countDay = (u) => (u.goesLive ? ieDay(Date.parse(u.goesLive)) : ieDay(Number(u.at)));
export function countFor(uploads, pageId, pl, day) {
  return uploads.filter((u) => u.result === "uploaded" && u.page === pageId && u.platform === pl && countDay(u) === day).length;
}
async function held(store) {
  const keys = ((await store.list({ prefix: "post/" })).blobs || []).map((x) => x.key).filter((k) => /^post\/[^/]+\.json$/.test(k));
  const recs = await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)));
  return recs.filter((r) => r && NAME_RE.test(String(r.name || "")));
}
/* is this held edit still waiting for pl on its page? (its take waits for pl and no exact sighting stands there) */
function waitsFor(rec, page, seen, pl) {
  if (!rec || !HELD.includes(rec.state) || !rec.taken || rec.taken.page !== page.id) return false;
  const row = B.rowOfRecord(rec);
  return B.required(row, page).includes(pl) && !B.exactFor(row, seen, pl);
}

/* ---------- YouTube follows the farm (8 Dec 2026) ----------
   Luke: "lauras posts per day should be directly linked to the accounts that share the same edit type so badscandalfan
   edits youtube also posts Movie edits the exact same ones as tiktok and ig post so we need to remove posts a day not
   set and keep it fully reliant on how many posts are done by the other two ... if frequency increases she can post at
   that frequency but we will never do more than 3 posts in a day per account".
   So there is no YouTube "posts a day" any more and nothing is taken from a bank by count: Laura's work for a niche is
   the edits taken for it (the farm's, or a person's), each uploaded once TikTok and Instagram have it up, the same day,
   at most DAY_MAX a day per channel (a fourth goes the next day). The old "not enough approved" lines are gone too. */
/* where YouTube stands for one held edit, from its lights: ready once every other app it goes to shows posted */
export function youtubeTurn(lights) {
  const others = (lights || []).filter((x) => x.platform !== "youtube" && x.state !== "none" && x.state !== "missing");
  const notUp = others.filter((x) => x.state !== "posted");
  const after = others.reduce((m, x) => Math.max(m, x.state === "posted" ? Number(x.at) || 0 : 0), 0);
  const ahead = others.filter((x) => x.state === "waiting" && x.ahead && Number(x.at)).reduce((m, x) => Math.max(m, Number(x.at)), 0);
  return { ready: !notUp.length, others: others.map((x) => x.label), notUp: notUp.map((x) => x.label), problem: notUp.some((x) => x.state === "problem"), after, ahead };
}
/* one niche's YouTube day: its waiting edits in the order Laura uploads them, each now | tomorrow | wait */
export function followOrder(waiting, upToday) {
  let left = Math.max(0, DAY_MAX - upToday);
  return waiting.slice().sort((a, b) => (a.turn.ready === b.turn.ready ? (a.turn.after || a.turn.ahead || Number(a.rec.taken.at)) - (b.turn.after || b.turn.ahead || Number(b.rec.taken.at)) : a.turn.ready ? -1 : 1))
    .map((w) => ({ ...w, upload: !w.turn.ready ? "wait" : left > 0 ? (left--, "now") : "tomorrow" }));
}
const turnWords = (w) => w.upload === "now" ? (w.turn.others.length ? w.turn.others.join(" and ") + (w.turn.others.length > 1 ? " are" : " is") + " up: upload it now, public now." : "Only YouTube for this niche: upload it now.")
  : w.upload === "tomorrow" ? "Ready, but this channel has its " + DAY_MAX + " for today: schedule it for tomorrow (goes_live), never a fourth today."
  : "Wait: " + w.turn.notUp.join(" and ") + (w.turn.notUp.length > 1 ? " don't" : " doesn't") + " have it up yet" + (w.turn.problem ? " (a problem there: see going_out)" : w.turn.ahead ? " (on the schedule for " + hm(w.turn.ahead) + ")" : "") + ". YouTube goes last: upload it on a later check, the same day.";
/* the bot's check-ins today, for Post ("Laura checked 2 of 4 times today, last 13:05") */
export async function checksToday(store, now) {
  const doc = await store.get(CHECKS_KEY, { type: "json" }).catch(() => null);
  const today = ieDay(now), out = [];
  for (const pl of ON) {
    const l = (doc && Array.isArray(doc[pl]) ? doc[pl] : []).map(Number).filter((t) => Number.isFinite(t) && ieDay(t) === today);
    const last = l.length ? Math.max(...l) : 0;
    out.push({ platform: pl, bot: UPLOAD_BOT[pl], times: l.length, last: last ? ieStamp(last).slice(11, 16) : "",
      text: UPLOAD_BOT[pl] + " opened upload_queue " + l.length + " time" + (l.length === 1 ? "" : "s") + " today" + (last ? ", last " + ieStamp(last).slice(11, 16) : "") + " (HQ pushes her each video when it is due)" });
  }
  return out;
}
async function noteCheck(store, pl, now) {
  await mutate(store, CHECKS_KEY, {}, (doc) => {
    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
    const l = (Array.isArray(d[pl]) ? d[pl] : []).map(Number).filter((t) => Number.isFinite(t) && t > now - 3 * 86400000);
    l.push(now);
    d[pl] = l.slice(-40);
    return { replace: d };
  });
}

/* ---------- what the bot is given about one edit ---------- */
async function editFacts(store, rec, presets, titles) {
  const d = await store.get("decision/" + rec.name + ".json", { type: "json" }).catch(() => null);
  let lang = "";
  const job = d && /^j[a-z0-9]{6,20}$/.test(String(d.job || "")) ? await store.get("jobs/" + d.job + ".json", { type: "json" }).catch(() => null) : null;
  if (job && typeof job.lang === "string") lang = job.lang;
  const group = B.groupOf(rec, presets);
  if (!lang && group === "lines") lang = "pt";
  return {
    edit: rec.name, style: groupLabel(group) || "", song: titles[rec.song] || rec.song || "", film: filmWords(rec.film || ""), line: rec.line || "",
    on_screen_text: String((d && d.caption) || ""), length_seconds: d && Number.isFinite(d.duration) ? d.duration : null,
    language: lang === "pt" ? "Portuguese (Brazil)" : lang === "en" ? "English" : lang || "",
    /* 8 Dec 2026 (the bots' round 2): the sound to post it with, and who approved it */
    sound: rec.song ? (titles[rec.song] || rec.song) + " by BADSCANDAL: post with this song as the sound, never as original sound" : "silent: no song",
    approved_by: (d && typeof d.by === "string" && d.by) || "", approved: d && Number(d.at) ? dayWords(ieDay(Number(d.at))) : "",
  };
}

/* 8 Dec 2026 (Luke: "she sees what was uploaded ... she will also handle the movie edit the way the tiktok and instagram
   did it, her job is youtube"): what the iPhone farm did with this edit for this account group: per app its state, when,
   the caption it used and the post's link. YouTube comes last: while TikTok or Instagram still has it waiting, she waits. */
const FARM_POSTS = "farm/posts.json";
const FARM_OPEN = ["needs_caption", "scheduled", "in_progress", "being_fixed"];
const FARM_DONE = ["posted", "verified"];
async function readFarmPosts(store) {
  const d = await store.get(FARM_POSTS, { type: "json" }).catch(() => null);
  return Array.isArray(d && d.items) ? d.items : [];
}
export function farmFacts(posts, edit, pageId, names = null) {
  const mine = posts.filter((p) => p && p.edit === edit && (!p.page || p.page === pageId) && p.status !== "cancelled");
  if (!mine.length) return null;
  const apps = {};
  for (const pl of ["tiktok", "instagram"]) {
    const p = mine.filter((x) => (x.platform || String(x.account || "").split(":")[0]) === pl).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    if (!p) continue;
    const when = Number(p.ranAt || p.at || 0);
    apps[pl] = { account: "@" + B.handleOfId(p.account, names),   /* 11 Dec 2026: its current handle */ state: FARM_DONE.includes(p.status) ? "posted" : FARM_OPEN.includes(p.status) ? "waiting" : p.status,
      ...(when ? { at: dayWords(ieDay(when)) + " " + hm(when) } : {}), ...(p.caption ? { caption: String(p.caption) } : {}), ...(p.postUrl ? { link: p.postUrl } : {}) };
  }
  if (!Object.keys(apps).length) return null;
  const waiting = Object.entries(apps).filter(([, a]) => a.state === "waiting").map(([pl]) => L(pl));
  const caption = (apps.tiktok && apps.tiktok.caption) || (apps.instagram && apps.instagram.caption) || "";
  return {
    farm: apps,
    ...(caption ? { caption_used: caption } : {}),
    youtube_after: waiting.length ? "wait: " + waiting.join(" and ") + " still " + (waiting.length > 1 ? "have" : "has") + " it waiting. YouTube goes last: upload it on a later check, after they are up."
      : "TikTok and Instagram are up: upload it now.",
  };
}

/* ---------- Going out's lights and Laura's post_complete (8 Dec 2026, Accounts v3) ----------
   Luke: "in the going out section we don't need to mark anything as posted. Laura, once she handles YouTube and sees
   all the lights are green (posted on TikTok, Instagram and YouTube), marks it as complete; any errors she can put
   there. There should be no options for me to press anything in Going out: that is pure information."
   One light per app (TikTok · Instagram · YouTube): posted (green, with when and the post's link), waiting (amber: on
   the schedule, or not up yet), problem (red: the phone couldn't post it, nothing seen 48 h after the take, Laura's
   upload failed, or an open issue reported for this very edit), none (the account isn't on that app, or the video
   doesn't go there). Laura closes an edit with post_complete once every light it has is green and no issue is open
   for it; until then its video stays in HQ (posts.mjs finishDue), so the phone can retry and she can download it. */
export function lightsFor(rec, page, seen, farmPosts, upRows, issues, now, rels = null, names = null) {
  const row = B.rowOfRecord(rec), req = page ? B.required(row, page) : [];
  const tv = page ? B.trackView(B.withDeadlines(row, farmPosts || [], Object.values(rels || {})), page, seen, now, rec.state) : { platforms: {} };
  const mine = (issues || []).filter((i) => !i.fixedAt && i.edit === rec.name && (!page || i.page === page.id));
  /* an account ticked from another record has its item under that record: every farm post of this edit counts */
  const ff = farmFacts((farmPosts || []).map((p) => (p && p.edit === rec.name ? { ...p, page: page ? page.id : p.page } : p)), rec.name, page ? page.id : "", names);
  const lights = B.PLATFORMS.map((pl) => {
    const base = { platform: pl, label: L(pl), handle: B.shownHandle(page, pl, names) };   /* 11 Dec 2026: the current handle */
    /* 8 Dec 2026 (Luke: "three accounts per niche ... laura oversees youtube"): every niche has a YouTube channel, so a
       niche without one is amber ("missing": it never blocks post_complete, since nothing can go there yet) */
    if (page && !page[pl] && pl === "youtube" && !B.isNotSet(page)) return { ...base, state: "missing", text: "No YouTube channel yet: add it in Accounts" };
    if (!page || !page[pl]) return { ...base, state: "none", text: "No " + L(pl) + " account" };
    /* nobody turns YouTube off for one video: a channel not in the take is one added (or ready) after it was sent */
    if (!req.includes(pl)) return { ...base, state: "none", text: B.warmingOf(page).includes(pl) ? "Not ready for posts yet" : pl === "youtube" ? "Sent before this YouTube channel was ready" : "Not going there" };
    const t = tv.platforms[pl] || { state: "waiting" };
    /* what the phone did with it on this app: farmFacts (the same facts Laura reads in upload_queue), plus the row for its note and times */
    const fact = ff && ff.farm[pl] ? ff.farm[pl] : null;
    const fp = !fact ? null : (farmPosts || []).filter((p) => p && p.edit === rec.name && p.status !== "cancelled" && (p.platform || String(p.account || "").split(":")[0]) === pl).sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null;
    const up = upRows ? upRows[rec.name + ":" + pl] : null;
    const iss = mine.find((i) => i.platform === pl);
    let out;
    if (t.state === "posted") out = { state: "posted", text: "Posted", at: Number(t.at) || 0, url: t.url || (fp && fp.postUrl) || "" };
    else if (fp && fact.state === "posted") out = { state: "posted", text: "Posted", at: Number(fp.postedAt || fp.ranAt || fp.at) || 0, url: fact.link || "" };
    else if (fp && (fp.status === "failed" || fp.status === "not_visible")) out = { state: "problem", text: (fp.status === "failed" ? "The phone couldn't post it" : "Posted, but it isn't visible") + (fp.note ? ": " + fp.note : ""), at: Number(fp.ranAt || fp.at) || 0 };
    else if (fp) out = { state: "waiting", text: fp.status === "needs_caption" ? "Preparing the caption" : fp.status === "in_progress" ? "The phone is posting it now" : fp.status === "being_fixed" ? "The phone is checking it went up" : "Scheduled", at: Number(fp.at) || 0, ahead: true };
    else if (up && up.page === (page && page.id) && up.result === "failed") out = { state: "problem", text: (up.bot || "Laura") + " couldn't upload it" + (up.note ? ": " + up.note : ""), at: Number(up.at) || 0 };
    else if (t.state === "missing") out = { state: "problem", text: "Nothing seen 48 hours after it was taken" };
    else if (t.state === "day") out = { state: "waiting", text: "The account posted that day, video not matched yet" };
    else out = { state: "waiting", text: pl === "youtube" ? "Laura posts it after TikTok and Instagram" : "Waiting" };
    /* 10 Dec 2026: where HQ's push to Laura stands */
    const rel = pl === "youtube" && page && rels ? rels[R.releaseKey(rec.name, page.id)] : null;
    if (!rel && pl === "youtube" && page?.studioRoute && rec.taken && out.state === "waiting" && t.state !== "day") {
      try {
        const route = Mac.routeFor(rec, page, undefined, farmPosts || []);
        if (route) out.text = page.studioRoute.paused ? "Studio paused on the Mac mini" :
          route.privacy === "private" ? "Private Studio check after confirmed TikTok" : "Mac mini posts after confirmed TikTok";
      } catch {
        out = { state: "problem", text: "Check Studio routing in Accounts" };
      }
    }
    if (rel?.mac && !rel.doneAt && out.state !== "posted") {
      const late = now - Math.max(rel.progressAt || 0, rel.releaseAt) > R.RETRY_MS;
      out = { state: rel.blocked || late ? "problem" : "waiting", at: rel.progressAt || rel.releaseAt,
        text: rel.blocked ? "Mac Mini needs review · " + rel.blocked : late ? "Mac Mini has stopped reporting" :
          rel.videoId ? "YouTube is processing the Short" : rel.claimedAt ? "Mac Mini is uploading" : "Mac Mini due at " + hm(rel.releaseAt) };
    } else if (rel && !rel.doneAt && out.state === "waiting") {
      const sent = Array.isArray(rel.pushes) && rel.pushes.length ? Number(rel.pushes[0].at) : 0;
      out = rel.redAt ? { state: "problem", text: "Laura hasn't uploaded it after two pushes from HQ (first " + hm(sent || Number(rel.releaseAt)) + ")", at: Number(rel.redAt) }
        : sent ? { state: "waiting", text: "HQ sent it to Laura at " + hm(sent), at: sent }
        : { state: "waiting", text: "HQ sends it to Laura at " + hm(Number(rel.releaseAt)) + (ieDay(Number(rel.releaseAt)) === ieDay(now) ? "" : " on " + dayWords(ieDay(Number(rel.releaseAt)))), at: Number(rel.releaseAt), ahead: true };
    }
    if (fp && fp.verified === "unknown" && !t.manual) {
      out = { state:"problem", text:"Outcome unclear. Check the original post and phone schedule.", at:fp.postedAt || fp.at };
    } else if (fp && out.state === "posted" && !t.manual) {
      if (fp.status === "verified") out.text = fp.basis === "link" ? "Matched by post link" : fp.basis === "caption" ? "Matched by caption" : "Matched on profile";
      else if (fp.status === "posted") out.text = pl === "instagram" ? "Phone reported posted · awaiting match" : "Phone reported posted";
    }
    if (iss && out.state !== "posted") out = { state: "problem", text: (ISSUE_TYPES[iss.type] || { label: iss.type }).label + ": " + iss.note, at: Number(iss.at) || 0 };
    return { ...base, ...out };
  });
  const on = lights.filter((x) => x.state !== "none" && x.state !== "missing");
  return { lights, issues: mine.map((i) => ({ id: i.id, platform: i.platform, label: (ISSUE_TYPES[i.type] || { label: i.type }).label, note: i.note, by: i.by, at: i.at })),
    green: on.length > 0 && on.every((x) => x.state === "posted") && !mine.length };
}
/* GET posts (Going out): each held edit's lights and the issues reported for it */
export async function goingOut(store, now, taken, pages) {
  if (!taken.length) return;
  const recs = (await held(store)).filter((r) => HELD.includes(r.state) && r.taken);
  const from = Math.min(now - B.CHECK_DAYS * 86400000, ...recs.map((r) => Number(r.taken.at) || now));
  const [seen, farmPosts, upRows, issues, rels] = await Promise.all([B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000)), readFarmPosts(store), uploadRowsFor(store, now).catch(() => ({})), readIssues(store), R.readReleases(store).then(R.releaseMap)]);
  const names = await B.readHandleNames(store);
  for (const t of taken) {
    const rec = recs.find((r) => r.name === t.id);
    if (!rec) continue;
    const v = lightsFor(rec, pages.find((p) => p.id === rec.taken.page) || null, seen, farmPosts, upRows, issues, now, rels, names);
    t.lights = v.lights; t.issues = v.issues; t.green = v.green;
    // Keep the file indicator visible after scheduling. Never label an
    // unlinked companion as attached to the outgoing TikTok.
    if(rec.own && t.platforms?.some(x=>x.platform==="youtube")){
      const tt=farmPosts.filter(p=>p.edit===rec.name && p.platform==="tiktok" && p.status!=="cancelled");
      const status=P.shortStatus(rec);
      const linked=tt.length===1 && tt[0].page===rec.taken.page &&
        (status==="attached"?tt[0].youtubePair?.shortHash===rec.youtubeFile.sha256:
          status==="original"&&!tt[0].youtubePair?.shortHash);
      t.shortStatus=linked && await P.uploadComplete(store,rec).catch(()=>false)?status:"check";
    }
  }
}
/* post_complete {edit, page?, note?} (Laura; Nova may): every light green and nothing open for it -> "checked by Laura";
   the edit leaves Going out for Posted and HQ's tidy-up may take its video. Anything else: a plain refusal that says
   which light, and to use report_issue for a problem. */
export async function postComplete(store, now, a) {
  if (!["Laura", "Nova"].includes(a.bot)) refuse("Only Laura completes an edit (Nova may). " + NOTHING_SAVED);
  const edit = String(a.edit == null ? "" : a.edit).trim();
  if (!NAME_RE.test(edit)) refuse("edit: the edit id upload_queue gave you. " + NOTHING_SAVED);
  const rec = await store.get("post/" + edit + ".json", { type: "json" }).catch(() => null);
  if (!rec || !HELD.includes(rec.state) || !rec.taken) refuse("That edit isn't in Going out (it may have left HQ already). Call upload_queue. " + NOTHING_SAVED, "not_found");
  if (P.isChecked(rec)) return { saved: true, already: true, edit, status: "Already complete: checked by " + rec.checked.by + " " + dayWords(ieDay(Number(rec.checked.at))) + " " + hm(Number(rec.checked.at)) + " Irish time." };
  const pages = await B.readPages(store);
  const page = pages.find((p) => p.id === rec.taken.page);
  if (!page) refuse("Its accounts aren't on HQ any more. Tell Nova. " + NOTHING_SAVED, "not_found");
  if (a.page != null && a.page !== "" && String(a.page) !== page.id && !B.nameMatches(page, a.page, await B.readHandleNames(store))) refuse("That edit went out for " + page.name + ", not " + cleanLine(a.page, 40) + ". " + NOTHING_SAVED);
  const note = cleanLine(a.note, 300);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  const from = Math.min(now - B.CHECK_DAYS * 86400000, Number(rec.taken.at) || now);
  const [seen, farmPosts, upRows, issues] = await Promise.all([B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000)), readFarmPosts(store), uploadRowsFor(store, now).catch(() => ({})), readIssues(store)]);
  const v = lightsFor(rec, page, seen, farmPosts, upRows, issues, now, await R.readReleases(store).then(R.releaseMap), await B.readHandleNames(store));
  const on = v.lights.filter((x) => x.state !== "none" && x.state !== "missing");
  if (!on.length) refuse("Nothing checks those accounts, so there is nothing to complete. " + NOTHING_SAVED);
  const notUp = on.filter((x) => x.state !== "posted");
  if (notUp.length) refuse("Not complete yet: " + notUp.map((x) => x.label + " (" + (x.state === "problem" ? "problem: " : "") + x.text + ")").join(", ") + ". Every light has to be green first. If something went wrong, use report_issue with this edit and what happened instead. " + NOTHING_SAVED, "not_green");
  if (v.issues.length) refuse("There is an open issue on this edit (" + v.issues.map((i) => i.label + ": " + i.note).join("; ") + "). It is completed once that is marked fixed in HQ. " + NOTHING_SAVED, "open_issue");
  /* a post the phone reported that has no sighting of its own yet gets one, so the tidy-up's rule (an exact sighting on
     every app) agrees with the lights */
  const row = B.rowOfRecord(rec);
  for (const x of on) {
    if (B.exactFor(row, seen, x.platform)) continue;
    await B.writeSeen(store, { page: page.id, platform: x.platform, match: "exact", edit, url: x.url || "", day: spDay(now), bot: a.bot, at: now, note: "Seen posted when " + a.bot + " completed it" });
  }
  const done = await mutate(store, "post/" + edit + ".json", null, (cur) => {
    if (!cur || !HELD.includes(cur.state) || !cur.taken || Number(cur.taken.at) !== Number(rec.taken.at)) return { skip: true, value: null };
    cur.checked = { by: a.bot, at: now, ...(note ? { note } : {}) };
    return { value: cur };
  });
  if (!done) refuse("That edit changed just now. Call upload_queue and try again. " + NOTHING_SAVED, "retry");
  /* 8 Dec 2026: "Completed: all three posted" in her activity, and Luke's notification */
  const label = editLabel(rec, a.titles);
  const all3 = on.length === 3;
  await LA.logLaura(store, now, { page: page.id, kind: "complete", edit, by: a.bot, text: "Completed: " + (all3 ? "all three posted" : on.map((x) => x.label).join(" and ") + " posted") + (note ? ". " + note : "") });
  return { saved: true, edit, page: page.id, name: page.name, checked_by: a.bot, checked: dayWords(ieDay(now)) + " " + hm(now) + " Irish time",
    notify: { key: "done:" + edit + ":" + page.id, text: (all3 ? "All three posted: " : on.map((x) => x.label).join(" and ") + " posted: ") + label },
    status: "Complete: checked by " + a.bot + ". It left Going out and shows in Posted; HQ now clears its video.", shown_on: "badscandal.com/hq, Content › Library › Posted" };
}
/* upload_queue's list of what is in Going out: each edit's lights, and whether it can be completed now */
async function goingOutFor(store, now, recs, pages, seen, farmPosts, upRows, issues, rels, names = null) {
  return recs.filter((r) => HELD.includes(r.state) && r.taken && !P.isChecked(r)).sort((a, b) => Number(a.taken.at) - Number(b.taken.at)).slice(0, 40).map((r) => {
    const page = pages.find((p) => p.id === r.taken.page) || null;
    const v = lightsFor(r, page, seen, farmPosts, upRows, issues, now, rels, names);
    const on = v.lights.filter((x) => x.state !== "none");
    return { edit: r.name, group: page ? page.id : "", name: page ? page.name : "", lights: Object.fromEntries(on.map((x) => [x.platform, x.state === "posted" ? "posted" : x.state + ": " + x.text])),
      ...(v.issues.length ? { open_issues: v.issues.map((i) => i.label + ": " + i.note) } : {}),
      next: v.green ? "All green: call post_complete with this edit." + (on.some((x) => x.state === "missing") ? " Its niche has no YouTube channel yet: report_issue type no_channel for that page (no edit) if you haven't on this check." : "") : on.some((x) => x.state === "problem") || v.issues.length ? "A problem: report_issue with this edit if it isn't reported yet. Don't complete it." : "Wait: not everything is up yet." };
  });
}

/* what an edit is called in Laura's activity and Luke's notifications: the song and the film, else its id */
const labelOf = (f) => [f.song, f.film].filter(Boolean).join(" · ") || f.edit;
export const editLabel = (rec, titles = {}) => labelOf({ edit: rec.name, song: titles[rec.song] || rec.song || "", film: filmWords(rec.film || "") });
const FOLLOW_HOW = "You oversee YouTube for every niche: a niche is three accounts, its TikTok and Instagram posted by the iPhone farm and its YouTube channel posted by you. " +
  "Don't check HQ on a timer and don't keep a browser open on HQ: HQ pushes you (Desk push, kind upload) when one video is due, as soon as TikTok and Instagram both have it up, between 08:00 and 23:30 Irish time, at least 10 minutes apart across every channel. When a push comes, call upload_queue once: waiting_for_you lists only what is due now. YouTube follows the farm: each niche's channel posts exactly the edits its TikTok and Instagram post, after them. There is no posts a day and nothing to take from a bank. " +
  "Never more than " + DAY_MAX + " uploads a day on one channel (today.left says how many are left; HQ refuses a fourth). " +
  "For each edit in waiting_for_you: upload says now (or tomorrow). now: open its download link in your browser (it saves the video), upload it in YouTube Studio to that niche's channel as a Short, public now, with a title and description from caption_used (title from its first line, under 100 characters, #shorts in the description; your own words for YouTube, in its language), then upload_done with result uploaded and the Short's link, and right after it schedule_note for today with the niche, the edit and one line (\"Uploaded <song> to @channel at 14:05, public now\"). tomorrow: the channel has its " + DAY_MAX + " for today: schedule it in Studio for tomorrow and give goes_live. " +
  "Do it within 30 minutes of the push: with no upload_done by then HQ pushes once more, and 30 minutes after that the edit turns red and Luke is told. Couldn't upload: upload_done result failed with what happened; HQ pushes it to you again later (a second failure turns it red). " +
  "Then going_out: when every light of an edit is green, post_complete with that edit (a YouTube light that says missing never blocks it). " +
  "Once a day, on one evening run after 18:00 Irish time (the only run without a push), call upload_queue once, then for every channel youtube_health with what YouTube Studio shows (subscribers, views in the last 48 hours, state ok, warning or problem, a note for a warning or a problem) and log_youtube_stats with the channel's total views, subscribers and videos exactly as YouTube Studio shows them (never an estimate): they move the Views counter on Luke's Home. " +
  "A niche in needs_channel with missing_channel has no YouTube channel at all: report it with report_issue (type no_channel, that page, no edit) on that evening run until it has one, never skip it silently. " +
  "A problem with an account (lost access, a verify or code prompt, a captcha, rate limited, a warning): report_issue. A niche with paused: upload nothing there. Never upload anything HQ did not give you, never delete or edit someone else's post, never sign in to anything but the niche's own channel. needs_channel: channels you haven't confirmed: their genres stay locked in Review until you call channel_access.";
export const FOLLOW_HOW_TEXT = FOLLOW_HOW;

/* upload_queue: what to upload now */
export async function uploadQueue(store, now, { bot, platform, secret, titles = {}, push = "" }) {
  const pl = uploadPlatform(bot, platform, NOTHING_READ);
  if(pl==="youtube" && await apiOnly(store)){
    return {today:ieDay(now),now_ireland:ieStamp(now),platform:pl,groups:[],going_out:[],warming:[],needs_channel:[],
      note:"HQ manages paired uploads through the YouTube API. No browser uploads.",how:"Do not upload or retry any videos."};
  }
  await noteCheck(store, pl, now).catch(() => {});
  const [pages, presets, recs, uploads, issues, checked, farmPosts, names] = await Promise.all([B.readPages(store), B.readPresets(store), held(store), readUploads(store, monthsAround(now)),
    readIssues(store), readPageChecks(store), readFarmPosts(store), B.readHandleNames(store)]);
  const expired = await expireTakes(store, now, recs, uploads);
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const seen = holding.length ? await B.readSeen(store, B.monthsBetween(Math.min(now - B.CHECK_DAYS * 86400000, ...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000)) : [];
  const upRows = await uploadRowsFor(store, now).catch(() => ({}));
  const relItems = await R.readReleases(store), rels = R.releaseMap(relItems);
  const today = ieDay(now);
  const groups = [], skipped = [];
  const needs = [];
  for (const page of pages.filter((p) => !p.retired && !(pl === "youtube" && B.youtubeOnPhone(p)))) {
    const acc = B.accessOf(page, pl).state;
    if (acc !== "ok") needs.push({ page: page.id, name: B.shownName(page, names), styles: B.typesFor(page, pages).map(groupLabel), channel: page[pl] ? "@" + page[pl] : "", light: acc === "lost" ? "red" : "grey",
      what: acc === "lost" ? "You said you lost access: sign in again, then channel_access ok." : page[pl] ? "Sign in to @" + page[pl] + ", then channel_access ok." : "Not set up: once the channel exists and you are signed in, channel_access with its @handle.",
      ...(!page[pl] && pl === "youtube" ? { missing_channel: "This niche has no YouTube channel, so its videos can't go to YouTube. Don't skip it silently: report_issue with this page, type no_channel and a one-line note (no edit). Reporting it again on a later check only counts up." } : {}) });
  }
  for (const page of pages.filter((p) => !p.retired && p[pl] && !(pl === "youtube" && B.youtubeOnPhone(p)))) {
    if (B.accessOf(page, pl).state !== "ok") continue;
    if (!postsOn(page, pl)) { skipped.push(page.name + ": " + L(pl) + " still warming up"); continue; }
    const upToday = countFor(uploads, page.id, pl, today);
    /* 10 Dec 2026: only what HQ has released (pushed, or due to be) shows; the rest waits for its push, unseen */
    const all = recs.filter((r) => waitsFor(r, page, seen, pl)).map((rec) => ({ rec, turn: youtubeTurn(lightsFor(rec, page, seen, farmPosts, upRows, issues, now, rels, names).lights), rel: rels[R.releaseKey(rec.name, page.id)] || null }));
    const due = all.filter((w) => w.turn.ready && R.isDue(w.rel, now) && !w.rel.mac && !w.rel.doneAt);
    const later = all.filter((w) => !due.includes(w) && !w.rel?.mac &&
      !(pl==="youtube" && page.studioRoute && !w.rel && Mac.routeFor(w.rec,page,undefined,farmPosts)));
    if (pl==="youtube" && page.studioRoute && !later.length && !due.length) continue;
    const nextAt = later.filter((w) => w.rel && !w.rel.doneAt).reduce((m, w) => Math.min(m, Number(w.rel.releaseAt)), Infinity);
    const waiting = followOrder(due, upToday).slice(0, MAX_WAITING);
    const items = [];
    for (const w of waiting) {
      const r = w.rec;
      const ff = farmFacts(farmPosts, r.name, page.id, names);
      const f = await editFacts(store, r, presets, titles);
      items.push({ ...f, ...(ff || {}), upload: w.upload, youtube_after: turnWords(w), ...(w.turn.after ? { post_after: hm(w.turn.after) } : {}),
        ...(w.rel ? { released: hm(Number(w.rel.releaseAt)), pushed_times: (w.rel.pushes || []).length } : {}),
        taken: dayWords(ieDay(Number(r.taken.at))) + " " + hm(Number(r.taken.at)), taken_by: r.taken.by,
        download: fileLink(secret, r.name, now), file_name: r.fileName || "" });
      /* her activity: "Picked up <edit> from HQ", once, when HQ first hands it to her to upload now */
      if (w.upload === "now" && pl === "youtube") await LA.logLaura(store, now, { page: page.id, kind: "pickup", edit: r.name, by: bot, text: "Picked up " + labelOf(f) + " from HQ" });
    }
    const acc = B.accessOf(page, pl);
    const stop = pausing(issues, page.id, pl).map(issueView);
    groups.push({ page: page.id, name: B.shownName(page, names), handle: "@" + page[pl], profile: B.profileOf(pl, page[pl]), styles: B.typesFor(page, pages).map(groupLabel), ...(B.lockedTypes(page).length ? { locked_to_this_channel: B.lockedTypes(page).map(groupLabel) } : {}),
      follows: ["tiktok", "instagram"].filter((x) => page[x]).map((x) => "@" + B.shownHandle(page, x, names) + " (" + L(x) + ")").join(" and ") || "nothing yet: this niche has no TikTok or Instagram account",
      channel: { handle: "@" + page[pl], ...(acc.channelId ? { channel_id: acc.channelId } : {}), ...(acc.role ? { your_role: acc.role } : {}), ...(acc.device ? { posts_from: acc.device } : {}), last_confirmed: acc.at ? ieStamp(acc.at) : "" },
      last_checked: checked[pl] && checked[pl][page.id] ? ieStamp(Number(checked[pl][page.id])) : "never",
      today: { uploaded: upToday, of: farmToday(farmPosts, page, today), max: DAY_MAX, left: Math.max(0, DAY_MAX - upToday) }, waiting_for_you: items,
        ...(later.length ? { coming_up: later.length + " more for this channel: HQ pushes you each one when it is due" + (Number.isFinite(nextAt) ? " (the next at " + hm(nextAt) + (ieDay(nextAt) === today ? "" : " on " + dayWords(ieDay(nextAt))) + " Irish time)" : "") + ". Nothing to do until then." } : {}),
      ...(stop.length ? { paused: "Uploads to this account are paused: " + stop.map((i) => i.label + " (" + i.note + ")").join("; ") + ". Upload nothing here until Luke marks it fixed in Accounts" + (stop.some((i) => i.type === "lost_access" || i.type === "verify") ? " or you confirm access again with channel_access" : "") + "." } : {}),
      ...(openIssues(issues, page.id, pl).length ? { issues: openIssues(issues, page.id, pl).map((i) => ({ issue: i.id, type: i.type, note: i.note, since: ieStamp(Number(i.at)) })) } : {}) });
  }
  await notePageChecks(store, pl, groups.map((g) => g.page), now);
  const goingOutNow = await goingOutFor(store, now, recs, pages, seen, farmPosts, upRows, issues, rels, names).catch(() => []);
  /* a call after a push answers it (her light; the push itself is only settled by upload_done) */
  if (pl === "youtube" && relItems.some((x) => !x.doneAt && !x.ackAt && (x.pushes || []).length)) {
    await R.updateReleases(store, (l) => {
      let n = 0;
      for (const x of l) if (!x.doneAt && !x.ackAt && (x.pushes || []).length) { x.ackAt = now; n++; }
      return n ? n : false;
    }).catch(() => {});
  }
  const pushId = String(push == null ? "" : push).trim().slice(0, 40), answered = pushId ? relItems.find((x) => x.id === pushId) : null;
  const answer = { today, now_ireland: ieStamp(now), platform: pl, ...(pushId ? { push: answered ? (answered.doneAt ? "That push is settled already." : "Got it: push " + pushId + " answered.") : "HQ has no push called " + pushId + ": the list below is what is due now." } : {}), pushes: "HQ pushes you each video when it is due (08:00 to 23:30 Irish time, at least 10 minutes apart). Don't check HQ on a timer.", max_a_day: DAY_MAX, groups, warming: skipped, needs_channel: needs,
    /* 8 Dec 2026 (Accounts v3): every edit in Going out with its lights; she closes the green ones with post_complete */
    going_out: goingOutNow,
    ...(expired.length ? { went_back: expired.length + " edit" + (expired.length === 1 ? "" : "s") + " taken more than " + TAKE_HOURS + " hours ago without upload_done went back in their bank: " + expired.join(", ") } : {}),
    how: FOLLOW_HOW };
  if (!groups.length && !skipped.length) answer.note = "No niche has a confirmed " + L(pl) + " channel yet: see needs_channel.";
  return answer;
}

/* ---------- 10 Dec 2026: HQ pushes Laura each video when it is due (yt-release.mjs) ---------- */
/* every held edit still waiting for YouTube on a channel Laura uploads to, with its turn (ready once every other app
   it goes to shows it posted: the same youtubeTurn upload_queue uses) */
export async function youtubeWaiting(store, now, strict = false) {
  const pulse=await publisherState(store), managed=pulse?.apiOnly===true;
  const [pages, recs, issues, farmPosts] = await Promise.all([
    strict ? B.readPagesStrict(store) : B.readPages(store), held(store),
    strict ? store.get(ISSUES_KEY, {type:"json",consistency:"strong"}).then(listOf) : readIssues(store),
    strict ? store.get(FARM_POSTS, {type:"json",consistency:"strong"}).then(d => d?.items || []) : readFarmPosts(store)]);
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  if (!holding.length) return { list: [], farmPosts, managed };
  const seen = await B.readSeen(store, B.monthsBetween(Math.min(now - B.CHECK_DAYS * 86400000, ...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000), strict);
  const upRows = await uploadRowsFor(store, now).catch(() => ({}));
  const list = [];
  for (const page of pages.filter((p) => !p.retired && postsOn(p, "youtube") && !B.youtubeOnPhone(p))) {
    const paused = pausing(issues, page.id, "youtube").length > 0;
    for (const rec of holding.filter((r) => waitsFor(r, page, seen, "youtube"))) {
      const route = Mac.routeFor(rec, page, undefined, farmPosts);
      if(managed && (!route || !page.studioRoute || !apiMember(pulse,page)))continue;
      // Recheck older uploads that have no cached frame. Never send an
      // unverified original to the Mac as a substitute for a missing Short.
      const source=route && rec.own && !rec.frame
        ? {...rec,frame:await P.uploadFrame(store,rec).catch(()=>null)} : rec;
      const mac = Mac.eventFor(source, page, farmPosts, route, now);
      const turn = route ? { ready: !!mac, after: mac?.at } : youtubeTurn(lightsFor(rec, page, seen, farmPosts, upRows, issues, now).lights);
      list.push({ rec, page, paused, turn, mac });
    }
  }
  return { list, farmPosts, managed };
}
const othersTimes = (l, except) => l.filter((y) => y !== except && y.result !== "gone").map((y) => Number(y.releaseAt));
/* already-uploaded Shorts count too: the 10-minute gap is across every channel, including one that went out before this job planned it */
const uploadedTimes = (uploads) => (uploads || []).filter((u) => u && u.result === "uploaded" && u.platform === "youtube").map(upAt);
const channelTimes = (l, pageId, uploads, except) => l.filter((y) => y !== except && y.page === pageId && !y.doneAt).map((y) => Number(y.releaseAt))
  .concat(uploads.filter((u) => u.result === "uploaded" && u.page === pageId && u.platform === "youtube").map(upAt));
const pushWords = (r) => (r.sent ? "" : " (not delivered: " + (r.off ? "no Desk push address saved for Laura" : r.error || "couldn't reach it") + ")");

/* the job (netlify/functions/ytrelease.mjs, every minute, and again from farm sync the moment TikTok or Instagram is
   confirmed): settle what Laura did, give each newly ready edit its release time, pull a later unpushed time forward
   to now, push what is due, push once more what nobody uploaded, turn red what still isn't, and tell Luke once.
   o: { rand, fetchImpl, roster, send (sendMessage), titles }. Never touches YouTube. */
export async function releaseTick(store, desk, now, o = {}) {
  const rand = o.rand || Math.random;
  const titles = o.titles || Object.fromEntries(SONGS.map((x) => [x.slug, x.title]));
  const [{ list, farmPosts, managed }, uploads] = await Promise.all([youtubeWaiting(store, now), readUploads(store, monthsAround(now))]);
  const lastUp = {};
  for (const u of uploads.filter((x) => x.platform === "youtube" && (x.result === "uploaded" || x.result === "failed")).sort((a, b) => Number(a.at) - Number(b.at))) lastUp[R.releaseKey(u.edit, u.page)] = u;
  const byKey = Object.fromEntries(list.map((w) => [R.releaseKey(w.rec.name, w.page.id), w]));
  const ready = list.filter((w) => w.turn.ready && !w.paused)
    .map((w) => ({ ...w, readyAt: Math.max(Number(w.turn.after) || Number(w.rec.taken.at) || now, now - R.READY_LOOKBACK_MS) }))
    .sort((a, b) => a.readyAt - b.readyAt);
  let out = null;
  await R.updateReleases(store, (l) => {
    const o2 = { planned: [], acts: [], done: [], red: [] };
    const justFailed = new Set();
    let changed = false, seq = 0;
    for (const x of l) {
      if (x.doneAt) continue;
      if (x.mac && x.claimedAt && !x.blocked && !x.liveAt && now - (x.progressAt || x.claimedAt) > (x.videoId ? 86400000 : 1800000)) {
        x.blocked = "unknown outcome"; changed = true;
      }
      // A Mac receipt is complete only after both projections succeeded.
      // Reading the uploads list between the writes must not finish the claim.
      if (x.mac) continue;
      if (managed) continue; // Retain previous holds without giving them a new publisher.
      const k = R.releaseKey(x.edit, x.page), u = lastUp[k];
      if (u && Number(u.at) >= Number(x.plannedAt)) {
        if (u.result === "uploaded") { x.doneAt = Number(u.at); x.result = "uploaded"; o2.done.push(x.id); changed = true; continue; }
        if (Number(u.at) > (Number(x.failedAt) || 0)) {
          x.failedAt = Number(u.at); x.tries = (Number(x.tries) || 0) + 1; changed = true;
          if (x.tries >= 2) { if (!x.redAt) { x.redAt = now; x.redWhy = "failed"; x.note = cleanLine(u.note, 160); o2.red.push(x.id); } }
          else { x.pushes = []; delete x.ackAt; justFailed.add(k); x.releaseAt = R.releaseAt({ readyAt: now + 60000, now: now + 60000, rand, taken: othersTimes(l, x).concat(uploadedTimes(uploads)), channel: channelTimes(l, x.page, uploads, x) }); }
          continue;
        }
      }
      if (!byKey[k] && !x.mac) { x.doneAt = now; x.result = "gone"; changed = true; }
    }
    for (const w of ready) {
      const k = R.releaseKey(w.rec.name, w.page.id);
      const had = l.find((y) => R.releaseKey(y.edit, y.page) === k);
      if (had && had.result !== "gone") continue;
      if (had) l.splice(l.indexOf(had), 1);
      const item = { id: ("y" + now.toString(36) + (seq++).toString(36) + String(w.rec.name).replace(/[^a-z0-9]/gi, "").slice(-6)).slice(0, 32), edit: w.rec.name, page: w.page.id, readyAt: w.readyAt, plannedAt: now, pushes: [] };
      if (w.mac) item.mac = w.mac;
      item.releaseAt = R.releaseAt({ readyAt: w.readyAt, now, rand, taken: othersTimes(l).concat(uploadedTimes(uploads)), channel: channelTimes(l, w.page.id, uploads) });
      l.push(item);
      o2.planned.push(item.id); o2.when = (o2.when || []).concat(item.releaseAt); changed = true;
    }
    /* 11 Dec 2026 (Luke: pull anything already waiting forward): an edit planned for later, with no push yet, takes
       the earlier time the new clock gives it. The gap still holds, so two that finish together don't both go now.
       One that already has a push, or is red, stays where it is. */
    const movable = l.filter((x) => !x.doneAt && !x.redAt && x.result !== "gone" && !justFailed.has(R.releaseKey(x.edit, x.page)) && !(x.pushes || []).length && Number(x.releaseAt) > now && byKey[R.releaseKey(x.edit, x.page)] && !byKey[R.releaseKey(x.edit, x.page)].paused);
    movable.sort((a, b) => (Number(a.readyAt) || 0) - (Number(b.readyAt) || 0) || Number(a.releaseAt) - Number(b.releaseAt));
    for (const x of movable) {
      const at = R.releaseAt({ readyAt: Math.min(Number(x.readyAt) || now, now), now, rand, taken: othersTimes(l, x).concat(uploadedTimes(uploads)), channel: channelTimes(l, x.page, uploads, x) });
      if (at < Number(x.releaseAt)) { x.releaseAt = at; o2.when = (o2.when || []).concat(at); changed = true; }
    }
    for (const x of l) {
      const w = byKey[R.releaseKey(x.edit, x.page)];
      if (w && w.paused) continue;   /* a red issue pauses that channel: no push until it is fixed */
      if (managed || x.mac || l.some(y => y.mac && !y.doneAt && !y.blocked && y.claimedAt)) continue;
      const step = R.nextStep(x, now);
      if (step === "push" || step === "repush") { x.pushes = (x.pushes || []).concat({ at: now }); o2.acts.push({ id: x.id, edit: x.edit, page: x.page, releaseAt: Number(x.releaseAt), attempt: x.pushes.length }); changed = true; }
      else if (step === "red") { x.redAt = now; x.redWhy = "no_upload"; o2.red.push(x.id); changed = true; }
    }
    const n = l.length;
    R.forget(l, now);
    out = o2;
    return changed || l.length !== n ? o2 : false;
  });
  out = out || { planned: [], acts: [], done: [], red: [] };
  const result = { planned: out.planned.length, pushed: 0, repushed: 0, done: out.done.length, red: 0, told: false, off: 0, next: Array.isArray(out.when) ? out.when : [] };
  const presets = out.acts.length ? await B.readPresets(store).catch(() => []) : [];
  const names = out.acts.length ? await B.readHandleNames(store).catch(() => ({})) : {};
  const sentBy = {};
  for (const a of out.acts) {
    const w = byKey[R.releaseKey(a.edit, a.page)];
    if (!w) continue;
    const f = await editFacts(store, w.rec, presets, titles);
    const ff = farmFacts(farmPosts, w.rec.name, w.page.id, names);
    const extra = { platform: "youtube", edit: a.edit, page: a.page, page_name: B.shownName(w.page, names), channel: "@" + w.page.youtube, attempt: a.attempt,
      release_at: new Date(a.releaseAt).toISOString(), release_ireland: ieStamp(a.releaseAt),
      title_source: (ff && ff.caption_used) || f.on_screen_text || labelOf(f), song: f.song, film: f.film, on_screen_text: f.on_screen_text, language: f.language,
      next: "Call upload_queue (bot Laura) for the download link, upload it to " + "@" + w.page.youtube + " in YouTube Studio as a Short, then upload_done with the Short's link within 30 minutes." };
    const r = await pingBot(desk, now, "Laura", { kind: "upload", id: a.id, extra }, o.fetchImpl).catch(() => ({ sent: false, error: "couldn't reach it" }));
    sentBy[a.id] = r;
    if (r && r.off) result.off++;
    if (a.attempt > 1) result.repushed++; else result.pushed++;
    await LA.logLaura(store, now, { page: a.page, kind: "push", edit: a.edit, by: "HQ", ok: !!r.sent, text: (a.attempt > 1 ? "HQ pushed it to Laura again (no upload yet): " : "HQ pushed it to Laura: ") + labelOf(f) + pushWords(r) });
  }
  let toTell = [];
  await R.updateReleases(store, (l) => {
    let n = 0;
    for (const x of l) {
      const r = sentBy[x.id], p = r && (x.pushes || []).find((y) => Number(y.at) === now);
      if (p) { p.sent = !!r.sent; if (!r.sent) p.error = r.off ? "off" : String(r.error || "error").slice(0, 40); n++; }
    }
    toTell = l.filter((x) => x.redAt && !x.toldAt && !x.doneAt);
    return n ? n : false;
  }).catch(() => {});
  if (toTell.length) {
    const recs = await held(store).catch(() => []);
    const pages = await B.readPages(store).catch(() => []);
    const offPush = toTell.some((x) => (x.pushes || []).some((p) => p.error === "off"));
    const line = (x) => {
      const rec = recs.find((r) => r.name === x.edit), page = pages.find((p) => p.id === x.page);
      const what = (rec ? editLabel(rec, titles) : x.edit) + (page && page.youtube ? " for @" + page.youtube : "");
      return x.redWhy === "failed" ? what + ": Laura couldn't upload it twice" + (x.note ? " (" + x.note + ")" : "") : what + ": no upload after two pushes from HQ (first " + hm(Number((x.pushes || [])[0] ? x.pushes[0].at : x.releaseAt)) + " Irish time)";
    };
    const text = "YouTube is red: " + toTell.map(line).join("; ") + "." + (offPush ? " Laura's Desk push address isn't saved in HQ › Team, so she wasn't told." : " Check with Laura (or Nova).");
    try {
      await (o.send || sendMessage)(desk, now, o.roster || DEFAULT_ROSTER, { from: "HQ", to: "Luke", needs: "action", text });
      const ids = new Set(toTell.map((x) => x.id));
      await R.updateReleases(store, (l) => { let n = 0; for (const x of l) if (ids.has(x.id) && !x.toldAt) { x.toldAt = now; n++; } return n ? n : false; }).catch(() => {});
      result.told = true;
    } catch { /* tried again on the next run */ }
    result.red = toTell.length;
  }
  return result;
}

/* upload_take: gone (8 Dec 2026). YouTube follows the farm: nothing is taken from a bank by count any more. The tool is
   off the list; an old client that still calls it is told so in one sentence. */
export async function uploadTake(store, now, { bot, platform }) {
  uploadPlatform(bot, platform, "Nothing was taken.");
  refuse("YouTube follows the farm now: each niche's channel posts exactly the edits its TikTok and Instagram post, so there is nothing to take from a bank. Call upload_queue: waiting_for_you is your whole list. Nothing was taken.", "follows_farm");
}

/* upload_done: what the bot did with one edit */
export async function uploadDone(store, now, a) {
  const pl = uploadPlatform(a.bot, a.platform, NOTHING_SAVED);
  const result = low(a.result || "uploaded");
  if (!["uploaded", "failed", "released"].includes(result)) refuse("result: uploaded, failed or released. " + NOTHING_SAVED);
  const edit = String(a.edit == null ? "" : a.edit).trim();
  if (!NAME_RE.test(edit)) refuse("edit: the edit id upload_queue or upload_take gave you. " + NOTHING_SAVED);
  const rec = await store.get("post/" + edit + ".json", { type: "json" }).catch(() => null);
  if (!rec || !HELD.includes(rec.state) || !rec.taken) refuse("That edit isn't waiting to be uploaded (it may have left HQ already). Call upload_queue. " + NOTHING_SAVED, "not_found");
  const pages = await B.readPages(store);
  const page = pages.find((p) => p.id === rec.taken.page);
  if (!page || !postsOn(page, pl)) refuse((page ? page.name : "That account group") + " doesn't post on " + L(pl) + " now. " + NOTHING_SAVED);
  if (a.page != null && a.page !== "" && String(a.page) !== page.id && !B.nameMatches(page, a.page, await B.readHandleNames(store))) refuse("That edit was taken for " + page.name + ", not " + cleanLine(a.page, 40) + ". " + NOTHING_SAVED);
  if (pl === "youtube" && (await store.get(R.RELEASES_KEY, { type:"json", consistency:"strong" }))?.items?.some(x => x.edit === edit && x.page === page.id && x.mac))
    refuse("The Mac Mini owns this release. Check Going out.", "mac_owned");
  const note = cleanLine(a.note, 300), caption = cleanLine(a.caption, 300);
  for (const t of [note, caption]) if (secretIn(t)) refuse(`That looks like ${secretIn(t)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  const row = { edit, page: page.id, platform: pl, bot: a.bot, at: now, result, url: "", goesLive: "", caption, note };
  /* 8 Dec 2026: released = the bot hands it back (it couldn't post it): back in its bank, the slot freed */
  if (result === "released") {
    if (!note) refuse("result released needs note: why you couldn't post it, in plain words. " + NOTHING_SAVED);
    if (rec.state !== "taken" || !BOT_NAMES.includes(rec.taken.by)) refuse(`That edit was taken by ${rec.taken.by}, not by a bot: only a person puts it back. Use failed with what happened. ${NOTHING_SAVED}`);
    try { await P.putBack(store, { name: edit }, now); } catch (e) { refuse(String((e && e.message) || "It couldn't go back.") + " " + NOTHING_SAVED); }
    await unreserve(store, edit);
    await addRow(store, row);
    if (pl === "youtube") await LA.logLaura(store, now, { page: page.id, kind: "failed", edit, by: a.bot, ok: false, text: "Handed back " + editLabel(rec, a.titles) + ": " + note });
    return { saved: true, edit, page: page.id, name: page.name, platform: pl, result, status: "Handed back: it is in its bank again (" + note + ") and its slot is open. Take another with upload_take." };
  }
  if (result === "failed") {
    if (!note) refuse("result failed needs note: what happened, in plain words. " + NOTHING_SAVED);
    await addRow(store, row);
    if (pl === "youtube") await LA.logLaura(store, now, { page: page.id, kind: "failed", edit, by: a.bot, ok: false, text: "Couldn't upload " + editLabel(rec, a.titles) + ": " + note });
    return { saved: true, edit, page: page.id, name: page.name, platform: pl, result, status: "Recorded: not uploaded (" + note + "). It stays waiting for you in upload_queue; try again on your next check, or tell Nova if it keeps failing." };
  }
  const url = String(a.url == null ? "" : a.url).trim();
  if (!url || !B.urlOk(url, pl)) refuse("url: the Short's https link on " + (pl === "youtube" ? "youtube.com (youtube.com/shorts/<id>)" : pl === "tiktok" ? "tiktok.com" : "instagram.com") + ". " + NOTHING_SAVED);
  let goesLive = "";
  if (a.goes_live != null && a.goes_live !== "") {
    const t = Date.parse(String(a.goes_live));
    if (!Number.isFinite(t) || t < now - 86400000 || t > now + 14 * 86400000) refuse("goes_live: when it goes public, an ISO date and time with its offset (2026-12-08T13:00:00+00:00, Irish time), within the next 14 days. Leave it out if it is public now. " + NOTHING_SAVED);
    goesLive = new Date(t).toISOString();
  }
  /* 8 Dec 2026 (Luke: "we will never do more than 3 posts in a day per account"): a fourth upload on one channel's
     day (the day it goes public, Irish time) is refused; the same edit confirmed again doesn't count twice */
  const upDay = goesLive ? ieDay(Date.parse(goesLive)) : ieDay(now);
  const sameDay = (await readUploads(store, monthsAround(now))).filter((u) => u.result === "uploaded" && u.page === page.id && u.platform === pl && u.edit !== edit && countDay(u) === upDay);
  if (sameDay.length >= DAY_MAX) refuse("@" + page[pl] + " already has " + sameDay.length + " " + L(pl) + " uploads on " + (upDay === ieDay(now) ? "today" : upDay) + ": no account ever gets more than " + DAY_MAX + " a day. Schedule it for the next day in Studio and give that goes_live. " + NOTHING_SAVED, "day_full");
  /* 8 Dec 2026: the video id, scheduled vs live, the link check, and on TikTok the sound the post shows */
  const scheduled = !!goesLive && Date.parse(goesLive) > now;
  const videoId = videoIdOf(url, pl);
  const linkCheck = await checkLink(url, pl, scheduled, a.fetchFn);
  const sound = cleanLine(a.sound, 120);
  const originalSound = a.original_sound === true || low(a.original_sound) === "true" || /^original sound\b/i.test(sound);
  if (pl === "tiktok" && !sound && a.original_sound == null) refuse("TikTok: sound is the sound name the live post shows (and original_sound true if it says original sound). " + NOTHING_SAVED);
  row.url = url; row.goesLive = goesLive; row.videoId = videoId; row.state = scheduled ? "scheduled" : "live"; row.linkCheck = linkCheck;
  if (sound) row.sound = sound;
  if (originalSound) row.originalSound = true;
  await B.writeSeen(store, { page: page.id, platform: pl, match: "exact", edit, url, day: spDay(now), bot: a.bot, at: now, note: caption ? "Caption: " + caption : note, upload: true, ...(goesLive ? { goesLive } : {}) });
  await addRow(store, row);
  await unreserve(store, edit);
  /* an amber issue there clears after a good upload; original sound opens one */
  await autoFix(store, now, page.id, pl, (i) => (ISSUE_TYPES[i.type] || {}).tone === "warn" && !(originalSound && i.type === "sound_dropped"), a.bot, "the next upload worked");
  if (originalSound) await reportIssue(store, now, { bot: a.bot, platform: a.bot === "Nova" ? pl : undefined, page: page.id, type: "sound_dropped", edit, note: "Posted with original sound" + (sound ? " (" + sound + ")" : "") + ", not the song" }).catch(() => {});
  const still = B.required(B.rowOfRecord(rec), page).filter((x) => x !== pl);
  /* 8 Dec 2026: her activity ("Uploaded to YouTube <link>") and Luke's notification (staff-tools.mjs puts it on the desk
     and pushes it) */
  const label = editLabel(rec, a.titles);
  if (pl === "youtube") await LA.logLaura(store, now, { page: page.id, kind: "upload", edit, url, by: a.bot, text: "Uploaded to YouTube" + (scheduled ? ", public " + dayWords(ieDay(Date.parse(goesLive))) + " " + hm(Date.parse(goesLive)) : ", public now") });
  return { saved: true, edit, page: page.id, name: page.name, platform: pl, result, url, video_id: videoId,
    ...(pl === "youtube" ? { notify: { key: "up:" + edit + ":" + page.id, text: "YouTube: " + label + " uploaded on @" + page[pl] }, next: "Now schedule_note for " + upDay + " with this niche and edit (one line: what you uploaded, where and when), then post_complete once every light in going_out is green." } : {}), state: scheduled ? "scheduled" : "live", link_check: LINK_WORDS[linkCheck], ...(goesLive ? { goes_live: goesLive } : {}),
    ...(linkCheck === "not_found" ? { warning: "HQ couldn't open that link as a public post. Check it is the right link and the post is up; if not, upload_done again with the right one." } : {}),
    ...(originalSound ? { warning_sound: "It shows original sound, not the song: HQ opened a sound dropped issue on this account." } : {}),
    status: "Uploaded to " + L(pl) + (goesLive ? ", public " + dayWords(ieDay(Date.parse(goesLive))) + " " + ieStamp(Date.parse(goesLive)).slice(11, 16) : "") + ". " +
      (still.length ? "HQ keeps the file until you complete it (post_complete) once " + still.map(L).join(" and ") + (still.length > 1 ? " also show" : " also shows") + " posted." : "Posted everywhere it needs: complete it with post_complete."),
    shown_on: "badscandal.com/hq, Accounts › @" + page[pl] + " › Activity, and the Schedule" };
}
async function addRow(store, row) {
  await mutate(store, uploadsKey(new Date(row.at).toISOString().slice(0, 7)), [], (doc) => {
    const l = listOf(doc);
    l.push(row);
    return { replace: l.slice(-B.MAX_ROWS) };
  });
}
/* Post's cards: the bot's latest upload row per edit (failed shows its note; uploaded its link and when it goes public) */
export async function uploadRowsFor(store, now) {
  const rows = await readUploads(store, monthsAround(now));
  const by = {};
  for (const r of rows.sort((a, b) => Number(a.at) - Number(b.at))) by[r.edit + ":" + r.platform] = r;
  return by;
}

/* ---------- Review needs a YouTube channel (Luke: "we cannot review anything in a genre that doesn't have a youtube
   account because it needs to be setup") ---------- */
/* the groups no live account group with a YouTube handle handles (a channel still warming up counts: it is set up) */
/* 7 Dec 2026: "locked until the bot confirms it has access to the youtube on the HQ not just the name": a genre opens
   once an account group handling it has a YouTube channel Laura confirmed with channel_access (warming up still counts) */
export function needsChannel(pages) {
  const live = pages.filter((p) => !p.retired && p.youtube && B.accessOf(p, "youtube").state === "ok");
  /* 11 Dec 2026 (the niche lock): a type locked to niches needs one of THOSE with a confirmed channel */
  return GROUPS.filter((g) => !live.some((p) => B.mayTake(p, null, g.key, pages))).map((g) => ({ group: g.key, label: g.label,
    text: g.key === "anime" ? "To approve Anime Edits, assign the genre to an account with a verified YouTube channel." : g.label + " is locked: " + UPLOAD_BOT.youtube + " hasn't confirmed she can get into a YouTube channel for it yet. Once she adds it in HQ (Accounts shows a green light), you can review these." }));
}

/* channel_access: the bot puts the channel on an account group and says it can (or no longer can) get into it */
export async function setChannelAccess(store, now, a) {
  const pl = uploadPlatform(a.bot, a.platform, NOTHING_SAVED);
  const access = low(a.access || "ok");
  if (!["ok", "lost"].includes(access)) refuse("access: ok (you are signed in to that channel and can upload) or lost (you can't get in any more). " + NOTHING_SAVED);
  const note = cleanLine(a.note, 200);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  /* 8 Dec 2026 (the bots' round 2): the channel's id, your role there, the browser or device you post from */
  const channelId = a.channel_id == null ? "" : String(a.channel_id).trim();
  const ID_RE = pl === "youtube" ? /^UC[A-Za-z0-9_-]{22}$/ : /^\d{5,25}$/;
  if (channelId && !ID_RE.test(channelId)) refuse("channel_id: " + (pl === "youtube" ? "the channel id, UC followed by 22 letters, digits, - or _ (YouTube Studio › Settings › Channel › Advanced)" : "the account's number id") + ". " + NOTHING_SAVED);
  const role = a.role == null || a.role === "" ? "" : low(a.role);
  if (role && !["owner", "manager"].includes(role)) refuse("role: owner or manager. " + NOTHING_SAVED);
  const device = cleanLine(a.device, 60);
  if (secretIn(device)) refuse(`That looks like ${secretIn(device)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  if (access === "ok" && pl !== "youtube" && !device) refuse("device: which browser or device you post to " + L(pl) + " from (e.g. \"Chrome on Kevin's Mac\"). " + L(pl) + " needs it before any upload. " + NOTHING_SAVED);
  let channel = "";
  try { channel = a.channel == null ? "" : B.cleanHandle(a.channel, pl); } catch (e) { refuse(String(e.message || "channel: the handle.") + " " + NOTHING_SAVED); }
  const g = String(a.page == null ? "" : a.page).trim();
  const names = await B.readHandleNames(store);
  let out = null;
  await mutate(store, B.PAGES_KEY, [], (doc) => {
    const list = listOf(doc);
    const live = list.filter((p) => !p.retired);
    const page = live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || live.find((p) => B.nameMatches(p, g, names)) || null;
    if (!page) refuse(`No account group called "${cleanLine(g, 40)}" on HQ. upload_queue lists them under needs_channel. ${NOTHING_SAVED}`, "not_found");
    const handle = channel || page[pl] || "";
    if (!handle) refuse(`${page.name} has no ${L(pl)} channel on HQ yet: give channel (its @handle). ${NOTHING_SAVED}`);
    if (page[pl] && channel && low(page[pl]) !== low(channel) && B.accessOf(page, pl).state === "ok") refuse(`${page.name} already has @${page[pl]} on ${L(pl)}, confirmed. Ask Luke to change it in Accounts first. ${NOTHING_SAVED}`);
    const next = { ...page, [pl]: handle };
    try { B.handleClash(list, next); } catch (e) { refuse(String(e.message) + " " + NOTHING_SAVED); }
    const was = page.access && typeof page.access === "object" && page.access[pl] && typeof page.access[pl] === "object" && low(page.access[pl].handle) === low(handle) ? page.access[pl] : {};
    const keep = (k, v) => (v ? { [k]: v } : was[k] ? { [k]: was[k] } : {});
    next.access = { ...(page.access && typeof page.access === "object" ? page.access : {}), [pl]: { state: access, by: a.bot, at: now, note, handle, ...keep("channelId", channelId), ...keep("role", role), ...keep("device", device) } };
    if (pl === "youtube") delete next.studioObservation;
    next.updatedAt = new Date(now).toISOString();
    list[list.indexOf(page)] = next;
    out = next;
    return { replace: list };
  });
  if (access === "ok") await autoFix(store, now, out.id, pl, (i) => i.type === "lost_access" || i.type === "verify" || i.type === "no_channel", a.bot, a.bot + " confirmed access again");
  /* 11 Dec 2026 (Luke: "i just schedled for herself journal make sure that laura see's the correct youtube channel and logs
     her post there"): edits taken for this niche in the last CHECK_DAYS, still in HQ, whose take didn't wait for this
     platform (no channel on HQ when they were taken) now wait for it too, so they reach this channel */
  const backfilled = access === "ok" && pl === "youtube" ? await backfillChannel(store, now, out, pl).catch(() => []) : [];
  const acc = B.accessOf(out, pl);
  return { saved: true, page: out.id, name: out.name, platform: pl, channel: "@" + out[pl], access, ...(acc.channelId ? { channel_id: acc.channelId } : {}), ...(acc.role ? { role: acc.role } : {}), ...(acc.device ? { device: acc.device } : {}),
    ...(backfilled.length ? { now_waiting_for_this_channel: backfilled.length + " edit" + (backfilled.length === 1 ? "" : "s") + " already taken for " + out.name + " (TikTok/Instagram) now go to @" + out[pl] + " too: they come in upload_queue / HQ's push when due" } : {}),
    status: access === "ok" ? `${out.name}: @${out[pl]} confirmed. Its light in Accounts is green and its genres can be reviewed now.` : `${out.name}: @${out[pl]} marked lost. Its light is red, uploads to it stop, and Luke sees it.`,
    shown_on: "badscandal.com/hq, Social Farm › Accounts" };
}
export const NEEDS_CHANNEL_CODE = "needs-youtube";
async function backfillChannel(store, now, page, pl) {
  if (B.warmingOf(page).includes(pl)) return [];
  const recs = (await held(store)).filter((r) => HELD.includes(r.state) && r.taken && r.taken.page === page.id && Array.isArray(r.taken.platforms) && !r.taken.platforms.includes(pl) &&
    Number(r.taken.at) >= now - B.CHECK_DAYS * 86400000);
  const out = [];
  for (const r of recs) {
    const done = await mutate(store, "post/" + r.name + ".json", null, (cur) => {
      if (!cur || !HELD.includes(cur.state) || !cur.taken || cur.taken.page !== page.id || !Array.isArray(cur.taken.platforms) || cur.taken.platforms.includes(pl)) return { skip: true, value: false };
      cur.taken.platforms = B.PLATFORMS.filter((x) => cur.taken.platforms.includes(x) || x === pl);
      return { value: true };
    }).catch(() => false);
    if (done) { await B.addRowPlatform(store, r.name, r.taken.at, pl).catch(() => {}); out.push(r.name); }
  }
  return out;
}

/* ---------- 8 Dec 2026: the bots' round 2 (Laura, Kevin and Steve sent one list for Accounts; Luke: "here's some
   things from the bots to add") ----------
   - slots: each account group's posts a day become set times in Irish time (SLOT_FROM..SLOT_TO, evenly spread); an
     upload fills the slot nearest the time it goes public; upload_take reserves one (banks/reserved.json), so two takes
     never aim at the same slot. A bot's take not confirmed within TAKE_HOURS goes back in its bank by itself.
   - upload_done: + released (hand an edit back), the video id, scheduled vs live, a link check (oEmbed, where the app
     has one), and on TikTok the sound the post shows (original sound opens a "sound dropped" issue).
   - channel_access: + the channel id, the bot's role and the browser or device it posts from (TikTok and Instagram
     need the device before any upload).
   - report_issue: banks/issues.json. A red issue (lost access, verify or code prompt, captcha, rejected or restricted,
     account warning) pauses that account's uploads until someone marks it fixed in Accounts (lost access and a verify
     prompt also clear when the bot confirms access again); an amber one (rate limited, upload failed, sound dropped,
     missing or broken file, other) doesn't pause and clears after the next good upload there.
   - Accounts: per account one line ("Today 3/4 up (2 scheduled, 1 live), next slot 17:00. Tomorrow 0/4."), the
     approved count against what is needed through tomorrow, posted vs seen live, the issues, when the bot last checked. */
export const TAKE_HOURS = 2;
export const RESERVED_KEY = "banks/reserved.json";   /* upload_take's old reservations: only cleared now */
export const ISSUES_KEY = "banks/issues.json";
export const PAGECHECKS_KEY = "banks/pagechecks.json";
const hm = (ms) => ieStamp(ms).slice(11, 16);
/* 8 Dec 2026 (Luke: "change lauras slot to irish times since the phones are in ireland"): every day and time Laura is
   shown is Europe/Dublin (summer time included). slotAt = an Irish wall-clock time on an Irish day, as ms. The team's
   shared seen records keep their own day. (The fixed posts-a-day slots are gone: YouTube follows the farm.) */
export const slotAt = (day, t) => {
  const guess = Date.parse(day + "T" + t + ":00Z");
  let at = guess - ieOffset(guess);
  at = guess - ieOffset(at);   // across a clock change the second pass settles it
  return at;
};
const upAt = (u) => (u.goesLive ? Date.parse(u.goesLive) : Number(u.at));
/* one channel's day: what was uploaded for it (scheduled | live), in time order, and how many the checks saw live */
export function dayUploads({ uploads, seen, page, pl, day, now }) {
  const ups = uploads.filter((u) => u.result === "uploaded" && u.page === page.id && u.platform === pl && countDay(u) === day).sort((a, b) => upAt(a) - upAt(b));
  const list = ups.map((u) => ({ time: hm(upAt(u)), state: upAt(u) > now ? "scheduled" : "live", edit: u.edit, url: u.url || "", ...(u.linkCheck ? { link: u.linkCheck } : {}), ...(u.originalSound ? { originalSound: true } : {}) }));
  const seenLive = seen.filter((r) => r.page === page.id && r.platform === pl && r.day === day && !r.upload && (r.match === "exact" || r.match === "day")).length;
  return { day, max: DAY_MAX, slots: list, up: list.length, scheduled: list.filter((x) => x.state === "scheduled").length, live: list.filter((x) => x.state === "live").length, posted: ups.length, seen_live: seenLive };
}

/* ---------- issues ---------- */
export const ISSUE_TYPES = {
  lost_access: { label: "Lost access", tone: "bad", luke: true },
  verify: { label: "Verify or code prompt", tone: "bad", luke: true },
  captcha: { label: "Captcha", tone: "bad" },
  rate_limited: { label: "Rate limited", tone: "warn" },
  upload_failed: { label: "Upload failed", tone: "warn" },
  sound_dropped: { label: "Sound dropped", tone: "warn" },
  missing_file: { label: "Missing or broken file", tone: "warn" },
  rejected: { label: "Rejected or restricted", tone: "bad" },
  account_warning: { label: "Account warning", tone: "bad", luke: true },
  /* 8 Dec 2026: a niche with no YouTube channel (Laura reports it instead of skipping it; channel_access ok clears it) */
  no_channel: { label: "No YouTube channel", tone: "warn", luke: true },
  other: { label: "Other", tone: "warn" },
};
const ISSUE_BOTS = ["Laura", "Kevin", "Steve", "Nova"];
const SHOT_MAX = 3 * 1024 * 1024;
export const issueShotKey = (id) => "issues/shot/" + id;
async function readIssues(store) { return listOf(await store.get(ISSUES_KEY, { type: "json" }).catch(() => null)); }
export const openIssues = (issues, pageId, pl) => issues.filter((i) => !i.fixedAt && (!pageId || i.page === pageId) && (!pl || i.platform === pl));
/* a red issue pauses that account's uploads; an amber one doesn't */
export const pausing = (issues, pageId, pl) => openIssues(issues, pageId, pl).filter((i) => (ISSUE_TYPES[i.type] || {}).tone === "bad");
export const issueView = (i) => ({ id: i.id, page: i.page, pageName: i.pageName || "", platform: i.platform, type: i.type, label: (ISSUE_TYPES[i.type] || { label: i.type }).label,
  tone: (ISSUE_TYPES[i.type] || { tone: "warn" }).tone, edit: i.edit || "", note: i.note || "", by: i.by || "", at: Number(i.at) || 0, times: Number(i.times) || 1, shot: !!i.shot,
  ...(i.fixedAt ? { fixedAt: i.fixedAt, fixedBy: i.fixedBy || "", fixedHow: i.fixedHow || "" } : {}) });
function shotOf(b64) {
  const raw = String(b64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (raw.length > Math.ceil(SHOT_MAX / 3) * 4 + 8) refuse("The screenshot is over 3 MB. " + NOTHING_SAVED);
  const buf = Buffer.from(raw, "base64");
  if (!buf.length || buf.length > SHOT_MAX) refuse("The screenshot is over 3 MB. " + NOTHING_SAVED);
  const jpg = buf[0] === 0xff && buf[1] === 0xd8, png = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (!jpg && !png) refuse("screenshot_base64: a JPG or PNG. " + NOTHING_SAVED);
  return buf;
}
function issuePlatform(bot, platform) {
  if (!ISSUE_BOTS.includes(bot)) refuse("Only Laura, Kevin, Steve and Nova report account issues. " + NOTHING_SAVED, "not_allowed");
  const p = platform == null || platform === "" ? "" : low(platform);
  if (p && !B.PLATFORMS.includes(p)) refuse("platform: youtube, tiktok or instagram. " + NOTHING_SAVED);
  if (bot === "Nova") { if (!p) refuse("platform: which app (youtube, tiktok or instagram). " + NOTHING_SAVED); return p; }
  const mine = Object.keys(UPLOAD_BOT).find((k) => UPLOAD_BOT[k] === bot);
  if (p && p !== mine) refuse(bot + " reports " + L(mine) + " issues only. " + NOTHING_SAVED, "not_allowed");
  return mine;
}
const findPage = (pages, g, pl, names = null) => {
  const live = pages.filter((p) => !p.retired), h = low(String(g).replace(/^@+/, ""));
  return live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || (names ? live.find((p) => B.nameMatches(p, g, names)) : null) ||
    (pl ? live.find((p) => p[pl] && (low(p[pl]) === h || low(B.shownHandle(p, pl, names)) === h)) : null) || null;
};
/* report_issue: one problem on one account. The same open problem again counts up instead of making a second one. */
export async function reportIssue(store, now, a) {
  const pl = issuePlatform(a.bot, a.platform);
  const type = low(a.type);
  if (!ISSUE_TYPES[type]) refuse("type: " + Object.keys(ISSUE_TYPES).join(", ") + ". " + NOTHING_SAVED);
  const note = cleanLine(a.note, 200);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  if (!note) refuse("note: one line saying what happened. " + NOTHING_SAVED);
  const edit = a.edit == null || a.edit === "" ? "" : String(a.edit).trim();
  if (edit && !NAME_RE.test(edit)) refuse("edit: the edit id HQ gave you, or leave it out. " + NOTHING_SAVED);
  const g = String(a.page == null ? "" : a.page).trim();
  const page = findPage(await B.readPages(store), g, pl, await B.readHandleNames(store));
  if (!page) refuse(`No account group called "${cleanLine(g, 40)}" on HQ. ${NOTHING_SAVED}`, "not_found");
  const shot = a.screenshot_base64 != null && String(a.screenshot_base64).trim() !== "" ? shotOf(a.screenshot_base64) : null;
  let out = null, again = false;
  await mutate(store, ISSUES_KEY, [], (doc) => {
    const l = listOf(doc);
    const same = l.find((i) => !i.fixedAt && i.page === page.id && i.platform === pl && i.type === type);
    if (same) { again = true; Object.assign(same, { note, by: a.bot, at: now, times: (Number(same.times) || 1) + 1, ...(edit ? { edit } : {}), ...(shot ? { shot: true } : {}) }); out = same; }
    else {
      out = { id: "i" + now.toString(36) + Math.random().toString(36).slice(2, 6), page: page.id, pageName: page.name, platform: pl, type, edit, note, by: a.bot, at: now, times: 1, ...(shot ? { shot: true } : {}) };
      l.push(out);
    }
    const open = l.filter((i) => !i.fixedAt), done = l.filter((i) => i.fixedAt).slice(-150);
    return { replace: [...done, ...open] };
  });
  if (shot) await store.set(issueShotKey(out.id), shot).catch(() => {});
  const t = ISSUE_TYPES[type];
  if (pl === "youtube") await LA.logLaura(store, now, { page: page.id, kind: "issue", edit, by: a.bot, ok: false, text: t.label + (again ? " (again)" : "") + ": " + note });
  return { saved: true, issue: out.id, page: page.id, name: page.name, platform: pl, type, again, luke: !!t.luke,
    status: (again ? "Already reported: counted again. " : "Reported. ") + page.name + " on " + L(pl) + " is " + (t.tone === "bad" ? "red in Accounts and its uploads are paused until it is marked fixed" + (type === "lost_access" || type === "verify" ? " (or you confirm access again with channel_access)" : "") : "amber in Accounts; it clears after your next good upload there") + "." + (t.luke ? " It is on Luke's needs-you list." : ""),
    shown_on: "badscandal.com/hq, Social Farm › Accounts" };
}
/* Accounts' "Mark fixed" (a person), or by itself (how: what fixed it) */
export async function fixIssue(store, now, { id, by, how = "" }) {
  let out = null;
  await mutate(store, ISSUES_KEY, [], (doc) => {
    const l = listOf(doc);
    const i = l.find((x) => x.id === String(id || ""));
    if (!i) throw new StaffError("That issue isn't on HQ any more: reload.", "not_found");
    if (i.fixedAt) { out = i; return { skip: true }; }
    Object.assign(i, { fixedAt: now, fixedBy: String(by || "").slice(0, 40), fixedHow: cleanLine(how, 120) });
    out = i;
    return { replace: l };
  });
  return issueView(out);
}
async function autoFix(store, now, pageId, pl, which, by, how) {
  const issues = await readIssues(store);
  if (!openIssues(issues, pageId, pl).some(which)) return 0;
  let n = 0;
  await mutate(store, ISSUES_KEY, [], (doc) => {
    const l = listOf(doc);
    for (const i of l) if (!i.fixedAt && i.page === pageId && i.platform === pl && which(i)) { Object.assign(i, { fixedAt: now, fixedBy: by, fixedHow: how }); n++; }
    return n ? { replace: l } : { skip: true };
  }).catch(() => {});
  return n;
}

/* ---------- reservations and takes that ran out ---------- */
async function readReserved(store) { const d = await store.get(RESERVED_KEY, { type: "json" }).catch(() => null); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; }
async function unreserve(store, edit) {
  await mutate(store, RESERVED_KEY, {}, (doc) => {
    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
    if (!d[edit]) return { skip: true };
    delete d[edit];
    return { replace: d };
  }).catch(() => {});
}
const BOT_NAMES = [...Object.values(UPLOAD_BOT), "Nova"];
/* a bot's take with no upload confirmed after TAKE_HOURS goes back in its bank (a person's take never does) */
export async function expireTakes(store, now, recs, uploads) {
  const back = [];
  const done = new Set(uploads.filter((u) => u.result === "uploaded").map((u) => u.edit));
  for (const r of recs) {
    if (r.state !== "taken" || !r.taken || !BOT_NAMES.includes(r.taken.by) || done.has(r.name)) continue;
    if (now - Number(r.taken.at) < TAKE_HOURS * 3600000) continue;
    try { await P.putBack(store, { name: r.name }, now); back.push(r.name); r.state = "ready"; delete r.taken; } catch { /* seen posted, or moved meanwhile: left as it is */ }
    await unreserve(store, r.name);
  }
  return back;
}

/* ---------- the link check (oEmbed: public posts only; Instagram has none without a key) ---------- */
export function videoIdOf(url, pl) {
  const u = String(url || "");
  const m = pl === "youtube" ? /(?:shorts\/|[?&]v=|youtu\.be\/)([A-Za-z0-9_-]{6,20})/.exec(u) : pl === "tiktok" ? /\/video\/(\d{6,25})/.exec(u) : /\/(?:reel|reels|p)\/([A-Za-z0-9_-]{5,40})/.exec(u);
  return m ? m[1] : "";
}
export async function checkLink(url, pl, scheduled, fetchFn) {
  if (typeof fetchFn !== "function" || pl === "instagram") return "unchecked";
  const api = pl === "youtube" ? "https://www.youtube.com/oembed?format=json&url=" : "https://www.tiktok.com/oembed?url=";
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 4000);
  try {
    const r = await fetchFn(api + encodeURIComponent(url), { signal: ac.signal, redirect: "follow" });
    if (r.status === 200) return "ok";
    if ([401, 403, 404, 400].includes(r.status)) return scheduled ? "private" : "not_found";
    return "unchecked";
  } catch { return "unchecked"; } finally { clearTimeout(timer); }
}
export const LINK_WORDS = { ok: "the link opens", private: "private until it goes public", not_found: "the link didn't open", unchecked: "not checked" };

/* ---------- Accounts ---------- */
const TONE_RANK = { ok: 0, neu: 0, warn: 1, bad: 2 };
const worse = (a, b) => (TONE_RANK[b] > TONE_RANK[a] ? b : a);
export function accountStatus({ page, pl, uploads, seen, recs, issues, now }) {
  const today = ieDay(now);
  const iss = openIssues(issues, page.id, pl).map(issueView);
  const t = dayUploads({ uploads, seen, page, pl, day: today, now });
  const base = { platform: pl, label: L(pl), bot: UPLOAD_BOT[pl], on: ON.includes(pl), issues: iss, paused: iss.some((i) => i.tone === "bad"),
    posted: t.posted, seen_live: t.seen_live, unseen: pl !== "youtube" && t.posted > t.seen_live };
  const issueTone = iss.reduce((a, i) => worse(a, i.tone), "ok");
  if (!ON.includes(pl)) return { ...base, tone: issueTone === "ok" ? "neu" : issueTone, text: "Posted by the iPhone farm or by hand: " + t.seen_live + " seen live today" };
  /* 8 Dec 2026 (YouTube follows the farm): no posts a day; the line says what is up today (at most DAY_MAX) and how
     many of the niche's edits still wait for YouTube, after TikTok and Instagram */
  const waiting = recs.filter((r) => waitsFor(r, page, seen, pl)).length;
  const text = "Today " + t.up + " of " + DAY_MAX + " up" + (t.up ? " (" + t.scheduled + " scheduled, " + t.live + " live)" : "") + (waiting ? " · " + waiting + " to upload after TikTok and Instagram" : " · nothing waiting");
  return { ...base, tone: worse("ok", issueTone), text, today: t, waiting, max: DAY_MAX };
}
async function readPageChecks(store) { const d = await store.get(PAGECHECKS_KEY, { type: "json" }).catch(() => null); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; }
async function notePageChecks(store, pl, ids, now) {
  if (!ids.length) return;
  await mutate(store, PAGECHECKS_KEY, {}, (doc) => {
    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
    d[pl] = { ...(d[pl] && typeof d[pl] === "object" ? d[pl] : {}) };
    for (const id of ids) d[pl][id] = now;
    return { replace: d };
  }).catch(() => {});
}
/* GET setup's uploads: {pages: {<id>: {<platform>: status}}, checked: {<id>: {<platform>: ms}}, issues (open)} */
export async function accountsNow(store, now, pagesGiven = null) {
  const pages = (pagesGiven || (await B.readPages(store))).filter((p) => !p.retired);
  const [recs, uploads, issues, checked] = await Promise.all([held(store), readUploads(store, monthsAround(now)), readIssues(store), readPageChecks(store)]);
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const from = Math.min(now - 3 * 86400000, ...holding.map((r) => Number(r.taken.at)));
  const seen = await B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000));
  const out = {}, chk = {};
  for (const p of pages) {
    out[p.id] = {};
    for (const pl of B.PLATFORMS) if (p[pl]) out[p.id][pl] = accountStatus({ page: p, pl, uploads, seen, recs, issues, now });
    for (const pl of B.PLATFORMS) if (checked[pl] && checked[pl][p.id]) (chk[p.id] = chk[p.id] || {})[pl] = Number(checked[pl][p.id]);
  }
  return { pages: out, checked: chk, issues: openIssues(issues).map(issueView), max: DAY_MAX };
}
/* Social Farm's Home lines (Luke and Lilian, never the bots): the open issues. (8 Dec 2026: the "approve more" and
   "set posts a day" lines are gone: YouTube follows the farm.) */
export async function farmLines(store) {
  const issues = openIssues(await readIssues(store)).map(issueView);
  return issues.map((i) => ({ id: "issue:" + i.id, tone: i.tone, text: (i.pageName || "An account") + " on " + L(i.platform) + ": " + i.label + " (" + i.by + "): " + i.note }));
}

/* ---------- the YouTube side of HQ › Accounts (8 Dec 2026; GET farm/overview's youtube) ----------
   channels: each niche's channel with Laura's light ("Laura is on it": checked within 2 hours, access ok), her latest
   health (youtube_health) and today's count (at most DAY_MAX); rows: one Schedule row per edit the farm posts for a niche
   with a channel, on the day TikTok and Instagram have it ("YouTube: Laura posts it after TikTok and Instagram", then
   "Uploaded HH:MM by Laura <link>"); notes: her schedule_note lines; activity: her log (laura.mjs), newest first. */
const YT_DAYS = 60;
const ytAcc = (p) => "youtube:" + low(p.youtube);
export function youtubeRows({ pages, farmPosts, uploads, now }) {
  const live = pages.filter((p) => !p.retired);
  const from = addDays(ieDay(now), -YT_DAYS);
  const groups = {};
  for (const p of farmPosts || []) {
    if (!p || !p.edit || p.kind === "story" || ["cancelled", "skipped"].includes(p.status)) continue;
    const pl = p.platform || String(p.account || "").split(":")[0];
    if (pl !== "tiktok" && pl !== "instagram") continue;
    const h = String(p.account || "").split(":").slice(1).join(":");
    const page = live.find((x) => x.id === p.page) || live.find((x) => x[pl] && low(x[pl]) === low(h));
    if (!page || !page.youtube) continue;
    const k = p.edit + "|" + page.id;
    (groups[k] = groups[k] || { edit: p.edit, page, farm: [] }).farm.push(p);
  }
  const ups = {}, fails = {};
  for (const u of uploads.filter((x) => x.platform === "youtube").sort((a, b) => Number(a.at) - Number(b.at))) {
    if (u.result === "uploaded") ups[u.edit + "|" + u.page] = u;
    else if (u.result === "failed") fails[u.edit + "|" + u.page] = u;
  }
  const rows = [];
  const add = (page, edit, farm, up, fail) => {
    const when = (p) => Number(p.postedAt || p.ranAt || p.at) || 0;
    const last = farm.reduce((m, p) => Math.max(m, when(p)), 0);
    const after = farm.slice().sort((a, b) => when(a) - when(b)).map((p) => ({ platform: p.platform || String(p.account).split(":")[0], at: when(p), status: p.status }));
    const base = { id: "yt-" + edit + "-" + page.id, kind: "youtube", account: ytAcc(page), platform: "youtube", page: page.id, edit, hq: false, after };
    if (up) {
      const t = upAt(up);
      // Report existing evidence to the calendar. A scheduled time passing cannot verify a private upload.
      const publicCheck = up.state === "scheduled" || up.linkCheck === "private" ? "scheduled" :
        up.linkCheck === "not_found" ? "unavailable" :
        up.state === "live" && up.linkCheck === "ok" && up.url ? "confirmed" : "unchecked";
      rows.push({ ...base, day: countDay(up), at: t, status: "posted", yt: {
        text: (t > now ? "Scheduled by Laura, public " + hm(t) : "Uploaded " + hm(Number(up.at)) + " by " + (up.bot || "Laura")),
        url: up.url || "", by: up.bot || "Laura", uploadedAt: Number(up.at) || 0, publicCheck
      } });
      return;
    }
    if (!last) return;
    const day = ieDay(last);
    if (fail && Number(fail.at) > last - 6 * 3600000) { rows.push({ ...base, day, at: last, status: "failed", yt: { text: (fail.bot || "Laura") + " couldn't upload it" + (fail.note ? ": " + fail.note : ""), by: fail.bot || "Laura" } }); return; }
    rows.push({ ...base, day, at: last, status: "scheduled", yt: { text: "YouTube: Laura posts it after TikTok and Instagram", by: "Laura" } });
  };
  for (const g of Object.values(groups)) add(g.page, g.edit, g.farm, ups[g.edit + "|" + g.page.id], fails[g.edit + "|" + g.page.id]);
  /* an upload of an edit the farm didn't post (a person's take) is still on its day */
  for (const [k, u] of Object.entries(ups)) {
    if (groups[k]) continue;
    const page = live.find((x) => x.id === u.page && x.youtube);
    if (page) add(page, u.edit, [], u, null);
  }
  /* at most DAY_MAX a day per channel: a waiting row past the day's DAY_MAX says it goes the next day */
  const byDay = {};
  for (const r of rows.filter((x) => x.day >= from).sort((a, b) => (a.status === "posted") === (b.status === "posted") ? a.at - b.at : a.status === "posted" ? -1 : 1)) {
    const k = r.account + "|" + r.day;
    byDay[k] = (byDay[k] || 0) + 1;
    if (r.status === "scheduled" && byDay[k] > DAY_MAX) { r.yt.over = true; r.yt.text = "YouTube takes " + DAY_MAX + " a day: Laura posts it the next day"; }
  }
  return rows.filter((x) => x.day >= from).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at));
}
export function lauraActivity(log, pages, now) {
  const byId = Object.fromEntries(pages.map((p) => [p.id, p]));
  return log.filter((x) => Number(x.at) > now - YT_DAYS * 86400000).sort((a, b) => b.at - a.at).slice(0, 300).map((x) => {
    const p = byId[x.page];
    return { id: x.id, account: p && p.youtube ? ytAcc(p) : "", page: x.page || "", pageName: p ? p.name : "", at: Number(x.at), kind: "yt_" + x.kind, status: x.ok === false ? "failed" : "completed",
      text: x.text || "", ...(x.url ? { url: x.url } : {}), ...(x.edit ? { edit: x.edit } : {}), by: x.by || "Laura", shots: [] };
  });
}
/* 9 Dec 2026 (Luke: "she should only upload what the account does so if its 2 uploads it should be 2 of 2"): the edits
   the niche's TikTok and Instagram post on that Irish day (scheduled or posted), never above DAY_MAX */
export function farmToday(farmPosts, page, day) {
  const mine = new Set([page.tiktok ? "tiktok:" + String(page.tiktok).toLowerCase() : "", page.instagram ? "instagram:" + String(page.instagram).toLowerCase() : ""].filter(Boolean));
  const edits = new Set();
  for (const x of farmPosts || []) {
    if (!x || !x.edit || ["cancelled", "failed", "skipped", "not_visible"].includes(x.status)) continue;
    const onPage = x.page ? x.page === page.id : mine.has(String(x.account || "").toLowerCase());
    const when = Number(x.ranAt || x.postedAt || x.at || 0);
    if (onPage && when && ieDay(when) === day) edits.add(x.edit);
  }
  return Math.min(DAY_MAX, edits.size);
}
/* ---------- Laura · YouTube in Accounts (11 Dec 2026) ----------
   Luke: "also make a section in accounts for laura all the youtube accounts on file anything she doesn't have access to
   red light and anything she confirms green light any errors orange light and a notification to be sent".
   One row per YouTube account on file (every live niche with a YouTube handle), plus a red row for a niche that posts on
   TikTok or Instagram with no YouTube channel at all ("Not set yet" niches are left out: they post nothing yet).
     green   Laura confirmed access (channel_access ok) for that same handle, and nothing is wrong
     red     she said she lost access, a lost-access or code prompt is reported, she never confirmed it, or no channel
     orange  an open problem she reported, her last upload there failed, or an upload is overdue (HQ's pushes, yt-release.mjs)
   `fix` is what Laura has to do, in words (her desk message and upload_queue / my_day). Pure: the readers are below. */
const STUDIO_PULSE_KEY = "banks/studio-pulse.json";
// Activated by the authenticated API listener. A missing grant, expired heartbeat
// or older listener cannot hand an attempted upload back to a browser operator.
export const publisherState = store => store.get(STUDIO_PULSE_KEY,{type:"json",consistency:"strong"});
async function apiOnly(store){ return (await publisherState(store))?.apiOnly===true; }

// The authenticated Mac checks channel IDs against its private allowlist. Keep those
// two slots reserved across offline checks. Adding a page never allocates a slot.
function apiSlots(pulse) {
  if (pulse?.apiSlots) return pulse.apiSlots;
  return pulse?.apiOnly && pulse.channels?.length===2 ? pulse.channels : null;
}
export function apiMember(pulse,page) {
  const slots=apiSlots(pulse);
  if (!slots) return !pulse?.apiOnly || !!page?.studioRoute && pulse.channels?.includes(page.studioRoute.channelId);
  return !!page?.studioRoute && slots.includes(page.studioRoute.channelId) &&
    page.studioRoute.handle===page.youtube && !B.youtubeOnPhone(page);
}
function delivery(pulse,page) {
  if (B.youtubeOnPhone(page)) return "iphone";
  if (apiSlots(pulse)) return apiMember(pulse,page) ? "api" : "setup";
  if (!page.studioRoute) return "setup";
  return pulse?.apiOnly ? "api" : "legacy";
}
const PULSE_LIMIT = 15 * 60000;

// A check-in is evidence of the desktop operator only. It can never set a
// green light or mark a video posted. Only the authenticated worker writes it.
export async function shortsMetrics(store, now, body) {
  const [pages, uploads, rel] = await Promise.all([B.readPagesStrict(store),
    readUploads(store,monthsAround(now),true),R.readReleases(store,true)]);
  return recordMetrics(store,now,body,pages,uploads,rel);
}
export async function studioPulse(store, now, body) {
  const ids = body?.channels;
  if (!Array.isArray(ids) || !ids.length || ids.length > 32 || new Set(ids).size !== ids.length ||
      ids.some(id => typeof id !== "string" || !/^UC[\w-]{22}$/.test(id)) ||
      !["ok","stale","error"].includes(body.status)) return {error:"invalid_request"};
  const pages = await B.readPagesStrict(store);
  const known = new Set(pages.filter(p=>!p.retired && p.studioRoute).map(p=>p.studioRoute.channelId));
  if (ids.some(id=>!known.has(id))) return {error:"unknown_route"};
  const apiAccess=body.apiAccess;
  if(apiAccess!==undefined && (!apiAccess || typeof apiAccess!=="object" || Array.isArray(apiAccess) ||
      Object.entries(apiAccess).some(([id,v])=>!ids.includes(id)||!["ready","check"].includes(v))))return {error:"invalid_request"};
  return mutate(store, STUDIO_PULSE_KEY, {}, prior => {
    const managed=!!apiAccess || prior?.apiOnly;
    const slots=apiSlots(prior) || (apiAccess && ids.length===2 ? ids : null);
    if ((managed && ids.length>2) || (slots && ids.some(id=>!slots.includes(id))))
      return {skip:true,value:{error:"unapproved_route"}};
    return {value:{ok:true},replace:{at:now,channels:ids,status:body.status,
      ...(managed?{apiOnly:true,apiAccess:apiAccess||{}}:{}),...(slots?{apiSlots:slots}:{})}};
  });
}
const readPulse = store => publisherState(store).catch(()=>null);

// A public receipt on the same route supersedes a transient upload warning.
// Retain the failed booking, access, rights and separate channel health checks.
function obsoleteMacWarning(i, at) {
  if (!(i.at>0 && i.at<at)) return false;
  if (["upload_failed","rate_limited"].includes(i.type)) return true;
  if (i.type!=="other" || !/\bmac\b/i.test(i.note || "")) return false;
  return /offline|rout(?:e|ing)|did not match|mismatch|not connected/i.test(i.note) &&
    !/access|verif|permission|sign.in|login|copyright|rights?|strike|restrict|claim|two.factor|suspend|duplicate|unsafe|risk/i.test(i.note);
}
function studioLight(p, now, acc, open, releases, uploads, pulse, health) {
  const r = p.studioRoute, since = Date.parse(r.since);
  const current = releases.filter(x=>x.mac && x.page===p.id && x.mac.account===r.account &&
    x.mac.channelId===r.channelId && x.mac.privacy==="public" && x.mac.at>=since);
  const pending = current.filter(x=>!x.doneAt);
  const verified = current.filter(x=>x.doneAt && x.liveAt && x.liveAt<=now && x.result==="uploaded" &&
    /^[\w-]{11}$/.test(x.videoId) && uploads.some(u=>u.videoId===x.videoId && u.sourcePost===x.mac.post &&
      u.edit===x.edit && u.state==="live" && u.result==="uploaded" && u.linkCheck==="ok"))
    .sort((a,b)=>b.liveAt-a.liveAt)[0];
  const checkedAt = pulse?.channels?.includes(r.channelId) ? pulse.at : 0;
  const report = (light, why, label, reason) => ({
    studio:true, light, why, label, reason, checkedAt,
    verifiedAt:verified?.liveAt || 0, videoId:verified?.videoId || "",
    fix:light==="green" ? "" : "Check the Mac connection and the existing video ID before any transfer."
  });
  if (acc.state!=="ok" || acc.channelId!==r.channelId || p.youtube!==r.handle ||
      open.some(i=>["lost_access","verify"].includes(i.type)))
    return report("red","access","Check access","Channel access or identity needs verification.");
  if (r.paused || r.privacy!=="public" || !postsOn(p,"youtube"))
    return report("orange","paused","Paused","Public YouTube publishing is paused.");
  if (checkedAt && pulse.apiAccess && pulse.apiAccess[r.channelId]!=="ready")
    return report("red","reconnect","Connect YouTube","The Mac could not verify API access for this channel. Reconnect it before scheduling.");
  const held=pending.find(x=>x.blocked);
  if (held) return report("orange","blocked","Needs review",
    (held.blocked==="unknown outcome" ? "An upload is on hold" : held.blocked)+
    (held.videoId ? " · Check the existing video. Do not upload again." : " · Check for an existing copy."));
  const active=open.filter(i=>!verified || !obsoleteMacWarning(i,verified.liveAt)).sort((a,b)=>b.at-a.at)[0];
  if (active) {
    const when=active.at>0 && active.at<=now ? " · "+R.ieDay(active.at)+" "+R.ieHm(active.at)+" Dublin" : "";
    const what=ISSUE_TYPES[active.type]?.label || "Reported issue";
    return report("orange","issue","Channel issue",what+when+". Check the account’s Activity for the original report.");
  }
  if (health && health.at>=since && ["problem","warning"].includes(health.state))
    return report("orange","issue","Channel issue","Studio health warning · "+R.ieDay(health.at)+". Check the latest channel review.");
  if (pending.some(x=>now-Math.max(x.releaseAt,x.progressAt || 0)>=R.RETRY_MS))
    return report("orange","late","Upload overdue","HQ has waited 30 minutes for a YouTube update.");
  if ((checkedAt && pulse.status!=="ok") || (R.inWindow(now) && R.ieHm(now)>="08:15" &&
      (!checkedAt || checkedAt>now || now-checkedAt>PULSE_LIMIT)))
    return report("orange","offline","Check Mac mini","The Mac publisher has stopped checking in or its queue needs attention.");
  if (!verified) return report("orange","first","First Short pending","Connected. A public Short still needs confirmation.");
  return report("green","verified","Verified working","Public Short confirmed on YouTube and in HQ.");
}

const LIGHT_ORDER = { red: 0, orange: 1, green: 2 };
export function lauraChannels({ pages, uploads, issues, relItems, names = null, now, pulse=null, health=[] }) {
  const rows = [];
  for (const p of (pages || []).filter((x) => x && !x.retired && !B.youtubeOnPhone(x))) {
    const niche = B.shownName(p, names) || p.name || "";
    if (!p.youtube) {
      if (B.isNotSet(p) || !(p.tiktok || p.instagram)) continue;
      rows.push({ id: "none:" + p.id, page: p.id, niche, handle: "", light: "red", why: "no_channel", reason: "No YouTube channel yet",
        fix: "Make a YouTube channel for " + niche + " (or ask Luke for its @handle), sign in, then channel_access with the @handle.", confirmedAt: 0, lastUploadAt: 0, waiting: 0 });
      continue;
    }
    const acc = B.accessOf(p, "youtube");
    const mine = (uploads || []).filter((u) => u && u.page === p.id && u.platform === "youtube").sort((a, b) => Number(b.at) - Number(a.at));
    const lastUp = mine.find((u) => u.result === "uploaded");
    const open = openIssues(issues || [], p.id, "youtube");
    const rel = (relItems || []).filter((x) => x.page === p.id && !x.doneAt);
    const waiting = rel.filter((x) => Number(x.releaseAt) <= now).length;
    const info = R.pushInfo(relItems || [], uploads || [], p.id, now);
    const row = { id: "youtube:" + low(p.youtube), page: p.id, niche, handle: p.youtube, confirmedAt: acc.at || 0, lastUploadAt: lastUp ? Number(lastUp.at) || 0 : 0, waiting };
    if (p.studioRoute) {
      const latest=health.filter(h=>h.page===p.id).sort((a,b)=>b.at-a.at)[0];
      rows.push({...row,...studioLight(p,now,acc,open,relItems || [],mine,pulse,latest)});
      continue;
    }
    const lost = open.find((i) => i.type === "lost_access" || i.type === "verify");
    const h = "@" + p.youtube;
    if (acc.state === "lost") Object.assign(row, { light: "red", why: "lost", reason: "Laura says she lost access", fix: "Sign in to " + h + " again, then channel_access ok." });
    else if (lost) Object.assign(row, { light: "red", why: "lost", reason: lost.type === "verify" ? "Laura can't get in: a verify or code prompt" : "Laura says she lost access", fix: "Get back into " + h + " (" + (ISSUE_TYPES[lost.type] || {}).label + "), then channel_access ok." });
    else if (acc.state !== "ok") Object.assign(row, { light: "red", why: "unconfirmed", reason: "Laura hasn't confirmed she can post here", fix: "Sign in to " + h + ", then channel_access ok." });
    else if (open.length) Object.assign(row, { light: "orange", why: "issue", reason: "Laura reported a problem: " + open.map((i) => (ISSUE_TYPES[i.type] || { label: i.type }).label).join(", "), fix: "Sort out what you reported on " + h + "; it clears once Luke marks it fixed or your next upload there works." });
    else if (mine[0] && mine[0].result === "failed") Object.assign(row, { light: "orange", why: "failed", reason: "Her last upload here failed", fix: "Your last upload to " + h + " failed: upload it again (upload_queue), then upload_done." });
    else if (info.red || info.late) Object.assign(row, { light: "orange", why: "late", reason: waiting > 1 ? waiting + " uploads are waiting past their time" : "An upload is waiting past its time", fix: "HQ pushed you uploads for " + h + " that aren't done: upload_queue, upload them, then upload_done." });
    else Object.assign(row, { light: "green", why: "ok", reason: "Laura confirmed she can post here", fix: "" });
    rows.push(row);
  }
  rows.sort((a, b) => LIGHT_ORDER[a.light] - LIGHT_ORDER[b.light] || (a.niche < b.niche ? -1 : a.niche > b.niche ? 1 : 0));
  const n = (l) => rows.filter((r) => r.light === l).length;
  const counts = { green: n("green"), orange: n("orange"), red: n("red") };
  return { rows, counts, line: counts.green + " green · " + counts.orange + " orange · " + counts.red + " red" };
}
export async function lauraChannelsRead(store, now) {
  const [pages, uploads, issues, relItems, names, pulse, health] = await Promise.all([B.readPages(store), readUploads(store, monthsAround(now),true),
    store.get(ISSUES_KEY,{type:"json",consistency:"strong"}).then(listOf), R.readReleases(store,true),
    B.readHandleNames(store), readPulse(store), LA.readHealth(store)]);
  return lauraChannels({ pages, uploads, issues, relItems, names, now, pulse, health });
}
/* for Laura's connector (upload_queue, my_day): her red and orange channels, the fix in words, worst first */
export const channelsToFix = (v) => v.rows.filter((r) => !r.studio && r.light !== "green").map((r) => ({ light: r.light, channel: r.handle ? "@" + r.handle : "none yet", niche: r.niche, why: r.reason, fix: r.fix, ...(r.waiting ? { uploads_waiting: r.waiting } : {}) }));

export async function youtubeView(store, now) {
  const [metrics, pages, farmPosts, uploads, log, health, notes, checksDoc, recs, relItems, issues, hnames, pulse] = await Promise.all([readMetrics(store,now).catch(()=>({})), B.readPages(store), readFarmPosts(store), readUploads(store, monthsAround(now),true),
    LA.readLog(store), LA.readHealth(store), LA.readNotes(store), store.get(CHECKS_KEY, { type: "json" }).catch(() => null), held(store).catch(() => []),
    R.readReleases(store,true),
    store.get(ISSUES_KEY,{type:"json",consistency:"strong"}).then(listOf), B.readHandleNames(store).catch(() => null),readPulse(store)]);
  const titles = Object.fromEntries(SONGS.map((x) => [x.slug, x.title])), byName = Object.fromEntries(recs.map((r) => [r.name, r]));
  const live = pages.filter((p) => !p.retired);
  const times = (checksDoc && Array.isArray(checksDoc.youtube) ? checksDoc.youtube : []).map(Number).filter(Number.isFinite);
  const lastCheck = times.length ? Math.max(...times) : 0, today = ieDay(now);
  const rels = R.releaseMap(relItems);
  const overview=lauraChannels({ pages, uploads, issues, relItems, names:hnames, now, pulse, health });
  const channels = live.filter((p) => p.youtube).map((p) => {
    const hs = health.filter((h) => h.page === p.id).sort((a, b) => b.at - a.at);
    const via=delivery(pulse,p);
    const studio=via==="api" || via==="legacy" ? p.studioRoute : null;
    const observation = currentObservation(p, now), replacement = replacementCheck(p,now);
    const signal=studio && overview.rows.find(row=>row.page===p.id && row.studio);
    const light=signal ? {tone:({green:"ok",orange:"warn",red:"bad"})[signal.light],state:signal.why,text:signal.label,reason:signal.reason,
      verifiedAt:signal.verifiedAt,videoId:signal.videoId,checkedAt:signal.checkedAt} : LA.lauraLight(p, R.pushInfo(relItems, uploads, p.id, now), now);
    const api=studio && pulse?.apiAccess ? (pulse.status==="ok" && pulse.at<=now && now-pulse.at<=PULSE_LIMIT &&
      pulse.apiAccess[studio.channelId]==="ready" ? "ready" : "check") : "";
    return { id: ytAcc(p), page: p.id, handle: p.youtube, delivery:via,
      ...(api ? {api,source:studio.account} : {}),
      ...(replacement && !apiSlots(pulse) ? {replacement:{at:replacement.at,handle:replacement.handle}} : {}),
      ...(observation && !apiSlots(pulse) ? {studioCheck:{at:observation.at, role:observation.role}} : {}),
      ...(studio ? { studio:{ paused:!!studio.paused, channelId:studio.channelId, since:studio.since, scheduled:Object.keys(studio.bookings || {}).length } } : {}), light, health: hs[0] || null, healthLog: hs.slice(0, 10), today: countFor(uploads, p.id, "youtube", today), expected: farmToday(farmPosts, p, today), max: DAY_MAX };
  });
  const from = addDays(today, -YT_DAYS);
  // Phone publication is already a farm post. Preserve actual receipts, failures
  // and open claims, but never invent another upload from the paired TikTok.
  const showRow = r => {
    if (r.status!=="scheduled") return true;
    const route=channels.find(c=>c.page===r.page)?.delivery;
    const x=rels[R.releaseKey(r.edit,r.page)];
    return route==="api" || route==="legacy" || (route==="setup" && !pulse?.apiOnly) || !!(x?.mac && (x.claimedAt || x.blocked || x.videoId));
  };
  const relText = (r) => {
    const x = rels[R.releaseKey(r.edit, r.page)];
    if (x?.mac) {
      if (x.previousHandle && x.blocked===parkedReason && !x.doneAt)
        return {...r,account:"youtube:"+x.previousHandle,status:"failed",yt:{...r.yt,by:"Mac Mini",review:true,
          text:"Held on @"+x.previousHandle+" for review. No transfer or retry."}};
      if (x.doneAt || r.status === "posted") return { ...r, yt:{ ...r.yt, by:"Mac Mini", stats:x.stats || null } };
      const at = Number(x.releaseAt);
      const late = now - Math.max(x.progressAt || 0, at) > R.RETRY_MS;
      const text = x.blocked ? "Review required · " + x.blocked : late ? "Missing update from the Mac Mini" :
        x.videoId ? "Processing on YouTube" : x.claimedAt ? "Uploading on the Mac Mini" : "Mac Mini due at " + hm(at);
      return { ...r, at, day:ieDay(at), after:r.after.filter(p => p.platform === "tiktok"),
        yt:{ text, by:"Mac Mini", release:at, review:!!(x.blocked || late), stats:x.stats || null } };
    }
    const page = live.find(p => p.id === r.page), rec = byName[r.edit];
    if (!x && page && rec?.taken && r.status === "scheduled" && Mac.routeFor(rec, page, undefined, farmPosts)) {
      const after = r.after.filter(p => p.platform === "tiktok");
      const at = after[0]?.at || r.at;
      return { ...r, after, at, day:ieDay(at), yt:{ by:"Mac Mini", text:"Waiting for a matching TikTok report and channel check" } };
    }
    if (!x || x.doneAt || r.status !== "scheduled" || r.yt.over) return r;
    const sent = (x.pushes || []).length ? Number(x.pushes[0].at) : 0, t = Number(x.releaseAt);
    return { ...r, yt: { ...r.yt, release: t, text: x.redAt ? "Red: Laura hasn't uploaded it after two pushes from HQ" : sent ? "HQ sent it to Laura at " + hm(sent) : "HQ sends it to Laura at " + hm(t) + (ieDay(t) === r.day ? "" : " on " + dayWords(ieDay(t))) } };
  };
  return { now, lastCheck, checksToday: times.filter((t) => ieDay(t) === today).length, pushWindow: R.OPEN + " to " + R.CLOSE, pushGapMinutes: R.GAP_MS / 60000, max: DAY_MAX,
    /* 11 Dec 2026: Accounts' "Laura · YouTube" section */
    laura: overview,
    channels, rows: youtubeRows({ pages, farmPosts, uploads, now }).filter(showRow).map(relText).map(row=>attachMetrics(row,channels,metrics)).sort((a,b) => a.at-b.at).map((r) => (byName[r.edit] ? { ...r, label: editLabel(byName[r.edit], titles) } : r)),
    notes: notes.filter((n) => n.day >= from).sort((a, b) => b.at - a.at).slice(0, 200).map((n) => { const p = live.find((x) => x.id === n.page); return { ...n, account: p && p.youtube ? ytAcc(p) : "", pageName: p ? p.name : "" }; }),
    activity: lauraActivity(log, pages, now) };
}
/* ?sample=1: the made-up YouTube side, on the made-up niches (edits-sample.mjs SAMPLE_PAGES) and the made-up farm posts
   (farm.mjs sample: Instagram @example_page's sample-edit-0 / -9 / -1 / -2) */
export function sampleYoutube(now) {
  const H = 3600000, today = ieDay(now), yday = addDays(today, -1);
  const ch = (id, page, handle, light, health, n) => ({ id: "youtube:" + handle, page, handle, light, health, healthLog: health ? [health] : [], today: n, expected: Math.max(n, 2), max: DAY_MAX });
  const h1 = { id: "hs1", at: now - 3 * H, page: "pgsample01", state: "ok", subscribers: 1240, views48h: 5300, note: "", by: "Laura" };
  const h4 = { id: "hs4", at: now - 26 * H, page: "pgsample04", state: "warning", subscribers: 310, views48h: 420, note: "One Short is limited for a reused clip; the rest are fine.", by: "Laura" };
  const ig = (h) => ({ platform: "instagram", at: now + h * H, status: h < 0 ? "verified" : "scheduled" });
  const rows = [
    { id: "yt-sample-edit-9-pgsample01", kind: "youtube", account: "youtube:example_page", platform: "youtube", page: "pgsample01", edit: "sample-edit-9", hq: false, label: "Touch Me · Notting Hill", after: [ig(-50)], day: ieDay(now - 49 * H), at: now - 49 * H, status: "posted", yt: { text: "Uploaded " + hm(now - 49 * H) + " by Laura", url: "https://www.youtube.com/shorts/sample9", by: "Laura", uploadedAt: now - 49 * H } },
    { id: "yt-sample-edit-0-pgsample01", kind: "youtube", account: "youtube:example_page", platform: "youtube", page: "pgsample01", edit: "sample-edit-0", hq: false, label: "Touch Me · The Notebook", after: [ig(-20)], day: ieDay(now - 19 * H), at: now - 19 * H, status: "posted", yt: { text: "Uploaded " + hm(now - 19 * H) + " by Laura", url: "https://www.youtube.com/shorts/sample0", by: "Laura", uploadedAt: now - 19 * H } },
    { id: "yt-sample-edit-1-pgsample01", kind: "youtube", account: "youtube:example_page", platform: "youtube", page: "pgsample01", edit: "sample-edit-1", hq: false, label: "Me Dá Seu Body · Titanic", after: [ig(5)], day: ieDay(now + 5 * H), at: now + 5 * H, status: "scheduled", yt: { text: "YouTube: Laura posts it after TikTok and Instagram", by: "Laura" } },
    { id: "yt-sample-edit-2-pgsample01", kind: "youtube", account: "youtube:example_page", platform: "youtube", page: "pgsample01", edit: "sample-edit-2", hq: false, label: "Touch Me · Pride and Prejudice", after: [ig(26)], day: ieDay(now + 26 * H), at: now + 26 * H, status: "scheduled", yt: { text: "YouTube: Laura posts it after TikTok and Instagram", by: "Laura" } },
  ];
  const act = (id, page, acc, hrs, kind, text, o = {}) => ({ id, account: acc, page, pageName: "", at: now - hrs * H, kind: "yt_" + kind, status: o.ok === false ? "failed" : "completed", text, by: "Laura", shots: [], ...(o.url ? { url: o.url } : {}), ...(o.edit ? { edit: o.edit } : {}) });
  const A = "youtube:example_page", A4 = "youtube:example_page_three";
  const activity = [
    act("ls1", "pgsample01", A, 0.6, "health", "Healthy · 1240 subscribers · 5300 views in 48 h"),
    act("ls2", "pgsample01", A, 18.8, "complete", "Completed: all three posted (Touch Me · The Notebook)", { edit: "sample-edit-0" }),
    act("ls3", "pgsample01", A, 19, "upload", "Uploaded to YouTube, public now", { url: "https://www.youtube.com/shorts/sample0", edit: "sample-edit-0" }),
    act("ls4", "pgsample01", A, 19.2, "pickup", "Picked up Touch Me · The Notebook from HQ", { edit: "sample-edit-0" }),
    act("ls5", "pgsample04", A4, 26, "health", "Something to watch · 310 subscribers · 420 views in 48 h. One Short is limited for a reused clip; the rest are fine.", { ok: true }),
    act("ls6", "pgsample01", A, 49, "upload", "Uploaded to YouTube, public now", { url: "https://www.youtube.com/shorts/sample9", edit: "sample-edit-9" }),
    act("ls7", "pgsample05", "youtube:example_page_four", 30, "issue", "Lost access: The channel asks for a new sign-in.", { ok: false }),
  ];
  const notes = [
    { id: "ns1", day: ieDay(now - 19 * H), page: "pgsample01", edit: "sample-edit-0", note: "Uploaded Touch Me · The Notebook to @example_page at " + hm(now - 19 * H) + ", public now. Instagram had it up first.", by: "Laura", at: now - 19 * H + 120000, account: A, pageName: "Sample Fan Page" },
    { id: "ns2", day: ieDay(now - 49 * H), page: "pgsample01", edit: "sample-edit-9", note: "Uploaded the second Touch Me edit to @example_page at " + hm(now - 49 * H) + ".", by: "Laura", at: now - 49 * H + 120000, account: A, pageName: "Sample Fan Page" },
  ];
  /* 11 Dec 2026: Laura · YouTube, made up (one of each light) */
  const laura = lauraChannels({ now, uploads: [{ page: "pgsample01", platform: "youtube", result: "uploaded", at: now - 19 * H }, { page: "pgsample04", platform: "youtube", result: "failed", at: now - 5 * H }], issues: [], relItems: [],
    pages: [{ id: "pgsample01", name: "Sample Fan Page", tiktok: "example_page", youtube: "example_page", access: { youtube: { state: "ok", handle: "example_page", by: "Laura", at: now - 30 * H } } },
      { id: "pgsample04", name: "Sample Bad Girl Page", tiktok: "example_page_three", youtube: "example_page_three", access: { youtube: { state: "ok", handle: "example_page_three", by: "Laura", at: now - 50 * H } } },
      { id: "pgsample05", name: "Sample BR Page", tiktok: "example_page_four", youtube: "example_page_four", access: { youtube: { state: "lost", handle: "example_page_four", by: "Laura", at: now - 30 * H } } },
      { id: "pgsample06", name: "Sample New Page", tiktok: "example_page_five", youtube: "example_page_five" },
      { id: "pgsample07", name: "Sample Quiet Page", instagram: "example_page_six" }] });
  return { sample: true, now, lastCheck: now - 35 * 60000, checksToday: 2, laura, pushWindow: R.OPEN + " to " + R.CLOSE, pushGapMinutes: R.GAP_MS / 60000, max: DAY_MAX,
    channels: [
      ch("y1", "pgsample01", "example_page", { tone: "ok", state: "on", text: "Laura is on it", at: now - 35 * 60000 }, h1, ieDay(now - 19 * H) === today ? 1 : 0),
      ch("y4", "pgsample04", "example_page_three", { tone: "warn", state: "late", text: "Laura hasn't answered HQ's push from " + hm(now - 45 * 60000), at: now - 45 * 60000 }, h4, 0),
      ch("y5", "pgsample05", "example_page_four", { tone: "bad", state: "lost", text: "Laura lost access to this channel: The channel asks for a new sign-in." }, null, 0),
    ], rows, notes, activity, yday };
}

/* The worker generates and durably saves its claim ID before requesting a job.
   A lost response can be replayed. A different machine cannot take over a claim. */
export function previewOwner(page, now) {
  if (B.youtubeOnPhone(page)) return null;
  if ((!process.env.MAC_SHORTS_ROUTES && !page.studioRoute) || !page.tiktok || !page.youtube) return null;
  if (page.studioRoute?.paused) return "review";
  try {
    const route = Mac.routeFor({name:"preview",taken:{page:page.id,at:now,platforms:["tiktok","youtube"]}},page);
    if (!route) return null;
    const yt=B.accessOf(page,"youtube");
    return yt.state==="ok" && yt.channelId===route.channelId ? route.privacy : "review";
  } catch { return "review"; }
}
// A timed-out Mac may still have the original untouched ticket. The owner
// must reconcile Studio first. Never release it to a new claim or retry a transfer.
function sameTicket(x, b, t) {
  return !!(x?.mac && t && x.mac.channelId === b.channelId && x.mac.account === b.account &&
    x.page === b.page && x.mac.privacy === b.privacy && x.edit === t.edit &&
    x.mac.post === t.post && x.mac.sha256 === t.sha256 && x.mac.at === t.at);
}
function untouched(x) {
  return !x.doneAt && !x.result && !x.liveAt && !x.videoId && !x.transferAt && !x.reviewAt && !x.pushes?.length;
}
function timedOut(x, b, t, now) {
  return sameTicket(x, b, t) && t.id === x.id &&
    x.claim === b.claim && x.claimedAt && x.blocked === "unknown outcome" && !x.resumedAt &&
    x.mac.privacy === "public" && now >= x.mac.at && now - x.mac.at < 86400000 && untouched(x);
}

function canResume(x, b, now) {
  return b.resume?.checkedInStudio === true && timedOut(x,b,b.resume,now);
}

// Read-only preflight for an exact booking. Never return another worker's
// ticket, claim or caption. A positive result is not authority to transfer.
async function studioCheck(store, now, b) {
  const matches = (await store.get(R.RELEASES_KEY, {type:"json",consistency:"strong"}))?.items?.filter(x=>sameTicket(x,b,b.check)) || [];
  if (matches.length !== 1) return "unmatched";
  const x = matches[0];
  if ((x.claim || "") !== (b.claim || "")) return "review";
  // A known video may be inspected in place. Never return the ID, renew a
  // claim or make a transferred ticket eligible for file selection.
  const draft = !!(b.check.videoId && x.claim && x.claimedAt && x.transferAt &&
    x.id === b.check.id && x.mac.privacy === "public" && /^[A-Za-z0-9_-]{11}$/.test(b.check.videoId) &&
    x.videoId === b.check.videoId && !x.blocked && !x.doneAt && !x.liveAt && !x.result &&
    !x.reviewAt && !x.pushes?.length && R.isDue(x,now) && R.inWindow(now) &&
    x.transferAt <= now && now >= x.mac.at && now - x.mac.at <= 40 * 60000);
  if (!draft && (b.check.videoId || !untouched(x))) return "review";
  const {list} = await youtubeWaiting(store,now,true);
  const w = list.find(v=>v.page.id===x.page && v.rec.name===x.edit);
  if (!w?.mac || w.paused || JSON.stringify(w.mac)!==JSON.stringify(x.mac)) return "review";
  if (draft) return "draft";
  if (!x.blocked) return x.claim ? "assigned" : "waiting";
  return timedOut(x,b,b.check,now) ? "timed_out" : "review";
}
export async function macPoll(store, now, body) {
  const { claim, channelId, privacy, page, account } = body || {};
  if (!/^[a-f0-9]{32}$/.test(claim) || !/^UC[\w-]{22}$/.test(channelId) || !["private","public"].includes(privacy))
    return { error: "invalid_request" };
  const doc = await store.get(R.RELEASES_KEY, { type:"json", consistency:"strong" });
  const matches = x => x.mac?.channelId === channelId && x.mac.privacy === privacy && !x.doneAt &&
    (body.resume ? canResume(x,body,now) : !x.blocked) &&
    (body.posts === undefined || (Array.isArray(body.posts) && body.posts.includes(x.mac.post))) &&
    (!x.claim || x.claim === claim) && !x.pushes?.length && R.isDue(x, now) &&
    (page === undefined || x.page === page) && (account === undefined || x.mac.account === account);
  if (doc?.items?.some(x => x.claim === claim && x.blocked && !canResume(x,body,now))) return {job:null, review:true};
  if (!doc?.items?.some(matches)) return { job:null };
  // The two approved channels retain their routes during a failed check, but
  // a stale signal cannot start a transfer. Existing receipts still reconcile.
  const pulse=await publisherState(store);
  if (apiSlots(pulse) && (!apiSlots(pulse).includes(channelId) || !pulse.channels?.includes(channelId) ||
      pulse.status!=="ok" || pulse.apiAccess?.[channelId]!=="ready" ||
      !Number.isSafeInteger(pulse.at) || pulse.at>now || now-pulse.at>PULSE_LIMIT)) return {job:null};
  const [{ list }, rows] = await Promise.all([youtubeWaiting(store, now, true), readUploads(store, monthsAround(now), true)]);
  let result;
  await R.updateReleases(store, releases => {
    result = null;
    const pending = releases.filter(matches).sort((a,b) => Number(!!b.claim) - Number(!!a.claim) || a.releaseAt - b.releaseAt);
    for (const x of pending) {
      const w = list.find(v => v.rec.name === x.edit && v.page.id === x.page);
      if (!w?.mac || w.paused || JSON.stringify(x.mac) !== JSON.stringify(w.mac) || !Mac.eligible(x, now, rows, releases)) continue;
      if (releases.some(y => y.claim === claim && y.id !== x.id)) continue;
      if (x.blocked) {
        x.resumedAt = now;
        delete x.blocked;
      }
      x.claim = claim;
      x.claimedAt ||= now;
      x.progressAt = now;
      result = { ...x.mac, id:x.id, edit:x.edit, page:x.page, videoId:x.videoId || "" };
      return true;
    }
    return false;
  });
  return { job:result };
}

// A human-confirmed, already transferred draft may be finished once. The ticket
// stays blocked for polling and cannot be selected, transferred or renewed.
export async function existingDraftIntent(store,now,b,accounts) {
  const no={error:"check_existing_draft"};
  if (b?.state!=="existing" || b.ownerApproved!==true || b.privateDraftChecked!==true ||
      b.duplicateCheck!==true || b.fieldsChecked!==true || b.privacy!=="public" ||
      !/^[a-f0-9]{32}$/.test(b.claim || "") || !/^[\w-]{11}$/.test(b.videoId || "") ||
      !b.id || b.id!==b.check?.id || !R.inWindow(now)) return no;
  const {check,...route}=b;
  if (!(await studioReadiness(store,now,route,accounts)).ready) return no;
  const [{list},rows]=await Promise.all([youtubeWaiting(store,now,true),readUploads(store,monthsAround(now),true)]);
  const current=list.filter(w=>w.page.id===b.page && w.rec.name===check.edit);
  if (current.length!==1 || !current[0].mac || current[0].paused ||
      rows.some(r=>r.videoId===b.videoId)) return no;
  let allowed=false;
  await R.updateReleases(store,releases=>{
    allowed=false;
    const matches=releases.filter(x=>x.id===b.id || x.videoId===b.videoId || x.claim===b.claim);
    const x=matches[0];
    if (matches.length!==1 || !sameTicket(x,b,check) || x.id!==b.id || x.claim!==b.claim ||
        x.videoId!==b.videoId || x.blocked!=="unknown outcome" || x.existingIntent || x.liveAt ||
        x.doneAt || x.result || x.pushes?.length || !x.claimedAt || !(x.transferAt>=x.claimedAt) ||
        !(x.reviewAt>=x.transferAt && x.reviewAt<=now) || now-x.mac.at<=40*60000 || now-x.mac.at>=86400000 ||
        JSON.stringify(current[0].mac)!==JSON.stringify(x.mac) || !Mac.eligible(x,now,rows,releases)) return false;
    x.existingIntent={at:now,videoId:x.videoId,reviewAt:x.reviewAt};
    allowed=true;
    return true;
  });
  return allowed ? {ok:true,videoId:b.videoId,until:now+120000} : no;
}

export async function macReport(store, now, b) {
  const states = ["selecting","processing","private","live","review","stats"];
  if (!states.includes(b?.state) || !/^[a-f0-9]{32}$/.test(b.claim) ||
      (!["selecting","review"].includes(b.state) && !/^[\w-]{11}$/.test(b.videoId || ""))) return { error:"invalid_request" };
  let saved;
  await R.updateReleases(store, releases => {
    saved = null;
    const x = releases.find(v => v.id === b.id && v.mac && v.claim === b.claim && v.mac.channelId === b.channelId);
    if (!x || (b.videoId && releases.some(r => r.id !== x.id && r.videoId === b.videoId)) || x.videoId && x.videoId !== b.videoId) return false;
    if (x.blocked && x.blocked!=="private test" && b.state!=="review") {
      // Accept a delayed receipt even after the click window closed. It must
      // refer to the ID with a recorded intent and the same original hold.
      if (b.state!=="live" || b.existing!==true || x.blocked!=="unknown outcome" ||
          x.existingIntent?.videoId!==b.videoId || x.existingIntent.reviewAt!==x.reviewAt ||
          x.videoId!==b.videoId || x.mac.privacy!=="public" || now<x.existingIntent.at) return false;
      delete x.blocked;
    }
    if (b.state === "selecting") {
      if (x.blocked || b.videoId || !untouched(x) || !R.inWindow(now) || !R.isDue(x,now) ||
          !(x.progressAt <= now && now-x.progressAt < 90000)) return false;
      x.transferAt = now;
    } else if (b.state === "stats") {
      if (!x.videoId) return false;
      x.stats = { at:now };
      for (const key of ["views","likes","comments"]) if (Number.isSafeInteger(b[key]) && b[key] >= 0) x.stats[key] = b[key];
      const hours = (now - (x.liveAt || x.claimedAt)) / 3600000;
      const bucket = hours >= 167 ? "7d" : hours >= 47 ? "48h" : hours >= 23 ? "24h" : "1h";
      x.measures = { ...x.measures, [bucket]:x.stats };
    } else if (x.liveAt) {
      if (b.state !== "live") return false;
    } else if (b.state === "review") {
      x.reviewAt = now;
      x.blocked = ["wrong channel","file mismatch","unknown outcome","processing failed","visibility mismatch","check connection","missing local history","invalid media",
        "YouTube restrictions require review","YouTube caption mismatch","check disclosures","check audience",
        "matching YouTube upload needs review","matching filename needs review"].includes(b.reason) ? b.reason : "check upload";
    } else {
      if (b.state !== "processing" && (b.state === "private" ? "private" : "public") !== x.mac.privacy) return false;
      x.videoId = b.videoId;
      if (b.state === "private") x.blocked = "private test";
      if (b.state === "live") x.liveAt = now;
    }
    x.progressAt = now;
    saved = { ...x };
    return true;
  });
  if (!saved) return { error:"check_assignment" };
  if (b.state !== "live" || saved.doneAt) return { ok:true };
  // Project a durable receipt to both existing views. Either write can be replayed.
  const { edit, page, videoId, liveAt:at } = saved;
  const url = "https://www.youtube.com/shorts/" + videoId;
  const row = { edit, page, videoId, at, url, platform:"youtube", bot:"Mac Mini", result:"uploaded",
    state:"live", linkCheck:"ok", caption:cleanLine(saved.mac.caption,300), goesLive:"", sourcePost:saved.mac.post };
  await mutate(store, uploadsKey(new Date(at).toISOString().slice(0,7)), [], doc => {
    const rows = listOf(doc);
    if (rows.some(u => u.platform === row.platform && u.videoId === videoId)) return {skip:true};
    return { replace: rows.concat(row).slice(-B.MAX_ROWS) };
  });
  await B.writeSeen(store, { ...row, day:spDay(at), match:"exact", upload:true }, {keepAfter:saved.claimedAt});
  await autoFix(store, at, page, "youtube", i=>obsoleteMacWarning(i,at), "Mac Mini", "A later public Short was confirmed on this channel.");
  await R.updateReleases(store, releases => {
    const r = releases.find(v => v.id === saved.id && v.videoId === videoId);
    if (!r) return false;
    r.doneAt = at; r.result = "uploaded"; return true;
  });
  return { ok:true, url };
}

// A signed-in Mac operator checks Studio in Chrome. This short-lived report
// alone never activates a channel or records a publication. The owner must
// independently supply the matching channel ID in Accounts.
const studioObservationMs = 10 * 60 * 1000;
const macAccessBy = "Studio on Mac mini";
function currentObservation(page, now) {
  const x = page.studioObservation;
  if (!x || page.retired || page.studioRoute || B.accessOf(page, "youtube").state !== "waiting" ||
      !Number.isSafeInteger(x.at) || x.at > now || now - x.at >= studioObservationMs ||
      x.handle !== page.youtube || x.tiktok !== page.tiktok || x.page !== page.id ||
      !["manager", "owner"].includes(x.role) || !/^UC[\w-]{22}$/.test(x.channelId)) return null;
  return x;
}
// A worker can propose one exact replacement after verifying the API grant.
// Only an owner who independently enters that ID can switch future bookings.
function replacementCheck(page,now) {
  const x=page.studioObservation, old=page.studioRoute;
  if (!old || old.paused || x?.kind!=="api-replacement" || !Number.isSafeInteger(x.at) ||
      x.at>now || now-x.at>=studioObservationMs || x.previous!==page.youtube ||
      x.priorId!==old.channelId || x.previous!==old.handle || x.account!==old.account ||
      x.page!==page.id || x.tiktok!==page.tiktok || x.since!==old.since) return null;
  return x;
}
function replacementPage(pages,b,accounts) {
  const page=pages.find(p=>p.id===b.page && !p.retired), old=page?.studioRoute;
  const sources=accounts.filter(a=>a.page===b.page && a.platform==="tiktok" && a.enabled && !a.paused && !a.trackOnly && a.posting?.on);
  if (!old || old.paused || old.privacy!=="public" || old.channelId!==b.priorId ||
      old.handle!==b.previous || page.youtube!==b.previous || page.tiktok!==b.tiktok ||
      !B.handlesStyle(page,"anime") || !B.lockedTypes(page).includes("anime") ||
      old.account!==b.account || sources.length!==1 || sources[0].id!==b.account ||
      sources[0].handle!==b.tiktok || !sources[0].confirmedPosting || !postsOn(page,"youtube") ||
      B.accessOf(page,"youtube").channelId!==old.channelId ||
      !/^[a-z0-9._-]{3,30}$/.test(b.handle) || b.handle===b.previous ||
      !/^UC[\w-]{22}$/.test(b.channelId) || b.channelId===old.channelId ||
      pages.some(p=>p!==page && !p.retired && (p.youtube===b.handle ||
        p.studioRoute?.channelId===b.channelId || B.accessOf(p,"youtube").channelId===b.channelId)))
    refuse("Check the locked Anime group, confirmed TikTok source and both channel IDs.");
  return page;
}
async function proposeReplacement(store,now,b,accounts) {
  if (b.apiVerified!==true || b.readUploads!==true || b.canUpload!==true ||
      !Number.isSafeInteger(b.checkedAt) || b.checkedAt>now || now-b.checkedAt>=studioObservationMs)
    refuse("Verify the new channel and upload access on the Mac.");
  await mutate(store,B.PAGES_KEY,[],pages=>{
    const p=replacementPage(pages,b,accounts);
    if (p.studioObservation?.at>=b.checkedAt) refuse("Refresh the channel check.");
    p.studioObservation={kind:"api-replacement",page:p.id,account:b.account,tiktok:b.tiktok,
      previous:p.youtube,priorId:p.studioRoute.channelId,since:p.studioRoute.since,
      handle:b.handle,channelId:b.channelId,at:b.checkedAt};
    return {replace:pages};
  });
  return {ok:true,expiresAt:b.checkedAt+studioObservationMs};
}
const parkedReason="Previous channel · review only";
async function replaceStudio(store,now,b,accounts) {
  const get=key=>store.get(key,{type:"json",consistency:"strong"});
  const [pages,doc,issues,pulse,uploads]=await Promise.all([get(B.PAGES_KEY),get(FARM_POSTS),get(ISSUES_KEY),
    get(STUDIO_PULSE_KEY),readUploads(store,monthsAround(now),true)]);
  const match=pages=>{
    const p=pages.find(p=>p.id===b.page && !p.retired), x=p && replacementCheck(p,now);
    if (!x || x.at!==b.observedAt || x.previous!==b.handle || x.priorId!==b.channelId ||
        x.handle!==b.nextHandle || x.channelId!==b.nextChannelId) refuse("Refresh the verified channel and enter its exact ID.");
    return replacementPage(pages,x,accounts);
  };
  const page=match(pages), old=page.studioRoute;
  if (!pulse?.apiOnly || pulse.status!=="ok" || !Number.isSafeInteger(pulse.at) || pulse.at>now ||
      now-pulse.at>=PULSE_LIMIT || !pulse.channels?.includes(old.channelId) || pulse.apiAccess?.[old.channelId]!=="check" ||
      pausing(listOf(issues),page.id,"youtube").length || !Array.isArray(doc?.items))
    refuse("Check the API listener and previous connection before switching.");
  const jobs=doc.items.filter(p=>p.page===page.id || p.account===old.account);
  if (jobs.some(p=>!["cancelled","posted","verified","skipped"].includes(p.status) ||
        (["posted","verified"].includes(p.status) && !(p.postedAt>0 && p.postedAt<now-86400000))))
    refuse("Review recent or scheduled phone bookings before switching.");
  // Use the same conditional update as a claim. A concurrent transfer wins or
  // finds a blocked job. Preserve the post, channel, caption and receipt fields.
  await R.updateReleases(store,rows=>{
    let changed=false;
    for (const x of rows.filter(x=>x.page===page.id && !x.doneAt)) {
      if (!x.mac || x.mac.channelId!==old.channelId || x.mac.account!==old.account ||
          !untouched(x) || x.claim || x.claimedAt || x.resumedAt || x.progressAt ||
          (x.blocked && x.blocked!==parkedReason) || !(x.releaseAt>0 && x.releaseAt<=now-86400000) ||
          !jobs.some(p=>p.id===x.mac.post && p.page===page.id && p.account===old.account && p.edit===x.edit &&
            p.postedAt===x.mac.at && ["posted","verified"].includes(p.status)) ||
          uploads.some(u=>u.page===x.page && u.platform==="youtube" && u.edit===x.edit))
        refuse("Reconcile pending jobs or attempted transfers before switching.");
      if (!x.blocked) {
        x.blocked=parkedReason;
        x.previousHandle=old.handle;
        changed=true;
      }
    }
    return changed;
  });
  return mutate(store,B.PAGES_KEY,[],current=>{
    const p=match(current), x=p.studioObservation;
    p.youtube=x.handle;
    p.access={...p.access,youtube:{state:"ok",by:"YouTube API on Mac mini",at:x.at,handle:x.handle,channelId:x.channelId}};
    p.studioRoute={handle:x.handle,channelId:x.channelId,account:x.account,privacy:"public",
      since:new Date(now).toISOString(),bookings:{},...(B.warmingOf(p).includes("tiktok")?{phoneSource:true}:{})};
    delete p.studioObservation;
    p.updatedAt=new Date(now).toISOString();
    return {replace:current,value:{ok:true,active:true,scheduled:0,needsChannel:needsChannel(current)}};
  });
}

export async function observeStudio(store, now, b, accounts) {
  const slots=apiSlots(await publisherState(store));
  if (slots && (!slots.includes(b?.channelId) || b?.kind==="api-replacement"))
    refuse("The two API channels are fixed. Set up other channels on an iPhone.");
  if (b?.kind==="api-replacement") return proposeReplacement(store,now,b,accounts);
  const sources = accounts.filter(a => a.page === b?.page && a.platform === "tiktok" &&
    a.enabled && !a.paused && !a.trackOnly && a.posting?.on);
  if (sources.length !== 1 || sources[0].id !== b.account || sources[0].handle !== b.tiktok ||
      !/^tiktok:[\w.]+$/.test(b.account) || !b.tiktok || typeof b.channelId !== "string" ||
      !/^UC[\w-]{22}$/.test(b.channelId) || !["manager","owner"].includes(b.role) ||
      b.content !== true || b.shorts !== true || b.canUpload !== true ||
      !Number.isSafeInteger(b.checkedAt) || b.checkedAt > now || now - b.checkedAt >= studioObservationMs)
    refuse("Check the signed-in channel, Content and Shorts on the Mac again.");
  await mutate(store, B.PAGES_KEY, [], doc => {
    const pages = listOf(doc), page = pages.find(p => p.id === b.page && !p.retired);
    if (!page || !page.youtube || page.youtube !== b.handle || page.tiktok !== b.tiktok ||
        page.studioRoute || B.accessOf(page,"youtube").state !== "waiting" ||
        page.studioObservation?.at >= b.checkedAt ||
        pages.some(p => p !== page && !p.retired && (p.youtube === b.handle ||
          p.studioRoute?.channelId === b.channelId || B.accessOf(p,"youtube").channelId === b.channelId)))
      refuse("The Studio pairing changed. Check Accounts again.");
    page.studioObservation = { page:page.id, handle:page.youtube, tiktok:page.tiktok,
      account:b.account, role:b.role, at:b.checkedAt, channelId:b.channelId };
    return { replace:pages };
  });
  return { ok:true, expiresAt:b.checkedAt + studioObservationMs };
}

// The owner assigns a Studio channel inside HQ. No account data is shipped in the site.
export async function setStudio(store, now, b, accounts) {
  const pageId = String(b?.page || "");
  if (!["enable","pause","resume","return","replace"].includes(b?.action) || !pageId) refuse("Choose an account and action.");
  if (process.env.MAC_SHORTS_ROUTES && JSON.parse(process.env.MAC_SHORTS_ROUTES)[pageId]) refuse("This channel is managed by the deployment settings.");
  if ((await B.readPagesStrict(store)).some(p => p.id===pageId && B.youtubeOnPhone(p))) refuse("A phone uploads this channel. Take it off the phone first.");
  const slots=apiSlots(await publisherState(store));
  if (slots && (b.action==="replace" || b.action==="enable" || b.action==="return" || !slots.includes(b.channelId)))
    refuse("The two API channels are fixed. Set up other channels on an iPhone.");
  if (b.action==="replace") return replaceStudio(store,now,b,accounts);
  const get = key => store.get(key,{type:"json",consistency:"strong"});
  const [doc, rels, issues, uploads] = await Promise.all([get(FARM_POSTS),get(R.RELEASES_KEY),get(ISSUES_KEY),readUploads(store,monthsAround(now),true)]);
  const releases = (rels?.items || []).filter(r=>r.page===pageId);
  const openPost=(doc?.items || []).some(p => p.page === pageId && p.platform === "tiktok" &&
    p.status !== "cancelled" && p.status !== "posted");
  const bookings = {};
  const sources = accounts.filter(a=>a.page===pageId && a.platform==="tiktok" && a.enabled && !a.paused && !a.trackOnly && a.posting?.on);
  if (b.action==="enable" || b.action==="resume") {
    if (sources.length!==1 || !/^tiktok:[\w.]+$/.test(sources[0].id)) refuse("Check the active TikTok source for this account.");
    if (pausing(listOf(issues),pageId,"youtube").length) refuse("Resolve the open YouTube issue before switching.");
    if (!/^UC[\w-]{22}$/.test(b.channelId)) refuse("Enter the Studio channel ID.");
    if (b.action==="enable") {
      const pageForBooking=listOf(await get(B.PAGES_KEY)).find(p=>p.id===pageId);
      const posts=(doc?.items || []).filter(p=>p.page===pageId && p.platform==="tiktok" && p.status!=="cancelled");
      for (const p of posts) {
        if (p.account!==sources[0].id || p.status!=="scheduled" || !(p.at>now) || p.postedAt || !NAME_RE.test(p.edit)) continue;
        if (posts.filter(x=>x.edit===p.edit).length!==1 || releases.some(x=>x.edit===p.edit) ||
            uploads.some(u=>u.page===pageId && u.platform==="youtube" && u.edit===p.edit)) continue;
        const rec=await get("post/"+p.edit+".json");
        if (!rec || !HELD.includes(rec.state) || !B.required(B.rowOfRecord(rec),pageForBooking).includes("youtube") || rec.name!==p.edit || rec.taken?.page!==pageId || !(p.createdAt>=rec.taken.at) ||
            !/^s[a-z0-9]{2,40}$/.test(p.id) || !/^[a-f0-9]{64}$/.test(rec.sha256)) continue;
        bookings[p.edit]={post:p.id,sha256:rec.sha256};
      }
    }
  }
  let result;
  await mutate(store,B.PAGES_KEY,[],doc=>{
    const pages=listOf(doc), page=pages.find(p=>p.id===pageId && !p.retired);
    if (!page || !page.youtube || page.youtube!==b.handle) refuse("This account changed. Refresh first.");
    const old=page.studioRoute;
    if (b.action==="enable" || b.action==="resume") {
      const pending = currentObservation(page, now);
      if (b.action === "enable" && !old && B.accessOf(page,"youtube").state === "waiting") {
        if (!pending || pending.at !== b.observedAt || pending.channelId !== b.channelId ||
            pending.account !== sources[0].id || pending.tiktok !== sources[0].handle)
          refuse("Check this channel in Studio on the Mac, then refresh Accounts and enter its exact ID.");
        if (releases.some(r => !r.doneAt) || openPost)
          refuse("Review the existing bookings before connecting this channel.");
        page.access = { ...page.access, youtube:{ state:"ok", handle:page.youtube, by:macAccessBy,
          device:"Chrome on Mac mini", role:pending.role, at:pending.at, channelId:pending.channelId } };
        delete page.studioObservation;
      } else if (b.observedAt != null) {
        refuse("The channel access changed. Refresh Accounts first.");
      }
      const yt=B.accessOf(page,"youtube");
      if (!page.tiktok || !postsOn(page,"youtube") || (B.warmingOf(page).includes("tiktok") && !sources[0].confirmedPosting) ||
          yt.channelId && yt.channelId!==b.channelId || pages.some(p=>p.id!==pageId && !p.retired &&
          (p.studioRoute?.channelId===b.channelId || B.accessOf(p,"youtube").channelId===b.channelId)))
        refuse("Check the channel ID, access and account pairing.");
      if (b.action==="enable") {
        if (old) refuse("This channel already has a Studio assignment.");
        page.studioRoute={channelId:b.channelId,handle:page.youtube,account:sources[0].id,
          ...(B.warmingOf(page).includes("tiktok") ? {phoneSource:true} : {}),privacy:"public",since:new Date(now).toISOString(),bookings};
        if (!yt.channelId) page.access.youtube.channelId=b.channelId;
      } else {
        if (!old?.paused || old.channelId!==b.channelId || old.account!==sources[0].id || old.handle!==page.youtube) refuse("Check the paused assignment.");
        delete old.paused;
      }
    } else {
      if (!old || old.channelId!==b.channelId) refuse("The Studio assignment changed. Refresh first.");
      if (b.action==="pause") old.paused=true;
      else {
        if (!old.paused || releases.some(r=>r.mac && !r.doneAt)) refuse("Pause first and reconcile open Studio jobs.");
        if (page.access?.youtube?.by === macAccessBy && page.access.youtube.channelId === old.channelId) delete page.access.youtube;
        delete page.studioRoute;
      }
    }
    page.updatedAt=new Date(now).toISOString();
    result={ok:true,active:!!page.studioRoute && !page.studioRoute.paused,scheduled:Object.keys(page.studioRoute?.bookings || {}).length,needsChannel:needsChannel(pages)};
    return {replace:pages};
  });
  return result;
}

// A read-only comparison for the Mac. Never creates a release or claims work.
export async function studioReadiness(store, now, b, accounts) {
  const get = key => store.get(key,{type:"json",consistency:"strong"});
  const [pages, issues] = await Promise.all([get(B.PAGES_KEY),get(ISSUES_KEY)]);
  const page = listOf(pages).find(p=>p.id===b?.page && !p.retired);
  if (!page || !page.youtube || page.youtube!==b.handle) return {ready:false,reason:"page"};
  const sources = accounts.filter(a=>a.page===page.id && a.platform==="tiktok" && a.enabled && !a.paused && !a.trackOnly && a.posting?.on);
  if (!page.tiktok) return {ready:false,reason:"no TikTok account"};
  if (!postsOn(page,"tiktok") && !sources[0]?.confirmedPosting) return {ready:false,reason:"TikTok marked warming"};
  if (sources.length!==1) return {ready:false,reason:sources.length ? "multiple posting sources" : "no active posting source"};
  if (sources[0].id!==b.account) return {ready:false,reason:"different TikTok account"};

  const yt=B.accessOf(page,"youtube");
  if (!postsOn(page,"youtube")) return {ready:false,reason:"YouTube not active"};
  if (yt.channelId && yt.channelId!==b.channelId) return {ready:false,reason:"different Studio ID"};
  if (pausing(listOf(issues),page.id,"youtube").length) return {ready:false,reason:"issue"};
  const r=page.studioRoute;
  if (!r || !apiMember(await publisherState(store),page)) return {ready:false,reason:"unassigned"};
  if (r.paused || r.account!==b.account || r.handle!==b.handle || r.channelId!==b.channelId ||
      r.privacy!==b.privacy || previewOwner(page,now)!==b.privacy) return {ready:false,reason:"assignment"};
  return {ready:true,since:r.since,bookings:r.bookings,...(b.check ? {check:await studioCheck(store,now,b)} : {})};
}
