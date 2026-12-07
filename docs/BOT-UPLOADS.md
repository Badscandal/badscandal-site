# Bot uploads: how the fan-page videos get to YouTube (7 Dec 2026)

Luke's rules:
- One Grok bot runs YouTube (Laura).
- Approved videos stay in HQ until a bot takes them, downloads them, uploads and schedules them, and confirms. Then HQ moves them on.
- Bots upload from their own computer, through YouTube Studio. No API, and the Mac mini doesn't upload.
- Each account group has a "Posts a day" setting in Accounts.
- A warning appears above a genre when too few edits are approved to cover tomorrow.
- Laura checks 4 times a day.
- TikTok and Instagram are built the same way but not switched on. People post those by hand until the farm is set up.

Code: `netlify/lib/uploads.mjs`. Tests: `tests/bot-uploads.test.mjs`. Download page: `hq-get.html`.

## The flow
1. Luke or Lilian approves an edit in Review. The Mac mini puts the file in HQ (Post › Ready), as before.
   - **A genre with no YouTube channel can't be reviewed.** If no account group handling that genre has a YouTube handle in Accounts, Review shows "Set up a YouTube channel for … in Accounts first" instead of Approve/Reject, and the server refuses with a 409 (`needs-youtube`).
   - A channel that is still warming up counts as set up.
2. Laura, 4 times a day (about 09:00, 13:00, 17:00 and 21:00 São Paulo), calls `upload_queue`. For each account group with a YouTube channel (not warming up), it gives:
   - its Posts a day;
   - what is already uploaded or scheduled for today and tomorrow, and the open slots;
   - `waiting_for_you`: edits already taken for that group that aren't on YouTube yet, oldest first, each with a **download link**;
   - how many approved edits wait in its bank;
   - `not_enough` lines.
3. Laura opens the download link on her own computer, with no login.
   - `https://badscandal.com/hq-get.html#<edit>.<expiry>.<signature>`, valid 24 hours, signed with ADMIN_KEY.
   - The page fetches the pieces, checks size and sha256, and saves `VID_….mp4` to Downloads.
4. She uploads it in YouTube Studio as a Short on that group's channel.
   - She writes the title and description from the video: song, film/scene, on-screen text, in the edit's language.
   - She schedules it for the next open slot.
5. She calls `upload_done` with result `uploaded`, the Short's link (`youtube.com/shorts/…`), `goes_live` (ISO time with offset) and the caption.
   - This records an exact "posted on YouTube" sighting by Laura.
   - If it failed: result `failed` with what happened. It stays in her queue.
6. When a group has open slots and nothing waiting, she calls `upload_take`. HQ takes the oldest approved edit of that group's genres out of Ready for her (taken by "Laura"). Then she repeats steps 3–5.
7. The edit stays in HQ (Post › Waiting, downloadable) until it is posted on every platform its group posts on. TikTok and Instagram are still done by hand. Then the usual move step happens: the Drive files go to 3 Used and the file leaves HQ.

## What Luke and Lilian see
- **Accounts:** a "Posts a day" box under each handle. The group's row shows "YouTube 2/day".
- **Post › Ready**, above each genre:
  - Laura's line when too few are approved, e.g. "Laura: not enough Movie edits approved for YouTube through tomorrow. 4 needed, 3 waiting: approve 1 more."
  - "Laura checked 2 of 4 times today, last 13:05".
- **Review:** the same not-enough line, and the no-channel line.
- **Post › Waiting:** each card says "✓ Laura uploaded it, public Tue 13:00 · Open", or why it failed.

## The numbers
- "Through tomorrow": the open slots today plus tomorrow (Posts a day minus what is uploaded or scheduled for that day; a scheduled Short counts on the day it goes public).
- These are compared with what is waiting: edits taken for those groups not yet on YouTube, plus the genre's bank.
- An account group that handles several genres counts in each.
- `upload_take` is refused once a group already has enough waiting to fill its open slots today and tomorrow.

## Switching TikTok or Instagram on later
`ON` in `netlify/lib/uploads.mjs` lists the platforms the bots upload to (`["youtube"]`). Kevin is set up for TikTok and Steve for Instagram (`UPLOAD_BOT`). Until a platform is in `ON`, their calls are refused in a plain sentence.

## Message for Nova
Connector 1.27.0, 49 tools: every bot refreshes the tool list once.

New for Laura only: `upload_queue`, `upload_take`, `upload_done`.
- Laura now uploads the fan-page edits to YouTube as Shorts, from her own computer, through YouTube Studio.
- Four times a day (about 09:00, 13:00, 17:00, 21:00 São Paulo) she calls `upload_queue`.
- For each video in `waiting_for_you`: open the download link in the browser (it saves the video), upload it to that group's channel as a Short, write the title and description from the video in its language, schedule it at the group's next open slot, then call `upload_done` with the Short's link and `goes_live`.
- When a group still has open slots and nothing waiting: `upload_take`, then the same steps.
- Couldn't upload: `upload_done` with result `failed` and what happened.
- HQ keeps every video until she confirms. Nothing moves on without `upload_done`.
- Her `my_day` shows how many of the 4 checks she has done today. Luke sees the same on Post.

Only Laura uploads for now. Kevin and Steve do NOT upload; TikTok and Instagram are posted by people until the farm is set up. Kevin and Steve keep checking with `posting_check` / `post_seen` as before.

Never upload anything HQ didn't give you. Never sign in anywhere but the group's own channel. Never delete or edit anyone else's post.
