/* One answer reads each blob once, and says where its time went (30 Nov 2026, Luke: "make the whole hq app
   faster some things are slow to load").

   The board is built by several loaders (the desk, the sheet side, the song pages, the cards, the account
   health) and each one read the blobs it needed by itself: releases.json four times, the updates and the
   roster twice, 14 reads in all that another loader had already made. readOnce(store) is a view of a Blob
   store FOR ONE REQUEST: the first read of a key goes to the store, every later read of the same key waits
   for that same answer. So loaders can start side by side and share what they read.

   It can never show an old answer after a write:
     - the view lives for one request and is thrown away with it (nothing is kept between requests, so the next
       board after Luke's POST reads the store again, always);
     - a write through the view (set / setJSON / delete) forgets that key before the write goes out and again
       when it comes back, so mutate()'s "read, write if unchanged, read again" still reads the store;
     - a read that failed is not kept ("couldn't read" must never look like "empty": the next ask tries again).
   Every reader gets its OWN copy of a JSON answer (as from the store itself), so one loader changing what it
   read can't change what another sees. Pictures and streams are never kept. list() is passed on as it is.

   meter() counts the calls and the time at least one of them was on its way (calls side by side count once):
   Server-Timing's `blobs;dur=…;desc="42 reads, 14 reused"`. */

export function meter() {
  const m = { n: 0, reused: 0, ms: 0, active: 0, since: 0 };
  m.track = (p) => {
    if (!m.active++) m.since = Date.now();
    m.n++;
    const done = () => { if (!--m.active) m.ms += Date.now() - m.since; };
    return Promise.resolve(p).then((v) => { done(); return v; }, (e) => { done(); throw e; });
  };
  return m;
}
/* `name;dur=12;desc="…"` for a Server-Timing header */
export const timingPart = (name, ms, desc = "") => `${name};dur=${Math.max(0, Math.round(ms))}` + (desc ? `;desc="${String(desc).replace(/[^\w ,.:+-]/g, "")}"` : "");

const copy = (v) => (v !== null && typeof v === "object" ? structuredClone(v) : v);
const KEPT = new Set(["json", "text", ""]);

/* m: a meter() (optional). once: false = only measured, every read goes to the store (for a store whose
   reads never repeat, like the visit counter's). */
export function readOnce(store, m = null, { once = true } = {}) {
  if (!store || store.readsOnce !== undefined) return store;
  const memo = new Map(); /* key -> Map(how it was asked -> the answer on its way) */
  const track = (p) => (m ? m.track(p) : p);
  const forget = (key) => { memo.delete(key); };
  const read = (op, key, o) => {
    const type = (o && o.type) || "";
    if (!once || !KEPT.has(type)) return track(store[op](key, o));
    let by = memo.get(key);
    if (!by) memo.set(key, (by = new Map()));
    const how = op + "|" + type;
    let p = by.get(how);
    if (p) { if (m) m.reused++; } else {
      p = track(store[op](key, o));
      by.set(how, p);
      p.catch(() => { if (memo.get(key) === by && by.get(how) === p) by.delete(how); });
    }
    return p.then(copy);
  };
  const write = (op) => (key, ...rest) => {
    forget(key);
    return track(store[op](key, ...rest)).finally(() => forget(key));
  };
  const view = {
    readsOnce: once,
    get: (key, o) => read("get", key, o),
    setJSON: write("setJSON"),
    set: write("set"),
    delete: write("delete"),
    list: (o) => track(store.list(o)),
  };
  if (typeof store.getWithMetadata === "function") view.getWithMetadata = (key, o) => read("getWithMetadata", key, o);
  if (typeof store.getMetadata === "function") view.getMetadata = (key, o) => track(store.getMetadata(key, o));
  return view;
}
