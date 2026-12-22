/* HQ Songs, the server side (29 Nov 2026, Luke: "released means it's out bots should be able to trigger that …
   bots should be able to update these cards fully … the dispute section should be removed fully and it should be
   shown on the songs card if theres an issue").

   "Released" is a state somebody confirms (markReleased / the mark_released tool / Luke's button), not a date
   passing. Every view says outState coming | unconfirmed | out, `out` (the record or null) and dayCame (the old
   meaning of `released`). A song nobody confirmed is a notification from the day after, Nova is chased once, and
   the open disputes are mapped to their songs. Made-up names, songs, links and times only. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as S from "../netlify/lib/staff.mjs";
import { memoryDesk, sampleBoard, sampleReleases } from "../netlify/lib/staff-sample.mjs";
import { callTool, TOOLS, INSTRUCTIONS, instructionsFor, toolsFor } from "../netlify/lib/staff-tools.mjs";
import { needsCount } from "../netlify/lib/action-cards.mjs";
import { needsDesk } from "../netlify/lib/needs.mjs";
import { SERVER } from "../netlify/lib/mcp.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "correct horse", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 });

const R = S.DEFAULT_ROSTER;
const at = (day, hm = "12:00") => Date.parse(`${day}T${hm}:00-03:00`); /* São Paulo */
const SENT = at("2026-11-12", "09:20"); /* the day Luke sends it */
const DAY = "2026-12-11"; /* its release day, a Friday */
const BEFORE = at("2026-12-10"), ON = at(DAY), AFTER = at("2026-12-12"), LATER = at("2026-12-14");
const LINK = "https://open.spotify.com/track/0aB1cD2eF3gH4iJ5kL6mN7";
const OTHER = "https://open.spotify.com/track/7nM6lK5jI4hG3fE2dC1bA0";
const FULL = { kind: "Self-release", wav: "https://example.com/m.wav", artwork: "https://example.com/c.jpg", language: "English", explicit: "no", genre: "Dance", writers: "Sample Writer: music and lyrics", copyright: "℗ 2026 Sample · © 2026 Sample" };
const fails = (p, re) => assert.rejects(p, (e) => e.name === "StaffError" && re.test(e.message));
async function sent(d, title = "Glass House", date = DAY, pack = FULL, now = SENT) {
  const r = await S.saveRelease(d, now, R, { by: "Luke", title, date, pack });
  return (await S.sendRelease(d, now, R, { by: "Luke", id: r.id })).release;
}
const raw = async (d, id = "glasshouse") => (await S.listReleases(d)).find((r) => r.id === id);
const view = async (d, now, id = "glasshouse") => S.releaseView(await raw(d, id), S.spDay(now));
const state = async (d, now, id) => { const v = await view(d, now, id); return [v.outState, v.released, v.dayCame, v.out ? v.out.by : null]; };
const waiting = async (d, now, extra = {}) => S.waitingOnLuke({ ...(await S.loadDesk(d, now)), ...extra }, S.spDay(now), now);
const tool = (n) => TOOLS.find((t) => t.name === n);
const call = (d, name, args, now = AFTER) => callTool(tool(name), args, { store: d, now, role: "bot", hq: async () => null });
/* the hourly job's own call (netlify/functions/pushhourly.mjs) */
async function chase(d, now) {
  const desk = await S.loadDesk(d, now), today = S.spDay(now);
  const releases = desk.releases.map((r) => S.releaseView(r, today, {})).filter(S.releaseActive);
  return S.chaseLate(d, now, R, { hq: null, releases, allReleases: desk.releases, messages: desk.messages });
}
const hqMsgs = async (d, now) => (await S.listMessages(d, now)).filter((m) => m.from === "HQ" && /Glass House/.test(m.text) && /confirmed/.test(m.text));

/* ---------- 1. the view ---------- */
test("a sent song is coming, then unconfirmed from its release day: a date passing never makes it out", async () => {
  const d = memoryDesk();
  await sent(d);
  assert.deepEqual(await state(d, BEFORE), ["coming", false, false, null]);
  assert.deepEqual(await state(d, ON), ["unconfirmed", false, true, null], "its day has come: dayCame, but not released");
  assert.deepEqual(await state(d, LATER), ["unconfirmed", false, true, null]);
  const v = await view(d, LATER);
  assert.equal(v.out, null);
  assert.equal(v.where, "Release day was Fri 11 Dec: not confirmed out yet · 0 of 9 steps done");
  assert.match((await view(d, ON)).where, /^Release day today: not confirmed out yet · /);
  assert.match((await view(d, BEFORE)).where, /steps done · next: /, "before its day nothing changed");
});

test("out without a mark: the live step done with a Spotify link, already out, or before HQ once its day came", async () => {
  const d = memoryDesk();
  await sent(d);
  /* the release-day step done, with no Spotify link anywhere: still not confirmed */
  await S.setStep(d, ON, R, { by: "Webmaster", id: "glasshouse", step: "live", status: "done", link: "https://badscandal.com/glasshouse" });
  assert.deepEqual(await state(d, ON), ["unconfirmed", false, true, null]);
  /* the Spotify link on the step itself */
  await S.setStep(d, ON, R, { by: "Webmaster", id: "glasshouse", step: "live", status: "done", link: LINK });
  assert.deepEqual(await state(d, ON), ["out", true, true, null]);
  assert.equal((await view(d, ON)).outHow, "live");
  assert.equal((await view(d, ON)).out, null, "out is the stored mark only");
  assert.match((await view(d, ON)).where, /^Out today · /);
  /* …or in the pack (Atlas filled it), with the step done */
  const e = memoryDesk();
  await sent(e);
  await S.setStep(e, ON, R, { by: "Webmaster", id: "glasshouse", step: "live", status: "done" });
  await S.fillRelease(e, ON, R, { by: "Atlas", id: "glasshouse", field: "spotifyTrack", value: LINK });
  assert.deepEqual(await state(e, ON), ["out", true, true, null]);
  assert.deepEqual(await state(e, BEFORE), ["coming", false, false, null], "a step marked early never makes a song out before its day");
  /* the link alone, with the release-day step still open, confirms nothing */
  const f = memoryDesk();
  await sent(f);
  await S.fillRelease(f, ON, R, { by: "Atlas", id: "glasshouse", field: "spotifyTrack", value: LINK });
  assert.deepEqual(await state(f, ON), ["unconfirmed", false, true, null]);

  /* recorded after it came out (a day in the past when it was sent): out, nobody marks it */
  const g = memoryDesk();
  await sent(g, "Old Song", "2026-10-02");
  const old = await view(g, SENT, "oldsong");
  assert.deepEqual([old.alreadyOut, old.outState, old.released, old.dayCame, old.outHow], [true, "out", true, true, "alreadyOut"]);
  /* through the distributor before HQ: coming until its day, then out by itself */
  await sent(g, "Paper Moon", DAY, { ...FULL, prehq: "Yes" });
  assert.deepEqual(await state(g, BEFORE, "papermoon"), ["coming", false, false, null]);
  assert.deepEqual(await state(g, ON, "papermoon"), ["out", true, true, null]);
  assert.equal((await view(g, ON, "papermoon")).outHow, "prehq");
  /* a draft and a cancelled release are never unconfirmed or out here: the page shows them by their status */
  await S.saveRelease(g, SENT, R, { by: "Luke", title: "Draft Song", date: "2026-11-01", pack: { prehq: "Yes" } });
  assert.deepEqual(await state(g, SENT, "draftsong"), ["coming", false, false, null]);
  await S.cancelRelease(g, ON, R, { by: "Luke", id: "papermoon" });
  assert.deepEqual(await state(g, ON, "papermoon"), ["coming", false, false, null]);
});

test("dayCame keeps the rules that meant 'the day has come'", async () => {
  const d = memoryDesk();
  await sent(d);
  /* the Spotify track link is required from the release DAY, confirmed out or not */
  assert.equal((await view(d, BEFORE)).missing.some((m) => m.key === "spotifyTrack"), false);
  const m = (await view(d, ON)).missing.find((x) => x.key === "spotifyTrack");
  assert.deepEqual([m.required, m.short], [true, "Spotify track link"]);
  const track = async (now) => (await call(d, "release_pack", { bot: "Atlas", song: "Glass House" }, now)).pack.find((f) => f.field === "spotifyTrack").state;
  assert.deepEqual([await track(BEFORE), await track(ON), await track(LATER)], ["optional", "missing (required)", "missing (required)"], "release_pack says the link is due from release day");
  /* "uploaded N days before release" is only said while the release is still ahead */
  await S.setStoreStatus(d, at("2026-12-01"), R, { by: "Drop", id: "glasshouse", status: "uploaded" });
  const tight = (v) => v.warnings.some((w) => /before release: the usual 21 days/.test(w));
  assert.equal(tight(await view(d, BEFORE)), true);
  assert.equal(tight(await view(d, ON)), false, "unconfirmed, but its day has come: not said any more");
  /* the board lists what is still to come first (an unconfirmed song with them, soonest first), then what is out */
  await sent(d, "Slow Song", "2026-12-25");
  await sent(d, "Old Song", "2026-10-02");
  const b = S.board(await S.loadDesk(d, LATER), LATER, null);
  assert.deepEqual(b.releases.map((r) => [r.id, r.outState]), [["glasshouse", "unconfirmed"], ["slowsong", "coming"], ["oldsong", "out"]]);
  assert.deepEqual(Object.keys(b.releases[0]).filter((k) => ["outState", "out", "dayCame", "released"].includes(k)).sort(), ["dayCame", "out", "outState", "released"]);
});

/* ---------- 2. markReleased ---------- */
test("markReleased: who may, the link rule, the stored record, the pack's link", async () => {
  const d = memoryDesk();
  await sent(d);
  for (const by of ["Kevin", "Verse", "Forge", "Laura", "Claude"]) await fails(S.markReleased(d, ON, R, { by, song: "Glass House", spotify_link: LINK }), /^Only Drop, Atlas, Webmaster and Nova \(or Luke, on the song's page\) confirm that a song is out/);
  await fails(S.markReleased(d, ON, R, { by: "Drop", song: "Glass House" }), /spotify_link is needed/);
  for (const bad of ["http://open.spotify.com/track/0aB1cD2eF3gH4iJ5kL6mN7", "https://open.spotify.com/album/0aB1cD2eF3gH4iJ5kL6mN7", "https://open.spotify.com/artist/0aB1cD2eF3gH4iJ5kL6mN7", "https://example.com/track/0aB1cD2eF3gH4iJ5kL6mN7", "https://open.spotify.com/track/short", "open.spotify.com/track/0aB1cD2eF3gH4iJ5kL6mN7"])
    await fails(S.markReleased(d, ON, R, { by: "Drop", song: "Glass House", spotify_link: bad }), /must be the song's Spotify TRACK link/);
  assert.equal(S.SPOTIFY_TRACK_LINK.source, "^https:\\/\\/open\\.spotify\\.com\\/(intl-[a-z]+\\/)?track\\/([A-Za-z0-9]{10,30})");
  await fails(S.markReleased(d, BEFORE, R, { by: "Drop", song: "Glass House", spotify_link: LINK }), /release day is Fri 11 Dec: it can't be marked released before that day.*propose_release/);
  await fails(S.markReleased(d, ON, R, { by: "Drop", song: "Glass House", spotify_link: LINK, on: "11 Dec" }), /on must be the day it came out, written YYYY-MM-DD/);
  await fails(S.markReleased(d, ON, R, { by: "Drop", song: "Glass House", spotify_link: LINK, on: "2026-12-20" }), /on can't be in the future/);
  await fails(S.markReleased(d, ON, R, { by: "Drop", song: "No Such Song", spotify_link: LINK }), /There is no release called "No Such Song"/);
  assert.equal((await raw(d)).out, undefined, "nothing was saved by any refusal");

  /* the country and share code of a copied link are dropped: one plain form */
  const r = await S.markReleased(d, ON, R, { by: "Drop", song: "glass house", spotify_link: LINK.replace("/track/", "/intl-pt/track/") + "?si=abcdef0123456789" });
  assert.deepEqual([r.ok, r.id, r.title, r.outState, r.changed], [true, "glasshouse", "Glass House", "out", true]);
  assert.deepEqual(r.out, { on: DAY, by: "Drop", link: LINK, at: new Date(ON).toISOString() });
  const saved = await raw(d);
  assert.deepEqual(saved.out, r.out);
  assert.equal(saved.pack.spotifyTrack, LINK, "the pack's Spotify track link was empty: filled");
  assert.equal(saved.log.at(-1).what, "Drop marked it released: out Fri 11 Dec");
  assert.deepEqual(await state(d, ON), ["out", true, true, "Drop"]);
  assert.equal((await view(d, ON)).outHow, "marked");
  assert.equal(saved.steps.find((s) => s.key === "live").status, "todo", "no step is marked: an open one still shows on the card");
  /* a bot's mark is a line in the live log too */
  assert.match((await S.listUpdates(d, ON, 1)).find((u) => u.bot === "Drop").message, /^Glass House: marked released \(out Fri 11 Dec\)$/);
});

test("markReleased: the same link again changes nothing; another link corrects it; unmark is Nova's or Luke's", async () => {
  const d = memoryDesk();
  await sent(d);
  await S.markReleased(d, ON, R, { by: "Drop", song: "Glass House", spotify_link: LINK });
  const lines = (await raw(d)).log.length;
  const again = await S.markReleased(d, AFTER, R, { by: "Atlas", song: "Glass House", spotify_link: LINK + "?si=zzz" });
  assert.deepEqual([again.changed, again.out.by, again.out.at], [false, "Drop", new Date(ON).toISOString()], "the first mark stands");
  assert.equal((await raw(d)).log.length, lines);
  /* another link corrects it; the pack's link follows because this mark had filled it */
  const fix = await S.markReleased(d, AFTER, R, { by: "Atlas", song: "Glass House", spotify_link: OTHER });
  assert.deepEqual([fix.changed, fix.out.link, fix.out.by, fix.out.on], [true, OTHER, "Atlas", DAY]);
  assert.equal((await raw(d)).pack.spotifyTrack, OTHER);
  assert.equal((await raw(d)).log.at(-1).what, "Atlas corrected the released mark: out Fri 11 Dec");
  /* `on`: the day it really came out, when that was not the release day */
  assert.equal((await S.markReleased(d, AFTER, R, { by: "Nova", song: "Glass House", spotify_link: OTHER, on: "2026-12-12" })).out.on, "2026-12-12");
  assert.match((await view(d, LATER)).where, /^Out since Sat 12 Dec · /);

  await fails(S.markReleased(d, AFTER, R, { by: "Drop", song: "Glass House", unmark: true }), /Only Nova or Luke can take a released mark off/);
  const off = await S.markReleased(d, AFTER, R, { by: "Nova", song: "Glass House", unmark: true });
  assert.deepEqual([off.changed, off.out, off.outState], [true, null, "unconfirmed"]);
  assert.equal((await raw(d)).out, undefined);
  assert.equal((await raw(d)).pack.spotifyTrack, OTHER, "the pack's link stays");
  assert.equal((await S.markReleased(d, AFTER, R, { by: "Luke", song: "Glass House", unmark: true })).changed, false, "nothing to take off");

  /* a pack link somebody else filled is left as it is */
  const e = memoryDesk();
  await sent(e);
  await S.fillRelease(e, ON, R, { by: "Atlas", id: "glasshouse", field: "spotifyTrack", value: OTHER });
  await S.markReleased(e, ON, R, { by: "Luke", id: "glasshouse", spotify_link: LINK });
  assert.equal((await raw(e)).pack.spotifyTrack, OTHER);
  assert.equal((await raw(e)).out.by, "Luke");
  /* a draft and a cancelled release are refused */
  await S.saveRelease(e, SENT, R, { by: "Luke", title: "Draft Song", date: "2026-11-01", pack: {} });
  await fails(S.markReleased(e, ON, R, { by: "Luke", id: "draftsong", spotify_link: LINK }), /Draft Song has not been sent to the team yet, so it can't be marked released/);
  await fails(S.markReleased(e, ON, R, { by: "Drop", song: "Draft Song", spotify_link: LINK }), /There is no release called "Draft Song"/);
  await S.cancelRelease(e, ON, R, { by: "Luke", id: "glasshouse" });
  await fails(S.markReleased(e, ON, R, { by: "Drop", song: "Glass House", spotify_link: LINK }), /Glass House was cancelled\. Nothing was saved\./);
});

/* ---------- 3. the notification on Home ---------- */
test("from the day after its release day an unconfirmed song is a notification; it leaves by itself once marked", async () => {
  const d = memoryDesk();
  await sent(d);
  const mine = (list) => list.filter((x) => x.kind === "unconfirmed");
  assert.deepEqual(mine(await waiting(d, BEFORE)), []);
  assert.deepEqual(mine(await waiting(d, ON)), [], "release day itself: the team has the day to confirm it");
  const [x] = mine(await waiting(d, AFTER));
  assert.deepEqual(x, { key: "u:glasshouse", kind: "unconfirmed", id: "glasshouse", text: "Glass House isn't confirmed out yet", href: "#songs/glasshouse", at: null, group: "note" });
  /* its card: a notification with no Done (it clears itself) and no Reply; ✕ is allowed */
  const count = needsCount(await needsDesk(d, AFTER, { report: null, auto: null }), S.spDay(AFTER), AFTER);
  const card = count.items.find((i) => i.key === "u:glasshouse");
  assert.deepEqual([card.type, card.group, card.via, card.done, card.reply, card.title], ["note", "note", "mark", false, false, "Glass House isn't confirmed out yet"]);
  assert.deepEqual(card.facts, { song: "Glass House", status: "Release day Fri 11 Dec" });
  assert.equal(card.yes, undefined);
  assert.equal(count.notes >= 1 && count.byKind.unconfirmed === 1, true);
  /* ✕: the mark only, nothing goes to a bot; it stays off for a few days, then comes back if still not confirmed */
  const before = (await S.listMessages(d, AFTER)).length;
  assert.deepEqual(await S.markNeedDone(d, AFTER, R, { by: "Luke", key: "u:glasshouse", choice: "clear" }), { ok: true, key: "u:glasshouse", done: true, cleared: true, message: null });
  assert.equal((await S.listMessages(d, AFTER)).length, before);
  assert.deepEqual(mine(await waiting(d, AFTER)), []);
  assert.equal(mine(await waiting(d, at("2026-12-17"))).length, 1);
  await fails(S.markNeedDone(d, AFTER, R, { by: "Luke", key: "u:glasshouse", to: "Nova", text: "done it" }), /key must be the item's key/);
  /* marked: gone, with no ✕ needed */
  await S.markReleased(d, at("2026-12-17"), R, { by: "Webmaster", song: "Glass House", spotify_link: LINK });
  assert.deepEqual(mine(await waiting(d, at("2026-12-17"))), []);
  /* a song that is out without a mark, and a cancelled one, never ask */
  const e = memoryDesk();
  await sent(e, "Old Song", "2026-10-02");
  await sent(e, "Paper Moon", DAY, { ...FULL, prehq: "Yes" });
  await sent(e);
  await S.cancelRelease(e, ON, R, { by: "Luke", id: "glasshouse" });
  assert.deepEqual(mine(await waiting(e, LATER)), []);
});

/* ---------- 4. the chase ---------- */
test("the day after, HQ reminds Nova once; two hours later Luke is told; marking it closes the chase", async () => {
  const d = memoryDesk();
  await sent(d);
  assert.equal((await chase(d, at(DAY, "10:05"))).nudged.some((l) => /not confirmed out/.test(l)), false, "not on release day");
  const first = await chase(d, at("2026-12-12", "10:05"));
  assert.ok(first.nudged.includes("Nova: Glass House: not confirmed out"));
  const [nudge] = await hqMsgs(d, at("2026-12-12", "10:05"));
  assert.deepEqual([nudge.to, nudge.needs], ["Nova", "none"]);
  assert.match(nudge.text, /^Reminder: Glass House had its release day on Fri 11 Dec and nobody has confirmed it is out\./);
  assert.match(nudge.text, /confirm it with mark_released and the Spotify link \(https:\/\/open\.spotify\.com\/track\/\.\.\.\)/);
  assert.equal((await chase(d, at("2026-12-12", "11:05"))).nudged.some((l) => /not confirmed out/.test(l)), false, "one reminder");
  assert.equal((await hqMsgs(d, at("2026-12-12", "11:05"))).length, 1);
  const second = await chase(d, at("2026-12-12", "12:10"));
  assert.ok(second.escalated.includes("Nova: Glass House: not confirmed out"));
  const esc = (await hqMsgs(d, at("2026-12-12", "12:10"))).find((m) => m.to === "Luke");
  assert.deepEqual([esc.needs, esc.chase, esc.chaseBot], ["action", "u:glasshouse", "Nova"]);
  assert.match(esc.text, /^Glass House still isn't confirmed out \(release day Fri 11 Dec\), 2 hours after HQ's reminder to Nova\. If it is live, mark it released on its page in Songs with the Spotify link/);
  /* Home says it ONCE: the song's own notification, not HQ's message as well */
  const home = await waiting(d, at("2026-12-12", "12:30"));
  assert.equal(home.filter((x) => x.key === "u:glasshouse").length, 1);
  assert.equal(home.some((x) => x.id === esc.id), false, "HQ's message about it is not a second notification");
  assert.equal(S.waitingOn((await S.loadDesk(d, at("2026-12-12", "12:30"))).messages, "Luke").some((m) => m.id === esc.id), true, "it is still an open message, until the song is marked");
  /* never again on the days after */
  const next = await chase(d, at("2026-12-13", "10:05"));
  assert.equal(next.nudged.concat(next.escalated).some((l) => /not confirmed out/.test(l)), false);
  assert.equal((await hqMsgs(d, at("2026-12-13", "10:05"))).length, 2);

  /* Nova marks it the same day: HQ's message to Luke closes with it */
  await call(d, "mark_released", { bot: "Nova", song: "Glass House", spotify_link: LINK }, at("2026-12-12", "13:00"));
  const closed = (await S.listMessages(d, at("2026-12-12", "13:00"))).find((m) => m.id === esc.id);
  assert.deepEqual([closed.resolved.by, closed.resolved.note], ["HQ", "done by the bot"]);
});

test("a chase left open on another day is closed by the hourly pass once the song is out, cancelled or moved", async () => {
  for (const settle of ["mark", "cancel", "live"]) {
    const d = memoryDesk();
    await sent(d);
    await chase(d, at("2026-12-12", "10:05"));
    await chase(d, at("2026-12-12", "12:10"));
    const id = (await hqMsgs(d, at("2026-12-12", "12:10"))).find((m) => m.to === "Luke").id;
    assert.deepEqual((await chase(d, at("2026-12-13", "08:05"))).cleared, [], "still not confirmed: it stays");
    if (settle === "mark") await S.markReleased(d, at("2026-12-13", "09:00"), R, { by: "Luke", id: "glasshouse", spotify_link: LINK });
    if (settle === "cancel") await S.cancelRelease(d, at("2026-12-13", "09:00"), R, { by: "Luke", id: "glasshouse" });
    if (settle === "live") await S.setStep(d, at("2026-12-13", "09:00"), R, { by: "Webmaster", id: "glasshouse", step: "live", status: "done", link: LINK });
    /* (a cancelled song closes the chase of its late steps too: only this one is looked at) */
    assert.equal((await chase(d, at("2026-12-13", "23:05"))).cleared.includes(id), true, settle + ": closed at any hour");
    assert.equal((await S.listMessages(d, at("2026-12-13", "23:05"))).find((m) => m.id === id).resolved.by, "HQ");
  }
  /* a paused Nova is not chased (the notification on Home still shows) */
  const d = memoryDesk();
  await sent(d);
  const desk = await S.loadDesk(d, at("2026-12-12", "10:05"));
  const releases = desk.releases.map((r) => S.releaseView(r, "2026-12-12", {})).filter(S.releaseActive);
  const r = await S.chaseLate(d, at("2026-12-12", "10:05"), R.map((b) => (b.name === "Nova" ? { ...b, state: "paused" } : b)), { releases, allReleases: desk.releases, messages: desk.messages });
  assert.equal(r.nudged.some((l) => /not confirmed out/.test(l)), false);
  assert.equal((await waiting(d, AFTER)).some((x) => x.key === "u:glasshouse"), true);
});

/* ---------- 5. disputes on the song cards ---------- */
const openCase = async (d, song, extra = {}, now = SENT) => (await S.openCase(d, now, R, { by: "Drop", song, platform: "RouteNote", type: "moderation", issue: "A made-up moderation note.", ...extra })).item;
test("the board maps each open case to its song; a case whose song is on no card becomes a notification", async () => {
  const d = memoryDesk();
  await sent(d);
  await sent(d, "Slow Song", "2026-12-25");
  const a = await openCase(d, "glass house");
  const b = await openCase(d, "Glass House", { platform: "YouTube", type: "content id" });
  const c = await openCase(d, "Sheet Only Song");
  const lost = await openCase(d, "Nobody Knows This One", { platform: "Spotify", type: "takedown" });
  const test_ = await openCase(d, "Another Unknown", { platform: "TEST" });
  const done = await openCase(d, "Slow Song");
  await S.updateCase(d, SENT, R, { by: "Drop", id: done.id, status: "resolved", outcome: "A made-up ending." });
  const desk = await S.loadDesk(d, SENT);
  const by = S.board(desk, SENT, null).disputesBySong;
  assert.deepEqual(Object.keys(by).sort(), ["glasshouse", "nobodyknowsthisone", "sheetonlysong"], "open cases only, never a TEST, never a closed one");
  assert.deepEqual(by.glasshouse.map((x) => x.id).sort(), [a.id, b.id].sort(), "by the release's id, whatever the title's case");
  assert.deepEqual(by.glasshouse.find((x) => x.id === a.id), S.caseOut((await S.loadDesk(d, SENT)).disputes.find((x) => x.id === a.id)), "each is the case as the board shows it");
  assert.equal(by.sheetonlysong[0].id, c.id, "a song that is not a desk release: by its title's key");
  /* a release that was renamed keeps its id: its cases still land on it */
  await S.saveRelease(d, SENT, R, { by: "Luke", id: "slowsong", title: "Slower Song" });
  const again = await openCase(d, "Slower Song");
  assert.deepEqual(S.disputesBySong((await S.loadDesk(d, SENT)).disputes, await S.listReleases(d)).slowsong.map((x) => x.id), [again.id]);

  /* the notification: only when the sheet's songs were read, and only for a song on no card */
  const nosong = (list) => list.filter((x) => x.kind === "dispute-nosong");
  assert.deepEqual(nosong(await waiting(d, SENT)), [], "the sheet was not read: nothing is said (it might be a sheet song)");
  const got = nosong(await waiting(d, SENT, { sheetSongs: ["Sheet Only Song", "Touch Me"] }));
  assert.deepEqual(got, [{ key: "dn:" + lost.id, kind: "dispute-nosong", id: lost.id, text: 'Spotify case for "Nobody Knows This One" matches no song on HQ', href: "#songs/" + lost.id, at: null, group: "note" }]);
  assert.deepEqual(S.sheetSongTitles({ songs: [{ song: "Sheet Only Song" }], releases: [{ song: "Touch Me" }, { title: "Other" }] }), ["Sheet Only Song", "Touch Me", "Other"]);
  assert.equal(S.sheetSongTitles(null), null);
  assert.equal(S.sheetSongTitles({ team: {} }), null, "a sheet answer with no songs read is not an empty list");
  const card = needsCount({ ...(await needsDesk(d, SENT, { report: null, auto: null })), sheetSongs: [] }, S.spDay(SENT), SENT).items.find((i) => i.key === "dn:" + lost.id);
  assert.deepEqual([card.type, card.via, card.done, card.reply, card.facts.song, card.facts.status], ["note", "mark", false, false, "Nobody Knows This One", "Spotify · takedown"]);
  /* a case that already waits on Luke is a question: not said twice */
  await S.updateCase(d, SENT, R, { by: "Drop", id: lost.id, status: "waiting on Luke" });
  const both = await waiting(d, SENT, { sheetSongs: [] });
  assert.deepEqual(both.filter((x) => x.id === lost.id).map((x) => [x.key, x.group]), [["d:" + lost.id, "question"]]);
  assert.equal(nosong(both).some((x) => x.id === c.id), true, "with an empty sheet list the sheet-only song is on no card either");
  /* ✕ clears it like the other notes */
  assert.equal((await S.markNeedDone(d, SENT, R, { by: "Luke", key: "dn:" + c.id, choice: "clear" })).cleared, true);
  assert.equal(test_.platform, "TEST");
});

/* ---------- 6. the bots' side ---------- */
test("mark_released is on the connector: who gets it, what it answers, and the refusals as sentences", async () => {
  const t = tool("mark_released");
  assert.ok(t, "the tool exists");
  assert.equal(TOOLS.length, 55 /* 9 Dec 2026: + log_youtube_stats, 54 -> 55 */ /* 8 Dec 2026 (YouTube follows the farm): + youtube_health, schedule_note, - upload_take, 53 -> 54 */ /* 8 Dec 2026 (Accounts v3): + post_complete, 52 -> 53 */); /* 5 Dec 2026 (style banks): + posting_check, post_seen, 44 -> 46 */
  assert.equal(SERVER.version, "1.32.0"); /* 11 Dec 2026: the YouTube push goes out as soon as both apps are up, 10 minutes apart */ /* 10 Dec 2026: HQ pushes Laura each video (Desk push kind upload) */ /* 9 Dec 2026: log_youtube_stats */ /* 8 Dec 2026: youtube_health, schedule_note, upload_take gone */ /* 5 Dec 2026 (style banks): posting_check and post_seen moved it from 1.25.0 */
  assert.deepEqual(t.inputSchema.required, ["bot", "song"]);
  assert.deepEqual(Object.keys(t.inputSchema.properties).sort(), ["bot", "on", "song", "spotify_link", "unmark"]);
  assert.match(t.description, /Released is a state somebody confirms, not a date passing/);
  assert.match(t.description, /https:\/\/open\.spotify\.com\/track\//);
  for (const bot of ["Drop", "Atlas", "Webmaster", "Nova"]) assert.ok(toolsFor(bot, R).some((x) => x.name === "mark_released"), bot);
  for (const bot of ["Kevin", "Verse", "Forge", "Licence", "Spark"]) assert.equal(toolsFor(bot, R).some((x) => x.name === "mark_released"), false, bot);

  const d = memoryDesk();
  await sent(d);
  await fails(call(d, "mark_released", { bot: "Kevin", song: "Glass House", spotify_link: LINK }), /Only Drop, Atlas, Webmaster and Nova/);
  await fails(call(d, "mark_released", { bot: "Drop", song: "Glass House", spotify_link: "https://example.com/x" }), /Spotify TRACK link/);
  /* before: releases, release_pack and team_board say it is not confirmed */
  const card = (await call(d, "releases", { bot: "Drop" })).releases.find((r) => r.id === "glasshouse");
  assert.equal(card.status, "not confirmed out yet");
  assert.match(card.released, /^not confirmed: the release day was Fri 11 Dec .*mark_released and the Spotify track link/);
  assert.equal((await call(d, "release_pack", { bot: "Drop", song: "Glass House" })).status, "not confirmed out yet");
  assert.equal((await call(d, "team_board", { bot: "Nova" })).releases.find((r) => r.song === "Glass House").status, "not confirmed out yet");
  assert.equal((await call(d, "releases", { bot: "Drop" }, BEFORE)).releases[0].status, "coming");

  const out = await call(d, "mark_released", { bot: "Drop", song: "Glass House", spotify_link: LINK });
  assert.deepEqual([out.saved, out.song, out.id, out.status, out.shown_on], [true, "Glass House", "glasshouse", "released", "badscandal.com/hq, Songs"]);
  assert.deepEqual(out.released, { on: "Fri 11 Dec (2026-12-11)", confirmed_by: "Drop", spotify_link: LINK });
  const twice = await call(d, "mark_released", { bot: "Atlas", song: "Glass House", spotify_link: LINK });
  assert.deepEqual([twice.saved, twice.already], [false, "Already marked released with this link. Nothing changed."]);
  const after = (await call(d, "releases", { bot: "Drop" })).releases.find((r) => r.id === "glasshouse");
  assert.equal(after.status, "released");
  assert.deepEqual(after.released, out.released);
  const pack = await call(d, "release_pack", { bot: "Drop", song: "Glass House" });
  assert.deepEqual([pack.status, pack.released.confirmed_by], ["released", "Drop"]);
  await fails(call(d, "mark_released", { bot: "Atlas", song: "Glass House", unmark: true }), /Only Nova or Luke/);
  const off = await call(d, "mark_released", { bot: "Nova", song: "Glass House", unmark: true });
  assert.deepEqual([off.saved, off.status, off.note], [true, "not confirmed out yet", "The released mark is off."]);
  /* a song out by its release-day step says why it counts */
  await S.setStep(d, AFTER, R, { by: "Webmaster", id: "glasshouse", step: "live", status: "done", link: LINK });
  assert.deepEqual((await call(d, "releases", { bot: "Drop" })).releases.find((r) => r.id === "glasshouse").released, { on: "Fri 11 Dec (2026-12-11)", counted_because: "the release-day step is done with the Spotify link" });
});

test("the guide and the descriptions: every part of a card is the bots'; the title and the release day are Luke's yes", async () => {
  assert.match(INSTRUCTIONS, /Every part of that card is yours to keep right with your tools, without asking him: your steps \(release_step\), the fields of its pack including the cover \(release_fill\), where it is at the distributor \(store_status\), its disputes \(open_case, update_case: an open case shows on the song's card\) and that it is out \(mark_released\)/);
  assert.match(INSTRUCTIONS, /Only the title, the release day and Luke's own fields .* need his yes: propose_release/);
  assert.match(instructionsFor("Kevin", R), /Songs: Luke's dashboard has ONE card per song/, "everyone is told");
  for (const bot of ["Drop", "Atlas", "Webmaster"]) assert.match(instructionsFor(bot, R), /confirm it with mark_released and its Spotify track link/, bot);
  assert.doesNotMatch(instructionsFor("Kevin", R), /confirm it with mark_released and its Spotify track link/);
  assert.match(instructionsFor("Nova", R), /the day after a release day, if nobody has confirmed the song is out, HQ reminds you once/);
  const fill = tool("release_fill"), prop = tool("propose_release");
  assert.match(fill.description, /Every part of a song's card is the team's to keep right, so this takes every field of the pack except Luke's own/);
  assert.match(fill.description, /artwork is the cover on the song's card/);
  assert.match(fill.description, /NOT through this tool, because they need Luke's yes: the title and the release day, and his own fields \(kind, label, split, distributor, deal, wav, lyrics, videoPitch, thisIs, adplan, prehq\): use propose_release/);
  assert.deepEqual(fill.inputSchema.properties.field.enum, S.PACK_FIELDS.filter((f) => !S.LUKE_FIELDS.includes(f.key)).map((f) => f.key));
  assert.equal(fill.inputSchema.properties.field.enum.includes("artwork"), true);
  assert.equal(fill.inputSchema.properties.field.enum.some((k) => S.LUKE_FIELDS.includes(k)), false);
  assert.match(prop.description, /A song's title and its release day ALWAYS go through this tool/);
  assert.match(tool("releases").description, /not confirmed out yet = its release day has come and nobody has confirmed it with mark_released/);
  /* and it is true: any bot corrects the cover, the log says who; Luke's own fields are refused with what to do */
  const d = memoryDesk();
  await sent(d);
  const r = await call(d, "release_fill", { bot: "Webmaster", song: "Glass House", field: "artwork", value: "https://example.com/new-cover.jpg" }, SENT);
  assert.equal((await raw(d)).pack.artwork, "https://example.com/new-cover.jpg");
  assert.equal((await raw(d)).log.at(-1).what, "Webmaster changed Artwork");
  assert.ok(r);
  await fails(call(d, "release_fill", { bot: "Webmaster", song: "Glass House", field: "split", value: "50/50" }, SENT), /Split is filled by Luke or Claude only, not by you\. If it is wrong or missing, ask Luke with propose_release/);
  await fails(call(d, "release_fill", { bot: "Kevin", song: "Glass House", field: "isrc", value: "SAMPLE0000009" }, SENT), /ISRC is filled by Drop \(or Nova, Luke or Claude\), not by you/);
  const shown = (await call(d, "release_pack", { bot: "Drop", song: "Glass House" }, SENT)).pack;
  assert.equal(shown.find((f) => f.field === "artwork").filled_by, "Luke (any bot may correct it with release_fill)");
  assert.equal(shown.find((f) => f.field === "lyrics").filled_by, "Luke");
  assert.equal(shown.find((f) => f.field === "isrc").filled_by, "Drop (or Luke)");
});

/* ---------- 7. Luke's button ---------- */
test("the route for Luke's Mark released: his login from our own page; Claude's key and the bots are refused", async () => {
  const { default: staff } = await import("../netlify/functions/staff.mjs");
  const ctx = { ip: "203.0.113.5", deploy: { context: "production" } };
  const cookie = sessionCookie(await makeSession("correct horse")).split(";")[0];
  const ORIGIN = "https://badscandal.com";
  const desk = (await import(FAKE)).getStore({ name: "staff", consistency: "strong" });
  const realNow = Date.now(), day = S.spDay(realNow);
  /* a song whose release day is today (made in the past, so it is on the desk as coming) */
  const made = realNow - 30 * 86400000;
  const r0 = await S.saveRelease(desk, made, R, { by: "Luke", title: "Route Song", date: day, pack: FULL });
  await S.sendRelease(desk, made, R, { by: "Luke", id: r0.id });
  const post = (path, headers, body) => staff(new Request(ORIGIN + "/api/staff/" + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ctx);
  const body = { id: "routesong", spotify_link: LINK };
  assert.equal((await post("released", {}, body)).status, 401);
  assert.equal((await post("released", { authorization: "Bearer " + ENV.STAFF_BOT_KEY }, body)).status, 403);
  assert.equal((await post("released", { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY }, body)).status, 403, "the bots confirm through mark_released; Claude's key does not");
  assert.equal((await post("released", { cookie, origin: "https://evil.example" }, body)).status, 403);
  const bad = await post("released", { cookie, origin: ORIGIN }, { id: "routesong", spotify_link: "https://example.com/x" });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /Spotify TRACK link/);
  assert.equal((await post("released?sample=1", { cookie, origin: ORIGIN }, body)).status, 200, "the sample answers ok and never writes");
  assert.equal((await S.listReleases(desk)).find((r) => r.id === "routesong").out, undefined);
  const ok = await post("released", { cookie, origin: ORIGIN }, body);
  assert.equal(ok.status, 200);
  const j = await ok.json();
  assert.deepEqual([j.ok, j.id, j.title, j.outState, j.changed, j.out.by, j.out.link, j.out.on], [true, "routesong", "Route Song", "out", true, "Luke", LINK, day]);
  assert.deepEqual([j.release.outState, j.release.released, j.release.out.by], ["out", true, "Luke"]);
  /* by title too, the same link again changes nothing, and the second address works */
  const same = await (await post("release/released", { cookie, origin: ORIGIN }, { song: "Route Song", spotify_link: LINK })).json();
  assert.deepEqual([same.ok, same.changed], [true, false]);
  const off = await (await post("released", { cookie, origin: ORIGIN }, { id: "routesong", unmark: true })).json();
  assert.deepEqual([off.ok, off.changed, off.out, off.outState], [true, true, null, "unconfirmed"]);
});

/* ---------- 8. the sample ---------- */
test("the sample: Touch Me is marked released by a bot; the unconfirmed song is made only when asked for", () => {
  const now = at("2026-11-17", "15:00");
  const list = sampleReleases(now);
  assert.deepEqual(list.map((r) => r.id), ["survivors", "medaseubody", "slowburn", "touchme"], "the default sample is the four songs the page's tests pin");
  const tm = S.releaseView(list.find((r) => r.id === "touchme"), S.spDay(now));
  assert.deepEqual([tm.outState, tm.released, tm.outHow, tm.out.by, tm.out.on], ["out", true, "marked", "Drop", tm.date]);
  assert.match(tm.out.link, S.SPOTIFY_TRACK_LINK);
  const b = sampleBoard(now);
  assert.deepEqual(b.releases.map((r) => [r.id, r.outState]), [["medaseubody", "coming"], ["slowburn", "coming"], ["survivors", "coming"], ["touchme", "out"]]);
  assert.deepEqual(Object.keys(b.disputesBySong).sort(), ["medaseubody", "papermoon", "slowburn"], "the three open made-up cases, each on its song");
  const more = sampleReleases(now, { unconfirmed: true });
  assert.equal(more.length, 5);
  const gh = S.releaseView(more.find((r) => r.id === "glasshouse"), S.spDay(now));
  assert.deepEqual([gh.outState, gh.released, gh.dayCame, gh.out, gh.daysToGo], ["unconfirmed", false, true, null, -2]);
  assert.equal(S.waitingOnLuke({ releases: more, messages: [], roster: R }, S.spDay(now), now).some((x) => x.key === "u:glasshouse"), true);
  assert.doesNotMatch(JSON.stringify(more), /@|\b\d{4,}[.,]\d{2}\b/, "made up: no addresses, no amounts");
});
