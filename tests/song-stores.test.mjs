// 19 Dec 2026: The artist store chart no longer mounts. Keep the platform aggregation and renderer checks.
/* The other music apps on a song page (19 Dec 2026). Luke: people ask if Survivors is on Apple Music, Deezer and
   Amazon Music. Spotify stays THE button (the ads learn from SpotifyClick); a song may add a small row under it
   with songs.json "stores". Those taps go to Meta as their own event, StoreClick, never as SpotifyClick, and
   HQ's Pages says which platform people tapped. Made-up ids only, except the checks on the real list. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { problems, SONGS, STORE_NAMES } from "../netlify/lib/songs.mjs";
import { render } from "../tools/song-page.mjs";
import { buildEvents, eventCodes } from "../netlify/lib/capi.mjs";
import { dashboard, LINKS, summarize } from "../netlify/lib/admin.mjs";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const ART = "https://open.spotify.com/artist/29kaubgb6Esvwu0idVndGy";
const STORES = { apple: "https://music.apple.com/album/made-up/1234567890?i=1234567891", deezer: "https://www.deezer.com/track/123456789",
  amazon: "https://music.amazon.com/albums/B0ABCDEFGH?trackAsin=B0ABCDEFGJ" };
const base = { slug: "madeup", title: "Made Up", date: "2026-12-18", cover: "assets/listen-madeup-cover-v1.jpg",
  coverWeb: "assets/madeup-cover-600-v1.webp", share: "assets/share-madeup-1200-v1.jpg",
  spotifyTrack: "https://open.spotify.com/track/0000000000000000000000", spotifyArtist: ART };

test("songs.json: stores are optional; only the three we know, each on its own site, the song itself", () => {
  assert.deepEqual(problems([base]), []);
  assert.deepEqual(problems([{ ...base, stores: STORES }]), []);
  assert.deepEqual(problems([{ ...base, stores: { deezer: STORES.deezer } }]), []);
  for (const bad of [{ apple: STORES.deezer }, { tidal: "https://tidal.com/track/1" }, { deezer: "http://www.deezer.com/track/1" }, { amazon: "https://music.amazon.com/artists/B0ABCDEFGH" },
    { apple: "https://music.apple.com/us/artist/x/1234567890" }, { deezer: "" }, [], "x", null]) {
    assert.equal(problems([{ ...base, stores: bad }]).length, 1, JSON.stringify(bad));
  }
});

test("the page: Spotify first and unchanged, the row under it only for a song that is out and has stores", () => {
  const h = render({ ...base, stores: STORES }, ART);
  const links = [...h.matchAll(/<a [^>]*data-store="([a-z]+)"[^>]*href="([^"]+)"[^>]*>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(links, [["spotify", base.spotifyTrack], ["apple", STORES.apple], ["deezer", STORES.deezer], ["amazon", STORES.amazon]]);
  /* 19 Dec 2026, updated on purpose: Luke asked for these to be full buttons like Spotify's, not a small "Also on" row.
     Each says "Listen on <app>" in the page's language (the inline script swaps "Spotify" for the app's name). */
  assert.match(h, /id="also"[\s\S]*class="st"[^>]*data-name="Apple Music"[\s\S]*>Listen on Apple Music<[\s\S]*>Listen on Deezer<[\s\S]*>Listen on Amazon Music</);
  assert.doesNotMatch(h, />Also on</);
  assert.match(read("tools/song-template.html"), /\.st\{display:flex[^}]*height:58px/, "the same height as the Spotify button");
  for (const s of [base, { ...base, stores: STORES, spotifyTrack: "" }]) {
    assert.doesNotMatch(render(s, ART), /id="also"|data-store="(apple|deezer|amazon)"/);
  }
  assert.doesNotMatch(h, /\{\{/);
});

test("Survivors has all three; the other songs stay Spotify only", () => {
  assert.deepEqual(Object.keys(SONGS.find((s) => s.slug === "survivors").stores), ["apple", "deezer", "amazon"]);
  assert.deepEqual(SONGS.filter((s) => s.stores).map((s) => s.slug), ["survivors"]);
  assert.deepEqual(LINKS.find((l) => l.id === "survivors").stores, ["apple", "deezer", "amazon"]);
  assert.deepEqual(LINKS.find((l) => l.id === "touchme").stores, []);
});

const REQ = { ip: "203.0.113.7", ua: "x", country: "BR", origin: "https://badscandal.com" };
test("Meta, server side: StoreClick with the platform's name; a platform we don't know is dropped", async () => {
  const ev = (o) => buildEvents({ ev: [{ id: "aaaaaaaaaaaa", ...o }], url: "https://badscandal.com/survivors", ux: "clip 1" }, REQ);
  const [e] = await ev({ n: "StoreClick", s: "apple" });
  assert.equal(e.event_name, "StoreClick");
  assert.deepEqual(e.custom_data, { content_name: "Survivors", service: "apple", utm_content: "clip 1" });
  for (const s of ["spotify", "evil", "constructor", undefined]) assert.deepEqual(await ev({ n: "StoreClick", s }), [], String(s));
  assert.equal((await ev({ n: "SpotifyClick" }))[0].custom_data.service, "spotify");
  assert.equal(eventCodes(["StoreClick"]), "st");
});

/* js/song.js run for real, in a tiny made-up page */
function page({ geo = "BR", eu = "0", consent = null } = {}) {
  const sent = [], fb = [], on = {};
  const el = (attrs) => ({ attrs, hidden: false, href: attrs.href || "", firstChild: { nodeValue: "" }, textContent: "", getAttribute: (k) => attrs[k] ?? null, addEventListener() {}, querySelector: () => null });
  const els = { song: el({ "data-slug": "madeup", "data-title": "Made Up", "data-artist": ART, "data-track": base.spotifyTrack }), sp: el({ "data-store": "spotify" }), consent: el({}), cyes: el({}), cno: el({}) };
  const apple = el({ "data-store": "apple", href: STORES.apple });
  const store = { bs_consent: consent };
  const d = { documentElement: { getAttribute: (k) => ({ "data-eu": eu, "data-geo": geo, "data-dc": "0" })[k] ?? null, classList: { add() {}, remove() {} } }, referrer: "", visibilityState: "visible", cookie: "",
    getElementById: (id) => els[id] || null, querySelector: (q) => (/apple/.test(q) ? apple : null), addEventListener: (t, f) => { on[t] = f; }, createElement: () => ({}), head: { appendChild() {} } };
  const navigator = { userAgent: "Mozilla/5.0 (iPhone)", languages: ["en"], language: "en", maxTouchPoints: 5, sendBeacon: (u, s) => { sent.push([u, JSON.parse(s)]); return true; } };
  const ls = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const w = { document: d, navigator, location: { protocol: "https:", hostname: "badscandal.com", search: "", href: "https://badscandal.com/madeup" }, localStorage: ls, sessionStorage: ls,
    performance: { now: () => 5000 }, screen: { width: 390, height: 844 }, crypto: globalThis.crypto, URL, URLSearchParams, Intl, setTimeout: (f) => f(), setInterval: () => 0, clearInterval() {}, requestAnimationFrame: (f) => f(),
    addEventListener() {}, removeEventListener() {}, __bsReady: 100, __bsSong: { at: 0 } };
  w.window = w;
  vm.runInNewContext(read("js/song.js"), w);
  const q = w.fbq && w.fbq.queue; /* Meta's stub keeps every call until its script loads */
  const tap = (a, extra) => on.click({ isTrusted: true, target: { closest: () => a }, preventDefault() { throw new Error("the link must be followed as it is"); }, ...extra });
  return { sent, apple, tap, meta: () => (q ? [...q].map((x) => [...x]).filter((x) => x[0] === "trackCustom") : fb) };
}

/* 19 Dec 2026, updated on purpose: every streaming tap now ALSO sends StreamClick (Luke: "make the pixel count apple
   music deezer and amazon too"), with its own id, so the ads can aim at a tap to any app. StoreClick is unchanged. */
test("a tap on Apple Music: counted as apple, StoreClick + StreamClick to Meta once on each side with matching ids, never SpotifyClick", () => {
  const p = page();
  p.tap(p.apple);
  const hits = p.sent.filter(([u, b]) => u === "/api/hit" && b.t === "click").map(([, b]) => b);
  assert.deepEqual(hits.map((b) => [b.k, b.b]), [["apple", undefined]]);
  const meta = p.meta();
  assert.deepEqual(meta.map((x) => x[1]), ["StoreClick", "StreamClick"]);
  assert.deepEqual(meta.map((x) => x[2].service), ["apple", "apple"]);
  assert.notEqual(meta[0][3].eventID, meta[1][3].eventID);
  const capi = p.sent.filter(([u]) => u === "/api/capi").flatMap(([, b]) => b.ev).filter((e) => e.n !== "PageView" && e.n !== "ViewContent");
  assert.deepEqual(capi, [{ n: "StoreClick", id: meta[0][3].eventID, s: "apple" }, { n: "StreamClick", id: meta[1][3].eventID, s: "apple" }]);
});

test("a tap on Spotify: SpotifyClick as before, plus StreamClick for spotify, each with its own id on both sides", () => {
  const p = page();
  const sp = { attrs: { "data-store": "spotify" }, getAttribute(k) { return this.attrs[k] ?? null; } };
  try { p.tap(sp); } catch {} /* the Spotify tap opens the app itself (preventDefault), which this made-up page refuses */
  const meta = p.meta();
  assert.deepEqual(meta.map((x) => x[1]), ["SpotifyClick", "StreamClick"]);
  assert.equal(meta[1][2].service, "spotify");
  const capi = p.sent.filter(([u]) => u === "/api/capi").flatMap(([, b]) => b.ev).filter((e) => e.n !== "PageView" && e.n !== "ViewContent");
  assert.deepEqual(capi.map((e) => [e.n, e.id, e.s]), [["SpotifyClick", meta[0][3].eventID, undefined], ["StreamClick", meta[1][3].eventID, "spotify"]]);
});

test("Meta, server side: StreamClick for Spotify and the three apps, anything else dropped", async () => {
  const ev = (o) => buildEvents({ ev: [{ id: "bbbbbbbbbbbb", n: "StreamClick", ...o }], url: "https://badscandal.com/survivors" }, REQ);
  for (const s of ["spotify", "apple", "deezer", "amazon"]) {
    const [e] = await ev({ s });
    assert.deepEqual([e.event_name, e.custom_data.service], ["StreamClick", s], s);
  }
  for (const s of ["evil", "constructor", undefined]) assert.deepEqual(await ev({ s }), [], String(s));
  assert.equal(eventCodes(["SpotifyClick", "StreamClick"]), "sc.sm");
});

test("no consent (EU), or a script's click: counted, but nothing goes to Meta", () => {
  const eu = page({ geo: "IE", eu: "1" });
  eu.tap(eu.apple);
  assert.equal(eu.meta().length, 0);
  assert.equal(eu.sent.some(([u]) => u === "/api/capi"), false);
  assert.equal(eu.sent.some(([, b]) => b.t === "click" && b.k === "apple"), true);
  const bot = page();
  bot.tap(bot.apple, { isTrusted: false });
  assert.equal(bot.meta().length, 0);
  assert.equal(bot.sent.find(([, b]) => b.t === "click")[1].b, "synthetic");
});

test("the Apple link opens the visitor's own country's Apple Music, when it is one we know", () => {
  assert.equal(page({ geo: "BR" }).apple.href, "https://music.apple.com/br/album/made-up/1234567890?i=1234567891");
  assert.equal(page({ geo: "IE", eu: "1" }).apple.href, "https://music.apple.com/ie/album/made-up/1234567890?i=1234567891");
  for (const geo of ["XK", "", "../"]) assert.equal(page({ geo }).apple.href, STORES.apple, geo);
});

/* ---------- HQ, Pages ---------- */
test("HQ: the platforms people tapped, Spotify first, the ones on the page shown even at 0", () => {
  const f = { visits: 50, spotify: 15, stores: { spotify: 15, apple: 4, deezer: 0, amazon: 1, youtube: 0 } };
  const r = L.platformRows(f, ["apple", "deezer", "amazon"]);
  assert.deepEqual(r.map((x) => [x.name, x.n]), [["Spotify", 15], ["Apple Music", 4], ["Amazon Music", 1], ["Deezer", 0]]);
  assert.equal(r[0].share, 0.75);
  assert.equal(r[1].ofVisits, 0.08);
  assert.deepEqual(L.platformRows(f, []).map((x) => x.k), ["spotify", "apple", "amazon"], "what was tapped shows even when it is off the page now");
  assert.deepEqual(L.platformRows({ visits: 9, spotify: 3, stores: { spotify: 3 } }, []), [], "Spotify only: nothing to compare, no card");
  const none = L.platformRows({ visits: 0, spotify: 0, stores: {} }, ["apple"]);
  assert.deepEqual(none.map((x) => [x.k, x.n, x.share, x.ofVisits]), [["spotify", 0, null, null], ["apple", 0, null, null]]);
  assert.deepEqual(L.platformRows(null, null), []);
  for (const k of Object.keys(STORE_NAMES)) assert.equal(L.platformName(k), STORE_NAMES[k], "one name on the page and in HQ");
});

test("HQ: the numbers behind the card: one tap per visit per platform, bots left out", () => {
  const T = Date.parse("2026-12-19T15:00:00Z");
  const e = (type, o, ts) => ({ type, page: "survivors", src: "ig", country: "br", city: "", ts, bot: "-", target: "-", ...o });
  const s = summarize([
    e("view", { visitor: "a", pv: "p1", ms: 200 }, T), e("click", { visitor: "a", pv: "p1", target: "apple", ms: 2000 }, T + 2000), e("click", { visitor: "a", pv: "p1", target: "apple", ms: 2500 }, T + 2500),
    e("click", { visitor: "a", pv: "p1", target: "spotify", ms: 9000 }, T + 9000),
    e("view", { visitor: "b", pv: "p2", ms: 200 }, T), e("click", { visitor: "b", pv: "p2", target: "deezer", ms: 10, bot: "fasttap" }, T + 10),
  ], ["2026-12-19"], "survivors");
  const d = dashboard(s, summarize([], ["2026-12-18"], "survivors"), ["2026-12-19"], "survivors");
  assert.deepEqual(L.platformRows(d.funnel, d.links.find((l) => l.id === "survivors").stores).map((x) => [x.k, x.n]), [["spotify", 1], ["apple", 1], ["deezer", 0], ["amazon", 0]]);
});

/* 19 Dec 2026: store clicks and the visit log are now in the Ads workspace. */
test("HQ: the store card is in Ads and an Apple Music tap is a tap in the visit log", () => {
  const H = read("hq.html"), J = read("js/hq-traffic.js");
  assert.match(H, /id="trafficPanel"[\s\S]+id="platCard"[\s\S]+id="platforms"/);
  assert.match(J, /HQLib\.tappedAny\(r\)/);
  assert.match(J, /HQLib\.platformRows\(/);
  assert.equal(L.tappedAny({ spotify: false, other: ["apple"] }), true);
  assert.equal(L.tappedAny({ spotify: true, other: [] }), true);
  assert.equal(L.tappedAny({ spotify: false, other: [] }), false);
});
