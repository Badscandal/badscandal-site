/* Caption drafts belong to one verified personal upload. Only the Mac may read a
   pending request's video. A booking takes a copy, never a live link to a draft. */
import { randomUUID, createHash } from "node:crypto";
import { mutate } from "./staff.mjs";
import { EditsError } from "./edits.mjs";

const PREFIX = "library-drafts/";
const VIDEO = /^up[a-z0-9]{6,22}$/;
const VERSION = /^[a-f0-9]{32}$/;
const SHA = /^[a-f0-9]{64}$/;
const PIECE = 3 * 1024 * 1024;
const MAX = 200 * 1024 * 1024;
const id = () => randomUUID().replaceAll("-","");
const fail = (message,status=409,code="caption") => { throw new EditsError(message,status,code); };
const stale = () => fail("This caption changed. Check the latest version in Ready.",409,"changed");
const gone = () => fail("This request is no longer waiting.",409,"gone");
const key = name => "post/"+name+".json";
const valid = r => r?.own === true && VIDEO.test(r.name) && SHA.test(r.sha256) &&
  Number.isSafeInteger(r.size) && r.size>0 && r.size<=MAX && r.chunks===Math.ceil(r.size/PIECE);
const read = (store,k) => store.get(k,{type:"json",consistency:"strong"});
const ready = (r,name) => valid(r) && r.name===name && r.state==="ready" && !r.taken;
const stock = /#?\b(?:story\s*blocks|artgrid|pexels|envato|pond5|shutterstock)\b/gi;
export function stripStock(cap) {
  return String(cap || "").replace(stock, "").replace(/[ \t]{2,}/g, " ").split("\n").map((l) => l.trim()).join("\n").trim();
}
// Mirror the active Studio operator's type/paste rules only for new drafts.
// The uploader may use other symbols. Warn them in Ready without rewriting.
const operatorCheck = value => Array.from(value).some(ch =>
  (ch.codePointAt(0)>0xffff && !"💋🔥😏🖤🌙".includes(ch)) || /[\u200d\ufe0e\ufe0f\ud800-\udfff]/u.test(ch));
function text(value,auto=false) {
  const clean = typeof value==="string" ? stripStock(value.replace(/\r\n?/g,"\n")) : "";
  if(!clean || clean.length>(auto?280:2200) || /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(clean))
    fail("Enter a caption of up to "+(auto?280:2200)+" characters.",400);
  if(auto && (operatorCheck(clean) || (clean.match(/[💋🔥😏🖤🌙]/gu)||[]).length>1))
    fail("Try a new draft with plain text.",400);
  if(auto && (/@|(?:https?:|www\.|[\w-]+\.(?:com|org|io|net|link|co|me|ai|tv)\b)|[<>{}]/i.test(clean) ||
      clean.length<2 || (clean.match(/#/g)||[]).length>3 || clean.split(/[\n\u2028\u2029]/u).length>2 || !/[\p{L}\p{N}]/u.test(clean.replace(/#\S+/gu,""))))
    fail("Try a new draft without links, mentions or a long list of tags.",400);
  return clean;
}
function current(d) {
  return d?.text ? {text:d.text,by:d.by,source:d.source,frames:d.frames||0} : null;
}
export function view(r) {
  const d = r?.own && r.libraryCaption;
  if(!d)return null;
  return {version:d.version,state:d.state,text:d.text||"",by:d.by||"",source:d.source||"",
    frames:d.frames||0,updatedAt:d.updatedAt,reason:d.reason||"",undo:!!d.previous?.text,
    ...(d.text && operatorCheck(d.text)?{studioCheck:true}:{})};
}
export function snapshot(rec, body) {
  if(!rec?.own || !rec.libraryCaption)return {caption:"",status:"needs_caption"};
  const d=rec.libraryCaption;
  if(body?.captionVersion!==d.version)stale();
  if(d.state!=="ready"||!d.text)fail("Check the draft or save your own caption in Ready before scheduling.");
  return {caption:text(d.text),captionBy:d.by,captionSource:d.source,captionVersion:d.version,status:"scheduled"};
}
// Publish an opaque index entry first. Uncommitted entries grant no access and
// expire automatically. A crash after a successful upload cannot lose its request.
async function queue(store,r,now) {
  const version=id(), k=PREFIX+now+"-"+version+".json";
  const ref={name:r.name,sha256:r.sha256,version,at:now};
  const wrote=await store.setJSON(k,ref,{onlyIfNew:true});
  if(wrote?.modified===false || (!wrote?.etag && (await read(store,k))?.version!==version))
    fail("Could not save this caption request. Please try again.",503,"retry");
  return {state:"pending",version,updatedAt:now,pointer:k};
}
export async function begin(store,r,now) {
  if(!valid(r)||r.state!=="uploading")gone();
  return queue(store,r,now);
}
function pending(r,ref) {
  return ready(r,ref.name) && r.sha256===ref.sha256 && r.libraryCaption?.state==="pending" &&
    r.libraryCaption.version===ref.version;
}
function validRef(ref) {
  return ref && typeof ref.name==="string" && VIDEO.test(ref.name) && typeof ref.sha256==="string" &&
    SHA.test(ref.sha256) && typeof ref.version==="string" && VERSION.test(ref.version);
}
/* 26 Dec 2026 (Luke: "add a video myself ... for the bikequeen and dance queen"): a video uploaded for one named niche
   (group "own", posts.mjs ownNicheKinds) tells Codex its niche's name as the category, the name it was filed with */
const ownCategory=r=>r.group==="own" && typeof r.ownLabel==="string" ? r.ownLabel.replace(/[\u0000-\u001f<>]/g," ").trim().slice(0,60) : "";
export async function waiting(store,now,titles={}) {
  const keys=(await store.list({prefix:PREFIX})).blobs||[];
  const result=[];
  // Temporarily taken files may keep their request for a future return.
  // Rotate a bounded inspection window so they cannot starve the next upload.
  const start=keys.length>20 ? (Math.floor(now/30000)%Math.ceil(keys.length/20))*20 : 0;
  for(let n=0;n<Math.min(20,keys.length);n++) {
    const k=keys[(start+n)%keys.length].key;
    const ref=await read(store,k);
    if(!validRef(ref))continue;
    const r=await read(store,key(ref.name));
    if(!pending(r,ref) || r.libraryCaption.pointer!==k) {
      // Keep outstanding manual downloads recoverable if put back later.
      if(now-ref.at>600000 && r?.libraryCaption?.pointer!==k)await store.delete(k).catch(()=>{});
      continue;
    }
    result.push({name:r.name,version:ref.version,sha256:r.sha256,size:r.size,chunks:r.chunks,category:r.hers?"stock-hers":ownCategory(r)||r.group,
      song:Object.hasOwn(titles,r.song)?titles[r.song]:"",rewrite:!!r.libraryCaption.previous});
    if(result.length>=2)break;
  }
  return result;
}
export async function part(store,ref) {
  if(!validRef(ref)||!/^(?:0|[1-9]\d?)$/.test(String(ref.i)))gone();
  const r=await read(store,key(ref.name)),i=Number(ref.i);
  if(!pending(r,ref)||i>=r.chunks)gone();
  const raw=await store.get("postpart/"+ref.name+"/"+i,{type:"arrayBuffer",consistency:"strong"});
  const bytes=raw && new Uint8Array(raw), digest=r.got?.[i];
  if(!bytes||bytes.length!==Math.min(PIECE,r.size-i*PIECE)||!SHA.test(digest)||
     createHash("sha256").update(bytes).digest("hex")!==digest)fail("Video is incomplete.",503,"retry");
  return {bytes,digest};
}
const reasons={
  video:"Couldn’t read this video.", claude:"Couldn’t finish this draft.", codex:"Codex couldn’t finish this draft.",
  rejected:"The draft didn’t pass the caption checks.", offline:"Codex is unavailable on the Mac."
};
export async function answer(store,b,now) {
  if(!validRef(b))gone();
  const result=await mutate(store,key(b.name),null,r=>{
    if(!ready(r,b.name)||r.sha256!==b.sha256)gone();
    if(r.libraryCaption?.answered===b.version)return {skip:true,value:{already:true}};
    if(!pending(r,b))gone();
    const d=r.libraryCaption, base={version:id(),updatedAt:now,answered:b.version};
    if(b.error) {
      if(b.caption||!Object.hasOwn(reasons,b.error))fail("Unknown caption failure.",400);
      r.libraryCaption={...base,state:"error",reason:reasons[b.error],previous:d.previous||null};
    } else {
      if(!Number.isInteger(b.frames)||b.frames<1||b.frames>8)fail("Check how many frames were used.",400);
      const caption=text(b.caption,true);
      if(d.previous?.text?.toLowerCase()===caption.toLowerCase())fail("Write a different caption.",400);
      // Replies saved before the worker upgrade had no provider. Preserve their provenance on replay.
      if(Object.hasOwn(b,"provider") && b.provider!=="codex")fail("Unknown caption provider.",400);
      const author=b.provider==="codex"?"Codex":"Claude";
      r.libraryCaption={...base,state:"ready",by:author,source:author.toLowerCase(),text:caption,
        previous:d.previous||null,frames:b.frames};
    }
    return {value:{remove:d.pointer}};
  });
  if(result.remove)await store.delete(result.remove).catch(()=>{});
  return {ok:true,...(result.already?{already:true}:{})};
}
export async function status(store,name) {
  if(!VIDEO.test(name))gone();
  const r=await read(store,key(name));
  if(!ready(r,name)||!r.libraryCaption)gone();
  return {name,draft:view(r)};
}
// A person can finish typing even if the answer to that exact request has
// just landed. Never leapfrog another person's save, rewrite, undo or booking.
function canChange(d,b) {
  return d?.version===b.version || (b.action==="save" && d?.answered===b.version &&
    ((d.state==="ready" && ["codex","claude"].includes(d.source)) || d.state==="error"));
}
export async function update(store,b,now,me) {
  if(!VIDEO.test(b?.name)||!VERSION.test(b?.version)||!me?.name)gone();
  const r=await read(store,key(b.name));
  if(!ready(r,b.name)||!r.libraryCaption)gone();
  if(!canChange(r.libraryCaption,b))stale();
  if(!me.owner && r.by!==me.name)fail("Only the uploader or owner can change this caption.",403,"forbidden");
  const pendingRequest=b.action==="rewrite"?await queue(store,r,now):null;
  const result=await mutate(store,key(b.name),null,cur=>{
    if(!ready(cur,b.name)||r.sha256!==cur.sha256||cur.by!==r.by)gone();
    const d=cur.libraryCaption;
    if(!canChange(d,b))stale();
    const base={version:id(),updatedAt:now,state:"ready"};
    if(pendingRequest)cur.libraryCaption={...pendingRequest,previous:current(d)||d.previous||null};
    else if(b.action==="save")cur.libraryCaption={...base,by:me.name,source:"manual",text:text(b.caption),previous:current(d)||d.previous||null};
    else if(b.action==="undo"&&d.previous?.text)cur.libraryCaption={...base,...d.previous,previous:current(d)};
    else fail("Choose Save, Rewrite or Undo.",400);
    return {value:{draft:view(cur),remove:d.pointer}};
  });
  if(result.remove)await store.delete(result.remove).catch(()=>{});
  return {ok:true,name:b.name,draft:result.draft};
}
