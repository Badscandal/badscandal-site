/* HQ: separate admin logins (stage A1, 5 Dec 2026; netlify/lib/people.mjs, netlify/lib/session.mjs, the four HQ
   functions; spec docs/superpowers/specs/2026-12-05-hq-logins-design.md). Luke: Luke and Lilian shared ONE password.
   Pinned here: scrypt with a salt per person; the one-time link (only its hash kept, 48 h, used once); ONE lockout for
   both logins; a new password or turning a person off kills their old cookies; the ADMIN_KEY login and every old cookie
   are still the owner, Luke; every admin route (admin, hq, staff, edits) takes a person's cookie and refuses none,
   forged and creator; ?sample=1 writes nothing; messages from the page stay from "Luke" with sent_by when someone
   else wrote them, and an admin's answer settles a decision; luke_briefing unchanged. Every name, email and password
   here is made up; the handlers run against tests/fixtures/fake-blobs.mjs. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as People from "../netlify/lib/people.mjs";
import * as S from "../netlify/lib/staff.mjs";
import { makeSession, readSession, sessionCookie } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const SECRET = "made up shared password";
const ENV = { ADMIN_KEY: SECRET, STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 }); /* nothing here reaches the network */
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { default: hq } = await import("../netlify/functions/hq.mjs");
const { default: staff } = await import("../netlify/functions/staff.mjs");
const { handleEdits } = await import("../netlify/functions/edits.mjs");
const ORIGIN = "https://badscandal.com";
let ip = 1;
const ctx = () => ({ ip: "203.0.113." + ip, deploy: { context: "production" } });
const auth = () => globalThis.__stores.get("admin-auth") || (globalThis.__stores.set("admin-auth", memoryDesk()), globalThis.__stores.get("admin-auth"));
const req = (path, { method = "GET", body, cookie, origin = method === "POST" ? ORIGIN : null, headers = {} } = {}) =>
  new Request(ORIGIN + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}) });
const A = async (path, o = {}) => { const r = await admin(req("/api/admin/" + path, o), ctx()); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, set: r.headers.get("set-cookie") || "" }; };
const cookieOf = (set) => set.split(";")[0];
const OWNER_COOKIE = cookieOf(sessionCookie(await makeSession(SECRET)));
const tokenOf = (link) => link.slice(link.indexOf("#") + 1);

/* a person with a password, through the real routes (an admin adds them, the link sets the password).
   6 Dec 2026 (A1b): adding someone makes no link any more (they sign in with the old HQ password the first time), so
   the helper asks for the one-time link ("Or send a one-time link") as a second step. */
async function person(name, email, password = "a made up password 1") {
  const add = await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name, email, role: "admin" } });
  assert.equal(add.s, 200, JSON.stringify(add.j));
  const link = await A("people/reset", { method: "POST", cookie: OWNER_COOKIE, body: { id: add.j.person.id } });
  assert.equal(link.s, 200, JSON.stringify(link.j));
  const set = await A("password/set", { method: "POST", body: { token: tokenOf(link.j.link), password } });
  assert.equal(set.s, 200, JSON.stringify(set.j));
  return { id: add.j.person.id, cookie: cookieOf(set.set), email, password, link: link.j.link };
}
const users = async () => People.readPeople(auth());

/* ---------- hashing ---------- */
test("passwords: scrypt with a salt per person; the same password twice gives two different hashes; wrong ones fail", async () => {
  const a = await People.hashPassword("a made up password 1"), b = await People.hashPassword("a made up password 1");
  assert.notEqual(a.salt, b.salt); assert.notEqual(a.hash, b.hash);
  assert.equal(Buffer.from(a.salt, "base64").length, 16); assert.equal(Buffer.from(a.hash, "base64").length, 32);
  assert.equal(await People.passwordMatches("a made up password 1", a), true);
  assert.equal(await People.passwordMatches("a made up password 2", a), false);
  assert.equal(await People.passwordMatches("", a), false);
  assert.equal(await People.passwordMatches("a made up password 1", { salt: "", hash: "" }), false, "no password set yet");
  assert.equal(await People.passwordMatches("a made up password 1", null), false);
  assert.throws(() => People.checkNewPassword("short1"), /at least 10/);
  assert.throws(() => People.checkNewPassword("x".repeat(201)), /200 characters/);
});

/* ---------- the one-time link ---------- */
test("the set-password link: only its hash is kept, 48 hours, used once; a new link kills the old one; no password in the document", async () => {
  const store = memoryDesk(), T = Date.parse("2026-12-05T12:00:00Z");
  /* 6 Dec 2026 (A1b): adding makes no link; "Or send a one-time link" (newLink) does */
  const added = await People.addPerson(store, T, { name: "Sample Person", email: "Person@Example.com", role: "admin" });
  assert.equal(added.person.link, null); assert.ok(!("token" in added));
  const { person: p, token } = await People.newLink(store, T, { id: added.person.id });
  assert.deepEqual([p.email, p.role, p.hasPassword, p.disabled, p.link.open, p.link.exp], ["person@example.com", "admin", false, false, true, T + 48 * 3600000]);
  assert.ok(!("hash" in p) && !("salt" in p), "the view never carries a hash");
  const raw = JSON.stringify(await store.get(People.USERS_KEY, { type: "json" }));
  assert.ok(!raw.includes(token), "the token itself is never stored");
  assert.ok(raw.includes(People.tokenHash(token)));
  assert.deepEqual(await People.checkLink(store, T + 1000, token), { name: "Sample Person", email: "person@example.com" });
  /* expired */
  await assert.rejects(People.checkLink(store, T + 48 * 3600000 + 1, token), (e) => e.status === 410 && /expired or was already used/.test(e.message));
  await assert.rejects(People.setPassword(store, T + 48 * 3600000 + 1, { token, password: "a made up password 1" }), (e) => e.status === 410);
  /* a new link: the old one is dead, the new one works once */
  const { token: t2 } = await People.newLink(store, T + 3600000, { id: p.id });
  await assert.rejects(People.checkLink(store, T + 3600000, token), (e) => e.status === 410);
  await assert.rejects(People.setPassword(store, T + 3600000, { token: t2, password: "short" }), (e) => e.status === 400 && /at least 10/.test(e.message));
  const set = await People.setPassword(store, T + 3600000, { token: t2, password: "a made up password 1" });
  assert.equal(set.pv, 2); assert.equal(set.link, null);
  await assert.rejects(People.setPassword(store, T + 3600001, { token: t2, password: "a made up password 2" }), (e) => e.status === 410, "single use");
  const after = JSON.stringify(await store.get(People.USERS_KEY, { type: "json" }));
  assert.ok(!after.includes("a made up password 1"), "never the password itself");
  /* refusals: rubbish tokens, a creator in stage A1, a taken email or name */
  await assert.rejects(People.checkLink(store, T, "nope"), (e) => e.status === 410);
  await assert.rejects(People.addPerson(store, T, { name: "Sample Creator", email: "creator@example.com", role: "creator" }), /Creator accounts come later/);
  await assert.rejects(People.addPerson(store, T, { name: "Other", email: "person@example.com" }), (e) => e.code === "email_taken");
  await assert.rejects(People.addPerson(store, T, { name: "sample person", email: "other@example.com" }), (e) => e.code === "name_taken");
  await assert.rejects(People.addPerson(store, T, { name: "Other", email: "not an email" }), (e) => e.code === "email");
  await assert.rejects(People.addPerson(store, T, { name: "", email: "x@example.com" }), (e) => e.code === "name");
});

/* ---------- the login ---------- */
test("ADMIN_KEY still logs in (no email) as the owner, Luke; every old cookie still works and slides as the owner", async () => {
  ip = 10;
  const r = await A("login", { method: "POST", origin: null, body: { password: SECRET } });
  assert.equal(r.s, 200); assert.deepEqual(r.j.me, { name: "Luke", role: "admin", owner: true });
  const c = cookieOf(r.set);
  assert.match(c, /^__Host-bs_admin=\d{13}\.[A-Za-z0-9_-]{43}$/, "the same two-part cookie as before");
  const s = await A("session", { cookie: OWNER_COOKIE });
  assert.equal(s.s, 200); assert.deepEqual(s.j.me, { name: "Luke", role: "admin", owner: true });
  assert.match(cookieOf(s.set), /^__Host-bs_admin=\d{13}\.[A-Za-z0-9_-]{43}$/);
  /* the apps' old body shape: just the password */
  assert.equal((await A("login", { method: "POST", body: '{"password":"' + SECRET + '"}' })).s, 200);
  assert.equal((await A("login", { method: "POST", body: { email: "", password: SECRET } })).s, 200, "an empty email = the shared password");
});

test("a person logs in with email + password; the cookie names them; wrong email or password says the same", async () => {
  ip = 20;
  const lil = await person("Lilian", "lilian@example.com");
  assert.match(lil.cookie, /^__Host-bs_admin=\d{13}\.u[a-z0-9]{10}\.2\.[A-Za-z0-9_-]{43}$/, "the set-password page logs her in");
  const ok = await A("login", { method: "POST", body: { email: "  Lilian@Example.com ", password: lil.password } });
  assert.equal(ok.s, 200); assert.deepEqual(ok.j.me, { name: "Lilian", role: "admin", owner: false });
  const sess = await readSession(cookieOf(ok.set).split("=")[1], SECRET);
  assert.deepEqual([sess.id, sess.pv], [lil.id, 2]);
  const me = await A("session", { cookie: cookieOf(ok.set) });
  assert.deepEqual(me.j.me, { name: "Lilian", role: "admin", owner: false });
  assert.equal(cookieOf(me.set).split(".")[1], lil.id, "the slid cookie is still hers");
  const bad1 = await A("login", { method: "POST", body: { email: "lilian@example.com", password: "a made up password 9" } });
  const bad2 = await A("login", { method: "POST", body: { email: "nobody@example.com", password: lil.password } });
  assert.deepEqual([bad1.s, bad1.j.error, bad2.s, bad2.j.error], [401, "Wrong email or password", 401, "Wrong email or password"]);
  /* the shared password with her email is not the owner's login */
  assert.equal((await A("login", { method: "POST", body: { email: "lilian@example.com", password: SECRET } })).s, 401);
  /* another origin is refused, as before */
  assert.equal((await A("login", { method: "POST", origin: "https://evil.example", body: { email: "lilian@example.com", password: lil.password } })).s, 403);
});

test("ONE lockout for both logins: 5 wrong tries of either kind per 10 minutes, then even the right password waits", async () => {
  ip = 30;
  await person("Sample Two", "two@example.com");
  const lefts = [];
  for (let i = 0; i < 3; i++) lefts.push((await A("login", { method: "POST", body: { email: "two@example.com", password: "wrong password 1" } })).j.left);
  for (let i = 0; i < 2; i++) lefts.push((await A("login", { method: "POST", body: { password: "wrong shared" } })).j.left);
  assert.deepEqual(lefts, [4, 3, 2, 1, 0]);
  const locked = await A("login", { method: "POST", body: { password: SECRET } });
  assert.equal(locked.s, 429); assert.match(locked.j.error, /Too many tries\. Wait \d+ min\./);
  assert.equal((await A("login", { method: "POST", body: { email: "two@example.com", password: "a made up password 1" } })).s, 429);
  /* the counter lives with the other rate-limit records, keyed by a hash of the IP, never the IP itself */
  const keys = [...auth()._map.keys()].filter((k) => k.startsWith("rl/"));
  assert.ok(keys.length >= 1 && keys.every((k) => !k.includes("203.0.113")));
});

/* 5 Dec 2026 (review): one person's good login cleared the whole counter, so 4 guesses at the shared password + 1 good
   login with your own account, over and over, never locked. Now a good login clears only the misses at THAT login (the
   owner's clears all: it can do everything anyway); the lockout is still one counter for both kinds. */
test("a good login clears only its own misses: your own login never resets guesses at the shared password or at someone else", async () => {
  ip = 31;
  const a = await person("Sample Six", "six@example.com"), b = await person("Sample Seven", "seven@example.com");
  const wrongShared = () => A("login", { method: "POST", body: { password: "wrong shared" } });
  for (let i = 0; i < 4; i++) assert.equal((await wrongShared()).s, 401);
  assert.equal((await A("login", { method: "POST", body: { email: a.email, password: a.password } })).s, 200);
  const fifth = await wrongShared();
  assert.deepEqual([fifth.s, fifth.j.left], [401, 0], "the 4 misses at the shared password are still counted");
  assert.equal((await A("login", { method: "POST", body: { password: SECRET } })).s, 429, "the 6th try waits, even the right one");
  /* guessing at someone else's email: the same */
  ip = 32;
  for (let i = 0; i < 4; i++) assert.equal((await A("login", { method: "POST", body: { email: b.email, password: "wrong password " + i } })).s, 401);
  assert.equal((await A("login", { method: "POST", body: { email: a.email, password: a.password } })).s, 200);
  assert.deepEqual((await A("login", { method: "POST", body: { email: b.email, password: "wrong password 5" } })).j.left, 0);
  assert.equal((await A("login", { method: "POST", body: { email: b.email, password: b.password } })).s, 429);
  /* your own typos are cleared by your own good login; the owner's good login clears everything */
  ip = 33;
  for (let i = 0; i < 4; i++) await A("login", { method: "POST", body: { email: a.email, password: "typo " + i } });
  assert.equal((await A("login", { method: "POST", body: { email: a.email, password: a.password } })).s, 200);
  assert.equal((await wrongShared()).j.left, 4);
  ip = 34;
  for (let i = 0; i < 4; i++) await A("login", { method: "POST", body: { email: b.email, password: "typo " + i } });
  assert.equal((await A("login", { method: "POST", body: { password: SECRET } })).s, 200);
  assert.equal((await wrongShared()).j.left, 4);
  /* the reviewer's loop: 10 rounds of 4 guesses at the shared password + 1 own login; no more than 5 guesses are ever checked */
  ip = 35;
  let checked = 0;
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i < 4; i++) if ((await wrongShared()).s === 401) checked++;
    await A("login", { method: "POST", body: { email: a.email, password: a.password } });
  }
  assert.ok(checked <= 5, "guesses checked: " + checked);
});

/* 5 Dec 2026 (review): the counter was read, then written after the password check, so tries sent at the same moment
   all read the same count. Now each try is counted (a write only if nobody wrote in between) BEFORE any check. */
test("tries sent at the same moment can't slip past the lockout", async () => {
  ip = 36;
  const a = await person("Sample Eight", "eight@example.com");
  const burst = (n, body) => Promise.all(Array.from({ length: n }, () => A("login", { method: "POST", body })));
  let all = [];
  for (let i = 0; i < 5; i++) all = all.concat(await burst(20, { password: "wrong shared" }));
  assert.ok(all.every((r) => r.s === 401 || r.s === 429), JSON.stringify([...new Set(all.map((r) => r.s))]));
  const wrong = all.filter((r) => r.s === 401).length;
  assert.ok(wrong >= 1 && wrong <= 5, "wrong passwords checked: " + wrong);
  ip = 37;
  const em = await burst(30, { email: a.email, password: "wrong password 1" });
  const emWrong = em.filter((r) => r.s === 401).length;
  assert.ok(emWrong >= 1 && emWrong <= 5, "wrong passwords checked: " + emWrong);
  assert.ok(em.every((r) => r.s === 401 || r.s === 429));
});

/* 5 Dec 2026 (review): nobody can be added as "Luke": the desk, Make jobs and the banks would take them for the owner */
test("People refuses the owner's name; sent_by keys on the owner login, never on the name", async () => {
  const store = memoryDesk(), T = Date.parse("2026-12-05T12:00:00Z");
  for (const name of ["Luke", "luke", " LUKE "]) await assert.rejects(People.addPerson(store, T, { name, email: "other@example.com" }), (e) => e.code === "name_taken", name);
  ip = 38;
  const r = await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Luke", email: "other@example.com", role: "admin" } });
  assert.equal(r.s, 409);
  /* even one put straight into the document (never through People) is not the owner on the desk */
  const made = await People.hashPassword("a made up password 1");
  const list = await users();
  list.push({ id: "uluke000001", name: "Luke", email: "luke.sample@example.com", role: "admin", ...made, pv: 2, createdAt: "", updatedAt: "", disabled: false, link: null });
  await auth().setJSON(People.USERS_KEY, { users: list });
  const c = "__Host-bs_admin=" + (await makeSession(SECRET, Date.now(), { id: "uluke000001", pv: 2 }));
  const m = await (await staff(req("/api/staff/message", { method: "POST", cookie: c, body: { to: "Nova", text: "A made-up note from a second Luke" } }), ctx())).json();
  assert.deepEqual([m.message.from, m.message.sentBy], ["Luke", "Luke"]);
});

test("a new password logs that person out everywhere; turning them off refuses at once, and on again needs a fresh login", async () => {
  ip = 40;
  const p = await person("Sample Three", "three@example.com");
  const second = cookieOf((await A("login", { method: "POST", body: { email: p.email, password: p.password } })).set);
  assert.equal((await A("session", { cookie: second })).s, 200);
  /* a new link alone changes nothing yet (a mis-tap never locks anyone out) */
  const reset = await A("people/reset", { method: "POST", cookie: OWNER_COOKIE, body: { id: p.id } });
  assert.equal(reset.s, 200); assert.match(reset.j.link, /^https:\/\/badscandal\.com\/set-password#[A-Za-z0-9_-]{43}$/);
  assert.equal((await A("session", { cookie: second })).s, 200);
  const set = await A("password/set", { method: "POST", body: { token: tokenOf(reset.j.link), password: "a new made up password" } });
  assert.equal(set.s, 200);
  assert.equal((await A("session", { cookie: second })).s, 401, "the old cookie is dead");
  assert.equal((await A("session", { cookie: p.cookie })).s, 401);
  const fresh = cookieOf(set.set);
  assert.equal((await A("session", { cookie: fresh })).s, 200);
  assert.equal((await A("login", { method: "POST", body: { email: p.email, password: p.password } })).s, 401, "the old password is gone");
  /* off */
  const off = await A("people/disable", { method: "POST", cookie: OWNER_COOKIE, body: { id: p.id, disabled: true } });
  assert.equal(off.s, 200); assert.equal(off.j.person.disabled, true);
  assert.equal((await A("session", { cookie: fresh })).s, 401);
  assert.equal((await A("login", { method: "POST", body: { email: p.email, password: "a new made up password" } })).s, 401);
  assert.equal((await A("people/reset", { method: "POST", cookie: OWNER_COOKIE, body: { id: p.id } })).s, 409, "no link for someone turned off");
  /* on again: the cookie from before stays dead, the password works */
  assert.equal((await A("people/disable", { method: "POST", cookie: OWNER_COOKIE, body: { id: p.id, disabled: false } })).s, 200);
  assert.equal((await A("session", { cookie: fresh })).s, 401);
  const back = await A("login", { method: "POST", body: { email: p.email, password: "a new made up password" } });
  assert.equal(back.s, 200);
  /* nobody turns off their own login */
  const self = await A("people/disable", { method: "POST", cookie: cookieOf(back.set), body: { id: p.id, disabled: true } });
  assert.equal(self.s, 400); assert.match(self.j.error, /your own login/);
});

/* ---------- People ---------- */
test("People: admins only, our own Origin on every POST, never a hash; the sample is made up and writes nothing", async () => {
  ip = 50;
  const p = await person("Sample Four", "four@example.com");
  const list = await A("people", { cookie: p.cookie });
  assert.equal(list.s, 200);
  assert.deepEqual(list.j.me, { name: "Sample Four", role: "admin", owner: false });
  const row = list.j.people.find((x) => x.id === p.id);
  assert.deepEqual([row.name, row.email, row.hasPassword, row.link], ["Sample Four", "four@example.com", true, null]);
  assert.ok(!/"(hash|salt|pv)"/.test(JSON.stringify(list.j)), "no hash, salt or password version in the answer");
  assert.equal((await A("people")).s, 401);
  assert.equal((await A("people", { method: "POST", cookie: p.cookie, origin: "https://evil.example", body: { name: "X", email: "x@example.com" } })).s, 403);
  assert.equal((await A("people", { method: "POST", cookie: p.cookie, origin: null, body: { name: "X", email: "x@example.com" } })).s, 403, "an Origin is required");
  assert.equal((await A("password/set", { method: "POST", origin: "https://evil.example", body: { token: "x", password: "y" } })).s, 403);
  assert.equal((await A("password/check", { method: "POST", body: { token: "x".repeat(43) } })).s, 410);
  /* sample */
  const before = JSON.stringify(await users());
  const sm = await A("people?sample=1", { cookie: p.cookie });
  assert.equal(sm.j.sample, true);
  assert.ok(sm.j.people.every((x) => /@example\.com$/.test(x.email)));
  for (const [path, body] of [["people?sample=1", { name: "New Sample", email: "new@example.com" }], ["people/reset?sample=1", { id: p.id }], ["people/disable?sample=1", { id: p.id, disabled: true }]]) {
    const r = await A(path, { method: "POST", cookie: p.cookie, body });
    assert.deepEqual([r.s, r.j.sample, r.j.ok], [200, true, false], path);
  }
  assert.equal(JSON.stringify(await users()), before, "the sample wrote nothing");
});

/* ---------- every admin route ---------- */
test("every admin route takes a person's cookie and refuses none, forged, another secret's, an unknown person's and a creator's", async () => {
  ip = 60;
  const p = await person("Sample Five", "five@example.com");
  const v = p.cookie.split("=")[1];
  const [exp, id, pv, sig] = v.split(".");
  const flip = (x) => x.slice(0, -1) + (x.endsWith("A") ? "B" : "A");
  /* a creator, put straight into the document (People can't make one in stage A1) */
  const made = await People.hashPassword("a made up password 1");
  const list = await users();
  list.push({ id: "ucreator001", name: "Sample Creator", email: "creator@example.com", role: "creator", ...made, pv: 2, createdAt: "", updatedAt: "", disabled: false, link: null });
  await auth().setJSON(People.USERS_KEY, { users: list });
  const creator = "__Host-bs_admin=" + (await makeSession(SECRET, Date.now(), { id: "ucreator001", pv: 2 }));
  const bad = {
    none: null,
    forged: "__Host-bs_admin=" + [exp, id, pv, flip(sig)].join("."),
    "another pv": "__Host-bs_admin=" + [exp, id, String(Number(pv) + 1), sig].join("."),
    "another secret": "__Host-bs_admin=" + (await makeSession("another made up secret", Date.now(), { id, pv: Number(pv) })),
    "unknown person": "__Host-bs_admin=" + (await makeSession(SECRET, Date.now(), { id: "unobody0001", pv: 2 })),
    expired: "__Host-bs_admin=" + (await makeSession(SECRET, Date.now() - 31 * 86400000, { id, pv: Number(pv) })),
  };
  const routes = [
    ["admin overview", (c) => admin(req("/api/admin/overview?sample=1", { cookie: c }), ctx())],
    ["admin people", (c) => admin(req("/api/admin/people", { cookie: c }), ctx())],
    ["hq data", (c) => hq(req("/api/hq/data?sample=1", { cookie: c }), ctx())],
    ["hq push waiting", (c) => hq(req("/api/hq/push/waiting?sample=1", { cookie: c }), ctx())],
    ["hq instagram", (c) => hq(req("/api/hq/instagram?sample=1", { cookie: c }), ctx())],
    ["staff board", (c) => staff(req("/api/staff/board?sample=1", { cookie: c }), ctx())],
    ["staff fields", (c) => staff(req("/api/staff/fields", { cookie: c }), ctx())],
    ["edits overview", (c) => handleEdits(req("/api/edits/overview?sample=1", { cookie: c }), { env: (k) => ENV[k], prod: false, store: () => memoryDesk(), auth })],
    ["edits posts", (c) => handleEdits(req("/api/edits/posts?sample=1", { cookie: c }), { env: (k) => ENV[k], prod: false, store: () => memoryDesk(), auth })],
  ];
  for (const [name, go] of routes) {
    assert.equal((await go(p.cookie)).status, 200, name + ": a person's cookie");
    assert.equal((await go(OWNER_COOKIE)).status, 200, name + ": the owner's cookie");
    for (const [why, c] of Object.entries(bad)) assert.equal((await go(c)).status, 401, name + ": " + why);
    assert.equal((await go(creator)).status, 403, name + ": a creator can't open HQ yet");
  }
  /* the creator may see who it is (the page's session), nothing else */
  const cs = await A("session", { cookie: creator });
  assert.deepEqual([cs.s, cs.j.me.role], [200, "creator"]);
  /* a store that can't be read refuses a person (never "logged in by default"); the owner needs no read */
  const down = { getWithMetadata: async () => { throw new Error("down"); } };
  assert.equal(await People.whoFromCookie(v, SECRET, down), null);
  /* 6 Dec 2026 (A1b, intended change): the owner's two-part cookie needs a read now too (it is refused once emailOnly is
     on), so a store that can't be read refuses it as well; with the store readable it is still the owner */
  assert.equal(await People.whoFromCookie(OWNER_COOKIE.split("=")[1], SECRET, () => { throw new Error("down"); }), null);
  assert.equal(await People.whoFromCookie(OWNER_COOKIE.split("=")[1], SECRET, down), null);
  assert.deepEqual(await People.whoFromCookie(OWNER_COOKIE.split("=")[1], SECRET, auth), { ...People.OWNER });
  /* the bots' and Claude's keys are unchanged: they never become a login */
  assert.equal((await staff(req("/api/staff/board?sample=1", { headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY } }), ctx())).status, 200);
  assert.equal((await hq(req("/api/hq/data?sample=1", { headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY } }), ctx())).status, 401);
});

/* ---------- the desk: who wrote it ---------- */
test("a message from the page stays from Luke; sent_by names Lilian for the bots; her answer settles a decision; luke_briefing is unchanged", async () => {
  ip = 70;
  const lil = await person("Lilian Sample", "lilian.sample@example.com");
  const desk = () => globalThis.__stores.get("staff") || (globalThis.__stores.set("staff", memoryDesk()), globalThis.__stores.get("staff"));
  const NOW = Date.now();
  const ask = await S.sendMessage(desk(), NOW, S.DEFAULT_ROSTER, { from: "Nova", to: "Luke", text: "Shall we post the made-up clip today?", needs: "decision", options: ["Yes", "No"] });
  const briefBefore = await briefing();
  const r = await staff(req("/api/staff/message", { method: "POST", cookie: lil.cookie, body: { to: "Nova", text: "Yes, go ahead", re: ask.message.id, note: "Yes" } }), ctx());
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  assert.equal(j.message.from, "Luke"); assert.equal(j.message.sentBy, "Lilian Sample");
  assert.equal(j.settled, true, "an admin's answer settles a decision that waits on Luke");
  /* the owner's message has no sentBy; a message from a bot can never carry one */
  const own = await (await staff(req("/api/staff/message", { method: "POST", cookie: OWNER_COOKIE, body: { to: "Nova", text: "A note from Luke" } }), ctx())).json();
  assert.equal(own.message.from, "Luke"); assert.ok(!("sentBy" in own.message));
  const sneaky = await S.sendMessage(desk(), NOW, S.DEFAULT_ROSTER, { from: "Nova", to: "Luke", text: "A made-up note", sentBy: "Lilian" });
  assert.ok(!("sentBy" in sneaky.message));
  /* what the bots read */
  const read = await mcpTool("read_messages", { bot: "Nova" });
  const hers = read.messages.find((m) => m.text === "Yes, go ahead");
  assert.deepEqual([hers.from, hers.sent_by], ["Luke", "Lilian Sample"]);
  assert.ok(!("sent_by" in read.messages.find((m) => m.text === "A note from Luke")));
  /* luke_briefing keeps its shape: the same keys before and after (its rows are messages TO Luke, never these) */
  const briefAfter = await briefing();
  assert.deepEqual(Object.keys(briefAfter).sort(), Object.keys(briefBefore).sort());
  assert.ok(!JSON.stringify(briefAfter).includes("sent_by"));
  /* 5 Dec 2026 (review): her message TO Alfred is handed to him in luke_briefing's messages_for_you: no sent_by there
     (rule 6: luke_briefing's output never changes); the other tools carry it.
     Review, 5 Dec 2026 (flaky): the briefing just above marked Alfred read at Date.now(), and messagesFor takes only
     messages strictly after that; a message in the same millisecond was skipped about 1 run in 3. Let the clock move on. */
  const readAt = Date.now();
  while (Date.now() <= readAt + 1) await new Promise((r) => setTimeout(r, 2));
  const toAlfred = await staff(req("/api/staff/message", { method: "POST", cookie: lil.cookie, body: { to: "Alfred", text: "A made-up note for Alfred" } }), ctx());
  assert.equal(toAlfred.status, 200);
  const brief3 = await briefing();
  const row = (brief3.messages_for_you || []).find((m) => m.text === "A made-up note for Alfred");
  assert.ok(row, "the message is in the briefing");
  assert.deepEqual(Object.keys(row).sort(), ["at", "from", "id", "needs", "text", "to"]);
  assert.equal(row.from, "Luke");
});
async function mcpTool(name, args) {
  const r = await staff(new Request(ORIGIN + "/mcp", { method: "POST", headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }), ctx());
  const res = (await r.json()).result;
  return JSON.parse(res.content[0].text);
}
const briefing = () => mcpTool("luke_briefing", { bot: "Alfred" });

/* ---------- the pages ---------- */
test("the login form asks for email and password; People and the set-password page exist and follow /hq's rules", () => {
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  assert.match(page, /<input id="em" name="email" type="email"[^>]*autocomplete="username"/);
  assert.match(page, /<input id="pw" name="password" type="password" autocomplete="current-password" required>/);
  assert.match(page, /id="peopleSheet"/); assert.match(page, /id="peopleBtn"/); assert.match(page, /id="meLine"/);
  const js = readFileSync(new URL("../js/hq.js", import.meta.url), "utf8");
  assert.match(js, /email: \$\("em"\)\.value/);
  assert.match(js, /\/api\/admin\/people/);
  const pw = readFileSync(new URL("../set-password.html", import.meta.url), "utf8");
  assert.match(pw, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(pw, /\/api\/admin\/password\/check/); assert.match(pw, /\/api\/admin\/password\/set/);
  assert.match(pw, /location\.hash/, "the token travels after #, never to a server log");
  assert.match(pw, /history\.replaceState/, "and leaves the address bar once read");
  for (const m of pw.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, "nothing under 13 px: " + m[0]);
  assert.match(pw, /input[^{]*\{[^}]*font-size:16px/, "inputs 16 px on phones");
  const h = readFileSync(new URL("../_headers", import.meta.url), "utf8");
  assert.match(h, /^\/set-password\n  X-Robots-Tag: noindex, nofollow\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer/m);
  assert.match(readFileSync(new URL("../robots.txt", import.meta.url), "utf8"), /^Disallow: \/set-password$/m);
  /* never under /hq: the offline helper (scope "/hq") keeps any page it serves under that prefix as HQ's own copy */
  assert.ok(!existsSync(new URL("../hq-password.html", import.meta.url)));
  assert.match(readFileSync(new URL("../netlify/functions/admin.mjs", import.meta.url), "utf8"), /url\.origin \+ "\/set-password#" \+ token/);
});

test("Only the owner can grant and revoke Calendar scheduling for an active login", async () => {
  const editor = await person("Test editor", "calendar-editor@example.test");
  const change = (allowed, cookie=OWNER_COOKIE, path="people/calendar", origin=ORIGIN) =>
    A(path,{method:"POST",cookie,origin,body:{id:editor.id,allowed}});
  const access = async () => (await A("people",{cookie:OWNER_COOKIE})).j.people.find(p=>p.id===editor.id).scheduleOwn;
  assert.equal(!!await access(),false);
  assert.equal((await change(true,editor.cookie)).s,403);
  assert.equal((await change(true,OWNER_COOKIE,"people/calendar","https://other.example.test")).s,403);
  assert.equal((await change(true,OWNER_COOKIE,"people/calendar?sample=1")).j.sample,true);
  assert.equal((await change("true")).s,400);
  assert.equal(!!await access(),false);
  const grant=await change(true);
  assert.equal(grant.s,200);
  assert.equal(grant.j.person.scheduleOwn,true);
  assert.equal((await A("people/reset",{method:"POST",cookie:OWNER_COOKIE,body:{id:editor.id}})).s,409);
  assert.equal(await access(),true);
  const me=()=>People.whoFromCookie(editor.cookie.split("=")[1],SECRET,auth);
  assert.equal((await me()).scheduleOwn,true);
  assert.ok(!(await me()).owner);
  assert.equal((await change(false)).s,200);
  assert.equal(!!(await me()).scheduleOwn,false);
  assert.equal((await change(true)).s,200);
  assert.equal((await A("people/disable",{method:"POST",cookie:OWNER_COOKIE,body:{id:editor.id,disabled:true}})).s,200);
  assert.equal((await change(true)).s,409);
  assert.equal(!!await access(),false);
});
