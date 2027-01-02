/* Caption drafts belong to one verified personal upload. Only the Mac may read a
   pending request's video. A booking takes a copy, never a live link to a draft. */
import { randomUUID, createHash } from "node:crypto";
import { mutate } from "./staff.mjs";
import { EditsError, groupLabel, isUploadGroup } from "./edits.mjs";
import { isVoice, mayReadUpload } from "./upload-planner.mjs";
import { stripHashtags } from "./hashtags.mjs";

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
/* 29 Dec 2026 (Luke: "for hashtags i want to be able to write those always"): a Codex/Claude draft is the description
   only. Any hashtag it still writes is taken out here; the post's hashtags come from Luke's own box. */
function text(value,auto=false) {
  const raw = typeof value==="string" ? value.replace(/\r\n?/g,"\n") : "";
  const clean = stripStock(auto ? stripHashtags(raw) : raw);
  if(!clean || clean.length>(auto?280:2200) || /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(clean))
    fail("Enter a caption of up to "+(auto?280:2200)+" characters.",400);
  if(auto && (operatorCheck(clean) || (clean.match(/[💋🔥😏🖤🌙]/gu)||[]).length>1))
    fail("Try a new draft with plain text.",400);
  if(auto && (/@|(?:https?:|www\.|[\w-]+\.(?:com|org|io|net|link|co|me|ai|tv)\b)|[<>{}]/i.test(clean) ||
      clean.length<2 || (clean.match(/#/g)||[]).length>3 || clean.split(/[\n\u2028\u2029]/u).length>2 || !/[\p{L}\p{N}]/u.test(clean.replace(/#\S+/gu,""))))
    fail("Try a new draft without links, mentions or a long list of tags.",400);
  return clean;
}
// The voice belongs to the specific request, even if the user changes their
// next choice before the worker polls. Legacy jobs keep their original shape.
const voiceOf = d => isVoice(d?.voice) ? {voice:d.voice} : {};
// English creator and fan captions share the same writer. Check its line
// without hashtags so #MyLook can't pass as first-person copy. Hashtags are
// no longer the writer's job (29 Dec 2026), so they are not checked here.
const speaker = /(?<![\p{L}\p{N}_])(?:i|me|my|mine|myself|im|ive|imma)(?![\p{L}\p{N}_])/iu;
const pluralSpeaker = /(?<![\p{L}\p{N}_])(?:we|us|our|ours|ourselves)(?![\p{L}\p{N}_])/iu;
function checkSuggestion(caption,voice) {
  const line=caption.replace(/#\S+/gu,"");
  const first=speaker.test(line);
  if(voice==="first" ? !first : first || pluralSpeaker.test(line))return voice==="first" ?
    "This draft still needs a first-person caption. Choose Rewrite or write your own." :
    "This draft still speaks in the first person. Choose Rewrite or write your own.";
  return "";
}
function current(d) {
  return d?.text ? {text:d.text,by:d.by,source:d.source,frames:d.frames||0,...voiceOf(d)} : null;
}
export function view(r) {
  const d = r?.own && r.libraryCaption;
  if(!d)return null;
  return {version:d.version,state:d.state,text:d.text||"",by:d.by||"",source:d.source||"",
    frames:d.frames||0,updatedAt:d.updatedAt,reason:d.reason||"",undo:!!d.previous?.text,...voiceOf(d),
    ...(r.planner && !r.taken && d.answered ? {answered:d.answered} : {}),
    ...(r.planner && !r.taken && d.retryOf ? {retryOf:d.retryOf} : {}),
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
async function queue(store,r,now,voice) {
  if(voice!==undefined && !isVoice(voice))fail("Choose First person or General.",400);
  const version=id(), k=PREFIX+now+"-"+version+".json";
  const ref={name:r.name,sha256:r.sha256,version,at:now};
  const wrote=await store.setJSON(k,ref,{onlyIfNew:true});
  if(wrote?.modified===false || (!wrote?.etag && (await read(store,k))?.version!==version))
    fail("Could not save this caption request. Please try again.",503,"retry");
  return {state:"pending",version,updatedAt:now,pointer:k,...voiceOf({voice})};
}
export async function begin(store,r,now) {
  if(!valid(r)||r.state!=="uploading")gone();
  return queue(store,r,now,r.planner?.voice);
}
/* 29 Dec 2026: "Write it myself" in New post: no request goes to the Mac. The draft waits for the uploader's own
   description (Save); Rewrite still asks Codex later. Nothing can be scheduled until it is saved. */
export function manual(r,now) {
  if(!valid(r)||r.state!=="uploading")gone();
  return {state:"manual",version:id(),updatedAt:now,...voiceOf({voice:r.planner?.voice})};
}
function pending(r,ref) {
  return ready(r,ref.name) && r.sha256===ref.sha256 && r.libraryCaption?.state==="pending" &&
    r.libraryCaption.version===ref.version;
}
function validRef(ref) {
  return ref && typeof ref.name==="string" && VIDEO.test(ref.name) && typeof ref.sha256==="string" &&
    SHA.test(ref.sha256) && typeof ref.version==="string" && VERSION.test(ref.version);
}
/* 26 Dec 2026 (Luke: "add a video myself ... for the new niches"): a video uploaded for one named niche
   (group "own", posts.mjs ownNicheKinds) tells Codex its niche's name as the category, the name it was filed with */
const ownCategory=r=>r.group==="own" && typeof r.ownLabel==="string" ? r.ownLabel.replace(/[\u0000-\u001f<>]/g," ").trim().slice(0,60) : "";
/* 2 Jan 2027: an upload category (Couples & romance, Memes) goes by its name too: the Mac's caption worker knows the Make
   kinds by key and takes any other short name as "<name> niche video" (mac-worker library_captions.py kind_text) */
const uploadCategory=r=>isUploadGroup(r.group) ? groupLabel(r.group) : "";
export async function waitingKeys(store) {
  return (await store.list({prefix:PREFIX})).blobs||[];
}
export async function waiting(store,now,titles={}) {
  const keys=await waitingKeys(store);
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
    result.push({name:r.name,version:ref.version,sha256:r.sha256,size:r.size,chunks:r.chunks,category:r.hers?"stock-hers":ownCategory(r)||uploadCategory(r)||r.group,
      song:Object.hasOwn(titles,r.song)?titles[r.song]:"",rewrite:!!(r.libraryCaption.previous||r.libraryCaption.retryOf),
      hashtags:false,...voiceOf(r.libraryCaption)});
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
  let replacement;
  const result=await mutate(store,key(b.name),null,async r=>{
    if(!ready(r,b.name)||r.sha256!==b.sha256)gone();
    if(r.libraryCaption?.answered===b.version || r.libraryCaption?.retryOf===b.version) {
      // Another copy of this reply won the write. A spare marker from this
      // attempt must not crowd the bounded worker poll for the rest of a batch.
      const remove=replacement?.pointer!==r.libraryCaption.pointer ? replacement?.pointer : null;
      return {skip:true,value:{already:true,remove}};
    }
    if(!pending(r,b))gone();
    const d=r.libraryCaption, base={version:id(),updatedAt:now,answered:b.version,...voiceOf(d),
      ...(d.retryOf?{retryOf:d.retryOf}:{}),previous:d.previous||null};
    const calendar=r.planner && isVoice(d.voice);
    let problem="",caption;
    if(b.error) {
      if(b.caption||!Object.hasOwn(reasons,b.error))fail("Unknown caption failure.",400);
      problem=reasons[b.error];
    } else {
      if(!Number.isInteger(b.frames)||b.frames<1||b.frames>8)fail("Check how many frames were used.",400);
      // 29 Dec 2026: a reply that was only hashtags is a failed draft (one retry, then an error in Ready), never a
      // refusal that leaves the request pending for the worker to answer the same way again.
      const onlyTags=typeof b.caption==="string" && !!b.caption.trim() && !stripHashtags(b.caption);
      if(!onlyTags)caption=text(b.caption,true);
      // Replies saved before the worker upgrade had no provider. Preserve their provenance on replay.
      if((calendar || Object.hasOwn(b,"provider")) && b.provider!=="codex")fail("Unknown caption provider.",400);
      if(onlyTags)problem="The draft was only hashtags. Choose Rewrite or write the description yourself.";
      else if(d.previous?.text?.toLowerCase()===caption.toLowerCase()) {
        if(!calendar)fail("Write a different caption.",400);
        problem="Codex repeated the previous caption. Choose Rewrite, Undo or write your own.";
      } else if(calendar)problem=checkSuggestion(caption,d.voice);
    }
    // At most one replacement per request, including when the writer itself
    // rejected the tags. A concurrent planner save can re-run this mutation.
    // Only the pointer on the current draft grants access to the video.
    if(problem && calendar && !d.retryOf && (!b.error || b.error==="rejected")) {
      replacement ??= await queue(store,r,now,d.voice);
      r.libraryCaption={...replacement,retryOf:d.version,previous:base.previous};
    } else if(problem) {
      r.libraryCaption={...base,state:"error",reason:problem};
    } else {
      const author=b.provider==="codex"?"Codex":"Claude";
      r.libraryCaption={...base,state:"ready",by:author,source:author.toLowerCase(),text:caption,frames:b.frames};
    }
    return {value:{remove:d.pointer}};
  });
  if(result.remove)await store.delete(result.remove).catch(()=>{});
  return {ok:true,...(result.already?{already:true}:{})};
}
export async function status(store,name,me) {
  if(!VIDEO.test(name))gone();
  const r=await read(store,key(name));
  if(!ready(r,name)||!r.libraryCaption)gone();
  if(me && !mayReadUpload(r,me))fail("Use the login that uploaded this video.",403,"forbidden");
  return {name,draft:view(r)};
}
// A person can finish typing even if the answer to that exact request has
// just landed. Never leapfrog another person's save, rewrite, undo or booking.
function canChange(d,b) {
  if(d?.version===b.version)return true;
  if(b.action!=="save")return false;
  // Typing may span both attempts. A human edit, Undo or explicit Rewrite
  // always starts a different chain with neither original request ID.
  return d?.retryOf===b.version || (d?.answered===b.version &&
    ((d.state==="ready" && ["codex","claude"].includes(d.source)) || d.state==="error"));
}
export async function update(store,b,now,me) {
  if(typeof b?.name!=="string"||!VIDEO.test(b.name)||typeof b.version!=="string"||!VERSION.test(b.version)||!me?.name)gone();
  const r=await read(store,key(b.name));
  if(!ready(r,b.name)||!r.libraryCaption)gone();
  if(!mayReadUpload(r,me))fail("Use the login that uploaded this video.",403,"forbidden");
  if(!canChange(r.libraryCaption,b))stale();
  const voice=b.voice===undefined ? r.planner?.voice || r.libraryCaption.voice : b.voice;
  const pendingRequest=b.action==="rewrite"?await queue(store,r,now,voice):null;
  const result=await mutate(store,key(b.name),null,cur=>{
    if(!ready(cur,b.name)||r.sha256!==cur.sha256||cur.by!==r.by||!mayReadUpload(cur,me))gone();
    const d=cur.libraryCaption;
    if(!canChange(d,b))stale();
    const base={version:id(),updatedAt:now,state:"ready"};
    if(pendingRequest)cur.libraryCaption={...pendingRequest,previous:current(d)||d.previous||null};
    else if(b.action==="save")cur.libraryCaption={...base,...voiceOf(d),by:me.name,source:"manual",text:text(b.caption),previous:current(d)||d.previous||null};
    else if(b.action==="undo"&&d.previous?.text)cur.libraryCaption={...base,...d.previous,previous:current(d)};
    else fail("Choose Save, Rewrite or Undo.",400);
    return {value:{draft:view(cur),remove:d.pointer}};
  });
  if(result.remove)await store.delete(result.remove).catch(()=>{});
  return {ok:true,name:b.name,draft:result.draft};
}
