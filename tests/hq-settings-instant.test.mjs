/* 11 Dec 2026 (Luke: "when settin the posts it bugs a bit make it instant its glitchy it kept resetting"): an account
   setting shows at once and an older answer from the server never puts the old value back */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
const grab = (name) => { const i = src.indexOf("  function " + name + "("); assert.ok(i >= 0, name); let d = 0, j = src.indexOf("{", i); for (let k = j; k < src.length; k++) { if (src[k] === "{") d++; else if (src[k] === "}" && --d === 0) return src.slice(i, k + 1); } };
const { putLocal, stale } = new Function("state", grab("putLocal") + "\n" + grab("stale") + "\nreturn { putLocal, stale };")(globalThis.__st = { facc: "a1" });

test("a setting goes into what's on screen at once, nested fields kept", () => {
  const a = { posting: { posts: 1, everyDays: 1, windows: [1] }, warming: { aroundPosts: { on: false, minutes: 5 } } };
  putLocal(a, { posting: { posts: 2, everyDays: 3 } });
  putLocal(a, { warming: { aroundPosts: { minutes: 9 } } });
  assert.deepEqual(a.posting, { posts: 2, everyDays: 3, windows: [1] });
  assert.deepEqual(a.warming.aroundPosts, { on: false, minutes: 9 });
});

test("an answer asked for before the save, during it, or for another account is old", () => {
  const st = globalThis.__st;
  st.fSaveAt = 1000; st.fSaving = 0;
  assert.equal(stale(999, "a1"), true);
  assert.equal(stale(1001, "a1"), false);
  st.fSaving = 1; assert.equal(stale(2000, "a1"), true);
  st.fSaving = 0; assert.equal(stale(2000, "b2"), true);
});

test("the account page is read fresh, never through a shared request from before a save", () => {
  assert.match(grab("loadFacc"), /get\("farm\/account\?id="/);
  assert.match(grab("loadFacc"), /if \(stale\(t0, id\)\) return;/);
  assert.match(grab("fSettings"), /putLocal\(a, part\)/);
});
