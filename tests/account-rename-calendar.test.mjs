/* 29 Dec 2026 (Luke: "those old accounts names don't show up anywhere"): a renamed YouTube channel that isn't on a phone.
   Its Short waits, and the calendar's warning names the channel's current @, while the pair it is booked under keeps the
   handle the page holds it by (the identity; a client that sends that pair is not refused). Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { room, accounts, NOW as now, sha } from "./library-caption-fixture.mjs";
import * as C from "../netlify/lib/library-captions.mjs";
import * as F from "../netlify/lib/farm.mjs";
import { movie } from "./clip-fixture.mjs";

const portrait = movie(1080, 1920);
async function ok(p) { const r = await p, d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); return d; }

test("a renamed channel not on a phone: the calendar's held-Short warning says its current @, never the old one", async () => {
  const { s, send } = await room();
  const [pg] = await s.get("banks/pages.json", { type: "json" });
  const pair = { page: pg.id, handle: "example_shorts", source: accounts[0] };
  await s.setJSON("banks/pages.json", [{ ...pg, youtube: pair.handle }]);
  /* the channel was renamed on the phone: its id keeps the handle it was added with */
  const doc = await s.get(F.SETTINGS, { type: "json" });
  doc.accounts.push({ id: "youtube:example_shorts", platform: "youtube", handle: "example_renamed", page: pg.id, phone: "", enabled: false });
  await s.setJSON(F.SETTINGS, doc);
  const { name } = await ok(send("posts/upload/begin", { kind: "movie", size: portrait.length, sha256: sha(portrait) }));
  await ok(send("posts/upload/chunk?name=" + name + "&i=0", portrait));
  await ok(send("posts/upload/commit", { name, claude: true, calendar: true }));
  const [request] = await C.waiting(s, now);
  await C.answer(s, { ...request, caption: "Example caption #test", frames: 8 }, now);
  const b = { op: "add", edit: name, accounts, day: "2026-12-10", time: "19:35", pair, captionVersion: (await C.status(s, name)).draft.version };
  const p = await F.calendar(s, b, now);
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.ok(p.warnings.some((w) => /YouTube @example_renamed isn't on a phone yet/.test(w)), JSON.stringify(p.warnings));
  assert.doesNotMatch(JSON.stringify(p.warnings), /@example_shorts/);
  assert.equal(p.youtube[0].handle, "example_shorts", "the pair keeps the handle the page holds the channel by");
});
