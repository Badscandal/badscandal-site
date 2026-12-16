// The course is unlisted and readable without an HQ account. The discussion is private.
import {getStore,getDeployStore} from '@netlify/blobs'
import {who,isAdmin} from '../lib/people.mjs'
import {randomUUID} from 'node:crypto'
export const config={path:'/api/lily/feedback'}
function answer(status,data={}){
 return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','Vary':'Cookie','X-Content-Type-Options':'nosniff'}})
}
export async function respond(req,person,open){
 if(!person)return answer(401)
 if(!isAdmin(person))return answer(403)
 const url=new URL(req.url),id=url.searchParams.get('lesson')
 if(!id||!/^[a-z0-9-]{1,28}$/.test(id))return answer(400)
 const prefix='chapter1/'+id+'/'
 if(req.method==='GET'){
   const db=open(),{blobs}=await db.list({prefix})
   const keys=blobs.map(v=>v.key).sort().slice(-60)
   const comments=await Promise.all(keys.map(key=>db.get(key,{type:'json'})))
   return answer(200,{comments:comments.filter(Boolean)})
 }
 if(req.method!=='POST')return answer(405)
 if(req.headers.get('origin')!==url.origin)return answer(403)
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return answer(415)
 const body=await req.json().catch(()=>null)
 const text=typeof body?.text==='string'?body.text.trim():''
 if(!text||text.length>1000)return answer(400)
 const at=Date.now(),comment={text,author:person.name,at}
 await open().setJSON(prefix+at+'-'+randomUUID()+'.json',comment)
 return answer(201,{comment})
}
export default async (req,ctx)=>{
 try{
 const secret=Netlify.env.get('ADMIN_KEY')||Netlify.env.get('STATS_KEY')
 if(!secret)return answer(503)
 const me=await who(req,{secret,now:Date.now(),store:()=>getStore({name:'admin-auth',consistency:'strong'})})
 const make=ctx.deploy?.context==='production'?getStore:getDeployStore
 return await respond(req,me,()=>make({name:'lily-course',consistency:'strong'}))
 }catch{return answer(503)}
}
