# HQ: separate admin logins (stage A1), design

Luke, 5 Dec 2026: Luke and Lilian share ONE /hq password today (Netlify env `ADMIN_KEY`). Stage A1 gives each
person their own login. Built on top of the style banks (branch `hq-banks`, PR #152) so "Who is posting" can come
from the login. Creator accounts (stage A2) are NOT built here: the role field only leaves room for them.

## What stays the same

- The old password-only login (`ADMIN_KEY`) keeps working and is the owner, **Luke**. Every cookie made before
  this change is an owner cookie and stays valid (apps, push devices, open phones). Changing `ADMIN_KEY` on Netlify
  still logs everyone out (every cookie is signed with it).
- The lockout: 5 wrong tries per 10 minutes per IP (hashed), one counter for both kinds of login (`admin-auth`
  store, `rl/<hash>`), the same 429 "Too many tries. Wait N min.". Review fixes (5 Dec 2026): every try is counted
  BEFORE its password is checked, written only if nobody wrote in between (so parallel tries can't slip past), and a
  good login takes back only the misses at that same login (the owner's takes back all), so your own login never
  resets guesses at the shared password or at someone else's. A store that can't be read refuses (503).
- Push device registration, `luke_briefing`, the bots' keys and `/mcp`: unchanged.

## People (the Blob document)

Store `admin-auth` (site-wide, like the lockout counter, so a deploy preview logs in the same people), key
`auth/users.json`: `{ users: [person] }`, written only if unchanged (etag), like the desk.

```
person = { id: "u" + 10 letters/digits, name (1-40), email (lowercase, unique), role: "admin" | "creator",
           salt, hash (node:crypto scrypt, N=16384 r=8 p=1, 32 bytes, per-user 16-byte salt; "" until set),
           pv (password version, starts 1), createdAt, updatedAt, disabled,
           link: { hash: sha256(token), exp } | null }
```

- `role` allows `"creator"`, but People refuses to make one in A1 ("Creator accounts come later.") and a creator
  cookie is refused on every HQ route (403), so nothing can be reached by one yet.
- **Set-password link:** 32 random bytes (base64url), only its SHA-256 is stored, good for 48 hours, used once.
  The address is `/set-password#<token>` (after `#`, so it never reaches a server log). HQ shows it once; Luke
  copies it and sends it himself. No email is sent and no real address is in the repo.
- **Setting the password** (min 10, max 200 characters) bumps `pv`, clears the link and logs that browser in.
- **pv bumps** on every new password and when a person is turned off: every cookie made before is dead at once.
- **Reset** makes a new link (the old one stops working); the current password works until the new one is set.
- **Turn off** (`disabled: true`): refused at once on every route; turning back on needs a fresh login.
  Nobody can turn off their own login; the owner (ADMIN_KEY) is not in the list and can't be turned off.

## The cookie

Same name (`__Host-bs_admin`), same flags, 30 days, signed with HMAC-SHA256(ADMIN_KEY):

- owner (unchanged): `<exp>.<hmac("bs-admin|" + exp)>`
- person: `<exp>.<id>.<pv>.<hmac("bs-admin|" + exp + "|" + id + "|" + pv)>`

`netlify/lib/people.mjs` `who(req, {secret, store})` is the ONE check: it answers `{id, name, role, owner?}` or
null. An owner cookie needs no read; a person's cookie reads `auth/users.json` (strong) every request and must
match an enabled person with the same `pv`. A store that can't be read refuses (never "logged in by default").
`isAdmin(me)` is `me.role === "admin"`. `/api/admin/*`, `/api/hq/*`, `/api/staff/*` (the page side) and
`/api/edits/*` (the page side) all go through it; the bots' and Claude's keys and the Mac's key are unchanged.

## Routes (`/api/admin/*`)

| Route | Who | What |
|---|---|---|
| `POST login {email?, password}` | anyone | no email: the ADMIN_KEY check (owner); with email: that person's password. "Wrong email or password." Shared lockout. |
| `POST logout` | anyone | clears the cookie on this device only |
| `GET session` | logged in | slides the cookie (same person, same pv) + `me: {name, role, owner}` |
| `GET people` | admin | `{me, people: [{id, name, email, role, disabled, hasPassword, link: {open, exp}}]}` (never a hash or salt) |
| `POST people {name, email, role}` | admin | adds a person -> `{person, link}` |
| `POST people/reset {id}` | admin | a new one-time link -> `{person, link}` |
| `POST people/disable {id, disabled}` | admin | turn off / on |
| `POST password/check {token}` | anyone with a link | `{name, email}` or 410 "This link has expired or was already used." |
| `POST password/set {token, password}` | anyone with a link | sets it, logs in -> `{ok, name}` |

Every POST except login/logout needs our own Origin (403 otherwise). `?sample=1`: `GET people` answers made-up
people ("Sample Person", `person@example.com`), every POST answers "This is the sample: nothing is saved." and
writes nothing.

## Who did it (names on records)

- **Edits:** a Make job carries `by` (the person's name; the Mac's copy leaves it out, `forWorker`), a decision
  carries `by` (the decision record only; the month log and `decisionRows` are unchanged).
- **Style banks:** "Who is posting: Luke / Lilian" is gone. The take is recorded under the logged-in person's name
  (the server ignores any `by` in the body); the Ready tab says "Posting as <name>". `B.isAdmin(me)` replaces the
  always-true `isAdmin()`.
- **Messages to the bots (staff.mjs) — the choice:** a message from the page stays **from "Luke"** whoever wrote it.
  "Luke" is the desk's name for the page: the needs list, "only Luke settles a decision", approvals, proposals and
  `luke_briefing` all key on it, so an admin's answer settles exactly as Luke's did (**Lilian, as an admin, may settle
  a decision too**). When the writer is not Luke, the message also carries `sentBy: "Lilian"`, and the bots see it as
  `sent_by: "Lilian"` next to `from: "Luke"` (the `short()` view of `read_messages` / `my_day`). Messages from the
  bots never have it, and `luke_briefing` leaves it out of the messages it hands Alfred, so its rows are unchanged
  (review fix, 5 Dec 2026). `sentBy` keys on the owner login, never on the name, and People refuses the name "Luke".

## The page

- **Login form:** Email (may be left empty: then the password is the shared one) + Password. Inputs 16 px.
- **People:** a sheet opened from "People" in the "Where the numbers were read" panel (the Sources pill, phone
  and desktop), next to "Logged in as <name>", admins only (the nav is unchanged). Add a person (name, email; role is Admin, the only choice in A1) -> the one-time link with a Copy
  button; the list with Turn off / Turn on and New link. It says who is logged in.
- **`/set-password`** (not `/hq-…`: the offline helper's scope is the prefix `/hq`, and it keeps any page it serves
  there as HQ's offline copy): a small page of its own: "Set your HQ password" for <name>, password twice, Save -> HQ.
  An expired or used link says so and to ask Luke for a new one. Never indexed, never framed, no referrer.
- Log out logs out this device (unchanged). 13 px minimum, 44 px tap targets, no reduced-motion rule on /hq.

## Tests (`tests/hq-logins.test.mjs`)

Hashing (scrypt, salts differ, wrong password fails); link single use + 48 h expiry + only its hash stored;
the lockout shared by both logins; a new password kills old cookies; a turned-off person is refused; ADMIN_KEY still
logs in as Luke and old cookies still work; every admin-only route (admin, hq, staff, edits) accepts a person's
cookie and refuses none / forged / creator; the sample never writes; names land on jobs, decisions, takes and
messages; `luke_briefing` unchanged.
