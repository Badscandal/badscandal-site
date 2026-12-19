/* 19 Dec 2026: the Mac controls now ship independently of the retired dashboard. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Ops from '../netlify/lib/operators.mjs';
import {signals} from '../netlify/lib/worker-reports.mjs';
import {memoryDesk} from '../netlify/lib/staff-sample.mjs';
const now=Date.parse('2026-12-15T12:05:00Z');
const sample={id:'ideas',at:now,version:0,duty:'ideas',needs:1,ideas:['match','light','note'],values:{ideas:3,movieGap:2}};
test('Mac reports admit only typed metrics for the right job, visible to the owner',async()=>{
 const store=memoryDesk(), run=work=>Ops.sync(store,{rows:[],work},now);
 for (const change of [{id:'missing'},{duty:'event'},{at:now+3600000},{ideas:['match','match']},{ideas:['unsafe']},{values:{typo:1}},{values:{movieGap:'1'}},{values:{__proto__:1,constructor:0}},{values:{movieGap:-1}},{id:'instagram',duty:'desk'}])
    assert.ok((await run([{...sample,...change}])).error,JSON.stringify(change));
 assert.ok((await run([sample,sample])).error);
 assert.equal((await run([{...sample,raw:'never store me'}])).accepted.ideas,now);
 assert.equal((await run([sample])).accepted.ideas,now);
 const find=async owner=>(await Ops.overview(store,now,owner)).jobs.find(x=>x.id==='ideas');
 assert.equal((await find(true)).work.values.movieGap,2);
 assert.ok(!JSON.stringify(await find(true)).includes('never store me'));
 assert.equal((await find(false)).work,undefined);
 assert.ok(!(await run([{...sample,at:now-1111}])).accepted.ideas);
 await Ops.control(store,{id:'ideas',version:0,action:'pause'},now);
 assert.equal((await find(true)).work,undefined);
 assert.ok(!(await run([sample])).accepted.ideas);
});
test('Official aggregate input excludes handles, comments, farm accounts, cash, missing engagement and old samples',async()=>{
 const ig=memoryDesk(),team=memoryDesk();
 const at=new Date(now-26*3600000).toISOString();
 await ig.setJSON('state.json',{username:'private_user',followers:403,lastOkAt:now-5000});
 await ig.setJSON('posts.json',[{id:'p',caption:'private',at,snaps:{d1:{at:now-10000,views:2000,likes:10,saves:2,shares:3,comments:4}}},{id:'q',at,snaps:{d1:{at:now,views:3000,likes:2}}}]);
 await ig.setJSON('comments.json',[{user:'private_user',text:'private',post:'p',at}]);
 await team.setJSON('grow/2026-12.json',[{date:'2026-12-15',kind:'growth',platform:'TikTok',followers:99,account:'private_farm'},{date:'2026-12-14',kind:'growth',platform:'TikTok',followers:41,spend:1777}]);
 const s=await signals(ig,team,now);
 assert.equal(s.instagram.followers,403);
 assert.equal(s.instagram.ranked.length,1);
 assert.equal(s.instagram.ranked[0].engagements,18);
 assert.equal(s.tiktok.followers,41);
 assert.doesNotMatch(JSON.stringify(s),/private|1777/);
 const late=await signals(ig,team,now+3*86400000);
 assert.equal(late.instagram,undefined);assert.equal(late.tiktok,undefined);
});


import {readFileSync} from "node:fs";
import vm from "node:vm";
test("Owner gets a readable report and safe idea names, with no arbitrary text injected", async()=>{
 const js=readFileSync("js/hq-operators.js","utf8");
 const events={}, window={HQ:{}}, document={addEventListener:(k,cb)=>events[k]=cb,querySelectorAll:()=>[]};
 const job={id:'ideas',work:{...sample,needs:1,ideas:['match','<unsafe>'],values:{movieGap:3,other:'<unsafe>'}},history:[],result:{state:'ok',checked:3,issues:0,at:now}};
 const j={jobs:[job],owner:true,online:true,at:now,now};
 vm.runInNewContext(js.slice(js.indexOf('/* Read-only checks on the studio Mac.')), {window,document,HQ:{getJSON:async()=>({s:200,j})}});
 events["hq:landed"]();await new Promise(r=>setImmediate(r));
 function press(op){
   const b={dataset:{op,id:'ideas'},closest:()=>({dataset:{opsPanel:'home'}})};
   events.click({target:{closest:()=>b}});
 }
 press('show');press('detail');
 const html=window.HQOperators.place("home");
 assert.match(html,/Movie edits needed/);assert.match(html,/mid-turn/);
 assert.doesNotMatch(html,/unsafe/);assert.match(html,/1 to review/);assert.match(html,/Mac report still has open items/);
 j.owner=false;assert.doesNotMatch(window.HQOperators.place("home"),/mid-turn/);
});
