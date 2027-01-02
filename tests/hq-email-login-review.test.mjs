/* HQ email logins: the review fixes (6 Dec 2026, on top of tests/hq-email-login.test.mjs; netlify/lib/people.mjs,
   netlify/functions/admin.mjs, js/hq.js, hq.html).
   Pinned here: password/set never says whether a guess is the old HQ password unless the token is good (it said so to
   anyone, with no lockout); Change my password asks the same only after the current password; a one-time link for
   Luke's own login only from Luke; moving Luke's email once he has his own password needs that password (through the
   lockout); Sign everyone out kills open links and first-sign-in tokens; look-alikes of "Luke" (zero-width characters,
   Cyrillic and Greek letters) are refused; Luke's own row is "you" on the shared login too; the reset wording; the page's
   messages inside the box they belong to, the light sheets, the make-your-password error under the boxes, the username
   for password managers and the note on a device the switch signed out. Every name, email and password is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as People from "../netlify/lib/people.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const OLD = "made up old shared password two";
const ENV = { ADMIN_KEY: OLD, STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 });
const { default: admin } = await import("../netlify/functions/admin.mjs");
const ORIGIN = "https://badscandal.com";
let ip = 1;
const ctx = () => ({ ip: "203.0.113." + ip, deploy: { context: "production" } });
const auth = () => globalThis.__stores.get("admin-auth") || (globalThis.__stores.set("admin-auth", memoryDesk()), globalThis.__stores.get("admin-auth"));
const req = (path, { method = "GET", body, cookie, origin = method === "POST" ? ORIGIN : null } = {}) =>
  new Request(ORIGIN + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
const A = async (path, o = {}) => { const r = await admin(req("/api/admin/" + path, o), ctx()); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, set: r.headers.get("set-cookie") || "" }; };
const cookieOf = (set) => set.split(";")[0];
const OWNER_COOKIE = cookieOf(sessionCookie(await makeSession(OLD)));
const OWNER_MAIL = "owner@example.com", HER_MAIL = "person@example.com";
const doc = async () => auth().get(People.USERS_KEY, { type: "json" });
const ids = async () => Object.fromEntries((await doc()).users.map((u) => [u.email, u.id]));
async function fresh() { ip++; await auth().delete(People.USERS_KEY); }
async function firstSignIn(email, password) {
  const one = await A("login", { method: "POST", body: { email, password: OLD } });
  assert.equal(one.j.setPassword, true, JSON.stringify(one.j));
  const set = await A("password/set", { method: "POST", body: { token: one.j.token, password } });
  assert.equal(set.s, 200, JSON.stringify(set.j));
  return cookieOf(set.set);
}
async function setup() {
  await fresh();
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL } });
  const luke = await firstSignIn(OWNER_MAIL, "lukes own made up password");
  const lil = await firstSignIn(HER_MAIL, "her own made up password");
  ip++;
  return { luke, lil };
}
const FAKE_TOKEN = "A".repeat(43);

test("password/set: without a good token every password gets 410 'gone', the old HQ password too; only a token holder hears 'old'", async () => {
  await fresh();
  for (const password of [OLD, "a wrong made up guess", "another wrong made up guess", OLD + "x"]) {
    const r = await A("password/set", { method: "POST", body: { token: FAKE_TOKEN, password } });
    assert.deepEqual([r.s, r.j.code], [410, "gone"], password === OLD ? "the old HQ password" : password);
  }
  /* a token that is no token at all, the same */
  assert.equal((await A("password/set", { method: "POST", body: { token: "nope", password: OLD } })).j.code, "gone");
  /* an expired token, the same */
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  const T = Date.now() - 3600000;
  const st = await People.readState(auth());
  const first = await People.emailLogin(auth(), T, st.list, OWNER_MAIL, OLD, OLD);
  assert.equal((await A("password/set", { method: "POST", body: { token: first.first.token, password: OLD } })).j.code, "gone", "an expired first-sign-in token");
  /* with a good token: "old" (and the token still works for a real password) */
  const one = await A("login", { method: "POST", body: { email: OWNER_MAIL, password: OLD } });
  const same = await A("password/set", { method: "POST", body: { token: one.j.token, password: OLD } });
  assert.deepEqual([same.s, same.j.code], [400, "old"]);
  assert.equal((await A("password/set", { method: "POST", body: { token: one.j.token, password: "lukes own made up password" } })).s, 200);
  /* in the code: the old-password question is inside setPassword, after byToken */
  const src = readFileSync(new URL("../netlify/lib/people.mjs", import.meta.url), "utf8");
  const fn = src.slice(src.indexOf("export async function setPassword"), src.indexOf("/* The email login"));
  assert.ok(fn.indexOf("byToken(") < fn.indexOf("opts.isOld"), "the token first");
  const route = readFileSync(new URL("../netlify/functions/admin.mjs", import.meta.url), "utf8");
  const pr = route.slice(route.indexOf("async function passwordRoute"), route.indexOf("async function changeRoute"));
  assert.ok(!/checkPassword\(b\.password/.test(pr), "the route itself never compares the new password with the old one");
});

test("Change my password: a wrong current password with the old HQ password as the new one is 'current' (and counted), never 'old'", async () => {
  const { lil } = await setup();
  const r = await A("password/change", { method: "POST", cookie: lil, body: { current: "a wrong made up password", password: OLD } });
  assert.deepEqual([r.s, r.j.code], [400, "current"]);
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await A("password/change", { method: "POST", cookie: lil, body: { current: "wrong " + i, password: OLD } })).s);
  assert.deepEqual(codes, [400, 400, 400, 400, 429], "the lockout counts these too");
});

test("a one-time link for Luke's own login only from Luke; anyone else gets 403 and nothing changes", async () => {
  const { luke, lil } = await setup();
  const id = await ids();
  const before = JSON.stringify(await doc());
  const hers = await A("people/reset", { method: "POST", cookie: lil, body: { id: id[OWNER_MAIL] } });
  assert.deepEqual([hers.s, hers.j.code, hers.j.link], [403, "owner_only", undefined]);
  assert.equal(JSON.stringify(await doc()), before, "no link was made");
  await assert.rejects(People.newLink(auth(), Date.now(), { id: id[OWNER_MAIL] }, { id: id[HER_MAIL], name: "Lilian Sample", role: "admin" }), (e) => e.status === 403);
  /* Luke can, from his own login or the shared one */
  assert.equal((await A("people/reset", { method: "POST", cookie: luke, body: { id: id[OWNER_MAIL] } })).s, 200);
  assert.equal((await A("people/reset", { method: "POST", cookie: OWNER_COOKIE, body: { id: id[OWNER_MAIL] } })).s, 200);
  /* Lilian can still make one for someone else */
  await A("people", { method: "POST", cookie: lil, body: { name: "Third Sample", email: "third@example.com" } });
  assert.equal((await A("people/reset", { method: "POST", cookie: lil, body: { id: (await ids())["third@example.com"] } })).s, 200);
  /* 2 Jan 2027 (review): nor Reset Luke's password any more: every admin knows the old HQ password, so that reset was a
     way into his login (Luke: "lilian is an owner like me", but his own password stays his) */
  const clear = await A("people/clear", { method: "POST", cookie: lil, body: { id: id[OWNER_MAIL] } });
  assert.deepEqual([clear.s, clear.j.code], [403, "owner_only"]);
});

test("moving Luke's email once he has his own password needs that password, through the lockout", async () => {
  const { luke } = await setup();
  const no = await A("people/owner", { method: "POST", cookie: luke, body: { email: "owner.new@example.com" } });
  assert.deepEqual([no.s, no.j.code], [400, "current_needed"]);
  const wrong = await A("people/owner", { method: "POST", cookie: luke, body: { email: "owner.new@example.com", current: "a wrong made up password" } });
  assert.deepEqual([wrong.s, wrong.j.code], [400, "current"]);
  assert.equal((await doc()).users.find((u) => u.owner).email, OWNER_MAIL, "not moved");
  /* the same email again needs nothing */
  assert.equal((await A("people/owner", { method: "POST", cookie: luke, body: { email: OWNER_MAIL } })).s, 200);
  /* the shared login needs his password too */
  assert.equal((await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: "owner.new@example.com" } })).j.code, "current_needed");
  const ok = await A("people/owner", { method: "POST", cookie: luke, body: { email: "Owner.New@example.com", current: "lukes own made up password" } });
  assert.equal(ok.s, 200, JSON.stringify(ok.j)); assert.equal(ok.j.person.email, "owner.new@example.com");
  assert.equal((await A("login", { method: "POST", body: { email: "owner.new@example.com", password: "lukes own made up password" } })).s, 200, "his password kept");
  /* wrong passwords here are counted like any login */
  ip++;
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await A("people/owner", { method: "POST", cookie: luke, body: { email: "owner.other@example.com", current: "wrong " + i } })).s);
  assert.deepEqual(codes, [400, 400, 400, 400, 400, 429]);
  /* before he has a password (or after a reset) no password is asked */
  await fresh();
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: OWNER_MAIL } });
  assert.equal((await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: "owner.new@example.com" } })).s, 200);
});

test("Sign everyone out also kills open one-time links and first-sign-in tokens", async () => {
  const { luke } = await setup();
  await A("people", { method: "POST", cookie: luke, body: { name: "Third Sample", email: "third@example.com" } });
  const id = await ids();
  const link = await A("people/reset", { method: "POST", cookie: luke, body: { id: id["third@example.com"] } });
  const token = link.j.link.split("#")[1];
  await A("people", { method: "POST", cookie: luke, body: { name: "Fourth Sample", email: "fourth@example.com" } });
  const first = await A("login", { method: "POST", body: { email: "fourth@example.com", password: OLD } });
  assert.equal(first.j.setPassword, true);
  assert.equal((await A("people/signout-all", { method: "POST", cookie: luke, body: {} })).s, 200);
  assert.ok((await doc()).users.every((u) => u.link === null), "no link left");
  for (const t of [token, first.j.token]) {
    const r = await A("password/set", { method: "POST", body: { token: t, password: "a new made up password" } });
    assert.deepEqual([r.s, r.set], [410, ""]);
  }
  /* they sign in with their email and the old HQ password instead */
  assert.equal((await A("login", { method: "POST", body: { email: "third@example.com", password: OLD } })).j.setPassword, true);
});

test("nobody else is called Luke: zero-width characters, Cyrillic and Greek look-alikes, l/I swaps; look-alikes of anyone else too", async () => {
  await fresh();
  const store = auth(), T = Date.now();
  for (const name of ["Luke​", "‍Luke", "Lukе", "Lуke".replace("у", "u"), "Luкe", "ⅼuke", "Iuke", "LUKE", "Lúke", "Lu‌ke", "Luke﻿", "L u k e", "Ｌｕｋｅ"]) {
    await assert.rejects(People.addPerson(store, T, { name, email: "x" + Math.random().toString(36).slice(2, 8) + "@example.com" }), (e) => e.code === "name_taken", JSON.stringify(name));
  }
  /* through the route too */
  assert.equal((await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Luke​", email: "look@example.com" } })).j.code, "name_taken");
  assert.equal((await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lukе", email: "look2@example.com" } })).j.code, "name_taken");
  /* real names close to it are fine */
  for (const name of ["Luka", "Lucas", "Duke", "Luke Sample"]) assert.equal((await People.addPerson(store, T, { name, email: name.replace(/\s/g, "").toLowerCase() + "@example.com" })).person.name, name);
  /* a look-alike of someone already there */
  await People.addPerson(store, T, { name: "Lilian Sample", email: HER_MAIL });
  await assert.rejects(People.addPerson(store, T, { name: "Lilian Sаmple", email: "copy@example.com" }), (e) => e.code === "name_taken");
  await assert.rejects(People.addPerson(store, T, { name: "Lilian​ Sample", email: "copy2@example.com" }), (e) => e.code === "name_taken");
  /* invisible characters never reach a stored name */
  const p = await People.addPerson(store, T, { name: "New​ Sample⁠", email: "new@example.com" });
  assert.equal(p.person.name, "New Sample");
  assert.equal(People.nameLooks("Lukе"), People.nameLooks("Luke"));
});

test("People: Luke's own row is 'you' on the shared login too (no Reset / link to himself), not for Lilian; the reset wording", async () => {
  const { luke, lil } = await setup();
  const shared = await A("people", { cookie: OWNER_COOKIE });
  assert.deepEqual(shared.j.people.filter((p) => p.you).map((p) => p.email), [OWNER_MAIL]);
  const own = await A("people", { cookie: luke });
  assert.deepEqual(own.j.people.filter((p) => p.you).map((p) => p.email), [OWNER_MAIL]);
  const hers = await A("people", { cookie: lil });
  assert.deepEqual(hers.j.people.filter((p) => p.you).map((p) => p.email), [HER_MAIL]);
  const id = await ids();
  /* 2 Jan 2027 (review): only Luke resets his own login now (from the shared one; Lilian gets 403) */
  assert.equal((await A("people/clear", { method: "POST", cookie: lil, body: { id: id[OWNER_MAIL] } })).s, 403);
  const r = await A("people/clear", { method: "POST", cookie: OWNER_COOKIE, body: { id: id[OWNER_MAIL] } });
  assert.equal(r.j.how, "Next time, Luke signs in at badscandal.com/hq with owner@example.com and the old HQ password, then makes a new password.");
  assert.doesNotMatch(r.j.how, /\btheir\b/);
});

test("the page: answers inside their box and scrolled into view, light sheets, the error under the password boxes, the username, the switched note", async () => {
  const page = readFileSync(new URL("../hq.html", import.meta.url), "utf8");
  const js = readFileSync(new URL("../js/hq.js", import.meta.url), "utf8");
  /* People: each answer is drawn in the box it came from and brought into view */
  for (const at of ['ppMsgs("owner")', 'ppMsgs("change")', 'ppMsgs("add")', 'ppMsgs("out")', 'ppMsgs("row:" + p.id)', 'ppMsgs("")']) assert.ok(js.includes(at), at);
  assert.match(js, /querySelector\("\.pp-msg"\)/);
  assert.match(js, /scrollIntoView\(\{ block: "nearest" \}\)/);
  assert.match(js, /focus\(\{ preventScroll: true \}\)/, "putting the cursor back doesn't scroll the answer away");
  assert.ok(!/'<p class="pp-err" role="alert">' \+ esc\(ppl\.err\) \+ '<\/p><p class="pp-ok"/.test(js), "no more answers at the very bottom");
  /* the link button for Luke's own row is only for Luke */
  // 18 Dec 2026. Preserve the owner restriction and block one-time links for delegated schedulers too.
  /* 2 Jan 2027 (co-owner): "luke" is Luke himself (owner rights without coOwner); a co-owner's row needs owner rights */
  assert.match(js, /\(p\.owner && !luke\) \|\| \(p\.coOwner && !owner\) \|\| p\.scheduleOwn \? "" : '<button type="button" class="pp-btn" data-ppreset/);
  /* Change my password names the saved login for password managers */
  const change = js.slice(js.indexOf('id="ppChangeForm"'), js.indexOf('for="ppCur"'));
  assert.match(change, /autocomplete="username"/);
  /* Your email asks for his password once he has one */
  assert.match(js, /id="ppOwnerCur" type="password" autocomplete="current-password"/);
  /* light mode: the sheets are light glass (they stayed dark while the text turned dark) */
  const light = page.slice(page.indexOf("@media (prefers-color-scheme: light){\n  :root{--ink:#f4f5f7"));
  const block = light.slice(0, light.indexOf("\n}\n"));
  assert.match(block, /\.moresheet\{background:rgba\(255,255,255,\.94\)\}/);
  /* the make-your-password error is right under the second box, above the buttons */
  const form = page.slice(page.indexOf('<form id="setPwForm"'), page.indexOf("</form>", page.indexOf('<form id="setPwForm"')));
  assert.ok(form.indexOf('id="np2"') < form.indexOf('id="npErr"') && form.indexOf('id="npErr"') < form.indexOf('id="npShow"'));
  assert.match(form, /<input id="npEm"[^>]*autocomplete="username"[^>]*class="sr"/);
  /* room between the Add form and Step 3 */
  assert.match(page, /#peopleSheet \.pp-form\{margin-bottom:20px\}/);
  /* a device that was on the shared password is told why it was signed out */
  assert.match(js, /noteWay\(email \? "email" : "shared"\)/);
  assert.match(js, /L\.switchedNote\(\)/);
  assert.match(js, /if \(way !== "shared"\) return "";/, "fresh devices do not see a spurious switch warning");
  assert.doesNotMatch(page.match(/<p class="lhint" id="emHint">.*?<\/p>/)[0],/shared|old HQ|Luke/);
  await import("../js/hq-lib.js");
  assert.equal(globalThis.HQLib.switchedNote(), "HQ now requires an email address. Use the one linked to your account.");
});
