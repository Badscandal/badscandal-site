/* One reference lives outside Review, Library, uploads and all download links. Only the owner can
   attach it. Only a Mac holding the corresponding job can fetch a part. Nothing here makes an edit. */
import { createHash, randomBytes } from "node:crypto";
import { EditsError, validateJobs, groupOfJob, movieReference, MOVIE_REFERENCES, MAX_EDITS } from "./edits.mjs";
import { mutate } from "./staff.mjs";
import { CHUNK_BYTES } from "./posts.mjs";

export const VERSION = "codex-direct-1";
const DAY = 86400000;
export const MAX_REFERENCE = 600 * 1024 * 1024;
const hash = data => createHash("sha256").update(data).digest("hex");
const idRe = /^r[a-f0-9]{32}$/;
const jobRe = /^j[a-z0-9]{6,20}$/;
const shaRe = /^[a-f0-9]{64}$/;
const stamp = id => "direction/ref/" + id + ".json";
const part = (id, index, digest) => "direction/data/" + id + "/" + index + "-" + digest;
const fail = (message, status=400) => { throw new EditsError(message, status, "direction"); };
const checkId = id => { if (typeof id !== "string" || !idRe.test(id)) fail("Unknown reference.",404); };
const indexOf = (value, file) => {
  if (!file || !/^(?:0|[1-9]\d{0,2})$/.test(String(value)) || Number(value) >= file.parts) fail("Unknown reference part.",404);
  return Number(value);
};
const read = (store, key) => store.get(key,{type:"json"});

export async function begin(store, b, now) {
  if (!["mp4","mov","m4v"].includes(b?.format) || !Number.isSafeInteger(b.size) || b.size < 16 || b.size > MAX_REFERENCE)
    fail("Choose an MP4, MOV or M4V reference up to 600 MB.");
  const id="r"+randomBytes(16).toString("hex");
  const rec={id, format:b.format, size:b.size, parts:Math.ceil(b.size/CHUNK_BYTES), got:{}, state:"uploading", at:now};
  const result=await store.setJSON(stamp(id),rec,{onlyIfNew:true});
  if (result?.modified===false) fail("Please select the reference again.",409);
  return {ok:true,id,parts:rec.parts,chunkSize:CHUNK_BYTES};
}

export async function put(store, id, index, bytes, digest, now) {
  checkId(id);
  const rec=await read(store,stamp(id)), i=indexOf(index,rec);
  const expected=Math.min(CHUNK_BYTES,rec.size-i*CHUNK_BYTES);
  if (rec.state!=="uploading" || now-rec.at>DAY) fail("Choose the reference again.",409);
  if (bytes.length!==expected || !shaRe.test(digest) || digest!==hash(bytes)) fail("Reference transfer was incomplete.");
  if (!i && Buffer.from(bytes).toString("ascii",4,8)!=="ftyp") fail("This file is missing its video header.");
  if (rec.got[i] && rec.got[i]!==digest) fail("That part belongs to a different file.",409);
  // Content-addressed parts cannot overwrite a verified piece even when two requests race.
  await store.set(part(id,i,digest),bytes);
  await mutate(store,stamp(id),null,cur=>{
    if (cur?.state!=="uploading" || cur.got[i] && cur.got[i]!==digest) fail("The reference changed.",409);
    cur.got[i]=digest;
    return {value:true};
  });
  return {ok:true,i};
}

export async function finish(store, b, now) {
  checkId(b?.id);
  return mutate(store,stamp(b.id),null,cur=>{
    if (!cur || now-cur.at>DAY || !["uploading","ready"].includes(cur.state)) fail("Choose the reference again.",409);
    const digests=Array.from({length:cur.parts},(_,i)=>cur.got[i]);
    if (digests.some(d=>!shaRe.test(d))) fail("Some of the reference is still missing.",409);
    const fingerprint=hash(digests.join(""));
    if (fingerprint!==b.fingerprint) fail("The reference bytes do not match.",409);
    cur.fingerprint=fingerprint;
    cur.state="ready";
    return {value:{ok:true,id:cur.id,fingerprint}};
  });
}

async function clearBytes(store,id) {
  const keys=(await store.list({prefix:"direction/data/"+id+"/"})).blobs||[];
  for (let i=0;i<keys.length;i+=6) await Promise.all(keys.slice(i,i+6).map(x=>store.delete(x.key)));
}

// Remove only a temporary transport copy. Retain the immutable manifest for idempotent
// submissions and revisions. The dedicated mini stores all jobs' sources at the same hashed path.
export async function stored(store,b,now) {
  if (!jobRe.test(b?.job||"") || typeof b?.job!=="string" || typeof b?.worker!=="string" ||
      !b.worker || b.route!==VERSION || typeof b.sha256!=="string" || !shaRe.test(b.sha256))
    fail("Unknown source receipt.",404);
  const item=await read(store,"jobs/"+b.job+".json");
  const ref=item?.direction?.reference;
  if (item?.route!==VERSION || item?.worker!==b.worker || !["claimed","rendering"].includes(item?.state) ||
      ref?.source!=="file" || ref.id!==b.id || ref.fingerprint!==b.fingerprint || ref.size!==b.size)
    fail("This reference is unavailable.",404);
  checkId(ref.id);
  const key=stamp(ref.id);
  await mutate(store,key,null,cur=>{
    if (cur?.state!=="linked" || cur.request!==(item.direction.originalRequest || item.request) ||
        cur.size!==ref.size || cur.fingerprint!==ref.fingerprint || cur.stored && cur.stored.sha256!==b.sha256)
      fail("This reference does not match the stored copy.",409);
    if (cur.stored) return {skip:true};
    cur.stored={at:now,sha256:b.sha256};
    return {value:true};
  });
  const result=await discardTransport(store,ref.id);
  return {ok:true,stored:true,cleared:result};
}

async function discardTransport(store,id) {
  const key=stamp(id), file=await read(store,key);
  if (!file?.stored || file.state!=="linked") return false;
  if (file.cleared) return true;
  await clearBytes(store,id);
  await mutate(store,key,null,cur=>{
    if (!cur?.stored || cur.stored.sha256!==file.stored.sha256) return {skip:true};
    cur.cleared=true;
    return {value:true};
  });
  return true;
}

export async function tidy(store,now) {
  const keys=(await store.list({prefix:"direction/ref/"})).blobs||[];
  // Move through large libraries. Previously the first twenty permanent entries could starve all later ones.
  const begin=keys.length>20 ? Math.floor(now/60000)*20%keys.length : 0;
  for (const {key} of [...keys.slice(begin),...keys.slice(0,begin)].slice(0,20)) {
    const file=await read(store,key);
    if (!file || !idRe.test(file.id) || key!==stamp(file.id)) continue;
    if (file.state==="linked" && file.stored && !file.cleared) await discardTransport(store,file.id);
    if (file.state==="removing" || (now-file.at>DAY && ["uploading","ready"].includes(file.state))) {
      const drop=await mutate(store,key,null,cur=>{
        if (!cur || cur.state==="linked" || cur.at!==file.at) return {skip:true,value:false};
        cur.state="removing";
        return {value:true};
      });
      if (drop) { await clearBytes(store,file.id); await store.delete(key); }
    }
  }
}

export async function fetchPart(store, job, worker, index) {
  if (!jobRe.test(job||"")) fail("Unknown edit.",404);
  const item=await read(store,"jobs/"+job+".json");
  if (!worker || item?.worker!==worker || item.route!==VERSION || !["claimed","rendering"].includes(item.state))
    fail("This reference is unavailable.",404);
  const ref=item.direction?.reference;
  checkId(ref?.id);
  const file=await read(store,stamp(ref.id)), i=indexOf(index,file);
  if (file?.state!=="linked" || file.stored || file.request!==(item.direction.originalRequest || item.request) || file.fingerprint!==ref.fingerprint)
    fail("This reference is unavailable.",404);
  const digest=file.got[i];
  const bytes=await store.get(part(file.id,i,digest),{type:"arrayBuffer"});
  if (!bytes || hash(new Uint8Array(bytes))!==digest) fail("A reference part could not be verified.",409);
  return {bytes,digest};
}
const FEMALE = new Set(["badgirl","girlpower","journal"]);
const CINEMA = new Set(["anime","flow","lyric","dialogue"]);
export const FEMALE_ROUTE = "female-power-1";
const requestRe=/^[0-9a-f]{32}$/;
function text(s,n) {
  if (s==null) return "";
  if (typeof s!=="string" || s.length>n || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(s))
    fail("Shorten the direction and remove any unusual characters.");
  return s.trim();
}

export function accepts(b, mode) {
  if (mode!=="mac") fail("Make needs the Mac mini. No cloud substitute is enabled.",409);
  if (!b || b.model!=="codex" || b.makerPolicy!==VERSION || !requestRe.test(b.request || "") || typeof b.request!=="string")
    fail("Make has changed. Refresh HQ to request a Codex edit.",409);
  if (FEMALE.has(b.editStyle)) {
    if (b.direction!=null || b.look==="mix") fail("Only Movie and Anime accept an editing reference.");
    return FEMALE_ROUTE;
  }
  if (!CINEMA.has(b.editStyle) && !(b.look==="mix" && b.editStyle==null)) fail("Choose Movie, Anime or Female Power.");
  if (!b.direction || typeof b.direction!=="object" || Array.isArray(b.direction)) fail("Choose a reference for Codex.");
  return VERSION;
}

async function link(store, b, jobs, now, owner) {
  const d=b.direction;
  const note=text(d.note,1200), film=text(d.film,140);
  if (d.reference==="file") {
    if (!owner) fail("Owner access required for private references.",403);
    checkId(d.id);
    const reference=await mutate(store,stamp(d.id),null,cur=>{
      const retry=cur?.state==="linked" && cur.request===b.request;
      if (!cur || (!retry && (cur.state!=="ready" || now-cur.at>DAY)) || cur.fingerprint!==d.fingerprint)
        fail("Select that reference again. Nothing new was sent.",409);
      const value={source:"file",id:d.id,format:cur.format,parts:cur.parts,size:cur.size,fingerprint:cur.fingerprint};
      if (retry) return {skip:true,value};
      cur.state="linked"; cur.request=b.request;
      return {value};
    });
    return {reference,note,film};
  }
  if (d.id || d.fingerprint) fail("Check the attached reference.");
  const ref=d.reference;
  const guide=movieReference(ref);
  if (guide) {
    if (!owner) fail("Owner access required for private references.",403);
    if (jobs.length!==1 || jobs[0].editStyle!=="dialogue" || jobs[0].styles.length!==1 || jobs[0].styles[0]!==guide.style)
      fail("Choose the matching Movie look.");
    return {reference:{source:guide.key},note,film};
  }
  if (ref==="sparks" || ref==="keepsake") {
    if (jobs.some(j=>j.editStyle!=="anime" || j.treatment!==ref)) fail("Match the chosen rhythm and reference.");
    return {reference:{source:ref},note,film};
  }
  if (ref!=="library" || jobs.some(j=>["sparks","keepsake"].includes(j.treatment))) fail("Choose a reference that fits this edit.");
  return {reference:{source:"library"},note,film};
}

// The public submission path validates the normal style rules first, then binds the resulting
// jobs to a single, immutable request. A cached page or an old preset cannot choose a fallback.
export async function plan(store,b,songs,opts) {
  const route=accepts(b,opts.mode);
  // A named Mix produces one stable job per selected look. Grouping by style alone
  // would merge two different prints and make revisions pick the wrong reference.
  const source=b.direction?.reference;
  const mix=source==="movie-mix";
  const single=movieReference(source);
  const named=mix || !!single;
  if (named && (!opts.workerStyles?.includes("movieguide") || route!==VERSION))
    fail("Waiting for the Movie library on the Mac mini.",409);
  const validation={...opts,codex:true,forDirect:route===VERSION};
  let jobs, looks;
  if (mix) {
    const start=MOVIE_REFERENCES.findIndex(r=>r.key===b.direction.first);
    if (b.look!=="mix" || b.editStyle!=null || b.styles!=null || !b.vibe || start<0 ||
        !Number.isInteger(b.n) || b.n<1 || b.n>MAX_EDITS || !opts.workerStyles.includes("retro"))
      fail("Choose a Movie vibe and check the number of edits in Mix.");
    const cycle=[...MOVIE_REFERENCES.slice(start),...MOVIE_REFERENCES.slice(0,start)];
    looks=cycle.slice(0,b.n);
    const {look,...rest}=b;
    jobs=looks.map((r,i)=>validateJobs({...rest,editStyle:r.editStyle,styles:[r.style],
      n:Math.floor((b.n+cycle.length-1-i)/cycle.length)},songs,validation).jobs[0]);
  } else {
    if (single && (b.look!=null || b.editStyle!=="dialogue")) fail("Choose one Movie look.");
    jobs=validateJobs(b,songs,validation).jobs;
  }
  if (!jobs.length || jobs.some(j=>j.model!=="codex" ||
      (route===VERSION ? !CINEMA.has(j.editStyle) || !["anime","movie"].includes(groupOfJob(j))
                       : !FEMALE.has(j.editStyle) || !["stock","lines"].includes(groupOfJob(j)))))
    fail("The edit type changed. Refresh HQ.",409);
  const common=route===VERSION && !mix ? await link(store,b,jobs,opts.now,opts.owner) : null;
  const directions=mix ? await Promise.all(jobs.map((j,i)=>link(store,
    {...b,direction:{...b.direction,reference:looks[i].key}},[j],opts.now,opts.owner))) : jobs.map(()=>common);
  const bundle=jobs.map((j,i)=>({...j,route,...(route===VERSION ? {frame:"tall"} : {}),request:b.request,
    ...(directions[i]?{direction:directions[i]}:{}),...(named?{seconds:(looks?.[i] || single).seconds}:{}),
    group:groupOfJob(j),by:opts.by, ...(opts.preset ? {presetId:opts.preset} : {})}));
  return reserve(store,b.request,bundle,opts.now);
}

async function reserve(store, request, jobs, now) {
  const fingerprint=hash(JSON.stringify(jobs));
  const order=await mutate(store,"direction/requests/"+request+".json",null,cur=>{
    if (cur) {
      if (cur.fingerprint!==fingerprint) fail("This request was already used. Check Jobs before starting another.",409);
      return {skip:true,value:cur};
    }
    const ids=jobs.map((_,i)=>"j"+(now+i).toString(36)+hash(request+"-"+i).slice(0,10));
    const order={ids,now,fingerprint};
    return {replace:order,value:order};
  });
  return jobs.map((job,i)=>({job,key:order.ids[i],now:order.now+i}));
}

// Mark the original only after the new job is durable. A retry of the same
// request can repair a lost response. No feedback text is exposed to viewers.
export async function markRevision(store,job) {
  const prior=job.direction?.previous;
  if (!prior || job.route!==VERSION) return;
  await mutate(store,"edit/"+prior.edit+".json",null,receipt=>{
    if (receipt?.name!==prior.edit || receipt.job!==prior.job || !receipt.preview || !receipt.file ||
        receipt.recipe?.variant!=="ae-codex-direct" || receipt.recipe.model!=="codex")
      fail("Check the original in Review and the new cut in Jobs.",409);
    if (receipt.revisionId===job.id || receipt.revisionAt>job.createdAt) return {skip:true};
    receipt.revisionId=job.id;
    receipt.revisionAt=job.createdAt;
    return {};
  });
}

// Feedback belongs to one exact review cut, not the most recently created thread on the Mac.
export async function revision(store,b,now,by) {
  if (typeof b?.job!=="string" || typeof b.edit!=="string" || !jobRe.test(b?.job||"") || !requestRe.test(b?.request||"") || typeof b.request!=="string") fail("Choose a previous cut.");
  const feedback=text(b.feedback,1200);
  if (!feedback) fail("Tell Codex what to change.");
  const prior=await read(store,"jobs/"+b.job+".json");
  if (prior?.route!==VERSION || prior.state!=="done" || !Array.isArray(prior.edits) || !prior.edits.includes(b.edit) || !/^[a-z0-9_-]{1,140}$/i.test(b.edit))
    fail("That edit has no completed Codex session.",409);
  if (await read(store,"decision/"+b.edit+".json")) fail("This edit has already been decided. Start a new cut.",409);
  const proof=await read(store,"edit/"+b.edit+".json");
  if (proof?.job!==prior.id || proof.name!==b.edit || !proof.file || !proof.preview ||
      proof.recipe?.model!=="codex" || proof.recipe.variant!=="ae-codex-direct" || proof.recipe.job!==prior.id ||
      proof.recipe.id!==b.edit || proof.recipe.song!==prior.song || !prior.styles.includes(proof.recipe.style))
    fail("No matching review copy.",409);
  if (proof.revisionId) {
    const requested=await store.get("jobs/"+proof.revisionId+".json",{type:"json",consistency:"strong"});
    if (requested?.request!==b.request && !["failed","cancelled","done"].includes(requested?.state))
      fail("A revision is already in Jobs. Check it before asking for another cut.",409);
  }
  const fields=["song","styles","lang","seconds","tone","footage","mood","genre","editStyle","frame","treatment","couple","vibe","caption","group","model","route"];
  const assignment=Object.fromEntries(fields.filter(k=>Object.hasOwn(prior,k)).map(k=>[k,prior[k]]));
  const direction={reference:prior.direction.reference,film:prior.direction.film,note:prior.direction.note,
    previous:{job:prior.id,edit:b.edit},originalRequest:prior.direction.originalRequest || prior.request,feedback};
  return reserve(store,b.request,[{...assignment,frame:"tall",n:1,request:b.request,by,direction}],now);
}
// A direct retry is a new request with the original brief, never a fall back to the old planner.
// The owner cannot accidentally remake successful members of a partially completed batch.
export async function retry(store,b,now,by) {
  if (typeof b?.job!=="string" || !jobRe.test(b.job) || typeof b.request!=="string" || !requestRe.test(b.request)) fail("Choose a failed job.");
  const old=await read(store,"jobs/"+b.job+".json");
  if (old?.route!==VERSION || old.state!=="failed" || old.done || old.edits?.length || old.model!=="codex") fail("Check the original job before starting another.",409);
  const fields=["song","styles","n","lang","seconds","tone","footage","mood","genre","editStyle","frame","treatment","couple","vibe","caption","group","model","route"];
  const assignment=Object.fromEntries(fields.filter(k=>Object.hasOwn(old,k)).map(k=>[k,old[k]]));
  return reserve(store,b.request,[{...assignment,frame:"tall",by,request:b.request,direction:{...old.direction,
    retryOf:old.id,originalRequest:old.direction.originalRequest || old.request}}],now);
}
