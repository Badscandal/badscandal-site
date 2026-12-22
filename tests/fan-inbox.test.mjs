/* The fan inbox is GONE (29 Nov 2026, HQ Home. Luke: "questions from fans should be removed").

   This file was L3 part 1 (18 Nov 2026): song-name questions, where-to-listen questions and repeat fans, built
   from the comments HQ already stored, shown on the Growth & Fans tab and handed to the bots as fan_inbox and
   needs_reply. All of that is removed: no askKind / fanInbox / needsReply in the reader, nothing fan-shaped in
   the view, the sample or the instagram tool. What stays, and is still checked here:
     - the comments are still read and kept (the post ranking counts them), with no new Instagram call;
     - the two named accounts are never shown, anywhere, and can't be added to the list by name;
     - our_accounts, and the rule that nothing here ever writes to Instagram.
   The page side (the Fan inbox tile, its words and CSS) goes with the Growth tab: tests/hq-home-page.test.mjs.
   Made-up fans only. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as IG from "../netlify/lib/instagram.mjs";
import { callTool, TOOLS, INSTRUCTIONS } from "../netlify/lib/staff-tools.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const H = 3600000;
const NOW = Date.parse("2026-11-18T15:00:00Z");
const HIDDEN = ["liliancardos", "liliancardosomakeup"];
const memStore = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); }, delete: async (k) => { m.delete(k); } }; };
const at = (ms) => new Date(NOW - ms).toISOString();
const c = (id, user, text, post, extra = {}) => ({ id, user, text, post, postCaption: "Made-up post " + post, link: "https://www.instagram.com/p/" + post + "/", at: at(H), ...extra });
const FAN_SIDE = ["needsReply", "fanInbox"];

test("the reader no longer sorts comments into fan questions: the helpers are gone", () => {
  for (const name of ["askKind", "fanInbox", "needsReply"]) assert.equal(typeof IG[name], "undefined", name);
  const src = readFileSync(new URL("../netlify/lib/instagram.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /export function (askKind|fanInbox|needsReply)\b/);
  assert.doesNotMatch(src, /SONG_ASK|LISTEN_ASK|USE_ASK/);
  /* nothing in the reader writes to Instagram, as before */
  assert.doesNotMatch(src, /method:\s*["']POST["']/);
});

test("igView keeps the comments and has no fan side, built without calling Instagram; the two accounts are never shown", async () => {
  const st = memStore();
  st.m.set("key.json", JSON.stringify({ token: "IGAAnotarealkey" + "x".repeat(40), username: "ouraccount", route: "fb" }));
  st.m.set("state.json", JSON.stringify({ username: "ouraccount", followers: 10 }));
  st.m.set("own.json", JSON.stringify({ handles: ["liliancardos"], log: [{ at: NOW, by: "Nova", action: "add", handle: "liliancardos", reason: "family @liliancardosomakeup" }] }));
  st.m.set("comments.json", JSON.stringify([
    c("q1", "made_up_fan", "what song is this??", "p1", { repliedBy: ["liliancardos"] }),
    c("q2", "liliancardosomakeup", "love this", "p1"),
    c("q3", "made_up_fan", "again", "p2"),
    c("q4", "made_up_mention", "is @liliancardos in this? what song", "p3"),
    c("q5", "ouraccount", "thank you all", "p1"),
  ]));
  let fetches = 0;
  const prev = globalThis.fetch;
  globalThis.fetch = () => { fetches++; return Promise.reject(new Error("Instagram must not be called")); };
  let v;
  try { v = await IG.igView(st, NOW); } finally { globalThis.fetch = prev; }
  assert.equal(fetches, 0);
  for (const k of FAN_SIDE) assert.equal(k in v, false, k);
  /* 18 Nov 2026: the handles are on own so their comments never count. They stay out of the comments. */
  assert.deepEqual(v.comments.map((x) => x.id), ["q1", "q3", "q4"], "ours and the hidden account's are left out; a fan's question is an ordinary comment");
  const pub = JSON.stringify({ comments: v.comments, ranking: v.ranking, ownLog: v.ownLog }).toLowerCase();
  for (const h of HIDDEN) assert.equal(pub.includes(h), false, h);
  for (const h of HIDDEN) assert.ok(v.own.includes(h));
  assert.equal(v.comments.find((x) => x.id === "q1").answered, true, "a reply from our own list still counts, and the name stays off the page");
  assert.equal(v.comments.find((x) => x.id === "q4").text.includes("lilian"), false);
  assert.equal(v.ownLog.length, 0);
});

test("the sample has comments and a ranking, no fan side, and never the two accounts", () => {
  const sv = IG.sampleView(NOW);
  for (const k of FAN_SIDE) assert.equal(k in sv, false, k);
  assert.ok(sv.comments.length >= 3);
  assert.ok(sv.ranking.ranked.length >= 1);
  assert.ok(sv.own.length >= 1);
  const sample = JSON.stringify(sv).toLowerCase();
  for (const h of HIDDEN) assert.equal(sample.includes(h), false, "sample " + h);
});

test("adding either account is refused without repeating the name; the instagram tool has no fan lists", async () => {
  const st = memStore();
  st.m.set("key.json", JSON.stringify({ token: "IGAAnotarealkey" + "x".repeat(40), username: "ouraccount", route: "fb" }));
  st.m.set("comments.json", JSON.stringify([
    c("q1", "made_up_fan", "where can I listen", "p1"),
    c("q2", "made_up_fan", "this too", "p2", { at: at(2 * H) }),
    c("h1", HIDDEN[0], "what song", "p1"),
  ]));
  for (const handle of ["@LilianCardos", "liliancardosomakeup"]) {
    await assert.rejects(IG.editOwn(st, NOW, { by: "Nova", action: "add", handle, reason: "family account" }), (e) => {
      assert.match(e.message, /never shown/);
      assert.equal(e.message.toLowerCase().includes("lilian"), false);
      return true;
    });
  }
  const desk = memoryDesk();
  const res = await callTool(TOOLS.find((t) => t.name === "instagram"), { bot: "Kevin" }, { store: desk, now: NOW, ig: () => st });
  /* 29 Nov 2026: no needs_reply, no fan_inbox, no repeat fans. The comments it read are still there. */
  for (const k of ["needs_reply", "needs_reply_note", "fan_inbox"]) assert.equal(k in res, false, k);
  assert.equal(JSON.stringify(res).includes("repeat_fans"), false);
  assert.equal(res.new_comments.length, 2);
  assert.match(res.new_comments[0], /made_up_fan: where can I listen/);
  const pub = JSON.stringify({ comments: res.new_comments, ranking: res.ranking }).toLowerCase();
  for (const h of HIDDEN) assert.equal(pub.includes(h), false, h);
  /* v18, 21 Nov 2026: one list, our_accounts (own_accounts was the same list twice) */
  for (const h of HIDDEN) assert.ok(res.our_accounts.map((x) => x.toLowerCase()).includes("@" + h));
  assert.equal("own_accounts" in res, false);
  assert.ok(res.do_not_reply.length >= 2, "the do-not-reply list stays");
  /* a cached answer from before fans left is not reused (the cache's logic number moved) */
  assert.equal(IG.TOOL_CACHE_LOGIC, 3);
  await st.setJSON("tool-cache.json", { at: NOW - 60000, logic: 2, body: { connected: true, fan_inbox: { questions: [] }, needs_reply: [] } });
  assert.equal(await IG.readToolCache(st, NOW), null);
  const again = await callTool(TOOLS.find((t) => t.name === "instagram"), { bot: "Kevin" }, { store: desk, now: NOW, ig: () => st });
  assert.equal("fan_inbox" in again, false);
  /* 24 Nov 2026, Luke: money removed from HQ: the eleven income tools went, 55 -> 44. 29 Nov 2026: no tool was added or removed with the fans. */
  /* 29 Nov 2026 (Songs): + mark_released, 43 -> 44 */
  assert.equal(TOOLS.length, 55 /* 9 Dec 2026: + log_youtube_stats, 54 -> 55 */ /* 8 Dec 2026 (YouTube follows the farm): + youtube_health, schedule_note, - upload_take, 53 -> 54 */ /* 8 Dec 2026 (Accounts v3): + post_complete, 52 -> 53 */, "5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46. 24 Nov 2026: read_claims and the money tools gone; account_health, needs_you, song_pl (18 Nov 2026 night test) + profile_jobs, profile_master, profile_rework, profile_uploaded (PR #87)");
  const ig = TOOLS.find((t) => t.name === "instagram");
  assert.doesNotMatch(ig.description, /fan inbox|needs_reply|repeat fans/i);
  assert.doesNotMatch(JSON.stringify(ig.inputSchema), /fans' list|needs_reply/i);
  assert.match(ig.description, /RANKING/);
  assert.match(ig.description, /Never reply, like, hide or delete a comment/);
  assert.doesNotMatch(INSTRUCTIONS, /fan_inbox|needs_reply/);
  assert.match(INSTRUCTIONS, /Never reply, like, hide or delete a comment/);
});
