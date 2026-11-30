/* Where does an HQ answer's time go? (30 Nov 2026, Luke: "make the whole hq app faster some things are slow to load")
   Run it:   node tests/fixtures/hq-speed-harness.mjs          (BLOB_MS=30 LIST_MS=30 OUT_MS=300 by default;
                                                                 a real list() is slower than a read: try LIST_MS=150)
   It runs the real handlers against the slow stand-in store (tests/fixtures/slow-blobs.mjs): every blob read,
   list or write waits BLOB ms and every call out (Google, Meta, the rates) waits OUT ms, so the split shows
   without the network. Each answer is asked twice: "cold" (the sheet copy is 20 minutes old and Meta's copy
   isn't there, so both are fetched) and "warm" (the copies are fresh, as on the page's 5-minute refresh). The
   answers built from the visit keys are asked a third time, "copy 2": another running copy of the function,
   which remembers nothing, so the finished days come from their index blobs (netlify/lib/day-index.mjs).
   The columns: ms = the wait; "one by one" = what the same calls would cost in a row; reads / lists / writes =
   blob calls; out = calls to Google, Meta or the rates; "read twice" = blobs read again with no write between.
   Nothing here is real: every name, id and number is made up, and no request leaves this machine.

   To compare two versions of the code answer by answer (is every body still the same, byte for byte?):
     FIXED_CLOCK=1 DUMP=/some/file.json node tests/fixtures/hq-speed-harness.mjs
   in each tree, then diff the two files. FIXED_CLOCK stops the clock at one made-up moment and loads the dice,
   so the same code gives the same bytes on every run (the timings then mean nothing: every stopwatch reads 0). */
import { registerHooks } from "node:module";
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";

if (process.env.FIXED_CLOCK) {
  const AT = Date.parse("2026-11-30T15:00:00Z"), Real = Date;
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(AT); } static now() { return AT; } };
  let seed = 12345;
  Math.random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
}

const BLOB = Number(process.env.BLOB_MS || 30), LIST = Number(process.env.LIST_MS || BLOB), OUT = Number(process.env.OUT_MS || 300);
const FAKE = new URL("./slow-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const { slow } = await import("./slow-blobs.mjs");
slow.ms.get = slow.ms.set = BLOB; slow.ms.list = LIST;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: "made-up@example.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const ENV = { ADMIN_KEY: "made-up-password", GOOGLE_SA_KEY: SA, HQ_SHEET_ID: "made-up-sheet", META_ADS_TOKEN: "made-up-token", EDITS_DRIVE_FOLDER_ID: "ROOTFOLDER0001" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };

/* every call out: counted, slow, and answered with something made up */
const out = [];
globalThis.fetch = async (u) => {
  const url = String(u);
  out.push(url.split("?")[0]);
  await sleep(OUT);
  if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "made-up", expires_in: 3600 }), { status: 200 });
  if (url.includes("sheets.googleapis.com")) return new Response(JSON.stringify({ valueRanges: new URL(url).searchParams.getAll("ranges").map(() => ({ values: [["a"]] })) }), { status: 200 });
  if (url.includes("graph.facebook.com")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
  if (url.includes("/drive/v3/files")) return new Response(JSON.stringify(madeUpDrive(new URL(url))), { status: 200 });
  if (url.includes("frankfurter")) return new Response(JSON.stringify({ base: "EUR", rates: { "2026-11-03": { USD: 1.1, GBP: 0.85, BRL: 6.1, DKK: 7.4 } } }), { status: 200 });
  return new Response("{}", { status: 500 });
};

const S = await import("../../netlify/lib/staff.mjs");
const { eventKey } = await import("../../netlify/lib/stats.mjs");
const { addDays } = await import("../../netlify/lib/admin.mjs");
const { healthKey } = await import("../../netlify/lib/capi.mjs");
const { makeSession, sessionCookie } = await import("../../netlify/lib/session.mjs");
const { SONGS } = await import("../../netlify/lib/songs.mjs");
const { default: staff } = await import("../../netlify/functions/staff.mjs");
const { default: admin } = await import("../../netlify/functions/admin.mjs");
const { default: hq } = await import("../../netlify/functions/hq.mjs");
const { handleEdits } = await import("../../netlify/functions/edits.mjs");
const DI = await import("../../netlify/lib/day-index.mjs").catch(() => null);
/* 30 Nov 2026 (range speed): a new copy of the function has not seen Meta's kept days or the visits' sums either */
const MD = await import("../../netlify/lib/meta-days.mjs").catch(() => null), VD = await import("../../netlify/lib/visit-days.mjs").catch(() => null);
const forgetDays = DI && DI.forgetDays ? () => { DI.forgetDays(); if (MD) MD.forgetMetaDays(); if (VD) VD.forgetVisitDays(); } : null;

const NOW = Date.now();
const cookie = sessionCookie(await makeSession(ENV.ADMIN_KEY)).split(";")[0];
const later = [];
const ctx = { ip: "203.0.113.5", deploy: { context: "production" }, waitUntil: (p) => { later.push(Promise.resolve(p).catch(() => {})); } };

/* ---------- a made-up desk, a month of made-up visits, a made-up review folder ---------- */
async function seed() {
  const desk = slow.seed("staff");
  const roster = await S.getRoster(desk);
  for (let i = 0; i < 6; i++) await S.sendMessage(desk, NOW - i * 3600000, roster, { from: "Nova", to: "Luke", text: "A made-up question number " + i, needs: i % 2 ? "reply" : "none" });
  for (const b of ["Nova", "Atlas", "Kevin"]) await S.postUpdate(desk, NOW - 600000, roster, { bot: b, status: "working", message: "A made-up update" });
  await S.saveRelease(desk, NOW, roster, { by: "Luke", title: "Made Up Song", date: addDays(S.spDay(NOW), 20), pack: {} });
  const stats = slow.seed("stats"), page = (SONGS[0] || { slug: "home" }).slug;
  for (let d = 0; d < 32; d++) for (let i = 0; i < 300; i++) {
    const ts = NOW - d * 86400000 - i * 240000, v = "v" + String(100000 + ((d * 300 + i) % 400));
    await stats.set(eventKey({ type: "view", page, src: "meta", country: "br", visitor: v, pv: "p" + d + "x" + i, content: "made-up-ad-" + (i % 3), device: "phone", os: "ios", browser: "safari", app: "ig", ms: 300, ret: 0, bot: "-", fb: 1 }, ts, "r" + i), "");
    if (i % 2 === 0) await stats.set(eventKey({ type: "act", page, src: "meta", target: "touch", country: "br", visitor: v, pv: "p" + d + "x" + i, bot: "-" }, ts + 900, "a" + i), "");
    if (i % 5 === 0) await stats.set(eventKey({ type: "click", page, src: "meta", target: "spotify", country: "br", visitor: v, pv: "p" + d + "x" + i, ms: 2500, meta: 1, bot: "-" }, ts + 2500, "c" + i), "");
    if (i % 6 === 0) await stats.set(healthKey({ events: "pv.vc", sent: 2, received: 2, result: "ok", page }, ts, "h" + i), "");
  }
  const edits = slow.seed("edits");
  for (let i = 0; i < 3; i++) await edits.setJSON("jobs/jmadeup00" + i + ".json", { id: "jmadeup00" + i, song: "touchme", styles: ["movie-dialogue"], n: 5, lang: "en", seconds: 31, state: "done", done: 5, at: NOW - i * 3600000 });
  for (let i = 0; i < 12; i += 2) await edits.setJSON("edit/touchme__movie-dialogue__m" + i + ".json", { recipe: { style: "movie-dialogue", song: "touchme", film: "a-made-up-film-2004", tone: "heartbreak" } });
  for (let i = 1; i < 12; i += 2) await edits.setJSON("recipe/touchme__movie-dialogue__m" + i + ".json", { style: "movie-dialogue", song: "touchme", film: "a-made-up-film-2004", tone: "sensual" });
}
/* Google Drive's answers for a made-up folder: the real client (netlify/lib/gdrive.mjs) asks, this answers */
const FOLDER = "application/vnd.google-apps.folder";
const TREE = { ROOTFOLDER0001: [["REVIEWFOLDER01", "1 Review"], ["SONGSFOLDER001", "0 Songs"], ["CLIPSFOLDER0001", "0 Clips"]], CLIPSFOLDER0001: [["MOVIESFOLDER01", "Movies"]], SONGSFOLDER001: [["FOLDERTOUCHME1", "touchme"]] };
function madeUpDrive(u) {
  if (u.searchParams.get("alt") === "media") return { style: "movie-dialogue", song: "touchme" };
  const q = u.searchParams.get("q") || "";
  if (q.includes("name = 'timings.json'")) return { files: [{ id: "timings1", name: "timings.json", parents: ["FOLDERTOUCHME1"] }] };
  const parent = (/^'([^']+)' in parents/.exec(q) || [])[1] || "";
  if (q.includes("mimeType = '" + FOLDER + "'")) return { files: (TREE[parent] || []).map(([id, name]) => ({ id, name, mimeType: FOLDER })) };
  if (parent === "MOVIESFOLDER01") return { files: [{ id: "film1", name: "A Film.mkv" }] };
  if (parent !== "REVIEWFOLDER01") return { files: [] };
  const files = [];
  for (let i = 0; i < 12; i++) {
    const n = "touchme__movie-dialogue__m" + i, t = new Date(NOW - i * 60000).toISOString();
    files.push({ id: "fileMAIN0000" + i, name: n + ".mp4", size: "9000000", createdTime: t }, { id: "filePREV0000" + i, name: n + ".preview.mp4", size: "1500000", createdTime: t }, { id: "fileJSON0000" + i, name: n + ".json", size: "900", createdTime: t });
  }
  return { files };
}
/* the copies as they are after a long break: the sheet's is 20 minutes old (so Google is asked), Meta's is gone */
async function coldCopies() {
  const cache = slow.seed("meta-cache");
  for (const k of [...cache._map.keys()]) if (!k.startsWith("fx/")) await cache.delete(k);
  await cache.setJSON("hq/sheets.json", { at: Date.now() - 20 * 60000, sheets: { Growth: [], Songs: [], Fans: [], Releases: [], Tasks: [], Spend: [], Updates: [], Rates: [] } });
}

const editsCtx = { env: (k) => ENV[k], prod: true, store: () => slow.store("edits"), stats: () => slow.store("stats"), statsScope: "production", after: ctx.waitUntil };
const get = (fn, path) => () => fn(new Request("https://badscandal.com" + path, { headers: { cookie } }), ctx);
const ASKS = [
  ["GET /api/staff/board", get(staff, "/api/staff/board")],
  ["GET /api/hq/data", get(hq, "/api/hq/data")],
  ["GET /api/hq/push/waiting", get(hq, "/api/hq/push/waiting")],
  ["GET /api/admin/overview?range=7d", get(admin, "/api/admin/overview?range=7d")],
  ["GET /api/admin/data?range=7d", get(admin, "/api/admin/data?range=7d")],
  ["GET /api/admin/overview?range=30d", get(admin, "/api/admin/overview?range=30d")],
  ["GET /api/edits/overview", () => handleEdits(new Request("https://badscandal.com/api/edits/overview", { headers: { cookie } }), editsCtx)],
  ["GET /api/edits/review", () => handleEdits(new Request("https://badscandal.com/api/edits/review", { headers: { cookie } }), editsCtx)],
  ["GET /api/edits/stock", () => handleEdits(new Request("https://badscandal.com/api/edits/stock", { headers: { cookie } }), editsCtx)],
  ["GET /api/edits/scores", () => handleEdits(new Request("https://badscandal.com/api/edits/scores", { headers: { cookie } }), editsCtx)],
];

async function measure(ask, label) {
  slow.reset(); out.length = 0; later.length = 0;
  const t0 = performance.now();
  const res = await ask();
  const body = await res.text();
  bodies[label] = body;
  const ms = Math.round(performance.now() - t0);
  const rep = slow.report(), calls = out.length;
  await Promise.all(later); /* what was left for after the answer is not part of its time */
  return { status: res.status, ms, bytes: body.length, reads: rep.reads, lists: rep.lists, writes: rep.writes, out: calls, oneByOne: rep.sum + calls * OUT, twice: rep.twice.length, timing: res.headers.get("server-timing") || "" };
}

await seed();
const rows = [], bodies = {};
for (const [name, ask] of ASKS) {
  await coldCopies();
  const cold = await measure(ask, name + " (cold)");
  const warm = await measure(ask, name + " (warm)");
  /* another copy of the function (a new one starts when two answers are wanted at once, or after a quiet spell):
     it remembers nothing, so the finished days come from their index blobs */
  if (forgetDays) forgetDays();
  const fresh = forgetDays && name.includes("/api/admin/") || name.includes("scores") ? await measure(ask, name + " (copy 2)") : null;
  rows.push({ name, cold, warm, fresh });
}
const pad = (s, n) => String(s).padEnd(n), num = (s, n) => String(s).padStart(n);
console.log(`\nEvery blob read or write waits ${BLOB} ms, every list ${LIST} ms, every call out ${OUT} ms. "one by one" = what the same calls would cost in a row.\n`);
console.log(pad("answer", 36) + pad("", 7) + num("ms", 7) + num("one by one", 12) + num("reads", 7) + num("lists", 7) + num("writes", 8) + num("out", 5) + num("read twice", 12) + num("KB", 7));
for (const r of rows) for (const k of ["cold", "warm", "fresh"]) {
  const m = r[k];
  if (!m) continue;
  console.log(pad(k === "cold" ? r.name : "", 36) + pad(k === "fresh" ? "copy 2" : k, 7) + num(m.ms, 7) + num(m.oneByOne, 12) + num(m.reads, 7) + num(m.lists, 7) + num(m.writes, 8) + num(m.out, 5) + num(m.twice, 12) + num((m.bytes / 1024).toFixed(1), 7) + (m.status === 200 ? "" : "   HTTP " + m.status));
}
console.log("\nServer-Timing (warm):");
for (const r of rows) console.log("  " + pad(r.name, 36) + (r.warm.timing || "(none)"));
if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(bodies, null, 1));
