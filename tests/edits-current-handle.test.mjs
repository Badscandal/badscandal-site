/* HQ: an account is shown by its CURRENT handle (11 Dec 2026). Luke: "tiktok in the review section on female power still
   shows the old handle, that needs to be fixed". An account's id never changes (platform:the handle it was added with); the
   farm keeps its current handle (farm/settings.json accounts[].handle). Every line a person or a bot reads says the
   current one, refusals included; ids, matching and keys stay as they are. Every handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-11T15:00:00Z");
const OLD = "tiktok:made_up_old";
const PAGE = { id: "pgmadeupre01", family: "stock", styles: ["stock"], name: "@made_up_old (TikTok)", tiktok: "made_up_old", instagram: "made_up_gram", youtube: "made-up-tube", warming: [], runBy: "", freq: {}, retired: false,
  access: { youtube: { state: "ok", by: "Laura", at: NOW, handle: "made-up-tube" } } };
const OTHER = { id: "pgmadeupot01", family: "stock", styles: ["stock"], name: "Other", tiktok: "made_up_other", instagram: "made_up_other2", youtube: "", warming: [], runBy: "", freq: {}, retired: false };
const ACC = (id, page, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page, enabled: true, paused: false, ...o });
const SETTINGS = { timezone: "Europe/Dublin", tzMoved: true, accounts: [ACC(OLD, PAGE.id, { handle: "made_up_new", paused: true }), ACC("instagram:made_up_gram", PAGE.id), ACC("tiktok:made_up_other", OTHER.id)] };
const rec = (name, o = {}) => ({ name, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "touchme", fileName: "VID_1.mp4", readyAt: NOW - 3600000, presetId: null, ...o });
const MOVIE = rec("touchme__movie-dialogue__0a1b2c41", { style: "movie-dialogue" });
const STOCK = rec("loveyou__stock-badgirl__0a1b2c42", { style: "stock-badgirl", song: "loveyou" });
async function filled() {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, [PAGE, OTHER]);
  await store.setJSON(F.SETTINGS, SETTINGS);
  for (const r of [MOVIE, STOCK]) { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", new Uint8Array(10).fill(7)); }
  return store;
}

test("the helpers: the current handle by id; the id's own handle only when none is known; the niche's stored name shown with it", () => {
  const names = B.handleNames(SETTINGS.accounts);
  assert.equal(B.shownHandle(PAGE, "tiktok", names), "made_up_new");
  assert.equal(B.shownHandle(PAGE, "instagram", names), "made_up_gram");
  assert.equal(B.shownHandle(PAGE, "youtube", names), "made-up-tube");
  assert.equal(B.shownHandle(PAGE, "tiktok", {}), "made_up_old", "no farm record: what the page has");
  assert.equal(B.handleOfId(OLD, names), "made_up_new");
  assert.equal(B.handleOfId("tiktok:made_up_unknown", names), "made_up_unknown");
  assert.equal(B.shownName(PAGE, names), "@made_up_new (TikTok)");
  assert.equal(B.shownName({ ...PAGE, name: "@made_up_old_two" }, names), "@made_up_old_two", "only the whole handle");
  assert.ok(B.nameMatches(PAGE, "@made_up_new (TikTok)", names) && B.nameMatches(PAGE, "@made_up_old (TikTok)", names));
  assert.equal(F.accLabel(OLD, SETTINGS.accounts), "@made_up_new (TikTok)");
  assert.equal(F.accLabel(OLD, SETTINGS.accounts[0]), "@made_up_new (TikTok)");
  assert.equal(F.accLabel(OLD), "@made_up_old (TikTok)");
});

test("refusals say the current handle: the take, the farm; the id still matches", async () => {
  const store = await filled();
  await assert.rejects(P.take(store, { name: MOVIE.name, page: PAGE.id, by: "Luke" }, NOW), /^EditsError: @made_up_new \(TikTok\) · @made_up_gram \(Instagram\) · @made-up-tube \(YouTube\) don't post Movie edits/);
  await assert.rejects(F.autopost(store, { name: STOCK.name, accounts: [OLD] }, NOW, {}, () => 0.5), /@made_up_new \(TikTok\) is paused/);
  const t = await P.take(store, { name: STOCK.name, page: PAGE.id, by: "Luke" }, NOW);
  assert.equal(t.taken.page, PAGE.id);
  const again = await P.take(store, { name: STOCK.name, page: OTHER.id, by: "Luke" }, NOW).catch((e) => e);
  assert.match(again.message, /just took this one for @made_up_new \(TikTok\)/);
  assert.deepEqual((await F.readSettings(store)).accounts.map((a) => a.id), [OLD, "instagram:made_up_gram", "tiktok:made_up_other"], "ids unchanged");
});

test("Ready's list and the YouTube list show the current handle; Laura can name the niche either way", async () => {
  const store = await filled();
  const list = await P.listPosts(store, NOW, {});
  assert.deepEqual(list.pages.find((p) => p.id === PAGE.id).shown, { tiktok: "made_up_new", instagram: "made_up_gram", youtube: "made-up-tube" });
  assert.equal(list.pages.find((p) => p.id === PAGE.id).tiktok, "made_up_old", "the stored handle stays (it is the key)");
  /* 26 Dec 2026: her queue lists no uploads (phones post YouTube); the niche list still shows the current handle */
  const q = await U.uploadQueue(store, NOW, { bot: "Laura", platform: "youtube", secret: "made-up-secret" });
  assert.doesNotMatch(JSON.stringify(q), /made_up_old/);
  const v = U.lauraChannels({ pages: await B.readPages(store), names: B.handleNames(SETTINGS.accounts) });
  assert.equal(v.rows.find((r) => r.page === PAGE.id).niche, "@made_up_new (TikTok)");
  const r = await U.setChannelAccess(store, NOW, { bot: "Laura", platform: "youtube", page: "@made_up_new (TikTok)", access: "ok" });
  assert.equal(r.page, PAGE.id);
  const ff = U.farmFacts([{ edit: "e1", account: OLD, platform: "tiktok", status: "posted", page: PAGE.id }], "e1", PAGE.id, B.handleNames(SETTINGS.accounts));
  assert.equal(ff.farm.tiktok.account, "@made_up_new");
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

test("page: the Library's choice, the niche's name and the account rows say the current handle", () => {
  const { H, st } = page();
  /* 11 Dec 2026 (library-pick-lock): Luke's login now sees the account pick first on a Female power (English) card until
     that type is set up; "Not now" (pickSkip) gives the plain card this test checks */
  st.pickSkip = { stock: 1 };
  const shown = { ...B.pageOut(PAGE), shown: { tiktok: "made_up_new", instagram: "made_up_gram", youtube: "made-up-tube" } };
  st.posts = { items: [], banks: [], groups: [], pages: [shown, B.pageOut(OTHER)], taken: [] };
  const h = H.postActs({ id: STOCK.name, group: "stock", family: "stock", fileName: "a.mp4", size: 10, readyAt: NOW });
  assert.match(h, /@made_up_new \(TikTok\)/);
  assert.doesNotMatch(h, /made_up_old/);
  /* without the server's shown: the farm's own record */
  st.farm = { accounts: SETTINGS.accounts.map((a) => ({ ...a, status: "posting" })), phones: [], schedule: [] };
  const rows = H.accountRows([B.pageOut(PAGE), B.pageOut(OTHER)], st.farm, null, []);
  assert.equal(rows.find((r) => r.id === OLD).handle, "made_up_new");
  assert.equal(rows.find((r) => r.id === OLD).id, OLD, "the id stays");
  const niches = H.nicheList([B.pageOut(PAGE), B.pageOut(OTHER)]);
  assert.match(niches.find((n) => n.id === PAGE.id).name, /@made_up_new$/);
});
