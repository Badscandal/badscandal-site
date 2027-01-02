/* Calendar • new posts, drafts, saved media and scheduling.
   Only a new Upload & plan can hand scheduling to HQ after upload. */
(function () {
  "use strict";
  const Q = window.HQCalendarQueue, Plan = window.HQCalendarPlan;
  const tabs = { upload: "Upload", bulk: "Bulk upload", draft: "Drafts", ready: "Ready" };
  const platforms = ["TikTok", "Instagram", "YouTube"];
  const voices = { general: "General", first: "First person" };
  /* 29 Dec 2026 (Luke: "the option on the posting section to write the caption ourselves or to allow codex to do it,
     but we should always control the hashtags"). The caption is the description only; the hashtags are Luke's. */
  const captionModes = { codex: "Codex writes it", manual: "Write it myself" };
  const MAX_TAGS = 30, MAX_TAG_CHARS = 400;
  // The same app limits as netlify/lib/hashtags.mjs TAG_LIMIT and CAPTION_LIMIT.
  const TAG_LIMIT = { tiktok:MAX_TAGS, instagram:5, youtube:15 }, CAPTION_LIMIT = { tiktok:2200, instagram:2200, youtube:5000 };
  const appTagHint = (p, platform) => {
    const most = TAG_LIMIT[platform] || MAX_TAGS, name = platforms[["tiktok","instagram","youtube"].indexOf(platform)] || "The app";
    return p.tags.length > most ? name + " takes " + most + " hashtags on a post: the phone types the first " + most + "." : "";
  };
  // A planner value as saved: hashtags is an object, so compare its contents, not the object.
  const sameValue = (a, b) => {
    if (a && b && typeof a === "object" && typeof b === "object") {
      const ka = Object.keys(a), kb = Object.keys(b);
      return ka.length === kb.length && ka.every(k => Object.hasOwn(b, k) && sameValue(a[k], b[k]));
    }
    return a === b;
  };
  // The same rules as netlify/lib/hashtags.mjs parseHashtags (tests/hashtags.test.mjs keeps them equal).
  /* 2 Jan 2027 (review): the shape a saved tag must have, the same string as TAG_SHAPE in netlify/lib/hashtags.mjs
     (nothing invisible inside a tag; the joiner only between two emoji; tag characters only in a 🏴 flag; a keycap is
     one digit) */
  const TAG_SHAPE = "^(?:\\u{1F3F4}[\\u{E0030}-\\u{E0039}\\u{E0061}-\\u{E007A}]{1,6}\\u{E007F}|(?:(?=\\p{Emoji_Modifier_Base}).\\p{Emoji_Modifier}|(?=\\p{Extended_Pictographic})(?:\\p{Emoji_Presentation}\\uFE0F?|.\\uFE0F))(?:\\u200D(?=\\p{Extended_Pictographic}).(?:\\uFE0F|\\p{Emoji_Modifier})?)*|\\p{Regional_Indicator}{2}|(?<!\\p{N})[0-9]\\uFE0F?\\u20E3|(?![\\uFE00-\\uFE0F\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u180B-\\u180F\\u3164\\uFFA0\\u{E0100}-\\u{E01EF}])[\\p{L}\\p{Mn}\\p{Mc}\\p{N}_])+$";
  const TAG_BODY = new RegExp(TAG_SHAPE, "u");
  const TAG_MUST = /[\p{L}\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u;
  function hashtags(input) {
    const tags = [], seen = new Set(), bad = [];
    for (const piece of String(input || "").normalize("NFC").split(/[\s,;\u3001\uff0c]+/u).flatMap(w => w.split(/(?<=[^#\uff03])(?=[#\uff03])/u))) {
      if (!piece) continue;
      const body = piece.replace(/^[#\uff03]+/u, "");
      if (!body) continue;
      /* 2 Jan 2027 (Luke: "on the phone app we can't put emoji's in hashtags"): emoji too, as the server (TAG_CHARS) */
      if ([...body].length > 60 || !TAG_BODY.test(body) || !TAG_MUST.test(body)) {
        if (!bad.includes(piece)) bad.push(piece);
        continue;
      }
      const key = body.toLocaleLowerCase("en");
      if (seen.has(key)) continue;
      seen.add(key); tags.push("#" + body);
    }
    const text = tags.join(" ");
    const over = tags.length > MAX_TAGS ? "At most " + MAX_TAGS + " hashtags on a post." :
      [...text].length > MAX_TAG_CHARS ? "Keep the hashtags under " + MAX_TAG_CHARS + " characters." : "";
    return { tags, text, bad, over };
  }
  const tagIssue = p => p.bad.length ? "These can’t be hashtags: " + p.bad.slice(0,5).join(" ") +
    ". Use letters, numbers, emoji and _ only, no spaces or signs." : p.over;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const plural = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
  const saved = it => it && it.own && it.canResumeBooking && it.draft;
  const shelfOf = it => it.planner?.shelf === "draft" ? "draft" : "ready";
  const library = posts => (posts?.items || []).filter(saved);
  const transfers = posts => posts?.transfers || [];
  const count = (posts, tab) => !posts?.items ? "…" :
    library(posts).filter(it => shelfOf(it) === tab).length + (tab === "draft" ? transfers(posts).length : 0);
  const toolbar = (posts, day) => ["draft", "ready"].map(tab =>
    '<button type="button" class="cu-shelf" data-shelf="' + tab + '" data-calupload="' + esc(day) + '">' +
    tabs[tab] + ' <b data-cu-count="' + tab + '">' + count(posts, tab) + '</b></button>').join("");
  function counts(posts) {
    document.querySelectorAll("[data-cu-count]").forEach(el => { el.textContent = count(posts, el.dataset.cuCount); });
  }
  function title(it) {
    if (it.title && !/^(?:uploaded video|own video|untitled video)$/i.test(it.title.trim())) return it.title;
    return (it.groupLabel || "Video") + " · " + date(it.readyAt, true);
  }
  function date(ms, time) {
    return ms ? new Date(ms).toLocaleString("en-IE", { timeZone: "Europe/Dublin", day: "numeric", month: "short",
      ...(time ? { hour: "2-digit", minute: "2-digit" } : { year: "numeric" }) }) : "Saved video";
  }
  function duration(frame) {
    if (!frame?.seconds) return "";
    const s = Math.max(1, Math.round(frame.seconds));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function groupRows(x, ig) {
    return x ? [x.tt, (x.grouped || ig) && x.ig, x.yt].filter(Boolean) : [];
  }
  function groupIssue(host, x, ig) {
    if (!x) return "Choose an account group.";
    if (host.zone() !== "Europe/Dublin") return "Check the Calendar time zone before booking in Irish time.";
    if (!x.available || ((x.grouped || ig) && !x.ig)) return x.issue || "Check Instagram in Accounts.";
    for (const row of groupRows(x, ig)) {
      if (!host.ready(row, x.tt.set) || row.neverFarm) {
        return platforms[["tiktok","instagram","youtube"].indexOf(row.platform)] +
          (row.farm?.status === "warming" ? " is still warming up." : " isn’t posting. Check Accounts.");
      }
    }
    return host.stale() ? "Refresh to check these accounts." : "";
  }
  const button = (action, label, options = {}) => '<button type="button" data-do="' + action + '"' +
    (options.value != null ? ' data-value="' + esc(options.value) + '"' : "") +
    (options.key ? ' data-key="' + esc(options.key) + '"' : "") +
    (options.cls ? ' class="cu-' + options.cls + '"' : "") +
    (options.aria ? ' aria-label="' + esc(options.aria) + '"' : "") +
    (options.describe ? ' aria-describedby="cuNotice"' : "") +
    (options.on != null ? ' aria-pressed="' + !!options.on + '"' : "") +
    (options.controls ? ' aria-controls="' + esc(options.controls) + '" aria-expanded="' + !!options.expanded + '"' : "") +
    (options.disabled ? " disabled" : "") + ">" + esc(label) + "</button>";
  const line = (msg, tone = "") => msg ? '<p class="cu-note ' + tone + '">' + esc(msg) + '</p>' : "";
  const check = (key, label, checked) => '<label class="cu-check"><input type="checkbox" data-field="' +
    key + '"' + (checked ? " checked" : "") + '>' + esc(label) + '</label>';
  const badge = (text, tone = "") => '<span class="cu-badge ' + tone + '">' + esc(text) + '</span>';
  const off = (test) => test ? " disabled" : "";
  const uid = () => window.crypto.randomUUID();
  const isWorking = row => ["reading","uploading","checking","queued"].includes(row.job?.status);
  const writing = r => !r.gone && r.it?.draft.state === "pending";
  const complete = r => !r.gone && r.it?.draft.state === "ready" && !!r.it.draft.text;
  const errorMsg = (res, msg) => res?.j?.error || msg;
  const help = "Check your connection and try again.";
  let current = null;
  function reset() { current?.destroy(); }

  function open(host, options = {}) {
    if (current || !host.active()) return;
    if (!Q || !Plan) {
      host.finish("", "Calendar didn’t finish loading. Refresh before uploading.");
      return;
    }
    const root = document.createElement("dialog");
    root.id = "hqCalendar";
    root.setAttribute("aria-labelledby","cuTitle");
    const back = document.activeElement;
    const day = host.valid(options.day) ? options.day : host.today();
    const defaults = () => ({ day, end:"", mode:"pace", pace:1, spread:true, voice:"general", ig:false, group:"",
      captionMode:"codex", hashtags:{} });
    let config = defaults(), rows = [], posts = host.posts(), batch = uid(), serial = 0;
    let tab = Object.hasOwn(tabs, options.tab) ? options.tab : "upload";
    let view = "edit", busy = "", intent = "", notice = "", problem = "", selection = new Set(), search = "";
    let queue, preview, result, reviewing, nowChoice, autoChoice, autoSave, poll, slots, slotKey = "", slotSequence = 0;
    let refreshTask, pollDelay = 2300, jobTimer, dirty = false, saveTask, loading = true, lastProgress = Date.now();
    const here = () => current?.root === root && host.active();
    const inShelf = () => tab === "draft" || tab === "ready";
    const bulk = () => tab === "bulk" || rows.length > 1;
    const find = key => rows.find(r => r.key === key);
    const lookup = id => library(posts).find(it => it.id === id);
    const selectable = it => it && shelfOf(it) === tab && !it.autoPending;
    const pairs = () => host.pairs(rows.find(r => r.it)?.it);
    const group = () => pairs().find(x => x.key === config.group);
    const byId = id => root.querySelector("#" + id);
    const working = () => rows.some(isWorking);
    const paused = () => rows.some(r => r.job?.status === "paused");
    const newPlan = () => posts?.autoPlan === true && rows.length > 0 && config.captionMode !== "manual" &&
      rows.every(r => r.file && !r.it && !r.transfer && !r.job);
    // Each destination's hashtags: typed here, else the set that account used last.
    const tagsValue = a => Object.hasOwn(config.hashtags, a.id) ? config.hashtags[a.id] : a.farm?.lastHashtags || "";
    function tagsPlan() {
      const out = {};
      for (const a of groupRows(group(),config.ig)) {
        const p = hashtags(tagsValue(a));
        if (!tagIssue(p)) out[a.id] = p.text;
      }
      return out;
    }
    const autoPending = () => rows.some(r => r.it?.autoPending);
    const pendingMessage = "HQ is already scheduling this upload. Follow progress in Calendar.";
    const byKey = () => "v" + (++serial);
    const sessionAbort = new AbortController();
    // Let a tall set of choices scroll naturally until its last control is
    // visible. Keep that control beside long batches without a second scrollbar.
    const sizes = window.ResizeObserver && new window.ResizeObserver(() => {
      const settings = root.querySelector(".cu-settings"), body = byId("cuBody");
      if (!here() || !settings || !body) return;
      settings.style.setProperty("--cu-stick", Math.min(0,body.clientHeight - settings.offsetHeight - 48) + "px");
    });
    function dispose(r) {
      if (r.url) URL.revokeObjectURL(r.url);
      r.url = "";
    }
    function clearRows() {
      queue?.close();
      queue = null;
      rows.forEach(dispose);
      rows = [];
      dirty = false;
      nowChoice = autoChoice = null;
      config = defaults();
      batch = uid();
      clearTimeout(autoSave);
      slotKey = ""; slots = null; slotSequence++;
      view = "edit"; intent = ""; preview = result = null;
    }
    function destroy() {
      current = null;
      sizes?.disconnect();
      sessionAbort.abort();
      clearTimeout(poll);
      clearTimeout(jobTimer);
      closeDelete();
      closePlayer();
      clearRows();
      if (root.open) root.close();
      root.remove();
      if (back?.isConnected) back.focus({ preventScroll:true });
      else if (back) host.restoreLauncher?.(back);
    }
    current = { root, destroy, here };
    // A selected file has a temporary URL. Only a verified ID is bookable.
    const previewUrl = id => host.api("posts/" + encodeURIComponent(id) + "/preview");
    const imageUrl = id => host.api("posts/" + encodeURIComponent(id) + "/poster");
    function thumbnail(r, large = false) {
      const poster = r.thumb?.poster || (r.it && imageUrl(r.it.id));
      const time = duration(r.it?.frame || r.frame || r.job?.frame);
      return '<button type="button" class="cu-thumb' + (large ? " large" : "") + '" data-do="play" data-key="' +
        esc(r.key) + '" aria-label="Play ' + esc(r.title) + '">' +
        (poster ? '<img loading="lazy" decoding="async" alt="" src="' + esc(poster) + '">' : "") +
        '<span class="cu-play" aria-hidden="true"></span>' + (time ? '<small>' + time + '</small>' : "") + '</button>';
    }
    let player;
    function closePlayer() {
      if (!player) return;
      const video = player.querySelector("video");
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (player.open) player.close();
      player.remove();
      player = null;
    }
    function play(r) {
      closePlayer();
      if (!r?.url && !r?.it) return;
      player = document.createElement("dialog");
      player.className = "cu-player";
      player.setAttribute("aria-label", r.title);
      player.innerHTML = '<header><b>' + esc(r.title) + '</b>' + button("done","×",{aria:"Close preview"}) +
        '</header><video playsinline controls preload="metadata"></video><p hidden>Preview unavailable. Check your connection or try the original file.</p>';
      root.append(player);
      player.addEventListener("cancel", e => { e.preventDefault(); closePlayer(); });
      const video = player.querySelector("video");
      video.onerror = () => { if (player?.contains(video)) player.querySelector("p").hidden = false; };
      video.src = r.url || previewUrl(r.it.id);
      player.showModal();
      video.play().catch(() => {});
    }
    // A missing legacy poster should still have a recognisable first frame.
    root.addEventListener("error", event => {
      const img = event.target, btn = img.closest?.(".cu-thumb");
      if (!btn || img.tagName !== "IMG") return;
      const r = find(btn.dataset.key), id = r?.it?.id || lookup(btn.dataset.key)?.id;
      img.remove();
      if (!id) return;
      const v = document.createElement("video");
      v.muted = v.playsInline = true;
      v.preload = "metadata";
      v.src = previewUrl(id) + "#t=0.1";
      v.setAttribute("aria-hidden", "true");
      btn.prepend(v);
    }, true);

    // Keep an unfinished batch in place when viewing a shelf. Selecting saved
    // media is explicit and never publishes, takes a lock or changes its caption.
    function shelfRow(it) {
      return { key: it.id, it, title:title(it) };
    }
    function card(it, batchSize) {
      const row = shelfRow(it), d = it.draft, key = row.key;
      const issues = [it.shortStatus === "needed" && "Needs Short", it.shortStatus === "check" && "Check video",
        it.hers && "Permission", d.state === "error" && "Check caption"].filter(Boolean);
      const info = '<article class="cu-card' + (selection.has(key) ? " selected" : "") + '">' + thumbnail(row) +
        '<div class="cu-details"><h4>' + esc(row.title) + '</h4><small>' +
        esc([it.groupLabel, date(it.readyAt)].filter(Boolean).join(" · ")) + '</small>' +
        '<p class="cu-excerpt">' + esc(d.text || (d.state === "pending" ? "Codex is writing…" : d.reason || "Needs a caption")) + '</p>';
      if (it.autoPending) return info + line("Scheduling automatically · Follow progress in Calendar.","ok") + '</div></article>';
      const select = '<label class="cu-select"><input type="checkbox" data-select="' + esc(key) + '" aria-label="Select ' +
        esc(row.title) + '"' + (selection.has(key) ? " checked" : "") + '></label>';
      return info +
        (issues.length ? '<div class="cu-flex">' + issues.map(x => badge(x,"warn")).join("") + '</div>' : "") +
        '<div class="cu-flex">' + button("open","Open",{key, aria:"Open " + row.title}) +
        (batchSize > 1 ? button("batch","Open batch (" + batchSize + ")",{key}) : "") + '</div></div>' +
        (tab === "draft" ? '<div class="cu-draft-tools">' + select +
          button("delete-draft","Delete",{key,aria:"Delete draft " + row.title}) + '</div>' : select) + '</article>';
    }
    function interrupted(t) {
      const size = t.chunks ? Math.round((t.have?.length || 0) * 100 / t.chunks) : 0;
      return '<article class="cu-transfer"><div><h4>' + esc(t.title || "Unfinished upload") + '</h4>' +
        line(size + "% uploaded · Select the same file to continue.") + '</div><div class="cu-flex">' +
        button("resume-file","Resume",{key:t.name}) + button("hide","Dismiss",{key:t.name}) + '</div></article>';
    }
    function shelfList() {
      // Do not open a cached draft while a newer date or caption is in flight.
      if (loading) return '<div class="cu-empty" role="status"><h3>Loading videos…</h3></div>';
      const all = library(posts).filter(it => shelfOf(it) === tab);
      const match = fields => fields.join(" ").toLowerCase().includes(search.trim().toLowerCase());
      const files = tab === "draft" ? transfers(posts).filter(t => match([t.title])) : [];
      const list = all.filter(it => match([title(it), it.groupLabel, it.draft.text]));
      if (!files.length && !list.length) {
        const heading = search ? "No matches" : tab === "ready" ? "Nothing in Ready yet" : "No drafts yet";
        return '<div class="cu-empty"><h3>' + heading + '</h3>' +
          (search ? button("clear-search","Clear search",{cls:"link"}) :
            line(tab === "draft" ? "Upload as draft to finish later." : "Open a draft, check its caption and choose Move to Ready.")) + '</div>';
      }
      // Searching narrows the cards, not the batch that Open batch restores.
      const sizes = new Map();
      for (const it of all) {
        const batch = it.planner?.batch;
        if (batch && !it.autoPending) sizes.set(batch,(sizes.get(batch) || 0) + 1);
      }
      return files.map(interrupted).join("") + '<div class="cu-library">' +
        list.map(it => card(it,sizes.get(it.planner?.batch))).join("") + '</div>';
    }
    function shelf() {
      return '<div class="cu-search"><input type="search" data-field="search" aria-label="Search saved videos" ' +
        'placeholder="Title, niche or caption" value="' + esc(search) + '">' +
        button("refresh","Refresh",{disabled:loading}) + '</div><div id="cuList">' + shelfList() + '</div>';
    }
    function setFrom(items, transfer) {
      const p = items[0]?.planner || transfer?.planner || {};
      const dateOK = host.valid(p.day);
      config = { ...defaults(), mode:p.mode || "pace", pace:p.pace || 1, spread:p.spread !== false,
        day:dateOK ? p.day : day, end:dateOK && p.end >= p.day ? p.end : "",
        ig:!!p.ig, voice:(items.length > 1 && p.batchVoice) || p.voice || "general", group:p.group || "",
        captionMode:p.captionMode === "manual" ? "manual" : "codex",
        hashtags:p.hashtags && typeof p.hashtags === "object" ? { ...p.hashtags } : {} };
      const together = items.length > 1 && !!p.batch && items.every(i => i.planner?.batch === p.batch) &&
        library(posts).filter(it => it.planner?.batch === p.batch).length === items.length;
      if (together || transfer) batch = p.batch || uid();
      if (items.some(it => it.planner?.group !== p.group)) config.group = "";
      if (together) items.sort((a,b) => a.planner.order - b.planner.order);
      rows = items.map(it => ({
        ...shelfRow(it), key:byKey(), voice:it.planner?.voice || it.draft.voice || "general",
        pinDay:it.planner?.pinDay || "", pinTime:it.planner?.pinTime || ""
      }));
      if (config.group && !group()) {
        notice = "The saved group changed. Choose the accounts again.";
        config.group = "";
      }
      tab = items.length > 1 ? "bulk" : "upload";
      view = "edit"; selection.clear(); search = "";
    }
    const replaceable = r => r?.job?.status === "duplicate" && !r.job.short && !r.job.id && !r.it && !r.transfer;
    function addFiles(files, transfer, replace) {
      if (!files.length || busy && !transfer || inShelf()) return;
      if (replace) {
        if (!replaceable(replace) || files.length !== 1 || intent || view !== "edit") return;
        const error = Q.validate(files[0]);
        if (error) return fail(error);
        if (!queue?.skip(replace.jobKey)) return fail("Check this upload before replacing the file.");
      }
      const additions = files.map(file => {
        const error = Q.validate(file), key = byKey();
        const r = { key, file, url:error ? "" : URL.createObjectURL(file), title:transfer?.title || Q.title(file),
          voice:config.voice, error, transfer, pinDay:transfer?.planner?.pinDay || "", pinTime:transfer?.planner?.pinTime || "" };
        if (!error) Q.thumbnail(file,sessionAbort.signal).then(thumb => {
          if (!here() || !find(key) || r.job) return;
          r.thumb = thumb; r.frame = thumb.frame;
          updateThumb(r);
        }).catch(() => {});
        return r;
      });
      if (!rows.length && !transfer && options.time && host.valid(options.day)) {
        additions[0].pinDay = config.day;
        additions[0].pinTime = options.time;
      }
      if (replace) {
        // Keep the position and creative choices. A different file gets a
        // fresh ID, preview and caption. Never carry over a companion Short.
        const {voice,pinDay,pinTime} = replace;
        dispose(replace);
        rows.splice(rows.indexOf(replace),1,Object.assign(additions[0],{voice,pinDay,pinTime}));
      } else rows.push(...additions);
      if (rows.length > 1) tab = "bulk";
      problem = ""; notice = "";
      if (rows.some(r => r.it)) scheduleSave();
      draw();
    }
    function updateThumb(r) {
      const b = root.querySelector('.cu-thumb[data-key="' + r.key + '"]');
      if (b) b.outerHTML = thumbnail(r,rows.length === 1 && !inShelf() && view === "edit");
      const short = root.querySelector('[data-short-for="' + r.key + '"]');
      if (short) short.innerHTML = shortControls(r,group());
    }
    function plannerFor(r, index, shelf) {
      const p = r.it?.planner || r.transfer?.planner;
      return { shelf:shelf || p?.shelf || "draft", voice:r.voice,
        ...(rows.length > 1 ? {batchVoice:config.voice} : {}),
        batch:rows.length > 1 ? batch : p?.batch || batch, order:rows.length > 1 ? index : p?.order || 0,
        group:config.group, day:config.day, end:config.end, mode:config.mode, pace:config.pace,
        spread:config.spread, ig:config.ig, pinDay:r.pinDay || "", pinTime:r.pinTime || "",
        captionMode:config.captionMode, hashtags:tagsPlan() };
    }
    function scheduleSave() {
      if (!rows.some(r => r.it && !r.it.autoPending)) return;
      clearTimeout(autoSave);
      dirty = true;
      autoSave = setTimeout(() => { if (!busy && here()) flush(); }, 650);
    }
    // Serialize writes per video. Don't write planner metadata during a review
    // or between the two matching reads of a booking revision.
    async function flush(shelf) {
      clearTimeout(autoSave);
      if (saveTask) await saveTask;
      if (!here()) return false;
      if (rows.some(r => r.conflictPlan)) {
        dirty = false;
        problem = "This video changed elsewhere. Reopen it from saved videos.";
        announce();
        return false;
      }
      if (!dirty && !shelf && !rows.some(r => r.saveError)) return true;
      dirty = false;
      const pending = rows.map((r,i) => {
        if (!r.it || r.gone || r.it.autoPending) return null;
        const before = r.it.planner || { version:0 }, plan = plannerFor(r,i,shelf);
        const delta = Object.fromEntries(Object.entries(plan).filter(([k,v]) => !sameValue(before[k], v)));
        if (!Object.keys(delta).length) { r.saveError = ""; return null; }
        return { r, delta, version:before.version };
      }).filter(Boolean);
      if (!pending.length) return !rows.some(r => r.saveError);
      const next = async () => {
        while (here() && pending.length) {
          const {r, delta, version} = pending.shift();
          if (r.it.autoPending) continue;
          const res = await host.post("posts/planner",{name:r.it.id,version,planner:delta}).catch(() => null);
          if (!here()) return;
          const planner = res?.s === 200 && res.j?.planner;
          if (!planner) {
            r.saveError = errorMsg(res,"Couldn’t save your choices. " + help);
            continue;
          }
          r.it.planner = planner;
          const match = lookup(r.it.id);
          if (match) match.planner = planner;
          r.saveError = "";
        }
      };
      saveTask = Promise.all([next(),next()]);
      await saveTask;
      saveTask = null;
      if (!here()) return false;
      counts(posts);
      const failure = rows.find(r => r.saveError);
      if (failure) { problem = failure.saveError; announce(); }
      return !failure && (!dirty || await flush(shelf));
    }

    function armSlots() {
      if (!here() || busy || view !== "edit" || inShelf()) return;
      const x = group();
      if (groupIssue(host,x,config.ig) || !host.valid(config.day)) return;
      const accounts = groupRows(x,config.ig).map(a => a.id), edit = rows.find(r => r.it)?.it?.id;
      const req = {kind:x.kind, pair:x.pair, accounts, day:config.day};
      if (edit && x.kind.startsWith("niche:")) req.edit = edit;
      const key = JSON.stringify(req);
      if (key === slotKey) return;
      slotKey = key; slots = null;
      const seq = ++slotSequence;
      const update = () => { if (byId("cuNext")) byId("cuNext").innerHTML = availability(); };
      update();
      host.post("calendar/slots",req).catch(() => null).then(res => {
        if (!here() || seq !== slotSequence) return;
        slots = res?.s === 200 && Array.isArray(res.j?.times) ? res.j :
          { reason:errorMsg(res,"Couldn’t load openings."), times:[], retry:true };
        update();
      });
    }
    function timeList(times) {
      return times?.map((t,i) => t ? '<span>' + platforms[i] + ' <strong>' + esc(t) + '</strong></span>' : "").join("") || "";
    }
    function availability() {
      if (!slots) return line("Checking openings…");
      const {times,day,reason,advice} = slots;
      if (!times.length) return line(reason || "No openings in the next 30 days.","warn") + button("slots","Check again");
      const picks = [0,1,2,3].map(i => times[Math.round(i * (times.length - 1) / 3)][0]);
      const first = rows[0], pinned = first?.pinTime && first.pinDay === day;
      const choice = pinned && times.find(t => t[0] === first.pinTime);
      const existing = host.existing?.(groupRows(group(),config.ig).map(a => a.id),config.day);
      return '<div class="cu-split"><b>' + (choice ? "Selected" : "Next opening") + ' · ' + esc(host.format(day)) +
        '</b><small>Irish time</small></div><div class="cu-times">' + timeList(choice || times[0]) + '</div>' +
        (rows.length === 1 ? '<div class="cu-segment compact">' + button("auto","Auto",{key:first.key,on:!first.pinTime && !first.pinDay}) +
          [...new Set(picks)].map(t => button("slot",t,{value:t,on:pinned && first.pinTime === t})).join("") + '</div>' : "") +
        (pinned && !choice ? line("That time is unavailable. Try another opening.","warn") : "") +
        (existing ? line(plural(existing,"video") + " already booked for " + host.format(config.day) + ".") : "") +
        line(advice || reason) + (slots.freeDay ? button("start","Use " + host.format(slots.freeDay),{value:slots.freeDay}) : "");
    }
    function route(x, issue) {
      if (!x) return "";
      const list = groupRows(x,config.ig);
      const immediate = rows.length === 1 && host.owner() && !issue && !autoPending();
      const priority = immediate && host.nowIssue?.(list.map(a => a.id));
      const action = !immediate ? "" : priority ? line(priority,"warn") :
        line((newPlan() ? "Post now starts the first app" : "Post now skips the schedule review. The first app starts") +
          " about 2 minutes after upload and captioning" +
          (list.length > 1 ? ", then the others follow 8 minutes apart." : "."));
      return '<div class="cu-routes">' + list.map(a => '<div><b>' +
        esc(platforms[["tiktok","instagram","youtube"].indexOf(a.platform)]) + '</b> @' + esc(a.handle) + '</div>').join("") + '</div>' +
        (!x.grouped && x.ig ? check("ig","Include Instagram @" + x.ig.handle,config.ig) : "") +
        (x.held ? line("YouTube @" + (x.ytShown || x.pair.handle) + " will wait for a phone.","warn") :
         !x.yt ? line("YouTube isn’t posting yet. This video will skip YouTube.","warn") : "") +
        (x.kind === "stock-hers" ? check("rights","I have permission to publish this footage.",config.rights) : "") +
        (issue ? line(issue.replace(/[.!?]$/,"") + ". You can still save a draft.","warn") : action);
    }
    const option = (value, label, active) => '<option value="' + esc(value) + '"' +
      (active ? " selected" : "") + '>' + esc(label) + '</option>';
    function voiceControls() {
      const selected = rows.length === 1 ? rows[0].voice : config.voice;
      const label = rows.length > 1 ? "Batch caption voice" : "Caption voice";
      const afterUpload = !rows.length || rows.some(r => !r.it);
      const manual = config.captionMode === "manual";
      return '<div class="cu-group"><h4 id="cuMode">Caption</h4><div class="cu-segment" role="group" aria-labelledby="cuMode">' +
        Object.keys(captionModes).map(m => button("captionmode",captionModes[m],{value:m,on:config.captionMode === m,
          disabled:!!busy || working() || !!intent})).join("") + '</div>' +
        (manual ? line(afterUpload ? "After upload, write the description for each video. Your hashtags go below." :
          "Write the description yourself. Your hashtags go below.") :
        '<h4 id="cuVoice">' + label + '</h4><div class="cu-segment" role="group" aria-labelledby="cuVoice">' +
        Object.keys(voices).map(v => button("voice",voices[v],{value:v,on:selected === v})).join("") + '</div>' +
        line(afterUpload ? (selected === "first" ? "After upload, Codex writes the description as you." :
          "After upload, Codex describes the video.") :
          (selected === "first" ? "Codex writes the description as you." : "Codex describes the video.")) +
          line("Codex never writes hashtags. Yours go below.")) +
        (!manual && rows.some(r => r.it?.draft.voice !== r.voice && r.it?.draft.voice) ? line("Choose Rewrite to change existing captions.") : "") + '</div>';
    }
    function hashtagControls(x) {
      const list = groupRows(x,config.ig);
      if (!list.length) return "";
      let none = true;
      const fields = list.map(a => {
        const value = tagsValue(a), p = hashtags(value), name = platforms[["tiktok","instagram","youtube"].indexOf(a.platform)];
        if (p.tags.length) none = false;
        return '<label>' + esc(name) + ' @' + esc(a.handle) + '<input data-field="hashtags" data-account="' + esc(a.id) +
          '" value="' + esc(value) + '"' + off(busy || working() || !!intent) + ' placeholder="#movieedit #scene" maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Hashtags for ' +
          esc(name) + ' @' + esc(a.handle) + '"></label>' + line(tagIssue(p) || appTagHint(p, a.platform),"warn");
      }).join("");
      return '<div class="cu-group cu-tags"><h4>Hashtags</h4>' + fields +
        line(none ? "No hashtags yet. The post goes out with the description only." :
          "The farm types these after the description. Each account starts with the ones it used last.") + '</div>';
    }
    function paceControls() {
      const mode = config.mode, custom = ![1,2,5].includes(config.pace);
      return '<div class="cu-group"><label>Batch timing<select data-field="mode">' +
        option("pace","Videos per day",mode === "pace") + option("next","Next available openings",mode === "next") +
        option("range","Spread across dates",mode === "range") + '</select></label>' +
        (mode === "pace" ? '<div class="cu-segment">' + [1,2,5].map(n => button("pace",n,{value:n,on:n === config.pace,
          aria:n + (n === 1 ? " video" : " videos") + " per day"})).join("") + button("pace","Custom",{value:"custom",on:custom}) +
          '</div>' + (custom ? '<label>Videos per day<input data-field="pace" type="number" inputmode="numeric" min="1" step="1" value="' +
          esc(config.pace || "") + '"></label>' : "") +
          line("Each video counts once across all apps.") :
          line(mode === "range" ? "Spread evenly between the two dates." : "Use the earliest openings, with no daily limit.")) +
        (mode !== "next" ? check("spread","Space videos out each day",config.spread) : "") + '</div>';
    }
    function dateField(name,label,value,min = host.today()) {
      return '<label>' + label + '<input type="date" data-field="' + name + '" min="' + esc(min) + '" value="' + esc(value) + '"></label>';
    }
    function settings(choices, x) {
      const issue = groupIssue(host,x,config.ig);
      const multi = bulk(), locked = rows.some(r => r.transfer && !r.it);
      return '<aside class="cu-settings"><div class="cu-group"><label>Account group<select data-field="group"' + off(locked) + '>' +
        option("",loading ? "Loading accounts…" : "Choose an account group",!x) + choices.map(a =>
          option(a.key, a.label + " · @" + a.tt.handle + (a.issue ? " · " + a.issue : ""), a.key === config.group)).join("") +
        '</select></label>' + (choices.length || loading ? "" : line("No matching groups. Check Accounts, then refresh.","warn")) +
        route(x,issue) + '</div>' + voiceControls() + hashtagControls(x) + (multi ? paceControls() : "") +
        '<div class="cu-group"><div class="cu-dates">' + dateField("day",multi ? "Start" : "Start date",config.day) +
        (multi ? dateField("end",config.mode === "range" ? "End" : "End (optional)",config.end,config.day) : "") + '</div>' +
        (!issue ? '<div id="cuNext" class="cu-opening" role="status">' + availability() + '</div>' : "") + '</div></aside>';
    }
    function pinControls(r, expanded = false) {
      const pin = r.pinDay || r.pinTime || r.showPin;
      return '<div class="cu-pin">' + (!pin && !expanded ? button("pin","Set date or time",{key:r.key,cls:"link"}) :
        '<div class="cu-dates">' + dateField("pinDay",expanded ? "Date (optional)" : "Date",r.pinDay,config.day) +
        '<label>TikTok time<input type="time" data-field="pinTime" max="23:40" value="' + esc(r.pinTime) + '"></label></div>' +
        (pin ? button("auto","Use automatic timing",{key:r.key,cls:"link"}) : "")) + '</div>';
    }
    // Keep batch defaults in one place. A row always names its overrides, even
    // when the controls for ordering, voice and exact timing are folded away.
    function overrides(r, i) {
      const key = r.key;
      return '<div class="cu-overrides" id="cuOptions-' + key + '"' + (r.options ? "" : " hidden") + '>' +
        '<div class="cu-flex"><label>Caption voice<select data-field="voice" aria-label="Caption voice for ' +
        esc(r.title) + '">' + Object.keys(voices).map(v => option(v,voices[v],v === r.voice)).join("") +
        '</select></label>' + button("up","↑",{key,aria:"Move " + r.title + " up",disabled:i === 0}) +
        button("down","↓",{key,aria:"Move " + r.title + " down",disabled:i === rows.length - 1}) + '</div>' +
        (!r.gone && !r.error ? pinControls(r,true) : "") + '</div>';
    }
    function caption(r) {
      const d = r.it.draft, key = r.key, mine = d.state === "manual";
      const status = writing(r) ? "Codex is writing…" : d.state === "error" ? "Caption needs attention" :
        mine ? "Yours to write" : d.source === "manual" ? "Edited" : "Codex" + (d.frames ? " · " + plural(d.frames,"frame") : "");
      return '<div class="cu-caption"><div class="cu-split"><b>Description</b><small>' + esc(status) + '</small></div>' +
        (d.state === "error" ? line(d.reason || "Try Rewrite or enter your own caption.","warn") : "") +
        (mine && !r.edit ? line("Write the description for this video. The hashtags come from the Hashtags box.") : "") +
        (r.edit ? '<textarea data-field="caption" rows="4" maxlength="2200" aria-label="Description">' + esc(r.edit.text) + '</textarea>' +
          (r.conflict ? line("This changed elsewhere. Latest saved copy is shown below.","warn") +
            '<p class="cu-copy">' + esc(d.text) + '</p>' : "") +
          '<div class="cu-flex">' + button("save",r.conflict ? "Save my version" : "Save caption",{key,cls:"solid"}) +
          button("cancel-edit","Cancel",{key}) + '</div>' :
          (d.text ? '<p class="cu-copy">' + esc(d.text) + '</p>' : "") +
          '<div class="cu-flex">' + button("edit", d.text ? "Edit" : mine ? "Write the description" : "Write my own",{key,cls:mine ? "solid" : ""}) +
          button("rewrite",mine ? "Ask Codex" : "Rewrite",{key,disabled:writing(r) && r.voice === d.voice && !r.delayed}) +
          (d.undo ? button("undo","Undo",{key}) : "") + '</div>') +
        (d.studioCheck ? line("Check special characters before posting.","warn") : "") +
        (r.repeat ? line("Similar caption in this batch. Check it or choose Rewrite.","warn") : "") + '</div>';
    }
    function shortControls(r, destination) {
      const it = r.it, f = it?.frame || r.frame;
      if (it?.shortStatus === "attached") return line("YouTube Short attached.","ok");
      const skip = destination && !destination.yt && !destination.held;
      if (it?.shortStatus === "check") return skip ? "" : line("Video verification incomplete. Refresh before scheduling.","warn");
      const must = it ? it.shortStatus === "needed" :
        f && (Math.abs(f.width * 16 / (9 * f.height) - 1) > 0.005 || f.seconds > 180);
      if (!must && !r.shortFile) return "";
      return '<div class="cu-short">' + line(r.shortFile ? r.shortFile.name :
        skip ? "Optional · Add a Short for later." : "YouTube needs a 9:16 Short with audio, up to 3 minutes.", skip ? "" : "warn") +
        (it && !it.canAddShort ? "" : button("short",r.shortFile ? "Change Short" : "Add Short",{key:r.key})) + '</div>';
    }
    function duplicateShort(r) {
      return replaceable(r) && r.job.sha256 && library(posts).find(it => it.shortSha256 === r.job.sha256);
    }
    function uploadIssue(r) {
      const owner = duplicateShort(r);
      return owner ? "Already attached as the YouTube Short for “" + title(owner) + "” in " + tabs[shelfOf(owner)] + "." :
        r.job?.error || r.error || "Check this video.";
    }
    function transferState(r) {
      const j = r.job;
      if (!j || j.status === "saved") return "";
      const label = {queued:"Queued",reading:"Checking file",uploading:"Uploading",checking:"Verifying",paused:"Paused",
        duplicate:"Already uploaded",uncertain:"Checking required",error:"Upload interrupted",skipped:"Skipped"}[j.status];
      return '<div class="cu-transfer-state"><b>' + (j.short ? "Short · " : "") + label +
        (isWorking(r) ? ' · ' + j.progress + '%</b><progress value="' + j.progress + '" max="100"></progress>' : '</b>') +
        line(j.error && uploadIssue(r),"warn") + '<div class="cu-flex">' +
        (["reading","queued","uploading"].includes(j.status) ? button("pause","Pause",{key:r.key}) :
          j.status === "paused" ? button("resume","Resume",{key:r.key}) :
          replaceable(r) ? (duplicateShort(r) ? "" : button("locate","Find saved video",{key:r.key})) +
            button("replace","Choose another video",{key:r.key}) :
          ["error","uncertain"].includes(j.status) ? button("retry", j.status === "uncertain" ? "Check save" :
            needsFile(j) ? "Retry with original file" : "Retry",{key:r.key}) : "") +
        '</div></div>';
    }
    const needsFile = job => !job.short && !job.id && ["mismatch","file"].includes(job.code);

    function videoRow(r, i, destination) {
      if (r.it?.autoPending) return card(r.it) + (r.edit ?
        '<p class="cu-copy">' + esc(r.edit.text) + '</p>' + button("cancel-edit","Discard unsaved edit",{key:r.key}) : "");
      const key = r.key, multi = rows.length > 1, locked = busy || working() || intent;
      const size = r.file?.size;
      const meta = [r.it ? tabs[shelfOf(r.it)] : size && (size < 1048576 ? Math.ceil(size / 1024) + " KB" : (size / 1048576).toFixed(1) + " MB"),
        r.it?.groupLabel, multi && r.voice !== config.voice && voices[r.voice],
        multi && r.pinDay && host.format(r.pinDay), multi && r.pinTime, r.gone && "Check Calendar"].filter(Boolean).join(" · ");
      return '<article class="cu-row" data-row="' + key + '" tabindex="-1"><div class="cu-row-head">' + thumbnail(r,!multi) +
        '<div class="cu-details">' + (multi ? '<small>Video ' + (i + 1) + '</small>' : "") +
        (r.file && !r.job && !r.transfer && !r.error ?
          '<input class="cu-name" data-field="title" aria-label="Video title" maxlength="80" value="' + esc(r.title) + '">' :
          '<h4>' + esc(r.title) + '</h4>') +
        '<small>' + esc(meta) + '</small>' +
        (!locked ? '<div class="cu-flex">' + (multi ?
          button("options","Options",{key,controls:"cuOptions-" + key,expanded:r.options,aria:"Options for " + r.title}) : "") +
          button("remove",r.it ? "Set aside" : "Remove",{key,cls:"link",aria:(r.it ? "Set aside " : "Remove ") + r.title}) + '</div>' : "") +
        '</div></div>' + (multi && !locked ? overrides(r,i) : "") + transferState(r) + line(r.error || r.saveError,"warn") +
        (!locked && !r.gone && !r.error ? '<div data-short-for="' + key + '">' + shortControls(r,destination) + '</div>' + (multi ? "" : pinControls(r)) : "") +
        (r.it && !r.gone ? caption(r) : "") + '</article>';
    }
    // Surface repeated wording even when the hashtags or punctuation differ.
    // Manual captions take precedence, regardless of their position.
    function markSimilar() {
      const observed = new Set(), manual = r => r.it?.draft.source === "manual";
      for (const r of [...rows].sort((a,b) => Number(manual(b)) - Number(manual(a)))) {
        r.repeat = false;
        if (!complete(r)) continue;
        const words = r.it.draft.text.toLowerCase().replace(/#\S+/gu,"").replace(/[’']/gu,"").match(/[\p{L}\d]+/gu);
        if (!words?.length) continue;
        const line = words.join(" "), opening = words.length >= 5 && words.slice(0,4).join(" ");
        r.repeat = observed.has(line) || !!opening && observed.has(opening);
        observed.add(line);
        if (opening) observed.add(opening);
      }
    }
    const similar = () => rows.filter(r => r.repeat && !r.issue && complete(r) && r.it.draft.source === "codex");
    function editor() {
      const choices = pairs(), destination = choices.find(a => a.key === config.group);
      const multi = tab === "bulk";
      const all = rows.length, done = rows.filter(r => r.it || r.job?.id).length;
      const locked = working() || !!intent;
      const writingCount = rows.filter(writing).length;
      markSimilar();
      const drop = '<button type="button" class="cu-drop" data-do="choose">' +
        '<svg width="37" height="37" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
        '<path d="M18 23V5M11 12l7-7 7 7M5 22v6a3 3 0 003 3h20a3 3 0 003-3v-6"/></svg>' +
        '<b>' + (multi ? "Choose videos" : "Choose one or more videos") + '</b><span>or drop videos here</span>' +
        '<small>MP4 or MOV · 200 MB each</small></button>';
      return '<div class="cu-layout"><div class="cu-media">' +
        (!all ? drop :
          '<div class="cu-split"><b>' + plural(all,"video") + '</b>' + (locked ? '<small>' + done + ' of ' + all + ' saved</small>' :
            button("choose","+ Add more",{cls:"link"})) + '</div>' +
          (writingCount ? line("Codex is writing " + plural(writingCount,"caption") + "…") : "") +
          '<div id="cuRows">' + rows.map((r,i) => videoRow(r,i,destination)).join("") + '</div>') +
        '</div>' + settings(choices,destination) + '</div>';
    }
    const forId = id => rows.find(r => r.it?.id === id);
    function reviewRow(plan) {
      const r = forId(plan.id);
      if (!r) return "";
      const issue = plan.reason || (plan.status === "skipped" ? "Not submitted" : "");
      const status = plan.status === "booked" ? badge("Booked","ok") : plan.status === "uncertain" ? badge("Check Calendar","warn") :
        issue || !plan.ok ? badge("Needs attention","warn") : "";
      return '<article class="cu-review-row">' + thumbnail(r) + '<div class="cu-details"><div class="cu-split"><h4>' +
        esc(r.title) + '</h4>' + status + '</div>' +
        (plan.day && plan.times?.length ?
          '<b>' + esc(host.format(plan.day)) + '</b><div class="cu-times">' + timeList(plan.times) + '</div>' : "") +
        (plan.held && plan.ok ? line("YouTube waits for a phone.") : "") +
        (issue ? line(issue,"warn") : line(plan.advice) + (plan.warnings || []).map(x => line(x,"warn")).join("")) +
        '<p class="cu-copy">' + esc(r.it.draft.text) + '</p>' + (r.repeat ? line("Similar caption in this batch.","warn") : "") +
        (r.it.draft.studioCheck ? line("Check special characters before posting.","warn") : "") +
        (!result && !busy ? button("adjust","Edit video",{key:r.key,cls:"link",aria:"Edit video " + r.title}) : "") + '</div></article>';
    }
    function scheduleDates(report) {
      const days = report.rows.filter(r => report === result ? r.status === "booked" : r.ok).map(r => r.day).sort();
      const first = days[0], last = days[days.length - 1];
      return {first, range:first ? host.format(first) + (last !== first ? " – " + host.format(last) : "") : ""};
    }
    function review() {
      const report = result || preview;
      const n = result ? report.booked : report.placed;
      const total = rows.length, rest = total - n;
      const verb = result ? (result.uncertain ? " confirmed" : " scheduled") : "";
      const {range} = scheduleDates(report);
      const other = rows.filter(r => !report.rows.some(p => p.id === r.it?.id));
      // Surface a missing receipt or failed upload before a long list of
      // successes. Preserve the plan's actual order for the Schedule action.
      const ready = p => result ? p.status === "booked" : p.ok;
      const attention = report.rows.filter(p => !ready(p)).map(reviewRow).join("") +
        other.map(r => '<article class="cu-review-row">' + (r.url || r.it ? thumbnail(r) : "") +
          '<div class="cu-details"><h4>' + esc(r.title) + '</h4>' +
          line(duplicateShort(r) ? uploadIssue(r) : r.issue || uploadIssue(r),"warn") +
          (!result && !busy ? button("adjust","Edit video",{key:r.key,cls:"link",aria:"Edit video " + r.title}) : "") + '</div></article>').join("");
      const first = report.rows.find(p => p.ok);
      const flagged = result || busy ? 0 : similar().length;
      const route = first?.accounts.map((id,i) => platforms[["tiktok","instagram","youtube"].indexOf(id.split(":")[0])] + " @" + first.handles[i]).join(" · ");
      return '<section class="cu-summary"><h3>' + (rest ? n + " of " : "") + plural(total,"video") + verb +
        ' · ' + plural(report.posts,"post") + '</h3>' + (range ? line(range + " · Irish time") : "") +
        (route ? line(route) : "") +
        (flagged ? line("Similar captions found. Rewriting keeps your manual edits.","warn") +
          button("vary","Rewrite " + plural(flagged,"similar caption")) : "") +
        (report.uncertain ? line("A receipt is missing. Check Calendar before retrying. No further requests were sent.","warn") : "") +
        (rest && !report.uncertain ? line(plural(rest,"video") + " unscheduled. Check below.","warn") : "") +
        (!result && report.finishBy ? line("Estimated finish · " + host.format(report.finishBy)) +
          button("extend","Extend to " + host.format(report.finishBy) + " and review",{value:report.finishBy}) : "") +
        (!result && n ? line("Choose Schedule to confirm these times. Existing bookings stay in place.") : "") + '</section>' +
        '<div class="cu-review">' + attention + report.rows.filter(ready).map(reviewRow).join("") + '</div>';
    }
    // Only the caption job lives on after closing. A transfer, an unsaved
    // change or a pending Post now still needs the original tab.
    function canFinishLater() {
      return intent === "plan" && view === "edit" && !inShelf() && !autoPending() && !busy && !loading && !dirty && !saveTask &&
        rows.some(writing) && rows.every(r => saved(r.it) && !r.gone && !r.error && !r.edit &&
          !r.conflictPlan && !r.saveError && !r.shortFile && (!r.job || r.job.status === "saved"));
    }
    function backgroundNotice() {
      const shelves = new Set(rows.map(r => shelfOf(r.it)));
      const location = shelves.size > 1 ? "Saved in Drafts and Ready" :
        shelves.has("draft") ? "Saved to Drafts" : "Saved in Ready";
      return location + ". Codex keeps writing if you close. Review before scheduling.";
    }
    function actions() {
      if (busy) return '<div class="cu-progress" role="status"><b id="cuProgress">' + esc(busy) + '</b></div>' +
        (reviewing ? button("stop-review","Stop review") : intent === "auto" ? button("stop","Stop planning") : "");
      if (view === "result") return (result.booked < rows.length && !result.uncertain ?
        button("fix","Review remaining") : "") + button("finish","View Calendar",{cls:"solid"});
      if (view === "review") return button("back","Back to edit") +
        button("book","Schedule " + plural(preview.placed,"video") + " · " + plural(preview.posts,"post"),
          {cls:"solid",disabled:!preview.placed});
      if (inShelf()) return (rows.length ? button("return","Back to current videos",{disabled:loading}) : "") +
        (selection.size ? button("clear-selection","Clear selection",{cls:"link",disabled:loading}) +
          button("use","Use " + plural(selection.size,"video"),{cls:"solid",disabled:loading}) : "");
      if (canFinishLater()) return button("stop","Edit now") + button("later","Finish later",{cls:"solid"});
      if (intent === "auto") return button("stop","Stop planning");
      if (intent || working()) return (intent && intent !== "draft" ?
        button("stop",intent === "now" ? "Stop Post now" : "Stop planning") : "") +
        '<small>' + (working() ? "Keep this tab open during upload." : "Waiting for captions…") + '</small>';
      const hasNew = !rows.length || rows.some(r => !r.it), x = group(), n = rows.length;
      const blocked = !n || loading || autoPending() || rows.some(r => r.edit) ||
        (hasNew && (!x || (!posts?.libraryCaptions && config.captionMode !== "manual")));
      const single = n === 1 && rows[0].it;
      const cannotPlan = blocked || !!groupIssue(host,x,config.ig) || (x?.kind === "stock-hers" && !config.rights) ||
        (single && (rows[0].gone || single.draft.state === "error" ||
          ((x.yt || x.held) && ["needed","check"].includes(single.shortStatus))));
      return (hasNew ? button("draft","Upload as draft",{disabled:blocked}) :
        rows.some(r => shelfOf(r.it) === "ready") ? button("draft","Move to Drafts",{disabled:blocked}) : "") +
        (!hasNew && rows.some(r => shelfOf(r.it) === "draft") ?
          button("ready","Move to Ready",{disabled:blocked || !rows.every(complete)}) : "") +
        (host.owner() && n === 1 ? button("now","Post now",{disabled:cannotPlan ||
          !!host.nowIssue?.(groupRows(x,config.ig).map(a => a.id))}) : "") +
        button("plan",hasNew ? "Upload & plan" : "Review schedule",{cls:"solid",disabled:cannotPlan,describe:newPlan()});
    }
    function announce() {
      const el = byId("cuNotice");
      if (!el) return;
      const duplicate = view === "edit" && !inShelf() && rows.find(replaceable);
      let message = canFinishLater() ? backgroundNotice() : notice;
      if (view === "edit" && !inShelf()) {
        if (intent === "auto") message = "Keep this tab open until HQ accepts the upload for automatic scheduling.";
        else if (autoPending()) message = pendingMessage;
        else if (!intent && !busy && newPlan()) message =
          "Codex writes captions and HQ schedules automatically. Keep this tab open until HQ confirms.";
        else if (!intent && !busy && posts?.autoPlan && !message && rows.some(r => !r.it))
          message = "You’ll review captions and times before scheduling.";
      }
      if (problem) message = problem + (newPlan() && !inShelf() && !busy && !intent ? " " + message : "");
      el.innerHTML = line(message, problem ? "warn" : "ok") +
        (problem && !inShelf() && !busy && !working() ? (duplicate ? button("inspect","Check duplicate",{key:duplicate.key,cls:"link"}) :
          !intent ? button("refresh","Refresh",{cls:"link"}) : "") : "");
      el.hidden = !message;
    }
    function progress(text) {
      busy = text;
      if (byId("cuProgress")) byId("cuProgress").textContent = text;
      else draw();
    }
    function draw(top = false) {
      if (!here()) return;
      const el = document.activeElement;
      const active = el && root.contains(el) && !player?.contains(el) && el.dataset;
      const row = active && el.closest("[data-row]")?.dataset.row;
      const selection = active && typeof el.selectionStart === "number" && [el.selectionStart,el.selectionEnd];
      // In a shallow phone viewport the dialog itself scrolls, including its
      // header and actions. Reuse the current scroller across a redraw.
      const body = byId("cuBody");
      const scroller = root.scrollTop && window.getComputedStyle(body).overflowY === "visible" ? root : body;
      const scroll = scroller.scrollTop;
      byId("cuTitle").textContent = view === "review" ? "Review schedule" : view === "result" ? "Booking summary" : "New post";
      byId("cuWhen").textContent = view === "edit" && !inShelf() && host.valid(config.day) ?
        "From " + host.format(config.day) : "";
      byId("cuTabs").hidden = view !== "edit";
      byId("cuTabs").innerHTML = Object.entries(tabs).map(([v,label]) =>
        button("tab",label + (v === "draft" || v === "ready" ? " " + count(posts,v) : ""),
          {value:v,on:tab === v,disabled:!!busy || working() || !!intent})).join("");
      byId("cuClose").disabled = !!busy;
      const form = byId("cuFields");
      form.disabled = !!busy;
      form.innerHTML = view !== "edit" ? review() : inShelf() ? shelf() : editor();
      sizes?.disconnect();
      if (sizes && rows.length > 1 && view === "edit" && !inShelf()) {
        sizes.observe(byId("cuBody"));
        sizes.observe(form.querySelector(".cu-settings"));
      }
      if (working() || intent || !inShelf() && autoPending()) {
        form.querySelectorAll("input,select,textarea,button").forEach(control => {
          if (!["pause","resume","retry","play","cancel-edit"].includes(control.dataset.do)) control.disabled = true;
        });
      }
      byId("cuActions").innerHTML = actions();
      announce();
      if (top && root.open && !busy) {
        const target = view === "edit" ? root.querySelector('#cuTabs [aria-pressed="true"]') : byId("cuTitle");
        target?.focus({preventScroll:true});
      } else if (active && !top) {
        const parent = row ? form.querySelector('[data-row="' + row + '"]') : root;
        const match = parent && Array.from(parent.querySelectorAll("button,input,select,textarea")).find(e =>
          ["do","field","value","key","select"].every(k => active[k] === e.dataset[k]) && e.tagName === el.tagName);
        if (match && !match.disabled) {
          match.focus({preventScroll:true});
          if (selection) match.setSelectionRange(...selection);
        } else if (parent && ["up","down"].includes(active.do)) {
          parent.querySelector('[data-do="options"]')?.focus({preventScroll:true});
        }
      }
      scroller.scrollTop = top ? 0 : scroll;
      armSlots();
    }

    // Refresh saved media in a single read for a whole batch. Never let a
    // delayed poll replace a caption being edited or roll back a planner save.
    async function refresh(farm = false) {
      if (refreshTask) await refreshTask;
      if (!here()) return false;
      const before = new Map(rows.filter(r => r.it).map(r => [r.it.id,r.it.draft.version]));
      const request = host.refresh(farm).catch(() => null);
      refreshTask = request;
      const data = await request;
      if (refreshTask === request) refreshTask = null;
      if (!here()) return false;
      loading = false;
      if (!data) {
        problem = "Couldn’t refresh saved videos. " + help;
        return false;
      }
      posts = data;
      if (problem === pendingMessage && !library(posts).some(it => it.autoPending)) problem = "";
      // Preserve choices hidden by a search, but not videos moved or booked
      // elsewhere while this shelf was open.
      if (inShelf() && selection.size) {
        const available = new Set(library(posts).filter(selectable).map(it => it.id));
        for (const id of selection) if (!available.has(id)) selection.delete(id);
      }
      for (const r of rows) {
        const id = r.it?.id || r.job?.id;
        if (!id) continue;
        const it = lookup(id);
        if (!it || r.it && it.sha256 !== r.it.sha256 || !r.it && r.job.sha256 !== it.sha256) {
          r.gone = true;
          r.error = "Can’t find this upload. Check Calendar and refresh before retrying.";
          continue;
        }
        if (r.it) {
          if (before.get(id) !== r.it.draft.version) it.draft = r.it.draft;
          if (r.it.planner?.version > it.planner?.version) it.planner = r.it.planner;
          else if (r.it.planner?.version !== it.planner?.version) {
            r.saveError = "This video changed elsewhere. Reopen it from saved videos.";
            r.conflictPlan = true;
          }
        }
        r.it = it;
        if (r.gone) { r.gone = false; r.error = ""; }
        r.delayed = writing(r) && Date.now() - it.draft.updatedAt > 240000;
        if (r.job?.status === "saved") { r.shortFile = null; r.error = ""; }
      }
      return true;
    }
    async function readCaptions() {
      if (!host.captions) return refresh();
      const waiting = inShelf() ? library(posts).filter(it => it.draft.state === "pending") : rows.filter(writing).map(r => r.it);
      const origin = posts;
      for (let i=0; i<waiting.length; i+=50) {
        const group = waiting.slice(i,i+50), versions = group.map(it => it.draft.version);
        const updates = await host.captions(group.map(it => it.id)).catch(() => null);
        if (!here() || busy || origin !== posts || view !== "edit") return false;
        if (!Array.isArray(updates) || updates.length !== group.length) return refresh();
        for (const [k,it] of group.entries()) {
          const entry = updates[k];
          if (entry?.name !== it.id || !entry.draft) return refresh();
          if (it.draft.version !== versions[k]) continue;
          it.draft = entry.draft;
          const row = forId(it.id);
          if (row && row.it === it) row.delayed = writing(row) && Date.now() - it.draft.updatedAt > 240000;
        }
      }
      return true;
    }
    function pollLater() {
      clearTimeout(poll);
      // Caption-only replies cannot tell us when an automatic booking finishes.
      const automatic = inShelf() && library(posts).some(it => it.autoPending && shelfOf(it) === tab);
      const pending = inShelf() ? library(posts).some(it => it.draft.state === "pending") : rows.some(writing);
      if (!here() || view !== "edit" || (!pending && !automatic)) return;
      poll = setTimeout(async () => {
        if (!here() || view !== "edit" || intent === "auto") return;
        if (document.hidden || busy || working() || saveTask || dirty || rows.some(r => r.edit)) return pollLater();
        const old = rows.filter(writing).length;
        const ok = automatic ? await refresh() : await readCaptions();
        if (!here() || view !== "edit" || busy || intent === "auto") return;
        const left = rows.filter(writing).length;
        pollDelay = left < old ? 2600 : Math.min(pollDelay + 1400, 13000);
        if (left < old) lastProgress = Date.now();
        const stalled = rows.some(r => r.delayed) && (intent !== "plan" || Date.now() - lastProgress > 240000);
        const changed = rows.find(r => r.gone || r.conflictPlan);
        if (!ok || stalled || changed) {
          intent = "";
          if (changed) problem = changed.error || changed.saveError;
          else if (stalled) problem = "Codex is taking longer than usual. Edit the caption or try Rewrite.";
        }
        if (intent && !left) return proceed();
        if (inShelf() || left !== old || !ok || !intent) draw();
        pollLater();
      },automatic ? Math.max(pollDelay,10000) : pollDelay);
    }
    function showShelf(name, message) {
      clearRows();
      selection.clear(); tab = name; search = "";
      notice = message || ""; problem = ""; busy = "";
      counts(posts);
      draw(true); pollLater();
    }
    // A user-requested rewrite invalidates the preview, never confirms it.
    // Each request uses its reviewed version so another editor's changes win.
    async function varyCaptions() {
      if (view !== "review" || !preview || result || busy || saveTask || dirty) return;
      const pending = similar().map(r => ({name:r.it.id,action:"rewrite",voice:r.voice,version:r.it.draft.version}));
      const total = pending.length;
      if (!total) return;
      view = "edit"; preview = null;
      let done = 0, failed = false;
      busy = "Requesting new captions…"; draw(true);
      const next = async () => {
        while (here() && pending.length) {
          const body = pending.shift();
          const res = await host.post("posts/caption",body).catch(() => null);
          if (!here()) return;
          if (res?.s !== 200 || res.j?.name !== body.name || !res.j.draft) failed = true;
          progress("Requesting new captions · " + (++done) + " of " + total);
        }
      };
      await Promise.all([next(),next()]);
      if (!here()) return;
      const refreshed = await refresh();
      if (!here()) return;
      if (!refreshed) return fail(problem);
      busy = "";
      if (failed || rows.some(r => r.gone || r.conflictPlan)) return fail("Some captions changed or couldn’t be rewritten. Check the latest versions before scheduling.");
      intent = "plan"; lastProgress = Date.now(); pollDelay = 2200;
      if (!rows.some(writing)) return proceed();
      draw(); pollLater();
    }
    async function updateCaption(r, action) {
      const d = r.it.draft, edit = r.edit;
      if (action === "save" && !edit?.text.trim()) { problem = "Write a caption before saving."; announce(); return; }
      const body = { name:r.it.id, action, version:edit?.version || d.version };
      if (action === "rewrite") body.voice = r.voice;
      if (action === "save") body.caption = edit.text.trim();
      progress("Saving caption…");
      const res = await host.post("posts/caption",body).catch(() => null);
      if (!here()) return;
      if (res?.s === 200 && res.j?.name === body.name && res.j.draft) {
        r.it.draft = res.j.draft;
        r.edit = null; r.conflict = false; r.delayed = false;
        if (action === "undo" && r.it.draft.voice) {
          r.voice = r.it.draft.voice;
          if (rows.length === 1) config.voice = r.voice;
        }
        scheduleSave();
        notice = action === "rewrite" ? "" : "Caption saved.";
      } else {
        problem = errorMsg(res,"Couldn’t save your caption. " + help);
        if (res?.s === 409 && await refresh() && edit && !r.gone) {
          r.conflict = true;
          edit.version = r.it.draft.version;
        }
      }
      busy = ""; draw(); pollDelay = 2300; pollLater();
    }
    function ensureQueue() {
      if (queue) return queue;
      queue = Q.create({active:here,concurrency:2,autoBatch:()=>intent === "auto" && autoChoice?.batch,onChange(job) {
        const r = rows.find(row => row.jobKey === job.key);
        if (!r || !here()) return;
        if (job.code === "access" && host.accessLost) return host.accessLost({upload:true});
        r.job = job;
        if (!jobTimer) jobTimer = setTimeout(() => { jobTimer = null; draw(); },120);
      }});
      return queue;
    }
    function enqueue(r, i, x) {
      const q = ensureQueue(), t = r.transfer;
      r.jobKey = byKey();
      const p = t ? {transfer:t.name, revision:t.revision, sha256:t.sha256, kind:t.kind, planner:t.planner} :
        r.it ? {id:r.it.id, sha256:r.it.sha256} : {kind:x.kind, planner:plannerFor(r,i)};
      if (!q.add({key:r.jobKey,title:r.title,file:r.it ? undefined : r.file,shortFile:r.shortFile, ...p})) {
        r.error = "Couldn’t start the upload. Check your login and refresh.";
      }
    }
    let watch = 0;
    async function drain() {
      const token = ++watch;
      draw();
      await queue.idle();
      if (token !== watch || !here() || working()) return;
      if (paused()) {
        intent = ""; await refresh(); draw(); pollLater(); return;
      }
      progress("Checking saved videos…");
      const ok = await refresh(intent === "auto");
      if (!here() || token !== watch) return;
      busy = "";
      if (!ok) {
        if (intent === "auto") return fail("HQ couldn’t verify the upload. Check Drafts before scheduling.");
        intent = ""; draw(); return;
      }
      const savedCount = rows.filter(r => r.it && !r.gone).length;
      const incomplete = rows.some(r => !r.it || r.gone || r.job && r.job.status !== "saved");
      if (incomplete) {
        if (intent !== "plan" || !savedCount) intent = "";
        problem = savedCount + " of " + plural(rows.length,"video") + " saved. Check the highlighted uploads.";
      } else { problem = ""; notice = plural(savedCount,"video") + " saved."; }
      if (intent === "auto") return submitAuto();
      if (intent === "draft") {
        const draftCount = rows.filter(r => r.it && shelfOf(r.it) === "draft").length;
        return showShelf("draft", "Saved to Drafts · " + plural(draftCount,"video") + "." +
          (savedCount > draftCount ? " Still in Ready · " + plural(savedCount - draftCount,"video") + "." : " You can close now and review captions here later."));
      }
      if (intent && !rows.some(writing)) return proceed();
      draw(); pollDelay = 2200; pollLater();
    }
    async function start(action) {
      const x = group();
      if (!rows.length || rows.some(r => r.edit)) return;
      if (autoPending()) return fail(pendingMessage);
      const media = rows[0].it;
      nowChoice = action === "now" ? {
        caption:complete(rows[0]) ? media.draft.version : "",
        request:writing(rows[0]) ? media.draft.version : "",
        accounts:groupRows(x,config.ig).map(a => [a.id,a.handle,a.farm.phone])
      } : null;
      const add = rows.some(r => !r.it);
      if (add && !x) { problem = "Choose an account group first."; return draw(); }
      if (action === "plan" && (!host.valid(config.day) || bulk() && (
          config.end && (!host.valid(config.end) || config.end < config.day) ||
          config.mode === "range" && !config.end || config.mode === "pace" && (!Number.isSafeInteger(config.pace) || config.pace < 1)))) {
        problem = "Check your dates and videos per day."; return draw();
      }
      if (rows.some(r => r.conflictPlan)) { problem = "Reopen the updated video in Drafts or Ready."; return draw(); }
      if (action === "plan" && newPlan()) {
        const issue = groupIssue(host,x,config.ig);
        if (issue) return fail(issue);
        if (x.kind === "stock-hers" && !config.rights) return fail("Confirm permission for this footage.");
        action = "auto";
        // After setting a saved clip aside, never reuse its original batch.
        batch = uid();
        const targets = groupRows(x,config.ig);
        autoChoice = {batch, bulk:bulk(), group:config.group, photoConsent:!!config.rights,
          accounts:targets.map(a => a.id), handles:targets.map(a => a.handle), phones:targets.map(a => a.farm.phone),
          plans:rows.map((r,i) => plannerFor(r,i))};
      }
      const shelf = !add && ["draft","ready"].includes(action) ? action : "";
      progress("Saving choices…");
      const ok = await flush(shelf);
      if (!here()) return;
      busy = "";
      if (!ok) return draw();
      if (shelf) return showShelf(shelf,"Saved to " + tabs[shelf] + " · " + plural(rows.length,"video") + ". Open to play or schedule.");
      intent = action;
      lastProgress = Date.now();
      if (add) {
        rows.forEach((r,i) => { if (!r.it && !r.job && !r.error) enqueue(r,i,x); });
        if (queue) return drain();
        intent = ""; problem = "Check the selected files before uploading."; return draw();
      }
      if (rows.some(writing)) { draw(); pollLater(); return; }
      return proceed();
    }

    function eligible(r, x) {
      if (!r.it || r.error || r.gone) return r.error || r.job?.error || "Finish uploading this video first.";
      if (r.conflictPlan || r.saveError) return r.saveError || "Reopen the updated video.";
      if (!complete(r)) return r.it.draft.state === "manual" ? "Write the description first." : "Write a caption or choose Rewrite.";
      const tagged = groupRows(x,config.ig).find(a => tagIssue(hashtags(tagsValue(a))));
      if (tagged) return "Check the hashtags for @" + tagged.handle + ".";
      const long = groupRows(x,config.ig).find(a => {
        const tags = hashtags(tagsValue(a)).text, words = String(r.it.draft.text || "").trim();
        return tags && [...words].length + (words ? 2 : 0) + [...tags].length > (CAPTION_LIMIT[a.platform] || 2200);
      });
      if (long) return "The description and hashtags for @" + long.handle + " are over " + (CAPTION_LIMIT[long.platform] || 2200) +
        " characters together. Shorten the description or use fewer hashtags.";
      if (r.it.hers && !config.rights) return "Confirm permission for this footage.";
      if (!host.pairs(r.it).some(a => a.key === x.key)) return "Choose a matching account group.";
      if (x.held || x.yt) {
        if (r.it.shortStatus === "needed") return "Add a 9:16 Short with audio for YouTube.";
        if (!["original","attached"].includes(r.it.shortStatus)) return "Check the video for YouTube before scheduling.";
      }
      return "";
    }
    function planItem(r,x) {
      const list = groupRows(x,config.ig);
      return {id:r.it.id, kind:x.kind, accounts:list.map(a => a.id), pair:x.pair, phones:list.map(a => a.farm.phone),
        handles:list.map(a => a.handle), captionVersion:r.it.draft.version, day:r.pinDay, time:r.pinTime,
        photoConsent:!!(r.it.hers && config.rights)};
    }
    function fail(msg) {
      busy = ""; intent = ""; problem = msg || help;
      draw(); pollLater();
    }
    // Bind the original click to these exact uploads and destinations. A fresh
    // read may already show a Codex answer or its one automatic retry.
    async function submitAuto() {
      const {plans,...request} = autoChoice;
      const x = group(), targets = groupRows(x,config.ig);
      if (autoPending()) return fail(pendingMessage);
      if (posts.autoPlan !== true || groupIssue(host,x,config.ig) || request.group !== config.group ||
          request.photoConsent !== !!config.rights || targets.length !== request.accounts.length ||
          targets.some((a,i) => a.id !== request.accounts[i] || a.handle !== request.handles[i] ||
            a.farm.phone !== request.phones[i]))
        return fail("HQ couldn’t verify the selected accounts. Check your drafts before scheduling.");
      const changed = "The upload or its choices changed. Review your drafts before scheduling.";
      if (request.batch !== batch || request.bulk !== bulk() || plans.length !== rows.length) return fail(changed);
      request.items = [];
      for (const [i,r] of rows.entries()) {
        const {it,job} = r, plan = it.planner, draft = it.draft;
        const original = draft.retryOf || draft.answered || (draft.state === "pending" && draft.version);
        if (job?.autoBatch !== batch || job.id !== it.id || job.transfer !== it.id || job.sha256 !== it.sha256 ||
            (job.shortSha256 || "") !== (it.shortSha256 || "") || !host.pairs(it).some(pair=>pair.key === request.group) ||
            plan?.version !== 1 || job.planner?.version !== plan.version || plan.time ||
            Object.entries(plans[i]).some(([key,value]) => JSON.stringify(plan[key]) !== JSON.stringify(value) ||
              JSON.stringify(job.planner[key]) !== JSON.stringify(value)) ||
            !original || (job.captionRequest && job.captionRequest !== original) || draft.voice !== plan.voice ||
            draft.undo || (draft.state === "ready" && draft.source !== "codex")) return fail(changed);
        request.items.push({name:it.id,sha256:it.sha256,captionRequest:job.captionRequest || original,version:plan.version});
      }
      // The server keys acceptance by batch. A lost receipt may only retry
      // that same registration. The browser never creates bookings here.
      intent = "";
      notice = "Keep this tab open until HQ accepts the upload.";
      busy = "Requesting automatic scheduling…"; draw();
      const target = config.day;
      let accepted = false;
      for (let attempt=0; attempt<2; attempt++) {
        const res = await host.post("posts/auto-plan",request).catch(() => null);
        if (!here()) return;
        const receipt = res?.j;
        accepted = res?.s === 200 && receipt?.ok === true && receipt.batch === request.batch &&
          receipt.count === request.items.length;
        if (accepted) break;
        if (!attempt && res?.s >= 400 && res.s < 500 && res.s !== 408 && receipt?.error && receipt.code !== "uncertain")
          return fail("Automatic scheduling couldn’t start. " + receipt.error + " Check Drafts.");
        if (!attempt) progress("Checking whether HQ accepted the upload…");
      }
      const message = accepted ? "HQ accepted " + plural(rows.length,"video") + " for automatic scheduling. Follow progress in Calendar." :
        "Automatic scheduling wasn’t confirmed. Check Calendar before trying again.";
      destroy();
      host.finish("",message,null,!accepted,request.batch);
      host.showCalendar?.(target);
    }
    // Post now is its own deliberate single-video action. Use the existing
    // service once. A missing reply must never trigger a second submission.
    async function sendNow(item) {
      if (!host.owner() || rows.length !== 1 || intent !== "now") return fail("Check the selected video and accounts.");
      const draft = rows[0].it.draft, request = nowChoice?.request || rows[0].job?.captionRequest;
      const sameCaption = nowChoice?.caption ? nowChoice.caption === item.captionVersion :
        request && (draft.answered === request || draft.retryOf === request) && draft.source === "codex";
      if (!sameCaption) return fail("The caption changed. Check it before pressing Post now again.");
      if (nowChoice.accounts.length !== item.accounts.length || nowChoice.accounts.some(([id,handle,phone],i) =>
        id !== item.accounts[i] || handle !== item.handles[i] || phone !== item.phones[i]))
        return fail("The selected accounts changed. Check them before pressing Post now again.");
      const targets = host.targets(item.accounts,null,item.id);
      if (!targets || targets.some((t,i) => t.status !== "posting" || t.account !== item.accounts[i] ||
          t.phone !== item.phones[i] || t.handle !== item.handles[i])) return fail("These accounts changed. Check Accounts first.");
      const blocked = host.nowIssue?.(item.accounts);
      if (blocked) return fail(blocked);
      progress("Requesting Post now…");
      intent = "";
      const body = {name:item.id, now:true, nowTargets:targets, reviewAt:Date.now(),
        accounts:item.accounts, captionVersion:item.captionVersion};
      if (item.photoConsent) body.photoConsent = true;
      const requestDay = host.today();
      const res = await host.post("farm/autopost",body).catch(() => null);
      if (!here()) return;
      const j = res?.j;
      if (res?.s === 200 && j?.ok && j.now && j.edit === item.id && j.items?.length === item.accounts.length) {
        destroy();
        host.finish(j.items[0]?.day,"Post now accepted. Follow progress in Calendar.",j.items);
        host.showCalendar?.(j.items[0]?.day);
      } else if (res?.s >= 400 && res.s < 500 && j?.error && !["uncertain","review"].includes(j.code)) {
        fail(j.code === "changed" && item.handles.some(h => h.includes("-")) ?
          "Post now couldn’t verify the selected handle. Review the schedule or check the accounts first." : j.error);
      } else {
        destroy();
        host.finish("","Post now wasn’t confirmed. Check Calendar before trying again.");
        host.showCalendar?.(requestDay);
      }
    }
    async function proceed() {
      if (!here() || !intent || intent === "auto") return;
      progress("Checking videos and accounts…");
      if (!await flush() || !await refresh(true)) return fail(problem);
      if (autoPending()) return fail(pendingMessage);
      const x = group(), issue = groupIssue(host,x,config.ig);
      if (issue) return fail(issue);
      for (const r of rows) r.issue = eligible(r,x);
      const items = rows.filter(r => !r.issue).map(r => planItem(r,x));
      if (!items.length) return fail(rows.find(r => r.issue)?.issue);
      if (intent === "now") return sendNow(items[0]);
      intent = "";
      const range = config.mode === "range", single = !bulk();
      const token = reviewing = {};
      const active = () => here() && reviewing === token;
      busy = "Finding openings…"; draw();
      const report = await Plan.preview({
        items, request:host.post, current:active, start:config.day, end:single ? "" : config.end,
        pace:!single && config.mode === "pace" ? config.pace : 0, range:!single && range,
        spread:!single && config.mode !== "next" && config.spread,
        onSlots:(done,total) => progress("Finding openings · " + done + " of " + total),
        onProgress:(done,total) => progress("Checking times · " + done + " of " + total)
      });
      if (!active() || report.cancelled) return;
      reviewing = null;
      preview = report;
      busy = ""; notice = ""; problem = ""; view = "review";
      draw(true);
    }
    async function book() {
      if (view !== "review" || !preview?.placed || result || busy || saveTask || dirty) return;
      progress("Checking the latest openings…");
      const refreshed = await refresh(true);
      if (!here()) return;
      const x = group();
      if (!refreshed || autoPending() || groupIssue(host,x,config.ig)) {
        view = "edit"; preview = null;
        return fail(autoPending() ? pendingMessage : problem || groupIssue(host,x,config.ig));
      }
      result = await Plan.book({ rows:preview.rows, request:host.post, current:here,
        onProgress:(done,total) => { if (here()) progress("Scheduling · " + done + " of " + total); } });
      if (!here()) return;
      view = "result"; busy = "";
      const {first, range} = scheduleDates(result);
      const partial = result.booked < rows.length;
      const count = partial ? result.booked + " of " + plural(rows.length,"video") : plural(result.booked,"video");
      const summary = count + (result.uncertain ? " confirmed" : " scheduled") + " · " +
        plural(result.posts,"post") + (range ? " · " + range : "") + ".";
      host.finish(first, summary + (result.uncertain ? " A receipt is missing. Check Calendar before retrying." : ""),
        null, partial);
      draw(true);
    }
    // Keep the exact versions shown at confirmation even if a caption poll
    // finishes while the user is deciding. Never act on the whole selection.
    let deletion;
    function closeDelete() {
      if (!deletion) return;
      const {dialog} = deletion;
      deletion = null;
      if (dialog.open) dialog.close();
      dialog.remove();
    }
    function askDelete(it) {
      if (loading || tab !== "draft" || !selectable(it)) return fail("Refresh to check this draft.");
      const dialog = document.createElement("dialog");
      deletion = {dialog, request:{name:it.id, version:it.planner.version, captionVersion:it.draft.version, files:it.draftFiles}};
      dialog.className = "cu-delete-confirm";
      dialog.setAttribute("aria-labelledby","cuDeleteTitle");
      dialog.setAttribute("aria-describedby","cuDeleteText");
      dialog.innerHTML = '<h3 id="cuDeleteTitle">Delete this draft?</h3><p id="cuDeleteText">This permanently deletes <b>“' +
        esc(title(it)) + '”</b>, its caption and any attached Short from HQ. Your original file is untouched.</p>' +
        '<div class="cu-flex">' + button("cancel-delete","Cancel") + button("confirm-delete","Delete draft") + '</div>';
      dialog.addEventListener("cancel", e => { e.preventDefault(); closeDelete(); });
      root.append(dialog);
      dialog.showModal();
      dialog.querySelector("button").focus();
    }
    async function confirmDelete() {
      const {request} = deletion;
      closeDelete();
      progress("Deleting draft…");
      const res = await host.post("posts/upload/delete",request).catch(() => null);
      if (!here()) return;
      const deleted = res?.s === 200 && res.j?.ok && res.j.name === request.name;
      if (deleted) {
        const row = rows.find(r => (r.it?.id || r.job?.id) === request.name);
        if (row) {
          if (row.jobKey) queue?.skip(row.jobKey);
          dispose(row);
          rows = rows.filter(r => r !== row);
          if (!rows.length) clearRows();
        }
        selection.delete(request.name);
      }
      const refreshed = await refresh();
      if (!here()) return;
      busy = "";
      if (deleted) {
        // A failed list read must not leave the deleted card actionable.
        posts.items = posts.items.filter(it => it.id !== request.name);
        counts(posts);
        notice = res.j.cleanupPending ? "Draft removed. HQ will finish file cleanup on the next upload." : "Draft deleted.";
        if (!refreshed) problem = notice + " Refresh to check the other videos.";
      } else problem = errorMsg(res,"Couldn’t confirm deletion. Check Drafts before trying again.");
      draw(); pollLater();
      root.querySelector('#cuTabs [aria-pressed="true"]')?.focus({preventScroll:true});
    }
    async function removeRow(r) {
      if (r.edit) return fail("Save or cancel your caption edit first.");
      if (r.it && !await flush()) return;
      if (r.it?.planner?.batch && rows.length > 1) {
        progress("Setting aside…");
        const res = await host.post("posts/planner",{name:r.it.id,version:r.it.planner.version,planner:{batch:"",order:0}}).catch(() => null);
        if (!here()) return;
        if (!res?.j?.planner) return fail(errorMsg(res,help));
        r.it.planner = res.j.planner;
        busy = "";
      }
      if (r.jobKey) queue?.skip(r.jobKey);
      dispose(r); rows = rows.filter(row => row !== r);
      if (r.it) notice = "Still in " + tabs[shelfOf(r.it)] + ".";
      if (!rows.length) clearRows();
      else scheduleSave();
      draw();
    }
    let filePicker;
    function chooseFile(action,key) {
      // Keep the native picker attached to the dialog until selection ends,
      // outside the form that gets redrawn during a background refresh.
      filePicker?.remove();
      const source = tab, input = filePicker = document.createElement("input");
      input.hidden = true;
      input.type = "file";
      input.accept = "video/mp4,video/quicktime,.mp4,.mov,.m4v";
      // Selecting several files from Upload enters the same bulk editor.
      // Replacements, resumed uploads and companion Shorts stay single-file.
      input.multiple = action === "choose";
      function release() {
        input.remove();
        if (input === filePicker) filePicker = null;
      }
      input.oncancel = event => {
        event.stopPropagation(); // Cancel the picker without dismissing New post.
        release();
      };
      input.onchange = () => {
        if (input !== filePicker) return;
        release();
        if (!here() || view !== "edit" || source !== tab || !input.files?.length ||
            busy || working() || (intent && action !== "retry")) return;
        const files = Array.from(input.files);
        if (action === "choose") return addFiles(files);
        if (action === "resume-file") {
          const t = transfers(posts).find(t => t.name === key);
          if (!t) return;
          clearRows(); setFrom([],t);
          addFiles(files,t);
          if (!rows[0].error) {
            intent = "draft";
            enqueue(rows[0],0);
            drain();
          }
          return;
        }
        const r = find(key);
        if (!r) return;
        if (r.it?.autoPending) return fail(pendingMessage);
        if (action === "replace") return addFiles(files,null,r);
        const error = Q.validate(files[0]);
        if (error) return fail(error);
        if (action === "retry") {
          dispose(r);
          r.file = files[0]; r.url = URL.createObjectURL(r.file);
          r.thumb = null; r.frame = null;
          if (queue?.retry(r.jobKey,{file:r.file,kind:group()?.kind,planner:plannerFor(r,rows.indexOf(r))})) drain();
          return;
        }
        r.shortFile = files[0];
        if (r.it) {
          if (r.job?.short && ["duplicate","error"].includes(r.job.status)) queue.retry(r.jobKey,{shortFile:r.shortFile});
          else enqueue(r,rows.indexOf(r));
          drain();
        } else draw();
      };
      root.append(input);
      input.click();
    }
    function closeSummary(viewCalendar) {
      // Only a confirmed row can choose the landing day automatically. An
      // explicit check can also open a day whose receipt never arrived.
      const {first} = scheduleDates(result);
      const target = first || result.rows.find(p => p.status === "uncertain")?.day;
      destroy();
      if (first || viewCalendar) host.showCalendar?.(target);
    }
    async function requestClose() {
      if (!here()) return destroy();
      if (busy) return;
      if (view === "result") return closeSummary(false);
      if (rows.some(r => r.edit)) return fail("Save or cancel your caption edit before closing.");
      if (working() || paused() || intent === "now" || intent === "auto") {
        if (!window.confirm(intent === "auto" ? "Stop uploading and cancel automatic scheduling? Saved videos stay in Drafts." :
          "Stop unfinished uploads and any pending Post now request? Saved videos stay in Calendar.")) return;
        intent = "";
      }
      if (!await flush() && !window.confirm("Close without the latest choices? Your saved videos will stay in Calendar.")) return;
      const refreshNeeded = rows.some(r => r.job || r.it);
      destroy();
      if (refreshNeeded) host.refresh(false).catch(() => null);
    }
    async function useSaved(items) {
      if (items.some(it => it?.autoPending)) return fail(pendingMessage);
      if (loading || !items.length || !items.every(selectable)) return fail("Refresh to check these videos.");
      if (!items.every(it => it.family === items[0].family && !!it.hers === !!items[0].hers))
        return fail("Select videos for the same niche and footage permissions.");
      if (!await canReplace()) return;
      if (items.some(it => lookup(it.id) !== it || !selectable(it))) return fail("Refresh to check these videos.");
      clearRows(); setFrom(items);
      draw(true); pollLater();
    }
    async function canReplace() {
      if (rows.some(r => r.edit)) { fail("Save or cancel your caption edit first."); return false; }
      if (rows.some(r => !r.it && !r.job?.id) && !window.confirm("Replace the files you haven’t uploaded?")) return false;
      if (rows.some(r => r.conflictPlan)) return window.confirm("Discard your local choices and reopen the saved version?");
      return await flush();
    }

    async function handle(action,key,value) {
      if (!here()) return destroy();
      if (deletion) return action === "confirm-delete" ? confirmDelete() : closeDelete();
      if (action === "done") return closePlayer();
      if (action === "stop-review" && reviewing) {
        reviewing = null; busy = "";
        notice = "Review stopped. No bookings were made.";
        return draw();
      }
      if (action === "stop" && intent === "auto") {
        intent = ""; autoChoice = null;
        notice = "Automatic scheduling stopped. Finished uploads stay in Drafts.";
        return draw();
      }
      if (busy) return;
      const r = find(key);
      if (action === "play") return play(r || (lookup(key) && shelfRow(lookup(key))));
      if (r?.it?.autoPending && action !== "cancel-edit") return fail(pendingMessage);
      if (action === "finish" && result) return closeSummary(true);
      if (action === "close") return requestClose();
      if (action === "later") {
        if (!canFinishLater()) return;
        intent = "";
        return requestClose();
      }
      if (action === "pause") {
        if (queue?.pause(r.jobKey) && intent === "auto") {
          intent = ""; autoChoice = null;
          notice = "Automatic scheduling stopped. Resume the upload to finish saving.";
          draw();
        }
        return;
      }
      if (action === "resume" || action === "retry") {
        if (intent === "auto") { intent = ""; autoChoice = null; }
        if (action === "retry" && needsFile(r.job)) return chooseFile("retry",key);
        const x = group();
        if (!x && !r.it && r.job.status !== "uncertain") return fail("Choose an account group first.");
        const changes = x && !r.it ? {kind:x.kind,planner:plannerFor(r,rows.indexOf(r))} : {};
        if (queue?.[action](r.jobKey,changes)) return drain();
        return;
      }
      if (action === "stop") {
        const pending = canFinishLater() && rows.find(writing);
        notice = pending ? "Review captions before scheduling." : "Planning stopped. Saved videos stay in Calendar.";
        intent = "";
        draw();
        if (pending) root.querySelector('[data-do="edit"][data-key="' + pending.key + '"]')?.focus();
        return;
      }
      if (action === "inspect" && !working() && replaceable(r)) {
        intent = ""; problem = ""; draw();
        root.querySelector('[data-row="' + key + '"]')?.scrollIntoView({block:"start"});
        return;
      }
      if (working() || intent) return;
      if (action === "clear-search" || action === "clear-selection") {
        if (action === "clear-search") search = "";
        else selection.clear();
        draw();
        root.querySelector('[data-field="search"]')?.focus();
        return;
      }
      problem = ""; notice = "";
      if (action === "tab" || action === "return") {
        if (rows.some(r => r.edit)) return fail("Save or cancel your caption edit first.");
        if (action === "return") value = rows.length > 1 ? "bulk" : "upload";
        if (value === "upload" && rows.length > 1) {
          if (!await canReplace()) return;
          clearRows();
        }
        tab = value; search = ""; selection.clear();
        if (inShelf()) {
          await flush();
          loading = true; draw(true);
          await refresh();
          // A slow read can finish after the editor starts typing in Search.
          draw();
        } else draw(true);
        pollLater(); return;
      }
      if (action === "choose" || action === "short" || action === "replace") return chooseFile(action,key);
      if (action === "resume-file") { if (await canReplace()) chooseFile(action,key); return; }
      if (action === "delete-draft") return askDelete(lookup(key));
      if (action === "hide") {
        const t = transfers(posts).find(t => t.name === key);
        if (!t || !window.confirm("Dismiss this unfinished upload?")) return;
        progress("Dismissing upload…");
        const res = await host.post("posts/upload/hide",{name:t.name,revision:t.revision}).catch(() => null);
        if (res?.s !== 200) problem = errorMsg(res,help);
        await refresh(); busy = "";
      }
      if (action === "back" || action === "adjust") {
        view = "edit"; preview = null; slotKey = "";
        if (r && rows.length > 1) r.options = true;
        draw(true);
        if (r) {
          const item = root.querySelector('[data-row="' + key + '"]');
          item?.focus({preventScroll:true});
          item?.scrollIntoView({block:"start"});
        }
        return;
      }
      if (action === "refresh") {
        if (loading) return;
        loading = true; draw(); slotKey = "";
        await refresh(true); pollLater();
      }
      if (action === "open") return useSaved([lookup(key)]);
      if (action === "batch") {
        const first = lookup(key);
        if (!selectable(first)) return fail(first?.autoPending ? pendingMessage : "Refresh to check these videos.");
        const batchKey = first.planner?.batch;
        // Open batch follows the saved order even if some siblings moved
        // to the other shelf. Only a complete batch can retain its original ID.
        if (batchKey) return useSaved(library(posts)
          .filter(it => it.planner?.batch === batchKey && selectable(it))
          .sort((a,b) => a.planner.order - b.planner.order));
      }
      if (action === "use") return useSaved([...selection].map(lookup));
      if (action === "locate" && r) {
        if (!await refresh()) return draw();
        const match = library(posts).find(it => it.sha256 === r.job?.sha256);
        if (!match) return fail("Check for a duplicate in the batch or an existing booking in Calendar.");
        if (match.autoPending) return fail(pendingMessage);
        const existing = rows.find(row => row.it?.id === match.id);
        if (existing) return fail("Already in this batch as “" + existing.title + "”. Remove the extra file.");
        if (!host.pairs(match).some(p => p.key === config.group)) return fail("This upload belongs to another group. Open it in " + tabs[shelfOf(match)] + ".");
        r.it = match; r.title = title(match); r.job = null; r.voice = match.planner?.voice || "general";
        if (rows.length === 1) config.voice = r.voice;
        notice = "Found in " + tabs[shelfOf(match)] + ".";
        pollLater();
      }
      if (action === "remove") return removeRow(r);
      if (["edit","cancel-edit","save","rewrite","undo"].includes(action)) {
        if (action === "edit") r.edit = {version:r.it.draft.version,text:r.it.draft.text || ""};
        else if (action === "cancel-edit") {r.edit = null; r.conflict = false;}
        else return updateCaption(r,action);
        draw();
        if (r.edit) root.querySelector('[data-row="' + key + '"] textarea')?.focus();
        pollLater(); return;
      }
      if (["draft","now","plan","ready"].includes(action)) return start(action);
      if (action === "book") return book();
      if (action === "vary") return varyCaptions();
      if (action === "extend") {
        config.end = value; view = "edit"; preview = null;
        scheduleSave(); return start("plan");
      }
      if (action === "fix") {
        const booked = result.rows.filter(p => p.status === "booked").map(p => p.id);
        rows = rows.filter(r => { if (!booked.includes(r.it?.id)) return true; dispose(r); return false; });
        result = preview = null; view = "edit"; slotKey = "";
        await refresh(true); draw(true); pollLater(); return;
      }
      if (action === "up" || action === "down") {
        const i = rows.indexOf(r), j = i + (action === "up" ? -1 : 1);
        if (rows[j]) [rows[i], rows[j]] = [rows[j], rows[i]];
      }
      if (action === "start") config.day = value;
      if (action === "options") r.options = !r.options;
      if (action === "slots") slotKey = "";
      if (action === "auto") { r.pinDay = r.pinTime = ""; r.showPin = false; }
      if (action === "pin") { r.showPin = true; }
      if (action === "slot") { rows[0].pinDay = slots.day; rows[0].pinTime = value; }
      if (action === "pace") {
        config.pace = value === "custom" ? 3 : Number(value);
      }
      if (action === "voice") {
        config.voice = value;
        rows.forEach(row => {row.voice = value;});
      }
      if (action === "captionmode" && Object.hasOwn(captionModes,value)) config.captionMode = value;
      if (["up","down","start","auto","slot","pace","voice","captionmode"].includes(action)) scheduleSave();
      draw();
      if (action === "up" || action === "down") document.activeElement?.scrollIntoView?.({block:"nearest"});
      if (action === "pace" && value === "custom") {
        const field = root.querySelector('[data-field="pace"]');
        field?.focus(); field?.select();
      }
    }
    function onChange(el) {
      const field = el.dataset.field;
      if (el.dataset.select) {
        const key = el.dataset.select;
        if (!selectable(lookup(key))) el.checked = false;
        if (el.checked) selection.add(key);
        else selection.delete(key);
        el.closest(".cu-card")?.classList.toggle("selected",el.checked);
        byId("cuActions").innerHTML = actions();
        return;
      }
      if (field === "hashtags" && el.dataset.account) {
        if (busy || working() || intent) return draw();
        const p = hashtags(el.value);
        config.hashtags[el.dataset.account] = tagIssue(p) ? el.value : p.text;
        problem = ""; scheduleSave(); draw(); return;
      }
      if (!field || ["search","title","caption"].includes(field) || busy || working() || intent) return;
      const r = find(el.closest("[data-row]")?.dataset.row);
      const value = el.type === "checkbox" ? el.checked : el.value;
      if (r) {
        r[field] = value;
        if (field === "pinTime" && value && !r.pinDay) r.pinDay = config.day;
      } else {
        if (field === "group") { config.ig = config.rights = false; }
        if (field === "day" && rows.length === 1 && rows[0].pinDay) rows[0].pinDay = value;
        config[field] = field === "pace" ? Number(value) : value;
      }
      problem = ""; notice = "";
      if (field !== "rights") scheduleSave();
      draw();
    }
    function handleError() {
      if (!here()) return;
      reviewing = null;
      if (view === "review" && busy) {
        destroy();
        return host.finish("","Booking wasn’t confirmed. Check Calendar before retrying.");
      }
      fail("Couldn’t complete that action. Check saved videos and Calendar before retrying.");
    }
    root.innerHTML = '<header class="cu-head"><h2 id="cuTitle" tabindex="-1">New post</h2><small id="cuWhen"></small>' +
      '<button type="button" id="cuClose" data-do="close" aria-label="Close New post">×</button></header>' +
      '<nav id="cuTabs" aria-label="Video source"></nav><div id="cuBody"><fieldset id="cuFields"></fieldset></div>' +
      '<div id="cuNotice" role="status" hidden></div><footer id="cuActions"></footer>';
    root.addEventListener("click", event => {
      const btn = event.target.closest("[data-do]");
      if (btn && !btn.disabled) handle(btn.dataset.do,btn.dataset.key,btn.dataset.value).catch(handleError);
    });
    root.addEventListener("change", e => onChange(e.target));
    root.addEventListener("input", e => {
      const el = e.target, r = find(el.closest("[data-row]")?.dataset.row);
      if (el.dataset.field === "caption" && r?.edit) r.edit.text = el.value;
      if (el.dataset.field === "hashtags" && el.dataset.account) config.hashtags[el.dataset.account] = el.value;
      if (el.dataset.field === "title" && r) r.title = el.value;
      if (el.dataset.field === "search") { search = el.value; byId("cuList").innerHTML = shelfList(); }
    });
    for (const name of ["dragover","dragleave","drop"]) root.addEventListener(name, e => {
      if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
      e.preventDefault(); e.stopPropagation();
      if (view !== "edit" || inShelf() || busy || intent || working()) return;
      root.classList.toggle("cu-drag", name === "dragover");
      if (name === "drop") addFiles(Array.from(e.dataTransfer.files));
    });
    root.addEventListener("cancel", e => { e.preventDefault(); requestClose().catch(handleError); });
    document.addEventListener("hq:ws", () => { if (!here()) destroy(); },{signal:sessionAbort.signal});
    window.addEventListener("beforeunload", e => {
      if (busy || working() || paused() || dirty || saveTask || (intent && !canFinishLater()) || rows.some(r => r.edit)) {
        e.preventDefault(); e.returnValue = "";
      }
    }, {signal:sessionAbort.signal});
    // Keep the focused field above the software keyboard on mobile Safari.
    const viewport = window.visualViewport;
    if (viewport) {
      const fit = () => {
        const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 100;
        root.classList.toggle("cu-keyboard",keyboard);
        if (keyboard) {
          root.style.setProperty("--cu-height", Math.round(viewport.height) + "px");
          root.style.setProperty("--cu-top", Math.round(viewport.offsetTop) + "px");
          const el = document.activeElement;
          if (root.contains(el) && el.matches("textarea,input")) el.scrollIntoView({block:"nearest"});
        } else {
          root.style.removeProperty("--cu-height");
          root.style.removeProperty("--cu-top");
        }
      };
      viewport.addEventListener("resize",fit,{signal:sessionAbort.signal});
    }
    document.body.append(root);
    if (options.files?.length) addFiles(options.files);
    draw(); root.showModal();
    refresh(true).then(ok => {
      if (!here()) return;
      // From Accounts, suggest a group only if exactly one current, eligible
      // option includes that account. The user still reviews every destination.
      if (ok && options.account && !config.group && !rows.length && tab === "upload") {
        const matches = pairs().filter(x => [x.tt,x.ig,x.yt].some(a => a?.id === options.account));
        const match = matches[0], includeIg = match?.ig?.id === options.account;
        if (matches.length === 1 && !groupIssue(host, match, includeIg)) {
          config.group = match.key;
          config.ig = includeIg;
        }
      }
      if (ok && !posts.libraryCaptions) problem = "Codex captions aren’t available here. You can still browse saved videos.";
      draw(); pollLater();
    }).catch(handleError);
  }
  window.HQCalendar = Object.freeze({ open, counts, toolbar, reset, busy:() => !!current, hashtags, sameValue,
    checkSession:() => { if (current && !current.here()) reset(); } });
}());
