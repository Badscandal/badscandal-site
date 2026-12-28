/* HQ › Farm: what the buttons send, and the page-side fixes from the HQ audit (28 Dec 2026). The page harnesses of
   farm-mark-posted and farm-follow-resume only read the drawn HTML; here the page's own click and change listeners are
   run. What it pins (js/hq-edits.js, js/hq.js):
   - Mark posted (two presses) sends farm/markposted {item}, then the row says Marking posted… with Retry disabled;
   - Resume follows sends farm/follows/resume {account};
   - Retry on a needs-check post without the tick says why (it used to do nothing); the tick is kept across a redraw and
     then Retry sends farm/retry {item, checkedAbsent: true};
   - a post marked posted by hand reads "Marked posted in HQ", not "Phone reported";
   - Accounts never shows a post whose time has passed as "Next": it says overdue beside the real next step;
   - Stop on an automatic batch (two presses) sends posts/auto-plan {stop, batch};
   - a new HQ version never reloads the page under Farm work in progress or an open dialog.
   Every name and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";

const NOW = Date.now(), H1 = 3600000;
const TT = "tiktok:made_up_queen";
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

function page(answer) {
  const m = {}, posted = [], listeners = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { me: { name: "Luke", role: "admin", owner: true }, postJSON: (url, body) => { posted.push({ url, body: JSON.parse(JSON.stringify(body)) }); return Promise.resolve(answer ? answer(url, body) : { s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  /* an element as the listeners see it: found by closest() when the selector names one of its attributes */
  const el = (attrs, more = {}) => ({ tagName: "BUTTON", attrs, ...more, hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null),
    closest(sel) { return Object.keys(attrs).some((k) => String(sel).includes("[" + k + "]")) ? this : null; }, matches: () => false, focus() {}, classList: { contains: () => false } });
  const fire = (type, target) => { for (const fn of listeners[type] || []) fn({ target, preventDefault() {}, stopPropagation() {} }); };
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return { H: win.HQEdits, st: win.HQEdits.state(), posted, press: async (attrs) => { fire("click", el(attrs)); await settle(); }, change: (attrs, more) => fire("change", el(attrs, more)) };
}
const AT = NOW - 3 * H1;
const row = (o = {}) => ({ id: "pcheck01", kind: "post", hq: true, account: TT, platform: "tiktok", day: "2026-12-28", at: AT, status: "failed", verified: "unknown", edit: "made-up.mp4", caption: "made up", ...o });

test("Mark posted: the two presses send farm/markposted {item}, then the row waits with Retry disabled", async () => {
  const { H, st, posted, press } = page();
  await press({ "data-fmmark": "pcheck01" });
  assert.equal(st.fMark, "pcheck01");
  assert.deepEqual(posted, [], "the first press only asks");
  await press({ "data-fmmarkyes": "pcheck01" });
  assert.deepEqual(posted, [{ url: "/api/edits/farm/markposted", body: { item: "pcheck01" } }]);
  const html = H.schedRowHtml(row(), false);
  assert.match(html, /<span class="dmeta">Marking posted…<\/span>/);
  assert.match(html, /data-fmretry="pcheck01" data-needscheck="1" disabled>Retry/, "no Retry beside a Mark posted that is on its way");
  assert.doesNotMatch(html, /data-fmmark(yes)?=/);
});

test("Resume follows sends farm/follows/resume {account}", async () => {
  const { posted, press } = page();
  await press({ "data-fmfollowresume": TT });
  assert.deepEqual(posted, [{ url: "/api/edits/farm/follows/resume", body: { account: TT } }]);
});

test("Retry on a needs-check post: without the tick it says why; the tick survives a redraw and then Retry is sent", async () => {
  const { H, st, posted, press, change } = page();
  await press({ "data-fmretry": "pcheck01", "data-needscheck": "1" });
  assert.deepEqual(posted, [], "nothing is sent without the tick");
  assert.match(st.fErr.text, /^Tick the box first/);
  assert.match(H.schedRowHtml(row(), false), /<p class="ednote edwarn">Tick the box first/);
  assert.match(H.schedRowHtml(row(), false), /<input type="checkbox" id="absent-pcheck01" data-fmabsent="pcheck01"> I checked/);
  change({ "data-fmabsent": "pcheck01" }, { checked: true });
  assert.equal(st.fErr, null);
  /* a refresh draws the row again: the box is still ticked */
  assert.match(H.schedRowHtml(row(), false), /id="absent-pcheck01" data-fmabsent="pcheck01" checked> I checked/);
  await press({ "data-fmretry": "pcheck01", "data-needscheck": "1" });
  assert.deepEqual(posted, [{ url: "/api/edits/farm/retry", body: { item: "pcheck01", checkedAbsent: true } }]);
  assert.equal(st.fAbsent.pcheck01, undefined, "the tick is spent");
  /* a plain failed post needs no tick */
  await press({ "data-fmretry": "pfail01" });
  assert.deepEqual(posted[1], { url: "/api/edits/farm/retry", body: { item: "pfail01", checkedAbsent: false } });
});

test("a post marked posted by hand reads Marked posted in HQ; a phone's report still reads Phone reported", () => {
  const { H } = page();
  const done = row({ status: "posted", verified: "reported", postedAt: AT });
  assert.equal(H.calWord(done), "Phone reported");
  assert.equal(H.calWord({ ...done, note: F.HAND_NOTE }), "Marked posted in HQ");
  assert.equal(H.calWord({ ...done, verified: "verified", note: F.HAND_NOTE }), "Published");
});

test("Accounts: a post whose time has passed is never Next; it is said as overdue beside the real next step", () => {
  const { H } = page();
  const acc = { ...F.sample(NOW).accounts[0], id: TT, platform: "tiktok", handle: "made_up_queen", label: "@made_up_queen", page: "pgmadeup0001", phone: "00000000-MADEUP0000000", enabled: true, paused: false, trackOnly: false,
    autoPaused: false, needs: "", status: "posting", warmDay: 7, warmDaysNeeded: 7, postDay: 2, nextSession: NOW + 3 * H1, nextKind: "warm", scheduled: 1, posted: 2 };
  const pages = [{ id: "pgmadeup0001", name: "Made up", family: "movie", styles: ["movie"], tiktok: "made_up_queen", instagram: "", youtube: "", runBy: "", freq: {}, warming: [], retired: false }];
  const farm = (schedule) => ({ now: NOW, timezone: "Europe/Dublin", online: true, lastSync: NOW - 30000, needs: [], counts: {}, activity: [], phones: [], accounts: [acc], schedule });
  const stuck = { id: "pstuck01", account: TT, kind: "post", hq: true, status: "needs_caption", at: NOW - 2 * 86400000 };
  let r = H.accountRows(pages, farm([stuck]), null, [])[0];
  assert.deepEqual([r.next.word, r.next.at], ["Warm-up", NOW + 3 * H1], "the real next step");
  assert.deepEqual([r.overdue.at, r.overdue.status], [stuck.at, "needs_caption"]);
  const html = H.accRowHtml(r, false);
  assert.match(html, /Post overdue since [^<]*\(no caption yet\) · Next: warm-up /);
  /* a post that is still to come is Next as before, and nothing is overdue */
  r = H.accountRows(pages, farm([{ ...stuck, status: "scheduled", at: NOW + H1 }]), null, [])[0];
  assert.deepEqual([r.next.word, r.next.at, r.overdue], ["Post", NOW + H1, undefined]);
});

test("Stop on an automatic batch waiting for captions: two presses, then posts/auto-plan {stop, batch}", async () => {
  const { st, posted, press } = page();
  const batch = "0f0f0f0f-1111-4222-8333-444444444444";
  await press({ "data-autostop": batch });
  assert.equal(st.fAutoStop, batch);
  assert.deepEqual(posted, []);
  await press({ "data-autostopyes": batch });
  assert.deepEqual(posted[0], { url: "/api/edits/posts/auto-plan", body: { stop: true, batch } });
  assert.equal(st.fAutoStop, "");
  assert.match(read("js/hq-edits.js"), /if \(job\.state === "writing"\) \{[\s\S]{0,700}data-autostop="/, "only a batch still waiting for captions has Stop");
});

test("HQEdits.busy(): Farm work a reload would lose", () => {
  const { H, st } = page();
  assert.equal(H.busy(), false);
  for (const [k, v] of [["fBusy", "story"], ["fEdit", "p1"], ["fMove", "p1"], ["fOpt", "p1"], ["fArm", "p1"], ["fDraft", { name: "x" }], ["up", { busy: true }]]) {
    st[k] = v;
    assert.equal(H.busy(), true, k);
    st[k] = k === "up" ? null : "";
    assert.equal(H.busy(), false, k + " cleared");
  }
});

test("a new HQ version never reloads under Farm work in progress or an open dialog", () => {
  const src = read("js/hq.js");
  const code = /  function typing\(\) \{[\s\S]*?\n  \}\n  function reloadIfNew\(\) \{[\s\S]*?\n  \}\n/.exec(src)[0];
  const run = ({ busy = false, dialog = false, version = "abc" } = {}) => {
    let reloads = 0;
    const ctx = { newVersion: version, window: { HQEdits: { busy: () => busy } }, location: { reload() { reloads++; } },
      document: { activeElement: null, querySelectorAll: () => [], querySelector: (s) => (s === "dialog[open]" && dialog ? {} : null) } };
    vm.createContext(ctx);
    const did = vm.runInContext(code + "; reloadIfNew();", ctx);
    return [did, reloads];
  };
  assert.deepEqual(run(), [true, 1], "nothing in the way: it reloads");
  assert.deepEqual(run({ version: "" }), [false, 0]);
  assert.deepEqual(run({ busy: true }), [false, 0], "a story upload, an open move, a profile draft");
  assert.deepEqual(run({ dialog: true }), [false, 0]);
});
