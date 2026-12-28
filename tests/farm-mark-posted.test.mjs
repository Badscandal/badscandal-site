/* HQ › Farm: Mark posted (28 Dec 2026). Luke: a TikTok post said "needs check" and only offered Retry, which posts it
   twice if it is live. What it pins (netlify/lib/farm.mjs, netlify/functions/edits.mjs, js/hq-edits.js):
   - POST farm/markposted {item} queues one mark_posted command {item, account, edit} (never two) for a post that needs a
     check (failed + verified unknown, or not visible); refused for a waiting, posted or plain failed post, an unknown
     item, and the farm's own key;
   - the row says marking: true while it waits; farm-link's next sync (posted, verified reported) makes it posted;
   - the page: beside Retry, "Mark posted" -> "Sure? It's on the app" -> "Marking posted…" (Retry disabled).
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
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const LOGINS = memoryDesk();
const TT = "tiktok:made_up_queen";
const PHONE = "00008101-0000000000000AAA";
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];

async function call(path, { method = "GET", body, store, worker = false } = {}) {
  const h = worker ? { authorization: "Bearer " + WORKER } : { cookie: "__Host-bs_admin=" + (await makeSession(ADMIN, NOW)) };
  if (!worker && method === "POST") h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  let j = null; try { j = JSON.parse(await res.text()); } catch {}
  return { s: res.status, j };
}
const AT = NOW - 3 * 3600000;
const post = (id, o = {}) => ({ id, account: TT, platform: "tiktok", edit: "made-up-edit-" + id, day: "2026-12-28", at: AT, caption: "made up",
  status: "failed", verified: "unknown", note: "Post was tapped but not seen on the profile. Check the profile: if it isn't there, Retry.", createdAt: AT - 86400000, ...o });
async function farmStore() {
  const store = memoryDesk();
  await store.setJSON(F.SETTINGS, { timezone: "Europe/Dublin", tzMoved: true, accounts: [{ id: TT, platform: "tiktok", handle: "made_up_queen", page: null, enabled: true, phone: PHONE }] });
  await store.setJSON(F.POSTS, { items: [post("pcheck01"), post("pnotvis01", { status: "not_visible", verified: "not_visible", postedAt: AT }),
    post("pfail01", { verified: "" }), post("pwait01", { status: "scheduled", verified: "", at: NOW + 3600000 }),
    post("pdone01", { status: "posted", verified: "reported", postedAt: AT })] });
  return store;
}
const cmds = async (store) => ((await store.get(F.COMMANDS, { type: "json" })) || { items: [] }).items.filter((c) => c.type === "mark_posted");
const rowOf = async (store, id) => (await F.overview(store, NOW)).schedule.find((r) => r.id === id);

test("Mark posted: one mark_posted command for a post that needs a check, marking until the farm reports it posted", async () => {
  const store = await farmStore();
  let r = await call("/api/edits/farm/markposted", { method: "POST", store, body: { item: "pcheck01" } });
  assert.equal(r.s, 200);
  assert.deepEqual([r.j.ok, r.j.item, r.j.pending], [true, "pcheck01", true]);
  const first = r.j.command;
  r = await call("/api/edits/farm/markposted", { method: "POST", store, body: { item: "pcheck01" } });
  assert.equal(r.j.command, first, "a second press doesn't queue a second command");
  const c = await cmds(store);
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].id, c[0].type, c[0].item, c[0].account, c[0].edit], [first, "mark_posted", "pcheck01", TT, "made-up-edit-pcheck01"]);
  assert.equal((await rowOf(store, "pcheck01")).marking, true);
  assert.equal((await rowOf(store, "pfail01")).marking, undefined);
  /* the farm is handed it, then reports the post posted (verified reported) and acks it */
  const sched = (status) => [{ id: "pcheck01", account: TT, kind: "post", at: AT, status, note: status === "posted" ? "Marked posted in HQ" : undefined }];
  const out = await F.sync(store, { phones: [], accounts: [{ id: TT, status: "posting" }], schedule: sched("failed") }, NOW + 1000);
  assert.ok(out.commands.some((x) => x.id === first && x.type === "mark_posted" && x.item === "pcheck01"));
  await F.sync(store, { phones: [], accounts: [{ id: TT, status: "posting" }], schedule: sched("posted"), acks: [first],
    posts: [{ item: "pcheck01", account: TT, edit: "made-up-edit-pcheck01", postedAt: AT + 60000, verified: "reported" }] }, NOW + 61000);
  const it = ((await store.get(F.POSTS, { type: "json" })).items).find((x) => x.id === "pcheck01");
  assert.deepEqual([it.status, it.verified, it.postedAt, it.note], ["posted", "reported", AT + 60000, "Marked posted in HQ"]);
  assert.equal((await cmds(store)).length, 0);
  const row = await rowOf(store, "pcheck01");
  assert.equal(row.marking, undefined);
  assert.equal(row.status, "posted");
});

test("Mark posted also takes a not visible post; refuses a waiting, posted, plain failed or unknown item", async () => {
  const store = await farmStore();
  assert.equal((await F.markPostedHand(store, { item: "pnotvis01" }, NOW)).pending, true);
  await assert.rejects(F.markPostedHand(store, {}, NOW), /Which item/);
  await assert.rejects(F.markPostedHand(store, { item: "pnothere1" }, NOW), /Only a post from HQ/);
  for (const id of ["pwait01", "pdone01", "pfail01"]) await assert.rejects(F.markPostedHand(store, { item: id }, NOW), /needs a check/, id);
  assert.deepEqual((await cmds(store)).map((c) => c.item), ["pnotvis01"]);
  const r = await call("/api/edits/farm/markposted", { method: "POST", store, worker: true, body: { item: "pcheck01" } });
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
const row = (o = {}) => ({ id: "pcheck01", kind: "post", hq: true, account: TT, platform: "tiktok", day: "2026-12-28", at: AT, status: "failed", verified: "unknown", edit: "made-up.mp4", caption: "made up", ...o });

test("page: a post that needs a check has Mark posted beside Retry, two presses, then Marking posted…", () => {
  const H = page(), st = H.state();
  const html = H.schedRowHtml(row(), false);
  assert.match(html, /data-fmretry="pcheck01" data-needscheck="1">Retry<\/button><button type="button" class="copybtn" data-fmmark="pcheck01">Mark posted<\/button>/);
  assert.match(H.schedRowHtml(row({ status: "not_visible", verified: "not_visible" }), false), /data-fmmark="pcheck01">Mark posted</);
  st.fMark = "pcheck01";
  const sure = H.schedRowHtml(row(), false);
  assert.match(sure, /<button type="button" class="copybtn" data-fmmarkyes="pcheck01">Sure\? It’s on the app<\/button>/);
  assert.doesNotMatch(sure, /data-fmmark="/);
  st.fMark = "";
  const wait = H.schedRowHtml(row({ marking: true }), false);
  assert.match(wait, /<span class="dmeta">Marking posted…<\/span>/);
  assert.match(wait, /data-fmretry="pcheck01" data-needscheck="1" disabled>Retry/);
  assert.doesNotMatch(wait, /data-fmmark(yes)?=/);
  /* only a post that needs a check */
  for (const o of [{ verified: "" }, { status: "posted", verified: "reported", postedAt: AT }, { status: "scheduled", verified: "", at: Date.now() + 3600000 }, { hq: false }])
    assert.doesNotMatch(H.schedRowHtml(row(o), false), /data-fmmark/, JSON.stringify(o));
  assert.doesNotMatch(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8").match(/data-fmmarkyes"\)\) \{[^\n]*/)[0], /confirm\(|alert\(/, "no browser dialog");
});
