/* Exercise the actual Home handlers without making requests or using real inbox data. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "../js/hq-lib.js";
import "../js/hq-chart.js";
import "../js/hq-growth.js";
import "../js/hq-look.js";
const code = readFileSync(new URL("../js/hq-phone.js", import.meta.url), "utf8");
const flush = () => new Promise(resolve => setImmediate(resolve));
const ask = (key, title) => ({ group: "question", type: "ask", key, title, from: "Desk", done: true });
function device() {
  const handlers = {}, calls = [], events = [], folds = [], jumps = [], err = {}, busy = new Set();
  const home = { innerHTML: "", contains: el => el === document.activeElement, querySelectorAll: () => folds };
  const board = { staff: [], releases: [], needs: { items: [ask("one","First"), ask("two","Second <sample>")] } };
  const document = {
    hidden: false, body: { appendChild() {} },
    getElementById: id => id === "phoneHome" ? home : id === "home-work"
      ? { scrollIntoView() { jumps.push("scroll"); }, focus() { jumps.push("focus"); } } : null,
    addEventListener(type, cb) { (handlers[type] ||= []).push(cb); },
    dispatchEvent(evt) { events.push(evt.type); },
    querySelector: key => key.includes("data-nerr") ? err : null,
    createElement: () => ({ setAttribute() {}, style: {} })
  };
  const context = {
    document, console, HQLib: globalThis.HQLib, HQLook: globalThis.HQLook,
    HQ: { sample: false, sheet: () => null, overview: () => null, instagram: () => null,
      esc: t => String(t).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),
      postJSON: (url, body) => new Promise((ok, fail) => calls.push({url, body, ok, fail})) },
    HQStaff: { board: () => board, reload() { board.needs.items.shift(); return Promise.resolve(); } },
    HQEdits: { nowCard: () => "<div>Today's schedule</div>" },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    CustomEvent: class { constructor(type) { this.type = type; } }, setTimeout, clearTimeout
  };
  context.window = context;
  vm.runInNewContext(code, context);
  const draw = () => context.HQPhone.draw();
  const fire = (type, target = {}) => handlers[type].forEach(cb => cb({target}));
  const act = (key, act) => {
    const card = { setAttribute: name => busy.add(name), removeAttribute: name => busy.delete(name), classList: { add() {} } };
    const btn = { getAttribute: name => ({"data-nk":key,"data-nact":act})[name],
      closest: sel => sel === "[data-nact]" ? btn : sel === ".needcard, .note" ? card : null };
    fire("click", btn);
    return btn;
  };
  draw();
  return {home, calls, board, document, folds, draw, fire, act, err, jumps, busy, events};
}
test("Home puts one answer first, keeps the remaining questions and restores the open one", () => {
  const d = device();
  assert.ok(d.home.innerHTML.indexOf("First") < d.home.innerHTML.indexOf("Today's schedule"));
  assert.equal((d.home.innerHTML.match(/<details class="home-question"/g) || []).length, 1);
  assert.match(d.home.innerHTML,/Second &lt;sample&gt;/);
  assert.doesNotMatch(d.home.innerHTML,/<sample>/);
  d.folds.push({ getAttribute: () => "two", open: true });
  const field = d.document.activeElement = { getAttribute: k => k === "data-nf" ? "text" : "two", hasAttribute: () => true, value: "A draft <reply>" };
  d.fire("input", field);
  d.board.needs.items[0].title = "Updated";
  d.draw();
  assert.doesNotMatch(d.home.innerHTML,/Updated/);
  d.document.activeElement = null;
  d.draw();
  assert.match(d.home.innerHTML,/Updated/);
  assert.match(d.home.innerHTML,/data-home-question="two" open/);
  assert.match(d.home.innerHTML,/A draft &lt;reply&gt;/);
  d.fire("hq:login");
  d.folds.length = 0;
  d.draw();
  assert.doesNotMatch(d.home.innerHTML,/A draft|data-home-question="two" open/);
});
test("A second tap during a save is ignored even if the page has repainted", async () => {
  const d = device();
  d.act("constructor", "done"); d.act("one", "other"); d.act("one","yes");
  assert.equal(d.calls.length, 0);
  const first = d.act("one", "done");
  d.draw(); d.act("one", "done");
  assert.equal(first.disabled,true);
  assert.equal(d.busy.has("aria-busy"),true);
  assert.equal(d.calls.length,1);
  d.calls[0].fail(new Error("offline"));
  await flush();
  assert.equal(first.disabled,false);
  assert.equal(d.busy.size,0);
  assert.match(d.err.textContent,/Check the latest status/);
  d.act("one", "done");
  d.calls[1].ok({s:200,j:{ok:true}});
  await flush();
  assert.doesNotMatch(d.home.innerHTML,/data-nk="one"/);
  assert.match(d.home.innerHTML,/data-nk="two"/);
  assert.equal(d.events.filter(e => e === "hq:decided").length,1);
});
test("A reply from a former login cannot redraw the inbox or unlock another login's action", async () => {
  const d = device();
  d.act("one", "done"); d.fire("hq:login"); d.draw(); d.act("one", "done");
  d.calls[0].ok({s:200,j:{ok:true}});
  await flush();
  d.act("one","done");
  assert.equal(d.calls.length,2);
  assert.equal(d.events.includes("hq:decided"),false);
  assert.match(d.home.innerHTML,/data-nk="one"/);
});
test("Home shortcuts move focus, and a count with no details offers recovery", () => {
  const d = device();
  const jump = k => d.fire("click",{closest:s => s === "[data-home-jump]" ? {getAttribute:() => k} : null});
  jump("unknown"); jump("work");
  assert.deepEqual(d.jumps,["scroll","focus"]);
  d.board.needs = {total:2}; d.draw();
  assert.match(d.home.innerHTML,/Reload questions/);
  assert.doesNotMatch(d.home.innerHTML,/No outstanding/);
  d.board.needs = {items:[]}; d.draw();
  assert.doesNotMatch(d.home.innerHTML,/Reload questions/);
  assert.match(d.home.innerHTML,/No outstanding/);
});
