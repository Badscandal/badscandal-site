/* HQ: her photos & videos go to the Herself Journal accounts only (11 Dec 2026). Luke: who gets her photo and video
   edits? "Herself Journal only"; "lock it in like we did with movie edits"; they post "a mix of her photos and the
   black and white female power stuff"; "on a video upload it should ask us what category it is for". What it pins:
   - legacy page.herPhotos restrictions and the owner-only API survive removal of the UI switch on 19 Dec.
   - HER edits (style hj-photo, or an upload filed as "Female power (English) · her photos & videos") can only be taken
     (Ready, by hand), scheduled (the farm, by page or by ticked accounts) for a niche with it on; Laura and the bots
     only ever see what was taken, so they follow; a niche with it on gets the stock edits too (the mix);
   - GET posts says hers on her cards, and one plain line while no niche gets them;
   - the upload's category is required, on the page and on the server.
   Every name, handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto, createHash } from "node:crypto";
import vm from "node:vm";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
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
/* a second admin who is not the owner (made-up email) */
const HELPER = await (async () => {
  const { person } = await People.addPerson(LOGINS, NOW - H, { name: "Lilian", email: "helper@example.com", role: "admin" });
  const { token } = await People.newLink(LOGINS, NOW - H, { id: person.id });
  return People.setPassword(LOGINS, NOW - H, { token, password: "a made up password 1" });
})();
async function call(path, { method = "POST", body, store, as = null, cookie = true } = {}) {
  const h = {};
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW, as ? { id: as.id, pv: as.pv } : null));
  if (method !== "GET") h.origin = ORIGIN;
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
const JOURNAL = pg("pgmadeuphj01", ["stock"], "made_up_journal", { herPhotos: false });
const POWER = pg("pgmadeupfp01", ["stock"], "made_up_power", { herPhotos: false });
const MOVIES = pg("pgmadeupmv01", ["movie"], "made_up_movies");
const rec = (name, o = {}) => ({ name, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "loveyou", fileName: "VID_1.mp4", readyAt: NOW - H, presetId: null, ...o });
const HERS = rec("loveyou__hj-photo__0a1b2c3d", { style: "hj-photo", readyAt: NOW - 2 * H });
const STOCK = rec("loveyou__stock-badgirl__0a1b2c3e", { style: "stock-badgirl", readyAt: NOW - 3 * H });
const UPHERS = rec("upmadeup00001", { group: "stock", hers: true, own: true, by: "Luke", style: "", readyAt: NOW - H });
async function filled({ pages = [JOURNAL, POWER, MOVIES], recs = [HERS, STOCK, UPHERS] } = {}) {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, pages);
  for (const r of recs) { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", new Uint8Array(10).fill(7)); }
  return store;
}
const turnOn = (store, id = JOURNAL.id) => call("/api/edits/pages/herphotos", { body: { id, on: true }, store });
const take = (store, name, page) => P.take(store, { name, page, by: "Luke" }, NOW);

test("isHers / mayPost: hj-photo or an upload marked hers; a niche without herPhotos never gets them; everything else is as before", () => {
  assert.equal(B.isHers(HERS), true);
  assert.equal(B.isHers(UPHERS), true);
  assert.equal(B.isHers(STOCK), false);
  assert.equal(B.isHers({ style: "hj-photo-ish" }), false);
  assert.equal(B.mayPost(POWER, HERS), false);
  assert.equal(B.mayPost({ ...JOURNAL, herPhotos: "yes" }, HERS), false, "only true counts");
  assert.equal(B.mayPost({ ...JOURNAL, herPhotos: true }, HERS), true);
  assert.equal(B.mayPost(POWER, STOCK), true);
  assert.equal(B.pageOut(POWER).herPhotos, false, "off by default");
  const src = readFileSync(new URL("../netlify/lib/banks.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src.slice(src.indexOf("export const HER_STYLE"), src.indexOf("export async function setHerPhotos")), /pg[a-z0-9]{6,}|@\w/, "no page id or handle in the code");
});

test("pages/herphotos: Luke's own login only; on a Female power (English) niche only; off and on again; ?sample=1 writes nothing", async () => {
  const store = await filled();
  const before = JSON.stringify(await store.get(B.PAGES_KEY, { type: "json" }));
  const helper = await call("/api/edits/pages/herphotos", { body: { id: JOURNAL.id, on: true }, store, as: HELPER });
  assert.equal(helper.s, 403);
  assert.equal(helper.j.code, "owner_only");
  assert.equal((await call("/api/edits/pages/herphotos", { body: { id: JOURNAL.id, on: true }, store, cookie: false })).s, 401);
  const sample = await call("/api/edits/pages/herphotos?sample=1", { body: { id: JOURNAL.id, on: true }, store });
  assert.equal(sample.j.sample, true);
  assert.equal(JSON.stringify(await store.get(B.PAGES_KEY, { type: "json" })), before, "nothing written");
  const mv = await turnOn(store, MOVIES.id);
  assert.equal(mv.s, 409);
  assert.match(mv.j.error, /don't post Female power \(English\)/);
  assert.equal((await call("/api/edits/pages/herphotos", { body: { id: JOURNAL.id, on: "yes" }, store })).s, 400);
  assert.equal((await call("/api/edits/pages/herphotos", { body: { id: "pgnothere001", on: true }, store })).s, 404);
  const on = await turnOn(store);
  assert.equal(on.s, 200, on.text);
  assert.equal(on.j.page.herPhotos, true);
  const pages = await B.readPages(store);
  assert.equal(pages.find((p) => p.id === JOURNAL.id).herPhotos, true);
  /* 11 Dec 2026 (hers-default; intended change): off is now stored as false (the fixture's) */
  assert.equal(pages.find((p) => p.id === POWER.id).herPhotos, false, "the others stay off");
  /* a later save of the niche (Accounts) keeps it */
  await B.savePage(store, NOW, { id: JOURNAL.id, runBy: "Lilian" });
  assert.equal((await B.readPages(store)).find((p) => p.id === JOURNAL.id).herPhotos, true);
  const off = await call("/api/edits/pages/herphotos", { body: { id: JOURNAL.id, on: false }, store });
  assert.equal(off.j.page.herPhotos, false);
  /* 11 Dec 2026 (hers-default; intended change): off is stored as false: a Female power (English) niche would get them by default */
  assert.equal((await B.readPages(store)).find((p) => p.id === JOURNAL.id).herPhotos, false);
  const src = readFileSync(new URL("../netlify/functions/edits.mjs", import.meta.url), "utf8");
  assert.match(src.slice(0, src.indexOf("import ")), /POST \/api\/edits\/pages\/herphotos/);
});

test("Ready › take: her edits are refused for every niche without herPhotos (409 hers), nothing moves; with it on they go", async () => {
  const store = await filled();
  for (const name of [HERS.name, UPHERS.name]) {
    for (const page of [JOURNAL.id, POWER.id]) {
      await assert.rejects(take(store, name, page), (e) => e.status === 409 && e.code === "hers" && /never get her photos & videos/.test(e.message));
      assert.equal((await store.get("post/" + name + ".json", { type: "json" })).state, "ready");
    }
    await assert.rejects(take(store, name, MOVIES.id), /don't post Female power \(English\)/, "a movie niche: the old lock");
  }
  /* the route says the same */
  const r = await call("/api/edits/posts/take", { body: { name: HERS.name, page: POWER.id }, store });
  assert.equal(r.s, 409);
  assert.equal(r.j.code, "hers");
  await turnOn(store);
  const ok = await take(store, HERS.name, JOURNAL.id);
  assert.equal(ok.taken.page, JOURNAL.id);
  await assert.rejects(take(store, UPHERS.name, POWER.id), (e) => e.code === "hers", "still never the other niche");
  assert.equal((await take(store, UPHERS.name, JOURNAL.id)).taken.page, JOURNAL.id);
});

test("the mix: a niche with herPhotos gets the stock edits too; one without gets only the stock ones", async () => {
  const store = await filled();
  await turnOn(store);
  assert.equal((await take(store, STOCK.name, JOURNAL.id)).taken.page, JOURNAL.id, "stock to the journal niche");
  const store2 = await filled();
  assert.equal((await take(store2, STOCK.name, POWER.id)).taken.page, POWER.id, "stock to the other niche, as before");
  /* both kinds sit in the one Female power (English) bank */
  const list = await P.listPosts(store2, NOW, {});
  const stock = list.items.filter((it) => it.group === "stock").map((it) => [it.id, !!it.hers]);
  assert.deepEqual(stock, [[UPHERS.name, true], [HERS.name, true]], "newest first, hers marked");
  assert.equal(list.banks.find((b) => b.id === "stock").ready, 2);
});

test("GET posts: one plain line while no niche gets hers; gone once one does; the upload categories", async () => {
  const store = await filled();
  const a = await call("/api/edits/posts", { method: "GET", store });
  assert.equal(a.s, 200, a.text);
  /* 11 Dec 2026 (hers-default; intended change): the line's new words */
  assert.equal(a.j.hersLine, B.HERS_NONE);
  assert.ok(a.j.items.find((x) => x.id === HERS.name).hers);
  assert.equal(a.j.items.find((x) => x.id === STOCK.name).hers, undefined);
  assert.deepEqual(a.j.uploadKinds.map((k) => k.label), ["Movie edits", "Anime Edits", "Female power (English)", "Female power (English) · her photos & videos"]);
  await turnOn(store);
  const b = await call("/api/edits/posts", { method: "GET", store });
  assert.equal(b.j.hersLine, undefined);
  assert.equal(b.j.pages.find((p) => p.id === JOURNAL.id).herPhotos, true);
  const none = await P.listPosts(await filled({ recs: [STOCK] }), NOW, {});
  assert.equal(none.hersLine, undefined, "no line when nothing of hers waits");
});

test("the farm: scheduling her edit for a niche without herPhotos is refused and schedules nothing (by niche and by ticked accounts)", async () => {
  const store = await filled();
  const A = (id, page) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page, enabled: true, paused: false });
  await store.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, accounts: [A("tiktok:made_up_journal", JOURNAL.id), A("instagram:made_up_journal", JOURNAL.id), A("tiktok:made_up_power", POWER.id), A("instagram:made_up_power", POWER.id)] });
  await assert.rejects(F.autopost(store, { name: HERS.name, page: POWER.id }, NOW, {}, () => 0.5), (e) => e.code === "hers");
  await turnOn(store);
  /* ticked: the journal's TikTok, the other niche's Instagram */
  await assert.rejects(F.autopost(store, { name: HERS.name, accounts: ["tiktok:made_up_journal", "instagram:made_up_power"] }, NOW, {}, () => 0.5), (e) => e.code === "hers" && /never gets her photos & videos/.test(e.message));
  assert.equal((await store.get("post/" + HERS.name + ".json", { type: "json" })).state, "ready");
  assert.equal(((await store.get("farm/posts.json", { type: "json" })) || { items: [] }).items.length, 0, "nothing scheduled");
});

test("Laura and the bots only see what was taken: her edit never reaches another niche's channel", async () => {
  const store = await filled({ pages: [{ ...JOURNAL, youtube: "made-up-journal" }, { ...POWER, youtube: "made-up-power" }] });
  await assert.rejects(take(store, HERS.name, POWER.id), (e) => e.code === "hers");
  const v = await U.youtubeView(store, NOW);
  assert.ok(!v.rows.some((r) => r.edit === HERS.name), "nothing waits for another niche's channel");
  const src = readFileSync(new URL("../netlify/lib/uploads.mjs", import.meta.url), "utf8");
  assert.match(src, /function waitsFor\(rec, page, seen, pl\) \{\n  if \(!rec \|\| !HELD\.includes\(rec\.state\) \|\| !rec\.taken \|\| rec\.taken\.page !== page\.id\) return false;/, "the bots' lists start from the take");
});

test("upload: the category is required; her photos & videos files it under Female power (English) as hers", async () => {
  const store = memoryDesk();
  const sha = (s) => createHash("sha256").update(s).digest("hex");
  for (const kind of [undefined, "", "nope", "journal", "lines" /* 19 Dec 2026: Female power (Brazil) is gone */]) {
    const r = await call("/api/edits/posts/upload/begin", { body: { size: 10, sha256: sha("x" + kind), kind }, store });
    assert.equal(r.s, 400, String(kind));
    assert.equal(r.j.code, "kind");
    assert.match(r.j.error, /^Choose a category: Movie edits, Anime Edits, Female power \(English\) or Female power \(English\) · her photos & videos\.$/);
  }
  const ok = await call("/api/edits/posts/upload/begin", { body: { size: 10, sha256: sha("hers"), kind: "stock-hers" }, store });
  assert.equal(ok.s, 200, ok.text);
  const r = await store.get("post/" + ok.j.name + ".json", { type: "json" });
  assert.deepEqual([r.group, r.hers, B.isHers(r), B.groupOf(r)], ["stock", true, true, "stock"]);
  const plain = await call("/api/edits/posts/upload/begin", { body: { size: 10, sha256: sha("plain"), kind: "stock" }, store });
  assert.equal((await store.get("post/" + plain.j.name + ".json", { type: "json" })).hers, undefined);
});

test("sample: GET posts says the upload categories; the sample niches get hers exactly when they post Female power (English)", () => {
  const p = Sample.samplePosts(NOW);
  assert.deepEqual(p.uploadKinds.map((k) => k.key), ["movie", "anime", "stock", "stock-hers"]);
  /* 11 Dec 2026 (hers-default; intended change): by default, a Female power (English) niche gets them */
  assert.ok(p.pages.every((x) => x.herPhotos === x.styles.includes("stock")));
  assert.ok(Sample.sampleSetup().pages.every((x) => x.herPhotos === x.styles.includes("stock")));
});

/* ---------- the page ---------- */
function page({ me = { name: "Luke", role: "admin", owner: true }, sample = false } = {}) {
  const m = {}, sent = [];
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me, postJSON: (url, body) => { sent.push({ url, body }); return Promise.resolve({ s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state(), sent };
}
const ITEM = (o = {}) => ({ id: "loveyou__hj-photo__0a1b2c3d", fileName: "a.mp4", size: 10, group: "stock", family: "stock", readyAt: NOW - H, title: "Love you", hers: true, ...o });
const POSTS = (pages, o = {}) => ({ items: [ITEM()], banks: [{ id: "stock", name: "Female power (English)", threshold: 0 }], groups: [{ key: "stock", label: "Female power (English)" }], pages: pages.map(B.pageOut), taken: [], ...o });

test("page: her card offers only niches with herPhotos; with none it says so plainly; a stock card offers every Female power (English) niche", () => {
  const { H, st } = page();
  /* 11 Dec 2026 (library-pick-lock): Luke's login now sees the account pick first on a Female power (English) card until
     that type is set up; "Not now" (pickSkip) gives the plain card this test checks */
  st.pickSkip = { stock: 1 };
  st.posts = POSTS([JOURNAL, POWER]);
  let h = H.postActs(ITEM());
  assert.match(h, /Her photos &amp; videos: no niche gets these yet\./);
  assert.doesNotMatch(h, /made_up_power|made_up_journal/);
  st.posts = POSTS([{ ...JOURNAL, herPhotos: true }, POWER]);
  h = H.postActs(ITEM());
  assert.match(h, /made_up_journal/);
  assert.doesNotMatch(h, /made_up_power/, "the other niche is never offered");
  const s = H.postActs(ITEM({ id: "loveyou__stock-badgirl__0a1b2c3e", hers: undefined }));
  assert.match(s, /made_up_journal/);
  assert.match(s, /made_up_power/);
  assert.equal(H.mayGet(POWER, ITEM()), false);
});

test("page: Ready shows the line and tags her cards", () => {
  const { H } = page();
  const h = H.readyHtml(POSTS([JOURNAL, POWER], { hersLine: B.HERS_NONE }));
  assert.match(h, /class="ednote edwarn edhersline" role="status">Her photos &amp; videos: no niche gets these yet/);
  assert.match(h, /<span class="fmpill edhers">Her photos &amp; videos<\/span>/);
});

// 19 Dec: retire the separate personal media switch. Keep account locks and stored restrictions.
test("Accounts has one three-platform heading and no separate footage toggle for anyone", () => {
  const profile=B.pageOut({...JOURNAL,instagram:"made_up_glow",youtube:"made_up_clips",herPhotos:true,locked:["stock"]});
  for(const me of [{name:"Demo",role:"admin",owner:true},{name:"Test",role:"admin"}]){
    const {H}=page({me});
    const pages=[profile,B.pageOut(POWER)];
    const html=H.nichesHtml(H.accountRows(pages,null,null,[]),pages);
    assert.equal((html.match(/aria-label="Niche: Herself Journal · @made_up_journal"/g)||[]).length,1);
    assert.match(html,/TikTok · Instagram · YouTube/);
    assert.match(html,/Locked to these accounts/);
    assert.doesNotMatch(html,/data-acher|Gets her photos|Turn (?:on|off)/);
    assert.equal(html.includes("data-aclock="),!!me.owner);
  }
  assert.doesNotMatch(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), /data-acher|pages\/herphotos/);
});

test("page: the upload asks for a category (required, nothing picked first) and refuses to send without one", async () => {
  const { H, st, sent } = page();
  st.posts = POSTS([JOURNAL]);
  st.up = { kind: "", title: "", song: "" };
  const form = H.uploadHtml();
  assert.match(form, /<select data-up="kind" required aria-required="true"><option value="" selected>Choose a category<\/option><option value="movie">Movie edits<\/option><option value="anime">Anime Edits<\/option><option value="stock">Female power \(English\)<\/option><option value="stock-hers">Female power \(English\) · her photos &amp; videos<\/option><\/select>/);
  st.upFile = { name: "a.mp4", type: "video/mp4", size: 10 };
  assert.equal(await H.sendUpload(), false);
  assert.equal(st.up.err, "Choose a category first: what is it?");
  st.up.kind = "nope";
  assert.equal(await H.sendUpload(), false);
  assert.equal(sent.length, 0, "nothing sent");
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /data-upopen"\) && inFarm\(\)\) \{ state\.up = state\.up \|\| \{ kind: "",/, "opening the form picks nothing");
});

test("page: Make's Her photos & videos keeps Photos / Videos / Random and says Choose one plainly", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /var HJ_KIND_DEF = \[\["photo", "Photos"\], \["video", "Videos"\], \["any", "Random"\]\];/);
  assert.match(js, /var HJ_PICK_DEF = \[\["random", "Random"\], \["one", "Choose one"\], \["rotate", "Rotate between"\]\];/);
  assert.match(js, /Tap one to choose it\./);
});
