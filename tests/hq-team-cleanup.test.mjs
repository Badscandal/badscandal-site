/* HQ clean-up after Money and Rights came off (25 Nov 2026). Ledger and Sheet are off HQ, no money words in duty
   and card text, no money ask on Needs you, and Luke's call on the month's cap (keep running past the stop line).
   Made-up names, songs and amounts only. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import * as S from "../netlify/lib/staff.mjs";
import * as O from "../netlify/lib/offhq.mjs";
import * as C from "../netlify/lib/action-cards.mjs";
import { memoryDesk, sampleBoard } from "../netlify/lib/staff-sample.mjs";
import { needsDesk } from "../netlify/lib/needs.mjs";
import { callTool, TOOLS } from "../netlify/lib/staff-tools.mjs";
import { dutiesReport, hqModel } from "../netlify/lib/hq.mjs";
import { sampleSheets } from "../netlify/lib/hq-sample.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "correct horse", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 });

const NOW = Date.parse("2026-11-25T15:00:00Z");
const TODAY = S.spDay(NOW);
const R = S.DEFAULT_ROSTER;
const L = await import("../js/hq-lib.js").then(() => globalThis.HQLib);
const tool = (n) => TOOLS.find((t) => t.name === n);
const call = (d, name, args, hq) => callTool(tool(name), args, { store: d, now: NOW, role: "bot", hq: hq || (async () => null) });

/* ---------- 1. Ledger and Sheet off the Team page ---------- */
test("Ledger and Sheet are off HQ by default; the seed can say otherwise", async () => {
  assert.deepEqual(R.filter((b) => b.offHq).map((b) => b.name), ["Ledger", "Sheet"]);
  assert.equal(O.isOffHq({ name: "Ledger" }), true, "a seed without the flag: the default");
  assert.equal(O.isOffHq({ name: "Ledger", offHq: false }), false, "the seed brings it back");
  assert.equal(O.isOffHq({ name: "Forge", offHq: true }), true);
  const d = memoryDesk();
  await d.setJSON("roster.json", R.map((b) => { const { offHq, ...rest } = b; return rest; }));
  const roster = await S.getRoster(d);
  assert.deepEqual(roster.filter((b) => b.offHq).map((b) => b.name), ["Ledger", "Sheet"]);
});

test("an off-HQ bot is never on Team, quiet, late, counted or in Search; its my_day still answers", async () => {
  const b = sampleBoard(NOW);
  assert.equal(b.staff.some((w) => w.name === "Ledger" || w.name === "Sheet"), false);
  assert.deepEqual(b.offHq, ["Ledger", "Sheet"]);
  assert.equal(b.names.includes("Ledger"), false, "not in the To list either");
  const views = b.staff.map((w) => L.workerView(w, null, b.today));
  const g = L.teamGroups(views);
  assert.equal([...g.stuck, ...g.quiet, ...g.onTrack].some((w) => w.name === "Ledger"), false);
  assert.equal(L.cmdIndex({ board: b }).some((x) => x.kind === "bot" && /Ledger|Sheet/.test(x.label)), false);
  assert.equal(L.offHqLine(b.offHq), "Ledger and Sheet work outside HQ now (money → badscandal books, they report to Alfred).");
  /* the sheet's duty rows for them are not HQ's: no duty, no count, no late */
  const sheets = sampleSheets(TODAY, NOW);
  sheets.Tasks = [...sheets.Tasks, ["D-ledger-1", "Ledger", "Log yesterday's payments", TODAY + " 07:30", "todo", "", ""], ["T-99", "Sheet", "Fix the made-up sheet", "", "blocked", "Waiting on Luke", ""]];
  const m = hqModel(sheets, TODAY, {}, null, "15:00", { offHq: O.offHqNames(R) });
  assert.equal(m.team.duties.byOwner.some((o) => o.owner === "Ledger"), false);
  assert.equal((m.team.tasks || []).some((t) => t.owner === "Sheet"), false);
  /* the 21:00 chase never names them */
  const d = memoryDesk();
  const hq = { team: { duties: { byOwner: [{ owner: "Ledger", items: [{ id: "D-ledger-1", owner: "Ledger", task: "Log payments", due: "07:30", status: "todo", late: true }] }] } } };
  const chased = await S.chaseLate(d, Date.parse("2026-11-25T14:00:00Z"), await S.getRoster(d), { hq });
  assert.deepEqual(chased.nudged, []);
  /* the site's check */
  const desk = await S.loadDesk(d, NOW);
  const rep = S.checkReport({ desk, hq: null, hqState: null, now: NOW });
  assert.doesNotMatch(JSON.stringify(rep), /Ledger|Sheet/);
  /* my_day still answers, with the pointer to badscandal books and Alfred */
  const md = await call(d, "my_day", { bot: "Ledger" });
  assert.match(md.money_stopped, /badscandal books/);
  assert.match(md.money_stopped, /Alfred/);
});

/* ---------- 2. No money text in duty and card wording ---------- */
test("duty and card text lose their money clauses; Alfred's card has no income line", () => {
  const alfred = R.find((b) => b.name === "Alfred");
  assert.doesNotMatch(JSON.stringify(alfred), /income/i);
  assert.match(alfred.schedule[0].what, /total ad spend this month and yesterday per platform, what needs Luke today, who didn't log yesterday, the next release/);
  const du = dutiesReport([
    { id: "D-alfred-1", owner: "Alfred", task: "Send Luke the 10:00 message: ad spend vs the cap, income received this month per currency, Needs you, next release.", deadline: TODAY + " 10:00", status: "todo" },
    { id: "D-laura-2", owner: "Laura", task: "Check Content ID claims on every video and log them", deadline: TODAY + " 09:10", status: "todo" },
    { id: "D-laura-1", owner: "Laura", task: "Log YouTube subscribers. Check Content ID claims.", deadline: TODAY + " 09:10", status: "todo" },
  ], TODAY);
  const tasks = du.byOwner.flatMap((o) => o.items.map((x) => x.task));
  assert.ok(tasks.includes("Send Luke the 10:00 message: ad spend, Needs you, next release."));
  assert.ok(tasks.includes("Log YouTube subscribers."));
  assert.equal(tasks.some((t) => /claim|income/i.test(t)), false);
  assert.equal(du.total, 2, "a duty only about claims is not shown");
  assert.equal(S.freshDuty("Daily growth, best post, Revolut check, fan signals"), "Daily growth, best post, fan signals");
  assert.equal(O.dropMoneyText("Where every release is at (no royalties: that is Ledger's)"), "Where every release is at");
  assert.equal(O.dropMoneyText("Ad spend vs the USD 1,000 cap"), "Ad spend vs the USD 1,000 cap", "ad spend is not money");
});

test("a seeded card that still talks about income shows without it on Team", () => {
  const roster = R.map((b) => (b.name === "Alfred" ? { ...b, schedule: [{ time: "10:00", what: "The daily message: ad spend vs cap, income received this month per currency, what needs Luke" }] } : b));
  const w = S.workers(roster, { hq: null, updates: [], messages: [], cards: {}, seen: {}, today: TODAY, nowHM: "15:00", now: NOW }).find((x) => x.name === "Alfred");
  assert.equal(w.schedule[0].what, "The daily message: ad spend, what needs Luke");
});

/* ---------- 3. Needs you never shows a money task ---------- */
test("a money task from Nova or Ledger is not counted or alerted; an ad-spend card still is", async () => {
  const d = memoryDesk();
  await S.sendMessage(d, NOW - 60000, R, { from: "Nova", to: "Luke", needs: "action", text: "blocked: waiting for Luke (a task: Made-up Label EUR 12.34, no proof of arrival)" });
  await C.saveCard(d, NOW, R, { by: "Ledger", kind: "payment", text: "Confirm the made-up statement.", dedupe_key: "l-1", action: "confirm it" });
  await C.saveCard(d, NOW, R, { by: "Forge", kind: "ads", text: "Ad spend is at USD 912 this month. Pause the made-up campaign?", dedupe_key: "f-1", action: "pause it" });
  const desk = { ...(await needsDesk(d, NOW, {})), lukeTasks: [
    { id: "T-90", owner: "Nova", task: "Made-up payout", status: "blocked", blocker: "Waiting for Luke: Made-up Label EUR 12.34, no proof of arrival" },
    { id: "T-91", owner: "Ledger", task: "Made-up task", status: "blocked", blocker: "Waiting on Luke to answer the made-up question" },
  ] };
  const n = C.needsCount(desk, TODAY, NOW);
  assert.equal(n.total, n.items.length);
  assert.equal(n.items.length, 1, JSON.stringify(n.items.map((x) => x.text)));
  assert.equal(n.items[0].from, "Forge");
  assert.equal(S.offNeeds("Ledger", "anything", O.offHqNames(R)), true);
  assert.equal(S.offNeeds("Forge", "Meta ad spend USD 912", O.offHqNames(R)), false);
});

/* ---------- 4. No ad cap (22 Dec 2026, Luke: "recode the hq to not have any ad cap just report the total amount
   i've spent"). It was Luke's call on the month's cap. ---------- */
test("a large month raises nothing: no alert, no card, no limit in the briefing or the site's check", async () => {
  const cap = { month: "2026-11", currency: "USD", spent: 6200, perDay: 200, estimated: false, notRead: [] };
  const sheet = { money: { cap }, releases: [], songs: [] };
  const att = L.attention({ sheet, ov: null, board: null });
  assert.deepEqual(att, []);
  assert.ok(L.briefing({ sheet, ov: null, attention: att }).includes("Ad spend this month: USD 6,200."));
  const d = memoryDesk();
  const rep = JSON.stringify(S.checkReport({ desk: await S.loadDesk(d, NOW), hq: { money: { cap }, team: null }, hqState: { readAt: new Date(NOW).toISOString() }, now: NOW }));
  assert.match(rep, /Ad spend this month: USD 6200\.00/);
  assert.doesNotMatch(rep, /of 1000|750|900|every ad must be off/);
  const jobs = await import("../netlify/lib/hq-jobs.mjs");
  assert.equal(jobs.runCapCheck, undefined, "the job that carded Luke at 900 is gone");
  assert.equal(S.setCapOverride, undefined);
});

test("the bots are told there is no cap, over any older rule", async () => {
  const d = memoryDesk();
  const cap = { month: "2026-11", currency: "USD", spent: 6200, estimated: false, notRead: [] };
  const hq = async () => ({ money: { cap, rows: [] }, team: { duties: { byOwner: [], total: 0 }, tasks: [] }, releases: [], songs: [] });
  for (const bot of ["Forge", "Nova", "Alfred"]) assert.match((await call(d, "my_day", { bot }, hq)).ad_cap, /no ad cap.*Never pause or switch off an ad because of the month's total/, bot);
  assert.equal((await call(d, "my_day", { bot: "Steve" }, hq)).ad_cap, undefined);
  assert.match(JSON.stringify(await call(d, "read_guide", { bot: "Forge" }, hq)), /CURRENT AD SPEND RULE/);
  const brief = await call(d, "luke_briefing", { bot: "Alfred" }, hq);
  assert.deepEqual(brief.ad_spend, { month: "2026-11", spent: "USD 6200.00", cap: "none", left: "no cap", status: "report only", estimated: false }, "luke_briefing keeps its shape");
  assert.match((await call(d, "luke_short_briefing", { bot: "Alfred" }, hq)).ad_spend, /^2026-11: USD 6200\.00 spent$/);
});

test("old cap wording leaves duties and cards; everything else in the line stays", () => {
  const t = O.dropCapText;
  assert.equal(t("Check the monthly ad cap"), "");
  assert.equal(t("Alert at USD 750, at USD 900 and above USD 1,000 of ad spend"), "");
  assert.equal(t("Month to date + planned budgets must stay under the cap"), "");
  assert.equal(t("Check month-to-date spend against the USD 1,000 cap (flag at 750, off at 900) and report on the desk"), "Check month-to-date spend and report on the desk");
  assert.equal(t("09:00 standup; 09:45 cap check (ping Alfred at USD 750/900); 12:00 chase"), "09:00 standup; 12:00 chase");
  assert.equal(t("Posts with at least 1,000 views"), "Posts with at least 1,000 views");
  const roster = R.map((b) => (b.name === "Forge" ? { ...b, schedule: [{ time: "09:30", what: "Log spend" }, { time: "at USD 900", what: "Switch every ad off (never delete) and confirm" }] } : b));
  const w = S.workers(roster, { hq: null, updates: [], messages: [], cards: {}, seen: {}, today: TODAY, nowHM: "15:00", now: NOW }).find((x) => x.name === "Forge");
  assert.deepEqual(w.schedule.map((x) => x.what), ["Log spend"]);
});

/* ---------- 5. Small leftovers ---------- */
test("a done step drops its old waiting note; no Rights, Money or Disputes tab", () => {
  assert.equal(L.staleDoneNote({ status: "done", note: "One unpublished made-up draft is left In draft, waiting on Luke's answer about it" }), true);
  assert.equal(L.staleDoneNote({ status: "working", note: "waiting on Luke's answer" }), false, "not done: the note stands");
  assert.equal(L.staleDoneNote({ status: "done", note: "Live on Meta" }), false);
  const page = fs.readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.equal(/data-tab="(rights|money|disputes)"/.test(page), false);
});
