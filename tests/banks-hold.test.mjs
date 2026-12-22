/* HQ › Social Farm › Edits, 5 Dec 2026 additions: hold until posted everywhere, warming up, red messages
   (netlify/lib/banks.mjs, netlify/lib/posts.mjs, netlify/functions/edits.mjs; spec
   docs/superpowers/specs/2026-12-05-hq-style-banks-design.md §13).
   Luke, 5 Dec 2026: "i think nothing should be deleted from the HQ until that edit is confirmed as posted for that song
   a download should still be avaialbe in case we miss it, so for instance posted to ig and not tiktok it should be held
   until it's also posted there. and then it's green". "someone should get a message if there's an issue me or lilian".
   "right now it's warming up, so we won't be posting there yet. but we will use that account to post stuff."
   Drive is a fake, the Blob store is the in-memory desk, every page, handle, name and key is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as S from "../netlify/lib/staff.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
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

/* ---------- 2) warming up: the page ---------- */
test("warming: savePage takes known platforms that have a handle (one without a handle is dropped), refuses others, pageOut says it, editing can untick", async () => {
  const s = memoryDesk();
  const pg = await B.savePage(s, NOW, { family: "movie", name: "Warming Sample Page", tiktok: "example_warm", instagram: "", warming: ["tiktok", "instagram", "TikTok"] });
  assert.deepEqual(pg.warming, ["tiktok"], "Instagram has no handle: simply dropped; a repeat is one");
  assert.deepEqual(B.pageOut(pg).warming, ["tiktok"]);
  const none = await B.savePage(s, NOW, { family: "movie", name: "Second Sample Page", tiktok: "example_two" });
  assert.deepEqual(none.warming, []);
  /* 7 Dec 2026 (Accounts): intended change, YouTube is a platform now (warming without its handle is simply dropped) */
  assert.deepEqual((await B.savePage(s, NOW, { family: "movie", name: "YouTube Sample Page", youtube: "example-yt", warming: ["youtube"] })).warming, ["youtube"]);
  for (const bad of [["myspace"], "tiktok", [5]]) {
    await assert.rejects(B.savePage(s, NOW, { family: "movie", name: "Third Sample Page", warming: bad }), (e) => e instanceof EditsError && e.status === 400 && /^Warming up:/.test(e.message), JSON.stringify(bad));
  }
  const ed = await B.savePage(s, NOW + 1, { id: pg.id, instagram: "example_warm", warming: ["instagram"] });
  assert.deepEqual([ed.instagram, ed.warming], ["example_warm", ["instagram"]]);
  const kept = await B.savePage(s, NOW + 2, { id: pg.id, name: "Warming Sample Page 2" });
  assert.deepEqual(kept.warming, ["instagram"], "a change that doesn't send warming keeps it");
  const cleared = await B.savePage(s, NOW + 3, { id: pg.id, instagram: "" });
  assert.deepEqual(cleared.warming, [], "a handle taken off takes its warming with it");
  /* a page stored before warming existed reads as nothing warming */
  assert.deepEqual(B.pageOut({ id: "pgold00001", family: "movie", name: "Old", tiktok: "x_x" }).warming, []);
  assert.deepEqual(B.livePlatforms(WARM), ["instagram"]);
  assert.deepEqual(B.livePlatforms(FAN), ["tiktok", "instagram"]);
  assert.deepEqual(B.livePlatforms(BARE), []);
});

test("POST pages takes warming through the route (Set up's checkbox)", async () => {
  const store = await setup([]);
  const r = await post(store, "pages", { family: "movie", name: "Warming Sample Page", tiktok: "@example_warm", instagram: "example_warm", warming: ["tiktok"], runBy: "Lilian" });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j.page.warming, ["tiktok"]);
  const su = (await call("/api/edits/setup", { store })).j;
  assert.deepEqual(su.pages[0].warming, ["tiktok"]);
});

/* ---------- 1) the snapshot ---------- */
test("a take snapshots the page's live platforms: taken while TikTok warms up, it waits for Instagram only, even after TikTok goes live; a new take waits for both", async () => {
  const store = await setup();
  await ready(store, "touchme__movie-dialogue__w1");
  const t = await take(store, "touchme__movie-dialogue__w1", WARM.id);
  assert.deepEqual(t.taken.platforms, ["instagram"]);
  assert.deepEqual((await rec(store, "touchme__movie-dialogue__w1")).taken.platforms, ["instagram"]);
  const rows = await B.readTaken(store, ["2026-12"]);
  assert.deepEqual(rows[0].platforms, ["instagram"], "the take row carries it too");
  /* TikTok goes live */
  await B.savePage(store, NOW + H, { id: WARM.id, warming: [] });
  const page = (await B.readPages(store)).find((p) => p.id === WARM.id);
  assert.deepEqual(B.required(rows[0], page), ["instagram"]);
  await ready(store, "touchme__movie-dialogue__w2");
  const t2 = await take(store, "touchme__movie-dialogue__w2", WARM.id, NOW + 2 * H);
  assert.deepEqual(t2.taken.platforms, ["tiktok", "instagram"]);
  /* a row from before snapshots: the page's live platforms; a handle taken off since is never waited for */
  assert.deepEqual(B.required({ edit: "x" }, FAN), ["tiktok", "instagram"]);
  assert.deepEqual(B.required({ edit: "x", platforms: ["tiktok", "instagram"] }, { ...FAN, tiktok: "" }), ["instagram"]);
  assert.deepEqual(B.required({ edit: "x" }, null), []);
  /* Posted shows only what the take waits for */
  const tr = await B.trackingView(store, NOW + 3 * H);
  const item = tr.pages.find((p) => p.id === WARM.id).items.find((i) => i.edit === "touchme__movie-dialogue__w1");
  assert.deepEqual(Object.keys(item.platforms), ["instagram"]);
});

/* ---------- 1) hold until posted everywhere ---------- */
test("hold: posted on Instagram only, the edit stays (still downloadable); once TikTok is posted too it moves to 3 Used; a day sighting and red never count", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__h1";
  await ready(store, name);
  await take(store, name, FAN.id);
  await P.confirm(store, { name }, NOW + 60000);
  const drv = fakeDrive();
  /* past the undo, nothing seen: held */
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 10 * 60000), { finished: [], failed: [] });
  /* Instagram exact, TikTok only a day sighting: still held */
  await seen(store, [exact(FAN.id, "instagram", name, NOW + H), { page: FAN.id, platform: "tiktok", match: "day", edit: "", url: "", day: B.spDayOf(NOW), bot: "Kevin", at: NOW + H, note: "" }]);
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 2 * H), { finished: [], failed: [] });
  assert.ok(await P.part(store, name, 0), "the file can still be downloaded");
  /* red (60 h, nothing exact on TikTok): still held, never finished */
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 60 * H), { finished: [], failed: [] });
  assert.equal((await rec(store, name)).state, "confirming");
  /* TikTok exact: it leaves */
  await seen(store, [exact(FAN.id, "tiktok", name, NOW + 61 * H)]);
  /* 8 Dec 2026 (Accounts v3): posted everywhere, not completed by Laura yet: it stays, still downloadable */
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 61 * H), { finished: [], failed: [] });
  assert.ok(await P.part(store, name, 0), "the video stays in HQ until Laura completes it");
  await complete(store, name, NOW + 61 * H);
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 61 * H), { finished: [name], failed: [] });
  assert.equal(await rec(store, name), null);
  assert.equal((await store.get("postused/" + name + ".json", { type: "json" })).state, "used");
  assert.equal(await P.part(store, name, 0), null);
  assert.equal(drv.calls.moves.length, 1);
});

test("hold: a taken edit posted everywhere leaves without Saved? Yes; a confirmed one waits out its 2-minute undo first; an exact from before the take never counts", async () => {
  const store = await setup();
  await ready(store, "touchme__movie-dialogue__h2");
  await ready(store, "touchme__movie-dialogue__h3");
  await take(store, "touchme__movie-dialogue__h2", FAN.id);
  await take(store, "touchme__movie-dialogue__h3", FAN.id);
  await seen(store, [exact(FAN.id, "tiktok", "touchme__movie-dialogue__h2", NOW - 1), exact(FAN.id, "instagram", "touchme__movie-dialogue__h2", NOW + 1000)]);
  const drv = fakeDrive();
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 2000), { finished: [], failed: [] }, "the TikTok sighting is from before the take");
  await seen(store, [exact(FAN.id, "tiktok", "touchme__movie-dialogue__h2", NOW + 3000)]);
  await P.confirm(store, { name: "touchme__movie-dialogue__h3" }, NOW + 3000);
  await seen(store, [exact(FAN.id, "tiktok", "touchme__movie-dialogue__h3", NOW + 3000), exact(FAN.id, "instagram", "touchme__movie-dialogue__h3", NOW + 3000)]);
  await complete(store, "touchme__movie-dialogue__h2"); await complete(store, "touchme__movie-dialogue__h3");
  const r = await P.finishDue(store, drv, ROOT, NOW + 4000);
  assert.deepEqual(r, { finished: ["touchme__movie-dialogue__h2"], failed: [] }, "h2 never said saved; h3 is in its undo");
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + 3000 + P.CONFIRM_MS), { finished: ["touchme__movie-dialogue__h3"], failed: [] });
});

test("hold: a page with no handle to check (none, or only one still warming up) keeps the old rule: Saved? Yes + 2 minutes, never before", async () => {
  const store = await setup();
  for (const [n, pg] of [["b1", BARE], ["b2", ALLWARM]]) {
    const name = "touchme__movie-dialogue__" + n;
    await ready(store, name);
    await take(store, name, pg.id);
  }
  const drv = fakeDrive();
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + H), { finished: [], failed: [] }, "taken, not saved: it waits");
  await P.confirm(store, { name: "touchme__movie-dialogue__b1" }, NOW + H);
  await P.confirm(store, { name: "touchme__movie-dialogue__b2" }, NOW + H);
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + H + 60000), { finished: [], failed: [] }, "in its undo");
  const r = await P.finishDue(store, drv, ROOT, NOW + H + P.CONFIRM_MS);
  assert.deepEqual(r.finished.sort(), ["touchme__movie-dialogue__b1", "touchme__movie-dialogue__b2"]);
});

test("hold: a failed tidy of a taken (never saved) edit goes back to taken, not to saved; finishDue reads no pages or sightings when nothing could be due", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__f1";
  await ready(store, name);
  await take(store, name, FAN.id);
  await seen(store, [exact(FAN.id, "tiktok", name, NOW + 1), exact(FAN.id, "instagram", name, NOW + 1)]);
  const broken = { ...fakeDrive(), async move() { const e = new Error("Drive is down"); throw e; } };
  await complete(store, name);
  assert.deepEqual(await P.finishDue(store, broken, ROOT, NOW + 2), { finished: [], failed: [name] });
  const back = await rec(store, name);
  assert.deepEqual([back.state, back.tries, back.finishFrom], ["taken", 1, undefined]);
  /* nothing taken or confirming at all: no page or sighting read */
  const quiet = await setup();
  await ready(quiet, "touchme__movie-dialogue__q1");
  const asked = [];
  const real = quiet.get.bind(quiet);
  quiet.get = (k, o) => { asked.push(k); return real(k, o); };
  assert.deepEqual(await P.finishDue(quiet, fakeDrive(), ROOT, NOW), { finished: [], failed: [] });
  assert.ok(!asked.some((k) => k === B.PAGES_KEY || k.startsWith("banks/seen/")), asked.join(", "));
});

test("GET posts: `taken` holds every held edit (taken or saved) with saved, canUndo, undoUntil, the platforms and the held line; `saving` is only what is leaving", async () => {
  const store = await setup();
  for (const n of ["l1", "l2", "l3", "l4"]) await ready(store, "touchme__movie-dialogue__" + n);
  await take(store, "touchme__movie-dialogue__l1", FAN.id, NOW - 3 * H);
  await take(store, "touchme__movie-dialogue__l2", FAN.id, NOW - 2 * H);
  await take(store, "touchme__movie-dialogue__l3", WARM.id, NOW - H);
  await take(store, "touchme__movie-dialogue__l4", BARE.id, NOW - 30 * 60000);
  await P.confirm(store, { name: "touchme__movie-dialogue__l2" }, NOW - 60000);
  await seen(store, [exact(FAN.id, "instagram", "touchme__movie-dialogue__l1", NOW - H, { url: "https://www.instagram.com/reel/EXAMPLE0001/" })]);
  const l = (await call("/api/edits/posts", { store })).j;
  assert.deepEqual(l.saving, []);
  const by = Object.fromEntries(l.taken.map((x) => [x.id.slice(-2), x]));
  assert.deepEqual(l.taken.map((x) => x.id.slice(-2)), ["l4", "l3", "l2", "l1"], "newest take first");
  assert.equal(by.l1.held, "Posted on Instagram · waiting for TikTok");
  assert.deepEqual(by.l1.platforms, [{ platform: "tiktok", label: "TikTok", state: "waiting", words: "TikTok: not seen yet", url: "" },
    { platform: "instagram", label: "Instagram", state: "posted", words: "Posted on Instagram", url: "https://www.instagram.com/reel/EXAMPLE0001/" }]);
  /* 7 Dec 2026 (Accounts): intended change, each account to mark says its handle (Mark posted lists them) */
  assert.deepEqual(by.l1.markable, [{ platform: "tiktok", label: "TikTok", handle: "example_page" }]);
  assert.deepEqual([by.l1.saved, by.l1.canUndo, by.l1.undoUntil], [false, false, 0]);
  assert.deepEqual([by.l2.saved, by.l2.canUndo, by.l2.undoUntil, by.l2.state, by.l2.held], [true, true, NOW - 60000 + P.CONFIRM_MS, "confirming", "Not posted yet"]);
  assert.deepEqual(by.l3.platforms.map((x) => x.platform), ["instagram"], "TikTok was warming up when it was taken");
  assert.match(by.l4.held, /^No handle to check/);
  assert.equal(by.l4.platforms.length, 0);
  /* past its undo, still held; red after 48 h */
  const later = (await call("/api/edits/posts", { store, now: NOW + 50 * H })).j;
  const l2 = later.taken.find((x) => x.id.endsWith("l2"));
  assert.deepEqual([l2.saved, l2.canUndo, l2.held], [true, false, "Not posted yet · nothing seen 48 h after it was taken"]);
  assert.equal(B.heldLine([{ label: "TikTok", state: "posted" }, { label: "Instagram", state: "posted" }]), "Posted on TikTok and Instagram · leaving HQ");
  assert.equal(B.heldLine([{ label: "Instagram", state: "day", words: "Instagram: the page posted that day, video not matched" }]), "Instagram: the page posted that day, video not matched");
});

/* ---------- 1) Mark posted by hand ---------- */
test("POST posts/posted: an exact sighting under the logged-in person's name (manual, today in São Paulo); the edit leaves once every platform is posted", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__m1";
  await ready(store, name);
  await take(store, name, FAN.id);
  let r = await post(store, "posts/posted", { name, platform: "instagram", url: "https://www.instagram.com/reel/EXAMPLE0002/" }, { as: LILIAN, now: NOW + H });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j, { ok: true, id: name, platform: "instagram", everywhere: false });
  const rows = (await store.get(B.seenKey("2026-12"), { type: "json" })) || [];
  assert.deepEqual(rows.map(({ note, ...x }) => x), [{ page: FAN.id, platform: "instagram", match: "exact", edit: name, url: "https://www.instagram.com/reel/EXAMPLE0002/", day: "2026-12-05", bot: "Lilian", manual: true, at: NOW + H }]);
  /* Posted says who marked it */
  const tr = await B.trackingView(store, NOW + H);
  const it = tr.pages.find((p) => p.id === FAN.id).items[0];
  assert.equal(it.platforms.instagram.words, "Posted on Instagram (marked by Lilian)");
  assert.equal(it.platforms.instagram.manual, true);
  assert.deepEqual(it.markable, [{ platform: "tiktok", label: "TikTok", handle: "example_page" }]);
  assert.equal(it.held, true);
  /* put back is refused once a platform was posted, a manual mark included */
  const back = await post(store, "posts/putback", { name });
  assert.deepEqual([back.s, back.j.code], [409, "posted"]);
  /* the second platform, no link: everywhere; the tidy-up runs after the answer */
  const later = [];
  await complete(store, name);
  r = await post(store, "posts/posted", { name, platform: "tiktok" }, { now: NOW + 2 * H, after: (p) => later.push(p) });
  assert.deepEqual([r.s, r.j.everywhere], [200, true]);
  assert.equal(later.length, 1);
  await Promise.all(later);
  assert.equal(await rec(store, name), null, "posted everywhere: moved to 3 Used");
  assert.equal((await store.get("postused/" + name + ".json", { type: "json" })).state, "used");
  /* once it has left: 409 */
  r = await post(store, "posts/posted", { name, platform: "tiktok" });
  assert.deepEqual([r.s, r.j.code], [409, "gone"]);
});

test("POST posts/posted refusals: not taken, a platform the take doesn't wait for, a link off the platform, no platform, no login, another origin; the sample saves nothing", async () => {
  const store = await setup();
  await ready(store, "touchme__movie-dialogue__r1");
  await ready(store, "touchme__movie-dialogue__r2");
  await ready(store, "touchme__movie-dialogue__r3");
  await take(store, "touchme__movie-dialogue__r2", WARM.id);
  await take(store, "touchme__movie-dialogue__r3", BARE.id);
  const no = async (body, status, re, o = {}) => { const r = await post(store, "posts/posted", body, o); assert.equal(r.s, status, r.text); if (re) assert.match(r.j.error, re); return r; };
  await no({ name: "touchme__movie-dialogue__r1", platform: "tiktok" }, 409, /Only an edit taken for a page/);
  await no({ name: "touchme__movie-dialogue__r2", platform: "tiktok" }, 400, /^This edit doesn't wait for TikTok: only Instagram\.$/);
  await no({ name: "touchme__movie-dialogue__r3", platform: "tiktok" }, 400, /No Handle Page has no handle to check/);
  /* 7 Dec 2026 (Accounts): intended change, YouTube is a platform now; this take doesn't wait for it */
  await no({ name: "touchme__movie-dialogue__r2", platform: "youtube" }, 400, /^This edit doesn't wait for YouTube: only Instagram\.$/);
  await no({ name: "touchme__movie-dialogue__r2", platform: "myspace" }, 400, /TikTok, Instagram or YouTube/);
  await no({ name: "touchme__movie-dialogue__r2", platforms: ["instagram", "youtube"] }, 400, /doesn't wait for YouTube/);
  await no({ name: "touchme__movie-dialogue__r2", platform: "instagram", url: "https://www.tiktok.com/@example_warm/video/1" }, 400, /instagram\.com/);
  await no({ name: "touchme__movie-dialogue__r2", platform: "instagram", url: "http://www.instagram.com/reel/X/" }, 400, /https link/);
  await no({ name: "nothing__here__1", platform: "instagram" }, 409, /isn't in HQ/);
  await no({ name: "touchme__movie-dialogue__r2", platform: "instagram" }, 401, null, { cookie: false });
  await no({ name: "touchme__movie-dialogue__r2", platform: "instagram" }, 403, null, { origin: "https://evil.example" });
  assert.equal(((await store.get(B.seenKey("2026-12"), { type: "json" })) || []).length, 0, "nothing was written");
  const s = await post(store, "posts/posted?sample=1", { name: "touchme__movie-dialogue__s941", platform: "tiktok" });
  assert.deepEqual([s.s, s.j.ok, s.j.sample], [200, false, true]);
  assert.equal(((await store.get(B.seenKey("2026-12"), { type: "json" })) || []).length, 0);
});

/* ---------- 2) warming up: the bots ---------- */
test("posting_check skips a warming platform (the page goes in `warming`, not nothing_to_check); an edit taken while TikTok warmed up is never asked about on TikTok; post_seen refuses a warming platform", async () => {
  const store = await setup();
  await ready(store, "touchme__movie-dialogue__k1");
  await take(store, "touchme__movie-dialogue__k1", WARM.id, NOW - 2 * H);
  let k = await B.postingCheck(store, NOW, { bot: "Kevin" });
  assert.deepEqual(k.warming, ["Warming Sample Page", "All Warming Page"]);
  assert.ok(!k.nothing_to_check.includes("Warming Sample Page"));
  assert.ok(!k.pages.some((p) => p.page === WARM.id));
  assert.match(k.how, /Exact matters: an edit only leaves HQ once every platform has an exact match/);
  const st = await B.postingCheck(store, NOW, { bot: "Steve" });
  assert.deepEqual(st.pages.find((p) => p.page === WARM.id).edits.map((e) => e.edit), ["touchme__movie-dialogue__k1"]);
  assert.deepEqual(st.warming, []);
  /* Nova sees both, labelled by platform */
  const nova = await B.postingCheck(store, NOW, { bot: "Nova" });
  assert.deepEqual(nova.warming, ["Warming Sample Page (TikTok)", "All Warming Page (TikTok)"]);
  await assert.rejects(B.recordSeen(store, NOW, { bot: "Kevin", page: WARM.id, platform: "tiktok", match: "none" }),
    (e) => e.name === "StaffError" && e.message === "TikTok on Warming Sample Page is still warming up: nothing to check there yet. Nothing was saved.");
  assert.equal(((await store.get(B.seenKey("2026-12"), { type: "json" })) || []).length, 0);
  /* TikTok goes live: the old take still isn't asked about on TikTok (it was taken for Instagram only) */
  await B.savePage(store, NOW, { id: WARM.id, warming: [] });
  k = await B.postingCheck(store, NOW, { bot: "Kevin" });
  assert.ok(k.nothing_to_check.includes("Warming Sample Page"));
  assert.ok(!k.warming.includes("Warming Sample Page"));
  /* only warming pages: no "no page has a handle" note */
  const only = await setup([ALLWARM]);
  const o = await B.postingCheck(only, NOW, { bot: "Kevin" });
  assert.deepEqual([o.warming, o.note], [["All Warming Page"], undefined]);
});

/* ---------- 3) red -> a message ---------- */
async function redStore() {
  const store = await setup();
  for (const n of ["x1", "x2"]) await ready(store, "touchme__movie-dialogue__" + n);
  await take(store, "touchme__movie-dialogue__x1", FAN.id, NOW - 50 * H);
  await take(store, "touchme__movie-dialogue__x2", FAN.id, NOW - 49 * H);
  /* x2 is posted on TikTok: only its Instagram is red */
  await seen(store, [exact(FAN.id, "tiktok", "touchme__movie-dialogue__x2", NOW - 40 * H)]);
  return store;
}
test("redAlerts: ONE message from HQ to Luke (needs action) for the newly red, once per edit, take and platform; it shows on Home and the push sweep takes it", async () => {
  const store = await redStore();
  const desk = memoryDesk();
  const r = await B.redAlerts(store, desk, NOW, S.DEFAULT_ROSTER);
  assert.deepEqual(r, { sent: 1, red: 3, fresh: 3 });
  const msgs = (await desk.get("msg/2026-12.json", { type: "json" })) || [];
  assert.equal(msgs.length, 1);
  const m = msgs[0];
  assert.deepEqual([m.from, m.to, m.needs], ["HQ", "Luke", "action"]);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, Posted is now Social Farm › Post › Waiting */
  assert.equal(m.text, "Nothing seen 48 h after they were taken:\n· Touch Me for Sample Fan Page on TikTok and Instagram (taken by Luke, Thu 3 Dec 10:00)\n· Touch Me for Sample Fan Page on Instagram (taken by Luke, Thu 3 Dec 11:00)\nThey're still in HQ to download again: Social Farm › Post › Waiting.");
  const keys = Object.keys((await store.get(B.ALERTED_KEY, { type: "json" })).keys).sort();
  assert.deepEqual(keys, ["touchme__movie-dialogue__x1@" + (NOW - 50 * H) + ":instagram", "touchme__movie-dialogue__x1@" + (NOW - 50 * H) + ":tiktok", "touchme__movie-dialogue__x2@" + (NOW - 49 * H) + ":instagram"]);
  /* the next run sends nothing */
  assert.deepEqual(await B.redAlerts(store, desk, NOW + H, S.DEFAULT_ROSTER), { sent: 0, red: 3, fresh: 0 });
  assert.equal(((await desk.get("msg/2026-12.json", { type: "json" })) || []).length, 1);
  /* Home and the push sweep: waitingOnLuke treats it as HQ's notification (never the message itself on a lock screen) */
  const w = S.waitingOnLuke(await S.loadDesk(desk, NOW), S.spDay(NOW), NOW).filter((x) => x.key === "m:" + m.id);
  assert.equal(w.length, 1);
  assert.equal(w[0].text, "HQ has something for you to check");
  assert.equal(w[0].href, "#messages/" + m.id);
  /* one edit: the sentence Luke reads */
  assert.equal(B.redText([{ edit: "e1", at: NOW - 50 * H, label: "Instagram", title: "Touch Me", pageName: "Sample Fan Page", by: "Lilian" }]),
    "Nothing seen 48 h after it was taken: Touch Me for Sample Fan Page on Instagram (taken by Lilian, Thu 3 Dec 10:00). It's still in HQ to download again: Social Farm › Post › Waiting.");
  /* many: eight lines, then "and N more" */
  const many = Array.from({ length: 11 }, (_, i) => ({ edit: "e" + i, at: NOW - (60 - i) * H, label: "TikTok", title: "Touch Me", pageName: "Sample Fan Page", by: "Luke" }));
  const t = B.redText(many);
  assert.equal(t.split("\n").filter((l) => l.startsWith("· ")).length, 8);
  assert.match(t, /\nand 3 more\n/);
});

test("redAlerts: the keys are recorded before sending; a send that fails takes this run's keys back and the next run sends; old keys no longer red are forgotten after 30 days", async () => {
  const store = await redStore();
  const desk = memoryDesk();
  const tries = [];
  const failing = async (st, now, roster, a) => { tries.push(a); throw new Error("the desk is down"); };
  assert.deepEqual(await B.redAlerts(store, desk, NOW, S.DEFAULT_ROSTER, failing), { sent: 0, red: 3, fresh: 3, failed: true });
  assert.equal(tries.length, 1);
  assert.deepEqual((await store.get(B.ALERTED_KEY, { type: "json" })).keys, {}, "taken back");
  const sent = [];
  const ok = async (st, now, roster, a) => { sent.push(a); return { message: { id: "m1" } }; };
  assert.equal((await B.redAlerts(store, desk, NOW + H, S.DEFAULT_ROSTER, ok)).sent, 1);
  assert.equal(sent.length, 1);
  /* while sending, the keys are already there (a second run at the same time would find them) */
  const store2 = await redStore();
  let seenDuring = null;
  await B.redAlerts(store2, desk, NOW, S.DEFAULT_ROSTER, async () => { seenDuring = Object.keys((await store2.get(B.ALERTED_KEY, { type: "json" })).keys).length; });
  assert.equal(seenDuring, 3);
  /* 30 days: a key no longer red goes; a key still red stays; a fresh one is kept */
  const store3 = await redStore();
  const stillRed = "touchme__movie-dialogue__x1@" + (NOW - 50 * H) + ":tiktok";
  await store3.setJSON(B.ALERTED_KEY, { keys: { "gone__edit@1:tiktok": new Date(NOW - 31 * 86400000).toISOString(), "recent__edit@1:tiktok": new Date(NOW - 5 * 86400000).toISOString(),
    [stillRed]: new Date(NOW - 31 * 86400000).toISOString() } });
  const quiet = [];
  await B.redAlerts(store3, desk, NOW, S.DEFAULT_ROSTER, async (st, now, roster, a) => { quiet.push(a); });
  const left = Object.keys((await store3.get(B.ALERTED_KEY, { type: "json" })).keys).sort();
  assert.ok(!left.includes("gone__edit@1:tiktok"));
  assert.ok(left.includes("recent__edit@1:tiktok"));
  assert.ok(left.includes(stillRed));
  assert.equal(quiet.length, 1, "the two keys not yet alerted");
  assert.doesNotMatch(quiet[0].text, /TikTok and Instagram/, "x1's TikTok was already alerted");
  /* a saved (confirming) edit is still held: red counts; a used one never does */
  const red = B.redFrom({ pages: [{ name: "Sample Fan Page", items: [
    { edit: "a", at: 1, postState: "confirming", title: "T", by: "L", platforms: { tiktok: { state: "missing" } } },
    { edit: "b", at: 1, postState: "used", title: "T", by: "L", platforms: { tiktok: { state: "missing" } } }] }] });
  assert.deepEqual(red.map((x) => x.edit), ["a"]);
});

test("Social Farm's Home red lines (redLines): one per held red edit, its platforms named; the sample has its own", async () => {
  const store = await redStore();
  assert.deepEqual(await B.redLines(store, NOW), [
    { id: "red:touchme__movie-dialogue__x1", text: "Touch Me for Sample Fan Page: nothing seen on TikTok and Instagram 48 h after it was taken" },
    { id: "red:touchme__movie-dialogue__x2", text: "Touch Me for Sample Fan Page: nothing seen on Instagram 48 h after it was taken" }]);
  const s = Sample.sampleRed(NOW);
  assert.ok(s.length >= 1 && s.every((x) => /^red:/.test(x.id) && /48 h after it was taken$/.test(x.text)));
});

test("the hourly job runs redAlerts before the push sweep, on the edits store, in its own try, and reads the desk again when it sent", () => {
  const src = readFileSync(new URL("../netlify/functions/pushhourly.mjs", import.meta.url), "utf8");
  const a = src.indexOf("await redAlerts("), b = src.indexOf("await sweep(store");
  assert.ok(a > 0 && b > a, "redAlerts before the sweep");
  assert.match(src.slice(a - 40, a + 200), /getStore\(\{ name: "edits", consistency: "strong" \}\)/);
  assert.match(src.slice(a, b), /if \(r\.sent\) \{[^\n]*loaded = null; \}/);
  assert.match(src.slice(a, b), /catch \(e\) \{\s*console\.error\("red edits check failed"/);
});

/* ---------- the sample ---------- */
test("?sample=1 shows a warming page, a held card posted on Instagram waiting for TikTok, a saved held card, a red held card, and a posted-everywhere edit in Posted", () => {
  const su = Sample.sampleSetup();
  assert.ok(su.pages.some((p) => (p.warming || []).length && !p.retired));
  const posts = Sample.samplePosts(NOW);
  const held = posts.taken.map((x) => x.held);
  assert.ok(held.includes("Posted on Instagram · waiting for TikTok"));
  assert.ok(posts.taken.some((x) => x.saved));
  assert.ok(posts.taken.some((x) => x.platforms.some((p) => p.state === "missing")));
  assert.ok(posts.pages.some((p) => p.warming.length), "the take note can show");
  const tr = Sample.sampleTracking(NOW);
  const items = tr.pages.flatMap((p) => p.items);
  assert.ok(items.some((i) => i.postState === "used" && i.state === "posted"), "posted everywhere, moved to 3 Used");
  assert.ok(items.every((i) => i.postState !== "used" || i.state === "posted" || i.state === "nohandle"), "nothing left HQ before it was posted everywhere");
  assert.ok(tr.pages.some((p) => p.warming.length));
});

/* ---------- review fixes, 5 Dec 2026 ---------- */
test("review: a failed read of the pages never finishes a saved edit nobody posted (it was read as 'no handle'); a missing page falls back to the take's snapshot", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__r1";
  await ready(store, name);
  await take(store, name, FAN.id);
  await P.confirm(store, { name }, NOW + 1000);
  const drv = fakeDrive();
  const later = NOW + 1000 + P.CONFIRM_MS + 60000;
  /* the same store, but banks/pages.json can't be read */
  const flaky = Object.create(store);
  flaky.get = (k, o) => (k === B.PAGES_KEY ? Promise.reject(new Error("blobs down")) : store.get(k, o));
  assert.deepEqual(await P.finishDue(flaky, drv, ROOT, later), { finished: [], failed: [] });
  assert.equal((await rec(store, name)).state, "confirming", "still held");
  assert.ok(await store.get("postpart/" + name + "/0", { type: "arrayBuffer" }), "its piece is still there");
  assert.deepEqual(drv.calls.moves, []);
  /* a page that isn't found: the snapshot, never nothing */
  assert.deepEqual(B.required({ edit: name, platforms: ["tiktok", "instagram"] }, null), ["tiktok", "instagram"]);
  /* a normal run (pages read fine, nothing posted) finishes nothing either */
  assert.deepEqual(await P.finishDue(store, drv, ROOT, later), { finished: [], failed: [] });
});

test("review: one rule for warming switched on after a take: the edit stops waiting for that platform, the bots don't check it, and no red message is sent about it", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__r2";
  await ready(store, name);
  await take(store, name, FAN.id, NOW - 50 * H);
  assert.deepEqual((await rec(store, name)).taken.platforms, ["tiktok", "instagram"]);
  await B.savePage(store, NOW - 40 * H, { id: FAN.id, warming: ["tiktok"] });
  const page = (await B.readPages(store)).find((p) => p.id === FAN.id);
  assert.deepEqual(B.required(B.rowOfRecord(await rec(store, name)), page), ["instagram"]);
  /* posting_check: TikTok on that page is warming (not listed); post_seen refuses it */
  const k = await B.postingCheck(store, NOW, { bot: "Kevin" });
  assert.ok(k.warming.includes("Sample Fan Page"));
  assert.ok(!k.pages.some((p) => p.page === FAN.id));
  /* red: nothing about TikTok; Instagram is red until Steve sees it */
  const sent = [];
  const r = await B.redAlerts(store, memoryDesk(), NOW, S.DEFAULT_ROSTER, async (st, now, roster, a) => { sent.push(a); });
  assert.equal(r.red, 1);
  assert.doesNotMatch(sent[0].text, /TikTok/);
  /* Steve's exact on Instagram is everything it waits for: it leaves HQ without anyone pressing anything */
  await B.recordSeen(store, NOW, { bot: "Steve", platform: "instagram", match: "exact", page: FAN.id, edit: name, day: B.spDayOf(NOW) });
  const held = (await P.listPosts(store, NOW, { touchme: "Touch Me" })).taken.find((x) => x.id === name);
  assert.equal(held.held, "Posted on Instagram · leaving HQ");
  await complete(store, name);
  assert.equal((await P.listPosts(store, NOW, { touchme: "Touch Me" })).taken.find((x) => x.id === name), undefined, "completed by Laura: it has left Going out");
  assert.deepEqual(await P.finishDue(store, fakeDrive(), ROOT, NOW + 1000), { finished: [name], failed: [] });
});

test("review: a page retired with a held edit: nothing to wait for (no bot checks it), so it leaves by Saved? Yes + 2 min; Mark posted says why; no red message", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__r3";
  await ready(store, name);
  await take(store, name, FAN.id, NOW - 50 * H);
  await B.retirePage(store, NOW - 40 * H, { id: FAN.id, retired: true });
  const page = (await B.readPages(store)).find((p) => p.id === FAN.id);
  assert.deepEqual(B.required(B.rowOfRecord(await rec(store, name)), page), []);
  const held = (await P.listPosts(store, NOW, { touchme: "Touch Me" })).taken.find((x) => x.id === name);
  assert.equal(held.held, "Sample Fan Page is retired, so nothing checks it: it leaves HQ 2 minutes after you say it's saved on your phone"); /* 6 Dec 2026 (Social Farm UI overhaul, fix round): intended new words, the button says "Yes, it's saved" now */
  assert.deepEqual(held.markable, []);
  await assert.rejects(P.markPosted(store, { name, platform: "tiktok" }, NOW, "Lilian"), (e) => e instanceof EditsError && /is retired, so there is nothing to mark/.test(e.message));
  assert.equal((await B.redAlerts(store, memoryDesk(), NOW, S.DEFAULT_ROSTER, async () => { throw new Error("never sent"); })).red, 0);
  const drv = fakeDrive();
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW), { finished: [], failed: [] }, "not saved: it stays to download");
  await P.confirm(store, { name }, NOW);
  assert.deepEqual(await P.finishDue(store, drv, ROOT, NOW + P.CONFIRM_MS), { finished: [name], failed: [] });
});

test("review: post_seen refuses an exact dated before the take; the held cards read the same sightings window as posting_check", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__r4";
  await ready(store, name);
  const at = Date.parse("2026-12-03T12:00:00Z");
  await take(store, name, FAN.id, at);
  await assert.rejects(B.recordSeen(store, NOW, { bot: "Kevin", platform: "tiktok", match: "exact", page: FAN.id, edit: name, day: "2026-11-30" }),
    (e) => /is before that edit was taken \(Thu 3 Dec\): a post can't go up before its take\. .*Nothing was saved\./.test(e.message));
  assert.equal(await store.get(B.seenKey("2026-11"), { type: "json" }), null, "nothing written");
  /* a sighting already in an earlier month (written before this rule) is seen by the held card, as posting_check sees it */
  await seen(store, [{ ...exact(FAN.id, "instagram", name, NOW - H), day: "2026-11-30" }]);
  const held = (await P.listPosts(store, NOW, { touchme: "Touch Me" })).taken.find((x) => x.id === name);
  assert.equal(held.platforms.find((p) => p.platform === "instagram").state, "posted");
  const k = await B.postingCheck(store, NOW, { bot: "Steve" });
  assert.ok(!k.pages.some((p) => p.page === FAN.id), "Steve has nothing left there either");
});

test("review: Mark posted never replaces an exact already recorded since the take (the bot's link and name stay); before one, it writes the person's", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__r5";
  await ready(store, name);
  await take(store, name, FAN.id, NOW - 5 * H);
  const url = "https://www.tiktok.com/@example_page/video/1234567890";
  await B.recordSeen(store, NOW - H, { bot: "Kevin", platform: "tiktok", match: "exact", page: FAN.id, edit: name, url, day: B.spDayOf(NOW - H) });
  const r = await P.markPosted(store, { name, platform: "tiktok" }, NOW, "Lilian");
  assert.deepEqual([r.ok, r.already, r.by, r.everywhere], [true, true, "Kevin", false]);
  const rows = ((await store.get(B.seenKey("2026-12"), { type: "json" })) || []).filter((s) => s.edit === name && s.platform === "tiktok");
  assert.deepEqual(rows.map((s) => [s.bot, s.url, !!s.manual]), [["Kevin", url, false]]);
  /* Instagram has none yet: the person's mark is written */
  const r2 = await P.markPosted(store, { name, platform: "instagram" }, NOW, "Lilian");
  assert.deepEqual([r2.already, r2.everywhere], [undefined, true]);
  const ig = ((await store.get(B.seenKey("2026-12"), { type: "json" })) || []).filter((s) => s.edit === name && s.platform === "instagram");
  assert.deepEqual(ig.map((s) => [s.bot, s.manual]), [["Lilian", true]]);
});

/* 9 Dec 2026 (Luke: "add the option to delete things from the ready section ... in case we change mind or make some
   updates later") */
test("Ready: Delete takes a waiting video out of HQ for good; a taken one can't be deleted", async () => {
  const store = await setup();
  const name = "touchme__movie-dialogue__d001";
  await ready(store, name);
  const r = await post(store, "posts/delete", { name });
  assert.equal(r.s, 200, r.text);
  assert.equal(await rec(store, name), null);
  assert.equal(await store.get("postpart/" + name + "/0"), null, "its pieces go too");
  /* the Mac mini sending it again is turned away */
  const again = await P.begin(store, { name, size: 3, sha256: "0".repeat(64) }, NOW + H);
  assert.equal(again.state, "used");
  assert.equal(await rec(store, name), null);
  /* taken for posting: refused, nothing changes */
  const held = "touchme__movie-dialogue__d002";
  await ready(store, held, { state: "taken" });
  const no = await post(store, "posts/delete", { name: held });
  assert.equal(no.s, 409);
  assert.match(no.j.error, /already been taken for posting/);
  assert.equal((await rec(store, held)).state, "taken");
  assert.equal((await post(store, "posts/delete", { name: "touchme__movie-dialogue__d999" })).s, 404);
});
