/* 7 Dec 2026 (bot uploads, netlify/lib/uploads.mjs). Luke: "youtube will be fully handled by one grok bot ... once we
   approve a video ... they are to then upload that video as a youtube short through youtube studio with a custom caption
   ... the bot must confirm they've uploaded it", "the bots will upload from their own computer they need to be able to
   download it themselves", "a posting frequency option in the accounts section", "a message will appear above that
   genre if we havent approved enough", "laura youtube bot to check that HQ section 4 times per day", and TikTok and
   Instagram built the same way but not switched on. Every page, handle and edit here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { DEFAULT_ROSTER, spDay } from "../netlify/lib/staff.mjs";
import { TOOLS, toolsFor, instructionsFor, callTool } from "../netlify/lib/staff-tools.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T15:00:00Z");   /* 12:00 in São Paulo */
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
  for (const t of ["upload_queue", "upload_take", "upload_done", "channel_access"]) {
    assert.ok(names("Laura").includes(t) && names("Nova").includes(t), t);
    assert.ok(!names("Kevin").includes(t) && !names("Atlas").includes(t), t);
  }
  assert.match(instructionsFor("Laura", DEFAULT_ROSTER), /4 times a day/);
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

test("upload_queue: per group the slots, the edits waiting with a download link, the bank; warming skipped; the check is noted", async () => {
  const s = await seed();
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET, titles: { touchme: "Touch Me" } });
  assert.equal(q.platform, "youtube");
  assert.equal(q.groups.length, 1);
  const g = q.groups[0];
  assert.equal(g.posts_a_day, 2); assert.deepEqual(g.open_slots, { today: 2, tomorrow: 2 }); assert.equal(g.approved_in_bank, 2);
  assert.equal(g.waiting_for_you.length, 1);
  const w = g.waiting_for_you[0];
  assert.equal(w.edit, ed(1)); assert.equal(w.song, "Touch Me"); assert.equal(w.taken_by, "Lilian");
  assert.match(w.download, /^https:\/\/badscandal\.com\/hq-get\.html#touchme__movie-dialogue__u1\.\d{10}\.[0-9a-f]{32}$/);
  assert.deepEqual(q.warming, ["Sample Warm Page: YouTube still warming up"]);
  assert.match(q.how, /4 times a day/);
  /* need 4 (2 today + 2 tomorrow), have 3 (1 waiting + 2 in the bank) */
  assert.equal(q.not_enough.length, 1); assert.match(q.not_enough[0], /Not enough Movie edits approved for YouTube through tomorrow: 4 needed, 3 waiting\. Approve 1 more\. — Laura/);
  const c = await U.checksToday(s, NOW);
  assert.equal(c[0].times, 1); assert.match(c[0].text, /^Laura checked 1 of 4 times today, last 12:00$/);
});

test("upload_take: the oldest approved edit of the group's styles, taken by Laura; refused once enough is waiting or with no Posts a day", async () => {
  const s = await seed();
  const t = await U.uploadTake(s, NOW, { bot: "Laura", page: YT.id, secret: SECRET });
  assert.equal(t.taken, true); assert.equal(t.edit, ed(2), "the oldest ready one");
  const r = await s.get("post/" + ed(2) + ".json", { type: "json" });
  assert.equal(r.state, "taken"); assert.equal(r.taken.by, "Laura"); assert.equal(r.taken.page, YT.id);
  await U.uploadTake(s, NOW, { bot: "Laura", page: "example-page", secret: SECRET });   /* by its channel handle */
  /* 3 waiting now; 4 open slots -> one more allowed, but the bank is empty */
  await assert.rejects(U.uploadTake(s, NOW, { bot: "Laura", page: YT.id, secret: SECRET }), /Nothing approved in Movie edits is waiting in Ready to post/);
  const s2 = await seed();
  await s2.setJSON(B.PAGES_KEY, [{ ...YT, freq: {} }, WARM]);
  await assert.rejects(U.uploadTake(s2, NOW, { bot: "Laura", page: YT.id, secret: SECRET }), /Posts a day is not set/);
  await assert.rejects(U.uploadTake(s2, NOW, { bot: "Laura", page: WARM.id, secret: SECRET }), /still warming up on YouTube/);
  const s3 = await seed();
  await s3.setJSON(B.PAGES_KEY, [{ ...YT, freq: { youtube: 1 } }]);
  for (let i = 4; i < 6; i++) await s3.setJSON("post/" + ed(i) + ".json", rec(ed(i), "taken", { taken: { page: YT.id, pageName: YT.name, family: "movie", by: "Luke", at: NOW - H, platforms: ["youtube"] } }));
  await assert.rejects(U.uploadTake(s3, NOW, { bot: "Laura", page: YT.id, secret: SECRET }), /already has 3 edits waiting for YouTube/);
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
  assert.equal(d.saved, true); assert.match(d.status, /HQ keeps the file until it is also posted on TikTok/);
  const seen = await B.readSeen(s, B.monthsBetween(NOW - 86400000, NOW + 86400000));
  const ex = B.exactFor({ edit: ed(1), page: YT.id, at: NOW - 3 * H }, seen, "youtube");
  assert.ok(ex && ex.bot === "Laura" && ex.upload === true && ex.url === "https://www.youtube.com/shorts/abc123");
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.equal(q.groups[0].waiting_for_you.length, 0, "it no longer waits for YouTube");
  assert.deepEqual(q.groups[0].uploaded, { today: 0, tomorrow: 1 }, "counted on the day it goes public");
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

test("the connector: Laura's three tools answer through callTool; my_day tells her the four checks", async () => {
  const s = await seed();
  const desk = memoryDesk();
  const call = (name, args) => callTool(TOOLS.find((t) => t.name === name), args, { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => s, linkSecret: SECRET });
  const q = await call("upload_queue", { bot: "Laura" });
  assert.equal(q.groups[0].waiting_for_you[0].edit, ed(1));
  const md = await call("my_day", { bot: "Laura" });
  assert.match(md.fan_uploads.checks_today[0], /Laura checked 1 of 4 times today/);
  await assert.rejects(call("upload_queue", { bot: "Kevin" }), /TikTok uploads aren't switched on yet/);
});

test("Review: a genre opens only once Laura confirmed a channel for it (a handle alone isn't enough); a warming channel counts", () => {
  assert.deepEqual(U.needsChannel([YT, WARM]).map((x) => x.group), ["lines"]);
  const noAccess = { ...YT, access: undefined };
  assert.deepEqual(U.needsChannel([noAccess]).map((x) => x.group), ["movie", "stock", "lines"], "a name typed in Accounts is not access");
  assert.deepEqual(U.needsChannel([{ ...YT, youtube: "example-other" }]).map((x) => x.group), ["movie", "stock", "lines"], "a changed handle needs confirming again");
  assert.deepEqual(U.needsChannel([{ ...YT, access: { youtube: { ...YT.access.youtube, state: "lost" } } }]).map((x) => x.group), ["movie", "stock", "lines"]);
  assert.deepEqual(U.needsChannel([]).map((x) => x.group), ["movie", "stock", "lines"]);
  assert.deepEqual(U.needsChannel([{ ...YT, retired: true }]).map((x) => x.group), ["movie", "stock", "lines"]);
});

test("the page: Posts a day per app in Accounts; the short line above the group; Laura's checks; no Approve without a channel", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /name="pffreq_' \+ pl \+ '" type="number"/);
  assert.match(js, /b\.freq\[x\[0\]\] = Math\.min\(10, n\)/);
  assert.match(js, /h \+= shortHtml\(p\.shortages, b\.id\) \+ checksHtml\(p\.uploadChecks\)/);
  assert.match(js, /h \+= shortHtml\(state\.reviewShort, gsel\)/);
  assert.match(js, /if \(nc\) return '<p class="ednote edwarn">Set up a YouTube channel for/);
  assert.match(js, /!state\.decided\[it\.id\] && !channelMissing\(it\.group\)/, "Approve all skips them");
  assert.match(js, /botUpHtml\(it\.botUpload\)/);
});

test("channel_access: Laura puts the channel on the group and confirms; lost turns it red and stops uploads; the light", async () => {
  const s = memoryDesk();
  const BARE = { id: "pgbare0001", family: "lines", styles: ["lines"], name: "Sample GP Page", tiktok: "", instagram: "", youtube: "", warming: [], runBy: "", retired: false };
  await s.setJSON(B.PAGES_KEY, [YT, BARE]);
  let q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.deepEqual(q.needs_channel.map((x) => [x.name, x.light]), [["Sample GP Page", "grey"]]);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: BARE.id }), /no YouTube channel on HQ yet: give channel/);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: BARE.id, channel: "example-page" }), /already Sample Movie Page/);
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Kevin", page: BARE.id, channel: "x1" }), /aren't switched on yet/);
  const r = await U.setChannelAccess(s, NOW, { bot: "Laura", page: "Sample GP Page", channel: "@example-gp" });
  assert.equal(r.access, "ok"); assert.match(r.status, /light in Accounts is green/);
  let pg = (await B.readPages(s)).find((p) => p.id === BARE.id);
  assert.equal(pg.youtube, "example-gp"); assert.deepEqual(B.accessOf(pg).state, "ok");
  assert.deepEqual(U.needsChannel(await B.readPages(s)).map((x) => x.group), ["stock"]);
  /* Luke changes the handle in Accounts: not confirmed any more (amber) */
  await B.savePage(s, NOW, { id: BARE.id, youtube: "example-gp2" });
  pg = (await B.readPages(s)).find((p) => p.id === BARE.id);
  assert.equal(B.pageOut(pg).access.youtube.state, "waiting");
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, channel: "example-new" }), /already has @example-page on YouTube, confirmed/);
  const l = await U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, access: "lost", note: "signed out, needs Luke's phone" });
  assert.match(l.status, /light is red, uploads to it stop/);
  await assert.rejects(U.uploadTake(s, NOW, { bot: "Laura", page: YT.id, secret: SECRET }), /haven't confirmed its YouTube channel/);
  q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: SECRET });
  assert.equal(q.groups.length, 0); assert.ok(q.needs_channel.some((x) => x.name === YT.name && x.light === "red"));
  await assert.rejects(U.setChannelAccess(s, NOW, { bot: "Laura", page: YT.id, access: "lost", note: "my password is hunter2" }), /password/);
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /function ytChip\(p\)/); assert.match(js, /" has access" : a\.state === "lost"/); assert.match(js, /if \(!p\.youtube\) h \+= ytChip\(p\)/);
});
