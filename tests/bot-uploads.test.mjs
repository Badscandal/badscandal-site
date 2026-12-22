// 19 Dec 2026: Keep the missing-channel gate and lost-access warning without the retired check-in or byline.
/* 7 Dec 2026 (bot uploads, netlify/lib/uploads.mjs). Luke: "youtube will be fully handled by one grok bot ... once we
   approve a video ... they are to then upload that video as a youtube short through youtube studio with a custom caption
   ... the bot must confirm they've uploaded it", "the bots will upload from their own computer they need to be able to
   download it themselves", "a posting frequency option in the accounts section", "a message will appear above that
   genre if we havent approved enough", "laura youtube bot to check that HQ section 4 times per day", and TikTok and
   Instagram built the same way but not switched on. Every page, handle and edit here is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { DEFAULT_ROSTER, spDay } from "../netlify/lib/staff.mjs";
import { TOOLS, toolsFor, instructionsFor, callTool } from "../netlify/lib/staff-tools.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T12:00:00Z");   /* 12:00 in Ireland (8 Dec 2026: Laura runs on Irish time) */
const H = 3600000;
const SECRET = "made-up-admin-key-for-tests";
const YT = { id: "pgyt000001", family: "movie", styles: ["movie"], name: "Sample Movie Page", tiktok: "example_page", instagram: "", youtube: "example-page", warming: [], runBy: "Luke", freq: { youtube: 2 }, retired: false, access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "example-page" } } };
const WARM = { id: "pgwarm0001", family: "stock", styles: ["stock"], name: "Sample Warm Page", tiktok: "", instagram: "", youtube: "example-warm", warming: ["youtube"], runBy: "", freq: { youtube: 3 }, retired: false, access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "example-warm" } } };
const ed = (n) => "touchme__movie-dialogue__u" + n;
const rec = (name, state, o = {}) => ({ name, state, size: 6, chunks: 1, sha256: "a".repeat(64), song: "touchme", style: "movie-dialogue", film: "a-made-up-film-2004", line: "A Made Up Film (2004) · Heartbreak", presetId: null, readyAt: NOW - 10 * H, fileName: "VID_20261207_100000.mp4", ...o });

async function seed() {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, [YT, WARM]);
  await s.setJSON(B.PRESETS_KEY, []);
  /* one taken by Lilian for the page (waiting for YouTube), two approved in the bank */
  const at = NOW - 3 * H;
  await s.setJSON("post/" + ed(1) + ".json", rec(ed(1), "taken", { taken: { page: YT.id, pageName: YT.name, family: "movie", by: "Lilian", at, platforms: ["tiktok", "youtube"] } }));
  await s.setJSON(B.takenKey(new Date(at).toISOString().slice(0, 7)), [{ edit: ed(1), page: YT.id, pageName: YT.name, family: "movie", by: "Lilian", at, platforms: ["tiktok", "youtube"], back: null }]);
  await s.setJSON("post/" + ed(2) + ".json", rec(ed(2), "ready", { readyAt: NOW - 8 * H }));
  await s.setJSON("post/" + ed(3) + ".json", rec(ed(3), "ready", { readyAt: NOW - 2 * H }));
  await s.set("postpart/" + ed(1) + "/0", new TextEncoder().encode("abcdef").buffer);
  return s;
}

test("who uploads: Laura YouTube; TikTok and Instagram are built but refused until the farm; nobody else", () => {
  assert.equal(U.uploadPlatform("Laura", "", "x"), "youtube");
  assert.equal(U.uploadPlatform("Nova", "", "x"), "youtube");
  assert.throws(() => U.uploadPlatform("Kevin", "", "x"), /TikTok uploads aren't switched on yet/);
  assert.throws(() => U.uploadPlatform("Steve", "", "x"), /Instagram uploads aren't switched on yet/);
  assert.throws(() => U.uploadPlatform("Nova", "tiktok", "x"), /aren't switched on yet/);
  assert.throws(() => U.uploadPlatform("Laura", "tiktok", "x"), /Laura uploads to YouTube only/);
  assert.throws(() => U.uploadPlatform("Atlas", "", "x"), /can't use this/);
  const names = (bot) => toolsFor(bot, DEFAULT_ROSTER).map((t) => t.name);
  for (const t of ["upload_queue", "upload_done", "channel_access", "youtube_health", "schedule_note"]) {
    if (t === "youtube_health" || t === "schedule_note") { assert.ok(names("Laura").includes(t) && !names("Kevin").includes(t), t); continue; }
    assert.ok(names("Laura").includes(t) && names("Nova").includes(t), t);
    assert.ok(!names("Kevin").includes(t) && !names("Atlas").includes(t), t);
  }
  assert.ok(!names("Laura").includes("upload_take"), "8 Dec 2026: YouTube follows the farm, nothing is taken from a bank");
  assert.match(instructionsFor("Laura", DEFAULT_ROSTER), /HQ pushes you/); /* 10 Dec 2026: was "12 times a day" (HQ pushes her now) */
  assert.match(instructionsFor("Nova", DEFAULT_ROSTER), /only Laura uploads for now/);
  assert.doesNotMatch(instructionsFor("Kevin", DEFAULT_ROSTER), /upload_queue/);
});

test("Accounts: Posts a day is 0-10 per app, kept on the group and sent back; a bad number is a sentence", async () => {
  assert.deepEqual(B.cleanFreq({ youtube: "2", tiktok: 0, instagram: "" }), { youtube: 2 });
  assert.throws(() => B.cleanFreq({ youtube: 11 }), /Posts a day on YouTube: a whole number from 0 to 10/);
  assert.throws(() => B.cleanFreq({ youtube: 1.5 }), /whole number/);
  const s = memoryDesk();
  const p = await B.savePage(s, NOW, { family: "movie", styles: ["movie"], name: "Sample New Page", youtube: "example-new", freq: { youtube: 3 } });
  assert.deepEqual(p.freq, { youtube: 3 });
  const q = await B.savePage(s, NOW, { id: p.id, freq: { youtube: 1, tiktok: 2 } });
  assert.deepEqual(B.pageOut(q).freq, { youtube: 1, tiktok: 2 });
  assert.deepEqual(B.pageOut({ ...q, freq: { youtube: 99 } }).freq, {}, "a damaged one reads as not set");
});

test("upload_queue (8 Dec 2026: YouTube follows the farm): per niche what its farm accounts post, today's count of 3, each edit with upload now / tomorrow / wait; warming skipped; the check is noted", async () => {
  const s = await seed();
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET, titles: { touchme: "Touch Me" } });
  assert.equal(q.platform, "youtube");
  /* 10 Dec 2026 (HQ pushes Laura): no check times or checks a day any more; the edit TikTok doesn't have up yet isn't
     released to her, so it is in coming_up, not waiting_for_you (it used to be listed as "wait") */
  assert.equal(q.checks_a_day, undefined); assert.equal(q.check_times_ireland, undefined); assert.equal(q.max_a_day, 3);
  assert.match(q.pushes, /HQ pushes you each video when it is due/);
  assert.equal(q.groups.length, 1);
  const g = q.groups[0];
  assert.equal(g.follows, "@example_page (TikTok)");
  assert.deepEqual(g.today, { uploaded: 0, of: g.today.of, max: 3, left: 3 });
  assert.equal(g.posts_a_day, undefined); assert.equal(g.open_slots, undefined); assert.equal(g.approved_in_bank, undefined);
  assert.equal(q.not_enough, undefined, "no more 'not enough approved': nothing is picked from the bank by count");
  assert.equal(g.waiting_for_you.length, 0);
  assert.match(g.coming_up, /^1 more for this channel: HQ pushes you each one when it is due\. Nothing to do until then\.$/);
  assert.match(U.fileLink(SECRET, ed(1), NOW), /^https:\/\/badscandal\.com\/hq-get\.html#touchme__movie-dialogue__u1\.\d{10}\.[0-9a-f]{32}$/);
  assert.deepEqual(q.warming, ["Sample Warm Page: YouTube still warming up"]);
  assert.match(q.how, /HQ pushes you/); assert.match(q.how, /YouTube follows the farm/); assert.match(q.how, /Never more than 3 uploads a day on one channel/);
  const c = await U.checksToday(s, NOW);
  assert.equal(c[0].times, 1); assert.match(c[0].text, /^Laura opened upload_queue 1 time today, last 12:00 \(HQ pushes her each video when it is due\)$/); /* 10 Dec 2026: was "checked 1 of 12 times" */
});
test("upload_take is gone (8 Dec 2026): a call is refused with a sentence and nothing is taken", async () => {
  const s = await seed();
  await assert.rejects(U.uploadTake(s, NOW, { bot: "Laura", page: YT.id, secret: SECRET }), (e) => e.code === "follows_farm" && /YouTube follows the farm now/.test(e.message));
  assert.equal((await s.get("post/" + ed(2) + ".json", { type: "json" })).state, "ready", "the bank is untouched");
  assert.ok(!TOOLS.some((t) => t.name === "upload_take"));
});
test("upload_done: uploaded = an exact sighting by Laura + a row (the slot counts on the day it goes public); failed needs a note", async () => {
  const s = await seed();
  await assert.rejects(U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), url: "https://example.com/x" }), /url: the Short's https link on youtube\.com/);
  await assert.rejects(U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), result: "failed" }), /needs note/);
  await assert.rejects(U.uploadDone(s, NOW, { bot: "Laura", edit: ed(2), url: "https://youtube.com/shorts/abc" }), /isn't waiting to be uploaded/);
  await assert.rejects(U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), url: "https://youtube.com/shorts/abc", goes_live: "next week" }), /goes_live/);
  const f = await U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), result: "failed", note: "Studio said processing failed" });
  assert.equal(f.result, "failed");
  const live = new Date(NOW + 30 * H).toISOString();
  const d = await U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/abc123", goes_live: live, caption: "A made-up caption" });
  assert.equal(d.saved, true); assert.match(d.status, /HQ keeps the file until you complete it \(post_complete\) once TikTok also shows posted/);
  const seen = await B.readSeen(s, B.monthsBetween(NOW - 86400000, NOW + 86400000));
  const ex = B.exactFor({ edit: ed(1), page: YT.id, at: NOW - 3 * H }, seen, "youtube");
  assert.ok(ex && ex.bot === "Laura" && ex.upload === true && ex.url === "https://www.youtube.com/shorts/abc123");
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.equal(q.groups[0].waiting_for_you.length, 0, "it no longer waits for YouTube");
  assert.equal(q.groups[0].today.uploaded, 0, "counted on the day it goes public (tomorrow), not today");
  const rows = await U.uploadRowsFor(s, NOW);
  assert.equal(rows[ed(1) + ":youtube"].result, "uploaded");
  assert.match(String((await U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), result: "failed", note: "my password is hunter2" }).catch((e) => e)).message), /password/);
});

test("the download link: signed, 24 hours, only while the edit is held; no login; the page checks size and sha256", async () => {
  const s = await seed();
  const link = U.fileLink(SECRET, ed(1), NOW);
  const [, name, exp, sig] = /#([^.]+(?:\.[^.]+)*?)\.(\d{10})\.([0-9a-f]{32})$/.exec(link);
  assert.equal(name, ed(1));
  const env = (k) => ({ ADMIN_KEY: SECRET })[k];
  const get = (path, now = NOW) => handleEdits(new Request("https://badscandal.com/api/edits/" + path), { env, prod: false, store: () => s, now: () => now });
  const info = await (await get(`botfile/${name}/${exp}/${sig}`)).json();
  assert.deepEqual([info.size, info.chunks, info.fileName], [6, 1, "VID_20261207_100000.mp4"]);
  const part = await get(`botfile/${name}/${exp}/${sig}/part/0`);
  assert.equal(part.status, 200); assert.equal(new TextDecoder().decode(await part.arrayBuffer()), "abcdef");
  assert.equal((await get(`botfile/${name}/${exp}/${"0".repeat(32)}`)).status, 403, "a wrong signature");
  assert.equal((await get(`botfile/${name}/${exp}/${sig}`, NOW + 25 * H)).status, 403, "expired");
  assert.equal((await get(`botfile/${ed(2)}/${exp}/${U.linkSig(SECRET, ed(2), exp)}`)).status, 404, "a ready (not taken) edit is not given out");
  assert.equal((await get(`posts/${name}/part/0`)).status, 401, "Luke's own route still needs the login");
  const page = readFileSync(new URL("../hq-get.html", import.meta.url), "utf8");
  assert.match(page, /noindex/); assert.match(page, /crypto\.subtle\.digest\("SHA-256"/); assert.match(page, /blob\.size !== info\.size/);
  assert.match(page, /credentials: "omit"/); assert.match(page, /"\/api\/edits\/botfile\/"/);
});

/* 10 Dec 2026: my_day tells her how HQ pushes her (it told her the checks); the edit isn't released yet, so it is coming_up */
test("the connector: Laura's three tools answer through callTool; my_day tells her the four checks", async () => {
  const s = await seed();
  const desk = memoryDesk();
  const call = (name, args) => callTool(TOOLS.find((t) => t.name === name), args, { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => s, linkSecret: SECRET });
  const q = await call("upload_queue", { bot: "Laura" });
  assert.equal(q.groups[0].waiting_for_you.length, 0); assert.match(q.groups[0].coming_up, /^1 more/);
  const md = await call("my_day", { bot: "Laura" });
  assert.match(md.fan_uploads.checks_today[0], /Laura opened upload_queue 1 time today/);
  assert.match(md.fan_uploads.how, /when HQ pushes you/);
  await assert.rejects(call("upload_queue", { bot: "Kevin" }), /TikTok uploads aren't switched on yet/);
});

test("Review: a genre opens only once Laura confirmed a channel for it (a handle alone isn't enough); a warming channel counts", () => {
  assert.deepEqual(U.needsChannel([YT, WARM]).map((x) => x.group), ["anime"]);
  const noAccess = { ...YT, access: undefined };
  assert.deepEqual(U.needsChannel([noAccess]).map((x) => x.group), ["movie", "anime", "stock"], "a name typed in Accounts is not access");
  assert.deepEqual(U.needsChannel([{ ...YT, youtube: "example-other" }]).map((x) => x.group), ["movie", "anime", "stock"], "a changed handle needs confirming again");
  assert.deepEqual(U.needsChannel([{ ...YT, access: { youtube: { ...YT.access.youtube, state: "lost" } } }]).map((x) => x.group), ["movie", "anime", "stock"]);
  assert.deepEqual(U.needsChannel([]).map((x) => x.group), ["movie", "anime", "stock"]);
  assert.deepEqual(U.needsChannel([{ ...YT, retired: true }]).map((x) => x.group), ["movie", "anime", "stock"]);
});

test("the page (8 Dec 2026): no Videos a day and no 'not enough approved' line or legacy checks; no Approve without a channel", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /perDaySel\('data-acset="perDay"'|data-acadd="perDay"/, "the YouTube Videos a day box is gone");
  assert.doesNotMatch(js, /shortHtml\(|Posts a day not set|set how many videos a day Laura posts/);
  assert.doesNotMatch(js, /checksHtml\(p\.uploadChecks\)|function checksHtml\(/);
  assert.match(js, /if \(nc\) return '<p class="ednote edwarn">Set up a YouTube channel for/);
  assert.match(js, /!state\.decided\[it\.id\] && !channelMissing\(it\.group\)/, "Approve all skips them");
  assert.match(js, /\.map\(lightHtml\)/);
  assert.match(readFileSync(new URL("../netlify/lib/uploads.mjs", import.meta.url), "utf8"), /" couldn't upload it" \+ \(up\.note/);
});
test("channel_access: Laura puts the channel on the group and confirms; lost turns it red and stops uploads; the light", async () => {
  const s = memoryDesk();
  const BARE = { id: "pgbare0001", family: "anime", styles: ["anime"], name: "Sample Anime Page", tiktok: "", instagram: "", youtube: "", warming: [], runBy: "", retired: false };
  await s.setJSON(B.PAGES_KEY, [YT, BARE]);
  let q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.deepEqual(q.needs_channel.map((x) => [x.name, x.light]), [["Sample Anime Page", "grey"]]);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: BARE.id }), /no YouTube channel on HQ yet: give channel/);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: BARE.id, channel: "example-page" }), /already Sample Movie Page/);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Kevin", page: BARE.id, channel: "x1" }), /aren't switched on yet/);
  const r = await U.setChannelAccess(s, NOW, { bot: "Laura", page: "Sample Anime Page", channel: "@example-gp" });
  assert.equal(r.access, "ok"); assert.match(r.status, /light in Accounts is green/);
  let pg = (await B.readPages(s)).find((p) => p.id === BARE.id);
  assert.equal(pg.youtube, "example-gp"); assert.deepEqual(B.accessOf(pg).state, "ok");
  assert.deepEqual(U.needsChannel(await B.readPages(s)).map((x) => x.group), ["stock"], "the confirmed channel opens its type (Anime Edits)");
  /* Luke changes the handle in Accounts: not confirmed any more (amber) */
  await B.savePage(s, NOW, { id: BARE.id, youtube: "example-gp2" });
  pg = (await B.readPages(s)).find((p) => p.id === BARE.id);
  assert.equal(B.pageOut(pg).access.youtube.state, "waiting");
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, channel: "example-new" }), /already has @example-page on YouTube, confirmed/);
  const l = await U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, access: "lost", note: "signed out, needs Luke's phone" });
  assert.match(l.status, /light is red, uploads to it stop/);
  q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.equal(q.groups.length, 0); assert.ok(q.needs_channel.some((x) => x.name === YT.name && x.light === "red"));
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, access: "lost", note: "my password is hunter2" }), /password/);
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  /* 8 Dec 2026 (Accounts v3): the group card's YouTube chip is gone; the light is the YouTube account's own pill */
  assert.match(js, /r\.pill="Check access";r\.line="Check channel access before publishing\."/);
  assert.doesNotMatch(js, /Waiting for Laura|Laura is on it|r\.pill = by \+ " lost access"/);
});

/* ---------- 8 Dec 2026: the bots' round 2 (Laura, Kevin and Steve's list for Accounts) ---------- */
const SP_TODAY = "2026-12-08", SP_TOMORROW = "2026-12-09";

test("8 Dec 2026: at most 3 a day per channel: Accounts' line counts them; a fourth upload the same day is refused (day_full)", async () => {
  const s = await seed();
  const done = await U.uploadDone(s, NOW + 60000, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/abcDEF12345", goes_live: SP_TODAY + "T12:15:00Z" });
  assert.equal(done.video_id, "abcDEF12345"); assert.equal(done.state, "scheduled"); assert.equal(done.link_check, "not checked");
  assert.match(done.notify.text, /^YouTube: .+ uploaded on @example-page$/); assert.equal(done.notify.key, "up:" + ed(1) + ":" + YT.id);
  const a = await U.accountsNow(s, NOW + 60000);
  const st = a.pages[YT.id].youtube;
  assert.equal(st.text, "Today 1 of 3 up (1 scheduled, 0 live) · nothing waiting");
  assert.deepEqual(st.today.slots.map((x) => x.time + " " + x.state), ["12:15 scheduled"]);
  assert.equal(st.notSet, undefined); assert.equal(st.shortText, undefined);
  assert.equal(a.max, 3);
  await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.deepEqual((await U.accountsNow(s, NOW)).checked[YT.id], { youtube: NOW }, "the last time Laura's check listed it");
  for (const n of [4, 5, 6]) await s.setJSON("post/" + ed(n) + ".json", rec(ed(n), "taken", { taken: { page: YT.id, pageName: YT.name, family: "movie", by: "Luke", at: NOW - H, platforms: ["youtube"] } }));
  await U.uploadDone(s, NOW + 2 * 60000, { bot: "Laura", edit: ed(4), url: "https://www.youtube.com/shorts/abcDEF12346" });
  await U.uploadDone(s, NOW + 3 * 60000, { bot: "Laura", edit: ed(5), url: "https://www.youtube.com/shorts/abcDEF12347" });
  await assert.rejects(U.uploadDone(s, NOW + 4 * 60000, { bot: "Laura", edit: ed(6), url: "https://www.youtube.com/shorts/abcDEF12348" }), (e) => e.code === "day_full" && /no account ever gets more than 3/.test(e.message));
  const tomorrow = await U.uploadDone(s, NOW + 4 * 60000, { bot: "Laura", edit: ed(6), url: "https://www.youtube.com/shorts/abcDEF12348", goes_live: SP_TOMORROW + "T12:00:00Z" });
  assert.equal(tomorrow.saved, true, "scheduled for tomorrow it fits");
});
test("round 2: the link check reads oEmbed for public posts; scheduled ones are private until they go public; TikTok wants the sound", async () => {
  const asked = [];
  const fetchFn = (u) => { asked.push(u); return Promise.resolve({ status: /good/.test(decodeURIComponent(u)) ? 200 : 404 }); };
  assert.equal(await U.checkLink("https://www.youtube.com/shorts/good123", "youtube", false, fetchFn), "ok");
  assert.equal(await U.checkLink("https://www.youtube.com/shorts/bad1234", "youtube", false, fetchFn), "not_found");
  assert.equal(await U.checkLink("https://www.youtube.com/shorts/bad1234", "youtube", true, fetchFn), "private");
  assert.equal(await U.checkLink("https://www.instagram.com/reel/abcde/", "instagram", false, fetchFn), "unchecked");
  assert.equal(await U.checkLink("https://www.youtube.com/shorts/x", "youtube", false, undefined), "unchecked");
  assert.match(asked[0], /^https:\/\/www\.youtube\.com\/oembed\?format=json&url=https%3A%2F%2Fwww\.youtube\.com%2Fshorts%2Fgood123$/);
  assert.equal(U.videoIdOf("https://www.tiktok.com/@example_page/video/7300000000000000001", "tiktok"), "7300000000000000001");
  assert.equal(U.videoIdOf("https://www.instagram.com/reel/AbC_12/", "instagram"), "AbC_12");
  assert.equal(U.videoIdOf("https://youtu.be/abcDEF12345", "youtube"), "abcDEF12345");
  const s = await seed();
  const live = await U.uploadDone(s, NOW, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/bad1234", fetchFn });
  assert.equal(live.state, "live"); assert.equal(live.link_check, "the link didn't open"); assert.match(live.warning, /couldn't open that link/);
});

test("round 2: channel_access keeps the channel id, the role and the device; a wrong id or role is a sentence", async () => {
  const s = await seed();
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, channel_id: "UCshort" }), /channel_id: the channel id, UC followed by 22/);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, role: "admin" }), /role: owner or manager/);
  const r = await U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, channel_id: "UC" + "a".repeat(22), role: "manager", device: "Chrome on a made-up laptop" });
  assert.deepEqual([r.channel_id, r.role, r.device], ["UC" + "a".repeat(22), "manager", "Chrome on a made-up laptop"]);
  const again = await U.setChannelAccess(s, NOW + H, { bot: "Laura", page: YT.id });
  assert.equal(again.role, "manager", "a later confirmation keeps what was said");
  const g = (await U.uploadQueue(s, NOW + H, { bot: "Laura", secret: SECRET })).groups[0];
  assert.equal(g.channel.channel_id, "UC" + "a".repeat(22)); assert.equal(g.channel.your_role, "manager"); assert.equal(g.channel.posts_from, "Chrome on a made-up laptop");
});

test("round 2: report_issue: red pauses uploads until fixed (or access confirmed again); amber clears after the next good upload; the same one counts up", async () => {
  const s = await seed();
  await assert.rejects(U.reportIssue(s, NOW, { bot: "Atlas", page: YT.id, type: "captcha", note: "x" }), /Only Laura, Kevin, Steve and Nova/);
  await assert.rejects(U.reportIssue(s, NOW, { bot: "Laura", page: YT.id, type: "broken", note: "x" }), /type: lost_access, verify/);
  await assert.rejects(U.reportIssue(s, NOW, { bot: "Laura", page: YT.id, type: "verify", note: "my password is hunter2" }), /Never write passwords/);
  await assert.rejects(U.reportIssue(s, NOW, { bot: "Kevin", page: YT.id, type: "other", note: "x", platform: "youtube" }), /Kevin reports TikTok issues only/);
  const r = await U.reportIssue(s, NOW, { bot: "Laura", page: YT.id, type: "verify", note: "Studio asked for a code" });
  assert.equal(r.luke, true); assert.match(r.status, /red in Accounts and its uploads are paused/);
  const r2 = await U.reportIssue(s, NOW + 1000, { bot: "Laura", page: "Sample Movie Page", type: "verify", note: "asked again" });
  assert.equal(r2.again, true); assert.equal(r2.issue, r.issue);
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.match(q.groups[0].paused, /Upload nothing here until Luke marks it fixed in Accounts or you confirm access again/);
  let a = await U.accountsNow(s, NOW);
  assert.equal(a.pages[YT.id].youtube.tone, "bad"); assert.equal(a.pages[YT.id].youtube.issues[0].times, 2);
  assert.ok((await U.farmLines(s, NOW)).some((l) => l.id === "issue:" + r.issue && /Verify or code prompt \(Laura\): asked again/.test(l.text)));
  await U.setChannelAccess(s, NOW + H, { bot: "Laura", page: YT.id });
  a = await U.accountsNow(s, NOW + H);
  assert.deepEqual(a.issues, [], "confirming access again clears a verify prompt");
  /* amber: rate limited doesn't pause, clears after a good upload */
  const r3 = await U.reportIssue(s, NOW + H, { bot: "Laura", page: YT.id, type: "rate_limited", note: "too many uploads" });
  await U.uploadDone(s, NOW + H, { bot: "Laura", edit: ed(1), url: "https://www.youtube.com/shorts/abcDEF12345" });
  assert.deepEqual((await U.accountsNow(s, NOW + H)).issues, []);
  /* a person marks one fixed */
  const r4 = await U.reportIssue(s, NOW + 2 * H, { bot: "Laura", page: YT.id, type: "account_warning", note: "a made-up warning" });
  const f = await U.fixIssue(s, NOW + 2 * H, { id: r4.issue, by: "Lilian", how: "marked fixed in Accounts" });
  assert.equal(f.fixedBy, "Lilian");
  await assert.rejects(U.fixIssue(s, NOW, { id: "inope", by: "Luke" }), /isn't on HQ any more/);
  assert.ok(r3.issue);
});

test("round 2: a screenshot is a JPG or PNG up to 3 MB, kept behind the login; Mark fixed is a route; the connector sends Luke the red ones", async () => {
  const s = await seed();
  await assert.rejects(U.reportIssue(s, NOW, { bot: "Laura", page: YT.id, type: "captcha", note: "a captcha", screenshot_base64: Buffer.from("not a picture").toString("base64") }), /a JPG or PNG/);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
  const r = await U.reportIssue(s, NOW, { bot: "Laura", page: YT.id, type: "captcha", note: "a captcha", screenshot_base64: png.toString("base64") });
  assert.equal(r.luke, false, "a captcha pauses but isn't on Luke's list");
  assert.ok(await s.get(U.issueShotKey(r.issue), { type: "arrayBuffer" }));
  const desk = memoryDesk();
  const out = await callTool(TOOLS.find((x) => x.name === "report_issue"), { bot: "Laura", page: YT.id, type: "lost_access", note: "signed out of Studio" }, { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => s }).catch((e) => e);
  assert.ok(!(out instanceof Error), String(out && out.message));
  assert.equal(out.luke, true);
  const board = await desk.list({ prefix: "msg/" });
  const msgs = (await Promise.all((board.blobs || []).map((b) => desk.get(b.key, { type: "json" })))).flat();
  assert.ok(msgs.some((m) => m && m.to === "Luke" && m.from === "Laura" && /Sample Movie Page on YouTube: Lost access\. signed out of Studio/.test(m.text)), JSON.stringify(msgs).slice(0, 300));
  const src = readFileSync(new URL("../netlify/functions/edits.mjs", import.meta.url), "utf8");
  assert.match(src, /sub === "issues\/fix" && req\.method === "POST"/);
  assert.match(src, /issues\\\/\(i\[a-z0-9\]\{4,20\}\)\\\/shot/);
  const names = (bot) => toolsFor(bot, DEFAULT_ROSTER).map((t) => t.name);
  for (const b of ["Laura", "Kevin", "Steve", "Nova"]) assert.ok(names(b).includes("report_issue"), b);
  assert.ok(!names("Atlas").includes("report_issue"));
  assert.match(instructionsFor("Kevin", DEFAULT_ROSTER), /report_issue/);
});

test("8 Dec 2026: no 'posts a day not set' in Accounts any more; the page draws each account's line, the issues and Mark fixed", async () => {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, [{ ...YT, freq: {} }]);
  await s.setJSON(B.PRESETS_KEY, []);
  const a = await U.accountsNow(s, NOW);
  assert.equal(a.pages[YT.id].youtube.text, "Today 0 of 3 up · nothing waiting");
  assert.equal(a.pages[YT.id].youtube.notSet, undefined);
  assert.equal(a.pages[YT.id].youtube.tone, "ok");
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /function upLines\(p, only\)/);
  assert.match(js, /data-issuefix="/);
  assert.match(js, /post\("issues\/fix", \{ id: id \}\)/);
});
/* 8 Dec 2026 (the bots' round 3; Luke: "make sure their MCP has full access to see everything") */
test("social_farm: any bot reads Social Farm as text, read only; posts a day not set is amber and on Home; old lines say Female power", async () => {
  const { readFileSync } = await import("node:fs");
  const T = await import("../netlify/lib/staff-tools.mjs");
  const tool = T.TOOLS.find((t) => t.name === "social_farm");
  assert.ok(tool && tool.readOnly, "a read-only tool");
  assert.ok(!T.TOOL_USERS.social_farm, "every bot gets it");
  const F = await import("../netlify/lib/farmview.mjs");
  assert.match(F.spWords(Date.parse("2026-12-07T20:01:00Z")), /^Mon 7 Dec 17:01 SP$/);
  await assert.rejects(() => F.farmView({}, Date.now(), { status: "everything" }), /status: all, ready, waiting or accounts/);
  await assert.rejects(() => F.farmView({}, Date.now(), { platform: "facebook" }), /platform: tiktok, instagram or youtube/);
  const P = await import("../netlify/lib/posts.mjs");
  assert.equal(P.lineNow("Love you · loveyou · Bad girl"), "Love you · loveyou · Female power (English)");
  assert.equal(P.lineNow("Girl Power (BR) · Portuguese line"), "Female power (Brazil) · Portuguese line");
  const up = readFileSync(new URL("../netlify/lib/uploads.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(up, /notSet: true|"Set posts a day for "/, "8 Dec 2026: posts a day is gone");
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  /* 8 Dec 2026 (Accounts v3): said on the YouTube account's row; Going out lost its filter (it is information only) */
  assert.doesNotMatch(js, /Posts a day not set/);
  // 19 Dec 2026: the short note identifies active work and points to Calendar for results.
  assert.match(js, /Upcoming and active posts in Dublin time\. See Calendar for results\./);
});

/* 8 Dec 2026 (Luke: "change lauras slot to irish times since the phones are in ireland"): summer time moves the clock */
test("Laura's slots are Irish wall-clock times, winter and summer", () => {
  assert.equal(new Date(U.slotAt("2026-12-08", "12:15")).toISOString(), "2026-12-08T12:15:00.000Z");   // winter: +00:00
  assert.equal(new Date(U.slotAt("2026-07-08", "12:15")).toISOString(), "2026-07-08T11:15:00.000Z");   // summer: +01:00
  assert.equal(U.ieDay(Date.parse("2026-07-08T23:30:00Z")), "2026-07-09", "after midnight in Ireland it is the next day");
});
