/* Admin login (9 Nov 2026). The password lives ONLY in the Netlify env var ADMIN_KEY (or the
   older STATS_KEY). A correct password gets a signed cookie:

     __Host-bs_admin = <expiry ms>.<HMAC-SHA256(ADMIN_KEY, "bs-admin|" + expiry)>

   HttpOnly + Secure + SameSite=Strict, 30 days. Nothing is stored server-side, so changing the
   password in Netlify logs every device out at once.

   5 Dec 2026 (stage A1, separate logins; docs/superpowers/specs/2026-12-05-hq-logins-design.md): a PERSON's cookie
   names the person and their password version, signed with the same secret:

     __Host-bs_admin = <expiry ms>.<person id>.<pv>.<HMAC-SHA256(ADMIN_KEY, "bs-admin|" + expiry + "|" + id + "|" + pv)>

   The old two-part cookie is the owner's (the ADMIN_KEY login, "Luke") and stays valid. Who a cookie is, and whether
   that person is still on and on the same pv, is netlify/lib/people.mjs who(): readSession() only checks the seal. */

export const COOKIE = "__Host-bs_admin";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function b64url(buf) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}

/* Constant-time for equal-length strings; different lengths return false straight away (the
   inputs compared here are always HMACs of a fixed length, so that leaks nothing). */
export function sameString(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* Compares HMACs of both sides, so the time taken says nothing about the password. */
export async function checkPassword(given, secret) {
  if (!secret || typeof given !== "string" || !given || given.length > 256) return false;
  const [a, b] = await Promise.all([hmac(secret, "pw|" + given), hmac(secret, "pw|" + secret)]);
  return sameString(a, b);
}

export const PERSON_ID = /^u[a-z0-9]{10}$/;

/* person: { id, pv } for a person's login; nothing for the owner (the ADMIN_KEY login) */
export async function makeSession(secret, now = Date.now(), person = null) {
  const exp = now + SESSION_DAYS * 86400000;
  if (person && PERSON_ID.test(String(person.id)) && Number.isInteger(person.pv) && person.pv > 0) {
    const mid = exp + "|" + person.id + "|" + person.pv;
    return exp + "." + person.id + "." + person.pv + "." + (await hmac(secret, "bs-admin|" + mid));
  }
  return exp + "." + (await hmac(secret, "bs-admin|" + exp));
}

/* -> null (no cookie, expired, forged) | { exp, owner: true } | { exp, id, pv } */
export async function readSession(value, secret, now = Date.now()) {
  if (!secret || typeof value !== "string") return null;
  let m = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (m) {
    if (Number(m[1]) <= now) return null;
    return sameString(m[2], await hmac(secret, "bs-admin|" + m[1])) ? { exp: Number(m[1]), owner: true } : null;
  }
  m = /^(\d{13})\.(u[a-z0-9]{10})\.([1-9]\d{0,8})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!m || Number(m[1]) <= now) return null;
  const ok = sameString(m[4], await hmac(secret, "bs-admin|" + m[1] + "|" + m[2] + "|" + m[3]));
  return ok ? { exp: Number(m[1]), id: m[2], pv: Number(m[3]) } : null;
}

/* the seal only (either kind). Every route asks people.mjs who() instead, which also checks the person. */
export async function verifySession(value, secret, now = Date.now()) {
  return !!(await readSession(value, secret, now));
}

export function readCookie(header, name) {
  for (const part of String(header || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) {
      try { return decodeURIComponent(part.slice(i + 1)); } catch { return ""; }
    }
  }
  return "";
}

export function sessionCookie(value, now = Date.now()) {
  /* Expires as well as Max-Age (18 Nov 2026): some phone browsers treated Max-Age-only as a short session */
  const exp = new Date(now + SESSION_DAYS * 86400000).toUTCString();
  return `${COOKIE}=${value}; Path=/; Max-Age=${SESSION_DAYS * 86400}; Expires=${exp}; HttpOnly; Secure; SameSite=Strict`;
}

export function clearCookie() {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}
