/* HQ speed, the page's side (30 Nov 2026, Luke: "make the whole hq app faster some things are slow to load").

   Opening HQ used to ask for everything at once, whatever tab was on screen: the Pages numbers (the slowest
   answer), /api/staff/fields, the two full-size Profiles previews, and in Social Farm the workspace twice and the
   Edits' list twice. And Home was only drawn when EVERY answer was back. Now:
     1. opening asks for the desk and the sheet first, then Instagram and the page numbers, and nothing else;
     2. the Pages numbers, the other workspaces, the Edits and the Profiles previews are asked for when their view
        is shown, one request each (the Pages numbers also once when Home has drawn and the browser is idle);
     3. an Edits preview is fetched only when its card is on screen and the Edits side is shown;
     4. this device's kept copies are drawn before the shell is shown, Home included, and Home is drawn again as
        each answer lands (quietly: the same page is not put there twice);
     5. the offline helper reads its one cache directly and never writes to it while the page is loading; the
        scripts are named at the top of the page so they are fetched while the page arrives.

   The page's own scripts run here in a small made-up page (js/hq.js, js/hq-staff.js, js/hq-workspaces.js,
   js/hq-edits.js, js/hq-pages.js, in the page's order) with a fetch that writes down every address asked for.
   Every name and number is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import vm from "node:vm";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), SW = read("hq-sw.js");
const HQJS = read("js/hq.js"), STAFF = read("js/hq-staff.js"), PHONE = read("js/hq-phone.js"), PAGESJS = read("js/hq-pages.js");
const WS = read("js/hq-workspaces.js"), EDITS = read("js/hq-edits.js"), MOTION = read("js/hq-motion.js");

/* the real handlers' made-up answers (?sample=1 never opens a store, never calls Google or Meta) */
const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "made up horse" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response("{}", { status: 500 }); /* nothing here reaches the network */
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { default: hqFn } = await import("../netlify/functions/hq.mjs");
const { default: staffFn } = await import("../netlify/functions/staff.mjs");
const cookie = sessionCookie(await makeSession("made up horse")).split(";")[0];
const sample = async (fn, path) => (await fn(new Request("https://badscandal.com" + path, { headers: { cookie } }), { ip: "203.0.113.5", deploy: { context: "production" } })).json();
const PAGES_SAMPLE = await sample(admin, "/api/admin/data?range=7d&sample=1&link=");
const SHEET = await sample(hqFn, "/api/hq/data?sample=1"), IG = await sample(hqFn, "/api/hq/instagram?sample=1");
const OV = await sample(admin, "/api/admin/overview?range=7d&sample=1"), BOARD = await sample(staffFn, "/api/staff/board?sample=1");
globalThis.fetch = realFetch;

/* the source of `function name() { ... }` in a script, by brace matching */
function fnSource(src, name) {
  const start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " is in the script");
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error("unbalanced " + name);
}
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

/* ---------- a made-up page for the scripts to run in ---------- */
function element(id, page) {
  const cls = new Set(), attrs = {}, on = {};
  let html = "";
  const el = {
    id, hidden: false, textContent: "", value: "", disabled: false, style: {}, dataset: {}, children: [], rows: [], elements: [], options: [], sets: 0, q: {},
    classList: { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c),
      toggle: (c, want) => { const put = want === undefined ? !cls.has(c) : !!want; if (put) cls.add(c); else cls.delete(c); return put; } },
    addEventListener: (t, f) => (on[t] = on[t] || []).push(f), removeEventListener() {},
    setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => (k in attrs ? attrs[k] : null), removeAttribute: (k) => { delete attrs[k]; }, hasAttribute: (k) => k in attrs,
    querySelector: (sel) => (el.q[sel] && el.q[sel][0]) || null, querySelectorAll: (sel) => el.q[sel] || [],
    closest: () => null, focus() {}, click() {}, scrollIntoView() {}, appendChild() {}, removeChild() {}, insertAdjacentHTML() {},
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 640, height: 200 }), getClientRects: () => [1], on
  };
  /* what is drawn into it, and how many times */
  Object.defineProperty(el, "innerHTML", { get: () => html, set: (v) => { html = String(v); el.sets++; if (page) page.drawn.push(id); } });
  Object.defineProperty(el, "firstChild", { get: () => (html ? {} : null) });
  return el;
}
/* o: view ("today"), ls ({key: value} on this device), answer(url) -> { s, j } | undefined (never answers),
      io (false = a browser with no IntersectionObserver), idle (false = no requestIdleCallback) */
function makePage(o = {}) {
  const page = { calls: [], drawn: [], timers: [], idle: [], observers: [], els: {} };
  const docOn = {}, winOn = {};
  const store = new Map(Object.entries(o.ls || {}));
  const get = (id) => page.els[id] || (page.els[id] = element(id, page));
  const body = element("body", page);
  body.setAttribute("data-view", o.view || "today");
  const location = { hash: "#" + (o.view || "today"), pathname: "/hq", search: "", protocol: "https:", origin: "https://badscandal.com" };
  const document = {
    body, readyState: "interactive", hidden: false, activeElement: null, documentElement: element("html", page),
    getElementById: get,
    /* the only question the scripts put to the whole page here: is the list of edits drawn? */
    querySelector: (sel) => (sel === "#editsBody .edgrid" && /class="edgrid"/.test(get("editsBody").innerHTML) ? {} : null),
    querySelectorAll: () => [],
    addEventListener: (t, f) => (docOn[t] = docOn[t] || []).push(f),
    dispatchEvent: (ev) => { (docOn[ev.type] || []).slice().forEach((f) => f(ev)); return true; },
    createElement: () => element("x", page)
  };
  class IO {
    constructor(cb, opts) { this.cb = cb; this.opts = opts; this.seen = []; this.off = false; page.observers.push(this); }
    observe(el) { this.seen.push(el); }
    unobserve() {}
    disconnect() { this.off = true; }
  }
  const sandbox = {
    document, location, navigator: o.navigator || {}, console: o.loud ? console : { error() {}, log() {}, warn() {} }, /* loud: to see a draw that throws here */
    history: { state: null, replaceState() {} },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); },
      key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } },
    fetch: (url, init) => {
      page.calls.push((init && init.method === "POST" ? "POST " : "") + String(url));
      const a = o.answer ? o.answer(String(url)) : undefined;
      if (!a) return new Promise(() => {});
      return Promise.resolve(a).then((x) => ({ status: x.s || 200, json: async () => x.j }));
    },
    setTimeout: (f, ms) => { page.timers.push({ f, ms: ms || 0 }); return page.timers.length; },
    clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener: (t, f) => (winOn[t] = winOn[t] || []).push(f), dispatchEvent() { return true; },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = (init && init.detail) || null; } },
    Event: class { constructor(type) { this.type = type; } },
    URLSearchParams, URL, Intl, Promise, Date, Math, JSON, Number, String, Object, Array, RegExp, isFinite, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    HQLib: L
  };
  if (o.io !== false) sandbox.IntersectionObserver = IO;
  if (o.idle !== false) sandbox.requestIdleCallback = (f) => { page.idle.push(f); return page.idle.length; };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const [name, src] of [["js/hq.js", HQJS], ["js/hq-staff.js", STAFF], ["js/hq-workspaces.js", WS], ["js/hq-edits.js", EDITS], ["js/hq-pages.js", PAGESJS]]) vm.runInContext(src, sandbox, { filename: name });
  Object.assign(page, {
    sandbox, body, store, el: get,
    fire: (type, detail) => document.dispatchEvent({ type, detail: detail || null }),
    /* the page is ready: every script has run (js/hq.js starts here) */
    ready: async () => { document.dispatchEvent({ type: "DOMContentLoaded" }); await flush(); },
    /* a tab is shown the way js/hq-shell.js + js/hq-motion.js do it */
    show: async (tab) => { body.setAttribute("data-view", tab); document.dispatchEvent({ type: "hq:view", detail: { tab, view: get(tab), again: false } }); await flush(); },
    api: (path) => page.calls.filter((u) => u.split("?")[0] === path || u.startsWith(path)),
    runIdle: async () => { const jobs = page.idle.splice(0); jobs.forEach((f) => f()); await flush(); }
  });
  return page;
}
const paths = (calls) => calls.map((u) => u.split("?")[0]);
const FAILED = { s: 500, j: {} };

/* ================= 1. opening on Home ================= */

test("opening on Home asks for the desk and the sheet first, then Instagram and the page numbers, and nothing else", async () => {
  const p = makePage({ view: "today" });
  await p.ready();
  assert.deepEqual(p.calls, ["/api/staff/board", "/api/hq/data", "/api/hq/instagram", "/api/admin/overview?range=7d"]);
  for (const not of ["/api/admin/data", "/api/staff/fields", "/api/staff/workspace", "/api/edits/", "/api/staff/profile-file"]) {
    assert.equal(p.calls.filter((u) => u.startsWith(not)).length, 0, not + " is not asked for when HQ opens on Home");
  }
});

test("the same on Songs, Team and Profiles: the four answers every tab reads, in that order", async () => {
  for (const view of ["songs", "team", "profiles"]) {
    const p = makePage({ view });
    await p.ready();
    assert.deepEqual(paths(p.calls), ["/api/staff/board", "/api/hq/data", "/api/hq/instagram", "/api/admin/overview"], view);
  }
});

test("the source says the same: one list, the desk and the sheet at its head, no Pages numbers beside them", () => {
  const refresh = fnSource(HQJS, "refresh");
  assert.match(refresh, /asks\.push\(window\.HQStaff \? window\.HQStaff\.reload\(\) : null, loadSheet\(\)\);/);
  assert.match(refresh, /asks\.push\(loadInstagram\(\), loadOverview\(\)\);\n    return Promise\.all\(asks\)\.then\(after, after\)\.then\(warmLater\);/);
  assert.match(refresh, /if \(P && view === "pages"\) asks\.push\(P\.reload\(\)\); else if \(P && P\.stale\) P\.stale\(\);/);
  assert.doesNotMatch(refresh, /HQPages\.reload\(\) : null/, "the Pages numbers are no longer one of the answers every refresh waits for");
  /* /api/staff/fields: only while a New song form waits for it */
  assert.match(STAFF, /function reload\(fresh\) \{ if \(!fields && ui\.pendingNew\) loadFields\(\)/);
});

/* ================= 2. each view asks when it is shown, once ================= */

test("Pages: its numbers are asked for when the tab is shown, once, however often it is shown while they are on their way", async () => {
  const p = makePage({ view: "today" });
  await p.ready();
  assert.equal(p.api("/api/admin/data").length, 0);
  await p.show("pages");
  assert.deepEqual(p.api("/api/admin/data"), ["/api/admin/data?range=7d&link="]);
  await p.show("pages"); await p.show("songs"); await p.show("pages");
  assert.equal(p.api("/api/admin/data").length, 1, "one request");
});

test("Pages: once they have answered, coming back to the tab asks nothing; after a refresh on another tab it asks again", async () => {
  let pagesAnswers = 0;
  const p = makePage({ view: "today", answer: (u) => (u.startsWith("/api/admin/data") ? (pagesAnswers++, { s: 200, j: PAGES_SAMPLE }) : undefined) });
  await p.ready();
  await p.show("pages");
  assert.equal(pagesAnswers, 1);
  assert.equal(p.el("pgBody").hidden, false, "the numbers are drawn");
  await p.show("songs"); await p.show("pages");
  assert.equal(pagesAnswers, 1, "the numbers on the page are this refresh's: nothing is asked");
  /* the 5-minute refresh while Songs is up marks them out of date, without asking */
  await p.show("songs");
  p.sandbox.HQPages.stale();
  assert.equal(pagesAnswers, 1);
  await p.show("pages");
  assert.equal(pagesAnswers, 2);
  /* another range picked on Songs: the same */
  await p.show("songs");
  p.sandbox.HQPages.reload(); await flush();
  assert.equal(pagesAnswers, 2, "reload() off the tab only marks the numbers out of date");
  await p.show("pages");
  assert.equal(pagesAnswers, 3);
});

test("a link straight to #pages asks for the Pages numbers first, then the rest", async () => {
  const p = makePage({ view: "pages" });
  await p.ready();
  assert.deepEqual(paths(p.calls), ["/api/admin/data", "/api/staff/board", "/api/hq/data", "/api/hq/instagram", "/api/admin/overview"]);
});

test("when Home has drawn and the browser is idle, the Pages numbers are asked for once; never beside the first requests", async () => {
  const p = makePage({ view: "today", answer: (u) => (u.startsWith("/api/admin/data") ? undefined : FAILED) });
  await p.ready();
  assert.equal(p.api("/api/admin/data").length, 0, "the four answers are back and drawn: still not asked");
  assert.equal(p.idle.length, 1, "it waits for the browser to be idle");
  await p.runIdle();
  assert.equal(p.api("/api/admin/data").length, 1);
  /* the next refresh does not warm again */
  await p.sandbox.HQ.refresh(); await flush();
  assert.equal(p.idle.length, 0);
  assert.equal(p.api("/api/admin/data").length, 1);
  /* a browser with no requestIdleCallback: a timer instead */
  const old = makePage({ view: "today", idle: false, answer: (u) => (u.startsWith("/api/admin/data") ? undefined : FAILED) });
  await old.ready();
  assert.equal(old.api("/api/admin/data").length, 0);
  old.timers.filter((t) => t.ms === 1200).forEach((t) => t.f()); await flush();
  assert.equal(old.api("/api/admin/data").length, 1);
  /* a connection set to save data is left alone */
  const saver = makePage({ view: "today", navigator: { connection: { saveData: true } }, answer: (u) => (u.startsWith("/api/admin/data") ? undefined : FAILED) });
  await saver.ready(); await saver.runIdle();
  assert.equal(saver.api("/api/admin/data").length, 0);
});

test("Pages: this device's kept copy is drawn at once, before the network answers, and the same numbers are not drawn twice", async () => {
  let answer = null;
  const kept = JSON.stringify({ at: Date.now() - 60000, q: "range=7d&link=", j: PAGES_SAMPLE });
  const p = makePage({ view: "today", ls: { bs_hq_last_pages: kept }, answer: (u) => (u.startsWith("/api/admin/data") ? new Promise((r) => { answer = r; }) : undefined) });
  await p.ready();
  assert.equal(p.el("pgBody").sets, 0);
  assert.equal(p.el("kTaps").textContent, "", "nothing is drawn into a tab that is not shown");
  await p.show("pages");
  assert.equal(p.api("/api/admin/data").length, 1, "the fresh numbers are on their way");
  assert.equal(p.el("pgLoading").hidden, true, "no placeholders");
  assert.equal(p.el("pgBody").hidden, false);
  assert.notEqual(p.el("kTaps").textContent, "", "the kept numbers are on the page while the request is still out");
  assert.equal(p.el("pgBody").classList.contains("busy"), false, "and the page is not dimmed: nobody asked for other numbers");
  const drawnKept = p.el("funnel").sets;
  answer({ s: 200, j: PAGES_SAMPLE }); await flush();
  assert.equal(p.el("funnel").sets, drawnKept, "the same numbers: the page is left as it is");
  /* other numbers do replace the copy */
  const q = makePage({ view: "today", ls: { bs_hq_last_pages: kept }, answer: (u) => (u.startsWith("/api/admin/data") ? { s: 200, j: Object.assign({}, PAGES_SAMPLE, { kpis: Object.assign({}, PAGES_SAMPLE.kpis, { taps: PAGES_SAMPLE.kpis.taps + 5 }) }) } : undefined) });
  await q.ready(); await q.show("pages");
  assert.equal(q.el("funnel").sets, 2, "the copy, then the fresh numbers");
  /* 30 Nov 2026 (range speed, intended): the request moved into ask(q) (one per question, shared with asking
     ahead), and keptFirst now says whether it drew a copy, so a switch with a copy is not dimmed */
  assert.match(fnSource(PAGESJS, "load"), /var hadKept = onScreen\(\) \? keptFirst\(q\) : false;[\s\S]*ask\(q\)/, "the copy is drawn before the request is made");
  assert.match(fnSource(PAGESJS, "ask"), /HQ\.getJSON\("\/api\/admin\/data\?" \+ q\)/);
});

/* ================= 3. Social Farm: the workspace and the Edits ================= */

const FARM = { s: 200, j: { workspace: "farm", numbers: { accounts: 2, posts: 5, views: 900 }, team: [], accounts: [], posts: [], rollups: {}, recording: "Made-up words." } };

test("opening in BADSCANDAL asks for no workspace and no Edits", async () => {
  const p = makePage({ view: "today" });
  await p.ready();
  p.fire("hq:refreshed", { loggedIn: true, startedAt: Date.now() });
  await flush();
  assert.equal(p.api("/api/staff/workspace").length, 0);
  assert.equal(p.api("/api/edits/").length, 0);
});

/* 6 Dec 2026 (Pages round): intended change. Today is gone; Review is the default (bs_hq_farmtab "farm" opens it) and
   it carries the bots' Yes / No / Edit cards at its top, so it asks for the workspace once, plus the Edits' answers
   once each and the scores (its learning line) */
const FARMBOTS = { s: 200, j: Object.assign({}, FARM.j, { auto: { needsYou: [{ id: "c1", bot: "Nova", text: "Confirm the made-up page is only a record.", preview: "Confirm the made-up page is only a record.", buttons: ["Yes", "No", "Edit"] }], held: [], quiet: false } }) };
test("Social Farm on Review (also the old Farm side): the workspace once, the Edits' answers once each; the bots' cards at the top", async () => {
  const p = makePage({ view: "today", ls: { bs_hq_ws: "farm", bs_hq_farmtab: "farm" }, answer: (u) => (u.startsWith("/api/staff/workspace") ? FARMBOTS : undefined) });
  const before = Date.now();
  await p.ready();
  assert.equal(p.sandbox.HQEdits.state().sub, "review");
  assert.deepEqual(p.api("/api/staff/workspace"), ["/api/staff/workspace?ws=farm"]);
  /* 6 Dec 2026 (Pages fix round): + the styles and pages (setup), once, for the Pages and Styles counts on the bar */
  assert.deepEqual(p.api("/api/edits/").slice().sort(), ["/api/edits/overview", "/api/edits/posts", "/api/edits/review", "/api/edits/scores", "/api/edits/setup", "/api/edits/tracking"]);
  const bots = p.el("fmBotsSlot").innerHTML;
  assert.match(bots, /From the bots · 1/);
  assert.equal(bots.split("Confirm the made-up page is only a record.").length - 1, 1, "the card's text once");
  /* HQ's first refresh ends: the workspace was asked for during it, so it is not asked for again */
  p.fire("hq:refreshed", { loggedIn: true, startedAt: before }); await flush();
  assert.equal(p.api("/api/staff/workspace").length, 1, "one request when HQ opens");
  p.fire("hq:refreshed", { loggedIn: true, startedAt: Date.now() + 1000 }); await flush();
  assert.equal(p.api("/api/staff/workspace").length, 2, "a later refresh reads it again, quietly");
  assert.equal(p.api("/api/edits/review").length, 1);
});

test("Social Farm on Make asks for no workspace; Pages does (its one list joins the recorded accounts), Styles doesn't", async () => {
  const p = makePage({ view: "today", ls: { bs_hq_ws: "farm", bs_hq_editstab: "make" }, answer: (u) => (u.startsWith("/api/staff/workspace") ? FARM : undefined) });
  await p.ready();
  assert.equal(p.api("/api/staff/workspace").length, 0, "Make is covered by the Edits");
  p.sandbox.HQEdits.setArea("styles"); await flush();
  assert.equal(p.api("/api/staff/workspace").length, 0);
  p.sandbox.HQEdits.setArea("pages"); await flush();
  assert.equal(p.api("/api/staff/workspace").length, 1);
  assert.match(p.el("fmFarmNums").innerHTML, /5 posts recorded · 900 views/);
});

test("while a workspace covers the tabs: the desk and the sheet at once, Instagram and the page numbers only when those two are back", async () => {
  const answers = {};
  /* 6 Dec 2026 (Pages round): on Make (Review and Pages add the Farm's own workspace answer, not what this is about) */
  const p = makePage({ view: "today", ls: { bs_hq_ws: "farm", bs_hq_editstab: "make" }, answer: (u) => (u.startsWith("/api/edits/") ? undefined : new Promise((r) => { answers[u.split("?")[0]] = r; })) });
  await p.ready();
  const mine = () => paths(p.calls).filter((u) => !u.startsWith("/api/edits/"));
  assert.deepEqual(mine(), ["/api/staff/board", "/api/hq/data"], "the login, the red number and the app's badge still come at once");
  answers["/api/hq/data"]({ s: 200, j: SHEET }); await flush();
  assert.deepEqual(mine(), ["/api/staff/board", "/api/hq/data"], "one of the two is still on its way");
  answers["/api/staff/board"]({ s: 200, j: BOARD }); await flush();
  assert.deepEqual(mine(), ["/api/staff/board", "/api/hq/data", "/api/hq/instagram", "/api/admin/overview"]);
  assert.equal(p.api("/api/admin/data").length, 0);
});

/* 8 Dec 2026: Label hidden, kept for review (LABEL_ON in js/hq-workspaces.js): a saved "label" opens BADSCANDAL, asks for
   no workspace and is put right on this device */
test("a saved Label choice opens BADSCANDAL while Label is hidden", async () => {
  const p = makePage({ view: "today", ls: { bs_hq_ws: "label" } });
  const before = Date.now();
  await p.ready();
  assert.deepEqual(p.api("/api/staff/workspace"), []);
  p.fire("hq:refreshed", { loggedIn: true, startedAt: before }); await flush();
  assert.equal(p.api("/api/staff/workspace").length, 0);
  assert.equal(p.store.get("bs_hq_ws"), "badscandal");
});

test("a workspace card is opened from the answer already on the page: no request", () => {
  assert.match(WS, /if \(a\.hasAttribute\("data-wsopen"\)\) \{ openCard = a\.getAttribute\("data-wsopen"\); redraw\(\); return; \}/);
  assert.match(WS, /if \(a\.getAttribute\("data-wschoice"\) === "edit"\) \{ editing = id; openCard = id; redraw\(\); return; \}/);
  assert.doesNotMatch(fnSource(WS, "redraw"), /getJSON|fetch\(/);
});

/* ================= 4. the Edits' previews ================= */

const ITEMS = Array.from({ length: 6 }, (_, i) => ({ id: "made-up-" + i, line: "Made-up edit " + i, preview: { id: "prev" + i } }));
const video = (i) => { const v = element("v" + i); v.setAttribute("data-src", "/api/edits/preview/prev" + i); v.setAttribute("data-eid", "made-up-" + i); v.src = ""; v.played = 0; v.play = () => { v.played++; }; v.pause = () => {}; const g = v.getAttribute; v.getAttribute = (k) => (k === "src" ? (v.src || null) : g(k)); return v; };
async function editsPage(o = {}) {
  const answers = {};
  /* 6 Dec 2026 (UI overhaul): the previews are on Review (the Farm opens on Today when nothing is saved) */
  const p = makePage(Object.assign({ view: "today", ls: { bs_hq_ws: "farm", bs_hq_editstab: "review" }, answer: (u) => new Promise((r) => { answers[u] = r; }) }, o));
  const vids = ITEMS.map((_, i) => video(i));
  p.el("editsBody").q["video[data-src]"] = vids;
  await p.ready();
  return { p, vids, answers };
}

test("a preview is a <video> with no address of its own (preload none, the address in data-src) until its card is on screen", async () => {
  const { p, vids, answers } = await editsPage();
  answers["/api/edits/review"]({ s: 200, j: { items: ITEMS } }); await flush();
  const html = p.el("editsBody").innerHTML;
  assert.equal((html.match(/<video /g) || []).length, 6);
  assert.equal((html.match(/<video muted loop playsinline preload="none" data-src="\/api\/edits\/preview\/prev\d"/g) || []).length, 6);
  assert.doesNotMatch(html, /<video[^>]* src=/, "no video is given an address when the list is drawn");
  assert.equal(vids.filter((v) => v.src).length, 0, "and nothing is fetched yet");
  const io = p.observers.at(-1);
  assert.equal(io.seen.length, 6, "each card is watched");
  /* two cards come on screen (half of each or more), one is only peeking in */
  io.cb([{ target: vids[0], isIntersecting: true, intersectionRatio: 0.9 }, { target: vids[1], isIntersecting: true, intersectionRatio: 0.5 }, { target: vids[2], isIntersecting: true, intersectionRatio: 0.2 }, { target: vids[3], isIntersecting: false, intersectionRatio: 0 }]);
  /* 8 Dec 2026 (preview speed; intended change): one at a time, top to bottom. The second card starts when the first has
     its first frame (it was both at once, so the first frame waited behind the second's download). */
  assert.deepEqual(vids.map((v) => v.src), ["/api/edits/preview/prev0", "", "", "", "", ""]);
  vids[0].readyState = 2; vids[0].on.loadeddata.forEach((f) => f());
  assert.deepEqual(vids.map((v) => v.src), ["/api/edits/preview/prev0", "/api/edits/preview/prev1", "", "", "", ""]);
  assert.deepEqual([vids[0].preload, vids[1].preload], ["auto", "auto"]);
  /* once both can play on, the card just below gets its first bytes only; nothing further down */
  vids[0].readyState = 4; vids[1].readyState = 4; vids[1].on.loadeddata.forEach((f) => f());
  assert.deepEqual(vids.map((v) => v.src), ["/api/edits/preview/prev0", "/api/edits/preview/prev1", "/api/edits/preview/prev2", "", "", ""]);
  assert.equal(vids[2].preload, "metadata");
});

test("a card on screen while the Edits side is NOT shown fetches nothing: the Farm side, another workspace, the page behind another tab", async () => {
  const { p, vids, answers } = await editsPage();
  answers["/api/edits/review"]({ s: 200, j: { items: ITEMS } }); await flush();
  const io = p.observers.at(-1), on = (v) => [{ target: v, isIntersecting: true, intersectionRatio: 1 }];
  p.el("editsBody").hidden = true; /* the Farm side covers it */
  io.cb(on(vids[0]));
  p.el("editsBody").hidden = false;
  p.sandbox.document.hidden = true; /* HQ is behind another tab */
  io.cb(on(vids[1]));
  p.sandbox.document.hidden = false;
  p.sandbox.HQEdits.state().sub = "today"; /* another area is the one picked (6 Dec 2026: it was the Farm side) */
  io.cb(on(vids[2]));
  assert.equal(vids.filter((v) => v.src).length, 0);
  p.sandbox.HQEdits.state().sub = "review";
  io.cb(on(vids[3]));
  assert.equal(vids[3].src, "/api/edits/preview/prev3", "shown again: the card on screen loads");
});

test("a browser that cannot say what is on screen fetches no preview by itself (it used to fetch every one)", async () => {
  const { p, vids, answers } = await editsPage({ io: false });
  answers["/api/edits/review"]({ s: 200, j: { items: ITEMS } }); await flush();
  assert.equal(vids.filter((v) => v.src).length, 0);
  assert.equal(p.observers.length, 0);
  assert.doesNotMatch(fnSource(EDITS, "watchVideos"), /v\.src = v\.getAttribute\("data-src"\); v\.preload = "metadata"/);
});

test("the overview landing after the list does not draw the list again (a preview that was loading is not dropped and asked for twice)", async () => {
  const { p, answers } = await editsPage();
  answers["/api/edits/review"]({ s: 200, j: { items: ITEMS } }); await flush();
  const body = p.el("editsBody"), drawn = body.sets, watchers = p.observers.length;
  answers["/api/edits/overview"]({ s: 200, j: { songs: [], reasons: [], drive: { ok: false, why: "Made-up reason." } } }); await flush();
  assert.equal(body.sets, drawn, "the list and its videos are left alone");
  assert.equal(p.observers.length, watchers, "and nothing is watched a second time");
  assert.match(p.el("edTop").innerHTML, /Made-up reason\./, "the note above the list is drawn");
  /* before the list is there, the overview draws the whole side as it always did */
  const { p: q, answers: a2 } = await editsPage();
  const first = q.el("editsBody").sets;
  a2["/api/edits/overview"]({ s: 200, j: { songs: [], reasons: [] } }); await flush();
  assert.equal(q.el("editsBody").sets, first + 1);
});

/* ================= 5. Profiles: the pictures ================= */

function previews(o = {}) {
  const boxes = { profPhotoPrev: element("profPhotoPrev"), profBannerPrev: element("profBannerPrev") };
  boxes.profPhotoPrev.hidden = true; boxes.profBannerPrev.hidden = true;
  const body = element("body"); body.setAttribute("data-view", o.view || "today");
  if (o.ws) body.classList.add("ws-on");
  const ctx = { $: (id) => boxes[id], HQ: { sample: !!o.sample }, esc: (s) => String(s), document: { body } };
  vm.runInNewContext("var profSeen = " + (o.seen ? "true" : "false") + "; var PREV_SIZE = { photo: [220, 220], banner: [640, 360] };" + fnSource(STAFF, "profOnScreen") + fnSource(STAFF, "masterPrev") +
    '; masterPrev("profPhotoPrev", "photo", true); masterPrev("profBannerPrev", "banner", true); this.seen = profSeen;', ctx);
  return { photo: boxes.profPhotoPrev, banner: boxes.profBannerPrev, seen: ctx.seen };
}

test("the two full-size previews are not put on the page (so not fetched) until Profiles has been shown", () => {
  for (const view of ["today", "songs", "pages", "team"]) {
    const b = previews({ view });
    assert.equal(b.photo.innerHTML, "", view);
    assert.equal(b.banner.innerHTML, "", view);
    assert.equal(b.photo.hidden, true);
  }
  assert.equal(previews({ view: "profiles", ws: true }).photo.innerHTML, "", "nor while another workspace covers the tabs");
  /* Profiles is the tab on screen, or it has been shown before (hq:view) */
  for (const b of [previews({ view: "profiles" }), previews({ view: "today", seen: true })]) {
    assert.equal(b.photo.hidden, false);
    assert.match(b.photo.innerHTML, /^<img alt="" data-pthumb loading="lazy" decoding="async" width="220" height="220" src="\/api\/staff\/profile-file\/master-photo\?view=1"><i class="safe"><\/i>$/);
    assert.match(b.banner.innerHTML, /^<img alt="" data-pthumb loading="lazy" decoding="async" width="640" height="360" src="\/api\/staff\/profile-file\/master-banner\?view=1">$/);
  }
  assert.equal(previews({ view: "profiles" }).seen, true);
  assert.equal(previews({ view: "profiles", sample: true }).photo.innerHTML, "", "the sample never shows the real desk's picture");
  /* the first time Profiles is shown, the page draws them */
  assert.match(STAFF, /document\.addEventListener\("hq:view", function \(ev\) \{\n    if \(profSeen \|\| !ev \|\| !ev\.detail \|\| ev\.detail\.tab !== "profiles"\) return;\n    profSeen = true;\n    drawProfiles\(\);\n  \}\);/);
});

test("one address per picture: a thumbnail of Luke's upload asks for the very file the big preview asks for", () => {
  const run = (sample, src) => vm.runInNewContext(fnSource(STAFF, "pSrc") + "; pSrc(src);", { HQ: { sample }, src });
  assert.equal(run(false, "/api/staff/profile-file/master-photo"), "/api/staff/profile-file/master-photo?view=1", "the preview's own address");
  assert.equal(run(false, "/api/staff/profile-file/slot-spotify-photo"), "/api/staff/profile-file/slot-spotify-photo?view=1");
  assert.equal(run(false, "/api/staff/profile-file/shot-spotify-photo"), "/api/staff/profile-file/shot-spotify-photo", "a bot's screenshot is behind the login: as it was");
  assert.equal(run(false, "https://example.com/made-up.jpg"), "https://example.com/made-up.jpg", "a platform's own picture: untouched");
  assert.equal(run(true, "/api/staff/profile-file/master-photo"), "/api/staff/profile-file/master-photo?sample=1", "the sample never shows the real desk's picture");
  assert.equal(run(false, ""), "");
});

test("every picture HQ draws for a tab or a card that may be off screen is lazy and decoded off the main thread", () => {
  const imgs = [HQJS, STAFF].flatMap((src) => src.match(/<img [^>]*>/g) || []);
  assert.ok(imgs.length >= 6, "the covers, the thumbnails and the two previews");
  for (const tag of imgs) {
    assert.match(tag, /loading="lazy"/, tag);
    assert.match(tag, /decoding="async"/, tag);
  }
  assert.doesNotMatch(STAFF, /profile-file\/master-" \+ kind;/, "the preview asks with ?view=1");
});

/* ================= 6. the kept copies, and Home as each answer lands ================= */

test("opening: the kept copies are drawn (Home too) BEFORE the shell is shown, then the network is asked", () => {
  const start = fnSource(HQJS, "start");
  const at = (s) => { const i = start.indexOf(s); assert.ok(i >= 0, s); return i; };
  assert.ok(at("drawKept();") < at("if (known) showShell();"), "drawn first, shown after");
  assert.ok(at("if (known) showShell();") < at("refresh();"), "the network after both");
  const kept = fnSource(HQJS, "drawKept");
  assert.match(kept, /kept\("bs_hq_last_sheet"\)/);
  assert.match(kept, /kept\("bs_hq_last_ov", rangeQuery\(\)\.toString\(\)\)/);
  assert.match(kept, /window\.HQStaff\.showKept\(\)/);
  assert.match(kept, /kept\("bs_hq_last_ig"\)/, "the last Instagram read (Home's best post) is kept too");
  assert.match(kept, /if \(any\) \{ \$\("when"\)\.textContent = "updating…"; drawHome\(\); \}/);
  assert.match(HQJS, /if \(res\.s === 200\) \{ ig = res\.j; keep\("bs_hq_last_ig", "", ig\); \}/);
  /* logging out forgets every bs_hq_last_* copy, the new one included */
  assert.match(fnSource(HQJS, "forget"), /k\.indexOf\("bs_hq_last_"\) === 0/);
});

test("a device with kept copies shows the shell at once and draws Home from them before any answer is back", async () => {
  const draws = [];
  const copy = (j, q) => JSON.stringify({ at: Date.now() - 60000, q: q || "", j });
  const p = makePage({ view: "today", ls: { bs_hq_last_staff: copy(BOARD), bs_hq_last_sheet: copy(SHEET), bs_hq_last_ov: copy(OV, "range=7d"), bs_hq_last_ig: copy(IG) } });
  p.sandbox.HQPhone = { draw: () => draws.push({ shell: !p.el("shell").hidden, calls: p.calls.length, board: !!p.sandbox.HQStaff.board() }) };
  p.el("shell").hidden = true; p.el("boot").hidden = true;
  await p.ready();
  assert.ok(draws.length >= 1, "Home was drawn");
  for (const d of draws) assert.deepEqual(d, { shell: false, calls: 0, board: true }, "from the kept desk, while the shell was still hidden, before the first request");
  assert.equal(p.sandbox.HQ.sheet().today, SHEET.today, "the kept sheet");
  assert.deepEqual(p.sandbox.HQ.overview().songs.length, OV.songs.length, "the kept page numbers");
  assert.deepEqual(p.sandbox.HQ.instagram().status, IG.status, "the kept Instagram read");
  assert.equal(p.el("shell").hidden, false, "then the shell is shown");
  assert.equal(p.el("boot").hidden, true, "never the Loading… line");
  assert.equal(p.calls.length, 4);
  /* a first visit (nothing kept): Loading… until an answer says who it is */
  const first = makePage({ view: "today" });
  first.el("shell").hidden = true; first.el("boot").hidden = true;
  await first.ready();
  assert.equal(first.el("boot").hidden, false);
  assert.equal(first.el("shell").hidden, true);
});

test("Home is drawn as EACH answer lands (it used to wait for every one of them, the Pages numbers included)", async () => {
  const answers = {};
  const p = makePage({ view: "today", answer: (u) => new Promise((r) => { answers[u.split("?")[0]] = r; }) });
  let draws = 0, landed = 0, refreshed = 0;
  p.sandbox.HQPhone = { draw: () => { draws++; } };
  p.sandbox.document.addEventListener("hq:landed", () => { landed++; });
  p.sandbox.document.addEventListener("hq:refreshed", () => { refreshed++; });
  await p.ready();
  assert.equal(draws, 0);
  answers["/api/hq/data"]({ s: 200, j: SHEET }); await flush();
  assert.equal(draws, 1, "the sheet landed: Home is drawn with the followers");
  assert.equal(refreshed, 0, "long before the refresh is over");
  answers["/api/hq/instagram"]({ s: 200, j: IG }); await flush();
  assert.equal(draws, 2, "Instagram: the best post");
  answers["/api/admin/overview"]({ s: 200, j: OV }); await flush();
  assert.equal(draws, 3, "the page numbers");
  assert.equal(landed, 3, "and js/hq-motion.js hears each one");
  assert.equal(refreshed, 0, "the desk is still on its way");
  answers["/api/staff/board"]({ s: 200, j: BOARD }); await flush();
  assert.equal(draws, 4, "the desk: the questions and the notifications");
  assert.equal(refreshed, 1, "and now the refresh is over");
  /* the desk's own draw goes through HQ.boardChanged */
  assert.match(HQJS, /boardChanged: function \(\) \{[^}]*landed\(\); \}/);
});

test("Home drawn again with nothing new leaves the page alone; a tap always draws", () => {
  const drawHome = fnSource(PHONE, "drawHome");
  assert.match(drawHome, /if \(!\(quiet === true && html === homeHtml && el\.firstChild\)\) \{\n      el\.innerHTML = html; homeHtml = html;/);
  assert.match(PHONE, /function draw\(quiet\) \{ drawHome\(quiet === true\); drawWeek\(\); drawTeam\(\); \}/);
  /* 30 Nov 2026 (clears sync): the same quiet draw; the handler now also lets a clear that did not reach the desk
     be tried again and tells the desk which cleared alerts went away (tests/hq-clear-sync.test.mjs) */
  assert.match(PHONE, /document\.addEventListener\("hq:refreshed", function \(ev\) \{ retryClears\(\); draw\(true\); forgetOnDesk\(ev && ev\.detail\); \}\);/);
  assert.match(PHONE, /window\.HQPhone = \{ draw: function \(\) \{ draw\(true\); \} \};/);
  /* the taps (Reply opened, an answer saved) still call drawHome() with nothing: a full draw */
  assert.match(PHONE, /nOpen\[key\] = !nOpen\[key\]; drawHome\(\);/);
  assert.match(PHONE, /var redraw = function \(\) \{ if \(epoch !== homeEpoch\) return; unlock\(\); drawHome\(\);/);
});

/* ================= 7. the offline helper ================= */

function basic(body, headers) {
  const res = new Response(body, { status: 200, headers: headers || {} });
  Object.defineProperty(res, "type", { value: "basic" });
  return res;
}
function loadSW(fetchImpl, entries) {
  const handlers = {}, timers = [], puts = [], deleted = [], n = { open: 0, match: 0, globalMatch: 0 };
  const store = new Map(entries || []);
  const cache = {
    match: async (k) => { n.match++; const r = store.get(typeof k === "string" ? k : k.url); return r ? r.clone() : undefined; },
    put: async (k, res) => { puts.push(k); store.set(k, res); },
    keys: async () => [...store.keys()].map((k) => ({ url: "https://badscandal.com" + k })),
    delete: async (r) => { const k = new URL(r.url); deleted.push(k.pathname + k.search); return store.delete(k.pathname + k.search); }
  };
  const ctx = {
    self: { addEventListener(t, fn) { handlers[t] = fn; }, skipWaiting() { return Promise.resolve(); }, clients: { claim() { return Promise.resolve(); } } },
    location: { origin: "https://badscandal.com" },
    caches: { open: async () => { n.open++; return cache; }, match: async () => { n.globalMatch++; return undefined; }, keys: async () => ["bs-hq-v22"], delete: async () => true },
    fetch: fetchImpl,
    setTimeout(fn, ms) { const t = { fn, ms }; timers.push(t); return t; },
    clearTimeout(t) { if (t) t.cleared = true; },
    Response, URL, Promise
  };
  ctx.self.location = ctx.location;
  vm.runInNewContext(SW, ctx);
  const ask = (path, mode = "no-cors") => {
    let promise = null; const waits = [];
    handlers.fetch({ request: { url: "https://badscandal.com" + path, mode, method: "GET" }, respondWith(p) { promise = p; }, waitUntil(p) { waits.push(p); } });
    return { promise, waits };
  };
  return { handlers, timers, puts, deleted, n, store, ask };
}
const V = SW.match(/var V = "([0-9a-f]+)"/)[1];
const SCRIPTS = [...PAGE.matchAll(/<script src="(js\/[^"]+)" defer><\/script>/g)].map((m) => "/" + m[1]);

test("the helper opens its cache once and reads every script straight from it: no walk through every cache, no network", async () => {
  let asked = 0;
  const sw = loadSW(() => { asked++; return new Promise(() => {}); }, SCRIPTS.map((k) => [k, basic("copy of " + k)]));
  assert.equal(sw.n.open, 1, "opened when the worker starts, while the page is still on its way");
  const answers = await Promise.all(SCRIPTS.map((k) => sw.ask(k).promise));
  assert.equal(SCRIPTS.length, 15);
  for (let i = 0; i < SCRIPTS.length; i++) assert.equal(await answers[i].text(), "copy of " + SCRIPTS[i]);
  assert.equal(sw.n.open, 1, "still the one open, for all 15");
  assert.equal(sw.n.globalMatch, 0, "caches.match() is not used: it looks through every cache of the site");
  assert.equal(asked, 0, "a versioned script in the copy never waits on the network");
  assert.deepEqual(sw.puts, [], "and nothing is written");
  assert.doesNotMatch(SW.replace(/\/\*[\s\S]*?\*\//g, ""), /caches\.match\(/);
  assert.match(SW, /var CACHE = "bs-hq-v22"/, "the editor scripts have a new shell cache");
});

test("the page's copy is not written again when it is the file already kept (the same ETag)", async () => {
  const sw = loadSW(async () => basic("<html>the page</html>", { etag: 'W/"made-up-1"' }), [["/hq", basic("<html>the page</html>", { etag: 'W/"made-up-1"' })]]);
  const a = sw.ask("/hq", "navigate");
  assert.equal(await (await a.promise).text(), "<html>the page</html>", "the page comes from the network, as before");
  await Promise.all(a.waits); await flush();
  assert.deepEqual(sw.puts, []);
  assert.equal(sw.timers.filter((t) => t.ms === 4000).length, 0, "no write is even planned");
});

test("a new page is kept, but only 4 s after it was answered: never while the page is asking for its scripts", async () => {
  const sw = loadSW(async () => basic("<html>new page</html>", { etag: 'W/"made-up-2"' }), [["/hq", basic("<html>old page</html>", { etag: 'W/"made-up-1"' })]]);
  const a = sw.ask("/hq?sample=1", "navigate");
  assert.equal(await (await a.promise).text(), "<html>new page</html>");
  await flush();
  assert.deepEqual(sw.puts, [], "answered, not written yet");
  assert.equal(a.waits.length, 1, "the worker is kept alive for the write");
  const later = sw.timers.filter((t) => t.ms === 4000);
  assert.equal(later.length, 1);
  later[0].fn(); await Promise.all(a.waits); await flush();
  assert.deepEqual(sw.puts, ["/hq"], "the one page key, whatever the query");
  assert.equal(await sw.store.get("/hq").text(), "<html>new page</html>");
  /* no ETag on either side (another host): written, later */
  const plain = loadSW(async () => basic("<html>p</html>"), [["/hq", basic("<html>p</html>")]]);
  const b = plain.ask("/hq", "navigate"); await b.promise; await flush();
  assert.equal(plain.timers.filter((t) => t.ms === 4000).length, 1);
  /* an error or a redirect is never kept over the good copy */
  const bad = loadSW(async () => new Response("no", { status: 500 }), [["/hq", basic("<html>good</html>")]]);
  const c = bad.ask("/hq", "navigate"); await c.promise; await flush();
  assert.equal(bad.timers.filter((t) => t.ms === 4000).length, 0);
});

test("offline: the page and a script still come from the copy", async () => {
  const sw = loadSW(() => Promise.reject(new Error("offline")), [["/hq", basic("<html>kept</html>")], ["/js/hq.js?v=" + V, basic("kept script")]]);
  assert.equal(await (await sw.ask("/hq", "navigate").promise).text(), "<html>kept</html>");
  assert.equal(await (await sw.ask("/js/hq.js?v=" + V).promise).text(), "kept script");
});

test("a new worker sweeps the scripts of an earlier hash out of the cache; the page, the manifest and this hash stay", async () => {
  const mine = "/js/hq.js?v=" + V;
  const sw = loadSW(async () => basic("x"), [["/hq", basic("p")], ["/hq.webmanifest", basic("m")], [mine, basic("now")], ["/js/hq.js?v=0123456789ab", basic("old")], ["/js/hq-lib.js?v=0123456789ab", basic("old")]]);
  let gate = null;
  sw.handlers.activate({ waitUntil(p) { gate = p; } });
  await gate;
  assert.deepEqual(sw.deleted.sort(), ["/js/hq-lib.js?v=0123456789ab", "/js/hq.js?v=0123456789ab"]);
  assert.deepEqual([...sw.store.keys()].sort(), ["/hq", "/hq.webmanifest", mine].sort());
});

/* ================= 8. the scripts are named at the top of the page ================= */

test("the 15 scripts are preloaded from the head, the same addresses in the same order as the script tags at the bottom", () => {
  const pre = [...PAGE.matchAll(/<link rel="preload" as="script" href="(js\/[^"]+)">/g)].map((m) => "/" + m[1]);
  assert.deepEqual(pre, SCRIPTS);
  assert.equal(pre.length, 15);
  for (const u of pre) assert.match(u, new RegExp("\\?v=" + V + "$"), "the same hash as the helper's list, so each comes out of its copy");
  assert.ok(PAGE.indexOf('<link rel="preload" as="script"') < PAGE.indexOf("<style>"), "before the page's styles: the first thing the browser reads");
  assert.ok(PAGE.lastIndexOf('<link rel="preload" as="script"') < PAGE.indexOf("</head>"));
  /* the script tags themselves are as they were: deferred, at the end */
  assert.equal(SCRIPTS.length, 15);
});

/* ================= 9. motion: the first numbers are the first answer drawn ================= */

test("js/hq-motion.js: the view enters again at the first hq:landed, and the end of the refresh replays nothing", () => {
  assert.match(MOTION, /D\.addEventListener\("hq:refreshed", function \(\) \{ placePill\(\); firstNumbers\(\); \}\);/);
  assert.match(MOTION, /D\.addEventListener\("hq:landed", firstNumbers\);/);
  const first = fnSource(MOTION, "firstNumbers");
  assert.match(first, /if \(!firstData\) return;/);
  assert.match(first, /if \(v === lastView && lastPlayed && lastFull\) return;/, "a view that came in drawn from the kept copies does not enter again");
});
