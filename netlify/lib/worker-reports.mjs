/* Aggregate handoff. No free text, identities, staff messages or publishing capability. */
import {ownHandles,parseHandle} from './instagram.mjs';
import {rankPosts} from './postrank.mjs';
import {listGrowth} from './staff.mjs';
const DAY=86400000;
const duties={
  instagram:['growth','desk','comparison'],tiktok:['row','desk'],shorts:[],ideas:['ideas','desk'],
  inbox:['briefing','inbox'],coordination:['reset','briefs','standup','followup','desk','wrap','digest','plan','engagement'],
  web:['desk','site','numbers','oneoff-track-card','oneoff-next-card'],lyrics:['lyrics'],
  artwork:['desk'],distribution:['desk','status'],rights:[],ads:[]
};
const keys=new Set('accounts reported matched attention pending routines measured assignment officialFollowers ranked movieGap englishGap decisions ideas paired booked unpaired held captions recorded today tomorrow services failing unknown channels commits clean groups comparable auditOpen pageMatch home landing track due'.split(' '));
const presets=new Set(['match','pause','ink','note','exit','light','street']);
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9;
export function validateWork(work,now){
  if(!Array.isArray(work)||work.length>12)return null;
  const rows=[],seen=new Set();
  for(const w of work){
    if(!w||typeof w.id!=='string'||!Object.hasOwn(duties,w.id)||seen.has(w.id)||
        !(w.duty==='review'||duties[w.id].includes(w.duty))||
        !Number.isSafeInteger(w.at)||w.at>now+30000||w.at<now-90*60000||
        !count(w.version)||!count(w.needs)||w.needs>1000||
        !w.values||typeof w.values!=='object'||Array.isArray(w.values)||
        !Object.entries(w.values).every(([k,v])=>keys.has(k)&&count(v))||
        !Array.isArray(w.ideas)||w.ideas.length>5||new Set(w.ideas).size!==w.ideas.length||
        w.ideas.some(k=>!presets.has(k)||w.id!=='ideas'))return null;
    const {id,duty,at,version,needs,values,ideas}=w;
    seen.add(id);rows.push({id,duty,at,version,needs,values:{...values},ideas:[...ideas]});
  }
  return rows;
}
export function attachWork(d,work){
  const accepted={};
  if(!work.length)return accepted;
  d.work||={};
  for(const w of work){
    const c=d.control[w.id]||{version:0};
    if(c.paused||c.version!==w.version||c.requested>w.at)continue;
    const last=d.work[w.id];
    if(!last||last.at<w.at)d.work[w.id]=w;
    if(JSON.stringify(d.work[w.id])===JSON.stringify(w))accepted[w.id]=w.at;
  }
  return accepted;
}
export function ownerWork(doc,id,c,now,owner){
  const w=doc.work?.[id];
  if(!owner||!w||c.paused||c.version!==w.version||now-w.at>90*60000)return {};
  const safe=validateWork([w],now);
  return safe&&w.id===id?{work:safe[0]}:{};
}
// Existing official HQ readings, scoped to numbers and times only. No social network calls.
export async function signals(ig,team,now){
  const data={at:now};
  const get=key=>ig.get(key+'.json',{type:'json',consistency:'strong'});
  try{
    const st=await get('state');
    if(Number.isSafeInteger(st?.lastOkAt)&&now>=st.lastOkAt&&now-st.lastOkAt<2*DAY){
      const [posts,own,comments,ads]=await Promise.all(['posts','own','comments','adposts'].map(get));
      const handles=ownHandles(st.username,own);
      const marked=(comments||[]).map(c=>({post:c.post,at:c.at,own:handles.includes(parseHandle(c.user))}));
      const valid=(posts||[]).filter(p=>{
        const v=p?.snaps?.d1,t=Date.parse(p?.at);
        return v&&Number.isFinite(t)&&v.at<=now&&v.at-t>=DAY&&v.at-t<2*DAY&&
          [v.views,v.likes,v.comments,v.saves,v.shares].every(count)&&v.views>=1000;
      });
      const {ranked}=rankPosts(valid,ads,{comments:marked,now});
      data.instagram={at:st.lastOkAt,...(count(st.followers)?{followers:st.followers}:{}),
         ranked:ranked.slice(0,40).map(r=>({at:Date.parse(r.at),views:r.views,engagements:r.engaged,boosted:r.boosted===true}))};
    }
  }catch{/* feed remains unavailable */}
  try{
    const rows=await listGrowth(team,now,2);
    for(const r of rows){
      const name=String(r?.platform||'').trim().toLowerCase();
      if(!['tiktok','youtube','spotify'].includes(name)||data[name]||r.kind!=='growth'||r.account||
         (r.workspace&&r.workspace!=='badscandal')||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))continue;
      const at=Date.parse(r.date+'T00:00:00-03:00');
      if(!Number.isFinite(at)||at>now||now-at>=2*DAY)continue;
      if(name==='spotify'&&count(r.monthly_listeners))data[name]={at,monthly:r.monthly_listeners};
      if(name!=='spotify'&&count(r.followers))data[name]={at,followers:r.followers};
    }
  }catch{/* feed remains unavailable */}
  return data;
}
