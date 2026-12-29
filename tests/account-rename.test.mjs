/* 29 Dec 2026 (Luke: "movie edits guru shows up in all the right places ... those old accounts names don't show up
   anywhere and the farm knows they are correct"). The movie edits accounts were renamed on the phone itself:
   tiktok:good_scandal, instagram:badscandalfans and youtube:movieeditsguru are all @movieeditguru now. farm-link's sync
   says so (accounts[].renamed {from, to, at}); HQ's handle follows ONCE, the ids (the keys of posts, history and
   settings) never change, and every place HQ shows an account says the current handle. The earlier renames
   (tiktok:cozyscandal -> herselfjournal, instagram:lilian28514 -> animegodscandal) are carried the same way.
   Account handles only: no private data. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as AC from "../netlify/lib/accounts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-29T18:00:00Z"), H = 3600000, DAY = 24 * H;
const PHONE = "00008101-0000000000000AAA", PHONE_B = "00008101-0000000000000BBB";
const TT = "tiktok:good_scandal", IG = "instagram:badscandalfans", YT = "youtube:movieeditsguru";
const HJ = "tiktok:cozyscandal", AN = "instagram:lilian28514";
const OLD = /@(good_scandal|badscandalfans|movieeditsguru|badscandalfanedits|cozyscandal|lilian28514)(?![a-z0-9._-])/i;
const NEW = "movieeditguru";
const EDIT = "touchme__movie-flow__rename01";
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);

const acc = (id, page, phone, handle = id.split(":")[1]) => ({ id, platform: id.split(":")[0], handle, page, phone, enabled: true,
  warming: F.cleanWarming({ searchOn: true, searchTerms: ["movie edits"] }), posting: F.cleanPosting({ on: true, posts: 2, everyDays: 1 }) });

async function fixture() {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, [
    { id: "pgmovies01", name: "Movie edits", family: "movie", styles: ["movie"], tiktok: "good_scandal", instagram: "badscandalfans", youtube: "movieeditsguru",
      youtubePhone: { handle: "movieeditsguru", since: NOW - 5 * DAY }, warming: [] },
    { id: "pgjournal1", name: "@cozyscandal", family: "stock", styles: ["stock"], tiktok: "cozyscandal", warming: [] },
    { id: "pganime001", name: "Anime", family: "anime", styles: ["anime"], instagram: "lilian28514", warming: [] }]);
  await s.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true,
    accounts: [acc(TT, "pgmovies01", PHONE), acc(IG, "pgmovies01", PHONE), acc(YT, "pgmovies01", PHONE), acc(HJ, "pgjournal1", PHONE), acc(AN, "pganime001", PHONE_B)] });
  await s.setJSON("post/" + EDIT + ".json", { name: EDIT, state: "taken", size: 9, chunks: 1, sha256: "a".repeat(64), taken: { page: "pgmovies01", at: NOW - DAY, platforms: ["tiktok", "instagram", "youtube"] } });
  /* a Short booked on the channel before the rename, and its TikTok already out */
  await s.setJSON(F.POSTS, { items: [
    { id: "s100tt", account: TT, platform: "tiktok", page: "pgmovies01", edit: EDIT, createdAt: NOW - DAY, at: NOW - 2 * H, status: "posted", verified: "pending", postedAt: NOW - 2 * H, caption: "Made up caption" },
    { id: "s100yt", account: YT, platform: "youtube", page: "pgmovies01", edit: EDIT, createdAt: NOW - DAY, at: NOW + 2 * H, status: "scheduled", caption: "Made up caption",
      file: { name: EDIT + ".mp4", size: 9, sha256: "a".repeat(64), parts: 1 } }] });
  return s;
}
const ren = (from, to, at = NOW - H) => ({ from, to, at });
const row = (id, phone, renamed) => ({ id, phone, status: "posting", warmDay: 8, postDay: 3, ...(renamed ? { renamed } : {}) });
const todays = () => [row(TT, PHONE, ren("good_scandal", NEW)), row(IG, PHONE, ren("badscandalfans", NEW)), row(YT, PHONE, ren("movieeditsguru", NEW)),
  row(HJ, PHONE, ren("cozyscandal", "herselfjournal", NOW - 20 * DAY)), row(AN, PHONE_B, ren("lilian28514", "animegodscandal", NOW - 10 * DAY))];
const phones = [{ udid: PHONE, model: "iPhone 13", online: true }, { udid: PHONE_B, model: "iPhone 12", online: true }];
const handles = async (s) => Object.fromEntries((await F.readSettings(s)).accounts.map((a) => [a.id, a.handle]));

test("the sync's rename is applied once: ids stay, handles follow, a later rename in HQ wins", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  assert.deepEqual(await handles(s), { [TT]: NEW, [IG]: NEW, [YT]: NEW, [HJ]: "herselfjournal", [AN]: "animegodscandal" });
  /* the same record again changes nothing, and the settings are not even written */
  let writes = 0;
  const set = s.setJSON.bind(s);
  s.setJSON = (k, ...r) => { if (k === F.SETTINGS) writes++; return set(k, ...r); };
  await F.sync(s, { phones, accounts: todays() }, NOW + 60000);
  assert.equal(writes, 0);
  s.setJSON = set;
  /* renamed again in HQ since (a profile edit): the old record never undoes it */
  const doc = await s.get(F.SETTINGS, { type: "json" });
  doc.accounts.find((a) => a.id === TT).handle = "another.name";
  await s.setJSON(F.SETTINGS, doc);
  await F.sync(s, { phones, accounts: todays() }, NOW + 120000);
  assert.equal((await handles(s))[TT], "another.name");
  /* posts, history and settings are still under the ids */
  assert.deepEqual((await s.get(F.POSTS, { type: "json" })).items.map((p) => p.account), [TT, YT]);
  assert.deepEqual(Object.keys((await s.get(F.STATE, { type: "json" })).accounts).sort(), [AN, IG, HJ, TT, YT].sort());
});

test("a rename is refused for a blocked account, to a blocked handle, to an invalid one, or onto another account's handle", async () => {
  const s = await fixture();
  const doc = await s.get(F.SETTINGS, { type: "json" });
  doc.accounts.push(acc("tiktok:example.two", "pgjournal1", PHONE));
  await s.setJSON(F.SETTINGS, doc);
  await F.sync(s, { phones, accounts: [
    row("tiktok:badscandalfanedits", PHONE, ren("badscandalfanedits", "fresh.name")),
    row(TT, PHONE, ren("good_scandal", "badscandal")),                 // the main account: never run by the farm
    row(IG, PHONE, ren("badscandalfans", "has space")),
    row(HJ, PHONE, ren("cozyscandal", "example.two"))] }, NOW);        // another TikTok already has it
  const h = await handles(s);
  assert.deepEqual([h[TT], h[IG], h[HJ]], ["good_scandal", "badscandalfans", "cozyscandal"]);
  assert.ok(!Object.keys(h).some((id) => /badscandalfanedits|tiktok:badscandal$/.test(id)));
  assert.equal(F.cleanRenamed(TT, { from: "a.b", to: "a.b" }, NOW), null);
  assert.equal(F.cleanRenamed(TT, { from: "a.b", to: "with-hyphen" }, NOW), null, "TikTok has no hyphens");
  assert.deepEqual(F.cleanRenamed(YT, { from: "@Old-Name", to: "new-name", at: NOW }, NOW), { from: "old-name", to: "new-name", at: NOW });
});

test("Accounts, the farm overview and the calendar show @movieeditguru for all three, and the earlier renames' new names", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  const o = await F.overview(s, NOW);
  const label = (id) => o.accounts.find((a) => a.id === id).label;
  assert.deepEqual([label(TT), label(IG), label(YT)], ["@movieeditguru (TikTok)", "@movieeditguru (Instagram)", "@movieeditguru (YouTube)"]);
  assert.deepEqual([label(HJ), label(AN)], ["@herselfjournal (TikTok)", "@animegodscandal (Instagram)"]);
  assert.equal(o.accounts.find((a) => a.id === HJ).pageName, "@herselfjournal", "a niche named after its old @ says the new one");
  assert.ok(o.schedule.some((r) => r.id === "s100yt" && r.account === YT), "the booked Short is still on the calendar");
  assert.doesNotMatch(JSON.stringify({ accounts: o.accounts.map((a) => [a.label, a.handle, a.pageName]) }), OLD);
  /* what every page list hands the page: the current handle of each app (Accounts, Calendar, niches) */
  const names = await B.readHandleNames(s), pages = await B.readPages(s);
  assert.deepEqual(B.shownAll(pages[0], names), { tiktok: NEW, instagram: NEW, youtube: NEW });
  assert.deepEqual([B.shownHandle(pages[1], "tiktok", names), B.shownHandle(pages[2], "instagram", names)], ["herselfjournal", "animegodscandal"]);
  assert.equal(F.accLabel(YT, (await F.readSettings(s)).accounts), "@movieeditguru (YouTube)");
  /* the Accounts YouTube section */
  const v = await U.youtubeView(s, NOW);
  assert.equal(v.channels.find((c) => c.page === "pgmovies01").handle, NEW);
  assert.doesNotMatch(JSON.stringify(v.channels), OLD);
  /* the checkers' list says the account's current @ and its live profile link */
  const k = await B.postingCheck(s, NOW, { bot: "Nova", platform: "tiktok" });
  assert.doesNotMatch(JSON.stringify(k), OLD);
  assert.doesNotMatch(JSON.stringify(k), /tiktok\.com\/@good_scandal/);
});

test("a renamed YouTube channel still runs on its phone and keeps its booked Short", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  const out = await F.sync(s, { phones, accounts: todays() }, NOW + H + 30 * 60000);
  assert.ok(out.posts.some((p) => p.item === "s100yt" && p.account === YT), "the phone is still handed the Short");
  const yt = (await s.get(F.POSTS, { type: "json" })).items.find((p) => p.id === "s100yt");
  assert.deepEqual([yt.account, yt.status], [YT, "scheduled"]);
  const pg = (await B.readPages(s))[0];
  assert.ok(B.youtubeOnPhone(pg), "still on the phone");
  /* the farm's settings for the phone: the channel stays on, under its id */
  const a = out.settings.accounts.find((x) => x.id === YT);
  assert.deepEqual([a.handle, a.enabled, a.phone], [NEW, true, PHONE]);
  /* putting it on the phone again with its current @ is the same channel: no second account, nothing switched off */
  const r = await F.setYoutube(s, { page: "pgmovies01", handle: "@movieeditguru", phone: PHONE }, NOW + 2 * H, rand);
  assert.equal(r.account.id, YT);
  assert.equal(r.page.youtube, "movieeditsguru", "the page keeps the key the channel was added with");
  const ids = (await F.readSettings(s)).accounts.filter((x) => x.platform === "youtube").map((x) => [x.id, x.enabled]);
  assert.deepEqual(ids, [[YT, true]]);
});

test("a search by the new handle finds the account (the old one still works quietly, and is never shown)", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  await assert.rejects(AC.saveAccount(s, NOW, { platform: "tiktok", handle: "@movieeditguru", posts: ["movie"] }),
    (e) => e.status === 409 && /@movieeditguru on TikTok is already in HQ/.test(e.message) && !OLD.test(e.message));
  await assert.rejects(AC.saveAccount(s, NOW, { platform: "instagram", handle: "badscandalfans", posts: ["movie"] }),
    (e) => e.status === 409 && /@movieeditguru on Instagram/.test(e.message));
  const names = await B.readHandleNames(s), pages = await B.readPages(s);
  assert.equal(AC.holderOf(pages, "youtube", "movieeditguru", names).id, "pgmovies01");
  assert.equal(AC.holderOf(pages, "youtube", "movieeditsguru", names).id, "pgmovies01");
});

/* 29 Dec 2026 (review): what the bots are told, the issues they open, the posted-check view and the caption jobs name a
   niche as it is shown now: a niche stored as "@cozyscandal" says @herselfjournal everywhere */
test("bot answers, issues, the posted check and caption jobs name the niche with its current @", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  const r = await U.reportIssue(s, NOW, { bot: "Nova", platform: "tiktok", page: "@herselfjournal", type: "captcha", note: "Made up note" });
  assert.equal(r.name, "@herselfjournal");
  assert.doesNotMatch(r.status, OLD);
  const again = await U.reportIssue(s, NOW + 60000, { bot: "Nova", platform: "tiktok", page: "pgjournal1", type: "captcha", note: "Made up note" });
  assert.equal(again.again, true);
  const stored = await s.get(U.ISSUES_KEY, { type: "json" });
  assert.doesNotMatch(JSON.stringify(stored), OLD, "the issue keeps the niche's current name");
  const seen = await B.recordSeen(s, NOW, { bot: "Kevin", platform: "tiktok", page: "pgjournal1", match: "none" });
  assert.equal(seen.name, "@herselfjournal");
  assert.doesNotMatch(String(seen.status), OLD);
  const v = await B.trackingView(s, NOW);
  const pj = v.pages.find((p) => p.id === "pgjournal1"), pm = v.pages.find((p) => p.id === "pgmovies01");
  assert.equal(pj.shownName, "@herselfjournal");
  assert.deepEqual({ ...pm.shown }, { tiktok: NEW, instagram: NEW, youtube: NEW });
  assert.ok(B.redFrom({ pages: [{ ...pj, items: [{ edit: EDIT, at: NOW, postState: "taken", platforms: { tiktok: { state: "missing" } } }] }] })
    .every((x) => x.pageName === "@herselfjournal"), "the red notice names the niche as it is shown");
  /* the Mac's caption jobs: the niche as it is shown */
  const posts = await s.get(F.POSTS, { type: "json" });
  posts.items.push({ id: "s200tt", account: HJ, platform: "tiktok", page: "pgjournal1", edit: EDIT, createdAt: NOW, at: NOW + 5 * H, status: "needs_caption" });
  await s.setJSON(F.POSTS, posts);
  const jobs = await F.waitingCaptions(s, NOW);
  assert.equal(jobs.find((j) => j.item === "s200tt").niche, "@herselfjournal");
});

test("a page can't be given another page's renamed @, and the refusal names the current @ and niche", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  const clash = (e) => /@movieeditguru on YouTube is already Movie edits/.test(e.message) && !OLD.test(e.message);
  await assert.rejects(B.setYoutubePhone(s, NOW, "pganime001", "movieeditguru"), clash);
  await assert.rejects(B.savePage(s, NOW, { id: "pganime001", youtube: "@movieeditguru" }), clash);
  await assert.rejects(B.savePage(s, NOW, { id: "pganime001", tiktok: "movieeditguru" }), (e) => /@movieeditguru on TikTok is already Movie edits/.test(e.message));
  /* the renamed page itself saves as before */
  assert.equal((await B.savePage(s, NOW, { id: "pgmovies01", name: "Movie edits" })).youtube, "movieeditsguru");
});

test("putting a channel on a phone by its current @ picks that channel, even when another channel was added under that @", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: todays() }, NOW);
  /* a made-up channel whose id is the movie edits channel's new @ (it was renamed away from it), listed first */
  const doc = await s.get(F.SETTINGS, { type: "json" });
  doc.accounts.unshift({ ...acc("youtube:movieeditguru", "pganime001", PHONE_B, "other-made-up"), enabled: false });
  await s.setJSON(F.SETTINGS, doc);
  const r = await F.setYoutube(s, { page: "pgmovies01", handle: "@movieeditguru", phone: PHONE }, NOW + H, rand);
  assert.equal(r.account.id, YT);
  assert.equal(r.page.youtube, "movieeditsguru");
  const yts = (await F.readSettings(s)).accounts.filter((x) => x.platform === "youtube").map((x) => [x.id, x.handle, x.enabled]);
  assert.deepEqual(yts, [["youtube:movieeditguru", "other-made-up", false], [YT, NEW, true]]);
});

test("a username changed through HQ's profile edit (applyActivity) shows the same way, and the channel keeps running", async () => {
  const s = await fixture();
  await F.sync(s, { phones, accounts: [row(TT, PHONE), row(IG, PHONE), row(YT, PHONE), row(HJ, PHONE), row(AN, PHONE_B)],
    activity: [{ id: "actrename01", account: YT, at: NOW - 30 * 60000, kind: "profile", status: "completed", text: "Done.",
      fields: { username: { status: "applied", before: "movieeditsguru", after: "movieeditguru" } }, shots: [] }] }, NOW);
  assert.equal((await handles(s))[YT], NEW);
  const o = await F.overview(s, NOW);
  assert.equal(o.accounts.find((a) => a.id === YT).label, "@movieeditguru (YouTube)");
  const out = await F.sync(s, { phones, accounts: [row(YT, PHONE)] }, NOW + H + 30 * 60000);
  assert.ok(out.posts.some((p) => p.item === "s100yt" && p.account === YT), "the phone is still handed the Short");
});

test("a sync that only renames a blocked account writes nothing (settings never hold a blocked id)", async () => {
  const s = await fixture();
  let writes = 0;
  const set = s.setJSON.bind(s);
  s.setJSON = (k, ...r) => { if (k === F.SETTINGS) writes++; return set(k, ...r); };
  assert.deepEqual(await F.applyRenames(s, [row("tiktok:badscandalfanedits", PHONE, ren("badscandalfanedits", "fresh.name")),
    row("tiktok:badscandal", PHONE, ren("badscandal", "fresh.name"))]), []);
  assert.equal(writes, 0);
});
