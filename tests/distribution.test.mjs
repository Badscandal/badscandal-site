import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {memoryDesk} from '../netlify/lib/staff-sample.mjs';
import {macAuth,owner,worker,inspect,assess} from '../netlify/lib/distribution.mjs';

const now=Date.parse('2026-10-10T12:00Z'),machine='9'.repeat(64),id='demo-release';
const inputs={artist:'Artist',label:'Independent',stores:'Confirmed list',territories:'World'};
const files=Object.fromEntries(['master','audio','cover'].map((k,i)=>[k,{sha256:String(i).repeat(64),bytes:2048}]));
const blank=()=>({id,title:"An example single",status:'scheduled',date:'2027-01-15',pack:{kind:'Self-release',
  wav:'https://drive.google.com/file/d/exampleAudio12345/view',artwork:'https://drive.google.com/file/d/exampleCover12345/view',
  genre:'Pop',writers:'Writer name',copyright:'© and ℗ holder',language:'English',explicit:'No'},
  steps:['upload','approved'].map(key=>({key,status:'todo'}))});
async function setup(){
  const s=memoryDesk(),r=blank();await s.setJSON('releases.json',[r]);
  const w=(action,a={},t=now)=>worker(s,{machine,action,...a},t);
  const load=()=>inspect(s,id,now);
  const o=async(action,opts={},t=now)=>{
    const {base,job}=await load();
    return owner(s,{id,base,action,inputs,attempt:job?.attempt,revision:job?.revision||0,proof:job?.proof,...opts},t);
  };
  assert.equal((await w('poll')).job,null);
  return {s,r,w,o,load};
}
async function ready(){
  const ctx=await setup(),{w,o,load}=ctx;
  assert.ok((await o("prepare")).ok);
  const j=(await w("poll")).job;assert.equal(j.state,"requested");
  assert.ok((await w("checked",{attempt:j.attempt,revision:1,files})).ok);
  assert.ok((await o("draft")).error);
  assert.ok((await o("draft",{takeover:true})).ok);
  const job=(await load()).job;
  return {...ctx,go:{attempt:job.attempt,revision:job.revision,proof:job.proof,files,identity:true,noFees:true,catalogueClear:true,rights:true}};
}
test("a poll cannot send a release to the distributor, signatures bind exact body and expire",async()=>{
  const secret="fixture-key-for-unit-tests",at=String(now),body='{"action":"poll"}';
  const key=createHmac("sha256",secret).update("hq-distribution-v1").digest();
  const headers=new Headers({"x-hq-time":at,"x-hq-signature":createHmac("sha256",key).update(at+"."+body).digest("hex")});
  assert.ok(macAuth(headers,body,secret,now));
  assert.equal(macAuth(headers,body+' ',secret,now),false);
  assert.equal(macAuth(headers,body,secret,now+60001),false);
  const {w,o}=await setup();
  assert.ok((await o("approve")).error);
  assert.ok((await w("poll",{machine:"1".repeat(64)})).error);
});
test("no label, legacy, historical, duplicate or incomplete pack can slip through",()=>{
  for(const modify of [r=>r.status="draft",r=>r.date="2026-10-10",r=>r.pack.kind="With a label",
    r=>r.pack.isrc="PREVIOUS",r=>r.pack.prehq="Yes",r=>r.pack.writers="",r=>r.pack.wav="https://invalid.test/file",
    r=>r.steps[0].status="skipped",r=>r.steps[1].status="working",r=>r.storeLog=[{}],r=>r.pack.storeStatus="rejected"]){
      const r=blank();modify(r);assert.ok(assess(r,[r],now).reasons.length);
  }
  const r=blank();assert.equal(assess(r,[r],now).reasons.length,0);
  assert.ok(assess(r,[r,...Array.from({length:25},(_,i)=>({id:String(i),title:String(i)})),{...blank(),id:'old'}],now).reasons.length);
});
test("simultaneous owner clicks and competing claims cannot create a second release",async()=>{
  const {o}=await setup();
  const two=await Promise.all([o("prepare"),o("prepare")]);assert.equal(two.filter(x=>x.ok).length,1);
  const {w,go,load}=await ready();
  const pair=await Promise.all([w('create',go),w('create',go)]);
  assert.equal(pair.filter(x=>x.ok).length,1);
  assert.equal((await w('poll')).job,null);
  assert.equal((await load()).job.state,'creating');
});
test("same URL, different bytes, stale credits, incomplete checks or expired approval stop before writes",async()=>{
  const {w,go,s,r}=await ready();
  for(const patch of [{identity:false},{rights:false},{noFees:false},{catalogueClear:false},{proof:''},
    {files:{...files,master:{...files.master,bytes:1024}}}])assert.ok((await w('create',{...go,...patch})).error);
  assert.ok((await w('create',go,now+3600000)).error);
  r.pack.writers="Other credit";await s.setJSON('releases.json',[r]);assert.ok((await w('create',go)).error);
});
test("retain a saved reference even if the release is removed while the operator is saving",async()=>{
  const {s,w,go}=await ready();await w('create',go);await s.setJSON('releases.json',[]);
  assert.equal((await w('saved',{...go,revision:4,ref:"Draft987"})).state,"reconcile");
  await s.setJSON('releases.json',[blank()]);
  assert.equal((await inspect(s,id,now)).job.ref,'Draft987');
  assert.equal((await w('poll')).job,null);
});
test("a verified draft stays separate from a go-ahead and a submission receipt",async()=>{
  const {w,o,go,s}=await ready(),ref='Draft987';
  assert.equal((await w('create',go)).state,'creating');
  assert.equal((await w('saved',{...go,revision:4,ref})).state,'saved');
  assert.equal((await w('prepared',{...go,revision:5,ref,readBack:true})).state,'prepared');
  assert.ok((await w('submit',{...go,revision:6,ref,readBack:true})).error);
  assert.ok((await o('approve',{ref:'Wrong'})).error);
  assert.ok((await o('approve',{ref})).ok);
  const submit={...go,revision:7,ref,readBack:true};
  assert.equal((await w('submit',submit)).state,'submitting');
  assert.ok((await w('submit',submit)).error);
  assert.equal((await w('submitted',{...submit,revision:8,receipt:true})).state,'submitted');
  assert.equal((await s.get('releases.json',{type:'json'}))[0].steps[1].status,'todo');
});
