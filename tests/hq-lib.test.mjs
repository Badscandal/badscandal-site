/* /hq stage 1 (11 Nov 2026): the Data health rules (js/hq-lib.js), the install manifest and the
   offline helper (hq-sw.js: never the numbers, never the rest of the site). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const NOW = Date.parse("2026-11-11T12:00:00Z");
const min = 60000;
const spAt = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 16).replace("T", " "); /* São Paulo "YYYY-MM-DD HH:MM" */
const sheetOk = { connected: true, sheetErrors: {}, team: { duties: { total: 6, done: 3 }, live: { ready: true, lastAt: spAt(NOW - 5 * min), feed: [{ bot: "Forge" }] } }, health: { sheetAt: new Date(NOW - 4 * min).toISOString(), fx: { month: "2026-11", rate: 1.1204, days: 8, at: new Date(NOW - 3 * 3600000).toISOString() } } };
const ovOk = { metaKey: { state: "ok", text: "Meta key: reading OK", at: NOW - 12 * min }, lastEventAt: NOW - 2 * min };

test("ago: plain words", () => {
  assert.equal(L.ago(10 * 1000), "just now");
  assert.equal(L.ago(12 * min), "12 min ago");
  assert.equal(L.ago(3 * 3600000), "3 h ago");
  assert.equal(L.ago(72 * 3600000), "3 days ago");
  assert.equal(L.ago(null), "");
});

test("data health: all fine -> four green rows and a green dot", () => {
  const rows = L.healthRows({ sheet: sheetOk, ov: ovOk }, NOW);
  assert.deepEqual(rows.map((r) => [r.label, r.state, r.text]), [
    ["Sheet", "ok", "Read 4 min ago"],
    ["Meta", "ok", "Key reading OK, last read 12 min ago"],
    ["Page counter", "ok", "Last visit 2 min ago"],
    ["Exchange rate", "ok", "1 EUR = 1.1204 USD (average of 8 days) · 3 h ago"],
    ["Bots", "ok", "Last update 5 min ago (Forge) · 3 of 6 duties done"],
  ]);
  assert.equal(L.healthState(rows), "ok");
});

test("data health: problems turn the dot red and say what is wrong", () => {
  const withErr = { ...sheetOk, sheetErrors: { Income: { cells: 1, first: "#REF!", readable: 0 } } };
  let rows = L.healthRows({ sheet: withErr, ov: ovOk }, NOW);
  assert.equal(rows[0].state, "bad"); assert.match(rows[0].text, /^1 tab shows an error \(Income\)/);
  assert.equal(L.healthState(rows), "bad");
  rows = L.healthRows({ sheet: sheetOk, ov: { ...ovOk, metaKey: { state: "expired", text: "The Meta key has expired: make a new one" } } }, NOW);
  assert.deepEqual([rows[1].state, rows[1].text], ["bad", "The Meta key has expired: make a new one"]);
  rows = L.healthRows({ sheet: { ...sheetOk, health: { sheetAt: sheetOk.health.sheetAt, fx: null } }, ov: ovOk }, NOW);
  assert.equal(rows[3].state, "bad"); assert.match(rows[3].text, /EUR estimates are missing/);
  rows = L.healthRows({ sheet: null, sheetProblem: "Not connected (HQ_SHEET_ID missing on Netlify)", ov: ovOk }, NOW);
  assert.deepEqual([rows[0].state, rows[0].text], ["bad", "Not connected (HQ_SHEET_ID missing on Netlify)"]);
});

test("data health: no visits for a while is grey, not red (it may just be quiet); nothing read yet is grey", () => {
  let rows = L.healthRows({ sheet: sheetOk, ov: { ...ovOk, lastEventAt: NOW - 3 * 86400000 } }, NOW);
  assert.deepEqual([rows[2].state, rows[2].text], ["off", "Last visit 3 days ago"]);
  assert.equal(L.healthState(rows), "off");
  rows = L.healthRows({ sheet: { ...sheetOk, team: { live: { ready: false } } }, ov: ovOk }, NOW);
  assert.deepEqual([rows[4].state, rows[4].text], ["off", "No live updates yet: the Updates tab isn't in the sheet"]);
  rows = L.healthRows({ sheet: null, ov: null }, NOW);
  assert.deepEqual(rows.map((r) => r.state), ["off", "off", "off", "off"]);
  assert.equal(L.healthState(rows), "off");
  assert.equal(L.healthRows({ sheet: sheetOk, ov: { ...ovOk, lastEventAt: null } }, NOW)[2].text, "No visits in this range");
});

test("install manifest: name, full screen, own icons (new -v1 files), scope /hq only", () => {
  const m = JSON.parse(readFileSync(new URL("../hq.webmanifest", import.meta.url), "utf8"));
  assert.equal(m.name, "BADSCANDAL HQ"); assert.equal(m.display, "standalone");
  assert.equal(m.scope, "/hq"); assert.match(m.start_url, /^\/hq/);
  for (const i of m.icons) { assert.match(i.src, /^\/assets\/hq-icon-\d+-v1\.png$/); readFileSync(new URL(".." + i.src, import.meta.url)); }
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(page, /<link rel="manifest" href="\/hq\.webmanifest">/);
  assert.match(page, /apple-touch-icon" href="\/assets\/hq-icon-180-v1\.png"/);
});

/* run hq-sw.js in a sandbox and see what its fetch handler does */
function sw() {
  const handlers = {};
  const ctx = { self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} } }, location: { origin: "https://badscandal.com" },
    /* 30 Nov 2026 (speed): the helper reads the cache it opened (cache.match), not caches.match() */
    caches: { open: async () => ({ addAll: async () => {}, put: async () => {}, match: async () => undefined }), keys: async () => [], match: async () => null, delete: async () => true },
    fetch: async () => new Response("ok"), setTimeout: () => 0, clearTimeout: () => {}, Response, URL, Promise };
  ctx.self.location = ctx.location;
  vm.runInNewContext(readFileSync(new URL("../hq-sw.js", import.meta.url), "utf8"), ctx);
  return (url, mode = "no-cors", method = "GET") => { let used = false; handlers.fetch({ request: { url, mode, method }, respondWith: () => { used = true; } }); return used; };
}
test("offline helper: keeps only the /hq page and its scripts; never the numbers, never other sites or pages", () => {
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const v = page.match(/js\/hq\.js\?v=([0-9a-f]+)/)[1];
  const f = sw();
  const u = (path) => "https://badscandal.com" + path + "?v=" + v;
  assert.equal(f("https://badscandal.com/hq", "navigate"), true);
  assert.equal(f("https://badscandal.com/hq?sample=1", "navigate"), true, "sample is the same cached page");
  assert.equal(f(u("/js/hq.js")), true);
  assert.equal(f(u("/js/hq-staff.js")), true, "the staff desk's script opens offline too");
  assert.equal(f(u("/js/hq-app.js")), true, "the app bridge too");
  assert.equal(f(u("/js/hq-cmd.js")), true, "and Search");
  assert.equal(f(u("/js/hq-phone.js")), true, "the phone screen");
  assert.equal(f(u("/js/hq-look.js")), true, "the phone look (18 Nov 2026)");
  assert.equal(f(u("/js/hq-workspaces.js")), true, "the workspace switcher, on the same content hash");
  /* 18 Nov 2026: the cache key is the full url. An older file (no hash, or a different hash) is not served. */
  assert.equal(f("https://badscandal.com/js/hq.js"), false);
  assert.equal(f("https://badscandal.com/js/hq-phone.js"), false);
  assert.equal(f("https://badscandal.com/js/hq-look.js"), false);
  assert.equal(f("https://badscandal.com/js/hq-workspaces.js"), false);
  assert.equal(f(u("/js/hq.js").replace(v, "stale")), false);
  assert.equal(f("https://badscandal.com/api/hq/push/waiting"), false, "what is waiting always comes from the network");
  assert.equal(f("https://badscandal.com/api/staff/board"), false, "the board always comes from the network");
  assert.equal(f("https://badscandal.com/api/staff/message", "cors", "POST"), false, "a message is never answered from a copy");
  assert.equal(f("https://badscandal.com/api/hq/data"), false, "the numbers always come from the network");
  assert.equal(f("https://badscandal.com/api/admin/overview?range=7d"), false);
  assert.equal(f("https://badscandal.com/api/admin/login", "cors", "POST"), false);
  assert.equal(f("https://badscandal.com/js/main.js"), false, "not the rest of the site");
  assert.equal(f("https://fonts.googleapis.com/css2"), false);
  assert.match(readFileSync(new URL("../js/hq-shell.js", import.meta.url), "utf8"), /register\("\/hq-sw\.js", \{ scope: "\/hq" \}\)/);
});

test("hq: a song that is out says Released (in /hq, never on the public song page)", () => {
  assert.deepEqual(L.releaseWords("2026-10-30", "2026-11-11"), { out: true, days: 12, pill: "Released", label: "Released", line: "Fri 30 Oct · 12 days ago" });
  assert.equal(L.releaseWords("2026-11-10", "2026-11-11").line, "Tue 10 Nov · 1 day ago");
  assert.deepEqual([L.releaseWords("2026-11-11", "2026-11-11").pill, L.releaseWords("2026-11-11", "2026-11-11").line], ["Released today", "Wed 11 Nov · today"]);
  assert.deepEqual(L.releaseWords("2026-11-24", "2026-11-11"), { out: false, days: -13, pill: "Out in 13 days", label: "Release day", line: "Tue 24 Nov · in 13 days" });
  assert.equal(L.releaseWords("2026-11-12", "2026-11-11").pill, "Out in 1 day");
  for (const bad of ["", null, "soon", "30/10/2026"]) assert.equal(L.releaseWords(bad, "2026-11-11"), null, "no date: nothing is claimed");
  const song = readFileSync(new URL("../touchme.html", import.meta.url), "utf8");
  assert.ok(!/Released \d|id="rel"/.test(song), "the public song page carries no Released line");
});

/* ---------- the HQ apps (12 Nov 2026): New release on Today, #releases/new, the waiting line, the app bridge ---------- */
/* 29 Nov 2026 (Luke: "merge it and the upcoming section … call the page songs"): the form is on Songs. The apps
   still open #releases/new, so that address works as before; the page's own is #songs/new; both leave #songs. */
test("newReleaseRoute: releases/new or songs/new → open, then hash becomes songs", () => {
  assert.deepEqual(L.newReleaseRoute("#releases/new"), { open: true, replace: "#songs" });
  assert.deepEqual(L.newReleaseRoute("#songs/new"), { open: true, replace: "#songs" });
  /* the quick action used twice in a row: the page put #songs back, so #releases/new is a change again */
  const after = L.newReleaseRoute("#releases/new").replace;
  assert.deepEqual(L.newReleaseRoute(after), { open: false, replace: null });
  assert.deepEqual(L.newReleaseRoute("#releases/new"), { open: true, replace: "#songs" });
  for (const h of ["", "#", "#releases", "#songs", "#today", "#releases/medaseubody", "#songs/medaseubody", "#releases/news", "#songs/news", "#messages/new", "releases/new#x", null, undefined])
    assert.deepEqual(L.newReleaseRoute(h), { open: false, replace: null }, String(h));
  assert.deepEqual(L.newReleaseRoute("#releases/new/"), { open: true, replace: "#songs" });
});

test("waitWords: the waiting line on Today", () => {
  assert.equal(L.waitWords(0), "");
  assert.equal(L.waitWords(1), "1 thing waiting on you");
  assert.equal(L.waitWords(4), "4 things waiting on you");
  assert.equal(L.waitWords(null), "");
  assert.equal(L.waitWords(-2), "");
  assert.equal(L.waitWords("3"), "3 things waiting on you");
});

test("appRegisterBody copies only the five fields", () => {
  const app = { platform: "ios", env: "sandbox", app: "com.badscandal.hq", version: "1.0", tz: "America/Sao_Paulo", secret: "x", extra: { a: 1 } };
  assert.deepEqual(L.appRegisterBody(app, "ab".repeat(32)), { token: "ab".repeat(32), platform: "ios", env: "sandbox", app: "com.badscandal.hq", tz: "America/Sao_Paulo" });
  assert.deepEqual(Object.keys(L.appRegisterBody({ platform: "mac", env: "production", app: "com.badscandal.hq.mac", tz: "Europe/Dublin" }, "cd".repeat(32))), ["token", "platform", "env", "app", "tz"]);
  assert.deepEqual(L.appRegisterBody(null, "ab"), { token: "ab", platform: "", env: "", app: "", tz: "" });
});

test("Today: no New release button (Luke, 12 Nov 2026: it lives in Upcoming); the waiting line stays at the top; #releases/new still opens the form", () => {
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const today = page.slice(page.indexOf('id="today"'), page.indexOf('id="brief"'));
  assert.doesNotMatch(page, /id="newRel"|class="newrel/, "the button is gone from Today");
  assert.match(today, /<a class="waitline" id="waitLine" href="#today" hidden><\/a>/ /* 25 Nov 2026: Messages is gone */, "the waiting line is at the top of Today, before the briefing");
  /* 29 Nov 2026: Upcoming is part of Songs, and the New song button is at the top of Songs */
  const songs = page.slice(page.indexOf('<section class="card view" id="songs">'), page.indexOf('<section class="card view pg" id="pages">'));
  assert.match(songs, /id="relNew"[^>]*>New song</, "Songs has the New song button");
  assert.match(readFileSync(new URL("../js/hq-staff.js", import.meta.url), "utf8"), /window\.addEventListener\("hashchange", routeNew\)/, "the iPhone's hold-menu and the Mac's ⌘N still land on the form");
});

/* 29 Nov 2026 (Luke: "the needs you section should include sections from growth … questions from fans should be
   removed"): this test said Growth and Fans were one page (12 Nov 2026). The page is gone now: its follower cards
   are on Home, Fans has no page, and the old addresses open Home (tests/hq-home-page.test.mjs runs the route). */
test("Growth & Fans is gone (Luke, 29 Nov 2026); #growth and #fans open Home", () => {
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../js/hq-shell.js", import.meta.url), "utf8");
  assert.doesNotMatch(page, /id="fans"|data-tab="fans"|href="#fans"/, "no Fans tab");
  assert.doesNotMatch(page, /id="growth"|data-tab="growth"|href="#growth/, "no Growth & Fans tab");
  for (const id of ["growthList", "growth-fans", "fansSub", "errFans", "fanTable", "errGrowth", "growthMain"]) assert.doesNotMatch(page, new RegExp('id="' + id + '"'), id + " went with the page");
  assert.match(shell, /ALIAS = \{ growth: "today", fans: "today",/, "old #growth and #fans links and bookmarks open Home");
  assert.equal(L.cmdResults(L.cmdIndex({}), "fans").some((x) => /growth|fans/.test(x.href || "")), false, "Search has no Fans to offer");
});
