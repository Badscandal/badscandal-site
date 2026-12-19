/* 19 Dec 2026: the Mac controls now ship independently of the retired dashboard. */
/* Check the worker panel with stale and unavailable data, and with a private report. */
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src = readFileSync(new URL('../js/hq-operators.js',import.meta.url),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));
function panel() {
  let now=1700000000000;
  const job={id:'ideas',minutes:30,version:0,result:{state:"ok",checked:3,issues:0,at:now},
    history:[{state:"ok",at:now},{state:"review",at:now-60000}],
    work:{at:now,values:{movieGap:2},needs:1,ideas:['match']}};
  const r={s:200,j:{owner:true,online:true,at:now,now,jobs:[job]}};
  const events={}, document={addEventListener:(k,cb)=>events[k]=cb,querySelectorAll:()=>[]};
  const HQ={getJSON:async()=>r},window={HQ};
  vm.runInNewContext(src.slice(src.indexOf('/* Read-only checks on the studio Mac.')),
    {window,HQ,document,Date:{now:()=>now}});
  function click(op) {
    const b={dataset:{op,id:'ideas'},closest:q=>q==='[data-op]'?b:{dataset:{opsPanel:'home'}}};
    events.click({target:b});
  }
  return {r,click,api:window.HQOperators,show:()=>window.HQOperators.place("home"),
    load:async()=>{events["hq:landed"]();await flush();},advance:ms=>{now+=ms;}};
}
test("Reported worker health expires even before the next refresh",async()=>{
  const p=panel(); await p.load();
  assert.ok(p.api.info().online);
  p.advance(12*60000);
  assert.equal(p.api.info().online,false);
  assert.match(p.show(),/Mac offline/);
});
test("A failed read cannot leave a green result, and a rejected session removes the private report",async()=>{
  const p=panel(); await p.load();p.click("show");p.click("detail");
  assert.match(p.show(),/Previous checks/);
  assert.match(p.show(),/See creative proposals/);
  assert.equal((p.show().match(/<li><i data-os=/g)||[]).length,1);
  p.r.s=503;p.click('refresh');await flush();
  assert.equal(p.api.info(),null);
  assert.match(p.show(),/Unconfirmed/);
  assert.doesNotMatch(p.show(),/Movie edits needed|mid-turn|data-os="ok"/);
  p.r.s=403;p.click("refresh");await flush();
  assert.match(p.show(),/Worker reports unavailable/);
  assert.doesNotMatch(p.show(),/Previous checks|Creative directions/);
});
