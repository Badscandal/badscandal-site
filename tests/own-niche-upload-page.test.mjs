/* New post's Account group for a named "Not set yet" niche, on screen (26 Dec 2026, js/hq-edits.js; Luke: "we need to
   update the account group section in calendar if i want to add a video myself which i will do a lot for the bikequeen
   and dance queen"). What it pins: the niche's own choice shows as a group named by the niche, with its TikTok, its
   Instagram and its phone YouTube, TikTok first; while an account warms up the group is there but can't be chosen and
   says why; no other niche's accounts are offered its videos; the existing groups are unchanged; the upload form offers
   the niche's choice. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const NOW = Date.now(), PG = "pgmadeupdance", MPG = "pgmadeupmovie", KEY = "niche:" + PG;
const TT = "tiktok:made_up_dance", IG = "instagram:made_up_dance", YT = "youtube:made-up-dance-yt", MTT = "tiktok:made_up_movie", MIG = "instagram:made_up_movie";
function page() {
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { getJSON: () => new Promise(() => {}), postJSON: () => new Promise(() => {}), me: { name: "Luke", role: "admin", owner: true } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null } };
  const ctx = { window: win, document: doc, navigator: {}, location: { search: "" }, localStorage: { getItem: () => null, setItem() {} },
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, console, Intl, Date };
  win.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-lib.js"), ctx); win.HQLib = win.HQLib || ctx.HQLib;
  vm.runInContext(read("js/hq-report.js"), ctx); vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state() };
}
const acc = (id, pg, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], label: "@" + id.split(":")[1], page: pg, phone: "p1", status: "posting", enabled: true, heard: NOW, posting: { on: true, posts: 2, everyDays: 7 }, health: { at: NOW - 3600000, status: "ok", text: "No restrictions." }, ...o });
const niche = (o = {}) => ({ id: PG, name: "Made up dance", notSet: true, family: "", styles: [], tiktok: "made_up_dance", instagram: "made_up_dance", youtube: "made-up-dance-yt", youtubePhone: true, retired: false, access: {}, warming: [], ...o });
const moviePg = { id: MPG, name: "@made_up_movie", family: "movie", styles: ["movie"], tiktok: "made_up_movie", instagram: "made_up_movie", youtube: "made-up-movie-yt", youtubePhone: true, retired: false, access: {}, warming: [] };
const KINDS = [{ key: "movie", label: "Movie edits" }, { key: "anime", label: "Anime Edits" }, { key: "stock", label: "Female power (English)" }, { key: "stock-hers", label: "Female power (English) · her photos & videos" }, { key: KEY, label: "Made up dance", ownPage: PG }];
function set(p, { pg = niche(), accounts } = {}) {
  const pages = [pg, moviePg];
  p.st.setup = { pages }; p.st.posts = { pages, uploadKinds: KINDS, items: [] }; p.st.sub = "farm";
  p.st.farm = { now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, phones: [{ udid: "p1", name: "Made up iPhone", online: true }], schedule: [], activity: [], needs: [],
    accounts: accounts || [acc(TT, PG), acc(IG, PG), acc(YT, PG), acc(MTT, MPG), acc(MIG, MPG), acc("youtube:made-up-movie-yt", MPG)] };
}

test("New post: the niche shows as its own group, TikTok + Instagram + its phone YouTube, and only its accounts", () => {
  const p = page(); set(p);
  const pairs = p.H.plannerPairs();
  const own = pairs.filter((x) => x.kind === KEY);
  assert.equal(own.length, 1);
  const [x] = own;
  assert.equal(x.label, "Made up dance"); assert.equal(x.grouped, true); assert.equal(x.available, true, x.issue);
  assert.equal(x.tt.id, TT); assert.equal(x.ig.id, IG); assert.equal(x.yt.id, YT);
  assert.deepEqual({ ...x.pair }, { page: PG, source: TT, handle: "made-up-dance-yt", phone: true });
  /* composerAccounts books a grouped pair as [TikTok, Instagram] + its YouTube once it posts */
  assert.match(read("js/hq-edits.js"), /return \(x\.grouped \|\| c\.ig \? \[x\.tt\.id,x\.ig\.id\] : \[x\.tt\.id\]\)\.concat\(x\.yt \? \[x\.yt\.id\] : \[\]\);/);
  const route = p.H.plannerRoute(x, false, "");
  assert.match(route, /TikTok<\/b> @made_up_dance/); assert.match(route, /Instagram<\/b> @made_up_dance/); assert.match(route, /YouTube<\/b> @made-up-dance-yt/);
  assert.match(route, /at least 30 minutes apart, TikTok first/);
  /* the movie group is as before: movie kind, its own accounts; no movie account is in the niche's group */
  const mv = pairs.filter((y) => y.kind === "movie");
  assert.equal(mv.length, 1); assert.equal(mv[0].tt.id, MTT); assert.equal(mv[0].label, "Movie edits");
  assert.ok(pairs.every((y) => y.kind === KEY ? y.tt.set === PG : y.tt.set !== PG), "the niche Not set yet is in no type's group");
  /* a saved own video is offered its niche's accounts only */
  const item = { id: "upmadeup1", family: KEY, group: KEY, groupLabel: "Made up dance", ownPage: PG, state: "ready" };
  assert.deepEqual([...p.H.schedAccounts(item).map((r) => r.id)], [TT, IG, YT]);
  assert.deepEqual([...p.H.plannerPairs(item).map((y) => y.kind)], [KEY]);
  /* a movie edit never gets the niche's accounts */
  assert.ok(p.H.schedAccounts({ id: "m1", family: "movie", state: "ready" }).every((r) => r.set === MPG));
});

test("New post: while the niche's TikTok or Instagram warms up, its group shows but can't be chosen, and says why", () => {
  const p = page();
  set(p, { accounts: [acc(TT, PG, { status: "warming", warmDay: 2, warmDaysNeeded: 7 }), acc(IG, PG), acc(YT, PG)] });
  let [x] = p.H.plannerPairs().filter((y) => y.kind === KEY);
  assert.equal(x.available, false); assert.equal(x.issue, "TikTok still warming up"); assert.equal(x.warm, true);
  set(p, { accounts: [acc(TT, PG), acc(IG, PG, { status: "warming", warmDay: 3, warmDaysNeeded: 7 }), acc(YT, PG)] });
  [x] = p.H.plannerPairs().filter((y) => y.kind === KEY);
  assert.equal(x.available, false); assert.equal(x.issue, "Instagram still warming up");
  /* an account that is not warming but can't post says Check, as the other groups do */
  set(p, { accounts: [acc(TT, PG, { status: "signed_in_elsewhere" }), acc(IG, PG), acc(YT, PG)] });
  [x] = p.H.plannerPairs().filter((y) => y.kind === KEY);
  assert.equal(x.available, false); assert.equal(x.issue, "Check TikTok"); assert.equal(x.warm, false);
  /* the YouTube still warming: the group books without it, as every phone group does */
  set(p, { accounts: [acc(TT, PG), acc(IG, PG), acc(YT, PG, { status: "warming", warmDay: 1 })] });
  [x] = p.H.plannerPairs().filter((y) => y.kind === KEY);
  assert.equal(x.available, true); assert.equal(x.yt, null);
});

test("the composer's Account group select lists the niche by name, greyed with its reason while it warms", () => {
  const p = page(); set(p, { accounts: [acc(TT, PG, { status: "warming", warmDay: 2 }), acc(IG, PG), acc(YT, PG)] });
  const opts = p.H.plannerPairs().map((x) => x.label + (x.issue ? " · " + x.issue : ""));
  assert.ok(opts.includes("Made up dance · TikTok still warming up"));
  /* the hook only names data, so the source is checked too: a disabled option and the warm-up words in the message */
  const src = read("js/hq-edits.js");
  assert.match(src, /picked\.warm\?": posting starts when the warm-up is done\.":" in Farm\."/);
  assert.match(src, /\(x\.available\?"":" disabled"\)/);
});

test("the upload form offers the niche's choice by its name", () => {
  const p = page(); set(p);
  p.st.up = { kind: "" };
  const h = p.H.uploadHtml();
  assert.match(h, /<option value="niche:pgmadeupdance">Made up dance<\/option>/);
  assert.match(h, /<option value="movie">Movie edits<\/option>/);
});
