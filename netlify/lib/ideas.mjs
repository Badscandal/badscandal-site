/* Caption ideas for Bad girl and Girl Power (BR) (7 Dec 2026, the Make rework contract section 3).

   Luke: "Girl Power BR has suggested captions but we can also add a custom caption, or rotate through captions we don't
   like". Make shows one line per edit; "More ideas" asks the Mac mini for a fresh batch; "Next" skips a line, and the
   skipped line is kept as "don't like" so the Mac never writes it (or anything like it) again. The lines are written on
   the Mac mini, never here: this file only keeps the requests, the answers and the dislikes.

   Blob store "edits" (the same store as the edits; every write through mutate()):
     ideas/<family>/request.json   {id, family, n, state: waiting|done|failed, at, lines, error, answeredAt}
                                   ONE request per family: a new one replaces a waiting one
     ideas/<family>/dislikes.json  [{line, at}] (deduped, case and spaces ignored; the newest DISLIKE_KEEP kept)
   family = "badgirl" (Female power (English), edit style badgirl) | "girlpower" (Female power (Brazil), edit style girlpower)
            | "journal" (Herself Journal, edit style journal, 11 Dec 2026: sentence case, about men, loyalty and standards;
              its lines may be up to 420 characters, JOURNAL_MAX).

   Routes (netlify/functions/edits.mjs): Luke's GET/POST ideas, POST ideas/skip; the worker's POST ideas/answer; the
   worker's poll answer gains `ideas` (waitingIdeas). Pure: the store and the clock are passed in
   (tests: tests/edits-ideas.test.mjs). */
import { mutate } from "./staff.mjs";
import { EditsError, CAPTION_MAX, JOURNAL_MAX, decisionLog } from "./edits.mjs";

export const FAMILIES = [
  { key: "badgirl", label: "Female power (English)", style: "stock-badgirl", editStyle: "badgirl" },
  { key: "girlpower", label: "Female power (Brazil)", style: "gp-line", editStyle: "girlpower" },
  { key: "journal", label: "Herself Journal", style: "hj-photo", editStyle: "journal", max: JOURNAL_MAX }, /* 11 Dec 2026 */
];
/* the longest line a family takes (Herself Journal's are longer) */
export const lineMax = (family) => (familyOf(family) || {}).max || CAPTION_MAX;
export const MAX_LINES = 20;
export const DISLIKE_KEEP = 500;
export const DISLIKES_SHOWN = 200;   /* GET ideas */
export const DISLIKES_TO_MAC = 100;  /* the poll */
export const USED_TO_MAC = 100;
const ID_RE = /^i[a-z0-9]{6,20}$/;
const fail = (m, s = 400, code) => { throw new EditsError(m, s, code); };
const reqKey = (f) => "ideas/" + f + "/request.json";
const disKey = (f) => "ideas/" + f + "/dislikes.json";
export const familyOf = (k) => FAMILIES.find((f) => f.key === k) || null;
const okFamily = (k) => { const f = familyOf(String(k == null ? "" : k)); if (!f) fail("Which captions: badgirl, girlpower or journal?"); return f.key; };
/* one line: no control characters or newlines, spaces squeezed, trimmed */
export const cleanIdea = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const same = (a) => cleanIdea(a).toLowerCase();
export function newIdeaId(now = Date.now(), rand = Math.random) {
  return "i" + now.toString(36) + Math.floor(rand() * 36 ** 4).toString(36).padStart(4, "0");
}
const listOf = (d) => (Array.isArray(d) ? d.filter((x) => x && typeof x === "object" && typeof x.line === "string") : []);
function reqOut(r) {
  if (!r || typeof r !== "object") return null;
  return { id: r.id, family: r.family, n: r.n, state: r.state, at: r.at, lines: Array.isArray(r.lines) ? r.lines.slice() : [], error: r.error || "", ...(r.answeredAt ? { answeredAt: r.answeredAt } : {}) };
}

/* POST ideas {family, n 1-20} -> {ok, request}. A waiting request is replaced (one open per family). */
export async function askIdeas(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const family = okFamily(b.family);
  const n = b.n == null || b.n === "" ? 10 : Number(b.n);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LINES) fail("How many ideas: a whole number from 1 to " + MAX_LINES + ".");
  const request = { id: newIdeaId(now), family, n, state: "waiting", at: now, lines: [], error: "" };
  await mutate(store, reqKey(family), null, () => ({ replace: request }));
  return { ok: true, request: reqOut(request) };
}

/* GET ideas?family= -> {request (or null), dislikes: [lines, newest last, at most 200]} */
export async function readIdeas(store, family) {
  const f = okFamily(family);
  const [r, d] = await Promise.all([store.get(reqKey(f), { type: "json" }).catch(() => null), store.get(disKey(f), { type: "json" }).catch(() => null)]);
  return { request: reqOut(r), dislikes: listOf(d).slice(-DISLIKES_SHOWN).map((x) => x.line) };
}

/* POST ideas/skip {family, line} -> {ok, dislikes: count}. Deduped; the newest 500 kept. */
export async function skipIdea(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const family = okFamily(b.family);
  const line = cleanIdea(b.line);
  if (!line) fail("Which line?");
  if (line.length > lineMax(family)) fail("A caption is at most " + lineMax(family) + " characters.");
  let count = 0;
  await mutate(store, disKey(family), [], (d) => {
    const l = listOf(d).filter((x) => same(x.line) !== same(line));
    l.push({ line, at: now });
    const kept = l.slice(-DISLIKE_KEEP);
    count = kept.length;
    return { replace: kept };
  });
  return { ok: true, dislikes: count };
}

/* the lines already approved for a family (the decision log keeps an edit's on-screen line as `caption`), newest first */
async function usedLines(store, now, fam) {
  const rows = await decisionLog(store, now, 3).catch(() => []);
  const out = [];
  for (const r of rows.slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))) {
    if (!r || r.choice !== "approve" || r.style !== fam.style || typeof r.caption !== "string") continue;
    const line = cleanIdea(r.caption);
    if (line && !out.some((x) => same(x) === same(line))) out.push(line);
    if (out.length >= USED_TO_MAC) break;
  }
  return out;
}

/* the poll's `ideas`: every waiting request, oldest first, with what the Mac must not write again */
export async function waitingIdeas(store, now) {
  const reqs = await Promise.all(FAMILIES.map((f) => store.get(reqKey(f.key), { type: "json" }).catch(() => null)));
  const open = reqs.map((r, i) => [r, FAMILIES[i]]).filter(([r]) => r && r.state === "waiting" && ID_RE.test(String(r.id || "")));
  if (!open.length) return [];
  const out = await Promise.all(open.map(async ([r, fam]) => {
    const [d, used] = await Promise.all([store.get(disKey(fam.key), { type: "json" }).catch(() => null), usedLines(store, now, fam)]);
    return { id: r.id, family: fam.key, n: r.n, at: r.at, dislikes: listOf(d).slice(-DISLIKES_TO_MAC).map((x) => x.line), used };
  }));
  return out.sort((a, b) => (a.at || 0) - (b.at || 0)).map(({ at, ...rest }) => rest);
}

/* POST ideas/answer (worker key) {id, lines} or {id, error} -> {ok, request}. Only a waiting request takes an answer:
   one that was replaced or already answered is 409 code "gone". Lines: strings, at most 160 characters each (longer ones
   are dropped), empties, repeats and dislikes dropped, at most 20. */
export async function answerIdeas(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const id = String(b.id == null ? "" : b.id);
  if (!ID_RE.test(id)) fail("Unknown request.", 404);
  const err = b.error == null ? "" : cleanIdea(b.error).slice(0, 200);
  if (!err && !Array.isArray(b.lines)) fail("Send lines: [...] or error.");
  const reqs = await Promise.all(FAMILIES.map((f) => store.get(reqKey(f.key), { type: "json" }).catch(() => null)));
  const i = reqs.findIndex((r) => r && r.id === id);
  if (i < 0) fail("That request was replaced by a newer one.", 409, "gone");
  const fam = FAMILIES[i];
  const dis = listOf(await store.get(disKey(fam.key), { type: "json" }).catch(() => null)).map((x) => same(x.line));
  const lines = [];
  if (!err) {
    for (const x of b.lines) {
      if (typeof x !== "string") continue;
      const line = cleanIdea(x);
      if (!line || line.length > lineMax(fam.key) || dis.includes(same(line)) || lines.some((y) => same(y) === same(line))) continue;
      lines.push(line);
      if (lines.length >= MAX_LINES) break;
    }
  }
  let saved = null;
  await mutate(store, reqKey(fam.key), null, (r) => {
    if (!r || r.id !== id) fail("That request was replaced by a newer one.", 409, "gone");
    if (r.state !== "waiting") fail("That request was already answered.", 409, "gone");
    Object.assign(r, err ? { state: "failed", error: err, lines: [] } : { state: "done", lines, error: "" }, { answeredAt: now });
    saved = r;
    return { replace: r };
  });
  return { ok: true, request: reqOut(saved) };
}

/* ?sample=1: made-up lines (written for the sample, from no account), so Make shows the list. Nothing is saved. */
const SAMPLE_LINES = {
  badgirl: ["i'm not mean, i just don't repeat myself", "my standards called, they said no", "you were a phase. i'm the era", "i don't argue, i just leave you on seen",
    "blocked, unblocked, blocked again. character arc", "sorry, i only text back on my birthday", "i'm the plot twist you weren't ready for", "not jealous, just better at this",
    "my red flags have red flags and i love them", "cute that you thought you had options", "i said what i said. then i said it louder", "your loss looks good on me"],
  girlpower: ["eu não corro atrás, eu sigo em frente", "homem fraco não aguenta mulher decidida", "sumiu? ótimo, sobrou espaço", "meu brilho não depende de ninguém",
    "não preciso de príncipe, já sou a rainha", "quem não soma, sai da foto", "pode ir, a porta é logo ali", "eu me escolho todo dia",
    "não sou difícil, você que é pouco", "chorei uma vez, aprendi pra sempre", "minha paz vale mais que sua desculpa", "independente e de salto"],
  /* 11 Dec 2026: made-up Herself Journal lines (sentence case, longer) */
  journal: ["A man who wants you will make it obvious. Everything else is noise.", "Loyalty isn't a big gesture. It's the small things he does when nobody is watching.",
    "I stopped explaining my standards to people who were never going to meet them.", "If he made you feel like an option once, believe him.",
    "Peace looks good on me. So does walking away.", "The right one won't make you guess where you stand.",
    "I don't chase. I attract what's meant for me and let go of what isn't.", "Consistency is the new romance."],
};
export function sampleIdeas(family, now = Date.now()) {
  const f = familyOf(family) ? family : "badgirl";
  return { sample: true, request: { id: "isample" + (f === "badgirl" ? "01" : f === "girlpower" ? "02" : "03"), family: f, n: 12, state: "done", at: now - 3 * 60000, lines: SAMPLE_LINES[f].slice(), error: "", answeredAt: now - 60000 }, dislikes: [] };
}
