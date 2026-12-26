// 19 Dec 2026: Replace the bot block with actual channel and public receipt evidence. Preserve the tap-target and typography checks.
/* 11 Dec 2026 (Laura · YouTube lights). Luke: "also make a section in accounts for laura all the youtube accounts on file
   anything she doesn't have access to red light and anything she confirms green light any errors orange light and a
   notification to be sent". Every page, handle and edit here is made up.
   26 Dec 2026: YouTube posts from the iPhones (no API, no browser uploads). A channel not on a phone is red and the
   owner's to move (Accounts, Luke's list), never a message to Laura; only a niche with no channel at all is still hers. */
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

test("the lights: a channel not on a phone is red and the owner's; no channel is red and Laura's; a phone channel isn't listed", () => {
  const PHONE = page("pgmadeup06", { youtube: "example_page_six", youtubePhone: { handle: "example_page_six", phone: "p1", since: NOW - H } });
  const v = U.lauraChannels({ pages: [GREEN, UNCONF, LOST, NONE, FAILED, PHONE] });
  const by = Object.fromEntries(v.rows.map((r) => [r.page, r]));
  for (const p of [GREEN, UNCONF, LOST, FAILED]) {
    assert.deepEqual([by[p.id].light, by[p.id].why, by[p.id].owner, by[p.id].reason], ["red", "phone", true, "Add this channel to a phone"], p.id);
    assert.match(by[p.id].fix, /add this channel to a phone/i);
  }
  assert.equal(by[NONE.id].light, "red"); assert.equal(by[NONE.id].reason, "No YouTube channel yet"); assert.equal(by[NONE.id].handle, "");
  assert.equal(by[PHONE.id], undefined, "on a phone: nothing to fix");
  assert.equal(v.line, "0 green · 0 orange · 5 red");
  assert.doesNotMatch(JSON.stringify(v), /confirmed she can post|lost access|upload here failed/);
  assert.equal(U.lauraChannels({ pages: [{ ...UNCONF, retired: true }] }).rows.length, 0, "a retired page is not on file");
  /* the connector's list: only the niche with no channel, the fix in words */
  const fix = U.channelsToFix(v);
  assert.deepEqual(fix.map((x) => x.niche), [NONE.name]);
  for (const x of fix) assert.ok(x.fix.length > 10 && x.why, x.channel);
});

test("sample: made-up channels, no real handle", () => {
  const v = U.sampleYoutube(NOW).laura;
  assert.ok(v.counts.red >= 1, v.line);
  for (const r of v.rows) assert.ok(!r.handle || /^example_/.test(r.handle), r.handle);
});

async function seedEdits(pages) {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, pages);
  await s.setJSON(B.PRESETS_KEY, []);
  return s;
}
const lauraMessages = async (desk) => (await S.loadDesk(desk, NOW)).messages.filter((m) => m.from === "HQ" && m.to === "Laura");

test("notify: a channel waiting for a phone is one item on Luke's list and no message to Laura; a niche with no channel messages her once; both clear", async () => {
  const edits = await seedEdits([UNCONF, NONE]);
  const desk = memoryDesk();
  const a = await L.syncLauraLights(edits, desk, NOW, S.DEFAULT_ROSTER);
  assert.deepEqual(a.fresh.sort(), ["none:" + NONE.id, "youtube:example_page_two"]);
  assert.ok(a.sent);
  let msgs = await lauraMessages(desk);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].needs, "action");
  assert.match(msgs[0].text, /^A YouTube channel needs you:\n- Made Up pgmadeup04 \(no YouTube channel\): red, No YouTube channel yet\./);
  assert.doesNotMatch(msgs[0].text, /example_page_two/, "moving a channel to a phone is the owner's");
  let d = await S.loadDesk(desk, NOW);
  let items = S.waitingOnLuke(d, S.spDay(NOW), NOW).filter((x) => /^yl:/.test(x.key));
  assert.deepEqual(items.map((x) => [x.key, x.from]).sort(), [["yl:none:" + NONE.id + ":red", "Laura"], ["yl:youtube:example_page_two:red", "HQ"]]);
  assert.equal(items.find((x) => x.key === "yl:youtube:example_page_two:red").text, "YouTube @example_page_two is red: Add this channel to a phone");
  assert.doesNotMatch(items.find((x) => x.from === "HQ").text, /\d/, "nothing private on a lock screen: no amounts");
  /* the same state again: nothing new */
  const b = await L.syncLauraLights(edits, desk, NOW + H, S.DEFAULT_ROSTER);
  assert.deepEqual(b.fresh, []); assert.equal(b.sent, "");
  assert.equal((await lauraMessages(desk)).length, 1);
  /* the channel goes on a phone and the niche gets one (on a phone too): both clear, Laura's message is closed */
  const onPhone = (p, h) => ({ ...p, youtube: h, youtubePhone: { handle: h, phone: "p1", since: NOW } });
  await edits.setJSON(B.PAGES_KEY, [onPhone(UNCONF, "example_page_two"), onPhone(NONE, "example_page_four")]);
  const e = await L.syncLauraLights(edits, desk, NOW + 3 * H, S.DEFAULT_ROSTER);
  assert.deepEqual(e.cleared.sort(), ["none:" + NONE.id, "youtube:example_page_two"]);
  msgs = await lauraMessages(desk);
  assert.ok(msgs.every((m) => m.resolved), "every message to Laura is closed");
  d = await S.loadDesk(desk, NOW + 3 * H);
  assert.equal(S.waitingOnLuke(d, S.spDay(NOW), NOW + 3 * H).filter((x) => /^yl:/.test(x.key)).length, 0);
  /* ✕ / Done may hide a light item (the yl: key is markable) */
  assert.ok(S.NEED_MARK_KEYS.test("yl:youtube:example_page:red"));
});

test("several niches with no channel at once: one message naming each; channels waiting for a phone are left out", async () => {
  const NONE2 = page("pgmadeup07", {});
  const edits = await seedEdits([UNCONF, LOST, NONE, NONE2]);
  const desk = memoryDesk();
  const r = await L.syncLauraLights(edits, desk, NOW, S.DEFAULT_ROSTER);
  assert.equal(r.fresh.length, 4);
  const msgs = await lauraMessages(desk);
  assert.equal(msgs.length, 1);
  assert.match(msgs[0].text, /^2 YouTube channels need you:/);
  assert.match(msgs[0].text, /Made Up pgmadeup04 \(no YouTube channel\): red, No YouTube channel yet/);
  assert.doesNotMatch(msgs[0].text, /example_page/);
});

test("Laura's connector: my_day and upload_queue list a niche with no channel first; channel_access closes her notice", async () => {
  const edits = await seedEdits([UNCONF, NONE]);
  const desk = memoryDesk();
  const ctx = { store: desk, now: NOW, role: "bot", hq: async () => null, edits: () => edits, linkSecret: "made-up-secret" };
  const call = (name, args) => callTool(TOOLS.find((t) => t.name === name), args, ctx);
  const q = await call("upload_queue", { bot: "Laura" });
  assert.equal(Object.keys(q)[0], "channels_to_fix");
  assert.deepEqual(q.channels_to_fix.map((x) => x.niche), [NONE.name]);
  assert.equal(JSON.parse(JSON.stringify(q))._lights, undefined, "the sync's outcome is never sent to the bot");
  assert.equal(q._lights.fresh.length, 2, "upload_queue ran the sync");
  const md = await call("my_day", { bot: "Laura" });
  assert.equal(Object.keys(md)[0], "youtube_channels_to_fix");
  assert.match(md.youtube_channels_to_fix[0].fix, /add the channel to a phone/);
  const ca = await call("channel_access", { bot: "Laura", page: NONE.id, channel: "example_page_four", access: "ok" });
  assert.deepEqual(ca._lights.cleared, ["none:" + NONE.id]);
  assert.ok((await lauraMessages(desk)).every((m) => m.resolved));
  const q2 = await call("upload_queue", { bot: "Laura" });
  assert.equal(q2.channels_to_fix, undefined, "nothing of hers to fix");
  const md2 = await call("my_day", { bot: "Laura" });
  assert.equal(md2.youtube_channels_to_fix, undefined);
});

/* the page: Accounts' YouTube summary counts the channels on a phone and lists the ones to add (26 Dec 2026) */
test("Accounts: YouTube on the phones, the channels to add first, no API words", () => {
  const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /function lauraHtml|Laura · YouTube|function connectionLabel|function publicReceipt/);
  assert.match(src, /tab === "all" \|\| tab === "youtube"\)\) h \+= channelSummaryHtml\(f\)/);
  const fn = name => src.slice(src.indexOf("  function "+name+"("),src.indexOf("\n  }",src.indexOf("  function "+name+"("))+4);
  const esc = x => String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const sb={esc};
  vm.runInNewContext(fn("channelSummaryHtml"),sb);
  const channels=[{id:"youtube:on_one",handle:"on_one",phone:true},{id:"youtube:off_one",handle:"off_one"},{id:"youtube:off_two",handle:"off_two",api:"ready"}];
  const html=sb.channelSummaryHtml({now:NOW,youtube:{channels}});
  assert.match(html,/1 of 3 channels on a phone/);
  assert.match(html,/@off_one[\s\S]+Add to a phone[\s\S]+@off_two[\s\S]+Add to a phone/);
  assert.doesNotMatch(html,/@on_one|API|Laura|Grok|Studio|connect/i);
  assert.equal(sb.channelSummaryHtml({}),"");
  /* 13px floor in the section's CSS */
  const css = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const block = css.slice(css.indexOf(".yt-summary{"), css.indexOf(".lytext .dmeta{font-size:13px") + 40);
  for (const m of block.matchAll(/font-size:(\d+)px/g)) assert.ok(Number(m[1]) >= 13, m[0]);
  assert.match(block, /min-height:44px/);
});

test("a message that fails to send is tried again next run", async () => {
  const edits = await seedEdits([NONE]);
  const desk = memoryDesk();
  const roster = [{ name: "Nova" }]; /* no Laura on this roster: sendMessage refuses */
  const r = await L.syncLauraLights(edits, desk, NOW, roster);
  assert.equal(r.sent, ""); assert.deepEqual(r.fresh, []);
  const r2 = await L.syncLauraLights(edits, desk, NOW + H, S.DEFAULT_ROSTER);
  assert.deepEqual(r2.fresh, ["none:" + NONE.id]); assert.ok(r2.sent);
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
