import {requestCut,editor,DIRECT,statusOf,reviewed} from "./direct-fixture.mjs";
/* Herself Journal (11 Dec 2026, Luke: "for the herself journal accounts they will use the female power english now …
   also added the same options to choose the photos or videos or have it random … i want the option to lower or raise
   the captions on the photo, that its not auto … options to change fonts are there or we have the option to go with a
   suggested style based on the image"). Edit style "journal" (renderer style "hj-photo"): one Female power (English)
   caption on one of her own photos or videos. Later the same day (Luke: "female power and herself journal are mixed same
   thing … just needs options in make") it stopped being a group of its own: it files under Female power (English)
   ("stock") and Make offers it there as "Her photos & videos". The Mac lists them in its poll (hjMedia); a job
   carries media {kind, pick, ids}, captionY, font and color; the big previews share Girl Power's gp-preview endpoint.
   Every id, label, line and thumb here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as I from "../netlify/lib/ideas.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-11T15:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const SONGS = ["loveyou", "touchme", "medaseubody"];
const clone = (x) => JSON.parse(JSON.stringify(x));
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: '{"client_email":"x@example.com","private_key":"made-up"}', EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
function fakeDrive() {
  const folders = SONGS.map((s, i) => ({ id: "FOLDERSONG000" + i, name: s }));
  return {
    async path(root, p) { return p === "0 Songs" ? "SONGSFOLDER001" : p === "1 Review" ? "REVIEWFOLDER01" : null; },
    async list() { return []; },
    async folders(id) { return id === "SONGSFOLDER001" ? folders : []; },
    async named(ids, name) { return name === "timings.json" ? folders.filter((f) => ids.includes(f.id)).map((f, i) => ({ id: "timings" + i, parents: [f.id] })) : []; },
    async move() {}, async readJSON() { return {}; }, async stream() { return new Response(""); },
  };
}
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, cookie = true, headers = {}, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST") h.origin = ORIGIN;
  if (method === "POST" && path === "/api/edits/jobs") body=requestCut(body);
  if (method === "POST" && path === "/api/edits/poll") body={...editor,...body};
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, drive: fakeDrive(), now: () => now, fetch: () => Promise.resolve(new Response("{}")), stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const post = (store, sub, body, o = {}) => call("/api/edits/" + sub, { method: "POST", body, store, ...o });
const worker = (store, sub, body, o = {}) => call("/api/edits/" + sub, { method: "POST", cookie: false, headers: AUTH, body, store, ...o });

const GREY = "data:image/jpeg;base64,/9j/AAAA";
const MEDIA = [
  { id: "hj-pic-one", label: "Made-up beach", kind: "photo", thumb: GREY, sig: "0a1b2c3d4e5f" },
  { id: "hj-pic-two", label: "Made-up cafe", kind: "photo", thumb: GREY, sig: "0a1b2c3d4e60" },
  { id: "hj-clip-one", label: "Made-up walk", kind: "video", thumb: GREY, sig: "0a1b2c3d4e61" },
  { id: "hj-clip-two", label: "Made-up night", kind: "video", thumb: GREY },
];
const HJB = { editStyle: "journal", song: "loveyou", mood: "sexy", genre: "femalepower", n: 3, lang: "en", model: "opus5" };
const OK = { codex:true, forDirect:true, workerStyles: ["journal", "badgirl"], hjMedia: MEDIA };
const v = (b, o = OK) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o = OK) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));

/* ---------- the server ---------- */
test("contract: the edit style and the renderer style; filed under Female power (English), no group or family of its own", () => {
  const es = E.EDIT_STYLES.find((x) => x.key === "journal");
  assert.deepEqual({ key: es.key, label: es.label, short: es.short, genres: es.genres, moods: es.moods, styles: es.styles, seconds: es.seconds, needsWorker: es.needsWorker, hint: es.hint, lang: es.lang },
    { key: "journal", label: "Female power (English) · her photos & videos", short: "Her photos & videos", genres: ["femalepower"], moods: ["sexy"], styles: ["hj-photo"], seconds: 8, needsWorker: "journal", hint: "one Female power (English) caption on her own photos or videos", lang: "en" });
  assert.deepEqual(E.STYLES.find((x) => x.key === "hj-photo"), { key: "hj-photo", label: "Her photos & videos", hint: "one Female power (English) caption over her own photo or video", needsWorker: "journal" });
  assert.equal(E.groupOfStyle("hj-photo"), "stock");
  assert.equal(E.groupOfJob({ editStyle: "journal" }), "stock");
  assert.deepEqual(E.GROUPS.map((g) => g.key), ["movie", "anime", "stock"]);
  assert.deepEqual(B.FAMILIES.map((f) => f.key), ["movie", "anime", "stock"]);
  assert.deepEqual(B.FAMILIES.find((f) => f.key === "stock").editStyles, ["badgirl", "journal"]);
  assert.equal(B.familyOf("journal").key, "stock", "a page or preset saved with the old family reads as Female power (English)");
  assert.equal(E.reviewGenre({ style: "hj-photo" }), "femalepower", "filed under Female power (English) in Review");
  assert.deepEqual(I.FAMILIES.find((f) => f.key === "journal"), { key: "journal", label: "Herself Journal", style: "hj-photo", editStyle: "journal", max: 420 });
});

test("job: the defaults (any, random, 12 % from the top, suggested font, auto colour); Love You (Sexy) only, English only", () => {
  const j = v(HJB);
  assert.deepEqual([j.editStyle, j.styles, j.seconds, j.lang, j.mood, j.genre], ["journal", ["hj-photo"], 8, "en", "sexy", "femalepower"]);
  assert.deepEqual(j.media, { kind: "any", pick: "random", ids: [] });
  assert.deepEqual([j.captionY, j.font, j.color], [12, "suggest", "auto"]);
  assert.equal(E.jobLine({ ...j, for: "mac" }), "Sexy · Female power (English) · Her photos & videos · Random photos and videos · Opus 5");
  no({ ...HJB, song: "touchme" }, /./);
  no({ ...HJB, lang: "pt" }, /^Her photos & videos is English only\.$/);
  no(HJB, /^Her photos & videos isn't ready on the Mac mini yet\.$/, { codex:true, forDirect:true, workerStyles: ["badgirl"], hjMedia: MEDIA });
  /* the worker's copy carries every field */
  const w = E.forWorker({ ...j, presetId: "x", by: "Luke" });
  for (const k of ["media", "captionY", "font", "color", "mediaLabel"]) assert.ok(k in w, k);
});

test("job: media one / rotate / random checked against the Mac's list and the kind; captionY 4-85; font and colour lists", () => {
  let j = v({ ...HJB, media: { kind: "photo", pick: "one", ids: ["hj-pic-two"] }, captionY: 30, font: "typewriter", color: "yellow" });
  assert.deepEqual([j.media, j.mediaLabel, j.captionY, j.font, j.color], [{ kind: "photo", pick: "one", ids: ["hj-pic-two"] }, "Made-up cafe", 30, "typewriter", "yellow"]);
  assert.equal(E.jobLine({ ...j, for: "mac" }), "Sexy · Female power (English) · Her photos & videos · Made-up cafe · Typewriter · Opus 5");
  j = v({ ...HJB, media: { kind: "video", pick: "rotate", ids: ["hj-clip-one", "hj-clip-two", "hj-clip-one"] }, captionY: "85" });
  assert.deepEqual([j.media.ids, j.captionY, j.mediaLabel], [["hj-clip-one", "hj-clip-two"], 85, "Rotating 2 videos"]);
  assert.deepEqual(v({ ...HJB, media: { kind: "any", pick: "rotate", ids: ["hj-pic-one", "hj-clip-one"] } }).media.ids, ["hj-pic-one", "hj-clip-one"], "any mixes both");
  assert.deepEqual(v({ ...HJB, media: { kind: "photo" } }, { codex:true, forDirect:true, workerStyles: ["journal"] }).media, { kind: "photo", pick: "random", ids: [] }, "random needs nothing listed");
  no({ ...HJB, media: { kind: "photo", pick: "one", ids: ["hj-clip-one"] } }, /^Pick only photos, or choose Random for both\.$/);
  no({ ...HJB, media: { kind: "photo", pick: "one", ids: ["hj-gone"] } }, /^One of those isn't on the Mac mini any more\. Pick again\.$/);
  no({ ...HJB, media: { kind: "photo", pick: "one", ids: ["../x"] } }, /^One of those isn't on the Mac mini any more/);
  no({ ...HJB, media: { kind: "photo", pick: "one", ids: [] } }, /^One: pick exactly one photo\.$/);
  no({ ...HJB, media: { kind: "photo", pick: "one", ids: ["hj-pic-one", "hj-pic-two"] } }, /^One: pick exactly one photo\.$/);
  no({ ...HJB, media: { kind: "video", pick: "rotate", ids: ["hj-clip-one"] } }, /^Rotate between: tick 2 to 12 videos\.$/);
  no({ ...HJB, media: { kind: "any", pick: "random", ids: ["hj-pic-one"] } }, /^Random picks for you/);
  no({ ...HJB, media: { kind: "selfies" } }, /^Photos or videos: Photos, Videos or Random\.$/);
  no({ ...HJB, media: { pick: "all" } }, /^Which ones: Random, One or Rotate between\.$/);
  no({ ...HJB, media: "hj-pic-one" }, /^Photos or videos: say which\.$/);
  for (const y of [3, 86, 12.5, "x", -1]) no({ ...HJB, captionY: y }, /^Caption position: a whole number from 4 to 85/);
  assert.equal(v({ ...HJB, captionY: 4 }).captionY, 4);
  no({ ...HJB, font: "comic" }, /^Font: Suggested, Female power, Instagram Edits serif, TikTok Classic, Bold outline, Heavy serif, Typewriter or Black band\.$/);
  no({ ...HJB, color: "pink" }, /^Colour: Auto, Yellow, Orange, White, Black or Cream\.$/);
  assert.deepEqual(E.HJ_FONTS.map((f) => f.key), ["suggest", "fp", "edits", "classic", "outline", "boldserif", "typewriter", "band"]);
  assert.deepEqual(E.HJ_COLORS.map((c) => c.key), ["auto", "yellow", "orange", "white", "black", "cream"]);
});

test("job: the Herself Journal fields are refused on any other edit style; captions follow the badgirl rule, up to 420 characters", () => {
  no({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 1, font: "fp" }, /^Font is for Female power \(English\) on her photos and videos only\.$/, { codex:true, forDirect:true, workerStyles: ["badgirl"] });
  no({ editStyle: "anime", song: "loveyou", mood: "sensual", genre: "anime", n: 1, captionY: 20 }, /^Caption position is for Female power \(English\) on her photos and videos only\.$/, { codex:true, forDirect:true, workerStyles: ["anime"] });
  no({ song: "touchme", styles: ["movie-dialogue"], n: 1, media: { kind: "any" } }, /^Photos or videos is for Female power \(English\) on her photos and videos only\.$/);
  no({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 1, color: "auto" }, /^Colour is for Female power \(English\) on her photos and videos only\.$/, { codex:true, forDirect:true, workerStyles: ["badgirl"] });
  const long = "A made-up journal line ".repeat(17).trim(); /* 390 characters */
  assert.equal(v({ ...HJB, captions: [long, "", "made-up two"] }).captions[0], long);
  no({ ...HJB, captions: ["x".repeat(421)] }, /^Each caption: at most 420 characters\.$/);
  assert.throws(() => E.validateJob({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 1, captions: [long] }, SONGS, { codex:true, forDirect:true, workerStyles: ["badgirl"] }), /at most 160 characters/);
  no({ ...HJB, captions: ["a", "b", "c", "d"] }, /^More captions than edits/);
});

test("poll: hjMedia is cleaned (hj- ids, photo|video, small JPEG thumbs, sig, at most 60), kept on the beat and shown in the overview; POST jobs checks against it; the Mac gets the job", async () => {
  const store = memoryDesk();
  const sent = [...MEDIA, { id: "hj-pic-one", label: "again", kind: "photo" }, { id: "photo-1", label: "x", kind: "photo" }, { id: "hj-odd", label: "x", kind: "gif" },
    { id: "hj-bigthumb", label: "Made-up <b>", kind: "photo", thumb: "data:image/jpeg;base64," + "A".repeat(3100), sig: "nothex" }, "junk",
    ...Array.from({ length: 70 }, (_, i) => ({ id: "hj-x" + i, label: "X" + i, kind: i % 2 ? "video" : "photo" }))];
  const p = await worker(store, "poll", { worker: "mac-mini", v: 3, free: false, styles: ["journal", "badgirl"], hjMedia: sent });
  assert.equal(p.s, 200, p.text);
  const kept = (await store.get(E.BEAT, { type: "json" })).hjMedia;
  /* 11 Dec 2026: HJ_MEDIA_MAX is 120 now (Lilian's added photos & videos), so all 75 good rows are kept (was 60) */
  assert.equal(kept.length, 75);
  assert.equal(E.HJ_MEDIA_MAX, 120);
  assert.deepEqual(kept.slice(0, 5).map((x) => [x.id, x.kind, x.thumb ? "thumb" : "", x.sig || ""]), [["hj-pic-one", "photo", "thumb", "0a1b2c3d4e5f"], ["hj-pic-two", "photo", "thumb", "0a1b2c3d4e60"],
    ["hj-clip-one", "video", "thumb", "0a1b2c3d4e61"], ["hj-clip-two", "video", "thumb", ""], ["hj-bigthumb", "photo", "", ""]]);
  const ov = await call("/api/edits/overview", { store });
  assert.equal(ov.s, 200, ov.text);
  assert.deepEqual(ov.j.worker.hjMedia.slice(0, 2).map((x) => x.id), ["hj-pic-one", "hj-pic-two"]);
  assert.deepEqual(ov.j.hjFonts, E.HJ_FONTS); assert.deepEqual(ov.j.hjColors, E.HJ_COLORS); assert.deepEqual(ov.j.hjY, { min: 4, max: 85, def: 12 }); assert.equal(ov.j.journalMax, 420);
  const ok = await post(store, "jobs", { ...HJB, media: { kind: "video", pick: "one", ids: ["hj-clip-one"] }, captionY: 40, font: "band", color: "white" });
  assert.equal(ok.s, 200, ok.text);
  assert.equal(ok.j.job.group, "stock");
  assert.equal(ok.j.job.groupLabel, "Female power (English)");
  const bad = await post(store, "jobs", { ...HJB, media: { kind: "video", pick: "one", ids: ["hj-clip-77"] } });
  assert.equal(bad.s, 400); assert.match(bad.j.error, /isn't on the Mac mini any more/);
  const claim = await worker(store, "poll", { worker: "mac-mini", v: 3, free: true, styles: ["journal"], hjMedia: MEDIA });
  assert.equal(claim.s, 200, claim.text);
  assert.deepEqual([claim.j.job.editStyle, claim.j.job.media, claim.j.job.captionY, claim.j.job.font, claim.j.job.color, claim.j.job.song], ["journal", { kind: "video", pick: "one", ids: ["hj-clip-one"] }, 40, "band", "white", "loveyou"]);
  /* an old Mac (no hjMedia): none */
  await worker(store, "poll", { worker: "mac-mini", v: 2, free: false, styles: ["journal"] });
  assert.deepEqual((await store.get(E.BEAT, { type: "json" })).hjMedia, []);
});

/* 19 Dec 2026: Female power (Brazil) is gone. A Mac mini not updated yet still sends its 12 photos (gpPhotos): the poll
   still fits and is answered, and that list is not kept. */
test("poll: a full Herself Journal list (60 at the 3000-character thumb cap) plus the 12 photos an older Mac still sends fits the 320 KB poll; that old list is not kept", async () => {
  const store = memoryDesk();
  const hj = Array.from({ length: 60 }, (_, i) => ({ id: "hj-m" + i, label: "Made-up " + i, kind: i % 3 ? "photo" : "video", thumb: "data:image/jpeg;base64," + "A".repeat(2970), sig: "0123456789ab" }));
  const gp = Array.from({ length: 12 }, (_, i) => ({ id: i ? "photo-" + i : "base", label: "P" + i, thumb: "data:image/jpeg;base64," + "A".repeat(3000), sig: "0123456789ab" }));
  const body = { worker: "mac-mini", v: 3, free: false, styles: ["journal", "girlpower"], gpPhotos: gp, hjMedia: hj };
  assert.ok(JSON.stringify(body).length > 64 * 1024 && JSON.stringify(body).length < E.POLL_MAX, String(JSON.stringify(body).length));
  const p = await worker(store, "poll", body);
  assert.equal(p.s, 200, p.text);
  const beat = await store.get(E.BEAT, { type: "json" });
  assert.equal(beat.hjMedia.length, 60);
  assert.equal("gpPhotos" in beat, false);
  assert.equal("gpPhotos" in (await call("/api/edits/overview", { store })).j.worker, false);
});

test("previews: an hj- id listed in hjMedia goes through POST gp-preview, the poll's gpPreviews and GET gp-previews (40000 cap)", async () => {
  const store = memoryDesk();
  const big = "data:image/jpeg;base64," + "B".repeat(30000);
  const beat = { worker: "mac-mini", v: 3, free: false, styles: ["journal"], hjMedia: MEDIA };
  await worker(store, "poll", beat);
  const up = await worker(store, "gp-preview", { id: "hj-clip-one", sig: "0a1b2c3d4e61", preview: big });
  assert.equal(up.s, 200, up.text);
  assert.deepEqual(up.j.gpPreviews, { "hj-clip-one": "0a1b2c3d4e61" });
  const p = await worker(store, "poll", beat);
  assert.deepEqual(p.j.gpPreviews, { "hj-clip-one": "0a1b2c3d4e61" });
  const ov = await call("/api/edits/overview", { store });
  assert.equal(ov.j.worker.hjMedia.find((x) => x.id === "hj-clip-one").big, "0a1b2c3d4e61");
  assert.ok(!JSON.stringify(ov.j).includes("BBBB"));
  const g = await call("/api/edits/gp-previews", { store });
  assert.deepEqual(Object.keys(g.j.previews), ["hj-clip-one"]);
  for (const [body, re, st] of [
    [{ id: "hj-pic-one", sig: "0a1b2c3d4e5f", preview: "data:image/jpeg;base64," + "C".repeat(40001) }, /at most 40000 characters/, 400],
    [{ id: "hj-gone", sig: "0a1b2c3d4e5f", preview: big }, /isn't in the Mac mini's last poll/, 409],
    [{ id: "hj-pic-one", sig: "ffffffffffff", preview: big }, /isn't in the Mac mini's last poll/, 409],
    [{ id: "hj-", sig: "0a1b2c3d4e5f", preview: big }, /Which photo/, 400],
  ]) { const r = await worker(store, "gp-preview", body); assert.equal(r.s, st, r.text); assert.match(r.j.error, re); }
  /* taken off the Mac's list: its preview goes with the next one sent */
  await worker(store, "poll", { ...beat, hjMedia: MEDIA.filter((x) => x.id !== "hj-clip-one") });
  await worker(store, "gp-preview", { id: "hj-pic-one", sig: "0a1b2c3d4e5f", preview: big });
  assert.equal(await store.get("worker/gp-preview/hj-clip-one.json", { type: "json" }), null);
});

test("recipe: the worker's hj-photo keys are kept (media, font, color, captionY, rows, size, a long line); Review says the picture and the font", () => {
  const long = "Made-up journal line that runs on ".repeat(10).trim();
  const r = E.cleanRecipe({ id: "loveyou__hj-photo__0a1b2c3d", song: "loveyou", style: "hj-photo", variant: "v1", model: "opus5", job: "jabc1234", lang: "en", genre: "femalepower", tone: "sexy",
    film: "made-up-film", land: 12.5, duration: 8, seconds: 8, created: "2026-12-11", hook: { id: "hj", text: long }, post: "made-up post", caption_by: "mac",
    media: { id: "hj-clip-one", kind: "video", label: "Made-up walk", path: "/Users/x/secret.mov" }, font: "boldserif", color: "cream", captionY: 22, rows: 3, size: 54 });
  assert.deepEqual(r.media, { id: "hj-clip-one", kind: "video", label: "Made-up walk" });
  assert.deepEqual([r.font, r.color, r.captionY, r.rows, r.size, r.tone, r.caption_by, r.land], ["boldserif", "cream", 22, 3, 54, "sexy", "mac", 12.5]);
  assert.equal(r.hook.text, long, "longer than 160 characters");
  assert.equal(E.recipeLine(r), "Her photos & videos · Video: Made-up walk · Heavy serif");
  assert.equal(E.recipeLine({ style: "hj-photo" }), "Her photos & videos");
  assert.equal(E.cleanRecipe({ style: "hj-photo", media: { id: "../x" } }).media, undefined);
  assert.equal(E.groupOfStyle(r.style), "stock");
});

test("ideas: the journal family takes requests, answers up to 420 characters and skips", async () => {
  const store = memoryDesk();
  const ask = await post(store, "ideas", { family: "journal", n: 5 });
  assert.equal(ask.s, 200, ask.text);
  const polled = await worker(store, "poll", { worker: "mac-mini", v: 3, free: false, styles: ["journal"] });
  assert.ok(polled.j.ideas.some((x) => x.family === "journal"), JSON.stringify(polled.j.ideas));
  const long = "x".repeat(400);
  const ans = await worker(store, "ideas/answer", { id: ask.j.request.id, lines: [long, "y".repeat(421), "Made-up short line."] });
  assert.equal(ans.s, 200, ans.text);
  assert.deepEqual(ans.j.request.lines, [long, "Made-up short line."]);
  assert.equal((await post(store, "ideas/skip", { family: "journal", line: long })).s, 200);
  assert.equal((await post(store, "ideas/skip", { family: "badgirl", line: long })).s, 400, "badgirl stays at 160");
  assert.match((await post(store, "ideas", { family: "nope" })).j.error, /^Which captions: badgirl or journal\?$/);
  assert.match((await post(store, "ideas", { family: "girlpower" })).j.error, /^Which captions: badgirl or journal\?$/); /* 19 Dec 2026: gone */
});

test("sample: made-up pictures (drawn, never real), a journal job and a journal edit in Review; journal is on the Mac's list", () => {
  const ov = Sample.sampleOverview(NOW);
  assert.ok(ov.worker.styles.includes("journal"));
  assert.ok(ov.worker.hjMedia.length >= 4 && ov.worker.hjMedia.every((p) => /^hj-/.test(p.id) && p.thumb.startsWith("data:image/svg+xml,")));
  assert.ok(ov.worker.hjMedia.some((p) => p.kind === "video") && ov.worker.hjMedia.some((p) => p.kind === "photo"));
  assert.ok(ov.jobs.some((j) => j.editStyle === "journal" && j.group === "stock"));
  assert.ok(!ov.groups.some((g) => g.key === "journal"), "no Herself Journal bank");
  const rev = Sample.sampleReview(NOW).find((x) => x.recipe.style === "hj-photo");
  assert.deepEqual([rev.genre, rev.group, rev.line], ["femalepower", "stock", "Her photos & videos · Photo: Sunset walk · Typewriter"]);
});

/* ---------- the page ---------- */
function page() {
  const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const mem = {};
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample: false, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc; win.fetch = ctx.fetch;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return { P: win.HQEdits, doc };
}
const OV = (media = MEDIA, styles = ["dialogue", "badgirl", "journal"]) => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "touchme", title: "Touch Me" }], moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS,
  models: E.MODELS, langs: E.LANGS, maxEdits: 50, vibes: E.VIBES, looks: E.LOOKS, captionMax: 160, journalMax: 420, hjFonts: E.HJ_FONTS, hjColors: E.HJ_COLORS, hjY: { min: 4, max: 85, def: 12 },
  worker: { online: true, styles, library: {}, hjMedia: media } });
const ok = (b, media = MEDIA) => E.validateJob(clone(b), SONGS, { codex:true, forDirect:true, workerStyles: ["journal"], hjMedia: media }).job;

test("page: no Herself Journal card; Female power (English) asks first what the caption goes on: Stock footage (as before) or Her photos & videos (grey with why when the Mac can't)", () => {
  const { P } = page();
  const ov = OV();
  const chooser = P.makeHtml(ov, {});
  assert.doesNotMatch(chooser, /data-mkgo="journal"|Herself Journal/);
  assert.match(chooser, /data-mkgo="stock"><b>Female power \(English\)<\/b>/);
  const mk = { group: "stock", n: 2 };
  let html = P.makeHtml(ov, mk);
  assert.match(html, /data-mksec="fpsrc"><fieldset><legend class="edsechead"><span class="edsn">2<\/span><span class="edst">Caption on<\/span>/);
  assert.match(html, /<label class="edstyle on"><input class="vh" type="radio" name="fpsrc" value="stock" checked><b>Stock footage<\/b>/);
  assert.match(html, /name="fpsrc" value="her"><b>Her photos &amp; videos<\/b>/);
  assert.doesNotMatch(html, /data-mksec="hjkind"/, "stock: today's screen");
  assert.match(html, /black and white stock · English/);
  assert.equal(P.makeBody(ov, mk).editStyle, "badgirl");
  assert.equal("media" in P.makeBody(ov, mk), false);
  P.choose(ov, mk, "fpsrc", "her");
  html = P.makeHtml(ov, mk);
  assert.match(html, /data-mksec="hjkind"/);
  assert.equal(P.makeBody(ov, mk).editStyle, "journal");
  P.choose(ov, mk, "fpsrc", "stock");
  assert.equal(P.makeBody(ov, mk).editStyle, "badgirl");
  /* the Mac can't make journal yet: grey, with why; stock still works */
  const old = OV(MEDIA, ["badgirl"]);
  html = P.makeHtml(old, { group: "stock", n: 1, fpSrc: "her" });
  assert.match(html, /data-mkwhy="fpsrc:her"><b>Her photos &amp; videos<\/b><small class="edwhy">The Mac mini can&#39;t make it yet/);
  assert.equal(P.makeBody(old, { group: "stock", n: 1, fpSrc: "her" }).editStyle, "badgirl");
  /* only journal can be made: the group opens on Her photos & videos */
  const only = OV(MEDIA, ["journal"]);
  assert.match(P.makeHtml(only, {}), /data-mkgo="stock">/);
  assert.equal(P.makeBody(only, { group: "stock", n: 1 }).editStyle, "journal");
  /* Same as last remembers the source (and an old "journal" group from #211 opens here) */
  assert.equal(P.fromLast(ov, { group: "stock", fpSrc: "her", n: 2 }).fpSrc, "her");
  assert.equal(P.fromLast(ov, { group: "stock", n: 2 }).fpSrc, "stock");
  const legacy = P.fromLast(ov, { group: "stock", fpSrc: "her", n: 2 });
  assert.deepEqual([legacy.group, legacy.fpSrc], ["stock", "her"]);
});

test("page: the Herself Journal screen: Love You fixed, Photos or videos, Which ones, Caption position (slider + preview), Font, Colour; the default body passes the server", () => {
  const { P } = page();
  const ov = OV(), mk = { group: "stock", fpSrc: "her", n: 3 };
  const html = P.makeHtml(ov, mk);
  for (const sec of ["n", "captions", "hjkind", "hjwhich", "hjpos", "hjfont", "hjcolor", "model"]) assert.match(html, new RegExp('data-mksec="' + sec + '"'), sec);
  assert.ok(html.indexOf('data-mksec="hjkind"') < html.indexOf('data-mksec="hjwhich"') && html.indexOf('data-mksec="hjwhich"') < html.indexOf('data-mksec="hjpos"') && html.indexOf('data-mksec="hjpos"') < html.indexOf('data-mksec="hjfont"'));
  assert.match(html, /Love You · her own photos and videos · English/);
  assert.match(html, /name="hjkind" value="photo">.*Photos.*name="hjkind" value="video">.*Videos.*name="hjkind" value="any" checked>.*Random/);
  assert.match(html, /name="hjpick" value="random" checked>/);
  assert.match(html, /at random each time, never one it used lately/);
  assert.doesNotMatch(html, /name="hjone"|name="hjset"/, "Random hides the filmstrip");
  assert.match(html, /<input id="hjyin" type="range" name="hjy" min="4" max="85" step="1" value="12" aria-valuetext="12% from the top">/);
  assert.match(html, /Higher<\/span>.*Lower<\/span>/);
  assert.match(html, /class="hjpv hjf-suggest hjc-auto" data-hjpv="1"><img data-hjimg="hj-pic-one"/);
  assert.match(html, /<span class="hjbar" aria-hidden="true"><\/span>/, "TikTok's top bar shaded");
  assert.match(html, /class="hjline" data-hjline="1" aria-hidden="true" style="top:12%">/);
  assert.match(html, /data-hjv="1" aria-label="Next picture">/);
  assert.equal((html.match(/name="hjfont"/g) || []).length, 8);
  assert.match(html, /class="edchip hjfont hjf-suggest on">.*<b class="hjfname">Suggested<\/b><small>Codex picks from the photo and the Herself Journal posts<\/small>/);
  for (const w of ["Female power", "Instagram Edits serif", "TikTok Classic", "Bold outline", "Heavy serif", "Typewriter", "Black band"]) assert.match(html, new RegExp('<b class="hjfname">' + w + "</b>"));
  assert.equal((html.match(/name="hjcolor"/g) || []).length, 6);
  assert.match(html, /Auto colour follows the suggested font\./);
  const b = P.makeBody(ov, mk);
  assert.deepEqual(clone(b), { editStyle: "journal", song: "loveyou", mood: "sexy", genre: "femalepower", n: 3, lang: "en", model: "codex", captions: clone(b.captions),
    media: { kind: "any", pick: "random", ids: [] }, captionY: 12, font: "suggest", color: "auto" });
  assert.deepEqual(ok(b).media, { kind: "any", pick: "random", ids: [] });
  assert.match(P.makeModel(ov, mk).summary, /Female power \(English\) · Her photos & videos · Love You · Random photos and videos/);
});

test("page: One (a filmstrip of that kind, ▶ on videos), Rotate between (ticks), the slider, font and colour reach the body and pass the server", () => {
  const { P } = page();
  const ov = OV(), mk = { group: "stock", fpSrc: "her", n: 2 };
  P.choose(ov, mk, "hjkind", "video");
  P.choose(ov, mk, "hjpick", "one");
  let html = P.makeHtml(ov, mk);
  assert.equal((html.match(/class="mkthumb[ "]/g) || []).length, 2, "only the videos");
  assert.match(html, /<label class="mkthumb on view"><input class="vh" type="radio" name="hjone" value="hj-clip-one" checked>/);
  assert.match(html, /<span class="hjplay" aria-hidden="true">▶<\/span>/);
  assert.doesNotMatch(html, /hjplaybig/, "15 Dec 2026: the big preview says Video · first frame instead of a play mark");
  P.choose(ov, mk, "hjone", "hj-clip-two");
  P.choose(ov, mk, "hjy", "40");
  P.choose(ov, mk, "hjfont", "typewriter");
  P.choose(ov, mk, "hjcolor", "orange");
  html = P.makeHtml(ov, mk);
  assert.match(html, /class="hjpv hjf-typewriter hjc-orange"/);
  assert.match(html, /style="top:40%"/);
  assert.match(html, /data-hjv="1" aria-label="Next picture" aria-disabled="true"/);
  let b = P.makeBody(ov, mk);
  assert.deepEqual(clone([b.media, b.captionY, b.font, b.color]), [{ kind: "video", pick: "one", ids: ["hj-clip-two"] }, 40, "typewriter", "orange"]);
  assert.equal(ok(b).mediaLabel, "Made-up night");
  /* Rotate starts with the one on screen ticked: tick one more */
  P.choose(ov, mk, "hjpick", "rotate");
  assert.equal(P.makeModel(ov, mk).missing, "Tick 2 or more");
  assert.match(P.makeHtml(ov, mk), />Tick 2 or more<\/button>/);
  P.choose(ov, mk, "hjset", "hj-clip-one");
  html = P.makeHtml(ov, mk);
  assert.match(html, /type="checkbox" name="hjset" value="hj-clip-one" checked>/);
  assert.match(html, /takes turns through these 2, never the same one twice in a row/);
  b = P.makeBody(ov, mk);
  assert.deepEqual(clone(b.media), { kind: "video", pick: "rotate", ids: ["hj-clip-two", "hj-clip-one"] });
  assert.deepEqual(ok(b).media.ids, ["hj-clip-two", "hj-clip-one"]);
  /* the slider is clamped; Photos keeps only photos ticked */
  P.choose(ov, mk, "hjy", "200");
  assert.equal(P.makeBody(ov, mk).captionY, 85);
  P.choose(ov, mk, "hjkind", "photo");
  assert.equal(P.makeModel(ov, mk).missing, "Tick 2 or more", "the videos ticked don't count as photos");
  /* Same as last brings it all back */
  const back = P.fromLast(ov, { group: "stock", fpSrc: "her", n: 2, hj: { kind: "video", pick: "rotate", one: "", set: ["hj-clip-one", "hj-clip-two"], y: 33, font: "band", color: "white" } });
  const b2 = P.makeBody(ov, back);
  assert.deepEqual(clone([b2.media, b2.captionY, b2.font, b2.color]), [{ kind: "video", pick: "rotate", ids: ["hj-clip-one", "hj-clip-two"] }, 33, "band", "white"]);
});

test("page: no media listed yet says so plainly and still makes (Random); an old Mac with only photos hides Rotate for one", () => {
  const { P } = page();
  let ov = OV([]);
  const mk = { group: "stock", fpSrc: "her", n: 1, hjPick: "one" };
  let html = P.makeHtml(ov, mk);
  assert.match(html, /The Mac mini hasn't listed her photos yet/);
  assert.match(html, /Her photo goes here/);
  assert.equal(P.makeModel(ov, mk).missing, "");
  assert.deepEqual(clone(P.makeBody(ov, mk).media), { kind: "any", pick: "random", ids: [] });
  ov = OV([MEDIA[0], MEDIA[2]]);
  const mk2 = { group: "stock", fpSrc: "her", n: 1, hjKind: "photo" };
  html = P.makeHtml(ov, mk2);
  assert.doesNotMatch(html, /value="rotate"/, "one photo: no Rotate between");
  assert.doesNotMatch(html, /data-hjv=/, "one photo: no arrows");
  P.choose(ov, mk2, "hjkind", "video"); P.choose(ov, mk2, "hjpick", "one");
  assert.deepEqual(clone(P.makeBody(ov, mk2).media), { kind: "video", pick: "one", ids: ["hj-clip-one"] });
  /* a thumb that isn't a picture is never drawn */
  html = P.makeHtml(OV([{ ...MEDIA[0], thumb: "javascript:alert(1)" }]), { group: "stock", fpSrc: "her", n: 1, hjPick: "one" });
  assert.doesNotMatch(html, /javascript:/);
});

test("page: captions follow the source (journal ideas, 420 characters, on her photos; badgirl on stock); Review files hj-photo under Female power (English); Make again keeps the fields", () => {
  const { P } = page();
  const ov = OV();
  P.makeHtml(ov, { group: "stock", fpSrc: "her", n: 2 });
  assert.equal(P.ideasOf("journal").loaded !== undefined, true);
  const html = P.makeHtml(ov, { group: "stock", fpSrc: "her", n: 2 });
  assert.doesNotMatch(html, /maxlength="160"/);
  assert.equal(P.makeModel(ov, { group: "stock", fpSrc: "her", n: 2 }).capGroup, "journal");
  assert.equal(P.makeModel(ov, { group: "stock", fpSrc: "stock", n: 2 }).capGroup, "stock");
  P.capsOf("journal").push({ text: "made-up journal line", own: true });
  assert.deepEqual(clone(P.makeBody(ov, { group: "stock", fpSrc: "her", n: 2 }).captions), ["made-up journal line"]);
  assert.deepEqual(clone(P.makeBody(ov, { group: "stock", fpSrc: "stock", n: 2 }).captions || []).includes("made-up journal line"), false, "the stock lines are their own");
  assert.equal(P.genreOf({ recipe: { style: "hj-photo" } }), "femalepower");
  assert.equal(P.groupWord({ recipe: { style: "hj-photo" } }), "Female power (English)");
  const j = { editStyle: "journal", styles: ["hj-photo"], n: 2, lang: "en", model: "codex", song: "loveyou", mood: "sexy", genre: "femalepower", media: { kind: "photo", pick: "one", ids: ["hj-pic-one"] }, captionY: 30, font: "fp", color: "auto" };
  const again = P.againBody(j);
  assert.deepEqual(clone([again.media, again.captionY, again.font, again.color]), [{ kind: "photo", pick: "one", ids: ["hj-pic-one"] }, 30, "fp", "auto"]);
  assert.equal(ok(again).font, "fp");
});

test("page: the slider moves the preview's caption live without drawing Make again", () => {
  const { P, doc } = page();
  const line = { style: {} }, say = { textContent: "" };
  doc.querySelector = (sel) => (/data-hjline/.test(sel) ? line : /data-hjysay/.test(sel) ? say : null);
  P.hjSlide("47");
  assert.equal(line.style.top, "47%");
  assert.match(say.textContent, /^Top of the caption: 47% down\./);
});

test("css: the preview, the TikTok bar, the font looks; 44 px targets; no text under 13 px; web fonts asked for only on this screen", () => {
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const block = css.slice(css.indexOf("/* 11 Dec 2026: Herself Journal"), css.indexOf("@media (prefers-reduced-motion:reduce){.hjline"));
  assert.ok(block.length > 500);
  for (const m of block.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, m[0]);
  assert.match(block, /#workspace \.hjy input\[type=range\]\{[^}]*min-height:44px/);
  assert.match(block, /#workspace \.hjfont,#workspace \.hjcolor\{min-height:44px\}/);
  assert.match(block, /\.hjbar\{[^}]*height:8%/);
  assert.match(block, /\.hjf-edits \.hjline\{[^}]*"Instrument Serif"/);
  assert.match(block, /\.hjf-boldserif \.hjline\{[^}]*"Playfair Display"/);
  assert.match(block, /\.hjf-classic \.hjline\{[^}]*"TikTok Sans"/);
  assert.match(block, /\.hjf-typewriter \.hjline\{[^}]*"American Typewriter"/);
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /family=Playfair\+Display:wght@900/);
  assert.match(js, /family=TikTok\+Sans/);
  const handle = new RegExp(["herself", "journal"].join(""), "i"); /* the account handle, built so it isn't written here either */
  assert.doesNotMatch(css, handle);
  assert.doesNotMatch(js + readFileSync(new URL("../netlify/lib/edits.mjs", import.meta.url), "utf8") + readFileSync(new URL("../netlify/lib/edits-sample.mjs", import.meta.url), "utf8"), handle, "never the account's handle");
});

test("banks: a page or preset saved with the old \"journal\" family (live a few hours in #211) reads as Female power (English), never refused", async () => {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, [{ id: "pgold00001", family: "journal", styles: ["journal", "stock"], name: "Made-up Old Page", tiktok: "", instagram: "", youtube: "", retired: false }]);
  const pages = await B.readPages(store);
  assert.deepEqual([pages[0].family, pages[0].styles], ["stock", ["stock"]]);
  assert.deepEqual(B.stylesOf({ family: "journal" }), ["stock"]);
  assert.equal(B.handlesStyle({ styles: ["journal"] }, "stock"), true);
  const made = await B.savePage(store, NOW, { styles: ["journal"], name: "Made-up New Page" });
  assert.deepEqual([made.family, made.styles], ["stock", ["stock"]]);
});

/* 15 Dec 2026 (Luke: "theres buttons on the photo to go to the next ... none of which work"): the page's click listener
   finds its button with one closest() list, and [data-hjv] was never in it, so a tap on ‹ › was dropped. */
test("page: a tap on the preview's ‹ › reaches the listener and shows the next picture; a video's mark is words, not a play button", () => {
  const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const clicks = [];
  const doc = { getElementById: () => null, addEventListener(type, fn) { if (type === "click") clicks.push(fn); }, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample: false, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc; win.fetch = ctx.fetch;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  const P = win.HQEdits, st = P.state();
  st.overview = OV(); st.mk = { group: "stock", fpSrc: "her", n: 2 };
  assert.equal(P.hjModel(st.overview, st.mk).view, "hj-pic-one");
  /* the arrow as the browser hands it over: the tap lands on the ‹ › glyph inside the button */
  const attrs = { "data-hjv": "1" };
  const button = {
    hasAttribute: (a) => a in attrs, getAttribute: (a) => (a in attrs ? attrs[a] : null),
    closest(sel) { return sel.charAt(0) === "#" || sel.charAt(0) === "." ? {} : sel.split(",").some((s) => s.trim() === "[data-hjv]") ? button : null; },
  };
  const glyph = { hasAttribute: () => false, getAttribute: () => null, closest: (sel) => button.closest(sel) };
  for (const fn of clicks) fn({ target: glyph, preventDefault() {}, stopPropagation() {} });
  assert.equal(P.hjModel(st.overview, st.mk).view, "hj-pic-two", "Next picture shows the next one");

  /* nothing on the preview looks like a button unless it is one */
  const mk = { group: "stock", fpSrc: "her", n: 2 };
  P.choose(st.overview, mk, "hjkind", "video"); P.choose(st.overview, mk, "hjpick", "one");
  const html = P.makeHtml(st.overview, mk), pv = html.slice(html.indexOf('data-hjpv="1"'), html.indexOf('class="mkpvcap"'));
  assert.doesNotMatch(pv, /▶/, "no play mark on the big preview: HQ has only the video's first frame");
  assert.match(pv, /<button type="button" class="hjtag" data-hjfull="1" aria-label="Preview full screen with the TikTok or Instagram buttons over it">.*Preview · first frame<\/button>/);
  const photo = P.makeHtml(st.overview, { group: "stock", fpSrc: "her", n: 2 });
  assert.match(photo, /data-hjfull="1"[^>]*>.*<\/svg>Preview<\/button>/);

  /* Preview is a button: it opens Full screen (TikTok | Instagram | None) on the picture, the caption where the slider put it */
  const pk = { group: "stock", fpSrc: "her", n: 2 };
  P.choose(st.overview, pk, "hjy", "40"); P.choose(st.overview, pk, "hjfont", "typewriter"); P.choose(st.overview, pk, "hjcolor", "yellow");
  const item = P.hjReelItem(st.overview, pk);
  assert.equal(item.id, "make-hj-pic-one"); assert.equal(item.line, "Made-up beach"); assert.equal(item.url, "");
  assert.deepEqual({ ...item.still, line: "" }, { src: GREY, line: "", y: 40, font: "typewriter", color: "yellow" });
  assert.ok(item.still.line && item.caption === item.still.line);
  assert.match(P.reelStillHtml(item.still), /^<div class="hjpv hjstill hjf-typewriter hjc-yellow"><img src="data:image\/jpeg;base64,[^"]+" alt=""><p class="hjline" style="top:40%"><span>[^<]+<\/span><\/p><\/div>$/);
  assert.equal(P.hjReelItem(OV([]), { group: "stock", fpSrc: "her", n: 2 }), null, "no picture: nothing to open");
  assert.match(JS, /if \(t\.hasAttribute\("data-hjfull"\)\) \{ hjFull\(t\); return; \}/);
  assert.match(JS, /\[data-hjv\],\[data-hjfull\]/);
  assert.match(JS, /var it = R\.items\[R\.i\], v = it\.still \? reelStillV\(\) : reelVideo\(it\);/);
});
