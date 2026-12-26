// 19 Dec 2026: Exercise the exact loaded worker-controls module after removing the old artist phone screen.
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));
test('Navigation: an old Library shelf opens the Calendar; insights, all accounts and live phone status',async()=>{
const docHooks={},timers=[],gets=[],els={};
const doc={addEventListener(k,f){(docHooks[k]??=[]).push(f)},getElementById:k=>els[k]||null,querySelector:()=>null,querySelectorAll:()=>[],hidden:false};
const win={addEventListener(){},matchMedia:()=>({matches:false,addEventListener(){}}),scrollTo(){},HQ:{getJSON:url=>{gets.push(url);return url.endsWith("/farm/overview")?Promise.resolve({s:200,j:farm}):new Promise(()=>{})},postJSON(){throw Error('forbidden')}},HQWorkspace:{current:()=>'farm',mode:()=>'accounts',select(){},botCount:()=>0,data:()=>null}};
const ctx={window:win,document:doc,navigator:{},location:{search:''},localStorage:{getItem(){},setItem(){}},setTimeout(){},clearTimeout(){},setInterval(f,t){timers.push([f,t])},clearInterval(){},console};
vm.runInNewContext(read('js/hq-edits.js'),ctx);
const H=win.HQEdits,st=H.state();
function tap(attr,inside=true){
 const t={hasAttribute:k=>k in attr,getAttribute:k=>attr[k]??null,closest:q=>q==='#editsBody'?inside&&t:q==='#farmNav'?!inside&&t:Object.keys(attr).some(k=>q.includes('['+k+']'))?t:null};
 for (const f of docHooks.click)f({target:t,preventDefault(){},stopPropagation(){}});
}
const farm={phones:[{udid:'example',name:'Test',online:true,log:[1,2,3,4].map(at=>({at,account:'tiktok:demo',what:'mock'}))}],accounts:[],schedule:[],online:true,now:Date.now(),activity:[],needs:[]};
Object.assign(st,{farm,sub:'make',scores:{total:2,rate:50},review:[],setup:{pages:[]}});
els.editsBody={querySelectorAll:()=>[],querySelector:()=>null};
tap({'data-cslearning':''});
assert.equal(st.sub,'home');assert.equal(st.learnOpen,true);assert.equal(st.homeSet,true,'it opens Settings and records, where the scores are');
assert.match(H.homeMoreHtml(),/id="fmLearnSec"/);
delete els.editsBody;
// 26 Dec 2026 (HQ is Farm only): a Library shelf link opens the Calendar, Review opens Home, and the hidden Library rail button too opens the Calendar
tap({'data-farea':'post','data-fpost':'done'});
assert.equal(st.sub,'sched');
tap({'data-farea':'review'},false);
assert.equal(st.sub,'home');
const rail=read('hq.html').match(/<button[^>]*data-farea="post"[^>]*>/)[0];
tap(Object.fromEntries([...rail.matchAll(/(data-\w+)="(\w+)"/g)].map(m=>[m[1],m[2]])),false);
assert.equal(st.sub,'sched');
tap({'data-farea':'farm'},false);tap({'data-alpl':'youtube'});tap({'data-farea':'home'},false);
assert.equal(st.homeSet,false);
tap({'data-farea':'farm'},false);tap({'data-alpl':'all'});
assert.equal(st.alTab,'all');
tap({'data-fmacc':'tiktok:demo'});tap({'data-actab':'settings'});
tap({'data-farea':'phones'},false);
const poll=timers.find(([f,t])=>t===30000&&f.toString().includes('acTyping'))[0];
await flush();
win.HQ.getJSON=url=>{gets.push(url);return Promise.resolve({s:200,j:farm})};
const body=els.fmFarmBody={innerHTML:H.farmBodyHtml().replace('class="fmplmore"','class="fmplmore" open')};
const n=gets.length;poll();await flush();
assert.equal(gets.length,n+1);
});
test('Refreshing a worker in flight cannot leave every control disabled',async()=>{
 const hooks={},p={dataset:{opsPanel:'team'},getAttribute:()=> 'team',innerHTML:''};
 const d={querySelectorAll:()=>[p],addEventListener:(k,fn)=>hooks[k]=fn};
 let finish,reads=0,commands=0;
 const HQ={getJSON:async()=>{reads++;return {s:200,j:{owner:true,online:true,jobs:[{id:'shorts',version:1,history:[]}]}}},postJSON:()=>{commands++;return new Promise(r=>finish=r)}};
 const w={HQ};
 const src=read('js/hq-operators.js');
 vm.runInNewContext(src.slice(src.indexOf('/* Read-only checks on the studio Mac.')),{window:w,HQ,document:d});
 const click=op=>{const b={dataset:{op,id:'shorts',version:'1'},closest:q=>q==='[data-op]'?b:p};hooks.click({target:b})};
 hooks['hq:landed']();await flush();click('show');click('detail');click('check');
assert.match(p.innerHTML,/data-op="refresh" disabled/);
click('refresh');await flush();finish({s:200,j:{ok:true}});await flush();
assert.equal(commands,1);
assert.doesNotMatch(p.innerHTML,/disabled data-op="check"/);
click('refresh');await flush();click('check');assert.equal(commands,2);
finish({s:200,j:{ok:true}});await flush();
});
