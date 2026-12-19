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


const practical = en => runInNewContext(['lessons','guide','operations','farm']
  .map(name=>file('lily/'+name+'.js','utf8')).join('\n')+
  '\n;({farmPlan,opsPlan,opsLabels,lessonBackup,draftBrief,bookingPreview,opsVisual,formatOptions})',
  {T:(a,b)=>en?a:b})
test('Farm stands alone and covers registration through receipt checks in either language',()=>{
 const html=file('lily/index.html','utf8')
 assert.ok(html.includes('operations.js')&&html.indexOf('operations.js')<html.indexOf('app.js'))
 for(const en of [true,false]){
  const {opsPlan,opsLabels,farmPlan}=practical(en)
  const stages=opsPlan()
  assert.equal(stages.length,6)
  assert.equal(opsLabels().length,stages.length)
  for(const a of stages){
    assert.ok(a.title && a.device && a.steps.length>=3 && a.evidence && a.q && a.hint)
    assert.equal(a.options.length,3)
    assert.ok(a.options[a.correct])
  }
  const ops=JSON.stringify(stages)
  for(const name of ['Home','Phones','Accounts','Calendar','Xcode','Developer Mode','Register device',
    'Save details','Register and prepare WDA','Finish registration','Numbers only','Warming',
    'Account group','Herself Journal','Anime Edits','Movie edits','Instagram','TikTok time','Upload & draft','Review schedule','Confirm','Activity','Ready'])assert.ok(ops.includes(name),name)
  assert.match(ops,/owner|proprietário/)
  assert.match(JSON.stringify(farmPlan()),/anime lyric edit/)
  assert.match(JSON.stringify(farmPlan()),/YYYY-MM-DD/)
 }
})
test('The three examples describe the output frame. Movie briefs stay upright.',()=>{
 for(const en of [true,false]){
   const {formatOptions,draftBrief}=practical(en)
   assert.deepEqual(Array.from(formatOptions(),x=>x.id),['vertical','wide','inset'])
   const wide=draftBrief('anime',true,'wide')
   const inset=draftBrief('anime',true,'inset')
   assert.match(wide,/1920 × 1080/)
   assert.doesNotMatch(wide,/1080 × 1920/)
   for(const ratio of ['9:16','16:9','1080 × 1920'])assert.ok(inset.includes(ratio))
   for(const choice of formatOptions()){
     const movie=draftBrief('movie',false,choice.id)
     assert.match(movie,/9:16/)
     assert.doesNotMatch(movie,/16:9|Anime/)
     assert.match(movie,/Movie Edits/)
     assert.match(draftBrief('anime',false,choice.id),/Anime Edits/)
   }
 }
})
test('Farm notes and progress restore independently of old creator backups',()=>{
 const {lessonBackup,bookingPreview}=practical(true)
 const prev={at:4,log:[{pass:true,done:123,note:'my earlier entry'}]}
 const out=lessonBackup({edition:2,data:{farm:prev,operations:{at:5,log:[{pass:true,done:111,note:'new'}]}}})
 assert.equal(out.operations.at,5)
 assert.equal(out.operations.log[0].done,111)
 assert.equal(out.farm.log[0].note,'my earlier entry')
 assert.equal(lessonBackup({data:{operations:{at:6,log:[]}}}).operations.at,0)
 // 19 Dec: both practice groups include Instagram automatically, just like Calendar.
 assert.equal(bookingPreview('2027-01-04','19:30',''),null)
 assert.equal(bookingPreview('','19:30','movie'),null)
 assert.equal(bookingPreview('2027-01-04','','movie'),null)
 for(const en of [true,false]){
   const {opsVisual,bookingPreview}=practical(en)
   assert.doesNotMatch(opsVisual(4),/trialIG|checkbox/)
   for(const kind of ['anime','movie'])assert.match(bookingPreview('2027-01-04','19:30',kind),/19:30.*TikTok.*Instagram.*YouTube/s)
 }
 assert.doesNotMatch(file('lily/media/Lilian-Claude.md','utf8'),/Include Instagram|Instagram choice|escolha do Instagram/)
 for(const f of ['farm','operations']){
   assert.doesNotMatch(file('lily/'+f+'.js','utf8'),/fetch\(|XMLHttpRequest|sendBeacon|drive\.google\.com\/drive\/folders/)
 }
})


test('Survivors is a separate, local final assignment in both languages and keeps its booking evidence',()=>{
 for(const en of [true,false]){
  const {survivorsSteps,lessonBackup,assignmentDone}=runInNewContext(['lessons','guide','operations','farm']
    .map(name=>file('lily/'+name+'.js','utf8')).join('\n')+'\n;({survivorsSteps,lessonBackup,assignmentDone})',{T:(a,b)=>en?a:b})
  const steps=survivorsSteps()
  assert.equal(steps.length,6)
  const text=JSON.stringify(steps)
  for(const term of ['Survivors','Anime Edits','Instagram','VIDEO CREATOR','After Effects','Drive','Calendar','TikTok','YouTube','Scheduled','Check access']) assert.ok(text.includes(term),term)
  const all={checks:Array(6).fill(true),note:'Take 2 · 00:04 · 19:35 Dublin'}
  assert.equal(assignmentDone(all),true)
  assert.equal(assignmentDone({...all,note:''}),false)
  assert.equal(assignmentDone({...all,checks:[true,true,true,true,true,false]}),false)
  assert.equal(assignmentDone(lessonBackup({edition:2,data:{survivors:all}}).survivors),true)
  assert.equal(assignmentDone(lessonBackup({edition:2,data:{survivors:{...all,checks:Array(6).fill("yes")}}}).survivors),false)
  assert.equal(assignmentDone(lessonBackup({edition:2,data:{}}).survivors),false)
 }
 assert.match(file('lily/app.js','utf8'),/#survivors/)
})
