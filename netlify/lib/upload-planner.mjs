// These fields describe work in Calendar before a booking. They never grant
// access to an account, change a posting rule or create a booking.
import { EditsError } from "./edits.mjs";
import { mutate } from "./staff.mjs";
import { parseHashtags } from "./hashtags.mjs";

const fail = (message, status = 400, code = "planner") => { throw new EditsError(message, status, code); };
const invalid = () => fail("Check the saved upload choices.");
const changed = () => fail("This video changed. Refresh your saved videos before continuing.", 409, "changed");
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const day = t => t === "" || (typeof t === "string" && /^\d{4}-\d\d-\d\d$/.test(t) &&
  Number.isFinite(Date.parse(t)) && new Date(t).toISOString().slice(0, 10) === t);
const time = t => t === "" || (typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t));
const flag = v => typeof v === "boolean";
const count = n => Number.isSafeInteger(n) && n >= 0;
export const isVoice = v => v === "general" || v === "first";
/* 29 Dec 2026: each destination account's hashtags for this upload, {account id: "#a #b"} ("" = none on this post) */
const ACCOUNT = /^(?:tiktok|instagram|youtube):[a-z0-9._-]{1,60}$/;
const tagMap = v => object(v) && Object.keys(v).length <= 12 && Object.entries(v).every(([k, t]) =>
  ACCOUNT.test(k) && typeof t === "string" && t.length <= 2000 && (() => { const p = parseHashtags(t); return !p.bad.length && !p.over && p.text === t; })());
const fields = {
  shelf: v => v === "draft" || v === "ready",
  voice: isVoice, batchVoice: isVoice,
  batch: v => typeof v === "string" && /^[A-Za-z0-9_-]{0,100}$/.test(v),
  order: count,
  group: v => typeof v === "string" && /^[A-Za-z0-9_.:|-]{0,512}$/.test(v),
  mode: v => v === "next" || v === "pace" || v === "range",
  day, time, pinDay: day, pinTime: time, end: day,
  pace: count, spread: flag, ig: flag,
  captionMode: v => v === "codex" || v === "manual", hashtags: tagMap,
};
const defaults = {
  shelf: "draft", voice: "general", batch: "", order: 0, group: "",
  mode: "pace", day: "", time: "", pinDay: "", pinTime: "", end: "",
  pace: 1, spread: true, ig: false,
};
/* captionMode ("codex" when absent) and hashtags (none saved: each account's last set) are optional */

// Never trust the uploader, a group permission or a consent flag from the client.
export function isUploader(r, me) {
  return !!(r?.own && me?.name && r.by === me.name &&
    (r.uploaderId ? r.uploaderId === me.id : me.owner));
}
export function mayPlan(r, me) {
  return !!((me?.owner || me?.scheduleOwn) && isUploader(r, me));
}
export function mayReadUpload(r, me) {
  // Keep the existing owner's access to legacy captions and the existing shared
  // Calendar preview of a booking. Unbooked planner uploads belong to the uploader.
  return !!(r.taken || (r.planner ? mayPlan(r, me) : me?.owner || isUploader(r, me)));
}
export function plannerOf(r) {
  return r.planner || { ...defaults, shelf: "ready", voice: r.libraryCaption?.voice || "general", version: 0 };
}
function merge(input, previous) {
  if (!object(input)) invalid();
  const next = { ...previous };
  for (const [k,v] of Object.entries(input)) {
    if (k === "version" && v === previous.version) continue;
    if (!Object.hasOwn(fields,k) || !fields[k](v)) invalid();
    next[k] = v;
  }
  return next;
}
export function startPlanner(input) {
  const planner = merge(input, { ...defaults, version: 1 });
  if (planner.shelf !== "draft") fail("Save the upload as a draft before marking it ready.");
  return planner;
}

// Caption requests and planner edits have independent versions. A worker can
// finish between two edits without losing either the caption or the saved plan.
export async function savePlanner(store, b, me) {
  if (!object(b) || typeof b.name !== "string" || !/^up[a-z0-9]{6,22}$/.test(b.name) ||
      !count(b.version) || !object(b.planner) || !Object.keys(b.planner).length) invalid();
  return mutate(store, "post/"+b.name+".json", null, r => {
    if (!r || r.name !== b.name) changed();
    if (!mayPlan(r, me)) fail("Use the login that uploaded this video.",403,"forbidden");
    if (r.state !== "ready" || r.taken || !r.libraryCaption) changed();
    const previous = plannerOf(r);
    if (b.version !== previous.version) changed();
    const next = merge(b.planner, previous);
    if (next.shelf === "ready" && previous.shelf !== "ready" &&
        (r.libraryCaption.state !== "ready" || !r.libraryCaption.text))
      fail("Finish the caption before keeping this video in Ready.",409,"caption");
    if (Object.keys(fields).every(k => JSON.stringify(next[k]) === JSON.stringify(previous[k])))
      return { skip: true, value: { ok: true, planner: previous } };
    r.planner = { ...next, version: previous.version + 1 };
    return { value: { ok: true, planner: r.planner } };
  });
}
