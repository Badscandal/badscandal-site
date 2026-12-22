/* HQ Home: a cleared notification is cleared on every device (30 Nov 2026).
   Luke: "if i delete notifications on my mac or on my phone it should sync across all devices".

   A notification that came from the desk (a message, a sign-in, a red account) was already cleared ON the desk
   (/api/staff/resolve, or /api/staff/need { choice: "clear" }), so it was gone everywhere. The page's OWN alerts
   (HQLib.attention: the cap, a late step, a sheet error, a quiet bot, the Meta key, an ad with no taps) were
   cleared only in one device's localStorage (bs_hq_cleared). Now:
     1. the desk takes a mark for them too: { key: "x:<alert key>", choice: "clear", print } (Luke only, nobody is
        told, kept 30 days), and "forget" takes it off again;
     2. every board hands them back as needs.cleared = { "x:<key>": print };
     3. Home leaves an alert out when its print is the one kept on this device OR the one on the desk, posts each
        ✕ to the desk, posts the clears a device made before this (or offline) once, and forgets a clear the desk
        let go.
   The page tests run the real js/hq-phone.js in a small made-up page whose "desk" is the real server rule
   (S.markNeedDone on an in-memory desk), so two "devices" here are two pages sharing one desk.
   Every name, number and key is made up: the repo is public. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import vm from "node:vm";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "made up horse", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response("{}", { status: 500 }); /* nothing here reaches the network */

await import("../js/hq-lib.js");
await import("../js/hq-chart.js");
await import("../js/hq-growth.js");
await import("../js/hq-look.js");
const L = globalThis.HQLib, V = globalThis.HQLook;
const S = await import("../netlify/lib/staff.mjs");
const { memoryDesk } = await import("../netlify/lib/staff-sample.mjs");
const { needsCount } = await import("../netlify/lib/action-cards.mjs");
const { needsDesk } = await import("../netlify/lib/needs.mjs");
const { pushApi } = await import("../netlify/lib/push-api.mjs");
const { makeSession, sessionCookie } = await import("../netlify/lib/session.mjs");
const { default: staffFn } = await import("../netlify/functions/staff.mjs");

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PHONE = read("js/hq-phone.js"), HQJS = read("js/hq.js"), STAFFJS = read("js/hq-staff.js");
const R = S.DEFAULT_ROSTER;
const NOW = Date.parse("2026-11-30T15:00:00Z"), TODAY = S.spDay(NOW), DAY = 86400000;
const KEY_TEXT = "The Meta key has expired: make a new one", KEY_PRINT = L.notePrint(KEY_TEXT);
const marksOf = async (d) => ((await d.get(S.NEED_DONE_KEY, { type: "json" })) || { marks: {} }).marks;
const boardNeeds = async (d, now = NOW) => needsCount(await needsDesk(d, now, { report: null }), S.spDay(now), now);
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

/* ---------- the server ---------- */

test("the ✕ on one of the page's own alerts is a mark on the desk, with its print; nobody is told", async () => {
  const d = memoryDesk();
  assert.deepEqual((await boardNeeds(d)).cleared, {}, "nothing cleared yet");
  const r = await S.markNeedDone(d, NOW, R, { by: "Luke", key: "x:key", choice: "clear", print: KEY_PRINT, text: "Cleared" });
  assert.deepEqual(r, { ok: true, key: "x:key", done: true, cleared: true, message: null });
  assert.deepEqual((await marksOf(d))["x:key"], { at: new Date(NOW).toISOString(), by: "Luke", choice: "clear", print: KEY_PRINT });
  assert.equal((await S.listMessages(d, NOW)).length, 0, "no message to any bot, to all or to Luke");
  /* the board hands it back, and it is in no count */
  const n = await boardNeeds(d);
  assert.deepEqual(n.cleared, { "x:key": KEY_PRINT });
  assert.deepEqual([n.total, n.questions, n.notes, n.items.length], [0, 0, 0, 0]);
  /* an alert's key is kept exactly as the page has it (a song, a step, an ad name with spaces and signs) */
  const odd = "x:late:Paper Moon:Spotify pitch sent";
  await S.markNeedDone(d, NOW + 1000, R, { by: "Luke", key: odd, choice: "CLEAR", print: "1abc9z" });
  assert.deepEqual((await boardNeeds(d)).cleared, { "x:key": KEY_PRINT, [odd]: "1abc9z" });
  /* clearing the same alert again with new words keeps ONE mark, the newest print */
  await S.markNeedDone(d, NOW + 2000, R, { by: "Luke", key: "x:key", choice: "clear", print: "zz9" });
  assert.equal((await boardNeeds(d)).cleared["x:key"], "zz9");
  /* the marks of the desk's own notifications are not alerts, and are not handed back as cleared */
  await S.markNeedDone(d, NOW + 3000, R, { by: "Luke", key: "a:instagram", choice: "clear" });
  assert.deepEqual(Object.keys((await boardNeeds(d)).cleared).sort(), [odd, "x:key"].sort());
  assert.equal((await S.listMessages(d, NOW + 4000)).length, 0);
});

test("only Luke, only clear or forget, a print is needed, and an odd key is refused: nothing is saved", async () => {
  const d = memoryDesk();
  const ask = (a) => S.markNeedDone(d, NOW, R, { by: "Luke", key: "x:key", choice: "clear", print: KEY_PRINT, ...a });
  await assert.rejects(ask({ by: "Nova" }), /Only Luke/);
  await assert.rejects(ask({ by: "Claude" }), /Only Luke/);
  for (const choice of ["done", "yes", "no", "reply", "", undefined]) await assert.rejects(ask({ choice, to: "Nova", text: "Done: something" }), /can only be cleared/, String(choice));
  for (const print of [undefined, "", "   ", "has space", "x".repeat(17), 12345, { a: 1 }, "a\nb"]) await assert.rejects(ask({ print }), /print must be/, JSON.stringify(print));
  for (const key of ["x:", "x:" + "k".repeat(239), "x:bad\nkey", "x:tab\tkey"]) await assert.rejects(ask({ key }), /key must be the alert's key/, JSON.stringify(key));
  /* a key that is not an alert's still goes by the old rules */
  await assert.rejects(ask({ key: "y:key" }), /key must be the item's key/);
  await assert.rejects(ask({ key: ["x:key"] }), /key must be/);
  assert.deepEqual(await marksOf(d), {}, "nothing was saved by any of them");
  assert.equal((await S.listMessages(d, NOW)).length, 0);
});

test("forget takes the mark off only while it still holds that print; marks last 30 days; the newest 200 alerts are kept", async () => {
  const d = memoryDesk();
  await S.markNeedDone(d, NOW, R, { by: "Luke", key: "x:key", choice: "clear", print: KEY_PRINT });
  /* another device cleared newer words meanwhile: an old print does not take that away */
  assert.deepEqual(await S.markNeedDone(d, NOW + 1000, R, { by: "Luke", key: "x:key", choice: "forget", print: "other1" }), { ok: true, key: "x:key", done: false, cleared: false, forgotten: false, message: null });
  assert.deepEqual((await boardNeeds(d)).cleared, { "x:key": KEY_PRINT });
  await assert.rejects(S.markNeedDone(d, NOW + 1000, R, { by: "Nova", key: "x:key", choice: "forget", print: KEY_PRINT }), /Only Luke/);
  assert.equal((await S.markNeedDone(d, NOW + 2000, R, { by: "Luke", key: "x:key", choice: "forget", print: KEY_PRINT })).forgotten, true);
  assert.deepEqual((await boardNeeds(d)).cleared, {});
  assert.equal((await S.markNeedDone(d, NOW + 3000, R, { by: "Luke", key: "x:key", choice: "forget", print: KEY_PRINT })).forgotten, false, "already gone: fine");
  assert.equal((await S.listMessages(d, NOW + 4000)).length, 0);
  /* 30 days, like the other marks: handed back until then, swept by the next write after */
  await S.markNeedDone(d, NOW, R, { by: "Luke", key: "x:cap", choice: "clear", print: "p1" });
  assert.deepEqual((await boardNeeds(d, NOW + 29 * DAY)).cleared, { "x:cap": "p1" });
  assert.deepEqual((await boardNeeds(d, NOW + 31 * DAY)).cleared, {});
  await S.markNeedDone(d, NOW + 31 * DAY, R, { by: "Luke", key: "x:quiet:Steve", choice: "clear", print: "p2" });
  assert.deepEqual(Object.keys(await marksOf(d)), ["x:quiet:Steve"]);
  /* a page gone wrong cannot fill the desk: the newest ALERT_MARKS_MAX alert marks stay, other marks untouched */
  const many = memoryDesk(), marks = { "a:instagram": { at: new Date(NOW).toISOString(), by: "Luke", choice: "clear" } };
  for (let i = 0; i < S.ALERT_MARKS_MAX + 5; i++) marks["x:ad:made-up " + i] = { at: new Date(NOW + i * 1000).toISOString(), by: "Luke", choice: "clear", print: "p" + i };
  await many.setJSON(S.NEED_DONE_KEY, { marks });
  await S.markNeedDone(many, NOW + DAY, R, { by: "Luke", key: "x:key", choice: "clear", print: KEY_PRINT });
  const kept = await marksOf(many), alerts = Object.keys(kept).filter((k) => k.startsWith("x:"));
  assert.equal(alerts.length, S.ALERT_MARKS_MAX);
  assert.ok(kept["x:key"] && kept["a:instagram"]);
  assert.equal("x:ad:made-up 0" in kept, false, "the oldest went");
  assert.equal("x:ad:made-up " + (S.ALERT_MARKS_MAX + 4) in kept, true);
  /* a stored mark that is not a clear with a print is never handed to the page */
  assert.deepEqual(S.clearedAlerts({ needsDone: { marks: { "x:a": { at: new Date(NOW).toISOString(), choice: "done", print: "p" }, "x:b": { at: new Date(NOW).toISOString(), choice: "clear" }, "x:c": null, "x:d": { choice: "clear", print: "p" }, "x:e": { at: new Date(NOW).toISOString(), choice: "clear", print: "ok1" } } } }, NOW), { "x:e": "ok1" });
  assert.deepEqual(S.clearedAlerts(null, NOW), {});
});

test("the real route: Luke's ✕ lands on the next board as needs.cleared; the bots, Claude and the sample change nothing", async () => {
  const ORIGIN = "https://badscandal.com", ctx = { ip: "203.0.113.5", deploy: { context: "production" } };
  const cookie = sessionCookie(await makeSession(ENV.ADMIN_KEY)).split(";")[0];
  const post = (path, body, headers = { cookie, origin: ORIGIN }) => staffFn(new Request(ORIGIN + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ctx);
  const board = async (q = "") => (await staffFn(new Request(ORIGIN + "/api/staff/board" + q, { headers: { cookie } }), ctx)).json();
  const body = { key: "x:key", choice: "clear", print: KEY_PRINT, text: "Cleared" };
  assert.deepEqual((await board()).needs.cleared, {});
  /* not Luke: the bots' key, Claude's key, no login, another site's page */
  assert.equal((await post("/api/staff/need", body, { authorization: "Bearer " + ENV.STAFF_BOT_KEY })).status, 403);
  assert.equal((await post("/api/staff/need", body, { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY })).status, 403);
  assert.equal((await post("/api/staff/need", body, {})).status, 401);
  assert.equal((await post("/api/staff/need", body, { cookie, origin: "https://example.com" })).status, 403);
  /* the sample never writes */
  assert.deepEqual(await (await post("/api/staff/need?sample=1", body)).json(), { ok: true, sample: true });
  assert.deepEqual((await board()).needs.cleared, {}, "none of those cleared anything");
  assert.deepEqual((await board("?sample=1")).needs.cleared, {}, "the made-up board has the field too");
  /* a wrong choice is a plain sentence, 400 */
  const bad = await post("/api/staff/need", { ...body, choice: "done", to: "Nova" });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /can only be cleared/);
  /* Luke */
  const ok = await post("/api/staff/need", body);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true, key: "x:key", done: true, cleared: true, message: null });
  const after = await board();
  assert.deepEqual(after.needs.cleared, { "x:key": KEY_PRINT });
  assert.equal(JSON.stringify(after.messages).includes("Cleared"), false, "no message was written");
  assert.equal(after.messages.length, 0);
  /* forget, the same way */
  assert.equal((await (await post("/api/staff/need", { key: "x:key", choice: "forget", print: KEY_PRINT })).json()).forgotten, true);
  assert.deepEqual((await board()).needs.cleared, {});
  /* the app badge's count (/api/hq/push/waiting) is the desk's own items: the page's alerts were never in it, so
     a cleared alert changes nothing there (while HQ is open the badge is Home's number, "hq:home") */
  const waiting = await (await pushApi(new Request(ORIGIN + "/api/hq/push/waiting"), { store: () => memoryDesk(), env: () => "", now: NOW })).json();
  assert.equal(waiting.count, 0);
  assert.equal("cleared" in waiting, false);
});

/* ---------- the page's rules (js/hq-lib.js) ---------- */

const alertsNow = [{ key: "key", text: KEY_TEXT, href: "#health" }, { key: "quiet:Steve", text: "Steve hasn't logged a number for 4 days", href: "#team" }];
/* QUIET_PRINT: a print made before 30 Nov (the whole text); QUIET_NEW: today's (numbers left out, HQLib.alertPrint) */
const QUIET_PRINT = L.notePrint("Steve hasn't logged a number for 4 days"), QUIET_NEW = L.alertPrint("Steve hasn't logged a number for 4 days");

test("cleared here OR on the desk, and only while the print matches (HQLib.clearedFor)", () => {
  assert.deepEqual(L.clearedFor(alertsNow, {}, {}), {});
  assert.deepEqual(L.clearedFor(alertsNow, { "x:key": KEY_PRINT }, {}), { "x:key": KEY_PRINT }, "this device");
  assert.deepEqual(L.clearedFor(alertsNow, {}, { "x:key": KEY_PRINT }), { "x:key": KEY_PRINT }, "another device, through the desk");
  assert.deepEqual(L.clearedFor(alertsNow, { "x:key": "old1" }, { "x:quiet:Steve": QUIET_PRINT }), { "x:quiet:Steve": QUIET_NEW }, "old words here, the desk has the other one (an old-style print still counts)");
  assert.deepEqual(L.clearedFor(alertsNow, { "x:quiet:Steve": L.alertPrint("Steve hasn't logged a number for 2 days") }, {}), { "x:quiet:Steve": QUIET_NEW }, "a number moving is the same alert");
  assert.deepEqual(L.clearedFor(alertsNow, { "x:key": "old1" }, { "x:key": KEY_PRINT }), { "x:key": KEY_PRINT }, "either print may match");
  assert.deepEqual(L.clearedFor(alertsNow, { "x:gone": "p" }, { "x:gone2": "p" }), {}, "an alert that is not raised is not in the map");
  assert.deepEqual(L.clearedFor(null, null, null), {});
  assert.deepEqual(L.clearedFor(alertsNow, [1], "nope"), {});
  /* the list and the red number follow */
  const map = L.clearedFor(alertsNow, {}, { "x:key": KEY_PRINT });
  assert.deepEqual(L.clientNotes(alertsNow, [], map).map((n) => n.key), ["x:quiet:Steve"]);
  assert.equal(L.homeCount([], alertsNow, map), 1);
});

test("what a device does about its own clears (HQLib.clearPlan): post, write down, or forget", () => {
  const plan = (o) => L.clearPlan({ attention: alertsNow, ...o });
  /* never posted, the alert still reads the same: post it */
  assert.deepEqual(plan({ local: { "x:key": KEY_PRINT }, sent: {}, server: {}, fresh: true }), { push: [{ key: "x:key", print: KEY_PRINT }], drop: [], sent: {} });
  /* the desk has it: nothing to post, written down as held */
  assert.deepEqual(plan({ local: { "x:key": KEY_PRINT }, sent: {}, server: { "x:key": KEY_PRINT }, fresh: true }), { push: [], drop: [], sent: { "x:key": KEY_PRINT } });
  /* posted since the board on screen was asked for: held, never dropped */
  assert.deepEqual(plan({ local: { "x:key": KEY_PRINT }, sent: { "x:key": KEY_PRINT }, server: {}, held: { "x:key": KEY_PRINT }, fresh: true }), { push: [], drop: [], sent: { "x:key": KEY_PRINT } });
  /* the desk held it and a fresh board no longer has it: forgotten there, so forgotten here (and not posted back) */
  assert.deepEqual(plan({ local: { "x:key": KEY_PRINT }, sent: { "x:key": KEY_PRINT }, server: {}, fresh: true }), { push: [], drop: ["x:key"], sent: {} });
  /* a kept copy of the board proves nothing: the clear stays */
  assert.deepEqual(plan({ local: { "x:key": KEY_PRINT }, sent: { "x:key": KEY_PRINT }, server: {}, fresh: false }), { push: [], drop: [], sent: { "x:key": KEY_PRINT } });
  /* words that changed since (the alert shows again anyway) or an alert not raised now: not posted */
  assert.deepEqual(plan({ local: { "x:key": "old1", "x:cap": "p9" }, sent: {}, server: {}, fresh: true }), { push: [], drop: [], sent: {} });
  /* the "held" list only names what is still kept here */
  assert.deepEqual(plan({ local: {}, sent: { "x:key": KEY_PRINT }, server: { "x:key": KEY_PRINT }, fresh: true }), { push: [], drop: [], sent: {} });
  assert.deepEqual(L.clearPlan(), { push: [], drop: [], sent: {} });
  assert.deepEqual(plan({ local: { "m:m1": "p", "x:n": 5 }, sent: null, server: [], fresh: true }), { push: [], drop: [], sent: {} });
  /* the desk's clears whose alert is no longer raised at all */
  assert.deepEqual(L.clearGone(alertsNow, { "x:key": KEY_PRINT, "x:cap": "p9", "a:instagram": "p" }), [{ key: "x:cap", print: "p9" }]);
  assert.deepEqual(L.clearGone(alertsNow, { "x:key": "old1" }), [], "still raised, with other words: it shows by itself, the mark is left");
  assert.deepEqual(L.clearGone([], null), []);
});

/* ---------- the page (js/hq-phone.js, whole, in a made-up page) ---------- */

/* one desk for every "device": the real rule on an in-memory desk */
function makeDesk() {
  const d = memoryDesk(), posts = [];
  let down = false, at = NOW;
  return {
    d, posts,
    offline(v) { down = v; },
    async post(path, body) {
      posts.push({ path, body: JSON.parse(JSON.stringify(body)) });
      if (down) throw new Error("offline");
      if (path !== "/api/staff/need") return { s: 404, j: {} };
      try { return { s: 200, j: await S.markNeedDone(d, (at += 1000), R, { by: "Luke", key: body.key, to: body.to, text: body.text, done: body.done, choice: body.choice, needs: body.needs, print: body.print }) }; }
      catch (e) { return { s: 400, j: { error: e.message } }; }
    },
    async board() { if (down) throw new Error("offline"); return { today: TODAY, staff: [], releases: [], needs: await boardNeeds(d, at) }; },
    cleared: async () => (await boardNeeds(d, at)).cleared,
  };
}
const sheetWith = (quiet) => ({ today: TODAY, money: { cap: { status: "ok" } }, releases: [], songs: [], team: { team: quiet == null ? [] : [{ owner: "Steve", lastLogged: "2026-11-25", quiet }] } });
const ovWith = (expired) => ({ metaKey: expired ? { state: "expired", text: "Meta key: expired" } : { state: "ok", text: "Meta key: reading OK" } });

/* a device: its own localStorage, its own copy of the board; `kept` = it opens on a kept copy (nothing fresh yet) */
async function device(desk, o = {}) {
  const store = o.store || {}, handlers = {}, events = [];
  const home = { innerHTML: "", firstChild: null }, badge = { hidden: true, textContent: "", setAttribute() {}, removeAttribute() {} };
  const state = { board: o.kept || null, netAt: 0, sheet: o.sheet || sheetWith(4), ov: o.ov || ovWith(true), reloads: 0 };
  const document = {
    hidden: false, body: { appendChild() {} },
    getElementById: (id) => (id === "phoneHome" ? home : id === "homeBadge" ? badge : null),
    addEventListener: (t, f) => (handlers[t] = handlers[t] || []).push(f),
    dispatchEvent: (ev) => { events.push(ev); return true; },
    querySelector: () => null, createElement: () => ({ setAttribute() {}, style: {} }),
  };
  const box = {
    document, HQLib: L, HQLook: V, console,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
    HQ: { sample: !!o.sample, esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), postJSON: (path, body) => desk.post(path, body),
      sheet: () => state.sheet, overview: () => state.ov, instagram: () => null },
    HQStaff: { board: () => state.board, netAt: () => state.netAt,
      reload: () => { state.reloads++; return desk.board().then((b) => { state.board = b; state.netAt = Date.now(); box.HQPhone.draw(); }, () => {}); } },
    setTimeout, clearTimeout,
  };
  box.window = box;
  vm.runInNewContext(PHONE, box);
  const p = {
    store, state, events, home, badge,
    /* the page's own alerts on Home, by key (sorted: their order on the page is HQLib.attention's, tested elsewhere) */
    shown: () => [...home.innerHTML.matchAll(/<li class="note[^"]*" data-nk="([^"]+)"/g)].map((m) => m[1]).sort(),
    kept: () => JSON.parse(store.bs_hq_cleared || "{}"), sent: () => JSON.parse(store.bs_hq_cleared_sent || "{}"),
    /* open HQ (or its 5-minute refresh): the desk is asked, then the answers are in */
    async refresh(detail = {}) {
      const startedAt = Date.now();
      await box.HQStaff.reload(); state.reloads--;
      for (const h of handlers["hq:refreshed"] || []) h({ detail: { loggedIn: true, startedAt, sheetOk: true, ovOk: true, ...detail } });
      await flush();
    },
    draw: () => box.HQPhone.draw(),
    async tapClear(key) {
      const card = { classList: { add() {} } };
      const btn = { disabled: false, getAttribute: (n) => ({ "data-nk": key, "data-nact": "clear" })[n] || null, closest: () => card };
      for (const h of handlers.click || []) h({ target: { closest: (sel) => (sel === "[data-nact]" ? btn : null) } });
      await flush();
    },
    visible() { for (const h of handlers.visibilitychange || []) h({}); },
    badgeNow: () => (badge.hidden ? 0 : Number(badge.textContent)),
  };
  if (state.board) box.HQPhone.draw();
  return p;
}

test("✕ on a page alert: gone at once, kept on this device, posted to the desk with its print, and nobody is told", async () => {
  const desk = makeDesk(), mac = await device(desk);
  await mac.refresh();
  assert.deepEqual(mac.shown(), ["x:key", "x:quiet:Steve"]);
  assert.equal(mac.badgeNow(), 2);
  assert.deepEqual(desk.posts, [], "looking sends nothing");
  await mac.tapClear("x:key");
  assert.deepEqual(desk.posts, [{ path: "/api/staff/need", body: { key: "x:key", choice: "clear", print: KEY_PRINT, text: "Cleared" } }]);
  assert.deepEqual(mac.kept(), { "x:key": KEY_PRINT }, "the copy on this device: instant, and it works offline");
  assert.deepEqual(mac.sent(), { "x:key": KEY_PRINT }, "written down as held by the desk");
  assert.deepEqual(await desk.cleared(), { "x:key": KEY_PRINT });
  assert.deepEqual(mac.shown(), ["x:quiet:Steve"]);
  assert.equal(mac.badgeNow(), 1, "the red number follows");
  assert.equal(mac.events.filter((e) => e.type === "hq:home").pop().detail.count, 1, "and the app badge (hq:home)");
  assert.equal((await S.listMessages(desk.d, NOW + DAY)).length, 0, "no message to anyone");
  /* drawn again and again, refreshed: it is posted once */
  mac.draw(); await mac.refresh(); await mac.refresh();
  assert.equal(desk.posts.length, 1);
  assert.deepEqual(mac.shown(), ["x:quiet:Steve"]);
});

test("cleared on the Mac, gone on the phone: another device with nothing kept hides it from the board alone", async () => {
  const desk = makeDesk(), mac = await device(desk), phone = await device(desk);
  await mac.refresh(); await phone.refresh();
  assert.deepEqual(phone.shown(), ["x:key", "x:quiet:Steve"]);
  await mac.tapClear("x:key");
  /* the phone had HQ open: its next read of the desk takes it off (coming back to the app reads the desk) */
  assert.deepEqual(phone.shown(), ["x:key", "x:quiet:Steve"], "not before it has asked");
  await phone.refresh();
  assert.deepEqual(phone.shown(), ["x:quiet:Steve"]);
  assert.equal(phone.badgeNow(), 1);
  assert.deepEqual(phone.kept(), {}, "nothing was needed on the phone itself");
  assert.equal("bs_hq_cleared" in phone.store, false);
  assert.equal(desk.posts.length, 1, "and the phone posted nothing");
  /* a third device, opened later on a kept copy of that board (offline): still hidden */
  const kept = await desk.board();
  desk.offline(true);
  const plane = await device(desk, { kept });
  assert.deepEqual(plane.shown(), ["x:quiet:Steve"]);
  desk.offline(false);
});

/* 30 Nov 2026 (Luke: "why is there more notifications showing up on my phone even tho they don't show up on the
   computer"): "4 days" becoming "5 days", or the cap's spend moving, used to bring a cleared alert back. Now only
   new words do (or the alert going away by itself and coming back). */
test("a number moving keeps an alert cleared on every device; new words show it again", async () => {
  assert.equal(L.alertPrint("Steve hasn't logged a number for 4 days"), L.alertPrint("Steve hasn't logged a number for 17 days"));
  assert.equal(L.alertPrint("Ad spend is over the 1,000 cap (USD 1,656): every ad must be off now"), L.alertPrint("Ad spend is over the 1,000 cap (USD 1,702.50): every ad must be off now"));
  assert.notEqual(L.alertPrint("Ad spend is over the 1,000 cap (USD 1,656): every ad must be off now"), L.alertPrint("Ad spend is near the 1,000 cap (USD 956)"));
  const desk = makeDesk(), mac = await device(desk), phone = await device(desk);
  await mac.refresh();
  await mac.tapClear("x:quiet:Steve");
  await phone.refresh();
  assert.deepEqual(mac.shown(), ["x:key"]); assert.deepEqual(phone.shown(), ["x:key"]);
  /* a day later the same alert reads "5 days": still the same alert, still cleared */
  mac.state.sheet = phone.state.sheet = sheetWith(5);
  await mac.refresh(); await phone.refresh();
  assert.deepEqual(mac.shown(), ["x:key"]);
  assert.deepEqual(phone.shown(), ["x:key"]);
  assert.equal(phone.badgeNow(), 1);
  assert.equal((await desk.cleared())["x:quiet:Steve"], QUIET_NEW);
  /* new words show it again (the page's rule) */
  const cleared = L.clearedFor([{ key: "quiet:Steve", text: "Steve's sign-in has stopped working" }], {}, await desk.cleared());
  assert.equal(L.clientNotes([{ key: "quiet:Steve", text: "Steve's sign-in has stopped working", href: "#team" }], [], cleared).length, 1);
});

test("a clear the desk holds with an old-style print is renewed while the words are the same, so it survives the number moving", async () => {
  const desk = makeDesk();
  const mac = await device(desk, { store: { bs_hq_cleared: JSON.stringify({ "x:quiet:Steve": QUIET_PRINT }) } });
  const phone = await device(desk);
  await mac.refresh();
  assert.deepEqual(desk.posts.map((x) => x.body.print), [QUIET_NEW], "the Mac posts the new print");
  assert.equal(mac.kept()["x:quiet:Steve"], QUIET_NEW, "and keeps it");
  /* a desk with only the old print (posted before this change): the phone renews it */
  const desk2 = makeDesk(), tab = await device(desk2, { store: { bs_hq_cleared: JSON.stringify({ "x:quiet:Steve": QUIET_PRINT }) } });
  desk2.offline(true); await tab.refresh(); desk2.offline(false);
  await phone.refresh();
  assert.deepEqual(phone.shown(), ["x:key"]);
  phone.state.sheet = mac.state.sheet = sheetWith(9);
  await phone.refresh(); await mac.refresh();
  assert.deepEqual(phone.shown(), ["x:key"]); assert.deepEqual(mac.shown(), ["x:key"]);
});

test("clears made before the sync (or offline) are posted once when Home is drawn, so the Mac's and the phone's merge", async () => {
  const desk = makeDesk();
  /* each device cleared something different in its own localStorage, before the desk kept clears */
  const mac = await device(desk, { store: { bs_hq_cleared: JSON.stringify({ "x:key": KEY_PRINT, "x:cap": "old9" }) } });
  const phone = await device(desk, { store: { bs_hq_cleared: JSON.stringify({ "x:quiet:Steve": QUIET_PRINT }) } });
  await mac.refresh();
  assert.deepEqual(desk.posts.map((x) => x.body), [{ key: "x:key", choice: "clear", print: KEY_PRINT, text: "Cleared" }], "the one whose alert is raised with the same words; the stale one is not");
  await phone.refresh();
  assert.deepEqual(desk.posts.map((x) => x.body.key), ["x:key", "x:quiet:Steve"]);
  assert.deepEqual(await desk.cleared(), { "x:key": KEY_PRINT, "x:quiet:Steve": QUIET_NEW }, "the phone's old-style print is posted as the new one");
  assert.deepEqual(phone.shown(), [], "the phone has the Mac's clear as well as its own");
  await mac.refresh();
  assert.deepEqual(mac.shown(), [], "and the Mac the phone's");
  assert.equal(mac.badgeNow(), 0);
  /* once: more draws and refreshes post nothing */
  mac.draw(); phone.draw(); await mac.refresh(); await phone.refresh();
  assert.equal(desk.posts.length, 2);
  /* offline: the ✕ still works at once, and reaches the desk at the next refresh that gets through */
  const desk2 = makeDesk(), tab = await device(desk2);
  await tab.refresh();
  desk2.offline(true);
  await tab.tapClear("x:key");
  assert.deepEqual(tab.shown(), ["x:quiet:Steve"], "kept here");
  assert.deepEqual(tab.sent(), {}, "not on the desk yet");
  assert.deepEqual(await (async () => { desk2.offline(false); const c = await desk2.cleared(); desk2.offline(true); return c; })(), {});
  tab.draw(); tab.draw(); await flush();
  assert.equal(desk2.posts.length, 1, "not tried again on every draw");
  desk2.offline(false);
  await tab.refresh();
  assert.equal(desk2.posts.length, 2, "tried again once the refresh came");
  assert.deepEqual(await desk2.cleared(), { "x:key": KEY_PRINT });
  assert.deepEqual(tab.sent(), { "x:key": KEY_PRINT });
  /* a clear the desk refuses (an ad name too long to keep as a key) stays on this device, and is not asked again */
  const name = "Made-up ad " + "k".repeat(300), long = "x:ad:" + name, desk3 = makeDesk();
  const odd = await device(desk3, { sheet: sheetWith(null), ov: { ...ovWith(false), recent: { ads7: [{ ad: name, currency: "USD", spend: 12, taps: 0 }], days: [] } } });
  await odd.refresh();
  assert.deepEqual(odd.shown(), [long]);
  await odd.tapClear(long);
  assert.deepEqual(odd.shown(), [], "cleared here all the same");
  assert.equal(desk3.posts.length, 1);
  assert.deepEqual(await desk3.cleared(), {});
  odd.draw(); await odd.refresh(); await odd.refresh();
  assert.equal(desk3.posts.length, 1, "the desk said no: not asked again in this visit");
  assert.deepEqual(odd.shown(), []);
});

test("an alert that went away by itself is forgotten on the desk, so the same alert another day shows on every device", async () => {
  const desk = makeDesk(), mac = await device(desk), phone = await device(desk);
  await mac.refresh();
  await mac.tapClear("x:key");
  await phone.refresh();
  assert.deepEqual(phone.shown(), ["x:quiet:Steve"]);
  /* a half-answered refresh (the page numbers did not come) raises fewer alerts: the desk is told nothing */
  phone.state.ov = ovWith(false);
  const n = desk.posts.length;
  await phone.refresh({ ovOk: false });
  await phone.refresh({ sheetOk: false });
  await phone.refresh({ loggedIn: false });
  assert.equal(desk.posts.length, n);
  assert.deepEqual(await desk.cleared(), { "x:key": KEY_PRINT });
  /* every answer fresh, and the key alert is gone (a new key was made): the desk forgets the clear */
  await phone.refresh();
  assert.deepEqual(desk.posts[n].body, { key: "x:key", choice: "forget", print: KEY_PRINT });
  assert.deepEqual(await desk.cleared(), {});
  await phone.refresh();
  assert.equal(desk.posts.length, n + 1, "said once");
  /* weeks later the key expires again, the very same words: it shows on both, the Mac's old copy included */
  mac.state.ov = phone.state.ov = ovWith(true);
  await mac.refresh(); await phone.refresh();
  assert.deepEqual(mac.shown(), ["x:key", "x:quiet:Steve"], "the Mac had cleared it once; the desk let that go, so it does too");
  assert.deepEqual(phone.shown(), ["x:key", "x:quiet:Steve"]);
  assert.deepEqual(mac.kept(), {});
  assert.equal(desk.posts.length, n + 1, "and the Mac did not post its old clear back");
  /* a kept copy of the board (nothing fresh in this visit) never makes a device drop or forget anything */
  const desk2 = makeDesk(), a = await device(desk2);
  await a.refresh(); await a.tapClear("x:key");
  const old = { today: TODAY, staff: [], releases: [], needs: { total: 0, items: [], cleared: {} } };
  desk2.offline(true);
  const b = await device(desk2, { kept: old, store: { bs_hq_cleared: JSON.stringify({ "x:key": KEY_PRINT }), bs_hq_cleared_sent: JSON.stringify({ "x:key": KEY_PRINT }) } });
  assert.deepEqual(b.shown(), ["x:quiet:Steve"], "still cleared from the copy kept here");
  assert.deepEqual(b.kept(), { "x:key": KEY_PRINT });
  desk2.offline(false);
});

test("the sample sends nothing and keeps nothing; coming back to HQ reads the desk again", async () => {
  const desk = makeDesk(), demo = await device(desk, { sample: true, store: { bs_hq_cleared: JSON.stringify({ "x:quiet:Steve": QUIET_PRINT }) } });
  await demo.refresh();
  assert.deepEqual(demo.shown(), ["x:key", "x:quiet:Steve"], "this device's real clears are not the sample's");
  await demo.tapClear("x:key");
  assert.deepEqual(demo.shown(), ["x:quiet:Steve"], "the row leaves, for this page only");
  assert.deepEqual(desk.posts, [], "nothing was sent");
  assert.deepEqual(demo.kept(), { "x:quiet:Steve": QUIET_PRINT });
  assert.equal("bs_hq_cleared_sent" in demo.store, false);
  await demo.refresh();
  assert.deepEqual(desk.posts, []);
  /* coming back on screen: the desk is asked again once the board is more than half a minute old */
  const p = await device(desk);
  await p.refresh();
  const before = p.state.reloads;
  p.visible();
  assert.equal(p.state.reloads, before, "a board just read is not asked for again");
  p.state.netAt = Date.now() - 31000;
  p.visible(); await flush();
  assert.equal(p.state.reloads, before + 1);
});

test("the wiring: the print travels, the answers say when they are fresh, and Later is no longer drawn anywhere", () => {
  /* the route hands the print to the rule */
  const route = read("netlify/functions/staff.mjs");
  assert.match(route.slice(route.indexOf('path === "need"'), route.indexOf('path === "need"') + 500), /print: a\.print/);
  /* js/hq.js says whether the sheet and the page numbers came from the network during this refresh */
  assert.match(HQJS, /detail: \{ loggedIn: loggedIn, startedAt: startedAt, sheetOk: sheetNetAt >= startedAt, ovOk: ovNetAt >= startedAt \}/);
  assert.match(HQJS, /sheet = res\.j; sheetNetAt = Date\.now\(\);/);
  assert.match(HQJS, /ov = res\.j; ovNetAt = Date\.now\(\);/);
  /* js/hq-staff.js says when the board on screen came from the network (0 for a kept copy, and after Log out) */
  assert.match(STAFFJS, /board = res\.j; problem = ""; goodAt = Date\.now\(\); netAt = goodAt;/);
  assert.match(STAFFJS, /netAt: function \(\) \{ return netAt; \}/);
  assert.match(STAFFJS, /board = null; problem = ""; tried = false; goodAt = null; netAt = 0;/);
  /* ES5, like the rest of the page's scripts */
  const added = PHONE.slice(PHONE.indexOf("function sentMap"), PHONE.indexOf("function forgetGone"));
  assert.doesNotMatch(added, /=>|\bconst\b|\blet\b|`/);
  /* "Later" (the 6-hour snooze kept in localStorage bs_hq_later) is only on the old wallet card, and nothing draws
     that card any more: no call to youHtml / walletCard outside their own definitions, and Home's cards and rows
     (js/hq-look.js) have no Later and no snooze. So there is nothing to sync. */
  const code = PHONE.replace(/\/\*[\s\S]*?\*\//g, "");
  const calls = (name) => (code.match(new RegExp("\\b" + name + "\\(", "g")) || []).length;
  assert.equal(calls("youHtml"), 1, "defined, never called");
  assert.equal(calls("snoozed"), 1, "defined, never called: no list is filtered by a snooze");
  assert.equal(calls("walletCard"), 2, "only youHtml calls it");
  assert.doesNotMatch(read("js/hq-look.js"), /snooze|>Later</i);
  for (const f of ["js/hq.js", "js/hq-staff.js", "js/hq-look.js", "js/hq-lib.js", "js/hq-shell.js", "js/hq-app.js", "hq.html"]) assert.doesNotMatch(read(f), /bs_hq_later|data-snooze/, f);
});

globalThis.fetch = realFetch;
