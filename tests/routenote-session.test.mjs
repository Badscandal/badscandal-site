import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memoryDesk} from '../netlify/lib/staff-sample.mjs';
import {worker,inspect,owner} from '../netlify/lib/distribution.mjs';

const at=Date.parse('2026-12-14T20:00Z'),machine='4'.repeat(64),id='test', waiting={status:'human-check',mode:null};
const confirmed={status:'paired',mode:'catalogue'},connected={status:'paired',mode:'automatic'};
const inputs={artist:'Artist, Guest',label:'Example',stores:'Confirmed list',territories:'World'};
async function sample(){
  const s=memoryDesk(),release={id,title:'Example song',status:'scheduled',date:'2027-01-15',pack:{kind:'Self-release',
     primary:inputs.artist,wav:'https://drive.google.com/file/d/exampleAudio12345/view',artwork:'https://drive.google.com/file/d/exampleCover12345/view',
     genre:'Dance',writers:'Writer name',copyright:'© and ℗ holder',language:'English',explicit:'No'},
     steps:['upload','approved'].map(key=>({key,status:'todo'}))};
  await s.setJSON('releases.json',[release]);
  const w=(action,a={},t=at)=>worker(s,{machine,action,...a},t);
  const poll=(access=waiting,t=at)=>w('poll',{readiness:'catalogue',access},t);
  const view=(t=at)=>inspect(s,id,t);
  const o=async(action,opts={},t=at)=>{
    const v=await view(t);
    return owner(s,{id,action,base:v.base,attempt:v.job?.attempt||'',revision:v.job?.revision||0,accessRevision:v.access.revision,inputs,...opts},t);
  };
  await poll();
  const take=async(info)=>{
    const {accessTask:task,job}=await poll(info);
    assert.ok(task);assert.equal(job,null);
    const key={key:task.key,kind:task.action};
    assert.deepEqual((await w('access-start',key)).accessTask,task);
    return key;
  };
  return {s,release,w,poll,o,view,take};
}
test('Only explicit independent checks can hand off Chrome. No release appears from checking an account',async()=>{
 const {o,view,w,poll,take}=await sample();
 const v=await view();
 assert.equal(v.defaults.artist,inputs.artist);assert.equal(v.source.title,'Example song');
 assert.equal(v.source.fields.writers,'Writer name');assert.equal(v.source.fields.wav,undefined);
 assert.ok((await o('enable',{operatorConfirmed:true})).error);
 assert.ok((await o('verify')).error);
 assert.ok((await o('prepare')).error);
 assert.equal((await o('open')).access.request.state,'queued');
 assert.ok((await o('open')).error);
 const a=await take(waiting);
 assert.ok((await w('access-start',a)).error);
 assert.equal((await poll()).accessTask,null);
 assert.ok((await w('access-finish',{...a,result:'blocked',access:waiting})).ok);
 assert.ok((await o('verify',{catalogueChecked:true,accessRevision:v.access.revision})).error);
 assert.ok((await o('verify',{catalogueChecked:true})).ok);
 const b=await take(waiting);
 assert.ok((await w('access-finish',{...b,result:'done',access:connected})).error);
 assert.ok((await w('access-finish',{...b,result:'done',access:confirmed})).ok);
 assert.ok((await o('prepare')).error);
 assert.ok((await o('enable')).error);
 assert.ok((await o('enable',{operatorConfirmed:true})).ok);
 const c=await take(confirmed);
 assert.ok((await w('access-finish',{...c,result:'done',access:connected})).ok);
 assert.equal((await view()).job,null);
 assert.ok((await o('prepare',{inputs:{...inputs,artist:'Wrong'}})).error);
 assert.equal((await o('prepare')).job.state,'requested');
 assert.equal((await poll(connected)).job.pack.fields.primary,inputs.artist);
});
test('Stale, timed out and wrong-machine commands never launch or approve anything',async()=>{
 const {s,release,o,w,view,poll}=await sample();
 assert.ok((await o('open',{base:'old'})).error);
 assert.ok((await o('open')).ok);
 const a=(await poll()).accessTask;
 assert.ok((await w('access-start',{key:a.key,kind:'open',machine:'6'.repeat(64)})).error);
 assert.ok((await w('access-start',{key:a.key,kind:'verify'})).error);
 assert.ok((await w('access-start',{key:a.key,kind:'open'},a.expires)).error);
 assert.equal((await view(a.expires)).access.request.state,'expired');
 assert.equal((await view(a.expires)).access.status,'unknown');
 assert.ok((await o('verify',{catalogueChecked:true},a.expires)).error);
 await s.setJSON('releases.json',[{...release,title:'Changed'}]);
 assert.equal((await w('access-start',{key:a.key,kind:'open'})).accessTask,null);
 assert.equal((await view()).access.request.state,'blocked');
});
test('Only fixed statuses are exposed. A malformed status cannot hide an access problem',async()=>{
 const {o,poll,view}=await sample();
 for(const bad of [{status:'paired'}, {status:'paired',mode:'unknown'}, {status:'sign-in',mode:'automatic'}, {status:'ok'}])assert.ok((await poll(bad)).error);
 await poll({...waiting,username:'sensitive',note:'secret'});
 const v=await view();
 assert.doesNotMatch(JSON.stringify(v.access),/sensitive|secret|username/);
 assert.equal(v.access.status,'human-check');
 assert.ok((await o('prepare')).error);
});
test('Access requests cannot create or edit an active release job',async()=>{
 const {o,poll,w,view,take}=await sample();
 await poll(connected);
 const job=(await o('prepare')).job;
 await o('open');
 const a=await take(connected);
 assert.deepEqual((await view()).job,job);
 assert.ok((await w('access-finish',{...a,access:waiting,result:'blocked'})).ok);
 assert.deepEqual((await view()).job,job);
 assert.ok((await o('prepare')).error);
});
