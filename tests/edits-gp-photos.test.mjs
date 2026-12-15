import {requestCut,editor,DIRECT,statusOf,reviewed} from "./direct-fixture.mjs";
/* Girl Power (BR) photos (7 Dec 2026, Luke: "these are the photos for the br edits we should be able to select between
   them"). The Mac mini lists the base videos it has in its poll (gpPhotos: [{id, label, thumb}]: "base" = the original,
   "photo-N" = "Girl Power BR - Photo N.mp4" on the Drive); Make's Girl Power screen shows them as big tiles plus Mix; the
   job carries photo "base" | "mix" | a listed id (none = the original); the server refuses anything else; the recipe
   keeps which photo an edit was made on so Review can say it. Every thumb, id and line here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-07T15:00:00Z");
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
const BEAT_PHOTOS = [{ id: "base", label: "Original", thumb: GREY }, { id: "photo-1", label: "Photo 1", thumb: GREY }, { id: "photo-2", label: "Photo 2", thumb: GREY }];
const GPB = { editStyle: "girlpower", genre: "girlpowerbr", n: 3 };
const OK = { codex:true, forDirect:true, workerStyles: ["girlpower"], gpPhotos: BEAT_PHOTOS };
const v = (b, o = OK) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o = OK) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));

test("server: photo is base, mix or an id the Mac listed; none = the original (old pages); anything else is a plain 400", () => {
  assert.equal(v(GPB).photo, undefined, "an old page sends no photo: the job has none (the Mac uses the original)");
  assert.deepEqual([v({ ...GPB, photo: "base" }).photo, v({ ...GPB, photo: "base" }).photoLabel], ["base", "Original"]);
  assert.deepEqual([v({ ...GPB, photo: "photo-2" }).photo, v({ ...GPB, photo: "photo-2" }).photoLabel], ["photo-2", "Photo 2"]);
  assert.equal(v({ ...GPB, photo: "mix" }).photo, "mix");
  assert.equal(v({ ...GPB, photo: "mix" }, { codex:true, forDirect:true, workerStyles: ["girlpower"] }).photo, "mix", "mix and base need no list");
  assert.equal(v({ ...GPB, photo: "base" }, { codex:true, forDirect:true, workerStyles: ["girlpower"] }).photo, "base");
  for (const bad of ["photo-9", "Photo 1", "../x", 3, "photo-"]) no({ ...GPB, photo: bad }, /^That photo isn't on the Mac mini any more\. Pick another photo \(or Original\)\.$/);
  no({ ...GPB, photo: "photo-1" }, /^That photo isn't on the Mac mini any more/, { codex:true, forDirect:true, workerStyles: ["girlpower"] });
  no({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 1, photo: "base" }, /^A photo is for Female power \(Brazil\) only\.$/, { codex:true, forDirect:true, workerStyles: ["badgirl"] });
  no({ song: "touchme", styles: ["movie-dialogue"], n: 1, photo: "mix" }, /^A photo is for Female power \(Brazil\) only\.$/);
  assert.equal(E.jobLine({ ...v({ ...GPB, photo: "photo-2" }), for: "mac" }), "Female power (Brazil) · Português · Photo 2 · Opus 5");
  assert.equal(E.jobLine({ ...v({ ...GPB, photo: "mix" }), for: "mac" }), "Female power (Brazil) · Português · Mix of photos · Opus 5");
  assert.equal(E.jobLine({ ...v(GPB), for: "mac" }), "Female power (Brazil) · Português · Opus 5", "an old job says nothing new");
});

test("poll: the Mac's gpPhotos are kept cleaned (ids, short labels, small JPEG thumbs, at most 12) and shown to the page; POST jobs checks against them", async () => {
  const store = memoryDesk();
  const big = "data:image/jpeg;base64," + "A".repeat(13000);
  const sent = [...BEAT_PHOTOS, { id: "photo-1", label: "again" }, { id: "../etc", label: "x" }, { id: "photo-3", label: "Photo 3 <b>", thumb: big },
    { id: "photo-4", label: "Photo 4", thumb: "javascript:alert(1)" }, "junk", ...Array.from({ length: 20 }, (_, i) => ({ id: "photo-x" + i, label: "X" }))];
  const p = await worker(store, "poll", { worker: "mac-mini", v: 2, free: false, styles: ["girlpower"], gpPhotos: sent });
  assert.equal(p.s, 200, p.text);
  const kept = (await store.get(E.BEAT, { type: "json" })).gpPhotos;
  assert.equal(kept.length, 12);
  assert.deepEqual(kept.slice(0, 5).map((x) => [x.id, x.label, x.thumb ? "thumb" : ""]), [["base", "Original", "thumb"], ["photo-1", "Photo 1", "thumb"], ["photo-2", "Photo 2", "thumb"], ["photo-3", "Photo 3 <b>", ""], ["photo-4", "Photo 4", ""]]);
  const ov = await call("/api/edits/overview", { store });
  assert.equal(ov.s, 200, ov.text);
  assert.deepEqual(ov.j.worker.gpPhotos.slice(0, 3).map((x) => x.id), ["base", "photo-1", "photo-2"]);
  /* POST jobs: a listed photo is taken, one the Mac didn't list is refused with words */
  const ok = await post(store, "jobs", { ...GPB, photo: "photo-2" });
  assert.equal(ok.s, 200, ok.text); assert.equal(ok.j.job.photo, "photo-2");
  assert.match(ok.j.job.words || "", /./);
  const bad = await post(store, "jobs", { ...GPB, photo: "photo-77" });
  assert.equal(bad.s, 400); assert.match(bad.j.error, /^That photo isn't on the Mac mini any more/);
  /* the Mac's copy of the job carries the photo */
  const claim = await worker(store, "poll", { worker: "mac-mini", v: 2, free: true, styles: ["girlpower"], gpPhotos: BEAT_PHOTOS });
  assert.equal(claim.s, 200, claim.text); assert.equal(claim.j.job.photo, "photo-2");
  /* an old Mac (no gpPhotos in its poll): no photos, so the page hides the picker */
  await worker(store, "poll", { worker: "mac-mini", v: 2, free: false, styles: ["girlpower"] });
  assert.deepEqual((await store.get(E.BEAT, { type: "json" })).gpPhotos, []);
});

test("recipe: photo and photo_label are kept; Review's line says the photo; the decision log learns it", () => {
  const r = E.cleanRecipe({ id: "girlpower__gp-line__0a1b2c3d", style: "gp-line", photo: "photo-2", photo_label: "Photo 2", hook: { id: "gp", text: "made-up line" } });
  assert.deepEqual([r.photo, r.photo_label], ["photo-2", "Photo 2"]);
  assert.equal(E.recipeLine(r), "Female power (Brazil) · Portuguese line · Photo 2");
  assert.equal(E.recipeLine({ style: "gp-line", photo: "base", photo_label: "Original" }), "Female power (Brazil) · Portuguese line · Original photo");
  assert.equal(E.recipeLine({ style: "gp-line" }), "Female power (Brazil) · Portuguese line", "an edit from before photos");
  const src = readFileSync(new URL("../netlify/lib/edits.mjs", import.meta.url), "utf8");
  const learn = src.slice(src.indexOf("function learnFields"), src.indexOf("export function cleanRecipe"));
  assert.match(learn, /GP_PHOTO_RE\.test\(r\.photo\) \? \{ photo: r\.photo \}/);
});

test("sample: five drawn placeholder scenes (never the real photos) and a Girl Power edit with its photo", () => {
  const ov = Sample.sampleOverview(NOW);
  assert.deepEqual(ov.worker.gpPhotos.map((p) => p.id), ["base", "photo-1", "photo-2", "photo-3", "photo-4"]);
  assert.ok(ov.worker.gpPhotos.every((p) => p.thumb.startsWith("data:image/svg+xml,") && !/jpeg/.test(p.thumb)));
  assert.ok(Sample.sampleReview(NOW).some((x) => x.recipe.style === "gp-line" && x.recipe.photo === "photo-2"));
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
  return win.HQEdits;
}
const OV = (photos = BEAT_PHOTOS) => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }], moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS,
  models: E.MODELS, langs: E.LANGS, maxEdits: 50, vibes: E.VIBES, looks: E.LOOKS, captionMax: 160,
  worker: { online: true, styles: ["dialogue", "badgirl", "girlpower"], library: {}, gpPhotos: photos } });

test("page: Girl Power's Photo step: a big 9:16 preview (‹ ›, place, dots) over a filmstrip; Original first; the body carries the pick and passes the server", () => {
  const P = page();
  const ov = OV();
  const mk = { group: "lines", n: 4 };
  let html = P.makeHtml(ov, mk);
  assert.match(html, /data-mksec="photo"/);
  assert.match(html, /class="mkpv" role="group" aria-roledescription="carousel" aria-label="Photo preview: swipe, or use the arrow keys" tabindex="0" data-mkpvbox="1">/);
  assert.equal((html.match(/class="mkpvslide"/g) || []).length, 3, "one slide per photo");
  assert.equal((html.match(/class="mkthumb[ "]/g) || []).length, 3, "one filmstrip tile per photo (no Mix tile)");
  assert.match(html, /<label class="mkthumb on view"><input class="vh" type="radio" name="photo" value="base" checked>/);
  assert.match(html, /data-mkpv="-1" aria-label="Previous photo" aria-disabled="true"/, "at the first photo ‹ is out of the way");
  assert.match(html, /data-mkpv="1" aria-label="Next photo"><span/);
  assert.match(html, /<span class="mkpvpos">1 of 3<\/span>/);
  assert.match(html, /<span class="mkpvtag" aria-hidden="true">preview<\/span>/);
  assert.match(html, /<img src="data:image\/jpeg;base64,\/9j\/AAAA" alt=""/);
  assert.match(html, /name="photomode" value="one" checked>.*Rotate between/);
  assert.match(html, /Girl Power BR - Photo 5\.mp4/, "the help says how to add a photo, in plain words");
  assert.ok(html.indexOf('data-mksec="captions"') < html.indexOf('data-mksec="photo"'), "8 Dec 2026: the captions come first, then the photo");
  assert.ok(html.indexOf('data-mksec="n"') < html.indexOf('data-mksec="photo"'));
  assert.equal(P.makeBody(ov, mk).photo, "base");
  P.choose(ov, mk, "photo", "photo-2");
  html = P.makeHtml(ov, mk);
  assert.match(html, /<label class="mkthumb on view"><input class="vh" type="radio" name="photo" value="photo-2" checked>/);
  assert.match(html, /<span class="mkpvpos">3 of 3<\/span>/);
  assert.match(html, /data-mkpv="1" aria-label="Next photo" aria-disabled="true"/);
  assert.match(html, /Every edit in this batch uses this photo/);
  assert.equal(P.makeModel(ov, mk).summary.split(" · ").includes("Photo 2"), true);
  const b = P.makeBody(ov, mk);
  assert.equal(b.photo, "photo-2");
  assert.equal(E.validateJob(clone(b), SONGS, OK).job.photo, "photo-2");
  /* the old Mix (from "Same as last" or an old page) is Rotate between with every photo ticked */
  P.choose(ov, mk, "photo", "mix");
  assert.match(P.makeHtml(ov, mk), /takes turns through all 3 photos, never the same one twice in a row/);
  assert.equal(P.makeBody(ov, mk).photo, "mix");
  /* a photo that's gone from the Mac's list falls back to the original */
  const mk2 = { group: "lines", n: 4, photo: "photo-2" };
  assert.equal(P.makeBody(OV([BEAT_PHOTOS[0], BEAT_PHOTOS[1]]), mk2).photo, "base");
  /* "Same as last" keeps the photo */
  assert.equal(P.fromLast(ov, { group: "lines", n: 3, photo: "photo-1" }).photo, "photo-1");
});

test("page: the preview shows the first caption (or a sample line) in the Mac's screen lines; Instrument Serif, never Advercase", () => {
  const P = page();
  const ov = OV();
  let html = P.makeHtml(ov, { group: "lines", n: 2 });
  const line = (h) => (/<p class="mkpvline" aria-hidden="true">(.*?)<\/p>/.exec(h) || [])[1];
  assert.ok(line(html) && line(html).split("<br>").every((l) => l.length <= 30), line(html));
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(css, /\.mkpvline\{[^}]*"Instrument Serif"/);
  assert.doesNotMatch(css + readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), /Advercase[^"]*\.(woff2?|otf|ttf)/i, "the Advercase files are never on the website");
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.mkpvarrow/);
});

test("page: Rotate between ticks 2+ photos (a list), all of them = mix, fewer than two blocks Make; one photo = no Rotate; an old Mac (no sig) rotates through all only", () => {
  const P = page();
  const SIGS = BEAT_PHOTOS.map((p, i) => ({ ...p, sig: "0a1b2c3d" + i }));
  const ov = OV(SIGS);
  const mk = { group: "lines", n: 4 };
  P.choose(ov, mk, "photo", "photo-1");
  P.choose(ov, mk, "photomode", "rotate");
  let m = P.makeModel(ov, mk);
  assert.equal(m.photoView, "photo-1", "the photo on screen stays on screen");
  assert.equal(m.photo, "mix", "Rotate starts with every photo ticked (the old Mix)");
  let html = P.makeHtml(ov, mk);
  assert.match(html, /<label class="mkthumb on"><input class="vh" type="checkbox" name="photoset" value="base" checked>/);
  assert.match(html, /data-mkpvtick="photo-1" aria-pressed="true">✓ In the rotation/);
  P.choose(ov, mk, "photoset", "base");
  assert.deepEqual(P.makeBody(ov, mk).photo, ["photo-1", "photo-2"]);
  assert.match(P.makeHtml(ov, mk), /takes turns through Photos 1, 2, never the same one twice in a row/);
  assert.equal(P.makeModel(ov, mk).summary.split(" · ").includes("Rotating 2 photos"), true);
  const v = E.validateJob(clone(P.makeBody(ov, mk)), SONGS, { codex:true, forDirect:true, workerStyles: ["girlpower"], gpPhotos: SIGS }).job;
  assert.deepEqual([v.photo, v.photoLabel], [["photo-1", "photo-2"], "Photos 1, 2"]);
  P.choose(ov, mk, "photoset", "photo-2");
  m = P.makeModel(ov, mk);
  assert.equal(m.missing, "Tick 2 or more photos");
  assert.match(P.makeHtml(ov, mk), />Tick 2 or more photos<\/button>/);
  /* back to One photo: the photo on screen becomes the one photo */
  P.choose(ov, mk, "photoview", "photo-2");
  P.choose(ov, mk, "photomode", "one");
  assert.equal(P.makeBody(ov, mk).photo, "photo-2");
  /* "Same as last" brings a list back as Rotate between */
  const back = P.fromLast(ov, { group: "lines", n: 3, photo: ["base", "photo-2"] });
  assert.deepEqual(back.photo, ["base", "photo-2"]);
  /* an old Mac (photos without sig): only all of them */
  const old = OV();
  const mk3 = { group: "lines", n: 2, photoMode: "rotate", photoSet: ["base", "photo-1"] };
  assert.equal(P.makeModel(old, mk3).missing, "Tick every photo");
  assert.match(P.makeHtml(old, mk3), /needs its update before it can rotate between some photos/);
});

test("page: no photos listed (an old Mac) = no Photo step and no photo sent; one photo = no Rotate; a bad thumb is never drawn", () => {
  const P = page();
  let ov = OV([]);
  const mk = { group: "lines", n: 2 };
  let html = P.makeHtml(ov, mk);
  assert.doesNotMatch(html, /data-mksec="photo"/);
  assert.match(html, /Her locked clip/);
  assert.equal("photo" in P.makeBody(ov, mk), false);
  ov = OV([{ id: "base", label: "Original", thumb: "javascript:alert(1)" }]);
  html = P.makeHtml(ov, mk);
  assert.equal((html.match(/class="mkthumb[ "]/g) || []).length, 1);
  assert.doesNotMatch(html, /photomode|data-mkpv=|mkdots/, "one photo: no Rotate between, no arrows, no dots");
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /class="mkpnone"/);
  P.choose(ov, mk, "photo", "mix");
  assert.equal(P.makeBody(ov, mk).photo, "base", "Rotate needs two photos");
  /* the other groups never send a photo */
  assert.equal("photo" in P.makeBody(OV(), { group: "stock", n: 1, photo: "photo-1" }), false);
});

/* ---------- 8 Dec 2026: Rotate between (server), the big previews, and the captions that didn't show ---------- */
const SIGGED = BEAT_PHOTOS.concat([{ id: "photo-3", label: "Photo 3", thumb: GREY }]).map((p, i) => ({ ...p, sig: "0a1b2c3d" + i }));
const ROT = { codex:true, forDirect:true, workerStyles: ["girlpower"], gpPhotos: SIGGED };

test("server: photo may be a list of 2-12 listed ids (deduped, in the Mac's order, labelled); all of them = mix; anything else is a plain 400", () => {
  const j = v({ ...GPB, photo: ["photo-3", "photo-1", "photo-1"] }, ROT);
  assert.deepEqual([j.photo, j.photoLabel], [["photo-1", "photo-3"], "Photos 1, 3"]);
  assert.deepEqual(v({ ...GPB, photo: ["photo-2", "base"] }, ROT).photoLabel, "Original, Photo 2");
  assert.deepEqual([v({ ...GPB, photo: SIGGED.map((p) => p.id) }, ROT).photo, v({ ...GPB, photo: SIGGED.map((p) => p.id) }, ROT).photoLabel], ["mix", "Mix"]);
  no({ ...GPB, photo: ["photo-1"] }, /^Tick two or more photos to rotate between, or pick one photo\.$/, ROT);
  no({ ...GPB, photo: ["photo-1", "photo-1"] }, /^Tick two or more photos/, ROT);
  no({ ...GPB, photo: [] }, /^Tick two or more photos/, ROT);
  no({ ...GPB, photo: ["photo-1", "photo-77"] }, /^One of those photos isn't on the Mac mini any more\. Tick the photos again\.$/, ROT);
  no({ ...GPB, photo: ["photo-1", "../x"] }, /^One of those photos isn't on the Mac mini any more/, ROT);
  no({ ...GPB, photo: ["photo-1", 3] }, /^One of those photos/, ROT);
  no({ ...GPB, photo: Array.from({ length: 13 }, () => "photo-1") }, /^Pick at most 12 photos to rotate between\.$/, ROT);
  /* a Mac from before 8 Dec 2026 (no sigs) reads a list as the original: refused, all of them still works */
  no({ ...GPB, photo: ["photo-1", "photo-2"] }, /^The Mac mini needs its update before it can rotate between some photos\./);
  assert.equal(v({ ...GPB, photo: ["base", "photo-1", "photo-2"] }).photo, "mix");
  assert.equal(E.jobLine({ ...j, for: "mac" }), "Female power (Brazil) · Português · Photos 1, 3 in turn · Opus 5");
  /* the old values are unchanged */
  assert.equal(v({ ...GPB, photo: "mix" }, ROT).photo, "mix");
  assert.equal(v({ ...GPB, photo: "photo-2" }, ROT).photo, "photo-2");
});

test("previews: the poll keeps each photo's sig and answers gpPreviews; the Mac sends a preview apart (POST gp-preview); Make reads them (GET gp-previews)", async () => {
  const store = memoryDesk();
  const big = "data:image/jpeg;base64," + "B".repeat(30000);
  const beat = (photos) => ({ worker: "mac-mini", v: 2, free: false, styles: ["girlpower"], gpPhotos: photos });
  let p = await worker(store, "poll", beat(SIGGED));
  assert.equal(p.s, 200, p.text);
  assert.deepEqual(p.j.gpPreviews, {}, "HQ has none yet");
  assert.deepEqual((await store.get(E.BEAT, { type: "json" })).gpPhotos.map((x) => x.sig), SIGGED.map((x) => x.sig));
  /* one preview up */
  const up = await worker(store, "gp-preview", { id: "photo-1", sig: SIGGED[1].sig, preview: big });
  assert.equal(up.s, 200, up.text);
  assert.deepEqual(up.j.gpPreviews, { "photo-1": SIGGED[1].sig });
  p = await worker(store, "poll", beat(SIGGED));
  assert.deepEqual(p.j.gpPreviews, { "photo-1": SIGGED[1].sig });
  const ov = await call("/api/edits/overview", { store });
  assert.equal(ov.j.worker.gpPhotos[1].big, SIGGED[1].sig, "the page's cue to read the previews");
  assert.ok(!JSON.stringify(ov.j).includes("BBBB"), "the overview never carries a preview");
  assert.ok(!JSON.stringify(await store.get(E.BEAT, { type: "json" })).includes("BBBB"), "nor does the heartbeat");
  let g = await call("/api/edits/gp-previews", { store });
  assert.equal(g.s, 200, g.text);
  assert.deepEqual(Object.keys(g.j.previews), ["photo-1"]);
  assert.equal(g.j.previews["photo-1"], big);
  /* the photo changes on the Drive (new sig): the old preview is no longer given, and the poll asks for it again */
  const changed = SIGGED.map((x) => (x.id === "photo-1" ? { ...x, sig: "ffff0000aa" } : x));
  p = await worker(store, "poll", beat(changed));
  assert.deepEqual(p.j.gpPreviews, {});
  assert.deepEqual((await call("/api/edits/gp-previews", { store })).j.previews, {});
  /* refusals: too big, not a JPEG, a photo or version the Mac didn't list, no token */
  for (const [body, re, st] of [
    [{ id: "photo-2", sig: SIGGED[2].sig, preview: "data:image/jpeg;base64," + "C".repeat(40001) }, /at most 40000 characters/, 400],
    [{ id: "photo-2", sig: SIGGED[2].sig, preview: "data:image/png;base64,AAAA" }, /JPEG data URL/, 400],
    [{ id: "photo-2", sig: "nothex!!", preview: big }, /sig/, 400],
    [{ id: "../x", sig: SIGGED[2].sig, preview: big }, /Which photo/, 400],
    [{ id: "photo-1", sig: SIGGED[1].sig, preview: big }, /isn't in the Mac mini's last poll/, 409],
  ]) {
    const r = await worker(store, "gp-preview", body);
    assert.equal(r.s, st, r.text); assert.match(r.j.error, re);
  }
  assert.equal((await call("/api/edits/gp-preview", { method: "POST", cookie: false, body: { id: "base" }, store })).s, 401);
  assert.equal((await call("/api/edits/gp-previews", { store, cookie: false })).s, 401);
  /* a photo taken off the Drive: its preview goes with the next one sent */
  await worker(store, "gp-preview", { id: "base", sig: SIGGED[0].sig, preview: big });
  await worker(store, "poll", beat(changed.filter((x) => x.id !== "base")));
  await worker(store, "gp-preview", { id: "photo-2", sig: SIGGED[2].sig, preview: big });
  assert.equal(await store.get("worker/gp-preview/base.json", { type: "json" }), null);
  /* the sample: none (its drawn tiles are sharp) */
  assert.deepEqual((await call("/api/edits/gp-previews?sample=1", { store })).j, { previews: {} });
});

test("previews: a full poll from the Mac (12 photos at the thumb cap, with sigs) stays under the 64 KB a poll may be", async () => {
  const store = memoryDesk();
  const photos = Array.from({ length: 12 }, (_, i) => ({ id: i ? "photo-" + i : "base", label: i ? "Photo " + i : "Original", thumb: "data:image/jpeg;base64," + "A".repeat(40000 / 12 - 30 | 0), sig: "0123456789ab" }));
  const body = { worker: "mac-mini", v: 2, free: true, job: "", done: 0, total: 0, note: "idle", ae: true, stream: true, lanes: 2, claudeLoginExpires: "2026-12-31", claudeLoginDays: 24, sweep: false,
    styles: ["dialogue", "lyric", "retro", "flow", "badgirl", "girlpower"], library: { romance: { films: 14, freeTonight: 9 } }, gpPhotos: photos };
  assert.ok(JSON.stringify(body).length < 64 * 1024, String(JSON.stringify(body).length));
  const p = await worker(store, "poll", body);
  assert.equal(p.s, 200, p.text);
  assert.equal((await store.get(E.BEAT, { type: "json" })).gpPhotos.length, 12);
});

/* 8 Dec 2026 (Luke: "the caption samples weren't showing up, for me to add my own or edit them but it works perfectly for
   that badgirl english one"): Girl Power's first ideas were still being written when Make started following them; leaving
   Make (or the phone sleeping) stopped the following for good, so the Mac's answer never showed ("Writing ideas…" stayed).
   Female power (English) already had an answered request, so it never met this. */
test("captions: a request still being written is followed again when Make is drawn, waits (doesn't stop) while Make is away, and stops blocking More ideas when old", async () => {
  let T = Date.parse("2026-12-08T10:00:00Z");
  const FakeDate = class extends Date { static now() { return T; } };
  const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const intervals = [], cleared = [];
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  const waiting = { id: "imadeup0001", family: "girlpower", n: 10, state: "waiting", at: T, lines: [], error: "" };
  win.HQ = { sample: false, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }), getJSON: (u) => Promise.resolve(/ideas\?family=girlpower/.test(u) ? { s: 200, j: { request: waiting, dislikes: [] } } : { s: 200, j: {} }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, fetch: () => new Promise(() => {}),
    setInterval: (fn) => { intervals.push(fn); return intervals.length; }, clearInterval: (id) => cleared.push(id), setTimeout: () => 0, clearTimeout() {},
    Date: FakeDate, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx); vm.runInContext(JS, ctx);
  const P = win.HQEdits, ov = OV(SIGGED), mk = { group: "lines", n: 3 };
  const n0 = intervals.length;
  P.makeHtml(ov, mk);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(intervals.length, n0 + 1, "the waiting request is followed");
  const tick = intervals[n0], id = n0 + 1;
  tick();   /* a tick while Make isn't on screen (this page has no Make on screen) */
  assert.ok(!cleared.includes(id), "it waits instead of stopping for good");
  T += 4 * 60000 + 1000; tick();   /* past its 4 minutes: this round stops */
  assert.ok(cleared.includes(id));
  T += 2 * 60000;
  const html = P.makeHtml(ov, mk);
  assert.equal(intervals.length, n0 + 2, "drawn again: the request is followed again");
  assert.match(html, /data-capmore="1">More ideas</, "a request older than 5 minutes no longer blocks More ideas");
  assert.match(html, /data-capadd="1">\+ Add my own</);
});
