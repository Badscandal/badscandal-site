/* The Library is stored (26 Dec 2026, HQ is Farm only: "stop and store everything from the content section now, unless
   it's already scheduled"). The owner switch is banks/library.json {stored:true} (B.libraryStored / B.setLibraryStored,
   GET/POST /api/edits/library). What it pins:
   - off (nothing saved), the Library takes and autoposts as before, and the Calendar books a Library video;
   - on: posts/take and farm/autopost answer 410 code "stored" and change nothing; the Calendar refuses a Library
     video with code "stored", and still books a video uploaded in New post;
   - only the owner can flip it (403 for any other login); the switch reads back what was saved.
   Every name and key is made up. HTTP goes only to an in-process handler backed by in-memory stores. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import { room, accounts, NOW, sha } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";

const json = async (p) => { const r = await p; return { status: r.status, j: await r.json() }; };
const LIB = ["lib-made-up-a", "lib-made-up-b"], DAY = "2026-12-10";
/* the fixture's group, with two Library videos (not uploaded in New post) ready in it */
async function shelf() {
  const x = await room();
  const [pg] = await x.s.get(B.PAGES_KEY, { type: "json" });
  for (const n of LIB) {
    await x.s.setJSON("post/" + n + ".json", { name: n, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "madeupsong", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - 3600000, presetId: null });
    await x.s.set("postpart/" + n + "/0", new Uint8Array(10).fill(7));
  }
  return { ...x, page: pg.id };
}
const rec = (s, n) => s.get("post/" + n + ".json", { type: "json" });
const farmItems = async (s) => ((await s.get(F.POSTS, { type: "json" })) || {}).items || [];
const store = (x) => json(x.send("library", { stored: true }));

test("off (nothing saved): the Library takes, autoposts and books on the Calendar as before", async () => {
  const x = await shelf();
  assert.equal(await B.libraryStored(x.s), false);
  assert.deepEqual((await json(x.send("library"))).j, { stored: false });
  const take = await json(x.send("posts/take", { name: LIB[0], page: x.page }));
  assert.equal(take.status, 200, JSON.stringify(take.j));
  assert.equal((await rec(x.s, LIB[0])).state, "taken");
  const plan = await F.calendar(x.s, { op: "add", edit: LIB[1], accounts, day: DAY }, NOW);
  assert.equal(plan.ok, true, JSON.stringify(plan));
  const ap = await json(x.send("farm/autopost", { name: LIB[1], page: x.page }));
  assert.equal(ap.status, 200, JSON.stringify(ap.j));
  assert.ok((await farmItems(x.s)).some((i) => i.edit === LIB[1]));
});

test("on: take and autopost answer 410 \"stored\" and change nothing; a Library video can't be booked", async () => {
  const x = await shelf();
  const on = await store(x);
  assert.equal(on.status, 200); assert.deepEqual(on.j, { stored: true });
  assert.equal(await B.libraryStored(x.s), true);
  const saved = await x.s.get(B.LIBRARY_KEY, { type: "json" });
  assert.equal(saved.stored, true); assert.equal(typeof saved.at, "string");
  assert.deepEqual((await json(x.send("library"))).j, { stored: true });
  const take = await json(x.send("posts/take", { name: LIB[0], page: x.page }));
  assert.equal(take.status, 410); assert.equal(take.j.code, "stored"); assert.match(take.j.error, /Calendar/);
  const ap = await json(x.send("farm/autopost", { name: LIB[1], page: x.page }));
  assert.equal(ap.status, 410); assert.equal(ap.j.code, "stored");
  for (const n of LIB) { const r = await rec(x.s, n); assert.equal(r.state, "ready", n + " is kept"); assert.equal(r.taken, undefined); }
  assert.deepEqual(await farmItems(x.s), [], "nothing was booked");
  /* the Calendar: the preview and the apply both refuse it */
  const plan = await F.calendar(x.s, { op: "add", edit: LIB[0], accounts, day: DAY }, NOW);
  assert.equal(plan.ok, false); assert.equal(plan.refusal.code, "stored", JSON.stringify(plan));
  const route = await json(x.send("calendar/plan", { op: "add", edit: LIB[0], accounts, day: DAY }));
  assert.equal(route.j.ok, false); assert.equal(route.j.refusal.code, "stored");
  const apply = await json(x.send("calendar/apply", { op: "add", edit: LIB[0], accounts, day: DAY }));
  assert.notEqual(apply.status, 200); assert.equal(apply.j.applied, false);
  assert.deepEqual(await farmItems(x.s), []);
  assert.equal((await rec(x.s, LIB[0])).state, "ready");
  /* turned off again, the Library books as before */
  assert.deepEqual((await json(x.send("library", { stored: false }))).j, { stored: false });
  assert.equal((await json(x.send("posts/take", { name: LIB[0], page: x.page }))).status, 200);
});

test("on: a video uploaded in New post is still booked on the Calendar", async () => {
  const x = await shelf();
  await store(x);
  const bytes = movie(1080, 1920);
  const { j: begun } = await json(x.send("posts/upload/begin", { kind: "movie", size: bytes.length, sha256: sha(bytes) }));
  await x.send("posts/upload/chunk?name=" + begun.name + "&i=0", bytes);
  const done = await json(x.send("posts/upload/commit", { name: begun.name, claude: true, calendar: true }));
  assert.equal(done.status, 200, JSON.stringify(done.j));
  assert.equal((await rec(x.s, begun.name)).own, true);
  const [q] = await C.waiting(x.s, NOW);
  await C.answer(x.s, { ...q, caption: "Made up caption #test", frames: 8 }, NOW);
  const req = { op: "add", edit: begun.name, accounts, day: DAY, captionVersion: (await C.status(x.s, begun.name)).draft.version };
  const plan = await F.calendar(x.s, req, NOW);
  assert.equal(plan.ok, true, JSON.stringify(plan));
  const applied = await F.calendar(x.s, { ...req, rev: plan.rev }, NOW, true);
  assert.equal(applied.applied, true, JSON.stringify(applied));
  assert.deepEqual((await farmItems(x.s)).filter((i) => i.edit === begun.name).map((i) => i.platform).sort(), ["instagram", "tiktok"]);
  for (const n of LIB) assert.equal((await rec(x.s, n)).state, "ready", "the Library is untouched");
});

test("on: the Calendar's Post now (autopost) still takes a video uploaded in New post; a Library one stays 410", async () => {
  const x = await shelf();
  await store(x);
  const bytes = movie(1080, 1920);
  const { j: begun } = await json(x.send("posts/upload/begin", { kind: "movie", size: bytes.length, sha256: sha(bytes) }));
  await x.send("posts/upload/chunk?name=" + begun.name + "&i=0", bytes);
  assert.equal((await json(x.send("posts/upload/commit", { name: begun.name, claude: true, calendar: true }))).status, 200);
  const [q] = await C.waiting(x.s, NOW);
  await C.answer(x.s, { ...q, caption: "Made up caption #test", frames: 8 }, NOW);
  const ap = await json(x.send("farm/autopost", { name: begun.name, accounts, captionVersion: (await C.status(x.s, begun.name)).draft.version }));
  assert.equal(ap.status, 200, JSON.stringify(ap.j));
  assert.notEqual(ap.j.code, "stored");
  assert.equal((await json(x.send("farm/autopost", { name: LIB[1], accounts }))).status, 410);
});

test("only the owner can flip the switch; any other login gets 403 and nothing changes", async () => {
  const x = await shelf();
  const editor = { id: "u0000000001", name: "Test Editor", role: "admin", hash: "fixture", pv: 1, scheduleOwn: true };
  await x.people.setJSON("auth/users.json", { users: [editor] });
  const r = await json(x.send("library", { stored: true }, editor));
  assert.equal(r.status, 403); assert.match(r.j.error, /Owner access required/);
  assert.deepEqual((await json(x.send("library", null, editor))).j, { stored: false }, "the login itself works: it can read the switch");
  assert.equal(await B.libraryStored(x.s), false);
  assert.equal(await x.s.get(B.LIBRARY_KEY, { type: "json" }), null);
  await store(x);
  assert.equal((await json(x.send("library", { stored: false }, editor))).status, 403);
  assert.equal(await B.libraryStored(x.s), true, "the owner's choice stands");
  /* only a strict true stores it */
  for (const v of ["true", 1, null]) {
    await x.send("library", { stored: v });
    assert.equal(await B.libraryStored(x.s), false, String(v));
  }
});
