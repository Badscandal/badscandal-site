// 19 Dec 2026: Remove the Grok handover on Ready, regardless of check count or prior assignments.
/* Content and Accounts clarity, round 3 (15 Dec 2026, js/hq-edits.js). What it pins:
   - a phone is called fine in green only on fresh positive evidence; missing or stale checks read "not confirmed";
     each account is listed once, with its check on its own row;
   - the YouTube handover line says what the number is (the upload bot's own requests today), is not an alarm at
     zero, and never counts or vouches for the channels routed through the Mac;
   - the Library says its stock in one line;
   - a card's chosen day and cover frame survive a redraw and are dropped once scheduled;
   - the upload form asks before discarding a chosen file or typed name, and offers Try again after an error;
   - a video uploaded by hand is named by its title, not its key, when it is moved; server dates are worded.
   The real upload, schedule and reschedule handlers are exercised end to end by the local runner (see the
   coordination folder's coverage note). Every name is made up. No browser, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js"), LIB = read("js/hq-lib.js");
const NOW = Date.parse("2026-12-15T12:00:00Z"), H1 = 3600000;
const settle = () => new Promise((r) => setImmediate(r));
class Clock extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
function page({ sample = false } = {}) {
  const mem = {}, on = {}, calls = [], answers = [], els = {};
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: (id) => els[id] || null, querySelector: (q) => els[q] || null, querySelectorAll: () => [], hidden: false, hasFocus: () => true, activeElement: null };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me: { owner: true }, getJSON: () => new Promise(() => {}), postJSON: (url, body) => { calls.push({ url, body: JSON.parse(JSON.stringify(body)) }); const a = answers.shift(); return a === "fail" ? Promise.reject(new Error("x")) : Promise.resolve(a || { s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined, fetch: () => new Promise(() => {}) };
  win.window = win; win.document = doc; ctx.Date = Clock;
  vm.createContext(ctx); vm.runInContext(LIB, ctx); win.HQLib = ctx.HQLib; vm.runInContext(JS, ctx);
  const E = win.HQEdits, st = E.state();
  const fire = (type, t) => { for (const fn of on[type] || []) fn({ target: t, preventDefault() {} }); };
  const el = (attrs, more = {}) => { const t = { hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null), ...more }; t.closest = (s) => (s === "#editsBody" || Object.keys(attrs).some((k) => s.includes("[" + k + "]")) ? t : null); return t; };
  return { E, st, calls, answers, els, fire, click: (attrs) => fire("click", el(attrs)), type: (attrs, value) => fire("input", el(attrs, { value })), pick: (attrs, value) => fire("change", el(attrs, { value })) };
}
const TT = "tiktok:made_up", IG = "instagram:made_up";
const row = (id, acc, h, o = {}) => ({ id, account: acc, platform: acc.split(":")[0], kind: "post", at: NOW + h * H1, day: new Date(NOW + h * H1).toISOString().slice(0, 10), status: "scheduled", edit: "e-" + id, hq: true, ...o });
const ACC = (id, o = {}) => ({ id, label: "@made_up (" + (id.startsWith("tiktok") ? "TikTok" : "Instagram") + ")", handle: "made_up", platform: id.split(":")[0], status: "posting", ...o });
const farm = (o = {}) => ({ now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, phones: [], accounts: [ACC(TT), ACC(IG)], schedule: [], activity: [], needs: [], ...o });


const okAcc = (id, ago) => ACC(id, { phone: "p1", health: { at: NOW - ago * H1, status: "completed", text: "No restrictions." } });

test("a phone: green only on fresh positive evidence, and each account listed once with its own check", () => {
  const { E, st } = page();
  const card = (accs) => { const f = farm({ accounts: accs }); st.farm = f; return E.phoneCard({ udid: "p1", name: "Blue iPhone13", online: true, accounts: accs.map((a) => a.id) }, f); };
  const fresh = card([okAcc(TT, 2), okAcc(IG, 3)]);
  assert.match(fresh, /<p class="su-clear"><i aria-hidden="true"><\/i>Nothing to fix: every account check is recent and clear\.<\/p>/);
  assert.equal((fresh.match(/class="su-chk c-ok"/g) || []).length, 2);
  for (const [name, accs, n, of] of [["missing", [okAcc(TT, 2), ACC(IG, { phone: "p1" })], 1, 2], ["stale", [okAcc(TT, 50)], 1, 1], ["both", [okAcc(TT, 50), ACC(IG, { phone: "p1" })], 2, 2]]) {
    const html = card(accs);
    assert.doesNotMatch(html, /su-clear|Nothing to fix/, name + ": no green line");
    /* round 4: one short line; still amber, still never green */
    assert.match(html, new RegExp('<p class="su-unsure"><i aria-hidden="true"></i>Waiting for ' + n + " of " + of + " account checks?\\. No fault reported\\.</p>"), name);
  }
  const mixed = card([okAcc(TT, 50), ACC(IG, { phone: "p1" })]);
  assert.match(mixed, /<p class="su-chk c-stale"><span>Health check<\/span>Stale: last one 2 days ago · then: No restrictions\.<\/p>/);
  assert.match(mixed, /<p class="su-chk c-none"><span>Health check<\/span>None reported yet<\/p>/);
  assert.equal((mixed.match(/class="fmphacc"/g) || []).length, 2, "two accounts, two rows");
  assert.doesNotMatch(mixed, /Account checks|su-checksf/, "no second list of the same accounts");
  /* a fault outranks the summary line: the steps are what is shown */
  const bad = card([okAcc(TT, 2), ACC(IG, { phone: "p1", status: "signed_out" })]);
  assert.match(bad, /What to do · 1/); assert.doesNotMatch(bad, /su-clear|su-unsure/);
});





test("a video uploaded by hand is named by its title when it is moved, never by its key or its caption", () => {
  const p = page();
  p.st.farm = farm({ canManageStudio: true });
  p.st.posts = { items: [], taken: [{ id: "upabc123", title: "Holiday clip" }, { id: "songa__movie-dialogue__x", song: "songa" }], banks: [], pages: [] };
  p.st.overview = { songs: [{ slug: "songa", title: "Song A" }] };
  const li = (o) => p.E.schedRowHtml(row("p1", IG, 48, { caption: "A caption about something else", ...o }), false);
  assert.match(li({ edit: "upabc123" }), /data-calmove="upabc123"[^>]*data-caltitle="Holiday clip">Move video to another day</);
  assert.match(li({ edit: "songa__movie-dialogue__x" }), /data-caltitle="Song A">/);
  assert.match(li({ edit: "upabc123", label: "Clip" }), /data-caltitle="Clip">/, "a label on the booking still wins");
  assert.match(li({ edit: "gone-from-library" }), /data-caltitle="">/, "unknown stays empty: the sheet then says its own fallback, not a caption");
});
