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
import { mutate, spDay, spStamp, dayWords, secretIn, StaffError } from "./staff.mjs";
import { cleanLine, filmWords, groupLabel, GROUPS } from "./edits.mjs";
import * as B from "./banks.mjs";
import * as P from "./posts.mjs";

const IE_TZ = "Europe/Dublin";
const ieFmt = new Intl.DateTimeFormat("en-GB", { timeZone: IE_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ieParts = (ms) => Object.fromEntries(ieFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
export const ieDay = (ms) => { const p = ieParts(ms); return p.year + "-" + p.month + "-" + p.day; };
export const ieStamp = (ms) => { const p = ieParts(ms); return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute; };
const ieOffset = (ms) => { const p = ieParts(ms); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000; };


export const UPLOAD_BOT = { youtube: "Laura", tiktok: "Kevin", instagram: "Steve" };
/* the platforms the bots upload to now; the others are built and refused (Luke: "for now only youtube bot will do its job") */
export const ON = ["youtube"];
export const CHECKS_PER_DAY = 4;
export const CHECK_TIMES = ["09:00", "13:00", "17:00", "21:00"];   /* Irish time, a guide for the bot, nothing enforces it */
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
async function readUploads(store, months) {
  const all = await Promise.all(months.map((m) => store.get(uploadsKey(m), { type: "json" }).catch(() => null)));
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

/* ---------- "not enough for tomorrow" (Post and Review show it above the group; the bot reads it too) ---------- */
/* per group: what tomorrow needs on each switched-on platform (the posts a day of every account group that posts it,
   minus what is already scheduled for tomorrow) against what is waiting (edits taken for those groups not yet up
   there, and the approved edits in the group's bank). An account group with several styles counts in each. */
export function shortages({ pages, recs, uploads, seen, presets, now }) {
  const tomorrow = addDays(ieDay(now), 1), today = ieDay(now);
  const ready = recs.filter((r) => r.state === "ready");
  const out = [];
  for (const g of GROUPS) {
    for (const pl of ON) {
      const ps = pages.filter((p) => postsOn(p, pl) && freqOf(p, pl) && B.handlesStyle(p, g.key));
      if (!ps.length) continue;
      let need = 0, waiting = 0;
      const names = [];
      for (const p of ps) {
        /* today's slots still open come first: an edit waiting now goes there before tomorrow */
        const openToday = Math.max(0, freqOf(p, pl) - countFor(uploads, p.id, pl, today));
        const openTomorrow = Math.max(0, freqOf(p, pl) - countFor(uploads, p.id, pl, tomorrow));
        need += openToday + openTomorrow;
        waiting += recs.filter((r) => waitsFor(r, p, seen, pl)).length;
        names.push(p.name + " " + freqOf(p, pl) + "/day");
      }
      const bank = ready.filter((r) => B.groupOf(r, presets) === g.key).length;
      const have = waiting + bank;
      if (have < need) {
        const short = need - have;
        out.push({ group: g.key, label: g.label, platform: pl, need, have, short, pages: names, bot: UPLOAD_BOT[pl],
          text: "Not enough " + g.label + " approved for " + L(pl) + " through tomorrow: " + need + " needed, " + have + " waiting. Approve " + short + " more. — " + UPLOAD_BOT[pl] });
      }
    }
  }
  return out;
}
export async function shortagesNow(store, now, recs = null, pagesGiven = null) {
  /* nothing to work out (and nothing more read) while no account group has Posts a day on a switched-on app */
  const pages0 = pagesGiven || (await B.readPages(store));
  if (!pages0.some((p) => ON.some((pl) => postsOn(p, pl) && freqOf(p, pl)))) return [];
  const [pages, presets, all, uploads] = await Promise.all([pages0, B.readPresets(store), recs ? recs : held(store), readUploads(store, monthsAround(now))]);
  const holding = all.filter((r) => HELD.includes(r.state) && r.taken);
  const seen = holding.length ? await B.readSeen(store, B.monthsBetween(Math.min(...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000)) : [];
  return shortages({ pages, recs: all, uploads, seen, presets, now });
}
/* the bot's check-ins today, for Post ("Laura checked 2 of 4 times today, last 13:05") */
export async function checksToday(store, now) {
  const doc = await store.get(CHECKS_KEY, { type: "json" }).catch(() => null);
  const today = ieDay(now), out = [];
  for (const pl of ON) {
    const l = (doc && Array.isArray(doc[pl]) ? doc[pl] : []).map(Number).filter((t) => Number.isFinite(t) && ieDay(t) === today);
    const last = l.length ? Math.max(...l) : 0;
    out.push({ platform: pl, bot: UPLOAD_BOT[pl], times: l.length, of: CHECKS_PER_DAY, last: last ? ieStamp(last).slice(11, 16) : "",
      text: UPLOAD_BOT[pl] + " checked " + l.length + " of " + CHECKS_PER_DAY + " times today" + (last ? ", last " + ieStamp(last).slice(11, 16) : "") });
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
export function farmFacts(posts, edit, pageId) {
  const mine = posts.filter((p) => p && p.edit === edit && (!p.page || p.page === pageId) && p.status !== "cancelled");
  if (!mine.length) return null;
  const apps = {};
  for (const pl of ["tiktok", "instagram"]) {
    const p = mine.filter((x) => (x.platform || String(x.account || "").split(":")[0]) === pl).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    if (!p) continue;
    const when = Number(p.ranAt || p.at || 0);
    apps[pl] = { account: "@" + String(p.account || "").split(":").slice(1).join(":"), state: FARM_DONE.includes(p.status) ? "posted" : FARM_OPEN.includes(p.status) ? "waiting" : p.status,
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
export function lightsFor(rec, page, seen, farmPosts, upRows, issues, now) {
  const row = B.rowOfRecord(rec), req = page ? B.required(row, page) : [];
  const tv = page ? B.trackView(row, page, seen, now, rec.state) : { platforms: {} };
  const mine = (issues || []).filter((i) => !i.fixedAt && i.edit === rec.name && (!page || i.page === page.id));
  /* an account ticked from another record has its item under that record: every farm post of this edit counts */
  const ff = farmFacts((farmPosts || []).map((p) => (p && p.edit === rec.name ? { ...p, page: page ? page.id : p.page } : p)), rec.name, page ? page.id : "");
  const lights = B.PLATFORMS.map((pl) => {
    const base = { platform: pl, label: L(pl), handle: (page && page[pl]) || "" };
    /* 8 Dec 2026 (Luke: "three accounts per niche ... laura oversees youtube"): every niche has a YouTube channel, so a
       niche without one is amber ("missing": it never blocks post_complete, since nothing can go there yet) */
    if (page && !page[pl] && pl === "youtube") return { ...base, state: "missing", text: "No YouTube channel yet: add it in Accounts" };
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
    else if (fp) out = { state: "waiting", text: fp.status === "needs_caption" ? "Claude is writing the caption" : fp.status === "in_progress" ? "The phone is posting it now" : fp.status === "being_fixed" ? "The phone is checking it went up" : "Scheduled", at: Number(fp.at) || 0, ahead: true };
    else if (up && up.page === (page && page.id) && up.result === "failed") out = { state: "problem", text: (up.bot || "Laura") + " couldn't upload it" + (up.note ? ": " + up.note : ""), at: Number(up.at) || 0 };
    else if (t.state === "missing") out = { state: "problem", text: "Nothing seen 48 hours after it was taken" };
    else if (t.state === "day") out = { state: "waiting", text: "The account posted that day, video not matched yet" };
    else out = { state: "waiting", text: pl === "youtube" ? "Waiting for Laura" : "Waiting" };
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
  const [seen, farmPosts, upRows, issues] = await Promise.all([B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000)), readFarmPosts(store), uploadRowsFor(store, now).catch(() => ({})), readIssues(store)]);
  for (const t of taken) {
    const rec = recs.find((r) => r.name === t.id);
    if (!rec) continue;
    const v = lightsFor(rec, pages.find((p) => p.id === rec.taken.page) || null, seen, farmPosts, upRows, issues, now);
    t.lights = v.lights; t.issues = v.issues; t.green = v.green;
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
  if (a.page != null && a.page !== "" && String(a.page) !== page.id && low(a.page) !== low(page.name)) refuse("That edit went out for " + page.name + ", not " + cleanLine(a.page, 40) + ". " + NOTHING_SAVED);
  const note = cleanLine(a.note, 300);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes or keys here. ${NOTHING_SAVED}`, "secret");
  const from = Math.min(now - B.CHECK_DAYS * 86400000, Number(rec.taken.at) || now);
  const [seen, farmPosts, upRows, issues] = await Promise.all([B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000)), readFarmPosts(store), uploadRowsFor(store, now).catch(() => ({})), readIssues(store)]);
  const v = lightsFor(rec, page, seen, farmPosts, upRows, issues, now);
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
  return { saved: true, edit, page: page.id, name: page.name, checked_by: a.bot, checked: dayWords(ieDay(now)) + " " + hm(now) + " Irish time",
    status: "Complete: checked by " + a.bot + ". It left Going out and shows in Posted; HQ now clears its video.", shown_on: "badscandal.com/hq, Content › Library › Posted" };
}
/* upload_queue's list of what is in Going out: each edit's lights, and whether it can be completed now */
async function goingOutFor(store, now, recs, pages, seen, farmPosts, upRows, issues) {
  return recs.filter((r) => HELD.includes(r.state) && r.taken && !P.isChecked(r)).sort((a, b) => Number(a.taken.at) - Number(b.taken.at)).slice(0, 40).map((r) => {
    const page = pages.find((p) => p.id === r.taken.page) || null;
    const v = lightsFor(r, page, seen, farmPosts, upRows, issues, now);
    const on = v.lights.filter((x) => x.state !== "none");
    return { edit: r.name, group: page ? page.id : "", name: page ? page.name : "", lights: Object.fromEntries(on.map((x) => [x.platform, x.state === "posted" ? "posted" : x.state + ": " + x.text])),
      ...(v.issues.length ? { open_issues: v.issues.map((i) => i.label + ": " + i.note) } : {}),
      next: v.green ? "All green: call post_complete with this edit." + (on.some((x) => x.state === "missing") ? " Its niche has no YouTube channel yet: report_issue type no_channel for that page (no edit) if you haven't on this check." : "") : on.some((x) => x.state === "problem") || v.issues.length ? "A problem: report_issue with this edit if it isn't reported yet. Don't complete it." : "Wait: not everything is up yet." };
  });
}

/* upload_queue: what to upload now */
export async function uploadQueue(store, now, { bot, platform, secret, titles = {} }) {
  const pl = uploadPlatform(bot, platform, NOTHING_READ);
  await noteCheck(store, pl, now).catch(() => {});
  const [pages, presets, recs, uploads, reserved, issues, checked, farmPosts] = await Promise.all([B.readPages(store), B.readPresets(store), held(store), readUploads(store, monthsAround(now)),
    readReserved(store), readIssues(store), readPageChecks(store), readFarmPosts(store)]);
  const expired = await expireTakes(store, now, recs, uploads);
  for (const n of expired) delete reserved[n];
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const seen = holding.length ? await B.readSeen(store, B.monthsBetween(Math.min(...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000)) : [];
  const today = ieDay(now), tomorrow = addDays(today, 1);
  const groups = [], skipped = [];
  const needs = [];
  for (const page of pages.filter((p) => !p.retired)) {
    const acc = B.accessOf(page, pl).state;
    if (acc !== "ok") needs.push({ page: page.id, name: page.name, styles: B.stylesOf(page).map(groupLabel), channel: page[pl] ? "@" + page[pl] : "", light: acc === "lost" ? "red" : "grey",
      what: acc === "lost" ? "You said you lost access: sign in again, then channel_access ok." : page[pl] ? "Sign in to @" + page[pl] + ", then channel_access ok." : "Not set up: once the channel exists and you are signed in, channel_access with its @handle.",
      ...(!page[pl] && pl === "youtube" ? { missing_channel: "This niche has no YouTube channel, so its videos can't go to YouTube. Don't skip it silently: report_issue with this page, type no_channel and a one-line note (no edit). Reporting it again on a later check only counts up." } : {}) });
  }
  for (const page of pages.filter((p) => !p.retired && p[pl])) {
    if (B.accessOf(page, pl).state !== "ok") continue;
    if (!postsOn(page, pl)) { skipped.push(page.name + ": " + L(pl) + " still warming up"); continue; }
    const freq = freqOf(page, pl);
    const waiting = recs.filter((r) => waitsFor(r, page, seen, pl)).sort((a, b) => Number(a.taken.at) - Number(b.taken.at)).slice(0, MAX_WAITING);
    const items = [];
    for (const r of waiting) {
      const res = reserved[r.name];
      const mine = BOT_NAMES.includes(r.taken.by);
      const ff = farmFacts(farmPosts, r.name, page.id);
      items.push({ ...(await editFacts(store, r, presets, titles)), ...(ff || {}), taken: dayWords(ieDay(Number(r.taken.at))) + " " + hm(Number(r.taken.at)), taken_by: r.taken.by,
        ...(res && res.page === page.id ? { slot: res.slot, slot_day: dayWords(res.day) } : {}),
        ...(mine ? { goes_back: "goes back in its bank at " + hm(Number(r.taken.at) + TAKE_HOURS * 3600000) + " unless you confirm it (upload_done)" } : {}),
        download: fileLink(secret, r.name, now), file_name: r.fileName || "" });
    }
    const doneToday = countFor(uploads, page.id, pl, today), doneTomorrow = countFor(uploads, page.id, pl, tomorrow);
    const open = { today: Math.max(0, freq - doneToday), tomorrow: Math.max(0, freq - doneTomorrow) };
    const styles = B.stylesOf(page);
    const ready = recs.filter((r) => r.state === "ready" && styles.includes(B.groupOf(r, presets))).sort((a, b) => (a.readyAt || 0) - (b.readyAt || 0));
    const nextUp = [];
    for (const r of ready.slice(0, 3)) { const f = await editFacts(store, r, presets, titles); nextUp.push({ edit: f.edit, style: f.style, song: f.song, sound: f.sound, on_screen_text: f.on_screen_text, approved_by: f.approved_by, approved: f.approved }); }
    const plan = (day) => { const d = dayPlan({ uploads, seen, reserved, page, pl, day, now }); return { slots: d.slots.map((x) => ({ time: x.time, state: x.state, ...(x.edit ? { edit: x.edit } : {}), ...(x.url ? { url: x.url } : {}) })), up: d.up, open: d.open, next_slot: d.next_slot }; };
    const acc = B.accessOf(page, pl);
    const stop = pausing(issues, page.id, pl).map(issueView);
    groups.push({ page: page.id, name: page.name, handle: "@" + page[pl], profile: B.profileOf(pl, page[pl]), styles: styles.map(groupLabel), posts_a_day: freq,
      channel: { handle: "@" + page[pl], ...(acc.channelId ? { channel_id: acc.channelId } : {}), ...(acc.role ? { your_role: acc.role } : {}), ...(acc.device ? { posts_from: acc.device } : {}), last_confirmed: acc.at ? ieStamp(acc.at) : "" },
      last_checked: checked[pl] && checked[pl][page.id] ? ieStamp(Number(checked[pl][page.id])) : "never",
      slots_ireland: { today: plan(today), tomorrow: plan(tomorrow) },
      uploaded: { today: doneToday, tomorrow: doneTomorrow }, open_slots: open, waiting_for_you: items, approved_in_bank: ready.length, next_in_bank: nextUp,
      ...(stop.length ? { paused: "Uploads to this account are paused: " + stop.map((i) => i.label + " (" + i.note + ")").join("; ") + ". Upload nothing here until Luke marks it fixed in Accounts" + (stop.some((i) => i.type === "lost_access" || i.type === "verify") ? " or you confirm access again with channel_access" : "") + "." } : {}),
      ...(openIssues(issues, page.id, pl).length ? { issues: openIssues(issues, page.id, pl).map((i) => ({ issue: i.id, type: i.type, note: i.note, since: ieStamp(Number(i.at)) })) } : {}),
      ...(freq ? {} : { note: "Posts a day is not set for " + L(pl) + " in Accounts: upload what is waiting, take nothing new." }) });
  }
  await notePageChecks(store, pl, groups.map((g) => g.page), now);
  const short = shortages({ pages, recs, uploads, seen, presets, now }).filter((s) => s.platform === pl);
  const goingOutNow = await goingOutFor(store, now, recs, pages, seen, farmPosts, await uploadRowsFor(store, now).catch(() => ({})), issues).catch(() => []);
  const answer = { today, now_ireland: ieStamp(now), platform: pl, check_times_ireland: CHECK_TIMES, groups, warming: skipped, not_enough: short.map((s) => s.text), needs_channel: needs,
    /* 8 Dec 2026 (Accounts v3): every edit in Going out with its lights; she closes the green ones with post_complete */
    going_out: goingOutNow,
    ...(expired.length ? { went_back: expired.length + " edit" + (expired.length === 1 ? "" : "s") + " taken more than " + TAKE_HOURS + " hours ago without upload_done went back in their bank: " + expired.join(", ") } : {}),
    how: (pl === "youtube" ? "You oversee YouTube for every niche: a niche is three accounts, its TikTok and Instagram posted by the iPhone farm and its YouTube channel posted by you. A niche in needs_channel with missing_channel has no YouTube channel at all: report it with report_issue (type no_channel, that page, no edit) on each check until it has one, never skip it silently. " : "") + "Check this " + CHECKS_PER_DAY + " times a day (about " + CHECK_TIMES.join(", ") + " Irish time). For each account group: first every edit in waiting_for_you (oldest first): open its download link in your browser (it saves the video), upload it in " + L(pl) + " Studio to that group's channel as a Short, write a caption from the video (song, film, on-screen text, in its language; never copy the on-screen text word for word as the only line; an edit the iPhone farm posted shows farm (TikTok and Instagram: state, time, caption, link) and caption_used: start from caption_used so the three apps tell the same story, with a YouTube title from its first line, under 100 characters, and #shorts in the description; youtube_after says wait while TikTok or Instagram still has it waiting, since YouTube always goes last), set it public at its slot (slot, else the next open time in slots_ireland; today, else tomorrow), then call upload_done with result uploaded, the Short's link and goes_live. Then, while open_slots today or tomorrow is above 0 and approved_in_bank is above 0, call upload_take for that group (it reserves the next open slot; next_in_bank shows what comes) and do the same; the download link comes with the take. A take you don't confirm within " + TAKE_HOURS + " hours goes back in its bank by itself; can't post it: upload_done result released. Couldn't upload: upload_done result failed with what happened. A problem with the account (lost access, a verify or code prompt, a captcha, rate limited, a warning): report_issue. A group with paused: upload nothing there. Never upload anything HQ did not give you, never delete or edit someone else's post, never sign in to anything but the group's own channel. needs_channel: account groups whose channel you haven't confirmed: their genres stay locked in Review until you call channel_access." };
  if (!groups.length && !skipped.length) answer.note = "No account group has a confirmed " + L(pl) + " channel yet: see needs_channel.";
  return answer;
}

/* upload_take: one more approved edit for an account group, from its banks (oldest first) */
export async function uploadTake(store, now, { bot, platform, page: given, slot: wantSlot, secret, titles = {} }) {
  const pl = uploadPlatform(bot, platform, "Nothing was taken.");
  const [pages, presets, recs, uploads, reserved, issues] = await Promise.all([B.readPages(store), B.readPresets(store), held(store), readUploads(store, monthsAround(now)), readReserved(store), readIssues(store)]);
  for (const n of await expireTakes(store, now, recs, uploads)) delete reserved[n];
  const g = String(given == null ? "" : given).trim(), h = low(g.replace(/^@+/, ""));
  const live = pages.filter((p) => !p.retired);
  const page = live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || live.find((p) => p[pl] && low(p[pl]) === h) || null;
  if (!page) refuse(`No account group called "${cleanLine(g, 40)}" on HQ. Call upload_queue for the groups and their ids. Nothing was taken.`, "not_found");
  if (B.accessOf(page, pl).state !== "ok") refuse(page.name + ": you haven't confirmed its " + L(pl) + " channel yet (channel_access). Nothing was taken.");
  if (!postsOn(page, pl)) refuse(page.name + (page[pl] ? " is still warming up on " + L(pl) : " has no " + L(pl) + " handle in Accounts") + ". Nothing was taken.");
  const stop = pausing(issues, page.id, pl);
  if (stop.length) refuse(page.name + "'s " + L(pl) + " uploads are paused: " + stop.map((i) => ISSUE_TYPES[i.type].label + " (" + i.note + ")").join("; ") + ". Nothing was taken.", "paused");
  const freq = freqOf(page, pl);
  if (!freq) refuse("Posts a day is not set for " + page.name + " on " + L(pl) + " in Accounts, so HQ doesn't know how many to give. Nothing was taken.", "no_frequency");
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const seen = holding.length ? await B.readSeen(store, B.monthsBetween(Math.min(...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000)) : [];
  const today = ieDay(now);
  const open = [0, 1].reduce((n, k) => n + Math.max(0, freq - countFor(uploads, page.id, pl, addDays(today, k))), 0);
  const waiting = recs.filter((r) => waitsFor(r, page, seen, pl)).length;
  if (waiting >= open) refuse(`${page.name} already has ${waiting} edit${waiting === 1 ? "" : "s"} waiting for ${L(pl)}, enough for its open slots today and tomorrow. Upload those first (upload_queue lists them). Nothing was taken.`, "enough");
  /* 8 Dec 2026: the slot it is for (asked, else the next open one: today after now, else tomorrow) */
  const opens = [today, addDays(today, 1)].flatMap((day) => dayPlan({ uploads, seen, reserved, page, pl, day, now }).slots.filter((x) => x.state === "open").map((x) => ({ day, time: x.time, at: slotAt(day, x.time) })));
  let pick = null;
  if (wantSlot != null && wantSlot !== "") {
    const w = String(wantSlot).trim();
    const m = /^(?:(today|tomorrow|\d{4}-\d{2}-\d{2})\s+)?(\d{2}:\d{2})$/i.exec(w);
    if (!m || !HM_RE.test(m[2])) refuse("slot: a time from slots_ireland, HH:MM (\"tomorrow 17:00\" for tomorrow's). Nothing was taken.");
    const day = !m[1] || low(m[1]) === "today" ? today : low(m[1]) === "tomorrow" ? addDays(today, 1) : m[1];
    pick = opens.find((o) => o.day === day && o.time === m[2]) || null;
    if (!pick) refuse(`${m[2]} ${day === today ? "today" : dayWords(day)} isn't an open slot for ${page.name} (it is taken, reserved or not one of its times). Open: ${opens.map((o) => (o.day === today ? "" : "tomorrow ") + o.time).join(", ") || "none"}. Nothing was taken.`, "slot");
  } else pick = opens.find((o) => o.at > now) || opens[0] || null;
  const styles = B.stylesOf(page);
  const ready = recs.filter((r) => r.state === "ready" && styles.includes(B.groupOf(r, presets))).sort((a, b) => (a.readyAt || 0) - (b.readyAt || 0));
  if (!ready.length) refuse(`Nothing approved in ${styles.map(groupLabel).join(" or ")} is waiting in Ready to post. Luke and Lilian approve more in Review; HQ tells them. Nothing was taken.`, "empty");
  let lastErr = null;
  for (const r of ready.slice(0, 5)) {
    try {
      await P.take(store, { name: r.name, page: page.id, by: bot }, now, titles);
      if (pick) await mutate(store, RESERVED_KEY, {}, (doc) => {
        const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
        d[r.name] = { page: page.id, platform: pl, day: pick.day, slot: pick.time, by: bot, at: now };
        return { replace: d };
      }).catch(() => {});
      const rec = await store.get("post/" + r.name + ".json", { type: "json" });
      return { taken: true, page: page.id, name: page.name, platform: pl, ...(await editFacts(store, rec, presets, titles)), download: fileLink(secret, r.name, now), file_name: rec.fileName || "",
        ...(pick ? { slot: pick.time, slot_day: pick.day === today ? "today" : "tomorrow", goes_live: new Date(slotAt(pick.day, pick.time)).toISOString() } : {}),
        goes_back: "If you haven't confirmed it with upload_done by " + hm(now + TAKE_HOURS * 3600000) + " Irish time, it goes back in its bank. Can't post it: upload_done result released.",
        next: "Open download in your browser, upload it to @" + page[pl] + " in " + L(pl) + " Studio as a Short with your caption" + (pick ? ", scheduled for " + (pick.day === today ? "today" : "tomorrow") + " " + pick.time + " Irish time" : "") + ", then upload_done." };
    } catch (e) { lastErr = e; if (!(e && (e.code === "taken" || e.code === "gone"))) break; }
  }
  refuse("Couldn't take an edit just now (" + (lastErr && lastErr.message ? cleanLine(lastErr.message, 120) : "try again") + "). Nothing was taken.", "retry");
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
  if (a.page != null && a.page !== "" && String(a.page) !== page.id && low(a.page) !== low(page.name)) refuse("That edit was taken for " + page.name + ", not " + cleanLine(a.page, 40) + ". " + NOTHING_SAVED);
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
    return { saved: true, edit, page: page.id, name: page.name, platform: pl, result, status: "Handed back: it is in its bank again (" + note + ") and its slot is open. Take another with upload_take." };
  }
  if (result === "failed") {
    if (!note) refuse("result failed needs note: what happened, in plain words. " + NOTHING_SAVED);
    await addRow(store, row);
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
  return { saved: true, edit, page: page.id, name: page.name, platform: pl, result, url, video_id: videoId, state: scheduled ? "scheduled" : "live", link_check: LINK_WORDS[linkCheck], ...(goesLive ? { goes_live: goesLive } : {}),
    ...(linkCheck === "not_found" ? { warning: "HQ couldn't open that link as a public post. Check it is the right link and the post is up; if not, upload_done again with the right one." } : {}),
    ...(originalSound ? { warning_sound: "It shows original sound, not the song: HQ opened a sound dropped issue on this account." } : {}),
    status: "Uploaded to " + L(pl) + (goesLive ? ", public " + dayWords(ieDay(Date.parse(goesLive))) + " " + ieStamp(Date.parse(goesLive)).slice(11, 16) : "") + ". " +
      (still.length ? "HQ keeps the file until it is also posted on " + still.map(L).join(" and ") + " (people do those for now)." : "Posted everywhere it needs: HQ moves its files to 3 Used."),
    shown_on: "badscandal.com/hq, Social Farm › Post" };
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
  return GROUPS.filter((g) => !live.some((p) => B.handlesStyle(p, g.key))).map((g) => ({ group: g.key, label: g.label,
    text: g.label + " is locked: " + UPLOAD_BOT.youtube + " hasn't confirmed she can get into a YouTube channel for it yet. Once she adds it in HQ (Accounts shows a green light), you can review these." }));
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
  let out = null;
  await mutate(store, B.PAGES_KEY, [], (doc) => {
    const list = listOf(doc);
    const live = list.filter((p) => !p.retired);
    const page = live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || null;
    if (!page) refuse(`No account group called "${cleanLine(g, 40)}" on HQ. upload_queue lists them under needs_channel. ${NOTHING_SAVED}`, "not_found");
    const handle = channel || page[pl] || "";
    if (!handle) refuse(`${page.name} has no ${L(pl)} channel on HQ yet: give channel (its @handle). ${NOTHING_SAVED}`);
    if (page[pl] && channel && low(page[pl]) !== low(channel) && B.accessOf(page, pl).state === "ok") refuse(`${page.name} already has @${page[pl]} on ${L(pl)}, confirmed. Ask Luke to change it in Accounts first. ${NOTHING_SAVED}`);
    const next = { ...page, [pl]: handle };
    try { B.handleClash(list, next); } catch (e) { refuse(String(e.message) + " " + NOTHING_SAVED); }
    const was = page.access && typeof page.access === "object" && page.access[pl] && typeof page.access[pl] === "object" && low(page.access[pl].handle) === low(handle) ? page.access[pl] : {};
    const keep = (k, v) => (v ? { [k]: v } : was[k] ? { [k]: was[k] } : {});
    next.access = { ...(page.access && typeof page.access === "object" ? page.access : {}), [pl]: { state: access, by: a.bot, at: now, note, handle, ...keep("channelId", channelId), ...keep("role", role), ...keep("device", device) } };
    next.updatedAt = new Date(now).toISOString();
    list[list.indexOf(page)] = next;
    out = next;
    return { replace: list };
  });
  if (access === "ok") await autoFix(store, now, out.id, pl, (i) => i.type === "lost_access" || i.type === "verify" || i.type === "no_channel", a.bot, a.bot + " confirmed access again");
  const acc = B.accessOf(out, pl);
  return { saved: true, page: out.id, name: out.name, platform: pl, channel: "@" + out[pl], access, ...(acc.channelId ? { channel_id: acc.channelId } : {}), ...(acc.role ? { role: acc.role } : {}), ...(acc.device ? { device: acc.device } : {}),
    status: access === "ok" ? `${out.name}: @${out[pl]} confirmed. Its light in Accounts is green and its genres can be reviewed now.` : `${out.name}: @${out[pl]} marked lost. Its light is red, uploads to it stop, and Luke sees it.`,
    shown_on: "badscandal.com/hq, Social Farm › Accounts" };
}
export const NEEDS_CHANNEL_CODE = "needs-youtube";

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
export const SLOT_FROM = 9;
export const SLOT_TO = 22;
export const RESERVED_KEY = "banks/reserved.json";
export const ISSUES_KEY = "banks/issues.json";
export const PAGECHECKS_KEY = "banks/pagechecks.json";
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const hm = (ms) => ieStamp(ms).slice(11, 16);
/* 8 Dec 2026 (Luke: "change lauras slot to irish times since the phones are in ireland"): Laura's slots, check times,
   days and every time she is shown are Europe/Dublin (summer time included). The team's shared seen records keep
   their own day. */
export const slotAt = (day, t) => {
  const guess = Date.parse(day + "T" + t + ":00Z");
  let at = guess - ieOffset(guess);
  at = guess - ieOffset(at);   // across a clock change the second pass settles it
  return at;
};
export function slotTimes(freq) {
  const out = [];
  for (let i = 0; i < freq; i++) {
    const m = Math.round((SLOT_FROM * 60 + ((SLOT_TO - SLOT_FROM) * 60 * (i + 0.5)) / freq) / 15) * 15;
    out.push(String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"));
  }
  return out;
}
const upAt = (u) => (u.goesLive ? Date.parse(u.goesLive) : Number(u.at));
/* one account's day: its slots (open | reserved | scheduled | live), what was posted and what the checks saw */
export function dayPlan({ uploads, seen, reserved, page, pl, day, now }) {
  const freq = freqOf(page, pl);
  const slots = slotTimes(freq).map((t) => ({ time: t, at: slotAt(day, t), state: "open" }));
  for (const [edit, r] of Object.entries(reserved || {})) {
    if (!r || r.page !== page.id || r.platform !== pl || r.day !== day) continue;
    const s = slots.find((x) => x.time === r.slot && x.state === "open");
    if (s) Object.assign(s, { state: "reserved", edit, by: r.by || "" });
  }
  const ups = uploads.filter((u) => u.result === "uploaded" && u.page === page.id && u.platform === pl && countDay(u) === day).sort((a, b) => upAt(a) - upAt(b));
  const extra = [];
  for (const u of ups) {
    const t = upAt(u);
    const fill = { state: t > now ? "scheduled" : "live", edit: u.edit, url: u.url || "", ...(u.linkCheck ? { link: u.linkCheck } : {}), ...(u.originalSound ? { originalSound: true } : {}) };
    const own = slots.find((s) => s.state === "reserved" && s.edit === u.edit);
    const free = own ? [own] : slots.filter((s) => s.state === "open");
    const s = free.sort((a, b) => Math.abs(a.at - t) - Math.abs(b.at - t))[0];
    if (s) Object.assign(s, fill); else extra.push({ time: hm(t), at: t, ...fill });
  }
  const all = [...slots, ...extra].sort((a, b) => a.at - b.at);
  const n = (st) => all.filter((s) => s.state === st).length;
  const next = slots.find((s) => s.state === "open" && s.at > now) || null;
  const seenLive = seen.filter((r) => r.page === page.id && r.platform === pl && r.day === day && !r.upload && (r.match === "exact" || r.match === "day")).length;
  return { day, posts_a_day: freq, slots: all.map(({ at, ...s }) => s), up: n("scheduled") + n("live"), scheduled: n("scheduled"), live: n("live"),
    reserved: n("reserved"), open: n("open"), next_slot: next ? next.time : "", posted: ups.length, seen_live: seenLive };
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
const findPage = (pages, g, pl) => {
  const live = pages.filter((p) => !p.retired), h = low(String(g).replace(/^@+/, ""));
  return live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || (pl ? live.find((p) => p[pl] && low(p[pl]) === h) : null) || null;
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
  const page = findPage(await B.readPages(store), g, pl);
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
export function accountStatus({ page, pl, uploads, seen, reserved, recs, presets, issues, now }) {
  const today = ieDay(now), tomorrow = addDays(today, 1);
  const freq = freqOf(page, pl);
  const iss = openIssues(issues, page.id, pl).map(issueView);
  const t = dayPlan({ uploads, seen, reserved, page, pl, day: today, now });
  const base = { platform: pl, label: L(pl), bot: UPLOAD_BOT[pl], on: ON.includes(pl), posts_a_day: freq, issues: iss, paused: iss.some((i) => i.tone === "bad"),
    posted: t.posted, seen_live: t.seen_live, unseen: pl !== "youtube" && t.posted > t.seen_live };
  const issueTone = iss.reduce((a, i) => worse(a, i.tone), "ok");
  if (!ON.includes(pl)) return { ...base, tone: issueTone === "ok" ? "neu" : issueTone, text: "Posted by hand for now: " + t.seen_live + (freq ? " of " + freq : "") + " seen live today" };
  /* 8 Dec 2026 (the bots' round 3, Laura: approved YouTube edits sat for a day with posts a day at 0): amber, and says
     what to do, so "all fine" never shows over an account the bot can't upload to */
  if (!freq) return { ...base, tone: worse("warn", issueTone), notSet: true, text: "Posts a day not set: " + UPLOAD_BOT[pl] + " uploads nothing here until it is set (Edit)" };
  const m = dayPlan({ uploads, seen, reserved, page, pl, day: tomorrow, now });
  const waiting = recs.filter((r) => waitsFor(r, page, seen, pl)).length;
  const styles = B.stylesOf(page);
  const bank = recs.filter((r) => r.state === "ready" && styles.includes(B.groupOf(r, presets))).length;
  const approved = waiting + bank, need = t.open + m.open, short = Math.max(0, need - approved);
  const evening = Number(hm(now).slice(0, 2)) >= 18;
  const shortTone = approved < t.open ? "bad" : short && evening ? "warn" : short ? "neu" : "ok";
  let tone = t.up >= freq ? "ok" : approved ? "warn" : "bad";
  tone = worse(tone, issueTone);
  const text = "Today " + t.up + "/" + freq + " up" + (t.up ? " (" + t.scheduled + " scheduled, " + t.live + " live)" : "") + (t.next_slot ? ", next slot " + t.next_slot : "") + ". Tomorrow " + m.up + "/" + freq + ".";
  return { ...base, tone, text, today: t, tomorrow: m, approved, need, short, shortTone,
    shortText: "Approved: " + approved + ", needed through tomorrow: " + need + (short ? ", short by " + short : "") };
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
  const [presets, recs, uploads, reserved, issues, checked] = await Promise.all([B.readPresets(store), held(store), readUploads(store, monthsAround(now)), readReserved(store), readIssues(store), readPageChecks(store)]);
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const from = Math.min(now - 3 * 86400000, ...holding.map((r) => Number(r.taken.at)));
  const seen = await B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000));
  const out = {}, chk = {};
  for (const p of pages) {
    out[p.id] = {};
    for (const pl of B.PLATFORMS) if (p[pl]) out[p.id][pl] = accountStatus({ page: p, pl, uploads, seen, reserved, recs, presets, issues, now });
    for (const pl of B.PLATFORMS) if (checked[pl] && checked[pl][p.id]) (chk[p.id] = chk[p.id] || {})[pl] = Number(checked[pl][p.id]);
  }
  return { pages: out, checked: chk, issues: openIssues(issues).map(issueView), slots: { from: SLOT_FROM, to: SLOT_TO } };
}
/* Social Farm's Home lines (Luke and Lilian, never the bots): accounts short of approved edits, and red issues */
export async function farmLines(store, now) {
  const pages = await B.readPages(store);
  const a = await accountsNow(store, now, pages);
  const out = [];
  for (const p of pages.filter((x) => !x.retired)) for (const pl of ON) {
    const s = a.pages[p.id] && a.pages[p.id][pl];
    if (s && s.short && (s.shortTone === "bad" || s.shortTone === "warn")) out.push({ id: "short:" + p.id + ":" + pl, tone: s.shortTone,
      text: "Approve more " + B.stylesOf(p).map(groupLabel).join(" / ") + " in Review: " + p.name + " on " + L(pl) + " has " + s.approved + " approved, " + s.need + " needed through tomorrow (short by " + s.short + ")." });
  }
  /* 8 Dec 2026 (round 3): an account the bot can't upload to because its posts a day isn't set */
  for (const p of pages.filter((x) => !x.retired)) for (const pl of ON) {
    const s = a.pages[p.id] && a.pages[p.id][pl];
    if (s && s.notSet) out.push({ id: "notset:" + p.id + ":" + pl, tone: "warn", text: "Set posts a day for " + p.name + " on " + L(pl) + " (Accounts › Edit): " + UPLOAD_BOT[pl] + " uploads nothing there until it is set." });
  }
  for (const i of a.issues) out.push({ id: "issue:" + i.id, tone: i.tone, text: (i.pageName || "An account") + " on " + L(i.platform) + ": " + i.label + " (" + i.by + "): " + i.note });
  return out;
}
