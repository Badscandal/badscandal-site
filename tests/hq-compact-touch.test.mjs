/* Synthetic layout rectangles, real HQ click handlers. No server, writes or real accounts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const source = read("js/hq-edits.js");

test("The phone layer needs compact dimensions, a coarse primary pointer and no hover in both orientations", () => {
  for (const sheet of ["css/hq-glass.css", "css/hq-calendar.css"]) {
    const css = read(sheet).replace(/\s/g, "");
    const guard = "@media(pointer:coarse)and(hover:none)and(max-width:540px)," +
      "(pointer:coarse)and(hover:none)and(orientation:landscape)and(max-height:540px)and(max-width:999px){";
    const start = css.lastIndexOf(guard);
    assert.ok(start > 0, sheet);
    const body = start + guard.length;
    let end = body, depth = 1;
    for (; end < css.length && depth; end++) {
      if (css[end] === "{") depth++;
      if (css[end] === "}") depth--;
    }
    assert.equal(depth, 0);
    const rules = css.slice(body, end);
    const expected = sheet.includes("glass") ? ["--hq-phone:1", "#logTools", ".acfilt", ".hmup", ".cs-fleet"]
      : [".cs-week", ".cs-event", "#hqCalendar", "#cuActions", ".cu-player", "cu-dialog/size"];
    for (const selector of expected) assert.ok(rules.includes(selector), selector);
  }
});

const rect = (top, height) => ({ getBoundingClientRect: () => ({ top, height, bottom:top + height }) });
const id = "instagram:sample";
const accountSelector = '.aclist .acmain[data-fmacc="' + id + '"]';
function page({compact = true, platform} = {}) {
  const events = {}, scroll = [], focus = [], controls = new Map(), nodes = new Map();
  const doc = { body:{}, hidden:false, addEventListener(type, cb) { (events[type] ||= []).push(cb); },
    querySelector:key => controls.get(key) || null, querySelectorAll:() => [], getElementById:key => nodes.get(key) || null };
  const win = {
    HQWorkspace:{current:() => "farm"}, HQ:{getJSON:() => new Promise(() => {}), postJSON:() => assert.fail("Unexpected write")},
    HQApp:platform && {platform}, addEventListener(){}, innerHeight:667,
    getComputedStyle:() => ({getPropertyValue:key => compact && key === "--hq-phone" ? "1" : ""}),
    scrollBy:opts => scroll.push(opts.top), scrollTo:opts => scroll.push(opts.top)
  };
  runInNewContext(source, {window:win, document:doc, CSS:{escape:s=>s}, setTimeout(){}, clearTimeout(){}, setInterval(){},
    clearInterval(){}, localStorage:{getItem:()=>null,setItem(){}}, location:{hash:"#farm"}});
  const state = win.HQEdits.state();
  const control = (key, top = 0, height = 50) => {
    const el = { ...rect(top,height), focus(opts) { assert.equal(opts.preventScroll,true); focus.push(key); doc.activeElement = el; } };
    controls.set(key,el);
    return el;
  };
  control("#shell .hdr",0,58);
  nodes.set("farmNav",rect(602,65));
  function fire(type, target = {}) { for (const listener of events[type] || []) listener({target}); }
  function tap(attr, value, top) {
    const el = {hasAttribute:k=>k===attr, getAttribute:k=>k===attr?value:null,
      closest:sel=>sel.includes("["+attr+"]")?el:null, matches:sel=>top != null && sel.includes(".aclist"), ...rect(top,90)};
    fire("click",el);
  }
  return {state, scroll, focus, control, controls, nodes, win, doc, fire, tap};
}

function selectDay(options, strip, result, heading = strip + 148, daily = false) {
  const ui = page(options);
  Object.assign(ui.state,{sub:"sched",fsView:"week",csFocus:"tasks",fsAcc:id});
  const title = ui.control(daily ? ".cs-calendar .cs-nav" : ".cs-calendar .cs-head",heading);
  title.scrollIntoView = ({block}) => ui.scroll.push(block);
  title.closest = () => ({querySelector:key => key === ".cs-week" ? strip == null ? null : rect(strip,106) : rect(result,80)});
  ui.tap(daily ? "data-fmsday" : "data-csday","2026-12-29");
  assert.equal(ui.state.fsAcc,id);
  assert.equal(ui.state.csFocus,"");
  assert.equal(ui.state.fsDay,"2026-12-29");
  assert.equal(ui.focus.length,1);
  return ui.scroll;
}

test("Week scrolls only far enough to reveal the first result and keeps the strip in view", () => {
  assert.deepEqual(selectDay({},130,335),[]);
  assert.deepEqual(selectDay({platform:"ios"},394,600),[86]);
  assert.deepEqual(selectDay({},-10,250),[-76]);
  assert.deepEqual(selectDay({},125,700),[], "oversize summary cannot push out the dates");
  assert.deepEqual(selectDay({},0,950,800),[436], "a tall week leaves the heading and result in view");
});

test("Fine pointers, the Mac wrapper, Month and directed Day jumps keep the existing reveal", () => {
  assert.deepEqual(selectDay({compact:false},400,600),["start"]);
  assert.deepEqual(selectDay({platform:"mac"},400,600),["start"]);
  assert.deepEqual(selectDay({},null,600),["start"]);
  assert.deepEqual(selectDay({},400,600,500,true),["start"]);
});

function accountPage(options, top = 205) {
  const ui = page(options);
  Object.assign(ui.state,{sub:"farm",alTab:"instagram"});
  ui.control("[data-fmaccback]");
  ui.control('.acfilt [aria-pressed="true"]',95);
  ui.tap("data-fmacc",id,top);
  assert.equal(ui.state.facc,id);
  return ui;
}

test("Explicit All accounts returns to the same filtered row after a reorder, once", () => {
  const ui = accountPage({});
  ui.control(accountSelector,1530,94);
  ui.tap("data-fmaccback","1");
  assert.equal(ui.state.alTab,"instagram");
  assert.deepEqual(ui.focus,["[data-fmaccback]",accountSelector]);
  assert.deepEqual(ui.scroll,[0,1325]);
  ui.tap("data-fmaccback","1");
  assert.equal(ui.scroll.length,2);
});

test("Rotation keeps the account above the bottom bar and a missing row falls back to the filter", () => {
  const ui = accountPage({},760);
  ui.control(accountSelector,1750,100);
  ui.tap("data-fmaccback","1");
  assert.deepEqual(ui.scroll,[0,1256]);
  const missing = accountPage({});
  missing.tap("data-fmaccback","1");
  assert.equal(missing.focus.at(-1),'.acfilt [aria-pressed="true"]');
  assert.deepEqual(missing.scroll,[0,29]);
});

test("Other entry points, logout and desktop never restore a stale account", () => {
  for (const opts of [{compact:false},{platform:"mac"}]) {
    const ui = accountPage(opts);
    ui.tap("data-fmaccback","1");
    assert.deepEqual(ui.scroll,[]);
    assert.deepEqual(ui.focus,[]);
  }
  for (const event of ["hq:logout","hq:login","other"]) {
    const ui = accountPage({});
    if (event === "other") ui.tap("data-fmacc",id);
    else ui.fire(event);
    ui.tap("data-fmaccback","1");
    assert.deepEqual(ui.scroll,[0]);
  }
});

// A report replaces the subtree, detaching the old focused element. Model
// both the focus loss and the new controls instead of reusing the old node.
function reports(ui) {
  const panel = {
    contains:element => [...ui.controls.values()].includes(element),
    querySelector:key => ui.controls.get(key) || null,
    set innerHTML(html) {
      ui.doc.activeElement = ui.doc.body;
      if (panel.omit) ui.controls.delete(panel.omit);
      for (const [key,old] of ui.controls) {
        const {top,height} = old.getBoundingClientRect();
        ui.control(key,top,height);
      }
    }
  };
  ui.nodes.set("fmFarmBody",panel);
  return function refresh(key, attr, remove = false) {
    const active = ui.controls.get(key);
    ui.doc.activeElement = active;
    active.matches = selector => selector.includes(key.includes("cs-head") ? ".cs-head" : key.split(" ")[0]);
    active.getAttribute = k => k === attr && attr === "data-fmacc" ? id : null;
    active.hasAttribute = k => k === attr;
    panel.omit = remove ? key : null;
    const before = ui.scroll.length;
    ui.win.HQEdits.pagesPatch();
    assert.notEqual(ui.doc.activeElement,active);
    assert.equal(ui.scroll.length,before);
    return ui.doc.activeElement;
  };
}

test("Late workspace reports preserve Back, list, filter and tab focus, without replaying a scroll", () => {
  const ui = accountPage({});
  const refresh = reports(ui);
  const back = "[data-fmaccback]", filter = '.acfilt [aria-pressed="true"]', tab = '.actabs [aria-selected="true"]';
  assert.equal(refresh(back,"data-fmaccback"),ui.controls.get(back));
  ui.control(tab);
  assert.equal(refresh(tab,"data-actab"),ui.controls.get(tab));
  ui.control(accountSelector,1530,94);
  ui.tap("data-fmaccback","1");
  assert.equal(refresh(accountSelector,"data-fmacc"),ui.controls.get(accountSelector));
  assert.equal(refresh(accountSelector,"data-fmacc",true),ui.controls.get(filter));
  assert.equal(refresh(filter,"data-alpl"),ui.controls.get(filter));
  assert.deepEqual(ui.scroll,[0,1325]);
});

test("A Week report keeps the agenda focus and does not repeat the reveal", () => {
  const ui = page();
  Object.assign(ui.state,{sub:"sched",fsView:"week"});
  reports(ui);
  const key = ".cs-calendar .cs-head";
  const old = ui.control(key);
  old.matches = selector => selector.includes(".cs-head");
  old.closest = () => null;
  old.hasAttribute = () => false;
  ui.doc.activeElement = old;
  ui.tap("data-csfocus","tasks");
  assert.notEqual(ui.doc.activeElement,old);
  assert.equal(ui.doc.activeElement,ui.controls.get(key));
  assert.equal(ui.doc.activeElement.tabIndex,-1);
  assert.deepEqual(ui.scroll,[]);
});
