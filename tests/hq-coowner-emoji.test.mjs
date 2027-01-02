/* 2 Jan 2027: owner rights for a second person (a co-owner), and emoji in hashtags.
   Luke (verbatim): "i noticed on lilians hq on her app and on her computer it doesnt show the post now feature but on my
   phone and on my desktop app i can see the post now feature", and, asked what Lilian may do: "lilian is an owner like
   me she get's everything i have". Also: "on the phone app we can't put emoji's in hashtags".
   What it pins:
   - People: only the real owner gives or takes "Owner rights" (people/coowner); never on Luke, yourself, a login that is
     turned off; it is kept with who and when; the list shows it;
   - who() answers a co-owner with owner: true AND coOwner: true, under her OWN id and name (never "Luke"); the login,
     password/set and GET session say the same; taking the rights away works on her next request;
   - identity stays Luke's: his email, a link for his login, resetting his password, giving or taking owner rights, and
     turning a co-owner off; a plain admin can't reach a co-owner's login (link, reset, off) either;
   - capability is hers: owner-only routes on /api/edits (farm overview's canManageYoutube, the operators' owner flag,
     the owner-only account lock), Calendar access for someone else, Sign everyone out;
   - the desk: a co-owner's message carries sentBy with her own name; automatic Calendar jobs re-check her rights;
   - hashtags: emoji are kept end to end (#love💕, #💕, #couple😍, flags, skin tones, families, keycaps), on the server
     and in the page's copy of the rules alike; spaces still split, signs and digits-only are still refused.
   Every name, email and password is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import vm from "node:vm";
import * as People from "../netlify/lib/people.mjs";
import * as H from "../netlify/lib/hashtags.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const OLD = "made up old shared password three";
const ENV = { ADMIN_KEY: OLD, STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
globalThis.fetch = async () => new Response("{}", { status: 500 });
const { default: admin } = await import("../netlify/functions/admin.mjs");
const { handleEdits } = await import("../netlify/functions/edits.mjs");
const ORIGIN = "https://badscandal.com";
let ip = 1;
const ctx = () => ({ ip: "198.51.100." + ip, deploy: { context: "production" } });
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
async function firstSignIn(email, password) {
  const one = await A("login", { method: "POST", body: { email, password: OLD } });
  assert.equal(one.j.setPassword, true, JSON.stringify(one.j));
  const set = await A("password/set", { method: "POST", body: { token: one.j.token, password } });
  assert.equal(set.s, 200, JSON.stringify(set.j));
  return { cookie: cookieOf(set.set), me: set.j.me };
}
async function setup() {
  ip++;
  await auth().delete(People.USERS_KEY);
  await A("people/owner", { method: "POST", cookie: OWNER_COOKIE, body: { email: LUKE_MAIL } });
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Lilian Sample", email: HER_MAIL } });
  await A("people", { method: "POST", cookie: OWNER_COOKIE, body: { name: "Third Sample", email: THIRD_MAIL } });
  const luke = (await firstSignIn(LUKE_MAIL, "lukes own made up password")).cookie;
  const lil = (await firstSignIn(HER_MAIL, "her own made up password")).cookie;
  const third = (await firstSignIn(THIRD_MAIL, "third made up password")).cookie;
  ip++;
  return { luke, lil, third, id: await ids() };
}
const meOf = async (cookie) => (await A("session", { cookie })).j.me;

test("People: only Luke gives or takes owner rights, never on himself, yourself or a turned-off login; kept with who and when", async () => {
  const { luke, lil, third, id } = await setup();
  /* nobody but Luke */
  for (const c of [lil, third]) {
    const r = await A("people/coowner", { method: "POST", cookie: c, body: { id: id[HER_MAIL], on: true } });
    assert.deepEqual([r.s, r.j.code], [403, "owner_only"]);
  }
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[LUKE_MAIL], on: true } })).s, 403, "not Luke's own login");
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: "yes" } })).j.code, "request");
  /* Luke gives it: the list shows it, with who and when */
  const on = await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } });
  assert.equal(on.s, 200, JSON.stringify(on.j));
  assert.equal(on.j.person.coOwner, true);
  const list = (await A("people", { cookie: luke })).j.people;
  assert.equal(list.find((p) => p.email === HER_MAIL).coOwner, true);
  assert.equal(list.find((p) => p.email === THIRD_MAIL).coOwner, undefined);
  const stored = (await doc()).users.find((u) => u.email === HER_MAIL);
  assert.equal(stored.coOwnerLog.length, 1);
  assert.equal(stored.coOwnerLog[0].on, true);
  assert.equal(stored.coOwnerLog[0].by, id[LUKE_MAIL]);
  /* the shared-password login is Luke too */
  const viaShared = await A("people/coowner", { method: "POST", cookie: OWNER_COOKIE, body: { id: id[THIRD_MAIL], on: true } });
  assert.equal(viaShared.s, 200, JSON.stringify(viaShared.j));
  /* a co-owner can't give or take it, not even from herself or another co-owner */
  assert.equal((await A("people/coowner", { method: "POST", cookie: lil, body: { id: id[THIRD_MAIL], on: false } })).s, 403);
  assert.equal((await A("people/coowner", { method: "POST", cookie: lil, body: { id: id[HER_MAIL], on: false } })).s, 403);
  /* Luke takes it away: logged */
  const off = await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[THIRD_MAIL], on: false } });
  assert.equal(off.j.person.coOwner, undefined);
  assert.equal((await doc()).users.find((u) => u.email === THIRD_MAIL).coOwnerLog.length, 2);
  /* a turned-off login can't get it */
  await A("people/disable", { method: "POST", cookie: luke, body: { id: id[THIRD_MAIL], disabled: true } });
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[THIRD_MAIL], on: true } })).j.code, "disabled");
  /* a creator can't (made in the document directly: People never makes one yet) */
  const store = auth();
  const d = await doc();
  d.users.push({ id: "ucreator001", name: "Creator Sample", email: "creator@example.com", role: "creator", salt: "", hash: "", pv: 1, disabled: false, link: null });
  await store.setJSON(People.USERS_KEY, d);
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: "ucreator001", on: true } })).s, 403);
});

test("who(): a co-owner has owner rights under her own id and name, never as Luke; taken away on her next request", async () => {
  const { luke, lil, id } = await setup();
  assert.deepEqual(await meOf(lil), { name: "Lilian Sample", role: "admin", owner: false });
  await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } });
  /* the same cookie: no sign-out, rights from the next request */
  assert.deepEqual(await meOf(lil), { name: "Lilian Sample", role: "admin", owner: true, coOwner: true });
  assert.deepEqual(await meOf(luke), { name: "Luke", role: "admin", owner: true });
  const w = await People.who(req("/", { cookie: lil }), { secret: OLD, store: auth() });
  assert.equal(w.id, id[HER_MAIL]);
  assert.equal(w.name, "Lilian Sample");
  assert.ok(People.hasOwnerRights(w) && !People.isRealOwner(w));
  assert.ok(People.isRealOwner(await People.who(req("/", { cookie: luke }), { secret: OLD, store: auth() })));
  assert.ok(People.isRealOwner(People.OWNER), "the shared-password login is Luke");
  /* her own login says so too (the login form and password/set answer me) */
  ip++;
  const again = await A("login", { method: "POST", body: { email: HER_MAIL, password: "her own made up password" } });
  assert.deepEqual(again.j.me, { name: "Lilian Sample", role: "admin", owner: true, coOwner: true });
  /* taken away: the next request is a plain admin again */
  await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: false } });
  assert.deepEqual(await meOf(lil), { name: "Lilian Sample", role: "admin", owner: false });
  /* the flag alone on a stored owner or a creator never makes a second "Luke" or lets a creator in */
  assert.deepEqual(People.loginOf({ id: "uxxxxxxxxx1", name: "X", role: "creator", coOwner: true, pv: 1 }), { id: "uxxxxxxxxx1", name: "X", role: "creator", pv: 1 });
  assert.equal(People.loginOf({ id: "uxxxxxxxxx2", name: "Luke", role: "admin", owner: true, coOwner: true, pv: 1 }).coOwner, undefined);
});

test("identity stays Luke's: his email, a link for his login, his password; only Luke turns a co-owner off", async () => {
  const { luke, lil, third, id } = await setup();
  await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } });
  const refused = async (path, body, cookie = lil) => { const r = await A(path, { method: "POST", cookie, body }); assert.equal(r.s, 403, path + " " + JSON.stringify(r.j)); assert.equal(r.j.code, "owner_only", path); };
  await refused("people/owner", { email: "another@example.com" });
  await refused("people/reset", { id: id[LUKE_MAIL] });
  await refused("people/clear", { id: id[LUKE_MAIL] });
  assert.equal((await A("people/disable", { method: "POST", cookie: lil, body: { id: id[LUKE_MAIL], disabled: true } })).j.code, "owner");
  /* Luke's email and password are untouched */
  const lukeRow = (await doc()).users.find((u) => u.owner === true);
  assert.equal(lukeRow.email, LUKE_MAIL);
  assert.ok(lukeRow.hash);
  /* a plain admin can't reach the co-owner's login (a link or a reset would hand over owner rights) nor turn her off */
  await refused("people/reset", { id: id[HER_MAIL] }, third);
  await refused("people/clear", { id: id[HER_MAIL] }, third);
  await refused("people/disable", { id: id[HER_MAIL], disabled: true }, third);
  /* Luke can */
  assert.equal((await A("people/reset", { method: "POST", cookie: luke, body: { id: id[HER_MAIL] } })).s, 200);
  assert.equal((await A("people/disable", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], disabled: true } })).s, 200);
  /* turned off: no login at all, rights or not */
  assert.equal((await A("session", { cookie: lil })).s, 401);
});

test("capability is hers: Calendar access for someone else, owner-only routes, Sign everyone out", async () => {
  const { luke, lil, third, id } = await setup();
  /* before: a plain admin can't grant Calendar access */
  assert.equal((await A("people/calendar", { method: "POST", cookie: lil, body: { id: id[THIRD_MAIL], allowed: true } })).s, 403);
  await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } });
  const cal = await A("people/calendar", { method: "POST", cookie: lil, body: { id: id[THIRD_MAIL], allowed: true } });
  assert.equal(cal.s, 200, JSON.stringify(cal.j));
  /* a co-owner needs no Calendar access: she already has everything */
  assert.equal((await A("people/calendar", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], allowed: true } })).j.code, "co_owner");
  /* the edits routes see owner rights (Post now, the planner and the owner controls on the page key on me.owner and
     on canManageYoutube) */
  const NOW = Date.now();
  const store = memoryDesk();
  const E = async (path, cookie, o = {}) => {
    const res = await handleEdits(new Request(ORIGIN + path, { method: o.method || "GET", headers: { cookie, ...(o.method === "POST" ? { origin: ORIGIN } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined }),
      { env: (k) => ({ ADMIN_KEY: OLD })[k], prod: false, store: () => store, auth: () => auth(), now: () => NOW, fetch: () => Promise.resolve(new Response("")), stats: () => memoryDesk() });
    let j = null; try { j = await res.json(); } catch {}
    return { s: res.status, j };
  };
  const ops = async (c) => (await E("/api/edits/operators", c)).j;
  assert.equal((await ops(lil)).owner, true);
  assert.equal((await ops(third)).owner, false);
  assert.equal((await ops(luke)).owner, true);
  /* an owner-only POST: a plain admin is refused as owner_only, the co-owner gets past that check */
  const lockBody = { id: "nope", type: "movie", on: true };
  const plain = await E("/api/edits/pages/lock", third, { method: "POST", body: lockBody });
  assert.equal(plain.j?.code, "owner_only", JSON.stringify(plain));
  const co = await E("/api/edits/pages/lock", lil, { method: "POST", body: lockBody });
  assert.notEqual(co.j?.code, "owner_only", JSON.stringify(co));
  /* Sign everyone out is a capability (it needs Luke's email saved, as for Luke) */
  const out = await A("people/signout-all", { method: "POST", cookie: lil, body: {} });
  assert.equal(out.s, 200, JSON.stringify(out.j));
  assert.equal((await A("session", { cookie: luke })).s, 401, "everyone out, Luke too");
});

test("in the code: every identity check asks isRealOwner, the desk keeps her name, Calendar jobs re-check her rights", () => {
  const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const people = src("netlify/lib/people.mjs"), adminSrc = src("netlify/functions/admin.mjs"), staff = src("netlify/functions/staff.mjs");
  const cal = src("netlify/lib/automatic-calendar.mjs"), edits = src("netlify/functions/edits.mjs"), hq = src("js/hq.js");
  const fn = (s, name) => s.slice(s.indexOf(name), s.indexOf("\n}\n", s.indexOf(name)));
  assert.match(fn(people, "export async function setOwnerEmail"), /if \(!isRealOwner\(me\)\)/);
  assert.match(fn(people, "export async function newLink"), /p\.owner === true && !isRealOwner\(me\)/);
  assert.match(fn(people, "export async function setCoOwner"), /if \(!isRealOwner\(me\)\)/);
  assert.match(fn(people, "export async function signOutEveryone"), /hasOwnerRights\(me\)/);
  assert.match(adminSrc, /if \(!People\.isRealOwner\(me\)\) return peopleFail/);
  /* the desk: her messages carry sentBy (every page login acts as "Luke" there) */
  assert.match(staff, /luke && !isRealOwner\(login\) \? \{ sentBy: login\.name \}/);
  /* automatic Calendar jobs: the actor's rights are read again from the people document */
  assert.match(cal, /rights !== a\.owner \|\| co !== \(a\.coOwner === true\)/);
  /* her uploads stay under her own id */
  assert.match(edits, /me\.owner && !me\.coOwner \? null : me\.id/);
  /* the page: Luke's own boxes (his email, his login's link and password, Owner rights) ask for Luke himself */
  assert.match(hq, /luke = owner && !me\.coOwner/);
  assert.match(hq, /if \(luke && ppl\.list !== null\) \{\n\s+h \+= '<form class="pp-box" id="ppOwnerForm"/);
  assert.match(hq, /data-ppco="/);
  assert.match(hq, /" · Owner rights"/);
});

test("the page's wording for Owner rights", async () => {
  await import("../js/hq-lib.js");
  const L = globalThis.HQLib;
  assert.match(L.coOwnerQuestion({ name: "Lilian Sample" }), /^Give Lilian Sample owner rights\? They get everything you have in HQ \(Post now/);
  assert.match(L.coOwnerQuestion({ name: "Lilian Sample", coOwner: true }), /^Take owner rights from Lilian Sample\?/);
  assert.equal(L.coOwnerDone({ name: "Lilian Sample", coOwner: true }), "Lilian Sample has owner rights now. They see it the next time HQ refreshes.");
  assert.equal(L.coOwnerDone({ name: "Lilian Sample" }), "Lilian Sample no longer has owner rights.");
  /* the sample's People list shows one with owner rights */
  assert.ok(People.samplePeople().some((p) => p.coOwner === true && !p.owner));
});

/* ---------- emoji in hashtags ---------- */
const EMOJI = ["#love💕", "#💕", "#couple😍", "#🇧🇷", "#👍🏽", "#👨‍👩‍👧", "#❤️", "#1️⃣", "#🏴󠁧󠁢󠁳󠁣󠁴󠁿", "#amor❤️🔥", "#昭和💕"];

test("hashtags: emoji are kept whole, alone or with letters; spaces still split, signs and digits alone are still refused", () => {
  const p = H.parseHashtags(EMOJI.join(" "));
  assert.deepEqual(p.tags, EMOJI);
  assert.deepEqual(p.bad, []);
  assert.equal(H.cleanHashtags("#love💕 #💕 #couple😍"), "#love💕 #💕 #couple😍");
  /* typed without the # (the page adds it) and glued together */
  assert.equal(H.cleanHashtags("love💕, 💕\ncouple😍"), "#love💕 #💕 #couple😍");
  assert.equal(H.cleanHashtags("#love💕#couple😍"), "#love💕 #couple😍");
  /* the same tag twice is one, whatever the case */
  assert.equal(H.cleanHashtags("#Love💕 #love💕"), "#Love💕");
  /* a space is never inside a tag: it splits */
  assert.equal(H.cleanHashtags("#love 💕"), "#love #💕");
  for (const bad of ["#love-💕", "#💕!", "#a.💕", "#2024", "#💕$", "#@💕", "#💕*"])
    assert.throws(() => H.cleanHashtags(bad), /can't be hashtags.*emoji/, bad);
  /* a lone joiner or variation selector is not a tag */
  assert.throws(() => H.cleanHashtags("#\u200d"), /can't be hashtags/);
  assert.throws(() => H.cleanHashtags("#\ufe0f"), /can't be hashtags/);
  /* length counts what you see as characters (code points), 60 at most */
  assert.throws(() => H.cleanHashtags("#" + "💕".repeat(61)), /can't be hashtags/);
  assert.equal(H.cleanHashtags("#" + "💕".repeat(60)), "#" + "💕".repeat(60));
});

test("hashtags: what the farm types keeps the emoji; Codex's own emoji tags are taken out; a tag is never typed twice", () => {
  assert.equal(H.composeCaption("Some loves wait.", "#love💕 #couple😍", "tiktok"), "Some loves wait.\n\n#love💕 #couple😍");
  assert.equal(H.composeCaption("Some loves wait. #love💕", "#love💕 #💕", "instagram"), "Some loves wait. #love💕\n\n#💕");
  assert.deepEqual([...H.tagsIn("hi #love💕 and #💕, #2024")], ["love💕", "💕"]);
  assert.equal(H.stripHashtags("Wait #film💕, then #💕"), "Wait, then");
  assert.equal(H.farmCaption({ caption: "New one", hashtags: "#💕 #couple😍", platform: "youtube" }), "New one\n\n#💕 #couple😍");
});

test("hashtags: the page's copy of the rules (phone and desktop alike) gives the server's answers for emoji", () => {
  const ctx = { window: {}, document: {}, console };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-calendar.js", import.meta.url), "utf8"), ctx);
  const page = ctx.window.HQCalendar.hashtags;
  for (const raw of [EMOJI.join(" "), "love💕, 💕\ncouple😍", "#love💕#couple😍", "#love 💕", "#love-💕 #ok💕", "#2024 #💕", "#\u200d #\ufe0f", "#" + "💕".repeat(61), "#Love💕 #love💕"]) {
    const a = H.parseHashtags(raw), b = page(raw);
    assert.deepEqual([[...b.tags], b.text, [...b.bad], b.over], [a.tags, a.text, a.bad, a.over], raw);
  }
  /* the inputs themselves don't filter: no pattern, no inputmode that would keep emoji out */
  const calendar = readFileSync(new URL("../js/hq-calendar.js", import.meta.url), "utf8"), edits = readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8");
  for (const input of [calendar.match(/<input data-field="hashtags"[^;]+/)[0], edits.match(/<input id="fmTagsIn"[^>]+>/)[0]]) {
    assert.doesNotMatch(input, /pattern=|inputmode=/);
  }
  /* the scheduled row's "has hashtags" check knows an emoji tag */
  const hasTag = new Function("return " + edits.match(/function hasTag\(text\) \{[^\n]+\}/)[0])();
  assert.equal(hasTag("New one\n\n#💕"), true);
  assert.equal(hasTag("New one #love💕"), true);
  assert.equal(hasTag("No tags here 💕"), false);
});

test("hashtags: every role and every route saves emoji the same (upload planner, a scheduled post's hashtags)", async () => {
  const src = readFileSync(new URL("../netlify/lib/upload-planner.mjs", import.meta.url), "utf8");
  assert.match(src, /import \{ parseHashtags \} from "\.\/hashtags\.mjs"/, "the planner checks with the one rule");
  const farm = readFileSync(new URL("../netlify/lib/farm.mjs", import.meta.url), "utf8");
  assert.ok((farm.match(/H\.cleanHashtags\(/g) || []).length >= 2, "a scheduled post's hashtags go through cleanHashtags");
  /* nothing on the server or the page checks hashtags with the old letters-only rule any more */
  for (const f of ["netlify/lib/hashtags.mjs", "js/hq-calendar.js", "js/hq-edits.js"]) {
    const s = readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.doesNotMatch(s, /\^\[\\p\{L\}\\p\{M\}\\p\{N\}_\]\+\$/, f);
  }
});

/* ---------- 2 Jan 2027 (review) ---------- */
test("review: no plain admin resets Luke's password (it was a way into his login); only Luke, from the shared login", async () => {
  const { luke, third, id } = await setup();
  const before = (await doc()).users.find((u) => u.email === LUKE_MAIL).hash;
  const r = await A("people/clear", { method: "POST", cookie: third, body: { id: id[LUKE_MAIL] } });
  assert.deepEqual([r.s, r.j.code], [403, "owner_only"]);
  assert.equal((await doc()).users.find((u) => u.email === LUKE_MAIL).hash, before, "his password is untouched");
  assert.equal((await A("session", { cookie: luke })).s, 200, "and he is still signed in");
  await assert.rejects(People.clearPassword(auth(), Date.now(), { id: id[LUKE_MAIL] }, null), (e) => e.status === 403);
  assert.equal((await A("people/clear", { method: "POST", cookie: OWNER_COOKIE, body: { id: id[LUKE_MAIL] } })).s, 200);
});

test("review: owner rights only for a login that is surely theirs (own password, no open link); a reset takes them off", async () => {
  const { luke, lil, third, id } = await setup();
  /* a new person with no password yet: refused (whoever knows the old HQ password could sign in as them) */
  await A("people", { method: "POST", cookie: third, body: { name: "Fourth Sample", email: "fourth@example.com" } });
  const fourth = (await ids())["fourth@example.com"];
  const none = await A("people/coowner", { method: "POST", cookie: luke, body: { id: fourth, on: true } });
  assert.deepEqual([none.s, none.j.code], [409, "no_password"]);
  /* an open one-time link: refused too, even with a password */
  assert.equal((await A("people/reset", { method: "POST", cookie: third, body: { id: id[HER_MAIL] } })).s, 200);
  const linked = await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } });
  assert.deepEqual([linked.s, linked.j.code], [409, "no_password"]);
  assert.equal((await doc()).users.find((u) => u.email === HER_MAIL).coOwner, undefined);
  ip++;
  assert.equal((await A("login", { method: "POST", body: { email: "fourth@example.com", password: OLD } })).j.me, undefined, "no session from the old password");
  /* a login of her own with no link: given */
  const store = auth(), d = await doc();
  d.users.find((u) => u.email === HER_MAIL).link = null;
  await store.setJSON(People.USERS_KEY, d);
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } })).s, 200);
  /* taking them away is always allowed */
  d.users = (await doc()).users; d.users.find((u) => u.email === HER_MAIL).link = { hash: "x", exp: Date.now() + 3600000 };
  await store.setJSON(People.USERS_KEY, d);
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: false } })).s, 200);
  /* a reset drops them (logged), so the old HQ password never signs in with owner rights */
  const d2 = await doc(); d2.users.find((u) => u.email === HER_MAIL).link = null;
  await store.setJSON(People.USERS_KEY, d2);
  assert.equal((await A("people/coowner", { method: "POST", cookie: luke, body: { id: id[HER_MAIL], on: true } })).s, 200);
  const cleared = await A("people/clear", { method: "POST", cookie: luke, body: { id: id[HER_MAIL] } });
  assert.equal(cleared.s, 200);
  assert.equal(cleared.j.person.coOwner, undefined);
  const her = (await doc()).users.find((u) => u.email === HER_MAIL);
  assert.deepEqual([her.coOwner, her.coOwnerLog.at(-1).on, her.coOwnerLog.at(-1).why], [undefined, false, "reset"]);
  ip++;
  const back = await firstSignIn(HER_MAIL, "her second made up password");
  assert.deepEqual(back.me, { name: "Lilian Sample", role: "admin", owner: false });
  void lil;
  /* the page: the button needs her password and no link, except to take them away */
  const js = readFileSync(new URL("../js/hq.js", import.meta.url), "utf8");
  assert.match(js, /\(p\.coOwner \|\| \(p\.hasPassword && !p\.link\)\) && ppl\.arm !== p\.id/);
});

const SHAPE_OK = ["#❤️‍🔥", "#🏳️‍🌈", "#🏴‍☠️", "#🏃🏽‍♀️", "#👩🏽‍❤️‍👨🏿", "#☝🏽", "#🇮🇪🇬🇧", "#©️", "#café", "#नमस्ते", "#ok_1", "#a1️⃣"];
const SHAPE_BAD = ["#lo\u200Dve", "#love\u{E0041}", "#\u200D💕", "#💕\u200D", "#©", "#™", "#brand™", "#↔", "#2024⃣", "#lo\uFE0Fve",
  "#lo\uFE0Eve", "#lo\u034Fve", "#\u3164", "#love\u3164", "#🇧", "#lo\u{E0100}ve", "#\u{E0067}\u{E0062}"];

test("review: a saved tag has the emoji's own shape: nothing invisible, the joiner only between emoji, a keycap is one digit", () => {
  assert.deepEqual(H.parseHashtags(SHAPE_OK.join(" ")).bad, []);
  for (const t of SHAPE_BAD) assert.deepEqual(H.parseHashtags(t).bad, [t], JSON.stringify(t));
  /* a look-alike never passes for the tag it copies */
  assert.deepEqual(H.parseHashtags("#love #lo\u200Dve").tags, ["#love"]);
  /* the page gives the same answers, and carries the same rule */
  const ctx = { window: {}, document: {}, console };
  vm.createContext(ctx);
  const cal = readFileSync(new URL("../js/hq-calendar.js", import.meta.url), "utf8");
  vm.runInContext(cal, ctx);
  const page = ctx.window.HQCalendar.hashtags;
  for (const raw of [...SHAPE_OK, ...SHAPE_BAD, SHAPE_OK.join(" "), SHAPE_BAD.join(" ")]) {
    const a = H.parseHashtags(raw), b = page(raw);
    assert.deepEqual([[...b.tags], [...b.bad]], [a.tags, a.bad], JSON.stringify(raw));
  }
  assert.ok(cal.includes("const TAG_SHAPE = " + JSON.stringify(H.TAG_SHAPE) + ";"), "the same string as the server");
  /* no v flag: an older phone browser would refuse the whole script */
  assert.ok(cal.includes('const TAG_BODY = new RegExp(TAG_SHAPE, "u");'));
});
