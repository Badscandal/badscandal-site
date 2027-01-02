/* Two upload categories, the farm's ready niches and its YouTube channels, a third account per app on a phone (2 Jan
   2027). Luke: "those need to be added in as a category so we can choose from when we're uploading. And it should go to
   all three of those accounts"; three new profiles on one phone "already warmed ... 100% ready to begin posting"; a
   memes niche on another phone that "need[s] to go into seven days of warming"; a new phone with no accounts yet.
   What it pins:
   - Couples & romance (couples) and Memes (memes) are groups, families and upload kinds; they have no edit style and no
     Review, never warn low by themselves, and a video uploaded in one is filed under it (its caption request names it);
   - only a niche that posts the category may take it, and the calendar books it as the whole group: TikTok, then
     Instagram, then the phone's YouTube; while the niche warms up it can't be booked;
   - farm-link's newAccounts: a youtube handle joins the niche and goes on the phone; ready: true keeps the categories,
     marks nothing warming and skips the 7 warm-up days; no ready keeps an upload category (warm-up kept) but never a Make
     category; a channel whose phone isn't known yet is retried on the next sync; the 11 Dec one-off fix leaves new
     niches alone;
   - a phone holds three YouTube channels (the farm's cap; the Phones page keeps two a phone as its target and shows a
     third slot only where one is signed in), a phone with no accounts is on the Phones page, and three iPhone 12s read
     apart;
   - ready on handles HQ already has still sets the niche and skips the warm-up; a channel HQ already has joins the
     phone with its new TikTok / Instagram.
   Every name, handle and phone id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as A from "../netlify/lib/accounts.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as E from "../netlify/lib/edits.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { room, accounts as GROUP, NOW, sha } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";

const json = async (p) => { const r = await p; return { status: r.status, j: await r.json() }; };
const YT = "youtube:made-up-couple-yt";

test("the two upload categories: groups, families and upload kinds, with no edit style, no Review and no low warning", () => {
  for (const [key, label] of [["couples", "Couples & romance"], ["memes", "Memes"]]) {
    assert.deepEqual(E.GROUPS.find((g) => g.key === key) && [E.GROUPS.find((g) => g.key === key).label, E.GROUPS.find((g) => g.key === key).upload], [label, true]);
    assert.deepEqual(B.FAMILIES.find((f) => f.key === key), { key, label, editStyles: [], upload: true });
    assert.deepEqual(P.OWN_KINDS.find((k) => k.key === key), { key, label, group: key });
    assert.equal(E.groupLabel(key), label);
    assert.equal(E.isUploadGroup(key), true);
    assert.ok(!E.EDIT_STYLES.some((s) => s.group === key), "nothing makes them");
  }
  assert.deepEqual(E.UPLOAD_GROUPS, ["couples", "memes"]);
  assert.ok(!["movie", "anime", "stock"].some(E.isUploadGroup));
  /* no renderer style files under them, and the old filing is unchanged */
  for (const st of ["movie-dialogue", "anime-flow", "stock-badgirl", "hj-photo", "", "couples", "memes"]) assert.ok(!E.UPLOAD_GROUPS.includes(E.groupOfStyle(st)), st);
  /* a low-stock line only when Post sets one */
  const groups = B.groupsFrom(null, []);
  assert.deepEqual(groups.filter((g) => E.isUploadGroup(g.key)).map((g) => g.threshold), [0, 0]);
  assert.deepEqual(B.lowFrom(groups, B.readyCounts([])).map((x) => x.group), ["movie", "stock"]);
  assert.deepEqual(B.lowFrom(B.groupsFrom({ thresholds: { memes: 2 } }, []), B.readyCounts([])).map((x) => x.group), ["movie", "stock", "memes"]);
  /* Review never waits for a channel for them */
  assert.deepEqual(U.needsChannel([]).map((x) => x.group), ["movie", "anime", "stock"]);
  /* a saved style can't be made for them (nothing renders them) */
  assert.ok(B.FAMILIES.filter((f) => f.upload).every((f) => !f.editStyles.length));
  /* the whole group: the upload categories like Movie edits; Female power (English) only with her photos */
  assert.deepEqual(["couples", "memes", "movie", "anime", "own"].map((g) => B.booksWhole(g, {})), [true, true, true, true, true]);
  assert.equal(B.booksWhole("stock", { styles: ["stock"], herPhotos: false }), false);
  assert.equal(B.booksWhole("stock", { styles: ["stock"], herPhotos: true }), true);
});

test("What it posts: a niche may post an upload category, and only such a niche may take its videos", async () => {
  const s = memoryDesk();
  const made = await B.savePage(s, NOW, { name: "Made up couple", styles: ["couples"], tiktok: "made_up_couple", instagram: "made_up_couple" });
  assert.deepEqual([made.family, B.stylesOf(made), B.isNotSet(made)], ["couples", ["couples"], false]);
  const both = await B.savePage(s, NOW, { id: made.id, styles: ["couples", "memes"] });
  assert.deepEqual(B.stylesOf(both), ["couples", "memes"]);
  const movieNiche = { id: "pgmadeupmovie", family: "movie", styles: ["movie"], tiktok: "m", retired: false };
  const rec = { group: "couples", own: true };
  assert.equal(B.groupOf(rec), "couples");
  assert.equal(B.mayTake(both, rec, "couples", [both, movieNiche]), true);
  assert.equal(B.mayTake(movieNiche, rec, "couples", [both, movieNiche]), false);
  assert.equal(B.mayTake(both, { group: "movie" }, "movie", [both, movieNiche]), false);
  /* no her-photos flag on a niche without Female power (English) */
  assert.equal(B.getsHers(both), false);
  /* the ready count of a category's uploads */
  assert.deepEqual(B.readyCounts([{ state: "ready", group: "couples" }, { state: "ready", group: "memes" }, { state: "taken", group: "memes" }]), { unsorted: 0, movie: 0, anime: 0, stock: 0, couples: 1, memes: 1 });
});

/* the fixture's movie niche posts Couples & romance, its YouTube on the phone */
async function couples({ warm = false } = {}) {
  const { s, send } = await room();
  const [pg] = await s.get(B.PAGES_KEY, { type: "json" });
  await s.setJSON(B.PAGES_KEY, [{ ...pg, name: "@made_up_couple", family: "couples", styles: ["couples"] }]);
  const st = await s.get(F.STATE, { type: "json" }), phone = st.phones[0].udid;
  if (warm) { st.accounts[GROUP[1]] = { ...st.accounts[GROUP[1]], status: "warming", warmDay: 2 }; await s.setJSON(F.STATE, st); }
  await F.setYoutube(s, { page: pg.id, handle: "made-up-couple-yt", phone }, NOW - 1000);
  const now = await s.get(F.STATE, { type: "json" });
  now.accounts[YT] = { ...now.accounts[GROUP[0]], phone, status: "posting", warmDay: 7 };
  await s.setJSON(F.STATE, now);
  return { s, send, page: pg.id };
}
async function uploadOne(x, kind, bytes = movie(1080, 1920)) {
  const { j: begun } = await json(x.send("posts/upload/begin", { kind, size: bytes.length, sha256: sha(bytes) }));
  await x.send("posts/upload/chunk?name=" + begun.name + "&i=0", bytes);
  const done = await json(x.send("posts/upload/commit", { name: begun.name, claude: true, calendar: true }));
  assert.equal(done.status, 200, JSON.stringify(done.j));
  return begun.name;
}

test("New post: an upload in Couples & romance is filed under it, its caption request names it, and it books TikTok, Instagram, then YouTube", async () => {
  const x = await couples(), day = "2026-12-10";
  const list = await json(x.send("posts"));
  assert.deepEqual(list.j.uploadKinds.map((k) => k.key).slice(-2), ["couples", "memes"]);
  assert.ok(["couples", "memes"].every((k) => list.j.banks.some((b) => b.id === k)));
  const name = await uploadOne(x, "couples");
  const rec = await x.s.get("post/" + name + ".json", { type: "json" });
  assert.deepEqual([rec.group, rec.own, !!rec.ownPage, !!rec.hers], ["couples", true, false, false]);
  const [q] = await C.waiting(x.s, NOW);
  assert.equal(q.category, "Couples & romance", "Codex is told the category's name");
  await C.answer(x.s, { ...q, caption: "Made up caption", frames: 8 }, NOW);
  const after = await json(x.send("posts"));
  const item = after.j.items.find((i) => i.id === name);
  assert.deepEqual([item.group, item.groupLabel, item.family], ["couples", "Couples & romance", "couples"]);
  assert.equal(after.j.banks.find((b) => b.id === "couples").ready, 1);
  assert.equal(after.j.low.some((l) => l.group === "couples"), false, "no low warning");
  const pair = { page: x.page, handle: "made-up-couple-yt", source: GROUP[0], phone: true };
  const slots = await F.calendarSlots(x.s, { kind: "couples", day, accounts: [...GROUP, YT], pair }, NOW);
  assert.ok(slots.times.length && slots.times.every((r) => r.length === 3));
  /* the group is whole: Instagram can't be left out */
  await assert.rejects(F.calendarSlots(x.s, { kind: "couples", day, accounts: [GROUP[0], YT], pair }, NOW), /Instagram/);
  /* another category's kind doesn't fit these accounts */
  await assert.rejects(F.calendarSlots(x.s, { kind: "memes", day, accounts: [...GROUP, YT], pair }, NOW), (e) => e.status === 409);
  const captionVersion = (await C.status(x.s, name)).draft.version;
  const req = { op: "add", edit: name, day, accounts: [...GROUP, YT], pair, captionVersion };
  const plan = await F.calendar(x.s, req, NOW);
  assert.equal(plan.ok, true, JSON.stringify(plan));
  const done = await F.calendar(x.s, { ...req, rev: plan.rev }, NOW, true);
  assert.equal(done.ok, true, JSON.stringify(done));
  const items = (await x.s.get("farm/posts.json", { type: "json" })).items.filter((i) => i.edit === name).sort((a, b) => a.at - b.at);
  assert.deepEqual(items.map((i) => i.platform), ["tiktok", "instagram", "youtube"], "the same video on all three");
  const taken = await x.s.get("post/" + name + ".json", { type: "json" });
  assert.deepEqual([taken.taken.page, taken.taken.family], [x.page, "couples"]);
});

test("New post: while the niche's Instagram warms up, a category upload can't be booked", async () => {
  const x = await couples({ warm: true });
  const pair = { page: x.page, handle: "made-up-couple-yt", source: GROUP[0], phone: true };
  await assert.rejects(F.calendarSlots(x.s, { kind: "couples", day: "2026-12-10", accounts: [...GROUP, YT], pair }, NOW), /Instagram/);
});

/* ---------- farm-link's newAccounts ---------- */
const PH1 = "00008101-00000000000000C1", PH2 = "00008101-00000000000000C2", PH3 = "00008101-00000000000000C3";
const TERMS = ["made up couple goals", "made up cute couple"];
async function farmStore({ phones = [PH1, PH2], youtubes = 0 } = {}) {
  const s = memoryDesk();
  const pages = [{ id: "pgoldniche01", name: "Old niche", family: "movie", styles: ["movie"], tiktok: "made_up_old_tt", instagram: "made_up_old_ig", youtube: "", warming: [], createdAt: "2026-12-01T00:00:00.000Z" }];
  for (let i = 0; i < youtubes; i++) pages.push({ id: "pgytniche0" + i, name: "Yt " + i, family: "movie", styles: ["movie"], tiktok: "made_up_yt_tt" + i, instagram: "", youtube: "made-up-busy-" + i, warming: [] });
  await s.setJSON(B.PAGES_KEY, pages);
  await s.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true, accounts: [] });
  await F.sync(s, { phones: phones.map((udid) => ({ udid, name: "Made up iPhone 12", model: "iPhone 12", online: true })), accounts: [] }, NOW - 60000);
  for (let i = 0; i < youtubes; i++) await F.setYoutube(s, { page: "pgytniche0" + i, handle: "made-up-busy-" + i, phone: PH1 }, NOW - 50000);
  return s;
}
const acc = async (s, id) => (await F.readSettings(s)).accounts.find((a) => a.id === id);

test("ready: true: one niche of three on the phone, What it posts kept, nothing warming, no warm-up days", async () => {
  const s = await farmStore({ youtubes: 2 });
  const out = await A.addFromFarm(s, NOW, [{ key: "pg-couple", phone: PH1, posts: ["couples"], tiktok: "made_up_couple_tt", instagram: "made_up_couple_ig", youtube: "Made-Up-Couple-YT", searchTerms: TERMS, ready: true }]);
  assert.deepEqual(out, [{ key: "pg-couple", status: "added", added: ["tiktok:made_up_couple_tt", "instagram:made_up_couple_ig", "youtube:made-up-couple-yt"] }]);
  const pages = await B.readPagesStrict(s), pg = A.holderOf(pages, "tiktok", "made_up_couple_tt");
  assert.equal(pg.instagram, "made_up_couple_ig"); assert.equal(pg.youtube, "Made-Up-Couple-YT");
  assert.deepEqual([B.stylesOf(pg), B.isNotSet(pg), B.warmingOf(pg), pg.fromFarm], [["couples"], false, [], true]);
  assert.equal(B.youtubeOnPhone(pg), true, "its channel runs on the phone");
  for (const id of ["tiktok:made_up_couple_tt", "instagram:made_up_couple_ig", "youtube:made-up-couple-yt"]) {
    const a = await acc(s, id);
    assert.deepEqual([a.phone, a.page, a.enabled, a.warming.daysNeeded], [PH1, pg.id, true, 0], id);
    assert.deepEqual(a.warming.searchTerms, TERMS, id);
  }
  assert.equal(A.accountOut(pg, "tiktok").notReady, false);
  /* the phone now holds three channels; a fourth is refused */
  const s2 = await farmStore({ youtubes: 3 });
  const full = await A.addFromFarm(s2, NOW, [{ key: "pg-couple", phone: PH1, posts: ["couples"], tiktok: "made_up_couple_tt", youtube: "made-up-couple-yt", ready: true }]);
  assert.equal(full[0].status, "failed");
  assert.match(full[0].why, /not on the phone yet: That phone already runs .* and .*holds 3 YouTube/);
});

test("no ready: an upload category is kept (the 7-day warm-up stays); a Make category stays Not set yet", async () => {
  const s = await farmStore();
  const out = await A.addFromFarm(s, NOW, [
    { key: "pg-memes", phone: PH2, posts: ["memes"], tiktok: "made_up_memes_tt", instagram: "made_up_memes_ig", youtube: "made-up-memes-yt", searchTerms: ["made up memes"] },
    { key: "pg-stock", phone: PH2, posts: ["stock"], tiktok: "made_up_stock_tt", instagram: "made_up_stock_ig" },
    { key: "pg-mixed", phone: PH1, posts: ["movie", "couples", "nope"], tiktok: "made_up_mixed_tt" },
  ]);
  assert.deepEqual(out.map((o) => o.status), ["added", "added", "added"]);
  const pages = await B.readPagesStrict(s), of = (h) => A.holderOf(pages, "tiktok", h);
  assert.deepEqual(B.stylesOf(of("made_up_memes_tt")), ["memes"]);
  assert.equal(B.isNotSet(of("made_up_stock_tt")), true, "farm-link's old default is never a type");
  assert.deepEqual(B.stylesOf(of("made_up_mixed_tt")), ["couples"], "only the upload category");
  for (const id of ["tiktok:made_up_memes_tt", "instagram:made_up_memes_ig", "youtube:made-up-memes-yt"]) {
    const a = await acc(s, id);
    assert.deepEqual([a.phone, a.warming.daysNeeded], [PH2, 7], id);
    assert.deepEqual(a.warming.searchTerms, ["made up memes"], id + ": the channel warms on the niche's searches too");
  }
  assert.deepEqual(B.warmingOf(of("made_up_memes_tt")), [], "HQ leaves the warm-up to the farm, as before");
  /* the ready rule in one place */
  assert.deepEqual(A.farmPosts(["stock", "memes", "journal"], false), ["memes"]);
  assert.deepEqual(A.farmPosts(["stock", "memes", "journal"], true), ["stock", "memes"]);
  assert.deepEqual(A.farmPosts("memes", true), []);
});

test("a channel whose phone HQ hasn't heard of yet: failed now (the rest is in), on the phone at the next sync", async () => {
  const s = await farmStore({ phones: [PH1] });
  const row = { key: "pg-new", phone: PH3, posts: ["memes"], tiktok: "made_up_new_tt", instagram: "made_up_new_ig", youtube: "made-up-new-yt" };
  const [first] = await A.addFromFarm(s, NOW, [row]);
  assert.equal(first.status, "failed", "farm-link sends it again");
  assert.match(first.why, /not on the phone yet/);
  const pg = A.holderOf(await B.readPagesStrict(s), "youtube", "made-up-new-yt");
  assert.ok(pg && pg.tiktok === "made_up_new_tt", "the niche is in HQ");
  assert.equal((await acc(s, "tiktok:made_up_new_tt")).phone, PH3);
  /* the phone checks in; farm-link sends the same row */
  await F.sync(s, { phones: [PH1, PH3].map((udid) => ({ udid, online: true })), accounts: [] }, NOW + 1000);
  const [again] = await A.addFromFarm(s, NOW + 2000, [row]);
  assert.deepEqual([again.status, again.added], ["added", ["youtube:made-up-new-yt"]]);
  assert.equal(B.youtubeOnPhone(A.holderOf(await B.readPagesStrict(s), "youtube", "made-up-new-yt")), true);
  const [third] = await A.addFromFarm(s, NOW + 3000, [row]);
  assert.equal(third.status, "exists");
});

test("ready on a niche HQ half has: a Not set yet niche gets the categories, a set one keeps Luke's", async () => {
  const s = await farmStore();
  const pages = await B.readPagesStrict(s);
  pages.push({ id: "pgnotset0001", name: "@made_up_half_tt", family: "movie", notSet: true, tiktok: "made_up_half_tt", instagram: "", youtube: "", warming: [] });
  await s.setJSON(B.PAGES_KEY, pages);
  await A.addFromFarm(s, NOW, [{ key: "a", phone: PH1, posts: ["couples"], tiktok: "made_up_half_tt", instagram: "made_up_half_ig", ready: true },
    { key: "b", phone: PH1, posts: ["couples"], tiktok: "made_up_old_tt", instagram: "made_up_other_ig", ready: true }]);
  const now = await B.readPagesStrict(s);
  assert.deepEqual(B.stylesOf(now.find((p) => p.id === "pgnotset0001")), ["couples"]);
  assert.deepEqual(B.stylesOf(now.find((p) => p.id === "pgoldniche01")), ["movie"], "a set niche is Luke's");
  assert.equal(now.find((p) => p.id === "pgoldniche01").instagram, "made_up_old_ig", "a handle HQ has is never changed");
});

test("ready on handles Luke added in Accounts first: the niche gets the categories and the farm skips the warm-up", async () => {
  const s = await farmStore();
  await A.saveNiche(s, NOW - 5000, { tiktok: "made_up_pre_tt", instagram: "made_up_pre_ig", posts: [], fromFarm: true });
  assert.equal(B.isNotSet(A.holderOf(await B.readPagesStrict(s), "tiktok", "made_up_pre_tt")), true);
  /* Accounts put both on the farm with no phone; the farm already warms the TikTok on the phone (7 days) */
  await F.saveSettings(s, { account: "tiktok:made_up_pre_tt", phone: PH1 }, NOW - 4000);
  assert.equal((await acc(s, "tiktok:made_up_pre_tt")).warming.daysNeeded, 7);
  assert.equal((await acc(s, "instagram:made_up_pre_ig")).phone, "");
  const [out] = await A.addFromFarm(s, NOW, [{ key: "pre", phone: PH1, posts: ["couples"], tiktok: "made_up_pre_tt", instagram: "made_up_pre_ig", ready: true }]);
  assert.deepEqual([out.status, out.added], ["added", ["tiktok:made_up_pre_tt", "instagram:made_up_pre_ig"]]);
  assert.deepEqual(B.stylesOf(A.holderOf(await B.readPagesStrict(s), "tiktok", "made_up_pre_tt")), ["couples"]);
  for (const id of ["tiktok:made_up_pre_tt", "instagram:made_up_pre_ig"]) assert.deepEqual([(await acc(s, id)).warming.daysNeeded, (await acc(s, id)).phone], [0, PH1], id);
  const [again] = await A.addFromFarm(s, NOW + 1000, [{ key: "pre", phone: PH1, posts: ["couples"], tiktok: "made_up_pre_tt", instagram: "made_up_pre_ig", ready: true }]);
  assert.equal(again.status, "exists", "nothing left to do");
  /* without ready, the same row changes nothing it already has */
  const s2 = await farmStore();
  await A.saveNiche(s2, NOW - 5000, { tiktok: "made_up_pre_tt", posts: [], fromFarm: true });
  await F.saveSettings(s2, { account: "tiktok:made_up_pre_tt", phone: PH1 }, NOW - 4000);
  const [no] = await A.addFromFarm(s2, NOW, [{ key: "pre", phone: PH1, posts: ["couples"], tiktok: "made_up_pre_tt" }]);
  assert.equal(no.status, "exists", "already on the phone");
  assert.equal(B.isNotSet(A.holderOf(await B.readPagesStrict(s2), "tiktok", "made_up_pre_tt")), true);
  assert.equal((await acc(s2, "tiktok:made_up_pre_tt")).warming.daysNeeded, 7);
});

test("a YouTube channel HQ already has, with a new TikTok and Instagram: the channel joins the phone too", async () => {
  const s = await farmStore();
  await A.saveNiche(s, NOW - 5000, { youtube: "made-up-known-yt", posts: [], fromFarm: true });
  const [out] = await A.addFromFarm(s, NOW, [{ key: "k", phone: PH1, posts: ["couples"], tiktok: "made_up_known_tt", instagram: "made_up_known_ig", youtube: "made-up-known-yt", ready: true }]);
  assert.deepEqual([out.status, out.added], ["added", ["tiktok:made_up_known_tt", "instagram:made_up_known_ig", "youtube:made-up-known-yt"]]);
  const pg = A.holderOf(await B.readPagesStrict(s), "youtube", "made-up-known-yt");
  assert.equal(pg.tiktok, "made_up_known_tt");
  assert.equal(B.youtubeOnPhone(pg), true);
  assert.equal((await acc(s, "youtube:made-up-known-yt")).phone, PH1);
});

test("the 11 Dec one-off fix never touches a niche made after it", () => {
  const base = { family: "couples", styles: ["couples"], tiktok: "made_up_fix_tt", instagram: "made_up_fix_ig", youtube: "", retired: false };
  const settings = { accounts: [{ id: "tiktok:made_up_fix_tt", enabled: true }, { id: "instagram:made_up_fix_ig", enabled: true }] };
  const state = { accounts: { "tiktok:made_up_fix_tt": { status: "warming" }, "instagram:made_up_fix_ig": { status: "warming" } } };
  const old = { ...base, id: "pgfixold0001", createdAt: "2026-12-10T12:00:00.000Z" };
  const fresh = { ...base, id: "pgfixnew0001", createdAt: "2027-01-02T20:00:00.000Z" };
  assert.deepEqual(A.notSetMatches([old], settings, state, [], new Set()).map((p) => p.id), ["pgfixold0001"], "what it fixed then, it still would");
  assert.deepEqual(A.notSetMatches([fresh], settings, state, [], new Set()), []);
});

/* ---------- the Phones page ---------- */
function page() {
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { getJSON: () => new Promise(() => {}), postJSON: () => new Promise(() => {}), me: { name: "Luke", role: "admin", owner: true } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null } };
  const ctx = { window: win, document: doc, navigator: {}, location: { search: "" }, localStorage: { getItem: () => null, setItem() {} },
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, console, Intl, Date };
  win.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  vm.runInContext(read("js/hq-lib.js"), ctx); win.HQLib = win.HQLib || ctx.HQLib;
  vm.runInContext(read("js/hq-report.js"), ctx); vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state() };
}

test("Phones: a farm phone with no accounts has its card, and three iPhone 12s read apart", () => {
  const { H } = page();
  assert.deepEqual(["Farm iPhone 12", "Farm iPhone 12 (2)", "Farm iPhone 12 (3)", "Iphone 12 (black)", "Blue Iphone13"].map(H.phoneName),
    ["iPhone 12", "iPhone 12 (2)", "iPhone 12 (3)", "Black iPhone 12", "Blue iPhone 13"]);
  const f = { now: NOW, timezone: "Europe/Dublin", online: true, lastSync: NOW - 30000, schedule: [], needs: [], activity: [],
    accounts: [{ id: "tiktok:made_up_a", handle: "made_up_a", label: "@made_up_a", phone: "ph-one", status: "posting", enabled: true }],
    phones: [{ udid: "ph-one", name: "Farm iPhone 12", online: true, accounts: ["tiktok:made_up_a"] },
      { udid: "ph-three", name: "Farm iPhone 12 (3)", model: "iPhone 12", ios: "26.2", online: true, accounts: [] }] };
  const html = H.phonesListHtml(f);
  assert.match(html, /aria-label="iPhone 12 \(3\)"/);
  assert.match(html, /2 iPhones online/);
  const card = html.slice(html.indexOf('aria-label="iPhone 12 (3)"'));
  assert.match(card, /No account on it yet/);
  /* the target stays two a phone (26 Dec rule): a phone with no third signed in is never offered one */
  assert.match(card, /<b>TikTok<\/b><span>0 \/ 2<\/span>/);
  assert.match(html, /How the phones work[\s\S]*Allow two accounts per app/);
  /* a phone that holds a third shows its third slot (up to the farm's cap), and open slots only count up to two */
  const three = ["a", "b", "c"].flatMap((x) => ["tiktok", "youtube"].map((pl) => ({ id: pl + ":made_up_" + x, handle: "made_up_" + x, label: "@made_up_" + x, phone: "ph-one", status: "posting", enabled: true })));
  const g = { ...f, perPhone: 3, accounts: three, phones: [{ udid: "ph-one", name: "Farm iPhone 12", online: true, accounts: three.map((a) => a.id) }] };
  const h3 = H.phonesListHtml(g);
  assert.match(h3, /<b>TikTok<\/b><span>3 \/ 3<\/span><em>(<i class="used"><\/i>){3}<\/em><small>Full<\/small>/);
  assert.match(h3, /<b>Instagram<\/b><span>0 \/ 2<\/span>/);
  assert.match(h3, /Open slots <b>0 TikTok<\/b> <b>2 Instagram<\/b> <b>0 YouTube<\/b>/);
  assert.match(H.phonesListHtml({ ...g, perPhone: 2 }), /<b>TikTok<\/b><span>3 \/ 2<\/span>.*?<small>Over target<\/small>/, "past the farm's cap");
});

test("New post: a category's niche is one whole group, and says so while it warms up", () => {
  const p = page(), PG = "pgmadeupmemes";
  const a = (id, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], label: "@" + id.split(":")[1], page: PG, phone: "p1", status: "posting", enabled: true, heard: NOW, posting: { on: true }, ...o });
  const pg = { id: PG, name: "@made_up_memes", family: "memes", styles: ["memes"], tiktok: "made_up_memes", instagram: "made_up_memes", youtube: "made-up-memes-yt", youtubePhone: true, retired: false, access: {}, warming: [] };
  const kinds = P.kindsOut([pg]);
  const set = (accounts) => { p.st.setup = { pages: [pg] }; p.st.posts = { pages: [pg], uploadKinds: kinds, items: [] }; p.st.sub = "farm";
    p.st.farm = { now: NOW, timezone: "UTC", online: true, lastSync: NOW, phones: [{ udid: "p1", name: "Made up iPhone", online: true }], schedule: [], activity: [], needs: [], accounts }; };
  set([a("tiktok:made_up_memes"), a("instagram:made_up_memes"), a("youtube:made-up-memes-yt")]);
  let [x] = p.H.plannerPairs().filter((y) => y.kind === "memes");
  assert.equal(x.label, "Memes"); assert.equal(x.grouped, true); assert.equal(x.available, true, x.issue);
  assert.deepEqual([x.tt.id, x.ig.id, x.yt.id], ["tiktok:made_up_memes", "instagram:made_up_memes", "youtube:made-up-memes-yt"]);
  assert.equal(p.H.plannerPairs().filter((y) => y.kind === "couples").length, 0, "no niche posts Couples & romance here");
  set([a("tiktok:made_up_memes", { status: "warming", warmDay: 2 }), a("instagram:made_up_memes", { status: "warming", warmDay: 2 }), a("youtube:made-up-memes-yt", { status: "warming" })]);
  [x] = p.H.plannerPairs().filter((y) => y.kind === "memes");
  assert.deepEqual([x.available, x.issue, x.warm], [false, "TikTok still warming up", true]);
  /* What it posts offers both categories */
  p.st.setup = { pages: [pg], families: B.FAMILIES };
  p.st.addAcc = { niche: true, handles: {}, posts: ["memes"] };
  const form = p.H.addNicheHtml();
  assert.match(form, /data-acaddpost="couples"> <span><b>Couples &amp; romance<\/b>/);
  assert.match(form, /data-acaddpost="memes" checked> <span><b>Memes<\/b>/);
});
