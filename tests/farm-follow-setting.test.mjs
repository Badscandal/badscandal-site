/* HQ › Accounts › Settings: Follows and Engagement (19 Dec 2026). Luke: follows are "5 per week after day 8 of warming"
   and "there should be an option to disable follows in the settings of the accounts section". The phone follows creators
   it meets in its normal sessions; the typed follow list is optional. What it pins (netlify/lib/farm.mjs, js/hq-edits.js):
   - follow {on, perWeek 0-7 (5), fromDay 1-60 (8)}: cleaned and clamped; off unless turned on;
   - a setting saved before ({on, perDay, fromDay}) still reads: perDay is dropped, on is kept only when it was true;
   - engage {on (true), comments (false)}: comments never reach the phone as on while engagement is off;
   - both are saved by POST farm/settings, shown in the overview and the account, and sent to farm-link on sync;
   - the page: a Follows row (pill, per week, on / off), an Engagement row, a Comments row; track only follows nobody.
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

const NOW = Date.parse("2026-12-19T12:00:00Z");
const TZ = "Europe/Dublin";
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const LOGINS = memoryDesk();
const TT = "tiktok:made_up_a", IG = "instagram:made_up_b", OLD = "tiktok:made_up_old";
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
const acc = (id, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page: null, enabled: true, phone: PHONE, ...o });
async function farmStore(accounts) {
  const store = memoryDesk();
  await store.setJSON(F.SETTINGS, { timezone: TZ, tzMoved: true, accounts });
  return store;
}
const syncBody = (ids) => ({ phones: [{ udid: PHONE, model: "iPhone 12", online: true }], accounts: ids.map((id) => ({ id, status: "warming", warmDay: 3 })) });
const sent = (out, id) => out.settings.accounts.find((a) => a.id === id);

test("follow: the defaults, cleaning and clamping", () => {
  assert.deepEqual(F.defaultFollow(), { on: false, perWeek: 5, fromDay: 8 });
  assert.deepEqual(F.cleanFollow(), { on: false, perWeek: 5, fromDay: 8 });
  assert.deepEqual(F.cleanFollow(null, null), { on: false, perWeek: 5, fromDay: 8 });
  assert.deepEqual(F.cleanFollow({ on: true }), { on: true, perWeek: 5, fromDay: 8 });
  assert.deepEqual(F.cleanFollow({ on: true, perWeek: 3, fromDay: 10 }), { on: true, perWeek: 3, fromDay: 10 });
  /* clamped: 0-7 a week, day 1-60, whole numbers */
  assert.deepEqual(F.cleanFollow({ perWeek: 99, fromDay: 0 }), { on: false, perWeek: 7, fromDay: 1 });
  assert.deepEqual(F.cleanFollow({ perWeek: -4, fromDay: 500 }), { on: false, perWeek: 0, fromDay: 60 });
  assert.deepEqual(F.cleanFollow({ perWeek: "2", fromDay: "9.4" }), { on: false, perWeek: 2, fromDay: 9 });
  assert.equal(F.cleanFollow({ perWeek: 0 }).perWeek, 0, "0 a week is allowed");
  /* anything that isn't a number or a true/false keeps what was saved */
  const base = { on: true, perWeek: 2, fromDay: 12 };
  assert.deepEqual(F.cleanFollow({ on: "yes", perWeek: "lots", fromDay: null }, base), base);
  assert.deepEqual(F.cleanFollow({ perWeek: "" }, base), base);
  assert.deepEqual(F.cleanFollow("on", base), base);
  assert.deepEqual(F.cleanFollow(["on"], base), base);
  /* one part changed, the rest kept; nothing else is stored */
  assert.deepEqual(F.cleanFollow({ on: false }, base), { on: false, perWeek: 2, fromDay: 12 });
  assert.deepEqual(F.cleanFollow({ perWeek: 4, handles: ["x"], perDay: 9 }, base), { on: true, perWeek: 4, fromDay: 12 });
  /* only a real true is on */
  assert.equal(F.cleanFollow({}, { on: 1 }).on, false);
  assert.equal(F.cleanFollow({}, { on: "true" }).on, false);
});

test("engage: quiet engagement on, comments off, until turned on", () => {
  assert.deepEqual(F.defaultEngage(), { on: true, comments: false });
  assert.deepEqual(F.cleanEngage(), { on: true, comments: false });
  assert.deepEqual(F.cleanEngage({ comments: true }), { on: true, comments: true });
  assert.deepEqual(F.cleanEngage({ on: false }), { on: false, comments: false });
  assert.deepEqual(F.cleanEngage({ on: "no", comments: "yes" }), { on: true, comments: false }, "only true / false count");
  assert.deepEqual(F.cleanEngage({ comments: 1 }, { on: false, comments: false }), { on: false, comments: false });
  assert.deepEqual(F.cleanEngage({ on: true, extra: 1 }, { on: false, comments: true }), { on: true, comments: true });
  assert.deepEqual(F.cleanEngage("x", { on: false, comments: true }), { on: false, comments: true });
});

test("an account saved before: perDay is dropped, follows stay off unless they were on, engagement gets its defaults", async () => {
  const store = await farmStore([
    acc(TT, { follow: { on: true, perDay: 1, fromDay: 8 } }),
    acc(IG, { follow: { on: false, perDay: 1, fromDay: 8 } }),
    acc(OLD),   /* saved before there was any follow setting */
  ]);
  const s = await F.readSettings(store);
  const by = (id) => s.accounts.find((a) => a.id === id);
  assert.deepEqual(by(TT).follow, { on: true, perWeek: 5, fromDay: 8 });
  assert.deepEqual(by(IG).follow, { on: false, perWeek: 5, fromDay: 8 });
  assert.deepEqual(by(OLD).follow, { on: false, perWeek: 5, fromDay: 8 });
  for (const id of [TT, IG, OLD]) {
    assert.equal("perDay" in by(id).follow, false, id);
    assert.deepEqual(by(id).engage, { on: true, comments: false }, id);
  }
  /* and that is what farm-link is sent, before anything is saved again */
  const out = await F.sync(store, syncBody([TT, IG, OLD]), NOW);
  assert.deepEqual(sent(out, TT).follow, { on: true, perWeek: 5, fromDay: 8 });
  assert.deepEqual(sent(out, OLD).follow, { on: false, perWeek: 5, fromDay: 8 });
  assert.deepEqual(sent(out, OLD).engage, { on: true, comments: false });
});

test("saveSettings: follow and engage are saved clamped, a part at a time, and nothing else moves", async () => {
  const store = await farmStore([acc(TT)]);
  let r = await F.saveSettings(store, { account: TT, follow: { on: true } }, NOW);
  assert.deepEqual(r.account.follow, { on: true, perWeek: 5, fromDay: 8 });
  assert.equal(r.replanned, undefined, "posts are not planned again for a follow change");
  r = await F.saveSettings(store, { account: TT, follow: { perWeek: 40, fromDay: -3 } }, NOW);
  assert.deepEqual(r.account.follow, { on: true, perWeek: 7, fromDay: 1 }, "clamped; on kept");
  r = await F.saveSettings(store, { account: TT, follow: { perWeek: 2, fromDay: 8 }, engage: { comments: true } }, NOW);
  assert.deepEqual(r.account.follow, { on: true, perWeek: 2, fromDay: 8 });
  assert.deepEqual(r.account.engage, { on: true, comments: true });
  r = await F.saveSettings(store, { account: TT, follow: { on: false } }, NOW);
  assert.deepEqual(r.account.follow, { on: false, perWeek: 2, fromDay: 8 }, "off keeps the numbers");
  /* a change somewhere else leaves both alone; junk is ignored */
  r = await F.saveSettings(store, { account: TT, trackOnly: true, follow: "on", engage: 1 }, NOW);
  assert.deepEqual(r.account.follow, { on: false, perWeek: 2, fromDay: 8 });
  assert.deepEqual(r.account.engage, { on: true, comments: true });
  const saved = (await F.readSettings(store)).accounts[0];
  assert.deepEqual(saved.follow, { on: false, perWeek: 2, fromDay: 8 });
  assert.deepEqual(saved.engage, { on: true, comments: true });
  /* 2 Jan 2027 (Luke: "follows those can always be on with new accounts"): a new account starts with follows on from
     day 1, quiet engagement on, comments off */
  r = await F.saveSettings(store, { account: IG }, NOW);
  assert.deepEqual(r.account.follow, { on: true, perWeek: 5, fromDay: 1 });
  assert.deepEqual(r.account.engage, { on: true, comments: false });
});

test("the settings endpoint to farm-link: what Luke saves is what the next sync is sent; the overview and the account show it", async () => {
  const store = await farmStore([acc(TT), acc(IG)]);
  let r = await call("/api/edits/farm/settings", { method: "POST", store, body: { account: TT, follow: { on: true, perWeek: 3 }, engage: { on: true, comments: true } } });
  assert.equal(r.s, 200);
  assert.deepEqual(r.j.account.follow, { on: true, perWeek: 3, fromDay: 8 });
  assert.deepEqual(r.j.account.engage, { on: true, comments: true });
  r = await call("/api/edits/farm/sync", { method: "POST", store, worker: true, body: syncBody([TT, IG]) });
  assert.equal(r.s, 200);
  assert.deepEqual(sent(r.j, TT).follow, { on: true, perWeek: 3, fromDay: 8 });
  assert.deepEqual(sent(r.j, TT).engage, { on: true, comments: true });
  assert.deepEqual(sent(r.j, IG).follow, { on: false, perWeek: 5, fromDay: 8 }, "the other account is untouched");
  assert.deepEqual(sent(r.j, IG).engage, { on: true, comments: false });
  assert.equal(sent(r.j, TT).trackOnly, false);
  /* the page reads the same */
  const o = await call("/api/edits/farm/overview", { store });
  assert.deepEqual(o.j.accounts.find((a) => a.id === TT).follow, { on: true, perWeek: 3, fromDay: 8 });
  assert.deepEqual(o.j.accounts.find((a) => a.id === TT).engage, { on: true, comments: true });
  const a = await call("/api/edits/farm/account?id=" + encodeURIComponent(TT), { store });
  assert.deepEqual(a.j.account.follow, { on: true, perWeek: 3, fromDay: 8 });
  assert.deepEqual([a.j.follow.on, a.j.follow.perWeek, a.j.follow.fromDay], [true, 3, 8]);
  assert.equal("perDay" in a.j.follow, false);
  /* follows turned off: the very next sync says off */
  await call("/api/edits/farm/settings", { method: "POST", store, body: { account: TT, follow: { on: false } } });
  r = await call("/api/edits/farm/sync", { method: "POST", store, worker: true, body: syncBody([TT, IG]) });
  assert.deepEqual(sent(r.j, TT).follow, { on: false, perWeek: 3, fromDay: 8 });
  /* engagement off: comments are not sent as on, though the choice is kept for when it is back on */
  await call("/api/edits/farm/settings", { method: "POST", store, body: { account: TT, engage: { on: false } } });
  r = await call("/api/edits/farm/sync", { method: "POST", store, worker: true, body: syncBody([TT, IG]) });
  assert.deepEqual(sent(r.j, TT).engage, { on: false, comments: false });
  assert.deepEqual((await F.readSettings(store)).accounts.find((x) => x.id === TT).engage, { on: false, comments: true });
  /* someone who isn't signed in can't change it */
  const req = new Request(ORIGIN + "/api/edits/farm/settings", { method: "POST", headers: { origin: ORIGIN }, body: JSON.stringify({ account: TT, follow: { on: true } }) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  assert.ok(res.status === 401 || res.status === 403 || res.status === 404, "refused: " + res.status);
  assert.equal((await F.readSettings(store)).accounts.find((x) => x.id === TT).follow.on, false);
});

test("the follow list is optional: saving it no longer turns follows on or off; track only is still told to the phone", async () => {
  const store = await farmStore([acc(TT), acc(IG, { follow: { on: true, perWeek: 4, fromDay: 8 } })]);
  await F.sync(store, syncBody([TT, IG]), NOW);
  const r = await F.saveFollows(store, { account: TT, handles: "@some_page\n@other_page" }, NOW);
  assert.equal(r.waiting, 2);
  await F.saveFollows(store, { account: IG, handles: "" }, NOW);
  let out = await F.sync(store, syncBody([TT, IG]), NOW);
  assert.equal(sent(out, TT).follow.on, false, "a list does not switch follows on");
  assert.deepEqual(sent(out, IG).follow, { on: true, perWeek: 4, fromDay: 8 }, "an empty list does not switch them off");
  assert.equal(out.commands.filter((c) => c.type === "follow_list").length, 2, "the list still goes to the phone");
  await F.saveSettings(store, { account: IG, trackOnly: true }, NOW);
  out = await F.sync(store, syncBody([TT, IG]), NOW);
  assert.equal(sent(out, IG).trackOnly, true);
  assert.equal((await F.account(store, IG, NOW)).follow.on, false, "the page is told it follows nobody");
  await assert.rejects(F.saveFollows(store, { account: IG, handles: "someone" }, NOW), /Track only/);
});

/* ---------- the page ---------- */
function page(o = {}) {
  const m = {}, posted = [];
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: !!o.sample, me: { name: "Luke", role: "admin", owner: true }, postJSON: (url, body) => { posted.push({ url, body }); return Promise.resolve({ s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return win.HQEdits;
}
const ACC = { id: TT, platform: "tiktok", handle: "made_up_a", status: "posting", warming: F.defaultWarming(), posting: { on: true, posts: 1, everyDays: 7 }, follow: F.defaultFollow(), engage: F.defaultEngage(), trackOnly: false };

test("page: the Follows row (pill, per week 0-7, on / off) says the setting in plain words", () => {
  const H = page();
  const off = H.accFarmSetHtml(ACC);
  assert.match(off, /<b>Follows<\/b> <span class="fmpill ">Off<\/span>/);
  assert.match(off, /Follows nobody\. When on, it follows 3 to 5 creators in its niche a week that it meets while scrolling, from day 8 on the farm\./);
  assert.match(off, /<button type="button" class="copybtn" data-fmfollow="on">Turn follows on<\/button>/);
  assert.match(off, /<label>Per week <select data-fmfollowweek="1" aria-label="Follows per week">(<option value="[0-4]">[0-4]<\/option>){5}<option value="5" selected>5<\/option><option value="6">6<\/option><option value="7">7<\/option><\/select><\/label>/);
  const on = H.accFarmSetHtml({ ...ACC, follow: { on: true, perWeek: 5, fromDay: 8 } });
  assert.match(on, /<b>Follows<\/b> <span class="fmpill s-ok">On<\/span><small class="dmeta"> Follows 3 to 5 creators in its niche a week that it meets while scrolling, from day 8 on the farm\.<\/small>/);
  assert.match(on, /data-fmfollow="off">Turn follows off<\/button>/);
  const one = H.accFarmSetHtml({ ...ACC, follow: { on: true, perWeek: 1, fromDay: 10 } });
  assert.match(one, /Follows 1 creator in its niche a week that it meets while scrolling, from day 10 on the farm\./);
  assert.match(one, /<option value="1" selected>1<\/option>/);
  assert.match(H.accFarmSetHtml({ ...ACC, follow: { on: true, perWeek: 0, fromDay: 8 } }), /Set to 0 a week: follows nobody\./);
  /* the row sits with the other switches, in the same look as Track only */
  assert.ok(on.indexOf("<b>Track only</b>") < on.indexOf("<b>Follows</b>") && on.indexOf("<b>Follows</b>") < on.indexOf("<b>Posting</b>"));
  assert.doesNotMatch(on, /Follows (on|off)\.<\/p>/, "the old words under Warm-up are gone");
  /* an account as it was saved before (perDay, no engage) draws with the defaults */
  const old = H.accFarmSetHtml({ ...ACC, follow: { on: true, perDay: 1, fromDay: 8 }, engage: undefined });
  assert.match(old, /Follows 3 to 5 creators in its niche a week/);
  assert.match(old, /<b>Engagement<\/b> <span class="fmpill s-ok">On/);
  assert.doesNotMatch(H.accFarmSetHtml({ ...ACC, follow: undefined }), /undefined|NaN/);
});

test("page: track only follows nobody, with nothing to switch", () => {
  const H = page();
  const t = H.accFarmSetHtml({ ...ACC, trackOnly: true, follow: { on: true, perWeek: 5, fromDay: 8 } });
  assert.match(t, /<b>Follows<\/b> <span class="fmpill ">Off<\/span><small class="dmeta"> Track only: this account follows nobody\.<\/small>/);
  assert.doesNotMatch(t, /data-fmfollow=|data-fmfollowweek=/);
});

test("page: Engagement on / off, and Comments off until turned on", () => {
  const H = page();
  const d = H.accFarmSetHtml(ACC);
  assert.match(d, /<b>Engagement<\/b> <span class="fmpill s-ok">On<\/span><small class="dmeta"> Allows optional actions during sessions\. Follows and comments also need their own switches\.<\/small>/);
  assert.match(d, /data-fmengage="off">Turn engagement off<\/button>/);
  assert.match(d, /<b>Comments<\/b> <span class="fmpill ">Off<\/span><small class="dmeta"> Codex drafts comments\. Off until you turn it on\.<\/small>/);
  assert.match(d, /data-fmcomments="on">Turn comments on<\/button>/);
  const c = H.accFarmSetHtml({ ...ACC, engage: { on: true, comments: true } });
  assert.match(c, /<b>Comments<\/b> <span class="fmpill s-warn">On<\/span><small class="dmeta"> Codex drafts comments\.<\/small>/);
  assert.match(c, /data-fmcomments="off">Turn comments off<\/button>/);
  const q = H.accFarmSetHtml({ ...ACC, engage: { on: false, comments: true } });
  assert.match(q, /<b>Engagement<\/b> <span class="fmpill ">Off<\/span>/);
  assert.match(q, /data-fmengage="on">Turn engagement on<\/button>/);
  assert.match(q, /<b>Comments<\/b> <span class="fmpill ">Off<\/span><small class="dmeta"> Codex drafts comments\. None are left while engagement is off\./);
});

test("page: each control sends its own part to farm/settings; the list is labelled optional", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.match(js, /if \(t\.hasAttribute\("data-fmfollow"\) && a\) \{ fSettings\(\{ follow: \{ on: g\("data-fmfollow"\) === "on" \} \}\); return; \}/);
  assert.match(js, /if \(t\.hasAttribute\("data-fmengage"\) && a\) \{ fSettings\(\{ engage: \{ on: g\("data-fmengage"\) === "on" \} \}\); return; \}/);
  assert.match(js, /if \(t\.hasAttribute\("data-fmcomments"\) && a\) \{ fSettings\(\{ engage: \{ comments: g\("data-fmcomments"\) === "on" \} \}\); return; \}/);
  assert.match(js, /if \(t\.hasAttribute\("data-fmfollowweek"\)\) \{ fSettings\(\{ follow: \{ perWeek: Number\(t\.value\) \} \}\); return; \}/);
  assert.match(js, /post\("farm\/settings", body\)/);
  const H = page(), st = H.state();
  st.farm = F.sample(NOW);
  const d = F.sampleAccount(NOW, "instagram:example_page");
  const f = H.followHtml(d);
  assert.match(f, /<h2 class="t-lbl">Specific accounts to follow, optional<\/h2>/);
  assert.match(f, /This list is saved for reference/);
  assert.doesNotMatch(f, /Follows are off for this account/, "the sample's Instagram account has follows on");
  const t = F.sampleAccount(NOW, "tiktok:example_page");
  /* 2 Jan 2027: a new account starts with follows on, so "off" is shown for one switched off */
  assert.match(H.followHtml({ ...t, account: { ...t.account, follow: { ...t.account.follow, on: false } } }), /Follows are off for this account\./);
  assert.match(H.followHtml({ ...t, account: { ...t.account, trackOnly: true } }), /Track only: this account follows nobody\./);
  /* the sample's settings tab shows the rows */
  st.acTab = "settings";
  const pg = H.accountPageHtml(d);
  assert.match(pg, /<b>Follows<\/b> <span class="fmpill s-ok">On/);
  assert.match(pg, /<b>Comments<\/b> <span class="fmpill ">Off/);
  st.acTab = ""; st.farm = null;
});

/* 25 Dec 2026 (Luke: "nothing happens when i press it"): the farm's click listener only reacts to buttons named in its
   closest() list, so every switch the listener handles must be in that list. */
test("page: the farm click listener reacts to every button it handles", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const at = js.indexOf('ev.target.closest("[data-fmacc],');
  assert.ok(at > 0);
  const end = js.indexOf("\n  });", at), body = js.slice(at, end);
  const sel = body.slice(0, body.indexOf(");"));
  const handled = [...new Set([...body.matchAll(/t\.hasAttribute\("(data-[a-z]+)"\)/g)].map((m) => m[1]))];
  for (const k of ["data-fmfollow", "data-fmengage", "data-fmcomments"]) assert.ok(handled.includes(k), k);
  for (const k of handled.filter((k) => k !== "data-needscheck")) assert.ok(sel.includes("[" + k + "]"), k + " is handled but the listener never sees it");
});
