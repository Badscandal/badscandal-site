import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {respond} from '../netlify/functions/lily-feedback.mjs'
const load=()=>runInNewContext(file('lily/lessons.js','utf8')+';lessons')
test('chapter has paired lessons, tasks, answers and proof in both languages',()=>{
 const l=load()
 assert.equal(l.length,33)
 assert.equal(new Set(l.map(x=>x.id)).size,l.length)
 for(const x of l){
 for(const a of [x.en,x.pt]){
 assert.equal(a.steps.length,3)
 assert.ok(a.proof && a.prompt && a.quiz.length===5 && a.goal)
 for(const s of a.steps)assert.ok(s.length>55,x.id)
 }
 assert.equal(x.en.steps.length,x.pt.steps.length)
 }
})
test('unlisted chapter, fully local assets',()=>{
 const body=file('lily/index.html','utf8')
 assert.match(body,/noindex/)
 for(const [i,l] of load().entries()){
   assert.ok(l.pt.intro.length>40)
   assert.ok(file('lily/media/pt-'+String(i+1).padStart(2,'0')+'.mp3').length>25000)
 }
 for(let i of [0,1,2,3,4,"ae"])for(let lang of ['en','pt'])assert.ok(file('lily/media/'+i+lang+'.mp4').length>30000)
})
const url='https://example.test/api/lily/feedback?lesson=brief'
const req=(data,origin='https://example.test')=>new Request(url,data?{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
test('comments require an HQ admin and same-origin writes',async()=>{
 const records=new Map()
 const mock={get:async k=>records.get(k)||null,setJSON:async(k,v)=>records.set(k,v),list:async()=>({blobs:[...records.keys()].map(key=>({key}))})}
 const run=(r,me={name:'Mentor',role:'admin'})=>respond(r,me,()=>mock)
 assert.equal((await run(req(),null)).status,401)
 assert.equal((await run(req(),{role:'creator'})).status,403)
 assert.equal((await run(req({text:'hello'},'https://example.net'))).status,403)
 assert.equal((await run(req({text:' '}))).status,400)
 assert.equal((await run(req({text:'a'.repeat(1001)}))).status,400)
 assert.equal((await run(req({text:'Keep the last frame',author:'fake'}))).status,201)
 const r=await run(req())
 assert.match(r.headers.get('Cache-Control'),/no-store/)
 const rows=(await r.json()).comments
 assert.equal(rows[0].author,'Mentor')
 assert.equal(rows[0].text,'Keep the last frame')
})

test('earlier lesson records survive the upgrade without carrying over quiz answers',()=>{
 const restore=runInNewContext(file('lily/lessons.js','utf8')+'\n'+file('lily/guide.js','utf8')+'\nlessonBackup')
 const data=restore({data:{lang:'pt',last:'terminal',terminal:{done:true,answer:1,note:'my folder'},mcp:{proof:'my file'},jsx:{local:[{text:'idea'}]},brief:{done:true}}})
 assert.equal(data.last,'finder')
 assert.equal(data.finder.note,'my folder')
 assert.equal(data.finder.done,true)
 assert.equal(data.finder.retry,true)
 assert.equal(data.finder.answer,undefined)
 assert.equal(data.lookup.proof,'my file')
 assert.equal(data.title.local[0].text,'idea')
 assert.equal(data.brief.done,true)
 assert.equal(data.start.done,false)
 assert.equal(data.lang,'pt')
})

test('Farm prompts use the right chat, time and Drive destination in both languages',()=>{
 const script=file('lily/farm.js','utf8')
 for(const en of [true,false]){
  const kit=runInNewContext(script+';({farmPlan,driveTrail,draftBrief})',{T:(a,b)=>en?a:b})
  const steps=kit.farmPlan()
  assert.equal(steps.length,5)
  assert.equal(steps[1].options[steps[1].correct],'Claude god')
  assert.equal(steps[2].options[steps[2].correct],'VIDEO CREATOR')
  assert.equal(kit.driveTrail,'Google Drive → Shared drives → Team Folder → Badscandal → Completed GPT Edits')
  for(const style of ['anime','movie']) for(const close of [true,false]){
   const prompt=kit.draftBrief(style,close)
   assert.match(prompt,/Survivors.*0:15/)
   assert.match(prompt,/Completed GPT Edits/)
  }
 }
 const restore=runInNewContext(file('lily/lessons.js','utf8')+'\n'+file('lily/guide.js','utf8')+'\nlessonBackup')
 const a=restore({chapter:1,edition:2,data:{brief:{done:true},farm:{at:2,log:[{done:100,pass:true,note:'my first observation'}]}}})
 assert.equal(a.farm.at,2)
 assert.equal(a.farm.log[0].done,100)
 assert.equal(a.brief.done,true)
})

