/* Accounts set up on the Mac (10 Dec 2026, Luke: "add all the accounts"). farm-link sends the accounts Luke set up on a
   farm phone once, in its sync (newAccounts); HQ adds them like + Add account. What it pins:
   - a TikTok + Instagram pair becomes ONE niche (same record), both on the farm, on the phone given, with the niche
     searches for warm-ups (the movie-edit defaults replaced) and a new account's warm-up;
   - a handle HQ already has is never changed (status exists); a lone new TikTok next to a known Instagram joins its
     niche; a bad entry fails on its own and the rest still go in;
   - only the worker key can send it; the sync's own answer is unchanged.
   Every name, handle and phone id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "../netlify/lib/accounts.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-10T01:00:00Z");
const ADMIN = "made-up-admin-password", WORKER = "made-up-worker-token-0123456789", ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const env = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
const PHONE_A = "00008110-00000000000000AA", PHONE_B = "00008101-00000000000000BB";
const TERMS = ["breakup quotes", "know your worth"];

async function freshStore() {
  const store = memoryDesk();
  await store.setJSON("banks/pages.json", [{ id: "pgmovieedit1", name: "Movie edits", family: "movie", styles: ["movie"], tiktok: "made_up_tt", instagram: "made_up_ig", youtube: "", runBy: "" },
    { id: "pgsoloinsta1", name: "Solo", family: "stock", styles: ["stock"], tiktok: "", instagram: "made_up_solo_ig", youtube: "", runBy: "" }]);
  await store.setJSON("farm/settings.json", { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true,
    accounts: [{ id: "tiktok:made_up_tt", platform: "tiktok", handle: "made_up_tt", page: "pgmovieedit1", phone: PHONE_B, enabled: true }] });
  return store;
}
async function call(path, { body, headers = {}, cookie = false, store }) {
  const h = { ...headers };
  if (cookie) { h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW)); h.origin = ORIGIN; }
  const req = new Request(ORIGIN + path, { method: "POST", headers: h, body: JSON.stringify(body) });
  const res = await handleEdits(req, { env, prod: false, store: () => store, auth: () => memoryDesk(), now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  return { s: res.status, j: await res.json().catch(() => null) };
}

test("a new pair is one niche, on its phone, with the niche searches; known handles are left alone", async () => {
  const store = await freshStore();
  const out = await A.addFromFarm(store, NOW, [
    { key: "pg-a", tiktok: "@made_up_pair_tt", instagram: "made_up_pair_ig", phone: PHONE_A, posts: ["stock"], searchTerms: TERMS },
    { key: "pg-b", tiktok: "made_up_tt", phone: PHONE_B, posts: ["stock"], searchTerms: TERMS },
    { key: "pg-c", instagram: "made_up_ig2", phone: "", posts: ["stock"] },
    { key: "pg-d", tiktok: "made_up_lone_tt", instagram: "made_up_solo_ig", phone: PHONE_B, posts: ["stock"], searchTerms: TERMS },
  ]);
  assert.deepEqual(out.map((o) => o.status), ["added", "exists", "failed", "added"]);
  assert.deepEqual(out[0].added, ["tiktok:made_up_pair_tt", "instagram:made_up_pair_ig"]);
  assert.match(out[2].why, /No phone/);

  const pages = await B.readPagesStrict(store);
  const pair = A.holderOf(pages, "tiktok", "made_up_pair_tt");
  assert.ok(pair && pair.instagram === "made_up_pair_ig", "the pair shares one record");
  /* 11 Dec 2026 (library-pick-lock; intended change; Luke: "the niche is not set for those new phones"): a niche the farm
     adds is "Not set yet" whatever farm-link sends as posts: it posts nothing until Luke sets it up */
  assert.deepEqual(B.stylesOf(pair), []);
  assert.equal(pair.notSet, true);
  assert.equal(pair.fromFarm, true);
  assert.equal(A.holderOf(pages, "tiktok", "made_up_lone_tt").id, "pgsoloinsta1", "a lone new TikTok joins its Instagram's niche");

  const s = await F.readSettings(store);
  const acc = (id) => s.accounts.find((a) => a.id === id);
  for (const id of ["tiktok:made_up_pair_tt", "instagram:made_up_pair_ig"]) {
    assert.equal(acc(id).phone, PHONE_A);
    assert.equal(acc(id).enabled, true);
    assert.deepEqual(acc(id).warming.searchTerms, TERMS);
    assert.equal(acc(id).warming.daysNeeded, 7, "a new account's warm-up");
  }
  assert.equal(acc("tiktok:made_up_tt").phone, PHONE_B, "a known account is not touched");
  assert.notDeepEqual(acc("tiktok:made_up_tt").warming.searchTerms, TERMS);
});

test("only the farm's worker key sends them, and the sync answers as before plus newAccounts", async () => {
  const store = await freshStore();
  const body = { phones: [], accounts: [], newAccounts: [{ key: "pg-a", tiktok: "made_up_pair_tt", phone: PHONE_A, posts: ["stock"] }] };
  assert.equal((await call("/api/edits/farm/sync", { body, cookie: true, store })).s, 401, "the login can't sync");
  const r = await call("/api/edits/farm/sync", { body, headers: AUTH, store });
  assert.equal(r.s, 200);
  assert.equal(r.j.newAccounts[0].status, "added");
  assert.ok(r.j.settings, "the usual answer is still there");
  const again = await call("/api/edits/farm/sync", { body, headers: AUTH, store });
  assert.equal(again.j.newAccounts[0].status, "exists");
  const plain = await call("/api/edits/farm/sync", { body: { phones: [], accounts: [] }, headers: AUTH, store });
  assert.equal(plain.j.newAccounts, undefined);
});

test("a handle HQ has that was never on the farm goes on it, on its phone; one the farm knows (even off) stays as is", async () => {
  /* 10 Dec 2026 (Luke: "the black iphone has a new tiktok account so that should show up on the schedule and phones section") */
  const store = await freshStore();
  const pages = await B.readPagesStrict(store);
  pages.push({ id: "pgnewniche01", name: "Niche", family: "stock", styles: ["stock"], tiktok: "made_up_newtt", instagram: "", youtube: "", runBy: "" });
  await store.setJSON("banks/pages.json", pages);
  const s0 = await F.readSettings(store);
  s0.accounts[0].enabled = false;
  await store.setJSON("farm/settings.json", s0);
  const before = JSON.stringify(await B.readPagesStrict(store));
  const out = await A.addFromFarm(store, NOW, [
    { key: "pg-new", tiktok: "@made_up_newtt", phone: PHONE_B, posts: ["stock"], searchTerms: TERMS },
    { key: "pg-b", tiktok: "made_up_tt", phone: PHONE_A, posts: ["stock"], searchTerms: TERMS },
  ]);
  assert.deepEqual(out.map((o) => [o.status, o.added]), [["added", ["tiktok:made_up_newtt"]], ["exists", []]]);
  const s = await F.readSettings(store);
  const nt = s.accounts.find((a) => a.id === "tiktok:made_up_newtt");
  assert.equal(nt.phone, PHONE_B);
  assert.equal(nt.page, "pgnewniche01");
  assert.equal(nt.enabled, true);
  assert.deepEqual(nt.warming.searchTerms, TERMS);
  const tt = s.accounts.find((a) => a.id === "tiktok:made_up_tt");
  assert.equal(tt.enabled, false, "switched off stays off");
  assert.equal(tt.phone, PHONE_B, "and on its own phone");
  assert.equal(JSON.stringify(await B.readPagesStrict(store)), before, "no record changed");
});
