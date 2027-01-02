/* HQ: sign in with your email (stage A1b, 6 Dec 2026; netlify/lib/people.mjs, netlify/functions/admin.mjs, js/hq.js;
   spec docs/superpowers/specs/2026-12-05-hq-logins-design.md, "6 Dec 2026: email logins only").
   Luke, 6 Dec 2026: "on lilians hq app it says posting as luke how can we sign us both out and make my account admin
   i'll sign in with [my email] and make my own password on first sign in and it should let her do the same when we input
   those emails, lets set it up that way."
   Pinned here: Luke's own email (one owner person, owner only, never off, nobody else called Luke); the first sign-in
   with the old HQ password -> a one-time token (10 minutes, used once, only its hash kept) -> set -> cookie; the old
   password never works for someone with their own; an unknown email answers and takes the same as a wrong password; one
   lockout for every kind of try; the owner person is the owner everywhere (sentBy, luke_briefing unchanged); "Sign
   everyone out" (owner only, after his email) kills the two-part cookie and every person's cookie and makes the email
   required; Change my password; Reset password for someone else; the sample writes nothing; the bots' and Claude's keys
   keep working. Every name, email and password here is made up; the handlers run against tests/fixtures/fake-blobs.mjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as People from "../netlify/lib/people.mjs";
import * as S from "../netlify/lib/staff.mjs";
import { makeSession, readSession, sessionCookie } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const OLD = "made up old shared password";
const ENV = { ADMIN_KEY: OLD, STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 }); /* nothing here reaches the network */
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { default: hq } = await import("../netlify/functions/hq.mjs");
const { default: staff } = await import("../netlify/functions/staff.mjs");
const { handleEdits } = await import("../netlify/functions/edits.mjs");
const ORIGIN = "https://badscandal.com";
let ip = 1;
const ctx = () => ({ ip: "198.51.100." + ip, deploy: { context: "production" } });
const auth = () => globalThis.__stores.get("admin-auth") || (globalThis.__stores.set("admin-auth", memoryDesk()), globalThis.__stores.get("admin-auth"));
const req = (path, { method = "GET", body, cookie, origin = method === "POST" ? ORIGIN : null, headers = {} } = {}) =>
  new Request(ORIGIN + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}) });
const A = async (path, o = {}) => { const r = await admin(req("/api/admin/" + path, o), ctx()); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, set: r.headers.get("set-cookie") || "" }; };
const cookieOf = (set) => set.split(";")[0];
const OWNER_COOKIE = cookieOf(sessionCookie(await makeSession(OLD)));
const OWNER_MAIL = "owner@example.com", HER_MAIL = "person@example.com";
const doc = async () => auth().get(People.USERS_KEY, { type: "json" });
/* every test starts with nobody in People and email logins off, from a new made-up IP */
async function fresh() { ip++; await auth().delete(People.USERS_KEY); }
/* the first sign-in, through the real routes: the old HQ password -> the token -> their own password -> the cookie */
async function firstSignIn(email, password) {
  const one = await A("login", { method: "POST", body: { email, password: OLD } });
  assert.equal(one.s, 200, JSON.stringify(one.j)); assert.equal(one.j.setPassword, true);
  const set = await A("password/set", { method: "POST", body: { token: one.j.token, password } });
  assert.equal(set.s, 200, JSON.stringify(set.j));
  return cookieOf(set.set);
}
async function setup() {
  await fresh();
  assert.equal((await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } })).s, 200);
  assert.equal((await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL, role: "admin" } })).s, 200);
  const luke = await firstSignIn(OWNER_MAIL, "lukes own made up password");
  const lil = await firstSignIn(HER_MAIL, "her own made up password");
  return { luke, lil };
}
const ids = async () => Object.fromEntries((await doc()).users.map((u) => [u.email, u.id]));

/* ---------- 1. Luke's own email ---------- */
test("Your email: one owner person (Luke, admin, owner), set and changed only by the owner, never turned off; nobody else is Luke", async () => {
  await fresh();
  const r = await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: "  Owner@Example.com " } });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.deepEqual([r.j.person.name, r.j.person.role, r.j.person.owner, r.j.person.email, r.j.person.hasPassword], ["Luke", "admin", true, OWNER_MAIL, false]);
  /* changing it keeps ONE owner person */
  const again = await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: "owner2@example.com" } });
  assert.equal(again.j.person.id, r.j.person.id);
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  assert.equal((await doc()).users.filter((u) => u.owner === true).length, 1);
  /* someone else can't set it, can't take its email, can't be called Luke */
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL } });
  assert.equal((await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Other", email: OWNER_MAIL } })).s, 409);
  assert.equal((await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "luke", email: "other@example.com" } })).j.code, "name_taken");
  const lil = await firstSignIn(HER_MAIL, "her own made up password");
  const hers = await A("people/owner", { method: "POST", cookie: lil, body: { email: "lilian.own@example.com" } });
  assert.deepEqual([hers.s, hers.j.code], [403, "owner_only"]);
  assert.equal((await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: HER_MAIL } })).j.code, "email_taken");
  assert.equal((await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: "not an email" } })).j.code, "email");
  /* never turned off, by anyone */
  const off = await A("people/disable", { method: "POST", cookie: lil, body: { id: r.j.person.id, disabled: true } });
  assert.deepEqual([off.s, off.j.code], [400, "owner"]);
  /* adding someone makes no link; the answer says how they sign in */
  const add = await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Third Sample", email: "third@example.com" } });
  assert.equal(add.j.link, undefined); assert.equal(add.j.person.link, null);
  /* 6 Dec 2026 (review): no "their" about a named person; the email itself (Luke read "Luke signs in ... with their email") */
  assert.equal(add.j.how, "Third Sample signs in at badscandal.com/hq with third@example.com and the old HQ password the first time, then makes a new password.");
  /* the one-time link is still there as the second way */
  assert.match((await A("people/reset", { method: "POST", cookie: OWNER_COOKIE, body: { id: add.j.person.id } })).j.link, /\/set-password#[A-Za-z0-9_-]{43}$/);
});

/* ---------- 2. the first sign-in ---------- */
test("first sign-in: email + the old HQ password -> a token, no cookie -> your own password -> the cookie; Luke's person is the owner", async () => {
  await fresh();
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  const one = await A("login", { method: "POST", body: { email: "OWNER@example.com", password: OLD } });
  assert.equal(one.s, 200);
  assert.deepEqual([one.j.setPassword, one.j.name, one.set], [true, "Luke", ""], "no session yet");
  assert.match(one.j.token, /^[A-Za-z0-9_-]{43}$/);
  const raw = JSON.stringify(await doc());
  assert.ok(!raw.includes(one.j.token) && raw.includes(People.tokenHash(one.j.token)), "only the token's hash is kept");
  /* the new password can't be the old HQ password */
  const same = await A("password/set", { method: "POST", body: { token: one.j.token, password: OLD } });
  assert.deepEqual([same.s, same.j.code], [400, "old"]);
  const set = await A("password/set", { method: "POST", body: { token: one.j.token, password: "lukes own made up password" } });
  assert.equal(set.s, 200); assert.equal(set.j.name, "Luke");
  const c = cookieOf(set.set);
  assert.match(c, /^__Host-bs_admin=\d{13}\.u[a-z0-9]{10}\.2\.[A-Za-z0-9_-]{43}$/, "a person's cookie");
  /* used once */
  assert.equal((await A("password/set", { method: "POST", body: { token: one.j.token, password: "another made up password" } })).s, 410);
  /* who() answers it as the owner, and the session slides as the same person (never a two-part cookie) */
  const s = await A("session", { cookie: c });
  assert.deepEqual(s.j.me, { name: "Luke", role: "admin", owner: true });
  assert.match(cookieOf(s.set), /^__Host-bs_admin=\d{13}\.u[a-z0-9]{10}\.2\./);
  const me = await People.whoFromCookie(c.split("=")[1], OLD, auth);
  assert.deepEqual([me.name, me.role, me.owner, me.pv], ["Luke", "admin", true, 2]);
  assert.match(me.id, /^u[a-z0-9]{10}$/);
  /* from now on: his own password; the old HQ password never works for him again */
  const old = await A("login", { method: "POST", body: { email: OWNER_MAIL, password: OLD } });
  assert.deepEqual([old.s, old.j.error, old.j.setPassword], [401, "Wrong email or password", undefined]);
  const own = await A("login", { method: "POST", body: { email: OWNER_MAIL, password: "lukes own made up password" } });
  assert.equal(own.s, 200); assert.deepEqual(own.j.me, { name: "Luke", role: "admin", owner: true });
  /* a wrong old password for someone without one: the same miss as any other */
  await A("people", { method: "POST", cookie: c, body: { name: "Lilian Sample", email: HER_MAIL } });
  const wrong = await A("login", { method: "POST", body: { email: HER_MAIL, password: "not the old password" } });
  assert.deepEqual([wrong.s, wrong.j.error], [401, "Wrong email or password"]);
  /* someone turned off can't do a first sign-in */
  const id = (await ids())[HER_MAIL];
  await A("people/disable", { method: "POST", cookie: c, body: { id, disabled: true } });
  assert.equal((await A("login", { method: "POST", body: { email: HER_MAIL, password: OLD } })).s, 401);
});

test("the first-sign-in token: 10 minutes, used once, replaces an open link, and a new one replaces it", async () => {
  await fresh();
  const store = auth(), T = Date.parse("2026-12-06T12:00:00Z");
  await People.addPerson(store, T, { name: "Lilian Sample", email: HER_MAIL });
  const id = (await ids())[HER_MAIL];
  const { token: link } = await People.newLink(store, T, { id });
  const st = await People.readState(store);
  const got = await People.emailLogin(store, T, st.list, HER_MAIL, OLD, OLD);
  assert.equal(got.first.name, "Lilian Sample");
  const kept = (await doc()).users.find((u) => u.id === id).link;
  assert.equal(kept.exp, T + 10 * 60000); assert.equal(kept.first, true);
  await assert.rejects(People.checkLink(store, T, link), (e) => e.status === 410, "the 48-hour link it replaced is dead");
  await assert.rejects(People.setPassword(store, T + 10 * 60000 + 1, { token: got.first.token, password: "her own made up password" }), (e) => e.status === 410, "10 minutes");
  /* a second first sign-in gives a new token; the earlier one is dead */
  const st2 = await People.readState(store);
  const a = await People.emailLogin(store, T + 1000, st2.list, HER_MAIL, OLD, OLD);
  const b = await People.emailLogin(store, T + 2000, (await People.readState(store)).list, HER_MAIL, OLD, OLD);
  await assert.rejects(People.setPassword(store, T + 3000, { token: a.first.token, password: "her own made up password" }), (e) => e.status === 410);
  const p = await People.setPassword(store, T + 9 * 60000, { token: b.first.token, password: "her own made up password" });
  assert.equal(p.link, null); assert.ok(p.hash);
  await assert.rejects(People.setPassword(store, T + 9 * 60000 + 1, { token: b.first.token, password: "another made up password" }), (e) => e.status === 410, "once");
  /* she has a password now: the old HQ password is a plain miss */
  assert.equal(await People.emailLogin(store, T, (await People.readState(store)).list, HER_MAIL, OLD, OLD), null);
});

test("an unknown email gets the same answer as a wrong password, and takes as long (one scrypt on every email login)", async () => {
  await fresh();
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  await firstSignIn(OWNER_MAIL, "lukes own made up password");
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL } });
  ip++;
  const answers = [];
  for (const [email, password] of [["nobody@example.com", "a wrong made up password"], ["nobody@example.com", OLD], [OWNER_MAIL, "a wrong made up password"], [OWNER_MAIL, OLD], [HER_MAIL, "a wrong made up password"]]) {
    const r = await A("login", { method: "POST", body: { email, password } });
    answers.push([r.s, r.j.error, Object.keys(r.j).sort().join(",")]);
  }
  assert.equal(new Set(answers.map((a) => JSON.stringify(a))).size, 1, JSON.stringify(answers));
  /* the time: an unknown email still works through scrypt (the dummy hash), as a wrong password does */
  const list = (await People.readState(auth())).list;
  const time = async (email) => { let best = Infinity; for (let i = 0; i < 3; i++) { const t = process.hrtime.bigint(); await People.emailLogin(auth(), Date.now(), list, email, "a wrong made up password", OLD); best = Math.min(best, Number(process.hrtime.bigint() - t)); } return best; };
  const unknown = await time("nobody@example.com"), wrong = await time(OWNER_MAIL), first = await time(HER_MAIL);
  assert.ok(unknown > wrong * 0.3 && first > wrong * 0.3, JSON.stringify({ unknown, wrong, first }));
  const src = readFileSync(new URL("../netlify/lib/people.mjs", import.meta.url), "utf8");
  assert.match(src, /Promise\.all\(\[checkPassword\(pw, secret\), passwordMatches\(pw, p\)\]\)/, "both checks run before any branch");
});

/* ---------- 3. the switch ---------- */
test("Sign everyone out: refused before the owner's email and for anyone but the owner; then every old cookie is dead and the email is required", async () => {
  await fresh();
  /* before Luke's email: refused, nothing changes */
  const early = await A("people/signout-all", { method: "POST", cookie: OWNER_COOKIE, body: {} });
  assert.deepEqual([early.s, early.j.code], [409, "no_owner_email"]);
  assert.equal(((await doc()) || {}).emailOnly, undefined);
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL } });
  const lil = await firstSignIn(HER_MAIL, "her own made up password");
  const luke = await firstSignIn(OWNER_MAIL, "lukes own made up password");
  /* Lilian is an admin, not the owner */
  assert.deepEqual([(await A("people/signout-all", { method: "POST", cookie: lil, body: {} })).s], [403]);
  assert.equal((await A("login")).j.emailOnly, false);
  /* the owner presses it (from the old shared login: it works from either) */
  const go = await A("people/signout-all", { method: "POST", cookie: OWNER_COOKIE, body: {} });
  assert.equal(go.s, 200); assert.equal(go.j.emailOnly, true);
  assert.match(go.set, /^__Host-bs_admin=; Path=\/; Max-Age=0/, "this device is signed out at once");
  const d = await doc();
  assert.equal(d.emailOnly, true); assert.ok(Date.parse(d.signedOutAt) > 0);
  assert.ok(d.users.every((u) => u.pv === 3 || (!u.hash && u.pv >= 2)), "every pv bumped");
  /* every cookie made before is refused on every route */
  const routes = [
    ["admin session", (c) => admin(req("/api/admin/session", { cookie: c }), ctx())],
    ["admin overview", (c) => admin(req("/api/admin/overview?sample=1", { cookie: c }), ctx())],
    ["hq data", (c) => hq(req("/api/hq/data?sample=1", { cookie: c }), ctx())],
    ["staff board", (c) => staff(req("/api/staff/board?sample=1", { cookie: c }), ctx())],
    ["edits overview", (c) => handleEdits(req("/api/edits/overview?sample=1", { cookie: c }), { env: (k) => ENV[k], prod: false, store: () => memoryDesk(), auth })],
  ];
  const fresh2 = "__Host-bs_admin=" + (await makeSession(OLD)); /* even a two-part cookie made after the switch */
  for (const [name, go2] of routes) for (const [who, c] of [["old shared", OWNER_COOKIE], ["new two-part", fresh2], ["Luke's person", luke], ["Lilian", lil]]) assert.equal((await go2(c)).status, 401, name + ": " + who);
  /* the shared password alone opens nothing now */
  const noEmail = await A("login", { method: "POST", body: { password: OLD } });
  assert.deepEqual([noEmail.s, noEmail.j.error, noEmail.j.code, noEmail.set], [401, "Sign in with your email.", "need_email", ""]);
  assert.equal((await A("login")).j.emailOnly, true);
  /* each signs in with their email and their own password */
  const l2 = await A("login", { method: "POST", body: { email: OWNER_MAIL, password: "lukes own made up password" } });
  const h2 = await A("login", { method: "POST", body: { email: HER_MAIL, password: "her own made up password" } });
  assert.deepEqual([l2.s, l2.j.me.owner, h2.s, h2.j.me.name], [200, true, 200, "Lilian Sample"]);
  for (const [name, go2] of routes) {
    assert.equal((await go2(cookieOf(l2.set))).status, 200, name + ": Luke again");
    assert.equal((await go2(cookieOf(h2.set))).status, 200, name + ": Lilian again");
  }
  /* People still answers the owner as owner, and knows the switch is on */
  const ppl = await A("people", { cookie: cookieOf(l2.set) });
  assert.deepEqual([ppl.j.emailOnly, ppl.j.canChange, ppl.j.me.owner], [true, true, true]);
  assert.equal(ppl.j.people.find((p) => p.you).email, OWNER_MAIL);
  /* pressed again later: everyone out again */
  const again = await A("people/signout-all", { method: "POST", cookie: cookieOf(l2.set), body: {} });
  assert.equal(again.s, 200);
  assert.equal((await A("session", { cookie: cookieOf(h2.set) })).s, 401);
  assert.equal((await A("session", { cookie: cookieOf(l2.set) })).s, 401);
  /* a store that can't be read refuses even a good person's cookie */
  const l3 = await A("login", { method: "POST", body: { email: OWNER_MAIL, password: "lukes own made up password" } });
  assert.equal(await People.whoFromCookie(cookieOf(l3.set).split("=")[1], OLD, { getWithMetadata: async () => { throw new Error("down"); } }), null);
  /* the bots' and Claude's keys never were logins: they keep working */
  assert.equal((await staff(req("/api/staff/board?sample=1", { headers: { authorization: "Bearer " + ENV.STAFF_CLAUDE_KEY } }), ctx())).status, 200);
  const mcp = await staff(new Request(ORIGIN + "/mcp", { method: "POST", headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "my_day", arguments: { bot: "Nova" } } }) }), ctx());
  assert.equal(mcp.status, 200);
});

test("ONE lockout for every kind of try: first sign-ins, the no-email refusal and own passwords all count", async () => {
  const { luke } = await setup();
  await A("people/signout-all", { method: "POST", cookie: luke, body: {} });
  await A("people", { method: "POST", cookie: (await A("login", { method: "POST", body: { email: OWNER_MAIL, password: "lukes own made up password" } })).set.split(";")[0], body: { name: "Third Sample", email: "third@example.com" } });
  ip++;
  const lefts = [];
  lefts.push((await A("login", { method: "POST", body: { email: "third@example.com", password: "not the old password" } })).j.left);
  lefts.push((await A("login", { method: "POST", body: { password: OLD } })).j.left);
  lefts.push((await A("login", { method: "POST", body: { email: "nobody@example.com", password: OLD } })).j.left);
  lefts.push((await A("login", { method: "POST", body: { email: HER_MAIL, password: OLD } })).j.left, "the old password for someone with their own");
  lefts.push((await A("login", { method: "POST", body: { password: "anything" } })).j.left);
  assert.deepEqual(lefts.filter((x) => typeof x === "number"), [4, 3, 2, 1, 0]);
  /* now even a right first sign-in and a right own password wait */
  const locked = await A("login", { method: "POST", body: { email: "third@example.com", password: OLD } });
  assert.equal(locked.s, 429); assert.match(locked.j.error, /Too many tries\. Wait \d+ min\./);
  assert.equal((await A("login", { method: "POST", body: { email: HER_MAIL, password: "her own made up password" } })).s, 429);
  /* a good first sign-in takes back only its own misses */
  ip++;
  for (let i = 0; i < 2; i++) await A("login", { method: "POST", body: { password: "anything" } });
  await A("login", { method: "POST", body: { email: "third@example.com", password: "not the old password" } });
  assert.equal((await A("login", { method: "POST", body: { email: "third@example.com", password: OLD } })).j.setPassword, true);
  assert.equal((await A("login", { method: "POST", body: { password: "anything" } })).j.left, 2, "its own miss is taken back; the two no-email tries are still counted (2 + this one = 3 used)");
});

/* ---------- 4. the owner person is the owner everywhere ---------- */
test("Luke's own login posts as Luke with no sent_by (like the old shared login); Lilian's carries sent_by; luke_briefing unchanged", async () => {
  const { luke, lil } = await setup();
  const briefBefore = await briefing();
  const mine = await (await staff(req("/api/staff/message", { method: "POST", cookie: luke, body: { to: "Nova", text: "A made-up note from Luke's own login" } }), ctx())).json();
  assert.equal(mine.message.from, "Luke"); assert.ok(!("sentBy" in mine.message), "the owner person is the owner: no sentBy");
  const hers = await (await staff(req("/api/staff/message", { method: "POST", cookie: lil, body: { to: "Nova", text: "A made-up note from Lilian" } }), ctx())).json();
  assert.deepEqual([hers.message.from, hers.message.sentBy], ["Luke", "Lilian Sample"]);
  const old = await (await staff(req("/api/staff/message", { method: "POST", cookie: OWNER_COOKIE, body: { to: "Nova", text: "A made-up note from the shared login" } }), ctx())).json();
  assert.ok(!("sentBy" in old.message));
  const briefAfter = await briefing();
  assert.deepEqual(Object.keys(briefAfter).sort(), Object.keys(briefBefore).sort());
  assert.ok(!JSON.stringify(briefAfter).includes("sent_by"));
  /* owner-only People actions work from Luke's own login, not from Lilian's */
  assert.equal((await A("people/owner", { method: "POST", cookie: luke, body: { email: OWNER_MAIL } })).s, 200);
  assert.equal((await A("people/owner", { method: "POST", cookie: lil, body: { email: OWNER_MAIL } })).s, 403);
});
async function mcpTool(name, args) {
  const r = await staff(new Request(ORIGIN + "/mcp", { method: "POST", headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }), ctx());
  return JSON.parse((await r.json()).result.content[0].text);
}
const briefing = () => mcpTool("luke_briefing", { bot: "Alfred" });

/* ---------- 5. change my password ---------- */
test("Change my password: the current one first; other devices signed out, this one gets a new cookie; never the old HQ password", async () => {
  const { lil } = await setup();
  const other = cookieOf((await A("login", { method: "POST", body: { email: HER_MAIL, password: "her own made up password" } })).set);
  const bad = await A("password/change", { method: "POST", cookie: lil, body: { current: "a wrong made up password", password: "her new made up password" } });
  assert.deepEqual([bad.s, bad.j.code], [400, "current"]);
  assert.equal((await A("password/change", { method: "POST", cookie: lil, body: { current: "her own made up password", password: "short" } })).j.code, "short");
  assert.equal((await A("password/change", { method: "POST", cookie: lil, body: { current: "her own made up password", password: OLD } })).j.code, "old");
  assert.equal((await A("password/change", { method: "POST", cookie: lil, origin: "https://evil.example", body: { current: "her own made up password", password: "her new made up password" } })).s, 403);
  const ok = await A("password/change", { method: "POST", cookie: lil, body: { current: "her own made up password", password: "her new made up password" } });
  assert.equal(ok.s, 200, JSON.stringify(ok.j));
  const now = cookieOf(ok.set);
  assert.equal((await A("session", { cookie: now })).s, 200, "this device stays signed in");
  assert.equal((await A("session", { cookie: other })).s, 401, "her other devices are signed out");
  assert.equal((await A("session", { cookie: lil })).s, 401);
  assert.equal((await A("login", { method: "POST", body: { email: HER_MAIL, password: "her own made up password" } })).s, 401);
  assert.equal((await A("login", { method: "POST", body: { email: HER_MAIL, password: "her new made up password" } })).s, 200);
  /* the old shared login has no password of its own to change */
  assert.equal((await A("password/change", { method: "POST", cookie: OWNER_COOKIE, body: { current: OLD, password: "a new made up password" } })).j.code, "no_person");
  /* wrong current passwords count in the lockout like any login */
  ip++;
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await A("password/change", { method: "POST", cookie: now, body: { current: "wrong " + i + " made up", password: "another made up password" } })).s);
  assert.deepEqual(codes, [400, 400, 400, 400, 400, 429]);
});

/* ---------- 6. reset someone ---------- */
/* 2 Jan 2027 (review): Luke's own login is reset by Luke only (the shared login), never by another admin: every admin
   knows the old HQ password, so their reset of his login was a way into it */
test("Reset password: any admin, for someone else (Luke's own only from Luke); they are signed out and sign in again with the old HQ password; never yourself", async () => {
  const { luke, lil } = await setup();
  const id = await ids();
  const no = await A("people/clear", { method: "POST", cookie: lil, body: { id: id[OWNER_MAIL] } });
  assert.deepEqual([no.s, no.j.code], [403, "owner_only"]);
  assert.equal((await A("session", { cookie: luke })).s, 200, "nothing changed");
  /* Luke resets his own from the shared login (he forgot it) */
  const r = await A("people/clear", { method: "POST", cookie: OWNER_COOKIE, body: { id: id[OWNER_MAIL] } });
  assert.equal(r.s, 200); assert.equal(r.j.person.hasPassword, false);
  assert.equal((await A("session", { cookie: luke })).s, 401, "signed out");
  assert.equal((await A("login", { method: "POST", body: { email: OWNER_MAIL, password: "lukes own made up password" } })).s, 401, "the old one is gone");
  const back = await firstSignIn(OWNER_MAIL, "lukes second made up password");
  assert.deepEqual((await A("session", { cookie: back })).j.me, { name: "Luke", role: "admin", owner: true });
  /* nobody resets themselves this way */
  const self = await A("people/clear", { method: "POST", cookie: lil, body: { id: id[HER_MAIL] } });
  assert.deepEqual([self.s, self.j.code], [400, "self"]);
  /* Luke resets Lilian's: her cookie dies, her open link too */
  await A("people/reset", { method: "POST", cookie: back, body: { id: id[HER_MAIL] } });
  await A("people/clear", { method: "POST", cookie: back, body: { id: id[HER_MAIL] } });
  const hers = (await doc()).users.find((u) => u.id === id[HER_MAIL]);
  assert.deepEqual([hers.hash, hers.salt, hers.link], ["", "", null]);
  assert.equal((await A("session", { cookie: lil })).s, 401);
  await firstSignIn(HER_MAIL, "her second made up password");
  /* turning off still works for her, never for Luke */
  assert.equal((await A("people/disable", { method: "POST", cookie: back, body: { id: id[HER_MAIL], disabled: true } })).s, 200);
  assert.equal((await A("people/disable", { method: "POST", cookie: back, body: { id: id[OWNER_MAIL], disabled: true } })).s, 400);
  assert.equal((await A("people/clear", { method: "POST", cookie: back, body: { id: "unobody0001" } })).s, 404);
});

/* ---------- 7. the sample ---------- */
test("the sample writes nothing: Your email, Reset, Sign everyone out and Change my password all answer 'nothing is saved'", async () => {
  const { luke } = await setup();
  const before = JSON.stringify(await doc());
  const id = (await ids())[HER_MAIL];
  for (const [path, body] of [["people/owner?sample=1", { email: "new@example.com" }], ["people/clear?sample=1", { id }], ["people/signout-all?sample=1", {}],
    ["password/change?sample=1", { current: "lukes own made up password", password: "a new made up password" }]]) {
    const r = await A(path, { method: "POST", cookie: luke, body });
    assert.deepEqual([r.s, r.j.sample, r.j.ok, r.set], [200, true, false, ""], path);
  }
  assert.equal(JSON.stringify(await doc()), before);
  const sm = await A("people?sample=1", { cookie: luke });
  assert.ok(sm.j.people.every((p) => /@example\.com$/.test(p.email)));
  assert.equal(sm.j.people.filter((p) => p.owner).length, 1);
  assert.equal(sm.j.emailOnly, false);
});

/* ---------- 8. the page ---------- */
test("the page: the make-your-password step in the login form, People's three steps, the switch with its confirm, no popups", () => {
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const js = readFileSync(new URL("../js/hq.js", import.meta.url), "utf8");
  const lib = readFileSync(new URL("../js/hq-lib.js", import.meta.url), "utf8");
  /* the make-your-password step: in the same login screen (no new page, no window), two 16 px inputs, show/hide */
  assert.match(page, /<form id="setPwForm"[^>]*hidden/);
  assert.match(page, /Make your own password/);
  assert.match(page, /<input id="np1"[^>]*type="password"[^>]*autocomplete="new-password"/);
  assert.match(page, /<input id="np2"[^>]*type="password"[^>]*autocomplete="new-password"/);
  assert.match(page, /id="npShow"/);
  assert.match(js, /\/api\/admin\/password\/set/);
  assert.match(js, /setPassword/);
  assert.match(js, /\/api\/admin\/login", \{ credentials/, "the form asks whether the email is required");
  assert.match(lib, /First sign-in\? Use your setup password\. You’ll choose a new one next\./);
  assert.match(js, /\$\("em"\)\.required = loginMode\.emailOnly/, "the email box is required once email logins only is on");
  assert.match(js, /L\.firstTimeHint\(loginMode\.emailOnly\)/);
  assert.ok(!/window\.open\(|target="_blank"/.test(js.slice(js.indexOf("---------- login"), js.indexOf("---------- loading"))), "no popups or new windows in the login or People (the apps' web view)");
  /* People: the switch's confirm says exactly what happens; the steps; the change and reset buttons */
  assert.match(lib, /Everyone, you included, is signed out on every phone, Mac and app\. Then each of you signs in with your email\. First time: the old HQ password, then you make your own\./);
  assert.match(lib, /1\. Save your email\./); assert.match(lib, /2\. Add Lilian with her email\./); assert.match(lib, /3\. Sign everyone out\./);
  assert.match(js, /Sign everyone out and use email logins only/);
  assert.match(js, /Change my password/); assert.match(js, /Reset password/); assert.match(js, /Or send a one-time link/);
  assert.match(js, /people\/signout-all/); assert.match(js, /people\/owner/); assert.match(js, /people\/clear/); assert.match(js, /password\/change/);
  /* /hq's floors for anything new: inputs 16 px, nothing under 13 px, 44 px targets */
  const css = page.slice(page.indexOf("/* 6 Dec 2026 (A1b"), page.indexOf("/* end A1b */"));
  assert.ok(css.length > 50, "the A1b CSS block is marked");
  for (const m of css.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, "nothing under 13 px: " + m[0]);
  assert.match(css, /input[^{]*\{[^}]*font-size:16px/);
  assert.match(css, /min-height:44px/);
});

test("HQLib: the People words before and after the switch", async () => {
  await import("../js/hq-lib.js");
  const L = globalThis.HQLib;
  const before = L.peopleLead({ emailOnly: false, owner: true, ownerEmail: "" });
  assert.match(before, /1\. Save your email\. 2\. Add Lilian with her email\. 3\. Sign everyone out\./);
  assert.match(before, /The shared password still works as Luke until step 3/);
  const after = L.peopleLead({ emailOnly: true, owner: true, ownerEmail: OWNER_MAIL });
  assert.doesNotMatch(after, /shared password still works/);
  assert.match(after, /Everyone signs in with their email/);
  assert.equal(L.signOutConfirm(), "Everyone, you included, is signed out on every phone, Mac and app. Then each of you signs in with your email. First time: the old HQ password, then you make your own.");
  assert.equal(L.firstTimeHint(true), "First sign-in? Use your setup password. You’ll choose a new one next.");
  assert.equal(L.firstTimeHint(false), "Enter your email if you have a personal login.");
  assert.deepEqual(L.newPasswordProblem("short", "short"), "At least 10 characters.");
  assert.deepEqual(L.newPasswordProblem("a long made up one", "a long made up two"), "The two passwords aren't the same.");
  assert.equal(L.newPasswordProblem("a long made up one", "a long made up one"), "");
});
