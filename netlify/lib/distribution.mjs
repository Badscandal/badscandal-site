/* A separate journal survives renames and release removal. A remote attempt never
   expires into a new job. Only the owner sees and approves the precise handoff. */
import {createHmac, timingSafeEqual, randomUUID} from "node:crypto";
import {listReleaseSources as listReleases, mutate, sameSong, SELF_KIND, spDay} from "./staff.mjs";
import {KEY,hash,releasePack} from "./distribution-status.mjs";
const MIN=60000;
const choices=["artist","label","stores","territories"];
const required=["wav","artwork","language","explicit","genre","writers","copyright"];
const text=s=>typeof s==="string"?s.trim():"";
const subset=(p,keys)=>Object.fromEntries(keys.map(k=>[k,text(p?.[k])]));
const empty=()=>({jobs:[],seen:0});
const load=async store=>(await store.get(KEY,{type:"json",consistency:"strong"}))||empty();
const failed=error=>({skip:true,value:{error}});
const validHash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const validRef=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{4,60}$/.test(s);
const operative=j=>j&&!["revoked","submitted","retained"].includes(j.state);
const busy=j=>["creating","saved","submitting","reconcile"].includes(j.state);
const submissionStarted=j=>j.events.some(e=>e.state==="submitting");
const recoverable=j=>busy(j)||j.state==="prepared";
const accessStates=["human-check","sign-in","identity","catalogue","forbidden","expired","invalid","paired"];
const modes=["catalogue","assisted","automatic"];
const accountActions=["open","verify","enable"];
function cleanAccess(a){
  if(!a||!accessStates.includes(a.status))return null;
  if(a.status==="paired"?!modes.includes(a.mode):a.mode!=null)return null;
  return {status:a.status,mode:a.status==="paired"?a.mode:null};
}
function setAccess(d,info,now){
  if(info.status!==d.access?.status||info.mode!==d.access?.mode)d.accessRevision=(d.accessRevision||0)+1;
  d.access={...info,at:now};
}
function accessView(d,now){
  const live=d.access?.at>now-13*MIN&&d.access.at<=now+30000;
  const cmd=d.accessRequest;
  const info=live&&cleanAccess(d.access);
  return {revision:d.accessRevision||0,status:info?.status||"unknown",mode:info?.mode||null,at:d.access?.at||0,
    request:cmd?{action:cmd.action,state:cmd.expires<=now&&["queued","working"].includes(cmd.state)?"expired":cmd.state,expires:cmd.expires}:null};
}
function pendingAccess(d,now){
  return d.accessRequest?.expires>now&&["queued","working"].includes(d.accessRequest.state);
}
function accessTask(cmd){
  return {key:cmd.key,action:cmd.action,expires:cmd.expires};
}
export function macAuth(headers,body,secret,now){
  const at=headers.get("x-hq-time"), sig=headers.get("x-hq-signature");
  if(!secret || secret.length<16 || !/^\d{13}$/.test(at||"") || Math.abs(now-Number(at))>60000 || !validHash(sig))return false;
  const key=createHmac("sha256",secret).update("hq-distribution-v1").digest();
  return timingSafeEqual(Buffer.from(sig,"hex"),createHmac("sha256",key).update(at+"."+body).digest());
}
export function driveId(s){
  try{
    const u=new URL(s);
    if(u.origin!=="https://drive.google.com"||u.username||u.password)return "";
    const id=u.pathname.match(/^\/file\/d\/([\w-]+)(?:\/view)?\/?$/)?.[1] ||
      (["/open","/uc"].includes(u.pathname)?u.searchParams.get("id"):"");
    return /^[\w-]{12,128}$/.test(id||"")?id:"";
  }catch{return "";}
}
export function assess(r,all,now){
  const p=r.pack||{}, reasons=[], today=spDay(now);
  if(r.status!=="scheduled"||r.workspace==="label"||p.kind!==SELF_KIND)reasons.push("Only a scheduled self-release can enter this queue.");
  if(!text(r.title)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date||"")||!Number.isFinite(Date.parse(r.date))||
    new Date(r.date).toISOString().slice(0,10)!==r.date||r.date<=today)reasons.push("A title and future release day are required.");
  if(p.prehq==="Yes"||r.alreadyOut||text(p.isrc)||text(p.upc)||text(p.spotifyTrack)||r.releasedAt||
      (p.storeStatus&&p.storeStatus!=="not uploaded")||r.storeLog?.length||r.store?.history?.length||
      ["upload","approved"].some(k=>r.steps?.find(s=>s.key===k)?.status!=="todo"))
    reasons.push("Check previous distributor activity, codes and release steps.");
  const missing=required.filter(k=>!text(p[k]));
  if(missing.length)reasons.push("Complete the saved fields for "+missing.join(", ")+".");
  if(!["Yes","No","Clean version"].includes(p.explicit))reasons.push("Confirm the explicit lyrics setting.");
  if(!driveId(p.wav)||!driveId(p.artwork)||driveId(p.wav)===driveId(p.artwork))reasons.push("Use two individual Google Drive files for the master and cover.");
  if(all.some(x=>x&&x!==r&&(x.id===r.id||sameSong(x.title,r.title)||driveId(p.wav)&&driveId(x.pack?.wav)===driveId(p.wav))))
    reasons.push("Another HQ release shares this title or master. Reconcile it first.");
  const pack=releasePack(r);
  return {pack,base:hash(pack),reasons};
}
function view(r,all,d,now){
  const {base,reasons,pack}=assess(r,all,now),j=d.jobs.find(x=>x.id===r.id);
  const stale=!!j&&(j.base!==base||reasons.length>0);
  const source={title:pack.title,day:pack.day,fields:subset(pack.fields,["language","explicit","genre","subgenre","version","writers","producers","featuring","primary","copyright"])};
  return {id:r.id,base,reasons,online:d.seen>now-13*MIN&&d.seen<=now+30000,
    access:accessView(d,now),source,defaults:{artist:pack.fields.primary||"badscandal",label:"",stores:"",territories:""},
    operator:d.readinessAt>now-13*MIN&&d.readinessAt<=now+30000?d.readiness:"unknown",
    job:j?{attempt:j.attempt,state:j.state,revision:j.revision,at:j.at,expires:j.expires,stale,ref:j.ref,
      note:j.note,inputs:j.inputs,files:j.files,proof:j.proof,
      recovery:recoverable(j)?{submissionStarted:submissionStarted(j),hasReceipt:!!j.receipt,expired:now>=j.expires}:null}:null};
}
export async function inspect(store,id,now){
  const all=await listReleases(store),r=all.find(x=>x?.id===id);
  if(!r)return {error:"Release not found."};
  return {ok:true,...view(r,all,await load(store),now)};
}
const log=(j,state,now)=>{
  j.state=state;j.at=now;j.revision++;
  j.events.push({state,at:now,revision:j.revision,ref:j.ref||null});
};
export async function owner(store,a,now){
  return mutate(store,KEY,empty(),async d=>{
    const all=await listReleases(store),r=all.find(x=>x?.id===a.id);
    if(!r)return failed("Release no longer exists.");
    const v=view(r,all,d,now);
    let j=d.jobs.find(x=>x.id===a.id);
    if((j?.revision||0)!==a.revision|| (j?.attempt||"")!==(a.attempt||""))return failed("This request changed. Refresh first.");
    if(accountActions.includes(a.action)){
      if(!v.online||["unknown","invalid"].includes(v.access.status)||!d.machine||a.base!==v.base||a.accessRevision!==v.access.revision||
        r.status!=="scheduled"||r.workspace==="label"||r.pack?.kind!==SELF_KIND||pendingAccess(d,now))
        return failed("Refresh the saved release and Mac status first.");
      if(a.action==="verify"&&(a.catalogueChecked!==true||v.access.status==="paired"))return failed("Confirm your account and a release in the catalogue first.");
      if(a.action==="enable"&&(a.operatorConfirmed!==true||v.access.status!=="paired"||v.access.mode!=="catalogue"||
        d.jobs.some(x=>busy(x)||["authorised","cleared"].includes(x.state)&&x.expires>now)))
        return failed("Verify this account and finish active transfers before changing the operator.");
      d.accessRequest={key:randomUUID(),action:a.action,state:"queued",at:now,expires:now+20*MIN,id:r.id,base:v.base};
      d.accessRevision++;
      return {value:{ok:true,...view(r,all,d,now)}};
    }
    if(["draft","prepare","approve"].includes(a.action)&&
        (pendingAccess(d,now)||v.access.status!=="paired"||!["automatic","assisted"].includes(v.access.mode)))
      return failed("Check RouteNote access on the Mac before continuing.");
    if(a.action==="resolve"){
      // This operation only records what the owner saw. No response is a browser instruction.
      if(!j||!j.intent||!recoverable(j)||!validHash(j.proof)||a.proof!==j.proof||
          a.base!==v.base||a.operatorStopped!==true||a.catalogueChecked!==true)
        return failed("Check the original attempt and confirm the operator has stopped.");
      const ref=text(a.ref);
      if(a.outcome==="absent"){
        if(now<j.expires||j.ref||ref||j.receipt||submissionStarted(j)||a.noDraft!==true)
          return failed("Check for an existing reference, pending transfer or receipt.");
        // Preserve the history even when an empty, expired attempt can be replaced.
        j.resolvedIntent=j.intent;delete j.intent;log(j,"revoked",now);
      }else if(a.outcome==="retain"){
        // Leave the release locked and preserve all matching-file protections.
        if(!j.ref||j.ref!==ref||j.receipt||submissionStarted(j))return failed("Review the existing draft.");
        log(j,"retained",now);
      }else{
        if(!validRef(ref)||(j.ref&&ref!==j.ref)||d.jobs.some(x=>x!==j&&x.ref===ref))
          return failed("Confirm the unique reference.");
        if(a.outcome==="draft"&&a.draftVerified===true&&!v.job.stale&&!j.receipt&&j.state!=="prepared"&&
           (!submissionStarted(j)||a.submissionAbsent===true&&now>=j.expires)){
          j.ref=ref;log(j,"prepared",now);
        }else if(a.outcome==="receipt"&&a.receiptVerified===true&&submissionStarted(j)&&j.ref===ref){
          j.receipt ||= now;log(j,"submitted",now);
        }else return failed("Check the existing receipt and saved release details.");
      }
      j.expires=0;
      j.events.at(-1).ownerResolution=a.outcome;
      delete j.note;
    }else if(a.action==="revoke"){
      if(!operative(j)||busy(j))return failed("Check the existing attempt before changing it.");
      log(j,j.ref?"prepared":"revoked",now);j.expires=0;
    }else{
      if(!v.online||v.reasons.length||a.base!==v.base)return failed("Check the Mac and the current release details.");
      if(a.action==="prepare"){
        if(j&&!["revoked","blocked"].includes(j.state)||j?.ref||j?.intent)return failed("An existing request needs review.");
        if(d.jobs.some(x=>x.intent&&sameSong(x.title,r.title)))return failed("Reconcile the previous attempt for this recording.");
        const inputs=subset(a.inputs,choices);
        if(text(r.pack?.primary)&&inputs.artist!==text(r.pack.primary))return failed("Use the primary artists saved on the release.");
        if(choices.some(k=>!inputs[k]||inputs[k].length>300||/[\x00-\x1F]/.test(inputs[k])))return failed("Confirm the artist, label, stores and territories.");
        if(j?.state==="blocked")log(j,"revoked",now);
        j={id:r.id,title:r.title,base:v.base,attempt:randomUUID(),revision:0,inputs,events:[],expires:now+24*60*MIN};
        d.jobs.unshift(j);log(j,"requested",now);
      }else if(j&&!v.job.stale&&j.proof===a.proof&&validHash(a.proof)&&a.action==="draft"&&j.state==="checked"){
        if(a.takeover!==true)return failed("Confirm the prior uploader has stopped for this release.");
        j.expires=now+60*MIN;log(j,"authorised",now);
      }else if(j&&!v.job.stale&&j.state==="prepared"&&a.action==="approve"&&j.ref===a.ref&&a.proof===j.proof&&validHash(j.proof)){
        j.expires=now+30*MIN;log(j,"cleared",now);
      }else return failed("The recorded check or draft must match before approval.");
    }
    return {value:{ok:true,...view(r,all,d,now)}};
  });
}
function files(f){
  const keys=["master","audio","cover"];
  if(keys.some(k=>!validHash(f?.[k]?.sha256)||!Number.isSafeInteger(f[k].bytes)||f[k].bytes<1||f[k].bytes>2e9))return null;
  if(f.cover.bytes>=25000000||f.master.sha256===f.cover.sha256||f.audio.sha256===f.cover.sha256)return null;
  return Object.fromEntries(keys.map(k=>[k,{sha256:f[k].sha256,bytes:f[k].bytes}]));
}
const stops=["missing file","unsupported media","catalogue check","account mismatch","identity required","unconfirmed rights","draft uncertain","terms or fees","manual review"];
export async function worker(store,a,now){
  if(!a||!validHash(a.machine))return {error:"Invalid machine."};
  if(a.action==="lookup"){
    const d=await load(store);
    if(d.machine!==a.machine||!Number.isSafeInteger(a.revision)||a.revision<1)return {error:"Check operator and version."};
    const j=d.jobs.find(x=>x.attempt===a.attempt);
    if(!j||a.revision>j.revision)return {error:"Check the original attempt."};
    const event=j.events.find(e=>e.revision===a.revision+1);
    return {ok:true,attempt:j.attempt,state:j.state,revision:j.revision,expires:j.expires,proof:j.proof,ref:j.ref,
      next:event?{revision:event.revision,state:event.state,ref:event.ref,ownerResolution:event.ownerResolution}:null};
  }
  return mutate(store,KEY,empty(),async d=>{
    if(d.machine&&d.machine!==a.machine)return failed("Different operator.");
    if(a.action==="access-start"||a.action==="access-finish"){
      const cmd=d.accessRequest;
      if(!d.machine||!cmd||a.key!==cmd.key||a.kind!==cmd.action||cmd.expires<=now||now<cmd.at)
        return failed("Check the active access request.");
      if(a.action==="access-start"){
        if(cmd.state!=="queued")return failed("The access request is no longer waiting.");
        const all=await listReleases(store),r=all.find(x=>x?.id===cmd.id);
        if(!r||r.status!=="scheduled"||r.workspace==="label"||r.pack?.kind!==SELF_KIND||
            assess(r,all,now).base!==cmd.base||
            cmd.action==="enable"&&(d.access?.status!=="paired"||d.access.mode!=="catalogue"||
              d.jobs.some(x=>busy(x)||["authorised","cleared"].includes(x.state)&&x.expires>now))){
          cmd.state="blocked";d.accessRevision++;
          return {value:{ok:true,accessTask:null}};
        }
        cmd.state="working";d.accessRevision++;
        return {value:{ok:true,accessTask:accessTask(cmd)}};
      }
      const info=cleanAccess(a.access);
      if(cmd.state!=="working"||!info||!["done","blocked"].includes(a.result)||
        (a.result==="done"&&cmd.action==="enable"&&info.mode!=="automatic")||
        (a.result==="done"&&cmd.action==="verify"&&info.mode!=="catalogue"))
        return failed("Check the result of the access request.");
      setAccess(d,info,now);cmd.state=a.result;d.accessRevision++;d.seen=now;
      return {value:{ok:true,state:cmd.state}};
    }
    d.machine=a.machine;d.seen=now;
    if(a.action==="poll"){
      if(a.access!==undefined){
        const info=cleanAccess(a.access);
        if(!info)return failed("Unknown RouteNote access state.");
        setAccess(d,info,now);
      }
      if(["catalogue","drive","studio","occupied","available","review"].includes(a.readiness)){
        d.readiness=a.readiness;d.readinessAt=now;
      }
      if(pendingAccess(d,now))return {value:{ok:true,job:null,
        accessTask:d.accessRequest.state==="queued"&&a.access?accessTask(d.accessRequest):null}};
      const candidates=d.jobs.filter(x=>["requested","authorised","cleared"].includes(x.state)&&x.expires>now)
        .sort((a,b)=>a.expires-b.expires);
      if(!candidates.length)return {value:{ok:true,job:null,review:d.jobs.some(j=>busy(j)||
          (["requested","authorised","cleared"].includes(j.state)&&now>=j.expires))}};
      const all=await listReleases(store);
      const j=candidates.find(x=>{
        const r=all.find(r=>r?.id===x.id);
        return r && !view(r,all,d,now).job.stale;
      });
      if(!j)return {value:{ok:true,job:null,review:true}};
      const r=all.find(x=>x?.id===j.id);
      return {value:{ok:true,job:{...view(r,all,d,now).job,pack:assess(r,all,now).pack}}};
    }
    const j=d.jobs.find(x=>x.attempt===a.attempt);
    if(!j||!operative(j)||a.revision!==j.revision)return failed("Job changed. Reconcile, do not repeat.");
    const all=await listReleases(store),r=all.find(x=>x?.id===j.id);
    const stale=!r||view(r,all,d,now).job.stale;
    const finish=state=>{log(j,state,now);return {value:{ok:true,state,revision:j.revision,proof:j.proof,ref:j.ref}};};
    if(a.action==="stop"&&stops.includes(a.reason)){
      j.note=a.reason;return finish(j.intent?"reconcile":"blocked");
    }
    if(a.action==="saved"&&j.state==="creating"&&validRef(a.ref)){
      j.ref=a.ref;
      if(stale||d.jobs.some(x=>x!==j&&x.ref===a.ref))return finish("reconcile");
      return finish("saved");
    }
    if(a.action==="submitted"&&j.state==="submitting"&&a.ref===j.ref&&a.receipt===true){
      j.receipt=now;
      return finish(stale?"reconcile":"submitted");
    }
    if(stale||j.expires<=now&&a.action!=="prepared")return failed("Approval expired or details changed. Reconcile.");
    if(["create","submit"].includes(a.action)&&
        (pendingAccess(d,now)||!["automatic","assisted"].includes(accessView(d,now).mode)))
      return failed("Confirm access on the original Mac.");
    const f=files(a.files);
    if(!f)return failed("Verified file hashes required.");
    const proof=hash([j.base,j.inputs,f]);
    if(a.action==="checked"&&j.state==="requested"){
      j.files=f;j.proof=proof;
      if(d.jobs.some(x=>x!==j&&x.state!=="revoked"&&x.files?.master.sha256===f.master.sha256)){
        j.note="catalogue check";return finish("blocked");
      }
      return finish("checked");
    }
    if(proof!==j.proof||a.proof!==j.proof||a.identity!==true||a.noFees!==true)return failed("Source, account or price check failed.");
    if(a.action==="create"&&j.state==="authorised"&&a.catalogueClear===true&&a.rights===true){
      if(d.jobs.some(x=>x!==j&&busy(x)))return failed("Another transfer needs reconciliation.");
      j.intent=now;return finish("creating");
    }
    if(a.action==="prepared"&&j.state==="saved"&&a.ref===j.ref&&a.readBack===true)return finish("prepared");
    if(a.action==="submit"&&j.state==="cleared"&&a.ref===j.ref&&a.readBack===true&&a.rights===true&&a.catalogueClear===true){
      if(d.jobs.some(x=>x!==j&&busy(x)))return failed("Another transfer needs reconciliation.");
      return finish("submitting");
    }
    return failed("Action out of sequence. No retry.");
  });
}
