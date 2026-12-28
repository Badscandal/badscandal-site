/* Calendar uploads. The server still owns the posting rules and the booking.
   The browser chooses among real openings, reserving room for the rest of the
   proposed batch locally. A preview never holds a time or changes a post. */
(function () {
  "use strict";
  const apps = ["tiktok", "instagram", "youtube"];
  const dayMs = 86400000, gap = 30;
  const validDay = day => typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  // Calendar dates stay independent of the browser's own timezone.
  const shift = (day, offset) => new Date(Date.parse(day) + offset * dayMs).toISOString().split("T")[0];
  const validTime = time => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) && time <= "23:40";
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const platform = account => String(account).split(":")[0];
  const handle = name => String(name || "").replace(/^@/, "").toLowerCase();
  const text = s => typeof s === "string" ? s : "";
  const issue = (code, reason) => ({ ok: false, code, reason });
  const stopped = issue("stopped", "Stopped before this video was booked.");
  const unavailable = issue("connection", "Couldn’t reach Calendar. Check your connection and review the plan again.");
  const changed = issue("changed", "The video, accounts or times changed. Review these times again.");
  const overflow = issue("overflow", "No room in this range. Extend it or keep the video in Drafts.");
  const uncertain = issue("uncertain", "Booking not confirmed. Check Calendar before trying again.");
  const receipts = new WeakMap();

  function failure(reply, otherwise) {
    if (!reply || !reply.s) return unavailable;
    if (reply.s === 401 || reply.s === 403) return issue("connection", "Check your Calendar access and review the plan again.");
    if (reply.s === 429 || reply.s >= 500) return issue("connection", "Calendar is busy. Wait a moment and review the plan again.");
    const data = reply && reply.j;
    const refusal = data && data.refusal;
    if (refusal && refusal.code === "occupied") return issue("occupied", "That opening was taken. Choose another time.");
    return issue(text(refusal && refusal.code) || text(data && data.code) || otherwise.code,
      text(refusal && refusal.text) || text(data && data.error) || otherwise.reason);
  }
  async function send(request, path, body) {
    try { return await request("calendar/" + path, body) || {}; }
    catch (_) { return {}; }
  }
  function snapshot(item) {
    const { page, source, handle, phone } = item.pair || {};
    const pair = Object.freeze({ page, source, handle, ...(phone === true ? { phone: true } : {}) });
    const accounts = Object.freeze(Array.isArray(item.accounts) ? item.accounts.slice() : []);
    const handles = Array.isArray(item.handles) ? item.handles.slice() : [];
    const phones = Array.isArray(item.phones) ? item.phones.slice() : [];
    const positions = accounts.map(a => apps.indexOf(platform(a)));
    const route = JSON.stringify([item.kind, pair, accounts, phones]);
    return { id: item.id, kind: item.kind, pair, accounts, handles, phones, positions, route,
      day: item.day || "", time: item.time || "", captionVersion: item.captionVersion, photoConsent: item.photoConsent === true };
  }
  function invalid(item, start, end, duplicates) {
    const { day, time, pair, accounts, positions } = item;
    if (!text(item.id) || duplicates.has(item.id)) return issue("duplicate", "Select each saved video only once.");
    if (!text(item.captionVersion)) return issue("caption", "Finish the caption before booking.");
    if (!text(item.kind) || !text(pair.page) || !text(pair.handle) || pair.source !== accounts[0] ||
        !accounts.every(a => text(a) && a.includes(":")) || positions[0] !== 0 ||
        positions.some((p, i) => i && p <= positions[i - 1]) || (!pair.phone && positions.includes(2)))
      return issue("group", "Choose an eligible account group.");
    if (day && (!validDay(day) || day < start || (end && day > end))) return issue("date", "Choose a date in this range.");
    if (time && !validTime(time)) return issue("time", "Choose a valid time up to 23:40.");
    return null;
  }
  function duplicatesIn(items) {
    const seen = new Set(), duplicates = new Set();
    for (const { id } of items) {
      if (seen.has(id)) duplicates.add(id);
      seen.add(id);
    }
    return duplicates;
  }

  // Compare elapsed minutes between prospective posts even if a window spans
  // the Irish clock change. Use the same two offset lookups as Calendar.
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", hourCycle: "h23",
    hour: "2-digit", minute: "2-digit" });
  function clockMinutes(day) {
    const midnight = Date.parse(day) / 60000, offsets = new Map();
    function offset(t) {
      const hour = Math.floor(t / 60);
      if (!offsets.has(hour)) {
        const utc = new Date(hour * 3600000);
        const diff = minutes(clock.format(utc)) - utc.getUTCHours() * 60;
        offsets.set(hour, diff < -720 ? diff + 1440 : diff);
      }
      return offsets.get(hour);
    }
    return minute => {
      const guess = midnight + minute;
      return guess - offset(guess - offset(guess));
    };
  }
  // An opening is a complete tuple: TT, IG (empty when omitted), then optional YT.
  // Keep the following apps exactly where the server puts them.
  function openings(item, data) {
    const result = [], absolute = clockMinutes(data.day);
    for (const times of data.times) {
      if (!Array.isArray(times) || times.length !== (item.positions.includes(2) ? 3 : 2) ||
          (!item.positions.includes(1) && times[1] !== "")) continue;
      const onPhone = item.positions.map(p => times[p]);
      if (!onPhone.every(validTime)) continue;
      const offsets = onPhone.map(t => absolute(minutes(t)));
      if (offsets.some((t, i) => i && t - offsets[i - 1] < gap)) continue;
      result.push({ day: data.day, times: Object.freeze(times.slice()), start: minutes(times[0]),
        uses: offsets.map((t, i) => ({ at: t,
          account: item.accounts[i], phone: item.phones[i] })) });
    }
    return result.sort((a, b) => a.start - b.start);
  }
  function fits(slot, taken) {
    // Unknown device mappings are treated as sharing a phone. Phone IDs stay local.
    return !slot.uses.some(u => taken.some(v => Math.abs(u.at - v.at) < gap &&
      (u.account === v.account || !u.phone || !v.phone || u.phone === v.phone)));
  }
  function choose(free, slots, count, target) {
    if (target <= 0) return free[0];
    const remaining = target - count;
    // Leave enough complete groups for the remaining videos. A centred
    // first post must not squeeze a second video out of a short window.
    let choices = free;
    if (remaining > 1) {
      const chain = [], reserved = [];
      for (const slot of free) if (fits(slot, reserved)) {
        chain.push(slot);
        reserved.push(...slot.uses);
      }
      choices = chain.slice(0, Math.max(1, chain.length - remaining + 1));
    }
    const first = slots[0].start, last = slots[slots.length - 1].start;
    const at = target === 1 ? 12 * 60 : first + (last - first) * (0.1 + 0.8 * count / (target - 1));
    const aim = Math.round(at / 15) * 15;
    return choices.reduce((best, slot) => Math.abs(slot.start - aim) < Math.abs(best.start - aim) ? slot : best);
  }

  // Cache only within one review. An opening on another day is authoritative
  // for that later day too. A saved niche video may need its own ID to resolve.
  function reader(request, slots) {
    const cache = new Map();
    let outage = null, extraReads = 0;
    return async function read(item, day, suggesting, cachedOnly) {
      const key = item.route + day;
      if (outage || cache.has(key)) return outage || cache.get(key);
      if (cachedOnly) return issue("unchecked", "");
      if (suggesting && ++extraReads > 4) return issue("estimate", "");
      const body = { kind: item.kind, accounts: item.accounts, pair: item.pair, day };
      if (item.kind.startsWith("niche:")) body.edit = item.id;
      const response = await send(slots ? (_, query) => slots(query) : request, "slots", body);
      const reply = slots && Array.isArray(response.times) ? { s: 200, j: response } : response;
      const j = reply.j;
      if (reply.s !== 200 || !j || j.requested !== day || !Array.isArray(j.times)) {
        const error = failure(reply, issue("slots", "Couldn’t load available times. Try again."));
        if (error.code === "connection") outage = error;
        if (!body.edit) cache.set(key, error);
        return error;
      }
      let value;
      if (!j.day && !j.times.length) value = issue("unavailable", text(j.reason) || "No openings in the next 30 days.");
      else if (!validDay(j.day) || j.day < day) value = changed;
      else {
        const options = openings(item, j);
        value = options.length ? { day: j.day, options, advice: text(j.advice), reason: text(j.reason) } : changed;
        cache.set(item.route + j.day, value);
      }
      cache.set(key, value);
      return value;
    };
  }

  // Evenly distribute an inclusive date range, using both ends for a sparse
  // selection. Pins consume their nearest planned day before other assignments.
  function targets(items, start, end) {
    const span = (Date.parse(end) - Date.parse(start)) / dayMs + 1, n = items.length;
    const days = items.map((_, i) => shift(start, n >= span ? Math.floor(i * span / n) :
      Math.round(i * (span - 1) / Math.max(1, n - 1))));
    for (const item of items) if (item.day || item.time) {
      const pinned = Date.parse(item.day || start);
      const diff = d => Math.abs(Date.parse(d) - pinned);
      const at = days.reduce((best, day, i) => diff(day) < diff(days[best]) ? i : best, 0);
      days.splice(at, 1);
    }
    return days;
  }
  async function assign(items, config, read, activity) {
    const { start, end, pace, range, spread, current } = config;
    const groups = new Map(), assigned = new Map(), taken = [];
    for (const item of items) {
      if (!groups.has(item.route)) groups.set(item.route, []);
      groups.get(item.route).push(item);
    }
    const counts = new Map();
    const count = (item, day) => counts.get(item.pair.page + "|" + day) || 0;
    async function find(item, from, through, left, pinned, suggesting = false) {
      let date = from;
      while (current() && validDay(date) && (!through || date <= through)) {
        if (!pinned && pace && count(item, date) >= pace) { date = shift(date, 1); continue; }
        const available = await read(item, date, suggesting, config.cachedOnly && !suggesting);
        if (!current()) return stopped;
        if (available.ok === false) return available;
        const { day, options, advice } = available;
        if (pinned && day !== date) return issue("time", "This date is full. The next opening is " + day + ".");
        if (through && day > through) return { ...overflow, nextDay: day };
        const n = count(item, day);
        if (!pinned && pace && n >= pace) { date = shift(day, 1); continue; }
        const free = options.filter(slot => (!item.time || slot.times[0] === item.time) && fits(slot, taken));
        if (free.length) {
          const target = pace && !pinned ? Math.min(pace, n + left) : left;
          const pick = choose(free, options, n, spread && !item.time && !suggesting ? target : 0);
          taken.push(...pick.uses);
          counts.set(item.pair.page + "|" + day, n + 1);
          return { day, time: pick.times[0], times: pick.times,
            advice: [day !== date && available.reason, advice].filter(Boolean).join(" ") };
        }
        if (pinned) return issue("time", "This slot is unavailable for the full group. Pick another time or day.");
        date = shift(day, 1);
      }
      return overflow;
    }
    // Exact times get first choice. A pinned date without a time stays on that date.
    const pinned = items.filter(i => i.time).concat(items.filter(i => i.day && !i.time));
    for (const item of pinned) {
      if (!current()) break;
      const day = item.day || start;
      const total = pinned.filter(i => i.pair.page === item.pair.page && (i.day || start) === day).length;
      assigned.set(item, await find(item, day, day, total, true));
      activity();
    }
    for (const group of groups.values()) {
      if (!current()) break;
      const flexible = group.filter(i => !i.day && !i.time);
      const wanted = range ? targets(group, start, end) : [];
      const picks = [];
      let cursor = start;
      for (const [i, item] of flexible.entries()) {
        if (!current()) break;
        const from = range && wanted[i] > cursor ? wanted[i] : cursor;
        const target = range ? wanted.filter(d => d === wanted[i]).length : pace ? flexible.length - i : 0;
        let pick = await find(item, from, end, target, false);
        // A full last day needn't strand an upload if a gap earlier in the range is still free.
        if (range && from > start && ["overflow", "unavailable"].includes(pick.code))
          pick = await find(item, start, shift(from, -1), 0, false);
        if (pick.day && pick.day > cursor) cursor = pick.day;
        picks.push(pick);
        activity();
      }
      // Reassign only interchangeable, unbooked openings. Preserve upload order
      // even when we had to fill earlier gaps after seeing a full last day.
      const sorted = picks.filter(p => p.day).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
      picks.forEach((pick, i) => assigned.set(flexible[i], pick.day ? sorted.shift() : pick));
    }
    // Estimate a longer range without adding anything to the approval. Reuse
    // checked slots and bound extra reads, especially for 30 one-a-day videos.
    async function extension() {
      if (!end) return null;
      let finishBy = "", finishEstimated = false;
      for (const group of groups.values()) {
        const missing = group.filter(i => assigned.get(i)?.code === "overflow" && !i.time && !i.day);
        let last = "", capacity = 0;
        for (const [i, item] of missing.entries()) {
          if (!current()) return null;
          const pick = await find(item, last || shift(end, 1), "", 0, false, true);
          if (pick.code === "estimate" && capacity) {
            last = shift(last, Math.ceil((missing.length - i) / capacity));
            finishEstimated = true;
            break;
          }
          if (!pick.day) return null;
          capacity = pick.day === last ? capacity + 1 : 1;
          last = pick.day;
        }
        if (last > finishBy && validDay(last)) finishBy = last;
      }
      return { finishBy, finishEstimated };
    }
    return { assigned, extension };
  }

  async function arrange(items, config, read, activity) {
    const first = await assign(items, config, read, activity);
    // A centred opening can block a second group if a date was pinned or a
    // later day filled up. Try the earliest complete openings on the same
    // dates before suggesting an extension. Reuse only slots already checked.
    const missed = items.filter(item => !item.time &&
      ["overflow", "unavailable", "time"].includes(first.assigned.get(item)?.code));
    if (!config.spread || !missed.length || !config.current()) return first;
    const packed = await assign(items, { ...config, spread: false, cachedOnly: true }, read, () => {});
    if (missed.some(item => packed.assigned.get(item)?.day) &&
        items.every(item => !first.assigned.get(item)?.day || packed.assigned.get(item)?.day) &&
        items.every(item => packed.assigned.get(item)?.code !== "unchecked")) return packed;
    return first;
  }

  function addBody(item, pick) {
    const body = { op: "add", edit: item.id, accounts: item.accounts, pair: item.pair,
      day: pick.day, time: pick.time, captionVersion: item.captionVersion };
    if (item.photoConsent) body.photoConsent = true;
    return Object.freeze(body);
  }
  // A plan may also *offer* alternatives in displaced[]. Never select them.
  // Only the requested new rows, in the chosen order, may actually change.
  function matches(plan, row, applied) {
    if (!plan || plan.ok !== true || plan.applied !== applied || plan.stale || plan.refusal ||
        !text(plan.rev) || !text(plan.destinationRev) || !Array.isArray(plan.changes) ||
        plan.changes.length !== row.accounts.length || !Array.isArray(plan.youtube) ||
        plan.youtube.length !== (row.held ? 1 : 0)) return false;
    if (row.held) {
      const y = plan.youtube[0];
      if (!y || y.edit !== row.id || y.handle !== row.pair.handle || y.follows !== row.day) return false;
    }
    return plan.changes.every((c, i) => c && c.kind === "new" && !c.from && c.edit === row.id &&
      c.account === row.accounts[i] && c.app === platform(c.account) && handle(c.handle) &&
      (!row.handles[i] || handle(c.handle) === handle(row.handles[i])) && c.to &&
      c.to.day === row.day && c.to.at === row.times[apps.indexOf(c.app)]);
  }
  async function review(item, pick, request) {
    const row = { id: item.id, accounts: item.accounts, pair: item.pair, handles: Object.freeze(item.handles),
      held: !item.pair.phone, day: item.day, time: item.time, times: [], advice: "", ...pick };
    if (pick.ok === false) return Object.freeze(row);
    const body = addBody(item, pick);
    const response = await send(request, "plan", body);
    const plan = response.j;
    if (response.s !== 200 || !matches(plan, row, false)) return Object.freeze({ ...row, ...failure(response, changed) });
    row.handles = Object.freeze(plan.changes.map(c => c.handle));
    const warnings = Array.isArray(plan.warnings) ? plan.warnings.map(text) : [];
    Object.assign(row, { ok: true, reason: "", code: "", warnings: Object.freeze(warnings) });
    receipts.set(row, { body, rev: plan.rev, destinationRev: plan.destinationRev });
    return Object.freeze(row);
  }
  // Compute one allocation for the whole selection. Both the dialog and HQ's
  // background runner use this pass, including the same date and pacing rules.
  async function allocate({ items, start, end = "", pace = 0, spread = false, range = false, request, slots,
    current = () => true, onSlots }) {
    const list = items.map(snapshot), duplicates = duplicatesIn(list);
    const invalidRange = !validDay(start) || (end && (!validDay(end) || end < start)) || (range && !end) ||
      !Number.isSafeInteger(pace) || pace < 0;
    const problems = list.map(item => invalidRange ? issue("range", "Check the dates and videos per day.") :
      invalid(item, start, end, duplicates));
    const valid = list.filter((_, i) => !problems[i]);
    let found = list.length - valid.length;
    const { assigned, extension } = await arrange(valid, { start, end, pace, range, spread, current }, reader(request, slots),
      () => { if (onSlots && current()) onSlots(++found, list.length); });
    return { list, problems, assigned, extension };
  }
  async function preview(options) {
    const { request, current = () => true, onProgress } = options;
    const { list, problems, assigned, extension } = await allocate(options);
    const suggestion = extension();
    const rows = [];
    let outage = null;
    for (const [i, item] of list.entries()) {
      const pick = current() && (problems[i] || outage || assigned.get(item)) || stopped;
      const row = await review(item, pick, request);
      if (row.code === "connection") outage = issue(row.code, row.reason);
      rows.push(row);
      if (onProgress && current()) onProgress(i + 1, list.length, row);
    }
    const { finishBy = "", finishEstimated = false } = await suggestion || {};
    const cancelled = !current();
    if (cancelled) rows.forEach(r => receipts.delete(r));
    const placed = rows.filter(r => r.ok), days = placed.map(r => r.day).sort();
    return { rows, placed: placed.length, posts: placed.reduce((sum, r) => sum + r.accounts.length, 0),
      overflow: rows.filter(r => r.code === "overflow").length, firstDay: days[0] || "",
      lastDay: days[days.length - 1] || "", finishBy, finishEstimated, cancelled };
  }

  async function confirm(row, receipt, request, current) {
    const { body, rev, destinationRev } = receipt;
    const same = (reply, applied) => reply.s === 200 && matches(reply.j, row, applied) &&
      reply.j.rev === rev && reply.j.destinationRev === destinationRev;
    const fresh = await send(request, "plan", body);
    if (!current()) return { ...stopped, status: "skipped" };
    if (!same(fresh, false)) return { ...failure(fresh, changed), status: "blocked" };
    const applied = await send(request, "apply", { ...body, rev });
    if (same(applied, true)) return { status: "booked" };
    const j = applied.j;
    // Missing or unrecognised receipts can mean that the write landed. The
    // caller must reconcile in Calendar. Never replay a write automatically.
    if ((applied.s === 409 || applied.s === 400) && j && j.applied === false &&
        (j.stale || j.refusal) && j.refusal?.code !== "held")
      return { ...failure(applied, changed), status: "blocked" };
    return { ...uncertain, status: "uncertain" };
  }
  async function book({ rows, request, current = () => true, onProgress }) {
    const input = rows.slice(), duplicates = duplicatesIn(input), results = [];
    // Claim a whole review before awaiting anything, including a second click.
    const approvals = input.map(row => {
      const receipt = receipts.get(row);
      receipts.delete(row);
      return receipt;
    });
    let unknown = false, booked = 0, posts = 0, offline = false;
    for (const [i, row] of input.entries()) {
      let outcome;
      if (!row.ok) outcome = { status: "blocked" };
      else if (!current() || unknown || offline) outcome = { ...stopped, status: "skipped" };
      else if (!approvals[i] || duplicates.has(row.id)) outcome = { ...changed, status: "blocked" };
      else outcome = await confirm(row, approvals[i], request, current);
      if (outcome.status === "booked") { booked++; posts += row.accounts.length; }
      if (outcome.status === "uncertain") unknown = true;
      if (outcome.code === "connection") offline = true;
      const result = Object.freeze({ ...row, ...outcome });
      results.push(result);
      if (onProgress) onProgress(i + 1, input.length, result);
    }
    return { rows: results, booked, posts, uncertain: unknown, cancelled: !current() };
  }

  // The HQ shell loads this as a classic script. The server imports the same
  // file but never shares the dialog's ephemeral review receipts.
  if (typeof window !== "undefined") window.HQCalendarPlan = Object.freeze({ preview, book });
  else globalThis[Symbol.for("hq.calendar.plan")] = Object.freeze({ allocate, addBody, matches });
}());
