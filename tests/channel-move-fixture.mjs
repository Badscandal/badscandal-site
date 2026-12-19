import {room,NOW,accounts} from "./library-caption-fixture.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import * as F from "../netlify/lib/farm.mjs";
import * as R from "../netlify/lib/yt-release.mjs";
import * as B from "../netlify/lib/banks.mjs";

export async function channelMove(now=NOW) {
  const {s,send,people}=await room(now);
  const read=k=>s.get(k,{type:"json"});
  const [pg]=await read(B.PAGES_KEY);
  const [account]=accounts, page=pg.id, handle="example_prior", channelId="UC"+"p".repeat(22);
  const nextHandle="example_next", nextChannelId="UC"+"n".repeat(22);
  const checkedAt=now-3000, at=now-2*86400000;
  Object.assign(pg,{family:"anime",styles:["anime"],locked:["anime"],name:"Anime",youtube:handle,
    access:{youtube:{state:"ok",handle,channelId}},
    studioRoute:{handle,channelId,account,privacy:"public",since:new Date(at-60000).toISOString(),bookings:{}}});
  await s.setJSON(B.PAGES_KEY,[pg]);
  const post={page,id:"scheck1",account,platform:"tiktok",kind:"post",status:"posted",verified:"reported",
    at,postedAt:at,createdAt:at-3000,edit:"sample__anime-flow__12345678",caption:"A sample"};
  await s.setJSON(F.POSTS,{items:[post]});
  const old={page,id:"ycheck1",edit:post.edit,plannedAt:at,releaseAt:at+10,pushes:[],
    mac:{account,post:post.id,channelId,at,privacy:"public",caption:post.caption}};
  await s.setJSON(R.RELEASES_KEY,{items:[old]});
  const probe={kind:"api-replacement",apiVerified:true,readUploads:true,canUpload:true,page,
    tiktok:pg.tiktok,account,previous:handle,priorId:channelId,handle:nextHandle,channelId:nextChannelId,checkedAt};
  const move={action:"replace",page,channelId,handle,nextChannelId,nextHandle,observedAt:checkedAt};
  const sources=()=>F.studioSources(s,now);
  const propose=async(extra={})=>U.observeStudio(s,now,{...probe,...extra},await sources());
  const switchTo=async(extra={},when=now)=>U.setStudio(s,when,{...move,...extra},await sources());
  const pulse=async(id,status)=>U.studioPulse(s,now,{channels:[id],status:"ok",apiAccess:{[id]:status}});
  await pulse(channelId,"check");
  return {s,pg,old,send,people,post,move,probe,sources,propose,switchTo,read,pulse};
}
