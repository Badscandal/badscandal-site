/* /api/admin/* — the dashboard's page-visit server (9 Nov 2026). Page since 11 Nov: /hq (hq.html + js/hq.js + js/hq-pages.js); /admin 301s there.

   POST /api/admin/login    {password} -> session cookie (netlify/lib/session.mjs)
   POST /api/admin/logout   clears it
   GET  /api/admin/data     ?link=<song slug|home>&range=today|7d|30d|all|custom[&from=&to=][&bots=1]  -> dashboard JSON
                            (+ Meta spend / cost per tap when META_ADS_TOKEN is set; read-only)
   GET  /api/admin/csv      same query -> every visit in the range as a CSV download
   GET  /api/admin/overview ?range=…  -> every song at once for /hq's Today, Songs and Ads (11 Nov 2026):
                            visits, people and real Spotify taps per song, yesterday across all songs,
                            Meta spend + cost per tap per ad / day / song, the Meta-only cap, Meta
                            events health and the Meta key line. Same login, read-only.
   ?sample=1 on data / csv / overview -> MADE-UP numbers from netlify/lib/admin-sample.mjs (in memory,
                            never Meta, never the real stores), for /hq?sample=1.
   30 Nov 2026 (HQ speed): data and overview read everything side by side, a finished day's visit keys come
                            from its index blob instead of a list (netlify/lib/day-index.mjs), and both answer
                            with Server-Timing and packed (netlify/lib/respond.mjs). The JSON is unchanged.
   30 Nov 2026 (range speed, Luke: "the part of the site that's slow is when switching between all time / today /
                            yesterday / custom"): Meta's rows are kept BY DAY (netlify/lib/meta-days.mjs) and a
                            finished day's visits are summed once (netlify/lib/visit-days.mjs), so any range is
                            its kept days put together + today, and a switch never waits for Meta. New range:
                            yesterday. The JSON has the same shape and, for the same days, the same numbers.
   POST /api/admin/exclude  {on:true|false} -> sets/clears the bs_nostat cookie on THIS browser:
                            hit.mjs files its visits under "me", out of the numbers (9 Nov)

   The password is the Netlify env var ADMIN_KEY (secret; STATS_KEY still works as a fallback).
   Wrong passwords: 5 per 10 minutes per IP (hashed), counted in the "admin-auth" Blob store (5 Dec 2026: every try is
   counted before the check, and a good login takes back only its own misses: see countTry / clearTries).

   5 Dec 2026 (stage A1, separate logins; netlify/lib/people.mjs, spec docs/superpowers/specs/2026-12-05-hq-logins-design.md):
   POST /api/admin/login    {email, password}: that person's own password -> a cookie naming them; no email = the
                            ADMIN_KEY password as before (the owner, "Luke"). ONE lockout for both.
   GET  /api/admin/session  also answers me: {name, role, owner}
   GET  /api/admin/people                         admins: {me, people} (never a hash, a salt or a link's hash)
   POST /api/admin/people {name, email, role}     admins: add a person -> {person, link} (the one-time link, shown once)
   POST /api/admin/people/reset {id}              admins: a new one-time link -> {person, link}
   POST /api/admin/people/disable {id, disabled}  admins: turn off / on
   POST /api/admin/password/check {token}         the set-password page (no login): {name, email} | 410
   POST /api/admin/password/set {token, password} sets it (used once) and logs this browser in -> {ok, name}
   Every POST but login/logout needs our own Origin. ?sample=1: made-up people, nothing is ever written.

   6 Dec 2026 (stage A1b, "email logins only"; Luke: "on lilians hq app it says posting as luke how can we sign us both
   out and make my account admin ... and make my own password on first sign in and it should let her do the same"):
   POST /api/admin/login {email, password}: a person with NO password yet + the OLD HQ password (ADMIN_KEY) -> no cookie,
                            {setPassword: true, token, name} (a one-time token, 10 minutes); the page then posts
                            password/set {token, password}, which logs them in. Once emailOnly is on, no email ->
                            401 "Sign in with your email." (counted by the lockout like any try).
   GET  /api/admin/login    -> {emailOnly} (no login needed: the form makes the email box required)
   POST /api/admin/people/owner {email}           the owner only: Luke's own email (one person, owner: true)
   POST /api/admin/people/coowner {id, on}        (2 Jan 2027) Luke only: "Owner rights" for any enabled login but his own (a co-owner); a creator is made an admin in the same write
   POST /api/admin/people/clear {id}              admins: "Reset password" for someone else (cleared, signed out)
   POST /api/admin/people/signout-all             the owner only, once his email is saved: emailOnly on, everyone out
   POST /api/admin/password/change {current, password}   a person: their own password; a new cookie for this device
   A new password may never be the old HQ password (checked only after the token or the current password is accepted).
   6 Dec 2026 (review): a one-time link for Luke's own login only from Luke; moving Luke's email once he has his own
   password needs that password (people/owner {email, current}, through the lockout); Sign everyone out also kills open
   links. ADMIN_KEY itself stays as it is: it signs the cookies and the
   artwork links and salts the stats, so changing it on Netlify is never part of this.
   Every other route needs an admin's cookie (a creator's is 403: stage A2). */
import { getDeployStore, getStore } from "@netlify/blobs";
import { adTaps, dashboard, defaultLink, healthSummary, pageHealth, LINKS, mergeSummary, resolveRange, spDay, spTime, toCSV, utcDaysFor, visitLog, addDays } from "../lib/admin.mjs";
import { HEALTH_PREFIX, LAST_ERROR_KEY, LAST_KEY, parseHealthKey } from "../lib/capi.mjs";
import { adsView, campaigns, trafficView } from "../lib/ads-view.mjs";
import { DEFAULT_ACCOUNT, adKey, capReport, songOf, spendReport } from "../lib/metaspend.mjs";
import { keyHealth, readKeyHealth } from "../lib/metaread.mjs";
import { readDays } from "../lib/meta-days.mjs";
import { visits } from "../lib/visit-days.mjs";
import { sampleEnv } from "../lib/admin-sample.mjs";
import { convert, fetchMonthAverage, FX_TTL_MS } from "../lib/fx.mjs";
import { checkPassword, clearCookie, makeSession, readCookie, sessionCookie } from "../lib/session.mjs";
import * as People from "../lib/people.mjs";
import { homeCardNow, homeCardSong, SONGS } from "../lib/songs.mjs";
import { dayView } from "../lib/day-index.mjs";
import { meter, readOnce, timingPart } from "../lib/read-once.mjs";
import { reply } from "../lib/respond.mjs";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const json = (status, data, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...NO_STORE, ...extra } });

const MAX_TRIES = 5;
const WINDOW_MS = 10 * 60 * 1000;

async function ipKey(ip, secret) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode((ip || "") + "|" + secret));
  return "rl/" + [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const authStore = () => getStore({ name: "admin-auth", consistency: "strong" });

/* The lockout (5 Dec 2026, review fixes): ONE counter per IP for both logins, { n, t, by: { <login>: misses } }, where
   <login> is "owner" (the shared password) or a hash of the email tried.
   - Each try is counted BEFORE any password is checked, and the count is written only if nobody wrote in between
     (onlyIfMatch / onlyIfNew), so tries sent at the same moment can't all read the same count.
   - A good login takes back only the tries at THAT login (its own typos). The owner's takes back all of them (the
     shared password can already do everything). So your own login never resets guesses at someone else's.
   - The store can't be read or written: refused (503), never "let through". */
const tryTarget = (email) => (email ? "e" + People.tokenHash(email.toLowerCase()).slice(0, 16) : "owner");
const liveCount = (rl, now) => (rl && typeof rl.n === "number" && rl.n > 0 && now - rl.t < WINDOW_MS ? rl : null);
const pause = (i) => new Promise((r) => setTimeout(r, Math.random() * 15 * i));
/* the real store always answers etags; a plain stand-in (no getWithMetadata, as people.mjs readDoc allows) is read and
   written without the check */
const readCount = async (auth, key) => (typeof auth.getWithMetadata === "function" ? auth.getWithMetadata(key, { type: "json" })
  : { data: await auth.get(key, { type: "json" }), etag: null, plain: true });
const writeCount = (auth, key, value, got) => auth.setJSON(key, value, got.plain ? {} : got && got.etag ? { onlyIfMatch: got.etag } : { onlyIfNew: true });
async function countTry(auth, key, target, now) {
  for (let i = 0; i < 12; i++) {
    if (i) await pause(i);
    const got = (await readCount(auth, key)) || {};
    const rl = liveCount(got.data, now);
    if (rl && rl.n >= MAX_TRIES) return { locked: rl };
    const by = rl && rl.by && typeof rl.by === "object" ? { ...rl.by } : {};
    by[target] = (by[target] || 0) + 1;
    const next = { n: (rl ? rl.n : 0) + 1, t: rl ? rl.t : now, by };
    const res = await writeCount(auth, key, next, got);
    if (res && res.modified === false) continue;
    return { next };
  }
  return { busy: true };
}
async function clearTries(auth, key, target, now) {
  for (let i = 0; i < 6; i++) {
    if (i) await pause(i);
    const got = (await readCount(auth, key)) || {};
    const rl = liveCount(got.data, now);
    if (!rl) return;
    const by = rl.by && typeof rl.by === "object" ? { ...rl.by } : {};
    const n = target === "owner" ? 0 : rl.n - (by[target] || 0);
    delete by[target];
    /* n 0 is written as an empty, finished window (a delete can't be made conditional) */
    const res = await writeCount(auth, key, n > 0 ? { n, t: rl.t, by } : { n: 0, t: 0, by: {} }, got);
    if (!(res && res.modified === false)) return;
  }
}

async function login(req, context, secret) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return json(403, { error: "Wrong origin" });

  let password = "", email = "";
  try { const b = await req.json(); password = String((b && b.password) || ""); email = String((b && b.email) || "").trim().slice(0, 200); } catch {}
  const auth = authStore();
  const key = await ipKey(context.ip, secret);
  const target = tryTarget(email);
  const now = Date.now();
  let c;
  try { c = await countTry(auth, key, target, now); } catch (e) { console.error("admin rate-limit failed", e?.name || "Error"); return json(503, { error: "Can't log in just now. Try again in a minute." }); }
  if (c.busy) return json(429, { error: "Too many tries at once. Wait a moment." });
  if (c.locked) {
    const mins = Math.ceil((WINDOW_MS - (now - c.locked.t)) / 60000);
    return json(429, { error: `Too many tries. Wait ${mins} min.` });
  }

  /* 5 Dec 2026: an email = that person's own password; none = the shared ADMIN_KEY password (the owner, Luke).
     6 Dec 2026 (A1b): the people document is read first (emailOnly, and who has no password yet); a store that can't be
     read refuses, like the lockout above. */
  let state;
  try { state = await People.readState(auth); } catch (e) { console.error("people read failed", e?.name || "Error"); return json(503, { error: "Can't log in just now. Try again in a minute." }); }
  const left = Math.max(0, MAX_TRIES - c.next.n);
  let value = null, me = null;
  if (!email) {
    /* once everyone signs in with an email, the shared password alone opens nothing (the try is still counted) */
    if (state.emailOnly) return json(401, { error: "Sign in with your email.", code: "need_email", left });
    if (await checkPassword(password, secret)) { value = await makeSession(secret, now); me = People.OWNER; }
  } else {
    let got = null;
    try { got = await People.emailLogin(auth, now, state.list, email, password, secret); } catch (e) { console.error("people login failed", e?.name || "Error"); got = null; }
    if (got && got.first) {
      /* first sign-in: no session yet, the page asks them to make their own password with this token */
      try { await clearTries(auth, key, target, now); } catch {}
      return json(200, { ok: true, setPassword: true, token: got.first.token, name: got.first.name });
    }
    if (got && got.person) { value = await makeSession(secret, now, { id: got.person.id, pv: got.person.pv }); me = People.loginOf(got.person); } /* 2 Jan 2027: a co-owner keeps her own name */
  }
  if (!value) return json(401, { error: email ? "Wrong email or password" : "Wrong password", left });
  try { await clearTries(auth, key, target, now); } catch {}
  return json(200, { ok: true, me: People.meView(me) }, { "Set-Cookie": sessionCookie(value, now) });
}

async function bodyJSON(req) {
  const t = await req.text();
  if (t.length > 8192) return null;
  try { const v = JSON.parse(t || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}
const peopleFail = (e) => {
  if (e && e.name === "PeopleError") return json(e.status || 400, { error: e.message, ...(e.code ? { code: e.code } : {}) });
  console.error("people failed", e?.name || "Error");
  return json(500, { error: "Something went wrong. Nothing changed." });
};

/* the set-password page (no login: the link is the key). Our own Origin only.
   6 Dec 2026 (A1b): the login form's "Make your own password" step posts here too, with the first-sign-in token. */
/* 6 Dec 2026 (review): "is this the old HQ password?" is asked only inside People.setPassword / changePassword, AFTER the
   token or the current password is accepted. Asked first, it answered anyone on the internet, with no lockout, whether
   a guess was ADMIN_KEY (400 "old" against 410 "gone"). */
async function passwordRoute(req, route, secret) {
  const url = new URL(req.url);
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  if (req.headers.get("origin") !== url.origin) return json(403, { error: "Wrong origin" });
  const b = await bodyJSON(req);
  if (!b) return json(400, { error: "Bad request" });
  const now = Date.now();
  try {
    if (route === "password/check") return json(200, { ok: true, ...(await People.checkLink(authStore(), now, b.token)) });
    if (route === "password/set") {
      const p = await People.setPassword(authStore(), now, b, { isOld: (pw) => checkPassword(pw, secret) });
      const me = People.loginOf(p); /* 2 Jan 2027: the owner as "Luke", a co-owner under her own name with owner rights */
      return json(200, { ok: true, name: me.name, me: People.meView(me) }, { "Set-Cookie": sessionCookie(await makeSession(secret, now, { id: p.id, pv: p.pv }), now) });
    }
  } catch (e) { return peopleFail(e); }
  return json(404, { error: "Not found" });
}

/* 6 Dec 2026 (A1b): POST password/change {current, password}: the signed-in person's own password. The current password
   is a guess like any login's, so it goes through the same lockout (counted before the check, its own misses taken
   back when it is right). Your other devices are signed out (pv); this one gets a new cookie. */
async function changeRoute(req, context, secret, me) {
  const url = new URL(req.url);
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  if (req.headers.get("origin") !== url.origin) return json(403, { error: "Wrong origin" });
  const b = await bodyJSON(req);
  if (!b) return json(400, { error: "Bad request" });
  if (url.searchParams.get("sample") === "1") return json(200, { ok: false, sample: true, error: "This is the sample: nothing is saved." });
  if (!People.isPerson(me)) return json(400, { error: "Sign in with your email first: the old shared login has no password of its own to change.", code: "no_person" });
  const auth = authStore(), now = Date.now();
  const key = await ipKey(context.ip, secret), target = "c" + People.tokenHash(me.id).slice(0, 16);
  let c;
  try { c = await countTry(auth, key, target, now); } catch { return json(503, { error: "Can't change it just now. Try again in a minute." }); }
  if (c.busy) return json(429, { error: "Too many tries at once. Wait a moment." });
  if (c.locked) return json(429, { error: `Too many tries. Wait ${Math.ceil((WINDOW_MS - (now - c.locked.t)) / 60000)} min.` });
  try {
    const p = await People.changePassword(auth, now, me, b, { isOld: (pw) => checkPassword(pw, secret) });
    try { await clearTries(auth, key, target, now); } catch {}
    return json(200, { ok: true }, { "Set-Cookie": sessionCookie(await makeSession(secret, now, { id: p.id, pv: p.pv }), now) });
  } catch (e) { return peopleFail(e); }
}

/* People (admins only). ?sample=1: made-up people, POSTs save nothing.
   6 Dec 2026 (A1b): GET also answers emailOnly, signedOutAt, the row that is you (you: true) and whether you signed in
   with an email (canChange: "Change my password"). Adding someone makes no link any more (they sign in with their email
   and the old HQ password the first time); "Or send a one-time link" is people/reset as before. */
/* 6 Dec 2026 (review): no "their" about a named person (Luke read "Luke signs in ... with their email"): the email itself */
const howFirst = (p) => `${p.name} signs in at badscandal.com/hq with ${p.email} and the old HQ password the first time, then makes a new password.`;
const howAgain = (p) => `Next time, ${p.name} signs in at badscandal.com/hq with ${p.email} and the old HQ password, then makes a new password.`;
async function peopleRoute(req, route, me, context, secret) {
  const url = new URL(req.url);
  const sample = url.searchParams.get("sample") === "1";
  const now = Date.now();
  if (req.method === "GET") {
    if (route !== "people") return json(404, { error: "Not found" });
    /* 6 Dec 2026 (review): before the switch Luke is often on the shared password (no id): his own owner row is "you" then */
    const mine = (p) => !!me && (p.id === me.id || (p.owner === true && me.owner === true && !People.isPerson(me)));
    const mark = (list) => list.map((p) => (mine(p) ? { ...p, you: true } : p));
    if (sample) return json(200, { sample: true, me: People.meView(me), people: People.samplePeople(now), emailOnly: false, signedOutAt: "", canChange: People.isPerson(me) });
    try {
      const st = await People.readState(authStore());
      return json(200, { me: People.meView(me), people: mark(st.list.map((p) => People.personView(p, now))), emailOnly: st.emailOnly, signedOutAt: st.signedOutAt || "", canChange: People.isPerson(me) });
    } catch (e) { return peopleFail(e); }
  }
  if (req.method !== "POST") return json(405, { error: "Use GET or POST" });
  if (req.headers.get("origin") !== url.origin) return json(403, { error: "Wrong origin" });
  const b = await bodyJSON(req);
  if (!b) return json(400, { error: "Bad request" });
  if (sample) return json(200, { ok: false, sample: true, error: "This is the sample: nothing is saved." });
  const linkOf = (token) => url.origin + "/set-password#" + token;
  try {
    if (route === "people") { const r = await People.addPerson(authStore(), now, b); return json(200, { ok: true, person: r.person, how: howFirst(r.person) }); }
    if (route === "people/reset") { const r = await People.newLink(authStore(), now, b, me); return json(200, { ok: true, person: r.person, link: linkOf(r.token) }); }
    if (route === "people/coowner") return json(200, { ok: true, ...(await People.setCoOwner(authStore(), now, b, me)) });
    if (route === "people/calendar") return json(200, { ok: true, ...(await People.setCalendarAccess(authStore(), now, b, me)) });
    if (route === "people/disable") return json(200, { ok: true, ...(await People.setDisabled(authStore(), now, b, me)) });
    if (route === "people/owner") return await ownerEmailRoute(b, me, context, secret, now);
    if (route === "people/clear") { const r = await People.clearPassword(authStore(), now, b, me); return json(200, { ok: true, person: r.person, how: howAgain(r.person) }); }
    if (route === "people/signout-all") {
      const r = await People.signOutEveryone(authStore(), now, me);
      /* the one who pressed it is signed out too: this device's cookie goes at once */
      return json(200, { ok: true, ...r }, { "Set-Cookie": clearCookie() });
    }
  } catch (e) { return peopleFail(e); }
  return json(404, { error: "Not found" });
}

/* 6 Dec 2026 (review): "Your email". Moving it once Luke has his own password needs that password, and that check is a
   guess like any login's: the same lockout (counted before the check, its own misses taken back when right). */
async function ownerEmailRoute(b, me, context, secret, now) {
  const auth = authStore();
  /* 2 Jan 2027 (co-owner): identity, not a capability: owner rights never reach Luke's own email */
  if (!People.isRealOwner(me)) return peopleFail(new People.PeopleError("Only Luke can set his own email.", 403, "owner_only"));
  if (!(await People.ownerEmailNeedsCurrent(auth, b)) || typeof b.current !== "string" || !b.current) {
    const r = await People.setOwnerEmail(auth, now, b, me);
    return json(200, { ok: true, person: r.person });
  }
  const key = await ipKey(context && context.ip, secret), target = "o" + People.tokenHash("owner-email").slice(0, 16);
  let c;
  try { c = await countTry(auth, key, target, now); } catch { return json(503, { error: "Can't save it just now. Try again in a minute." }); }
  if (c.busy) return json(429, { error: "Too many tries at once. Wait a moment." });
  if (c.locked) return json(429, { error: `Too many tries. Wait ${Math.ceil((WINDOW_MS - (now - c.locked.t)) / 60000)} min.` });
  const r = await People.setOwnerEmail(auth, now, b, me);
  try { await clearTries(auth, key, target, now); } catch {}
  return json(200, { ok: true, person: r.person });
}

/* One UTC day's keys, parsed. 30 Nov 2026 (HQ speed): on the real store a day is asked for once per request and a
   FINISHED day comes from its index, one get instead of a list (netlify/lib/day-index.mjs: store.day). The
   made-up sample store has no index and is listed as before. */
const dayOf = (store, prefix, utcDay, parse) => (typeof store.day === "function" ? store.day(prefix, utcDay, parse)
  : store.list({ prefix: prefix + utcDay + "/" }).then((r) => r.blobs.map((b) => parse(b.key))));

/* One page's summary for these São Paulo days: the kept days put together + the open days' keys (V = this
   request's visits, netlify/lib/visit-days.mjs), plus any rolled-up (90+ days old) summaries. */
async function load(store, V, spDays, page, opts) {
  const utc = utcDaysFor(spDays);
  const s = V.summary(spDays, page, opts);

  const cutoff = addDays(new Date().toISOString().slice(0, 10), -88);
  const old = utc.filter((d) => d < cutoff);
  if (old.length) {
    const keep = new Set(spDays);
    const rolled = await Promise.all(old.map((d) => store.get("daily/" + d + ".json", { type: "json" }).catch(() => null)));
    for (const r of rolled) {
      const day = r && r.pages && r.pages[page];
      if (!day) continue;
      for (const d of Object.keys(day.days || {})) if (!keep.has(d)) delete day.days[d];
      mergeSummary(s, day);
    }
  }
  return s;
}

async function loadHealth(store, spDays) {
  const utc = utcDaysFor([...new Set([...spDays, spDay(Date.now())])]);
  /* the two "last send" records are read beside the days, not after them (30 Nov 2026) */
  const lastP = Promise.all([LAST_KEY, LAST_ERROR_KEY].map((k) => store.get(k, { type: "json" }).catch(() => null)));
  const lists = await Promise.all(utc.map((d) =>
    dayOf(store, HEALTH_PREFIX, d, parseHealthKey).catch(() => [])));
  const h = healthSummary(lists.flat(), spDays);
  h.pages = pageHealth(lists.flat(), spDays); /* L6: per song page */
  const [last, lastErr] = await lastP;
  const show = (r) => r && { ok: r.ok, time: spTime(r.ts), agoMs: Date.now() - r.ts, events: r.events, message: r.message, detail: r.detail, test: r.test };
  h.last = show(last);
  h.lastErrorFull = show(lastErr);
  return h;
}

/* Where the numbers come from: the real Blob stores and Meta settings, or (sample) the made-up ones. */
function envFor(context, sample, now = Date.now()) {
  /* blobs / meta: this request's stopwatches (Server-Timing). asked: Meta itself was asked (not the hour's copy). */
  const watch = { blobs: meter(), meta: meter(), asked: 0 };
  if (sample) return { ...sampleEnv(), ...watch, now, after: null, later: null, sent() {} };
  const prod = context.deploy?.context === "production";
  const after = context && typeof context.waitUntil === "function" ? (p) => { try { context.waitUntil(p); } catch {} } : null;
  /* later(fn): work for after the answer is out (summing a day that had no sum yet). It starts only when the
     handler says the answer is built (sent()), so it never takes time from the answer itself. */
  let sent; const out = new Promise((ok) => { sent = ok; });
  const later = after ? (fn) => after(out.then(fn).catch(() => {})) : null;
  return {
    ...watch,
    sample: false, now, after, later, sent,
    stats: dayView(prod ? getStore("stats") : getDeployStore("stats"), { scope: prod ? "production" : "preview", now, after, meter: watch.blobs }),
    cache: readOnce(prod ? getStore("meta-cache") : getDeployStore("meta-cache"), watch.blobs, { once: false }),
    token: Netlify.env.get("META_ADS_TOKEN") || "",
    account: (Netlify.env.get("META_AD_ACCOUNT_ID") || DEFAULT_ACCOUNT).replace(/\D/g, ""),
    testMode: !!Netlify.env.get("META_TEST_EVENT_CODE"),
  };
}

/* Meta's rows for these São Paulo days, from the days kept in `meta-cache` (netlify/lib/meta-days.mjs, read-only).
   Meta itself is asked only for a day that has no copy yet; a day that is due is read again after the answer.
   -> { rows, at } | { error } */
async function metaRows(env, days, level) {
  const r = await env.meta.track(readDays({ cache: env.cache, token: env.token, account: env.account, level, days, now: env.now, after: env.after, offline: !!env.sample }));
  if (r.asked) env.asked++;
  if (r.error) console.error("meta " + (level === "ad" ? "spend" : "cap") + ": " + r.error); /* scrubbed: never the token */
  return r;
}
const adRows = (env, days) => metaRows(env, days, "ad");

/* Cost per tap: Meta spend for these days, matched to real (people-only) Spotify taps of every song.
   V: this request's visits, or (30 Nov 2026) the visits still on their way: Meta's days are read meanwhile */
async function loadSpend(env, spDays, visitsOrPromise, current) {
  if (!env.token) return { connected: false };
  const [r, V] = await Promise.all([adRows(env, spDays), visitsOrPromise]);
  if (r.error) return { connected: true, error: r.error };
  const got = r;
  const songs = LINKS.filter((l) => l.date).map((l) => ({ id: l.id, title: l.title, ...adTaps(V.summary(spDays, l.id)) }));
  return { ...spendReport(got.rows, songs, current), fetched: spTime(got.at) };
}

/* The monthly ad cap: the whole Meta ad account, 1st of this month .. today (São Paulo), from the kept days
   (30 Nov 2026; it was one read of the month, cached an hour). READ-ONLY, display only. */
const daysFrom = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 800; d = addDays(d, 1)) out.push(d); return out; };
async function loadCap(env) {
  if (!env.token) return { connected: false };
  const today = spDay(Date.now()), since = today.slice(0, 8) + "01";
  /* this month's rate is asked for beside Meta, not after it (30 Nov 2026); the month is the cap's own (capReport) */
  const fxP = loadFx(env, today.slice(0, 7), today).catch(() => null);
  const got = await metaRows(env, daysFrom(since, today), "account");
  if (got.error) return { connected: true, error: got.error };
  const rep = capReport(got.rows, today);
  const fx = rep.month === today.slice(0, 7) ? await fxP : await loadFx(env, rep.month, today).catch(() => null);
  const eur = fx && !fx.error ? convert(rep.spent, rep.currency, "EUR", fx) : null;
  return { connected: true, ...rep, fetched: spTime(got.at), fx: eur == null ? null : { eur, rate: fx[rep.currency], days: fx.days } };
}

/* This month's average exchange rates (ECB), cached 12 h. Estimates for reading only. */
async function loadFx(env, month, today) {
  const cache = env.cache;
  const key = `fx/${month}.json`;
  let got = null;
  try { got = await cache.get(key, { type: "json" }); } catch {}
  if (got && Date.now() - got.at < FX_TTL_MS) return got.fx;
  const fx = await fetchMonthAverage(month, today);
  if (fx.error) return got ? got.fx : fx;
  try { await cache.setJSON(key, { at: Date.now(), fx }); } catch {}
  return fx;
}

/* /hq's Today, Songs and Ads in one go: every song for the range, yesterday across all songs, Meta
   spend + cost per tap per ad / day / song (read-only, cached an hour), the Meta-only cap, events
   health and the key line. People-only, exactly like the per-link numbers.
   Stage 2 (11 Nov 2026) adds, for the Today briefing, whatever range is picked:
     prev    the period before (same length; a range ending today is compared with the same stretch
             of time for taps/people, whole days for spend because Meta only has whole days),
     series  per day in the range: taps, people (all songs) and spend,
     recent  the last 8 finished days (spend, taps, people per day) and every ad over the last 7.
   One read of Meta's kept days covers all of it. */
async function overview(env, r, now) {
  const today = spDay(now), yday = addDays(today, -1);
  const d8 = daysFrom(addDays(yday, -7), yday), d7 = d8.slice(1);
  const songs = LINKS.filter((l) => l.date);
  const all = [...new Set([...r.days, ...r.prev, ...d8])].sort();
  /* 30 Nov 2026 (HQ speed): the visits, Meta's ad rows, the cap, Meta's events health and the key record are asked
     for at once. It was the visits, THEN Meta, THEN the cap and the health side by side: three rounds, two of them
     lists. Nothing here depends on the visits except the sums below. */
  const quiet = (p) => { p.catch(() => {}); return p; };
  const adP = env.token ? quiet(adRows(env, all)) : null;
  const capP = loadCap(env).catch((e) => { console.error("meta cap failed", e?.name || e); return { connected: true, error: "Couldn't read Meta spend" }; });
  const healthP = loadHealth(env.stats, r.days).catch(() => null);
  const keyP = quiet(Promise.resolve(readKeyHealth(env.cache)));
  const until = r.days[r.days.length - 1] === today ? now - r.days.length * 86400000 : undefined;
  /* 30 Nov 2026 (range speed): the finished days come from their sums, only the open ones from their keys */
  const V = await visits(env.stats, { days: all, now, until, later: env.later, tail: true });
  const per = await Promise.all(songs.map(async (l) => {
    const s = await load(env.stats, V, r.days, l.id, {});
    const pv = V.summary(r.prev, l.id, { until });
    const y = V.summary([yday], l.id);
    const rec = V.summary(d8, l.id);
    const w = adTaps(V.summary(d7, l.id));
    return { id: l.id, title: l.title, date: l.date, cover: l.cover, path: l.path, track: !!l.track, visits: s.visits, people: s.unique, taps: s.taps,
      y: { people: y.unique, taps: y.taps }, pv: { visits: pv.visits, people: pv.unique, taps: pv.taps }, days: s.days, rec: rec.days, tapsByAd7: w.tapsByAd, ...adTaps(s) };
  }));
  const sum = (f) => per.reduce((n, s) => n + (f(s) || 0), 0);
  const yesterday = { d: yday, people: sum((s) => s.y.people), taps: sum((s) => s.y.taps), spend: null, cpt: null, currency: "" };
  const prev = { days: r.prev.length, visits: sum((s) => s.pv.visits), people: sum((s) => s.pv.people), taps: sum((s) => s.pv.taps), spend: null };
  /* "All time" has no period before it: nothing to compare, so the page shows no change (24 Nov 2026) */
  if (r.range === "all") { prev.visits = null; prev.people = null; prev.taps = null; }
  const series = r.days.map((d) => ({ d, taps: sum((s) => (s.days[d] || {}).t), people: sum((s) => (s.days[d] || {}).u), spend: null }));
  const recent = { days: d8.map((d) => ({ d, taps: sum((s) => (s.rec[d] || {}).t), people: sum((s) => (s.rec[d] || {}).u), spend: null })), ads7: [] };
  let spend = { connected: false };
  if (env.token) {
    const got = await adP;
    if (got.error) spend = { connected: true, error: got.error };
    else {
      const inRange = new Set(r.days);
      const rows = got.rows.filter((x) => inRange.has(x.day));
      const forSpend = per.map((s) => ({ id: s.id, title: s.title, taps: s.taps, tapsByAd: s.tapsByAd, tapsByDay: s.tapsByDay }));
      const reps = per.map((s) => spendReport(rows, forSpend, s.id));
      const base = reps[0] || spendReport(rows, forSpend, "");
      spend = { connected: true, currency: base.currency, total: base.total, unmatched: base.unmatched, fetched: spTime(got.at),
        ads: reps.flatMap((x, i) => x.ads.map((a) => ({ song: per[i].title, ...a }))).sort((a, b) => b.spend - a.spend),
        days: base.allDays, songs: base.songs, ...(r.adsOnly ? {campaigns:campaigns(rows)} : {}) };
      const byDay = {};
      for (const x of got.rows) byDay[x.day] = (byDay[x.day] || 0) + x.spend;
      const r2 = (n) => Math.round(n * 100) / 100;
      const cur = (got.rows.find((x) => x.currency) || {}).currency || "";
      yesterday.spend = r2(byDay[yday] || 0); yesterday.currency = cur;
      yesterday.cpt = yesterday.taps && yesterday.spend ? yesterday.spend / yesterday.taps : null;
      prev.spend = r.range === "all" ? null : r2(r.prev.reduce((n, d) => n + (byDay[d] || 0), 0)); prev.currency = cur;
      for (const x of series) x.spend = r2(byDay[x.d] || 0);
      for (const x of recent.days) x.spend = r2(byDay[x.d] || 0);
      /* every ad over the last 7 finished days, with its people-only taps and its song */
      const w7 = new Set(d7), ads = {};
      const forSong = per.map((s) => ({ id: s.id, title: s.title, tapsByAd: s.tapsByAd7 }));
      for (const x of got.rows) {
        if (!w7.has(x.day)) continue;
        const k = adKey(x.ad);
        const a = ads[k] || (ads[k] = { ad: x.ad, campaign: x.campaign, spend: 0, taps: 0, currency: x.currency || cur, song: "" });
        a.spend += x.spend;
      }
      for (const [k, a] of Object.entries(ads)) {
        a.spend = r2(a.spend);
        a.taps = per.reduce((n, s) => n + (s.tapsByAd7[k] || 0), 0);
        const id = songOf({ ad: a.ad, campaign: a.campaign, adset: "" }, forSong);
        a.song = id ? (per.find((s) => s.id === id) || {}).title || "" : "";
      }
      recent.ads7 = Object.values(ads).sort((a, b) => b.spend - a.spend);
    }
  }
  const [cap, health, keyBefore] = await Promise.all([capP, healthP, keyP]);
  /* the key line reflects this answer's own reads: when Meta itself was asked just now, its record is read again */
  const keyRec = env.asked ? await readKeyHealth(env.cache) : keyBefore;
  if (health) health.testMode = env.testMode;
  /* L6: each song page's own Meta record, then the home card (what is on it, and what the rule says) */
  const pages = (health && health.pages) || {};
  if (health) delete health.pages;
  for (const s of per) s.health = pages[s.id] || null;
  return {
    range: r.range, days: r.days.length, from: r.days[0], to: r.days[r.days.length - 1],
    /* for /hq's "Data health": the newest visit record the counter wrote (any page, bots too) */
    lastEventAt: V.lastEventAt(),
    songs: per.map(({ y, pv, days, rec, tapsByAd, tapsByDay, tapsByAd7, ...s }) => s), yesterday, prev, series, recent, spend, cap, health,
    homeCard: { now: homeCardNow(), due: homeCardSong(SONGS, today) },
    metaKey: keyHealth(keyRec, !!env.token, now), sample: env.sample || undefined, generated: new Date(now).toISOString(),
  };
}

/* Luke's "Don't count this device": a long-lived cookie set by the server (Safari keeps those; it
   wipes script-set storage after 7 days without a visit). Sent with every /api/hit beacon. */
const NOSTAT = "bs_nostat";
function nostatCookie(on) {
  return on
    ? `${NOSTAT}=1; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax`
    : `${NOSTAT}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
}

export default async (req, context) => {
  const secret = Netlify.env.get("ADMIN_KEY") || Netlify.env.get("STATS_KEY");
  if (!secret) return json(503, { error: "ADMIN_KEY is not set on Netlify" });

  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/admin\/?/, "");

  if (route === "login" && req.method === "POST") return login(req, context, secret);
  /* 6 Dec 2026 (A1b): whether the login needs an email (the form asks before it is shown). Nothing else, no login. */
  if (route === "login" && req.method === "GET") {
    try { return json(200, { emailOnly: (await People.readState(authStore())).emailOnly }); } catch { return json(200, { emailOnly: false, unknown: true }); }
  }
  if (route === "logout" && req.method === "POST") return json(200, { ok: true }, { "Set-Cookie": clearCookie() });
  if (route === "password/check" || route === "password/set") return passwordRoute(req, route, secret);

  /* 5 Dec 2026: who the cookie is (the owner, or an enabled person on the same password version) */
  const me = await People.who(req, { secret, store: authStore });
  if (!me) return json(401, { error: "Not logged in" });
  /* the open page touches this every couple of minutes so the cookie slides forward another 30 days */
  if (route === "session" && req.method === "GET") {
    const fresh = await makeSession(secret, Date.now(), People.sessionFor(me));
    return json(200, { ok: true, me: People.meView(me) }, { "Set-Cookie": sessionCookie(fresh) });
  }
  if (!People.isAdmin(me)) return json(403, { error: "This login can't open HQ yet." });
  if (route === "people" || route.startsWith("people/")) return peopleRoute(req, route, me, context, secret);
  if (route === "password/change") return changeRoute(req, context, secret, me);
  if (route === "exclude" && req.method === "POST") {
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) return json(403, { error: "Wrong origin" });
    let on = true;
    try { on = (await req.json()).on !== false; } catch {}
    return json(200, { ok: true, excluded: on }, { "Set-Cookie": nostatCookie(on) });
  }
  if (req.method !== "GET" || (route !== "data" && route !== "csv" && route !== "overview")) return json(404, { error: "Not found" });

  const adsOnly = url.searchParams.get("view")==="ads";
  const picked = LINKS.find((l) => l.id === url.searchParams.get("link"));
  if (adsOnly && route !== "overview" && url.searchParams.has("link") && !picked) {
    return json(400, { error: "Choose an available page" });
  }
  const link = picked || defaultLink();
  const r = resolveRange({
    range: url.searchParams.get("range") || "7d",
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  /* A range that ends today is only partly over: compare it with the same stretch of the
     previous period, not the whole of it. */
  const now = Date.now();
  const env = envFor(context, url.searchParams.get("sample") === "1", now);
  const store = env.stats;
  const bots = url.searchParams.get("bots") === "1";
  const until = r.days[r.days.length - 1] === spDay(now) ? now - r.days.length * 86400000 : undefined;
  /* Server-Timing: blobs = the time at least one blob call was on its way, meta = the same for Meta's reads
     (the hour's copy, or Meta itself when the copy is too old), total; reply() adds send (text + packing).
     What is left of total after blobs is the sums. */
  const timing = () => {
    const total = Date.now() - now;
    return [timingPart("blobs", env.blobs.ms, `${env.blobs.n} calls, ${env.blobs.reused} reused`), timingPart("meta", env.meta.ms, env.meta.n ? (env.asked ? "Meta was asked" : "from the kept days") : "not read"), timingPart("total", total)];
  };

  try {
    if (route === "overview") {
      const result = await overview(env, { ...r, prev: r.prev, adsOnly }, now);
      return reply(req, 200, adsOnly ? adsView(result) : result, NO_STORE, timing());
    }
    if (route === "csv") {
      /* every visit of the range: always from the keys, never from a day's sums */
      const s = await load(store, await visits(store, { days: r.days, now, raw: true }), r.days, link.id, { bots });
      const name = `${link.id}-visits-${r.days[0]}-to-${r.days[r.days.length - 1]}.csv`;
      return new Response(toCSV(visitLog(s)), {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, ...NO_STORE },
      });
    }
    /* 30 Nov 2026 (HQ speed): everything at once. It was this range's visits, THEN the period before (listed again),
       the health keys and Meta, THEN the key record: two rounds of lists and a read in a row. */
    /* 30 Nov 2026 (range speed): this range and the one before are one load: the finished days from their sums,
       the open ones (and the day "the same stretch" ends in) from their keys. "Show everyone" is built from the
       keys alone, as before. */
    const visitsP = visits(store, { days: [...new Set([...r.prev, ...r.days])], now, until, raw: bots, later: env.later, logDays: r.days });
    visitsP.catch(() => {});
    const [cur, prev, health, spend, cap, keyBefore] = await Promise.all([
      visitsP.then(async (V) => { const s = await load(store, V, r.days, link.id, { bots }); const kept = await V.log(s); if (kept) s._log = kept; return s; }),
      visitsP.then((V) => load(store, V, r.prev, link.id, { bots, until })),
      adsOnly ? null : loadHealth(store, r.days).catch(() => null),
      link.date ? loadSpend(env, r.days, visitsP, link.id).catch((e) => { console.error("meta spend failed", e?.name || e); return { connected: true, error: "Couldn't read Meta spend" }; }) : null,
      adsOnly ? null : loadCap(env).catch((e) => { console.error("meta cap failed", e?.name || e); return { connected: true, error: "Couldn't read Meta spend" }; }),
      adsOnly ? null : Promise.resolve(readKeyHealth(env.cache)).catch(() => null),
    ]);
    if (adsOnly) {
      const report = dashboard(cur, prev, r.days, link.id, { spend, bots, sample: env.sample || undefined }, r.prev);
      return reply(req, 200, trafficView({ ...report, range: r.range, generated: new Date().toISOString() }), NO_STORE, timing());
    }
    if (health) health.testMode = env.testMode;
    /* it reflects the reads above: when Meta itself was asked just now, its record is read again */
    const metaKey = keyHealth(env.asked ? await readKeyHealth(env.cache) : keyBefore, !!env.token);
    const extra = { health, spend, cap, bots, metaKey, sample: env.sample || undefined, excluded: readCookie(req.headers.get("cookie"), NOSTAT) === "1" };
    return reply(req, 200, { ...dashboard(cur, prev, r.days, link.id, extra, r.prev), range: r.range, generated: new Date().toISOString() }, NO_STORE, timing());
  } catch (e) {
    console.error("admin data failed", e);
    return json(500, { error: "Could not read the numbers" });
  } finally {
    env.sent(); /* the answer is built: what was left for afterwards may start */
  }
};

export const config = { path: "/api/admin/*" };
