# Bot uploads: how the fan-page videos get to YouTube (7 Dec 2026)

Luke's rules:
- One Grok bot runs YouTube (Laura).
- **Laura adds each account group's YouTube channel in HQ herself and confirms she can get into it.** Each account in Accounts has a light. A genre stays **locked in Review** until a group that handles it has a confirmed channel. A name typed in Accounts is not enough.
- Approved videos stay in HQ until Laura takes them, downloads them on her own computer, uploads and schedules them in YouTube Studio, and confirms each one. Then HQ moves them on. No API, and the Mac mini doesn't upload.
- Each account group has a "Posts a day" setting in Accounts.
- A warning appears above a genre when too few edits are approved to cover tomorrow.
- Laura checks HQ 4 times a day.
- TikTok and Instagram are built the same way but switched off. People post those by hand until the farm is set up.

Code: `netlify/lib/uploads.mjs`. Tests: `tests/bot-uploads.test.mjs`. Download page: `hq-get.html`. Connector 1.27.0, 50 tools (`channel_access`, `upload_queue`, `upload_take`, `upload_done`).

## 1. Channels first (the light)
- `upload_queue` lists every account group without a confirmed channel under `needs_channel`.
- Laura signs in to the channel on her own computer, then calls `channel_access` with:
  - the group;
  - the channel's @handle (HQ writes it on the group);
  - `access: ok`.
- If she can't get in any more: `channel_access` with `access: lost` and what happened.

The light on the group in Social Farm › Accounts:
- green = Laura has access;
- amber = a handle is there but not confirmed (also after Luke changes the handle);
- red = Laura lost access (uploads to it stop);
- grey = no channel yet (Laura adds it).

**Review:** a genre with no group holding a green channel shows "… is locked" instead of Approve/Reject, and the server refuses with a 409 (`needs-youtube`). A channel that is warming up still counts once it is confirmed.

## 2. The daily loop (4 times a day, about 09:00, 13:00, 17:00, 21:00 São Paulo)
1. `upload_queue`. For each account group with a green channel that isn't warming up, it gives:
   - its Posts a day;
   - what is already uploaded or scheduled for today and tomorrow, and the open slots;
   - `waiting_for_you` (edits taken for the group not yet on YouTube, oldest first, each with a download link);
   - how many approved edits wait in its bank;
   - `not_enough` lines.
2. For each video in `waiting_for_you`:
   - Open the **download link** on her own computer, with no login. It works for 24 hours and only while the video is in HQ, then saves `VID_….mp4`.
   - Upload it in YouTube Studio to that group's channel as a Short.
   - Write the title and description from the video (song, film/scene, on-screen text), in the edit's language.
   - Schedule it for the next open slot (today, else tomorrow, spread across the day).
3. `upload_done` with result `uploaded`, the Short's link (`youtube.com/shorts/…`), `goes_live` (ISO time with offset) and the caption. If it failed: result `failed` with what happened; it stays in her queue for the next check.
4. While a group still has open slots and approved edits in its bank: `upload_take`. HQ takes the oldest approved edit of that group's genres from Post › Ready for her ("taken by Laura"). Then step 2.
5. The video stays in HQ (Post › Waiting, downloadable) until it is posted on every platform its group posts on (TikTok and Instagram by hand for now). Then the usual move step runs: the Drive files go to 3 Used and the file leaves HQ.

## What Luke and Lilian see
- **Accounts:** the YouTube light on every group, and a "Posts a day" box under each handle. The row says e.g. "YouTube 2/day".
- **Review:** the locked line for a genre without a green channel, and Laura's not-enough line.
- **Post › Ready**, above each genre:
  - "Laura: not enough Movie edits approved for YouTube through tomorrow. 4 needed, 3 waiting: approve 1 more."
  - "Laura checked 2 of 4 times today, last 13:05".
- **Post › Waiting:** each card says "✓ Laura uploaded it, public Tue 13:00 · Open", or why it failed.

## The numbers
- "Through tomorrow": the open slots today plus tomorrow (Posts a day minus what is uploaded or scheduled for that day; a scheduled Short counts on the day it goes public).
- These are compared with what is waiting: edits taken for those groups not yet on YouTube, plus the genre's bank.
- `upload_take` is refused once a group already has enough waiting to fill today and tomorrow, or when it has no Posts a day, no green channel, or nothing approved.

## Switching TikTok or Instagram on later
`ON` in `netlify/lib/uploads.mjs` is `["youtube"]`. Kevin (TikTok) and Steve (Instagram) are already set up in `UPLOAD_BOT`. Until a platform is in `ON`, their calls are refused in a plain sentence.
