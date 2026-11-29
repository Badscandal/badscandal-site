/* "Search or Ask" (the HQ redesign, 12 Nov 2026): one bar (⌘K, or the magnifier) that jumps to any tab,
   song, bot, release or waiting message, or runs an action. Built only from what the page already has;
   the rules are pure (js/hq-lib.js cmdIndex / cmdResults). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleBoard } from "../netlify/lib/staff-sample.mjs";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const board = sampleBoard(Date.parse("2026-11-12T15:00:00Z"));
const songs = [{ name: "Touch Me", id: "touchme" }, { name: "Me Dá Seu Body", id: "medaseubody" }];
const items = L.cmdIndex({ board, songs });
const hrefs = (list) => list.map((x) => x.href || "action:" + x.action);

test("cmdIndex: every tab, the actions, songs, bots, releases and what waits on Luke", () => {
  const tabs = items.filter((x) => x.kind === "tab");
  /* 24 Nov 2026 (Luke): Rights and Money are gone */
  /* 29 Nov 2026 (Luke): Needs you is Home; Growth & Fans and its Fans part are gone, so Search no longer offers them */
  /* 29 Nov 2026 (Luke: "ads and pages should be the same"): no Ads tab; searching for ads or the cap finds Pages */
  /* 29 Nov 2026 (Luke: "merge it and the upcoming section … call the page songs"): no Upcoming tab; its words find Songs */
  assert.deepEqual(tabs.map((x) => x.href), ["#today", "#songs", "#pages", "#profiles", "#team"]); /* 25 Nov 2026: no Messages tab */
  assert.equal(L.cmdResults(items, "ads")[0].href, "#pages");
  assert.equal(tabs[0].label, "Home");
  assert.equal(tabs.some((x) => x.label === "Upcoming"), false);
  const acts = items.filter((x) => x.kind === "action");
  assert.deepEqual(acts.map((x) => x.label), ["New song", "Refresh the numbers", "Data health", "Copy today's summary"]);
  assert.equal(acts[0].href, "#songs/new");
  assert.deepEqual(acts.slice(1).map((x) => x.action), ["refresh", "health", "copy"]);
  /* 29 Nov 2026: a song has ONE page (#songs/<id>), so a song the desk has is listed once, as its release (it says
     whether the song is out); "song" entries are only the ones the desk doesn't have */
  assert.deepEqual(items.filter((x) => x.kind === "song"), []);
  assert.deepEqual(L.cmdIndex({ board, songs: [{ name: "Only In The Sheet", id: "onlyinthesheet" }] }).filter((x) => x.kind === "song").map((x) => [x.label, x.href]), [["Only In The Sheet", "#songs/onlyinthesheet"]]);
  assert.ok(items.some((x) => x.kind === "release" && x.href === "#songs/touchme") && items.some((x) => x.kind === "release" && x.href === "#songs/medaseubody"));
  const nova = items.find((x) => x.kind === "bot" && x.label === "Nova");
  assert.equal(nova.href, "#team/nova");
  assert.equal(items.filter((x) => x.kind === "bot").length, board.staff.length);
  const rel = items.filter((x) => x.kind === "release");
  assert.deepEqual(rel.find((x) => x.label === "Survivors"), { kind: "release", label: "Survivors", hint: "In the pipeline", href: "#songs/survivors", words: "release song" });
  const msg = items.filter((x) => x.kind === "message");
  assert.equal(msg.length, board.waiting.luke.length);
  assert.equal(msg[0].href, "#messages/" + board.waiting.luke[0].id);
  assert.match(msg[0].label, /^Nova: Survivors on Fri 11 Dec\?/);
  assert.ok(msg[0].label.length <= 80);
  assert.equal(new Set(hrefs(items)).size, items.length, "no doubles");
  /* nothing loaded yet: the tabs and actions are still there */
  assert.equal(L.cmdIndex({}).length, 9); /* 24 Nov 2026: Rights and Money gone; 25 Nov: Messages gone; 29 Nov: Growth & Fans and Fans gone, then Ads, then Upcoming (5 tabs + 4 actions) */
});

test("cmdResults: nothing typed = what waits on you first, then the tabs", () => {
  const r = L.cmdResults(items, "");
  assert.equal(r.length, 8);
  assert.deepEqual(r.slice(0, 6).map((x) => x.kind), ["message", "message", "message", "message", "message", "message"], "six wait on Luke in the sample (the five from before, plus Laura's profile image, L12, 18 Nov 2026)");
  assert.equal(r[6].href, "#today");
});

test("cmdResults: starts-with beats contains, accents and capitals don't matter, nothing found = nothing", () => {
  assert.equal(L.cmdResults(items, "nov")[0].href, "#team/nova");
  /* 29 Nov 2026: Upcoming is part of Songs, so "up" finds Songs; a song is one result, at its own page */
  assert.equal(L.cmdResults(items, "UP")[0].href, "#songs", "upcoming is one of Songs' words");
  assert.equal(L.cmdResults(items, "new")[0].href, "#songs/new", "New song");
  assert.equal(hrefs(L.cmdResults(items, "me da"))[0], "#songs/medaseubody");
  assert.equal(hrefs(L.cmdResults(items, "me da")).filter((h) => /medaseubody/.test(h)).length, 1);
  assert.equal(L.cmdResults(items, "body")[0].label, "Me Dá Seu Body", "a later word of the title");
  assert.equal(L.cmdResults(items, "duties")[0].href, "#team", "found by its other words"); /* 25 Nov 2026: was "inbox" -> Messages (gone) */
  assert.deepEqual(L.cmdResults(items, "zzzq"), []);
  assert.equal(L.cmdResults(items, "e", 3).length, 3, "at most max");
});
