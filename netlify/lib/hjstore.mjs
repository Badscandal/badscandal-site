/* HQ: add her own photos & videos to Herself Journal's store, from Make (11 Dec 2026).
   Luke: "also give me an option to add our own photos to her photos & videos section in the make section because lilian
   has 10 videos and 20 photos she wants to add build that now".

   The store itself is a Drive folder the Mac mini reads (mac-worker/worker/jobs.py hj_media: <driveEditsRoot>/8 Machine
   files/Herself Journal/Store); HQ can't write there. So a file Luke or Lilian adds waits here, in pieces, until the Mac
   mini's next poll hands it over: the poll's answer lists it (hjStore.uploads), the Mac reads its pieces (GET
   hjstore/part), puts the file in the Store folder (a HEIC photo as a JPG) and acks it (POST hjstore/ack): HQ then
   deletes its copy. Removing one from Make (POST hjstore/remove) is the same road: the Mac moves the file into the
   Store's "Removed" folder (never deleted) and acks.

   Keys (the edits store):
     hjup/<id>.json      {id, name, size, type, kind: photo|video, chunks, got: {i: sha256}, state: uploading|ready|failed,
                          by, at, readyAt?, error?}
     hjpart/<id>/<i>     the pieces (3 MB each, the last one smaller)
     hjremove.json       {items: [{media, by, at}]}
   An upload left unfinished for 12 hours, or failed and shown for 3 days, is dropped at the next begin or list. */
import { EditsError } from "./edits.mjs";
import { mutate } from "./staff.mjs";
import { CHUNK_BYTES } from "./posts.mjs";

const fail = (m, s = 400, code) => { throw new EditsError(m, s, code); };
export const HS_MAX = 600 * 1024 * 1024;          /* her phone videos can be 100+ MB */
export const HS_PER_POLL = 40;                     /* at most this many listed in one poll answer */
const STALE_MS = 12 * 3600000, FAILED_SHOWN_MS = 3 * 86400000;
const ID_RE = /^hs[a-z0-9]{8,20}$/;
const HJ_ID_RE = /^hj-[a-z0-9][a-z0-9-]{0,40}$/;
const SHA_RE = /^[a-f0-9]{64}$/;
export const HS_TYPES = {
  ".jpg": ["photo", "image/jpeg"], ".jpeg": ["photo", "image/jpeg"], ".png": ["photo", "image/png"], ".webp": ["photo", "image/webp"],
  ".heic": ["photo", "image/heic"], ".heif": ["photo", "image/heif"], ".mp4": ["video", "video/mp4"], ".mov": ["video", "video/quicktime"], ".m4v": ["video", "video/mp4"],
};
const upKey = (id) => "hjup/" + id + ".json";
const partKey = (id, i) => "hjpart/" + id + "/" + i;
const REMOVE_KEY = "hjremove.json";
const chunksFor = (size) => Math.max(1, Math.ceil(size / CHUNK_BYTES));
const pieceSize = (rec, i) => (i < rec.chunks - 1 ? CHUNK_BYTES : rec.size - CHUNK_BYTES * (rec.chunks - 1));

/* who may add or remove: Luke's own login, or Lilian's */
export const mayAdd = (me) => !!me && (me.owner === true || /^lilian\b/i.test(String(me.name || "").trim()));

/* a plain, safe file name: letters, digits, spaces, dots, dashes and underscores; the ending kept (lower case) */
export function cleanName(v) {
  const s = String(v == null ? "" : v).replace(/^.*[\\/]/, "").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const m = /^(.*?)(\.[A-Za-z0-9]{2,5})$/.exec(s);
  if (!m) return null;
  const ext = m[2].toLowerCase();
  if (!HS_TYPES[ext]) return null;
  const stem = m[1].replace(/[^A-Za-z0-9 ._-]+/g, " ").replace(/\s+/g, " ").replace(/^[ ._-]+|[ ._-]+$/g, "").slice(0, 60) || "upload";
  return stem + ext;
}
const extOf = (name) => (/\.[a-z0-9]{2,5}$/.exec(name) || [""])[0];

async function listKeys(store, prefix) {
  return ((await store.list({ prefix })).blobs || []).map((x) => x.key);
}
async function dropParts(store, id) {
  for (const k of await listKeys(store, "hjpart/" + id + "/")) await store.delete(k).catch(() => {});
}
async function allUps(store) {
  const keys = (await listKeys(store, "hjup/")).filter((k) => /^hjup\/hs[a-z0-9]+\.json$/.test(k));
  return (await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)))).filter((r) => r && ID_RE.test(String(r.id || "")));
}
async function tidy(store, ups, now) {
  const keep = [];
  for (const r of ups) {
    const old = (r.state === "uploading" && now - (Number(r.at) || 0) > STALE_MS) || (r.state === "failed" && now - (Number(r.failedAt) || 0) > FAILED_SHOWN_MS);
    if (old) { await dropParts(store, r.id); await store.delete(upKey(r.id)).catch(() => {}); } else keep.push(r);
  }
  return keep;
}

/* POST hjstore/begin {name, size, type?} (Luke or Lilian) -> {ok, id, chunk, chunks, have: []} */
export async function begin(store, body, now, by, rand = Math.random) {
  const b = body && typeof body === "object" ? body : {};
  const name = cleanName(b.name);
  if (!name) fail("That isn't a photo or video the store takes: JPG, PNG, HEIC, WEBP, MP4 or MOV.", 400, "type");
  const size = Number(b.size);
  if (!Number.isInteger(size) || size < 1) fail("That file is empty.");
  if (size > HS_MAX) fail(name + " is too big: up to " + HS_MAX / 1048576 + " MB.", 400, "too-big");
  const [kind, type] = HS_TYPES[extOf(name)];
  const who = String(by == null ? "" : by).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
  if (!who) fail("Who is adding it? Log in again.");
  await tidy(store, await allUps(store), now);
  const id = "hs" + now.toString(36) + Math.floor(rand() * 36 ** 5).toString(36).padStart(5, "0");
  const rec = { id, name, size, type, kind, chunks: chunksFor(size), got: {}, state: "uploading", by: who, at: now };
  await store.setJSON(upKey(id), rec);
  return { ok: true, id, chunk: CHUNK_BYTES, chunks: rec.chunks, have: [] };
}

async function sha256(bytes) {
  const d = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/* POST hjstore/chunk?id=&i= (raw bytes, x-chunk-sha256) -> {ok, have} */
export async function chunk(store, id, i, bytes, given) {
  id = String(id || "");
  if (!ID_RE.test(id)) fail("Start the upload again.", 404, "not-begun");
  const rec = await store.get(upKey(id), { type: "json" }).catch(() => null);
  if (!rec || rec.state !== "uploading") fail("Start the upload again.", 404, "not-begun");
  const k = Number(i);
  if (!Number.isInteger(k) || k < 0 || k >= rec.chunks) fail("Which piece?");
  if (!(bytes instanceof Uint8Array) || bytes.length !== pieceSize(rec, k)) fail("That piece is the wrong size.");
  const h = await sha256(bytes);
  if (given != null && given !== "" && String(given).toLowerCase() !== h) fail("That piece arrived damaged. Try again.", 400, "sha");
  await store.set(partKey(id, k), bytes);
  const out = await mutate(store, upKey(id), null, (cur) => {
    if (!cur || cur.state !== "uploading") return { skip: true, value: cur };
    cur.got = { ...(cur.got || {}), [k]: h };
    return { value: cur };
  });
  return { ok: true, have: Object.keys((out && out.got) || {}).map(Number).sort((a, b) => a - b) };
}

/* POST hjstore/finish {id} -> {ok, name}: every piece is here; the Mac mini takes it at its next poll */
export async function finish(store, body, now) {
  const id = String((body && body.id) || "");
  if (!ID_RE.test(id)) fail("Start the upload again.", 404, "not-begun");
  let missing = 0;
  const out = await mutate(store, upKey(id), null, (cur) => {
    if (!cur) fail("Start the upload again.", 404, "not-begun");
    if (cur.state === "ready") return { skip: true, value: cur };
    if (cur.state !== "uploading") fail("Start the upload again.", 409, "not-begun");
    missing = cur.chunks - Object.keys(cur.got || {}).length;
    if (missing > 0) return { skip: true, value: cur };
    cur.state = "ready"; cur.readyAt = now;
    return { value: cur };
  });
  if (missing > 0) fail(missing + (missing === 1 ? " piece is" : " pieces are") + " still missing. Try again.", 409, "missing");
  return { ok: true, id, name: out.name };
}

/* GET hjstore (Luke or Lilian): what is on its way to the Mac mini, and what failed -> {items, removing} */
export async function list(store, now) {
  const ups = await tidy(store, await allUps(store), now);
  const rem = await store.get(REMOVE_KEY, { type: "json" }).catch(() => null);
  return {
    items: ups.filter((r) => r.state !== "uploading").sort((a, b) => (a.at || 0) - (b.at || 0)).map((r) => ({ id: r.id, name: r.name, kind: r.kind, size: r.size, state: r.state, by: r.by, at: r.at, ...(r.error ? { error: r.error } : {}) })),
    removing: rem && Array.isArray(rem.items) ? rem.items.map((x) => x.media) : [],
  };
}

/* POST hjstore/remove {media} (Luke or Lilian): the Mac mini moves it to the Store's Removed folder (never deleted) */
export async function remove(store, body, now, by) {
  const media = String((body && body.media) || "");
  if (!HJ_ID_RE.test(media)) fail("Which one?");
  await mutate(store, REMOVE_KEY, { items: [] }, (d) => {
    const items = d && Array.isArray(d.items) ? d.items : [];
    if (items.some((x) => x.media === media)) return { skip: true };
    return { replace: { items: items.concat({ media, by: String(by || "").slice(0, 40), at: now }).slice(-60) } };
  });
  return { ok: true, media };
}

/* the poll's answer: what the Mac mini should fetch or move -> {uploads: [{id, name, size, kind, chunks, chunk}], removes} */
export async function pending(store) {
  const ups = (await allUps(store)).filter((r) => r.state === "ready").sort((a, b) => (a.readyAt || 0) - (b.readyAt || 0)).slice(0, HS_PER_POLL);
  const rem = await store.get(REMOVE_KEY, { type: "json" }).catch(() => null);
  return { uploads: ups.map((r) => ({ id: r.id, name: r.name, size: r.size, kind: r.kind, chunks: r.chunks, chunk: CHUNK_BYTES })), removes: rem && Array.isArray(rem.items) ? rem.items.map((x) => x.media) : [] };
}

/* GET hjstore/part?id=&i= (the worker's key): one piece of a ready upload -> bytes or null */
export async function part(store, id, i) {
  id = String(id || "");
  if (!ID_RE.test(id)) return null;
  const rec = await store.get(upKey(id), { type: "json" }).catch(() => null);
  const k = Number(i);
  if (!rec || rec.state !== "ready" || !Number.isInteger(k) || k < 0 || k >= rec.chunks) return null;
  const ab = await store.get(partKey(id, k), { type: "arrayBuffer" }).catch(() => null);
  return ab ? new Uint8Array(ab) : null;
}

/* POST hjstore/ack (the worker's key) {id, ok, error?} | {remove, ok, error?}: done (HQ deletes its copy) or failed */
export async function ack(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  if (typeof b.remove === "string") {
    if (!HJ_ID_RE.test(b.remove)) fail("Which one?");
    await mutate(store, REMOVE_KEY, { items: [] }, (d) => {
      const items = d && Array.isArray(d.items) ? d.items : [];
      if (!items.some((x) => x.media === b.remove)) return { skip: true };
      return { replace: { items: items.filter((x) => x.media !== b.remove) } };
    });
    return { ok: true };
  }
  const id = String(b.id || "");
  if (!ID_RE.test(id)) fail("Which upload?");
  const rec = await store.get(upKey(id), { type: "json" }).catch(() => null);
  if (!rec) return { ok: true, gone: true };
  await dropParts(store, id);
  if (b.ok === true) { await store.delete(upKey(id)).catch(() => {}); return { ok: true }; }
  const error = String(b.error == null ? "" : b.error).replace(/[\u0000-\u001f]/g, " ").replace(/(^|\s)\/\S*/g, "$1…").trim().slice(0, 160) || "The Mac mini couldn't add it.";
  await store.setJSON(upKey(id), { ...rec, got: {}, state: "failed", error, failedAt: now });
  return { ok: true };
}
