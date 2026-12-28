/* HQ › Accounts › Phones, one card per phone (10 Dec 2026, Luke: "in the phones section make each phone clearer").
   What it pins: a tidy name with the phone's colour; what it is doing now (or that it is free / not connected); each
   account with its app, its stage in the timeline and a link to its page; today's runs; the next run; phones in name
   order. Every name, handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";

function page() {
  const m = {}, ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: null, postJSON: () => Promise.resolve({ s: 200, j: {} }) },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => Promise.resolve({ ok: true, json: async () => ({}) }), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return win.HQEdits;
}
const NOW = Date.parse("2026-12-10T12:00:00Z");
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("phone names are tidy and keep the colour", () => {
  const H = page();
  assert.equal(H.phoneName("Blue Iphone13"), "Blue iPhone 13");
  assert.equal(H.phoneName("Iphone 12 (black)"), "Black iPhone 12");
  assert.equal(H.phoneName("White Iphone 13"), "White iPhone 13");
  assert.equal(H.phoneName("iphone 15 pro max"), "iPhone 15 Pro Max");
  assert.equal(H.phoneName(""), "iPhone");
});

test("a card says which phone, what it is doing, each account's stage, today and next", () => {
  const H = page();
  const f = { now: NOW, timezone: "Europe/Dublin",
    accounts: [
      { id: "tiktok:made_up_a", handle: "made_up_a", label: "@made_up_a (TikTok)", status: "warming", warmDay: 2, warmDaysNeeded: 7 },
      { id: "instagram:made_up_b", handle: "made_up_b", label: "@made_up_b (Instagram)", status: "posting", postDay: 4 },
    ],
    schedule: [
      { id: "w1", account: "tiktok:made_up_a", kind: "warm", at: NOW - 3 * 3600000, status: "posted" },
      { id: "w2", account: "tiktok:made_up_a", kind: "warm", at: NOW + 3600000, status: "scheduled" },
      { id: "w3", account: "instagram:made_up_b", kind: "warm", at: NOW + 2 * 3600000, status: "scheduled" },
      { id: "x9", account: "tiktok:someone_else", kind: "warm", at: NOW, status: "failed" },
    ] };
  H.state().farm = f;
  const p = { udid: "00008110-000000000000AAAA", name: "Blue Iphone13", model: "iPhone 13", ios: "27.2.1", online: true, battery: 80,
    busy: { kind: "warm", item: "w2", since: NOW - 60000 }, accounts: ["tiktok:made_up_a", "instagram:made_up_b"], next: { kind: "warm", account: "instagram:made_up_b", at: NOW + 2 * 3600000 } };
  const h = H.phoneCard(p, f), t = text(h);
  assert.match(h, /class="wscard fmph fmph2 ph-blue"/);
  assert.match(t, /Blue iPhone 13 iOS 27\.2\.1 · Battery 80% Working/);
  assert.equal((t.match(/iPhone 13/g) || []).length, 1, "the heading already gives the model");
  assert.match(t, /Now Warming · @made_up_a \(TikTok\) · since \d\d:\d\d/);
  assert.match(t, /TikTok @made_up_a Warming up · day 2 of 7/);
  assert.match(t, /Instagram @made_up_b Posting · day 4/);
  assert.match(h, /data-fmacc="tiktok:made_up_a"/);
  assert.match(t, /Today 1 done · 2 still to come/);
  assert.match(t, /Next Warming · @made_up_b \(Instagram\) at \d\d:\d\d/);

  const off = text(H.phoneCard({ udid: "00008101-000000000000BBBB", name: "Spare", online: false, accounts: [] }, f));
  assert.match(off, /Offline/);
  assert.match(off, /Not connected to the Mac mini right now/);
  assert.match(off, /No account on it yet/);
  assert.match(off, /Today Nothing planned yet/);
});

test("phones are listed in name order", () => {
  const H = page();
  const h = H.phonesListHtml({ now: NOW, online: true, lastSync: NOW, accounts: [], schedule: [],
    phones: [{ udid: "00008110-000000000000CCCC", name: "White Iphone 13", online: true }, { udid: "00008101-000000000000DDDD", name: "Iphone 12 (black)", online: true }, { udid: "00008110-000000000000EEEE", name: "Blue Iphone13", online: true }] });
  const names = [...h.matchAll(/<h2>([^<]+)<\/h2>/g)].map((x) => x[1]);
  assert.deepEqual(names, ["Black iPhone 12", "Blue iPhone 13", "White iPhone 13"]);
});

test("a missed warm-up, an uncertain post and a failed post have distinct counts on the assigned phone", () => {
  const H = page(), account = "tiktok:demo";
  const f = H.state().farm = { now: NOW, timezone: "Europe/Dublin", accounts: [{id:account}], schedule:
    [["post","failed"],["post","not_visible"],["warm","failed"],["warm","completed"],["post","cancelled"],["stats","failed"]]
      .map(([kind,status],i) => ({ id:"t"+i, kind, status, account, at:NOW })) };
  f.schedule.push({kind:"post",account,status:"failed",at:NOW-86400000}, {kind:"post",account:"tiktok:other",status:"failed",at:NOW});
  const card = () => text(H.phoneCard({name:"Test",accounts:[account],online:true},f));
  assert.match(card(),/1 done · 1 failed post · 1 failed warm-up · 1 failed task · 1 post to verify/);
  f.schedule[0].status = "posted";
  assert.doesNotMatch(card(), /failed post/);
  assert.match(card(), /1 done · 1 reported by phone · 1 failed warm-up/);
  f.schedule[0].verified = "verified";
  assert.match(card(), /2 done · 1 failed warm-up/);
});
