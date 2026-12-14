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
  assert.equal((await w('poll',{access:{status:'paired',mode:'automatic'}})).job,null);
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
const confirm={operatorStopped:true,catalogueChecked:true};
test("readback is private to the pinned Mac and returns evidence without a second instruction",async()=>{
  const {w,go,load}=await ready();
  assert.ok((await w('create',go)).ok);
  const a={attempt:go.attempt,revision:3};
  assert.ok((await w("lookup",{...a,machine:'2'.repeat(64)})).error);
  assert.ok((await w("lookup",{...a,attempt:'other'})).error);
  assert.ok((await w("lookup",{...a,revision:5})).error);
  const state=await w('lookup',a);
  assert.equal(state.next.state,"creating");
  assert.equal(state.revision,4);
  for(const key of ['job','pack','inputs','files','machine'])assert.ok(!(key in state));
  assert.equal((await w("lookup",{...a,revision:4})).next,null);
  assert.equal((await w("poll")).review,true);
  assert.equal((await load()).job.revision,4);
  assert.ok((await w('create',go)).error);
});
test("a known earlier draft can be recorded after a lost response and never carries submission approval",async()=>{
  const {w,o,go,load}=await ready(),ref='EXISTING';
  await w('create',go);
  const result={...confirm,outcome:'draft',draftVerified:true,ref};
  for(const patch of [{ref:''},{operatorStopped:false},{catalogueChecked:false},{proof:'changed'},{base:'changed'},{draftVerified:false},{attempt:'different'}]){
    assert.ok((await o('resolve',{...result,...patch})).error);
  }
  assert.equal((await o('resolve',result)).job.state,'prepared');
  assert.equal((await load()).job.ref,ref);
  assert.ok((await o('resolve',result)).error);
  assert.ok((await w('submit',{...go,ref,revision:5,readBack:true})).error);
  assert.equal((await w('poll')).job,null);
  assert.equal((await o('approve',{ref})).job.state,'cleared');
});
test("expiry blocks new side effects but permits a late report of a verified reference",async()=>{
  const {w,o,go,load}=await ready(),ref='EXISTING',later=now+3600001;
  await w('create',go);
  assert.equal((await w('saved',{...go,revision:4,ref},later)).state,'saved');
  assert.equal((await w('prepared',{...go,revision:5,ref,readBack:true},later)).state,'prepared');
  assert.ok((await w('submit',{...go,revision:6,ref,readBack:true},later)).error);
  assert.equal((await load()).job.state,'prepared');
  assert.equal((await o('resolve',{...confirm,outcome:'retain',ref},later)).job.state,'retained');
  assert.ok((await o('prepare')).error);
});
test("a missing submission reply can be verified without a second upload or submission",async()=>{
  const {w,o,go,load}=await ready(),ref='FINAL9';
  await w('create',go);
  await w('saved',{...go,revision:4,ref});
  const result={...confirm,outcome:'receipt',receiptVerified:true,ref};
  assert.ok((await o('resolve',result)).error);
  await w('prepared',{...go,revision:5,ref,readBack:true});
  await o('approve',{ref});
  await w('submit',{...go,revision:7,ref,readBack:true});
  for(const patch of [{ref:'OTHER'},{outcome:'absent',noDraft:true},{outcome:'retain'},{receiptVerified:false},{outcome:'draft',draftVerified:true}]){
    assert.ok((await o('resolve',{...result,...patch})).error)
  }
  await w('stop',{...go,revision:8,reason:'manual review'});
  assert.equal((await o('resolve',result)).job.state,'submitted');
  assert.equal((await w('lookup',{attempt:go.attempt,revision:9})).next.ownerResolution,'receipt');
  assert.ok((await o('resolve',result)).error);
  assert.ok((await o('prepare')).error);
  assert.ok((await w('submit',{...go,revision:10,ref,readBack:true})).error);
  assert.equal((await load()).job.state,'submitted');
});
test("no-draft resolution needs expiry, no saved reference and a separate verified absence",async()=>{
  const {w,o,go}=await ready();
  await w('create',go);
  const result={...confirm,outcome:'absent',noDraft:true};
  assert.ok((await o('resolve',result)).error);
  const later=now+3600001;
  assert.ok((await o('resolve',{...result,noDraft:false},later)).error);
  assert.equal((await o('resolve',result,later)).job.state,'revoked');
  assert.ok((await w('saved',{...go,revision:4,ref:"LATE"},later)).error);
  await w('poll',{access:{status:'paired',mode:'automatic'}},later);
  assert.equal((await o('prepare',{},later)).job.state,"requested");
});
test("only a stopped preflight for this release can be superseded without a false duplicate",async()=>{
  const {w,o,go}=await ready();
  assert.equal((await w('stop',{...go,reason:'manual review'})).state,'blocked');
  const j=(await o('prepare')).job;
  assert.notEqual(j.attempt,go.attempt);
  assert.equal((await w('checked',{attempt:j.attempt,revision:1,files})).state,'checked');
  assert.equal((await w('lookup',{attempt:go.attempt,revision:3})).state,'revoked');
});
test("short-lived Mac readiness is limited to fixed conditions, independent of signed-in owner recovery",async()=>{
  const {w,s,load}=await setup();
  await w('poll',{readiness:'catalogue'});
  assert.equal((await load()).operator,'catalogue');
  await w('poll',{readiness:'untrusted input'});
  assert.equal((await load()).operator,'catalogue');
  assert.equal((await inspect(s,id,now+14*60000)).operator,"unknown");
});
test("a submitted receipt cannot become a draft by renaming the release",async()=>{
  const {w,o,go,s,r}=await ready(),ref='EXISTING';
  await w('create',go);
  await w('saved',{...go,revision:4,ref});
  await w('prepared',{...go,revision:5,ref,readBack:true});
  await o('approve',{ref});
  await w('submit',{...go,revision:7,ref,readBack:true});
  r.pack.upc="EXAMPLE";await s.setJSON('releases.json',[r]);
  assert.equal((await w('submitted',{...go,revision:8,ref,receipt:true})).state,'reconcile');
  assert.ok((await o('resolve',{...confirm,outcome:'draft',ref,draftVerified:true,submissionAbsent:true},now+7200000)).error);
  assert.equal((await o('resolve',{...confirm,outcome:'receipt',ref,receiptVerified:true})).job.state,'submitted');
  assert.deepEqual((await s.get('releases.json',{type:'json'}))[0].steps,r.steps);
});
test('The Mac takes just the authorised upload. A receipt completes upload only, without leaking private fields',async()=>{
  const S=await import('../netlify/lib/staff.mjs');
  const {s,w,o,go}=await ready(),ref='EXISTING';
  const steps=async()=>(await S.listReleases(s))[0].steps;
  assert.equal((await steps())[0].owner,'Mac mini');
  assert.equal((await steps())[0].status,'working');
  await assert.rejects(S.setStep(s,now,S.DEFAULT_ROSTER,{by:"Luke",song:blank().title,step:"upload",status:"done"}),/belongs to the Mac/);
  await w('create',go);
  await w('saved',{...go,revision:4,ref});
  await w('prepared',{...go,revision:5,ref,readBack:true});
  await o('approve',{ref});
  await w('submit',{...go,revision:7,ref,readBack:true});
  assert.equal((await steps())[0].status,'working');
  await w('submitted',{...go,revision:8,ref,receipt:true});
  const result=await steps();
  assert.equal(result[0].status,'done');assert.equal(result[1].status,'todo');
  assert.doesNotMatch(JSON.stringify(result),/EXISTING|attempt|proof|username/);
  await s.setJSON('releases.json',[{...blank(),title:"Edited"}]);
  assert.equal((await steps())[0].status,'blocked');
});
test('Withdrawal before creation releases the queue and a missing access check blocks authorisation',async()=>{
  const S=await import('../netlify/lib/staff.mjs');
  const {s,o}=await ready();await o("revoke");
  assert.equal((await S.listReleases(s))[0].steps[0].status,'todo');
  const k="machine/distribution-v1.json",d=await s.get(k,{type:"json"});
  delete d.access;await s.setJSON(k,d);
  assert.ok((await o("prepare")).error);
});
