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

test("the YouTube handover line: what the number is, calm at zero, and the Mac's channels kept apart and never vouched for", () => {
  const { E, st } = page();
  st.sub = "post"; st.post = "ready";
  const posts = (checks, pages) => ({ items: [{ id: "r1", group: "movie" }], banks: [{ id: "movie", name: "Movie edits", threshold: 0 }], taken: [], pages, uploadChecks: checks });
  const zero = [{ platform: "youtube", bot: "Laura", times: 0, last: "", text: "Laura opened upload_queue 0 times today (HQ pushes her each video when it is due)" }];
  st.posts = posts(zero, [{ id: "pg1", youtube: "chan_a" }, { id: "pg2", youtube: "chan_b", macShorts: "private" }, { id: "pg3", youtube: "chan_c", macShorts: "review" }, { id: "pg4", youtube: "old", retired: true, macShorts: "private" }, { id: "pg5" }]);
  let html = E.readyHtml();
  assert.doesNotMatch(html, /upload_queue|opened/, "the connector's name is not shown to a person");
  assert.match(html, /<details class="fold fmchecks su-hand"><summary>YouTube handover · Laura has not asked HQ for videos today<\/summary>/);
  assert.doesNotMatch(html, /fmchecks[^"]*edwarn/, "zero requests on a quiet day is not an alarm");
  assert.match(html, /This counts Laura’s own requests to HQ for videos to upload\. HQ sends each video when it is due, so none on a quiet day is normal\. It does not show what was posted: each video’s YouTube light in Going out does\./);
  assert.match(html, /2 of 3 YouTube channels are set to go through the Mac instead, and are not in this count\. 1 of them still needs a channel check, so the Mac is not confirmed there\./);
  st.posts = posts([{ platform: "youtube", bot: "Laura", times: 3, last: "14:05", text: "x" }], [{ id: "pg1", youtube: "chan_a" }]);
  html = E.readyHtml();
  assert.match(html, /<summary>YouTube handover · Laura asked HQ for videos 3 times today, last 14:05<\/summary>/);
  assert.doesNotMatch(html, /through the Mac/, "no Mac channel: nothing is said about the Mac");
  st.posts = posts([], []);
  assert.doesNotMatch(E.readyHtml(), /YouTube handover/);
});

test("the Library says its stock in one line before the shelves", () => {
  const { E, st } = page();
  st.sub = "post"; st.post = "ready";
  st.posts = { items: [{ id: "r1", group: "movie" }, { id: "r2", group: "movie" }, { id: "r3", group: "stock" }], taken: [], pages: [],
    banks: [{ id: "movie", name: "Movie edits", threshold: 5 }, { id: "stock", name: "Female power", threshold: 0 }, { id: "anime", name: "Anime Edits", threshold: 2 }] };
  const html = E.readyHtml();
  assert.match(html, /<p class="dmeta su-stockline">3 videos ready in 3 categories · 2 running low<\/p><div class="edbanks"/);
});

test("a card's chosen day and cover frame survive a redraw, and are dropped once it is scheduled", async () => {
  const p = page();
  p.st.sub = "post"; p.st.post = "ready";
  p.st.farm = farm({ canManageStudio: true });
  const it = { id: "edit-a", group: "movie" }, day = "2026-12-18";
  assert.doesNotMatch(p.E.autoBtn(it, [TT]), / selected>/, "nothing chosen: Next free time");
  const wrap = (cls, value) => ({ value, classList: { contains: (c) => c === cls }, closest: (s) => (s === ".fmautowrap" ? { querySelector: () => ({ getAttribute: () => "edit-a" }) } : null), hasAttribute: () => false, getAttribute: () => null });
  p.fire("change", wrap("fmao-day", day));
  p.fire("input", wrap("fmao-cover", "2.5"));
  const again = p.E.autoBtn(it, [TT]);
  assert.match(again, new RegExp('<option value="' + day + '" selected>Fri 18 Dec</option>'), "a redraw writes the chosen day back");
  assert.match(again, /<details class="fmautoopt" open>[\s\S]*class="fmao-cover"[^>]* value="2\.5">/);
  assert.doesNotMatch(p.E.autoBtn({ id: "edit-b", group: "movie" }, [TT]), / selected>|value="2\.5"/, "another card is untouched");
  /* "Now" and "Choose another date…" are kept the same way */
  p.fire("change", wrap("fmao-day", "now"));
  assert.match(p.E.autoBtn(it, [TT]), /<option value="now" selected>/);
  for (const ids of [[TT], [IG], [IG, TT]]) {
    const card = p.E.autoBtn(it, ids);
    assert.match(card, /data-fmauto="edit-a"[^>]*>Post now<\/button>/);
    if (ids.length === 1) assert.doesNotMatch(card, /TikTok first, then Instagram/);
  }
  /* back to Next free time on purpose is kept too, even with a day carried over from the calendar */
  p.st.ccDay = "2026-12-20"; p.fire("change", wrap("fmao-day", ""));
  assert.doesNotMatch(p.E.autoBtn(it, [TT]), / selected>/);
  assert.match(p.E.autoBtn({ id: "edit-b", group: "movie" }, [TT]), /<option value="2026-12-20" selected>/, "a card not touched still follows the calendar's day");
  /* a day that has passed is not offered as chosen */
  p.st.ccDay = ""; p.st.autoPick["edit-a"] = { day: "2026-12-01" };
  assert.match(p.E.autoBtn(it, [TT]), /<select class="fmao-day"><option value="expired">Choose a new date/);
  assert.doesNotMatch(p.E.autoBtn(it, [TT]), / selected>/);
  /* scheduled through the sheet: the choice is dropped */
  p.st.autoPick["edit-a"] = { day, cover: "2.5" };
  p.answers.push({ s: 200, j: { ok: true, rev: "r".repeat(64), summary: "Schedule it on 2026-12-18?", changes: [], displaced: [], locked: [], youtube: [], holds: [], warnings: [], refusal: null } });
  p.E.cal.open({ op: "add", edit: "edit-a", day, accounts: [TT] }, "Clip", "library");
  await settle();
  assert.match(p.E.cal.html(), /<p class="cal-sum">Schedule it on Fri 18 Dec\?<\/p>/, "the server's date is said the way the page says dates");
  p.answers.push({ s: 200, j: { ok: true, applied: true, summary: "Scheduled for 2026-12-18.", changes: [] } });
  p.click({ "data-calgo": "1" });
  await settle();
  assert.equal(p.st.autoPick["edit-a"], undefined);
  assert.equal(p.st.fMsg.text, "✓ Scheduled for Fri 18 Dec.");
});

test("the upload form: Cancel asks before discarding a chosen file or a typed name; an error offers Try again", () => {
  const p = page();
  p.st.sub = "post"; p.st.post = "ready";
  p.st.posts = { items: [], banks: [], taken: [], pages: [] };
  p.click({ "data-upopen": "1" });
  assert.match(p.E.readyHtml(), /<button type="button" class="copybtn" data-upx="1">Cancel<\/button>/);
  /* empty form: Cancel just closes */
  p.click({ "data-upx": "1" });
  assert.equal(p.st.up, null);
  /* a name typed: Cancel asks */
  p.click({ "data-upopen": "1" });
  p.st.up.title = "Holiday clip"; p.st.up.kind = "movie";
  p.click({ "data-upx": "1" });
  assert.ok(p.st.up, "still open");
  const ask = p.E.readyHtml();
  assert.match(ask, /<div class="fmconfirm" role="group" aria-label="Discard this upload"><p class="edq">Discard this upload\? The chosen file and name are dropped\. Nothing has been sent\.<\/p>/);
  assert.match(ask, /data-upx="yes">Discard<\/button><button type="button" class="copybtn" data-upx="no">Keep it<\/button>/);
  assert.match(ask, /data-up="title" maxlength="80" value="Holiday clip"/);
  p.click({ "data-upx": "no" });
  assert.equal(p.st.up.title, "Holiday clip"); assert.equal(p.st.up.arm, false);
  assert.doesNotMatch(p.E.readyHtml(), /fmconfirm/);
  p.click({ "data-upx": "1" }); p.click({ "data-upx": "yes" });
  assert.equal(p.st.up, null);
  /* after a failed upload the button says what pressing it does; while uploading nothing can be pressed twice */
  p.click({ "data-upopen": "1" });
  p.st.up.err = "A piece didn't arrive.";
  assert.match(p.E.readyHtml(), /<button type="submit" class="edok">Try again<\/button>/);
  p.st.up.err = ""; p.st.up.busy = true;
  const busy = p.E.readyHtml();
  /* round 4: while it uploads, Pause sits between the two (Cancel stays off: nothing is discarded mid-piece) */
  assert.match(busy, /<button type="submit" class="edok" disabled>Uploading…<\/button><button type="button" class="copybtn" data-uppause="1">Pause<\/button><button type="button" class="copybtn" data-upx="1" disabled>Cancel<\/button>/);
  assert.match(busy, /data-upfile="1"[^>]* disabled>/);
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
