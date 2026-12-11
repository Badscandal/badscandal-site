/* Her photos & videos added from Make (11 Dec 2026, Luke: "also give me an option to add our own photos to her photos &
   videos section in the make section because lilian has 10 videos and 20 photos she wants to add build that now").
   netlify/lib/hjstore.mjs: Luke's or Lilian's login uploads in pieces; the poll hands the ready ones to the Mac mini,
   which reads the pieces and acks (HQ deletes its copy); Remove queues a move to the Store's Removed folder.
   Every name, id and byte here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import * as HS from "../netlify/lib/hjstore.mjs";
import * as E from "../netlify/lib/edits.mjs";
import { CHUNK_BYTES } from "../netlify/lib/posts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import * as People from "../netlify/lib/people.mjs";

const NOW = Date.parse("2026-12-11T15:00:00Z");
const H = 3600000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
const LOGINS = memoryDesk();
async function person(name, email) {
  const { person: p } = await People.addPerson(LOGINS, NOW - H, { name, email, role: "admin" });
  const { token } = await People.newLink(LOGINS, NOW - H, { id: p.id });
  return People.setPassword(LOGINS, NOW - H, { token, password: "a made up password 1" });
}
const LILIAN = await person("Lilian", "lilian@example.com");
const OTHER = await person("Madeup Helper", "helper@example.com");
const sha = (b) => createHash("sha256").update(b).digest("hex");

async function call(path, { method = "GET", body, raw, cookie = true, as = null, worker = false, store, headers = {}, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie && !worker) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now, as ? { id: as.id, pv: as.pv } : null));
  if (worker) h.authorization = "Bearer " + WORKER;
  if (!worker && method === "POST") h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: raw != null ? raw : body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => Promise.resolve(new Response("{}")), stats: () => memoryDesk() });
  const buf = new Uint8Array(await res.arrayBuffer());
  let j = null; try { j = JSON.parse(Buffer.from(buf).toString()); } catch {}
  return { s: res.status, j, buf };
}
const api = (p) => "/api/edits/" + p;

/* upload one made-up file through the routes, as the page does */
async function upload(store, name, bytes, as = null) {
  const b = await call(api("hjstore/begin"), { method: "POST", body: { name, size: bytes.length }, store, as });
  assert.equal(b.s, 200, JSON.stringify(b.j));
  for (let i = 0; i < b.j.chunks; i++) {
    const piece = bytes.subarray(i * b.j.chunk, Math.min(bytes.length, (i + 1) * b.j.chunk));
    const c = await call(api("hjstore/chunk?id=" + b.j.id + "&i=" + i), { method: "POST", raw: piece, headers: { "x-chunk-sha256": sha(piece) }, store, as });
    assert.equal(c.s, 200, JSON.stringify(c.j));
  }
  const f = await call(api("hjstore/finish"), { method: "POST", body: { id: b.j.id }, store, as });
  assert.equal(f.s, 200, JSON.stringify(f.j));
  return b.j;
}

test("cleanName keeps a plain name and its ending, refuses what the store can't take", () => {
  assert.equal(HS.cleanName("IMG_0042.HEIC"), "IMG_0042.heic");
  assert.equal(HS.cleanName("C:\\fakepath\\Praia à noite!!.MOV"), "Praia a noite.mov");
  assert.equal(HS.cleanName("../../x.jpg"), "x.jpg");
  assert.equal(HS.cleanName(".mp4"), "upload.mp4");
  assert.equal(HS.cleanName("notes.txt"), null);
  assert.equal(HS.cleanName("gif.gif"), null);
  assert.equal(HS.cleanName("<b>.png"), "b.png");
});

test("Luke and Lilian may add; another login, the sample and a foreign origin may not", async () => {
  const store = memoryDesk();
  const luke = await call(api("hjstore/begin"), { method: "POST", body: { name: "a.jpg", size: 10 }, store });
  assert.equal(luke.s, 200); assert.equal(luke.j.chunks, 1); assert.equal(luke.j.chunk, CHUNK_BYTES);
  const lil = await call(api("hjstore/begin"), { method: "POST", body: { name: "b.mov", size: 10 }, store, as: LILIAN });
  assert.equal(lil.s, 200);
  const no = await call(api("hjstore/begin"), { method: "POST", body: { name: "c.jpg", size: 10 }, store, as: OTHER });
  assert.equal(no.s, 403); assert.match(no.j.error, /Only Luke or Lilian/);
  const list = await call(api("hjstore"), { store, as: OTHER });
  assert.equal(list.s, 403);
  const sample = await call(api("hjstore/begin?sample=1"), { method: "POST", body: { name: "c.jpg", size: 10 }, store });
  assert.equal(sample.j.sample, true);
  assert.deepEqual((await call(api("hjstore?sample=1"), { store })).j, { sample: true, items: [], removing: [] });
  const req = new Request(ORIGIN + api("hjstore/begin"), { method: "POST", headers: { cookie: "__Host-bs_admin=" + (await makeSession(ADMIN, NOW)), origin: "https://example.com" }, body: "{}" });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => NOW });
  assert.equal(res.status, 403);
  assert.equal((await store.list({ prefix: "hjup/" })).blobs.length, 2);
});

test("begin refuses a wrong type, an empty or too big file", async () => {
  const store = memoryDesk();
  const t = await call(api("hjstore/begin"), { method: "POST", body: { name: "a.txt", size: 10 }, store });
  assert.equal(t.s, 400); assert.match(t.j.error, /JPG, PNG, HEIC, WEBP, MP4 or MOV/);
  assert.equal((await call(api("hjstore/begin"), { method: "POST", body: { name: "a.jpg", size: 0 }, store })).s, 400);
  const big = await call(api("hjstore/begin"), { method: "POST", body: { name: "a.mov", size: HS.HS_MAX + 1 }, store });
  assert.equal(big.s, 400); assert.match(big.j.error, /too big: up to 600 MB/);
});

test("a two-piece video: pieces checked, finish waits for every piece, the poll lists it, the Mac reads and acks it, HQ deletes its copy", async () => {
  const store = memoryDesk();
  const bytes = new Uint8Array(CHUNK_BYTES + 1234).map((_, i) => i % 251);
  const b = await call(api("hjstore/begin"), { method: "POST", body: { name: "Made up clip.MOV", size: bytes.length }, store, as: LILIAN });
  assert.equal(b.j.chunks, 2);
  const id = b.j.id;
  /* a damaged piece, a wrong size, an unknown id */
  const p0 = bytes.subarray(0, CHUNK_BYTES);
  assert.equal((await call(api("hjstore/chunk?id=" + id + "&i=0"), { method: "POST", raw: p0, headers: { "x-chunk-sha256": "0".repeat(64) }, store, as: LILIAN })).s, 400);
  assert.equal((await call(api("hjstore/chunk?id=" + id + "&i=1"), { method: "POST", raw: p0.subarray(0, 10), store, as: LILIAN })).s, 400);
  assert.equal((await call(api("hjstore/chunk?id=hsnothere000&i=0"), { method: "POST", raw: p0, store, as: LILIAN })).s, 404);
  assert.equal((await call(api("hjstore/chunk?id=" + id + "&i=0"), { method: "POST", raw: p0, headers: { "x-chunk-sha256": sha(p0) }, store, as: LILIAN })).s, 200);
  const early = await call(api("hjstore/finish"), { method: "POST", body: { id }, store, as: LILIAN });
  assert.equal(early.s, 409); assert.match(early.j.error, /1 piece is still missing/);
  /* not listed for the Mac while uploading */
  let poll = await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: true }, store });
  assert.deepEqual(poll.j.hjStore, { uploads: [], removes: [] });
  const p1 = bytes.subarray(CHUNK_BYTES);
  assert.equal((await call(api("hjstore/chunk?id=" + id + "&i=1"), { method: "POST", raw: p1, headers: { "x-chunk-sha256": sha(p1) }, store, as: LILIAN })).s, 200);
  const fin = await call(api("hjstore/finish"), { method: "POST", body: { id }, store, as: LILIAN });
  assert.equal(fin.s, 200); assert.equal(fin.j.name, "Made up clip.mov");
  const list = await call(api("hjstore"), { store, as: LILIAN });
  assert.deepEqual(list.j.items.map((x) => [x.name, x.state, x.kind, x.by]), [["Made up clip.mov", "ready", "video", "Lilian"]]);
  poll = await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: true }, store });
  assert.deepEqual(poll.j.hjStore.uploads, [{ id, name: "Made up clip.mov", size: bytes.length, kind: "video", chunks: 2, chunk: CHUNK_BYTES }]);
  /* the parts need the worker key */
  assert.equal((await call(api("hjstore/part?id=" + id + "&i=0"), { store })).s, 401);
  const got = [];
  for (let i = 0; i < 2; i++) {
    const r = await call(api("hjstore/part?id=" + id + "&i=" + i), { worker: true, store });
    assert.equal(r.s, 200); got.push(r.buf);
  }
  assert.equal(sha(Buffer.concat(got)), sha(bytes));
  assert.equal((await call(api("hjstore/part?id=" + id + "&i=2"), { worker: true, store })).s, 404);
  const ack = await call(api("hjstore/ack"), { method: "POST", worker: true, body: { id, ok: true }, store });
  assert.equal(ack.s, 200);
  assert.equal((await store.list({ prefix: "hjup/" })).blobs.length, 0);
  assert.equal((await store.list({ prefix: "hjpart/" })).blobs.length, 0);
  /* a second ack is harmless */
  assert.deepEqual((await call(api("hjstore/ack"), { method: "POST", worker: true, body: { id, ok: true }, store })).j, { ok: true, gone: true });
});

test("a failed add is shown with the Mac's reason (paths hidden), the copy is dropped; one bad file never blocks the others", async () => {
  const store = memoryDesk();
  const a = await upload(store, "one.heic", new Uint8Array(20).fill(1));
  const b = await upload(store, "two.jpg", new Uint8Array(30).fill(2), LILIAN);
  const poll = await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: true }, store });
  assert.deepEqual(poll.j.hjStore.uploads.map((x) => x.name), ["one.heic", "two.jpg"]);
  await call(api("hjstore/ack"), { method: "POST", worker: true, body: { id: a.id, ok: false, error: "sips could not convert /Users/madeup/x.heic" }, store });
  await call(api("hjstore/ack"), { method: "POST", worker: true, body: { id: b.id, ok: true }, store });
  const list = await call(api("hjstore"), { store });
  assert.deepEqual(list.j.items.map((x) => [x.name, x.state, x.error]), [["one.heic", "failed", "sips could not convert …"]]);
  assert.equal((await store.list({ prefix: "hjpart/" })).blobs.length, 0);
  const poll2 = await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: true }, store });
  assert.deepEqual(poll2.j.hjStore.uploads, []);
  /* shown 3 days, then gone; an unfinished upload goes after 12 hours */
  await call(api("hjstore/begin"), { method: "POST", body: { name: "half.mp4", size: 10 }, store });
  const later = await call(api("hjstore"), { store, now: NOW + 4 * 86400000 });
  assert.deepEqual(later.j.items, []);
  assert.equal((await store.list({ prefix: "hjup/" })).blobs.length, 0);
});

test("remove: queued once, handed to the Mac in the poll, cleared by its ack", async () => {
  const store = memoryDesk();
  assert.equal((await call(api("hjstore/remove"), { method: "POST", body: { media: "photo-1" }, store })).s, 400);
  assert.equal((await call(api("hjstore/remove"), { method: "POST", body: { media: "hj-made-up-one" }, store, as: LILIAN })).s, 200);
  await call(api("hjstore/remove"), { method: "POST", body: { media: "hj-made-up-one" }, store });
  assert.deepEqual((await call(api("hjstore"), { store })).j.removing, ["hj-made-up-one"]);
  const poll = await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: true }, store });
  assert.deepEqual(poll.j.hjStore.removes, ["hj-made-up-one"]);
  await call(api("hjstore/ack"), { method: "POST", worker: true, body: { remove: "hj-made-up-one", ok: true }, store });
  assert.deepEqual((await call(api("hjstore"), { store })).j.removing, []);
});

test("poll: up to 120 items; a row sent without its thumb keeps the one HQ had while its sig is the same", async () => {
  const store = memoryDesk();
  const T = "data:image/jpeg;base64,/9j/MADEUP";
  const rows = Array.from({ length: 130 }, (_, i) => ({ id: "hj-m" + i, label: "M" + i, kind: "photo", thumb: T + i, sig: "0a1b2c3d" + String(i).padStart(4, "0") }));
  await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: false, hjMedia: rows }, store });
  let kept = (await store.get(E.BEAT, { type: "json" })).hjMedia;
  assert.equal(kept.length, 120);
  const next = rows.slice(0, 3).map((r, i) => ({ ...r, thumb: undefined, sig: i === 2 ? "ffffffff0002" : r.sig }));
  await call(api("poll"), { method: "POST", worker: true, body: { worker: "mac-mini", v: 3, free: false, hjMedia: next }, store });
  kept = (await store.get(E.BEAT, { type: "json" })).hjMedia;
  assert.deepEqual(kept.map((x) => x.thumb || ""), [T + 0, T + 1, ""]);
});

/* the page: the button only for Luke or Lilian, files sent one after the other, a failure listed by name */
function page(meName) {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const sent = [];
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, setAttribute() {}, getAttribute() { return null; }, hasAttribute() { return false; }, appendChild() {}, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {}, closest() { return null; } });
  const win = {
    HQ: { me: meName === null ? null : { name: meName, owner: meName === "Luke" }, /* 11 Dec 2026 (hs-fixes): null = not known yet */ postJSON: (path, body) => { sent.push(["post", path, body]); return Promise.resolve(path.indexOf("begin") >= 0 ? (body.name === "bad.jpg" ? { s: 400, j: { error: "made-up refusal" } } : { s: 200, j: { ok: true, id: "hsmadeup0001", chunk: 4, chunks: Math.ceil(body.size / 4) } }) : { s: 200, j: { ok: true } }); },
      getJSON: (path) => { sent.push(["get", path]); return Promise.resolve({ s: 200, j: { items: [], removing: [] } }); } },
    location: { search: "", hash: "", pathname: "/hq" }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout, clearTimeout, requestAnimationFrame: (f) => setTimeout(f, 0),
  };
  const doc = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: el, body: el(), head: el(), documentElement: el() };
  const ctx = { window: win, document: doc, navigator: { userAgent: "made-up" }, console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    localStorage: win.localStorage, parseInt, isNaN, String, Number, Object, Array, Promise, URL, crypto: globalThis.crypto, TextEncoder, Uint8Array, ArrayBuffer, Math, Date, JSON,
    fetch: (u, o) => { sent.push(["chunk", u, o.body.byteLength]); return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) }); } };
  ctx.self = ctx.window; win.document = doc; win.fetch = ctx.fetch;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { X: win.HQEdits, sent };
}
const fakeFile = (name, size) => ({ name, size, slice: (a, b) => ({ arrayBuffer: () => Promise.resolve(new Uint8Array(Math.max(0, Math.min(size, b) - a)).buffer) }) });

test("page: the Add photos & videos button shows for Luke and Lilian only", () => {
  const m = { hj: { cur: null, pick: "random" } };
  assert.match(page("Luke").X.hsHtml(m), /Add photos &amp; videos/);
  /* 11 Dec 2026 (hs-fixes): the file input moved out of Make (it is made once on the page); the label points at it */
  assert.match(page("Lilian").X.hsHtml(m), /<button type="button" class="copybtn edwide hsbtn" data-hspick="1">/); /* 11 Dec 2026: a real button opens the picker itself (Lilian: nothing happened) */
  assert.equal(page("Madeup Helper").X.hsHtml(m), "");
});

/* 11 Dec 2026 (hs-fixes). Luke: "make fixes to it it's buggy and doesnt show up if we have above 1 selected, and it takes
   time for the option to drop in to open, we need it working well also the text is off center". */
test("page: the button shows before the login is known (the server refuses anyone else), and the file input is not drawn inside Make", () => {
  const html = page(null).X.hsHtml({ hj: { cur: null, pick: "random" } });
  assert.match(html, /Add photos &amp; videos/);
  assert.match(html, /data-hspick="1"/);
  assert.doesNotMatch(html, /type="file"/, "the input lives once on the page, outside Make (a redraw while the picker was open lost the files)");
  assert.doesNotMatch(html, / dis"|aria-disabled/, "no waiting state: the picker opens on the first tap");
});
test("page: Make draws Add to her store in every mode: Random, One, Rotate with several ticked, any kind, any How many, an empty store", async () => {
  const ov = (await call(api("overview") + "?sample=1", { store: memoryDesk() })).j;
  const ids = (ov.worker.hjMedia || []).map((x) => x.id);
  assert.ok(ids.length >= 3);
  const modes = [];
  for (const kind of ["photo", "video", "any"]) for (const pick of ["random", "one", "rotate"]) for (const n of [1, 10]) modes.push({ group: "stock", fpSrc: "her", hjKind: kind, hjPick: pick, hjSet: ids.slice(0, 3), hjOne: ids[0], n });
  for (const who of ["Luke", "Lilian", null]) {
    const { X } = page(who);
    for (const mk of modes) {
      const html = X.makeHtml(ov, JSON.parse(JSON.stringify(mk)));
      assert.match(html, /data-mksec="hjwhich"/, JSON.stringify(mk));
      assert.match(html, /data-mksec="hsadd"[\s\S]*Add photos &amp; videos/, who + " " + JSON.stringify(mk));
      assert.ok(html.indexOf('data-mksec="hsadd"') > html.indexOf('data-mksec="hjwhich"'), "under Which ones");
    }
    const empty = X.makeHtml({ ...ov, worker: { ...ov.worker, hjMedia: [] } }, { group: "stock", fpSrc: "her" });
    assert.match(empty, /hasn&#39;t listed her photos yet|hasn't listed her photos yet/);
    assert.match(empty, /Add photos &amp; videos/, "an empty store is exactly when it's needed");
  }
  assert.doesNotMatch(page("Madeup Helper").X.makeHtml(ov, { group: "stock", fpSrc: "her" }), /data-mksec="hsadd"/);
});
test("page: the button's label is centred (Make's label rule made it a left-aligned block)", () => {
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(css, /#workspace \.edmake \.hsbtn\{display:flex;align-items:center;justify-content:center;text-align:center;[^}]*min-height:48px/);
  assert.match(css, /#workspace \.edmake \.hsnote\{text-align:center/);
});

test("page: several files go one after the other in pieces; a wrong type and a refused one are named, the rest still go", async () => {
  const { X, sent } = page("Lilian");
  await X.hsSend([fakeFile("one.jpg", 10), fakeFile("notes.txt", 5), fakeFile("bad.jpg", 4), fakeFile("two.MOV", 3)]);
  const begins = sent.filter((x) => x[0] === "post" && /begin/.test(x[1])).map((x) => x[2].name);
  assert.deepEqual(begins, ["one.jpg", "bad.jpg", "two.MOV"]);
  assert.deepEqual(sent.filter((x) => x[0] === "chunk").map((x) => x[2]), [4, 4, 2, 3]);
  assert.equal(sent.filter((x) => x[0] === "post" && /finish/.test(x[1])).length, 2);
  const box = X.hsBoxHtml();
  assert.match(box, /2 files didn&#39;t upload: notes\.txt, bad\.jpg/);
  assert.match(box, /made-up refusal/);
  assert.match(box, /✓ 2 files added/);
});

/* 11 Dec 2026 (Luke: "when lilians presses add photos and videos it doesnt work nothing happens"; "shes using the desktop
   app"): the button opens the picker itself in a capture-phase click handler, the input can be touched, and a login
   called "Lilian <surname>" may add */
test("the button opens the file picker itself, before anything can redraw Make", () => {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(src, /document\.addEventListener\("click", hsOpen, true\);/);
  assert.match(src, /function hsOpen\(ev\) \{[\s\S]*?el\.click\(\);/);
  assert.doesNotMatch(src, /pointer-events:none"; *\n? *document\.body\.appendChild/);
  assert.equal(HS.mayAdd({ name: "Lilian Power" }), true);
  assert.equal(HS.mayAdd({ name: "Lily" }), false);
});
