/* A browser file queue wired to the in-process upload handlers. No live
   account, external fetches, actual video content or caption worker. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import { movie } from "./clip-fixture.mjs";
import { room, sha, NOW } from "./library-caption-fixture.mjs";
import { waiting } from "../netlify/lib/library-captions.mjs";
import { CHUNK_BYTES } from "../netlify/lib/posts.mjs";
import { OWNER } from "../netlify/lib/people.mjs";

const source = readFileSync(new URL("../js/hq-calendar-queue.js", import.meta.url), "utf8");
const plain = x => JSON.parse(JSON.stringify(x));
const clip = (n = 1, { w = 1080, h = 1920, s = 12, audio = true, name = "Test_" + n + ".mp4" } = {}) => {
  const file = new File([movie(w, h, false, s, audio, n)], name, { type: "video/mp4" });
  file.frame = { width: w, height: h, seconds: s };
  return file;
};
const input = (key = 1, file = clip(key)) => ({
  key, file, kind: "movie", planner: { shelf: "draft", order: key, voice: "first", batch: "fixture_batch", group: "movie" }
});
const response = (status, data) => new Response(JSON.stringify(data), { status });
const POSTER = "data:image/jpeg;base64," + "e".repeat(220);
const SITE = "https://hq.test:8443";

async function fixture(intercept) {
  const { s, send } = await room();
  const calls = [], live = new Map(), peaks = { probes: 0, requests: 0 };
  let n = 0, active = 0;
  const URL = {
    createObjectURL(file) {
      const url = "blob:" + n++;
      live.set(url, file);
      peaks.created = n;
      peaks.probes = Math.max(peaks.probes, live.size);
      return url;
    },
    revokeObjectURL(url) { live.delete(url); }
  };
  const document = new EventTarget();
  document.baseURI = "https://elsewhere.test/";
  document.createElement = tag => {
    if (tag === "canvas") return {
      getContext: () => ({ drawImage() {} }),
      toDataURL: () => POSTER
    };
    return {
      set src(url) {
        const file = live.get(url), frame = file.frame;
        if (!frame) return queueMicrotask(() => this.onerror?.());
        Object.assign(this, { videoWidth: frame.width, videoHeight: frame.height, duration: frame.seconds });
        queueMicrotask(() => this.onloadedmetadata?.());
      },
      set currentTime(t) { queueMicrotask(() => this.onseeked?.()); },
      removeAttribute() {}, load() {}
    };
  };
  const window = { location: { origin: SITE }, HQ: { me: { ...OWNER } } };
  async function fetch(url, opts) {
    const target = new globalThis.URL(url, document.baseURI);
    assert.equal(target.origin, SITE);
    assert.ok(url.startsWith(SITE + "/api/edits/posts"));
    const path = url.slice((SITE + "/api/edits/").length);
    const raw = opts.headers?.["Content-Type"] === "application/octet-stream";
    const body = raw ? Buffer.from(opts.body) : opts.body && JSON.parse(opts.body);
    const call = { path, opts, body, raw };
    calls.push(call);
    peaks.requests = Math.max(peaks.requests, ++active);
    try {
      const next = () => send(path, body);
      return await (intercept ? intercept(call, next) : next());
    } finally { active--; }
  }
  vm.runInNewContext(source, { window, document, URL, crypto: webcrypto, fetch, setTimeout, clearTimeout, AbortController });
  const api = window.HQCalendarQueue;
  const count = path => calls.filter(c => c.path.startsWith(path)).length;
  return { s, send, calls, count, peaks, live, window, document, api, create: api.create };
}

test("Calendar file titles, local metadata, poster cleanup and validation stay bounded", async () => {
  const { api, live, peaks, calls, create } = await fixture();
  assert.equal(api.title({ name: "/folder/01_Example <clip>\u202e.MOV" }), "01 Example clip");
  assert.equal(api.title({ name: "C:\\folder\\second take.m4v" }), "second take");
  assert.equal(api.title({ name: "a".repeat(79) + "🙂.mp4" }).length, 79);
  assert.match(api.validate(new File([], "empty.mp4")), /empty/);
  assert.match(api.validate({ name: "big.mov", size: 200 * 1024 * 1024 + 1 }), /200 MB/);
  assert.match(api.validate({ name: "other.mp3", size: 111 }), /MP4/);
  assert.equal(api.validate({ name: "take.MOV", size: 50 }), "");
  const frames = await Promise.all(Array.from({ length: 30 }, () => api.measure(clip())));
  assert.equal(peaks.probes, 2);
  assert.deepEqual(plain(frames[0]), { width: 1080, height: 1920, seconds: 12 });
  assert.equal(await api.measure(new File(["x"], "unknown.mp4")), null);
  assert.equal(live.size, 0);
  const q = create();
  q.add(input(1, new File(["x"], "bad.txt")));
  q.add({ ...input(2), kind: "" });
  await q.idle();
  assert.equal(q.get(1).code, "file");
  assert.equal(q.get(2).code, "group");
  assert.deepEqual(calls, []);
});

test("WebKit under no-referrer sees a valid Origin on every upload step, even with an unrelated base URL", async () => {
  const {create, calls} = await fixture(({opts}, next) => {
    // In WebKit a same-origin mode POST with no-referrer has an opaque Origin.
    const origin = (opts.mode ?? "cors") === "cors" ? SITE : "null";
    return origin === SITE ? next() : response(403,{error:"Forbidden"});
  });
  const q = create();
  q.add({ ...input(1, clip(1, {w:1920,h:1080})), shortFile:clip(2) });
  await q.idle();
  assert.equal(q.get(1).status,"saved",q.get(1).error);
  assert.deepEqual(calls.map(x=>x.path.split("?")[0]), ["begin","chunk","commit"].map(step=>"posts/upload/"+step)
    .concat(["begin","chunk","commit"].map(step=>"posts/upload/short/"+step)));
  for (const {opts} of calls) {
    assert.equal(opts.credentials,"same-origin");
    assert.equal(opts.referrerPolicy,"no-referrer");
    assert.equal(opts.redirect,"error");
    assert.equal(opts.cache,"no-store");
    assert.equal(new Headers(opts.headers).has("origin"),false);
  }
});

test("The upload handler refuses a missing or foreign Origin before storing a transfer", async () => {
  const {send} = await fixture();
  const file = clip();
  const body = {kind:"movie",sha256:sha(Buffer.from(await file.arrayBuffer())),size:file.size,planner:input().planner};
  for (const origin of ["", "null", "https://elsewhere.test"]) {
    const res = await send("posts/upload/begin",body,"owner",true,origin);
    assert.equal(res.status,403);
    assert.equal((await res.json()).error,"Forbidden");
  }
  const list = await (await send("posts")).json();
  assert.equal(list.transfers.length,0);
  assert.equal(list.items.length,0);
  assert.equal((await send("posts/upload/begin",body)).status,200);
});

test("Calendar never uploads from an opaque or absent page origin", async () => {
  for (const origin of ["null",undefined,"file://", "https://other.test/path"]) {
    const {create, window, calls} = await fixture();
    window.location.origin = origin;
    const q = create();
    q.add(input(1));
    await q.idle();
    assert.equal(q.get(1).code,"browser");
    assert.equal(calls.length,0);
  }
});

test("30 Calendar uploads queue distinct Codex requests. Only original media, posters and planning choices leave the browser", async () => {
  const { create, s, send, calls, count, peaks, live } = await fixture();
  let reads = 0, peak = 0;
  const q = create({ concurrency: 100, onChange(row) { row.planner.voice = "general"; } });
  for (let i = 1; i <= 30; i++) {
    const args = input(i), read = args.file.arrayBuffer.bind(args.file);
    args.file.arrayBuffer = async () => {
      peak = Math.max(peak, ++reads);
      try { await new Promise(resolve => setImmediate(resolve)); return read(); } finally { reads--; }
    };
    assert(q.add(args));
    args.planner.voice = "general";
  }
  assert.equal(q.add(input(1)), false);
  await q.idle();
  for (let i = 1; i <= 30; i++) {
    const row = q.get(i);
    assert.equal(row.status, "saved", row.error);
    assert.equal(row.title, "Test " + i);
    assert.equal(row.planner.order, i);
    assert.equal(row.planner.voice, "first");
    assert.equal(row.planner.version, 1);
    assert.equal(row.sha256, sha(Buffer.from(await clip(i).arrayBuffer())));
    assert.equal(row.progress, 100);
    assert.equal(q.retry(i), false);
  }
  assert.equal(peak, 1);
  assert(peaks.requests <= 2 && peaks.probes <= 2);
  assert.equal(live.size, 0);
  assert.equal(count("posts/upload/begin"), 30);
  assert.equal(count("posts/upload/chunk"), 30);
  assert.equal(count("posts/upload/commit"), 30);
  assert.equal(calls.length, 90);
  for (const { path, body, raw, opts } of calls) {
    assert.equal(opts.credentials, "same-origin");
    assert.equal(opts.redirect, "error");
    if (path.endsWith("begin")) {
      assert.equal(body.poster, POSTER);
      assert.equal(body.expectedUploader, OWNER.name);
    }
    if (raw) assert.equal(opts.headers["x-chunk-sha256"], sha(body));
    if (path.endsWith("commit")) assert.deepEqual(body, { name: body.name, revision: 0, calendar: true, codex: true });
  }
  const posts = await (await send("posts")).json();
  assert.equal(posts.items.length, 30);
  assert(posts.items.every(item => item.canResumeBooking && item.draft.state === "pending"));
  assert.equal(posts.taken.length, 0);
  assert((await waiting(s, NOW)).every(r => r.voice === "first"));
});

test("Concurrent duplicate files are identified by bytes, even with a different name. A stored video never triggers another commit", async () => {
  const { create, count } = await fixture();
  const q = create();
  q.add(input(1));
  q.add(input(2, clip(1, { name: "renamed.mov" })));
  await q.idle();
  assert.deepEqual([q.get(1).status, q.get(2).status].sort(), ["duplicate", "saved"]);
  assert.equal(count("posts/upload/begin"), 1);
  const later = create();
  later.add(input(3, clip(1)));
  await later.idle();
  assert.equal(later.get(3).status, "duplicate");
  assert.equal(later.get(3).sha256, q.get(1).sha256);
  assert.equal(later.get(3).id, "");
  assert.equal(count("posts/upload/begin"), 2);
  assert.equal(count("posts/upload/commit"), 1);
});

test("Pause between chunks and skip a waiting file. Resume reuses the saved pieces and rechecks the transfer revision", async () => {
  const { create, calls, count } = await fixture();
  let paused = false;
  const q = create({ concurrency: 1, onChange(row) {
    if (row.status === "uploading" && row.progress > 0 && !paused) {
      paused = true;
      assert(q.pause(1));
    }
  } });
  q.add(input(1, clip(CHUNK_BYTES + 1234)));
  q.add(input(2));
  assert(q.skip(2));
  await q.idle();
  const before = q.get(1);
  assert.equal(before.status, "paused");
  assert(before.progress > 0 && before.progress < 100);
  assert.equal(q.get(2).status, "skipped");
  assert.equal(count("posts/upload/chunk"), 1);
  assert.equal(count("posts/upload/commit"), 0);
  assert(q.resume(1));
  assert.equal(q.resume(1), false);
  await q.idle();
  assert.equal(q.get(1).status, "saved", q.get(1).error);
  assert.deepEqual(calls[2].body.expected, { name: before.transfer, revision: before.revision });
  assert.equal(count("posts/upload/chunk"), 2);
  assert.match(calls[3].path, /&i=1$/);
  assert.equal(count("posts/upload/commit"), 1);
  assert.equal(q.skip(1), false);
});

test("A reload can continue a specific file only after matching the unfinished hash. Server receipts win after a dropped chunk", async () => {
  let drop = true;
  const { create, count, send } = await fixture(async ({ path }, next) => {
    const res = await next();
    if (drop && path.startsWith("posts/upload/chunk")) { drop = false; throw Error("offline"); }
    return res;
  });
  const file = clip(CHUNK_BYTES + 1234);
  const a = create();
  a.add(input(1, file));
  await a.idle();
  assert.equal(a.get(1).code, "connection");
  a.close();
  const [t] = (await (await send("posts")).json()).transfers;
  const q = create();
  q.add({ ...input(2), title: t.title, planner: t.planner, transfer: t.name, revision: t.revision, sha256: t.sha256 });
  await q.idle();
  assert.equal(q.get(2).code, "mismatch");
  assert.equal(count("posts/upload/begin"), 1);
  assert(q.retry(2, { file }));
  await q.idle();
  assert.equal(q.get(2).status, "saved", q.get(2).error);
  assert.equal(q.get(2).id, t.name);
  assert.equal(count("posts/upload/chunk"), 2);
  assert.equal(count("posts/upload/commit"), 1);
});

test("Lost commit receipt stays locked. Retry reads the exact saved upload with no second write or new caption", async () => {
  let offline = true;
  const { create, count, calls, s } = await fixture(async ({ path }, next) => {
    if (offline && path.startsWith("posts?")) throw Error("offline");
    const res = await next();
    if (path.endsWith("/commit")) throw Error("response dropped");
    return res;
  });
  const q = create();
  q.add(input());
  await q.idle();
  assert.equal(q.get(1).status, "uncertain");
  assert.equal(q.get(1).id, "");
  assert.equal(q.skip(1), false);
  assert(q.retry(1));
  assert.equal(q.skip(1), false);
  await q.idle();
  assert.equal(q.get(1).status, "uncertain");
  offline = false;
  assert(q.retry(1));
  await q.idle();
  assert.equal(q.get(1).status, "saved", q.get(1).error);
  assert.equal(q.get(1).id, q.get(1).transfer);
  assert.equal(count("posts/upload/commit"), 1);
  assert.equal((await waiting(s, NOW)).length, 1);
  assert(calls.slice(3).every(c => c.path === "posts?upload=" + q.get(1).id && !c.body));
});

test("A rejected commit is retried only after the server confirms the exact unfinished transfer", async () => {
  let lost = true;
  const { create, count } = await fixture(({ path }, next) => {
    if (path.endsWith("/commit") && lost) { lost = false; return response(503, { error: "Try again" }); }
    return next();
  });
  const q = create();
  q.add(input());
  await q.idle();
  assert.equal(q.get(1).status, "error", q.get(1).error);
  assert.equal(q.get(1).code, "incomplete");
  assert.equal(count("posts/upload/commit"), 1);
  assert(q.retry(1));
  await q.idle();
  assert.equal(q.get(1).status, "saved", q.get(1).error);
  assert.equal(count("posts/upload/chunk"), 1);
  assert.equal(count("posts/upload/commit"), 2);
});

test("A Short error keeps the original and its caption. A replacement retries only the Short, and a lost receipt is reconciled by hash", async () => {
  let offline = true;
  const { create, count, send, s } = await fixture(async ({ path }, next) => {
    if (offline && path.startsWith("posts?")) throw Error("offline");
    const res = await next();
    if (path.endsWith("short/commit") && res.status === 200) throw Error("response lost");
    return res;
  });
  const q = create();
  q.add({ ...input(1, clip(1, { w: 1920, h: 1080 })), shortFile: clip(2, { audio: false }) });
  await q.idle();
  const old = q.get(1);
  assert.equal(old.status, "error");
  assert.equal(old.code, "short");
  assert(old.id && old.short);
  assert(q.retry(1, { shortFile: clip(3) }));
  await q.idle();
  assert.equal(q.get(1).status, "uncertain");
  offline = false;
  assert(q.retry(1));
  await q.idle();
  const row = q.get(1);
  assert.equal(row.id, old.id);
  assert.equal(row.status, "saved", row.error);
  assert.equal(count("posts/upload/begin"), 1);
  assert.equal(count("posts/upload/commit"), 1);
  assert.equal(count("posts/upload/short/begin"), 2);
  assert.equal(count("posts/upload/short/commit"), 2);
  const [saved] = (await (await send("posts")).json()).items;
  assert.equal(saved.shortStatus, "attached");
  assert.equal(saved.shortSha256, row.shortSha256);
  assert.equal((await waiting(s, NOW)).length, 1);
});

test("Attaching to an existing original checks its own file and rejects invalid dimensions before network writes", async () => {
  const { create, count } = await fixture();
  const q = create();
  q.add(input(1, clip(1, { w: 1920, h: 1080 })));
  await q.idle();
  const { id, sha256 } = q.get(1);
  q.add({ key: 2, id, sha256, shortFile: clip(2, { w: 640, h: 800 }) });
  await q.idle();
  assert.equal(q.get(2).code, "short");
  assert.equal(count("posts/upload/short"), 0);
  q.retry(2, { shortFile: clip(3) });
  await q.idle();
  assert.equal(q.get(2).status, "saved", q.get(2).error);
  assert.equal(count("posts/upload/short/commit"), 1);
});

test("Sample, expired and changed sessions cannot continue transferring the previous editor's videos", async () => {
  const { create, window, calls } = await fixture(() => response(401, { error: "Not logged in" }));
  window.HQ.sample = true;
  assert.equal(create().add(input()), false);
  window.HQ.sample = false;
  const q = create({ concurrency: 1 });
  q.add(input(1));
  q.add(input(2));
  await q.idle();
  assert.equal(calls.length, 1);
  assert.equal(q.get(1).code, "access");
  assert.equal(q.get(2).code, "access");
  assert.equal(q.retry(1), false);
  for (const event of ["hq:login", "hq:logout", "hq:me", "closed", "stale"]) {
    let current = true;
    const t = await fixture(async ({ path }, next) => {
      if (path.endsWith("begin")) {
        if (event === "closed") queue.close();
        else if (event === "stale") current = false;
        else {
          if (event === "hq:me") t.window.HQ.me.name = "Other editor";
          t.document.dispatchEvent(new Event(event));
        }
      }
      return next();
    });
    const queue = t.create({ active: () => current, concurrency: 1 });
    queue.add(input(1));
    queue.add(input(2));
    await queue.idle();
    assert.equal(t.calls.length, 1);
    assert.equal(queue.get(1), null);
    assert.equal(queue.add(input(3)), false);
  }
});

test("A stale tab with a different login cookie stops the batch before sending video chunks", async () => {
  const { create, window, count, send } = await fixture();
  window.HQ.me.name = "Previous editor";
  const q = create({ concurrency: 1 });
  q.add(input(1));
  q.add(input(2));
  await q.idle();
  assert.equal(q.get(1).code, "access");
  assert.equal(q.get(2).code, "access");
  assert.equal(count("posts/upload/begin"), 1);
  assert.equal(count("posts/upload/chunk"), 0);
  assert.equal((await (await send("posts")).json()).transfers.length, 0);
});

test("An immediate pause and resume with the last chunk in flight recognises its receipt and never commits twice", async () => {
  let paused = false, commitLocked = false;
  const { create, count } = await fixture(async ({ path, opts }, next) => {
    const res = await next();
    if (path.startsWith("posts/upload/chunk") && !paused) {
      paused = q.pause(1) && opts.signal.aborted && q.resume(1);
    }
    if (path.endsWith("commit")) commitLocked = !q.pause(1) && !q.skip(1) && !q.retry(1);
    return res;
  });
  const q = create();
  q.add(input());
  await q.idle();
  assert(paused && commitLocked);
  assert.equal(q.get(1).status, "saved");
  assert.equal(count("posts/upload/begin"), 2);
  assert.equal(count("posts/upload/chunk"), 1);
  assert.equal(count("posts/upload/commit"), 1);
});

test("A contradictory receipt cannot silently attach a secondary video or confirm the wrong upload", async () => {
  const { create, count, send } = await fixture(async ({ path }, next) => {
    const r = await next();
    if (path.endsWith("/commit")) return new Response("Lost response", { status: 200 });
    if (path.startsWith("posts?")) {
      const data = await r.json();
      data.items[0].planner.group = "other";
      return response(200, data);
    }
    return r;
  });
  const q = create();
  q.add({ ...input(1, clip(1, { w: 1920, h: 1080 })), shortFile: clip(2) });
  await q.idle();
  assert.equal(q.get(1).status, "uncertain");
  assert.equal(q.get(1).id, "");
  q.retry(1);
  await q.idle();
  assert.equal(q.get(1).status, "uncertain");
  assert.equal(count("posts/upload/commit"), 1);
  assert.equal(count("posts/upload/short"), 0);
  assert.equal((await (await send("posts")).json()).items.length, 1);
});

test("Missing local decoder still permits a server-verified original and invalid media cannot block the next file", async () => {
  const { create, count, live } = await fixture();
  const q = create({ concurrency: 1 });
  q.add(input(1, new File(["not a video"], "wrong.mp4")));
  q.add(input(2, new File([movie(720, 1280)], "valid.mov", { type: "video/quicktime" })));
  await q.idle();
  assert.equal(q.get(1).code, "frame");
  assert.equal(q.get(2).status, "saved", q.get(2).error);
  assert.equal(q.get(2).frame, null);
  assert.equal(live.size, 0);
  assert.equal(count("posts/upload/commit"), 2);
});

test("Only the exact selected File reuses its thumbnail. A caller cannot change the probe's saved frame or poster", async () => {
  const { api, create, peaks, live, calls } = await fixture();
  const file = clip();
  const [a, b] = await Promise.all([api.thumbnail(file), api.thumbnail(file)]);
  assert.equal(peaks.created, 1);
  assert.equal(a.poster, POSTER);
  assert.deepEqual(plain(a.frame), file.frame);
  a.poster = "edited by caller";
  a.frame.width = 0;
  assert.equal(b.frame.width, file.frame.width);
  const q = create();
  q.add(input(1, file));
  await q.idle();
  assert.equal(peaks.created, 1);
  assert.equal(calls[0].body.poster, POSTER);
  assert.equal(q.get(1).frame.width, file.frame.width);
  const c = await api.thumbnail(clip(1, { w: 1920, h: 1080 }));
  assert.equal(c.frame.width, 1920);
  assert.equal(peaks.created, 2);
  assert.equal(live.size, 0);
});

test("Aborting a thumbnail frees its decoder and allows another caller to probe the same file", async () => {
  const { api, live } = await fixture();
  const file = clip(), controller = new AbortController();
  const abandoned = api.thumbnail(file, controller.signal), current = api.thumbnail(file);
  await Promise.resolve();
  controller.abort();
  assert.deepEqual(plain(await abandoned), { frame: null, poster: "" });
  assert.equal((await current).poster, POSTER);
  assert.equal(live.size, 0);
});
