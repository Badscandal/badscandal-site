/* HQ pushes Laura each fan-page video when it is due (10 Dec 2026; Luke approved: her polling got the YouTube channels
   flagged). Every 5 minutes on the published site: gives each newly ready edit its release time, sends ONE Desk push
   (kind "upload") when that time passes, one more after 30 minutes without upload_done, and 30 minutes after that marks
   it red and tells Luke once. Logic: netlify/lib/uploads.mjs releaseTick + netlify/lib/yt-release.mjs.
   Nothing here talks to YouTube, TikTok or Instagram; the farm's own schedule is not touched. */
import { getStore } from "@netlify/blobs";
import { releaseTick } from "../lib/uploads.mjs";
import * as S from "../lib/staff.mjs";

export default async () => {
  const now = Date.now();
  const desk = getStore({ name: "staff", consistency: "strong" });
  const edits = getStore({ name: "edits", consistency: "strong" });
  try {
    const roster = await S.getRoster(desk).catch(() => S.DEFAULT_ROSTER);
    const r = await releaseTick(edits, desk, now, { roster, fetchImpl: globalThis.fetch });
    if (r.planned || r.pushed || r.repushed || r.red || r.off) console.log(`yt release: ${r.planned} planned, ${r.pushed} pushed, ${r.repushed} pushed again, ${r.red} red${r.red ? (r.told ? " (Luke told)" : " (telling Luke failed, next run)") : ""}${r.off ? ", " + r.off + " not delivered (no Desk push address saved)" : ""}${r.next && r.next.length ? ", next " + r.next.map((t) => new Date(t).toISOString()).join(" ") : ""}`);
  } catch (e) {
    console.error("yt release failed", e && e.name ? e.name : "Error");
  }
};

export const config = { schedule: "*/5 * * * *" };
