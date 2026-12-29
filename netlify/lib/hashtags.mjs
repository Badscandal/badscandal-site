/* 29 Dec 2026 (Luke: "we should always control the hashtags there should be a hashtags section then i type them in,
   and the farm will type those ... codex and claude arent good at guessing hashtags but the description is good").
   A post keeps two things apart: its caption (the description: Luke's own words or Codex's) and its hashtags (always
   Luke's, typed in New post or on the scheduled post). The farm still gets ONE caption string: farmCaption() joins them
   here, so farm-link needs no change. Old posts (no hashtags field) go out exactly as before. */
import { EditsError } from "./edits.mjs";
import { mutate } from "./staff.mjs";

export const MAX_TAGS = 30;          /* Instagram refuses a caption with more than 30 hashtags */
export const MAX_CHARS = 400;        /* the hashtags line itself */
const MAX_TAG = 60;                  /* one tag, without its # */
/* what the farm may type into each app's caption box. YouTube uses the caption as the Short's title: the farm takes
   the first line, then adds hashtags while the title stays within 100 characters (farm-link titleFrom), so a YouTube
   caption is joined the same way and the farm trims it. */
export const CAPTION_LIMIT = { tiktok: 2200, instagram: 2200, youtube: 5000 };
export const LAST_KEY = "farm/hashtags.json";

const fail = (message, status = 400, code = "hashtags") => { throw new EditsError(message, status, code); };
const lower = (s) => s.toLocaleLowerCase("en");
/* a tag a platform takes: letters (any script), marks, digits and _, with at least one letter */
const TAG_BODY = /^[\p{L}\p{M}\p{N}_]+$/u;
const HAS_LETTER = /\p{L}/u;
const chars = (s) => [...String(s || "")].length;

/* "movieedit, #SnakeEncounter\n#movieedit" -> {tags: ["#movieedit", "#SnakeEncounter"], text, bad: [], over: ""} */
export function parseHashtags(input) {
  const raw = Array.isArray(input) ? input.join(" ") : typeof input === "string" ? input : "";
  const tags = [], seen = new Set(), bad = [];
  for (const piece of raw.normalize("NFC").split(/[\s,;\u3001\uff0c]+/u)) {
    if (!piece) continue;
    const body = piece.replace(/^[#\uff03]+/u, "");
    if (!body) continue;
    if (!TAG_BODY.test(body) || !HAS_LETTER.test(body) || chars(body) > MAX_TAG) { if (!bad.includes(piece)) bad.push(piece); continue; }
    const key = lower(body);
    if (seen.has(key)) continue;
    seen.add(key); tags.push("#" + body);
  }
  const text = tags.join(" ");
  const over = tags.length > MAX_TAGS ? "At most " + MAX_TAGS + " hashtags on a post (Instagram refuses more)." :
    chars(text) > MAX_CHARS ? "Keep the hashtags under " + MAX_CHARS + " characters." : "";
  return { tags, text, bad, over };
}

/* the stored form, or a sentence Luke can act on */
export function cleanHashtags(input) {
  if (input == null || input === "") return "";
  if (typeof input !== "string" && !Array.isArray(input)) fail("Type the hashtags as words, like #movieedit #scene.");
  const p = parseHashtags(input);
  if (p.bad.length) fail("These can't be hashtags: " + p.bad.slice(0, 5).join(" ") + ". Use letters, numbers and _ only, no spaces or signs.");
  if (p.over) fail(p.over);
  return p.text;
}

/* every hashtag token in a text, lower-cased without its # */
const TOKEN = /(?<![^\s])[#\uff03]([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu;
export function tagsIn(text) {
  return new Set([...String(text || "").normalize("NFC").matchAll(TOKEN)].map((m) => lower(m[1])));
}

/* Codex and Claude write the description only: any hashtag they still add is taken out (the safety net) */
export function stripHashtags(text) {
  /* a removed tag leaves no space before the punctuation that followed it ("wait #film, then" -> "wait, then") */
  return String(text || "").replace(/\r\n?/g, "\n").replace(/\u0000/g, "").replace(TOKEN, "\u0000")
    .replace(/[ \t]*\u0000[ \t]*(?=[,.!?;:])/g, "").replace(/\u0000/g, "")
    .split("\n").map((l) => l.replace(/[ \t]{2,}/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}

/* what the phone types: the description, a blank line, then the hashtags (or just one of them). A tag the
   description already carries is not typed twice, so an old caption that ends with its tags stays as it was. The
   result keeps within the app's caption limit and Instagram's 30 hashtags: tags that don't fit are left off. */
export function composeCaption(caption, hashtags, platform) {
  const words = String(caption || "").trim();
  if (!hashtags) return words;
  const have = tagsIn(words), limit = CAPTION_LIMIT[platform] || 2200;
  const add = [];
  for (const t of parseHashtags(hashtags).tags) {
    const key = lower(t.slice(1));
    if (have.has(key)) continue;
    if (platform === "instagram" && have.size + add.length >= MAX_TAGS) break;
    const next = add.concat(t).join(" ");
    if (chars(words) + (words ? 2 : 0) + chars(next) > limit) break;
    add.push(t);
  }
  if (!add.length) return words;
  return words ? words + "\n\n" + add.join(" ") : add.join(" ");
}

/* the one place the farm's caption comes from */
export function farmCaption(post, strip = (s) => s) {
  return composeCaption(strip(post && post.caption), post && post.hashtags, post && post.platform);
}

/* ---------- each account's last hashtags (New post starts with them) ---------- */
export async function readLast(store) {
  const doc = await store.get(LAST_KEY, { type: "json" }).catch(() => null);
  const out = {};
  const accounts = doc && typeof doc === "object" && doc.accounts && typeof doc.accounts === "object" ? doc.accounts : {};
  for (const [id, v] of Object.entries(accounts)) if (v && typeof v.tags === "string") out[id] = v.tags;
  return out;
}
/* {account id: hashtags} -> saved. An empty set is a one-off: it never wipes the account's usual hashtags. */
export async function remember(store, sets, now) {
  const want = Object.entries(sets || {}).filter(([id, t]) => typeof id === "string" && id && typeof t === "string" && t);
  if (!want.length) return false;
  await mutate(store, LAST_KEY, { accounts: {} }, (doc) => {
    const accounts = doc && doc.accounts && typeof doc.accounts === "object" ? doc.accounts : {};
    let changed = false;
    for (const [id, tags] of want) if (!accounts[id] || accounts[id].tags !== tags) { accounts[id] = { tags, at: now }; changed = true; }
    return changed ? { replace: { accounts } } : { skip: true };
  });
  return true;
}
