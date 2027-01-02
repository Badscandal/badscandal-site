/* A YouTube channel run by a farm phone (23 Dec 2026; 26 Dec 2026: the only way a Short goes out). What it pins:
   - no Mac, no browser: a channel not on a phone holds its Shorts (not handed out, never late, "add it to a phone"),
     and TikTok and Instagram of the same video carry on;
   - on a phone it warms up and posts like the page's other accounts, TikTok first, and the Shorts that held are booked;
   - only the owner moves a channel; only the main account is refused on YouTube; one channel a phone;
   - the Mac's old YouTube routes answer 410.
   Every name and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as AC from "../netlify/lib/accounts.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-13T12:00:15Z"), H = 3600000, DAY = 24 * H;
const PHONE = "00008101-0000000000000AAA", PHONE_B = "00008101-0000000000000BBB", CHANNEL = "UC" + "a".repeat(22), EDIT = "touchme__movie-flow__test1234";
const TT = "tiktok:example", IG = "instagram:example", YT = "youtube:new-example";
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);

/* a page whose YouTube isn't on a phone (it kept an old Mac route in storage), with one TikTok already posted and its
   Short held */
async function fixture() {
  const s = memoryDesk(), at = NOW - 60000;
  await s.setJSON(B.PAGES_KEY, [{ id: "pgexample1", name: "Sample page", family: "movie", styles: ["movie"], tiktok: "example", instagram: "example", youtube: "example", warming: [],
    access: { youtube: { state: "ok", handle: "example", channelId: CHANNEL } },
    studioRoute: { handle: "example", channelId: CHANNEL, account: TT, privacy: "public", since: new Date(NOW - 90000).toISOString(), bookings: {} } }]);
  await s.setJSON("post/" + EDIT + ".json", { name: EDIT, state: "taken", size: 9, chunks: 1, sha256: "a".repeat(64), taken: { page: "pgexample1", at, platforms: ["tiktok", "instagram", "youtube"] } });
  for (const n of ["edit-a", "edit-b"]) {
    await s.setJSON("post/" + n + ".json", { name: n, state: "ready", size: 10, chunks: 1, sha256: "b".repeat(64), song: "touchme", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - H });
    await s.set("postpart/" + n + "/0", new Uint8Array(10).fill(7));
  }
  await s.setJSON("farm/posts.json", { items: [{ id: "s123", account: TT, platform: "tiktok", page: "pgexample1", edit: EDIT, createdAt: at, at, status: "posted", verified: "pending", postedAt: NOW - 2000, caption: "Example caption" }] });
  await F.sync(s, { phones: [{ udid: PHONE, model: "iPhone 13", online: true }, { udid: PHONE_B, model: "iPhone 12", online: true }], accounts: [{ id: TT, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 }, { id: IG, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 }] }, NOW);
  await s.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true, accounts: [TT, IG].map((id) => ({ id, platform: id.split(":")[0], handle: "example", page: "pgexample1", phone: PHONE, enabled: true,
    warming: { ...F.cleanWarming({ searchOn: true, searchTerms: ["anime edits"] }) }, posting: F.cleanPosting({ on: true, posts: 2, everyDays: 7 }) })) });
  return s;
}
const page = async (s) => (await B.readPages(s))[0];
const move = (s, o = {}, now = NOW) => F.setYoutube(s, { page: "pgexample1", handle: "@New-Example", phone: PHONE, ...o }, now, rand);
const posts = async (s) => (await s.get("farm/posts.json", { type: "json" })).items;
const ytLight = async (s, now = NOW) => {
  const rec = await s.get("post/" + EDIT + ".json", { type: "json" });
  return U.lightsFor(rec, await page(s), [], await posts(s), {}, [], now).lights.find((l) => l.platform === "youtube");
};

test("a channel not on a phone holds its Short: never late, nobody uploads it, and HQ says to add it to a phone", async () => {
  const s = await fixture();
  for (const t of [NOW, NOW + 3 * DAY]) {
    const l = await ytLight(s, t);
    assert.deepEqual([l.state, l.hold, l.text], ["waiting", "phone", U.NEEDS_PHONE]);
  }
  const rec = await s.get("post/" + EDIT + ".json", { type: "json" });
  const tv = B.trackView(B.rowOfRecord(rec), await page(s), [], NOW + 3 * DAY);
  assert.equal(tv.platforms.youtube.state, "waiting", "never red while it waits for a phone");
  assert.match(tv.platforms.youtube.words, /waiting for a phone/);
  const v = await U.youtubeView(s, NOW);
  assert.deepEqual([v.channels[0].phone, v.channels[0].light.state, v.channels[0].light.text], [undefined, "needs_phone", "Add this channel to a phone"]);
  assert.equal(v.channels[0].api, undefined); assert.equal(v.channels[0].studio, undefined);
  assert.deepEqual(v.laura.rows.map((r) => [r.why, r.reason]), [["phone", "Add this channel to a phone"]]);
  assert.deepEqual(U.channelsToFix(v.laura), [], "never Laura's to fix");
  const row = v.rows.find((r) => r.edit === EDIT);
  assert.deepEqual([row.status, row.yt.hold, row.yt.text], ["scheduled", "phone", U.NEEDS_PHONE]);
  assert.doesNotMatch(JSON.stringify(v), /Connect YouTube|API|Mac Mini|Laura posts/);
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", platform: "youtube", secret: "made-up" });
  assert.deepEqual([q.groups, q.going_out.map((x) => x.edit), q.note], [[], [EDIT], U.YOUTUBE_PHONES]);
  /* TikTok and Instagram carry on: the farm is handed its Instagram post as usual */
  const all = await posts(s);
  await s.setJSON("farm/posts.json", { items: all.concat({ id: "s124", account: IG, platform: "instagram", page: "pgexample1", edit: EDIT, at: NOW + H, status: "scheduled", caption: "Example caption", createdAt: NOW }) });
  const out = await F.sync(s, { accounts: [] }, NOW + 1000);
  assert.deepEqual(out.posts.map((p) => p.account), [IG]);
});

test("putting the channel on a phone books its held Short after TikTok, with TikTok's caption, and clears the old route", async () => {
  const s = await fixture();
  const r = await move(s);
  assert.deepEqual([r.page.youtube, r.page.youtubePhone], ["New-Example", true]);
  const pg = await page(s);
  assert.equal(pg.studioRoute, undefined);
  assert.equal(B.accessOf(pg, "youtube").state, "waiting", "the old channel's access is not the new one's");
  assert.deepEqual(r.released.map((x) => [x.edit, x.status]), [[EDIT, "scheduled"]]);
  const yt = (await posts(s)).find((p) => p.platform === "youtube");
  assert.deepEqual([yt.account, yt.page, yt.edit, yt.caption, yt.status], [YT, "pgexample1", EDIT, "Example caption", "scheduled"]);
  assert.ok(yt.at >= NOW + 6 * DAY, "after its warm-up");
  assert.deepEqual(B.required(B.rowOfRecord(await s.get("post/" + EDIT + ".json", { type: "json" })), pg), ["tiktok", "instagram", "youtube"], "still waited for");
  const l = await ytLight(s);
  assert.deepEqual([l.state, l.hold], ["waiting", undefined], "no longer held for a phone");
  /* once only: moving it again books nothing twice */
  assert.deepEqual(await F.releaseHeld(s, "pgexample1", YT, NOW + 1000, rand), []);
  assert.equal((await posts(s)).filter((p) => p.platform === "youtube").length, 1);
  /* the phone is handed it once the account posts (here: warm-up done) */
  const out = await F.sync(s, { phones: [{ udid: PHONE, online: true }], accounts: [TT, IG, YT].map((id) => ({ id, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 })) }, NOW + 2000);
  assert.ok(out.posts.some((p) => p.account === YT && p.edit === EDIT));
});

test("a held Short already uploaded, or one with no 9:16 file, is not booked again", async () => {
  const s = await fixture();
  await s.setJSON("banks/uploads/2026-12.json", [{ edit: EDIT, page: "pgexample1", platform: "youtube", result: "uploaded", at: NOW - 1000 }]);
  await s.setJSON("post/edit-c.json", { name: "edit-c", own: true, state: "taken", size: 9, chunks: 1, sha256: "c".repeat(64), frame: { width: 1920, height: 1080 }, taken: { page: "pgexample1", at: NOW - 30000, platforms: ["tiktok", "instagram", "youtube"] } });
  const r = await move(s);
  assert.deepEqual(r.released, []);
  assert.equal((await posts(s)).filter((p) => p.platform === "youtube").length, 0);
});

test("a YouTube post whose channel isn't on a phone any more is never handed out", async () => {
  const s = await fixture();
  await move(s);
  await F.sync(s, { phones: [{ udid: PHONE, online: true }], accounts: [TT, IG, YT].map((id) => ({ id, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 })) }, NOW + 1000);
  const [pg] = await s.get(B.PAGES_KEY, { type: "json" });
  delete pg.youtubePhone;
  await s.setJSON(B.PAGES_KEY, [pg]);
  const out = await F.sync(s, { accounts: [] }, NOW + 2000);
  assert.ok(!out.posts.some((p) => p.account === YT));
  assert.equal((await posts(s)).find((p) => p.account === YT).status, "scheduled", "it stays booked");
});

test("the channel joins the farm with the page's searches and pace, and warms up before anything is booked", async () => {
  const s = await fixture();
  const { account } = await move(s);
  assert.deepEqual([account.id, account.phone, account.page, account.enabled], [YT, PHONE, "pgexample1", true]);
  assert.deepEqual(account.warming.searchTerms, ["anime edits"]);
  assert.equal(account.warming.daysNeeded, 7);
  assert.deepEqual([account.posting.posts, account.posting.everyDays], [2, 7]);
  const out = await F.sync(s, { phones: [{ udid: PHONE, online: true }], accounts: [{ id: TT, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 }, { id: IG, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 }, { id: YT, phone: PHONE, status: "warming", warmDay: 1 }] }, NOW + 1000);
  const sent = out.settings.accounts.find((a) => a.id === YT);
  assert.deepEqual([sent.platform, sent.handle, sent.phone], ["youtube", "new-example", PHONE]);
  const { items } = await F.autopost(s, { name: "edit-a", page: "pgexample1" }, NOW + 2000, {}, rand);
  assert.deepEqual(items.map((i) => i.platform), ["tiktok", "instagram", "youtube"]);
  assert.ok(items[2].at > items[0].at + 30 * 60000 - 1, "after TikTok");
  /* 28 Dec 2026: the warm-up rules out whole days (6 more here); the minute on that day is random */
  assert.ok(items[2].day >= F.addDays(F.dayOf(NOW, "Europe/Dublin"), 6), "not before its warm-up is done: " + items[2].day);
  assert.deepEqual((await s.get("post/edit-a.json", { type: "json" })).taken.platforms, ["tiktok", "instagram", "youtube"]);
});

test("a posted Short counts for its video, and pings nobody to upload it", async () => {
  const s = await fixture();
  await move(s);
  await F.sync(s, { phones: [{ udid: PHONE, online: true }], accounts: [TT, IG, YT].map((id) => ({ id, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 })) }, NOW + 1000);
  const { items } = await F.autopost(s, { name: "edit-a", page: "pgexample1" }, NOW + 2000, {}, rand);
  const yt = items.find((i) => i.platform === "youtube");
  const others = (await posts(s)).filter((i) => i.edit !== "edit-a");
  await s.setJSON("farm/posts.json", { items: others.concat(items.map((i) => ({ ...i, caption: "Made up", status: "scheduled" }))) });
  const t = yt.at + 5 * 60000, url = "https://www.youtube.com/shorts/abcdefghijk";
  const r = await F.sync(s, { accounts: [], posts: [{ item: yt.id, postedAt: yt.at + 60000, url, verified: "verified", basis: "link" }] }, t);
  assert.equal(r.youtubePing, undefined);
  const row = (await posts(s)).find((i) => i.id === yt.id);
  assert.deepEqual([row.status, row.postUrl], ["verified", url]);
});

test("refusals: the main account, an unknown phone, a second channel on a phone; the fan-edits channel may go on a phone", async () => {
  const s = await fixture();
  const [main, fan] = F.BLOCKED;
  await assert.rejects(move(s, { handle: main }), /never run on a phone/);
  assert.equal(F.blocked("youtube:" + main), true);
  assert.equal(F.blocked("youtube:" + fan), false, "YouTube from a phone now");
  assert.deepEqual(["tiktok", "instagram"].map((pl) => F.blocked(pl + ":" + fan)), [true, true], "still never on TikTok or Instagram");
  await assert.rejects(move(s, { handle: "" }), /@handle/);
  await assert.rejects(move(s, { phone: "00008101-NOTAPHONE" }), /farm's phones/);
  await assert.rejects(move(s, { phone: undefined }), /farm's phones/);
  await assert.rejects(F.saveSettings(s, { account: "youtube:someone" }, NOW), /on a phone in Accounts/);
  assert.equal((await page(s)).youtube, "example", "nothing changed");
  const r = await move(s, { handle: fan });
  assert.equal(r.account.id, "youtube:" + fan);
  await s.setJSON(B.PAGES_KEY, (await B.readPages(s)).concat({ id: "pgexample2", name: "Second", family: "movie", styles: ["movie"], tiktok: "second", warming: [] }));
  /* 26 Dec 2026: a phone holds two channels (the phone farm switches between them), never a third.
     2 Jan 2027 (Luke put a third YouTube profile on the black iPhone 12): three, never a fourth */
  const second = await F.setYoutube(s, { page: "pgexample2", handle: "other-one", phone: PHONE }, NOW);
  assert.equal(second.account.phone, PHONE);
  await s.setJSON(B.PAGES_KEY, (await B.readPages(s)).concat({ id: "pgexample3", name: "Third", family: "movie", styles: ["movie"], tiktok: "third", warming: [] }));
  const third = await F.setYoutube(s, { page: "pgexample3", handle: "third-one", phone: PHONE }, NOW);
  assert.equal(third.account.phone, PHONE);
  await s.setJSON(B.PAGES_KEY, (await B.readPages(s)).concat({ id: "pgexample4", name: "Fourth", family: "movie", styles: ["movie"], tiktok: "fourth", warming: [] }));
  await assert.rejects(F.setYoutube(s, { page: "pgexample4", handle: "fourth-one", phone: PHONE }, NOW), /already runs .*, .* and .*holds 3 YouTube channels/);
});

test("off the phone: refused with a Short booked, then the farm stops and its Shorts hold again", async () => {
  const s = await fixture();
  await move(s);
  const put = (status) => s.setJSON("farm/posts.json", { items: [{ id: "s9", account: YT, platform: "youtube", page: "pgexample1", edit: "edit-a", status, at: NOW + DAY, createdAt: NOW }] });
  await put("scheduled");
  await assert.rejects(move(s, { phone: "" }), /booked Shorts/);
  await assert.rejects(AC.removeAccount(s, NOW, { id: YT }), /on the schedule/);
  await assert.rejects(AC.saveAccount(s, NOW, { id: YT, sameAs: "", posts: ["movie"] }), /off the phone/);
  await put("cancelled");
  const r = await move(s, { phone: "" });
  assert.equal(r.page.youtubePhone, undefined);
  assert.equal((await F.readSettings(s)).accounts.find((a) => a.id === YT).enabled, false);
  assert.equal((await ytLight(s)).hold, "phone");
});

test("the route needs the owner's login", async () => {
  const s = await fixture(), key = "made-up-admin-password", logins = memoryDesk();
  const call = async (headers) => (await handleEdits(new Request("https://badscandal.com/api/edits/accounts/youtube-phone", { method: "POST", headers: { origin: "https://badscandal.com", ...headers }, body: JSON.stringify({ page: "pgexample1", handle: "new-example", phone: PHONE }) }),
    { env: (k) => ({ ADMIN_KEY: key, EDITS_WORKER_TOKEN: "made-up-worker-token-0123456789", EDITS_WORKER_MODE: "mac" })[k], prod: false, store: () => s, auth: () => logins, now: () => NOW, fetch: () => Promise.resolve(new Response("")), statsStore: () => memoryDesk() })).status;
  assert.ok([401, 403].includes(await call({})));
  assert.ok([401, 403].includes(await call({ authorization: "Bearer made-up-worker-token-0123456789" })));
  assert.equal((await page(s)).youtube, "example");
  assert.equal(await call({ cookie: "__Host-bs_admin=" + (await makeSession(key, NOW)) }), 200);
  assert.equal((await page(s)).youtubePhone.handle, "new-example");
});

test("the Mac's YouTube publisher routes and the Studio pairing answer 410, with or without a key", async () => {
  const s = await fixture(), key = "made-up-admin-password", token = "made-up-worker-token-0123456789";
  const call = async (sub, headers = {}) => {
    const r = await handleEdits(new Request("https://badscandal.com/api/edits/" + sub, { method: "POST", headers: { origin: "https://badscandal.com", ...headers }, body: "{}" }),
      { env: (k) => ({ ADMIN_KEY: key, EDITS_WORKER_TOKEN: token, EDITS_WORKER_MODE: "mac" })[k], prod: true, store: () => s, auth: () => memoryDesk(), now: () => NOW, fetch: () => Promise.resolve(new Response("")), statsStore: () => memoryDesk() });
    return [r.status, (await r.json()).code];
  };
  for (const sub of ["shorts/pulse", "shorts/poll", "shorts/report", "shorts/readiness", "shorts/access", "shorts/metrics"]) {
    assert.deepEqual(await call(sub, { authorization: "Bearer " + token }), [410, "retired"], sub);
    assert.deepEqual(await call(sub), [410, "retired"], sub);
  }
  const owner = { cookie: "__Host-bs_admin=" + (await makeSession(key, NOW)) };
  for (const sub of ["accounts/studio", "accounts/confirm-phones"]) assert.deepEqual(await call(sub, owner), [410, "retired"], sub);
  assert.equal((await page(s)).studioRoute.channelId, CHANNEL, "nothing written");
});

/* ---- the calendar, and the file the phone is handed ---- */
import { room, accounts as GROUP, NOW as T0, sha } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import * as P from "../netlify/lib/posts.mjs";
const PHONE_YT = "youtube:phone-shorts";
async function composer(bytes, ytStatus = "posting") {
  const { s, send } = await room(), st = await s.get(F.STATE, { type: "json" }), set = await s.get(F.SETTINGS, { type: "json" });
  const phone = set.accounts.find((a) => a.id === GROUP[0]).phone, [pg] = await s.get(B.PAGES_KEY, { type: "json" });
  if (!(st.phones || []).some((p) => p.udid === phone)) { st.phones = [...(st.phones || []), { udid: phone, online: true }]; await s.setJSON(F.STATE, st); }
  await F.setYoutube(s, { page: pg.id, handle: "phone-shorts", phone }, T0 - 1000);
  const now = await s.get(F.STATE, { type: "json" });
  now.accounts[PHONE_YT] = { ...now.accounts[GROUP[0]], phone, status: ytStatus, warmDay: ytStatus === "posting" ? 7 : 1 };
  await s.setJSON(F.STATE, now);
  const ok = async (p) => { const r = await p, d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); return d; };
  const { name } = await ok(send("posts/upload/begin", { kind: "movie", size: bytes.length, sha256: sha(bytes) }));
  await ok(send("posts/upload/chunk?name=" + name + "&i=0", bytes));
  await ok(send("posts/upload/commit", { name, claude: true, calendar: true }));
  const [q] = await C.waiting(s, T0);
  await C.answer(s, { ...q, caption: "Example caption #test", frames: 8 }, T0);
  const req = { op: "add", edit: name, day: "2026-12-10", accounts: [...GROUP, PHONE_YT], pair: { page: pg.id, handle: "phone-shorts", source: GROUP[0], phone: true }, captionVersion: (await C.status(s, name)).draft.version };
  const attach = async (data) => {
    const i = await ok(send("posts/upload/short/begin", { name, size: data.length, sha256: sha(data) }));
    for (let k = 0; k < i.chunks; k++) await ok(send("posts/upload/short/chunk?name=" + name + "&i=" + k + "&sha256=" + sha(data), data.subarray(k * i.chunk, (k + 1) * i.chunk)));
    return ok(send("posts/upload/short/commit", { name, sha256: sha(data) }));
  };
  return { s, send, name, req, attach, page: pg.id };
}

test("calendar: a phone channel is booked third and a 16:9 video needs its 9:16 version", async () => {
  const wide = movie(1920, 1080), tall = movie(1080, 1920), x = await composer(wide);
  const slots = await F.calendarSlots(x.s, { kind: "movie", day: x.req.day, accounts: x.req.accounts, pair: x.req.pair }, T0);
  assert.ok(slots.times.length); assert.ok(slots.times.every((r) => r.length === 3 && r[0] < r[1] && r[1] < r[2]));
  const first = await F.calendar(x.s, x.req, T0);
  if (first.ok) assert.equal((await F.calendar(x.s, { ...x.req, rev: first.rev }, T0, true).catch((e) => ({ ok: false, e }))).ok, false, "no 9:16 version yet");
  assert.equal((await x.s.get("post/" + x.name + ".json", { type: "json" })).state, "ready");
  await x.attach(tall);
  const plan = await F.calendar(x.s, x.req, T0);
  assert.equal(plan.ok, true, JSON.stringify(plan)); assert.deepEqual(plan.youtube, []);
  const done = await F.calendar(x.s, { ...x.req, rev: plan.rev }, T0, true);
  assert.equal(done.ok, true, JSON.stringify(done));
  const items = (await x.s.get("farm/posts.json", { type: "json" })).items.filter((i) => i.edit === x.name).sort((a, b) => a.at - b.at);
  assert.deepEqual(items.map((i) => i.platform), ["tiktok", "instagram", "youtube"]);
  assert.ok(items.every((i) => !i.youtubePair));
  assert.ok(items[1].at - items[0].at >= 30 * 60000 && items[2].at - items[1].at >= 30 * 60000);
  /* each phone post gets its own file */
  const out = await F.sync(x.s, { accounts: [], phones: [] }, T0 + 1000), file = (pl) => out.posts.find((p) => p.account.startsWith(pl)).file;
  assert.equal(file("tiktok").sha256, sha(wide)); assert.equal(file("instagram").sha256, sha(wide));
  const yt = file("youtube"), parts = [];
  assert.equal(yt.sha256, sha(tall));
  for (let i = 0; i < yt.parts; i++) parts.push(await F.filePart(x.s, yt.name, i));
  assert.equal(sha(Buffer.concat(parts)), sha(tall));
  assert.equal(await F.filePart(x.s, yt.name, yt.parts), null);
  const doc = await x.s.get("farm/posts.json", { type: "json" });
  await x.s.setJSON("farm/posts.json", { items: doc.items.map((i) => (i.platform === "youtube" ? { ...i, status: "posted" } : i)) });
  assert.equal(await F.filePart(x.s, yt.name, 0), null, "only while its post waits");
});

test("calendar: while the channel warms up the niche still books, without YouTube and without waiting for it", async () => {
  const x = await composer(movie(1920, 1080), "warming");
  const no = await F.calendar(x.s, x.req, T0);
  assert.equal(no.ok, false); assert.match(JSON.stringify(no), /YouTube/);
  const req = { ...x.req, accounts: GROUP }, plan = await F.calendar(x.s, req, T0);
  assert.equal(plan.ok, true, JSON.stringify(plan));
  assert.equal((await F.calendar(x.s, { ...req, rev: plan.rev }, T0, true)).ok, true);
  const rec = await x.s.get("post/" + x.name + ".json", { type: "json" });
  assert.deepEqual(rec.taken.platforms, ["tiktok", "instagram"]);
});

test("calendar: a pair that no longer matches is refused, in both directions", async () => {
  const x = await composer(movie(1080, 1920));
  for (const pair of [{ ...x.req.pair, phone: undefined }, { ...x.req.pair, handle: "another" }, { ...x.req.pair, source: GROUP[1] }]) assert.equal((await F.calendar(x.s, { ...x.req, pair }, T0)).ok, false);
  await F.setYoutube(x.s, { page: x.page, phone: "" }, T0);
  assert.equal((await F.calendar(x.s, x.req, T0)).ok, false);
});

/* 29 Dec 2026 (hashtags are Luke's): the held Short takes the channel's own hashtags from the upload; a set Luke cleared
   for the channel stays cleared (no fallback to TikTok's); with none saved it takes TikTok's, and a Codex description
   loses its own tags either way. The YouTube upload bot's caption_used is what the phone types. */
test("the held Short's hashtags: the channel's own, cleared stays cleared, else TikTok's", async () => {
  for (const [saved, want] of [[{ [YT]: "" }, undefined], [undefined, "#tt1 #tt2"], [{ [YT]: "#mine" }, "#mine"], [{ [TT]: "#other" }, "#tt1 #tt2"]]) {
    const s = await fixture();
    const doc = await s.get("farm/posts.json", { type: "json" });
    Object.assign(doc.items[0], { caption: "Example caption #codexown", captionBy: "Codex", hashtags: "#tt1 #tt2" });
    await s.setJSON("farm/posts.json", doc);
    if (saved) {
      const rec = await s.get("post/" + EDIT + ".json", { type: "json" });
      await s.setJSON("post/" + EDIT + ".json", { ...rec, planner: { version: 1, hashtags: saved } });
    }
    await move(s);
    const yt = (await posts(s)).find((p) => p.platform === "youtube");
    assert.equal(yt.hashtags, want, JSON.stringify(saved));
    assert.equal(yt.caption, want ? "Example caption" : "Example caption #codexown", JSON.stringify(saved));
  }
});

test("the YouTube upload bot's caption_used is the caption the phone typed, hashtags and all", () => {
  const ff = U.farmFacts([{ edit: "e1", account: TT, platform: "tiktok", status: "posted", page: "pgexample1", caption: "Quiet words", hashtags: "#film #scene" }], "e1", "pgexample1");
  assert.equal(ff.caption_used, "Quiet words\n\n#film #scene");
  assert.equal(ff.farm.tiktok.caption, "Quiet words\n\n#film #scene");
  const old = U.farmFacts([{ edit: "e1", account: TT, platform: "tiktok", status: "posted", page: "pgexample1", caption: "Old words #film" }], "e1", "pgexample1");
  assert.equal(old.caption_used, "Old words #film", "an old post is unchanged");
  const tagsOnly = U.farmFacts([{ edit: "e1", account: TT, platform: "tiktok", status: "scheduled", page: "pgexample1", caption: "", hashtags: "#film" }], "e1", "pgexample1");
  assert.equal(tagsOnly.caption_used, "#film");
});
