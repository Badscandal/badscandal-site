/* Editor layer (14 Dec 2026, js/hq-cut.js + css/hq-suite.css): hold-to-reorder, trim snapping,
   scrub seeking, the cached waveform, named undo steps and the local recovery copy.
   Offline, no dependencies. The last tests drive the real editor against a stand-in page,
   because no browser may be opened here: they prove the wiring, not layout or decoding. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../js/hq-cut.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../css/hq-suite.css", import.meta.url), "utf8").split("/* Local timeline controls */")[1].split("/* End local timeline controls */")[0];
const win = {};
vm.runInNewContext(source, { window: win, Blob, File, structuredClone });
const C = win.HQCut;
const clip = (over = {}) => ({ id: 1, in: 0, out: 10, speed: 1, gain: 100, look: "Natural", fit: "Fill", zoom: 100, x: 0, y: 0,
  text: "", font: "Arial", color: "#ffffff", size: 6, yText: 68, from: 0, until: 10, fade: "Cut", ...over });
const project = (clips) => ({ clips, ratio: "9:16", title: "", music: null, gain: 60, offset: 0, delay: 0 });

test("The existing editor surface is unchanged and the layer adds only pure helpers", () => {
  for (const name of ["launch", "open", "packProject", "unpackProject", "findRepeats", "caption", "close", "duration", "at", "split", "reference",
    "dims", "framesFor", "pictureTime", "refSummary", "accents", "beats", "rhythmCut", "motionFrame", "compatibleCopy"])
    assert.equal(typeof C[name], "function", name);
  for (const name of ["reorder", "dropIndex", "snapTo", "trimClip", "envelope", "peakIn", "scrubTo", "autosaver", "recoveryOffer"])
    assert.equal(typeof C[name], "function", name);
});

test("Reordering moves one clip, keeps every other clip in order and refuses impossible moves", () => {
  const p = project([clip({ id: 1 }), clip({ id: 2 }), clip({ id: 3 }), clip({ id: 4 })]);
  assert.equal(C.reorder(p, 0, 2), true);
  assert.deepEqual(p.clips.map((c) => c.id), [2, 3, 1, 4]);
  assert.equal(C.reorder(p, 3, 0), true);
  assert.deepEqual(p.clips.map((c) => c.id), [4, 2, 3, 1]);
  for (const [a, b] of [[1, 1], [-1, 2], [0, 4], [1.5, 2], [0, undefined]]) assert.equal(C.reorder(p, a, b), false);
  assert.deepEqual(p.clips.map((c) => c.id), [4, 2, 3, 1]);
  assert.equal(C.duration(p), 40);
});

test("A lifted clip lands where the finger is, counted without the clip itself", () => {
  const centres = [50, 150, 250, 350];
  assert.equal(C.dropIndex(centres, 0, 10), 0);
  assert.equal(C.dropIndex(centres, 0, 200), 1);
  assert.equal(C.dropIndex(centres, 0, 999), 3);
  assert.equal(C.dropIndex(centres, 3, -5), 0);
  assert.equal(C.dropIndex(centres, 2, 240), 2);
  assert.equal(C.dropIndex(centres, 2, 100), 1);
});

test("Snapping takes the nearest point inside the reach and otherwise leaves the value alone", () => {
  const snap = (...a) => { const r = C.snapTo(...a); return [r.value, r.hit]; };
  assert.deepEqual(snap(4.9, [1, 5, 5.2], .15), [5, true]);
  assert.deepEqual(snap(5.12, [1, 5, 5.2], .15), [5.2, true]);
  assert.deepEqual(snap(4.5, [1, 5], .15), [4.5, false]);
  assert.deepEqual(snap(3, [], 1), [3, false]);
});

test("Trimming clamps to the source and the shortest clip, at any speed, from the clip as the drag began", () => {
  const a = clip({ in: 2, out: 8, speed: 2, from: 0, until: 3 });
  const before = structuredClone(a);
  assert.equal(C.trimClip(a, "out", -2, 20).out, 6);
  assert.equal(C.trimClip(a, "out", 99, 20).out, 20);
  assert.equal(C.trimClip(a, "out", -99, 20).out, 2.2);
  assert.equal(C.trimClip(a, "in", 2, 20).in, 4);
  assert.equal(C.trimClip(a, "in", -99, 20).in, 0);
  assert.equal(C.trimClip(a, "in", 99, 20).in, 7.8);
  assert.deepEqual(a, before);
});

test("A caption that filled the clip follows a trim, and a shorter one is only cut where it must be", () => {
  const full = C.trimClip(clip({ text: "hi", from: 1, until: 10 }), "out", -4, 30);
  assert.equal(full.until, 6);
  assert.equal(full.from, 1);
  const longer = C.trimClip(clip({ text: "hi", from: 1, until: 10 }), "out", 5, 30);
  assert.equal(longer.until, 15);
  const part = C.trimClip(clip({ text: "hi", from: 2, until: 4 }), "out", -7, 30);
  assert.equal(part.until, 3);
  assert.equal(part.from, 2);
  const cut = C.trimClip(clip({ text: "hi", from: 5, until: 8 }), "out", -8, 30);
  assert.equal(cut.until, 2);
  assert.ok(cut.from <= cut.until - .01 + 1e-9 && cut.from >= 0);
});

test("The waveform envelope is read once at 100 peaks a second and silence stays silent", () => {
  const rate = 48000, data = new Float32Array(rate * 2);
  for (let i = rate; i < rate * 1.5; i++) data[i] = i % 2 ? .5 : -.8;
  let reads = 0;
  const env = C.envelope({ sampleRate: rate, getChannelData() { reads++; return data; } });
  assert.equal(reads, 1);
  assert.equal(env.length, 200);
  assert.equal(C.peakIn(env, 0, .99), 0);
  assert.ok(Math.abs(C.peakIn(env, 1, 1.5) - .8) < 1e-6);
  assert.equal(C.peakIn(env, 1.6, 2), 0);
  assert.ok(C.peakIn(env, 1.495, 1.4951) > 0, "a span narrower than one peak still reads one");
  assert.equal(C.peakIn(env, 50, 60), 0);
});

function fakeVideo() {
  const v = { currentTime: 0, seeking: false, onseeked: null, sets: [] };
  let time = 0;
  Object.defineProperty(v, "currentTime", { get: () => time, set(x) { time = x; v.seeking = true; v.sets.push(x); } });
  v.finish = () => { v.seeking = false; const f = v.onseeked; if (f) f(); };
  return v;
}
test("Scrubbing keeps one seek in flight, shows each frame that arrives and ends on the newest position", () => {
  const v = fakeVideo();
  let drawn = 0;
  const landed = () => { drawn++; return true; };
  assert.equal(C.scrubTo(v, 5, landed), "seeking");
  for (const t of [6, 7, 8, 9]) assert.equal(C.scrubTo(v, t, landed), "queued");
  assert.deepEqual(v.sets, [5], "no seek is stacked on a busy decoder");
  v.finish();
  assert.equal(drawn, 1);
  assert.deepEqual(v.sets, [5, 9], "the positions in between are skipped");
  v.finish();
  assert.equal(drawn, 2);
  assert.deepEqual(v.sets, [5, 9]);
  assert.equal(v.onseeked, null);
  assert.equal(C.scrubTo(v, 9, landed), "ready");
});
test("Scrubbing stops following the moment the editor says so (playback, export or a closed editor)", () => {
  const v = fakeVideo();
  C.scrubTo(v, 5, () => false);
  C.scrubTo(v, 9, () => false);
  v.finish();
  assert.deepEqual(v.sets, [5]);
  assert.equal(v.onseeked, null);
});

function clockwork() {
  let time = 0, id = 0;
  const timers = new Map();
  return {
    setTimer: (run, ms) => { timers.set(++id, { run, at: time + ms }); return id; },
    clearTimer: (n) => timers.delete(n),
    now: () => time,
    async advance(ms) {
      const until = time + ms;
      for (;;) {
        const due = [...timers].filter(([, x]) => x.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); time = due[1].at; due[1].run();
        await new Promise((r) => setImmediate(r));
      }
      time = until;
    },
    count: () => timers.size
  };
}
test("The recovery copy is written after a pause in editing, and at least every ten seconds of steady editing", async () => {
  const clock = clockwork();
  let saves = 0;
  const saver = C.autosaver(() => { saves++; }, clock);
  saver.touch(); await clock.advance(1000);
  saver.touch(); await clock.advance(1000);
  assert.equal(saves, 0, "still editing");
  await clock.advance(600);
  assert.equal(saves, 1);
  assert.equal(saver.pending, false);
  for (let i = 0; i < 12; i++) { saver.touch(); await clock.advance(1000); }
  assert.equal(saves, 2, "ten seconds of non-stop changes still save once");
  await clock.advance(2000);
  assert.equal(saves, 3);
  await saver.flush();
  assert.equal(saves, 3, "nothing new, nothing written");
});
test("Saves never overlap, a change during a save is saved after it, and cancel leaves nothing behind", async () => {
  const clock = clockwork();
  let running = 0, most = 0, saves = 0, release;
  const saver = C.autosaver(() => { saves++; running++; most = Math.max(most, running); return new Promise((r) => { release = () => { running--; r(); }; }); }, clock);
  saver.touch();
  const first = saver.flush();
  await new Promise((r) => setImmediate(r));
  saver.touch();
  const second = saver.flush();
  await new Promise((r) => setImmediate(r));
  assert.equal(saves, 1);
  release(); await first; await second;
  await new Promise((r) => setImmediate(r));
  assert.equal(saves, 2);
  assert.equal(most, 1);
  release();
  saver.touch(); saver.cancel();
  assert.equal(clock.count(), 0);
  await clock.advance(20000);
  assert.equal(saves, 2);
});
test("A failed save (no space) switches the recovery copy off and reports it once", async () => {
  const clock = clockwork();
  let failed = 0, saves = 0;
  const saver = C.autosaver(() => { saves++; throw new Error("QuotaExceededError"); }, { ...clock, failed: () => failed++ });
  saver.touch(); await saver.flush();
  assert.equal(failed, 1);
  assert.equal(saver.off, true);
  saver.touch(); await clock.advance(20000);
  assert.equal(saves, 1);
  assert.equal(clock.count(), 0);
});

test("A recovery copy is offered only when it is recent, valid and has every source it needs", () => {
  const now = Date.UTC(2026, 11, 14, 12), file = new File(["abc"], "a.mp4", { type: "video/mp4" });
  const rec = () => ({ v: 1, at: now - 3600e3, project: project([clip({ id: 1 }), clip({ id: 2 })]), files: [[1, file], [2, file], [7, file]] });
  const offer = C.recoveryOffer(rec(), now);
  assert.equal(offer.project.clips.length, 2);
  assert.deepEqual(offer.files.map((x) => x[0]), [1, 2], "sources the timeline no longer uses are left out");
  assert.equal(C.recoveryOffer({ ...rec(), at: now - 15 * 864e5 }, now), null, "older than 14 days");
  assert.equal(C.recoveryOffer({ ...rec(), at: now + 3 * 864e5 }, now), null, "a date from the future");
  assert.equal(C.recoveryOffer({ ...rec(), v: 2 }, now), null);
  assert.equal(C.recoveryOffer({ ...rec(), files: [[1, file]] }, now), null, "a missing source");
  assert.equal(C.recoveryOffer({ ...rec(), files: [[1, file], [2, new File([], "empty.mp4")]] }, now), null, "an empty source");
  const bad = rec(); bad.project.clips[0].speed = 7;
  assert.equal(C.recoveryOffer(bad, now), null, "a timeline the editor would not open");
  assert.equal(C.recoveryOffer(null, now), null);
  assert.equal(C.recoveryOffer({ v: 1, at: now, project: null, files: [] }, now), null);
});

test("Privacy and contracts: one network call site, a separate recovery database, the draft store untouched", () => {
  assert.equal(source.match(/\bfetch\(/g).length, 1, "only the pinned converter download");
  assert.doesNotMatch(source, /XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage/);
  assert.equal(source.match(/config\.upload\(/g).length, 1, "only the confirmed export is uploaded");
  assert.match(source, /indexedDB\.open\("hq-local-cuts",1\)/, "the explicit draft database keeps its version");
  assert.match(source, /indexedDB\.open\("hq-cut-recovery",1\)/);
  const draft = source.slice(source.indexOf("function draftRecord(id,action,record)"), source.indexOf("function wait(el,"));
  assert.ok(draft.includes("hq-local-cuts"));
  assert.doesNotMatch(draft, /recovery|auto/);
  for (const marker of ["function convertWorker()", "const copiedVideo=", "function wait(el,", "async function seek("])
    assert.equal(source.split(marker).length, 2, marker + " appears once");
  assert.match(source, /left:'\+\(start\(project,i\)\*per\)\+'%;width:'\+span/);
  assert.match(source, /ResizeObserver\([^;]*tracks\(\);followCursor\(\)/);
  for (const limit of ["MAX = 180, MIN = 0.1, MAX_SIZE = 320*1024*1024", "history.length>60", "project.clips.length>=80"]) assert.ok(source.includes(limit), limit);
});

test("The stylesheet stays inside the editor, loads nothing remote and leaves clip geometry alone", () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "").split("}").map((r) => r.split("{").map((x) => x.trim())).filter((r) => r[0]);
  assert.ok(rules.length > 10);
  for (const [selector, body] of rules) for (const part of selector.split(",")) {
    assert.match(part.trim(), /^dialog\.cut[ .]/, part);
    // A rule that ends on the clip tile itself must not move or size it: tiles are placed by time.
    if (/\.cut-strip button(\.[\w-]+|:not\([^)]*\))*$/.test(part.trim())) assert.doesNotMatch(";" + body, /;\s*(min-width|min-height|position|left|right|width|height)\s*:/, part);
  }
  assert.doesNotMatch(css, /url\(|@import|@font-face|!important/);
  assert.doesNotMatch(css, /\.cut-(scroll|tracks)\b[^{]*\{/, "the scroll-to-time geometry is not restyled");
  assert.doesNotMatch(css, /z-index\s*:\s*([2-9]|\d\d)/);
  assert.match(css, /prefers-reduced-motion/);
});

/* ---- The real editor against a stand-in page ---- */
function standIn() {
  const leaf = () => new Proxy(function () {}, {
    get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === "then" ? undefined : leaf(),
    set: () => true, apply: () => leaf(), construct: () => leaf()
  });
  const element = (extra = {}) => {
    const listeners = {};
    const base = {
      listeners, dataset: {}, style: { setProperty() {} }, hidden: false, innerHTML: "", textContent: "", value: "", scrollLeft: 0,
      clientWidth: 1000, clientHeight: 100, offsetLeft: 0, offsetWidth: 100,
      addEventListener(type, run) { (listeners[type] ??= []).push(run); }, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, right: 1000, top: 0, bottom: 100, width: 1000, height: 100 }),
      hasPointerCapture: () => true, classList: { add() {}, remove() {}, toggle: () => false, contains: () => false }, ...extra
    };
    return new Proxy(function () {}, {
      get: (_, k) => k in base ? base[k] : k === "then" ? undefined : k === Symbol.toPrimitive ? () => 0 : (base[k] = leaf()),
      set: (_, k, v) => { base[k] = v; return true; }, has: (_, k) => k in base
    });
  };
  const media = () => {
    const el = element({ duration: 20, readyState: 4, paused: true, seeking: false, currentTime: 0, videoWidth: 1080, videoHeight: 1920,
      naturalWidth: 1080, naturalHeight: 1920, play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() {} });
    el.addEventListener = (type, run) => { if (/^(loadeddata|load|loadedmetadata|seeked)$/.test(type)) queueMicrotask(run); };
    return el;
  };
  const dialogs = [];
  const makeDialog = () => {
    const memo = new Map();
    const dialog = element({
      querySelector: (s) => memo.get(s) || (memo.set(s, element()), memo.get(s)),
      querySelectorAll(s) {
        if (s === ".cut-offer") return [dialog.querySelector(".cut-offer")];
        if (s === ".cut-strip [data-index]") {
          const n = (String(dialog.querySelector(".cut-tracks").innerHTML).match(/data-index="/g) || []).length;
          return Array.from({ length: n }, (_, i) => element({ offsetLeft: i * 1000 / n, offsetWidth: 1000 / n, dataset: { index: String(i) } }));
        }
        return [];
      }
    });
    dialogs.push(dialog);
    return dialog;
  };
  const document = element({ hidden: false, head: element(), body: element(), querySelector: () => null,
    createElement: (tag) => tag === "dialog" ? makeDialog() : /^(video|img|audio)$/.test(tag) ? media() : element() });
  // A small in-memory stand-in for IndexedDB: one store per database, keys are strings or ranges.
  const stores = new Map();
  const indexedDB = { open(name) {
    const req = {};
    queueMicrotask(() => {
      const data = stores.get(name) || (stores.set(name, new Map()), stores.get(name));
      const within = (k, r) => typeof r === "string" ? k === r : k >= r.lower && k <= r.upper;
      const keys = (r) => [...data.keys()].filter((k) => within(k, r)).sort();
      req.result = { createObjectStore() {}, close() {}, transaction() {
        const tx = { objectStore: () => ({
          put(v, k) { data.set(k, v); return {}; }, get: (k) => ({ result: data.get(k) }),
          delete(r) { for (const k of keys(r)) data.delete(k); return {}; },
          getAll: (r) => ({ result: keys(r).map((k) => data.get(k)) }), getAllKeys: (r) => ({ result: keys(r) })
        }) };
        setTimeout(() => tx.oncomplete && tx.oncomplete(), 0);
        return tx;
      } };
      req.onsuccess();
    });
    return req;
  } };
  const page = { Blob, File, structuredClone, document, indexedDB, IDBKeyRange: { bound: (lower, upper) => ({ lower, upper }) },
    navigator: { vibrate() {} }, URL: { createObjectURL: () => "blob:local", revokeObjectURL() {} },
    setTimeout, clearTimeout, queueMicrotask, AbortController, confirm: () => true, console,
    requestAnimationFrame: (run) => { queueMicrotask(run); return 1; }, cancelAnimationFrame() {},
    AudioContext: leaf(), OfflineAudioContext: leaf(), ResizeObserver: leaf() };
  page.window = { matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} };
  vm.runInNewContext(source, page);
  const fire = (el, type, ev) => { for (const run of el.listeners[type] || []) run(ev); };
  const press = (dialog, name) => fire(dialog, "click", { detail: 1, target: { dataset: {}, closest: (s) => s === "button" ? { dataset: { do: name } } : null } });
  const said = (dialog) => String(dialog.querySelector(".cut-foot span").textContent);
  const tiles = (dialog) => (String(dialog.querySelector(".cut-tracks").innerHTML).match(/aria-label="Clip \d+, [\d.]+ seconds?"/g) || []).map((x) => x.slice(12, -1));
  const until = async (ok, what) => {
    for (let i = 0; i < 300; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 10)); }
    assert.fail("timed out waiting for " + what);
  };
  const config = { user: "tester", sample: false, kinds: [], songs: [], ready() {}, upload() { throw new Error("no upload in tests"); } };
  return { HQCut: page.window.HQCut, document, dialogs, stores, fire, press, said, tiles, until, config };
}
const twoClips = (page, dialog) => {
  page.fire(dialog, "change", { target: { type: "file", id: "cut-files", value: "",
    files: [new File(["first"], "one.mp4", { type: "video/mp4" }), new File(["second"], "two.mp4", { type: "video/mp4" })] } });
  return page.until(() => page.tiles(dialog).length === 2 && /Clip 1 ·|^$/.test(page.said(dialog)) && !/Opening/.test(page.said(dialog)), "the import");
};
const railEvent = (over) => ({ pointerId: 1, isPrimary: true, button: 0, pointerType: "touch", clientX: 0, clientY: 0, preventDefault() {},
  target: { dataset: {}, closest: () => null }, ...over });

test("In the editor: split, trim by handle and hold-to-reorder each make one named undo step", async () => {
  const page = standIn();
  page.HQCut.open(page.config);
  const dialog = page.dialogs[0], rail = dialog.querySelector(".cut-tracks");
  await twoClips(page, dialog);
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 20 seconds", "Clip 2, 20 seconds"]);

  for (let i = 0; i < 30; i++) page.press(dialog, "nextFrame");
  page.press(dialog, "split");
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 1 second", "Clip 2, 19 seconds", "Clip 3, 20 seconds"]);
  page.press(dialog, "undo");
  assert.match(page.said(dialog), /^Undid split · 2 more to undo$/);
  assert.equal(page.tiles(dialog).length, 2);
  page.press(dialog, "redo");
  assert.match(page.said(dialog), /^Redid split/);
  page.press(dialog, "undo");

  // Trim the end of clip 1 by 100px of a 1000px timeline showing 40s: four seconds.
  page.press(dialog, "start");
  page.fire(rail, "pointerdown", railEvent({ clientX: 500, target: { dataset: { trim: "out" }, closest: () => null } }));
  for (const x of [480, 450, 400]) page.fire(rail, "pointermove", railEvent({ clientX: x }));
  await new Promise((r) => setTimeout(r, 5));
  page.fire(rail, "pointerup", railEvent({ clientX: 400, type: "pointerup" }));
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 16 seconds", "Clip 2, 20 seconds"]);
  assert.match(page.said(dialog), /Clip 1 · 0–16s · 16s on timeline/);

  // Hold clip 1 for longer than the lift delay, carry it past clip 2 and let go.
  const onTile = { dataset: {}, closest: (s) => s.includes("[data-index]") ? { dataset: { index: "0" } } : null };
  page.fire(rail, "pointerdown", railEvent({ clientX: 100, target: onTile }));
  await new Promise((r) => setTimeout(r, 430));
  assert.match(page.said(dialog), /Clip 1 lifted/);
  page.fire(rail, "pointermove", railEvent({ clientX: 900 }));
  assert.match(page.said(dialog), /position 2 of 2/);
  page.press(dialog, "delete");
  assert.equal(page.tiles(dialog).length, 2, "other controls wait while a clip is held");
  page.fire(rail, "pointerup", railEvent({ clientX: 900, type: "pointerup" }));
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 20 seconds", "Clip 2, 16 seconds"]);
  assert.match(page.said(dialog), /Clip moved to position 2/);
  page.press(dialog, "undo");
  assert.match(page.said(dialog), /^Undid clip order · 3 more to undo$/);
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 16 seconds", "Clip 2, 20 seconds"]);
  page.press(dialog, "undo");
  assert.match(page.said(dialog), /^Undid trim/);

  // A short tap, a drag that turns into a scroll and a cancelled touch change nothing.
  page.fire(rail, "pointerdown", railEvent({ clientX: 100, target: onTile }));
  page.fire(rail, "pointerup", railEvent({ clientX: 100, type: "pointerup" }));
  page.fire(rail, "pointerdown", railEvent({ clientX: 100, target: onTile }));
  page.fire(rail, "pointermove", railEvent({ clientX: 140 }));
  page.fire(rail, "pointerdown", railEvent({ clientX: 100, target: onTile }));
  await new Promise((r) => setTimeout(r, 430));
  page.fire(rail, "pointermove", railEvent({ clientX: 900 }));
  page.fire(rail, "pointercancel", railEvent({ clientX: 900, type: "pointercancel" }));
  await new Promise((r) => setTimeout(r, 430));
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 20 seconds", "Clip 2, 20 seconds"]);
  page.HQCut.close();
});

test("In the editor: unsaved work survives being closed from outside, is offered back, and Discard removes it", async () => {
  const page = standIn();
  const recoveryKeys = () => [...(page.stores.get("hq-cut-recovery") || new Map()).keys()];
  page.HQCut.open(page.config);
  let dialog = page.dialogs[0];
  await twoClips(page, dialog);
  page.press(dialog, "delete");
  assert.equal(page.tiles(dialog).length, 1);
  page.document.hidden = true; page.fire(page.document, "visibilitychange", {}); page.document.hidden = false;
  await page.until(() => recoveryKeys().length === 2, "the recovery copy");
  assert.deepEqual(recoveryKeys().sort(), ["hq%3Atester", "hq%3Atester|2"], "the timeline and only the source it still uses");
  assert.equal(page.stores.get("hq-local-cuts")?.size || 0, 0, "the explicit draft is never written by the recovery copy");
  page.HQCut.close();

  page.HQCut.open(page.config);
  dialog = page.dialogs[1];
  await page.until(() => /Recover/.test(String(dialog.querySelector(".cut-offer").innerHTML)), "the offer");
  assert.match(page.said(dialog), /unsaved edit from \d\d:\d\d is on this device/);
  assert.equal(page.tiles(dialog).length, 0, "nothing is restored without being asked");
  page.press(dialog, "recover");
  await page.until(() => /^Recovered · 1 clips/.test(page.said(dialog)), "the recovery");
  assert.deepEqual(page.tiles(dialog), ["Clip 1, 20 seconds"]);
  assert.equal(dialog.querySelector(".cut-offer").hidden, true);
  page.HQCut.close();

  page.HQCut.open(page.config);
  dialog = page.dialogs[2];
  await page.until(() => /Recover/.test(String(dialog.querySelector(".cut-offer").innerHTML)), "the offer after an outside close");
  page.press(dialog, "forget");
  await page.until(() => recoveryKeys().length === 0, "the discard");
  assert.match(page.said(dialog), /Unsaved edit discarded/);
  page.HQCut.close();

  // Closing on purpose and a change of signed-in person both remove the copy.
  page.HQCut.open(page.config);
  dialog = page.dialogs[3];
  await twoClips(page, dialog);
  page.document.hidden = true; page.fire(page.document, "visibilitychange", {}); page.document.hidden = false;
  await page.until(() => recoveryKeys().length === 3, "a second recovery copy");
  page.press(dialog, "close");
  await page.until(() => recoveryKeys().length === 0, "removal on a deliberate close");

  page.HQCut.open(page.config);
  dialog = page.dialogs[4];
  await twoClips(page, dialog);
  page.document.hidden = true; page.fire(page.document, "visibilitychange", {}); page.document.hidden = false;
  await page.until(() => recoveryKeys().length === 3, "a third recovery copy");
  page.fire(page.document, "hq:me", { detail: { name: "someone else" } });
  await page.until(() => recoveryKeys().length === 0, "removal when another person signs in");
});
