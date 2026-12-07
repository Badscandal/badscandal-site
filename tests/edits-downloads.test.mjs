/* Social Farm › Make › Downloads (6 Dec 2026, netlify/lib/downloads.mjs). Luke pastes a magnet link in HQ, the doorbell
   rings, MagnetDown on the Mac mini pulls it with the worker key and reports progress. What it pins:
   - only a magnet with a hash (or an http(s) .torrent link) is taken; the same torrent twice while open is a 409;
   - POST downloads rings the doorbell through ctx.after, with an empty body; a failed ring fails nothing;
   - the worker key pulls (and can't add); the login cookie can't pull; waiting -> sent, re-sent until MagnetDown holds it;
   - progress numbers are cleaned; Stop: waiting goes at once, an open one is stopping until MagnetDown drops it;
   - the page's card shows name, bar, %, speeds, peers, seeds, time left and the state.
   Every name, hash and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as D from "../netlify/lib/downloads.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-06T18:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const WAKE = "https://ntfy.sh/madeuptopic_0123456789abcdefABCDEF-xyz";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const HASH = "0123456789abcdef0123456789abcdef01234567";
const MAG = "magnet:?xt=urn:btih:" + HASH + "&dn=Made+Up+Film+1999&tr=udp%3A%2F%2Ftracker.example%3A1337";
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac", EDITS_WAKE_URL: WAKE, ...o })[k];
const LOGINS = memoryDesk();

async function call(path, { method = "GET", body, cookie = true, headers = {}, env, store, fetchImpl, now = NOW, after } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: fetchImpl || (() => { throw new Error("no network"); }), after, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const pull = (store, body = {}, o = {}) => call("/api/edits/downloads/pull", { method: "POST", cookie: false, headers: AUTH, store, body: { app: "magnetdown", v: 1, ...body }, ...o });
const add = (store, link = MAG, o = {}) => call("/api/edits/downloads", { method: "POST", store, body: { link }, ...o });

test("links: a magnet needs a hash; base32 and v2 hashes are read; http(s) .torrent links are taken; the rest is refused in a plain sentence", () => {
  assert.equal(D.checkLink(MAG).hash, HASH);
  assert.equal(D.checkLink(MAG).name, "Made Up Film 1999");
  assert.equal(D.magnetHash("magnet:?xt=urn:btih:AERUKZ4JVPG66AJDIVTYTK6N54ASGRLH"), HASH, "base32 hash");
  assert.equal(D.magnetHash("magnet:?xt=urn:btmh:1220" + "a".repeat(64)), "1220" + "a".repeat(64));
  assert.equal(D.checkLink("https://example.com/files/Made%20Up.torrent").name, "Made Up");
  for (const [bad, words] of [["", /Paste a magnet/], ["magnet:?dn=nothing", /no torrent hash/], ["hello there", /more than one/], ["ftp://x/y", /isn't a magnet/], ["magnet:?xt=urn:btih:" + "a".repeat(9000), /too long/]]) {
    assert.throws(() => D.checkLink(bad), (e) => e.status === 400 && words.test(e.message), JSON.stringify(bad));
  }
});

test("Luke adds a link: it is stored waiting, the doorbell rings with an empty body after the answer, the same torrent twice is a 409", async () => {
  const store = memoryDesk();
  const rings = [], later = [];
  const fetchImpl = async (url, o) => { rings.push({ url, o }); return { ok: true, status: 200 }; };
  const r = await add(store, MAG, { fetchImpl, after: (p) => later.push(p) });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.item.state, "waiting");
  assert.equal(r.j.item.name, "Made Up Film 1999");
  assert.equal(r.j.item.link, undefined, "the page never gets the link back");
  await Promise.all(later);
  assert.equal(rings.length, 1);
  assert.equal(rings[0].url, WAKE);
  assert.equal(rings[0].o.body, "");
  const again = await add(store, MAG.replace("&dn=Made+Up+Film+1999", ""));
  assert.equal(again.s, 409);
  assert.equal(again.j.code, "duplicate");
  /* a failed ring fails nothing */
  const ok = await add(store, "magnet:?xt=urn:btih:" + "b".repeat(40), { fetchImpl: async () => { throw new Error("down"); }, after: (p) => later.push(p) });
  assert.equal(ok.s, 200);
  const list = await call("/api/edits/downloads", { store });
  assert.equal(list.s, 200);
  assert.equal(list.j.items.length, 2);
  assert.equal(list.j.app.online, false, "MagnetDown has never asked");
});

test("only the worker key pulls; the login cookie can't, and the key can't add", async () => {
  const store = memoryDesk();
  assert.equal((await call("/api/edits/downloads/pull", { method: "POST", store, body: {} })).s, 401);
  assert.equal((await call("/api/edits/downloads/pull", { method: "POST", cookie: false, headers: { authorization: "Bearer nope" }, store, body: {} })).s, 401);
  assert.equal((await call("/api/edits/downloads/pull", { method: "POST", cookie: false, headers: AUTH, store, body: {}, env: envOf({ EDITS_WORKER_TOKEN: "" }) })).s, 404);
  assert.equal((await call("/api/edits/downloads/pull", { cookie: false, headers: AUTH, store })).s, 405);
  assert.equal((await call("/api/edits/downloads", { method: "POST", cookie: false, headers: AUTH, store, body: { link: MAG } })).s, 401);
  /* a POST from another site is refused */
  assert.equal((await call("/api/edits/downloads", { method: "POST", store, body: { link: MAG }, headers: { origin: "https://evil.example" } })).s, 403);
});

test("MagnetDown pulls: waiting -> sent and handed out until it holds it; progress is cleaned; the light turns on", async () => {
  const store = memoryDesk();
  const id = (await add(store)).j.item.id;
  const p1 = await pull(store);
  assert.equal(p1.s, 200, p1.text);
  assert.deepEqual(p1.j.add, [{ id, link: MAG, name: "Made Up Film 1999" }]);
  assert.equal(p1.j.pollMs, D.POLL_MS);
  /* it closed before adding it: handed out again */
  assert.equal((await pull(store, { have: [] })).j.add.length, 1);
  const p3 = await pull(store, { have: [id], status: [{ id, state: "downloading", progress: 0.42, down: 8400000, up: -5, peers: 63, seeds: 41, eta: 540, size: 4.2e9, name: "Made Up Film (1999) 1080p", note: "x".repeat(500) }] });
  assert.deepEqual(p3.j.add, []);
  const l = await call("/api/edits/downloads", { store, now: NOW + 1000 });
  const it = l.j.items[0];
  assert.equal(it.state, "downloading");
  assert.equal(it.progress, 0.42);
  assert.equal(it.up, 0, "a negative speed is cleaned to 0");
  assert.equal(it.peers, 63);
  assert.equal(it.eta, 540);
  assert.equal(it.name, "Made Up Film (1999) 1080p");
  assert.ok(it.note.length <= 120);
  assert.equal(l.j.app.online, true);
  assert.equal((await call("/api/edits/downloads", { store, now: NOW + D.ONLINE_MS + 1 })).j.app.online, false, "90 s without a call: closed");
  /* no peers yet */
  await pull(store, { have: [id], status: [{ id, state: "searching", progress: 0 }] });
  assert.equal((await call("/api/edits/downloads", { store })).j.items[0].note, "Searching for peers…");
});

test("Stop: a waiting one simply goes; an open one is stopping until MagnetDown drops it; Clear only takes finished ones", async () => {
  const store = memoryDesk();
  const w = (await add(store, "magnet:?xt=urn:btih:" + "c".repeat(40))).j.item.id;
  const r = await call("/api/edits/downloads/stop", { method: "POST", store, body: { id: w }, after: () => {} });
  assert.equal(r.j.gone, true);
  const id = (await add(store)).j.item.id;
  await pull(store);
  await pull(store, { have: [id], status: [{ id, state: "downloading", progress: 0.1 }] });
  assert.equal((await call("/api/edits/downloads/clear", { method: "POST", store, body: { id } })).s, 409, "an open one can't be cleared");
  const s = await call("/api/edits/downloads/stop", { method: "POST", store, body: { id }, after: () => {} });
  assert.equal(s.j.item.state, "stopping");
  const p = await pull(store, { have: [id], status: [{ id, state: "downloading", progress: 0.11 }] });
  assert.deepEqual(p.j.stop, [id]);
  assert.equal((await call("/api/edits/downloads", { store })).j.items[0].state, "stopping", "a report doesn't undo Stop");
  await pull(store, { have: [], status: [] });
  assert.equal((await call("/api/edits/downloads", { store })).j.items[0].state, "stopped");
  assert.equal((await call("/api/edits/downloads/clear", { method: "POST", store, body: { id } })).j.gone, true);
  assert.equal((await call("/api/edits/downloads", { store })).j.items.length, 0);
  assert.equal((await call("/api/edits/downloads/stop", { method: "POST", store, body: { id } })).s, 404);
});

test("the list keeps at most MAX_ITEMS, dropping the oldest finished ones and never an open one", async () => {
  const store = memoryDesk();
  const items = [];
  for (let i = 0; i < D.MAX_ITEMS; i++) items.push({ id: "dold" + i, link: "magnet:?xt=urn:btih:" + String(i).padStart(40, "0"), hash: String(i).padStart(40, "0"), state: i % 2 ? "done" : "downloading", addedAt: NOW - i });
  await store.setJSON(D.LIST, { items });
  assert.equal((await add(store)).s, 200);
  const l = (await store.get(D.LIST, { type: "json" })).items;
  assert.equal(l.length, D.MAX_ITEMS);
  assert.equal(l.filter((x) => x.state === "downloading").length, D.MAX_ITEMS / 2);
  assert.ok(!l.some((x) => x.id === "dold" + (D.MAX_ITEMS - 1)), "the oldest finished one went");
});

test("sample: GET downloads shows made-up ones, POST saves nothing", async () => {
  const store = memoryDesk();
  const g = await call("/api/edits/downloads?sample=1", { store });
  assert.equal(g.j.sample, true);
  assert.ok(g.j.items.length >= 2);
  const p = await call("/api/edits/downloads?sample=1", { method: "POST", store, body: { link: MAG } });
  assert.equal(p.j.ok, false);
  assert.equal(await store.get(D.LIST), null);
});

test("the page: Make has the Downloads box; a card shows name, bar, %, speeds, peers, seeds, time left and the state", () => {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const listeners = [];
  const doc = { addEventListener: (t, f) => listeners.push(t), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, HQWorkspace: { current: () => "farm" }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const ctx = { window: win, document: doc, localStorage: win.localStorage, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const H = win.HQEdits;
  const now = Date.now();
  const html = H.dlHtml({ app: { online: true, at: now }, items: [
    { id: "d1", name: "Made <b>Up</b> Film", state: "downloading", progress: 0.4237, down: 8400000, up: 310000, peers: 63, seeds: 41, eta: 540, size: 4.2e9, note: "" },
    { id: "d2", name: "", state: "downloading", progress: 0, down: 0, up: 0, peers: 0, seeds: 0, eta: null, size: 0, note: "" },
    { id: "d3", name: "Done one", state: "done", progress: 1, down: 0, up: 0, peers: 0, seeds: 0, eta: null, size: 1e9, note: "" },
  ] });
  assert.match(html, /Paste a magnet link/);
  assert.match(html, /Send to Mac mini/);
  assert.match(html, /MagnetDown open/);
  assert.match(html, /Made &lt;b&gt;Up&lt;\/b&gt; Film/, "the name is escaped");
  assert.match(html, /42\.4%/);
  assert.match(html, /8\.4 MB\/s/);
  assert.match(html, /310 KB\/s/);
  assert.match(html, /63 peers/);
  assert.match(html, /41 seeds/);
  assert.match(html, /9 min left/);
  assert.match(html, /Downloading/);
  assert.match(html, /Searching for peers…/, "no peers says so");
  assert.match(html, /Getting the name…/);
  assert.match(html, /Finished · 1/);
  assert.match(html, /Completed/, "a finished download says Completed (7 Dec 2026: no seeding)");
  assert.match(html, /data-dlclear="d3"/);
  assert.match(html, /data-dlstop="d1"/);
  assert.match(H.dlHtml({ app: { online: false, at: 0 }, items: [] }), /MagnetDown closed[\s\S]*Links wait here/);
  assert.equal(H.dlEta(null), "∞");
  assert.equal(H.dlEta(7500), "2 h 5 min");
  assert.ok(listeners.includes("submit"));
});

test("no seeding (7 Dec 2026): MagnetDown reports done once; HQ shows it completed at 100% with no speeds, and never hands it out again", async () => {
  const store = memoryDesk();
  const id = (await add(store)).j.item.id;
  await pull(store);
  await pull(store, { have: [id], status: [{ id, state: "downloading", progress: 0.9, down: 5e6, up: 2e5, peers: 30, seeds: 20, eta: 30, size: 1e9 }] });
  await pull(store, { have: [id], status: [{ id, state: "done", progress: 1, down: 0, up: 0, peers: 9, seeds: 0, size: 1e9, name: "Made Up Film" }] });
  const it = (await call("/api/edits/downloads", { store })).j.items[0];
  assert.equal(it.state, "done");
  assert.equal(it.progress, 1);
  assert.equal(it.up, 0);
  assert.equal(it.peers, 0);
  /* MagnetDown stops reporting it (and may stop listing it): nothing is handed out, the line stays completed */
  const p = await pull(store, { have: [], status: [] });
  assert.deepEqual(p.j.add, []);
  assert.deepEqual(p.j.stop, []);
  assert.equal((await call("/api/edits/downloads", { store })).j.items[0].state, "done");
  assert.equal((await call("/api/edits/downloads/clear", { method: "POST", store, body: { id } })).j.gone, true);
});
