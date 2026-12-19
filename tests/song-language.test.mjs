/* 19 Dec 2026: the song pages pick the language by country first (Brazil: Portuguese; Spanish-speaking Latin
   America: Spanish), then the device language, and a tapped EN / ES / PT wins and is kept. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const page = readFileSync(new URL("../survivors.html", import.meta.url), "utf8");
const inline = page.slice(page.indexOf("<script>/* Before first paint") + 8, page.indexOf("</script>", page.indexOf("<script>/* Before first paint")));

function open({ geo = "", device = "en-US", stored = null } = {}) {
  const el = () => ({ textContent: "", hidden: false, firstChild: { nodeValue: "" }, className: "", attrs: {}, getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = v; }, querySelector: () => el() });
  const ids = {}, buttons = ["en", "es", "pt"].map((l) => { const b = el(); b.attrs["data-lang"] = l; return b; });
  const song = el(); Object.assign(song.attrs, { "data-date": "2026-12-18", "data-track": "https://open.spotify.com/track/x", "data-artist": "https://open.spotify.com/artist/y" });
  ids.song = song;
  const html = el(); html.attrs["data-geo"] = geo;
  const store = stored ? { bs_lang: stored } : {};
  const window = {};
  const ctx = { window, navigator: { languages: [device], language: device }, localStorage: { getItem: (k) => store[k] ?? null },
    document: { documentElement: html, getElementById: (id) => (ids[id] ||= el()), querySelectorAll: () => buttons }, Date, Math, String, performance: { now: () => 1 } };
  vm.runInNewContext(inline, ctx);
  return { lang: window.__bsLang, button: ids.spt.textContent, on: buttons.filter((b) => b.className === "on").map((b) => b.attrs["data-lang"]), htmlLang: html.lang, say: window.__bsSay, ids, html, buttons };
}

test("Brazil opens in Portuguese and Spanish-speaking Latin America in Spanish, whatever the phone's language", () => {
  assert.deepEqual([open({ geo: "BR" }).lang, open({ geo: "BR" }).button], ["pt", "Ouvir no Spotify"]);
  for (const cc of ["MX", "AR", "CO", "CL", "PE", "VE", "EC", "GT", "CU", "BO", "DO", "HN", "PY", "SV", "NI", "CR", "PA", "UY", "PR"]) {
    const p = open({ geo: cc });
    assert.deepEqual([p.lang, p.button, p.on], ["es", "Escuchar en Spotify", ["es"]], cc);
  }
});

test("everywhere else follows the device language as before, and a missing country changes nothing", () => {
  assert.equal(open({ geo: "IE" }).lang, "en");
  assert.equal(open({ geo: "DE", device: "de-DE" }).button, "Auf Spotify anhören");
  assert.equal(open({ geo: "ES", device: "en-GB" }).lang, "en"); /* Spain is not Latin America: the phone decides */
  assert.equal(open({ geo: "", device: "pt-BR" }).lang, "pt");
  assert.deepEqual(open({ geo: "US" }).on, ["en"]);
});

test("a tapped language wins over the country and is the home page's own saved choice", () => {
  assert.equal(open({ geo: "BR", stored: "en" }).button, "Listen on Spotify");
  assert.equal(open({ geo: "IE", stored: "es" }).lang, "es");
  assert.equal(open({ geo: "BR", stored: "xx" }).lang, "pt"); /* a value that is not one of the three is ignored */
  const p = open({ geo: "MX" });
  p.say("pt");
  assert.deepEqual([p.ids.spt.textContent, p.html.lang, p.buttons.filter((b) => b.className === "on").map((b) => b.attrs["data-lang"])], ["Ouvir no Spotify", "pt", ["pt"]]);
});

test("every song page has the three buttons, and the script keeps the choice without reloading", () => {
  for (const f of ["survivors", "loveyou", "medaseubody", "touchme"]) {
    const h = readFileSync(new URL("../" + f + ".html", import.meta.url), "utf8");
    assert.match(h, /<div class="lang" role="group" aria-label="Language"><button type="button" data-lang="en"><span>EN<\/span><\/button><button type="button" data-lang="es"><span>ES<\/span><\/button><button type="button" data-lang="pt"><span>PT<\/span><\/button><\/div>/, f);
  }
  const js = readFileSync(new URL("../js/song.js", import.meta.url), "utf8");
  assert.match(js, /set\("localStorage", "bs_lang", l\)/);
  assert.match(js, /window\.__bsSay\(l\)/);
  const tap = js.slice(js.indexOf('closest(".lang button")'), js.indexOf("/* ---- where the visit came from"));
  assert.doesNotMatch(tap, /reload|hit\(|fbq/);
});
