/* 22 Dec 2026, Luke: "make sure all the bots are finished in the hq remove anything they could touch". */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { STAFF_BOT_KEY: "made-up-bots-key-0123456789", STAFF_CLAUDE_KEY: "made-up-claude-key-0123456789", SHEET_FEED_KEY: "made-up-feed-key-0123456789", META_ADS_TOKEN: "made-up" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
const { BOTS } = await import("../netlify/lib/offhq.mjs");
const { default: staff } = await import("../netlify/functions/staff.mjs");
const { default: feed } = await import("../netlify/functions/feed.mjs");
const { pingBot } = await import("../netlify/lib/desk-push.mjs");
const S = await import("../netlify/lib/staff.mjs");
const { memoryDesk } = await import("../netlify/lib/staff-sample.mjs");
const ctx = { ip: "203.0.113.5", deploy: { context: "production" } };
const mcp = (path, method, params = {}, key = ENV.STAFF_BOT_KEY) => staff(new Request("https://badscandal.com" + path, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), ctx);

test("the bots are closed in the shipped code, and nothing on Netlify or the site opens them", () => {
  assert.equal(BOTS.closed, true);
  for (const f of ["lib/staff.mjs", "lib/staff-tools.mjs", "functions/staff.mjs", "functions/hq.mjs", "lib/desk-push.mjs"]) assert.doesNotMatch(readFileSync(new URL("../netlify/" + f, import.meta.url), "utf8"), /BOTS\.closed\s*=[^=]/, f);
});
test("the bots' key opens nothing: no tool list, no read, no write, on any address", async () => {
  for (const path of ["/mcp", "/mcp/forge", "/mcp?bot=nova"]) for (const [m, p] of [["initialize", {}], ["tools/list", {}], ["tools/call", { name: "my_day", arguments: { bot: "Forge" } }], ["tools/call", { name: "send_message", arguments: { bot: "Nova", to: "Luke", text: "hello", needs: "reply" } }]]) {
    const r = await mcp(path, m, p);
    assert.equal(r.status, 403, path + " " + m);
    const j = await r.json();
    assert.equal(j.result, undefined); assert.match(j.error.message, /closed/);
  }
  const api = await staff(new Request("https://badscandal.com/api/staff/board", { headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY } }), ctx);
  assert.equal(api.status, 403);
});
test("the sheet feed is shut even with its key", async () => {
  assert.equal((await feed(new Request("https://badscandal.com/api/feed/meta-daily.csv?key=" + ENV.SHEET_FEED_KEY), ctx)).status, 404);
});
test("HQ pings no bot, and their asks are off Luke's list; HQ's own farm message stays", async () => {
  let called = 0;
  assert.equal((await pingBot(memoryDesk(), Date.now(), "Laura", { kind: "upload", id: "x" }, async () => { called++; return new Response(""); })).sent, false);
  assert.equal(called, 0);
  const at = new Date().toISOString(), m = (id, from, extra = {}) => ({ id, from, to: "Luke", needs: "action", text: "made up", at, resolved: null, ...extra });
  const list = S.waitingOnLuke({ messages: [m("1", "Nova"), m("2", "Forge", { needs: "decision" }), m("3", "HQ", { chase: "d:1", chaseBot: "Kevin" }), m("4", "HQ")], lukeCards: [{ id: "c1", owner: "Forge" }], releases: [], roster: S.DEFAULT_ROSTER }, "2026-12-22", Date.now());
  assert.deepEqual(list.map((x) => x.id), ["4"]);
});
