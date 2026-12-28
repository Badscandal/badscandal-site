/* Farm tidy (23 Dec 2026, js/hq-edits.js). Quality of life only: the screens read the same data and press the same
   buttons. What it pins: nothing that needs a person is lost by folding things away, and no number is guessed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const D = 86400000, NOW = Date.parse("2026-12-20T13:00:00Z"), TT = "tiktok:made_up_a", IG = "instagram:made_up_b";
function page() {
  const on = {}, posts = [], ls = {};
  const doc = { addEventListener(k, f) { (on[k] ??= []).push(f); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { getJSON: () => new Promise(() => {}), postJSON: (u) => { posts.push(u); return new Promise(() => {}); }, me: { name: "Luke", role: "admin", owner: true } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null } };
  const ctx = { window: win, document: doc, navigator: {}, location: { search: "" }, localStorage: { getItem: (k) => ls[k] ?? null, setItem(k, v) { ls[k] = v; } },
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, console, Intl, Date };
  win.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-lib.js"), ctx); win.HQLib = win.HQLib || ctx.HQLib;
  vm.runInContext(read("js/hq-report.js"), ctx); vm.runInContext(read("js/hq-edits.js"), ctx);
  const tap = (attr) => { const t = { hasAttribute: (k) => k in attr, getAttribute: (k) => attr[k] ?? null, closest: (q) => q === "#editsBody" || Object.keys(attr).some((k) => q.includes("[" + k + "]")) ? t : null }; for (const f of on.click) f({ target: t, preventDefault() {} }); };
  const toggle = (key, open) => { for (const f of on.toggle) f({ target: { getAttribute: (k) => (k === "data-fold" ? key : null), open } }); };
  return { H: win.HQEdits, st: win.HQEdits.state(), tap, toggle, posts };
}
const acc = (id, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], label: "@" + id.split(":")[1], phone: "p1", status: "posting", enabled: true, heard: NOW, posting: { on: true, posts: 2, everyDays: 7 },
  health: { at: NOW - 3600000, status: "completed", text: "No restrictions." }, ...o });
const farm = (o = {}) => ({ now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, phones: [{ udid: "p1", name: "Blue Iphone13", online: true, accounts: [TT, IG] }], accounts: [acc(TT), acc(IG)], schedule: [], activity: [], needs: [], ...o });
const series = (views, o = {}) => views.map((v, i) => ({ day: new Date(NOW - (views.length - 1 - i) * D).toISOString().slice(0, 10), views: v, ...o }));
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("a failed health check with no line of its own is said in Needs you, once, by its iPhone", () => {
  const { H, st } = page();
  st.setup = { pages: [] };
  st.farm = farm({ accounts: [acc(TT, { health: { at: NOW - 3600000, status: "failed", text: "Something odd." } }), acc(IG)] });
  const bad = H.homeNeeds().filter((n) => n.tone === "bad");
  assert.deepEqual([...bad.map((n) => n.text)], ["Blue iPhone 13 · TikTok (@made_up_a): its last check found a problem."]);
  assert.equal(bad[0].go, 'data-fmacc="tiktok:made_up_a"');
  st.farm = farm();
  assert.equal(H.homeNeeds().length, 0);
});

test("an unfixed problem in a phone's log is in What to do, though the log is folded", () => {
  const { H, st } = page();
  const p = { udid: "p1", name: "Blue Iphone13", online: true, accounts: [TT], log: [{ at: NOW - 3600000, account: TT, tone: "bad", what: "A made-up pop-up stayed open", fix: "", outcome: "" }] };
  const f = st.farm = farm({ phones: [p] }), h = H.phoneCard(p, f);
  assert.ok(h.indexOf("Not fixed: A made-up pop-up stayed open") > 0 && h.indexOf("Not fixed: A made-up pop-up stayed open") < h.indexOf('data-fold="hist-p1"'));
  assert.match(h, /1 problem<\/small>/);
});

test("Home: every broken thing is on screen; the rest past five is one tap, and Clear only clears what is shown", () => {
  const { H, st, tap, posts } = page();
  st.setup = { pages: [] };
  const ids = (n) => Array.from({ length: n }, (_, i) => acc("tiktok:made_up_" + i, { status: "signed_out", needs: "Signed out." }));
  st.farm = farm({ accounts: ids(7), phones: [] });
  assert.equal((H.homeLiveHtml().match(/class="hmneed n-bad"/g) || []).length, 7, "never fewer than what is broken");
  const low = Array.from({ length: 8 }, (_, i) => ({ id: "m" + i, page: null, enabled: true }));
  st.farm = farm({ accounts: low.map((x, i) => acc("tiktok:made_up_w" + i, { needs: "Look at this.", status: "warming" })) });
  const h = H.homeLiveHtml(), keys = h.match(/data-needs-clear="([^"]*)"/)[1].split(" ");
  assert.match(h, /Needs you · 8</); assert.equal((h.match(/class="hmneed /g) || []).length, 5);
  assert.equal(keys.length, 5); assert.match(h, />Clear these</); assert.match(h, /data-needsall aria-expanded="false">Show 3 more</);
  tap({ "data-needsall": "" });
  assert.equal((H.homeLiveHtml().match(/class="hmneed /g) || []).length, 8); assert.match(H.homeLiveHtml(), />Clear all</);
  assert.equal(posts.length, 0);
});

test("views: a week against the week before only from readings that can be compared; never a guess", () => {
  const { H, st } = page();
  const at = (s) => { st.farm = farm({ totals: { accounts: { [TT]: { latest: {}, series: s } } } }); return H.viewsTrend(TT); };
  const line = Array.from({ length: 15 }, (_, i) => (i <= 7 ? 1000 + i * 100 : 1700 + (i - 7) * 300));
  assert.deepEqual({ ...at(series(line)) }, { gain: 2100, prev: 700, dir: "up" });
  assert.equal(at(series(line, { comparable: false })), null, "a phone's sampled reading is not compared");
  assert.equal(at(series([10, 20])), null, "no reading a week back");
  assert.equal(at(series(line).map((x) => ({ ...x, day: new Date(Date.parse(x.day) - 5 * D).toISOString().slice(0, 10) }))), null, "an old reading is not this week");
  assert.equal(at(series([900, 800, 700, 600, 500, 400, 300, 200])), null, "a total that fell is a reading fault, not a loss");
  const row = () => { st.setup = { pages: [] }; return text(H.accRowHtml(H.accountRows([], st.farm, null, []).find((r) => r.id === TT))); };
  st.farm = farm(); assert.match(row(), /No recent views to compare/); assert.doesNotMatch(row(), /posts? every/, "28 Dec 2026: no pace on the row");
  st.farm = farm({ schedule: [{ id: "a", account: TT, kind: "post", status: "verified", at: NOW - 2 * D, postedAt: NOW - 2 * D, stats: { views: 320 } }, { id: "b", account: TT, kind: "post", status: "verified", at: NOW - 9 * D, postedAt: NOW - 9 * D, stats: { views: 9000 } }] });
  assert.match(row(), /320 views on 1 post from the last 7 days/);
});

test("the lock questions are folded under their niche with the same buttons, and a fold stays open through a redraw", () => {
  const { H, st, toggle } = page();
  const pg = { id: "pgmadeup0001", name: "x", family: "movie", styles: ["movie"], tiktok: "made_up_a", instagram: "made_up_b", youtube: "", retired: false, access: {} };
  st.setup = { pages: [pg], families: [{ key: "movie", label: "Movie edits" }] }; st.farm = farm({ accounts: [acc(TT, { page: pg.id }), acc(IG, { page: pg.id })] }); st.sub = "farm";
  const h = H.accountsListHtml(st.farm);
  assert.match(h, /data-fold="lock-pgmadeup0001"><summary>Niche lock <small>Not locked<\/small><\/summary>[\s\S]*data-aclock="pgmadeup0001\|movie\|on"/);
  assert.ok(h.indexOf('data-fmacc="tiktok:made_up_a"') < h.indexOf("Niche lock"));
  toggle("lock-pgmadeup0001", true);
  assert.match(H.accountsListHtml(st.farm), /data-fold="lock-pgmadeup0001" open>/);
});

test("Settings and records opens and closes from Home, sends nothing, and leaving Home closes it", () => {
  const { st, tap, posts } = page();
  st.sub = "home";
  tap({ "data-hmset": "1" }); assert.equal(st.homeSet, true);
  tap({ "data-hmset": "" }); assert.equal(st.homeSet, false);
  tap({ "data-hmset": "1" }); tap({ "data-farea": "phones" }); assert.equal(st.homeSet, false);
  assert.equal(posts.length, 0);
});

test("Calendar shows finished tasks as Done beside cancelled ones without claiming publication", () => {
  const { H, st, posts } = page();
  st.setup = { pages: [] };
  st.fsDay = "2026-12-19";
  st.fsView = "day";
  st.csFocus = "tasks";
  const row = (kind, status, i) => ({ id: "task0000000000" + i, account: TT, platform: "tiktok", kind, status, at: NOW - D + i * 3600000 });
  st.farm = farm({ schedule: [row("warm", "completed", 0), row("health", "completed", 1),
    row("stats", "completed", 2), row("warm", "cancelled", 3)] });
  const html = H.schedHtml(st.farm), result = text(html);
  // Check visible summaries separately from the folded detail for each task.
  assert.deepEqual([...html.matchAll(/<strong class="cs-status [^"]+">([^<]+)<\/strong>/g)].map((m) => m[1]),
    ["Done", "Done", "Done", "Cancelled"]);
  assert.doesNotMatch(result, /\bPublished\b|\bcompleted\b/);
  assert.deepEqual(posts, []);
});

test("Ready explains what Codex receives, respects opt-out and leaves existing results alone", () => {
  const { H, st, posts } = page();
  st.posts = { libraryCaptions: true };
  st.up = { kind: "movie", title: "", song: "", codex: false };
  const upload = H.uploadHtml();
  assert.match(upload, /Draft a caption with Codex/);
  assert.match(upload, /up to 8 stills/);
  assert.doesNotMatch(upload, /Claude|data-up-draft="1" checked/);
  st.up.codex = true;
  assert.match(H.uploadHtml(), /data-up-draft="1" checked/);
  st.posts.libraryCaptions = false;
  assert.doesNotMatch(H.uploadHtml(), /data-up-draft=/);
  assert.deepEqual(posts, []);
});
