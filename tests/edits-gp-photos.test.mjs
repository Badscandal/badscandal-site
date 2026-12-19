import {requestCut,editor,DIRECT,statusOf,reviewed} from "./direct-fixture.mjs";
/* What is left of the Female power (Brazil) photo picker (7 and 8 Dec 2026), which was removed on 19 Dec 2026 (Luke:
   "fully remove the brazilian female power from the hq"). The picker, the job's `photo` and the poll's `gpPhotos` are
   gone (tests/edits-brazil-removed.test.mjs). What this file still pins:
   - a job that names a `photo` is refused;
   - an edit made before still reads: its recipe keeps photo and photo_label and Review's line says the photo;
   - the sample shows no Brazil photos and no Brazil edit;
   - the shared big previews (POST gp-preview, the poll's gpPreviews, GET gp-previews), now for her photos & videos
     (hjMedia) only: the parts tests/edits-herself-journal.test.mjs doesn't cover;
   - the caption ideas that are followed again when Make is drawn (found on the Brazil screen, true of every family).
   Every thumb, id and line here is made up. */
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
const no = (b, re, o) => assert.throws(() => E.validateJob(b, SONGS, o), (e) => e instanceof E.EditsError && e.status === 400 && re.test(e.message), JSON.stringify(b));

test("server: no job takes a photo any more (it was Female power (Brazil)'s)", () => {
  no({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 1, photo: "base" }, /^This edit doesn't take a photo\.$/, { codex:true, forDirect:true, workerStyles: ["badgirl"] });
  no({ song: "touchme", styles: ["movie-dialogue"], n: 1, photo: "mix" }, /^This edit doesn't take a photo\.$/);
  no({ editStyle: "girlpower", genre: "girlpowerbr", n: 3, photo: "base" }, /^This edit doesn't take a photo\.$/, { codex:true, forDirect:true, workerStyles: ["girlpower"], gpPhotos: [{ id: "base", label: "Original", thumb: GREY }] });
});

/* an edit made before 19 Dec 2026 still reads */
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

test("sample: no Brazil photos on the worker and no Brazil edit in Review", () => {
  const ov = Sample.sampleOverview(NOW);
  assert.equal("gpPhotos" in ov.worker, false);
  assert.ok(!ov.worker.styles.includes("girlpower"));
  assert.ok(Sample.sampleReview(NOW).every((x) => x.recipe.style !== "gp-line" && !("photo" in x.recipe)));
  assert.ok(!/gp-line|girlpower|Brazil/.test(JSON.stringify([ov, Sample.sampleReview(NOW), Sample.samplePosts(NOW), Sample.sampleSetup()])));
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
const OV = () => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }], moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS,
  models: E.MODELS, langs: E.LANGS, maxEdits: 50, vibes: E.VIBES, looks: E.LOOKS, captionMax: 160,
  worker: { online: true, styles: ["dialogue", "badgirl"], library: {}, hjMedia: [] } });

test("page: no group sends a photo, whatever an old saved Make holds", () => {
  const P = page();
  assert.equal("photo" in P.makeBody(OV(), { group: "stock", n: 1, photo: "photo-1" }), false);
  assert.equal(P.makeModel(OV(), { group: "lines", n: 1, photo: "mix" }).group, "", "an old saved Brazil pick opens the chooser");
  assert.deepEqual(clone(P.makeBody(OV(), { group: "lines", n: 1, photo: "mix" })), {});
});

/* ---------- the shared big previews (8 Dec 2026), now her photos & videos only ---------- */
const SIGGED = [["hj-pic-one", "photo"], ["hj-pic-two", "photo"], ["hj-clip-one", "video"], ["hj-clip-two", "video"]].map(([id, kind], i) => ({ id, label: "Made-up " + i, kind, thumb: GREY, sig: "0a1b2c3d" + i }));

test("previews: the poll keeps each sig and answers gpPreviews; the Mac sends a preview apart (POST gp-preview); Make reads them (GET gp-previews)", async () => {
  const store = memoryDesk();
  const big = "data:image/jpeg;base64," + "B".repeat(30000);
  const beat = (media) => ({ worker: "mac-mini", v: 3, free: false, styles: ["journal"], hjMedia: media });
  let p = await worker(store, "poll", beat(SIGGED));
  assert.equal(p.s, 200, p.text);
  assert.deepEqual(p.j.gpPreviews, {}, "HQ has none yet");
  assert.deepEqual((await store.get(E.BEAT, { type: "json" })).hjMedia.map((x) => x.sig), SIGGED.map((x) => x.sig));
  /* one preview up */
  const up = await worker(store, "gp-preview", { id: "hj-pic-two", sig: SIGGED[1].sig, preview: big });
  assert.equal(up.s, 200, up.text);
  assert.deepEqual(up.j.gpPreviews, { "hj-pic-two": SIGGED[1].sig });
  p = await worker(store, "poll", beat(SIGGED));
  assert.deepEqual(p.j.gpPreviews, { "hj-pic-two": SIGGED[1].sig });
  const ov = await call("/api/edits/overview", { store });
  assert.equal(ov.j.worker.hjMedia[1].big, SIGGED[1].sig, "the page's cue to read the previews");
  assert.ok(!JSON.stringify(ov.j).includes("BBBB"), "the overview never carries a preview");
  assert.ok(!JSON.stringify(await store.get(E.BEAT, { type: "json" })).includes("BBBB"), "nor does the heartbeat");
  let g = await call("/api/edits/gp-previews", { store });
  assert.equal(g.s, 200, g.text);
  assert.deepEqual(Object.keys(g.j.previews), ["hj-pic-two"]);
  assert.equal(g.j.previews["hj-pic-two"], big);
  /* the file changes on the Drive (new sig): the old preview is no longer given, and the poll asks for it again */
  const changed = SIGGED.map((x) => (x.id === "hj-pic-two" ? { ...x, sig: "ffff0000aa" } : x));
  p = await worker(store, "poll", beat(changed));
  assert.deepEqual(p.j.gpPreviews, {});
  assert.deepEqual((await call("/api/edits/gp-previews", { store })).j.previews, {});
  /* refusals: too big, not a JPEG, a file or version the Mac didn't list, no token */
  for (const [body, re, st] of [
    [{ id: "hj-clip-one", sig: SIGGED[2].sig, preview: "data:image/jpeg;base64," + "C".repeat(40001) }, /at most 40000 characters/, 400],
    [{ id: "hj-clip-one", sig: SIGGED[2].sig, preview: "data:image/png;base64,AAAA" }, /JPEG data URL/, 400],
    [{ id: "hj-clip-one", sig: "nothex!!", preview: big }, /sig/, 400],
    [{ id: "../x", sig: SIGGED[2].sig, preview: big }, /Which photo/, 400],
    [{ id: "hj-pic-two", sig: SIGGED[1].sig, preview: big }, /isn't in the Mac mini's last poll/, 409],
  ]) {
    const r = await worker(store, "gp-preview", body);
    assert.equal(r.s, st, r.text); assert.match(r.j.error, re);
  }
  assert.equal((await call("/api/edits/gp-preview", { method: "POST", cookie: false, body: { id: "hj-pic-one" }, store })).s, 401);
  assert.equal((await call("/api/edits/gp-previews", { store, cookie: false })).s, 401);
  /* a file taken off the Drive: its preview goes with the next one sent */
  await worker(store, "gp-preview", { id: "hj-pic-one", sig: SIGGED[0].sig, preview: big });
  assert.notEqual(await store.get("worker/gp-preview/hj-pic-one.json", { type: "json" }), null);
  await worker(store, "poll", beat(changed.filter((x) => x.id !== "hj-pic-one")));
  await worker(store, "gp-preview", { id: "hj-clip-one", sig: SIGGED[2].sig, preview: big });
  assert.equal(await store.get("worker/gp-preview/hj-pic-one.json", { type: "json" }), null);
  /* the sample: none (its drawn tiles are sharp) */
  assert.deepEqual((await call("/api/edits/gp-previews?sample=1", { store })).j, { previews: {} });
});

/* 19 Dec 2026: a Mac mini not updated yet still lists the Brazil photos (gpPhotos) and may send one's preview: the list is
   not kept, so the preview is refused (409, nothing stored) and nothing of it reaches the page */
test("previews: an older Mac's gpPhotos are not kept, and a preview for one of them is refused", async () => {
  const store = memoryDesk();
  const old = [{ id: "base", label: "Original", thumb: GREY, sig: "0a1b2c3d90" }, { id: "photo-1", label: "Photo 1", thumb: GREY, sig: "0a1b2c3d91" }];
  const p = await worker(store, "poll", { worker: "mac-mini", v: 2, free: false, styles: ["girlpower", "journal"], gpPhotos: old, hjMedia: SIGGED });
  assert.equal(p.s, 200, p.text);
  assert.equal("gpPhotos" in (await store.get(E.BEAT, { type: "json" })), false);
  const r = await worker(store, "gp-preview", { id: "photo-1", sig: old[1].sig, preview: "data:image/jpeg;base64," + "B".repeat(3000) });
  assert.equal(r.s, 409, r.text); assert.match(r.j.error, /isn't in the Mac mini's last poll/);
  assert.equal(await store.get("worker/gp-preview/photo-1.json", { type: "json" }), null);
  assert.deepEqual((await call("/api/edits/gp-previews", { store })).j.previews, {});
  assert.equal("gpPhotos" in (await call("/api/edits/overview", { store })).j.worker, false);
});

/* 8 Dec 2026 (Luke: "the caption samples weren't showing up, for me to add my own or edit them but it works perfectly for
   that badgirl english one"): Girl Power's (Female power (Brazil), gone since 19 Dec 2026; this test now uses
   Female power (English)) first ideas were still being written when Make started following them; leaving
   Make (or the phone sleeping) stopped the following for good, so the Mac's answer never showed ("Writing ideas…" stayed).
   Female power (English) already had an answered request, so it never met this. */
test("captions: a request still being written is followed again when Make is drawn, waits (doesn't stop) while Make is away, and stops blocking More ideas when old", async () => {
  let T = Date.parse("2026-12-08T10:00:00Z");
  const FakeDate = class extends Date { static now() { return T; } };
  const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const intervals = [], cleared = [];
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  const waiting = { id: "imadeup0001", family: "badgirl", n: 10, state: "waiting", at: T, lines: [], error: "" };
  win.HQ = { sample: false, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }), getJSON: (u) => Promise.resolve(/ideas\?family=badgirl/.test(u) ? { s: 200, j: { request: waiting, dislikes: [] } } : { s: 200, j: {} }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, fetch: () => new Promise(() => {}),
    setInterval: (fn) => { intervals.push(fn); return intervals.length; }, clearInterval: (id) => cleared.push(id), setTimeout: () => 0, clearTimeout() {},
    Date: FakeDate, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx); vm.runInContext(JS, ctx);
  const P = win.HQEdits, ov = OV(), mk = { group: "stock", n: 3 };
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
