/* The bots' side of "was it posted?" (style banks, stage C, 5 Dec 2026): posting_check and post_seen on the connector
   (netlify/lib/staff-tools.mjs -> netlify/lib/banks.mjs), and the low-stock line on Social Farm's Home.
   Luke: "yes they can log the was it posted". Kevin checks TikTok, Steve Instagram, Nova either; nobody else.
   The handler runs against tests/fixtures/fake-blobs.mjs; every page, handle and edit is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { TOOLS, toolsFor, instructionsFor } from "../netlify/lib/staff-tools.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";
import { DEFAULT_ROSTER, spDay } from "../netlify/lib/staff.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import * as B from "../netlify/lib/banks.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "correct horse", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 });
const { default: staff } = await import("../netlify/functions/staff.mjs");
const ctx = { ip: "203.0.113.5", deploy: { context: "production" } };
const cookie = sessionCookie(await makeSession("correct horse")).split(";")[0];
const stores = globalThis.__stores;
const edits = memoryDesk();
stores.set("edits", edits);

const rpc = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });
async function tool(name, args, key = "Bearer " + ENV.STAFF_BOT_KEY) {
  const res = await staff(new Request("https://badscandal.com/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: key },
    body: JSON.stringify(rpc("tools/call", { name, arguments: args })) }), ctx);
  const r = (await res.json()).result;
  let j = null; try { j = JSON.parse(r.content[0].text); } catch {}
  return { err: r.isError, text: r.content[0].text, j };
}

const NOW = Date.now();
const H = 3600000;
const FAN = { id: "pgfan00001", family: "movie", name: "Sample Fan Page", tiktok: "example_page", instagram: "example_page", runBy: "Luke", retired: false };
const TWO = { id: "pgtwo00001", family: "movie", name: "Second Sample Page", tiktok: "example_page_two", instagram: "", runBy: "Lilian", retired: false };
const BARE = { id: "pgbare0001", family: "movie", name: "No Handle Page", tiktok: "", instagram: "", runBy: "", retired: false };
const OLD = { id: "pgold00001", family: "movie", name: "Old Sample Page", tiktok: "example_old", instagram: "", runBy: "", retired: true };
const PRESET = { id: "pa000001", family: "movie", name: "Movie edits 1", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false };
const row = (edit, page, at, o = {}) => ({ edit, presetId: PRESET.id, presetName: PRESET.name, family: "movie", page: page.id, pageName: page.name, by: "Lilian", at,
  song: "touchme", title: "Touch Me", film: "a-made-up-film-2004", scene: "a-made-up-film-2004/s003", line: "A Made Up Film (2004) · Heartbreak", caption: "", seconds: 31, back: null, ...o });

async function seed() {
  for (const k of [...edits._map.keys()]) edits._map.delete(k);
  await edits.setJSON(B.PAGES_KEY, [FAN, TWO, BARE, OLD]);
  await edits.setJSON(B.PRESETS_KEY, [PRESET]);
  const rows = [row("touchme__movie-dialogue__e1", FAN, NOW - 5 * H), row("touchme__movie-dialogue__e2", FAN, NOW - 50 * H), row("touchme__movie-dialogue__e3", TWO, NOW - 2 * H),
    row("touchme__movie-dialogue__eold", FAN, NOW - 9 * 86400000), row("touchme__movie-dialogue__eback", FAN, NOW - 3 * H, { back: NOW - 2 * H })];
  const byMonth = {};
  for (const r of rows) (byMonth[spDay(r.at).slice(0, 7)] = byMonth[spDay(r.at).slice(0, 7)] || []).push(r);
  for (const [m, l] of Object.entries(byMonth)) await edits.setJSON(B.takenKey(m), l);
  for (const r of rows) await edits.setJSON("post/" + r.edit + ".json", { name: r.edit, state: r.back ? "ready" : "taken", presetId: PRESET.id, taken: r.back ? undefined : { page: r.page, pageName: r.pageName, by: r.by, at: r.at } });
}

test("the two tools: Kevin and Steve see them (Nova sees everything), Atlas doesn't; the guide line says how; still flat", () => {
  const names = (bot) => toolsFor(bot, DEFAULT_ROSTER).map((t) => t.name);
  for (const bot of ["Kevin", "Steve", "Nova"]) assert.ok(names(bot).includes("posting_check") && names(bot).includes("post_seen"), bot);
  for (const bot of ["Atlas", "Laura", "Drop", "Forge"]) assert.ok(!names(bot).includes("posting_check") && !names(bot).includes("post_seen"), bot);
  const pc = TOOLS.find((t) => t.name === "posting_check"), ps = TOOLS.find((t) => t.name === "post_seen");
  assert.equal(pc.readOnly, true); assert.equal(pc.idempotent, true); assert.equal(ps.idempotent, true); assert.ok(!ps.readOnly);
  assert.deepEqual(ps.inputSchema.required, ["bot", "page", "platform", "match"]);
  assert.deepEqual(ps.inputSchema.properties.match.enum, ["exact", "day", "none"]);
  for (const t of [pc, ps]) assert.match(t.description, /Never post, like, follow, comment/);
  assert.match(instructionsFor("Kevin", DEFAULT_ROSTER), /posting_check/);
  assert.match(instructionsFor("Steve", DEFAULT_ROSTER), /post_seen/);
  assert.doesNotMatch(instructionsFor("Atlas", DEFAULT_ROSTER), /posting_check/);
});

test("posting_check: Kevin gets TikTok pages with a handle and the edits taken for them in 7 days (no put-backs, not retired pages), the days to check and the profile link", async () => {
  await seed();
  const r = await tool("posting_check", { bot: "Kevin" });
  assert.equal(r.err, false, r.text);
  assert.deepEqual(r.j.platforms, ["tiktok"]);
  assert.deepEqual(r.j.pages.map((p) => p.name), ["Sample Fan Page", "Second Sample Page"]);
  const fan = r.j.pages[0];
  assert.equal(fan.handle, "@example_page"); assert.equal(fan.profile, "https://www.tiktok.com/@example_page");
  assert.deepEqual(fan.edits.map((e) => e.edit), ["touchme__movie-dialogue__e1", "touchme__movie-dialogue__e2"]);
  const [e1, e2] = fan.edits;
  /* 7 Dec 2026 (Make rework): intended change, "style" is the edit's group (Movie edits), no longer its saved style's name */
  assert.deepEqual([e1.song, e1.film, e1.length_seconds, e1.style, e1.status, e1.overdue], ["Touch Me", "A Made Up Film (2004)", 31, "Movie edits", "not seen yet", false]);
  assert.equal(e2.overdue, true, "50 h after it was taken");
  assert.ok(fan.days_to_check.includes(spDay(NOW)) && fan.days_to_check.includes(spDay(NOW - 50 * H)));
  assert.equal(fan.checked_today, false); assert.equal(fan.last_checked, null);
  assert.ok(r.j.pages.every((p) => p.edits.every((e) => !("by" in e))), "who took it isn't handed to the bots (run_by is the page's own field)");
  /* Steve: Instagram only; the second page has no Instagram handle */
  const s = await tool("posting_check", { bot: "Steve" });
  assert.deepEqual(s.j.platforms, ["instagram"]);
  assert.deepEqual(s.j.pages.map((p) => [p.name, p.profile]), [["Sample Fan Page", "https://www.instagram.com/example_page/"]]);
  /* Nova: both, or the one she names */
  assert.deepEqual((await tool("posting_check", { bot: "Nova" })).j.pages.map((p) => p.platform), ["tiktok", "tiktok", "instagram"]);
  assert.deepEqual((await tool("posting_check", { bot: "Nova", platform: "instagram" })).j.platforms, ["instagram"]);
  assert.deepEqual([...edits._map.keys()].filter((k) => k.startsWith("banks/seen/")), [], "posting_check changes nothing");
});

test("bot permission refusals: wrong platform, a bot that isn't Kevin, Steve or Nova, Claude's key; all sentences, nothing saved", async () => {
  await seed();
  const k = await tool("posting_check", { bot: "Kevin", platform: "instagram" });
  assert.equal(k.err, true); assert.match(k.text, /^Kevin checks TikTok only\. Instagram is Steve's\. Nothing was read\.$/);
  const s = await tool("post_seen", { bot: "Steve", page: FAN.id, platform: "tiktok", match: "none" });
  assert.equal(s.err, true); assert.match(s.text, /^Steve checks Instagram only\. TikTok is Kevin's\. Nothing was saved\.$/);
  for (const bot of ["Atlas", "Laura"]) {
    const a = await tool("post_seen", { bot, page: FAN.id, platform: "tiktok", match: "none" });
    assert.equal(a.err, true); assert.match(a.text, /can't use this\. Nothing was saved\.$/, bot);
    assert.equal((await tool("posting_check", { bot })).err, true, bot);
  }
  const c = await tool("posting_check", { bot: "Claude" }, "Bearer " + ENV.STAFF_CLAUDE_KEY);
  assert.equal(c.err, true); assert.match(c.text, /can't use this/);
  assert.deepEqual([...edits._map.keys()].filter((x) => x.startsWith("banks/seen/")), []);
});

test("post_seen: exact needs an edit taken for that page and a link on the right site; day/none are about the page; day within 7 days; the answer says what HQ shows", async () => {
  await seed();
  const today = spDay(NOW);
  const bad = async (args, re) => { const r = await tool("post_seen", { bot: "Kevin", platform: "tiktok", ...args }); assert.equal(r.err, true, JSON.stringify(args)); assert.match(r.text, re); };
  await bad({ page: FAN.id, match: "exact" }, /^match exact needs edit/);
  await bad({ page: FAN.id, match: "exact", edit: "touchme__movie-dialogue__e3" }, /^That edit wasn't taken for Sample Fan Page/);
  await bad({ page: FAN.id, match: "exact", edit: "touchme__movie-dialogue__eback" }, /^That edit wasn't taken for Sample Fan Page/);
  await bad({ page: FAN.id, match: "day", edit: "touchme__movie-dialogue__e1" }, /^Leave edit out/);
  await bad({ page: FAN.id, match: "none", url: "https://www.tiktok.com/@example_page/video/1" }, /leave url out/);
  await bad({ page: FAN.id, match: "exact", edit: "touchme__movie-dialogue__e1", url: "https://www.instagram.com/p/x/" }, /^url must be the post's https link on tiktok\.com/);
  await bad({ page: FAN.id, match: "exact", edit: "touchme__movie-dialogue__e1", url: "http://www.tiktok.com/@example_page/video/1" }, /^url must be/);
  await bad({ page: FAN.id, match: "none", day: "2020-01-01" }, /within the last 7 days/);
  await bad({ page: "Nobody Page", match: "none" }, /^No page called "Nobody Page" on HQ/);
  await bad({ page: OLD.id, match: "none" }, /^No page called/);
  await bad({ page: BARE.id, match: "none" }, /^No Handle Page has no TikTok handle on HQ/);
  await bad({ page: FAN.id, match: "maybe" }, /^match: exact, day or none/);
  await bad({ page: FAN.id, match: "none", note: "the password is hunter2abc9" }, /Never write passwords/);
  assert.deepEqual([...edits._map.keys()].filter((x) => x.startsWith("banks/seen/")), [], "every refusal saved nothing");

  const url = "https://www.tiktok.com/@example_page/video/0000000000000000001";
  const ok = await tool("post_seen", { bot: "Kevin", page: "@example_page", platform: "tiktok", match: "exact", edit: "touchme__movie-dialogue__e1", url });
  assert.equal(ok.err, false, ok.text);
  assert.deepEqual([ok.j.saved, ok.j.page, ok.j.platform, ok.j.day, ok.j.status, ok.j.url], [true, FAN.id, "tiktok", today, "Posted on TikTok", url], "the page found by its handle");
  /* the same again is one sighting, not two */
  await tool("post_seen", { bot: "Kevin", page: FAN.id, platform: "tiktok", match: "exact", edit: "touchme__movie-dialogue__e1", url });
  const seen = await edits.get(B.seenKey(today.slice(0, 7)), { type: "json" });
  assert.equal(seen.filter((s) => s.match === "exact").length, 1);
  /* posting_check no longer lists it on TikTok; Steve still has it on Instagram */
  const k = await tool("posting_check", { bot: "Kevin" });
  assert.deepEqual(k.j.pages.find((p) => p.page === FAN.id).edits.map((e) => e.edit), ["touchme__movie-dialogue__e2"]);
  assert.equal(k.j.pages.find((p) => p.page === FAN.id).checked_today, true);
  assert.deepEqual((await tool("posting_check", { bot: "Steve" })).j.pages[0].edits.map((e) => e.edit), ["touchme__movie-dialogue__e1", "touchme__movie-dialogue__e2"]);
});

test("post_seen keeping: a day replaces a none; a none never replaces a day (saved false, kept day); the day is covered in days_to_check", async () => {
  await seed();
  const day = spDay(NOW - 50 * H);
  const none = await tool("post_seen", { bot: "Kevin", page: FAN.id, platform: "tiktok", match: "none", day });
  assert.equal(none.j.saved, true); assert.match(none.j.status, /^Recorded: Sample Fan Page posted nothing on TikTok on /);
  const d = await tool("post_seen", { bot: "Kevin", page: FAN.id, platform: "tiktok", match: "day", day });
  assert.equal(d.j.saved, true); assert.match(d.j.status, /open edits? on this page now read: page posted that day, video not matched$/);
  const again = await tool("post_seen", { bot: "Kevin", page: FAN.id, platform: "tiktok", match: "none", day });
  assert.equal(again.err, false);
  assert.deepEqual([again.j.saved, again.j.kept], [false, "day"]);
  const list = await edits.get(B.seenKey(day.slice(0, 7)), { type: "json" });
  assert.deepEqual(list.filter((s) => s.page === FAN.id && s.platform === "tiktok" && s.day === day).map((s) => s.match), ["day"]);
  const fan = (await tool("posting_check", { bot: "Kevin" })).j.pages.find((p) => p.page === FAN.id);
  assert.ok(!fan.days_to_check.includes(day));
  assert.equal(fan.edits.find((e) => e.edit === "touchme__movie-dialogue__e2").status, "page posted that day, video not matched");
});

test("post_seen: a page is found by its id, its name or its handle on the bot's OWN platform; the other platform's handle is refused, nothing saved", async () => {
  await seed();
  await edits.setJSON(B.PAGES_KEY, [{ ...FAN, tiktok: "example_tt_only", instagram: "example_ig_only" }]);
  const k = await tool("post_seen", { bot: "Kevin", page: "@example_ig_only", platform: "tiktok", match: "day" });
  assert.equal(k.err, true); assert.match(k.text, /^No page called "@example_ig_only" on HQ\. .*Nothing was saved\.$/);
  assert.doesNotMatch(k.text, /Sample Fan Page|pgfan/);
  const st = await tool("post_seen", { bot: "Steve", page: "example_tt_only", platform: "instagram", match: "none" });
  assert.equal(st.err, true); assert.match(st.text, /^No page called/);
  assert.deepEqual([...edits._map.keys()].filter((x) => x.startsWith("banks/seen/")), []);
  assert.equal((await tool("post_seen", { bot: "Kevin", page: "@example_tt_only", platform: "tiktok", match: "none" })).err, false);
});

test("low stock is a line on Social Farm's Home only (real and sample), never on BADSCANDAL's, never in luke_briefing; a broken edits store adds nothing", async () => {
  await seed();
  const ws = async (q) => (await staff(new Request("https://badscandal.com/api/staff/workspace?" + q, { headers: { cookie } }), ctx));
  let r = await ws("ws=farm");
  assert.equal(r.status, 200);
  let v = await r.json();
  /* 7 Dec 2026 (Make rework): intended change, low stock is per group ("low:<group>"), named by the group */
  assert.ok(v.needs.some((n) => n.id === "low:movie" && n.text === "Movie edits is running low: 1 ready" /* the put-back edit is ready again */), JSON.stringify(v.needs));
  const s = await (await ws("ws=farm&sample=1")).json();
  assert.ok(s.needs.some((n) => n.id === "low:stock" && /Female power \(English\) is running low: 2 ready/.test(n.text)), JSON.stringify(s.needs));
  const label = await (await ws("ws=label")).json();
  assert.ok(!JSON.stringify(label).includes("running low"));
  const brief = await tool("luke_briefing", { bot: "Alfred" });
  assert.ok(!brief.text.includes("running low"), "luke_briefing's output does not change");
  const needs = await tool("needs_you", { bot: "Nova" });
  assert.ok(!needs.text.includes("running low"));
  /* the edits store failing never breaks Farm's Home */
  const real = edits.get.bind(edits);
  edits.get = async () => { throw new Error("the store is down"); };
  try { r = await ws("ws=farm"); assert.equal(r.status, 200); v = await r.json(); assert.ok(!v.needs.some((n) => String(n.id).startsWith("low:"))); }
  finally { edits.get = real; }
});
