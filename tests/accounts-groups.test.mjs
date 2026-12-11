/* HQ › Social Farm › Accounts (7 Dec 2026). Luke: "the pages section change that to accounts. add a youtube account to
   every option. we also need an option to add a style that these accounts handle and we can group 3 accounts together
   for different edits etc." A page record is an account group now: a name, up to 3 accounts (one handle per app:
   TikTok, Instagram, YouTube) and the styles it handles. A record from before reads as a group of its own family
   (migrated on read, nothing rewritten). Every page, handle, name and key here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import { EditsError } from "../netlify/lib/edits.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import * as People from "../netlify/lib/people.mjs";

const NOW = Date.parse("2026-12-05T15:00:00Z"); /* 12:00 in São Paulo */
const H = 3600000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER, ...o })[k];
const ROOT = "ROOTFOLDER0001";
const PRESET = { id: "ptest00001", family: "movie", name: "Movie edits 1", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false };
const FAN = { id: "pgfan00001", family: "movie", name: "Sample Fan Page", tiktok: "example_page", instagram: "example_page", runBy: "Luke", retired: false };
const WARM = { id: "pgwarm0001", family: "movie", name: "Warming Sample Page", tiktok: "example_warm", instagram: "example_warm", warming: ["tiktok"], runBy: "Lilian", retired: false };
const BARE = { id: "pgbare0001", family: "movie", name: "No Handle Page", tiktok: "", instagram: "", runBy: "", retired: false };
const ALLWARM = { id: "pgallw0001", family: "movie", name: "All Warming Page", tiktok: "example_allwarm", instagram: "", warming: ["tiktok"], runBy: "", retired: false };
const LOGINS = memoryDesk();
const LILIAN = await (async () => {
  /* 6 Dec 2026 (HQ email logins, A1b): adding makes no link any more; the one-time link is its own step */
  const { person } = await People.addPerson(LOGINS, NOW - H, { name: "Lilian", email: "lilian@example.com", role: "admin" });
  const { token } = await People.newLink(LOGINS, NOW - H, { id: person.id });
  return People.setPassword(LOGINS, NOW - H, { token, password: "a made up password 1" });
})();

function fakeDrive() {
  const calls = { moves: [], made: [] };
  return { calls, async path(root, p, make) { if (!make) return null; calls.made.push(p); return "USED" + p.replace(/[^a-z0-9]/gi, "").slice(0, 20); },
    async move(f, to, from) { calls.moves.push([f, to, from]); }, async stream() { return new Response(""); }, async list() { return []; }, async folders() { return []; }, async named() { return []; } };
}
async function call(path, { method = "GET", body, cookie = true, origin = ORIGIN, store, now = NOW, as = null, after } = {}) {
  const h = {};
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now, as ? { id: as.id, pv: as.pv } : null));
  if (origin && method !== "GET") h.origin = origin;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null || method === "GET" ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf(), prod: false, store: () => store, auth: () => LOGINS, drive: fakeDrive(), now: () => now, fetch: () => { throw new Error("no network in tests"); }, stats: () => memoryDesk(), after });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const post = (store, path, body, o = {}) => call("/api/edits/" + path, { method: "POST", store, body, ...o });
async function setup(pages = [FAN, WARM, BARE, ALLWARM]) {
  const store = memoryDesk();
  await store.setJSON(B.PRESETS_KEY, [PRESET]);
  await store.setJSON(B.PAGES_KEY, pages);
  return store;
}
/* a ready edit with one piece and its decision (so finishDue can move its Drive files) */
async function ready(store, name, o = {}) {
  await store.setJSON("post/" + name + ".json", { name, state: "ready", song: "touchme", line: "A Made Up Film (1999) · Heartbreak", film: "a-made-up-film-1999",
    fileName: "VID_0001.mp4", size: 3, chunks: 1, sha256: "0".repeat(64), readyAt: NOW - 2 * H, presetId: PRESET.id, ...o });
  await store.set("postpart/" + name + "/0", new Uint8Array([1, 2, 3]).buffer);
  await store.setJSON("decision/" + name + ".json", { id: name, choice: "approve", song: "touchme", at: NOW - 3 * H, to: "APPROVED00001", moves: [["file_" + name.slice(-6) + "_0000", "APPROVED00001"]] });
}
const take = (store, name, page, now = NOW, as = null) => P.take(store, { name, page, by: as ? as.name : "Luke" }, now, { touchme: "Touch Me" });
const rec = (store, name) => store.get("post/" + name + ".json", { type: "json" });
/* 8 Dec 2026 (Accounts v3; Luke: "Laura ... marks it as complete"): posted everywhere is no longer enough to leave HQ.
   Laura's post_complete (rec.checked) closes it; these older tests stand in for her with this. */
const complete = async (store, name, at = NOW) => { const r = await store.get("post/" + name + ".json", { type: "json" }); r.checked = { by: "Laura", at }; await store.setJSON("post/" + name + ".json", r); };

const exact = (page, platform, edit, at, o = {}) => ({ page, platform, match: "exact", edit, url: "", day: B.spDayOf(at), bot: platform === "tiktok" ? "Kevin" : "Steve", at, note: "", ...o });
async function seen(store, rows) {
  const by = {};
  for (const r of rows) (by[r.day.slice(0, 7)] = by[r.day.slice(0, 7)] || []).push(r);
  for (const [m, l] of Object.entries(by)) await store.setJSON(B.seenKey(m), [...((await store.get(B.seenKey(m), { type: "json" })) || []), ...l]);
}


const GROUP3 = { id: "pggroup0001", family: "movie", styles: ["movie", "stock"], name: "Sample Group", tiktok: "example_group", instagram: "example_group", youtube: "example-group", runBy: "Luke", retired: false };

test("stylesOf: an old page reads as its family; styles win when stored; unknown keys and repeats are dropped; pageOut and pageRead say styles and youtube", () => {
  assert.deepEqual(B.stylesOf(FAN), ["movie"], "a page from before: its family");
  assert.deepEqual(B.stylesOf(GROUP3), ["movie", "stock"]);
  assert.deepEqual(B.stylesOf({ family: "lines", styles: ["nope", "lines", "lines", "movie"] }), ["lines", "movie"]);
  assert.deepEqual(B.stylesOf({ family: "nope" }), []);
  assert.equal(B.handlesStyle(FAN, "movie"), true);
  assert.equal(B.handlesStyle(FAN, "stock"), false);
  assert.equal(B.handlesStyle(GROUP3, "stock"), true);
  /* 11 Dec 2026 (her photos & videos lock; intended change): pageOut also says herPhotos (false unless Luke ticked it) */
  /* 11 Dec 2026 (the niche lock; intended change): and locked, the types this niche is locked to ([] until Luke locks one) */
  /* 11 Dec 2026 (library-pick-lock, "Not set yet"; intended change): and notSet (false unless the niche posts nothing yet) */
  assert.deepEqual(B.pageOut(FAN), { id: FAN.id, family: "movie", styles: ["movie"], notSet: false, herPhotos: false, herDefault: false, locked: [], name: FAN.name, tiktok: "example_page", instagram: "example_page", youtube: "", warming: [], runBy: "Luke", freq: {}, access: { tiktok: { state: "waiting" }, instagram: { state: "waiting" }, youtube: { state: "none" } } });
  const read = B.pageRead(FAN);
  assert.deepEqual([read.styles, read.youtube, read.retired], [["movie"], "", false], "every stored field, read the new way");
  assert.equal(FAN.styles, undefined, "nothing is written onto the stored record");
});

test("savePage: a group with styles and a YouTube handle; family = its first style; styles can change later, family alone can't; YouTube handles may have hyphens; clashes per app", async () => {
  const s = memoryDesk();
  const g = await B.savePage(s, NOW, { styles: ["stock", "movie", "stock"], name: "Sample Group", tiktok: "@example_group", youtube: "@example-group" });
  assert.deepEqual([g.family, g.styles, g.tiktok, g.instagram, g.youtube], ["stock", ["stock", "movie"], "example_group", "", "example-group"]);
  const ed = await B.savePage(s, NOW + 1, { id: g.id, styles: ["lines"] });
  assert.deepEqual([ed.family, ed.styles], ["lines", ["lines"]]);
  await assert.rejects(B.savePage(s, NOW + 2, { id: g.id, family: "movie" }), /stays in its family/, "an old cached page sending only family still can't move it");
  /* 11 Dec 2026 (library-pick-lock; intended change): no styles is no longer refused: it is "Not set yet" (posts nothing) */
  const none = await B.savePage(s, NOW + 2, { id: g.id, styles: [] });
  assert.deepEqual([none.notSet, B.stylesOf(none), none.family], [true, [], "lines"]);
  const back = await B.savePage(s, NOW + 2, { id: g.id, styles: ["lines"] });
  assert.deepEqual([back.notSet, B.stylesOf(back)], [undefined, ["lines"]]);
  await assert.rejects(B.savePage(s, NOW + 2, { name: "Other Group", styles: ["nope"] }), /Styles: /);
  await assert.rejects(B.savePage(s, NOW + 2, { name: "Other Group", family: "movie", tiktok: "bad-hyphen" }), /TikTok handle: letters, digits, dots and underscores/);
  await assert.rejects(B.savePage(s, NOW + 2, { name: "Other Group", family: "movie", youtube: "example-group" }), /@example-group on YouTube is already Sample Group\.$/);
  const old = await B.savePage(s, NOW + 3, { family: "movie", name: "Old Style Page", tiktok: "example_old" });
  assert.equal(old.styles, undefined, "an old page's body (family only) saves as before");
  assert.deepEqual(B.stylesOf(old), ["movie"]);
  assert.equal(old.youtube, "");
});

test("take: an account group takes any style it handles (its own family no longer the only one); a take waits for its YouTube too and records the edit's group", async () => {
  const store = await setup([FAN, GROUP3]);
  await ready(store, "touchme__movie-dialogue__g1");
  await ready(store, "touchme__badgirl__g2", { group: "stock", presetId: "" });
  const t1 = await take(store, "touchme__badgirl__g2", GROUP3.id);
  assert.deepEqual([t1.taken.family, t1.taken.platforms], ["stock", ["tiktok", "instagram", "youtube"]]);
  assert.deepEqual(t1.post.markable.map((x) => [x.platform, x.handle]), [["tiktok", "example_group"], ["instagram", "example_group"], ["youtube", "example-group"]]);
  await ready(store, "touchme__badgirl__g3", { group: "stock", presetId: "" });
  await assert.rejects(take(store, "touchme__badgirl__g3", FAN.id), (e) => e instanceof EditsError && e.message === "@example_page (TikTok) · @example_page (Instagram) don't post Female power (English). Pick accounts that do."); /* 8 Dec 2026 (Accounts v3): said as its accounts, never a group */
  const t2 = await take(store, "touchme__movie-dialogue__g1", FAN.id);
  assert.deepEqual(t2.taken.platforms, ["tiktok", "instagram"], "an old page with no YouTube: as before");
});

test("POST posts/posted: YouTube by hand, and several of the group's accounts at once (all checked before any is written); the edit leaves once all are posted", async () => {
  const store = await setup([GROUP3]);
  const name = "touchme__movie-dialogue__y1";
  await ready(store, name);
  await take(store, name, GROUP3.id);
  let r = await post(store, "posts/posted", { name, platform: "youtube", url: "https://www.youtube.com/shorts/EXAMPLE0001" }, { now: NOW + H });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j, { ok: true, id: name, platform: "youtube", everywhere: false });
  r = await post(store, "posts/posted", { name, platforms: ["tiktok", "instagram"], url: "https://www.tiktok.com/@example_group/video/1" }, { now: NOW + H });
  assert.deepEqual([r.s, r.j.code], [400, "url"], "a link goes with one app");
  r = await post(store, "posts/posted", { name, platforms: ["tiktok", "nope"] }, { now: NOW + H });
  assert.equal(r.s, 400);
  const tr0 = await B.trackingView(store, NOW + H);
  assert.deepEqual(Object.keys(tr0.pages[0].items[0].platforms).filter((pl) => tr0.pages[0].items[0].platforms[pl].state === "posted"), ["youtube"], "nothing written by the refused ones");
  assert.equal(tr0.pages[0].items[0].platforms.youtube.words, "Posted on YouTube (marked by Luke)");
  assert.equal(tr0.pages[0].items[0].group, "movie");
  const later = [];
  await complete(store, name);
  r = await post(store, "posts/posted", { name, platforms: ["tiktok", "instagram"] }, { now: NOW + 2 * H, after: (p) => later.push(p) });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual([r.j.platforms, r.j.everywhere], [["tiktok", "instagram"], true]);
  await Promise.all(later);
  assert.equal(await rec(store, name), null, "posted everywhere: moved to 3 Used");
});

test("youtube: links on youtube.com or youtu.be only; a profile link; no bot checks it (posting_check / post_seen refuse it in a sentence)", async () => {
  assert.equal(B.urlOk("https://www.youtube.com/shorts/EXAMPLE0001", "youtube"), true);
  assert.equal(B.urlOk("https://youtu.be/EXAMPLE0001", "youtube"), true);
  assert.equal(B.urlOk("http://www.youtube.com/shorts/EXAMPLE0001", "youtube"), false);
  assert.equal(B.urlOk("https://www.tiktok.com/@x/video/1", "youtube"), false);
  assert.equal(B.profileOf("youtube", "example-group"), "https://www.youtube.com/@example-group");
  assert.deepEqual(B.botPlatforms("Nova", "", "Nothing was read."), ["tiktok", "instagram"], "Nova checks the two apps the bots can read");
  assert.throws(() => B.botPlatforms("Nova", "youtube", "Nothing was read."), /No bot checks YouTube yet/);
  const store = await setup([GROUP3]);
  const a = await B.postingCheck(store, NOW, { bot: "Nova" });
  assert.ok(a.pages.every((p) => p.platform !== "youtube") && !a.nothing_to_check.some((x) => /YouTube/.test(x)));
});
