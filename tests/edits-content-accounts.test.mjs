/* Content · Accounts (8 Dec 2026). Luke: "the social farm should be content and the 'label' should be changed to
   accounts ... the youtube will be fully run by laura but the tiktok and instagram will be run by the iphone".
   What it pins:
   - the switch reads BADSCANDAL · Content · Accounts · Label; Content keeps the key "farm" (a saved "farm" still opens it);
   - Content and Accounts are the one Farm workspace (current() "farm" for both; mode() says which half);
   - each half has its own areas: Content = Review, Post, Make; Accounts = the groups ("pages") and Phones;
   - opening an area of the other half switches the tab; each half remembers its own area;
   - the Mac mini box is in Accounts › Phones, no longer under Make's Film downloads;
   - every group's chips say who runs the app: TikTok and Instagram the iPhone farm, YouTube Laura.
   Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

function fakeEl() {
  return { classList: { _s: new Set(), toggle(c, on) { if (on) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } } };
}
function store(init = {}) {
  const m = Object.assign({}, init);
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m };
}
/* js/hq-workspaces.js alone: the switch's state, with a body and three buttons */
function workspaces(saved) {
  const ls = store(saved ? { bs_hq_ws: saved } : {});
  const body = fakeEl();
  const btn = (ws) => { const a = {}; return { getAttribute: (k) => (k === "data-ws" ? ws : a[k]), setAttribute: (k, v) => { a[k] = v; }, addEventListener() {}, _a: a }; };
  const btns = ["badscandal", "farm", "accounts", "label"].map(btn);
  const events = [];
  const doc = { body, readyState: "loading", addEventListener() {}, getElementById: () => null, querySelector: () => null,
    querySelectorAll: (q) => (/wsSwitch/.test(q) ? btns : []), dispatchEvent: (e) => events.push(e) };
  const win = { localStorage: ls };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, console, location: { hash: "" },
    CustomEvent: function (n, o) { this.type = n; this.detail = o && o.detail; } };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-workspaces.js"), ctx);
  return { W: win.HQWorkspace, body, btns, ls, events };
}

test("the switch reads BADSCANDAL · Content · Accounts (Label hidden 8 Dec); the bar has each half's areas", () => {
  const html = read("hq.html");
  const order = [...html.matchAll(/<button type="button" role="tab" data-ws="([a-z]+)"[^>]*>([^<]+)</g)].map((m) => m[1] + ":" + m[2]);
  assert.deepEqual(order, ["badscandal:BADSCANDAL", "farm:Content", "accounts:Accounts"]);
  assert.match(html, /data-farea="pages">[\s\S]*?<span>Groups<\/span>/);
  assert.match(html, /data-farea="phones">[\s\S]*?<span>Phones<\/span>/);
  /* the CSS shows Content's three under Content and Accounts' two under Accounts */
  assert.match(html, /body\.ws-farm:not\(\.ws-accounts\) #farmNav \[data-farea="pages"\]/);
  assert.match(html, /body\.ws-accounts #farmNav \[data-farea="review"\]/);
});

test("Content and Accounts are the one Farm workspace; the choice is remembered; an old saved farm opens Content", () => {
  const a = workspaces("accounts");
  assert.equal(a.W.current(), "farm");
  assert.equal(a.W.mode(), "accounts");
  assert.ok(a.body.classList.contains("ws-farm") && a.body.classList.contains("ws-accounts"));
  assert.equal(a.btns[2]._a["aria-selected"], "true");
  assert.equal(a.btns[1]._a["aria-selected"], "false");
  a.W.select("farm");
  assert.equal(a.W.current(), "farm");
  assert.equal(a.W.mode(), "content");
  assert.ok(!a.body.classList.contains("ws-accounts"));
  assert.equal(a.ls.getItem("bs_hq_ws"), "farm");
  const f = workspaces("farm");
  assert.equal(f.W.mode(), "content");
  assert.equal(f.btns[1]._a["aria-selected"], "true");
  /* 8 Dec 2026: Label hidden, kept for review: a saved "label" opens BADSCANDAL and the saved choice is put right */
  const l = workspaces("label");
  assert.equal(l.W.current(), "badscandal");
  assert.ok(!l.body.classList.contains("ws-accounts"));
  assert.equal(l.ls.getItem("bs_hq_ws"), "badscandal");
  l.W.select("label");
  assert.equal(l.W.current(), "badscandal", "Label can't be picked while hidden");
});

/* js/hq-edits.js with a stub workspace whose half can be switched */
function edits(mode, saved = {}) {
  const ls = store(saved);
  const ws = { m: mode, selected: [] };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { HQ: null, localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQWorkspace: { current: () => "farm", mode: () => ws.m, select: (n) => { ws.selected.push(n); ws.m = n === "accounts" ? "accounts" : "content"; } } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" }, IntersectionObserver: undefined,
    fetch: () => new Promise(() => {}) /* nothing answers: only the area and the tab are checked */ };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-edits.js"), ctx);
  return { H: win.HQEdits, ws, ls };
}

test("each half opens its own area and remembers it; an area of the other half switches the tab", () => {
  const c = edits("content", { bs_hq_editstab: "make" });
  c.H.fitMode();
  assert.equal(c.H.state().sub, "make", "Content keeps its own area");
  const a = edits("accounts", { bs_hq_editstab: "make" });
  a.H.fitMode();
  assert.equal(a.H.state().sub, "pages", "Accounts opens the groups first");
  const b = edits("accounts", { bs_hq_editstab: "review", bs_hq_accarea: "phones" });
  b.H.fitMode();
  assert.equal(b.H.state().sub, "phones", "Accounts' own remembered area");
  /* from Content, a link to the groups switches to Accounts */
  const d = edits("content");
  d.H.setArea("pages");
  assert.deepEqual([...d.ws.selected], ["accounts"]);
  assert.equal(d.H.state().sub, "pages");
  assert.equal(d.ls.getItem("bs_hq_accarea"), "pages");
  d.H.setArea("review");
  assert.deepEqual([...d.ws.selected], ["accounts", "farm"]);
  assert.equal(d.ls.getItem("bs_hq_editstab"), "review");
  assert.ok(d.H.isAccArea("phones") && !d.H.isAccArea("make"));
});

test("Phones: the iPhone farm card and the Mac mini box (moved out of Make)", () => {
  const { H } = edits("accounts");
  const html = H.phonesHtml();
  assert.match(html, /iPhone farm/);
  assert.match(html, /Coming soon\. The first phone, an iPhone 12, is being set up/);
  assert.match(html, /id="fmMc"[\s\S]*Mac mini/);
  assert.match(html, /details class="fold fmmcfold" open/, "open by default");
  H.state().sub = "make";
  assert.doesNotMatch(H.makeHtml({ songs: [], jobs: [] }), /fmMc/);
  assert.doesNotMatch(read("js/hq-edits.js").split("function phonesHtml")[0], /id="fmMc"/, "the box is drawn only in Phones");
});

test("who runs each app: TikTok and Instagram the iPhone farm, YouTube Laura", () => {
  const { H } = edits("accounts");
  assert.match(H.chipHtml("tiktok", "made_up_page", null, false, null, true), /TikTok @made_up_page <small class="fmrun">· iPhone farm<\/small>/);
  assert.match(H.chipHtml("instagram", "made_up_page", null, false, null, true), /Instagram @made_up_page <small class="fmrun">· iPhone farm<\/small>/);
  assert.doesNotMatch(H.chipHtml("tiktok", "made_up_page", null, false, null), /fmrun/, "a recorded account has no runner");
  assert.match(H.ytChip({ youtube: "made_up_channel" }), /YouTube @made_up_channel <small class="fmrun">· Laura<\/small>/);
});
