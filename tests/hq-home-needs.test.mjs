/* HQ Home (29 Nov 2026, Luke: "questions for you should appear at the top firstly, should be questions and then
   notifications … questions from fans should be removed, any bots missing daily duties should appear as
   notifications and not something i need to respond to … some things are not questions").

   The server decides what is a question and what is a notification (S.needGroup), once, for every reader:
   the board (board.needs), the push alerts, needs_you, my_day and the short briefing. Fans are gone from the
   desk and the connector (1.24.0). Made-up names, songs, handles and times only. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../netlify/lib/staff.mjs";
import * as P from "../netlify/lib/push.mjs";
import * as IG from "../netlify/lib/instagram.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { callTool, TOOLS, INSTRUCTIONS } from "../netlify/lib/staff-tools.mjs";
import { needsCount, needLine } from "../netlify/lib/action-cards.mjs";
import { needsDesk, sampleNeedsDesk } from "../netlify/lib/needs.mjs";
import { needCard } from "../netlify/lib/need-cards.mjs";
import { SERVER } from "../netlify/lib/mcp.mjs";
import { pushApi } from "../netlify/lib/push-api.mjs";

const R = S.DEFAULT_ROSTER;
const at = (hm) => Date.parse(`2026-11-17T${hm}:00-03:00`); /* São Paulo */
const NOW = at("15:00"), TODAY = S.spDay(NOW);
const duty = (owner, id, task, due, late = true, status = "todo") => ({ id, owner, task, due, late, status });
const duties = (...items) => {
  const by = {};
  for (const x of items) (by[x.owner] = by[x.owner] || { owner: x.owner, items: [] }).items.push(x);
  return { team: { duties: { byOwner: Object.values(by) } } };
};
const waiting = async (d, now = NOW, extra = {}) => S.waitingOnLuke({ ...(await S.loadDesk(d, now)), ...extra }, S.spDay(now), now);
const tool = (n) => TOOLS.find((t) => t.name === n);
const call = (d, name, args, o = {}) => callTool(tool(name), args, { store: d, now: o.now || NOW, role: "bot", hq: async () => null, ...o });
const memStore = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); }, delete: async (k) => { m.delete(k); } }; };
/* a duty chase all the way to Luke: Nova's own late duty, reminded at 10:05, escalated at 12:10 */
async function chasedNova(d, o = {}) {
  const hq = duties(duty("Nova", "D-1", "Reset the duties", "07:00"), ...(o.more || []));
  await S.chaseLate(d, at("10:05"), R, { hq });
  const r = await S.chaseLate(d, at("12:10"), R, { hq });
  assert.deepEqual(r.escalated, ["Nova: Reset the duties"]);
  return hq;
}

test("HQ duty chase is a note, on the list, the card and the lock screen", async () => {
  const d = memoryDesk();
  await chasedNova(d);
  const list = await waiting(d);
  assert.equal(list.length, 1);
  const x = list[0];
  assert.equal(x.group, "note");
  assert.equal(x.kind, "message");
  assert.equal(x.from, "HQ");
  /* the lock-screen line says who and what kind, never the message itself */
  assert.equal(x.text, "Nova is late with a duty");
  const card = needsCount(await needsDesk(d, NOW, { report: null }), TODAY, NOW).items[0];
  assert.equal(card.group, "note");
  assert.equal(card.type, "note");
  assert.equal(card.title, "Nova still hasn't done \"Reset the duties\" (due 07:00)");
  assert.equal(card.via, "message");
  assert.equal(card.done, false, "information: ✕ only");
  assert.equal(card.reply, false);
  assert.equal(card.chase, true);
  assert.equal(card.about, "Nova");
  assert.equal("yes" in card, false);
  assert.ok(card.at, "a note says when");
  /* a chase written before it carried its key (no chase field) is a note with the same words */
  const old = S.waitingOnLuke({ roster: R, messages: [{ id: "mold1", from: "HQ", to: "Luke", needs: "action", at: new Date(NOW).toISOString(), resolved: null,
    text: "Nova still hasn't done \"Lyrics live\" for Paper Moon (due Sat 14 Nov), 2 hours after HQ's reminder. Nova is the one who resets and chases the duties: check on her." }] }, TODAY, NOW)[0];
  assert.equal(old.group, "note");
  assert.equal(old.text, "Nova is late with a release step");
  /* any other HQ message that needs something is a note too, whatever it needs; only HQ's own DECISION is a question */
  const mixed = S.waitingOnLuke({ roster: R, messages: [
    { id: "mhq1", from: "HQ", to: "Luke", needs: "action", at: "2026-11-17T10:00:00.000Z", resolved: null, text: "A made-up store email came in. HQ did not email anyone." },
    { id: "mhq2", from: "HQ", to: "Luke", needs: "reply", at: "2026-11-17T10:01:00.000Z", resolved: null, text: "A made-up heads-up." },
    { id: "mhq3", from: "HQ", to: "Luke", needs: "decision", at: "2026-11-17T10:02:00.000Z", resolved: null, options: ["Use it", "Make a new one"], text: "The made-up banner is the wrong shape. Use it or make a new one?" },
  ] }, TODAY, NOW);
  assert.deepEqual(mixed.map((m) => [m.id, m.group]), [["mhq3", "question"], ["mhq1", "note"], ["mhq2", "note"]]);
  assert.equal(mixed[1].text, "HQ has something for you to check");
});

test("bot decision and reply are questions; a bot's action is a note with Done and Reply", async () => {
  const d = memoryDesk();
  const dec = (await S.sendMessage(d, NOW - 3000, R, { from: "Drop", to: "Luke", needs: "decision", options: ["Yes", "No"], text: "Shall I send the made-up follow-up today?" })).message;
  const rep = (await S.sendMessage(d, NOW - 2000, R, { from: "Atlas", to: "Luke", needs: "reply", text: "Which made-up playlist do you want first?" })).message;
  const act = (await S.sendMessage(d, NOW - 1000, R, { from: "Verse", to: "Luke", needs: "action", text: "Please paste the made-up lyrics into the form." })).message;
  const han = (await S.sendMessage(d, NOW - 500, R, { from: "Nova", to: "Luke", needs: "action", text: "Handle this: the made-up store page shows the wrong cover." })).message;
  const list = await waiting(d);
  const g = Object.fromEntries(list.map((x) => [x.id, x.group]));
  assert.equal(g[dec.id], "question");
  assert.equal(g[rep.id], "question");
  assert.equal(g[act.id], "note");
  assert.equal(g[han.id], "note");
  assert.equal(list.find((x) => x.id === han.id).kind, "handle");
  const items = needsCount(await needsDesk(d, NOW, { report: null }), TODAY, NOW).items;
  const a = items.find((x) => x.id === act.id);
  assert.deepEqual([a.type, a.via, a.to, a.done, a.reply], ["note", "message", "Verse", true, true]);
  const q = items.find((x) => x.id === dec.id);
  assert.equal(q.type, "decision");
  assert.equal("reply" in q, false, "reply is a note's field");
  assert.equal(items.find((x) => x.id === rep.id).type, "ask");
});

test("kinds map: card, yes, dispute and spotify are questions; sign-in, access, account, handle and task are notes", () => {
  const q = ["card", "yes", "dispute", "spotify"], n = ["signin", "access", "account", "handle", "task"];
  for (const kind of q) assert.equal(S.needGroup({ kind }), "question", kind);
  for (const kind of n) assert.equal(S.needGroup({ kind }), "note", kind);
  assert.equal(S.needGroup({ kind: "fan" }), "note", "an unknown kind never asks for an answer");
  /* and on a real list: every item carries its group */
  const desk = { roster: R, messages: [], lukeCards: [{ id: "c1", owner: "Drop", text: "Pay the made-up studio?" }],
    health: { accounts: [{ id: "tiktok", label: "TikTok", state: "red" }] },
    cards: { forge: { needs: "Google Ads signed out: Luke needs to sign in", at: new Date(NOW - 3600000).toISOString() }, webmaster: { needs: "Luke to give me Netlify Viewer access", at: new Date(NOW - 3600000).toISOString() },
      atlas: { needs: "Waiting on Luke's yes for the made-up playlist pitch", at: new Date(NOW - 3600000).toISOString() } },
    disputes: [{ id: "case1", owner: "Drop", song: "Paper Moon", platform: "A store", status: "waiting on Luke", waitingSince: new Date(NOW - 7200000).toISOString(), proposal: "Ask the made-up store to fix the name." }],
    lukeTasks: [{ id: "T-9", owner: "Forge", task: "Made-up task", status: "blocked", blocker: "Luke to add the made-up system user" }, { id: "T-10", owner: "Nova", task: "Another made-up task", status: "blocked", blocker: "Needs you to check the made-up form" }] };
  const list = S.waitingOnLuke(desk, TODAY, NOW);
  const by = Object.fromEntries(list.map((x) => [x.kind, x.group]));
  assert.deepEqual(by, { card: "question", yes: "question", dispute: "question", signin: "note", access: "note", account: "note", task: "note", handle: "note" });
  assert.ok(list.every((x) => x.group === "question" || x.group === "note"));
  /* the cards: a to-do note has Done and Reply through the mark; a red account is ✕ only, on Home */
  const cards = Object.fromEntries(list.map((x) => [x.kind, needCard(x, desk, TODAY)]));
  for (const k of ["signin", "access", "task", "handle"]) assert.deepEqual([cards[k].type, cards[k].via, cards[k].done, cards[k].reply], ["note", "mark", true, true], k);
  assert.deepEqual([cards.account.type, cards.account.via, cards.account.to, cards.account.done, cards.account.reply], ["note", "mark", "", false, false]);
  assert.equal(list.find((x) => x.kind === "account").href, "#today", "the Growth tab is gone");
  for (const k of ["card", "yes", "dispute"]) assert.equal(cards[k].type, "decision", k);
});

test("questions first: a note with an earlier time still sorts after every question", async () => {
  const d = memoryDesk();
  const note = (await S.sendMessage(d, NOW - 9 * 3600000, R, { from: "Verse", to: "Luke", needs: "action", text: "Please check the made-up lyric sheet." })).message;
  const rep = (await S.sendMessage(d, NOW - 2 * 3600000, R, { from: "Atlas", to: "Luke", needs: "reply", text: "Which made-up playlist first?" })).message;
  const dec = (await S.sendMessage(d, NOW - 3600000, R, { from: "Drop", to: "Luke", needs: "decision", options: ["Yes", "No"], text: "Send the made-up follow-up?" })).message;
  await S.setCard(d, NOW - 10 * 3600000, R, { bot: "Forge", needs: "Google Ads signed out: Luke needs to sign in" });
  const list = await waiting(d);
  assert.deepEqual(list.map((x) => x.group), ["question", "question", "note", "note"]);
  /* inside the questions the decision is still first; inside the notes the sign-in rank is kept */
  assert.deepEqual(list.map((x) => x.id).slice(0, 2), [dec.id, rep.id]);
  assert.equal(list[2].kind, "signin");
  assert.equal(list[3].id, note.id);
});

test("no fan items: a comment question is not on the list, with or without the Instagram store", async () => {
  const d = memoryDesk();
  const ig = memStore();
  ig.m.set("key.json", JSON.stringify({ token: "IGAAnotarealkey" + "x".repeat(40), username: "ouraccount", route: "fb" }));
  ig.m.set("comments.json", JSON.stringify([{ id: "x", user: "made_up_fan", text: "what song is this?", post: "p1", postCaption: "Made-up post", link: "https://www.instagram.com/p/p1/", at: new Date(NOW - 3600000).toISOString() }]));
  const desk = await needsDesk(d, NOW, { ig, report: null });
  assert.equal("needsReply" in desk, false, "needsDesk no longer loads fan questions");
  desk.needsReply = [{ id: "x", text: "what song is this?" }];
  const count = needsCount(desk, TODAY, NOW);
  assert.equal(count.total, 0);
  assert.ok(!count.items.some((x) => x.kind === "fan" || /^fan:/.test(x.key)));
  assert.equal(JSON.stringify(count).includes("what song is this"), false);
  /* an old fan mark is refused, and nothing is sent */
  await assert.rejects(S.markNeedDone(d, NOW, R, { by: "Luke", key: "fan:x", to: "Steve", text: "Answered" }), /key must be/);
  assert.equal((await S.listMessages(d, NOW)).length, 0);
});

test("clear sends nothing: the ✕ on a red account records the mark only, and the account stays off for NEED_DONE_DAYS", async () => {
  const d = memoryDesk();
  const report = { accounts: [{ id: "instagram", label: "Instagram", state: "red" }] };
  const list = async (now) => needsCount(await needsDesk(d, now, { report }), S.spDay(now), now);
  const before = await list(NOW);
  assert.deepEqual(before.items.map((x) => x.key), ["a:instagram"]);
  assert.deepEqual([before.total, before.questions, before.notes], [1, 0, 1]);
  /* an account can only be cleared: there is nobody to answer */
  await assert.rejects(S.markNeedDone(d, NOW, R, { by: "Luke", key: "a:instagram", to: "Steve", text: "Looked at it" }), /key must be/);
  await assert.rejects(S.markNeedDone(d, NOW, R, { by: "Nova", key: "a:instagram", choice: "clear" }), /Only Luke/);
  const r = await S.markNeedDone(d, NOW, R, { by: "Luke", key: "a:instagram", choice: "clear", text: "Cleared" });
  assert.deepEqual(r, { ok: true, key: "a:instagram", done: true, cleared: true, message: null });
  assert.equal((await S.listMessages(d, NOW)).length, 0, "no message to any bot");
  const marks = (await d.get(S.NEED_DONE_KEY, { type: "json" })).marks;
  assert.equal(marks["a:instagram"].choice, "clear");
  assert.equal((await list(NOW + 60000)).total, 0);
  assert.equal((await list(NOW + (S.NEED_DONE_DAYS - 1) * 86400000)).total, 0);
  assert.equal((await list(NOW + (S.NEED_DONE_DAYS + 1) * 86400000)).total, 1, "still red after the days: it is said again");
  /* clear needs no text and no `to`, and works on a to-do's key too (the mark, still no message) */
  await S.setCard(d, NOW - 3600000, R, { bot: "Webmaster", needs: "Luke to give me Netlify Viewer access" });
  const acc = (await list(NOW)).items.find((x) => x.kind === "access");
  await S.markNeedDone(d, NOW, R, { by: "Luke", key: acc.key, choice: "clear" });
  assert.equal((await S.listMessages(d, NOW)).length, 0);
  assert.ok(!(await list(NOW + 60000)).items.some((x) => x.kind === "access"));
});

test("Done on a to-do still tells the bot (only clear is silent)", async () => {
  const d = memoryDesk();
  await S.setCard(d, NOW - 3600000, R, { bot: "Webmaster", needs: "Luke to give me Netlify Viewer access" });
  const acc = needsCount(await needsDesk(d, NOW, { report: null }), TODAY, NOW).items.find((x) => x.kind === "access");
  const r = await S.markNeedDone(d, NOW, R, { by: "Luke", key: acc.key, to: acc.to, text: "Done: you have Viewer access now." });
  assert.equal(r.message.to, "Webmaster");
  assert.equal((await S.listMessages(d, NOW)).filter((m) => m.from === "Luke").length, 1);
});

test("the route passes choice through with no `to` (POST /api/staff/need)", () => {
  const js = readFileSync(new URL("../netlify/functions/staff.mjs", import.meta.url), "utf8");
  const i = js.indexOf('path === "need"');
  assert.ok(i > 0);
  const block = js.slice(i, i + 500);
  assert.match(block, /S\.markNeedDone\(/);
  assert.match(block, /choice: a\.choice/);
  assert.match(block, /Only Luke/);
});

test("chase note clears itself: the bot's own done closes HQ's message, at once", async () => {
  const d = memoryDesk();
  await chasedNova(d);
  assert.equal((await waiting(d)).length, 1);
  const entry = (await d.get(`chase/${TODAY}.json`, { type: "json" }))["d:D-1"];
  assert.ok(entry.msg, "the day's entry keeps the message's id");
  assert.equal(entry.to, "Luke");
  /* another bot's done, or Nova's done on another duty, closes nothing */
  await S.postUpdate(d, at("12:20"), R, { bot: "Kevin", status: "done", message: "Logged the made-up numbers.", duty: "D-1" });
  await S.postUpdate(d, at("12:21"), R, { bot: "Nova", status: "done", message: "Read the made-up briefs.", duty: "D-5" });
  await S.postUpdate(d, at("12:22"), R, { bot: "Nova", status: "working", message: "Resetting the made-up duties.", duty: "D-1" });
  assert.equal((await waiting(d)).length, 1);
  await S.postUpdate(d, at("12:30"), R, { bot: "Nova", status: "done", message: "Reset the made-up duties.", duty: "D-1" });
  assert.deepEqual(await waiting(d), [], "the notification is gone");
  const m = (await S.listMessages(d, NOW)).find((x) => x.id === entry.msg);
  assert.deepEqual([m.resolved.by, m.resolved.note], ["HQ", "done by the bot"]);
  assert.equal(m.chase, "d:D-1");
  assert.equal(m.chaseBot, "Nova");
});

test("chase note clears itself: a done with no duty id counts for a bot with ONE duty, never for one with two", async () => {
  const one = memoryDesk();
  await chasedNova(one);
  await S.postUpdate(one, at("12:30"), R, { bot: "Nova", status: "done", message: "Reset the made-up duties." });
  assert.deepEqual(await waiting(one), []);
  const two = memoryDesk();
  await chasedNova(two, { more: [duty("Nova", "D-2", "Write the wrap-up", "21:00", false)] });
  await S.postUpdate(two, at("12:30"), R, { bot: "Nova", status: "done", message: "Did one of the made-up duties." });
  assert.equal((await waiting(two)).length, 1, "which duty is not known: the note stays");
});

test("chase note clears itself: the hourly pass closes it when the sheet says done, whatever the hour or the day", async () => {
  const d = memoryDesk();
  const hq = await chasedNova(d);
  const messages = async (now) => (await S.loadDesk(d, now)).messages;
  /* still late: nothing is closed; the sheet not read: nothing is closed */
  assert.deepEqual((await S.chaseLate(d, at("13:05"), R, { hq, messages: await messages(at("13:05")) })).cleared, []);
  assert.deepEqual((await S.chaseLate(d, at("13:06"), R, { messages: await messages(at("13:06")) })).cleared, []);
  /* blocked is still not done */
  const blocked = duties(duty("Nova", "D-1", "Reset the duties", "07:00", false, "blocked"));
  assert.deepEqual((await S.chaseLate(d, at("13:07"), R, { hq: blocked, messages: await messages(at("13:07")) })).cleared, []);
  /* done on the sheet, seen at 22:30 (outside the chasing hours) on the NEXT day */
  const next = Date.parse("2026-11-18T22:30:00-03:00");
  const done = duties(duty("Nova", "D-1", "Reset the duties", "07:00", false, "done"));
  const r = await S.chaseLate(d, next, R, { hq: done, messages: await messages(next) });
  assert.equal(r.cleared.length, 1);
  assert.deepEqual(r.nudged, []);
  assert.deepEqual(await waiting(d, next), []);
  /* and it is not closed twice */
  assert.deepEqual((await S.chaseLate(d, next + 60000, R, { hq: done, messages: await messages(next + 60000) })).cleared, []);
});

test("chase note clears itself: a release step done (or skipped) closes its message; Luke's ✕ still works before that", async () => {
  const d = memoryDesk();
  const step = (status, late) => [{ id: "papermoon", title: "Paper Moon", status: "scheduled", date: "2026-11-27", steps: [{ key: "page", label: "Song page live", owner: "Nova", due: "2026-11-14", status, late }] }];
  await S.chaseLate(d, at("10:05"), R, { releases: step("todo", true) });
  await S.chaseLate(d, at("12:10"), R, { releases: step("todo", true) });
  const x = (await waiting(d))[0];
  assert.equal(x.text, "Nova is late with a release step");
  assert.equal(x.group, "note");
  const m = (await S.listMessages(d, NOW)).find((y) => "m:" + y.id === x.key);
  assert.equal(m.chase, "s:papermoon:page");
  /* the hourly pass with the step done */
  const r = await S.chaseSettle(d, at("14:05"), { allReleases: step("done", false), messages: (await S.loadDesk(d, at("14:05"))).messages });
  assert.deepEqual(r, [m.id]);
  assert.deepEqual(await waiting(d), []);
  /* a cancelled release closes its chase too; a message Luke already cleared is left alone */
  const d2 = memoryDesk();
  await S.chaseLate(d2, at("10:05"), R, { releases: step("todo", true) });
  await S.chaseLate(d2, at("12:10"), R, { releases: step("todo", true) });
  const open = (await S.listMessages(d2, NOW)).find((y) => y.chase);
  await S.resolveMessage(d2, at("12:30"), R, { by: "Luke", id: open.id, note: "cleared" });
  assert.deepEqual(await waiting(d2), []);
  assert.deepEqual(await S.chaseSettle(d2, at("14:05"), { allReleases: step("done", false), messages: (await S.loadDesk(d2, at("14:05"))).messages }), []);
  assert.equal((await S.listMessages(d2, NOW)).find((y) => y.id === open.id).resolved.by, "Luke");
});

test("chase note clears itself: release_step done on a real release closes HQ's message for that step only", async () => {
  const d = memoryDesk();
  const FULL = { kind: "Self-release", wav: "https://example.com/m.wav", artwork: "https://example.com/c.jpg", language: "English", explicit: "No", genre: "Dance", writers: "Sample Writer: music and lyrics", copyright: "℗ 2026 Sample · © 2026 Sample" };
  const saved = await S.saveRelease(d, at("09:00"), R, { by: "Luke", title: "Paper Moon", date: "2026-12-20", pack: FULL });
  const rel = (await S.sendRelease(d, at("09:00"), R, { by: "Luke", id: saved.id })).release;
  /* the views the hourly job would pass, with the upload step (Drop's) and the page step (Webmaster's) late */
  const views = () => [{ id: rel.id, title: rel.title, status: "scheduled", date: rel.date, steps: rel.steps.map((s) => ({ ...s, late: s.key === "upload" || s.key === "page" })) }];
  await S.chaseLate(d, at("10:05"), R, { releases: views() });
  const r = await S.chaseLate(d, at("12:10"), R, { releases: views() });
  assert.equal(r.escalated.length, 2);
  const open = async () => (await S.listMessages(d, at("13:00"))).filter((m) => m.chase && !m.resolved).map((m) => m.chase).sort();
  assert.deepEqual(await open(), [`s:${rel.id}:page`, `s:${rel.id}:upload`]);
  /* working is not done */
  await S.setStep(d, at("12:20"), R, { by: "Drop", id: rel.id, step: "upload", status: "working", note: "" });
  assert.equal((await open()).length, 2);
  await S.setStep(d, at("12:30"), R, { by: "Drop", id: rel.id, step: "upload", status: "done", note: "", link: "https://example.com/upload" });
  assert.deepEqual(await open(), [`s:${rel.id}:page`], "only the step that was done");
  /* a skipped step is finished too */
  await S.setStep(d, at("12:40"), R, { by: "Nova", id: rel.id, step: "page", status: "skipped", note: "Not for this made-up release" });
  assert.deepEqual(await open(), []);
});

test("a chase to Nova about another bot closes the same way, and is never on Luke's list", async () => {
  const d = memoryDesk();
  const hq = duties(duty("Kevin", "D-7", "Log the made-up numbers", "09:00"));
  await S.chaseLate(d, at("10:05"), R, { hq });
  await S.chaseLate(d, at("12:10"), R, { hq });
  const toNova = (await S.listMessages(d, NOW)).find((m) => m.to === "Nova" && m.chase);
  assert.ok(toNova && !toNova.resolved);
  assert.deepEqual(await waiting(d), []);
  await S.postUpdate(d, at("12:40"), R, { bot: "Kevin", status: "done", message: "Logged the made-up numbers.", duty: "D-7" });
  assert.equal((await S.listMessages(d, NOW)).find((m) => m.id === toNova.id).resolved.by, "HQ");
});

test("the hourly job closes chases before the push sweep and hands it the desk's messages", () => {
  const js = readFileSync(new URL("../netlify/functions/pushhourly.mjs", import.meta.url), "utf8");
  assert.match(js, /messages: d\.messages/);
  assert.match(js, /allReleases: d\.releases/);
  assert.ok(js.indexOf("S.chaseLate(") < js.indexOf("await sweep("), "chasing first, then the sweep");
  assert.match(js, /loaded = null/);
});

test("board.needs counts: total = questions + notes, and the line says both", async () => {
  const d = memoryDesk();
  await chasedNova(d);
  await S.sendMessage(d, NOW - 3000, R, { from: "Drop", to: "Luke", needs: "decision", options: ["Yes", "No"], text: "Send the made-up follow-up?" });
  await S.sendMessage(d, NOW - 2000, R, { from: "Atlas", to: "Luke", needs: "reply", text: "Which made-up playlist first?" });
  await S.sendMessage(d, NOW - 1000, R, { from: "Verse", to: "Luke", needs: "action", text: "Please check the made-up lyric sheet." });
  const report = { accounts: [{ id: "tiktok", label: "TikTok", state: "red" }] };
  const n = needsCount(await needsDesk(d, NOW, { report }), TODAY, NOW);
  assert.deepEqual([n.total, n.questions, n.notes], [5, 2, 3]);
  assert.equal(n.total, n.questions + n.notes);
  assert.equal(n.line, "2 questions · 3 notifications");
  /* 30 Nov 2026 (clears sync): "cleared" joined the answer on purpose: the page's own alerts Luke cleared on any
     device ({ "x:<key>": print }, tests/hq-clear-sync.test.mjs). It is in no count. */
  assert.deepEqual(Object.keys(n), ["total", "questions", "notes", "line", "byKind", "cleared", "items"]);
  assert.deepEqual(n.cleared, {});
  assert.deepEqual(n.items.map((x) => x.group), ["question", "question", "note", "note", "note"]);
  for (const x of n.items) {
    assert.equal(x.type === "note", x.group === "note", x.key);
    if (x.group === "note") { assert.equal(typeof x.done, "boolean"); assert.equal(typeof x.reply, "boolean"); }
  }
  /* the words */
  assert.equal(needLine(1, 1), "1 question · 1 notification");
  assert.equal(needLine(2, 0), "2 questions · 0 notifications");
  assert.equal(needLine(0, 0), "You're all caught up");
  assert.equal(S.needWords(1, 0), "1 question");
  assert.equal(S.needWords(0, 3), "3 notifications");
  assert.equal(S.needWords(0, 0), "");
  /* nothing waiting */
  const empty = needsCount({ messages: [] }, TODAY, NOW);
  assert.deepEqual([empty.total, empty.questions, empty.notes, empty.line], [0, 0, 0, "You're all caught up"]);
  /* the sample shows both groups, so the page can be looked at with made-up data */
  const sample = needsCount(await sampleNeedsDesk(NOW), TODAY, NOW);
  assert.ok(sample.questions > 0 && sample.notes > 0, JSON.stringify([sample.questions, sample.notes]));
  assert.equal(sample.total, sample.questions + sample.notes);
  assert.ok(sample.items.some((x) => x.group === "note" && x.done && x.reply), "a to-do note (Done + Reply)");
  assert.ok(sample.items.some((x) => x.group === "note" && !x.done && !x.reply), "an information note (✕ only)");
});

test("the readers say it the same way: push, /api/hq/push/waiting, needs_you, my_day and the short briefing", async () => {
  const d = memoryDesk();
  await chasedNova(d);
  const dec = (await S.sendMessage(d, NOW - 3000, R, { from: "Drop", to: "Luke", needs: "decision", options: ["Yes", "No"], text: "Send the made-up follow-up for the fee of 99 made-up coins?" })).message;
  await S.sendMessage(d, NOW - 1000, R, { from: "Verse", to: "Luke", needs: "action", text: "Please check the made-up lyric sheet." });
  /* push: three new at once say how many of each, and never a message's own words */
  const tok = "ab".repeat(32);
  const calls = [];
  const send = async (dev, payload, o) => { calls.push({ payload, silent: o.silent }); return { status: 200 }; };
  await d.setJSON("push/key.json", { keyB64: (await import("node:crypto")).generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"), keyId: "ABCDE12345", teamId: "TEAM123456" });
  await P.registerDevice(d, NOW, { token: tok, platform: "ios", env: "sandbox", app: "com.badscandal.hq", tz: "America/Sao_Paulo" });
  const r = await P.sweep(d, NOW, { desk: () => needsDesk(d, NOW, { report: null }), env: () => "", send });
  assert.equal(r.newKeys.length, 3);
  assert.equal(calls[0].payload.aps.alert.body, "New: 1 question · 2 notifications");
  assert.equal(calls[0].payload.aps.badge, 3);
  assert.equal(JSON.stringify(calls).includes("99"), false);
  assert.equal(JSON.stringify(calls).includes("lyric sheet"), false);
  /* one new note alone says who is late and with what kind of work */
  const d1 = memoryDesk();
  await d1.setJSON("push/key.json", await d.get("push/key.json", { type: "json" }));
  await P.registerDevice(d1, NOW, { token: tok, platform: "ios", env: "sandbox", app: "com.badscandal.hq", tz: "America/Sao_Paulo" });
  await chasedNova(d1);
  const c1 = [];
  await P.sweep(d1, NOW, { desk: () => needsDesk(d1, NOW, { report: null }), env: () => "", send: async (dev, payload) => { c1.push(payload); return { status: 200 }; } });
  assert.equal(c1[0].aps.alert.body, "Nova is late with a duty");
  /* the apps' own list */
  const res = await pushApi(new Request("https://badscandal.com/api/hq/push/waiting"), { store: () => d, env: () => "", now: NOW });
  const w = await res.json();
  assert.deepEqual([w.count, w.questions, w.notes, w.line], [3, 1, 2, "1 question · 2 notifications"]);
  assert.deepEqual(w.items.map((x) => x.group), ["question", "note", "note"]);
  assert.deepEqual(Object.keys(w.items[0]), ["key", "kind", "group", "id", "text", "href"]);
  /* needs_you: the same numbers, each row with its group */
  const ny = await call(d, "needs_you", { bot: "Nova" });
  assert.deepEqual([ny.total, ny.questions, ny.notifications, ny.line], [3, 1, 2, "1 question · 2 notifications"]);
  assert.deepEqual(ny.waiting.map((x) => x.group), ["question", "note", "note"]);
  assert.deepEqual(ny.waiting.map((x) => x.card), ["decision", "note", "note"]);
  assert.match(ny.note, /questions \+ notifications/);
  const chaseRow = ny.waiting.find((x) => x.from === "HQ");
  assert.equal(chaseRow.group, "note");
  assert.equal("done_button" in chaseRow, false);
  /* my_day shows the bots the same rows */
  const md = await call(d, "my_day", { bot: "Drop" });
  assert.deepEqual(md.waiting_on_luke.map((x) => x.group), ["question", "note", "note"]);
  /* the short briefing: the chase is a notification, never one of the decisions */
  const sb = await call(d, "luke_short_briefing", { bot: "Alfred" });
  assert.equal(sb.needs_you, 3);
  assert.equal(sb.needs_you_line, "1 question · 2 notifications");
  assert.equal(sb.questions, 1);
  assert.equal(sb.decisions.length, 1);
  assert.match(sb.decisions[0], /^Drop: /);
  assert.ok(!sb.decisions.some((x) => /still hasn't done|lyric sheet/.test(x)));
  assert.deepEqual(sb.notifications, ["Nova still hasn't done \"Reset the duties\" (due 07:00)", "Please check the made-up lyric sheet."]);
  /* luke_briefing keeps its shape (rule 6) and is still the same ONE list, in the same order */
  const lb = await call(d, "luke_briefing", { bot: "Alfred" });
  assert.deepEqual(lb.decisions_waiting_on_luke.map((x) => x.id), ny.waiting.map((x) => x.id));
  assert.equal(lb.decisions_waiting_on_luke[0].id, dec.id);
  assert.equal("group" in lb.decisions_waiting_on_luke[0], false);
});

test("connector 1.24.0: no fans in the instagram tool, log_growth, read_growth, the guide or any description", async () => {
  assert.equal(SERVER.version, "1.32.0"); /* 11 Dec 2026: the YouTube push goes out as soon as both apps are up, 10 minutes apart */ /* 10 Dec 2026: HQ pushes Laura each video (Desk push kind upload) */ /* 9 Dec 2026: log_youtube_stats */ /* 8 Dec 2026: youtube_health, schedule_note, upload_take gone */ /* 5 Dec 2026 (style banks): posting_check and post_seen moved it from 1.25.0 */ /* 29 Nov 2026 (Songs): mark_released and the released state moved it from 1.24.0 */
  const d = memoryDesk();
  const ig = memStore();
  ig.m.set("key.json", JSON.stringify({ token: "IGAAnotarealkey" + "x".repeat(40), username: "ouraccount", route: "fb" }));
  ig.m.set("comments.json", JSON.stringify([
    { id: "q1", user: "made_up_fan", text: "where can I listen", post: "p1", postCaption: "Made-up post p1", link: "https://www.instagram.com/p/p1/", at: new Date(NOW - 3600000).toISOString() },
    { id: "q2", user: "made_up_fan", text: "this too", post: "p2", postCaption: "Made-up post p2", link: "https://www.instagram.com/p/p2/", at: new Date(NOW - 7200000).toISOString() }]));
  const res = await call(d, "instagram", { bot: "Kevin" }, { ig: () => ig });
  for (const k of ["needs_reply", "needs_reply_note", "fan_inbox"]) assert.equal(k in res, false, k);
  assert.equal(JSON.stringify(res).includes("repeat_fans"), false);
  /* kept: the comments it read, the ranking, our own accounts */
  assert.equal(res.new_comments.length, 2);
  assert.ok(res.ranking && Array.isArray(res.ranking.best));
  assert.ok(Array.isArray(res.our_accounts));
  /* 29 Nov 2026: the Instagram connect box moves to the Profiles tab, so the words name it there (was "Ads › Instagram") */
  assert.match((await call(memoryDesk(), "instagram", { bot: "Kevin" }, { ig: () => memStore() })).how, /Profiles › Instagram/);
  /* the view the page gets has no fan side either, and the old helpers are gone */
  const view = await IG.igView(ig, NOW);
  for (const k of ["needsReply", "fanInbox"]) assert.equal(k in view, false, k);
  for (const k of ["needsReply", "fanInbox"]) assert.equal(k in IG.sampleView(NOW), false, "sample " + k);
  for (const k of ["needsReply", "fanInbox", "askKind"]) assert.equal(typeof IG[k], "undefined", k);
  assert.equal(view.comments.length, 2);
  /* log_growth: not in the schema; a bot that still sends it has it ignored, the numbers are saved */
  const lg = tool("log_growth");
  assert.equal("fan_signals" in lg.inputSchema.properties, false);
  const saved = await call(d, "log_growth", { bot: "Kevin", platform: "TikTok", date: TODAY, followers: 1200, fan_signals: [{ handle: "@made_up_fan", quote: "love this" }] });
  assert.equal(saved.saved, true);
  await assert.rejects(call(d, "log_growth", { bot: "Kevin", platform: "TikTok", date: TODAY, fan_signals: [{ handle: "@made_up_fan", quote: "love this" }] }), /no numbers/i);
  /* an old row's field is ignored: read_growth and the team's readers never hand it over */
  await d.setJSON(`grow/${TODAY.slice(0, 7)}.json`, [{ id: "g1", key: "g:youtube", kind: "growth", platform: "YouTube", date: TODAY, followers: 300, by: "Laura", fan_signals: [{ platform: "YouTube", handle: "@made_up_fan", quote: "old row" }] }]);
  const rg = await call(d, "read_growth", { bot: "Laura", platform: "YouTube" });
  assert.equal(rg.rows.length, 1);
  assert.equal(JSON.stringify(rg).includes("fan_signals"), false);
  assert.equal(JSON.stringify(await S.listGrowth(d, NOW, 2)).includes("made_up_fan"), false);
  /* no description, instruction or guide line still talks about the fan side */
  const FAN = /fan[ _](inbox|signals|questions)|needs_reply|fans' (list|questions)/i;
  for (const t of TOOLS) assert.doesNotMatch(JSON.stringify(t), FAN, t.name);
  assert.doesNotMatch(INSTRUCTIONS, FAN);
  const guide = await call(d, "read_guide", { bot: "Kevin" });
  assert.doesNotMatch(guide, FAN);
  assert.match(guide, /CURRENT FANS RULE/);
  assert.match(guide, /fans are no longer on HQ/);
  assert.match(guide, /Never reply to, like, hide or delete a comment/);
  /* the comment rule did not go with the fans */
  assert.match(tool("instagram").description, /Never reply, like, hide or delete a comment/);
  assert.match(INSTRUCTIONS, /Never reply, like, hide or delete a comment/);
  /* the roster no longer asks Kevin and Laura for fan signals */
  for (const b of R) assert.doesNotMatch(JSON.stringify(b), /fan signals|Fans tab/i, b.name);
});
