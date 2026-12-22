import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { handle, headerText, LEGACY, MODERN, toolList } from "../netlify/lib/mcp.mjs";
import { TOOLS, INSTRUCTIONS } from "../netlify/lib/staff-tools.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";
import { DEFAULT_ROSTER, spDay } from "../netlify/lib/staff.mjs";

/* the handler under test talks to @netlify/blobs: swap it for the in-memory stand-in */
const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "correct horse", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
const fetches = [];
globalThis.fetch = async (u) => { fetches.push(String(u)); return new Response("{}", { status: 500 }); };
const { default: staff } = await import("../netlify/functions/staff.mjs");
const ctx = { ip: "203.0.113.5", deploy: { context: "production" } };
const cookie = sessionCookie(await makeSession("correct horse")).split(";")[0];

const deps = { tools: TOOLS, instructions: INSTRUCTIONS, call: async (tool, args) => ({ tool: tool.name, args }) };
const rpc = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });

test("mcp: the tools are short, described and flat, so any client can list them", () => {
  const list = toolList(TOOLS);
  /* 24 Nov 2026, Luke: money removed from HQ. The eleven income tools went (submit_income, fix_payment, income_source, income_check, link_transfer, month_check, payments, income_status, close_month, song_pl, sort_payment): 55 -> 44 */ 
  /* 29 Nov 2026 (Songs): + mark_released, 43 -> 44 */
  assert.equal(list.length, 55, /* 9 Dec 2026: + log_youtube_stats */ /* 8 Dec 2026: + youtube_health, schedule_note, - upload_take */ /* 8 Dec 2026 (Accounts v3): + post_complete */ "5 Dec 2026 (style banks): posting_check, post_seen; account_health, needs_you, song_pl (18 Nov 2026 night test), profile_jobs, profile_master, profile_rework, profile_uploaded (PR #87), profiles (L12, 18 Nov 2026), pitch_log (L7, 18 Nov 2026), instagram (B4, 17 Nov 2026), close_month (A7, 17 Nov 2026), preflight (A6, 17 Nov 2026), recommend (A3, 17 Nov 2026: Luke's decisions inbox), roster_card, link_transfer and month_check (17 Nov 2026), payments (Ledger, 16 Nov 2026), song_pages and upload_cover (Webmaster, 16 Nov 2026), song_page and propose_release (16 Nov 2026), luke_short_briefing (batch 5), twelve, the four release tools, spotify_upcoming (11 Nov 2026), sort_payment (the bank reader), task_update and record_luke_answer (14 Nov 2026), store_status (batch 3), fix_payment, income_source, record_spend and log_growth (batch 4), open_case, update_case and read_cases (19 Nov 2026)");
  for (const t of list) {
    assert.match(t.name, /^[a-z][a-z_]{2,30}$/, t.name);
    assert.ok(t.title && t.description.length > 60, t.name + " needs a real description");
    assert.equal(t.inputSchema.type, "object");
    assert.ok(t.inputSchema.required.includes("bot"), t.name + ": every call says which bot");
    for (const [k, p] of Object.entries(t.inputSchema.properties)) assert.ok(p.type && p.description, `${t.name}.${k}`);
    assert.ok(!JSON.stringify(t.inputSchema).includes("$ref"));
    assert.equal(t.annotations.destructiveHint, false);
  }
  assert.equal(new Set(list.map((t) => t.name)).size, 55); /* 9 Dec 2026: + log_youtube_stats */ /* 5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46 */ /* 29 Nov 2026 (Songs): + mark_released */ /* + read_growth (19 Nov 2026); read_claims gone with Rights; 24 Nov 2026: money removed from HQ, 55 -> 44 */
  assert.equal(list.find((t) => t.name === "my_day").annotations.readOnlyHint, true);
  assert.equal(list.find((t) => t.name === "post_update").annotations.readOnlyHint, false);
});

test("mcp legacy: initialize, the 202 for notifications, ping, tools/list, tools/call", async () => {
  for (const v of LEGACY) assert.equal((await handle(rpc("initialize", { protocolVersion: v, capabilities: {}, clientInfo: { name: "x", version: "1" } }), {}, deps)).body.result.protocolVersion, v);
  const init = await handle(rpc("initialize", { protocolVersion: "1999-01-01" }), {}, deps);
  assert.equal(init.status, 200); assert.equal(init.body.result.protocolVersion, LEGACY[0], "an unknown version gets our newest legacy one, not an error");
  assert.deepEqual(init.body.result.capabilities, { tools: { listChanged: false } }); assert.equal(init.body.result.serverInfo.name, "badscandal-hq"); assert.ok(init.body.result.instructions.length > 100);
  assert.deepEqual(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }, {}, deps), { status: 202, body: null });
  assert.deepEqual((await handle(rpc("ping"), {}, deps)).body, { jsonrpc: "2.0", id: 1, result: {} });
  const list = await handle(rpc("tools/list", {}, "abc"), { "mcp-protocol-version": "2025-06-18" }, deps);
  assert.equal(list.body.id, "abc"); assert.equal(list.body.result.tools.length, 55); /* 9 Dec 2026: + log_youtube_stats */ /* 5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46 */ /* 29 Nov 2026 (Songs): + mark_released */ /* 24 Nov 2026: money removed from HQ, 55 -> 44. content_ideas (Spark) + account_health, needs_you, song_pl (18 Nov 2026 night test) + profile_jobs, profile_master, profile_rework, profile_uploaded (PR #87) */ assert.equal(list.body.result.resultType, undefined);
  const call = await handle(rpc("tools/call", { name: "my_day", arguments: { bot: "Nova" } }), {}, deps);
  assert.equal(call.body.result.isError, false); assert.deepEqual(JSON.parse(call.body.result.content[0].text), { tool: "my_day", args: { bot: "Nova" } }); assert.equal(call.body.result.structuredContent, undefined, "one copy, not two (14 Nov 2026)");
  assert.equal(call.body.result.content[0].type, "text"); assert.match(call.body.result.content[0].text, /"my_day"/);
  assert.equal((await handle(rpc("tools/call", { name: "nope" }), {}, deps)).body.error.code, -32602, "unknown tool = a protocol error");
  const missing = await handle(rpc("tools/call", { name: "post_update", arguments: { bot: "Nova" } }), {}, deps);
  assert.equal(missing.body.result.isError, true); assert.match(missing.body.result.content[0].text, /Missing: status, message/);
  assert.equal((await handle(rpc("nope/nope"), {}, deps)).body.error.code, -32601);
  assert.deepEqual((await handle(rpc("resources/list"), {}, deps)).body.result, { resources: [] });
  assert.equal((await handle(rpc("tools/list"), { "mcp-protocol-version": "1999-01-01" }, deps)).status, 400);
  assert.equal((await handle([rpc("ping")], {}, deps)).status, 400, "no batches");
  assert.equal((await handle({ hello: 1 }, {}, deps)).body.error.code, -32600);
});

test("mcp 2026-07-28: no handshake; discover; version and header checks; resultType on every result", async () => {
  const meta = { _meta: { "io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientCapabilities": {} } };
  const disc = await handle(rpc("server/discover", meta), { "mcp-protocol-version": MODERN, "mcp-method": "server/discover" }, deps);
  assert.equal(disc.status, 200); assert.deepEqual(disc.body.result.supportedVersions, [MODERN]); assert.equal(disc.body.result.resultType, "complete");
  assert.equal(disc.body.result._meta["io.modelcontextprotocol/serverInfo"].name, "badscandal-hq");
  const list = await handle(rpc("tools/list", meta), { "mcp-protocol-version": MODERN }, deps);
  assert.deepEqual([list.body.result.resultType, list.body.result.cacheScope, list.body.result.tools.length], ["complete", "private", 55]); /* 9 Dec 2026: + log_youtube_stats */ /* 5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46 */ /* 29 Nov 2026 (Songs): + mark_released */ /* + read_growth, read_claims (19 Nov 2026); 24 Nov 2026: money removed from HQ, 55 -> 44 */
  const call = await handle(rpc("tools/call", { ...meta, name: "my_day", arguments: { bot: "Nova" } }), { "mcp-protocol-version": MODERN, "mcp-method": "tools/call", "mcp-name": "=?base64?" + btoa("my_day") + "?=" }, deps);
  assert.equal(call.body.result.resultType, "complete"); assert.equal(call.body.result.isError, false);
  const badV = await handle(rpc("tools/list", { _meta: { "io.modelcontextprotocol/protocolVersion": "2030-01-01" } }), {}, deps);
  assert.deepEqual([badV.status, badV.body.error.code, badV.body.error.data.supported[0]], [400, -32022, MODERN]);
  assert.equal((await handle(rpc("tools/call", { ...meta, name: "my_day", arguments: { bot: "Nova" } }), { "mcp-name": "post_update" }, deps)).body.error.code, -32020);
  assert.equal((await handle(rpc("tools/list", meta), { "mcp-method": "tools/call" }, deps)).body.error.code, -32020);
  /* a client must never be shown "HTTP 404" by the connector (the bots' app gave up on one, 11 Nov 2026) */
  for (const m of ["ping", "resources/list", "prompts/list", "resources/templates/list"]) { const r = await handle(rpc(m, meta), { "mcp-protocol-version": MODERN }, deps); assert.equal(r.status, 200, m); assert.equal(r.body.result.resultType, "complete", m); }
  const unknown = await handle(rpc("nope/nope", meta), {}, deps);
  assert.deepEqual([unknown.status, unknown.body.error.code], [200, -32601], "an unknown method is a protocol error, never a 404 page");
  assert.equal(headerText("=?base64?" + btoa("abc") + "?="), "abc"); assert.equal(headerText("plain"), "plain");
});

const post = (body, key, extra = {}) => staff(new Request("https://badscandal.com/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key ? { authorization: key } : {}), ...extra }, body: typeof body === "string" ? body : JSON.stringify(body) }), ctx);
const tool = async (name, args, key = "Bearer " + ENV.STAFF_BOT_KEY) => { const r = await post(rpc("tools/call", { name, arguments: args }), key); const res = (await r.json()).result; if (res && !res.isError && res.content) try { res.data = JSON.parse(res.content[0].text); } catch {} return res; };

test("connector: no key, no entry; the key rides in the header only; browsers and other methods are turned away", async () => {
  const none = await post(rpc("tools/list"));
  assert.equal(none.status, 401); assert.match(none.headers.get("www-authenticate"), /^Bearer realm=/); assert.ok(!/resource_metadata/.test(none.headers.get("www-authenticate")));
  assert.equal(none.headers.get("cache-control"), "no-store");
  assert.equal((await post(rpc("tools/list"), "Bearer wrong-key")).status, 401);
  assert.equal((await staff(new Request("https://badscandal.com/mcp?key=" + ENV.STAFF_BOT_KEY, { method: "POST", body: JSON.stringify(rpc("tools/list")) }), ctx)).status, 401, "never from the address");
  assert.equal((await post(rpc("tools/list"), ENV.STAFF_BOT_KEY)).status, 200, "a bare key works too");
  assert.equal((await post(rpc("tools/list"), "Bearer " + ENV.STAFF_BOT_KEY, { origin: "https://app.example" })).status, 200, "the key is the lock: a client that sends an Origin is not turned away");
  assert.equal((await post(rpc("tools/list"), undefined, { origin: "https://evil.example", cookie })).status, 401, "Luke's login cookie never opens the connector");
  const get = await staff(new Request("https://badscandal.com/mcp", { method: "GET", headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY } }), ctx);
  assert.equal(get.status, 405); assert.equal(get.headers.get("allow"), "POST, OPTIONS");
  assert.equal((await staff(new Request("https://badscandal.com/mcp", { method: "DELETE", headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY } }), ctx)).status, 405);
  assert.equal((await staff(new Request("https://badscandal.com/mcp", { method: "OPTIONS" }), ctx)).status, 204);
  const bad = await post("{not json", "Bearer " + ENV.STAFF_BOT_KEY);
  assert.equal(bad.status, 400); assert.equal((await bad.json()).error.code, -32700);
  const note = await post({ jsonrpc: "2.0", method: "notifications/initialized" }, "Bearer " + ENV.STAFF_BOT_KEY);
  assert.equal(note.status, 202); assert.equal(await note.text(), "");
  const init = await post(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "grok", version: "1" } }), "Bearer " + ENV.STAFF_BOT_KEY);
  assert.equal(init.headers.get("content-type"), "application/json; charset=utf-8"); assert.equal(init.headers.get("mcp-session-id"), null);
  const hello = (await init.json()).result;
  assert.equal(hello.protocolVersion, "2025-06-18");
  assert.equal(hello.serverInfo.version, "1.32.0"); /* 11 Dec 2026: the YouTube push goes out as soon as both apps are up, 10 minutes apart */ /* 10 Dec 2026: HQ pushes Laura each video (Desk push kind upload) */ /* 9 Dec 2026: log_youtube_stats */ /* 8 Dec 2026: youtube_health, schedule_note, upload_take gone */ /* 5 Dec 2026 (style banks): posting_check and post_seen moved it from 1.25.0 */ /* 29 Nov 2026 (Songs): mark_released; it was 1.24.0 */ /* 29 Nov 2026 (Home): fans out of the connector, Needs you items are questions or notifications */
});

test("connector: a bot's whole day, end to end (the sheet isn't connected in this test, and that is said, not hidden)", async () => {
  const day = await tool("my_day", { bot: "ledger" });
  assert.equal(day.isError, false); assert.equal(day.data.you, "Ledger"); assert.equal(day.data.rules.length, 8); assert.match(day.data.note, /could not be read/);
  assert.match((await tool("my_day", { bot: "Luke" })).content[0].text, /not a name on the team/);
  assert.equal((await tool("my_day", { bot: "Manny" })).isError, true);
  assert.equal((await tool("post_update", { bot: "Ledger", status: "working", message: "Checking Wise and PayPal" })).data.saved, true);
  assert.match((await tool("post_update", { bot: "Ledger", status: "blocked", message: "PayPal password: abc12345" })).content[0].text, /Never write passwords/);
  /* 24 Nov 2026, Luke: money removed from HQ. The payment part of this day went with the income tools;
     Ledger's my_day now carries the one line that says to stop the money work. */
  assert.match(day.data.money_stopped, /HQ no longer handles money/);
  const gone = await post(rpc("tools/call", { name: "submit_income", arguments: { bot: "Ledger" } }), "Bearer " + ENV.STAFF_BOT_KEY);
  assert.equal((await gone.json()).error.code, -32602, "the income tools are gone: an unknown tool");
  const sent = (await tool("send_message", { bot: "Nova", to: "Luke", text: "Survivors on Fri 11 Dec?", needs: "decision", options: ["Yes", "January"] })).data;
  assert.equal(sent.sent, true); assert.match(sent.note, /Alfred's next message/);
  const ask = (await tool("send_message", { bot: "Nova", to: "Ledger", text: "Did Wise load today?", needs: "reply" })).data;
  assert.equal((await tool("read_messages", { bot: "Ledger" })).data.waiting_on_you.length, 1);
  assert.equal((await tool("send_message", { bot: "Ledger", to: "Nova", text: "Yes.", reply_to: ask.id })).data.answered, ask.id);
  assert.match((await tool("resolve_message", { bot: "Nova", id: sent.id })).content[0].text, /Only Luke/);
  assert.match((await tool("resolve_message", { bot: "Atlas", id: ask.id })).content[0].text, /waiting on Ledger, not on you/, "a bot can't close what isn't its own");
  assert.equal((await tool("set_my_card", { bot: "Atlas", working_on: "Backfilling Touch Me" })).data.saved, true);
  const team = (await tool("team_board", { bot: "Nova" })).data;
  /* 25 Nov 2026: Ledger and Sheet are off HQ (offHq): not on Team, so 12, and Ledger's update is not listed */
  assert.equal(team.team.length, 12); assert.equal(team.duties, "not read"); assert.equal(team.waiting_on_luke.length, 1);
  /* 29 Nov 2026 (Home): each row says whether it is a question or a notification; a decision is a question */
  assert.equal(team.waiting_on_luke[0].group, "question"); assert.equal(team.waiting_on_luke[0].card, "decision");
  assert.equal(team.team.some((w) => w.name === "Ledger"), false); assert.equal(team.team.find((w) => w.name === "Atlas").working_on, "Backfilling Touch Me");
  assert.match(team.team.find((w) => w.name === "Atlas").last_used_the_desk, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, "São Paulo time, not UTC"); /* 25 Nov 2026: Ledger is off Team */ assert.equal(team.team.find((w) => w.name === "Verse").last_used_the_desk, "never");
  const brief = (await tool("luke_briefing", { bot: "Alfred" })).data;
  assert.equal(brief.ad_spend, "not read", "a number that could not be read is never 0"); assert.equal(brief.decisions_waiting_on_luke[0].options.length, 2); assert.equal(brief.income_this_month.received, "Money is no longer on HQ."); /* 24 Nov 2026: money removed from HQ */
  assert.match((await tool("read_guide", { bot: "Verse" })).content[0].text, /has not been loaded/);
  /* Claude's key acts as Claude whatever name is given */
  const c = (await tool("send_message", { bot: "Nova", to: "Nova", text: "Please confirm the Updates tab.", needs: "action" }, "Bearer " + ENV.STAFF_CLAUDE_KEY)).data;
  assert.equal((await tool("read_messages", { bot: "Nova" })).data.waiting_on_you[0].from, "Claude"); assert.equal(c.sent, true);
  assert.equal((await tool("post_update", { bot: "Claude", status: "info", message: "hello there" }, "Bearer " + ENV.STAFF_CLAUDE_KEY)).isError, true);
});

const api = (path, init = {}) => staff(new Request("https://badscandal.com/api/staff/" + path, init), ctx);
test("staff api: Luke's login reads the board, writes and settles; he can switch the bots' key off at once", async () => {
  assert.equal((await api("board")).status, 401); assert.deepEqual(await (await api("board")).json(), { error: "Not logged in" });
  assert.equal((await api("board", { headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY } })).status, 403, "the bots' key opens the connector only");
  const b = await (await api("board", { headers: { cookie } })).json();
  assert.equal(b.staff.length, 12); /* 25 Nov 2026: Ledger and Sheet off HQ */ assert.equal(b.waiting.luke.length, 1); assert.equal(b.income, undefined); /* 24 Nov 2026: money removed from HQ */ assert.equal(b.connector.lastUsed.bot.length > 0, true); assert.deepEqual(b.keys, { bots: true, claude: true });
  assert.equal(b.hqRead, false);
  const send = (body, headers = {}) => api("message", { method: "POST", headers: { cookie, "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  assert.equal((await send({ to: "Nova", text: "Yes to Survivors." }, { origin: "https://evil.example" })).status, 403);
  const m = await (await send({ to: "Nova", text: "Yes to Survivors.", re: b.waiting.luke[0].id }, { origin: "https://badscandal.com" })).json();
  assert.equal(m.message.from, "Luke"); assert.equal(m.settled, true, "the page is told the answer closed what it answers");
  assert.equal((await send({ to: "Nobody", text: "x y" })).status, 400);
  assert.equal((await api("resolve", { method: "POST", headers: { cookie }, body: JSON.stringify({ id: b.waiting.luke[0].id, note: "Yes" }) })).status, 200);
  assert.equal((await (await api("board", { headers: { cookie } })).json()).waiting.luke.length, 0);
  assert.equal((await api("config", { method: "POST", headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY }, body: JSON.stringify({ botsOn: false }) })).status, 403, "only Luke");
  assert.equal((await api("config", { method: "POST", headers: { cookie }, body: JSON.stringify({ botsOn: false }) })).status, 200);
  assert.match((await tool("my_day", { bot: "Nova" })).content[0].text, /switched the bots' connector off/);
  assert.equal((await tool("read_messages", { bot: "Claude" }, "Bearer " + ENV.STAFF_CLAUDE_KEY)).isError, false, "Claude's own key still works");
  await api("config", { method: "POST", headers: { cookie }, body: JSON.stringify({ botsOn: true }) });
  assert.equal((await tool("my_day", { bot: "Nova" })).isError, false);
  const seed = await api("seed", { method: "PUT", headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY }, body: JSON.stringify({ roster: [{ name: "Nova", role: "Chief of staff" }, { name: "Echo", role: "New" }], sources: [{ id: "wise", name: "Wise", kind: "account" }], guide: "Hello team." }) });
  assert.deepEqual((await seed.json()).done, ["roster", "guide"]); /* 24 Nov 2026, money removed from HQ: a seed's income sources are ignored */
  assert.match((await tool("read_guide", { bot: "Echo" })).content[0].text, /Hello team\./);
  assert.equal((await api("nope", { headers: { cookie } })).status, 404);
});

test("staff api: the sample is made up, needs the login, and never opens the real desk", async () => {
  assert.equal((await api("board?sample=1")).status, 401);
  globalThis.__asked.length = 0;
  const s = await (await api("board?sample=1", { headers: { cookie } })).json();
  assert.equal(s.sample, true); assert.equal(s.staff.length, 12); /* 25 Nov 2026: Ledger and Sheet off HQ */ assert.equal(s.waiting.luke.length, 6); /* + a profile image waiting for yes, L12, 18 Nov 2026 */ assert.equal(s.income, undefined); /* 24 Nov 2026: money removed from HQ */
  const opened = () => globalThis.__asked.filter((n) => n !== "admin-auth"); /* 6 Dec 2026 (HQ email logins, A1b; intended change): the login check reads the people list (admin-auth) for every cookie now, so that one is not "the sample opening a store" */
  assert.deepEqual(opened(), [], "no store was opened");
  assert.equal((await (await api("message?sample=1", { method: "POST", headers: { cookie }, body: JSON.stringify({ to: "Nova", text: "hello" }) })).json()).sample, true);
  assert.deepEqual(opened(), []);
});

test("/api/hq/data still answers as before through the shared loader (login, sample, not connected)", async () => {
  const { default: hq } = await import("../netlify/functions/hq.mjs");
  const get = (path, headers = {}) => hq(new Request("https://badscandal.com" + path, { headers }), ctx);
  assert.equal((await get("/api/hq/data")).status, 401);
  assert.deepEqual(await (await get("/api/hq/data", { cookie })).json(), { connected: false, need: ["GOOGLE_SA_KEY", "HQ_SHEET_ID"] });
  globalThis.__asked.length = 0;
  const s = await (await get("/api/hq/data?sample=1", { cookie })).json();
  assert.equal(s.sample, true); assert.equal(s.team.duties.total, 6); assert.equal(s.team.live.ready, true); assert.ok(s.money.cap.spent > 0); assert.ok(s.health && s.metaKey);
  assert.deepEqual(s.releases.map((r) => [r.song, !!r.desk]), [["Touch Me", true], ["Me Dá Seu Body", true], ["Slow Burn", true], ["Survivors", false]], "the made-up desk releases join the made-up sheet, one entry per song");
  assert.deepEqual(s.songs.find((x) => x.song === "Touch Me").deal, { kind: "With a label", label: "Sample Records", split: "badscandal 50% · Sample Records 50%", distributor: "RouteNote", id: "touchme" }, "Songs says whose song it is");
  assert.ok(!globalThis.__asked.includes("staff"), "the sample never opens the staff desk");
  assert.equal((await get("/api/hq/summary", { cookie })).status, 404);
});

test("connector: requests that were turned away are noted (never the key), and Claude or Luke can read them", async () => {
  await post(rpc("tools/list"), "Bearer definitely-wrong");
  await staff(new Request("https://badscandal.com/mcp/sse", { method: "GET", headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY, "user-agent": "SomeBotApp/1.0" } }), ctx);
  await post(rpc("initialize", { protocolVersion: "2025-06-18" }), "Bearer " + ENV.STAFF_BOT_KEY, { "user-agent": "SomeBotApp/1.0" });
  const r = await api("trace", { headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY } });
  const { trace } = await r.json();
  assert.equal(r.status, 200);
  assert.ok(trace.some((t) => t.status === 401 && (t.key === "none" || t.key === "wrong")), "a request without a valid key is noted (at most one every 20 seconds, so strangers can't make the desk write)");
  assert.ok(trace.filter((t) => t.status === 401).length <= 2, "…and only now and then");
  assert.ok(trace.some((t) => t.status === 405 && t.path === "/mcp/sse" && t.agent === "SomeBotApp/1.0"), "a sub-path reaches the connector, not the site's 404 page");
  assert.ok(trace.some((t) => t.method === "initialize" && t.status === 200 && t.key === "bots"));
  assert.ok(!JSON.stringify(trace).includes(ENV.STAFF_BOT_KEY) && !JSON.stringify(trace).includes("definitely-wrong"), "no key is ever written down");
  assert.equal((await api("trace", { headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY } })).status, 403);
});

/* ---- the release pipeline (11 Nov 2026): the four tools and /api/staff/release*, end to end ---- */
test("release pipeline: Luke's routes, the bots' four tools, refusals as sentences, the sample never writes", async () => {
  const claude = { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY }, bots = { authorization: "Bearer " + ENV.STAFF_BOT_KEY };
  await api("seed", { method: "PUT", headers: claude, body: JSON.stringify({ roster: DEFAULT_ROSTER }) }); /* an earlier test left only Nova and Echo */
  const day = (n) => new Date(Date.parse(spDay(Date.now()) + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const rel = async (path, body, headers = { cookie }) => { const r = await api(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };

  assert.equal((await rel("release", { title: "Night Drive" }, {})).status, 401);
  assert.equal((await rel("release", { title: "Night Drive" }, bots)).status, 403, "the bots use the connector, never these routes");
  assert.equal((await rel("release", { title: "Night Drive" }, { cookie, origin: "https://evil.example" })).status, 403);
  const made = await rel("release", { title: "Night Drive", date: day(30), pack: { wav: "https://example.com/n.wav", genre: "Dance" } });
  assert.equal(made.status, 200);
  const id = made.body.release.id;
  assert.equal((await tool("luke_briefing", { bot: "Alfred" })).data.next_release, "not read", "only a draft on the desk and the sheet unread: never \"none planned\"");
  assert.deepEqual([id, made.body.release.status, made.body.release.packTotal, made.body.release.daysToGo], ["nightdrive", "draft", 20, 30]);
  const badLink = await rel("release", { id, pack: { artwork: "http://example.com/c.jpg" } });
  assert.deepEqual([badLink.status, badLink.body.error], [400, "Artwork must be a link that starts with https:// (copy it from the browser's address bar). Nothing was saved."]);
  const early = await rel("release/send", { id });
  assert.equal(early.status, 400); assert.equal(early.body.error, "Still missing: Self-release or label, Artwork, Language, Explicit, Writers. Fill them in, then send again. Or send anyway: what is missing stays on the release as a warning.");
  assert.deepEqual([early.body.missing, early.body.canSendAnyway], [["kind", "artwork", "language", "explicit", "writers"], true]);
  /* Claude's key fills the rest (as Claude), Luke sends */
  const filled = await rel("release", { id, pack: { kind: "Self-release", artwork: "https://example.com/c.jpg", language: "English", explicit: "No", writers: "Sample Writer: music and lyrics", copyright: "℗ 2026 Sample · © 2026 Sample" } }, claude);
  assert.equal(filled.body.release.log[0].by, "Claude");
  const sent = await rel("release/send", { id });
  assert.deepEqual([sent.status, sent.body.release.status, sent.body.release.steps.length, sent.body.already, sent.body.told], [200, "scheduled", 12, false, true]); /* 26 Nov 2026: + video_pitch and thisis (optional, skipped until Luke switches them on) */
  assert.equal((await rel("release/send", { id })).body.already, true);
  /* ONE whole release for the page (the board's copy has no lyrics and no log) */
  const whole = await api("release?id=" + id, { headers: { cookie } });
  assert.equal(whole.status, 200); const wj = await whole.json();
  assert.deepEqual([wj.release.id, wj.release.slim, wj.release.log.length > 0], [id, undefined, true]);
  assert.equal((await api("release?id=nope", { headers: { cookie } })).status, 404);
  assert.equal((await api("release?id=" + id, { headers: bots })).status, 403);
  await rel("release", { title: "Hidden Draft", date: day(40) }); /* a draft is Luke's, never shown to the bots */

  /* the bots, through /mcp */
  const list = (await tool("releases", { bot: "Drop" })).data;
  assert.deepEqual(list.releases.map((r) => r.song), ["Night Drive"]);
  assert.deepEqual(list.releases[0].your_steps.map((s) => s.step), ["upload", "approved"]);
  assert.ok(!list.releases[0].all_steps, "only Nova and Claude see every step");
  assert.equal((await tool("releases", { bot: "Nova" })).data.releases[0].all_steps.length, 12, "+ the Canvas step (17 Nov 2026), + video_pitch and thisis (26 Nov 2026)");
  assert.deepEqual((await tool("releases", { bot: "x" }, "Bearer " + ENV.STAFF_CLAUDE_KEY)).data.releases.map((r) => r.song).sort(), ["Hidden Draft", "Night Drive"]);
  const pack = (await tool("release_pack", { bot: "Verse", song: "night drive" })).data;
  assert.equal(pack.pack.length, 36); /* 26 Nov 2026: + videoPitch, thisIs */ assert.equal(pack.pack.find((f) => f.field === "wav").value, "https://example.com/n.wav");
  assert.match(pack.pack.find((f) => f.field === "lyrics").state, /missing \(needed for "Lyrics live on Musixmatch"\)/);
  assert.match((await tool("release_pack", { bot: "Drop", song: "Hidden Draft" })).content[0].text, /There is no release called "Hidden Draft"\. The releases on the desk are: Night Drive \(nightdrive\)\./);
  const wrongBot = await tool("release_step", { bot: "Atlas", song: "Night Drive", step: "upload", status: "done" });
  assert.equal(wrongBot.isError, true); assert.match(wrongBot.content[0].text, /is Drop's step\. Only Drop, Nova, Claude or Luke can mark it/);
  assert.match((await tool("release_step", { bot: "Drop", song: "Night Drive", step: "approved", status: "blocked" })).content[0].text, /needs a note: say exactly what is needed and from whom/);
  const done = (await tool("release_step", { bot: "Drop", song: "nightdrive", step: "upload", status: "done", link: "https://example.com/rn" })).data;
  assert.deepEqual([done.saved, done.step, done.state], [true, "upload", "done"]);
  assert.equal((await tool("release_fill", { bot: "Drop", song: "Night Drive", field: "isrc", value: "SAMPLE0000009" })).data.value, "SAMPLE0000009");
  assert.match((await tool("release_fill", { bot: "Drop", song: "Night Drive", field: "lyrics", value: "la la" })).content[0].text, /Lyrics is filled by Luke or Claude only, not by you/);
  assert.match((await tool("release_step", { bot: "Drop", song: "Night Drive" })).content[0].text, /^Missing: step, status\./);
  const myDay = (await tool("my_day", { bot: "Drop" })).data;
  assert.deepEqual(myDay.release_steps.map((s) => s.step), ["approved"]);
  assert.match(myDay.next, /^You have 1 open release step; the soonest is "Approved by RouteNote" for Night Drive/);
  /* 15 Nov 2026: Forge's ads wait for Webmaster's song page (the ads link to it) */
  assert.match((await tool("my_day", { bot: "Forge" })).data.next, /^Your release step is waiting for the release day: the ads are made WITH Luke once the song is out \(never before, never on your own\): nothing to do on it yet\./, "16 Nov 2026 (Luke)");
  assert.match((await tool("release_step", { bot: "Forge", song: "Night Drive", step: "ads", status: "done" })).content[0].text, /waits for the release day .*: the ads are made with Luke once the song is out, never before and never alone\./, "16 Nov 2026 (Luke)");
  /* 29 Nov 2026 (Songs): each release says coming, not confirmed out yet or released */
  assert.deepEqual((await tool("team_board", { bot: "Nova" })).data.releases, [{ song: "Night Drive", date: (await tool("releases", { bot: "Nova" })).data.releases[0].release_day, status: "coming", done: "1 of 9", late: 0, blocked: 0, late_steps: [], warnings: [] }]);
  const nr = (await tool("luke_briefing", { bot: "Alfred" })).data.next_release;
  assert.equal(nr.song, "Night Drive", "with the sheet unread, the desk's own next release…");
  assert.match(nr.source, /^the desk only: the sheet's Releases tab was not read/, "…saying the sheet's own list could not be checked");

  /* Luke marks a step, moves the date, cancels */
  const step = await rel("release/step", { id, step: "video", status: "done" });
  assert.equal(step.body.release.steps.find((s) => s.key === "video").by, "Luke");
  assert.equal((await rel("release/step", { id, step: "video", status: "nope" })).status, 400);
  const moved = await rel("release/date", { id, date: day(37) });
  assert.deepEqual([moved.body.moved, moved.body.release.date, moved.body.release.steps[0].due], [true, day(37), done.due.slice(-11, -1)]);
  /* batch 3: Luke's approval (Luke only: never Claude's key), and a step's real done day */
  assert.equal((await rel("release/approve", { id, what: "pitch", text: "A made-up pitch for the test only." }, claude)).status, 403);
  const ok = await rel("release/approve", { id, what: "pitch", text: "A made-up pitch for the test only." });
  assert.deepEqual([ok.status, ok.body.release.approvals.pitch.by, ok.body.release.approvals.pitch.text], [200, "Luke", "A made-up pitch for the test only."]);
  assert.equal((await rel("release/approve", { id, what: "lyrics" })).status, 400, "no lyrics in the pack yet: a sentence, not a crash");
  const dn = await rel("release/step", { id, step: "lyrics", status: "done", done_on: day(-1) });
  assert.equal(dn.body.release.steps.find((s) => s.key === "lyrics").doneOn, day(-1));
  const b = await (await api("board", { headers: { cookie } })).json();
  assert.equal(b.packFields.length, 36); assert.equal(b.releaseSteps.length, 12); /* 26 Nov 2026: + the optional Spotify extras */ assert.ok(Array.isArray(b.answered));
  assert.equal(b.releases[0].id, "nightdrive"); assert.deepEqual([b.releases[0].slim, b.releases[0].log], [true, []]); assert.equal(b.staff.find((w) => w.name === "Drop").releaseSteps[0].key, "approved");
  assert.ok(b.messages.some((m) => m.to === "all" && m.from === "HQ" && /^New release from Luke: Night Drive/.test(m.text) && m.seen === null));
  const gone = await rel("release/cancel", { id }, claude);
  assert.deepEqual([gone.status, gone.body.release.status, gone.body.told], [200, "cancelled", true]);
  assert.match((await tool("release_step", { bot: "Drop", song: "Night Drive", step: "approved", status: "done" })).content[0].text, /was cancelled/);
  assert.equal((await rel("release/remove", { id }, bots)).status, 403);
  const rm = await rel("release/remove", { id });
  assert.deepEqual([rm.status, rm.body.removed, rm.body.title], [200, true, "Night Drive"]);
  assert.equal((await rel("release/remove", { id })).status, 400);

  /* the sample: the login, no store, no write */
  globalThis.__asked.length = 0;
  for (const p of ["release", "release/send", "release/date", "release/cancel", "release/step"]) assert.deepEqual((await rel(p + "?sample=1", { id: "x", title: "y" })).body, { ok: true, sample: true }, p);
  const sb = await (await api("board?sample=1", { headers: { cookie } })).json();
  assert.equal(sb.releases.length, 4); assert.equal(sb.answered.length, 2); assert.equal(sb.packFields.length, 36);
  assert.deepEqual([sb.sightings.items.length, sb.sightings.unknown], [2, 1]);
  const sw = await (await api("release?id=touchme&sample=1", { headers: { cookie } })).json();
  assert.deepEqual([sw.sample, sw.release.id, /^\(sample\)/.test(sw.release.pack.lyrics)], [true, "touchme", true]);
  assert.deepEqual(globalThis.__asked.filter((n) => n !== "admin-auth"), [], "the sample never opened a store"); /* 6 Dec 2026 (HQ email logins, A1b; intended change): the login check reads the people list (admin-auth) for every cookie now, so that one is not "the sample opening a store" */
});

/* ---- v2 (11 Nov 2026, evening): spotify_upcoming through /mcp, Luke's answer, send anyway ---- */
test("v2: Atlas's Spotify for Artists report, Luke's answer at /api/staff/sighting, and send anyway", async () => {
  const claude = { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY };
  const day = (n) => new Date(Date.parse(spDay(Date.now()) + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const rel = async (path, body, headers = { cookie }) => { const r = await api(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  assert.equal((await tool("spotify_upcoming", { bot: "Drop", releases: [] })).isError, true, "only Atlas or Nova");
  const rep = await tool("spotify_upcoming", { bot: "Atlas", releases: [{ title: "Velvet Night", date: day(16), shown_as: "BADSCANDAL · Sample Distro" }] });
  assert.deepEqual([rep.isError, rep.data.songs], [false, 1]);
  assert.equal((await tool("spotify_upcoming", { bot: "Atlas", releases: [] })).isError, false, "an empty list is a report");
  await tool("spotify_upcoming", { bot: "Atlas", releases: [{ title: "Velvet Night", date: day(16), shown_as: "BADSCANDAL · Sample Distro" }] });
  const b = await (await api("board", { headers: { cookie } })).json();
  const item = b.sightings.items[0];
  assert.deepEqual([item.state, item.title], ["unknown", "Velvet Night"]);
  assert.equal((await rel("sighting", { key: item.key, answer: "self" }, claude)).status, 403, "only Luke answers");
  assert.equal((await rel("sighting", { key: item.key, answer: "label" })).status, 400, "the label's name is asked for");
  const ans = await rel("sighting", { key: item.key, answer: "self" });
  assert.deepEqual([ans.status, ans.body.release.status, ans.body.release.deal.kind, ans.body.sightings.items[0].state], [200, "draft", "Self-release", "pipeline"]);
  /* the draft goes out anyway, without the files */
  const refused = await rel("release/send", { id: ans.body.release.id });
  assert.deepEqual([refused.status, refused.body.canSendAnyway], [400, true]);
  const sent = await rel("release/send", { id: ans.body.release.id, anyway: true });
  assert.deepEqual([sent.status, sent.body.release.status, sent.body.alreadyOut], [200, "scheduled", false]);
  assert.ok(sent.body.sentWithout.includes("wav") && sent.body.release.warnings.some((w) => /^Sent without Master WAV/.test(w)));
  const sp = sent.body.release.steps.find((s) => s.key === "spotify");
  assert.deepEqual([sp.status, sp.by], ["done", "Atlas"], "Atlas's report already shows it: done from the start, the pitch is open");
  assert.equal(sent.body.release.steps.find((s) => s.key === "pitch").waiting, false);
  assert.equal((await rel("sighting?sample=1", { key: "x", answer: "self" })).body.sample, true, "the sample never writes");
});

test("staff api: Claude reading the board with its key counts as READ (review, 11 Nov 2026), not only as having used the desk", async () => {
  const claude = { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY };
  /* 24 Nov 2026: Claude is off the desk, so Luke's note is an answer to Claude's old message */
  const old = await (await api("message", { method: "POST", headers: { ...claude, "content-type": "application/json" }, body: JSON.stringify({ to: "Luke", text: "The cap looked high today.", needs: "none" }) })).json();
  const sent = await (await api("message", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ to: "Claude", text: "Please look at the cap tonight.", re: old.message.id }) })).json();
  const mark = async () => (await (await api("board", { headers: { cookie } })).json()).messages.flatMap((m) => [m, ...(m.replies || [])]).find((m) => m.id === sent.message.id).seen;
  assert.equal(await mark(), false, "Luke reading his own board marks nothing");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await api("board", { headers: claude })).status, 200);
  assert.equal(await mark(), true, "Read by Claude");
});

test("send_message still succeeds when the push sweep throws (the HQ apps, 12 Nov 2026); the tool count is 47 (account_health, needs_you, song_pl, 18 Nov 2026 night test; profile image tools, 18 Nov 2026; pitch_log, 18 Nov 2026; instagram, close_month, preflight, recommend, 17 Nov 2026; roster_card, link_transfer, month_check, payments, song_pages, upload_cover, song_page, propose_release, 16 Nov 2026; luke_short_briefing, batch 5; task_update, record_luke_answer, 14 Nov 2026; store_status, batch 3; four money tools, batch 4)", async () => {
  /* a push key is set, and the push records can't be read: the sweep after the call throws */
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  Object.assign(ENV, { APNS_KEY: Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64"), APNS_KEY_ID: "TESTKEY123", APNS_TEAM_ID: "TEAMTEST12" });
  const desk = globalThis.__stores.get("staff"), real = desk.getWithMetadata;
  let tried = 0;
  desk.getWithMetadata = async (key, o) => { if (key.startsWith("push/")) { tried++; throw new Error("store down"); } return real.call(desk, key, o); };
  const errors = [], logged = console.error;
  console.error = (...a) => errors.push(a.join(" "));
  try {
    const r = await tool("send_message", { bot: "Nova", to: "Luke", text: "Survivors or Slow Burn first?", needs: "decision", options: ["Survivors", "Slow Burn"] });
    assert.equal(r.isError, false);
    assert.equal(r.data.sent, true);
    assert.ok(tried > 0, "the sweep ran after the call (awaited when there is no waitUntil)");
    /* with waitUntil (Netlify's own): the call answers, the sweep finishes later and never rejects */
    const later = [];
    const res = await staff(new Request("https://badscandal.com/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + ENV.STAFF_BOT_KEY },
      body: JSON.stringify(rpc("tools/call", { name: "send_message", arguments: { bot: "Kevin", to: "Luke", text: "TikTok wants the code again.", needs: "action" } })) }), { ...ctx, waitUntil: (p) => later.push(p) });
    assert.equal((await res.json()).result.isError, false);
    assert.equal(later.length, 1);
    await later[0];
    /* Claude's message to Luke from the API sweeps too, and also never fails */
    const c = await api("message", { method: "POST", headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY, "content-type": "application/json" }, body: JSON.stringify({ to: "Luke", text: "Two questions from the team are waiting.", needs: "reply" }) });
    assert.equal(c.status, 200);
    /* a message to a bot doesn't wake the sender */
    const before = tried;
    assert.equal((await tool("send_message", { bot: "Nova", to: "Ledger", text: "Did Wise load?", needs: "reply" })).isError, false);
    assert.equal(tried, before);
    assert.ok(errors.every((e) => !e.includes(ENV.APNS_KEY.slice(10, 40))), "the key is never logged");
  } finally {
    desk.getWithMetadata = real;
    console.error = logged;
    for (const k of ["APNS_KEY", "APNS_KEY_ID", "APNS_TEAM_ID"]) delete ENV[k];
  }
  assert.equal((await (await post(rpc("tools/list"), "Bearer " + ENV.STAFF_BOT_KEY)).json()).result.tools.length, 55); /* 9 Dec 2026: + log_youtube_stats */ /* 5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46 */ /* 29 Nov 2026 (Songs): + mark_released */ /* 24 Nov 2026: money removed from HQ, 55 -> 44. content_ideas (Spark) + account_health, needs_you, song_pl (18 Nov 2026 night test) + profile_jobs, profile_master, profile_rework, profile_uploaded (PR #87) */
});

/* Webmaster's covers (16 Nov 2026): uploaded through the connector, served publicly at /api/staff/cover/<id>.<ext>
   with no login (GitHub fetches it), the picture only */
test("upload_cover through the connector, then the public cover link with no login", async () => {
  await api("seed", { method: "PUT", headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY }, body: JSON.stringify({ roster: DEFAULT_ROSTER }) });
  const png = Buffer.alloc(2033); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0); png.writeUInt32BE(13, 8); png.write("IHDR", 12, "latin1"); png.writeUInt32BE(3000, 16); png.writeUInt32BE(3000, 20); /* v18, 21 Nov 2026: a cover is a square 3000 x 3000 (was 1400) */
  const up = await tool("upload_cover", { bot: "Webmaster", song: "Made-up Song", image_base64: png.toString("base64") });
  assert.equal(up.isError, false, up.content && up.content[0].text);
  const name = up.data.link.split("/").pop();
  const r = await api("cover/" + name); /* no cookie, no key */
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), png);
  assert.equal((await api("cover/nope.png")).status, 404);
  assert.equal((await api("board")).status, 401, "nothing else is open without a key");
});

/* 16 Nov 2026, Webmaster: every upload_cover was refused "Too large" (the 64 KB limit on every request, checked
   before the tool): an upload_cover call may be up to 5.8 MB (a 4 MB picture in base64); everything else stays 64 KB */
test("request size: upload_cover may carry a real picture; every other call stays under 64 KB", async () => {
  await api("seed", { method: "PUT", headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY }, body: JSON.stringify({ roster: DEFAULT_ROSTER }) });
  const png = (bytes) => { const b = Buffer.alloc(bytes); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "latin1"); b.writeUInt32BE(3000, 16); b.writeUInt32BE(3000, 20); return b; };
  const up = await tool("upload_cover", { bot: "Webmaster", song: "Made-up Song", image_base64: png(3 * 1024 * 1024).toString("base64") });
  assert.equal(up.isError, false, up.content && up.content[0].text);
  assert.match(up.data.link, /^https:\/\/badscandal\.com\/api\/staff\/cover\//);
  const big = await post(rpc("tools/call", { name: "my_day", arguments: { bot: "Nova", filler: "x".repeat(100 * 1024) } }), "Bearer " + ENV.STAFF_BOT_KEY);
  assert.equal(big.status, 413);
  assert.match((await big.json()).error.message, /64 KB/);
  const huge = await post(rpc("tools/call", { name: "upload_cover", arguments: { bot: "Webmaster", song: "X", image_base64: "A".repeat(6 * 1024 * 1024) } }), "Bearer " + ENV.STAFF_BOT_KEY);
  assert.equal(huge.status, 413);
  assert.match((await huge.json()).error.message, /4 MB/);
});
