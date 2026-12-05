/* HQ people: separate admin logins (stage A1, 5 Dec 2026; docs/superpowers/specs/2026-12-05-hq-logins-design.md).
   Luke: Luke and Lilian shared ONE /hq password (Netlify env ADMIN_KEY). Now each person has their own email and
   password; the ADMIN_KEY login still works and is the owner, "Luke".

   The people live in ONE Blob document, `auth/users.json` on the site-wide `admin-auth` store (the store the login's
   lockout counter is in), written only if unchanged (etag):
     { users: [{ id, name, email, role: "admin"|"creator", salt, hash, pv, createdAt, updatedAt, disabled,
                 link: { hash, exp } | null }] }
   - hash: node:crypto scrypt (N 16384, r 8, p 1, 32 bytes) of the password with the person's own 16-byte salt.
   - pv: the password version, inside the cookie. A new password or turning a person off bumps it, so every cookie
     made before is dead at once.
   - link: the one-time set-password link: 32 random bytes, ONLY its SHA-256 is kept, 48 hours, used once.
   - role "creator" is allowed in the document (stage A2) but People never makes one here, and who() answers a
     creator with role "creator", which no route lets in yet (isAdmin).
   who(req) is the ONE check every route asks: { id, name, role, owner?, pv? } or null. An owner cookie needs no read;
   a person's cookie reads the document every time and must match an enabled person with the same pv. A store that
   can't be read refuses. Nothing here ever answers a hash, a salt or a token's hash. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { COOKIE, PERSON_ID, readCookie, readSession } from "./session.mjs";

export const USERS_KEY = "auth/users.json";
export const ROLES = ["admin", "creator"];
export const LINK_MS = 48 * 3600000;
export const PW_MIN = 10;
export const PW_MAX = 200;
export const MAX_PEOPLE = 20;
export const OWNER = Object.freeze({ id: "owner", name: "Luke", role: "admin", owner: true });
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,100}\.[a-z]{2,24}$/i;

export class PeopleError extends Error {
  constructor(message, status = 400, code = "") { super(message); this.name = "PeopleError"; this.status = status; this.code = code; }
}
const fail = (m, status, code) => { throw new PeopleError(m, status, code); };

/* ---------- passwords ---------- */
const scryptP = (pw, salt) => new Promise((ok, no) => scrypt(pw.normalize("NFKC"), salt, 32, SCRYPT, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pw, salt = randomBytes(16)) {
  const s = Buffer.isBuffer(salt) ? salt : Buffer.from(String(salt), "base64");
  return { salt: s.toString("base64"), hash: (await scryptP(String(pw), s)).toString("base64") };
}
/* a dummy salt and hash, worked through when there is no such person, so a wrong email takes as long as a wrong password */
const DUMMY = { salt: Buffer.alloc(16, 7).toString("base64"), hash: Buffer.alloc(32).toString("base64") };
export async function passwordMatches(pw, person) {
  const p = person && person.hash && person.salt ? person : DUMMY;
  if (typeof pw !== "string" || !pw || pw.length > PW_MAX) { await scryptP("x", Buffer.from(DUMMY.salt, "base64")); return false; }
  const got = await scryptP(pw, Buffer.from(p.salt, "base64"));
  const want = Buffer.from(p.hash, "base64");
  return p !== DUMMY && want.length === got.length && timingSafeEqual(got, want);
}
export function checkNewPassword(pw) {
  if (typeof pw !== "string" || pw.length < PW_MIN) fail(`The password needs at least ${PW_MIN} characters.`, 400, "short");
  if (pw.length > PW_MAX) fail(`The password can be ${PW_MAX} characters at most.`, 400, "long");
}

/* ---------- links ---------- */
export const newToken = () => randomBytes(32).toString("base64url");
export const tokenHash = (t) => createHash("sha256").update(String(t)).digest("hex");
const okToken = (t) => typeof t === "string" && /^[A-Za-z0-9_-]{40,60}$/.test(t);
const newId = () => { const a = "abcdefghijklmnopqrstuvwxyz0123456789", b = randomBytes(10); let s = "u"; for (const x of b) s += a[x % 36]; return s; };

/* ---------- the document ---------- */
const open = (store) => (typeof store === "function" ? store() : store);
async function readDoc(store) {
  if (typeof store.getWithMetadata === "function") {
    const got = await store.getWithMetadata(USERS_KEY, { type: "json", consistency: "strong" });
    return { list: got && got.data && Array.isArray(got.data.users) ? got.data.users : [], etag: (got && got.etag) || null };
  }
  const d = await store.get(USERS_KEY, { type: "json" });
  return { list: d && Array.isArray(d.users) ? d.users : [], etag: null };
}
export async function readPeople(store) { return (await readDoc(open(store))).list; }
async function mutatePeople(store, fn) {
  const s = open(store);
  for (let i = 0; i < 8; i++) {
    if (i) await new Promise((r) => setTimeout(r, Math.random() * 25 * i));
    const cur = await readDoc(s);
    const list = JSON.parse(JSON.stringify(cur.list));
    const out = await fn(list);
    const res = await s.setJSON(USERS_KEY, { users: list }, cur.etag ? { onlyIfMatch: cur.etag } : typeof s.getWithMetadata === "function" ? { onlyIfNew: true } : {});
    if (res && res.modified === false) continue;
    return out;
  }
  fail("Couldn't save that just now. Nothing changed. Try again.", 503, "busy");
}

export function personView(p, now = Date.now()) {
  const open = !!(p.link && p.link.exp > now);
  return { id: p.id, name: p.name, email: p.email, role: p.role, disabled: !!p.disabled, hasPassword: !!p.hash, createdAt: p.createdAt,
    link: open ? { open: true, exp: p.link.exp } : null };
}
export async function listPeople(store, now = Date.now()) { return (await readPeople(store)).map((p) => personView(p, now)); }

const cleanName = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim();
const findById = (list, id) => { const p = list.find((x) => x.id === String(id || "")); if (!p) fail("There is no such person. Refresh People.", 404, "not_found"); return p; };

/* POST people {name, email, role} -> { person, token }. role "admin" only in stage A1. */
export async function addPerson(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const name = cleanName(b.name), email = String(b.email == null ? "" : b.email).trim().toLowerCase();
  const role = String(b.role || "admin").trim().toLowerCase();
  if (name.length < 1 || name.length > 40) fail("Write their name (40 letters at most).", 400, "name");
  if (!EMAIL.test(email) || email.length > 120) fail("That email doesn't look right.", 400, "email");
  if (!ROLES.includes(role)) fail("Role must be admin.", 400, "role");
  if (role !== "admin") fail("Creator accounts come later. Add them as an admin for now, or wait.", 400, "role");
  const token = newToken();
  const person = await mutatePeople(store, (list) => {
    if (list.length >= MAX_PEOPLE) fail(`HQ keeps ${MAX_PEOPLE} people at most. Turn someone off or ask Claude.`, 400, "full");
    if (list.some((x) => x.email === email)) fail("Someone already logs in with that email.", 409, "email_taken");
    /* 5 Dec 2026 (review): never the owner's name, so nobody else is taken for Luke on the desk, in Make jobs or the banks */
    if (name.toLowerCase() === OWNER.name.toLowerCase() || list.some((x) => x.name.toLowerCase() === name.toLowerCase())) fail("Someone already has that name. Add a surname or an initial.", 409, "name_taken");
    const at = new Date(now).toISOString();
    const p = { id: newId(), name, email, role, salt: "", hash: "", pv: 1, createdAt: at, updatedAt: at, disabled: false, link: { hash: tokenHash(token), exp: now + LINK_MS } };
    list.push(p);
    return p;
  });
  return { person: personView(person, now), token };
}

/* POST people/reset {id} -> a new link; the old one stops working. The password they have keeps working until they set
   the new one (a mis-tap never locks anyone out; turning them off is the way to stop a login at once). */
export async function newLink(store, now, body) {
  const token = newToken();
  const person = await mutatePeople(store, (list) => {
    const p = findById(list, body && body.id);
    if (p.disabled) fail(p.name + " is turned off. Turn them on first.", 409, "disabled");
    p.link = { hash: tokenHash(token), exp: now + LINK_MS };
    p.updatedAt = new Date(now).toISOString();
    return p;
  });
  return { person: personView(person, now), token };
}

/* POST people/disable {id, disabled}. Turning off bumps pv: every cookie is dead, and turning on needs a new login. */
export async function setDisabled(store, now, body, me) {
  const b = body && typeof body === "object" ? body : {};
  const off = b.disabled !== false;
  const person = await mutatePeople(store, (list) => {
    const p = findById(list, b.id);
    if (off && me && me.id === p.id) fail("You can't turn off your own login.", 400, "self");
    if (!!p.disabled === off) return p;
    p.disabled = off;
    if (off) { p.pv = (p.pv || 1) + 1; p.link = null; }
    p.updatedAt = new Date(now).toISOString();
    return p;
  });
  return { person: personView(person, now) };
}

const GONE = "This link has expired or was already used. Ask Luke for a new one.";
function byToken(list, token, now) {
  if (!okToken(token)) fail(GONE, 410, "gone");
  const h = tokenHash(token);
  const p = list.find((x) => x.link && typeof x.link.hash === "string" && x.link.hash.length === h.length && timingSafeEqual(Buffer.from(x.link.hash), Buffer.from(h)));
  if (!p || !(p.link.exp > now) || p.disabled) fail(GONE, 410, "gone");
  return p;
}
/* POST password/check {token} -> { name, email } (the set-password page says who it is for) */
export async function checkLink(store, now, token) {
  const p = byToken(await readPeople(store), token, now);
  return { name: p.name, email: p.email };
}
/* POST password/set {token, password} -> the person (raw, for the cookie). Used once: the link is cleared in the same
   write that stores the password, so a second use is "already used". */
export async function setPassword(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  checkNewPassword(b.password);
  byToken(await readPeople(store), b.token, now); /* refused before the slow hash when the link is no good */
  const made = await hashPassword(b.password);
  return mutatePeople(store, (list) => {
    const p = byToken(list, b.token, now);
    p.salt = made.salt; p.hash = made.hash;
    p.pv = (p.pv || 1) + 1;
    p.link = null;
    p.updatedAt = new Date(now).toISOString();
    return p;
  });
}

/* the email login: the person, or null (no such email, turned off, no password yet, wrong password: all the same) */
export async function checkLogin(store, email, password) {
  const e = String(email || "").trim().toLowerCase();
  const p = (await readPeople(store)).find((x) => x.email === e) || null;
  const ok = await passwordMatches(password, p);
  return ok && p && !p.disabled ? p : null;
}

/* ---------- who is calling ---------- */
export async function whoFromCookie(value, secret, store, now = Date.now()) {
  const s = await readSession(value, secret, now);
  if (!s) return null;
  if (s.owner) return { ...OWNER };
  if (!PERSON_ID.test(s.id)) return null;
  let list;
  try { list = await readPeople(store); } catch { return null; }
  const p = list.find((x) => x.id === s.id);
  if (!p || p.disabled || !p.hash || p.pv !== s.pv || !ROLES.includes(p.role)) return null;
  return { id: p.id, name: p.name, role: p.role, pv: p.pv };
}
/* o: { secret, store (the admin-auth store, or a function that opens it), now } */
export async function who(req, o) {
  return whoFromCookie(readCookie(req.headers.get("cookie"), COOKIE), o.secret, o.store, o.now || Date.now());
}
export const isAdmin = (me) => !!me && me.role === "admin";
export const meView = (me) => (me ? { name: me.name, role: me.role, owner: !!me.owner } : null);
/* the cookie for the same login, slid forward (GET /api/admin/session) */
export const sessionFor = (me) => (me && !me.owner ? { id: me.id, pv: me.pv } : null);

/* ?sample=1: made-up people, nothing read */
export function samplePeople(now = Date.now()) {
  const at = new Date(now - 6 * 86400000).toISOString();
  return [
    { id: "usample0001", name: "Sample Person", email: "person@example.com", role: "admin", disabled: false, hasPassword: true, createdAt: at, link: null },
    { id: "usample0002", name: "Second Sample", email: "second@example.com", role: "admin", disabled: false, hasPassword: false, createdAt: at, link: { open: true, exp: now + 40 * 3600000 } },
    { id: "usample0003", name: "Old Sample", email: "old@example.com", role: "admin", disabled: true, hasPassword: true, createdAt: at, link: null },
  ];
}
