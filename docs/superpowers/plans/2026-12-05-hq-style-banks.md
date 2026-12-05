# Plan: HQ style banks, fan pages and "was it posted?" (stage C)

Spec: `docs/superpowers/specs/2026-12-05-hq-style-banks-design.md` (the contract: shapes, keys, routes, tools,
states). Branch `hq-banks`, worktree `/Users/lukepower/Desktop/Claude Works/BADSCANDAL/Badscandal-Site/.claude/worktrees/hq-banks`.
Two builders, one after the other: **SERVER** first (lib + functions + connector + tests), then **PAGE**
(js/hq-edits.js + hq.html CSS + sample checks + page tests + docs). The page builder starts from the server
builder's last commit.

House rules for both (from docs/WORKING-WITH-LUKE.md): work only in this worktree; never push to main, merge or
deploy; no npm dependencies; no real handles, emails, keys or money in code/tests/docs (pages are "Sample Fan
Page" / "@example_page"); never call the live site or the live /mcp; `luke_briefing` output unchanged; stage files
BY NAME; tests first; after each task run BOTH `npm test` and `npx -y node@22 --test tests/*.test.mjs`; an old
test that fails is either intended new behaviour (update it, with a comment `/* 5 Dec 2026 (style banks): … */`)
or a break (fix the code); never loosen a test. Ignore CLAUDE.local.md.

---

## PART 1: SERVER

### S1. `netlify/lib/banks.mjs` (new): families, presets, pages (tests first)

Test file `tests/banks.test.mjs` (memory store from `netlify/lib/staff-sample.mjs` `memoryDesk()`).

1. Write tests for: `FAMILIES`, `PRESET_FIELDS`, `DEFAULT_THRESHOLD = 5`, `POSTERS = ["Luke", "Lilian"]`,
   `RED_MS`, `isAdmin()` (true under C); `savePreset(store, now, body)` create + update (id regex, unique name among
   live presets, family fixed, `cleanFields` rules and sentences, unknown field refused by name, caption only when
   the edit style takes captions, edit style must be in the family, threshold 0-100 integer); `retirePreset`
   (retire, bring back, name clash on bring-back); `savePage` / `retirePage` (handle rules, `@` stripped, duplicate
   live handle per platform refused, both handles optional, runBy cleaned 40); `readPresets`, `readPages`.
2. Implement. Use `mutate` from `./staff.mjs`, `cleanLine` from `./edits.mjs`, and the constants `MOODS`,
   `E.GENRES`, `E.EDIT_STYLES`, `E.CAPTIONS`. Copy `newJob`'s sentences for the same failures (do not change
   `newJob`). Keys: `banks/presets.json`, `banks/pages.json` (arrays). Throw `EditsError` (status 400, 404 for an
   unknown id).
3. Commit: `git add netlify/lib/banks.mjs tests/banks.test.mjs`.

### S2. Make with a style; job, decision and post carry `presetId`

Tests in `tests/edits-banks.test.mjs` (route tests through `handleEdits`, fake Drive + memory store, like
`tests/edits-make.test.mjs`).

1. Tests: `POST jobs` without `preset` → 400 sentence; unknown / retired → 400; preset fields override the body;
   song must fit the preset's mood; the stored job = what `validateJob` returns + `presetId`; **worker contract**:
   `POST poll` (claim and resume), `GET status?job=` and `POST status`'s answer hand the worker the job WITHOUT
   `presetId`, every other key identical to a job made the old way (spec §5.4 `E.forWorker`); Luke's `GET jobs`
   keeps `presetId`; `GET decisions` rows have no `presetId`. `decide` stamps `presetId` (job from recipe.job, and from
   `edit/<name>.json`.job); `begin` stamps it on `post/<name>.json` (from the decision, falling back to
   `jobs/<job>.json`). `GET review` items carry `presetId`/`presetName` ("Unsorted" when none).
2. Implement in `netlify/functions/edits.mjs` (`POST jobs`: load preset via `B.readPresets`, build the body as
   spec §7, then `E.validateJob` unchanged, `job.presetId = preset.id`, `createJob`; `GET status` answers
   `{job: E.forWorker(job)}`), `netlify/lib/edits.mjs` (`forWorker`; `poll()` returns `job: E.forWorker(job)`;
   `workerUpdate()` returns `job: jobView(forWorker(job))`; `reviewList` keeps `it.job` = recipe.job || told.job;
   `decide` reads `jobs/<job>.json` and adds `presetId` to the `rec` object BEFORE the `onlyIfNew` claim (so both
   writes of the decision carry it), not to the log row; a failed job read gives `""`; `decisionRows` untouched), `netlify/lib/posts.mjs` (`begin` adds
   `presetId`). Route `review` attaches names with `B.labelItems(store, items)` (reads presets + the jobs, deduped,
   in parallel).
3. Old route tests that POST jobs without a preset (`tests/edits.test.mjs`, `tests/edits-mac.test.mjs`,
   `tests/edits-make.test.mjs`): intended new behaviour. Where the test is about job creation, create a preset
   first (a helper in each file); where it is about an old-body validation rule (tone, footage, movie-card,
   vibe-wall, Song only through the old page), assert the same rule on `E.validateJob` directly (still pure and
   unchanged) and add one route assertion that the old body without a preset is now 400. Dated comment on each.
4. Commit by name (the three lib/function files + the touched test files).

### S3. Posts: take, put back, sort, banks, low stock

1. Tests (`tests/edits-banks.test.mjs`, lib cases in `tests/banks.test.mjs`): `take` (only from ready; one winner
   of two concurrent takes (both through `mutate()` on `post/<name>.json`; run them with `Promise.all` on the memory
   store), the loser 409 `taken` with who/page; page must exist, be live and in the preset's family; `by` in
   POSTERS; unsorted 409 `unsorted`; a presetId whose preset is gone = unsorted; retired preset still takeable; the
   take row upserted by (edit, at) into `banks/taken/<YYYY-MM>.json` with the snapshot fields incl. `scene` and
   `seconds`; a row write that throws `busy` rolls the take back to ready and answers 503, and a rollback never
   touches a record someone else moved meanwhile); `part` 404 on ready, 200 on taken/confirming; `confirm` from
   ready → 409 `take-first`, from taken → confirming (no download needed); `unconfirm` → taken, and a legacy
   confirming record without `taken` → ready; `putback` (taken → ready, `putBacks`, row `back`; 409 `posted` when an
   exact sighting for this page after the take exists, allowed when the only exact is from an earlier take; 409 on
   confirming / used); `sort` (ready only, live preset); `finishDue` keeps `taken` in `postused/`; legacy record
   without `presetId` resolved once and written back by a `mutate()` that sets only `presetId` (a take racing it keeps
   `taken`);
   `GET posts` new fields (`items[].presetId/presetName/family`, `banks`, `taken`, `low`, `pages`, `posters`);
   `B.lowStock` (threshold 0, retired, ready == threshold not low, words "2 ready").
2. Implement in `netlify/lib/posts.mjs` (state `taken`; `take`, `putback`, `sort`; `part`/`previewOf`/`confirm`/
   `unconfirm` changes; `listPosts` grows the fields) and `netlify/lib/banks.mjs` (`takeRow`, `lowStock`,
   `banksView`). Routes in `netlify/functions/edits.mjs`: `POST posts/take|putback|sort`, `GET setup`, `POST
   presets`, `presets/retire`, `pages`, `pages/retire`; `GET overview` adds `families`, `presets` (with `ready`,
   `low`), `low`. All after the login check (Origin on POSTs) and BEFORE the `if (!ready) return 503` line (next to
   `posts/confirm`): none of them needs Drive (test: each answers without `EDITS_DRIVE_FOLDER_ID`). The take passes
   `TITLES` for the row's `title`. Update the header comment of the function file.
3. Old tests in `tests/edits-posts.test.mjs` that download from `ready` or confirm from `ready`: intended new
   behaviour (take first). Update with dated comments; keep every other assertion.
4. Commit by name.

### S4. Sightings and the posted status

1. Tests: `B.recordSeen(store, now, {...})` keeping rules (exact one per edit+page+platform, replaced; day/none one
   per page+platform+day; none never replaces day → `kept: "day"`); `B.trackView(row, page, seen, now)` for every
   state incl. 47:59 amber / 48:00 red, the day window (take day … +2, `day` = the day the post went up), worst
   platform wins (posted + missing = red, posted + waiting = amber, all posted = green), an exact with another page
   or recorded before the take not counted, `checked` per platform, platforms from the page now, nohandle,
   put-back rows hidden; `GET tracking?days=` (default 30, 1-60; reads every month the window touches, up to 3)
   answer shape, `checks` per platform, counts.
2. Implement in `netlify/lib/banks.mjs` (`banks/seen/<YYYY-MM>.json`, `trackView`, `trackingView`) + route
   `GET tracking`.
3. Commit by name.

### S5. Connector: `posting_check` and `post_seen`

Test file `tests/mcp-posting.test.mjs` (handler or `callTool` with fake blobs; seed made-up pages/takes in the
`edits` fake store).

1. Tests: both tools in Kevin's and Steve's `toolsFor` lists, not in Ledger's/Atlas's; Nova sees them; refusal
   sentences exactly as spec §8 (wrong bot, wrong platform for Kevin/Steve, unknown page, no handle, exact without
   edit, edit with day/none, edit not taken for that page, bad url host, url with none, bad day, secret in note);
   `posting_check` lists only that platform's pages, 7-day window, hides exact, keeps day with its status,
   `days_to_check` (take day of the oldest listed edit .. today, minus days with a day/none row), `scene`,
   `length_seconds`, `on_screen_text`, `nothing_to_check`, the `note` when nothing at all; `post_seen` answers and
   storage (day = the day the post went up); `SERVER.version` 1.26.0; `tests/bots-batch5.test.mjs` (Kevin's list
   under 75,000 bytes, about 62,900 now) still passes unchanged: keep the descriptions tight, never raise the budget.
2. Update count asserts in `tests/mcp.test.mjs` (44 → 46, lines with `list.length`, `tools.length`) and the five
   `1.25.0` version asserts (`tests/mcp.test.mjs`, `tests/hq-home-needs.test.mjs`, `tests/hq-songs-released.test.mjs`,
   `tests/hq-upcoming-polish.test.mjs`, `tests/night-test-18nov.test.mjs`; and the comment in
   `tests/profile-public-link.test.mjs` if it asserts) with dated comments.
3. Implement: `netlify/functions/staff.mjs` `stores()` opens `edits` (strong; getStore in production,
   getDeployStore elsewhere, exactly like `netlify/functions/edits.mjs`) and the mcp `ctx` gets `edits: () =>
   st.edits` (a `ctx` without `edits`, as older tests build it, makes both tools answer a plain isError sentence,
   never throw); `netlify/lib/staff-tools.mjs`: two `TOOLS` entries (descriptions from spec §8, written for literal
   bots), `TOOL_USERS.posting_check = TOOL_USERS.post_seen = ["Kevin", "Steve"]`, the `runTool` cases calling
   `B.postingCheck(edits, now, {by, platform})` / `B.recordSeen(edits, now, {...})`, the instruction line for
   `"Kevin Steve Nova"`; `netlify/lib/mcp.mjs` version `1.26.0` with a dated note in its comment. Do NOT touch
   `luke_briefing`, `my_day` or Needs you.
4. Commit by name.

### S6. Low stock on Social Farm's Home; sample data

1. Tests: `GET /api/staff/workspace?ws=farm` includes `{id: "low:<presetId>", text}` in `needs` when a preset is
   low; a throwing edits store adds nothing and the answer is still 200; `?sample=1` farm needs has one low line;
   BADSCANDAL's `needs_you` / `waitingOnLuke` unchanged. Sample: every new GET (`setup`, `tracking`, `posts`,
   `overview`, `review`, `jobs`) answers with the made-up data of spec §10 (all tracking states present, one
   unsorted, one taken, one low preset, one retired preset and page, one no-handle item), and every new POST with
   `?sample=1` answers `{ok:false, sample:true}` and writes nothing. No real handle anywhere (assert the sample
   handles all start with `example_`).
2. Implement: `netlify/functions/staff.mjs` workspace GET (append `B.lowStock`, wrapped in try/catch; sample:
   `Sample.sampleLow()`), `netlify/lib/edits-sample.mjs` (`samplePresets`, `samplePages`, `sampleSetup`,
   `sampleTracking`, `sampleLow`, and the new fields on `samplePosts`, `sampleOverview`, `sampleJobs`,
   `sampleReview`), sample branches in `netlify/functions/edits.mjs`.
3. Run both test suites. Commit by name. SERVER done: hand over to PAGE with the commit id.

---

## PART 2: PAGE (after SERVER's last commit)

All in `js/hq-edits.js` (no new script file, so the offline cache name stays `bs-hq-v21`) and the Edits CSS in
`hq.html`. Expose pure rules on `window.HQEdits` for vm tests. Rules: /hq has no reduced-motion rule; nothing under
13 px; 44 px tap targets; inputs 16 px on phones; colours allowed on /hq (amber, green, light green, red, grey for
the tracking states, using the CSS variables HQ already has where they exist).

### P1. Tabs, low-stock line, Set up

1. Test file `tests/edits-banks-page.test.mjs` (vm harness copied from `tests/edits-make.test.mjs`): tabs are
   Review · Ready to post · Posted · Make · Jobs · Set up; the low line(s) on every tab with "Make more"; Set up
   bodies (`POST presets` with `{family, name, fields, threshold}`, `presets/retire`, `pages`, `pages/retire`);
   Set up's style form offers only the edit styles of the family and only the options that edit style shows
   (re-use Make's pickers/model functions).
2. Implement (`SUBS`, `topHtml`, `setupHtml`, handlers; `GET setup` loaded on the Set up tab; the boot regex that
   reads the remembered tab, `/^(review|ready|make|jobs)$/` on `SUB_KEY`, gains `posted|setup`).
3. Commit by name.

### P2. Make: "Which style are you filling?"

1. Tests: style cards (name, summary, ready count, low mark, retired not offered); picking a style fills mood/genre/
   edit style/look/caption/couple and shows them answered + locked; songs filtered by the style's mood; the body
   sent is `{preset, song, n, lang, model}`; no presets → "Make a style first" linking to Set up; "Same as last"
   keeps the preset; existing `tests/edits-make.test.mjs` page cases updated with dated comments where Make now
   starts from a style.
2. Implement in `makeModel` / `makeHtml` / `makeBody` / `fromLast`.
3. Commit by name.

### P3. Review and Jobs labels

1. Tests: a review card's line starts `[Movie edits 1]` / `[Unsorted]`; a job card shows `[name]` from
   `overview.presets` by `presetId` (nothing for an old job).
2. Implement; commit.

### P4. Ready to post as banks + take flow

1. Tests: bank chips with counts and low mark (Unsorted only when > 0, retired banks only when they still hold
   edits); "Who is posting" remembered in `localStorage` `bs_hq_poster` (never in sample mode); the page select lists
   only live pages of the bank's family and auto-picks when one; Take posts `{name, page, by}` then starts the
   existing download on the `post` the take answered (kept in page state; `postItem` looks in `items` and `taken`);
   in sample the take's `{ok:false, sample:true}` starts no download; 409 `taken` removes the card with the server's
   sentence; 503 keeps the card with the sentence; "Taken, not saved yet" list with "Saved to your phone? Yes"
   (`POST posts/confirm`, no download needed), Download again, Put it back (`POST posts/putback`); Unsorted card has
   "Move to a style" (`POST posts/sort`) and no Take; no page in the family → "Add a page for <family> first";
   "Saved? Yes" + 2 min Undo unchanged (undo returns the card to "Taken"). Update old Ready-to-post page tests that
   tapped Download straight away (dated).
2. Implement (`readyHtml`, `postCard`, `postActs`, `postItem`, `download`, handlers).
3. Commit by name.

### P5. Posted (tracking) tab

1. Tests: one section per page (name, handles, run by, last check per platform); each item's colour class and
   words per state (downloaded amber, posted green with the link opening in a new tab only when https, day light
   green, missing red, nohandle grey); per-platform chips (a green ✓ chip inside an amber or red item; "nobody has
   checked since it was taken" when `checked` is false); Put back only when `canPutBack`; the Posted tab's red
   count = `counts.missing`.
2. Implement (`trackingHtml`, `GET tracking` on the tab).
3. Commit by name.

### P6. Hash, sample check, docs

1. Recompute the script content hash (it covers every HQ script): run
   `node -e 'const c=require("crypto"),f=require("fs");const L=["js/hq-lib.js","js/hq-motion.js","js/hq-numbers.js","js/hq-chart.js","js/hq-growth.js","js/hq-look.js","js/hq.js","js/hq-staff.js","js/hq-phone.js","js/hq-shell.js","js/hq-workspaces.js","js/hq-edits.js","js/hq-app.js","js/hq-cmd.js","js/hq-pages.js"].sort();const h=c.createHash("sha256");for(const x of L){h.update(x);h.update("\0");h.update(f.readFileSync(x));h.update("\0");}console.log(h.digest("hex").slice(0,12))'`
   in the worktree and replace the old `?v=` value everywhere in `hq.html` and `var V = "…"` in `hq-sw.js` (the same
   way earlier PRs did: "Script content hash recomputed"). `CACHE` stays `bs-hq-v21` (no file added or removed).
   `tests/hq-boot.test.mjs` must pass.
2. Look at `?sample=1` locally (`python3 -m http.server` cannot run functions; use the vm tests + a quick read of
   the sample answers) and check at 390 px that nothing scrolls sideways and every state is visible.
3. Docs on the branch: one line under "In flight" in `docs/HANDOFF.md` ("HQ Edits: style banks, fan pages and was it
   posted (branch `hq-banks`, NOT merged, 5 Dec 2026; Luke: "yes they can log the was it posted, start with c"). …
   Connector 1.26.0, 46 tools: bots reconnect. Outside this repo: the bots' guide (badscandal-hq
   `staff-desk/GUIDE.md`) and Nova's brief get Kevin's and Steve's daily check. Luke to confirm: the low-stock line
   sits on Social Farm's Home, not BADSCANDAL's. Waits on Luke: deploy."), and a dated "Style banks (5 Dec 2026)"
   paragraph in CLAUDE.md's "Social Farm › Edits" section (families/presets/pages, keys, routes, states, tools,
   the 48 h rule, low stock, sample).
4. Both test runs green. Commit by name: `js/hq-edits.js hq.html hq-sw.js docs/HANDOFF.md CLAUDE.md` + test files.

---

## Done means

- Every test passes on `npm test` and `npx -y node@22 --test tests/*.test.mjs`.
- The Mac mini's poll/status/decisions/upload answers are unchanged: `presetId` is on the stored job only and never
  in a worker answer (tested).
- `luke_briefing` unchanged; BADSCANDAL Needs you unchanged.
- No real handle, email, key or amount anywhere in the diff.
- Nothing pushed (the orchestrator decides), nothing merged, nothing deployed.
