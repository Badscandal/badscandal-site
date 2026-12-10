/* Each phone's log (10 Dec 2026, Luke: "a log is added to the phone section, and it says what happened and how it was
   fixed"). farm-link keeps it and sends it with the phone every sync. What it pins:
   - HQ keeps each row's what happened / how it was fixed / then / tone / screen, newest 15, and drops a bad row alone;
   - the phone card shows them newest first, the first three open and the rest folded, with a link to the screen;
   - a phone with nothing wrong says so.
   Every name, handle and phone id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-10T18:00:00Z");
const PHONE = "00008110-00000000000000AA";
const row = (i, extra = {}) => ({ id: "lmadeup" + i, at: NOW - i * 3600000, account: "instagram:made_up_ig",
  what: "Instagram warm-up for @made_up_ig failed. On the screen: Allow TikTok to access your contacts",
  fix: "Claude looked at the screen and pressed Don't Allow", outcome: "Ran again: it went through", tone: "ok", ...extra });

test("HQ keeps the phone's log from the sync", async () => {
  const store = memoryDesk();
  await store.setJSON("farm/settings.json", { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true, accounts: [] });
  const log = [row(1, { shot: "pshotmadeup1" }), { id: "x", what: "no account" }, row(2, { tone: "sideways" })]
    .concat(Array.from({ length: 20 }, (_, i) => row(i + 3)));
  await F.sync(store, { v: 1, phones: [{ udid: PHONE, name: "Blue Iphone13", online: true, log }], accounts: [], schedule: [], activity: [] }, NOW);
  const ph = (await F.overview(store, NOW)).phones[0];
  assert.equal(ph.log.length, 14, "the newest 15 looked at, the bad one dropped");
  assert.deepEqual(ph.log[0], { id: "lmadeup1", at: NOW - 3600000, account: "instagram:made_up_ig", what: row(1).what, fix: row(1).fix,
    outcome: "Ran again: it went through", tone: "ok", shot: "pshotmadeup1" });
  assert.equal(ph.log[1].tone, "bad", "an unknown tone reads as not fixed");
});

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
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("the phone card shows what happened, how it was fixed and how it ended", () => {
  const H = page();
  const f = { now: NOW, timezone: "Europe/Dublin", accounts: [{ id: "instagram:made_up_ig", handle: "made_up_ig", label: "@made_up_ig (Instagram)" }], schedule: [] };
  const log = [row(5, { id: "lmadeup5", tone: "bad", what: "TikTok warm-up for @made_up_tt failed. On the screen: a sign-in page", fix: "Claude looked at the screen and pressed nothing: it needs a person", outcome: "Needs you" }),
    row(1, { shot: "pshotmadeup1" }), row(2, { tone: "wait", outcome: "Running it again" }), row(30), row(40)];
  const h = H.phoneCard({ udid: PHONE, name: "Blue Iphone13", online: true, accounts: ["instagram:made_up_ig"], log }, f), t = text(h);
  assert.match(t, /Log Fixed Today 17:00 @made_up_ig \(Instagram\) What happened Instagram warm-up for @made_up_ig failed\. On the screen: Allow TikTok to access your contacts How it was fixed Claude looked at the screen and pressed Don&#39;t Allow Then Ran again: it went through See the screen/);
  assert.match(t, /Fixing Today 16:00/);
  assert.match(t, /Not fixed Today 13:00 .* Needs you/);
  assert.match(t, /2 older/);
  assert.ok(t.indexOf("Today 17:00") < t.indexOf("Today 16:00") && t.indexOf("Today 16:00") < t.indexOf("Today 13:00"), "newest first");
  assert.match(h, /href="\/api\/edits\/farm\/shot\/pshotmadeup1"/);
  assert.match(text(H.phoneLogHtml({ log: [] }, f)), /Nothing has gone wrong on this phone lately/);
});
