/* Laura · YouTube lights: tell Luke and Laura when a channel turns red or orange (11 Dec 2026).
   Luke: "also make a section in accounts for laura all the youtube accounts on file anything she doesn't have access to
   red light and anything she confirms green light any errors orange light and a notification to be sent".

   The lights themselves are worked out in netlify/lib/uploads.mjs lauraChannels (from the edits store). This file keeps
   the last light of every channel that is NOT green in the staff desk store, `laura-lights.json`:
     { channels: { <row id>: { light: red|orange, why, reason, handle, niche, since, msg } } }
   and, when a channel's light changes to red or orange (never again for the same light):
     - Luke: staff.mjs waitingOnLuke lists each one ("yl:<id>:<light>", kind "laura": information, ✕ allowed), so the
       push sweep buzzes the HQ apps once. The lock-screen text is the handle and the reason only.
     - Laura: ONE desk message from HQ, needs action, naming each channel and what to fix.
   Back to green (or gone): the entry is dropped (Luke's item leaves by itself) and HQ's message to Laura is closed once
   none of the channels it named is still red or orange.
   Run by the hourly push function (before its sweep) and after Laura's own connector calls. */
import * as U from "./uploads.mjs";
import * as S from "./staff.mjs";

export const KEY = S.LAURA_LIGHTS_KEY;
const items = (d) => (d && d.channels && typeof d.channels === "object" && !Array.isArray(d.channels) ? d.channels : {});

export function messageText(fresh) {
  const lines = fresh.map((r) => `- ${r.handle ? "@" + r.handle : r.niche + " (no YouTube channel)"}: ${r.light === "red" ? "red" : "orange"}, ${r.reason}. ${r.fix}`);
  return (fresh.length === 1 ? "A YouTube channel needs you:" : `${fresh.length} YouTube channels need you:`) + "\n" + lines.join("\n") + "\nIts light in HQ › Accounts turns green once it is sorted.";
}

/* -> { fresh: [rows that just turned red/orange], cleared: [ids back to green], sent: message id | "" } */
export async function syncLauraLights(editsStore, staffStore, now, roster = S.DEFAULT_ROSTER, view = null) {
  const v = view || (await U.lauraChannelsRead(editsStore, now));
  const bad = v.rows.filter((r) => r.light !== "green");
  let fresh = [], cleared = [], closeMsgs = [];
  await S.mutate(staffStore, KEY, { channels: {} }, (doc) => {
    const prev = items(doc), next = {};
    fresh = []; cleared = []; closeMsgs = [];
    for (const r of bad) {
      const p = prev[r.id];
      const same = p && p.light === r.light && !!p.studio===!!r.studio && !!p.owner===!!r.owner;
      next[r.id] = { ...(r.studio ? {studio:true} : {}), ...(r.owner ? {owner:true} : {}), light: r.light, why: r.why, reason: r.reason, handle: r.handle, niche: r.niche, since: same ? p.since : new Date(now).toISOString(), msg: same ? p.msg || "" : "" };
      if (!same) { fresh.push(r); if (p && p.msg) closeMsgs.push(p.msg); } /* red -> orange: the new message replaces the old one */
    }
    for (const [id, p] of Object.entries(prev)) if (!next[id]) { cleared.push(id); if (p.msg) closeMsgs.push(p.msg); }
    if (!fresh.length && !cleared.length && Object.keys(prev).every((k) => next[k] && next[k].reason === prev[k].reason)) return { skip: true };
    return { replace: { channels: next } };
  });
  let sent = "";
  /* 26 Dec 2026: a channel waiting for a phone is the owner's (Accounts), never Laura's */
  const assigned = fresh.filter(r=>!r.studio && !r.owner);
  if (assigned.length) {
    const sentOut = await S.sendMessage(staffStore, now, roster, { from: "HQ", to: "Laura", needs: "action", text: messageText(assigned) }).catch(() => null);
    const m = sentOut && sentOut.message;
    if (m && m.id) {
      sent = m.id;
      const ids = new Set(assigned.map((r) => r.id));
      await S.mutate(staffStore, KEY, { channels: {} }, (doc) => {
        const c = items(doc);
        let n = 0;
        for (const id of ids) if (c[id] && !c[id].msg) { c[id].msg = m.id; n++; }
        return n ? { replace: { channels: c } } : { skip: true };
      }).catch(() => {});
    } else {
      /* the message didn't go: forget these lights so the next run tries again (Luke's push keys are sent once anyway) */
      const ids = new Set(assigned.map((r) => r.id));
      await S.mutate(staffStore, KEY, { channels: {} }, (doc) => {
        const c = items(doc);
        let n = 0;
        for (const id of ids) if (c[id] && !c[id].msg) { delete c[id]; n++; }
        return n ? { replace: { channels: c } } : { skip: true };
      }).catch(() => {});
      fresh = fresh.filter(r=>r.studio || r.owner);
    }
  }
  /* a message to Laura is closed once none of its channels is still red or orange */
  if (closeMsgs.length) {
    const left = items((await S.readDoc(staffStore, KEY, { channels: {} })).data);
    const still = new Set(Object.values(left).map((x) => x.msg).filter(Boolean));
    for (const id of new Set(closeMsgs)) if (!still.has(id)) await S.resolveMessage(staffStore, now, roster, { by: "HQ", id, note: "Resolved or reassigned in Accounts" }).catch(() => {});
  }
  return { fresh: fresh.map((r) => r.id), cleared, sent, counts: v.counts };
}

/* staff.mjs waitingOnLuke's items for the stored lights (the handle and the reason; no amounts, no payer) */
export const lightNeeds = (doc) => S.lauraLightNeeds(doc && doc.channels);
