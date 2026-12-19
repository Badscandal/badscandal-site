/* 19 Dec 2026 (Luke: "make this site wide"): the pages that use js/i18n.js open in Portuguese from Brazil and in
   Spanish from Spanish-speaking Latin America; a tapped EN / ES / PT still wins; elsewhere the device decides. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const js = read("js/i18n.js");
const pick = js.slice(js.indexOf("var LANGS ="), js.indexOf("/* ---------- plain text nodes"));
function lang({ geo = null, device = ["en-US"], stored = null } = {}) {
  const ctx = { localStorage: { getItem: () => stored }, navigator: { languages: device, language: device[0] }, String,
    document: { documentElement: { getAttribute: (k) => (k === "data-geo" ? geo : null) } } };
  return vm.runInNewContext(pick + ";lang", ctx);
}
const LATAM = ["MX", "AR", "CO", "CL", "PE", "VE", "EC", "GT", "CU", "BO", "DO", "HN", "PY", "SV", "NI", "CR", "PA", "UY", "PR"];

test("the site opens in Portuguese from Brazil and in Spanish from Spanish-speaking Latin America", () => {
  assert.equal(lang({ geo: "BR" }), "pt");
  for (const cc of LATAM) assert.equal(lang({ geo: cc }), "es", cc);
  assert.equal(lang({ geo: "br", device: ["de-DE"] }), "pt");
});

test("a tapped language wins, and without one of those countries the device language decides as before", () => {
  assert.equal(lang({ geo: "BR", stored: "en" }), "en");
  assert.equal(lang({ geo: "MX", stored: "pt" }), "pt");
  assert.equal(lang({ geo: "IE" }), "en");
  assert.equal(lang({ geo: "ES", device: ["en-GB"] }), "en");
  assert.equal(lang({ geo: "US", device: ["fr-FR", "es-US"] }), "es");
  assert.equal(lang({ geo: "", device: ["pt-PT"] }), "pt");
  assert.equal(lang({ geo: null, device: ["de-DE"] }), "en");
});

test("the song pages and the rest of the site use the same list of countries", () => {
  const list = (s) => (s.match(/\/\^\(MX\|[A-Z|]+\)\$\//) || [""])[0];
  assert.equal(list(js), "/^(" + LATAM.join("|") + ")$/");
  assert.equal(list(read("tools/song-template.html")), list(js));
});

test("every page that loads the language script carries the country slot, and the live ones are in the edge function's list", () => {
  const edge = read("netlify/edge-functions/site-geo.js");
  assert.match(edge, /export \{ default \} from "\.\/song-geo\.js";/);
  const paths = [...edge.slice(edge.indexOf("export const config")).matchAll(/"(\/[^"]*)"/g)].map((m) => m[1]);
  const hidden = ["store", "us"]; /* taken down in _redirects: never served, so not in the list */
  for (const f of readdirSync(new URL("../", import.meta.url)).filter((f) => f.endsWith(".html"))) {
    const h = read(f);
    if (!h.includes('src="js/i18n.js"')) continue;
    assert.match(h, /<html lang="en" data-geo="">/, f);
    const slug = f.replace(/\.html$/, "");
    if (hidden.includes(slug)) continue;
    const want = slug === "index" ? ["/", "/index.html"] : ["/" + slug, "/" + slug + ".html", "/" + slug + "/"];
    for (const p of want) assert.ok(paths.includes(p), p + " is missing from site-geo.js");
  }
});
