/* What is waiting on Luke, loaded the same way everywhere (18 Nov 2026, handoff bug 1).
   needsDesk() = the desk (S.loadDesk) + his open Yes/No/Edit cards (live and held) + the account health
   report from the same inputs as the board (stored Instagram copy, song-page builds).
   S.waitingOnLuke on it is the ONE list: Home's "2 questions · 3 notifications", the red number on the Home
   tab, the app badge, the push alerts and the needs_you tool. Reads only.
   29 Nov 2026 (Home, Luke: "questions from fans should be removed"): Instagram comments are no longer loaded
   here. The Instagram store (o.ig) is still passed on, for the account health report only. */
import * as S from "./staff.mjs";
import * as C from "./action-cards.mjs";
import { loadReport } from "./account-health.mjs";
import { readOnce } from "./read-once.mjs";

export async function healthReport(store, now, { ig, builds } = {}) {
  /* 30 Nov 2026 (HQ speed): the report's own reads start while the song pages are still being read */
  const b = builds != null ? builds : S.songPages(store, now).catch(() => []);
  return loadReport({ store, ig: ig || null, now, builds: b });
}

/* o.desk: an already-loaded desk; o.auto / o.report: already computed (the board has both).
   30 Nov 2026 (HQ speed): the desk, the cards and the health report are read side by side (the cards and the
   report waited for the whole desk), through a view that reads each blob once for THIS call only
   (netlify/lib/read-once.mjs: the song pages and the desk both read the messages). Nothing is kept after it. */
export async function needsDesk(store, now, o = {}) {
  const view = o.desk ? store : readOnce(store);
  const deskP = o.desk ? Promise.resolve(o.desk) : S.loadDesk(view, now);
  const [desk, auto, report] = await Promise.all([
    deskP,
    o.auto !== undefined ? o.auto : C.boardAuto(view, now, deskP).catch(() => null),
    o.report !== undefined ? o.report : healthReport(view, now, { ig: o.ig, builds: o.builds }).catch(() => null),
  ]);
  return { ...desk, lukeCards: auto ? [...(auto.needsYou || []), ...(auto.held || [])] : [], health: report || null };
}

/* the made-up desk, with the made-up cards and health (?sample=1). No store is opened. */
export async function sampleNeedsDesk(now) {
  const { sampleDesk } = await import("./staff-sample.mjs");
  const { sampleReport } = await import("./account-health.mjs");
  const auto = C.sampleAuto(now);
  return { ...sampleDesk(now), lukeCards: [...(auto.needsYou || []), ...(auto.held || [])], health: sampleReport(now) };
}
