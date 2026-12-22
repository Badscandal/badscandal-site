/* 17 Nov 2026 (Nova): the bots' app keeps its own copy of the tool list, so new tools and options looked missing until
   someone reconnected. my_day now says how many tools the desk has and a version of the list (it changes whenever a
   tool or an option is added); the instructions say to refresh when it differs. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { callTool, TOOLS, INSTRUCTIONS, toolsVersion } from "../netlify/lib/staff-tools.mjs";

const NOW = Date.parse("2026-11-17T12:00:00Z");
const call = (d, name, args) => callTool(TOOLS.find((t) => t.name === name), args, { store: d, now: NOW, role: "bot", hq: async () => null });

test("my_day says how many tools the desk has and the list's version; a new option changes the version", async () => {
  const md = await call(memoryDesk(), "my_day", { bot: "Ledger" });
  assert.equal(md.connector.tools, TOOLS.length, "the shared connector lists every tool");
  assert.match(md.connector.version, /^[0-9a-f]{8}$/);
  /* 18 Nov 2026 night test: a version-only difference is not a reconnect, and the sentence is absent when reconnect_needed is false */
  assert.equal(md.connector.reconnect_needed, false);
  assert.equal(JSON.stringify(md).split("reconnect needed").length - 1, 0);
  const v1 = toolsVersion(TOOLS);
  /* 24 Nov 2026, Luke: money removed from HQ: fix_payment is gone, so the made-up option goes on record_spend */
  const more = TOOLS.map((t) => (t.name === "record_spend" ? { ...t, inputSchema: { ...t.inputSchema, properties: { ...t.inputSchema.properties, made_up: { type: "string" } } } } : t));
  assert.notEqual(toolsVersion(more), v1, "an added option is a new version");
  const nested = TOOLS.map((t) => t.name === "log_growth" ? { ...t, inputSchema: { ...t.inputSchema, properties: { ...t.inputSchema.properties, boosts: { type: "array", items: { type: "object", properties: { link: { type: "string" }, extra_field: { type: "number" } } } } } } } : t);
  assert.notEqual(toolsVersion(nested), v1, "a nested field is a new version");
  assert.equal(toolsVersion(TOOLS), v1, "the same list, the same version");
  assert.match(INSTRUCTIONS, /connector.*version/);
});
