/* The edit machine on HQ (25 Nov 2026): Social Farm › Edits.

   A cloud worker (private repo Badscandal/badscandal-edits, Cloud Run job "edits-worker") turns songs and
   film clips into short lyric edits and puts each one in the Drive folder "BADSCANDAL Edits":

     0 Songs/<slug>/   master.wav, lyrics.txt, timings.json (a song can be made once timings.json is there)
     0 Clips/Movies/   films waiting to be chopped        0 Clips/Vibes/  stock + Luke's own footage
     1 Review/         <name>.mp4 + <name>.preview.mp4 (540 px) + <name>.json (the recipe)
     2 Approved/<slug>/   ONLY the final videos (people post from here)   3 Used/<slug>/ (posted)   9 Rejected/
     8 Machine files/approved/<slug>/   an approved edit's preview + recipe (not for people)

   Luke asks for edits here, watches the 540 px previews and approves or rejects each one; approving
   moves the video to 2 Approved/<slug>/ (preview + recipe to 8 Machine files/approved/<slug>/), rejecting
   moves all three to 9 Rejected/ with a reason. One decision per
   edit, undo within 10 minutes. Everything is pure: the Blob store, Drive, the clock and the cloud
   starter are passed in (tests: tests/edits.test.mjs).

   Blob store "edits":  jobs/<id>.json · edit/<name>.json (what the worker reported) · recipe/<name>.json
   (a recipe read from Drive once) · decision/<name>.json · log/<YYYY-MM>.json (decisions, for the
   scores) · review.json (the last review list: which previews may be streamed) · stock.json (the worker's
   count of unused clips). Nothing here spends money except the cloud minutes Luke switches on.

   2 Dec 2026 (Plan 1 "Doorbell"): the Mac mini can be the worker instead of the cloud. With Netlify env
   EDITS_WORKER_MODE=mac, Make never starts Cloud Run: the job is stamped `for: "mac"`, queued in
   worker/queue.json, and the doorbell (EDITS_WAKE_URL, https://ntfy.sh/<topic>) is rung with an empty body.
   The Mac polls POST /api/edits/poll (heartbeat + claim, worker/beat.json), reports on POST status, and reads
   Luke's decisions from GET /api/edits/decisions. More keys: worker/beat.json (the last poll) ·
   worker/signal.json {lastDecisionAt} · worker/wake.json (the last ring). The light ("online" for 90 s after
   a poll) and "Mac mini stopped answering" (10 min) are worked out when shown, never stored. */
import { createHash } from "node:crypto";
import { DriveError, RUN_SCOPE, accessToken } from "./gdrive.mjs";
import { sameString } from "./session.mjs";
import { mutate } from "./staff.mjs";
import { MOODS, SONG_MOODS, STYLE_SONG_MOODS, STYLE_SONG_RULES, moodRefusal, songMoods, songMoodsFor, styleSongRefusal } from "./moods.mjs";
import { SONGS as SITE_SONGS } from "./songs.mjs";

export const STYLES = [
  { key: "vibe-bigword", label: "Big word", hint: "big capitals on the vocal" },
  { key: "vibe-wall", label: "Wall", hint: "two columns filling in" },
  { key: "vibe-small", label: "Small line", hint: "one small line, club footage" },
  { key: "vibe-mixed", label: "Mixed", hint: "mixed case with a soft glow" },
  { key: "movie-card", label: "Movie card", hint: "film moments, words beside the face" },
  { key: "movie-dialogue", label: "Dialogue scene", hint: "one film scene, then the song comes in under it" },
  { key: "movie-glow", label: "Full screen", hint: "the scene full screen, glowing words, cut on the beat" },
  /* 7 Dec 2026 (the Mac mini already makes it): a third dialogue look, the scene in a rounded vintage-TV window with grain
     and scratches, italic words appearing one by one. `needsWorker`: the Mac must list "retro" in its poll's styles. */
  { key: "movie-retro", label: "Retro film", hint: "the scene in a rounded vintage-TV window, grain and scratches, italic words appearing one by one", needsWorker: "retro" },
  /* 3 Dec 2026 (Make overhaul): "Song only · lyric captions", the whoisjax style (Edit Machine/References/whoisjax/STYLE.md):
     one film muted, sad or longing looks, the song from a chorus line, its words on screen. Made on the Mac mini only. */
  { key: "movie-lyric", label: "Song only", hint: "no dialogue: sad looks and the couple, the song's words on screen" },
  /* 5 Dec 2026 (Luke: "add this to the HQ in the make section as female power" + "toxic badgirl hashtag baddy vibes"):
     the darkfemchick style (Edit Machine/References/darkfemchick/VARIATIONS.md): one toxic line on screen the
     whole time, Storyblocks stock graded black and white, slow motion, blur and whips. Made on the Mac mini only. */
  { key: "stock-badgirl", label: "Female power (English)", hint: "one toxic line over black-and-white stock" },
  /* 6 Dec 2026 (Luke's 4 Dec flow tests, "super solid"): the klyx473 style (Edit Machine/References/klyx473): one film's
     moving moments re-timed to the song, slow motion, zoom-throughs, whips and flashes, 16:9. Made on the Mac mini only. */
  { key: "movie-flow", label: "Flow edit", hint: "one film's moving moments in slow motion, cut to the beat, 16:9" },
  { key: "anime-flow", label: "Anime Edits", hint: "Vertical, music only", needsWorker: "anime" },
  { key: "gp-line", label: "Female power (Brazil) line", hint: "one Portuguese line over the locked clip" },
  /* 11 Dec 2026 (Luke: "for the herself journal accounts they will use the female power english now"): one Female power
     (English) caption over one of HER own photos or videos (the Mac lists them in its poll's hjMedia). Mac mini only. */
  { key: "hj-photo", label: "Her photos & videos", hint: "one Female power (English) caption over her own photo or video", needsWorker: "journal" },
];
export const STYLE_KEYS = STYLES.map((s) => s.key);
/* 3 Dec 2026 (Luke: "prepare the "make" section for other things, like different styles this is the romantic style, so
   should be song selection, style type, language selection"): Make = Song, Style type, Language, How many, Made by.
   A style type names the renderer styles it may use and which of Make's options it shows. Romantic = today's movie
   scenes (Look, Tone, Footage, Couple only). A new type is one entry here (ready: false shows it as "coming soon" and
   refuses it) plus its options on the page and the Mac. The job keeps `styles` as before; `type` is added only when
   Make sends one, so old jobs and the Mac read exactly as before. */
export const STYLE_TYPES = [
  { key: "romantic", label: "Romantic", ready: true, hint: "a film couple talking, then the song comes in under it", styles: ["movie-dialogue", "movie-glow"], options: ["look", "tone", "footage", "couple"] },
];
const typeLabel = (k) => (STYLE_TYPES.find((t) => t.key === k) || { label: "" }).label;
/* Dialogue scenes (26 Nov 2026, renderer Badscandal/badscandal-edits `--style movie-dialogue`): one film
   scene with its subtitles, then the song comes in under it. The scene sets the length (about 25-31 s), so a
   job of only dialogue scenes is stored as 31 s. Tone: "" = Mix (the renderer alternates heartbreak and
   sensual). Footage: which collection the film comes from; the worker maps it to the renderer's
   `--collection` (the Drive folder names live in the renderer, not here). Footage counts for dialogue
   scenes and movie cards, tone for dialogue scenes only; elsewhere they are stored as Mix / all. */
export const DIALOGUE = "movie-dialogue";
/* Full screen (30 Nov 2026, renderer `--style movie-glow`): the same film scene + song, but the picture fills
   the screen, the words glow in the middle 1-4 at a time and the song part cuts on the beat. Like a dialogue
   scene it sets its own length and takes a tone and footage. */
export const GLOW = "movie-glow";
/* Retro film (7 Dec 2026, renderer `--style movie-retro`): like Full screen, a 31 s film scene that takes tone and footage */
export const RETRO = "movie-retro";
/* Song only (3 Dec 2026): like a scene, about 31 s of film footage */
export const LYRIC = "movie-lyric";
export const SCENE_STYLES = [DIALOGUE, GLOW, LYRIC, RETRO];
export const BADGIRL = "stock-badgirl"; // 5 Dec 2026: Female power, stock footage (never a film scene)
export const FLOW = "movie-flow"; // 6 Dec 2026: Flow edit, 16:9, sets its own length (about 37 s), not a scene
const isScene = (st) => SCENE_STYLES.includes(st);
export const SCENE_SECONDS = 31;
export const TONES = [{ key: "", label: "Mix" }, { key: "heartbreak", label: "Heartbreak" }, { key: "sensual", label: "Sensual" }];
export const FOOTAGE = [{ key: "romance", label: "Romance films" }, { key: "tv", label: "TV shows" }, { key: "all", label: "Everything" }];
const FOOTAGE_STYLES = ["movie-dialogue", "movie-glow", "movie-card", "movie-lyric", "movie-flow", "movie-retro"];
export const GP = "gp-line";
export const HJ = "hj-photo"; // 11 Dec 2026: Herself Journal, one caption over her own photo or video
/* ---------- Make overhaul (3 Dec 2026, mac-worker/MAKE-OVERHAUL.md) ----------
   Make = Mood (netlify/lib/moods.mjs) -> Song -> Genre -> Edit style -> its options -> How many -> Made by.
   A genre holds films AND TV shows (no TV genre; Comedy is never added). An edit style names where it applies
   (`genres`), the moods it is made for, its renderer styles and the options Make shows for it. `needsWorker`: the
   Mac mini must list that word in its poll's `styles` (worker/beat.json) before the style can be made. */
/* note: the line Make shows under the genres once that genre is picked (5 Dec 2026: Female power is stock, not films) */
export const GENRES = [
  { key: "romance", label: "Romance", note: "Films and TV shows of that genre." },
  { key: "drama", label: "Drama", note: "Films and TV shows of that genre." },
  { key: "anime", label: "Anime Edits", note: "Anime footage only." },
  { key: "femalepower", label: "Female power (English)", note: "Storyblocks stock clips, black and white." },
  { key: "girlpowerbr", label: "Female power (Brazil)", note: "One locked clip of her; a new Portuguese line on every post." },
];
const animeModes = Object.freeze({keepsake:"Keepsake",sparks:"Sparks",impact:"Impact",loop:"Pose loop",reel:"Reel",rush:"Rush","lyric-reel":"Lyric reel","lyric-rush":"Lyric rush"});
const animeFrame = k => k==="sparks" || k==="keepsake" ? "Turn your phone to watch" : "9:16";
const animeMode = k => typeof k==="string" && Object.hasOwn(animeModes,k);
const learnedCut = k => animeMode(k) && !["impact","loop"].includes(k);
// Durations include the audio tail. Make and the queue read the same frame counts.
export const ANIME_FRAMES = {
  survivors: {impact:457, loop:483, reel:417, rush:483, "lyric-reel":860, "lyric-rush":860, sparks:1245, keepsake:904}
};
function animeLength(song,k) {
  if (Object.hasOwn(ANIME_FRAMES,song)) return Math.round(ANIME_FRAMES[song][k]/30);
  const love=song==="loveyou";
  // Match the complete private export, including the authored audio tail.
  if (k==="keepsake") return Math.round((love?948:888)/30);
  if (k==="sparks") return Math.round((love?1160:1130)/30);
  const beats=({impact:26, loop:36, reel:28, rush:36})[k] || (love?60:59);
  return Math.round(Math.round(beats*(love?0.4918:0.48387)*30)/30);
}
export const EDIT_STYLES = [
  { key: "dialogue", label: "Dialogue scene", short: "Dialogue scene", genres: ["romance", "drama"], moods: ["sensual", "sexy", "heartbreak"],
    styles: ["movie-dialogue", "movie-glow", "movie-retro"], options: ["look", "couple"], hint: "a film couple talking, then the song comes in under it",
    /* 7 Dec 2026: + Retro film (movie-retro). Luke's rule: Love You is Sexy only here (netlify/lib/moods.mjs STYLE_SONG_MOODS);
       songMoods and songRule go to Make with the overview, so the page greys Love You out with the same words */
    songMoods: STYLE_SONG_MOODS.dialogue, songRule: STYLE_SONG_RULES.dialogue },
  /* Sexy is not offered: the whoisjax style is sad and longing (Love You still has it with Sensual, longing not crying) */
  { key: "lyric", label: "Song only · lyric captions", short: "Song only", genres: ["romance", "drama"], moods: ["heartbreak", "sensual"],
    styles: ["movie-lyric"], options: ["caption", "couple"], needsWorker: "lyric", hint: "no dialogue: sad looks and the couple, the song's words on screen" },
  /* 5 Dec 2026: Female power. About 10 s (one caption to read, then it loops), stock footage, no couple, no options:
     the Mac writes the line. `seconds` is the job's length when a style sets its own.
     6 Dec 2026 (Luke: "we can just never use touch me with these clips, it's not sexy or badass"): Sexy only, so only a
     song with Sexy in its moods (today Love You) can be picked; Touch Me never can. */
  { key: "badgirl", label: "Female power (English) · one caption", short: "Female power (English)", genres: ["femalepower"], moods: ["sexy"],
    styles: ["stock-badgirl"], options: [], seconds: 10, needsWorker: "badgirl", hint: "one toxic line, black-and-white stock, slow motion and whips" },
  /* 6 Dec 2026: Flow edit. 16:9, about 37 s (the song's fixed beat window), no options: the Mac takes turns between its
     looks (centred lyrics, kinetic lyrics, a trailer title card). Only songs the Mac has a beat grid for (it refuses
     the rest with a plain line). */
  { key: "flow", label: "Flow edit · slow motion", short: "Flow edit", genres: ["romance", "drama"], moods: ["sensual", "sexy", "heartbreak"],
    styles: ["movie-flow"], options: [], seconds: 37, needsWorker: "flow", hint: "one film's moving moments in slow motion, cut to the beat, 16:9" },
  /* 6 Dec 2026: Girl Power (BR) (Luke's HQ section brief). One locked 6 s clip of her, a fresh Brazilian Portuguese line
     burned in above her (Luke's approved type test C). No song (silent: the sound is picked at posting), no mood, no
     film: `noSong` skips Make's mood and song, `lang` fixes the language. Nothing posts on its own: every post comes to
     Review. */
  { key: "anime", label: "Anime Edits", short: "Anime Edits", genres: ["anime"], moods: ["sensual", "sexy", "heartbreak"],
    styles: ["anime-flow"], options: ["treatment"], needsWorker: "anime", hint: "Music or timed lyrics" },
  { key: "girlpower", label: "Female power (Brazil) · one line", short: "Female power (Brazil)", genres: ["girlpowerbr"], moods: [],
    styles: ["gp-line"], options: [], seconds: 6, noSong: true, lang: "pt", needsWorker: "girlpower", hint: "one fresh Portuguese line over the locked clip of her, silent, 9:16" },
  /* 11 Dec 2026 (Luke: "for the herself journal accounts they will use the female power english now … the same options to
     choose the photos or videos or have it random … lower or raise the captions on the photo … options to change fonts"):
     Herself Journal. One Female power (English) caption over one of her own photos or videos. The song and mood rule are
     Female power (English)'s (Sexy only, so Love You), English only. Its own job fields (media, captionY, font, color) are
     checked in hjFieldsOf below; Make shows them on the Herself Journal screen. */
  /* 11 Dec 2026 (later, Luke: "female power and herself journal are mixed same thing … just needs options in make"): no
     group of its own any more. Make offers it inside Female power (English) as "Her photos & videos" (ES_GROUP: stock). */
  { key: "journal", label: "Female power (English) · her photos & videos", short: "Her photos & videos", genres: ["femalepower"], moods: ["sexy"],
    styles: ["hj-photo"], options: [], seconds: 8, lang: "en", needsWorker: "journal", hint: "one Female power (English) caption on her own photos or videos" },
];
/* ---------- Make rework (7 Dec 2026, Luke: "I want to do away with the need for us to categorise things, things
   auto-categorised"; plan: the Make rework contract) ----------
   GROUPS: every edit is filed by its renderer style alone, no saved style (preset) needed. The keys are the banks'
   family keys (netlify/lib/banks.mjs FAMILIES), so a fan page that was set up for a family already points at its group.
   VIBES: what Make asks first for Movie edits; each maps onto the job fields the Mac mini already reads (genre + mood;
   Drama is mood "" = Mix, taking turns between the moods in `fits`). LOOKS: Movie edits' looks, each one renderer style
   of one edit style. "mix" (Make only) = one job per edit style, the edits shared out between the looks that fit. */
export const GROUPS = [
  { key: "movie", label: "Movie edits", hint: "Portrait · 9:16" },
  { key: "anime", label: "Anime Edits", hint: "Music or timed lyrics" },
  { key: "stock", label: "Female power (English)", hint: "one toxic line over black-and-white stock, English" },
  { key: "lines", label: "Female power (Brazil)", hint: "one Portuguese line over her clip, silent" },
];
export const groupLabel = (k) => (GROUPS.find((g) => g.key === k) || { label: "" }).label;
/* the group of a renderer style ("" when it can't be told: an old vibe-* edit) */
export function groupOfStyle(style) {
  const s = String(style || "");
  if (s === "anime-flow") return "anime";
  if (s === "stock-badgirl") return "stock";
  if (s === "gp-line") return "lines";
  if (s === HJ) return "stock"; /* 11 Dec 2026 (Luke: "female power and herself journal are mixed same thing"): Female power (English) */
  if (/^movie-/.test(s)) return "movie";
  return "";
}
const ES_GROUP = { anime: "anime", dialogue: "movie", lyric: "movie", flow: "movie", badgirl: "stock", girlpower: "lines", journal: "stock" }; /* 11 Dec 2026: Herself Journal files under Female power (English) */
/* the group of a job: its edit style, else its first renderer style */
export function groupOfJob(j) {
  if (!j || typeof j !== "object") return "";
  if (ES_GROUP[j.editStyle]) return ES_GROUP[j.editStyle];
  return groupOfStyle(Array.isArray(j.styles) ? j.styles[0] : "");
}
export const VIBES = [
  { key: "romance", label: "Romance", hint: "warm, close, in love", genre: "romance", mood: "sensual", fits: ["sensual"] },
  { key: "heartbreak", label: "Heartbreak", hint: "sad, longing, gone", genre: "romance", mood: "heartbreak", fits: ["heartbreak"] },
  { key: "drama", label: "Drama", hint: "big feelings, takes turns between sad and close", genre: "drama", mood: "", fits: ["heartbreak", "sensual"] },
  { key: "badass", label: "Bad ass", hint: "bold, hot, confident", genre: "romance", mood: "sexy", fits: ["sexy"] },
];
// A reference is distinct from its render style. The two film prints use different originals.
export const MOVIE_REFERENCES = [
  { key:"retro", label:"Vintage Retro", hint:"Warm grain, rounded frame and red italics", style:RETRO, seconds:31, song:"Touch Me" },
  { key:"only-tonight", label:"Only Tonight", hint:"Passing objects reveal the next scene", style:DIALOGUE, seconds:28, song:"Touch Me" },
  { key:"midnight", label:"Midnight", hint:"A film print opens into a memory", style:RETRO, seconds:27.2, song:"Touch Me" },
  { key:"paris", label:"Paris", hint:"Masked details dissolve into colour", style:GLOW, seconds:25.6, song:"Love You" }
].map(r=>({...r, editStyle:"dialogue", reference:r.key, needsWorker:r.style===RETRO?"retro":"movieguide"}));
export const movieReference = key => MOVIE_REFERENCES.find(r=>r.key===key);

export const LOOKS = [
  { key: "dialogue", label: "Subtitle card", hint: "the film's subtitles on a card, then the song", editStyle: "dialogue", style: "movie-dialogue" },
  { key: "glow", label: "Full screen", hint: "the scene fills the screen, glowing words, cut on the beat", editStyle: "dialogue", style: "movie-glow" },
  { key: "retro", label: "Retro film", hint: "a rounded vintage-TV window, grain, words one by one", editStyle: "dialogue", style: "movie-retro", needsWorker: "retro" },
  { key: "lyric", label: "Song only", hint: "no talking: sad looks and the couple, the song's words on screen", editStyle: "lyric", style: "movie-lyric" },
  { key: "flow", label: "Flow edit 16:9", hint: "moving moments in slow motion, cut to the beat, wide", editStyle: "flow", style: "movie-flow" },
  /* 8 Dec 2026 (Luke: "we also need to create a 9:16 version for fullscreen like the flow edits"): the same flow edit cut
     as a 9:16 window that follows the people; offered once the Mac lists "flowtall". Not part of Mix (yet). */
  { key: "flowtall", label: "Flow edit 9:16", hint: "the same flow edit, full screen on the phone", editStyle: "flow", style: "movie-flow", frame: "tall", needsWorker: "flowtall", noMix: true },
];
/* the look a job's renderer style is ("Flow edit 9:16" for a tall flow job) */
export const lookOfStyle = (st, frame) => LOOKS.find((l) => l.style === st && (l.frame || "") === (st === FLOW && frame === "tall" ? "tall" : "")) || null;
export const MIX = "mix";
const vibeOf = (k) => VIBES.find((v) => v.key === k) || null;
/* why a look can't be made for a vibe ("" = it can): the Mac's word first, then the edit style's moods */
export function lookRefusal(lookKey, vibeKey, workerStyles) {
  const l = LOOKS.find((x) => x.key === lookKey), v = vibeOf(vibeKey);
  if (!l) return "Unknown look.";
  const es = EDIT_STYLES.find((x) => x.key === l.editStyle);
  const can = Array.isArray(workerStyles) ? workerStyles : [];
  if ((l.needsWorker && !can.includes(l.needsWorker)) || (es.needsWorker && !can.includes(es.needsWorker))) return "The Mac mini can't make it yet";
  if (v && !es.genres.includes(v.genre)) return "Not made for " + v.label;
  if (v && v.mood && !es.moods.includes(v.mood)) return "Not made for " + v.label;
  if (v && !v.mood && !es.moods.some((m) => v.fits.includes(m))) return "Not made for " + v.label;
  return "";
}
/* the moods of a song in an edit style that a vibe may use ([] = the song doesn't fit) */
export function vibeSongMoods(slug, editStyle, vibeKey) {
  const v = vibeOf(vibeKey);
  if (!v) return [];
  const ms = songMoodsFor(slug, editStyle);
  return v.mood ? (ms.includes(v.mood) ? [v.mood] : []) : ms.filter((m) => v.fits.includes(m));
}
/* why a song can't be used with a vibe and a look ("" = it can), in Make's words */
export function songRefusal(slug, lookKey, vibeKey) {
  const l = LOOKS.find((x) => x.key === lookKey), v = vibeOf(vibeKey);
  if (!l || !v) return "";
  if (vibeSongMoods(slug, l.editStyle, vibeKey).length) return "";
  if (!songMoods(slug).length) return songTitle(slug) + " has no moods set yet";
  if (v.mood) { const rule = styleSongRefusal(slug, l.editStyle, v.mood); if (rule) return rule.replace(/\.$/, ""); }
  return songTitle(slug) + " doesn't fit " + v.label;
}
/* "mix": the looks that fit this vibe, song and Mac, in LOOKS order */
export function mixLooks(slug, vibeKey, workerStyles) {
  return LOOKS.filter((l) => !l.noMix && !lookRefusal(l.key, vibeKey, workerStyles) && !songRefusal(slug, l.key, vibeKey));
}
/* Captions for Bad girl and Girl Power (BR) (7 Dec 2026, contract section 3): Luke's kept, picked or typed lines, slot i
   = edit i. One line each (no newlines), at most 160 characters, empties dropped, at most n. undefined = none sent. */
export const CAPTION_MAX = 160;
export const JOURNAL_MAX = 420; /* 11 Dec 2026: Herself Journal's lines are longer (5-80 words) */
export function cleanCaptions(v, n, max = CAPTION_MAX) {
  if (v == null || v === "") return undefined;
  if (!Array.isArray(v)) fail("Captions: a list of lines.");
  const out = [];
  for (const x of v) {
    if (x != null && typeof x !== "string") fail("Captions: each one is a line of words.");
    const line = String(x == null ? "" : x).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    /* 7 Dec 2026: slot i = edit i; an empty slot stays "" (the Mac writes that edit's line), so the lines keep their places */
    if (!line) { out.push(""); continue; }
    if (line.length > max) fail("Each caption: at most " + max + " characters.");
    out.push(line);
  }
  while (out.length && !out[out.length - 1]) out.pop(); /* trailing empty slots say nothing */
  const lines = out.filter(Boolean).length;
  if (out.length > n) fail("More captions than edits: " + out.length + " lines for " + n + (n === 1 ? " edit." : " edits."));
  return lines ? out : undefined;
}
/* the edit style a body names when it is one with no song (Girl Power (BR)) */
export const noSongStyle = (key) => EDIT_STYLES.find((x) => x.key === key && x.noSong) || null;
/* 7 Dec 2026 (Luke: "these are the photos for the br edits we should be able to select between them"): Girl Power's base
   video. The Mac lists the ones it has in its poll (gpPhotos: [{id, label, thumb}]: "base" = the original, "photo-1"...
   = a "Girl Power BR - Photo N.mp4" beside it). A job carries photo: "base" | "mix" (the Mac takes turns, never the
   same photo twice in a row) | one of the ids the Mac listed. No photo = the original (old pages and jobs).
   8 Dec 2026 (Luke: "let's improve the UI for that photo switching"): photo may also be a list of 2-12 ids the Mac
   listed ("Rotate between": the Mac takes turns through only those, never the same twice in a row; all of them = "mix").
   And a sharper picture for Make's big preview: each photo in the poll may carry sig (a short hash of its ~360x640
   preview); the poll answers gpPreviews {id: sig} = the previews HQ holds, and the Mac sends any other one on its own
   (POST /api/edits/gp-preview: a poll is at most 64 KB). They are kept apart from the heartbeat (worker/gp-preview/<id>.json
   + the index worker/gp-previews.json, so beat.json and the overview stay small) and Make reads them once from GET
   /api/edits/gp-previews. */
export const GP_PHOTO_RE = /^(base|photo-[a-z0-9][a-z0-9-]{0,29})$/;
export const GP_PHOTO_MIX = "mix";
export const GP_PHOTOS_MAX = 12, GP_THUMB_MAX = 12000, GP_PREVIEW_MAX = 40000;
export const GP_PREVIEWS = "worker/gp-previews.json";
const GP_SIG_RE = /^[a-f0-9]{8,40}$/;
const GP_JPEG_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
/* 8 Dec 2026 (Luke: "let's try to get all the previews to load quicker"): a review card's poster, the preview's first
   frame as a small JPEG (~180x320) the Mac sends with the edit (jobs.py edit_poster), so the card shows a picture the
   moment the list lands instead of black until the video's first bytes come in. Optional: an edit without one (every
   edit made before this) shows the video when it loads, as before. */
export const POSTER_MAX = 12000;
export function cleanPoster(v) { return typeof v === "string" && v.length <= POSTER_MAX && GP_JPEG_RE.test(v) ? v : ""; }
export function cleanGpPhotos(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const p of list) {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !GP_PHOTO_RE.test(p.id) || out.some((x) => x.id === p.id)) continue;
    const thumb = typeof p.thumb === "string" && p.thumb.length <= GP_THUMB_MAX && GP_JPEG_RE.test(p.thumb) ? p.thumb : "";
    const x = { id: p.id, label: cleanLine(p.label, 40) || (p.id === "base" ? "Original" : p.id), thumb };
    if (typeof p.sig === "string" && GP_SIG_RE.test(p.sig)) x.sig = p.sig; /* 8 Dec 2026: its preview's hash */
    out.push(x);
    if (out.length >= GP_PHOTOS_MAX) break;
  }
  return out;
}
/* "Photo 1", "Photo 3" -> "Photos 1, 3"; with the original first: "Original, Photos 1, 3" */
export function gpSetLabel(photos) {
  const nums = [], other = [];
  for (const p of photos) {
    if (p.id === "base") continue;
    const m = /^Photo (.+)$/.exec(p.label || "");
    if (m) nums.push(m[1]); else other.push(p.label || p.id);
  }
  const parts = [];
  if (photos.some((p) => p.id === "base")) parts.push((photos.find((p) => p.id === "base") || {}).label || "Original");
  if (nums.length) parts.push((nums.length === 1 ? "Photo " : "Photos ") + nums.join(", "));
  return [...parts, ...other].join(", ").slice(0, 80);
}
/* the job's photo, checked against what the Mac listed -> { photo, photoLabel } or {} (none asked) */
function gpPhotoOf(b, opts) {
  if (!has(b.photo)) return {};
  const listed = Array.isArray(opts.gpPhotos) ? opts.gpPhotos : [];
  if (b.photo === GP_PHOTO_MIX) return { photo: GP_PHOTO_MIX, photoLabel: "Mix" };
  if (b.photo === "base") return { photo: "base", photoLabel: (listed.find((p) => p.id === "base") || { label: "Original" }).label };
  if (Array.isArray(b.photo)) {
    /* 8 Dec 2026: Rotate between (2-12 of the listed photos, in the Mac's order; every one = Mix) */
    if (b.photo.length > GP_PHOTOS_MAX) fail("Pick at most " + GP_PHOTOS_MAX + " photos to rotate between.");
    const want = [...new Set(b.photo)];
    if (want.some((id) => typeof id !== "string" || !GP_PHOTO_RE.test(id) || !listed.some((x) => x.id === id))) fail("One of those photos isn't on the Mac mini any more. Tick the photos again.");
    const picked = listed.filter((x) => want.includes(x.id));
    if (picked.length < 2) fail("Tick two or more photos to rotate between, or pick one photo.");
    if (picked.length === listed.length) return { photo: GP_PHOTO_MIX, photoLabel: "Mix" };
    /* the Mac mini from before 8 Dec 2026 reads a list as the original: only one that sends sigs knows lists */
    if (!picked.every((x) => x.sig)) fail("The Mac mini needs its update before it can rotate between some photos. Tick them all, or pick one photo.");
    return { photo: picked.map((x) => x.id), photoLabel: gpSetLabel(picked) };
  }
  const p = typeof b.photo === "string" && GP_PHOTO_RE.test(b.photo) ? listed.find((x) => x.id === b.photo) : null;
  if (!p) fail("That photo isn't on the Mac mini any more. Pick another photo (or Original).");
  return { photo: p.id, photoLabel: p.label };
}
/* ---------- Herself Journal (11 Dec 2026) ----------
   Luke: "also added the same options to choose the photos or videos or have it random … i want the option to lower or
   raise the captions on the photo, that its not auto … options to change fonts are there or we have the option to go
   with a suggested style based on the image". The Mac mini lists her photos and videos in its poll (hjMedia: [{id,
   label, kind: "photo"|"video", thumb, sig}], at most 60; the big ~360x640 previews come through POST gp-preview like
   Girl Power's). A Herself Journal job carries:
     media    {kind: photo|video|any, pick: random|one|rotate, ids}: one = exactly 1 id, rotate = 2-12 ids, random = none
              (the Mac picks at random among that kind, never repeating recent ones). Each id must be in the Mac's last
              list and, unless kind is "any", of that kind. Default {kind: "any", pick: "random", ids: []}.
     captionY where the TOP of the caption block sits, % of the frame height from the top, a whole number 4-85. Default
              12 (under TikTok's search bar). Set by hand only ("that its not auto").
     font     suggest | fp | edits | classic | outline | boldserif | typewriter | band. Default suggest.
     color    auto | yellow | orange | white | black | cream. Default auto (the font's own colour; Claude's with suggest).
   (+ mediaLabel, the words for the job card; the Mac doesn't need it.) No other edit style takes these fields. */
export const HJ_ID_RE = /^hj-[a-z0-9][a-z0-9-]{0,40}$/;
/* 11 Dec 2026 (Lilian's 30 more): up to 120 items; the Mac sends each thumb once (the poll stays under 320 KB) and HQ keeps
   it from the last poll while that item's sig is the same (keepHjThumbs) */
export const HJ_MEDIA_MAX = 120, HJ_THUMB_MAX = 3000, HJ_ROTATE_MAX = 12;
export const HJ_KINDS = [{ key: "photo", label: "Photos" }, { key: "video", label: "Videos" }, { key: "any", label: "Random" }];
export const HJ_PICKS = [{ key: "random", label: "Random" }, { key: "one", label: "One" }, { key: "rotate", label: "Rotate between" }];
export const HJ_FONTS = [
  { key: "suggest", label: "Suggested", hint: "Codex picks from the photo and the Herself Journal posts" },
  { key: "fp", label: "Female power", hint: "today's Female power (English) look: SF Pro, white, soft shadow" },
  { key: "edits", label: "Instagram Edits serif", hint: "the condensed serif of Female power (Brazil)" },
  { key: "classic", label: "TikTok Classic", hint: "TikTok's own caption font" },
  { key: "outline", label: "Bold outline", hint: "bold white letters, dark outline" },
  { key: "boldserif", label: "Heavy serif", hint: "a heavy serif, cream with a dark outline" },
  { key: "typewriter", label: "Typewriter", hint: "typewriter letters, yellow" },
  { key: "band", label: "Black band", hint: "white letters on a black band above the picture" },
];
export const HJ_COLORS = [{ key: "auto", label: "Auto" }, { key: "yellow", label: "Yellow" }, { key: "orange", label: "Orange" }, { key: "white", label: "White" }, { key: "black", label: "Black" }, { key: "cream", label: "Cream" }];
export const HJ_Y_MIN = 4, HJ_Y_MAX = 85, HJ_Y_DEFAULT = 12;
export const HJ_FIELDS = ["media", "captionY", "font", "color"];
export function cleanHjMedia(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const p of list) {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !HJ_ID_RE.test(p.id) || out.some((x) => x.id === p.id)) continue;
    if (p.kind !== "photo" && p.kind !== "video") continue;
    const thumb = typeof p.thumb === "string" && p.thumb.length <= HJ_THUMB_MAX && GP_JPEG_RE.test(p.thumb) ? p.thumb : "";
    const x = { id: p.id, label: cleanLine(p.label, 40) || p.id.slice(3), kind: p.kind, thumb };
    if (typeof p.sig === "string" && GP_SIG_RE.test(p.sig)) x.sig = p.sig;
    out.push(x);
    if (out.length >= HJ_MEDIA_MAX) break;
  }
  return out;
}
const hjKindWord = (kind, n) => (kind === "photo" ? (n === 1 ? "photo" : "photos") : kind === "video" ? (n === 1 ? "video" : "videos") : n === 1 ? "photo or video" : "photos and videos");
/* the words for a job's media: "Random photos", "Photo: Beach", "Rotating 3 videos" */
export function hjMediaWords(media, label) {
  const m = media && typeof media === "object" ? media : {};
  if (m.pick === "one") return String(label || "One " + hjKindWord(m.kind, 1)).slice(0, 60);
  if (m.pick === "rotate") return "Rotating " + (Array.isArray(m.ids) ? m.ids.length : 0) + " " + hjKindWord(m.kind, 2);
  return "Random " + hjKindWord(m.kind, 2);
}
export const hjFontLabel = (k) => labelOf(HJ_FONTS, k);
/* the job's Herself Journal fields, checked (media against what the Mac listed) -> { media, mediaLabel, captionY, font, color } */
function hjFieldsOf(b, opts) {
  const listed = Array.isArray(opts.hjMedia) ? opts.hjMedia : [];
  const raw = has(b.media) ? b.media : {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("Photos or videos: say which.");
  const kind = has(raw.kind) ? raw.kind : "any";
  if (!HJ_KINDS.some((k) => k.key === kind)) fail("Photos or videos: Photos, Videos or Random.");
  const pick = has(raw.pick) ? raw.pick : "random";
  if (!HJ_PICKS.some((k) => k.key === pick)) fail("Which ones: Random, One or Rotate between.");
  const ids = raw.ids == null ? [] : raw.ids;
  if (!Array.isArray(ids)) fail("Which ones: a list of her photos or videos.");
  const want = [...new Set(ids)];
  if (want.some((id) => typeof id !== "string" || !HJ_ID_RE.test(id))) fail("One of those isn't on the Mac mini any more. Pick again.");
  const items = want.map((id) => listed.find((x) => x.id === id));
  if (items.some((x) => !x)) fail("One of those isn't on the Mac mini any more. Pick again.");
  if (kind !== "any" && items.some((x) => x.kind !== kind)) fail("Pick only " + hjKindWord(kind, 2) + ", or choose Random for both.");
  if (pick === "random" && want.length) fail("Random picks for you: send no photos with it.");
  if (pick === "one" && want.length !== 1) fail("One: pick exactly one " + hjKindWord(kind, 1) + ".");
  if (pick === "rotate" && (want.length < 2 || want.length > HJ_ROTATE_MAX)) fail("Rotate between: tick 2 to " + HJ_ROTATE_MAX + " " + hjKindWord(kind, 2) + ".");
  const media = { kind, pick, ids: want };
  const mediaLabel = pick === "one" ? items[0].label : hjMediaWords(media);
  let captionY = HJ_Y_DEFAULT;
  if (has(b.captionY)) {
    captionY = typeof b.captionY === "string" && /^\d+$/.test(b.captionY.trim()) ? Number(b.captionY.trim()) : b.captionY;
    if (!Number.isInteger(captionY) || captionY < HJ_Y_MIN || captionY > HJ_Y_MAX) fail("Caption position: a whole number from " + HJ_Y_MIN + " to " + HJ_Y_MAX + " (% from the top).");
  }
  const font = has(b.font) ? b.font : "suggest";
  if (!HJ_FONTS.some((f) => f.key === font)) fail("Font: " + orList(HJ_FONTS.map((f) => f.label)) + ".");
  const color = has(b.color) ? b.color : "auto";
  if (!HJ_COLORS.some((c) => c.key === color)) fail("Colour: " + orList(HJ_COLORS.map((c) => c.label)) + ".");
  return { media, mediaLabel, captionY, font, color };
}
const orList = (a) => a.join(", ").replace(/, ([^,]*)$/, " or $1");
export const CAPTIONS = [{ key: "lyrics", label: "Lyrics" }, { key: "line", label: "One line" }, { key: "none", label: "None" }, { key: "mix", label: "Mix" }];
const labelOf = (list, k) => (list.find((x) => x.key === k) || { label: "" }).label;
const songTitle = (slug) => (SITE_SONGS.find((s) => s.slug === slug) || { title: slug }).title;
export const LANGS = [{ key: "en", label: "English" }, { key: "pt", label: "Português" }, { key: "es", label: "Español" }];
export const SECONDS = [15, 31];
/* The preset reject reasons of 25-26 Nov 2026. Since 2 Dec 2026 (Luke: "remove all the options for why we reject it
   we must only type why") they are never offered: a reject carries Luke's typed words and reason NOTE_REASON. The list
   is kept only so old decisions still read and count under their labels ("How it's learning", the Mac's learning). */
export const REASONS = [
  { key: "timing", label: "Wrong timing" },
  { key: "clip", label: "Weak clip" },
  { key: "dark", label: "Too dark" },
  { key: "text", label: "Text hard to read" },
  { key: "vibe", label: "Off-vibe" },
  { key: "repeat", label: "Repeat" },
  { key: "other", label: "Something else" }, // the old "type why" button (a note, then at most 200 characters)
];
export const NOTE_REASON = "note"; // a reject since 2 Dec 2026: the reason is in Luke's note
/* 2 Dec 2026: 200 -> 1000 characters (a typed reason says which moment and what's wrong); a reject needs NOTE_MIN */
export const NOTE_MAX = 1000;
export const NOTE_MIN = 5;
export const NOTE_NEEDED = "Say why you're rejecting it: which moment, what's wrong. A few words at least.";
/* 2 Dec 2026: who makes the edits on the Mac mini. "half" = they take turns, slot 0 Opus 5. The exact model id
   lives only on the Mac (its models.json), never here. */
export const MODELS = [{ key: "opus5", label: "Opus 5" }, { key: "fable5", label: "Fable 5" }, { key: "half", label: "Half and half" }, { key: "codex", label: "Codex" }];
const MODEL_KEYS = MODELS.map((m) => m.key);
export const DEFAULT_MODEL = "opus5";
const modelLabel = (k) => (MODELS.find((m) => m.key === k) || { label: "" }).label;

/* Luke's own words on a decision (a reject's reason, or an optional note on approve): one line, no control characters, at most NOTE_MAX characters. */
export function cleanNote(v) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
}
export const UNDO_MS = 10 * 60 * 1000;
/* A decision is "final" (the Mac learns from it) a minute after the undo window closes: an undo let in at 9:59
   still has its Drive moves (3 x 9 s at most) to make before the decision is gone. Undo refuses from 10:00 on. */
export const FINAL_MS = UNDO_MS + 60 * 1000;
export const LOW_STOCK = 30;
export const MAX_EDITS = 50;
export const FOLDERS = { songs: "0 Songs", movies: "0 Clips/Movies", review: "1 Review", approved: "2 Approved", used: "3 Used", rejected: "9 Rejected", machine: "8 Machine files" };
/* 27 Nov 2026 (Luke): 2 Approved/<song>/ holds ONLY the final videos, for the people who post them; an approved
   edit's preview and recipe go to 8 Machine files/approved/<song>/. Rejected edits keep all three in 9 Rejected/. */

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE_ID_RE = /^[A-Za-z0-9_-]{10,100}$/;

export class EditsError extends Error {
  /* code (2 Dec 2026, cancel): a word the Mac acts on, answered beside the error ("finished", "cancelled") */
  constructor(message, status = 400, code = "") { super(message); this.name = "EditsError"; this.status = status; if (code) this.code = code; }
}
const fail = (m, s, code) => { throw new EditsError(m, s, code); };

/* ---------- making edits ---------- */

/* About how long the cloud works: a few minutes to start (song, clips, models), then per edit. With the
   styles given, the edits are taken as shared evenly between them, and a dialogue scene counts as 31 s
   whatever length was picked. Worked in tenths of a minute, so no rounding error tips a ceiling. */
export function estimateMinutes(n, seconds, styles) {
  const list = Array.isArray(styles) && styles.length ? styles : [""];
  const tenths = list.reduce((sum, st) => sum + (isScene(st) || Number(seconds) === 31 ? 11 : 6), 0);
  return Math.ceil((30 * list.length + Math.max(0, Number(n) || 0) * tenths) / (10 * list.length));
}
/* On the Mac mini (2 Dec 2026): about 15 minutes an edit with two side by side, never under half an hour. */
export function macMinutes(n) { return Math.max(30, Math.ceil(Math.max(0, Number(n) || 0) * 15)); }

/* -> { job } or throws EditsError with a plain sentence. `songs` = the slugs that have timings.
   opts.workerStyles (3 Dec 2026): the edit styles the Mac mini said it can make (worker/beat.json `styles`).
   Two bodies (mac-worker/MAKE-OVERHAUL.md section 3): the new page sends mood, genre and editStyle; an old page (still
   cached) sends song, styles, tone and footage and is read as before, except that its tone must fit the song. */
function checkMaker(b, opts) {
  if (has(b.treatment) && b.editStyle !== "anime") fail("That treatment is for Anime Edits only.");
  if (b.editStyle === "anime" && (has(b.look) || has(b.vibe))) fail("Choose a cut rhythm for Anime Edits.");
  if (b.model !== "codex") return;
  if (opts.codex !== true) fail("Codex is offline. Wait for the Mac or choose another maker.");
  if (opts.forDirect && (b.editStyle==="dialogue" || b.look===MIX)) return;
  if (!["anime","flow","lyric","journal","badgirl","girlpower"].includes(b.editStyle) || b.look === MIX)
    fail("Codex needs Flow, Song only, Anime Edits or a Female power style. Choose a single supported look.");
}
export function validateJob(body, songs, opts = {}) {
  const b = body && typeof body === "object" ? body : {};
  checkMaker(b, opts);
  /* 6 Dec 2026: Girl Power (BR) has no song and no mood: its own short path */
  /* 11 Dec 2026: Herself Journal's own fields are refused anywhere else */
  if (b.editStyle !== "journal") { const f = HJ_FIELDS.find((k) => has(b[k])); if (f) fail((f === "captionY" ? "Caption position" : f === "media" ? "Photos or videos" : f === "font" ? "Font" : "Colour") + " is for Female power (English) on her photos and videos only."); }
  const ns = noSongStyle(b.editStyle);
  if (ns) return { job: noSongJob(b, ns, opts) };
  if (has(b.photo)) fail("A photo is for Female power (Brazil) only."); /* 7 Dec 2026 */
  const song = String(b.song || "").trim();
  if (!song) fail("Pick a song.");
  if (!songs.includes(song)) fail("That song has no timings yet, so it can't be made (it needs 0 Songs/" + song.slice(0, 40) + "/timings.json).");
  /* 3 Dec 2026: a song with no moods set can't be made (netlify/lib/moods.mjs) */
  if (song==="survivors" && (!opts.forDirect || !opts.workerStyles?.includes("survivors") ||
      !["flow","dialogue","anime","lyric"].includes(b.editStyle)))
    fail("Survivors needs its Movie or Anime score on the Mac mini.");
  const allowed = songMoods(song);
  if (!allowed.length) fail(songTitle(song) + " has no moods set yet.");
  if (has(b.mood) || has(b.genre) || has(b.editStyle) || has(b.vibe)) return { job: newJob(b, song, allowed, opts) };
  /* 3 Dec 2026: the style type (optional; the old page sends only styles) */
  let type = null;
  if (b.type != null && b.type !== "") {
    type = STYLE_TYPES.find((t) => t.key === b.type);
    if (!type) fail("Style type: " + STYLE_TYPES.filter((t) => t.ready).map((t) => t.label).join(", ") + ".");
    if (!type.ready) fail(type.label + " is coming soon: it can't be made yet.");
  }
  const raw = Array.isArray(b.styles) ? b.styles : typeof b.styles === "string" ? b.styles.split(",") : [];
  const styles = [...new Set(raw.map((s) => String(s).trim()))];
  if (!styles.length && type) styles.push(type.styles[0]);
  if (!styles.length) fail("Pick at least one style.");
  const bad = styles.filter((s) => !STYLE_KEYS.includes(s));
  if (bad.length) fail("Unknown style: " + bad.join(", ").slice(0, 80) + ".");
  /* Song only is asked for through the new page only (it needs a mood, a genre and the Mac's word) */
  if (styles.includes(LYRIC)) fail("Song only needs the new Make page: reload HQ.");
  if (styles.includes(BADGIRL)) fail("Female power (English) needs the new Make page: reload HQ.");
  if (styles.includes("anime-flow")) fail("Anime Edits needs the new Make page. Reload HQ.");
  if (styles.includes(FLOW)) fail("Flow edit needs the new Make page: reload HQ.");
  if (styles.includes(RETRO)) fail("Retro film needs the new Make page: reload HQ."); // 7 Dec 2026: it needs the Mac's word
  if (type && styles.some((s) => !type.styles.includes(s))) fail(styleLabel(styles.find((s) => !type.styles.includes(s))) + " isn't part of " + type.label + ".");
  const { n, lang, model } = common(b);
  let seconds = b.seconds == null || b.seconds === "" ? 15 : Number(b.seconds);
  if (!SECONDS.includes(seconds)) fail("Length: 15 or 31 seconds.");
  if (styles.every(isScene)) seconds = SCENE_SECONDS;
  let tone = b.tone == null ? "" : b.tone;
  if (typeof tone !== "string" || !TONES.some((t) => t.key === tone)) fail("Tone: Mix, Heartbreak or Sensual.");
  let footage = b.footage == null || b.footage === "" ? "all" : b.footage;
  if (typeof footage !== "string" || !FOOTAGE.some((f) => f.key === footage)) fail("Footage: Romance films, TV shows or Everything.");
  if (!styles.some(isScene)) tone = "";
  if (!styles.some((s) => FOOTAGE_STYLES.includes(s))) footage = "all";
  /* 3 Dec 2026: an old page's tone must fit the song too (Love You can't get heartbreak by any path). Mix ("") stays
     Mix: the job carries songMoods, so the Mac takes turns only within them. */
  if (tone && !allowed.includes(tone)) fail(moodRefusal(songTitle(song), song, tone));
  /* 7 Dec 2026: an old page's dialogue scenes follow Luke's rule too (Love You is Sexy only there) */
  if (tone && styles.every(isDialogueLook)) { const no = styleSongRefusal(song, "dialogue", tone); if (no) fail(no); }
  const job = { song, styles, n, lang, seconds, tone, footage };
  /* 1 Dec 2026 (Luke): Couple only, on unless Make turns it off: the scene is the film's couple talking */
  if (styles.some(isScene)) job.couple = coupleOf(b);
  /* 2 Dec 2026: Made by (the Mac mini reads it; kept in every mode) */
  job.model = model;
  if (type) job.type = type.key;
  return { job };
}
/* 7 Dec 2026 (Make rework): Movie edits' "Mix" look. One body {vibe, look: "mix", song, n, ...} becomes one job per edit
   style, the n edits shared out in turn between the looks that fit the vibe, the song and the Mac (a dialogue job keeps
   its looks in `styles`, so the Mac takes turns as it always has). Every job is checked before any is made: one bad
   one makes none. Any other body is one job, as before. -> { jobs: [job, ...] } */
export function validateJobs(body, songs, opts = {}) {
  const b = body && typeof body === "object" ? body : {};
  checkMaker(b, opts);
  if (b.look !== MIX) return { jobs: [validateJob(b, songs, opts).job] };
  if (!has(b.vibe)) fail("Mix is for Movie edits: pick a vibe.");
  if (!vibeOf(b.vibe)) fail("Vibe: " + orList(VIBES.map((v) => v.label)) + ".");
  const song = String(b.song || "").trim();
  if (!song) fail("Pick a song.");
  const n = Number(b.n);
  if (!Number.isInteger(n) || n < 1 || n > MAX_EDITS) fail("How many: a whole number from 1 to " + MAX_EDITS + ".");
  const looks = mixLooks(song, b.vibe, opts.workerStyles);
  if (!looks.length) fail("No look fits " + vibeOf(b.vibe).label + " with " + songTitle(song) + " right now.");
  const per = looks.map(() => 0);
  for (let i = 0; i < n; i++) per[i % looks.length]++;
  const byEs = [];
  looks.forEach((l, i) => {
    if (!per[i]) return;
    let g = byEs.find((x) => x.editStyle === l.editStyle);
    if (!g) byEs.push((g = { editStyle: l.editStyle, styles: [], n: 0 }));
    g.styles.push(l.style); g.n += per[i];
  });
  const { look, ...rest } = b;
  return { jobs: byEs.map((g) => validateJob({ ...rest, editStyle: g.editStyle, styles: g.styles, n: g.n }, songs, opts).job) };
}
/* the renderer looks of the Dialogue scene edit style (Subtitle card, Full screen, Retro film) */
const isDialogueLook = (st) => (EDIT_STYLES.find((x) => x.key === "dialogue") || { styles: [] }).styles.includes(st);
/* 7 Dec 2026: the moods a job may take turns within (stamped on it as songMoods): the edit style's narrower list (an old
   page's job of dialogue looks only counts as a dialogue scene) */
export function jobSongMoods(job) {
  const j = job || {};
  /* 7 Dec 2026 (Make rework): a vibe narrows it to the moods it may use (Drama: heartbreak and sensual only) */
  if (j.editStyle && j.vibe && vibeOf(j.vibe)) return vibeSongMoods(j.song, j.editStyle, j.vibe);
  if (j.editStyle) return songMoodsFor(j.song, j.editStyle);
  if (Array.isArray(j.styles) && j.styles.length && j.styles.every(isDialogueLook)) return songMoodsFor(j.song, "dialogue");
  return songMoods(j.song);
}
const coupleOf = (b) => !(b.couple === false || b.couple === "false");
/* How many, Language, Made by: the same for both bodies */
function common(b) {
  const n = Number(b.n);
  if (!Number.isInteger(n) || n < 1 || n > MAX_EDITS) fail("How many: a whole number from 1 to " + MAX_EDITS + ".");
  const lang = b.lang == null || b.lang === "" ? "en" : String(b.lang);
  if (!LANGS.some((l) => l.key === lang)) fail("Language: English, Português or Español.");
  const model = b.model == null || b.model === "" ? DEFAULT_MODEL : b.model;
  if (typeof model !== "string" || !MODEL_KEYS.includes(model)) fail("Made by: Opus 5, Fable 5 or Half and half.");
  return { n, lang, model };
}
/* The new page's body, checked in the order of MAKE-OVERHAUL.md section 3.2. The old fields are still stored, set to
   what an old worker reads safely: tone = the mood, footage romance -> "romance", drama -> "all". */
function newJob(b, song, allowed, opts) {
  /* 7 Dec 2026 (Make rework): a vibe sets the genre and the mood (they win over any sent); Drama's mood is "" (Mix) */
  let vibe = null;
  if (has(b.vibe)) {
    vibe = vibeOf(b.vibe);
    if (!vibe) fail("Vibe: " + orList(VIBES.map((v) => v.label)) + ".");
    if (!ES_GROUP[b.editStyle] || ES_GROUP[b.editStyle] !== "movie") fail("A vibe is for Movie edits only.");
  }
  const mood = vibe ? vibe.mood : b.mood;
  if (!(vibe && mood === "")) {
    if (typeof mood !== "string" || !MOODS.some((m) => m.key === mood)) fail("Mood: " + MOODS.map((m) => m.label).join(", ").replace(/, ([^,]*)$/, " or $1") + ".");
    /* 7 Dec 2026 (Luke's rule): the edit style's own word first (Dialogue scene + Love You is Sexy only) */
    if (typeof b.editStyle === "string") { const no = styleSongRefusal(song, b.editStyle, mood); if (no) fail(no); }
    if (!allowed.includes(mood)) fail(moodRefusal(songTitle(song), song, mood));
  } else if (typeof b.editStyle === "string" && EDIT_STYLES.some((x) => x.key === b.editStyle) && !vibeSongMoods(song, b.editStyle, vibe.key).length) {
    /* Drama takes turns between heartbreak and sensual: the song must have one of them (in this edit style) */
    fail(songTitle(song) + " doesn't fit " + vibe.label + ": it needs a heartbreak or sensual song.");
  }
  const genre = vibe ? vibe.genre : b.genre;
  if (typeof genre !== "string" || !GENRES.some((g) => g.key === genre)) fail("Genre: " + orList(GENRES.map((g) => g.label)) + ".");
  const es = EDIT_STYLES.find((x) => x.key === b.editStyle);
  if (!es) fail("Edit style: " + orList(EDIT_STYLES.map((x) => x.short)) + ".");
  if (!es.genres.includes(genre)) fail(es.short + " doesn't apply to " + labelOf(GENRES, genre) + ".");
  if (mood && !es.moods.includes(mood)) fail(es.short + " isn't made for a " + mood + " mood.");
  const can = Array.isArray(opts.workerStyles) ? opts.workerStyles : [];
  if (es.needsWorker && !can.includes(es.needsWorker)) fail(es.short + " isn't ready on the Mac mini yet.");
  const raw = Array.isArray(b.styles) ? b.styles : typeof b.styles === "string" ? b.styles.split(",") : [];
  const styles = [...new Set(raw.map((s) => String(s).trim()).filter(Boolean))];
  if (!styles.length) styles.push(es.styles[0]);
  const off = styles.find((s) => !es.styles.includes(s));
  if (off) fail(styleLabel(off) + " isn't part of " + es.short + ".");
  /* 7 Dec 2026: a look the Mac has to say it can make (Retro film: "retro" in its poll's styles) */
  const notYet = styles.map((s) => STYLES.find((x) => x.key === s)).find((x) => x && x.needsWorker && !can.includes(x.needsWorker));
  if (notYet) fail(notYet.label + " isn't ready on the Mac mini yet.");
  const { n, lang, model } = common(b);
  /* 11 Dec 2026: a style with its own language (Herself Journal: English) */
  if (es.lang && lang !== es.lang) fail(es.short + " is " + labelOf(LANGS, es.lang) + " only.");
  /* 5 Dec 2026: a style may set its own length (Bad girl 10 s) and Female power's footage is "stock"; couple only
     where the style has the option (a stock edit has no film couple) */
  const footage = genre === "romance" ? "romance" : genre === "femalepower" ? "stock" : "all";
  const job = { song, styles, n, lang, seconds: es.seconds || SCENE_SECONDS, tone: mood, footage };
  if (es.options.includes("couple")) job.couple = coupleOf(b);
  Object.assign(job, { model, mood, genre, editStyle: es.key });
  /* 8 Dec 2026: frame "tall" = the 9:16 full-screen flow edit (the Mac has to list "flowtall") */
  if (has(b.frame)) {
    if (b.frame !== "tall" || es.key !== "flow") fail("Only a Flow edit can be 9:16.");
    if (!opts.forDirect && !can.includes("flowtall")) fail("Flow edit 9:16: the Mac mini can't make it yet.");
    job.frame = "tall";
  }
  if (es.key === "anime") {
    if (!animeMode(b.treatment)) fail("Choose an Anime Edits rhythm.");
    if (b.treatment==="keepsake" && !can.includes("animekeepsake")) fail("Waiting for Keepsake on the Mac.");
    if (b.treatment==="sparks" && !can.includes("animesparks")) fail("Waiting for Sparks on the Mac.");
    if (learnedCut(b.treatment) && !can.includes("animelearned")) fail("Waiting for the new anime rhythms on the Mac.");
    if (!["touchme", "loveyou"].includes(song) && !Object.hasOwn(ANIME_FRAMES,song)) fail("Choose a song with an anime beat grid.");
    if (!(opts.animeSources > 0)) fail("Add footage to Films/ANIMATIONS/Anime on the Mac.");
    if (has(b.caption) || has(b.couple)) fail("Choose lyrics through the Anime Edits rhythm.");
    Object.assign(job, { frame: "tall", treatment: b.treatment, seconds: animeLength(song,b.treatment) });
  }
  if (vibe) job.vibe = vibe.key;
  /* 7 Dec 2026: Bad girl's captions (Luke's lines, slot i = edit i); any other style refuses them */
  const caps = cleanCaptions(b.captions, n, es.key === "journal" ? JOURNAL_MAX : CAPTION_MAX);
  if (caps && es.key !== "badgirl" && es.key !== "journal") fail("Captions are for Female power (English) and Female power (Brazil) only.");
  if (caps) job.captions = caps;
  /* 11 Dec 2026: Herself Journal's photo or video, caption height, font and colour */
  if (es.key === "journal") Object.assign(job, hjFieldsOf(b, opts));
  if (es.options.includes("caption")) {
    const caption = b.caption == null || b.caption === "" ? CAPTIONS[0].key : b.caption;
    if (typeof caption !== "string" || !CAPTIONS.some((c) => c.key === caption)) fail("Captions: " + CAPTIONS.map((c) => c.label).join(", ").replace(/, ([^,]*)$/, " or $1") + ".");
    job.caption = caption;
  }
  return job;
}

/* A style with no song (Girl Power (BR)): its genre, its language, the Mac's word, How many and Made by. The job keeps
   the fields an old worker reads, empty (song "", tone ""), so an old worker refuses it plainly instead of guessing. */
function noSongJob(b, es, opts) {
  const genre = b.genre == null || b.genre === "" ? es.genres[0] : b.genre;
  if (!es.genres.includes(genre)) fail(es.short + " doesn't apply to " + (labelOf(GENRES, genre) || "that genre") + ".");
  const can = Array.isArray(opts.workerStyles) ? opts.workerStyles : [];
  if (es.needsWorker && !can.includes(es.needsWorker)) fail(es.short + " isn't ready on the Mac mini yet.");
  const { n, model } = common(b);
  if (b.lang != null && b.lang !== "" && b.lang !== es.lang) fail(es.short + " is " + labelOf(LANGS, es.lang) + " only.");
  const job = { song: "", styles: [es.styles[0]], n, lang: es.lang, seconds: es.seconds, tone: "", footage: "all", model, mood: "", genre, editStyle: es.key };
  const caps = cleanCaptions(b.captions, n); /* 7 Dec 2026: Luke's lines, slot i = edit i */
  if (caps) job.captions = caps;
  if (es.key === "girlpower") Object.assign(job, gpPhotoOf(b, opts)); /* 7 Dec 2026: which base video (photo) */
  else if (has(b.photo)) fail("A photo is for Female power (Brazil) only.");
  return job;
}

export function newJobId(now = Date.now(), rand = Math.random) {
  return "j" + now.toString(36) + Math.floor(rand() * 36 ** 4).toString(36).padStart(4, "0");
}

/* opts.mac (EDITS_WORKER_MODE=mac, 2 Dec 2026): stamped for the Mac mini and queued; Cloud Run is never asked. */
export async function createJob(store, input, now, start, { mac = false, key = null } = {}) {
  if (input.route && (!mac || !JOB_ID_RE.test(key || ""))) fail("Invalid Mac request.",409);
  const job = {
    /* 3 Dec 2026: every job carries the song's moods (the Mac checks the mood against them) and its notes
       7 Dec 2026: for a dialogue scene, the edit style's narrower list (Love You: Sexy only) */
    ...input, id: key || newJobId(now), songMoods: jobSongMoods(input), notes: [], state: "waiting", done: 0, total: input.n, edits: [], error: "",
    minutes: input.route==="codex-direct-1" ? null : mac ? macMinutes(input.n) : estimateMinutes(input.n, input.seconds, input.styles), createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString(),
  };
  if (mac) job.for = "mac";
  if (key) {
    const saved=await mutate(store,"jobs/"+key+".json",null,cur=>{
      if (!cur) return {replace:job,value:null};
      if (cur.request!==job.request || cur.route!==job.route) fail("This request is already in use.",409);
      return {skip:true,value:cur};
    });
    if (saved) return saved;
  } else await store.setJSON("jobs/" + job.id + ".json", job);
  if (mac) {
    /* The job is saved: a queue that can't be written now never turns that into "Nothing was saved" (Luke would
       press Make again and get the edits twice). The sweep (worker start, then every 5 minutes) queues it. */
    try {
      await mutate(store, QUEUE, null, (d) => { const q = normQueue(d); if (!q.waiting.includes(job.id)) q.waiting.push(job.id); q.waiting.sort(); return { replace: q }; });
    } catch { job.queueLater = true; }
    return job;
  }
  if (start) {
    const r = await start(job).catch(() => ({ started: false, error: "Couldn't reach Google Cloud" }));
    if (r && r.started) job.state = "queued";
    else if (r && r.error) { job.state = "failed"; job.error = "The cloud worker didn't start: " + r.error; }
    job.updatedAt = new Date(now).toISOString();
    await store.setJSON("jobs/" + job.id + ".json", job);
  }
  return job;
}

/* o = { beat, now } (the Mac's last poll, read once per answer): a claimed or rendering Mac job whose worker
   hasn't polled for 10 minutes "stopped answering". Without o the stale rule isn't applied. */
export const STALE_MS = 10 * 60 * 1000;
export const OFFLINE_MS = 90 * 1000;
function stale(j, o) {
  if (!o || o.now == null || j.for !== "mac" || (j.state !== "claimed" && j.state !== "rendering")) return false;
  return !o.beat || !Number.isFinite(o.beat.at) || o.now - o.beat.at > STALE_MS;
}
/* a cancelled job the Mac still has to stop: is the Mac quiet (no poll for 10 minutes)? Without o, no. */
function macQuiet(o) {
  if (!o || o.now == null) return false;
  return !o.beat || !Number.isFinite(o.beat.at) || o.now - o.beat.at > STALE_MS;
}
export function jobWords(j, o) {
  if (!j) return "";
  /* 2 Dec 2026 (cancel, mac-worker/CANCEL.md §2) */
  if (j.state === "cancelled") {
    if (j.stopping) return macQuiet(o) ? "Cancelled · the Mac mini stops it when it is back" : "Cancelling… the Mac mini is stopping it";
    const n = Array.isArray(j.edits) ? j.edits.length : 0;
    return "Cancelled" + (n ? " · " + n + (n === 1 ? " edit" : " edits") + " already in Review" : "");
  }
  if (j.for === "mac") {
    if (stale(j, o)) return "Mac mini stopped answering";
    if (j.state === "waiting" && j.route === "codex-direct-1") return "Waiting for Codex and After Effects";
    if (j.state === "waiting") return "Waiting for the Mac mini";
    if (j.state === "claimed") return "Mac mini picked it up";
    if (j.state === "rendering") return "Mac mini working: " + (j.done || 0) + " of " + (j.total || j.n) + (j.note ? " · " + j.note : "");
  }
  if (j.state === "waiting") return "Waiting for the cloud worker";
  if (j.state === "queued") return "Queued";
  if (j.state === "rendering") return "Rendering " + (j.done || 0) + " of " + (j.total || j.n);
  if (j.state === "done") return "Done: " + (j.done || 0) + (j.done === 1 ? " edit" : " edits");
  if (j.state === "failed") return "Failed: " + ((filmWarn(j.error) ? "" : j.error) || "no reason given");
  return String(j.state || "");
}

/* What the job card says it asked for: "Dialogue scene · Heartbreak · Romance films". The defaults (Mix,
   Everything) aren't said; a job from before 26 Nov has neither. */
export function gpPhotoWords(id, label) {
  if (!id) return "";
  if (Array.isArray(id)) return (String(label || id.length + " photos").slice(0, 80) + " in turn"); /* 8 Dec 2026 */
  if (id === GP_PHOTO_MIX) return "Mix of photos";
  if (id === "base") return "Original photo";
  return String(label || id.replace(/^photo-/, "Photo ")).slice(0, 40);
}
export function jobLine(j) {
  if (!j) return "";
  /* 3 Dec 2026: a job from the new Make: "Sensual · Romance · Song only · Lyrics · Couple only · Opus 5" */
  const es = EDIT_STYLES.find((x) => x.key === j.editStyle);
  if (es) {
    /* 6 Dec 2026: a style with no song (Girl Power (BR)): "Girl Power (BR) · Português · Opus 5" */
    /* 7 Dec 2026 (Make rework): a job from a vibe says the vibe and its looks ("Drama · Subtitle card, Full screen") */
    const vb = vibeOf(j.vibe);
    const looks = movieReference(j.direction?.reference?.source)?.label || (j.styles || []).map((st) => (lookOfStyle(st, j.frame) || { label: styleLabel(st) }).label).join(", ");
    const bits = es.key === "anime" ? [es.short, animeModes[j.treatment] || "Music", animeFrame(j.treatment)] :
      es.noSong ? [es.short, labelOf(LANGS, j.lang)] : vb ? [vb.label, looks] : [labelOf(MOODS, j.mood), labelOf(GENRES, j.genre), es.key === "dialogue" ? (j.styles || []).map(styleLabel).join(", ") : es.short];
    /* 7 Dec 2026: Girl Power's photo ("Photo 2", "Original photo", "Mix of photos"); an old job says nothing */
    if (j.photo) bits.push(gpPhotoWords(j.photo, j.photoLabel));
    /* 11 Dec 2026: Herself Journal's media and font ("Random photos", "Photo: …", "Rotating 3 videos" · "Typewriter") */
    if (es.key === "journal" && j.media) bits.push(j.media.pick === "one" ? String(j.mediaLabel || hjMediaWords(j.media)).slice(0, 60) : hjMediaWords(j.media));
    if (es.key === "journal" && j.font && j.font !== "suggest") bits.push(hjFontLabel(j.font));
    const yours = Array.isArray(j.captions) ? j.captions.filter(Boolean).length : 0; /* 7 Dec 2026: "" slots are the Mac's */
    if (yours) bits.push(yours + (yours === 1 ? " line of yours" : " lines of yours"));
    if (es.options.includes("caption")) bits.push(labelOf(CAPTIONS, j.caption));
    if (es.options.includes("couple")) bits.push(j.couple === false ? "Any scene" : "Couple only");
    if (j.for === "mac" && modelLabel(j.model)) bits.push(modelLabel(j.model));
    return bits.filter((b, i) => b && bits.indexOf(b) === i).join(" · "); /* 7 Dec 2026: the genre and the style are both "Female power (English)": said once */
  }
  const bits = [typeLabel(j.type), (j.styles || []).map(styleLabel).join(", ")];
  const tone = TONES.find((t) => t.key && t.key === j.tone);
  if (tone) bits.push(tone.label);
  const foot = FOOTAGE.find((f) => f.key !== "all" && f.key === j.footage);
  if (foot) bits.push(foot.label);
  if (j.couple === false) bits.push("Any scene");
  if (j.for === "mac" && modelLabel(j.model)) bits.push(modelLabel(j.model)); /* 2 Dec 2026: the Mac job names its model */
  return bits.filter(Boolean).join(" · ");
}

/* The words go on when a job is listed or answered, never stored. 3 Dec 2026: + the job's notes from the Mac, red
   (a problem) first then yellow (a suggestion), newest first; an old worker's done-but-short job ("Made 6 of 10…" in
   its error) shows that error as a red note, worked out here and never stored. */
/* 7 Dec 2026 (Make rework): + its group, worked out from its edit style (never stored) */
export function jobView(j, o) {
  const { direction, request, ...visible } = j;
  const direct = j.route==="codex-direct-1";
  return { ...visible, ...(direct ? {reference:direction?.reference?.source,revision:!!direction?.previous} : {}),
    words: jobWords(j,o), line: jobLine(j), notes: notesView(j), group: groupOfJob(j), groupLabel: groupLabel(groupOfJob(j)) };
}
/* 5 Dec 2026 (style banks, netlify/lib/banks.mjs): a job made from a style carries presetId. The three answers that
   hand a job to the worker (poll's job, GET status's job, POST status's job) leave it out, so the Mac mini's contract
   is unchanged whatever its job reader does with a key it doesn't know. Luke's routes keep it. */
export function forWorker(job) {
  if (!job || typeof job !== "object") return job;
  /* by (5 Dec 2026): who pressed Make stays on HQ's side too */
  const { presetId, by, ...rest } = job;
  return rest;
}
export const NOTE_LEVELS = ["red", "yellow"];
export const NOTES_KEPT = 8;
function normNotes(list) {
  return (Array.isArray(list) ? list : []).filter((n) => n && typeof n === "object" && NOTE_LEVELS.includes(n.level) && typeof n.text === "string" && n.text)
    .map((n) => ({ level: n.level, text: cleanLine(n.text, 140), at: Number.isFinite(n.at) ? n.at : 0 })).filter((n) => n.text);
}
/* review (3 Dec 2026): the worker's error and its own red note are worded apart ("Made 6 of 10: why" vs "Made 6 of
   10: why." or "Made 6 of 10."), so the old error becomes a red note only when the Mac sent no red note at all (an old
   worker); and a failed job already says its error in its words ("Failed: Refused: …"), so a red note with the same
   words (a full stop either way) isn't said twice. */
const sameWords = (a, b) => String(a || "").trim().replace(/\.+$/, "") === String(b || "").trim().replace(/\.+$/, "");
/* 7 Dec 2026 (Luke: "in the jobs section it says no more romantic films tonight let's remove that error right now"):
   films repeat across a night (other scenes), so the Mac's old "no unused <genre> film left tonight" / "Add films: … is
   running out" notes are never shown, on old jobs too */
const FILM_WARN = /film left tonight|^Add films: .* is running out\.?$/i;
export const filmWarn = (t) => FILM_WARN.test(String(t || ""));
function notesView(j) {
  if (!j) return [];
  let out = normNotes(j.notes).filter((n) => !filmWarn(n.text));
  const err = typeof j.error === "string" && !filmWarn(j.error) ? j.error : "";
  if (j.state === "done" && /^Made /.test(err) && !out.some((n) => n.level === "red")) {
    out.push({ level: "red", text: cleanLine(err, 140), at: Date.parse(j.updatedAt || "") || 0 });
  }
  if (j.state === "failed" && err) out = out.filter((n) => !(n.level === "red" && (sameWords(n.text, err) || sameWords(n.text, cleanLine(err, 140)))));
  return out.map((n, i) => [n, i]).sort((a, b) => NOTE_LEVELS.indexOf(a[0].level) - NOTE_LEVELS.indexOf(b[0].level) || b[0].at - a[0].at || b[1] - a[1]).map((x) => x[0]);
}
/* status `notes` (at most 5 a call): red|yellow, one clean line of at most 140 characters, anything else dropped */
function cleanNotes(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 5).filter((n) => n && typeof n === "object" && NOTE_LEVELS.includes(n.level))
    .map((n) => ({ level: n.level, text: cleanLine(n.text, 140) })).filter((n) => n.text);
}

/* The newest jobs first (ids carry the time, so the keys sort by it). */
/* 11 Dec 2026: a job Luke cleared is left out; the list still fills up to `limit` from older ones (read a page at a
   time, at most CLEAR_SCAN records in all, so a long run of cleared jobs never makes the overview slow) */
export const CLEAR_SCAN = 100;
export async function listJobs(store, limit = 20, o) {
  const keys = ((await store.list({ prefix: "jobs/" })).blobs || []).map((b) => b.key).sort().reverse().slice(0, Math.max(limit, CLEAR_SCAN));
  const out = [];
  for (let at = 0; at < keys.length && out.length < limit; at += limit) {
    const jobs = await Promise.all(keys.slice(at, at + limit).map((k) => store.get(k, { type: "json" }).catch(() => null)));
    for (const j of jobs) if (j && j.cleared !== true && out.length < limit) out.push(jobView(j, o));
  }
  return out;
}

/* ---------- the worker (bearer EDITS_WORKER_TOKEN) ---------- */

/* Constant time on equal-length digests, so neither the token nor its length leaks. */
export function workerOk(header, token) {
  if (!token) return false;
  const given = String(header || "").replace(/^Bearer\s+/i, "");
  if (!given || given.length > 512) return false;
  const h = (s) => createHash("sha256").update(String(s)).digest("hex");
  return sameString(h(given), h(token));
}

/* 26 Nov 2026: + tone, film (the renderer's film slug, e.g. "the-notebook-2004-1") and scene for dialogue
   scenes. A dialogue recipe's land_line (a lyric) and dialogue (the film's lines) are never kept here. */
/* 2 Dec 2026: + model (opus5|fable5: one edit = one model), ref (the one reference edit's TikTok id), job. Never the exact model id. */
/* 3 Dec 2026 (Make overhaul): + genre and caption (Song only's Lyrics | One line | None; never the words themselves) */
const RECIPE_KEYS = ["id", "song", "style", "variant", "layout", "grade", "lang", "seconds", "created", "opener_text", "accent_word", "tone", "film", "scene",
  "land", "S", "U", "duration", "model", "ref", "job", "variation", "genre", "caption", "look", "post", "trans", "caption_by", "photo", "photo_label", "frame", "treatment", "font", "color", "captionY", "rows", "size"];  // 11 Dec 2026: + font, color, captionY (Herself Journal; media below)  // 7 Dec 2026: + photo, photo_label (which Girl Power base video: "base" / "photo-2", "Original" / "Photo 2")  // 7 Dec 2026: + caption_by (Female power (English) / Girl Power: "luke" = Luke's line, "mac" = the Mac's)  // 7 Dec 2026: + trans (a flow edit's transition: echo | none; trans_at below)  // 6 Dec 2026: + post (a Girl Power post's caption)  // 6 Dec 2026: + look (a flow edit's centre | kinetic | trailer)  // land = where in the song the song part lands (seconds): never the lyric itself
/* 27 Nov 2026: what a decision log line keeps about the edit, so the machine can learn from it (no file paths) */
const num = (v) => (typeof v === "number" && isFinite(v) ? Math.round(v * 1000) / 1000 : null);
function learnFields(recipe) {
  const r = recipe || {};
  return {
    film: String(r.film || "").slice(0, 80), scene: String(r.scene || (Array.isArray(r.clips) && r.clips[0]) || "").slice(0, 80),
    tone: String(r.tone || "").slice(0, 20), caption: String((r.hook && r.hook.text) || "").slice(0, r.style === HJ ? JOURNAL_MAX : 160),
    land: num(r.land), S: num(r.S), U: num(r.U), duration: num(r.duration),
    ...(animeMode(r.treatment) ? {treatment:r.treatment} : {}),
    ...(["LY1","SQ","DL","LY3","ML","NT","DM"].includes(r.variation) ? {variation:r.variation} : {}),
    ...(r.trans ? { trans: String(r.trans).slice(0, 20) } : {}),  // 7 Dec 2026: flow edits with the Smooth Echo or not
    ...(r.caption_by === "luke" || r.caption_by === "mac" ? { caption_by: r.caption_by } : {}),
    ...(typeof r.photo === "string" && GP_PHOTO_RE.test(r.photo) ? { photo: r.photo } : {}),
    ...(r.style === HJ ? { media: r.media && typeof r.media.id === "string" ? r.media.id.slice(0, 44) : "", font: String(r.font || "").slice(0, 20), color: String(r.color || "").slice(0, 20), captionY: num(r.captionY) } : {}),  // 11 Dec 2026: Herself Journal: which picture, font, colour and height  // 7 Dec 2026: which Girl Power photo it was made on  // 7 Dec 2026 (Make rework): whose line it was, so approvals can be learned per writer
  };
}
export function cleanRecipe(r) {
  if (!r || typeof r !== "object") return {};
  const out = {};
  for (const k of RECIPE_KEYS) if (r[k] != null && (typeof r[k] === "string" || typeof r[k] === "number")) out[k] = typeof r[k] === "string" ? r[k].slice(0, k === "post" ? (r.style === HJ ? 600 : 300) : 120) : r[k];
  /* 11 Dec 2026: a Herself Journal line may be up to 420 characters */
  if (r.hook && typeof r.hook === "object") out.hook = { id: String(r.hook.id || "").slice(0, 40), text: String(r.hook.text || "").slice(0, r.style === HJ ? JOURNAL_MAX : 160) };
  if (Array.isArray(r.clips)) out.clips = r.clips.slice(0, 30).map((c) => String(c).slice(0, 80));
  // 7 Dec 2026: the beats a flow edit's Smooth Echo transitions sit on, so approvals can be learned per transition
  if (Array.isArray(r.trans_at)) out.trans_at = r.trans_at.slice(0, 8).map(num).filter((x) => x != null);
  /* 11 Dec 2026: Herself Journal's photo or video {id, kind, label} */
  if (r.media && typeof r.media === "object" && typeof r.media.id === "string" && HJ_ID_RE.test(r.media.id)) {
    out.media = { id: r.media.id, kind: r.media.kind === "video" ? "video" : "photo", label: cleanLine(r.media.label, 40) };
  }
  return out;
}

const has = (v) => v !== undefined && v !== null && v !== "";
const FINISHED = "That job is finished and can't be reopened.";
const CANCELLED = "That job was cancelled.";
/* 2 Dec 2026 (cancel): "cancelled" is final too, like done and failed */
const finished = (j) => !!j && (j.state === "done" || j.state === "failed" || j.state === "cancelled");
const cancelled = (j) => !!j && j.state === "cancelled";
export async function workerUpdate(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const at = new Date(now).toISOString();
  const saved = [];
  /* 2 Dec 2026: the job is checked FIRST, so a report that would reopen a finished job saves nothing (409) */
  const key = b.job ? "jobs/" + b.job + ".json" : "";
  const reopens = has(b.state) || has(b.done) || has(b.error);
  /* a cancelled job takes only edits (already in Review) and the Mac's ack {job, stopped:true}: a state, a count,
     an error or a note is refused (409 code "cancelled"), before anything is saved */
  /* 3 Dec 2026: notes [{level, text}] from the Mac: allowed while rendering, with the finishing call and after it
     (like late edits); a cancelled job refuses them like everything else */
  const notes = cleanNotes(b.notes);
  const reports = reopens || has(b.note) || notes.length > 0;
  const stopped = b.stopped === true;
  if (b.job) {
    if (!/^j[a-z0-9]{6,20}$/.test(String(b.job))) fail("Unknown job.", 404);
    const before = await store.get(key, { type: "json" });
    if (!before) fail("Unknown job.", 404);
    if (cancelled(before) && reports) fail(CANCELLED, 409, "cancelled");
    if (finished(before) && reopens) fail(FINISHED, 409);
    if (before.route && (!before.worker || before.worker!==b.worker || before.route!==b.route)) fail("This update does not match the assigned Mac.",409);
    if (before.route && stopped && (reports || (b.edits?.length && !cancelled(before)))) fail("Send a separate stop acknowledgement.",409);
    if (before.route && !stopped && !cancelled(before) && !finished(before) && (!["claimed","rendering"].includes(before.state) ||
        (has(b.state) && !["rendering","done","failed"].includes(b.state)))) fail("Unexpected edit state.",409);
    if (before.route==="codex-direct-1" && (!stopped || b.edits?.length)) {
      const proposed=Array.isArray(b.edits) ? b.edits : [];
      if (proposed.some(e=>!NAME_RE.test(e?.name||"") || !FILE_ID_RE.test(e?.file||"") || !FILE_ID_RE.test(e?.preview||"") ||
        e?.recipe?.variant!=="ae-codex-direct" || e.recipe.model!=="codex" || e.recipe.job!==before.id ||
        (groupOfJob(before)==="movie" && e.recipe.frame!=="tall") || !before.styles.includes(e.recipe.style) || e.recipe.song!==before.song || e.recipe.id!==e.name))
        fail("Codex needs a verified preview for this edit.",409,"review-conflict");
      const total=new Set([...(before.edits||[]),...proposed.map(e=>e.name)]).size;
      if (total>before.n || (has(b.done) && (!Number.isInteger(b.done) || b.done<before.done || b.done>total)) || (b.state==="done" && (total!==before.n || (b.done??before.done)!==before.n)))
        fail("Review copies are incomplete.",409,"review-conflict");
    }
    /* an ack for a job that isn't cancelled: ignored, nothing written */
    if (stopped && !cancelled(before)) return { ok: true, saved: 0, ignored: true, job: jobView(forWorker(before)) };
  } else if (stopped) fail("Which job?");
  for (const e of (Array.isArray(b.edits) ? b.edits : []).slice(0, 60)) {
    if (!e || !NAME_RE.test(String(e.name || "")) || !FILE_ID_RE.test(String(e.file || ""))) continue;
    const rec = { name: e.name, file: e.file, preview: FILE_ID_RE.test(String(e.preview || "")) ? e.preview : "", job: String(b.job || "").slice(0, 40), recipe: cleanRecipe(e.recipe), at };
    const poster = cleanPoster(e.poster);
    if (poster) rec.poster = poster;
    // A replay after a lost reply must never replace a different cut or silently
    // change the file behind a previous decision. Keep the first receipt's date.
    await mutate(store,"edit/" + e.name + ".json",null,prior=>{
      if(!prior)return {replace:rec};
      if(prior.job!==rec.job || prior.file!==rec.file ||
         (prior.preview && prior.preview!==rec.preview) ||
         ((prior.recipe?.variant==="ae-codex-direct" || rec.recipe.variant==="ae-codex-direct") &&
          (prior.preview!==rec.preview || JSON.stringify(cleanRecipe(prior.recipe))!==JSON.stringify(rec.recipe))))
        fail("A different review copy already uses this name. Reconcile both copies on the Mac.",409,"review-conflict");
      if(prior.recipe?.variant==="ae-codex-direct")return {skip:true};
      return {replace:{...rec,at:prior.at || rec.at}};
    });
    saved.push(e.name);
  }
  if (b.stock && typeof b.stock === "object") await store.setJSON("stock.json", { at, ...cleanStock(b.stock) });
  let job = null;
  if (b.job) {
    let wasOpen = false, acked = false;
    job = await mutate(store, key, null, (j) => {
      acked = false;
      if (!j) return { skip: true, value: null };
      if (cancelled(j)) {
        if (reports) fail(CANCELLED, 409, "cancelled");
        /* the ack: the Mac has stopped. Again, or edits alone: only the edits are added */
        acked = stopped && j.stopping === true;
        if (!acked && !saved.length) return { skip: true, value: j };
        if (acked) { j.stopping = false; j.stoppedAt = at; }
        j.edits = [...new Set([...(j.edits || []), ...saved])].slice(-MAX_EDITS);
        j.beatAt = at;
        j.updatedAt = at;
        return { value: j };
      }
      if (finished(j) && reopens) fail(FINISHED, 409);
      if (j.route==="codex-direct-1") {
        const registered=new Set([...(j.edits||[]),...saved]).size;
        if (registered>j.n || (has(b.done) && (b.done<j.done || b.done>registered)) ||
           (b.state==="done" && (registered!==j.n || (b.done??j.done)!==j.n))) fail("Review copies are incomplete.",409,"review-conflict");
      }
      wasOpen = !finished(j);
      /* "claimed" is the poll's alone: sent here it is ignored. The first "rendering" moves claimed on. */
      if (["rendering", "done", "failed", "queued"].includes(b.state)) j.state = b.state;
      if (Number.isInteger(b.done) && b.done >= 0) j.done = Math.min(b.done, j.total || MAX_EDITS);
      if (b.error) j.error = String(b.error).slice(0, 200);
      if (has(b.note)) j.note = cleanLine(b.note);
      if (notes.length) {
        const kept = normNotes(j.notes);
        for (const n of notes) if (!kept.some((k) => k.level === n.level && k.text === n.text)) kept.push({ ...n, at: now });
        j.notes = kept.slice(-NOTES_KEPT);
      }
      j.edits = [...new Set([...(j.edits || []), ...saved])].slice(-MAX_EDITS);
      j.beatAt = at;
      j.updatedAt = at;
      return { value: j };
    });
    /* a Mac job that has just finished leaves the queue's "held" */
    if (job && (acked || (wasOpen && finished(job))) && job.for === "mac") {
      await mutate(store, QUEUE, null, (d) => { const q = normQueue(d); unheld(q, job.id); q.waiting = q.waiting.filter((x) => x !== job.id); return { replace: q }; });
    }
  }
  return { ok: true, saved: saved.length, job: job ? jobView(forWorker(job)) : null };
}

function cleanStock(s) {
  const out = { songs: {}, filmsWaiting: null, moments: null, vibes: null };
  for (const k of ["filmsWaiting", "moments", "vibes"]) if (Number.isFinite(Number(s[k])) && s[k] !== null) out[k] = Math.max(0, Math.round(Number(s[k])));
  for (const [slug, per] of Object.entries(s.songs || {}).slice(0, 40)) {
    if (!SLUG_RE.test(slug) || !per || typeof per !== "object") continue;
    out.songs[slug] = {};
    for (const [style, n] of Object.entries(per).slice(0, 10)) if (/^[a-z-]{2,20}$/.test(style) && Number.isFinite(Number(n))) out.songs[slug][style] = Math.max(0, Math.round(Number(n)));
  }
  return out;
}

/* Starts one run of the Cloud Run job with the job id as its argument (Phase 3). The same service
   account needs "Cloud Run Invoker" on the job. Not set up -> { started: false } (the job waits). */
export function cloudStarter(env, rawKey, fetchImpl = fetch) {
  const project = env("EDITS_GCP_PROJECT"), region = env("EDITS_REGION"), name = env("EDITS_JOB_NAME");
  if (!project || !region || !name) return null;
  return async (job) => {
    const { token } = await accessToken(rawKey, RUN_SCOPE, fetchImpl);
    const url = "https://run.googleapis.com/v2/projects/" + encodeURIComponent(project) + "/locations/" + encodeURIComponent(region) + "/jobs/" + encodeURIComponent(name) + ":run";
    const res = await fetchImpl(url, {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ overrides: { containerOverrides: [{ args: ["work", "render", job.id] }] } }),
    });
    if (res.ok) return { started: true };
    return { started: false, error: res.status === 403 ? "the service account needs Cloud Run Invoker on the job" : res.status === 404 ? "the job " + name + " isn't in " + region : "HTTP " + res.status };
  };
}

/* ---------- the Mac mini (2 Dec 2026, Plan 1 "Doorbell") ---------- */

export const QUEUE = "worker/queue.json", BEAT = "worker/beat.json", SIGNAL = "worker/signal.json", WAKE = "worker/wake.json";
export const POLL_MS = 30000;
export const POLL_MAX = 320 * 1024; /* 11 Dec 2026: the largest poll body (Herself Journal's hjMedia: 60 small thumbs) */
const JOB_ID_RE = /^j[a-z0-9]{6,20}$/;
const WORKER_RE = /^[a-z0-9-]{1,40}$/;
/* owners = { <held id>: <worker> }: who reserved it. The reservation is made in the queue's own write-if-unchanged,
   so one worker never holds two unfinished jobs (contract §4 step 5), even when its polls overlap. */
function normQueue(d) {
  const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && JOB_ID_RE.test(x)))] : []);
  const held = ids(d && d.held), raw = d && d.owners && typeof d.owners === "object" && !Array.isArray(d.owners) ? d.owners : {};
  const owners = {};
  for (const id of held) if (typeof raw[id] === "string" && WORKER_RE.test(raw[id])) owners[id] = raw[id];
  return { waiting: ids(d && d.waiting).sort().filter((id) => !held.includes(id)), held, owners };
}
const unheld = (x, id) => { x.held = x.held.filter((h) => h !== id); delete x.owners[id]; };
/* One plain line: no control characters, no paths, at most 120 characters. */
export function cleanLine(v, max = 120) {
  /* a path with spaces in its folder names ("/Users/x/Claude Works/Edit Machine/a.aep") goes whole: from where it
     starts to its last "/" and the name after it; then any other path-like word */
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/(^|\s)(?:~|\.{1,2})?\/[^\n]*\/\S*/g, "$1…").replace(/(^|\s)(?:~|\.{1,2})?\/\S*/g, "$1…").replace(/\s+/g, " ").trim().slice(0, max);
}
export const macMode = (env) => env("EDITS_WORKER_MODE") === "mac";

/* The heartbeat as kept: the poll's known fields, cleaned, plus the server's own time. */
function cleanBeat(b, worker, now) {
  const int = (v, lo, hi) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : null);
  const day = typeof b.claudeLoginExpires === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.claudeLoginExpires) ? b.claudeLoginExpires : null;
  return {
    capacity: b.capacity && Number.isFinite(b.capacity.at) && b.capacity.at <= now && now-b.capacity.at < 3600000 ?
      Object.fromEntries(["romance","drama","badass","stock","at"].map(k => [k,int(b.capacity[k],0,k==="at" ? now : 10000)])) : null,
    diskGiB: int(b.diskGiB, 0, 100000), reserveGiB: int(b.reserveGiB, 0, 100000),
    ...(b.codex === true ? {codex:true} : {}),
    ...(b.directOnly===1 ? {directOnly:1} : {}),
    ...(b.direct===1 && b.codex===true && b.ae===true ? {direct:1} : {}),
    ...(b.female===1 && b.codex===true ? {female:1} : {}),
    name: worker, at: now, v: int(b.v, 0, 999), free: b.free === true,
    job: typeof b.job === "string" && JOB_ID_RE.test(b.job) ? b.job : "", done: int(b.done, 0, MAX_EDITS) || 0, total: int(b.total, 0, MAX_EDITS) || 0,
    note: cleanLine(b.note), ae: b.ae === true, stream: b.stream === true, lanes: int(b.lanes, 1, 3),
    claudeLoginExpires: day, claudeLoginDays: int(b.claudeLoginDays, -9999, 9999),
    /* 3 Dec 2026 (Make overhaul): the edit styles it can make, and films per genre (all, and not used yet tonight) */
    styles: Array.isArray(b.styles) ? [...new Set(b.styles.filter((x) => typeof x === "string" && /^[a-z]{1,20}$/.test(x)))].slice(0, 16) : [],
    library: cleanLibrary(b.library),
    gpPhotos: cleanGpPhotos(b.gpPhotos), /* 7 Dec 2026: Girl Power's photos, for Make's picker */
    hjMedia: cleanHjMedia(b.hjMedia), /* 11 Dec 2026: Herself Journal's photos and videos, for Make's picker */
  };
}
function cleanLibrary(l) {
  const out = {};
  if (!l || typeof l !== "object" || Array.isArray(l)) return out;
  const n = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(999, Math.max(0, Math.round(Number(v)))) : null);
  for (const [k, v] of Object.entries(l).slice(0, 10)) {
    if (!/^[a-z]{1,20}$/.test(k) || !v || typeof v !== "object" || Array.isArray(v)) continue;
    const films = n(v.films), free = n(v.freeTonight);
    if (films == null && free == null) continue;
    out[k] = { films: films ?? 0, freeTonight: free ?? 0 };
  }
  return out;
}

// Even an online Mac can lack the requested editor, renderer or anime sources.
function incompatibleWorker(j, beat) {
  if (j && beat.directOnly===1 && !j.route) return true;
  if (j?.route==="codex-direct-1") {
    if (j.song==="survivors" && !beat.styles?.includes("survivors")) return true;
    const guide=movieReference(j.direction?.reference?.source);
    if (guide && (!beat.styles?.includes("movieguide") || !beat.styles?.includes(guide.needsWorker))) return true;
  }
  if (j?.route==="codex-direct-1" && (beat.direct!==1 || !beat.ae || j.model!=="codex" || !j.direction?.reference || !["movie","anime"].includes(groupOfJob(j)))) return true;
  if (j?.route==="female-power-1" && (beat.female!==1 || j.model!=="codex" || !["badgirl","journal","girlpower"].includes(j.editStyle))) return true;
  if (j?.route && !["codex-direct-1","female-power-1"].includes(j.route)) return true;
  return (j?.model === "codex" && !beat.codex) ||
    (j?.editStyle === "anime" && (!beat.styles.includes("anime") || (j.treatment==="sparks" && !beat.styles.includes("animesparks")) || (j.treatment==="keepsake" && !beat.styles.includes("animekeepsake")) || (learnedCut(j.treatment) && !beat.styles.includes("animelearned")) || !beat.ae || !beat.library.anime?.films));
}

/* POST /api/edits/poll: heartbeat, sweep, own unfinished job back first, else claim the oldest waiting Mac job. */
export async function poll(store, body, now, { mode = "cloud" } = {}) {
  const b = body && typeof body === "object" ? body : {};
  const worker = typeof b.worker === "string" ? b.worker : "";
  if (!WORKER_RE.test(worker)) fail("Which worker?");
  const iso = new Date(now).toISOString();
  const beat = cleanBeat(b, worker, now);
  await keepHjThumbs(store, beat).catch(() => {});
  const gpPreviews = await keepGpPreviews(store, beat).catch(() => ({})); /* 8 Dec 2026: Make's sharper photo previews */
  await store.setJSON(BEAT, beat);
  if (b.sweep === true) await sweepQueue(store);
  let job = null, resume = false;
  /* 1. its own unfinished job comes back (even when it says it isn't free); finished or missing ones leave held.
     A job that can't be READ is never taken for missing: the poll fails (503) and the next one tries again. */
  const q = normQueue(await readOrFail(store, QUEUE));
  const gone = [], cancel = [], cancelRoutes = {};
  function tellStop(j) {
    if(j.worker!==worker) return;
    cancel.push(j.id);
    if(j.route) cancelRoutes[j.id]=j.route;
  }
  /* the Mac says it is free and holds no job: whatever it was told to stop has stopped */
  const idle = b.free === true && !b.job;
  for (const id of q.held) {
    const j = await readOrFail(store, "jobs/" + id + ".json");
    /* 2 Dec 2026 (cancel): a cancelled job the Mac still has to stop stays held; its own worker is told.
       Escape hatch (mac-worker/CANCEL.md §4): an older worker never acks (it meets the 409 and goes quiet), so once
       the cancel is STOP_GRACE_MS old, an idle poll from that worker counts as its ack and the queue moves again. */
    if (stopping(j) && j.worker === worker && idle && now - Date.parse(j.cancelledAt || "") >= STOP_GRACE_MS) {
      const done = await mutate(store, "jobs/" + id + ".json", null, (x) => {
        if (!stopping(x) || x.worker !== worker) return { skip: true, value: null };
        Object.assign(x, { stopping: false, stoppedAt: iso, stoppedBy: "idle poll", updatedAt: iso });
        return { value: x };
      });
      if (done) { gone.push(id); continue; }
    }
    if (stopping(j)) { tellStop(j); continue; }
    if (!j || finished(j)) { gone.push(id); continue; }
    if (!job && j.worker === worker && (j.state === "claimed" || j.state === "rendering")) { job = j; resume = true; }
  }
  if (gone.length) await mutate(store, QUEUE, null, (d) => { const x = normQueue(d); for (const id of gone) unheld(x, id); return { replace: x }; });
  /* 2. claim. The queue is the lock: one write-if-unchanged moves the oldest waiting id to held under this worker's
     name, and refuses while this worker already holds one (then that one is answered). The job's own
     write-if-unchanged then claims it; a job that turns out not to be claimable leaves held again. */
  /* no claim while a cancel is unanswered: the Mac stops and acks first */
  const unavailable = new Set();
  // Five collisions are enough to yield a busy lock. Five unavailable jobs, however, must
  // never permanently hide an eligible edit. Skip them without briefly reserving each one.
  if (!job && !cancel.length && b.free === true && q.waiting.length>=5) {
    for(let i=0;i<q.waiting.length;i+=10) {
      const keys=q.waiting.slice(i,i+10);
      const pending=await Promise.all(keys.map(id=>readOrFail(store,"jobs/"+id+".json")));
      let ready=false;
      pending.forEach((j,index)=>{
        if(j?.state==="waiting" && incompatibleWorker(j,beat)) unavailable.add(keys[index]);
        else ready=true;
      });
      if(ready) break;
    }
  }
  for (let tries = 0; !job && !cancel.length && b.free === true && tries < 5; tries++) {
    const id = await mutate(store, QUEUE, null, (d) => {
      const x = normQueue(d);
      const mine = x.held.find((h) => x.owners[h] === worker);
      if (mine) return { skip: true, value: mine };
      const next = x.waiting.find(id=>!unavailable.has(id));
      if (!next) return { skip: true, value: null };
      x.waiting = x.waiting.filter((w) => w !== next);
      x.held.push(next);
      x.owners[next] = worker;
      return { replace: x, value: next };
    });
    if (!id) break;
    let mine = null;
    let incompatible = false;
    const won = await mutate(store, "jobs/" + id + ".json", null, (j) => {
      if (incompatibleWorker(j, beat) && j.state === "waiting") { incompatible = true; return {skip:true,value:null}; }
      if (j && j.worker === worker && (j.state === "claimed" || j.state === "rendering")) { mine = j; return { skip: true, value: null }; }
      if (!j || j.state !== "waiting" || j.for !== "mac") return { skip: true, value: null };
      Object.assign(j, { state: "claimed", worker, claimedAt: iso, beatAt: iso, attempts: (Number.isInteger(j.attempts) ? j.attempts : 0) + 1, updatedAt: iso });
      return { value: j };
    });
    if (incompatible) {
      await mutate(store, QUEUE, null, (d) => {
        const x = normQueue(d);
        if (x.owners[id] !== worker) return {skip:true};
        unheld(x,id);
        if (!x.waiting.includes(id)) x.waiting.push(id);
        return {replace:x};
      });
      unavailable.add(id);
      if (q.waiting.some(key=>!unavailable.has(key))) continue;
      break;
    }
    if (won) { job = won; break; }
    if (mine) { job = mine; resume = true; break; } /* the same worker won it a moment ago in another call */
    /* not claimable: missing, finished, not for the Mac, or (an old queue) someone else's: held says who has it */
    const j = await readOrFail(store, "jobs/" + id + ".json");
    const keep = stopping(j) || (j && !finished(j) && WORKER_RE.test(String(j.worker || "")) && (j.state === "claimed" || j.state === "rendering"));
    await mutate(store, QUEUE, null, (d) => {
      const x = normQueue(d);
      x.waiting = x.waiting.filter((w) => w !== id);
      if (keep) {
        if (!x.held.includes(id)) x.held.push(id);
        x.owners[id] = j.worker;
      } else unheld(x, id);
      return { replace: x };
    });
    /* cancelled while this poll was claiming: never dropped from held (the Mac must still hear it) */
    if (stopping(j)) { tellStop(j); break; }
  }
  const sig = await store.get(SIGNAL, { type: "json" }).catch(() => null);
  return { ok: true, mode, job: incompatibleWorker(job, beat) ? null : forWorker(job), resume, cancel, ...(Object.keys(cancelRoutes).length ? {cancelRoutes} : {}), lastDecisionAt: sig && Number.isFinite(sig.lastDecisionAt) ? sig.lastDecisionAt : null, pollMs: POLL_MS, now, gpPreviews };
}
/* 8 Dec 2026: which photos HQ holds a preview for, as the Mac lists them now: each photo whose sig matches the index
   (worker/gp-previews.json {id: sig}) gets big = that sig (the page's cue to read GET gp-previews). One small read,
   only when the Mac sends sigs; a read that fails says "none" (the Mac sends them again). -> {id: sig} for the answer. */
/* 11 Dec 2026: Herself Journal's media (hjMedia) share the same previews, index and endpoint */
const previewList = (beat) => [...(beat && Array.isArray(beat.gpPhotos) ? beat.gpPhotos : []), ...(beat && Array.isArray(beat.hjMedia) ? beat.hjMedia : [])];
const previewId = (id) => typeof id === "string" && (GP_PHOTO_RE.test(id) || HJ_ID_RE.test(id));
/* 11 Dec 2026: a Herself Journal row sent without its thumb keeps the one HQ had for it, while it is the same file (same
   sig, or neither has one) */
export async function keepHjThumbs(store, beat) {
  if (!beat.hjMedia.some((p) => !p.thumb)) return;
  const prev = await store.get(BEAT, { type: "json" }).catch(() => null);
  const old = prev && Array.isArray(prev.hjMedia) ? prev.hjMedia : [];
  for (const p of beat.hjMedia) {
    if (p.thumb) continue;
    const o = old.find((x) => x && x.id === p.id && (x.sig || "") === (p.sig || "") && typeof x.thumb === "string" && x.thumb);
    if (o) p.thumb = o.thumb;
  }
}
async function keepGpPreviews(store, beat) {
  const list = previewList(beat);
  if (!list.some((p) => p.sig)) return {};
  const idx = (await store.get(GP_PREVIEWS, { type: "json" }).catch(() => null)) || {};
  const out = {};
  for (const p of list) if (p.sig && idx[p.id] === p.sig) { p.big = p.sig; out[p.id] = p.sig; }
  return out;
}
const gpPreviewKey = (id) => "worker/gp-preview/" + id + ".json";
/* POST /api/edits/gp-preview (the worker's key) {id, sig, preview}: one photo's ~360x640 JPEG for Make's big preview,
   sent apart from the poll (a poll is at most 64 KB) and only when the poll's gpPreviews says HQ hasn't got that sig.
   The photo must be in the Mac's last poll with that sig. Photos no longer listed lose theirs. -> {ok, gpPreviews} */
export async function putGpPreview(store, body) {
  const b = body && typeof body === "object" ? body : {};
  if (!previewId(b.id)) fail("Which photo?");
  if (typeof b.sig !== "string" || !GP_SIG_RE.test(b.sig)) fail("Which version of the photo (sig)?");
  if (typeof b.preview !== "string" || b.preview.length > GP_PREVIEW_MAX || !GP_JPEG_RE.test(b.preview)) fail("The preview must be a JPEG data URL of at most " + GP_PREVIEW_MAX + " characters.");
  const beat = await readOrFail(store, BEAT);
  const list = previewList(beat);
  if (!list.some((p) => p.id === b.id && p.sig === b.sig)) fail("That photo isn't in the Mac mini's last poll (or has changed since).", 409, "gone");
  await store.setJSON(gpPreviewKey(b.id), { sig: b.sig, preview: b.preview });
  let gone = [];
  const idx = await mutate(store, GP_PREVIEWS, null, (d) => {
    const x = d && typeof d === "object" && !Array.isArray(d) ? d : {};
    const next = {};
    for (const p of list) if (p.id === b.id) next[p.id] = b.sig; else if (typeof x[p.id] === "string") next[p.id] = x[p.id];
    gone = Object.keys(x).filter((k) => !(k in next) && previewId(k));
    return { replace: next, value: next };
  });
  for (const k of gone) await store.delete(gpPreviewKey(k)).catch(() => {});
  return { ok: true, gpPreviews: idx };
}
/* GET /api/edits/gp-previews (Luke's): {previews: {id: data URL}} for the photos the Mac lists now, at their sig */
export async function gpPreviews(store) {
  const beat = await store.get(BEAT, { type: "json" }).catch(() => null);
  const list = previewList(beat).filter((p) => p && p.sig && previewId(p.id));
  if (!list.length) return { previews: {} };
  const idx = (await store.get(GP_PREVIEWS, { type: "json" }).catch(() => null)) || {};
  const want = list.filter((p) => idx[p.id] === p.sig);
  const got = await Promise.all(want.map((p) => store.get(gpPreviewKey(p.id), { type: "json" }).catch(() => null)));
  const previews = {};
  want.forEach((p, i) => { const g = got[i]; if (g && g.sig === p.sig && typeof g.preview === "string" && GP_JPEG_RE.test(g.preview)) previews[p.id] = g.preview; });
  return { previews };
}
/* an idle poll (free, no job) from the worker of a job cancelled this long ago counts as its ack */
export const STOP_GRACE_MS = 2 * 60 * 1000;
/* a cancelled Mac job whose worker hasn't said it has stopped */
const stopping = (j) => cancelled(j) && j.stopping === true && WORKER_RE.test(String(j.worker || ""));

/* POST /api/edits/cancel {job} (Luke only; mac-worker/CANCEL.md §3). waiting|queued|claimed|rendering -> "cancelled".
   A job a worker holds is "stopping" and stays in held until that worker's ack; anything else leaves the queue.
   A second cancel writes nothing. -> { job, ring } (ring: the Mac has something to stop). */
const CANCELLABLE = ["waiting", "queued", "claimed", "rendering"];
export async function cancelJob(store, body, now) {
  const id = body && typeof body === "object" ? body.job : undefined;
  if (typeof id !== "string" || !JOB_ID_RE.test(id)) fail("Unknown job.", 404);
  const iso = new Date(now).toISOString();
  let changed = false;
  const job = await mutate(store, "jobs/" + id + ".json", null, (j) => {
    changed = false;
    if (!j) fail("Unknown job.", 404);
    if (j.state === "cancelled") return { skip: true, value: j };
    if (!CANCELLABLE.includes(j.state)) fail("That job is finished and can't be cancelled.", 409, "finished");
    const busy = (j.state === "claimed" || j.state === "rendering") && j.for === "mac" && WORKER_RE.test(String(j.worker || ""));
    Object.assign(j, { state: "cancelled", cancelledAt: iso, updatedAt: iso, stopping: busy });
    changed = true;
    return { value: j };
  });
  if (changed && job.for === "mac") {
    /* the job is already saved as cancelled: a queue that can't be written now is mended by the next poll or sweep */
    await mutate(store, QUEUE, null, (d) => {
      const x = normQueue(d);
      x.waiting = x.waiting.filter((w) => w !== id);
      if (!job.stopping) unheld(x, id);
      return { replace: x };
    }).catch(() => {});
  }
  return { job, ring: changed && job.stopping === true };
}

/* 11 Dec 2026 (Luke: "add me the option to cancel the job failed things, because they clutter"): POST jobs/clear
   {job} | {all: "failed"} (Luke only). A failed or cancelled job is marked cleared (+ clearedAt) and left out of the
   jobs list and the overview; the record is never deleted (used.json, the Mac mini and the decision log may name it)
   and its state is untouched, so the Mac mini reads exactly what it did. An open job (or a done one) is 409; a cancel
   the Mac mini is still stopping is 409 until it has stopped. A second clear writes nothing. -> {ok, cleared: [ids]} */
const clearable = (j) => !!j && (j.state === "failed" || j.state === "cancelled") && !stopping(j);
function clearWhy(j) {
  if (j.state === "done") return "That job finished fine: it stays in the list (under Finished).";
  if (stopping(j)) return "The Mac mini is still stopping that job. Clear it once it says Cancelled.";
  return "That job is still open. Cancel it first, then clear it.";
}
export async function clearJobs(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const iso = new Date(now).toISOString();
  const mark = (id, strict) => mutate(store, "jobs/" + id + ".json", null, (j) => {
    if (!j) { if (strict) fail("Unknown job.", 404); return { skip: true, value: false }; }
    if (j.cleared === true) return { skip: true, value: false };
    if (!clearable(j)) { if (strict) fail(clearWhy(j), 409, "open"); return { skip: true, value: false }; }
    Object.assign(j, { cleared: true, clearedAt: iso });
    return { value: true };
  });
  if (b.all != null) {
    if (b.all !== "failed") fail("Clear which: {job} or {all: \"failed\"}.");
    const keys = ((await store.list({ prefix: "jobs/" })).blobs || []).map((x) => x.key).sort().reverse().slice(0, CLEAR_SCAN);
    const jobs = await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)));
    const ids = jobs.filter((j) => j && j.cleared !== true && clearable(j) && JOB_ID_RE.test(String(j.id))).map((j) => j.id);
    const cleared = [];
    for (const id of ids) if (await mark(id, false)) cleared.push(id);
    return { ok: true, cleared };
  }
  const id = b.job;
  if (typeof id !== "string" || !JOB_ID_RE.test(id)) fail("Unknown job.", 404);
  const did = await mark(id, true);
  return { ok: true, cleared: did ? [id] : [] };
}

/* The newest 20 jobs: a Mac job still waiting but missing from the queue goes back in. A held id whose job is
   still waiting (a poll reserved it, then died before the claim) goes back to waiting. */
async function sweepQueue(store) {
  const keys = ((await store.list({ prefix: "jobs/" })).blobs || []).map((x) => x.key).sort().reverse().slice(0, 20);
  const jobs = (await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)))).filter((j) => j && j.for === "mac" && j.state === "waiting" && JOB_ID_RE.test(String(j.id)));
  const q = normQueue(await readOrFail(store, QUEUE));
  const stuck = (await Promise.all(q.held.map((id) => store.get("jobs/" + id + ".json", { type: "json" }).catch(() => null))))
    .filter((j) => j && j.for === "mac" && j.state === "waiting").map((j) => j.id);
  /* 2 Dec 2026 (cancel): a waiting id whose job is finished (cancelled, say) leaves the queue */
  const dead = (await Promise.all(q.waiting.map((id) => store.get("jobs/" + id + ".json", { type: "json" }).catch(() => null))))
    .filter((j) => j && finished(j)).map((j) => j.id);
  if (!jobs.length && !stuck.length && !dead.length) return;
  await mutate(store, QUEUE, null, (d) => {
    const x = normQueue(d);
    const back = stuck.filter((id) => x.held.includes(id));
    for (const id of back) unheld(x, id);
    const drop = dead.filter((id) => x.waiting.includes(id));
    x.waiting = x.waiting.filter((id) => !drop.includes(id));
    const missing = [...new Set([...jobs.map((j) => j.id), ...back])].filter((id) => !x.waiting.includes(id) && !x.held.includes(id));
    if (!missing.length && !back.length && !drop.length) return { skip: true, value: null };
    x.waiting = [...x.waiting, ...missing].sort();
    return { replace: x };
  });
}
/* absent -> null; a store that fails -> 503 (never "absent") */
async function readOrFail(store, key) {
  try { return await store.get(key, { type: "json" }); } catch { fail("The edits store couldn't be read just now. Try again.", 503); }
}

/* The Mac light for the page: online = a poll in the last 90 s. Worked out here, never stored. */
export function workerView(beat, wake, now) {
  if (!beat || !Number.isFinite(beat.at)) return null;
  const online = now - beat.at <= OFFLINE_MS;
  return {
    ...(beat.capacity && now-beat.capacity.at < 3600000 ? {capacity:beat.capacity} : {}),
    ...(Number.isInteger(beat.diskGiB) ? { diskGiB: beat.diskGiB, reserveGiB: beat.reserveGiB ?? 20 } : {}),
    ...(online && beat.codex === true ? {codex:true} : {}),
    ...(online && beat.direct===1 && beat.codex && beat.ae ? {direct:1} : {}),
    ...(online && beat.female===1 && beat.codex ? {female:1} : {}),
    name: beat.name || "", at: beat.at, online, offlineSince: online ? null : beat.at,
    job: beat.job || "", done: beat.done || 0, total: beat.total || 0, note: beat.note || "", ae: !!beat.ae, stream: !!beat.stream,
    claudeLoginDays: Number.isInteger(beat.claudeLoginDays) ? beat.claudeLoginDays : null, claudeLoginExpires: beat.claudeLoginExpires || null,
    loginWarn: Number.isInteger(beat.claudeLoginDays) && beat.claudeLoginDays <= 7,
    wake: wake && Number.isFinite(wake.at) ? { at: wake.at, ok: !!wake.ok, status: Number(wake.status) || 0 } : null,
    styles: Array.isArray(beat.styles) ? beat.styles : [], library: beat.library && typeof beat.library === "object" ? beat.library : {},
    gpPhotos: Array.isArray(beat.gpPhotos) ? beat.gpPhotos : [], /* 7 Dec 2026: Girl Power's photos (offline too: the last list) */
    hjMedia: Array.isArray(beat.hjMedia) ? beat.hjMedia : [], /* 11 Dec 2026: Herself Journal's photos and videos (offline too) */
  };
}

/* The doorbell: only an https://ntfy.sh/<topic> address counts; anything else = no ring. */
export function wakeUrl(env) {
  const u = String(env("EDITS_WAKE_URL") || "");
  return /^https:\/\/ntfy\.sh\/[A-Za-z0-9_-]{32,64}$/.test(u) ? u : null;
}
/* One ring with no data in it. Never throws; the answer (never the address) goes to worker/wake.json. */
export async function ring(store, url, fetchImpl, why, now) {
  let ok = false, status = 0;
  try {
    const res = await fetchImpl(url, { method: "POST", body: "", headers: { Cache: "no", Firebase: "no" }, signal: AbortSignal.timeout(1500) });
    status = Number(res && res.status) || 0;
    ok = !!(res && res.ok);
  } catch { ok = false; status = 0; }
  await Promise.resolve().then(() => store.setJSON(WAKE, { at: now, ok, status, why })).catch(() => {});
  return { ok, status };
}

/* decide and undo say "something changed" to the Mac (its poll answer carries lastDecisionAt) */
export async function signal(store, now) {
  /* never fails the decision: the Mac also re-reads the whole list every 15 minutes */
  await mutate(store, SIGNAL, null, () => ({ replace: { lastDecisionAt: now } })).catch(() => {});
}

/* GET /api/edits/decisions: every decision of the last 1-3 months, newest first, with what the Mac learns from.
   `final` = past the 10-minute undo and a minute more (FINAL_MS). No file ids, no paths. */
export async function decisionRows(store, now, months = 3) {
  const rows = (await decisionLog(store, now, months)).filter((d) => d && typeof d.id === "string");
  const str = (v) => (v == null ? "" : String(v));
  const out = rows.map((d) => ({
    ...(animeMode(d.treatment) ? { treatment: d.treatment } : {}),
    ...(d.variation ? {variation:d.variation} : {}), ...(d.scope ? {scope:d.scope} : {}), name: d.id, id: d.id, choice: d.choice === "approve" ? "approve" : "reject", reason: str(d.reason), note: str(d.note),
    model: str(d.model), ref: str(d.ref), job: str(d.job), song: str(d.song), style: str(d.style), variant: str(d.variant), hook: str(d.hook), grade: str(d.grade),
    film: str(d.film), scene: str(d.scene), tone: str(d.tone), caption: str(d.caption),
    land: d.land ?? null, S: d.S ?? null, U: d.U ?? null, duration: d.duration ?? null,
    at: Number(d.at) || 0, final: now - (Number(d.at) || 0) >= FINAL_MS,
    /* 3 Dec 2026 (Ready to post, netlify/lib/posts.mjs): Luke saved it to his phone to post it by hand */
    usedAt: Number.isFinite(d.usedAt) ? d.usedAt : null, posted: Number.isFinite(d.usedAt),
  })).sort((a, b) => b.at - a.at);
  const sig = await store.get(SIGNAL, { type: "json" }).catch(() => null);
  return { rows: out, now, undoMinutes: UNDO_MS / 60000, lastDecisionAt: sig && Number.isFinite(sig.lastDecisionAt) ? sig.lastDecisionAt : null };
}

/* ---------- songs ---------- */

/* Songs with a 0 Songs/<slug>/timings.json, with the title from songs.json when the slug is a page of ours. */
export async function songsWithTimings(drv, rootId, titles = {}) {
  const songsId = await drv.path(rootId, FOLDERS.songs);
  if (!songsId) return [];
  const folders = (await drv.folders(songsId)).filter((f) => SLUG_RE.test(f.name));
  const hits = new Set();
  /* 40 folders per question; the questions go out together (30 Nov 2026: they went one after another) */
  const asks = [];
  for (let i = 0; i < folders.length; i += 40) asks.push(drv.named(folders.slice(i, i + 40).map((x) => x.id), "timings.json"));
  for (const found of await Promise.all(asks)) for (const f of found) for (const p of f.parents || []) hits.add(p);
  return folders.filter((f) => hits.has(f.id)).map((f) => ({ slug: f.name, title: titles[f.name] || f.name })).sort((a, b) => a.title.localeCompare(b.title));
}

/* ---------- review ---------- */

export function styleLabel(key) { return (STYLES.find((s) => s.key === key) || { label: key || "?" }).label; }

/* A film slug in words: "the-notebook-2004-1" -> "The Notebook (2004)", "gossip-girl-s01e01-pilot" ->
   "Gossip Girl S01E01". The year or the episode ends the name; what follows it is dropped. */
const SMALL_WORDS = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to"]);
export function filmWords(slug) {
  /* 7 Dec 2026 (Luke: "why does this still say storyblocks"): Bad girl edits record their footage as "storyblocks"
     from before the switch to AI (MAGI) footage; that footage is gone, so the card says what it is now */
  if (String(slug || "").toLowerCase() === "storyblocks") return "AI footage";
  const parts = String(slug || "").toLowerCase().split("-").filter(Boolean);
  if (!parts.length) return "";
  let tail = "";
  const cut = parts.findIndex((p, i) => i > 0 && (/^(19|20)\d\d$/.test(p) || /^s\d{1,2}e\d{1,3}$/.test(p)));
  if (cut > 0) { tail = /^s/.test(parts[cut]) ? " " + parts[cut].toUpperCase() : " (" + parts[cut] + ")"; parts.length = cut; }
  const name = parts.map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
  return (name + tail).slice(0, 60);
}
const toneLabel = (key) => (TONES.find((t) => t.key && t.key === key) || MOODS.find((m) => m.key === key) || { label: "" }).label;

export function recipeLine(r) {
  if (!r || !r.style) return "Recipe not read yet";
  /* 6 Dec 2026: the line itself shows under it. 7 Dec 2026: + which photo it was made on (Original, Photo 2...) */
  if (r.style === GP) return ["Female power (Brazil) · Portuguese line", typeof r.photo === "string" && GP_PHOTO_RE.test(r.photo) ? (r.photo === "base" ? "Original photo" : gpPhotoWords(r.photo, r.photo_label)) : ""].filter(Boolean).join(" · ");
  /* 11 Dec 2026: Herself Journal · the photo or video · the font */
  if (r.style === HJ) return ["Her photos & videos", r.media && r.media.label ? (r.media.kind === "video" ? "Video: " : "Photo: ") + r.media.label : "", hjFontLabel(r.font)].filter(Boolean).join(" · ");
  if (r.style === "anime-flow") return [filmWords(r.film), "Anime Edits", animeModes[r.treatment] || "Music", animeFrame(r.treatment)].filter(Boolean).join(" · ");
  if (r.style === FLOW) {   /* 6 Dec 2026: film · mood · Flow edit (and its look) */
    const look = { centre: "centred words", kinetic: "kinetic words", trailer: "title card" }[r.look] || "";
    return [filmWords(r.film), toneLabel(r.tone), (r.frame === "tall" ? "Flow edit 9:16" : "Flow edit") + (look ? " (" + look + ")" : "")].filter(Boolean).join(" · ");
  }
  if (isScene(r.style)) {   /* 28 Nov 2026 (Luke: simpler): just the film and the tone (and which look, if not the usual) */
    return [filmWords(r.film), toneLabel(r.tone), r.style === GLOW || r.style === LYRIC || r.style === RETRO ? styleLabel(r.style) : ""].filter(Boolean).join(" · ") || r.song || "";
  }
  const bits = [r.song, styleLabel(r.style) + (r.variant && r.variant !== "plain" ? " (" + r.variant + ")" : "")];
  if (r.hook && r.hook.id && r.hook.id !== "none") bits.push("hook " + r.hook.id);
  if (r.grade) bits.push(r.grade);
  if (r.clips && r.clips.length) bits.push(r.clips.length + (r.clips.length === 1 ? " clip" : " clips"));
  if (r.opener_text) bits.push("opens on a film line");
  return bits.filter(Boolean).join(" · ");
}

/* Groups a folder listing into edits: <name>.mp4 + <name>.preview.mp4 + <name>.json. */
export function groupReview(files) {
  const by = new Map();
  for (const f of files || []) {
    const m = /^(.*?)(\.preview\.mp4|\.mp4|\.json)$/i.exec(f.name || "");
    if (!m || !NAME_RE.test(m[1])) continue;
    const it = by.get(m[1]) || { id: m[1] };
    const kind = m[2].toLowerCase() === ".mp4" ? "file" : m[2].toLowerCase() === ".json" ? "json" : "preview";
    it[kind] = { id: f.id, size: Number(f.size) || 0 };
    if (kind === "file") it.createdTime = f.createdTime || "";
    by.set(m[1], it);
  }
  return [...by.values()].filter((it) => it.file).sort((a, b) => String(b.createdTime).localeCompare(String(a.createdTime)) || b.id.localeCompare(a.id));
}

/* 7 Dec 2026 (Luke: "in the review category lets set it up that we can review by genre"): the genre a review card is
   filed under. The recipe's genre (the Mac mini stamps the job's genre on it), else what its renderer style can only be
   (Female power (English) is Female power, Female power (Brazil)'s line is Female power (Brazil)), else "other" (an edit from before genres, or a
   film edit whose recipe doesn't say). Review's chips use it (js/hq-edits.js reviewByGenre). */
export function reviewGenre(recipe) {
  const r = recipe || {};
  if (typeof r.genre === "string" && GENRES.some((g) => g.key === r.genre)) return r.genre;
  if (r.style === "stock-badgirl" || r.style === HJ) return "femalepower"; /* 11 Dec 2026: Herself Journal is Female power (English) */
  if (r.style === "anime-flow") return "anime";
  if (r.style === GP) return "girlpowerbr";
  return "other";
}

export async function reviewList(store, drv, rootId, now, { maxReads = 12, revisions = false } = {}) {
  const folder = await drv.path(rootId, FOLDERS.review);
  if (!folder) return { items: [], folder: null };
  const items = groupReview(await drv.list(folder));
  /* 30 Nov 2026 (HQ speed): the recipes are read side by side. It was one edit after another, one or two reads each
     (12 edits waiting = 18 reads in a row), and the list of previews was saved after all of them. The same reads,
     the same answer: what the worker told (edit/), else the copy kept from Drive (recipe/), else Drive itself for
     the first `maxReads` edits in the list's order that still have none. */
  const previews = {};
  for (const it of items) if (it.preview) previews[it.preview.id] = it.preview.size;
  const saved = store.setJSON("review.json", { at: now, folder, previews });
  saved.catch(() => {});
  const told = await Promise.all(items.map((it) => store.get("edit/" + it.id + ".json", { type: "json" }).catch(() => null)));
  const recipes = told.map((t) => (t && t.recipe && t.recipe.style ? t.recipe : null));
  await Promise.all(items.map(async (it, i) => { if (!recipes[i]) recipes[i] = (await store.get("recipe/" + it.id + ".json", { type: "json" }).catch(() => null)) || null; }));
  const fromDrive = items.map((it, i) => i).filter((i) => !recipes[i] && items[i].json).slice(0, Math.max(0, maxReads));
  await Promise.all(fromDrive.map(async (i) => {
    try { recipes[i] = cleanRecipe(await drv.readJSON(items[i].json.id)); await store.setJSON("recipe/" + items[i].id + ".json", recipes[i]); } catch { recipes[i] = null; }
  }));
  /* 5 Dec 2026 (style banks): the job it came from (the recipe's, else what the worker told), so Review can name its style */
  items.forEach((it, i) => { it.recipe = recipes[i] || {}; it.line = recipeLine(recipes[i]); it.job = String((recipes[i] && recipes[i].job) || (told[i] && told[i].job) || "").slice(0, 40); it.genre = reviewGenre(recipes[i]); it.group = groupOfStyle(recipes[i] && recipes[i].style); const pst = cleanPoster(told[i] && told[i].poster); if (pst) it.poster = pst; });  // 7 Dec 2026: + its group (Make rework)
  items.forEach((it,i)=>{
    const rec=told[i],r=it.recipe;
    if(rec?.name===it.id && rec.job && rec.job===it.job && rec.file===it.file?.id && rec.preview && rec.preview===it.preview?.id &&
       r?.variant==="ae-codex-direct" && r.model==="codex" && r.id===it.id && r.job===it.job) {
      if (rec.revisionId) it.changesRequested=true;
      if (revisions) it.canRevise=true;
    }
  });
  await saved;
  return { items, folder };
}

/* May this file be streamed? Only a preview in the review list (refreshed once when it isn't known). */
export async function previewSize(store, fileId, refresh) {
  if (!FILE_ID_RE.test(String(fileId || ""))) return null;
  const doc = await store.get("review.json", { type: "json" }).catch(() => null);
  if (doc && doc.previews && Object.prototype.hasOwnProperty.call(doc.previews, fileId)) return doc.previews[fileId] || null;
  if (!refresh) return null;
  await refresh();
  const again = await store.get("review.json", { type: "json" }).catch(() => null);
  return again && again.previews && Object.prototype.hasOwnProperty.call(again.previews, fileId) ? again.previews[fileId] || null : null;
}

/* ---------- decisions ---------- */

const month = (now) => new Date(now).toISOString().slice(0, 7);

/* o.by (5 Dec 2026, separate logins): who decided, on the decision record only (never the month log or decisionRows) */
export async function decide(store, drv, rootId, body, now, o = {}) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id || "");
  if (!NAME_RE.test(id)) fail("Which edit?");
  const choice = b.choice;
  if (choice !== "approve" && choice !== "reject") fail("Approve or reject?");
  /* 2 Dec 2026: no preset reasons. A reject is Luke's typed words (reason "note"; an old page's preset is ignored);
     an approve may carry an optional note ("What did you like?"). */
  const note = cleanNote(b.note);
  if (choice === "reject" && note.length < NOTE_MIN) fail(NOTE_NEEDED);
  const reason = choice === "reject" ? NOTE_REASON : "";
  const before = await store.get("decision/" + id + ".json", { type: "json" }).catch(() => null);
  if (before) fail("Already " + (before.choice === "approve" ? "approved" : "rejected") + ".", 409);
  const { items, folder } = await reviewList(store, drv, rootId, now, { maxReads: 0 });
  const it = items.find((x) => x.id === id);
  if (!it) fail("That edit isn't in 1 Review any more.", 404);
  let recipe = it.recipe && it.recipe.style ? it.recipe : null;
  if (!recipe && it.json) recipe = cleanRecipe(await drv.readJSON(it.json.id));
  recipe = recipe || {};
  const song = SLUG_RE.test(String(recipe.song || "")) ? recipe.song : "";
  if (choice === "approve" && !song) fail("This edit's recipe doesn't name its song, so it can't go to 2 Approved/<song>.");
  /* 2 Dec 2026: who made it, from which reference, in which job (the job: the recipe's, else what the worker told) */
  const told = recipe.job ? null : await store.get("edit/" + id + ".json", { type: "json" }).catch(() => null);
  const made = { model: String(recipe.model || "").slice(0, 20), ref: String(recipe.ref || "").slice(0, 40), job: String(recipe.job || (told && told.job) || "").slice(0, 40) };
  /* 5 Dec 2026 (style banks): the job's style, on the decision only (never the month log, never decisionRows) */
  const jobRec = JOB_ID_RE.test(made.job) ? await store.get("jobs/" + made.job + ".json", { type: "json" }).catch(() => null) : null;
  const presetId = jobRec && typeof jobRec.presetId === "string" ? jobRec.presetId : "";
  const rec = {
    ...(choice==="reject" && ["scene","caption","music","look"].includes(b.scope) ? { scope:b.scope } : {}),
    id, choice, reason, note, song, style: recipe.style || "", variant: recipe.variant || "", hook: (recipe.hook && recipe.hook.id) || "", grade: recipe.grade || "",
    ...learnFields(recipe), ...made, presetId, at: now, from: folder, to: "", files: [it.file, it.preview, it.json].filter(Boolean).map((f) => f.id), moves: [],
    ...(o && typeof o.by === "string" && o.by ? { by: o.by.slice(0, 40) } : {}),
  };
  const claim = await store.setJSON("decision/" + id + ".json", rec, { onlyIfNew: true });
  if (claim && claim.modified === false) fail("Already decided.", 409);
  const moved = [];
  try {
    rec.to = await drv.path(rootId, choice === "approve" ? FOLDERS.approved + "/" + song : FOLDERS.rejected, true);
    const side = choice === "approve" ? await drv.path(rootId, FOLDERS.machine + "/approved/" + song, true) : rec.to;
    rec.moves = [it.file, it.preview, it.json].filter(Boolean).map((f) => [f.id, f === it.file ? rec.to : side]);
    for (const [f, to] of rec.moves) { await drv.move(f, to, folder); moved.push([f, to]); }
  } catch (e) {
    for (const [f, to] of moved) await drv.move(f, folder, to).catch(() => {});
    await store.delete("decision/" + id + ".json").catch(() => {});
    throw e;
  }
  await store.setJSON("decision/" + id + ".json", rec);
  await mutate(store, "log/" + month(now) + ".json", [], (list) => {
    const l = Array.isArray(list) ? list.filter((x) => x && x.id !== id) : [];
    l.push({ id, choice, reason, note, song, style: rec.style, variant: rec.variant, hook: rec.hook, grade: rec.grade, ...learnFields(recipe), ...made, at: now });
    return { replace: l.slice(-5000) };
  });
  await signal(store, now);
  return { ok: true, id, choice, reason, note, undoUntil: now + UNDO_MS };
}

export async function undo(store, drv, body, now) {
  const id = String((body && body.id) || "");
  if (!NAME_RE.test(id)) fail("Which edit?");
  const rec = await store.get("decision/" + id + ".json", { type: "json" }).catch(() => null);
  if (!rec) fail("Nothing to undo.", 404);
  if (!(now - rec.at < UNDO_MS)) fail("Too late to undo: that was more than 10 minutes ago.", 409);
  const moves = Array.isArray(rec.moves) && rec.moves.length ? rec.moves : (rec.files || []).map((f) => [f, rec.to]);
  for (const [f, to] of moves) await drv.move(f, rec.from, to);
  await store.delete("decision/" + id + ".json");
  await mutate(store, "log/" + month(rec.at) + ".json", [], (list) => ({ replace: (Array.isArray(list) ? list : []).filter((x) => x && x.id !== id) }));
  await signal(store, now);
  return { ok: true, id };
}

/* ---------- stock and scores ---------- */

export function stockView(report, songs, filmsWaiting) {
  const r = report || null;
  const rows = songs.map((s) => {
    const per = (r && r.songs && r.songs[s.slug]) || null;
    const low = per ? Object.entries(per).filter(([, n]) => n < LOW_STOCK).map(([style, n]) => ({ style, n })) : [];
    return { slug: s.slug, title: s.title, per, low, warn: low.length ? s.title + " has " + low.map((x) => x.n + " unused for " + x.style).join(", ") + ": add footage" : "" };
  });
  return { at: r ? r.at : null, songs: rows, filmsWaiting, moments: r ? r.moments : null, vibes: r ? r.vibes : null, reported: !!r };
}

function rate(map) {
  return [...map.entries()].map(([key, v]) => ({ key, approved: v.a, rejected: v.r, rate: v.a + v.r ? Math.round((100 * v.a) / (v.a + v.r)) : null }))
    .sort((x, y) => y.approved + y.rejected - (x.approved + x.rejected) || x.key.localeCompare(y.key));
}

/* decisions = the log rows; events = parsed visit keys (netlify/lib/stats.mjs) with the bot filter applied by the caller. */
export function scoresView(decisions, events) {
  const by = { style: new Map(), hook: new Map(), grade: new Map(), reason: new Map(), model: new Map(), ref: new Map(), film: new Map() };
  const bump = (m, k, ok) => { if (!k) return; const v = m.get(k) || { a: 0, r: 0 }; ok ? v.a++ : v.r++; m.set(k, v); };
  for (const d of decisions || []) {
    const ok = d.choice === "approve";
    bump(by.style, d.style + (d.variant && d.variant !== "plain" ? " · " + d.variant : ""), ok);
    bump(by.hook, d.hook, ok);
    bump(by.grade, d.grade, ok);
    /* 2 Dec 2026: by model (a row from before the change says it in its variant, ae-opus5 / ae-fable5), reference, film */
    const vm = /^ae-(opus5|fable5|codex)$/.exec(String(d.variant || ""));
    bump(by.model, d.model || (vm ? vm[1] : ""), ok);
    bump(by.ref, d.ref, ok);
    bump(by.film, d.film, ok);
    /* the old preset reasons still count; a typed reject (reason "note") is read in Your notes, not counted here */
    if (!ok && d.reason && d.reason !== NOTE_REASON) { const v = by.reason.get(d.reason) || { a: 0, r: 0 }; v.r++; by.reason.set(d.reason, v); }
  }
  const pages = new Map();
  for (const e of events || []) {
    if (e.src !== "edits") continue;
    const page = e.content && e.content !== "-" ? e.content : "(no page)";
    const v = pages.get(page) || { page, visits: 0, taps: 0, songs: new Set() };
    if (e.type === "view") v.visits++;
    if (e.type === "click" && e.target === "spotify") v.taps++;
    v.songs.add(e.page);
    pages.set(page, v);
  }
  const total = (decisions || []).length, approved = (decisions || []).filter((d) => d.choice === "approve").length;
  return {
    total, approved, rate: total ? Math.round((100 * approved) / total) : null,
    styles: rate(by.style), hooks: rate(by.hook), grades: rate(by.grade), models: rate(by.model), refs: rate(by.ref), films: rate(by.film),
    /* Luke's typed words, newest first: why he rejected, and (2 Dec 2026) what he liked on an approve */
    notes: (decisions || []).filter((d) => d.note).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 20)
      .map((d) => ({ choice: d.choice === "approve" ? "approve" : "reject", note: d.note, hook: d.hook || "", grade: d.grade || "", at: d.at || null })),
    reasons: [...by.reason.entries()].map(([key, v]) => ({ key, label: (REASONS.find((r) => r.key === key) || { label: key }).label, n: v.r })).sort((a, b) => b.n - a.n),
    pages: [...pages.values()].map((v) => ({ page: v.page, visits: v.visits, taps: v.taps, songs: [...v.songs] })).sort((a, b) => b.taps - a.taps || b.visits - a.visits),
  };
}

export async function decisionLog(store, now, months = 3) {
  const out = [];
  const d = new Date(now);
  /* the months are read together, and joined newest month first as before (30 Nov 2026) */
  const logs = await Promise.all(Array.from({ length: months }, (_, i) => {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    return store.get("log/" + m + ".json", { type: "json" }).catch(() => null);
  }));
  for (const l of logs) if (Array.isArray(l)) out.push(...l);
  return out;
}

export { DriveError };
