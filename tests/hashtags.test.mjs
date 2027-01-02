/* 29 Dec 2026 (Luke: "we should always control the hashtags ... the farm will type those"; "the option ... to write the
   caption ourselves or to allow codex to do it"). What it pins:
   - normalising: spaces, commas and new lines split; a missing # is added; repeats (any case) and empties go; the
     order stays; signs, spaces and number-only tags are refused; at most 30 tags / 400 characters; the page's copy of
     the rules gives the same answers as the server's;
   - composing what the farm types: description, a blank line, the hashtags; no tag typed twice (an old caption that
     already ends with its tags stays as it was); a post without hashtags goes out exactly as before; app limits;
   - Codex/Claude: hashtags taken out of what they send, and the Mac is told hashtags: false;
   - bookings take each account's hashtags from the upload or its last set, and remember them; farm/hashtags and
     farm/caption edit them until 10 minutes before; New post's "Write it myself" never reaches the Mac.
   Every name and key is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as H from "../netlify/lib/hashtags.mjs";
import * as F from "../netlify/lib/farm.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";
import { room, NOW as ROOM_NOW, accounts as ROOM_ACCOUNTS } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";
import { waiting } from "../netlify/lib/library-captions.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z");
const H1 = 3600000, MIN = 60000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
const LOGINS = memoryDesk();
const TT = "tiktok:good_scandal", IG = "instagram:badscandalfans";
const PAGE = { id: "pgmovieedit1", name: "Movie edits", family: "movie", styles: ["movie"], tiktok: "good_scandal", instagram: "badscandalfans", youtube: "", runBy: "" };
let seq = 0;
const rand = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);

async function call(store, path, body, now = NOW) {
  const headers = { cookie: "__Host-bs_admin=" + (await makeSession(ADMIN, now)) };
  if (body !== undefined) headers.origin = ORIGIN;
  const req = new Request(ORIGIN + "/api/edits/" + path, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
  return { s: res.status, j: await res.json().catch(() => null) };
}
async function farmStore() {
  const store = memoryDesk();
  await store.setJSON("banks/pages.json", [PAGE]);
  for (const n of ["edit-a", "edit-b"]) {
    await store.setJSON("post/" + n + ".json", { name: n, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "touchme", film: "Made Up Film", tone: "heartbreak", group: "movie", readyAt: NOW - H1, presetId: null });
    await store.set("postpart/" + n + "/0", new Uint8Array(10).fill(7));
  }
  await F.saveSettings(store, { account: TT, phone: "00008101-0000000000000AAA" }, NOW);
  await F.saveSettings(store, { account: IG, phone: "00008101-0000000000000AAA" }, NOW);
  await F.sync(store, posting(), NOW);
  return store;
}
const posting = () => ({ phones: [{ udid: "00008101-0000000000000AAA", model: "iPhone 12", online: true, battery: 90, wifi: false }],
  accounts: [{ id: TT, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }, { id: IG, phone: "00008101-0000000000000AAA", status: "posting", warmDay: 7, postDay: 0 }] });
const items = async (store) => (await store.get(F.POSTS, { type: "json" })).items;

test("normalising: split on spaces, commas and new lines, add the #, drop repeats and empties, keep the order", () => {
  const p = H.parseHashtags("movieedit, #SnakeEncounter\n#movieedit  ##scene,,  #MOVIEEDIT #cinéma #昭和 #film_noir");
  assert.deepEqual(p.tags, ["#movieedit", "#SnakeEncounter", "#scene", "#cinéma", "#昭和", "#film_noir"]);
  assert.equal(p.text, "#movieedit #SnakeEncounter #scene #cinéma #昭和 #film_noir");
  assert.deepEqual(p.bad, []);
  assert.equal(H.cleanHashtags(""), "");
  assert.equal(H.cleanHashtags(" \n , "), "");
  assert.equal(H.cleanHashtags(null), "");
  assert.equal(H.cleanHashtags(["#a1", "b_2"]), "#a1 #b_2");
  /* 2 Jan 2027: emoji are hashtags now ("🔥" -> "#🔥", tests/hq-coowner-emoji.test.mjs); signs and digits only are not */
  for (const bad of ["#movie-edit", "#a.b", "#2024", "#love!", "#🔥-hot", "#x" + "y".repeat(60)])
    assert.throws(() => H.cleanHashtags("#ok " + bad), /can't be hashtags/, bad);
  const many = Array.from({ length: 31 }, (_, i) => "#t" + i + "x").join(" ");
  assert.throws(() => H.cleanHashtags(many), /At most 30/);
  assert.equal(H.parseHashtags(Array.from({ length: 30 }, (_, i) => "#t" + i + "x").join(" ")).over, "");
  assert.throws(() => H.cleanHashtags(Array.from({ length: 20 }, (_, i) => "#" + "abcdefghijklmnopqrst".slice(0, 19) + i).join(" ")), /under 400/);
});

test("the page's copy of the rules gives the server's answers", () => {
  const ctx = { window: {}, document: {}, console };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-calendar.js", import.meta.url), "utf8"), ctx);
  const page = ctx.window.HQCalendar.hashtags;
  for (const raw of ["movieedit, #SnakeEncounter\n#movieedit", "#a.b #ok", "#2024 #x", "", "##double ＃wide", "#cinéma,#CINÉMA", "#movieedit#scene", "snake#edit##x",
    Array.from({ length: 31 }, (_, i) => "#t" + i + "x").join(" "), "#" + "z".repeat(61)]) {
    const a = H.parseHashtags(raw), b = page(raw);
    assert.deepEqual([[...b.tags], b.text, [...b.bad], b.over], [a.tags, a.text, a.bad, a.over], raw);
  }
});

test("composing: description, a blank line, the hashtags; never a tag twice; old posts unchanged", () => {
  assert.equal(H.composeCaption("Some loves wait.", "#movieedit #romance", "tiktok"), "Some loves wait.\n\n#movieedit #romance");
  assert.equal(H.composeCaption("", "#movieedit", "instagram"), "#movieedit");
  assert.equal(H.composeCaption("Some loves wait.", "", "tiktok"), "Some loves wait.");
  assert.equal(H.composeCaption("Some loves wait.", undefined, "tiktok"), "Some loves wait.");
  /* a legacy caption that already ends with exactly those tags stays as it was */
  assert.equal(H.composeCaption("Some loves wait. #movieedit #romance", "#movieedit #romance", "tiktok"), "Some loves wait. #movieedit #romance");
  assert.equal(H.composeCaption("Some loves wait. #MovieEdit", "#movieedit #romance", "tiktok"), "Some loves wait. #MovieEdit\n\n#romance");
  /* old posts: no hashtags field, the caption goes as it always did */
  assert.equal(H.farmCaption({ caption: "Old one #film #scene", platform: "tiktok" }), "Old one #film #scene");
  assert.equal(H.farmCaption({ caption: "New one", hashtags: "#film", platform: "youtube" }), "New one\n\n#film");
  /* limits: TikTok 2200 characters; hashtags per post: Instagram 5, YouTube 15, TikTok 30 (the description's own count) */
  const long = "x".repeat(2190);
  assert.equal(H.composeCaption(long, "#abc #defgh", "tiktok"), long + "\n\n#abc");
  assert.equal(H.composeCaption("x".repeat(2199), "#abc", "tiktok"), "x".repeat(2199));
  const own = Array.from({ length: 29 }, (_, i) => "#own" + i + "x").join(" ");
  assert.equal(H.composeCaption("Hi " + own, "#one #two", "tiktok"), "Hi " + own + "\n\n#one");
  const seven = "#a1x #b1x #c1x #d1x #e1x #f1x #g1x";
  assert.equal(H.composeCaption("Hi #mine", seven, "instagram"), "Hi #mine\n\n#a1x #b1x #c1x #d1x");
  assert.equal(H.composeCaption("Hi", seven, "tiktok"), "Hi\n\n" + seven);
  const twenty = Array.from({ length: 20 }, (_, i) => "#t" + i + "x").join(" ");
  assert.equal(H.tagsIn(H.composeCaption("Hi", twenty, "youtube")).size, 15);
});

test("tags left off are said, never dropped quietly", () => {
  const ig = H.composeParts("Hi", "#a1x #b1x #c1x #d1x #e1x #f1x", "instagram");
  assert.deepEqual([ig.left, ig.why], [["#f1x"], "count"]);
  assert.equal(H.leftOffWords(ig, "instagram"), "Instagram takes 5 hashtags on a post, so the phone leaves off this hashtag: #f1x.");
  const tt = H.composeParts("x".repeat(2195), "#abc #defgh", "tiktok");
  assert.deepEqual([tt.left, tt.why], [["#abc", "#defgh"], "length"]);
  assert.match(H.leftOffWords(tt, "tiktok"), /over 2200 characters together, so the phone leaves off these 2 hashtags: #abc #defgh\./);
  assert.equal(H.leftOffWords(H.composeParts("Hi", "#a", "tiktok"), "tiktok"), "");
  assert.deepEqual(H.composeParts("Hi #a", "#a", "instagram").left, [], "a tag already in the description is not left off");
});

test("tags typed without a space are split", () => {
  assert.equal(H.cleanHashtags("#movieedit#scene"), "#movieedit #scene");
  assert.equal(H.cleanHashtags("##film#Scene #film"), "#film #Scene");
  assert.equal(H.cleanHashtags("snake#edit"), "#snake #edit");
});

test("Codex output: hashtags are taken out, the words stay", () => {
  assert.equal(H.stripHashtags("The door was open the whole time\n#film #scene"), "The door was open the whole time");
  assert.equal(H.stripHashtags("Wait for it #film, then #scene again"), "Wait for it, then again");
  assert.equal(H.stripHashtags("#1 fan of this #edit"), "#1 fan of this");
  assert.equal(H.stripHashtags("email me at a#b"), "email me at a#b");
  assert.equal(H.stripHashtags("#only #tags"), "");
  assert.equal(H.stripHashtags("Que coisa ! Sem tags."), "Que coisa ! Sem tags.", "text without tags is left alone");
  assert.deepEqual([...H.tagsIn("Hi #Film and #scene_2 x#no")], ["film", "scene_2"]);
});

test("the Mac is asked for the description only, and any hashtags it sends are taken out", async () => {
  const store = await farmStore();
  const { items: made } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const w = await F.waitingCaptions(store, NOW);
  assert.ok(w.length === 2 && w.every((x) => x.hashtags === false));
  await F.captionAnswer(store, { item: made[0].id, caption: "Some loves wait. #movieedits #fyp", provider: "codex" }, NOW);
  assert.equal((await items(store)).find((p) => p.id === made[0].id).caption, "Some loves wait.");
  /* an answer that is only hashtags is a failed try: recorded, asked again after the retry wait, never on every poll */
  const r = await F.captionAnswer(store, { item: made[1].id, caption: "#only #tags", provider: "codex" }, NOW);
  assert.equal(r.status, "needs_caption");
  const it = (await items(store)).find((p) => p.id === made[1].id);
  assert.ok(it.captionError && it.captionErrorAt === NOW && !it.caption);
  assert.deepEqual((await F.waitingCaptions(store, NOW + MIN)).map((x) => x.item), []);
  assert.deepEqual((await F.waitingCaptions(store, NOW + 11 * MIN)).map((x) => x.item), [made[1].id]);
  await assert.rejects(F.captionAnswer(store, { item: made[1].id, caption: "  " }, NOW), /A caption or an error/);
});

test("bookings take each account's last hashtags, the farm types description then hashtags, and edits follow the caption's rules", async () => {
  const store = await farmStore();
  await H.remember(store, { [TT]: "#movieedit #snakeencounter", [IG]: "#reels #movieedit" }, NOW);
  const { items: made } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  assert.deepEqual(made.map((p) => [p.account, p.hashtags]), [[TT, "#movieedit #snakeencounter"], [IG, "#reels #movieedit"]]);
  for (const p of made) await F.captionAnswer(store, { item: p.id, caption: "Never trust the quiet one. #film", provider: "codex" }, NOW);
  const out = await F.sync(store, posting(), NOW);
  assert.deepEqual(out.posts.map((p) => p.caption).sort(), ["Never trust the quiet one.\n\n#movieedit #snakeencounter", "Never trust the quiet one.\n\n#reels #movieedit"].sort());
  /* the rows say both parts and what goes */
  const ov = await F.overview(store, NOW);
  const row = ov.schedule.find((r) => r.id === made[0].id);
  assert.equal(row.hashtags, "#movieedit #snakeencounter");
  assert.equal(row.sent, "Never trust the quiet one.\n\n#movieedit #snakeencounter");
  assert.equal(ov.accounts.find((a) => a.id === TT).lastHashtags, "#movieedit #snakeencounter");
  /* farm/hashtags through the route: normalised, remembered for the account's next post */
  const r1 = await call(store, "farm/hashtags", { item: made[0].id, hashtags: "Snake, #Movieedit\nsnake" });
  assert.equal(r1.s, 200);
  assert.equal(r1.j.hashtags, "#Snake #Movieedit");
  assert.equal(r1.j.sent, "Never trust the quiet one.\n\n#Snake #Movieedit");
  assert.equal((await call(store, "farm/hashtags")).j.accounts[TT], "#Snake #Movieedit");
  const bad = await call(store, "farm/hashtags", { item: made[0].id, hashtags: "#movie-edit" });
  assert.equal(bad.s, 400);
  assert.match(bad.j.error, /can't be hashtags: #movie-edit/);
  /* cleared on one post: nothing typed after the description, and the account keeps its usual set */
  assert.equal((await call(store, "farm/hashtags", { item: made[0].id, hashtags: "" })).j.sent, "Never trust the quiet one.");
  assert.equal((await H.readLast(store))[TT], "#Snake #Movieedit");
  assert.equal((await items(store)).find((p) => p.id === made[0].id).hashtags, undefined);
  /* farm/caption saves both at once */
  const c = await call(store, "farm/caption", { item: made[1].id, caption: "Mine now", hashtags: "#a1 b2" });
  assert.equal(c.j.sent, "Mine now\n\n#a1 #b2");
  /* frozen 10 minutes before, like the caption */
  const at = (await items(store)).find((p) => p.id === made[1].id).at;
  await assert.rejects(F.editHashtags(store, { item: made[1].id, hashtags: "#late" }, at - 5 * MIN), /fixed now/);
  /* a hashtags change makes a reviewed Post now stale (it is in the content digest) */
  const before = (await F.overview(store, NOW)).schedule.find((r) => r.id === made[1].id).reviewVersion;
  await F.editHashtags(store, { item: made[1].id, hashtags: "#other" }, NOW);
  assert.notEqual((await F.overview(store, NOW)).schedule.find((r) => r.id === made[1].id).reviewVersion, before);
});

test("an old post with hashtags already in its caption and no hashtags field goes out unchanged", async () => {
  const store = await farmStore();
  await H.remember(store, { [TT]: "#movieedit" }, NOW);
  const { items: made } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const doc = await store.get(F.POSTS, { type: "json" });
  for (const p of doc.items) { p.caption = "Old words #movieedit #scene"; p.status = "scheduled"; delete p.hashtags; }
  await store.setJSON(F.POSTS, doc);
  const out = await F.sync(store, posting(), NOW);
  assert.ok(out.posts.length === made.length && out.posts.every((p) => p.caption === "Old words #movieedit #scene"));
});

test("the upload keeps each destination's hashtags (normalised only) and the caption choice", async () => {
  const { s, send } = await room();
  const ok = async (p) => { const res = await p, j = await res.json(); assert.equal(res.status, 200, JSON.stringify(j)); return j; };
  const clip = movie(720, 1280);
  const { createHash } = await import("node:crypto");
  const plan = { shelf: "draft", voice: "general", batch: "tags_1", order: 0, group: "", mode: "pace", pace: 1, spread: true, day: "2026-12-10",
    time: "", end: "", pinDay: "", pinTime: "", ig: true, captionMode: "manual", hashtags: { [ROOM_ACCOUNTS[0]]: "#movieedit #scene", [ROOM_ACCOUNTS[1]]: "" } };
  const begin = await ok(send("posts/upload/begin", { kind: "movie", size: clip.length, sha256: createHash("sha256").update(clip).digest("hex"), poster: "data:image/jpeg;base64," + Buffer.alloc(120, 7).toString("base64"), title: "Tags", planner: plan }));
  for (let i = 0; i < begin.chunks; i++) await ok(send("posts/upload/chunk?name=" + begin.name + "&i=" + i, clip.subarray(i * begin.chunk, (i + 1) * begin.chunk)));
  /* Write it myself: the commit asks nothing of the Mac */
  const done = await ok(send("posts/upload/commit", { name: begin.name, revision: begin.revision, calendar: true, manual: true }));
  assert.equal(done.captionRequest, undefined);
  assert.deepEqual(await waiting(s, ROOM_NOW), []);
  const draft = (await ok(send("posts/caption?name=" + begin.name))).draft;
  assert.equal(draft.state, "manual");
  assert.equal(draft.text, "");
  assert.equal((await send("posts/planner", { name: begin.name, version: 1, planner: { shelf: "ready" } })).status, 409, "no Ready before the words are written");
  const saved = (await ok(send("posts/caption", { name: begin.name, version: draft.version, action: "save", caption: "A quiet scene that says it all." }))).draft;
  assert.equal(saved.state, "ready");
  assert.equal(saved.source, "manual");
  /* the planner keeps only normalised hashtags for account ids */
  for (const bad of [{ [ROOM_ACCOUNTS[0]]: "movieedit" }, { [ROOM_ACCOUNTS[0]]: "#a-b" }, { "nobody": "#a" }, { [ROOM_ACCOUNTS[0]]: 5 }])
    assert.equal((await send("posts/planner", { name: begin.name, version: 1, planner: { hashtags: bad } })).status, 400, JSON.stringify(bad));
  const p2 = await ok(send("posts/planner", { name: begin.name, version: 1, planner: { hashtags: { [ROOM_ACCOUNTS[0]]: "#one #two" } } }));
  assert.deepEqual(p2.planner.hashtags, { [ROOM_ACCOUNTS[0]]: "#one #two" });
  assert.equal(p2.planner.captionMode, "manual");
  /* the booking takes the upload's hashtags per account ("" = none on that account) and remembers them */
  const [pg] = await s.get("banks/pages.json", { type: "json" });
  pg.youtube = "example-shorts";
  await s.setJSON("banks/pages.json", [pg]);
  await ok(send("posts/planner", { name: begin.name, version: 2, planner: { hashtags: { [ROOM_ACCOUNTS[0]]: "#one #two", [ROOM_ACCOUNTS[1]]: "" } } }));
  const body = { op: "add", edit: begin.name, accounts: ROOM_ACCOUNTS, day: "2026-12-10", time: "09:30", pair: { page: pg.id, source: ROOM_ACCOUNTS[0], handle: pg.youtube }, captionVersion: saved.version };
  const plan1 = await ok(send("calendar/plan", body));
  assert.ok((await ok(send("calendar/apply", { ...body, rev: plan1.rev }))).applied);
  const booked = (await s.get("farm/posts.json", { type: "json" })).items;
  assert.deepEqual(booked.map((r) => [r.account, r.caption, r.hashtags]), [[ROOM_ACCOUNTS[0], "A quiet scene that says it all.", "#one #two"], [ROOM_ACCOUNTS[1], "A quiet scene that says it all.", undefined]]);
  assert.equal((await H.readLast(s))[ROOM_ACCOUNTS[0]], "#one #two");
  assert.equal((await H.readLast(s))[ROOM_ACCOUNTS[1]], undefined);
});

/* ---------- 29 Dec 2026 review round: the page's Hashtags field, what Edit caption sends, platform limits ---------- */
function editsPage(fields = {}) {
  const sent = [], on = {};
  const doc = { addEventListener(k, fn) { (on[k] = on[k] || []).push(fn); }, getElementById: (id) => fields[id] || null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const ls = { getItem: () => null, setItem() {} };
  const win = { HQ: { postJSON: (url, body) => { sent.push([url.replace("/api/edits/", ""), JSON.parse(JSON.stringify(body))]); return new Promise(() => {}); } }, localStorage: ls, addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  const submit = (attrs) => {
    const form = { hasAttribute: (k) => Object.hasOwn(attrs, k), getAttribute: (k) => attrs[k] };
    for (const fn of on.submit || []) fn({ target: form, preventDefault() {} });
  };
  return { E: win.HQEdits, sent, submit };
}

test("Edit caption: a Hashtags field beside the description; a post with no description yet saves the hashtags alone", () => {
  const { E } = editsPage(), st = E.state();
  const row = { id: "sx1", kind: "post", platform: "tiktok", account: TT, status: "scheduled", at: Date.now() + 3 * H1, caption: "Words <b>", hashtags: "#film #scene", hq: true };
  st.fEdit = "sx1";
  const form = E.schedRowHtml(row, false);
  assert.match(form, /data-fmcapform="sx1">/);
  assert.match(form, /<textarea id="fmCapIn"[^>]*>Words &lt;b&gt;<\/textarea>/);
  assert.match(form, /Hashtags <small class="dmeta">typed after the description[^<]*<\/small><input id="fmTagsIn"[^>]*value="#film #scene"/);
  assert.doesNotMatch(form, /data-fmcapnone/, "a written description is not saved as hashtags only");
  assert.match(E.schedRowHtml({ ...row, caption: "", status: "needs_caption" }, false), /data-fmcapform="sx1" data-fmcapnone="1">/);
  st.fEdit = "";
  const shown = E.schedRowHtml({ ...row, tagsLeft: "Instagram takes 5 hashtags on a post, so the phone leaves off this hashtag: #f." }, false);
  assert.match(shown, /<small class="fmcapl">Hashtags<\/small> #film #scene/);
  assert.match(shown, /<p class="dmeta">Instagram takes 5 hashtags on a post, so the phone leaves off this hashtag: #f\.<\/p>/);
  assert.match(E.schedRowHtml({ ...row, hashtags: "" }, false), /No hashtags on this post\. Edit caption to add yours\./);
});

test("Edit caption: clearing a written description goes to farm/caption (which asks for words), never quietly to farm/hashtags", () => {
  const fields = { fmCapIn: { value: "  " }, fmTagsIn: { value: "#film" } };
  const { sent, submit } = editsPage(fields);
  submit({ "data-fmcapform": "sx1" });
  assert.deepEqual(sent.map((x) => x[0]), ["farm/caption"]);
  assert.deepEqual(sent[0][1], { item: "sx1", caption: "", hashtags: "#film" });
  sent.length = 0;
  submit({ "data-fmcapform": "sx2", "data-fmcapnone": "1" });
  assert.deepEqual(sent, [["farm/hashtags", { item: "sx2", hashtags: "#film" }]]);
  sent.length = 0;
  fields.fmCapIn.value = "New words";
  submit({ "data-fmcapform": "sx2", "data-fmcapnone": "1" });
  assert.deepEqual(sent, [["farm/caption", { item: "sx2", caption: "New words", hashtags: "#film" }]]);
});

test("the planner save sees an unchanged hashtags set as unchanged", () => {
  const ctx = { window: {}, document: {}, console };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-calendar.js", import.meta.url), "utf8"), ctx);
  const same = ctx.window.HQCalendar.sameValue;
  assert.equal(same({ [TT]: "#a", [IG]: "" }, { [IG]: "", [TT]: "#a" }), true);
  assert.equal(same({ [TT]: "#a" }, { [TT]: "#b" }), false);
  assert.equal(same({ [TT]: "#a" }, { [TT]: "#a", [IG]: "" }), false);
  assert.equal(same(undefined, {}), false);
  assert.equal(same("pace", "pace"), true);
});

test("Edit caption and farm/hashtags refuse a description and hashtags over the app's limit together; rows say what's left off", async () => {
  const store = await farmStore();
  const { items: made } = await F.autopost(store, { name: "edit-a", page: PAGE.id }, NOW, {}, rand);
  const tt = made.find((p) => p.account === TT), ig = made.find((p) => p.account === IG);
  const long = "x".repeat(2195);
  await assert.rejects(F.editCaption(store, { item: tt.id, caption: long, hashtags: "#film #scene" }, NOW, "you"), /over 2200 characters together/);
  assert.equal((await items(store)).find((p) => p.id === tt.id).caption, "", "nothing saved");
  await F.editCaption(store, { item: tt.id, caption: long }, NOW, "you");
  await assert.rejects(F.editHashtags(store, { item: tt.id, hashtags: "#film" }, NOW), /over 2200 characters together/);
  /* Instagram's 5: saved, typed as the first 5, and the row says which are left off */
  const r = await F.editCaption(store, { item: ig.id, caption: "Words", hashtags: "#a1x #b1x #c1x #d1x #e1x #f1x #g1x" }, NOW, "you");
  assert.equal(r.sent, "Words\n\n#a1x #b1x #c1x #d1x #e1x");
  assert.match(r.tagsLeft, /Instagram takes 5 hashtags on a post, so the phone leaves off these 2 hashtags: #f1x #g1x\./);
  const row = (await F.overview(store, NOW)).schedule.find((x) => x.id === ig.id);
  assert.equal(row.hashtags, "#a1x #b1x #c1x #d1x #e1x #f1x #g1x");
  assert.equal(row.tagsLeft, r.tagsLeft);
  assert.equal((await F.sync(store, posting(), NOW)).posts.find((p) => p.item === ig.id).caption, "Words\n\n#a1x #b1x #c1x #d1x #e1x");
});
