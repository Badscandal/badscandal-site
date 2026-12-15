/* Synthetic workspace decisions. Exercise async ordering and visible affordances. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const code = readFileSync(new URL("../js/hq-workspaces.js", import.meta.url), "utf8");
const turn = () => new Promise(ok => setImmediate(ok));
function app() {
  const events = {}, asks = [], saves = [];
  const slot = { innerHTML: "", querySelectorAll: () => [], querySelector: () => null };
  const doc = {
    readyState:"complete", body:{classList:{toggle(){}}},
    addEventListener(name,fn){ (events[name] ||= []).push(fn); },
    dispatchEvent(e){ (events[e.type] || []).forEach(fn => fn(e)); },
    querySelectorAll: () => [], getElementById: name => name === "fmBotsSlot" || name === "wsBody" ? slot : null
  };
  const ctx = { document:doc, location: {hash:"#today"}, localStorage: {getItem: () => "farm", setItem(){}},
    CustomEvent: class { constructor(type){ this.type = type; } },
    HQEdits: {wantsWs: () => true},
    HQ: {sample:false, getJSON: () => new Promise((ok,fail) => asks.push({ok,fail})),
      postJSON: (url,data) => new Promise((ok,fail) => saves.push({url,data,ok,fail}))} };
  ctx.window=ctx;
  vm.runInNewContext(code,ctx);
  const event = (type,options={})=>doc.dispatchEvent({type,...options});
  const press = (key,id) => {
    const data = {"data-wschoice":key, "data-wsid":id};
    const target={ getAttribute:k=>data[k], hasAttribute:k=>Object.hasOwn(data,k),
      closest:sel=>sel.includes("[data-wschoice]") ? target : null };
    event("click",{target});
  };
  function answer(i,names=["first","second"],sample=false){
    const cards=names.map(id=>({id,owner:"Desk",text:"Question "+id,line:"Check"}));
    asks[i].ok({s:200,j:{workspace:"farm",auto:{needsYou:cards},sample}});
    return turn();
  }
  return {api:ctx.HQWorkspace, slot, event, press, asks, saves, answer};
}
test("A workspace reply cannot be sent twice, and an older read cannot bring it back",async()=>{
  const a=app();
  await a.answer(0);
  a.api.reload();
  a.press("yes","first"); a.press("no","first");
  assert.equal(a.saves.length,1);
  assert.match(a.slot.innerHTML,/Saving…/);
  a.saves[0].ok({s:200,j:{ok:true}});
  await turn();
  assert.equal(a.asks.length,3);
  assert.equal(a.api.botCount(),1);
  await a.answer(1);
  assert.equal(a.api.botCount(),1);
  await a.answer(2,["second"]);
  assert.doesNotMatch(a.slot.innerHTML,/Question first/);
});
test("A failed read disables decisions until recovery, and a failed save can be retried",async()=>{
  const a=app(); await a.answer(0);
  a.api.reload(); a.asks[1].fail(new Error("offline")); await turn();
  assert.match(a.slot.innerHTML,/data-wsretry/);
  assert.match(a.slot.innerHTML,/disabled data-wschoice/);
  a.press("yes","first"); assert.equal(a.saves.length,0);
  a.api.need(); await a.answer(2);
  assert.doesNotMatch(a.slot.innerHTML,/data-wsretry/);
  a.press("yes","first");a.saves[0].fail(new Error("lost"));await turn();
  assert.match(a.slot.innerHTML,/Refresh to check/);
  a.press("yes","first");assert.equal(a.saves.length,2);
});
test("A login discards old decisions and late callbacks, and sample answers cannot be sent",async()=>{
  const a=app();await a.answer(0);
  a.press("yes","first"); a.api.reload(); a.event("hq:login");
  assert.equal(a.api.data(),null);
  a.api.need(); await a.answer(2,["example"],true);
  a.saves[0].ok({s:200,j:{ok:true}}); await a.answer(1);
  assert.equal(a.asks.length,3);
  assert.doesNotMatch(a.slot.innerHTML,/Question first/);
  assert.match(a.slot.innerHTML,/Question example/);
  a.press("yes","example");assert.equal(a.saves.length,1);
});
test("An access error removes private cards and presents a retry",async()=>{
  const a=app();await a.answer(0);
  a.api.reload();a.asks[1].ok({s:403,j:{}});await turn();
  assert.equal(a.api.data(),null);
  assert.match(a.slot.innerHTML,/Sign in again/);
  assert.doesNotMatch(a.slot.innerHTML,/Question first/);
});
