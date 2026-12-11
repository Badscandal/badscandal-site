/* HQ: her photos & videos go to the Female power (English) niche BY DEFAULT (11 Dec 2026). Luke: "the female power niche
   (english) it still doesnt include herself video's her aphotos & videos it just shows us as nothing i don't want to
   change a setting just make it work". A niche gets them when herPhotos === true, or when herPhotos was never set and
   it posts Female power (English) and isn't "Not set yet"; only an explicit herPhotos === false keeps them away. Her
   edits were in the Library all along (the Female power (English) bank): only their card had nothing to press.
   Every name, handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-11T18:00:00Z");
const H = 3600000;
const pg = (id, styles, tt, ig, o = {}) => ({ id, family: styles[0], styles, name: "Made-up " + id, tiktok: tt, instagram: ig, youtube: "", warming: [], runBy: "", freq: {}, retired: false, ...o });
const JOURNAL = pg("pgmadeuphd01", ["stock"], "made_up_dtok", "made_up_dgram");
const BLUE = pg("pgmadeupbl01", ["stock"], "made_up_btok", "made_up_bgram", { notSet: true });
const MOVIES = pg("pgmadeupmv02", ["movie"], "made_up_mtok2", "made_up_mgram2");
const rec = (name, o = {}) => ({ name, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "loveyou", fileName: "VID_1.mp4", readyAt: NOW - H, presetId: null, ...o });
const HERS1 = rec("loveyou__hj-photo__0a1b2c61", { style: "hj-photo" });
const HERS2 = rec("loveyou__hj-photo__0a1b2c62", { style: "hj-photo" });
async function filled(pages) {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, pages);
  for (const r of [HERS1, HERS2]) { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", new Uint8Array(10).fill(7)); }
  return store;
}

test("the one rule: on when ticked, or by default for a Female power (English) niche never set; off only when turned off", () => {
  assert.equal(B.getsHers(JOURNAL), true, "never set, posts Female power (English)");
  assert.equal(B.hersByDefault(JOURNAL), true);
  assert.equal(B.getsHers({ ...JOURNAL, herPhotos: false }), false, "turned off");
  assert.equal(B.getsHers({ ...MOVIES, herPhotos: true }), true);
  assert.equal(B.getsHers(MOVIES), false);
  assert.equal(B.getsHers(BLUE), false, "Not set yet gets nothing");
  assert.equal(B.getsHers({ ...JOURNAL, retired: true }), false);
  assert.equal(B.mayTake(JOURNAL, HERS1, "stock", [JOURNAL]), true);
  assert.deepEqual([B.pageOut(JOURNAL).herPhotos, B.pageOut(JOURNAL).herDefault], [true, true]);
});

test("the take, the list and Laura: her two edits go to the Female power (English) niche with nothing to set", async () => {
  const store = await filled([JOURNAL, BLUE, MOVIES]);
  const list = await P.listPosts(store, NOW, {});
  assert.equal(list.hersLine, undefined, "no 'nobody gets these' line");
  assert.equal(list.items.filter((x) => x.hers && x.group === "stock").length, 2, "both are in the Female power (English) bank");
  await assert.rejects(P.take(store, { name: HERS1.name, page: BLUE.id, by: "Luke" }, NOW));
  for (const r of [HERS1, HERS2]) assert.equal((await P.take(store, { name: r.name, page: JOURNAL.id, by: "Luke" }, NOW)).taken.page, JOURNAL.id);
  assert.deepEqual(U.needsChannel([JOURNAL, BLUE, MOVIES]).map((g) => g.group).includes("stock"), true, "Review still waits for a confirmed YouTube, as before");
});

test("turned off in Accounts: stored as false, and her edits are refused there", async () => {
  const store = await filled([JOURNAL]);
  const off = await B.setHerPhotos(store, NOW, { id: JOURNAL.id, on: false });
  assert.equal(off.herPhotos, false);
  await assert.rejects(P.take(store, { name: HERS1.name, page: JOURNAL.id, by: "Luke" }, NOW), /never get her photos/);
  const on = await B.setHerPhotos(store, NOW, { id: JOURNAL.id, on: true });
  assert.equal(on.herPhotos, true);
});

/* ---------- the page ---------- */
function page() {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: { name: "Luke", role: "admin", owner: true }, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state() };
}
const ITEM = (o = {}) => ({ id: HERS1.name, fileName: "a.mp4", size: 10, group: "stock", family: "stock", readyAt: NOW - H, title: "Love you", hers: true, ...o });
const POSTS = (pages) => ({ items: [ITEM()], banks: [{ id: "stock", name: "Female power (English)", threshold: 0 }], groups: [{ key: "stock", label: "Female power (English)" }], pages: pages.map(B.pageOut), taken: [] });
const PH = "00000000-MADEUP0000001";
const acc = (id, page) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page, phone: PH, enabled: true, paused: false, trackOnly: false, autoPaused: false, needs: "", status: "warming",
  warmDay: 2, warmDaysNeeded: 7, postDay: 0, scheduled: 0, posted: 0, posting: { posts: 1, everyDays: 1 } });
const FARM = () => ({ now: NOW, timezone: "Europe/Dublin", online: true, needs: [], counts: {}, activity: [], schedule: [], phones: [{ udid: PH, name: "Farm 1", online: true, busy: null }],
  accounts: [acc("tiktok:made_up_dtok", JOURNAL.id), acc("instagram:made_up_dgram", JOURNAL.id), acc("tiktok:made_up_btok", BLUE.id), acc("instagram:made_up_bgram", BLUE.id)] });

test("page: her card is the normal Schedule card for the Female power (English) niche: no 'nobody gets these', no pick", () => {
  const { H, st } = page();
  st.farm = FARM();
  st.posts = POSTS([JOURNAL, BLUE, MOVIES]);
  const h = H.postActs(ITEM());
  assert.doesNotMatch(h, /no niche gets these|data-pkpick|Open Accounts/);
  assert.match(h, /data-fmauto=/);
  assert.deepEqual(Array.from(H.schedAccounts(ITEM()), (r) => r.id), ["tiktok:made_up_dtok", "instagram:made_up_dgram"]);
  /* two niches qualify by default: both are offered, as for the stock edits */
  const TWO = pg("pgmadeuptw01", ["stock"], "made_up_wtok", "made_up_wgram");
  st.posts = POSTS([JOURNAL, TWO]);
  st.farm = { ...FARM(), accounts: FARM().accounts.slice(0, 2).concat([acc("tiktok:made_up_wtok", TWO.id), acc("instagram:made_up_wgram", TWO.id)]) };
  assert.deepEqual(Array.from(H.schedAccounts(ITEM()), (r) => r.id).sort(), ["instagram:made_up_dgram", "instagram:made_up_wgram", "tiktok:made_up_dtok", "tiktok:made_up_wtok"]);
  /* Accounts says why it is on */
  assert.match(H.herRowHtml(B.pageOut(JOURNAL)), /On because it posts Female power \(English\)/);
  assert.match(H.herRowHtml(B.pageOut({ ...JOURNAL, herPhotos: false })), /Turned off/);
});
