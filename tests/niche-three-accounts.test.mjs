// 19 Dec 2026: An added channel has to be paired before a public Short can follow its TikTok.
/* A niche is three accounts (8 Dec 2026). Luke: "we should have three acounts per niche youtube instagram tiktok laura
   oversees youtube". A niche (the stored page record) is its TikTok and Instagram, posted by the iPhone farm, and its
   YouTube channel, posted by Laura. What it pins:
   1. Accounts: each niche shows its three accounts together (TikTok, Instagram, YouTube); a missing one is an amber
      "Missing: add the YouTube channel" with a button into + Add account, prefilled for that niche and app; no "group";
   2. + Add account asks for all three handles (accounts/niche); it saves with one missing, the niche then shows the
      missing line and Home's needs-you list says "<niche>: no YouTube channel yet, Laura can't post it";
   3. Going out: a video whose niche has no YouTube channel shows an amber "No YouTube channel yet: add it in Accounts"
      light (never "No YouTube account"); it never stops post_complete;
   4. Laura's instructions say she oversees YouTube for every niche and reports a missing channel with report_issue
      (no_channel), which channel_access ok clears;
   5. ?sample=1 has complete niches and one missing its YouTube.
   Every name and handle is made up. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as A from "../netlify/lib/accounts.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { DEFAULT_ROSTER } from "../netlify/lib/staff.mjs";
import { TOOLS, instructionsFor } from "../netlify/lib/staff-tools.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-08T21:00:00Z"), H1 = 3600000;
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const FAMS = [{ key: "movie", label: "Movie edits" }, { key: "stock", label: "Female power (English)" }];

/* ---------- the page, with the document's listeners kept so a press can be made ---------- */
function edits({ sample = false, answer = null } = {}) {
  const m = {}, sent = [], on = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener: (k, fn) => { (on[k] = on[k] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me: null, postJSON: (url, body) => { sent.push({ url, body: JSON.parse(JSON.stringify(body)) }); return Promise.resolve(answer ? answer(url, body) : { s: 200, j: { ok: true } }); } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => Promise.resolve({ ok: true, json: async () => ({}) }), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  /* a made-up element: its attributes, and closest() finds itself when it carries one of the asked attributes */
  const el = (attrs, extra = {}) => {
    const e = { ...extra, getAttribute: (k) => (k in attrs ? attrs[k] : null), hasAttribute: (k) => k in attrs,
      closest: (sel) => (sel.split(",").some((s) => { const k = s.trim().replace(/^\[|\]$/g, ""); return k in attrs; }) ? e : null) };
    return e;
  };
  const fire = (kind, target) => { for (const fn of on[kind] || []) fn({ target, preventDefault() {} }); };
  return { H: win.HQEdits, st: win.HQEdits.state(), sent, el, fire };
}
const PAGES = () => [
  { id: "pgmadeup0001", name: "An old group name", family: "movie", styles: ["movie"], tiktok: "made_up_edits", instagram: "made_up_fans", youtube: "made_up_shorts", runBy: "Lilian", freq: { youtube: 2 }, warming: [], retired: false,
    access: { youtube: { state: "ok", by: "Laura", at: NOW - H1 } } },
  { id: "pgmadeup0002", name: "Another old name", family: "stock", styles: ["stock"], tiktok: "made_up_second", instagram: "made_up_second_ig", youtube: "", runBy: "", freq: {}, warming: [], retired: false },
];
const FARM = () => ({ now: NOW, timezone: "Europe/Dublin", online: true, lastSync: NOW - 30000, needs: [], daily: null, counts: { scheduled: 0 }, activity: [], phones: [], schedule: [], accounts: [] });

test("1. Accounts: each niche's three accounts together, TikTok, Instagram, YouTube; a missing one is amber with Add it; no group anywhere", () => {
  const { H, st } = edits();
  st.setup = { pages: PAGES(), families: FAMS, uploads: null };
  st.farm = FARM(); st.sub = "farm";
  const html = H.accountsListHtml(st.farm);
  const niches = [...html.matchAll(/<section class="acniche[^"]*" aria-label="Niche: ([^"]+)">/g)].map((x) => x[1]);
  assert.deepEqual(niches, ["Female power (English)", "Movie edits"], "the niche missing an account comes first");
  /* the complete one: its three rows in app order */
  const full = html.slice(html.indexOf('aria-label="Niche: Movie edits"'));
  assert.deepEqual([...full.matchAll(/data-fmacc="((?:tiktok|instagram|youtube):[a-z_]+)" aria-label/g)].map((x) => x[1]), ["tiktok:made_up_edits", "instagram:made_up_fans", "youtube:made_up_shorts"]);
  assert.match(full, /<small class="dmeta">TikTok · Instagram · YouTube<\/small>/);
  /* the one without YouTube: TikTok, Instagram, then the amber line with its button */
  const part = html.slice(html.indexOf('aria-label="Niche: Female power (English)"'), html.indexOf('aria-label="Niche: Movie edits"'));
  assert.match(part, /2 of 3 accounts/);
  assert.ok(part.indexOf("tiktok:made_up_second") < part.indexOf("instagram:made_up_second_ig") && part.indexOf("instagram:made_up_second_ig") < part.indexOf("acmiss"), "TikTok, Instagram, then what is missing");
  assert.match(part, /<div class="acmiss t-warn" role="note"><span class="acname"><i class="acapp pl-youtube">YouTube<\/i><\/span><span class="acmisst">Missing: add the YouTube channel<\/span><div class="acacts"><button type="button" class="copybtn" data-acaddfor="pgmadeup0002\|youtube"/);
  assert.doesNotMatch(text(html), /\bgroups?\b/i);
  assert.doesNotMatch(text(html), /An old group name|Another old name/, "the record's own name is never shown");
  /* a niche without TikTok or Instagram says that the same way */
  st.setup.pages.push({ id: "pgmadeup0003", family: "movie", styles: ["movie"], name: "x", tiktok: "", instagram: "", youtube: "made_up_only_yt", retired: false });
  const three = H.accountsListHtml(st.farm);
  assert.match(three, /Missing: add the TikTok account[\s\S]*Missing: add the Instagram account/);
  assert.match(three, /aria-label="Niche: Movie edits · @made_up_only_yt"/, "two niches that post the same are told apart by their first handle");
  /* the missing button opens + Add account for that niche and app, joined to the niche's accounts */
  const { H: H2, st: s2, el, fire } = edits();
  s2.setup = { pages: PAGES(), families: FAMS, uploads: null }; s2.farm = FARM(); s2.sub = "farm";
  fire("click", el({ "data-acaddfor": "pgmadeup0002|youtube" }));
  assert.equal(s2.addAcc.platform, "youtube");
  assert.equal(s2.addAcc.sameAs, "tiktok:made_up_second");
  assert.equal(s2.addAcc.forSet, "pgmadeup0002");
  const form = H2.addAccHtml();
  assert.match(form, /data-acaddpl="youtube"[^>]*>YouTube|aria-checked="true" aria-selected="true" data-acaddpl="youtube"/);
  assert.match(form, /<p class="acfornote">For the niche <b>Female power \(English\)<\/b>: Missing: add the YouTube channel\.<\/p>/);
  assert.match(form, /<option value="tiktok:made_up_second" selected>/);
  assert.doesNotMatch(text(form), /\bgroups?\b/i);
});

test("2. + Add account asks for the niche's three handles; saved with one missing it shows the missing line; Home says Laura can't post it", async () => {
  const { H, st, sent, el, fire } = edits();
  st.setup = { pages: PAGES(), families: FAMS, uploads: null }; st.farm = FARM(); st.sub = "farm";
  fire("click", el({ "data-acaddopen": "1" }));
  assert.equal(st.addAcc.niche, true);
  const form = H.addAccHtml();
  assert.deepEqual([...form.matchAll(/data-acaddh="([a-z]+)"/g)].map((x) => x[1]), ["tiktok", "instagram", "youtube"]);
  assert.match(form, /Add a niche<\/h2>/);
  assert.match(form, /Paired Shorts use the YouTube API after TikTok is confirmed\. Connect the channel before scheduling\./);
  assert.match(form, /data-acaddpost="movie"/);
  assert.match(form, /data-acaddone="1"/, "one account on its own (or numbers only) is still there");
  assert.doesNotMatch(text(form), /\bgroups?\b/i);
  /* typed: TikTok and Instagram, no YouTube; nothing ticked is refused on the page */
  fire("input", el({ "data-acaddh": "tiktok" }, { value: "@Made_Up_New" }));
  fire("input", el({ "data-acaddh": "instagram" }, { value: "made_up_new" }));
  fire("submit", el({ "data-acaddform": "1" }));
  assert.equal(st.addAcc.err, "Tick what it posts.");
  assert.equal(sent.length, 0);
  fire("change", el({ "data-acaddpost": "movie" }, { checked: true }));
  fire("submit", el({ "data-acaddform": "1" }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "/api/edits/accounts/niche");
  assert.deepEqual(sent[0].body, { posts: ["movie"], tiktok: "made_up_new", instagram: "made_up_new", youtube: "", farm: true });
  /* the one account form still works as before */
  fire("click", el({ "data-acaddone": "1" }));
  assert.ok(!st.addAcc.niche);
  assert.match(H.addAccHtml(), /Add an account<\/h2>[\s\S]*data-acadd="track"/);

  /* the server: all three checked before anything is written; one record; TikTok and Instagram on the farm, YouTube never */
  const store = memoryDesk();
  await store.setJSON("banks/pages.json", []);
  await store.setJSON("farm/settings.json", { timezone: "Europe/Dublin", tzMoved: true, windows: F.WINDOWS_DEFAULT, accounts: [], seeded: true });
  const r = await A.saveNiche(store, NOW, { tiktok: "@Made_Up_New", instagram: "made_up_new", youtube: "", posts: ["movie"] });
  assert.deepEqual(r.missing, ["youtube"]);
  assert.deepEqual(r.accounts.map((a) => a.id), ["tiktok:made_up_new", "instagram:made_up_new"]);
  let live = (await B.readPages(store)).filter((p) => !p.retired);
  assert.equal(live.length, 1, "one niche, one record");
  assert.deepEqual([live[0].tiktok, live[0].instagram, live[0].youtube, live[0].styles], ["Made_Up_New", "made_up_new", "", ["movie"]]);
  assert.deepEqual(A.missingOf(live[0]), ["youtube"]);
  const farm = (await F.readSettings(store)).accounts.map((a) => [a.id, a.page, a.enabled]);
  assert.deepEqual(farm, [["tiktok:made_up_new", live[0].id, true], ["instagram:made_up_new", live[0].id, true]]);
  /* a handle already in HQ: nothing at all is written */
  await assert.rejects(A.saveNiche(store, NOW, { tiktok: "made_up_other", instagram: "made_up_new", youtube: "made_up_yt", posts: ["movie"] }), /@made_up_new on Instagram is already in HQ/);
  live = (await B.readPages(store)).filter((p) => !p.retired);
  assert.equal(live.length, 1);
  await assert.rejects(A.saveNiche(store, NOW, { posts: ["movie"] }), /Type at least one @handle/);
  await assert.rejects(A.saveNiche(store, NOW, { youtube: "made_up_yt" }), /Pick what it posts/);
  /* all three, YouTube with Laura's videos a day */
  const all = await A.saveNiche(store, NOW, { tiktok: "made_up_three", instagram: "made_up_three", youtube: "made-up-three", posts: ["stock"], perDay: 2, farm: false });
  assert.deepEqual(all.missing, []);
  const p3 = (await B.readPages(store)).find((p) => p.id === all.set);
  assert.deepEqual([p3.tiktok, p3.instagram, p3.youtube, B.freqClean(p3).youtube], ["made_up_three", "made_up_three", "made-up-three", 2]);
  assert.equal((await F.readSettings(store)).accounts.some((a) => a.id === "tiktok:made_up_three" && a.enabled), false, "posted by hand when the farm is unticked");
  /* the route needs a login and the sample saves nothing */
  const ADMIN = "made-up-admin-password", ORIGIN = "https://badscandal.com";
  const env = (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: "made-up-worker-token-0123456789", EDITS_WORKER_MODE: "mac" })[k];
  const call = async (path, cookie = true) => {
    const h = { origin: ORIGIN }; if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, NOW));
    const res = await handleEdits(new Request(ORIGIN + path, { method: "POST", headers: h, body: JSON.stringify({ tiktok: "made_up_route", posts: ["movie"] }) }),
      { env, prod: false, store: () => store, auth: () => memoryDesk(), now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
    return { s: res.status, j: await res.json().catch(() => null) };
  };
  assert.equal((await call("/api/edits/accounts/niche", false)).s, 401);
  assert.equal((await call("/api/edits/accounts/niche?sample=1")).j.sample, true);
  const ok = await call("/api/edits/accounts/niche");
  assert.equal(ok.s, 200);
  assert.deepEqual(ok.j.missing, ["instagram", "youtube"]);

  /* Home: the niche without YouTube is on the needs-you list, and its button opens + Add account for it */
  st.addAcc = null;
  const needs = H.homeNeeds();
  const line = needs.find((n) => /add a YouTube channel/.test(n.text));
  assert.equal(line.text, "Female power (English): add a YouTube channel");
  assert.equal(line.tone, "warn");
  assert.equal(line.go, 'data-acaddfor="pgmadeup0002|youtube"');
  assert.match(H.homeLiveHtml(), /data-acaddfor="pgmadeup0002\|youtube"><i><\/i><span>Female power \(English\): add a YouTube channel/);
  assert.equal(needs.filter((n) => /Movie edits: no/.test(n.text)).length, 0, "a complete niche needs nothing");
});

test("3. Going out: a niche with no YouTube channel shows an amber 'No YouTube channel yet' light; it never stops Laura completing it", () => {
  const page = { id: "pgmadeup0002", name: "x", family: "movie", styles: ["movie"], tiktok: "made_up_second", instagram: "", youtube: "", warming: [], retired: false };
  const rec = { name: "touchme__movie-dialogue__n1", state: "taken", song: "touchme", style: "movie-dialogue", taken: { page: page.id, pageName: "x", family: "movie", by: "Luke", at: NOW - 2 * H1, platforms: ["tiktok"] } };
  const seen = [{ page: page.id, platform: "tiktok", match: "exact", edit: rec.name, url: "https://www.tiktok.com/@made_up_second/video/1", day: "2026-12-08", bot: "Kevin", at: NOW - H1 }];
  const v = U.lightsFor(rec, page, seen, [], {}, [], NOW);
  const yt = v.lights.find((x) => x.platform === "youtube");
  assert.deepEqual([yt.state, yt.text], ["missing", "No YouTube channel yet: add it in Accounts"]);
  assert.equal(v.lights.find((x) => x.platform === "instagram").text, "No Instagram account", "TikTok and Instagram keep their grey line");
  assert.equal(v.green, true, "TikTok is up: the missing channel never blocks post_complete");
  /* a channel that exists but came after the take: no "Not going there" (nobody turns YouTube off for one video) */
  const later = U.lightsFor(rec, { ...page, youtube: "made-up-later" }, seen, [], {}, [], NOW).lights.find((x) => x.platform === "youtube");
  assert.deepEqual([later.state, later.text], ["none", "Sent before this YouTube channel was ready"]);
  /* the page: amber, never "No YouTube account"; the card is green once the rest is up */
  const { H, st } = edits();
  st.posts = { items: [], banks: [], groups: FAMS, pages: [page], taken: [{ id: rec.name, title: "A made-up video", page: page.id, takenAt: NOW - 2 * H1, by: "Luke", platforms: [{ platform: "tiktok", state: "posted", url: "https://www.tiktok.com/@made_up_second/video/1" }] }] };
  /* 9 Dec 2026: a video out everywhere it can go leaves Going out; the amber light shows while it is still going */
  assert.doesNotMatch(H.waitingHtml(), /gocard/);
  st.posts.taken[0].platforms[0].state = "waiting";
  const html = H.waitingHtml();
  assert.match(html, /<li class="golight l-missing"><i aria-hidden="true"><\/i><span class="gol"><b>YouTube<\/b><\/span><span class="got">No YouTube channel yet: add it in Accounts<\/span><\/li>/);
  assert.doesNotMatch(html, /No YouTube account/);
  assert.doesNotMatch(html, /gocard gogreen/, "still going out on TikTok");
  assert.match(read("hq.html"), /\.golight\.l-missing > i\{background:var\(--warn,#FBBF24\)\}/);
});

test("4. Laura oversees YouTube for every niche: she reports a niche with no channel (report_issue no_channel), never skips it; channel_access clears it", async () => {
  const laura = instructionsFor("Laura", DEFAULT_ROSTER);
  assert.match(laura, /every niche is three accounts: a TikTok and an Instagram, posted by HQ's iPhone farm, and a YouTube channel, posted by you\. You oversee YouTube for every niche/);
  assert.match(laura, /never skip it silently\. Report it with report_issue \(that page, type no_channel/);
  assert.match(laura, /Irish time/, "everything else about Laura stays");
  assert.match(laura, /post_complete only when every light is green/);
  const rt = TOOLS.find((t) => t.name === "report_issue");
  assert.ok(rt.inputSchema.properties.type.enum.includes("no_channel"));
  /* upload_queue: the how says it, and the niche without a channel carries missing_channel */
  const s = memoryDesk();
  const YT = { id: "pgyt000001", family: "movie", styles: ["movie"], name: "Made Up Movie", tiktok: "made_up_a", instagram: "made_up_a", youtube: "made-up-a", warming: [], freq: { youtube: 2 }, retired: false, access: { youtube: { state: "ok", by: "Laura", at: 1, handle: "made-up-a" } } };
  const BARE = { id: "pgbare0001", family: "stock", styles: ["stock"], name: "Made Up Bare", tiktok: "made_up_b", instagram: "made_up_b", youtube: "", warming: [], freq: {}, retired: false };
  await s.setJSON(B.PAGES_KEY, [YT, BARE]);
  await s.setJSON(B.PRESETS_KEY, []);
  const q = await U.uploadQueue(s, NOW, { bot: "Laura", secret: "made-up-secret" });
  assert.match(q.how, /^You oversee YouTube for every niche: a niche is three accounts, its TikTok and Instagram posted by the iPhone farm and its YouTube channel posted by you\./);
  assert.match(q.how, /report it with report_issue \(type no_channel, that page, no edit\)[^.]*never skip it silently/);
  assert.match(q.how, /Irish time/);
  const need = q.needs_channel.find((n) => n.page === BARE.id);
  assert.match(need.missing_channel, /report_issue with this page, type no_channel/);
  assert.equal(q.needs_channel.find((n) => n.page === YT.id), undefined);
  /* the report: amber, on Luke's list; channel_access ok with the new channel clears it */
  const r = await U.reportIssue(s, NOW, { bot: "Laura", page: BARE.id, type: "no_channel", note: "This niche has no YouTube channel yet" });
  assert.equal(r.saved, true); assert.equal(r.luke, true);
  assert.match(r.status, /amber in Accounts/);
  const open = async () => { const d = await s.get(U.ISSUES_KEY, { type: "json" }); return Array.isArray(d) ? d : (d && d.items) || []; };
  assert.equal((await open()).filter((i) => !i.fixedAt && i.type === "no_channel").length, 1);
  await U.setChannelAccess(s, NOW + H1, { bot: "Laura", page: BARE.id, channel: "@made-up-bare" });
  assert.equal((await open()).filter((i) => !i.fixedAt && i.type === "no_channel").length, 0, "cleared once she confirms the channel");
  /* in going_out the missing light is said, and next tells her to report it */
  assert.match(read("netlify/lib/uploads.mjs"), /Its niche has no YouTube channel yet: report_issue type no_channel/);
});

test("5. ?sample=1: complete niches and one missing its YouTube channel", () => {
  const list = Sample.sampleSetup().pages;
  const { H, st } = edits({ sample: true });
  st.setup = { pages: list, families: [{ key: "movie", label: "Movie edits" }, { key: "anime", label: "Anime Edits" }, { key: "stock", label: "Female power (English)" }], uploads: null };
  const ns = H.nicheList(st.setup.pages);
  assert.ok(ns.length >= 2);
  assert.ok(ns.some((n) => n.missing.length === 0), "a complete niche");
  const miss = ns.filter((n) => n.missing.length);
  assert.equal(miss.length, 1, "exactly one niche is missing something");
  assert.deepEqual([...miss[0].missing], ["youtube"]);
  assert.equal(miss[0].id, "pgsample02");
  st.farm = F.sample(NOW); st.sub = "farm";
  assert.match(H.accountsListHtml(st.farm), /Missing: add the YouTube channel/);
});
