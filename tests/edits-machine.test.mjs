/* Social Farm › Mac mini (8 Dec 2026, netlify/lib/machine.mjs). The Mac mini sends each start-up (and why), the service
   check after it and the watchdog's restarts with the worker key; Luke's page shows the last word, last start and log.
   What it pins:
   - bad events are dropped without a word, text and names are clipped, at most 50 a call;
   - an id seen before is saved once (a retry after a lost answer);
   - the newest 300 are kept, nothing older than 60 days;
   - events: [] is a heartbeat: last.at moves, nothing is logged;
   - last carries the newest services, disk and boot; online = heard from in the last 20 minutes;
   - the route: 404 without the worker token, 401 with a wrong one, the login cookie can't post, Luke can read, sample;
   - the page: the dot, the start line with its cause, service lights and the events, escaped.
   Every name and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as M from "../netlify/lib/machine.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z");
const MIN = 60 * 1000, DAY = 24 * 3600 * 1000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac", ...o })[k];
const LOGINS = memoryDesk();

async function call(path, { method = "GET", body, cookie = true, headers = {}, env, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => { throw new Error("no network"); }, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const send = (store, events, o = {}) => call("/api/edits/machine/log", { method: "POST", cookie: false, headers: AUTH, store, body: { events }, ...o });
const ev = (o = {}) => ({ id: "e1", at: NOW - MIN, kind: "check", level: "ok", text: "All services answering.", ...o });

test("cleaning: bad events are dropped, text and names clipped, unknown service states left out", () => {
  assert.equal(M.cleanEvent(null, NOW), null);
  assert.equal(M.cleanEvent(ev({ id: "" }), NOW), null);
  assert.equal(M.cleanEvent(ev({ id: 7 }), NOW), null);
  assert.equal(M.cleanEvent(ev({ at: "soon" }), NOW), null);
  assert.equal(M.cleanEvent(ev({ at: NOW + 2 * DAY }), NOW), null, "from the future");
  assert.equal(M.cleanEvent(ev({ kind: "reboot" }), NOW), null);
  assert.equal(M.cleanEvent(ev({ level: "green" }), NOW), null);
  assert.equal(M.cleanEvent(ev({ text: "   " }), NOW), null);
  const e = M.cleanEvent(ev({ id: "x".repeat(60), text: "a\nb" + "c".repeat(400), cause: "power cut".repeat(20), services: { web: "ok", appium: "down", odd: "maybe", ["n".repeat(50)]: "ok" }, disk: "124.66" }), NOW);
  assert.equal(e.id.length, 40);
  assert.equal(e.text.length, 300);
  assert.ok(!/\n/.test(e.text));
  assert.equal(e.cause.length, 80);
  assert.deepEqual(Object.keys(e.services), ["web", "appium", "n".repeat(40)]);
  assert.equal(e.disk, 124.7);
  const many = {}; for (let i = 0; i < 30; i++) many["s" + i] = "ok";
  assert.equal(Object.keys(M.cleanEvent(ev({ services: many }), NOW).services).length, 20);
  assert.equal(M.cleanEvent(ev({ disk: -1 }), NOW).disk, undefined);
});

test("saving: duplicates are skipped, at most 50 a call, newest first", async () => {
  const store = memoryDesk();
  const r = await M.log(store, { events: [ev({ id: "a", at: NOW - 3 * MIN }), ev({ id: "b", at: NOW - MIN }), ev({ id: "a", at: NOW - 2 * MIN }), { junk: true }] }, NOW);
  assert.deepEqual(r, { ok: true, saved: 2 });
  const again = await M.log(store, { events: [ev({ id: "a" }), ev({ id: "b" })] }, NOW);
  assert.equal(again.saved, 0, "a retry is saved once");
  const big = Array.from({ length: 80 }, (_, i) => ev({ id: "m" + i, at: NOW - i * 1000 }));
  assert.equal((await M.log(store, { events: big }, NOW)).saved, 50);
  const v = await M.view(store, NOW);
  assert.equal(v.events.length, 52);
  assert.equal(v.events[0].id, "m0");
  assert.ok(v.events.every((x, i, a) => !i || a[i - 1].at >= x.at));
  assert.equal((await M.log(store, { events: "nope" }, NOW)).saved, 0);
  assert.equal((await M.log(store, null, NOW)).saved, 0);
});

test("keeping: the newest 300, nothing older than 60 days; the page gets at most 100", async () => {
  const store = memoryDesk();
  await M.log(store, { events: [ev({ id: "old", at: NOW - 61 * DAY })] }, NOW);
  assert.equal((await M.view(store, NOW)).events.length, 0, "61 days old is never kept");
  for (let c = 0; c < 7; c++) await M.log(store, { events: Array.from({ length: 50 }, (_, i) => ev({ id: "c" + c + "i" + i, at: NOW - (c * 50 + i) * MIN })) }, NOW);
  const doc = await store.get(M.LOG, { type: "json" });
  assert.equal(doc.events.length, 300);
  assert.equal(doc.events[0].id, "c0i0");
  assert.ok(!doc.events.some((x) => x.id.startsWith("c6")), "the oldest went");
  assert.equal((await M.view(store, NOW)).events.length, 100);
  /* time moves on: events past 60 days fall away from what Luke sees and from the next save */
  const later = NOW + 60 * DAY - 50 * MIN;
  assert.equal((await M.view(store, later)).events.length, 50);
});

test("last: a heartbeat moves the time only; services, disk and the newest boot are kept; online within 20 minutes", async () => {
  const store = memoryDesk();
  assert.deepEqual(await M.view(store, NOW), { events: [], last: null, online: false });
  await M.log(store, { events: [
    ev({ id: "boot1", at: NOW - 10 * MIN, kind: "boot", level: "yellow", text: "Started again after a power cut.", cause: "power cut" }),
    ev({ id: "chk1", at: NOW - 9 * MIN, services: { "farm.web": "ok", "mac-worker": "down" }, disk: 120 }),
  ] }, NOW - 9 * MIN);
  let v = await M.view(store, NOW);
  assert.equal(v.online, true);
  assert.equal(v.last.lastBoot.cause, "power cut");
  assert.deepEqual(v.last.services, { "farm.web": "ok", "mac-worker": "down" });
  assert.equal(v.last.disk, 120);
  assert.equal((await M.log(store, { events: [] }, NOW + 30 * MIN)).saved, 0);
  v = await M.view(store, NOW + 30 * MIN);
  assert.equal(v.last.at, NOW + 30 * MIN);
  assert.equal(v.events.length, 2, "a heartbeat logs nothing");
  assert.deepEqual(v.last.services, { "farm.web": "ok", "mac-worker": "down" }, "kept through a heartbeat");
  assert.equal(v.online, true);
  assert.equal((await M.view(store, NOW + 51 * MIN)).online, false, "21 minutes without a word");
  /* an older boot sent late doesn't replace the newer one */
  await M.log(store, { events: [ev({ id: "boot0", at: NOW - DAY, kind: "boot", level: "ok", text: "Started." })] }, NOW + 31 * MIN);
  assert.equal((await M.view(store, NOW + 31 * MIN)).last.lastBoot.id, "boot1");
});

test("the route: worker key only for posting; 404 without the token, 401 wrong key; Luke reads; sample", async () => {
  const store = memoryDesk();
  assert.equal((await send(store, [ev()], { env: envOf({ EDITS_WORKER_TOKEN: undefined }) })).s, 404);
  assert.equal((await send(store, [ev()], { headers: { authorization: "Bearer wrong-token-000000000000" } })).s, 401);
  assert.equal((await call("/api/edits/machine/log", { method: "POST", store, body: { events: [ev()] } })).s, 401, "the login cookie can't post");
  assert.equal((await call("/api/edits/machine/log", { cookie: false, headers: AUTH, store })).s, 405);
  const ok = await send(store, [ev({ id: "r1" })]);
  assert.equal(ok.s, 200, ok.text);
  assert.deepEqual(ok.j, { ok: true, saved: 1 });
  assert.equal((await call("/api/edits/machine", { cookie: false, store })).s, 401, "no login, no log");
  assert.equal((await call("/api/edits/machine", { cookie: false, headers: AUTH, store })).s, 401, "the worker key can't read Luke's page");
  const v = await call("/api/edits/machine", { store });
  assert.equal(v.s, 200, v.text);
  assert.equal(v.j.events[0].id, "r1");
  assert.equal(v.j.online, true);
  const s = await call("/api/edits/machine?sample=1", { store });
  assert.equal(s.j.sample, true);
  assert.equal(s.j.last.lastBoot.cause, "a power cut");
});

test("the page: the dot, the start line with its cause, service lights and the events, escaped", () => {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, HQWorkspace: { current: () => "farm" }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const ctx = { window: win, document: doc, localStorage: win.localStorage, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const H = win.HQEdits;
  const now = Date.now();
  const html = H.mcHtml(M.sample(now), now);
  assert.match(html, /s-ok">On</);
  assert.match(html, /Last heard 4 min ago/);
  assert.match(html, /Started (\d{1,2} [A-Z][a-z]{2} )?\d\d:\d\d after a power cut/);
  assert.match(html, /fmmcs ok"><i><\/i>MagnetDown/);
  assert.match(html, /lv-yellow/);
  assert.match(html, /farm dashboard stopped answering/);
  const off = H.mcHtml({ events: [{ id: "x", at: now - 3 * 3600000, kind: "note", level: "red", text: "<b>bad</b>" }], last: { at: now - 3 * 3600000, services: { web: "down" } }, online: false }, now);
  assert.match(off, /Not heard from/);
  assert.match(off, /Last heard 3 h ago/);
  assert.match(off, /fmmcs down/);
  assert.ok(!/<b>bad/.test(off), "escaped");
  assert.match(H.mcHtml({ events: [], last: null, online: false }, now), /hasn't sent anything yet/);
  assert.match(H.mcHtml({ error: "Nope" }, now), /Nope/);
});

/* 9 Dec 2026 (Luke saw "needs a look" with every service running): an old red line, already followed by "Back up",
   no longer counts; a service down now, or a red event in the last hour, does */
test("Mac mini: needs a look only for a service down now or a red event in the last hour", () => {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, HQWorkspace: { current: () => "farm" }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const ctx = { window: win, document: doc, localStorage: win.localStorage, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined };
  win.window = win; vm.createContext(ctx); vm.runInContext(src, ctx);
  const H = win.HQEdits, now = Date.now(), ok = { farmlink: "ok", "farm.web": "ok" };
  const st = H.state();
  st.mc = { online: true, last: { at: now, services: ok }, events: [{ id: "a", at: now - 5 * 3600000, level: "red", text: "Not running: farm-link." }, { id: "b", at: now - 4.9 * 3600000, level: "green", text: "Back up: farm-link." }] };
  assert.equal(H.mcCountWords(), " · on");
  st.mc.events.unshift({ id: "c", at: now - 10 * 60000, level: "red", text: "Not running: farm-link." });
  assert.equal(H.mcCountWords(), " · needs a look");
  st.mc = { online: true, last: { at: now, services: { ...ok, farmlink: "down" } }, events: [] };
  assert.equal(H.mcCountWords(), " · needs a look");
});
