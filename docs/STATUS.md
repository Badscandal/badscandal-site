# HQ status (update on every deploy)

**2 Jan 2027 · Give owner rights on any login, in review (branch `owner-rights-button`, not merged).** For Luke only, People shows Give / Take owner rights on every turned-on login but his own, whatever its role, password or open link; giving makes a creator an admin in the same write; taking never demotes; a reset still removes the rights. Trade-off (Luke's call): a login with no own password or an open link can be signed into by whoever gets there first, so she should sign in right after. HQ pages are network-first (copy offline only) and People checks for a new version on every open. HQ asset stamp `13c2dc29bda0`. Tests on Node 24 (Node 22 not installed here).

**2 Jan 2027 · Couples & romance and Memes upload categories, farm ready accounts, in review (branch `hq-couples-memes`, not merged).** Two upload-only categories (`couples`, `memes`): no edit style, no Review, no low-stock line unless Post sets one; an upload books the niche's whole group (TikTok, Instagram, phone YouTube). farm-link's `newAccounts` rows may carry `youtube`, `posts` and `ready: true` (ready: categories kept, no warm-up days). A phone holds up to three YouTube channels; the Phones page keeps two per app as the target and shows a third slot only where one is signed in. Needs farm-link's matching `new_accounts` change. HQ asset stamp `20c706fe24e6`. Tests on Node 24 and 22.

**29 Dec 2026 · Calendar Drafts.** Each saved draft has a confirmed, single-video Delete action on phone and desktop. The count updates in Calendar and the same file can be uploaded again. Ready videos, active scheduling and booked posts are protected. The scheduling APIs and farm behaviour are unchanged.

**28 Dec 2026 · HQ on compact touch screens.** Calendar has larger view controls, separate post and task counts, and a shorter path to the selected day. New post respects the screen edges in landscape. Accounts restores the selected row. Ads gives the page selector and visit filters separate space. Checked in responsive Chrome with simulated touch and insets. A local batch of 30 test videos produced 90 distinct bookings over six days with simulated captions. No live bookings or physical phone tests. HQ asset stamp `329856fe6d2d`.

**28 Dec 2026 · Posting and farm fixes (HQ audit) in review, branch `posting-farm-fixes`.** Mark posted for posts older than 2 days; Cancel guarded once a post's time has come, and a post the phone made after a late cancel is recorded; `farm/sync` fails instead of answering with seed accounts; delayed Upload & plan batches book from today, say specific reasons, time out a caption after 6 hours and can be stopped; openings offered from 25 minutes ahead; no auto-reload under Farm work; Retry / Mark posted page fixes; two date-bound tests fixed. HQ asset stamp `aaf9470381e5`. Not merged, not deployed.

**28 Dec 2026 · Warming round 2 in review.** "Likes from day" is removed from account settings and server defaults (old values are ignored). Warm-session activity shows the niche share when the phone reports `niche` and `judged`. HQ asset stamp `c344175d3cde`.

**28 Dec 2026 · Mark posted in review.** Needs-check posts get a "Mark posted" button beside Retry (command `mark_posted`, farm-link branch `mark-posted`). HQ asset stamp `d26a8a23dfc4`.

**28 Dec 2026 · Upload & plan.** New uploads now finish captioning and scheduling after HQ accepts them, even with Calendar closed. In isolated Chrome tests, two videos scheduled six posts across two days at one per day. Two first-person videos scheduled six posts on one day at two per day. Tests with 30 videos at one, two and five per day each produced 90 posts. Tests covered missing acknowledgements, overlapping workers, revoked access, changed accounts and cancellations. No phone behavior, scheduling rules or booking fields changed. HQ asset stamp `ca12aa178233`.

**28 Dec 2026 · Background captions in review.** Calendar shows where each upload is saved while Codex works. A two-video Chrome test with the tab closed restored the batch order, voice choices, date and pace. Both videos had captions and hashtags. The review proposed six posts without booking any. Tested with isolated accounts and storage. HQ asset stamp `4e503f0cbb9e`.

**28 Dec 2026 · HQ interface in review.** Five shared tabs replace the two visible navigation levels. Calendar has a compact toolbar, active filters, saved video previews and a shorter batch review. Home alerts check actual bookings and eligible Ready groups. Phones and Ads show the most useful information first. Browser testing used simulated accounts, captions and schedules. HQ asset stamp `b777bb369d39`.

**28 Dec 2026 · Calendar visibility fix in review.** Uploads now use the same request mode as Calendar’s working availability checks. An interrupted or refused transfer remains distinct from a booking. Week and Month separate posts and tasks. Confirmed bookings open on their actual date, with protection against delayed refreshes. HQ asset stamp `15cb738901a0`.

**28 Dec 2026 · Calendar upload preview.** New post now includes Bulk upload, Drafts and Ready. Review a playable video, edit the Codex caption and hashtags, and choose a pace or date range for the batch. One confirmation books the reviewed openings. Unscheduled videos remain available in Calendar. The pace applies to that batch only. Tested with isolated accounts and storage. HQ asset stamp `b7e3c351e035`.

**28 Dec 2026 (saves and reposts shown):** warm-up summaries keep `reposts`, `savesUnconfirmed` and `repostsUnconfirmed`; Activity reads "1 save · 1 repost · 1 save unconfirmed" (saves say "save attempts" only on unchecked older sessions). Script stamp dcc69a6fb58a.

**28 Dec 2026 (Resume follows; branch follow-resume, not merged):** farm-link can stop an account's follows by itself (a warning on screen, a follow it couldn't confirm) while the Follows switch is on, and only a whole-account Resume cleared it. farm-link now reports the stop per account in sync (`accounts[].followStopped {reason, at}|null`, farm-link branch follow-resume); HQ stores it and shows it as `followStop {reason, at, pending}` in the overview and the account. Settings › Follows gets a "Follows stopped" row with Resume follows, and Home's Needs you gets the same line with the button beside it. `POST farm/follows/resume {account}` queues one `follow_resume` command (never two), which clears only the follow stop (not a pause or the account's health); it shows as waiting until farm-link acks it and reports the stop gone. Tests: tests/farm-follow-resume.test.mjs. Script stamp f0075e4a142f (open PR #326 also changes the stamp: expect a conflict there).

**28 Dec 2026 (likes checked):** Luke: "we need to make sure likes work ... i want it to be working for sure". The phones now check every like on screen (TikTok: the heart turns red on a screenshot; Instagram: Unlike/Liked, the Like button on, or the count up one; YouTube: the Like button on), with one retry that can only like. A warm-up summary's `likes` is then the confirmed ones, with `likesChecked: true` and `likesUnconfirmed`; the sync keeps both keys and Activity reads "3 likes (1 unconfirmed)". Older sessions still read "like attempts". Script stamp 5568579c4a40.

**28 Dec 2026 (suggestion legible):** the Calendar times panel's free-day suggestion (.pw-advice) used a background colour for its text; it is now light text on a light fill. Script stamp c0cab5a3f376.

**28 Dec 2026 (Content deleted, style fix):** after #323 the Calendar drew in a thin column: the Content removal had also taken out style rules that kept screens share (the #editsBody grid for #edTop/#edMain, label, small-text and secondary-button rules listed together with Content classes). css/hq-glass.css, css/hq-suite.css and hq.html's styles are back as they were before #323 (plus #322's Skipped colours); only the Content page code and its markup stay deleted. Unused Content styles are harmless. Script stamp 7b5713c62aba.

**28 Dec 2026 (Content deleted):** Luke: "we can fully delete the old content section now (its currently hidden) its useless, we're going to aim to function more like pamba". HQ's Content workspace (Review, Library, Make, with Jobs, Film downloads, the compass, Insights, the reel and the Herself Journal / Girl Power editors) is deleted from the page, about 4,300 lines of js/hq-edits.js and the CSS that only drew it (hq.html, css/hq-suite.css, css/hq-glass.css). HQ is Farm (Home, Accounts, Calendar with New post and the move sheet, Phones) and BADSCANDAL Ads. New post still chooses from Ready and uploads your own videos (state.posts / loadPosts / sendUpload kept). An old #content link, a remembered Content tab or a saved review/post/make place opens Farm (post opens the Calendar). Search (js/hq-cmd.js) lists only Farm's places. Server code (netlify/) untouched: the /api/edits routes stay. Tests that only covered the deleted screens were removed; 1932 tests on Node 24 and 22. HQ stamp `99ca67d163e6`.

**28 Dec 2026 (#322, cancelled is gone):** Luke: "any cancelled video should be removed from the farm it shouldnt show as cancelled it just causes clutter if i cancel it's gone". The overview's schedule (`schedRows`) lists nothing cancelled (posts, stories, farm tasks), so the Calendar, account pages and Home never show one. The stored record stays (status cancelled) for the farm and the duplicate checks. The Cancelled filter and tab are now Skipped (skipped farm tasks only), shown only when there is one. Script stamp 5ddd99b8746f.

**28 Dec 2026 (#321, no daily limit):** Luke: "remove that daily feature ... i'll organise all the posting myself". The farm's TikTok, Instagram and YouTube bookings have no posts-a-day cap and no "every X days" gap (farm.mjs `PACE_ON = false`, `allowedOn` gives Infinity unless posting is off or the warm-up isn't done). Account settings lost the How often control; the account page and rows no longer name a pace. Nothing re-plans booked posts by itself any more (`replan` returns []: no re-plan on a settings change, a farm sync or a cancel; a cancelled post leaves a gap). The Calendar's times panel suggests a free day (`calendarAdvice`: "@x already has N posts that day. <day> has none") with a "Use <day>" button; it never refuses. Still enforced: 30 minutes between posts on one phone, nothing after 23:40, the posting windows, TikTok before Instagram before YouTube, warm-up and Posting off. Laura's YouTube Studio queue (uploads.mjs DAY_MAX) is unchanged. The same day, the movie-edits niche's waiting posts (good_scandal, badscandalfans, badscandalfanedits) were moved by hand to one a day per account, same times of day, order kept (64 bookings, none removed). Script stamp dc0811dd799f.

**28 Dec 2026 (#321, no daily limit):** Luke: "remove that daily feature ... i'll organise all the posting myself". The farm's TikTok, Instagram and YouTube bookings have no posts-a-day cap and no "every X days" gap (farm.mjs `PACE_ON = false`, `allowedOn` gives Infinity unless posting is off or the warm-up isn't done). Account settings lost the How often control; the account page and rows no longer name a pace. Nothing re-plans booked posts by itself any more (`replan` returns []: no re-plan on a settings change, a farm sync or a cancel; a cancelled post leaves a gap). The Calendar's times panel suggests a free day (`calendarAdvice`: "@x already has N posts that day. <day> has none") with a "Use <day>" button; it never refuses. Still enforced: 30 minutes between posts on one phone, nothing after 23:40, the posting windows, TikTok before Instagram before YouTube, warm-up and Posting off. Laura's YouTube Studio queue (uploads.mjs DAY_MAX) is unchanged. The same day, the movie-edits niche's waiting posts (good_scandal, badscandalfans, badscandalfanedits) were moved by hand to one a day per account, same times of day, order kept (64 bookings, none removed). Script stamp 5ddd99b8746f.

**27 Dec 2026, late (#320):** Calendar row "Post now" works for videos uploaded in New post. HQ was waiting for the video to appear in the Library list, which own uploads ("up…") never do, so it always said "Check the latest accounts and timing… Nothing was sent". Script stamp 5ddd99b8746f. Known: tests/edits-farm-pamba2-page.test.mjs "schedule: Day / Week / Month…" fails late in the evening on main too (sample times depend on the clock).

## 27 Dec 2026 · Post now works with the Library stored (#319, live)

Every Calendar Post now since #316 was answered 410 "The Library is stored": `farm/autopost` was switched off with the Library on 26 Dec, and Post now goes through it. It now refuses only a Library video; a video uploaded in New post (`own`) goes, as the Calendar's own booking already allows. Server only, no HQ stamp change. 2076 tests on Node 24 and 22.

## 27 Dec 2026 · Post now is never refused for a full day; Home shows it with a countdown (#318, live)

Luke pressed Post now and nothing went: the server's `nowCapacity` refused any post now once an account had 3 posts that day ("This account already has 3 posts"). It is now a no-op: Post now always goes; booked times keep every cap. Home gets a **Posting now** card (every Post now of the last 45 minutes: a live "starts in 1:52" to the minute the phone starts each app, then "On the phone now", "✓ Posted" or "Not confirmed"), and Coming up marks those rows "Post now". HQ stamp `5ddd99b8746f`. 2075 tests on Node 24 and 22.

## 27 Dec 2026 · Post now ignores daily limits, starts at once, counts down (#317, live)

Luke: "it should override the limits if i press post now always ... like pamba if i press it, it starts a countdown". New post shows **Post now** as soon as a video and an account group are chosen (whatever the time picker says about daily limits: they shape booked times only; the server never applies them to a post now). A new video is uploaded, drafted, then sent (**Upload & post now**); a saved one goes at once. No second confirm. If YouTube still needs its 9:16 Short it waits; TikTok and Instagram go. Above the Calendar: "Posting now · TikTok @x starts in 1:52 · Instagram @y starts in 9:52", then "posting…". HQ stamp `4fbb638f216c`. 2075 tests on Node 24 and 22.

## 27 Dec 2026 · Post now in the Calendar's New post (#316, live)

Luke: "a post now option there rather than setting time. so it goes out immediately in that moment". Once the video is uploaded and its caption drafted, New post shows **Post now** beside Review schedule. It asks the same confirm as Ready's Go now and sends `farm/autopost {now: true}` (no server change); the times it goes at (TikTok in about 2 minutes, Instagram 8 after) or the error show above the Calendar. Owner/editors only (`calMay()`), off in sample mode. HQ script stamp `410599fbc98c`. 2075 tests on Node 24 and 22.

## 27 Dec 2026 · A pending check no longer locks a booked post in the calendar (#315, live)

The farm reports every booked post as `verified: "pending"` before it runs. The calendar's lock rule read any `verified` as started, so no video with a YouTube row could be moved or pushed back. Now only a real check result (`verified`, `reported`, `unknown`, `not_visible`), a posted time or a link locks it. Server only, no HQ stamp change. 2075 tests on Node 24 and 22.

## 26 Dec 2026 · Two YouTube channels per phone; a posted sibling no longer blocks Move (#313, #314, live)

#313: `YOUTUBE_PER_PHONE = 2` in farm.mjs; a third channel on one phone is refused ("A phone holds 2 YouTube channels"); the phone farm switches channels through the YouTube app's cog. #314: Move's TikTok-first rule only counts a sibling that is still waiting, so a TikTok post retried after its Instagram post already went up can be moved. Server only, no HQ stamp change. 2074 tests on Node 24 and 22.

## 26 Dec 2026 · No YouTube API; every channel posts from an iPhone (#312, live)

A page whose YouTube isn't on a phone keeps youtube owed on the take but no farm item is handed out (TikTok/Instagram go as usual); `accounts/youtube-phone` runs `releaseHeld`, which books one Short per owed take ≥30 min after TikTok. Screens say Needs a phone / Add to a phone / Waiting for a phone. Removed the Studio/API UI, mac-shorts.mjs, shorts-metrics.mjs and the ytrelease schedule; `shorts/*`, `accounts/studio` and `accounts/confirm-phones` answer 410 `retired`; stored studioRoute is stripped on read. YouTube blocks only the main account. Laura's YouTube queue is off (post_complete stays). HQ stamp 1599a39bfd38.

## 26 Dec 2026 · HQ is Farm only (#311, live)

Content (Review, Library, Make) is hidden; old Content links and remembered places open Farm (post things → Calendar, the rest → Home; Farm reopens its last place). Calendar days offer only Upload your own video; Home's posting card is + New post. Owner switch `GET/POST /api/edits/library {stored}` (key `banks/library.json`): when on, posts/take and farm/autopost answer 410 `stored` and a Calendar booking of a Library video is refused; New post uploads book as before; booked posts carry on. HQ stamp ca174246e738.

## 26 Dec 2026 · Upload window keeps the caption box above the phone's keyboard (#310, live)

While a box in the upload window (#pwComposer) is typed in and the keyboard is up (visualViewport shorter than the screen by 120 px or more), the window gets `pw-kb`: it sits in the visible space (`--pw-kb-top`, `--pw-kb-h`), the video hides, and the caption box and Save are scrolled into sight (js/hq-edits.js `composerKeyboard`). A Ready card's caption box is scrolled above the keyboard too. HQ stamp f3e393e6af94.

## 26 Dec 2026 · Own uploads for a named niche with no video type (#309, live)

New post offers `niche:<page id>` for a Not set yet niche with its own name; the video is filed `group: "own"` + `ownPage` and only that niche may take or post it. Composer group: TikTok, Instagram, phone YouTube; disabled while an account warms. All 2,153 tests passed on Node 22 and 24. Cache `77e6927782f7`.

## 26 Dec 2026 · Phones: YouTube slots; removed accounts leave the phone card (#308, live)

`livePhones`, `SLOT_PL` / `SLOT_APP` in `js/hq-edits.js`. All 2,144 tests passed on Node 22 and 24. Cache `83e85185d5d7`.

## 25 Dec 2026 · A named niche shows its name (#307, live)

`ownNiche` in `js/hq-edits.js`: a Not set yet niche with its own name (not an @handle) is shown by it. All 2,143 tests passed on Node 22 and 24. Cache `afc3af22c664`.

## 25 Dec 2026 · A farm YouTube channel's page opens (#306, live)

`loadFacc` in `js/hq-edits.js` reads farm/account for farm-run YouTube rows. All 2,142 tests passed on Node 22 and 24. Cache `af1cfda300b4`.

## 25 Dec 2026 · Engagement, Follows and Comments buttons respond (#305, live)

Click listener selector fix in `js/hq-edits.js`, plus a regression test. All 2,141 tests passed on Node 22 and 24. Cache `07a9126d852a`.

## 24 Dec 2026 · Codex upload captions (#302, live)

Codex answers carry an explicit provider. Older cached forms can still request drafts, and existing answers keep their original credit. Updated the English and Portuguese upload lesson. The Mac reviews up to eight sampled stills. All 2,140 tests passed on Node 22 and 24 on both the branch and merged commit. All 15 production assets matched. The installed Mac worker drafted a caption and hashtags for a synthetic clip in isolation. No live upload. Checked the Calendar and upload layouts with sample data at 375 and 1,152 pixels. Cache `a7fc728c5444`.

## 24 Dec 2026 · Completed sessions in Calendar (#297, live)

The schedule accepts completed tasks and rejects that status for posts and stories. Tests cover sync and the Calendar day view. No change to dispatch, retries or account settings. Cache `760fdf16a047`. The preview and production matched all 15 assets. All 2,137 tests passed on Node 22 and 24 at the branch and merged commit. Checked signed-out access and the Calendar with sample data at 375 and 1,152 pixels. Verified signed-in history after sync. Completed and failed tasks are visible. Locked devices have a specific explanation.

## 24 Dec 2026 · A YouTube channel can run on a farm iPhone (#300)

Off for every page until the HQ owner turns it on in Accounts. All 2,135 tests passed on Node 22 and 24. The new screens were checked with sample data at phone and desktop widths. A practice upload on a phone reached the Upload button and was discarded; no Short has gone out from a phone yet. The live scripts, styles and service worker matched the release (cache `e4e6d825a326`); `/hq` answered 200 and `/mcp` 401. The signed-in screens were not opened.

## 23 Dec 2026 · Farm screens tidied (#299)

Screens only: shorter Farm Home, tap-to-open account rows with views, one menu on the Calendar, folded phone history. All 2,117 tests passed on Node 22 and 24 at the merged commit. The live scripts, styles and service worker matched the release (cache `14bab15587d1`); `/hq` answered 200 and `/mcp` 401. Checked with sample data at phone and desktop widths; the signed-in screens were not opened.

## 21 Dec 2026 · Farm reporting deployed (#295)

Adds a worker-only observation endpoint and a per-channel Shorts performance card. Improves phone measurement timestamps, session diagnostics, booking references and missing-count handling. Existing posting, approval and retry rules remain in force. The website can run without the new reader. Production matched the release assets. All 2,111 tests passed on Node 22 and 24 at the merged commit. The reporting reader is active and the authenticated channel cards show the latest counts. Check the next scheduled phone observations against the original screens.

**19 Dec 2026 (branch `farm-follow-setting`, deployed on Luke's "let's get it deployed then"): Follows, Engagement and Comments switches per farm account.** Luke: "let's have follows set to 5 per week after day 8 of warming and it's random the 5 and there should be an option to disable follows in the settings of the accounts section". Account › Settings › Warming and posting has three new rows. Follows (off until turned on; "Per week" 0-7, default 5: each week the phone draws its own number from two fewer up to the setting, so 5 means 3, 4 or 5, on random days, only creators in the account's niche that it meets while scrolling, from day 8 on the farm). Engagement (on: reads comments and visits profiles quietly). Comments (off: written by Claude when turned on). The settings are stored as `follow {on, perWeek, fromDay}` and `engage {on, comments}` and go to farm-link on every sync; an old stored `perDay` is ignored. The typed follow list stays as "Specific accounts to follow, optional" and saving it no longer flips the Follows switch.

## 19 Dec 2026 · Song pages back to one Spotify button (#293)

A full revert of #292 (the store-button layout and the StreamClick event). The rebuilt pages match songs.json. Tests pass on Node 22 and 24.

## 19 Dec 2026 · Song pages in Ads (#290)

The signed-in Ads workspace uses the existing Pages calculation through a restricted admin view. No new counters. Anonymous rows use abbreviated visitor tags. The page report is independent of tracker and campaign errors. A date, page or traffic change discards stale results. Returning to the login screen clears the report. The campaign section lists Meta cost per tap and the monthly budget pace where reporting supports them.

Node 22 and 24 each passed 2,094 tests. Sample checks compared the page totals, breakdowns, charts and filters against the original reports. Tested Chromium and WebKit from 320 to 1,360 pixels and checked the labels in Chrome. The release cache version is 54610e08885c. The phone visit log labels any store tap and lists the actual stores. The merged code passed the full suite on both versions. All 16 production assets matched the preview, including 14 versioned browser URLs. All 25 restricted routes rejected signed-out requests. Both browsers cached only the shell assets. The installed browser showed the spending label, the coverage warning and matching song figures. Phone destinations and scheduled times were unchanged.

## 19 Dec 2026 · Ads, Content and Farm (#288)

The 14 production assets matched the preview with cache `a55c7e4248b1`. All 21 signed-out API checks returned 401. Chromium and WebKit showed the sign-in screen without loading private records. Both Node 22 and 24 passed all 2,086 tests on the merged version.

The HQ shell loads the three current workspaces after checking the signed-in session. Its account-history read only requests the manual account and post documents. Removed legacy assignments, decision cards, messages, profiles and activity bylines from the interface. Retained operator checks and the existing post and media controls.

Ads combines the Meta account read and other reported platform spend, keeping currencies separate. Campaigns come from the Meta report. Recorded platform totals can supplement the breakdown by song. The report explains unavailable sources and limits custom dates to the supported period. Signed-out requests cannot read either report.

Farm reporting uses Monday through today in Dublin. Each posting destination counts once per post. Phone reports are labelled. Only confirmed public Shorts count. The preferred measure is the difference from the last Sunday reading. If coverage is incomplete, a shorter comparison or measured views on new posts can contribute to a labelled partial result. Neither a lifetime figure nor an unverified upload can fill a gap.

## 19 Dec 2026 · A simpler Library (#286)

Production and preview matched twelve public assets with cache `e5b250e6e9fc`. Fifteen signed-out checks returned 401. All 2,065 tests passed on Node 22 and 24. Verified full and empty queues on desktop and mobile, including older unconfirmed records.

Removed the duplicate verification list, closed records and related overdue badges from Library. The counts reflect active cards even if older verification records exist. Published history, background checks, alerts and scheduled work are unchanged.

## 19 Dec 2026 · Pending YouTube status (#284)

Production and preview matched twelve public assets. All fifteen signed-out checks returned 401. All 2,064 tests passed on both Node 22 and 24. Verified the pending Mac status in desktop Chromium, mobile WebKit and the live Library.

Corrected the pending YouTube label in Library → Going out. A public account summary previously hid the active publisher from the status reader. The change is confined to the read path. Scheduling, releases, retries and publisher code stay unchanged.

## 19 Dec 2026 · YouTube Shorts in Ready (#282)

The production and preview checks matched twelve assets with cache `a140b3363244`. Fifteen signed-out checks returned 401. All 2,063 tests passed on Node 22 and 24. The Mac suite passed 203 tests. Isolated browser checks covered both scheduling paths and mixed batches. Verification made no live upload or booking.

Ready shows 9:16 original, 9:16 attached, 9:16 needed or Check video on personal uploads. Calendar and Ready share the same checks for a paired YouTube booking. The Mac validates the display aspect ratio of the actual file before the API transfer, including for generated edits. There is no automatic recrop, fallback to a wide original or change to existing bookings.

## 19 Dec 2026 · Calendar availability and bulk uploads (#280)

Production and preview matched twelve release assets with cache `569f062230c1`. All fourteen signed-out checks returned 401. All 2,057 tests passed on Node 22 and 24. Synthetic desktop and mobile tests covered both workflows. The live checks stopped before file selection.

Ready can accept several files with separate titles and captions. Calendar offers available starts and automatic selection in New post and on timing refusals. The read-only lookup checks the signed-in scheduling permission, group, channel and phone status. The booking still needs a fresh review and matching confirmation.

## 19 Dec 2026 · Song pages: language by country, EN / ES / PT buttons

Released in #275. Every song page opens in Portuguese from Brazil and in Spanish from Spanish-speaking Latin America, whatever the phone's language; elsewhere the device language decides, as before. Three buttons top right (EN, ES, PT) change the words in place and keep the choice under the home page's own key, so no visit is counted twice.

The same rule now covers the rest of the site (home, plug-in store, plug-in update page): Brazil opens in Portuguese, Spanish-speaking Latin America in Spanish, a tapped EN / ES / PT still wins. Future releases get it from the song template.

## 19 Dec 2026 · Calendar account groups (#278)

Production matched twelve release assets with cache `d5b092072046`. All thirteen signed-out checks returned 401. All 2,040 tests passed on Node 22 and 24 at the release commit. The course booking exercise passed in both languages.

The selected Instagram account stays tied to the same group through caption review. Calendar checks both phone accounts and the YouTube connection again before reserving either phone slot. TikTok goes first and YouTube waits for TikTok confirmation. Wide originals still need a separate 9:16 Short.

## 19 Dec 2026 · Calendar video versions (#276)

Production matched ten release assets with cache `8ab6294c191b`. All thirteen signed-out checks returned 401. All 2,038 tests passed on Node 22 and 24 at the merged commit. The isolated publisher suite passed 201 tests including a simulated lost receipt.

The browser checks display dimensions, including phone rotation. HQ independently reads the movie headers, verifies the separate file and checks the pair at both preview and reservation. A confirmed TikTok is required before the Mac can retrieve the Short. Normal square and vertical originals keep their existing upload path.

## 19 Dec 2026 · Female power (Brazil) removed

Female power (Brazil) is gone from HQ. Make no longer offers it or its photo picker. Uploads, niches in Accounts, Review chips and caption ideas no longer list it, and the server refuses a new job, upload or niche of that kind. An edit made before the change still reads its old name. Her photos & videos keep the shared preview plumbing.

## 19 Dec 2026 · Future Anime bookings (#273)

Live in #273. The owner confirmed the verified channel. Accounts shows a connection awaiting its first public Short. The Mac reported all three API connections ready. New post offered only the new Anime destination. The historical issue stayed with its previous channel for review. No upload, reservation or retry was made. Production matched the release with cache `92b6831bbd2d`. All twelve signed-out checks returned 401. Both Node versions passed 2,034 tests on the merged commit.

## 19 Dec 2026 · Verify phone readiness (#271)

Live in #271. Both phones passed their checks. Calendar now offers one enabled group and lists all three destinations in the correct order. Only the obsolete TikTok flag needed clearing. No new post or booking was submitted. An existing upload hold remains separate. Production matched the release with cache `bd5e4920aa89`. All twelve signed-out checks returned 401. Both Node versions passed 2,031 tests on the merged commit.

## 19 Dec 2026 · One Calendar destination for both video styles (#269)

Release #269 is live with cache `e628636a13c1`. Production matched the release and all twelve signed-out checks returned 401. Both Node versions passed all 2,028 tests on the merged commit. Signed-in Accounts shows a single three-platform group without a footage switch. New post has one choice. Check its readiness before booking.

## 19 Dec 2026 · Movie references and Survivors (#267)

Release #267 is live with cache `b897b9ba9452`. The production assets matched the release. All six private previews required sign-in. Both Node versions passed the full suite on the merged commit.

Content → Make gains four private Movie previews with individual choices and Mix. Survivors uses its own music timing for Movies and all eight Anime rhythms. The owner can preview a look without changing the selection. Library availability follows the editor and Drive. No scheduling or publishing settings change.

## 19 Dec 2026 · Other music apps on Survivors

Release #266 is live. /survivors links to Apple Music, Deezer and Amazon Music under the Spotify button. HQ › Pages › Platforms shows which one people tapped. Meta gets them as StoreClick; SpotifyClick is unchanged.

## 18 Dec 2026 · Calendar access and final assignment

Release #264 is live. People lets the owner enable scheduling per login. New post checks the uploader and requires a channel pair. Calendar reorganisation and publisher controls retain their existing restrictions. The bilingual course adds a self-reported Survivors project with private review of the MP4 and the saved booking.

## 18 Dec 2026 · Lilian’s Studio practicals

Release #263 is live. Desktop and mobile checks passed. The practicals cover Farm operations, iPhone setup, creator briefs, aspect ratios, phone review and Calendar practice. The simulator makes no bookings. Release #264 extended exact-time scheduling to approved logins. The 33 original lessons and both languages remain available.

## 18 Dec 2026 · Calendar layout

Content and Farm share their theme independently of the artist switch. Calendar controls and date headings have been checked at phone, tablet and desktop sizes. Scheduling and publishing are unchanged.

## 18 Dec 2026 · BADSCANDAL back, Survivors out

The workspace switch reads BADSCANDAL · Content · Farm (#260). Survivors is out, with the track on its page and the home card. Its page also sends to Glen Power's pixel 1487744616134749 (#261, songs.json `pixel`, `META_CAPI_TOKEN_<id>` for the server half). Checked live: /hq 200, /mcp 401, /survivors carries the track and data-pixel, listen.json mode out.

## 17 Dec 2026 · Calendar and YouTube

The weekly desktop view has time slots and post status cards. Phones keep the date strip. New post takes a video, a linked account pair and an optional time. Claude drafts a caption with hashtags for review. A confirmed TikTok post comes first. The Mac uses the YouTube API and returns a separate receipt. Calendar flags missing access, processing failures and restrictions.

## 17 Dec 2026 · Posting now

After Post now is confirmed, the post says Starting, then Posting now, then its result. It sits under Running now at the top of the Calendar list and in Activity. A late failure report from before a Retry no longer puts the post back to Failed.

## 17 Dec 2026 · Calendar outcomes

Day and list views show the recorded failure reason. Week and month also mark the dates with confirmed publications, failures and items to check. A scheduled YouTube time alone cannot establish that the video is public. Device reports remain separate from matched posts. The calendar reads stored evidence without starting uploads or retries.

## 17 Dec 2026 · Lilian’s Studio

The unlisted /lily/ course now has 33 lessons in English and Brazilian Portuguese. It adds Claude and ChatGPT practice, connector and MCP setup exercises, and local progress tracking. The six Portuguese videos and 33 lesson introductions include ElevenLabs narration for personal study. The English videos and HQ discussion permissions stay unchanged. See [the course guide](LILIAN-STUDIO.md) for the progress migration.

## 16 Dec 2026 · Lilian’s Studio

The unlisted /lily/ course includes 21 lessons in English and Brazilian Portuguese, narrated videos, exercises and a local notebook. Only HQ admins can read or post team comments. Study tasks do not publish anything.

## 16 Dec 2026 · Direct editing, Library captions and the new HQ

Content and Farm have a new light and dark layout. Make shows activity once and keeps completed lists closed by default. Calendar actions preserve the reading position. Accounts summarises issues, with technical details in Phones. Clear all and Restore leave the tasks in place.

Make accepts a reference, a film preference and direction for Codex. Movies use upright 9:16. Anime keeps its selected rhythm. The owner can watch Sparks and Keepsake privately. Review supports a separate revision, and Ready has editable Claude caption drafts for personal uploads.

Local checks passed on Node 22 and 24, including interrupted requests, cross-account isolation and duplicate receipts. Browser checks used desktop Chromium and mobile WebKit. Real signed-in playback, editing and phone observations need independent checks on the deployed versions.

## 15 Dec 2026 · Approved references

The owner’s Make screen has a read-only player for Sparks and Keepsake. Both originals support seeking and full-screen playback. Opening Make requests no video bytes. The sample, deploy previews and other logins have no access. Verify production streaming after approval.

## 15 Dec 2026 · Her photos preview arrows

Content → Make → Female power (English) → Her photos & videos → Caption position: the previous and next arrows on the preview now change the picture. They had never worked: the click listener did not list them. Preview is now a button: it opens Full screen on that picture with the TikTok, Instagram or no buttons over it and the caption at the chosen height, font and colour. The play mark is gone from the preview: HQ holds only the first frame of a video, so a video opens as a still. No data, jobs or worker changes.

## 15 Dec 2026 · Content and Farm

The workspace switch now shows Content and Farm. Review, Library and Make are in Content. Farm contains Home, Accounts, Calendar and Phones. Open Phones for Mac worker checks. Search lists the active sections. Old dashboard links reopen the current working area. The data, scheduled jobs and permissions are unchanged. Remove the body attribute `data-hq-mode="content-farm"` in `hq.html` to restore the artist workspace. Existing shortcuts and the previous dashboard code remain available for that release.

Content → Make → Anime Edits adds Keepsake alongside Sparks. The 29-shot rhythm uses timed lyrics, four memory panels and a warm change on the first kick. Both landscape styles turn clockwise in a phone video. Each requires its own Mac capability. A saved choice stays unavailable until a compatible worker checks in. Use sample data to test creating, claiming and reviewing an edit. No submission is needed on the live site.

## 15 Dec 2026 · Studio connection and Sparks

A new Studio destination needs a recent check by the Mac and separate owner confirmation in Accounts within ten minutes. Open bookings, missing permissions or a mismatch keep the connection on hold. Deploying leaves existing routes, bookings and media untouched. Verify the signed-out access checks and the empty, expired and confirmed states with sample data. Confirm production availability from the published build before any handover.

## 15 Dec 2026 · Sparks in Anime Edits

Content → Make → Anime Edits offers Sparks as a separate rhythm. A landscape sequence plays sideways in a phone video. Timed lyrics lead into an action montage on the kick. The previous rhythms and default selection stay unchanged. Verify that a compatible editor shows 46 shots and that an older editor leaves the choice visible and unavailable.

## 15 Dec 2026 · Confirm immediate posts and check destinations

Immediate posts require a fresh review of destinations, timing and video. A delayed schedule report cannot reopen a finished upload. Calendar previews show the current handles, warn if a destination changed and refresh the proposed replacement date.

All six Anime rhythms stay visible. Unavailable choices explain what is needed and the selection cannot fall back to another rhythm silently.

## 15 Dec 2026 · Simpler navigation, review and publishing tools

Home groups decisions and protects unfinished replies. Search reaches every workspace. Pages, profiles and sources offer a local retry. Songs keeps entered details during a refresh. The worker panel distinguishes current checks from older reports. Phone cards show what evidence is missing.

The calendar supports desktop drag and a Move action for touch and keyboard use. Library uploads can pause after a part, resume missing parts and check for a saved copy after a lost response. The existing MP4 and MOV limit of 200 MB still applies. No media or schedule migration is needed.

## 15 Dec 2026 · Planning, worker reports and Anime Edits

The dashboard shows reporting freshness and upcoming work. The phone cards surface checks and recovery steps. The private worker panel distinguishes a successful automatic check from open work. Its summaries allow counts and known identifiers only. No account, booking, approval or publishing changes run on deployment.

Month offers a preview for several moves with one revision check and a single schedule write. Insights compares performance at 24 hours or seven days. Reel, Rush and their two lyric variants require a Mac advertising the new anime capability.

## 14 Dec 2026 · Calendar changes and distributor access

Calendar changes keep the phone booking IDs and require an owner preview. Upload controls show the selected local file. The owner can request a RouteNote sign-in check, verify the catalogue, then assign the Mac separately. The upload step follows the handoff receipt. Store approval remains independent.

## 14 Dec 2026 · RouteNote recovery

The owner can record verified outcomes for interrupted distributor handoffs. The original Mac can read a response from the existing attempt without issuing a new transfer. Mac availability and account readiness are shown separately.

## 14 Dec 2026 · Generated edits and Library uploads

Create now opens the generation categories directly. The six Content destinations keep the Library, Calendar, Review, Published and Insights available. The timeline and its encoder are no longer loaded or cached. Finished videos still enter through Library uploads.

## 14 Dec 2026 · Anime Edits and editor choice

Make puts the editor before the creative choices. Anime Edits has Impact and Pose loop, a separate review filter, upload category and account assignment. A new anime request starts at one edit. Low-stock alerts for this category start off and can be set in the library. Existing account assignments and posting schedules stay unchanged.

## 14 Dec 2026 · Editor and Studio recovery

The editor supports touch reordering, trim snapping, audio waveforms, undo labels and device-local recovery. Browsers that cannot store a video directly can use bounded binary chunks. Explicit dashboard links open the requested page even when the previous workspace was Accounts or Content.

## 14 Dec 2026 · Mac workers and release handoff

The Mac reports aggregate counts and timestamps for fifteen checks. Each check has a separate revision, freshness limit and six recent observations. Release delivery is a separate signed queue. A submitted receipt and distributor approval are separate facts. Missing evidence remains visible. This change leaves external credentials and existing routines unchanged.

## 14 Dec 2026 · Studio draft checks

The original Mac can check a known upload against the same active booking and video ID during its approval window. This check is read-only. File selection stays locked. Verify the saved private draft and its details in Studio before continuing. A missing, changed, blocked or expired draft still requires review.

## 14 Dec 2026 · Phone and schedule summaries

Phones and Schedule count failed publications, warm-ups and other tasks separately. An inconclusive or missing publication appears as a post to verify. Agenda badges follow the active filters. Check the original profile before retrying any uncertain post. This change only affects how HQ displays existing records.

## 14 Dec 2026 · Studio channel status

Accounts now checks a public Studio receipt against the matching HQ upload and channel. Access, pause, warning, overdue and Mac check-in problems take priority. The account detail links to the last verified Short. Keep Studio alerts with the owner and leave other channels and older releases assigned until their handover is complete.

## 14 Dec 2026 · YouTube handoff

The Mac can check an exact booking without claiming it. A timed-out public ticket can resume once on its original Mac within 24 hours of the phone post, after the operator checks Studio for duplicates. The original source, channel, file digest, current availability and release limits still apply. The Mac records selection in HQ before transferring a file. Transfers, drafts and explicit review holds remain locked. Confirm the first recovered Short in Studio and match its public receipt in HQ. Library separates unconfirmed posts from closed records and shows the latest matched YouTube post when available.

## 13 Dec 2026 · Faster imports

Choose files opens readable video on its first frame. Trim and reframe while the filmstrip fills in. Play, shot checks and export unlock when the audio check finishes. Multi-file imports show the order and progress. Cancel keeps completed clips. On phones the first shot opens with a large preview. Tap footage for clip tools.

Convert a video tries to retain compatible AVC video and prepares AAC audio. A rejected copy falls back to full encoding. The converter still needs a first download and incompatible formats can take longer. Files stay local until confirmation.

## 13 Dec 2026 · Mobile timeline

In Make → Open editor, slide the timeline under the centre line on a portrait phone. Tap footage to open Clip, or tap the text row to edit that caption. Set In effect and Out effect independently. Effect length applies to both ends and is capped at half the shot. Splitting keeps the original effects on the outside edges only. Older edits open with no exit effect.

## 13 Dec 2026 · Motion, overlays and search reports

The manual editor has source-timed framing points, three interpolation curves, touch zoom, one image layer per clip, blend modes and caption entrances. Portable projects include overlay sources. Account settings separate saved search terms from results reported by the phone. The existing approval and publishing controls are unchanged.

Import tries the local player first. Media → Convert a video makes an H.264 working copy on this device. The converter downloads verified FFmpeg resources on demand. No footage is sent to the download host. Source clips are limited to ten minutes, with 320 MB per session and a three-minute final timeline. Unsupported or protected codecs may require an external transcode.

## 13 Dec 2026 · Portable projects and short clips

The manual editor can download and reopen a portable .hqcut timeline with one copy of each full source it uses. Drafts remain separate. The timeline keeps short shots aligned with the waveform and the selected frame stays in view on resize. Zoom now reaches 16×.

## 13 Dec 2026 · Keeping calendar context

Schedule keeps unsaved changes for the same booking across filters and refreshes. If refresh fails it labels the last known schedule, with an explicit retry. Make previews styles before picking a vibe and keeps the selected maker visible on small screens.

## 13 Dec 2026 · Calendar and precision editing

The agenda prioritises posts and keeps phone tasks one tap away. A device filter and linked destinations show where an edit is booked. The manual editor gains beat markers, one-step rhythm trims, animated framing, drag controls and sample-aligned AAC output. Interrupted uploads keep verified pieces when the category changes.

## 13 Dec 2026 · Creative suite

Content → Make now includes a timeline editor, the automated maker and a tools panel. Calendar starts on a week with a daily agenda. Phone capacity shows two planning slots per app without changing assignments. The Codex choice requires a current compatible Mac heartbeat. Confirmed edits go to Ready and stay unscheduled. Timing and style guidance is opt-in.

The earlier publishing changes are on main. The Mac Shorts route remains opt-in for explicitly mapped accounts. The Money section has been removed.

**11 Dec 2026 (PR #225, deployed on Luke's "deploy any fixes"): Instagram follows its TikTok; no stock-library tags.** Luke: "nothing went out on herselfjournal ijstagram today its supposed to be running the same videos as tiktok". A pace change (or Already warmed) re-planned only that account, and an Instagram post moved only when it fell before its TikTok, so when @herselfjournal went to 2 a day its Instagram twins stayed a week apart. Now `saveSettings` and `replanStale` re-plan the whole niche, TikTok first (`replanNiche`). `stripStock` cleans every caption HQ stores (worker answer, Luke's edit) and every caption handed to the phones. Done by hand the same day: this morning's video posted to @herselfjournal_ with Post now, and the 14 waiting captions with #storyblocks cleaned.

**11 Dec 2026 (PR #224, deployed on Luke's "deploy it all"): Add photos & videos opens the picker itself.** Luke: "when lilians presses add photos and videos it doesnt work nothing happens" / "shes using the desktop app". The button is now a real `<button data-hspick>`; a capture-phase click handler (`hsOpen`) calls `click()` on the page's one file input inside the tap, before any Make redraw. The input is no longer `pointer-events:none`. A login named "Lilian …" (not only exactly "Lilian") may add (`mayAdd`, `hsMay`). The Mac app has opened a file panel for `<input type=file>` since 6 Dec 2026 (HQ-App 1824de0): a copy installed before that does nothing on any upload button and needs the current build.

**11 Dec 2026 (PR #223, deployed on Luke's "deploy"): Add photos & videos works at once.** Luke: "make fixes to it it's buggy and doesnt show up if we have above 1 selected, and it takes time for the option to drop in to open ... also the text is off center". The button now shows as soon as Her photos & videos is picked (it used to wait for the page to learn who is logged in, and only showed after another tap), in its own "Add to her store" block under Which ones in every mode; the picker opens on the first tap and files picked are never lost to a redraw; the label is centred.

**11 Dec 2026 (branch `laura-youtube`, goes live on Luke's "deploy everything"): Laura · YouTube lights in Accounts.** Luke: "also make a section in accounts for laura all the youtube accounts on file anything she doesn't have access to red light and anything she confirms green light any errors orange light and a notification to be sent". Social Farm › Accounts gains "Laura · YouTube": every YouTube account on file (and any niche with no YouTube yet) with a light, the reason, when she last confirmed and uploaded, and how many uploads wait; "N green · N orange · N red" on top. Red = no access / never confirmed / no channel; orange = a reported problem, a failed upload, or an upload past its time; green = she confirmed. A light that turns red or orange notifies Luke once (HQ apps) and sends Laura one desk message saying what to fix; green again clears both. Laura's `my_day` and `upload_queue` list those channels first. `?sample=1` shows made-up channels.

**11 Dec 2026 (PR #221, deployed on Luke's "deploy everything"): add her photos & videos from Make.** Luke: "also give me an option to add our own photos to her photos & videos section in the make section because lilian has 10 videos and 20 photos she wants to add build that now". Make › Female power (English) › Her photos & videos › Which ones gets "Add photos & videos" (Luke's or Lilian's login only): many files at once (JPG, PNG, HEIC, WEBP, MP4, MOV, up to 600 MB each), sent one after the other in 3 MB pieces with a progress bar each; a file that fails is named and the rest go on. They wait in HQ (`netlify/lib/hjstore.mjs`: `hjup/<id>.json` + `hjpart/<id>/<i>`) until the Mac mini's next poll (`hjStore {uploads, removes}` in the poll answer) puts them in the Store folder (HEIC as JPG with sips) and acks (`GET hjstore/part`, `POST hjstore/ack`): HQ then deletes its copy. "Remove … from the store" (on the one shown in Choose one / Rotate) moves the file to Store/Removed on the Mac, never deleted. HJ_MEDIA_MAX 60 -> 120 on both sides; the Mac now sends each thumb once (again every 30 min) and HQ keeps the last one while the sig is the same (`keepHjThumbs`), so the poll stays well under 320 KB. Mac mini: new `worker/hjstore.py`; `worker.py`, `jobs.py`, `hq.py`, `fake_hq.py` changed (backup `mac-worker-worker-backup-2026-12-11-hjupload.tgz`); the worker needs a restart when idle to pick it up. Tests: `tests/hjstore.test.mjs` (9), `worker/tests/test_hjstore.py`.

**11 Dec 2026 (PR #220, deployed on Luke's "deploy"): account settings change at once.** Luke: "when settin the posts it bugs a bit make it instant its glitchy it kept resetting". A setting in an account's page (How often, warm-up, phone, extra scrolling, search) now shows on screen the moment it is picked and is sent behind it; the account page is read fresh (not through a shared request from before the save) and any answer asked for before or during a save is ignored, so the old value can no longer come back. A refused save says so and goes back to what was saved. `fSettings` / `putLocal` / `stale` in js/hq-edits.js; tests/hq-settings-instant.test.mjs.

**11 Dec 2026 (PR #219, deployed on Luke's "deploy"): her photos & videos go to the Female power (English) niche by default.** Luke: "the female power niche (english) it still doesnt include herself video's her aphotos & videos it just shows us as nothing i don't want to change a setting just make it work". Her edits were in the Library all along (the Female power (English) bank), but their card showed only "no account gets these yet". Now any niche that posts Female power (English) gets them unless it was turned off in Accounts, so the card is the normal Schedule card. "Not set yet" niches still get nothing. The card's account pick only shows when a type has nowhere to go.

**11 Dec 2026 (PR #218, deployed on Luke's "deploy all"): pick the accounts right on the Library card, then lock; new farm niches are "Not set yet".** Luke: "there should be the options to select accounts there in the library and once we do it asks us to lock and then everything is organised automatically once we choose the correct instagram and tiktok", "female powerenglish and her photos are all part of herself journal just two differnt styles", and "the niche is not set for those new phones the new tiktok and instagrm are just warmning ... set it that those are not set yet". A card whose type has nowhere to go (and every Female power (English) card until that type is set up) lists the accounts by niche: Luke ticks one Instagram and one TikTok, the niche gets the type (Female power (English) also gets her photos & videos, one niche, two styles), and the card asks "Lock Female power (English), stock and her photos, to @x (Instagram) and @y (TikTok)?", naming the niches that will stop getting it. A niche can be "Not set yet: just warming up" (Accounts › Settings): it posts nothing until set up. Niches the farm adds start that way, and on the next farm sync a one-off fix sets the farm-added warming-only niches that never had anything scheduled, posted or taken to Not set yet.

**11 Dec 2026 (PR #217, deployed on Luke's "deploy"): a red card in Library › Going out says why.** The app that turned it red is listed first with its reason (it was left out of the list). Luke: "we need to give reasons for things".
**11 Dec 2026 (PR #216, deployed on Luke's "deploy"): lock each niche's content to its own accounts; Laura follows the niche's YouTube.** Luke: "once an instagram account and tiktok account exist in one type of content it asks lock to these accounts and that niche is locked in". Accounts (and Ready) ask "Lock <type> to these accounts?" once a niche has a TikTok and an Instagram for it. Yes means that type only ever goes to the niches locked to it, and Luke can unlock it in Accounts. When Laura confirms a niche's YouTube channel, that niche's videos taken in the last 7 days and still waiting go to that channel too. Also (Luke: "tiktok in the review section on female power still shows the old handle"): every account name a person or a bot reads (Review, Ready, the pickers, Accounts, the farm's refusals, Laura's answers) now shows the account's current handle from the farm settings; ids and matching are unchanged.

**11 Dec 2026 (PR #215, deployed on Luke's "deploy when ready"): how often an account posts is "[N] posts every [X] days".** Luke: "it should give us the option to change posts amount too like 2 posts every x or 3 posts every x". Account › Settings: How often, 1-3 posts every 1-30 days (the per-day selects and the first-10-days ramp are gone). The account's Overview says it in words. HQ spreads the posts over the days (2 every 3 days = two days out of three) and never more than 3 a day. Old settings keep exactly the pace they have now until changed.

**11 Dec 2026 (PR #214, deployed on Luke's "deploy all"): her photos & videos go to the Herself Journal niche only; the upload asks for a category.** Luke: "Herself Journal only"; "lock it in like we did with movie edits"; "on a video upload it should ask us what category it is for". Social Farm › Accounts: each niche that posts Female power (English) has **Gets her photos & videos** (Off by default; only Luke's login can turn it on). Her edits (hj-photo, and uploads filed as "Female power (English) · her photos & videos") can only be taken or scheduled for a niche with it on, so Laura and the bots never get them anywhere else. That niche gets the stock Female power (English) edits too, from the same bank. Until a niche has it on, her edits wait in Ready with a plain line saying so. Upload a video: "What is it?" must be chosen (nothing preselected), on the page and on the server.

**11 Dec 2026 (PR #213, deployed on Luke's "deploy all"): clear failed jobs from Make.** Luke: "add me the option to cancel the job failed things, because they clutter". Failed and cancelled job cards get a Clear button; with 2 or more, "Clear all failed (N)" sits above the jobs and asks once ("Clear N failed jobs?"). New route `POST /api/edits/jobs/clear` `{job}` | `{all:"failed"}`: Luke only, same origin; the job is marked `cleared` (+ `clearedAt`) and left out of the jobs list and the overview, never deleted, state untouched (the Mac mini is unaffected). Open and done jobs can't be cleared (409); done jobs stay under Finished.

**11 Dec 2026 (PR #212, deployed on Luke's "deploy all"): Herself Journal is part of Female power (English).** Luke: "female power and herself journal are mixed same thing … just needs options in make". There is no Herself Journal card, group, bank, low-stock line or Review lock any more. Make › Female power (English) asks first what the caption goes on: Stock footage (as before) or Her photos & videos (Photos / Videos / Random, Random / One / Rotate between, the caption-height slider with its preview, fonts, colours, unchanged from PR #211). Her edits file under Female power (English) everywhere. A page saved with the old "journal" family reads as Female power (English). The Mac mini side is unchanged. Tests: 1596 on Node 24 and 22.

**11 Dec 2026 (PR #211, deployed on Luke's "deploy when ready"): Herself Journal in Make.** A new group, edit style `journal` (renderer `hj-photo`), made by the Mac mini from her own photos and videos in its Drive store: Make offers Photos / Videos / Random and Random / One / Rotate over a filmstrip of what the Mac lists (`hjMedia` in the poll; the poll may now be up to 320 KB), a caption-height slider (4-85%, default 12) with a live preview, font chips (Suggest, Female power, Instagram Edits serif, TikTok Classic, Bold outline, Heavy serif, Typewriter, Black band) and colour chips (Auto, yellow, orange, white, black, cream). Love You only, English, captions up to 420 characters, ideas family `journal`. Counts as Female power (English) in Review; Review of it stays locked until a YouTube channel is confirmed for a page that posts it (the existing rule). Tests `tests/edits-herself-journal.test.mjs`.

**10 Dec 2026 (PR, deployed on Luke's "deploy it once ready"): the farm adds the accounts set up on its phones, and clearer phone cards.** farm/sync takes `newAccounts` from farm-link (worker key only, at most 6, sent once per page): each TikTok + Instagram pair becomes one niche through `saveNiche` (a lone new one joins its known mate with `saveAccount` sameAs), goes on the phone named, and a new farm account gets the niche searches for warm-ups; a handle HQ already has is never changed (answer `exists`). The handles live in farm-link's private accounts file on the Mac, never in this repo. Accounts › Phones: one card per phone in name order, its colour and a tidy name ("Black iPhone 12"), Online / Working / Offline, Now (what it is doing, for which account, since when), each account with its app, its stage ("Warming up · day 2 of 7", "Posting · day 4") and a link to its page, Today (done / still to come / failed) and Next. Tests `tests/farm-new-accounts.test.mjs`, `tests/hq-phones.test.mjs`. 1559 tests on Node 24.

**7 Dec 2026 (branch `accounts-groups` on `make-chooser`, not deployed): Accounts.** The Social Farm's Pages area is now Accounts. A fan page is an account group: a name, up to 3 accounts (TikTok, Instagram, YouTube) and the styles it handles (Movie edits, Bad girl, Girl Power (BR), one or more). Post › Ready offers the groups that handle the edit's style; taking it is for all the group's accounts; Mark posted asks which accounts it went up on. No bot checks YouTube yet, so YouTube posts are marked by hand. Old pages read as a group of their own style; nothing stored was rewritten. 1390 tests on Node 24 and 22.
**7 Dec 2026 (branch `gp-photos` on `make-chooser`, not deployed): Girl Power photos.** Make › Girl Power (BR) has a Photo step: big picture tiles for Original and each Photo the Mac mini has, plus Mix (takes turns, never the same photo twice in a row). Review says which photo each edit used. A new photo shows up after it's dropped in the Drive folder as "Girl Power BR - Photo N.mp4". Needs the Mac mini's matching update for the tiles to appear. 1389 tests on Node 24 and 22.

**7 Dec 2026 (branch `make-chooser`, not deployed): Make chooser.** Make opens on a short list of cards (Movie edits · Bad girl · Girl Power (BR)); a card opens a screen with only that group's options, ‹ Back at the top (the phone's back gesture works too) and Make N at the bottom; after Make a confirmation offers Jobs, make more, or back to start. Jobs show on the list screen and after Make. Nothing sent changed. 1383 tests on Node 24 and 22.

**7 Dec 2026 (branch `farm-ui-2` on `make-rework`, not deployed): Social Farm UI round 2 + Start over.** Pages ends with Luke-only "Start over" (type START OVER): deletes every edit waiting in HQ (Ready, Waiting, uploads) and the Review list cache; posted history, decisions, pages and Drive stay; it says how many went. Post › Ready cards are shorter on the phone (page buttons beside the video, whole names), the low-stock setting sits under the cards with one amber "Running low" line on top; Review's chip says "Bad girl"; Make shows Jobs first and folds Film downloads. 1381 tests on Node 24 and 22.

**7 Dec 2026 (branch `make-rework`, not deployed): the Make rework.** No Styles tab and no saved styles: every edit is filed under its group (Movie edits · Bad girl · Girl Power (BR)) by its style alone. Make is one screen: three group cards, then Movie edits asks Vibe (Romance · Heartbreak · Drama · Bad ass), Look (Subtitle card · Full screen · Retro film · Song only · Flow edit 16:9 · Mix), Couple only, Song; Bad girl and Girl Power (BR) get Captions (ideas from the Mac mini: Next / Edit / Remove / + Add my own / More ideas). Greyed choices say why on their card; no banners at the top. Post › Ready: one bank per group, each with its low-stock line (− / +); Post › Done grouped. 1378 tests on Node 24 and 22.

**7 Dec 2026 (branch `make-retro-look`, not deployed):** Make gets the Retro film look for Dialogue scenes (offered once the Mac lists `retro`), and Luke's rule: a Dialogue scene takes Love You with Sexy only (Touch Me for Sensual and Heartbreak). 1357 tests on Node 24 and 22.
- **Review by genre** (7 Dec 2026, Luke: "review by genre"): chips All · Romance · Drama · Female power · Girl Power (BR) · Other with counts over Review (only genres waiting; none when one); Approve all acts on the shown genre only; the pick is remembered and falls back to All when its genre empties. Items carry `genre` (`reviewGenre`). 1365 tests on Node 24 and 22.
- **Flow edits record their transition**: recipes keep `trans` (echo | none) and `trans_at` (beats), and the decision log keeps `trans`, so approvals can be learned per transition (the Mac mini's Smooth Echo, used at 1-2 soft cuts in about half the flow edits).

**6 Dec 2026 (late):** Social Farm Make › Downloads: paste a magnet link, MagnetDown on the Mac mini starts it and reports progress (see the first Live row). 1351 tests on Node 24 (1 date-based sample test fails on main too); Node 22 not run this time.

**7 Dec 2026:** Social Farm Pages round: nav Review · Post · Make · Pages · Styles (Today gone), one accounts list on Pages, Styles its own area (see the first Live row). 1343 tests on Node 24 and 22.

**Full picture:** [docs/HQ-FULL-HANDOFF.md](HQ-FULL-HANDOFF.md). It supersedes the "through PR #84 / 40 tools / 716 tests" lines below. Main is through PR #89 (47 tools, `bs-hq-v8`, 745 tests).

**21 Nov 2026: HQ v18 (Needs you cards, the bots' re-check fixes).** Cache `bs-hq-v18`, connector 1.18.0, 892 tests. Before it, **main was through PR #100 (19 Nov 2026).** 54 tools, 796 tests on Node 24 and 22, cache `bs-hq-v11`. Steve can log a boost. A boost's spend is that post's ad. Disputes are on Songs.

**Last updated:** 19 Nov 2026, by Cursor. Main is through PR #100 (Steve logs a boost). Earlier the same day: PR #99 (best post), PR #98 (Boosted spend) and PR #97 (Disputes). The blank-screen fix (#83), the phone look (#80), automation phase 1 (#79) and account health (#77) are live with it. Start with `docs/HANDOFF.md`.
**Tests:** 796, all passing on Node 24 and Node 22. **Connector:** 54 tools (`open_case`, `update_case`, `read_cases`). `log_growth` gained `boosts` on #100. Workspaces added `workspace` on `log_growth`, `record_spend`, `submit_income`, `releases`, `release_step` and on an action card, and `licence` on `release_step` for a Label cover only, so every bot refreshes. The phone look changes no option. Automation changed options on `my_day`, `send_message` and `post_update`. `log_growth` account-health fields are live from #77. Claim fields are on main from #73. The instagram tool's `post` and `song` are on main from #75.
No money amounts, payer names or account numbers in this file: the repo is public.

## Live (newest first)

| When | PR | What |
|------|----|------|
| 10 Dec | #208 deploy | **HQ › Phones: a log per phone** (what happened, how it was fixed, then, See the screen), sent by farm-link with the phone; a handle HQ had but never on the farm goes on it on the phone farm-link names (the iPhone 12's new TikTok). 1562 tests on Node 24 and 22. |
| 8 Dec | #181 deploy | HQ header without the BADSCANDAL HQ wordmark (Luke: "it just clutters the space"); the login keeps it. Phone: workspace switch row 1, range + buttons row 2. |
| 8 Dec | #180 deploy | **HQ v3 Liquid Glass** (designed with Fable): dot-grid canvas + aurora, three glass levels, floating pill header/bar/rail, white pill buttons, Geist type, light + dark; one CSS layer at the end of hq.html. Fixes the reel viewer's `.rc` rules laying Songs' Coming-up cards over the page. 1444 tests on Node 24 and 22. |
| 8 Dec | #179 deploy | **Social Farm round 3 + `social_farm`** (bots' suggestions): posts a day not set is amber (pill, header, Home line); Post › Waiting says "Taken by X · group · <SP time>", overdue from, Put back for a saved edit posted nowhere, platform filter; old Bad girl lines renamed; account health skips today's posts; connector `social_farm` (read only, every bot, netlify/lib/farmview.mjs), 52 tools. 1437 tests on Node 24 and 22. |
| 8 Dec | #178 deploy | **Flow edit 9:16 (full screen)** on Make (look `flowtall`, offered once the Mac lists it; not in Mix): job `frame: "tall"`, recipe `frame`, "Flow edit 9:16" in the job and recipe lines. Worker side live on the Mac mini (flow_build 9:16 window per shot on plan x, 1080x1920 + no-bars checks). 1436 tests on Node 24 and 22. |
| 8 Dec | #177 deploy | **Save to Photos, page side**: inside the HQ app with `HQApp.saveVideo === true` the Post card says "Save to Photos" and hands the file to the app (`saveVideo` pieces, answer `videoSaved`); saved = marked saved at once. The app side is built on Luke's MacBook. |
| 8 Dec | #176 deploy | **Social Farm › Post previews load like Review**: the Mac's first frame at once (`GET posts/<name>/poster`), clips on screen one at a time, muted loop, tap for sound. Save to camera roll in the HQ iPhone APP only offers Save to Files: the app needs NSPhotoLibraryAddUsageDescription (or a native save); its code is not on the Mac mini. 1434 tests on Node 24 and 22. |
| 8 Dec | #175 deploy | **Bot uploads round 2** (the bots' list for Accounts): São Paulo slots + reservations, a bot's take goes back after 2 h, upload_done released / video id / scheduled vs live / link check / TikTok sound, channel_access channel id / role / device, `report_issue` (red pauses uploads until Mark fixed; lost access, verify, warnings go to Luke), Accounts day line, short-by line, posted vs seen, issues; Social Farm Home lines. Connector 1.28.0, 51 tools. 1433 tests on Node 24 and 22. See docs/BOT-UPLOADS.md › Round 2. |
| 7 Dec | #174 deploy | Names: **Female power (English)** (was Bad girl) and **Female power (Brazil)** (was Girl Power (BR)) everywhere people read them; keys unchanged. Jobs never show the Mac's old "no unused <genre> film left tonight" / "Add films" notes (old jobs too). 1425 tests on Node 24 and 22. |
| 7 Dec | #172 + #173 deploy | **Save to camera roll** (iPhone: share sheet → Save Video; a failed or missing share sheet says why instead of quietly saving a file into Files; Android/computer download). **Bot uploads** (docs/BOT-UPLOADS.md): Laura (Grok) adds and confirms each account group's YouTube channel with `channel_access` (light in Accounts: green/amber/red/grey), then 4×/day `upload_queue` → downloads on her own computer via a signed 24 h link (`hq-get.html`, `/api/edits/botfile/...`) → uploads + schedules in YouTube Studio → `upload_done`; `upload_take` fills open slots from the bank. Accounts **Posts a day**; Laura's "not enough approved for tomorrow" line above the genre on Review and Post; a genre is locked in Review until a group handling it has a confirmed channel (409 `needs-youtube`). TikTok/Instagram built, off (`uploads.mjs ON`). Connector 1.27.0, 50 tools. 1424 tests on Node 24 and 22. |
| 7 Dec | #171 deploy | Review: faster previews (posters from the Mac, one at a time, no re-download, Safari probe without Drive) + Full screen with TikTok / Instagram / None overlay on Review and Ready cards (swipe between edits, Approve in two taps). Mac mini same day: posters + faststart check, and caption lines learn from 358 BR + 138 EN reference captions without copying them (worker 392bfaf). |
| 7 Dec | #170 deploy | Make › Girl Power: big swipeable photo preview with a faint line, filmstrip, One photo / Rotate between (2+ photos), sharper previews via worker `POST gp-preview`; Captions before Photo; the ideas request is followed again (Girl Power ideas never showed). Worker gp-photo-rotate deployed first. |
| 7 Dec | #169 deploy | Bad girl cards say **AI footage**, not "Storyblocks" (old edits recorded film `storyblocks`; `filmWords` / HQ `filmWord` map it). Mac mini same day: Girl Power text in **Advercase** matched to Luke's 3 reference videos (worker c54aea3, Instrument Serif fallback). |
| 7 Dec | #165 deploy | Downloads never seed: MagnetDown removes a finished torrent (files stay) and reports it once as done; HQ shows **Completed** (100%, no speeds or peers). Sample has no seeding card. |
| 6 Dec (late) | #162 deploy (Luke: "deploy anyrhing needed") | Tests only: the Waiting card's "ago" in `edits-banks-page` may be hours or days (the sample is pinned, the clock is real), so main's Tests run is green again. Site unchanged. |
| 6 Dec (late) | #161 deploy (Luke: "deploy") | HQ **Make › Downloads**: paste a magnet link (or an http(s) .torrent link) → `downloads/list.json` + doorbell ring; MagnetDown (torrent app on the Mac mini, worker key, `POST /api/edits/downloads/pull`) starts it within seconds and reports name, %, speeds, peers, seeds, ETA, state; Stop (asks first, files stay) and Clear; "MagnetDown open" light (called in the last 90 s). No Drive. `netlify/lib/downloads.mjs`, `tests/edits-downloads.test.mjs`. |
| 7 Dec | deploy (Luke: "lets work on improving the 'pages' section now do the same thing") | HQ **Social Farm Pages round**: Today removed (bots' cards → top of Review, the default); Pages = one list of fan pages + accounts recorded by hand (matched by handle, no migration), cards with health per platform and last-30-day numbers, one Add form (Gets our edits / Track only), one Team list; Styles its own area (stock meter, low-stock −/+ on the card, How it's learning). Server: edit/retire a recorded account, Record a post can create the account (HQ only, validated first), retired accounts refuse posts. 1343 tests on Node 24 and 22. |
| 6 Dec | deploy (Luke: "go ahead and do it all on your own deploy it") | HQ **Social Farm UI overhaul**: the Farm's own bottom bar / rail (Today · Review · Post with Ready · Waiting · Done · Make with Jobs underneath · Pages), Farm-only visual system (status tokens, four button tiers, left-edge status), plain words, review cards show song · film · mood, Mark posted is the main Waiting button, jobs sorted with Make again on a failed one, header extras hidden in the Farm. **Approve → Ready to post at once** (no 11-minute wait); undo takes it back out, refused once someone took it. BADSCANDAL and Label unchanged. 1336 tests on Node 24 and 22. |
| 6 Dec | deploy (Luke: "deploy") | HQ **Make: Female power, Flow edit, Girl Power (BR)** on the Mac mini. Female power genre + Bad girl (stock, B&W, Sexy only so Touch Me can't be picked, 10 s). Flow edit (`movie-flow`, 16:9, 37 s, review cards wide). Girl Power (BR) (`gp-line`, family "Girl Power (BR)": no song, no mood, Português only, 6 s, silent; the review card shows the line and the post caption; recipe keeps `post`, 300 chars). Each shows "Coming soon" until the Mac's poll lists `badgirl` / `flow` / `girlpower`. Supersedes PR #154. 1328 tests on Node 24 and 22. |
| 3 Dec | make-overhaul (PR open) | HQ **Make overhaul**: the mood comes first and limits the songs (`netlify/lib/moods.mjs`: Love you = sensual/sexy, Touch Me = heartbreak/sensual; no entry = can't be made), then Genre (Romance/Drama), Edit style (Dialogue scene; Song only · lyric captions, shown "Coming soon" until the Mac lists `lyric`), its options, How many, Made by, with a pinned Make bar. The server refuses off-vibe pairs from new and old pages; jobs carry `songMoods`; the Mac's red/yellow job notes show on Jobs. Not merged. |
| 3 Dec | #149 | HQ Edits › **Ready to post**: no bot ever posts. The Mac mini uploads each approved, final edit into HQ (worker key, `upload/begin|chunk|commit`, 3 MiB pieces, sha256 re-checked), stripped of every tool/AI tag; Luke downloads it on his phone (pieces joined in the page, share sheet → Photos, else a plain download, file name `VID_<date>_<time>.mp4`), says "Saved to your phone? Yes" (2-minute Undo), then HQ deletes it and moves its Drive files to `3 Used/<song>/`; `usedAt` reaches the Mac's decisions. Make = Song · Style type (Romantic) · Language · How many · Made by. Contract: mac-worker/READY-TO-POST.md (Luke's Mac). |
| 30 Nov | #142 | A cleared notification stays cleared when a number in it moves (Laura's day count, the cap's spend); it comes back only when its words change. Old clears carry over. 1111 tests. |
| 30 Nov | #141 | Batch: Home's release card shows the release's own artwork; clearing an alert clears it on every device; charts site-wide (smooth lines, read any point, the period before dashed, one "vs previous" rule); instant date-range switching from kept days + Yesterday; HQ reloads itself when a new version is live (not while typing). Supersedes #138–#140. 1110 tests. |
| 30 Nov | #136 | HQ speed: boot asks only Home's data (board + data, then instagram + overview); Home draws from kept copies at once and as each answer lands; Pages, Farm/Label, Edits and Profiles images load on their tab; Edits previews only on screen; duplicate requests gone; scripts preloaded; the service worker opens its cache once. Server: parallel reads, one read per file per request, finished-day visit index, packed JSON, Server-Timing. 1055 tests. |
| 29 Nov | #135 | Songs and Upcoming are one Songs tab: one card per song for its life (Coming up → Out), disputes as a red line on the song's card, monthly listeners and the disputes section gone. Released is confirmed by a bot (`mark_released`, Spotify track link) or Luke's button, else "Not confirmed out yet" + a Home note + one chase. Bots fill every un-owned pack field. Tabs Home · Songs · Pages · Team · Profiles. Connector 1.25.0. 1007 tests. |
| 29 Nov | #134 | Home: Questions for you, Notifications (✕ / Done; missed duties are notifications that clear themselves), follower stats + Spotify monthly listeners, Best post right now; red number on the Home tab. Growth & Fans and all fan features gone. Ads folded into Pages (live dot in the picker, ad spend per song, total + cap at the bottom; Meta events health and Bots & you gone). Profile images are public download links for the bots. Connector 1.24.0. 975 tests. |
| 28 Nov | #133 | HQ motion: the CRT wordmark is gone (clean static wordmark); tabs glide in with cards rising one after another, the nav pill slides, sheets spring, buttons give on press; numbers roll like a counter on first show and on change; charts draw in with a glowing newest point, follower charts start near the numbers; an answered card ticks and folds away; Upcoming bar fills, Radar days flip, release-day edge; disputes highlight slides. Cache `bs-hq-v21`. No reduced-motion fallbacks on HQ (Luke). 926 tests. |
| 28 Nov | #131 | Upcoming: one card per song (cover, date, one pill, one Next line, a T-21 bar, Release Radar countdown, asset chips), the problem said once, colours with icons, steps in pipeline order, 44 px taps, the header hides on scroll; Copy from a previous song, genre/language pick lists; Atlas's two optional Spotify steps (connector 1.23.0). |
| 28 Nov | #130 | No zoom on the phone (viewport, gestures, 16 px fields); Upcoming no longer stops Team drawing when the sheet answers first. The iPhone app's zoom lock is on HQ-App branch `no-zoom`, not installed yet. |
| 28 Nov | #132 | Social Farm simpler: a rejected edit gets a red border (approved green); Edits = Review, Make, Jobs (Stock gone, Scores folded into Review as "How it's learning"); Make is movie dialogue edits only (song, how many, tone, genre with romance first, language); cards say film · tone; Social Farm opens on Edits; Farm shows Numbers first, forms behind + Add account / + Add post. Approving moves only the video to 2 Approved/<song>/ (preview + recipe to 8 Machine files/approved/). Each decision logs film, scene, tone, caption, song-part time and lengths for learning. 852 tests. |
| 27 Nov | #129 | Social Farm › Edits: Make offers "Dialogue scene" with Tone (Mix / Heartbreak / Sensual) and Footage (Romance films / TV shows / Everything); Review taps mark the card at once (green border on Approve), only that card redraws, a failed save puts it back; reject reasons add Too dark and Something else (typed note, 200 chars, in Scores › Your notes). The cloud worker (Cloud Run job `edits-worker`) is connected: Make renders in the cloud into 1 Review. 845 tests. |
| 26 Nov | #128 | HQ opens faster: the last good copies are drawn at once ("updating…"), versioned scripts come from the phone's copy (cache `bs-hq-v20`, page waits 3.5 s at most), the sheet answers from a copy up to 15 min old and is read again in the background (bots still wait for a fresh read), one Google token, the board reads side by side with `Server-Timing`. Upcoming covers come from each release's Artwork link (Dropbox, Drive file, or a Drive folder shared with the service account), kept once on the desk at `/api/staff/artwork/<token>`; a link that can't be opened says why on the card. `song_page` with no cover uses the Artwork link. 837 tests. |
| 25 Nov | #127 | Social Farm › Edits: review, approve/reject (reason, 10-min undo) and make lyric edits from the Drive folder; Jobs, Stock, Scores. Needs the Drive folder shared + `EDITS_DRIVE_FOLDER_ID`. Cache `bs-hq-v19`. |
| 25 Nov | #126 | Team clean-up: Ledger and Sheet off Team, counts, the check and the chase (`offHq`; their my_day still answers); money and Content ID wording dropped from duty and card text; no money ask or off-HQ ask on Needs you; Luke's call on the month's cap (Ads cap card, Luke only, this month only): amber, no 750/900 alerts, the bots report only. 804 tests. |
| 25 Nov | #125 | Needs you tidy: Done on a Nova task card works and holds until the task changes; money tasks and bot card lines older than 2 days are off Needs you; no Messages tab (`#messages` lands on Needs you, "You answered" folded there); Waiting on others moved to Team. 794 tests. |
| 24 Nov | #124 | Ads per song: total ad spend on top (with the month's cap), then each song (tap: spend by platform, taps, cost per tap, its ads, Return not logged yet), Meta events health at the bottom. |
| 24 Nov | #123 | Ledger and Sheet no longer use HQ: only my_day, which sends them to badscandal books and to Alfred. Connector 1.22.0. |
| 24 Nov | #119 | Header: Sources is one clean pill; the range has All time instead of This month; Night quiet removed. |
| 24 Nov | #117 | Profiles: a ring is green only after the bot checked the real profile after Luke's upload; yellow = can't log in or one image not his, red = photo and banner not his; the ring shows the bot's screenshot; tap a ring for the reason, Try again (to the bot) and Open the platform. Connector 1.21.0, 43 tools. |
| 24 Nov | revert | Back to the original fonts (Instrument Serif titles, Figtree body, DM Mono labels) and normal-case link buttons: #121, #118 and #116 undone, hosted SF Pro files removed. |
| 24 Nov | #121 | Home page Stream and Follow buttons in lowercase (spotify, apple music, ...), CSS only. |
| 24 Nov | #118 | SF Pro self-hosted (assets/fonts, Latin subset, 10 woff2 files, Luke holds the licence) so Windows and Android also get SF Pro; Apple devices still use their built-in copy and download nothing. |
| 24 Nov | #116 | Public site font: SF Pro (system stack) for titles, body and labels; the wordmark and stream number stay Archivo. HQ untouched. |
| 24 Nov | #115 | HQ hands its stored money to badscandal books: `GET /api/staff/money-export` (Luke's login only, read only), one JSON file to import on the books site. |
| 24 Nov | #114 | Rights and Money removed from HQ (Revolut reader, income tools and pages gone; ads and spend stay); Claude off the desk (rounds switched off, no new notes to Claude); Disputes off the bar, Songs on the phone bar in Money's place. Connector 1.20.0, 43 tools. |
| 23 Nov | #113 | Songs › Disputes: "The full note" looks tappable; each case says the issue and what the bot has to do next (never "waiting on bot"); Resolved says what each case was about and how it ended. Cases gain `issue` and `outcome` (connector 1.19.0). |
| 23 Nov | #112 | Upcoming trimmed: no next-6-weeks list and no Spotify pitches tile; Spotify for Artists shows only a song that skipped Upcoming; the distributor's history is the day, one word, and a reason only for a rejection (no brackets). |
| 21 Nov | #110 + #111 | Profiles: Luke uploads one photo and one banner. Green = the platform uses his upload, red = an issue (the bot makes an AI version exactly like his for a wrong shape or size), with issue cards and a reply to the bot. A small master is a bot job, not a question. |
| 21 Nov | #108 | Needs you cards: one short question with Yes / No / Reply. The email (To, CC, Subject, body) opens only on Reply and can be edited. Asks have a reply box and Done (`POST /api/staff/need`, Luke only). T-32 and a step waiting on his yes are on the one list. No Salvation line. The bots' v17 re-check and Forge's 23 items fixed or skipped with a reason (issue #5 comment). Connector 1.18.0. Cache `bs-hq-v18`. 892 tests on Node 24 and 22. |
| 19 Nov | #100 | Steve logs a boost on `log_growth` (`boosts`: post link, ad id, amount spent, currency, active or paused). Stored on that day's growth row. Not `record_spend`, and not added to the cap. The account day total is not that boost. Still 54 tools. Cache `bs-hq-v11`. |
| 19 Nov | #99 | A Reel logged only as the day's best post is a boost when the ranking or an ad names it. A ranking spend with no per-ad scope says spend not read since boost started. No new tool. |
| 19 Nov | #98 | Boosted spend is that post's own ad, or a spend row that names the post. The read time is shown next to it. A read from before the boost says spend not read since boost started. The account day total is not used. Cost per engagement uses that post's likes, comments, saves and shares. A missing side says not reported. `read_growth` returns `boosts`. No new tool. Cache `bs-hq-v11`. |
| 19 Nov | #97 | Disputes on Songs. Bots open and update a case (`open_case`, `update_case`, `read_cases`). Luke confirms, ignores, or writes his own response. A case waiting on him is in Needs you. A Content ID claim on Rights can become a case. Rights stays and links to it. 54 tools. Cache `bs-hq-v11`. |
| 18 Nov | #90 | Handoff fixes. One "waiting on you" list: the phone's "N need you", Today's line, the app badge, push alerts and the `needs_you` tool say the same number (messages, Spotify questions, Yes/No/Edit cards, red accounts). Alerts are "to check". Read-only tools no longer write or message. The read marker never marks a message the bot was not given. Spotify health says tracks. `netlify.toml` names `song-geo.js`. CI on Node 22 and 24. Upcoming and Money tidied from Luke's screenshots (no raw timestamps, spaced buttons, no ids on his page). Needs you: no platform stat blocks (on Growth & Fans now), no RouteNote email card, post pictures on the Monday pick. Still 47 tools. Cache `bs-hq-v9`. |
| 18 Nov | #84 | HQ workspaces. A switch for BADSCANDAL, Social Farm and Label. The last choice is remembered on the device. Farm pages and Label covers, spend and payouts stay off the official numbers and the USD 1,000 cap. Needs you cards work inside Farm and Label and do not show on the BADSCANDAL list. Label is covers only, starting with UK garage. A Label cover's steps are licence, then upload, then pitch. Drop's upload stays blocked until the licence is licensed. Only the Licence bot or Nova can mark that step. HQ does not take payment. Official releases have no licence step. Still 40 tools. `hq-workspaces.js` shares the content hash and is in the precache. |
| 18 Nov | #83 | Blank-screen fix. One content hash on every HQ script. The service worker gives up after 8 seconds and still takes control. A page that never paints shows Try again and Reset app. Cache name `bs-hq-v7`. |
| 18 Nov | #80 | Phone look. One received total per currency. The home keeps the Needs you header, one-tap Yes / No / Edit cards, quiet hours, Waiting on others, and the account-health dots. A missing number says not reported. Still 40 tools. No option changed. |
| 18 Nov | #79 | Automation phase 1. One-tap cards, Waiting on others, scheduled site, cap, release-day and month checks, and the Monday draft. Desk push stays empty until Luke pastes an address. Still 40 tools. `my_day`, `send_message` and `post_update` gained options, so every bot refreshes. |
| 18 Nov | #77 | Account health. One green / watch / red per official account, from numbers already on the desk. A red item goes on Needs you. The daily job (10:30 São Paulo) messages the owning bot only when it changes. Still 40 tools. `log_growth` records the check. HQ does not call Meta or Instagram for this. |
| 18 Nov | #76 | Money counts once, when it lands in Revolut, in payments, month_check, income_status and the briefings. A route sums every link. A gap with no source is short, unexplained, never a fee. A rate is kept only when Revolut recorded it. `close_month` needs month_check ready and an https evidence link. No new tool. |
| 18 Nov | #75 | Round-2 fixes from the bots' re-test. Pre-HQ packs, Canvas steps, schedule lines, lyrics blockers, signed-out lines, Instagram ranking and the 20-minute read cache, song links on posts, preflight flags, and `song_pages` reporting each page. Still 40 tools. |
| 18 Nov | #73 | L5 watchers. RouteNote email says not connected until Luke signs the site into that inbox, read-only. Verse gets one desk note on the release day (São Paulo). Content ID claims are only what Laura records with `log_growth`. No new tool. HQ does not email anyone. |
| 18 Nov | #71 | L1 and L9. Expected money, and what each payout route cost. A statement is the expected row. A fee is shown only when sent and landed are already the same currency. A currency change says "not enough data". No new tool. |
| 18 Nov | #70 | Phone HQ. Needs you opens first. Money shows what landed in Revolut on its own line. Payable, and money still in Wise or PayPal, are smaller and never added in. |
| 18 Nov | #69 | Connector bug fixes from the bots' read-only test. Still 40 tools. Ads untouched. Stored amounts untouched: a Wise or PayPal row already counted at Revolut is "moved to Revolut" and is not counted again. Ranking floor is 1,000 views, and a boost shows its spend, engagements, cost per engagement and the numbers from before the ad. `read_guide` matches the live desk. Card digits, account digits and raw ad-account ids are hidden in tool output. |
| 18 Nov | #67 | L4: per-song profit. Money › Per song, and one line on each Songs card. Royalties by store next to ad spend that names the song, and the release date. Anything without a song says "not linked to a song" and is not added in. No new tool. |
| 18 Nov | #66 | L3 fan inbox, part 1. Growth & Fans shows comments asking the song's name or where to listen, and people who comment on more than one post. "Needs your reply" is for Luke. HQ never replies. No extra Instagram call. The two accounts Luke named are never shown. |
| 18 Nov | #65 | Release cards: a sent Spotify pitch is not under Your approvals (it shows on the pitch line). Take it back only next to a real approval, and it names it. Red is only a failure. A step waiting on a date, on Luke, or on a decision he made stays calm and is not a warning. "Sent N days before release" is amber. |
| 18 Nov | #64 | L12: Profiles. One section for the profile photo and the banner on every official platform: the current image and the day it changed, the size rule (or "Rule not set"), a new image waiting for "Yes, correct", then the owner uploads it by hand. Atlas (the music stores), Laura (YouTube), Steve (Instagram and Facebook), Kevin (TikTok). X has no owner yet. The `profiles` tool. HQ never logs in and never changes a platform. |
| 18 Nov | #63 | L7: pitch tracker. Each upcoming and recent song shows not pitched, pitched with the day, or missed. Warns from 14 days out (Spotify needs the pitch 7 days before release). Two-week pitch slots on Upcoming. Atlas records the day and editorial playlists with `pitch_log`. HQ never pitches. |
| 17 Nov | #61 | L8: asset checker. `preflight` checks a cover, Spotify Canvas, Spotify header or YouTube banner against that platform's rule; a Canvas link that isn't MP4 or JPG shows on the release card. Atlas and Laura have the tool. |
| 17 Nov | #55 | B4: the Instagram reader (read-only): key pasted once in HQ (Growth & Fans › Connect Instagram), renewed weekly; followers to the desk, post numbers at 6 h / 1 day / 1 week, comments, countries; `instagram` tool for Steve and Kevin. B1 and B5 marked not needed (Luke). |
| 17 Nov | #56 | B4: the Facebook-login route (Meta blocks linking the Instagram-login app to the business portfolio): HQ takes a Facebook key and keeps only the Page's key, which doesn't run out. Safety brake: a Meta rate limit pauses Instagram reads for a day; a block, restriction or refused key stops them until a new key is pasted. A normal hour is at most 3 read calls. |
| 17 Nov | #57 | Fix: HQ and both HQ apps wouldn't open after #56 (an apostrophe broke js/hq.js). New test `tests/js-syntax.test.mjs` parses every browser script, so a broken script can't ship again. |
| 17 Nov | #58 | Instagram: the Badscandal Page is reached through the business portfolio (empty /me/accounts), so HQ reads the known Page (101630812698451, env FB_PAGE_ID overrides). If Meta won't hand over the Page's key, HQ keeps the pasted key and shows when it expires (about 60 days). "Not linked" only when the Page itself has no Instagram. |
| 17 Nov | #59 | L6: HQ's Pages tab opens with one tile per song page: live or not (with GitHub's reason when a change failed), what the button does, people and Spotify taps, whether Meta is receiving that page's events, and the home card. Meta health records now note their page (old records have none). |
| 17 Nov | #60 | L2 adapted: "What engages best" in HQ › Growth & Fans › Instagram and the instagram tool (Steve, Kevin, Forge): posts ranked by engagement per view at the same age (1 day), our own accounts' comments left out, saves + shares and follows per view, each boosting ad's spend and cost per engagement (read-only, hourly), numbers before the ad, older posts read once, "Needs a reply". Nova manages the "our accounts" list (our_accounts add/remove with a reason, logged; HQ shows it). |
| 17 Nov | #54 | A8: log_growth Spotify `monthly_listeners` / `brazil_listeners`, a "Spotify monthly listeners" card on Songs · B3: HQ records Meta's daily spend on the desk itself (hourly, read-only) |
| 17 Nov | #53 | A7: `close_month` locks a ready month (snapshot, received, evidence); later changes old → new in month_check and a CSV under Money |
| 17 Nov | #52 | A6: pre-flight checks (artist exactly "badscandal", links to badscandal.com/<song>, WAV/JPG-PNG, cover size) on cards, in the release tools and the `preflight` tool |
| 17 Nov | #51 | A5: "The next 6 weeks" in Upcoming › Planning; `six_weeks` in the releases tool for Nova and Claude |
| 17 Nov | #50 | A4: automatic chasing: one reminder per late duty or release step, Nova told 2 h later |
| 17 Nov | #49 | A3: recommendations on questions waiting on Luke (`recommend`, send_message `recommend`), shown on the card, the recommended option marked |
| 17 Nov | #48 | Song-page builds (A2): a failed build tells the bot that asked "Not done: <step>: <why>" (song_pages + hourly); only the song-page checks (`npm run test:song`) can block a page, every other test runs after it is live and reports to Claude; reports on the `song-builds` branch, read with no key |
| 17 Nov | #47 | HQ UI bugs (A1): Sheet deadlines shown as written (no more Invalid Date); page bottom follows the phone bar; More no longer logs out on a second tap, and the login says why it appeared; no "on time" next to a warning or blocked step; growth "in N days" with under a week of readings |
| 17 Nov | (song_page job) | badscandal.com/loveyou published by GitHub's song-page build (first real run; cover checked) |
| 17 Nov | #44 | Release page per song; Spotify Canvas field + Atlas step; ad plan field; "released before HQ" mark; missing pipeline steps added; `roster_card` for Nova; Revolut clears "not connected" when any account reads; "Kevin (TikTok)" = Kevin; log_growth channel/Shorts views |
| 17 Nov | #45 | Revolut reader's own call timer (Node 22 cancelled 12 bank tests and stopped the /loveyou build) |
| 17 Nov | #43 | Money: one entry per payment, counted when it lands in Revolut; Wise/PayPal only confirm; `link_transfer`; `month_check`; payments count in the month they arrived; bots ask Luke when unsure; tool-list version in my_day |
| 16–17 Nov | #39–#42 | Revolut 90-day look back; `payments` tool with ids; `fix_payment` source / paid_by; royalties = self-releases, label deals, publishing |
| 16 Nov | #36–#38 | Webmaster: upload_cover, song_pages, home card; Money simpler (one received total, main sources green/red) |
| 16 Nov | #33–#35 | Bots propose songs (Luke confirms); song pages built by GitHub; Revolut last-4 digits |
| 16 Nov | #34 | Round 3: received-only money, one pitch per 14 days, ads made with Luke after release, YouTube on release day |

## Waiting on Luke

- **Instagram:** connected 17 Nov (Luke pasted the key; it works). Watch the first hourly reads: post numbers at 6 h / 1 day / 1 week, comments, countries. If the Page's key wasn't handed over, renew the key before the date HQ shows (about 60 days).

- B2 (YouTube Analytics, one Google sign-in) if Luke wants it; B1 and B5 are not needed.
- On-hold decisions H1–H4 in the roadmap (ads kill switch, posting, fan capture).
- Who "Luka" is in the split-ledger request (L11).
- Answers the bots are waiting for go through Nova; they are not tracked here.

## In flight

- **Laura's YouTube push goes out the minute both apps are up** (11 Dec 2026; Luke: ping her straight away). Release time is the minute TikTok and Instagram are both confirmed. Farm sync sends the Desk push in that request; the job also runs every minute. Gap 10 minutes. Still 08:00–23:30 Irish time, 3 a day per channel, one re-push after 30 minutes, then red. An edit already waiting, with no push yet, is pulled forward to now. Connector 1.32.0, still 55 tools. 1682 tests on Node 24 and 22.
- **HQ Edits: cancel a job** (branch `hq-cancel`, NOT merged, NOT deployed, 2 Dec 2026; Luke 2 Dec 2026: "add the option to cancel edits, if we trigger the wrong one"). Design: `mac-worker/CANCEL.md` + `CONTRACT.md` §12 on Luke's Mac (outside this repo). `POST /api/edits/cancel {job}`: Luke only (login cookie + same origin; the worker key gets 401; `?sample=1` saves nothing; needs no Drive, works without `EDITS_WORKER_MODE`). `waiting|queued|claimed|rendering` -> new final state `cancelled` (`cancelledAt`, `stopping`, later `stoppedAt`); `done|failed` -> 409 `code:"finished"`; a second cancel -> 200, nothing written; unknown -> 404. A job a Mac worker holds is `stopping` and stays in `worker/queue.json` `held` (the doorbell rings, `why:"cancel"`, empty body, never awaited); anything else leaves the queue. Poll answers gain `cancel: [ids]` (its own held stopping jobs; not `resume`d) and claim nothing while it is non-empty; the claim branch never drops a stopping held id; the sweep drops a cancelled id left in `waiting`. Status on a cancelled job: `state|done|error|note` -> 409 `{"error":"That job was cancelled.","code":"cancelled"}`, nothing saved; `{job, edits}` alone is saved; `{job, stopped:true}` is the Mac's ack (`stopping:false`, `stoppedAt`, leaves `held`); an ack on a job that isn't cancelled writes nothing. `finished()` now counts `cancelled`. Jobs card: "Cancelling… the Mac mini is stopping it" / "Cancelled · the Mac mini stops it when it is back" (Mac quiet 10 min) / "Cancelled" (+ " · N edits already in Review"), grey outline; open jobs get a Cancel button with an inline confirm ("Cancel this job? Edits already in Review stay." Yes, cancel / Keep it), then the jobs are read every 2 s for 30 s. Sample has one cancelled job. Script content hash recomputed. Tests: `tests/edits-mac.test.mjs` (16 new). 1155 tests on Node 24 and 22. The Mac side (kill the job's sessions, stop delivery before the mp4 lands, purge the outbox, ack) is a separate worker change; either side can ship first (an old worker treats the 409 as "finished"). **Waits on Luke:** "deploy".
- **HQ Edits: the Mac mini worker, Plan 1 "Doorbell"** (PR #146, LIVE 2 Dec 2026 at 744c005; Luke 2 Dec 2026: "lets go with plan 1"). The Mac mini can make the edits instead of the cloud. Contract: `mac-worker/CONTRACT.md` on Luke's Mac (outside this repo). Worker routes, all on the worker key and checked BEFORE the login: `POST /api/edits/poll` (heartbeat in `worker/beat.json`; its own unfinished job back first with `resume:true`, else claims the oldest waiting job stamped `for:"mac"` through `mutate()`, one winner, one job per worker; `sweep` repairs `worker/queue.json`; answers `{ok, mode, job, resume, lastDecisionAt, pollMs: 30000, now}`), `GET /api/edits/decisions?months=1..3` (newest first with `name`, `model`, `ref`, `job`, `final`), and `POST status` now refuses (409, nothing saved) a `state`/`done`/`error` for a done or failed job, moves `claimed` to `rendering`, sets `beatAt` and `note`. Netlify env: `EDITS_WORKER_MODE=mac` (Make never calls Cloud Run; job stamped, queued; estimate `max(30, 15n)` minutes on the Mac mini; unset = exactly today) and `EDITS_WAKE_URL` (`https://ntfy.sh/<32-64 char topic>`: rung after Make, decide and undo with an empty body, 1.5 s timeout, through `context.waitUntil`; result in `worker/wake.json`; a failed ring never fails anything). Job gains `model` (`opus5` default, `fable5`, `half`; bad = 400 "Made by: Opus 5, Fable 5 or Half and half."), `for`, `worker`, `claimedAt`, `beatAt`, `attempts`, `note`; new state `claimed`; words "Waiting for the Mac mini" / "Mac mini picked it up" / "Mac mini working: 3 of 10" / "Mac mini stopped answering" (10 min without a poll, worked out, never stored). Recipe keeps `model`, `ref`, `job`; the decision log and `worker/signal.json` (`lastDecisionAt`) follow. Page: Make shows the Mac mini light (offline after 90 s), "Made by" (Opus 5 ticked), Claude's login warning at 7 days or fewer, jobs re-read every 2 s for 30 s after Make; Review checks each minute and offers "N new edits · tap to load" (cards stay blind: no model); How it's learning gains By model, By reference, By film. Sample shows a made-up Mac mini. Tests: `tests/edits-mac.test.mjs` (25 new). 1139 tests on Node 24 and 22. **Waits on Luke:** the Netlify values (`EDITS_WORKER_TOKEN` fresh key, `EDITS_WORKER_MODE=mac`, `EDITS_WAKE_URL`) for the preview dry run, then "deploy"; the Mac starts reporting to the live site only on his "go".

- **HQ Edits: reject with typed reason only** (branch `hq-reject-text`, NOT merged, NOT deployed, 2 Dec 2026; Luke 2 Dec 2026: "remove all the options for why we reject it we must only type why"). Reject opens one box, "Why? (be specific: which moment, what's wrong)", and can't be sent with fewer than 5 characters (server 400: "Say why you're rejecting it: which moment, what's wrong. A few words at least."); no preset buttons anywhere. Note cap 200 -> 1000. Approve stays one tap; "Approve with a note" opens an optional "What did you like?" box. A new reject is stored with `reason: "note"` (an old page's preset is ignored); old rows (timing, clip, dark, text, vibe, repeat, other) still read and count under "Why rejected (before typed reasons)"; Your notes lists both choices (✓/✗). `GET /api/edits/decisions` keeps its row shape (reason + note). Overview drops `reasons`, adds `noteMax`/`noteMin`. Script hash recomputed. The Mac's learning (`mac-worker/learn/learn.py`, `worker/jobs.py`, `worker/deal.py`, briefs) reads the typed note (old codes still readable). 1142 tests on Node 24 and 22. **Waits on Luke:** "deploy". **For Nova:** nothing for the bots to do; Luke's reject reasons on Edits are now his own typed words.
- **HQ Edits: the Mac mini worker, Plan 1 "Doorbell"** (branch `hq-mac-worker`, NOT merged, NOT deployed, 2 Dec 2026; Luke 2 Dec 2026: "lets go with plan 1"). The Mac mini can make the edits instead of the cloud. Contract: `mac-worker/CONTRACT.md` on Luke's Mac (outside this repo). Worker routes, all on the worker key and checked BEFORE the login: `POST /api/edits/poll` (heartbeat in `worker/beat.json`; its own unfinished job back first with `resume:true`, else claims the oldest waiting job stamped `for:"mac"` through `mutate()`, one winner, one job per worker; `sweep` repairs `worker/queue.json`; answers `{ok, mode, job, resume, lastDecisionAt, pollMs: 30000, now}`), `GET /api/edits/decisions?months=1..3` (newest first with `name`, `model`, `ref`, `job`, `final`), and `POST status` now refuses (409, nothing saved) a `state`/`done`/`error` for a done or failed job, moves `claimed` to `rendering`, sets `beatAt` and `note`. Netlify env: `EDITS_WORKER_MODE=mac` (Make never calls Cloud Run; job stamped, queued; estimate `max(30, 15n)` minutes on the Mac mini; unset = exactly today) and `EDITS_WAKE_URL` (`https://ntfy.sh/<32-64 char topic>`: rung after Make, decide and undo with an empty body, 1.5 s timeout, through `context.waitUntil`; result in `worker/wake.json`; a failed ring never fails anything). Job gains `model` (`opus5` default, `fable5`, `half`; bad = 400 "Made by: Opus 5, Fable 5 or Half and half."), `for`, `worker`, `claimedAt`, `beatAt`, `attempts`, `note`; new state `claimed`; words "Waiting for the Mac mini" / "Mac mini picked it up" / "Mac mini working: 3 of 10" / "Mac mini stopped answering" (10 min without a poll, worked out, never stored). Recipe keeps `model`, `ref`, `job`; the decision log and `worker/signal.json` (`lastDecisionAt`) follow. Page: Make shows the Mac mini light (offline after 90 s), "Made by" (Opus 5 ticked), Claude's login warning at 7 days or fewer, jobs re-read every 2 s for 30 s after Make; Review checks each minute and offers "N new edits · tap to load" (cards stay blind: no model); How it's learning gains By model, By reference, By film. Sample shows a made-up Mac mini. Tests: `tests/edits-mac.test.mjs` (25 new). 1139 tests on Node 24 and 22. **Waits on Luke:** the Netlify values (`EDITS_WORKER_TOKEN` fresh key, `EDITS_WORKER_MODE=mac`, `EDITS_WAKE_URL`) for the preview dry run, then "deploy"; the Mac starts reporting to the live site only on his "go".
- **Sample: ad spend on the 1st of the month** (PR #145, LIVE 1 Dec 2026): on the 1st every made-up Meta day in `/hq?sample=1` fell in last month, so the sample's cap read 0 and `tests/mcp.test.mjs` failed on main (date only, not a code break). The sample now spends USD 38 today when the month has no Meta day yet (`netlify/lib/hq-sample.mjs`). Sample only: real numbers untouched. 1114 tests on Node 24 and 22.
- **Edits: Couple only** (PR #144, LIVE 1 Dec 2026; Luke 1 Dec 2026: "a lot of the videos make no sense, sometimes it's just talk with friends"). Make gets a "Couple only" tick box at the bottom, ticked by default; the job carries `couple` (scene styles only; missing = on) and its card says "Any scene" when it's off. The renderer (Badscandal/badscandal-edits cdd4c74+, cloud image worker:cdd4c74; 94 of 410 scenes pass the story check) uses only scenes with both of the film's couple in them, skips scenes that failed the story check (story.json per film), ends a scene on its last complete line when it ran past its point, and keeps the song part inside the scene (no close-ups from across the film). 1114 tests on Node 24 and 22.
- **Edits: a finished job is outlined green** (PR #143, LIVE 30 Nov 2026; Luke 30 Nov 2026: "when jobs are completed i want the Jobs [card] to be green ... around it"). On Edits > Jobs a Done job card gets the same green border and glow as an approved edit, and its "Done: N edits" line turns green (`.edjob.done`). 1112 tests on Node 24 and 22.
- **Cleared stays cleared when a number moves** (PR #142, LIVE 30 Nov 2026): a cleared notification only comes back when its words change, not when a day count or a spend amount moves.
- **Edits: Full screen look** (PR #137, LIVE 30 Nov 2026; Luke 30 Nov 2026: "make sure the edit machine in the cloud knows how to edit in that style"). Make gets a Look choice: Dialogue scene / Full screen / Both (`styles: ["movie-dialogue"]`, `["movie-glow"]` or both, taking turns). `movie-glow` (renderer Badscandal/badscandal-edits, `edits/glow.py`): the scene fills the 9:16 screen, words glow mid-screen 1-4 at a time, the song part cuts on the beat, every frame checked for a face. Like a dialogue scene it is about 30 s and takes tone + footage (`SCENE_STYLES` in netlify/lib/edits.mjs); its card line adds "Full screen". Also fixes the old "3 Posted" comment (the folder is "3 Used"). Rebased on #136; 1057 tests on Node 24 and 22. The cloud worker already renders `movie-glow` (image worker:7e26075, 30 Nov). Nova told: bots post Full screen edits like any other, from 2 Approved.

## Next up

- Workspaces (#84), the blank-screen fix (#83), the phone look (#80), automation phase 1 (#79), account health (#77), the money-counting rule (#76), the round-2 fixes (#75), L5 watchers (#73), L1/L9 (#71), the first phone HQ (#70) and the connector bug fixes (#69) are on main. L3 part 2 is not built: a fan's country, and a ready reply he approves. HQ would still never send it. A later Profiles slice (reading an image from a platform) still needs his go, and HQ would still not log in.
- Still for Luke, not in #69: the public stream line ("as of September 2026"), where "Plugin store" sits on the home page, and checking pack genre and language against RouteNote's list.
- Still needs Luke: B2 YouTube sign-in, the on-hold decisions H1–H4, and L11 (who "Luka" is). B1 and B5 are not needed; B4 Instagram is connected.
- L10 still waits (it needs YouTube write access). L4 is live. Start any of it on his word.

## Known gaps / watch

- First live runs to watch: A4's reminders (hourly from 07:00), B3's Meta rows (hourly from 07:00; needs META_ADS_TOKEN valid), A2's build report (next song_page).
- A6 does not check the Musixmatch format yet (no written rule to check against).

- A2: the report step has never run on GitHub; the next real song_page build is its first test. If song_pages still says "no report from GitHub yet" after 15 minutes, look at the run and the `song-builds` branch.

- A1 sign-out: if HQ signs Luke out again, the login form says why (button, or which answer said "not logged in"); ask him for that line.
- A1 bottom bar: the overlap never reproduced in a phone-sized desktop browser; Luke checks on his phone.

- The bots' app keeps its own copy of the tool list: after a tool change they must reconnect.
- Old open PRs #1 (old visit counter), #5 (Instagram test, "do not merge"), #7 (HQ summary for LDashboard): not
  merged; ask Luke before touching them.
- The bots' private seed (`badscandal-hq`) and the HQ-App repo are only on Luke's Mac.
