/* HQ › Social Farm › Edits: styles (presets), pages, low stock and the posted status (stage C, 5 Dec 2026).
   Luke: "yes they can log the was it posted, start with c and then do A". Spec:
   docs/superpowers/specs/2026-12-05-hq-style-banks-design.md. The lib: netlify/lib/banks.mjs (pure: store + clock in).
   The Blob store is the in-memory desk; every name and handle is made up (example_page, Sample Fan Page). */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../netlify/lib/banks.mjs";
import { EditsError } from "../netlify/lib/edits.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-05T15:00:00Z"); /* 12:00 in São Paulo */
const H = 3600000;
const HB = { mood: "heartbreak", genre: "romance", editStyle: "dialogue" };
const no = async (p, re, status = 400) => assert.rejects(p, (e) => e instanceof EditsError && e.status === status && re.test(e.message), String(re));
const noSync = (fn, re) => assert.throws(fn, (e) => e instanceof EditsError && e.status === 400 && re.test(e.message), String(re));

test("the constants: two families (Movie edits, Stock edits), Make's six options, threshold 5, Luke and Lilian, 48 h; everyone logged in is an admin under C", () => {
  /* 7 Dec 2026 (Make rework): intended change, the families are the three GROUPS now, named as Make's cards name them
     ("Female power (English)"); the keys stay, so every saved page keeps its family.
     19 Dec 2026: Female power (Brazil) (family "lines") is gone from the families and the groups */
  assert.deepEqual(B.FAMILIES, [{ key: "movie", label: "Movie edits", editStyles: ["dialogue", "lyric", "flow"] }, { key: "anime", label: "Anime Edits", editStyles: ["anime"] }, { key: "stock", label: "Female power (English)", editStyles: ["badgirl", "journal"] },
    /* 2 Jan 2027: + the two upload categories (no edit style) */
    { key: "couples", label: "Couples & romance", editStyles: [], upload: true }, { key: "memes", label: "Memes", editStyles: [], upload: true }]);
  assert.deepEqual(B.GROUPS.map((g) => [g.key, g.label]), [["movie", "Movie edits"], ["anime", "Anime Edits"], ["stock", "Female power (English)"], ["couples", "Couples & romance"], ["memes", "Memes"]]);
  assert.deepEqual(B.PRESET_FIELDS, ["mood", "genre", "editStyle", "styles", "caption", "couple"]);
  assert.equal(B.DEFAULT_THRESHOLD, 5);
  assert.deepEqual(B.POSTERS, ["Luke", "Lilian"]);
  assert.equal(B.RED_MS, 48 * 3600000);
  /* 5 Dec 2026 (stage A1, separate logins): isAdmin takes the login (people.mjs who); a creator or no login is not */
  assert.equal(B.isAdmin({ name: "Luke", role: "admin" }), true);
  assert.equal(B.isAdmin({ name: "Sample Creator", role: "creator" }), false);
  assert.equal(B.isAdmin(null), false);
  assert.deepEqual(B.monthsBetween(Date.parse("2026-10-20T00:00:00Z"), Date.parse("2026-12-05T00:00:00Z")), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(B.monthsBetween(Date.parse("2026-12-30T00:00:00Z"), Date.parse("2027-01-02T00:00:00Z")), ["2026-12", "2027-01"]);
});

/* ---------- styles ---------- */
test("a style: created with an id, its fields cleaned like Make's (look defaults to the edit style's first, couple on, no captions on a dialogue scene), threshold 5", async () => {
  const s = memoryDesk();
  const p = await B.savePreset(s, NOW, { family: "movie", name: "  Movie edits 1 ", fields: HB });
  assert.match(p.id, /^p[a-z0-9]{6,20}$/);
  assert.equal(p.name, "Movie edits 1");
  assert.deepEqual(p.fields, { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true });
  assert.equal(p.threshold, 5); assert.equal(p.retired, false); assert.equal(p.family, "movie");
  assert.deepEqual(await B.readPresets(s), [p]);
  /* Song only gets Lyrics by default; One line can be picked; couple can be off */
  const l = await B.savePreset(s, NOW + 1, { family: "movie", name: "Movie edits 2", fields: { mood: "sensual", genre: "drama", editStyle: "lyric", caption: "line", couple: false }, threshold: 0 });
  assert.deepEqual(l.fields, { mood: "sensual", genre: "drama", editStyle: "lyric", styles: ["movie-lyric"], caption: "line", couple: false });
  assert.equal(l.threshold, 0);
  /* 6 Dec 2026 (Social Farm UI overhaul): intended change, a word is said once ("Dialogue scene" was there twice) */
  assert.equal(B.presetLine(p), "Dialogue scene · Heartbreak · Romance · Couple only");
  assert.equal(B.presetLine(l), "Song only · Sensual · Drama · One line · Any scene");
});

test("a style is checked with Make's sentences, except the song/mood fit and the Mac's readiness (those wait for Make)", async () => {
  const s = memoryDesk();
  const make = (fields, o = {}) => B.savePreset(s, NOW, { family: "movie", name: "Movie edits 9", fields, ...o });
  await no(make({ ...HB, grade: "warm" }), /^Unknown setting: grade\. Nothing was saved\.$/);
  await no(make({ ...HB, mood: "angry" }), /^Mood: Sensual, Sexy or Heartbreak\.$/);
  await no(make({ ...HB, genre: "tv" }), /^Genre: Romance, Drama, Anime Edits or Female power \(English\)\.$/);
  await no(make({ ...HB, editStyle: "club" }), /^Edit style: Dialogue scene, Song only, Female power \(English\), Flow edit, Anime Edits or Her photos & videos\.$/); /* 11 Dec 2026: + Her photos & videos (edit style journal, part of Female power (English)) */
  await no(make({ mood: "sexy", genre: "romance", editStyle: "lyric" }), /^Song only isn't made for a sexy mood\.$/);
  await no(make({ ...HB, styles: ["movie-lyric"] }), /^Song only isn't part of Dialogue scene\.$/);
  /* 6 Dec 2026: Bad girl (Female power) is a Stock edits style: never in Movie edits, never carries a couple */
  await no(make({ mood: "sexy", genre: "femalepower", editStyle: "badgirl" }), /^Female power \(English\) isn't part of Movie edits\.$/);
  const bg = await B.savePreset(memoryDesk(), NOW, { family: "stock", name: "Female power (English) 1", fields: { mood: "sexy", genre: "femalepower", editStyle: "badgirl", couple: false } });
  assert.deepEqual(bg.fields, { mood: "sexy", genre: "femalepower", editStyle: "badgirl", styles: ["stock-badgirl"] });
  assert.equal(B.presetLine(bg), "Female power (English) · Sexy");
  await no(B.savePreset(s, NOW, { family: "stock", name: "Female power (English) 2", fields: { mood: "sensual", genre: "femalepower", editStyle: "badgirl" } }), /^Female power \(English\) isn't made for a sensual mood\.$/);
  await no(make({ ...HB, caption: "lyrics" }), /^Dialogue scene has no captions: leave captions out\.$/);
  await no(make({ mood: "heartbreak", genre: "romance", editStyle: "lyric", caption: "karaoke" }), /^Captions: Lyrics, One line, None or Mix\.$/);
  for (const t of [-1, 101, 2.5, "lots"]) await no(make(HB, { threshold: t }), /^Low-stock warning: a whole number from 0 to 100 \(0 = never warn\)\.$/);
  await no(B.savePreset(s, NOW, { family: "flow", name: "Flow 1", fields: HB }), /^Family: Movie edits, Anime Edits, Female power \(English\), Couples & romance or Memes\.$/ /* 7 Dec 2026 (Make rework): the groups' names */);
  await no(make(HB, { name: "x" }), /^The style's name: 2 to 40 characters\.$/);
  await no(make(HB, { name: "x".repeat(41) }), /^The style's name: 2 to 40 characters\.$/);
  /* an edit style a family doesn't have is refused (a made-up second family for the test) */
  B.FAMILIES.push({ key: "flow", label: "Flow edits", editStyles: ["dialogue"] });
  try { await no(B.savePreset(s, NOW, { family: "flow", name: "Flow 1", fields: { mood: "heartbreak", genre: "romance", editStyle: "lyric" } }), /^Song only isn't part of Flow edits\.$/); }
  finally { B.FAMILIES.pop(); }
  assert.equal(await s.get(B.PRESETS_KEY), null, "nothing was saved by a refusal");
  /* Song only is saved even before the Mac can make it; the song is picked at Make */
  assert.ok(await make({ mood: "heartbreak", genre: "romance", editStyle: "lyric" }));
});

test("styles: one live name per name (any case), renamed and edited in place, the family never changes, retired and brought back", async () => {
  const s = memoryDesk();
  const a = await B.savePreset(s, NOW, { family: "movie", name: "Movie edits 1", fields: HB });
  await no(B.savePreset(s, NOW, { family: "movie", name: "movie EDITS 1", fields: HB }), /^There is already a style called movie EDITS 1\.$/);
  const b = await B.savePreset(s, NOW + 1, { family: "movie", name: "Movie edits 2", fields: { ...HB, mood: "sensual", styles: ["movie-glow"] } });
  await no(B.savePreset(s, NOW, { id: b.id, name: "Movie edits 1" }), /^There is already a style called Movie edits 1\.$/);
  await no(B.savePreset(s, NOW, { id: b.id, family: "flow" }), /^A style stays in its family: retire it and make a new one\.$/);
  await no(B.savePreset(s, NOW, { id: "pnothere000", name: "Ghost" }), /^That style isn't on HQ any more\.$/, 404);
  const renamed = await B.savePreset(s, NOW + 5, { id: b.id, name: "Movie edits 2b", threshold: 3 });
  assert.equal(renamed.name, "Movie edits 2b"); assert.equal(renamed.threshold, 3);
  assert.deepEqual(renamed.fields.styles, ["movie-glow"], "fields not sent are kept");
  assert.equal(renamed.createdAt, b.createdAt); assert.equal(renamed.updatedAt, new Date(NOW + 5).toISOString());
  /* retired: its name is free for a new style; bringing it back while the name is taken is refused */
  const r = await B.retirePreset(s, NOW + 6, { id: a.id, retired: true });
  assert.equal(r.retired, true);
  const c = await B.savePreset(s, NOW + 7, { family: "movie", name: "Movie edits 1", fields: HB });
  await no(B.retirePreset(s, NOW + 8, { id: a.id, retired: false }), /^There is already a style called Movie edits 1: rename one first\.$/);
  await B.retirePreset(s, NOW + 8, { id: c.id, retired: true });
  assert.equal((await B.retirePreset(s, NOW + 9, { id: a.id, retired: false })).retired, false);
  await no(B.retirePreset(s, NOW, { id: a.id }), /^Retire it or bring it back\?/);
  assert.equal((await B.readPresets(s)).length, 3);
});

/* ---------- pages ---------- */
test("pages: a name, a family, optional handles (the @ is dropped), run by (free text); one live handle per platform", async () => {
  const s = memoryDesk();
  const p = await B.savePage(s, NOW, { family: "movie", name: "Sample Fan Page", tiktok: "@example_page", instagram: "example_page", runBy: "Luke" });
  assert.match(p.id, /^pg[a-z0-9]{6,20}$/);
  assert.deepEqual([p.tiktok, p.instagram, p.runBy, p.family, p.retired], ["example_page", "example_page", "Luke", "movie", false]);
  const bare = await B.savePage(s, NOW, { family: "movie", name: "No Handle Page", tiktok: "", instagram: "", runBy: "" });
  assert.deepEqual([bare.tiktok, bare.instagram], ["", ""]);
  await no(B.savePage(s, NOW, { family: "movie", name: "Second Sample Page", tiktok: "EXAMPLE_PAGE" }), /^@EXAMPLE_PAGE on TikTok is already Sample Fan Page\.$/);
  await no(B.savePage(s, NOW, { family: "movie", name: "Second Sample Page", instagram: "@example_page" }), /^@example_page on Instagram is already Sample Fan Page\.$/);
  await no(B.savePage(s, NOW, { family: "movie", name: "Second Sample Page", tiktok: "bad handle!" }), /^TikTok handle: letters, digits, dots and underscores, 2 to 30 characters \(the @ is optional\)\.$/);
  await no(B.savePage(s, NOW, { family: "movie", name: "Second Sample Page", instagram: "x" }), /^Instagram handle:/);
  await no(B.savePage(s, NOW, { family: "movie", name: "sample fan page" }), /^There is already a page called sample fan page\.$/);
  await no(B.savePage(s, NOW, { family: "flow", name: "Flow Page" }), /^Family: Movie edits, Anime Edits, Female power \(English\), Couples & romance or Memes\.$/ /* 7 Dec 2026 (Make rework): the groups' names */);
  const two = await B.savePage(s, NOW, { family: "movie", name: "Second Sample Page", tiktok: "example_page_two", runBy: "Lilian " + "x".repeat(60) });
  assert.equal(two.runBy.length, 40);
  /* an edit keeps what it doesn't send; "" clears a handle; the family is fixed */
  const ed = await B.savePage(s, NOW + 1, { id: two.id, instagram: "example_page_two" });
  assert.deepEqual([ed.tiktok, ed.instagram, ed.name], ["example_page_two", "example_page_two", "Second Sample Page"]);
  assert.equal((await B.savePage(s, NOW + 2, { id: two.id, tiktok: "" })).tiktok, "");
  await no(B.savePage(s, NOW, { id: two.id, family: "flow" }), /^A page stays in its family/);
  await no(B.savePage(s, NOW, { id: "pgnothere000" }), /^That page isn't on HQ any more\.$/, 404);
  /* retired: its handle is free; bringing it back while the handle is taken is refused */
  await B.retirePage(s, NOW + 3, { id: p.id, retired: true });
  const taker = await B.savePage(s, NOW + 4, { family: "movie", name: "New Sample Page", tiktok: "example_page" });
  await no(B.retirePage(s, NOW + 5, { id: p.id, retired: false }), /^@example_page on TikTok is already New Sample Page\.$/);
  await B.retirePage(s, NOW + 5, { id: taker.id, retired: true });
  assert.equal((await B.retirePage(s, NOW + 6, { id: p.id, retired: false })).retired, false);
});

/* ---------- low stock ---------- */
/* 7 Dec 2026 (Make rework): intended change. Low stock is per GROUP now (Luke: "the low-stock threshold per group set in
   Post"); an edit is counted under the group of its style. A group's line is what Post saved (banks/groups.json), else,
   migrated on read, the highest line of that family's live old styles, else 5. The old styles stay stored, untouched. */
test("low stock: per group (by the edit's style, else its old style's family); the line migrates from the old styles on read; 0 never warns; ready == line is not low", async () => {
  const presets = [
    { id: "pa000001", name: "Movie edits 1", family: "movie", threshold: 5, retired: false },
    { id: "pb000001", name: "Movie edits 2", family: "movie", threshold: 12, retired: true },
    { id: "pc000001", name: "Female power (English) 1", family: "stock", threshold: 3, retired: false },
  ];
  const rec = (o, state = "ready") => ({ name: "x", state, ...o });
  const records = [...Array(5)].map(() => rec({ style: "movie-dialogue" })).concat([rec({ style: "movie-flow" }), rec({ presetId: "pa000001" }), rec({ style: "stock-badgirl" }), rec({ style: "stock-badgirl" }, "taken"),
    rec({ style: "anime-flow" }, "uploading"), rec({}), rec({ presetId: "pgone0001" }), rec({ presetId: "pc000001" }), rec({ group: "anime", style: "" })]);
  const counts = B.readyCounts(records, presets);
  assert.deepEqual(counts, { unsorted: 2, movie: 7, anime: 1, stock: 2, couples: 0, memes: 0 }, "by style, then old style's family, then a group set by hand; taken and uploads don't count");
  assert.deepEqual(B.groupsFrom(null, presets).map((g) => [g.key, g.threshold]), [["movie", 5], ["anime", 0], ["stock", 3], ["couples", 0], ["memes", 0]], "the line: the live old styles' highest (retired ones ignored), else 5 (Anime Edits: 0)");
  assert.deepEqual(B.groupsFrom(null, []).map((g) => g.threshold), [5, 0, 5, 0, 0], "no old styles: 5 (Anime Edits and the upload categories: 0)");
  assert.deepEqual(B.groupsFrom({ thresholds: { movie: 0, anime: 2 } }, presets).map((g) => g.threshold), [0, 2, 3, 0, 0], "a saved line wins");
  /* 19 Dec 2026: the second low group is Anime Edits with a saved line of 5 (it was Female power (Brazil), which is gone) */
  const groups = B.groupsFrom({ thresholds: { anime: 5 } }, presets);
  assert.deepEqual(B.lowFrom(groups, counts).map((x) => [x.group, x.ready, x.threshold, x.text]), [["anime", 1, 5, "Anime Edits is running low: 1 ready"], ["stock", 2, 3, "Female power (English) is running low: 2 ready"]]);
  assert.deepEqual(B.lowFrom(groups, { ...counts, stock: 3 }).map((x) => x.group), ["anime"], "ready == line is not low");
  const banks = B.banksFrom(groups, counts);
  assert.deepEqual(banks.map((b) => [b.id, b.name, b.ready, b.low]), [["movie", "Movie edits", 7, false], ["anime", "Anime Edits", 1, true], ["stock", "Female power (English)", 2, true], ["couples", "Couples & romance", 0, false], ["memes", "Memes", 0, false], ["unsorted", "Not sorted", 2, false]]);
  assert.deepEqual(B.banksFrom(groups, { ...counts, unsorted: 0 }).map((b) => b.id), ["movie", "anime", "stock", "couples", "memes"], "Not sorted only while it holds edits");
  /* lowStock reads the store; saving a line writes banks/groups.json only (the old styles are never rewritten) */
  const s = memoryDesk();
  await s.setJSON(B.PRESETS_KEY, presets);
  for (const [i, r] of records.entries()) await s.setJSON("post/e" + i + ".json", { ...r, name: "e" + i });
  assert.deepEqual(await B.lowStock(s), [{ id: "low:stock", text: "Female power (English) is running low: 2 ready" }]);
  assert.deepEqual(await B.saveGroupThreshold(s, NOW, { group: "anime", threshold: 5 }), { key: "anime", label: "Anime Edits", threshold: 5 });
  assert.deepEqual(await B.lowStock(s), [{ id: "low:anime", text: "Anime Edits is running low: 1 ready" }, { id: "low:stock", text: "Female power (English) is running low: 2 ready" }]);
  assert.deepEqual(await B.saveGroupThreshold(s, NOW, { group: "anime", threshold: 0 }), { key: "anime", label: "Anime Edits", threshold: 0 });
  assert.deepEqual(await B.lowStock(s), [{ id: "low:stock", text: "Female power (English) is running low: 2 ready" }]);
  assert.deepEqual(await s.get(B.PRESETS_KEY, { type: "json" }), presets, "the old styles are kept as they were");
  await no(B.saveGroupThreshold(s, NOW, { group: "flow", threshold: 2 }), /^Which group: Movie edits, Anime Edits, Female power \(English\), Couples & romance or Memes\?$/);
  await no(B.saveGroupThreshold(s, NOW, { group: "lines", threshold: 2 }), /^Which group: Movie edits, Anime Edits, Female power \(English\), Couples & romance or Memes\?$/); /* 19 Dec 2026: gone */
  for (const t of [-1, 101, 2.5, "lots"]) await no(B.saveGroupThreshold(s, NOW, { group: "movie", threshold: t }), /^Low-stock warning: a whole number from 0 to 100 \(0 = never warn\)\.$/);
  assert.deepEqual(await B.lowStock(memoryDesk()), [{ id: "low:movie", text: "Movie edits is running low: 0 ready" }, { id: "low:stock", text: "Female power (English) is running low: 0 ready" }]);
});

/* ---------- the posted status ---------- */
const FAN = { id: "pgfan00001", name: "Sample Fan Page", family: "movie", tiktok: "example_page", instagram: "example_page" };
const ROW = { edit: "touchme__movie-dialogue__s1", page: FAN.id, by: "Lilian", at: NOW - 10 * H, presetId: "pa000001", presetName: "Movie edits 1", title: "Touch Me", line: "The Notebook (2004) · Heartbreak", film: "the-notebook-2004-1" };
const seen = (platform, match, o = {}) => ({ page: FAN.id, platform, match, edit: match === "exact" ? ROW.edit : "", url: "", day: B.spDayOf(ROW.at), bot: platform === "tiktok" ? "Kevin" : "Steve", at: ROW.at + H, note: "", ...o });

test("posted status: amber until 48 h (47:59), red from 48:00; nobody-checked is said; worked out per platform", () => {
  const at = (ms) => B.trackView(ROW, FAN, [], ROW.at + ms);
  const amber = at(48 * H - 60000);
  assert.equal(amber.state, "downloaded"); assert.equal(amber.words, "Downloaded");
  assert.deepEqual(Object.keys(amber.platforms), ["tiktok", "instagram"]);
  assert.equal(amber.platforms.tiktok.words, "TikTok: not seen yet");
  assert.equal(amber.canPutBack, true); assert.equal(amber.overdueAt, ROW.at + 48 * H);
  const red = at(48 * H);
  assert.equal(red.state, "missing"); assert.equal(red.words, "Nothing seen 48 h after it was taken");
  assert.equal(red.platforms.instagram.words, "Instagram: nothing seen after 48 h · nobody has checked since it was taken");
  assert.equal(red.platforms.instagram.checked, false);
  /* a none recorded after the take = someone looked */
  const looked = B.trackView(ROW, FAN, [seen("instagram", "none", { at: ROW.at + 30 * H })], ROW.at + 50 * H);
  assert.equal(looked.platforms.instagram.words, "Instagram: nothing seen after 48 h");
  assert.equal(looked.platforms.instagram.checked, true);
  assert.equal(looked.platforms.tiktok.checked, false);
  /* a sighting from before the take doesn't count as a check */
  assert.equal(B.trackView(ROW, FAN, [seen("tiktok", "none", { at: ROW.at - H })], ROW.at + 50 * H).platforms.tiktok.checked, false);
});

test("posted status: the worst platform wins; a green tick stays on its own platform; exact needs this edit, this page, after the take", () => {
  const url = "https://www.tiktok.com/@example_page/video/0000000000000000001";
  const both = B.trackView(ROW, FAN, [seen("tiktok", "exact", { url }), seen("instagram", "exact")], NOW);
  assert.equal(both.state, "posted"); assert.equal(both.words, "Posted"); assert.equal(both.canPutBack, false);
  assert.deepEqual([both.platforms.tiktok.state, both.platforms.tiktok.url, both.platforms.tiktok.bot, both.platforms.tiktok.words], ["posted", url, "Kevin", "Posted on TikTok"]);
  const half = B.trackView(ROW, FAN, [seen("tiktok", "exact", { url })], NOW);
  assert.equal(half.state, "downloaded", "TikTok posted + Instagram waiting = amber"); assert.equal(half.platforms.tiktok.state, "posted");
  assert.equal(half.canPutBack, false, "never put back once seen posted");
  const missed = B.trackView(ROW, FAN, [seen("tiktok", "exact", { url })], ROW.at + 50 * H);
  assert.equal(missed.state, "missing"); assert.equal(missed.words, "Posted on TikTok · nothing seen on Instagram after 48 h");
  const dayBoth = B.trackView(ROW, FAN, [seen("tiktok", "day"), seen("instagram", "exact")], NOW);
  assert.equal(dayBoth.state, "day"); assert.equal(dayBoth.words, "Page posted that day, video not matched");
  assert.equal(dayBoth.platforms.tiktok.words, "TikTok: the page posted that day, video not matched");
  /* not this take's: another edit, another page, or before the take (a put-back's earlier take) */
  for (const o of [{ edit: "other__edit" }, { page: "pgother0001" }, { at: ROW.at - 1 }]) assert.equal(B.trackView(ROW, FAN, [seen("tiktok", "exact", o)], NOW).platforms.tiktok.state, "waiting", JSON.stringify(o));
  /* the day window: the take's São Paulo day or the next 2, never the day after that or the day before */
  const d0 = B.spDayOf(ROW.at), plus = (n) => new Date(Date.parse(d0 + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  for (const [n, want] of [[-1, "waiting"], [0, "day"], [1, "day"], [2, "day"], [3, "waiting"]]) assert.equal(B.trackView(ROW, FAN, [seen("tiktok", "day", { day: plus(n) })], NOW).platforms.tiktok.state, want, "day " + n);
  assert.equal(B.trackView(ROW, FAN, [seen("tiktok", "none")], NOW).platforms.tiktok.state, "waiting", "a none is not a post");
});

test("posted status: the platforms are the page's handles as they are NOW; no handle = nothing to check; put back only while taken", () => {
  assert.deepEqual(Object.keys(B.trackView(ROW, { ...FAN, instagram: "" }, [], NOW).platforms), ["tiktok"]);
  const none = B.trackView(ROW, { ...FAN, tiktok: "", instagram: "" }, [], ROW.at + 99 * H);
  assert.equal(none.state, "nohandle"); assert.equal(none.words, "No handle to check"); assert.deepEqual(none.platforms, {});
  assert.equal(B.trackView(ROW, FAN, [], NOW, "confirming").canPutBack, false);
  assert.equal(B.trackView(ROW, FAN, [], NOW, "used").canPutBack, false);
});

test("tracking: a 60-day window reads three months; put-back rows and rows taken again since are left out; empty live pages still show, retired ones only with takes", async () => {
  const s = memoryDesk();
  const pages = [FAN, { id: "pgtwo00001", name: "Second Sample Page", family: "movie", tiktok: "example_page_two", instagram: "" }, { id: "pgold00001", name: "Old Sample Page", family: "movie", tiktok: "", instagram: "", retired: true }];
  await s.setJSON(B.PAGES_KEY, pages);
  await s.setJSON(B.PRESETS_KEY, [{ id: "pa000001", name: "Movie edits 1 (renamed)", family: "movie", threshold: 5 }]);
  const now = Date.parse("2026-12-05T15:00:00Z");
  const row = (edit, at, o = {}) => ({ ...ROW, edit, at, ...o });
  await s.setJSON(B.takenKey("2026-10"), [row("e_oct", Date.parse("2026-10-10T12:00:00Z")), row("e_tooold", Date.parse("2026-10-01T12:00:00Z"))]);
  await s.setJSON(B.takenKey("2026-11"), [row("e_nov", Date.parse("2026-11-20T12:00:00Z")), row("e_back", Date.parse("2026-11-21T12:00:00Z"), { back: Date.parse("2026-11-21T13:00:00Z") })]);
  await s.setJSON(B.takenKey("2026-12"), [row("e_dec", now - 5 * H), row("e_again", now - 9 * H), row("e_old_take", now - 30 * H, { edit: "e_again" })]);
  for (const [n, rec] of Object.entries({ e_oct: null, e_nov: { state: "taken", taken: { at: Date.parse("2026-11-20T12:00:00Z") } }, e_dec: { state: "taken", taken: { at: now - 5 * H } }, e_back: { state: "ready" }, e_again: { state: "confirming", taken: { at: now - 9 * H } } }))
    if (rec) await s.setJSON("post/" + n + ".json", { name: n, ...rec });
  await s.setJSON("postused/e_oct.json", { name: "e_oct", state: "used", taken: { at: Date.parse("2026-10-10T12:00:00Z") } });
  await s.setJSON(B.seenKey("2026-12"), [{ page: FAN.id, platform: "tiktok", match: "exact", edit: "e_dec", url: "", day: B.spDayOf(now), bot: "Kevin", at: now - H, note: "" }]);
  const t = await B.trackingView(s, now, "60");
  assert.equal(t.days, 60); assert.equal(t.today, "2026-12-05");
  assert.deepEqual(t.pages.map((p) => p.name), ["Sample Fan Page", "Second Sample Page"], "the retired page has no takes, so it isn't shown");
  const fan = t.pages[0];
  assert.deepEqual(fan.items.map((i) => [i.edit, i.postState]), [["e_dec", "taken"], ["e_again", "confirming"], ["e_nov", "taken"], ["e_oct", "used"]]);
  /* 7 Dec 2026 (Make rework): intended change, a take is named by its group (here its old style's family), not the style */
  assert.equal(fan.items[0].presetName, "Movie edits", "the group's name");
  /* 7 Dec 2026 (Accounts): intended change, a check per app (YouTube too; FAN has no YouTube handle) */
  assert.deepEqual(fan.checks, { tiktok: { day: "2026-12-05", match: "exact", bot: "Kevin", at: now - H }, instagram: null, youtube: null });
  assert.deepEqual(t.pages[1].items, []);
  assert.deepEqual(t.counts, { downloaded: 2, posted: 0, day: 0, missing: 2, nohandle: 0 });
  /* the default is 30 days; 1..60 */
  assert.equal((await B.trackingView(s, now)).days, 30);
  assert.equal((await B.trackingView(s, now, "999")).days, 60);
  assert.equal((await B.trackingView(s, now, "0")).days, 1);
  assert.deepEqual((await B.trackingView(s, now, "30")).pages[0].items.map((i) => i.edit), ["e_dec", "e_again", "e_nov"]);
});

/* review fixes (5 Dec 2026): a "day" sighting on the take's own day counts only when the bot recorded it at or after
   the take (the page may have posted some other video that morning); sightings for the next days count whenever */
test("posted status: a day sighting recorded BEFORE the take on the take's own day doesn't count (amber, then red at 48:00); one recorded after does", () => {
  const take = Date.parse("2026-12-05T17:00:00Z"); /* 14:00 in São Paulo */
  const r = { ...ROW, at: take };
  const morning = seen("tiktok", "day", { day: "2026-12-05", at: Date.parse("2026-12-05T12:00:00Z") /* 09:00 SP */ });
  const v = (ms) => B.trackView(r, { ...FAN, instagram: "" }, [morning], take + ms);
  assert.equal(v(H).state, "downloaded");
  assert.equal(v(48 * H - 60000).platforms.tiktok.state, "waiting");
  assert.equal(v(48 * H).state, "missing");
  assert.equal(v(60 * H).platforms.tiktok.state, "missing");
  /* recorded after the take, same day: counts */
  assert.equal(B.trackView(r, FAN, [{ ...morning, at: take + H }], take + 50 * H).platforms.tiktok.state, "day");
  /* the next day's sighting counts even if recorded the same moment (a later day can't be before the take) */
  assert.equal(B.trackView(r, FAN, [{ ...morning, day: "2026-12-06", at: Date.parse("2026-12-06T23:00:00Z") }], take + 50 * H).platforms.tiktok.state, "day");
});

/* review fixes (5 Dec 2026): a none/day row only covers a day in posting_check's days_to_check once it was recorded after
   that day ended in São Paulo; a check made while the day is still going (or before a later take that day) asks again */
test("posting_check: a none recorded while the day is still going doesn't hide that day next time; one recorded after the day ended does", async () => {
  const s = memoryDesk();
  await s.setJSON(B.PAGES_KEY, [{ ...FAN, instagram: "", runBy: "Luke", retired: false }]);
  await s.setJSON(B.PRESETS_KEY, [{ id: "pa000001", name: "Movie edits 1", family: "movie", threshold: 5 }]);
  const take = Date.parse("2026-12-04T23:00:00Z"); /* 20:00 SP, 4 Dec */
  const r = { ...ROW, at: take, scene: "", caption: "", seconds: 31, back: null };
  await s.setJSON(B.takenKey("2026-12"), [r]);
  await s.setJSON("post/" + r.edit + ".json", { name: r.edit, state: "taken", taken: { page: FAN.id, by: "Lilian", at: take } });
  const t1 = Date.parse("2026-12-05T12:00:00Z"); /* 09:00 SP, 5 Dec */
  const c1 = await B.postingCheck(s, t1, { bot: "Kevin" });
  assert.deepEqual(c1.pages[0].days_to_check, ["2026-12-04", "2026-12-05"]);
  for (const day of c1.pages[0].days_to_check) await B.recordSeen(s, t1, { bot: "Kevin", page: FAN.id, platform: "tiktok", match: "none", day });
  const t2 = Date.parse("2026-12-06T12:00:00Z"); /* 09:00 SP, 6 Dec */
  const c2 = await B.postingCheck(s, t2, { bot: "Kevin" });
  assert.deepEqual(c2.pages[0].days_to_check, ["2026-12-05", "2026-12-06"], "4 Dec was checked after it ended; 5 Dec was still going");
  /* the afternoon post of 5 Dec can now be recorded and counts */
  await B.recordSeen(s, t2, { bot: "Kevin", page: FAN.id, platform: "tiktok", match: "day", day: "2026-12-05" });
  const c3 = await B.postingCheck(s, t2 + H, { bot: "Kevin" });
  assert.deepEqual(c3.pages[0].days_to_check, ["2026-12-06"]);
  assert.equal(c3.pages[0].edits[0].status, "page posted that day, video not matched");
  assert.match(c3.how, /Today is not over/);
});
