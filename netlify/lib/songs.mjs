/* The song list, for the server side (10 Nov 2026). The data lives in /songs.json at the repo
   root (also served to the song pages, no-store); everything that used to hard-code "Touch Me"
   reads it through here: hit.mjs (which pages are counted), capi.mjs (content_name for Meta),
   admin.mjs (the link picker), the edge function (via the test that checks its path list).
   Pure: no Netlify imports, so tests can run it. */
import DATA from "../../songs.json" with { type: "json" };
import LISTEN from "../../listen.json" with { type: "json" };

export const ARTIST_URL = DATA.spotifyArtist;
export const SONGS = DATA.songs.map((s) => ({ ...s, path: "/" + s.slug }));

const BY_SLUG = new Map(SONGS.map((s) => [s.slug, s]));
export function songBySlug(slug) {
  return BY_SLUG.get(String(slug || "")) || null;
}

/* "/touchme", "/touchme.html", "/touchme/" (any case) -> the song, else null. */
export function songFromPath(pathname) {
  const m = /^\/([a-z0-9-]+?)(?:\.html|\/)?$/i.exec(String(pathname || ""));
  return m ? songBySlug(m[1].toLowerCase()) : null;
}

/* The three URL shapes the edge function must cover per song. */
export function edgePaths() {
  return SONGS.flatMap((s) => ["/" + s.slug, "/" + s.slug + ".html", "/" + s.slug + "/"]);
}

/* Rules every entry must follow; tests/songs.test.mjs runs this. Returns a list of problems. */
/* paths the site already uses: never a song's address */
export const RESERVED = new Set(["admin", "api", "assets", "css", "js", "listen", "privacy", "stats", "store", "us", "live",
  "plugin", "activate", "index", "home", "netlify", "tests", "tools", "updatecleanslate", "404", "lukepower", "hq", "mcp", "staff"]);
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TRACK_RE = /^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/;
/* 18 Dec 2026: a song may also send to a pixel of its own (Survivors runs from Glen Power's ad account). Digits only. */
export const PIXEL_RE = /^\d{15,16}$/;
/* 19 Dec 2026: the other music apps a song page may offer in the small row under the Spotify button (songs.json
   "stores", optional, only the song itself on that app). Spotify stays the one big button. The order here is the
   order on the page; the keys are the counter's names (STORES in admin.mjs). */
export const STORE_NAMES = { apple: "Apple Music", deezer: "Deezer", amazon: "Amazon Music" };
const STORE_RE = {
  apple: /^https:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?album\/[a-z0-9-]+\/\d+\?i=\d+$/,
  deezer: /^https:\/\/www\.deezer\.com\/track\/\d+$/,
  amazon: /^https:\/\/music\.amazon\.com\/albums\/[A-Z0-9]{10}\?trackAsin=[A-Z0-9]{10}$/,
};
const storesOk = (x) => !!x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).every((k) => Object.hasOwn(STORE_RE, k) && STORE_RE[k].test(x[k]));
export const storeKeys = (s) => Object.keys(STORE_NAMES).filter((k) => s && s.stores && s.stores[k]);
const OUR_PIXEL = "1442285344656582"; /* = PIXEL_ID in capi.mjs (not imported: capi.mjs imports this file) */
export function problems(list = DATA.songs) {
  const out = [], seen = new Set();
  for (const s of list) {
    const at = `song "${s.slug}"`;
    if (!SLUG_RE.test(s.slug || "")) out.push(`${at}: slug must be lowercase letters/digits (dashes allowed)`);
    if (RESERVED.has(s.slug)) out.push(`${at}: slug clashes with an existing site path`);
    if (seen.has(s.slug)) out.push(`${at}: listed twice`);
    seen.add(s.slug);
    if (!s.title) out.push(`${at}: no title`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date || "")) out.push(`${at}: date must be YYYY-MM-DD`);
    for (const k of ["cover", "coverWeb", "share"]) if (!/^assets\/[\w.-]+-v\d+\.(jpg|webp)$/.test(s[k] || "")) out.push(`${at}: ${k} must be an assets/…-vN.jpg/webp file`);
    if (s.spotifyTrack && !TRACK_RE.test(s.spotifyTrack)) out.push(`${at}: spotifyTrack must be https://open.spotify.com/track/<id> (no ?si=)`);
    if ("pixel" in s && (!PIXEL_RE.test(s.pixel || "") || s.pixel === OUR_PIXEL)) out.push(`${at}: pixel must be another Meta pixel's id (15-16 digits), not ours`);
    if ("stores" in s && !storesOk(s.stores)) out.push(`${at}: stores may hold apple, deezer and amazon, each the song's own https link on that app`);
    if (!/^https:\/\/open\.spotify\.com\/artist\/[A-Za-z0-9]{22}$/.test(s.spotifyArtist || "")) out.push(`${at}: spotifyArtist must be https://open.spotify.com/artist/<id>`);
    for (const v of Object.values(s)) if (typeof v === "string" && /pre-?save|ffm\.to|feature\.fm|music\.badscandal\.com/i.test(v)) out.push(`${at}: no pre-save / Feature.fm links`);
  }
  return out;
}

/* ---------- the home card (16 Nov 2026, Webmaster: "a rule for when the card switches") ----------
   The card shows a song released in the last 7 days (the newest, so a new release takes over on its own day);
   otherwise the next song coming out; with nothing coming, the newest song out stays. Dates are YYYY-MM-DD in
   São Paulo, like everything on the desk. -> { slug, title, date, why } or null */
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dw = (d) => { const t = new Date(d + "T12:00:00Z"); return `${WD[t.getUTCDay()]} ${t.getUTCDate()} ${MO[t.getUTCMonth()]}`; };
const plus = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export function homeCardSong(list = DATA.songs, today) {
  const ok = (list || []).filter((s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.date || ""));
  const fresh = ok.filter((s) => s.date <= today && plus(s.date, 7) > today).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (fresh) return { slug: fresh.slug, title: fresh.title, date: fresh.date, why: `${fresh.title} came out ${dw(fresh.date)}: it stays on the card for its first 7 days (to ${dw(plus(fresh.date, 6))})` };
  const next = ok.filter((s) => s.date > today).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  if (next) return { slug: next.slug, title: next.title, date: next.date, why: `${next.title} is the next song out (${dw(next.date)}), with its countdown` };
  const last = ok.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return last ? { slug: last.slug, title: last.title, date: last.date, why: `Nothing is coming yet: ${last.title}, the newest song out, stays` } : null;
}
/* what the published home card shows now (listen.json as deployed), matched to its song by cover, then title */
export function homeCardNow() {
  const r = LISTEN.release || {};
  const s = SONGS.find((x) => x.cover === r.cover) || SONGS.find((x) => String(x.title).toLowerCase() === String(r.title || "").toLowerCase()) || null;
  return { slug: s ? s.slug : "", title: r.title || "", mode: r.mode || "", date: r.date || "" };
}
