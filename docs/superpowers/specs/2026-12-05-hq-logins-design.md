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

## 6 Dec 2026: email logins only (stage A1b)

Luke, 6 Dec 2026: "on lilians hq app it says posting as luke how can we sign us both out and make my account admin
i'll sign in with [my email] and make my own password on first sign in and it should let her do the same when we input
those emails, lets set it up that way. do it now". Lilian's app was signed in with the old shared password, so HQ took
her for the owner ("Posting as Luke"). A1b gives Luke a login of his own and retires the shared password AS A LOGIN.
`ADMIN_KEY` itself never changes: it signs every cookie and the artwork links and salts the stats. **Nobody changes it
on Netlify** (the A1 note "change ADMIN_KEY once everyone has their own login" is withdrawn).

- **Luke's own email.** People › Your email (owner only: `me.owner`) -> `POST people/owner {email}`: creates or updates
  ONE person with `owner: true`, name "Luke", role admin, the email (lowercased, unique), no password yet. Never turned
  off (`people/disable` refuses it), never deleted. `who()` answers its cookie as
  `{ id, name: "Luke", role: "admin", owner: true, pv }`, so `sentBy`, `luke_briefing` and the owner-only actions behave
  exactly as for the old owner cookie. Nobody else may be called Luke (unchanged). `sessionFor()` keys on a person's id,
  so Luke's own session slides as a three-part cookie.
- **First sign-in sets your own password.** `POST login {email, password}` for an enabled person with NO password: the
  password must be the OLD HQ password (ADMIN_KEY, constant-time). That makes no session: `{ ok, setPassword: true,
  token, name }`, token = a fresh one-time token (only its SHA-256 on the person, in the link's place, replacing any
  open link; 10 minutes; used once). The login form switches to "Make your own password" in the same screen (new +
  repeat, at least 10 characters, show/hide, 16 px inputs; no new page or window, so it works in the apps' web view)
  and posts `password/set {token, password}`, which stores the hash, bumps pv and logs that person in (cookie + `me`).
  A person WITH a password: their own password only; the old HQ password never works for them. Every email login does
  both checks (the HMAC compare and one scrypt, a dummy one without a hash), so an unknown email, a wrong password and a
  first sign-in answer the same "Wrong email or password" and take the same time. The shared lockout counts every try.
- **A new password may never be the old HQ password** (`password/set`, `password/change`: 400 code `old`).
- **Adding someone** (`POST people {name, email}`) makes no link any more: the answer carries `how` ("<name> signs in at
  badscandal.com/hq with their email and the old HQ password the first time, then makes their own password."). The
  one-time link stays as "Or send a one-time link" (`people/reset`).
- **Sign everyone out.** `POST people/signout-all` (owner only; 409 `no_owner_email` until Luke's email is saved): sets
  `emailOnly: true` and `signedOutAt` on `auth/users.json` (etag write; both flags kept by every later write) and bumps
  every person's pv; the answer clears the caller's cookie. From then on `who()` refuses the two-part owner cookie (it
  reads the document for EVERY cookie now; a store that can't be read refuses either kind), and `POST login` without an
  email answers 401 `{error: "Sign in with your email.", code: "need_email"}` (counted by the lockout). `GET login` ->
  `{emailOnly}` (no login needed) so the form can make the email box required and say "First time? Use the old HQ
  password, then make your own." The button can be pressed again (everyone out again). The confirm step says:
  "Everyone, you included, is signed out on every phone, Mac and app. Then each of you signs in with your email. First
  time: the old HQ password, then you make your own."
- **Change my password.** `POST password/change {current, password}` (a person's cookie; the old shared login gets 400
  `no_person`): the current password is checked through the same lockout, the new one stored, pv bumped (other devices
  out), and this device gets a new cookie.
- **Reset password.** `POST people/clear {id}` (any admin, for ANOTHER person, Luke's own included for when he forgets
  his): hash, salt and link cleared, pv bumped. They sign in again with their email and the old HQ password and make a
  new one. Nobody resets themselves (400 `self`; Change my password is for that). Turn off still works for non-owners.
- **People screen:** before the switch the lead says the three steps: "1. Save your email. 2. Add Lilian with her
  email. 3. Sign everyone out." (and that the shared password still works as Luke until step 3); after it, that everyone
  signs in with their email. Rows say "Has their own password" / "No password yet: signs in with their email and the
  old HQ password the first time"; buttons Reset password, Or send a one-time link, Turn off (not on Luke's). GET
  `people` also answers `emailOnly`, `signedOutAt`, `canChange` and marks your own row `you: true`.
- **Unaffected:** push devices (registered once, never re-checked against the cookie), the bots' and Claude's keys,
  the Mac mini worker's token, artwork links and the stats salt.
- **`?sample=1`:** a made-up owner row (`owner@example.com`), every new POST answers "This is the sample: nothing is
  saved." and writes nothing.
- **Tests:** `tests/hq-email-login.test.mjs`.

**Luke's steps after deploy:** on /hq › Sources › People: 1. Your email (his). 2. Add Lilian with hers. 3. Sign
everyone out. Then each signs in with their email and the old HQ password once and makes their own password.

### 6 Dec 2026: review fixes (same branch, PR #155)

- **The old HQ password is never confirmed to a stranger.** `password/set` (no login) used to answer 400 `old` when the
  new password was ADMIN_KEY, before it looked at the token, with no lockout: an open oracle for the key. Now that
  question is asked only inside `People.setPassword` after the token is accepted (a bad, used or expired token is 410
  `gone` whatever the password), and inside `People.changePassword` only after the current password is right (wrong
  current = 400 `current`, counted by the lockout).
- **A one-time link for Luke's own login only from Luke** (`newLink(..., me)`; anyone else 403 `owner_only`). A link
  needs no old HQ password, so from another admin (or a stolen admin cookie) it handed over the owner login, then his
  email and the switch. Other admins still have Reset password for him (he then needs the old HQ password).
- **Moving Luke's email once he has his own password needs that password** (`people/owner {email, current}`; 400
  `current_needed` / `current`), through the same lockout (target "o…"). The same email again, or before he has a
  password (or after a reset), needs nothing.
- **Sign everyone out also clears every open link and first-sign-in token** (`link: null` for everyone).
- **"Nobody else is called Luke" compares how names LOOK** (`nameLooks`): names are NFKC'd and lose control and
  invisible format characters (zero-width spaces/joiners, BOM); the comparison drops accents, maps Cyrillic/Greek
  look-alikes to Latin and keeps letters and digits only; for Luke also l/I/i/1. Look-alikes of anyone else are refused
  the same way.
- **People screen:** each answer (error, OK, how they sign in, the one-time link) is drawn inside the box or row it came
  from and scrolled into view; your own row speaks to you ("You have your own password"), and on the shared login
  Luke's owner row is "you" too (no Reset or link to himself); the "Or send a one-time link" button on Luke's row only
  for Luke; Your email asks "Your password (only needed to change your email)" once he has one; Change my password
  carries a hidden username for iCloud Keychain / Chrome; 20 px between the Add form and Step 3; wording without
  "their" about a named person: add = "<name> signs in at badscandal.com/hq with <email> and the old HQ password the
  first time, then makes a new password.", reset = "Next time, <name> signs in at badscandal.com/hq with <email> and
  the old HQ password, then makes a new password."
- **Light mode:** the sheets (People, Sources, details) are light glass (`rgba(255,255,255,.94)`); they stayed dark
  while the text turned dark (1.2-1.5:1).
- **Login:** the make-your-password error sits right under the second box (seen with the iPhone keyboard up); the "HQ"
  beside the wordmark is 13 px; a device that last signed in with the shared password (`bs_hq_way`, or none) and is
  signed out after the switch says "Luke switched HQ to email logins. Sign in with your email: the old HQ password the
  first time, then make your own."
- **Tests:** `tests/hq-email-login-review.test.mjs`.
