/* 7 Dec 2026 (Start over; Luke: "i wanna start over once the new dashboard is built with the new edit ui"): POST
   /api/edits/posts/startover {confirm: "START OVER"} deletes every edit still waiting in HQ (uploading, ready, taken,
   saved) with its pieces and the Review list cache, and nothing else. Luke's own login only. Made-up names, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import * as People from "../netlify/lib/people.mjs";

const NOW = Date.parse("2026-12-07T15:00:00Z");
const H = 3600000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const ENV = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER })[k];
const LOGINS = memoryDesk();
/* a second admin (not the owner), with a made-up email */
const HELPER = await (async () => {
  const { person } = await People.addPerson(LOGINS, NOW - H, { name: "Lilian", email: "helper@example.com", role: "admin" });
  const { token } = await People.newLink(LOGINS, NOW - H, { id: person.id });
  return People.setPassword(LOGINS, NOW - H, { token, password: "a made up password 1" });
})();
async function call(path, { method = "POST", body, cookie = true, origin = ORIGIN, headers = {}, store, as = null } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW, as ? { id: as.id, pv: as.pv } : null));
  if (origin && method !== "GET") h.origin = origin;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null || method === "GET" ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: ENV, prod: false, store: () => store, auth: () => LOGINS, drive: null, now: () => NOW, fetch: () => { throw new Error("no network in tests"); }, stats: () => memoryDesk(), after: () => {} });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const rec = (name, state, o = {}) => ({ name, state, song: "touchme", line: "A Made Up Film (1999)", fileName: "VID_1.mp4", size: 10, chunks: 2, sha256: "0".repeat(64), readyAt: NOW - H, ...o });
async function filled() {
  const store = memoryDesk();
  const put = async (r) => { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", "x"); await store.set("postpart/" + r.name + "/1", "y"); };
  await put(rec("edit_uploading_1", "uploading"));
  await put(rec("edit_ready_1", "ready"));
  await put(rec("edit_ready_2", "ready"));
  await put(rec("edit_taken_1", "taken", { taken: { page: "pgmadeup01", pageName: "Sample Fan Page", by: "Luke", at: NOW - 2 * H } }));
  await put(rec("edit_taken_seen", "taken", { taken: { page: "pgmadeup01", pageName: "Sample Fan Page", by: "Luke", at: NOW - 3 * H } }));
  await put(rec("edit_saved_1", "confirming", { confirmUntil: NOW + 60000, taken: { page: "pgmadeup01", pageName: "Sample Fan Page", by: "Luke", at: NOW - 4 * H } }));
  await put(rec("edit_finishing_1", "finishing"));
  await store.set("postpart/edit_orphan_1/0", "z");
  await store.setJSON("postused/edit_used_1.json", rec("edit_used_1", "used"));
  await store.setJSON("decision/edit_used_1.json", { choice: "approve" });
  await store.setJSON("review.json", { at: NOW - H, folder: "x", previews: {} });
  await store.setJSON(B.takenKey("2026-12"), [
    { edit: "edit_taken_1", page: "pgmadeup01", at: NOW - 2 * H, by: "Luke" },
    { edit: "edit_taken_seen", page: "pgmadeup01", at: NOW - 3 * H, by: "Luke" },
    { edit: "edit_saved_1", page: "pgmadeup01", at: NOW - 4 * H, by: "Luke" },
  ]);
  const seenRows = [{ page: "pgmadeup01", platform: "instagram", match: "exact", edit: "edit_taken_seen", url: "", day: "2026-12-07", bot: "Steve", at: NOW - H, note: "" }];
  await store.setJSON(B.seenKey("2026-12"), seenRows);
  return { store, seenRows };
}

test("startover: Luke's own login only (no cookie 401, another site 403, another admin 403); the sample saves nothing", async () => {
  const { store } = await filled();
  const before = store._map.size;
  assert.equal((await call("/api/edits/posts/startover", { cookie: false, body: { confirm: "START OVER" }, store })).s, 401);
  assert.equal((await call("/api/edits/posts/startover", { cookie: false, headers: { authorization: "Bearer " + WORKER }, body: { confirm: "START OVER" }, store })).s, 401, "the worker key");
  assert.equal((await call("/api/edits/posts/startover", { origin: "https://example.com", body: { confirm: "START OVER" }, store })).s, 403);
  const other = await call("/api/edits/posts/startover", { as: HELPER, body: { confirm: "START OVER" }, store });
  assert.equal(other.s, 403); assert.equal(other.j.error, "Only Luke can start over.");
  const sample = await call("/api/edits/posts/startover?sample=1", { body: { confirm: "START OVER" }, store });
  assert.deepEqual([sample.s, sample.j.ok, sample.j.sample], [200, false, true]);
  assert.equal(store._map.size, before, "nothing deleted");
});

test("startover: needs the words typed; anything else deletes nothing", async () => {
  const { store } = await filled();
  const before = store._map.size;
  for (const confirm of [undefined, "", "start", "START", "yes"]) {
    const r = await call("/api/edits/posts/startover", { body: { confirm }, store });
    assert.equal(r.s, 400, String(confirm)); assert.equal(r.j.error, "Type START OVER to confirm. Nothing was deleted.");
  }
  assert.equal(store._map.size, before);
});

test("startover: every waiting edit and its pieces go, the Review cache goes; leaving, used, decisions and sightings stay", async () => {
  const { store, seenRows } = await filled();
  const r = await call("/api/edits/posts/startover", { body: { confirm: " start  over " }, store });
  assert.equal(r.s, 200, r.text);
  assert.deepEqual(r.j, { ok: true, removed: 6 });
  const keys = [...store._map.keys()].sort();
  assert.deepEqual(keys.filter((k) => k.startsWith("post/")), ["post/edit_finishing_1.json"]);
  assert.deepEqual(keys.filter((k) => k.startsWith("postpart/")), ["postpart/edit_finishing_1/0", "postpart/edit_finishing_1/1"]);
  assert.ok(keys.includes("postused/edit_used_1.json") && keys.includes("decision/edit_used_1.json"));
  assert.ok(!keys.includes("review.json"));
  assert.deepEqual(await store.get(B.seenKey("2026-12"), { type: "json" }), seenRows, "sightings untouched");
  /* the take rows: gone ones are marked back (Done stops asking about them); one seen posted keeps its row */
  const rows = await store.get(B.takenKey("2026-12"), { type: "json" });
  assert.deepEqual(rows.map((x) => [x.edit, x.back || 0]), [["edit_taken_1", NOW], ["edit_taken_seen", 0], ["edit_saved_1", NOW]]);
  /* the list is empty now; again = 0 */
  const list = await P.listPosts(store, NOW);
  assert.deepEqual([list.items.length, list.taken.length, list.coming], [0, 0, 0]);
  assert.deepEqual((await call("/api/edits/posts/startover", { body: { confirm: "START OVER" }, store })).j, { ok: true, removed: 0 });
});
