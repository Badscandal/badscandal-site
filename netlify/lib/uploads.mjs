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

export const UPLOAD_BOT = { youtube: "Laura", tiktok: "Kevin", instagram: "Steve" };
/* the platforms the bots upload to now; the others are built and refused (Luke: "for now only youtube bot will do its job") */
export const ON = ["youtube"];
export const CHECKS_PER_DAY = 4;
export const CHECK_TIMES = ["09:00", "13:00", "17:00", "21:00"];   /* São Paulo, a guide for the bot, nothing enforces it */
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
/* the day an upload counts for: the day it goes public (scheduled), else the day it was uploaded (São Paulo) */
const countDay = (u) => (u.goesLive ? spDay(Date.parse(u.goesLive)) : spDay(Number(u.at)));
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
  const tomorrow = addDays(spDay(now), 1), today = spDay(now);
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
  const today = spDay(now), out = [];
  for (const pl of ON) {
    const l = (doc && Array.isArray(doc[pl]) ? doc[pl] : []).map(Number).filter((t) => Number.isFinite(t) && spDay(t) === today);
    const last = l.length ? Math.max(...l) : 0;
    out.push({ platform: pl, bot: UPLOAD_BOT[pl], times: l.length, of: CHECKS_PER_DAY, last: last ? spStamp(last).slice(11, 16) : "",
      text: UPLOAD_BOT[pl] + " checked " + l.length + " of " + CHECKS_PER_DAY + " times today" + (last ? ", last " + spStamp(last).slice(11, 16) : "") });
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
  };
}

/* upload_queue: what to upload now */
export async function uploadQueue(store, now, { bot, platform, secret, titles = {} }) {
  const pl = uploadPlatform(bot, platform, NOTHING_READ);
  await noteCheck(store, pl, now).catch(() => {});
  const [pages, presets, recs, uploads] = await Promise.all([B.readPages(store), B.readPresets(store), held(store), readUploads(store, monthsAround(now))]);
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const seen = holding.length ? await B.readSeen(store, B.monthsBetween(Math.min(...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000)) : [];
  const today = spDay(now), tomorrow = addDays(today, 1);
  const groups = [], skipped = [];
  const needs = [];
  for (const page of pages.filter((p) => !p.retired)) {
    const acc = B.accessOf(page, pl).state;
    if (acc !== "ok") needs.push({ page: page.id, name: page.name, styles: B.stylesOf(page).map(groupLabel), channel: page[pl] ? "@" + page[pl] : "", light: acc === "lost" ? "red" : "grey",
      what: acc === "lost" ? "You said you lost access: sign in again, then channel_access ok." : page[pl] ? "Sign in to @" + page[pl] + ", then channel_access ok." : "Not set up: once the channel exists and you are signed in, channel_access with its @handle." });
  }
  for (const page of pages.filter((p) => !p.retired && p[pl])) {
    if (B.accessOf(page, pl).state !== "ok") continue;
    if (!postsOn(page, pl)) { skipped.push(page.name + ": " + L(pl) + " still warming up"); continue; }
    const freq = freqOf(page, pl);
    const waiting = recs.filter((r) => waitsFor(r, page, seen, pl)).sort((a, b) => Number(a.taken.at) - Number(b.taken.at)).slice(0, MAX_WAITING);
    const items = [];
    for (const r of waiting) items.push({ ...(await editFacts(store, r, presets, titles)), taken: dayWords(spDay(Number(r.taken.at))) + " " + spStamp(Number(r.taken.at)).slice(11, 16), taken_by: r.taken.by,
      download: fileLink(secret, r.name, now), file_name: r.fileName || "" });
    const doneToday = countFor(uploads, page.id, pl, today), doneTomorrow = countFor(uploads, page.id, pl, tomorrow);
    const open = { today: Math.max(0, freq - doneToday), tomorrow: Math.max(0, freq - doneTomorrow) };
    const styles = B.stylesOf(page);
    const bank = recs.filter((r) => r.state === "ready" && styles.includes(B.groupOf(r, presets))).length;
    groups.push({ page: page.id, name: page.name, handle: "@" + page[pl], profile: B.profileOf(pl, page[pl]), styles: styles.map(groupLabel), posts_a_day: freq,
      uploaded: { today: doneToday, tomorrow: doneTomorrow }, open_slots: open, waiting_for_you: items, approved_in_bank: bank,
      ...(freq ? {} : { note: "Posts a day is not set for " + L(pl) + " in Accounts: upload what is waiting, take nothing new." }) });
  }
  const short = shortages({ pages, recs, uploads, seen, presets, now }).filter((s) => s.platform === pl);
  const answer = { today, platform: pl, check_times_sao_paulo: CHECK_TIMES, groups, warming: skipped, not_enough: short.map((s) => s.text), needs_channel: needs,
    how: "Check this " + CHECKS_PER_DAY + " times a day (about " + CHECK_TIMES.join(", ") + " São Paulo). For each account group: first every edit in waiting_for_you (oldest first): open its download link in your browser (it saves the video), upload it in " + L(pl) + " Studio to that group's channel as a Short, write a caption from the video (song, film, on-screen text, in its language; never copy the on-screen text word for word as the only line), set it public at the next open slot (today, else tomorrow; spread across the day), then call upload_done with result uploaded, the Short's link and goes_live. Then, while open_slots today or tomorrow is above 0 and approved_in_bank is above 0, call upload_take for that group and do the same. Couldn't upload: upload_done result failed with what happened. Never upload anything HQ did not give you, never delete or edit someone else's post, never sign in to anything but the group's own channel. needs_channel: account groups whose channel you haven't confirmed: their genres stay locked in Review until you call channel_access." };
  if (!groups.length && !skipped.length) answer.note = "No account group has a confirmed " + L(pl) + " channel yet: see needs_channel.";
  return answer;
}

/* upload_take: one more approved edit for an account group, from its banks (oldest first) */
export async function uploadTake(store, now, { bot, platform, page: given, secret, titles = {} }) {
  const pl = uploadPlatform(bot, platform, "Nothing was taken.");
  const [pages, presets, recs, uploads] = await Promise.all([B.readPages(store), B.readPresets(store), held(store), readUploads(store, monthsAround(now))]);
  const g = String(given == null ? "" : given).trim(), h = low(g.replace(/^@+/, ""));
  const live = pages.filter((p) => !p.retired);
  const page = live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || live.find((p) => p[pl] && low(p[pl]) === h) || null;
  if (!page) refuse(`No account group called "${cleanLine(g, 40)}" on HQ. Call upload_queue for the groups and their ids. Nothing was taken.`, "not_found");
  if (B.accessOf(page, pl).state !== "ok") refuse(page.name + ": you haven't confirmed its " + L(pl) + " channel yet (channel_access). Nothing was taken.");
  if (!postsOn(page, pl)) refuse(page.name + (page[pl] ? " is still warming up on " + L(pl) : " has no " + L(pl) + " handle in Accounts") + ". Nothing was taken.");
  const freq = freqOf(page, pl);
  if (!freq) refuse("Posts a day is not set for " + page.name + " on " + L(pl) + " in Accounts, so HQ doesn't know how many to give. Nothing was taken.", "no_frequency");
  const holding = recs.filter((r) => HELD.includes(r.state) && r.taken);
  const seen = holding.length ? await B.readSeen(store, B.monthsBetween(Math.min(...holding.map((r) => Number(r.taken.at))) - 86400000, now + 86400000)) : [];
  const today = spDay(now);
  const open = [0, 1].reduce((n, k) => n + Math.max(0, freq - countFor(uploads, page.id, pl, addDays(today, k))), 0);
  const waiting = recs.filter((r) => waitsFor(r, page, seen, pl)).length;
  if (waiting >= open) refuse(`${page.name} already has ${waiting} edit${waiting === 1 ? "" : "s"} waiting for ${L(pl)}, enough for its open slots today and tomorrow. Upload those first (upload_queue lists them). Nothing was taken.`, "enough");
  const styles = B.stylesOf(page);
  const ready = recs.filter((r) => r.state === "ready" && styles.includes(B.groupOf(r, presets))).sort((a, b) => (a.readyAt || 0) - (b.readyAt || 0));
  if (!ready.length) refuse(`Nothing approved in ${styles.map(groupLabel).join(" or ")} is waiting in Ready to post. Luke and Lilian approve more in Review; HQ tells them. Nothing was taken.`, "empty");
  let lastErr = null;
  for (const r of ready.slice(0, 5)) {
    try {
      await P.take(store, { name: r.name, page: page.id, by: bot }, now, titles);
      const rec = await store.get("post/" + r.name + ".json", { type: "json" });
      return { taken: true, page: page.id, name: page.name, platform: pl, ...(await editFacts(store, rec, presets, titles)), download: fileLink(secret, r.name, now), file_name: rec.fileName || "",
        next: "Open download in your browser, upload it to @" + page[pl] + " in " + L(pl) + " Studio as a Short with your caption, then upload_done." };
    } catch (e) { lastErr = e; if (!(e && (e.code === "taken" || e.code === "gone"))) break; }
  }
  refuse("Couldn't take an edit just now (" + (lastErr && lastErr.message ? cleanLine(lastErr.message, 120) : "try again") + "). Nothing was taken.", "retry");
}

/* upload_done: what the bot did with one edit */
export async function uploadDone(store, now, a) {
  const pl = uploadPlatform(a.bot, a.platform, NOTHING_SAVED);
  const result = low(a.result || "uploaded");
  if (!["uploaded", "failed"].includes(result)) refuse("result: uploaded or failed. " + NOTHING_SAVED);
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
    if (!Number.isFinite(t) || t < now - 86400000 || t > now + 14 * 86400000) refuse("goes_live: when it goes public, an ISO date and time with its offset (2026-12-08T13:00:00-03:00), within the next 14 days. Leave it out if it is public now. " + NOTHING_SAVED);
    goesLive = new Date(t).toISOString();
  }
  row.url = url; row.goesLive = goesLive;
  await B.writeSeen(store, { page: page.id, platform: pl, match: "exact", edit, url, day: spDay(now), bot: a.bot, at: now, note: caption ? "Caption: " + caption : note, upload: true, ...(goesLive ? { goesLive } : {}) });
  await addRow(store, row);
  const still = B.required(B.rowOfRecord(rec), page).filter((x) => x !== pl);
  return { saved: true, edit, page: page.id, name: page.name, platform: pl, result, url, ...(goesLive ? { goes_live: goesLive } : {}),
    status: "Uploaded to " + L(pl) + (goesLive ? ", public " + dayWords(spDay(Date.parse(goesLive))) + " " + spStamp(Date.parse(goesLive)).slice(11, 16) : "") + ". " +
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
    next.access = { ...(page.access && typeof page.access === "object" ? page.access : {}), [pl]: { state: access, by: a.bot, at: now, note, handle } };
    next.updatedAt = new Date(now).toISOString();
    list[list.indexOf(page)] = next;
    out = next;
    return { replace: list };
  });
  return { saved: true, page: out.id, name: out.name, platform: pl, channel: "@" + out[pl], access,
    status: access === "ok" ? `${out.name}: @${out[pl]} confirmed. Its light in Accounts is green and its genres can be reviewed now.` : `${out.name}: @${out[pl]} marked lost. Its light is red, uploads to it stop, and Luke sees it.`,
    shown_on: "badscandal.com/hq, Social Farm › Accounts" };
}
export const NEEDS_CHANNEL_CODE = "needs-youtube";
