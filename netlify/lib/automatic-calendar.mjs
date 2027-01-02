/* Upload & plan. A verified transfer and its caption are separate from an
   authenticated instruction to book a specific set of newly uploaded videos.
   The browser can leave after registration. No draft scan creates work. */
import { createHash, randomUUID } from "node:crypto";
import { EditsError } from "./edits.mjs";
import { isAdmin, OWNER, readState } from "./people.mjs";
import { mayPlan } from "./upload-planner.mjs";
import { waitingKeys } from "./library-captions.mjs";
import { readOnce } from "./read-once.mjs";
import * as B from "./banks.mjs";
import * as P from "./posts.mjs";
import * as F from "./farm.mjs";
import "../../js/hq-calendar-plan.js";

const Plan = globalThis[Symbol.for("hq.calendar.plan")];
const root = "calendar-uploads/";
const open = batch => root + "open/" + batch;
const parts = batch => root + "work/" + batch + "/";
const closed = batch => root + "closed/" + batch;
const recent = day => root + "recent/" + day + "/";
const get = (s,k) => s.get(k,{type:"json",consistency:"strong"});
const keys = async (s,prefix) => (await s.list({prefix})).blobs.map(x => x.key);
// Immutable documents, never counters. A missing write acknowledgement is
// reconciled by reading the same key. Only the creator may perform an apply.
async function create(s,k,value) {
  let result;
  try { result = await s.setJSON(k,value,{onlyIfNew:true}); }
  catch {
    // A transport failure can come after the conditional write landed.
    // The same strong read below must prove which worker holds the claim.
  }
  if (result?.modified === false) {
    // The store can retry after losing an acknowledgement. Only this
    // invocation knows its fresh token, even with simultaneous claims.
    return !!value?.token && (await get(s,k))?.token === value.token;
  }
  // A conditional write without an ETag can also be a storage error. Only
  // trust a matching strong read, including the unique token on an apply.
  if (result?.etag || JSON.stringify(await get(s,k)) === JSON.stringify(value)) return true;
  throw new EditsError("Couldn’t confirm automatic scheduling. Check Calendar.",503,"unconfirmed");
}
const fail = (message,status=409) => { throw new EditsError(message,status,"changed"); };
const check = ok => { if (!ok) fail("Check your saved uploads and account group."); };
const targetIssue = "The selected accounts changed or aren’t posting.";
const uploadIssue = "The upload or its saved choices changed.";
const accessIssue = "Calendar access changed.";
const missed = "Check your dates and available openings.";
const unknown = "Check Calendar before retrying.";
const datesPassed = "The chosen dates have passed. Choose new dates in Drafts.";
const pinPassed = "Its chosen date has passed. Choose a new date in Drafts.";
const captionLate = "The caption was not written in time. Check it in Drafts.";
const stoppedByHand = "Automatic scheduling was stopped. The video stays in Drafts.";
export const CAPTION_WAIT_MS = 6*3600000;
// The planner's own reason, when it says what to change (a full date, a range with no room, a taken time).
const why = issue => ["time","overflow","unavailable","date"].includes(issue?.code) && issue.reason ?
  issue.reason + (issue.code === "overflow" && issue.nextDay ? " The next opening is " + issue.nextDay + "." : "") : missed;
const apps = ["tiktok","instagram","youtube"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity = me => ({id:me.id, name:me.name, owner:!!me.owner, pv:me.pv || 0, ...(me.coOwner === true ? {coOwner:true} : {})});
const permitted = me => isAdmin(me) && (me.owner || me.scheduleOwn === true);
const samePerson = (job,me) => job?.actor.id === me.id && job.actor.owner === !!me.owner && job.actor.pv === (me.pv || 0);
const namesOf = list => new Set(list.map(x=>x.name));
const uniform = p => [p.group,p.mode,p.day,p.end,p.pace,p.spread,p.ig].join("\n");
const label = handle => String(handle || "").replace(/^@/,"").toLowerCase();
const readUpload = (s,item) => get(s,"post/"+item.name+".json");
const authFor = async (job,auth) => {
  const a = job.actor;
  const {list,emailOnly} = await readState(auth);
  if (a.owner && a.id === OWNER.id && !a.pv) return emailOnly ? null : OWNER;
  const p = list.find(x => x.id === a.id);
  /* 2 Jan 2027 (co-owner): owner rights are the owner's own person or a co-owner's, read again now (taken away = no job) */
  const co = p?.coOwner === true && p.owner !== true, rights = p?.owner === true || co;
  if (!p || p.disabled || !p.hash || p.pv !== a.pv || rights !== a.owner || co !== (a.coOwner === true) || !isAdmin(p)) return null;
  if (a.owner) return {...a,role:"admin"};
  return p.scheduleOwn === true && a.name === p.name ? {...a,role:"admin",scheduleOwn:true} : null;
};

// The group token is the composer's exact selection, including a held
// channel or a YouTube account temporarily excluded while it warms up.
function destination(b,p) {
  const fields = p.group.split("|");
  const [kind,page,source,route,handle,yt,ig] = fields;
  const ids = b.accounts;
  check(fields.length === 7 && kind && page && handle && ["phone","held"].includes(route));
  check((route === "phone") === !!yt && source === ids[0] && (!ig || ig === ids[1]));
  check(!!(ig || p.ig) === ids.some(id => id.startsWith("instagram:")));
  const youtube = ids.find(id=>id.startsWith("youtube:"));
  check((yt === "later" ? "" : yt) === (youtube || ""));
  check(ids[0].startsWith("tiktok:") && ids.every((id,i) => {
    const platform = id.split(":")[0], index = apps.indexOf(platform);
    return index >= 0 && (!i || index > apps.indexOf(ids[i-1].split(":")[0])) &&
      !F.blocked(id) && !F.blocked(F.idOf(platform,b.handles[i]));
  }));
  return {kind,pair:{page,source,handle,...(route === "phone" ? {phone:true} : {})}};
}

async function targetsMatch(s,job) {
  const [settings,state,pages] = await Promise.all([F.readSettings(s,true),get(s,F.STATE),B.readPagesStrict(s)]);
  const {pair} = job;
  const page = pages.find(x=>x.id === pair.page && !x.retired);
  if (settings.timezone !== "Europe/Dublin" || !page || page.youtube !== pair.handle ||
      !!B.youtubeOnPhone(page) !== !!pair.phone || F.blocked(F.idOf("youtube",pair.handle))) return false;
  const live = B.livePlatforms(page);
  return job.accounts.every((id,i) => {
    const a = settings.accounts.find(x=>x.id===id), st = state?.accounts?.[id];
    return a && a.page === pair.page && live.includes(a.platform) && a.posting?.on === true &&
      st?.status === "posting" && (!st.page || st.page === a.page) && (!st.phone || st.phone === job.phones[i]) &&
      (a.phone || st.phone) === job.phones[i] && label(a.handle) === label(job.handles[i]) &&
      !F.blocked(a.id) && !F.blocked(F.idOf(a.platform,a.handle));
  });
}

function uploadMatches(r,item,job,me) {
  const p = r?.planner, d = r?.libraryCaption;
  return mayPlan(r,me) && r.state === "ready" && !r.taken && !r.putBacks?.length && r.name === item.name &&
    r.sha256 === item.sha256 && r.autoCaption === item.captionRequest && p?.shelf === "draft" &&
    p.version === item.version && p.order === item.order && p.batch === job.batch && p.group === job.group &&
    d && p.voice === d.voice && !d.previous && (d.retryOf || d.answered || d.version) === r.autoCaption &&
    (!r.hers || job.photoConsent) && (r.youtubeFile?.sha256 || "") === item.short;
}

function cleanRequest(b,me) {
  if (!permitted(me)) fail("Calendar booking access required.",403);
  const strings = x => Array.isArray(x) && x.length && x.length <= 3 &&
    x.every(v => typeof v === "string" && v.length && v.length <= 160);
  if (typeof b?.batch !== "string" || !uuid.test(b.batch) || typeof b.bulk !== "boolean" ||
      !strings(b.accounts) || !strings(b.handles) || !strings(b.phones) ||
      b.accounts.length !== b.phones.length || b.accounts.length !== b.handles.length ||
      typeof b.group !== "string" || !b.group || typeof b.photoConsent !== "boolean" ||
      !Array.isArray(b.items) || !b.items.length || (!b.bulk && b.items.length !== 1))
    fail("Check the selected videos and accounts.",400);
  const items = b.items.map((row,order) => {
    if (typeof row?.name !== "string" || !/^up[a-z0-9]{6,22}$/.test(row.name) ||
        typeof row.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(row.sha256) ||
        typeof row.captionRequest !== "string" || !/^[a-f0-9]{32}$/.test(row.captionRequest) ||
        row.version !== 1) fail("Check the selected videos.",400);
    return {name:row.name,sha256:row.sha256,captionRequest:row.captionRequest,version:row.version,order};
  });
  check(namesOf(items).size === items.length);
  return {actor:identity(me),batch:b.batch,group:b.group,bulk:b.bulk,photoConsent:b.photoConsent,
    accounts:b.accounts,handles:b.handles,phones:b.phones,items};
}

export async function registerAutomatic(s,b,me,now) {
  const request = cleanRequest(b,me);
  const fingerprint = createHash("sha256").update(JSON.stringify(request)).digest("hex");
  const batch = request.batch, ack = {ok:true,batch,count:request.items.length};
  async function previous() {
    const existing = await get(s,closed(batch)) || await get(s,open(batch));
    if (existing) check(existing.fingerprint === fingerprint);
    return !!existing;
  }
  if (await previous()) return ack;
  const records = await Promise.all(request.items.map(item => readUpload(s,item)));
  const settings = records[0]?.planner;
  check(settings && settings.group === request.group && settings.day && (!settings.end || settings.end >= settings.day) &&
    (settings.mode !== "range" || settings.end) && (settings.mode !== "pace" || settings.pace > 0));
  const job = {...request,...destination(request,settings),fingerprint,at:now};
  for (const [i,r] of records.entries()) {
    const item = job.items[i];
    item.short = r?.youtubeFile?.sha256 || "";
    if (r?.libraryCaption?.pointer) item.pointer = r.libraryCaption.pointer;
    check(uploadMatches(r,item,job,me) && uniform(r.planner) === uniform(settings) &&
      r.readyAt <= now && now-r.readyAt < P.OWN_STALE_MS);
  }
  if (!await targetsMatch(s,job)) fail(targetIssue);
  if (!await create(s,open(batch),job)) check(await previous());
  return ack;
}

// Allocate all the openings before booking the first video. A batch that
// spans many invocations must not start its videos-per-day count over.
async function allocate(s,job,me,now) {
  const block = reason => job.items.map(() => ({reason}));
  if (!me) return block(accessIssue);
  if (!await targetsMatch(s,job)) return block(targetIssue);
  const records = await Promise.all(job.items.map(item => readUpload(s,item)));
  let pending = false;
  const items = [], picks = [];
  let settings;
  // 28 Dec 2026 (HQ audit): captions can land hours after the upload was accepted. A Start day that has passed
  // begins today. A caption nobody answered in CAPTION_WAIT_MS no longer holds the other videos.
  const today = F.dayOf(now,"Europe/Dublin");
  const overdue = now-job.at >= CAPTION_WAIT_MS;
  for (const [i,r] of records.entries()) {
    const item = job.items[i];
    let reason;
    if (!uploadMatches(r,item,job,me)) reason = uploadIssue;
    else if (r.libraryCaption.state === "pending") { if (overdue) reason = captionLate; else pending = true; }
    else if (r.planner.end && r.planner.end < today) reason = datesPassed;
    else if (r.planner.pinDay && r.planner.pinDay < today) reason = pinPassed;
    else if (r.libraryCaption.state !== "ready" || !r.libraryCaption.text || r.libraryCaption.source !== "codex")
      reason = "Check the caption in Drafts.";
    else if ((!job.pair.phone || job.accounts.some(id=>id.startsWith("youtube:"))) &&
        !["original","attached"].includes(P.shortStatus(r))) reason = "Add a YouTube Short in Drafts.";
    else {
      const p = settings = r.planner;
      items.push({id:item.name,kind:job.kind,accounts:job.accounts,handles:job.handles,phones:job.phones,
        pair:job.pair,day:p.pinDay,time:p.pinTime,photoConsent:!!r.hers && job.photoConsent,captionVersion:r.libraryCaption.version});
    }
    picks.push(reason ? {reason} : null);
  }
  if (pending) return null;
  if (!items.length) return picks;
  // Slot searches only read. Use one snapshot for the full selection, then
  // revalidate every individual booking against fresh Calendar reads.
  const snapshot = readOnce({get:(...args)=>s.get(...args)});
  const {mode,pace,spread,day,end} = settings;
  let unreadable = false;
  const request = async (_,body) => {
    try { return {s:200,j:await F.calendarSlots(snapshot,body,now)}; }
    catch (e) {
      if (!(e instanceof EditsError) || e.status>=500) unreadable = true;
      return {s:e.status || 503};
    }
  };
  const {list,problems,assigned} = await Plan.allocate({
    items,start:day < today ? today : day,end:job.bulk ? end : "",pace:job.bulk && mode==="pace" ? pace : 0,
    spread:job.bulk && mode!=="next" && spread,range:job.bulk && mode==="range",request
  });
  if (unreadable) throw new Error("Cannot read Calendar openings");
  let index = 0;
  return picks.map(issue => {
    if (issue) return issue;
    const i = index++, item = list[i], pick = assigned.get(item);
    if (problems[i] || !pick?.times) return {reason:why(problems[i] || pick)};
    return {day:pick.day,time:pick.time,times:pick.times,captionVersion:item.captionVersion};
  });
}

const booked = day => ({status:"booked",day});
const attention = reason => ({status:"attention",reason});
const checking = () => ({status:"checking",reason:unknown});
const outcome = (job,i) => parts(job.batch)+"result/"+i;
const application = (job,i) => parts(job.batch)+"apply/"+i;
const outcomes = (s,job) => Promise.all(job.items.map((_,i) => get(s,outcome(job,i))));
const schedule = async s => (await get(s,F.POSTS))?.items || [];
const active = p => !["cancelled","removed"].includes(p.status);

// Read-only guard for deleting a draft. An accepted Upload & plan can still
// own the video before Calendar takes it, even while Codex is writing.
export async function assertDraftIdle(s,r) {
  const batch = r.planner.batch;
  const [posts,job] = await Promise.all([schedule(s),
    r.autoCaption && uuid.test(batch) ? get(s,open(batch)) : null]);
  if (posts.some(p => p.edit === r.name && active(p)))
    fail("This video has posts in Calendar and can’t be deleted.");
  const index = job?.items.findIndex(item => item.name === r.name) ?? -1;
  if (index >= 0 && (await get(s,outcome(job,index)))?.status !== "attention")
    fail("HQ is scheduling this video. Check Calendar before deleting it.");
}

const recorded = (job,i,pick,posts) => job.accounts.every(account => posts.some(p =>
  p.edit === job.items[i].name && p.account === account && p.day === pick.day && active(p) &&
  p.captionVersion === pick.captionVersion && p.captionSource === "codex" &&
  F.hmOf(p.at,"Europe/Dublin") === pick.times[apps.indexOf(account.split(":")[0])]));

// Validate the current editor, current destinations and original upload
// again, even if a different function instance allocated the batch.
async function validate(s,job,i,pick,auth) {
  const item = job.items[i];
  const [me,r,valid,posts] = await Promise.all([
    authFor(job,auth),readUpload(s,item),targetsMatch(s,job),schedule(s)
  ]);
  if (!me) return {reason:accessIssue};
  if (!valid) return {reason:targetIssue};
  if (!uploadMatches(r,item,job,me) || r.libraryCaption.version !== pick.captionVersion ||
      r.libraryCaption.state !== "ready" || r.libraryCaption.source !== "codex" ||
      posts.some(p => p.edit === item.name)) return {reason:uploadIssue};
  return {me,consent:!!r.hers && job.photoConsent};
}

async function applyOne(s,job,i,pick,options) {
  const {now,auth,titles} = options;
  const item = job.items[i];
  const claim = application(job,i);
  const reconcile = async () => recorded(job,i,pick,await schedule(s)) ? booked(pick.day) : checking();
  const started = await get(s,claim);
  if (started) {
    // An interrupted response may have landed. Never submit twice, including
    // when the user has since cancelled the confirmed posts.
    if (now()-started.at < 120000) return null;
    return reconcile();
  }
  // An overlapping run can see a taken video between the winning claim
  // and Calendar's write. Only a claim winner can report failure as well.
  const acquire = () => create(s,claim,{at:now(),token:randomUUID()});
  const decline = async reason => await acquire() ? attention(reason) : null;
  const before = await validate(s,job,i,pick,auth);
  if (before.reason) return decline(before.reason);
  const row = {id:item.name,accounts:job.accounts,handles:job.handles,pair:job.pair,
    held:!job.pair.phone,photoConsent:before.consent,...pick};
  const body = Plan.addBody(row,pick);
  const preview = await F.calendar(s,body,now(),false,titles,before.me.owner ? null : before.me);
  if (!Plan.matches(preview,row,false)) return decline(missed);
  if (!await acquire()) return null;
  const current = await validate(s,job,i,pick,auth);
  if (current.reason) return attention(current.reason);
  try {
    const receipt = await F.calendar(s,{...body,rev:preview.rev},now(),true,titles,current.me.owner ? null : current.me);
    if (Plan.matches(receipt,row,true) && receipt.rev === preview.rev && receipt.destinationRev === preview.destinationRev)
      return booked(pick.day);
    if (receipt?.applied === false && (receipt.stale || receipt.refusal) && receipt.refusal?.code !== "held")
      return attention(missed);
  } catch {
    // A missing receipt is not evidence that the schedule write failed.
  }
  return reconcile();
}

function progress(job,results,picks,now) {
  const placed = results.filter(r => r?.status === "booked");
  const issues = results.filter(r => r?.status === "attention");
  const uncertain = results.some(r => r?.status === "checking");
  const pending = uncertain ? 0 : job.items.length - placed.length - issues.length;
  const state = uncertain ? "checking" : pending ? (picks ? "scheduling" : "writing") : issues.length ? "attention" : "done";
  return {batch:job.batch,count:job.items.length,booked:placed.length,posts:placed.length*job.accounts.length,
    pending,issues:issues.length,firstDay:placed.map(r=>r.day).sort()[0] || "",state,updatedAt:now,
    reason:uncertain ? unknown : issues[0]?.reason || ""};
}

async function finish(s,job,summary,results) {
  const bookings = results.flatMap((r,i) => r?.status === "booked" ? [{name:job.items[i].name,day:r.day}] : []);
  const key = closed(job.batch);
  await create(s,key,{actor:job.actor,fingerprint:job.fingerprint,summary,accounts:job.accounts,bookings});
  await retire(s,job.batch,summary);
}
const receiptLifetime = state => state === "done" ? 15*60000 : 86400000;
async function retire(s,batch,{updatedAt:at,state}) {
  await create(s,recent(F.dayOf(at,"Europe/Dublin"))+(at+receiptLifetime(state))+"/"+batch,{batch});
  await s.delete(open(batch));
}

async function advance(s,job,options) {
  const {batch} = job, {now,auth} = options;
  const done = await get(s,closed(batch));
  if (done) return retire(s,batch,done.summary);
  const allocation = parts(batch)+"slots";
  let picks = await get(s,allocation);
  if (!picks) {
    // A caption answer need not read every video in every batch. The queue
    // index is a hint only. Idle heartbeats always check the actual uploads,
    // including after orphaned markers, a replacement request or a missed wake.
    if (options.writing && job.items.length > 1) {
      const queued = await options.writing();
      if (job.items.some(item=>queued.has(item.pointer))) return;
    }
    const me = await authFor(job,auth);
    picks = await allocate(s,job,me,now());
    if (!picks || !await create(s,allocation,picks)) return;
  }
  const results = await outcomes(s,job);
  for (const [i,pick] of picks.entries()) {
    if (results[i]?.status === "checking") break;
    if (results[i]) continue;
    if (!options.left || Date.now() >= options.until) return;
    const result = pick.reason ? attention(pick.reason) : await applyOne(s,job,i,pick,options);
    if (!result || !await create(s,outcome(job,i),result)) return;
    results[i] = result;
    options.left--;
    if (result.status === "booked") options.booked++;
    if (result.status === "checking") break;
  }
  await finish(s,job,progress(job,results,picks,now()),results);
}

// 28 Dec 2026 (HQ audit): an accepted batch could not be stopped while it waited for its captions. Stopping claims
// the batch's allocation with a reason for every video (the same single claim a real allocation makes, so a booking
// that has started always wins), then closes it. Nothing is booked and every video stays in Drafts.
export async function cancelAutomatic(s,b,me,now) {
  if (!permitted(me)) fail("Calendar booking access required.",403);
  if (typeof b?.batch !== "string" || !uuid.test(b.batch)) fail("Choose the upload to stop.",400);
  const job = await get(s,open(b.batch));
  if (!job || !samePerson(job,me)) fail("That upload is no longer waiting.");
  const allocation = parts(job.batch)+"slots";
  const picks = job.items.map(() => ({reason:stoppedByHand}));
  if (await get(s,allocation) || !await create(s,allocation,picks)) fail("HQ has already started booking this upload. Check Calendar.");
  await advance(s,job,{now:()=>now,left:job.items.length,booked:0,until:Date.now()+16000});
  return {ok:true,batch:job.batch,count:job.items.length};
}

// Invoked by the existing content-worker heartbeat and by caption answers.
// A missed wake-up is harmless. Only authenticated upload commands are read.
export async function runAutomatic(s,{auth,now=Date.now,titles={},limit=3,batch,answer=false}={}) {
  const options = {auth,now,titles,left:limit,booked:0,until:Date.now()+16000};
  const list = batch ? [open(batch)] : await keys(s,root+"open/");
  if (answer) {
    let queue;
    options.writing = () => queue ||= waitingKeys(s).then(rows=>new Set(rows.map(r=>r.key)));
  }
  let failure;
  for (const key of list) {
    if (!options.left || Date.now() >= options.until) break;
    try {
      const job = await get(s,key);
      if (job) await advance(s,job,options);
    } catch (e) {
      // A retryable read on one batch should not hold up another.
      failure ||= e;
    }
  }
  if (failure) throw failure;
  return {booked:options.booked};
}

// Return counts and dates to this editor only. Never return private request
// bodies, caption text, authorization details or cancelled bookings.
export async function automaticStatus(s,me,now,items) {
  if (!permitted(me)) return [];
  const today = F.dayOf(now,"Europe/Dublin");
  const [activeKeys,...days] = await Promise.all([keys(s,root+"open/"),
    keys(s,recent(today)),keys(s,recent(F.addDays(today,-1)))]);
  const pending = new Set(), summaries = new Map();
  // Filter expired receipts by index key before reading individual jobs.
  const recentKeys = days.flat().map(key=>key.split("/")).filter(parts=>Number(parts.at(-2))>now).map(parts=>parts.at(-1));
  const jobs = await Promise.all(activeKeys.map(k=>get(s,k)));
  let posts;
  const visible = async (rows,accounts) => {
    if (!rows.length) return true;
    posts ||= await schedule(s);
    return rows.every(row=>accounts.every(id=>posts.some(p =>
      p.edit === row.name && p.account === id && p.day === row.day && active(p))));
  };
  for (const job of jobs) {
    if (!samePerson(job,me)) continue;
    const picks = await get(s,parts(job.batch)+"slots");
    const results = picks ? await outcomes(s,job) : [];
    const live = progress(job,results,picks,job.at);
    for (const [i,item] of job.items.entries()) {
      if (!results[i] && live.pending) pending.add(item.name);
    }
    const placed = results.flatMap((r,i) => r?.status === "booked" ? [{name:job.items[i].name,day:r.day}] : []);
    if (!await visible(placed,job.accounts)) {
      // Some rows changed while the remaining uploads were still processing.
      live.booked = live.posts = 0;
      live.firstDay = "";
    }
    summaries.set(job.batch,live);
  }
  for (const row of items || []) if (pending.has(row.id)) row.autoPending = true;
  const history = await Promise.all(recentKeys.map(batch=>get(s,closed(batch))));
  for (const entry of history) {
    if (!samePerson(entry,me)) continue;
    const summary = entry.summary;
    if (now-summary.updatedAt >= receiptLifetime(summary.state)) continue;
    if (await visible(entry.bookings,entry.accounts)) summaries.set(summary.batch,summary);
  }
  const byTime = Array.from(summaries.values()).sort((a,b)=>b.updatedAt-a.updatedAt);
  return [...byTime.filter(x=>x.pending),...byTime.filter(x=>!x.pending).slice(0,3)];
}
