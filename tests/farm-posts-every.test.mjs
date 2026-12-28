/* HQ › Accounts: how often an account posts is ONE control, "[N] posts every [X] days" (11 Dec 2026). Luke: "lets make
   the settings make more sense do how often (one post every 1 days) it should give us the option to change posts amount
   too like 2 posts every x or 3 posts every x". What it pins (netlify/lib/farm.mjs, js/hq-edits.js):
   - posting.posts (1-3) with posting.everyDays (1-30); the old fields are still written for farm-link;
   - a setting saved before keeps exactly its old pace, and reads as the new words;
   - the scheduler: at most N posts in any X days in a row, at most ceil(N / X) on one day, never more than 3;
   - the words: "1 post every day", "2 posts every 3 days"; the account page shows them and both numbers.
   Every name and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const TZ = "Europe/Dublin";
const TODAY = F.dayOf(NOW, TZ);
const LEGACY = { on: true, everyDays: 7, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 };   /* the default before */
const POSTING = { status: "posting", postDay: 20 };

test("cleanPosting: the new control stores posts + everyDays, caps at 3 and 30, and fills the old fields for farm-link", () => {
  assert.deepEqual(F.cleanPosting({ posts: 2, everyDays: 3 }, LEGACY), { on: true, posts: 2, everyDays: 3, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 1 });
  assert.deepEqual(F.cleanPosting({ posts: 3, everyDays: 1 }, LEGACY), { on: true, posts: 3, everyDays: 1, perDayFirst10: 3, perDayAfter: 3, maxPerDay: 3 });
  assert.deepEqual(F.cleanPosting({ posts: 3, everyDays: 2 }, LEGACY), { on: true, posts: 3, everyDays: 2, perDayFirst10: 2, perDayAfter: 2, maxPerDay: 2 });
  assert.equal(F.cleanPosting({ posts: 9, everyDays: 99 }, LEGACY).posts, 3, "never more than 3");
  assert.equal(F.cleanPosting({ posts: 9, everyDays: 99 }, LEGACY).everyDays, 30);
  assert.equal(F.cleanPosting({ posts: 0, everyDays: 1 }, LEGACY).posts, 1);
  /* once set, a later change of one number keeps the other */
  assert.deepEqual(F.cleanPosting({ everyDays: 5 }, { on: true, posts: 2, everyDays: 3 }), { on: true, posts: 2, everyDays: 5, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 1 });
  assert.equal(F.cleanPosting({ on: false }, { on: true, posts: 2, everyDays: 3 }).on, false);
  /* an old setting stays old (no posts) until the control is used */
  assert.deepEqual(F.cleanPosting({}, LEGACY), LEGACY);
  assert.equal(F.cleanPosting({ everyDays: 3 }, LEGACY).posts, undefined);
});

test("old settings read as the new words and keep their exact pace", () => {
  assert.deepEqual(F.paceOf(LEGACY), { posts: 1, everyDays: 7, first10: null });
  assert.equal(F.paceWords(LEGACY), "1 post every 7 days");
  assert.equal(F.paceWords(F.defaultPosting()), "1 post every 7 days", "a new account");
  const daily = { on: true, everyDays: 1, perDayFirst10: 1, perDayAfter: 2, maxPerDay: 3 };
  assert.deepEqual(F.paceOf(daily), { posts: 2, everyDays: 1, first10: 1 });
  assert.equal(F.paceWords(daily), "2 posts every day (1 a day for its first 10 posting days)");
  assert.equal(F.paceWords({ ...daily, perDayFirst10: 2 }), "2 posts every day");
  assert.equal(F.paceWords({ ...daily, perDayAfter: 3, maxPerDay: 1 }), "1 post every day", "never above maxPerDay");
  /* 28 Dec 2026 (Luke: "remove that daily feature"): the words still read, but no setting limits a day or spaces the days */
  const acc = { id: "tiktok:made_up_a", posting: daily, warming: F.defaultWarming() };
  assert.equal(F.allowedOn(acc, { status: "posting", postDay: 3 }, TODAY, TODAY), Infinity);
  const weekly = { id: "tiktok:made_up_a", posting: LEGACY, warming: F.defaultWarming() };
  const items = [{ id: "s1", account: weekly.id, day: TODAY, status: "scheduled" }];
  assert.equal(F.gapOk(weekly, items, TZ, TODAY, null), true);
  assert.equal(F.gapOk(weekly, items, TZ, F.addDays(TODAY, 1), null), true);
});

test("the words: singular and plural", () => {
  assert.equal(F.paceWords({ posts: 1, everyDays: 1 }), "1 post every day");
  assert.equal(F.paceWords({ posts: 2, everyDays: 1 }), "2 posts every day");
  assert.equal(F.paceWords({ posts: 1, everyDays: 4 }), "1 post every 4 days");
  assert.equal(F.paceWords({ posts: 2, everyDays: 3 }), "2 posts every 3 days");
  assert.equal(F.paceWords({ posts: 3, everyDays: 7 }), "3 posts every 7 days");
});

/* fill the schedule the way HQ does: the next day the pace allows, one post at a time */
function plan(posting, n) {
  const acc = { id: "tiktok:made_up_a", posting: F.cleanPosting(posting, LEGACY), warming: F.defaultWarming() };
  const items = [];
  for (let i = 0; i < n; i++) {
    const d = F.nextDay(acc, POSTING, items, TZ, NOW, null);
    if (!d) break;
    items.push({ id: "s" + i, account: acc.id, day: d, status: "scheduled" });
  }
  return items.map((it) => F.daysBetween(TODAY, it.day));
}
const inAnyRun = (offs, x) => Math.max(...offs.map((s) => offs.filter((k) => k >= s && k < s + x).length));

/* 28 Dec 2026: "Let HQ choose" takes the first day posting is allowed: no N in X days, no 3 a day */
test("the scheduler: no posts-a-day pace; nothing while warming or with posting off", () => {
  assert.deepEqual(plan({ posts: 1, everyDays: 1 }, 4), [0, 0, 0, 0]);
  assert.deepEqual(plan({ posts: 1, everyDays: 7 }, 5), [0, 0, 0, 0, 0]);
  const acc = { id: "tiktok:made_up_a", posting: F.cleanPosting({ posts: 2, everyDays: 3 }, LEGACY), warming: F.defaultWarming() };
  assert.equal(F.allowedOn(acc, { status: "warming", warmDay: 1 }, TODAY, TODAY), 0, "still none while warming");
  assert.equal(F.allowedOn({ ...acc, posting: { ...acc.posting, on: false } }, POSTING, TODAY, TODAY), 0);
});

test("saveSettings: the control is saved (and re-plans), the old fields filled; farm-link's fields are numbers", async () => {
  const store = memoryDesk();
  await store.setJSON(F.SETTINGS, { timezone: TZ, tzMoved: true, accounts: [{ id: "tiktok:made_up_a", platform: "tiktok", handle: "made_up_a", page: null, enabled: true, posting: LEGACY }] });
  const r = await F.saveSettings(store, { account: "tiktok:made_up_a", posting: { posts: 2, everyDays: 3 } }, NOW);
  assert.deepEqual(r.account.posting, { on: true, posts: 2, everyDays: 3, perDayFirst10: 1, perDayAfter: 1, maxPerDay: 1 });
  const saved = (await F.readSettings(store)).accounts[0].posting;
  for (const k of ["perDayFirst10", "perDayAfter", "maxPerDay", "everyDays"]) assert.equal(typeof saved[k], "number", k);
  assert.ok(Array.isArray(r.replanned));
});

/* ---------- the page ---------- */
function page() {
  const m = {}, sent = [];
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: { name: "Luke", role: "admin", owner: true }, postJSON: (url, body) => { sent.push({ url, body }); return Promise.resolve({ s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return win.HQEdits;
}

/* 28 Dec 2026 (Luke: "remove that daily feature, in settings on every account"): no How often control and no pace line */
test("page: no How often control in an account's settings, and the Overview names no pace", () => {
  const H = page();
  const acc = { id: "tiktok:made_up_a", status: "posting", warming: F.defaultWarming(), posting: { on: true, posts: 2, everyDays: 3 } };
  const h = H.accFarmSetHtml(acc);
  assert.doesNotMatch(h, /How often|data-fmpace|fmpacesay|posts every|more than 3 a day/);
  assert.match(h, /You plan the posts in the Calendar: as many a day as you book/);
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /'<p class="dmeta acpace">Posts ' \+ esc\(paceWords/);
  assert.match(js, /data-pw-suggest/, "the times panel can suggest a free day");
});

/* 11 Dec 2026 (Luke: "nothing went out on herselfjournal ijstagram today its supposed to be running the same videos as
   tiktok" / "shouod be matched to tiktok remember we decidedb"): a pace change on the TikTok plans the niche again, so
   its Instagram posts follow the TikTok ones to their new, earlier days; and no caption ever names a stock library */
test("a posting setting change moves nothing booked; captions never name a stock library", async () => {
  const store = memoryDesk();
  const tt = "tiktok:made_up_t", ig = "instagram:made_up_i", D = 86400000;
  await store.setJSON(F.SETTINGS, { timezone: TZ, tzMoved: true, accounts: [
    { id: tt, platform: "tiktok", handle: "made_up_t", page: "pgmadeup", enabled: true, posting: LEGACY, warming: { ...F.defaultWarming(), daysNeeded: 0 } },
    { id: ig, platform: "instagram", handle: "made_up_i", page: "pgmadeup", enabled: true, posting: LEGACY, warming: { ...F.defaultWarming(), daysNeeded: 0 } }] });
  await store.setJSON(F.STATE, { accounts: { [tt]: POSTING, [ig]: POSTING } });
  const items = [];
  for (let i = 0; i < 4; i++) {
    const at = NOW + (7 * i + 7) * D;
    items.push({ id: "t" + i, account: tt, platform: "tiktok", kind: "post", edit: "e" + i, at, day: F.dayOf(at, TZ), status: "scheduled", caption: "x", hq: true });
  }
  await store.setJSON(F.POSTS, { items });
  const r = await F.saveSettings(store, { account: tt, posting: { posts: 2, everyDays: 1 } }, NOW);
  assert.deepEqual(r.replanned, []);
  assert.deepEqual((await store.get(F.POSTS, { type: "json" })).items.map((x) => x.at), items.map((x) => x.at));
  assert.equal(F.stripStock("she knows ✨ #storyblocks #romanticedits"), "she knows ✨ #romanticedits");
  assert.equal(F.stripStock("a #Story Blocks b\n #pexels"), "a b");
});
