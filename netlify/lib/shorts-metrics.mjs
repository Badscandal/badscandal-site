/* Observations only. No queue, posting, visibility or release writes. */
import { mutate } from "./staff.mjs";

const KEY="farm/shorts-metrics.json", HR=3600000, DAY=24*HR;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const validId=id=>typeof id==="string"&&/^[\w-]{11}$/.test(id);
const label=id=>"v-"+id;
const doc=x=>x && typeof x==="object"&&!Array.isArray(x)?x:{};
function recent(data,now){
  return Object.fromEntries(Object.entries(doc(data)).filter(([,v])=>v?.publishedAt>=now-21*DAY && v.publishedAt<=now));
}
export async function readMetrics(store,now){
  const data=doc(await store.get(KEY,{type:"json",consistency:"strong"}));
  return now ? recent(data,now) : data;
}
export async function expireMetrics(store,now){
  const rows=await readMetrics(store);
  if(Object.keys(recent(rows,now)).length===Object.keys(rows).length)return;
  await mutate(store,KEY,{},data=>({replace:recent(data,now)}));
}
export async function recordMetrics(store,now,body,pages,uploads,releases){
  const {channelId,readAt,videos}=body||{};
  if(typeof channelId!=="string"||!/^UC[\w-]{22}$/.test(channelId)||!integer(readAt)||readAt>now||
     readAt<now-60*60000||!Array.isArray(videos)||!videos.length||videos.length>40||
     new Set(videos.map(v=>v?.videoId)).size!==videos.length)return {error:"invalid_request"};
  const matching=pages.filter(p=>!p.retired&&p.studioRoute?.channelId===channelId&&
    p.youtube&&p.studioRoute.handle===p.youtube&&!p.studioRoute.paused);
  if(matching.length!==1)return {error:"unknown_route"};
  const page=matching[0], safe=[];
  for(const v of videos){
    if(!validId(v?.videoId)||!integer(v.views)||!integer(v.publishedAt)||v.publishedAt>readAt||
        readAt-v.publishedAt>9*DAY||[v.likes,v.comments].some(x=>x!=null&&!integer(x)))return {error:"invalid_request"};
    const receipts=uploads.filter(u=>u.videoId===v.videoId&&u.platform==="youtube"&&u.result==="uploaded");
    const u=receipts[0];
    if(receipts.length!==1||u.page!==page.id||!u.sourcePost||u.linkCheck!=="ok"||u.state!=="live"||
        u.url!=="https://www.youtube.com/shorts/"+v.videoId)continue;
    const rel=releases.filter(x=>x.videoId===v.videoId);
    if(rel.length!==1||rel[0].mac?.channelId!==channelId||rel[0].mac?.post!==u.sourcePost||
       rel[0].mac.account!==page.studioRoute.account||!/^tiktok:[a-z0-9._-]+$/.test(rel[0].mac.account)||
       rel[0].mac.privacy!=="public"||!integer(rel[0].liveAt)||!rel[0].liveAt||rel[0].liveAt>now||rel[0].blocked||
       rel[0].page!==page.id||rel[0].edit!==u.edit||!rel[0].doneAt||rel[0].result!=="uploaded")continue;
    const sample={readAt,views:v.views};
    for(const k of ["likes","comments"])if(v[k]!=null)sample[k]=v[k];
    safe.push({page:page.id,channelId,videoId:v.videoId,edit:u.edit,publishedAt:v.publishedAt,sample});
  }
  let accepted=0;
  if(safe.length)await mutate(store,KEY,{},old=>{
    const data=recent(old,now);
    accepted=0;
    for(const row of safe){
      const k=label(row.videoId),prior=data[k];
      if(prior&&(prior.channelId!==channelId||prior.page!==row.page||prior.edit!==row.edit||
          prior.publishedAt!==row.publishedAt||prior.sample.readAt>=readAt))continue;
      const age=(readAt-row.publishedAt)/HR;
      const measures={...prior?.measures};
      for(const [name,h] of [["initial",0],["24h",24],["72h",72],["7d",168]]){
        if(age>=h&&age<h+1&&!measures[name])measures[name]=row.sample;
      }
      data[k]={...row,measures};
      accepted++;
    }
    return accepted?{replace:data}:{skip:true};
  });
  return {ok:true,accepted};
}
export function attachMetrics(row,channels,observations){
  if(row.status!=="posted"||row.yt?.publicCheck!=="confirmed"||row.yt.review)return row;
  const id=/^https:\/\/www\.youtube\.com\/shorts\/([\w-]{11})$/.exec(row.yt.url||"")?.[1];
  if(!id)return row;
  const x=observations[label(id)],c=channels.find(c=>c.id===row.account&&c.page===row.page);
  if(!x||!c?.studio?.channelId||x.channelId!==c.studio.channelId||x.page!==row.page||x.edit!==row.edit||x.videoId!==id)return row;
  return {...row,yt:{...row.yt,stats:x.sample,measures:x.measures,publishedAt:x.publishedAt}};
}
