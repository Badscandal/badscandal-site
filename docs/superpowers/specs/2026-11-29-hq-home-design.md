# HQ Home (29 Nov 2026)

Luke: "the needs you section should include sections from growth … needs you name can be changed to home,
notifications can show up as red on the home … and the number … questions from fans should be removed, any bots
missing daily duties should appear as notifications and not something i need to respond to … some things are not
questions so they should appear as notifications, not as questions … make it all make sense."
Then, approving the design: "questions for you should appear at the top firstly, should be questions and then
notifications. and then the stats and then the best post card thats already there. which should update often."

## Intent
Needs you becomes **Home**: one screen that says what Luke must answer, what he should know, and how the audience is
doing. Nothing on it asks for a reply unless it is a real question. Fans and the Growth & Fans tab go away.

## Home, top to bottom
1. Title **Home**; headline line `2 questions · 5 notifications` (each part rolls with HQNumbers); both zero:
   "You're all caught up".
2. **Questions for you · N**: only things he answers. The existing need cards (decision Yes/No/Reply, ask with Reply).
3. **Notifications · N**: one compact row each: a dot (red = something is wrong or missed, amber = heads-up), the
   line, who/when in small text, tap the line to open where it lives. A to-do note has **Done** (and **Reply** where
   the bot can take an answer); an information note has **✕**. Done/✕ use the existing answered-card motion
   (HQMotion.done) and the list redraws.
4. **Stats**: follower cards for TikTok, Instagram, YouTube (subscribers), Spotify, each with the big number, "Today
   +n · 7 days +n" and its chart (the Growth headline cards, moved), then a **Spotify monthly listeners** card (the
   Songs A8 card's numbers: big number, change, Brazil, logged day). Milestones stay just under the stats.
5. **Best post right now**: the card that was "Monday pick", renamed: the top ranked Instagram post and the runner-up,
   picture, rate, depth, cost per engagement when boosted. No Yes/No on it (Forge's Monday question, when there is one,
   is in Questions). One small line says how fresh it is: "Instagram read 25 min ago" (the reader's last read). It
   updates as often as the data does: the server reads Instagram every hour and re-ranks on every request, and HQ
   asks again on every 5-minute refresh. Nothing new is scheduled.
6. Below, unchanged: current release hero, You answered, Next 7 days, The rest of today (its "Needs attention" card
   is removed: those items are Notifications now).

## What is a question, what is a notification (server, `S.waitingOnLuke`)
Every item gets `group: "question" | "note"`.
- **question**: a bot message needing `decision` or `reply`; a Yes/No card (`card`); a `yes` a bot waits on; a
  `dispute`; a `spotify` song only he can name.
- **note**: any message **from HQ** (the duty chase "X still hasn't done …", whatever its `needs`); a bot message
  needing `action` (incl. Nova's "handle this"); `handle`/`task`; `signin`; `access`; `account` ("needs a look").
- Sorted questions first (decisions first, as now), then notes.
- **fan** items are gone (no `desk.needsReply`, no `fan:` keys).
- The duty chase's escalation message is resolved by HQ itself once that duty (or release step) is done, so its
  notification clears on its own.
- Clearing a note: messages via `/api/staff/resolve` (exists). Marks via `/api/staff/need` with `choice: "clear"`:
  records the mark in needs-done.json and sends **no** message to a bot (a Done on a to-do still tells the bot, as
  today). `a:` (account) keys may be marked too.
- The count stays ONE number everywhere: `board.needs.total` = questions + notes; `board.needs.questions` and
  `board.needs.notes` are added. Push, app badge, needs_you, my_day, briefings read the same list; their text says
  "questions" and "notifications" where it used to say "need you".

## Page-side notifications
The client alerts (`HQLib.attention`: cap, late release steps, sheet errors, quiet bots, late/blocked duties, Meta key,
ads with no taps) are notes too, shown in the same list after the server's, ✕ only. Clearing one is kept on this
device (localStorage) until its text changes. A client late-duty line is not shown when the server already has an HQ
chase note for that bot.

## The red number
A red pill with the number on the Home tab (phone bar and desktop rail): questions + notifications shown on Home
(after this device's clears). Hidden at 0. The page already posts its count to the app badge; it posts this number.
When HQ is closed the badge is the server's count (questions + server notes): it can differ by the page-side alerts.

## Removed
- The Growth & Fans tab (nav, More sheet, the `#growth` view). `#growth`, `#growth/…` and `#fans` open Home.
- Everything on it except the follower cards: What worked this week, post tables, TikTok/YouTube blocks, account
  rows, Boosted, Spark ideas, release countdowns, Fans, fan inbox, needs a reply, newest comments, countries.
- The account dots row on Home (a red account is a notification).
- Fans in the bots' connector: `needs_reply`, `fan_inbox` and their notes in the instagram tool; the Steve/Kevin/Forge
  guide line about fan questions; `fan_signals` in log_growth (an old row's field is ignored); fan words in read_growth,
  the GROWTH text, the roster duties ("fan signals", "the Fans tab") and briefings. Connector **1.24.0**.
- Kept: the Instagram reader (it feeds the ranking and Instagram followers), its comment reading (the ranking uses it),
  `our_accounts`. Its **connect/read now/disconnect box moves to the bottom of Profiles** (Luke then folded Ads into
  Pages, so not Ads). The bots keep logging growth exactly as before.

## Constraints
Public repo (no money amounts, names, keys in tests). No new dependencies. ES5 on the page. Recompute the HQ script
hash; the script list does not change (js/hq-growth.js stays, reduced to the stats cards), so the cache name stays
bs-hq-v21. Nothing pauses or changes ads. Tests on Node 24 and 22. HANDOFF + STATUS updated; message for Nova.

## Approaches
1. **Group on the server, draw on the page** (chosen): one list keeps one count everywhere; the page only splits it.
2. Split on the page only: quick, but push/needs_you/briefings would still call notes "needs you".
3. Two server lists: more churn in every reader for no gain over a field.
