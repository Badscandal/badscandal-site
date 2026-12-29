/* 29 Dec 2026 (Luke: "movie edits guru shows up in all the right places ... those old accounts names don't show up
   anywhere"): on screen, a renamed account. The farm's record says the current @ (its id keeps the one it was added
   with, and so does the page); New post's route, the held-Short line and the Accounts page say the current @ only, while
   the pair sent to the server keeps the page's handle (the channel's identity). Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const NOW = Date.now(), TT = "tiktok:made_up_a", IG = "instagram:made_up_b", YT = "youtube:made-up-c", PG = "pgmadeup0001";
function page() {
  const on = {}, posts = [], fields = {};
  const doc = { addEventListener(k, f) { (on[k] ??= []).push(f); }, getElementById: (id) => (id in fields ? { value: fields[id] } : null), querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { getJSON: () => new Promise(() => {}), postJSON: (u, b) => { posts.push([u, b]); return new Promise(() => {}); }, me: { name: "Luke", role: "admin", owner: true } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null } };
  const ctx = { window: win, document: doc, navigator: {}, location: { search: "" }, localStorage: { getItem: () => null, setItem() {} },
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, console, Intl, Date };
  win.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-lib.js"), ctx); win.HQLib = win.HQLib || ctx.HQLib;
  vm.runInContext(read("js/hq-report.js"), ctx); vm.runInContext(read("js/hq-edits.js"), ctx);
  const tap = (attr) => { const t = { hasAttribute: (k) => k in attr, getAttribute: (k) => attr[k] ?? null, closest: (q) => q === "#editsBody" || Object.keys(attr).some((k) => q.includes("[" + k + "]")) ? t : null }; for (const f of on.click) f({ target: t, preventDefault() {}, stopPropagation() {} }); };
  return { H: win.HQEdits, st: win.HQEdits.state(), tap, posts, fields };
}
const acc = (id, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], label: "@" + id.split(":")[1], page: PG, phone: "p1", status: "posting", enabled: true, heard: NOW, posting: { on: true, posts: 2, everyDays: 7 }, health: { at: NOW - 3600000, status: "ok", text: "No restrictions." }, ...o });
const farm = (o = {}) => ({ now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, canManageYoutube: true, phones: [{ udid: "p1", name: "Made up iPhone", online: true, accounts: [TT, IG] }], accounts: [acc(TT), acc(IG)], schedule: [], activity: [], needs: [], ...o });
const pg = (o = {}) => ({ id: PG, name: "x", family: "movie", styles: ["movie"], tiktok: "made_up_a", instagram: "made_up_b", youtube: "old-one", retired: false, access: {}, warming: [], ...o });
function open(p, f, facc, tab = "overview") { p.st.setup = { pages: [f.pg] }; p.st.posts = { pages: [f.pg] }; p.st.farm = f.farm; p.st.sub = "farm"; p.st.facc = facc; p.st.acTab = tab; return p.H.accountPageHtml(f.farm.accounts.find((a) => a.id === facc) ? { account: f.farm.accounts.find((a) => a.id === facc), schedule: [], activity: [], posts: [] } : null); }
const NEWH = "made-up-new";
const renamed = (id, handle) => acc(id, { handle, label: "@" + handle });

test("New post: a renamed channel on a phone is shown by its current @, and the pair keeps the page's handle", () => {
  const p = page();
  open(p, { pg: pg({ youtube: "made-up-c", youtubePhone: true }), farm: farm({ accounts: [acc(TT), acc(IG), renamed(YT, NEWH)] }) }, "");
  const [x] = p.H.plannerPairs({ family: "movie", hers: false });
  assert.equal(x.ytShown, NEWH);
  assert.equal(x.pair.handle, "made-up-c", "the identity the server checks the pair by");
  const route = p.H.plannerRoute(x, false, "");
  assert.match(route, /YouTube<\/b> @made-up-new/);
  assert.doesNotMatch(route, /@made-up-c\b/);
});

test("New post: a renamed channel not on a phone says its current @ while its Short waits", () => {
  const p = page();
  open(p, { pg: pg(), farm: farm({ accounts: [acc(TT), acc(IG), renamed("youtube:old-one", "new-one")] }) }, "");
  const [x] = p.H.plannerPairs({ family: "movie", hers: false });
  assert.equal(x.held, true);
  assert.equal(x.pair.handle, "old-one");
  const route = p.H.plannerRoute(x, false, "");
  assert.match(route, /YouTube @new-one isn&#39;t on a phone yet/);
  assert.doesNotMatch(route, /@old-one/);
});

test("Accounts: a renamed TikTok's page and the niche's other accounts say the current @s", () => {
  const p = page(), f = { pg: pg({ youtube: "made-up-c", youtubePhone: true }), farm: farm({ accounts: [renamed(TT, "made_up_new_tt"), renamed(IG, "made_up_new_ig"), renamed(YT, NEWH)] }) };
  for (const id of [TT, IG, YT]) {
    const h = open(p, f, id);
    assert.doesNotMatch(h, /@made_up_a\b|@made_up_b\b|@made-up-c\b/, id);
  }
  assert.match(open(p, f, TT), /@made_up_new_tt/);
});

/* the composer (js/hq-calendar.js) reads the same field for its held line */
test("the Calendar composer's held-Short line uses the current @ the planner gives it", () => {
  const js = read("js/hq-calendar.js");
  assert.match(js, /"YouTube @" \+ \(x\.ytShown \|\| x\.pair\.handle\) \+ " will wait for a phone\."/);
});
