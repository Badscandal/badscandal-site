/* Social Farm › Mac mini (8 Dec 2026). Luke: "if it powercuts ... it turns back on itself and unlocks and all the things
   turn back on and it stores a log to the HQ app".

   The Mac mini sends what happened (each start-up and why, the service check after it, the watchdog's restarts) with the
   worker key; Luke's page shows the last word from the Mac, its last start and the newest events.

   Blob store "edits":
     machine/log.json    { events: [event, ...newest first] }   (at most MAX_EVENTS, none older than KEEP_MS)
     machine/last.json   { at, services, disk, lastBoot }         updated on every call (events: [] = a heartbeat)
   An event: { id, at, kind boot|check|watchdog|note, level ok|yellow|red, text, cause?, services?, disk?, got }
   id is the Mac's own, so a call sent twice (a retry after a lost answer) is saved once.
   No key, path, account or file name is ever stored: only short plain sentences, service names and numbers. */
import { mutate } from "./staff.mjs";

export const LOG = "machine/log.json";
export const LAST = "machine/last.json";
export const MAX_EVENTS = 300;
export const MAX_PER_CALL = 50;
export const KEEP_MS = 60 * 24 * 3600 * 1000;
export const ONLINE_MS = 20 * 60 * 1000;
export const SHOW = 100;
const KINDS = ["boot", "check", "watchdog", "note"];
const LEVELS = ["ok", "yellow", "red"];

const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);

function cleanServices(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  const out = {};
  let n = 0;
  for (const [k, v] of Object.entries(s)) {
    const name = str(k, 40);
    if (!name || (v !== "ok" && v !== "down")) continue;
    out[name] = v;
    if (++n >= 20) break;
  }
  return n ? out : null;
}
const cleanDisk = (d) => { const x = Number(d); return d != null && d !== "" && Number.isFinite(x) && x >= 0 ? Math.round(Math.min(x, 1e6) * 10) / 10 : null; };

/* one event from the Mac, cleaned; null when it isn't one (dropped without a word) */
export function cleanEvent(e, now) {
  if (!e || typeof e !== "object") return null;
  const id = typeof e.id === "string" ? str(e.id, 40) : "";
  const at = Number(e.at);
  if (!id || !Number.isFinite(at) || at <= 0 || at > now + 24 * 3600 * 1000) return null;
  if (KINDS.indexOf(e.kind) < 0 || LEVELS.indexOf(e.level) < 0) return null;
  const text = str(e.text, 300);
  if (!text) return null;
  const ev = { id, at: Math.round(at), kind: e.kind, level: e.level, text, got: now };
  const cause = str(e.cause, 80);
  if (cause) ev.cause = cause;
  const services = cleanServices(e.services);
  if (services) ev.services = services;
  const disk = cleanDisk(e.disk);
  if (disk != null) ev.disk = disk;
  return ev;
}

/* POST machine/log (worker key) { events: [...] } -> { ok, saved } */
export async function log(store, body, now) {
  const raw = body && Array.isArray(body.events) ? body.events.slice(0, MAX_PER_CALL) : [];
  const fresh = [];
  const seen = new Set();
  for (const e of raw) {
    const ev = cleanEvent(e, now);
    if (ev && !seen.has(ev.id)) { seen.add(ev.id); fresh.push(ev); }
  }
  let saved = 0;
  if (fresh.length) {
    saved = await mutate(store, LOG, { events: [] }, (doc) => {
      const cur = doc && Array.isArray(doc.events) ? doc.events : [];
      const have = new Set(cur.map((x) => x && x.id));
      const add = fresh.filter((x) => !have.has(x.id));
      const all = add.concat(cur).filter((x) => x && Number(x.at) > now - KEEP_MS).sort((a, b) => b.at - a.at).slice(0, MAX_EVENTS);
      return { replace: { events: all }, value: add.filter((x) => all.indexOf(x) >= 0).length };
    });
  }
  /* the last word from the Mac: always now; services and disk from the newest event that carries them */
  const prev = (await store.get(LAST, { type: "json" }).catch(() => null)) || {};
  const last = { at: now, services: prev.services || null, servicesAt: Number(prev.servicesAt) || 0, disk: prev.disk == null ? null : prev.disk, lastBoot: prev.lastBoot || null };
  const newest = fresh.slice().sort((a, b) => b.at - a.at);
  const withSvc = newest.find((x) => x.services);
  if (withSvc && withSvc.at >= last.servicesAt) { last.services = withSvc.services; last.servicesAt = withSvc.at; }
  const withDisk = newest.find((x) => x.disk != null);
  if (withDisk) last.disk = withDisk.disk;
  const boot = newest.find((x) => x.kind === "boot");
  if (boot && (!last.lastBoot || boot.at >= last.lastBoot.at)) last.lastBoot = boot;
  await store.setJSON(LAST, last);
  return { ok: true, saved };
}

/* GET machine (Luke) -> { events (newest first, at most SHOW), last, online } */
export async function view(store, now) {
  const [doc, last] = await Promise.all([store.get(LOG, { type: "json" }).catch(() => null), store.get(LAST, { type: "json" }).catch(() => null)]);
  const events = (doc && Array.isArray(doc.events) ? doc.events : []).filter((x) => x && Number(x.at) > now - KEEP_MS).slice(0, SHOW);
  const at = (last && Number(last.at)) || 0;
  return { events, last: last || null, online: !!at && now - at < ONLINE_MS };
}

export function sample(now) {
  const m = 60 * 1000;
  const services = { magnetdown: "ok", "mac-worker": "ok", "farm.web": "ok", "farm.appium": "ok", "farm.worker": "ok", "farm.wda-service": "ok", farmlink: "ok", postgres: "ok" };
  const boot = { id: "sboot1", at: now - 95 * m, kind: "boot", level: "yellow", text: "Started again after a power cut.", cause: "a power cut", got: now - 95 * m };
  const events = [
    { id: "scheck2", at: now - 4 * m, kind: "check", level: "ok", text: "All 8 services answering.", services, disk: 124.6, got: now - 4 * m },
    { id: "swd1", at: now - 40 * m, kind: "watchdog", level: "yellow", text: "The farm dashboard stopped answering. Restarted it.", got: now - 40 * m },
    { id: "scheck1", at: now - 92 * m, kind: "check", level: "ok", text: "All 8 services answering after the start.", services, disk: 125.1, got: now - 92 * m },
    boot,
  ];
  return { sample: true, events, last: { at: now - 4 * m, services, disk: 124.6, lastBoot: boot }, online: true };
}
