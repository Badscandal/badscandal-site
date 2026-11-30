/* How long does switching the date range take on the server? (30 Nov 2026, Luke: "the part of the site that's slow
   is when switching between all time / today / yesterday / custom etc. On Spotify for Artists it's so fast")
   Run it:   node tests/fixtures/hq-range-harness.mjs        (BLOB_MS=40 LIST_MS=150 META_MS=2000 by default)

   The real handlers (/api/admin/overview and /api/admin/data) run against the slow stand-in store
   (tests/fixtures/slow-blobs.mjs: every read, list and write waits) and a made-up Meta that takes META_MS to
   answer. Every range is asked for in four states:
     first    nothing kept at all (the first request ever after a deploy)
     switch   the state a switch finds an hour into the day: before this work that was "this exact range is not in
              Meta's one-hour copy" (so Meta was asked); after it, the hourly job has kept Meta's days and the
              visits' days, so nothing is asked of Meta
     again    the same range once more (everything fresh)
     copy 2   another running copy of the function, which remembers nothing (reads the kept days from the store)
   Columns: ms = the wait; blobs / meta = Server-Timing's own split; lists, reads = blob calls; out = calls to Meta.
   It runs on the code before this work too (the parts that do not exist there are skipped), so the two can be
   compared. Nothing here is real: every name, id and number is made up, and no request leaves this machine. */
import { registerHooks } from "node:module";

const BLOB = Number(process.env.BLOB_MS || 40), LIST = Number(process.env.LIST_MS || 150), META = Number(process.env.META_MS || 2000);
const PER_DAY = Number(process.env.VISITS || 260), DAYS = Number(process.env.DAYS || 56);
const FAKE = new URL("./slow-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const { slow } = await import("./slow-blobs.mjs");
slow.ms.get = slow.ms.set = BLOB; slow.ms.list = LIST;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ENV = { ADMIN_KEY: "made-up-password", META_ADS_TOKEN: "made-up-token" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };

/* a made-up Meta: per day, three ads (ad level) or one row (account level), the same numbers whatever is asked */
const ADS = ["made-up-ad-0", "made-up-ad-1", "made-up-ad-2"];
const cents = (day, i) => { let h = 7 + i; for (const c of day) h = (h * 31 + c.charCodeAt(0)) % 9973; return 300 + (h % 900); };
const nextDay = (d) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
const out = [];
globalThis.fetch = async (u) => {
  const url = new URL(String(u));
  out.push(url.origin + url.pathname);
  if (url.hostname === "graph.facebook.com") {
    await sleep(META);
    const { since, until } = JSON.parse(url.searchParams.get("time_range")), account = url.searchParams.get("level") === "account";
    const data = [];
    for (let d = since, n = 0; d <= until && n < 900; d = nextDay(d), n++) {
      if (account) data.push({ date_start: d, spend: ((cents(d, 0) + cents(d, 1) + cents(d, 2)) / 100).toFixed(2), account_currency: "USD" });
      else ADS.forEach((ad, i) => data.push({ date_start: d, ad_name: ad, adset_name: "made-up set", campaign_name: "made-up campaign", spend: (cents(d, i) / 100).toFixed(2), account_currency: "USD", impressions: String(cents(d, i) * 9), reach: String(cents(d, i) * 7), inline_link_clicks: String(cents(d, i) % 97) }));
    }
    return new Response(JSON.stringify({ data }), { status: 200 });
  }
  if (url.hostname.includes("frankfurter")) return new Response(JSON.stringify({ base: "EUR", rates: { "2026-11-03": { USD: 1.1, GBP: 0.85, BRL: 6.1 } } }), { status: 200 });
  return new Response("{}", { status: 500 });
};

const { eventKey } = await import("../../netlify/lib/stats.mjs");
const { addDays, spDay } = await import("../../netlify/lib/admin.mjs");
const { healthKey } = await import("../../netlify/lib/capi.mjs");
const { makeSession, sessionCookie } = await import("../../netlify/lib/session.mjs");
const { SONGS } = await import("../../netlify/lib/songs.mjs");
const { default: admin } = await import("../../netlify/functions/admin.mjs");
const DI = await import("../../netlify/lib/day-index.mjs");
const MD = await import("../../netlify/lib/meta-days.mjs").catch(() => null);
const VD = await import("../../netlify/lib/visit-days.mjs").catch(() => null);
const { DEFAULT_ACCOUNT } = await import("../../netlify/lib/metaspend.mjs");
const NEW = !!(MD && VD);

const NOW = Date.now(), TODAY = spDay(NOW);
const cookie = sessionCookie(await makeSession(ENV.ADMIN_KEY)).split(";")[0];
const later = [];
const ctx = { ip: "203.0.113.5", deploy: { context: "production" }, waitUntil: (p) => { later.push(Promise.resolve(p).catch(() => {})); } };
const settle = async () => { while (later.length) await Promise.all(later.splice(0)); };

/* eight weeks of made-up visits on two song pages and the home page (some people come back, some cross midnight) */
async function seed() {
  const stats = slow.seed("stats"), pages = [SONGS[0].slug, (SONGS[1] || SONGS[0]).slug, "home"];
  for (let d = 0; d < DAYS; d++) for (let i = 0; i < PER_DAY; i++) {
    const ts = NOW - 120000 - d * 86400000 - i * Math.floor(86400000 / PER_DAY), page = pages[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0];
    const v = "v" + String(100000 + ((d * 131 + i * 7) % 1500)), pv = "p" + d + "x" + i;
    const base = { page, src: i % 4 ? "meta" : "ig", country: i % 9 ? "br" : "pt", visitor: v, pv, content: i % 4 ? ADS[i % 3] : "", city: i % 5 ? "sao-paulo" : "lisboa", device: "phone", os: i % 3 ? "ios" : "android", browser: "safari", app: "instagram", ret: 0, bot: i % 23 === 0 ? "dc-meta" : "-", fb: 1 };
    await stats.set(eventKey({ ...base, type: "view", ms: 200 + (i % 9) * 60 }, ts, "r" + i), "");
    if (i % 5 !== 0) await stats.set(eventKey({ ...base, type: "act", target: "touch" }, ts + 900, "a" + i), "");
    if (i % 3 === 0) await stats.set(eventKey({ ...base, type: "click", target: "spotify", ms: 2500, meta: 1 }, ts + 2500, "c" + i), "");
    if (i % 6 === 0) await stats.set(healthKey({ events: "pv.vc", sent: 2, received: 2, result: "ok", page }, ts, "h" + i), "");
  }
}
const cache = () => slow.seed("meta-cache");
const wipe = async (keep) => { const c = cache(); for (const k of [...c._map.keys()]) if (!keep(k)) await c.delete(k); };
const forget = () => { DI.forgetDays(); if (MD && MD.forgetMetaDays) MD.forgetMetaDays(); if (VD && VD.forgetVisitDays) VD.forgetVisitDays(); };

/* the hourly job's part of this work, when the code has it */
async function hourly() {
  if (!NEW) return;
  const view = DI.dayView(slow.seed("stats"), { scope: "production", now: Date.now() });
  await VD.warmVisitDays(view, { now: Date.now(), budgetMs: 60000 });
  await MD.warmMetaDays({ cache: cache(), token: ENV.META_ADS_TOKEN, account: DEFAULT_ACCOUNT, now: Date.now(), maxCalls: 9 });
}

async function measure(path) {
  slow.reset(); out.length = 0;
  const t0 = performance.now();
  const res = await admin(new Request("https://badscandal.com" + path, { headers: { cookie } }), ctx);
  await res.text();
  const ms = Math.round(performance.now() - t0), rep = slow.report(), meta = out.filter((u) => u.includes("graph.facebook")).length;
  await settle();
  const st = res.headers.get("server-timing") || "", part = (n) => { const m = new RegExp(n + ";dur=(\\d+)").exec(st); return m ? Number(m[1]) : 0; };
  return { status: res.status, ms, blobs: part("blobs"), meta: part("meta"), lists: rep.lists, reads: rep.reads, out: meta };
}

const yday = addDays(TODAY, -1);
const RANGES = [["today", "range=today"], ["yesterday", NEW ? "range=yesterday" : `range=custom&from=${yday}&to=${yday}`], ["7d", "range=7d"], ["30d", "range=30d"], ["all", "range=all"],
  ["custom 1-15", `range=custom&from=${TODAY.slice(0, 8)}01&to=${TODAY.slice(0, 8)}15`]];
const ASKS = [["overview", "/api/admin/overview?"], ["data (Pages)", "/api/admin/data?link=" + SONGS[0].slug + "&"]];

await seed();
const rows = [];
for (const [what, base] of ASKS) for (const [name, q] of RANGES) {
  const path = base + q, row = { name: what + " " + name };
  /* first: nothing kept at all */
  await wipe((k) => false); forget();
  if (NEW) { const s = slow.seed("stats"); for (const k of [...s._map.keys()]) if (k.startsWith("agg") || k.startsWith("idx/")) await s.delete(k); }
  row.first = await measure(path);
  /* switch: an hour in. Before: the day indexes exist, the cap's copy is fresh, this range's own copy is not there.
     After: the hourly job has run. */
  await measure(path); await settle();
  if (NEW) await hourly(); else await wipe((k) => !k.startsWith("insights/"));
  row.switch = await measure(path);
  row.again = await measure(path);
  forget();
  row.copy2 = await measure(path);
  rows.push(row);
}
const pad = (s, n) => String(s).padEnd(n), num = (s, n) => String(s).padStart(n);
console.log(`\n${NEW ? "AFTER" : "BEFORE"} (this tree ${NEW ? "has" : "does not have"} the kept days). A blob read or write waits ${BLOB} ms, a list ${LIST} ms, Meta ${META} ms. ${PER_DAY} visits a day for ${DAYS} days.\n`);
console.log(pad("answer", 26) + pad("state", 8) + num("ms", 7) + num("blobs", 7) + num("meta", 7) + num("lists", 7) + num("reads", 7) + num("Meta calls", 12));
for (const r of rows) for (const k of ["first", "switch", "again", "copy2"]) {
  const m = r[k];
  console.log(pad(k === "first" ? r.name : "", 26) + pad(k === "copy2" ? "copy 2" : k, 8) + num(m.ms, 7) + num(m.blobs, 7) + num(m.meta, 7) + num(m.lists, 7) + num(m.reads, 7) + num(m.out, 12) + (m.status === 200 ? "" : "   HTTP " + m.status));
}
