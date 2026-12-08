/* 8 Dec 2026 (the bots' round 3). Luke: "can we make sure their MCP has full access to see everything too". The bots
   asked to review the Social Farm screens themselves, and HQ's login is Luke's and Lilian's only. So the connector gets
   ONE read-only tool, social_farm, that hands any bot what Social Farm shows as text: the account groups (handles,
   genre, who runs them, posts a day, warming up, the bot's access, today's slots, open issues, when the bots last
   checked), the approved edits in each bank, the held edits (who took them, for which group, when, saved or not, each
   platform's state, when it turns overdue) and the account numbers HQ has.
   Nothing here writes. Times are São Paulo, said as "Mon 7 Dec 17:01 SP". */
import * as B from "./banks.mjs";
import * as P from "./posts.mjs";
import * as U from "./uploads.mjs";
import { groupLabel } from "./edits.mjs";
import { StaffError } from "./staff.mjs";

const PL = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
const STATUSES = ["all", "ready", "waiting", "accounts"];
const READY_MAX = 30;

export function spWords(ms) {
  const d = new Date(Number(ms));
  if (!ms || isNaN(d.getTime())) return "";
  const f = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).forEach((x) => { f[x.type] = x.value; });
  return `${f.weekday} ${f.day} ${f.month} ${f.hour}:${f.minute} SP`;
}
const plOf = (v) => {
  const p = String(v || "").trim().toLowerCase();
  if (!p) return "";
  if (!PL[p]) throw new StaffError("platform: tiktok, instagram or youtube (or leave it out for all). Nothing was read.");
  return p;
};

/* one account group, as Accounts shows it */
function groupOut(p, up, checked) {
  const styles = B.stylesOf(p);
  const warm = B.warmingOf(p);
  const st = (up && up[p.id]) || {};
  const ck = (checked && checked[p.id]) || {};
  const platforms = {};
  for (const pl of B.PLATFORMS) {
    if (!p[pl]) continue;
    const s = st[pl] || {};
    const acc = B.accessOf(p, pl);
    platforms[pl] = {
      handle: "@" + p[pl],
      warming_up: warm.includes(pl),
      uploads_by: U.ON.includes(pl) ? U.UPLOAD_BOT[pl] : "a person, by hand (the bots don't upload here yet)",
      posts_a_day: U.freqOf(p, pl) || 0,
      ...(s.notSet ? { posts_a_day_not_set: true } : {}),
      status: s.text || "",
      tone: s.tone || "neu",
      ...(s.shortText && s.need ? { approved_vs_needed: s.shortText } : {}),
      ...(pl === "youtube" ? { access: acc.state || "none", ...(acc.role ? { role: acc.role } : {}), ...(acc.device ? { device: acc.device } : {}) } : {}),
      issues: (s.issues || []).map((i) => ({ type: i.label, tone: i.tone, by: i.by, note: i.note, pauses_uploads: i.tone === "bad" })),
      last_checked: ck[pl] ? spWords(ck[pl]) : "never",
    };
  }
  return {
    id: p.id, name: p.name,
    label: [p.name, styles.map(groupLabel).filter(Boolean).join(" / "), p.runBy ? "run by " + p.runBy : ""].filter(Boolean).join(" · "),
    genres: styles.map(groupLabel).filter(Boolean), run_by: p.runBy || "", platforms,
  };
}

/* a held edit (taken, saved or not, until posted everywhere) */
function heldOut(it) {
  const plats = Array.isArray(it.platforms) ? it.platforms : [];
  const waiting = plats.filter((x) => x.state !== "posted");
  const overdue = plats.some((x) => x.state === "missing");
  return {
    id: it.id, song: it.title || it.song || "", line: it.line || "", group: it.groupLabel || "",
    taken_by: it.by || "", for_group: it.pageName || "", taken_at: spWords(it.takenAt),
    saved_to_a_phone: !!it.saved,
    platforms: plats.map((x) => ({ platform: x.label, state: x.state, words: x.words, ...(x.url && /^https:\/\//.test(x.url) ? { url: x.url } : {}) })),
    ...(overdue ? { overdue: true } : waiting.length && it.takenAt ? { overdue_from: spWords(Number(it.takenAt) + B.RED_MS) } : {}),
    status: it.held || "",
  };
}

export async function farmView(store, now, opts = {}) {
  const platform = plOf(opts.platform);
  const status = String(opts.status || "all").trim().toLowerCase();
  if (!STATUSES.includes(status)) throw new StaffError("status: all, ready, waiting or accounts. Nothing was read.");
  const pages = (await B.readPages(store)).filter((p) => !p.retired);
  const [posts, up] = await Promise.all([P.listPosts(store, now, opts.titles || {}), U.accountsNow(store, now, pages).catch(() => null)]);
  const out = { now_sao_paulo: spWords(now), read_only: true, shown_on: "badscandal.com/hq › Social Farm (Post and Accounts)" };

  if (status === "all" || status === "accounts") {
    let groups = pages.map((p) => groupOut(p, up && up.pages, up && up.checked));
    if (platform) groups = groups.filter((g) => g.platforms[platform]);
    out.account_groups = groups;
    const notSet = [];
    for (const g of groups) for (const [pl, x] of Object.entries(g.platforms)) if (x.posts_a_day_not_set) notSet.push(g.name + " on " + PL[pl]);
    if (notSet.length) out.posts_a_day_not_set = notSet.join("; ") + ": nothing is uploaded there until Luke or Lilian sets it in Accounts › Edit.";
  }
  if (status === "all" || status === "ready") {
    out.ready_to_post = {
      banks: (posts.banks || []).map((b) => ({ group: b.name, ready: b.ready, ...(b.low ? { low: true } : {}) })),
      newest: (posts.items || []).slice(0, READY_MAX).map((it) => ({ id: it.id, song: it.title || it.song || "", line: it.line || "", group: it.groupLabel || "", ready_since: spWords(it.readyAt) })),
      ...((posts.items || []).length > READY_MAX ? { more: (posts.items.length - READY_MAX) + " older ones not listed" } : {}),
    };
  }
  if (status === "all" || status === "waiting") {
    let held = (posts.taken || []).map(heldOut);
    if (platform) held = held.filter((h) => h.platforms.some((x) => x.platform === PL[platform] && x.state !== "posted"));
    out.waiting_to_be_posted = held;
  }
  if (!up) out.accounts_note = "The accounts' upload state couldn't be read just now; the rest is current.";
  return out;
}
