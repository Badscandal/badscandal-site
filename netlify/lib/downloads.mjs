/* Social Farm › Make › Downloads (6 Dec 2026). Luke: "in the social farm page theres an option to add a download link
   i add it there and it instantly goes to the mac mini and begins downloading in the open torrent app on the desktop".

   Luke pastes a magnet link (or an https link to a .torrent file) in HQ. It is kept in one Blob document, the doorbell
   rings (the same empty ntfy ring as Make), and MagnetDown, the torrent app on the Mac mini's desktop, asks for it
   at once with the worker key, starts it and reports its progress back every few seconds.

   Blob store "edits":
     downloads/list.json   { items: [item, ...newest first] }   (at most MAX_ITEMS; finished ones go first)
     downloads/beat.json   { at, app, v }                         MagnetDown's last call (the "open on the Mac" light)
   An item: { id, link, name, hash, by, addedAt, state, progress, down, up, peers, seeds, eta, size, note, seenAt }
   States: waiting (in HQ) -> sent (MagnetDown has it) -> downloading | paused | done ("Completed") | error;
           (7 Dec 2026: MagnetDown never seeds: a finished download is removed there and reported done once. "seeding"
           stays accepted for an old copy of MagnetDown.)
           Luke's Stop: stopping -> stopped (MagnetDown removes the torrent; files already downloaded stay).
   No key, path or file list is ever stored: only the link, the torrent's name and its numbers. */
import { EditsError } from "./edits.mjs";
import { mutate } from "./staff.mjs";

export const LIST = "downloads/list.json";
export const BEAT = "downloads/beat.json";
export const MAX_ITEMS = 40;
export const LINK_MAX = 8192;
export const ONLINE_MS = 90 * 1000;
export const POLL_MS = 5000;
const STATES = ["waiting", "sent", "downloading", "seeding", "paused", "done", "error", "stopping", "stopped"];
const MAC_STATES = ["downloading", "seeding", "paused", "done", "error", "stopped", "checking", "searching"];
const OPEN = ["waiting", "sent", "downloading", "seeding", "paused", "stopping"];

const fail = (msg, status = 400, code) => { const e = new EditsError(msg, status); if (code) e.code = code; throw e; };
const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const num = (v, lo, hi) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : 0; };

/* the torrent's info-hash from a magnet (v1 hex or base32, or v2 btmh), lower-cased; "" when there is none */
export function magnetHash(link) {
  const m = /[?&]xt=urn:(btih|btmh):([^&]+)/i.exec(link || "");
  if (!m) return "";
  const v = decodeURIComponent(m[2]).trim();
  if (m[1].toLowerCase() === "btih") {
    if (/^[0-9a-f]{40}$/i.test(v)) return v.toLowerCase();
    if (/^[a-z2-7]{32}$/i.test(v)) return b32hex(v.toUpperCase());
    return "";
  }
  return /^1220[0-9a-f]{64}$/i.test(v) ? v.toLowerCase() : "";
}
function b32hex(s) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "", out = "";
  for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, "0");
  for (let i = 0; i + 4 <= bits.length; i += 4) out += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return out.slice(0, 40);
}
/* the name a magnet carries (dn=), for the card before MagnetDown knows better */
export function magnetName(link) {
  const m = /[?&]dn=([^&]*)/i.exec(link || "");
  if (!m) return "";
  try { return str(decodeURIComponent(m[1].replace(/\+/g, " ")), 200); } catch { return str(m[1], 200); }
}

/* a magnet link, or an http(s) link to a .torrent file; anything else is a plain 400 */
export function checkLink(raw) {
  const link = String(raw == null ? "" : raw).trim();
  if (!link) fail("Paste a magnet link first.");
  if (link.length > LINK_MAX) fail("That link is too long.");
  if (/\s/.test(link)) fail("That's more than one link. Paste one at a time.");
  if (/^magnet:\?/i.test(link)) {
    const hash = magnetHash(link);
    if (!hash) fail("That magnet link has no torrent hash (xt=urn:btih:…). Copy the whole link again.");
    return { link, hash, name: magnetName(link) };
  }
  if (/^https?:\/\/[^\s/]+\/\S+/i.test(link)) {
    let name = "";
    try { name = str(decodeURIComponent(new URL(link).pathname.split("/").pop() || ""), 200); } catch {}
    return { link, hash: "", name: name.replace(/\.torrent$/i, "") };
  }
  fail("That isn't a magnet link. It should start with magnet:?");
}

const newId = () => "d" + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 8);

async function readList(store) {
  const d = await store.get(LIST, { type: "json" }).catch(() => null);
  return d && Array.isArray(d.items) ? d.items : [];
}
/* keep the list short: the oldest finished items go first, open ones are never dropped */
function trim(items) {
  const out = items.slice();
  for (let i = out.length - 1; out.length > MAX_ITEMS && i >= 0; i--) if (OPEN.indexOf(out[i].state) < 0) out.splice(i, 1);
  return out;
}
const fix = (doc) => (doc && Array.isArray(doc.items) ? doc : { items: [] });

/* POST downloads { link } (Luke) -> { ok, item } */
export async function add(store, body, now, by) {
  const { link, hash, name } = checkLink(body && body.link);
  return mutate(store, LIST, { items: [] }, (doc) => {
    const d = fix(doc);
    const same = d.items.filter((x) => OPEN.indexOf(x.state) >= 0 && ((hash && x.hash === hash) || x.link === link))[0];
    if (same) fail("That one is already on its way: " + (same.name || "the same torrent") + ".", 409, "duplicate");
    const item = { id: newId(), link, name, hash, by: str(by, 40), addedAt: now, state: "waiting", progress: 0, down: 0, up: 0, peers: 0, seeds: 0, eta: null, size: 0, note: "", seenAt: 0 };
    d.items.unshift(item);
    return { replace: { items: trim(d.items) }, value: { ok: true, item: view(item) } };
  });
}

/* POST downloads/stop { id } (Luke): one still in HQ simply goes; one on the Mac is stopped there (files stay) */
export async function stop(store, body, now) {
  const id = str(body && body.id, 40);
  return mutate(store, LIST, { items: [] }, (doc) => {
    const d = fix(doc);
    const it = d.items.filter((x) => x.id === id)[0];
    if (!it) fail("That download isn't in the list any more.", 404, "gone");
    if (it.state === "waiting") { d.items = d.items.filter((x) => x.id !== id); return { replace: d, value: { ok: true, gone: true } }; }
    if (OPEN.indexOf(it.state) < 0 || it.state === "stopping") return { skip: true, value: { ok: true, item: view(it) } };
    it.state = "stopping"; it.note = "Stopping on the Mac mini…"; it.stopAt = now;
    return { replace: d, value: { ok: true, item: view(it) } };
  });
}

/* POST downloads/clear { id } (Luke): take a finished, stopped or failed one off the list */
export async function clear(store, body) {
  const id = str(body && body.id, 40);
  return mutate(store, LIST, { items: [] }, (doc) => {
    const d = fix(doc);
    const it = d.items.filter((x) => x.id === id)[0];
    if (!it) return { skip: true, value: { ok: true, gone: true } };
    if (["done", "stopped", "error"].indexOf(it.state) < 0) fail("Stop it first. Only finished, stopped or failed downloads come off the list.", 409, "open");
    d.items = d.items.filter((x) => x.id !== id);
    return { replace: d, value: { ok: true, gone: true } };
  });
}

/* POST downloads/pull (worker key, MagnetDown): { app, v, have: [ids it holds], status: [{id, state, ...numbers}] }
   -> { ok, add: [{id, link, name}], stop: [ids], pollMs, now }. Anything MagnetDown doesn't hold yet (waiting, or sent
   but never confirmed, e.g. it closed before adding it) is handed out again; MagnetDown skips ids and hashes it has. */
export async function pull(store, body, now) {
  const b = body && typeof body === "object" ? body : {};
  const have = new Set((Array.isArray(b.have) ? b.have : []).slice(0, 500).map((x) => str(x, 40)));
  const reports = new Map();
  for (const r of (Array.isArray(b.status) ? b.status : []).slice(0, 500)) if (r && typeof r.id === "string") reports.set(str(r.id, 40), r);
  await store.setJSON(BEAT, { at: now, app: str(b.app, 40) || "magnetdown", v: num(b.v, 0, 1e6) }).catch(() => {});
  const out = await mutate(store, LIST, { items: [] }, (doc) => {
    const d = fix(doc);
    const add = [], stopIds = [];
    let changed = false;
    for (const it of d.items) {
      const r = reports.get(it.id);
      if (r && it.state !== "stopped") {
        const st = MAC_STATES.indexOf(r.state) >= 0 ? r.state : "downloading";
        if (it.state !== "stopping" || st === "stopped") it.state = st === "checking" || st === "searching" ? "downloading" : st;
        it.progress = num(r.progress, 0, 1);
        it.down = Math.round(num(r.down, 0, 1e11));
        it.up = Math.round(num(r.up, 0, 1e11));
        it.peers = Math.round(num(r.peers, 0, 1e6));
        it.seeds = Math.round(num(r.seeds, 0, 1e6));
        it.eta = r.eta == null || !Number.isFinite(Number(r.eta)) || Number(r.eta) < 0 ? null : Math.round(num(r.eta, 0, 1e9));
        it.size = Math.round(num(r.size, 0, 1e15));
        if (r.name) it.name = str(r.name, 200);
        if (it.state !== "stopping") it.note = st === "searching" ? "Searching for peers…" : str(r.note, 120);
        if (it.state === "done") { it.progress = 1; it.down = 0; it.up = 0; it.peers = 0; it.seeds = 0; it.eta = null; it.note = ""; }
        it.seenAt = now;
        changed = true;
      }
      if ((it.state === "waiting" || it.state === "sent") && !have.has(it.id)) {
        add.push({ id: it.id, link: it.link, name: it.name || "" });
        if (it.state === "waiting") { it.state = "sent"; it.sentAt = now; it.note = ""; changed = true; }
      } else if (it.state === "sent" && have.has(it.id) && !r) { it.state = "downloading"; changed = true; }
      if (it.state === "stopping") {
        if (have.has(it.id)) stopIds.push(it.id);
        else { it.state = "stopped"; it.note = ""; it.down = 0; it.up = 0; changed = true; }
      }
    }
    return changed ? { replace: d, value: { add, stop: stopIds } } : { skip: true, value: { add, stop: stopIds } };
  });
  return { ok: true, add: out.add, stop: out.stop, pollMs: POLL_MS, now };
}

/* what Luke's page gets: no link (it can be long), everything else */
export function view(it) {
  return { id: it.id, name: it.name || "", hash: it.hash || "", by: it.by || "", addedAt: it.addedAt || 0, state: STATES.indexOf(it.state) >= 0 ? it.state : "waiting",
    progress: Number(it.progress) || 0, down: Number(it.down) || 0, up: Number(it.up) || 0, peers: Number(it.peers) || 0, seeds: Number(it.seeds) || 0,
    eta: it.eta == null ? null : Number(it.eta), size: Number(it.size) || 0, note: it.note || "", seenAt: Number(it.seenAt) || 0 };
}

/* GET downloads (Luke) -> { items, app: { online, at } } */
export async function list(store, now) {
  const [items, beat] = await Promise.all([readList(store), store.get(BEAT, { type: "json" }).catch(() => null)]);
  const at = beat && Number(beat.at) || 0;
  return { items: items.map(view), app: { online: !!at && now - at < ONLINE_MS, at } };
}

export function sampleList(now) {
  const it = (o) => view({ by: "Luke", addedAt: now - 600000, seenAt: now - 2000, ...o });
  return { sample: true, app: { online: true, at: now - 2000 }, items: [
    it({ id: "dsample01", name: "Made-up film 1999 1080p", state: "downloading", progress: 0.42, down: 8400000, up: 310000, peers: 63, seeds: 41, eta: 540, size: 4200000000 }),
    it({ id: "dsample02", name: "Another made-up film", state: "sent", note: "Searching for peers…" }),
    it({ id: "dsample03", name: "A finished made-up film", state: "done", progress: 1, size: 1900000000 }),
  ] };
}
