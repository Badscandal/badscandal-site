/* 2 Jan 2027: the "Give owner rights" button in People is always there for Luke, and it works "anyway".
   Luke (verbatim): "i don't see an option to add her as owner in people", "i want lilian to be able to post now", and
   then "just add the button so i can press it and give her admin access anyway". Earlier: "lilian is an owner like me
   she get's everything i have".
   What it pins:
   - the page: for Luke, every turned-on login that isn't his own shows Give / Take owner rights, whatever its role,
     password or open one-time link; a turned-off login shows Turn on; a co-owner or plain admin never sees it;
   - the confirm says, in one line each, when the login has no password yet, a link is open, or it becomes an admin;
   - the server: Luke only; never Luke's own login or yourself; a turned-off login is refused (turn it on first); a
     creator, a login with no password and one with an open link are given the rights, made an admin in the same
     write, logged in coOwnerLog; taking them away never changes the role; a reset still takes them off;
   - someone given them before her first sign-in signs in with her email and the old HQ password, makes her own,
     and has owner rights (Post now) from then on;
   - the offline helper: the page is network-first, its copy for offline only; a People page from an older HQ says so.
   Every name, email and password is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import vm from "node:vm";
import * as People from "../netlify/lib/people.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const OLD = "made up old shared password four";
const ENV = { ADMIN_KEY: OLD, STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 });
const { default: admin } = await import("../netlify/functions/admin.mjs");
const ORIGIN = "https://badscandal.com";
let ip = 1;
const ctx = () => ({ ip: "198.51.100." + (100 + ip), deploy: { context: "production" } });
const auth = () => globalThis.__stores.get("admin-auth") || (globalThis.__stores.set("admin-auth", memoryDesk()), globalThis.__stores.get("admin-auth"));
const req = (path, { method = "GET", body, cookie, origin = method === "POST" ? ORIGIN : null } = {}) =>
  new Request(ORIGIN + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
const A = async (path, o = {}) => { const r = await admin(req("/api/admin/" + path, o), ctx()); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, set: r.headers.get("set-cookie") || "" }; };
const cookieOf = (set) => set.split(";")[0];
const OWNER_COOKIE = cookieOf(sessionCookie(await makeSession(OLD)));
const LUKE_MAIL = "owner@example.com", HER_MAIL = "person@example.com", THIRD_MAIL = "third@example.com";
const doc = async () => auth().get(People.USERS_KEY, { type: "json" });
const ids = async () => Object.fromEntries((await doc()).users.map((u) => [u.email, u.id]));
const coOwner = (cookie, id, on) => A("people/coowner", { method: "POST", cookie, body: { id, on } });
async function firstSignIn(email, password) {
  const one = await A("login", { method: "POST", body: { email, password: OLD } });
  assert.equal(one.j.setPassword, true, JSON.stringify(one.j));
  const set = await A("password/set", { method: "POST", body: { token: one.j.token, password } });
  assert.equal(set.s, 200, JSON.stringify(set.j));
  return { cookie: cookieOf(set.set), me: set.j.me };
}
/* Luke with his own login; Lilian added but NOT signed in yet (no password of her own); a third with a password */
async function setup() {
  ip++;
  await auth().delete(People.USERS_KEY);
  assert.equal((await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: LUKE_MAIL } })).s, 200);
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL } });
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Third Sample", email: THIRD_MAIL } });
  const luke = (await firstSignIn(LUKE_MAIL, "lukes own made up password")).cookie;
  const third = (await firstSignIn(THIRD_MAIL, "third made up password")).cookie;
  ip++;
  return { luke, third, id: await ids() };
}

/* ---------- the server ---------- */
test("Luke gives owner rights to a login with no password yet: no refusal, logged; she signs in and has them", async () => {
  const { luke, id } = await setup();
  const before = (await doc()).users.find((u) => u.email === HER_MAIL);
  assert.equal(before.hash, "", "she hasn't made her own password yet");
  const on = await coOwner(luke, id[HER_MAIL], true);
  assert.equal(on.s, 200, JSON.stringify(on.j));
  assert.deepEqual([on.j.person.coOwner, on.j.person.role, on.j.person.hasPassword], [true, "admin", false]);
  const her = (await doc()).users.find((u) => u.email === HER_MAIL);
  assert.equal(her.coOwnerLog.length, 1);
  assert.deepEqual([her.coOwnerLog[0].on, her.coOwnerLog[0].by, her.coOwnerLog[0].roleWas], [true, id[LUKE_MAIL], undefined]);
  /* her first sign-in: email + the old HQ password, then her own; from then on she has owner rights (Post now) */
  ip++;
  const first = await firstSignIn(HER_MAIL, "her own made up password");
  assert.deepEqual(first.me, { name: "Lilian Sample", role: "admin", owner: true, coOwner: true });
  assert.deepEqual((await A("session", { cookie: first.cookie })).j.me, { name: "Lilian Sample", role: "admin", owner: true, coOwner: true });
  const w = await People.who(req("/", { cookie: first.cookie }), { secret: OLD, store: auth() });
  assert.ok(People.hasOwnerRights(w) && !People.isRealOwner(w), "owner rights, never Luke himself");
  assert.equal(w.name, "Lilian Sample");
});

test("an open one-time link or a creator's login: given anyway; a creator is made an admin in the same write", async () => {
  const { luke, third, id } = await setup();
  /* an open link on a login with a password */
  assert.equal((await A("people/reset", { method: "POST", cookie: luke, body: { id: id[THIRD_MAIL] } })).s, 200);
  const linked = await coOwner(luke, id[THIRD_MAIL], true);
  assert.equal(linked.s, 200, JSON.stringify(linked.j));
  assert.equal(linked.j.person.coOwner, true);
  assert.ok(linked.j.person.link && linked.j.person.link.open, "the link stays as it was");
  void third;
  /* a creator (put in the document directly: People never makes one yet) */
  const store = auth(), d = await doc();
  d.users.push({ id: "ucreator002", name: "Creator Sample", email: "creator@example.com", role: "creator", salt: "", hash: "", pv: 1, disabled: false, link: null, scheduleOwn: true });
  await store.setJSON(People.USERS_KEY, d);
  const cr = await coOwner(luke, "ucreator002", true);
  assert.equal(cr.s, 200, JSON.stringify(cr.j));
  assert.deepEqual([cr.j.person.role, cr.j.person.coOwner, cr.j.person.scheduleOwn], ["admin", true, undefined]);
  const stored = (await doc()).users.find((u) => u.id === "ucreator002");
  assert.deepEqual([stored.role, stored.coOwner, stored.coOwnerLog.length, stored.coOwnerLog[0].roleWas], ["admin", true, 1, "creator"]);
  /* taking them away never demotes: the login stays an admin */
  const off = await coOwner(luke, "ucreator002", false);
  assert.deepEqual([off.s, off.j.person.role, off.j.person.coOwner], [200, "admin", undefined]);
  const after = (await doc()).users.find((u) => u.id === "ucreator002");
  assert.deepEqual([after.role, after.coOwnerLog.length, after.coOwnerLog[1].on], ["admin", 2, false]);
  /* pressing it again changes nothing and logs nothing */
  assert.equal((await coOwner(luke, "ucreator002", false)).s, 200);
  assert.equal((await doc()).users.find((u) => u.id === "ucreator002").coOwnerLog.length, 2);
});

test("still refused: anyone but Luke, Luke's own login, yourself, and a turned-off login (turn it on first)", async () => {
  const { luke, third, id } = await setup();
  const r = await coOwner(third, id[HER_MAIL], true);
  assert.deepEqual([r.s, r.j.code], [403, "owner_only"]);
  assert.equal((await coOwner(luke, id[LUKE_MAIL], true)).s, 403, "not Luke's own login");
  assert.equal((await coOwner(OWNER_COOKIE, id[LUKE_MAIL], true)).s, 403, "not from the shared login either");
  /* a co-owner can't give or take them */
  assert.equal((await coOwner(luke, id[THIRD_MAIL], true)).s, 200);
  ip++;
  assert.equal((await coOwner(third, id[HER_MAIL], true)).j.code, "owner_only");
  assert.equal((await coOwner(third, id[THIRD_MAIL], false)).j.code, "owner_only");
  /* a turned-off login */
  await A("people/disable", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], disabled: true } });
  const off = await coOwner(luke, id[HER_MAIL], true);
  assert.deepEqual([off.s, off.j.code], [409, "disabled"]);
  assert.match(off.j.error, /Lilian Sample is turned off\. Turn them on first\./);
  assert.equal((await doc()).users.find((u) => u.email === HER_MAIL).coOwner, undefined);
  /* the direct call too */
  await assert.rejects(People.setCoOwner(auth(), Date.now(), { id: id[HER_MAIL], on: true }, { id: id[THIRD_MAIL], owner: true, coOwner: true }), (e) => e.status === 403);
});

test("a password reset still takes owner rights off (a different action)", async () => {
  const { luke, id } = await setup();
  assert.equal((await coOwner(luke, id[THIRD_MAIL], true)).s, 200);
  const cleared = await A("people/clear", { method: "POST", cookie: luke, body: { id: id[THIRD_MAIL] } });
  assert.equal(cleared.s, 200);
  assert.equal(cleared.j.person.coOwner, undefined);
  const t = (await doc()).users.find((u) => u.email === THIRD_MAIL);
  assert.deepEqual([t.coOwnerLog.at(-1).on, t.coOwnerLog.at(-1).why, t.role], [false, "reset", "admin"]);
  /* and Luke can give them again straight away, no password needed */
  assert.equal((await coOwner(luke, id[THIRD_MAIL], true)).j.person.coOwner, true);
});

/* ---------- the page ---------- */
const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
test("People: the button for Luke on every turned-on login but his own, whatever role, password or link", () => {
  const hq = src("js/hq.js");
  const line = hq.split("\n").find((l) => l.includes('data-ppco="') === false && /^\s+if \(luke && !sample && !p\.owner && !p\.you/.test(l));
  assert.ok(line, "the one condition for the button");
  assert.equal(line.trim(), "if (luke && !sample && !p.owner && !p.you && !p.disabled && ppl.arm !== p.id && ppl.armClear !== p.id && ppl.armCalendar !== p.id && ppl.armCo !== p.id)");
  assert.doesNotMatch(line, /role|hasPassword|p\.link/);
  assert.match(hq, /\(p\.coOwner \? "Take owner rights" : "Give owner rights"\)/);
  /* Luke himself only: not a co-owner, not a plain admin */
  assert.match(hq, /luke = owner && !me\.coOwner/);
  assert.match(hq, /if \(t\.hasAttribute\("data-ppco"\) && me && me\.owner && !me\.coOwner && !sample && !ppl\.busy\)/);
  /* a turned-off row shows Turn on only */
  assert.match(hq, /if \(p\.disabled\) acts = '<button type="button" class="pp-btn" data-ppon="/);
  /* a creator's row says so */
  assert.match(hq, /\(p\.role === "creator" \? " · Creator" : " · Admin"\)/);
});

test("the confirm says what applies to this login, one line each, and never blocks", async () => {
  await import("../js/hq-lib.js");
  const L = globalThis.HQLib;
  const base = /^Give Lilian Sample owner rights\? They get everything you have in HQ \(Post now/;
  const plain = L.coOwnerQuestion({ name: "Lilian Sample", role: "admin", hasPassword: true, link: null });
  assert.match(plain, base);
  assert.doesNotMatch(plain, /password yet|link is still open|becomes an admin/);
  const fresh = L.coOwnerQuestion({ name: "Lilian Sample", role: "admin", hasPassword: false, link: null });
  assert.match(fresh, base);
  assert.match(fresh, / Lilian Sample hasn't made their own password yet: they set one the first time they sign in\. Until they do, anyone with the old HQ password and their email could sign in as them\.$/);
  const linked = L.coOwnerQuestion({ name: "Lilian Sample", role: "admin", hasPassword: true, link: { open: true, exp: 1 } });
  assert.match(linked, / Their one-time link is still open: whoever opens it sets their password\.$/);
  /* a first sign-in in progress (its 10-minute token is kept as a link with first: true) is said as that, not as a link */
  const signing = L.coOwnerQuestion({ name: "Lilian Sample", role: "admin", hasPassword: false, link: { open: true, exp: 1, first: true } });
  assert.match(signing, / They are signing in for the first time right now: that sign-in sets their password\.$/);
  assert.doesNotMatch(signing, /one-time link/);
  const creator = L.coOwnerQuestion({ name: "Creator Sample", role: "creator", hasPassword: false, link: null });
  assert.match(creator, / Their login becomes an admin\. Creator Sample hasn't made their own password yet/);
  /* taking them away: no notes */
  assert.equal(L.coOwnerQuestion({ name: "Lilian Sample", coOwner: true, hasPassword: false }),
    "Take owner rights from Lilian Sample? They keep their login as an admin, without Post now, the Calendar planner and the other owner controls.");
});

test("People from an older HQ never shows silently: it checks the live version on opening and offers Reload", () => {
  const hq = src("js/hq.js");
  assert.match(hq, /drawPeople\(\); loadPeople\(\);\n    checkVersion\(function \(\) \{ if \(!\$\("peopleSheet"\)\.hidden\) drawPeople\(\); \}, true\);/);
  assert.match(hq, /\(!force && Date\.now\(\) - versionAt < 60000\)/, "People always asks; other checks keep the 60 s limit");
  assert.match(hq, /if \(newVersion && !sample\) h \+= '<p class="pp-how" role="status">A newer HQ is out\. This page may be missing something new\. <button type="button" class="pp-btn main" data-ppreload="1">Reload<\/button><\/p>';/);
  assert.match(hq, /if \(t\.hasAttribute\("data-ppreload"\)\) \{ try \{ location\.reload\(\); \} catch \(e\) \{\} return; \}/);
});

/* ---------- the offline helper ---------- */
function basic(body) { const r = new Response(body, { status: 200 }); Object.defineProperty(r, "type", { value: "basic" }); return r; }
function loadSW(fetchImpl, entries) {
  const handlers = {}, timers = [], store = new Map(entries || []);
  const cache = { match: async (k) => { const r = store.get(typeof k === "string" ? k : k.url); return r ? r.clone() : undefined; }, put: async (k, r) => { store.set(k, r); }, keys: async () => [], delete: async () => true };
  const c = {
    self: { addEventListener(t, fn) { handlers[t] = fn; }, skipWaiting() { return Promise.resolve(); }, clients: { claim() { return Promise.resolve(); } } },
    location: { origin: ORIGIN },
    caches: { open: async () => cache, match: async () => undefined, keys: async () => [], delete: async () => true },
    fetch: fetchImpl, setTimeout(fn, ms) { const t = { fn, ms }; timers.push(t); return t; }, clearTimeout(t) { if (t) t.cleared = true; },
    Response, URL, Promise
  };
  c.self.location = c.location;
  vm.runInNewContext(src("hq-sw.js"), c);
  const ask = (path, mode) => { let p = null; handlers.fetch({ request: { url: ORIGIN + path, mode, method: "GET" }, respondWith(x) { p = x; }, waitUntil() {} }); return p; };
  return { timers, ask };
}
test("the offline helper: the page from the network, the copy only offline or after an 8 s hang", async () => {
  /* a slow page (over 3.5 s, under 8 s) is the NEW page, never the old copy */
  let answer;
  const slow = loadSW(() => new Promise((go) => { answer = go; }), [["/hq", basic("<html>old page</html>")]]);
  const p = slow.ask("/hq", "navigate");
  assert.equal(slow.timers.filter((t) => t.ms === 3500).length, 0, "no 3.5 s switch to the copy");
  assert.equal(slow.timers.filter((t) => t.ms === 8000).length, 1);
  answer(basic("<html>new page</html>"));
  assert.equal(await (await p).text(), "<html>new page</html>");
  /* offline: the copy */
  const off = loadSW(() => Promise.reject(new Error("offline")), [["/hq", basic("<html>kept</html>")]]);
  assert.equal(await (await off.ask("/hq", "navigate")).text(), "<html>kept</html>");
  /* a hang of 8 s counts as offline */
  const hung = loadSW(() => new Promise(() => {}), [["/hq", basic("<html>kept</html>")]]);
  const h = hung.ask("/hq", "navigate");
  hung.timers.filter((t) => t.ms === 8000).forEach((t) => t.fn());
  assert.equal(await (await h).text(), "<html>kept</html>");
});

test("People's row tells a first sign-in in progress apart from a one-time link", async () => {
  const { personView } = await import("../netlify/lib/people.mjs");
  const now = 1000;
  const base = { id: "usample0009", name: "Lilian Sample", email: "lilian@example.com", role: "admin", createdAt: 1 };
  assert.deepEqual(personView({ ...base, link: { hash: "x", exp: now + 60000, first: true } }, now).link, { open: true, exp: now + 60000, first: true });
  assert.deepEqual(personView({ ...base, link: { hash: "x", exp: now + 60000 } }, now).link, { open: true, exp: now + 60000 });
  assert.equal(personView({ ...base, link: { hash: "x", exp: now - 1, first: true } }, now).link, null);
});
