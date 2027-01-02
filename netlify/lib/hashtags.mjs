/* 29 Dec 2026 (Luke: "we should always control the hashtags there should be a hashtags section then i type them in,
   and the farm will type those ... codex and claude arent good at guessing hashtags but the description is good").
   A post keeps two things apart: its caption (the description: Luke's own words or Codex's) and its hashtags (always
   Luke's, typed in New post or on the scheduled post). The farm still gets ONE caption string: farmCaption() joins them
   here, so farm-link needs no change. Old posts (no hashtags field) go out exactly as before. */
import { EditsError } from "./edits.mjs";
import { mutate } from "./staff.mjs";

export const MAX_TAGS = 30;          /* the most one post keeps */
export const MAX_CHARS = 400;        /* the hashtags line itself */
const MAX_TAG = 60;                  /* one tag, without its # */
/* what the farm may type into each app's caption box. YouTube uses the caption as the Short's title: the farm takes
   the first line, then adds hashtags while the title stays within 100 characters (farm-link titleFrom), so a YouTube
   caption is joined the same way and the farm trims it. */
export const CAPTION_LIMIT = { tiktok: 2200, instagram: 2200, youtube: 5000 };
/* how many hashtags each app takes on one post (the description's own count too): Instagram has been limiting posts
   to 5 hashtags since Dec 2025, and YouTube ignores every hashtag on a video that carries more than 15. The phone types
   the first ones; the post's row says which were left off. */
export const TAG_LIMIT = { tiktok: MAX_TAGS, instagram: 5, youtube: 15 };
export const LAST_KEY = "farm/hashtags.json";

const fail = (message, status = 400, code = "hashtags") => { throw new EditsError(message, status, code); };
const lower = (s) => s.toLocaleLowerCase("en");
/* a tag a platform takes: letters (any script), marks, digits and _, with at least one letter.
   2 Jan 2027 (Luke: "on the phone app we can't put emoji's in hashtags"): emoji too (#love💕, #💕, #couple😍), whole:
   the pictograph itself, skin tones, flags (regional indicators), the joiner of family and couple emoji, the emoji
   variation selector and the tag characters of the subdivision flags. A tag may be emoji only. Spaces and signs
   (- . ! @ $ & * ...) are still refused. The same rule is in js/hq-calendar.js (the page) and tagsIn below. */
export const TAG_CHARS = "\\p{L}\\p{M}\\p{N}_\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\p{Regional_Indicator}\\u200D\\uFE0F\\u{E0020}-\\u{E007F}";
/* 2 Jan 2027 (review): TAG_CHARS only FINDS tags in a text (tagsIn, stripHashtags). A tag that is SAVED must also have
   the right shape, so nothing invisible gets in and "#lo\u200Dve" can't pass for #love (a different tag that looks the
   same, which the no-repeats check would miss and an app may cut short). A tag is a row of:
   - a letter, digit, _ or combining mark, but not an invisible one (variation selectors, the combining grapheme joiner,
     Mongolian and Khmer invisibles, the Hangul fillers);
   - an emoji: a pictograph shown as emoji (its own emoji look, or followed by U+FE0F, or with a skin tone), then only
     U+200D + pictograph (families, couples, ❤️‍🔥, 🏳️‍🌈); so the joiner is only ever between two pictographs;
   - a flag: two regional indicators, or 🏴 + tag characters + the cancel tag (🏴󠁧󠁢󠁳󠁣󠁴󠁿): tag characters nowhere else;
   - a keycap: ONE digit, U+FE0F if any, U+20E3 (1️⃣); "#2024⃣" stays refused.
   So #© #™ #brand™ #↔ (signs with a text look) are refused; #©️ and #‼️ (typed as emoji) are emoji and kept.
   The same string is in js/hq-calendar.js (TAG_SHAPE there; tests/hq-coowner-emoji.test.mjs keeps them equal). No v
   flag: an older phone browser would refuse the whole script. */
export const TAG_SHAPE = "^(?:\\u{1F3F4}[\\u{E0030}-\\u{E0039}\\u{E0061}-\\u{E007A}]{1,6}\\u{E007F}" +
  "|(?:(?=\\p{Emoji_Modifier_Base}).\\p{Emoji_Modifier}|(?=\\p{Extended_Pictographic})(?:\\p{Emoji_Presentation}\\uFE0F?|.\\uFE0F))" +
  "(?:\\u200D(?=\\p{Extended_Pictographic}).(?:\\uFE0F|\\p{Emoji_Modifier})?)*" +
  "|\\p{Regional_Indicator}{2}|(?<!\\p{N})[0-9]\\uFE0F?\\u20E3" +
  "|(?![\\uFE00-\\uFE0F\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u180B-\\u180F\\u3164\\uFFA0\\u{E0100}-\\u{E01EF}])[\\p{L}\\p{Mn}\\p{Mc}\\p{N}_])+$";
const TAG_BODY = new RegExp(TAG_SHAPE, "u");
/* at least one letter or emoji (a keycap 1️⃣ counts: its U+20E3), so #2024 stays refused */
export const TAG_MUST = "\\p{L}\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3";
const HAS_LETTER = new RegExp("[" + TAG_MUST + "]", "u");
const chars = (s) => [...String(s || "")].length;

/* "movieedit, #SnakeEncounter\n#movieedit" -> {tags: ["#movieedit", "#SnakeEncounter"], text, bad: [], over: ""} */
export function parseHashtags(input) {
  const raw = Array.isArray(input) ? input.join(" ") : typeof input === "string" ? input : "";
  const tags = [], seen = new Set(), bad = [];
  /* "#movieedit#scene" (no space) is two tags */
  for (const piece of raw.normalize("NFC").split(/[\s,;\u3001\uff0c]+/u).flatMap((w) => w.split(/(?<=[^#\uff03])(?=[#\uff03])/u))) {
    if (!piece) continue;
    const body = piece.replace(/^[#\uff03]+/u, "");
    if (!body) continue;
    if (chars(body) > MAX_TAG || !TAG_BODY.test(body) || !HAS_LETTER.test(body)) { if (!bad.includes(piece)) bad.push(piece); continue; }
    const key = lower(body);
    if (seen.has(key)) continue;
    seen.add(key); tags.push("#" + body);
  }
  const text = tags.join(" ");
  const over = tags.length > MAX_TAGS ? "At most " + MAX_TAGS + " hashtags on a post." :
    chars(text) > MAX_CHARS ? "Keep the hashtags under " + MAX_CHARS + " characters." : "";
  return { tags, text, bad, over };
}

/* the stored form, or a sentence Luke can act on */
export function cleanHashtags(input) {
  if (input == null || input === "") return "";
  if (typeof input !== "string" && !Array.isArray(input)) fail("Type the hashtags as words, like #movieedit #scene.");
  const p = parseHashtags(input);
  if (p.bad.length) fail("These can't be hashtags: " + p.bad.slice(0, 5).join(" ") + ". Use letters, numbers, emoji and _ only, no spaces or signs.");
  if (p.over) fail(p.over);
  return p.text;
}

/* every hashtag token in a text, lower-cased without its # */
const TOKEN = new RegExp("(?<![^\\s])[#\\uff03]([" + TAG_CHARS + "]*[" + TAG_MUST + "][" + TAG_CHARS + "]*)", "gu");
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
   result keeps within the app's caption limit and its hashtag count (TAG_LIMIT): tags that don't fit are left off,
   and composeParts says which (left) and why (why: "count" | "length"). */
export function composeParts(caption, hashtags, platform) {
  const words = String(caption || "").trim();
  if (!hashtags) return { text: words, left: [], why: "" };
  const have = tagsIn(words), limit = CAPTION_LIMIT[platform] || 2200, most = TAG_LIMIT[platform] || MAX_TAGS;
  const add = [], left = [];
  let why = "";
  for (const t of parseHashtags(hashtags).tags) {
    const key = lower(t.slice(1));
    if (have.has(key)) continue;
    if (left.length) { left.push(t); continue; }
    if (have.size + add.length >= most) { left.push(t); why = "count"; continue; }
    const next = add.concat(t).join(" ");
    if (chars(words) + (words ? 2 : 0) + chars(next) > limit) { left.push(t); why = "length"; continue; }
    add.push(t);
  }
  const text = !add.length ? words : words ? words + "\n\n" + add.join(" ") : add.join(" ");
  return { text, left, why };
}
export function composeCaption(caption, hashtags, platform) {
  return composeParts(caption, hashtags, platform).text;
}
/* a sentence for the post's row when some of Luke's hashtags won't be typed, else "" */
export function leftOffWords(parts, platform) {
  if (!parts || !parts.left || !parts.left.length) return "";
  const app = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" }[platform] || "The app";
  const n = parts.left.length, them = n === 1 ? "this hashtag" : "these " + n + " hashtags";
  return parts.why === "count" ? app + " takes " + (TAG_LIMIT[platform] || MAX_TAGS) + " hashtags on a post, so the phone leaves off " + them + ": " + parts.left.join(" ") + "."
    : "The description and hashtags are over " + (CAPTION_LIMIT[platform] || 2200) + " characters together, so the phone leaves off " + them + ": " + parts.left.join(" ") + ".";
}

/* the one place the farm's caption comes from */
export function farmCaption(post, strip = (s) => s) {
  return farmParts(post, strip).text;
}
export function farmParts(post, strip = (s) => s) {
  return composeParts(strip(post && post.caption), post && post.hashtags, post && post.platform);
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
