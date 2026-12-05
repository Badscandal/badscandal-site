# HQ › Social Farm › Edits: styles, content banks, fan pages and "was it posted?" (stage C)

Date: 5 Dec 2026. Branch `hq-banks` (worktree `.claude/worktrees/hq-banks`). Plan:
`docs/superpowers/plans/2026-12-05-hq-style-banks.md`.

Luke, 5 Dec 2026: "yes they can log the was it posted, start with c and then do A". Stage C = this document.
Stage A (separate logins, creator accounts and roles, App Store) comes later and is out of scope.

## 1. Intent

People (Luke, Lilian, later more) run fan pages and post the edit machine's videos BY HAND. No bot ever posts or
touches an account. Today an approved edit lands in one flat "Ready to post" list. Luke wants:

- edits grouped into **content banks**, one bank per **style** (a saved Make preset), styles grouped in
  **families** ("Movie edits" first, later e.g. "Flow edits");
- **pages** (one fan page brand = an optional TikTok handle + an optional Instagram handle), each in ONE family;
- taking an edit for a page removes it from the bank for everyone and records **who took it, for which page, when**;
- the bots **Kevin (TikTok)** and **Steve (Instagram)** (Nova either) check daily whether each taken edit was
  posted, through two new connector tools;
- an admin view per page: Downloaded (amber) → Posted (green, with link) / Page posted that day, video not
  matched (light green) / RED when nothing is seen 48 h after it was taken;
- a low-stock notification when a style's bank runs low.

## 2. Goals and non-goals

Goals
1. Families → styles (presets of Make's existing options), admin-managed, with a low-stock threshold (default 5).
2. Make starts from "Which style are you filling?". Every new job carries the style id (`presetId`).
3. Review cards show `[Style name]`; approve/reject unchanged.
4. Pages per family, admin-managed; no real handles in the repo.
5. Ready to post = one bank per style with counts; take = page + "who is posting" → leaves the bank for everyone.
6. Posted tracking per page with the 48 h red rule.
7. Connector tools `posting_check` and `post_seen` (Kevin TikTok, Steve Instagram, Nova both).
8. Low-stock notification on Social Farm's Home ("Needs you" list) and on the Edits screen.
9. `?sample=1` shows every state with made-up data.
10. HANDOFF "In flight" line + CLAUDE.md Social Farm › Edits section updated on the branch.

Non-goals (do NOT build)
- Separate logins, roles, creator accounts (stage A). Under C there is ONE shared login: **everyone logged in is
  an admin**. Every admin check goes through one function (`isAdmin(session)` → `true` under C) so stage A can
  change it in one place.
- New renderer options. A style may only combine what Make already sends. No colour grade, slow motion, etc.
  (`PRESET_FIELDS` is a whitelist: a later field is one entry there once the Mac mini understands it.)
- Any change to the Mac mini worker contract: poll, claim, status, decisions, upload/begin|chunk|commit answer
  exactly as today. The job gains ONE extra key, `presetId`, which the worker ignores.
- Bots posting, logging in, liking, following, commenting or messaging. Bots only LOOK and record what they saw.
- Changing `luke_briefing`, BADSCANDAL's Home / Needs you, push alerts, the official numbers.
- Auto put-back of an abandoned download (an admin decides).

## 3. How it works today (read before building)

- **Make** (`js/hq-edits.js` `makeHtml/makeBody`) → `POST /api/edits/jobs` with the new body `{song, mood, genre,
  editStyle, look|caption, couple, n, lang, model, styles, seconds:31, tone, footage}` →
  `E.validateJob(body, songs, {workerStyles})` (`newJob` branch) → `E.createJob(store, job, now, start, {mac})`
  writes `jobs/<id>.json` = `{id, ...input, songMoods, notes:[], state:"waiting", done, total, edits:[], error,
  minutes, createdAt, updatedAt, for?:"mac"}` and (mac mode) queues the id in `worker/queue.json`.
- **Worker** reads jobs whole: `POST /api/edits/poll` answers `{ok, mode, job, resume, cancel, ...}` with the job
  object as stored; `GET /api/edits/status?job=` answers `{job}` as stored. It reports edits with `POST status`
  (`edit/<name>.json` = `{name, file, preview, job, recipe, at}`; the recipe carries `job` since 2 Dec).
  An extra key on the stored job is therefore passed through untouched; nothing in the worker routes reads or
  validates job keys it does not know. `decisionRows()` builds its rows from an explicit field list, so a new key on a
  decision record never reaches the Mac either.
- **Review**: `E.reviewList` lists Drive `1 Review`, attaches each recipe (from `edit/`, else `recipe/`, else Drive).
  `E.decide` writes `decision/<name>.json` = `{id, choice, reason, note, song, style, variant, hook, grade, film,
  scene, tone, caption, land, S, U, duration, model, ref, job, at, from, to, files, moves}` (job = recipe.job, else
  `edit/<name>.json`.job), appends the month log, moves Drive files. Undo within 10 min.
- **Ready to post** (`netlify/lib/posts.mjs`): `post/<name>.json` states `uploading → ready → confirming →
  finishing`, then `postused/<name>.json` (`used`). The Mac uploads an approved, final edit in 3 MiB pieces
  (`postpart/<name>/<i>`). Luke downloads the pieces (`GET posts/<name>/part/<i>`, allowed while ready|confirming),
  says "Saved? Yes" (`confirm`: ready → confirming, 2 min undo), `finishDue` moves Drive files to `3 Used/<song>`,
  deletes the pieces, writes `usedAt` on the decision and the log.
- **Farm notifications**: `GET /api/staff/workspace?ws=farm` → `W.view(desk, now, "farm")` returns `needs:
  [{id, text}]` (plain notification lines, e.g. a restricted account) + `auto` (Yes/No cards). `js/hq-workspaces.js`
  draws them in `#wsNeeds` ("Needs you") on Social Farm's Home. A Farm item is never on BADSCANDAL's Needs you.
- **Connector**: `netlify/lib/staff-tools.mjs` `TOOLS` (44 today), `TOOL_USERS` (who sees a tool in their own list;
  Nova sees all), `runTool` switch, `INSTRUCTION_LINES`; version `SERVER.version` in `netlify/lib/mcp.mjs` (1.25.0).
  `ctx` = `{store (staff desk), now, role, hq, ig}`; the edits store is not on it yet.

## 4. Words (code vs what Luke reads)

| Luke reads | Code / API / blob | Why |
|---|---|---|
| Family | `family` (key, e.g. `movie`) | |
| Style | **preset** (`presetId`, `presets`) | `styles` (renderer looks), `editStyle` and recipe `style` already exist; a 4th "style" would be ambiguous. Every Luke-facing string says "style". |
| Content bank | the ready posts of one preset | no stored object |
| Unsorted | bank id `"unsorted"` (no `presetId`) | |
| Page | `page` (`pageId`) | not the Farm workspace's `ws/farm/accounts.json` (bot-recorded accounts); kept apart |
| Who is posting | `by` | a plain name; stage A replaces it with the login |
| Taken | post state `taken` + a take row | |

## 5. Data shapes and blob keys

All new keys live in the Blob store **`edits`** (same store as jobs/decisions/posts; previews get the throwaway
deploy store). Shared documents are written only through `mutate()` (read with etag, write if unchanged, retry).

### 5.1 Families (code constant, `netlify/lib/banks.mjs`)

```js
export const FAMILIES = [
  { key: "movie", label: "Movie edits", editStyles: ["dialogue", "lyric"] }, // every current E.EDIT_STYLES key
];
```
A new family = one line here (its `editStyles` must name edit styles the Mac can make). Not admin-editable under C.

### 5.2 Presets (styles) — `banks/presets.json` (array)

```js
{
  id: "p" + base36(now) + 4 random base36,   // /^p[a-z0-9]{6,20}$/, never reused
  family: "movie",
  name: "Movie edits 1",                      // 2-40 chars, cleaned; unique among NOT retired presets (case-insensitive)
  fields: {                                   // exactly Make's new-body options, whitelisted by PRESET_FIELDS
    mood: "heartbreak",                       // one of MOODS keys
    genre: "romance",                         // one of E.GENRES keys
    editStyle: "dialogue",                    // one of E.EDIT_STYLES keys AND in family.editStyles
    styles: ["movie-dialogue"],               // subset of that edit style's renderer styles (look); default its first
    caption: "lyrics",                        // ONLY when the edit style's options include "caption"; else absent
    couple: true,                             // boolean, default true
  },
  threshold: 5,                               // integer 0-100; 0 = never warn; default DEFAULT_THRESHOLD = 5
  retired: false,
  createdAt: ISO, updatedAt: ISO,
}
```
`PRESET_FIELDS = ["mood", "genre", "editStyle", "styles", "caption", "couple"]`. Validation (`cleanFields`) uses the
same rules and the same sentences as `newJob` in edits.mjs (mood list, genre list, edit style applies to genre,
edit style made for the mood, styles part of the edit style, caption list) **except** two things checked only at
Make: the song/mood fit (the song is picked at Make) and `needsWorker` (the Mac may not be ready yet; Make says
so with today's sentence). Extra keys in `fields` are refused by name ("Unknown setting: grade. Nothing was
saved."). The family can't change after creation ("A style stays in its family: retire it and make a new one.").
Language, How many, Made by and the song are NOT in a preset: Make asks them every time.

### 5.3 Pages — `banks/pages.json` (array)

```js
{
  id: "pg" + base36(now) + 4 random,          // /^pg[a-z0-9]{6,20}$/
  family: "movie",
  name: "Sample Fan Page",                    // 2-40 chars; unique among NOT retired pages (case-insensitive)
  tiktok: "example_page",                     // "" or /^[A-Za-z0-9._]{2,30}$/ (a leading @ is stripped)
  instagram: "example_page",                  // "" or the same rule
  runBy: "Luke",                              // free text, 0-40 chars, cleaned (stage A: an account)
  retired: false,
  createdAt: ISO, updatedAt: ISO,
}
```
Both handles may be empty (tracking then says "No handle to check"). The same handle may not be on two live pages
for the same platform ("@example_page on TikTok is already Sample Fan Page."). Family fixed after creation.
**No real handle ever goes in code, tests, docs or the sample** (Luke types his first page in HQ).

### 5.4 Job — `jobs/<id>.json` (one new key)

`presetId: "p…"` added by the route before `createJob`. Every other key is exactly what `validateJob` returns
today. Old jobs have no `presetId` → their edits are Unsorted.

### 5.5 Decision — `decision/<name>.json` (one new key)

`presetId: "p…" | ""`: at `decide`, from `jobs/<job>.json` (job = the recipe's, else `edit/<name>.json`'s). Never in
`decisionRows()` (the Mac's answer is unchanged) and never in the month log.

### 5.6 Post record — `post/<name>.json` → `postused/<name>.json`

New keys: `presetId` (string, or `null` = Unsorted; written at `begin` from the decision, falling back to the job;
a legacy record without the key is resolved once at list time and written back), and `taken`:

```js
taken: { page: "pg…", pageName: "Sample Fan Page", family: "movie", by: "Lilian", at: ms }   // while taken|confirming|finishing|used
```
`state` gains **`taken`**: `uploading | ready | taken | confirming | finishing` (then `used` in `postused/`).
`putBacks: [{page, by, at, back: ms}]` keeps the history of takes that were put back (newest 5).

### 5.7 Take rows — `banks/taken/<YYYY-MM>.json` (array; month of `at`, UTC)

The tracking log, one row per take, written in the same request as the take:
```js
{ edit: "<post name>", presetId, presetName, family, page: "pg…", pageName, by: "Lilian", at: ms,
  song: "touchme", title: "Touch Me", film: "the-notebook-2004-1", line: "<recipeLine>", caption: "<decision.caption>",
  back: null | ms }                           // set by put-back; a row with back is ignored everywhere
```
Readers look at this month and the one before (covers 7 days for the bots, 30 days for the admin view; a 30-day
view on the 1st-2nd reads two months, which is enough). At most 3000 rows a month (oldest dropped).

### 5.8 Sightings — `banks/seen/<YYYY-MM>.json` (array; month of `day`)

What a bot saw, from `post_seen`:
```js
{ page: "pg…", platform: "tiktok" | "instagram", match: "exact" | "day" | "none",
  edit: "<post name>" | "",                   // exact only
  url: "https://www.tiktok.com/@example_page/video/…" | "",
  day: "YYYY-MM-DD",                          // São Paulo day the bot looked at (default today)
  bot: "Kevin", at: ms, note: "" }
```
Keeping: an `exact` row is one per (edit, platform): a new one replaces it (a corrected link). `day`/`none` rows are
one per (page, platform, day): a `day` replaces a `none`; a `none` never replaces a `day` (answer `kept: "day"`).
At most 3000 rows a month.

## 6. States and transitions

### 6.1 Post (per edit)

```
uploading --commit--> ready --take{page,by}--> taken --confirm--> confirming --2 min--> finishing --> used
                        ^                        |                    |
                        +-----put back (admin)---+                    |
                                                 ^------unconfirm-----+   (within the 2 minutes: back to TAKEN)
ready --sort{preset} (admin)--> ready (in another bank)
```
- `take` (anyone logged in, i.e. an admin under C): only from `ready`, only when the post has a `presetId` whose
  preset exists (retired still counts: its leftovers can be used up), the page exists, is not retired and is in
  the preset's family, and `by` is in `POSTERS`. One winner (`mutate` on the post record); a loser gets 409
  `code:"taken"` "Lilian just took this one for Sample Fan Page." Writes the take row. Answer
  `{ok, id, taken, post: postView}` (the page then downloads).
- Unsorted (no `presetId`): take refused 409 `code:"unsorted"` "Move it into a style first." → `sort`.
- `part` (download a piece): only `taken | confirming` (was `ready | confirming`). `previewOf`: `ready | taken |
  confirming`.
- `confirm`: from `taken` (was `ready`); from `ready` it is 409 `code:"take-first"` "Pick the page it's for first."
  (an old cached page meets this once and reloads).
- `unconfirm`: `confirming` (within 2 min) → `taken` (was → `ready`).
- `putback` (admin): `taken` → `ready`; clears `taken`, pushes it onto `putBacks`, sets `back` on the take row.
  Refused when a bot already saw it posted (`exact` on any platform): 409 `code:"posted"` "Kevin saw it posted on
  TikTok: it can't go back in the bank." From `confirming`: 409 "Undo "Saved" first." From finishing/used: 409
  "It has already left HQ."
- `finishDue` unchanged (from `confirming`); `taken` carries into `postused/`.

### 6.2 Posted status (per take row, worked out when shown, never stored)

`platforms` = the page's platforms with a handle, read from the page NOW (`tiktok` if `page.tiktok`, `instagram`
if `page.instagram`).

Per platform (sightings of that page + platform):
- `posted` (green ✓): an `exact` row with `edit` = this edit → `{url, at, bot}`;
- else `day` (light green): a `day` row whose `day` is the take's São Paulo day or one of the next 2 days;
- else `missing` (red): `now - takenAt >= 48 h` (`RED_MS = 48 * 3600000`);
- else `waiting` (amber).

Overall `state`: no platforms → `nohandle` (grey, "No handle to check"); any `posted` → `posted` (green);
else any `day` → `day` (light green); else any `missing` → `missing` (red); else `downloaded` (amber).
Words: `downloaded` "Downloaded", `posted` "Posted", `day` "Page posted that day, video not matched", `missing`
"Nothing seen 48 h after it was taken", `nohandle` "No handle to check".
Per platform words: "Posted on TikTok", "TikTok: the page posted that day, video not matched", "TikTok: not seen
yet", "TikTok: nothing seen after 48 h". `canPutBack` = post state is `taken` and no `posted` platform.

### 6.3 Low stock (per preset, worked out when shown)

`ready` = post records in state `ready` with that `presetId`. A preset that is not retired with `threshold > 0` and
`ready < threshold` is low: `{presetId, name, ready, threshold, text: "<name> is running low: <ready> ready"}`
("1 ready" / "0 ready" spelled the same way). Uploads on their way are not counted.

## 7. Routes (`netlify/functions/edits.mjs`)

Luke's routes: the /hq login cookie; POSTs need our own Origin (403 otherwise); 401 without login; `?sample=1`
answers GETs with made-up data and POSTs with `{ok:false, sample:true, error}` (nothing saved). The worker key gets
401 on every route below (they are after the login check). None needs Drive except where today's route already
does.

| Route | Who | Body / query | Answer |
|---|---|---|---|
| `GET overview` (changed) | login | | today's answer + `families`, `presets` (all, retired flagged, each with `ready` count and `low`), `low: [...]` |
| `GET setup` (new) | login | | `{families, presets, pages, posters, defaultThreshold}` |
| `POST presets` (new) | admin | `{id?, family, name, fields, threshold?}` | `{ok, preset}`; 400 sentence on a bad field; 404 unknown id |
| `POST presets/retire` (new) | admin | `{id, retired: true\|false}` | `{ok, preset}`; un-retire refused if the name clashes |
| `POST pages` (new) | admin | `{id?, family, name, tiktok, instagram, runBy}` | `{ok, page}` |
| `POST pages/retire` (new) | admin | `{id, retired}` | `{ok, page}` |
| `POST jobs` (changed) | login | `{preset, song, n, lang, model}` (+ anything; preset fields win) | `{ok, job}`; job has `presetId` |
| `GET review` (changed) | login | | items gain `presetId` (or `""`) and `presetName` ("Unsorted" when none) |
| `GET jobs` | login | | unchanged shape (jobs now carry `presetId`) |
| `GET posts` (changed) | login | | see 7.1 |
| `POST posts/take` (new) | login | `{name, page, by}` | `{ok, id, taken, post}`; 409 taken/unsorted/retired page; 400 wrong family/by |
| `POST posts/putback` (new) | admin | `{name}` | `{ok, id}`; 409 posted/confirming/gone |
| `POST posts/sort` (new) | admin | `{name, preset}` | `{ok, id, presetId}`; only `ready`; preset not retired |
| `POST posts/confirm` (changed) | login | `{name}` | as today, but from `taken` only |
| `POST posts/unconfirm` (changed) | login | `{name}` | as today, back to `taken` |
| `GET posts/<name>/part/<i>` (changed) | login | | bytes; 404 unless `taken`/`confirming` |
| `GET tracking` (new) | admin | `?days=1..60` (default 30) | see 7.2 |

`POST jobs` rules: `preset` missing → 400 "Pick which style you're filling first. (Reload HQ if you don't see the
choice.)"; unknown → 400 "That style isn't on HQ any more. Pick another."; retired → 400 "<name> is retired: pick
another style."; then body = `{...body, ...preset.fields, song: body.song}` (+ `seconds:31, tone: mood, footage`
derived as `makeBody` does) → `E.validateJob(body, songs, {workerStyles})` unchanged → `job.presetId = preset.id` →
`createJob`. The song must fit the preset's mood (today's sentence from `moodRefusal`).

### 7.1 `GET /api/edits/posts` answer (fields added; old fields unchanged)

```js
{
  items: [ postView + { presetId: "p…" | null, presetName: "Movie edits 1" | "Unsorted", family: "movie" | "" } ], // state ready
  banks: [ { id: "p…" | "unsorted", name, family, familyLabel, ready, threshold, low, retired } ], // presets with ready > 0 or not retired; unsorted only when > 0
  taken: [ postView + { presetId, presetName, page, pageName, by, takenAt, state: "taken" } ],      // waiting for "Saved? Yes"
  saving, coming, chunk, confirmMinutes, now,                                                       // unchanged
  low: [ { presetId, name, ready, threshold, text } ],
  pages: [ { id, family, name, tiktok, instagram, runBy } ],                                        // not retired
  posters: ["Luke", "Lilian"],
}
```

### 7.2 `GET /api/edits/tracking` answer

```js
{ now, today: "YYYY-MM-DD", days: 30,
  pages: [ { id, name, family, tiktok, instagram, runBy, retired,
             checks: { tiktok: { day, match, bot, at } | null, instagram: … | null },  // the latest day/none/exact row per platform
             items: [ { edit, title, line, film, presetId, presetName, by, at, overdueAt,
                        postState: "taken" | "confirming" | "finishing" | "used" | "gone",
                        state, words, platforms: { tiktok?: { state, words, url, at, bot }, instagram?: {…} },
                        canPutBack } ] } ],                                              // newest take first
  counts: { downloaded, posted, day, missing, nohandle } }
```
Pages with no takes in the window still appear (empty `items`) unless retired.

## 8. Connector tools (`netlify/lib/staff-tools.mjs`)

`ctx` gains `edits: () => <the edits store>` (`netlify/functions/staff.mjs` `stores()` opens `edits`, strong). Both
tools are listed for Kevin and Steve (`TOOL_USERS`), Nova sees all. `runTool` refuses anyone else with a plain
sentence. Version 1.25.0 → **1.26.0**; tool count 44 → **46**. Neither tool changes `luke_briefing`, `my_day`
or Needs you. New instruction line for `"Kevin Steve Nova"`:

> Kevin (TikTok) and Steve (Instagram), once a day after your numbers: call posting_check, open each page it lists on
> your platform (its public profile; never log in as the page), and for each edit it lists say what you saw with
> post_seen: match exact (with edit and the post's url) when you are sure it is that video; match day when the page
> posted that day but you can't tell which video; match none when it posted nothing that day. One call per edit you
> matched, else one per page. Never post, like, follow, comment or message. Nova may check either platform.

### 8.1 `posting_check`

```js
{ name: "posting_check", title: "Which fan-page edits to check today", idempotent: true, readOnly: true,
  inputSchema: { bot (required), platform: enum ["tiktok", "instagram"] (optional) } }
```
Description (for literal bots): "KEVIN (TikTok) and STEVE (Instagram); Nova may do either. Once a day: the fan pages
that have a handle on your platform, and for each page the edits a person took for it in the last 7 days that are
not confirmed on your platform yet. Open the page's public profile (profile link given), compare its posts since
the edit was taken with the edit's song, film and line, then record what you saw with post_seen. platform: Kevin is
always tiktok and Steve always instagram (leave it out); Nova gives it, or leaves it out for both. It changes
nothing. Never post, like, follow, comment, message or log in as the page."

Platform: Kevin → `tiktok` (instagram given → refused "Kevin checks TikTok only. Instagram is Steve's. Nothing was
read."); Steve → `instagram` (mirror sentence); Nova → given, or both; anyone else → "Only Kevin (TikTok) and Steve
(Instagram) check whether edits were posted; Nova may check either. <Bot> can't use this."

Answer:
```js
{ today: "2026-12-05", platforms: ["tiktok"],
  pages: [ { page: "pg…", name: "Sample Fan Page", platform: "tiktok", handle: "@example_page",
             profile: "https://www.tiktok.com/@example_page",      // instagram: "https://www.instagram.com/example_page/"
             run_by: "Luke", checked_today: false, last_checked: { day, match, bot } | null,
             edits: [ { edit: "touchme__movie-dialogue__s901", taken: "Fri 4 Dec 14:20", taken_at: ISO, hours_since: 21,
                        song: "Touch Me", film: "The Notebook (2004)", line: "The Notebook (2004) · Heartbreak",
                        on_screen_text: "<decision caption, may be empty>", style: "Movie edits 1",
                        status: "not seen yet" | "page posted that day, video not matched", overdue: false } ] } ],
  nothing_to_check: ["Second Sample Page"],                      // pages with a handle but no open edits
  how: "For each page: open profile. An edit you can match: post_seen match exact with page, edit and url. Posted that day but you can't tell which: post_seen match day. Nothing posted that day: post_seen match none.",
  note: "No page has a TikTok handle on HQ yet." }               // only when pages and nothing_to_check are both empty
```
Edits listed: take rows (not put back) for that page, `at` within 7 days, no `exact` sighting for this platform
(a `day` match is still listed, status says so). Newest take first, at most 30 per page.

### 8.2 `post_seen`

```js
{ name: "post_seen", title: "Record whether a fan page posted an edit", idempotent: true,
  inputSchema: { bot (required), page (required: the page id from posting_check; its name or handle also works),
                 platform: enum ["tiktok","instagram"] (required), match: enum ["exact","day","none"] (required),
                 edit (exact only), url (https, optional), day (YYYY-MM-DD, optional, default today São Paulo), note (optional, 200) } }
```
Refusals (tool results with `isError`, nothing saved, each ends "Nothing was saved."):
- not Kevin/Steve/Nova → the `posting_check` sentence; Kevin + instagram / Steve + tiktok → the platform sentence;
- page unknown or retired → "No page called "X" on HQ. Call posting_check for the pages and their ids.";
- page without that handle → "Sample Fan Page has no Instagram handle on HQ, so there is nothing to check there.";
- exact without edit → "match exact needs edit: the edit id posting_check listed that you matched.";
- edit with day/none → "Leave edit out for match day or none (they are about the page, not one video).";
- edit not a live take row for this page in the last 14 days → "That edit wasn't taken for Sample Fan Page. Use an
  edit id posting_check listed under this page.";
- url not https, or not on the platform's site (`tiktok.com` / `instagram.com`, any subdomain) → "url must be the
  post's https link on tiktok.com.";
- url with none → "match none means nothing was posted, so leave url out.";
- day not YYYY-MM-DD, in the future, or more than 7 days ago → "day is the day you looked at, YYYY-MM-DD, within the
  last 7 days.";
- `secretIn(note)` → the usual secrets refusal.

Answer: `{ saved: true, page, name, platform, match, day, edit?, url?, status: "<the edit's new per-platform
words>" | "<n> open edits on this page now read: page posted that day, video not matched", kept?: "day",
shown_on: "badscandal.com/hq, Social Farm › Edits › Posted", note: "HQ only records what you saw. Never post,
like, follow, comment or message." }`.

## 9. Low stock notification

- `B.lowStock(editsStore, now)` → `[{id: "low:<presetId>", text}]` (reads `banks/presets.json` + the post records).
- Social Farm Home: `netlify/functions/staff.mjs`, `GET workspace?ws=farm`, appends these to `view.needs` (never
  throws: a failed read adds nothing). `?sample=1` appends one made-up low line. Drawn by the existing `#wsNeeds`
  list. Not on BADSCANDAL's Needs you, not in push, not in `needs_you` / `luke_briefing`.
- Edits screen: an amber line on top of every Edits tab: "Movie edits 2 is running low: 2 ready · Make more" (button
  opens Make with that style picked). Also an amber "low" mark on the bank chip and the Make style card.

## 10. Sample (`?sample=1`, all made up)

`netlify/lib/edits-sample.mjs` gains `samplePresets()`, `samplePages()`, `sampleTracking(now)`, `sampleSetup()`, and
`samplePosts`, `sampleOverview`, `sampleJobs`, `sampleReview` gain the new fields:
- Presets: "Movie edits 1" (dialogue · heartbreak · romance · Dialogue look · couple, threshold 5, 7 ready), "Movie
  edits 2" (dialogue · sensual · romance · Full screen look, threshold 5, 2 ready → low), "Movie edits 3" retired.
- Pages: "Sample Fan Page" (@example_page on TikTok and Instagram, run by Luke), "Second Sample Page"
  (@example_page_two on TikTok only, run by Lilian), "Old Sample Page" retired.
- Posts: items in both banks, one Unsorted, one `taken` waiting for "Saved? Yes", `coming: 1`.
- Tracking: one of each state — downloaded (amber, 5 h), posted on TikTok with a link
  (`https://www.tiktok.com/@example_page/video/0000000000000000001`) + Instagram waiting, posted on both, page posted
  that day (light green), red (60 h, nothing seen), a no-handle page item; checks lines for both platforms.
- Review: items carry `[Movie edits 1]`, `[Movie edits 2]` and one `[Unsorted]`. Jobs carry `presetId`.
- Farm workspace sample: one low line.

## 11. Page layout (js/hq-edits.js, words)

Edits tabs become: **Review · Ready to post · Posted · Make · Jobs · Set up** (horizontal scroll on phones; the
Ready count badge stays; Posted gets a red count when any item is `missing`). On top of every tab: the low-stock
amber line(s).

Phone sketch, Ready to post:
```
┌──────────────────────────────────────┐
│ ⚠ Movie edits 2 is running low: 2 ready  [Make more] │
│ [Movie edits 1 · 7] [Movie edits 2 · 2 ⚠] [Unsorted · 1] →│  bank chips (44 px)
│ Who is posting:  (Luke) (Lilian)      │  remembered: bs_hq_poster
│ ┌──────────────┐                       │
│ │   preview    │ Touch Me · The Notebook (2004) · Heartbreak
│ └──────────────┘ VID_20261205_101500.mp4 · 26 MB          │
│ For: [Sample Fan Page ▾]  (auto when only one page)       │
│ [ Take it and download ]                                  │
│ ── Taken, not saved yet ──                                │
│ Lilian · Second Sample Page · 2 h ago  [Download again] [Put back] │
└──────────────────────────────────────┘
```
- Take → `POST posts/take` → the existing download (pieces) → Save to phone → "Saved to your phone? Yes / Not yet" →
  2 min Undo → gone. A failed download keeps the card under "Taken, not saved yet" with Download again / Put it back.
  409 taken: the card leaves with "Lilian just took this one for Second Sample Page."
- Unsorted card: "Move to a style: [select]" (`POST posts/sort`), no Take button.
- No page in the bank's family: "Add a page for Movie edits first" → Set up.

Posted (admin):
```
Sample Fan Page · TikTok @example_page · Instagram @example_page · run by Luke
Kevin checked TikTok today 10:12 · Steve checked Instagram yesterday
┌ Touch Me · The Notebook (2004) · [Movie edits 1]     ● Posted       (green)
│ Taken by Lilian · Fri 4 Dec 14:20
│ TikTok ✓ Posted (link ↗)   Instagram · not seen yet
├ Me Dá Seu Body · …                                   ● Nothing seen 48 h after it was taken (red)
│ [Put back]   (only when canPutBack)
```
Make: a new first section "Which style are you filling?" (style cards: name, summary line, "7 ready", amber "low");
picking one fills and folds Mood / Genre / Edit style / options as answered and locked ("Set in the style. Change it
in Set up."); then Song (only songs that fit the style's mood), How many, Made by, Language, Make bar. No style yet →
"Make a style first" → Set up. "Same as last" (`hq.make.last`) remembers the preset too.

Set up: "Styles" grouped by family (card: name, summary, "Low under 5", ready count, Edit, Retire; "+ New style"
form = family, name, the Make pickers for mood/genre/edit style/look/caption/couple, threshold stepper; retired
folded with "Bring back"). "Pages" (card: name, family, TikTok @, Instagram @, run by, Edit, Retire; "+ New page").
Inputs 16 px on phones, 44 px targets, nothing under 13 px, no reduced-motion rule.

Review card: the line starts with `[Movie edits 1]` (or `[Unsorted]`). Jobs card: `[Movie edits 1]` before its line.

## 12. Tests to write (node:test, both Node 24 and 22)

Server — `tests/banks.test.mjs` (lib, memory store) and `tests/edits-banks.test.mjs` (routes via `handleEdits`):
- presets: create/rename/edit/retire/bring back; name clash; family fixed; unknown field refused; caption only for
  lyric; edit style outside family refused; threshold bounds; ids.
- pages: create/edit/retire; handle rules (@ stripped, bad chars); same handle on two live pages refused; no handle ok.
- jobs: no preset → 400; unknown/retired → 400; preset fields win over body; song must fit mood; job has `presetId`
  and every key `validateJob` gives; **worker contract**: poll and `GET status` return the job with `presetId` and
  all old keys equal; `decisionRows` rows have no `presetId`.
- decide stamps `presetId` on the decision (from recipe.job and from edit/.job); begin stamps it on the post.
- review items carry presetName / Unsorted.
- posts: take (one winner of two, family check, retired page, unsorted refused, poster list), part only while
  taken/confirming, confirm from ready refused (`take-first`), unconfirm → taken, putback (taken only; refused when
  an exact sighting exists), sort, legacy record resolved once and written back, banks/low counts, take rows written.
- tracking: every state incl. the 48 h edge (47:59 amber, 48:00 red), day window (take day + 2), put-back rows
  hidden, nohandle, platform from the page now.
- low stock: threshold 0, retired preset, exact edge (ready == threshold is not low).
- farm workspace GET includes the low line; a broken edits store adds nothing; sample has one.
- sample: every new GET answers, every new POST saves nothing.
- auth: every new route 401 without login, 403 foreign Origin, worker key 401.

Connector — `tests/mcp-posting.test.mjs`: tool count 46 (update every count assert in `tests/mcp.test.mjs` with a
dated comment), version 1.26.0 (update the five version asserts), Kevin/Steve tool lists contain both, Ledger's
doesn't; every refusal sentence above; posting_check lists only the bot's platform, 7-day window, hides exact,
keeps day; post_seen exact/day/none keeping rules; luke_briefing output unchanged (existing tests keep passing).

Page — `tests/edits-banks-page.test.mjs` (vm, like `tests/edits-make.test.mjs`, rules exposed on `window.HQEdits`):
bank chips + counts + low mark, take flow body `{name, page, by}`, page auto-pick when one, page list filtered by
family, poster remembered, Make with a preset sends `{preset, song, n, lang, model}` and locks the preset's
sections, review `[Style]` prefix, tracking colours/words per state, Put back only when `canPutBack`, Set up form
bodies; script content hash recomputed (`tests/hq-boot.test.mjs` passes; cache name stays `bs-hq-v21`: no file
added). Old Ready-to-post page tests that assumed Download straight from ready: update with a dated comment.
