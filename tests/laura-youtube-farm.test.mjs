// 19 Dec 2026: Publishing is through the paired API. Remove Grok check-ins, notes and attribution from the UI, preserve receipts and the legacy data tests.
/* 8 Dec 2026 (Luke): "youtube follows the farm": each niche's YouTube channel posts exactly the edits its TikTok and
   Instagram post, the same day, after them; no "Videos a day" any more; Laura checks HQ 12 times a day; never more than
   3 posts a day on any account; her light, her health checks, her activity, the YouTube rows on the schedule, her notes
   for the day and a notification for each upload and each completed edit. One test (or more) per numbered item of the
   brief. Every page, handle and edit here is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto, generateKeyPairSync } from "node:crypto";
import vm from "node:vm";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import * as S from "../netlify/lib/staff.mjs";
import * as P from "../netlify/lib/push.mjs";
import { TOOLS, toolsFor, instructionsFor, callTool } from "../netlify/lib/staff-tools.mjs";
import { DEFAULT_ROSTER } from "../netlify/lib/staff.mjs";
import { needsCount } from "../netlify/lib/action-cards.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as LA from "../netlify/lib/laura.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as FV from "../netlify/lib/farmview.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import { makeSession } from "../netlify/lib/session.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-08T12:00:00Z");   /* 12:00 in Ireland */
const H = 3600000, MIN = 60000;
const SECRET = "made-up-admin-key-for-tests";
const NICHE = { id: "pgniche0001", family: "movie", styles: ["movie"], name: "Made Up Niche", tiktok: "made_up_tt", instagram: "made_up_ig", youtube: "made-up-yt", warming: [], runBy: "Luke", retired: false,
  access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "made-up-yt" } } };
const ed = (n) => "touchme__movie-dialogue__f" + n;
const rec = (name, state, o = {}) => ({ name, state, size: 6, chunks: 1, sha256: "a".repeat(64), song: "touchme", style: "movie-dialogue", film: "a-made-up-film-2004", line: "A Made Up Film (2004) · Heartbreak", presetId: null, readyAt: NOW - 10 * H, fileName: "VID_20261207_100000.mp4", ...o });

/* the farm took n edits for the niche; for each, farm posts on TikTok and Instagram with the given status */
async function farmNiche(n, status = "posted", o = {}) {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, [o.page || NICHE]);
  await s.setJSON(B.PRESETS_KEY, []);
  const items = [];
  for (let i = 1; i <= n; i++) {
    const at = NOW - (4 + i) * H;
    await s.setJSON("post/" + ed(i) + ".json", rec(ed(i), "taken", { taken: { page: NICHE.id, pageName: NICHE.name, family: "movie", by: "Farm", at, platforms: ["tiktok", "instagram", "youtube"] } }));
    for (const pl of ["tiktok", "instagram"]) {
      const st = typeof status === "function" ? status(i, pl) : status;
      items.push({ id: "fp" + i + pl, edit: ed(i), page: NICHE.id, account: pl + ":" + NICHE[pl === "tiktok" ? "tiktok" : "instagram"], platform: pl, kind: "post", status: st, at: NOW - (3 + i) * H + (pl === "instagram" ? 20 * MIN : 0),
        ...(st === "posted" ? { ranAt: NOW - (3 + i) * H + (pl === "instagram" ? 20 * MIN : 0), postUrl: "https://www.tiktok.com/@made_up_tt/video/" + i } : {}) });
    }
  }
  await s.setJSON(F.POSTS, { items });
  return s;
}
const queue = (s, now = NOW) => U.uploadQueue(s, now, { bot: "Laura", secret: SECRET, titles: { touchme: "Touch Me" } });
/* 10 Dec 2026 (Luke approved: HQ pushes Laura): an edit is in her list only once HQ's release time for it has passed.
   HQ's job ran at 09:00 Irish time: the ready edits were released at 09:00, 09:10 and 09:20 (10 minutes apart). */
const release = (s, at = NOW - 3 * H) => U.releaseTick(s, memoryDesk(), at, { rand: () => 0.5 });

/* ---------- 1. YouTube follows the farm; at most 3 a day on every account ---------- */
test("1. YouTube follows the farm: Laura's list is the edits the niche's TikTok and Instagram posted, each 'now' once both are up, never by a count from the bank", async () => {
  const s = await farmNiche(2, (i, pl) => (i === 2 && pl === "instagram" ? "scheduled" : "posted"));
  await s.setJSON("post/touchme__movie-dialogue__bank1.json", rec("touchme__movie-dialogue__bank1", "ready"));
  /* 10 Dec 2026: before HQ releases it, nothing shows; the edit Instagram doesn't have up yet is never released
     (it was listed as "wait"; now it is counted in coming_up and pushed when its turn comes) */
  assert.deepEqual((await queue(s, NOW - 3 * H)).groups[0].waiting_for_you, []);
  await release(s);
  const q = await queue(s);
  const g = q.groups.find((x) => x.page === NICHE.id);
  assert.equal(g.follows, "@made_up_tt (TikTok) and @made_up_ig (Instagram)");
  assert.deepEqual(g.waiting_for_you.map((w) => [w.edit, w.upload]), [[ed(1), "now"]]);
  assert.match(g.waiting_for_you[0].youtube_after, /TikTok and Instagram are up: upload it now/);
  assert.equal(g.waiting_for_you[0].released, "09:00");
  assert.match(g.coming_up, /^1 more for this channel: HQ pushes you each one when it is due/);
  assert.ok(!g.waiting_for_you.some((w) => /bank1/.test(w.edit)), "nothing is picked from the bank");
  for (const k of ["posts_a_day", "open_slots", "approved_in_bank", "next_in_bank", "slots_ireland"]) assert.equal(g[k], undefined, k);
  assert.equal(q.not_enough, undefined);
});

test("1. never more than 3 a day on YouTube: the fourth ready edit says tomorrow; the server refuses a fourth upload the same day", async () => {
  const s = await farmNiche(4);
  /* 10 Dec 2026: HQ releases at most 3 a day per channel: the fourth is planned for tomorrow morning, so it isn't in
     her list today (it used to show as "tomorrow"); coming_up says when it comes */
  await release(s);
  const q = await queue(s);
  assert.deepEqual(q.groups[0].waiting_for_you.map((w) => w.upload), ["now", "now", "now"]);
  assert.match(q.groups[0].coming_up, /^1 more for this channel: .*\(the next at 08:\d\d on .+ Irish time\)/);
  for (const i of [1, 2, 3]) await U.uploadDone(s, NOW + i * MIN, { bot: "Laura", edit: ed(i), url: "https://www.youtube.com/shorts/madeUp0000" + i });
  await assert.rejects(U.uploadDone(s, NOW + 5 * MIN, { bot: "Laura", edit: ed(4), url: "https://www.youtube.com/shorts/madeUp00004" }), (e) => e.code === "day_full");
  const g = (await queue(s, NOW + 6 * MIN)).groups[0];
  assert.deepEqual(g.today, { uploaded: 3, of: g.today.of, max: 3, left: 0 });
  assert.deepEqual(g.waiting_for_you.map((w) => w.upload), []);
  assert.match(g.coming_up, /^1 more/);
  /* followOrder still says tomorrow when a channel's 3 are up (an edit released late in the day) */
  assert.deepEqual(U.followOrder([{ rec: { name: "x", taken: { at: 1 } }, turn: { ready: true } }], 3).map((w) => w.upload), ["tomorrow"]);
  assert.ok(U.followOrder([], 0).length === 0 && U.DAY_MAX === 3);
});

test("1. the farm never posts more than 3 a day on TikTok or Instagram either: the settings cap at 3 and the page offers 0 to 3", () => {
  assert.equal(F.DAY_MAX, 3);
  const src = read("netlify/lib/farm.mjs");
  assert.match(src, /if \(n >= DAY_MAX\) fail\(/, "Post now refuses a fourth");
  assert.match(src, /return Math\.min\(DAY_MAX, p\.maxPerDay,/);
  const js = read("js/hq-edits.js");
  /* 11 Dec 2026 (one "N posts every X days" control; intended change): the page offers 1 to 3 posts (it was the per-day selects 0 to 3) */
  assert.match(js, /paceSel\("posts", pc\.posts, 1, 3\)/);
  assert.match(src, /export const POSTS_MAX = DAY_MAX;/);
});

test("1. no 'Videos a day' or 'not set' anywhere: Accounts, Home's needs, Laura's queue, Social Farm", async () => {
  const js = read("js/hq-edits.js");
  assert.doesNotMatch(js, /Posts a day not set|data-acset="perDay"|data-acadd="perDay"|set how many videos a day Laura posts|not enough " \+/);
  const up = read("netlify/lib/uploads.mjs");
  assert.doesNotMatch(up, /notSet|not_enough|Posts a day is not set/);
  const fv = read("netlify/lib/farmview.mjs");
  assert.doesNotMatch(fv, /posts_a_day|notSet|approved_vs_needed/);
  const s = await farmNiche(1);
  const a = await U.accountsNow(s, NOW);
  assert.doesNotMatch(JSON.stringify(a), /not set/i);
  assert.ok(FV.farmView);
});

/* ---------- 2. (10 Dec 2026, Luke approved) no checks on a timer: HQ pushes her; it was 12 checks a day ---------- */
test("2. Laura doesn't check HQ on a timer: HQ pushes each video when it is due; no instruction says 12 times a day", () => {
  assert.equal(U.CHECKS_PER_DAY, undefined); assert.equal(U.CHECK_TIMES, undefined);
  const laura = instructionsFor("Laura", DEFAULT_ROSTER);
  assert.doesNotMatch(laura, /12 times a day|4 times a day|four times a day|check_times_ireland/);
  assert.match(laura, /HQ pushes you/);
  assert.match(U.FOLLOW_HOW_TEXT, /Don't check HQ on a timer/); assert.match(U.FOLLOW_HOW_TEXT, /Desk push, kind upload/);
  assert.match(U.FOLLOW_HOW_TEXT, /08:00 and 23:30 Irish time, at least 10 minutes apart/);
  assert.match(U.FOLLOW_HOW_TEXT, /as soon as TikTok and Instagram both have it up/);
  const qt = TOOLS.find((t) => t.name === "upload_queue");
  assert.doesNotMatch(qt.description, /12 times a day|check_times_ireland/); assert.match(qt.description, /when HQ pushes you/);
  assert.ok(qt.inputSchema.properties.push, "upload_queue takes the push's id");
});

/* ---------- 3. the light on the YouTube account ---------- */
/* 10 Dec 2026 (Luke approved): the light follows her uploads and the pushes she answers, never how often she checks
   (it was amber 2 hours after her last check) */
test("3. the light: green 'Laura is on it' with access however long since she looked; amber for an unanswered push, red after two; red when access is lost", () => {
  assert.deepEqual(LA.lauraLight(NICHE, NOW - 30 * MIN, NOW), { tone: "ok", state: "on", text: "Laura is on it", at: NOW - 30 * MIN });
  assert.equal(LA.lauraLight(NICHE, NOW - 30 * H, NOW).tone, "ok", "a quiet day is not a problem");
  assert.equal(LA.lauraLight(NICHE, 0, NOW).tone, "ok");
  const late = LA.lauraLight(NICHE, { lastAt: 0, late: NOW - 40 * MIN }, NOW);
  assert.equal(late.tone, "warn"); assert.equal(late.text, "Laura hasn't answered HQ's push from 11:20");
  const red = LA.lauraLight(NICHE, { lastAt: 0, late: 0, red: NOW - 70 * MIN }, NOW);
  assert.equal(red.tone, "bad"); assert.equal(red.text, "Laura hasn't uploaded after two pushes from HQ (first 10:50)");
  const lost = LA.lauraLight({ ...NICHE, access: { youtube: { state: "lost", by: "Laura", at: 1, handle: "made-up-yt", note: "signed out" } } }, NOW - 10 * MIN, NOW);
  assert.equal(lost.tone, "bad"); assert.match(lost.text, /^Laura lost access to this channel: signed out/);
});

/* ---------- 4. youtube_health ---------- */
test("4. youtube_health: Laura records what Studio shows; a warning or problem needs a note; it shows on the channel's page", async () => {
  const s = await farmNiche(0);
  const desk = memoryDesk();
  const call = (args) => callTool(TOOLS.find((t) => t.name === "youtube_health"), args, { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => s, linkSecret: SECRET });
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, state: "great" }), /state: ok .*warning .*problem/);
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, state: "warning" }), /note: one line/);
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, state: "ok", subscribers: "1.2K" }), /a whole number/);
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, state: "ok", note: "my password is hunter2" }), /password/);
  const r = await call({ bot: "Laura", page: "@made-up-yt", state: "ok", subscribers: "1,240", views_48h: 5300 });
  assert.equal(r.saved, true); assert.equal(r.subscribers, 1240); assert.equal(r.views_48h, 5300);
  const tool = TOOLS.find((t) => t.name === "youtube_health");
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ["bot", "note", "page", "state", "subscribers", "views_48h"]);
  assert.ok(toolsFor("Laura", DEFAULT_ROSTER).some((t) => t.name === "youtube_health"));
  assert.ok(!toolsFor("Kevin", DEFAULT_ROSTER).some((t) => t.name === "youtube_health"));
  const v = await U.youtubeView(s, NOW + MIN);
  const ch = v.channels.find((c) => c.page === NICHE.id);
  assert.equal(ch.health.state, "ok"); assert.equal(ch.health.subscribers, 1240);
  assert.ok(v.activity.some((x) => x.kind === "yt_health" && /Healthy · 1240 subscribers · 5300 views in 48 h/.test(x.text)));
});

/* ---------- 5. her activity ---------- */
test("5. activity: 'Picked up' once per edit, 'Uploaded to YouTube' with the link, 'Completed: all three posted', issues; all in youtube.activity", async () => {
  const s = await farmNiche(1);
  await release(s); /* 10 Dec 2026: released first (HQ pushes her) */
  await queue(s); await queue(s, NOW + 20 * MIN);
  const up = await U.uploadDone(s, NOW + 30 * MIN, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/madeUp00001" });
  const done = await U.postComplete(s, NOW + 40 * MIN, { bot: "Laura", edit: ed(1), titles: { touchme: "Touch Me" } });
  await U.reportIssue(s, NOW + 50 * MIN, { bot: "Laura", page: NICHE.id, type: "rate_limited", note: "too many uploads for a moment" });
  const v = await U.youtubeView(s, NOW + H);
  const kinds = v.activity.map((x) => x.kind);
  assert.equal(kinds.filter((k) => k === "yt_pickup").length, 1, "picked up once, not on every check");
  const upRow = v.activity.find((x) => x.kind === "yt_upload");
  assert.equal(upRow.url, "https://www.youtube.com/shorts/madeUp00001"); assert.equal(upRow.account, "youtube:made-up-yt");
  assert.match(v.activity.find((x) => x.kind === "yt_pickup").text, /^Picked up .+ from HQ$/);
  assert.match(v.activity.find((x) => x.kind === "yt_complete").text, /^Completed: all three posted/);
  assert.ok(kinds.includes("yt_issue"));
  assert.match(up.notify.text, /^YouTube: .+ uploaded on @made-up-yt$/);
  assert.match(done.notify.text, /^All three posted: /);
});

/* ---------- 6. the schedule and schedule_note ---------- */
test("6. the schedule: YouTube on the same day as the farm's posts, after them; 'Uploaded HH:MM by Laura' with the link; over 3 a day goes to the next day", async () => {
  const s = await farmNiche(4, (i, pl) => (i === 4 ? "scheduled" : "posted"));
  await U.uploadDone(s, NOW + MIN, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/madeUp00001" });
  const v = await U.youtubeView(s, NOW + 2 * MIN);
  const row = (n) => v.rows.find((r) => r.edit === ed(n));
  assert.equal(row(1).status, "posted"); assert.equal(row(1).yt.text, "Uploaded 12:01 by Laura"); assert.equal(row(1).yt.url, "https://www.youtube.com/shorts/madeUp00001");
  assert.equal(row(3).status, "scheduled"); assert.equal(row(3).yt.text, "YouTube: Laura posts it after TikTok and Instagram");
  assert.equal(row(3).day, "2026-12-08", "the same day as the farm posted it");
  assert.ok(row(3).at >= Math.max(...row(3).after.map((a) => a.at)), "after TikTok and Instagram");
  assert.deepEqual(row(3).after.map((a) => a.platform), ["tiktok", "instagram"]);
  assert.ok(row(2).yt.over, "the latest of the day is the fourth: the uploaded one counts first");
  assert.equal(row(1).kind, "youtube"); assert.equal(row(1).account, "youtube:made-up-yt");
  /* 4 on one day: the fourth says it goes the next day */
  assert.equal(v.rows.filter((r) => r.day === "2026-12-08").length, 4);
  assert.ok(v.rows.some((r) => r.yt.over && /YouTube takes 3 a day: Laura posts it the next day/.test(r.yt.text)));
});

test("6. schedule_note: Laura writes what she did on a day; refused without a note, out of range or with a secret; shown in youtube.notes", async () => {
  const s = await farmNiche(1);
  const desk = memoryDesk();
  const call = (args) => callTool(TOOLS.find((t) => t.name === "schedule_note"), args, { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => s, linkSecret: SECRET });
  await assert.rejects(call({ bot: "Laura", note: "" }), /note: one or two lines/);
  await assert.rejects(call({ bot: "Laura", day: "2026-11-01", note: "x" }), /within the last 7 days/);
  await assert.rejects(call({ bot: "Laura", day: "8 Dec", note: "x" }), /YYYY-MM-DD/);
  await assert.rejects(call({ bot: "Kevin", note: "x" }), /Only Laura records/);
  await assert.rejects(call({ bot: "Laura", note: "my password is hunter2" }), /password/);
  const r = await call({ bot: "Laura", page: NICHE.id, edit: ed(1), note: "Uploaded Touch Me to @made-up-yt at 12:05, public now" });
  assert.equal(r.saved, true); assert.equal(r.day, "2026-12-08");
  const v = await U.youtubeView(s, NOW + MIN);
  assert.equal(v.notes[0].note, "Uploaded Touch Me to @made-up-yt at 12:05, public now");
  assert.equal(v.notes[0].account, "youtube:made-up-yt");
  assert.ok(v.activity.some((x) => x.kind === "yt_note"));
});

/* ---------- 7. notifications ---------- */
test("7. an upload and a completed edit each become one notification (Needs you, information only) and one push, once per key", async () => {
  const s = await farmNiche(1);
  const desk = memoryDesk();
  const ctx = { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => s, linkSecret: SECRET };
  await callTool(TOOLS.find((t) => t.name === "upload_done"), { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/madeUp00001" }, ctx);
  await callTool(TOOLS.find((t) => t.name === "post_complete"), { bot: "Laura", edit: ed(1) }, { ...ctx, now: NOW + MIN });
  const d = await S.loadDesk(desk, NOW + 2 * MIN);
  const w = S.waitingOnLuke(d, S.spDay(NOW), NOW + 2 * MIN).filter((x) => x.kind === "laura");
  assert.equal(w.length, 2);
  assert.match(w[0].text, /^YouTube: .+ uploaded on @made-up-yt$/); assert.match(w[1].text, /^All three posted: /);
  assert.equal(w[0].key, "ly:up:" + ed(1) + ":" + NICHE.id);
  assert.ok(w.every((x) => S.needGroup(x) === "note"), "never a question");
  const cards = needsCount(d, S.spDay(NOW), NOW + 2 * MIN).items.filter((x) => x.kind === "laura");
  assert.ok(cards.every((c) => c.type === "note" && !c.yes && !c.reply));
  /* the same again is not a second notification */
  assert.equal(await LA.addNews(desk, NOW + 3 * MIN, { key: "up:" + ed(1) + ":" + NICHE.id, text: "again" }), false);
  /* gone after 48 hours */
  assert.equal(S.waitingOnLuke(d, S.spDay(NOW), NOW + 49 * H).filter((x) => x.kind === "laura").length, 0);
  /* the push sweep: each key once */
  const tok = "cd".repeat(32), sent = [];
  await desk.setJSON("push/key.json", { keyB64: generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"), keyId: "ABCDE12345", teamId: "TEAM123456" });
  await P.registerDevice(desk, NOW, { token: tok, platform: "ios", env: "sandbox", app: "com.badscandal.hq", tz: "Europe/Dublin" });
  const send = async (dev, payload) => { sent.push(payload); return { status: 200 }; };
  await P.sweep(desk, NOW + 2 * MIN, { desk: () => S.loadDesk(desk, NOW + 2 * MIN), env: () => "", send });
  assert.equal(sent.length, 1); assert.match(sent[0].aps.alert.body, /New: 2 notifications|YouTube:|All three posted/);
  await P.sweep(desk, NOW + 20 * MIN, { desk: () => S.loadDesk(desk, NOW + 20 * MIN), env: () => "", send });
  assert.equal(sent.length, 1, "nothing new, no second buzz");
  assert.match(read("netlify/functions/staff.mjs"), /upload_done|post_complete/);
});

/* ---------- 8. what the bots read ---------- */
test("8. Laura's lines and upload_queue's how: 12 checks, follow the farm, max 3 a day, youtube_health, schedule_note after each upload, post_complete when all green", async () => {
  const laura = instructionsFor("Laura", DEFAULT_ROSTER);
  /* 10 Dec 2026: "HQ pushes you" replaced "12 times a day" */
  for (const re of [/HQ pushes you/, /YouTube follows the farm/, /never more than 3/i, /youtube_health/, /schedule_note/, /post_complete only when every light is green/, /Irish time/]) assert.match(laura, re);
  assert.match(laura, /upload_take is gone/);
  const s = await farmNiche(1);
  const q = await queue(s);
  for (const re of [/HQ pushes you/, /YouTube follows the farm/, /Never more than 3 uploads a day/, /youtube_health/, /schedule_note for today/, /post_complete/, /no_channel/]) assert.match(q.how, re);
  assert.match(TOOLS.find((t) => t.name === "upload_done").description, /schedule_note/);
  assert.ok(!TOOLS.some((t) => t.name === "upload_take"));
  assert.equal(TOOLS.length, 55); /* 9 Dec 2026: + log_youtube_stats */
});

/* ---------- the page ---------- */
function page({ sample = false } = {}) {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me: null, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => Promise.resolve({ ok: true, json: async () => ({}) }), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state() };
}
function samplePage() {
  const now = Date.now(), { H: E, st } = page({ sample: true });
  st.setup = { pages: Sample.sampleSetup().pages, families: [{ key: "movie", label: "Movie edits" }], uploads: null };
  st.farm = { ...F.sample(now), youtube: U.sampleYoutube(now) };
  return { E, st, now };
}

test("3. Historic rows cannot confirm a channel pairing. Keep health, lost access and the no-manual-post controls.", () => {
  const { E, st } = samplePage();
  const rows = E.accountRows(st.setup.pages, st.farm, null, []);
  const yt = (h) => rows.find((r) => r.id === "youtube:" + h);
  assert.deepEqual([yt("example_page").tone, yt("example_page").pill], ["warn", "Check channel"]);
  assert.deepEqual([yt("example_page_three").tone,yt("example_page_three").pill], ["warn","Check channel"]);
  assert.deepEqual([yt("example_page_four").tone,yt("example_page_four").pill], ["bad","Check access"]);
  st.facc = "youtube:example_page"; st.acTab = "overview";
  const html = E.accountPageHtml(null);
  assert.match(html, /<h2 class="t-lbl">YouTube<\/h2><p>Pair the channel to enable public Shorts after TikTok/);
  assert.doesNotMatch(html, /Laura|pushes her|API connected|Verified working/);
  assert.match(html, /Channel health[\s\S]*Healthy[\s\S]*1\.2K subscribers · 5\.3K views in 48 h/);
  assert.doesNotMatch(html, /run by|id="acRec"|data-achealth|data-acrecpost|Recorded by hand/);
  assert.doesNotMatch(html, /data-studioroute="return"|data-ytpost/);
  st.facc = "youtube:example_page_three";
  assert.match(E.accountPageHtml(null), /Something to watch[\s\S]*One Short is limited for a reused clip/);
});

test("5. the YouTube account's Activity tab and the all-accounts feed keep uploads and issues without dispatch activity", () => {
  const { E, st } = samplePage();
  st.facc = "youtube:example_page"; st.acTab = "activity";
  const act = E.accountPageHtml(null);
  assert.match(act, /Recent uploads and channel checks/);
  assert.doesNotMatch(act, /Picked up from HQ|\bLaura\b/); assert.match(act, /<b>Uploaded to YouTube<\/b>/); assert.match(act, /<b>Completed<\/b>/);
  assert.match(act, /href="https:\/\/www\.youtube\.com\/shorts\/sample0"[^>]*>Open ›/);
  assert.doesNotMatch(act, /example_page_four/, "only this channel's");
  st.facc = ""; st.sub = "farm"; st.fview = "activity";
  const all = E.farmBodyHtml();
  assert.match(all,/Phone activity and YouTube publishing history/);
  {
    assert.match(all, /Lost access: The channel asks for a new sign-in\./);
    assert.match(all, /option value="youtube:example_page">@example_page \(YouTube\)/);
  }
  assert.match(read("js/hq-edits.js"), /\(f\.activity \|\| \[\]\)\.concat\(ytActs\(\)\)/);
});

test("6. the Schedule: YouTube rows on the farm's days with no buttons; the Day view says what was done that day, with Laura's notes", () => {
  const { E, st, now } = samplePage();
  st.sub = "sched"; st.fsView = "list"; st.fsTab = "scheduled";
  const list = E.farmBodyHtml();
  assert.match(list, /<li class="fmsrow fmyt s-scheduled[^"]*"><div class="fmsrh"><time>\d\d:\d\d<\/time> <b>YouTube<\/b> · @example_page \(YouTube\) <span class="fmpill ">After TikTok and Instagram<\/span>/);
  assert.match(list, /Awaiting YouTube confirmation/);
  assert.doesNotMatch(list,/Laura|Grok/);
  const yRows = list.split('class="fmsrow fmyt').slice(1).map((x) => x.split("</li>")[0]);
  assert.ok(yRows.length && yRows.every((x) => !/<button/.test(x)), "YouTube rows have no buttons");
  st.fsTab = "posted";
  assert.match(E.farmBodyHtml(), /Uploaded \d\d:\d\d/);
  assert.doesNotMatch(E.farmBodyHtml(),/Laura|Grok/);
  /* the day Laura uploaded sample-edit-0 */
  const day = st.farm.youtube.notes[0].day;
  st.fsView = "day"; st.fsDay = day;
  const dv = E.farmBodyHtml();
  assert.match(dv, /<h3 class="fmday">Done this day<\/h3>/);
  assert.doesNotMatch(dv, /Note from Laura|Instagram had it up first|Laura/);
  assert.match(dv, /<b>Uploaded to YouTube<\/b>[^<]*<a class="fm-text" href="https:\/\/www\.youtube\.com\/shorts\/sample0"/);
  st.fsView = "week";
  assert.doesNotMatch(E.farmBodyHtml(), /Laura|Channel notes ›/);
  st.fsView = "month";
  assert.doesNotMatch(E.farmBodyHtml(), /class="fmmnote"|Laura/);
  assert.ok(now);
});

/* ---------- 9. ?sample=1 ---------- */
test("9. ?sample=1: farm/overview carries Laura's side (green, amber and red channels, health, rows, notes, activity); nothing saved", async () => {
  const env = (k) => ({ ADMIN_KEY: SECRET })[k];
  const req = new Request("https://badscandal.com/api/edits/farm/overview?sample=1", { headers: { cookie: "__Host-bs_admin=" + (await makeSession(SECRET, NOW)) } });
  const res = await handleEdits(req, { env, prod: false, store: () => memoryDesk(), auth: () => memoryDesk(), now: () => NOW });
  assert.equal(res.status, 200);
  const j = await res.json();
  const y = j.youtube;
  assert.equal(y.sample, true); assert.equal(y.checksADay, undefined); assert.equal(y.pushWindow, "08:00 to 23:30"); assert.equal(y.pushGapMinutes, 10); /* 11 Dec 2026: 10 minutes (was 30) */ assert.equal(y.max, 3); /* 10 Dec 2026: was checksADay 12 */
  assert.deepEqual(y.channels.map((c) => c.light.tone), ["ok", "warn", "bad"]);
  assert.ok(y.channels.some((c) => c.health && c.health.state === "warning"));
  assert.ok(y.rows.some((r) => r.status === "posted" && r.yt.url) && y.rows.some((r) => r.status === "scheduled"));
  assert.ok(y.notes.length >= 1);
  for (const k of ["yt_pickup", "yt_upload", "yt_complete", "yt_issue", "yt_health"]) assert.ok(y.activity.some((x) => x.kind === k), k);
  assert.doesNotMatch(JSON.stringify(y), /@gmail|password|\d{4}-\d{4}-\d{4}/);
});

/* 9 Dec 2026 (Luke): "if its 2 uploads it should be 2 of 2 or 0 of 2 shes following the edits" */
test("YouTube's day count follows the farm: the niche's edits on TikTok and Instagram that day", async () => {
  const U = await import("../netlify/lib/uploads.mjs");
  const page = { id: "pg1", tiktok: "made_up_tt", instagram: "made_up_ig" };
  const at = Date.parse("2026-12-09T12:00:00Z");
  const posts = [
    { account: "tiktok:made_up_tt", edit: "a", status: "posted", at }, { account: "instagram:made_up_ig", edit: "a", status: "scheduled", at: at + 3600000 },
    { account: "tiktok:made_up_tt", edit: "b", status: "scheduled", at: at + 7200000 },
    { account: "tiktok:made_up_tt", edit: "c", status: "cancelled", at }, { account: "tiktok:other", edit: "d", status: "posted", at },
    { account: "tiktok:made_up_tt", edit: "e", status: "scheduled", at: at + 86400000 },
  ];
  assert.equal(U.farmToday(posts, page, "2026-12-09"), 2, "a and b; never the cancelled one, another niche's or tomorrow's");
  assert.equal(U.farmToday([], page, "2026-12-09"), 0);
  const js = (await import("node:fs")).readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /esc\(c\.today \|\| 0\) \+ ' uploaded today'/);
  assert.doesNotMatch(js, /esc\(c\.expected\)/, "never present a predicted count as public evidence");
  assert.doesNotMatch(js, /" of " \+ esc\(c\.max \|\| 3\)/);
});

test("the Studio account row, overview and lights agree on confirmed publication and on failure",()=>{
 const { E, st, now }=samplePage();
 const c=st.farm.youtube.channels.find(c=>c.id==="youtube:example_page");
 c.studio={paused:false}; c.api="ready";
 c.light={tone:"ok",state:"verified",text:"Verified working",reason:"Public Short confirmed",videoId:"abcdefghijk",verifiedAt:now,checkedAt:now};
 const row=()=>E.accountRows(st.setup.pages,st.farm,null,[]).find(r=>r.id===c.id);
 assert.deepEqual([row().runner,row().pill,row().tone],["Mac mini · YouTube API","Verified working","ok"]);
 st.facc=c.id; st.acTab="overview";
 const html=E.accountPageHtml(null);
 assert.match(html,/Verified working/);
 assert.match(html,/youtube.com\/shorts\/abcdefghijk/);
 assert.doesNotMatch(html,/Laura is on it|remain with Laura/);
 c.api="check"; assert.equal(row().pill,"Check API access");assert.equal(row().tone,"warn");
 c.api="ready";
 c.light={tone:"warn",state:"late",text:"Upload overdue",reason:"Check Studio"};
 assert.deepEqual([row().tone,row().pill],["warn","Upload overdue"]);
 c.light={tone:"bad",state:"access",text:"Check access",reason:"Confirm the account"};
 assert.equal(row().tone,"bad");
});

test("the YouTube calendar exposes only recorded public evidence, including stale scheduled and unavailable links", () => {
  const now = Date.parse("2026-12-17T10:00:00Z");
  const pages = [{ id: "page", youtube: "example" }];
  const upload = { page: "page", platform: "youtube", edit: "clip", result: "uploaded", at: now - 3600000,
    url: "https://www.youtube.com/shorts/example", state: "live", linkCheck: "ok" };
  const read = patch => U.youtubeRows({ pages, farmPosts: [], uploads: [{ ...upload, ...patch }], now })[0].yt.publicCheck;
  assert.equal(read({}), "confirmed");
  assert.equal(read({ linkCheck: "not_found" }), "unavailable");
  assert.equal(read({ linkCheck: "unchecked" }), "unchecked");
  assert.equal(read({ url: "" }), "unchecked");
  assert.equal(read({ state: "scheduled", goesLive: "2026-12-17T09:30:00Z", linkCheck: "private" }), "scheduled");
});
