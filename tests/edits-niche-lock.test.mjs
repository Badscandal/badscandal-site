/* HQ: each niche's content locked to its own accounts (11 Dec 2026). Luke: "movie edits is locked to the correct accounts
   i wanna do the same with these, that once an instagram account and tiktok account exist in one type of content it asks
   lock to these accounts and that niche is locked in, laura will then auto sort the youtube and do the same thing there"
   and "i just schedled for herself journal make sure that laura see's the correct youtube channel and logs her post there".
   What it pins:
   - page.locked (POST pages/lock {id, type, on}: Luke's own login, same origin, ?sample=1 writes nothing; a TikTok AND an
     Instagram needed); a type locked to niches goes only to them: the take (Ready, the farm), the Library's choices,
     Review's channel lock and Laura's lists; her photos & videos keep their herPhotos lock;
   - channel_access ok on a niche: its edits already taken in the last 7 days, still in HQ, now wait for that channel.
   Every name, handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as People from "../netlify/lib/people.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-11T15:00:00Z");
const H = 3600000;
const ADMIN = "made-up-admin-password";
const ORIGIN = "https://badscandal.com";
const ENV = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: "made-up-worker-token-0123456789", EDITS_WORKER_MODE: "mac" })[k];
const LOGINS = memoryDesk();
const HELPER = await (async () => {
  const { person } = await People.addPerson(LOGINS, NOW - H, { name: "Lilian", email: "helper@example.com", role: "admin" });
  const { token } = await People.newLink(LOGINS, NOW - H, { id: person.id });
  return People.setPassword(LOGINS, NOW - H, { token, password: "a made up password 1" });
})();
async function call(path, { method = "POST", body, store, as = null, cookie = true, origin = ORIGIN } = {}) {
  const h = {};
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW, as ? { id: as.id, pv: as.pv } : null));
  if (method !== "GET" && origin) h.origin = origin;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null || method === "GET" ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: ENV, prod: false, store: () => store, auth: () => LOGINS, drive: null, now: () => NOW, fetch: () => { throw new Error("no network in tests"); }, stats: () => memoryDesk(), after: () => {} });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const pg = (id, styles, handle, o = {}) => ({ id, family: styles[0], styles, name: "Made-up " + handle, tiktok: handle, instagram: handle, youtube: "", warming: [], runBy: "", freq: {}, retired: false, ...o });
/* 11 Dec 2026 (hers-default; intended change): a Female power (English) niche now gets her photos & videos BY DEFAULT
   (herPhotos never set). These fixtures start explicitly turned off (herPhotos: false), the state the tests below check;
   the default itself is pinned in tests/edits-hers-default.test.mjs */
const POWER = pg("pgmadeupfp01", ["stock"], "made_up_power", { herPhotos: false });
const JOURNAL = pg("pgmadeuphj01", ["stock"], "made_up_journal", { herPhotos: true });
const MOVIES = pg("pgmadeupmv01", ["movie"], "made_up_movies");
const HALF = pg("pgmadeuphf01", ["stock"], "made_up_half", { instagram: "" });
const rec = (name, o = {}) => ({ name, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "loveyou", fileName: "VID_1.mp4", readyAt: NOW - H, presetId: null, ...o });
const STOCK = rec("loveyou__stock-badgirl__0a1b2c3e", { style: "stock-badgirl" });
const STOCK2 = rec("loveyou__stock-badgirl__0a1b2c3f", { style: "stock-badgirl" });
const HERS = rec("loveyou__hj-photo__0a1b2c3d", { style: "hj-photo" });
const MOVIE = rec("touchme__movie-dialogue__0a1b2c40", { style: "movie-dialogue", song: "touchme" });
async function filled({ pages = [POWER, JOURNAL, MOVIES, HALF], recs = [STOCK, STOCK2, HERS, MOVIE] } = {}) {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, pages);
  for (const r of recs) { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", new Uint8Array(10).fill(7)); }
  return store;
}
const lock = (store, id, type, on = true, o = {}) => call("/api/edits/pages/lock", { body: { id, type, on }, store, ...o });
const take = (store, name, page) => P.take(store, { name, page, by: "Luke" }, NOW);

test("pages/lock: Luke's own login, same origin; a TikTok and an Instagram needed; only a type the niche posts; ?sample=1 writes nothing; unlock", async () => {
  const store = await filled();
  const before = JSON.stringify(await store.get(B.PAGES_KEY, { type: "json" }));
  assert.equal((await lock(store, POWER.id, "stock", true, { as: HELPER })).j.code, "owner_only");
  assert.equal((await lock(store, POWER.id, "stock", true, { cookie: false })).s, 401);
  assert.equal((await lock(store, POWER.id, "stock", true, { origin: "https://evil.example" })).s, 403);
  const sm = await call("/api/edits/pages/lock?sample=1", { body: { id: POWER.id, type: "stock", on: true }, store });
  assert.equal(sm.j.sample, true);
  assert.equal(JSON.stringify(await store.get(B.PAGES_KEY, { type: "json" })), before, "nothing written");
  const half = await lock(store, HALF.id, "stock");
  assert.equal(half.s, 409);
  assert.equal(half.j.code, "needs-both");
  assert.equal((await lock(store, POWER.id, "movie")).j.code, "not-posted");
  assert.equal((await lock(store, POWER.id, "nope")).s, 400);
  assert.equal((await lock(store, "pgnothere001", "stock")).s, 404);
  const ok = await lock(store, POWER.id, "stock");
  assert.equal(ok.s, 200, ok.text);
  assert.deepEqual(ok.j.page.locked, ["stock"]);
  /* kept through a later save of the niche (Accounts) */
  await B.savePage(store, NOW, { id: POWER.id, runBy: "Lilian" });
  assert.deepEqual(B.lockedTypes((await B.readPages(store)).find((p) => p.id === POWER.id)), ["stock"]);
  const off = await lock(store, POWER.id, "stock", false);
  assert.deepEqual(off.j.page.locked, []);
  assert.equal((await B.readPages(store)).find((p) => p.id === POWER.id).locked, undefined);
  const src = readFileSync(new URL("../netlify/functions/edits.mjs", import.meta.url), "utf8");
  assert.match(src.slice(0, src.indexOf("import ")), /POST \/api\/edits\/pages\/lock/);
});

test("the take: a locked type goes only to the niches it is locked to (409 locked, nothing moves); unlocked, every niche that posts it; movies untouched", async () => {
  const store = await filled();
  /* nothing locked: as before */
  assert.equal((await take(store, STOCK.name, JOURNAL.id)).taken.page, JOURNAL.id);
  await lock(store, POWER.id, "stock");
  await assert.rejects(take(store, STOCK2.name, JOURNAL.id), (e) => e.status === 409 && e.code === "locked" && /Female power \(English\) is locked to @made_up_power \(TikTok\) · @made_up_power \(Instagram\)\. Pick those, or unlock it in Accounts\./.test(e.message));
  await assert.rejects(take(store, STOCK2.name, HALF.id), (e) => e.code === "locked");
  assert.equal((await store.get("post/" + STOCK2.name + ".json", { type: "json" })).state, "ready");
  const r = await call("/api/edits/posts/take", { body: { name: STOCK2.name, page: JOURNAL.id }, store });
  assert.equal(r.j.code, "locked");
  assert.equal((await take(store, STOCK2.name, POWER.id)).taken.page, POWER.id);
  /* her photos & videos keep their own lock: the herPhotos niche, even with stock locked elsewhere */
  assert.equal((await take(store, HERS.name, JOURNAL.id)).taken.page, JOURNAL.id);
  assert.equal((await take(store, MOVIE.name, MOVIES.id)).taken.page, MOVIES.id);
});

test("locked to two niches: both get it (the journal's mix), the rest don't", async () => {
  const store = await filled();
  await lock(store, POWER.id, "stock");
  await lock(store, JOURNAL.id, "stock");
  const pages = await B.readPages(store);
  assert.deepEqual(pages.filter((p) => B.mayTake(p, STOCK, "stock", pages)).map((p) => p.id), [POWER.id, JOURNAL.id]);
  assert.deepEqual(B.typesFor(pages.find((p) => p.id === HALF.id), pages), [], "a niche left out gets nothing of it");
  assert.deepEqual(B.lockOffers(pages.find((p) => p.id === MOVIES.id)), ["movie"], "movies: asked");
  assert.deepEqual(B.lockOffers(pages.find((p) => p.id === HALF.id)), [], "no Instagram: not asked");
  assert.deepEqual(B.lockOffers(pages.find((p) => p.id === POWER.id)), [], "already locked: not asked");
});

test("the farm: ticked accounts of a niche the type isn't locked to are refused", async () => {
  const store = await filled();
  await lock(store, POWER.id, "stock");
  const A = (id, page) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page, enabled: true, paused: false });
  await store.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, accounts: [A("tiktok:made_up_power", POWER.id), A("instagram:made_up_half", HALF.id), A("tiktok:made_up_half", HALF.id)] });
  await assert.rejects(F.autopost(store, { name: STOCK.name, accounts: ["tiktok:made_up_power", "instagram:made_up_half"] }, NOW, {}, () => 0.5), (e) => e.code === "locked");
  await assert.rejects(F.autopost(store, { name: STOCK.name, page: HALF.id }, NOW, {}, () => 0.5), (e) => e.code === "locked");
  assert.equal((await store.get("post/" + STOCK.name + ".json", { type: "json" })).state, "ready");
});

test("Review's YouTube lock follows the niche lock: a locked type needs a confirmed channel on a niche it is locked to", () => {
  const ok = { youtube: { state: "ok", by: "Laura", at: NOW, handle: "made-up-journal" } };
  const journalYt = { ...JOURNAL, youtube: "made-up-journal", access: ok };
  const groupsMissing = (pages) => U.needsChannel(pages).map((x) => x.group);
  assert.ok(!groupsMissing([POWER, journalYt, MOVIES]).includes("stock"), "unlocked: the journal's channel is enough");
  assert.ok(groupsMissing([{ ...POWER, locked: ["stock"] }, journalYt, MOVIES]).includes("stock"), "locked to a niche with no channel yet");
  assert.ok(!groupsMissing([{ ...POWER, locked: ["stock"] }, { ...journalYt, locked: ["stock"] }, MOVIES]).includes("stock"));
});

test("channel_access ok: edits taken for that niche in the last 7 days, still in HQ, now wait for its YouTube channel; Laura is given them there", async () => {
  const store = await filled({ recs: [STOCK, STOCK2, MOVIE] });
  await take(store, STOCK.name, JOURNAL.id);                       /* no YouTube on HQ yet: TikTok and Instagram only */
  await store.setJSON("post/" + STOCK2.name + ".json", { ...STOCK2, state: "taken", taken: { page: JOURNAL.id, pageName: JOURNAL.name, family: "stock", by: "Luke", at: NOW - 9 * 86400000, platforms: ["tiktok", "instagram"] } });
  await take(store, MOVIE.name, MOVIES.id);
  assert.deepEqual((await store.get("post/" + STOCK.name + ".json", { type: "json" })).taken.platforms, ["tiktok", "instagram"]);
  assert.equal((await U.youtubeWaiting(store, NOW)).list.length, 0, "nowhere to go yet");
  const r = await U.setChannelAccess(store, NOW, { bot: "Laura", platform: "youtube", page: JOURNAL.name, channel: "@made-up-journal", access: "ok" });
  assert.equal(r.channel, "@made-up-journal");
  assert.match(r.now_waiting_for_this_channel, /^1 edit already taken for Made-up made_up_journal \(TikTok\/Instagram\) now go to @made-up-journal too/);
  const now = await store.get("post/" + STOCK.name + ".json", { type: "json" });
  assert.deepEqual(now.taken.platforms, ["tiktok", "instagram", "youtube"]);
  const rows = await store.get(B.takenKey(new Date(now.taken.at).toISOString().slice(0, 7)), { type: "json" });
  assert.deepEqual(rows.find((x) => x.edit === STOCK.name).platforms, ["tiktok", "instagram", "youtube"], "the take row too");
  assert.deepEqual((await store.get("post/" + STOCK2.name + ".json", { type: "json" })).taken.platforms, ["tiktok", "instagram"], "older than 7 days: left");
  assert.deepEqual((await store.get("post/" + MOVIE.name + ".json", { type: "json" })).taken.platforms, ["tiktok", "instagram"], "another niche: left");
  const w = await U.youtubeWaiting(store, NOW);
  assert.deepEqual(w.list.map((x) => [x.rec.name, x.page.id]), [[STOCK.name, JOURNAL.id]], "Laura's channel for it is the journal's");
  /* a second confirm changes nothing */
  const again = await U.setChannelAccess(store, NOW, { bot: "Laura", platform: "youtube", page: JOURNAL.id, access: "ok" });
  assert.equal(again.now_waiting_for_this_channel, undefined);
});

test("upload_queue: each channel lists the types its niche actually gets, and the ones locked to it", async () => {
  const ok = { youtube: { state: "ok", by: "Laura", at: NOW, handle: "made-up-power" } };
  const store = await filled({ pages: [{ ...POWER, youtube: "made-up-power", access: ok, locked: ["stock"] }, { ...JOURNAL, youtube: "made-up-journal", access: { youtube: { ...ok.youtube, handle: "made-up-journal" } } }], recs: [] });
  const q = await U.uploadQueue(store, NOW, { bot: "Laura", platform: "youtube", secret: "made-up-secret" });
  const by = Object.fromEntries(q.groups.map((g) => [g.page, g]));
  assert.deepEqual(by[POWER.id].styles, ["Female power (English)"]);
  assert.deepEqual(by[POWER.id].locked_to_this_channel, ["Female power (English)"]);
  assert.deepEqual(by[JOURNAL.id].styles, [], "stock is locked elsewhere");
  assert.equal(by[JOURNAL.id].locked_to_this_channel, undefined);
});

/* ---------- the page ---------- */
function page({ me = { name: "Luke", role: "admin", owner: true } } = {}) {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state() };
}
const ITEM = (o = {}) => ({ id: STOCK.name, fileName: "a.mp4", size: 10, group: "stock", family: "stock", readyAt: NOW - H, title: "Love you", ...o });
const POSTS = (pages, o = {}) => ({ items: [ITEM()], banks: [{ id: "stock", name: "Female power (English)", threshold: 0 }], groups: [{ key: "stock", label: "Female power (English)" }], pages: pages.map(B.pageOut), taken: [], ...o });

test("page: the Library offers a locked type only to its niches (no more 'post to anyone'); unlocked, every niche that posts it", () => {
  const { H, st } = page();
  /* 11 Dec 2026 (library-pick-lock): Luke's login now sees the account pick first on a Female power (English) card until
     that type is set up; "Not now" (pickSkip) gives the plain card this test checks */
  st.pickSkip = { stock: 1 };
  st.posts = POSTS([POWER, JOURNAL]);
  let h = H.postActs(ITEM());
  assert.match(h, /made_up_power/);
  assert.match(h, /made_up_journal/);
  st.posts = POSTS([{ ...POWER, locked: ["stock"] }, JOURNAL]);
  h = H.postActs(ITEM());
  assert.match(h, /made_up_power/);
  assert.doesNotMatch(h, /made_up_journal/);
  /* her photos & videos: the herPhotos niche, whatever stock is locked to */
  const hers = H.postActs(ITEM({ id: HERS.name, hers: true }));
  assert.match(hers, /made_up_journal/);
  assert.doesNotMatch(hers, /made_up_power/);
});

test("page: Accounts asks 'Lock <type> to these accounts?' once a niche has a TikTok and an Instagram; locked shows Unlock; buttons for Luke only", () => {
  const { H } = page();
  const ask = H.lockRowHtml(B.pageOut(POWER));
  assert.match(ask, /Lock Female power \(English\) to these accounts\? <b>@made_up_power \(TikTok\) · @made_up_power \(Instagram\)<\/b>/);
  assert.match(ask, /data-aclock="pgmadeupfp01\|stock\|on"[^>]*>Yes, lock it<\/button><button type="button" class="copybtn" data-aclockno="pgmadeupfp01\|stock">Not now<\/button>/);
  assert.equal(H.lockRowHtml(B.pageOut(HALF)), "", "no Instagram: not asked");
  const locked = H.lockRowHtml(B.pageOut({ ...POWER, locked: ["stock"] }));
  assert.match(locked, /<b>Female power \(English\)<\/b> <span class="fmpill s-ok">Locked to these accounts<\/span><\/span><button type="button" class="copybtn" data-aclock="pgmadeupfp01\|stock\|off">Unlock<\/button>/);
  const lil = page({ me: { name: "Lilian", role: "admin" } }).H;
  assert.equal(lil.lockRowHtml(B.pageOut(POWER)), "");
  assert.doesNotMatch(lil.lockRowHtml(B.pageOut({ ...POWER, locked: ["stock"] })), /data-aclock/);
  assert.match(lil.lockRowHtml(B.pageOut({ ...POWER, locked: ["stock"] })), /Locked to these accounts/);
});

test("page: Ready asks too while the bank's type isn't locked anywhere; not once it is", () => {
  const { H } = page();
  assert.match(H.readyHtml(POSTS([POWER, JOURNAL])), /Lock Female power \(English\) to these accounts\? <b>@made_up_power/);
  assert.doesNotMatch(H.readyHtml(POSTS([{ ...POWER, locked: ["stock"] }, JOURNAL])), /Lock Female power \(English\) to these accounts\?/);
});
