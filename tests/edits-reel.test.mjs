/* HQ Review: faster previews and Full screen with the app's buttons over it (8 Dec 2026, Luke: "let's try to get all the
   previews to load quicker, an option to view the preview in review at full screen with a tiktok and instagram layover").
   1. The server: a review card's poster (the Mac's first frame, a small JPEG) is kept from the worker's report and sent
      with the review list; Safari's 2-byte opening probe is answered without asking Drive (both preview routes).
   2. The page: the card carries the poster and a Full screen button; previews start one at a time (the cards on screen
      first, top to bottom; the next card below only once those can play on); the overlay is TikTok's or Instagram's
      buttons, words only (no taps), with the account group's handle for that app, else "yourpage".
   Every name, id, handle and key here is made up; the store is the in-memory desk, Drive a fake. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
const HTML = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));
const POSTER = "data:image/jpeg;base64,/9j/" + "A".repeat(400) + "==";

/* ---------- 1. the server ---------- */
const ADMIN = "made-up-admin-password", WORKER = "made-up-worker-token-0123456789", ORIGIN = "https://badscandal.com";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "edits@example-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const env = (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: SA, EDITS_WORKER_TOKEN: WORKER })[k];
const NAME = "touchme__movie-dialogue__madeup01", PREV = "filePREVmadeup01";
function fakeDrive() {
  const streams = [];
  const files = [
    { id: "fileMAINmadeup01", name: NAME + ".mp4", size: "9000000", createdTime: "2026-12-08T11:00:00Z" },
    { id: PREV, name: NAME + ".preview.mp4", size: "1500000", createdTime: "2026-12-08T11:00:00Z" },
  ];
  return { streams, path: async (r, p) => ({ "1 Review": "REVIEWFOLDER01" })[p] || null, list: async (id) => (id === "REVIEWFOLDER01" ? files : []),
    readJSON: async () => ({}), stream: async (id, s, e) => { streams.push([id, s, e]); return new Response("x".repeat(e - s + 1)); } };
}
async function call(path, { method = "GET", body, headers = {}, store, drv, cookie = true } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW));
  if (method === "POST") h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env, prod: false, store: () => store, auth: () => memoryDesk(), drive: drv, now: () => NOW, fetch: () => { throw new Error("no network in tests"); } });
  const buf = new Uint8Array(await res.arrayBuffer());
  let j = null; try { j = JSON.parse(new TextDecoder().decode(buf)); } catch {}
  return { s: res.status, j, buf, res };
}

test("cleanPoster: a JPEG data URL up to 12000 characters, nothing else", () => {
  assert.equal(E.cleanPoster(POSTER), POSTER);
  assert.equal(E.POSTER_MAX, 12000);
  for (const bad of ["data:image/png;base64,AAAA", "javascript:alert(1)", "data:image/jpeg;base64,AA\"><script>", "data:image/jpeg;base64," + "A".repeat(12000), "", null, 42, {}])
    assert.equal(E.cleanPoster(bad), "", String(bad).slice(0, 30));
});

test("the worker's report keeps the edit's poster, and the review list sends it (an edit without one: no poster, as before)", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const job = { id: "jmadeup0001", state: "rendering", song: "touchme", styles: ["movie-dialogue"], n: 1, edits: [], createdAt: new Date(NOW).toISOString() };
  await store.setJSON("jobs/" + job.id + ".json", job);
  const auth = { authorization: "Bearer " + WORKER };
  const r = await call("/api/edits/status", { method: "POST", cookie: false, store, drv, headers: auth,
    body: { job: job.id, edits: [{ name: NAME, file: "fileMAINmadeup01", preview: PREV, poster: POSTER, recipe: { style: "movie-dialogue", song: "touchme" } }] } });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal((await store.get("edit/" + NAME + ".json", { type: "json" })).poster, POSTER);
  const list = await call("/api/edits/review", { store, drv });
  assert.equal(list.s, 200);
  assert.equal(list.j.items[0].poster, POSTER);
  /* a bad one is dropped at the door; an old record without one sends none */
  await call("/api/edits/status", { method: "POST", cookie: false, store, drv, headers: auth,
    body: { job: job.id, edits: [{ name: NAME, file: "fileMAINmadeup01", preview: PREV, poster: "data:image/svg+xml;base64,AAAA", recipe: { style: "movie-dialogue", song: "touchme" } }] } });
  assert.equal((await store.get("edit/" + NAME + ".json", { type: "json" })).poster, undefined);
  const again = await call("/api/edits/review", { store, drv });
  assert.equal("poster" in again.j.items[0], false);
});

test("Safari's 2-byte probe (Range: bytes=0-1) is answered without asking Drive; every other range still streams from Drive", async () => {
  const store = memoryDesk(), drv = fakeDrive();
  const probe = await call("/api/edits/preview/" + PREV, { store, drv, headers: { range: "bytes=0-1" } });
  assert.equal(probe.s, 206);
  assert.equal(probe.res.headers.get("content-range"), "bytes 0-1/1500000");
  assert.equal(probe.res.headers.get("content-length"), "2");
  assert.equal(probe.res.headers.get("accept-ranges"), "bytes");
  assert.equal(probe.res.headers.get("content-type"), "video/mp4");
  assert.deepEqual([...probe.buf], [0, 0], "an MP4's first two bytes: the top of its ftyp box's size");
  assert.deepEqual(drv.streams, []);
  const rest = await call("/api/edits/preview/" + PREV, { store, drv, headers: { range: "bytes=0-1499999" } });
  assert.equal(rest.s, 206);
  assert.deepEqual(drv.streams, [[PREV, 0, 1499999]]);
  const mid = await call("/api/edits/preview/" + PREV, { store, drv, headers: { range: "bytes=1-2" } });
  assert.equal(mid.s, 206);
  assert.deepEqual(drv.streams.at(-1), [PREV, 1, 2], "only 0-1 is the probe");
  /* still only previews in the review list, and still behind the login */
  assert.equal((await call("/api/edits/preview/fileMAINmadeup01", { store, drv, headers: { range: "bytes=0-1" } })).s, 404);
  assert.equal((await call("/api/edits/preview/" + PREV, { store, drv, headers: { range: "bytes=0-1" }, cookie: false })).s, 401);
});

/* ---------- 2. the page ---------- */
function page({ ls = {}, sample = false } = {}) {
  const mem = { ...ls };
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return { P: win.HQEdits, mem };
}
const ITEM = (o = {}) => ({ id: NAME, preview: { id: PREV, size: 1500000 }, recipe: { style: "movie-dialogue", song: "touchme", hook: { text: "a made-up line" }, post: "a made-up post caption #madeup" }, line: "touchme · x", group: "movie", ...o });







