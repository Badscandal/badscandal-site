/* HQ Edits › Ready to post (3 Dec 2026). Luke: "we can't have any automated activity on instagram, so no bots will
   ever take anything from the google drive folder": an approved edit is put IN HQ by the Mac mini, Luke downloads it
   to his phone and posts it by hand, and once he says it is saved HQ deletes it and moves its Drive files to 3 Used.
   Nobody touches Drive. Contract: mac-worker/READY-TO-POST.md on Luke's Mac (not in this repo).

   Why pieces: a Netlify function takes and gives at most ~6 MB buffered (a binary body travels base64, +33 %) and a
   streamed answer stops at 20 MB, while a finished edit is 25-30 MB. So the Mac sends the file in 3 MiB pieces and the
   phone fetches it in the same pieces and puts it together itself (js/hq-edits.js). A Blob object may be 5 GB.

   Blob store "edits" (the same store as the rest of Edits):
     post/<name>.json        the record while it is in HQ: uploading | ready | confirming | finishing
     postpart/<name>/<i>     the bytes, piece i (CHUNK_BYTES each, the last one shorter)
     postused/<name>.json    the record once it was saved and tidied (state "used"); the pieces are gone
   The worker key can only begin/chunk/commit; only Luke's login can list, download, confirm or undo. Nothing here is
   public: the bytes leave only through Luke's routes. The internal name stays in these records, never in the file
   (the Mac strips every tag before upload) and never in its file name (neutralName). */
import { createHash } from "node:crypto";
import { mutate } from "./staff.mjs";
import { EditsError, FINAL_MS, recipeLine, signal } from "./edits.mjs";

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
   Only an approved edit whose decision is final (past the 10-minute undo and a minute). Begin again with the same
   file = resume (have = the pieces already in). A ready, saved or used edit is never replaced. */
export async function begin(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const name = okName(b.name);
  const size = Number(b.size);
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) fail("Size: 1 byte to " + MAX_BYTES / 1048576 + " MB.");
  const hash = String(b.sha256 || "").toLowerCase();
  if (!SHA_RE.test(hash)) fail("sha256: 64 hex characters.");
  if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) return { ok: true, state: "used" };
  const d = await store.get("decision/" + name + ".json", { type: "json" }).catch(() => null);
  if (!d || d.choice !== "approve") fail("That edit isn't approved.", 404, "not-approved");
  if (now - (Number(d.at) || now) < FINAL_MS) fail("That approve can still be undone: send it after " + new Date((Number(d.at) || 0) + FINAL_MS).toISOString() + ".", 409, "not-final");
  /* the preview Luke watches is the Drive preview of this very decision (one of its files, never the video) */
  const preview = FILE_ID_RE.test(String(b.preview || "")) && (d.files || []).includes(b.preview) && b.preview !== (d.files || [])[0] ? b.preview : "";
  const previewSize = preview && Number.isInteger(b.previewSize) && b.previewSize > 0 ? b.previewSize : 0;
  const iso = new Date(now).toISOString();
  const rec = await mutate(store, recKey(name), null, (cur) => {
    if (cur && cur.state !== "uploading") return { skip: true, value: cur };
    if (cur && cur.sha256 === hash && cur.size === size) return { skip: true, value: cur };
    return {
      replace: {
        name, state: "uploading", size, sha256: hash, chunks: chunksFor(size), got: {}, song: String(d.song || ""), style: String(d.style || ""),
        film: String(d.film || ""), tone: String(d.tone || ""), line: recipeLine({ style: d.style, film: d.film, tone: d.tone, song: d.song }), preview, previewSize,
        decidedAt: Number(d.at) || 0, beganAt: iso,
      },
    };
  });
  const r = rec || (await store.get(recKey(name), { type: "json" }));
  return { ok: true, state: r.state, chunk: CHUNK_BYTES, chunks: r.chunks, have: r.state === "uploading" ? have(r) : [], ...(r.state !== "uploading" && r.sha256 !== hash ? { differs: true } : {}) };
}

/* PUT upload/chunk?name=&i= (raw bytes, header x-chunk-sha256). The piece must have its exact length and hash. */
export async function chunk(store, name, i, bytes, given, now) {
  name = okName(name);
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec) fail("Begin first.", 404, "not-begun");
  if (rec.state !== "uploading") return { ok: true, state: rec.state, already: true };
  const n = Number(i);
  if (!Number.isInteger(n) || n < 0 || n >= rec.chunks) fail("No piece " + String(i).slice(0, 10) + ": 0 to " + (rec.chunks - 1) + ".");
  if (bytes.length !== pieceLen(rec, n)) fail("Piece " + n + " must be " + pieceLen(rec, n) + " bytes; it was " + bytes.length + ".");
  const h = sha(bytes);
  if (h !== String(given || "").toLowerCase()) fail("Piece " + n + " arrived damaged (its sha256 doesn't match). Send it again.", 400, "hash");
  /* the store takes an ArrayBuffer: exactly this piece's bytes */
  await store.set(partKey(name, n), bytes.byteOffset === 0 && bytes.buffer.byteLength === bytes.length ? bytes.buffer : bytes.slice().buffer);
  const after = await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.state !== "uploading" || cur.sha256 !== rec.sha256) return { skip: true, value: cur };
    cur.got = { ...(cur.got || {}), [n]: h };
    return { value: cur };
  });
  return { ok: true, state: "uploading", have: after ? have(after).length : 0, at: now };
}

/* POST upload/commit {name}: every piece in, then the whole file is read back and hashed. Only then "ready". */
export async function commit(store, body, now) {
  const name = okName(body && body.name);
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec) {
    if (await store.get(usedKey(name), { type: "json" }).catch(() => null)) return { ok: true, state: "used", already: true };
    fail("Begin first.", 404, "not-begun");
  }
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
  /* pieces of an older try beyond this file's end go */
  const extra = ((await store.list({ prefix: "postpart/" + name + "/" })).blobs || []).map((x) => x.key).filter((k) => Number(k.split("/").pop()) >= rec.chunks);
  await Promise.all(extra.map((k) => store.delete(k).catch(() => {})));
  const done = await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.state !== "uploading" || cur.sha256 !== rec.sha256) return { skip: true, value: cur };
    Object.assign(cur, { state: "ready", readyAt: now, fileName: neutralName(now) });
    return { value: cur };
  });
  return { ok: true, state: done ? done.state : "ready", fileName: done ? done.fileName : rec.fileName };
}

async function dropParts(store, name) {
  const keys = ((await store.list({ prefix: "postpart/" + name + "/" })).blobs || []).map((x) => x.key);
  await Promise.all(keys.map((k) => store.delete(k)));
}

/* ---------- Luke (the /hq login) ---------- */

async function records(store) {
  const keys = ((await store.list({ prefix: "post/" })).blobs || []).map((x) => x.key).filter((k) => /^post\/[^/]+\.json$/.test(k));
  return (await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)))).filter((r) => r && NAME_RE.test(String(r.name || "")));
}
export const postView = (r, titles = {}) => ({
  id: r.name, fileName: r.fileName, size: r.size, chunks: r.chunks, chunk: CHUNK_BYTES, sha256: r.sha256, song: r.song, title: titles[r.song] || r.song,
  line: r.line || "", film: r.film || "", tone: r.tone || "", readyAt: r.readyAt || 0, preview: !!r.preview,
});
/* GET posts: ready ones newest first; `saving` = said saved, still in its undo or being tidied; `coming` = uploads on their way */
export async function listPosts(store, now, titles = {}) {
  const all = await records(store);
  const items = all.filter((r) => r.state === "ready").sort((a, b) => (b.readyAt || 0) - (a.readyAt || 0)).map((r) => postView(r, titles));
  const saving = all.filter((r) => r.state === "confirming" || r.state === "finishing")
    .map((r) => ({ id: r.name, fileName: r.fileName, line: r.line || "", undoUntil: r.confirmUntil || 0, canUndo: r.state === "confirming" && now < (r.confirmUntil || 0), tidyError: r.tidyError || "" }));
  return { items, saving, coming: all.filter((r) => r.state === "uploading").length, chunk: CHUNK_BYTES, confirmMinutes: CONFIRM_MS / 60000, now };
}

/* GET posts/<name>/part/<i>: the bytes of one piece, while the edit is ready (or in its undo) */
export async function part(store, name, i) {
  if (!NAME_RE.test(String(name || ""))) return null;
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  const n = Number(i);
  if (!rec || (rec.state !== "ready" && rec.state !== "confirming") || !Number.isInteger(n) || n < 0 || n >= rec.chunks) return null;
  const ab = await store.get(partKey(name, n), { type: "arrayBuffer" });
  return ab ? new Uint8Array(ab) : null;
}

/* the Drive preview of a ready post: {id, size} or null */
export async function previewOf(store, name) {
  if (!NAME_RE.test(String(name || ""))) return null;
  const rec = await store.get(recKey(name), { type: "json" }).catch(() => null);
  if (!rec || (rec.state !== "ready" && rec.state !== "confirming") || !rec.preview || !rec.previewSize) return null;
  return { id: rec.preview, size: rec.previewSize };
}

/* POST posts/confirm {name}: "Saved to your phone? Yes". Hidden from the list at once; tidied after CONFIRM_MS. */
export async function confirm(store, body, now) {
  const name = okName(body && body.name);
  const r = await mutate(store, recKey(name), null, (cur) => {
    if (!cur || (cur.state !== "ready" && cur.state !== "confirming")) fail("That edit isn't in Ready to post any more.", 409, "gone");
    if (cur.state === "confirming") return { skip: true, value: cur };
    Object.assign(cur, { state: "confirming", confirmedAt: now, confirmUntil: now + CONFIRM_MS });
    return { value: cur };
  });
  return { ok: true, id: name, undoUntil: r.confirmUntil };
}
/* POST posts/unconfirm {name}: within the 2 minutes it goes back to Ready to post */
export async function unconfirm(store, body, now) {
  const name = okName(body && body.name);
  await mutate(store, recKey(name), null, (cur) => {
    if (!cur || cur.state !== "confirming" || !(now < cur.confirmUntil)) fail("Too late to undo: it has already left HQ.", 409, "late");
    cur.state = "ready"; delete cur.confirmedAt; delete cur.confirmUntil; delete cur.tidyError;
    return { value: cur };
  });
  return { ok: true, id: name };
}

/* ---------- the tidy-up (after the undo): Drive, then the bytes, then the records ---------- */

/* Run after the Mac's poll and after Luke's list (ctx.after: never slowing either). At most `max` edits a run.
   Drive first: if it fails, the bytes stay, the edit stays hidden, and the next run tries again. -> {finished, failed} */
export async function finishDue(store, drv, rootId, now, { max = 3 } = {}) {
  const out = { finished: [], failed: [] };
  if (!drv || !rootId) return out;
  const isDue = (r) => (r.state === "confirming" && now >= (r.confirmUntil || 0) && now >= (r.nextTryAt || 0)) || (r.state === "finishing" && now - (r.finishingAt || 0) >= FINISH_STALE_MS);
  /* fewest failed tries first, then the oldest confirmation: one that keeps failing goes to the back of the line */
  const due = (await records(store)).filter(isDue)
    .sort((a, b) => (a.tries || 0) - (b.tries || 0) || (a.confirmUntil || 0) - (b.confirmUntil || 0) || (a.name < b.name ? -1 : 1)).slice(0, max);
  for (const r of due) {
    const name = r.name;
    const mine = await mutate(store, recKey(name), null, (cur) => {
      const ok = cur && isDue(cur);
      if (!ok) return { skip: true, value: null };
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
      delete done.got; delete done.tidyError; delete done.nextTryAt;
      await store.setJSON(usedKey(name), done);
      await store.delete(recKey(name));
      await signal(store, now);
      out.finished.push(name);
    } catch (e) {
      const why = String((e && e.message) || "Couldn't tidy up").slice(0, 160);
      await mutate(store, recKey(name), null, (cur) => {
        if (!cur || cur.state !== "finishing") return { skip: true };
        const tries = (cur.tries || 0) + 1;
        Object.assign(cur, { state: "confirming", tidyError: why, tries, nextTryAt: now + tidyBackoff(tries) });
        return { value: cur };
      }).catch(() => {});
      out.failed.push(name);
    }
  }
  return out;
}
