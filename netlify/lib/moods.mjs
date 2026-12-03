/* Song -> moods: THE table (3 Dec 2026, Make overhaul; design mac-worker/MAKE-OVERHAUL.md section 2.1).

   Make asks the mood first and the mood limits the songs. The page (through /api/edits/overview), the server's
   checks (netlify/lib/edits.mjs validateJob) and every job (`songMoods`, stamped by createJob) read this one table.
   The Mac mini keeps a mirror for old jobs (mac-worker/worker/moods.json): change both in the same sitting.

   A song with no entry can't be made. A new song gets its moods here, in the same change as anything else about it:
   without a rule any mood could go with any song, which is how Love You got heartbreak edits on 2 Dec 2026. */

export const MOODS = [
  { key: "sensual", label: "Sensual", hint: "slow, close, warm" },
  { key: "sexy", label: "Sexy", hint: "bold, hot, confident" },
  { key: "heartbreak", label: "Heartbreak", hint: "sad, longing, gone" },
];

/* Luke, 3 Dec 2026: "love you and heartbreak dont work super off vibe" */
export const SONG_MOODS = {
  loveyou: ["sensual", "sexy"], // never heartbreak
  touchme: ["heartbreak", "sensual"],
};

const own = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);

/* the song's moods (a copy), [] for a song with no entry */
export function songMoods(slug) { return own(SONG_MOODS, slug) ? SONG_MOODS[slug].slice() : []; }
export function moodFits(slug, mood) { return songMoods(slug).includes(mood); }

/* "sensual or sexy only" / "no moods set yet" (the grey song's reason on Make) */
export function moodWords(slug) {
  const list = songMoods(slug);
  if (!list.length) return "no moods set yet";
  return (list.length === 1 ? list[0] : list.slice(0, -1).join(", ") + " or " + list[list.length - 1]) + " only";
}

/* "Love You is sensual or sexy only, not heartbreak." (the server's 400) */
export function moodRefusal(title, slug, mood) {
  return title + " is " + moodWords(slug) + ", not " + String(mood) + ".";
}
