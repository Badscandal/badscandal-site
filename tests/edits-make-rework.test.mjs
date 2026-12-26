import {requestCut,editor,DIRECT,statusOf,reviewed} from "./direct-fixture.mjs";
/* The Make rework (7 Dec 2026; the Make rework contract, sections 1 to 3). Luke: "I want to do away with the need for us
   to categorise things, things auto-categorised", "remove all the yellow warnings at the top", "Girl Power BR has
   suggested captions but we can also add a custom caption, or rotate through captions we don't like". What it pins:
   - groups: every edit is filed by its style (Movie edits · Female power (English)); POST groups sets a group's
     low-stock line (admin);
   - Make's body: a vibe maps to mood + genre; Mix makes one job per edit style; captions are one line per edit slot
     (an empty slot is "" = the Mac writes it), each at most 160 characters, never more slots than edits;
   - caption ideas: GET/POST ideas, POST ideas/skip (deduped, newest 500 kept), the poll's `ideas`, POST ideas/answer with
     the worker key only (409 "gone" when replaced or answered), the sample's made-up ideas;
   - the recipe's caption_by reaches the decision log;
   - the page: the caption lines (Next saves a skip and takes the next idea, Remove leaves the slot to the Mac, + Add my
     own, More ideas), Make's body carries the slots.
   Every line, id and name here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as E from "../netlify/lib/edits.mjs";
import * as I from "../netlify/lib/ideas.mjs";
import * as M from "../netlify/lib/moods.mjs";
import * as Sample from "../netlify/lib/edits-sample.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-07T15:00:00Z");
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const SONGS = ["loveyou", "touchme", "medaseubody"];
const clone = (x) => JSON.parse(JSON.stringify(x));
const envOf = (k) => ({ ADMIN_KEY: ADMIN, EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001", GOOGLE_SA_KEY: '{"client_email":"x@example.com","private_key":"made-up"}', EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac" })[k];
function fakeDrive() {
  const folders = SONGS.map((s, i) => ({ id: "FOLDERSONG000" + i, name: s }));
  return {
    async path(root, p) { return p === "0 Songs" ? "SONGSFOLDER001" : p === "1 Review" ? "REVIEWFOLDER01" : null; },
    async list() { return []; },
    async folders(id) { return id === "SONGSFOLDER001" ? folders : []; },
    async named(ids, name) { return name === "timings.json" ? folders.filter((f) => ids.includes(f.id)).map((f, i) => ({ id: "timings" + i, parents: [f.id] })) : []; },
    async move() {}, async readJSON() { return {}; }, async stream() { return new Response(""); },
  };
}
const LOGINS = memoryDesk();
async function call(path, { method = "GET", body, cookie = true, headers = {}, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST") h.origin = ORIGIN;
  if (method === "POST" && path === "/api/edits/jobs") body=requestCut(body);
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: envOf, prod: false, store: () => store, auth: () => LOGINS, drive: fakeDrive(), now: () => now, fetch: () => Promise.resolve(new Response("{}")), stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const post = (store, sub, body, o = {}) => call("/api/edits/" + sub, { method: "POST", body, store, ...o });
const worker = (store, sub, body, o = {}) => call("/api/edits/" + sub, { method: "POST", cookie: false, headers: AUTH, body, store, ...o });

/* ---------- groups ---------- */
test("groups: a job, a decision or a post is filed by its style; POST groups sets a group's line (0-100), Luke's login only", async () => {
  assert.deepEqual(E.GROUPS.map((g) => [g.key, g.label]), [["movie", "Movie edits"], ["anime", "Anime Edits"], ["stock", "Female power (English)"]]);
  /* 19 Dec 2026: Female power (Brazil) is gone from the groups; an edit made before still files under "lines" */
  for (const [style, g] of [["movie-dialogue", "movie"], ["movie-glow", "movie"], ["movie-retro", "movie"], ["movie-lyric", "movie"], ["movie-flow", "movie"], ["stock-badgirl", "stock"], ["gp-line", "lines"], ["vibe-wall", ""], ["", ""]]) assert.equal(E.groupOfStyle(style), g, style);
  assert.equal(E.groupOfJob({ editStyle: "girlpower" }), "lines");
  assert.equal(E.groupOfJob({ styles: ["stock-badgirl"] }), "stock");
  const store = memoryDesk();
  const r = await post(store, "groups", { group: "stock", threshold: 8 });
  assert.equal(r.s, 200, r.text); assert.deepEqual(r.j, { ok: true, group: { key: "stock", label: "Female power (English)", threshold: 8 } });
  assert.equal((await post(store, "groups", { group: "stock", threshold: 101 })).s, 400);
  assert.equal((await call("/api/edits/posts", { store })).j.groups.find((g) => g.key === "stock").threshold, 8);
  assert.equal((await call("/api/edits/groups", { method: "POST", cookie: false, body: { group: "stock", threshold: 1 }, store })).s, 401);
  assert.equal((await worker(store, "groups", { group: "stock", threshold: 1 })).s, 401, "the worker key can't");
  assert.deepEqual((await post(store, "groups?sample=1", { group: "stock", threshold: 1 })).j, { ok: false, sample: true, error: (await post(store, "groups?sample=1", {})).j.error });
});

/* ---------- Make's body ---------- */
test("vibes map to mood and genre (Drama keeps the song's own heartbreak or sensual); a vibe is for Movie edits only", () => {
  const v = (b, o) => E.validateJob({ song: "touchme", n: 2, ...b }, SONGS, o).job;
  const D = { editStyle: "dialogue", styles: ["movie-dialogue"] };
  assert.deepEqual([v({ ...D, vibe: "romance" }).mood, v({ ...D, vibe: "romance" }).genre], ["sensual", "romance"]);
  assert.deepEqual([v({ ...D, vibe: "heartbreak" }).mood, v({ ...D, vibe: "heartbreak" }).genre], ["heartbreak", "romance"]);
  const drama = v({ ...D, vibe: "drama" });
  assert.deepEqual([drama.mood, drama.genre, drama.vibe], ["", "drama", "drama"]);
  assert.deepEqual(E.jobSongMoods({ song: "touchme", editStyle: "dialogue", vibe: "drama" }), ["heartbreak", "sensual"]);
  assert.deepEqual([v({ ...D, vibe: "badass", song: "loveyou" }).mood, v({ ...D, vibe: "badass", song: "loveyou" }).genre], ["sexy", "romance"]);
  assert.throws(() => v({ ...D, vibe: "drama", song: "loveyou" }), /Love you doesn't fit Drama: it needs a heartbreak or sensual song\./);
  assert.throws(() => v({ ...D, vibe: "angry" }), E.EditsError);
  assert.throws(() => E.validateJob({ editStyle: "badgirl", vibe: "badass", song: "loveyou", mood: "sexy", genre: "femalepower", n: 2 }, SONGS, { codex:true, forDirect:true, workerStyles: ["badgirl"] }), /^EditsError: A vibe is for Movie edits only\.$/);
  assert.equal(E.jobLine({ ...v({ ...D, vibe: "drama" }), state: "waiting" }).split(" · ")[0], "Drama");
});

test("Mix: one job per edit style, the edits shared out over the looks that fit the vibe, song and Mac; fewer than one look fits is refused", () => {
  const two = E.validateJobs({ vibe: "heartbreak", look: "mix", song: "touchme", n: 5 }, SONGS, { codex:true, forDirect:true, workerStyles: ["dialogue", "lyric", "flow"] }).jobs;
  assert.deepEqual(two.map((j) => [j.editStyle, j.styles.join("+"), j.n]), [["dialogue", "movie-dialogue+movie-glow", 3], ["lyric", "movie-lyric", 1], ["flow", "movie-flow", 1]]);
  assert.ok(two.every((j) => j.vibe === "heartbreak" && j.mood === "heartbreak" && j.genre === "romance"));
  const one = E.validateJobs({ vibe: "badass", look: "mix", song: "loveyou", n: 4 }, SONGS, { codex:true, forDirect:true, workerStyles: ["dialogue"] }).jobs;
  assert.deepEqual(one.map((j) => [j.editStyle, j.styles.join("+"), j.n]), [["dialogue", "movie-dialogue+movie-glow", 4]]);
  const single = E.validateJobs({ vibe: "heartbreak", editStyle: "dialogue", styles: ["movie-glow"], song: "touchme", n: 2 }, SONGS).jobs;
  assert.equal(single.length, 1);
  assert.throws(() => E.validateJobs({ vibe: "badass", look: "mix", song: "touchme", n: 2 }, SONGS, { codex:true, forDirect:true, workerStyles: ["dialogue"] }), E.EditsError, "no look fits Touch Me as Bad ass");
});

test("POST jobs with Mix answers every job made (jobs), each stamped with its group; the doorbell rings once", async () => {
  const store = memoryDesk();
  await store.setJSON(E.BEAT, { styles: ["dialogue", "lyric"], at: NOW });
  const r = await post(store, "jobs", { vibe: "heartbreak", look: "mix", song: "touchme", n: 6 });
  assert.equal(r.s, 200, r.text);
  assert.equal(r.j.jobs.length, 2);
  assert.equal(r.j.job.id, r.j.jobs[0].id);
  assert.deepEqual(r.j.jobs.map((j) => [j.editStyle, j.n, j.group, j.groupLabel]), [["dialogue", 4, "movie", "Movie edits"], ["lyric", 2, "movie", "Movie edits"]]);
  assert.equal((await store.list({ prefix: "jobs/" })).blobs.length, 2);
});

test("captions: one line per edit slot; an empty slot is \"\" (the Mac writes it), trailing empties dropped; at most 160 characters; never more slots than edits; Female power (English) only", () => {
  assert.equal(E.CAPTION_MAX, 160);
  assert.deepEqual(E.cleanCaptions(["  first  line ", "", "third\nline", "", ""], 5), ["first line", "", "third line"]);
  assert.equal(E.cleanCaptions(["", " "], 3), undefined, "only empties: none sent");
  assert.equal(E.cleanCaptions(undefined, 3), undefined);
  assert.throws(() => E.cleanCaptions(["x".repeat(161)], 3), /^EditsError: Each caption: at most 160 characters\.$/);
  assert.throws(() => E.cleanCaptions(["a", "b", "c", "d"], 3), /^EditsError: More captions than edits: 4 lines for 3 edits\.$/);
  assert.throws(() => E.cleanCaptions("a line", 3), /^EditsError: Captions: a list of lines\.$/);
  assert.throws(() => E.cleanCaptions([5], 3), /^EditsError: Captions: each one is a line of words\.$/);
  const OK = { codex:true, forDirect:true, workerStyles: ["dialogue", "badgirl"] };
  const bg = E.validateJob({ editStyle: "badgirl", song: "loveyou", mood: "sexy", genre: "femalepower", n: 3, captions: ["a made-up line", "", "another made-up line"] }, SONGS, OK).job;
  assert.deepEqual(bg.captions, ["a made-up line", "", "another made-up line"]);
  assert.equal(E.jobLine({ ...bg, state: "waiting" }).includes("2 lines of yours"), true);
  /* 19 Dec 2026: Female power (Brazil) is gone: its job is refused as an unknown edit style, even if an old Mac still lists it */
  assert.throws(() => E.validateJob({ editStyle: "girlpower", n: 2, captions: ["uma linha inventada"] }, SONGS, { ...OK, workerStyles: ["dialogue", "badgirl", "girlpower"] }), /^EditsError: /);
  assert.throws(() => E.validateJob({ editStyle: "dialogue", styles: ["movie-dialogue"], vibe: "heartbreak", song: "touchme", n: 2, captions: ["x"] }, SONGS, OK), /^EditsError: Captions are for Female power \(English\) only\.$/);
});

/* ---------- caption ideas ---------- */
test("ideas: Luke asks (one open request per family, 1-20, default 10), reads it back with his dislikes; a skip is deduped (case and spaces) and the newest 500 kept", async () => {
  const store = memoryDesk();
  assert.deepEqual((await call("/api/edits/ideas?family=badgirl", { store })).j, { request: null, dislikes: [] });
  const a = await post(store, "ideas", { family: "badgirl" });
  assert.equal(a.s, 200, a.text);
  assert.match(a.j.request.id, /^i[a-z0-9]{6,20}$/);
  assert.deepEqual([a.j.request.n, a.j.request.state, a.j.request.lines], [10, "waiting", []]);
  const b = await post(store, "ideas", { family: "badgirl", n: 4 }, { now: NOW + 1000 });
  assert.notEqual(b.j.request.id, a.j.request.id, "the waiting one is replaced");
  assert.equal((await call("/api/edits/ideas?family=badgirl", { store })).j.request.id, b.j.request.id);
  for (const n of [0, 21, 2.5, "lots"]) assert.equal((await post(store, "ideas", { family: "badgirl", n })).s, 400, String(n));
  assert.equal((await post(store, "ideas", { family: "movie", n: 3 })).s, 400);
  assert.equal((await call("/api/edits/ideas?family=nope", { store })).s, 400);
  await post(store, "ideas/skip", { family: "badgirl", line: "A made-up  line" });
  const dup = await post(store, "ideas/skip", { family: "badgirl", line: "  a MADE-UP line " });
  assert.deepEqual(dup.j, { ok: true, dislikes: 1 });
  assert.deepEqual((await call("/api/edits/ideas?family=badgirl", { store })).j.dislikes, ["a MADE-UP line"]);
  assert.equal((await post(store, "ideas/skip", { family: "badgirl", line: "" })).s, 400);
  assert.equal((await post(store, "ideas/skip", { family: "badgirl", line: "x".repeat(161) })).s, 400);
  /* the keep: 500 */
  const big = memoryDesk();
  await big.setJSON("ideas/journal/dislikes.json", [...Array(500)].map((_, i) => ({ line: "linha " + i, at: i })));
  assert.deepEqual(await I.skipIdea(big, { family: "journal", line: "linha nova" }, NOW), { ok: true, dislikes: 500 });
  const kept = await big.get("ideas/journal/dislikes.json", { type: "json" });
  assert.deepEqual([kept[0].line, kept.at(-1).line], ["linha 1", "linha nova"]);
  assert.equal((await I.readIdeas(big, "journal")).dislikes.length, 200, "GET shows the newest 200");
  /* no login: 401 */
  assert.equal((await call("/api/edits/ideas?family=badgirl", { store, cookie: false })).s, 401);
});

test("ideas: the poll hands the waiting requests over (oldest first, with dislikes and approved lines); the answer takes the worker key only; a replaced or answered request is 409 gone", async () => {
  const store = memoryDesk();
  const gp = (await post(store, "ideas", { family: "journal", n: 3 }, { now: NOW })).j.request;
  const bg = (await post(store, "ideas", { family: "badgirl", n: 2 }, { now: NOW + 5 })).j.request;
  await post(store, "ideas/skip", { family: "badgirl", line: "a made-up line nobody liked" });
  const p = await worker(store, "poll", { worker: "mac-mini", v: 2, free: true });
  assert.equal(p.s, 200, p.text);
  assert.deepEqual(p.j.ideas.map((x) => [x.id, x.family, x.n]), [[gp.id, "journal", 3], [bg.id, "badgirl", 2]]);
  assert.deepEqual(p.j.ideas[1].dislikes, ["a made-up line nobody liked"]);
  assert.deepEqual(p.j.ideas[1].used, []);
  /* Luke's login can't answer; no key can't */
  assert.equal((await post(store, "ideas/answer", { id: bg.id, lines: ["x"] })).s, 401);
  assert.equal((await call("/api/edits/ideas/answer", { method: "POST", cookie: false, body: { id: bg.id, lines: ["x"] }, store })).s, 401);
  const ans = await worker(store, "ideas/answer", { id: bg.id, lines: ["  one made-up line ", "", "One made-up line", "x".repeat(161), "A made-up line nobody liked", 7, "two made-up line"] });
  assert.equal(ans.s, 200, ans.text);
  assert.deepEqual([ans.j.request.state, ans.j.request.lines], ["done", ["one made-up line", "two made-up line"]], "trimmed; empties, repeats, too long, dislikes and non-strings dropped");
  assert.equal((await worker(store, "ideas/answer", { id: bg.id, lines: ["again"] })).j.code, "gone");
  assert.equal((await worker(store, "ideas/answer", { id: bg.id, lines: ["again"] })).s, 409);
  assert.equal((await worker(store, "ideas/answer", { id: "inothere000", lines: ["x"] })).s, 409);
  assert.equal((await worker(store, "ideas/answer", { id: "bad id", lines: ["x"] })).s, 404);
  const f = await worker(store, "ideas/answer", { id: gp.id, error: "Claude is logged out" });
  assert.deepEqual([f.j.request.state, f.j.request.error], ["failed", "Claude is logged out"]);
  assert.deepEqual((await worker(store, "poll", { worker: "mac-mini", v: 2, free: true })).j.ideas, [], "nothing waits");
  assert.deepEqual((await call("/api/edits/ideas?family=badgirl", { store })).j.request.lines, ["one made-up line", "two made-up line"]);
  /* a new request replaces one the Mac is still writing: its late answer is gone */
  const r1 = (await post(store, "ideas", { family: "badgirl", n: 2 })).j.request;
  await post(store, "ideas", { family: "badgirl", n: 2 }, { now: NOW + 9 });
  assert.equal((await worker(store, "ideas/answer", { id: r1.id, lines: ["late"] })).s, 409);
});

test("ideas: an ideas store that fails never fails the poll; the sample shows made-up ideas and saves nothing", async () => {
  const store = memoryDesk();
  const real = store.get.bind(store);
  store.get = async (k, o) => { if (String(k).startsWith("ideas/")) throw new Error("the store is down"); return real(k, o); };
  const p = await worker(store, "poll", { worker: "mac-mini", v: 2, free: true });
  assert.equal(p.s, 200, p.text); assert.deepEqual(p.j.ideas, []);
  store.get = real;
  const s = memoryDesk();
  const bg = (await call("/api/edits/ideas?family=badgirl&sample=1", { store: s })).j;
  assert.equal(bg.sample, true); assert.equal(bg.request.state, "done"); assert.equal(bg.request.lines.length, 12);
  assert.ok(bg.request.lines.every((l) => l.length <= 160));
  assert.equal((await call("/api/edits/ideas?family=journal&sample=1", { store: s })).j.request.family, "journal");
  /* 19 Dec 2026: Female power (Brazil) is gone: the sample answers Female power (English) for it, as for any unknown family */
  assert.equal((await call("/api/edits/ideas?family=girlpower&sample=1", { store: s })).j.request.family, "badgirl");
  assert.equal(s._map.size, 0);
});

test("the recipe's caption_by (luke | mac) is kept and reaches the decision log's learning fields", () => {
  assert.equal(E.cleanRecipe({ id: "loveyou__stock-badgirl__0a1b2c3d", style: "stock-badgirl", caption_by: "luke" }).caption_by, "luke");
  assert.equal(E.cleanRecipe({ id: "gp__gp-line__0a1b2c3d", style: "gp-line", caption_by: "mac" }).caption_by, "mac");
  const src = readFileSync(new URL("../netlify/lib/edits.mjs", import.meta.url), "utf8");
  const learn = src.slice(src.indexOf("function learnFields"), src.indexOf("export function cleanRecipe"));
  assert.match(learn, /r\.caption_by === "luke" \|\| r\.caption_by === "mac" \? \{ caption_by: r\.caption_by \} : \{\}/);
});

/* ---------- the page: the caption lines ---------- */
function page({ sample = false, answer } = {}) {
  const JS = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  const mem = {}, posts = [];
  const doc = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.HQ = { sample, postJSON: (url, body) => { posts.push({ url, body: clone(body) }); return Promise.resolve(answer ? answer(url, body) : { s: 200, j: { ok: true } }); } };
  const ctx = { window: win, document: doc, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, x) => { mem[k] = String(x); } }, fetch: () => new Promise(() => {}),
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, String, Number, Object, Array, Promise, parseInt, isNaN };
  win.document = doc; win.fetch = ctx.fetch;
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  return { P: win.HQEdits, posts };
}
const OV = () => ({ ...Sample.sampleOverview(NOW), drive: { ok: true }, mode: "mac",
  songs: [{ slug: "loveyou", title: "Love You" }, { slug: "touchme", title: "Touch Me" }],
  moods: M.MOODS, songMoods: M.SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES, captions: E.CAPTIONS, models: E.MODELS, langs: E.LANGS, maxEdits: 50,
  vibes: E.VIBES, looks: E.LOOKS, captionMax: 160, worker: { online: true, styles: ["dialogue", "badgirl"], library: {} } });
const btn = (attr, v) => ({ getAttribute: (k) => (k === attr ? String(v) : null), hasAttribute: (k) => k === attr });
function withIdeas(P, fam, lines) {
  const I2 = P.ideasOf(fam);
  I2.loaded = true; I2.request = { id: "isample01", family: fam, n: lines.length, state: "done", lines, error: "" };
}

test("page: the caption lines fill from the ideas (one per edit); Next skips a line (saved as don't like) and takes the next idea; Remove leaves the slot to the Mac", async () => {
  const { P, posts } = page();
  const ov = OV();
  P.state().overview = ov; P.state().mk = { group: "stock", n: 3 };
  withIdeas(P, "badgirl", ["made-up idea one", "made-up idea two", "made-up idea three", "made-up idea four"]);
  const html = P.makeHtml(ov, P.state().mk);
  assert.match(html, /data-mksec="captions"/);
  assert.equal((html.match(/class="mkcap"/g) || []).length, 3, "one line per edit");
  assert.match(html, /<span class="mkcapn">1<\/span>made-up idea one/);
  assert.match(html, /data-capnext="0">Next<\/button><button type="button" class="copybtn" data-capedit="0">Edit<\/button>/);
  assert.match(html, /\+ Add my own<\/button><button type="button" class="copybtn" data-capmore="1">More ideas</);
  assert.deepEqual(clone(P.makeBody(ov, P.state().mk).captions), ["made-up idea one", "made-up idea two", "made-up idea three"]);
  /* Next on line 1: the skip is saved, the fourth idea takes its place */
  P.capTap(btn("data-capnext", 0));
  assert.deepEqual(posts[0], { url: "/api/edits/ideas/skip", body: { family: "badgirl", line: "made-up idea one" } });
  assert.deepEqual(clone(P.makeBody(ov, P.state().mk).captions), ["made-up idea four", "made-up idea two", "made-up idea three"]);
  /* Next with no ideas left: the slot is the Mac's ("") and it says so */
  P.capTap(btn("data-capnext", 1));
  assert.deepEqual(clone(P.makeBody(ov, P.state().mk).captions), ["made-up idea four", "", "made-up idea three"]);
  assert.match(P.makeHtml(ov, P.state().mk), /No more ideas right now/);
  /* Remove the last line: trailing empty slots are left off the body */
  P.capTap(btn("data-capdel", 2));
  assert.deepEqual(clone(P.makeBody(ov, P.state().mk).captions), ["made-up idea four"]);
  assert.match(P.makeHtml(ov, P.state().mk), /2 more edits: the Mac mini writes their lines\./);
  /* the body passes the server */
  assert.doesNotThrow(() => E.validateJob(P.makeBody(ov, P.state().mk), SONGS, { codex:true, forDirect:true, workerStyles: ["badgirl"] }));
});

test("page: + Add my own opens a box in the first empty slot; More ideas posts ideas {family, n}; the sample asks nothing", async () => {
  const { P, posts } = page({ answer: (url) => (url.endsWith("/ideas") ? { s: 200, j: { ok: true, request: { id: "inew000001", family: "badgirl", n: 5, state: "waiting", lines: [] } } } : { s: 200, j: { ok: true } }) });
  const ov = OV();
  P.state().overview = ov; P.state().mk = { group: "stock", n: 2 };
  withIdeas(P, "badgirl", []);
  P.makeHtml(ov, P.state().mk);
  P.capTap(btn("data-capadd", 1));
  const html = P.makeHtml(ov, P.state().mk);
  assert.match(html, /<textarea id="mkcapin" data-capin="0" maxlength="160"/);
  assert.match(html, /data-capok="0">Use this line</);
  P.capTap(btn("data-capmore", 1));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(posts.at(-1), { url: "/api/edits/ideas", body: { family: "badgirl", n: 5 } });
  assert.match(P.makeHtml(ov, P.state().mk), /Writing ideas…/);
  const s = page({ sample: true });
  s.P.state().overview = ov; s.P.state().mk = { group: "stock", n: 2 };
  assert.equal(await s.P.askIdeas("badgirl", 5), false);
  assert.equal(s.posts.length, 0);
});

test("page: no Styles area, no banner at the top of Make; an old saved 'styles' place opens Farm's Calendar", () => {
  const { P } = page();
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /data-farea="styles"|function stylesHtml/);
  P.state().sub = "make"; P.state().overview = { ...OV(), drive: { ok: false, why: "Drive isn't connected." } };
  assert.doesNotMatch(P.topHtml(), /edwarn|edlowline/, "nothing at the top");
  assert.match(P.makeHtml(P.state().overview, { group: "movie" }), /<p class="ednote edwarn" role="status">Drive isn&#39;t connected\.<\/p>/, "said inside the card, where it blocks");
  /* 26 Dec 2026 (HQ is Farm only): intended, the Library (Post › Ready) is gone; an old Styles link opens the Calendar */
  P.setArea("styles");
  assert.equal(P.state().sub, "sched");
});

/* 7 Dec 2026 (Luke: "in the jobs section it says no more romantic films tonight let's remove that error right now") */
test("Jobs never say a genre ran out of films tonight (old jobs too); other notes stay", () => {
  const base = { id: "jx", editStyle: "dialogue", song: "touchme", mood: "sensual", genre: "romance", n: 3, updatedAt: "2026-12-07T10:00:00.000Z" };
  const done = E.jobView({ ...base, state: "done", error: "Made 1 of 3: no unused romance film left tonight",
    notes: [{ level: "red", text: "Made 1 of 3: no unused romance film left tonight.", at: 1 }, { level: "yellow", text: "Add films: romance is running out.", at: 1 }, { level: "red", text: "1 edit failed its checks.", at: 1 }] });
  assert.deepEqual(done.notes.map((n) => n.text), ["1 edit failed its checks."]);
  const zero = E.jobView({ ...base, state: "done", error: "Made 0 of 3: no unused romance film left tonight", notes: [] });
  assert.deepEqual(zero.notes, []);
  const failed = E.jobView({ ...base, state: "failed", error: "No romance film left tonight: made 0.", notes: [] });
  assert.doesNotMatch(failed.words, /tonight/);
});
