/* A SLOW stand-in for @netlify/blobs (30 Nov 2026, HQ speed): the in-memory desk (memoryDesk) behind a wait
   on every call, with a log of each one. It shows where a request's time goes: how many blobs it reads, which
   it reads twice, and whether it reads them one after another or side by side.

     slow.ms      { get, list, set }  the wait per call, in milliseconds (a real read is 20 to 80)
     slow.log     [{ store, op, key, t0, t1 }]  every call since slow.reset()
     slow.store(name)   the store called `name` (the same one getStore gives)
     slow.seed(name)    the same store WITHOUT the wait or the log, for filling it before a measurement
     slow.report()      { reads, lists, writes, sum, twice }   sum = what the reads would cost one after another

   Every name, key and number a test or the harness puts in here is made up. */
import { memoryDesk } from "../../netlify/lib/staff-sample.mjs";

const G = (globalThis.__slow = globalThis.__slow || { stores: new Map(), log: [], ms: { get: 30, list: 30, set: 30 } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function open(name) {
  if (G.stores.has(name)) return G.stores.get(name);
  const inner = memoryDesk();
  const run = async (op, kind, key, fn) => {
    const row = { store: name, op, key, t0: performance.now(), t1: null };
    G.log.push(row);
    const ms = G.ms[kind] || 0;
    if (ms) await sleep(ms);
    try { return await fn(); } finally { row.t1 = performance.now(); }
  };
  const s = {
    _inner: inner, _map: inner._map,
    get: (k, o) => run("get", "get", k, () => inner.get(k, o)),
    getWithMetadata: (k, o) => run("get", "get", k, () => inner.getWithMetadata(k, o)),
    setJSON: (k, v, o) => run("set", "set", k, () => inner.setJSON(k, v, o)),
    set: (k, v, o) => run("set", "set", k, () => inner.set(k, v, o)),
    delete: (k) => run("delete", "set", k, () => inner.delete(k)),
    list: (o = {}) => run("list", "list", o.prefix || "", () => inner.list(o)),
  };
  G.stores.set(name, s);
  return s;
}
const nameOf = (n) => (typeof n === "string" ? n : n.name);
export const getStore = (n) => open(nameOf(n));
export const getDeployStore = getStore;

export const slow = {
  get ms() { return G.ms; },
  get log() { return G.log; },
  store: (name) => open(name),
  seed: (name) => open(name)._inner,
  reset() { G.log.length = 0; },
  wipe() { G.stores.clear(); G.log.length = 0; },
  /* what the calls since reset() add up to. twice = blobs read again with no write to them in between. */
  report(log = G.log) {
    const reads = log.filter((r) => r.op === "get"), lists = log.filter((r) => r.op === "list"), writes = log.filter((r) => r.op === "set" || r.op === "delete");
    const seen = new Map(), twice = [];
    for (const r of log) {
      const k = r.store + "|" + r.key;
      if (r.op === "set" || r.op === "delete") { seen.delete(k); continue; }
      if (r.op !== "get") continue;
      if (seen.has(k)) twice.push(r.store + "/" + r.key); else seen.set(k, 1);
    }
    return { reads: reads.length, lists: lists.length, writes: writes.length, sum: reads.length * G.ms.get + lists.length * G.ms.list + writes.length * G.ms.set, twice };
  },
};
