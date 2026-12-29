/* Calendar media only. One queue per signed-in editor. An original and its optional
   Short share one saved ID. Scheduling is a separate, explicit operation. */
(function () {
  "use strict";

  const MAX = 200 * 1024 * 1024;
  const NAME = /^up[a-z0-9]{6,22}$/;
  const STOP = new Error("Stopped");

  function validate(file) {
    if (!file || !Number.isSafeInteger(file.size) || file.size < 1) return "Choose a video that isn't empty.";
    if (file.size > MAX) return "Choose a video up to 200 MB.";
    if (!/^video\/(mp4|quicktime)$/i.test(file.type) && !/\.(mp4|mov|m4v)$/i.test(file.name))
      return "Choose an MP4 or MOV video.";
    return "";
  }

  function clean(value) {
    return String(value || "").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>]/g, "")
      .replace(/\s+/g, " ").trim().slice(0, 80).replace(/[\ud800-\udbff]$/, "");
  }

  function title(file) {
    const name = String(file?.name || "").split(/[\\/]/).pop();
    return clean(name.replace(/\.(mp4|mov|m4v)$/i, "").replace(/_+/g, " ")) || "Untitled video";
  }

  function failure(code, message, status) {
    return Object.assign(new Error(message), { code, status });
  }

  // Cap probes as well as file transfers. A multi-file selection must not start
  // thirty decoders, or keep thirty full ArrayBuffers alive during the upload.
  function limit(count) {
    const pending = [];
    let running = 0;
    function next() {
      if (!pending.length || running >= count) return;
      running++;
      const { run, resolve, reject } = pending.shift();
      Promise.resolve().then(run).then(resolve, reject).finally(() => { running--; next(); });
    }
    return run => new Promise((resolve, reject) => {
      pending.push({ run, resolve, reject });
      next();
    });
  }
  const probe = limit(2);
  const readWhole = limit(1);
  const thumbnails = new WeakMap();

  // The server checks the MP4 tracks, including audio. A browser without a
  // suitable decoder can still send the file for that authoritative check.
  function inspect(file, poster, signal) {
    return probe(() => new Promise(resolve => {
      if (validate(file) || signal?.aborted) return resolve({ frame: null, poster: "" });
      let video, url, frame = null, timer, done = false;
      function stop() { finish(""); }
      function finish(image) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        if (video) {
          video.onloadedmetadata = video.onseeked = video.onerror = null;
          video.removeAttribute("src");
          try { video.load(); } catch (_) {}
        }
        if (url) URL.revokeObjectURL(url);
        resolve({ frame, poster: image });
      }
      try {
        url = URL.createObjectURL(file);
        video = document.createElement("video");
        video.muted = video.playsInline = true;
        video.preload = "metadata";
        timer = setTimeout(stop, 8000);
        signal?.addEventListener("abort", stop, { once: true });
        video.onerror = stop;
        video.onloadedmetadata = () => {
          const { videoWidth: width, videoHeight: height, duration: seconds } = video;
          if (!width || !height || !Number.isFinite(seconds) || seconds <= 0) return stop();
          frame = { width, height, seconds };
          if (!poster) return stop();
          video.onseeked = () => {
            try {
              const canvas = document.createElement("canvas");
              const scale = Math.min(1, 360 / width, 640 / height);
              canvas.width = Math.max(1, Math.round(width * scale));
              canvas.height = Math.max(1, Math.round(height * scale));
              canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
              const jpeg = canvas.toDataURL("image/jpeg", 0.65);
              finish(jpeg.length <= 88000 && jpeg.startsWith("data:image/jpeg;base64,") ? jpeg : "");
            } catch (_) { stop(); }
          };
          try { video.currentTime = Math.min(0.5, seconds / 2); } catch (_) { stop(); }
        };
        video.src = url;
      } catch (_) { stop(); }
    }));
  }

  // Previews and uploads can overlap. Share a successful probe only by File
  // identity. Never trust a frame or poster copied from a different row.
  async function thumbnail(file, signal) {
    const empty = { frame: null, poster: "" };
    if (validate(file) || signal?.aborted) return empty;
    let task = thumbnails.get(file);
    if (!task) {
      task = inspect(file, true, signal).then(result => {
        if (!result.frame || signal?.aborted) thumbnails.delete(file);
        return signal?.aborted ? null : result;
      });
      thumbnails.set(file, task);
    }
    const result = await task;
    if (signal?.aborted) return empty;
    // A thumbnail request may have been cancelled when the composer closed
    // while the same file was still needed by the upload queue.
    if (!result) return thumbnail(file, signal);
    return { frame: result.frame && { ...result.frame }, poster: result.poster || "" };
  }

  async function bytes(blob) {
    try {
      if (blob.arrayBuffer) return await blob.arrayBuffer();
      return await new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onload = () => resolve(rd.result);
        rd.onerror = rd.onabort = reject;
        rd.readAsArrayBuffer(blob);
      });
    } catch (_) {
      throw failure("file", "Cannot read this video. Select the same file again.");
    }
  }

  async function hash(data) {
    if (typeof crypto === "undefined" || !crypto.subtle)
      throw failure("browser", "Open HQ over a secure connection to verify this file.");
    const result = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, "0")).join("");
  }

  function identity() {
    const hq = window.HQ, user = hq?.me;
    return !hq?.sample && user?.name && JSON.stringify([user.id, user.name, user.owner, user.role]);
  }

  function create({ active, onChange, autoBatch, concurrency = 2 } = {}) {
    const session = identity(), expectedUploader = window.HQ?.me?.name;
    const jobs = new Map(), waiting = [];
    const max = concurrency === 1 ? 1 : 2;
    let closed = !session, running = 0, denied = false;

    function close() {
      if (closed) return;
      closed = true;
      for (const job of jobs.values()) job.run?.abort();
      jobs.clear();
      document.removeEventListener("hq:login", close);
      document.removeEventListener("hq:logout", close);
      document.removeEventListener("hq:me", live);
      settled();
    }
    function live() {
      if (!closed && (identity() !== session || (active && !active()))) close();
      return !closed;
    }
    if (!closed) {
      document.addEventListener("hq:login", close);
      document.addEventListener("hq:logout", close);
      document.addEventListener("hq:me", live);
    }
    function check(job) {
      if (!live() || denied || job.run?.signal.aborted) throw STOP;
    }
    function get(key) {
      const row = jobs.get(key)?.row;
      if (!row || !live()) return null;
      return { ...row, frame: row.frame && { ...row.frame }, planner: row.planner && { ...row.planner } };
    }
    function report(job, status, extra) {
      if (!live()) return;
      Object.assign(job.row, { status }, extra);
      if (onChange) onChange(get(job.row.key));
    }

    function deny() {
      denied = true;
      for (const job of jobs.values()) {
        if (!["queued", "paused", "reading", "uploading", "checking"].includes(job.row.status)) continue;
        job.run?.abort();
        report(job, job.pending ? "uncertain" : "error", {
          code: "access", error: "Upload stopped. Check your login and saved videos before resuming."
        });
      }
    }

    // All requests use this origin. Never replay a commit on a timeout or
    // send another file after a session change or loss of access.
    async function request(job, path, body, pieceHash) {
      check(job);
      // Under HQ's no-referrer policy, WebKit can send Origin: null for a POST
      // with mode "same-origin". Use normal Fetch like HQ's other writes, pin
      // the URL to this page's origin (independent of <base>) and refuse redirects.
      const origin = window.location?.origin;
      if (!/^https?:\/\/[^/?#@\s]+$/.test(origin || ""))
        throw failure("browser", "Open Calendar in HQ to upload this file.");
      const controller = new AbortController();
      const stop = () => controller.abort();
      const signal = job.run.signal;
      signal.addEventListener("abort", stop, { once: true });
      const timeout = setTimeout(stop, 120000);
      const opts = { credentials: "same-origin", mode: "cors", cache: "no-store",
        referrerPolicy: "no-referrer", redirect: "error", signal: controller.signal };
      if (body) {
        opts.method = "POST";
        opts.headers = pieceHash
          ? { "Content-Type": "application/octet-stream", "x-chunk-sha256": pieceHash }
          : { "Content-Type": "application/json" };
        opts.body = pieceHash ? body : JSON.stringify(body);
      }
      try {
        const res = await fetch(origin + "/api/edits/posts" + path, opts);
        check(job);
        if (res.status === 401 || res.status === 403) { deny(); throw STOP; }
        const data = await res.json().catch(() => null);
        check(job);
        if (data?.sessionChanged) { deny(); throw STOP; }
        if (res.status === 200 && data && (body ? data.ok === true : Array.isArray(data.items))) return data;
        throw failure(data?.code || "request", data?.error || "HQ did not confirm this step. Try again.", res.status);
      } catch (e) {
        check(job);
        if (e.status) throw e;
        throw failure("connection", "Connection interrupted. Try again to continue from the pieces already saved.", 0);
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener("abort", stop);
      }
    }

    // Recover only this exact upload. An older copy of the same video, a
    // different uploader or a changed group cannot silently join this batch.
    async function reconcile(job) {
      const row = job.row, name = row.id || row.transfer;
      let list;
      try { list = await request(job, "?upload=" + encodeURIComponent(name)); }
      catch (e) { if (e === STOP) throw e; }
      check(job);
      const saved = list?.items.find(it => it.id === name && it.own && it.canResumeBooking);
      const original = saved && saved.shortStatus !== "check" && (!row.sha256 || saved.sha256 === row.sha256)
        && (!row.planner || Object.keys(row.planner).every(k => JSON.stringify(row.planner[k]) === JSON.stringify(saved.planner?.[k])));
      if (original && (row.short ? saved.shortSha256 === row.shortSha256 : saved.draft)) {
        row.id = name;
        row.planner = saved.planner;
        job.pending = false;
        return;
      }
      const unfinished = list?.uploadCheck;
      if (row.short ? original && saved.shortStatus === "needed" :
        unfinished?.name === name && unfinished.state === "uploading" && unfinished.sha256 === row.sha256 &&
        unfinished.size === job.file.size && unfinished.revision === row.revision) {
        job.pending = false;
        throw failure("incomplete", "HQ still shows an unfinished upload. Try again to resume it.");
      }
      throw failure("unconfirmed", "HQ hasn't confirmed this save. Check the saved videos before trying again.");
    }

    async function transfer(job, short) {
      const row = job.row, file = short ? job.shortFile : job.file;
      const prefix = short ? "/upload/short/" : "/upload/";
      const fresh = !short && !row.transfer;
      check(job);
      report(job, "reading", { short, progress: 0 });
      check(job);
      const error = validate(file);
      if (error) throw failure("file", error);
      if (!short && !job.kind) throw failure("group", "Choose an account group first.");
      const { frame, poster } = short ? await inspect(file, false, job.run.signal)
        : await thumbnail(file, job.run.signal);
      check(job);
      if (!short) row.frame = frame;
      if (short && frame && (Math.abs(frame.width * 16 / (9 * frame.height) - 1) > 0.005 || frame.seconds > 180))
        throw failure("short", "Choose a 9:16 Short with audio, up to 3 minutes.");
      const sha256 = await readWhole(async () => {
        check(job);
        const data = await bytes(file);
        check(job);
        return hash(data);
      });
      check(job);
      if (!short && row.sha256 && row.sha256 !== sha256)
        throw failure("mismatch", "This is a different file. Select the original video to resume.");
      if (short && sha256 === row.sha256) throw failure("short", "Choose a separate 9:16 Short.");
      if (short) row.shortSha256 = sha256;
      else row.sha256 = sha256;
      for (const other of jobs.values()) {
        if (other !== job && other.claims.has(sha256))
          throw failure("exists", "That video is already in this batch.");
      }
      job.claims.add(sha256);
      const type = file.type === "video/quicktime" || /\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4";
      const begin = short ? { name: row.id, sha256, size: file.size } :
        { size: file.size, sha256, kind: job.kind, type, title: row.title, planner: row.planner, expectedUploader,
          ...(poster ? { poster } : {}), ...(row.transfer ? { expected: { name: row.transfer, revision: row.revision } } : {}) };
      const part = await request(job, prefix + "begin", begin);
      check(job);
      if (short && part.already) return;
      const name = short ? row.id : part.name;
      const { chunk, chunks, have } = part;
      if (!NAME.test(name) || !Number.isSafeInteger(chunk) || chunk <= 0 ||
          chunks !== Math.ceil(file.size / chunk) || !Array.isArray(have) ||
          have.some(i => !Number.isInteger(i) || i < 0 || i >= chunks) ||
          !short && row.transfer && name !== row.transfer)
        throw failure("changed", "Upload details changed. Check this video in Drafts.");
      if (!short) {
        row.transfer = name;
        row.revision = part.revision || 0;
        if (part.planner) row.planner = part.planner;
      }
      const sent = new Set(have);
      let uploaded = 0;
      for (const i of sent) uploaded += Math.min(file.size - i * chunk, chunk);
      for (let i = 0; i < chunks; i++) {
        if (sent.has(i)) continue;
        report(job, "uploading", { progress: Math.floor(uploaded * 100 / file.size) });
        check(job);
        const piece = await bytes(file.slice(chunk * i, chunk * (i + 1)));
        check(job);
        const sum = await hash(piece);
        const suffix = short ? "&sha256=" + sha256 : "";
        await request(job, prefix + "chunk?name=" + encodeURIComponent(name) + "&i=" + i + suffix, piece, sum);
        check(job);
        uploaded += piece.byteLength;
      }

      report(job, "checking", { progress: 100 });
      check(job);
      job.pending = true;
      // 29 Dec 2026: "Write it myself" sends nothing to Codex; the draft waits for the uploader's description.
      const body = short ? { name, sha256 } : { name, revision: row.revision, calendar: true,
        ...(row.planner?.captionMode === "manual" ? { manual: true } : { codex: true }) };
      // Check intent at commit, since planning can stop while a piece is in flight.
      // This only binds the caption to its upload. Registration is a separate step.
      const batch = fresh && !part.resumed && autoBatch?.();
      if (batch && batch === row.planner?.batch) body.autoBatch = batch;
      let result;
      try { result = await request(job, prefix + "commit", body); }
      catch (e) {
        if (e === STOP) throw e;
        if (e.status >= 400 && e.status < 500 && e.status !== 408) {
          job.pending = false;
          throw e;
        }
      }
      check(job);
      if (body.autoBatch && (!result || result.name === name && !result.already && result.state === "ready"))
        row.autoBatch = body.autoBatch;
      if (!result || !short && (result.name !== name || result.already || result.state !== "ready"))
        return reconcile(job);
      if (!short) {
        row.id = name;
        if (result.captionRequest) row.captionRequest = result.captionRequest;
        if (result.planner) row.planner = result.planner;
      }
      job.pending = false;
    }

    async function process(job) {
      const row = job.row;
      try {
        check(job);
        const checkingShort = job.pending && row.short;
        if (job.pending) {
          report(job, "checking");
          await reconcile(job);
        }
        if (!row.id) await transfer(job, false);
        check(job);
        job.file = null;
        if (job.shortFile && !checkingShort) await transfer(job, true);
        check(job);
        job.shortFile = null;
        report(job, "saved", { progress: 100 });
      } catch (e) {
        if (e === STOP || job.run.signal.aborted || !live()) return;
        const code = typeof e.code === "string" ? e.code : "upload";
        const status = job.pending ? "uncertain" : code === "exists" ? "duplicate" : "error";
        report(job, status, { code, error: code === "upload" ? "Couldn't upload this file. Try again." :
          code === "exists" && e.status ? "This video is already in HQ. Check Drafts, Ready or Calendar." : e.message });
      }
    }

    function idleNow() {
      return closed || !running && !Array.from(jobs.values()).some(j => j.row.status === "queued");
    }
    function settled() {
      if (idleNow()) for (const done of waiting.splice(0)) done();
    }
    function pump() {
      if (!live() || denied) return settled();
      for (const job of jobs.values()) {
        if (running >= max) break;
        if (job.run || job.row.status !== "queued") continue;
        running++;
        job.run = new AbortController();
        Promise.resolve().then(() => process(job)).finally(() => {
          running--;
          job.run = null;
          pump();
        });
      }
      settled();
    }
    function add(input) {
      if (!live() || denied || !input || input.key == null || jobs.has(input.key)) return false;
      const { key, kind, file, shortFile, id = "", transfer = "", revision = 0, sha256 = "" } = input;
      if (id && (!NAME.test(id) || file || !shortFile)) return false;
      if (transfer && (!NAME.test(transfer) || !sha256 || id)) return false;
      const row = { key, id, transfer, revision, sha256, shortSha256: "", short: !!id, frame: null,
        title: clean(input.title) || title(file || shortFile), planner: id ? null : { ...input.planner },
        progress: 0, error: "", code: "", status: "queued" };
      const job = { row, kind, file, shortFile, claims: new Set() };
      jobs.set(key, job);
      report(job, "queued");
      pump();
      return true;
    }
    function interrupt(key, skip) {
      const job = jobs.get(key);
      if (!live() || !job || job.pending || ["checking", "saved", "skipped"].includes(job.row.status)) return false;
      if (!skip && !["queued", "reading", "uploading"].includes(job.row.status)) return false;
      job.run?.abort();
      if (skip) {
        job.file = job.shortFile = null;
        job.claims.clear();
      }
      report(job, skip ? "skipped" : "paused");
      pump();
      return true;
    }
    function restart(key, retry, changes = {}) {
      const job = jobs.get(key), row = job?.row;
      if (!row || !live() || denied || !(retry ? ["error", "duplicate", "uncertain"] : ["paused"]).includes(row.status)) return false;
      if (!job.pending) {
        if (!row.id && changes.file) job.file = changes.file;
        if (!row.id && changes.kind && changes.planner) {
          job.kind = changes.kind;
          row.planner = { ...changes.planner };
        }
        if (changes.shortFile) {
          if (row.shortSha256) job.claims.delete(row.shortSha256);
          job.shortFile = changes.shortFile;
          row.shortSha256 = "";
        }
      }
      report(job, "queued", { error: "", code: "" });
      pump();
      return true;
    }

    return {
      add, get, close,
      pause: key => interrupt(key, false), skip: key => interrupt(key, true),
      resume: (key, changes) => restart(key, false, changes), retry: (key, changes) => restart(key, true, changes),
      idle: () => idleNow() ? Promise.resolve() : new Promise(resolve => waiting.push(resolve))
    };
  }

  window.HQCalendarQueue = {
    create, validate, title, thumbnail,
    measure: async (file, signal) => (await inspect(file, false, signal)).frame
  };
})();
