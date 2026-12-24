/* A YouTube channel run by a farm phone (23 Dec 2026). What it pins:
   - one uploader: once a channel is on a phone, neither the Mac nor a browser job can be handed its Shorts, and a
     channel the Mac is uploading to right now can't be moved;
   - it warms up and posts like the page's other accounts, TikTok first;
   - only the owner moves a channel; channels the Mac keeps are refused; one channel a phone.
   Every name and key is made up. */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as R from "../netlify/lib/yt-release.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as AC from "../netlify/lib/accounts.mjs";
import { routeFor } from "../netlify/lib/mac-shorts.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-13T12:00:15Z"), H = 3600000, DAY = 24 * H;
const PHONE = "00008101-0000000000000AAA", PHONE_B = "00008101-0000000000000BBB", CHANNEL = "UC" + "a".repeat(22), EDIT = "touchme__movie-flow__test1234";
const TT = "tiktok:example", IG = "instagram:example", YT = "youtube:new-example";
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);
const saved = process.env.MAC_SHORTS_ROUTES;
afterEach(() => { if (saved === undefined) delete process.env.MAC_SHORTS_ROUTES; else process.env.MAC_SHORTS_ROUTES = saved; });

/* a page whose YouTube goes out from the Mac, with one TikTok already posted and its Short waiting for the Mac */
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
  await s.setJSON("farm/posts.json", { items: [{ id: "s123", account: TT, platform: "tiktok", page: "pgexample1", edit: EDIT, createdAt: at, status: "posted", verified: "pending", postedAt: NOW - 2000, caption: "Example caption" }] });
  await F.sync(s, { phones: [{ udid: PHONE, model: "iPhone 13", online: true }, { udid: PHONE_B, model: "iPhone 12", online: true }], accounts: [{ id: TT, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 }, { id: IG, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 }] }, NOW);
  await s.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true, accounts: [TT, IG].map((id) => ({ id, platform: id.split(":")[0], handle: "example", page: "pgexample1", phone: PHONE, enabled: true,
    warming: { ...F.cleanWarming({ searchOn: true, searchTerms: ["anime edits"] }) }, posting: F.cleanPosting({ on: true, posts: 2, everyDays: 7 }) })) });
  return s;
}
const page = async (s) => (await B.readPages(s))[0];
const release = (s, now = NOW) => U.releaseTick(s, memoryDesk(), now, { rand, send: () => assert.fail("Unexpected message"), fetchImpl: () => assert.fail("Network") });
const poll = (s, now = NOW, o = {}) => U.macPoll(s, now, { channelId: CHANNEL, claim: "a".repeat(32), privacy: "public", ...o });
const move = (s, o = {}, now = NOW) => F.setYoutube(s, { page: "pgexample1", handle: "@New-Example", phone: PHONE, ...o }, now);

test("moving a channel to a phone takes a waiting Short away from the Mac and from every by-hand list", async () => {
  const s = await fixture();
  await release(s);
  assert.equal((await U.youtubeWaiting(s, NOW)).list.length, 1, "the Mac had it");
  const r = await move(s);
  assert.equal(r.page.youtube, "New-Example");
  assert.equal(r.page.youtubePhone, true);
  const pg = await page(s);
  assert.equal(pg.studioRoute, undefined);
  assert.equal(B.accessOf(pg, "youtube").state, "waiting", "the old channel's access is not the new one's");
  for (const t of [NOW, NOW + H, NOW + DAY]) {
    await release(s, t);
    assert.equal((await poll(s, t)).job, null);
  }
  assert.equal((await U.youtubeWaiting(s, NOW)).list.length, 0);
  assert.equal(U.lauraChannels({ pages: [pg], uploads: [], issues: [], relItems: [], now: NOW }).rows.length, 0);
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", platform: "youtube", secret: "made-up" });
  assert.deepEqual([q.groups, q.needs_channel], [[], []]);
});

test("the phone wins even when a Mac route is left in the deployment settings or on the page", async () => {
  const s = await fixture();
  await move(s);
  const pg = await page(s), rec = { name: "edit-a", taken: { page: pg.id, at: NOW + 1, platforms: ["tiktok", "youtube"] } };
  const route = { channelId: CHANNEL, account: TT, privacy: "public", since: new Date(NOW - 90000).toISOString() };
  assert.equal(routeFor(rec, pg, JSON.stringify({ [pg.id]: route })), null);
  assert.equal(routeFor(rec, { ...pg, studioRoute: route }), null);
  assert.ok(routeFor(rec, { ...pg, youtubePhone: undefined, studioRoute: route }), "the same page off the phone");
  await assert.rejects(U.setStudio(s, NOW, { page: pg.id, action: "enable", handle: "New-Example", channelId: CHANNEL }, []), /off the phone first/);
});

test("a channel the Mac is uploading to right now stays with the Mac", async () => {
  const s = await fixture();
  await release(s);
  let t = NOW, job = null;
  while (!job && t < NOW + 3 * H) { t += 5 * 60000; job = (await poll(s, t)).job; }
  assert.ok(job, "claimed");
  await assert.rejects(move(s, {}, t), /upload open/);
  assert.equal((await page(s)).youtube, "example");
  assert.ok(!(await F.readSettings(s)).accounts.some((a) => a.platform === "youtube"));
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
  assert.ok(items[2].at > NOW + 6 * DAY, "not before its warm-up is done");
  assert.deepEqual((await s.get("post/edit-a.json", { type: "json" })).taken.platforms, ["tiktok", "instagram", "youtube"]);
});

test("a posted Short counts for its video, and pings nobody to upload it", async () => {
  const s = await fixture();
  await move(s);
  await F.sync(s, { phones: [{ udid: PHONE, online: true }], accounts: [TT, IG, YT].map((id) => ({ id, phone: PHONE, status: "posting", warmDay: 7, postDay: 1 })) }, NOW + 1000);
  const { items } = await F.autopost(s, { name: "edit-a", page: "pgexample1" }, NOW + 2000, {}, rand);
  const yt = items.find((i) => i.platform === "youtube");
  await s.setJSON("farm/posts.json", { items: items.map((i) => ({ ...i, caption: "Made up", status: "scheduled" })) });
  const t = yt.at + 5 * 60000, url = "https://www.youtube.com/shorts/abcdefghijk";
  const r = await F.sync(s, { accounts: [], posts: [{ item: yt.id, postedAt: yt.at + 60000, url, verified: "verified", basis: "link" }] }, t);
  assert.equal(r.youtubePing, undefined);
  const row = (await s.get("farm/posts.json", { type: "json" })).items.find((i) => i.id === yt.id);
  assert.deepEqual([row.status, row.postUrl], ["verified", url]);
});

test("a video taken before the move doesn't wait for a phone Short that was never booked", async () => {
  const s = await fixture();
  const rec = await s.get("post/" + EDIT + ".json", { type: "json" });
  assert.deepEqual(B.required(B.rowOfRecord(rec), await page(s)), ["tiktok", "instagram", "youtube"]);
  await move(s);
  const pg = await page(s);
  assert.deepEqual(B.required(B.rowOfRecord(rec), pg), ["tiktok", "instagram"]);
  assert.deepEqual(B.required({ ...B.rowOfRecord(rec), at: NOW + 1 }, pg), ["tiktok", "instagram", "youtube"]);
});

test("refusals: the Mac's channels, an unknown phone, a second channel on a phone, a taken handle", async () => {
  const s = await fixture();
  for (const handle of ["badscandal", "badscandalfanedits", "HerselfJournal"]) await assert.rejects(move(s, { handle }), /never run on a phone/);
  await assert.rejects(move(s, { handle: "" }), /@handle/);
  await assert.rejects(move(s, { phone: "00008101-NOTAPHONE" }), /farm's phones/);
  await assert.rejects(move(s, { phone: undefined }), /farm's phones/);
  await assert.rejects(F.saveSettings(s, { account: "youtube:someone" }, NOW), /on a phone in Accounts/);
  assert.equal((await page(s)).youtube, "example", "nothing changed");
  await move(s);
  await s.setJSON(B.PAGES_KEY, (await B.readPages(s)).concat({ id: "pgexample2", name: "Second", family: "movie", styles: ["movie"], tiktok: "second", warming: [] }));
  await assert.rejects(F.setYoutube(s, { page: "pgexample2", handle: "other-one", phone: PHONE }, NOW), /already runs/);
  await assert.rejects(F.setYoutube(s, { page: "pgexample2", handle: "new-example", phone: PHONE_B }, NOW), /already/);
});

test("off the phone: refused with a Short booked, then the farm stops and nothing else starts uploading", async () => {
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
  assert.equal(routeFor({ name: "x", taken: { page: "pgexample1", at: NOW, platforms: ["tiktok", "youtube"] } }, await page(s)), null);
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

test("calendar: a phone channel is booked third, never handed to the Mac, and a 16:9 video needs its 9:16 version", async () => {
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
  assert.equal((await U.youtubeWaiting(x.s, T0 + DAY)).list.length, 0);
});

test("calendar: a pair that no longer matches is refused, in both directions", async () => {
  const x = await composer(movie(1080, 1920));
  for (const pair of [{ ...x.req.pair, phone: undefined }, { ...x.req.pair, handle: "another" }, { ...x.req.pair, source: GROUP[1] }]) assert.equal((await F.calendar(x.s, { ...x.req, pair }, T0)).ok, false);
  await F.setYoutube(x.s, { page: x.page, phone: "" }, T0);
  assert.equal((await F.calendar(x.s, x.req, T0)).ok, false);
});

/* Only the authenticated listener knows the two approved API channel IDs.
   Include a stale third mapping, just as a removed channel may still have old bookings. */
async function splitPublishers(){
  const s=await fixture(), old=await page(s);
  const api=["b","c"].map((k,i)=>{
    const channelId="UC"+k.repeat(22),handle="sample_"+k;
    return {...old,id:"pgsample"+i,tiktok:handle,instagram:handle,youtube:handle,
      access:{youtube:{state:"ok",handle,channelId}},
      studioRoute:{...old.studioRoute,account:"tiktok:"+handle,handle,channelId}};
  });
  await s.setJSON(B.PAGES_KEY,[old,...api]);
  const ids=api.map(x=>x.studioRoute.channelId);
  const pulse=(channels,status="ok")=>U.studioPulse(s,NOW,{channels,status,apiAccess:Object.fromEntries(channels.map(k=>[k,"ready"]))});
  assert.equal((await pulse(ids)).ok,true);
  return {s,old,api,ids,pulse};
}
test("a stale third route cannot take a Short or create a Calendar upload, even before phone setup",async()=>{
  const {s,old,api,ids,pulse}=await splitPublishers();
  const view=await U.youtubeView(s,NOW);
  assert.deepEqual(view.channels.map(c=>c.delivery),["setup","api","api"]);
  assert.ok(!view.channels[0].studio && !view.channels[0].api);
  assert.ok(!view.rows.some(r=>r.page===old.id && r.status==="scheduled"));
  assert.equal((await U.youtubeWaiting(s,NOW)).list.length,0);
  await release(s);
  assert.equal((await poll(s,NOW+H)).job,null);
  await assert.rejects(U.setStudio(s,NOW,{action:"enable",page:old.id,handle:old.youtube,channelId:CHANNEL},[]),/iPhone/);
  await assert.rejects(move(s,{page:api[0].id}),/API/);
  for(const fake of [[...ids,CHANNEL],[CHANNEL,ids[0]],[CHANNEL]])assert.ok((await pulse(fake)).error);
  assert.equal((await pulse(ids.slice(0,1),"stale")).ok,true);
  const partial=await U.youtubeView(s,NOW);
  assert.deepEqual(partial.channels.map(c=>c.delivery),["setup","api","api"]);
  assert.equal(partial.channels[2].api,"check");
  assert.equal((await pulse(ids)).ok,true);
  await move(s);
  const after=await U.youtubeView(s,NOW);
  assert.deepEqual(after.channels.map(c=>c.delivery),["iphone","api","api"]);
  assert.ok(!after.rows.some(r=>r.page===old.id && r.status==="scheduled"));
});
test("approved API routes survive a check-in while a new channel defaults to phone setup",async()=>{
  const {s,old,api,ids,pulse}=await splitPublishers();
  const fresh={id:"pgfresh",youtube:"sample_fresh",tiktok:"sample_fresh",family:"anime",name:"New"};
  await s.setJSON(B.PAGES_KEY,[old,...api,fresh]);
  assert.equal((await pulse(ids)).ok,true);
  const result=await U.youtubeView(s,NOW);
  assert.equal(result.channels[3].delivery,"setup");
  assert.deepEqual(result.channels.filter(c=>c.api==="ready").map(c=>c.studio.channelId),ids);
  assert.equal((await U.youtubeView(s,NOW+H)).channels[1].api,"check");
  await assert.rejects(U.setStudio(s,NOW,{page:fresh.id,action:"enable",handle:fresh.youtube,channelId:CHANNEL},[]),/iPhone/);
  await assert.rejects(U.setStudio(s,NOW,{page:api[0].id,action:"replace",nextChannelId:CHANNEL},[]),/API/);
});
