/* A song's own extra Meta pixel (18 Dec 2026). Luke runs the Survivors ads from his dad's ad account
   (Glen Power is on the song), so that song's page also sends its events to a pixel in that business.
   songs.json "pixel" (optional, digits only) -> the page's data-pixel -> js/song.js inits it beside ours,
   and /api/capi sends the same events to it too when its own token is on Netlify
   (META_CAPI_TOKEN_<pixel>). Our own pixel keeps getting everything, as before.
   All ids here are made up. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { problems } from "../netlify/lib/songs.mjs";
import { render } from "../tools/song-page.mjs";
import { graphRequest, PIXEL_ID, extraPixel } from "../netlify/lib/capi.mjs";

const base = { slug: "madeup", title: "Made Up", date: "2026-12-18", cover: "assets/listen-madeup-cover-v1.jpg",
  coverWeb: "assets/madeup-cover-600-v1.webp", share: "assets/share-madeup-1200-v1.jpg", spotifyTrack: "",
  spotifyArtist: "https://open.spotify.com/artist/29kaubgb6Esvwu0idVndGy" };

test("songs.json: a pixel is optional, digits only, and never our own one again", () => {
  assert.deepEqual(problems([base]), []);
  assert.deepEqual(problems([{ ...base, pixel: "1234567890123456" }]), []);
  for (const bad of ["12345", "abc1234567890123", "1234567890123456 ", PIXEL_ID]) {
    assert.equal(problems([{ ...base, pixel: bad }]).length, 1, bad);
  }
});

test("the page carries the song's pixel (empty when it has none)", () => {
  assert.match(render({ ...base, pixel: "1234567890123456" }, base.spotifyArtist), /data-pixel="1234567890123456"/);
  assert.match(render(base, base.spotifyArtist), /data-pixel=""/);
});

test("the server sends to the pixel it is asked for; ours stays the default", () => {
  assert.match(graphRequest([], "t", "").url, new RegExp("/" + PIXEL_ID + "/events$"));
  assert.match(graphRequest([], "t", "", "1234567890123456").url, /\/1234567890123456\/events$/);
});

test("extraPixel: the song's own pixel, found by the page address, and its token's name", () => {
  const songs = [{ ...base, pixel: "1234567890123456" }, { ...base, slug: "other" }];
  assert.deepEqual(extraPixel("https://badscandal.com/madeup?utm_source=meta", songs), { id: "1234567890123456", env: "META_CAPI_TOKEN_1234567890123456" });
  assert.equal(extraPixel("https://badscandal.com/other", songs), null);
  assert.equal(extraPixel("https://badscandal.com/nosuchsong", songs), null);
  assert.equal(extraPixel("not a url", songs), null);
});

test("js/song.js: the page inits its song's pixel beside ours, and only a pixel-shaped value", () => {
  const src = readFileSync(new URL("../js/song.js", import.meta.url), "utf8");
  /* the rule itself, kept small so it can be read: */
  assert.match(src, /var EXTRA = \/\^\\d\{15,16\}\$\/\.test\(M\.getAttribute\("data-pixel"\) \|\| ""\) \? M\.getAttribute\("data-pixel"\) : "";/);
  assert.match(src, /if \(EXTRA && EXTRA !== PIXEL\) \{ fbq\("set", "autoConfig", false, EXTRA\); fbq\("init", EXTRA\); \}/);
  /* and the file still parses */
  assert.doesNotThrow(() => new vm.Script(src));
});
