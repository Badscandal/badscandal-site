/* HQ › Accounts v2, the server side (8 Dec 2026, netlify/lib/accounts.mjs). Luke: "let's get rid of the groups thing
   that's confusing". An account is what a person adds and changes; the page record underneath is made, changed or
   retired for them. What it pins:
   - a new account that posts its own videos gets a record of its own (never named by the person), with what it posts;
   - "same videos as" puts it on that account's record: one account per app, never two of the same app;
   - what it posts, posts a day and "not ready yet" are saved on the record, for that app only;
   - moving an account out carries its posts a day; a record with no handle left is retired, never deleted;
   - TikTok and Instagram go on the iPhone farm tied to the same record; YouTube never; @badscandal and
     @badscandalfanedits can be listed but never go on the farm;
   - remove: refused while posts are on the schedule; then the handle leaves and the farm entry is switched off;
   - an account added this way takes edits and autoposts like any other; the routes need a login, the sample saves nothing.
   Every name and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "../netlify/lib/accounts.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z");
const ADMIN = "made-up-admin-password", ORIGIN = "https://badscandal.com";
const env = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: "made-up-worker-token-0123456789", EDITS_WORKER_MODE: "mac" })[k];
const LOGINS = memoryDesk();
const live = async (store) => (await B.readPages(store)).filter((p) => !p.retired);
const farmAcc = async (store, id) => (await F.readSettings(store)).accounts.find((a) => a.id === id) || null;
async function fresh() { const s = memoryDesk(); await s.setJSON("banks/pages.json", []); await s.setJSON("farm/settings.json", { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, accounts: [], seeded: true }); return s; }
async function refused(fn, re, status) {
  let err = null;
  try { await fn(); } catch (e) { err = e; }
  assert.ok(err, "it should be refused");
  assert.match(err.message, re);
  if (status) assert.equal(err.status, status);
  return err;
}
async function call(path, { method = "GET", body, cookie = true, store } = {}) {
  const h = {};
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW));
  if (method === "POST") h.origin = ORIGIN;
  const res = await handleEdits(new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) }),
    { env, prod: false, store: () => store, auth: () => LOGINS, now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  let j = null; try { j = await res.json(); } catch {}
  return { s: res.status, j };
}

test("a new account that posts its own videos: a record of its own, what it posts, and its place on the iPhone farm", async () => {
  const store = await fresh();
  const r = await A.saveAccount(store, NOW, { platform: "tiktok", handle: "@Made_Up_Edits", posts: ["movie"] });
  assert.equal(r.account.id, "tiktok:made_up_edits");
  assert.deepEqual(r.account.posts, ["movie"]);
  assert.deepEqual(r.account.sameAs, []);
  assert.equal(r.account.onFarm, true);
  const pages = await live(store);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].tiktok, "Made_Up_Edits");
  assert.equal(pages[0].name, "@Made_Up_Edits", "named for the person, never asked for");
  const fa = await farmAcc(store, "tiktok:made_up_edits");
  assert.equal(fa.page, pages[0].id);
  assert.equal(fa.enabled, true);
  assert.equal(fa.warming.daysNeeded, 7, "a new account warms 7 days");
  assert.equal(fa.posting.everyDays, 7, "then one post a week");
  /* nothing to post = refused in a sentence; twice = said */
  await refused(() => A.saveAccount(store, NOW, { platform: "instagram", handle: "made_up_two" }), /Pick what it posts/);
  await refused(() => A.saveAccount(store, NOW, { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] }), /already in HQ/, 409);
  await refused(() => A.saveAccount(store, NOW, { platform: "tiktok", handle: "", posts: ["movie"] }), /Type its @handle/);
  await refused(() => A.saveAccount(store, NOW, { platform: "facebook", handle: "made_up", posts: ["movie"] }), /Which app/);
});

test("same videos as: one account per app on the same record; YouTube is never on the farm; posts a day is per app", async () => {
  const store = await fresh();
  const tt = (await A.saveAccount(store, NOW, { platform: "tiktok", handle: "made_up_edits", posts: ["movie", "stock"] })).account;
  const ig = (await A.saveAccount(store, NOW + 1, { platform: "instagram", handle: "made_up_fans", sameAs: tt.id })).account;
  assert.equal(ig.set, tt.set, "the same record underneath");
  assert.deepEqual(ig.posts, ["movie", "stock"], "it posts what that account posts");
  assert.deepEqual(ig.sameAs.map((x) => x.id), ["tiktok:made_up_edits"]);
  assert.equal((await farmAcc(store, "instagram:made_up_fans")).page, tt.set);
  const yt = (await A.saveAccount(store, NOW + 2, { platform: "youtube", handle: "made-up-shorts", sameAs: ig.id, perDay: 2 })).account;
  assert.equal(yt.set, tt.set);
  assert.equal(yt.perDay, 2);
  assert.equal(yt.onFarm, false);
  assert.equal(await farmAcc(store, "youtube:made-up-shorts"), null);
  const [page] = await live(store);
  assert.deepEqual([page.tiktok, page.instagram, page.youtube], ["made_up_edits", "made_up_fans", "made-up-shorts"]);
  assert.deepEqual(B.freqClean(page), { youtube: 2 });
  assert.equal(B.accessOf(page).state, "waiting", "Laura still has to confirm the channel");
  /* never two of one app on the same videos */
  await refused(() => A.saveAccount(store, NOW + 3, { platform: "tiktok", handle: "made_up_second", sameAs: tt.id }), /Two TikTok accounts never post the same videos/, 409);
  await refused(() => A.saveAccount(store, NOW + 3, { platform: "instagram", handle: "made_up_third", sameAs: tt.id }), /already shares its videos with @made_up_fans on Instagram/, 409);
  await refused(() => A.saveAccount(store, NOW + 3, { platform: "instagram", handle: "made_up_third", sameAs: "tiktok:nobody_here" }), /isn't in HQ any more/, 404);
  await refused(() => A.saveAccount(store, NOW + 3, { platform: "youtube", handle: "made_up_yt", posts: ["movie"], farm: true }), /YouTube is Laura's/);
  assert.equal((await live(store)).length, 1, "a refusal makes nothing");
});

test("settings on an account that is here: what it posts, posts a day, not ready yet, run by", async () => {
  const store = await fresh();
  const tt = (await A.saveAccount(store, NOW, { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] })).account;
  await A.saveAccount(store, NOW + 1, { platform: "youtube", handle: "made_up_shorts", sameAs: tt.id });
  const r = await A.saveAccount(store, NOW + 2, { id: "youtube:made_up_shorts", posts: ["movie", "lines"], perDay: 3, notReady: true, runBy: "Laura" });
  assert.deepEqual(r.account.posts, ["movie", "lines"]);
  assert.equal(r.account.perDay, 3);
  assert.equal(r.account.notReady, true);
  const [page] = await live(store);
  assert.deepEqual(B.stylesOf(page), ["movie", "lines"], "the accounts that share videos share what they post");
  assert.deepEqual(B.warmingOf(page), ["youtube"], "only that app is marked not ready");
  assert.equal(page.runBy, "Laura");
  const back = await A.saveAccount(store, NOW + 3, { id: "youtube:made_up_shorts", perDay: 0, notReady: false });
  assert.equal(back.account.perDay, 0);
  assert.deepEqual(B.freqClean((await live(store))[0]), {});
  assert.deepEqual(B.warmingOf((await live(store))[0]), []);
  await refused(() => A.saveAccount(store, NOW + 4, { id: "youtube:made_up_shorts", perDay: 99 }), /whole number from 0 to 10/);
  await refused(() => A.saveAccount(store, NOW + 4, { id: "youtube:made_up_shorts", posts: ["nope"] }), /Styles/);
  await refused(() => A.saveAccount(store, NOW + 4, { id: "not an id" }), /Which account/);
});

test("moving an account: out to its own videos, or over to another account's; an emptied record is retired, not deleted", async () => {
  const store = await fresh();
  const tt = (await A.saveAccount(store, NOW, { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] })).account;
  await A.saveAccount(store, NOW + 1, { platform: "youtube", handle: "made_up_shorts", sameAs: tt.id, perDay: 2 });
  /* YouTube leaves to post its own videos: a new record, the same styles, its posts a day carried */
  const out = (await A.saveAccount(store, NOW + 2, { id: "youtube:made_up_shorts", sameAs: "" })).account;
  assert.notEqual(out.set, tt.set);
  assert.deepEqual(out.posts, ["movie"]);
  assert.equal(out.perDay, 2);
  let pages = await live(store);
  assert.equal(pages.length, 2);
  assert.equal(pages.find((p) => p.id === tt.set).youtube, "");
  assert.deepEqual(B.freqClean(pages.find((p) => p.id === tt.set)), {}, "the old record forgets that app's posts a day");
  /* already on its own: nothing moves */
  const same = (await A.saveAccount(store, NOW + 3, { id: "youtube:made_up_shorts", sameAs: "" })).account;
  assert.equal(same.set, out.set);
  /* the TikTok joins the YouTube: its old record has no handle left and is retired; the farm follows */
  const moved = (await A.saveAccount(store, NOW + 4, { id: tt.id, sameAs: "youtube:made_up_shorts" })).account;
  assert.equal(moved.set, out.set);
  pages = await B.readPages(store);
  assert.equal(pages.find((p) => p.id === tt.set).retired, true);
  assert.equal(pages.filter((p) => !p.retired).length, 1);
  assert.equal((await farmAcc(store, tt.id)).page, out.set);
  /* a move that can't land puts the account back where it was */
  const other = (await A.saveAccount(store, NOW + 5, { platform: "tiktok", handle: "made_up_other", posts: ["stock"] })).account;
  await refused(() => A.saveAccount(store, NOW + 6, { id: "youtube:made_up_shorts", sameAs: other.id, posts: ["nope"] }), /Styles/);
  assert.equal(A.holderOf(await live(store), "youtube", "made_up_shorts").id, out.set, "still where it was");
});

test("the main accounts can be listed but never go on the farm; by hand is a choice for the others", async () => {
  const store = await fresh();
  const main = (await A.saveAccount(store, NOW, { platform: "tiktok", handle: "badscandal", posts: ["movie"] })).account;
  assert.equal(main.neverFarm, true);
  assert.equal(main.onFarm, false);
  assert.equal(await farmAcc(store, "tiktok:badscandal"), null);
  await refused(() => A.saveAccount(store, NOW + 1, { id: "tiktok:badscandal", farm: true }), /never run by the farm/, 403);
  await refused(() => A.saveAccount(store, NOW + 1, { platform: "instagram", handle: "badscandalfanedits", posts: ["movie"], farm: true }), /never run by the farm/, 403);
  const hand = (await A.saveAccount(store, NOW + 2, { platform: "instagram", handle: "made_up_byhand", posts: ["stock"], farm: false })).account;
  assert.equal(hand.onFarm, false);
  assert.equal(await farmAcc(store, "instagram:made_up_byhand"), null, "by hand makes no farm entry");
  const on = (await A.saveAccount(store, NOW + 3, { id: hand.id, farm: true })).account;
  assert.equal(on.onFarm, true);
  assert.equal((await farmAcc(store, hand.id)).page, hand.set);
  const off = (await A.saveAccount(store, NOW + 4, { id: hand.id, farm: false })).account;
  assert.equal(off.onFarm, false);
  assert.equal((await farmAcc(store, hand.id)).enabled, false);
});

test("an account added this way takes an edit and autoposts; remove is refused while a post is scheduled", async () => {
  const store = await fresh();
  const tt = (await A.saveAccount(store, NOW, { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] })).account;
  await A.saveAccount(store, NOW + 1, { platform: "instagram", handle: "made_up_fans", sameAs: tt.id });
  await store.setJSON("post/edit-a.json", { name: "edit-a", state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "touchme", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - 3600000, presetId: null });
  await store.set("postpart/edit-a/0", new Uint8Array(10).fill(7));
  const PH = "00008101-0000000000000AAA";
  for (const id of [tt.id, "instagram:made_up_fans"]) await F.saveSettings(store, { account: id, phone: PH, warming: { daysNeeded: 0 } }, NOW);
  await F.sync(store, { phones: [{ udid: PH, model: "iPhone 12", online: true, battery: 90, wifi: false }], accounts: [tt.id, "instagram:made_up_fans"].map((id) => ({ id, phone: PH, status: "posting", warmDay: 7, postDay: 0 })) }, NOW);
  const r = await F.autopost(store, { name: "edit-a", page: tt.set }, NOW, {});
  assert.deepEqual(r.items.map((x) => x.platform), ["tiktok", "instagram"], "TikTok first, then Instagram");
  await refused(() => A.removeAccount(store, NOW + 5, { id: tt.id }), /still has 1 post on the schedule\. Cancel it first/, 409);
  assert.equal((await live(store))[0].tiktok, "made_up_edits", "nothing was taken out");
  /* once its post is cancelled it can go: the handle leaves, the farm entry is switched off and tied to nothing */
  await F.cancel(store, { item: r.items[0].id }, NOW + 6, "Luke");
  const gone = await A.removeAccount(store, NOW + 7, { id: tt.id });
  assert.equal(gone.removed, tt.id);
  const [page] = await live(store);
  assert.equal(page.tiktok, "");
  assert.equal(page.instagram, "made_up_fans", "the account it shared videos with stays");
  const fa = await farmAcc(store, tt.id);
  assert.equal(fa.enabled, false);
  assert.equal(fa.page, null);
  await refused(() => A.removeAccount(store, NOW + 8, { id: "youtube:nobody_here" }), /isn't in HQ any more/, 404);
});

test("removing the last account retires its record (old takes still point at it)", async () => {
  const store = await fresh();
  const yt = (await A.saveAccount(store, NOW, { platform: "youtube", handle: "made_up_shorts", posts: ["lines"] })).account;
  await A.removeAccount(store, NOW + 1, { id: yt.id });
  const pages = await B.readPages(store);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].retired, true);
  /* the handle is free again */
  const again = (await A.saveAccount(store, NOW + 2, { platform: "youtube", handle: "made_up_shorts", posts: ["lines"] })).account;
  assert.notEqual(again.set, yt.set);
});

test("routes: accounts/save and accounts/remove need a login; the sample saves nothing", async () => {
  const store = await fresh();
  assert.equal((await call("/api/edits/accounts/save", { method: "POST", cookie: false, body: { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] }, store })).s, 401);
  const s = await call("/api/edits/accounts/save?sample=1", { method: "POST", body: { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] }, store });
  assert.equal(s.j.sample, true);
  assert.equal((await live(store)).length, 0);
  const ok = await call("/api/edits/accounts/save", { method: "POST", body: { platform: "tiktok", handle: "made_up_edits", posts: ["movie"] }, store });
  assert.equal(ok.s, 200);
  assert.equal(ok.j.account.id, "tiktok:made_up_edits");
  const bad = await call("/api/edits/accounts/save", { method: "POST", body: { platform: "tiktok", handle: "x", posts: ["movie"] }, store });
  assert.equal(bad.s, 400);
  assert.match(bad.j.error, /TikTok handle/);
  /* the list the page draws from: setup's pages and the farm's accounts both carry it */
  const su = await call("/api/edits/setup", { store });
  assert.equal(su.j.pages[0].tiktok, "made_up_edits");
  const ov = await call("/api/edits/farm/overview", { store });
  assert.equal(ov.j.accounts[0].id, "tiktok:made_up_edits");
  const rm = await call("/api/edits/accounts/remove", { method: "POST", body: { id: "tiktok:made_up_edits" }, store });
  assert.equal(rm.s, 200);
  assert.equal((await live(store)).length, 0);
});
