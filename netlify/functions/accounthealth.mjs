/* Daily account-health check (18 Nov 2026). 10:30 São Paulo (13:30 UTC), after the morning
   numbers. It reads what is already on the desk and the stored Instagram copy, then posts to
   the owning bot only when that account's health changed. It does not call Meta or Instagram,
   does not read a mailbox, and does not delete, appeal or post anything. */
import { getStore } from "@netlify/blobs";
import { expireMetrics } from "../lib/shorts-metrics.mjs";
import { runAccountHealth } from "../lib/account-health.mjs";
import * as S from "../lib/staff.mjs";
import { BOTS } from "../lib/offhq.mjs";

export default async () => {
  const now = Date.now();
  const desk = getStore({ name: "staff", consistency: "strong" });
  const ig = getStore({ name: "instagram", consistency: "strong" });
  if (!BOTS.closed) try {
    const r = await runAccountHealth({ desk, ig, now, roster: await S.getRoster(desk) });
    const who = r.sent.map((s) => `${s.to} ${s.platform}`).join(", ");
    console.log(`account health ${r.report.today}: ${r.sent.length} note${r.sent.length === 1 ? "" : "s"}${who ? " (" + who + ")" : ""}`);
  } catch (e) {
    console.error("account health failed", e?.name || e);
  }
  // Expire only derived observations, including during gaps in publishing.
  try { await expireMetrics(getStore({name:"edits",consistency:"strong"}),now); }
  catch { console.error("Shorts count expiry failed"); }
};

export const config = { schedule: "30 13 * * *" }; /* HEALTH_SCHEDULE in account-health.mjs: 10:30 São Paulo */
