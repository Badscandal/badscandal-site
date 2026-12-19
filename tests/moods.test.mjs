// 19 Dec 2026. Survivors joins Touch Me for Romance and Heartbreak. Love You keeps its dialogue limits.
/* Song -> moods (3 Dec 2026, Luke: "love you and heartbreak dont work super off vibe"). ONE table,
   netlify/lib/moods.mjs, read by the page (through the overview), the server's checks and every job (songMoods).
   The Mac keeps a mirror (mac-worker/worker/moods.json): change both in the same sitting. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../netlify/lib/moods.mjs";

test("the moods: Sensual, Sexy, Heartbreak (no Mix)", () => {
  assert.deepEqual(M.MOODS.map((m) => [m.key, m.label]), [["sensual", "Sensual"], ["sexy", "Sexy"], ["heartbreak", "Heartbreak"]]);
  assert.ok(M.MOODS.every((m) => m.hint && m.hint.length < 40), "a tiny line under each tile");
});

test("Love You is sensual or sexy, never heartbreak; Touch Me is heartbreak or sensual", () => {
  assert.deepEqual(M.SONG_MOODS, { loveyou: ["sensual", "sexy"], touchme: ["heartbreak", "sensual"], survivors: ["heartbreak", "sensual"] });
  assert.deepEqual(M.songMoods("loveyou"), ["sensual", "sexy"]);
  assert.equal(M.moodFits("loveyou", "heartbreak"), false);
  assert.equal(M.moodFits("loveyou", "sexy"), true);
  assert.equal(M.moodFits("touchme", "sexy"), false);
  assert.equal(M.moodFits("touchme", "heartbreak"), true);
});

test("a song with no entry has no moods and fits none (it can't be made)", () => {
  assert.deepEqual(M.songMoods("medaseubody"), []);
  assert.deepEqual(M.songMoods("constructor"), [], "no prototype keys");
  assert.deepEqual(M.songMoods(undefined), []);
  for (const m of M.MOODS) assert.equal(M.moodFits("medaseubody", m.key), false);
  /* a copy: changing what it gives back never changes the table */
  M.songMoods("loveyou").push("heartbreak");
  assert.deepEqual(M.songMoods("loveyou"), ["sensual", "sexy"]);
});

test("the words: 'sensual or sexy only', the refusal built from the table", () => {
  assert.equal(M.moodWords("loveyou"), "sensual or sexy only");
  assert.equal(M.moodWords("touchme"), "heartbreak or sensual only");
  assert.equal(M.moodWords("medaseubody"), "no moods set yet");
  assert.equal(M.moodRefusal("Love You", "loveyou", "heartbreak"), "Love You is sensual or sexy only, not heartbreak.");
  assert.equal(M.moodRefusal("Touch Me", "touchme", "sexy"), "Touch Me is heartbreak or sensual only, not sexy.");
});
