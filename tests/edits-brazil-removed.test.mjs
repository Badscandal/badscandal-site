/* 19 Dec 2026 (Luke: "fully remove the brazilian female power from the hq farm the accounts section and from the creator
   section remove it all"). Female power (Brazil) is gone: the group "lines", the edit style girlpower, the renderer style
   gp-line, the genre girlpowerbr, the caption family girlpower, the upload category "lines" and Make's photo picker.
   Nothing offers it and no new job takes it; an edit made before that day still files under "lines" and reads its old
   name. Nothing here is real: every id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../netlify/lib/edits.mjs";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as I from "../netlify/lib/ideas.mjs";

const keys = (list) => list.map((x) => x.key);

test("nothing offers Female power (Brazil): the server's lists, the families, the upload categories, the caption families", () => {
  assert.ok(!keys(E.GROUPS).includes("lines"));
  assert.ok(!keys(E.GENRES).includes("girlpowerbr"));
  assert.ok(!keys(E.EDIT_STYLES).includes("girlpower"));
  assert.ok(!keys(E.STYLES).includes("gp-line"));
  assert.ok(!keys(B.FAMILIES).includes("lines"));
  assert.ok(!keys(P.OWN_KINDS).includes("lines"));
  assert.ok(!P.OWN_KINDS.some((k) => k.group === "lines"));
  assert.ok(!keys(I.FAMILIES).includes("girlpower"));
  for (const list of [E.GROUPS, E.GENRES, E.EDIT_STYLES, E.STYLES, B.FAMILIES, P.OWN_KINDS, I.FAMILIES]) assert.ok(!/Brazil/.test(JSON.stringify(list)));
});

test("a new job for it is refused", () => {
  const SONGS = ["loveyou", "touchme"], OPTS = { codex: true, forDirect: true, workerStyles: ["girlpower", "dialogue"] };
  const refused = (b) => assert.throws(() => E.validateJob(b, SONGS, OPTS), (e) => e instanceof E.EditsError && e.status === 400, JSON.stringify(b));
  refused({ editStyle: "girlpower", genre: "girlpowerbr", n: 3 });
  refused({ editStyle: "girlpower", song: "touchme", mood: "heartbreak", genre: "romance", n: 1 });
  refused({ editStyle: "girlpower", song: "touchme", mood: "heartbreak", genre: "girlpowerbr", n: 1 });
  refused({ song: "touchme", styles: ["gp-line"], n: 1 });
});

test("an edit made before still files under its group and reads its old name", () => {
  assert.equal(E.groupOfStyle("gp-line"), "lines");
  assert.equal(E.groupOfJob({ editStyle: "girlpower" }), "lines");
  assert.equal(E.groupLabel("lines"), "Female power (Brazil)");
  assert.deepEqual(E.RETIRED_GROUPS, { lines: "Female power (Brazil)" });
  assert.equal(E.recipeLine({ style: "gp-line" }), "Female power (Brazil) · Portuguese line");
  assert.equal(E.reviewGenre({ style: "gp-line" }), "other");
});

test("the page: no Brazil genre, group or photo picker in js/hq-edits.js", () => {
  const js = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  for (const gone of ['"girlpowerbr"', 'key: "lines"', "photoPickHtml", "gpPhotosOf"]) assert.ok(!js.includes(gone), gone);
});
