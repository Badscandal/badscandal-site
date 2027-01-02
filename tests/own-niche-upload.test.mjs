/* A video uploaded for one named "Not set yet" niche (26 Dec 2026, Luke: "we need to update the account group section
   in calendar if i want to add a video myself which i will do a lot, for the new niches"). What it pins:
   - the upload choice "niche:<page id>" is offered only for a live niche Not set yet that was given its own name;
   - the upload is accepted with it and filed as group "own" + ownPage; its caption request says the niche's name;
   - only that niche may take, schedule or post it; another niche, a movie niche and a renamed-to-a-type niche can't
     have it offered, and a niche given a type keeps its old own videos while the choice goes away;
   - the calendar books it as one group: TikTok, then Instagram, then the phone's YouTube, 30 minutes apart;
   - the existing kinds are unchanged.
   Every name and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import { samplePosts } from "../netlify/lib/edits-sample.mjs";
import { room, accounts as GROUP, NOW, sha } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";

const NICHE = { id: "pgmadeupdance", name: "Made up dance", notSet: true, family: "", styles: [], tiktok: "made_up_dance", instagram: "made_up_dance", youtube: "", warming: [] };
const MOVIE = { id: "pgmadeupmovie", name: "@made_up_movie", family: "movie", styles: ["movie"], tiktok: "made_up_movie", instagram: "made_up_movie", youtube: "", warming: [] };
const KEY = "niche:" + NICHE.id;

test("the niche's own upload choice: only a live, named niche that is Not set yet", () => {
  const kinds = P.uploadKinds([NICHE, MOVIE, { ...NICHE, id: "pgunnamed", name: "@made_up_x" }, { ...NICHE, id: "pgretired", name: "Made up gone", retired: true },
    { ...NICHE, id: "pgblank", name: "  " }, { ...NICHE, id: "pgtyped", name: "Made up typed", notSet: false, family: "movie", styles: ["movie"] }]);
  /* 2 Jan 2027: + the upload categories, still before the niches */
  assert.deepEqual(kinds.slice(0, 6).map((k) => k.key), ["movie", "anime", "stock", "stock-hers", "couples", "memes"], "the existing kinds first, unchanged");
  assert.deepEqual(kinds.slice(6), [{ key: KEY, label: "Made up dance", group: "own", ownPage: NICHE.id }]);
  assert.deepEqual(P.kindsOut([NICHE]).at(-1), { key: KEY, label: "Made up dance", ownPage: NICHE.id });
  assert.deepEqual(P.uploadKinds([]).map((k) => k.key), P.OWN_KINDS.map((k) => k.key));
  assert.equal(P.kindFor("niche:pgmadeupmovie", [NICHE, MOVIE]), null);
  /* the sample has no such niche: its kinds are the six categories */
  assert.deepEqual(samplePosts(NOW).uploadKinds.map((k) => k.key), ["movie", "anime", "stock", "stock-hers", "couples", "memes"]);
});

test("mayTake / mayPost: an own video goes to its niche only; nothing else changes", () => {
  const rec = { name: "upmadeup1", state: "ready", group: "own", ownPage: NICHE.id, own: true };
  const other = { ...NICHE, id: "pgmadeupbike", name: "Made up bike" };
  assert.equal(B.groupOf(rec), "own");
  assert.equal(B.mayTake(NICHE, rec, "own", [NICHE, MOVIE]), true);
  assert.equal(B.mayPost(NICHE, rec), true);
  for (const pg of [MOVIE, other, { ...NICHE, retired: true }, null]) {
    assert.equal(B.mayTake(pg, rec, "own", [NICHE, MOVIE]), false);
    assert.equal(B.mayPost(pg, rec), false);
  }
  /* even under a type's name, an own video stays its niche's */
  assert.equal(B.mayTake(MOVIE, { ...rec, group: "movie" }, "movie", [MOVIE]), false);
  /* a damaged record with no niche goes nowhere */
  assert.equal(B.mayTake(NICHE, { group: "own" }, "own", [NICHE]), false);
  /* an upload kind works as the record (the calendar asks with it) */
  assert.equal(B.mayTake(NICHE, P.kindFor(KEY, [NICHE]), "own", [NICHE]), true);
  assert.equal(B.mayTake(MOVIE, P.kindFor(KEY, [NICHE]), "own", [NICHE, MOVIE]), false);
  /* no niche handles "own" as a type, and a Not set yet niche still takes no type */
  assert.equal(B.handlesStyle(NICHE, "own"), false);
  assert.equal(B.mayTake(NICHE, { group: "movie" }, "movie", [NICHE]), false);
  /* existing kinds as before */
  assert.equal(B.mayTake(MOVIE, { group: "movie" }, "movie", [MOVIE]), true);
  assert.equal(B.mayPost(MOVIE, { group: "movie" }), true);
  /* banks: an own video counts in no type's bank and not as Not sorted; it has its niche's bank */
  const counts = B.readyCounts([rec, { name: "x", state: "ready", group: "movie" }]);
  assert.equal(counts.movie, 1); assert.equal(counts.unsorted, 0);
  assert.deepEqual(B.ownBanks([rec], [NICHE, MOVIE]).map((b) => [b.id, b.name, b.ready, b.retired]), [[KEY, "Made up dance", 1, false]]);
  /* the niche given a type: the choice goes, its own videos stay listed (and its) while they wait */
  const typed = { ...NICHE, notSet: false, family: "movie", styles: ["movie"] };
  assert.equal(P.kindFor(KEY, [typed]), null);
  assert.deepEqual(B.ownBanks([rec], [typed]).map((b) => [b.id, b.name, b.ready, b.retired]), [[KEY, "Made up dance", 1, true]]);
  assert.deepEqual(B.ownBanks([], [typed]), []);
  assert.equal(B.mayTake(typed, rec, "own", [typed]), true);
  assert.equal(B.mayPost(typed, rec), true);
});

/* the caption fixture's page, turned into a named niche Not set yet, with its YouTube on the phone; a movie niche
   with its own two phone accounts beside it */
const MTT = "tiktok:made_up_movie", MIG = "instagram:made_up_movie", PHONE_YT = "youtube:made-up-dance-yt";
async function niche({ warm = false } = {}) {
  const { s, send } = await room();
  const [pg] = await s.get(B.PAGES_KEY, { type: "json" });
  await s.setJSON(B.PAGES_KEY, [{ ...pg, name: "Made up dance", notSet: true, family: "", styles: [] }, MOVIE]);
  const set = await s.get(F.SETTINGS, { type: "json" }), phone = set.accounts.find((a) => a.id === GROUP[0]).phone;
  for (const id of [MTT, MIG]) await F.saveSettings(s, { account: id, page: MOVIE.id, phone }, NOW - 5000);
  const st = await s.get(F.STATE, { type: "json" });
  if (!(st.phones || []).some((p) => p.udid === phone)) st.phones = [...(st.phones || []), { udid: phone, online: true }];
  for (const id of [MTT, MIG]) st.accounts[id] = { ...st.accounts[GROUP[0]], phone };
  if (warm) st.accounts[GROUP[0]] = { ...st.accounts[GROUP[0]], status: "warming", warmDay: 2 };
  await s.setJSON(F.STATE, st);
  await F.setYoutube(s, { page: pg.id, handle: "made-up-dance-yt", phone }, NOW - 1000);
  const now = await s.get(F.STATE, { type: "json" });
  now.accounts[PHONE_YT] = { ...now.accounts[GROUP[1]], phone, status: "posting", warmDay: 7 };
  await s.setJSON(F.STATE, now);
  return { s, send, page: pg.id };
}
const json = async (p) => { const r = await p; return { status: r.status, j: await r.json() }; };

test("upload: accepted with the niche's choice, filed for that niche only; a niche that isn't one is refused", async () => {
  const x = await niche(), key = "niche:" + x.page, bytes = movie(1080, 1920);
  const list = await json(x.send("posts"));
  assert.equal(list.status, 200);
  assert.deepEqual(list.j.uploadKinds.at(-1), { key, label: "Made up dance", ownPage: x.page });
  assert.ok(list.j.banks.some((b) => b.id === key && b.name === "Made up dance"));
  for (const bad of ["niche:" + MOVIE.id, "niche:pgnothere", "own"]) {
    const r = await json(x.send("posts/upload/begin", { kind: bad, size: bytes.length, sha256: sha(bytes) }));
    assert.equal(r.status, 400, bad); assert.match(r.j.error, /Made up dance/);
  }
  const { j: begun } = await json(x.send("posts/upload/begin", { kind: key, size: bytes.length, sha256: sha(bytes) }));
  await x.send("posts/upload/chunk?name=" + begun.name + "&i=0", bytes);
  const done = await json(x.send("posts/upload/commit", { name: begun.name, claude: true, calendar: true }));
  assert.equal(done.status, 200, JSON.stringify(done.j));
  const rec = await x.s.get("post/" + begun.name + ".json", { type: "json" });
  assert.equal(rec.group, "own"); assert.equal(rec.ownPage, x.page); assert.equal(rec.ownLabel, "Made up dance");
  const [q] = await C.waiting(x.s, NOW);
  assert.equal(q.category, "Made up dance", "Codex is told the niche's name");
  const after = await json(x.send("posts"));
  const item = after.j.items.find((i) => i.id === begun.name);
  assert.equal(item.group, key); assert.equal(item.groupLabel, "Made up dance"); assert.equal(item.ownPage, x.page);
  assert.equal(after.j.banks.find((b) => b.id === key).ready, 1);
  assert.equal(after.j.banks.find((b) => b.id === "unsorted"), undefined);
  /* only its niche can take it */
  await assert.rejects(P.take(x.s, { name: begun.name, page: MOVIE.id, by: "Made up" }, NOW), (e) => e.status === 409 && e.code === "own");
  await assert.rejects(P.sort(x.s, { name: begun.name, group: "movie" }, NOW), (e) => e.code === "own");
  assert.equal((await x.s.get("post/" + begun.name + ".json", { type: "json" })).state, "ready");
});

test("calendar: the niche's group books TikTok, Instagram, then its phone YouTube; no other group may have it", async () => {
  const x = await niche(), key = "niche:" + x.page, bytes = movie(1080, 1920);
  const { j: begun } = await json(x.send("posts/upload/begin", { kind: key, size: bytes.length, sha256: sha(bytes) }));
  await x.send("posts/upload/chunk?name=" + begun.name + "&i=0", bytes);
  await x.send("posts/upload/commit", { name: begun.name, claude: true, calendar: true });
  const [q] = await C.waiting(x.s, NOW);
  await C.answer(x.s, { ...q, caption: "Made up caption #test", frames: 8 }, NOW);
  const pair = { page: x.page, handle: "made-up-dance-yt", source: GROUP[0], phone: true }, day = "2026-12-10";
  const slots = await F.calendarSlots(x.s, { kind: key, day, accounts: [...GROUP, PHONE_YT], pair }, NOW);
  assert.ok(slots.times.length); assert.ok(slots.times.every((r) => r.length === 3 && r[0] < r[1] && r[1] < r[2]));
  /* the niche's own kind on another group, or another niche's kind, is refused */
  const moviePair = { page: MOVIE.id, handle: "", source: MTT, phone: true };
  await assert.rejects(F.calendarSlots(x.s, { kind: key, day, accounts: [MTT, MIG], pair: moviePair }, NOW), (e) => e.status === 409);
  await assert.rejects(F.calendarSlots(x.s, { kind: "niche:" + MOVIE.id, day, accounts: [MTT, MIG], pair: moviePair }, NOW), /Choose an account group/);
  /* the group is whole: Instagram can't be left out */
  await assert.rejects(F.calendarSlots(x.s, { kind: key, day, accounts: [GROUP[0], PHONE_YT], pair }, NOW), /Instagram/);
  /* the niche given a type: its saved own video still asks its niche's times (naming itself), nothing else does */
  const pages = await x.s.get(B.PAGES_KEY, { type: "json" });
  await x.s.setJSON(B.PAGES_KEY, pages.map((p) => (p.id === x.page ? { ...p, notSet: false, family: "movie", styles: ["movie"] } : p)));
  await assert.rejects(F.calendarSlots(x.s, { kind: key, day, accounts: [...GROUP, PHONE_YT], pair }, NOW), /Choose an account group/);
  assert.ok((await F.calendarSlots(x.s, { kind: key, edit: begun.name, day, accounts: [...GROUP, PHONE_YT], pair }, NOW)).times.length);
  await assert.rejects(F.calendarSlots(x.s, { kind: key, edit: begun.name, day, accounts: [MTT, MIG], pair: moviePair }, NOW), (e) => e.status === 409);
  await x.s.setJSON(B.PAGES_KEY, pages);
  const captionVersion = (await C.status(x.s, begun.name)).draft.version;
  const onMovie = await F.calendar(x.s, { op: "add", edit: begun.name, day, accounts: [MTT, MIG], captionVersion }, NOW).catch((e) => ({ ok: false, e }));
  assert.equal(onMovie.ok, false, "a movie niche's accounts never get it"); assert.equal(onMovie.refusal.code, "locked");
  const req = { op: "add", edit: begun.name, day, accounts: [...GROUP, PHONE_YT], pair, captionVersion };
  const plan = await F.calendar(x.s, req, NOW);
  assert.equal(plan.ok, true, JSON.stringify(plan));
  const done = await F.calendar(x.s, { ...req, rev: plan.rev }, NOW, true);
  assert.equal(done.ok, true, JSON.stringify(done));
  const items = (await x.s.get("farm/posts.json", { type: "json" })).items.filter((i) => i.edit === begun.name).sort((a, b) => a.at - b.at);
  assert.deepEqual(items.map((i) => i.platform), ["tiktok", "instagram", "youtube"]);
  assert.ok(items[1].at - items[0].at >= 30 * 60000 && items[2].at - items[1].at >= 30 * 60000);
  const rec = await x.s.get("post/" + begun.name + ".json", { type: "json" });
  assert.equal(rec.taken.page, x.page); assert.equal(rec.taken.pageName, "Made up dance");
});

test("calendar: while the niche's TikTok warms up its group can't be booked (warm-up is never skipped)", async () => {
  const x = await niche({ warm: true }), key = "niche:" + x.page;
  const pair = { page: x.page, handle: "made-up-dance-yt", source: GROUP[0], phone: true };
  await assert.rejects(F.calendarSlots(x.s, { kind: key, day: "2026-12-10", accounts: [...GROUP, PHONE_YT], pair }, NOW), /Check TikTok/);
});
