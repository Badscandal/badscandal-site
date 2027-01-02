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
   can't be read refuses. Nothing here ever answers a hash, a salt or a token's hash.

   6 Dec 2026 (stage A1b, "email logins only"; Luke: "on lilians hq app it says posting as luke how can we sign us both
   out and make my account admin i'll sign in with [my email] and make my own password on first sign in and it should let
   her do the same when we input those emails, lets set it up that way"):
   - The owner gets an email of his own: ONE person with owner: true, name "Luke", role admin (setOwnerEmail, owner
     only). It is never turned off and never deleted; who() answers its cookie as the owner (owner: true), so sentBy,
     luke_briefing and the owner-only People actions behave exactly as for the old shared-password login.
   - First sign-in: a person with no password yet signs in with their email and the OLD HQ password (ADMIN_KEY). That
     makes no session: it hands back a one-time set-password token (10 minutes, only its hash kept, in the link's place,
     used once), and the existing set-password route sets the password and logs them in (firstSignIn).
   - The document gains { emailOnly, signedOutAt } (signOutEveryone): from then on the old two-part owner cookie is
     refused, every person's pv is bumped once per press, and the login needs an email. So who() reads the document for
     owner cookies too, and a store that can't be read refuses them as well.
   - changePassword (yourself, with your current password), clearPassword ("Reset password" for someone else: they sign
     in again with the old HQ password and make a new one).
   ADMIN_KEY itself never changes: it still signs the cookies and the artwork links, and salts the stats.

   2 Jan 2027 (co-owner; Luke: "i noticed on lilians hq on her app and on her computer it doesnt show the post now feature
   but on my phone and on my desktop app i can see the post now feature", and "lilian is an owner like me she get's
   everything i have"): a person may carry coOwner: true ("Owner rights" in People). ONLY the real owner sets or takes it
   away (setCoOwner). who() answers a co-owner with owner: true AND coOwner: true, under her OWN id and name, so every
   owner CAPABILITY check (me.owner) lets her in on the page and on the server, while the IDENTITY checks ask
   isRealOwner(me): Luke's own email, a link for Luke's login, resetting Luke's password, giving or taking owner rights.
   Her name stays hers everywhere (sentBy, posted by, the desk's messages); she is never answered as "Luke". */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { COOKIE, PERSON_ID, checkPassword, readCookie, readSession } from "./session.mjs";

export const USERS_KEY = "auth/users.json";
export const ROLES = ["admin", "creator"];
export const LINK_MS = 48 * 3600000;
export const FIRST_MS = 10 * 60000; /* 6 Dec 2026: the first-sign-in token, 10 minutes */
export const PW_MIN = 10;
/* 6 Dec 2026 (A1b): a new password may never be the old HQ password. Checked only AFTER the one-time token (password/set)
   or the current password (password/change) has been accepted (review: before that, the answer told anyone whether a
   guess was the old HQ password, with no lockout). */
export const NOT_OLD = "Make a password of your own, not the old HQ password.";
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
/* 6 Dec 2026: the document is { users, emailOnly?, signedOutAt? }; flags come back beside the list and are kept on
   every write */
const flagsOf = (d) => ({ emailOnly: !!(d && d.emailOnly === true), signedOutAt: (d && typeof d.signedOutAt === "string" && d.signedOutAt) || "" });
async function readDoc(store) {
  if (typeof store.getWithMetadata === "function") {
    const got = await store.getWithMetadata(USERS_KEY, { type: "json", consistency: "strong" });
    const d = got && got.data;
    return { list: d && Array.isArray(d.users) ? d.users : [], flags: flagsOf(d), etag: (got && got.etag) || null };
  }
  const d = await store.get(USERS_KEY, { type: "json" });
  return { list: d && Array.isArray(d.users) ? d.users : [], flags: flagsOf(d), etag: null };
}
export async function readPeople(store) { return (await readDoc(open(store))).list; }
/* { list, emailOnly, signedOutAt } in one read (the login and GET people) */
export async function readState(store) { const d = await readDoc(open(store)); return { list: d.list, ...d.flags }; }
async function mutatePeople(store, fn) {
  const s = open(store);
  for (let i = 0; i < 8; i++) {
    if (i) await new Promise((r) => setTimeout(r, Math.random() * 25 * i));
    const cur = await readDoc(s);
    const list = JSON.parse(JSON.stringify(cur.list));
    const flags = { ...cur.flags };
    const out = await fn(list, flags);
    const doc = { users: list };
    if (flags.emailOnly) doc.emailOnly = true;
    if (flags.signedOutAt) doc.signedOutAt = flags.signedOutAt;
    const res = await s.setJSON(USERS_KEY, doc, cur.etag ? { onlyIfMatch: cur.etag } : typeof s.getWithMetadata === "function" ? { onlyIfNew: true } : {});
    if (res && res.modified === false) continue;
    return out;
  }
  fail("Couldn't save that just now. Nothing changed. Try again.", 503, "busy");
}

export function personView(p, now = Date.now()) {
  const open = !!(p.link && p.link.exp > now);
  return { id: p.id, name: p.name, email: p.email, role: p.role, disabled: !!p.disabled, hasPassword: !!p.hash, createdAt: p.createdAt,
    ...(p.scheduleOwn === true ? { scheduleOwn: true } : {}),
    ...(coOwnerOf(p) ? { coOwner: true } : {}),
    /* 2 Jan 2027 (review): a first sign-in's 10-minute token is stored as a link too; `first` tells the page apart */
    link: open ? { open: true, exp: p.link.exp, ...(p.link.first === true ? { first: true } : {}) } : null, ...(p.owner === true ? { owner: true } : {}) };
}
/* 2 Jan 2027 (co-owner): owner rights = the real owner or a co-owner (capability); the real owner = Luke himself
   (identity). Every check on a login asks one of the two. */
export const hasOwnerRights = (me) => !!me && me.owner === true;
export const isRealOwner = (me) => !!me && me.owner === true && me.coOwner !== true;
const coOwnerOf = (p) => !!p && p.coOwner === true && p.owner !== true && p.role === "admin";
export async function listPeople(store, now = Date.now()) { return (await readPeople(store)).map((p) => personView(p, now)); }

/* 6 Dec 2026 (review): NFKC first, then no control or invisible format characters (zero-width spaces and joiners, the
   byte-order mark: \p{Cf}), so "Luke" with a hidden character in it is just "Luke" */
const cleanName = (v) => String(v == null ? "" : v).normalize("NFKC").replace(/[\p{Cc}\p{Cf}<>]/gu, "").replace(/\s+/g, " ").trim();
/* the name as it LOOKS, for "nobody else is called that": accents off, Cyrillic and Greek letters that look like Latin
   ones read as those (Cyrillic е is e, Greek Κ is K), letters only, lower case. 6 Dec 2026 (review: "Lukе" with a
   Cyrillic е and "Luke" with a zero-width space both looked like Luke on the desk and in Make jobs). */
const LOOKS = { "а": "a", "в": "b", "е": "e", "ё": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x",
  "і": "i", "ї": "i", "ј": "j", "ӏ": "l", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w", "ս": "u", "ⅼ": "l",
  "α": "a", "β": "b", "ε": "e", "η": "n", "ι": "i", "κ": "k", "μ": "u", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "χ": "x", "ζ": "z" };
export const nameLooks = (v) => [...cleanName(v).toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "")].map((c) => LOOKS[c] || c).join("").replace(/[^\p{L}\p{N}]/gu, "");
/* Luke's own name, read even more loosely (l, I, i, 1 and | all look alike in some fonts) */
const looksLikeOwner = (v) => nameLooks(v).replace(/[i1]/g, "l") === nameLooks(OWNER.name);
const findById = (list, id) => { const p = list.find((x) => x.id === String(id || "")); if (!p) fail("There is no such person. Refresh People.", 404, "not_found"); return p; };

const cleanEmail = (v) => String(v == null ? "" : v).trim().toLowerCase();
const okEmail = (e) => EMAIL.test(e) && e.length <= 120;
const isoAt = (now) => new Date(now).toISOString();

/* POST people {name, email, role} -> { person }. role "admin" only in stage A1.
   6 Dec 2026 (A1b): no link is made any more. They sign in at /hq with their email and the old HQ password the first
   time, then make their own password (firstSignIn). "Or send a one-time link" (newLink) is still there. */
export async function addPerson(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const name = cleanName(b.name), email = cleanEmail(b.email);
  const role = String(b.role || "admin").trim().toLowerCase();
  if (name.length < 1 || name.length > 40) fail("Write their name (40 letters at most).", 400, "name");
  if (!okEmail(email)) fail("That email doesn't look right.", 400, "email");
  if (!ROLES.includes(role)) fail("Role must be admin.", 400, "role");
  if (role !== "admin") fail("Creator accounts come later. Add them as an admin for now, or wait.", 400, "role");
  const person = await mutatePeople(store, (list) => {
    if (list.length >= MAX_PEOPLE) fail(`HQ keeps ${MAX_PEOPLE} people at most. Turn someone off or ask Claude.`, 400, "full");
    if (list.some((x) => x.email === email)) fail("Someone already logs in with that email.", 409, "email_taken");
    /* 5 Dec 2026 (review): never the owner's name, so nobody else is taken for Luke on the desk, in Make jobs or the banks */
    /* 6 Dec 2026 (review): compared as the names LOOK (nameLooks), so a look-alike of Luke or of anyone else is refused */
    if (looksLikeOwner(name) || list.some((x) => nameLooks(x.name) === nameLooks(name))) fail("Someone already has that name. Add a surname or an initial.", 409, "name_taken");
    const at = isoAt(now);
    const p = { id: newId(), name, email, role, salt: "", hash: "", pv: 1, createdAt: at, updatedAt: at, disabled: false, link: null };
    list.push(p);
    return p;
  });
  return { person: personView(person, now) };
}

/* 6 Dec 2026 (A1b): POST people/owner {email} -> { person }. The owner's own email ("Your email" in People): ONE person
   with owner: true, name "Luke", role admin. Only the owner (me.owner) sets or changes it. Made without a password: Luke
   signs in with it and the old HQ password the first time, then makes his own. Changing the email keeps the password. */
/* 6 Dec 2026 (review): once Luke has his own password, MOVING his email also needs that password (body.current), so a
   phone or app left signed in as Luke can't quietly move his login somewhere else and lock him out.
   ownerEmailNeedsCurrent() tells the route whether this call checks a password (it then goes through the login lockout). */
export async function ownerEmailNeedsCurrent(store, body) {
  const email = cleanEmail(body && body.email);
  const mine = (await readPeople(store)).find((x) => x.owner === true);
  return !!(mine && mine.hash && mine.email !== email);
}
export async function setOwnerEmail(store, now, body, me) {
  if (!isRealOwner(me)) fail("Only Luke can set his own email.", 403, "owner_only");
  const email = cleanEmail(body && body.email);
  if (!okEmail(email)) fail("That email doesn't look right.", 400, "email");
  const m0 = (await readPeople(store)).find((x) => x.owner === true);
  if (m0 && m0.hash && m0.email !== email) {
    const cur = body && typeof body.current === "string" ? body.current : "";
    if (!cur) fail("Type your own password to change your email.", 400, "current_needed");
    if (!(await passwordMatches(cur, m0))) fail("Your password isn't right.", 400, "current");
  }
  const person = await mutatePeople(store, (list) => {
    const mine = list.find((x) => x.owner === true);
    /* his password changed in between (another device): check again */
    if (mine && mine.hash && mine.email !== email && (!m0 || mine.hash !== m0.hash)) fail("Your password changed on another device. Try again.", 409, "changed");
    if (list.some((x) => x.email === email && x !== mine)) fail("Someone already logs in with that email.", 409, "email_taken");
    const at = isoAt(now);
    if (mine) {
      if (mine.email !== email) { mine.email = email; mine.updatedAt = at; }
      mine.name = OWNER.name; mine.role = "admin"; mine.disabled = false;
      return mine;
    }
    const p = { id: newId(), name: OWNER.name, email, role: "admin", owner: true, salt: "", hash: "", pv: 1, createdAt: at, updatedAt: at, disabled: false, link: null };
    list.push(p);
    return p;
  });
  return { person: personView(person, now) };
}

/* POST people/reset {id} -> a new link; the old one stops working. The password they have keeps working until they set
   the new one (a mis-tap never locks anyone out; turning them off is the way to stop a login at once). */
/* 6 Dec 2026 (review): a link for Luke's OWN login only from Luke (me.owner). A link needs no old HQ password, so from
   anyone else it would hand them his login (and with it his email and the switch). 2 Jan 2027 (review): Reset password
   on his login is his alone now too (clearPassword), for the same reason. */
export async function newLink(store, now, body, me) {
  const token = newToken();
  const person = await mutatePeople(store, (list) => {
    const p = findById(list, body && body.id);
    if (p.owner === true && !isRealOwner(me)) fail("Only Luke can make a link for his own login. Use Reset password instead.", 403, "owner_only");
    /* 2 Jan 2027 (co-owner): a link hands over a login with owner rights, so only a login that has them may make one */
    if (coOwnerOf(p) && !hasOwnerRights(me)) fail("Only an owner can make a link for " + p.name + "'s login.", 403, "owner_only");
    if (p.disabled) fail(p.name + " is turned off. Turn them on first.", 409, "disabled");
    if (p.scheduleOwn === true) fail("Ask the owner to remove scheduling access before making a sign-in link.", 409, "calendar");
    p.link = { hash: tokenHash(token), exp: now + LINK_MS };
    p.updatedAt = new Date(now).toISOString();
    return p;
  });
  return { person: personView(person, now), token };
}

/* Permission lives on the same unique login as its revocation. No role change or new session. */
export async function setCalendarAccess(store, now, body, me) {
  if (me?.owner !== true) fail("Only the owner can change Calendar access.", 403, "owner_only");
  if (typeof body?.allowed !== "boolean" || typeof body.id !== "string" || !PERSON_ID.test(body.id))
    fail("Choose a login and whether to allow scheduling.", 400, "request");
  const person = await mutatePeople(store, list => {
    const p = findById(list, body.id);
    if (p.owner || p.role !== "admin" || p.id === me.id) fail("Choose a different admin login.", 403, "role");
    /* 2 Jan 2027: a co-owner can already do everything the owner can */
    if (coOwnerOf(p)) fail(p.name + " has owner rights, which already include scheduling.", 409, "co_owner");
    if (body.allowed && (p.disabled || !p.hash || p.link?.exp > now))
      fail("Choose an active login with its own password and no pending sign-in link.", 409, "unavailable");
    if (body.allowed) p.scheduleOwn = true;
    else delete p.scheduleOwn;
    p.updatedAt = isoAt(now);
    return p;
  });
  return { person: personView(person, now) };
}

/* POST people/disable {id, disabled}. Turning off bumps pv: every cookie is dead, and turning on needs a new login. */
export async function setDisabled(store, now, body, me) {
  const b = body && typeof body === "object" ? body : {};
  const off = b.disabled !== false;
  const person = await mutatePeople(store, (list) => {
    const p = findById(list, b.id);
    if (off && me && me.id === p.id) fail("You can't turn off your own login.", 400, "self");
    /* 6 Dec 2026 (A1b): Luke's own login is never turned off */
    if (off && p.owner === true) fail("Luke's login can't be turned off.", 400, "owner");
    /* 2 Jan 2027 (co-owner): only Luke turns off a login with owner rights */
    if (off && coOwnerOf(p) && !isRealOwner(me)) fail("Only Luke can turn off " + p.name + "'s login.", 403, "owner_only");
    if (!!p.disabled === off) return p;
    p.disabled = off;
    if (off) { delete p.scheduleOwn; p.pv = (p.pv || 1) + 1; p.link = null; }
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
export async function setPassword(store, now, body, opts = {}) {
  const b = body && typeof body === "object" ? body : {};
  checkNewPassword(b.password);
  byToken(await readPeople(store), b.token, now); /* refused before the slow hash when the link is no good */
  /* 6 Dec 2026 (review): only someone holding a good token learns that a password is the old HQ password */
  if (opts.isOld && await opts.isOld(b.password)) fail(NOT_OLD, 400, "old");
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

/* The email login (6 Dec 2026, A1b). list = the people as just read (readState).
   -> { person }            their own password was right: the caller makes the cookie
   -> { first: { token, name } }   an enabled person with NO password yet typed the OLD HQ password (ADMIN_KEY): no
                            session, a one-time set-password token instead (10 minutes, used once, only its hash kept,
                            in place of any open link). The page then asks them to make their own password and posts
                            it to password/set, which logs them in.
   -> null                  anything else: no such email, turned off, a wrong password, the old HQ password for someone
                            who already has their own. All the same answer.
   Every call does BOTH checks (the HMAC compare of the old password and one scrypt, a dummy one when there is no hash),
   so an unknown email, a wrong password and a first sign-in take the same time. */
export async function emailLogin(store, now, list, email, password, secret) {
  const e = cleanEmail(email);
  const p = (Array.isArray(list) ? list : []).find((x) => x.email === e) || null;
  const pw = typeof password === "string" ? password : "";
  const [oldOk, ownOk] = await Promise.all([checkPassword(pw, secret), passwordMatches(pw, p)]);
  if (!p || p.disabled || !ROLES.includes(p.role)) return null;
  if (p.hash) return ownOk ? { person: p } : null;
  if (!oldOk) return null;
  const token = newToken();
  const got = await mutatePeople(store, (people) => {
    const q = people.find((x) => x.id === p.id);
    /* changed in between (a password set, turned off): not a first sign-in any more */
    if (!q || q.disabled || q.hash) return null;
    q.link = { hash: tokenHash(token), exp: now + FIRST_MS, first: true };
    q.updatedAt = isoAt(now);
    return q;
  });
  return got ? { first: { token, name: got.name } } : null;
}

/* 6 Dec 2026 (A1b): POST password/change {current, password}: your own password, with the current one. Bumps pv, so
   your other phones and Macs are signed out; the caller gives this device a new cookie. -> the person (raw). */
export async function changePassword(store, now, me, body, opts = {}) {
  const b = body && typeof body === "object" ? body : {};
  if (!me || !PERSON_ID.test(String(me.id || ""))) fail("Sign in with your email first: the old shared login has no password of its own to change.", 400, "no_person");
  const p0 = (await readPeople(store)).find((x) => x.id === me.id);
  const ok = await passwordMatches(typeof b.current === "string" ? b.current : "", p0);
  if (!p0 || !ok) fail("Your current password isn't right.", 400, "current");
  checkNewPassword(b.password);
  if (b.password === b.current) fail("That's the password you have now. Pick a new one.", 400, "same");
  /* 6 Dec 2026 (review): after the current password is confirmed, never before */
  if (opts.isOld && await opts.isOld(b.password)) fail(NOT_OLD, 400, "old");
  const made = await hashPassword(b.password);
  return mutatePeople(store, (list) => {
    const p = list.find((x) => x.id === me.id);
    if (!p || p.disabled || p.hash !== p0.hash) fail("Your password changed on another device. Sign in again.", 409, "changed");
    p.salt = made.salt; p.hash = made.hash;
    p.pv = (p.pv || 1) + 1;
    p.link = null;
    p.updatedAt = isoAt(now);
    return p;
  });
}

/* 6 Dec 2026 (A1b): POST people/clear {id}: "Reset password" for SOMEONE ELSE (2 Jan 2027 review: never Luke's own
   login, from anyone: see below). Their password and any link are cleared and pv is bumped (signed out everywhere). They then sign in with
   their email and the old HQ password and make a new one. Nobody resets themselves this way (Change my password). */
export async function clearPassword(store, now, body, me) {
  const person = await mutatePeople(store, (list) => {
    const p = findById(list, body && body.id);
    if (me && me.id === p.id) fail("You can't reset your own password here. Use Change my password.", 400, "self");
    /* 2 Jan 2027 (co-owner): owner rights never reach Luke's own password, and only a login with owner rights resets a
       co-owner's (a reset lets whoever knows the old HQ password sign in as them) */
    /* 2 Jan 2027 (review): nobody but Luke, a plain admin included (before, any admin could: every admin knows the old HQ
       password, so that reset was a way into Luke's login). Luke can't reset himself either (above): he changes his own */
    if (p.owner === true && !isRealOwner(me)) fail("Only Luke can reset his own password.", 403, "owner_only");
    if (coOwnerOf(p) && !hasOwnerRights(me)) fail("Only an owner can reset " + p.name + "'s password.", 403, "owner_only");
    delete p.scheduleOwn;
    /* 2 Jan 2027 (review): a reset login can be claimed by whoever knows the old HQ password until its person makes a
       new password, so owner rights go with the reset (kept in the log): Luke gives them again once she has one */
    if (coOwnerOf(p)) {
      delete p.coOwner;
      p.coOwnerLog = [...(Array.isArray(p.coOwnerLog) ? p.coOwnerLog : []), { on: false, by: (me && me.id) || "owner", at: isoAt(now), why: "reset" }].slice(-10);
    }
    p.salt = ""; p.hash = ""; p.link = null;
    p.pv = (p.pv || 1) + 1;
    p.updatedAt = isoAt(now);
    return p;
  });
  return { person: personView(person, now) };
}

/* 6 Dec 2026 (A1b): POST people/signout-all: "Sign everyone out and use email logins only". The owner only, and only once
   his own email is saved (or nobody could sign in as Luke afterwards). Sets emailOnly + signedOutAt and bumps EVERY
   person's pv: every cookie made before is dead, the old two-part owner cookie for good (who()). Can be pressed again. */
export async function signOutEveryone(store, now, me) {
  /* 2 Jan 2027 (co-owner): a capability, so a co-owner may press it too */
  if (!hasOwnerRights(me)) fail("Only an owner can sign everyone out.", 403, "owner_only");
  return mutatePeople(store, (list, flags) => {
    const mine = list.find((x) => x.owner === true);
    if (!mine || !okEmail(String(mine.email || ""))) fail("Save your own email first, so you can still sign in afterwards.", 409, "no_owner_email");
    flags.emailOnly = true;
    flags.signedOutAt = isoAt(now);
    /* 6 Dec 2026 (review): open one-time links and first-sign-in tokens go too: a link made before the switch must not
       log anyone in after it */
    for (const p of list) { p.pv = (p.pv || 1) + 1; p.link = null; p.updatedAt = flags.signedOutAt; }
    return { emailOnly: true, signedOutAt: flags.signedOutAt, people: list.length };
  });
}

/* 2 Jan 2027 (co-owner): POST people/coowner {id, on} -> { person }. "Owner rights" in People: the real owner only.
   Any login but Luke's or your own; turning it on needs an enabled login and makes it an admin. Takes effect on the next
   request (who() reads the document every time): nobody is signed out. Kept on the person with who and when. */
export async function setCoOwner(store, now, body, me) {
  if (!isRealOwner(me)) fail("Only Luke can give or take owner rights.", 403, "owner_only");
  const b = body && typeof body === "object" ? body : {};
  if (typeof b.on !== "boolean" || typeof b.id !== "string" || !PERSON_ID.test(b.id)) fail("Choose a login and whether it has owner rights.", 400, "request");
  const person = await mutatePeople(store, (list) => {
    const p = findById(list, b.id);
    if (p.owner === true || p.id === me.id) fail("Choose a different login.", 403, "role");
    if (b.on && p.disabled) fail(p.name + " is turned off. Turn them on first.", 409, "disabled");
    /* 2 Jan 2027 (Luke: "i don't see an option to add her as owner in people", then "just add the button so i can press
       it and give her admin access anyway"): Luke decides. Giving no longer waits for an admin role, her own password
       or a closed one-time link (the review rule of the same day): a creator is made an admin in the same write, and
       People's confirm says when there is no password yet or a link is open. A password RESET still takes the rights
       off (clearPassword): that is a different action. */
    if (!ROLES.includes(p.role)) fail("Choose a different login.", 403, "role");
    const at = isoAt(now);
    let was = "";
    if (b.on) {
      if (p.coOwner === true && p.role === "admin") return p;
      if (p.role !== "admin") { was = p.role; p.role = "admin"; }
      p.coOwner = true; delete p.scheduleOwn;
    }
    /* taking them away never changes the role: the login stays an admin (what it was made, or what giving made it) */
    else { if (p.coOwner !== true) return p; delete p.coOwner; }
    p.coOwnerLog = [...(Array.isArray(p.coOwnerLog) ? p.coOwnerLog : []), { on: b.on, by: me.id || "owner", at, ...(was ? { roleWas: was } : {}) }].slice(-10);
    p.updatedAt = at;
    return p;
  });
  return { person: personView(person, now) };
}

/* ---------- who is calling ---------- */
/* 6 Dec 2026 (A1b): the document is read for EVERY cookie now, the old two-part owner cookie included: once emailOnly is
   set that cookie is refused. A store that can't be read refuses either kind (never "logged in by default").
   The owner's own person (owner: true) is answered as the owner: { id, name: "Luke", role: "admin", owner: true, pv }. */
export async function whoFromCookie(value, secret, store, now = Date.now()) {
  const s = await readSession(value, secret, now);
  if (!s) return null;
  let st;
  try { st = await readState(store); } catch { return null; }
  if (s.owner) return st.emailOnly ? null : { ...OWNER };
  if (!PERSON_ID.test(s.id)) return null;
  const p = st.list.find((x) => x.id === s.id);
  if (!p || p.disabled || !p.hash || p.pv !== s.pv || !ROLES.includes(p.role)) return null;
  return loginOf(p);
}
/* a person (as stored) -> the login every route sees. 2 Jan 2027: a co-owner keeps her own id and name. */
export function loginOf(p) {
  if (p.owner === true) return { id: p.id, name: OWNER.name, role: "admin", owner: true, pv: p.pv };
  if (coOwnerOf(p)) return { id: p.id, name: p.name, role: "admin", owner: true, coOwner: true, pv: p.pv };
  return { id: p.id, name: p.name, role: p.role, pv: p.pv,
    ...(p.role === "admin" && p.scheduleOwn === true ? { scheduleOwn: true } : {}) };
}
/* o: { secret, store (the admin-auth store, or a function that opens it), now } */
export async function who(req, o) {
  return whoFromCookie(readCookie(req.headers.get("cookie"), COOKIE), o.secret, o.store, o.now || Date.now());
}
export const isAdmin = (me) => !!me && me.role === "admin";
export const meView = (me) => (me ? { name: me.name, role: me.role, owner: !!me.owner, ...(me.coOwner === true ? { coOwner: true } : {}) } : null);
/* the cookie for the same login, slid forward (GET /api/admin/session). 6 Dec 2026: keyed on a person's id, not on
   owner, so Luke's own person keeps its three-part cookie (a two-part one is refused once emailOnly is on). */
export const sessionFor = (me) => (me && PERSON_ID.test(String(me.id || "")) ? { id: me.id, pv: me.pv } : null);
/* signed in with an email (a person), not the old shared password */
export const isPerson = (me) => !!me && PERSON_ID.test(String(me.id || ""));

/* ?sample=1: made-up people, nothing read */
export function samplePeople(now = Date.now()) {
  const at = new Date(now - 6 * 86400000).toISOString();
  return [
    /* 6 Dec 2026 (A1b): the owner's own login, made up */
    { id: "usample0000", name: "Luke", email: "owner@example.com", role: "admin", owner: true, disabled: false, hasPassword: true, createdAt: at, link: null },
    { id: "usample0001", name: "Sample Person", email: "person@example.com", role: "admin", coOwner: true, disabled: false, hasPassword: true, createdAt: at, link: null },
    { id: "usample0002", name: "Second Sample", email: "second@example.com", role: "admin", disabled: false, hasPassword: false, createdAt: at, link: { open: true, exp: now + 40 * 3600000 } },
    { id: "usample0003", name: "Old Sample", email: "old@example.com", role: "admin", disabled: true, hasPassword: true, createdAt: at, link: null },
  ];
}
