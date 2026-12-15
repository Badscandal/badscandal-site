/* MADE-UP edits for /hq?sample=1 (25 Nov 2026): Social Farm › Edits without Drive. Nothing here is real,
   nothing is read from Google and nothing is saved. There is no video in the sample (footage never goes
   in this repo): the review cards show a blank frame with the recipe. */
import { CHUNK_BYTES, CONFIRM_MS, OWN_KINDS, heldView, neutralName } from "./posts.mjs";
import { GROUPS, REASONS, groupLabel, groupOfStyle, jobView, macMinutes, recipeLine, reviewGenre, scoresView, stockView, workerView } from "./edits.mjs";
import * as B from "./banks.mjs";

/* 3 Dec 2026 (Make overhaul): + Love you, so Make shows a song greyed out by the mood */
const SONGS = [{ slug: "loveyou", title: "Love you" }, { slug: "medaseubody", title: "Me Dá Seu Body" }, { slug: "touchme", title: "Touch Me" }];

/* 26 Nov 2026: two dialogue scenes on top (film = the renderer's film slug; the hook texts are made up). */
const RECIPES = [
  { style: "movie-dialogue", genre: "romance", tone: "heartbreak", film: "the-notebook-2004-1", scene: "the-notebook-2004-1/s003", grade: "night-blue", hook: { id: "quote", text: "“made-up line from the scene”" }, clips: ["the-notebook-2004-1/s003"], seconds: 31 },
  { style: "movie-dialogue", genre: "drama", tone: "sensual", film: "one-tree-hill-s08e04-we-all-fall-down", scene: "one-tree-hill-s08e04-we-all-fall-down/s011", grade: "golden", hook: { id: "late-night", text: "when it's just us" }, clips: ["one-tree-hill-s08e04-we-all-fall-down/s011"], seconds: 31 },
  { style: "movie-card", genre: "romance", variant: "serif", grade: "warm-film", hook: { id: "let-go", text: "Having to let go of the person you love..." }, clips: ["m043", "m072", "m012", "m118"], opener_text: "Thank you." },
  { style: "vibe-bigword", variant: "glow", grade: "cold-film", hook: { id: "pov-her", text: "pov: she's the one" }, clips: ["s011", "s019", "s004"] },
  { style: "vibe-wall", variant: "plain", grade: "night-blue", hook: { id: "our-song", text: "our song" }, clips: ["s022", "s002"] },
  { style: "vibe-bigword", variant: "neon", grade: "lilac", hook: { id: "in-love-again", text: "falling in love again" }, clips: ["s031", "s017", "s008"] },
  { style: "movie-card", genre: "drama", variant: "caps", grade: "golden", hook: { id: "before-after", text: "Me before / Me after" }, clips: ["m101", "m055", "m009"] },
  { style: "vibe-mixed", variant: "plain", grade: "red", hook: { id: "send-this", text: "send this to them" }, clips: ["s040", "s013"] },
  /* 7 Dec 2026 (Review by genre): Review shows its genre chips in the sample too. Two Female power (one stamped by the
     worker, one told by its style alone), one Female power (Brazil) with no genre on its recipe (filed by its style); the
     vibe-* edits from before genres are "Other". The lines are made up. */
  { style: "stock-badgirl", genre: "femalepower", seconds: 10, hook: { id: "badgirl", text: "made-up bad girl line" } },
  { style: "stock-badgirl", seconds: 10, hook: { id: "badgirl", text: "another made-up line" } },
  { style: "gp-line", seconds: 6, lang: "pt", post: "made-up caption", photo: "photo-2", photo_label: "Photo 2" }, /* 7 Dec 2026: + its photo */
  /* 11 Dec 2026: a Herself Journal edit (made-up line, a sample picture's label, the Typewriter font) */
  { style: "hj-photo", song: "loveyou", genre: "femalepower", seconds: 8, hook: { text: "made-up journal line" }, media: { id: "hj-sample-2", kind: "photo", label: "Sunset walk" }, font: "typewriter", color: "auto", captionY: 12 },
];

export function sampleReview(now = Date.now()) {
  return RECIPES.map((r, i) => {
    const recipe = { seconds: 15, lang: "en", ...r, id: "s" + (900 + i), song: r.style === "gp-line" ? "" : r.song ? r.song : i % 3 === 2 ? "medaseubody" : "touchme" };
    const id = (recipe.song || "gp") + "__" + recipe.style + "__" + recipe.id;
    /* 5 Dec 2026 (style banks): each card names its style: Movie edits 1, Movie edits 2, Unsorted in turn */
    const p = [SAMPLE_PRESETS[0], SAMPLE_PRESETS[1], null][i % 3];
    return { id, createdTime: new Date(now - i * 7 * 60000).toISOString(), file: { id: "sample-file-" + i, size: 9000000 }, preview: null, recipe, line: recipeLine(recipe), genre: reviewGenre(recipe),
      job: p ? "jsample" + (i % 3 ? 3 : 4) : "", presetId: p ? p.id : "", presetName: p ? p.name : "Unsorted",
      /* 7 Dec 2026 (Make rework): the card's tag is its group, from its style */
      group: groupOfStyle(recipe.style), groupLabel: groupLabel(groupOfStyle(recipe.style)) };
  });
}

/* 2 Dec 2026: the Mac mini makes the edits (made-up heartbeat: online, on a job, Claude's login fine). */
const sampleBeat = (now) => ({ name: "mac-mini", at: now - 12000, job: "jsample3", done: 3, total: 10, note: "", ae: true, stream: true, lanes: 2, claudeLoginDays: 29, claudeLoginExpires: "2026-12-31",
  codex: true, styles: ["dialogue", "lyric", "retro", "badgirl", "girlpower", "journal", "anime", "animelearned", "flow", "flowtall"], library: { anime: { films: 2, freeTonight: 2 }, romance: { films: 14, freeTonight: 9 }, drama: { films: 6, freeTonight: 3 } },
  gpPhotos: SAMPLE_GP_PHOTOS, hjMedia: SAMPLE_HJ_MEDIA });
/* 7 Dec 2026: Girl Power's photos in the sample: placeholder tiles drawn here (never the real photos). 8 Dec 2026: grey
   skies with a dark shape each (a hill, rooftops, a sea wall, palms, a low sun) so the big preview reads like a photo;
   drawn as SVG, so they stay sharp at any size. sig: made-up preview hashes (the Mac sends real ones). */
const scene = (sky, shape) => "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160" width="90" height="160" preserveAspectRatio="xMidYMid slice">' +
  '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="1" stop-color="' + sky[1] + '"/></linearGradient></defs>' +
  '<rect width="90" height="160" fill="url(#s)"/><g fill="#fff" opacity=".12"><ellipse cx="30" cy="40" rx="26" ry="5"/><ellipse cx="62" cy="58" rx="22" ry="4"/></g><g fill="#1d1d1d">' + shape + "</g></svg>");
const SHAPES = {
  base: "<path d='M0 124 Q14 112 26 118 T52 112 T90 120 V160 H0Z'/>",
  "photo-1": "<path d='M0 160V122h9v-8h7v46zM20 160v-52h9v52zM32 160v-38h10v38zM46 160v-60h8v60zM58 160v-30h12v30zM74 160v-46h9v46z'/>",
  "photo-2": "<rect y='120' width='90' height='40' fill='#2b2b2b'/><rect y='118' width='90' height='3' fill='#555'/>",
  "photo-3": "<path d='M18 160 Q22 120 20 84 h2 Q26 120 23 160Z M48 160 Q52 124 50 92 h2 Q56 124 53 160Z M74 160 Q78 128 76 100 h2 Q82 128 79 160Z'/><g><ellipse cx='21' cy='84' rx='15' ry='3'/><ellipse cx='21' cy='84' rx='3' ry='12'/><ellipse cx='51' cy='92' rx='14' ry='3'/><ellipse cx='51' cy='92' rx='3' ry='11'/><ellipse cx='77' cy='100' rx='13' ry='3'/><ellipse cx='77' cy='100' rx='3' ry='10'/></g>",
  "photo-4": "<circle cx='62' cy='100' r='12' fill='#ececec'/><rect y='110' width='90' height='50' fill='#262626'/>",
};
const SAMPLE_GP_PHOTOS = [["base", "Original", ["#c9c9c9", "#8e8e8e"]], ["photo-1", "Photo 1", ["#b4b4b4", "#7c7c7c"]], ["photo-2", "Photo 2", ["#d6d6d6", "#a1a1a1"]], ["photo-3", "Photo 3", ["#a9a9a9", "#6f6f6f"]], ["photo-4", "Photo 4", ["#bdbdbd", "#858585"]]]
  .map(([id, label, sky], i) => ({ id, label, thumb: scene(sky, SHAPES[id]), sig: "5a3b1e0" + i }));
/* 11 Dec 2026: Herself Journal's photos and videos in the sample: the same drawn placeholder tiles (never her real
   photos), warmer skies, three photos and two videos; made-up labels. No sig: the sample has no big previews. */
const SAMPLE_HJ_MEDIA = [["hj-sample-1", "Morning coffee", "photo", ["#e3d3c1", "#a88f78"], "photo-4"], ["hj-sample-2", "Sunset walk", "photo", ["#f0c9a0", "#b5785a"], "base"],
  ["hj-sample-3", "City lights", "video", ["#8d8fa8", "#4d4f63"], "photo-1"], ["hj-sample-4", "Beach day", "video", ["#cfe0e6", "#8fb0ba"], "photo-2"], ["hj-sample-5", "Palm street", "photo", ["#d9cfc0", "#9c8f7c"], "photo-3"]]
  .map(([id, label, kind, sky, shape]) => ({ id, label, kind, thumb: scene(sky, SHAPES[shape]) }));

export function sampleJobs(now = Date.now()) {
  const j = (id, mins, o) => ({ id, for: "mac", model: "opus5", song: "touchme", styles: ["movie-dialogue"], lang: "en", seconds: 31, tone: "", footage: "romance", couple: true, edits: [], error: "", createdAt: new Date(now - mins * 60000).toISOString(), ...o });
  return [
    j("jsample4", 1, { n: 4, total: 4, done: 0, state: "waiting", tone: "heartbreak", model: "fable5", presetId: SAMPLE_PRESETS[0].id }),
    /* 3 Dec 2026 (Make overhaul): a Song only job that ran short, with the Mac's notes (one red, one yellow) */
    j("jsample6", 90, { n: 5, total: 5, done: 3, state: "done", styles: ["movie-lyric"], mood: "heartbreak", tone: "heartbreak", genre: "drama", footage: "all", editStyle: "lyric", caption: "lyrics", songMoods: ["heartbreak", "sensual"],
      error: "Made 3 of 5: 2 edits failed their checks.", notes: [{ level: "red", text: "Made 3 of 5: 2 edits failed their checks.", at: now - 80 * 60000 }, { level: "yellow", text: "Try another look: drama feels samey.", at: now - 80 * 60000 }] }),
    j("jsample3", 3, { n: 10, total: 10, done: 3, state: "rendering", model: "half", note: "rendering edit 4", presetId: SAMPLE_PRESETS[1].id }),
    j("jsample2", 40, { n: 2, total: 2, done: 0, state: "claimed", song: "medaseubody" }),
    j("jsample5", 120, { n: 3, total: 3, done: 1, state: "cancelled", worker: "mac-mini", stopping: false, edits: ["touchme__movie-dialogue__s900"] }), /* 2 Dec 2026: cancel */
    j("jsample1", 300, { n: 10, total: 10, done: 8, state: "done", error: "Made 8 of 10: two failed the checks", styles: ["movie-glow"] }),
    /* 6 Dec 2026 (Social Farm UI overhaul, fix round): from a live style, so the sample shows Make again */
    j("jsample0", 1500, { n: 6, total: 6, done: 0, state: "failed", error: "After Effects didn't answer three times", presetId: SAMPLE_PRESETS[0].id }),
    /* 7 Dec 2026 (Make rework): a Bad girl job with two of Luke's own lines (made up) */
    j("jsample7", 200, { n: 3, total: 3, done: 3, state: "done", song: "loveyou", styles: ["stock-badgirl"], mood: "sexy", tone: "sexy", genre: "femalepower", footage: "stock", editStyle: "badgirl", seconds: 10,
      captions: ["made-up line one", "made-up line two"] }),
    /* 11 Dec 2026: a Herself Journal job (rotating two of the sample pictures, the Typewriter font, a little lower) */
    j("jsample8", 30, { n: 2, total: 2, done: 0, state: "waiting", song: "loveyou", styles: ["hj-photo"], mood: "sexy", tone: "sexy", genre: "femalepower", footage: "stock", editStyle: "journal", seconds: 8,
      media: { kind: "photo", pick: "rotate", ids: ["hj-sample-1", "hj-sample-2"] }, mediaLabel: "Rotating 2 photos", captionY: 20, font: "typewriter", color: "auto" }),
  ].map((x) => jobView({ ...x, minutes: macMinutes(x.n) }, { beat: sampleBeat(now), now }));
}

export function sampleOverview(now = Date.now()) {
  return { sample: true, drive: { ok: true }, cloud: false, mode: "mac", worker: workerView(sampleBeat(now), { at: now - 60000, ok: true, status: 200 }, now), songs: SONGS, jobs: sampleJobs(now), reviewCount: RECIPES.length,
    ...sampleBanks() };
}

export function sampleStock(now = Date.now()) {
  return stockView({ at: now - 5 * 3600000, songs: { touchme: { vibe: 112, "movie-card": 64 }, medaseubody: { vibe: 41, "movie-card": 18 } }, moments: 450, vibes: 160 }, SONGS, 2);
}

export function sampleScores() {
  const d = [];
  let at = 1;
  const add = (n, choice, o) => { for (let i = 0; i < n; i++) d.push({ choice, song: "touchme", at: at++, ...o, reason: choice === "reject" ? o.reason || REASONS[i % REASONS.length].key : "" }); };
  add(14, "approve", { style: "movie-card", variant: "serif", hook: "let-go", grade: "warm-film" });
  add(3, "reject", { style: "movie-card", variant: "serif", hook: "let-go", grade: "warm-film", reason: "clip" });
  add(9, "approve", { style: "vibe-bigword", variant: "glow", hook: "pov-her", grade: "cold-film" });
  add(6, "reject", { style: "vibe-bigword", variant: "glow", hook: "pov-her", grade: "cold-film" });
  add(6, "approve", { style: "movie-dialogue", hook: "quote", grade: "night-blue" });
  add(1, "reject", { style: "movie-dialogue", hook: "quote", grade: "night-blue", reason: "text" });
  add(5, "approve", { style: "vibe-wall", variant: "plain", hook: "our-song", grade: "night-blue" });
  add(1, "reject", { style: "vibe-wall", variant: "plain", hook: "our-song", grade: "night-blue", reason: "timing" });
  /* 2 Dec 2026: Mac mini edits, by model, reference (made-up ids) and film */
  add(4, "approve", { style: "movie-dialogue", variant: "ae-opus5", model: "opus5", ref: "7000000000000000001", film: "the-notebook-2004-1" });
  add(1, "reject", { style: "movie-dialogue", variant: "ae-opus5", model: "opus5", ref: "7000000000000000002", film: "a-made-up-film-2010", reason: "dark" });
  add(2, "approve", { style: "movie-dialogue", variant: "ae-fable5", model: "fable5", ref: "7000000000000000001", film: "a-made-up-film-2010" });
  add(2, "reject", { style: "movie-dialogue", variant: "ae-fable5", model: "fable5", ref: "7000000000000000002", film: "the-notebook-2004-1", reason: "timing" });
  /* 2 Dec 2026: typed reasons (reject) and an optional note on approve; made-up words */
  add(1, "reject", { style: "movie-dialogue", model: "fable5", ref: "7000000000000000002", film: "a-made-up-film-2010", reason: "note", note: "At 0:09 the song comes in before she finishes her line, and the last shot is too dark." });
  add(1, "approve", { style: "movie-dialogue", model: "opus5", ref: "7000000000000000001", film: "the-notebook-2004-1", note: "The pause before the drop is perfect." });
  const ev = [];
  const page = (content, views, taps) => { for (let i = 0; i < views; i++) ev.push({ src: "edits", type: "view", content, page: "touchme" }); for (let i = 0; i < taps; i++) ev.push({ src: "edits", type: "click", target: "spotify", content, page: "touchme" }); };
  page("lovecore.edits", 140, 31);
  page("filmlines", 96, 12);
  return scoresView(d, ev);
}

/* 3 Dec 2026: Ready to post (netlify/lib/posts.mjs), made up. No video.
   5 Dec 2026 (style banks): three made-up styles (Movie edits 1 with 7 ready, Movie edits 2 with 2 ready so it shows
   as low, Movie edits 3 retired), three made-up pages (the handles are example_page and example_page_two; never a real
   handle), one unsorted edit, one taken and waiting for "Saved? Yes", one upload on its way. */
const SAMPLE_PRESETS = [
  { id: "psample01", family: "movie", name: "Movie edits 1", fields: { mood: "heartbreak", genre: "romance", editStyle: "dialogue", styles: ["movie-dialogue"], couple: true }, threshold: 5, retired: false },
  { id: "psample02", family: "movie", name: "Movie edits 2", fields: { mood: "sensual", genre: "romance", editStyle: "dialogue", styles: ["movie-glow"], couple: true }, threshold: 5, retired: false },
  { id: "psample03", family: "movie", name: "Movie edits 3", fields: { mood: "heartbreak", genre: "drama", editStyle: "lyric", styles: ["movie-lyric"], caption: "lyrics", couple: true }, threshold: 5, retired: true },
];
const SAMPLE_PAGES = [
  /* 7 Dec 2026 (Accounts): an account group of three (TikTok, Instagram, YouTube) handling two styles (made-up handles) */
  { id: "pgsample01", family: "movie", styles: ["movie", "stock"], name: "Sample Fan Page", tiktok: "example_page", instagram: "example_page", youtube: "example_page", runBy: "Luke", retired: false },
  /* 5 Dec 2026 (warming up): its Instagram is still warming up, so its edits only wait for TikTok */
  { id: "pgsample02", family: "movie", name: "Second Sample Page", tiktok: "example_page_two", instagram: "example_page_two", warming: ["instagram"], runBy: "Lilian", retired: false },
  { id: "pgsample03", family: "movie", name: "Old Sample Page", tiktok: "", instagram: "", runBy: "Luke", retired: true },
  /* 7 Dec 2026 (Make rework): one page per group, so every bank has somewhere to go (made-up handles) */
  /* 8 Dec 2026 (three accounts per niche): these two are complete niches, so the sample shows complete niches and one
     missing its YouTube channel (pgsample02) */
  { id: "pgsample04", family: "stock", name: "Sample Bad Girl Page", tiktok: "example_page_three", instagram: "example_page_three", youtube: "example_page_three", runBy: "Lilian", retired: false },
  { id: "pgsample05", family: "lines", name: "Sample BR Page", tiktok: "example_page_four", instagram: "example_page_four", youtube: "example_page_four", runBy: "Luke", retired: false },
];
const stamp = (o) => ({ ...o, createdAt: "2026-12-01T12:00:00.000Z", updatedAt: "2026-12-01T12:00:00.000Z" });
export const samplePresets = () => SAMPLE_PRESETS.map(stamp);
export const samplePages = () => SAMPLE_PAGES.map(stamp);
const FILMS = [["the-notebook-2004-1", "heartbreak", "Touch Me", "touchme"], ["one-tree-hill-s08e04-we-all-fall-down", "sensual", "Me Dá Seu Body", "medaseubody"]];
/* the post records the sample's banks are counted from. 7 Dec 2026 (Make rework): filed by their style alone: 10 Movie
   edits (one from before styles, no preset, filed all the same), 2 Female power (English) (low: under 5), 1 Female power (Brazil) */
function sampleRecords(now) {
  const out = [];
  const add = (id, mins, f, presetId, style = "movie-dialogue") => out.push({ name: id, state: "ready", fileName: neutralName(now - mins * 60000), size: 26000000 + mins * 1000, chunks: 9, sha256: "0".repeat(64),
    song: f[3], style, line: recipeLine({ style, film: f[0], tone: f[1] }), film: f[0], tone: f[1], readyAt: now - mins * 60000, preview: "", presetId });
  add("touchme__movie-dialogue__s901", 25, FILMS[0], "psample01");
  add("medaseubody__movie-dialogue__s902", 190, FILMS[1], "psample02");
  for (let i = 0; i < 6; i++) add("touchme__movie-dialogue__s91" + i, 40 + i * 30, FILMS[0], "psample01");
  add("medaseubody__movie-glow__s920", 70, FILMS[1], "psample02", "movie-glow");
  add("touchme__movie-dialogue__s930", 400, FILMS[0], null);
  add("loveyou__stock-badgirl__s960", 55, ["", "sexy", "Love you", "loveyou"], null, "stock-badgirl");
  add("loveyou__stock-badgirl__s961", 95, ["", "sexy", "Love you", "loveyou"], null, "stock-badgirl");
  add("gp__gp-line__s970", 35, ["", "", "", ""], null, "gp-line");
  return out;
}
export function sampleBanks() {
  const presets = samplePresets();
  const counts = B.readyCounts(sampleRecords(Date.now()), presets), groups = B.groupsFrom(null, presets);
  const lows = new Set(B.lowFrom(groups, counts).map((x) => x.group));
  return { families: B.FAMILIES, groups: groups.map((g) => ({ ...g, hint: (GROUPS.find((x) => x.key === g.key) || {}).hint || "", ready: counts[g.key] || 0, low: lows.has(g.key) })),
    presets: B.presetsView(presets, counts), low: B.lowFrom(groups, counts) };
}
export function sampleLow() { return sampleBanks().low.map((x) => ({ id: "low:" + x.group, text: x.text })); }
export function sampleSetup() {
  const side = sampleBanks();
  return { families: side.families, groups: side.groups, presets: side.presets, pages: samplePages().map(B.pageRead), posters: B.POSTERS.slice(), defaultThreshold: B.DEFAULT_THRESHOLD };
}
export function samplePosts(now = Date.now()) {
  const presets = samplePresets(), recs = sampleRecords(now);
  const titles = { touchme: "Touch Me", medaseubody: "Me Dá Seu Body" };
  const view = (r) => {
    const p = B.presetFor(r, presets), g = B.groupOf(r, presets);
    return { id: r.name, fileName: r.fileName, size: r.size, chunks: r.chunks, chunk: CHUNK_BYTES, sha256: r.sha256, song: r.song, title: titles[r.song] || (r.style === "gp-line" ? "Female power (Brazil) line" : r.song), line: r.line, film: r.film, tone: r.tone,
      readyAt: r.readyAt, preview: false, presetId: p ? p.id : null, presetName: groupLabel(g) || "Not sorted", family: g, group: g, groupLabel: groupLabel(g), ...(B.isHers(r) ? { hers: true } : {}) };
  };
  const counts = B.readyCounts(recs, presets), groups = B.groupsFrom(null, presets);
  titles.loveyou = "Love you";
  /* 5 Dec 2026 (hold until posted everywhere): the held edits, each worked out by the real rule (posts.mjs heldView)
     from the SAME made-up records and sightings as Posted and Farm Home (review: they told different stories) */
  const { held: heldRecs, seen } = sampleHeld(now);
  const pages = samplePages(), pageOf = (id) => pages.find((p) => p.id === id);
  return {
    items: recs.sort((a, b) => b.readyAt - a.readyAt).map(view),
    banks: B.banksFrom(groups, counts), groups,
    /* 8 Dec 2026 (Accounts v3): every made-up held edit was taken by a person to post by hand (byHand, as GET posts says) */
    taken: heldRecs.sort((a, b) => b.taken.at - a.taken.at).map((r) => ({ ...heldView(r, presets, titles, pageOf(r.taken.page), seen, now), byHand: true })),
    saving: [], coming: 1, chunk: CHUNK_BYTES, confirmMinutes: CONFIRM_MS / 60000, now,
    low: B.lowFrom(groups, counts), pages: samplePages().filter((p) => !p.retired).map(B.pageOut), posters: B.POSTERS.slice(),
    /* 11 Dec 2026: the same as GET posts: her edit waits (no sample niche gets hers), and the upload's categories */
    ...(recs.some(B.isHers) && !samplePages().some((p) => !p.retired && B.getsHers(p)) ? { hersLine: B.HERS_NONE } : {}),
    uploadKinds: OWN_KINDS.map((k) => ({ key: k.key, label: k.label })),
  };
}

/* review, 5 Dec 2026: ONE made-up set of held edits for Ready to post, Posted and Farm Home, so each held card matches
   its Posted item and its red line. Each record carries its take (with the snapshot of platforms) and the take row. */
const SONG_OF = { touchme: FILMS[0], medaseubody: FILMS[1] };
function sampleHeld(now) {
  const H = 3600000;
  const pages = samplePages(), pageOf = (id) => pages.find((p) => p.id === id);
  /* 7 Dec 2026 (Accounts): Sample Fan Page's YouTube was added after most of these were taken, so only the one with
     yt waits for YouTube too (a take waits for what its group posted on when it was taken) */
  const one = (n, pageId, by, hours, presetId, song, o = {}) => {
    const pg = pageOf(pageId), f = SONG_OF[song], yt = !!o.yt;
    delete o.yt;
    return { name: song + "__movie-dialogue__s94" + n, state: "taken", style: "movie-dialogue", fileName: neutralName(now - (hours + 1) * H), size: 25800000 + n, chunks: 9, sha256: "0".repeat(64), song,
      line: recipeLine({ style: "movie-dialogue", film: f[0], tone: f[1] }), film: f[0], tone: f[1], readyAt: now - (hours + 1) * H, presetId,
      taken: { page: pg.id, pageName: pg.name, family: "movie", by, at: now - hours * H, platforms: B.livePlatforms(pg).filter((pl) => yt || pl !== "youtube") }, ...o };
  };
  const held = [
    /* not posted yet, 2 h (Second Sample Page: its Instagram is warming up, so it waits for TikTok only) */
    one(0, "pgsample02", "Lilian", 2, "psample01", "touchme"),
    /* posted on Instagram, waiting for TikTok */
    one(1, "pgsample01", "Luke", 30, "psample01", "touchme"),
    /* said saved ("Saved to your phone? Yes"), still held */
    one(2, "pgsample01", "Lilian", 1, "psample01", "touchme", { state: "confirming", confirmedAt: now - 40 * 60000, confirmUntil: now - 38 * 60000, yt: true }),
    /* red: posted on TikTok, nothing on Instagram 48 h after the take */
    one(3, "pgsample01", "Luke", 50, "psample01", "touchme"),
    /* posted on Instagram; on TikTok the page posted that day, video not matched (light green: not posted, so held) */
    one(4, "pgsample01", "Luke", 100, "psample01", "touchme"),
    /* red: 60 h, nothing seen (a bot did look) */
    one(5, "pgsample02", "Lilian", 60, "psample02", "medaseubody"),
    /* red: and nobody has checked since it was taken */
    one(6, "pgsample02", "Lilian", 49, "psample01", "touchme"),
  ];
  const at = (r) => Number(r.taken.at);
  const sight = (r, platform, match, hoursAgo, o = {}) => ({ page: r.taken.page, platform, match, edit: match === "exact" ? r.name : "", url: "", day: B.spDayOf(at(r)),
    bot: platform === "tiktok" ? "Kevin" : "Steve", at: now - hoursAgo * H, note: "", ...o });
  const seen = [
    sight(held[1], "instagram", "exact", 25, { url: "https://www.instagram.com/reel/EXAMPLE0001/" }),
    sight(held[3], "tiktok", "exact", 40, { url: "https://www.tiktok.com/@example_page/video/0000000000000000003" }), sight(held[3], "instagram", "none", 20),
    sight(held[4], "tiktok", "day", 30), sight(held[4], "instagram", "exact", 90, { url: "https://www.instagram.com/reel/EXAMPLE0004/" }),
    /* Kevin looked at Second Sample Page 55 h ago (after s945's take, before s946's: nobody has checked since s946) */
    sight(held[5], "tiktok", "none", 55),
  ];
  return { held, seen };
}

/* Posted (tracking), made up: every state at once. Each item is worked out by the real rule (B.trackView) from its own
   made-up sightings, so the sample can never show a state the server wouldn't. 5 Dec 2026 (review): the held items ARE
   the Ready to post sample's held edits (sampleHeld); two more have left HQ (posted everywhere; a page with no handle). */
export function sampleTracking(now = Date.now()) {
  const H = 3600000;
  const pages = samplePages();
  const [fan, , old] = ["pgsample01", "pgsample02", "pgsample03"].map((id) => pages.find((p) => p.id === id));
  const day = (ms) => B.spDayOf(ms);
  const presetName = () => groupLabel("movie"); /* 7 Dec 2026 (Make rework): a take is named by its group */
  const titleOf = (song) => SONG_OF[song][2];
  const list = [];
  const { held, seen: heldSeen } = sampleHeld(now);
  for (const r of held) {
    const page = pages.find((p) => p.id === r.taken.page);
    const row = { edit: r.name, presetId: r.presetId, presetName: presetName(r.presetId), family: "movie", page: page.id, pageName: page.name, by: r.taken.by, at: r.taken.at,
      platforms: r.taken.platforms, song: r.song, title: titleOf(r.song), film: r.film, scene: "", line: r.line, caption: "", seconds: 31, back: null };
    list.push({ page, item: B.trackView(row, page, heldSeen, now, r.state) });
  }
  const row = (n, page, hours, presetId, by, f = FILMS[0]) => ({ edit: f[3] + "__movie-dialogue__s95" + n, presetId, presetName: presetName(presetId), family: "movie",
    page: page.id, pageName: page.name, by, at: now - hours * H, platforms: B.livePlatforms(page).filter((pl) => pl !== "youtube"), song: f[3], title: f[2], film: f[0], scene: "", line: recipeLine({ style: "movie-dialogue", film: f[0], tone: f[1] }), caption: "", seconds: 31, back: null });
  const seen = (r, platform, match, hoursAgo, o = {}) => ({ page: r.page, platform, match, edit: match === "exact" ? r.edit : "", url: "", day: day(r.at), bot: platform === "tiktok" ? "Kevin" : "Steve", at: now - hoursAgo * H, note: "", ...o });
  /* posted on both (green): posted everywhere, moved to 3 Used */
  const c = row(3, fan, 30, "psample02", "Luke", FILMS[1]);
  list.push({ page: fan, item: B.trackView(c, fan, [seen(c, "tiktok", "exact", 4, { url: "https://www.tiktok.com/@example_page/video/0000000000000000002" }), seen(c, "instagram", "exact", 5, { url: "https://www.instagram.com/reel/EXAMPLE0002/" })], now, "used") });
  /* a page with no handle: nothing to check */
  const h = row(8, old, 12, "psample01", "Luke");
  list.push({ page: old, item: B.trackView(h, old, [], now, "used") });
  const counts = { downloaded: 0, posted: 0, day: 0, missing: 0, nohandle: 0 };
  for (const x of list) counts[x.item.state]++;
  const check = (bot, hoursAgo, match) => ({ day: day(now - hoursAgo * H), match, bot, at: now - hoursAgo * H });
  const checks = { pgsample01: { tiktok: check("Kevin", 4, "exact"), instagram: check("Steve", 20, "none"), youtube: null }, pgsample02: { tiktok: check("Kevin", 55, "none"), instagram: null }, pgsample03: { tiktok: null, instagram: null } };
  return {
    now, today: B.spDayOf(now), days: 30, counts, groups: GROUPS.map((g) => ({ key: g.key, label: g.label })),
    pages: pages.map((p) => ({ ...B.pageOut(p), retired: !!p.retired, checks: checks[p.id], items: list.filter((x) => x.page.id === p.id).map((x) => x.item).sort((m, n) => n.at - m.at) })),
  };
}

/* 5 Dec 2026 (red messages): Social Farm's Home lines for the sample's red held edits, by the real rule */
export function sampleRed(now = Date.now()) { return B.redLinesFrom(sampleTracking(now)); }
