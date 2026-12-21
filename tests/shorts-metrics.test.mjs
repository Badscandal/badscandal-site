import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {memoryDesk} from '../netlify/lib/staff-sample.mjs';
import {handleEdits} from '../netlify/functions/edits.mjs';
import {recordMetrics,readMetrics,attachMetrics,expireMetrics} from '../netlify/lib/shorts-metrics.mjs';
import {youtubeView} from '../netlify/lib/uploads.mjs';
import * as F from '../netlify/lib/farm.mjs';
import * as T from '../netlify/lib/totals.mjs';

const H=3600000, start=Date.parse('2026-12-10T12:00Z'), channelId='UC'+'a'.repeat(22),page='pgsamplevideo', account='tiktok:demo_dawn';
const key='made-up-worker-key-123456789', videoId='a1234567890', edit='sample__demo__booking', post='booking001';
const pages=[{id:page,tiktok:'demo_dawn',youtube:'demo_dawn',studioRoute:{handle:'demo_dawn',channelId,account,since:start-H}}];
const up={bot:'Mac Mini',videoId,edit,page,at:start,url:'https://www.youtube.com/shorts/'+videoId,platform:'youtube',result:'uploaded',sourcePost:post,state:'live',linkCheck:'ok'};
const rel={edit,page,videoId,doneAt:start,liveAt:start,result:'uploaded',mac:{post,channelId,account,privacy:'public'}};
const payload=(h=0,views=0)=>({channelId,readAt:start+h*H,videos:[{videoId,publishedAt:start,views,likes:null,comments:0}]});
async function send(s,{prod=true,mode='mac',method='POST',auth=true}={}){
 const req=new Request('https://example.test/api/edits/shorts/metrics',{method,headers:auth?{authorization:'Bearer '+key}:{},body:method==='POST'?JSON.stringify(payload()):undefined});
 return handleEdits(req,{prod,env:k=>({EDITS_WORKER_TOKEN:key,EDITS_WORKER_MODE:mode})[k],store:()=>s,now:()=>start});
}
test('Only the production Mac worker can report. No account login, GET, or preview writes',async()=>{
 const s=memoryDesk();
 for(const [args,status] of [[{auth:false},401],[{prod:false},404],[{mode:'cloud'},404],[{method:'GET'},405]])assert.equal((await send(s,args)).status,status);
 assert.deepEqual(await readMetrics(s),{});
});
test('Production handler to channel card. A real zero is retained and receipt records stay unchanged',async()=>{
 const s=memoryDesk(), docs={'banks/pages.json':pages,'banks/uploads/2026-12.json':[up],'banks/ytreleases.json':{items:[rel]}};
 for(const [k,v] of Object.entries(docs))await s.setJSON(k,v);
 const res=await send(s);assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true,accepted:1});
 assert.equal((await (await send(s)).json()).accepted,0);
 const view=await youtubeView(s,start+H);
 assert.equal(view.rows.length,1);assert.equal(view.rows[0].yt.stats.views,0);
 assert.equal(view.rows[0].yt.stats.comments,0);assert.equal('likes' in view.rows[0].yt.stats,false);
 for(const [k,v] of Object.entries(docs))assert.deepEqual(await s.get(k,{type:'json'}),v);
});
test('No receipt, ambiguous, held, mismatched and private records cannot produce a count',async()=>{
 const s=memoryDesk();
 for(const [rows,releases] of [[[],[rel]],[[up,up],[rel]],[[up],[]],[[up],[rel,rel]],[[{...up,linkCheck:'private'}],[rel]],[[{...up,sourcePost:'different'}],[rel]],[[up],[{...rel,doneAt:0}]],[[up],[{...rel,mac:{...rel.mac,channelId:'other'}}]],[[up],[{...rel,blocked:true}]],[[up],[{...rel,mac:{...rel.mac,account:'tiktok:other'}}]],[[up],[{...rel,mac:{...rel.mac,privacy:'private'}}]]]){
   assert.equal((await recordMetrics(s,start,payload(),pages,rows,releases)).accepted,0);
 }
 for(const v of [payload(1),payload(0,-1),payload(0,'0'),{...payload(),channelId:'UC'+'b'.repeat(22)},{...payload(),videos:[...payload().videos,...payload().videos]}])
  assert.ok((await recordMetrics(s,start,v,pages,[up],[rel])).error);
 assert.deepEqual(await readMetrics(s),{});
});
test('First reading in each window wins. A late reading cannot backfill a missed checkpoint',async()=>{
 const s=memoryDesk(), record=(h,n)=>recordMetrics(s,start+h*H,payload(h,n),pages,[up],[rel]);
 for(const [h,n] of [[0,0],[24,4],[24.5,8],[73,700],[168.5,900]])assert.equal((await record(h,n)).accepted,1);
 assert.equal((await record(72,10)).accepted,0);
 const doc=await readMetrics(s), row=doc['v-'+videoId];
 assert.equal(row.measures['24h'].views,4);assert.equal(row.measures['72h'],undefined);assert.equal(row.measures['7d'].views,900);
 const ui={account:'youtube:demo_dawn',page,edit,status:'posted',yt:{url:up.url,publicCheck:'confirmed'}};
 const channels=[{id:ui.account,page,studio:{channelId}}];
 for(const a of [{...ui,edit:'other'},{...ui,yt:{...ui.yt,review:true}},{...ui,yt:{...ui.yt,url:'https://example.test/'+videoId}}])
  assert.equal(attachMetrics(a,channels,doc),a);
 await expireMetrics(s,start+22*24*H);
 assert.deepEqual(await readMetrics(s),{});
});
test('Channel display distinguishes a late zero, missing checkpoints and a held Short',()=>{
 const code=readFileSync(new URL('../js/hq-edits.js',import.meta.url),'utf8');
 const fn=runInNewContext('('+code.slice(code.indexOf('function ytPerformance('),code.indexOf('function ytCardHtml(')).trim()+')',
 {esc:String,ytLabel:()=> 'Sample',fNum:String,fTime:String,fDay:String,dayWord:String});
 const row={account:'yt',status:'posted',yt:{url:up.url,publishedAt:start,publicCheck:'confirmed',stats:{readAt:start,views:0}}};
 const html=fn('yt',[row],start+4*H);assert.match(html,/0 views/);assert.match(html,/72h <b>—/);assert.match(html,/overdue/);
 row.yt.review=true;assert.doesNotMatch(fn('yt',[row],start+4*H),/Sample/);
});
test('Account sync cannot refresh an old follower count. Session diagnostics are restricted to safe counts',async()=>{
 const s=memoryDesk(), a={id:account,status:'warming',followers:10,followersAt:start-H};
 await s.setJSON(F.SETTINGS,{timezone:'Europe/Dublin',tzMoved:true,accounts:[{id:account,platform:'tiktok',handle:'demo_dawn',enabled:true}]});
 const activity=[{id:'sample0001',account,kind:'warming',at:start,status:'completed',summary:{videos:4,assessed:3,unsure:1,profileVisits:1,skippedActions:2,interruptedActions:-1,followUncertain:true,privateNote:'ignore'}}];
 await F.sync(s,{accounts:[a],activity},start);
 await F.sync(s,{accounts:[a]},start+H);
 await F.sync(s,{accounts:[{...a,followersAt:start-2*H,followers:9}]},start+2*H);
 const latest=(await s.get(F.STATE,{type:'json'})).accounts[account];
 assert.equal(latest.followersAt,start-H);assert.equal(latest.followers,10);
 const summary=(await F.overview(s,start+2*H)).activity[0].summary;
 assert.equal(summary.assessed,3);assert.equal(summary.profileVisits,1);assert.equal(summary.followUncertain,true);
 assert.equal(summary.interruptedActions,undefined);assert.equal(summary.privateNote,undefined);
});
test('Old phone totals and sampled reels are excluded from week comparisons',()=>{
 for(const [id,scope,allowed] of [[account,'grid',true],[account,undefined,false],['instagram:demo_dawn','sample',false]]){
   const series=T.view({[id]:{'2026-12-10':{at:start,views:4,viewScope:scope,by:'phone'}}},start).accounts[id].series;
   assert.equal(series[0].comparable!==false,allowed);
 }
});
