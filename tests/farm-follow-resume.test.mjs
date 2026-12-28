/* HQ › Farm: Resume follows (28 Dec 2026). Luke: "yes build the resume follows button". farm-link can stop an account's
   follows by itself (a warning on screen, a follow it couldn't confirm) while HQ's Follows switch is on; only a whole
   account Resume cleared it, and HQ never showed it. What it pins (netlify/lib/farm.mjs, js/hq-edits.js):
   - sync accounts[].followStopped {reason, at}|null is cleaned and stored; an older farm-link that doesn't send it
     stores nothing; the overview and the account show it as followStop {reason, at, pending};
   - POST farm/follows/resume {account} queues one follow_resume command (never two), handed to farm-link on sync;
     pending until farm-link acks it and reports the stop gone; refused for an unknown or never-farmed account;
   - the page: Settings › Follows has a "Follows stopped" row with Resume follows; Home's Needs you has the line with
     the button beside it; after the press it says it is waiting, with no button.
   Every name and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const TZ = "Europe/Dublin";
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const LOGINS = memoryDesk();
const TT = "tiktok:made_up_old_id", IG = "instagram:made_up_b";
const PHONE = "00008101-0000000000000AAA";
const REASON = "Follow result unconfirmed. Review this session before resuming.";
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];

async function call(path, { method = "GET", body, store, worker = false } = {}) {
  const h = worker ? { authorization: "Bearer " + WORKER } : { cookie: "__Host-bs_admin=" + (await makeSession(ADMIN, NOW)) };
  if (!worker && method === "POST") h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  let j = null; try { j = JSON.parse(await res.text()); } catch {}
  return { s: res.status, j };
}
const acc = (id, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page: null, enabled: true, phone: PHONE, ...o });
async function farmStore() {
  const store = memoryDesk();
  /* the id stayed when the handle changed on the phone: HQ shows the handle it keeps */
  await store.setJSON(F.SETTINGS, { timezone: TZ, tzMoved: true, accounts: [acc(TT, { handle: "made_up_new_handle", follow: { on: true, perWeek: 5, fromDay: 8 } }), acc(IG)] });
  return store;
}
const syncBody = (stops, acks = []) => ({ phones: [{ udid: PHONE, model: "iPhone 12", online: true }], acks,
  accounts: [TT, IG].map((id) => ({ id, status: "posting", warmDay: 9, ...(id in stops ? { followStopped: stops[id] } : {}) })) });
const rowOf = async (store, id) => (await F.overview(store, NOW)).accounts.find((a) => a.id === id);

test("cleanFollowStop: a reason and a time, or nothing", () => {
  assert.deepEqual(F.cleanFollowStop({ reason: REASON, at: NOW - 1000 }, NOW), { reason: REASON, at: NOW - 1000 });
  assert.deepEqual(F.cleanFollowStop({ reason: "  x\u0000y ", at: null }, NOW), { reason: "x y", at: null });
  assert.deepEqual(F.cleanFollowStop({ reason: "r", at: "soon" }, NOW), { reason: "r", at: null });
  assert.deepEqual(F.cleanFollowStop({ reason: "r", at: NOW + 86400000 }, NOW), { reason: "r", at: null }, "never in the future");
  assert.equal(F.cleanFollowStop({ reason: "z".repeat(900) }, NOW).reason.length, 300);
  for (const v of [null, undefined, "stopped", ["x"], {}, { reason: "" }, { reason: "   " }, { at: NOW }]) assert.equal(F.cleanFollowStop(v, NOW), null, JSON.stringify(v));
});

test("sync stores the follow stop; the overview and the account show it; an older farm-link stores nothing", async () => {
  const store = await farmStore();
  await F.sync(store, syncBody({ [TT]: { reason: REASON, at: NOW - 3600000 }, [IG]: null }), NOW);
  assert.deepEqual((await rowOf(store, TT)).followStop, { reason: REASON, at: NOW - 3600000, pending: false });
  assert.equal((await rowOf(store, IG)).followStop, null);
  assert.deepEqual((await F.account(store, TT, NOW)).account.followStop, { reason: REASON, at: NOW - 3600000, pending: false });
  await F.sync(store, syncBody({}), NOW + 1000);
  assert.equal((await rowOf(store, TT)).followStop, null, "a sync without the key (an older farm-link) shows nothing");
});

test("Resume follows: one follow_resume command, pending until farm-link acks it and reports the stop gone", async () => {
  const store = await farmStore();
  await F.sync(store, syncBody({ [TT]: { reason: REASON, at: NOW - 60000 } }), NOW);
  let r = await call("/api/edits/farm/follows/resume", { method: "POST", store, body: { account: TT } });
  assert.equal(r.s, 200);
  assert.equal(r.j.ok, true);
  assert.equal(r.j.pending, true);
  const first = r.j.command;
  r = await call("/api/edits/farm/follows/resume", { method: "POST", store, body: { account: TT } });
  assert.equal(r.j.command, first, "a second press doesn't queue a second command");
  const cmds = (await store.get(F.COMMANDS ?? "farm/commands.json", { type: "json" })).items.filter((c) => c.type === "follow_resume");
  assert.deepEqual(cmds.map((c) => [c.account, c.id]), [[TT, first]]);
  const row = await rowOf(store, TT);
  assert.equal(row.followStop.pending, true);
  assert.equal(row.followStop.reason, REASON);
  /* the farm is handed it */
  const out = await F.sync(store, syncBody({ [TT]: { reason: REASON, at: NOW - 60000 } }), NOW + 1000);
  assert.ok(out.commands.some((c) => c.id === first && c.type === "follow_resume" && c.account === TT));
  /* farm-link cleared it: the next sync acks the command and says the stop is gone */
  await F.sync(store, syncBody({ [TT]: null }, [first]), NOW + 61000);
  assert.equal((await rowOf(store, TT)).followStop, null);
  const after = await F.sync(store, syncBody({ [TT]: null }), NOW + 62000);
  assert.ok(!after.commands.some((c) => c.type === "follow_resume"));
  /* a later stop shows again, not pending */
  await F.sync(store, syncBody({ [TT]: { reason: "Stopped: the account is restricted", at: NOW + 70000 } }), NOW + 120000);
  assert.deepEqual((await rowOf(store, TT)).followStop, { reason: "Stopped: the account is restricted", at: NOW + 70000, pending: false });
  /* the pause and the settings are untouched */
  const s = (await store.get(F.SETTINGS, { type: "json" })).accounts.find((a) => a.id === TT);
  assert.equal(!!s.paused, false);
  assert.equal(s.follow.on, true);
});

test("Resume follows is refused for a missing, unknown or never-farmed account", async () => {
  const store = await farmStore();
  await assert.rejects(F.followResume(store, {}, NOW), /Which account/);
  await assert.rejects(F.followResume(store, { account: "tiktok:not_here" }, NOW), /isn't on the farm/);
  await assert.rejects(F.followResume(store, { account: "instagram:badscandal" }, NOW), /never run by the farm/);
  const r = await call("/api/edits/farm/follows/resume", { method: "POST", store, worker: true, body: { account: TT } });
  assert.notEqual(r.s, 200, "the farm's own key can't press it");
});

/* ---------- the page ---------- */
function page() {
  const m = {}, posted = [];
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { me: { name: "Luke", role: "admin", owner: true }, postJSON: (url, body) => { posted.push({ url, body }); return Promise.resolve({ s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return win.HQEdits;
}
const ACC = { id: TT, platform: "tiktok", handle: "made_up_new_handle", status: "posting", warming: F.defaultWarming(), posting: { on: true },
  follow: { on: true, perWeek: 5, fromDay: 8 }, engage: F.defaultEngage(), trackOnly: false };

test("page: Settings › Follows says follows stopped and why, with Resume follows; pending has no button", () => {
  const H = page();
  assert.doesNotMatch(H.accFarmSetHtml(ACC), /Follows stopped|data-fmfollowresume/);
  assert.doesNotMatch(H.accFarmSetHtml({ ...ACC, followStop: null }), /Follows stopped/);
  const html = H.accFarmSetHtml({ ...ACC, followStop: { reason: REASON, at: NOW - 60000, pending: false } });
  assert.match(html, /<b>Follows stopped<\/b> <span class="fmpill s-warn">Stopped<\/span>/);
  assert.match(html, /Follow result unconfirmed\. Review this session before resuming\./);
  assert.match(html, /<button type="button" class="copybtn" data-fmfollowresume="tiktok:made_up_old_id">Resume follows<\/button>/);
  assert.ok(html.indexOf("Follows stopped") > html.indexOf("<b>Follows</b>"), "right after the Follows row");
  const wait = H.accFarmSetHtml({ ...ACC, followStop: { reason: REASON, at: null, pending: true } });
  assert.match(wait, /Resuming/);
  assert.match(wait, /Resume sent: waiting for the farm to pick it up\./);
  assert.doesNotMatch(wait, /data-fmfollowresume|undefined|NaN|null/);
  assert.match(H.accFarmSetHtml({ ...ACC, followStop: { reason: "<b>x</b>" } }), /&lt;b&gt;x&lt;\/b&gt;/, "the reason is escaped");
  assert.doesNotMatch(H.accFarmSetHtml({ ...ACC, platform: "youtube", followStop: { reason: REASON } }), /Follows stopped/);
});

test("page: Home's Needs you has the line with the account's handle and the Resume follows button", () => {
  const H = page(), st = H.state();
  const farmAcc = { ...ACC, enabled: true, phone: PHONE, followStop: { reason: REASON, at: NOW - 60000, pending: false } };
  st.farm = { now: Date.now(), online: true, lastSync: Date.now(), accounts: [farmAcc], phones: [], schedule: [] };
  const line = H.homeNeeds().find((n) => /Follows stopped/.test(n.text));
  assert.ok(line, "a Needs you line");
  assert.match(line.text, /@made_up_new_handle/);
  assert.doesNotMatch(line.text, /made_up_old_id/);
  assert.match(line.text, /Follows stopped: Follow result unconfirmed\. Review this session before resuming\./);
  assert.match(line.act, /data-fmfollowresume="tiktok:made_up_old_id"[^>]*>Resume follows<\/button>/);
  const html = H.homeHtml();
  assert.match(html, /<li class="hmneedact"><button type="button" class="hmneed n-warn" data-fmacc="tiktok:made_up_old_id">/);
  assert.match(html, /<\/button><button type="button" class="copybtn" data-fmfollowresume="tiktok:made_up_old_id"/, "two sibling buttons, never one inside the other");
  farmAcc.followStop = { reason: REASON, at: NOW - 60000, pending: true };
  const wait = H.homeNeeds().find((n) => /Follows stopped/.test(n.text));
  assert.match(wait.text, /Resume sent: waiting for the farm\./);
  assert.ok(!wait.act);
  assert.notEqual(wait.key, line.key, "a cleared line comes back when its state changes");
  farmAcc.followStop = null;
  assert.ok(!H.homeNeeds().some((n) => /Follows stopped/.test(n.text)));
});
