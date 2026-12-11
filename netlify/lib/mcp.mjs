/* The connector's protocol (11 Nov 2026): a small, hand-written Model Context Protocol server over
   plain HTTPS, no library, no session, no streaming. The bots' app ("Add a custom connector",
   Remote HTTPS, one header) and Claude Code both speak it. What the tools DO is in staff-tools.mjs.

   Two generations of the protocol are answered, because clients differ:
   - legacy (2024-11-05 .. 2025-11-25): initialize -> notifications/initialized -> tools/list,
     tools/call, ping. Every answer is one application/json body (the spec allows that instead of
     an event stream); a notification gets 202 with no body; GET and DELETE get 405.
   - 2026-07-28 (no handshake): each request names its version in params._meta and in the
     MCP-Protocol-Version header; server/discover replaces initialize; results carry resultType.
   Pure: handle() takes the parsed pieces and returns { status, body | null }, tested in
   tests/mcp.test.mjs. Auth happens BEFORE this (netlify/functions/staff.mjs). */

import { toolsVersion } from "./staff-tools.mjs";

export const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
export const MODERN = "2026-07-28";
export const SERVER = { name: "badscandal-hq", title: "badscandal HQ", version: "1.32.0" }; /* 11 Dec 2026 (Luke: ping her straight away): the YouTube Desk push goes out the minute TikTok and Instagram are both up, at least 10 minutes apart, still 08:00-23:30 Irish time, 3 a day, one re-push then red; still 55 tools; 1.31.0, 10 Dec 2026 (Luke approved): HQ pushes Laura each fan-page video when it is due (Desk push kind upload, about 30 minutes after TikTok and Instagram (give or take 10; Luke, 10 Dec evening), 08:00-23:30 Irish time, 30 minutes apart, one re-push, then red to Luke); upload_queue shows only released edits and takes push; Desk push sends the bot's key as Bearer and an HMAC signature; still 55 tools; 1.30.0, 9 Dec 2026: log_youtube_stats (Laura logs each channel's totals once a day, for the Views counter on Home), 54 -> 55 tools; 1.29.0, 8 Dec 2026 (YouTube follows the farm): youtube_health and schedule_note (Laura), upload_take gone, Laura checks 12 times a day, at most 3 a day per channel, 53 -> 54 tools; 1.28.0, 8 Dec 2026 (the bots' round 2): report_issue (Laura, Kevin, Steve; a red issue pauses that account's uploads), upload slots and reservations, takes that go back after 2 hours, upload_done released / video id / link check / TikTok sound, channel_access channel id, role and device, 50 -> 51 tools; 1.27.0, 7 Dec 2026 (bot uploads): upload_queue, upload_take, upload_done and channel_access (Laura confirms each channel, then uploads the approved fan-page edits to YouTube as Shorts; TikTok and Instagram built, not switched on), 46 -> 50 tools; 1.26.0, 5 Dec 2026 (style banks): posting_check and post_seen (Kevin TikTok, Steve Instagram, Nova both: was a taken fan-page edit posted?), 44 -> 46 tools; 1.25.0, 29 Nov 2026 (Songs): mark_released (Drop, Atlas, Webmaster or Nova confirm a song is out, with its Spotify track link), releases / release_pack / my_day say coming, not confirmed out yet or released, release_fill takes every field of the pack that is not Luke's own, and HQ chases Nova once about a song nobody confirmed out; 1.24.0, 29 Nov 2026: fans out (no needs_reply, fan_inbox or fan_signals), Needs you items are questions or notifications (group on needs_you, my_day, team_board), and the profile masters and sized copies are public links (profile_master, profile_jobs: open the url in a browser, it downloads the file; no key); 1.23.0, 26 Nov 2026: the optional Spotify steps video_pitch and thisis (Atlas) on release_step (1.22.0, 24 Nov 2026: Ledger and Sheet moved to badscandal books; 1.21.0: profile_uploaded records the bot's check of the real profile ; 1.20.0: Rights, money and Claude off the desk) */
/* protocol version stays 1.0.0. The tool list's fingerprint is extra, so a bot sees it on connect
   (18 Nov 2026 night test). A version-only change is not a reconnect. */
function serverInfo(deps) {
  const tools = (deps && deps.tools) || [];
  return { ...SERVER, tools: tools.length, toolsVersion: (deps && deps.toolsVersion) || toolsVersion(tools) };
}
const META_VERSION = "io.modelcontextprotocol/protocolVersion";

const err = (id, code, message, data) => ({ jsonrpc: "2.0", id: id === undefined ? null : id, error: data === undefined ? { code, message } : { code, message, data } });
const ok = (id, result) => ({ jsonrpc: "2.0", id, result });

/* "=?base64?…?=" (non-ASCII header values in the 2026 transport) -> text */
export function headerText(v) {
  const m = /^=\?base64\?(.*)\?=$/.exec(String(v || ""));
  if (!m) return String(v || "");
  try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))); } catch { return ""; }
}

/* tools as the protocol lists them */
export function toolList(tools) {
  return tools.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema,
    annotations: { title: t.title, readOnlyHint: !!t.readOnly, destructiveHint: false, idempotentHint: !!t.readOnly || !!t.idempotent, openWorldHint: false } }));
}

/* The answer of a tool: ONE compact copy as text. Until 14 Nov 2026 it went twice (indented text AND the
   same object as structuredContent), so a big answer (~35 KB) was cut off at the bots' 8 KB limit. The
   tools declare no outputSchema, so the text alone is the answer. Failures a bot can fix (a wrong name,
   a missing amount) are results with isError, never protocol errors. */
export function toolResult(value, isError = false) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return { content: [{ type: "text", text: text.slice(0, 60000) }], isError: !!isError };
}

/* headers: a plain object with lowercase names. msg: the parsed JSON body.
   deps: { tools, instructions, call(name, args) -> value (throws {code:"..."} errors for the bot to read) } */
export async function handle(msg, headers, deps) {
  if (Array.isArray(msg)) return { status: 400, body: err(null, -32600, "Send one JSON-RPC message per request (batches are not supported)") };
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || (msg.method !== undefined && typeof msg.method !== "string")) return { status: 400, body: err(null, -32600, "Not a JSON-RPC 2.0 message") };
  const { id, method } = msg;
  const params = msg.params && typeof msg.params === "object" ? msg.params : {};
  /* a response or a notification from the client: accepted, nothing to say */
  if (method === undefined || id === undefined || id === null) return { status: 202, body: null };

  const meta = params._meta && typeof params._meta === "object" ? params._meta : {};
  const hv = String(headers["mcp-protocol-version"] || "").trim();
  const modern = method !== "initialize" && (meta[META_VERSION] !== undefined || hv === MODERN || method === "server/discover");

  if (modern) {
    const want = meta[META_VERSION] !== undefined ? String(meta[META_VERSION]) : hv || MODERN;
    if (want !== MODERN) return { status: 400, body: err(id, -32022, "Unsupported protocol version", { supported: [MODERN], requested: want }) };
    if (hv && hv !== want) return { status: 400, body: err(id, -32020, "The MCP-Protocol-Version header and the body disagree") };
    const hm = headerText(headers["mcp-method"]);
    if (hm && hm !== method) return { status: 400, body: err(id, -32020, "The Mcp-Method header and the body disagree") };
    const done = (r) => ({ status: 200, body: ok(id, { resultType: "complete", ...r }) });
    const info = { [`io.modelcontextprotocol/serverInfo`]: serverInfo(deps) };
    if (method === "server/discover") return done({ supportedVersions: [MODERN], capabilities: { tools: {} }, instructions: deps.instructions, ttlMs: 300000, cacheScope: "private", _meta: info });
    if (method === "tools/list") return done({ tools: toolList(deps.tools), toolsVersion: serverInfo(deps).toolsVersion, ttlMs: 300000, cacheScope: "private" });
    if (method === "tools/call") {
      const hn = headerText(headers["mcp-name"]);
      if (hn && hn !== params.name) return { status: 400, body: err(id, -32020, "The Mcp-Name header and the body disagree") };
      const r = await callTool(params, deps);
      return r.error ? { status: 200, body: err(id, r.error.code, r.error.message) } : done(r.result);
    }
    /* The 2026-07-28 text says an unknown method is HTTP 404. A real client (the bots' app, 11 Nov
       2026) showed "Connector returned HTTP 404" and gave up, so: things a client may probe for get an
       empty answer, and anything else is a JSON-RPC error with HTTP 200, like the legacy path. */
    if (method === "ping") return done({});
    if (method === "resources/list") return done({ resources: [], ttlMs: 300000, cacheScope: "private" });
    if (method === "resources/templates/list") return done({ resourceTemplates: [], ttlMs: 300000, cacheScope: "private" });
    if (method === "prompts/list") return done({ prompts: [], ttlMs: 300000, cacheScope: "private" });
    return { status: 200, body: err(id, -32601, "Method not found: " + method) };
  }

  /* legacy */
  if (method !== "initialize" && hv && !LEGACY.includes(hv) && hv !== MODERN) return { status: 400, body: err(id, -32600, "Unsupported MCP-Protocol-Version: " + hv) };
  if (method === "initialize") {
    const asked = String(params.protocolVersion || "");
    return { status: 200, body: ok(id, { protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: serverInfo(deps), instructions: deps.instructions }) };
  }
  if (method === "ping") return { status: 200, body: ok(id, {}) };
  if (method === "tools/list") return { status: 200, body: ok(id, { tools: toolList(deps.tools), toolsVersion: serverInfo(deps).toolsVersion }) };
  if (method === "tools/call") {
    const r = await callTool(params, deps);
    return { status: 200, body: r.error ? err(id, r.error.code, r.error.message) : ok(id, r.result) };
  }
  /* things a client may probe for that this server doesn't have: empty lists, not errors */
  if (method === "resources/list") return { status: 200, body: ok(id, { resources: [] }) };
  if (method === "resources/templates/list") return { status: 200, body: ok(id, { resourceTemplates: [] }) };
  if (method === "prompts/list") return { status: 200, body: ok(id, { prompts: [] }) };
  return { status: 200, body: err(id, -32601, "Method not found: " + method) };
}

async function callTool(params, deps) {
  const name = String(params.name || "");
  const tool = deps.tools.find((t) => t.name === name);
  if (!tool) return { error: { code: -32602, message: "Unknown tool: " + name.slice(0, 60) } };
  const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {};
  /* required arguments are checked here so every tool gives the same plain answer */
  const missing = (tool.inputSchema.required || []).filter((k) => args[k] === undefined || args[k] === null || args[k] === "");
  if (missing.length) return { result: toolResult(`Missing: ${missing.join(", ")}. ${tool.title} needs ${(tool.inputSchema.required || []).join(", ")}.`, true) };
  try {
    return { result: toolResult(await deps.call(tool, args)) };
  } catch (e) {
    if (e && e.name === "StaffError") return { result: toolResult(e.message, true) };
    console.error("mcp tool failed: " + name + " " + (e && e.name));
    return { result: toolResult("Something went wrong on the site's side. Nothing was saved. Try once more; if it fails again, tell Nova.", true) };
  }
}
