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

test("a review card: the poster when there is one (a JPEG data URL only), a Full screen button, the video still waits (preload none)", () => {
  const { P } = page();
  const html = P.reviewCard(ITEM({ poster: POSTER }));
  assert.match(html, new RegExp('<video muted loop playsinline preload="none" data-src="/api/edits/preview/' + PREV + '" data-eid="' + NAME + '" poster="' + POSTER.replace(/[+/]/g, "\\$&") + '">'));
  assert.match(html, new RegExp('<button type="button" class="edfull" data-efull="' + NAME + '" data-efullin="review" aria-label="Full screen">'));
  assert.doesNotMatch(P.reviewCard(ITEM()), /poster=/);
  assert.doesNotMatch(P.reviewCard(ITEM({ poster: "javascript:alert(1)" })), /poster=/);
  assert.doesNotMatch(P.reviewCard(ITEM({ poster: 'data:image/jpeg;base64,AA" onerror="x' })), /onerror/);
  assert.doesNotMatch(P.reviewCard(ITEM({ preview: null })), /edfull/, "no preview, no Full screen");
});

test("Post › Ready: each card with a preview has Full screen too", () => {
  const { P } = page();
  const posts = clone(Sample.samplePosts(NOW));
  posts.items.forEach((x) => { x.preview = true; });
  const html = P.readyHtml(posts);
  const n = [...html.matchAll(/data-efullin="post"/g)].length;
  /* 8 Dec 2026 (intended change): Post's cards load like Review's (muted, looping, a poster, the clip while on screen) */
  assert.ok(n > 0 && n === [...html.matchAll(/<video muted loop playsinline preload="none" data-src="[^"]+\/preview" data-eid="[^"]+" poster="[^"]+\/poster"/g)].length, n + " buttons");
});

test("previews start one at a time: the cards on screen first, top to bottom; the next card below only once they can play on", () => {
  const { P } = page();
  const pick = (vids) => { const r = P.vqPick(vids); return r && typeof r === "object" ? { v: r.v, how: r.how } : r; };
  const V = (vis, src, readyState = 0, preload = "none") => ({ __vis: vis, readyState, preload, error: null, a: { src }, getAttribute(k) { return k === "src" ? this.a.src || null : null; } });
  /* three on screen, none started: the top one */
  let v = [V(true, ""), V(true, ""), V(true, ""), V(false, ""), V(false, "")];
  assert.deepEqual(pick(v), { v: v[0], how: "auto" });
  /* the top one started: the second */
  v[0].a.src = "x"; v[0].preload = "auto"; v[0].readyState = 2;
  assert.equal(pick(v).v, v[1]);
  /* all three started but one can't play on yet: the next card waits */
  for (const x of v.slice(0, 3)) { x.a.src = "x"; x.preload = "auto"; x.readyState = 4; }
  v[2].readyState = 2;
  assert.equal(pick(v), "wait");
  /* all three can play on: the first card below gets its first bytes; nothing further down */
  v[2].readyState = 3;
  assert.deepEqual(pick(v), { v: v[3], how: "metadata" });
  v[3].a.src = "x"; v[3].preload = "metadata";
  assert.equal(pick(v), null);
  /* scrolled: the one that only had its first bytes is now on screen: it goes to a full start */
  v[0].__vis = false; v[3].__vis = true;
  assert.deepEqual(pick(v), { v: v[3], how: "auto" });
  /* nothing on screen (another area, or the list not drawn): nothing starts */
  assert.equal(pick(v.map((x) => ({ ...x, __vis: false }))), null);
});

test("the overlay: TikTok's For You and Instagram's Reels buttons, the group's handle for that app, words only", () => {
  const { P } = page();
  P.state().setup = { pages: [
    { id: "pgretired1", styles: ["movie"], tiktok: "old.madeup", instagram: "old.madeup", retired: true },
    { id: "pgmadeup01", styles: ["movie"], tiktok: "@madeup.page", instagram: "madeup.reels", retired: false },
    { id: "pgmadeup02", styles: ["stock"], tiktok: "", instagram: "madeup.badgirl", retired: false },
  ] };
  const it = P.reelItemOf(ITEM(), "review");
  assert.equal(it.caption, "a made-up post caption #madeup", "the post caption first");
  assert.equal(P.reelItemOf(ITEM({ recipe: { style: "movie-dialogue", song: "touchme", hook: { text: "“a made-up line”" } } }), "review").caption, "a made-up line", "else the on-screen line");
  assert.equal(it.url, "/api/edits/preview/" + PREV);
  const tt = P.reelChrome("tiktok", it);
  for (const w of ["Community", "Following", "For You", "madeup.page", "a made-up post caption #madeup", "Home", "Friends", "Inbox", "Profile", 'class="tt-plus"', 'class="tt-disc"'])
    assert.ok(tt.includes(w), w);
  assert.match(tt, /^<div class="rc rc-tt" aria-hidden="true">/);
  const ig = P.reelChrome("instagram", it);
  for (const w of ["Reels", "Friends", "madeup.reels", "Follow", "data-reelprog", 'class="ig-bar"', 'class="ig-audio"']) assert.ok(ig.includes(w), w);
  assert.equal(P.reelChrome("none", it), "");
  /* no group for that app (Bad girl has no TikTok) or no group at all: a made-up name */
  assert.equal(P.reelHandle("stock", "tiktok"), "yourpage");
  assert.equal(P.reelHandle("stock", "instagram"), "madeup.badgirl");
  assert.equal(P.reelHandle("lines", "instagram"), "yourpage");
  assert.equal(P.reelHandle("", "tiktok"), "yourpage");
  /* nothing in the overlay can be tapped, and no app's logo or file is used */
  assert.doesNotMatch(tt + ig, /<button|<a |<img|href=|https?:/);
  /* words that came from the edit are escaped */
  assert.doesNotMatch(P.reelChrome("tiktok", { ...it, caption: "<b>x</b>" }), /<b>x<\/b>/);
});

test("the counts are made up, plausible and the same for the same edit; the app choice is kept on the phone", () => {
  const { P } = page();
  const a = P.reelCounts("edit-a"), b = P.reelCounts("edit-a");
  assert.deepEqual(a, b);
  assert.ok(a.likes >= 800 && a.likes < 98000 && a.comments >= 40 && a.comments < a.likes);
  assert.equal(P.kfmt(58200), "58.2K");
  assert.equal(P.kfmt(101000), "101K");
  assert.equal(P.kfmt(4470, true), "4,470");
  assert.equal(P.kfmt(720, true), "720");
  assert.equal(P.reelApp(), "tiktok", "TikTok until one is picked");
  assert.equal(page({ ls: { bs_hq_reel_app: "instagram" } }).P.reelApp(), "instagram");
  assert.equal(page({ ls: { bs_hq_reel_app: "none" } }).P.reelApp(), "none");
  assert.equal(page({ ls: { bs_hq_reel_app: "<x>" } }).P.reelApp(), "tiktok");
});

test("the CSS: the app drawing never takes a tap; the controls only while they show; a computer gets the phone-sized frame", () => {
  assert.match(HTML, /\.reel-chrome,\.reel-chrome \*\{pointer-events:none\}/);
  assert.match(HTML, /\.reel-ui\{position:absolute;inset:0;z-index:4;pointer-events:none\}/);
  assert.match(HTML, /\.rui-top,\.rui-bottom,\.rui-play\{opacity:0;transition:opacity \.2s ease;pointer-events:none\}/);
  assert.match(HTML, /\.reel-phone\.ui-on \.rui-top,\.reel-phone\.ui-on \.rui-bottom\{opacity:1;pointer-events:auto\}/);
  assert.match(HTML, /@media \(min-width:700px\)\{\s*\.reel\{[^}]*--sat:47px;--sab:34px\}\s*\.reel-phone\{position:relative;inset:auto;width:390px;height:844px/);
  assert.match(HTML, /\.reel\{position:fixed;inset:0;z-index:2000;[^}]*touch-action:none/);
});

test("Approve in full screen takes two taps and presses the card's own Approve; Reject opens the card's Why? box", () => {
  /* the code path, read: the first tap only arms it ("Tap again to approve", 3.5 s), the second clicks [data-eok] */
  const fn = JS.slice(JS.indexOf("function reelDecide("), JS.indexOf("/* taps and swipes on the full-screen view"));
  assert.match(fn, /if \(R\.arm !== it\.id\) \{ R\.arm = it\.id;[\s\S]*?\}, 3500\); reelDraw\(\); reelUi\(true\); return; \}/);
  assert.match(fn, /querySelector\('#editsBody \[data-eok="' \+ it\.id \+ '"\]'\)/);
  assert.match(fn, /reelClose\(\);\s*var no = document\.querySelector\('#editsBody \[data-eno="' \+ it\.id \+ '"\]'\)/);
  assert.match(JS, /\(R\.arm === it\.id \? "Tap again to approve" : "Approve"\)/);
});
