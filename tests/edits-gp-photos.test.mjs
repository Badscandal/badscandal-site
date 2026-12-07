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
const OK = { workerStyles: ["girlpower"], gpPhotos: BEAT_PHOTOS };
const v = (b, o = OK) => E.validateJob(b, SONGS, o).job;
const no = (b, re, o = OK) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));

test("server: photo is base, mix or an id the Mac listed; none = the original (old pages); anything else is a plain 400", () => {
  assert.equal(v(GPB).photo, undefined, "an old page sends no photo: the job has none (the Mac uses the original)");
  assert.deepEqual([v({ ...GPB, photo: "base" }).photo, v({ ...GPB, photo: "base" }).photoLabel], ["base", "Original"]);
  assert.deepEqual([v({ ...GPB, photo: "photo-2" }).photo, v({ ...GPB, photo: "photo-2" }).photoLabel], ["photo-2", "Photo 2"]);
  assert.equal(v({ ...GPB, photo: "mix" }).photo, "mix");
  assert.equal(v({ ...GPB, photo: "mix" }, { workerStyles: ["girlpower"] }).photo, "mix", "mix and base need no list");
  assert.equal(v({ ...GPB, photo: "base" }, { workerStyles: ["girlpower"] }).photo, "base");
  for (const bad of ["photo-9", "Photo 1", "../x", 3, "photo-"]) no({ ...GPB, photo: bad }, /^That photo isn't on the Mac mini any more\. Pick another photo \(or Original\)\.$/);
  no({ ...GPB, photo: "photo-1" }, /^That photo isn't on the Mac mini any more/, { workerStyles: ["girlpower"] });
  no({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 1, photo: "base" }, /^A photo is for Girl Power \(BR\) only\.$/, { workerStyles: ["badgirl"] });
  no({ song: "touchme", styles: ["movie-dialogue"], n: 1, photo: "mix" }, /^A photo is for Girl Power \(BR\) only\.$/);
  assert.equal(E.jobLine({ ...v({ ...GPB, photo: "photo-2" }), for: "mac" }), "Girl Power (BR) · Português · Photo 2 · Opus 5");
  assert.equal(E.jobLine({ ...v({ ...GPB, photo: "mix" }), for: "mac" }), "Girl Power (BR) · Português · Mix of photos · Opus 5");
  assert.equal(E.jobLine({ ...v(GPB), for: "mac" }), "Girl Power (BR) · Português · Opus 5", "an old job says nothing new");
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
  assert.equal(E.recipeLine(r), "Girl Power (BR) · Portuguese line · Photo 2");
  assert.equal(E.recipeLine({ style: "gp-line", photo: "base", photo_label: "Original" }), "Girl Power (BR) · Portuguese line · Original photo");
  assert.equal(E.recipeLine({ style: "gp-line" }), "Girl Power (BR) · Portuguese line", "an edit from before photos");
  const src = readFileSync(new URL("../netlify/lib/edits.mjs", import.meta.url), "utf8");
  const learn = src.slice(src.indexOf("function learnFields"), src.indexOf("export function cleanRecipe"));
  assert.match(learn, /GP_PHOTO_RE\.test\(r\.photo\) \? \{ photo: r\.photo \}/);
});

test("sample: five grey placeholder thumbs (never the real photos) and a Girl Power edit with its photo", () => {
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

test("page: Girl Power shows a Photo step with one big tile per photo plus Mix; Original is picked first; the body carries the pick and passes the server", () => {
  const P = page();
  const ov = OV();
  const mk = { group: "lines", n: 4 };
  let html = P.makeHtml(ov, mk);
  assert.match(html, /data-mksec="photo"/);
  assert.equal((html.match(/class="mkphoto[ "]/g) || []).length, 4, "three photos + Mix");
  assert.match(html, /<label class="mkphoto on"><input class="vh" type="radio" name="photo" value="base" checked>/);
  assert.match(html, /<img src="data:image\/jpeg;base64,\/9j\/AAAA" alt=""/);
  assert.match(html, /value="mix"[^>]*><span class="mkpimg"><span class="mkpmixart"/);
  assert.match(html, /Girl Power BR - Photo 5\.mp4/, "the help says how to add a photo, in plain words");
  assert.ok(html.indexOf('data-mksec="photo"') < html.indexOf('data-mksec="n"'), "the photo comes before How many");
  assert.equal(P.makeBody(ov, mk).photo, "base");
  P.choose(ov, mk, "photo", "photo-2");
  html = P.makeHtml(ov, mk);
  assert.match(html, /<label class="mkphoto on"><input class="vh" type="radio" name="photo" value="photo-2" checked>/);
  assert.match(html, /Every edit in this batch uses this photo/);
  assert.equal(P.makeModel(ov, mk).summary.split(" · ").includes("Photo 2"), true);
  const b = P.makeBody(ov, mk);
  assert.equal(b.photo, "photo-2");
  assert.equal(E.validateJob(clone(b), SONGS, OK).job.photo, "photo-2");
  P.choose(ov, mk, "photo", "mix");
  assert.match(P.makeHtml(ov, mk), /never the same one twice in a row/);
  assert.equal(P.makeBody(ov, mk).photo, "mix");
  /* a photo that's gone from the Mac's list falls back to the original */
  mk.photo = "photo-2";
  assert.equal(P.makeBody(OV([BEAT_PHOTOS[0], BEAT_PHOTOS[1]]), mk).photo, "base");
  /* "Same as last" keeps the photo */
  assert.equal(P.fromLast(ov, { group: "lines", n: 3, photo: "photo-1" }).photo, "photo-1");
});

test("page: no photos listed (an old Mac) = no Photo step and no photo sent; one photo = no Mix; a bad thumb is never drawn", () => {
  const P = page();
  let ov = OV([]);
  const mk = { group: "lines", n: 2 };
  let html = P.makeHtml(ov, mk);
  assert.doesNotMatch(html, /data-mksec="photo"/);
  assert.match(html, /Her locked clip/);
  assert.equal("photo" in P.makeBody(ov, mk), false);
  ov = OV([{ id: "base", label: "Original", thumb: "javascript:alert(1)" }]);
  html = P.makeHtml(ov, mk);
  assert.equal((html.match(/class="mkphoto[ "]/g) || []).length, 1, "one photo, no Mix");
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /class="mkpnone"/);
  P.choose(ov, mk, "photo", "mix");
  assert.equal(P.makeBody(ov, mk).photo, "base", "Mix needs two photos");
  /* the other groups never send a photo */
  assert.equal("photo" in P.makeBody(OV(), { group: "stock", n: 1, photo: "photo-1" }), false);
});
