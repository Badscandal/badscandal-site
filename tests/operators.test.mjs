import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const NOW = Date.parse("2026-12-08T21:00:00Z");
const MIN = 60 * 1000, DAY = 24 * 3600 * 1000;
const ADMIN = "made-up-admin-password";
const WORKER = "made-up-worker-token-0123456789";
const ORIGIN = "https://badscandal.com";
const AUTH = { authorization: "Bearer " + WORKER };
const envOf = (o = {}) => (k) => ({ ADMIN_KEY: ADMIN, EDITS_WORKER_TOKEN: WORKER, EDITS_WORKER_MODE: "mac", ...o })[k];
const LOGINS = memoryDesk();

async function call(path, { method = "GET", body, cookie = true, headers = {}, env, store, now = NOW } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = "__Host-bs_admin=" + (await makeSession(ADMIN, now));
  if (cookie && method === "POST" && !h.origin) h.origin = ORIGIN;
  const req = new Request(ORIGIN + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) });
  const res = await handleEdits(req, { env: env || envOf(), prod: false, store: () => store, auth: () => LOGINS, now: () => now, fetch: () => { throw new Error("no network"); }, stats: () => memoryDesk() });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { s: res.status, j, text };
}
const path="/api/edits/operators";
const row={id:"coordination",at:NOW,version:0,state:"ok",checked:2,issues:0,elapsed:12};
const post=(store,body,headers={})=>call(path+"/control",{store,method:"POST",body,headers});
const sync=(store,rows,opts={})=>call(path+"/sync",{store,method:"POST",cookie:false,headers:AUTH,body:{rows},...opts});

test("worker reports require a worker key and never store extra fields",async()=>{
 const store=memoryDesk();
 assert.equal((await sync(store,[row],{headers:{},cookie:true})).s,401);
 assert.equal((await sync(store,[{...row, command:"never save this"}])).s,200);
 assert.equal((await call(path,{store,cookie:false})).s,401);
 let view=await call(path,{store});
 assert.equal(view.j.online,true);
 assert.equal(view.j.owner,true);
 assert.ok(!view.text.includes("never save this"));
 assert.equal((await call(path,{store,now:NOW+13*MIN})).j.online,false);
 assert.equal((await sync(store,[row,row])).s,400);
 assert.equal((await sync(store,[{...row,id:"constructor"}])).s,400);
 assert.equal((await sync(store,[{...row,checked:-1}])).s,400);
 assert.equal((await sync(store,[{...row,at:NOW+DAY}])).s,400);
});
test("sample and cross-origin requests cannot change worker settings",async()=>{
 const store=memoryDesk(),body={id:row.id,version:0,action:"pause"};
 assert.equal((await post(store,body,{origin:"https://example.net"})).s,403);
 assert.equal((await call(path+"/control?sample=1",{store,method:"POST",body})).j.ok,false);
 assert.equal((await call(path+"?sample=1",{store})).j.owner,false);
 assert.equal((await post(store,{...body,action:"execute"})).s,409);
 assert.equal((await post(store,{...body,id:"__proto__"})).s,409);
 assert.equal((await post(store,body)).s,200);
 assert.equal((await post(store,body)).s,409);
 const next=await sync(store,[row]);
 assert.equal(next.j.control[row.id].paused,true);
 assert.equal((await call(path,{store})).j.jobs[0].result,null);
});
test("acknowledgments must match the request version and are idempotent",async()=>{
 const store=memoryDesk(),cmd={id:row.id,version:0,action:"check"};
 await post(store,cmd);
 const view=async()=> (await call(path,{store})).j.jobs[0];
 await sync(store,[row]);
 assert.equal((await view()).pending,true);
 const answer={...row,version:1};
 await sync(store,[answer]); await sync(store,[answer]);
 assert.equal((await view()).pending,false);
 assert.equal((await view()).history.length,1);
 for(let i=1;i<10;i++) await sync(store,[{...answer,at:NOW+i}]);
 assert.equal((await view()).history.length,6);
 assert.equal((await view()).result.at,NOW+9);
});
