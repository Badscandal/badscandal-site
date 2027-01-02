/* HQ › Social Farm › Edits: styles, content banks, fan pages and "was it posted?" (stage C, 5 Dec 2026).
   Luke: "yes they can log the was it posted, start with c and then do A". Design + contract:
   docs/superpowers/specs/2026-12-05-hq-style-banks-design.md.

   Words: Luke reads "style"; the code, the API and the blobs say PRESET (presetId, presets), because "style" is
   already the renderer's `styles`, Make's `editStyle` and the recipe's `style`. A bank = the ready posts of one
   preset; bank id "unsorted" = no presetId (edits from before this). A PAGE is one fan page brand (an optional
   TikTok handle + an optional Instagram handle), never a Farm workspace account (ws/farm/accounts.json).

   Blob store "edits" (every shared document written through mutate()):
     banks/presets.json           [{id, family, name, fields, threshold, retired, createdAt, updatedAt}]
     banks/pages.json             [{id, family, name, tiktok, instagram, warming, runBy, retired, createdAt, updatedAt}]
     banks/taken/<YYYY-MM>.json   take rows (month of `at`, UTC): who took which edit for which page, when
     banks/seen/<YYYY-MM>.json    what a bot saw (month of `day`): exact | day | none, per page and platform
                                  (5 Dec 2026: + a person's "Mark posted" = an exact row with manual: true)
     banks/alerted.json           {keys: {"<edit>@<takenAt>:<platform>": iso}}: red edits HQ already messaged about
   The posted status, the banks and low stock are worked out when shown, never stored. Everything here is pure:
   the store and the clock are passed in (tests: tests/banks.test.mjs, tests/edits-banks.test.mjs,
   tests/mcp-posting.test.mjs). No real handle ever goes in this repo: Luke types his pages in HQ.

   5 Dec 2026 additions (spec §13: hold until posted, warming up, red messages; tests/banks-hold.test.mjs):
   - HOLD UNTIL POSTED EVERYWHERE. Luke: "i think nothing should be deleted from the HQ until that edit is confirmed as
     posted for that song a download should still be avaialbe in case we miss it, so for instance posted to ig and not
     tiktok it should be held until it's also posted there. and then it's green". A take snapshots the page's LIVE
     platforms (a handle, not warming up) into its row and record (`platforms`); required(row, page) = that snapshot
     (else the live platforms) cut to the platforms the page still has a handle for. A taken edit keeps its file until
     an exact sighting (a bot's, or a person's "Mark posted") stands on every required platform; only then
     posts.mjs finishDue moves it to 3 Used. A "day" sighting does not count; red finishes nothing.
   - WARMING UP. Luke: "right now it's warming up, so we won't be posting there yet. but we will use
     that account to post stuff." A page's `warming` lists the
     platforms it is not posting on yet: takes don't wait for them, posting_check skips them, post_seen refuses them.
   - RED -> A MESSAGE. Luke: "someone should get a message if there's an issue me or lilian". redAlerts sends ONE
     message from HQ to Luke (the shared admin inbox Lilian reads too) per run for edits newly red, once per
     edit, take and platform (banks/alerted.json); Social Farm's Home lists them (redLines). */
import { mutate, spDay, spStamp, dayWords, secretIn, StaffError, sendMessage } from "./staff.mjs";
import { MOODS } from "./moods.mjs";
import { CAPTIONS, EDIT_STYLES, EditsError, GENRES, GROUPS, STYLES, UPLOAD_GROUPS, cleanLine, filmWords, groupLabel, groupOfJob, groupOfStyle, isUploadGroup } from "./edits.mjs";

/* A family = a broad kind of content. A new family is one line here; its editStyles must be ones the Mac makes.
   7 Dec 2026 (Make rework, Luke: "do away with the need for us to categorise things, things auto-categorised"): a family
   IS a group now (netlify/lib/edits.mjs GROUPS: the same keys, the group's name). Every edit is filed under its group by
   its renderer style alone; a page keeps pointing at its family key, which is its group, so no page had to change.
   Saved styles (presets) are no longer needed: the code below that reads and writes them stays, so old data still reads,
   but HQ no longer offers them. The labels were "Stock edits" and "Girl Power (BR) lines". */
export const FAMILIES = [
  { key: "movie", label: "Movie edits", editStyles: ["dialogue", "lyric", "flow"] },
  { key: "anime", label: "Anime Edits", editStyles: ["anime"] },
  /* 6 Dec 2026: Female power (PR #154): Storyblocks stock, not films */
  { key: "stock", label: "Female power (English)", editStyles: ["badgirl", "journal"] }, /* 11 Dec 2026: + Herself Journal (her photos & videos) */
  /* 19 Dec 2026: Female power (Brazil) (family "lines") is gone: edits.mjs RETIRED_GROUPS */
  /* 2 Jan 2027 (Luke: "those need to be added in as a category so we can choose from when we're uploading"): upload
     categories (edits.mjs GROUPS upload: true). No edit style: the Mac makes nothing for them, a preset can't be saved
     for them, Luke uploads the finished videos. An account picks them in What it posts like any other. */
  { key: "couples", label: "Couples & romance", editStyles: [], upload: true },
  { key: "memes", label: "Memes", editStyles: [], upload: true },
];
/* 11 Dec 2026 (Luke: "female power and herself journal are mixed same thing … just needs options in make"): Herself
   Journal (edit style journal, her own photos and videos) is part of Female power (English), not a family of its own.
   PR #211 had a "journal" family live for a few hours: a page or preset saved with it reads as "stock", never refused. */
export const FAMILY_ALIAS = { journal: "stock" };
export const famKey = (k) => (typeof k === "string" && Object.prototype.hasOwnProperty.call(FAMILY_ALIAS, k) ? FAMILY_ALIAS[k] : k);
const aliasRec = (x) => {
  if (!x || typeof x !== "object") return x;
  const fam = famKey(x.family), styles = Array.isArray(x.styles) ? [...new Set(x.styles.map(famKey))] : x.styles;
  return fam === x.family && (!Array.isArray(x.styles) || styles.length === x.styles.length && styles.every((k, i) => k === x.styles[i])) ? x : { ...x, family: fam, styles };
};
export { GROUPS, UPLOAD_GROUPS, isUploadGroup };
/* exactly Make's options a style may fix (a later renderer option is one entry here once the Mac mini knows it) */
export const PRESET_FIELDS = ["mood", "genre", "editStyle", "styles", "caption", "couple"];
export const DEFAULT_THRESHOLD = 5;
/* under C there is one shared login: "who is posting" is a plain name (stage A replaces it with the login) */
export const POSTERS = ["Luke", "Lilian"];
export const RED_MS = 48 * 3600 * 1000;
export const DAY_WINDOW = 2;          /* a "day" sighting counts on the take's São Paulo day or the next 2 */
export const CHECK_DAYS = 7;          /* posting_check: takes of the last 7 days */
export const SEEN_EDIT_DAYS = 14;     /* post_seen: an edit taken for that page in the last 14 days */
export const MAX_ROWS = 3000;         /* take rows / sightings kept per month */
/* 7 Dec 2026 (Accounts, Luke: "add a youtube account to every option"): YouTube (Shorts) is a third app an account group
   can post on. No bot checks YouTube yet (BOT_PLATFORMS): a YouTube post is marked posted by hand (posts/posted). */
export const PLATFORMS = ["tiktok", "instagram", "youtube"];
export const PLATFORM_LABEL = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
export const BOT_PLATFORMS = ["tiktok", "instagram"];
export const PRESETS_KEY = "banks/presets.json";
export const GROUPS_KEY = "banks/groups.json";   /* 7 Dec 2026: {thresholds: {<group>: n}} (the low-stock line per group) */
export const PAGES_KEY = "banks/pages.json";
export const takenKey = (month) => "banks/taken/" + month + ".json";
export const seenKey = (month) => "banks/seen/" + month + ".json";
export const UNSORTED = "unsorted";
export const ALERTED_KEY = "banks/alerted.json";
export const ALERT_KEEP_MS = 30 * 86400000; /* a red key no longer red is forgotten 30 days after its message */
export const ALERT_MAX_LINES = 8;

/* Every admin check goes through here (under C everyone logged in was an admin).
   5 Dec 2026 (stage A1, separate logins): the login's role (netlify/lib/people.mjs who); a creator is not an admin. */
export function isAdmin(me) { return !!me && me.role === "admin"; }

const PRESET_ID = /^p[a-z0-9]{6,20}$/;
const PAGE_ID = /^pg[a-z0-9]{6,20}$/;
const HANDLE = /^[A-Za-z0-9._]{2,30}$/;
const YT_HANDLE = /^[A-Za-z0-9._-]{2,30}$/; /* 7 Dec 2026: a YouTube @handle may also have hyphens */
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (m, s = 400, code) => { throw new EditsError(m, s, code); };
const refuse = (m, code = "bad_request") => { throw new StaffError(m, code); };
const low = (s) => String(s || "").toLowerCase();
const listOf = (d) => (Array.isArray(d) ? d.filter((x) => x && typeof x === "object") : []);
const iso = (now) => new Date(now).toISOString();
const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const labelOf = (list, k) => (list.find((x) => x.key === k) || { label: "" }).label;
const orList = (labels) => labels.join(", ").replace(/, ([^,]*)$/, " or $1");
export const familyOf = (key) => FAMILIES.find((f) => f.key === famKey(key)) || null;
export const familyLabel = (key) => (familyOf(key) || { label: "" }).label;
const styleLabel = (k) => (STYLES.find((s) => s.key === k) || { label: k }).label;

export function newId(prefix, now = Date.now(), rand = Math.random) {
  return prefix + now.toString(36) + Math.floor(rand() * 36 ** 4).toString(36).padStart(4, "0");
}
/* the months a window touches, oldest first (UTC months, the keys' months) */
export function monthsBetween(fromMs, toMs) {
  const out = [];
  const a = new Date(Math.min(fromMs, toMs)), b = new Date(Math.max(fromMs, toMs));
  let y = a.getUTCFullYear(), m = a.getUTCMonth();
  while (y < b.getUTCFullYear() || (y === b.getUTCFullYear() && m <= b.getUTCMonth())) {
    out.push(y + "-" + String(m + 1).padStart(2, "0"));
    m++; if (m > 11) { m = 0; y++; }
  }
  return out;
}

/* ---------- reading ---------- */
export async function readPresets(store) { return listOf(await store.get(PRESETS_KEY, { type: "json" }).catch(() => null)).map(aliasRec); }
export async function readPages(store) { return listOf(await store.get(PAGES_KEY, { type: "json" }).catch(() => null)).map(aliasRec); }
/* the same, but a read that fails THROWS (review, 5 Dec 2026): finishDue must never take "couldn't read the pages" for
   "this page has no handle" and move an edit nobody posted to 3 Used */
export async function readPagesStrict(store) { return listOf(await store.get(PAGES_KEY, { type: "json" })).map(aliasRec); }
async function readMonths(store, keyOf, months, strict = false) {
  const docs = await Promise.all(months.map((m) => store.get(keyOf(m), { type: "json", ...(strict ? { consistency:"strong" } : {}) }).catch(e => { if (strict) throw e; return null; })));
  return docs.flatMap(listOf);
}
export const readTaken = (store, months) => readMonths(store, takenKey, months);
export const readSeen = (store, months, strict) => readMonths(store, seenKey, months, strict);

/* ---------- styles (presets) ---------- */

/* Make's options for a style, checked with newJob's rules and sentences (netlify/lib/edits.mjs), except the song/mood
   fit and needsWorker: those are checked at Make, when the song is picked and the Mac has said what it can make. */
export function cleanFields(family, fields) {
  const fam = familyOf(family);
  if (!fam) fail("Family: " + orList(FAMILIES.map((f) => f.label)) + ".");
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) fail("Pick the style's mood, genre and edit style.");
  const unknown = Object.keys(fields).filter((k) => !PRESET_FIELDS.includes(k));
  if (unknown.length) fail("Unknown setting: " + unknown.join(", ").slice(0, 60) + ". Nothing was saved.");
  /* 6 Dec 2026: a style with no song (Girl Power (BR)) has no mood: only its genre and edit style */
  const ns = EDIT_STYLES.find((x) => x.key === fields.editStyle && x.noSong);
  if (ns) {
    if (!fam.editStyles.includes(ns.key)) fail(ns.short + " isn't part of " + fam.label + ".");
    const g = fields.genre == null || fields.genre === "" ? ns.genres[0] : fields.genre;
    if (!ns.genres.includes(g)) fail(ns.short + " doesn't apply to " + (labelOf(GENRES, g) || "that genre") + ".");
    if (fields.mood != null && fields.mood !== "") fail(ns.short + " has no mood: leave the mood out.");
    if (fields.caption != null && fields.caption !== "") fail(ns.short + " has no captions: leave captions out.");
    return { mood: "", genre: g, editStyle: ns.key, styles: [ns.styles[0]] };
  }
  const mood = fields.mood;
  if (typeof mood !== "string" || !MOODS.some((m) => m.key === mood)) fail("Mood: " + orList(MOODS.map((m) => m.label)) + ".");
  const genre = fields.genre;
  if (typeof genre !== "string" || !GENRES.some((g) => g.key === genre)) fail("Genre: " + orList(GENRES.map((g) => g.label)) + ".");
  const es = EDIT_STYLES.find((x) => x.key === fields.editStyle);
  if (!es) fail("Edit style: " + orList(EDIT_STYLES.map((x) => x.short)) + ".");
  if (!fam.editStyles.includes(es.key)) fail(es.short + " isn't part of " + fam.label + ".");
  if (!es.genres.includes(genre)) fail(es.short + " doesn't apply to " + labelOf(GENRES, genre) + ".");
  if (!es.moods.includes(mood)) fail(es.short + " isn't made for a " + mood + " mood.");
  const raw = Array.isArray(fields.styles) ? fields.styles : typeof fields.styles === "string" ? fields.styles.split(",") : [];
  const styles = [...new Set(raw.map((s) => String(s).trim()).filter(Boolean))];
  if (!styles.length) styles.push(es.styles[0]);
  const off = styles.find((s) => !es.styles.includes(s));
  if (off) fail(styleLabel(off) + " isn't part of " + es.short + ".");
  const out = { mood, genre, editStyle: es.key, styles };
  const cap = fields.caption;
  if (es.options.includes("caption")) {
    const caption = cap == null || cap === "" ? CAPTIONS[0].key : cap;
    if (typeof caption !== "string" || !CAPTIONS.some((c) => c.key === caption)) fail("Captions: " + orList(CAPTIONS.map((c) => c.label)) + ".");
    out.caption = caption;
  } else if (cap != null && cap !== "") fail(es.short + " has no captions: leave captions out.");
  /* a style without the couple option (Bad girl: stock, no film couple) never carries it (a sent couple is ignored) */
  if (es.options.includes("couple")) out.couple = !(fields.couple === false || fields.couple === "false");
  return out;
}
function cleanThreshold(v, fallback) {
  if (v == null || v === "") return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 100) fail("Low-stock warning: a whole number from 0 to 100 (0 = never warn).");
  return n;
}
function cleanName(v, what) {
  const n = cleanLine(v, 60);
  if (n.length < 2 || n.length > 40) fail(what + ": 2 to 40 characters.");
  return n;
}
const liveClash = (list, name, self) => list.find((x) => !x.retired && x.id !== self && low(x.name) === low(name));

/* POST presets {id?, family, name, fields, threshold?} -> the preset. A new one needs all of it; a change keeps
   what it doesn't send. The family never changes. */
export async function savePreset(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const id = b.id == null || b.id === "" ? "" : String(b.id);
  if (id && !PRESET_ID.test(id)) fail("That style isn't on HQ any more.", 404, "unknown");
  const at = iso(now);
  let saved = null;
  await mutate(store, PRESETS_KEY, [], (doc) => {
    const list = listOf(doc);
    if (id) {
      const cur = list.find((p) => p.id === id);
      if (!cur) fail("That style isn't on HQ any more.", 404, "unknown");
      if (b.family != null && b.family !== "" && famKey(b.family) !== famKey(cur.family)) fail("A style stays in its family: retire it and make a new one.");
      const name = b.name == null ? cur.name : cleanName(b.name, "The style's name");
      if (!cur.retired && liveClash(list, name, id)) fail("There is already a style called " + name + ".");
      const fields = b.fields == null ? cur.fields : cleanFields(cur.family, b.fields);
      const threshold = cleanThreshold(b.threshold, cur.threshold);
      Object.assign(cur, { name, fields, threshold, updatedAt: at });
      saved = cur;
      return { replace: list };
    }
    const family = famKey(String(b.family || ""));
    if (!familyOf(family)) fail("Family: " + orList(FAMILIES.map((f) => f.label)) + ".");
    const name = cleanName(b.name, "The style's name");
    if (liveClash(list, name, "")) fail("There is already a style called " + name + ".");
    const fields = cleanFields(family, b.fields);
    let pid = newId("p", now);
    while (list.some((p) => p.id === pid)) pid = newId("p", now);
    saved = { id: pid, family, name, fields, threshold: cleanThreshold(b.threshold, DEFAULT_THRESHOLD), retired: false, createdAt: at, updatedAt: at };
    list.push(saved);
    return { replace: list };
  });
  return saved;
}
/* POST presets/retire {id, retired}: a retired style is not offered at Make; its leftovers can still be taken */
export async function retirePreset(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id || "");
  if (typeof b.retired !== "boolean") fail("Retire it or bring it back? (retired: true or false)");
  let saved = null;
  await mutate(store, PRESETS_KEY, [], (doc) => {
    const list = listOf(doc);
    const cur = list.find((p) => p.id === id);
    if (!cur) fail("That style isn't on HQ any more.", 404, "unknown");
    if (!b.retired && cur.retired && liveClash(list, cur.name, id)) fail("There is already a style called " + cur.name + ": rename one first.");
    cur.retired = b.retired; cur.updatedAt = iso(now);
    saved = cur;
    return { replace: list };
  });
  return saved;
}

/* "Dialogue scene · Heartbreak · Romance · Full screen · Couple only" (what Set up and Make say a style is) */
export function presetLine(p) {
  const f = (p && p.fields) || {};
  const es = EDIT_STYLES.find((x) => x.key === f.editStyle);
  if (!es) return "";
  if (es.noSong) return es.short + " · " + (es.lang === "pt" ? "Português" : es.lang);   /* 6 Dec 2026: no mood, one genre */
  const bits = [es.short, labelOf(MOODS, f.mood), labelOf(GENRES, f.genre)];
  /* 6 Dec 2026 (Pages round, persona): the dialogue look is called "Subtitle card" (what it is: the film's subtitles on a
     card, then the song), so it no longer shares a name with the Dialogue scene edit style; the plain one isn't said */
  const looks = f.styles || [];
  if (es.key === "dialogue" && !(looks.length === 1 && looks[0] === "movie-dialogue")) bits.push(looks.map((s) => (s === "movie-dialogue" ? "Subtitle card" : styleLabel(s))).join(", "));
  if (es.options.includes("caption")) bits.push(labelOf(CAPTIONS, f.caption));
  if (es.options.includes("couple")) bits.push(f.couple === false ? "Any scene" : "Couple only");
  /* 6 Dec 2026 (Social Farm UI overhaul): a word said once. A dialogue style with the dialogue look said "Dialogue scene"
     twice ("Dialogue scene · Heartbreak · Romance · Dialogue scene · Couple only") */
  return bits.filter((b, i) => b && bits.indexOf(b) === i).join(" · ");
}

/* ---------- pages (account groups) ---------- */

/* 7 Dec 2026 (Accounts, Luke: "an option to add a style that these accounts handle and we can group 3 accounts
   together"): a page record IS an account group: a name, up to 3 accounts (one handle per app: TikTok, Instagram,
   YouTube) and the styles it handles (`styles`: group keys, Movie edits / Female power (English) / Female power (Brazil)). `family` stays
   on the record as its first style, so old code and old rows read as before. A record from before has no `styles`:
   it reads as [family] (migrated on read, nothing rewritten). */
/* 11 Dec 2026 (Luke: "the niche is not set for those new phones the new tiktok and instagrm are just warmning ... set it
   that those are not set yet"): page.notSet === true = "What it posts: Not set yet". It posts NOTHING: no type, so it is
   never offered or given content, never asked to lock, never counted for a type; warming is the farm's and goes on. */
export const isNotSet = (page) => !!page && page.notSet === true;
export const stylesOf = (page) => {
  if (isNotSet(page)) return [];
  const own = page && Array.isArray(page.styles) ? page.styles.map(famKey).filter((k, i, a) => !!familyOf(k) && a.indexOf(k) === i) : [];
  return own.length ? own : page && familyOf(page.family) ? [famKey(page.family)] : [];
};
export const handlesStyle = (page, group) => !!group && stylesOf(page).includes(group);
/* 19 Dec: Accounts shows the group once. Retain the stored restriction and per-video consent
   for personal footage, including older uploads and accounts explicitly excluded before grouping. */
export const HER_STYLE = "hj-photo";
export const isHers = (rec) => !!rec && typeof rec === "object" && (rec.style === HER_STYLE || rec.hers === true);
export const hersByDefault = (page) => !!page && page.herPhotos === undefined && page.notSet !== true && stylesOf(page).includes("stock");
export const getsHers = (page) => !!page && !page.retired && (page.herPhotos === true || hersByDefault(page));
/* 26 Dec 2026 (Luke: "we need to update the account group section in calendar if i want to add a video myself which i
   will do a lot, for the new niches"): a niche "Not set yet" that was given its own name (page.name, not a
   handle) takes videos uploaded FOR IT: upload kind "niche:<page id>", filed as group "own" with rec.ownPage = that id.
   Such a video belongs to that niche alone: no movie/anime/stock niche, nor any other niche, may take or post it, and it
   stays its niche's after the niche gets a real type (only the upload choice goes away then). */
export const OWN_GROUP = "own";
export const OWN_KIND_PREFIX = "niche:";
export const ownNicheName = (page) => {
  const n = page && isNotSet(page) && !page.retired && typeof page.name === "string" ? page.name.trim() : "";
  return n && n.charAt(0) !== "@" ? n : "";
};
/* the niche a video was filed for ("" when it is not an own-niche video); isOwnFiled: it claims to be one at all
   (a damaged record with group "own" and no page is refused everywhere) */
export const isOwnFiled = (rec) => !!rec && typeof rec === "object" && (rec.group === OWN_GROUP || (rec.ownPage != null && rec.ownPage !== ""));
export const ownPageOf = (rec) => (isOwnFiled(rec) && typeof rec.ownPage === "string" ? rec.ownPage : "");
const ownMatch = (page, rec) => !!page && !page.retired && !!ownPageOf(rec) && page.id === ownPageOf(rec);
export const mayPost = (page, rec) => (!isHers(rec) || getsHers(page)) && (!isOwnFiled(rec) || ownMatch(page, rec));
/* 2 Jan 2027: the groups whose video books the niche's WHOLE group (TikTok, then Instagram, then its phone YouTube), so
   the same video reaches all three: Movie edits, Anime Edits, a named niche's own videos, Female power (English) on a
   niche that gets her photos, and (Luke: "it should go to all three of those accounts") the upload categories.
   farm.mjs calendarPair / phonePair and the New post picker (js/hq-edits.js plannerPairs) keep the same list. */
export const WHOLE_GROUPS = ["anime", "movie", OWN_GROUP, ...UPLOAD_GROUPS];
export const booksWhole = (group, page) => WHOLE_GROUPS.includes(group) || (group === "stock" && getsHers(page));
export const HERS_NONE = "Her photos & videos: no niche gets these yet. Check the account group for Female power (English) in Accounts.";
/* 11 Dec 2026 (Luke: "movie edits is locked to the correct accounts i wanna do the same with these, that once an
   instagram account and tiktok account exist in one type of content it asks lock to these accounts and that niche is
   locked in"): a niche (page) LOCKS a type (a group key) with page.locked = [types]. A type no live niche locked goes, as
   before, to every niche that posts it; once one or more niches locked it, it goes ONLY to those (the take refuses the
   rest: 409 code "locked"; the Library offers only them; Laura's lists follow the take). Her photos & videos keep their
   own lock (herPhotos). Locking needs a TikTok and an Instagram on the niche; Luke's login only (the route checks). */
export const lockedTypes = (page) => (page && Array.isArray(page.locked) ? GROUPS.map((g) => g.key).filter((k) => page.locked.includes(k)) : []);
export const isLocked = (pages, group) => (pages || []).some((p) => p && !p.retired && lockedTypes(p).includes(group));
/* may this niche be given an edit of this group (rec: the post record, for her photos & videos)? */
export function mayTake(page, rec, group, pages) {
  /* 26 Dec 2026: an own-niche video goes to its niche only (rec: the record, or an upload kind with ownPage) */
  if (group === OWN_GROUP || isOwnFiled(rec)) return ownMatch(page, rec);
  if (!page || page.retired || !handlesStyle(page, group)) return false;
  if (isHers(rec)) return getsHers(page);
  return !isLocked(pages, group) || lockedTypes(page).includes(group);
}
/* the groups a niche actually gets (what it posts, less the ones locked to other niches) */
export const typesFor = (page, pages) => stylesOf(page).filter((g) => !isLocked(pages, g) || lockedTypes(page).includes(g));
/* the groups HQ asks to lock on this niche: it posts them, has a TikTok AND an Instagram, and hasn't locked them yet */
export const lockOffers = (page) => (page && !page.retired && page.tiktok && page.instagram ? stylesOf(page).filter((g) => !lockedTypes(page).includes(g)) : []);
/* 11 Dec 2026 (Luke: "there should be the options to select accounts there in the library and once we do it asks us to
   lock and then everything is organised automatically once we choose the correct instagram and tiktok"): the Library
   card of a type with nowhere to go ticks one TikTok and one Instagram (YouTube if it likes) and sends them here.
   POST pages/pick {type, hers, accounts: [ids]} (Luke's login only: the route checks) -> {page, changed}.
   The accounts must be one niche's (one niche posts the same videos on each app); that niche then posts the type
   The lock is asked next, on the card (POST pages/lock). Ids only, never handles.
   Female power (English) is ONE niche with two styles (Luke: "female powerenglish and her photos are all part of herself
   journal just two differnt styles"): picking for either style makes the niche post Female power (English) AND get her
   photos & videos, both together; locking stock then sends both styles only there. */
export async function pickAccounts(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const type = String(b.type || ""), hers = b.hers === true;
  if (!GROUPS.some((g) => g.key === type)) fail("For which: " + orList(GROUPS.map((g) => g.label)) + "?");
  if (hers && type !== "stock") fail("Her photos & videos are Female power (English).");
  const ids = Array.isArray(b.accounts) ? b.accounts.map((x) => String(x == null ? "" : x).trim()).filter(Boolean) : [];
  if (!ids.length || ids.length > PLATFORMS.length) fail("Tick one TikTok and one Instagram (and a YouTube if you like).");
  const want = {};
  for (const id of ids) {
    const i = id.indexOf(":"), pl = id.slice(0, i), h = id.slice(i + 1).replace(/^@+/, "");
    if (i < 1 || !PLATFORMS.includes(pl) || !h) fail("That account isn't on HQ.", 404, "unknown");
    if (want[pl]) fail("One account per app: the apps spot the same video on two of their accounts.", 409, "same-app");
    want[pl] = h;
  }
  if (!want.tiktok || !want.instagram) fail("Tick one TikTok and one Instagram.", 400, "needs-both");
  const names = await readHandleNames(store);
  let saved = null, changed = false;
  await mutate(store, PAGES_KEY, [], (doc) => {
    const list = listOf(doc), live = list.filter((p) => !p.retired);
    const holder = {};
    for (const pl of Object.keys(want)) {
      const p = live.find((x) => x[pl] && low(x[pl]) === low(want[pl]));
      if (!p) fail("That account isn't on HQ any more.", 404, "unknown");
      holder[pl] = p;
    }
    const set = [...new Set(Object.values(holder))];
    if (set.length > 1) {
      const said = Object.keys(want).map((pl) => "@" + shownHandle(holder[pl], pl, names) + " (" + PLATFORM_LABEL[pl] + ")");
      const suggest = set.filter((p) => p.tiktok && p.instagram).map((p) => p.id);
      const e = new EditsError(said.join(" and ") + " are on different niches. The same videos go out on ONE niche's TikTok and Instagram: tick both from one niche" +
        (suggest.length ? ", or use a niche that already has both." : ", or put them on one niche in Accounts first."), 409, "span");
      e.extra = { suggest };
      throw e;
    }
    const cur = set[0];
    const styles = stylesOf(cur);
    if (!styles.includes(type)) { cur.styles = styles.concat(type); if (!cur.family || isNotSet(cur)) cur.family = cur.styles[0]; delete cur.notSet; changed = true; }
    if ((hers || type === "stock") && cur.herPhotos !== true) { cur.herPhotos = true; changed = true; }
    saved = cur;
    if (!changed) return { skip: true };
    cur.updatedAt = iso(now);
    return { replace: list };
  });
  return { page: saved, changed };
}
/* POST pages/lock {id, type, on} -> the page */
export async function setLock(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id || ""), type = String(b.type || "");
  if (!GROUPS.some((g) => g.key === type)) fail("Lock which: " + orList(GROUPS.map((g) => g.label)) + "?");
  if (typeof b.on !== "boolean") fail("Lock or unlock? (on: true or false)");
  let saved = null;
  await mutate(store, PAGES_KEY, [], (doc) => {
    const list = listOf(doc);
    const cur = list.find((p) => p.id === id);
    if (!cur) fail("That page isn't on HQ any more.", 404, "unknown");
    if (cur.retired) fail("Those accounts were removed from HQ.", 409, "retired");
    const has = lockedTypes(cur);
    if (b.on) {
      if (!handlesStyle(cur, type)) fail("These accounts don't post " + groupLabel(type) + ": tick it in What it posts first.", 409, "not-posted");
      if (!cur.tiktok || !cur.instagram) fail("Lock it once these accounts have a TikTok and an Instagram.", 409, "needs-both");
    }
    if (has.includes(type) === b.on) { saved = cur; return { skip: true }; }
    const next = b.on ? has.concat(type) : has.filter((k) => k !== type);
    if (next.length) cur.locked = next; else delete cur.locked;
    cur.updatedAt = iso(now);
    saved = cur;
    return { replace: list };
  });
  return saved;
}
/* 11 Dec 2026 (Luke: "tiktok in the review section on female power still shows the old handle"): an account's id never
   changes (platform:handle-it-was-added-with), but the farm keeps its CURRENT handle (farm/settings.json accounts[].handle).
   Every line a person or a bot reads says the current one; ids, matching and keys stay as they are.
   names = {id: handle}; shownHandle(page, pl, names) = the current handle of the page's account on pl. */
export const FARM_SETTINGS_KEY = "farm/settings.json";
/* 26 Dec 2026 (Luke: HQ is Farm only, "stop and store everything from the content section"): once stored, the Library
   books nothing new (no take, no Library autopost, no Calendar booking of a Library video). Every video stays saved and
   posts already booked carry on. Uploads made in Farm › Calendar › New post book as before. */
export const LIBRARY_KEY = "banks/library.json";
export async function libraryStored(store) {
  const d = await store.get(LIBRARY_KEY, { type: "json", consistency: "strong" }).catch(() => null);
  return !!(d && d.stored === true);
}
export async function setLibraryStored(store, now, on, by) {
  const d = { stored: on === true, at: new Date(now).toISOString(), by: String(by || "").slice(0, 80) };
  await store.setJSON(LIBRARY_KEY, d);
  return { stored: d.stored };
}
export function handleNames(accounts) {
  const out = {};
  for (const a of Array.isArray(accounts) ? accounts : []) if (a && typeof a.id === "string" && typeof a.handle === "string" && a.handle.trim()) out[low(a.id)] = a.handle.trim().replace(/^@+/, "");
  return out;
}
export async function readHandleNames(store) {
  const d = await store.get(FARM_SETTINGS_KEY, { type: "json" }).catch(() => null);
  return handleNames(d && d.accounts);
}
export const shownHandle = (page, pl, names) => { const h = page && page[pl] ? String(page[pl]) : ""; return h ? (names && names[low(pl + ":" + h)]) || h : ""; };
/* {tiktok, instagram, youtube}: what the page shows for each of its accounts */
export const shownAll = (page, names) => Object.fromEntries(PLATFORMS.filter((pl) => page && page[pl]).map((pl) => [pl, shownHandle(page, pl, names)]));
/* a niche's name as stored may hold the handle it was added with (an at-sign and the old handle): shown with the current one */
export function shownName(page, names) {
  let n = String((page && page.name) || "");
  for (const pl of PLATFORMS) {
    const h = page && page[pl] ? String(page[pl]) : "", now = shownHandle(page, pl, names);
    if (h && now && low(now) !== low(h)) n = n.replace(new RegExp("@" + h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z0-9._])", "gi"), "@" + now);
  }
  return n;
}
/* a bot may name a niche by its id, its stored name or the name it is shown with */
export const nameMatches = (page, g, names) => !!page && (low(page.name) === low(g) || low(shownName(page, names)) === low(g));
export const handleOfId = (id, names) => (names && names[low(id)]) || String(id || "").split(":").slice(1).join(":");
/* POST pages/herphotos {id, on} (the owner only: the route checks) -> the page */
export async function setHerPhotos(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id || "");
  if (typeof b.on !== "boolean") fail("Gets her photos & videos: on or off? (on: true or false)");
  let saved = null;
  await mutate(store, PAGES_KEY, [], (doc) => {
    const list = listOf(doc);
    const cur = list.find((p) => p.id === id);
    if (!cur) fail("That page isn't on HQ any more.", 404, "unknown");
    if (cur.retired) fail("Those accounts were removed from HQ.", 409, "retired");
    if (b.on && !stylesOf(cur).includes("stock")) fail("These accounts don't post Female power (English): tick that in What it posts first.", 409, "not-stock");
    /* 11 Dec 2026: off is stored (false), since a Female power (English) niche gets them by default */
    if (cur.herPhotos === b.on) { saved = cur; return { skip: true }; }
    cur.herPhotos = b.on;
    cur.updatedAt = iso(now);
    saved = cur;
    return { replace: list };
  });
  return saved;
}
function cleanStyles(v, allowNone = false) {
  if (!Array.isArray(v)) fail("Styles: a list of the styles it handles (" + orList(FAMILIES.map((f) => f.label)) + ").");
  const out = [];
  for (const x of v) {
    const k = famKey(String(x == null ? "" : x).trim());
    if (!familyOf(k)) fail("Styles: " + orList(FAMILIES.map((f) => f.label)) + ".");
    if (!out.includes(k)) out.push(k);
  }
  if (!out.length && !allowNone) fail("Pick at least one style it handles.");
  return out;
}

/* 5 Dec 2026 (warming up): the platforms a page isn't posting on yet (only ones it has a handle for), the platforms it
   posts on now, and what one take waits for (its snapshot, else the live platforms, cut to the handles it still has) */
export const warmingOf = (page) => (page && Array.isArray(page.warming) ? PLATFORMS.filter((pl) => page.warming.includes(pl) && !!page[pl]) : []);
export const livePlatforms = (page) => { const w = warmingOf(page); return PLATFORMS.filter((pl) => page && page[pl] && !w.includes(pl)); };
/* review, 5 Dec 2026: one rule for the three places (what an edit waits for, posting_check, post_seen):
   - no page found (a read that failed, a damaged list): the take's own snapshot, never "nothing to wait for";
   - a retired page: nothing (no bot checks it any more), so it leaves by the no-handle rule (Saved? Yes + 2 min);
   - a platform turned to "Still warming up" after the take: no longer waited for (the bots don't check it either),
     and a handle removed since the take isn't either. */
/* 23 Dec 2026 (Luke: "integrate it to the farm in the same way ... shorts should be handled upload warming etc"): this
   page's YouTube channel runs in the YouTube app on a farm phone, so no other uploader (the Mac, a browser) may touch
   it. The mark names the channel it was made for: a changed channel ends it by itself. */
export const youtubeOnPhone = (page) => !!(page && page.youtube && page.youtubePhone && low(page.youtubePhone.handle) === low(page.youtube));
export function required(row, page) {
  const snap = row && Array.isArray(row.platforms) ? row.platforms : null;
  if (!page) return snap ? PLATFORMS.filter((pl) => snap.includes(pl)) : [];
  if (page.retired) return [];
  /* 26 Dec 2026: a take from before the channel went to a phone still waits for YouTube: its Short held until then and
     is booked on the phone when it gets there (farm.mjs releaseHeld) */
  const base = snap || livePlatforms(page), warm = warmingOf(page);
  return PLATFORMS.filter((pl) => base.includes(pl) && !!page[pl] && !warm.includes(pl));
}
function cleanWarming(v) {
  if (v == null || v === "") return [];
  if (!Array.isArray(v)) fail("Warming up: a list of the platforms not posting yet (tiktok, instagram, youtube).");
  const out = [];
  for (const x of v) {
    const pl = low(String(x == null ? "" : x).trim());
    if (!PLATFORMS.includes(pl)) fail("Warming up: TikTok, Instagram or YouTube only.");
    if (!out.includes(pl)) out.push(pl);
  }
  return out;
}

/* 7 Dec 2026 (bot uploads, netlify/lib/uploads.mjs; Luke: "we also need a posting frequency option in the accounts section
   so the bots knows to upload the approved videos"): Posts a day per app, 0 (not set) to MAX_FREQ */
export const MAX_FREQ = 10;
export function cleanFreq(v) {
  if (v == null || v === "") return {};
  if (typeof v !== "object" || Array.isArray(v)) fail("Posts a day: a number per app (0 to " + MAX_FREQ + ").");
  const out = {};
  for (const pl of PLATFORMS) {
    if (v[pl] == null || v[pl] === "") continue;
    const n = Number(v[pl]);
    if (!Number.isInteger(n) || n < 0 || n > MAX_FREQ) fail("Posts a day on " + PLATFORM_LABEL[pl] + ": a whole number from 0 to " + MAX_FREQ + ".");
    if (n) out[pl] = n;
  }
  return out;
}
export function cleanHandle(v, platform) {
  const h = String(v == null ? "" : v).trim().replace(/^@+/, "");
  if (!h) return "";
  if (platform === "youtube" ? !YT_HANDLE.test(h) : !HANDLE.test(h)) fail(PLATFORM_LABEL[platform] + " handle: letters, digits, dots" + (platform === "youtube" ? ", hyphens" : "") + " and underscores, 2 to 30 characters (the @ is optional).");
  return h;
}
/* 29 Dec 2026: names (readHandleNames) = each account's current handle: a page whose account was renamed holds the new
   @ too (its stored handle still counts), and the refusal says the current names */
export function handleClash(list, page, names = null) {
  for (const pl of PLATFORMS) {
    if (!page[pl]) continue;
    const h = low(page[pl]), now = low(shownHandle(page, pl, names));
    const other = list.find((x) => !x.retired && x.id !== page.id && x[pl] && [low(x[pl]), low(shownHandle(x, pl, names))].some((y) => y === h || y === now));
    if (other) fail("@" + shownHandle(page, pl, names) + " on " + PLATFORM_LABEL[pl] + " is already " + shownName(other, names) + ".");
  }
}
/* POST pages {id?, family, styles?, name, tiktok, instagram, youtube, warming, runBy} -> the page. Every handle may be empty.
   5 Dec 2026: warming = the platforms not posting yet; a warming platform without a handle is simply dropped.
   7 Dec 2026 (Accounts): styles = the styles it handles (one or more; family is its first). A new group sends styles or
   family; an old cached page that sends only family still works. A group's styles may change; family alone may not. */
export async function savePage(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const id = b.id == null || b.id === "" ? "" : String(b.id);
  if (id && !PAGE_ID.test(id)) fail("That page isn't on HQ any more.", 404, "unknown");
  const at = iso(now), names = await readHandleNames(store);
  let saved = null;
  await mutate(store, PAGES_KEY, [], (doc) => {
    const list = listOf(doc);
    let page;
    if (id) {
      const cur = list.find((p) => p.id === id);
      if (!cur) fail("That page isn't on HQ any more.", 404, "unknown");
      if (b.styles == null && b.family != null && b.family !== "" && famKey(b.family) !== famKey(cur.family)) fail("A page stays in its family: retire it and add a new one.");
      page = { ...cur };
      delete page.studioObservation;
      if (b.styles != null) {
        const st = cleanStyles(b.styles, true);
        if (st.length) { page.styles = st; page.family = st[0]; delete page.notSet; if (Array.isArray(page.locked)) { page.locked = page.locked.filter((k) => st.includes(k)); if (!page.locked.length) delete page.locked; } if (!st.includes("stock")) delete page.herPhotos; }
        else { page.notSet = true; delete page.locked; delete page.herPhotos; }
      }
      if (b.name != null) page.name = cleanName(b.name, "The page's name");
      for (const pl of PLATFORMS) if (b[pl] !== undefined) page[pl] = cleanHandle(b[pl], pl);
      if (b.warming !== undefined) page.warming = cleanWarming(b.warming);
      if (b.runBy !== undefined) page.runBy = cleanLine(b.runBy, 40);
      if (b.freq !== undefined) page.freq = cleanFreq(b.freq);
      page.updatedAt = at;
    } else {
      const st0 = b.styles != null ? cleanStyles(b.styles, true) : null;
      const styles = st0 && st0.length ? st0 : null, notSet = !!st0 && !st0.length;
      const family = styles ? styles[0] : notSet ? (familyOf(famKey(String(b.family || ""))) ? famKey(String(b.family)) : FAMILIES[0].key) : famKey(String(b.family || ""));
      if (!familyOf(family)) fail("Family: " + orList(FAMILIES.map((f) => f.label)) + ".");
      let pid = newId("pg", now);
      while (list.some((p) => p.id === pid)) pid = newId("pg", now);
      page = { id: pid, family, ...(styles ? { styles } : {}), ...(notSet ? { notSet: true } : {}), ...(b.fromFarm === true ? { fromFarm: true } : {}), name: cleanName(b.name, "The page's name"), tiktok: cleanHandle(b.tiktok, "tiktok"), instagram: cleanHandle(b.instagram, "instagram"),
        youtube: cleanHandle(b.youtube, "youtube"), warming: cleanWarming(b.warming), runBy: cleanLine(b.runBy, 40), freq: cleanFreq(b.freq), retired: false, createdAt: at, updatedAt: at };
    }
    page.warming = warmingOf(page);
    if (!page.retired) {
      const clash = liveClash(list, page.name, page.id);
      if (clash) fail("There is already a page called " + page.name + ".");
      handleClash(list, page, names);
    }
    const i = list.findIndex((p) => p.id === page.id);
    if (i >= 0) list[i] = page; else list.push(page);
    saved = page;
    return { replace: list };
  });
  return saved;
}
/* the page's YouTube channel goes to a phone (handle given) or leaves it (handle ""). Going to a phone clears what an older
   HQ kept for the retired Mac route (studioRoute, studioObservation) and Laura's access in the same write.
   `check(pages, page)` runs inside the write and may refuse. */
export async function setYoutubePhone(store, now, id, handle, check) {
  const h = cleanHandle(handle, "youtube"), names = await readHandleNames(store);
  let saved = null;
  await mutate(store, PAGES_KEY, [], async (doc) => {
    const list = listOf(doc), page = list.find((p) => p.id === id && !p.retired);
    if (!page) fail("Those accounts aren't in HQ any more.", 404, "unknown");
    if (check) await check(list, page);
    if (h) {
      const same = youtubeOnPhone(page) && low(page.youtube) === low(h);
      page.youtube = h;
      handleClash(list, page, names);
      if (!same) page.youtubePhone = { handle: h, since: now };
      delete page.studioRoute;
      delete page.studioObservation;
      if (page.access) { page.access = { ...page.access }; delete page.access.youtube; }
      page.warming = warmingOf(page).filter((pl) => pl !== "youtube");
    } else delete page.youtubePhone;
    page.updatedAt = iso(now);
    saved = page;
    return { replace: list };
  });
  return saved;
}
export async function retirePage(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id || "");
  if (typeof b.retired !== "boolean") fail("Retire it or bring it back? (retired: true or false)");
  const names = b.retired ? null : await readHandleNames(store);
  let saved = null;
  await mutate(store, PAGES_KEY, [], (doc) => {
    const list = listOf(doc);
    const cur = list.find((p) => p.id === id);
    if (!cur) fail("That page isn't on HQ any more.", 404, "unknown");
    if (!b.retired && cur.retired) {
      if (liveClash(list, cur.name, id)) fail("There is already a page called " + cur.name + ": rename one first.");
      handleClash(list, cur, names);
    }
    delete cur.studioObservation;
    cur.retired = b.retired; cur.updatedAt = iso(now);
    saved = cur;
    return { replace: list };
  });
  return saved;
}
export const pageOut = (p) => ({ id: p.id, family: p.family, styles: stylesOf(p), notSet: isNotSet(p), herPhotos: getsHers(p), herDefault: hersByDefault(p), locked: lockedTypes(p), name: p.name, tiktok: p.tiktok || "", instagram: p.instagram || "", youtube: p.youtube || "", warming: warmingOf(p), runBy: p.runBy || "", freq: freqClean(p), access: accessAll(p), ...(youtubeOnPhone(p) ? { youtubePhone: true } : {}) });
/* GET setup's list: every stored field, read the new way (styles, youtube) */
export const pageRead = ({studioObservation, studioRoute, ...p}) => ({ ...p, notSet: isNotSet(p), herPhotos: getsHers(p), herDefault: hersByDefault(p), locked: lockedTypes(p), styles: stylesOf(p), youtube: p.youtube || "", freq: freqClean(p), access: accessAll(p), youtubePhone: youtubeOnPhone(p) });
/* a stored freq read safely (a damaged one reads as not set) */
export function freqClean(p) { try { return cleanFreq(p && p.freq); } catch { return {}; } }
/* 7 Dec 2026 (Luke: "posts should remain locked until the bot confirms it has access to the youtube on the HQ not just the
   name. and a light should show up on that account ... it's up to the bot to put the name of the channel there"):
   page.access = {youtube: {state: "ok" | "lost", by, at, note, handle}}, confirmed by the assigned operator or a Mac check paired by the HQ owner. It stands only while the handle it was confirmed for is still the page's handle. */
export function accessOf(page, pl = "youtube") {
  const a = page && page.access && typeof page.access === "object" ? page.access[pl] : null;
  if (!a || typeof a !== "object" || !page[pl] || low(a.handle) !== low(page[pl])) return { state: page && page[pl] ? "waiting" : "none" };
  /* 8 Dec 2026 (the bots' round 2): + the channel id, the bot's role (owner | manager) and the browser or device it posts from */
  return { state: a.state === "ok" ? "ok" : "lost", by: String(a.by || ""), at: Number(a.at) || 0, note: String(a.note || ""),
    ...(a.channelId ? { channelId: String(a.channelId) } : {}), ...(a.role ? { role: String(a.role) } : {}), ...(a.device ? { device: String(a.device) } : {}) };
}
export const accessAll = (p) => Object.fromEntries(PLATFORMS.map((pl) => [pl, accessOf(p, pl)]));

/* ---------- banks and low stock (worked out from the post records) ---------- */

/* the preset a post belongs to: a presetId that names no preset reads as none (null) */
export const presetFor = (rec, presets) => (rec && rec.presetId ? presets.find((p) => p.id === rec.presetId) || null : null);
/* 7 Dec 2026 (Make rework): the GROUP a post (or a job, a decision) belongs to, worked out when shown, never stored on its
   own: a group set by hand (posts/sort) first, then its renderer style, then its old preset's family (an edit from before
   that names no style). "" = can't be told (it shows under "Not sorted" until someone picks its group). */
const GROUP_KEYS = GROUPS.map((g) => g.key);
export function groupOf(rec, presets = []) {
  if (!rec || typeof rec !== "object") return "";
  if (GROUP_KEYS.includes(rec.group)) return rec.group;
  if (isOwnFiled(rec)) return OWN_GROUP; /* 26 Dec 2026: filed for one named niche (mayTake decides which) */
  const g = groupOfStyle(rec.style) || groupOfJob(rec);
  if (g) return g;
  const p = presetFor(rec, presets);
  return p && GROUP_KEYS.includes(famKey(p.family)) ? famKey(p.family) : "";
}
/* the low-stock line per group: what Post saved (banks/groups.json), else (migrated on read, nothing written) the highest
   line of that family's live presets, else DEFAULT_THRESHOLD */
export async function readGroups(store, presets = null) {
  const [doc, ps] = await Promise.all([store.get(GROUPS_KEY, { type: "json" }).catch(() => null), presets ? presets : readPresets(store)]);
  return groupsFrom(doc, ps);
}
export function groupsFrom(doc, presets = []) {
  const saved = doc && typeof doc === "object" && doc.thresholds && typeof doc.thresholds === "object" ? doc.thresholds : {};
  return GROUPS.map((g) => {
    let thr = Number.isInteger(saved[g.key]) ? saved[g.key] : null;
    if (thr == null) {
      const live = presets.filter((p) => p && p.family === g.key && !p.retired && Number.isInteger(Number(p.threshold)));
      /* 2 Jan 2027: an upload category never warns by itself (nothing can "make more"); Post can still set a line */
      thr = live.length ? Math.max(...live.map((p) => Number(p.threshold))) : g.key === "anime" || isUploadGroup(g.key) ? 0 : DEFAULT_THRESHOLD;
    }
    return { key: g.key, label: g.label, threshold: thr };
  });
}
/* POST groups {group, threshold 0-100} (admin, from Post): the group's low-stock line -> {key, label, threshold} */
export async function saveGroupThreshold(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const g = GROUPS.find((x) => x.key === String(b.group || ""));
  if (!g) fail("Which group: " + orList(GROUPS.map((x) => x.label)) + "?");
  const thr = cleanThreshold(b.threshold, null);
  if (thr == null) fail("Low-stock warning: a whole number from 0 to 100 (0 = never warn).");
  await mutate(store, GROUPS_KEY, { thresholds: {} }, (doc) => {
    const t = doc && doc.thresholds && typeof doc.thresholds === "object" && !Array.isArray(doc.thresholds) ? { ...doc.thresholds } : {};
    t[g.key] = thr;
    return { replace: { thresholds: t, updatedAt: iso(now) } };
  });
  return { key: g.key, label: g.label, threshold: thr };
}
/* ready posts per group (+ UNSORTED: a post whose group can't be told) */
export function readyCounts(records, presets = []) {
  const counts = { [UNSORTED]: 0 };
  for (const g of GROUPS) counts[g.key] = 0;
  /* 26 Dec 2026: an own-niche video is in no type's bank (ownBanks lists it under its niche) */
  for (const r of records) if (r && r.state === "ready" && !isOwnFiled(r)) { const k = groupOf(r, presets); counts[k in counts ? k : UNSORTED]++; } /* 19 Dec 2026: a removed group's old edit counts as not sorted */
  return counts;
}
export const lowText = (name, n) => name + " is running low: " + n + " ready";
/* a group with a line > 0 and fewer ready edits than its line. presetId = the group key (the "Make more" link's key,
   kept under its old name for a page still cached) */
export function lowFrom(groups, counts) {
  return groups.filter((g) => Number(g.threshold) > 0 && (counts[g.key] || 0) < Number(g.threshold))
    .map((g) => ({ group: g.key, presetId: g.key, name: g.label, ready: counts[g.key] || 0, threshold: Number(g.threshold), text: lowText(g.label, counts[g.key] || 0) }));
}
/* one bank per group, always all three (in GROUPS order); "Not sorted" only when it holds edits */
export function banksFrom(groups, counts) {
  const lows = new Set(lowFrom(groups, counts).map((x) => x.group));
  const out = groups.map((g) => ({ id: g.key, name: g.label, family: g.key, familyLabel: g.label, ready: counts[g.key] || 0, threshold: Number(g.threshold) || 0, low: lows.has(g.key), retired: false }));
  if (counts[UNSORTED] > 0) out.push({ id: UNSORTED, name: "Not sorted", family: "", familyLabel: "", ready: counts[UNSORTED], threshold: 0, low: false, retired: false });
  return out;
}
/* 26 Dec 2026: one bank per named "Not set yet" niche (id = its upload kind, "niche:<page id>"), and one for a niche that
   no longer is one while its own videos still wait in Ready (retired: shown only while it holds some) */
export function ownBanks(records, pages) {
  const live = (pages || []).filter((p) => p && !p.retired);
  const n = {};
  for (const r of records || []) if (r && r.state === "ready" && ownPageOf(r)) n[ownPageOf(r)] = (n[ownPageOf(r)] || 0) + 1;
  const out = live.filter((p) => ownNicheName(p)).map((p) => ({ id: OWN_KIND_PREFIX + p.id, name: ownNicheName(p), family: OWN_KIND_PREFIX + p.id, familyLabel: ownNicheName(p), ready: n[p.id] || 0, threshold: 0, low: false, retired: false, ownPage: p.id }));
  for (const id of Object.keys(n)) if (!out.some((b) => b.ownPage === id)) {
    const p = live.find((x) => x.id === id), name = (p && String(p.name || "").trim()) || "Own videos";
    out.push({ id: OWN_KIND_PREFIX + id, name, family: OWN_KIND_PREFIX + id, familyLabel: name, ready: n[id], threshold: 0, low: false, retired: true, ownPage: id });
  }
  return out;
}
/* the name an own-niche video is shown under: its niche's name now, else the name it was filed with */
export const ownLabelOf = (rec, pages) => {
  const p = (pages || []).find((x) => x && x.id === ownPageOf(rec));
  return (p && String(p.name || "").trim()) || String((rec && rec.ownLabel) || "").trim() || "Own videos";
};
/* overview / setup: every preset with its ready count (old data, read only: HQ no longer offers presets) */
export function presetsView(presets, counts) {
  return presets.map((p) => ({ ...p, familyLabel: familyLabel(p.family), line: presetLine(p), ready: 0, low: false }));
}
export async function postRecords(store) {
  const keys = ((await store.list({ prefix: "post/" })).blobs || []).map((x) => x.key).filter((k) => /^post\/[^/]+\.json$/.test(k));
  return (await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)))).filter((r) => r && typeof r.name === "string");
}
/* Social Farm's Home ("Needs you") and the Edits screen: [{id: "low:<group>", text}] (7 Dec 2026: per group) */
export async function lowStock(store) {
  /* the groups doc is read without a fallback: a store that is down says nothing (never "everything is low") */
  const [presets, records, doc] = await Promise.all([readPresets(store), postRecords(store), store.get(GROUPS_KEY, { type: "json" })]);
  return lowFrom(groupsFrom(doc, presets), readyCounts(records, presets)).map((x) => ({ id: "low:" + x.group, text: x.text }));
}

/* ---------- jobs and review ---------- */

/* POST jobs {preset, song, n, lang, model}: the body Make's checks get. The preset's fields win over the body. */
export function presetBody(body, preset) {
  const b = body && typeof body === "object" ? body : {};
  const f = preset.fields || {};
  return { ...b, ...f, song: b.song, seconds: 31, tone: f.mood, footage: f.genre === "romance" ? "romance" : "all" };
}
export function presetForMake(presets, id) {
  if (id == null || id === "") fail("Pick which style you're filling first. (Reload HQ if you don't see the choice.)");
  const p = presets.find((x) => x.id === String(id));
  if (!p) fail("That style isn't on HQ any more. Pick another.");
  if (p.retired) fail(p.name + " is retired: pick another style.");
  return p;
}
/* GET review: each item gains presetId ("" when none) and presetName ("Unsorted" when none), from its job.
   7 Dec 2026 (Make rework): + group and groupLabel (the card's tag): its recipe's style, else its job's edit style, else
   its job's old preset's family; "" / "" when none of them tells */
export async function labelItems(store, items) {
  const ids = [...new Set(items.map((it) => it.job).filter((j) => /^j[a-z0-9]{6,20}$/.test(String(j || ""))))];
  const tag = (it, job, presets) => {
    const g = groupOfStyle(it.recipe && it.recipe.style) || (job ? groupOf(job, presets) : "");
    it.group = g; it.groupLabel = groupLabel(g);
  };
  /* no item names a job (edits from before jobs were told): all Unsorted, nothing read */
  if (!ids.length) { for (const it of items) { it.presetId = ""; it.presetName = "Unsorted"; tag(it, null, []); } return items; }
  const [presets, jobs] = await Promise.all([readPresets(store), Promise.all(ids.map((id) => store.get("jobs/" + id + ".json", { type: "json" }).catch(() => null)))]);
  const by = Object.fromEntries(ids.map((id, i) => [id, jobs[i]]));
  for (const it of items) {
    const p = presetFor(by[it.job] || null, presets);
    it.presetId = p ? p.id : "";
    it.presetName = p ? p.name : "Unsorted";
    tag(it, by[it.job] || null, presets);
  }
  return items;
}

/* ---------- take rows ---------- */

/* one row per take, upserted by (edit, at): a retry never adds a second row */
export async function writeTakeRow(store, row) {
  await mutate(store, takenKey(monthOf(row.at)), [], (doc) => {
    const l = listOf(doc).filter((x) => !(x.edit === row.edit && x.at === row.at));
    l.push(row);
    return { replace: l.slice(-MAX_ROWS) };
  });
}
/* 11 Dec 2026: a take row now waits for one more platform too (a YouTube channel confirmed after the take) */
export async function addRowPlatform(store, edit, at, pl) {
  await mutate(store, takenKey(monthOf(at)), [], (doc) => {
    const l = listOf(doc);
    const row = l.find((x) => x.edit === edit && x.at === at);
    if (!row || !Array.isArray(row.platforms) || row.platforms.includes(pl)) return { skip: true };
    row.platforms = PLATFORMS.filter((x) => row.platforms.includes(x) || x === pl);
    return { replace: l };
  });
}
export async function markRowBack(store, edit, at, back) {
  await mutate(store, takenKey(monthOf(at)), [], (doc) => {
    const l = listOf(doc);
    const row = l.find((x) => x.edit === edit && x.at === at);
    if (!row) return { skip: true };
    row.back = back;
    return { replace: l };
  });
}

/* ---------- the posted status ---------- */

export const spDayOf = (ms) => spDay(ms);
/* the exact sighting that counts for this take: same edit, same page, recorded at or after the take */
export const exactFor = (row, seen, platform) => seen.find((s) => s.match === "exact" && s.edit === row.edit && s.page === row.page && (!platform || s.platform === platform) && Number(s.at) >= Number(row.at)) || null;
const dayFor = (row, seen, platform) => {
  const d0 = spDayOf(row.at), days = [d0];
  for (let i = 1; i <= DAY_WINDOW; i++) days.push(addDays(d0, i));
  /* on the take's own day the sighting must be recorded at or after the take: an earlier one saw some other video
     (review fix, 5 Dec 2026); a later day can't have been seen before the take */
  return seen.find((s) => s.match === "day" && s.page === row.page && s.platform === platform && days.includes(s.day) && (s.day !== d0 || Number(s.at) >= Number(row.at))) || null;
};
const PLATFORM_WORDS = {
  posted: (L) => "Posted on " + L,
  manual: (L, who) => "Posted on " + L + " (marked by " + (who || "hand") + ")",
  day: (L) => L + ": the page posted that day, video not matched",
  waiting: (L) => L + ": not seen yet",
  missing: (L) => L + ": nothing seen after 48 h",
};
export const STATE_WORDS = { downloaded: "Downloaded", posted: "Posted", day: "Page posted that day, video not matched", missing: "Nothing seen 48 h after it was taken", nohandle: "No handle to check" };

/* one take: per platform posted | day | missing | waiting; overall the WORST platform (spec §6.2).
   5 Dec 2026: only the platforms this take waits for (required: its snapshot), a person's mark says who marked it, and a
   HELD edit (taken or confirming: its file still in HQ) lists the platforms that can still be marked posted by hand. */
export function withDeadlines(row, posts, releases) {
  const match = r => r.page === row.page && r.edit === row.edit;
  const due = {};
  for (const p of posts) {
    if (!match(p) || p.status==="cancelled" || Number(p.createdAt || p.at) < row.at || !Number.isFinite(p.at)) continue;
    due[p.platform] = Math.max(row.at, due[p.platform] || 0, p.at);
  }
  const rel = releases.filter(r => match(r) && r.plannedAt >= row.at && r.result !== "gone").sort((a,b) => b.plannedAt - a.plannedAt)[0];
  const waits = [due.tiktok,due.instagram].filter(Boolean);
  if (rel?.releaseAt) due.youtube = Math.max(row.at,rel.releaseAt);
  else if (waits.length) due.youtube = Math.max(...waits);
  return {...row, due};
}
async function timedRows(store, standing) {
  if (!standing.length) return standing;
  const [posts, releases] = await Promise.all(["farm/posts.json","banks/ytreleases.json"].map(k => store.get(k,{type:"json",consistency:"strong"})));
  return standing.map(s => ({...s,row:withDeadlines(s.row,posts?.items || [],releases?.items || [])}));
}
export function trackView(row, page, seen, now, postState = "taken") {
  const platforms = {};
  const req = required(row, page);
  for (const pl of req) {
    const L = PLATFORM_LABEL[pl];
    const mine = seen.filter((s) => s.page === row.page && s.platform === pl);
    const checked = mine.some((s) => Number(s.at) >= Number(row.at));
    const ex = exactFor(row, mine, pl);
    let state, url = "", at = null, bot = "";
    const manual = !!(ex && ex.manual);
    if (ex) { state = "posted"; url = ex.url || ""; at = ex.at; bot = ex.bot || ""; }
    else {
      const d = dayFor(row, mine, pl);
      if (d) { state = "day"; at = d.at; bot = d.bot || ""; }
      /* 26 Dec 2026: a channel not on a phone holds its Short until it is, so it is never late (no red for it) */
      else if (pl === "youtube" && page && !youtubeOnPhone(page)) state = "waiting";
      else state = now - Number(row.due?.[pl] || row.at) >= RED_MS ? "missing" : "waiting";
    }
    const waitsPhone = !ex && state === "waiting" && pl === "youtube" && page && !youtubeOnPhone(page);
    const words = (manual ? PLATFORM_WORDS.manual(L, bot) : waitsPhone ? L + ": waiting for a phone" : PLATFORM_WORDS[state](L)) + (state === "missing" && !checked ? " · nobody has checked since it was taken" : "");
    platforms[pl] = { state, words, url, at, bot, checked, ...(row.due?.[pl] ? { dueAt:row.due[pl] } : {}), ...(manual ? { manual: true } : {}) };
  }
  const held = postState === "taken" || postState === "confirming";
  const st = Object.values(platforms).map((p) => p.state);
  const state = !st.length ? "nohandle" : st.includes("missing") ? "missing" : st.includes("waiting") ? "downloaded" : st.includes("day") ? "day" : "posted";
  let words = STATE_WORDS[state];
  if (state === "missing" && st.includes("posted")) {
    const pos = Object.keys(platforms).filter((pl) => platforms[pl].state === "posted").map((pl) => PLATFORM_LABEL[pl]);
    const mis = Object.keys(platforms).filter((pl) => platforms[pl].state === "missing").map((pl) => PLATFORM_LABEL[pl]);
    words = "Posted on " + pos.join(" and ") + " · nothing seen on " + mis.join(" and ") + " after 48 h";
  }
  return {
    edit: row.edit, title: row.title || row.song || "", line: row.line || "", film: row.film || "", presetId: row.presetId || "", presetName: row.presetName || "",
    by: row.by, at: row.at, overdueAt: Math.min(...req.filter(pl => platforms[pl].state !== "posted").map(pl => Number(row.due?.[pl] || row.at)), req.every(pl => platforms[pl].state === "posted") ? Number(row.at) : Infinity) + RED_MS, postState, state, words, platforms,
    canPutBack: postState === "taken" && !st.includes("posted"),
    held, required: req, markable: held ? req.filter((pl) => platforms[pl].state !== "posted").map((pl) => ({ platform: pl, label: PLATFORM_LABEL[pl], handle: (page && page[pl]) || "" })) : [],
  };
}

/* 5 Dec 2026 (hold until posted): an exact sighting on EVERY platform the take waits for (a day sighting is not one) */
export function postedEverywhere(row, page, seen) {
  const req = required(row, page);
  return req.length > 0 && req.every((pl) => !!exactFor(row, seen, pl));
}
/* a post record's take as a row (the record carries the snapshot too) */
export const rowOfRecord = (rec) => (rec && rec.taken ? { edit: rec.name, page: rec.taken.page, at: rec.taken.at, ...(Array.isArray(rec.taken.platforms) ? { platforms: rec.taken.platforms } : {}) } : null);
/* the one line a held card says under its title */
export function heldLine(list, page = null) {
  if (!list.length && page && page.retired) return page.name + " is retired, so nothing checks it: it leaves HQ 2 minutes after you say it's saved on your phone";
  if (!list.length) return "No handle to check: it leaves HQ 2 minutes after you say it's saved on your phone";
  const names = (xs) => xs.map((x) => x.label).join(" and ");
  const posted = list.filter((x) => x.state === "posted"), rest = list.filter((x) => x.state !== "posted");
  if (!rest.length) return "Posted on " + names(posted) + " · leaving HQ";
  /* review, 5 Dec 2026: a red or light-green platform next to a posted one says so (it read "waiting for") */
  if (posted.length) {
    const mis = rest.filter((x) => x.state === "missing");
    if (mis.length) return "Posted on " + names(posted) + " · nothing seen on " + names(mis) + " 48 h after it was taken";
    if (rest.every((x) => x.state === "day")) return "Posted on " + names(posted) + " · " + rest.map((x) => x.words).join(" · ");
    return "Posted on " + names(posted) + " · waiting for " + names(rest);
  }
  const day = rest.filter((x) => x.state === "day");
  if (day.length) return day.map((x) => x.words).join(" · ");
  if (rest.some((x) => x.state === "missing")) return "Not posted yet · nothing seen 48 h after it was taken";
  return "Not posted yet";
}
/* what a held card shows: [{platform, label, state, words, url}] + the line (the same rule as Posted) */
export function heldStatus(rec, page, seen, now) {
  const row = rowOfRecord(rec);
  const v = trackView(row, page, seen, now, rec.state);
  const list = v.required.map((pl) => ({ platform: pl, label: PLATFORM_LABEL[pl], state: v.platforms[pl].state, words: v.platforms[pl].words, url: v.platforms[pl].url || "" }));
  return { platforms: list, held: heldLine(list, page), state: v.state, markable: v.markable };
}

/* the post's state for a take row, or null when the row no longer stands (put back, taken again since) */
function rowStanding(row, rec, used) {
  if (row.back) return null;
  if (rec) {
    if (rec.state === "ready" || rec.state === "uploading") return null;
    if (rec.taken && Number(rec.taken.at) !== Number(row.at)) return null;
    /* 8 Dec 2026 (Accounts v3): completed by Laura = on its way out (it shows in Posted, not in Going out) */
    if (rec.checked && Number(rec.checked.at) > 0 && (rec.state === "taken" || rec.state === "confirming")) return "finishing";
    return rec.state;
  }
  if (used) return used.taken && Number(used.taken.at) !== Number(row.at) ? null : "used";
  return "gone";
}
/* take rows of a window that still stand, each with its post state (one read per edit, side by side) */
export async function standingRows(store, rows) {
  const names = [...new Set(rows.filter((r) => !r.back).map((r) => r.edit))];
  const got = await Promise.all(names.map(async (n) => [n, await store.get("post/" + n + ".json", { type: "json" }).catch(() => null),
    await store.get("postused/" + n + ".json", { type: "json" }).catch(() => null)]));
  const by = Object.fromEntries(got.map(([n, rec, used]) => [n, { rec, used }]));
  const out = [];
  for (const r of rows) {
    if (r.back) continue;
    const s = by[r.edit] || {};
    const postState = rowStanding(r, s.rec || null, s.used || null);
    if (postState) out.push({ row: r, postState });
  }
  return out;
}
const latestCheck = (seen, pageId, pl) => {
  const mine = seen.filter((s) => s.page === pageId && s.platform === pl).sort((a, b) => Number(b.at) - Number(a.at));
  return mine.length ? { day: mine[0].day, match: mine[0].match, bot: mine[0].bot, at: mine[0].at } : null;
};
/* pure: GET tracking's answer from the data (the sample uses it too) */
export function buildTracking({ pages, presets, standing, seen, now, days, names = null }) {
  const counts = { downloaded: 0, posted: 0, day: 0, missing: 0, nohandle: 0 };
  /* 7 Dec 2026 (Make rework): a take is named by its group (the page's own group, the row's, else its old preset's) */
  const out = [];
  for (const page of pages) {
    const items = standing.filter((x) => x.row.page === page.id).sort((a, b) => Number(b.row.at) - Number(a.row.at)).map(({ row, postState }) => {
      const g = GROUP_KEYS.includes(row.family) ? row.family : groupOf(row, presets) || (GROUP_KEYS.includes(page.family) ? page.family : "");
      /* 7 Dec 2026 (Accounts): the item says its group's key too, so Posted can file it under the right style */
      const v = trackView({ ...row, presetName: groupLabel(g) || row.presetName || "Unsorted" }, page, seen, now, postState);
      counts[v.state]++;
      return { ...v, group: g };
    });
    if (page.retired && !items.length) continue;
    out.push({ ...pageOut(page), shown: shownAll(page, names), shownName: shownName(page, names), retired: !!page.retired, checks: Object.fromEntries(PLATFORMS.map((pl) => [pl, page[pl] ? latestCheck(seen, page.id, pl) : null])), items });
  }
  return { now, today: spDay(now), days, pages: out, counts, groups: GROUPS.map((g) => ({ key: g.key, label: g.label })) };
}
/* GET tracking?days=1..60 (default 30) */
export async function trackingView(store, now, daysAsked) {
  const n = Number(daysAsked);
  const days = daysAsked == null || daysAsked === "" || !Number.isFinite(n) ? 30 : Math.min(60, Math.max(1, Math.round(n)));
  const from = now - days * 86400000;
  const months = monthsBetween(from, now);
  const [pages, presets, rows, seen, names] = await Promise.all([readPages(store), readPresets(store), readTaken(store, months), readSeen(store, monthsBetween(from - 86400000, now + 86400000)), readHandleNames(store)]);
  const standing = await standingRows(store, rows.filter((r) => Number(r.at) >= from && Number(r.at) <= now));
  return buildTracking({ pages, presets, standing:await timedRows(store, standing), seen, now, days, names });
}

/* ---------- the bots: posting_check and post_seen (Kevin TikTok, Steve Instagram, Nova both) ---------- */

const WHO = "Only Kevin (TikTok) and Steve (Instagram) check whether edits were posted; Nova may check either.";
/* -> the platforms this bot may look at; refuses anyone else in a plain sentence */
export function botPlatforms(bot, platform, ending) {
  const p = platform == null || platform === "" ? "" : low(platform);
  if (p && !PLATFORMS.includes(p)) refuse("platform: tiktok or instagram. " + ending);
  if (bot === "Kevin") { if (p === "instagram") refuse("Kevin checks TikTok only. Instagram is Steve's. " + ending, "not_allowed"); return ["tiktok"]; }
  if (bot === "Steve") { if (p === "tiktok") refuse("Steve checks Instagram only. TikTok is Kevin's. " + ending, "not_allowed"); return ["instagram"]; }
  if (p === "youtube") refuse("No bot checks YouTube yet: a YouTube post is marked posted by hand in HQ. " + ending);
  if (bot === "Nova") return p ? [p] : BOT_PLATFORMS.slice();
  refuse(WHO + " " + (bot || "That name") + " can't use this. " + ending, "not_allowed");
}
export const profileOf = (pl, h) => (pl === "tiktok" ? "https://www.tiktok.com/@" + h : pl === "youtube" ? "https://www.youtube.com/@" + h : "https://www.instagram.com/" + h + "/");
const takenWords = (ms) => { const t = spStamp(ms); return dayWords(t.slice(0, 10)) + " " + t.slice(11, 16); };

export async function postingCheck(store, now, { bot, platform }) {
  const platforms = botPlatforms(bot, platform, "Nothing was read.");
  const from = now - CHECK_DAYS * 86400000;
  const today = spDay(now);
  const [pages, presets, rows, seen, handles] = await Promise.all([readPages(store), readPresets(store), readTaken(store, monthsBetween(from, now)),
    readSeen(store, monthsBetween(from - 86400000, now + 86400000)), readHandleNames(store)]);
  /* 7 Dec 2026 (Make rework): an edit's style is said as its group */
  const names = Object.fromEntries(presets.map((p) => [p.id, groupLabel(p.family) || p.name]));
  const standing = await timedRows(store, await standingRows(store, rows.filter((r) => Number(r.at) >= from && Number(r.at) <= now)));
  const out = [], nothing = [], warming = [];
  for (const pl of platforms) {
    for (const page of pages.filter((p) => !p.retired && p[pl])) {
      const label = platforms.length > 1 ? shownName(page, handles) + " (" + PLATFORM_LABEL[pl] + ")" : shownName(page, handles);
      /* 5 Dec 2026 (warming up): a platform the page isn't posting on yet is not checked at all */
      if (warmingOf(page).includes(pl)) { warming.push(label); continue; }
      const mine = seen.filter((s) => s.page === page.id && s.platform === pl);
      /* only takes that wait for this platform (an edit taken while it was warming up never does) */
      const edits = standing.filter((x) => x.row.page === page.id && required(x.row, page).includes(pl) && !exactFor(x.row, mine, pl)).map((x) => x.row)
        .sort((a, b) => Number(b.at) - Number(a.at)).slice(0, 30);
      if (!edits.length) { nothing.push(label); continue; }
      const oldest = spDay(Math.min(...edits.map((r) => Number(r.at))));
      /* a day is covered only by a day/none recorded after that day ended in São Paulo: a check while the day is still
         going (or before a later take that day) says nothing about the rest of it (review fix, 5 Dec 2026) */
      const covered = new Set(mine.filter((s) => (s.match === "day" || s.match === "none") && spDay(Number(s.at)) > s.day).map((s) => s.day));
      const toCheck = [];
      for (let d = oldest; d <= today; d = addDays(d, 1)) if (!covered.has(d)) toCheck.push(d);
      const last = latestCheck(seen, page.id, pl);
      /* 29 Dec 2026: the account's current handle and profile (a renamed account's old profile link is gone) */
      out.push({ page: page.id, name: shownName(page, handles), platform: pl, handle: "@" + shownHandle(page, pl, handles), profile: profileOf(pl, shownHandle(page, pl, handles)), run_by: page.runBy || "",
        checked_today: mine.some((s) => spDay(Number(s.at)) === today), last_checked: last ? { day: last.day, match: last.match, bot: last.bot } : null, days_to_check: toCheck,
        edits: edits.map((r) => ({ edit: r.edit, taken: takenWords(Number(r.at)), taken_at: iso(Number(r.at)), hours_since: Math.floor((now - Number(r.at)) / 3600000),
          song: r.title || r.song || "", film: filmWords(r.film), scene: r.scene || "", line: r.line || "", length_seconds: Number.isFinite(r.seconds) ? r.seconds : null,
          on_screen_text: r.caption || "", style: groupLabel(r.family) || names[r.presetId] || r.presetName || "",
          status: dayFor(r, mine, pl) ? "page posted that day, video not matched" : "not seen yet", overdue: now - Number(r.due?.[pl] || r.at) >= RED_MS })) });
    }
  }
  const answer = { today, platforms, pages: out, nothing_to_check: nothing, warming,
    how: "For each page: open profile. For each day in days_to_check: an edit you can match: post_seen match exact with page, edit, url and the day it went up. Posted that day but you can't tell which: post_seen match day with that day. Nothing posted that day: post_seen match none with that day. Today is not over, so today (and any day you report while it is still going) is listed again on your next check: report it again then. Pages under warming are still warming up: nothing to check there yet. Exact matters: an edit only leaves HQ once every platform has an exact match." };
  if (!out.length && !nothing.length && !warming.length) answer.note = "No page has a " + platforms.map((p) => PLATFORM_LABEL[p]).join(" or ") + " handle on HQ yet.";
  return answer;
}

const NOTHING = "Nothing was saved.";
function findPage(pages, given, pl, handles = null) {
  const g = String(given == null ? "" : given).trim();
  if (!g) return null;
  const live = pages.filter((p) => !p.retired);
  const h = low(g.replace(/^@+/, ""));
  /* only the bot's own platform's handle (review fix, 5 Dec 2026); 29 Dec 2026: its current handle too (a renamed account) */
  return live.find((p) => p.id === g) || live.find((p) => low(p.name) === low(g)) || (handles ? live.find((p) => nameMatches(p, g, handles)) : null) ||
    live.find((p) => p[pl] && (low(p[pl]) === h || low(shownHandle(p, pl, handles)) === h)) || null;
}
export function urlOk(u, pl) {
  let x;
  try { x = new URL(u); } catch { return false; }
  const host = low(x.hostname), site = pl === "tiktok" ? "tiktok.com" : pl === "youtube" ? "youtube.com" : "instagram.com";
  if (pl === "youtube" && x.protocol === "https:" && host === "youtu.be") return true;
  return x.protocol === "https:" && (host === site || host.endsWith("." + site));
}
/* one sighting into banks/seen/<month of day>, with the keeping rules below -> "day" when a day was kept instead of a
   none (nothing written), else "". Used by post_seen and by a person's "Mark posted" (posts.mjs markPosted). */
export async function writeSeen(store, rec, { keepAfter = null } = {}) {
  let kept = "";
  await mutate(store, seenKey(rec.day.slice(0, 7)), [], (doc) => {
    kept = "";
    let l = listOf(doc);
    /* a person's "Mark posted" never replaces an exact a bot (or someone) already recorded since the take: the post's
       link and who saw it stay (review, 5 Dec 2026). keepAfter = the take's time. */
    if (rec.match === "exact" && keepAfter != null && l.some((s) => s.match === "exact" && s.edit === rec.edit && s.page === rec.page && s.platform === rec.platform && Number(s.at) >= Number(keepAfter))) {
      kept = "exact"; return { skip: true };
    }
    if (rec.match === "exact") l = l.filter((s) => !(s.match === "exact" && s.edit === rec.edit && s.page === rec.page && s.platform === rec.platform));
    else {
      const same = l.find((s) => s.match !== "exact" && s.page === rec.page && s.platform === rec.platform && s.day === rec.day);
      if (same && same.match === "day" && rec.match === "none") { kept = "day"; return { skip: true }; }
      l = l.filter((s) => s !== same);
    }
    l.push(rec);
    return { replace: l.slice(-MAX_ROWS) };
  });
  return kept;
}
/* post_seen: what a bot saw on one page's public profile. Keeping: exact = one per (edit, page, platform), the newer
   replaces it; day/none = one per (page, platform, day), a day replaces a none, a none never replaces a day. */
export async function recordSeen(store, now, a) {
  const pl0 = a.platform == null || a.platform === "" ? "" : low(a.platform);
  if (!pl0) refuse("platform: tiktok or instagram. " + NOTHING);
  const [pl] = botPlatforms(a.bot, pl0, NOTHING);
  const L = PLATFORM_LABEL[pl];
  const match = low(a.match);
  if (!["exact", "day", "none"].includes(match)) refuse("match: exact, day or none. " + NOTHING);
  const [pages, handles] = await Promise.all([readPages(store), readHandleNames(store)]);
  const page = findPage(pages, a.page, pl, handles);
  if (!page) refuse(`No page called "${cleanLine(a.page, 40)}" on HQ. Call posting_check for the pages and their ids. ${NOTHING}`, "not_found");
  if (!page[pl]) refuse(`${shownName(page, handles)} has no ${L} handle on HQ, so there is nothing to check there. ${NOTHING}`);
  if (warmingOf(page).includes(pl)) refuse(`${L} on ${shownName(page, handles)} is still warming up: nothing to check there yet. ${NOTHING}`);
  const edit = a.edit == null ? "" : String(a.edit).trim();
  if (match === "exact" && !edit) refuse("match exact needs edit: the edit id posting_check listed that you matched. " + NOTHING);
  if (match !== "exact" && edit) refuse("Leave edit out for match day or none (they are about the page, not one video). " + NOTHING);
  const today = spDay(now);
  const day = a.day == null || a.day === "" ? today : String(a.day).trim();
  if (!DAY_RE.test(day) || addDays(day, 0) !== day || day > today || day < addDays(today, -CHECK_DAYS)) refuse("day is the day the post went up (for match none: the day with no post), YYYY-MM-DD, within the last 7 days. " + NOTHING);
  const url = a.url == null ? "" : String(a.url).trim();
  if (url && match === "none") refuse("match none means nothing was posted, so leave url out. " + NOTHING);
  if (url && !urlOk(url, pl)) refuse(`url must be the post's https link on ${pl === "tiktok" ? "tiktok.com" : "instagram.com"}. ${NOTHING}`);
  const note = cleanLine(a.note, 200);
  if (secretIn(note)) refuse(`That looks like ${secretIn(note)}. Never write passwords, codes, keys, card or bank account numbers here. Say what is needed in words and ask Luke. ${NOTHING}`, "secret");
  const from = now - SEEN_EDIT_DAYS * 86400000;
  let rows = [];
  if (edit || match === "day") {
    const all = await readTaken(store, monthsBetween(from, now));
    rows = (await standingRows(store, all.filter((r) => r.page === page.id && Number(r.at) >= from && Number(r.at) <= now))).map((x) => x.row);
  }
  let row = null;
  if (edit) {
    row = rows.filter((r) => r.edit === edit).sort((x, y) => Number(y.at) - Number(x.at))[0] || null;
    if (!row) refuse(`That edit wasn't taken for ${shownName(page, handles)}. Use an edit id posting_check listed under this page. ${NOTHING}`, "not_found");
    /* review, 5 Dec 2026: a post can't go up before its take (and a day that early sat in a month HQ's held cards never read) */
    const takeDay = spDay(Number(row.at));
    if (match === "exact" && day < takeDay) refuse(`day ${day} is before that edit was taken (${dayWords(takeDay)}): a post can't go up before its take. Give the day the post went up. ${NOTHING}`);
  }
  const rec = { page: page.id, platform: pl, match, edit: match === "exact" ? edit : "", url: match === "none" ? "" : url, day, bot: a.bot, at: now, note };
  const kept = await writeSeen(store, rec);
  const out = { saved: !kept, page: page.id, name: shownName(page, handles), platform: pl, match, day };
  if (edit) out.edit = edit;
  if (rec.url) out.url = rec.url;
  if (kept) {
    out.kept = "day";
    out.status = `A match day is already recorded for ${shownName(page, handles)} on ${L} that day, so it stays (none never replaces day).`;
  } else if (match === "exact") out.status = PLATFORM_WORDS.posted(L);
  else if (match === "day") {
    const seenNow = await readSeen(store, monthsBetween(from, now + 86400000));
    const mine = seenNow.filter((s) => s.page === page.id && s.platform === pl);
    const open = rows.filter((r) => !exactFor(r, mine, pl) && dayFor(r, mine, pl)).length;
    out.status = `${open} open edit${open === 1 ? "" : "s"} on this page now read: page posted that day, video not matched`;
  } else out.status = `Recorded: ${shownName(page, handles)} posted nothing on ${L} on ${dayWords(day)}.`;
  out.shown_on = "badscandal.com/hq, Social Farm › Post"; /* 6 Dec 2026 (UI overhaul): Posted is part of Post */
  out.note = "HQ only records what you saw. Never post, like, follow, comment or message.";
  return out;
}

/* ---------- red -> a message to Luke and Lilian (5 Dec 2026) ---------- */
/* Luke, 5 Dec 2026: "someone should get a message if there's an issue me or lilian". A HELD edit (its file still in HQ:
   taken or confirming) with a platform red (nothing seen 48 h after the take). One key per edit, take and platform. */
const HELD_STATES = ["taken", "confirming"];
export function redFrom(view) {
  const out = [];
  for (const page of (view && view.pages) || []) {
    for (const it of page.items || []) {
      if (!HELD_STATES.includes(it.postState)) continue;
      for (const pl of PLATFORMS) {
        const p = it.platforms && it.platforms[pl];
        if (!p || p.state !== "missing") continue;
        out.push({ key: it.edit + "@" + Number(it.at) + ":" + pl, edit: it.edit, at: Number(it.at), platform: pl, label: PLATFORM_LABEL[pl], title: it.title || "An edit", pageName: page.shownName || page.name, by: it.by || "" });
      }
    }
  }
  return out;
}
/* the same edit and take on several platforms is one line: "on TikTok and Instagram" */
function redGroups(list) {
  const by = new Map();
  for (const r of list) {
    const k = r.edit + "@" + r.at;
    if (!by.has(k)) by.set(k, { ...r, labels: [] });
    by.get(k).labels.push(r.label);
  }
  return [...by.values()].sort((a, b) => a.at - b.at);
}
export function redText(list) {
  const groups = redGroups(list);
  const line = (g) => `${g.title} for ${g.pageName} on ${g.labels.join(" and ")} (taken by ${g.by || "someone"}, ${takenWords(g.at)})`;
  if (groups.length === 1) return `Nothing seen 48 h after it was taken: ${line(groups[0])}. It's still in HQ to download again: Social Farm › Post › Waiting.`;
  const shown = groups.slice(0, ALERT_MAX_LINES).map((g) => "· " + line(g));
  if (groups.length > ALERT_MAX_LINES) shown.push(`and ${groups.length - ALERT_MAX_LINES} more`);
  return `Nothing seen 48 h after they were taken:\n${shown.join("\n")}\nThey're still in HQ to download again: Social Farm › Post › Waiting.`;
}
/* Social Farm's Home ("Needs you"), next to the low-stock lines: [{id: "red:<edit>", text}] */
export function redLinesFrom(view) {
  return redGroups(redFrom(view)).map((g) => ({ id: "red:" + g.edit, text: `${g.title} for ${g.pageName}: nothing seen on ${g.labels.join(" and ")} 48 h after it was taken` }));
}
export async function redLines(store, now) { return redLinesFrom(await trackingView(store, now)); }

/* The hourly job (netlify/functions/pushhourly.mjs), before the push sweep: ONE message from HQ to Luke for every edit
   newly red. Messages to Luke are the shared admin inbox (Lilian sees it under her own login); waitingOnLuke turns it
   into "HQ has something for you to check" and the sweep buzzes the apps. The keys are recorded BEFORE sending (two runs
   can't both send); a send that fails takes this run's keys back, so the next run tries again. Keys no longer red are
   forgotten 30 days after their message. send = staff.mjs sendMessage (tests hand in their own). */
export async function redAlerts(editsStore, deskStore, now, roster, send = sendMessage) {
  const red = redFrom(await trackingView(editsStore, now));
  const redKeys = new Set(red.map((r) => r.key));
  const stamp = iso(now);
  let fresh = [];
  await mutate(editsStore, ALERTED_KEY, { keys: {} }, (doc) => {
    const keys = doc && typeof doc === "object" && doc.keys && typeof doc.keys === "object" && !Array.isArray(doc.keys) ? { ...doc.keys } : {};
    fresh = red.filter((r) => !keys[r.key]);
    for (const r of fresh) keys[r.key] = stamp;
    let forgot = false;
    for (const [k, v] of Object.entries(keys)) {
      if (redKeys.has(k)) continue;
      const t = Date.parse(v);
      if (!Number.isFinite(t) || now - t > ALERT_KEEP_MS) { delete keys[k]; forgot = true; }
    }
    if (!fresh.length && !forgot) return { skip: true };
    return { replace: { keys } };
  });
  if (!fresh.length) return { sent: 0, red: red.length, fresh: 0 };
  try {
    await send(deskStore, now, roster, { from: "HQ", to: "Luke", needs: "action", text: redText(fresh) });
  } catch (e) {
    const mine = new Set(fresh.map((r) => r.key));
    await mutate(editsStore, ALERTED_KEY, { keys: {} }, (doc) => {
      const keys = doc && doc.keys && typeof doc.keys === "object" ? { ...doc.keys } : {};
      let n = 0;
      for (const k of mine) if (keys[k] === stamp) { delete keys[k]; n++; }
      return n ? { replace: { keys } } : { skip: true };
    }).catch(() => {});
    return { sent: 0, red: red.length, fresh: fresh.length, failed: true };
  }
  return { sent: 1, red: red.length, fresh: fresh.length };
}
