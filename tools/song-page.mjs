/* Renders one song page from tools/song-template.html + its /songs.json entry (10 Nov 2026).
   Used by tools/new-song.mjs (writes the files) and tests/songs.test.mjs (checks every <slug>.html
   still matches the list). No dependencies. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STORE_NAMES, storeKeys } from "../netlify/lib/songs.mjs";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const TEMPLATE = fileURLToPath(new URL("./song-template.html", import.meta.url));
export const EDGE = fileURLToPath(new URL("../netlify/edge-functions/song-geo.js", import.meta.url));

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* 19 Dec 2026: Apple Music, Deezer and Amazon Music under the Spotify button. Only for a song that is out and has
   "stores" in songs.json; every other page gets nothing here. Same day, Luke: "make those buttons more apparent like
   the spotify one": each is a full-size button like Spotify's, in the page's own black and white (Spotify's green
   stays the one colour). The words are the Spotify button's own, with the app's name, so they follow the language. */
function alsoRow(song) {
  const keys = song.spotifyTrack ? storeKeys(song) : [];
  if (!keys.length) return "";
  return `  <div id="also" class="also">` +
    keys.map((k) => `<a class="st" data-store="${k}" data-name="${esc(STORE_NAMES[k])}" rel="noopener" href="${esc(song.stores[k])}"><span>Listen on ${esc(STORE_NAMES[k])}</span></a>`).join("") + "</div>\n";
}

export function longDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${d} ${months[m - 1]} ${y}`;
}

/* The page as it is served. Everything that depends on the visitor's clock (Follow vs Listen,
   the countdown) is decided by the page's inline script; the HTML only carries the no-JS fallback,
   which depends on the list alone, so a rebuild on any day gives the same file. */
export function render(song, artistUrl, template = readFileSync(TEMPLATE, "utf8")) {
  const artist = song.spotifyArtist || artistUrl;
  const out = !!song.spotifyTrack;
  const v = {
    SLUG: song.slug,
    TITLE: song.title,
    DATE: song.date,
    TRACK: song.spotifyTrack || "",
    PIXEL: song.pixel || "",
    ARTIST: artist,
    COVER_WEB: song.coverWeb,
    SHARE: song.share,
    DESC: out ? "Out now. Listen on Spotify." : `Out ${longDate(song.date)}. Follow on Spotify.`,
    BUTTON_HREF: out ? song.spotifyTrack : artist,
    BUTTON_LABEL: out ? "Listen on Spotify" : "Follow on Spotify",
  };
  return template.replace("  {{{ALSO}}}\n", () => alsoRow(song)).replace(/\{\{([A-Z_]+)\}\}/g, (all, k) => {
    if (!(k in v)) throw new Error("song-template.html: unknown placeholder " + all);
    return esc(v[k]);
  });
}

/* The edge function's path list (it must be a literal there). */
export function edgeConfig(songs) {
  const lines = songs.map((s) => `  "/${s.slug}", "/${s.slug}.html", "/${s.slug}/",`);
  return "export const config = { path: [\n" + lines.join("\n") + "\n] };";
}
export const EDGE_RE = /export const config = \{ path: \[[\s\S]*?\] \};/;
