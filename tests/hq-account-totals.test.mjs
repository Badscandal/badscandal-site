// 19 Dec 2026: Weekly gains take precedence over views on new posts. Retain the raw source in storage, omit Grok bylines on screen.
/* HQ › Accounts: each account's own totals, one row per Irish day, and the screenshots that open (9 Dec 2026). Luke:
   "the farm at some point during the day goes to the accounts it runs and checks the numbers once a day, the total",
   "laura we must have her log all the youtube numbers so that views counter moves up daily" and "the activity screenshots
   ... if i click them i want them to open so i can see it". What it pins:
   - farm/sync accounts[].totals is kept on the account and in farm/totals.json, one row per account per Irish day (the
     newest read that day wins), 120 days;
   - Laura's log_youtube_stats: refused without real whole numbers, kept under youtube:<handle> in the same history, in
     her activity, and in her instructions;
   - Home's Views card: the sum of every account's newest views and "+N today", or the old 7-day number before any;
   - an account's page says its latest numbers and who read them when;
   - a screenshot is a button that opens the full picture in a dialog with a close button.
   Every page, handle and number here is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { TOOLS, toolsFor, instructionsFor, callTool } from "../netlify/lib/staff-tools.mjs";
import { DEFAULT_ROSTER } from "../netlify/lib/staff.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as T from "../netlify/lib/totals.mjs";
import * as F from "../netlify/lib/farm.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const H = 3600000, MIN = 60000, D = 86400000;
/* 9 Dec 2026 23:30 UTC = 23:30 in Ireland (winter): still the 9th; 00:30 UTC on the 10th is the 10th */
const NOW = Date.parse("2026-12-09T23:30:00Z");
const PH = "00000000-MADEUP0000000";
const TT = "tiktok:made_up_tt", IG = "instagram:made_up_ig";
const NICHE = { id: "pgniche0001", family: "movie", styles: ["movie"], name: "Made Up Niche", tiktok: "made_up_tt", instagram: "made_up_ig", youtube: "Made-Up-YT", warming: [], runBy: "Luke", retired: false,
  access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "made-up-yt" } } };
const totalsDoc = async (s) => (await s.get(T.TOTALS_KEY, { type: "json" })) || {};
const syncTotals = (s, id, totals, now) => F.sync(s, { phones: [{ udid: PH, model: "iPhone 12", online: true }], accounts: [{ id, phone: PH, status: "posting", warmDay: 7, postDay: 1, totals }] }, now);

/* ---------- the history ---------- */
test("totals: the Irish day of the read; one row per account per day, the newest read that day wins, an older read never replaces it", async () => {
  assert.equal(T.ieDay(Date.parse("2026-12-09T23:30:00Z")), "2026-12-09");
  assert.equal(T.ieDay(Date.parse("2026-07-09T23:30:00Z")), "2026-07-10", "summer: Irish time is an hour ahead of UTC");
  const s = memoryDesk();
  await syncTotals(s, TT, { followers: 200, views: 1000, likes: 80, posts: 4, readAt: NOW - 2 * H }, NOW - 2 * H);
  await syncTotals(s, TT, { followers: 210, views: 1500, likes: 90, posts: 5, readAt: NOW - H }, NOW - H);
  /* the same read again later, then an older read: the day keeps the newest */
  await syncTotals(s, TT, { followers: 205, views: 1200, readAt: NOW - 90 * MIN }, NOW);
  let d = await totalsDoc(s);
  assert.deepEqual(Object.keys(d[TT]), ["2026-12-09"]);
  assert.deepEqual(d[TT]["2026-12-09"], { followers: 210, views: 1500, likes: 90, posts: 5, at: NOW - H, by: "phone" });
  /* the account itself keeps its newest totals and its followers from them */
  const st = await s.get(F.STATE, { type: "json" });
  assert.equal(st.accounts[TT].totals.views, 1500);
  assert.equal(st.accounts[TT].followers, 210);
  /* a sync without totals keeps the last ones */
  await F.sync(s, { accounts: [{ id: TT, phone: PH, status: "posting" }] }, NOW + MIN);
  assert.equal((await s.get(F.STATE, { type: "json" })).accounts[TT].totals.views, 1500);
  /* 00:30 UTC on the 10th is the 10th in Ireland: a new row */
  const next = Date.parse("2026-12-10T00:30:00Z");
  await syncTotals(s, TT, { views: 1700, followers: 212, readAt: next }, next);
  d = await totalsDoc(s);
  assert.deepEqual(Object.keys(d[TT]).sort(), ["2026-12-09", "2026-12-10"]);
  /* nonsense is not kept: no numbers, a read from the future */
  assert.equal(T.cleanTotals({ readAt: NOW }, NOW), null);
  assert.equal(T.cleanTotals({ views: "lots" }, NOW), null);
  assert.equal(T.cleanTotals({ views: 5, readAt: NOW + 2 * H }, NOW), null);
  assert.deepEqual(T.cleanTotals({ views: "12", followers: -3 }, NOW), { views: 12, at: NOW });
});

test("totals: 120 days kept; the view gives the latest, 30 days of series, the sum and +N today (an account new today adds nothing to today)", async () => {
  const s = memoryDesk();
  const reads = [];
  for (let i = 130; i >= 0; i--) reads.push({ account: IG, totals: { views: 10000 + (130 - i) * 100, followers: 500 + (130 - i), at: NOW - i * D } });
  for (const r of reads) await T.record(s, [r], NOW - (NOW - r.totals.at));
  await T.record(s, [{ account: "youtube:made-up-yt", totals: { views: 900, followers: 40, at: NOW - D } }, { account: TT, totals: { views: 300, at: NOW - H } }], NOW);
  await T.record(s, [{ account: "youtube:made-up-yt", totals: { views: 950, followers: 41, at: NOW - 3 * H }, by: "Laura" }], NOW);
  const d = await totalsDoc(s);
  assert.equal(Object.keys(d[IG]).length, T.KEEP_DAYS);
  const v = T.view(d, NOW);
  assert.equal(v.accounts[IG].series.length, T.SERIES_DAYS);
  assert.deepEqual(v.accounts[IG].series.at(-1), { day: "2026-12-09", views: 23000, followers: 630 });
  assert.equal(v.accounts[IG].latest.views, 23000);
  assert.equal(v.accounts["youtube:made-up-yt"].latest.by, "Laura");
  assert.equal(v.sum.views, 23000 + 950 + 300);
  assert.equal(v.sum.today, 100 + 50, "Instagram +100, YouTube +50, the TikTok read for the first time today adds nothing");
  assert.equal(v.sum.accounts, 3);
  /* GET farm/overview carries them */
  await F.saveSettings(s, { account: IG, phone: PH }, NOW);
  const o = await F.overview(s, NOW);
  assert.equal(o.totals.sum.views, v.sum.views);
  assert.ok(o.totals.accounts["youtube:made-up-yt"]);
  /* the sample has them too */
  const sm = F.sample(NOW);
  assert.ok(sm.totals.sum.views > 0 && sm.totals.sum.today > 0 && sm.totals.accounts["youtube:example_page"]);
});

/* ---------- Laura ---------- */
test("log_youtube_stats: only whole numbers Studio shows; kept under youtube:<handle> for the Irish day; in Laura's activity; Laura's tool only", async () => {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, [NICHE, { ...NICHE, id: "pgniche0002", name: "No Channel", youtube: "", tiktok: "x_tt", instagram: "x_ig" }]);
  const desk = memoryDesk();
  const tool = TOOLS.find((t) => t.name === "log_youtube_stats");
  const call = (args, now = NOW) => callTool(tool, args, { store: desk, now, role: "bot", hq: async () => null, edits: () => s });
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ["bot", "page", "subscribers", "videos", "views"]);
  assert.deepEqual(tool.inputSchema.required, ["bot", "page", "views", "subscribers"]);
  assert.ok(toolsFor("Laura", DEFAULT_ROSTER).some((t) => t.name === "log_youtube_stats"));
  assert.ok(!toolsFor("Kevin", DEFAULT_ROSTER).some((t) => t.name === "log_youtube_stats"));
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, subscribers: 40 }), /views: the channel's total views/);
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, views: 900 }), /subscribers: /);
  await assert.rejects(call({ bot: "Laura", page: NICHE.id, views: "1.2K", subscribers: 40 }), /a whole number/);
  await assert.rejects(call({ bot: "Laura", page: "nope", views: 900, subscribers: 40 }), /No niche called/);
  await assert.rejects(call({ bot: "Laura", page: "pgniche0002", views: 900, subscribers: 40 }), /no YouTube channel/);
  await assert.rejects(call({ bot: "Kevin", page: NICHE.id, views: 900, subscribers: 40 }), /Only Laura/);
  assert.deepEqual(await totalsDoc(s), {}, "nothing was saved");
  const r = await call({ bot: "Laura", page: "@made-up-yt", views: "18,600", subscribers: 1240, videos: 31 }, NOW - 5 * H);
  assert.equal(r.saved, true); assert.equal(r.account, "youtube:made-up-yt"); assert.equal(r.views, 18600); assert.equal(r.day, "2026-12-09");
  /* again the same Irish day: replaces the day */
  await call({ bot: "Laura", page: NICHE.id, views: 18750, subscribers: 1242 });
  const d = await totalsDoc(s);
  assert.deepEqual(d["youtube:made-up-yt"], { "2026-12-09": { followers: 1242, views: 18750, at: NOW, by: "Laura" } });
  const v = await U.youtubeView(s, NOW + MIN);
  const row = v.activity.find((x) => x.kind === "yt_stats");
  assert.equal(row.account, "youtube:made-up-yt");
  assert.match(row.text, /^Channel numbers: 18,750 views · 1,242 subscribers$/);
  assert.ok(v.activity.some((x) => x.kind === "yt_stats" && /31 videos/.test(x.text)));
  /* her instructions and her queue's how */
  const laura = instructionsFor("Laura", DEFAULT_ROSTER);
  assert.match(laura, /first HQ check after 18:00 Irish time, open YouTube Studio for each niche's channel and call log_youtube_stats/);
  assert.match(laura, /Never estimate/);
  assert.match(U.FOLLOW_HOW_TEXT, /log_youtube_stats/);
  /* the page names the row */
  assert.match(read("js/hq-edits.js"), /yt_stats: "Channel numbers"/);
});

/* ---------- the page ---------- */
function page({ doc: docIn = null } = {}) {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const listeners = {};
  const doc = docIn || { addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  if (docIn) docIn.addEventListener = (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: null, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => Promise.resolve({ ok: true, json: async () => ({}) }), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-report.js"), ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state(), listeners };
}
const NOWP = Date.now();
const farm = (o = {}) => ({ now: NOWP, timezone: "Europe/Dublin", online: true, lastSync: NOWP - 30000, needs: [], daily: null, counts: { scheduled: 2 }, activity: [], phones: [], accounts: [],
  schedule: [{ id: "p1", account: IG, platform: "instagram", kind: "post", status: "verified", at: NOWP - 20 * H, postedAt: NOWP - 20 * H, day: F.dayOf(NOWP - 20 * H, "Europe/Dublin"), hq: true, stats: { views: 4100 } }], ...o });

test("Home reports Dublin week gains across platforms and keeps per-account totals separate", () => {
  const { H, st } = page();
  const now=Date.parse("2026-12-19T13:00:00Z");
  const yt="youtube:made-up-yt";
  const post={...farm().schedule[0],at:now-60*MIN,postedAt:now-60*MIN};
  // A post belongs to a current destination. A historical post cannot add a removed account.
  st.farm=farm({now,accounts:[{id:IG,platform:"instagram",status:"posting"}],schedule:[post],youtube:{channels:[{id:yt}],rows:[]}});
  let live=H.homeLiveHtml();
  assert.match(live, /Posts<strong>1<\/strong>/);
  assert.match(live, /Views gained<strong>4,100<\/strong>/);
  assert.match(live, /New posts only · 1 of 1 measured/);
  const two=(previous,current)=>({"2026-12-13":{views:previous,at:now-6*D},"2026-12-19":{views:current,at:now-MIN}});
  st.farm.totals=T.view({[IG]:two(70000,73400),[yt]:two(18000,18600)},now);
  live=H.homeLiveHtml();
  assert.match(live,/Views gained<strong>4,000<\/strong>/);
  assert.match(live,/data-week-platform="instagram"[\s\S]*3,400/);
  assert.match(live,/data-week-platform="youtube"[\s\S]*600/);
  assert.doesNotMatch(live,/92K|92,000|Views · last 7 days/);
  assert.match(live,/data-allaccounts data-farea="farm">All accounts and videos ›/);
  st.farm.totals=T.view({[IG]:two(500,500)},now);
  assert.match(H.homeLiveHtml(),/Views gained<strong>0<\/strong>/);
  st.farm.totals={};delete post.stats;
  assert.match(H.homeLiveHtml(),/Views gained<strong>—<\/strong>/);
});

test("an account's page says its latest numbers and who read them: 'read today 21:14 by the phone' / YouTube timestamp", () => {
  const { H, st } = page();
  const at = NOWP - MIN, hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
  st.farm = farm({ totals: { accounts: { [IG]: { latest: { day: "x", views: 73400, followers: 1840, posts: 12, at, by: "phone" }, series: [] },
    "youtube:made-up-yt": { latest: { day: "x", views: 18600, followers: 1240, posts: 31, at, by: "Laura" }, series: [] } }, sum: { views: 1, today: 0, accounts: 2 } } });
  assert.equal(H.accTotalsLine(IG), '<p class="dmeta actotals">1.8K followers · 73K views (unverified) · 12 posts · read today ' + hm + " by the phone</p>");
  assert.equal(H.accTotalsLine("youtube:made-up-yt"), '<p class="dmeta actotals">1.2K subscribers · 19K views · 31 videos · read today ' + hm + "</p>");
  assert.equal(H.accTotalsLine(TT), "", "nothing read yet: no line");
  /* on the YouTube account's own page */
  st.setup = { pages: [NICHE], families: [], uploads: null, posters: [] };
  st.facc = "youtube:made-up-yt"; st.acTab = "overview";
  assert.match(H.accountPageHtml(null), /<p class="dmeta actotals">1\.2K subscribers · 19K views · 31 videos · read today \d\d:\d\d<\/p>/);
});

test("screenshots: each is a button that opens the full picture in a dialog; the close button gets focus; Esc, × and a tap beside it close it", () => {
  const body = { kids: [], appendChild(n) { this.kids.push(n); n.parentNode = this; }, removeChild(n) { this.kids = this.kids.filter((k) => k !== n); n.parentNode = null; } };
  const cls = new Set();
  let focused = null;
  const mkEl = () => {
    const el = { attrs: {}, className: "", innerHTML: "", parentNode: null, setAttribute(k, v) { this.attrs[k] = v; }, contains: (t) => t === el || t === closeBtn || t === img,
      querySelector: (q) => (q === "[data-shotclose]" ? closeBtn : null) };
    const closeBtn = { focus() { focused = "close"; }, closest: (q) => (q === "[data-shotclose]" ? closeBtn : null), hasAttribute: (k) => k === "data-shotclose", getAttribute: () => null, classList: { contains: () => false } };
    const img = { closest: () => null, classList: { contains: (c) => c === "shotimg" } };
    el.closeBtn = closeBtn; el.img = img; el.closest = () => null; el.classList = { contains: () => false };
    return el;
  };
  const doc = { body, documentElement: { classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c) } }, createElement: mkEl, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const { H, listeners } = page({ doc });
  const shots = [1, 2, 3, 4].map((i) => ({ id: "shot00" + i, url: "/api/edits/farm/shot/shot00" + i }));
  const html = H.shotsHtml(shots);
  assert.match(html, /^<span class="fmshots"><button type="button" class="fmshot" data-shot="\/api\/edits\/farm\/shot\/shot001" aria-label="Open the screenshot"><img loading="lazy" alt="Screenshot" src="\/api\/edits\/farm\/shot\/shot001"><\/button>/);
  assert.equal((html.match(/data-shot="/g) || []).length, 4, "the ones behind View all open too");
  assert.doesNotMatch(html, /target="_blank"/, "no new tab: it opens in HQ");
  assert.equal(H.shotViewHtml("/api/edits/farm/shot/shot001"), '<button type="button" class="shotx" data-shotclose="1" aria-label="Close the screenshot">×</button><img class="shotimg" alt="Screenshot from the phone" src="/api/edits/farm/shot/shot001">');
  /* the full picture is the same address the phone's one size is served at (GET farm/shot/<id>) */
  assert.match(read("netlify/lib/farm.mjs"), /url: "\/api\/edits\/farm\/shot\/" \+ s/);
  assert.match(read("netlify/functions/edits.mjs"), /GET farm\/shot\/<id>/);
  /* tap a thumbnail: the dialog opens with the close button focused */
  const thumb = { getAttribute: () => "/api/edits/farm/shot/shot002", focus() { focused = "thumb"; } };
  thumb.closest = (q) => (q === "[data-shot]" ? thumb : null);
  const click = (target) => { const ev = { target, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} }; for (const fn of listeners.click) fn(ev); return ev; };
  const key = (k) => { const ev = { key: k, preventDefault() {} }; for (const fn of listeners.keydown) fn(ev); };
  assert.equal(click(thumb).prevented, true);
  let V = H.shotState();
  assert.ok(V);
  assert.deepEqual(V.root.attrs, { role: "dialog", "aria-modal": "true", "aria-label": "Screenshot" });
  assert.equal(V.root.className, "shotview");
  assert.match(V.root.innerHTML, /src="\/api\/edits\/farm\/shot\/shot002"/);
  assert.equal(focused, "close"); assert.ok(cls.has("shot-open")); assert.equal(body.kids.length, 1);
  /* a tap on the picture keeps it open; Tab stays on ×; Esc closes and gives focus back to the thumbnail */
  click(V.root.img); assert.ok(H.shotState());
  focused = null; key("Tab"); assert.equal(focused, "close");
  key("Escape");
  assert.equal(H.shotState(), null); assert.equal(focused, "thumb"); assert.ok(!cls.has("shot-open")); assert.equal(body.kids.length, 0);
  /* × closes; a tap beside the picture (the dark backdrop) closes */
  click(thumb); click(H.shotState().root.closeBtn); assert.equal(H.shotState(), null);
  click(thumb); V = H.shotState(); click(V.root); assert.equal(H.shotState(), null);
  /* the CSS: fitted to the screen, above everything */
  const css = read("hq.html");
  assert.match(css, /\.shotview\{position:fixed;inset:0;z-index:2100;/);
  assert.match(css, /\.shotimg\{max-width:100%;max-height:100%;object-fit:contain;/);
});
