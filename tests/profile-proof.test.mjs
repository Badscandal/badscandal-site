/* Synthetic phone receipts. Nothing leaves memory. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memoryDesk} from '../netlify/lib/staff-sample.mjs';
import {sync, POSTS} from '../netlify/lib/farm.mjs';
const now=Date.parse('2026-12-15T12:15:00Z');
const booking={id:'fp1tiktok',platform:'tiktok',account:'tiktok:madeuptt',edit:'touchme__anime-flow__abcde123',kind:'post',page:'pgmade0001',at:now,status:'scheduled'};
const first={item:booking.id,edited:false,postedAt:now,verified:'reported',account:booking.account,edit:booking.edit};
const proof={...first,verified:'verified',basis:'caption'};
const get=async s=>(await s.get(POSTS,{type:'json'})).items[0];
async function prepare(overrides={}){
    const s=memoryDesk();
    await s.setJSON(POSTS,{items:[{...booking,...overrides}]});
    return s;
}
test('profile confirmation keeps the booking time and does not request another YouTube release',async()=>{
    const s=await prepare();
    const res=await sync(s,{posts:[first]},now);
    assert.equal(res.youtubePing,undefined); // 26 Dec 2026: no Desk push for YouTube any more
    const update=await sync(s,{posts:[proof]},now+3600000);
    assert.equal(update.youtubePing,undefined);
    assert.equal((await get(s)).postedAt,now);
    assert.equal((await get(s)).verified,'verified');
    assert.equal((await get(s)).status,'verified');
    assert.equal((await get(s)).basis,'caption');
    assert.equal((await get(s)).marked,true);
    const again=await sync(s,{posts:[proof]},now+3605000);
    assert.equal(again.youtubePing,undefined);
    const replay=await sync(s,{schedule:[{...booking,status:'posted'}],posts:[first]},now+3610000);
    assert.equal(replay.youtubePing,undefined);
    assert.equal((await get(s)).verified,'verified');
    assert.equal((await get(s)).status,'verified');
    assert.equal((await get(s)).postedAt,now);
});
test('a different account, edit, time, type or unresolved match cannot promote a signed-in profile observation',async()=>{
    for(const delta of [{account:'tiktok:another'}, {account:undefined},{edit:'different'},{edit:undefined},{kind:'story'},{postedAt:now-6000},{postedAt:true},{postedAt:undefined},{postedAt:now+3000000}]){
        const s=await prepare();
        await sync(s,{posts:[first]},now);
        const row=await get(s);
        const update=await sync(s,{posts:[{...proof,...delta}]},now+900000);
        assert.equal(update.youtubePing,undefined);
        assert.deepEqual(await get(s),row);
    }
    for(const overrides of [{status:'posted',verified:'unknown',basis:'ambiguous'},{status:'cancelled'},{status:'needs_caption'}]){
        const s=await prepare(overrides);
        const row=await get(s);
        const update=await sync(s,{posts:[proof]},now+60000);
        assert.equal(update.youtubePing,undefined);
        assert.deepEqual(await get(s),row);
    }
});

const report=(status="verified",delta={})=>({...booking,status,...delta});
test("a contradictory or missing positive receipt cannot mark a scheduled post or release a Short",async()=>{
    for(const posts of [[],[{...proof,postedAt:now+1}],[{...proof,account:"tiktok:other"}],[{...proof,edit:"wrong"}],
        [{...proof,kind:"story"}],[first],[first,proof],[{...proof,postedAt:undefined}]]){
        const s=await prepare({caption:"A confirmed caption"});
        await s.setJSON("post/"+booking.edit+".json",{name:booking.edit,state:"taken",chunks:1,size:2,sha256:"a".repeat(64)});
        const before=await get(s);
        const update=await sync(s,{schedule:[report()],posts},now);
        assert.equal(update.youtubePing,undefined);
        assert.deepEqual(await get(s),before);
        assert.equal(update.posts.some(p=>p.item===booking.id),false);
    }
});
test("a valid paired receipt promotes the correct item once, including on a replay or invalid late snapshot",async()=>{
    const s=await prepare();
    const update=await sync(s,{schedule:[report("posted")],posts:[first]},now);
    assert.equal(update.youtubePing,undefined);assert.equal((await get(s)).status,"posted");
    const before=await get(s);
    for(const delta of [{postedAt:now-6000},{account:"tiktok:another"},{edit:"unrelated"}]){
        const bad=await sync(s,{schedule:[report()],posts:[{...proof,...delta}]},now+900000);
        assert.equal(bad.youtubePing,undefined);assert.deepEqual(await get(s),before);
    }
    const upgrade=await sync(s,{schedule:[report()],posts:[proof]},now+3600000);
    assert.equal(upgrade.youtubePing,undefined);
    assert.equal((await get(s)).verified,"verified");
    assert.equal((await get(s)).status,"verified");
    assert.equal((await get(s)).postedAt,now);
    assert.equal((await sync(s,{schedule:[report()],posts:[proof]},now+4000000)).youtubePing,undefined);
});
test("a concurrent writer accepting the same receipt cancels the superseded release signal",async()=>{
    const s=await prepare();
    const set=s.setJSON.bind(s);
    let won=false;
    s.setJSON=async(k,v,o)=>{
        if(k===POSTS && o?.onlyIfMatch && !won){
            won=true;
            await set(k,v,o);
            return {modified:false};
        }
        return set(k,v,o);
    };
    const update=await sync(s,{schedule:[report("posted")],posts:[first]},now);
    assert.equal(won,true);
    assert.equal(update.youtubePing,undefined);
    assert.equal((await get(s)).status,"posted");
});
test("two simultaneous phone receipts only confirm one first delivery and a late failure cannot undo it",async()=>{
    const s=await prepare();
    const results=await Promise.all([0,1].map(()=>sync(s,{schedule:[report("posted")],posts:[first]},now)));
    assert.equal(results.filter(r=>r.youtubePing!==undefined).length,0);
    const before=await get(s);
    for(const state of ["failed","cancelled","skipped","in_progress","scheduled"]){
        const r=await sync(s,{schedule:[report(state)]},now+1200000);
        assert.equal(r.youtubePing,undefined);
        assert.deepEqual(await get(s),before);
    }
});
test("a contradictory profile observation only holds its own receipt",async()=>{
    const s=memoryDesk(), other={...booking,id:"fp2ttok",account:"tiktok:second",edit:"another"};
    await s.setJSON(POSTS,{items:[booking,other]});
    const result=await sync(s,{
      schedule:[report(),report("posted",{id:other.id,account:other.account})],
      posts:[{...proof,account:other.account},{...first,item:other.id,account:other.account,edit:other.edit}]
    },now);
    assert.equal(result.youtubePing,undefined);
    const [a,b]=(await s.get(POSTS,{type:"json"})).items;
    assert.deepEqual(a,booking);
    assert.equal(b.status,"posted");
    assert.equal(b.postedAt,now);
});
