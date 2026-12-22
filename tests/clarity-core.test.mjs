/* Synthetic DOM interactions. No network, accounts, delivery requests or storage. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { dashboard, emptySummary } from "../netlify/lib/admin.mjs";
await import("../js/hq-lib.js");
const source = name => readFileSync(new URL("../js/hq-" + name + ".js", import.meta.url), "utf8");
const settled = () => new Promise(resolve => setImmediate(resolve));

function dom() {
  const nodes = new Map(), selectors = new Map(), timers = [];
  function get(id) {
    if (nodes.has(id)) return nodes.get(id);
    const attrs = {}, classes = new Set(), listeners = {};
    let html = "";
    const el = {
      id, hidden: false, value: "", children: [], writes: 0, jumps: 0,
      set innerHTML(s) { html = s; this.writes++; }, get innerHTML() { return html; },
      classList: {
        add: k => classes.add(k), remove: k => classes.delete(k),
        contains: k => classes.has(k), toggle(k, on) { if (on) classes.add(k); else classes.delete(k); }
      },
      setAttribute(k,v) { attrs[k] = String(v); }, getAttribute: k => attrs[k] ?? null,
      removeAttribute(k) { delete attrs[k]; },
      addEventListener(k,f) { (listeners[k] ||= []).push(f); },
      fire(k,extra = {}) {
        const e = { target: this, preventDefault() {}, stopPropagation() {}, ...extra };
        for (const f of listeners[k] || []) f(e);
      },
      click() { this.fire("click"); }, focus() { document.activeElement = this; },
      scrollIntoView() { this.jumps++; },
      getBoundingClientRect: () => ({ height: 0 }),
      querySelector: k => selectors.get(k) || null, querySelectorAll: k => selectors.get(k) || [],
    };
    nodes.set(id, el);
    return el;
  }
  const document = Object.assign(get("doc"), { body: get("body"), getElementById: get,
    documentElement: { style: { setProperty() {} } } });
  const window = Object.assign(get("win"), { HQLib: globalThis.HQLib, scrollTo() {}, dispatchEvent() {} });
  const location = { hash: "#today", pathname: "/hq", search: "" };
  const ctx = { window, document, location, navigator: {}, Event, URLSearchParams, clearInterval,
    history: { replaceState(a,b,url) { location.hash = url.slice(url.indexOf("#")); } },
    setTimeout(f) { timers.push(f); } };
  return { get, window, document, ctx, selectors, timers, run: name => vm.runInNewContext(source(name), ctx) };
}

function pages() {
  const ui = dom(), {get,window,document,selectors} = ui;
  let status = 200, empty = false;
  document.body.setAttribute("data-view", "pages");
  selectors.set("#logTools .chip", ["all","yes","no"].map(v => {
    const chip = get(v); chip.setAttribute("data-f", v); chip.closest = () => chip; return chip;
  }));
  selectors.set('[data-f="all"]', get("all"));
  get("logTools").insertAdjacentHTML = (where, html) => assert.match(html, /id="pgClear"/);
  get("pgBody").hidden = true;
  const calls = [];
  window.HQ = {
    esc: String, stable: JSON.stringify, kept: () => null, keep() {}, net() {}, showShell() {},
    authFail: () => false, rangeQuery: () => new URLSearchParams("range=1d"),
    async getJSON(url) {
      calls.push(url);
      if (status === 0) throw Error("offline");
      if (status !== 200) return { s: status };
      const q = new URL(url, "https://example.invalid").searchParams;
      const link = q.get("link") || "alpha", day = "2026-01-01";
      const j = dashboard(emptySummary(), emptySummary(), [day], link);
      j.links = [{id:"alpha",title:"Alpha",cover:"a.jpg"},{id:"beta",title:"Beta"}];
      j.log = empty ? [] : [{ visitor:"sample01", time:day+"T11:00:00Z", country:"ie",
        spotify:false, ad:"source", other:[], app:"web", device:"desktop" }];
      j.logTotal = j.log.length;
      return { s:200, j };
    }
  };
  ui.run("pages");
  return { ...ui, calls, status(s) { status = s; }, empty() { empty = true; } };
}

test("Pages keeps matching results with a warning and hides unrelated figures until a retry succeeds", async () => {
  const ui = pages(), { get, window } = ui;
  await window.HQPages.load();
  assert.equal(get("pgBody").hidden, false);
  assert.match(get("csv").href, /link=alpha/);
  ui.status(0);
  await window.HQPages.reload();
  assert.equal(get("pgBody").hidden, false);
  assert.match(get("pgLoading").innerHTML, /last available/);
  ui.status(502);
  get("link").value = "beta"; get("link").fire("change");
  assert.equal(get("pgBody").inert, true);
  await settled();
  assert.equal(get("pgBody").hidden, true);
  assert.equal(get("pickImg").hidden, true);
  assert.match(get("pgLoading").innerHTML, /data-pages-retry/);
  ui.status(200);
  get("pgLoading").fire("click", { target:{closest:k => k === "[data-pages-retry]"} });
  await settled();
  assert.equal(get("pgBody").hidden, false);
  assert.equal(get("pgBody").inert, false);
  assert.equal(get("pgLoading").hidden, true);
  assert.match(get("csv").href, /link=beta/);
  assert.equal(ui.calls.length, 4);
});

test("Log distinguishes filters from no visits, clears missing choices and preserves audience", async () => {
  const ui = pages(), {get,window,document} = ui;
  await window.HQPages.load();
  get("logTools").fire("click", {target:get("yes")});
  assert.match(get("mlog").innerHTML, /match these filters/);
  assert.equal(get("yes").getAttribute("aria-pressed"), "true");
  assert.equal(get("pgClear").hidden, false);
  get("logTools").fire("click", {target:get("pgClear")});
  assert.equal(document.activeElement, get("all"));
  assert.match(get("logBody").innerHTML, /IE/);
  get("fCc").value = "ie"; get("fCc").fire("change");
  ui.empty();
  get("tBots").click(); await settled();
  assert.match(get("mlog").innerHTML, /No visits in this date range/);
  assert.equal(get("pgClear").hidden, true);
  assert.equal(get("tBots").getAttribute("aria-pressed"), "true");
  assert.match(get("csv").href, /bots=1/);
});

test("Search routes through workspace controls, keeps rows stable and clears on logout", () => {
  const ui = dom(), {get,window,selectors,document} = ui;
  window.HQ = { esc:String };
  get("cmdBox").hidden = get("farmNav").hidden = true;
  const sw = get("switch"), cal = get("calendar"), clicks = [];
  selectors.set('#wsSwitch [data-ws="accounts"]', sw);
  selectors.set('#farmNav [data-farea="sched"]', cal);
  sw.addEventListener("click", () => {
    sw.setAttribute("aria-selected","true"); get("farmNav").hidden = false; clicks.push("workspace");
  });
  cal.addEventListener("click", () => clicks.push("calendar"));
  ui.run("cmd");
  const input = get("cmdInput"), list = get("cmdList");
  get("cmdBtn").click();
  const writes = list.writes;
  input.fire("keydown", {key:"ArrowDown"});
  assert.equal(input.getAttribute("aria-activedescendant"), "cmd-o1");
  const row = get("cmd-o2"); row.setAttribute("data-i", "2"); row.closest = () => row;
  list.fire("mousemove", {target:row});
  assert.equal(list.writes, writes);
  assert.equal(row.getAttribute("aria-selected"), "true");
  input.value = "calendar"; input.fire("input");
  assert.match(list.innerHTML, /Calendar/);
  input.fire("keydown", {key:"Enter",isComposing:true});
  assert.deepEqual(clicks, []);
  input.fire("keydown", {key:"Enter"});
  assert.deepEqual(clicks, ["workspace","calendar"]);
  cal.disabled = true;
  get("cmdBtn").click();
  input.value = "calendar"; input.fire("input");
  assert.match(list.innerHTML, /Nothing found/);
  get("shell").hidden = true;
  document.fire("hq:login");
  assert.equal(get("cmdBox").hidden, true);
  assert.equal(list.innerHTML, "");
  get("cmdBtn").click();
  assert.equal(get("cmdBox").hidden, true);
});

test("Message links reveal the exact nested card and stale jumps stop on navigation", () => {
  const ui = dom(), {get,selectors,ctx,window,timers} = ui;
  const outer = get("outer"), inner = get("inner"), card = get("card");
  card.parentNode = { closest:() => inner }; inner.parentNode = { closest:() => outer };
  card.setAttribute("data-nk", "m:id_7.5");
  const selector = "#today .needcard[data-nk], #today .note[data-nk]";
  selectors.set(selector, [card]);
  ctx.location.hash = "#messages/id_7.5";
  // A real DOM returns null for missing fragment ids.
  const lookup = ctx.document.getElementById;
  ctx.document.getElementById = id => id.startsWith("today-") ? null : lookup(id);
  ui.run("shell");
  assert.equal(ctx.location.hash, "#today/message-id_7.5");
  assert.ok(inner.open && outer.open);
  assert.equal(card.jumps,1);
  ctx.location.hash = "#messages/later"; window.fire("hashchange");
  ctx.location.hash = "#profiles/%zz"; window.fire("hashchange");
  card.setAttribute("data-nk","m:later");
  for (const f of timers.splice(0)) f();
  assert.equal(card.jumps,1);
  assert.equal(timers.length,0);
  assert.equal(get("profiles").hidden,false);
});

test("Sources close, backdrop and Escape all restore the opener", () => {
  const ui = dom(), {get,document} = ui;
  get("healthSheet").hidden = true;
  ui.run("shell");
  for (const close of [()=>get("healthClose").click(), ()=>get("scrim").click(), ()=>document.fire("keydown",{key:"Escape"})]) {
    get("healthBtn").click();
    assert.equal(get("healthSheet").hidden,false);
    close();
    assert.ok(get("healthSheet").hidden && get("scrim").hidden);
    assert.equal(get("healthBtn").getAttribute("aria-expanded"),"false");
    assert.equal(document.activeElement,get("healthBtn"));
  }
});

test("An unrelated song redraw keeps typed handoff fields, never approval or a changed release", () => {
  const ui = dom(), {get,document,ctx} = ui;
  const staff = source("staff");
  ctx.HQ = {me:{name:"Sample",role:"admin",owner:true}}; ctx.board = {};
  vm.runInNewContext(staff.slice(staff.indexOf("  var pageHtml ="), staff.indexOf('  document.addEventListener("hq:me"')),ctx);
  const it = {id:"one",release:{id:"one",status:"scheduled",pack:{wav:"first"}}};
  const key = ctx.handoffIdentity(it);
  assert.ok(key);
  const field = get("field"), tick = get("tick");
  tick.checked = true; field.value = "Unsent"; field.id = "";
  const tile = {dataset:{rnid:"one"},contains:e => e === field, querySelectorAll:() => [tick]};
  let current = tile;
  const box = {
    contains:e => current === tile && tile.contains(e), querySelector:() => current,
    set innerHTML(html) { current = {dataset:{rnid:"one"}, replaceWith(node) { current = node; }}; document.activeElement = null; }
  };
  ctx.handoffKey = key; field.focus();
  ctx.replaceSong(box,"updated metrics",key);
  assert.equal(current,tile);
  assert.equal(document.activeElement,field);
  assert.equal(field.value,"Unsent");
  assert.equal(tick.checked,false);
  it.release.pack.wav = "second";
  ctx.replaceSong(box,"changed master",ctx.handoffIdentity(it));
  assert.notEqual(current,tile);
  ctx.HQ.me.owner = false;
  assert.equal(ctx.handoffIdentity(it),"");
  ctx.HQ.me.owner = true; ctx.HQ.sample = true;
  assert.equal(ctx.handoffIdentity(it),"");
});

test("A broken 200 response never replaces the last good numbers or reaches the cache", async () => {
  const ui = pages(), { window,get } = ui;
  await window.HQPages.load();
  let writes = 0;
  window.HQ.rangeKeep = window.HQ.keep = () => { writes++; };
  window.HQ.getJSON = async () => ({s:200,j:{}});
  await window.HQPages.reload();
  assert.equal(writes,0);
  assert.match(get("pgLoading").innerHTML, /last available/);
  assert.equal(get("pgBody").hidden,false);
});

test("Login interrupts an outstanding Pages read before any drawing or caching", async () => {
  const ui = pages(), {window,get} = ui;
  const original = window.HQ.getJSON;
  let finish, writes = 0;
  window.HQ.getJSON = url => new Promise(resolve => { finish = () => resolve(original(url)); });
  window.HQ.rangeKeep = window.HQ.keep = window.HQ.showShell = () => { writes++; };
  const pending = window.HQPages.load();
  window.HQPages.stop();
  finish(); await pending;
  assert.equal(writes,0);
  assert.equal(get("pgBody").hidden,true);
});
