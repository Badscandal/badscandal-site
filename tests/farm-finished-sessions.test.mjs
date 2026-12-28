/* A past day in the farm schedule (21 Dec 2026, Luke: it "just showed warmings as cancelled"). The farm reports a
   finished session, check or numbers read as "completed"; HQ dropped that status, so a past day kept only its cancelled
   rows. What it pins: finished sessions stay on the schedule beside the cancelled ones, and a post or story is never
   taken as "completed". Every name, handle and phone id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { readFileSync } from "node:fs";

const NOW = Date.parse("2026-12-21T05:00:00Z"), H = 3600000;
const PHONE = "00008110-00000000000000AA", ACC = "tiktok:made_up_tt";

test("a finished session stays on the schedule; a post is never 'completed'", async () => {
  const store = memoryDesk();
  await store.setJSON("farm/settings.json", { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, seeded: true,
    accounts: [{ id: ACC, platform: "tiktok", handle: "made_up_tt", page: "", phone: PHONE, enabled: true }] });
  const row = (id, kind, status, hoursAgo) => ({ id, account: ACC, kind, at: NOW - hoursAgo * H, status });
  await F.sync(store, { v: 1, phones: [], accounts: [{ id: ACC, phone: PHONE, status: "posting" }], activity: [], posts: [], acks: [],
    schedule: [row("wdone00000000001", "warm", "completed", 20), row("hdone00000000001", "health", "completed", 19), row("sdone00000000001", "stats", "completed", 9),
      row("wgone00000000001", "warm", "cancelled", 21), row("pfake00000000001", "post", "completed", 12),
      row("sfake00000000001", "story", "completed", 10)] }, NOW);
  const ov = await F.overview(store, NOW);
  const got = Object.fromEntries(ov.schedule.map((r) => [r.id, r.status]));
  assert.equal(got.wdone00000000001, "completed");
  assert.equal(got.hdone00000000001, "completed");
  assert.equal(got.sdone00000000001, "completed");
  assert.equal(got.wgone00000000001, undefined, "28 Dec 2026: nothing cancelled is listed");
  assert.equal(got.sfake00000000001, undefined);
  assert.equal(got.pfake00000000001, undefined);
});

/* 28 Dec 2026 (Luke: "any cancelled video should be removed from the farm it shouldnt show as cancelled"): the page has
   no Cancelled filter or tab; skipped farm tasks get a Skipped one only when there is one */
test("the Calendar names no Cancelled filter or tab", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /\["cancelled", "Cancelled"\]/);
  assert.match(js, /\["skipped", "Skipped"\]/);
});

