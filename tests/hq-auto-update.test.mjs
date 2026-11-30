/* 30 Nov 2026 (Luke: "my phone still has 8 notifications so it didnt sync"): the phone app kept an HQ page from
   before two deploys. HQ now checks the live version and reloads itself when it comes back on screen. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../js/hq.js", import.meta.url), "utf8");
const sw = fs.readFileSync(new URL("../hq-sw.js", import.meta.url), "utf8");
const html = fs.readFileSync(new URL("../hq.html", import.meta.url), "utf8");

test("HQ knows its own version from the hq-lib url, and the service worker file carries the live one", () => {
  const mine = /js\/hq-lib\.js\?v=([0-9a-f]+)/.exec(html)[1];
  const live = /var V = "([0-9a-f]+)"/.exec(sw)[1];
  assert.equal(mine, live, "the page and the worker agree in one deploy");
  assert.match(src, /querySelector\('script\[src\*="hq-lib\.js\?v="\]'\)/);
  assert.match(src, /fetch\("\/hq-sw\.js\?check=" \+ versionAt, \{ cache: "no-store", credentials: "omit" \}\)/);
  assert.match(src, /\/var V = "\(\[0-9a-f\]\+\)"\//);
});

test("it reloads only when a new version is out, never in the sample and never while typing", () => {
  assert.match(src, /if \(sample \|\| !myVersion/);
  assert.match(src, /if \(!newVersion \|\| typing\(\)\) return false;/);
  assert.match(src, /INPUT\|TEXTAREA\|SELECT/);
  assert.match(src, /document\.addEventListener\("visibilitychange", function \(\) \{\n    if \(document\.hidden\) return;\n    if \(reloadIfNew\(\)\) return;\n    checkVersion\(reloadIfNew\);/);
  assert.match(src, /document\.addEventListener\("hq:refreshed", function \(\) \{ checkVersion\(null\); \}\);/);
});
