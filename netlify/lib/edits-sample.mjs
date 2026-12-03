/* MADE-UP edits for /hq?sample=1 (25 Nov 2026): Social Farm › Edits without Drive. Nothing here is real,
   nothing is read from Google and nothing is saved. There is no video in the sample (footage never goes
   in this repo): the review cards show a blank frame with the recipe. */
import { CHUNK_BYTES, CONFIRM_MS, neutralName } from "./posts.mjs";
import { REASONS, jobView, macMinutes, recipeLine, scoresView, stockView, workerView } from "./edits.mjs";

/* 3 Dec 2026 (Make overhaul): + Love you, so Make shows a song greyed out by the mood */
const SONGS = [{ slug: "loveyou", title: "Love you" }, { slug: "medaseubody", title: "Me Dá Seu Body" }, { slug: "touchme", title: "Touch Me" }];

/* 26 Nov 2026: two dialogue scenes on top (film = the renderer's film slug; the hook texts are made up). */
const RECIPES = [
  { style: "movie-dialogue", tone: "heartbreak", film: "the-notebook-2004-1", scene: "the-notebook-2004-1/s003", grade: "night-blue", hook: { id: "quote", text: "“made-up line from the scene”" }, clips: ["the-notebook-2004-1/s003"], seconds: 31 },
  { style: "movie-dialogue", tone: "sensual", film: "one-tree-hill-s08e04-we-all-fall-down", scene: "one-tree-hill-s08e04-we-all-fall-down/s011", grade: "golden", hook: { id: "late-night", text: "when it's just us" }, clips: ["one-tree-hill-s08e04-we-all-fall-down/s011"], seconds: 31 },
  { style: "movie-card", variant: "serif", grade: "warm-film", hook: { id: "let-go", text: "Having to let go of the person you love..." }, clips: ["m043", "m072", "m012", "m118"], opener_text: "Thank you." },
  { style: "vibe-bigword", variant: "glow", grade: "cold-film", hook: { id: "pov-her", text: "pov: she's the one" }, clips: ["s011", "s019", "s004"] },
  { style: "vibe-wall", variant: "plain", grade: "night-blue", hook: { id: "our-song", text: "our song" }, clips: ["s022", "s002"] },
  { style: "vibe-bigword", variant: "neon", grade: "lilac", hook: { id: "in-love-again", text: "falling in love again" }, clips: ["s031", "s017", "s008"] },
  { style: "movie-card", variant: "caps", grade: "golden", hook: { id: "before-after", text: "Me before / Me after" }, clips: ["m101", "m055", "m009"] },
  { style: "vibe-mixed", variant: "plain", grade: "red", hook: { id: "send-this", text: "send this to them" }, clips: ["s040", "s013"] },
];

export function sampleReview(now = Date.now()) {
  return RECIPES.map((r, i) => {
    const recipe = { seconds: 15, ...r, id: "s" + (900 + i), song: i % 3 === 2 ? "medaseubody" : "touchme", lang: "en" };
    const id = recipe.song + "__" + recipe.style + "__" + recipe.id;
    return { id, createdTime: new Date(now - i * 7 * 60000).toISOString(), file: { id: "sample-file-" + i, size: 9000000 }, preview: null, recipe, line: recipeLine(recipe) };
  });
}

/* 2 Dec 2026: the Mac mini makes the edits (made-up heartbeat: online, on a job, Claude's login fine). */
const sampleBeat = (now) => ({ name: "mac-mini", at: now - 12000, job: "jsample3", done: 3, total: 10, note: "", ae: true, stream: true, lanes: 2, claudeLoginDays: 29, claudeLoginExpires: "2026-12-31",
  styles: ["dialogue", "lyric"], library: { romance: { films: 14, freeTonight: 9 }, drama: { films: 6, freeTonight: 3 } } });

export function sampleJobs(now = Date.now()) {
  const j = (id, mins, o) => ({ id, for: "mac", model: "opus5", song: "touchme", styles: ["movie-dialogue"], lang: "en", seconds: 31, tone: "", footage: "romance", couple: true, edits: [], error: "", createdAt: new Date(now - mins * 60000).toISOString(), ...o });
  return [
    j("jsample4", 1, { n: 4, total: 4, done: 0, state: "waiting", tone: "heartbreak", model: "fable5" }),
    /* 3 Dec 2026 (Make overhaul): a Song only job that ran short, with the Mac's notes (one red, one yellow) */
    j("jsample6", 90, { n: 5, total: 5, done: 3, state: "done", styles: ["movie-lyric"], mood: "heartbreak", tone: "heartbreak", genre: "drama", footage: "all", editStyle: "lyric", caption: "lyrics", songMoods: ["heartbreak", "sensual"],
      error: "Made 3 of 5: no unused drama film left tonight.", notes: [{ level: "red", text: "Made 3 of 5: no unused drama film left tonight.", at: now - 80 * 60000 }, { level: "yellow", text: "Add films: drama is running out.", at: now - 80 * 60000 }] }),
    j("jsample3", 3, { n: 10, total: 10, done: 3, state: "rendering", model: "half", note: "rendering edit 4" }),
    j("jsample2", 40, { n: 2, total: 2, done: 0, state: "claimed", song: "medaseubody" }),
    j("jsample5", 120, { n: 3, total: 3, done: 1, state: "cancelled", worker: "mac-mini", stopping: false, edits: ["touchme__movie-dialogue__s900"] }), /* 2 Dec 2026: cancel */
    j("jsample1", 300, { n: 10, total: 10, done: 8, state: "done", error: "Made 8 of 10: two failed the checks", styles: ["movie-glow"] }),
    j("jsample0", 1500, { n: 6, total: 6, done: 0, state: "failed", error: "After Effects didn't answer three times" }),
  ].map((x) => jobView({ ...x, minutes: macMinutes(x.n) }, { beat: sampleBeat(now), now }));
}

export function sampleOverview(now = Date.now()) {
  return { sample: true, drive: { ok: true }, cloud: false, mode: "mac", worker: workerView(sampleBeat(now), { at: now - 60000, ok: true, status: 200 }, now), songs: SONGS, jobs: sampleJobs(now), reviewCount: RECIPES.length };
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

/* 3 Dec 2026: Ready to post (netlify/lib/posts.mjs), made up: two edits uploaded by the Mac, one on its way. No video. */
export function samplePosts(now = Date.now()) {
  const p = (id, mins, film, tone, title) => ({ id, fileName: neutralName(now - mins * 60000), size: 26000000 + mins * 1000, chunks: 9, chunk: CHUNK_BYTES, sha256: "0".repeat(64),
    song: id.split("__")[0], title, line: recipeLine({ style: "movie-dialogue", film, tone }), film, tone, readyAt: now - mins * 60000, preview: false });
  return {
    items: [p("touchme__movie-dialogue__s901", 25, "the-notebook-2004-1", "heartbreak", "Touch Me"), p("medaseubody__movie-dialogue__s902", 190, "one-tree-hill-s08e04-we-all-fall-down", "sensual", "Me Dá Seu Body")],
    saving: [], coming: 1, chunk: CHUNK_BYTES, confirmMinutes: CONFIRM_MS / 60000, now,
  };
}
