import {validateWork,attachWork,ownerWork} from "./worker-reports.mjs";
/* Private reporting jobs. A request can ONLY re-run an enumerated local check.
   It cannot run commands, change a booking, act on an account, or publish. */
import { mutate } from "./staff.mjs";

export const JOBS = Object.freeze(["coordination","inbox","instagram","tiktok","shorts","ideas","distribution","artwork","web","ads","lyrics","rights","recovery","capacity","learning"]);
const KEY = "machine/operations-v1.json";
const MIN = 60000;
const PERIOD = {coordination:5,inbox:60,instagram:15,tiktok:15,shorts:5,
  ideas:120,distribution:30,artwork:60,web:30,ads:60,lyrics:60,rights:60,recovery:15,capacity:60,learning:30};
const empty = () => ({ at: 0, control: {}, results: {}, history: [] });
const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
const valid = id => typeof id === "string" && JOBS.includes(id);
const read = async store => (await store.get(KEY, { type:"json", consistency:"strong" })) || empty();
const initial = () => ({ version: 0, paused: false, requested: 0 });

export function present(doc, now, owner) {
  const age = now - doc.at;
  return { now, at: doc.at, online: !!doc.at && age >= 0 && age < 12*MIN, owner: !!owner,
    jobs: JOBS.map(id => {
      const c = doc.control[id] || initial(), r = doc.results[id] || null;
      const pending = !!c.requested && (!r || r.version !== c.version);
      return { id, ...c, ...ownerWork(doc,id,c,now,owner), pending, minutes:PERIOD[id], stale:!!r && now-r.at>(PERIOD[id]+12)*MIN,
        result: r, history: doc.history.filter(h => h.id===id).slice(0,6) };
    }) };
}

export async function overview(store, now, owner) {
  return present(await read(store), now, owner);
}

export async function control(store, body, now) {
  const { id, action, version } = body || {};
  if (!valid(id) || !["pause","resume","check"].includes(action) || !count(version))
    return { error:"Choose a listed worker and a valid action." };
  return mutate(store,KEY,empty(),d=>{
    const c=d.control[id] || initial();
    if (version !== c.version || (action==="resume") !== c.paused)
      return {skip:true,value:{error:"Settings changed. Refresh and try again."}};
    if (action==="check" && c.requested && d.results[id]?.version !== version)
      return {skip:true,value:{ok:true,queued:true}};
    d.control[id]={version:c.version+1,paused:action==="pause",requested:action==="pause"?0:now};
    return {value:{ok:true,queued:action!=="pause"}};
  });
}

function clean(r,now) {
  if (!r || !valid(r.id) || !["ok","review","waiting","error"].includes(r.state) ||
      !count(r.version) || !count(r.checked) || !count(r.issues) ||
      !Number.isSafeInteger(r.at) || r.at>now+30000 || r.at<now-8*86400000 ||
      !count(r.elapsed)) return null;
  return {id:r.id,state:r.state,version:r.version,at:r.at,checked:r.checked,
    issues:r.issues,elapsed:r.elapsed};
}

export async function sync(store,body,now) {
  if (!Array.isArray(body?.rows) || body.rows.length>JOBS.length) return {error:"Invalid reports."};
  const work=validateWork(body.work===undefined?[]:body.work,now);
  if(!work)return {error:"Invalid worker summary."};
  const rows=body.rows.map(r=>clean(r,now));
  if (rows.some(r=>!r) || new Set(rows.map(r=>r.id)).size!==rows.length) return {error:"Invalid report."};
  return mutate(store,KEY,empty(),d=>{
    d.at=Math.max(d.at,now);
    for (const r of rows) {
      const c=d.control[r.id]||initial();
      if (c.paused || r.version!==c.version || r.at<c.requested ||
          (d.results[r.id] && d.results[r.id].at>=r.at)) continue;
      d.results[r.id]=r;
      d.history.unshift(r);
    }
    const seen={};
    d.history=d.history.filter(r=>(seen[r.id]=(seen[r.id]||0)+1)<=6);
    return {value:{ok:true,control:d.control,now,...(body.work?{accepted:attachWork(d,work)}:{})}};
  });
}

export function sample(now) {
  const d=empty();
  d.at=now-2*MIN;
  JOBS.forEach((id,i)=>{
    const issues=i===1||i===6?1:0;
    const r={id,version:0,state:issues?"review":"ok",checked:3+i,issues,at:now-(i%PERIOD[id]+1)*MIN,elapsed:12+i};
    d.results[id]=r; d.history.push(r);
  });
  return {...present(d,now,false),sample:true};
}
