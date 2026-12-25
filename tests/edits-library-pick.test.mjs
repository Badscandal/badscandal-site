/* HQ: pick the accounts for a type right on the Library card, then lock (11 Dec 2026). Luke: "theres two new videos in
   female power english and i just see open accounts there should be the options to select accounts there in the
   library and once we do it asks us to lock and then everything is organised automatically once we choose the correct
   instagram and tiktok", and "female powerenglish and her photos are all part of herself journal just two differnt
   styles". What it pins:
   - POST pages/pick {type, hers, accounts}: Luke's own login, same origin, ?sample=1 writes nothing; one TikTok and one
     Instagram (a YouTube if he likes) of ONE niche (409 "span" with the niches that have both); Female power (English)
     (either style) makes that niche post it AND get her photos & videos;
   - the card: the pick (by current handle, grouped by niche), then "Lock Female power (English), stock and her photos, to
     @x (Instagram) and @y (TikTok)?", naming the niches that stop getting it; then the plain Schedule card;
   - after the pick and the lock, her edits and the stock edits go to that niche only, with nothing else to do.
   Every name, handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as F from "../netlify/lib/farm.mjs";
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
const pg = (id, styles, tt, ig, o = {}) => ({ id, family: styles[0], styles, name: "Made-up " + id, tiktok: tt, instagram: ig, youtube: "", warming: [], runBy: "", freq: {}, retired: false, ...o });
/* 11 Dec 2026 (hers-default; intended change): a Female power (English) niche now gets her photos & videos BY DEFAULT
   (herPhotos never set). These fixtures start explicitly turned off (herPhotos: false), the state the tests below check;
   the default itself is pinned in tests/edits-hers-default.test.mjs */
const JOURNAL = pg("pgmadeuphj01", ["stock"], "made_up_jtok", "made_up_jgram", { youtube: "made-up-jtube", herPhotos: false });
const POWER = pg("pgmadeupfp01", ["stock"], "made_up_ptok", "made_up_pgram", { herPhotos: false });
const MOVIES = pg("pgmadeupmv01", ["movie"], "made_up_mtok", "made_up_mgram");
const rec = (name, o = {}) => ({ name, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "loveyou", fileName: "VID_1.mp4", readyAt: NOW - H, presetId: null, ...o });
const HERS1 = rec("loveyou__hj-photo__0a1b2c51", { style: "hj-photo" });
const HERS2 = rec("loveyou__hj-photo__0a1b2c52", { style: "hj-photo" });
const STOCK = rec("loveyou__stock-badgirl__0a1b2c53", { style: "stock-badgirl" });
async function filled(pages = [JOURNAL, POWER, MOVIES]) {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, pages);
  for (const r of [HERS1, HERS2, STOCK]) { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", new Uint8Array(10).fill(7)); }
  return store;
}
const pick = (store, accounts, { q = "", body = {}, ...o } = {}) => call("/api/edits/pages/pick" + q, { body: { type: "stock", hers: true, accounts, ...body }, store, ...o });
const J2 = ["tiktok:made_up_jtok", "instagram:made_up_jgram"];

test("pages/pick: Luke's own login, same origin, ?sample=1 writes nothing; one TikTok and one Instagram of one niche", async () => {
  const store = await filled();
  const before = JSON.stringify(await store.get(B.PAGES_KEY, { type: "json" }));
  assert.equal((await pick(store, J2, { as: HELPER })).j.code, "owner_only");
  assert.equal((await pick(store, J2, { cookie: false })).s, 401);
  assert.equal((await pick(store, J2, { origin: "https://evil.example" })).s, 403);
  assert.equal((await pick(store, J2, { q: "?sample=1" })).j.sample, true);
  assert.equal((await pick(store, ["tiktok:made_up_jtok"])).j.code, "needs-both");
  assert.equal((await pick(store, ["tiktok:made_up_jtok", "tiktok:made_up_ptok", "instagram:made_up_jgram"])).j.code, "same-app");
  assert.equal((await pick(store, ["tiktok:made_up_nobody", "instagram:made_up_jgram"])).s, 404);
  assert.equal((await pick(store, J2, { body: { type: "nope" } })).s, 400);
  const span = await pick(store, ["tiktok:made_up_jtok", "instagram:made_up_pgram"]);
  assert.equal(span.s, 409);
  assert.equal(span.j.code, "span");
  assert.match(span.j.error, /^@made_up_jtok \(TikTok\) and @made_up_pgram \(Instagram\) are on different niches/);
  assert.deepEqual(span.j.suggest.sort(), [JOURNAL.id, POWER.id].sort());
  assert.equal(JSON.stringify(await store.get(B.PAGES_KEY, { type: "json" })), before, "nothing written");
  const src = readFileSync(new URL("../netlify/functions/edits.mjs", import.meta.url), "utf8");
  assert.match(src.slice(0, src.indexOf("import ")), /POST \/api\/edits\/pages\/pick/);
});

test("pages/pick: Female power (English), either style, = posts it AND gets her photos & videos; another type is added to what it posts", async () => {
  const store = await filled();
  const r = await pick(store, [...J2, "youtube:made-up-jtube"], { body: { hers: false } });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.page.id, JOURNAL.id);
  assert.equal(r.j.page.herPhotos, true);
  assert.equal(r.j.changed, true);
  assert.equal((await pick(store, J2)).j.changed, false, "again: nothing to change");
  const m = await pick(store, ["tiktok:made_up_mtok", "instagram:made_up_mgram"], { body: { type: "anime", hers: false } });
  assert.deepEqual(m.j.page.styles, ["movie", "anime"]);
  assert.equal(m.j.page.herPhotos, false);
});

test("after the pick and the lock: both of her edits and the stock edits go to that niche only, nothing else to do", async () => {
  const store = await filled();
  await assert.rejects(P.take(store, { name: HERS1.name, page: JOURNAL.id, by: "Luke" }, NOW), /never get her photos/);
  assert.equal((await pick(store, J2)).s, 200);
  const l = await call("/api/edits/pages/lock", { body: { id: JOURNAL.id, type: "stock", on: true }, store });
  assert.equal(l.s, 200, l.text);
  for (const r of [HERS1, HERS2]) assert.equal((await P.take(store, { name: r.name, page: JOURNAL.id, by: "Luke" }, NOW)).taken.page, JOURNAL.id);
  await assert.rejects(P.take(store, { name: STOCK.name, page: POWER.id, by: "Luke" }, NOW), /locked to/);
  assert.equal((await P.take(store, { name: STOCK.name, page: JOURNAL.id, by: "Luke" }, NOW)).taken.page, JOURNAL.id);
});

/* ---------- the page ---------- */
function page({ me = { name: "Luke", role: "admin", owner: true }, sample = false } = {}) {
  const m = {}, sent = [];
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me, postJSON: (url, body) => { sent.push({ url, body }); return Promise.resolve({ s: 200, j: { ok: true, page: { id: JOURNAL.id } } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state(), sent };
}
const ITEM = (o = {}) => ({ id: HERS1.name, fileName: "a.mp4", size: 10, group: "stock", family: "stock", readyAt: NOW - H, title: "Love you", hers: true, ...o });
const POSTS = (pages) => ({ items: [ITEM(), ITEM({ id: HERS2.name }), ITEM({ id: STOCK.name, hers: undefined })], banks: [{ id: "stock", name: "Female power (English)", threshold: 0 }],
  groups: [{ key: "stock", label: "Female power (English)" }], pages: pages.map((p) => ({ ...B.pageOut(p), shown: p.id === JOURNAL.id ? { tiktok: "made_up_jtok_now", instagram: "made_up_jgram" } : undefined })), taken: [] });
const PH = "00000000-MADEUP0000000";
const acc = (id, page, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page, phone: PH, enabled: true, paused: false, trackOnly: false, autoPaused: false, needs: "", status: "posting",
  warmDay: 7, warmDaysNeeded: 7, postDay: 2, scheduled: 0, posted: 2, posting: { posts: 1, everyDays: 1 }, ...o });
const FARM = () => ({ now: NOW, timezone: "Europe/Dublin", online: true, needs: [], counts: {}, activity: [], schedule: [], phones: [{ udid: PH, name: "Farm 1", online: true, busy: null }],
  accounts: [acc("tiktok:made_up_jtok", JOURNAL.id, { handle: "made_up_jtok_now" }), acc("instagram:made_up_jgram", JOURNAL.id), acc("tiktok:made_up_ptok", POWER.id), acc("instagram:made_up_pgram", POWER.id)] });
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

test("page: her card with nowhere to go shows the account pick (current handles, by niche), not Open Accounts; one per app; the button waits for both", () => {
  const { H, st } = page();
  st.posts = POSTS([JOURNAL, POWER, MOVIES]); st.farm = FARM();
  let h = H.postActs(ITEM());
  assert.doesNotMatch(h, /Open Accounts/);
  assert.match(text(h), /Which accounts get Female power \(English\) \(stock and her photos\)\?/);
  assert.match(h, /data-pkpick="loveyou__hj-photo__0a1b2c51\|tiktok:made_up_jtok"><span><i class="acapp pl-tiktok">TikTok<\/i><b>@made_up_jtok_now<\/b>/, "the current handle; the id stays");
  assert.match(h, /data-pkpick="[^"]*\|instagram:made_up_pgram"/);
  assert.match(h, /data-pkgo="loveyou__hj-photo__0a1b2c51" disabled>Use these accounts/);
  H.pickTick(HERS1.name, "tiktok:made_up_ptok");
  H.pickTick(HERS1.name, "tiktok:made_up_jtok");
  H.pickTick(HERS1.name, "instagram:made_up_jgram");
  assert.deepEqual([...st.pick[HERS1.name].ids], ["tiktok:made_up_jtok", "instagram:made_up_jgram"], "a second TikTok replaces the first");
  h = H.postActs(ITEM());
  assert.match(h, /data-pkgo="loveyou__hj-photo__0a1b2c51">Use these accounts/);
  /* 11 Dec 2026 (hers-default; intended change): a stock card that has niches is the normal card, never the pick */
  assert.doesNotMatch(H.postActs(ITEM({ id: STOCK.name, hers: undefined })), /data-pkpick/);
});

test("page: someone else's login sees the plain line, no pick", () => {
  const { H, st } = page({ me: { name: "Lilian", role: "admin", owner: false } });
  st.posts = POSTS([JOURNAL, POWER]); st.farm = FARM();
  const h = H.postActs(ITEM());
  assert.match(h, /Her photos &amp; videos: no niche gets these yet/);
  assert.doesNotMatch(h, /data-pkpick/);
});

test("page: after the pick the card asks to lock, naming who loses it; locked, it is the normal Schedule to that niche", () => {
  const { H, st } = page();
  st.farm = FARM();
  st.posts = POSTS([{ ...JOURNAL, herPhotos: true }, POWER, MOVIES]);
  st.pickAsk = { stock: JOURNAL.id };
  let h = H.postActs(ITEM());
  const t = text(h);
  assert.match(t, /Lock Female power \(English\), stock and her photos, to @made_up_jgram \(Instagram\) and @made_up_jtok_now \(TikTok\) and @made-up-jtube \(YouTube\)\?/);
  assert.match(t, /Female power \(English\) · @made_up_ptok will stop getting Female power \(English\)\./);
  assert.doesNotMatch(t, /made_up_mtok will stop/);
  assert.match(h, /data-aclock="pgmadeuphj01\|stock\|on">Yes, lock it/);
  assert.match(h, /data-pknot="stock">Not now/);
  /* locked: no question, no pick; her two edits and the stock one schedule to the journal's accounts only */
  st.posts = POSTS([{ ...JOURNAL, herPhotos: true, locked: ["stock"] }, POWER, MOVIES]);
  for (const it of [ITEM(), ITEM({ id: HERS2.name }), ITEM({ id: STOCK.name, hers: undefined })]) {
    h = H.postActs(it);
    assert.doesNotMatch(h, /data-pkpick|data-aclock/);
    assert.deepEqual(Array.from(H.schedAccounts(it), (r) => r.id), ["tiktok:made_up_jtok", "instagram:made_up_jgram"]);
    assert.match(h, /data-fmauto=/);
  }
});

test("page: ?sample=1 never sends the pick", () => {
  const { H, st, sent } = page({ sample: true });
  st.posts = POSTS([JOURNAL, POWER]); st.farm = FARM();
  H.pickTick(HERS1.name, "tiktok:made_up_jtok"); H.pickTick(HERS1.name, "instagram:made_up_jgram");
  assert.equal(typeof H.pickSend, "function");
  H.pickSend(ITEM());
  assert.equal(sent.length, 0);
  assert.match(st.pick[HERS1.name].err, /Sample: nothing is saved/);
});

/* ---------- "Not set yet" (11 Dec 2026). Luke: "no we don't want them posting anything right now i want to be able to
   fully set those accounts up from the settings the niche is not set for those new phones the new tiktok and instagrm
   are just warmning ... set it that those are not set yet" ---------- */
import * as A from "../netlify/lib/accounts.mjs";
const FRESH = pg("pgmadeupnw01", ["stock"], "made_up_ntok", "made_up_ngram", { createdAt: "2026-12-10T20:00:00.000Z", fromFarm: true });
const st = (o) => ({ accounts: Object.fromEntries(Object.entries(o).map(([id, status]) => [id, { status }])) });
const SETTINGS = (pages) => ({ timezone: "Europe/Dublin", tzMoved: true, accounts: pages.flatMap((p) => ["tiktok", "instagram"].filter((pl) => p[pl]).map((pl) => acc(pl + ":" + p[pl], p.id))) });

test("Not set yet: allowed to save (Accounts › Settings, posts []); it posts nothing: never offered, never given, never asked to lock; set it up again later", async () => {
  const store = await filled([JOURNAL, POWER, FRESH]);
  await store.setJSON(F.SETTINGS, SETTINGS([JOURNAL, POWER, FRESH]));
  const r = await call("/api/edits/accounts/save", { body: { id: "tiktok:made_up_ntok", posts: [] }, store });
  assert.equal(r.s, 200, r.text);
  const p = (await B.readPages(store)).find((x) => x.id === FRESH.id);
  assert.equal(p.notSet, true);
  assert.deepEqual(B.stylesOf(p), []);
  assert.equal(B.mayTake(p, null, "stock", [p]), false);
  assert.deepEqual(B.lockOffers(p), []);
  assert.deepEqual(B.pageOut(p).styles, []);
  await assert.rejects(P.take(store, { name: STOCK.name, page: FRESH.id, by: "Luke" }, NOW), /don't post Female power \(English\)/);
  assert.equal((await call("/api/edits/pages/lock", { body: { id: FRESH.id, type: "stock", on: true }, store })).j.code, "not-posted");
  /* set up fully later, from the same settings */
  const back = await call("/api/edits/accounts/save", { body: { id: "tiktok:made_up_ntok", posts: ["anime"] }, store });
  assert.equal(back.s, 200, back.text);
  const p2 = (await B.readPages(store)).find((x) => x.id === FRESH.id);
  assert.deepEqual([p2.notSet, B.stylesOf(p2)], [undefined, ["anime"]]);
  assert.equal((await call("/api/edits/pages/lock", { body: { id: FRESH.id, type: "anime", on: true }, store })).s, 200);
});

test("page: a Not set yet niche says so, is never in the Library's choices or the pick's lock question; its settings have the Not set yet box", () => {
  const { H, st: s } = page();
  const ns = { ...FRESH, notSet: true, name: "@made_up_ntok" /* the farm names a new niche by its handle */ };
  s.farm = { ...FARM(), accounts: FARM().accounts.concat([acc("tiktok:made_up_ntok", FRESH.id), acc("instagram:made_up_ngram", FRESH.id)]) };
  s.posts = POSTS([{ ...JOURNAL, herPhotos: true, locked: ["stock"] }, ns]);
  const h = H.postActs(ITEM({ id: STOCK.name, hers: undefined }));
  assert.doesNotMatch(h, /made_up_ntok|made_up_ngram/);
  s.posts = POSTS([{ ...JOURNAL, herPhotos: true }, POWER, ns]);
  s.pickAsk = { stock: JOURNAL.id };
  assert.doesNotMatch(H.postActs(ITEM()), /made_up_ntok will stop/, "it gets nothing, so it loses nothing");
  const rows = H.accountRows([B.pageOut(JOURNAL), B.pageOut(ns)], s.farm, null, []);
  const row = rows.find((r) => r.id === "tiktok:made_up_ntok");
  assert.match(H.accRowHtml(row), /Not set yet: just warming up/);
  assert.match(H.accVideoSetHtml(row), /data-acsetnone="1" checked>/);
  assert.equal(H.nicheList([B.pageOut(ns)])[0].name, "Not set yet: just warming up");
  assert.doesNotMatch(H.lockRowHtml(B.pageOut(ns)), /Lock/);
});

test("page: a Not set yet niche given its own name is shown by that name; one named by its @handle still says Not set yet", () => {
  const { H, st: s } = page();
  const named = { ...FRESH, notSet: true, name: "Made Up Niche" }, handle = { ...FRESH, notSet: true, name: "@made_up_ntok" };
  s.farm = { ...FARM(), accounts: FARM().accounts.concat([acc("tiktok:made_up_ntok", FRESH.id)]) };
  s.posts = POSTS([named]);
  assert.equal(H.nicheList([B.pageOut(named)])[0].name, "Made Up Niche");
  const row = H.accountRows([B.pageOut(named)], s.farm, null, []).find((r) => r.id === "tiktok:made_up_ntok");
  assert.match(H.accRowHtml(row), /Made Up Niche/);
  assert.doesNotMatch(H.accRowHtml(row), /Not set yet/);
  assert.match(H.accVideoSetHtml(row), /data-acsetnone="1" checked>/, "the settings box still says what it posts");
  assert.equal(H.nicheList([B.pageOut(handle)])[0].name, "Not set yet: just warming up");
});

test("the farm adds a new niche as Not set yet, whatever farm-link sends", async () => {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, []);
  const out = await A.addFromFarm(store, NOW, [{ key: "k1", tiktok: "made_up_ftok", instagram: "made_up_fgram", phone: PH, posts: ["stock"] }]);
  assert.equal(out[0].status, "added");
  const p = (await B.readPages(store))[0];
  assert.deepEqual([p.notSet, p.fromFarm, B.stylesOf(p)], [true, true, []]);
});

test("the one-off fix matches ONLY a farm-era niche whose farm accounts all still warm up, with nothing ever scheduled, posted or taken, not locked, no her photos, no YouTube", async () => {
  const base = { ...FRESH };
  const WARM = st({ "tiktok:made_up_ntok": "warming", "instagram:made_up_ngram": "needs_setup" });
  const S = SETTINGS([base]);
  const m = (pages, o = {}) => A.notSetMatches(pages, o.settings || S, o.state || WARM, o.posts || [], o.taken || new Set()).map((p) => p.id);
  assert.deepEqual(m([base]), [FRESH.id]);
  assert.deepEqual(m([{ ...base, createdAt: "2026-12-01T10:00:00.000Z" }]), [], "made before the farm added niches");
  assert.deepEqual(m([{ ...base, youtube: "made-up-ntube" }]), [], "has a YouTube: added by hand");
  assert.deepEqual(m([{ ...base, herPhotos: true }]), []);
  assert.deepEqual(m([{ ...base, locked: ["stock"] }]), []);
  assert.deepEqual(m([base], { taken: new Set([FRESH.id]) }), [], "an edit was taken for it (the journal Luke scheduled)");
  assert.deepEqual(m([base], { posts: [{ account: "tiktok:made_up_ntok", status: "scheduled" }] }), [], "something is on its schedule");
  assert.deepEqual(m([base], { state: st({ "tiktok:made_up_ntok": "posting", "instagram:made_up_ngram": "warming" }) }), [], "one account posts already");
  assert.deepEqual(m([base], { settings: { accounts: [] } }), [], "not on the farm");
  /* once, on the next farm sync; what it changed is kept */
  const store = await filled([JOURNAL, base]);
  await store.setJSON(F.SETTINGS, SETTINGS([JOURNAL, base]));
  await store.setJSON(F.STATE, st({ "tiktok:made_up_ntok": "warming", "instagram:made_up_ngram": "warming", "tiktok:made_up_jtok": "warming", "instagram:made_up_jgram": "warming" }));
  await store.setJSON("post/" + HERS1.name + ".json", { ...HERS1, state: "taken", taken: { page: JOURNAL.id, by: "Luke", at: NOW } });
  const ch = await A.notSetOnce(store, NOW);
  assert.deepEqual(ch, [{ id: FRESH.id, was: ["stock"] }]);
  const pages = await B.readPages(store);
  assert.equal(pages.find((p) => p.id === FRESH.id).notSet, true);
  assert.equal(pages.find((p) => p.id === JOURNAL.id).notSet, undefined, "the journal is left alone");
  assert.equal(await A.notSetOnce(store, NOW + 1), null, "never again");
  assert.deepEqual((await store.get(A.NOTSET_FIX, { type: "json" })).changed, [{ id: FRESH.id, was: ["stock"] }]);
});

test("a pick on a Not set yet niche sets it up", async () => {
  const store = await filled([{ ...FRESH, notSet: true }, POWER]);
  const r = await pick(store, ["tiktok:made_up_ntok", "instagram:made_up_ngram"]);
  assert.equal(r.s, 200, r.text);
  assert.deepEqual([r.j.page.notSet, r.j.page.styles, r.j.page.herPhotos], [false, ["stock"], true]);
});
