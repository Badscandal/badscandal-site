/* HQ Edits › Ready to post (3 Dec 2026). Luke: "we can't have any automated activity on instagram, so no bots will
   ever take anything from the google drive folder": an approved edit is put IN HQ by the Mac mini, Luke downloads it
   to his phone and posts it by hand, and once he says it is saved HQ deletes it and moves its Drive files to 3 Used.
   Nobody touches Drive. Contract: mac-worker/READY-TO-POST.md on Luke's Mac (not in this repo).

   Why pieces: a Netlify function takes and gives at most ~6 MB buffered (a binary body travels base64, +33 %) and a
   streamed answer stops at 20 MB, while a finished edit is 25-30 MB. So the Mac sends the file in 3 MiB pieces and the
   phone fetches it in the same pieces and puts it together itself (js/hq-edits.js). A Blob object may be 5 GB.

   Blob store "edits" (the same store as the rest of Edits):
     post/<name>.json        the record while it is in HQ: uploading | ready | taken | confirming | finishing
     postpart/<name>/<i>     the bytes, piece i (CHUNK_BYTES each, the last one shorter)
     postused/<name>.json    the record once it was saved and tidied (state "used"); the pieces are gone
   The worker key can only begin/chunk/commit; only Luke's login can list, download, confirm or undo. Nothing here is
   public: the bytes leave only through Luke's routes. The internal name stays in these records, never in the file
   (the Mac strips every tag before upload) and never in its file name (neutralName).

   5 Dec 2026 (style banks, stage C; netlify/lib/banks.mjs, spec docs/superpowers/specs/2026-12-05-hq-style-banks-design.md):
   a post carries presetId (its style; null = Unsorted), stamped at begin from the decision, else the job. Ready to post
   is one bank per style. Taking an edit for a page (POST posts/take {name, page, by}) moves it ready -> TAKEN for
   everyone at once (one winner) and writes a take row the bots check; only a taken edit's pieces can be downloaded;
   "Saved? Yes" goes taken -> confirming; undo goes back to taken; an admin can put a taken edit back in its bank
   (putback) or move an unsorted one into a style (sort).

   5 Dec 2026 (hold until posted everywhere; banks.mjs header, spec §13). Luke: "i think nothing should be deleted from
   the HQ until that edit is confirmed as posted for that song a download should still be avaialbe in case we miss it,
   so for instance posted to ig and not tiktok it should be held until it's also posted there. and then it's green".
   A take snapshots the page's live platforms (taken.platforms). A taken edit stays in HQ, downloadable, until an exact
   sighting stands on every one of them (a bot's post_seen, or POST posts/posted: a person's "Mark posted"); only then
   does finishDue move its Drive files to 3 Used and drop its pieces. "Saved to your phone? Yes" (confirming) is a
   marker with its 2-minute undo; the card stays. A page with no handle to check keeps the old rule (Yes + 2 minutes). */
import { createHash, randomUUID } from "node:crypto";
import { videoFrame, shortVideo } from "./video-frame.mjs";
import { mutate } from "./staff.mjs";
import * as Drafts from "./library-captions.mjs";
import { isUploader, mayPlan, mayReadUpload, plannerOf, startPlanner } from "./upload-planner.mjs";
import { EditsError, GROUPS, groupLabel, recipeLine, signal } from "./edits.mjs";
import * as B from "./banks.mjs";
import { q as driveQuote } from "./gdrive.mjs";

export const CHUNK_BYTES = 3 * 1024 * 1024;
export const MAX_BYTES = 200 * 1024 * 1024;
export const CONFIRM_MS = 2 * 60 * 1000;     /* "Saved to your phone? Yes" can be undone for 2 minutes */
export const FINISH_STALE_MS = 5 * 60 * 1000; /* a finish that died half way is taken up again after this */
export const USED = "3 Used";
/* a tidy-up that failed waits before its next try: 1 min, 2, 4 ... at most 30 min (so a file Drive keeps refusing never blocks the others) */
export const tidyBackoff = (tries) => Math.min(30 * 60 * 1000, 60 * 1000 * 2 ** Math.max(0, Math.min(20, (Number(tries) || 1) - 1)));

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const FILE_ID_RE = /^[A-Za-z0-9_-]{10,100}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const fail = (m, s = 400, code) => { throw new EditsError(m, s, code); };
const recKey = (n) => "post/" + n + ".json";
const usedKey = (n) => "postused/" + n + ".json";
const partKey = (n, i) => "postpart/" + n + "/" + i;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const chunksFor = (size) => Math.ceil(size / CHUNK_BYTES);
const pieceLen = (rec, i) => (i < rec.chunks - 1 ? CHUNK_BYTES : rec.size - CHUNK_BYTES * (rec.chunks - 1));
const have = (rec) => Object.keys(rec.got || {}).map(Number).filter(Number.isInteger).sort((a, b) => a - b);
const okName = (v) => { const n = String(v || ""); if (!NAME_RE.test(n)) fail("Which edit?"); return n; };

/* What the phone saves it as: the way a camera names a video, at São Paulo time. Never the edit's name. */
export function neutralName(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return "VID_" + p.year + p.month + p.day + "_" + p.hour + p.minute + p.second + ".mp4";
}

/* ---------- the Mac mini (worker key) ---------- */

/* POST upload/begin {name, size, sha256, preview?, previewSize?} -> {state, chunk, chunks, have}.
   Any approved edit, at once (6 Dec 2026, Luke: "when we approve an edit it doesnt go to its corresponding area
   immediately... we cant approve and then go download"). It was: only once the decision was final (the 10-minute undo
   and a minute), so an approve took 11-26 minutes to reach Ready to post. An undo now takes it back out (withdraw).
   Begin again with the same
   file = resume (have = the pieces already in). A ready, saved or used edit is never replaced. */
export async function begin(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const name = okName(b.name);
  const size = Number(b.size);
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) fail("Size: 1 byte to " + MAX_BYTES / 1048576 + " MB.");
  const hash = String(b.sha256 || "").toLowerCase();
  if (!SHA_RE.test(hash)) fail("sha256: 64 hex characters.");
  if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) return { ok: true, state: "used" };
  if (await store.get(goneKey(name), { type: "json" }).catch(() => null)) return { ok: true, state: "used" };   /* deleted from Ready: never back */
  const d = await store.get("decision/" + name + ".json", { type: "json" }).catch(() => null);
  if (!d || d.choice !== "approve") fail("That edit isn't approved.", 404, "not-approved");
  /* the preview Luke watches is the Drive preview of this very decision (one of its files, never the video) */
  const preview = FILE_ID_RE.test(String(b.preview || "")) && (d.files || []).includes(b.preview) && b.preview !== (d.files || [])[0] ? b.preview : "";
  const previewSize = preview && Number.isInteger(b.previewSize) && b.previewSize > 0 ? b.previewSize : 0;
  const iso = new Date(now).toISOString();
  /* 5 Dec 2026 (style banks): the edit's style, from the decision, else its job (null = Unsorted) */
  const presetId = await presetOfDecision(store, d);
  const rec = await mutate(store, recKey(name), null, (cur) => {
    if (cur && cur.state !== "uploading") return { skip: true, value: cur };
    if (cur && cur.sha256 === hash && cur.size === size) return { skip: true, value: cur };
    return {
      replace: {
        name, state: "uploading", size, sha256: hash, chunks: chunksFor(size), got: {}, song: String(d.song || ""), style: String(d.style || ""),
        film: String(d.film || ""), tone: String(d.tone || ""), line: recipeLine({ style: d.style, film: d.film, tone: d.tone, song: d.song }), preview, previewSize,
        decidedAt: Number(d.at) || 0, beganAt: iso, presetId,
      },
    };
  });
  const r = rec || (await store.get(recKey(name), { type: "json" }));
  return { ok: true, state: r.state, chunk: CHUNK_BYTES, chunks: r.chunks, have: r.state === "uploading" ? have(r) : [], ...(r.state !== "uploading" && r.sha256 !== hash ? { differs: true } : {}) };
}

/* PUT upload/chunk?name=&i= (raw bytes, header x-chunk-sha256). The piece must have its exact length and hash. */
export async function chunk(store, name, i, bytes, given, now, revision) {
  name = okName(name);
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec) fail("Begin first.", 404, "not-begun");
  if (rec.planner && revision === undefined) fail("Only the uploader can add a piece.",403,"forbidden");
  if (rec.planner && (rec.uploadRevision || 0) !== revision) transferChanged();
  if (rec.state==="expired" || rec.state==="withdrawn")fail("Start the upload again.",409,"changed");
  if (rec.state !== "uploading") return { ok: true, state: rec.state, already: true };
  const n = Number(i);
  if (!Number.isInteger(n) || n < 0 || n >= rec.chunks) fail("No piece " + String(i).slice(0, 10) + ": 0 to " + (rec.chunks - 1) + ".");
  if (bytes.length !== pieceLen(rec, n)) fail("Piece " + n + " must be " + pieceLen(rec, n) + " bytes; it was " + bytes.length + ".");
  const h = sha(bytes);
  if (h !== String(given || "").toLowerCase()) fail("Piece " + n + " arrived damaged (its sha256 doesn't match). Send it again.", 400, "hash");
  /* the store takes an ArrayBuffer: exactly this piece's bytes */
  const buf=bytes.byteOffset===0 && bytes.buffer.byteLength===bytes.length ? bytes.buffer : bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  if (rec.own) {
    if(rec.got?.[n] && rec.got[n]!==h)fail("This piece belongs to a different file.",409,"changed");
    const wrote=await store.set(partKey(name,n),buf,{onlyIfNew:true});
    if(wrote?.modified===false || !wrote?.etag){
      const raw=await store.get(partKey(name,n),{type:"arrayBuffer",consistency:"strong"});
      if(!raw || sha(Buffer.from(raw))!==h)fail("HQ could not confirm this piece. Try the same file again.",503,"retry");
    }
  } else await store.set(partKey(name,n),buf);
  const after = await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.state !== "uploading" || cur.sha256 !== rec.sha256) return { skip: true, value: cur };
    if (cur.planner && (cur.uploadRevision || 0) !== revision) transferChanged();
    cur.got = { ...(cur.got || {}), [n]: h };
    return { value: cur };
  });
  if (rec.own && (!after || after.deletedDraft)) await discardLatePiece(store,name,after,partKey(name,n));
  return { ok: true, state: "uploading", have: after ? have(after).length : 0, at: now };
}

/* POST upload/commit {name}: every piece in, then the whole file is read back and hashed. Only then "ready". */
export async function commit(store, body, now, revision, captionOwner, ownWords = false) {
  const name = okName(body && body.name);
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec) {
    if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) return { ok: true, state: "used", already: true };
    fail("Begin first.", 404, "not-begun");
  }
  // The generic worker route cannot finish a private Calendar transfer.
  if (rec.planner && (!captionOwner || captionOwner !== rec.by || revision === undefined))
    fail("Only the uploader can finish this video.",403,"forbidden");
  if (rec.state==="expired" || rec.state==="withdrawn")fail("Start the upload again.",409,"changed");
  if (rec.state !== "uploading") return { ok: true, state: rec.state, fileName: rec.fileName, already: true };
  const got = new Set(have(rec));
  const missing = [];
  for (let i = 0; i < rec.chunks; i++) if (!got.has(i)) missing.push(i);
  if (missing.length) { const e = new EditsError("Pieces still missing: " + missing.join(", ") + ".", 409, "missing"); e.extra = { missing }; throw e; }
  /* a read that fails (a passing Blobs error) is not a mismatch: nothing is thrown away and the Mac asks again (503) */
  let parts;
  try {
    parts = await Promise.all(Array.from({ length: rec.chunks }, (_, i) => store.get(partKey(name, i), { type: "arrayBuffer" })));
  } catch {
    fail("HQ couldn't read the pieces back just now. Ask again.", 503, "retry");
  }
  const h = createHash("sha256");
  let size = 0;
  for (const p of parts) { if (!p) { size = -1; break; } h.update(Buffer.from(p)); size += p.byteLength; }
  if (size !== rec.size || h.digest("hex") !== rec.sha256) {
    await dropParts(store, name);
    await mutate(store, recKey(name), null, (cur) => { if (!cur || cur.state !== "uploading") return { skip: true, value: cur }; cur.got = {}; return { value: cur }; });
    fail("The file in HQ didn't match its size and sha256, so it was thrown away. Send it again.", 409, "hash");
  }
  const frame=rec.own?await videoFrame(rec.size,CHUNK_BYTES,i=>parts[i]):null;
  if(rec.own && body.calendar===true && !frame)fail("Cannot verify this video. Export a standard MP4 or MOV and try again.",400,"frame");
  /* pieces of an older try beyond this file's end go */
  const extra = ((await store.list({ prefix: "postpart/" + name + "/" })).blobs || []).map((x) => x.key).filter((k) => Number(k.split("/").pop()) >= rec.chunks);
  await Promise.all(extra.map((k) => store.delete(k).catch(() => {})));
  /* 29 Dec 2026: "Write it myself" starts a draft that waits for the uploader's words; nothing goes to the Mac */
  const draft = captionOwner && rec.own && rec.by===captionOwner ? (ownWords ? Drafts.manual(rec,now) : await Drafts.begin(store,rec,now)) : null;
  const done = await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.state !== "uploading" || cur.sha256 !== rec.sha256) return { skip: true, value: cur };
    if (cur.planner && (!draft || cur.transferHidden || staleOwn(cur,now))) transferChanged();
    if (revision !== undefined && (cur.uploadRevision || 0) !== revision)
      fail("This upload changed in another tab. Check the category and confirm again.",409,"changed");
    if(frame)cur.frame=frame;
    if(draft) {
      if(!cur.own || cur.by!==captionOwner)fail("This upload changed.",409,"changed");
      cur.libraryCaption=draft;
      // Only a new, explicit Upload & plan commit can join a background
      // request. Replaying a commit cannot opt an existing upload in.
      if (body.autoBatch && body.autoBatch === cur.planner?.batch) cur.autoCaption = draft.version;
    }
    Object.assign(cur, { state: "ready", readyAt: now, fileName: neutralName(now) });
    return { value: cur };
  });
  if (!done || done.state==="expired" || done.state==="withdrawn" || done.sha256!==rec.sha256)
    fail("The Library changed as the video was being saved. Check Ready.",409,"changed");
  return {ok:true,state:done.state,fileName:done.fileName,
    ...(draft && done.libraryCaption?.version!==draft.version ? {already:true} :
      draft && done.planner && !ownWords ? {captionRequest:draft.version} : {})};
}

/* ---------- a person's own video, straight into the Library (8 Dec 2026, Accounts v3) ----------
   Luke: "literally make it like Pamba" (its Home says "Upload a video"). Until now a video only reached the Library
   from Make, through Review. A person logged in to HQ can now upload one from a phone or a computer: the same 3 MiB
   pieces, the same checks (each piece's sha256, then the whole file read back), the same record (post/<name>.json), so
   it lands as "ready" and everything after it (Schedule, take, download, hold until posted, Laura's queue) is the code
   that was already there. What differs: no decision behind it (nobody reviews their own upload), a name HQ makes
   ("up" + time + random), its kind said by the person (group: Movie edits, Female power …), and its preview is the
   file itself (ownPreview: one piece per Range request), because no 540 px preview exists in Drive.
     POST posts/upload/begin  {size, sha256, kind, title?, song?, type?, poster?} -> {name, chunk, chunks, have}
     POST posts/upload/chunk?name=&i=  (raw bytes, x-chunk-sha256)
     POST posts/upload/commit {name}
   A begin with the same file by the same person resumes it; one left unfinished for 6 hours is dropped at the next
   begin; the same file already in the Library is refused. */
export const OWN_STALE_MS = 6 * 3600000;
export const OWN_TYPES = ["video/mp4", "video/quicktime"];
/* 11 Dec 2026 (Luke: "on a video upload it should ask us what category it is for"): what an upload can be. Required,
   nothing preselected. "Her photos & videos" files it under Female power (English) and marks it hers (rec.hers), so
   only approved accounts may take it (banks.mjs mayPost). */
export const OWN_KINDS = [
  { key: "movie", label: "Movie edits", group: "movie" },
  { key: "anime", label: "Anime Edits", group: "anime" },
  { key: "stock", label: "Female power (English)", group: "stock" },
  { key: "stock-hers", label: "Female power (English) · her photos & videos", group: "stock", hers: true },
  /* 2 Jan 2027 (Luke: "those need to be added in as a category so we can choose from when we're uploading"): the upload
     categories (edits.mjs GROUPS upload: true) */
  { key: "couples", label: "Couples & romance", group: "couples" },
  { key: "memes", label: "Memes", group: "memes" },
];
/* 26 Dec 2026 (Luke: "if i want to add a video myself, which i will do a lot, for the new niches"): + one
   choice per named "Not set yet" niche (banks.mjs ownNicheName), key "niche:<page id>", labelled with its name. Such an
   upload is filed as group "own" with ownPage, so only that niche may ever take or post it (banks.mjs mayTake/mayPost). */
export const ownNicheKinds = (pages) => (pages || []).filter((p) => B.ownNicheName(p))
  .map((p) => ({ key: B.OWN_KIND_PREFIX + p.id, label: B.ownNicheName(p), group: B.OWN_GROUP, ownPage: p.id }));
export const uploadKinds = (pages) => [...OWN_KINDS, ...ownNicheKinds(pages)];
export const kindFor = (key, pages) => uploadKinds(pages).find((k) => k.key === key) || null;
export const kindsOut = (pages) => uploadKinds(pages).map((k) => ({ key: k.key, label: k.label, ...(k.ownPage ? { ownPage: k.ownPage } : {}) }));
const POSTER_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,90000}$/;
const ownName = (now, rand) => "up" + now.toString(36) + Math.floor(rand() * 36 ** 5).toString(36).padStart(5, "0");
const ownRead = (store, key) => store.get(key,{type:"json",consistency:"strong"});
const staleOwn = (r, now) => r?.own && r.state==="uploading" && now-(Date.parse(r.beganAt)||0)>=OWN_STALE_MS;
const transferChanged = () => fail("This upload changed in another tab. Refresh your saved videos.",409,"changed");
function transferView(r, now) {
  const kind = r.hers ? "stock-hers" : B.ownPageOf(r) ? B.OWN_KIND_PREFIX+B.ownPageOf(r) : r.group;
  const expiresAt = Date.parse(r.beganAt)+OWN_STALE_MS;
  if (!r.planner || r.transferHidden || r.state!=="uploading" || r.taken ||
      !Number.isFinite(expiresAt) || expiresAt<=now) return null;
  return { name:r.name, state:r.state, kind, title:r.title, type:r.type, size:r.size,
    sha256:r.sha256, revision:r.uploadRevision||0, planner:r.planner, chunks:r.chunks, have:have(r), expiresAt };
}
// Dismiss a partial transfer without discarding its pieces. Re-selecting the
// same file can still resume it until normal expiry. An old commit cannot win.
export async function hideTransfer(store, b, now, me) {
  if (typeof b?.name!=="string" || !/^up[a-z0-9]{6,22}$/.test(b.name) ||
      !Number.isSafeInteger(b.revision) || b.revision<0) fail("Choose an unfinished upload.");
  return mutate(store, recKey(b.name), null, r => {
    if (!r || r.name!==b.name) transferChanged();
    if (!mayPlan(r,me)) fail("Use the login that uploaded this video.",403,"forbidden");
    if (!transferView(r,now) || (r.uploadRevision||0)!==b.revision) transferChanged();
    r.transferHidden = true;
    r.uploadRevision = b.revision+1;
    return {value:{ok:true}};
  });
}
// An attached or partially uploaded Short can change independently of the
// caption and planner. Confirm the same media that was on the draft card.
const draftFiles = r => sha(JSON.stringify([r.sha256,r.youtubeFile?.sha256,r.shortUpload?.upload,r.shortUpload?.got]));
export async function deleteDraft(store,b,now,me,assertIdle) {
  if (typeof b?.name!=="string" || !/^up[a-z0-9]{6,22}$/.test(b.name) ||
      !Number.isSafeInteger(b.version) || b.version<1 ||
      typeof b.captionVersion!=="string" || !/^[a-f0-9]{32}$/.test(b.captionVersion) ||
      typeof b.files!=="string" || !SHA_RE.test(b.files)) fail("Choose a saved draft.");
  const {name}=b;
  const changed=()=>fail("This draft changed. Check Drafts before deleting it.",409,"changed");
  // Use the same conditional write as a booking. Either the take wins and
  // the checks run again, or the upload immediately stops being bookable.
  const {record,pointer}=await mutate(store,recKey(name),null,async r=>{
    if (!r || r.name!==name || r.deletedDraft) changed();
    if (!mayPlan(r,me)) fail("Use the login that uploaded this video.",403,"forbidden");
    if (r.state!=="ready" || r.taken || r.checked || r.planner?.shelf!=="draft" ||
        r.planner.version!==b.version || r.libraryCaption?.version!==b.captionVersion ||
        draftFiles(r)!==b.files) changed();
    await assertIdle(store,r);
    const d=r.libraryCaption;
    const pointer=d.pointer==="library-drafts/"+d.updatedAt+"-"+d.version+".json" ? d.pointer : null;
    // Drop the title, poster, caption and plan in this write. A small expiry
    // record lets the next upload finish cleanup if this request stops here.
    const record={name,own:true,state:"expired",presetId:null,deletedDraft:{name,at:now,by:me.name}};
    return {replace:record,value:{record,pointer}};
  });
  // A late worker reply also checks the upload record, so it cannot restore
  // the video. A missed queue cleanup is retried by the caption reader.
  if (pointer) await store.delete(pointer).catch(()=>{});
  const pending=await clearExpired(store,record).then(()=>false,()=>true);
  return {ok:true,name,...(pending?{cleanupPending:true}:{})};
}
async function clearExpired(store,r) {
  // Never reuse a deleted ID, even on an immediate re-upload of the same file.
  if (r.deletedDraft) await mutate(store,goneKey(r.name),null,()=>({replace:r.deletedDraft}));
  await dropParts(store,r.name);
  await store.delete(recKey(r.name));
}
// A retry already in flight can write its piece after cleanup listed the
// files. Only discard that exact piece when the deletion is confirmed.
async function discardLatePiece(store,name,current,key) {
  if (current?.deletedDraft || !current && await ownRead(store,goneKey(name))) {
    await store.delete(key);
    transferChanged();
  }
}
async function currentUpload(store, r, now) {
  if (!staleOwn(r,now) && r.state!=="expired") return r;
  // A slow commit may have completed since list(). Only the winning state transition
  // is allowed to discard pieces. A stopped cleanup resumes on the next begin.
  const current=await mutate(store,recKey(r.name),null,cur=>{
    if (!staleOwn(cur,now) || cur.sha256!==r.sha256) return {skip:true,value:cur};
    cur.state="expired";
    return {value:cur};
  });
  if (!current?.own || current.state!=="expired") return current;
  // An unrelated upload can proceed during a storage outage affecting this
  // one file. Its own hash reservation stays locked until cleanup completes.
  if (current.deletedDraft) return clearExpired(store,current).then(()=>null,()=>current);
  await clearExpired(store,current);
  return null;
}
async function ownSlot(store, hash, now, suggested) {
  // Coordinate two tabs even if both listed the Library before either wrote a row.
  // This index contains only an opaque ID and creation time. Never reuse a retired ID.
  return mutate(store,"postupload/"+hash+".json",null,async slot=>{
    if (slot?.name) {
      const current=await ownRead(store,recKey(slot.name));
      if (current) {
        if (current.sha256!==hash || !current.own || current.state==="expired" || current.state==="withdrawn")
          fail("The Library is changing. Try again in a moment.",409,"changed");
        return {skip:true,value:{name:slot.name,create:false}};
      }
      // A second begin can reach the reservation before its row is created.
      if (now-slot.at<90000 && !await ownRead(store,goneKey(slot.name)) && !await ownRead(store,usedKey(slot.name))) {
        return {skip:true,value:{name:slot.name,create:true}};
      }
    }
    const next={name:suggested.name,at:now};
    return {replace:next,value:suggested};
  });
}
export async function beginOwn(store, body, now, by, titles = {}, rand = Math.random, uploaderId = null) {
  const b = body && typeof body === "object" ? body : {};
  const planner = b.planner===undefined ? null : startPlanner(b.planner);
  const expected = b.expected;
  if (expected!==undefined && (!planner || typeof expected?.name!=="string" ||
      !/^up[a-z0-9]{6,22}$/.test(expected.name) || !Number.isSafeInteger(expected.revision) ||
      expected.revision<0)) fail("Choose an unfinished upload.");
  const size = Number(b.size);
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) fail("That video is too big: up to " + MAX_BYTES / 1048576 + " MB.");
  const hash = String(b.sha256 || "").toLowerCase();
  if (!SHA_RE.test(hash)) fail("sha256: 64 hex characters.");
  /* 26 Dec 2026: a niche's own kind is read from the pages as they are now (a niche given a type is no longer one) */
  const nichePages = typeof b.kind === "string" && b.kind.startsWith(B.OWN_KIND_PREFIX) ? await B.readPagesStrict(store) : [];
  const ok = OWN_KINDS.find((k) => k.key === b.kind && GROUPS.some((g) => g.key === k.group)) || ownNicheKinds(nichePages).find((k) => k.key === b.kind);
  if (!ok) fail("Choose a category: " + uploadKinds(nichePages.length ? nichePages : await B.readPages(store)).map((k) => k.label).join(", ").replace(/, ([^,]*)$/, " or $1") + ".", 400, "kind");
  const kind = ok.group;
  const type = b.type == null || b.type === "" ? "video/mp4" : String(b.type).toLowerCase();
  if (!OWN_TYPES.includes(type)) fail("A video file: MP4 or MOV.");
  const who = String(by == null ? "" : by).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!who) fail("Who is uploading? Log in again.");
  const title = String(b.title == null ? "" : b.title).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  const song = typeof b.song === "string" && Object.prototype.hasOwnProperty.call(titles, b.song) ? b.song : "";
  const poster = typeof b.poster === "string" && POSTER_RE.test(b.poster) ? b.poster : "";
  const before=await records(store,true);
  const all=(await Promise.all(before.map(r=>currentUpload(store,r,now)))).filter(Boolean);
  const same=all.filter(r=>r.sha256===hash && r.size===size || r.youtubeFile?.sha256===hash);
  if(same.some(r=>r.state!=="uploading"))fail("That video is already in the Library.",409,"exists");
  if(same.some(r=>!r.own || r.by!==who || (r.uploaderId||null)!==uploaderId))fail("This video is already uploading.",409,"uploading");
  const mine=same[0];
  if(expected && (!mine || mine.name!==expected.name || (mine.uploadRevision||0)!==expected.revision ||
      !transferView(mine,now))) transferChanged();
  const {name,create}=await ownSlot(store,hash,now,{name:mine?.name||ownName(now,rand),create:!mine});
  const nextTitle=title || (song ? "" : "Uploaded video");
  return mutate(store,recKey(name),null,cur=>{
    const packet=r=>({ok:true,name,state:"uploading",chunk:CHUNK_BYTES,chunks:r.chunks,have:have(r),revision:r.uploadRevision||0,
      ...(r.planner ? {planner:r.planner} : {})});
    if(expected && (!cur || name!==expected.name || (cur.uploadRevision||0)!==expected.revision ||
        !transferView(cur,now))) transferChanged();
    if(!cur && create){
      const rec={name,state:"uploading",size,sha256:hash,chunks:chunksFor(size),got:{},song,style:"",film:"",tone:"",
        line:"Uploaded by "+who,preview:"",previewSize:0,decidedAt:now,beganAt:new Date(now).toISOString(),
        presetId:null,group:kind,...(ok.hers?{hers:true}:{}),...(ok.ownPage?{ownPage:ok.ownPage,ownLabel:ok.label}:{}),own:true,by:who,...(uploaderId?{uploaderId}:{}),title:nextTitle,type,...(poster?{poster}:{}),...(planner?{planner}:{})};
      return {replace:rec,value:packet(rec)};
    }
    if(!cur?.own || cur.sha256!==hash || cur.size!==size || cur.state==="expired" || cur.state==="withdrawn")
      fail("The Library has changed. Check Ready before trying again.",409,"changed");
    if(cur.state!=="uploading")fail("That video is already in the Library.",409,"exists");
    if(cur.by!==who || (cur.uploaderId||null)!==uploaderId)fail("This video is already uploading.",409,"uploading");
    const resume=()=>({...packet(cur),resumed:true});
    if(!cur.transferHidden && JSON.stringify(cur.planner||null)===JSON.stringify(planner) &&
       cur.group===kind && !!cur.hers===!!ok.hers && (cur.ownPage||"")===(ok.ownPage||"") && cur.title===nextTitle && cur.song===song && cur.type===type)
      return {skip:true,value:resume()};
    if(cur.planner && (!planner || (!cur.transferHidden && !expected)))
      fail("This video is already uploading. Resume it from Drafts.",409,"uploading");
    if(planner)cur.planner=planner;
    delete cur.transferHidden;
    cur.group=kind;
    if(ok.hers)cur.hers=true;else delete cur.hers;
    if(ok.ownPage){cur.ownPage=ok.ownPage;cur.ownLabel=ok.label;}else{delete cur.ownPage;delete cur.ownLabel;}
    cur.song=song;cur.title=nextTitle;cur.type=type;
    cur.uploadRevision=(cur.uploadRevision||0)+1;
    return {value:resume()};
  });
}
async function ownRec(store, name) {
  name = okName(name);
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec || !rec.own || rec.state==="expired" || rec.state==="withdrawn") fail("Start the upload again.", 404, "not-begun");
  return rec;
}
export async function chunkOwn(store, name, i, bytes, given, now, by, me) {
  const r=await ownRec(store,name);
  if((by!==undefined && (!by || by!==r.by)) || (me && (!isUploader(r,me) || r.planner && !mayPlan(r,me))))
    fail("Only the uploader can add a piece.",403,"forbidden");
  if(r.planner && (r.transferHidden || staleOwn(r,now))) transferChanged();
  return chunk(store,name,i,bytes,given,now,r.uploadRevision||0);
}
// One private companion under the original's part prefix. It never becomes a
// second post, draft or phone item. Existing withdrawal/expiry removes both.
export const shortKey=(name,file,i)=>partKey(name,"yt-"+file.upload+"-"+i);
export function hasShort(r){
  const f=r?.youtubeFile;
  return !!(r?.own && r.frame && !shortVideo(r.frame) && f && f.original===r.sha256 && f.sha256!==r.sha256 &&
    SHA_RE.test(f.sha256) && shortVideo(f.frame) && Number.isSafeInteger(f.size) &&
    f.size>0 && f.size<=MAX_BYTES && f.chunks===chunksFor(f.size) && f.upload);
}
export async function uploadFrame(store,r){
  if(!r?.own || r.frame || !r.size)return r?.frame;
  return videoFrame(r.size,CHUNK_BYTES,i=>store.get(partKey(r.name,i),{type:"arrayBuffer",consistency:"strong"}));
}
// Inspect only affected creator uploads. Check piece names without downloading media.
export async function uploadComplete(store,rec){
  if(!rec?.own)return true;
  if(!Number.isSafeInteger(rec.size)||rec.size<1||rec.size>MAX_BYTES||
      rec.chunks!==chunksFor(rec.size)||!SHA_RE.test(rec.sha256))return false;
  const prefix="postpart/"+rec.name+"/";
  const {blobs}=await store.list({prefix});
  const have=new Set(blobs.map(x=>x.key));
  for(let i=0;i<rec.chunks;i++)if(!have.has(prefix+i))return false;
  if(rec.youtubeFile){
    if(!hasShort(rec))return false;
    for(let i=0;i<rec.youtubeFile.chunks;i++)if(!have.has(shortKey(rec.name,rec.youtubeFile,i)))return false;
  }
  return true;
}
// An original is eligible only when its verified display frame, duration and
// audio meet the same requirements as an attached file. Never infer from names.
export function shortStatus(rec){
  if(!rec?.own)return "";
  if(rec.youtubeFile)return hasShort(rec)?"attached":"check";
  if(!rec.frame)return "check";
  return shortVideo(rec.frame)?"original":"needed";
}
export async function requireShort(store,rec){
  if(!rec?.own)return null;
  const frame=await uploadFrame(store,rec);
  const status=shortStatus({...rec,frame});
  if(status==="needed")fail("Add a 9:16 YouTube Short in Ready before scheduling.",409,"short");
  if(status==="check" || !await uploadComplete(store,rec))
    fail("Cannot verify a complete 9:16 YouTube Short. Check the files in Ready.",409,"short");
  return status==="attached"?rec.youtubeFile.sha256:null;
}
function checkUploader(r,me){
  if(!isUploader(r,me))
    fail("Use the login that uploaded this video.",403,"forbidden");
  if(r.state!=="ready" || r.taken)fail("This video is no longer in Ready.",409,"changed");
}
const shortChanged=()=>fail("The YouTube version changed. Check this video in Ready.",409,"changed");
export async function beginShort(store,b,me){
  const r=await ownRec(store,b?.name);
  checkUploader(r,me);
  const {size,sha256}=b;
  if(!Number.isSafeInteger(size)||size<1||size>MAX_BYTES||typeof sha256!=="string"||
     !SHA_RE.test(sha256)||sha256===r.sha256)fail("Choose a separate 9:16 video up to 200 MB.");
  const frame=await uploadFrame(store,r);
  if(!frame)fail("Cannot verify the original. Check the video in Ready.",409,"short");
  if(shortVideo(frame))fail("The original is already a 9:16 Short.",409,"short");
  const previous=await mutate(store,recKey(r.name),null,cur=>{
    checkUploader(cur,me);
    if(cur.sha256!==r.sha256)shortChanged();
    if(cur.youtubeFile){
      if(cur.youtubeFile.sha256!==sha256||!hasShort(cur))shortChanged();
      return {skip:true,value:{already:true}};
    }
    const old=cur.shortUpload;
    if(old?.sha256===sha256 && old.size===size)return {skip:true,value:{file:old}};
    cur.frame=frame;
    cur.shortUpload={original:r.sha256,sha256,size,chunks:chunksFor(size),upload:randomUUID(),got:{}};
    return {value:{file:cur.shortUpload,old}};
  });
  if(previous.already)return {ok:true,already:true};
  const {file,old}=previous;
  if(old)await Promise.all(Array.from({length:old.chunks},(_,i)=>store.delete(shortKey(r.name,old,i)).catch(()=>{})));
  return {ok:true,chunk:CHUNK_BYTES,chunks:file.chunks,have:have(file)};
}
export async function shortChunk(store,name,i,hash,bytes,given,me){
  const r=await ownRec(store,name);
  checkUploader(r,me);
  const file=r.shortUpload,n=Number(i);
  if(!file || file.sha256!==hash || file.original!==r.sha256)shortChanged();
  if(!/^\d+$/.test(i)||!Number.isInteger(n)||n>=file.chunks||bytes.length!==pieceLen(file,n))fail("Invalid YouTube piece.");
  const h=sha(bytes);
  if(given!==h)fail("The YouTube piece arrived damaged.",400,"hash");
  const key=shortKey(name,file,n);
  const result=await store.set(key,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),{onlyIfNew:true});
  if(!result?.etag||result.modified===false){
    const raw=await store.get(key,{type:"arrayBuffer",consistency:"strong"});
    if(!raw||sha(Buffer.from(raw))!==h)shortChanged();
  }
  return mutate(store,recKey(name),null,async cur=>{
    if (!cur || cur.deletedDraft) await discardLatePiece(store,name,cur,key);
    checkUploader(cur,me);
    if(cur.shortUpload?.upload!==file.upload)shortChanged();
    cur.shortUpload.got[n]=h;
    return {value:{ok:true}};
  });
}
export async function commitShort(store,b,me,now){
  const r=await ownRec(store,b?.name);
  checkUploader(r,me);
  if(hasShort(r)&&r.youtubeFile.sha256===b.sha256)return {ok:true,already:true};
  const f=r.shortUpload;
  if(!f||f.sha256!==b.sha256||f.original!==r.sha256||!r.frame||shortVideo(r.frame))shortChanged();
  if(have(f).length!==f.chunks)fail("Finish uploading the YouTube version.",409,"missing");
  const parts=await Promise.all(Array.from({length:f.chunks},(_,i)=>store.get(shortKey(r.name,f,i),{type:"arrayBuffer",consistency:"strong"})));
  const digest=createHash("sha256");
  for(const [i,p] of parts.entries()){
    if(!p||p.byteLength!==pieceLen(f,i))fail("A YouTube piece is missing.",409,"missing");
    digest.update(Buffer.from(p));
  }
  if(digest.digest("hex")!==f.sha256){
    const removed=await mutate(store,recKey(r.name),null,cur=>{
      if(cur?.shortUpload?.upload!==f.upload)return {skip:true,value:false};
      delete cur.shortUpload;
      return {value:true};
    });
    if(removed)await Promise.all(parts.map((_,i)=>store.delete(shortKey(r.name,f,i)).catch(()=>{})));
    fail("YouTube file verification failed. Upload the Short again.",409,"hash");
  }
  const frame=await videoFrame(f.size,CHUNK_BYTES,i=>parts[i]);
  if(!shortVideo(frame))fail("Choose a 9:16 YouTube video with audio, up to 3 minutes.",400,"short");
  // Share the original upload index. Concurrent tabs cannot reserve the
  // same bytes for two posts or reuse an active original as a companion.
  const key="postupload/"+f.sha256+".json";
  await mutate(store,key,null,async slot=>{
    if(slot?.name===r.name)return {skip:true};
    if(slot?.name){
      const other=await ownRead(store,recKey(slot.name));
      if(other?.sha256===f.sha256 || other?.youtubeFile?.sha256===f.sha256 ||
         other?.shortUpload?.sha256===f.sha256 || (!other && now-slot.at<90000))
        fail("This YouTube video is already in the Library.",409,"exists");
    }
    return {replace:{name:r.name,at:now,short:true}};
  });
  return mutate(store,recKey(r.name),null,cur=>{
    checkUploader(cur,me);
    if(cur.youtubeFile?.upload===f.upload)return {skip:true,value:{ok:true,already:true}};
    if(cur.shortUpload?.upload!==f.upload||cur.sha256!==f.original||cur.youtubeFile)shortChanged();
    const {got,...file}=f;
    cur.youtubeFile={...file,frame};
    delete cur.shortUpload;
    return {value:{ok:true}};
  });
}

/* Optional, per-category references. Only short technical summaries leave the
   Library. No clip names, free text, people, links or source footage. */
const CUTS = "worker/cut-references.json";
function cleanCut(x) {
  if (!x || !["9:16","1:1","4:5","16:9"].includes(x.ratio) ||
    !["Natural","Cinema","Velvet","Steel","Mono"].includes(x.look) ||
    !Number.isInteger(x.count) || x.count < 1 || x.count > 80 ||
    !Number.isFinite(x.seconds) || x.seconds < 0.1 || x.seconds > 180 ||
    !Number.isFinite(x.speed) || x.speed < .5 || x.speed > 3 ||
    ![x.transitions,x.captions].every(v => Number.isInteger(v) && v >= 0 && v <= x.count) ||
    typeof x.music !== "boolean") return null;
  const {ratio,look,count,seconds,speed,transitions,captions,music} = x;
  return {ratio,look,count,seconds,speed,transitions,captions,music};
}
export async function cutReferences(store) {
  const saved = await store.get(CUTS, {type:"json"});
  const out = {};
  for (const {key} of OWN_KINDS) {
    if (!Array.isArray(saved?.[key])) continue;
    const refs = saved[key].slice(0,20).map(cleanCut).filter(Boolean);
    if (!refs.length) continue;
    const avg = fn => Math.round(100*refs.reduce((sum,x)=>sum+fn(x),0)/refs.length)/100;
    const mode = k => refs.map(x=>x[k]).sort((a,b)=>refs.filter(x=>x[k]===b).length-refs.filter(x=>x[k]===a).length)[0];
    out[key] = { samples:refs.length, ratio:mode("ratio"), look:mode("look"), secondsPerClip:avg(x=>x.seconds/x.count),
      speed:avg(x=>x.speed), transitions:avg(x=>x.transitions/x.count), captions:avg(x=>x.captions/x.count), music:avg(x=>+x.music) };
  }
  return out;
}
export async function commitOwn(store, body, now, by, me) {
  const rec = await ownRec(store, body && body.name);
  const reference = cleanCut(body.reference);
  if (body.reference != null && (!reference || !by || rec.by !== by || rec.state !== "uploading"))
    fail("A worker reference needs a new, valid edit from this login.");
  if((by!==undefined && (!by || by!==rec.by)) || (me && (!isUploader(rec,me) || rec.planner && !mayPlan(rec,me))))
    fail("Only the uploader can finish this video.",403,"forbidden");
  if(rec.planner && (rec.transferHidden || staleOwn(rec,now))) transferChanged();
  if ((body.revision ?? 0) !== (rec.uploadRevision || 0))
    fail("This upload changed in another tab. Check the category and confirm again.",409,"changed");
  // Older cached upload forms used the original opt-in field. Both request the same Mac queue.
  const ownWords=body.codex!==true && body.manual===true && !!rec.planner;
  const draft=body.codex===true || (body.codex===undefined && body.claude===true) || ownWords;
  if(draft && (!by||rec.by!==by))fail("Only the uploader can request this draft.",403,"forbidden");
  if(rec.planner && !draft) fail("Request a Codex caption to finish this Calendar upload.");
  const autoBatch = body.autoBatch;
  if (autoBatch !== undefined && (!me || !rec.planner || body.codex !== true || body.calendar !== true ||
      !autoBatch || autoBatch !== rec.planner.batch || rec.planner.version !== 1 || !mayPlan(rec,me)))
    fail("Check the selected uploads before scheduling.",409,"changed");
  const out = await commit(store, { name: rec.name, calendar:!!rec.planner || body.calendar===true, autoBatch }, now, rec.uploadRevision || 0, draft?by:null, ownWords);
  /* a camera-roll MOV keeps its own ending (commit names every file .mp4) */
  if (rec.type === "video/quicktime" && !out.already) {
    const done = await mutate(store, recKey(rec.name), null, (cur) => { if (!cur || cur.state !== "ready" || !/\.mp4$/.test(cur.fileName || "")) return { skip: true, value: cur }; cur.fileName = cur.fileName.replace(/\.mp4$/, ".mov"); return { value: cur }; }).catch(() => null);
    if (done && done.fileName) out.fileName = done.fileName;
  }
  await signal(store, now).catch(() => {});
  if (reference && !out.already) {
    const key = rec.hers ? "stock-hers" : B.ownPageOf(rec) ? B.OWN_KIND_PREFIX + B.ownPageOf(rec) : rec.group;
    const saved = await mutate(store, CUTS, {}, (doc) => {
      const prev = Array.isArray(doc[key]) ? doc[key] : [];
      doc[key] = [{ ...reference, id: rec.name }, ...prev.filter(x => x.id !== rec.name)].slice(0,20);
      return { value: true };
    }).catch(() => false);
    if (saved) out.referenceSaved = true;
    else out.warning = "Reference unavailable";
  }
  return { ...out, name: rec.name, group: rec.group, ...(rec.planner && out.state==="ready" ? {planner:rec.planner} : {}) };
}
/* GET posts/<name>/preview for an own upload: bytes start..end of the file itself, at most to the end of the piece
   `start` is in (the player asks for the next range by itself). -> {bytes, start, end, size, type} or null */
export async function ownPreview(store, name, start, end, me) {
  if (!NAME_RE.test(String(name || ""))) return null;
  const rec = await ownRead(store,recKey(name));
  // A deleted upload has no Drive preview. Don't fall through to that lookup.
  if (me && (rec?.deletedDraft || !rec && /^up[a-z0-9]{6,22}$/.test(name) && await ownRead(store,goneKey(name))))
    fail("Not found",404,"gone");
  if (!rec?.own) return null;
  const available = ["ready","taken","confirming"].includes(rec.state);
  if (me && (!mayReadUpload(rec,me) || (rec.planner && !available))) fail("Not found",404,"gone");
  if (!available) return null;
  if (start == null) return { size: rec.size, type: rec.type || "video/mp4" };
  if (!Number.isInteger(start) || start < 0 || start >= rec.size) return null;
  const i = Math.floor(start / CHUNK_BYTES), from = i * CHUNK_BYTES;
  const last = Math.min(Number.isInteger(end) ? end : rec.size - 1, rec.size - 1, from + CHUNK_BYTES - 1);
  const ab = await store.get(partKey(name, i), { type: "arrayBuffer" }).catch(() => null);
  if (!ab) return null;
  return { bytes: new Uint8Array(ab).subarray(start - from, last - from + 1), start, end: last, size: rec.size, type: rec.type || "video/mp4" };
}
/* its poster (a small JPEG the page made from the first frame), or "" */
export async function ownPoster(store, name, me, now = Date.now()) {
  if (!NAME_RE.test(String(name || ""))) return "";
  const rec = await ownRead(store,recKey(name));
  if (rec?.planner && !["ready","taken","confirming"].includes(rec.state) && !transferView(rec,now)) return "";
  return rec && rec.own && (!me || mayReadUpload(rec,me)) && typeof rec.poster === "string" && POSTER_RE.test(rec.poster) ? rec.poster : "";
}

// Old Content actions cannot reclassify, delete or share a Calendar upload.
// Only the browser's Library routes set this flag, never the request body.
function checkLibraryRecord(r) {
  if (r?.planner) fail("This video is managed in Calendar.",403,"forbidden");
}

/* 6 Dec 2026 (approve goes up at once): an undo of an approve may take its edit back out of Ready to post, but only
   while nobody holds it. canWithdraw runs BEFORE the undo moves anything; withdraw after it (the decision is gone by
   then, so the Mac can't begin it again; a piece or commit still on its way finds no record and stops). */
export async function canWithdraw(store, name) {
  if (!NAME_RE.test(String(name || ""))) return;
  if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) fail("It was already posted from Ready to post, so it can't be undone.", 409, "held");
  const r = await store.get(recKey(name), { type: "json" }).catch(() => null);
  checkLibraryRecord(r);
  if (r && r.state !== "uploading" && r.state !== "ready") fail((r.taken && r.taken.by ? r.taken.by : "Someone") + " already took it for posting: put it back first, then undo.", 409, "held");
}
export async function withdraw(store, name, opts = {libraryOnly:true}) {
  if (!NAME_RE.test(String(name || ""))) return false;
  const removed = await mutate(store, recKey(name), null, (cur) => {
    if (opts.libraryOnly) checkLibraryRecord(cur);
    if (!cur || (cur.state !== "uploading" && cur.state !== "ready")) return { skip: true };
    const state = cur.state;
    cur.state = "withdrawn";   /* first marked (a take or a piece arriving now is refused), then deleted */
    return { value: {state,sha256:cur.sha256} };
  });
  if (!removed) return false;
  // Only a successful withdrawal may leave a deletion marker. A concurrent
  // booking or conversion to a private draft must leave no marker or lost parts.
  if (opts.marker) {
    try { await store.setJSON(goneKey(name), opts.marker); }
    catch (e) {
      await mutate(store,recKey(name),null,cur=>{
        if (cur?.state!=="withdrawn" || cur.sha256!==removed.sha256) return {skip:true};
        cur.state=removed.state;
      });
      throw e;
    }
  }
  await dropParts(store, name).catch(() => {});
  await store.delete(recKey(name)).catch(() => {});
  return true;
}

/* 9 Dec 2026 (Luke: "add the option to delete things from the ready section in the content library in case we change
   mind or make some updates later"). POST posts/delete {name}: a video waiting in Ready (not taken, not going out)
   leaves HQ: its record and pieces are deleted (as Undo does) and postgone/<name>.json keeps the Mac mini from sending
   it again. The original in Drive is not touched. */
const goneKey = (name) => "postgone/" + name + ".json";
export async function remove(store, body, now, by, opts = {}) {
  const name = okName(body && body.name);
  const r = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (opts.libraryOnly) checkLibraryRecord(r);
  if (!r) fail("It isn't in Ready any more.", 404, "gone");
  if (r.state !== "ready" && r.state !== "uploading") fail("It's already been taken for posting: it can't be deleted from Ready. Cancel its posts first.", 409, "held");
  const marker = { name, at: now, by: String(by || "") };
  const gone = await withdraw(store, name, {libraryOnly:opts.libraryOnly,marker});
  if (!gone) fail("It was just taken for posting: nothing was deleted.", 409, "held");
  return { ok: true, name };
}

/* 9 Dec 2026 (Going out › Cancel › Stop the rest): a video already out somewhere and nothing more to go: it leaves
   Going out (as Laura's post_complete does), marked stopped */
export async function stopHeld(store, name, now, by) {
  let done = false;
  await mutate(store, recKey(name), null, (cur) => {
    if (!cur || !isHeld(cur) || isChecked(cur)) return { skip: true };
    cur.checked = { by: String(by || ""), at: now, stopped: true };
    done = true;
    return { value: cur };
  });
  return done;
}

/* 7 Dec 2026 (Start over; Luke: "i wanna start over once the new dashboard is built with the new edit ui"). POST
   posts/startover {confirm: "START OVER"} (Luke's own login only, the route checks): a clean slate for the new system.
   Deletes every edit still WAITING in HQ (post/<name>.json in uploading | ready | taken | confirming, with its
   postpart/<name>/* pieces), pieces left with no record, and the Review list cache (review.json). Never touches an
   edit already leaving (finishing) or gone (postused/), the decisions, the sightings (banks/seen), pages, groups or
   Drive (Luke cleared Drive by hand). A deleted TAKEN edit's take row is marked back (as Put it back does), so Done and
   the overdue counts don't keep asking about an edit that no longer exists; a take already seen posted somewhere keeps
   its row, so that post still shows. Answer: how many edits went. */
export const START_OVER_WORDS = "START OVER";
const WAITING = ["uploading", "ready", "taken", "confirming"];
export async function startOver(store, body, now) {
  const typed = String((body && body.confirm) || "").replace(/\s+/g, " ").trim().toUpperCase();
  if (typed !== START_OVER_WORDS) fail("Type START OVER to confirm. Nothing was deleted.", 400, "confirm");
  const recs = await records(store);
  let removed = 0, seen = null;
  for (const r of recs) {
    if (!WAITING.includes(r.state)) continue;
    let was = null;
    /* marked first, like withdraw: a take or a piece arriving now finds it gone */
    await mutate(store, recKey(r.name), null, (cur) => {
      if (!cur || !WAITING.includes(cur.state)) return { skip: true };
      was = { ...cur };
      cur.state = "withdrawn";
      return { value: cur };
    });
    if (!was) continue;
    await dropParts(store, r.name).catch(() => {});
    await store.delete(recKey(r.name)).catch(() => {});
    removed++;
    if (was.taken && was.taken.at != null) {
      if (!seen) seen = await B.readSeen(store, B.monthsBetween(now - 62 * 86400000, now + 86400000)).catch(() => []);
      if (!B.exactFor({ edit: r.name, page: was.taken.page, at: was.taken.at }, seen)) await B.markRowBack(store, r.name, was.taken.at, now).catch(() => {});
    }
  }
  /* pieces whose record is already gone (an upload that never finished) */
  const live = new Set(((await store.list({ prefix: "post/" })).blobs || []).map((x) => x.key));
  const orphans = ((await store.list({ prefix: "postpart/" })).blobs || []).map((x) => x.key).filter((k) => !live.has(recKey(k.split("/")[1])));
  await Promise.all(orphans.map((k) => store.delete(k).catch(() => {})));
  await store.delete("review.json").catch(() => {});
  return { ok: true, removed };
}

async function dropParts(store, name) {
  const keys = ((await store.list({ prefix: "postpart/" + name + "/" })).blobs || []).map((x) => x.key);
  await Promise.all(keys.map((k) => store.delete(k)));
}

/* ---------- Luke (the /hq login) ---------- */

/* the style of an edit: the decision's presetId, else its job's; null = Unsorted (a failed read is Unsorted too) */
async function presetOfDecision(store, d) {
  if (!d) return null;
  if (typeof d.presetId === "string" && d.presetId) return d.presetId;
  const job = String(d.job || "");
  if (!/^j[a-z0-9]{6,20}$/.test(job)) return null;
  const j = await store.get("jobs/" + job + ".json", { type: "json" }).catch(() => null);
  return j && typeof j.presetId === "string" && j.presetId ? j.presetId : null;
}
const hasPreset = (r) => !!r && Object.prototype.hasOwnProperty.call(r, "presetId");
/* a record from before style banks (no presetId key) is resolved once and written back. The write ONLY sets presetId
   while the key is still absent, never state or anything else: a take or a confirm landing meanwhile is never undone. */
async function resolveLegacy(store, rec) {
  if (hasPreset(rec)) return rec;
  const d = await store.get("decision/" + rec.name + ".json", { type: "json" }).catch(() => null);
  const presetId = await presetOfDecision(store, d);
  await mutate(store, recKey(rec.name), null, (cur) => {
    if (!cur || hasPreset(cur)) return { skip: true };
    cur.presetId = presetId;
    return { value: cur };
  }).catch(() => {});
  return { ...rec, presetId };
}

async function records(store, strict=false) {
  const keys = ((await store.list({ prefix: "post/" })).blobs || []).map((x) => x.key).filter((k) => /^post\/[^/]+\.json$/.test(k));
  return (await Promise.all(keys.map((k) => strict ? ownRead(store,k) : store.get(k, { type: "json" }).catch(() => null)))).filter((r) => r && NAME_RE.test(String(r.name || "")));
}
/* 8 Dec 2026: lines stored before the rename still said "Bad girl" / "Girl Power (BR)" */
export const lineNow = (s) => String(s || "").replace(/\bBad girl\b/g, "Female power (English)").replace(/\bGirl Power \(BR\)/g, "Female power (Brazil)");
export const postView = (r, titles = {}) => ({
  ...(r.own&&r.frame?{frame:r.frame,hasShort:hasShort(r)}:{}),
  id: r.name, fileName: r.fileName, size: r.size, chunks: r.chunks, chunk: CHUNK_BYTES, sha256: r.sha256, song: r.song, title: r.title || titles[r.song] || r.song,
  /* 8 Dec 2026 (Accounts v3): a video a person uploaded straight into the Library says so on its card */
  ...(r.own ? { own: true, by: r.by || "", ...(r.libraryCaption && r.state==="ready" ? { draft:Drafts.view(r) } : {}) } : {}),
  line: lineNow(r.line), film: r.film || "", tone: r.tone || "", readyAt: r.readyAt || 0,
  /* 6 Dec 2026: an edit that came without its preview id still offers one (findPreview looks it up in Drive), until a
     lookup found nothing there */
  preview: !!r.preview || !r.previewMissing,
});
/* + its style (5 Dec 2026): presetId null and "Unsorted" when it has none, or names a style no longer on HQ.
   7 Dec 2026 (Make rework): + group (its bank: banks.mjs groupOf, from its style) and groupLabel; family = the group (the
   pages it may go to); presetName = the group's name (a page still cached tags the card with it) */
const withPreset = (r, presets, titles, pages = []) => {
  const p = B.presetFor(r, presets), g = B.groupOf(r, presets);
  /* 26 Dec 2026: an own-niche video's bank is its niche's ("niche:<page id>", the upload kind), named by the niche */
  if (g === B.OWN_GROUP) {
    const k = B.OWN_KIND_PREFIX + B.ownPageOf(r), name = B.ownLabelOf(r, pages);
    return { ...postView(r, titles), presetId: null, presetName: name, family: k, group: k, groupLabel: name, ownPage: B.ownPageOf(r) };
  }
  return { ...postView(r, titles), presetId: p ? p.id : null, presetName: g ? groupLabel(g) : "Not sorted", family: g, group: g, groupLabel: groupLabel(g), ...(B.isHers(r) ? { hers: true } : {}) };
};
/* 5 Dec 2026: a HELD edit (taken, or said saved: confirming) with its saved marker, its undo and its posted status per
   platform (the same rule as Posted: banks.mjs heldStatus) */
const isHeld = (r) => (r.state === "taken" || r.state === "confirming") && !!r.taken;
/* 8 Dec 2026 (Accounts v3; Luke: "Laura, once she handles YouTube and sees all the lights are green, marks it as
   complete"): a held edit Laura completed (post_complete: rec.checked) has left Going out; the tidy-up takes its
   bytes next. Until she does, nothing takes a posted edit's video out of HQ. */
export const isChecked = (r) => !!(r && r.checked && Number(r.checked.at) > 0);
const takenView = (r, presets, titles, page = null, seen = [], now = Date.now()) => {
  const st = B.heldStatus(r, page, seen, now);
  const saved = r.state === "confirming";
  return { ...withPreset(r, presets, titles, page ? [page] : []), page: r.taken.page, pageName: r.taken.pageName, by: r.taken.by, takenAt: r.taken.at, state: r.state,
    saved, canUndo: saved && now < (r.confirmUntil || 0), undoUntil: saved ? r.confirmUntil || 0 : 0, platforms: st.platforms, held: st.held, markable: st.markable, tidyError: r.tidyError || "" };
};
export const heldView = (r, presets, titles, page, seen, now) => takenView(r, presets, titles, page, seen, now);
/* the sightings a set of held records needs (one read per month touched), none when nothing is held.
   review, 5 Dec 2026: at least the window posting_check reads (the last CHECK_DAYS days), so the held cards, finishDue
   and the bots never see different sightings */
async function seenFor(store, recs, now) {
  if (!recs.length) return [];
  const from = Math.min(now - B.CHECK_DAYS * 86400000, ...recs.map((r) => Number(r.taken.at) || now));
  return B.readSeen(store, B.monthsBetween(from - 86400000, now + 86400000));
}

/* GET posts: ready ones newest first (each with its style); the banks; `taken` = every HELD edit (5 Dec 2026: taken or
   said saved, until it is posted everywhere), each with saved, canUndo, undoUntil, platforms and its held line;
   `saving` = being tidied (finishing; and an old confirmation from before takes); `coming` = uploads on their way;
   low, the live pages, who may post */
export async function listPosts(store, now, titles = {}, me = null) {
  const [raw, presets, pages, gdoc, names] = await Promise.all([records(store), B.readPresets(store), B.readPages(store), store.get(B.GROUPS_KEY, { type: "json" }).catch(() => null), B.readHandleNames(store)]);
  const visible = raw.filter(r => !r.planner || mayReadUpload(r,me));
  const all = await Promise.all(visible.map((r) => (r.state === "uploading" ? r : resolveLegacy(store, r))));
  const transfers = visible.filter(r => r.planner && mayPlan(r,me)).map(r => transferView(r,now)).filter(Boolean);
  const items = await Promise.all(all.filter((r) => r.state === "ready").sort((a, b) => (b.readyAt || 0) - (a.readyAt || 0)).map(async (r) => {
    // Older uploads predate saved dimensions. This read never changes a draft.
    if(r.own && !r.frame)r={...r,frame:await uploadFrame(store,r).catch(()=>null)};
    const item = withPreset(r, presets, titles, pages);
    if(r.own){
      const uploader=!r.taken && mayPlan(r,me);
      if(me && !mayReadUpload(r,me)) {
        delete item.draft;
        item.preview=false;
      }
      item.shortStatus=await uploadComplete(store,r).catch(()=>false)?shortStatus(r):"check";
      if(item.shortStatus==="check")item.hasShort=false;
      if(uploader && item.shortStatus==="needed")item.canAddShort=true;
      if(uploader && item.draft){
        item.canResumeBooking=true;
        item.planner=plannerOf(r);
        item.draftFiles=draftFiles(r);
        if(item.shortStatus==="attached")item.shortSha256=r.youtubeFile.sha256;
      }
    }
    return item;
  }));
  const heldRecs = all.filter((r) => isHeld(r) && !isChecked(r)).sort((a, b) => (b.taken.at || 0) - (a.taken.at || 0));
  const seen = await seenFor(store, heldRecs, now);
  const taken = heldRecs.map((r) => takenView(r, presets, titles, pages.find((p) => p.id === r.taken.page) || null, seen, now));
  /* 9 Dec 2026 (Luke: "going out section should show ... who approved it"): the approval's who and when */
  const decs = await Promise.all(heldRecs.map((r) => (r.own ? null : store.get("decision/" + r.name + ".json", { type: "json" }).catch(() => null))));
  taken.forEach((t, i) => {
    const r = heldRecs[i], d = decs[i];
    if (r.own) { t.approvedBy = r.by || ""; t.approvedAt = r.decidedAt || 0; t.uploaded = true; }
    else if (d) { t.approvedBy = String(d.by || ""); t.approvedAt = Number(d.at) || 0; }
  });
  const saving = all.filter((r) => r.state === "finishing" || (r.state === "confirming" && !r.taken) || (isHeld(r) && isChecked(r)))
    .map((r) => ({ id: r.name, fileName: r.fileName, line: lineNow(r.line), undoUntil: r.confirmUntil || 0, canUndo: r.state === "confirming" && now < (r.confirmUntil || 0), tidyError: r.tidyError || "" }));
  /* 7 Dec 2026 (Make rework): one bank per group, each with its own low-stock line (set in Post) */
  const counts = B.readyCounts(all, presets), groups = B.groupsFrom(gdoc, presets);
  return {
    items, banks: [...B.banksFrom(groups, counts), ...B.ownBanks(all, pages)], taken, saving, coming: all.filter((r) => r.state === "uploading" && !r.own).length, chunk: CHUNK_BYTES, confirmMinutes: CONFIRM_MS / 60000, now,
    low: B.lowFrom(groups, counts), pages: pages.filter((p) => !p.retired).map((p) => ({ ...B.pageOut(p), shown: B.shownAll(p, names), shownName: B.shownName(p, names) })), posters: B.POSTERS.slice(), groups,
    /* 11 Dec 2026: her photos & videos wait in Ready while no live account group gets them */
    ...(items.some((it) => it.hers) && !pages.some((p) => !p.retired && B.getsHers(p)) ? { hersLine: B.HERS_NONE } : {}),
    uploadKinds: kindsOut(pages), ...(me ? {transfers} : {}),
  };
}

/* POST posts/take {name, page, by}: ready -> taken, for everyone at once. One winner: the loser hears who took it and
   for which page (409 "taken"). Then the take row the bots check is written; if it can't be, the take is undone
   (only if nothing else moved the record meanwhile) and the answer is 503: a taken edit always has a row. */
/* 8 Dec 2026 (Accounts v3): opts.platforms (autopost only, never the page's own body) = the farm apps this take is for;
   an app of the record that was not ticked is not waited for (YouTube, Laura's, always is while the record has it). */
/* 11 Dec 2026: each account by its CURRENT handle (the farm's), not the one it was added with */
const accountsLine = (page, names) => B.PLATFORMS.filter((pl) => page && page[pl]).map((pl) => "@" + B.shownHandle(page, pl, names) + " (" + B.PLATFORM_LABEL[pl] + ")").join(" · ");
export async function take(store, body, now, titles = {}, opts = {}) {
  const b = body && typeof body === "object" ? body : {};
  const name = okName(b.name);
  /* 5 Dec 2026 (stage A1): the route puts the logged-in person's name here; it was "Luke or Lilian" from the page */
  const by = String(b.by == null ? "" : b.by).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!by) fail("Who is posting? Log in again.");
  const [presets, pages, first, d, names] = await Promise.all([B.readPresets(store), B.readPages(store), store.get(recKey(name), { type: "json" }).catch(() => null),
    store.get("decision/" + name + ".json", { type: "json" }).catch(() => null), B.readHandleNames(store)]);
  if (opts.libraryOnly) checkLibraryRecord(first);
  const page = pages.find((p) => p.id === String(b.page || ""));
  if (!page) fail("Pick the accounts it's for.", 400, "page");
  if (page.retired) fail("Those accounts were removed from HQ: pick others.", 409, "retired");
  const only = opts && Array.isArray(opts.platforms) ? opts.platforms : null;
  /* 23 Dec 2026: a channel a phone runs is ticked like the phone's other accounts, so it is waited for only when it
     was ticked. It needs a 9:16 file all the same. */
  const phoneYt=B.youtubeOnPhone(page), withYt=!phoneYt || !only || only.includes("youtube");
  const paired=withYt && B.livePlatforms(page).includes("youtube");
  const shortHash=paired && first?.state==="ready"?await requireShort(store,first):null;
  const legacy = first && !hasPreset(first) ? await presetOfDecision(store, d) : null;
  const at = now;
  let gotPreset = null;
  const rec = await mutate(store, recKey(name), null, (cur) => {
    if (opts.libraryOnly) checkLibraryRecord(cur);
    if (cur && (cur.state === "taken" || cur.state === "confirming" || cur.state === "finishing") && cur.taken) {
      const tp = pages.find((p) => p.id === cur.taken.page);
      const e = new EditsError(cur.taken.by + " just took this one for " + (accountsLine(tp, names) || "other accounts") + ".", 409, "taken");
      e.extra = { by: cur.taken.by, page: cur.taken.page, pageName: cur.taken.pageName };
      throw e;
    }
    if (!cur || cur.state !== "ready") fail("That edit isn't in Ready to post any more.", 409, "gone");
    if (opts.expected && JSON.stringify(cur)!==JSON.stringify(opts.expected)) fail("The Library file changed. Preview the calendar again.",409,"stale");
    if(paired && cur.own && (first?.sha256!==cur.sha256 || first?.own!==cur.own ||
        first?.state!=="ready" || JSON.stringify(first.frame)!==JSON.stringify(cur.frame) ||
        JSON.stringify(first.youtubeFile)!==JSON.stringify(cur.youtubeFile) || !phoneYt && (opts.shortHash||null)!==shortHash))
      fail("Check the 9:16 version and use Schedule in Ready or Calendar.",409,"short");
    if (!hasPreset(cur)) cur.presetId = legacy;
    /* 7 Dec 2026 (Make rework): the edit's GROUP decides which pages may post it (no style needed) */
    const group = B.groupOf(cur, presets);
    if (!group) fail("HQ can't tell what kind of video this is: say what it is first.", 409, "unsorted");
    /* 26 Dec 2026: a video filed for one named niche goes to that niche's accounts only */
    if (group === B.OWN_GROUP && !B.mayTake(page, cur, group, pages))
      fail("This video was uploaded for " + B.ownLabelOf(cur, pages) + " only. Pick its accounts.", 409, "own");
    /* 7 Dec 2026 (Accounts): an account group may handle several styles (banks.mjs stylesOf: an old page = its family) */
    if (group !== B.OWN_GROUP && !B.handlesStyle(page, group)) fail((accountsLine(page, names) || "Those accounts") + (accountsLine(page, names).includes(" · ") ? " don't" : " doesn't") + " post " + groupLabel(group) + ". Pick accounts that do.");
    /* 11 Dec 2026 (Luke: "Herself Journal only"): her photos & videos only go to accounts marked for them */
    if (!B.mayPost(page, cur)) fail((accountsLine(page, names) || "Those accounts") + " never get her photos & videos. Choose the approved account group.", 409, "hers");
    /* 11 Dec 2026 (the niche lock): a type locked to one or more niches only goes to them */
    if (!B.mayTake(page, cur, group, pages)) {
      const to = pages.filter((p) => !p.retired && B.lockedTypes(p).includes(group)).map((p) => accountsLine(p, names) || p.name);
      fail(groupLabel(group) + " is locked to " + (to.join(" and ") || "other accounts") + ". Pick those, or unlock it in Accounts.", 409, "locked");
    }
    const preset = B.presetFor(cur, presets);
    gotPreset = { id: preset ? preset.id : "", name: group === B.OWN_GROUP ? B.ownLabelOf(cur, pages) : groupLabel(group), family: group };
    cur.state = "taken";
    /* 5 Dec 2026: the platforms this take waits for, as they are now (a platform still warming up is not one of them) */
    cur.taken = { page: page.id, pageName: B.shownName(page, names), family: group, by, at, platforms: B.livePlatforms(page).filter((pl) => !only || (pl === "youtube" && !phoneYt) || only.includes(pl)) };
    if (opts.onReserve) {
      cur.taken.reservation = randomUUID();
      opts.onReserve({ ...cur.taken });
    }
    return { value: cur };
  });
  const row = { edit: name, presetId: gotPreset.id, presetName: gotPreset.name, family: gotPreset.family, page: page.id, pageName: B.shownName(page, names), by, at, platforms: rec.taken.platforms,
    song: rec.song || "", title: rec.title || titles[rec.song] || rec.song || "", film: rec.film || "", scene: String((d && d.scene) || ""), line: lineNow(rec.line),
    caption: String((d && d.caption) || ""), seconds: d && Number.isFinite(d.duration) ? d.duration : null, back: null };
  try {
    await B.writeTakeRow(store, row);
  } catch {
    await mutate(store, recKey(name), null, (cur) => {
      if (!cur || cur.state !== "taken" || !cur.taken || cur.taken.at !== at || cur.taken.by !== by ||
          cur.taken.reservation !== rec.taken.reservation) return { skip: true };
      cur.state = "ready"; delete cur.taken;
      return { value: cur };
    }).catch(() => {});
    fail("Couldn't take it just now: nothing changed. Try again.", 503, "retry");
  }
  return { ok: true, id: name, taken: rec.taken, post: takenView(rec, presets, titles, page, [], now) };
}

/* POST posts/putback {name} (admin): a taken edit goes back in its bank (a download that failed or was abandoned).
   Refused once a bot saw it posted for that page since it was taken, and once it was said saved. */
export async function putBack(store, body, now, opts = {}) {
  /* opts.force (9 Dec 2026, Going out › Cancel): a video said "Saved to a phone" goes back too; cancelling is the person's
     choice, so "Undo Saved first" isn't asked of them */
  const force = !!(opts && opts.force);
  const name = okName(body && body.name);
  const first = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (opts.libraryOnly) checkLibraryRecord(first);
  if (!first) {
    if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) fail("It has already left HQ.", 409, "gone");
    fail("That edit isn't in Ready to post any more.", 409, "gone");
  }
  if ((first.state === "taken" || (force && first.state === "confirming")) && first.taken) {
    const seen = await B.readSeen(store, B.monthsBetween(Number(first.taken.at) - 86400000, now + 86400000));
    const ex = B.exactFor({ edit: name, page: first.taken.page, at: first.taken.at }, seen);
    if (ex) fail((ex.bot || "A bot") + " saw it posted on " + B.PLATFORM_LABEL[ex.platform] + ": it can't go back in the bank.", 409, "posted");
  }
  let was = null;
  await mutate(store, recKey(name), null, (cur) => {
    if (opts.libraryOnly) checkLibraryRecord(cur);
    if (!cur) fail("That edit isn't in Ready to post any more.", 409, "gone");
    if (cur.state === "confirming" && !force) fail("Undo \"Saved\" first.", 409, "confirming");
    if (cur.state === "finishing") fail("It has already left HQ.", 409, "gone");
    if (cur.state === "ready") fail("It's already in its bank.", 409, "ready");
    if ((cur.state !== "taken" && !(force && cur.state === "confirming")) || !cur.taken) fail("That edit isn't in Ready to post any more.", 409, "gone");
    if (opts.expectedFile && (cur.name !== opts.expectedFile.name || cur.sha256 !== opts.expectedFile.sha256 ||
        cur.readyAt !== opts.expectedFile.readyAt)) fail("The Library file changed. Reload first.",409,"stale");
    if (opts.expectedTake && JSON.stringify(cur.taken)!==JSON.stringify(opts.expectedTake)) fail("The Library booking changed. Reload first.",409,"stale");
    if (first.taken && cur.taken.at !== first.taken.at) fail("It was just taken again: reload.", 409, "taken");
    was = cur.taken;
    cur.putBacks = [{ page: cur.taken.page, by: cur.taken.by, at: cur.taken.at, back: now }, ...(Array.isArray(cur.putBacks) ? cur.putBacks : [])].slice(0, 5);
    cur.state = "ready"; delete cur.taken; delete cur.confirmUntil;
    return { value: cur };
  });
  /* the row is ignored anyway once the record is ready again (banks.mjs rowStanding); this only says so in the log */
  await B.markRowBack(store, name, was.at, now).catch(() => {});
  return { ok: true, id: name };
}

/* POST posts/sort {name, group} (admin): a ready edit whose group can't be told is filed under one (7 Dec 2026, Make
   rework: it was {name, preset}, a style's bank; an old page's {preset} still files it under that style's group) */
export async function sort(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const name = okName(b.name);
  let group = GROUPS.some((g) => g.key === b.group) ? b.group : "";
  let presetId = "";
  if (!group && b.preset != null && b.preset !== "") {
    const presets = await B.readPresets(store);
    const p = presets.find((x) => x.id === String(b.preset || ""));
    if (!p) fail("That style isn't on HQ any more. Pick another.");
    if (p.retired) fail(p.name + " is retired: pick another style.");
    group = p.family; presetId = p.id;
  }
  if (!group) fail("Say what it is: " + GROUPS.map((g) => g.label).join(", ").replace(/, ([^,]*)$/, " or $1") + ".");
  await mutate(store, recKey(name), null, (cur) => {
    checkLibraryRecord(cur);
    if (!cur || cur.state !== "ready") fail("Only an edit waiting in Ready to post can be filed.", 409, "gone");
    /* 26 Dec 2026: an own-niche video stays its niche's */
    if (B.isOwnFiled(cur)) fail("This video was uploaded for one niche only: it can't be filed under a type.", 409, "own");
    cur.group = group; cur.sortedAt = now;
    if (presetId) cur.presetId = presetId;
    return { value: cur };
  });
  return { ok: true, id: name, group, ...(presetId ? { presetId } : {}) };
}

/* GET posts/<name>/part/<i>: the bytes of one piece, once the edit is taken (or in its undo) */
export async function part(store, name, i) {
  if (!NAME_RE.test(String(name || ""))) return null;
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  const n = Number(i);
  if (!rec || (rec.state !== "taken" && rec.state !== "confirming") || !Number.isInteger(n) || n < 0 || n >= rec.chunks) return null;
  const ab = await store.get(partKey(name, n), { type: "arrayBuffer" });
  return ab ? new Uint8Array(ab) : null;
}

/* the Drive preview of a ready (or taken) post: {id, size} or null */
export async function previewOf(store, name) {
  if (!NAME_RE.test(String(name || ""))) return null;
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec || (rec.state !== "ready" && rec.state !== "taken" && rec.state !== "confirming") || !rec.preview || !rec.previewSize) return null;
  return { id: rec.preview, size: rec.previewSize };
}

/* 6 Dec 2026 (Luke: "trrying to organise some videos in hq unsorted section seeing no preview on unsorted section").
   An edit the Mac uploaded without its preview id (upload/begin's preview is optional) had no preview at all, so its
   card said "No preview". Its 540 px preview is still in Drive: <name>.preview.mp4, one of its decision's own files,
   moved at approval to the folder its decision's `moves` names. This finds it there (only a file that IS one of the
   decision's files and is not the video itself), keeps the id and size on the record, and answers {id, size}.
   A lookup that worked and found nothing marks the record previewMissing (the card then says "No preview" and Drive
   is not asked again); a Drive error marks nothing, so the next look tries again. */
export const PREVIEW_SUFFIX = ".preview.mp4";
export async function findPreview(store, drv, name) {
  if (!NAME_RE.test(String(name || "")) || !drv) return null;
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec || (rec.state !== "ready" && rec.state !== "taken" && rec.state !== "confirming")) return null;
  if (rec.preview && rec.previewSize) return { id: rec.preview, size: rec.previewSize };
  if (rec.previewMissing) return null;
  const d = await store.get("decision/" + name + ".json", { type: "json" }).catch(() => null);
  const files = d && Array.isArray(d.files) ? d.files.filter((f) => FILE_ID_RE.test(String(f || ""))) : [];
  if (!files.length) return null;
  const video = files[0];
  const folders = [];
  for (const m of Array.isArray(d.moves) ? d.moves : []) {
    if (Array.isArray(m) && m[0] !== video && files.includes(m[0]) && FILE_ID_RE.test(String(m[1] || "")) && !folders.includes(m[1])) folders.push(m[1]);
  }
  for (const f of [d.to, d.from]) if (FILE_ID_RE.test(String(f || "")) && !folders.includes(f)) folders.push(f);
  let hit = null;
  for (const folder of folders.slice(0, 4)) {
    const found = await drv.list(folder, { extra: "name = " + driveQuote(name + PREVIEW_SUFFIX), fields: "id,name,size" });
    hit = (found || []).find((x) => x && x.id !== video && files.includes(x.id) && Number(x.size) > 0) || null;
    if (hit) break;
  }
  await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.preview) return { skip: true };
    if (hit) { cur.preview = hit.id; cur.previewSize = Number(hit.size); delete cur.previewMissing; } else cur.previewMissing = true;
    return { value: cur };
  }).catch(() => {});
  return hit ? { id: hit.id, size: Number(hit.size) } : null;
}

/* POST posts/confirm {name}: "Saved to your phone? Yes", from taken (5 Dec 2026: it was from ready). From ready: 409
   "take-first" (an old cached page). 5 Dec 2026 (hold until posted): a marker with its 2-minute undo; the card stays
   in HQ until the edit is posted everywhere (only a page with no handle to check leaves after the 2 minutes). */
export async function confirm(store, body, now) {
  const name = okName(body && body.name);
  const r = await mutate(store, recKey(name), null, (cur) => {
    if (cur && cur.state === "ready") fail("Pick the page it's for first.", 409, "take-first");
    if (!cur || (cur.state !== "taken" && cur.state !== "confirming")) fail("That edit isn't in Ready to post any more.", 409, "gone");
    if (cur.state === "confirming") return { skip: true, value: cur };
    Object.assign(cur, { state: "confirming", confirmedAt: now, confirmUntil: now + CONFIRM_MS });
    return { value: cur };
  });
  return { ok: true, id: name, undoUntil: r.confirmUntil };
}
/* POST posts/unconfirm {name}: within the 2 minutes it goes back to taken (a record confirmed before style banks,
   with no `taken`, goes back to ready as it did) */
export async function unconfirm(store, body, now) {
  const name = okName(body && body.name);
  let state = "";
  await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.state !== "confirming" || !(now < cur.confirmUntil)) fail("Too late to undo: it has already left HQ.", 409, "late");
    cur.state = cur.taken ? "taken" : "ready"; delete cur.confirmedAt; delete cur.confirmUntil; delete cur.tidyError;
    state = cur.state;
    return { value: cur };
  });
  return { ok: true, id: name, state };
}

/* POST posts/posted {name, platform, url?} (admin, 5 Dec 2026): "Mark posted on TikTok" when a bot can't match the video
   (a light-green day sighting, say). Only a held edit, only a platform its take waits for; url optional, but an https
   link on that platform when given. Written as an exact sighting by the person (manual: true), with post_seen's own
   keeping rules; once every platform is posted finishDue moves it to 3 Used.
   7 Dec 2026 (Accounts): YouTube too (no bot checks it, so this is how a YouTube post is recorded), and
   {name, platforms: [..]} marks several of the group's accounts at once (every one is checked before any is written;
   url only with a single platform). The answer for one platform is as before; for several it adds platforms. */
export async function markPosted(store, body, now, by) {
  const b = body && typeof body === "object" ? body : {};
  const name = okName(b.name);
  const who = String(by == null ? "" : by).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
  if (!who) fail("Who is marking it? Log in again.", 401);
  const many = Array.isArray(b.platforms);
  const asked = (many ? b.platforms : [b.platform]).map((x) => String(x == null ? "" : x).trim().toLowerCase()).filter((x, i, a) => a.indexOf(x) === i);
  if (!asked.length || asked.some((x) => !B.PLATFORMS.includes(x))) fail("Which app: TikTok, Instagram or YouTube?");
  if (asked.length > 1 && b.url) fail("A link goes with one app at a time. Mark them one by one, or leave the link empty.", 400, "url");
  const pl = asked[0];
  const [rec, pages] = await Promise.all([store.get(recKey(name), { type: "json" }).catch(() => null), B.readPages(store)]);
  if (!rec) {
    if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) fail("It has already left HQ: it was posted everywhere.", 409, "gone");
    fail("That edit isn't in HQ any more.", 409, "gone");
  }
  if (rec.state === "finishing") fail("It's already leaving HQ: it was posted everywhere.", 409, "gone");
  if (!isHeld(rec)) fail("Only an edit taken for a page can be marked posted.", 409, "not-taken");
  const page = pages.find((p) => p.id === rec.taken.page) || null;
  const row = B.rowOfRecord(rec);
  const req = B.required(row, page);
  for (const x of asked) {
    if (!req.includes(x)) fail(req.length ? "This edit doesn't wait for " + B.PLATFORM_LABEL[x] + ": only " + req.map((y) => B.PLATFORM_LABEL[y]).join(" and ") + "."
      : page && page.retired ? page.name + " is retired, so there is nothing to mark: say it's saved on your phone and it leaves HQ."
        : (page ? page.name : "Its page") + " has no handle to check, so there is nothing to mark.", 400, "platform");
  }
  const url = b.url == null ? "" : String(b.url).trim();
  if (url && !B.urlOk(url, pl)) fail("The link must be the post's https link on " + (pl === "tiktok" ? "tiktok.com" : pl === "youtube" ? "youtube.com" : "instagram.com") + ". Or leave it empty.", 400, "url");
  const day = B.spDayOf(now);
  /* review, 5 Dec 2026: an exact already recorded since the take (a bot's, with the post's link) stays as it is */
  const kept = {};
  for (const x of asked) kept[x] = await B.writeSeen(store, { page: rec.taken.page, platform: x, match: "exact", edit: name, url, day, bot: who, manual: true, at: now, note: "" }, { keepAfter: rec.taken.at });
  const seen = await seenFor(store, [rec], now);
  const out = { ok: true, id: name, platform: pl, everywhere: B.postedEverywhere(row, page, seen) };
  if (many) out.platforms = asked;
  if (kept[pl]) { const ex = B.exactFor(row, seen, pl); out.already = true; out.by = (ex && ex.bot) || ""; }
  return out;
}

/* ---------- the tidy-up (after the undo): Drive, then the bytes, then the records ---------- */

/* Run after the Mac's poll and after Luke's list (ctx.after: never slowing either). At most `max` edits a run.
   Drive first: if it fails, the bytes stay, the edit stays held, and the next run tries again. -> {finished, failed}
   5 Dec 2026 (hold until posted everywhere): due = taken, or confirming past its undo, AND an exact sighting on every
   platform its take waits for. Only a take that waits for none (a page with no handle to check, or an old confirmation
   from before takes) keeps the old rule: "Saved? Yes" + 2 minutes. A finish that died half way is taken up again. The
   pages and the months of sightings are read once a run, and only when some record could be due. */
export async function finishDue(store, drv, rootId, now, { max = 3 } = {}) {
  const out = { finished: [], failed: [] };
  if (!drv || !rootId) return out;
  const waited = (r) => now >= (r.nextTryAt || 0);
  const pastUndo = (r) => r.state === "confirming" && now >= (r.confirmUntil || 0);
  const stale = (r) => r.state === "finishing" && now - (r.finishingAt || 0) >= FINISH_STALE_MS;
  const candidate = (r) => stale(r) || (waited(r) && (pastUndo(r) || (r.state === "taken" && !!r.taken)));
  const recs = (await records(store)).filter(candidate);
  if (!recs.length) return out;
  const withTake = recs.filter((r) => r.taken && r.state !== "finishing");
  let pages = [], seen = [];
  /* review, 5 Dec 2026: pages read strictly: if banks/pages.json can't be read, nothing with a take finishes this run
     (an empty list read as "no handle" once finished every saved edit). Old confirmations and stale finishes go on. */
  let pagesOk = true;
  if (withTake.length) {
    try { [pages, seen] = await Promise.all([B.readPagesStrict(store), seenFor(store, withTake, now)]); }
    catch { pagesOk = false; }
  }
  const isDue = (r) => {
    if (!r) return false;
    if (stale(r)) return true;
    if (!waited(r)) return false;
    if (!r.taken) return pastUndo(r); /* an old confirmation from before takes */
    if (!pagesOk) return false;
    if (r.state !== "taken" && !pastUndo(r)) return false;
    const page = pages.find((p) => p.id === r.taken.page) || null, row = B.rowOfRecord(r);
    if (!B.required(row, page).length) return pastUndo(r); /* nothing can confirm a post: Yes + 2 minutes */
    /* 8 Dec 2026 (Accounts v3): posted everywhere AND completed by Laura (post_complete): she is the one who closes it */
    return isChecked(r) && B.postedEverywhere(row, page, seen);
  };
  /* fewest failed tries first, then the oldest: one that keeps failing goes to the back of the line */
  const due = recs.filter(isDue)
    .sort((a, b) => (a.tries || 0) - (b.tries || 0) || (a.confirmUntil || (a.taken && a.taken.at) || 0) - (b.confirmUntil || (b.taken && b.taken.at) || 0) || (a.name < b.name ? -1 : 1)).slice(0, max);
  for (const r of due) {
    const name = r.name;
    const mine = await mutate(store, recKey(name), null, (cur) => {
      const ok = cur && isDue(cur);
      if (!ok) return { skip: true, value: null };
      /* where a failed tidy goes back to (it was always "confirming") */
      if (cur.state !== "finishing") cur.finishFrom = cur.state;
      cur.state = "finishing"; cur.finishingAt = now;
      return { value: cur };
    }).catch(() => null);
    if (!mine) continue;
    try {
      const d = await store.get("decision/" + name + ".json", { type: "json" });
      const moved = [], missing = [];
      const song = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String((d && d.song) || mine.song || "")) ? (d && d.song) || mine.song : "";
      if (d && song) {
        const to = await drv.path(rootId, USED + "/" + song, true);
        const moves = Array.isArray(d.moves) && d.moves.length ? d.moves : (d.files || []).map((f) => [f, d.to]);
        for (const [f, from] of moves) {
          if (from === to) continue;
          try { await drv.move(f, to, from); moved.push(f); } catch (e) { if (e && e.status === 404) missing.push(f); else throw e; }
        }
      }
      await dropParts(store, name);
      if (d) {
        await mutate(store, "decision/" + name + ".json", null, (cur) => (cur ? { value: Object.assign(cur, { usedAt: now }) } : { skip: true }));
        const month = new Date(Number(d.at) || now).toISOString().slice(0, 7);
        await mutate(store, "log/" + month + ".json", [], (list) => {
          const l = Array.isArray(list) ? list : [];
          const row = l.find((x) => x && x.id === name);
          if (!row) return { skip: true };
          row.usedAt = now;
          return { replace: l };
        });
      }
      const done = { ...mine, state: "used", usedAt: now, moved, missingInDrive: missing };
      delete done.got; delete done.tidyError; delete done.nextTryAt; delete done.finishFrom;
      await store.setJSON(usedKey(name), done);
      await store.delete(recKey(name));
      await signal(store, now);
      out.finished.push(name);
    } catch (e) {
      const why = String((e && e.message) || "Couldn't tidy up").slice(0, 160);
      await mutate(store, recKey(name), null, (cur) => {
        if (!cur || cur.state !== "finishing") return { skip: true };
        const tries = (cur.tries || 0) + 1;
        Object.assign(cur, { state: cur.finishFrom === "taken" ? "taken" : "confirming", tidyError: why, tries, nextTryAt: now + tidyBackoff(tries) });
        delete cur.finishFrom;
        return { value: cur };
      }).catch(() => {});
      out.failed.push(name);
    }
  }
  return out;
}
