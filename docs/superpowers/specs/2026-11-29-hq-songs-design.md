# HQ Songs: Songs and Upcoming are one tab (29 Nov 2026)

Luke: "next update is to the song section we're going to merge it and the upcoming section, monthly listeners should
be removed from here, the dispute section should be removed fully and it should be shown on the songs card if theres
an issue bots should be able to update these cards fully, released means it's out bots should be able to trigger that
i want you to call the page songs so inside there will include upcoming … a way to integrate both". He approved the
design below ("seems perfect let's do that").

## Intent
One **Songs** tab where each song has ONE card for its whole life: before release it shows how the release is going,
after release it shows how the song is doing. "Released" is a real state a bot confirms, not a date passing.

## The Songs tab, top to bottom
1. Title **Songs**, the **New song** button (the existing release form), the sample note.
2. **Coming up** (scheduled, soonest first): the existing one-card-per-song Upcoming cards (#131: cover, day, days to go,
   the bar, next step and who, the problem said once). Songs whose release day has come but no bot has confirmed them
   stay here with **"Not confirmed out yet"** (amber).
3. **Out** (released, newest first): the current Songs cards (cover, Released <day> with a green dot, streams + chart,
   listeners/saves/adds, our page visits/people/taps, Meta spend, whose song it is). Songs from the sheet only, songs
   out before HQ (`alreadyOut`, `prehq`) are Out too. A released song with a step still open shows that step on its card.
4. **In the pipeline** (drafts), then folded **Planning**, **Found in Spotify for Artists** (when any), **Cancelled (n)**.
- Tapping a card opens that song's page (the existing release page `#songs/<id>`): steps and every detail; once out,
  its numbers on top.
- **Removed:** the Upcoming tab, the Spotify monthly listeners card (it is on Home), the disputes section (`#disputeList`).
- **Disputes on the card:** each open case shows one red line on its song's card: the platform and what it is, the
  stage, who is on it ("Spotify: claim on the cover · Drop is on it"); the song page shows the full case (the existing
  case view, compact). A case that waits on Luke is also a Question on Home (already true). A case that matches no
  song is a Home notification.

## Released
- New stored state on a desk release: `out: { on: "YYYY-MM-DD", by, link, at }`. Set by the new connector tool
  **`mark_released`** `{ bot, song, spotify_link (required, https://open.spotify.com/track/…), on? }`, allowed for
  Drop, Atlas, Webmaster and Nova (and Luke from the song page). It fills `pack.spotifyTrack` when empty. Calling it
  again with the same link does nothing; with another link it corrects it. `unmark: true` (Nova/Luke only) undoes a
  mistake.
- Also counts as released: the `live` step done with a Spotify link, `alreadyOut`, `prehq`, a sheet-only song with a
  past release date.
- Every view the page and the bots read (`releaseView`, `releases`, `release_pack`, board) gives
  `outState: "coming" | "unconfirmed" | "out"` and `out` (the record or null). The view's existing boolean
  `released` (today: "the date has come") is split: `dayCame` keeps that meaning for the rules that need it (the
  Spotify track link required from release day, the live step, chasing), and `released` becomes `outState === "out"`.
  Every reader of `released` (server and page) is checked and moved to the right one. `unconfirmed` = scheduled, release day is today or past,
  not released.
- From the day AFTER the release day, an unconfirmed song is a Home **notification** ("<Song> isn't confirmed out
  yet") and HQ chases Nova once (the existing chase: nudge, then after 2 h escalate), with the words "confirm it with
  mark_released and the Spotify link". The notification clears itself once it is marked.
- Public song pages are untouched (they must never say "Released").

## Bots update the cards fully
Everything on a card is the bots' to change with their tools: steps (`release_step`), every pack field incl. the
artwork/cover (`release_fill`), the distributor status (`store_status`), disputes (`open_case`/`update_case`),
released (`mark_released`). The **title and the release day** still need Luke's yes (`propose_release` → one tap on
Home). The guide and the tool descriptions say so plainly. Connector **1.25.0**.

## Tab bar
Home · Songs · Pages · Team · Profiles, on the phone bar and the desktop rail; the More button and sheet go. Old links:
`#releases`, `#releases/<id>`, `#upcoming` → Songs (and that song's page); `#songs/disputes` → Songs; `#ads` → Pages
(as now); `#growth`, `#fans` → Home (as now).

## Constraints
Public repo rules; no new deps; ES5 page; nothing pauses or changes ads; HQ script list stays (cache `bs-hq-v21`),
hash recomputed; tests on Node 24 and 22; HANDOFF/STATUS; message for Nova.

## Approaches
1. **One card per song for its life, sections by state** (chosen): matches "one song section with upcoming inside".
2. Two sections on one page, keeping two card types: less work, but the same song appears as two different things.
3. A list with a filter (coming/out): hides what's coming behind a tap.
