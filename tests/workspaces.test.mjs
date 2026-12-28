// 19 Dec 2026: Only the current views are mounted. Keep saved Content and Farm keys, account records and server tools.
/* HQ workspaces (18 Nov 2026). Farm and Label never mix into the BADSCANDAL numbers.
   Label covers get a licence step, owner_bot Licence, before upload. Official releases do not.
   Made-up names and amounts only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import * as S from "../netlify/lib/staff.mjs";
import * as C from "../netlify/lib/action-cards.mjs";
import * as W from "../netlify/lib/workspaces.mjs";
import { TOOLS, callTool, toolsFor } from "../netlify/lib/staff-tools.mjs";

const NOW = Date.parse("2026-11-18T15:00:00Z");
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const tool = (name) => TOOLS.find((t) => t.name === name);
const call = (d, name, args) => callTool(tool(name), args, { store: d, now: NOW, role: "bot", hq: async () => null });
const rejects = (p, re) => assert.rejects(p, (e) => re.test(e.message));

const LICENCE = {
  esl_order_number: "ESL-100",
  licence_pdf_url: "https://example.com/licence.pdf",
  drive_folder_url: "https://example.com/drive/northwind",
  original_title: "Original Northwind",
  original_writers: "A Writer",
  original_publisher: "Northwind Publishing",
};

test("the switch and Farm note stay, old Label and decisions are absent", () => {
  const html = read("hq.html");
  assert.match(html, /data-ws="badscandal"/);
  /* 28 Dec 2026: the Content tab (key "farm") is deleted; a saved "farm" still opens Farm (js/hq-workspaces.js) */
  assert.doesNotMatch(html, /data-ws="farm"/);
  /* 8 Dec 2026: intended, Luke: "remove label from the top of the app fully, store it for now". The switch reads
     BADSCANDAL · Content · Accounts; Label's code stays, behind LABEL_ON in js/hq-workspaces.js */
  assert.doesNotMatch(html, /data-ws="label"/);
  assert.match(read("js/hq-workspaces.js"), /key==="label"/);
  /* 8 Dec 2026 (Content · Accounts): intended, Luke: "the social farm should be content ... accounts". The switch reads
     BADSCANDAL · Content · Accounts (Label hidden 8 Dec); Content keeps the key "farm" (a saved choice still opens it) */
  /* 26 Dec 2026 (HQ is Farm only): the Content tab was hidden. 28 Dec 2026: it is deleted */
  assert.doesNotMatch(html, />Content</);
  /* 18 Dec 2026: intended, the accounts half is called Farm on the switch (its name since 15 Dec, #251) */
  assert.match(html, /data-ws="accounts">Farm</);
  assert.doesNotMatch(html, />Social Farm</);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, the note moved from the top of the Farm to the foot of Pages */
  /* 6 Dec 2026 (Pages round): intended, "Social Farm pages" (one list of pages now). 8 Dec 2026: "These accounts" */
  assert.match(read("js/hq-edits.js"), /These accounts are kept separate from the official BADSCANDAL accounts and ad accounts\./);
  const js=read("js/hq-workspaces.js");
  assert.doesNotMatch(js,/Add genre|data-wschoice|class="dhead"|postJSON/);
  assert.match(js,/workspace\?ws=farm&view=accounts/);
  assert.match(js,/overview\?"\+query/);
  assert.match(html,/data-hq-mode="ads-content-farm"/);
  /* 24 Nov 2026, Luke: money removed from HQ: the eleven income tools went, 55 -> 44 */ 
  /* 29 Nov 2026 (Songs): + mark_released, 43 -> 44 */
  assert.equal(TOOLS.length, 55 /* 9 Dec 2026: + log_youtube_stats, 54 -> 55 */ /* 8 Dec 2026 (YouTube follows the farm): + youtube_health, schedule_note, - upload_take, 53 -> 54 */ /* 8 Dec 2026 (Accounts v3): + post_complete, 52 -> 53 */, "5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46. 24 Nov 2026: read_claims and the money tools gone; content_ideas (Spark) + licence_queue, plus account_health, needs_you, song_pl (18 Nov 2026 night test) + profile_jobs, profile_master, profile_rework, profile_uploaded (PR #87)");
  const step = tool("release_step");
  assert.ok(step.inputSchema.properties.step.enum.includes("licence"));
  assert.ok(step.inputSchema.properties.step.enum.includes("upload"));
  assert.ok(step.inputSchema.properties.step.enum.includes("pack"));
  assert.deepEqual(toolsFor("Licence", S.DEFAULT_ROSTER).map((t) => t.name), ["my_day", "post_update", "send_message", "set_my_card", "releases", "release_step", "licence_queue"]);
});

test("official releases keep their steps and have no licence step", async () => {
  const d = memoryDesk();
  assert.deepEqual(S.scheduleSteps("2026-12-18", "2026-11-18").steps.map((s) => s.key), S.RELEASE_STEPS.map((s) => s.key));
  assert.equal(S.RELEASE_STEPS.some((s) => s.key === "licence"), false);
  await rejects(S.setStep(d, NOW, S.DEFAULT_ROSTER, { by: "Nova", song: "Keep", step: "licence", status: "done" }), /Badscandal releases have no licence step/);
  await d.setJSON("releases.json", [{ id: "keep", title: "Keep", status: "scheduled" }, { id: "lab", title: "Lab", workspace: "label", status: "scheduled" }]);
  assert.deepEqual((await S.listReleases(d)).map((r) => r.id), ["keep"]);
});

test("Label starts with UK garage, one alias and a playlist placeholder", async () => {
  /* 24 Nov 2026, Luke: money removed from HQ: the Label ROI (it needed payouts) is gone */
  const d = memoryDesk();
  const v = await W.view(d, NOW, "label");
  assert.deepEqual(v.genres.map((g) => g.name), ["UK garage"]);
  assert.equal(v.genres[0].aliases.length, 1);
  assert.equal(v.genres[0].aliases[0].main, true);
  assert.equal(v.genres[0].playlist.name, "");
  assert.equal(v.genres[0].playlist.url, "");
  assert.equal(v.genres[0].playlist.owner_bot, "");
  assert.equal(v.genres[0].playlist.status, "not set up");
  assert.equal(v.genres[0].stats.roi, undefined);
  await W.addGenre(d, NOW, { by: "Luke", name: "Drum and bass" });
  const v2 = await W.view(d, NOW, "label");
  assert.deepEqual(v2.genres.map((g) => g.name), ["UK garage", "Drum and bass"]);
  assert.equal(v2.genres[1].playlist.status, "not set up");
  assert.equal(v2.genres[1].playlist.owner_bot, "");
  await W.addAlias(d, NOW, { by: "Luke", genre: "UK garage", name: "Second Alias" });
  const uk = (await W.view(d, NOW, "label")).genres[0];
  assert.equal(uk.aliases.length, 2);
  assert.equal(uk.aliases.filter((a) => a.main).length, 1);
  await rejects(W.createRelease(d, NOW, { by: "Luke", title: "An Original", date: "2026-12-18", kind: "original" }), /covers only/);
});

test("licence is before upload, only Licence or Nova can mark it, and upload stays blocked", async () => {
  const d = memoryDesk();
  const made = await W.createRelease(d, NOW, { by: "Luke", title: "Northwind Cover", date: "2026-12-18" });
  assert.equal((await S.listReleases(d)).length, 0, "a Label cover is not a BADSCANDAL release");
  let card = (await W.view(d, NOW, "label")).genres[0].releases[0];
  assert.deepEqual(card.steps.map((s) => s.key), ["pack", "licence", "upload", "pitch"]);
  assert.ok(card.steps.findIndex((s) => s.key === "licence") < card.steps.findIndex((s) => s.key === "upload"));
  assert.equal(card.steps[0].owner_bot, "Nova");
  assert.equal(card.steps[1].owner_bot, "Licence");
  assert.equal(card.steps[1].status, "todo");
  assert.equal(card.steps[1].shown, "waiting on licence");
  assert.equal(card.steps[1].proof_link, "");
  assert.equal(card.steps[2].status, "blocked");
  assert.match(card.steps[2].note, /Blocked until the licence is licensed/);
  for (const key of W.LICENCE_FIELDS) assert.ok(key in card.licence, key);
  await rejects(W.markLabelStep(d, NOW, { by: "Steve", song: made.id, step: "licence", status: "paid" }), /Only the Licence bot or Nova/);
  await rejects(W.markLabelStep(d, NOW, { by: "Luke", song: made.id, step: "licence", status: "paid" }), /Only the Licence bot or Nova/);
  await rejects(W.markLabelStep(d, NOW, { by: "Drop", song: made.id, step: "licence", status: "paid" }), /Only the Licence bot or Nova/);
  await rejects(W.markLabelStep(d, NOW, { by: "Licence", song: made.id, step: "licence", status: "paid", amount: 12.4 }), /does not take or send payment/);
  card = (await W.view(d, NOW, "label")).genres[0].releases[0];
  assert.equal(card.licence.status, "todo", "a refused payment does not change the step");
  await rejects(W.markLabelStep(d, NOW, { by: "Licence", song: made.id, step: "licence", status: "flagged" }), /flag_reason/);
  await rejects(W.markLabelStep(d, NOW, { by: "Licence", song: made.id, step: "licence", status: "licensed" }), /Still missing/);
  await rejects(W.markLabelStep(d, NOW, { by: "Drop", workspace: "label", song: made.title, step: "upload", status: "done" }), /upload is blocked/);
  const ordered = await call(d, "release_step", { bot: "Licence", workspace: "label", song: made.title, step: "licence", status: "ordered_waiting_luke", ...LICENCE });
  assert.equal(ordered.status, "ordered_waiting_luke");
  assert.equal(ordered.owner_bot, "Licence");
  assert.equal(ordered.upload, "blocked");
  const paid = await W.markLabelStep(d, NOW, { by: "Nova", song: made.id, step: "licence", status: "paid" });
  assert.equal(paid.licence.status, "paid");
  assert.equal(paid.steps.find((s) => s.key === "upload").status, "blocked");
  await W.markLabelStep(d, NOW, { by: "Luke", song: made.id, step: "pack", status: "done" });
  await W.recordLicenceYes(d, NOW, { by: "Luke", song: made.id, words: "Yes, licence Northwind Cover." });
  const licensed = await call(d, "release_step", { bot: "Licence", workspace: "label", song: "Northwind Cover", step: "licence", status: "licensed", ...LICENCE });
  assert.equal(licensed.status, "licensed");
  assert.equal(licensed.upload, "open");
  assert.match(licensed.payment, /did not take or send any payment/);
  card = (await W.view(d, NOW, "label")).genres[0].releases[0];
  assert.equal(card.steps[1].status, "licensed");
  assert.equal(card.steps[1].shown, "licensed");
  assert.equal(card.steps[1].proof_link, LICENCE.licence_pdf_url);
  assert.equal(card.steps[2].status, "todo");
  assert.equal(card.licence.drive_folder_url, LICENCE.drive_folder_url);
  const uploaded = await call(d, "release_step", { bot: "Drop", workspace: "label", song: made.id, step: "upload", status: "done", link: "https://example.com/routenote" });
  assert.equal(uploaded.status, "done");
  const listed = await call(d, "releases", { bot: "Licence", workspace: "label" });
  assert.equal(listed.workspace, "label");
  assert.equal(listed.releases[0].steps[1].key, "licence");
  assert.equal(listed.releases[0].steps[1].status, "licensed");
  assert.equal(listed.releases[0].steps[1].proof_link, LICENCE.licence_pdf_url);
  assert.equal(listed.releases[0].steps[2].status, "done");
  await rejects(W.workspaceAct(d, NOW, { by: "Luke", action: "mark_licence", step: "licence" }), /Only the Licence bot or Nova/);
});

test("farm posts and label spend stay out of the official numbers", async () => {
  /* 24 Nov 2026, Luke: money removed from HQ. Label payouts, the ROI and the income check went; spend stays */
  const d = memoryDesk();
  const growthBefore = await S.listGrowth(d, NOW);
  const spendBefore = await S.listSpend(d, NOW);
  await call(d, "log_growth", { bot: "Steve", date: "2026-11-17", workspace: "farm", farm: "account", platform: "TikTok", handle: "northwind.wav", niche: "covers", songs: "Northwind", owner: "Nova", page_status: "active" });
  await call(d, "log_growth", { bot: "Kevin", date: "2026-11-17", workspace: "farm", farm: "post", platform: "TikTok", handle: "northwind.wav", song: "Northwind", content_type: "clip", views: "1200", likes: "40", post_link: "https://example.com/farm" });
  const farm = await W.view(d, NOW, "farm");
  assert.equal(farm.note, W.FARM_NOTE);
  assert.equal(farm.accounts.length, 1);
  assert.equal(farm.posts.length, 1);
  assert.equal(farm.rollups.viewsPerSong[0].song, "Northwind");
  assert.equal(farm.accounts[0].status, "active");
  const spend = await call(d, "record_spend", { bot: "Forge", workspace: "label", platform: "Meta", genre: "UK garage", date: "2026-11-17", amount: 10, currency: "USD" });
  assert.match(spend.note, /Not counted in the USD 1,000 cap/);
  const stats = (await W.view(d, NOW, "label")).genres[0].stats;
  assert.deepEqual(stats.spend, [{ currency: "USD", amount: 10 }]);
  assert.equal("roi" in stats || "payout" in stats, false);
  assert.deepEqual(await S.listGrowth(d, NOW), growthBefore);
  assert.deepEqual(await S.listSpend(d, NOW), spendBefore);
  await rejects(call(d, "record_spend", { bot: "Forge", platform: "Meta", genre: "UK garage", date: "2026-11-17", amount: 1, currency: "USD" }), /not in the USD 1,000 cap/);
});

test("a Farm or Label card uses the Needs you header and stays off the BADSCANDAL list", async () => {
  const d = memoryDesk();
  const official = await C.saveCard(d, NOW, S.DEFAULT_ROSTER, { by: "Nova", kind: "message", text: "Send the official sample note.", dedupe_key: "off-1", action: "send the note" });
  const label = await call(d, "send_message", { bot: "Nova", to: "Luke", text: "card", card: { kind: "other", text: "Order the sample licence. HQ does not take payment.", dedupe_key: "lab-1", action: "order the licence", workspace: "label", owner: "Nova" } });
  assert.match(label.note, /Label Needs you/);
  assert.match(label.note, /not on the BADSCANDAL Needs you/);
  const farm = await C.saveCard(d, NOW, S.DEFAULT_ROSTER, { by: "Nova", kind: "other", text: "Confirm the sample farm page is only a record.", dedupe_key: "farm-1", action: "confirm the page", workspace: "farm" });
  const shown = C.presentLuke([official, { ...farm, waitingOn: "luke", status: "open" }], false, NOW);
  assert.deepEqual(shown.needsYou.map((c) => c.id), [official.id]);
  const labelView = await W.view(d, NOW, "label");
  assert.equal(labelView.auto.header, "1 need you · nothing at risk");
  assert.equal(labelView.auto.needsYou.length, 1);
  assert.equal(labelView.auto.needsYou[0].text, "Order the sample licence. HQ does not take payment.");
  const farmView = await W.view(d, NOW, "farm");
  assert.equal(farmView.auto.needsYou.length, 1);
  assert.equal(farmView.auto.needsYou[0].id, farm.id);
  assert.equal(farmView.auto.needsYou.some((c) => c.id === official.id), false);
  const sample = W.sampleWorkspace("label", NOW);
  assert.match(sample.auto.header, /need you/);
  assert.equal(sample.auto.needsYou.length, 1);
  assert.equal(sample.auto.needsYou[0].id, "klabelsample");
  assert.equal(W.sampleWorkspace("farm", NOW).auto.needsYou.some((c) => c.id === "klabelsample"), false);
});

/* 6 Dec 2026 (Social Farm UI overhaul, review A1): the Farm's Needs you header counts everything under it: the cards for
   Luke now, the cards held for 08:00 and the account lines. Label keeps the shared header. */
test("the Farm's Needs you header counts the held cards and the account lines too; Label's is unchanged", async () => {
  const quiet = { quiet: true, needsYou: [], held: [{ id: "a" }], money: "" };
  const f = W.farmNeeds(quiet, [{ id: "acc", text: "@x on TikTok is banned." }]);
  assert.equal(f.count, 2);
  assert.equal(f.header, "1 need you · 1 waits for 08:00 · nothing at risk"); /* 6 Dec 2026 (fix round): intended, the held card is said apart */
  assert.equal(W.farmNeeds({ needsYou: [{ id: "b" }], held: [{ id: "a" }] }, []).header, "1 need you · nothing at risk", "held cards aren't shown unless the page is quiet");
  assert.deepEqual(f.held, [{ id: "a" }], "the cards themselves are kept");
  assert.equal(W.farmNeeds({ needsYou: [], held: [] }, []).header, "0 need you · nothing at risk");
  const sample = W.sampleWorkspace("farm", NOW);
  assert.equal(sample.auto.count, sample.auto.needsYou.length + (sample.auto.quiet ? sample.auto.held.length : 0));
  assert.match(sample.auto.header, new RegExp("^" + sample.auto.needsYou.length + " need you"));
  assert.equal("count" in W.sampleWorkspace("label", NOW).auto, false, "Label's answer is as it was");
});

/* 6 Dec 2026 (Pages round, review A8/A9): a recorded account can be corrected and retired; Record a post from a fan
   page's card can make the bare account row (create:true); without create it refuses as before, so the bots don't
   change. Desk store only, the allow list holds. */
test("farm accounts: update_account and retire_account; add_post create:true makes the row, without it refuses", async () => {
  const d = memoryDesk();
  const act = (a) => W.workspaceAct(d, NOW, { workspace: "farm", by: "Luke", ...a });
  const { account } = await act({ action: "add_account", platform: "TikTok", handle: "@sample.page", status: "active", owner: "Nova" });
  let farm = await W.view(d, NOW, "farm");
  assert.equal(farm.needs.length, 0);
  const up = await act({ action: "update_account", id: account.id, status: "banned", niche: "made-up niche", songs: "Northwind, Southwind", owner: "Lilian" });
  assert.equal(up.account.status, "banned");
  assert.deepEqual(up.account.songs, ["Northwind", "Southwind"]);
  assert.equal(up.account.owner, "Lilian");
  farm = await W.view(d, NOW, "farm");
  assert.deepEqual(farm.needs.map((n) => n.text), ["@sample.page on TikTok is banned."]);
  await act({ action: "update_account", id: account.id, status: "active" });
  assert.equal((await W.view(d, NOW, "farm")).needs.length, 0, "the line goes when it is fine again");
  await rejects(act({ action: "update_account", id: account.id, status: "sleeping" }), /Status must be one of/);
  await rejects(act({ action: "update_account", id: "fa-nope", status: "active" }), /not on the list/);
  await rejects(W.workspaceAct(d, NOW, { workspace: "farm", by: "Someone", action: "update_account", id: account.id, status: "paused" }), /^Only /);
  /* a post on it, then retire: out of the numbers, posts kept, back again */
  await act({ action: "add_post", platform: "TikTok", handle: "sample.page", date: "2026-11-17", song: "Northwind", views: "1,500" });
  await act({ action: "update_account", id: account.id, status: "banned" });
  const r = await act({ action: "retire_account", id: account.id, retired: true });
  assert.equal(r.account.retired, true);
  farm = await W.view(d, NOW, "farm");
  assert.equal(farm.numbers.accounts, 0, "a retired account is not counted");
  assert.equal(farm.posts.length, 1, "its posts stay");
  assert.equal(farm.needs.length, 0, "and it is not a need");
  await act({ action: "retire_account", id: account.id, retired: false });
  assert.equal((await W.view(d, NOW, "farm")).numbers.accounts, 1);
  /* create */
  await rejects(act({ action: "add_post", platform: "Instagram", handle: "fan.page", date: "2026-11-17", song: "Northwind" }), /Record the account first/);
  assert.equal((await W.view(d, NOW, "farm")).accounts.length, 1, "nothing made without create");
  const made = await act({ action: "add_post", platform: "Instagram", handle: "@fan.page", create: true, date: "2026-11-17", song: "Northwind", views: "300" });
  farm = await W.view(d, NOW, "farm");
  assert.equal(farm.accounts.length, 2);
  const row = farm.accounts.find((a) => a.handle === "fan.page");
  assert.deepEqual([row.platform, row.status, row.owner], ["Instagram", "active", "Luke"]);
  assert.equal(made.post.accountId, row.id);
  /* a second post with create reuses the row */
  await act({ action: "add_post", platform: "Instagram", handle: "fan.page", create: true, date: "2026-11-18", song: "Northwind" });
  assert.equal((await W.view(d, NOW, "farm")).accounts.length, 2);
  /* the bots' log_growth still refuses a post for an account that isn't recorded */
  await rejects(call(d, "log_growth", { bot: "Kevin", date: "2026-11-17", workspace: "farm", farm: "post", platform: "TikTok", handle: "unknown.page", song: "Northwind", create: true }), /Record the account first|not on the list|create/);
});

/* 6 Dec 2026 (Pages re-review #1, #2, #3, #11) */
test("add_post create: a refused post leaves no account behind; a retired account takes no post; re-adding it from HQ brings it back, a bot is told", async () => {
  const d = memoryDesk();
  const act = (a) => W.workspaceAct(d, NOW, { workspace: "farm", by: "Luke", ...a });
  await rejects(act({ action: "add_post", platform: "TikTok", handle: "page.one", create: true, date: "2026-11-17", song: "Northwind", link: "not a link" }), /Link|link/);
  await rejects(act({ action: "add_post", platform: "TikTok", handle: "page.one", create: true, date: "2026-11-17", song: "" }), /Nothing was saved/);
  await rejects(act({ action: "add_post", platform: "TikTok", handle: "page.one", create: true, date: "2026-11-17", song: "Northwind", views: "lots" }), /Views/);
  assert.equal((await W.view(d, NOW, "farm")).accounts.length, 0, "no phantom account");
  /* retired */
  const { account } = await act({ action: "add_account", platform: "TikTok", handle: "page.two", owner: "Nova" });
  await act({ action: "retire_account", id: account.id, retired: true });
  await rejects(act({ action: "add_post", platform: "TikTok", handle: "page.two", date: "2026-11-17", song: "Northwind", views: "10" }), /under Retired in HQ › Accounts\. Bring it back there first\. Nothing was saved\./);
  assert.equal((await W.view(d, NOW, "farm")).numbers.views, 0);
  await rejects(call(d, "log_growth", { bot: "Steve", date: "2026-11-17", workspace: "farm", farm: "account", platform: "TikTok", handle: "page.two", page_status: "active" }), /under Retired/);
  await rejects(call(d, "log_growth", { bot: "Kevin", date: "2026-11-17", workspace: "farm", farm: "post", platform: "TikTok", handle: "page.two", song: "Northwind" }), /under Retired/);
  const back = await act({ action: "add_account", platform: "TikTok", handle: "@Page.Two", status: "paused" });
  assert.equal(back.account.broughtBack, true);
  assert.equal(back.account.id, account.id);
  const farm = await W.view(d, NOW, "farm");
  assert.deepEqual([farm.accounts.length, farm.accounts[0].retired, farm.accounts[0].status, farm.accounts[0].owner], [1, undefined, "paused", "Nova"]);
  await rejects(act({ action: "add_account", platform: "TikTok", handle: "page.two" }), /already on the farm/);
});

test("farm view: per-account posts and views count every post (the list shows the latest 40); the cap drops retired rows first", async () => {
  const d = memoryDesk();
  const act = (a) => W.workspaceAct(d, NOW, { workspace: "farm", by: "Luke", ...a });
  const { account } = await act({ action: "add_account", platform: "TikTok", handle: "page.many" });
  for (let i = 0; i < 45; i++) await act({ action: "add_post", account: account.id, date: "2026-11-17", song: "Northwind", views: "10" });
  const farm = await W.view(d, NOW, "farm");
  assert.equal(farm.posts.length, 40);
  assert.deepEqual(farm.rollups.perAccount[account.id], { posts: 45, views: 450 });
  /* the cap */
  const old = (await act({ action: "add_account", platform: "Instagram", handle: "old.retired" })).account;
  await act({ action: "retire_account", id: old.id, retired: true });
  for (let i = 0; i < 79; i++) await act({ action: "add_account", platform: "YouTube", handle: "page" + i });
  const after = (await W.view(d, NOW, "farm")).accounts;
  assert.equal(after.length, 80);
  assert.ok(after.some((x) => x.id === account.id), "the oldest live account stays");
  assert.ok(!after.some((x) => x.id === old.id), "the retired one went first");
});

test("19 Dec 2026: HQ account history reads only manual accounts and posts, with no former bylines or roster",async()=>{
  const desk=memoryDesk();
  const act = a=>W.workspaceAct(desk,NOW,{workspace:"farm",by:"Luke",...a});
  const {account:a}=await act({action:"add_account",platform:"TikTok",handle:"@laura.example",owner:"Laura",status:"active"});
  await act({action:"add_account",platform:"Instagram",handle:"@manual.example",owner:"Claude",status:"active"});
  const {account:c}=await act({action:"add_account",platform:"TikTok",handle:"@former.example",owner:"Nova",status:"active"});
  await act({action:"retire_account",id:c.id});
  const calls=[];
  const only={getWithMetadata(k,...args){calls.push(k);return desk.getWithMetadata(k,...args);}};
  const out=await W.accountHistory(only,NOW);
  assert.deepEqual(calls.sort(),["ws/farm/accounts.json","ws/farm/posts.json"]);
  assert.equal(out.numbers.accounts,2);
  assert.equal(out.accounts.find(x=>x.id===a.id).handle,"laura.example");
  assert.ok(out.accounts.some(x=>x.owner==="Claude"));
  assert.doesNotMatch(JSON.stringify(out),/former\.example|Nova|Laura|"team"|"auto"|"by"|"needs"/);
  assert.equal((await W.view(desk,NOW,"farm")).accounts.find(x=>x.id===a.id).owner,"Laura");
});
