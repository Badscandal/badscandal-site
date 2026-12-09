# Bot uploads: how the fan-page videos get to YouTube (7 Dec 2026)

> **Changed 8 Dec 2026 (YouTube follows the farm).** This replaces everything below about Posts a day, slots, `upload_take`,
> shortages and checking 4 times. Each niche's YouTube channel posts exactly the edits its TikTok and Instagram post, the
> same Irish day, after them. Laura checks HQ 12 times a day (08:00 to 22:40 Irish time). `upload_queue` lists every
> held edit waiting for YouTube with `upload`: now (TikTok and Instagram are up), tomorrow (the channel already has 3
> today) or wait. Never more than 3 posts a day on any account: `upload_done` refuses a fourth (`day_full`), the farm's
> settings and Post now stop at 3. After each upload she calls `schedule_note`; once a day per channel `youtube_health`;
> `post_complete` when every light is green. Luke gets a notification (and a push) for each upload and each completed
> edit. `upload_take` is gone (54 tools, connector 1.29.0). Code: `netlify/lib/uploads.mjs`, `netlify/lib/laura.mjs`.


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

## Round 2 (8 Dec 2026, from Laura, Kevin and Steve's list)

- **Slots.** Each account's posts a day become set times in São Paulo, spread from 09:00 to 22:00 (2 a day: 12:15 and
  18:45; 4 a day: 10:45, 14:00, 17:15, 20:30). `upload_queue` shows each slot as open, reserved, scheduled or live
  (`slots_sao_paulo`), plus the channel id, the bot's role and device, when the bot last checked the account, and the
  next 3 approved edits in its bank (song, the sound to use, on-screen text, who approved it). The download link comes
  with the take.
- **Takes.** `upload_take` reserves one slot (`slot: "17:00"` or `"tomorrow 17:00"`, else the next open one), so
  nothing is aimed at the same slot twice. A bot's take with no `upload_done` after **2 hours** goes back in its bank
  by itself (a person's take never does). `upload_done` `result: released` (with a note) hands one back at once.
- **Confirming.** `upload_done` keeps the video id, says scheduled (goes public later) or live, and checks the link
  opens (YouTube and TikTok oEmbed; a scheduled Short is private until it goes public, Instagram can't be checked
  without a key). On TikTok the bot also gives `sound` (the sound name the live post shows) and `original_sound`;
  original sound opens a "sound dropped" issue. The files still move to 3 Used once every app is posted.
- **Channels.** `channel_access` also takes `channel_id`, `role` (owner or manager) and `device` (the browser or
  device the bot posts from). TikTok and Instagram need the device before any upload, once they are switched on.
- **Issues.** `report_issue` (Laura, Kevin, Steve; Nova with a platform): page, type, edit, a one-line note, an
  optional screenshot (JPG or PNG, 3 MB). Never a password or a code. Red (lost access, verify or code prompt,
  captcha, rejected or restricted, account warning) turns the account red in Accounts and pauses its uploads until
  someone presses **Mark fixed** (lost access and verify also clear when the bot confirms access again with
  `channel_access`). Amber (rate limited, upload failed, sound dropped, missing or broken file, other) doesn't pause
  and clears after the next good upload there. Lost access, verify prompts and account warnings also go to Luke as a
  message that needs action.
- **Accounts.** Under each account group, per app: "Today 3/4 up (2 scheduled, 1 live), next slot 17:00. Tomorrow
  0/4." (tap it for the slots and links): green when the day is full, amber while slots are open and edits wait, red
  when nothing is approved or a red issue is open. Then "Approved: 1, needed through tomorrow: 4, short by 3" (amber
  from 18:00 the evening before, red when today can't be filled), "posted vs seen live" for TikTok and Instagram, the
  open issues with Mark fixed, and when the bots last checked. "Posts a day not set" says so.
- **Social Farm Home** lists each account that is short (amber or red) and each open issue, for Luke and Lilian. The
  bots don't message about shortages.
- Stored in the `edits` store: `banks/reserved.json`, `banks/issues.json` (+ `issues/shot/<id>`),
  `banks/pagechecks.json`. Connector 1.28.0, 51 tools.
- Not done: the managing Google account is not stored (it is a sign-in identity; the channel id identifies the
  channel). Kevin and Steve still don't upload: TikTok and Instagram stay switched off until the farm.
