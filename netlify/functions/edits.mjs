/* /api/edits/* — Social Farm › Edits on /hq (25 Nov 2026). Rules: netlify/lib/edits.mjs; Drive:
   netlify/lib/gdrive.mjs; made-up data for ?sample=1: netlify/lib/edits-sample.mjs.

   Luke (the /hq login cookie; POSTs only from our own page):
     GET  /api/edits/overview          songs with timings, the jobs, whether Drive and the cloud are set up
     POST /api/edits/jobs              { song, styles[], n 1-50, lang, seconds 15|31, tone ""|heartbreak|sensual,
                                         footage romance|tv|all } -> the job (only dialogue scenes = 31 s)
                                       3 Dec 2026 (Make overhaul, mac-worker/MAKE-OVERHAUL.md): the new page sends
                                       { song, mood, genre, editStyle, look|caption, couple, n, lang, model, styles };
                                       a mood the song doesn't allow, a style off its genre, Song only + Sexy, and Song
                                       only before the Mac's poll lists "lyric" are 400s in a plain sentence
     GET  /api/edits/jobs              the newest 20 jobs
     GET  /api/edits/review            the edits in 1 Review, newest first, with their recipes
     GET  /api/edits/preview/<fileId>  the 540 px preview, streamed with Range (only ids in the review list; Safari's
                                       2-byte probe is answered without Drive, 8 Dec 2026)
     POST /api/edits/decide            { id, choice: approve|reject, note } (one decision per edit; a reject needs a typed note, 2 Dec 2026)
     POST /api/edits/undo              { id } (within 10 minutes)
     POST /api/edits/cancel            { job } (2 Dec 2026): waiting|queued|claimed|rendering -> cancelled; done/failed
                                       -> 409 code "finished"; again -> 200, nothing written. A job the Mac holds is
                                       "stopping" until the Mac's ack (mac-worker/CANCEL.md). Needs no Drive.
     POST /api/edits/pages/lock        (11 Dec 2026) { id, type: movie|stock|lines, on } Luke's own login (owner) only:
                                       page.locked = the types this niche is locked to. A type locked to one or more
                                       niches only goes to them (take 409 code "locked"; the Library, Review's channel
                                       lock and Laura's lists follow). Locking needs a TikTok and an Instagram there.
     POST /api/edits/pages/pick        (11 Dec 2026) { type, hers, accounts: [ids] } Luke's own login (owner) only: the
                                       Library card's pick for a type with nowhere to go. One TikTok + one Instagram
                                       (+ a YouTube) of ONE niche (else 409 code "span", with suggest: [niche ids]);
                                       that niche then posts the type (hers: page.herPhotos too). The card asks to lock next.
     POST /api/edits/pages/herphotos   Legacy owner-only restriction. Accounts no longer presents a separate switch.
                                       Personal media keeps its own eligibility and consent checks. New post groups its
                                       three destinations while Library uploads keep both original source categories.
     POST /api/edits/jobs/clear        (11 Dec 2026) { job } | { all: "failed" }: a failed or cancelled job is marked
                                       cleared (+ clearedAt) and left out of GET jobs and the overview; never deleted,
                                       its state untouched (the Mac mini reads it as before). An open or done job, or
                                       a cancel still stopping -> 409 code "open". -> { ok, cleared: [ids] }
     GET  /api/edits/gp-previews       (8 Dec 2026) Girl Power's ~360x640 photo previews for Make: {previews: {id: data URL}}
     GET  /api/edits/stock             unused clips per song (the worker's count) + films waiting
     GET  /api/edits/scores            approve rate per style / hook / grade + taps per farm page
   The cloud worker (Authorization: Bearer EDITS_WORKER_TOKEN; 404 when the token isn't set):
     GET  /api/edits/status?job=<id>   the job to render
     POST /api/edits/status            { job, state, done, error, note, notes: [{level red|yellow, text}] (3 Dec 2026),
                                       edits: [{name, file, preview, recipe}], stock }
                                       (a done/failed job sent state/done/error -> 409, nothing saved; a cancelled job
                                       sent state/done/error/note -> 409 code "cancelled"; { job, stopped: true } = the
                                       Mac's ack that it has stopped a cancelled job)
   The Mac mini (2 Dec 2026, Plan 1 "Doorbell"; the same key, checked BEFORE Luke's login):
     POST /api/edits/poll              heartbeat + claim the oldest waiting job stamped for the Mac (one winner)
     POST /api/edits/gp-preview        (8 Dec 2026) {id, sig, preview}: a Girl Power photo's ~360x640 JPEG, sent when the
                                       poll's gpPreviews {id: sig} lacks it
                                       (11 Dec 2026: also a Herself Journal photo or video, an hj- id from the poll's
                                       hjMedia; the poll body may be up to 320 KB)
                                       -> { ok, mode, job, resume, cancel: [ids to stop], lastDecisionAt, pollMs, now }
     GET  /api/edits/decisions?months=1..3   Luke's decisions, newest first, with model, ref, job and final
   Her photos & videos added in Make (11 Dec 2026, netlify/lib/hjstore.mjs): Luke's or Lilian's login: GET hjstore ·
     POST hjstore/begin {name, size} · POST hjstore/chunk?id=&i= (raw bytes, x-chunk-sha256) · POST hjstore/finish {id} ·
     POST hjstore/remove {media}. The poll's answer carries hjStore {uploads, removes}; the worker key reads GET
     hjstore/part?id=&i= and says POST hjstore/ack {id, ok, error?} | {remove, ok}: HQ then deletes its copy.
   Ready to post (3 Dec 2026, netlify/lib/posts.mjs; mac-worker/READY-TO-POST.md): no bot ever posts; the Mac uploads
   each approved, final edit (stripped of every tag) and Luke downloads it to his phone.
     Worker key:  POST upload/begin {name, size, sha256, preview, previewSize} · PUT upload/chunk?name=&i= (raw bytes
                  <= 3 MiB, header x-chunk-sha256) · POST upload/commit {name} (the whole file re-hashed -> "ready")
     Luke:        GET posts (ready ones, newest first) · GET posts/<name>/part/<i> (one piece) · GET posts/<name>/preview
                  (the Drive preview, Range) · POST posts/confirm {name} ("Saved to your phone? Yes") · POST
                  posts/unconfirm {name} (within 2 minutes). After the 2 minutes the file is deleted and its Drive files
                  move to 3 Used/<song>/ (finishDue, after the Mac's poll and after Luke's list, through ctx.after).
   Style banks, fan pages and "was it posted?" (5 Dec 2026, stage C; netlify/lib/banks.mjs; spec
   docs/superpowers/specs/2026-12-05-hq-style-banks-design.md). Luke's login (under C everyone logged in is an admin,
   B.isAdmin()); none of these needs Drive:
     GET  setup                        {families, presets (with ready + low), pages, posters, defaultThreshold}
     POST presets {id?, family, name, fields, threshold?} · POST presets/retire {id, retired}     -> {ok, preset}
     POST pages {id?, family, name, tiktok, instagram, runBy} · POST pages/retire {id, retired}   -> {ok, page}
     POST jobs now needs {preset, song, n, lang, model}: the style's fields win; the job carries presetId (the worker's
          answers leave it out: E.forWorker). No preset -> 400 "Pick which style you're filling first. …"
     GET  overview + families, presets, low · GET review: items + presetId, presetName ("Unsorted")
     GET  posts + banks, taken, low, pages, posters (items + presetId, presetName, family)
     POST posts/take {name, page, by} -> {ok, id, taken, post} (409 taken|unsorted|retired|gone, 503 retry)
     POST posts/putback {name} (409 posted|confirming|gone) · POST posts/sort {name, preset}
     posts/<name>/part/<i> only while taken|confirming; posts/confirm only from taken (409 take-first from ready)
     GET  tracking?days=1..60 (default 30): per page, every take with its posted status (spec §7.2)
   5 Dec 2026 (hold until posted everywhere, warming up; spec §13): GET posts' `taken` = every held edit (taken or said
   saved) with its posted status per platform; it leaves HQ only once posted on every platform its take waits for.
     POST posts/posted {name, platform, url?} (admin) "Mark posted by hand": an exact sighting by the logged-in person
     POST pages takes warming: [platforms not posting yet]
   7 Dec 2026 (Accounts: a page is an account group): POST pages also takes youtube and styles [group keys it handles];
     GET setup / posts give each page styles (an old page = [family]) and youtube; posts/take checks the group handles the
     edit's style; POST posts/posted takes youtube, and {name, platforms: [..]} marks several accounts at once.
   Downloads (6 Dec 2026, netlify/lib/downloads.mjs; Luke: "an option to add a download link ... it instantly goes to
   the mac mini and begins downloading in the open torrent app on the desktop"). No Drive needed:
     Luke:        GET downloads -> {items, app:{online, at}} · POST downloads {link} (a magnet, or an http(s) .torrent
                  link; rings the doorbell) · POST downloads/stop {id} · POST downloads/clear {id}
     Worker key:  POST downloads/pull {app, v, have:[ids], status:[{id, state, progress, down, up, peers, seeds, eta,
                  size, name, note}]} -> {ok, add:[{id, link, name}], stop:[ids], pollMs, now} (MagnetDown on the Mac)
   The iPhone farm (8 Dec 2026, netlify/lib/farm.mjs; contract farm-link/FARM-HQ-CONTRACT.md on the Mac mini; Luke: "the
   account section should have a similar build to pamba like warmings scheduled, posts scheduled, ability to cancel etc,
   data on the posts"). HQ is the scheduler (it picks every post's exact time) and Codex writes each caption in HQ:
     Worker key:  POST farm/sync {phones, accounts, schedule, activity, posts, acks, log} -> {ok, settings, commands, posts
                  (only captioned ones, with their current at + caption + file)} · POST farm/shot {id, account, at, jpeg}
                  · GET farm/file/<edit>/part/<i> (only while a post item waits for it) · POST captions/answer {item,
                  caption} | {item, error} (409 "gone" once it isn't waiting) · the poll's answer gains captions: [...]
     Luke:        GET farm/overview · GET farm/account?id= · GET farm/shot/<id> · POST farm/settings {account, warming?,
                  posting?, follow?, engage?, enabled?, page?, phone?} · farm/settings/global {timezone?, windows?} · farm/cancel {item} ·
                  farm/move {item, day[, time] | at} · farm/postnow {item} · farm/retry {item} · farm/markposted {item} · farm/pause|resume {account} · farm/follows/resume {account} · farm/caption {item,
                  caption, hashtags?} · farm/caption/new {item} · farm/hashtags {item, hashtags} (GET farm/hashtags: each account's last set) · farm/autopost {name, page, day?, coverSec?, firstComment?} (Content ›
                  Ready: rings the doorbell)
   Pamba round 2 (8 Dec 2026; contract "§ Pamba round 2"; Luke: "ok build all that now just no the ai avatar or comments"):
     Worker key:  GET farm/profile-photo/<id> (a profile command's picture) · farm/file/story-<file>/part/<i> (a story's file)
     Luke:        POST farm/profile/photo {account, image_base64} · farm/profile {account, fields, switches} (ONE profile
                  command) · farm/follow {account, handles} · farm/remove {item, type archive|delete} · farm/options {item,
                  coverSec?, firstComment?} · farm/story/begin {account, size, sha256, type, seconds} · farm/story/chunk?file=&i=
                  (raw bytes, x-chunk-sha256) · farm/story {account, file, now | day+time} · GET farm/photo/<id>
   Mac mini log (8 Dec 2026, netlify/lib/machine.mjs; Luke: "if it powercuts ... it turns back on itself ... and it
   stores a log to the HQ app"). No Drive needed:
     Worker key:  POST machine/log {events: [{id, at, kind boot|check|watchdog|note, level ok|yellow|red, text, cause?,
                  services? {name: ok|down}, disk?}]} (<= 50 a call; bad ones dropped, ids seen before skipped; events: []
                  is a heartbeat) -> {ok, saved}. Keeps the newest 300, none older than 60 days, + machine/last.json
     Luke:        GET machine -> {events (newest first, <= 100), last {at, services, disk, lastBoot}, online (heard
                  from in the last 20 minutes)}
   Make rework (7 Dec 2026; the Make rework contract). Groups instead of saved styles: every edit is filed under Movie
   edits, Anime Edits or Female power (English) by its renderer style (netlify/lib/edits.mjs GROUPS; banks.mjs groupOf):
     POST jobs no longer needs a preset: the new Make sends {vibe, look|editStyle+styles, song, couple, n, lang, model}
          for Movie edits ({look: "mix"} = one job per edit style, the edits shared out: the answer's `jobs` lists them
          all, `job` is the first), {editStyle: "badgirl", song, mood, genre, n, model, captions}.
          An old page's {preset, ...} still works. Every job is stamped with its group.
     GET  overview + groups [{key, label, hint, threshold, ready, low}], vibes, looks · GET posts: banks = the groups
     POST groups {group, threshold} (admin): a group's low-stock line (set in Post) · POST posts/sort {name, group}
   Caption ideas (netlify/lib/ideas.mjs; Female power (English) = family badgirl):
     Luke:        GET ideas?family= -> {request, dislikes} · POST ideas {family, n 1-20} -> {ok, request} (rings the
                  doorbell) · POST ideas/skip {family, line} -> {ok, dislikes}
     Worker key:  POST ideas/answer {id, lines} | {id, error} -> {ok, request} (409 code "gone": replaced or answered)
                  POST poll's answer gains ideas: [{id, family, n, dislikes, used}] (waiting requests, oldest first)
   Start over (7 Dec 2026): POST posts/startover {confirm: "START OVER"} (Luke's own login: admin + owner) -> {ok,
     removed}: every edit still waiting in HQ and the Review list cache go (P.startOver); history, posted, pages stay.
   EDITS_WORKER_MODE=mac: Make never starts Cloud Run, the job is stamped for the Mac and queued.
   EDITS_WAKE_URL (https://ntfy.sh/<topic>): rung after Make (mac mode), decide and undo, with an empty body,
   through ctx.after (context.waitUntil): it never slows or fails the action. The address is never logged.

   Netlify env (Luke adds them): GOOGLE_SA_KEY (already there), EDITS_DRIVE_FOLDER_ID, EDITS_WORKER_TOKEN,
   and for starting the worker EDITS_GCP_PROJECT, EDITS_REGION, EDITS_JOB_NAME. No key is ever logged or
   answered. Deploy previews use their own throwaway "edits" store (Drive is the real folder).
   30 Nov 2026 (HQ speed): Luke's GETs (overview, review, stock, scores) read side by side and answer with
   Server-Timing (blobs, drive, total, send) and packed (netlify/lib/respond.mjs); the JSON is unchanged. */
import { getDeployStore, getStore } from "@netlify/blobs";
import * as E from "../lib/edits.mjs";
import { MOODS, SONG_MOODS } from "../lib/moods.mjs";
import * as Sample from "../lib/edits-sample.mjs";
import * as P from "../lib/posts.mjs";
import * as Drafts from "../lib/library-captions.mjs";
import * as B from "../lib/banks.mjs";
import * as D from "../lib/downloads.mjs";
import * as M from "../lib/machine.mjs";
import * as Ops from "../lib/operators.mjs";
import * as F from "../lib/farm.mjs";
import * as AC from "../lib/accounts.mjs"; /* 8 Dec 2026 (Accounts v2): an account, not a group, is what a person adds and changes */
import * as I from "../lib/ideas.mjs";
import * as U from "../lib/uploads.mjs";
import * as HS from "../lib/hjstore.mjs"; /* 11 Dec 2026: her own photos & videos added from Make */
import { DriveError, drive, parseRange } from "../lib/gdrive.mjs";
import { referenceVideo } from "../lib/anime-references.mjs";
import * as Direct from "../lib/direct-edits.mjs";
import { isAdmin, who } from "../lib/people.mjs";
import { SONGS } from "../lib/songs.mjs";
import { PREFIX, parseKey } from "../lib/stats.mjs";
import { hardBot, spDay, addDays, utcDaysFor } from "../lib/admin.mjs";
import { dayView } from "../lib/day-index.mjs";
import { meter, readOnce, timingPart } from "../lib/read-once.mjs";
import { reply } from "../lib/respond.mjs";
import { savePlanner } from "../lib/upload-planner.mjs";
import { assertDraftIdle, automaticStatus, cancelAutomatic, registerAutomatic, runAutomatic } from "../lib/automatic-calendar.mjs";
const LIBRARY_STORED = "The Library is stored. Upload and book videos in Farm › Calendar.";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...NO_STORE } });
const TITLES = Object.fromEntries(SONGS.map((s) => [s.slug, s.title]));

/* A preview's bytes start..end from Drive, or (8 Dec 2026, preview speed) Safari's opening probe answered here.
   Safari (iPhone) opens every video with a 2-byte probe (Range: bytes=0-1) and only then asks for the rest, so each
   preview cost two Drive round trips before its first frame. An MP4 starts with its ftyp box, whose 4-byte size is far
   under 64 KB, so those two bytes are always 0x00 0x00: they are sent without asking Drive. */
const PREVIEW_HEADERS = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex, nofollow" };
async function previewAnswer(drv, fileId, r, size) {
  const headers = { ...PREVIEW_HEADERS, "Content-Length": String(r.end - r.start + 1) };
  if (r.partial) headers["Content-Range"] = "bytes " + r.start + "-" + r.end + "/" + size;
  if (r.partial && r.start === 0 && r.end === 1 && size > 2) return new Response(new Uint8Array(2), { status: 206, headers });
  const up = await drv.stream(fileId, r.start, r.end);
  return new Response(up.body, { status: r.partial ? 206 : 200, headers });
}

/* one piece of a Ready-to-post upload: raw bytes, at most one piece long */
async function readBytes(req) {
  const len = Number(req.headers.get("content-length"));
  if (Number.isFinite(len) && len > P.CHUNK_BYTES) throw new E.EditsError("Too large: pieces are at most " + P.CHUNK_BYTES + " bytes.", 413);
  const b = new Uint8Array(await req.arrayBuffer());
  if (b.length > P.CHUNK_BYTES) throw new E.EditsError("Too large: pieces are at most " + P.CHUNK_BYTES + " bytes.", 413);
  return b;
}

async function readBody(req, max = 64 * 1024) {
  const t = await req.text();
  if (t.length > max) throw new E.EditsError("Too large.", 413);
  try { return JSON.parse(t || "{}"); } catch { throw new E.EditsError("That wasn't JSON."); }
}

/* the whole answer, errors included, so the tests see what Luke would see */
export async function handleEdits(req, ctx) {
  try {
    return await route(req, ctx);
  } catch (e) {
    if (e instanceof E.EditsError || e instanceof DriveError) return json(e.status || 400, e.code && e instanceof E.EditsError ? { error: e.message, code: e.code, ...(e.extra || {}) } : { error: e.message });
    if (e && e.name === "StaffError") return json(503, { error: e.message });
    console.error("edits failed", e?.name || "Error");
    return json(500, { error: "Something went wrong" });
  }
}

async function route(req, ctx) {
  const { env, prod } = ctx;
  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/edits\/?/, "").replace(/\/$/, "");
  /* 30 Nov 2026 (HQ speed): the store and Drive are watched, so Luke's GETs can say where their time went
     (Server-Timing: blobs, drive, total) and go out packed (netlify/lib/respond.mjs). Nothing is kept: every
     read still goes to the store. */
  const t0 = Date.now(), blobs = meter(), driveTime = meter();
  const openStore = ctx.store || (() => (prod ? getStore({ name: "edits", consistency: "strong" }) : getDeployStore({ name: "edits", consistency: "strong" })));
  let opened = null;
  const store = () => opened || (opened = readOnce(openStore(), blobs, { once: false }));
  const now = ctx.now ? ctx.now() : Date.now();
  const timing = () => [timingPart("blobs", blobs.ms, `${blobs.n} calls`), timingPart("drive", driveTime.ms, `${driveTime.n} calls`), timingPart("total", Date.now() - t0)];
  const send = (data) => reply(req, 200, data, NO_STORE, timing());

  const mode = E.macMode(env) ? "mac" : "cloud";
  /* the doorbell: after the answer (ctx.after = context.waitUntil), never awaited, never failing anything */
  const ringLater = (why) => {
    const url = E.wakeUrl(env);
    if (!url) return;
    const p = E.ring(store(), url, ctx.fetch || fetch, why, now).catch(() => {});
    if (ctx.after) { try { ctx.after(p); } catch {} }
  };

  const auth = ctx.auth || (() => getStore({ name: "admin-auth", consistency: "strong" }));
  // The content worker only wakes existing approvals. It never supplies
  // account choices or permissions. Its next heartbeat recovers missed work.
  function continueUploads(options) {
    if (!prod || mode !== "mac" || !ctx.after) return;
    const task = runAutomatic(store(),{auth,now:ctx.now,titles:TITLES,limit:30,...options})
      .then(result => { if (result.booked) ringLater("caption"); })
      .catch(() => console.warn("Calendar upload pending. Will check on the next content poll."));
    try { ctx.after(task); } catch {}
  }

  /* Drive, when it is set up (the tidy-up after "Saved to your phone" needs it on the worker's poll too) */
  const root = env("EDITS_DRIVE_FOLDER_ID");
  const rawKey = env("GOOGLE_SA_KEY");
  const ready = !!(root && rawKey);
  let drvOpened = null;
  const driveClient = () => (ready ? drvOpened || (drvOpened = watched(ctx.drive || drive(rawKey, ctx.fetch || fetch), driveTime)) : null);
  /* 3 Dec 2026: confirmed downloads past their 2-minute undo are tidied after the answer, never slowing it */
  const tidyLater = () => {
    if (!ready || !ctx.after) return;
    const p = P.finishDue(store(), driveClient(), root, now).catch(() => {});
    try { ctx.after(p); } catch {}
  };

  /* 26 Dec 2026 (Luke: "remove all links to youtube API's we won't use them anymore"): the Mac's YouTube publisher
     (shorts/pulse, poll, report, readiness, access, metrics) is retired. Every channel posts from a phone. A clean
     refusal, before any key check, so the old service stops on its own. */
  if (sub.startsWith("shorts/")) return json(410, { error: "Retired: YouTube posts from the iPhone farm now. HQ no longer uses the YouTube API.", code: "retired" });
  /* the worker: the cloud, or the Mac mini (status, poll, decisions, upload/* all before the login check) */
  if (sub === "captions/library/part" || sub === "captions/library/answer" || sub === "direction/part" || sub === "direction/stored" || sub === "status" || sub === "poll" || sub === "decisions" || sub.startsWith("upload/") || sub === "downloads/pull" || sub === "machine/log" || sub === "ideas/answer" || sub === "gp-preview" ||
      sub === "farm/sync" || sub === "farm/shot" || sub.startsWith("farm/file/") || sub.startsWith("farm/profile-photo/") || sub === "captions/answer" ||
      sub === "hjstore/part" || sub === "hjstore/ack" || sub === "operators/sync") {
    const token = env("EDITS_WORKER_TOKEN");
    if (!token) return json(404, { error: "Not found" });
    if (!E.workerOk(req.headers.get("authorization"), token)) return json(401, { error: "Wrong token" });
    if(sub.startsWith("captions/library/")) {
      if(!prod||mode!=="mac")return json(404,{error:"Not found"});
      if(sub==="captions/library/answer" && req.method==="POST") {
        const response = await Drafts.answer(store(),await readBody(req,4096),now);
        continueUploads({answer:true});
        return json(200,response);
      }
      if(sub==="captions/library/part" && req.method==="GET"){
        const {bytes,digest}=await Drafts.part(store(),Object.fromEntries(url.searchParams));
        return new Response(bytes,{headers:{...NO_STORE,"Content-Type":"application/octet-stream","Content-Length":String(bytes.length),
          "X-Chunk-Sha256":digest,"X-Content-Type-Options":"nosniff"}});
      }
      return json(405,{error:"Method not allowed"});
    }
    if (sub === "direction/stored") {
      if (!prod || req.method!=="POST") return json(404,{error:"Not found"});
      return json(200,await Direct.stored(store(),await readBody(req,2048),now));
    }
    if (sub === "direction/part") {
      if (!prod || req.method!=="GET") return json(404,{error:"Not found"});
      const {bytes,digest}=await Direct.fetchPart(store(),url.searchParams.get("job"),url.searchParams.get("worker"),url.searchParams.get("i"));
      return new Response(bytes,{headers:{...NO_STORE,"Content-Type":"application/octet-stream","X-Chunk-Sha256":digest,"X-Content-Type-Options":"nosniff"}});
    }
    if (sub === "operators/sync") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      const report = await readBody(req,8192);
      const result = await Ops.sync(store(),report,now);
      if (result.ok && report.signals === true && prod && !ctx.store) {
        try {
          const { signals } = await import("../lib/worker-reports.mjs");
          result.signals = await signals(getStore({name:"instagram",consistency:"strong"}),getStore({name:"staff",consistency:"strong"}),now);
        } catch { /* an unavailable optional source does not break the status receipt */ }
      }
      return json(result.ok?200:400,result);
    }
    if (sub === "poll") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      /* 11 Dec 2026: up to 320 KB (was 64 KB): Herself Journal lists up to 60 photos and videos with small thumbs */
      const beat=await readBody(req,E.POLL_MAX);
      const r = await E.poll(store(), beat, now, { mode });
      if(prod && mode==="mac" && beat.worker==="mac-mini" && beat.libraryCaptions===1) {
        r.libraryCaptions=await Drafts.waiting(store(),now,TITLES).catch(()=>[]);
        if (!r.libraryCaptions.length) continueUploads();
      }
      /* 7 Dec 2026 (Make rework): caption ideas waiting for the Mac (an ideas read that fails never fails the poll) */
      if (r.job && !r.resume && r.job.route!==Direct.VERSION) {
        const refs = await P.cutReferences(store()).catch(() => ({}));
        if (Object.keys(refs).length) r.job.cutReferences = refs;
      }
      r.ideas = await I.waitingIdeas(store(), now).catch(() => []);
      /* 8 Dec 2026 (farm contract §0): autopost captions Codex writes on the Mac (a read that fails never fails the poll) */
      r.captions = await F.waitingCaptions(store(), now).catch(() => []);
      /* 11 Dec 2026: her photos & videos added in Make, for the Mac mini to put in the Store folder (never fails the poll) */
      r.hjStore = await HS.pending(store()).catch(() => ({ uploads: [], removes: [] }));
      tidyLater();
      return json(200, r);
    }
    /* 11 Dec 2026: the Mac mini reads an added photo or video piece by piece, then says it is in the Store folder */
    if (sub === "hjstore/part") {
      if (req.method !== "GET") return json(405, { error: "Use GET" });
      const bytes = await HS.part(store(), url.searchParams.get("id"), url.searchParams.get("i"));
      if (!bytes) return json(404, { error: "Not found" });
      return new Response(bytes, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length), ...NO_STORE } });
    }
    if (sub === "hjstore/ack") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await HS.ack(store(), await readBody(req), now));
    }
    /* 8 Dec 2026: one Girl Power photo's big preview (apart from the poll). 11 Dec 2026: or a Herself Journal one (an hj- id) */
    if (sub === "gp-preview") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await E.putGpPreview(store(), await readBody(req)));
    }
    if (sub === "ideas/answer") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await I.answerIdeas(store(), await readBody(req), now));
    }
    /* 8 Dec 2026 (the iPhone farm, netlify/lib/farm.mjs; farm-link/FARM-HQ-CONTRACT.md): farm-link reports and is told
       what to do; a screenshot; an autopost video's pieces (only while a post item waits for it); Codex captions */
    if (sub === "farm/sync") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      const body = await readBody(req, 2 * 1024 * 1024);
      /* 10 Dec 2026: accounts Luke set up on a farm phone, sent once by farm-link (accounts.mjs addFromFarm) */
      const newAccounts = body && Array.isArray(body.newAccounts) && body.newAccounts.length ? await AC.addFromFarm(store(), now, body.newAccounts) : null;
      const out = await F.sync(store(), body, now);
      /* 11 Dec 2026: once, the farm's warming-only niches become "Not set yet" (accounts.mjs notSetOnce); never fails the sync */
      await AC.notSetOnce(store(), now).catch(() => console.log("notset fix: couldn't run, tries again at the next sync"));
      return json(200, newAccounts ? { ...out, newAccounts } : out);
    }
    if (sub === "farm/shot") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await F.putShot(store(), await readBody(req, 400 * 1024), now));
    }
    if (sub === "captions/answer") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await F.captionAnswer(store(), await readBody(req), now));
    }
    /* Pamba round 2 (8 Dec 2026): a profile command's picture (JPEG/PNG) */
    if (sub.startsWith("farm/profile-photo/")) {
      if (req.method !== "GET") return json(405, { error: "Use GET" });
      const ph = await F.photo(store(), sub.slice("farm/profile-photo/".length));
      if (!ph) return json(404, { error: "Not found" });
      return new Response(ph.bytes, { status: 200, headers: { "Content-Type": ph.type, "Content-Length": String(ph.bytes.length), ...NO_STORE } });
    }
    const ff = /^farm\/file\/([A-Za-z0-9][A-Za-z0-9_.-]{0,119})\/part\/(\d{1,3})$/.exec(sub);
    if (sub.startsWith("farm/file/")) {
      if (req.method !== "GET") return json(405, { error: "Use GET" });
      const bytes = ff ? await F.filePart(store(), ff[1], ff[2]) : null;
      if (!bytes) return json(404, { error: "Not found" });
      return new Response(bytes, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length), ...NO_STORE } });
    }
    /* Downloads: MagnetDown asks for new links and reports its progress (it can't add, stop or clear one) */
    /* 8 Dec 2026: the Mac mini's own log (start-ups and why, the service check, the watchdog's restarts) */
    if (sub === "machine/log") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await M.log(store(), await readBody(req), now));
    }
    if (sub === "downloads/pull") {
      if (req.method !== "POST") return json(405, { error: "Use POST" });
      return json(200, await D.pull(store(), await readBody(req), now));
    }
    /* Ready to post: the worker key may only put an approved edit's file in (never list, read or delete) */
    if (sub === "upload/begin" && req.method === "POST") return json(200, await P.begin(store(), await readBody(req), now));
    if (sub === "upload/chunk" && req.method === "PUT") {
      return json(200, await P.chunk(store(), url.searchParams.get("name"), url.searchParams.get("i"), await readBytes(req), req.headers.get("x-chunk-sha256"), now));
    }
    if (sub === "upload/commit" && req.method === "POST") return json(200, await P.commit(store(), await readBody(req), now));
    if (sub.startsWith("upload/")) return json(404, { error: "Not found" });
    if (sub === "decisions") {
      if (req.method !== "GET") return json(405, { error: "Use GET" });
      const m = parseInt(url.searchParams.get("months") || "3", 10);
      return json(200, await E.decisionRows(store(), now, Number.isInteger(m) ? Math.min(3, Math.max(1, m)) : 3));
    }
    if (req.method === "GET") {
      const id = url.searchParams.get("job") || "";
      if (!/^j[a-z0-9]{6,20}$/.test(id)) return json(404, { error: "Unknown job" });
      const job = await store().get("jobs/" + id + ".json", { type: "json" });
      if (job?.route && (!job.worker || job.worker!==url.searchParams.get("worker") || job.route!==url.searchParams.get("route"))) return json(404,{error:"Unknown job"});
      return job ? json(200, { job: E.forWorker(job) }) : json(404, { error: "Unknown job" });
    }
    if (req.method !== "POST") return json(405, { error: "Use GET or POST" });
    return json(200, await E.workerUpdate(store(), await readBody(req), now));
  }

  /* 7 Dec 2026 (bot uploads, netlify/lib/uploads.mjs): the bot's download link, no login. Only a link HQ signed (ADMIN_KEY,
     LINK_HOURS) and only while the edit is held (taken or said saved): botfile/<edit>/<exp>/<sig> = what to fetch,
     botfile/<edit>/<exp>/<sig>/part/<i> = one piece. hq-get.html puts them together and checks the sha256. */
  const bf = /^botfile\/([^/]+)\/(\d{10,13})\/([0-9a-f]{32})(?:\/part\/(\d{1,3}))?$/.exec(sub);
  if (bf) {
    if (req.method !== "GET") return json(405, { error: "Use GET" });
    const key = env("ADMIN_KEY") || env("STATS_KEY");
    if (!U.linkOk(key, bf[1], bf[2], bf[3], now)) return json(403, { error: "This download link has expired or isn't right. Ask HQ for a new one (upload_queue)." });
    if (bf[4] == null) {
      const info = await U.fileInfo(store(), bf[1]);
      return info ? json(200, info) : json(404, { error: "That video isn't waiting in HQ any more." });
    }
    const bytes = await P.part(store(), bf[1], bf[4]);
    if (!bytes) return json(404, { error: "Not found" });
    return new Response(bytes, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length), ...NO_STORE } });
  }

  /* everything else is Luke's */
  const secret = env("ADMIN_KEY") || env("STATS_KEY");
  if (!secret) return json(503, { error: "ADMIN_KEY is not set on Netlify" });
  /* 5 Dec 2026 (separate logins): any enabled admin (netlify/lib/people.mjs who); the person's name goes on Make jobs,
     decisions and takes. ctx.auth: the admin-auth store (tests hand in their own). */
  const me = await who(req, { secret, now, store: auth });
  if (!me) return json(401, { error: "Not logged in" });
  if (!isAdmin(me)) return json(403, { error: "This login can't open HQ yet." });
  if (req.method === "POST") {
    const origin = req.headers.get("origin");
    if (!origin || origin !== url.origin) return json(403, { error: "Forbidden" });
  } else if (req.method !== "GET") return json(405, { error: "Use GET or POST" });
  const sample = url.searchParams.get("sample") === "1";

  if (sub.startsWith("direction/") && sub!=="direction/revise" && sub!=="direction/retry") {
    if (!me.owner) return json(403,{error:"Owner access required."});
    if (sample || !prod || req.method!=="POST") return json(404,{error:"Not found"});
    if (sub==="direction/begin") {
      if (ctx.after) ctx.after(Direct.tidy(store(),now).catch(()=>{}));
      return json(200,await Direct.begin(store(),await readBody(req,2048),now));
    }
    if (sub==="direction/chunk") return json(200,await Direct.put(store(),url.searchParams.get("id"),url.searchParams.get("i"),await readBytes(req),req.headers.get("x-chunk-sha256"),now));
    if (sub==="direction/finish") return json(200,await Direct.finish(store(),await readBody(req,2048),now));
    return json(404,{error:"Not found"});
  }
  if (sub.startsWith("references/")) {
    if (!me.owner) return json(403, { error: "Owner access required." });
    if (sample || !prod) return json(404, { error: "Not found" });
    if (req.method !== "GET") return json(405, { error: "Use GET" });
    if (!ready) return json(503, { error: "Drive is not connected." });
    return referenceVideo(req, driveClient(), root, sub.slice("references/".length));
  }

  if (sample) {
    if (req.method === "POST") return json(200, { ok: false, sample: true, error: "This is the sample: nothing is saved." });
    if (sub === "overview") return json(200, { ...Sample.sampleOverview(now), ...options() });
    if (sub === "setup") return json(200, { sample: true, ...Sample.sampleSetup(now) });
    if (sub === "tracking") return json(200, { sample: true, ...Sample.sampleTracking(now) });
    if (sub === "jobs") return json(200, { jobs: Sample.sampleJobs(now) });
    if (sub === "review") return json(200, { sample: true, items: Sample.sampleReview(now) });
    if (sub === "stock") return json(200, { sample: true, ...Sample.sampleStock(now) });
    if (sub === "scores") return json(200, { sample: true, ...Sample.sampleScores() });
    if (sub === "posts") return json(200, { sample: true, ...Sample.samplePosts(now), me: me.name });
    if (sub === "downloads") return json(200, D.sampleList(now));
    if (sub === "machine") return json(200, M.sample(now)); /* 8 Dec 2026: a made-up start after a power cut */
    if (sub === "operators") return json(200,Ops.sample(now));
    if (sub === "farm/overview") return json(200, { ...F.sample(now), youtube: U.sampleYoutube(now) }); /* 8 Dec 2026: a made-up farm, and Laura's YouTube side */
    if (sub === "farm/account") return json(200, F.sampleAccount(now, url.searchParams.get("id")));
    if (sub === "ideas") return json(200, I.sampleIdeas(url.searchParams.get("family"), now)); /* 7 Dec 2026: made-up lines */
    if (sub === "gp-previews") return json(200, { previews: {} }); /* 8 Dec 2026: the sample's drawn tiles are sharp already */
    if (sub === "hjstore") return json(200, { sample: true, items: [], removing: [] });
    return json(404, { error: "Not found" });
  }

  const drv = driveClient();
  const notReady = { drive: { ok: false, why: !rawKey ? "The Google key isn't on Netlify yet." : "The Drive folder isn't connected yet (EDITS_DRIVE_FOLDER_ID on Netlify)." } };

  if (sub === "overview" && req.method === "GET") {
    /* the jobs (the store) and the songs (Drive) are asked for together; it was the jobs, then Drive (30 Nov 2026) */
    /* 2 Dec 2026: + mode and the Mac light (worker/beat.json and worker/wake.json, read once with the jobs) */
    const macP = macSide(store(), now);
    const jobsP = macP.then((m) => E.listJobs(store(), 20, m.o));
    const cloud = mode === "mac" ? false : !!E.cloudStarter(env, rawKey);
    /* 5 Dec 2026 (style banks): the families, every style with its ready count, and the low-stock lines */
    const banksP = banksSide(store());
    const refs = P.cutReferences(store()).catch(() => ({}));
    const extra = async () => {
      const {worker} = await macP;
      const models = E.MODELS.filter(m => m.key === "codex");
      return {...options(prod && me.owner && ready && mode==="mac" ? worker : null), mode, worker, models, makerPolicy:Direct.VERSION, libraryCaptions:!!(prod && mode==="mac"), canDirect:!!(prod && me.owner && ready && mode==="mac"), canPlayReferences: !!(prod && me.owner && ready), cutReferences: await refs, ...(await banksP)};
    };
    if (!ready) return send({ ...notReady, cloud, songs: [], jobs: await jobsP, ...(await extra()) });
    const [jobs, songs] = await Promise.all([jobsP, E.songsWithTimings(drv, root, TITLES)]);
    return send({ drive: { ok: true }, cloud, songs, jobs, ...(await extra()) });
  }
  if (sub === "downloads" && req.method === "GET") return json(200, await D.list(store(), now));
  if (sub === "machine" && req.method === "GET") return json(200, await M.view(store(), now)); /* 8 Dec 2026 */
  if (sub === "operators" && req.method === "GET") return json(200, await Ops.overview(store(),now,me.owner));
  if (sub === "operators/control" && req.method === "POST") {
    if (!me.owner) return json(403,{error:"Only the owner can change a worker."});
    const result = await Ops.control(store(),await readBody(req,1024),now);
    return json(result.ok?200:409,result);
  }
  /* 8 Dec 2026 (Accounts › the iPhone farm, netlify/lib/farm.mjs): what the phones do, the schedule, a person's actions */
  if ((sub === "calendar/slots" || sub === "calendar/plan" || sub === "calendar/apply") && req.method==="POST") {
    if (!me.owner && !me.scheduleOwn) return json(403,{error:"Calendar booking access required."});
    if(sub==="calendar/slots")return json(200,await F.calendarSlots(store(),await readBody(req,8192),now));
    const apply=sub==="calendar/apply";
    const result=await F.calendar(store(),await readBody(req,8192),now,apply,TITLES,me.owner ? null : me);
    if(result.applied&&result.changes.some(x=>x.kind==="new"))ringLater("caption");
    return json(!apply||result.applied?200:result.stale?409:400,result);
  }
  if (sub.startsWith("farm/")) {
    const fs = /^farm\/shot\/([A-Za-z0-9_-]{6,40})$/.exec(sub);
    if (fs && req.method === "GET") {
      const bytes = await F.shot(store(), fs[1]);
      if (!bytes) return json(404, { error: "Not found" });
      return new Response(bytes, { status: 200, headers: { "Content-Type": "image/jpeg", "Content-Length": String(bytes.length), "Cache-Control": "private, max-age=86400", "X-Robots-Tag": "noindex, nofollow" } });
    }
    /* 8 Dec 2026 (YouTube follows the farm): + youtube = Laura's light, health, activity, rows and day notes */
    if (sub === "farm/overview" && req.method === "GET") { const [o, yt] = await Promise.all([F.overview(store(), now), U.youtubeView(store(), now).catch(() => null)]); return json(200, { ...o, youtube: yt, canManageYoutube: me.owner === true, canScheduleOwn: me.scheduleOwn === true }); }
    if (sub === "farm/account" && req.method === "GET") return json(200, await F.account(store(), url.searchParams.get("id"), now));
    if (sub === "farm/hashtags" && req.method === "GET") return json(200, await F.lastHashtags(store()));
    /* Pamba round 2 (8 Dec 2026): a profile picture as it was uploaded; a story file's pieces and the photo come in big */
    const fp = /^farm\/photo\/(p[a-z0-9]{8,20})$/.exec(sub);
    if (fp && req.method === "GET") {
      const ph = await F.photo(store(), fp[1]);
      if (!ph) return json(404, { error: "Not found" });
      return new Response(ph.bytes, { status: 200, headers: { "Content-Type": ph.type, "Content-Length": String(ph.bytes.length), "Cache-Control": "private, max-age=86400", "X-Robots-Tag": "noindex, nofollow" } });
    }
    if (sub === "farm/story/chunk" && req.method === "POST") {
      const len = Number(req.headers.get("content-length"));
      if (Number.isFinite(len) && len > F.STORY_CHUNK) throw new E.EditsError("Too large: pieces are at most " + F.STORY_CHUNK + " bytes.", 413);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length > F.STORY_CHUNK) throw new E.EditsError("Too large.", 413);
      return json(200, await F.storyChunk(store(), url.searchParams.get("file"), url.searchParams.get("i"), bytes, req.headers.get("x-chunk-sha256")));
    }
    if (sub === "farm/profile/photo" && req.method === "POST") return json(200, await F.putPhoto(store(), await readBody(req, 4500 * 1024), now));
    if (req.method === "POST") {
      const b = await readBody(req);
      /* Pamba round 2: Edit profile, the follow list, archive / delete, a post's options, stories */
      if (sub === "farm/profile") return json(200, await F.saveProfile(store(), b, now, me.name));
      if (sub === "farm/follow") return json(200, await F.saveFollows(store(), b, now));
      if (sub === "farm/remove") return json(200, await F.removePost(store(), b, now, me.name));
      if (sub === "farm/options") return json(200, await F.setOptions(store(), b, now));
      if (sub === "farm/story/begin") return json(200, await F.storyBegin(store(), b, now));
      if (sub === "farm/story") return json(200, await F.storyCreate(store(), b, now, me.name));
      if (sub === "farm/settings") return json(200, await F.saveSettings(store(), b, now));
      if (sub === "farm/settings/global") return json(200, await F.saveGlobal(store(), b));
      if (sub === "farm/cancel") return json(200, await F.cancel(store(), b, now, me.name));
      if (sub === "farm/stopgoing") return json(200, await F.stopGoing(store(), b, now, me.name));
      if (sub === "farm/move") return json(200, await F.move(store(), b, now));
      if ((sub === "farm/postnow" || (sub === "farm/autopost" && b.now === true)) &&
          (!Number.isSafeInteger(b.reviewAt) || b.reviewAt < now - 120000 || b.reviewAt > now + 30000 ||
           !Array.isArray(b.nowTargets) || !b.nowTargets.length || (sub === "farm/autopost" && !Array.isArray(b.accounts))))
        return json(409, { ok: false, code: "confirm", error: "Refresh HQ and confirm the accounts before posting now." });
      if (sub === "farm/postnow") return json(200, await F.postNow(store(), b, now, me.name));
      if (sub === "farm/retry") return json(200, await F.retry(store(), b, now));
      if (sub === "farm/markposted") return json(200, await F.markPostedHand(store(), b, now));
      if (sub === "farm/pause") return json(200, await F.pause(store(), b, now, true));
      if (sub === "farm/resume") return json(200, await F.pause(store(), b, now, false));
      if (sub === "farm/follows/resume") return json(200, await F.followResume(store(), b, now));
      if (sub === "farm/caption") return json(200, await F.editCaption(store(), b, now, me.name));
      if (sub === "farm/caption/new") { const r = await F.newCaption(store(), b, now); ringLater("caption"); return json(200, r); }
      /* 29 Dec 2026: Luke's hashtags on one scheduled post (the farm types them after the description) */
      if (sub === "farm/hashtags") return json(200, await F.editHashtags(store(), b, now));
      /* 26 Dec 2026 (Luke: HQ is Farm only; "stop and store everything from the content section"): the Library no longer
         books videos. Uploads are booked in Farm › Calendar; posts already booked carry on. */
      /* 27 Dec 2026: the Calendar's Post now goes through autopost; a video uploaded in New post (own) still goes, as the
         Calendar's own booking allows. Only a Library video stays stored. */
      if (sub === "farm/autopost" && await B.libraryStored(store())) {
        const rec = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(String(b.name || "")) ? await store().get("post/" + b.name + ".json", { type: "json" }).catch(() => null) : null;
        if (!rec || !rec.own) return json(410, { error: LIBRARY_STORED, code: "stored" });
      }
      if (sub === "farm/autopost") { const r = await F.autopost(store(), b.now === true ? { ...b, by: me.name } : b, now, TITLES); ringLater("caption"); return json(200, r); }
    }
    return json(404, { error: "Not found" });
  }
  if (sub === "downloads" && req.method === "POST") { const r = await D.add(store(), await readBody(req), now, me.name); ringLater("download"); return json(200, r); }
  if (sub === "downloads/stop" && req.method === "POST") { const r = await D.stop(store(), await readBody(req), now); ringLater("download"); return json(200, r); }
  if (sub === "downloads/clear" && req.method === "POST") return json(200, await D.clear(store(), await readBody(req), now));
  /* 8 Dec 2026: Girl Power's big photo previews for Make (kept apart from the heartbeat; read once per visit) */
  if (sub === "gp-previews" && req.method === "GET") return send(await E.gpPreviews(store()));
  if (sub === "jobs" && req.method === "GET") return json(200, { jobs: await E.listJobs(store(), 20, (await macSide(store(), now)).o) });
  /* 2 Dec 2026 (cancel): Luke stops a job started by mistake. The doorbell rings only when the Mac has one to stop. */
  if (sub === "cancel" && req.method === "POST") {
    const r = await E.cancelJob(store(), await readBody(req), now);
    if (r.ring) ringLater("cancel");
    return json(200, { ok: true, job: E.jobView(r.job, (await macSide(store(), now)).o) });
  }
  /* 11 Dec 2026: Luke clears failed and cancelled jobs from the list (never deleted; the Mac mini is untouched) */
  if (sub === "jobs/clear" && req.method === "POST") return json(200, await E.clearJobs(store(), await readBody(req), now));
  /* Ready to post (3 Dec 2026): Luke's list, pieces, Yes/undo need no Drive; the preview and the tidy-up do */
  if (sub === "posts/auto-plan") {
    if (!prod || mode !== "mac" || sample) return json(409,{error:"Automatic scheduling needs the Mac caption service."});
    if (!me.owner && !me.scheduleOwn) return json(403,{error:"Calendar booking access required."});
    if (req.method === "GET") return json(200,{me:me.name,automatic:await automaticStatus(store(),me,now)});
    const asked = await readBody(req);
    /* 28 Dec 2026 (HQ audit): {stop: true, batch} stops an accepted batch that is still waiting for its captions */
    if (asked?.stop === true) return json(200,await cancelAutomatic(store(),asked,me,now));
    const accepted = await registerAutomatic(store(),asked,me,now);
    continueUploads({batch:accepted.batch});
    return json(200,accepted);
  }
  if (sub === "posts" && req.method === "GET") {
    const r = await P.listPosts(store(), now, TITLES, me);
    const upload = url.searchParams.get("upload");
    if (upload) r.uploadCheck = r.transfers.find(t => t.name === upload) || null;
    r.libraryCaptions=!!(prod && mode==="mac");
    if (r.libraryCaptions && (me.owner || me.scheduleOwn)) {
      r.autoPlan = !!ctx.after;
      r.automatic = await automaticStatus(store(),me,now,r.items);
    }
    r.canEditDrafts=!!me.owner;
    const owners = new Map((await B.readPagesStrict(store())).map(p=>[p.id,p]));
    /* 7 Dec 2026 (bot uploads): not enough approved for tomorrow (per group), the bot's checks today, its upload notes */
    /* 8 Dec 2026 (YouTube follows the farm): the "not enough approved" lines are gone; Laura's checks stay */
    const [checks, ups] = await Promise.all([U.checksToday(store(), now).catch(() => []), U.uploadRowsFor(store(), now).catch(() => ({}))]);
    r.uploadChecks = checks;
    for (const t of r.taken || []) {
      const u = ups[t.id + ":youtube"];
      if (u && u.page === t.page) t.botUpload = { platform: u.platform, bot: u.bot, result: u.result, url: u.url || "", goesLive: u.goesLive || "", note: u.note || "", at: u.at };
    }
    /* 8 Dec 2026 (Accounts v3): Going out is information only: each held edit's lights (TikTok · Instagram · YouTube)
       and the issues Laura reported for it; byHand = a person took it to post themselves (its download lives in Ready) */
    // The page summary carries youtubePhone as a flag only. The status reader needs the stored mark (which channel is on
    // a phone) to tell a held Short from a phone one.
    const statusPages=(r.pages || []).map(p=>({...p,youtubePhone:owners.get(p.id)?.youtubePhone}));
    await U.goingOut(store(), now, r.taken || [], statusPages).catch(() => {});
    for (const t of r.taken || []) t.byHand = t.by !== F.BY && !Object.values(U.UPLOAD_BOT).concat(["Nova"]).includes(t.by);
    tidyLater();
    /* 5 Dec 2026: who is posting = the login ("Posting as <name>") */
    return json(200, { ...r, me: me.name });
  }
  const pm = /^posts\/([^/]+)\/(part\/(\d{1,3})|preview)$/.exec(sub);
  if (pm && req.method === "GET" && pm[3] != null) {
    const bytes = await P.part(store(), pm[1], pm[3]);
    if (!bytes) return json(404, { error: "Not found" });
    return new Response(bytes, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length), ...NO_STORE } });
  }
  /* 8 Dec 2026: a Post card's poster = the first frame the Mac sent with the edit (edit/<name>.json poster), no Drive */
  const pp = /^posts\/([^/]+)\/poster$/.exec(sub), NAME_OK = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
  if (pp && req.method === "GET") {
    const rec = NAME_OK.test(pp[1]) ? await store().get("edit/" + pp[1] + ".json", { type: "json" }).catch(() => null) : null;
    /* 8 Dec 2026 (Accounts v3): a video uploaded straight into the Library carries its own poster */
    const own = rec ? "" : await P.ownPoster(store(), pp[1], me, now);
    const m = own ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(own) : rec && typeof rec.poster === "string" ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(rec.poster) : null;
    if (!m) return new Response(null, { status: 404, headers: NO_STORE });
    const jpg = Buffer.from(m[1], "base64");
    return new Response(jpg, { status: 200, headers: { "Content-Type": "image/jpeg", "Content-Length": String(jpg.length), "Cache-Control": own ? "private, no-store" : "private, max-age=86400", "X-Content-Type-Options": "nosniff" } });
  }
  /* 8 Dec 2026 (Accounts v3): a person's own video, straight into the Library (posts.mjs beginOwn): the same pieces
     and checks as the Mac's upload, behind the login; it lands as Ready. Its preview is the file itself, by Range. */
  /* 11 Dec 2026 (Luke: "give me an option to add our own photos to her photos & videos section in the make section because
     lilian has 10 videos and 20 photos"): Make's "Add photos & videos", Luke's or Lilian's login (netlify/lib/hjstore.mjs) */
  if (sub === "hjstore" || sub.startsWith("hjstore/")) {
    if (!HS.mayAdd(me)) throw new E.EditsError("Only Luke or Lilian can add to her photos & videos.", 403, "not_allowed");
    if (sub === "hjstore" && req.method === "GET") return json(200, await HS.list(store(), now));
    if (sub === "hjstore/begin" && req.method === "POST") return json(200, await HS.begin(store(), await readBody(req), now, me.name));
    if (sub === "hjstore/chunk" && req.method === "POST") return json(200, await HS.chunk(store(), url.searchParams.get("id"), url.searchParams.get("i"), await readBytes(req), req.headers.get("x-chunk-sha256")));
    if (sub === "hjstore/finish" && req.method === "POST") return json(200, await HS.finish(store(), await readBody(req), now));
    if (sub === "hjstore/remove" && req.method === "POST") return json(200, await HS.remove(store(), await readBody(req), now, me.name));
    return json(404, { error: "Not found" });
  }
  if(sub.startsWith("posts/upload/short/") && req.method==="POST"){
    if(!me.owner&&!me.scheduleOwn)return json(403,{error:"Calendar permission required."});
    if(sub==="posts/upload/short/begin")return json(200,await P.beginShort(store(),await readBody(req),me));
    if(sub==="posts/upload/short/chunk")return json(200,await P.shortChunk(store(),url.searchParams.get("name"),url.searchParams.get("i"),url.searchParams.get("sha256"),await readBytes(req),req.headers.get("x-chunk-sha256"),me));
    if(sub==="posts/upload/short/commit")return json(200,await P.commitShort(store(),await readBody(req),me,now));
  }
  if ((sub === "posts/planner" || sub === "posts/upload/hide" || sub === "posts/upload/delete") && req.method === "POST") {
    if(!me.owner && !me.scheduleOwn)return json(403,{error:"Calendar permission required."});
    const body = await readBody(req,4096);
    if (sub === "posts/upload/delete") return json(200, await P.deleteDraft(store(),body,now,me,assertDraftIdle));
    return json(200, sub === "posts/planner" ? await savePlanner(store(),body,me) : await P.hideTransfer(store(),body,now,me));
  }
  if (sub === "posts/upload/begin" && req.method === "POST") {
    const body = await readBody(req, 160 * 1024);
    if (body?.planner !== undefined && !me.owner && !me.scheduleOwn) return json(403,{error:"Calendar permission required."});
    if (body?.expectedUploader !== undefined && body.expectedUploader !== me.name)
      return json(409,{error:"This login changed. Reload Calendar before uploading.",code:"changed",sessionChanged:true});
    /* 2 Jan 2027 (co-owner): the upload is kept under the uploader's own id (identity); only Luke's own keeps none */
    return json(200, await P.beginOwn(store(), body, now, me.name, TITLES, Math.random, me.owner && !me.coOwner ? null : me.id));
  }
  if (sub === "posts/upload/chunk" && req.method === "POST") return json(200, await P.chunkOwn(store(), url.searchParams.get("name"), url.searchParams.get("i"), await readBytes(req), req.headers.get("x-chunk-sha256"), now, me.name, me));
  if (sub === "posts/upload/commit" && req.method === "POST"){
    const b=await readBody(req);
    const draft=b?.codex===true || (b?.codex===undefined && b?.claude===true);
    if(draft && (!prod||mode!=="mac"))return json(409,{error:"Codex captions require the Mac."});
    const result=await P.commitOwn(store(),b,now,me.name,me);
    if(draft && !result.already)ringLater("caption");
    return json(200,result);
  }
  if(sub==="posts/caption"){
    if(!prod || mode!=="mac")return json(404,{error:"Not found"});
    // Read just the pending captions. A batch poll doesn't need a full media
    // inventory, poster data or a storage listing for every video in HQ.
    if(req.method==="GET" && url.searchParams.has("names")){
      if(!me.owner && !me.scheduleOwn)return json(403,{error:"Calendar permission required."});
      const names=url.searchParams.get("names").split(",");
      if(!names.length || names.length>50 || new Set(names).size!==names.length ||
         names.some(n=>!/^up[a-z0-9]{6,22}$/.test(n)))return json(400,{error:"Check the selected videos."});
      const data=store();
      const drafts=await Promise.all(names.map(name=>Drafts.status(data,name,me)));
      return json(200,{me:me.name,drafts});
    }
    if(req.method==="GET")return json(200,await Drafts.status(store(),url.searchParams.get("name"),me));
    const out=await Drafts.update(store(),await readBody(req,16384),now,me);
    if(out.draft.state==="pending")ringLater("caption");
    return json(200,out);
  }
  if (pm && req.method === "GET" && pm[3] == null) {
    const info = await P.ownPreview(store(), pm[1], undefined, undefined, me);
    if (info) {
      const r = parseRange(req.headers.get("range"), info.size, P.CHUNK_BYTES);
      if (!r) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + info.size, ...NO_STORE } });
      const got = await P.ownPreview(store(), pm[1], r.start, r.end, me);
      if (!got) return json(404, { error: "Not found" });
      const whole = got.start === 0 && got.end === info.size - 1;
      if (!r.partial && !whole) return json(416, { error: "Ask for a range." });
      const headers = { "Content-Type": got.type, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Content-Length": String(got.bytes.length), "X-Content-Type-Options":"nosniff" };
      if (r.partial) headers["Content-Range"] = "bytes " + got.start + "-" + got.end + "/" + info.size;
      return new Response(got.bytes, { status: r.partial ? 206 : 200, headers });
    }
  }
  if (sub === "posts/confirm" && req.method === "POST") return json(200, await P.confirm(store(), await readBody(req), now));
  if (sub === "posts/unconfirm" && req.method === "POST") return json(200, await P.unconfirm(store(), await readBody(req), now));
  /* 5 Dec 2026 (style banks): none of these needs Drive. The admin ones go through B.isAdmin() (true under C). */
  /* 5 Dec 2026 (separate logins): the take is the logged-in person's; a `by` in the body is ignored */
  if (sub === "posts/take" && req.method === "POST" && await B.libraryStored(store())) return json(410, { error: LIBRARY_STORED, code: "stored" });
  if (sub === "library" && req.method === "GET") return json(200, { stored: await B.libraryStored(store()) });
  if (sub === "library" && req.method === "POST") {
    if (!me.owner) return json(403, { error: "Owner access required." });
    const b = await readBody(req);
    return json(200, await B.setLibraryStored(store(), now, b && b.stored === true, me.name));
  }
  if (sub === "posts/take" && req.method === "POST") return json(200, await P.take(store(), { ...(await readBody(req)), by: me.name }, now, TITLES, {libraryOnly:true}));
  const admin = () => { if (!B.isAdmin(me)) throw new E.EditsError("Only an admin can do that.", 403); };
  if (sub === "posts/putback" && req.method === "POST") { admin(); return json(200, await P.putBack(store(), await readBody(req), now, {libraryOnly:true})); }
  if (sub === "posts/delete" && req.method === "POST") { admin(); return json(200, await P.remove(store(), await readBody(req), now, me.name, {libraryOnly:true})); }
  if (sub === "posts/sort" && req.method === "POST") { admin(); return json(200, await P.sort(store(), await readBody(req), now)); }
  /* 5 Dec 2026 (hold until posted): "Mark posted on <platform>" by hand, under the login's name; the tidy-up runs after */
  if (sub === "posts/posted" && req.method === "POST") { admin(); const r = await P.markPosted(store(), await readBody(req), now, me.name); tidyLater(); return json(200, r); }
  /* 7 Dec 2026 (Start over): Luke's own login only (an admin, and the owner); deletes what is waiting in HQ (P.startOver) */
  if (sub === "posts/startover" && req.method === "POST") {
    admin();
    if (!me.owner) throw new E.EditsError("Only Luke can start over.", 403, "owner_only");
    return json(200, await P.startOver(store(), await readBody(req), now));
  }
  if (sub === "setup" && req.method === "GET") {
    const [side, pages] = await Promise.all([banksSide(store()), B.readPages(store())]);
    /* 7 Dec 2026 (Accounts): each page read as an account group (styles, youtube; an old record = its family) */
    /* 8 Dec 2026 (the bots' round 2): each account's day (slots, scheduled / live, approved vs needed, issues, last check) */
    const uploads = await U.accountsNow(store(), now, pages).catch(() => null);
    const names = await B.readHandleNames(store());   /* 11 Dec 2026: each account's current handle (shown) */
    return json(200, { families: side.families, groups: side.groups, presets: side.presets, pages: pages.map((p) => ({ ...B.pageRead(p), shown: B.shownAll(p, names), shownName: B.shownName(p, names) })), posters: B.POSTERS.slice(), defaultThreshold: B.DEFAULT_THRESHOLD, uploads });
  }
  /* 8 Dec 2026: Accounts' "Mark fixed" on a bot's issue (anyone logged in), and the bot's screenshot of it */
  if (sub === "issues/fix" && req.method === "POST") { const b = await readBody(req); try { return json(200, { ok: true, issue: await U.fixIssue(store(), now, { id: b && b.id, by: me.name, how: "marked fixed in Accounts" }) }); } catch (e) { if (e && e.name === "StaffError") throw new E.EditsError(e.message, 404, "not_found"); throw e; } }
  const shotM = /^issues\/(i[a-z0-9]{4,20})\/shot$/.exec(sub);
  if (shotM && req.method === "GET") {
    const buf = await store().get(U.issueShotKey(shotM[1]), { type: "arrayBuffer" }).catch(() => null);
    if (!buf) return json(404, { error: "No screenshot." });
    const b = new Uint8Array(buf);
    return new Response(b, { status: 200, headers: { "Content-Type": b[0] === 0x89 ? "image/png" : "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  }
  /* 7 Dec 2026 (Make rework): a group's low-stock line, set in Post */
  if (sub === "groups" && req.method === "POST") { admin(); return json(200, { ok: true, group: await B.saveGroupThreshold(store(), now, await readBody(req)) }); }
  /* 7 Dec 2026 (Make rework): caption ideas. None of these needs Drive. */
  if (sub === "ideas" && req.method === "GET") return json(200, await I.readIdeas(store(), url.searchParams.get("family")));
  if (sub === "ideas" && req.method === "POST") { const r = await I.askIdeas(store(), await readBody(req), now); ringLater("ideas"); return json(200, r); }
  if (sub === "ideas/skip" && req.method === "POST") return json(200, await I.skipIdea(store(), await readBody(req), now));
  if (sub === "presets" && req.method === "POST") { admin(); return json(200, { ok: true, preset: await B.savePreset(store(), now, await readBody(req)) }); }
  if (sub === "presets/retire" && req.method === "POST") { admin(); return json(200, { ok: true, preset: await B.retirePreset(store(), now, await readBody(req)) }); }
  if (sub === "pages" && req.method === "POST") { admin(); return json(200, { ok: true, page: await B.savePage(store(), now, await readBody(req)) }); }
  /* 11 Dec 2026 (Luke: her photos & videos go to "Herself Journal only"): a niche gets her edits only once Luke ticks it */
  /* 11 Dec 2026 (Luke: "once an instagram account and tiktok account exist in one type of content it asks lock to these
     accounts and that niche is locked in"): lock or unlock a type on a niche; Luke's own login only */
  if (sub === "pages/lock" && req.method === "POST") {
    if (!me.owner) throw new E.EditsError("Only Luke can lock or unlock accounts.", 403, "owner_only");
    return json(200, { ok: true, page: B.pageOut(await B.setLock(store(), now, await readBody(req))) });
  }
  /* 11 Dec 2026 (Luke: "there should be the options to select accounts there in the library"): the Library card's
     accounts for a type with nowhere to go; Luke's own login only */
  if (sub === "pages/pick" && req.method === "POST") {
    if (!me.owner) throw new E.EditsError("Only Luke can pick the accounts for a kind of video.", 403, "owner_only");
    const r = await B.pickAccounts(store(), now, await readBody(req));
    return json(200, { ok: true, changed: r.changed, page: B.pageOut(r.page) });
  }
  if (sub === "pages/herphotos" && req.method === "POST") {
    if (!me.owner) throw new E.EditsError("Only Luke can change who gets her photos & videos.", 403, "owner_only");
    return json(200, { ok: true, page: B.pageOut(await B.setHerPhotos(store(), now, await readBody(req))) });
  }
  /* 8 Dec 2026 (Accounts v2): add an account, change what it posts / which accounts post the same videos / posts a day,
     or take it out. The page record underneath is made, changed or retired for the person (netlify/lib/accounts.mjs). */
  /* 26 Dec 2026: the Mac Studio pairing and its phone repair are retired with the YouTube API */
  if ((sub === "accounts/confirm-phones" || sub === "accounts/studio") && req.method === "POST")
    return json(410, { error: "Retired: YouTube posts from the iPhone farm now. Add the channel to a phone instead.", code: "retired" });
  /* 23 Dec 2026: a page's YouTube channel on a farm phone, or off it (farm.mjs setYoutube) */
  if (sub === "accounts/youtube-phone" && req.method === "POST") {
    admin();
    if (!me.owner) throw new E.EditsError("Only the owner can change YouTube publishing.",403,"owner_only");
    return json(200,await F.setYoutube(store(),await readBody(req,2048),now));
  }
  if (sub === "accounts/save" && req.method === "POST") { admin(); return json(200, await AC.saveAccount(store(), now, await readBody(req))); }
  if (sub === "accounts/niche" && req.method === "POST") { admin(); return json(200, await AC.saveNiche(store(), now, await readBody(req))); }
  if (sub === "accounts/remove" && req.method === "POST") { admin(); return json(200, await AC.removeAccount(store(), now, await readBody(req))); }
  if (sub === "pages/retire" && req.method === "POST") { admin(); return json(200, { ok: true, page: await B.retirePage(store(), now, await readBody(req)) }); }
  if (sub === "tracking" && req.method === "GET") { admin(); return json(200, await B.trackingView(store(), now, url.searchParams.get("days"))); }
  if (!ready) return json(503, { error: notReady.drive.why, ...notReady });
  if (pm && req.method === "GET") {
    /* 6 Dec 2026: no preview id on the record (an older upload): look for it in Drive once (P.findPreview) */
    const pv = (await P.previewOf(store(), pm[1])) || (await P.findPreview(store(), drv, pm[1]).catch(() => null));
    if (!pv) return json(404, { error: "Not found" });
    const r = parseRange(req.headers.get("range"), pv.size);
    if (!r) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + pv.size, ...NO_STORE } });
    return previewAnswer(drv, pv.id, r, pv.size);
  }

  if ((sub === "jobs" || sub === "direction/revise" || sub==="direction/retry") && req.method === "POST") {
    const raw=await readBody(req);
    let work;
    if (sub==="direction/revise" || sub==="direction/retry") {
      if (!me.owner || !prod || mode!=="mac") throw new E.EditsError("Unavailable.",403);
      work=await (sub==="direction/retry"?Direct.retry:Direct.revision)(store(),raw,now,me.name);
    } else {
      // Resolve saved styling only. The request still has to opt into this revision of Make.
      const preset=raw?.preset ? B.presetForMake(await B.readPresets(store()),raw.preset) : null;
      const body=preset ? B.presetBody(raw,preset) : raw;
      Direct.accepts(body,mode);
      const songs=(await E.songsWithTimings(drv,root,TITLES)).map(s=>s.slug);
      const beat=await store().get(E.BEAT,{type:"json"}).catch(()=>null);
      work=await Direct.plan(store(),body,songs,{
        mode,now,by:me.name,owner:prod && me.owner,preset:preset?.id,
        animeSources:beat?.library?.anime?.films || 0,
        workerStyles:Array.isArray(beat?.styles)?beat.styles:[],
        hjMedia:Array.isArray(beat?.hjMedia)?beat.hjMedia:[]
      });
    }
    const made=[];
    for (const {job,now:at,key} of work) made.push(await E.createJob(store(),job,at,null,{mac:true,key}));
    if (sub==="direction/revise" || sub==="direction/retry") await Direct.markRevision(store(),made[0]);
    if (made.some(j=>j.state==="waiting")) ringLater("make");
    const views=made.map(j=>E.jobView(j));
    return json(200,{ok:true,job:views[0],...(views.length>1 ? {jobs:views} : {})});
  }
  if (sub === "review" && req.method === "GET") {
    const { items } = await E.reviewList(store(), drv, root, now, {revisions:prod && me.owner && mode==="mac"});
    /* 5 Dec 2026 (style banks): each card says its style ("Unsorted" for an edit from before styles) */
    await B.labelItems(store(), items);
    /* 7 Dec 2026: a group with no YouTube channel can't be reviewed yet (8 Dec 2026: no "not enough approved" lines) */
    const pages = await B.readPages(store());
    return send({ items, needsChannel: U.needsChannel(pages) });
  }
  if (sub.startsWith("preview/") && req.method === "GET") {
    const fileId = sub.slice("preview/".length);
    const size = await E.previewSize(store(), fileId, () => E.reviewList(store(), drv, root, now, { maxReads: 0 }));
    if (!size) return json(404, { error: "Not found" });
    const r = parseRange(req.headers.get("range"), size);
    if (!r) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size, ...NO_STORE } });
    return previewAnswer(drv, fileId, r, size);
  }
  if (sub === "decide" && req.method === "POST") {
    const body = await readBody(req);
    /* 7 Dec 2026 (Luke: "we cannot review anything in a genre that doesn't have a youtube account") */
    const missing = U.needsChannel(await B.readPages(store()));
    if (missing.length) {
      const { items } = await E.reviewList(store(), drv, root, now, { maxReads: 0 });
      const it = items.find((x) => x.id === String(body.id || ""));
      if (it) await B.labelItems(store(), [it]);
      const m = it && it.group ? missing.find((x) => x.group === it.group) : null;
      if (m) return json(409, { error: m.text, code: U.NEEDS_CHANNEL_CODE, group: m.group });
    }
    const r = await E.decide(store(), drv, root, body, now, { by: me.name }); ringLater("decide"); return json(200, r);
  }
  if (sub === "undo" && req.method === "POST") {
    /* 6 Dec 2026: an approve goes into Ready to post at once, so its undo takes it back out (never once someone took it) */
    const b = await readBody(req);
    await P.canWithdraw(store(), b && b.id);
    const r = await E.undo(store(), drv, b, now);
    await P.withdraw(store(), r.id);
    ringLater("undo");
    return json(200, r);
  }
  if (sub === "stock" && req.method === "GET") {
    /* the films are counted beside the songs, not after them (30 Nov 2026) */
    const [songs, report, films] = await Promise.all([
      E.songsWithTimings(drv, root, TITLES),
      store().get("stock.json", { type: "json" }).catch(() => null),
      drv.path(root, E.FOLDERS.movies).then(async (movies) => (movies ? (await drv.list(movies, { extra: "mimeType != 'application/vnd.google-apps.folder'" })).length : 0)),
    ]);
    return send(E.stockView(report, songs, films));
  }
  if (sub === "scores" && req.method === "GET") {
    /* 30 Nov 2026 (HQ speed): the decisions and the visits are read together, and a FINISHED day's visit keys come
       from its index, one get instead of a list (netlify/lib/day-index.mjs; the same keys /api/admin reads). It
       was three reads in a row, then 31 lists. A store handed in by a test is listed as before (no scope). */
    const decisionsP = E.decisionLog(store(), now);
    const stats = dayView(ctx.stats ? ctx.stats() : prod ? getStore("stats") : getDeployStore("stats"),
      { scope: ctx.stats ? ctx.statsScope || "" : prod ? "production" : "preview", now, after: ctx.after || null, meter: blobs });
    const today = spDay(now), days = [];
    for (let i = 29; i >= 0; i--) days.push(addDays(today, -i));
    const [decisions, lists] = await Promise.all([decisionsP, Promise.all(utcDaysFor(days).map(async (d) => (await stats.day(PREFIX, d, parseKey)).filter(Boolean)))]);
    const events = lists.flat().filter((e) => e.src === "edits" && !hardBot(e));
    return send(E.scoresView(decisions, events));
  }
  return json(404, { error: "Not found" });
}

/* the Mac's last poll and last ring, read once per answer: the light, and the stale rule for the jobs */
async function macSide(store, now) {
  const [beat, wake] = await Promise.all([store.get(E.BEAT, { type: "json" }).catch(() => null), store.get(E.WAKE, { type: "json" }).catch(() => null)]);
  return { worker: E.workerView(beat, wake, now), o: { beat, now } };
}

/* 5 Dec 2026 (style banks): the families, every style with its ready count and low flag, and the low lines */
/* 7 Dec 2026 (Make rework): + the groups, each with its ready count, its low-stock line and its low flag; low per group */
async function banksSide(store) {
  const [presets, records] = await Promise.all([B.readPresets(store), B.postRecords(store)]);
  const counts = B.readyCounts(records, presets), groups = await B.readGroups(store, presets);
  const lows = new Set(B.lowFrom(groups, counts).map((x) => x.group));
  return { families: B.FAMILIES, groups: groups.map((g) => ({ ...g, hint: (E.GROUPS.find((x) => x.key === g.key) || {}).hint || "", ready: counts[g.key] || 0, low: lows.has(g.key) })),
    presets: B.presetsView(presets, counts), low: B.lowFrom(groups, counts) };
}

/* the same Drive client with every call timed (the methods and their answers are untouched) */
function watched(drv, m) {
  const out = {};
  for (const k of Object.keys(drv)) out[k] = typeof drv[k] === "function" ? (...a) => m.track(drv[k](...a)) : drv[k];
  return out;
}

function options(worker) {
  /* 3 Dec 2026 (Make overhaul): the page reads every list from here and never hard-codes a song or a mood */
  /* 7 Dec 2026 (Make rework): + vibes and looks (Movie edits' Make), the Make page greys what doesn't fit with the same rules */
  // Keep the older wide descriptors for completed jobs, never as new choices.
  const movieHint = "Moving moments cut to the beat and framed for 9:16";
  let looks = E.LOOKS.filter(l=>l.key!=="flowtall").map(l=>l.key==="flow" ?
    {...l,label:"Flow edit 9:16",frame:"tall",hint:movieHint} : l);
  if (worker?.styles?.includes("movieguide") && worker.styles.includes("retro")) {
    const other=looks.filter(l=>l.key!=="retro").map(l=>({...l,noMix:true}));
    looks=[...E.MOVIE_REFERENCES,...other];
  }
  const describe = row=>["flow","movie-flow"].includes(row.key) ? {...row,hint:movieHint} : row;
  return { animeFrames:E.ANIME_FRAMES, vibes: E.VIBES, looks, captionMax: E.CAPTION_MAX, journalMax: E.JOURNAL_MAX, hjFonts: E.HJ_FONTS, hjColors: E.HJ_COLORS, hjY: { min: E.HJ_Y_MIN, max: E.HJ_Y_MAX, def: E.HJ_Y_DEFAULT }, /* 11 Dec 2026: Herself Journal */ moods: MOODS, songMoods: SONG_MOODS, genres: E.GENRES, editStyles: E.EDIT_STYLES.map(describe), captions: E.CAPTIONS, styleTypes: E.STYLE_TYPES, styles: E.STYLES.map(describe), langs: E.LANGS, seconds: E.SECONDS, tones: E.TONES, footage: E.FOOTAGE, sceneSeconds: E.SCENE_SECONDS, noteMax: E.NOTE_MAX, noteMin: E.NOTE_MIN, models: E.MODELS.filter(m=>m.key==="codex"), makerPolicy:Direct.VERSION, maxEdits: E.MAX_EDITS, lowStock: E.LOW_STOCK, undoMinutes: E.UNDO_MS / 60000 };
}

export default async (req, context) => handleEdits(req, { env: (k) => Netlify.env.get(k), prod: context.deploy?.context === "production",
  after: context && typeof context.waitUntil === "function" ? (p) => { try { context.waitUntil(p); } catch {} } : null });

export const config = { path: "/api/edits/*" };
