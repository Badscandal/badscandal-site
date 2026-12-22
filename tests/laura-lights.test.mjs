// 19 Dec 2026: Replace the bot block with actual channel and public receipt evidence. Preserve the tap-target and typography checks.
/* 11 Dec 2026 (Laura · YouTube lights). Luke: "also make a section in accounts for laura all the youtube accounts on file
   anything she doesn't have access to red light and anything she confirms green light any errors orange light and a
   notification to be sent". Every page, handle and edit here is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import * as S from "../netlify/lib/staff.mjs";
import { TOOLS, callTool } from "../netlify/lib/staff-tools.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as L from "../netlify/lib/laura-lights.mjs";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const H = 3600000;
const ok = (h, at = NOW - 5 * H) => ({ youtube: { state: "ok", by: "Laura", at, handle: h } });
const page = (id, o) => ({ id, family: "movie", styles: ["movie"], name: "Made Up " + id, tiktok: "made_up_tt_" + id, instagram: "", youtube: "", warming: [], runBy: "", freq: {}, retired: false, ...o });
const GREEN = page("pgmadeup01", { youtube: "example_page", access: ok("example_page") });
const UNCONF = page("pgmadeup02", { youtube: "example_page_two" });
const LOST = page("pgmadeup03", { youtube: "example_page_three", access: { youtube: { state: "lost", by: "Laura", at: NOW - H, handle: "example_page_three" } } });
const NONE = page("pgmadeup04", {});
const FAILED = page("pgmadeup05", { youtube: "example_page_five", access: ok("example_page_five") });
const up = (p, result, at) => ({ edit: "touchme__movie-dialogue__u1", page: p, platform: "youtube", bot: "Laura", at, result, url: "", caption: "", note: "" });

test("the lights: green confirmed, red unconfirmed / lost / no channel, orange a failed upload or an open problem; worst first, the count line", () => {
  const v = U.lauraChannels({ pages: [GREEN, UNCONF, LOST, NONE, FAILED], uploads: [up(FAILED.id, "uploaded", NOW - 9 * H), up(FAILED.id, "failed", NOW - 2 * H), up(GREEN.id, "uploaded", NOW - 3 * H)], issues: [], relItems: [], now: NOW });
  const by = Object.fromEntries(v.rows.map((r) => [r.page, r]));
  assert.equal(by[GREEN.id].light, "green"); assert.equal(by[GREEN.id].reason, "Laura confirmed she can post here");
  assert.equal(by[GREEN.id].lastUploadAt, NOW - 3 * H); assert.equal(by[GREEN.id].confirmedAt, NOW - 5 * H);
  assert.equal(by[UNCONF.id].light, "red"); assert.equal(by[UNCONF.id].reason, "Laura hasn't confirmed she can post here");
  assert.equal(by[LOST.id].light, "red"); assert.equal(by[LOST.id].reason, "Laura says she lost access");
  assert.equal(by[NONE.id].light, "red"); assert.equal(by[NONE.id].reason, "No YouTube channel yet"); assert.equal(by[NONE.id].handle, "");
  assert.equal(by[FAILED.id].light, "orange"); assert.equal(by[FAILED.id].reason, "Her last upload here failed");
  assert.deepEqual(v.rows.map((r) => r.light), ["red", "red", "red", "orange", "green"]);
  assert.equal(v.line, "1 green · 1 orange · 3 red");
  /* an open lost-access report is red even with access ok; an open warning is orange */
  const issue = (type) => ({ id: "i1", page: GREEN.id, platform: "youtube", type, at: NOW - H });
  assert.equal(U.lauraChannels({ pages: [GREEN], uploads: [], issues: [issue("lost_access")], relItems: [], now: NOW }).rows[0].light, "red");
  const warn = U.lauraChannels({ pages: [GREEN], uploads: [], issues: [issue("rate_limit")], relItems: [], now: NOW }).rows[0];
  assert.equal(warn.light, "orange"); assert.match(warn.reason, /^Laura reported a problem/);
  /* a retired page is not on file */
  assert.equal(U.lauraChannels({ pages: [{ ...UNCONF, retired: true }], uploads: [], issues: [], relItems: [], now: NOW }).rows.length, 0);
  /* the connector's list: red and orange only, the fix in words */
  const fix = U.channelsToFix(v);
  assert.equal(fix.length, 4);
  assert.equal(fix[fix.length - 1].light, "orange");
  for (const x of fix) assert.ok(x.fix.length > 10 && x.why, x.channel);
});

test("sample: made-up channels, one of each light, no real handle", () => {
  const v = U.sampleYoutube(NOW).laura;
  assert.ok(v.counts.green >= 1 && v.counts.orange >= 1 && v.counts.red >= 1, v.line);
  for (const r of v.rows) assert.ok(!r.handle || /^example_/.test(r.handle), r.handle);
});

async function seedEdits(pages) {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, pages);
  await s.setJSON(B.PRESETS_KEY, []);
  return s;
}
const lauraMessages = async (desk) => (await S.loadDesk(desk, NOW)).messages.filter((m) => m.from === "HQ" && m.to === "Laura");

test("notify: a light turning red or orange sends ONE desk message to Laura and one item on Luke's list; never again for the same light; green again clears both", async () => {
  const edits = await seedEdits([GREEN, UNCONF]);
  const desk = memoryDesk();
  const a = await L.syncLauraLights(edits, desk, NOW, S.DEFAULT_ROSTER);
  assert.deepEqual(a.fresh, ["youtube:example_page_two"]);
  assert.ok(a.sent);
  let msgs = await lauraMessages(desk);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].needs, "action");
  assert.match(msgs[0].text, /@example_page_two: red, Laura hasn't confirmed she can post here\. Sign in to @example_page_two, then channel_access ok\./);
  let d = await S.loadDesk(desk, NOW);
  let items = S.waitingOnLuke(d, S.spDay(NOW), NOW).filter((x) => /^yl:/.test(x.key));
  assert.equal(items.length, 1);
  assert.equal(items[0].key, "yl:youtube:example_page_two:red");
  assert.equal(items[0].text, "YouTube @example_page_two is red: Laura hasn't confirmed she can post here");
  assert.doesNotMatch(items[0].text, /\d/, "nothing private on a lock screen: no amounts");
  /* the same state again: nothing new */
  const b = await L.syncLauraLights(edits, desk, NOW + H, S.DEFAULT_ROSTER);
  assert.deepEqual(b.fresh, []); assert.equal(b.sent, "");
  assert.equal((await lauraMessages(desk)).length, 1);
  /* red -> orange: a new light, so one new notification (and a new key for Luke); the old message is closed */
  await edits.setJSON(B.PAGES_KEY, [GREEN, { ...UNCONF, access: ok("example_page_two") }]);
  await edits.setJSON(U.ISSUES_KEY, [{ id: "imadeup1", page: UNCONF.id, platform: "youtube", type: "rate_limit", at: NOW, note: "" }]);
  const c = await L.syncLauraLights(edits, desk, NOW + 2 * H, S.DEFAULT_ROSTER);
  assert.deepEqual(c.fresh, ["youtube:example_page_two"]);
  msgs = await lauraMessages(desk);
  assert.equal(msgs.length, 2);
  assert.equal(msgs.filter((m) => !m.resolved).length, 1, "the red message is closed once the orange one replaces it");
  d = await S.loadDesk(desk, NOW + 2 * H);
  assert.deepEqual(S.waitingOnLuke(d, S.spDay(NOW), NOW + 2 * H).filter((x) => /^yl:/.test(x.key)).map((x) => x.key), ["yl:youtube:example_page_two:orange"]);
  /* green again: Luke's item leaves, Laura's message is closed */
  await edits.setJSON(U.ISSUES_KEY, []);
  const e = await L.syncLauraLights(edits, desk, NOW + 3 * H, S.DEFAULT_ROSTER);
  assert.deepEqual(e.cleared, ["youtube:example_page_two"]);
  msgs = await lauraMessages(desk);
  assert.ok(msgs.every((m) => m.resolved), "every message to Laura is closed");
  d = await S.loadDesk(desk, NOW + 3 * H);
  assert.equal(S.waitingOnLuke(d, S.spDay(NOW), NOW + 3 * H).filter((x) => /^yl:/.test(x.key)).length, 0);
  /* ✕ / Done may hide a light item (the yl: key is markable) */
  assert.ok(S.NEED_MARK_KEYS.test("yl:youtube:example_page:red"));
});

test("several channels turning red at once: one message naming each", async () => {
  const edits = await seedEdits([UNCONF, LOST, NONE]);
  const desk = memoryDesk();
  const r = await L.syncLauraLights(edits, desk, NOW, S.DEFAULT_ROSTER);
  assert.equal(r.fresh.length, 3);
  const msgs = await lauraMessages(desk);
  assert.equal(msgs.length, 1);
  assert.match(msgs[0].text, /^3 YouTube channels need you:/);
  assert.match(msgs[0].text, /Made Up pgmadeup04 \(no YouTube channel\): red, No YouTube channel yet/);
});

test("Laura's connector: my_day and upload_queue list her red and orange channels first; channel_access ok turns it green and closes the notice", async () => {
  const edits = await seedEdits([GREEN, UNCONF]);
  const desk = memoryDesk();
  const ctx = { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => edits, linkSecret: "made-up-secret" };
  const call = (name, args) => callTool(TOOLS.find((t) => t.name === name), args, ctx);
  const q = await call("upload_queue", { bot: "Laura" });
  assert.equal(Object.keys(q)[0], "channels_to_fix");
  assert.deepEqual(q.channels_to_fix.map((x) => x.channel), ["@example_page_two"]);
  assert.equal(JSON.parse(JSON.stringify(q))._lights, undefined, "the sync's outcome is never sent to the bot");
  assert.equal(q._lights.fresh.length, 1, "upload_queue ran the sync: the notification went out");
  const md = await call("my_day", { bot: "Laura" });
  assert.equal(Object.keys(md)[0], "youtube_channels_to_fix");
  assert.match(md.youtube_channels_to_fix[0].fix, /channel_access ok/);
  const ca = await call("channel_access", { bot: "Laura", page: UNCONF.id, channel: "example_page_two", access: "ok" });
  assert.deepEqual(ca._lights.cleared, ["youtube:example_page_two"]);
  assert.ok((await lauraMessages(desk)).every((m) => m.resolved));
  const q2 = await call("upload_queue", { bot: "Laura" });
  assert.equal(q2.channels_to_fix, undefined, "all green: nothing to fix");
  const md2 = await call("my_day", { bot: "Laura" });
  assert.equal(md2.youtube_channels_to_fix, undefined);
});

/* the page: the public receipts and access checks in Accounts, from youtube.channels */
test("Accounts distinguishes connection, holds and confirmed Shorts, with urgent channels first", () => {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /function lauraHtml|Laura · YouTube/);
  assert.match(src, /tab === "all" \|\| tab === "youtube"\)\) h \+= channelSummaryHtml\(f\)/);
  const fn = name => src.slice(src.indexOf("  function "+name+"("),src.indexOf("\n  }",src.indexOf("  function "+name+"("))+4);
  const esc = x => String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const sb={esc,fDay:ms=>new Date(ms).toISOString().slice(0,10),dayWord:d=>d,fTime:()=>"10:00",whenWord:()=>"today"};
  vm.runInNewContext(["connectionLabel","publicReceipt","statusWords","youtubeTiming","channelSummaryHtml"].map(fn).join("\n"),sb);
  const row=(id,api,state,tone,proof=false)=>({id:"youtube:"+id,handle:id,studio:{paused:false},api,
    light:{state,tone,reason:state==="blocked"?"An upload is on hold.":"Check the channel.",text:"Needs review",...(proof?{verifiedAt:NOW-1000,videoId:"abc12345678"}:{})}});
  const channels=[row("ok","ready","verified","ok",true),row("first","ready","first","warn"),
    row("check","check","reconnect","bad"),row("hold","ready","blocked","warn",true)];
  const html=sb.channelSummaryHtml({now:NOW,youtube:{channels,laura:U.sampleYoutube(NOW).laura}});
  assert.match(html,/3 of 4 channels connected to the API/);
  // 19 Dec 2026. A held video needs action. A connected channel waiting for its first receipt can wait.
  assert.match(html,/@check[\s\S]+Check connection[\s\S]+@hold[\s\S]+Last public Short[\s\S]+Upload on hold[\s\S]+@first[\s\S]+First Short pending[\s\S]+@ok[\s\S]+Public Short confirmed/);
  assert.doesNotMatch(html,/Laura|Grok/);
  assert.deepEqual([...html.matchAll(/class="fmpill (s-\w+)"/g)].map(m=>m[1]),["s-bad","s-warn","s-warn","s-ok"]);
  assert.equal(sb.channelSummaryHtml({}),"");
  assert.equal(sb.channelSummaryHtml({youtube:{laura:U.sampleYoutube(NOW).laura}}),"");
  /* 13px floor in the section's CSS */
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const block = css.slice(css.indexOf(".yt-summary{"), css.indexOf(".lytext .dmeta{font-size:13px") + 40);
  for (const m of block.matchAll(/font-size:(\d+)px/g)) assert.ok(Number(m[1]) >= 13, m[0]);
  assert.match(block, /min-height:44px/);
});

test("a message that fails to send is tried again next run", async () => {
  const edits = await seedEdits([UNCONF]);
  const desk = memoryDesk();
  const roster = [{ name: "Nova" }]; /* no Laura on this roster: sendMessage refuses */
  const r = await L.syncLauraLights(edits, desk, NOW, roster);
  assert.equal(r.sent, ""); assert.deepEqual(r.fresh, []);
  const r2 = await L.syncLauraLights(edits, desk, NOW + H, S.DEFAULT_ROSTER);
  assert.deepEqual(r2.fresh, ["youtube:example_page_two"]); assert.ok(r2.sent);
});

test("Studio alerts stay visible to the owner without asking another publisher to retry",async()=>{
 const desk=memoryDesk(), edits=memoryDesk();
 const studio={id:"youtube:example",light:"orange",why:"blocked",handle:"example",reason:"Needs review",studio:true};
 const v={rows:[studio],counts:{orange:1,green:0,red:0}};
 const posted=await L.syncLauraLights(edits,desk,NOW,S.DEFAULT_ROSTER,v);
 assert.equal(posted.sent,"");
 assert.deepEqual(await lauraMessages(desk),[]);
 const saved=await desk.get(L.KEY,{type:"json"});
 assert.equal(L.lightNeeds(saved)[0].from,"Mac mini");
 assert.deepEqual((await L.syncLauraLights(edits,desk,NOW+10,S.DEFAULT_ROSTER,v)).fresh,[]);
 const mixed={rows:[studio,{...studio,id:"youtube:other",handle:"other",studio:false}]};
 await L.syncLauraLights(edits,desk,NOW+20,S.DEFAULT_ROSTER,mixed);
 const msgs=await lauraMessages(desk);
 assert.equal(msgs.length,1);
 assert.doesNotMatch(msgs[0].text,/@example/);
 assert.match(msgs[0].text,/@other/);
});
