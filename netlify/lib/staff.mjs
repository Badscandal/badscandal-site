/* The staff desk (11 Nov 2026): what the bot team, Claude and Luke share ON THE SITE.

   Until now the bots only wrote rows into Google Sheets and /hq only read them. This adds a small
   desk kept in the Netlify Blob store "staff" (the site can't write the sheets, and shouldn't):

     updates   the bots' running log (same shape as the sheet's Updates tab; the two are merged)
     messages  one board for Luke, Claude and every bot (needs: none | reply | action | decision)
     roster    who each bot is, why it is needed, what it does every day
               (24 Nov 2026, Luke: money is no longer on HQ. The old income records stay in the store,
               unread: nothing here reads, shows or deletes them)
     cards     what each bot says it is working on; seen/<bot>.json = its last call
     releases  the release pipeline (11 Nov 2026): one pack per song with everything every bot needs
               (the WAV, the artwork, the lyrics, the RouteNote details, whose release it is) and its
               steps, dated back from the release day
     sightings what Spotify for Artists shows as upcoming (Atlas, daily) and Luke's answers about the
               songs there that never went through the pipeline (sightings.json)
     read      read/<name>.json: when each bot (or Claude) last took its messages (my_day,
               read_messages, Alfred's luke_briefing), so "Read by Nova 17:10" means read, not active

   Reached by the bots through the connector at /mcp (netlify/lib/mcp.mjs + staff-tools.mjs), by
   /hq through /api/staff/* (netlify/functions/staff.mjs). Everything here takes the store and the
   clock as arguments, so it is unit tested without Netlify (tests/staff.test.mjs).

   Rules kept here:
   - Writes to a shared document go through mutate(): read with its etag, write only if nobody
     else wrote in between, retry. Two bots posting in the same second both land.
   - Nothing that looks like a password, a key, a card or a bank account number is stored.
   - Amounts always carry a currency and are never converted. A missing number is null, never 0.
   - Real payers, amounts and the roster's private notes live ONLY in the store: this file (the repo
     is public) carries no real data. */

import { SONGS, RESERVED as SONG_RESERVED, SLUG_RE, TRACK_RE, homeCardSong, homeCardNow as homeCardPublished } from "./songs.mjs";
import { boostReport } from "./postrank.mjs";
import {KEY as DELIVERY_KEY,deliveryStep} from "./distribution-status.mjs";
import { isOffHq, offHqNames, moneyText, dropMoneyText, LUKES_CALL, capCallLine, applyCapOverride } from "./offhq.mjs";
export { isOffHq, offHqNames, moneyText, dropMoneyText, LUKES_CALL, capCallLine, applyCapOverride };
export const homeCardNow = homeCardPublished;
export const TZ = "America/Sao_Paulo";
export const UPDATE_STATUS = ["done", "working", "blocked", "error", "info"];
export const NEEDS = ["none", "reply", "action", "decision"];
/* 24 Nov 2026, Luke: "lets fully remove the money section". The income categories, statuses and sources
   went with it (git history keeps them for the badscandal books site). */
export const PEOPLE = ["Luke", "Claude", "HQ"]; /* not bots; HQ = the site's own check (three times a day since 11 Nov 2026) */
/* nobody needs more than this in a day; past it something is looping, and the answer is "stop" */
export const LIMITS = { updatesPerBotPerDay: 60, messagesPerSenderPerDay: 40, messagesPerMonth: 1500, releases: 60, releaseLog: 30 };

/* The team as the repo may show it: names and one public line each. The full roster (why each bot
   is needed, its tools, its times) is seeded into the store and replaces this. */
export const DEFAULT_ROSTER = [
  { name: "Nova", role: "Chief of staff", duty: "Runs the team's day and the task board", time: "07:00",
    why: "Without Nova nobody resets the day's duties, chases what is missing or writes the evening wrap-up. She is the one who passes instructions to every other bot.",
    schedule: [{ time: "07:00", what: "Reset today's duties on the task board, each with its time (before Ledger's 07:30 run)" }, { time: "08:00", what: "Read new briefs and the messages on the desk" }, { time: "09:00", what: "Standup: logged, or the blocker" },
      { time: "09:45", what: "Check the month's ad spend against the cap" }, { time: "12:00", what: "Chase anything missing" }, { time: "21:00", what: "Wrap-up: mark what slipped, write the daily report" }, { time: "Sunday", what: "Weekly numbers and the weekly report" }],
    writes: "The task board and the release timeline; the daily report" },
  { name: "Alfred", role: "Luke's assistant", duty: "One message to Luke a day, plus urgent alerts", time: "10:00",
    why: "The only voice that reaches Luke, once a day, so no other bot has to interrupt him. Carries the site's check and anything that needs Luke's yes.",
    schedule: [{ time: "10:00", what: "The daily message: ad spend against the USD 1,000 cap and yesterday per platform, what needs Luke today, who didn't log yesterday, the next release" }, { time: "any time", what: "Alert at USD 750, at USD 900 and above USD 1,000 of ad spend" }],
    writes: "Nothing: Alfred reports, he doesn't log" },
  /* 24 Nov 2026, Luke: "lets fully remove the money section ... Move the money site to the badscandal books
     site". Ledger and Sheet stay on the team; Luke gives them new work later. No duty time, so the site's
     check never lists them as quiet. Later the same day (Luke): "they don't interact with hq anymore"; their money
     work is on badscandal books and they report to Alfred directly. */
  /* 25 Nov 2026: offHq = on the roster (my_day still answers) but not on Team, never quiet, late, chased or counted */
  { name: "Ledger", role: "Money, on badscandal books", duty: "Works on badscandal books, not on HQ. Reports to Alfred.", time: "", offHq: true,
    why: "Ledger keeps the money on badscandal books (badscandal-books.netlify.app). It does not use HQ and reports to Alfred directly.",
    schedule: [], writes: "Nothing on HQ: the payments are on badscandal books" },
  { name: "Sheet", role: "Money, on badscandal books", duty: "Works on badscandal books, not on HQ. Reports to Alfred.", time: "", offHq: true,
    why: "Sheet keeps the money on badscandal books (badscandal-books.netlify.app). It does not use HQ and reports to Alfred directly.",
    schedule: [], writes: "Nothing on HQ: the payments are on badscandal books" },
  { name: "Steve", role: "Instagram", duty: "Daily growth and best post", time: "09:10",
    why: "Instagram is where the audience grows first. Steve ties each day's growth to the post that caused it.",
    schedule: [{ time: "09:10", what: "Followers, change, views, best post and its link" }], writes: "The Growth tab" },
  /* 29 Nov 2026 (Home): fans are no longer on HQ, so Kevin's and Laura's cards no longer ask for fan signals */
  { name: "Kevin", role: "TikTok", duty: "Daily growth and best post", time: "09:10",
    why: "TikTok growth, tied each day to the post that caused it.",
    schedule: [{ time: "09:10", what: "Followers, change, views, best post and its link" }], writes: "The Growth tab" },
  { name: "Laura", role: "YouTube", duty: "Daily growth and best video", time: "09:10",
    why: "YouTube growth and the release videos.",
    schedule: [{ time: "09:10", what: "Subscribers, change, views, best video" }, { time: "7 days before a release", what: "Video scheduled" }], writes: "The Growth tab; the release timeline's video step" },
  { name: "Atlas", role: "Spotify and stores", duty: "Daily numbers for every released song", time: "09:15",
    why: "Streams per song, day by day, are the number the whole plan is steered by. Atlas also sends every Spotify playlist pitch.",
    schedule: [{ time: "09:15", what: "One row per released song for the newest full day, the Spotify followers row, and the artist's monthly listeners and Brazil listeners (log_growth fields monthly_listeners and brazil_listeners, not a note)" }, { time: "14 days before a release", what: "Send the Spotify pitch (never later than 7 days before), then record the day with pitch_log. After release, record each new editorial playlist." }], writes: "The Songs and Growth tabs; the release timeline's pitch step; editorial playlist adds" },
  { name: "Drop", role: "Distribution", duty: "Where every release is at the distributor", time: "09:20",
    why: "Gets each self-release into the stores on time and keeps where each song is at the distributor (uploaded, in moderation, approved, live), telling Luke the moment a date can't be kept.",
    schedule: [{ time: "09:20", what: "Status of every unreleased song at the distributor (store_status)" }, { time: "4 weeks before a release", what: "Upload to RouteNote (3 weeks at the latest)" }], writes: "The release timeline and each song's store status" },
  { name: "Verse", role: "Lyrics", duty: "Lyrics on Musixmatch once each song is out", time: "09:20",
    why: "Lyrics showing in the apps: they go on Musixmatch, which only lists a song once it is out.",
    schedule: [{ time: "09:20", what: "From each release day: check Musixmatch; add Luke's approved lyrics the day the song shows there" }], writes: "The release timeline's lyrics step" },
  { name: "Webmaster", role: "Website", duty: "Daily check that the site is up and clean", time: "09:20",
    why: "Every ad and the bio link land on our own pages; if a page is down, the ad money is wasted.",
    schedule: [{ time: "09:20", what: "Home page, every song page and the dashboard answer" }, { time: "a week after the previous release", what: "The next song's page live" }, { time: "Release day", what: "Put the Spotify link on the song's page" }], writes: "Its own duty row; the song pages" },
  { name: "Forge", role: "Ads", duty: "Logs ad spend, checks the cap before any launch", time: "09:30",
    why: "Keeps ad spend inside USD 1,000 a month: logs what Meta, Google and TikTok spent and checks the cap before anything launches.",
    schedule: [{ time: "09:30", what: "Yesterday's Meta, Google and TikTok spend (record_spend)" }, { time: "Monday", what: "Compare the month's Meta total with Ads Manager" }, { time: "before any launch", what: "Month to date + planned budgets must stay under the cap" }, { time: "at USD 900", what: "Switch every ad off (never delete) and confirm" }], writes: "The Ads Tracker's daily log" },
  { name: "Licence", role: "Cover licensing", duty: "Idle until Luke starts a cover. Then the mechanical licence, before Drop's upload", time: "",
    why: "Idle until Luke starts producing covers. He writes the covers himself and keeps 100% of the songs. When a cover's pack is ready, get the mechanical licence through Easy Song Licensing before Drop's upload. Reports to Nova only. Never pays.",
    schedule: [{ time: "when a cover starts", what: "Read the Label queue. Do not pay, and do not mark it licensed, until Luke has said yes for that song." },
      { time: "when a licence is done", what: "Save the licence, the song and the assets to Google Drive, then mark it with licence_queue and the proof link." }],
    writes: "The Label licence step and the Drive proof link. Reports to Nova only. Idle until a cover starts." },
  { name: "Spark", role: "Content ideas", duty: "Ranks recent official posts by engagement per view and gives Nova 3 to 5 content ideas", time: "10:00",
    grok: "13779fd0-37f4-4e62-986a-e601b3142e55",
    why: "Once a day, ranks BADSCANDAL's recent official posts on Instagram, TikTok and YouTube by engagement per view, compares them with outlier posts by similar artists, and gives Nova 3 to 5 content ideas. Reports to Nova only. Never posts, comments, sends a DM, or touches an ad.",
    schedule: [{ time: "10:00", what: "Rank the recent official posts and send Nova 3 to 5 ideas with content_ideas (hook, on-screen text, format, platform, why)." }],
    writes: "The content ideas on Growth. Reports to Nova only. Never posts." },
];

/* ---------- small helpers ---------- */
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const hmFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const spDay = (ts) => dayFmt.format(ts);
export const spHM = (ts) => hmFmt.format(ts);
export const spStamp = (ts) => spDay(ts) + " " + spHM(ts);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const prevMonth = (m) => { const y = Number(m.slice(0, 4)), n = Number(m.slice(5, 7)); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, "0")}`; };
const round = (n) => Math.round(n * 100) / 100;
const low = (s) => String(s == null ? "" : s).trim().toLowerCase();

/* one line of plain text: control characters out, spaces collapsed, cut to max */
export function clean(v, max = 240) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
/* several lines allowed (messages, notes) */
export function cleanText(v, max = 1500) {
  return String(v == null ? "" : v).replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}
/* cut on a word, never mid-word. A word longer than max is kept whole. */
export function clipWords(v, max = 240) {
  const t = String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  if (sp > 0) return cut.slice(0, sp).trimEnd() + "…";
  const rest = t.indexOf(" ");
  return (rest < 0 ? t : t.slice(0, rest)) + "…";
}
/* a duty line that was cut mid-word ("Luke upload") is restored when it is the start of a known line */
export function fullDuty(text, lines) {
  const raw = freshDuty(text);
  const d = raw.replace(/\s*(…|\.\.\.)\s*$/, "").trim();
  const pool = (Array.isArray(lines) ? lines : []).filter((l) => typeof l === "string" && l.length > d.length + 5);
  if (/[A-Za-z]$/.test(d)) {
    for (const line of pool) if (line.startsWith(d)) return line;
  }
  const sp = d.lastIndexOf(" ");
  if (sp > 40) {
    const stem = d.slice(0, sp), last = d.slice(sp + 1);
    if (last.length >= 3) {
      for (const line of pool) {
        if (!line.startsWith(stem + " ")) continue;
        const word = line.slice(stem.length + 1).split(/\s/)[0];
        if (word.length > last.length && word.toLowerCase().startsWith(last.toLowerCase())) return line;
      }
    }
  }
  return raw;
}
/* what my_day shows. The full restored line is always in `full`. A line still too long for the
   short field is cut at a sentence, never mid-word (19 Nov 2026: "Luke upload"). */
export function dutyPair(text, lines) {
  const full = fullDuty(text, lines);
  const max = 700;
  /* v18, 21 Nov 2026 (Laura: "… Luke upload"): a stored line whose last sentence was cut shows up to its last whole sentence */
  if (full && full.length <= max && !/[.!?)"'’…]$/.test(full) && !(Array.isArray(lines) && lines.includes(full))) {
    const end = Math.max(full.lastIndexOf(". "), full.lastIndexOf("! "), full.lastIndexOf("? "));
    if (end >= 20) return { text: full.slice(0, end + 1).trim(), full };
  }
  if (!full || full.length <= max) return { text: full, full };
  const slice = full.slice(0, max);
  const end = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  return { text: (end >= 80 ? slice.slice(0, end + 1) : slice).trim(), full };
}
/* known stale duty lines, rewritten when they are shown. The sheet itself is not changed. */
export function freshDuty(text) {
  let t = String(text || "");
  t = plainWords(t);
  t = t.replace(/google\s*\(\s*eur\s*\)/gi, "Google (currency not confirmed)");
  /* v18 (21 Nov 2026, Luke): no "Salvation" line anywhere in Atlas's duty or its reminders */
  t = t.replace(/[^.\n]*\bsalvation\b[^.\n]*\.?/gi, "");
  /* v18, 21 Nov 2026 (Webmaster: Nova's duty read as bot shorthand) */
  t = t.replace(/\breset (?:today's |the )?D-\s*rows\b/gi, "reset today's duties");
  t = t.replace(/\bD-\s*rows\b/gi, "duties");
  t = t.replace(/\b(?:todo|to do)\s*(?:->|→|=>)\s*blocked\b/gi, "mark a missed duty blocked");
  /* 25 Nov 2026: money, Revolut, PayPal/Wise checks, month close and Content ID claims are off HQ */
  t = dropMoneyText(t);
  return t.replace(/\s{2,}/g, " ").replace(/\s+([,.;])/g, "$1").trim();
}
export function freshWhy(name, why) {
  if (low(name) === "drop" && /reports what each song earned/i.test(why || "")) return "Gets each self-release into the stores on time.";
  return why || "";
}
/* a blocker the desk already knows is over */
export function freshBlocker(text, o = {}) {
  const t = String(text || "");
  if (!t) return "";
  if (o.igConnected && /instagram/i.test(t) && /log\s*in|sign[\s-]*in|browser|locked/i.test(t)) return "";
  /* 18 Nov 2026: a lyrics blocker clears once that song's lyrics are in the pack or waiting on Luke's yes */
  if (/lyric/i.test(t)) {
    const ready = [...(o.lyricsReady || []), ...(o.lyricsPending || [])];
    if (ready.some((title) => mentionsSong(t, title))) return "";
  }
  return t;
}
/* a sign-in task follows the live signed-out list (18 Nov 2026). TikTok signed in means the TikTok line goes. */
export function signInOpen(task, signedOutText) {
  const text = `${(task && task.task) || ""} ${(task && task.note) || ""} ${(task && task.blocker) || ""}`;
  if (!/sign-?in|signed out|log in/i.test(text)) return true;
  const names = ["tiktok", "meta", "facebook", "instagram", "google", "youtube", "spotify"];
  const named = names.filter((p) => new RegExp("\\b" + p + "\\b", "i").test(text));
  if (!named.length) return false;
  return named.some((p) => new RegExp(p, "i").test(String(signedOutText || "")));
}
/* the duty's song and the blocker's song must be the same one (18 Nov 2026) */
export function blockerForDuty(task, blocker, titles) {
  const b = String(blocker || "").trim();
  if (!b) return "";
  const named = (titles || []).filter((title) => mentionsSong(task, title));
  const inBlock = (titles || []).filter((title) => mentionsSong(b, title));
  if (named.length && inBlock.length && !inBlock.some((t) => named.some((n) => songKey(n) === songKey(t)))) return "";
  return b;
}
export function mentionsSong(text, title) {
  const k = songKey(title);
  return k.length >= 4 && songKey(text).includes(k);
}
export function staleTask(task) {
  const t = `${(task && task.id) || ""} ${(task && task.task) || ""}`;
  /* 18 Nov 2026: "Forge's TikTok Ads sign-in" is not always stale. signInOpen checks the live list. */
  return /^done\b/i.test((task && task.task) || "") || /done 11 Nov/i.test(t);
}
/* last-four card digits, a single mask character, a top-up reference and ad-account ids never leave a
   tool answer (18 Nov 2026, Sheet). The stored row is not rewritten.
   keepAdsId (18 Nov night test): a Google Ads customer id XXX-XXX-XXXX stays, so a sign-in line
   does not turn into "[account]". Card numbers and top-up digits still go. */
export function hidePrivate(s, o = {}) {
  let out = String(s == null ? "" : s);
  if (!o.keepAdsId) out = out.replace(/\b\d{3}-\d{3}-\d{4}\b/g, "[account]");
  return out
    .replace(/(?:\*{1,}|x{2,}|•{1,}|·{1,})\s*\d{2,4}/gi, "[hidden]")
    .replace(/\b(?:ending|ends in|last four|card|acct|account)\s*(?:in|with|no\.?|#|:)?\s*\d{4}\b/gi, "[hidden]")
    .replace(/\b(top-?up(?:\s+(?:reference|ref|id))?)\s*[:#]?\s*[A-Za-z0-9-]{4,}\b/gi, "$1 [hidden]")
    .replace(/\b((?:open bridge|top-?up|card)[^\n]{0,48}?)\d[\d -]{3,}/gi, "$1[hidden]")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
/* v18 (21 Nov 2026, Forge): an ads id (XXX-XXX-XXXX) taken out of a line for Luke used to leave
   "signed out at )" and "signed out ()". It now goes with the words and brackets that held it.
   js/hq-lib.js has the same function for the page. */
export function dropAccountId(text) {
  let t = String(text == null ? "" : text);
  if (!/\d{3}-\d{3}-\d{4}/.test(t)) return t;
  t = t.replace(/\s*\(\s*(?:(?:google ads|ads|customer|account|acct|id|no\.?|number|#)\s*)*:?\s*\d{3}-\d{3}-\d{4}\s*\)/gi, "");
  t = t.replace(/\s*(?:\b(?:at|for|on|of|customer|account|acct|id|no\.?|number)\b\s*|#\s*)*:?\s*\b\d{3}-\d{3}-\d{4}\b/gi, "");
  t = t.replace(/\(\s*\)|\[\s*\]/g, "");
  let depth = 0, out = "";
  for (const ch of t) { if (ch === "(") depth++; else if (ch === ")") { if (!depth) continue; depth--; } out += ch; }
  return out.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:)])/g, "$1").replace(/\(\s+/g, "(").trim();
}
/* v18 (21 Nov 2026, Forge): the desk's shorthand in plain words, on lines Luke reads and in task text */
export function plainWords(text) {
  return String(text == null ? "" : text)
    .replace(/\s*\(\s*(?:see\s+)?runbook\s+[A-Z0-9]\b\s*\)/gi, "")
    .replace(/,?\s*(?:as in |per |see )?runbook\s+[A-Z0-9]\b/gi, "")
    .replace(/meta too until the meta-api-feed brief says live/gi, "HQ records Meta itself")
    .replace(/\bthe meta-api-feed brief\b/gi, "the Meta feed plan").replace(/\bmeta-api-feed brief\b/gi, "Meta feed plan")
    .replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;])/g, "$1");
}
/* Cut at a word (or a line), and turn a stored "\n" into a real line break. */
export function excerptText(v, max = 160) {
  let t = String(v == null ? "" : v).replace(/\\n/g, "\n").replace(/\r/g, "");
  t = t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("\n"));
  if (sp > 0) return cut.slice(0, sp).trimEnd() + "…";
  const flat = t.replace(/\s+/g, " ");
  const next = flat.indexOf(" ");
  return (next < 0 ? flat : flat.slice(0, next)) + "…";
}
export const httpsLink = (v) => { const s = clean(v, 400); return /^https:\/\/[^\s"'<>]+$/.test(s) ? s : ""; };

/* Things that must never be written on the desk: passwords, keys, cards, bank account numbers.
   A guard rail, not a lock: it has to let ordinary work through (ISRCs, UPCs, 15-digit ad account
   ids, payment references, "token: expired", "the OTP is 6-digit", "my job card"), so each rule asks
   for the real shape of the secret, not just the word. */
const SAID = /\b(pass(?:word|code)?|senha|pwd|otp|2fa code|verification code|login code|api[ _-]?key|secret|token)\b\s*(?:is|=|:)\s*(\S{4,})/gi;
const KEYS = [
  [/\b(sk|pk|rk)[-_](live|test|proj)?[-_]?[A-Za-z0-9]{16,}/, "an API key"],
  [/\b(gh[pousr]_[A-Za-z0-9]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|EAA[A-Za-z0-9]{30,}|AKIA[A-Z0-9]{16}|AIza[0-9A-Za-z_-]{30,})/, "an access key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\b(card|cart[aã]o)\b[^\n]{0,24}?(?:\d[ -]?){13,19}/i, "a card number"],
  [/\b(cvv|cvc)\b\D{0,6}\d{3,4}\b/i, "a card code"],
];
/* a real IBAN passes the mod-97 check; a payment reference that merely looks like one doesn't */
function ibanIn(text) {
  for (const m of String(text).matchAll(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g)) {
    const v = m[0].replace(/ /g, "");
    if (v.length < 15 || v.length > 34) continue;
    const digits = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    let r = 0;
    for (const ch of digits) r = (r * 10 + Number(ch)) % 97;
    if (r === 1) return true;
  }
  return false;
}
/* lyric: a song's words (11 Nov 2026). "the password is 2night", "my secret is 4ever yours", "pass: 24/7
   on my mind" and "token: 1000 kisses" are lines of a song, not secrets: in lyrics the value must look
   like a made-up secret (letters AND digits, 6 or more, no "/", not a word like 2night or 4ever). */
const lyricSecret = (v) => /[A-Za-z]/.test(v) && v.length >= 6 && !v.includes("/") && !/^\d+[A-Za-z]+[.,!?'"]*$/.test(v);
export function secretIn(text, { reference = false, lyric = false } = {}) {
  const s = String(text || "");
  for (const m of s.matchAll(SAID)) {
    const v = m[2];
    /* the value has to look like the secret itself: a digit in it, and not "6-digit", "60-day" or a date */
    if (/\d/.test(v) && !/^\d{1,3}-[A-Za-z]/.test(v) && !/^\d{4}-\d{2}-\d{2}\b/.test(v) && (!lyric || lyricSecret(v))) return "a password, code or key";
  }
  for (const [re, what] of KEYS) if (re.test(s)) return what;
  if (!reference && ibanIn(s)) return "a bank account number (IBAN)";
  return "";
}

export class StaffError extends Error {
  constructor(message, code = "bad_request") { super(message); this.name = "StaffError"; this.code = code; }
}
const fail = (m, code) => { throw new StaffError(m, code); };
export function noSecrets(...texts) {
  for (const t of texts) { const what = secretIn(t); if (what) fail(`That looks like ${what}. Never write passwords, codes, keys, card or bank account numbers here. Say what is needed in words and ask Luke.`, "secret"); }
}

/* amount: a number, or text like "1,234.50" / "1.234,50". Never guessed: junk -> null. */
export function amountOf(v) {
  if (typeof v === "number") return Number.isFinite(v) ? round(v) : null;
  let s = String(v == null ? "" : v).trim().replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return null; /* "1.234": one point two, or one thousand? never guessed */
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = /,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? round(n) : null;
}

let seq = 0;
export function newId(prefix, now) {
  seq = (seq + 1) % 1296;
  return prefix + now.toString(36) + seq.toString(36).padStart(2, "0") + Math.floor(Math.random() * 1296).toString(36).padStart(2, "0");
}
/* the month a message id was made in ("m" + base36 ms + 4 chars) */
export function monthOfId(id) {
  const m = /^[a-z]([0-9a-z]{8,9})[0-9a-z]{4}$/.exec(String(id || ""));
  if (!m) return null;
  const ts = parseInt(m[1], 36);
  return Number.isFinite(ts) && ts > 1.6e12 && ts < 4e12 ? new Date(ts).toISOString().slice(0, 7) : null;
}

/* ---------- the store: one JSON document per key, written only if unchanged ---------- */
export async function readDoc(store, key, fallback) {
  /* absent -> the fallback. A store that fails THROWS: "couldn't read" must never look like "empty"
     (an empty roster, or the bots' switch reading as on). */
  const got = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
  return got && got.data != null ? { data: got.data, etag: got.etag || null } : { data: fallback, etag: null };
}
export async function mutate(store, key, fallback, fn, tries = 12) {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, Math.random() * 25 * i)); /* someone else wrote first: wait a moment, read again */
    const cur = await readDoc(store, key, fallback);
    const base = JSON.parse(JSON.stringify(cur.data));
    const out = await fn(base);
    if (out && out.skip) return out.value;
    /* { replace: <doc> } writes that document instead of the (edited) copy: for a document whose stored
       shape is broken (a list that isn't a list), which can't be fixed in place */
    const doc = out && Object.prototype.hasOwnProperty.call(out, "replace") ? out.replace : base;
    const res = await store.setJSON(key, doc, cur.etag ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res && res.modified === false) continue; /* changed under us */
    /* The store's client answers "modified" for ANY reply that isn't "changed under you", a failed
       write included. A write counts only with the new version's tag, or when reading it back
       shows exactly what was written. */
    if (res && res.etag) return out ? out.value : undefined;
    const back = await readDoc(store, key, fallback).catch(() => null);
    if (back && JSON.stringify(back.data) === JSON.stringify(doc)) return out ? out.value : undefined;
    fail("The desk could not save that. Nothing was saved. Try again in a moment.", "busy");
  }
  fail("The desk is busy. Nothing was saved. Try again in a moment.", "busy");
}

/* ---------- who is who ---------- */
export async function getRoster(store) {
  const [{ data }, ed] = await Promise.all([readDoc(store, "roster.json", null), readDoc(store, "rosteredit.json", {})]);
  const list = Array.isArray(data) && data.length ? data : DEFAULT_ROSTER;
  const edits = ed.data && typeof ed.data === "object" && !Array.isArray(ed.data) ? ed.data : {};
  /* Nova's fixes to a job card (roster_card, 17 Nov 2026) go on top of the seed: a re-seed never wipes them */
  const named = list.filter((b) => b && b.name).map((b) => { const name = clean(b.name, 40), e = edits[low(name)]; if (!e) return { ...b, name }; const { by, at, ...f } = e; return { ...b, ...f, name, editedBy: by, editedAt: at }; });
  /* A seed loaded before Licence or Spark existed must still know those names, or the connector rejects the bot.
     A shorter roster is left as it was: only these two are added back. */
  const missing = DEFAULT_ROSTER.filter((b) => (b.name === "Licence" || b.name === "Spark") && !named.some((n) => low(n.name) === low(b.name)));
  const all = missing.length ? named.concat(missing.map((b) => ({ ...b }))) : named;
  /* 25 Nov 2026: the seed may set offHq; when it doesn't, Ledger and Sheet are off HQ (offhq.mjs) */
  return all.map((b) => ({ ...b, offHq: isOffHq(b) }));
}
/* roster_card (17 Nov 2026, Nova: Drop's card still listed royalties, Forge's times were old, and the private seed
   is not on this Mac): Nova (or Claude, Luke) fixes a bot's duty, why, usual time, schedule or role on the desk */
export async function editRosterCard(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!["Nova", "Claude", "Luke"].includes(by)) fail("Only Nova changes a bot's job card. Tell Nova what is wrong on it.", "not_allowed");
  const name = whoIs(a.for, roster);
  const f = {};
  if (a.duty != null && String(a.duty).trim()) f.duty = clipWords(a.duty, 400);
  if (a.why != null && String(a.why).trim()) f.why = cleanText(a.why, 400);
  if (a.role != null && String(a.role).trim()) f.role = clean(a.role, 60);
  if (a.time != null && String(a.time).trim()) { const t = clean(a.time, 5); if (!/^\d{2}:\d{2}$/.test(t)) fail("time must be HH:MM (24 hours, São Paulo), for example 09:20."); f.time = t; }
  if (a.schedule != null) {
    if (!Array.isArray(a.schedule) || a.schedule.length > 8) fail('schedule must be a list of 0 to 8 lines: [{"time": "09:20", "what": "..."}].');
    f.schedule = a.schedule.map((x) => ({ time: clipWords(x && x.time, 80), what: clipWords(x && x.what, 240) })).filter((x) => x.time && x.what);
  }
  if (!Object.keys(f).length) fail("Nothing to change: give duty, why, time, schedule or role.");
  noSecrets(JSON.stringify(f));
  const at = new Date(now).toISOString();
  await mutate(store, "rosteredit.json", {}, (doc) => {
    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
    d[low(name)] = { ...(d[low(name)] || {}), ...f, by, at };
    return { replace: d, value: d[low(name)] };
  });
  return (await getRoster(store)).find((b) => b.name === name);
}
export const botNames = (roster) => roster.map((b) => b.name);
/* When Nova resets the day's duty rows: the time of the "reset" line on her card (07:00 since batch 5,
   15 Nov 2026: at 08:05 Ledger's 07:30 and Sheet's 08:00 runs found no row). "" when her card has none. */
export function dutyResetTime(roster) {
  const nova = (roster || []).find((b) => b && low(b.name) === "nova");
  const line = nova && Array.isArray(nova.schedule) ? nova.schedule.find((x) => x && /reset/i.test(x.what || "") && /^\d{2}:\d{2}$/.test(x.time || "")) : null;
  return line ? line.time : "";
}
/* "nova", " Nova ", "NOVA (chief of staff)" -> "Nova"; unknown -> a plain error listing the names */
export function whoIs(name, roster, { people = false } = {}) {
  const want = low(name).replace(/\s*\(.*$/, "");
  const all = botNames(roster).concat(people ? PEOPLE : []);
  const hit = all.find((n) => low(n) === want);
  if (!hit) fail(`"${clean(name, 40)}" is not a name on the team. Use exactly one of: ${all.join(", ")}.`, "unknown_name");
  return hit;
}
export function setRoster(store, list) {
  if (!Array.isArray(list) || !list.length || list.length > 40) fail("roster must be a list of 1 to 40 bots");
  const seen = new Set();
  const out = list.map((b) => {
    const name = clean(b && b.name, 40);
    if (!/^[A-Za-z][A-Za-z0-9 ]{1,30}$/.test(name) || PEOPLE.some((p) => low(p) === low(name)) || low(name) === "all") fail(`"${name}" can't be a bot name`);
    if (seen.has(low(name))) fail(`"${name}" is listed twice`);
    seen.add(low(name));
    noSecrets(JSON.stringify(b));
    return {
      name, role: clean(b.role, 60), why: cleanText(b.why, 400), duty: cleanText(b.duty, 2000), time: /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : "",
      schedule: (Array.isArray(b.schedule) ? b.schedule : []).slice(0, 12).map((s) => ({ time: clipWords(s && s.time, 80), what: clipWords(s && s.what, 240) })).filter((s) => s.what),
      writes: clean(b.writes, 200), access: clean(b.access, 300), blockers: clean(b.blockers, 300),
      state: ["active", "paused", "blocked"].includes(b.state) ? b.state : "active",
    };
  });
  return store.setJSON("roster.json", out).then(() => out);
}

/* ---------- the bots' running log ---------- */
/* extra (never from a tool's arguments): { release } marks a line written by setStep() for a release
   step, so it shows in the live log but never finishes or blocks the bot's DAILY duty (dutyOverlay). */
export async function postUpdate(store, now, roster, a, extra = {}) {
  const bot = whoIs(a.bot, roster);
  const status = low(a.status);
  if (!UPDATE_STATUS.includes(status)) fail(`status must be one of: ${UPDATE_STATUS.join(", ")}`);
  const rawMessage = clean(a.message, 4000);
  const message = clipWords(rawMessage, 800);
  if (message.length < 3) fail("message is empty. Say what you did or what is in the way, with the number if there is one.");
  /* gaps (batch 4): done, but one number could not be read (TikTok views come a day late): the duty is
     done, not blocked, and says what is missing */
  const gaps = clean(a.gaps, 240);
  if (gaps && status !== "done") fail("gaps goes only with status done: the duty is done except for what you name in gaps. Nothing was saved.");
  noSecrets(message, a.link, gaps);
  const u = { id: newId("u", now), at: new Date(now).toISOString(), sp: spStamp(now), bot, status, message, ...(message !== rawMessage ? { full: rawMessage } : {}), link: httpsLink(a.link), duty: /^[Dd]-[\w-]{1,30}$/.test(clean(a.duty, 40)) ? clean(a.duty, 40) : "", ...(gaps ? { gaps } : {}), ...(extra.release ? { release: clean(extra.release, 60) } : {}) };
  await mutate(store, `upd/${spDay(now)}.json`, [], (list) => {
    /* a looping bot is told to stop; it never pushes the others' lines out */
    if (list.filter((x) => x.bot === bot).length >= LIMITS.updatesPerBotPerDay) fail(`${bot} has already posted ${LIMITS.updatesPerBotPerDay} updates today, which is the limit. Something is repeating: stop, and tell Nova.`, "limit");
    list.push(u);
    return { value: u };
  });
  /* 29 Nov 2026: a duty done takes HQ's "still hasn't done" notification with it (the duty named, or the bot's
     only duty when none is named: the same rule the duties list uses). A release step's line never does. */
  if (status === "done" && !extra.release) await clearChase(store, now, (key, v) => key.startsWith("d:") && low(v.bot) === low(bot) && (u.duty ? looseId(key.slice(2), u.duty) : v.solo === true));
  return u;
}
export async function listUpdates(store, now, days = 2) {
  const keys = Array.from({ length: days }, (_, i) => `upd/${addDays(spDay(now), -i)}.json`);
  const docs = await Promise.all(keys.map((k) => readDoc(store, k, [])));
  return docs.flatMap((d) => (Array.isArray(d.data) ? d.data : [])).sort((a, b) => (a.at < b.at ? 1 : -1));
}
/* rows for the sheet-shaped live log: time | bot | status | message | link */
export const updateRows = (updates) => updates.map((u) => [u.sp, u.bot, u.status, u.message, u.link || ""]);
/* today's word from each bot on its duty: { byDuty: {"d-atlas-1": {...}}, byBot: {"atlas": {...}} }.
   Each keeps who said it and when, so the reader can take the NEWER of the two and ignore a bot
   speaking about another bot's duty. */
export function dutyOverlay(updates, today, off = null) {
  const byDuty = {}, byBot = {};
  for (const u of [...updates].sort((a, b) => (a.at < b.at ? -1 : 1))) {
    if (off && off.has(low(u.bot))) continue; /* 25 Nov 2026: an off-HQ bot's word finishes no duty */
    if (!u.sp || u.sp.slice(0, 10) !== today || !["done", "blocked", "working", "error"].includes(u.status)) continue;
    if (u.release) continue; /* "Survivors: Lyrics live — done" is about a release step, not today's duty */
    const v = { status: u.status === "error" ? "blocked" : u.status, message: u.message, at: u.sp, iso: u.at, bot: low(u.bot), ...(u.gaps ? { gaps: u.gaps } : {}) };
    if (u.duty) byDuty[low(u.duty)] = v;
    byBot[low(u.bot)] = v; /* the bot's latest word, with or without a duty id */
  }
  return { byDuty, byBot };
}

/* ---------- the bots' own word on their T- tasks (14 Nov 2026, the bots' feedback) ----------
   The sheet's task rows are written by Nova; a bot could not close its own task, so finished work
   stayed "open" and old blockers stood for days. task_update writes here, and HQ shows it OVER the
   sheet's row (teamReport): done takes the task off the open list, blocked sets the blocker to the
   note, todo/working clear the blocker. tasks.json = { "T-27": {status, note, by, at, sp} }. */
export const TASK_STATUS = ["todo", "working", "blocked", "done", "cancelled"]; /* cancelled: round 3, 16 Nov 2026 */
export async function getTaskOverlay(store) {
  const { data } = await readDoc(store, "tasks.json", {});
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}
/* openTasks: the sheet's open T- tasks as HQ reads them ({id, owner, ...}); null = the sheet wasn't read */
export async function setTaskStatus(store, now, roster, a, openTasks) {
  const by = whoIs(a.by, roster, { people: true });
  const raw = clean(a.task, 40);
  if (/^D-/i.test(raw)) fail(`${raw} is a daily duty, not a task: finish or block a duty with post_update (status done or blocked, duty ${raw}).`);
  if (!/^T-[\w-]{1,30}$/i.test(raw)) fail('task must be the id of one of your open tasks from my_day (it starts with "T-", for example "T-27").');
  const id = raw.toUpperCase();
  const status = low(a.status);
  if (!TASK_STATUS.includes(status)) fail(`status must be one of: ${TASK_STATUS.join(", ")}`);
  const note = clean(a.note, 240);
  if (status === "blocked" && note.length < 3) fail("With status blocked, say in note what is needed and from whom.");
  if (status === "cancelled" && note.length < 3) fail("With status cancelled, say in note why it is no longer needed.");
  /* title (round 3): the task's corrected wording, shown over the sheet's (T-31 kept an old phone number) */
  const title = a.title != null ? clean(a.title, 200) : "";
  noSecrets(note, title);
  if (!Array.isArray(openTasks)) fail("The team's Google Sheet could not be read just now, so the task can't be checked. Nothing was saved. Try again later.", "busy");
  const t = openTasks.find((x) => String(x.id || "").toUpperCase() === id);
  if (!t) fail(`There is no open task ${id} on the sheet. Check the id in my_day (open_tasks).`, "not_found");
  if (low(t.owner) !== low(by) && !["Nova", "Claude", "Luke"].includes(by)) fail(`${id} is ${t.owner}'s task, not yours: only ${t.owner} (or Nova) can update it.`);
  const row = { status, note, by, at: new Date(now).toISOString(), sp: spStamp(now), ...(title ? { title } : {}) };
  await mutate(store, "tasks.json", {}, (all) => {
    if (!all || typeof all !== "object" || Array.isArray(all)) return { replace: { [id]: row }, value: row };
    all[id] = row;
    const ids = Object.keys(all);
    if (ids.length > 300) ids.sort((x, y) => (all[x].at < all[y].at ? -1 : 1)).slice(0, ids.length - 300).forEach((k) => delete all[k]);
    return { value: row };
  });
  return { id, ...row };
}

/* ---------- the message board ---------- */
const msgKey = (month) => `msg/${month}.json`;
export async function sendMessage(store, now, roster, a) {
  const from = whoIs(a.from, roster, { people: true });
  const to = low(a.to) === "all" || low(a.to) === "everyone" || low(a.to) === "team" ? "all" : whoIs(a.to, roster, { people: true });
  /* 24 Nov 2026 (Luke): "remove claudes api tasks he is no longer required ... the entire dashboard HQ will be
     handled by the bots". Claude no longer takes work on the desk: a new note for Claude goes to Nova.
     An answer to one of Claude's old messages still lands in its thread. */
  if (to === "Claude" && from !== "Claude" && !(a.re != null && String(a.re).trim())) fail("Claude is no longer on the desk. Write to Nova instead. Nothing was sent.", "not_allowed");
  if ((from === "Licence" || from === "Spark") && to !== "Nova") fail(`${from} reports to Nova only. Put Nova in to. Nothing was sent.`, "not_allowed");
  const text = cleanText(a.text, 1500);
  if (text.length < 2) fail("text is empty");
  if (from !== "HQ") noSecrets(text); /* the site's own report is scrubbed line by line in checkReport() */
  let needs = low(a.needs) || "none";
  if (!NEEDS.includes(needs)) fail(`needs must be one of: ${NEEDS.join(", ")}`);
  if (to === "all" && needs !== "none") needs = "none"; /* a note to everyone can't wait on everyone */
  const re = a.re ? clean(a.re, 20) : "";
  const options = (Array.isArray(a.options) ? a.options : []).map((o) => clean(o, 240)).filter(Boolean).slice(0, 4);
  const kind = ["report", "note"].includes(low(a.kind)) ? low(a.kind) : "note";
  /* several questions in one message, each answered on its own (14 Nov 2026, the bots: Luke's one-word
     "Correct" closed Verse's 4 questions, 3 of them unanswered) */
  const qs = Array.isArray(a.questions) ? a.questions.map((q) => clean(q, 300)).filter(Boolean) : [];
  if (Array.isArray(a.questions) && a.questions.length) {
    if (to === "all") fail("Questions need one name in to (Luke or a bot), not all.");
    if (qs.length < 2 || qs.length > 6) fail("questions must be 2 to 6 questions. One question goes in text.");
    if (options.length) fail("Use options for ONE question, or questions for several, not both.");
    if (from !== "HQ") noSecrets(qs.join("\n"));
    if (needs === "none") needs = "reply";
  }
  /* approval (14 Nov 2026, batch 3): asks Luke to approve the pitch (Atlas) or the final lyrics (Verse) of a
     release; a decision with the options Approve / Not yet. His Approve records the approval on the release. */
  let approval = null;
  if (a.approval != null) {
    const ap = a.approval;
    if (typeof ap !== "object" || Array.isArray(ap)) fail('approval must be {"song": "...", "what": "pitch" or "lyrics", "text": "the pitch"}.');
    const what = low(ap.what);
    if (!APPROVALS[what]) fail("approval.what must be pitch or lyrics.");
    if (to !== "Luke") fail("An approval request goes to Luke: put Luke in to.");
    if (!APPROVALS[what].asks.includes(from)) fail(what === "pitch" ? "The pitch is Atlas's to put to Luke: only Atlas asks him to approve it (Nova may ask for him)." : "The final lyrics are Verse's to put to Luke: only Verse asks him to approve them (Nova may ask for him).", "not_allowed");
    const r = findRelease(await listReleases(store), ap.song, { drafts: true });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was sent.`);
    let atext = "";
    if (what === "pitch") {
      atext = cleanText(ap.text, 3000);
      if (atext.length < 10) fail("approval.text must be the pitch itself, exactly as it would be sent. Nothing was sent.");
      noSecrets(atext);
    } else if (!filled((r.pack || {}).lyrics)) fail(`There are no lyrics in the pack for ${r.title} yet: only Luke (or Claude) fills them in. Nothing was sent.`);
    approval = { id: r.id, title: r.title, what, ...(atext ? { text: atext } : {}) };
    needs = "decision";
  }
  /* about (14 Nov 2026): the bot a message to Luke is about; it and the answer reach that bot too */
  let about = a.about != null && String(a.about).trim() ? whoIs(a.about, roster) : "";
  const via = a.via ? whoIs(a.via, roster) : "";
  const answers = answersOf(a.answers);
  if (answers && !re) fail("answers only go with reply_to: the id of the message whose questions you answer.");
  if (answers) for (const t of Object.values(answers)) noSecrets(t);
  /* proposal: set only by proposeRelease (no tool passes it through), answered Yes, correct / No */
  const proposal = a.proposal && typeof a.proposal === "object" && to === "Luke" ? a.proposal : null;
  if (proposal) needs = "decision";
  const opts = approval ? APPROVE_OPTIONS.slice() : proposal ? PROPOSE_OPTIONS.slice() : options;
  /* release + ask: set only by the desk itself (store_status's "ready to resubmit", or a RouteNote
     email HQ has read), never by a tool argument. mailId is how a watcher sends the same note once. */
  const tag = {};
  if (a.ask === "resubmit" && a.release) { tag.release = clean(a.release, 60); tag.ask = "resubmit"; }
  if (from === "HQ" && a.ask === "routenote") { tag.ask = "routenote"; if (a.release) tag.release = clean(a.release, 60); }
  /* 24 Nov 2026: Luke's "Try again" on Profiles carries one too (set by the route, never by a tool argument) */
  if ((from === "HQ" || from === "Luke") && a.mailId) tag.mailId = clean(a.mailId, 80);
  /* 29 Nov 2026: the duty chase's "still hasn't done" (chaseLate): which duty or step, and whose. HQ closes it. */
  if (from === "HQ" && a.chase) { tag.chase = clean(a.chase, 160); if (a.chaseBot) tag.chaseBot = clean(a.chaseBot, 40); }
  /* the asker's own recommendation (A3, 17 Nov 2026): which option and why, on a message that needs Luke */
  let recs = null;
  if ((a.recommend != null && String(a.recommend).trim()) || (a.recommend_option != null && String(a.recommend_option).trim())) {
    if (to !== "Luke" || needs === "none") fail("recommend goes only on a message to Luke that needs him (needs: decision, reply or action).");
    recs = [recommendation(from, now, opts, a.recommend_option, a.recommend)];
  }
  /* 5 Dec 2026 (separate logins): who on the page wrote a message from "Luke" when it wasn't Luke (set only by the
     page's route, from the login; never by a tool). The message stays from "Luke": every rule keys on it. */
  const sentBy = from === "Luke" && !via && a.sentBy != null ? clean(a.sentBy, 40) : "";
  if (sentBy) tag.sentBy = sentBy;
  const m = { id: newId("m", now), at: new Date(now).toISOString(), sp: spStamp(now), from, to, text, needs, re, options: opts, kind, resolved: null, ...(approval ? { approval } : {}), ...(proposal ? { proposal } : {}), ...tag, ...(recs ? { recommendations: recs } : {}),
    ...(qs.length >= 2 ? { questions: qs.map((q) => ({ q, answer: "", by: "", at: "" })) } : {}), ...(answers ? { answers } : {}), ...(via ? { via } : {}) };
  /* what Luke's answer settles the message with (an option he picked); "answered" otherwise */
  const settleNote = from === "Luke" ? clean(a.note, 240) : "";
  if (settleNote) noSecrets(settleNote);
  const pm = re ? monthOfId(re) : null;
  if (re) {
    if (!pm) fail("re must be the id of the message you are answering");
    const cur = await readDoc(store, msgKey(pm), []);
    const p0 = (Array.isArray(cur.data) ? cur.data : []).find((x) => x.id === re);
    if (!p0) fail("There is no message with that id", "not_found");
    if (answers) {
      const n = (p0.questions || []).length;
      if (!n) fail("That message has no numbered questions: answer it in text.");
      for (const k of Object.keys(answers)) if (Number(k) < 1 || Number(k) > n) fail(`There is no question ${k}: that message has ${n} questions.`);
      if (from !== "Luke" && from !== p0.to) fail(`Those questions are for ${p0.to}: only ${p0.to} (or Luke) answers them.`);
    }
    if (!about && p0.about) about = p0.about; /* the answer to a message about a bot reaches that bot too */
  }
  if (about) m.about = about;
  /* The answer is saved FIRST, and only then is the message it answers settled (fixed 11 Nov 2026): a
     full board or a busy desk must never close the question while losing the answer to it. */
  await mutate(store, msgKey(m.at.slice(0, 7)), [], (list) => {
    const day = m.sp.slice(0, 10);
    if (list.filter((x) => x.from === from && x.sp.slice(0, 10) === day).length >= LIMITS.messagesPerSenderPerDay) fail(`${from} has already sent ${LIMITS.messagesPerSenderPerDay} messages today, which is the limit. Something is repeating: stop, and tell Nova.`, "limit");
    if (list.length >= LIMITS.messagesPerMonth) fail("The board is full for this month. Tell Claude.", "limit");
    list.push(m);
    return { value: m };
  });
  let parent = null;
  if (re) {
    try {
      parent = await mutate(store, msgKey(pm), [], (list) => {
        const p = list.find((x) => x.id === re);
        if (!p) return { skip: true, value: null };
        /* numbered questions: only answers fill them, and the message closes when every one has one */
        if (Array.isArray(p.questions) && p.questions.length) {
          if (!answers || p.resolved) return { skip: true, value: p };
          for (const [k, t] of Object.entries(answers)) { const q = p.questions[Number(k) - 1]; if (q) Object.assign(q, { answer: t, by: from, at: m.at, ...(via ? { via } : {}) }); }
          if (p.questions.every((q) => q.answer)) p.resolved = { by: from, at: m.at, note: `all ${p.questions.length} answered` };
          return { value: p };
        }
        /* an answer from the person it was waiting on settles a "reply". Luke's answer settles ANYTHING
           that waits on him (11 Nov 2026, Luke: "when i reply to a message right now nothing happens"):
           a plain reply to an action or a decision used to leave it sitting in "Waiting on you". */
        if (!p.resolved && from === "Luke" && isOpen(p) && p.to === "Luke") { p.resolved = { by: "Luke", at: m.at, note: settleNote || "answered" }; return { value: p }; }
        if (p.needs === "reply" && !p.resolved && (p.to === from || p.to === "all")) { p.resolved = { by: from, at: m.at, note: "answered" }; return { value: p }; }
        return { skip: true, value: p };
      });
    } catch {
      /* the answer is on the board; the question just stays open (the caller sees settled: false). Never
         throw here: the sender would think nothing was sent and send the answer twice. */
      parent = null;
    }
  }
  const settled = !!(parent && parent.resolved && parent.resolved.at === m.at);
  /* what Luke's pick does on the release (batch 3). The answer is already saved and the message closed:
     a failure here never throws (the answer would be sent twice); it is returned instead. */
  let approved = null, releaseNote = null, proposalDone = null;
  if (settled && from === "Luke") {
    const pick = low(settleNote);
    if (parent.proposal && (pick === PROPOSE_YES || (pick !== "no" && (clearYes(text) || clearYes(settleNote))))) {
      proposalDone = await applyProposal(store, now, roster, parent, via);
      /* the outcome stays on the question (song_pages reads it, 16 Nov 2026) */
      try { await mutate(store, msgKey(pm), [], (list) => { const x = list.find((y) => y.id === parent.id); if (!x) return { skip: true, value: null }; x.proposalResult = { done: !!proposalDone.done, at: m.at, ...(proposalDone.error ? { error: proposalDone.error } : {}) }; return { value: x }; }); } catch {}
    }
    try {
      if (parent.approval && pick === "approve") {
        await approveRelease(store, now, roster, { by: "Luke", via, id: parent.approval.id, what: parent.approval.what, text: parent.approval.text, msg: parent.id, words: low(text) !== pick ? text : "" });
        approved = { what: parent.approval.what, id: parent.approval.id };
      }
      if (parent.ask === "resubmit" && parent.release) {
        const at = m.at, said = settleNote || text.slice(0, 120);
        await mutate(store, REL_KEY, [], (list) => {
          const r = list.find((x) => x.id === parent.release);
          if (!r) return { skip: true, value: null };
          logIt(r, at, "Luke", `Luke answered ${parent.from}: ${said}` + (via ? ` (via ${via})` : ""));
          return { value: r };
        });
        releaseNote = said;
      }
    } catch (e) { approved = approved || (parent.approval ? { error: e && e.message ? e.message : "not recorded" } : null); }
  }
  /* lyrics in a reply are offered, not written into the pack (only Luke fills lyrics, and he confirms first) */
  let lyricsPending = null;
  if (from === "Luke" && looksLikeLyrics(text)) {
    const songId = (parent && ((parent.approval && parent.approval.id) || parent.release || (parent.proposal && parent.proposal.id))) || "";
    lyricsPending = { pending: true, song: songId, note: "These look like lyrics. They are not in the pack. Nothing was written." };
    m.lyricsPending = lyricsPending;
    try { await mutate(store, msgKey(monthOfId(m.id)), [], (list) => { const x = list.find((y) => y.id === m.id); if (!x) return { skip: true, value: null }; x.lyricsPending = lyricsPending; return { value: x }; }); } catch {}
  }
  return { message: m, parent, settled, ...(approved ? { approved } : {}), ...(releaseNote ? { releaseNote } : {}), ...(proposalDone ? { proposal: proposalDone } : {}), ...(lyricsPending ? { lyricsPending } : {}) };
}
/* answers: {"1": "yes", "3": "no"} or ["yes", "", "no"] -> {"1": "yes", "3": "no"} (null = none given) */
function answersOf(x) {
  if (x == null) return null;
  const pairs = Array.isArray(x) ? x.map((t, i) => [String(i + 1), t]) : typeof x === "object" ? Object.entries(x) : null;
  if (!pairs) fail('answers must be a list (["yes", "", "no"]) or numbered ({"1": "yes", "3": "no"}).');
  const out = {};
  for (const [k, t] of pairs) {
    const v = cleanText(t, 600);
    if (!v) continue;
    if (!/^\d{1,2}$/.test(String(k).trim())) fail(`There is no question ${clean(k, 10)}: number the answers 1, 2, 3...`);
    out[String(Number(k))] = v;
  }
  if (!Object.keys(out).length) fail("answers is empty: give at least one answer.");
  return out;
}
/* ---------- automatic chasing (A4, 17 Nov 2026, Nova: "HQ nudges a bot when its duty is late, so Nova only escalates") ----------
   Run by the hourly job, 07:00 to 22:00 São Paulo. For each late duty (hq.team.duties, from the sheet + the
   connector) and each late release step (desk release views), owned by a bot on the roster that isn't paused:
     first time today -> ONE reminder from HQ to that bot (needs none: it is in its messages_for_you);
     still late 2 hours after the reminder -> ONE message from HQ to Nova, needs action (Nova's own -> Luke).
   Blocked, waiting and skipped work is never chased (the blocker is already said). Each key is claimed in
   chase/<SP day>.json before its message goes, so two runs at once send once.

   29 Nov 2026 (Home): the "still hasn't done" message is a NOTIFICATION, and HQ closes it itself once that
   duty or step is done (Luke: "bots missing daily duties should appear as notifications and not something i
   need to respond to"). The message carries chase (the key) and chaseBot; the day's entry keeps its id (msg)
   and solo (the bot's only duty today, so a "done" with no duty id is about it). Three things close it:
     postUpdate done  -> that bot's duty (clearChase, the day's entries)
     setStep done or skipped -> that release step (clearChase)
     the hourly job   -> every open chase message whose duty or step is done by now, whatever its day
                         (chaseSettle: the sheet's "done" has no write of its own on the desk)
   Closing never fails the write it follows. A duty that is blocked stays: it is still not done.

   29 Nov 2026 (Songs): a song whose release day was YESTERDAY and that nobody has confirmed out joins the chase,
   ONCE (that day only), under the key u:<release id>: Nova is reminded to confirm it with mark_released and the
   Spotify link; 2 hours later HQ tells Luke (Nova's own lateness goes to him). Home already shows "<Song> isn't
   confirmed out yet" (waitingOnLuke), so that message is not a second notification there. markReleased closes
   it (clearChase), and so does the hourly pass once the song is out, cancelled, moved or gone. */
const CHASE_FROM = "07:00", CHASE_UNTIL = "22:00", CHASE_AFTER = 2 * 3600000;
const CHASE_DONE = "done by the bot";
const looseId = (a, b) => { const x = low(a), y = low(b); return !!x && !!y && (x === y || x.startsWith(y) || y.startsWith(x)); };
/* HQ closes its own chase message. Only an open message from HQ that carries a chase key. */
async function closeChase(store, now, id, note = CHASE_DONE) {
  const month = monthOfId(clean(id, 20));
  if (!month) return false;
  return mutate(store, msgKey(month), [], (list) => {
    const p = list.find((x) => x.id === id);
    if (!p || p.from !== "HQ" || !p.chase || !isOpen(p)) return { skip: true, value: false };
    p.resolved = { by: "HQ", at: new Date(now).toISOString(), note };
    return { value: true };
  });
}
/* right after a bot's own word: today's chase entries that match are closed. Returns the message ids closed. */
async function clearChase(store, now, match) {
  const closed = [];
  try {
    const { data } = await readDoc(store, `chase/${spDay(now)}.json`, {});
    const doc = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    for (const [key, v] of Object.entries(doc)) {
      if (!v || !v.msg || !match(key, v)) continue;
      if (await closeChase(store, now, v.msg)) closed.push(v.msg);
    }
  } catch { /* the hourly job closes it instead */ }
  return closed;
}
/* is the work behind a chase key done by now? null = can't tell (the sheet was not read, the row is gone) */
function chaseDone(key, o) {
  const k = String(key || "");
  if (k.startsWith("d:")) {
    const groups = o.hq && o.hq.team && o.hq.team.duties && o.hq.team.duties.byOwner;
    if (!groups) return null;
    for (const g of groups) for (const x of g.items || []) if (String(x.id || x.task) === k.slice(2)) return x.status === "done";
    return null;
  }
  if (k.startsWith("u:")) {
    const all = o.allReleases || o.releases;
    if (!all) return null;
    const r = all.find((x) => x && x.id === k.slice(2));
    if (!r) return o.allReleases ? true : null; /* the whole desk was passed and the song is not on it any more */
    return (r.outState || outStateOf(r, o.today || spDay(o.now == null ? Date.now() : o.now)).outState) !== "unconfirmed";
  }
  if (k.startsWith("s:")) {
    const all = o.allReleases || o.releases;
    if (!all) return null;
    for (const r of all) {
      if (!r || !k.startsWith(`s:${r.id}:`)) continue;
      if (r.status === "cancelled") return true;
      const st = (r.steps || []).find((s) => s.key === k.slice(`s:${r.id}:`.length));
      return st ? finished(st) : null;
    }
  }
  return null;
}
/* the hourly pass: every open chase message (o.messages = the desk's) whose duty or step is done */
export async function chaseSettle(store, now, o = {}) {
  const closed = [];
  for (const m of o.messages || []) {
    if (!m || m.from !== "HQ" || !m.chase || !isOpen(m) || chaseDone(m.chase, { ...o, now }) !== true) continue;
    try { if (await closeChase(store, now, m.id)) closed.push(m.id); } catch {}
  }
  return closed;
}
export async function chaseLate(store, now, roster, o = {}) {
  const out = { nudged: [], escalated: [], cleared: [] };
  /* closing comes first and at any hour: a duty finished at 22:30 takes its notification with it */
  out.cleared = await chaseSettle(store, now, o);
  const hm = spHM(now), day = spDay(now);
  if (hm < CHASE_FROM || hm >= CHASE_UNTIL) return out;
  const active = new Set((roster || []).filter((b) => b.state !== "paused" && !isOffHq(b)).map((b) => b.name));
  const items = [];
  const byOwner = (o.hq && o.hq.team && o.hq.team.duties && o.hq.team.duties.byOwner) || [];
  for (const g of byOwner) for (const x of g.items || []) {
    if (!x.late || x.status !== "todo" || !active.has(x.owner)) continue;
    items.push({ key: `d:${x.id || x.task}`, bot: x.owner, solo: (g.items || []).length === 1, label: `${x.owner}: ${x.task}`, what: `"${x.task}"`, due: x.due || "",
      remind: `Reminder: your duty "${x.task}" was due at ${x.due} and isn't done yet. Do it now and post_update done (with gaps if something couldn't be read), or blocked with exactly what stops you.` });
  }
  for (const r of o.releases || []) {
    if (r.status !== "scheduled") continue;
    for (const st of r.steps || []) {
      if (!st.late || st.waiting || ["done", "blocked", "skipped"].includes(st.status) || !active.has(st.owner)) continue;
      items.push({ key: `s:${r.id}:${st.key}`, bot: st.owner, label: `${st.owner}: ${r.title}: ${st.label}`, what: `"${st.label}" for ${r.title}`, due: st.due ? dayWords(st.due) : "",
        remind: `Reminder: "${st.label}" for ${r.title} was due ${dayWords(st.due)} and isn't done yet. Do it now and mark it with release_step (done, with the link), or blocked with exactly what stops you.` });
    }
  }
  /* 29 Nov 2026 (Songs): the day after its release day, a song nobody confirmed out. Nova is chased, once. */
  for (const r of o.releases || []) {
    if (r.status !== "scheduled" || r.outState !== "unconfirmed" || !isDay(r.date) || addDays(r.date, 1) !== day || !active.has("Nova")) continue;
    items.push({ key: `u:${r.id}`, bot: "Nova", label: `Nova: ${r.title}: not confirmed out`, what: `the check that ${r.title} is out`, due: dayWords(r.date),
      remind: `Reminder: ${r.title} had its release day on ${dayWords(r.date)} and nobody has confirmed it is out. Check that it is live on Spotify, then confirm it with mark_released and the Spotify link (https://open.spotify.com/track/...). You, Drop, Atlas or Webmaster can mark it. If it is not out, tell Luke on the desk why.`,
      escalate: `${r.title} still isn't confirmed out (release day ${dayWords(r.date)}), 2 hours after HQ's reminder to Nova. If it is live, mark it released on its page in Songs with the Spotify link; if not, check on Nova.` });
  }
  if (!items.length) return out;
  /* claim first, then send: what this run will send is decided in one write */
  const plan = await mutate(store, `chase/${day}.json`, {}, (doc) => {
    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
    const todo = [];
    for (const it of items) {
      const was = d[it.key];
      if (!was) { d[it.key] = { nudged: new Date(now).toISOString(), bot: it.bot, ...(it.solo ? { solo: true } : {}) }; todo.push({ ...it, step: "nudge" }); }
      else if (!was.escalated && now - Date.parse(was.nudged) >= CHASE_AFTER) { was.escalated = new Date(now).toISOString(); todo.push({ ...it, step: "escalate" }); }
    }
    return todo.length ? { value: todo, replace: d } : { skip: true, value: [] };
  });
  for (const it of plan || []) {
    try {
      if (it.step === "nudge") { await sendMessage(store, now, roster, { from: "HQ", to: it.bot, needs: "none", text: it.remind }); out.nudged.push(it.label); }
      else {
        const to = it.bot === "Nova" ? "Luke" : "Nova";
        const sent = await sendMessage(store, now, roster, { from: "HQ", to, needs: "action", about: it.bot === "Nova" ? "" : it.bot, chase: it.key, chaseBot: it.bot,
          text: it.escalate || `${it.bot} still hasn't done ${it.what}${it.due ? ` (due ${it.due})` : ""}, 2 hours after HQ's reminder. ` + (to === "Nova" ? `Chase ${it.bot}, or tell Luke if it needs him.` : "Nova is the one who resets and chases the duties: check on her.") });
        out.escalated.push(it.label);
        /* the entry keeps the message's id, so the bot's own "done" can close it at once (clearChase) */
        const id = sent && sent.message && sent.message.id;
        if (id) try { await mutate(store, `chase/${day}.json`, {}, (doc) => { if (!doc || !doc[it.key]) return { skip: true, value: null }; doc[it.key].msg = id; doc[it.key].to = to; return { value: id }; }); } catch {}
      }
    } catch {}
  }
  return out;
}

/* ---------- the next 6 weeks (A5, 17 Nov 2026, Nova: "a 6-week release calendar with every song's steps") ----------
   Monday-first weeks from this one: release days (drafts marked), every open step on its due day (not done, not
   skipped, not waiting), and late steps placed in THIS week with late: true. Cancelled songs never. The page has the
   same rule (js/hq-lib.js sixWeeks; tests/six-weeks.test.mjs checks they agree). */
export function sixWeeks(releases, today) {
  const start = addDays(today, -((new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7));
  const weeks = [];
  for (let i = 0; i < 6; i++) { const ws = addDays(start, i * 7); weeks.push({ start: ws, end: addDays(ws, 6), label: i === 0 ? "This week" : "Week of " + dayWords(ws), items: [] }); }
  const slot = (d) => { if (d < start) return 0; const n = Math.floor((Date.parse(d + "T12:00:00Z") - Date.parse(start + "T12:00:00Z")) / 604800000); return n < 6 ? n : -1; };
  for (const r of releases || []) {
    if (!r || r.status === "cancelled") continue;
    if (r.date && r.date >= start) { const i = slot(r.date); if (i >= 0) weeks[i].items.push({ date: r.date, kind: "release", id: r.id, title: r.title, draft: r.status === "draft" }); }
    for (const st of r.steps || []) {
      if (!st.due || st.waiting || st.status === "done" || st.status === "skipped") continue;
      const i = slot(st.due);
      if (i >= 0) weeks[i].items.push({ date: st.due, kind: "step", id: r.id, title: r.title, owner: st.owner, label: st.label, late: st.due < today });
    }
  }
  for (const w of weeks) w.items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind === b.kind ? 0 : a.kind === "release" ? -1 : 1));
  return weeks;
}
/* the same weeks as plain lines, for the bots */
export function sixWeekLines(weeks) {
  return weeks.map((w) => ({ week: w.label, lines: w.items.length ? w.items.map((x) => x.kind === "release"
    ? `${dayWords(x.date)} · ${x.title} comes out${x.draft ? " (draft: not sent to the team yet)" : ""}`
    : `${dayWords(x.date)} · ${x.owner} · ${x.label} · ${x.title}${x.late ? " · LATE" : ""}`) : ["nothing due"] }));
}

/* ---------- pre-flight checks (A6, 17 Nov 2026, Forge, Drop, Verse: "artist names vs the store spelling
   ("Basdcandal"), ad links = badscandal.com/<song>, cover size on upload, WAV/artwork specs") ----------
   Facts the team checks before anything reaches the stores or the ads. Nothing is refused here: they show on the
   release (releaseView().preflight, the card, releases / release_pack) and on demand (the preflight tool). */
export const ARTIST = "badscandal";
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); /* swapped letters */
  }
  return d[a.length][b.length];
}
/* the artist's name as the stores need it: one word. Capitalisation does not matter (Luke, 18 Nov 2026).
   A split "Bad Scandal" and a misspelling still do. artistNotes() is the soft case note, never a failure. */
export const SPOTIFY_ARTIST_ID = "29kaubgb6Esvwu0idVndGy";
export function artistProblems(text) {
  const s = String(text == null ? "" : text), out = [];
  const words = [...s.matchAll(/[A-Za-zÀ-ÿ]+/g)].map((m) => ({ w: m[0], i: m.index }));
  for (let k = 0; k < words.length; k++) {
    const one = words[k], two = words[k + 1];
    if (two && /^[\s\-_.]+$/.test(s.slice(one.i + one.w.length, two.i)) && (one.w + two.w).toLowerCase() === ARTIST) {
      out.push(`“${s.slice(one.i, two.i + two.w.length)}”: the stores need “badscandal”, one word.`); k++; continue;
    }
    const lw = one.w.toLowerCase();
    if (lw === ARTIST) continue;
    if (lw.length >= 8 && lw.length <= 12 && editDistance(lw, ARTIST) <= 2) out.push(`“${one.w}” looks like a misspelling: the stores need “badscandal”.`);
  }
  return out;
}
export function artistNotes(text) {
  const s = String(text == null ? "" : text), out = [];
  for (const m of s.matchAll(/[A-Za-zÀ-ÿ]+/g)) {
    if (m[0].toLowerCase() === ARTIST && m[0] !== ARTIST) out.push(`“${m[0]}” is fine: capitalisation does not matter. The stores’ word is badscandal.`);
  }
  return out;
}
/* an ad (or song page) link: https://badscandal.com/<the song>, where the Meta pixel and HQ's Pages count it */
export function adLinkProblem(link, slug = "", own = "") {
  const raw = String(link == null ? "" : link).trim();
  let u;
  try { u = new URL(raw); } catch { return "That is not a link: use https://badscandal.com/<song>."; }
  if (u.protocol !== "https:") return "Use the https link: https://badscandal.com/<song>.";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (/(^|\.)(ffm\.to|feature\.fm)$/.test(host) || host === "music.badscandal.com") return "Feature.fm is cancelled: ads and links go to https://badscandal.com/<song>.";
  if (host !== "badscandal.com") return `Ads should send people to badscandal.com/<song> (the Meta pixel and HQ's Pages count them there), not ${host}.`;
  const p = u.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "").toLowerCase();
  if (!p) return "That is the home page: ads go to the song's own page, badscandal.com/<song>.";
  if (!SONGS.some((x) => x.slug === p) && p !== own) return `There is no song page at badscandal.com/${p} (yet): check the address, or ask Webmaster for the page first.`;
  if (slug && p !== slug) return `This link goes to /${p}, not this song's page /${slug}.`;
  return "";
}
/* A release-day Spotify track link (preflight mode "track", song_page kind track). An ad link stays
   badscandal.com/<song>. ?si= is flagged: the clean link is the one to store (18 Nov 2026 night test). */
/* v18, 21 Nov 2026 (Webmaster): one wording for ?si= everywhere */
export const SI_REMOVED = "?si= is removed for you.";
export function spotifyTrackProblem(link) {
  const raw = String(link == null ? "" : link).trim();
  let u;
  try { u = new URL(raw); } catch { return { problem: "That is not a Spotify track link. Use https://open.spotify.com/track/<id>. ?si= is removed for you.", clean: "", si: false }; }
  if (u.protocol !== "https:") return { problem: "Use the https Spotify link: https://open.spotify.com/track/<id>.", clean: "", si: false };
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const id = (u.pathname.match(/^\/track\/([A-Za-z0-9]+)/) || [])[1] || "";
  if (host !== "open.spotify.com" || !id) return { problem: "A release-day track link is https://open.spotify.com/track/<id>. ?si= is removed for you.", clean: "", si: false };
  const si = u.searchParams.has("si") || /[?&]si=/.test(raw);
  return { problem: "", clean: `https://open.spotify.com/track/${id}`, si };
}
const ARTIST_FIELDS = ["primary", "featuring", "producers", "split", "copyright"];
const extOf = (link) => { try { return ((/\.([a-z0-9]{2,5})$/i.exec(new URL(String(link)).pathname) || [])[1] || "").toLowerCase(); } catch { return ""; } };
export function preflightOf(r) {
  const pack = (r && r.pack) || {}, out = [];
  const short = (k) => (FIELD[k] ? FIELD[k].short : k);
  for (const k of ARTIST_FIELDS) for (const t of artistProblems(pack[k])) out.push({ field: k, text: `${short(k)}: ${t}` });
  /* Primary artist is Badscandal and matches the Spotify artist. Featured is a flag, never a failure
     and never moved (18 Nov 2026). An empty Primary is not a pass: the tool says it could not be checked. */
  const primary = String(pack.primary || ""), feat = String(pack.featuring || "");
  if (/badscandal/i.test(feat) && !/badscandal/i.test(primary)) out.push({ field: "primary", warn: true, text: "Primary artist: Badscandal is under Featured, not Primary. Flagged only: move it if the release says Badscandal is the primary artist." });
  else if (filled(primary) && !/badscandal/i.test(primary) && !artistProblems(primary).length) out.push({ field: "primary", text: `Primary artist should be Badscandal (Spotify artist ${SPOTIFY_ARTIST_ID}).` });
  const blob = [primary, feat, pack.spotifyArtist, pack.artist].filter(Boolean).join(" ");
  if (/open\.spotify\.com\/artist\//i.test(blob) && !blob.includes(SPOTIFY_ARTIST_ID)) out.push({ field: "primary", text: `The artist link is not Spotify artist ${SPOTIFY_ARTIST_ID}.` });
  const wext = filled(pack.wav) ? extOf(pack.wav) : "";
  if (["mp3", "m4a", "aac", "ogg", "opus"].includes(wext)) out.push({ field: "wav", text: `${short("wav")}: the master must be a WAV (the stores' quality), not an .${wext}.` });
  const aext = filled(pack.artwork) ? extOf(pack.artwork) : "";
  if (["webp", "gif", "heic", "bmp", "tif", "tiff", "svg"].includes(aext)) out.push({ field: "artwork", text: `${short("artwork")}: must be a JPG or PNG, 3000 x 3000, not a .${aext}.` });
  if (filled(pack.wav) && pack.wav === pack.artwork && pack.artwork === pack.folder) out.push({ field: "wav", warn: true, text: "Flagged only: Master WAV, artwork and folder are the same link. That is one folder, not the three files." });
  /* L8: a Canvas link whose file type is known and isn't one Spotify takes (a link with no file type says nothing) */
  const cext = filled(pack.canvas) ? extOf(pack.canvas) : "";
  if (cext) for (const t of assetProblems("canvas", { format: cext })) out.push({ field: "canvas", text: `${short("canvas")}: ${t.replace(/^Spotify Canvas must/, "must")}` });
  const own = r && r.id ? r.id : "";
  if (filled(pack.page)) { const pr = adLinkProblem(pack.page, "", own); if (pr) out.push({ field: "page", text: `${short("page")}: ${pr}` }); }
  for (const l of String(pack.adplan || "").match(/https?:\/\/[^\s"'<>)]+/g) || []) { const pr = adLinkProblem(l.replace(/[.,;]+$/, ""), "", own); if (pr) out.push({ field: "adplan", text: `${short("adplan")}: ${pr}` }); }
  return out;
}
/* a cover: one rule everywhere, a square 3000 x 3000 (v18, 21 Nov 2026: song_page said 1000 px, preflight and the pack 3000) */
export function coverWarnings(w, h) {
  if (w == null || h == null) return [];
  if (w !== h) return [`The picture is ${w} x ${h}: not square. A cover is a square 3000 x 3000.`];
  if (w < 3000) return [`${w} x ${h} is too small: a cover is a square 3000 x 3000.`];
  return [];
}

/* ---------- the asset checker (L8, 17 Nov 2026, Atlas via Nova: "cover, Canvas and banner vs each platform's
   rules") ----------
   Each platform's published rule, checked against what a bot can read off the file (width, height, seconds,
   file type, size). Anything not given is not checked; nothing is refused, the preflight tool lists the problems.
   ratio = width / height, with 2% slack; min = the smallest width and height; mb = the largest file. */
export const ASSETS = {
  cover: { label: "Cover", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [3000, 3000], mb: null,
    rule: "RouteNote and the stores: a square JPG or PNG, at least 3000 x 3000." },
  canvas: { label: "Spotify Canvas", formats: ["mp4", "jpg", "jpeg"], ratio: 9 / 16, ratioWords: "9:16", minHeight: 720, maxHeight: 1080, seconds: [3, 8], mb: null,
    rule: "Spotify Canvas: an MP4 (or a JPG), 9:16 portrait, 720 to 1080 px tall, 3 to 8 seconds. House rule, stricter than Spotify: no text, logos or links." },
  spotify_header: { label: "Spotify header", formats: ["jpg", "jpeg", "png", "gif"], ratio: null, min: [2660, 1140], mb: 20,
    rule: "Spotify for Artists header image: a JPG, PNG or GIF, at least 2660 x 1140, 20 MB at most. No text, advertising or busy backgrounds. Faces stay in the middle (it is cropped on phones)." },
  youtube_banner: { label: "YouTube banner", formats: ["jpg", "jpeg", "png"], ratio: 16 / 9, ratioWords: "16:9", min: [2048, 1152], recommended: [2560, 1440], mb: 6,
    rule: "YouTube channel banner: a JPG or PNG, 16:9, min 2048x1152, 2560x1440 recommended. Keep text inside the safe area, about 1546 x 423, with no borders. 6 MB at most." },
  /* L12 (18 Nov 2026): profile photos and banners whose platforms publish a size. A platform with no
     published size is not given a kind here: the Profiles list says "Rule not set" instead. */
  spotify_avatar: { label: "Spotify profile photo", formats: ["jpg", "jpeg", "png", "gif"], min: [750, 750], mb: 20,
    rule: "Spotify profile photo (avatar): a JPG, PNG or GIF, at least 750 x 750, 20 MB at most (Spotify's artist image guidelines)." },
  youtube_photo: { label: "YouTube profile photo", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", recommended: [800, 800], mb: 15,
    rule: "YouTube profile photo: a JPG or PNG, square. 800 x 800 is recommended, not a minimum. 15 MB at most. YouTube shows it as a circle." },
  apple_image: { label: "Apple Music artist image", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [800, 800], mb: null,
    rule: "Apple Music artist image: a square JPG or PNG, at least 800 x 800; 2400 x 2400 or larger is preferred. The same image can show on Shazam (Apple's artist image guidelines)." },
  x_photo: { label: "X profile photo", formats: ["jpg", "jpeg", "png", "gif"], ratio: 1, ratioWords: "square", min: [400, 400], mb: 2,
    rule: "X profile photo: a JPG, PNG or GIF, square, at least 400 x 400 (X's recommended size), 2 MB at most. It is shown as a circle." },
  x_header: { label: "X header", formats: ["jpg", "jpeg", "png", "gif"], ratio: 3, ratioWords: "3:1", min: [1500, 500], mb: null,
    rule: "X header: a JPG, PNG or GIF, 3:1, at least 1500 x 500 (X's recommended size). About 60 px at the top and bottom can be cropped." },
  soundcloud_photo: { label: "SoundCloud profile image", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [800, 800], mb: 2,
    rule: "SoundCloud profile image: a square JPG or PNG, at least 800 x 800, 2 MB at most. It is shown as a circle (SoundCloud Help Center)." },
  soundcloud_header: { label: "SoundCloud header", formats: ["jpg", "jpeg", "png"], min: [2480, 520], mb: 2,
    rule: "SoundCloud header: a JPG or PNG, at least 2480 x 520, 2 MB at most. Text in it gets cropped on small screens (SoundCloud Help Center)." },
  facebook_photo: { label: "Facebook profile photo", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [320, 320], mb: null,
    rule: "Facebook Page profile photo: a JPG or PNG, square, at least 320 x 320 (Facebook's size for best quality). It is cropped to a circle." },
  facebook_cover: { label: "Facebook cover", formats: ["jpg", "jpeg", "png"], min: [400, 150], mb: null,
    rule: "Facebook Page cover: a JPG or PNG, at least 400 x 150. 851 x 315 JPG loads fastest. It is cropped differently on a computer and a phone, and the profile photo covers the left side (Facebook Help Center)." },
  amazon_photo: { label: "Amazon Music profile image", formats: ["jpg", "jpeg", "png"], min: [500, 500], mb: 15,
    rule: "Amazon Music profile image: a JPG or PNG, at least 500 x 500, 15 MB at most (Amazon Music for Artists)." },
  amazon_background: { label: "Amazon Music background", formats: ["jpg", "jpeg", "png"], min: [1920, 1440], mb: 15,
    rule: "Amazon Music background: a JPG or PNG, at least 1920 x 1440, 15 MB at most. Keep the face in the upper part, near the middle (Amazon Music for Artists)." },
  /* 18 Nov 2026: the three that said "Rule not set", filled from what each platform actually publishes,
     plus TIDAL. Where a help page gives no pixel size, the rule says so. */
  instagram_photo: { label: "Instagram profile photo", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [320, 320], mb: null,
    rule: "Instagram's help centre does not publish a pixel size. We prepare a square JPG or PNG, 320 x 320 (the size the photo is stored at), scaled down, never up. It is shown as a circle. Luke uploads this one." },
  tiktok_photo: { label: "TikTok profile photo", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [20, 20], recommended: [720, 720], mb: null,
    rule: "TikTok's help only says the profile photo must be at least 20 x 20. We prepare a square JPG or PNG, 720 x 720 (our file, scaled down, never up). It is shown as a circle." },
  deezer_photo: { label: "Deezer profile photo", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [1200, 1200], mb: 9,
    rule: "Deezer's own artist-page guide does not list pixels. Distributor upload forms (Ditto, ONErpm) ask for a square JPG or PNG, at least 1200 x 1200, 9 MB at most. It is cropped to a circle." },
  tidal_photo: { label: "TIDAL artist image", formats: ["jpg", "jpeg", "png"], ratio: 1, ratioWords: "square", min: [1500, 1500], mb: 10,
    rule: "TIDAL artist image: a square JPG, 1500 x 1500, under 10 MB. It is cropped to a square and shown as a circle (TIDAL Artist Home)." },
};
const FORMAT_WORDS = { cover: "a JPG or PNG", canvas: "an MP4 or JPG", spotify_header: "a JPG, PNG or GIF", youtube_banner: "a JPG or PNG" };
/* a file-type sentence for a kind added after the four above (L12). The original four keep FORMAT_WORDS. */
function formatWords(kind, a) {
  if (FORMAT_WORDS[kind]) return FORMAT_WORDS[kind];
  const name = { jpg: "JPG", jpeg: "JPG", png: "PNG", gif: "GIF", bmp: "BMP", mp4: "MP4" };
  const seen = [];
  for (const f of a.formats || []) { const w = name[f] || String(f).toUpperCase(); if (!seen.includes(w)) seen.push(w); }
  if (seen.length <= 1) return "a " + (seen[0] || "file");
  if (seen.length === 2) return "a " + seen[0] + " or " + seen[1];
  return "a " + seen.slice(0, -1).join(", ") + " or " + seen[seen.length - 1];
}
export function assetProblems(kind, o = {}) {
  const a = Object.prototype.hasOwnProperty.call(ASSETS, kind) ? ASSETS[kind] : null;
  if (!a) fail("asset must be one of: " + Object.keys(ASSETS).join(", ") + ".");
  const num = (v) => (v == null || v === "" ? null : Number(v));
  const w = num(o.width), h = num(o.height), sec = num(o.seconds), mb = num(o.mb);
  const fmt = String(o.format == null ? "" : o.format).trim().toLowerCase().replace(/^\./, "");
  const out = fmt && !a.formats.includes(fmt) ? [`${a.label} must be ${formatWords(kind, a)}, not a .${fmt}.`] : [];
  if (kind === "cover") return [...(w != null && h != null ? coverWarnings(w, h) : []), ...out]; /* A6's wording, kept */
  if (w != null && h != null && a.ratio && Math.abs(w / h - a.ratio) / a.ratio > 0.02) out.push(`${w} x ${h} is not ${a.ratioWords}: ${a.label} needs ${a.ratioWords}.`);
  if (a.min && w != null && h != null && (w < a.min[0] || h < a.min[1])) out.push(`${w} x ${h} is too small: ${a.label} needs at least ${a.min[0]} x ${a.min[1]}.`);
  if (a.minHeight && h != null && h < a.minHeight) out.push(`${h} px tall is too small: ${a.label} needs at least ${a.minHeight} px tall.`);
  if (a.maxHeight && h != null && h > a.maxHeight) out.push(`${h} px tall is too tall: ${a.label} is ${a.minHeight || 720} to ${a.maxHeight} px tall.`);
  if (a.seconds && sec != null && (sec < a.seconds[0] || sec > a.seconds[1])) out.push(`${sec} seconds: ${a.label} must be ${a.seconds[0]} to ${a.seconds[1]} seconds.`);
  if (a.mb && mb != null && mb > a.mb) out.push(`${mb} MB: ${a.label} is ${a.mb} MB at most.`);
  return out;
}
/* recommended sizes are a note, never a failure (YouTube photo and banner, 18 Nov 2026) */
export function assetNotes(kind, o = {}) {
  const a = Object.prototype.hasOwnProperty.call(ASSETS, kind) ? ASSETS[kind] : null;
  if (!a || !a.recommended) return [];
  const w = o.width == null || o.width === "" ? null : Number(o.width), h = o.height == null || o.height === "" ? null : Number(o.height);
  if (w == null || h == null || !(w < a.recommended[0] || h < a.recommended[1])) return [];
  if (a.min) return [`${w} x ${h} meets the minimum (${a.min[0]} x ${a.min[1]}). ${a.recommended[0]} x ${a.recommended[1]} is recommended.`];
  return [`${w} x ${h}: ${a.recommended[0]} x ${a.recommended[1]} is recommended, not a minimum.`];
}

/* ---------- profiles (L12, 18 Nov 2026) ----------
   One list of the profile photo and the banner (header, cover, wallpaper) on every official platform.
   The desk RECORDS what is live, and asks Luke "Yes, correct" before a new image. HQ never logs in and
   never changes a platform: after yes, the owner uploads it by hand and then records it.
   asset "" = no published size rule: the list says "Rule not set" and a proposal is not size-checked.
   X has no owner yet. Instagram is Luke's to upload. Deezer, TikTok and Instagram now have a prepare size
   (18 Nov 2026): TikTok's published minimum is still 20 px; 720 is the file we make. */
const PROF_KEY = "profiles.json";
export const PROFILE_SLOTS = [
  { id: "facebook-photo", platformId: "facebook", platform: "Facebook Page", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "Steve", asset: "facebook_photo" },
  { id: "facebook-cover", platformId: "facebook", platform: "Facebook Page", kind: "Cover", words: ["cover", "banner"], owner: "Steve", asset: "facebook_cover" },
  { id: "instagram-photo", platformId: "instagram", platform: "Instagram", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "Luke", asset: "instagram_photo" },
  { id: "youtube-photo", platformId: "youtube", platform: "YouTube", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "Laura", asset: "youtube_photo" },
  { id: "youtube-banner", platformId: "youtube", platform: "YouTube", kind: "Banner", words: ["banner"], owner: "Laura", asset: "youtube_banner" },
  { id: "spotify-photo", platformId: "spotify", platform: "Spotify", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "Atlas", asset: "spotify_avatar" },
  { id: "spotify-header", platformId: "spotify", platform: "Spotify", kind: "Header", words: ["header", "banner"], owner: "Atlas", asset: "spotify_header" },
  { id: "apple-image", platformId: "apple", platform: "Apple Music", kind: "Artist image", words: ["image", "hero", "artist", "profile", "photo", "avatar"], owner: "Atlas", asset: "apple_image" },
  { id: "tiktok-photo", platformId: "tiktok", platform: "TikTok", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "Kevin", asset: "tiktok_photo" },
  { id: "x-photo", platformId: "x", platform: "X", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "", asset: "x_photo" },
  { id: "x-header", platformId: "x", platform: "X", kind: "Header", words: ["header", "banner"], owner: "", asset: "x_header" },
  { id: "soundcloud-photo", platformId: "soundcloud", platform: "SoundCloud", kind: "Profile image", words: ["profile", "photo", "avatar", "picture", "image"], owner: "Atlas", asset: "soundcloud_photo" },
  { id: "soundcloud-header", platformId: "soundcloud", platform: "SoundCloud", kind: "Header", words: ["header", "banner"], owner: "Atlas", asset: "soundcloud_header" },
  { id: "deezer-photo", platformId: "deezer", platform: "Deezer", kind: "Profile photo", words: ["profile", "photo", "avatar", "picture"], owner: "Atlas", asset: "deezer_photo" },
  { id: "amazon-photo", platformId: "amazon", platform: "Amazon Music", kind: "Profile image", words: ["profile", "photo", "avatar", "picture", "image"], owner: "Atlas", asset: "amazon_photo" },
  { id: "amazon-background", platformId: "amazon", platform: "Amazon Music", kind: "Background", words: ["background", "banner"], owner: "Atlas", asset: "amazon_background" },
  { id: "tidal-photo", platformId: "tidal", platform: "TIDAL", kind: "Artist image", words: ["profile", "photo", "avatar", "picture", "image", "artist"], owner: "Atlas", asset: "tidal_photo" },
];
const profileRule = (slot) => (slot.asset && ASSETS[slot.asset] ? ASSETS[slot.asset].rule : "Rule not set");
/* the file we prepare for each slot. recommended wins over the minimum (YouTube banner is 2560, not 2048).
   Facebook's cover has no recommended size: 851 x 315 is the file that loads fastest, prepare-only. */
const PROFILE_PREPARE = { facebook_cover: [851, 315] };
export function profileGroup(slot) {
  return /banner|header|cover|background/i.test(String(slot && slot.kind || "")) ? "banner" : "photo";
}
export function profileSpec(slot) {
  const a = slot && slot.asset && ASSETS[slot.asset] ? ASSETS[slot.asset] : null;
  const group = profileGroup(slot);
  const base = { id: slot.id, platform: slot.platform, kind: slot.kind, owner: slot.owner || "", group, circle: group === "photo", asset: slot.asset || "" };
  if (!a) return { ...base, rule: "Rule not set", formats: [], exact: null, ratio: null, ratioWords: "", mb: null };
  const exact = PROFILE_PREPARE[slot.asset] || a.recommended || a.min || null;
  const ratio = exact ? exact[0] / exact[1] : (a.ratio || null);
  return { ...base, rule: a.rule, formats: a.formats.slice(), exact, ratio, ratioWords: a.ratioWords || (exact ? exact[0] + " x " + exact[1] : ""), mb: a.mb || null };
}
/* fit = the master already has this shape and is at least the prepare size, so it can be scaled down.
   A smaller master is not scaled up. A different shape is not cropped. */
export function profilePlan(w, h, spec) {
  if (!spec || !spec.exact) return { fit: false, status: "waiting", problem: "", alsoSmall: false, out: null, reason: "No size to prepare." };
  const ew = spec.exact[0], eh = spec.exact[1], ratio = ew / eh;
  const ratioOk = w > 0 && h > 0 && Math.abs(w / h - ratio) / ratio <= 0.02;
  const out = [ew, eh];
  if (!ratioOk) {
    const alsoSmall = w < ew && h < eh;
    return { fit: false, status: "rework", problem: "ratio", alsoSmall, out, reason: `The master is ${w} x ${h}. ${spec.platform} needs ${ew} x ${eh}. The shape does not match, so nothing was cropped.` };
  }
  if (w < ew || h < eh) return { fit: false, status: "rework", problem: "small", alsoSmall: true, out, reason: `The master is ${w} x ${h}. ${spec.platform} needs ${ew} x ${eh}. It was not scaled up.` };
  return { fit: true, status: "ready", problem: "", alsoSmall: false, out, reason: "" };
}
function masterDoc(doc, group) {
  const m = doc && doc.masters && doc.masters[group];
  return m && m.w && m.h ? m : null;
}
function slotPicture(doc, slot) {
  const spec = profileSpec(slot);
  const master = masterDoc(doc, spec.group);
  const plan = master ? profilePlan(master.w, master.h, spec) : { fit: false, problem: "", reason: "" };
  const ver = doc && doc.versions && doc.versions[slot.id] && doc.versions[slot.id].w ? doc.versions[slot.id] : null;
  const up = doc && doc.uploaded && doc.uploaded[slot.id] && doc.uploaded[slot.id].link ? doc.uploaded[slot.id] : null;
  const rej = doc && doc.rejected && doc.rejected[slot.id] && doc.rejected[slot.id].note ? doc.rejected[slot.id] : null;
  const job = (Array.isArray(doc && doc.jobs) ? doc.jobs : []).find((j) => j && j.slot === slot.id && j.status === "open") || null;
  const rejAfter = (row) => rej && (!row || String(rej.at || "") >= String(row.at || ""));
  let status = "waiting", statusLine = "Waiting";
  if (up && !rejAfter(up)) { status = "uploaded"; statusLine = "Live"; }
  else if (ver && !rejAfter(ver)) { status = "ready"; statusLine = "Ready · " + ver.w + " x " + ver.h; }
  else if (rej) { status = "rework"; statusLine = "Needs rework · the platform rejected it"; }
  else if (plan.problem === "small") { status = "rework"; statusLine = "Needs rework · the master is too small"; }
  else if (job || plan.problem === "ratio") { status = "rework"; statusLine = "Needs rework"; }
  else if (plan.fit) { status = "waiting"; statusLine = "Waiting · the sized copy is not stored yet"; }
  const preview = ver && status === "ready" ? "/api/staff/profile-file/slot-" + slot.id : (master ? "/api/staff/profile-file/master-" + spec.group : "");
  const px = spec.exact ? spec.exact[0] + " x " + spec.exact[1] : "";
  const ratioBit = spec.ratioWords && spec.ratioWords !== px ? spec.ratioWords : "";
  const sizeLine = px ? (ratioBit ? px + " · " + ratioBit : px) : spec.rule;
  return { status, statusLine, sizeLine, preview, circle: spec.circle, exact: spec.exact, fit: !!plan.fit, group: spec.group, detail: plan.reason || (rej ? rej.note : "") };
}
/* 24 Nov 2026, Luke: "the bots ... should be checking my profiles for each platform and making sure that's my
   profile photo after i submit a new upload". A bot's check of the REAL public profile (profile_uploaded result):
   live (it shows Luke's current upload), not_mine (another image), login (could not log in), failed (the upload
   did not work). The latest check per image decides the ring on the page; a ready copy on HQ alone is not green.
   The old "rejected" record counts as a failed check. fresh = made after Luke's current master of that group. */
export const PROFILE_RESULTS = ["live", "not_mine", "login", "failed"];
/* the public profile pages we know; any other platform shows a link once a bot records one (page) */
const PROFILE_PAGES = {
  spotify: "https://open.spotify.com/artist/29kaubgb6Esvwu0idVndGy",
  instagram: "https://www.instagram.com/badscandal",
  tiktok: "https://www.tiktok.com/@badscandal",
  youtube: "https://www.youtube.com/badscandal",
  soundcloud: "https://soundcloud.com/badscandal",
};
export function profileCheck(doc, slot) {
  const raw = doc && doc.checks && doc.checks[slot.id] && typeof doc.checks[slot.id] === "object" ? doc.checks[slot.id] : null;
  const c = raw && PROFILE_RESULTS.includes(raw.result) ? raw : null;
  const rej = doc && doc.rejected && doc.rejected[slot.id] && doc.rejected[slot.id].note ? doc.rejected[slot.id] : null;
  let check = c ? { result: c.result, note: c.note || "", by: c.by || "", at: c.at || "", page: c.page || "", shot: !!c.shot, rejected: false } : null;
  if (rej && (!check || String(rej.at || "") > String(check.at || ""))) check = { result: "failed", note: rej.note, by: rej.by || "", at: rej.at || "", page: "", shot: false, rejected: true };
  const master = masterDoc(doc, profileGroup(slot));
  const fresh = !!(check && master && master.at && String(check.at || "") >= String(master.at));
  const r = doc && doc.retry && doc.retry[slot.id] && doc.retry[slot.id].at ? doc.retry[slot.id] : null;
  const retryAt = r && (!check || String(r.at) > String(check.at || "")) ? r.at : "";
  return { check, fresh, master, has: !!(master && check && check.result === "live" && fresh), retryAt };
}
function profilePlatforms(q) {
  const want = fold(q);
  if (!want) return [];
  return PROFILE_SLOTS.filter((s) => { const name = fold(s.platform); return name === want || name.split(" ")[0] === want; });
}
function pickProfile(platform, image) {
  const slots = profilePlatforms(platform);
  if (!slots.length) fail(`There is no profile for "${clean(platform, 40)}". The platforms are: ${[...new Set(PROFILE_SLOTS.map((s) => s.platform))].join(", ")}.`);
  const want = fold(image);
  if (!want) {
    if (slots.length === 1) return slots[0];
    fail(`${slots[0].platform} has more than one image. Say which in image: ${slots.map((s) => s.kind.toLowerCase()).join(", ")}.`);
  }
  const hit = slots.filter((s) => s.id === want || fold(s.kind) === want || (s.words || []).includes(want));
  if (hit.length === 1) return hit[0];
  if (!hit.length) fail(`${slots[0].platform} has no image called "${clean(image, 40)}". Say one of: ${slots.map((s) => s.kind.toLowerCase()).join(", ")}.`);
  fail(`"${clean(image, 40)}" matches more than one ${slots[0].platform} image: ${hit.map((s) => s.kind.toLowerCase()).join(", ")}. Say which.`);
}
function profileMay(by, slot) {
  if (by === "Luke" || by === "Claude" || by === "Nova" || (slot.owner && by === slot.owner)) return;
  if (!slot.owner) fail(`${slot.platform} has no owner yet. Luke uploads it himself. Tell him, or ask Nova. Nothing was saved.`, "not_allowed");
  fail(`${slot.platform}'s ${slot.kind.toLowerCase()} is ${slot.owner}'s. Tell ${slot.owner}. Nothing was saved.`, "not_allowed");
}
function profileNum(v, name) {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(v);
  if (!(n > 0) || !Number.isFinite(n)) fail(`${name} must be a number above 0, as the file shows it. Nothing was asked.`);
  return n;
}
export async function getProfiles(store) {
  const { data } = await readDoc(store, PROF_KEY, {});
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}
function profileSlotOf(doc, id) {
  const slots = doc && doc.slots && typeof doc.slots === "object" && !Array.isArray(doc.slots) ? doc.slots : {};
  const s = slots[id];
  return s && typeof s === "object" ? s : {};
}
async function writeProfile(store, id, fn) {
  return mutate(store, PROF_KEY, {}, (doc) => {
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
      const fresh = { slots: {} }, next = fn({});
      if (!next) return { skip: true, value: null };
      fresh.slots[id] = next;
      return { replace: fresh, value: next };
    }
    doc.slots = doc.slots && typeof doc.slots === "object" && !Array.isArray(doc.slots) ? doc.slots : {};
    const cur = doc.slots[id] && typeof doc.slots[id] === "object" ? doc.slots[id] : {};
    const next = fn(cur);
    if (!next) return { skip: true, value: cur };
    doc.slots[id] = next;
    return { value: next };
  });
}
/* the list HQ and the profiles tool show. messages = the board, so an open "Yes, correct" shows as waiting. */
export function profilesView(doc, messages, platform) {
  const platforms = [];
  for (const s of PROFILE_SLOTS) {
    let p = platforms.find((x) => x.id === s.platformId);
    if (!p) { p = { id: s.platformId, platform: s.platform, owner: s.owner || "", slots: [] }; platforms.push(p); }
    const stored = profileSlotOf(doc, s.id);
    const current = stored.current && stored.current.link ? { link: stored.current.link, changed: stored.current.changed || "", by: stored.current.by || "" } : null;
    const approvedRaw = stored.approved && stored.approved.link ? stored.approved : null;
    const approved = approvedRaw && (!current || current.link !== approvedRaw.link) ? { link: approvedRaw.link, by: approvedRaw.by || "", at: approvedRaw.at || "" } : null;
    const wait = (messages || []).filter((m) => m && m.proposal && m.proposal.action === "profile" && m.proposal.slot === s.id && isOpen(m))
      .sort((a, b) => (a.at < b.at ? 1 : -1))[0] || null;
    const pic = slotPicture(doc, s);
    const chk = profileCheck(doc, s);
    const job = (Array.isArray(doc && doc.jobs) ? doc.jobs : []).some((j) => j && j.slot === s.id && j.status === "open");
    const check = chk.check ? { result: chk.check.result, note: chk.check.note, by: chk.check.by, at: chk.check.at, page: chk.check.page,
      shot: chk.check.shot ? "/api/staff/profile-file/shot-" + s.id : "", fresh: chk.fresh, ...(chk.check.rejected ? { rejected: true } : {}) } : null;
    if (check && check.page && (!p.pageAt || check.at > p.pageAt)) { p.page = check.page; p.pageAt = check.at; }
    p.slots.push({ id: s.id, kind: s.kind, asset: s.asset || "", rule: profileRule(s), current, approved,
      waiting: wait ? { id: wait.id, link: wait.proposal.link || "", by: wait.from || "" } : null,
      status: pic.status, statusLine: pic.statusLine, sizeLine: pic.sizeLine, preview: pic.preview, circle: pic.circle, exact: pic.exact, fit: pic.fit, group: pic.group, detail: pic.detail,
      check, retryAt: chk.retryAt, job });
  }
  for (const p of platforms) { p.page = p.page || PROFILE_PAGES[p.id] || ""; delete p.pageAt; }
  const want = fold(platform);
  const shown = want ? platforms.filter((p) => fold(p.platform) === want || fold(p.platform).split(" ")[0] === want || p.id === want) : platforms;
  const masterLine = (group) => { const m = masterDoc(doc, group); return m ? { w: m.w, h: m.h, at: m.at || "", line: "Saved · " + m.w + " x " + m.h } : null; };
  return { note: "New images need Luke's yes. The owner uploads them by hand, checks the public profile and records it here. HQ never logs in.",
    masters: { photo: masterLine("photo"), banner: masterLine("banner") }, platforms: shown };
}
export async function recordProfile(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  const slot = pickProfile(a.platform, a.image);
  profileMay(by, slot);
  const link = httpsLink(a.link);
  if (!link) fail("link must be an https link to the image. Nothing was saved.");
  noSecrets(link);
  const changedRaw = clean(a.changed || a.changed_on, 20);
  const changed = low(changedRaw) === "unknown" ? "unknown" : changedRaw;
  if (changed !== "unknown" && !isDay(changed)) fail("changed must be the day the image last changed, YYYY-MM-DD, or \"unknown\" when the day is not shown. Nothing was saved.");
  if (changed !== "unknown" && changed > spDay(now)) fail(`${dayWords(changed)} is in the future. changed is the day the image last changed, not a day still to come. Nothing was saved.`);
  const at = new Date(now).toISOString();
  let already = false;
  await writeProfile(store, slot.id, (cur) => {
    const prev = cur.current || null;
    if (prev && prev.link === link && prev.changed === changed) { already = true; return null; }
    const next = { ...cur, current: { link, changed, by, at } };
    if (next.approved && next.approved.link === link) delete next.approved;
    return next;
  });
  return { saved: true, already, platform: slot.platform, image: slot.kind, link, changed,
    note: already ? "Already recorded. Nothing new. HQ did not change the platform." : "Recorded as the image that is live now. HQ did not change the platform." };
}
export async function proposeProfile(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  const slot = pickProfile(a.platform, a.image);
  profileMay(by, slot);
  const link = httpsLink(a.link);
  if (!link) fail("link must be an https link to the new image. Nothing was asked.");
  noSecrets(link);
  const why = cleanText(a.why, 300);
  if (why) noSecrets(why);
  const doc = await getProfiles(store);
  const saved = profileSlotOf(doc, slot.id);
  const current = saved.current && saved.current.link ? saved.current : null;
  const approved = saved.approved && saved.approved.link && (!current || saved.approved.link !== current.link) ? saved.approved.link : "";
  if (approved) fail(approved === link
    ? `Luke already said yes to that image. ${slot.owner || "Luke"} uploads it by hand, then record it with profiles. Nothing was asked.`
    : `Luke already said yes to a new ${slot.platform} ${slot.kind.toLowerCase()} that is not recorded as live yet. Upload that one and record it before asking about another. Nothing was asked.`);
  if (current && current.link === link) fail(`That link is already the current ${slot.platform} ${slot.kind.toLowerCase()}${current.changed ? ` (changed ${dayWords(current.changed)})` : ""}. Nothing was asked.`);
  const asset = slot.asset && ASSETS[slot.asset] ? ASSETS[slot.asset] : null;
  let checked = "Rule not set: the size was not checked.";
  if (asset) {
    const got = { width: profileNum(a.width, "width"), height: profileNum(a.height, "height"), format: String(a.format == null ? "" : a.format).trim(), size_mb: profileNum(a.size_mb, "size_mb") };
    const need = ["width", "height", "format"].concat(asset.mb ? ["size_mb"] : []);
    const missing = need.filter((k) => (k === "format" ? !got.format : got[k] == null));
    if (missing.length) fail(`Give ${missing.join(", ")} so it can be checked. The rule: ${asset.rule} Nothing was asked.`);
    const problems = assetProblems(slot.asset, { width: got.width, height: got.height, format: got.format, mb: got.size_mb });
    if (problems.length) fail(`${problems.join(" ")} Fix the image, then propose again. Nothing was asked.`);
    const bits = [`${got.width} x ${got.height}`, got.format.replace(/^\./, "").toLowerCase()];
    if (got.size_mb != null) bits.push(`${got.size_mb} MB`);
    checked = bits.join(", ") + ": nothing to fix";
  }
  const open = (await listMessages(store, now)).find((m) => m.proposal && m.proposal.action === "profile" && m.proposal.slot === slot.id && isOpen(m));
  if (open) fail(`Luke has not answered the last question about the ${slot.platform} ${slot.kind.toLowerCase()} yet (message ${open.id}, from ${open.from}). Wait for his answer. Nothing was asked.`, "exists");
  const rule = profileRule(slot);
  const changes = [
    { label: "Platform", from: "", to: slot.platform },
    { label: "Image", from: "", to: slot.kind },
    { label: "New image", from: current ? current.link : "", to: link },
    { label: "Rule", from: "", to: rule },
    { label: "Checked", from: "", to: checked },
  ];
  const who = slot.owner || "Luke";
  const text = `${by} asks: is this correct? A new ${slot.platform} ${slot.kind.toLowerCase()}. Link: ${link}. Rule: ${rule} ${checked}` +
    (why ? ` Why: ${why}` : "") + ` Nothing changes until you say "Yes, correct". After that, ${who} uploads it by hand. HQ does not log in and does not change ${slot.platform}.`;
  const r = await sendMessage(store, now, roster, { from: by, to: "Luke", needs: "decision", text, ...(slot.owner && slot.owner !== by && !PEOPLE.includes(slot.owner) ? { about: slot.owner } : {}),
    proposal: { action: "profile", slot: slot.id, platform: slot.platform, kind: slot.kind, title: `${slot.platform} ${slot.kind.toLowerCase()}`, link, owner: slot.owner || "", by, changes } });
  return { message: r.message, slot, rule, changes };
}
/* Luke said yes: remember the image. The live one changes only when the owner records the upload. */
export async function approveProfile(store, now, p, asker, msg) {
  const slot = PROFILE_SLOTS.find((s) => s.id === p.slot);
  if (!slot) throw new StaffError("That profile is no longer on the list. Nothing was saved.");
  const link = httpsLink(p.link);
  if (!link) throw new StaffError("The image link is not an https link. Nothing was saved.");
  await writeProfile(store, slot.id, (cur) => ({ ...cur, approved: { link, by: asker, at: new Date(now).toISOString(), msg: clean(msg, 20) } }));
  const who = slot.owner ? `${slot.owner} uploads it by hand, then records it with profiles (the link and the day it changed).` : "No owner yet: Luke uploads it himself, then it is recorded with profiles.";
  return `${slot.platform} ${slot.kind.toLowerCase()}: Luke said yes. ${who} HQ does not log in and does not change the platform.`;
}

/* ---------- recommendations (A3, 17 Nov 2026, Nova: "Luke's decisions inbox with my recommendation on each card") ----------
   { by, option, why, at } on a message waiting on Luke. option = one of the message's options, exactly as listed
   ("" when it has none, or none is picked); why = one or two sentences. The asker gives its own through
   send_message; Nova (or Claude) adds hers with recommend. One per person: a new one replaces that person's. */
export const RECOMMENDERS = ["Nova", "Claude"];
function recommendation(by, now, options, option, why) {
  const w = cleanText(why, 300);
  if (w.length < 2) fail("Say why in recommend (why): one or two sentences.");
  noSecrets(w);
  let opt = "";
  if (option != null && String(option).trim()) {
    if (!(options || []).length) fail("recommend_option only goes with options: say what you recommend in recommend instead.");
    opt = options.find((o) => low(o) === low(option)) || "";
    if (!opt) fail(`recommend_option must be one of the options, exactly as listed: ${options.join(" / ")}.`);
  }
  return { by, option: opt, why: w, at: new Date(now).toISOString() };
}
export async function recommendMessage(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!RECOMMENDERS.includes(by)) fail("Only Nova (or Claude) adds a recommendation to someone else's question. When you ask Luke yourself, put yours in send_message recommend.", "not_allowed");
  const id = clean(a.id, 20), month = monthOfId(id);
  if (!month) fail("message_id must be the id of the message waiting on Luke (it starts with m).");
  return mutate(store, msgKey(month), [], (list) => {
    const p = list.find((x) => x.id === id);
    if (!p) fail("There is no message with that id.", "not_found");
    if (p.to !== "Luke" || !isOpen(p)) fail("That message is not waiting on Luke (it was not sent to him, or it is already handled). Nothing was saved.");
    const opt = a.option != null && String(a.option).trim() ? a.option : "";
    if (opt && !(p.options || []).length) fail("That question has no options: say what you recommend in why.");
    if (opt && !(p.options || []).some((o) => low(o) === low(opt))) fail(`option must be one of the options, exactly as listed: ${(p.options || []).join(" / ")}.`);
    const rec = recommendation(by, now, p.options || [], opt, a.why);
    p.recommendations = (Array.isArray(p.recommendations) ? p.recommendations : []).filter((x) => x.by !== by).concat([rec]);
    return { value: p };
  });
}
export async function resolveMessage(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  const id = clean(a.id, 20), month = monthOfId(id);
  if (!month) fail("id must be a message id (it starts with m)");
  const note = clean(a.note, 240);
  noSecrets(note);
  return mutate(store, msgKey(month), [], (list) => {
    const p = list.find((x) => x.id === id);
    if (!p) fail("There is no message with that id", "not_found");
    if (p.needs === "decision" && by !== "Luke" && p.to === "Luke") fail("Only Luke can settle a decision that is waiting on Luke.", "not_allowed");
    /* Luke may close anything; anyone else only what was sent to them, or what they sent themselves */
    if (by !== "Luke" && p.to !== by && p.from !== by) fail(`That message is waiting on ${p.to}, not on you. Only ${p.to}, ${p.from} or Luke can close it.`, "not_allowed");
    p.resolved = { by, at: new Date(now).toISOString(), note };
    return { value: p };
  });
}
/* newest first: everything from this month and the one before, plus anything STILL OPEN from the
   two months before that (a decision asked on the 30th must not vanish on the 1st of the month after) */
export async function listMessages(store, now, months = 2, openMonths = 2) {
  let m = new Date(now).toISOString().slice(0, 7);
  const keys = [];
  for (let i = 0; i < months + openMonths; i++) { keys.push(msgKey(m)); m = prevMonth(m); }
  const docs = await Promise.all(keys.map((k) => readDoc(store, k, [])));
  return docs.flatMap((d, i) => { const list = Array.isArray(d.data) ? d.data : []; return i < months ? list : list.filter(isOpen); }).sort((a, b) => (a.at < b.at ? 1 : -1));
}
/* ONE message by id, whatever its age (read_messages id, 14 Nov 2026) */
export async function getMessage(store, id) {
  const want = clean(id, 20), month = monthOfId(want);
  if (!month) fail("There is no message with that id. Message ids start with m, as read_messages shows them.", "not_found");
  const { data } = await readDoc(store, msgKey(month), []);
  const m = (Array.isArray(data) ? data : []).find((x) => x.id === want);
  if (!m) fail("There is no message with that id.", "not_found");
  return m;
}
/* "YYYY-MM-DD" or "YYYY-MM-DD HH:MM", São Paulo time -> the ISO instant it starts (null = not a time) */
export function spInstant(s) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(String(s || "").trim());
  if (!m) return null;
  const guess = Date.parse(`${m[1]}T${m[2] || "00"}:${m[3] || "00"}:00Z`);
  if (!Number.isFinite(guess)) return null;
  const seen = Date.parse(`${spDay(guess)}T${spHM(guess)}:00Z`); /* what São Paulo's clock reads at `guess` */
  return new Date(guess + (guess - seen)).toISOString();
}
const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/* read_messages' filters: since, from, to, about (from or to), search (every word in the text) */
export function filterMessages(list, roster, a = {}) {
  const has = (k) => a[k] != null && String(a[k]).trim() !== "";
  const name = (k) => (["all", "everyone", "team"].includes(low(a[k])) ? "all" : whoIs(a[k], roster, { people: true }));
  let out = list;
  if (has("since")) {
    const t = spInstant(a.since);
    if (!t) fail('since must be a day "YYYY-MM-DD" or a time "YYYY-MM-DD HH:MM" (São Paulo time).');
    out = out.filter((m) => m.at >= t);
  }
  if (has("from")) { const n = name("from"); out = out.filter((m) => m.from === n); }
  if (has("to")) { const n = name("to"); out = out.filter((m) => m.to === n); }
  if (has("about")) { const n = name("about"); out = out.filter((m) => m.from === n || m.to === n); }
  if (has("search")) {
    const words = fold(a.search).split(/\s+/).filter(Boolean).slice(0, 8);
    out = out.filter((m) => { const t = fold(m.text + " " + (m.options || []).join(" ")); return words.every((w) => t.includes(w)); });
  }
  return out;
}
export function isOpen(m) { return m.needs !== "none" && !m.resolved; }
/* how long a question has waited, in short words (18 Nov 2026) */
export function waitedFor(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "";
  const m = Math.round(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}
/* what is waiting on one name, oldest first */
/* 24 Nov 2026 (Luke): Claude is off the desk, so an old question from Claude no longer waits on Luke */
export const waitingOn = (messages, name) => messages.filter((m) => isOpen(m) && low(m.to) === low(name) && !(low(name) === "luke" && m.from === "Claude")).sort((a, b) => (a.at < b.at ? -1 : 1));
export function threads(messages) {
  /* a thread = a first message and EVERY answer under it, however deep the answers were chained
     (an answer to an answer must not vanish from the board) */
  const byId = Object.fromEntries(messages.map((m) => [m.id, m]));
  const rootOf = (m) => { let cur = m; for (let i = 0; i < 20 && cur.re && byId[cur.re]; i++) cur = byId[cur.re]; return cur; };
  const replies = {};
  for (const m of messages) { const r = rootOf(m); if (r !== m) (replies[r.id] || (replies[r.id] = [])).push(m); }
  return messages.filter((m) => rootOf(m) === m).map((m) => ({ ...m, replies: (replies[m.id] || []).sort((a, b) => (a.at < b.at ? -1 : 1)) }));
}


/* ---------- batch 4 (15 Nov 2026): ad spend and growth numbers the bots log on the desk ----------
   The site can't write the team's sheets; these rows live on the desk and HQ reads them WITH the sheet's
   (hq.mjs mergeDeskSpend / mergeDeskGrowth): a desk row replaces the sheet's for the same platform and day
   (spend), or fills the numbers the sheet's row lacks (growth). */
export const SPEND_PLATFORMS = ["Meta", "Google", "TikTok"];
export const SPENDERS = ["Forge", "Nova", "Claude", "Luke", "HQ"]; /* HQ: Meta's own numbers (B3, 17 Nov 2026) */
const spendKey = (month) => `spend/${month}.json`;
export async function recordSpend(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!SPENDERS.includes(by)) fail("Ad spend is Forge's to record (Nova may do it for him). Tell Forge.", "not_allowed");
  const platform = SPEND_PLATFORMS.find((p) => low(p) === low(a.platform));
  if (!platform) fail("platform must be Meta, Google or TikTok.");
  const account = clean(a.account, 60) || platform;
  const date = clean(a.date, 10), today = spDay(now);
  if (!isDay(date)) fail("date must be the day the money was spent, YYYY-MM-DD.");
  if (date > today) fail("date is in the future.");
  const has = a.amount != null && String(a.amount).trim() !== "";
  const notRead = clean(a.not_read, 120);
  let amount = null, currency = "";
  if (has) {
    amount = amountOf(a.amount);
    if (amount == null || amount < 0) fail('amount must be a number, written like 112.01 (a point for the cents, no thousands separator). 0 for a day with no ads. If you could not read it, send not_read with the reason instead.');
    currency = clean(a.currency, 12).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) fail("currency must be the three-letter code the account is billed in (USD, EUR...). Never convert.");
  } else if (notRead.length < 3) fail("Give amount or not_read: the amount with its currency, or why the number could not be read.");
  const song = clean(a.song, 120);
  noSecrets(account, notRead, song);
  const at = new Date(now).toISOString();
  return mutate(store, spendKey(date.slice(0, 7)), [], (list) => {
    const old = list.find((x) => x.platform === platform && low(x.account) === low(account) && x.date === date && low(x.song || "") === low(song));
    if (old) {
      if (!has) return { skip: true, value: { entry: old, added: false, updated: false, duplicate: true } }; /* a number already there stays */
      if (old.amount === amount && old.currency === currency) return { skip: true, value: { entry: old, added: false, updated: false, duplicate: true } };
      if (old.amount != null) old.was = old.amount;
      Object.assign(old, { amount, currency, notRead: "", song, by, at });
      return { value: { entry: old, added: false, updated: true, duplicate: false } };
    }
    if (list.length >= 500) fail("This month's spend list is full. Tell Claude.", "limit");
    const e = { id: newId("s", now), platform, account, date, amount, currency, notRead: has ? "" : notRead, song, by, at };
    list.push(e);
    return { value: { entry: e, added: true, updated: false, duplicate: false } };
  });
}
/* B3 (17 Nov 2026, Forge): Meta's own daily spend on the desk, recorded by HQ from the read-only Meta key (the
   hourly job), so Forge records only Google and TikTok. rows = account-level insight rows {day, spend, currency};
   every finished day from since to until gets ONE Meta row (a day Meta lists nothing for = 0). A day where Forge
   already has ONE Meta row: that row is updated (its account kept, the old amount kept as was); a day with two or
   more Meta rows is left alone (a person split it on purpose). No rows at all: the currency is unknown, nothing is
   written. -> {added, updated, skipped} */
export async function recordMetaSpend(store, now, roster, rows, { since, until }) {
  const out = { added: 0, updated: 0, skipped: 0 };
  const list = Array.isArray(rows) ? rows : [];
  const currency = (list.find((r) => r && r.currency) || {}).currency || "";
  if (!/^[A-Z]{3}$/.test(currency) || !isDay(since) || !isDay(until)) return out;
  const byDay = {};
  for (const r of list) if (r && isDay(r.day)) byDay[r.day] = round((byDay[r.day] || 0) + (Number(r.spend) || 0));
  const have = await Promise.all([since.slice(0, 7), until.slice(0, 7)].filter((m, i, a) => a.indexOf(m) === i).map((m) => readDoc(store, spendKey(m), [])));
  const desk = have.flatMap((d) => (Array.isArray(d.data) ? d.data : [])).filter((x) => x.platform === "Meta");
  for (let d = since; d <= until && d < spDay(now); d = addDays(d, 1)) {
    const dayRows = desk.filter((x) => x.date === d);
    const mine = dayRows.filter((x) => !x.song); /* a row that names a song is that song's, not the account total */
    if (mine.length > 1 || (mine.length === 0 && dayRows.length > 0)) { out.skipped++; continue; }
    const r = await recordSpend(store, now, roster, { by: "HQ", platform: "Meta", account: mine.length ? mine[0].account : "Meta", date: d, amount: (byDay[d] || 0).toFixed(2), currency });
    if (r.added) out.added++; else if (r.updated) out.updated++; else out.skipped++;
  }
  return out;
}
/* this month's and last month's spend rows (the cap's month and the one before) */
export async function listSpend(store, now) {
  const m = spDay(now).slice(0, 7);
  const docs = await Promise.all([m, prevMonth(m)].map((k) => readDoc(store, spendKey(k), [])));
  return docs.flatMap((d) => (Array.isArray(d.data) ? d.data : []));
}

export const GROWERS = ["Steve", "Atlas", "Kevin", "Laura", "Nova", "Claude", "HQ"]; /* HQ: the Instagram reader (B4, 17 Nov 2026) */
/* A8 (17 Nov 2026, Atlas): monthly_listeners and brazil_listeners are the artist's Spotify numbers: platform Spotify.
   watch_hours is not here: it keeps a decimal (56.6). subscribers is copied onto followers for YouTube. */
const GROWTH_NUM = ["followers", "views", "channel_views", "shorts_views", "monthly_listeners", "brazil_listeners", "subscribers", "official_views", "other_views", "views_6h", "follows_6h", "follows_48h", "paid_views", "organic_views"], SONG_NUM = ["streams", "listeners", "saves", "playlist_adds"];
const growKey = (month) => `grow/${month}.json`;
/* a count: "1240" or "1,240" (never "about 1k", never a guess) */
/* exact "1240" / "1,240", or a rounded Studio figure "1.7k" / "3.8m" (19 Nov 2026). A suffix is
   approximate: the number is expanded so the change math still works, and `shown` keeps the form. */
function parseCount(v, name) {
  const t = String(v).trim().replace(/\s/g, "");
  if (/^(\d{1,3}(,\d{3})+|\d+)$/.test(t)) return { n: Number(t.replace(/,/g, "")), approx: false, shown: "" };
  const m = t.match(/^(\d+(?:\.\d+)?)([kKmM])$/);
  if (!m) fail(`${name} must be a number as shown (for example 1240, 1,240 or 1.7k), never an estimate. If you could not read it, leave it out and name it in gaps.`);
  const n = Math.round(Number(m[1]) * (/m/i.test(m[2]) ? 1000000 : 1000));
  const shown = m[1].replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") + m[2].toLowerCase();
  return { n, approx: true, shown };
}
function countOf(v, name) {
  return parseCount(v, name).n;
}
const fmtN = (n) => Number(n).toLocaleString("en-US");
function decOf(v, name) {
  const n = Number(String(v).replace(/,/g, "").replace(/\s*(hours?|secs?|seconds?)$/i, "").trim());
  if (!Number.isFinite(n) || n < 0) fail(`${name} must be the number shown. Decimals are allowed (for example 56.6). If you could not read it, leave it out and name it in gaps.`);
  return Math.round(n * 10) / 10;
}
function ytIdOf(v) {
  const s = String(v || "").trim();
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{6,20})/);
  const id = m ? m[1] : s;
  return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : "";
}
function optCount(v, name) {
  if (v == null || String(v).trim() === "") return null;
  return countOf(v, name);
}
function growthPosts(list) {
  if (list == null) return null;
  if (!Array.isArray(list)) fail("posts must be a list.");
  if (list.length > 30) fail("posts is 30 at most.");
  return list.map((p, i) => {
    if (!p || typeof p !== "object") fail(`posts ${i + 1} must be an object.`);
    const row = {};
    const date = p.date != null && String(p.date).trim() ? clean(p.date, 10) : "";
    if (date && !isDay(date)) fail(`posts ${i + 1}: date must be YYYY-MM-DD.`);
    if (date) row.date = date;
    const hook = clean(p.hook || p.caption, 160);
    if (hook) row.hook = hook;
    for (const n of ["views_24h", "views_7d", "views_6h", "likes", "comments", "saves", "shares", "follows", "follows_6h", "follows_48h"]) {
      const v = optCount(p[n], `posts ${i + 1} ${n}`);
      if (v != null) row[n] = v;
    }
    for (const n of ["avg_watch", "avg_watch_6h"]) if (p[n] != null && String(p[n]).trim() !== "") row[n] = decOf(p[n], `posts ${i + 1} ${n}`);
    if (p.link != null && String(p.link).trim()) {
      const l = httpsLink(clean(p.link, 400));
      if (!l) fail(`posts ${i + 1}: link must start with https://`);
      row.link = l;
    }
    if (p.video_id != null && String(p.video_id).trim()) {
      const id = ytIdOf(p.video_id);
      if (!id) fail(`posts ${i + 1}: video_id must be a YouTube video id.`);
      row.video_id = id;
    }
    const pid = clean(p.id || p.post, 80);
    if (pid) row.id = pid;
    const started = clean(p.boost_started || p.started, 40);
    if (started && /^\d{4}-\d{2}-\d{2}/.test(started)) row.boost_started = started;
    if (p.boosted === true || p.boosted === "boosted" || p.boosted === "yes") row.boosted = true;
    else if (p.boosted === false || p.boosted === "organic" || p.boosted === "no") row.boosted = false;
    return row;
  });
}
/* Steve logs a boost he can see in the ad tools. This is that one ad, not the account's day and not the cap.
   An Instagram-app boost often has no ad id: leave ad blank, or say "not shown". That boost is keyed on the post link. */
const BOOST_STATUS = ["active", "paused", "deleted"];
const AD_ACCOUNT_IDS = new Set(["230002830106369"]);
function boostAdOf(raw, where) {
  const t = clean(raw, 40);
  if (!t || /^not shown$/i.test(t)) return "";
  const bare = t.replace(/^act_/i, "");
  if (AD_ACCOUNT_IDS.has(t) || AD_ACCOUNT_IDS.has(bare)) fail(`${where}: ad must be that ad's id, as shown. Not the ad account.`);
  if (!/^[A-Za-z0-9]{4,40}$/.test(t)) fail(`${where}: ad must be that ad's id, as shown. Not the ad account. Leave it blank, or say not shown, when the page shows no ad id.`);
  return t;
}
function boostKeyOf(b) {
  return b && b.ad ? "ad:" + b.ad : "link:" + (b && b.link || "");
}
/* a later log updates the boost with the same ad, or the same post link when there is no ad id */
function mergeGrowthBoosts(prev, next) {
  const out = [];
  const index = new Map();
  const add = (b) => {
    if (!b || !b.link) return;
    const key = boostKeyOf(b);
    const linkKey = "link:" + b.link;
    const at = index.has(key) ? index.get(key) : (!b.ad && index.has(linkKey) ? index.get(linkKey) : -1);
    if (at >= 0) {
      const kept = out[at].ad && !b.ad ? out[at].ad : (b.ad || "");
      out[at] = { ...out[at], ...b, ...(kept ? { ad: kept } : {}) };
      if (!out[at].ad) delete out[at].ad;
      return;
    }
    const row = { ...b };
    if (!row.ad) delete row.ad;
    index.set(boostKeyOf(row), out.length);
    if (row.link) index.set("link:" + row.link, out.length);
    out.push(row);
  };
  for (const b of prev || []) add(b);
  for (const b of next || []) add(b);
  return out.slice(0, 10);
}
function growthBoosts(list) {
  if (list == null) return null;
  if (!Array.isArray(list)) fail("boosts must be a list.");
  if (!list.length) fail("boosts needs the post. Each one has link, spend, currency and status. ad is the ad id, or blank or not shown.");
  if (list.length > 10) fail("boosts is 10 at most.");
  return mergeGrowthBoosts([], list.map((p, i) => {
    if (!p || typeof p !== "object") fail(`boosts ${i + 1} must be an object.`);
    const where = `boosts ${i + 1}`;
    const link = httpsLink(clean(p.link, 400));
    if (!link) fail(`${where}: link must be the post's https link.`);
    const ad = boostAdOf(p.ad != null ? p.ad : p.ad_id, where);
    const status = clean(p.status, 20).toLowerCase();
    if (!BOOST_STATUS.includes(status)) fail(`${where}: status must be active, paused or deleted.`);
    const spend = amountOf(p.spend);
    if (spend == null || spend < 0) fail(`${where}: spend must be the amount that ad has spent, for example 12.40. Not the daily budget and not the account's day total.`);
    const currency = clean(p.currency, 3).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) fail(`${where}: currency must be the three-letter code, for example USD.`);
    const row = { link, ...(ad ? { ad } : {}), spend, currency, status };
    const optNum = (v) => { if (v == null || String(v).trim() === "") return null; const n = amountOf(v); return n == null || n < 0 ? null : n; };
    for (const [field, key] of [["follows", "follows"], ["engagements", "engagements"], ["views", "views"], ["link_clicks", "link_clicks"]]) {
      const n = optNum(p[field]);
      if (n != null) row[key] = n;
    }
    if (row.follows > 0 && spend > 0) row.cost_per_follow = round(spend / row.follows);
    const asOf = clean(p.as_of || p.asOf, 40);
    if (asOf) row.as_of = asOf;
    const started = clean(p.started || p.boost_started, 40);
    if (started) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(started)) fail(`${where}: started must be YYYY-MM-DD or YYYY-MM-DD HH:MM.`);
      row.started = started;
    }
    noSecrets(link, ad, status, started);
    return row;
  }));
}
function topVideosOf(list) {
  if (list == null) return null;
  if (!Array.isArray(list)) fail("top_videos must be a list.");
  if (list.length > 3) fail("top_videos is the top 3 only.");
  return list.map((p, i) => {
    if (!p || typeof p !== "object") fail(`top_videos ${i + 1} must be an object.`);
    const row = {};
    const title = clean(p.title, 160);
    if (title) row.title = title;
    if (p.link != null && String(p.link).trim()) {
      const l = httpsLink(clean(p.link, 400));
      if (!l) fail(`top_videos ${i + 1}: link must start with https://`);
      row.link = l;
    }
    if (p.video_id != null && String(p.video_id).trim()) {
      const id = ytIdOf(p.video_id);
      if (!id) fail(`top_videos ${i + 1}: video_id must be a YouTube video id.`);
      row.video_id = id;
    }
    if (!row.title && !row.link && !row.video_id) fail(`top_videos ${i + 1} needs a title, a link or a video id.`);
    const views = optCount(p.views, `top_videos ${i + 1} views`);
    if (views != null) row.views = views;
    return row;
  });
}
const sameStored = (a, b) => a === b || (a != null && b != null && typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));
const shortDay = (d) => `${Number(d.slice(8, 10))} ${MONTH[Number(d.slice(5, 7)) - 1]}`;
export async function listGrowth(store, now, months = 2) {
  let m = spDay(now).slice(0, 7);
  const keys = [];
  for (let i = 0; i < months; i++) { keys.push(growKey(m)); m = prevMonth(m); }
  const docs = await Promise.all(keys.map((k) => readDoc(store, k, [])));
  /* 29 Nov 2026 (Home): fans are no longer on HQ. An old row's fan_signals is not handed to anyone (the stored row is left as it is). */
  const noFans = (r) => { if (!r || typeof r !== "object" || !("fan_signals" in r)) return r; const { fan_signals: _gone, ...rest } = r; return rest; };
  return docs.flatMap((d) => (Array.isArray(d.data) ? d.data : [])).map(noFans).sort((a, b) => String(b && b.date || "").localeCompare(String(a && a.date || "")));
}
function noteShown(row, vals, approx, shown) {
  for (const n of Object.keys(vals)) {
    if (approx[n]) {
      row.approx = { ...(row.approx || {}), [n]: true };
      row.shown = { ...(row.shown || {}), [n]: shown[n] };
    } else if (row.approx || row.shown) {
      if (row.approx) delete row.approx[n];
      if (row.shown) delete row.shown[n];
    }
  }
  if (row.approx && !Object.keys(row.approx).length) delete row.approx;
  if (row.shown && !Object.keys(row.shown).length) delete row.shown;
}
/* Studio's own change wins. Otherwise the difference, marked approximate when the previous count was a late live read. */
function applyFollowerChange(row, o) {
  if (o.lateRead) row.late_read = true;
  if (o.studioChange != null) {
    row.change = o.studioChange;
    row.change_source = "studio";
    row.change_approx = false;
    return;
  }
  if (!o.followersTouched || row.followers == null || o.prevF == null) return;
  if (row.change_source === "studio") return;
  row.change = row.followers - o.prevF;
  row.change_source = "computed";
  row.change_approx = !!(o.earlier && o.earlier.late_read);
}
/* One call: the day's Growth (platform) or Songs (song) numbers. The change in followers is worked out
   against the last reading before that day (the desk's, or a.prev from the sheet when it is later); the
   same numbers again are skipped; a later call fills what was missing; the duty is marked done (with its
   gaps) through post_update. a.gaps: {field: why} for numbers that could not be read. */
export async function logGrowth(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!GROWERS.includes(by)) fail("Growth and song numbers are logged by Steve, Atlas, Kevin or Laura (or Nova for them).", "not_allowed");
  const date = clean(a.date, 10), today = spDay(now);
  if (!isDay(date)) fail("date must be the day the numbers are for, YYYY-MM-DD.");
  if (date > today) fail("date is in the future.");
  const platform = clean(a.platform, 40), song = clean(a.song, 120);
  if (!!platform === !!song) fail("Give platform OR song: platform for followers and views (Growth), song for its Spotify numbers (Songs).");
  const kind = song ? "song" : "growth", names = song ? SONG_NUM : GROWTH_NUM;
  if (!song && /youtube/i.test(platform) && a.subscribers != null && (a.followers == null || String(a.followers).trim() === "")) a.followers = a.subscribers;
  const vals = {}, approx = {}, shown = {};
  for (const n of names) if (a[n] != null && String(a[n]).trim() !== "") {
    const c = parseCount(a[n], n);
    vals[n] = c.n;
    if (c.approx) { approx[n] = true; shown[n] = c.shown; }
  }
  let studioChange = null;
  if (!song && a.change != null && String(a.change).trim() !== "") {
    const t = String(a.change).trim().replace(/^\+/, "").replace(/,/g, "");
    if (!/^-?\d+$/.test(t)) fail("change must be the change the page shows, like +1 or -2. Leave it out and HQ works it out.");
    studioChange = Number(t);
  }
  const lateRead = a.late_read === true || /^(true|yes)$/i.test(String(a.late_read || "").trim());
  const correct = a.correct === true || /^(true|yes)$/i.test(String(a.correct || "").trim());
  const extra = {};
  if (!song) {
    if (a.best_post != null && clean(a.best_post, 200)) extra.best_post = clean(a.best_post, 200);
    if (a.best_post_link != null && String(a.best_post_link).trim()) { const l = httpsLink(clean(a.best_post_link, 400)); if (!l) fail("best_post_link must start with https://"); extra.best_post_link = l; }
    if (a.video_id != null && String(a.video_id).trim()) { const id = ytIdOf(a.video_id); if (!id) fail("video_id must be a YouTube video id, or use best_post_link (https)."); extra.video_id = id; }
    if (a.views_date != null && String(a.views_date).trim()) { const vd = clean(a.views_date, 10); if (!isDay(vd)) fail("views_date must be YYYY-MM-DD: the day those views are for (TikTok's views arrive a day late)."); extra.views_date = vd; }
    if (a.watch_hours != null && String(a.watch_hours).trim()) extra.watch_hours = decOf(a.watch_hours, "watch_hours");
    for (const n of ["avg_watch", "avg_watch_6h"]) if (a[n] != null && String(a[n]).trim() !== "") extra[n] = decOf(a[n], n);
    if (a.ad_spend != null && String(a.ad_spend).trim() !== "") {
      const n = Number(String(a.ad_spend).replace(/,/g, "").replace(/^[A-Z]{3}\s*/i, ""));
      if (!Number.isFinite(n) || n < 0) fail("ad_spend must be the amount shown. If you could not read it, leave it out.");
      extra.ad_spend = Math.round(n * 100) / 100;
      const cur = clean(a.ad_currency, 3).toUpperCase();
      if (cur) { if (!/^[A-Z]{3}$/.test(cur)) fail("ad_currency must be a 3-letter code, as shown."); extra.ad_currency = cur; }
    }
    if (a.ads_read_at != null && String(a.ads_read_at).trim()) {
      const t = clean(a.ads_read_at, 40);
      if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2})?/.test(t) && !/^\d{4}-\d{2}-\d{2}T/.test(t)) fail("ads_read_at must be the time the ads data was read, YYYY-MM-DD or YYYY-MM-DD HH:MM.");
      extra.ads_read_at = t;
    }
    const pattern = clean(a.pattern, 240);
    if (pattern) extra.pattern = pattern;
    const posts = growthPosts(a.posts);
    if (posts) extra.posts = posts;
    const boosts = growthBoosts(a.boosts);
    /* v18, 21 Nov 2026 (Steve): a boost logged without as_of is as of when it was logged */
    if (boosts) { for (const b of boosts) if (!b.as_of) b.as_of = spStamp(now); extra.boosts = boosts; }
    const tops = topVideosOf(a.top_videos);
    if (tops) extra.top_videos = tops;
    const g6 = extra.avg_watch_6h != null && vals.follows_6h != null && vals.views_6h > 0 ? (extra.avg_watch_6h >= 2.5 && (vals.follows_6h / vals.views_6h) >= 0.0014 ? "pass" : "fail") : null;
    if (g6) extra.gate_6h = g6;
  }
  const gin = a.gaps == null ? {} : typeof a.gaps === "string" ? { note: a.gaps } : a.gaps;
  if (typeof gin !== "object" || Array.isArray(gin)) fail('gaps must be {"views": "why it could not be read"}.');
  const gaps = {};
  /* one line each, cut at a word (v18, 21 Nov 2026, Kevin: long gap notes) */
  for (const [k, v] of Object.entries(gin)) { const w = clipWords(v, 120); if (w) gaps[clean(k, 30)] = w; }
  /* a 0 sent with a gap note was not a real count: leave it unreported */
  for (const n of ["comments", "saves", "shares"]) if (gaps[n] && vals[n] === 0) delete vals[n];
  if (!Object.keys(vals).length && !Object.keys(extra).length) fail(`There are no numbers in this call. Send at least one of: ${names.join(", ")}.`);
  const account = clean(a.account, 60);
  noSecrets(platform, song, account, JSON.stringify(gaps), extra.best_post || "", extra.pattern || "");
  const key = song ? "s:" + songKey(song) : "g:" + low(platform);
  const at = new Date(now).toISOString();
  const earlier = (await listGrowth(store, now, 3)).filter((x) => x.key === key && x.date < date && x.followers != null).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
  const prevF = a.prev && isDay(a.prev.date) && a.prev.date < date && (!earlier || a.prev.date > earlier.date) && a.prev.followers != null ? a.prev.followers : earlier ? earlier.followers : null;
  const res = await mutate(store, growKey(date.slice(0, 7)), [], (list) => {
    const old = list.find((x) => x.key === key && x.date === date);
    if (old) {
      const filled = [], replaced = [];
      let lived = false;
      for (const [k, v] of Object.entries({ ...vals, ...extra })) {
        if (k === "boosts") {
          const merged = mergeGrowthBoosts(old.boosts, v);
          if (sameStored(old.boosts || [], merged)) continue;
          if (old.boosts == null || old.boosts === "") { old.boosts = merged; filled.push(k); }
          else { (old.was || (old.was = {}))[k] = old.boosts; old.boosts = merged; replaced.push(k); }
          continue;
        }
        /* HQ fills a blank. It does not replace a number already logged for that day (19 Nov 2026).
           A later read of the same day is kept beside it, so the logged day stays fixed. */
        const hqFill = by === "HQ" && old.by && old.by !== "HQ";
        /* v18, 21 Nov 2026 (Steve: 19 Nov changed again by a later call): a bot's logged followers or views
           stay as logged. A later different number is kept beside it as a later read, unless correct is true. */
        const laterRead = !correct && by !== "HQ" && old.by && old.by !== "HQ" && (k === "followers" || k === "views");
        if (old[k] == null || old[k] === "") { old[k] = v; filled.push(k); delete (old.gaps || {})[k]; }
        else if ((by === "HQ" || laterRead) && (k === "followers" || k === "views") && !sameStored(old[k], v)) {
          old.live = { ...(old.live || {}), [k]: v, at };
          lived = true;
        }
        else if (!sameStored(old[k], v) && !hqFill) { (old.was || (old.was = {}))[k] = old[k]; old[k] = v; replaced.push(k); }
      }
      /* a free-text gap note is answered once a later call fills in numbers on the row (v18, 21 Nov 2026, Atlas) */
      if (old.gaps && old.gaps.note && !gaps.note && filled.length) delete old.gaps.note;
      for (const [k, w] of Object.entries(gaps)) if (old[k] == null) (old.gaps || (old.gaps = {}))[k] = w;
      const shownSame = Object.keys(approx).every((n) => old.shown && old.shown[n] === shown[n]);
      const changeSame = studioChange == null || (old.change === studioChange && old.change_source === "studio");
      const lateSame = !lateRead || old.late_read === true;
      if (!filled.length && !replaced.length && !lived && shownSame && changeSame && lateSame) return { skip: true, value: { row: old, duplicate: true, filled, replaced } };
      noteShown(old, vals, approx, shown);
      if (!song) applyFollowerChange(old, { studioChange, prevF, earlier, lateRead, followersTouched: filled.includes("followers") || replaced.includes("followers") || studioChange != null });
      old.updatedAt = at;
      if (by !== "HQ" || !old.by) old.by = by;
      return { value: { row: old, duplicate: false, filled, replaced } };
    }
    if (list.length >= 2000) fail("This month's growth list is full. Tell Claude.", "limit");
    const row = { id: newId("g", now), key, kind, date, ...(song ? { song } : { platform, account }), ...Object.fromEntries(names.map((n) => [n, vals[n] ?? null])), ...extra,
      ...(song ? {} : { change: null }), gaps, by, at };
    noteShown(row, vals, approx, shown);
    if (!song) applyFollowerChange(row, { studioChange, prevF, earlier, lateRead, followersTouched: vals.followers != null });
    list.push(row);
    return { value: { row, duplicate: false, filled: [], replaced: [], added: true } };
  });
  /* round 3 (16 Nov 2026): the change is ALWAYS the day before's saved total, whatever order the days came
     in (Atlas sent 13 Nov before 12 Nov and both read +13). Every call puts the whole run right, so sending a
     day again corrects a change saved wrong before. */
  const corrected = song ? [] : await restitch(store, now, key);
  const mine = corrected.find((c) => c.date === date);
  if (mine && res.row && res.row.change_source !== "studio") {
    res.row.change = mine.to;
    res.row.change_approx = !!mine.approx;
    res.row.change_source = "computed";
  }
  if (res.duplicate) return corrected.length ? { ...res, corrected } : res;
  /* HQ's own rows (the Instagram reader) mark no duty: the bot whose duty it is still says it did it */
  if (by === "HQ") return { ...res, duty: null, ...(corrected.length ? { corrected } : {}) };
  /* a live-log line only when the bot names the duty. Otherwise the bot's own post_update is the line (18 Nov 2026). */
  if (!a.duty) return { ...res, duty: null, ...(corrected.length ? { corrected } : {}) };
  const r = res.row, words = [];
  const yt = !song && /youtube/i.test(platform);
  const unit = yt ? "subscribers" : "followers";
  const asShown = (row, n) => (row.shown && row.shown[n] ? "~" + row.shown[n] : fmtN(row[n]));
  if (!song && r.followers != null && (res.added || res.filled.includes("followers") || res.replaced.includes("followers") || res.filled.includes("subscribers") || res.replaced.includes("subscribers") || studioChange != null)) words.push(`${asShown(r, "followers")} ${unit}` + (r.change != null ? ` (${r.change_approx ? "~" : ""}${r.change >= 0 ? "+" : ""}${fmtN(r.change)})` : ""));
  const label = { channel_views: "lifetime channel views", official_views: "official channel views that day", other_views: "other channel views that day", shorts_views: "Shorts views", views: "views that day", views_6h: "views at 6h", follows_6h: "follows at 6h", follows_48h: "follows at 48h", paid_views: "paid views", organic_views: "organic views", monthly_listeners: "monthly listeners", brazil_listeners: "Brazil listeners" };
  for (const n of names) if (n !== "followers" && n !== "subscribers" && r[n] != null && (res.added || res.filled.includes(n) || res.replaced.includes(n))) words.push(`${label[n] || n.replace(/_/g, " ")} ${asShown(r, n)}`);
  if (r.watch_hours != null && (res.added || res.filled.includes("watch_hours") || res.replaced.includes("watch_hours"))) words.push(`watch hours ${r.watch_hours}`);
  const gapText = Object.entries(r.gaps || {}).map(([k, w]) => `${k}: ${w}`).join("; ");
  const msg = `${song || platform} ${shortDay(date)}: ${words.join(", ") || "numbers filled in"}` + (res.added ? "" : " (filled in)");
  let duty = null;
  try { await postUpdate(store, now, roster, { bot: by, status: "done", message: msg, duty: a.duty, gaps: gapText }); duty = gapText ? "done, with gaps" : "done"; } catch { duty = "not marked: the live log is full"; }
  return { ...res, duty, gapText, ...(corrected.length ? { corrected } : {}) };
}
/* every growth row of one platform in the last 3 months, in day order: change = followers minus the
   last saved total before it (null when there is none, unless the row came with its own and has no
   saved day before it). Writes only the month files whose rows changed. -> [{date, from, to}] */
async function restitch(store, now, key) {
  const rows = (await listGrowth(store, now, 3)).filter((x) => x.key === key).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  const fix = {};
  let prev = null;
  for (const x of rows) {
    if (x.followers == null) continue;
    /* a change Studio itself showed is kept; a worked-out change against a late live read is approximate */
    if (x.change_source === "studio") { prev = x; continue; }
    if (prev) {
      const want = x.followers - prev.followers;
      const approx = !!prev.late_read;
      if (x.change !== want || !!x.change_approx !== approx) fix[x.id] = { date: x.date, from: x.change ?? null, to: want, approx };
    }
    prev = x;
  }
  const ids = Object.keys(fix);
  if (!ids.length) return [];
  for (const m of [...new Set(ids.map((id) => fix[id].date.slice(0, 7)))]) {
    await mutate(store, growKey(m), [], (list) => {
      let n = 0;
      for (const x of list) if (fix[x.id]) { x.change = fix[x.id].to; x.change_source = "computed"; x.change_approx = !!fix[x.id].approx; n++; }
      return n ? { value: n } : { skip: true, value: 0 };
    });
  }
  return ids.map((id) => fix[id]).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* ---------- cards (what a bot says it is working on) and last-seen ---------- */
export async function setCard(store, now, roster, a) {
  const bot = whoIs(a.bot, roster);
  /* working_on is optional (18 Nov 2026): a bot can clear only a blocker, or update needs, without
     rewriting what it is working on. Sending one keeps the others. Anything else already on the card stays. */
  const setW = a.working_on !== undefined && a.working_on !== null;
  const setN = a.needs !== undefined && a.needs !== null;
  const setB = a.blockers !== undefined && a.blockers !== null;
  if (!setW && !setN && !setB) fail('Say what to change: working_on, needs, or blockers. To clear only a blocker, send blockers as "" (empty).');
  const at = new Date(now).toISOString();
  const workingOn = setW ? cleanText(a.working_on, 400) : "";
  const needs = setN ? cleanText(a.needs, 400) : "";
  const blockers = setB ? cleanText(a.blockers, 300) : "";
  noSecrets(workingOn, needs, blockers);
  const saved = await mutate(store, "cards.json", {}, (all) => {
    const old = all[low(bot)] && typeof all[low(bot)] === "object" ? all[low(bot)] : {};
    const c = { ...old, at };
    c.workingOn = setW ? workingOn : (old.workingOn || "");
    c.needs = setN ? needs : (old.needs || "");
    /* blockers: "" clears. Left out, the last word stands, and its clock (blockersAt) is not restarted. */
    if (setB) { c.blockers = blockers; c.blockersAt = at; }
    else if (typeof old.blockers === "string") { c.blockers = old.blockers; c.blockersAt = old.blockersAt || old.at || ""; }
    all[low(bot)] = c;
    return { value: c };
  });
  return { bot, ...saved };
}
export async function touchSeen(store, now, bot, tool) {
  try { await store.setJSON(`seen/${low(bot).replace(/[^a-z0-9]/g, "")}.json`, { at: new Date(now).toISOString(), tool: clean(tool, 40) }); } catch {}
}
export async function getSeen(store, roster) {
  const names = botNames(roster).concat("Claude");
  const docs = await Promise.all(names.map((n) => readDoc(store, `seen/${low(n).replace(/[^a-z0-9]/g, "")}.json`, null)));
  return Object.fromEntries(names.map((n, i) => [n, docs[i].data]).filter(([, v]) => v));
}
/* "Read", not "active" (V6, 11 Nov 2026, Luke: "i want to know when i've replied to a message and that
   reply has been read"): read/<name>.json is written ONLY by the tools that hand a reader its messages
   (my_day, read_messages, and luke_briefing for Alfred). seen/<name>.json stays "last used the desk":
   a bot that only posts an update has used the desk, not read its messages. */
/* at = everything up to it was handed over; also = ids handed over after it; readAt = when the reading happened
   (shown as "Read by X <time>", never earlier than the message) */
export async function touchRead(store, now, name, also = [], readAt = now) {
  const ids = [...new Set(also)].filter((x) => typeof x === "string").slice(-1000);
  const doc = { at: new Date(now).toISOString(), ...(ids.length ? { also: ids } : {}), ...(readAt !== now ? { readAt: new Date(readAt).toISOString() } : {}) };
  try { await store.setJSON(`read/${low(name).replace(/[^a-z0-9]/g, "")}.json`, doc); } catch {}
}
/* the whole marker: {at, also} (also = ids newer than at that were handed over too; 18 Nov 2026, a read
   that handed over 20 of 25 must not mark the other 5) or null */
export async function readState(store, name) {
  try {
    const { data } = await readDoc(store, `read/${low(name).replace(/[^a-z0-9]/g, "")}.json`, null);
    return data && data.at ? { at: data.at, also: Array.isArray(data.also) ? data.also : [] } : null;
  } catch { return null; }
}
const sinceAt = (since) => (since && typeof since === "object" ? since.at : since) || null;
const sinceAlso = (since) => new Set(since && typeof since === "object" && Array.isArray(since.also) ? since.also : []);
/* was message m handed to a reader whose marker is r ({at, also}) */
export const wasRead = (r, m) => !!(r && r.at && m && (r.at > m.at || (Array.isArray(r.also) && r.also.includes(m.id))));
/* when this reader last took its messages (null = never); read BEFORE touchRead moves it */
export async function lastRead(store, name) {
  try { const { data } = await readDoc(store, `read/${low(name).replace(/[^a-z0-9]/g, "")}.json`, null); return data && data.at ? data.at : null; } catch { return null; }
}
/* What a reader is HANDED when the read marker moves (11 Nov 2026, review: my_day wrote "Read by Ledger"
   for Luke's reply, which it never gave Ledger; it listed only what was still open). Every message to
   `name`, to all, or answering one of `name`'s own, written since its last read, newest `max`, oldest
   first. more = how many older ones did not fit (read_messages has them). */
export function messagesFor(messages, name, since, max = 30) {
  const mine = new Set(messages.filter((m) => m.from === name).map((m) => m.id));
  const at = sinceAt(since), also = sinceAlso(since);
  const all = messages.filter((m) => m.from !== name && (!at || m.at > at) && !also.has(m.id) && (m.to === name || m.to === "all" || m.about === name || (!!m.re && mine.has(m.re))))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  return { list: all.slice(0, max).reverse(), more: Math.max(0, all.length - max) };
}
export async function getRead(store, roster) {
  const names = botNames(roster).concat("Claude");
  const docs = await Promise.all(names.map((n) => readDoc(store, `read/${low(n).replace(/[^a-z0-9]/g, "")}.json`, null)));
  return Object.fromEntries(names.map((n, i) => [n, docs[i].data]).filter(([, v]) => v && v.at));
}

/* ---------- settings Luke controls from /hq: the bots' key on/off ---------- */
export async function getConfig(store) {
  const { data } = await readDoc(store, "config.json", {});
  return { botsOn: data.botsOn !== false, changedAt: data.changedAt || null };
}
export const setConfig = (store, now, patch) => mutate(store, "config.json", {}, (c) => { if (typeof patch.botsOn === "boolean") { c.botsOn = patch.botsOn; c.changedAt = new Date(now).toISOString(); } return { value: { botsOn: c.botsOn !== false, changedAt: c.changedAt || null } }; });

/* ---------- the connector's trouble log: the last few requests that were turned away ----------
   So "the bots' app says HTTP 404" can be looked up instead of guessed. Never the key, never the body:
   the time, the HTTP method, the protocol method, the answer's status, whether a key came with it, the
   protocol version asked for and the client's name. */
export async function traceConnector(store, now, t) {
  const row = { at: new Date(now).toISOString(), sp: spStamp(now), http: clean(t.http, 8), path: clean(t.path, 60), method: clean(t.method, 40), status: Number(t.status) || 0,
    key: ["none", "wrong", "bots", "claude"].includes(t.key) ? t.key : "none", version: clean(t.version, 20), agent: clean(t.agent, 80), note: clean(t.note, 120) };
  try { await mutate(store, "trace.json", [], (list) => { list.push(row); if (list.length > 40) list.splice(0, list.length - 40); return { value: row }; }, 3); } catch {}
  return row;
}
export async function getTrace(store) { const { data } = await readDoc(store, "trace.json", []); return Array.isArray(data) ? data.slice().reverse() : []; }

/* ---------- the guide the bots can read through the connector ---------- */
export async function getGuide(store) { const { data } = await readDoc(store, "guide.json", null); return data && typeof data.text === "string" ? data : { text: "", at: null }; }
export function setGuide(store, now, text) {
  const t = String(text || "").slice(0, 60000);
  noSecrets(t.replace(/\b(pass(word|code)?|token|secret|api[ _-]?key)\b\s*(is|=|:)/gi, "$1")); /* the guide talks ABOUT keys; only real ones are refused */
  return store.setJSON("guide.json", { text: t, at: new Date(now).toISOString() });
}

/* ---------- the release pipeline (11 Nov 2026) ----------
   Luke: "when a new song is ready we want all the info every bot needs, high quality wav link,
   artwork, lyrics, information for routenote everything, and that they auto schedule it and
   everything and the pitch is handled later". One desk document, releases.json (newest first), one
   entry per song: the PACK (every field a bot needs, PACK_FIELDS) and the STEPS (RELEASE_STEPS),
   dated back from the release day when Luke sends it to the team. The form on /hq, the connector's
   tools and the "still missing" list are all built from these two lists, so a field is added in ONE
   place. A release is "draft" (Luke is still filling it), "scheduled" (sent; the steps have dates)
   or "cancelled". Until 29 Nov 2026 "released" was never stored (a scheduled release whose day had come);
   since then it is a state somebody confirms, kept as r.out (see "Released" at outStateOf). */
const F = (key, label, short, kind, group, o = {}) => ({ key, label, short, kind, group, required: !!o.required, requiredWhen: o.requiredWhen || null, showWhen: "showWhen" in o ? o.showWhen : o.requiredWhen || null, neededBy: o.neededBy || "",
  choices: o.choices || [], hint: o.hint || "", fill: o.fill || [], max: o.max || (kind === "line" ? 200 : kind === "link" ? 400 : 1000) });
/* group = where the /hq form shows it: deal | files | stores | lyrics | pitch | later | notes.
   required = must be filled before the pack can go to the team. requiredWhen = { field, equals }:
   required only while another field has that value (the label and the split, only "With a label").
   neededBy = a step that needs it (it shows as missing until filled, and that step's owner is told).
   fill = which bots may fill it through the connector (Luke and Claude fill everything; Nova may fill
   what any bot may fill). */
export const LABEL_KIND = "With a label";
export const SELF_KIND = "Self-release";
/* who delivers a self-release when the pack doesn't say (Luke's spec, 11 Nov 2026) */
export const SELF_DISTRIBUTOR = "RouteNote (badscandaladmin)";
const WITH_LABEL = { field: "kind", equals: LABEL_KIND };
/* where the song is at the distributor (14 Nov 2026, batch 3): a FIXED list, kept with history
   (r.storeLog, newest last), which is also Drop's moderation log (what RouteNote said, and why) */
export const STORE_STATUS = ["not uploaded", "uploaded", "in moderation", "rejected", "resubmitted", "approved", "delivered", "live"];
/* RouteNote's own words for them (16 Nov 2026, Drop: "Pending Moderation" was refused) */
export const STORE_ALIAS = { "pending moderation": "in moderation", "in review": "in moderation", "under review": "in moderation", "pending review": "in moderation",
  "action needed": "rejected", "action required": "rejected", "needs action": "rejected" };
export const storeWord = (v) => { const k = low(v).replace(/\s+/g, " ").trim(); return STORE_STATUS.includes(k) ? k : STORE_ALIAS[k] || ""; };
export const PACK_FIELDS = [
  /* Whose release is it (11 Nov 2026, Luke: "i want it to be if it's self release or released with
     label; for instance touch me: [the label] own 50% of that"). First on the form. */
  F("kind", "Self-release or with a label", "Self-release or label", "choice", "deal", { required: true, choices: [SELF_KIND, LABEL_KIND], hint: "With a label = a label owns part of it or delivers it to the stores." }),
  F("label", "The label", "Label", "line", "deal", { requiredWhen: WITH_LABEL, max: 120, hint: "The label's name, as on the contract." }),
  F("split", "The split (who owns what)", "Split", "line", "deal", { requiredWhen: WITH_LABEL, hint: 'For example "badscandal 50% · Sample Records 50%".' }),
  /* who delivers it and the deal's words are label questions: shown only "With a label" (14 Nov 2026, Luke:
     "that label part should only appear to write if we don't check self release") */
  F("distributor", "Who delivers it to the stores", "Distributor", "line", "deal", { showWhen: WITH_LABEL, max: 120, hint: `Leave empty when the label delivers it to the stores. Write "RouteNote" if we deliver it ourselves.` }),
  F("deal", "The deal in a few words (contract, date signed, where the money comes from)", "The deal", "text", "deal", { showWhen: WITH_LABEL, max: 600, hint: 'Optional. For example "Contract signed 3 Mar 2026; the label pays royalties twice a year".' }),
  F("wav", "Master WAV (link)", "Master WAV", "link", "files", { required: true, hint: "A download link to the final master, as a WAV file (Dropbox, Google Drive...). It must start with https://" }),
  F("artwork", "Artwork, 3000 x 3000 (link)", "Artwork", "link", "files", { required: true, hint: "A link to the cover: square, 3000 x 3000 pixels, JPG or PNG. No store logos or web addresses on it." }),
  /* the visualiser (14 Nov 2026, Luke: "should be visualiser for laura and i add the link there for her to
     upload to YT, and she should put the description on yt like the other visualisers") */
  /* optional, and never "needed" by any step (14 Nov 2026, the bots: it made Laura's video step look
     blocked on Me Dá Seu Body, which has no visualiser) */
  F("visualiser", "Visualiser video (link)", "Visualiser", "link", "files", { fill: [], hint: "Optional. A download link to the visualiser video (Dropbox, Google Drive...). Laura uploads it to YouTube and writes the description like the other visualisers. It must start with https://" }),
  /* 17 Nov 2026 (Luke via Nova): the Spotify Canvas, Luke's; Atlas uploads it (step "canvas", only when there is one) */
  F("canvas", "Spotify Canvas video (link)", "Spotify Canvas", "link", "files", { hint: "Optional. A link to the Canvas video (the short loop on Spotify). Atlas uploads it in Spotify for Artists once the song shows there." }),
  F("folder", "Folder with the release files (link)", "Folder", "link", "files", { hint: "Optional. One shared folder with the master, the cover, stems and clips." }),
  F("language", "Language of the lyrics", "Language", "line", "stores", { required: true, hint: 'For example "Portuguese", "English", or "Instrumental".' }),
  F("explicit", "Explicit lyrics?", "Explicit", "choice", "stores", { required: true, choices: ["No", "Yes", "Clean version"], hint: "Yes if the lyrics swear or are sexual. RouteNote asks for it." }),
  F("genre", "Genre", "Genre", "line", "stores", { required: true, hint: 'The main store genre, for example "Dance" or "Electronic".' }),
  F("subgenre", "Second genre", "Second genre", "line", "stores", { hint: 'Optional, for example "House".' }),
  F("version", "Version (Original, Radio edit...)", "Version", "line", "stores", { hint: "Leave empty for the original." }),
  F("writers", "Writers: full legal names, who wrote music and who wrote lyrics", "Writers", "text", "stores", { required: true, max: 600, hint: 'One person per line, for example "Full Legal Name: music and lyrics". Legal names, not artist names.' }),
  F("producers", "Producers", "Producers", "line", "stores", { hint: "Optional. As they should be credited." }),
  F("featuring", "Featured artists", "Featured artists", "line", "stores", { hint: "Only artists credited in the title." }),
  /* round 3 (16 Nov 2026, Drop: Love You is co-primary, not "featuring") */
  F("primary", "Primary artists (when the song has more than one, exactly as in the stores)", "Primary artists", "line", "stores", { hint: 'Optional: only when another artist is a main artist too, for example "badscandal, Sample Singer".' }),
  /* required to send a SELF-RELEASE since 11 Nov 2026 (evening): it cannot be uploaded without it. A label
     release the label delivers doesn't use it (review, 11 Nov 2026); one we upload ourselves needs it for
     the upload. showWhen: the form shows it whatever the kind (requiredWhen alone would hide it). */
  F("copyright", "Copyright line (℗ and ©)", "Copyright line", "line", "stores", { requiredWhen: { field: "kind", equals: SELF_KIND }, showWhen: null, neededBy: "upload", hint: 'For example "℗ 2026 badscandal · © 2026 badscandal" (always lowercase). Drop needs it for the upload.' }),
  /* Luke's words only (11 Nov 2026): Verse puts them live, it never writes them (the guide: "never write,
     guess or copy lyrics"), so no bot fills this field */
  F("lyrics", "Lyrics, full text", "Lyrics", "text", "lyrics", { neededBy: "lyrics", max: 8000, hint: "The whole text, line by line, as sung. Verse puts them live in the stores." }),
  F("mood", "Mood (for the pitch)", "Mood", "line", "pitch", { neededBy: "pitch", hint: 'Can wait. For example "late night, euphoric".' }),
  F("instruments", "Instruments (for the pitch)", "Instruments", "line", "pitch", { neededBy: "pitch", hint: 'Can wait. For example "synths, drum machine, vocal chops".' }),
  F("story", "The song in two lines (for the pitch)", "The song in two lines", "text", "pitch", { neededBy: "pitch", max: 400, hint: "Can wait. What the song is about and why it matters, for Atlas's Spotify pitch." }),
  /* 26 Nov 2026 (Luke's Upcoming review): two optional Spotify extras for Atlas, off unless Luke says Yes here */
  F("videoPitch", "Pitch the music video to Spotify too?", "Video pitch", "choice", "pitch", { fill: [], choices: ["Yes", "No"], hint: "Only for an official music video or a performance, not a visualiser. Spotify takes it apart from the song's pitch. Yes adds Atlas's step \"Music video pitched to Spotify\"." }),
  F("thisIs", "Pin the song on its This Is playlist?", "This Is pin", "choice", "pitch", { fill: [], choices: ["Yes", "No"], hint: "Atlas asks Spotify to pin it on This Is badscandal after the pitch, once the song is out, if the profile can. One pin request at a time; about 3 days once the song is live." }),
  F("isrc", "ISRC", "ISRC", "line", "later", { fill: ["Drop"], max: 40, hint: "Drop fills it from RouteNote." }),
  F("upc", "UPC", "UPC", "line", "later", { fill: ["Drop"], max: 40, hint: "Drop fills it from RouteNote." }),
  F("storeStatus", "Status at the distributor", "Status at the distributor", "choice", "later", { fill: ["Drop"], choices: STORE_STATUS, hint: "Drop keeps it current with store_status (a rejection with RouteNote's reason). Every change is kept." }),
  F("spotifyTrack", "Spotify track link", "Spotify track link", "link", "later", { fill: ["Atlas", "Webmaster"], hint: "https://open.spotify.com/track/... once the song is out." }),
  /* Laura's RESULT, not her input (11 Nov 2026): never "missing" before her step, like the ISRC */
  F("video", "Video (link)", "Video", "link", "later", { fill: ["Laura"], hint: "Laura fills it once the video is scheduled." }),
  F("page", "Song page (link)", "Song page", "link", "later", { fill: ["Webmaster"], hint: "Webmaster fills it once the page is live: https://badscandal.com/<slug>" }),
  /* round 3 (16 Nov 2026, Verse): where the lyrics are on Musixmatch, kept by Verse */
  F("musixmatch", "Lyrics on Musixmatch", "Musixmatch", "choice", "later", { fill: ["Verse"], choices: ["not listed", "submitted", "pending", "live"], hint: "Verse keeps it current after the release: not listed (the song isn't on Musixmatch yet), submitted, pending (in review), live." }),
  /* 17 Nov 2026 (Luke, via Nova): his notes on the ads he set up for the song (the release page shows them) */
  F("adplan", "Ad plan (what you set up, and your notes)", "Ad plan", "text", "notes", { max: 1500, hint: "Optional. Your notes on the ads for this song: platforms, audience, budget, dates, what you set up." }),
  /* 17 Nov 2026 (Luke: Love You "went through RouteNote before HQ existed"): no pack needed, nothing chased */
  F("prehq", "Released through the distributor before HQ: no pack needed", "Before HQ", "choice", "notes", { choices: ["Yes"], hint: "Only for a song that already went to the distributor before HQ: its missing fields stop showing and no bot chases them." }),
  F("notes", "Anything else the team should know", "Notes", "text", "notes", { max: 1000, hint: "Optional." }),
];
/* null prototype (11 Nov 2026): "constructor", "toString" or "__proto__" sent as a pack key must be an
   unknown field, not something every plain object already has */
const FIELD = Object.assign(Object.create(null), Object.fromEntries(PACK_FIELDS.map((f) => [f.key, f])));
/* a pre-HQ song already went to RouteNote. Those fields are "not needed". The release-day link,
   the video and the lyrics stay live (18 Nov 2026). */
export const PREHQ_NOT_NEEDED = new Set(["kind", "label", "split", "distributor", "deal", "wav", "artwork", "folder", "language", "explicit", "genre", "subgenre", "version", "writers", "producers", "featuring", "primary", "copyright"]);
const STEP_LINK = { video: "video", page: "page", spotifyTrack: "live" };
/* v18, 21 Nov 2026 (Webmaster): the Spotify track link is required from the release day */
const trackDue = (f, o) => f.key === "spotifyTrack" && !!o.released;
export function packFieldView(f, pack, steps, o = {}) {
  const preHq = pack.prehq === "Yes";
  const pitchSkipped = (steps || []).some((s) => s.key === "pitch" && s.status === "skipped");
  let shown = f.key === "distributor" && !pack.distributor ? (distributorOf(pack) || "") : (pack[f.key] || "");
  let doneOn = "";
  const from = STEP_LINK[f.key];
  if (from) {
    const st = (steps || []).find((s) => s.key === from && s.status === "done" && s.link);
    /* the stored pack is left as Luke wrote it; an empty field shows the done step's link, and the day it was done */
    if (st && (!shown || shown === st.link)) { if (!shown) shown = st.link; doneOn = st.doneOn || ""; }
  }
  if (f.key === "notes" && shown && /pending moderation/i.test(shown)) {
    const st = String(o.storeStatus || "");
    if (st && !/pending|moderation|uploaded/i.test(st)) shown = String(shown).replace(/pending moderation/ig, st);
  }
  const routeSkip = preHq && PREHQ_NOT_NEEDED.has(f.key);
  const pitchSkip = pitchSkipped && f.neededBy === "pitch";
  const forNext = !!(o.nextKey && (requiredNow(f, pack) || f.neededBy === o.nextKey));
  const state = shown ? "" : routeSkip || pitchSkip ? "not needed" : trackDue(f, o) ? "missing (required)" : forNext && requiredNow(f, pack) ? "missing for next step" : requiredNow(f, pack) ? "missing (required)" : forNext ? "missing for next step" : f.neededBy ? `missing (needed for "${(STEP[f.neededBy] || {}).label || f.neededBy}")` : "optional";
  return { field: f.key, label: f.label, value: shown, ...(state ? { state } : {}), ...(doneOn ? { done_on: doneOn } : {}), filled_by: f.fill.length ? f.fill.join(" or ") + " (or Luke)" : LUKE_FIELDS.includes(f.key) ? "Luke" : "Luke (any bot may correct it with release_fill)" };
}
/* my_day schedule: never cut mid-word, never a past date, never a step that is already done (18 Nov 2026) */
export const MONDAY_SCHEDULE = "Steve and Kevin say WHY the top 3 beat the bottom 3 in one update at 10:00. Nova then sends Luke one recommendation on where the ad money goes next.";
const MONTH_NUM = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
function dateMentioned(line, today) {
  const m = /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.exec(String(line || ""));
  if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return "";
  const iso = `${today.slice(0, 4)}-${MONTH_NUM[m[2].toLowerCase()]}-${String(m[1]).padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso + "T12:00:00Z")) ? "" : iso;
}
function realWhenComplete(line, nextDate) {
  if (!nextDate) return String(line || "");
  return String(line || "").replace(/(\d+)\s+days?\s+before a release\b/gi, (_, n) => dayWords(addDays(nextDate, -Number(n))) || _);
}
function stepKeyOf(text) {
  const w = String(text || "").toLowerCase();
  if (/song page|page live/.test(w)) return "page";
  if (/spotify pitch|send the spotify pitch/.test(w)) return "pitch";
  if (/video scheduled/.test(w)) return "video";
  if (/upload to routenote/.test(w)) return "upload";
  if (/musixmatch|lyrics live/.test(w)) return "lyrics";
  if (/spotify link/.test(w)) return "live";
  return "";
}
function stepIsDone(releases, key, today) {
  if (!key) return false;
  const live = (releases || []).filter((r) => r && r.date && r.status !== "cancelled" && r.status !== "draft");
  const upcoming = live.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const next = (upcoming.length ? upcoming : live)[0];
  if (!next) return false;
  const st = (next.steps || []).find((s) => s.key === key);
  return !!(st && (st.status === "done" || st.status === "skipped"));
}
export function scheduleForMyDay(bot, schedule, o = {}) {
  const today = o.today || "";
  const defaults = ((DEFAULT_ROSTER.find((b) => b.name === bot) || {}).schedule) || [];
  const out = [];
  for (const item of schedule || []) {
    const rawTime = String((item && item.time) || "");
    let time = rawTime, what = String((item && item.what) || "");
    const blob = `${time} ${what}`;
    if (/what engages best|holds on ti|add them/i.test(blob)) { out.push({ time: "Monday 10:00", what: MONDAY_SCHEDULE }); continue; }
    for (const d of defaults) {
      if (what && d.what.toLowerCase().startsWith(what.toLowerCase()) && what.length >= 4 && what.length < d.what.length) what = d.what;
      if (time && d.time.toLowerCase().startsWith(time.toLowerCase()) && /[a-z]$/i.test(time) && time.length < d.time.length) time = d.time;
    }
    if (/\ba rel(?!ease\b)/i.test(time) || /\ba rel(?!ease\b)/i.test(what)) {
      const d = defaults.find((x) => /before a release/i.test(x.time)) || defaults.find((x) => stepKeyOf(x.what));
      if (d) { if (/\ba rel/i.test(time) || time.length < 8) time = d.time; if (/\ba rel/i.test(what) || what.length < 8) what = d.what; }
    }
    /* lyrics are after the release, within 7 days, never "N days before" (18 Nov 2026 night test) */
    if (/lyric|musixmatch/i.test(`${time} ${what}`) && /\d+\s*days?\s*before/i.test(`${time} ${what}`)) {
      time = "within 7 days after the release";
      const lyric = defaults.find((x) => /musixmatch|lyric/i.test(x.what));
      if (lyric && lyric.what) what = lyric.what;
    }
    time = realWhenComplete(time, o.nextDate || "");
    const key = stepKeyOf(`${time} ${what}`);
    /* a stored daily clock line (09:20) stays. A release step whose time was filled in is dropped once that step is done. */
    if (stepIsDone(o.releases, key, today) && !/^\d{2}:\d{2}$/.test(rawTime)) continue;
    const when = dateMentioned(time, today) || dateMentioned(what, today);
    if (/^done\b/i.test(what) && o.duty && o.duty.status && o.duty.status !== "done") {
      what = o.duty.status === "blocked" && o.duty.blocker ? `blocked: ${o.duty.blocker}` : (o.duty.status || what);
      time = "today";
    }
    if (when && when < today) {
      if (!what || /\ba rel/i.test(what)) continue;
      out.push({ time: "late", what: clipWords(what, 240) });
      continue;
    }
    out.push({ time: clipWords(time, 120), what: clipWords(what, 240) });
  }
  /* a stored roster that only lists "Release day" still gets the daily clock check from the built-in card */
  for (const d of defaults) {
    if (!/^\d{2}:\d{2}$/.test(d.time)) continue;
    if (out.some((x) => x.time === d.time)) continue;
    if (stepIsDone(o.releases, stepKeyOf(`${d.time} ${d.what}`), today)) continue;
    out.unshift({ time: d.time, what: clipWords(d.what, 240) });
  }
  return out;
}
/* a note to everyone leaves my_day once it is handled, superseded, or older than two days with a newer state */
export function noteStillCurrent(m, o = {}) {
  if (!m || m.to !== "all" || m.resolved) return false;
  const at = Date.parse(m.at || "");
  if (!isFinite(at)) return false;
  const age = (o.now || 0) - at;
  const text = m.text || "";
  const rel = (o.releases || []).find((r) => mentionsSong(text, r.title));
  if (rel && rel.pack && rel.pack.prehq === "Yes" && /missing|master|artwork|language|wav/i.test(text)) return false;
  if (rel && /pending moderation/i.test(text)) {
    const log = rel.storeLog || (rel.store && rel.store.history) || [];
    const st = (rel.store && rel.store.status) || (log.length ? log[0].status : "");
    if (st && !/pending|moderation|uploaded/i.test(st)) return false;
  }
  if (age > 2 * 86400000 && rel) {
    const updated = Date.parse(rel.updatedAt || "") || 0;
    const log = rel.storeLog || (rel.store && rel.store.history) || [];
    const newerLog = log.some((e) => Date.parse(e.at || "") > at || (e.on && String(m.at || "").slice(0, 10) && e.on > String(m.at).slice(0, 10)));
    if (updated > at || newerLog || (rel.pack && rel.pack.prehq === "Yes")) return false;
  }
  return age <= 4 * 86400000;
}
/* days = how many days before the release day the step is due. after = a step that must be done (or
   skipped) first: until then this one is WAITING, never late (11 Nov 2026, Luke: "it says spotify pitch
   sent [late] but it didn't get sent because the song hasn't shown in spotify for artists yet"). */
export const RELEASE_STEPS = [
  { key: "upload", label: "Uploaded to RouteNote with the release date", owner: "Drop", days: 21 },
  { key: "approved", label: "Approved by RouteNote", owner: "Drop", days: 16 },
  /* waits for RouteNote's approval (16 Nov 2026, Atlas: Love You showed "due today" while RouteNote still had
     it In Review); a label release skips the approval, so it never waits */
  { key: "spotify", label: "Showing as upcoming in Spotify for Artists", owner: "Atlas", days: 15, after: "approved" },
  { key: "pitch", label: "Spotify pitch sent", owner: "Atlas", days: 14, after: "spotify", asap: true },
  /* 26 Nov 2026 (Luke's Upcoming review): two optional Spotify extras, Atlas's, OFF unless Luke switches them on for
     the song in the pack (optIn: that field is "Yes"). Spotify takes a song pitch and a video pitch separately: only
     for an official music video or a performance, never a visualiser. */
  { key: "video_pitch", label: "Music video pitched to Spotify", owner: "Atlas", days: 7, after: "spotify", optIn: "videoPitch" },
  /* 17 Nov 2026: only when the pack has a Canvas link (needs); once the song shows in Spotify for Artists, by a week after the release */
  { key: "canvas", label: "Spotify Canvas uploaded", owner: "Atlas", days: -7, after: "spotify", needs: "canvas" },
  { key: "page", label: "Song page live on badscandal.com", owner: "Webmaster", days: 7 },
  /* YouTube on a schedule (16 Nov 2026, Luke: "the day a new song releases the upload is released or scheduled
     in advance goal is two per month"): scheduled a week ahead, public on the release day */
  { key: "video", label: "YouTube video scheduled for the release day", owner: "Laura", days: 7 },
  /* the ads come AFTER the release, made with Luke (16 Nov 2026, Luke: "ads should not be made by forge himself
     i should help oversee that always after a release goes live ... we may make multiple sets"): waiting until
     the release day (and the song page: they link to it), due two days after it */
  { key: "ads", label: "Ads made with Luke, after the release", owner: "Forge", days: -2, after: "page", fromRelease: true },
  { key: "live", label: "Release day: Spotify link on the song page and the home card", owner: "Webmaster", days: 0 },
  /* the lyrics come AFTER the release (15 Nov 2026, Luke: they go on only once the song is on Musixmatch,
     "watching for release on musixmatch immediately after release"): waiting until the
     release day (fromRelease), then due a week after it. The teaser steps (batch 3) are gone (15 Nov 2026,
     Luke: "remove all the teaser clips fully im going to build a new section for that later"). */
  { key: "lyrics", label: "Lyrics live on Musixmatch", owner: "Verse", days: -7, fromRelease: true },
  /* 26 Nov 2026: the This Is pin (Spotify for Artists' Artist Pick on the This Is playlist), after the pitch, once the
     song is out, when the profile is eligible. One pin request at a time; it takes about 3 days once the song is live. */
  { key: "thisis", label: "Pinned to This Is on Spotify", owner: "Atlas", days: -3, after: "pitch", fromRelease: true, optIn: "thisIs" },
];
const STEP = Object.assign(Object.create(null), Object.fromEntries(RELEASE_STEPS.map((s) => [s.key, s])));
/* skipped (11 Nov 2026): a step that does not apply (the label delivers it; the song was already out).
   Never late, never open. Only Luke, Claude and Nova skip a step, always with a note. */
export const STEP_STATUS = ["todo", "working", "done", "blocked", "skipped"];
const finished = (s) => !!s && (s.status === "done" || s.status === "skipped");
export const LABEL_NOTE = "The label delivers this one";
export const OUT_NOTE = "Already out when it was recorded";
export const PITCHED_NOTE = "The pitch was sent before this step existed";
/* the steps whose work carries the release day OUTSIDE the desk (the store, YouTube, the song page):
   when the day moves after they are done, they have to be changed there too */
const DATED_OUTSIDE = ["upload", "video", "page", "live"];
export const RELEASE_STATUS = ["draft", "scheduled", "cancelled"];
const REL_KEY = "releases.json";
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const isDay = (d) => DAY.test(d || "") && !Number.isNaN(Date.parse(d + "T12:00:00Z")) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
/* "2026-12-11" -> "Fri 11 Dec" (what a bot and Luke read; the ISO date travels next to it) */
export const dayWords = (d) => (isDay(d) ? `${WEEKDAY[new Date(d + "T12:00:00Z").getUTCDay()]} ${Number(d.slice(8, 10))} ${MONTH[Number(d.slice(5, 7)) - 1]}` : "");
/* a song's name compared without accents, case, spaces or signs: "Me Dá Seu Body" = "me da seu body" = "medaseubody" */
export const songKey = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const releaseId = (title) => songKey(title).slice(0, 40);
/* Is it the same song? (fixed 11 Nov 2026, review) A title with no Latin letter or digit ("Ночь", an emoji)
   has an EMPTY songKey, and "" === "" made every such title the same song. Those are compared by their
   own words instead (lower case, spaces trimmed); an empty title is never the same as anything. */
const ownWords = (s) => String(s == null ? "" : s).normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
export function sameSong(a, b) {
  const ka = songKey(a), kb = songKey(b);
  if (ka || kb) return ka === kb;
  return ownWords(a) !== "" && ownWords(a) === ownWords(b);
}
/* the part of a sighting's key that names the song: its songKey, or for a title with no Latin letter or
   digit a short hash of its own words (ASCII, so two such songs never share one key or one page id) */
function titlePart(title) {
  const k = songKey(title);
  if (k) return k;
  let h = 2166136261;
  for (const ch of ownWords(title)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return "t" + h.toString(36);
}
const filled = (v) => v != null && String(v).trim() !== "";
const lukeOrClaude = (by, what) => { if (by !== "Luke" && by !== "Claude") fail(`Only Luke or Claude can ${what}. If something about this release needs changing, send Luke a message.`, "not_allowed"); };
const joinWords = (list) => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]);

/* ---------- the deal (11 Nov 2026): self-release or with a label, and the split ---------- */
/* is this field required for THIS pack? (requiredWhen: the label and the split only "With a label") */
export const requiredNow = (f, pack) => !!f.required || (!!f.requiredWhen && (pack || {})[f.requiredWhen.field] === f.requiredWhen.equals);
/* who delivers it: what the pack says, else RouteNote for a self-release and the label for a label
   release; "" while the kind is not recorded */
export function distributorOf(pack) {
  const p = pack || {};
  /* a self-release is always ours (RouteNote): a distributor typed while it was a label release doesn't count */
  if (p.kind === SELF_KIND) return SELF_DISTRIBUTOR;
  if (filled(p.distributor)) return p.distributor;
  return p.kind === LABEL_KIND ? p.label || "the label" : p.kind === SELF_KIND ? SELF_DISTRIBUTOR : "";
}
/* a label release the label delivers itself: our RouteNote upload and approval don't apply */
export const labelDelivers = (pack) => !!pack && pack.kind === LABEL_KIND && !/routenote/i.test(pack.distributor || "");
/* what /hq's Songs card and the board show: { kind, label, split, distributor, id }. kind "" = a desk
   record exists but whose release it is was never recorded (releases from before 11 Nov 2026). */
export const dealOf = (r) => { const p = r.pack || {}; return { kind: p.kind || "", label: p.label || "", split: p.split || "", distributor: distributorOf(p), id: r.id }; };

/* every pack value through the same cleaners as the rest of the desk, then the secrets guard (the
   lyrics too: ordinary words like "password" or a number in a line pass, a real "password: x1y2z3"
   doesn't) */
export function packValue(key, v) {
  const f = FIELD[key];
  if (!f) fail(`"${clean(key, 40)}" is not a field of the release pack. The fields are: ${PACK_FIELDS.map((x) => x.key).join(", ")}.`);
  if (v == null) return "";
  if (typeof v !== "string" && typeof v !== "number") fail(`${f.short} must be written as text.`);
  let out;
  if (f.kind === "link") {
    const s = clean(v, 400);
    if (!s) return "";
    out = httpsLink(s);
    if (!out) fail(`${f.short} must be a link that starts with https:// (copy it from the browser's address bar). Nothing was saved.`);
  } else if (f.kind === "choice") {
    const s = clean(v, 40);
    if (!s) return "";
    out = f.choices.find((c) => low(c) === low(s)) || (f.key === "storeStatus" ? storeWord(s) || undefined : undefined);
    if (!out) fail(`${f.short} must be one of: ${f.choices.join(", ")}.`);
  } else out = f.kind === "text" ? cleanText(v, f.max) : clean(v, f.max);
  packSecrets(f, out);
  return out;
}
/* The refusal says WHICH line, its digits hidden, and what to do: whoever filled it (Luke, Claude or a
   bot) can act on it. "Ask Luke" is no use to Verse (fixed 11 Nov 2026). */
function packSecrets(f, out) {
  const lines = String(out).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const what = secretIn(lines[i], { lyric: f.key === "lyrics" });
    if (!what) continue;
    const q = clean(lines[i], 60).replace(/\d/g, "•");
    fail(`${f.short}${lines.length > 1 ? `, line ${i + 1}` : ""} ("${q}${lines[i].trim().length > 60 ? "…" : ""}") looks like ${what}. Nothing was saved. Passwords, codes, keys, card and bank account numbers never go in the release pack: take that out and save again.`, "secret");
  }
  if (secretIn(out, { lyric: f.key === "lyrics" })) noSecrets(out);
}

/* The steps, dated back from the release day. A due date already past becomes TODAY: a release sent
   late is compressed, never born late. tight = sent fewer than 21 days before its day.
   o.labelDelivers: the RouteNote upload and approval are "skipped" (the label delivers it).
   o.alreadyOut: a song recorded after it came out (for its deal): every step skipped, no dates. */
/* Webmaster's song page (14 Nov 2026, Luke: "web masters job is to create the link for the song before it
   comes out … in order of what song is next and one week after the previous song releases"): due a week
   after the previous song's release day (that song has had its week as "Out now"), never later than the
   day before its own release; with no song before it, a week before its own day. Never in the past. */
/* never later than a week before its own day (16 Nov 2026: Love You is 3 days after Me Dá Seu Body, and its
   page came due the day before release, too late for anything that links to it) */
export function pageDue(date, prevDate, today) {
  let want = isDay(prevDate) ? addDays(prevDate, 7) : addDays(date, -7);
  if (want > addDays(date, -7)) want = addDays(date, -7);
  return want < today ? today : want;
}
/* the release that comes out last before `date` (scheduled, not recorded-after-it-came-out), not `id` */
export function prevReleaseDate(list, id, date) {
  const before = (list || []).filter((x) => x && x.id !== id && x.status === "scheduled" && !x.alreadyOut && isDay(x.date) && x.date < date).map((x) => x.date).sort();
  return before.length ? before[before.length - 1] : null;
}
/* after a release is sent, moved or cancelled: every song page not started yet follows the release order,
   and the one-pitch rule is applied again. Returns the ids of the releases it changed. */
function reorderPages(list, today, at = null) {
  const changed = new Set();
  for (const r of list || []) {
    if (!r || r.status !== "scheduled" || r.alreadyOut || !isDay(r.date)) continue;
    const st = (r.steps || []).find((x) => x.key === "page");
    if (st && st.status === "todo") { const due = pageDue(r.date, prevReleaseDate(list, r.id, r.date), today); if (st.due !== due) { st.due = due; changed.add(r.id); } }
  }
  for (const id of pitchRule(list, today, at)) changed.add(id);
  return [...changed];
}
/* ONE pitch in two weeks (16 Nov 2026, Luke: "only one song can be pitched in two weeks so for instance if one
   song is releasing and we're pitching that and one song is out a few days later we can't pitch that"). In
   release order, a song out less than 14 days after the last song that IS pitched (or to be) has its pitch
   skipped, saying why (rule "one-pitch"); when that stops being true (a move, a cancel) it opens again. A pitch
   already working, blocked or done is never touched. Returns the ids changed. */
export const PITCH_GAP_DAYS = 14;
const ONE_PITCH = "one-pitch";
const pitchNote = (t, d) => `Not pitched: ${t} (out ${dayWords(d)}) is the song pitched in these two weeks, and Spotify takes one pitch at a time (Luke, 16 Nov 2026)`;
function pitchRule(list, today, at = null) {
  const rel = (list || []).filter((r) => r && r.status === "scheduled" && !r.alreadyOut && isDay(r.date)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const changed = [];
  let last = null;
  for (const r of rel) {
    const p = (r.steps || []).find((x) => x.key === "pitch");
    if (!p) continue;
    const byRule = p.status === "skipped" && p.rule === ONE_PITCH;
    const clash = last && daysBetween(last.date, r.date) < PITCH_GAP_DAYS;
    if (clash && (p.status === "todo" || byRule)) {
      const note = pitchNote(last.title, last.date);
      if (p.status !== "skipped" || p.note !== note) { Object.assign(p, { status: "skipped", note, rule: ONE_PITCH }); changed.push(r.id); if (at) logIt(r, at, "HQ", `HQ skipped the pitch: ${last.title} is the song pitched in these two weeks`); }
    } else if (!clash && byRule) {
      p.status = "todo"; p.note = ""; delete p.rule;
      if (p.due && p.due < today) p.due = today;
      changed.push(r.id);
      if (at) logIt(r, at, "HQ", "HQ opened the pitch again: no other song is pitched in these two weeks");
    }
    if (p.status !== "skipped") last = r;
  }
  return changed;
}
const NEEDS_NOTE = "No Spotify Canvas link in the pack (Luke adds one if there is a Canvas)";
/* an optional step Luke has not switched on for the song (26 Nov 2026) */
export const OPT_NOTE = "Off for this song: Luke switches it on in the release form";
/* does a step apply to this pack? the Canvas only with its link; an optional step only when switched on */
const stepApplies = (def, pack) => !def || (def.needs ? filled((pack || {})[def.needs]) : def.optIn ? low((pack || {})[def.optIn]) === "yes" : true);
const offNote = (def) => (def.optIn ? OPT_NOTE : NEEDS_NOTE);
/* the field that switches a step on or off, and the steps it switches */
const fieldOf = (def) => def.needs || def.optIn || "";
/* after a pack change: a step whose field was filled (or switched on) applies again, one whose field was cleared (or
   switched off) is skipped; an optional step a release sent before it existed is added in its place */
function syncFieldSteps(r, keys, today) {
  r.steps = r.steps || [];
  for (const def of RELEASE_STEPS) {
    const field = fieldOf(def);
    if (!field || !keys.includes(field)) continue;
    const on = stepApplies(def, r.pack), st = r.steps.find((x) => x.key === def.key);
    const dueNow = () => { if (!isDay(r.date)) return null; const want = addDays(r.date, -def.days); return want < today ? today : want; };
    if (!st) {
      if (!def.optIn || !on || r.status !== "scheduled" || r.alreadyOut) continue;
      const order = RELEASE_STEPS.map((x) => x.key), mine = order.indexOf(def.key);
      let at = r.steps.length;
      for (let i = 0; i < r.steps.length; i++) { const k = order.indexOf(r.steps[i].key); if (k > mine) { at = i; break; } }
      r.steps.splice(at, 0, { key: def.key, label: def.label, owner: def.owner, due: dueNow(), status: "todo", note: "", link: "", at: null, by: null });
      continue;
    }
    const offSkip = st.status === "skipped" && (def.optIn ? st.note === OPT_NOTE : canvasSkipNote(st.note));
    if (on && offSkip) { st.status = "todo"; st.note = ""; const d = dueNow(); if (d) st.due = d; }
    else if (!on && st.status === "todo") { st.status = "skipped"; st.note = offNote(def); }
  }
}
/* a step skipped only because its link was missing comes back when the link is added (18 Nov 2026) */
function canvasSkipNote(note) {
  const n = String(note || "");
  return n === NEEDS_NOTE || /no .{0,80}link|because no link/i.test(n);
}
export function scheduleSteps(date, today, o = {}) {
  if (o.alreadyOut) return { steps: RELEASE_STEPS.map((s) => ({ key: s.key, label: s.label, owner: s.owner, due: null, status: "skipped", note: OUT_NOTE, link: "", at: null, by: null })), tight: false };
  const steps = RELEASE_STEPS.map((s) => {
    const want = addDays(date, -s.days);
    const skip = o.labelDelivers && (s.key === "upload" || s.key === "approved");
    const noNeed = !stepApplies(s, o.pack); /* the Canvas step without a Canvas link; an optional step not switched on */
    const due = s.key === "page" ? pageDue(date, o.prevDate, today) : want < today ? today : want;
    return { key: s.key, label: s.label, owner: s.owner, due, status: skip || noNeed ? "skipped" : "todo", note: skip ? LABEL_NOTE : noNeed ? offNote(s) : "", link: "", at: null, by: null };
  });
  /* Spotify for Artists is due 3 days after RouteNote's approval, not on the approval day (18 Nov 2026).
     A label release skips approval, so its Spotify step keeps its own day. */
  const ap = steps.find((s) => s.key === "approved"), sp = steps.find((s) => s.key === "spotify");
  if (ap && sp && ap.status !== "skipped" && sp.status !== "skipped" && isDay(ap.due)) {
    const want = addDays(ap.due, 3);
    sp.due = want < today ? today : want;
  }
  return { steps, tight: daysBetween(today, date) < 21 };
}
/* a step that can't start yet: its `after` step is not finished (the pitch before the song shows in
   Spotify for Artists; the ads before the song page is live), or (fromRelease) the release day hasn't come
   (the lyrics, 15 Nov 2026). A release from before 11 Nov 2026 has no spotify step: its pitch never waits. */
const RELEASE_DAY = { key: "release", label: "the release day", owner: "" };
function waitingFor(steps, s, date, today) {
  if (finished(s) || !STEP[s.key]) return null;
  if (STEP[s.key].fromRelease && isDay(date) && isDay(today) && today < date) return RELEASE_DAY;
  const after = STEP[s.key].after;
  if (!after) return null;
  const a = steps.find((x) => x.key === after);
  return a && !finished(a) ? a : null;
}
const WAIT_WORDS = { spotify: "waiting: the song is not in Spotify for Artists yet", page: "waiting: the song page is not live yet (the ads link to it)",
  approved: "waiting: RouteNote has not approved it yet", release: "waiting: starts on the release day, once the song shows on Musixmatch" };
const ADS_WAIT = "waiting: the ads are made with Luke once the song is out";
const waitWords = (a, s) => (a.key === "release" && s && s.key === "ads" ? ADS_WAIT : WAIT_WORDS[a.key] || `waiting for "${a.label}"`);
/* the moment a step is done (or skipped), the steps that waited for it become ordinary steps: the pitch
   (asap) is due TODAY, the day the song shows in Spotify for Artists (14 Nov 2026, Luke: "spotify pitch
   should be sent immediately when the song becomes available in spotify"); any other step keeps its own
   day, and only a day already gone becomes today (never born late) */
function freeWaiting(r, key, today) {
  for (const s of r.steps || []) if (STEP[s.key] && STEP[s.key].after === key && !finished(s) && s.due) s.due = !STEP[s.key].asap && s.due > today ? s.due : today;
}
/* The desk's releases follow the pipeline as it is now (15 Nov 2026, Luke). A release sent before it:
   - loses the teaser steps (Luke: "remove all the teaser clips fully"), whatever their state;
   - gets the lyrics step after the release: renamed, due a week after the release day (today if that has
     passed), and a lyrics step blocked because the song isn't on Musixmatch yet is open again (Luke: "hes
     not actually block[ed] the song just doesn't exist yet"); a finished one is only renamed;
   - has its steps in the pipeline's order.
   Recognised by its steps (a teaser step, or the old "Lyrics live" label), so it runs once per release. */
const RETIRED_STEPS = ["teasers", "teaser_tiktok", "teaser_instagram", "teaser_youtube"];
const OLD_LYRICS = "Lyrics live";
const needsUpgrade = (r) => !!r && Array.isArray(r.steps) && r.steps.some((s) => RETIRED_STEPS.includes(s.key) || (s.key === "lyrics" && s.label === OLD_LYRICS));
function upgradeOne(r, today, at) {
  if (!needsUpgrade(r)) return false;
  const gone = r.steps.filter((s) => RETIRED_STEPS.includes(s.key));
  r.steps = r.steps.filter((s) => !RETIRED_STEPS.includes(s.key));
  const ly = r.steps.find((s) => s.key === "lyrics");
  let lyWords = "";
  if (ly && ly.label === OLD_LYRICS) {
    ly.label = STEP.lyrics.label;
    if (!finished(ly) && r.status === "scheduled" && !r.alreadyOut && isDay(r.date)) {
      const want = addDays(r.date, -STEP.lyrics.days);
      ly.due = want < today ? today : want;
      if (ly.status === "blocked") { ly.status = "todo"; ly.note = ""; }
      lyWords = `the lyrics go on Musixmatch after the release (due ${dayWords(ly.due)})`;
    }
  }
  const order = RELEASE_STEPS.map((x) => x.key), at_ = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
  r.steps.sort((x, y) => at_(x.key) - at_(y.key));
  const said = [gone.length ? "took off the teaser steps" : "", lyWords].filter(Boolean);
  if (said.length) logIt(r, at, "HQ", `HQ ${joinWords(said)} (Luke, 15 Nov 2026)`);
  return true;
}
/* Once per release: reads first and writes only when a release still has the old steps, so calling it
   before every answer costs one read. Returns the releases changed. */
export async function upgradeReleases(store, now) {
  const today = spDay(now), at = new Date(now).toISOString();
  const list = await listReleases(store);
  if (!tidyAll(JSON.parse(JSON.stringify(list)), today, at).length) return { changed: [] };
  return mutate(store, REL_KEY, [], (rows) => {
    const ids = tidyAll(rows, today, at);
    const changed = rows.filter((r) => ids.includes(r.id)).map((r) => ({ id: r.id, title: r.title }));
    return changed.length ? { value: { changed } } : { skip: true, value: { changed } };
  });
}
/* everything a release on the desk is brought up to (15 and 16 Nov 2026); each part changes something only
   once, so a desk that is already up to date is never written */
const OLD_ADS = "Ad drafts ready, inside the cap", OLD_VIDEO = "Video scheduled on YouTube", OLD_APPROVED = "Approved by RouteNote (nothing waiting)";
function healOne(r, today, at) {
  if (!r || !Array.isArray(r.steps)) return false;
  const said = [];
  /* the step's name only (18 Nov 2026: "(nothing waiting)" read as noise on Luke's card); no log line */
  let renamed = false;
  for (const x of r.steps) if (x && x.key === "approved" && x.label === OLD_APPROVED) { x.label = STEP.approved.label; renamed = true; }
  /* the song page step done with its link: the pack's page says it too (16 Nov 2026, Verse) */
  const pg = r.steps.find((s) => s.key === "page");
  if (pg && pg.status === "done" && httpsLink(pg.link) && !filled((r.pack || {}).page)) { r.pack = r.pack || {}; r.pack.page = httpsLink(pg.link); said.push("put the song page's link in the pack"); }
  /* the ads, made with Luke after the release (16 Nov 2026) */
  const ad = r.steps.find((s) => s.key === "ads");
  if (ad && ad.label === OLD_ADS) {
    ad.label = STEP.ads.label;
    if (!finished(ad) && r.status === "scheduled" && !r.alreadyOut && isDay(r.date)) { const want = addDays(r.date, -STEP.ads.days); ad.due = want < today ? today : want; }
    said.push(`the ads are made with Luke after the release${ad.due ? ` (due ${dayWords(ad.due)})` : ""}`);
  }
  /* a release missing a step of the pipeline gets it (17 Nov 2026: Me Dá Seu Body had no YouTube step), dated as if it
     had been sent with it; a step done long ago elsewhere is never invented as done */
  /* only a song not out yet; never the Spotify for Artists step (an old release gets that one when Luke moves it: its
     pitch may have gone out already, 11 Nov 2026) */
  if (r.status === "scheduled" && !r.alreadyOut && isDay(r.date) && r.date >= today) {
    const have = new Set(r.steps.map((s) => s.key)), add = RELEASE_STEPS.filter((x) => !have.has(x.key) && x.key !== "spotify" && !x.optIn); /* 26 Nov 2026: an optional step comes only when Luke switches it on (syncFieldSteps) */
    if (add.length) {
      const fresh = scheduleSteps(r.date, today, { labelDelivers: labelDelivers(r.pack), pack: r.pack }).steps;
      for (const x of add) r.steps.push(fresh.find((y) => y.key === x.key));
      const order = RELEASE_STEPS.map((x) => x.key);
      r.steps.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
      said.push(`added the step${add.length === 1 ? "" : "s"} ${joinWords(add.map((x) => `"${x.label}"`))}`);
    }
  }
  const vd = r.steps.find((s) => s.key === "video");
  if (vd && vd.label === OLD_VIDEO) { vd.label = STEP.video.label; said.push("the YouTube video goes public on the release day"); }
  if (said.length) logIt(r, at, "HQ", `HQ: ${joinWords(said)} (Luke, 16 Nov 2026)`);
  return said.length > 0 || renamed;
}
function tidyAll(rows, today, at) {
  const ids = new Set();
  for (const r of rows) { if (upgradeOne(r, today, at)) ids.add(r.id); if (healOne(r, today, at)) ids.add(r.id); }
  for (const id of pitchRule(rows, today, at)) ids.add(id);
  return [...ids];
}
/* label release or not, after a change of the pack on a release already sent: the upload and the
   approval follow the deal (only while nobody has started them) */
function applyDeal(r, today) {
  if (r.status !== "scheduled" || r.alreadyOut) return [];
  const lab = labelDelivers(r.pack), changed = [];
  for (const s of r.steps || []) {
    if (s.key !== "upload" && s.key !== "approved") continue;
    if (lab && s.status === "todo") { s.status = "skipped"; s.note = LABEL_NOTE; changed.push(s.label); }
    /* ours again: never born late (review, 11 Nov 2026), like a release sent late */
    else if (!lab && s.status === "skipped" && s.note === LABEL_NOTE) { s.status = "todo"; s.note = ""; if (today && s.due && s.due < today) s.due = today; changed.push(s.label); }
  }
  return changed;
}
/* What Drop is told when the deal changes after the song went to the team (review, 11 Nov 2026: his steps
   moved without a word, and an upload he had started stayed "working" on a song the label delivers).
   "" when nothing of his changed. */
function dealNews(r, by, moved) {
  const up = (r.steps || []).find((s) => s.key === "upload");
  const started = up && (up.status === "working" || up.status === "done") ? up.status : "";
  const lab = labelDelivers(r.pack);
  if (!moved.length && !(lab && started)) return "";
  const head = `${by} changed whose release ${r.title} is (out ${dayWords(r.date)}): `;
  if (!lab) return head + `we deliver it now, through ${distributorOf(r.pack)}. ${joinWords(moved)} ${moved.length === 1 ? "is" : "are"} yours again: the dates are in my_day.`;
  return head + `${r.pack.label || "the label"} delivers it to the stores, not us.` + (moved.length ? ` ${joinWords(moved)} ${moved.length === 1 ? "is" : "are"} skipped.` : "") +
    (started ? ` "${up.label}" is already ${started}: stop, and tell Luke on the desk whether it went to RouteNote, so the song is not delivered twice.` : " Do not upload it to RouteNote.");
}

/* A song recorded only for its deal (already out): it needs the deal, not the files. A draft whose day
   has passed is recorded this way when it is sent. */
const outAlready = (r, today) => !!r.alreadyOut || (r.status === "draft" && isDay(r.date) && r.date < today);

/* ---------- Released (29 Nov 2026, Songs; Luke: "released means it's out bots should be able to trigger that") ----------
   "Released" is a state somebody confirms, not a date passing. A release sent to the team is one of:
     coming       its release day is still ahead
     unconfirmed  its release day is today or past and nobody has confirmed it is out
     out          confirmed: r.out = { on, by, link, at } (markReleased: Drop, Atlas, Webmaster, Nova or Luke), or
                  the live step is done with a Spotify link (on the step or in the pack) and its day has come, or
                  it was recorded as already out, or it went to the distributor before HQ and its day has come
   A draft or a cancelled release is never unconfirmed or out here (the page shows those by their status).
   dayCame keeps the old meaning of the view's `released` ("the day has come") for the rules that need it. */
export const SPOTIFY_TRACK_LINK = /^https:\/\/open\.spotify\.com\/(intl-[a-z]+\/)?track\/([A-Za-z0-9]{10,30})/;
export const RELEASE_MARKERS = ["Drop", "Atlas", "Webmaster", "Nova", "Luke"];
export const RELEASE_UNMARKERS = ["Nova", "Luke"];
const onSpotify = (v) => /^https:\/\/open\.spotify\.com\//.test(String(v || ""));
const outRecord = (r) => (r && r.out && typeof r.out === "object" && isDay(r.out.on) ? { on: r.out.on, by: r.out.by || "", link: r.out.link || "", at: r.out.at || null } : null);
export function outStateOf(r, today) {
  const date = r && isDay(r.date) ? r.date : null;
  const sent = !!r && r.status === "scheduled";
  const dayCame = sent && !!date && date <= today;
  const out = sent ? outRecord(r) : null;
  const pack = (r && r.pack) || {};
  const live = sent && dayCame && (r.steps || []).some((s) => s.key === "live" && s.status === "done" && (onSpotify(s.link) || onSpotify(pack.spotifyTrack)));
  const how = !sent ? "" : out ? "marked" : r.alreadyOut ? "alreadyOut" : live ? "live" : dayCame && pack.prehq === "Yes" ? "prehq" : "";
  return { outState: how ? "out" : dayCame ? "unconfirmed" : "coming", out, dayCame, how };
}
/* the day has come: the new field, or the old boolean on a view made before it existed */
const viewDayCame = (v) => (v && v.dayCame != null ? !!v.dayCame : !!(v && v.released));

/* L7 (18 Nov 2026): the Spotify editorial pitch, as HQ shows it. HQ never pitches and never calls
   Spotify. Atlas sends the pitch in Spotify for Artists and records the day; after release he records
   each editorial playlist he sees there. Status is not pitched, pitched (with the day), or missed
   (the deadline passed and it was not sent). A song the one-pitch rule skipped is not pitched, and
   it is not missed. Deadline = 7 days before release. The warning runs from 14 days out, while there
   is still time. */
export const PITCH_DEADLINE_DAYS = 7;
export const PITCH_WARN_DAYS = 14;
export const PITCH_RECENT_DAYS = 28; /* a playlist add still shows for a month after release */
export const PITCH_LOGGERS = ["Atlas", "Nova", "Claude", "Luke"];
const EDITORIAL_CAP = 24;
/* "Pitch: not this time. Me Dá Seu Body (out Tue 24 Nov) has the pitch for these two weeks…" (18 Nov 2026: it read
   "Pitch: not pitched: … (Luke, 16 Nov 2026)" on Luke's card) */
function skipLine(note) {
  const n = String(note || "").replace(/\s*\(Luke, \d{1,2} \w{3} \d{4}\)\s*$/, "");
  const m = n.match(/^Not pitched: (.+) is the song pitched in these two weeks, and Spotify takes one pitch at a time$/);
  if (m) return `Pitch: not this time. ${m[1]} has the pitch for these two weeks, and Spotify takes one pitch at a time.`;
  return n ? `Pitch: ${n.charAt(0).toLowerCase()}${n.slice(1)}` : "Pitch: not pitched";
}
const pitchStepOf = (v) => ((v && v.steps) || []).find((s) => s.key === "pitch") || null;
const pitchedOnOf = (p) => (p && p.status === "done" ? (isDay(p.doneOn) ? p.doneOn : (p.at ? spDay(Date.parse(p.at)) : "")) : "");
const samePlay = (a, b) => { const ka = songKey(a), kb = songKey(b); return ka || kb ? ka === kb : ownWords(a) !== "" && ownWords(a) === ownWords(b); };
export function editorialOf(r) {
  return (Array.isArray(r && r.editorial) ? r.editorial : [])
    .filter((e) => e && isDay(e.date) && clean(e.name, 80))
    .map((e) => ({ name: clean(e.name, 80), date: e.date, by: clean(e.by, 40) }))
    .slice(-EDITORIAL_CAP);
}
export function pitchOf(v, today, editorial = null) {
  const eds = editorial || editorialOf(v);
  if (!v || v.status === "cancelled" || v.status === "draft") return null;
  const pitch = pitchStepOf(v);
  if (v.alreadyOut) return eds.length ? { status: "not pitched", skipped: false, waiting: false, pitchedOn: null, deadline: null, line: "Pitch: not tracked (already out when it was recorded)", editorial: eds } : null;
  if (!pitch && !eds.length) return null;
  /* a skipped pitch has no deadline and does not ask Luke (18 Nov 2026) */
  if (pitch && pitch.status === "skipped") {
    const note = skipLine(pitch.note);
    return { status: "not pitched", skipped: true, waiting: false, pitchedOn: null, deadline: null, line: note, editorial: eds, ...(pitch.note ? { reason: pitch.note } : {}) };
  }
  const date = isDay(v.date) ? v.date : null;
  const deadline = date ? addDays(date, -PITCH_DEADLINE_DAYS) : null;
  const days = v.daysToGo != null ? v.daysToGo : (date && isDay(today) ? daysBetween(today, date) : null);
  const one = !!(pitch && pitch.status === "skipped" && pitch.rule === ONE_PITCH);
  const sentBefore = !!(pitch && pitch.status === "skipped" && pitch.note === PITCHED_NOTE);
  const done = !!(pitch && pitch.status === "done") || sentBefore;
  const waiting = !!(pitch && pitch.waiting && !done && !one);
  const missed = !!(pitch && !done && !one && days != null && days < PITCH_DEADLINE_DAYS);
  const status = done ? "pitched" : missed ? "missed" : "not pitched";
  const pitchedOn = done && pitch && pitch.status === "done" ? pitchedOnOf(pitch) : "";
  const who = done && pitch && pitch.status === "done" ? clean(pitch.by, 40) : "";
  /* a pitch that went out does not keep a later deadline on the card */
  const due = done ? null : deadline;
  const by = due ? dayWords(due) : "";
  let line;
  /* 18 Nov 2026, Luke: a pitch Atlas sent is not an approval. The card's pitch line says who sent it. */
  if (done) line = (pitchedOn ? `Pitch: pitched ${dayWords(pitchedOn)}` : "Pitch: pitched") + (who ? ` by ${who}` : "");
  else if (one) line = skipLine(pitch.note);
  else if (missed) line = by ? `Pitch: missed. Spotify needed it by ${by}` : "Pitch: missed";
  else if (waiting) line = by ? `Pitch: not pitched yet. It waits until the song shows in Spotify for Artists. Deadline ${by}` : "Pitch: not pitched yet. It waits until the song shows in Spotify for Artists";
  else if (by && days != null && days >= PITCH_DEADLINE_DAYS && days <= PITCH_WARN_DAYS) line = `Pitch: not pitched. Still time: send it by ${by}`;
  else line = by ? `Pitch: not pitched. Deadline ${by}` : "Pitch: not pitched";
  return { status, skipped: one, waiting, pitchedOn: pitchedOn || null, deadline: due, line, editorial: eds, ...(one && pitch.note ? { reason: pitch.note } : {}) };
}
/* the two-week pitch slots: the song that holds the slot, then the songs the one-pitch rule left out.
   Upcoming songs and songs out in the last 28 days. */
export function pitchSlots(views, today) {
  const rel = (views || []).filter((v) => v && v.status === "scheduled" && !v.alreadyOut && isDay(v.date))
    .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const slots = [];
  let cur = null;
  const bit = (v, p) => ({ id: v.id, title: v.title, date: v.date, dateWords: v.dateWords || dayWords(v.date), status: p.status, line: p.line, pitchedOn: p.pitchedOn || null, deadline: p.deadline || null,
    editorial: (p.editorial || []).map((e) => `${e.name} (${dayWords(e.date)})`) });
  for (const v of rel) {
    const p = v.pitch || pitchOf(v, today);
    if (!p) continue;
    if (p.skipped && cur) { cur.also.push(bit(v, p)); continue; }
    cur = { ...bit(v, p), also: [] };
    slots.push(cur);
  }
  const recent = (d) => isDay(d) && isDay(today) && daysBetween(today, d) >= -PITCH_RECENT_DAYS;
  return slots.filter((s) => recent(s.date) || s.also.some((a) => recent(a.date)));
}
export function pitchSlotLines(slots) {
  return (slots || []).map((s) => {
    const ed = s.editorial && s.editorial.length ? `; editorial: ${s.editorial.join(", ")}` : "";
    const also = s.also && s.also.length ? `; not pitched in this slot: ${s.also.map((a) => `${a.title} (out ${a.dateWords})`).join(", ")}` : "";
    return `${s.title} (out ${s.dateWords}): ${s.line}${ed}${also}`;
  });
}

/* A lyrics step note follows the desk now, not a sentence written earlier (18 Nov 2026 night test).
   o.messages and o.actionCards are the open questions and cards. */
function lyricsDesk(r, o = {}) {
  if (filled((r.pack || {}).lyrics)) return "pack";
  const id = r.id, title = String(r.title || "");
  const openMsg = (o.messages || []).some((m) => m && !m.resolved && (
    (m.proposal && (m.proposal.id === id || m.proposal.title === title) && m.proposal.pack && String(m.proposal.pack.lyrics || "").trim())
    || (m.approval && m.approval.what === "lyrics" && m.approval.id === id)
    || (m.needs === "decision" && m.to === "Luke" && title && new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(m.text || "") && /lyric/i.test(m.text || ""))
  ));
  const card = (o.actionCards || []).some((c) => c && c.status === "open" && (c.waitingOn === "luke" || c.waiting_on === "luke") && /lyric/i.test(`${c.text || ""} ${c.preview || ""} ${c.action || ""}`) && (!title || new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(`${c.text || ""} ${c.preview || ""}`) || c.release === id));
  return openMsg || card || o.lyricsPending ? "luke" : "";
}
/* what one release looks like to /hq and to the tools. o.sightings: the latest Spotify for Artists
   report (sightingsView or the stored document), for the warnings. */
export function releaseView(r, today, o = {}) {
  const date = isDay(r.date) ? r.date : null;
  const pack = r.pack || {};
  const raw = r.steps || [];
  const steps = raw.map((s) => {
    const w = waitingFor(raw, s, date, today), skipped = s.status === "skipped";
    /* after RouteNote approves, the Spotify step waits until its own day (approval + 3): not late, not chased */
    const ap = raw.find((x) => x.key === "approved");
    const spotWait = !w && s.key === "spotify" && !finished(s) && isDay(s.due) && today < s.due && ap && ap.status === "done";
    /* due day has passed and the song still is not marked showing: waiting on Spotify, not late (18 Nov 2026 night test) */
    const platformWait = !w && !spotWait && s.key === "spotify" && !finished(s) && !skipped && isDay(s.due) && s.due < today;
    /* a Canvas with no link, before the release, is waiting on Luke. It is not a skipped step. */
    const canvasWait = s.key === "canvas" && skipped && canvasSkipNote(s.note) && isDay(date) && today < date;
    const waiting = !!w || spotWait || platformWait;
    let note = canvasWait ? "Waiting for a Canvas link from Luke" : (s.note || "");
    if (s.key === "lyrics" && !finished(s)) {
      const desk = lyricsDesk(r, o);
      if ((filled(pack.lyrics) || desk === "pack") && (!note || /none provided|no lyrics|not provided/i.test(note))) note = "Luke's lyrics are in the pack.";
      else if ((desk === "luke" || o.lyricsPending) && (!note || /none provided|no lyrics|not provided/i.test(note))) note = "Lyrics are with Luke: a card is waiting for his answer.";
    }
    const videoDone = s.key === "video" && s.status === "done" && !isDay(s.doneOn) ? (s.at ? spDay(Date.parse(s.at)) : (isDay(s.due) ? s.due : today)) : "";
    return { ...s, note, ...(videoDone ? { doneOn: videoDone } : {}), late: !finished(s) && !waiting && !!s.due && s.due < today, dueIn: s.due ? daysBetween(today, s.due) : null, waiting,
      ...(w ? { waitingFor: w.key, waitingText: waitWords(w, s) } : (spotWait || platformWait) ? { waitingFor: "spotify-window", waitingText: "waiting on Spotify" } : {}),
      ...(canvasWait ? { waitingText: "Waiting for a Canvas link from Luke", canvasWait: true } : {}),
      ...(skipped ? { skipped: true } : {}), ...(STEP[s.key] && STEP[s.key].after ? { after: STEP[s.key].after } : {}) };
  });
  const dueOf = (key) => { const s = steps.find((x) => x.key === key); return s ? s.due : date && STEP[key] ? addDays(date, -STEP[key].days) : null; };
  /* released through the distributor before HQ (17 Nov 2026): no pack needed, nothing is missing, nobody chases it */
  const out = outAlready(r, today) || pack.prehq === "Yes";
  const preHq = pack.prehq === "Yes";
  const missing = [];
  if (!date) missing.push({ key: "date", label: "Release day", short: "Release day", required: true, neededBy: "", step: "", owner: "", due: null });
  /* already out: only whose song it is matters (the files and the details went to the stores long ago) */
  for (const f of PACK_FIELDS) if (!preHq && requiredNow(f, pack) && !filled(pack[f.key]) && (!out || f.group === "deal")) missing.push({ key: f.key, label: f.label, short: f.short, required: true, neededBy: "", step: "", owner: "", due: null });
  /* v18, 21 Nov 2026: from the release day the Spotify track link is required (on the pack, or on the done live step) */
  const liveLink = raw.some((s) => s.key === "live" && s.status === "done" && s.link);
  if (r.status === "scheduled" && !r.alreadyOut && isDay(date) && date <= today && !filled(pack.spotifyTrack) && !liveLink) { const f = FIELD.spotifyTrack; missing.push({ key: f.key, label: f.label, short: f.short, required: true, neededBy: "", step: "", owner: "", due: null }); }
  const pitchSkipped = raw.some((s) => s.key === "pitch" && s.status === "skipped");
  for (const f of PACK_FIELDS) if (!out && !requiredNow(f, pack) && f.neededBy && !filled(pack[f.key])) {
    if (pitchSkipped && f.neededBy === "pitch") continue; /* a skipped pitch does not ask for mood, instruments or story */
    const st = steps.find((x) => x.key === f.neededBy);
    if (st && finished(st)) continue; /* the label delivers it, or the step is done already: nothing needs the field any more */
    if (!st && labelDelivers(pack) && (f.neededBy === "upload" || f.neededBy === "approved")) continue; /* nor in a draft */
    missing.push({ key: f.key, label: f.label, short: f.short, required: false, neededBy: f.neededBy, step: STEP[f.neededBy].label, owner: STEP[f.neededBy].owner, due: dueOf(f.neededBy) });
  }
  /* after what is needed to send, the most urgent first: the field whose step is due soonest (14 Nov 2026).
     A step that waits (the pitch, for Spotify for Artists) has no real day yet: its fields go last. */
  const firstOpt = missing.findIndex((m) => !m.required);
  const when = (m) => { const st = steps.find((x) => x.key === m.neededBy); return st && st.waiting ? "9" : m.due || "9"; };
  if (firstOpt >= 0) missing.splice(firstOpt, missing.length - firstOpt, ...missing.slice(firstOpt).map((m, i) => [m, i]).sort((a, b) => (when(a[0]) < when(b[0]) ? -1 : when(a[0]) > when(b[0]) ? 1 : a[1] - b[1])).map((x) => x[0]));
  /* "Pack: 14 of 17 filled": the fields Luke fills about the song; the team's "later" fields and the
     deal (shown on its own line) are not counted */
  const own = PACK_FIELDS.filter((f) => f.key !== "prehq" && f.key !== "adplan" && f.key !== "videoPitch" && f.key !== "thisIs" && f.group !== "later" && f.group !== "deal");
  const open = steps.filter((s) => !finished(s));
  /* next = the first open step someone can work on now (a waiting one only when nothing else is open) */
  const next = open.find((s) => !s.waiting) || open[0] || null;
  /* 29 Nov 2026 (Songs): released = somebody confirmed it is out; dayCame = its day has come (the old `released`) */
  const os = outStateOf(r, today);
  const v = { id: r.id, title: r.title, date, status: r.status, weekday: date ? WEEKDAY[new Date(date + "T12:00:00Z").getUTCDay()] : null, dateWords: dayWords(date),
    daysToGo: date ? daysBetween(today, date) : null, released: os.outState === "out", dayCame: os.dayCame, outState: os.outState, out: os.out, outHow: os.how, tight: !!r.tight, alreadyOut: !!r.alreadyOut, sentWithout: Array.isArray(r.sentWithout) ? r.sentWithout : null,
    createdAt: r.createdAt || null, createdBy: r.createdBy || "", updatedAt: r.updatedAt || null, sentAt: r.sentAt || null,
    pack: Object.fromEntries(PACK_FIELDS.filter((f) => filled(pack[f.key])).map((f) => [f.key, pack[f.key]])),
    deal: dealOf(r),
    packFilled: own.filter((f) => filled(pack[f.key])).length, packTotal: own.length, missing, steps,
    counts: { done: steps.filter((s) => s.status === "done").length, total: steps.filter((s) => s.status !== "skipped").length, late: steps.filter((s) => s.late).length,
      blocked: steps.filter((s) => s.status === "blocked" && !blockIsWait(s)).length, skipped: steps.filter((s) => s.status === "skipped").length, waiting: steps.filter((s) => s.waiting).length },
    next: next ? { key: next.key, label: next.label, owner: next.owner, due: next.due, dueIn: next.dueIn, status: next.status, late: next.late, waiting: next.waiting, note: next.note || "",
      ...(next.waiting ? { waitingFor: next.waitingFor, waitingText: next.waitingText } : {}) } : null,
    /* batch 3: the status at the distributor with its history, and Luke's approvals (the lyrics' one says
       whether the pack's lyrics are still the ones he approved) */
    store: storeOf(r),
    approvals: approvalsOf(r),
    /* L5: the latest RouteNote email HQ has read for this song, and Verse's release-day note */
    mail: r.mail && r.mail.status ? { status: r.mail.status, on: r.mail.on || "", reason: r.mail.reason || "", id: r.mail.id || "", needsLuke: !!r.mail.needsLuke, source: "email" } : null,
    verseDuty: (r.verseDay || (date && daysBetween(today, date) >= 0 && daysBetween(today, date) <= 14)) ? { on: r.verseDay || date, text: "On Verse's list: every release within 14 days." } : null,
    log: (r.log || []).slice().reverse() };
  v.pitch = pitchOf(v, today, editorialOf(r)); /* L7: not pitched / pitched with the day / missed */
  v.warnings = releaseWarnings(v, o.sightings || null, today);
  v.preflight = r.status === "cancelled" ? [] : preflightOf(r); /* A6, 17 Nov 2026 */
  v.where = whereWords(v, today);
  return v;
}
function approvalsOf(r) {
  const a = r.approvals || {}, lyr = (r.pack || {}).lyrics || "";
  /* a pitch that went out with no approval on the desk reads as sent, never "not approved" (16 Nov 2026, Verse) */
  const ps = (r.steps || []).find((s) => s.key === "pitch");
  const sentOnly = !a.pitch && ps && ps.status === "done" ? { sentOnly: true, on: ps.doneOn || (ps.at ? spDay(Date.parse(ps.at)) : ""), by: ps.by || "" } : null;
  const skippedPitch = !a.pitch && ps && ps.status === "skipped" ? { skipped: true } : null;
  return { pitch: a.pitch ? { ...a.pitch } : skippedPitch || sentOnly, lyrics: a.lyrics ? { ...a.lyrics, current: a.lyrics.text === lyr } : null };
}
/* a release the team is still working on: sent, not a song recorded after it came out, and not out
   for more than 14 days */
export const releaseActive = (v) => v.status === "scheduled" && !v.alreadyOut && (v.daysToGo == null || v.daysToGo >= -14);

/* "Where it is at", one line (V1, 11 Nov 2026): "4 of 9 steps done · next: Lyrics live, Verse, Fri 14 Nov" */
export function whereWords(v, today) {
  const filledLine = `${v.packFilled} of ${v.packTotal} filled`;
  if (v.status === "cancelled") return "Cancelled";
  if (v.status === "draft") {
    const req = v.missing.filter((m) => m.required);
    if (v.pack && v.pack.prehq === "Yes") return "Released before HQ: the RouteNote files are not needed. The release-day link, the video and the lyrics still are.";
    if (v.date && v.date < today) return `Release day ${dayWords(v.date)} has passed: sending records it as already out, with no steps` + (req.length ? ` · still missing: ${joinWords(req.map((m) => m.short))}` : "");
    return "In the pipeline: " + filledLine + (req.length ? ` · still missing: ${joinWords(req.map((m) => m.short))}` : " · ready to send");
  }
  if (v.alreadyOut) return `Already out (${v.dateWords || "no date"}): recorded for its deal`;
  const n = `${v.counts.done} of ${v.counts.total} steps done`;
  if (v.released) return (v.daysToGo === 0 ? "Out today" : `Out since ${(v.out && dayWords(v.out.on)) || v.dateWords}`) + " · " + n;
  /* 29 Nov 2026 (Songs): its day has come and nobody has confirmed it is out */
  if (viewDayCame(v)) return (v.daysToGo === 0 ? "Release day today" : `Release day was ${v.dateWords}`) + ": not confirmed out yet · " + n;
  const x = v.next;
  if (!x) return `All ${v.counts.total} steps done · out ${v.dateWords}`;
  /* blocked before late (11 Nov 2026, review): "late" pointed at Drop when the step waits on Luke's cover */
  return `${n} · next: ${x.label}, ${x.owner}, ` + (x.waiting ? (x.waitingText && x.waitingFor !== "spotify" ? x.waitingText : "waiting: not in Spotify for Artists yet") : x.status === "blocked" ? "blocked" + (x.note ? `: ${cutNote(x.note, 60)}` : "") : x.late ? `late since ${dayWords(x.due)}` : dayWords(x.due) || "no date yet");
}

/* ---------- warnings on a release (V5, 11 Nov 2026): a fact with a consequence, most urgent first ----------
   Each item { kind, text }; releaseWarnings() gives the sentences. kinds: today | blocked | late |
   twice | pitch | spotify | date | soon | without | unrecorded | split | tight. sightings: the latest Spotify for Artists report
   (sightingsView or the stored document), or null. */
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
/* a bot's note cut to fit a warning, with "…" when it was cut (15 Nov 2026: "... on the Musixmatch artist page. Will" read as broken) */
const cutNote = (t, n) => { const x = String(t || "").replace(/\s+/g, " ").trim(); return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : x; };
/* sightings: the stored report (list + answers) or sightingsView (items, each with its match and answer) */
const reportItems = (s) => (s && Array.isArray(s.items || s.list) ? s.items || s.list : null);
const answerOf = (s, x) => (x.answer && typeof x.answer === "object" ? x.answer : ((s && s.answers) || {})[x.key]) || null;
/* does the report show THIS release (the same song within a day of its date, or the one Luke named)? */
const inReport = (sightings, v) => { const list = reportItems(sightings); return !!list && list.some((x) => (x.match != null ? x.match === v.id : sightMatch(x, [v], sightings.answers) === v)); };
/* the day Spotify for Artists shows for this release when it is not the pack's day: the song Luke said
   it is, or the same title nobody has answered for and nothing else of that name within a day */
function otherDate(sightings, v) {
  const list = reportItems(sightings);
  if (!list || !(v.daysToGo > 0)) return null;
  const named = list.find((x) => { const a = answerOf(sightings, x); return a && a.answer === "it" && a.id === v.id; });
  if (named) return nearDay(named.date, v.date) ? null : named.date;
  if (list.some((x) => sameSong(x.title, v.title) && nearDay(x.date, v.date))) return null;
  const x = list.find((y) => sameSong(y.title, v.title) && !answerOf(sightings, y));
  return x ? x.date : null;
}
export function warningsOf(v, sightings, today) {
  if (!v || v.status !== "scheduled" || v.alreadyOut || !v.date) return [];
  const out = [];
  const st = (k) => v.steps.find((s) => s.key === k) || null;
  const live = st("live"), pitch = st("pitch"), spot = st("spotify");
  const days = v.daysToGo;
  if (days === 0 && live && !finished(live)) out.push({ kind: "today", rank: 0, text: "Out today and the Spotify link is not on the song page yet" });
  for (const s of v.steps) if (s.status === "blocked" && !blockIsWait(s)) out.push({ kind: "blocked", rank: 1, text: `${s.label} is blocked (${s.owner})` + (s.note ? `: ${cutNote(s.note, 160)}` : "") });
  /* batch 3: the distributor turned it down, and it hasn't been fixed yet */
  if (v.store && v.store.status === "rejected") out.push({ kind: "rejected", rank: 1, text: "Rejected at the distributor" + (v.store.reason ? `: ${cutNote(v.store.reason, 160)}` : "") + (v.store.by ? ` (${v.store.by})` : "") });
  const pitchTooLate = pitch && !finished(pitch) && days > 0 && days < PITCH_DEADLINE_DAYS;
  /* still time (L7, 18 Nov 2026): from 14 days out down to the deadline, and only when Atlas can
     actually send it (not waiting on Spotify for Artists, not skipped by the one-pitch rule) */
  const pitchSoon = pitch && !finished(pitch) && !pitch.waiting && days >= PITCH_DEADLINE_DAYS && days <= PITCH_WARN_DAYS;
  /* only while the pitch is still to go (11 Nov 2026, review): a pitch already sent (an older release
     moved, or marked by Luke) can't be held up by it */
  const other = otherDate(sightings, v);
  const spotMissing = spot && !finished(spot) && pitch && !finished(pitch) && days > 0 && days <= 14 && !inReport(sightings, v) && !other;
  for (const s of v.steps.filter((x) => x.late && x.status !== "blocked").sort((a, b) => a.dueIn - b.dueIn)) {
    if (s.key === "live" && days === 0) continue; /* said above */
    if (s.key === "pitch" && (pitchTooLate || pitchSoon)) continue; /* said below, with what it means */
    if (s.key === "spotify" && spotMissing) continue;
    out.push({ kind: "late", rank: 2, text: `${s.label} is ${plural(-s.dueIn, "day")} late (${s.owner})` });
  }
  if (pitchTooLate) out.push({ kind: "pitch", rank: 3, text: "Too late for a Spotify pitch: Spotify needs it 7 days before release" });
  if (pitchSoon) out.push({ kind: "pitch", rank: 3, text: days === PITCH_DEADLINE_DAYS
    ? "Last day to pitch: Spotify needs it today (7 days before release)"
    : `Still time to pitch: send it by ${dayWords(addDays(v.date, -PITCH_DEADLINE_DAYS))} (Spotify needs it 7 days before release)` });
  /* with fewer than 7 days to go the pitch is too late anyway (said above): no "until it does" */
  if (spotMissing) out.push({ kind: "spotify", rank: 3, text: `Not showing in Spotify for Artists yet, ${plural(days, "day")} before release` + (pitchTooLate ? "" : ": the pitch cannot be sent until it does") });
  /* the same song shows there on another day (11 Nov 2026, review): one of the two dates is wrong */
  if (other) out.push({ kind: "date", rank: 3, text: `Spotify for Artists shows ${dayWords(other)}, the pack says ${dayWords(v.date)}` });
  /* a field a step needs within 3 days (not for a step that is waiting: the Spotify line says why) */
  const soon = {};
  for (const m of v.missing) {
    if (m.required) continue;
    const s = st(m.neededBy);
    if (s && !finished(s) && !s.waiting && s.dueIn != null && s.dueIn <= 3) (soon[s.key] || (soon[s.key] = { s, fields: [] })).fields.push(m.short);
  }
  for (const g of Object.values(soon)) {
    const f = g.fields, words = joinWords(f.map((x, i) => (i ? x.toLowerCase() : x)));
    out.push({ kind: "soon", rank: 4, text: `${words} ${f.length > 1 || /s$/i.test(f[0]) ? "are" : "is"} missing and ${g.s.label} ${g.s.dueIn < 0 ? "was" : "is"} due ${dayWords(g.s.due)}` });
  }
  const isLabel = v.pack && v.pack.kind === LABEL_KIND;
  /* "Sent without" only for what "send anyway" really left out (sentWithout, 11 Nov 2026, review). A release
     sent before whose release it is was asked has no record of it: said as such, and kept out of the
     site's check (it was never sent without anything). */
  if (Array.isArray(v.sentWithout)) {
    const without = v.missing.filter((m) => m.required && v.sentWithout.includes(m.key) && !(isLabel && m.key === "split"));
    if (without.length) out.push({ kind: "without", rank: 5, text: `Sent without ${joinWords(without.map((m) => m.short))}: fill ${without.length === 1 ? "it" : "them"} in under Edit the details` });
  } else if (!(v.pack && v.pack.kind)) out.push({ kind: "unrecorded", rank: 5, text: "Not recorded yet: self-release or label" });
  /* a label release the label delivers, with our upload started or done: the song could reach the stores twice */
  const up = st("upload");
  if (v.pack && labelDelivers(v.pack) && up && (up.status === "working" || up.status === "done")) out.push({ kind: "twice", rank: 1, text: `A label release, but ${up.label} is ${up.status} (${up.owner}): one song must not be delivered twice` });
  if (isLabel && !filled(v.pack.split)) out.push({ kind: "split", rank: 5, text: `A label release with no split recorded: write down who owns what${v.pack.label ? ` (us and ${v.pack.label})` : ""}` });
  /* count from the day it was uploaded to the distributor, never from the day it was added to the desk
     (18 Nov 2026 night test). No upload day: no "sent late" line. */
  if (!viewDayCame(v) && v.date) {
    const hist = (v.store && v.store.history) || [];
    const uploaded = [...hist].reverse().find((x) => x && x.status === "uploaded" && isDay(x.on));
    const stepUp = (v.steps || []).find((s) => s.key === "upload" && isDay(s.doneOn));
    const from = uploaded ? uploaded.on : (stepUp ? stepUp.doneOn : (v.store && v.store.status === "uploaded" && isDay(v.store.since) ? v.store.since : ""));
    if (from) {
      const sentDays = daysBetween(from, v.date);
      if (sentDays < 21) out.push({ kind: "tight", rank: 6, text: `Uploaded ${plural(sentDays, "day")} before release: the usual 21 days for the stores could not be kept` });
    }
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ kind, text }) => ({ kind, text }));
}
/* 18 Nov 2026, Luke: red is for a failure. A blocked step that is waiting (on a date, on him, or on a
   decision he already made) is not a failure. */
export function blockIsWait(st) {
  if (!st || st.status !== "blocked") return false;
  if (st.waiting) return true;
  const note = String(st.note || ""), label = String(st.label || "");
  if (/\b(reject|rejected|fail|failed|error|denied|routenote|cover)\b/i.test(note)) return false;
  if (/^Ads made with Luke/i.test(label) && /\b(luke|no solo)\b/i.test(note)) return true;
  if (/\b(luke|you)\b/i.test(note) && /\b(need|needs|waiting|none provided|not yet|no solo)\b/i.test(note)) return true;
  /* "blocked" while the note says it is waiting for the release day (18 Nov 2026): that is a wait, not a failure */
  if (/\b(wait|waiting|waits|until|not until|starts on|once the song)\b/i.test(note) && /\b(release day|song is out|musixmatch|spotify for artists)\b/i.test(note)) return true;
  return false;
}
export const releaseWarnings = (v, sightings, today) => warningsOf(v, sightings, today).map((w) => w.text);

export async function listReleaseSources(store) {
  const { data } = await readDoc(store, REL_KEY, []);
  const list = Array.isArray(data) ? data : [];
  /* a Label cover never belongs on the BADSCANDAL release list (18 Nov 2026) */
  return list.filter((r) => !r || r.workspace !== "label");
}
export async function listReleases(store) {
  const list=await listReleaseSources(store);
  if(!list.some(r=>r?.status==="scheduled"&&r.steps?.some(s=>s.key==="upload")))return list;
  const {data}=await readDoc(store,DELIVERY_KEY,null);
  if(!data?.jobs?.length)return list;
  return list.map(r=>{
    const change=r?.status==="scheduled"&&deliveryStep(r,data,spDay);
    if(!change||!Array.isArray(r.steps))return r;
    return {...r,steps:r.steps.map(s=>s.key==="upload"&&!finished(s)?{...s,...change}:s)};
  });
}
/* id or title, without accents / case / spaces; a live release before a cancelled one of the same name.
   drafts: false = the bots' view (a draft is Luke's, not the team's yet). */
export function findRelease(list, song, { drafts = true } = {}) {
  const k = songKey(song);
  const seen = list.filter((r) => drafts || r.status !== "draft");
  const hits = k ? seen.filter((r) => r.id === k || songKey(r.title) === k) : [];
  const hit = hits.find((r) => r.status !== "cancelled") || hits[0];
  if (hit) return hit;
  const names = seen.filter((r) => r.status !== "cancelled").map((r) => `${r.title} (${r.id})`);
  fail(`There is no release called "${clean(song, 60)}". ` + (names.length ? `The releases on the desk are: ${names.join(", ")}.` : "There are no releases on the desk yet."));
}
const logIt = (r, at, by, what) => { r.log = (r.log || []).concat({ at, by, what: clean(what, 240) }).slice(-LIMITS.releaseLog); }; /* the last 30 changes */
/* the store status's history (batch 3): one entry per change, the current status mirrored in the pack's
   storeStatus (so every older reader, HQ's merged list included, still works). The last 40 are kept. */
/* kept in the order of the days they happened (16 Nov 2026: Drop filling in 6, 9 and 14 Nov after today's
   word made "uploaded" the status now); the same day keeps the order they were said in */
function storeEntry(r, e) {
  const log = (r.storeLog || []).concat({ status: e.status, on: e.on, at: e.at, by: e.by, ...(e.reason ? { reason: e.reason } : {}), ...(e.note ? { note: e.note } : {}) });
  r.storeLog = log.map((x, i) => [x, i]).sort((a, b) => (a[0].on < b[0].on ? -1 : a[0].on > b[0].on ? 1 : a[1] - b[1])).map((x) => x[0]).slice(-40);
  r.pack = r.pack || {};
  r.pack.storeStatus = r.storeLog[r.storeLog.length - 1].status;
}
/* what the view, the tools and HQ show: the status now (with the reason when it is a rejection), the
   history newest first, and an old free-text status written before the fixed list (legacy) */
function storeOf(r) {
  const log = Array.isArray(r.storeLog) ? r.storeLog : [];
  const last = log[log.length - 1] || null, cur = (r.pack || {}).storeStatus || "";
  const legacy = !last && cur && !STORE_STATUS.includes(cur) ? cur : "";
  const status = last ? last.status : STORE_STATUS.includes(cur) ? cur : "";
  return { status, since: last ? last.on : null, by: last ? last.by : "", reason: last && last.status === "rejected" ? last.reason || "" : "", note: last ? last.note || "" : "",
    ...(legacy ? { legacy } : {}), history: log.slice().reverse() };
}
/* approvals (batch 3): "Pitch approved" and "Final lyrics approved". Only Luke (Alfred may record his
   words); who may ASK Luke for each */
export const APPROVALS = { pitch: { label: "Pitch approved", asks: ["Atlas", "Nova", "Claude"] }, lyrics: { label: "Final lyrics approved", asks: ["Verse", "Nova", "Claude"] } };
export const APPROVE_OPTIONS = ["Approve", "Not yet"];
export const RESUBMIT_OPTIONS = ["Yes, resubmit", "Not yet"];

/* ---------- the bots propose releases (16 Nov 2026, Luke: "give the bots better controls they should be
   able to add edit and change upcoming songs and should always ask me if something is correct before
   making the addition") ----------
   A bot proposes a new song, or changes to one on the desk (title, release day, any pack field), and may
   ask for it to be sent to the team in the same go. The desk checks everything FIRST (a proposal that
   could never be applied never reaches Luke), then asks Luke ONE question, "Yes, correct" / "No", with
   every change listed from and to. Only his "Yes, correct" (on the dashboard, or recorded by Alfred or
   Nova from their chat) applies it, in Luke's name; if the song changed in the meantime nothing is
   overwritten and the bot is told to ask again. */
export const PROPOSE_OPTIONS = ["Yes, correct", "No"];
const PROPOSE_YES = "yes, correct";
/* a typed yes in Luke's own words applies a proposal; anything longer does not (18 Nov 2026) */
const CLEAR_YES = /^(yes|yep|yeah|correct|yes correct|yes, correct|thats correct|that's correct|yes thats correct|yes that's correct|yes it is|yes that is correct)$/;
export function clearYes(text) {
  const t = low(text).replace(/[.!]+$/g, "").replace(/\s+/g, " ").trim();
  return CLEAR_YES.test(t);
}
/* several short lines, or a message that says it is the lyrics: offered to the pack, never written in */
export function looksLikeLyrics(text) {
  const s = String(text || "");
  const lines = s.split(/\n/).map((x) => x.trim()).filter((x) => x.length > 8);
  return lines.length >= 4 || (/^\s*lyrics\b/i.test(s) && s.length > 80);
}
const shown = (v, max = 300) => { const t = String(v == null ? "" : v); return t.length > max ? t.slice(0, max) + "…" : t; };
export async function proposeRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster); /* the team only: Luke and Claude change songs on the dashboard themselves */
  const today = spDay(now);
  const list = await listReleases(store);
  const song = clean(a.song, 120), title = clean(a.title, 120);
  noSecrets(title);
  const dateGiven = a.date != null && String(a.date).trim() !== "";
  const date = clean(a.date, 10);
  if (dateGiven && (!isDay(date) || Number.isNaN(Date.parse(date + "T12:00:00Z")))) fail("The release day must be a date written YYYY-MM-DD, for example 2026-12-11. Nothing was asked.");
  const pack = a.pack == null ? {} : a.pack;
  if (typeof pack !== "object" || Array.isArray(pack)) fail('pack must be the fields to set, each with its value, for example {"genre": "Dance"}.');
  const unknown = Object.keys(pack).filter((k) => !FIELD[k]);
  if (unknown.length) fail(`${unknown.length === 1 ? "This is not a field" : "These are not fields"} of a release: ${unknown.map((k) => clean(k, 40)).join(", ")}. The fields are: ${PACK_FIELDS.map((f) => f.key).join(", ")}. Nothing was asked.`);
  const values = Object.fromEntries(Object.keys(pack).map((k) => [k, packValue(k, pack[k])]));
  const why = cleanText(a.why, 400);
  noSecrets(why);
  const send = a.send === true;
  const clash = (t, self) => { const k = songKey(t); return k ? list.find((x) => x !== self && x.status !== "cancelled" && (x.id === k || songKey(x.title) === k)) : null; };
  const changes = [];
  let p;
  if (!song) {
    if (!title) fail("Give the new song's title (title), or the song to change (song). Nothing was asked.");
    const c = clash(title, null);
    if (c) fail(`There is already a release called "${c.title}"${c.status === "draft" ? " (a draft)" : ""}: propose changes to it with song instead. Nothing was asked.`, "exists");
    if (send && !dateGiven) fail("To send it to the team it needs its release day (date): every step is dated from it. Nothing was asked.");
    changes.push({ key: "title", label: "Title", from: "", to: title });
    if (dateGiven) changes.push({ key: "date", label: "Release day", from: "", to: dayWords(date) + (date < today ? " (already out)" : "") });
    for (const [k, v] of Object.entries(values)) if (v) changes.push({ key: k, label: FIELD[k].short, from: "", to: shown(v) });
    p = { action: "add", title, ...(dateGiven ? { date } : {}), pack: Object.fromEntries(Object.entries(values).filter(([, v]) => v)), send };
  } else {
    const r = findRelease(list, song, { drafts: true });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Propose it as a new song instead. Nothing was asked.`);
    const before = { pack: {} }, set = {};
    if (title && title !== r.title) {
      const c = clash(title, r);
      if (c) fail(`There is already a release called "${c.title}". Pick another title. Nothing was asked.`, "exists");
      changes.push({ key: "title", label: "Title", from: r.title, to: title }); before.title = r.title; set.newTitle = title;
    }
    if (dateGiven && date !== (r.date || "")) {
      if (r.status === "scheduled" && !r.alreadyOut && date < today) fail(`${dayWords(date)} has already passed: a release still to come can only move to today or later. Nothing was asked.`);
      changes.push({ key: "date", label: "Release day", from: dayWords(r.date), to: dayWords(date) }); before.date = r.date || ""; set.date = date;
    }
    const pk = {};
    for (const [k, v] of Object.entries(values)) {
      const old = (r.pack || {})[k] || "";
      if (old === v) continue;
      changes.push({ key: k, label: FIELD[k].short, from: shown(old), to: shown(v) }); before.pack[k] = old; pk[k] = v;
    }
    const sendIt = send && r.status === "draft";
    if (sendIt && !(set.date || r.date)) fail(`To send ${r.title} to the team it needs its release day (date). Nothing was asked.`);
    if (!changes.length && !sendIt) fail(`Nothing would change: ${r.title} already has ${Object.keys(values).length || title || dateGiven ? "those values" : "no changes in what you sent"}. Nothing was asked.`);
    p = { action: "change", id: r.id, title: r.title, ...set, pack: pk, before, send: sendIt };
  }
  /* one open question per bot and song: never a pile of the same ask */
  const key = p.id || songKey(p.title);
  const open = (await listMessages(store, now)).find((m) => m.proposal && m.from === by && isOpen(m) && (m.proposal.id || songKey(m.proposal.title)) === key);
  if (open) fail(`You already asked Luke about ${p.title} (message ${open.id}) and he has not answered yet. Wait for his answer (or ask Nova to remind him). Nothing was asked.`, "exists");
  const listLine = changes.map((c) => `${c.label}: ${c.from ? `${shown(c.from, 80)} → ` : ""}${shown(c.to, 120)}`).join("; ");
  const head = p.action === "add" ? `Add a new song: ${p.title}` + (p.date ? `, out ${dayWords(p.date)}.` : " (no release day yet).") : `Change ${p.title}:`;
  const text = `${by} asks: is this correct? ${head}` + (p.action === "change" ? ` ${listLine}.` : changes.length > 2 ? ` ${changes.slice(2).map((c) => `${c.label}: ${shown(c.to, 120)}`).join("; ")}.` : "") +
    (p.send ? " Then send it to the team (every bot gets its steps)." : "") + (why ? ` Why: ${why}` : "") + ` Nothing changes until you say "Yes, correct".`;
  const r = await sendMessage(store, now, roster, { from: by, to: "Luke", needs: "decision", text, proposal: { ...p, by, changes: changes.map(({ label, from, to }) => ({ label, from, to })) } });
  return { message: r.message, proposal: p, changes };
}
/* ---------- song pages without Luke's Mac (16 Nov 2026; Luke chose "GitHub does it") ----------
   Webmaster (or Nova) proposes a song page (kind "new": address, title, day, cover link) or the release-day
   Spotify link (kind "track"); it is the same "is this correct?" question as proposeRelease. On "Yes,
   correct" the site asks GitHub to build it (netlify/lib/github.mjs, set up by the function with
   useSongDispatch). The page itself, the images and every test run on GitHub (song-page.yml). */
let songDispatch = null;
export const useSongDispatch = (fn) => { songDispatch = typeof fn === "function" ? fn : null; };
/* the build reports (A2, 17 Nov 2026): netlify/lib/github.mjs readSongReport, set on the published site only
   (functions/staff.mjs and functions/pushhourly.mjs); a preview never reads them */
let songReports = null;
export const useSongReports = (fn) => { songReports = typeof fn === "function" ? fn : null; };
export const SONG_PAGE_BOTS = ["Webmaster", "Nova"];
export async function proposeSongPage(store, now, roster, a) {
  const by = whoIs(a.by, roster);
  if (!SONG_PAGE_BOTS.includes(by)) fail("Song pages are Webmaster's (Nova may ask for him). Tell Webmaster what is needed. Nothing was asked.", "not_allowed");
  const kind = low(a.kind);
  if (!["new", "track", "card"].includes(kind)) fail('kind must be "new" (a new song page), "track" (the Spotify link on release day) or "card" (the song on the home card). Nothing was asked.');
  const slug = clean(a.slug, 60);
  if (!SLUG_RE.test(slug)) fail(`The address must be lowercase letters and digits (dashes allowed), for example "loveyou" for badscandal.com/loveyou. Nothing was asked.`);
  const why = cleanText(a.why, 400);
  noSecrets(why);
  const song = SONGS.find((x) => x.slug === slug);
  let p, changes, head;
  if (kind === "new") {
    if (song) fail(`badscandal.com/${slug} already has a page (${song.title}). For its Spotify link on release day use kind "track". Nothing was asked.`, "exists");
    if (SONG_RESERVED.has(slug)) fail(`badscandal.com/${slug} is taken by the site itself. Pick another address. Nothing was asked.`);
    const title = clean(a.title, 120);
    if (!title) fail("Give the song's title, exactly as in the stores. Nothing was asked.");
    noSecrets(title);
    const date = clean(a.date, 10);
    if (!isDay(date) || Number.isNaN(Date.parse(date + "T12:00:00Z"))) fail("The release day must be a date written YYYY-MM-DD, for example 2026-11-27. Nothing was asked.");
    /* 26 Nov 2026 (Luke: "every song in future takes the artwork from the ... link that's posted into the song
       upload thing in the artwork section"): no cover given = the Artwork link of the song's release on the desk */
    let cover = httpsLink(a.cover);
    if (!cover && !clean(a.cover, 500)) {
      const rel = (await listReleases(store).catch(() => [])).find((r) => r && r.status !== "cancelled" && sameSong(r.title, title) && r.pack && httpsLink(r.pack.artwork));
      if (rel) cover = httpsLink(rel.pack.artwork);
    }
    if (!cover) fail("cover must be a link to the cover picture that starts with https:// (the square JPG or PNG; a Dropbox link is fine), or leave it out when the song's release has its Artwork link in the release form. Nothing was asked.");
    const artists = clean(a.artists, 160);
    if (artists) noSecrets(artists);
    p = { action: "page", kind, slug, title, date, cover, ...(artists ? { artists } : {}) };
    changes = [{ label: "Address", from: "", to: `badscandal.com/${slug}` }, { label: "Title", from: "", to: title }, { label: "Release day", from: "", to: dayWords(date) }, { label: "Cover", from: "", to: cover }, ...(artists ? [{ label: "Artists", from: "", to: artists }] : [])];
    head = `Make the song page badscandal.com/${slug} for ${title}, out ${dayWords(date)} (a countdown and "Follow on Spotify" until then)`;
  } else if (kind === "card") {
    /* the home card (16 Nov 2026): only a song with its own page; the rule says which song is due */
    if (!song) fail(`There is no page called badscandal.com/${slug}: a song needs its page before it can go on the home card. The song pages are: ${SONGS.map((x) => x.slug).join(", ")}. Nothing was asked.`, "not_found");
    const now0 = homeCardPublished();
    if (now0.slug === slug) fail(`${song.title} is already on the home card. Nothing was asked.`, "exists");
    const rule = homeCardSong(SONGS, spDay(now));
    p = { action: "card", kind, slug, title: song.title };
    changes = [{ label: "Home card", from: now0.title || "", to: song.title }];
    head = `Put ${song.title} on the home card (badscandal.com), ` + (song.date > spDay(now) ? `with its countdown to ${dayWords(song.date)}` : `out since ${dayWords(song.date)}`) +
      (rule ? `. The rule says: ${rule.why}` + (rule.slug !== slug ? ` (so it would be ${rule.title})` : "") : "");
  } else {
    if (!song) fail(`There is no page called badscandal.com/${slug}. The song pages are: ${SONGS.map((x) => x.slug).join(", ")}. Nothing was asked.`, "not_found");
    let track = clean(a.track, 300).replace(/([?&])si=[^&]*/g, "$1").replace(/[?&]$/, "").replace(/\?&/, "?");
    const si = /[?&]si=/.test(clean(a.track, 300));
    if (!TRACK_RE.test(track)) fail("track must be the song's Spotify link: https://open.spotify.com/track/<22 letters and digits>. ?si= is removed for you. Nothing was asked.");
    if (song.spotifyTrack === track) fail(`badscandal.com/${slug} already has that Spotify link. Nothing was asked.`);
    const isrc = clean(a.isrc, 20).toUpperCase();
    let isrcNote = "";
    if (isrc) {
      const rel = (await listReleases(store)).find((x) => x.id === slug || songKey(x.title) === songKey(song.title));
      const packIsrc = rel && rel.pack && String(rel.pack.isrc || "").toUpperCase();
      if (packIsrc && packIsrc.replace(/-/g, "") !== isrc.replace(/-/g, "")) isrcNote = `ISRC ${isrc} does not match the pack (${packIsrc}).`;
    }
    p = { action: "track", kind, slug, title: song.title, track, ...(si ? { stripped_si: true } : {}), ...(isrcNote ? { isrc_warning: isrcNote } : {}) };
    changes = [{ label: "Spotify link", from: song.spotifyTrack || "", to: track }, ...(si ? [{ label: "Link", from: "", to: SI_REMOVED }] : []), ...(isrcNote ? [{ label: "ISRC", from: "", to: isrcNote }] : [])];
    head = `Put the Spotify link on badscandal.com/${slug} (${song.title})` + (isrcNote ? `. ${isrcNote}` : "");
  }
  const open = (await listMessages(store, now)).find((m) => m.proposal && isOpen(m) && (kind === "card" ? m.proposal.action === "card" : m.from === by && (m.proposal.action === "page" || m.proposal.action === "track") && m.proposal.slug === slug));
  if (open) fail(kind === "card" ? `Luke has not answered the last home-card question yet (message ${open.id}). Wait for his answer. Nothing was asked.` : `You already asked Luke about badscandal.com/${slug} (message ${open.id}) and he has not answered yet. Wait for his answer. Nothing was asked.`, "exists");
  const text = `${by} asks: is this correct? ${head}.` + (kind === "track" ? ` Link: ${p.track}.` : kind === "new" ? ` Cover: ${p.cover}.` : "") + (why ? ` Why: ${why}` : "") +
    ` On "Yes, correct" GitHub builds it, checks it and puts it live (about 2 minutes).`;
  const r = await sendMessage(store, now, roster, { from: by, to: "Luke", needs: "decision", text, proposal: { ...p, by, changes } });
  return { message: r.message, proposal: p, changes };
}

/* What happened to each song-page request (song_pages, 16 Nov 2026, Webmaster: so routines don't ask twice):
   newest first, from the last two months of messages. A request Luke said yes to is "live" once the published
   site has it (the song in songs.json, its Spotify link, or the home card), checked against the site as
   deployed (a GitHub publish redeploys it); else "sent to GitHub … not live yet". */
/* every song page the site already has, from the song list. HTTP is checked by the tool when it can. */
export function liveSongPages() {
  return SONGS.map((s) => ({ slug: s.slug, path: "/" + s.slug, title: s.title, cover: s.coverWeb || s.cover || "",
    button: s.spotifyTrack ? "Listen on Spotify" : "Follow on Spotify", track: s.spotifyTrack || "",
    build: "https://github.com/Badscandal/badscandal-site/actions/workflows/song-page.yml",
    checked: ["title", "cover", s.spotifyTrack ? "button opens the track" : "button follows the artist"] }));
}
export async function songPages(store, now, peek = {}) {
  const list = (await listMessages(store, now, 2)).filter((m) => m.proposal && ["page", "track", "card"].includes(m.proposal.action));
  const card = homeCardPublished();
  const live = (p) => (p.action === "page" ? SONGS.some((x) => x.slug === p.slug) : p.action === "track" ? SONGS.some((x) => x.slug === p.slug && x.spotifyTrack === p.track) : card.slug === p.slug);
  return list.sort((a, b) => (a.at < b.at ? 1 : -1)).map((m) => {
    const p = m.proposal, r0 = m.proposalResult;
    const r = r0 && !r0.build && peek && peek[m.id] ? { ...r0, build: peek[m.id] } : r0;
    let state;
    if (isOpen(m)) state = "waiting on Luke";
    else if (!r && m.resolved && low(m.resolved.note) !== PROPOSE_YES) state = "Luke said no";
    else if (r && !r.done) state = `not sent: ${r.error || "it could not be sent"}`;
    else if (r && r.build && !r.build.ok) state = `not done: GitHub's build stopped at "${r.build.step}": ${r.build.reason}`;
    else if (live(p)) state = "live";
    else if (r && r.build && r.build.ok) state = "built by GitHub: going live in a minute or two";
    else state = `sent to GitHub ${r && r.at ? spStamp(Date.parse(r.at)).slice(5) : ""}: not live yet` + (r && r.at && now - Date.parse(r.at) > 15 * 60000 ? " (over 15 minutes and no report from GitHub yet: tell Claude)" : "");
    return { id: m.id, asked: m.sp, by: m.from, what: p.action === "card" ? `home card: ${p.title}` : p.action === "track" ? `Spotify link on ${p.title}` : `new page: ${p.title}`,
      address: `badscandal.com/${p.slug}`, slug: p.slug, state };
  });
}

/* How each song-page build ended (A2, 17 Nov 2026, Webmaster: the /loveyou build failed and the desk never said
   "Not done"). For every request sent to GitHub in the last 3 days whose report hasn't been read, read it
   (songReports); the first time one is there it is kept on the question (proposalResult.build) and:
     failed -> ONE message from HQ to the bot that asked: "Not done: … stopped at "<step>": <why>" + the run link;
     worked, but other tests failed after it went live -> ONE message from HQ to Claude (they never block a page).
   The report is claimed in the same write that keeps it, so two checks at once tell once. Run by song_pages and
   the hourly job. Returns the reports read this time. */
async function pendingBuilds(store, now) {
  if (!songReports) return [];
  const pending = (await listMessages(store, now, 2)).filter((m) => m.proposal && ["page", "track", "card"].includes(m.proposal.action) &&
    m.proposalResult && m.proposalResult.done && !m.proposalResult.build && now - Date.parse(m.proposalResult.at) < 3 * 86400000);
  const out = await Promise.all(pending.map(async (m) => {
    let rep = null;
    try { rep = await songReports(m.id); } catch { rep = null; }
    if (!rep || rep.msg !== m.id) return null;
    const build = { ok: !!rep.ok, ...(rep.ok ? {} : { step: clean(rep.step, 40), reason: clean(rep.reason, 300) }), ...(rep.others ? { others: clean(rep.others, 400) } : {}),
      run: /^https:\/\/github\.com\//.test(rep.run || "") ? rep.run : "", at: new Date(now).toISOString() };
    return { m, build };
  }));
  return out.filter(Boolean);
}
/* the same reports, read and NOT kept or told (song_pages is read-only): {<message id>: build} */
export async function peekSongBuilds(store, now) {
  return Object.fromEntries((await pendingBuilds(store, now)).map((x) => [x.m.id, x.build]));
}
export async function checkSongBuilds(store, now, roster) {
  const found = [];
  await Promise.all((await pendingBuilds(store, now)).map(async ({ m, build }) => {
    let claimed = false;
    try {
      await mutate(store, msgKey(monthOfId(m.id)), [], (list) => {
        const x = list.find((y) => y.id === m.id);
        if (!x || !x.proposalResult || x.proposalResult.build) return { skip: true, value: null };
        x.proposalResult.build = build; claimed = true;
        return { value: x };
      });
    } catch { return; }
    if (!claimed) return;
    found.push({ id: m.id, ...build });
    const where = `badscandal.com/${m.proposal.slug}`, what = m.proposal.action === "card" ? `The home card change (${where})` : m.proposal.action === "track" ? `The Spotify link on ${where}` : where;
    try {
      if (!build.ok) await sendMessage(store, now, roster, { from: "HQ", to: m.from, needs: "none", re: m.id,
        text: `Not done: ${what} did not go live. GitHub's build stopped at "${build.step}": ${build.reason.replace(/[.\s]+$/, "")}. Nothing was published, so the site is as it was. Fix what it says, then ask again with song_page.` + (build.run ? ` Run: ${build.run}` : "") });
      /* 24 Nov 2026: Claude is off the desk, so this note goes to Nova for Luke's next session on the site */
      else if (build.others) await sendMessage(store, now, roster, { from: "HQ", to: "Nova", needs: "none",
        text: `${where} went live, but ${build.others.replace(/^(\d+ other tests? failed|Other tests failed)/, (w) => w.charAt(0).toLowerCase() + w.slice(1))}. Nothing is broken on the page. Tell Luke, so the code gets fixed the next time he works on the site.` + (build.run ? ` Run: ${build.run}` : "") });
    } catch {}
  }));
  return found;
}

/* ---------- covers on the desk (16 Nov 2026, Webmaster: a Drive link answered with a sign-in page) ----------
   Webmaster (or Nova) sends the cover itself (base64) or a link the site can open; the desk keeps it
   (covers/<id>.json: type + base64) and answers with a public link, https://badscandal.com/api/staff/cover/<id>.<ext>,
   for song_page. Only a real JPG, PNG or WebP, a square 3000 x 3000 when its size can be read (v18, 21 Nov 2026: one cover rule), 4 MB at
   most; the newest 40 are kept. A cover is public on purpose: it goes on the song page anyway. */
export const COVER_BOTS = ["Webmaster", "Nova"];
const COVER_MAX = 4 * 1024 * 1024;
const COVER_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
export function pictureOf(buf) {
  const b = Buffer.from(buf);
  if (b.length > 24 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 12 && b.slice(0, 4).toString("latin1") === "RIFF" && b.slice(8, 12).toString("latin1") === "WEBP") return { ext: "webp", w: null, h: null };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const mk = b[i + 1];
      if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) return { ext: "jpg", h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
      i += 2 + b.readUInt16BE(i + 2);
    }
    return { ext: "jpg", w: null, h: null };
  }
  return null;
}
export async function uploadCover(store, now, roster, a, fetchImpl = fetch) {
  const by = whoIs(a.by, roster);
  if (!COVER_BOTS.includes(by)) fail("Covers are uploaded by Webmaster (Nova may for him). Tell Webmaster. Nothing was saved.", "not_allowed");
  const song = clean(a.song, 120);
  if (!song) fail("Say which song the cover is for (song). Nothing was saved.");
  let buf;
  const b64 = String(a.image_base64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (b64) {
    if (b64.length > Math.ceil(COVER_MAX / 3) * 4 + 8) fail("The picture is over 4 MB. Send a smaller JPG (3000 x 3000 at about 85% quality is fine). Nothing was saved.");
    buf = Buffer.from(b64, "base64");
  } else if (a.url) {
    const url = httpsLink(a.url);
    if (!url) fail("url must start with https://. Nothing was saved.");
    let res;
    try { res = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined }); } catch { fail("The site could not open that link. Send the picture itself in image_base64. Nothing was saved."); }
    if (!res.ok) fail(`That link answered ${res.status}. Send the picture itself in image_base64. Nothing was saved.`);
    if (Number((res.headers && res.headers.get && res.headers.get("content-length")) || 0) > COVER_MAX) fail("The picture is over 4 MB. Nothing was saved.");
    buf = Buffer.from(await res.arrayBuffer());
  } else fail("Send the cover as image_base64 or url: image_base64 = the file itself, url = a link the site can open without signing in. Nothing was saved.");
  if (buf.length > COVER_MAX) fail("The picture is over 4 MB. Send a smaller JPG (3000 x 3000 at about 85% quality is fine). Nothing was saved.");
  const pic = pictureOf(buf);
  if (!pic) fail("That is not a JPG, PNG or WebP picture (a share page or a sign-in page instead of the file?). Send the picture itself. Nothing was saved.");
  if (pic.w != null && (pic.w !== pic.h || pic.w < 3000)) fail(`The picture is ${pic.w} x ${pic.h}: a cover is a square 3000 x 3000 (the song page and the stores). Nothing was saved.`);
  const id = newId("c", now) + Math.floor(Math.random() * 1e4).toString(36);
  const at = new Date(now).toISOString();
  await store.setJSON(`covers/${id}.json`, { type: COVER_TYPES[pic.ext], b64: buf.toString("base64") });
  const gone = await mutate(store, "covers.json", [], (list) => {
    list.unshift({ id, ext: pic.ext, song, by, at, bytes: buf.length, w: pic.w, h: pic.h });
    const old = list.splice(40);
    return { value: old };
  });
  for (const x of gone || []) { try { await store.delete(`covers/${x.id}.json`); } catch {} }
  return { id, link: `https://badscandal.com/api/staff/cover/${id}.${pic.ext}`, width: pic.w, height: pic.h, bytes: buf.length, warnings: coverWarnings(pic.w, pic.h) };
}
/* GET /api/staff/cover/<id>.<ext>: public, the picture only, never anything else on the desk */
export async function coverResponse(store, name) {
  const m = /^(c[a-z0-9]{4,40})\.(jpg|png|webp)$/.exec(String(name || ""));
  const nf = () => new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  if (!m) return nf();
  let doc = null;
  try { doc = await store.get(`covers/${m[1]}.json`, { type: "json" }); } catch {}
  if (!doc || !doc.b64 || doc.type !== COVER_TYPES[m[2]]) return nf();
  return new Response(Buffer.from(doc.b64, "base64"), { status: 200, headers: { "content-type": doc.type, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" } });
}

/* Luke said yes to lyrics: the step note stops saying none were provided, and a card blocker waiting on them clears */
async function settleLyricsYes(store, now, id, title) {
  const at = new Date(now).toISOString();
  await mutate(store, REL_KEY, [], (list) => {
    const r = list.find((x) => x.id === id);
    if (!r) return { skip: true, value: null };
    const st = (r.steps || []).find((s) => s.key === "lyrics");
    if (st && /none provided/i.test(st.note || "")) {
      st.note = "Luke said yes to the lyrics.";
      if (st.status === "blocked") st.status = "todo";
      st.at = at;
    }
    return { value: r };
  });
  await mutate(store, "cards.json", {}, (doc) => {
    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
    let changed = false;
    for (const k of Object.keys(d)) {
      const c = d[k];
      if (!c || !c.blockers || !/lyric/i.test(c.blockers) || !mentionsSong(c.blockers, title)) continue;
      c.blockers = ""; c.blockersAt = at; changed = true;
    }
    return changed ? { replace: d, value: true } : { skip: true, value: false };
  });
}
/* Luke said "Yes, correct": apply it in his name. Returns {done, text} or {done:false, error}; never throws
   (the answer is already saved and the question closed). The bot that asked is told either way. */
async function applyProposal(store, now, roster, parent, via) {
  const p = parent.proposal, asker = parent.from, said = `proposed by ${asker}` + (via ? `, Luke said yes via ${via}` : "");
  let out;
  try {
    if (p.action === "page" || p.action === "track" || p.action === "card") {
      if (!songDispatch) throw new StaffError("The site is not connected to GitHub here, so nothing was built.");
      const job = p.action === "page" ? { kind: "new", slug: p.slug, title: p.title, date: p.date, cover: p.cover } : p.action === "card" ? { kind: "card", slug: p.slug } : { kind: "track", slug: p.slug, track: p.track };
      const d = await songDispatch({ ...job, by: asker, msg: parent.id });
      if (!d || !d.ok) throw new StaffError((d && d.error) || "GitHub could not be asked. Nothing was built.");
      out = { done: true, text: p.action === "card" ? `GitHub is putting ${p.title} on the home card now (about 2 minutes). Open badscandal.com to make sure.` : p.action === "page"
        ? `GitHub is building badscandal.com/${p.slug} now. It runs the song-page checks and puts it live in about 2 minutes; if a check fails nothing goes live and you get a "Not done" message here with the reason. Open the page to make sure, then mark your page step done with the link.`
        : `GitHub is putting the Spotify link on badscandal.com/${p.slug} now (about 2 minutes). Open the page to make sure the button says Listen on Spotify and opens the song.` };
    } else if (p.action === "profile") {
      /* L12: yes remembers the image. The platform changes only when the owner uploads it and records it. */
      out = { done: true, text: await approveProfile(store, now, p, asker, parent.id) };
    } else if (p.action === "add") {
      const r = await saveRelease(store, now, roster, { by: "Luke", title: p.title, date: p.date || "", pack: p.pack || {}, from: said });
      let sent = "";
      if (p.send) { const s = await sendRelease(store, now, roster, { by: "Luke", id: r.id, anyway: true }); sent = s.alreadyOut ? " It was recorded as already out." : " It went to the team: every bot has its steps."; }
      if (filled((p.pack || {}).lyrics)) { await approveRelease(store, now, roster, { by: "Luke", via, id: r.id, what: "lyrics", msg: parent.id, words: `said yes to ${asker}'s lyrics` }); await settleLyricsYes(store, now, r.id, r.title); }
      out = { done: true, id: r.id, text: `${r.title} is on the desk${r.status === "draft" && !p.send ? " as a draft in the pipeline" : ""}.${sent}` + (filled((p.pack || {}).lyrics) ? " The lyrics are recorded as approved by Luke." : "") };
    } else {
      const cur = (await listReleases(store)).find((x) => x.id === p.id);
      if (!cur || cur.status === "cancelled") throw new StaffError(`${p.title} is no longer on the desk (or was cancelled).`);
      const b = p.before || { pack: {} };
      const moved = [];
      if ("title" in b && cur.title !== b.title) moved.push("the title");
      if ("date" in b && (cur.date || "") !== b.date) moved.push("the release day");
      for (const k of Object.keys(b.pack || {})) if (((cur.pack || {})[k] || "") !== b.pack[k]) moved.push(FIELD[k] ? FIELD[k].short : k);
      if (moved.length) throw new StaffError(`${joinWords(moved)} changed since ${asker} asked, so nothing was overwritten. ${asker}: look at it again and ask Luke again if it is still needed.`);
      const scheduled = cur.status === "scheduled";
      if (p.newTitle || Object.keys(p.pack || {}).length || (p.date && !scheduled)) await saveRelease(store, now, roster, { by: "Luke", id: p.id, ...(p.newTitle ? { title: p.newTitle } : {}), ...(p.date && !scheduled ? { date: p.date } : {}), pack: p.pack || {} });
      if (p.date && scheduled) await moveRelease(store, now, roster, { by: "Luke", id: p.id, date: p.date });
      if (p.send) await sendRelease(store, now, roster, { by: "Luke", id: p.id, anyway: true });
      const at = new Date(now).toISOString();
      await mutate(store, REL_KEY, [], (list) => { const r = list.find((x) => x.id === p.id); if (!r) return { skip: true, value: null }; logIt(r, at, "Luke", `Luke said yes to ${asker}'s changes` + (via ? ` (via ${via})` : "")); return { value: r }; });
      /* the lyrics he said yes to ARE the final lyrics (16 Nov 2026, Verse: the pack had 5x "fode" while Luke approved 4x) */
      const lyr = "lyrics" in (p.pack || {}) && filled(p.pack.lyrics);
      if (lyr) { await approveRelease(store, now, roster, { by: "Luke", via, id: p.id, what: "lyrics", msg: parent.id, words: `said yes to ${asker}'s lyrics` }); await settleLyricsYes(store, now, p.id, p.newTitle || cur.title); }
      out = { done: true, id: p.id, text: `${p.newTitle || cur.title}: the changes are made${p.date && scheduled ? " (every open step moved with the new day, and the team is told)" : ""}${p.send ? "; it went to the team" : ""}.` + (lyr ? " The lyrics are recorded as approved by Luke." : "") };
    }
  } catch (e) { out = { done: false, error: e && e.message ? e.message : "it could not be applied" }; }
  try { await sendMessage(store, now, roster, { from: "HQ", to: asker, needs: "none", text: out.done ? `Done: Luke said yes. ${out.text}` : `Not done: ${out.error}` }); } catch {}
  return out;
}

/* one note to the whole team; a full board must not undo the release change that was already saved.
   Sent by "HQ", the site itself (11 Nov 2026): it names who did it, and it is not a message Luke typed,
   so it doesn't read as one on his own board. */
async function tellTeam(store, now, roster, text) {
  try { return (await sendMessage(store, now, roster, { from: "HQ", to: "all", text, needs: "none" })).message.id; } catch { return null; }
}

/* Luke or Claude: start a draft, or change one. pack = only the fields being set ("" clears one);
   the fields left out keep their value. Changing the title keeps the id. */
export async function saveRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  lukeOrClaude(by, "start or edit a release pack");
  const today = spDay(now), at = new Date(now).toISOString();
  const title = clean(a.title, 120);
  noSecrets(title);
  const dateGiven = a.date !== undefined && a.date !== null;
  const date = clean(a.date, 10);
  if (date && !isDay(date)) fail("The release day must be a date written YYYY-MM-DD, for example 2026-12-11.");
  const pack = a.pack == null ? {} : a.pack;
  if (typeof pack !== "object" || Array.isArray(pack)) fail("pack must be the fields of the release, each with its value.");
  const unknown = Object.keys(pack).filter((k) => !FIELD[k]);
  if (unknown.length) fail(`${unknown.length === 1 ? "This is not a field" : "These are not fields"} of the release pack: ${unknown.map((k) => clean(k, 40)).join(", ")}. The fields are: ${PACK_FIELDS.map((f) => f.key).join(", ")}.`);
  const values = Object.fromEntries(Object.keys(pack).map((k) => [k, packValue(k, pack[k])]));
  const id = a.id ? clean(a.id, 60) : "";
  /* a day in the past is allowed since 11 Nov 2026 (V2): a song that is already out is recorded for its
     deal; sending it creates no dated steps */
  const pastNote = (d) => (d && d < today ? " (already out)" : "");
  let news = ""; /* what Drop is told when the deal changes a release already sent (set inside the write) */
  const saved = await mutate(store, REL_KEY, [], (list) => {
    news = "";
    if (id) {
      const r = list.find((x) => x.id === id);
      if (!r) fail(`There is no release with the id "${id}".`);
      if (r.status === "cancelled") fail(`${r.title} was cancelled. Start a new release instead.`);
      const changes = [];
      if (title && title !== r.title) {
        /* two live releases with one name: the bots could only ever reach one of them, and /hq's merged
           list would drop the other (fixed 11 Nov 2026) */
        const k = songKey(title), other = k && list.find((x) => x !== r && x.status !== "cancelled" && (x.id === k || songKey(x.title) === k));
        if (other) fail(`There is already a release called "${other.title}"${other.status === "draft" ? " (a draft)" : ""}. Pick another title, or cancel that one first. Nothing was saved.`, "exists");
        changes.push(`renamed it from "${r.title}" to "${title}"`); r.title = title;
      }
      if (dateGiven && date !== (r.date || "")) {
        if (r.status === "scheduled") fail(`${r.title} has already gone to the team. Use "Change the date" instead: it moves every open step and tells the team.`);
        changes.push(date ? `set the release day to ${dayWords(date)}${pastNote(date)}` : "cleared the release day");
        r.date = date;
      }
      r.pack = r.pack || {};
      const changed = Object.keys(values).filter((k) => (r.pack[k] || "") !== values[k]);
      for (const k of changed) { if (values[k]) r.pack[k] = values[k]; else delete r.pack[k]; }
      if (changed.includes("storeStatus") && values.storeStatus) storeEntry(r, { status: values.storeStatus, on: today, at, by });
      /* a step that needs a field (the Canvas) applies once the field is filled, and stops applying when cleared; an
         optional step (the video pitch, the This Is pin) follows its Yes the same way (26 Nov 2026) */
      syncFieldSteps(r, changed, today);
      if (changed.length) changes.push(`changed ${joinWords(changed.map((k) => FIELD[k].short))}`);
      /* the deal changed on a release already sent: the upload and the approval follow it, and Drop is told */
      if (changed.some((k) => k === "kind" || k === "distributor")) {
        const moved = applyDeal(r, today);
        if (moved.length) changes.push(`${labelDelivers(r.pack) ? "skipped" : "reopened"} ${joinWords(moved)} (${labelDelivers(r.pack) ? "the label delivers it" : "we deliver it"})`);
        news = dealNews(r, by, moved);
      }
      if (!changes.length) return { skip: true, value: r };
      r.updatedAt = at;
      logIt(r, at, by, `${by} ${changes.join("; ")}`);
      return { value: r };
    }
    if (!title) fail("A release needs its title.");
    /* the same form sent twice must not make two releases; a cancelled one may be started again. The
       whole name is compared (not the 40-character id), so two long titles that only start alike are two
       releases. */
    const k = songKey(title), clash = k && list.find((x) => x.status !== "cancelled" && (x.id === k || songKey(x.title) === k));
    if (clash) fail(`There is already a release called "${clash.title}" (${clash.status === "draft" ? "a draft" : "sent to the team"}). Open it and edit it instead of starting a second one.`, "exists");
    /* a title with no Latin letter or digit ("Ночь") still gets an address of its own */
    const base = releaseId(title) || "r" + Number(now).toString(36);
    let nid = base;
    for (let n = 2; list.some((x) => x.id === nid); n++) nid = base + n;
    if (list.length >= LIMITS.releases) fail(`The desk holds ${LIMITS.releases} releases, which is the limit. Nothing was saved. ` + (by === "Claude"
      ? "Remove old ones first (POST /api/staff/release/remove with the id): a cancelled release, or one that came out more than 90 days ago."
      : "Ask Claude to remove old ones: a cancelled release, or one that came out more than 90 days ago, can be removed."), "limit");
    const r = { id: nid, title, date, status: "draft", createdAt: at, createdBy: by, updatedAt: at, sentAt: null, tight: false,
      pack: Object.fromEntries(Object.entries(values).filter(([, v]) => v)), steps: [], log: [] };
    logIt(r, at, by, `${by} started the song` + (date ? ` for ${dayWords(date)}${pastNote(date)}` : "") + (a.from ? ` (${clean(a.from, 80)})` : ""));
    list.unshift(r);
    return { value: r };
  });
  /* ONE message to the owner of the upload; a full board must not undo the change already saved */
  if (news) try { await sendMessage(store, now, roster, { from: "HQ", to: STEP.upload.owner, text: news, needs: "action" }); } catch {}
  return saved;
}

/* Luke or Claude: the pack goes to the team. The steps get their dates and ONE note goes to all.
   a.anyway (Luke or Claude, 11 Nov 2026): sent with required fields still missing; they stay on the
   release as warnings ("Sent without …"). A release day in the past: the song is ALREADY OUT and is
   recorded for its deal: every step skipped, no dates, and nobody is told (there is nothing to do). */
export async function sendRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  lukeOrClaude(by, "send a release to the team");
  const today = spDay(now), at = new Date(now).toISOString();
  const anyway = a.anyway === true;
  const seenIn = await getSightings(store).catch(() => null); /* already showing in Spotify for Artists? */
  const out = await mutate(store, REL_KEY, [], (list) => {
    const r = list.find((x) => x.id === clean(a.id, 60));
    if (!r) fail(`There is no release with the id "${clean(a.id, 60)}".`);
    if (r.status === "scheduled") return { skip: true, value: { release: r, already: true } }; /* sent twice: nothing happens the second time */
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Start a new release instead.`);
    const miss = releaseView(r, today).missing.filter((m) => m.required);
    const noDay = !isDay(r.date); /* the steps are dated from it: never sent without it, not even anyway */
    if (miss.length && (!anyway || noDay)) {
      const e = new StaffError(`Still missing: ${miss.map((m) => m.short).join(", ")}. Fill ${miss.length === 1 ? "it" : "them"} in, then send again.` +
        (noDay ? " The release day can't be left out: every step is dated from it." : " Or send anyway: what is missing stays on the release as a warning."), "missing");
      e.missing = miss.map((m) => m.key); e.anyway = !noDay; throw e;
    }
    const alreadyOut = r.date < today;
    const s = scheduleSteps(r.date, today, { alreadyOut, labelDelivers: labelDelivers(r.pack), prevDate: prevReleaseDate(list, r.id, r.date), pack: r.pack });
    /* sentWithout (11 Nov 2026, review): what "send anyway" left out, kept on the release. Only this makes the
       "Sent without …" warning: a release sent before a field was required was never sent without it. */
    Object.assign(r, { status: "scheduled", sentAt: at, updatedAt: at, steps: s.steps, tight: s.tight, sentWithout: miss.map((m) => m.key), ...(alreadyOut ? { alreadyOut: true } : {}) });
    /* Atlas's last report already shows it (a song Luke put in the pipeline from that report): its
       Spotify step is done from the start, in Atlas's name, and the pitch is open */
    const shown = !alreadyOut && seenIn && seenIn.list.find((x) => sightMatch(x, [r], seenIn.answers) === r);
    if (shown) { const st = r.steps.find((x) => x.key === "spotify"); Object.assign(st, { status: "done", note: spotNote(shown, r), at, by: seenIn.by }); freeWaiting(r, "spotify", today); }
    const without = miss.length ? ` without ${joinWords(miss.map((m) => m.short))} (sent anyway)` : "";
    logIt(r, at, by, alreadyOut ? `${by} recorded it as already out (${dayWords(r.date)}): no steps` + without
      : `${by} sent it to the team for ${dayWords(r.date)}` + (s.tight ? ` (${daysBetween(today, r.date)} days before release: the early steps are due today)` : "") + without);
    reorderPages(list, today, at);
    return { value: { release: r, already: false, alreadyOut, without: miss.map((m) => m.key) } };
  });
  if (out.already || out.alreadyOut) return { ...out, told: null };
  const r = out.release;
  const missText = out.without.length ? ` Still missing, to be added to the pack: ${joinWords(out.without.map((k) => FIELD[k].short))}.` : "";
  const label = labelDelivers(r.pack) ? ` ${r.pack.label || "The label"} delivers it to the stores: no RouteNote upload for us.` : "";
  const told = await tellTeam(store, now, roster, `New release from ${by}: ${r.title}, out ${dayWords(r.date)}. The pack is on the desk (tool release_pack). Your steps and their dates are in my_day.` +
    (r.tight ? ` It is ${daysBetween(today, r.date)} days away, so the steps that should already be done are due today.` : "") + label + missText);
  return { ...out, told };
}

/* Luke or Claude: a new release day. Open steps get new dates; done steps keep theirs. */
export async function moveRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  lukeOrClaude(by, "move a release");
  const today = spDay(now), at = new Date(now).toISOString();
  const date = clean(a.date, 10);
  if (!isDay(date)) fail("The new release day must be a date written YYYY-MM-DD, for example 2026-12-11.");
  const out = await mutate(store, REL_KEY, [], (list) => {
    const r = list.find((x) => x.id === clean(a.id, 60));
    if (!r) fail(`There is no release with the id "${clean(a.id, 60)}".`);
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Start a new release instead.`);
    /* a song recorded after it came out only corrects its day; a release still to come can't move into the past */
    if (r.alreadyOut ? date > today : date < today) fail(r.alreadyOut ? `${r.title} was recorded as already out: its day must be today or earlier.` : `${dayWords(date)} has already passed. Pick today or a later day.`);
    const from = r.date || "";
    if (from === date) return { skip: true, value: { release: r, moved: false } };
    let added = false, doneOutside = [];
    if (r.status === "scheduled" && !r.alreadyOut) {
      const s = scheduleSteps(date, today, { prevDate: prevReleaseDate(list, r.id, date) });
      /* a release sent before the Spotify step existed gets it now, when Luke moves it (11 Nov 2026) */
      if (!r.steps.some((x) => x.key === "spotify")) {
        const n = s.steps.find((x) => x.key === "spotify"), at2 = r.steps.findIndex((x) => x.key === "pitch");
        /* its pitch already went out (review, 11 Nov 2026): the step is history, not a new job for Atlas */
        const pitched = at2 >= 0 && finished(r.steps[at2]);
        r.steps.splice(at2 < 0 ? r.steps.length : at2, 0, pitched ? { ...n, status: "skipped", note: PITCHED_NOTE, at, by } : { ...n });
        added = pitched ? "skipped" : true;
      }
      for (const st of r.steps) if (!finished(st)) { const n = s.steps.find((x) => x.key === st.key); if (n) st.due = n.due; }
      r.tight = s.tight; /* moved months out, every open step has its full time again: no longer "sent late" */
      /* done with the OLD date somewhere outside the desk (the store, YouTube, the song page) */
      doneOutside = r.steps.filter((st) => st.status === "done" && DATED_OUTSIDE.includes(st.key)).map((st) => `${st.label} (${st.owner})`);
    }
    r.date = date; r.updatedAt = at;
    logIt(r, at, by, (from ? `${by} moved the date from ${dayWords(from)} to ${dayWords(date)}` : `${by} set the release day to ${dayWords(date)}`) + (added ? "; added the step \"Showing as upcoming in Spotify for Artists\"" + (added === "skipped" ? " (skipped: the pitch was already sent)" : "") : ""));
    reorderPages(list, today, at);
    return { value: { release: r, moved: true, from, doneOutside } };
  });
  if (!out.moved || out.release.status !== "scheduled" || out.release.alreadyOut) return { ...out, told: null };
  const told = await tellTeam(store, now, roster, `${by} moved ${out.release.title} from ${dayWords(out.from)} to ${dayWords(date)}. Every step that is not done has a new date: see my_day.` +
    (out.doneOutside.length ? ` Already done with the old date, so change it there too: ${joinWords(out.doneOutside)}.` : ""));
  return { ...out, told };
}

/* Luke or Claude: called off. The team is told only if it had heard of it (a draft never went out). */
export async function cancelRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  lukeOrClaude(by, "cancel a release");
  const at = new Date(now).toISOString();
  const out = await mutate(store, REL_KEY, [], (list) => {
    const r = list.find((x) => x.id === clean(a.id, 60));
    if (!r) fail(`There is no release with the id "${clean(a.id, 60)}".`);
    if (r.status === "cancelled") return { skip: true, value: { release: r, was: "cancelled" } };
    const was = r.status;
    r.status = "cancelled"; r.updatedAt = at;
    logIt(r, at, by, `${by} cancelled it`);
    reorderPages(list, spDay(now), at);
    return { value: { release: r, was } };
  });
  if (out.was !== "scheduled") return { ...out, told: null };
  const told = await tellTeam(store, now, roster, `${by} cancelled ${out.release.title} (out ${dayWords(out.release.date)}). Stop working on its steps.`);
  return { ...out, told };
}

/* Luke or Claude: take an old release off the desk for good (11 Nov 2026), so the 60-release limit
   never locks the desk. Only a cancelled release, or one that came out more than 90 days ago. */
export async function removeRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  lukeOrClaude(by, "remove a release");
  const today = spDay(now);
  return mutate(store, REL_KEY, [], (list) => {
    const i = list.findIndex((x) => x.id === clean(a.id, 60));
    if (i < 0) fail(`There is no release with the id "${clean(a.id, 60)}".`);
    const r = list[i];
    const old = r.status === "scheduled" && isDay(r.date) && daysBetween(r.date, today) > 90;
    if (r.status !== "cancelled" && !old) fail(`${r.title} can't be removed: only a cancelled release, or one that came out more than 90 days ago, can be. Cancel it first if it is not happening.`, "not_allowed");
    list.splice(i, 1);
    return { value: { removed: true, id: r.id, title: r.title, left: list.length } };
  });
}

/* who may fill a field: Luke and Claude anything; Nova whatever any bot may fill; a bot its own */
/* 29 Nov 2026 (Songs, Luke: "bots should be able to update these cards fully"): a field with no owner (the cover,
   the master, the store details, the pitch notes...) may now be corrected by any bot, so a card never waits on
   Luke for a detail a bot can see. What stays Luke's (LUKE_FIELDS; a bot asks with propose_release and he says
   yes): whose song it is and the deal (ownership is money), the master itself (a wrong link sends the wrong
   audio to the stores), his lyrics, his three switches and his own ad notes. The title and the release day
   were never pack fields: propose_release too. */
export const LUKE_FIELDS = ["kind", "label", "split", "distributor", "deal", "wav", "lyrics", "videoPitch", "thisIs", "adplan", "prehq"];
export const botFillable = (f) => !!f && (f.fill.length > 0 || !LUKE_FIELDS.includes(f.key));
const mayFill = (f, by) => by === "Luke" || by === "Claude" || (f.fill.length ? by === "Nova" || f.fill.includes(by) : !LUKE_FIELDS.includes(f.key));
export const fieldsFor = (bot) => PACK_FIELDS.filter((f) => mayFill(f, bot)).map((f) => f.key);

/* a bot fills ONE field it is responsible for (Drop the ISRC, Verse the lyrics...) */
export async function fillRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  const key = Object.keys(FIELD).find((k) => low(k) === low(a.field));
  if (!key) { const mine = fieldsFor(by); fail(`"${clean(a.field, 40)}" is not a field of the release pack.` + (mine.length ? ` You can fill: ${mine.join(", ")}.` : " There is no field for you to fill.")); }
  const f = FIELD[key];
  if (!mayFill(f, by)) fail(f.fill.length ? `${f.short} is filled by ${f.fill.join(" or ")} (or Nova, Luke or Claude), not by you. If it is wrong or missing, send ${f.fill[0]} a message.`
    : `${f.short} is filled by Luke or Claude only, not by you. If it is wrong or missing, ask Luke with propose_release (he says yes with one tap), or send Luke a message.`, "not_allowed");
  const value = packValue(key, a.value);
  if (!value) fail(`value is empty. Write the ${f.short} itself.`);
  if (key === "storeStatus" && value === "rejected") fail("A rejection needs RouteNote's reason: use store_status with status rejected and the reason. Nothing was saved.");
  const at = new Date(now).toISOString();
  return mutate(store, REL_KEY, [], (list) => {
    const r = findRelease(list, a.id || a.song, { drafts: by === "Luke" || by === "Claude" });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was saved.`);
    r.pack = r.pack || {};
    if (r.pack[key] === value) return { skip: true, value: r };
    const had = filled(r.pack[key]);
    if (key === "storeStatus") storeEntry(r, { status: value, on: spDay(now), at, by });
    r.pack[key] = value; r.updatedAt = at;
    logIt(r, at, by, `${by} ${had ? "changed" : "filled"} ${f.short}`);
    const today = spDay(now);
    /* filling the Canvas link brings its step back; an optional step follows its Yes (only Luke or Claude may set those) */
    syncFieldSteps(r, [key], today);
    return { value: r };
  });
}

/* the step's owner, Nova, Claude or Luke marks a step. A bot's mark is also a line in the live log. */
export async function setStep(store, now, roster, a) {
  /* licence is a Label step only (18 Nov 2026). Official releases keep their current steps. */
  if (low(a.step) === "licence") fail("Badscandal releases have no licence step. A Label cover uses release_step with workspace \"label\" and step \"licence\", and only the Licence bot or Nova can mark it.");
  const by = whoIs(a.by, roster, { people: true });
  const today0 = spDay(now);
  const status = low(a.status);
  if (!STEP_STATUS.includes(status)) fail(`status must be one of: ${STEP_STATUS.join(", ")}. Use done only when it is really done.`);
  /* done_on (14 Nov 2026, batch 3): the real day it was done, when that was before today (a pack sent
     late: the upload was done days earlier, and must not read "done today") */
  const doneOn = a.done_on != null && String(a.done_on).trim() ? clean(a.done_on, 10) : "";
  if (doneOn && !isDay(doneOn)) fail("done_on must be a date written YYYY-MM-DD, for example 2026-11-09. Nothing was saved.");
  if (doneOn && status !== "done") fail("done_on goes only with status done: the day the step was really done. Nothing was saved.");
  if (doneOn && doneOn > today0) fail(`done_on can't be in the future (${dayWords(doneOn)}). Nothing was saved.`);
  const note = cleanText(a.note, 240);
  const rawLink = clean(a.link, 400), link = httpsLink(rawLink);
  if (rawLink && !link) fail("link must start with https:// . Nothing was saved.");
  if (status === "blocked" && note.length < 3) fail("A blocked step needs a note: say exactly what is needed and from whom.");
  if (status === "skipped" && !["Luke", "Claude", "Nova"].includes(by)) fail("Only Luke, Claude or Nova can skip a step (a step that does not apply to this release). If yours does not apply, tell Nova.", "not_allowed");
  if (status === "skipped" && note.length < 3) fail("A skipped step needs a note: say why it does not apply to this release.");
  noSecrets(note, link);
  const at = new Date(now).toISOString(), today = spDay(now);
  const { release: r, st, changed } = await mutate(store, REL_KEY, [], async (list) => {
    const r = findRelease(list, a.id || a.song, { drafts: by === "Luke" || by === "Claude" });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was saved.`);
    if (r.status !== "scheduled") fail(`${r.title} has not been sent to the team yet, so it has no steps.`);
    const want = low(a.step);
    const st = (r.steps || []).find((s) => s.key === want || low(s.label) === want);
    if (!st) fail(`"${clean(a.step, 60)}" is not a step of this release. The steps are: ${r.steps.map((s) => s.key).join(", ")}.`);
    if (st.key==="upload"&&deliveryStep(r,(await readDoc(store,DELIVERY_KEY,null)).data,spDay))
      fail("This upload belongs to the Mac. Check the existing RouteNote handoff in HQ.","not_allowed");
    if (by !== st.owner && !["Nova", "Claude", "Luke"].includes(by)) fail(`"${st.label}" is ${st.owner}'s step. Only ${st.owner}, Nova, Claude or Luke can mark it. Mark only your own steps.`, "not_allowed");
    /* Luke's own step is his approval ("Only Luke approves ... public posts"): nobody else marks it done */
    if (st.owner === "Luke" && (status === "done" || status === "skipped") && by !== "Luke") fail(`"${st.label}" is Luke's own approval: only Luke can mark it ${status}, on his dashboard. If it is ready for him, send Luke ONE message.`, "not_allowed");
    /* the pitch can't really have gone out before the song shows in Spotify for Artists (11 Nov 2026), the
       ads before the song page is live, the lyrics before the song is out (15 Nov 2026): a bot is told what
       comes first; Luke and Claude may still record what they know */
    const w = waitingFor(r.steps, st, r.date, today0);
    if (w && status === "done" && !PEOPLE.includes(by)) fail(`"${st.label}" ` + (w.key === "release" ? (st.key === "ads" ? `waits for the release day (${dayWords(r.date)}): the ads are made with Luke once the song is out, never before and never alone.` : `waits for the release day (${dayWords(r.date)}): the lyrics go on Musixmatch once the song is out and shows there. Not showing yet is not a block.`)
      : `is waiting for "${w.label}" (${w.owner}): it can't be done before that.` + (w.key === "spotify" ? " When the song shows as upcoming in Spotify for Artists, Atlas reports it with spotify_upcoming and the pitch opens." : w.key === "page" ? " The ads link to the song page (badscandal.com/<song>, with the Meta pixel), so they start once Webmaster has it live." : "")), "waiting");
    /* L7: the one-pitch rule is not undone by marking the skipped pitch done */
    if (st.key === "pitch" && status === "done" && st.status === "skipped" && st.rule === ONE_PITCH) fail(`${st.note || "This song is not pitched: another song is the one pitched in these two weeks."} Nothing was saved.`);
    if (st.status === status && st.note === note && (!link || st.link === link) && (!doneOn || st.doneOn === doneOn)) return { skip: true, value: { release: r, st, changed: false } };
    Object.assign(st, { status, note, ...(link ? { link } : {}), at, by });
    /* a done step gets a day: the one given, or today (18 Nov 2026) */
    if (status === "done") st.doneOn = doneOn || today; else delete st.doneOn;
    if (finished(st)) freeWaiting(r, st.key, today);
    /* a done step's link fills the matching pack field when that field is still empty (page, video, …) */
    if (status === "done" && link && FIELD[st.key] && FIELD[st.key].kind === "link" && !filled((r.pack || {})[st.key])) { r.pack = r.pack || {}; r.pack[st.key] = link; }
    r.updatedAt = at;
    logIt(r, at, by, `${by}: ${st.label} — ${status === "todo" ? "reopened" : status}` + (doneOn ? ` on ${dayWords(doneOn)}` : "") + (note ? ` (${note})` : ""));
    return { value: { release: r, st, changed: true } };
  });
  if (changed && !PEOPLE.includes(by)) {
    try {
      await postUpdate(store, now, roster, { bot: by, status: status === "todo" || status === "skipped" ? "info" : status, message: `${r.title}: ${st.label} — ${status === "todo" ? "reopened" : status}` + (note ? `: ${note}` : ""), link: st.link }, { release: r.id });
    } catch {} /* the step is saved; a full live log must not undo it */
  }
  /* 29 Nov 2026: a step done (or skipped) takes HQ's "still hasn't done" notification with it */
  if (changed && finished(st)) await clearChase(store, now, (key) => key === `s:${r.id}:${st.key}`);
  return r;
}

/* 29 Nov 2026 (Songs, Luke: "released means it's out bots should be able to trigger that"): somebody who saw
   the song live confirms it is out, with its Spotify track link. Drop, Atlas, Webmaster, Nova, or Luke from the
   song's page. Stored as r.out = { on, by, link, at }; the link is kept in its plain form
   (https://open.spotify.com/track/<id>, whatever country or share code it was copied with) and fills the pack's
   Spotify track link when that is empty.
     the same link again          nothing changes (changed: false)
     another link (or another on) corrects the mark; the pack's link follows when it was the one this mark filled
     unmark: true                 Nova or Luke only: takes a mistaken mark off (the pack's link stays)
   Refused: a draft or a cancelled release, and a song whose release day is still ahead (an early release is a
   change of the release day first, which is Luke's yes). The steps are not touched: an open one still shows.
   Returns { ok, id, title, out, outState, changed, release }. */
export async function markReleased(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  const unmark = a.unmark === true;
  if (!RELEASE_MARKERS.includes(by)) fail(`Only ${joinWords(RELEASE_MARKERS.filter((n) => n !== "Luke"))} (or Luke, on the song's page) confirm that a song is out. If you saw it live, tell Nova. Nothing was saved.`, "not_allowed");
  if (unmark && !RELEASE_UNMARKERS.includes(by)) fail("Only Nova or Luke can take a released mark off. If a song was marked by mistake, tell Nova. Nothing was saved.", "not_allowed");
  const today = spDay(now), at = new Date(now).toISOString();
  const given = clean(a.spotify_link, 400);
  const m = SPOTIFY_TRACK_LINK.exec(given);
  if (!unmark && !given) fail("spotify_link is needed: the song's own Spotify track link, https://open.spotify.com/track/... , copied from Spotify once the song is live. Nothing was saved.");
  if (!unmark && !m) fail("spotify_link must be the song's Spotify TRACK link: it starts with https://open.spotify.com/track/ (not an album, an artist, a playlist or a pre-save page). Nothing was saved.");
  const link = m ? `https://open.spotify.com/track/${m[2]}` : "";
  const on = a.on != null && String(a.on).trim() ? clean(a.on, 10) : "";
  if (on && !isDay(on)) fail("on must be the day it came out, written YYYY-MM-DD, for example 2026-11-27. Nothing was saved.");
  if (on && on > today) fail(`on can't be in the future (${dayWords(on)}). Nothing was saved.`);
  const out = await mutate(store, REL_KEY, [], (list) => {
    const r = findRelease(list, a.id || a.song, { drafts: by === "Luke" });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was saved.`);
    if (r.status !== "scheduled") fail(`${r.title} has not been sent to the team yet, so it can't be marked released. Nothing was saved.`);
    if (unmark) {
      if (!r.out) return { skip: true, value: { release: r, changed: false } };
      delete r.out; r.updatedAt = at;
      logIt(r, at, by, `${by} took the released mark off`);
      return { value: { release: r, changed: true } };
    }
    if (!r.alreadyOut && isDay(r.date) && r.date > today) fail(`${r.title}'s release day is ${dayWords(r.date)}: it can't be marked released before that day. If it really came out early, the release day changes first: propose_release with the new day, and Luke says yes. Nothing was saved.`);
    const was = r.out && typeof r.out === "object" ? r.out : null;
    const day = on || (was && isDay(was.on) ? was.on : isDay(r.date) ? r.date : today);
    if (was && was.link === link && was.on === day) return { skip: true, value: { release: r, changed: false } };
    r.pack = r.pack || {};
    if (!filled(r.pack.spotifyTrack) || (was && r.pack.spotifyTrack === was.link)) r.pack.spotifyTrack = link;
    r.out = { on: day, by, link, at };
    r.updatedAt = at;
    logIt(r, at, by, was ? `${by} corrected the released mark: out ${dayWords(day)}` : `${by} marked it released: out ${dayWords(day)}`);
    return { value: { release: r, changed: true } };
  });
  const r = out.release;
  if (out.changed && !unmark && !PEOPLE.includes(by)) {
    try { await postUpdate(store, now, roster, { bot: by, status: "info", message: `${r.title}: marked released (out ${dayWords(r.out.on)})`, link: r.out.link }, { release: r.id }); } catch {} /* the mark is saved; a full live log must not undo it */
  }
  const state = outStateOf(r, today).outState;
  /* HQ's "still isn't confirmed out" goes with it */
  if (state !== "unconfirmed") await clearChase(store, now, (key) => key === `u:${r.id}`);
  return { ok: true, id: r.id, title: r.title, out: outRecord(r), outState: state, changed: out.changed, release: r };
}

/* L7 (18 Nov 2026): Atlas records a pitch he already sent, or an editorial playlist he saw in Spotify
   for Artists. This never sends a pitch and never calls Spotify. pitched_on marks the pitch step done
   on that day (the one-pitch rule then applies again). playlist + added_on is kept once the song is out. */
export async function logPitch(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!PITCH_LOGGERS.includes(by)) fail("Only Atlas records a Spotify pitch or an editorial playlist (Nova may record it for him). HQ never pitches a song: Atlas sends it in Spotify for Artists, then records it here.", "not_allowed");
  const pitchedOn = a.pitched_on != null && String(a.pitched_on).trim() ? clean(a.pitched_on, 10) : "";
  const playlist = clean(a.playlist, 80);
  const addedOn = a.added_on != null && String(a.added_on).trim() ? clean(a.added_on, 10) : "";
  if (!pitchedOn && !playlist) fail("Say what you saw. pitched_on is the day you sent the pitch, YYYY-MM-DD. Or playlist is the editorial playlist's name, with added_on. Nothing was saved.");
  if (addedOn && !playlist) fail("added_on goes with playlist: the editorial playlist's name, as Spotify for Artists shows it. Nothing was saved.");
  if (pitchedOn && !isDay(pitchedOn)) fail("pitched_on must be the day you sent the pitch, written YYYY-MM-DD. Nothing was saved.");
  if (playlist && playlist.length < 2) fail("playlist must be the editorial playlist's name, as Spotify for Artists shows it. Nothing was saved.");
  if (playlist && !addedOn) fail("added_on is the day the song was added to that playlist, YYYY-MM-DD. Nothing was saved.");
  if (addedOn && !isDay(addedOn)) fail("added_on must be a date written YYYY-MM-DD. Nothing was saved.");
  const today = spDay(now), at = new Date(now).toISOString();
  if (pitchedOn && pitchedOn > today) fail(`pitched_on can't be in the future (${dayWords(pitchedOn)}). Nothing was saved.`);
  if (addedOn && addedOn > today) fail(`added_on can't be in the future (${dayWords(addedOn)}). Nothing was saved.`);
  if (playlist) noSecrets(playlist);
  const out = await mutate(store, REL_KEY, [], (list) => {
    const r = findRelease(list, a.song || a.id, { drafts: by === "Luke" || by === "Claude" });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was saved.`);
    if (r.status !== "scheduled") fail(`${r.title} has not been sent to the team yet. Nothing was saved.`);
    let pitchChange = "", editChange = "", changed = false;
    if (pitchedOn) {
      const st = (r.steps || []).find((s) => s.key === "pitch");
      if (!st) fail(`${r.title} has no Spotify pitch step. Nothing was saved.`);
      if (st.status === "skipped" && st.rule === ONE_PITCH) fail(`${st.note || "This song is not pitched: another song is the one pitched in these two weeks."} Nothing was saved.`);
      if (r.alreadyOut || (st.status === "skipped" && st.note === OUT_NOTE)) fail(`${r.title} was already out when it was recorded, so there is no pitch to log. Nothing was saved.`);
      const w = waitingFor(r.steps, st, r.date, today);
      if (w && !PEOPLE.includes(by)) fail(`The pitch is waiting for "${w.label}": it can't be sent before that. When the song shows as upcoming in Spotify for Artists, report it with spotify_upcoming. Nothing was saved.`, "waiting");
      if (!(st.status === "done" && pitchedOnOf(st) === pitchedOn)) {
        Object.assign(st, { status: "done", at, by, doneOn: pitchedOn });
        freeWaiting(r, "pitch", today);
        logIt(r, at, by, `${by} recorded the Spotify pitch: sent ${dayWords(pitchedOn)}`);
        pitchChange = pitchedOn;
        changed = true;
        pitchRule(list, today, at);
      }
    }
    if (playlist) {
      if (!isDay(r.date) || r.date > today) fail(`Editorial playlist adds are recorded once ${r.title} is out${r.date ? ` (${dayWords(r.date)})` : ""}. Nothing was saved.`);
      if (addedOn < r.date) fail(`added_on (${dayWords(addedOn)}) is before the release day (${dayWords(r.date)}). Nothing was saved.`);
      const eds = Array.isArray(r.editorial) ? r.editorial : [];
      if (!eds.some((e) => isDay(e.date) && e.date === addedOn && samePlay(e.name, playlist))) {
        eds.push({ name: playlist, date: addedOn, by, at });
        r.editorial = eds.slice(-EDITORIAL_CAP);
        logIt(r, at, by, `${by} recorded an editorial playlist: ${playlist} (${dayWords(addedOn)})`);
        editChange = playlist;
        changed = true;
      }
    }
    if (!changed) return { skip: true, value: { release: r, already: true, pitchChange: "", editChange: "" } };
    r.updatedAt = at;
    return { value: { release: r, already: false, pitchChange, editChange } };
  });
  if (!out.already && !PEOPLE.includes(by)) {
    const bits = [out.pitchChange ? `Spotify pitch recorded, sent ${dayWords(out.pitchChange)}` : "", out.editChange ? `editorial playlist ${out.editChange}` : ""].filter(Boolean);
    try { await postUpdate(store, now, roster, { bot: by, status: "info", message: `${out.release.title}: ${bits.join("; ")}` }, { release: out.release.id }); } catch {}
  }
  return { ...out, view: releaseView(out.release, today) };
}

/* Drop (Nova, Claude, Luke): where the song is at the distributor, from the fixed list, with history.
   A rejection carries RouteNote's reason in its words. on = the day it happened, when not today.
   ready_to_resubmit (only while it is rejected): asks Luke "Ready to resubmit?" as ONE decision (Yes,
   resubmit / Not yet); his answer goes back to Drop like any answer. Asked again while that is open, the
   same question is returned, not a second one. */
export async function setStoreStatus(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!["Drop", "Nova", "Claude", "Luke"].includes(by)) fail("The status at the distributor is Drop's to keep (Nova may set it for him). If it is wrong, tell Drop.", "not_allowed");
  const status = storeWord(clean(a.status, 40));
  if (!status) fail(`status must be one of: ${STORE_STATUS.join(", ")} (RouteNote's "Pending Moderation" or "In review" = in moderation, "Action needed" = rejected). Nothing was saved.`);
  const reason = cleanText(a.reason, 300), note = cleanText(a.note, 300);
  const today = spDay(now), at = new Date(now).toISOString();
  const on = a.on != null && String(a.on).trim() ? clean(a.on, 10) : today;
  if (!isDay(on)) fail("on must be a date written YYYY-MM-DD, for example 2026-11-12. Nothing was saved.");
  if (on > today) fail(`on can't be in the future (${dayWords(on)}). Nothing was saved.`);
  noSecrets(reason, note);
  const ready = a.ready_to_resubmit === true || low(a.ready_to_resubmit) === "true";
  if (ready && status !== "rejected") fail("ready_to_resubmit goes only after a rejection, with status rejected: it asks Luke whether to resubmit. Nothing was saved.");
  const out = await mutate(store, REL_KEY, [], (list) => {
    const r = findRelease(list, a.id || a.song, { drafts: by === "Luke" || by === "Claude" });
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was saved.`);
    const cur = storeOf(r);
    /* asking Luke about a rejection already recorded: no new entry (the note goes in the question) */
    if (ready && cur.status === "rejected" && !reason) return { skip: true, value: { release: r, store: cur } };
    if (status === "rejected" && reason.length < 3) fail("A rejection needs its reason: write what RouteNote said, in its words, in reason. Nothing was saved.");
    /* the same status again with nothing new: no new entry */
    if (cur.status === status && !reason && !note && on === today) return { skip: true, value: { release: r, store: cur } };
    storeEntry(r, { status, on, at, by, reason, note });
    r.updatedAt = at;
    logIt(r, at, by, `${by}: at the distributor: ${status}` + (on !== today ? ` on ${dayWords(on)}` : "") + (reason ? ` (${reason})` : ""));
    return { value: { release: r, store: storeOf(r) } };
  });
  if (!ready) return out;
  const r = out.release, st = storeOf(r);
  const open = (await listMessages(store, now)).find((m) => m.ask === "resubmit" && m.release === r.id && isOpen(m));
  if (open) return { ...out, asked: open.id, already: true };
  const sentMsg = await sendMessage(store, now, roster, { from: by, to: "Luke", needs: "decision", options: RESUBMIT_OPTIONS, release: r.id, ask: "resubmit",
    text: `${r.title} (out ${dayWords(r.date)}): ready to resubmit to the distributor? It was rejected` + (st.reason ? `: "${st.reason}"` : "") + "." + (note ? ` What changed: ${note}` : "") });
  return { ...out, asked: sentMsg.message.id, already: false };
}

/* Luke approves the pitch or the final lyrics (batch 3): who, when, the exact text. Through Alfred: via
   "Alfred" and Luke's own words. The lyrics are approved as they are in the pack at that moment (the view
   says when they changed since). withdraw: takes the approval back. Nobody else approves. */
export async function approveRelease(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (by !== "Luke") fail("Only Luke approves the pitch or the final lyrics. Ask him with send_message and approval, and his answer records it.", "not_allowed");
  const what = low(a.what);
  if (!APPROVALS[what]) fail("what must be pitch or lyrics.");
  const via = a.via ? whoIs(a.via, roster) : "";
  const words = cleanText(a.words, 600);
  const at = new Date(now).toISOString();
  let text = "";
  if (!a.withdraw && what === "pitch") {
    text = cleanText(a.text, 3000);
    if (text.length < 10) fail("Write the pitch itself, exactly as it is approved, in text. Nothing was saved.");
    noSecrets(text);
  }
  return mutate(store, REL_KEY, [], (list) => {
    const r = list.find((x) => x.id === clean(a.id, 60)) || findRelease(list, a.id || a.song);
    if (r.status === "cancelled") fail(`${r.title} was cancelled. Nothing was saved.`);
    r.approvals = r.approvals || {};
    if (a.withdraw) {
      /* 18 Nov 2026, Luke: a Spotify pitch that has been sent can't be undone */
      if (what === "pitch" && (r.steps || []).some((s) => s.key === "pitch" && s.status === "done")) fail(`The Spotify pitch for ${r.title} was already sent. A sent pitch can't be taken back. Nothing was changed.`);
      if (!r.approvals[what]) return { skip: true, value: r };
      delete r.approvals[what]; r.updatedAt = at;
      logIt(r, at, by, `Luke took back the approval: ${APPROVALS[what].label.toLowerCase()}`);
      return { value: r };
    }
    if (what === "lyrics") {
      text = (r.pack || {}).lyrics || "";
      if (!filled(text)) fail(`There are no lyrics in the pack for ${r.title} yet: Luke fills them in first. Nothing was saved.`);
    }
    r.approvals[what] = { by: "Luke", ...(via ? { via } : {}), at, text, ...(words ? { words } : {}), ...(a.msg ? { msg: clean(a.msg, 20) } : {}) };
    r.updatedAt = at;
    logIt(r, at, by, `Luke approved the ${what === "pitch" ? "pitch" : "final lyrics"}` + (via ? ` (via ${via})` : ""));
    return { value: r };
  });
}

/* ---------- what Spotify for Artists shows as upcoming (V4, 11 Nov 2026) ----------
   Luke: "it should show any upcoming release in spotify for artists, and flag ones that haven't gone
   through the pipeline and ask me what it is". Atlas (or Nova for him) reports EVERYTHING listed there,
   every day; each report replaces the list. One desk document, sightings.json:
     { at, sp, by, note, list: [ { key, title, date, shownAs, firstSeen } ],
       answers: { <key>: { answer, label, note, by, at, msg } } }
   key = the song's name without accents/case/spaces + "|" + the date. Luke's answers are kept 180 days. */
const SIGHT_KEY = "sightings.json";
export const SIGHT_REPORTERS = ["Atlas", "Nova", "Claude"];
export const SIGHT_ANSWERS = [
  { answer: "self", text: "Mine: a self-release" },
  { answer: "label", text: "Mine: with a label", asks: "The label's name" },
  { answer: "notmine", text: "Not mine, or on the wrong account" },
  { answer: "mistake", text: "A mistake: it should not be there" },
];
export const sightKey = (title, date) => titlePart(title) + "|" + date;
/* Which desk release IS this song in Spotify for Artists? (fixed 11 Nov 2026, review: the title alone
   matched another artist's "Love You" to our Love You, out since March, and a pack dated 11 Dec to a store
   date of 4 Dec.) The same song (sameSong), not cancelled, not a song recorded after it came out, and
   its release day within one day of the date shown there (a draft with no day yet matches on its
   title). Or the release Luke named for it ("It is <song>", answers[key].id). */
const nearDay = (a, b) => isDay(a) && isDay(b) && Math.abs(daysBetween(a, b)) <= 1;
export function sightMatch(item, releases, answers) {
  const live = (releases || []).filter((r) => r && r.status !== "cancelled" && !r.alreadyOut);
  const ans = answers && answers[item.key];
  if (ans && ans.answer === "it" && ans.id) { const named = live.find((r) => r.id === ans.id); if (named) return named; }
  return live.find((r) => sameSong(r.title, item.title) && (r.date ? nearDay(r.date, item.date) : r.status === "draft")) || null;
}
/* The release Luke may mean when a song there has no match (V4 review, 11 Nov 2026): the same song under
   a longer or shorter title ("Me Dá Seu Body (feat. Sample)", "(Extended Mix)"), the same title on another
   day, or failing those the ONE live release out that very day. Offered as a fifth answer, "It is <song>".
   A song already out is never offered (another artist's "Love You" is not our Love You from March). */
export function sightNear(item, releases, today) {
  const live = (releases || []).filter((r) => r && r.status !== "cancelled" && !r.alreadyOut && !(r.status === "scheduled" && isDay(r.date) && r.date < today));
  const k = songKey(item.title);
  const byName = live.find((r) => { const rk = songKey(r.title); return !!k && !!rk && rk.length >= 3 && (k.startsWith(rk) || rk.startsWith(k)); }) ||
    live.find((r) => sameSong(r.title, item.title));
  if (byName) return byName;
  const sameDay = live.filter((r) => r.date === item.date);
  return sameDay.length === 1 ? sameDay[0] : null;
}
/* a claim on the message to Nova ("sending:<when>"), so two quick taps send it once; older than a minute
   = that send failed and may be tried again */
const CLAIM = "sending:";
const claimFresh = (msg, now) => typeof msg === "string" && msg.startsWith(CLAIM) && now - Date.parse(msg.slice(CLAIM.length)) < 60000;
const toldId = (msg) => (typeof msg === "string" && msg && !msg.startsWith(CLAIM) ? msg : null);
/* the note on a spotify step it marked done; the title as shown there when it differs from the pack */
const spotNote = (seen, r) => `Showing in Spotify for Artists${sameSong(seen.title, r.title) ? "" : ` as "${seen.title}"`} since ${dayWords(seen.firstSeen)}`;
export async function getSightings(store) { const { data } = await readDoc(store, SIGHT_KEY, null); return data && Array.isArray(data.list) ? data : null; }

export async function reportSightings(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!SIGHT_REPORTERS.includes(by)) fail("Only Atlas reports what Spotify for Artists shows as upcoming (Nova may report for him). If you saw something there, tell Atlas.", "not_allowed");
  if (!Array.isArray(a.releases)) fail('releases must be the list of everything Spotify for Artists shows under upcoming releases, each { title, date }. If nothing is upcoming there, send an empty list: []. If you could not open Spotify for Artists, do not call this: post an update with status "blocked".');
  if (a.releases.length > 20) fail(`That is ${a.releases.length} songs; the most a report can hold is 20. Nothing was saved. Send only what is listed under upcoming releases.`, "limit");
  const today = spDay(now), at = new Date(now).toISOString();
  const note = clean(a.note, 240);
  const items = [];
  a.releases.forEach((x, i) => {
    const title = clean(x && x.title, 120), date = clean(x && x.date, 10), shownAs = clean(x && (x.shown_as != null ? x.shown_as : x.shownAs), 200);
    if (title.length < 1) fail(`Song ${i + 1} in the list has no title. Write the title exactly as Spotify for Artists shows it. Nothing was saved.`);
    if (!isDay(date)) fail(`"${title}": date must be its release day as Spotify for Artists shows it, written YYYY-MM-DD (for example 2026-12-11). Nothing was saved.`);
    noSecrets(title, shownAs);
    const key = sightKey(title, date);
    const copy = clean(x && (x.copy_uri != null ? x.copy_uri : x.copyUri), 200);
    const copyUri = copy ? httpsLink(copy) : "";
    if (copy && !copyUri) fail(`"${title}": copy_uri must be an https link. Nothing was saved.`);
    if (copyUri) noSecrets(copyUri);
    if (!items.some((y) => y.key === key)) items.push({ key, title, date, shownAs, ...(copyUri ? { copyUri } : {}) });
  });
  noSecrets(note);
  const doc = await mutate(store, SIGHT_KEY, {}, (d) => {
    const prev = Array.isArray(d.list) ? d.list : [];
    /* answers: kept 180 days, the newest 200 at most */
    d.answers = Object.fromEntries(Object.entries(d.answers || {}).filter(([, v]) => v && v.at && now - Date.parse(v.at) < 180 * 86400000).sort((x, y) => (x[1].at < y[1].at ? 1 : -1)).slice(0, 200));
    d.list = items.map((x) => ({ ...x, firstSeen: (prev.find((p) => p.key === x.key) || {}).firstSeen || today })); /* the list is REPLACED */
    Object.assign(d, { at, sp: spStamp(now), by, note });
    return { value: d };
  });
  /* a song in the pipeline that now shows there: its "spotify" step is done, once, by the reporter */
  const completed = [];
  if (doc.list.length) {
    const got = await mutate(store, REL_KEY, [], (list) => {
      const done = [];
      /* each song shown there finds ITS release: the same song within a day of its date, or the one
         Luke named for it (sightMatch); never another song of the same name on another day */
      for (const seen of doc.list) {
        const r = sightMatch(seen, list, doc.answers);
        if (!r || r.status !== "scheduled" || done.some((x) => x.id === r.id)) continue;
        const st = (r.steps || []).find((s) => s.key === "spotify");
        if (!st || finished(st)) continue;
        Object.assign(st, { status: "done", note: spotNote(seen, r), at, by });
        freeWaiting(r, "spotify", today);
        r.updatedAt = at;
        logIt(r, at, by, `${by}: ${st.label} — done (${st.note})`);
        done.push({ id: r.id, title: r.title, label: st.label, note: st.note });
      }
      return done.length ? { value: done } : { skip: true, value: [] };
    });
    completed.push(...got);
  }
  if (!PEOPLE.includes(by)) for (const c of completed) {
    try { await postUpdate(store, now, roster, { bot: by, status: "done", message: `${c.title}: ${c.label} — done: ${c.note}` }, { release: c.id }); } catch {}
  }
  return { doc, completed };
}

/* the report as /hq and the bots read it. releases: the desk's releases (stored or releaseView). */
export function sightingsView(doc, releases, today, now = null) {
  const base = { at: null, sp: null, by: null, note: "", never: true, stale: false, items: [], unknown: 0, retry: 0, waitingOnLuke: 0, choices: SIGHT_ANSWERS };
  if (!doc || !Array.isArray(doc.list)) return base;
  const live = (releases || []).filter((r) => r && r.status !== "cancelled");
  const answers = doc.answers || {};
  const stale = now != null ? now - Date.parse(doc.at) > 48 * 3600000 : daysBetween(String(doc.sp || "").slice(0, 10) || today, today) > 2;
  const clock = now != null ? now : Date.parse(today + "T15:00:00Z");
  const items = doc.list.map((x) => {
    const hit = sightMatch(x, live, answers);
    const ans = answers[x.key] || null;
    /* "Not mine" / "a mistake" whose message to Nova never went (a busy desk, a limit): Luke's answer is
       kept, and the page offers "Send it to Nova again" (state retry) instead of a dead end */
    const tells = !!ans && (ans.answer === "notmine" || ans.answer === "mistake");
    const retry = tells && !toldId(ans.msg) && !claimFresh(ans.msg, clock);
    const state = hit ? "pipeline" : retry ? "retry" : ans ? "answered" : "unknown";
    const choice = ans ? SIGHT_ANSWERS.find((c) => c.answer === ans.answer) : null;
    const near = state === "unknown" ? sightNear(x, live, today) : null;
    return { key: x.key, title: x.title, date: x.date, dateWords: dayWords(x.date), shownAs: x.shownAs || "", firstSeen: x.firstSeen || null,
      match: hit ? hit.id : null, matchStatus: hit ? hit.status : null, state,
      question: state === "unknown" ? `${x.title} is upcoming in Spotify for Artists for ${dayWords(x.date)}, and it has not gone through the pipeline. What is it?` : null,
      ...(near ? { near: { id: near.id, title: near.title, date: near.date || null, dateWords: dayWords(near.date) } } : {}),
      answer: ans ? { answer: ans.answer, text: choice ? choice.text : ans.answer === "it" ? `It is ${hit ? hit.title : "a song in the pipeline"}` : ans.answer, label: ans.label || "", note: ans.note || "", by: ans.by, at: ans.at, day: spDay(Date.parse(ans.at)), told: toldId(ans.msg), ...(ans.id ? { id: ans.id } : {}) } : null };
  });
  const unknown = items.filter((x) => x.state === "unknown").length, retry = items.filter((x) => x.state === "retry").length;
  return { ...base, at: doc.at, sp: doc.sp, by: doc.by, note: doc.note || "", never: false, stale, items, unknown, retry, waitingOnLuke: unknown + retry };
}

/* Luke answers "what is it?" for a song Spotify for Artists shows that the pipeline doesn't have.
   self / label: a DRAFT is started in "In the pipeline" (the song then matches). notmine / mistake: ONE
   message from Luke to Nova, who finds out who delivered it and from which account. */
export async function answerSighting(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (by !== "Luke") fail("Only Luke answers what a song in Spotify for Artists is.", "not_allowed");
  const answer = low(a.answer);
  /* "it" (11 Nov 2026, review): "It is <a song already in the pipeline>", shown under another title */
  if (answer !== "it" && !SIGHT_ANSWERS.some((c) => c.answer === answer)) fail(`answer must be one of: ${SIGHT_ANSWERS.map((c) => c.answer).join(", ")}, or it (with the id of the song in the pipeline).`);
  const label = clean(a.label, 120), note = clean(a.note, 240);
  if (answer === "label" && label.length < 2) fail("Write the label's name.");
  noSecrets(label, note);
  const key = clean(a.key, 200), at = new Date(now).toISOString(), today = spDay(now);
  const doc = await getSightings(store);
  const item = doc && doc.list.find((x) => x.key === key);
  if (!item) fail("That song is not in the latest Spotify for Artists report any more. Refresh the page.", "not_found");
  let release = null;
  if (answer === "it") {
    const id = clean(a.id, 60), r = (await listReleases(store)).find((x) => x.id === id);
    if (!r || r.status === "cancelled" || r.alreadyOut) fail("That song is not in the pipeline any more. Refresh the page.", "not_found");
    /* its Spotify step is done now, in Luke's name, with the title as it shows there; the pitch opens */
    release = await mutate(store, REL_KEY, [], (list) => {
      const x = list.find((y) => y.id === id);
      const st = x && x.status === "scheduled" ? (x.steps || []).find((s) => s.key === "spotify") : null;
      if (!st || finished(st)) return { skip: true, value: x || r };
      Object.assign(st, { status: "done", note: spotNote(item, x), at, by });
      freeWaiting(x, "spotify", today);
      x.updatedAt = at;
      logIt(x, at, by, `${by}: ${st.label} — done (${st.note})`);
      return { value: x };
    });
  }
  if (answer === "self" || answer === "label") {
    release = await saveRelease(store, now, roster, { by, title: item.title, date: item.date, pack: { kind: answer === "label" ? LABEL_KIND : SELF_KIND, ...(answer === "label" ? { label } : {}) }, from: "seen in Spotify for Artists" });
  }
  const tells = answer === "notmine" || answer === "mistake";
  /* the message to Nova is CLAIMED inside the same write that records the answer (fixed 11 Nov 2026,
     review): two quick taps, or a retry from a slow phone, both read the answer before either had sent,
     and Nova got the message twice. Only the call that set the claim sends. */
  const rec = await mutate(store, SIGHT_KEY, {}, (d) => {
    if (!Array.isArray(d.list)) fail("There is no Spotify for Artists report on the desk.", "not_found");
    d.answers = d.answers || {};
    const old = d.answers[key] || null;
    const same = old && old.answer === answer && (old.label || "") === label && (old.id || "") === (release && answer === "it" ? release.id : "");
    let msg = same ? old.msg || null : null, mine = false;
    if (tells && !toldId(msg) && !claimFresh(msg, now)) { msg = CLAIM + at; mine = true; }
    d.answers[key] = { answer, label, ...(answer === "it" ? { id: release.id } : {}), note: note || (same ? old.note || "" : ""), by, at: same ? old.at : at, msg };
    return { value: { mine, msg } };
  });
  let told = toldId(rec.msg);
  if (rec.mine) {
    const says = answer === "notmine" ? "it is not his, or it is on the wrong account" : "it is a mistake and should not be there";
    try {
      told = (await sendMessage(store, now, roster, { from: "Luke", to: "Nova", needs: "action",
        text: `'${item.title}' is upcoming in our Spotify for Artists for ${dayWords(item.date)} (shown as: ${item.shownAs || "not given"}). Luke says: ${says}.` + (note ? ` Luke's note: ${note}.` : "") +
          " Find out who delivered it and from which account, say what has to be done, and report back on the desk." })).message.id;
    } catch { told = null; } /* the answer is kept; the claim is let go below, so "Send it to Nova again" on the page sends it */
    try { await mutate(store, SIGHT_KEY, {}, (d) => { const x = d.answers && d.answers[key]; if (!x || x.msg !== rec.msg) return { skip: true, value: null }; x.msg = told; return { value: null }; }); } catch {}
  }
  const sending = tells && !rec.mine && claimFresh(rec.msg, now); /* another tap is sending it right now */
  const fresh = await getSightings(store);
  return { item, answer, release, told, sending, sightings: sightingsView(fresh, await listReleases(store), spDay(now), now) };
}

/* ---------- the whole desk in one answer (for /hq and for the bots' tools) ---------- */
/* hq: the dashboard model from netlify/lib/hq.mjs (optional): gives each bot its duty and tasks.
   releases: releaseView()s (optional): each bot's open release steps; a late or blocked one makes the
   bot late / blocked, like a duty does (11 Nov 2026). */
const BLOCKER_STALE = 48 * 3600000;
/* a card blocker not said again for 48 hours (18 Nov 2026): still readable, marked old, not a headline */
function blockerOf(card, rosterText, now) {
  const fromCard = !!(card && typeof card.blockers === "string");
  const text = fromCard ? card.blockers : (rosterText || "");
  if (!text) return { blockers: "", blockersStale: false };
  const at = fromCard ? Date.parse(card.blockersAt || card.at || "") : NaN;
  const stale = fromCard && Number.isFinite(at) && now != null && now - at > BLOCKER_STALE;
  return { blockers: text, blockersStale: stale };
}
export function workers(roster, { hq, updates, messages, cards, seen, today, nowHM, now = null, releases = [], deskUpdates = [] }) {
  const duties = (hq && hq.team && hq.team.duties && hq.team.duties.byOwner) || [];
  const tasks = (hq && hq.team && hq.team.tasks) || [];
  return roster.map((b) => {
    const k = low(b.name);
    const mine = duties.find((d) => low(d.owner) === k);
    let items = mine ? mine.items : [];
    /* Spark's daily ideas are a duty even when the sheet has no D- row yet */
    if (b.name === "Spark" && !items.length) {
      /* v18, 21 Nov 2026 (Spark, Webmaster): the shared feed keeps 40 lines, so the desk's own list is read too,
         and a done line today finishes the duty (it read "todo" or "late, No update yet" after Spark posted done) */
      const mineToday = [...updates, ...deskUpdates].filter((u) => u && low(u.bot) === k && String(u.sp || "").slice(0, 10) === today && !u.release);
      const done = mineToday.some((u) => u.status === "done");
      const late = !done && !!(b.time && nowHM && nowHM > b.time && !mineToday.length);
      items = [{ id: "D-spark", task: b.duty || "Content ideas", due: b.time || "10:00", status: done ? "done" : late ? "late" : "todo", late, ...(done ? { via: "connector" } : {}) }];
    }
    /* the shared live log keeps the newest 40 lines only: a bot's own last word is looked up in the desk's
       full list too (16 Nov 2026, Steve and Verse read "none yet" after a busy morning) */
    const last = updates.find((u) => low(u.bot) === k) || deskUpdates.find((u) => low(u.bot) === k) || null;
    const todays = updates.filter((u) => low(u.bot) === k && u.sp.slice(0, 10) === today);
    const open = tasks.filter((t) => low(t.owner) === k);
    const asks = waitingOn(messages, b.name);
    const relSteps = releases.filter(releaseActive).flatMap((r) => r.steps.filter((s) => !finished(s) && low(s.owner) === k)
      .map((s) => ({ id: r.id, title: r.title, key: s.key, label: s.label, due: s.due, dueIn: s.dueIn, status: s.status, late: s.late, note: s.note || "", waiting: !!s.waiting,
        ...(s.waitingFor ? { waitingFor: s.waitingFor, waitingText: s.waitingText } : {}), ...(s.canvasWait ? { canvasWait: true, waitingText: s.waitingText } : {}), ...(s.link ? { link: s.link } : {}), ...(s.key === "live" && r.pack && r.pack.spotifyTrack ? { spotifyTrack: r.pack.spotifyTrack } : {}) })))
      .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    let state = "idle";
    if (b.state === "paused") state = "paused";
    else if (items.some((d) => d.status === "blocked") || relSteps.some((s) => s.status === "blocked" && !blockIsWait(s)) || (last && last.status === "blocked" && last.sp.slice(0, 10) === today)) state = "blocked";
    else if (items.some((d) => d.late) || relSteps.some((s) => s.late)) state = "late";
    else if (items.length && items.every((d) => d.status === "done")) state = "done";
    else if (todays.length && todays[0].status === "working") state = "working"; /* updates are newest first */
    else if (todays.length && todays[0].status === "done" && !items.length) state = "done";
    else if (items.length) state = "todo";
    else if (b.time && nowHM && nowHM > b.time && !todays.length) state = "quiet";
    const s = seen[b.name] || null;
    const blk = blockerOf(cards[k], b.blockers || "", now);
    /* 25 Nov 2026: a seeded card that still talks about money shows without it */
    const schedule = (b.schedule || []).map((x) => (x && x.what ? { ...x, what: dropMoneyText(x.what) } : x)).filter((x) => !x || !("what" in x) || x.what);
    return { name: b.name, role: b.role || "", why: dropMoneyText(b.why || ""), duty: dropMoneyText(b.duty || ""), time: b.time || "", schedule, writes: dropMoneyText(b.writes || ""), access: b.access || "", ...(b.grok ? { grok: b.grok } : {}), ...(isOffHq(b) ? { offHq: true } : {}),
      blockers: blk.blockers, blockersStale: blk.blockersStale, paused: b.state === "paused", state, duties: items, tasks: open.slice(0, 12), lateTasks: open.filter((t) => t.late).length,
      last: last ? { at: last.sp, status: last.status, message: last.message, link: last.link } : null, updatesToday: todays.length,
      card: cardNow(cards[k], today), waiting: asks.map((m) => ({ id: m.id, from: m.from, text: m.text.slice(0, 200), needs: m.needs, at: m.sp })),
      releaseSteps: relSteps, seen: s ? s.at : null, connected: !!s };
  });
}

/* a card's "needs" not said again for 2 days stops being an ask (14 Nov 2026, the bots: "needs Luke"
   text written once never cleared); it is kept as oldNeeds */
function dueInLine(text, today) {
  const iso = String(text || "").match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso && isDay(iso[1])) return iso[1];
  const months = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
  const m = String(text || "").match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i);
  if (!m || !isDay(today)) return "";
  const d = `${today.slice(0, 4)}-${months[m[2].toLowerCase()]}-${String(m[1]).padStart(2, "0")}`;
  return isDay(d) ? d : "";
}
function cardNow(card, today) {
  if (!card) return null;
  const day = card.at ? spDay(Date.parse(card.at)) : null;
  const age = day ? daysBetween(day, today) : 0;
  const out = { ...card };
  /* needs drops after 2 days; a working-on line and a blocker drop after 4 unless refreshed (18 Nov 2026) */
  if (out.needs && age >= 2) { out.oldNeeds = out.needs; out.needs = ""; }
  if (out.workingOn && age >= 4) { out.oldWorkingOn = out.workingOn; out.workingOn = ""; }
  if (out.workingOn) {
    const due = dueInLine(out.workingOn, today);
    if (due && due < today) {
      const lateBy = daysBetween(due, today);
      /* a date in the line is not a late duty. "Late" is only a duty or a step that is actually late.
         v18, 21 Nov 2026 (Steve: "fan signals due 18 Nov" still listed): a line written on or before its own
         date leaves the card once that date has passed and the card was not said again. */
      if (lateBy > 7 || (day && day <= due)) { out.oldWorkingOn = out.workingOn; out.workingOn = ""; }
    }
  }
  const bday = card.blockersAt ? spDay(Date.parse(card.blockersAt)) : day;
  if (out.blockers && bday && daysBetween(bday, today) >= 4) { out.oldBlockers = out.blockers; out.blockers = ""; }
  return out;
}
/* ---------- L5 watchers (18 Nov 2026) ----------
   RouteNote mail and Verse's release-day note. Nothing here sends email, changes an
   ad, or invents a status. The mailbox is not connected: the Google key only reads the sheet. */

const MAIL_PHRASES = [
  ["action required", "rejected"], ["action needed", "rejected"], ["needs action", "rejected"],
  ["has been rejected", "rejected"], ["was rejected", "rejected"], ["release rejected", "rejected"], ["not approved", "rejected"],
  ["pending moderation", "in moderation"], ["under review", "in moderation"], ["pending review", "in moderation"],
  ["in review", "in moderation"], ["in moderation", "in moderation"],
  ["has been approved", "approved"], ["release approved", "approved"],
  ["is now live", "live"], ["now live", "live"], ["is live", "live"],
  ["has been delivered", "delivered"], ["delivered to", "delivered"],
  ["has been uploaded", "uploaded"], ["resubmitted", "resubmitted"],
];

/* RouteNote mail is read from Luke's inbox. Lilian's RouteNote mail is forwarded there (18 Nov 2026 night test).
   A draft to a moderation team is always From luke@badscandal.com, CC admin@badscandal.com. HQ does not send it. */
export const ROUTE_NOTE_INBOX = "luke@badscandal.com";
export const MODERATION_FROM = "luke@badscandal.com";
export const MODERATION_CC = "admin@badscandal.com";
export const MODERATION_TO = "moderation@routenote.com";
export function moderationDraft(body) {
  return `From: ${MODERATION_FROM}\nCC: ${MODERATION_CC}\nTo: ${MODERATION_TO}\n\n${String(body || "").trim()}\n\nHQ does not send this email.`;
}
/* HQ cannot read the inbox until Luke signs luke@badscandal.com in. The answer never copies a secret. */
export function routeNoteMailSource() {
  return {
    connected: false,
    inbox: ROUTE_NOTE_INBOX,
    from: MODERATION_FROM,
    cc: MODERATION_CC,
    line: "not connected",
    messages: [],
    steps: `RouteNote mail is read from ${ROUTE_NOTE_INBOX}. Lilian's RouteNote mail is forwarded there, so that is the inbox. It is not signed in yet. The Google key on Netlify only reads the sheet. Meta, Instagram, Revolut and the desk keys are not a mailbox. Luke has to sign the site into ${ROUTE_NOTE_INBOX}, read-only. Until then the card says RouteNote email: not connected. Drop's own store status still shows. HQ does not invent a moderation result and does not email anyone. Any draft to a moderation team (for example ${MODERATION_TO}) is From ${MODERATION_FROM}, CC ${MODERATION_CC}.`,
  };
}

const mailFold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const mailStatusOf = (text) => {
  const h = mailFold(text);
  const hit = MAIL_PHRASES.map(([p, status]) => [mailFold(p), status]).sort((a, b) => b[0].length - a[0].length).find(([p]) => (" " + h + " ").includes(" " + p + " "));
  return hit ? hit[1] : "";
};
const mailReason = (body, title) => {
  let t = String(body || "");
  const phrases = MAIL_PHRASES.map(([p]) => p).slice().sort((a, b) => b.length - a.length);
  for (const p of phrases) t = t.replace(new RegExp("\\b" + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), " ");
  const name = String(title || "").trim();
  if (name.length >= 3) t = t.replace(new RegExp("\\b" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), " ");
  t = t.replace(/\b(your release|this release|the release|routenote)\b/gi, " ");
  t = t.replace(/[^A-Za-z0-9 .,'-]+/g, " ").replace(/\s+/g, " ").trim().replace(/^[\s.:;-]+/, "").replace(/[\s.:;-]+$/, "").trim();
  return t.length >= 8 ? t.slice(0, 240) : "";
};
const mailSong = (hay, releases) => {
  const h = " " + mailFold(hay) + " ";
  const hits = (releases || []).filter((r) => r && r.status !== "cancelled" && mailFold(r.title).length >= 3 && h.includes(" " + mailFold(r.title) + " "));
  hits.sort((a, b) => mailFold(b.title).length - mailFold(a.title).length);
  return hits[0] || null;
};
const isRouteNoteMail = (m) => /routenote/i.test(`${m && m.from || ""} ${m && m.subject || ""} ${m && m.body || ""}`);

/* One email, read. No song and no status are invented. A body that looks like a password is skipped whole. */
export function parseRouteNoteMail(messages, releases) {
  return (Array.isArray(messages) ? messages : []).map((m) => {
    const id = clean(m && m.id, 80);
    const blob = `${m && m.from || ""}\n${m && m.subject || ""}\n${m && m.body || ""}`;
    if (secretIn(blob)) return { id, skipped: "secret" };
    if (!isRouteNoteMail(m)) return { id, skipped: "not routenote" };
    const hit = mailSong(`${m.subject || ""} ${m.body || ""}`, releases);
    const status = mailStatusOf(`${m.subject || ""} ${m.body || ""}`);
    const on = isDay(String(m.date || "").slice(0, 10)) ? String(m.date).slice(0, 10) : "";
    const reason = mailReason(m.body, hit ? hit.title : "");
    return { id, status, on, reason, song: hit ? hit.id : "", title: hit ? hit.title : "", needsLuke: status === "rejected" };
  });
}

async function mailIds(store, now) {
  return new Set((await listMessages(store, now, 4)).map((m) => m.mailId).filter(Boolean));
}

/* Apply emails the caller already has. Production passes none until a mailbox is signed in.
   A note goes to Drop. Luke is told only when the email is a rejection. The same email is one note. */
export async function applyRouteNoteMail(store, now, roster, messages) {
  const releases = await listReleases(store);
  const parsed = parseRouteNoteMail(messages, releases);
  const seen = await mailIds(store, now);
  const out = [];
  for (const p of parsed) {
    if (p.skipped) { out.push({ id: p.id, skipped: p.skipped }); continue; }
    const dropId = p.id, lukeId = p.id + "#luke";
    const dropExists = seen.has(dropId), lukeExists = seen.has(lukeId);
    let wrote = false;
    if (p.song && p.status) {
      wrote = await mutate(store, REL_KEY, [], (list) => {
        const r = list.find((x) => x.id === p.song);
        if (!r) return { skip: true, value: false };
        const log = Array.isArray(r.mailLog) ? r.mailLog : [];
        if (log.includes(p.id)) return { skip: true, value: false };
        storeEntry(r, { status: p.status, on: p.on || spDay(now), reason: p.reason, by: "HQ", at: new Date(now).toISOString() });
        r.mail = { status: p.status, on: p.on || spDay(now), reason: p.reason, id: p.id, needsLuke: p.needsLuke, from: MODERATION_FROM, cc: MODERATION_CC, to: MODERATION_TO };
        r.mailLog = log.concat(p.id).slice(-40);
        logIt(r, new Date(now).toISOString(), "HQ", `RouteNote email: ${p.status}`);
        return { value: true };
      });
    }
    const title = p.title || "a release";
    const said = p.reason ? `RouteNote said: "${p.reason}".` : "RouteNote did not give a reason (not reported).";
    let text;
    const draftNote = `From: ${MODERATION_FROM}. CC: ${MODERATION_CC}. To: ${MODERATION_TO}.`;
    if (p.song && p.status === "rejected") text = `RouteNote email: ${title} is rejected. ${said} Drafted fix: change what RouteNote named, then ask Luke with store_status ready_to_resubmit. ${moderationDraft("Change what RouteNote named, then we resubmit.")} HQ did not email anyone.`;
    else if (p.song && p.status) text = `RouteNote email: ${title} is ${p.status}. The release card shows it. ${draftNote} HQ did not email anyone.`;
    else if (p.song) text = `RouteNote email: ${title} has no status HQ recognises (not reported). The release card was not changed. ${draftNote} HQ did not email anyone.`;
    else text = `RouteNote email could not match a release.` + (p.status ? ` It says ${p.status}. ${said}` : " The status is not reported.") + ` ${draftNote} HQ did not email anyone.`;
    if (!dropExists) {
      await sendMessage(store, now, roster, { from: "HQ", to: "Drop", text, needs: "action", mailId: dropId, ...(p.song ? { release: p.song } : {}) });
      seen.add(dropId);
    }
    if (p.needsLuke && !lukeExists) {
      const luke = p.song
        ? `RouteNote email: ${title} is rejected. ${said} Drop has the drafted fix. ${moderationDraft("Change what RouteNote named.")} HQ did not email anyone.`
        : `RouteNote email could not match a release, and it looks rejected. ${said} HQ did not change a card and did not email anyone. ${moderationDraft("")}`;
      await sendMessage(store, now, roster, { from: "HQ", to: "Luke", text: luke, needs: "action", ask: "routenote", about: "Drop", mailId: lukeId, ...(p.song ? { release: p.song } : {}) });
      seen.add(lukeId);
    }
    out.push({ id: p.id, applied: !!(p.song && p.status && !dropExists), already: dropExists, status: p.status || "", song: p.title || "", wrote: !!wrote });
  }
  return out;
}

/* On the release day in São Paulo, one desk note to Verse. The day before and the day after do nothing.
   The pack's lyrics are not copied into the note. A second run the same day does nothing. */
export async function verseReleaseDay(store, now, roster) {
  const today = spDay(now);
  const seen = await mailIds(store, now);
  const out = [];
  for (const r of await listReleases(store)) {
    if (!r || r.status !== "scheduled" || r.date !== today || r.alreadyOut) continue;
    const step = (r.steps || []).find((s) => s.key === "lyrics");
    if (!step || step.status === "skipped" || step.status === "done") continue;
    const mailId = `verse:${r.id}:${today}`;
    if (r.verseDay === today || seen.has(mailId)) {
      if (r.verseDay !== today) await mutate(store, REL_KEY, [], (list) => { const x = list.find((y) => y.id === r.id); if (!x) return { skip: true, value: false }; x.verseDay = today; return { value: true }; });
      out.push({ id: r.id, already: true });
      continue;
    }
    await sendMessage(store, now, roster, { from: "HQ", to: "Verse", needs: "action", mailId, release: r.id,
      text: `Today's duty: ${r.title} comes out today (${dayWords(r.date)}). Submit the approved lyrics on Musixmatch when the song shows there. A song not on Musixmatch yet is not a block. Only Luke's approved text goes up.` });
    await mutate(store, REL_KEY, [], (list) => { const x = list.find((y) => y.id === r.id); if (!x) return { skip: true, value: false }; x.verseDay = today; return { value: true }; });
    seen.add(mailId);
    out.push({ id: r.id, sent: true });
  }
  return out;
}

/* Content ID claims and the Rights page were removed on 24 Nov 2026 (Luke: "fully remove the rights section
   totally unnecessary"). claims.json is left as it was; nothing reads it now. */

/* ---------- Disputes (19 Nov 2026) ----------
   Bots run the case (RouteNote moderation, Content ID, a takedown, a distributor, a copyright dispute).
   Luke is the only one who decides. A bot cannot write his decision. */
const CASES_KEY = "disputes.json";
export const CASE_STATUS = ["open", "waiting on them", "waiting on Luke", "waiting on bot", "solved - confirm", "resolved", "ignored"];
const CASE_TYPES = {
  moderation: "moderation",
  "content id": "Content ID claim",
  "content id claim": "Content ID claim",
  dispute: "dispute",
  takedown: "takedown",
  "take down": "takedown",
  other: "other",
};
const CASE_DECIDERS = ["Luke"];
const caseDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && !Number.isNaN(Date.parse(d + "T12:00:00Z")) && new Date(Date.parse(d + "T12:00:00Z")).toISOString().slice(0, 10) === d;
const caseTypeOf = (v) => {
  const k = low(v).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  const hit = CASE_TYPES[k];
  if (!hit) fail("type must be moderation, Content ID claim, dispute, takedown or other. Nothing was saved.");
  return hit;
};
const caseStatusOf = (v) => {
  const hit = CASE_STATUS.find((s) => low(s) === low(clean(v, 40)));
  if (!hit) fail(`status must be one of: ${CASE_STATUS.join(", ")}. Nothing was saved.`);
  return hit;
};
const caseManagers = (by) => by === "Nova" || by === "Claude" || by === "Luke";
/* a redaction the bots paste in. It is never shown. */
function stripSecure(v) {
  return String(v == null ? "" : v).replace(/\[\s*secure value:[^\]]*\]/gi, " ").replace(/[^\S\n]+/g, " ").replace(/[ \t]*\n[ \t]*/g, "\n").trim();
}
function waitingName(v) {
  const t = stripSecure(v).replace(/\s+since\b.*$/i, "").trim();
  if (/^(a human|human)$/i.test(t)) return "Luke";
  return t;
}
function caseDateOf(date, where) {
  const d = clean(date, 10);
  if (!d) return "";
  if (!caseDay(d)) fail(`${where} must be YYYY-MM-DD. Nothing was saved.`);
  return d;
}
function caseLine(now, by, text, date, where) {
  const line = clean(text, 300);
  if (!line) return null;
  noSecrets(line, by);
  const row = { at: new Date(now).toISOString(), by, text: line };
  const d = date ? caseDateOf(date, where || "date") : "";
  if (d) {
    if (d > spDay(now)) fail("That day is still in the future. Nothing was saved.");
    row.date = d;
  }
  return row;
}
function caseTimeline(c, now, by, text, date) {
  const row = caseLine(now, by, text, date, "entry_date");
  if (!row) return;
  c.timeline = [row, ...(Array.isArray(c.timeline) ? c.timeline : [])].slice(0, 40);
}
function replaceTimeline(list, now, by) {
  if (!Array.isArray(list)) fail("timeline must be a list of entries. Nothing was saved.");
  if (!list.length) fail("timeline needs at least one line. Nothing was saved.");
  if (list.length > 40) fail("timeline is 40 lines at most. Nothing was saved.");
  return list.map((e, i) => {
    const where = `timeline ${i + 1}`;
    if (!e || typeof e !== "object") fail(`${where} must be an object. Nothing was saved.`);
    const who = e.by != null && String(e.by).trim() ? clean(e.by, 40) : by;
    const row = caseLine(now, who, e.text || e.entry, e.date, `${where} date`);
    if (!row) fail(`${where} needs text. Nothing was saved.`);
    return row;
  });
}
export function caseOut(c) {
  if (!c) return null;
  const closed = c.status === "resolved" || c.status === "ignored";
  const decision = c.decision && c.decision.at ? { choice: stripSecure(c.decision.choice), text: stripSecure(c.decision.text || ""), at: c.decision.at, by: "Luke" } : null;
  return {
    id: c.id, song: stripSecure(c.song || ""), songKey: c.songKey || songKey(c.song), platform: stripSecure(c.platform || ""), type: stripSecure(c.type || ""),
    opened: c.opened || "", owner: stripSecure(c.owner || ""), status: c.status || "open",
    waitingOn: closed ? "" : waitingName(c.waitingOn || ""), waitingSince: closed ? "" : (c.waitingSince || ""), nextCheck: closed ? "" : (c.nextCheck || ""),
    recommendation: stripSecure(c.recommendation || ""), proposal: stripSecure(c.proposal || ""),
    /* 23 Nov 2026 (Luke: "kind of unclear what the issue is"; "say what exactly was resolved"): the issue in one
       sentence, and how it ended once it is closed */
    issue: stripSecure(c.issue || ""), outcome: stripSecure(c.outcome || ""), closedAt: closed ? (c.closedAt || c.updatedAt || "") : "",
    decision, needsLuke: c.status === "waiting on Luke" || c.status === "solved - confirm",
    timeline: (Array.isArray(c.timeline) ? c.timeline : []).map((e) => ({
      at: e.at || "",
      ...(e.date ? { date: e.date } : {}),
      when: e.date || "",
      by: stripSecure(e.by || ""),
      text: stripSecure(e.text || ""),
    })),
  };
}
async function casesDoc(store) {
  const { data } = await readDoc(store, CASES_KEY, { items: [] });
  const items = data && Array.isArray(data.items) ? data.items : [];
  return items;
}
export async function openCase(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  for (const k of ["decision", "choice", "luke_decision"]) {
    if (a[k] != null && String(a[k]).trim() !== "") fail("Luke's decision is Luke's. He decides on the dashboard. Nothing was saved.", "not_allowed");
  }
  let owner = a.owner != null && String(a.owner).trim() ? whoIs(a.owner, roster) : (PEOPLE.includes(by) ? "" : by);
  if (!owner) fail("owner is the bot who carries this case. Nothing was saved.");
  if (owner !== by && !caseManagers(by)) fail(`That case would be ${owner}'s. Only ${owner} (or Nova) opens it. Nothing was saved.`, "not_allowed");
  const song = clean(a.song, 120);
  if (song.length < 2) fail("song is the song's title. Nothing was saved.");
  const platform = clean(a.platform, 60);
  if (platform.length < 2) fail("platform is who the case is with, for example RouteNote, YouTube or Spotify. Nothing was saved.");
  const type = a.type != null && String(a.type).trim() ? caseTypeOf(a.type) : "";
  if (!type) fail("type must be moderation, Content ID claim, dispute, takedown or other. Nothing was saved.");
  const opened = a.opened != null && String(a.opened).trim() ? clean(a.opened, 10) : spDay(now);
  if (!caseDay(opened)) fail("opened is the day the case started, YYYY-MM-DD. Nothing was saved.");
  if (opened > spDay(now)) fail("That day is still in the future. Nothing was saved.");
  const status = a.status != null && String(a.status).trim() ? caseStatusOf(a.status) : "open";
  if (status === "ignored") fail("Ignored is Luke's decision. He closes it on the dashboard. Nothing was saved.", "not_allowed");
  const waitingOn = a.waiting_on != null && String(a.waiting_on).trim() ? clean(a.waiting_on, 120) : "";
  const nextCheck = a.next_check != null && String(a.next_check).trim() ? clean(a.next_check, 10) : "";
  if (nextCheck && !caseDay(nextCheck)) fail("next_check is a day, YYYY-MM-DD. Nothing was saved.");
  const recommendation = a.recommendation != null && String(a.recommendation).trim() ? cleanText(a.recommendation, 800) : "";
  const proposal = a.proposal != null && String(a.proposal).trim() ? cleanText(a.proposal, 2000) : "";
  const entry = a.entry != null && String(a.entry).trim() ? clean(a.entry, 300) : "";
  const issue = a.issue != null && String(a.issue).trim() ? clean(a.issue, 240) : "";
  noSecrets(song, platform, waitingOn, recommendation, proposal, entry, issue);
  const at = new Date(now).toISOString();
  return mutate(store, CASES_KEY, { items: [] }, (doc) => {
    const items = doc && Array.isArray(doc.items) ? doc.items : [];
    const item = {
      id: newId("d", now), song, songKey: songKey(song), platform, type, opened, owner, status,
      waitingOn, waitingSince: waitingOn || status.startsWith("waiting") ? at : "", nextCheck,
      recommendation, proposal, issue, outcome: "", decision: null, timeline: [],
      createdAt: at, createdBy: by, updatedAt: at,
    };
    caseTimeline(item, now, by, entry || `Opened. ${type} with ${platform}.`);
    if (items.length >= 80) {
      const drop = items.findIndex((x) => x && (x.status === "resolved" || x.status === "ignored"));
      if (drop >= 0) items.splice(drop, 1);
      else fail("The case list is full. Tell Claude.", "limit");
    }
    doc.items = [item, ...items];
    return { value: { saved: true, duplicate: false, item } };
  });
}
export async function updateCase(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  for (const k of ["decision", "choice", "luke_decision"]) {
    if (a[k] != null && String(a[k]).trim() !== "") fail("Luke's decision is Luke's. He decides on the dashboard. You cannot set it. Nothing was saved.", "not_allowed");
  }
  const id = clean(a.id, 40);
  if (!id) fail("id is the case id from read_cases. Nothing was saved.");
  const status = a.status != null && String(a.status).trim() ? caseStatusOf(a.status) : "";
  if (status === "ignored") fail("Ignored is Luke's decision. He closes it on the dashboard. Nothing was saved.", "not_allowed");
  const waitingOn = a.waiting_on != null ? clean(a.waiting_on, 120) : null;
  const waitingSinceAsked = a.waiting_since != null && String(a.waiting_since).trim() ? clean(a.waiting_since, 40) : (a.waiting_since != null ? "" : null);
  const nextCheck = a.next_check != null && String(a.next_check).trim() ? clean(a.next_check, 10) : (a.next_check != null ? "" : null);
  if (nextCheck) {
    if (!caseDay(nextCheck)) fail("next_check is a day, YYYY-MM-DD. Nothing was saved.");
  }
  const recommendation = a.recommendation != null ? cleanText(a.recommendation, 800) : null;
  const proposal = a.proposal != null ? cleanText(a.proposal, 2000) : null;
  const song = a.song != null && String(a.song).trim() ? clean(a.song, 120) : null;
  if (a.song != null && String(a.song).trim() && (!song || song.length < 2)) fail("song is the song's title. Nothing was saved.");
  const entry = a.entry != null && String(a.entry).trim() ? clean(a.entry, 300) : "";
  const entryDate = a.entry_date != null && String(a.entry_date).trim() ? clean(a.entry_date, 10) : "";
  if (entryDate && !entry) fail("entry_date needs the timeline line in entry. Nothing was saved.");
  const hasTimeline = a.timeline != null;
  const issue = a.issue != null ? clean(a.issue, 240) : null;
  const outcome = a.outcome != null ? clean(a.outcome, 240) : null;
  if (!status && waitingOn == null && waitingSinceAsked == null && nextCheck == null && recommendation == null && proposal == null && !entry && song == null && !hasTimeline && issue == null && outcome == null) fail("Say what changed: song, status, issue, outcome, waiting_on, waiting_since, next_check, recommendation, proposal, a timeline entry, or timeline. Nothing was saved.");
  noSecrets(song || "", waitingOn || "", recommendation || "", proposal || "", entry, issue || "", outcome || "");
  const at = new Date(now).toISOString();
  return mutate(store, CASES_KEY, { items: [] }, (doc) => {
    const items = doc && Array.isArray(doc.items) ? doc.items : [];
    const item = items.find((x) => x && x.id === id);
    if (!item) fail("There is no case with that id. Read them with read_cases. Nothing was saved.", "not_found");
    if (item.owner !== by && !caseManagers(by)) fail(`This case is ${item.owner}'s. Nothing was saved.`, "not_allowed");
    if (hasTimeline && item.createdBy !== by) fail(`Only ${item.createdBy || "the bot who opened this case"} can replace the timeline. Nothing was saved.`, "not_allowed");
    const bits = [];
    if (song && song !== item.song) { item.song = song; item.songKey = songKey(song); bits.push("Song: " + song); }
    if (status && status !== item.status) { item.status = status; bits.push("Status: " + status); }
    if (waitingOn != null && low(waitingOn) !== low(item.waitingOn)) {
      item.waitingOn = waitingOn;
      item.waitingSince = waitingSinceAsked != null ? waitingSinceAsked : (waitingOn ? at : "");
      bits.push(waitingOn ? "Waiting on " + waitingOn : "Not waiting");
    } else if (waitingSinceAsked != null) {
      /* the date is stored. It is not a timeline line: only a real change is. */
      item.waitingSince = waitingSinceAsked;
    } else if (status && status.startsWith("waiting") && !item.waitingSince) item.waitingSince = at;
    if (nextCheck != null && nextCheck !== (item.nextCheck || "")) { item.nextCheck = nextCheck; bits.push(nextCheck ? "Next check " + nextCheck : "Next check cleared"); }
    if (recommendation != null && recommendation !== (item.recommendation || "")) { item.recommendation = recommendation; bits.push("Recommendation updated"); }
    if (proposal != null && proposal !== (item.proposal || "")) { item.proposal = proposal; bits.push("Proposal updated"); }
    if (issue != null && issue !== (item.issue || "")) { item.issue = issue; bits.push("Issue: " + issue); }
    if (outcome != null && outcome !== (item.outcome || "")) { item.outcome = outcome; bits.push("Outcome: " + outcome); }
    if (item.status === "resolved" || item.status === "ignored") {
      item.waitingOn = "";
      item.waitingSince = "";
      item.nextCheck = "";
      if (!item.closedAt) item.closedAt = at;
    } else item.closedAt = "";
    item.updatedAt = at;
    if (hasTimeline) item.timeline = replaceTimeline(a.timeline, now, by);
    if (entry) caseTimeline(item, now, by, entry, entryDate);
    else if (!hasTimeline) caseTimeline(item, now, by, bits.join(". "));
    return { value: { saved: true, item } };
  });
}
/* Luke only. Confirm and Respond move the case to "waiting on bot". Ignore closes it. */
export async function decideCase(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (!CASE_DECIDERS.includes(by)) fail("Only Luke decides a case. Nothing was saved.", "not_allowed");
  const id = clean(a.id, 40);
  if (!id) fail("id is the case. Nothing was saved.");
  const choice = low(a.choice);
  if (!["confirm", "ignore", "respond"].includes(choice)) fail("choice must be confirm, ignore or respond. Nothing was saved.");
  const text = a.text != null && String(a.text).trim() ? cleanText(a.text, 2000) : "";
  if (choice === "respond" && text.length < 2) fail("Write the response. Nothing was saved.");
  noSecrets(text);
  const at = new Date(now).toISOString();
  return mutate(store, CASES_KEY, { items: [] }, (doc) => {
    const items = doc && Array.isArray(doc.items) ? doc.items : [];
    const item = items.find((x) => x && x.id === id);
    if (!item) fail("There is no case with that id. Nothing was saved.", "not_found");
    const recorded = choice === "confirm" ? (item.proposal || "Confirmed.") : choice === "ignore" ? text : text;
    const closing = choice === "confirm" && item.status === "solved - confirm";
    item.decision = { choice, text: recorded, at, by: "Luke" };
    item.status = choice === "ignore" ? "ignored" : closing ? "resolved" : "waiting on bot";
    if (choice === "ignore" || closing) {
      item.waitingOn = "";
      item.waitingSince = "";
      item.nextCheck = "";
      item.closedAt = at;
    } else {
      item.waitingOn = item.owner;
      item.waitingSince = at;
    }
    item.updatedAt = at;
    const line = closing ? "Luke confirmed it is solved." : choice === "confirm" ? "Luke confirmed the proposal." : choice === "ignore" ? "Luke ignored this case." : "Luke wrote a response.";
    caseTimeline(item, now, "Luke", line);
    return { value: item };
  });
}
export async function readCases(store, now, a = {}) {
  const items = await casesDoc(store);
  const status = a.status != null && String(a.status).trim() ? caseStatusOf(a.status) : "";
  const song = a.song != null && String(a.song).trim() ? songKey(a.song) : "";
  const owner = a.owner != null && String(a.owner).trim() ? clean(a.owner, 40) : "";
  const needsLuke = a.needs_luke === true || a.needs_luke === "true" || a.needs_luke === "yes";
  const list = items.filter((c) => {
    if (!c) return false;
    if (status && c.status !== status) return false;
    if (song && songKey(c.song) !== song) return false;
    if (owner && low(c.owner) !== low(owner)) return false;
    if (needsLuke && c.status !== "waiting on Luke" && c.status !== "solved - confirm") return false;
    return true;
  }).slice(0, 60).map(caseOut);
  return {
    read_only: true, wrote: false, cases: list,
    note: "Luke's decision is on each case when he has made one (decision.choice, decision.text, decision.at). You cannot set it. When status is waiting on bot, do what he confirmed or wrote, then update_case. needs_luke lists only cases waiting on Luke.",
  };
}
export function growthPlatformId(name) {
  const k = String(name || "").toLowerCase().replace(/[^a-z]/g, "");
  if (k === "ig" || k.includes("instagram")) return "instagram";
  if (k === "tt" || k.includes("tiktok")) return "tiktok";
  if (k === "yt" || k.includes("youtube")) return "youtube";
  if (k.includes("spotify")) return "spotify";
  return k;
}
/* one plain sentence per bot, for Luke's screens. Tool names, reconnect lines and ISO stamps stay off it. */
export function lukeLine(text) {
  let t = String(text || "");
  if (/site analytics/i.test(t) && /netlify|viewer|webmaster|needs access/i.test(t)) return "Webmaster needs Netlify Viewer access (site analytics)";
  t = t.replace(/\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?\b/g, " ");
  t = t.replace(/\b(20\d{2}-\d{2}-\d{2})\b/g, (d) => dayWords(d) || d);
  t = dropAccountId(t);
  t = plainWords(t);
  t = t.replace(/\b([01]?\d|2[0-3]):[0-5]\d\b(?!\s*(?:SP|Paris|Dublin|London|Lisbon|UTC|GMT|CET|CEST|BST|BRT|Europe\/|America\/)\b)/g, "$& SP"); /* v18: a named zone is not São Paulo */
  t = t.replace(/\bT-\d+(?:\s*(?:,|and|&)\s*T-\d+)*\b/g, (m) => { const n = (m.match(/T-\d+/g) || []).length; return n === 1 ? "a task" : `${n} tasks`; }); /* v18: "T-31 and T-32 stay" no longer becomes " and  stay" */
  t = t.replace(/\bso I can do\s+(?=\()/gi, "");
  t = t.replace(/\b(my_day|post_update|send_message|read_messages|release_step|release_pack|release_fill|log_growth|read_growth|record_spend|licence_queue|content_ideas|spotify_upcoming|team_board|luke_short_briefing|luke_briefing|needs_you|song_pl|task_update|tools_seen|list_version|tools_version|reconnect needed)\b/gi, " ");
  const seen = new Set();
  const lines = [];
  for (const line of t.split(/\n+/)) {
    const s = line.replace(/\s+/g, " ").trim();
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    lines.push(s);
  }
  let out = lines.join(" ");
  if (/revolut|paypal|wise|payment/i.test(out) && out.length > 180) out = out.slice(0, 179).replace(/\s+\S*$/, "") + "…";
  return out;
}
export function lukeUpdates(updates) {
  const seen = new Set(), out = [];
  for (const u of updates || []) {
    if (!u || !u.bot || seen.has(low(u.bot))) continue;
    seen.add(low(u.bot));
    const msg = lukeLine(u.message) || "Update posted.";
    out.push(`${u.bot}: ${msg}`);
  }
  return out;
}
/* v18, 21 Nov 2026 (Atlas: "17 Nov not yet in SfA" stayed on the 16 Nov row): a gap is not shown once its
   number is on the row, or once the day it names has its own row of the same platform with numbers. */
const GAP_NUMS = ["followers", "subscribers", "views", "monthly_listeners", "brazil_listeners", "streams", "listeners"];
export function answeredGaps(row, rows) {
  const gaps = row && row.gaps && typeof row.gaps === "object" && !Array.isArray(row.gaps) ? { ...row.gaps } : {};
  const pid = row && (row.kind === "song" ? "s:" + songKey(row.song) : "g:" + growthPlatformId(row.platform));
  for (const [k, w] of Object.entries(gaps)) {
    if (row[k] != null && row[k] !== "") { delete gaps[k]; continue; }
    const day = dateMentioned(w, row.date || "");
    if (!day || day <= (row.date || "")) continue;
    const later = (rows || []).some((x) => x && x !== row && x.date === day && (x.kind === "song" ? "s:" + songKey(x.song) : "g:" + growthPlatformId(x.platform)) === pid && GAP_NUMS.some((n) => x[n] != null && x[n] !== ""));
    if (later) delete gaps[k];
  }
  return gaps;
}
const GROWTH_LABEL = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify" };
/* one growth row per platform per day. Two logs of YouTube on the same day are one line. */
export function growthOnce(rows) {
  const seen = new Map();
  for (const r of rows || []) {
    if (!r || r.kind === "song" || !r.platform || !r.date) continue;
    const id = growthPlatformId(r.platform);
    const k = id + "|" + r.date;
    const gaps = answeredGaps(r, rows);
    for (const key of Object.keys(gaps)) if (r[key] != null && r[key] !== "") delete gaps[key];
    if (seen.has(k)) {
      const prev = seen.get(k);
      for (const key of Object.keys(prev.gaps || {})) if (r[key] != null && r[key] !== "") delete prev.gaps[key];
      continue;
    }
    seen.set(k, {
      platform: GROWTH_LABEL[id] || r.platform, date: r.date,
      unit: id === "youtube" ? "subscribers" : "followers",
      followers: r.followers ?? null, views: r.views ?? null, views_date: r.views_date || "",
      gaps,
      channel_views: r.channel_views ?? null, channel_views_is: r.channel_views != null ? "lifetime total, not the day's views" : "",
    });
  }
  return [...seen.values()];
}
export async function readGrowth(store, now, a = {}) {
  const rows = await listGrowth(store, now, 3);
  const platform = a.platform ? growthPlatformId(a.platform) : "";
  const date = a.date ? clean(a.date, 10) : "";
  const song = a.song ? songKey(a.song) : "";
  const list = rows.filter((r) => {
    if (!r) return false;
    if (song) return r.kind === "song" && songKey(r.song) === song && (!date || r.date === date);
    if (r.kind === "song") return false;
    if (platform && growthPlatformId(r.platform) !== platform) return false;
    if (date && r.date !== date) return false;
    return true;
  }).slice(0, 60).map((r) => (r.gaps && Object.keys(r.gaps).length ? { ...r, gaps: answeredGaps(r, rows) } : r));
  const spend = await listSpend(store, now).catch(() => []);
  const boosts = boostReport(list, spend, { ranking: a.ranking, ads: a.ads });
  return { read_only: true, wrote: false, rows: list, boosts, how_to_log_a_boost: "Steve logs a boost with log_growth. boosts is a list. Each one needs link (the post's https link), ad (that ad's id, or blank or not shown when Instagram shows no ad id; never the ad account), spend (the amount that ad has spent, not the daily budget and not the account's day total), currency (USD) and status (active or paused). A boost with no ad id is keyed on the post link. Forge does not put this on record_spend.", note: "Read only. A number that is missing was not logged. It is not zero. channel_views is the lifetime total. views is the day's views. YouTube's count is subscribers. A boost's spend is in boosts: a spend row that names that post or ad, or a boost Steve logged. ad_spend on a row is the platform figure that was logged. It is not a boost's spend." };
}

/* Spark's daily content ideas. One document. HQ stores them. Nothing here posts, comments, or changes an ad. */
const IDEAS_KEY = "content-ideas.json";
const IDEA_PLATFORMS = ["Instagram", "TikTok", "YouTube"];
const ideaPlatform = (v) => {
  const hit = IDEA_PLATFORMS.find((p) => low(p) === low(v));
  if (!hit) fail("Platform must be Instagram, TikTok or YouTube. Nothing was saved.");
  return hit;
};
const ideaNum = (v, label) => {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n < 0) fail(`${label} has to be a number, 0 or more. Nothing was saved.`);
  return n;
};
/* v18, 21 Nov 2026 (Spark): an older stored set is shown by today's rule too: one hook each, a song on every idea, no auto card */
function ideasShown(list) {
  const seen = new Set(), out = [];
  for (const i of list || []) {
    if (!i || i.auto || !String(i.song || "").trim()) continue;
    const k = low(i.hook);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(i);
  }
  return out;
}
export function contentIdeasView(doc) {
  const d = doc && doc.latest ? doc.latest : doc;
  const ideas = d && Array.isArray(d.ideas) ? ideasShown(d.ideas) : [];
  if (!d || !d.at || !ideas.length) return { reported: false, ideas: [], best: null, empty: "No content ideas yet. Spark sends them once a day. Nothing is posted." };
  return { reported: true, at: d.at, day: d.day || "", by: d.by || "Spark", best: d.best || null, ideas, posts: Array.isArray(d.posts) ? d.posts : [], compared: d.compared || "", empty: "", note: "Ideas for Nova. HQ does not post, comment, send a DM, or change an ad." };
}
export async function readContentIdeas(store) {
  const { data } = await readDoc(store, IDEAS_KEY, {});
  return contentIdeasView(data);
}
export async function saveContentIdeas(store, now, a) {
  if (a.by !== "Spark" && a.by !== "Nova") fail("Only Spark sends content ideas. Nova can record them. Nothing was saved.", "not_allowed");
  for (const k of ["comment", "dm", "reply", "ad", "boost", "publish"]) if (a[k] != null && String(a[k]).trim() !== "") fail("Spark never posts, comments, sends a DM, or touches an ad. Nothing was saved.", "not_allowed");
  const rawIdeas = Array.isArray(a.ideas) ? a.ideas : [];
  if (rawIdeas.length < 3 || rawIdeas.length > 5) fail("Send 3 to 5 ideas. Nothing was saved.");
  const ideas = rawIdeas.map((idea, i) => {
    const hook = clean(idea && idea.hook, 160);
    const text = clean(idea && (idea.text || idea.on_screen), 160);
    const format = clean(idea && idea.format, 80);
    const why = clean(idea && idea.why, 240);
    if ([hook, text, format, why].some((s) => s.length < 2)) fail(`Idea ${i + 1} needs a hook, the on-screen text, a format and why. Nothing was saved.`);
    const status = ["idea", "shot", "posted"].includes(low(idea && idea.status)) ? low(idea.status) : "idea";
    const song = clean(idea && idea.song, 120), market = clean(idea && idea.market, 80);
    const source = idea && idea.source ? httpsLink(idea.source) : "";
    if (idea && idea.source && !source) fail(`Idea ${i + 1}: source must start with https://. Nothing was saved.`);
    const score = idea && idea.score != null && String(idea.score).trim() !== "" ? ideaNum(idea.score, "score") : null;
    const views = idea && idea.views != null && String(idea.views).trim() !== "" ? ideaNum(idea.views, "views") : null;
    const epv = idea && idea.epv != null && String(idea.epv).trim() !== "" ? ideaNum(idea.epv, "epv") : null;
    const verdict = ["won", "flat", "lost"].includes(low(idea && idea.verdict)) ? low(idea.verdict) : "";
    const whyWon = clean(idea && (idea.why_won || idea.whyWon), 240);
    const bad = secretIn([hook, text, why, song, market, whyWon].join(" "));
    if (bad) fail(`Idea ${i + 1} looks like ${bad}. Nothing was saved.`);
    return { hook, text, format, platform: ideaPlatform(idea && idea.platform), why, status, ...(song ? { song } : {}), ...(market ? { market } : {}), ...(source ? { source } : {}), ...(score != null ? { score } : {}), ...(views != null ? { views } : {}), ...(epv != null ? { epv } : {}), ...(verdict ? { verdict } : {}), ...(whyWon ? { why_won: whyWon } : {}) };
  });
  const posts = Array.isArray(a.posts) ? a.posts : [];
  const ranked = [];
  for (const p of posts) {
    const views = ideaNum(p && p.views, "Views");
    const likes = ideaNum(p && p.likes, "Likes");
    const comments = ideaNum(p && p.comments, "Comments");
    const saves = ideaNum(p && p.saves, "Saves");
    const shares = ideaNum(p && p.shares, "Shares");
    if (views == null || views <= 0 || [likes, comments, saves, shares].every((n) => n == null)) continue;
    const whose = low(p.whose || p.kind || "ours");
    if (whose !== "ours" && whose !== "similar") fail('Each post is whose "ours" or "similar". Nothing was saved.');
    const link = p.link ? httpsLink(p.link) : "";
    if (p.link && !link) fail("A post link must start with https://. Nothing was saved.");
    const eng = (likes || 0) + (comments || 0) + (saves || 0) + (shares || 0);
    const at = p.at || p.date;
    /* v18, 21 Nov 2026 (Spark): a count the platform did not show is not reported, never stored as 0 */
    const counts = { likes, comments, saves, shares };
    const notReported = Object.keys(counts).filter((k) => counts[k] == null);
    ranked.push({ whose, platform: ideaPlatform(p.platform), title: clean(p.title, 120) || "Untitled", link, views, ...counts, perView: Math.round((eng / views) * 10000) / 10000, ...(notReported.length ? { not_reported: notReported } : {}), ...(isDay(String(at || "").slice(0, 10)) ? { at: String(at).slice(0, 10) } : {}) });
  }
  /* a post with every count shown ranks before one whose engagement per view leaves counts out */
  const ours = ranked.filter((p) => p.whose === "ours").sort((x, y) => (!!x.not_reported - !!y.not_reported) || y.perView - x.perView);
  if (!ours.length) fail("Name the official posts you ranked, with views and likes, comments, saves and shares. Nothing was saved.");
  const seenHooks = new Set();
  const unique = [];
  for (const idea of ideas) {
    const k = idea.hook.toLowerCase();
    if (seenHooks.has(k) || !idea.song) continue;
    seenHooks.add(k);
    unique.push(idea);
  }
  if (unique.length < 3) fail("Each idea needs its own hook and a song. Nothing was saved.");
  ideas.length = 0;
  ideas.push(...unique);
  const { whose, ...best } = ours[0];
  const compared = clean(a.compared, 400);
  const row = { at: new Date(now).toISOString(), by: a.by, day: spDay(now), best, ideas, compared, posts: ranked.slice(0, 12) };
  await mutate(store, IDEAS_KEY, {}, (doc) => {
    const history = Array.isArray(doc.history) ? doc.history : [];
    history.unshift(row);
    return { value: row, replace: { latest: row, history: history.slice(0, 14) } };
  });
  return { saved: true, ...contentIdeasView({ latest: row }), shown_on: "badscandal.com/hq, Growth" };
}

/* 30 Nov 2026 (HQ speed): ONE round of reads, side by side (it was two rounds: the profiles, the ideas, the cases
   and the marks waited for the roster for no reason). Only "who used the desk" and "who read" need the roster's
   names; on a store that reads each blob once (netlify/lib/read-once.mjs) they are asked for at once under the
   built-in names, so they are usually on their way before the roster is back (a name that isn't on the stored
   roster costs one read nobody uses; a stored name that isn't built in is read when the roster arrives). */
const markerKey = (kind, name) => `${kind}/${low(name).replace(/[^a-z0-9]/g, "")}.json`;
export async function loadDesk(store, now) {
  const rosterP = getRoster(store);
  if (store && store.readsOnce) for (const n of botNames(DEFAULT_ROSTER).concat("Claude")) for (const kind of ["seen", "read"]) readDoc(store, markerKey(kind, n), null).catch(() => {});
  const [roster, updates, messages, cardsDoc, config, releases, sightings, seen, read, profiles, ideasDoc, disputesDoc, doneDoc, newsDoc, lightsDoc] = await Promise.all([rosterP, listUpdates(store, now, 3), listMessages(store, now, 2), readDoc(store, "cards.json", {}), getConfig(store), listReleases(store), getSightings(store),
    rosterP.then((r) => getSeen(store, r)), rosterP.then((r) => getRead(store, r)), getProfiles(store), readDoc(store, IDEAS_KEY, {}), readDoc(store, CASES_KEY, { items: [] }), readDoc(store, NEED_DONE_KEY, { marks: {} }),
    readDoc(store, LAURA_NEWS_KEY, { items: [] }).catch(() => ({ data: { items: [] } })),
    readDoc(store, LAURA_LIGHTS_KEY, { channels: {} }).catch(() => ({ data: { channels: {} } }))]);
  const disputes = disputesDoc.data && Array.isArray(disputesDoc.data.items) ? disputesDoc.data.items : [];
  const needsDone = doneDoc.data && doneDoc.data.marks && typeof doneDoc.data.marks === "object" ? { marks: doneDoc.data.marks } : { marks: {} };
  /* 8 Dec 2026: Laura's uploads and completions (netlify/lib/laura.mjs addNews), notifications for 48 hours */
  const lauraNews = newsDoc && newsDoc.data && Array.isArray(newsDoc.data.items) ? newsDoc.data.items : [];
  /* 11 Dec 2026: the Laura · YouTube lights that are red or orange (netlify/lib/laura-lights.mjs) */
  const lauraLights = lightsDoc && lightsDoc.data && lightsDoc.data.channels && typeof lightsDoc.data.channels === "object" && !Array.isArray(lightsDoc.data.channels) ? lightsDoc.data.channels : {};
  return { roster, updates, messages, cards: cardsDoc.data || {}, seen, read, config, releases, sightings, profiles, disputes, contentIdeas: ideasDoc.data || {}, needsDone, lauraNews, lauraLights };
}
/* netlify/lib/laura-lights.mjs keeps the last red/orange light of each of Laura's YouTube channels here */
export const LAURA_LIGHTS_KEY = "laura-lights.json";
/* waitingOnLuke's items for those lights: the handle (or the niche) and the reason, nothing private (11 Dec 2026) */
export function lauraLightNeeds(channels) {
  const c = channels && typeof channels === "object" && !Array.isArray(channels) ? channels : {};
  return Object.entries(c).filter(([, x]) => x && (x.light === "red" || x.light === "orange")).map(([id, x]) => ({
    key: "yl:" + clean(id, 120) + ":" + x.light, kind: "laura", from: x.studio ? "Mac mini" : x.owner ? "HQ" : "Laura",
    text: clean("YouTube " + (x.handle ? "@" + x.handle : (x.niche || "a niche")) + " is " + x.light + ": " + (x.reason || ""), 160), href: "#today", at: x.since || null }));
}
/* netlify/lib/laura.mjs NEWS_KEY / NEWS_HOURS (kept here too: laura.mjs imports this file) */
export const LAURA_NEWS_KEY = "laura-news.json", LAURA_NEWS_HOURS = 48;

/* Has the person a message was sent to READ it? (V6, 11 Nov 2026: from the read markers, read/<name>,
   which only the tools that hand over messages write.) null for "all", Luke and HQ: one person's
   reading can't be told for them (a note to all carries readCount() instead). */
export function seenBy(read, to, at, id) {
  if (!to || to === "all" || to === "Luke" || to === "HQ") return { seen: null, seenAt: null };
  const s = read && read[to];
  return wasRead(s, { at, id }) ? { seen: true, seenAt: s.readAt && s.readAt > s.at ? s.readAt : s.at } : { seen: false, seenAt: null };
}
/* a note to everyone: "Read by 7 of 12" = the bots on the roster (not its sender) that read it since */
export function readCount(read, roster, m) {
  const names = botNames(roster).filter((n) => n !== m.from);
  const by = names.filter((n) => read && wasRead(read[n], m));
  return { by: by.length, of: names.length, names: by };
}
const readMark = (read, roster, m) => ({ ...seenBy(read, m.to, m.at, m.id), ...(m.to === "all" ? { read: readCount(read, roster, m) } : {}) });
/* the last 10 things Luke answered (a reply) or settled (an option, "mark as done") in 48 hours, newest
   first, each with whether its sender has READ it since */
export function answeredByLuke(messages, seen, now) {
  const since = new Date(now - 48 * 3600000).toISOString();
  const replies = messages.filter((m) => m.from === "Luke" && m.re).sort((a, b) => (a.at < b.at ? 1 : -1));
  const out = [];
  for (const m of messages) {
    if (m.from === "Luke") continue;
    const rep = replies.find((x) => x.re === m.id) || null;
    const set = m.resolved && m.resolved.by === "Luke" ? m.resolved : null;
    const at = rep ? rep.at : set ? set.at : null;
    if (!at || at < since) continue;
    const text = rep ? rep.text : set.note && set.note !== "answered" ? set.note : "Marked as done";
    out.push({ id: m.id, from: m.from, to: m.to, text: m.text, needs: m.needs, at: m.at, sp: m.sp,
      reply: { by: "Luke", kind: rep ? "reply" : "settled", text, at, sp: spStamp(Date.parse(at)), ...seenBy(seen, m.from, at, rep ? rep.id : undefined) } });
  }
  return out.sort((a, b) => (a.reply.at < b.reply.at ? 1 : -1)).slice(0, 10);
}
/* releases for /hq: coming ones first (soonest first), then the ones that are out (newest first),
   cancelled last; 20 at most. 29 Nov 2026 (Songs): a song whose day has come and nobody has confirmed out
   is NOT out: it stays with the coming ones (released = confirmed out). */
function releaseOrder(views) {
  const rank = (v) => (v.status === "cancelled" ? 2 : v.released ? 1 : 0);
  return views.slice().sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? ((a.date || "") < (b.date || "") ? 1 : -1) : ((a.date || "9") < (b.date || "9") ? -1 : (a.date || "9") > (b.date || "9") ? 1 : 0)));
}
/* A release as the board sends it (11 Nov 2026): without the lyrics (their length instead) and without
   the change log, so a refresh of /hq doesn't carry every song's full text each time. The page asks for
   ONE whole release (GET /api/staff/release?id=) when Luke opens its details or its form. */
export function slimRelease(v) {
  const { lyrics, ...pack } = v.pack || {};
  /* the approved lyrics are lyrics too: their length only */
  const ap = v.approvals && v.approvals.lyrics ? (({ text, ...rest }) => ({ ...rest, textChars: String(text || "").length }))(v.approvals.lyrics) : null;
  return { ...v, pack, lyricsChars: lyrics ? String(lyrics).length : 0, log: [], logCount: (v.log || []).length, slim: true, ...(v.approvals ? { approvals: { ...v.approvals, lyrics: ap } } : {}) };
}
/* what the page needs to build the form and the pipeline without hard-coding either */
export const packFieldsOut = () => PACK_FIELDS.map((f) => ({ key: f.key, label: f.label, short: f.short, kind: f.kind, required: f.required, requiredWhen: f.requiredWhen, showWhen: f.showWhen, neededBy: f.neededBy, choices: f.choices, hint: f.hint, fill: f.fill, group: f.group, max: f.max }));
export const releaseStepsOut = () => RELEASE_STEPS.map((s) => ({ key: s.key, label: s.label, owner: s.owner, days: s.days, ...(s.after ? { after: s.after } : {}), ...(s.fromRelease ? { fromRelease: true } : {}), ...(s.optIn ? { optional: true } : {}) }));

/* What is waiting on Luke (12 Nov 2026, the HQ apps): ONE rule for the app badge, GET
   /api/hq/push/waiting and the push alerts (netlify/lib/push.mjs). luke_briefing keeps its own output.
     message  an open question to Luke (needs decision / reply / action, not settled)  -> #messages/<id>
     spotify  a song in Spotify for Artists Luke has to say something about (unknown or retry) -> #releases
   The text shows on a lock screen: it says who and what kind, NEVER the message itself (no amounts,
   payers, account names or lyrics). Oldest first. now (optional) = the clock for the sightings' claims. */
const ASKS = { decision: "asked you to decide something", reply: "is waiting for your reply", action: "needs you to do something" };
/* Accounts whose health is red, and the HQ connection when it is down (account-health.mjs report). */
export function redAccounts(report) {
  const out = ((report && report.accounts) || []).filter((a) => a && a.state === "red").map((a) => ({ id: a.id || "", label: a.label || "" }));
  if (report && report.connection && report.connection.state === "down") out.push({ id: "connection", label: "HQ connection" });
  return out;
}
export function testCase(c) { return String((c && c.platform) || "").trim().toUpperCase() === "TEST"; }
/* the lock-screen and standup line: who, the song, and the first 80 characters of the proposal */
export function disputeNeedText(c) {
  const who = clean((c && c.owner) || "A bot", 40);
  const song = clean(stripSecure((c && c.song) || ""), 80) || "a song";
  const head = c && c.status === "solved - confirm" ? `${who} needs you to confirm ${song} is solved` : `${who} needs your decision on ${song}`;
  const p = stripSecure(c && c.proposal).replace(/\s+/g, " ").trim();
  if (!p) return head;
  const bit = p.length > 80 ? p.slice(0, 80).trimEnd() + "…" : p;
  return head + ": " + bit;
}
/* cases the standup should see. TEST stays out. luke_briefing does not use this. */
export function disputeWaits(items) {
  return (items || []).filter((c) => c && c.id && !testCase(c) && (c.status === "waiting on Luke" || c.status === "solved - confirm")).map((c) => ({
    id: c.id, kind: "dispute", from: c.owner || "", to: "Luke", needs: "decision", status: c.status,
    song: c.song || "", platform: c.platform || "", text: disputeNeedText(c), at: c.waitingSince || c.updatedAt || c.createdAt || "",
  }));
}
/* ---------- disputes on the song cards (29 Nov 2026, Songs: the disputes list is gone) ----------
   An open case = not resolved, not ignored, not a TEST. Its song is found the way the page finds it: the same
   title without accents, case, spaces or signs (songKey; a release keeps its id when it is renamed, so both the
   id and the title count). */
const caseOpen = (c) => !!c && !!c.id && !testCase(c) && c.status !== "resolved" && c.status !== "ignored";
const caseKey = (c) => c.songKey || songKey(c.song) || "~" + low(c.song).replace(/\s+/g, " ").trim();
const caseRelease = (c, releases) => {
  const k = caseKey(c);
  const hits = (releases || []).filter((r) => r && r.workspace !== "label" && (r.id === k || songKey(r.title) === k));
  return hits.find((r) => r.status !== "cancelled") || hits[0] || null;
};
/* { <release id, or the title's key for a song that is not a desk release>: [case views] }, open cases only */
export function disputesBySong(disputes, releases) {
  const by = new Map();
  for (const c of (Array.isArray(disputes) ? disputes : []).slice(0, 80)) {
    if (!caseOpen(c)) continue;
    const rel = caseRelease(c, releases), key = rel ? rel.id : caseKey(c);
    by.set(key, (by.get(key) || []).concat(caseOut(c)));
  }
  return Object.fromEntries(by);
}
/* the titles of the songs the sheet knows (its Songs and Releases tabs), or null when the sheet was not read */
export function sheetSongTitles(hq) {
  if (!hq || (!Array.isArray(hq.songs) && !Array.isArray(hq.releases))) return null;
  return [...(hq.songs || []).map((x) => x && x.song), ...(hq.releases || []).map((x) => x && (x.song || x.title))].filter(Boolean).map(String);
}
/* open cases whose song is on no card. sheetSongs must be a list (null = not read: nothing is said). */
export function lostCases(disputes, releases, sheetSongs) {
  if (!Array.isArray(sheetSongs)) return [];
  const known = new Set(sheetSongs.map((t) => songKey(t)).filter(Boolean));
  return (Array.isArray(disputes) ? disputes : []).filter((c) => caseOpen(c) && !caseRelease(c, releases) && !known.has(caseKey(c)));
}
/* the bot who opened a TEST case can delete it. A real case is never deleted from here. */
export async function deleteCase(store, now, roster, a) {
  const by = whoIs(a.by || a.bot, roster, { people: true });
  const id = clean(a.id, 40);
  if (!id) fail("id is the case id from read_cases. Nothing was deleted.");
  let removed = null;
  await mutate(store, CASES_KEY, { items: [] }, (doc) => {
    const items = doc && Array.isArray(doc.items) ? doc.items : [];
    const i = items.findIndex((c) => c && c.id === id);
    if (i < 0) fail("There is no case with that id. Nothing was deleted.", "not_found");
    const item = items[i];
    if (!testCase(item)) fail("Only a case whose platform is TEST can be deleted. A real case stays; set it to resolved. Nothing was deleted.", "not_allowed");
    if (item.createdBy !== by) fail(`Only ${item.createdBy} can delete this test case. Nothing was deleted.`, "not_allowed");
    items.splice(i, 1);
    doc.items = items;
    removed = item;
    return { value: true };
  });
  return { deleted: true, id, song: removed.song, platform: removed.platform };
}
/* A status note, a "none right now", or a sign-out that only might happen later is not a decision. */
export function realYes(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (/^(none|nothing|no)\b/i.test(t)) return false;
  if (/\bif it signs out\b|\bif \w+ signs out\b|\bshould it sign out\b|\bin case it signs out\b/i.test(t)) return false;
  if (/sign[\s-]?in|signed out|logged out|2fa|phone code/i.test(t)) return false;
  if (/\bstatus\b/i.test(t.split(/[.!?]/)[0])) return false;
  return /luke'?s yes|waiting on luke|waits on luke|needs luke/i.test(t);
}
/* One plain line per account that is actually signed out. A general note ("sessions expire often"),
   "none right now", a possible future sign-out, a garbled "sign-in from Luke for account", and a
   second copy of the same account are not asks. Luke sees one line, without the account number twice. */
export function signedOutLines(items) {
  const NOTE = /expire often|sessions expire|none right now|is signed in|signed in again|nothing to sign|sf a is signed|sfa is signed/i;
  const FUTURE = /\bif it signs out\b|\bif \w+ signs out\b|\bshould it sign out\b|\bin case it signs out\b/i;
  const REAL = /signed out|logged out|not signed in|sign-?in needed|needs?(?: you| luke)? to sign[\s-]?in/i;
  const GARBLED = /sign-in from luke for account/i;
  const MONTH = { jan: "Jan", feb: "Feb", mar: "Mar", apr: "Apr", may: "May", jun: "Jun", jul: "Jul", aug: "Aug", sep: "Sep", oct: "Oct", nov: "Nov", dec: "Dec" };
  const found = new Map();
  for (const it of items || []) {
    const t = String(it && it.text || "").replace(/\s+/g, " ").trim();
    if (!t || NOTE.test(t) || GARBLED.test(t) || FUTURE.test(t) || !REAL.test(t)) continue;
    const plat = /google ads/i.test(t) || (/\bgoogle\b/i.test(t) && !/youtube/i.test(t)) ? "Google Ads"
      : /tiktok/i.test(t) ? "TikTok" : /meta|facebook/i.test(t) ? "Meta" : /youtube/i.test(t) ? "YouTube"
      : /spotify/i.test(t) ? "Spotify" : /routenote/i.test(t) ? "RouteNote" : "";
    const id = (t.match(/\d{3}-\d{3}-\d{4}/) || [])[0] || "";
    if (!plat && !id) continue;
    const sinceM = t.match(/(?:since\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
    const since = sinceM ? `${Number(sinceM[1])} ${MONTH[sinceM[2].slice(0, 3).toLowerCase()] || sinceM[2]}` : "";
    const name = plat || "the account";
    const line = since ? `Sign in to ${name} (signed out since ${since})` : `Sign in to ${name}`;
    const key = (plat || id).toLowerCase();
    const prev = found.get(key);
    const at = [prev && prev.at, it && it.at].filter(Boolean).sort().pop() || null;
    if (prev && (prev.since || !since)) { prev.at = at; continue; }
    found.set(key, { who: (it && it.who) || (prev && prev.who) || "", line, since, at });
  }
  /* 25 Nov 2026: `at` = the newest time a bot said it (a Done holds until the bot says it again) */
  return [...found.values()].map(({ who, line, at }) => ({ who, line, ...(at ? { at } : {}) }));
}
/* v18 (21 Nov 2026, Forge T-30): the platforms a bot says are signed in again, and nobody says are signed
   out. A task blocker that still waits on that sign-in gets a check line; the blocker itself is the
   sheet's, so it is not rewritten. */
const SIGN_PLATFORMS = [["TikTok", /tiktok/i], ["Google Ads", /google/i], ["Meta", /\bmeta\b|facebook/i], ["YouTube", /youtube/i], ["Spotify", /spotify/i], ["Instagram", /instagram/i]];
export function signedInAgain(items) {
  const back = new Set(), out = new Set();
  for (const it of items || []) {
    const t = String(it && it.text || "");
    if (!/signed (back )?in again|is signed in\b|signed back in/i.test(t)) continue;
    for (const [name, re] of SIGN_PLATFORMS) if (re.test(t)) back.add(name);
  }
  for (const x of signedOutLines(items)) for (const [name, re] of SIGN_PLATFORMS) if (re.test(x.line)) out.add(name);
  return [...back].filter((n) => !out.has(n));
}
export function blockerCheck(blocker, back) {
  const b = String(blocker || "");
  if (!/sign[\s-]?in|signed out|log ?in/i.test(b)) return "";
  const hit = SIGN_PLATFORMS.find(([name, re]) => (back || []).includes(name) && re.test(b));
  return hit ? `${hit[0]} is signed in again (the desk says so). If the rest of this blocker still stands, say only that with task_update.` : "";
}
/* Five daily "Google … signed out" lines become one. Other unread lines stay, cut at a word. */
export function unreadSpendLine(lines) {
  const all = (lines || []).map((l) => String(l || "").trim()).filter(Boolean);
  const google = all.filter((l) => /google/i.test(l));
  const rest = all.filter((l) => !/google/i.test(l));
  const days = google.map((l) => {
    const m = /(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.exec(l);
    return m ? { d: Number(m[1]), mon: m[2].slice(0, 1).toUpperCase() + m[2].slice(1, 3).toLowerCase() } : null;
  }).filter(Boolean).sort((a, b) => a.d - b.d);
  const g = days.length ? `Google not read since ${days[0].d} ${days[0].mon} (signed out)` : (google.length ? "Google not read (signed out)" : "");
  return [g, ...rest.map((l) => clipWords(l.replace(/\s*(?:at|see|on|via)?\s*https?:\/\/\S+/gi, "").trim(), 80))].filter(Boolean).join("; ");
}
/* A stored site check that still says an old duty count is replaced with the live board.
   v18 (21 Nov 2026, Forge): the rewritten line carries the live time (liveAt), not the old check's 15:35. */
export function freshReport(report, hq, liveAt) {
  if (!report || !report.text) return report;
  const d = hq && hq.team && hq.team.duties;
  if (!d || d.total == null) return report;
  const m = /(\d+)\s+of\s+(\d+)/.exec(report.text);
  const blocked = /(\d+)\s+blocked/i.exec(report.text);
  if (!m) return report;
  const done = Number(m[1]), total = Number(m[2]), saidBlocked = blocked ? Number(blocked[1]) : null;
  if (done === Number(d.done) && total === Number(d.total) && (saidBlocked == null || saidBlocked === Number(d.blocked))) return report;
  return { ...report, stale: true, ...(liveAt ? { sp: liveAt } : {}), text: `The board shows ${d.done} of ${d.total} duties done, ${d.blocked} blocked.` };
}
/* Sign-ins, access and a yes Luke still owes. Notes are not asks.
   29 Nov 2026 (Home, Luke: "questions from fans should be removed"): no fan items any more. */
/* 25 Nov 2026 (Luke: "fully outdated and pointless"): a card line the bot has not said again for two days is
   not on Needs you. A bot's card keeps its last words until the bot rewrites them, so an old "signed out"
   stayed up for days. The blockers have their own clock (blockersAt). A line with no time counts as new. */
function lukeExtraNeeds(desk, nowMs = Date.now()) {
  const out = [];
  const cards = desk && desk.cards && typeof desk.cards === "object" ? desk.cards : {};
  const bits = [];
  const fresh = (at) => { const t = Date.parse(at || ""); return !Number.isFinite(t) || nowMs - t <= BLOCKER_STALE; };
  const off = offHqNames(desk && desk.roster);
  for (const [key, c] of Object.entries(cards)) {
    if (!c || typeof c !== "object" || off.has(low(key))) continue; /* 25 Nov 2026: off-HQ bots put nothing on Needs you */
    const who = key.charAt(0).toUpperCase() + key.slice(1);
    for (const [text, at] of [[c.needs, c.at], [c.workingOn, c.at], [c.blockers, c.blockersAt || c.at]]) if (text && fresh(at) && !moneyText(text)) bits.push({ who, text: String(text), at: at || null });
  }
  for (const text of desk && desk.notRead || []) if (text) bits.push({ who: "", text: String(text), at: null });
  for (const line of signedOutLines(bits)) {
    /* v18: the id is a short slug, never the whole sentence; the answer goes to the bot that said it */
    const slug = line.line.toLowerCase().replace(/\(.*?\)/g, "").replace(/^sign in to /, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "account";
    out.push({ key: "sign:" + line.line.toLowerCase(), kind: "signin", id: "sign-" + slug, ...(line.who ? { from: line.who } : {}), text: line.line, href: "#today", at: line.at || null });
  }
  const seenYes = new Set(), seenAcc = new Set();
  for (const b of bits) {
    const t = b.text.replace(/\s+/g, " ").trim();
    if (!b.who) continue;
    if (/netlify|viewer|site analytics/i.test(t) && /luke|viewer|access|analytics/i.test(t) && !seenAcc.has(b.who)) {
      seenAcc.add(b.who);
      const text = /site analytics/i.test(t) ? `${b.who} needs Netlify Viewer access (site analytics)` : `${b.who} needs Netlify Viewer access`;
      out.push({ key: "acc:" + b.who, kind: "access", id: b.who, text, href: "#team", at: b.at });
    }
    if (realYes(t) && !seenYes.has(b.who)) {
      seenYes.add(b.who);
      out.push({ key: "yes:" + b.who, kind: "yes", id: b.who, from: b.who, detail: clipWords(t, 200), text: `${b.who} is waiting on your yes: ${clipWords(t, 90)}`, href: "#team", at: b.at });
    }
  }
  /* v18 (21 Nov 2026): a release step blocked on Luke's yes ("Waiting on Luke's Yes, correct for the typo fix")
     is the same ask as a bot card saying it: one card per bot */
  for (const r of desk && desk.releases || []) {
    if (!r || r.status === "cancelled") continue;
    for (const st of r.steps || []) {
      const t = String((st && st.note) || "").replace(/\s+/g, " ").trim();
      if (!st || !["blocked", "working", "todo"].includes(st.status) || !realYes(t)) continue;
      const who = clean(st.owner, 40);
      if (!who || seenYes.has(who)) continue;
      seenYes.add(who);
      out.push({ key: "yes:" + who, kind: "yes", id: who, from: who, detail: clipWords(t, 200), text: `${who} is waiting on your yes: ${clipWords(t, 90)}`, href: "#releases/" + r.id, at: st.at || null });
    }
  }
  return out;
}
export const NEED_DONE_KEY = "needs-done.json", NEED_DONE_DAYS = 3;

/* ---------- the month's cap override (25 Nov 2026) ----------
   Luke chose to keep the Me Dá Seu Body campaign running past the 900 stop line. Only Luke sets it, for ONE month
   (capover/<YYYY-MM>.json {by, at, note}); next month there is none. While it is set the cap says "Past the stop line
   on Luke's call", amber, the bots' cap checks report only, and no 750/900 message or card goes out. Display only:
   nothing on the site pauses or changes an ad. */
export const capOverKey = (month) => `capover/${month}.json`;
export async function getCapOverride(store, month) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ""))) return null;
  const { data } = await readDoc(store, capOverKey(month), null);
  return data && data.by === "Luke" && data.at ? { by: "Luke", at: data.at, note: clean(data.note, 140), month } : null;
}
export async function setCapOverride(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (by !== "Luke") fail("Only Luke keeps the ads running past the stop line. Nothing was saved.", "not_allowed");
  const month = spDay(now).slice(0, 7);
  if (a.off === true) { try { await store.delete(capOverKey(month)); } catch {} return { ok: true, month, override: null }; }
  const note = clean(a.note, 140);
  noSecrets(note);
  const doc = { by: "Luke", at: new Date(now).toISOString(), note, month };
  await store.setJSON(capOverKey(month), doc);
  return { ok: true, month, override: doc };
}

/* a short print of a task's words: its Done mark holds until the words change */
function taskPrint(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text || "").toLowerCase().replace(/\s+/g, " ").trim()) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}
/* v18 (21 Nov 2026): Luke answers an ask that has no message of its own (a sign-in, Netlify access, a task,
   a bot waiting on his yes) on its card. ONE write records the mark (key -> when), then the answer goes to
   the bot as a message from Luke, so the bot reads it in messages_for_you exactly like any other answer.
   29 Nov 2026 (Home): choice "clear" is the ✕ on a notification: the mark is recorded and NOTHING is sent to
   a bot (no `to`, no text needed). A red account ("a:" key) can only be cleared, there is nobody to answer.
   "fan:" keys are gone with the fan items. */
export const NEED_MARK_KEYS = /^(sign|acc|yes|t|a|u|dn|ly|yl):/; /* 11 Dec 2026: yl: a Laura · YouTube light */ /* 8 Dec 2026: ly: Laura's YouTube notifications */ /* 29 Nov 2026 (Songs): u: a song not confirmed out, dn: a dispute that matches no song */
/* 30 Nov 2026 (Luke: "if i delete notifications on my mac or on my phone it should sync across all devices").
   The page's OWN alerts (HQLib.attention: the cap, a late step, a sheet error, a quiet bot, the Meta key, an ad
   with no taps...) are not on the desk, so their ✕ was kept on one device. Now the ✕ is a mark here too:
     key    "x:" + the alert's key, exactly as the page has it (never cleaned: it must compare equal there)
     print  the short print of the alert's words the page computes (HQLib.notePrint); the alert stays off
            Home on every device while its words give this print, and shows again when they change
     choice "clear" records { at, by, choice, print }; "forget" takes the mark off again, only while it still
            holds that print (the page asks for it when the alert went away by itself, so the same alert
            another day shows again)
   Nothing is sent to anyone. Kept 30 days like the other marks, the newest ALERT_MARKS_MAX of them. */
export const ALERT_KEY = /^x:[^\u0000-\u001f\u007f]{1,238}$/, ALERT_PRINT = /^[a-z0-9]{1,16}$/, ALERT_MARKS_MAX = 200;
const MARK_DAYS = 30;
async function markAlert(store, now, a) {
  const key = String(a.key), choice = low(a.choice), at = new Date(now).toISOString();
  if (!ALERT_KEY.test(key)) fail("key must be the alert's key from the Home list. Nothing was saved.");
  if (choice !== "clear" && choice !== "forget") fail("One of the page's own alerts can only be cleared (choice: clear). Nothing was saved.");
  const print = typeof a.print === "string" ? a.print : "";
  if (!ALERT_PRINT.test(print)) fail("print must be the short print of the alert's words. Nothing was saved.");
  const changed = await mutate(store, NEED_DONE_KEY, { marks: {} }, (doc) => {
    const marks = doc && doc.marks && typeof doc.marks === "object" ? doc.marks : {};
    const keep = {};
    for (const [k, v] of Object.entries(marks)) if (v && v.at && Date.parse(at) - Date.parse(v.at) < MARK_DAYS * 86400000) keep[k] = v;
    if (choice === "forget") {
      if (!keep[key] || keep[key].print !== print) return { skip: true, value: false };
      delete keep[key];
      return { replace: { marks: keep }, value: true };
    }
    keep[key] = { at, by: "Luke", choice: "clear", print };
    const alerts = Object.keys(keep).filter((k) => /^x:/.test(k)).sort((x, y) => (keep[x].at < keep[y].at ? 1 : keep[x].at > keep[y].at ? -1 : 0));
    for (const k of alerts.slice(ALERT_MARKS_MAX)) delete keep[k];
    return { replace: { marks: keep }, value: true };
  });
  return choice === "forget" ? { ok: true, key, done: false, cleared: false, forgotten: !!changed, message: null } : { ok: true, key, done: true, cleared: true, message: null };
}
/* what the board hands the page: { "x:<alert key>": print } for the alerts cleared on any device (needs.cleared) */
export function clearedAlerts(desk, now) {
  const marks = (desk && desk.needsDone && desk.needsDone.marks) || {}, out = {};
  const nowMs = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  for (const [k, v] of Object.entries(marks)) {
    if (!ALERT_KEY.test(k) || !v || v.choice !== "clear" || typeof v.print !== "string" || !ALERT_PRINT.test(v.print)) continue;
    if (!v.at || !(nowMs - Date.parse(v.at) < MARK_DAYS * 86400000)) continue;
    out[k] = v.print;
  }
  return out;
}
export async function markNeedDone(store, now, roster, a) {
  const by = whoIs(a.by, roster, { people: true });
  if (by !== "Luke") fail("Only Luke answers his own asks. Nothing was saved.", "not_allowed");
  if (typeof a.key === "string" && /^x:/.test(a.key)) return markAlert(store, now, a);
  const key = clean(a.key, 200);
  const clear = low(a.choice) === "clear";
  if (!NEED_MARK_KEYS.test(key) || (!clear && /^(a|u|dn):/.test(key))) fail("key must be the item's key from the Home list. Nothing was saved.");
  const at = new Date(now).toISOString();
  const mark = (choice) => mutate(store, NEED_DONE_KEY, { marks: {} }, (doc) => {
    const marks = doc && doc.marks && typeof doc.marks === "object" ? doc.marks : {};
    const keep = {};
    for (const [k, v] of Object.entries(marks)) if (v && v.at && Date.parse(at) - Date.parse(v.at) < MARK_DAYS * 86400000) keep[k] = v;
    keep[key] = { at, by, choice };
    return { replace: { marks: keep }, value: true };
  });
  if (clear) { await mark("clear"); return { ok: true, key, done: true, cleared: true, message: null }; }
  const text = cleanText(a.text, 1500);
  if (text.length < 2) fail("Write the answer. Nothing was saved.");
  noSecrets(text);
  const to = whoIs(a.to, roster);
  const done = a.done !== false;
  if (done) await mark(clean(a.choice, 20) || "done");
  const r = await sendMessage(store, now, roster, { from: "Luke", to, text, needs: a.needs === "action" ? "action" : "none" });
  return { ok: true, key, done, message: r.message };
}
/* 29 Nov 2026 (Home, Luke: "some things are not questions so they should appear as notifications"). Every
   item of the list is one or the other, decided HERE so the page, push, needs_you and the briefings agree:
     question  Luke answers it: a bot's message needing a decision or a reply, a Yes/No card, a yes a bot waits
               on, a dispute, a song in Spotify for Artists only he can name. HQ's own decision too (a profile
               picture choice has options only he can pick).
     note      a notification, he reads it: any other message from HQ (the duty chase "X still hasn't done"),
               a bot's message needing an action (Nova's "handle this" too), a task, a sign-in, access, an
               account that needs a look. */
export const NEED_QUESTION_KINDS = ["card", "yes", "dispute", "spotify"];
export function needGroup(x) {
  if (!x) return "note";
  if (x.kind === "message") return x.needs === "decision" || (x.needs === "reply" && x.from !== "HQ") ? "question" : "note";
  return NEED_QUESTION_KINDS.includes(x.kind) ? "question" : "note";
}
/* "2 questions · 3 notifications". A part that is zero is left out unless both: true. Nothing at all -> "". */
export function needWords(questions, notes, { both = false } = {}) {
  const q = Number(questions) || 0, n = Number(notes) || 0;
  const qs = `${q} question${q === 1 ? "" : "s"}`, ns = `${n} notification${n === 1 ? "" : "s"}`;
  if (!q && !n) return "";
  return both || (q && n) ? `${qs} · ${ns}` : q ? qs : ns;
}
export const needSplit = (items) => { const questions = (items || []).filter((x) => x && x.group === "question").length; return { questions, notes: (items || []).length - questions }; };
/* 25 Nov 2026: ONE rule for what never reaches Needs you (the list, the count, the badge, the alerts and needs_you all
   come from here): an off-HQ bot's ask, and an ask about money (offhq.mjs moneyText; ad spend is not money). */
export function offNeeds(owner, text, off) {
  return (!!owner && off.has(low(owner))) || moneyText(text);
}
/* a chase message from before it carried its key (29 Nov 2026): "Nova still hasn't done "X" (due 07:00), 2 hours after…" */
function chaseWords(text) {
  const m = /^([A-Z][A-Za-z0-9 ]{1,30}?) still hasn't done ("[^"]*"( for )?)?/.exec(String(text || ""));
  return m ? { bot: m[1], step: !!m[3] } : null;
}
export function waitingOnLuke(desk, today, now = null) {
  const out = [];
  const off = offHqNames(desk.roster);
  for (const m of waitingOn(desk.messages || [], "Luke")) {
    if (!ASKS[m.needs]) continue;
    if (offNeeds(m.from, m.text, off)) continue;
    /* 29 Nov 2026 (Songs): HQ's "still isn't confirmed out" is the same thing as the song's own notification below */
    if (m.from === "HQ" && /^u:/.test(String(m.chase || ""))) continue;
    const from = clean(m.from, 40);
    let kind = "message", text = `${from} ${ASKS[m.needs]}`;
    /* Nova's "handle this" / "contact me" is its own card. The answer still goes back to Nova. */
    if (from === "Nova" && m.needs === "action") {
      kind = "handle";
      const head = /contact me/i.test(m.text || "") ? "Nova needs you to contact me" : "Nova needs you to handle this";
      const detail = lukeLine(m.text);
      text = detail && detail.toLowerCase() !== head.toLowerCase() ? `${head}: ${detail}` : head;
    }
    /* 29 Nov 2026 (Home): HQ's own messages are notifications (its decisions stay questions). The duty chase
       says who is late and with what kind of work; the lock screen never carries the message itself. */
    let chase = null;
    if (from === "HQ" && m.needs !== "decision") {
      const late = m.chase ? { bot: clean(m.chaseBot, 40), step: /^s:/.test(m.chase) } : chaseWords(m.text);
      if (late && late.bot) { chase = late; text = `${late.bot} is late with a ${late.step ? "release step" : "duty"}`; }
      else text = "HQ has something for you to check";
    }
    out.push({ key: "m:" + m.id, kind, id: m.id, needs: m.needs, from, text, href: "#messages/" + m.id, at: m.at || null, ...(chase ? { chase: true, about: chase.bot } : {}) });
  }
  /* 18 Nov 2026 (handoff bug 1): his open Yes/No/Edit cards (held overnight ones too) and red accounts are
     waiting on him as well, when the caller loaded them (netlify/lib/needs.mjs needsDesk). The lock-screen
     text names who and what kind only: never an amount, a payer or the card's text. */
  for (const c of desk.lukeCards || []) {
    if (!c || !c.id) continue;
    if (offNeeds(c.owner, `${c.text || ""} ${c.preview || ""}`, off)) continue;
    out.push({ key: "c:" + c.id, kind: "card", id: c.id, from: clean(c.owner || "HQ", 40), text: `${clean(c.owner || "HQ", 40)} needs your yes or no`, href: "#today", at: null });
  }
  for (const a of redAccounts(desk.health)) {
    /* 29 Nov 2026: the Growth tab is gone; a red account is a notification on Home (href stays on Home) */
    out.push({ key: "a:" + a.id, kind: "account", id: a.id, text: `${clean(a.label || "An account", 40)} needs a look`, href: "#today", at: null });
  }
  const sv = sightingsView(desk.sightings || null, desk.releases || [], today, now);
  for (const x of sv.items) {
    if (x.state !== "unknown" && x.state !== "retry") continue;
    out.push({ key: "s:" + x.key, kind: "spotify", id: x.key, text: `${clean(x.title, 80)} is in Spotify for Artists: say what it is`, href: "#releases", at: x.firstSeen || null });
  }
  /* a dispute waiting on Luke, or solved and waiting for him to confirm (19 Nov 2026). TEST cases stay off this list. */
  for (const c of disputeWaits(desk.disputes)) {
    out.push({ key: "d:" + c.id, kind: "dispute", id: c.id, text: c.text, href: "#songs/" + c.id, at: c.at || null });
  }
  /* 29 Nov 2026 (Songs): from the day AFTER its release day, a song nobody has confirmed out is a notification.
     It leaves by itself once it is marked released (or its live step is done with the Spotify link). */
  for (const r of desk.releases || []) {
    if (!r || r.status !== "scheduled" || !isDay(r.date) || r.date >= today || outStateOf(r, today).outState !== "unconfirmed") continue;
    out.push({ key: "u:" + r.id, kind: "unconfirmed", id: r.id, text: `${clean(r.title, 80)} isn't confirmed out yet`, href: "#songs/" + r.id, at: null });
  }
  /* a dispute whose song is on no card (not a release on the desk, not a song in the sheet) would be lost now
     that the disputes list is gone: a notification. Only when the caller read the sheet's songs (desk.sheetSongs,
     like lukeTasks); a case already waiting on Luke is a question above and is not said twice. */
  for (const c of lostCases(desk.disputes, desk.releases, desk.sheetSongs)) {
    if (out.some((x) => x.key === "d:" + c.id)) continue;
    const place = clean(stripSecure(c.platform || ""), 40);
    out.push({ key: "dn:" + c.id, kind: "dispute-nosong", id: c.id, text: `${place || "A"} case for "${clean(stripSecure(c.song || ""), 60)}" matches no song on HQ`, href: "#songs/" + c.id, at: null });
  }
  const nowMs = now == null ? Date.now() : Number(now);
  for (const x of lukeExtraNeeds(desk, nowMs)) out.push(x);
  /* 8 Dec 2026 (Luke: "i also want to recevie notifications when videos are uploaded and confirmed"): Laura's YouTube
     uploads and completed edits, a notification each for 48 hours; nothing to answer (a ✕ / Done clears it). The push
     sweep sends each key once, under its 10-minute and quiet-hours rules. */
  for (const x of Array.isArray(desk.lauraNews) ? desk.lauraNews : []) {
    if (!x || !x.key || !x.text || !(nowMs - Date.parse(x.at) < LAURA_NEWS_HOURS * 3600000)) continue;
    out.push({ key: "ly:" + clean(x.key, 160), kind: "laura", from: "Laura", text: clean(x.text, 160), href: "#today", at: x.at || null });
  }
  /* 11 Dec 2026 (Luke: "anything she doesn't have access to red light ... any errors orange light and a notification to be
     sent"): a YouTube channel whose light turned red or orange, once per light (the key carries it); it leaves by itself
     when the light is green again */
  for (const x of lauraLightNeeds(desk.lauraLights)) out.push(x);
  /* a blocked T-task whose blocker is a real ask. The old task titles (runbook B, Read Google Ads
     spend, TikTok Campaign A, Site analytics) are not cards: the sign-in and the access line cover them. */
  /* v18 (21 Nov 2026, Luke): T-32 (the Meta system user) IS his to do, so "runbook B" no longer drops a task;
     the words are taken off what he reads */
  const DROP = /read google ads spend|tiktok campaign a|site analytics/i;
  for (const t of desk.lukeTasks || []) {
    if (!t || !/^T-/i.test(String(t.id || ""))) continue;
    if (!/block|waiting/i.test(String(t.status || ""))) continue;
    const title = String(t.task || ""), blocker = String(t.blocker || "");
    if (DROP.test(title) || DROP.test(blocker)) continue;
    if (!/luke|your yes|system user|you to/i.test(blocker || title)) continue;
    if (/google ads/i.test(blocker) && /sign/i.test(blocker)) continue;
    if (/netlify|viewer access|site analytics/i.test(blocker + " " + title)) continue;
    /* 25 Nov 2026: money is not on HQ (PR #114); money questions go to Alfred, not Needs you. Nor an off-HQ bot's task. */
    if (offNeeds(t.owner, blocker + " " + title, off)) continue;
    const text = lukeLine(blocker || title).replace(/\s*\(?\b(?:see |per |use |in )?runbook\s*b\b\)?[,.;:]?/gi, "").replace(/\s{2,}/g, " ").trim();
    if (!text) continue;
    const owner = clean(t.owner, 40);
    out.push({ key: "t:" + t.id + ":" + taskPrint(blocker || title), kind: owner === "Nova" ? "handle" : "task", id: String(t.id), from: owner, text: owner === "Nova" && !/nova needs you/i.test(text) ? "Nova needs you to handle this: " + text : text, href: "#team", at: null });
  }
  /* v18: an ask Luke marked done (or answered Yes/No) on a card leaves the list. An ask with a time comes back
     when the bot says it again later; one without a time stays off for NEED_DONE_DAYS. */
  const marks = (desk.needsDone && desk.needsDone.marks) || {};
  const isDone = (x) => {
    const mk = marks[x.key];
    if (!mk || !mk.at) return false;
    if (x.at) return String(x.at) <= String(mk.at);
    /* 25 Nov 2026: a task's key carries its words, so Done holds while the sheet says the same thing */
    if (/^t:/.test(x.key)) return true;
    return nowMs - Date.parse(mk.at) < NEED_DONE_DAYS * 86400000;
  };
  const seen = new Set(), deduped = [];
  for (const x of out) {
    /* 25 Nov 2026: by key, not kind. A Nova task is kind "handle" too, and its Done never took it off. */
    /* 29 Nov 2026: a cleared red account ("a:") stays off for NEED_DONE_DAYS too; "fan:" is gone */
    if (NEED_MARK_KEYS.test(String(x.key || "")) && isDone(x)) continue;
    const bare = String(x.text || "").toLowerCase().replace(/\b\d{3}-\d{3}-\d{4}\b/g, "").replace(/\s+/g, " ").trim();
    const k = x.kind === "signin" || /^sign in to /.test(bare) ? "signin:" + bare
      : x.kind === "access" || /netlify viewer/.test(bare) ? "access:" + bare
      : x.key;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push({ ...x, group: needGroup(x) });
  }
  /* 29 Nov 2026 (Home): questions first, then notifications. Inside each, decisions first as before, so "Do
     this first" and the briefing's first item are the same question; then the oldest first. */
  const grp = (x) => (x.group === "question" ? 0 : 1);
  const rank = (x) => x.needs === "decision" || x.kind === "yes" || x.kind === "card" ? 0 : x.kind === "signin" || x.kind === "access" ? 1 : 2;
  return deduped.sort((a, b) => grp(a) - grp(b) || rank(a) - rank(b) || (a.at == null ? 1 : b.at == null ? -1 : a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

export function board(desk, now, hq, o = {}) {
  const today = spDay(now), nowHM = spHM(now);
  const views = (desk.releases || []).map((r) => releaseView(r, today, { sightings: desk.sightings || null }));
  const read = desk.read || {};
  const mark = (m) => ({ ...m, ...readMark(read, desk.roster, m) });
  /* one log: when the sheet was read, its Updates tab and the connector are already merged there
     (hqModel -> team.live.feed), so a bot that still writes only the sheet is not shown as silent */
  const live = hq && hq.team && hq.team.live && hq.team.live.ready ? hq.team.live.feed : null;
  /* a sheet time that is already "YYYY-MM-DD HH:MM" stays; an ISO instant becomes São Paulo (18 Nov 2026:
     slicing an ISO string showed the wrong clock, and "Invalid Date" must never be a time) */
  const asSp = (v) => {
    const s = String(v || "");
    if (/^invalid date$/i.test(s.trim())) return "";
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) return s.slice(0, 16);
    const t = Date.parse(s);
    return Number.isFinite(t) ? spStamp(t) : s;
  };
  const updates = live ? live.map((u) => ({ sp: asSp(u.at), at: /^\d{4}-\d{2}-\d{2}T/.test(String(u.at || "")) ? u.at : u.at, bot: u.bot, status: u.status, message: u.message, link: u.link || "" })) : desk.updates;
  const everyone = workers(desk.roster, { hq, updates, messages: desk.messages, cards: desk.cards, seen: desk.seen, today, nowHM, now, releases: views, deskUpdates: desk.updates || [] });
  /* 25 Nov 2026: off-HQ bots (Ledger, Sheet) are not on Team, in the counts, the check or Search. my_day still
     finds them in allStaff (the connector asks for it). */
  const staff = everyone.filter((w) => !w.offHq);
  const lastSeen = Object.entries(desk.seen).filter(([n]) => n !== "Claude").sort((a, b) => (a[1].at < b[1].at ? 1 : -1))[0] || null;
  return {
    today, now: spStamp(now), staff, ...(o.all ? { allStaff: everyone } : {}),
    offHq: everyone.filter((w) => w.offHq).map((w) => w.name),
    updates: updates.slice(0, 60),
    messages: threads(desk.messages).slice(0, 80).map((t) => ({ ...mark(t), replies: t.replies.map(mark) })),
    answered: answeredByLuke(desk.messages, read, now),
    /* o.artworkUrl(id, link): the address of the release's cover copy (functions/staff.mjs, netlify/lib/artwork.mjs) */
    releases: releaseOrder(views).slice(0, 20).map(slimRelease).map((r) => (typeof o.artworkUrl === "function" && r.pack && r.pack.artwork ? { ...r, artworkUrl: o.artworkUrl(r.id, r.pack.artwork) } : r)), pitchSlots: pitchSlots(views, today), packFields: packFieldsOut(), releaseSteps: releaseStepsOut(),
    profiles: profilesView(desk.profiles || {}, desk.messages || []), /* L12 */
    sightings: sightingsView(desk.sightings || null, desk.releases || [], today, now),
    waiting: { luke: waitingOn(desk.messages, "Luke"), claude: waitingOn(desk.messages, "Claude"), bots: desk.messages.filter((m) => isOpen(m) && !PEOPLE.includes(m.to)).length },
    /* L5: RouteNote's inbox is not connected until Luke signs it in. */
    mail: routeNoteMailSource(),
    disputes: { items: (Array.isArray(desk.disputes) ? desk.disputes : []).slice(0, 80).map(caseOut) },
    /* 29 Nov 2026 (Songs): the open cases of each song, for the line on its card */
    disputesBySong: disputesBySong(desk.disputes, desk.releases),
    contentIdeas: contentIdeasView(desk.contentIdeas),
    connector: { botsOn: desk.config.botsOn, changedAt: desk.config.changedAt, lastUsed: lastSeen ? { bot: lastSeen[0], at: lastSeen[1].at, tool: lastSeen[1].tool } : null,
      connected: staff.filter((w) => w.connected).length, total: staff.length, claudeSeen: desk.seen.Claude ? desk.seen.Claude.at : null },
    report: freshReport(desk.messages.find((m) => m.from === "HQ" && m.kind === "report") || null, hq, spStamp(now)),
    names: botNames((desk.roster || []).filter((x) => !isOffHq(x))).concat(PEOPLE), /* 25 Nov 2026: not the off-HQ bots */
  };
}

/* ---------- the site's own check, three times a day (netlify/functions/staffcheck.mjs) ----------
   Facts only, no judgement: what a person would otherwise have to look up tab by tab. */
/* which of the three checks this is (09:35, 15:35, 21:35 São Paulo since 11 Nov 2026) */
export const dayPart = (now) => { const hm = spHM(now); return hm < "13:00" ? "morning" : hm < "19:00" ? "afternoon" : "evening"; };
export function checkReport({ desk, hq, hqState, now }) {
  const today = spDay(now), hm = spHM(now), part = dayPart(now);
  const b = board(desk, now, hq);
  const lines = [], problems = [];
  const say = (ok, text) => { (ok ? lines : problems).push(text); };
  /* 1. the bots */
  const withDuty = b.staff.filter((w) => w.duties.length);
  const d = hq && hq.team ? hq.team.duties : null;
  if (d && d.total) say(d.late === 0 && d.blocked === 0, `Duties: ${d.done} of ${d.total} done` + (d.late ? `, ${d.late} late` : "") + (d.blocked ? `, ${d.blocked} blocked` : ""));
  else if (hq) problems.push("Duties: the Tasks tab has no duty rows for today" + (dutyResetTime(desk.roster) ? ` (Nova resets them at ${dutyResetTime(desk.roster)})` : ""));
  else problems.push("Duties: not read (the team's sheet could not be read)");
  /* a bot whose duty times on the board match none of its card's times (batch 5: Webmaster showed as both
     09:10 and 09:20): named, so Nova or the card is put right. A second duty at another hour (Forge's
     evening cap check) is fine as long as one matches. */
  for (const w of withDuty) {
    const card = [w.time, ...(w.schedule || []).map((x) => x.time)].filter((t) => /^\d{2}:\d{2}$/.test(t || ""));
    const off = w.duties.filter((x) => x.due && card.length && !card.includes(x.due));
    if (off.length && off.length === w.duties.filter((x) => x.due).length && w.time) problems.push(`Times disagree: ${w.name}'s duty is due ${off.map((x) => x.due).join(", ")} on the board, ${w.time} on the team card`);
  }
  for (const w of withDuty) for (const x of w.duties) {
    if (x.status === "blocked") problems.push(`${w.name} is blocked: ${x.blocker || x.task}`);
    else if (x.late) problems.push(`${w.name} is late (due ${x.due}): ${x.task}`);
  }
  const silent = b.staff.filter((w) => !w.paused && w.time && hm > w.time && !w.updatesToday && !w.duties.some((x) => x.status === "done")).map((w) => w.name);
  if (silent.length) problems.push(`No word today from: ${silent.join(", ")}`);
  const never = b.staff.filter((w) => !w.connected).map((w) => w.name);
  if (never.length && never.length < b.staff.length) problems.push(`Never used the connector: ${never.join(", ")}`);
  if (never.length === b.staff.length) problems.push("No bot has used the connector yet");
  /* 2. money in: gone (24 Nov 2026, Luke: "fully remove the money section"). Ad spend is still checked below. */
  /* 3. messages waiting */
  const age = (m) => Math.floor((now - Date.parse(m.at)) / 3600000);
  if (b.waiting.luke.length) problems.push(`${b.waiting.luke.length} waiting on Luke (oldest ${age(b.waiting.luke[0])} h): "${b.waiting.luke[0].text.slice(0, 90)}"`);
  /* a question older than 3 days ages off the check; a day or two old is late, not still "waiting" */
  const stale = desk.messages.filter((m) => isOpen(m) && m.to !== "Luke" && age(m) >= 24 && age(m) < 72);
  for (const m of stale.slice(0, 5)) problems.push(`${m.to} is late answering ${m.from} (${age(m)} h): "${m.text.slice(0, 70)}"`);
  /* 4. the releases on the desk: late and blocked steps, and a pack field a step needs within 3 days */
  /* ONE line per release for its late steps (11 Nov 2026): four releases sent late made 31 lines and
     pushed the rest of the report past its cut */
  const sightings = desk.sightings || null;
  for (const v of (desk.releases || []).map((r) => releaseView(r, today, { sightings })).filter(releaseActive)) {
    for (const st of v.steps) if (st.status === "blocked" && !blockIsWait(st)) problems.push(`${v.title}: ${st.label} is blocked (${st.owner})` + (st.note ? `: ${st.note.replace(/\s+/g, " ").slice(0, 120)}` : ""));
    /* the warnings that say what lateness MEANS (V5): said instead of the plain late line for that step */
    const warn = warningsOf(v, sightings, today).filter((w) => ["today", "twice", "rejected", "pitch", "spotify", "date", "without", "split"].includes(w.kind));
    const said = new Set([...(warn.some((w) => w.kind === "pitch") ? ["pitch"] : []), ...(warn.some((w) => w.kind === "spotify") ? ["spotify"] : [])]);
    const late = v.steps.filter((st) => st.late && st.status !== "blocked" && !said.has(st.key));
    if (late.length === 1) problems.push(`${v.title}: ${late[0].label} is late (${late[0].owner}, due ${dayWords(late[0].due)})`);
    else if (late.length) problems.push(`${v.title}: ${late.length} steps late: ` + late.map((st) => `${st.key} (${st.owner}, due ${dayWords(st.due)})`).join(", "));
    for (const w of warn) problems.push(`${v.title}: ${w.text}`);
    if (viewDayCame(v)) continue; /* 29 Nov 2026: was `released`, which now means confirmed out */
    const soon = {};
    for (const m of v.missing) {
      const st = v.steps.find((x) => x.key === m.neededBy);
      if (st && !finished(st) && !st.waiting && st.dueIn <= 3) (soon[st.key] || (soon[st.key] = { st, fields: [] })).fields.push(m.short.toLowerCase());
    }
    const parts = Object.values(soon).map((g) => `${joinWords(g.fields)} still missing and ${g.st.label} is due ${dayWords(g.st.due)}`);
    if (parts.length) problems.push(`${v.title}: ${parts.join("; ")}`);
    else if (!v.counts.late && !v.counts.blocked && !warn.length) lines.push(`${v.title}: ${v.counts.done} of ${v.counts.total} steps done, out ${dayWords(v.date)}`);
  }
  /* what Spotify for Artists shows (V4): each song nobody put through the pipeline, and a report that is
     old (or was never made) while something is coming */
  const sv = sightingsView(sightings, desk.releases || [], today, now);
  for (const x of sv.items.filter((i) => i.state === "unknown")) problems.push(`'${x.title}' is upcoming in Spotify for Artists but not in the pipeline: Luke has to say what it is`);
  const coming = (desk.releases || []).some((r) => r.status === "scheduled" && !r.alreadyOut && isDay(r.date) && r.date > today) || sv.items.some((i) => i.date > today);
  if (coming && sv.never) problems.push("Atlas has not reported what is upcoming in Spotify for Artists yet");
  else if (coming && sv.stale) problems.push(`Atlas has not reported what is upcoming in Spotify for Artists since ${dayWords(sv.sp.slice(0, 10))} ${sv.sp.slice(11)}`);
  /* 5. the dashboard's own sources */
  if (hqState) {
    if (hqState.connected === false) problems.push("The HQ sheet is not connected");
    else if (hqState.error) problems.push("The HQ sheet can't be read: " + hqState.error);
    else if (hqState.readAt && now - Date.parse(hqState.readAt) > 30 * 60000) problems.push(`The HQ sheet was last read ${Math.round((now - Date.parse(hqState.readAt)) / 60000)} min ago`);
    for (const [tab, e] of Object.entries(hqState.sheetErrors || {})) problems.push(`Sheet tab ${tab} shows an error (${e.first})`);
    if (hqState.metaKey && hqState.metaKey.state && hqState.metaKey.state !== "ok") problems.push(hqState.metaKey.text || "The Meta key is not reading");
    const cap = hq && hq.money && hq.money.cap;
    if (cap) say(cap.status === "ok" || cap.status === LUKES_CALL, `Ad spend this month: ${cap.currency} ${cap.spent.toFixed(2)} of ${cap.amount}` + (cap.status === "ok" ? "" : cap.status === LUKES_CALL ? ` (${capCallLine(cap)}: report only)` : cap.status === "warn" ? " (past the 750 warning)" : " (at or past 900: every ad must be off)"));
    const next = hq && hq.next;
    /* a desk release's late steps are already listed above, so they are not said twice */
    if (next) say(!next.late, `Next release: ${next.song}, ${next.date} (${next.daysToGo} days)` + (next.late ? `, ${next.late} step${next.late === 1 ? "" : "s"} late` + (next.desk ? " (listed above)" : `: ${next.steps.filter((s) => s.late).map((s) => s.label + " (" + s.owner + ")").join("; ")}`) : ", nothing late"));
  }
  /* the report quotes cells from the sheet and lines from the bots: anything that looks like a
     password or an account number is left out here, so the report itself always goes through */
  const scrub = (list) => list.map((t) => (secretIn(t) ? "(one line left out: it looked like a password, a code or an account number)" : t));
  problems.splice(0, problems.length, ...scrub(problems)); lines.splice(0, lines.length, ...scrub(lines));
  const title = `HQ check, ${today} ${part}: ` + (problems.length ? `${problems.length} thing${problems.length === 1 ? "" : "s"} to look at` : "all running");
  return { title, problems, lines, text: reportText(title, problems, lines), part, day: today };
}
/* The message is at most 1500 characters, cut by WHOLE lines (11 Nov 2026): what doesn't fit is
   counted ("+N more on /hq"), never cut mid-word, and "Running:" keeps at least its first lines. */
export function reportText(title, problems, lines, max = 1500) {
  const one = (t) => "- " + (t.length > 300 ? t.slice(0, 299) + "…" : t);
  const build = (np, nl) => [title, ...(problems.length ? ["", "Needs a look:", ...problems.slice(0, np).map(one), ...(np < problems.length ? [`- +${problems.length - np} more on /hq`] : [])] : []),
    "", "Running:", ...lines.slice(0, nl).map(one), ...(nl < lines.length ? [`- +${lines.length - nl} more on /hq`] : [])].join("\n");
  let np = problems.length, nl = lines.length;
  while (build(np, nl).length > max && nl > 2) nl--;
  while (build(np, nl).length > max && np > 0) np--;
  while (build(np, nl).length > max && nl > 0) nl--;
  const out = build(np, nl);
  return out.length > max ? out.slice(0, out.lastIndexOf("\n", max)) : out;
}
