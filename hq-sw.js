/* BADSCANDAL HQ · offline helper (11 Nov 2026). Registered by js/hq-shell.js with scope "/hq", so it
   only ever sees /hq and what /hq loads: it never touches the rest of badscandal.com.
   Only static assets belong here. Requests for data stay on the network.
   The signed-in app checks the session before displaying current reports.
   The cache key is the full URL including the shared script and style hash. */
var CACHE = "bs-hq-v23"; /* 19 Dec 2026: replace the old artist and Team shell. */
var V = "13c2dc29bda0";
var SHELL = ["/hq",
  "/js/hq-lib.js?v=" + V,
  "/js/hq-motion.js?v=" + V,
  "/js/hq.js?v=" + V,
  "/js/hq-operators.js?v=" + V,
  "/js/hq-shell.js?v=" + V,
  "/js/hq-report.js?v=" + V,
  "/js/hq-chart.js?v=" + V,
  "/js/hq-traffic.js?v=" + V,
  "/js/hq-workspaces.js?v=" + V,
  "/css/hq-suite.css?v=" + V,
  "/css/hq-glass.css?v=" + V,
  "/css/hq-calendar.css?v=" + V,
  "/js/hq-calendar-queue.js?v=" + V,
  "/js/hq-calendar-plan.js?v=" + V,
  "/js/hq-calendar.js?v=" + V,
  "/js/hq-edits.js?v=" + V,
  "/js/hq-app.js?v=" + V,
  "/js/hq-cmd.js?v=" + V,
  "/hq.webmanifest",
  "/assets/hq-icon-192-v1.png"];
var FETCH_MS = 8000;
/* 26 Nov 2026 (Luke: "it loads kinda slowly"): the page waited at most 3.5 s for the network before this
   device's copy of it was shown (it was 8 s; since 2 Jan 2027 it is network-first again, see below), and a script whose url carries ?v=<hash> is taken from the copy
   FIRST, never asked for again: a new hash is a new url, so a new version can never be paired with an old
   script. Before, every open downloaded all the scripts again (the site serves them no-store). */
/* 2 Jan 2027: PAGE_MS (3.5 s) is gone: the page now waits FETCH_MS before the copy (see the fetch handler). */
/* 30 Nov 2026 (Luke: "make the whole hq app faster"): on the live site each script took about 240 ms to come out
   of this copy (the first one about 80 ms). A fresh Chrome on a fast disk answers in 2 to 5 ms, so the 240 ms
   could not be reproduced on the bench; these are the three things in this file that put work in front of the
   scripts' reads, and all three are gone:
   1. The copy was looked for with caches.match(), which looks through EVERY cache of the site and opens ours
      again for each of the 15 scripts. Now ours is opened ONCE when the worker starts (shell()) and read directly.
   2. The page's own copy (200 KB) was written again on every open, as soon as the page had arrived, which is the
      moment the page asks for its scripts (their tags are its last lines). A write to a cache holds up the reads
      of that cache; one script served fast and the rest together and late is what that looks like. Now a file
      that has not changed (the same ETag as the copy) is not written at all, and a new one is written KEEP_MS
      later, when the page has its scripts. The manifest and the icon follow the same rule.
   3. Old copies of the scripts (an earlier ?v=) stayed in the cache for as long as its name did; nothing can ask
      for them (the list above is this hash only). They go when a new worker takes over.
   (hq.html also names the scripts in its head now, so they are asked for while the page is still arriving.)
   The update rules are as they were: a new hash is a new url, a script comes from the copy first, the page from
   the network first (FETCH_MS since 2 Jan 2027; the copy only if the network fails or hangs), the numbers never from a copy. */
var KEEP_MS = 4000;
var box = null;
function shell() {
  if (!box) box = caches.open(CACHE).then(null, function (e) { box = null; throw e; });
  return box;
}
/* this url's copy, or nothing (never a throw: a cache that can't be read is the network's turn) */
function copyOf(key) {
  return shell().then(function (c) { return c.match(key); }).then(null, function () { return undefined; });
}
function sameFile(a, b) {
  var h = function (r, n) { try { return (r && r.headers && r.headers.get(n)) || ""; } catch (x) { return ""; } };
  var ea = h(a, "etag"), eb = h(b, "etag");
  if (ea || eb) return ea === eb;
  var la = h(a, "last-modified");
  return !!la && la === h(b, "last-modified");
}
/* keep a fresh answer as the copy for offline: not when it is the file already kept, and never while the page
   is still loading */
function keepLater(e, key, res) {
  var copy = res.clone();
  var job = copyOf(key).then(function (old) {
    if (old && sameFile(old, copy)) { try { if (copy.body && copy.body.cancel) copy.body.cancel(); } catch (x) {} return; }
    return new Promise(function (go) { setTimeout(go, KEEP_MS); }).then(shell).then(function (c) { return c.put(key, copy); });
  }).then(null, function () {});
  try { if (e && e.waitUntil) e.waitUntil(job); } catch (x) {}
}

function fetchWithTimeout(req, ms) {
  return new Promise(function (resolve, reject) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      try { if (ctrl) ctrl.abort(); } catch (e) {}
      reject(new Error("timeout"));
    }, ms || FETCH_MS);
    fetch(req, ctrl ? { signal: ctrl.signal } : undefined).then(function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    }, function (err) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
  });
}
self.addEventListener("install", function (e) {
  /* A hang must not keep the previous worker (the one that mixed versions) in control. */
  e.waitUntil(shell().then(function (c) {
    return Promise.all(SHELL.map(function (path) {
      return fetchWithTimeout(path).then(function (res) {
        if (res && res.ok && res.type === "basic") return c.put(path, res);
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("bs-hq-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(sweep).then(function () { return self.clients.claim(); }));
});
/* 30 Nov 2026: the scripts of an earlier hash are still in the cache when only the hash changed (the name stays).
   This worker never answers with them (SHELL is this hash only), so they go. A failure here stops nothing. */
function sweep() {
  return shell().then(function (c) {
    if (!c.keys) return;
    return c.keys().then(function (reqs) {
      return Promise.all(reqs.map(function (r) {
        var u = new URL(r.url), key = u.pathname + u.search;
        if (u.search.indexOf("?v=") !== 0 || SHELL.indexOf(key) >= 0) return;
        return c.delete(r);
      }));
    });
  }).then(null, function () {});
}
self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return; /* never the numbers */
  var key = req.mode === "navigate" ? "/hq" : url.pathname + url.search;
  if (req.mode !== "navigate" && SHELL.indexOf(key) < 0) return;
  if (req.mode !== "navigate" && url.search.indexOf("?v=") === 0) {
    e.respondWith(copyOf(key).then(function (hit) {
      return hit || fetchWithTimeout(req).then(function (res) {
        if (res.ok && res.type === "basic") { var copy = res.clone(); shell().then(function (c) { return c.put(key, copy); }).then(null, function () {}); }
        return res;
      });
    }));
    return;
  }
  /* 2 Jan 2027 (Luke: "i don't see an option to add her as owner in people"): the page is network-first and this
     device's copy is for offline only. Before, a page that took over 3.5 s was answered from the copy and the
     download was stopped, so on a slow line the same old page (and its old scripts) came back every open, silently.
     Now the copy is shown only when the network fails, or gives no answer in 8 s (FETCH_MS: a hang, as good as
     offline). The ?v= scripts stay copy-first: a new page names a new hash, a new url. */
  e.respondWith(fetchWithTimeout(req, FETCH_MS).then(function (res) {
    /* only a real page: never keep an error or a redirect over the good copy */
    if (res.ok && res.type === "basic") keepLater(e, key, res);
    return res;
  }).catch(function () {
    return copyOf(key).then(function (hit) { return hit || Response.error(); });
  }));
});
/* the cache is opened while the page is still on its way, so the first script does not wait for it */
shell().then(null, function () {});
