// 19 Dec 2026: The wordmark opens Ads and only the active workspace buttons supply navigation.
/* 28 Nov 2026, HQ motion, the look-and-feel half (js/hq-motion.js + the MOTION A block in hq.html).
   Luke: "lets remove the CRT wordmark it looks cheap ... it just needs to look modern and cool".
   What is pinned here:
   1. The header is a plain text wordmark; no CRT canvas, no js/crt.js on HQ (the public site keeps it).
   2. The contract the numbers half (js/hq-numbers.js) builds on: window.HQMotion = { enter, done, busy },
      class m-enter on the shown view for 1000ms, and the document event hq:view with { tab, view }.
   3. A redraw never replays an entrance: every entrance rule sits under .view.m-enter, nothing fills
      forwards, and only transform / opacity / clip-path / stroke-dashoffset move.
   4. The nav pill slides (one .nav-ind), the More sheet opens with a spring, buttons shrink when pressed
      and fields never do.
   5. Loading: the sweep on .ph, the 2px line at the top while a refresh runs.
   6. An answered card shows its check and folds away BEFORE the redraw, and only when the answer was saved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html");
const CSS = PAGE.slice(PAGE.indexOf("<style>") + 7, PAGE.indexOf("</style>"));
const MOTION = read("js/hq-motion.js");
const SHELL = read("js/hq-shell.js");
const HQ = read("js/hq.js");
const STAFF = read("js/hq-staff.js");
const PHONE = read("js/hq-phone.js");

/* ---------- reading the MOTION A block ---------- */
const A_START = "/* ==== MOTION A", A_END = "/* ==== end MOTION A ==== */";
const blockA = () => {
  const a = CSS.indexOf(A_START), b = CSS.indexOf(A_END);
  assert.ok(a >= 0 && b > a, "the MOTION A markers are in hq.html");
  return CSS.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, "");
};
const KEYFRAMES = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;
const keyframesA = () => Object.fromEntries([...blockA().matchAll(KEYFRAMES)].map((m) => [m[1], m[2]]));
/* every plain rule in the block (media queries opened up, keyframes left out) -> [{ sel, body }] */
const rulesA = () => (blockA().replace(KEYFRAMES, "").match(/[^{}]+\{[^{}]*\}/g) || []).map((r) => {
  const i = r.indexOf("{");
  return { sel: r.slice(0, i).trim(), body: r.slice(i + 1, -1).trim() };
});
const ruleFor = (re) => rulesA().filter((r) => re.test(r.sel));
const bodyOf = (re) => ruleFor(re).map((r) => r.body).join(";");

/* the source of `function name() { ... }` in a script, by brace matching */
function fnSource(src, name) {
  const start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " is in the script");
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error("unbalanced " + name);
}

/* ---------- a small page for js/hq-motion.js to run in ---------- */
class El {
  constructor(tag, o = {}) {
    this.tagName = tag.toUpperCase();
    this.id = o.id || "";
    this.hidden = !!o.hidden;
    this.children = [];
    this.parentNode = null;
    this.rect = { top: o.top || 0, height: o.height == null ? 60 : o.height };
    this.offsetLeft = o.left || 0; this.offsetTop = o.y || 0; this.offsetWidth = o.width || 0; this.offsetHeight = o.h || 0;
    this.attrs = Object.assign({}, o.attrs);
    this.html = [];
    this.vars = {};
    const cls = new Set(String(o.cls || "").split(/\s+/).filter(Boolean)), self = this;
    this.cls = cls;
    this.classList = {
      add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)),
      contains: (c) => cls.has(c), toggle: (c, on) => { if (on === undefined ? !cls.has(c) : on) cls.add(c); else cls.delete(c); }
    };
    this.style = { setProperty: (k, v) => { self.vars[k] = String(v); }, removeProperty: (k) => { delete self.vars[k]; } };
  }
  get className() { return [...this.cls].join(" "); }
  get firstElementChild() { return this.children[0] || null; }
  get nextElementSibling() { const p = this.parentNode; return p ? p.children[p.children.indexOf(this) + 1] || null : null; }
  add(...kids) { kids.forEach((k) => { k.parentNode = this; this.children.push(k); }); return this; }
  /* a page whose shell is hidden lays nothing out: no boxes at all */
  getClientRects() { return page.shellHidden || this.hidden ? [] : [1]; }
  getBoundingClientRect() { const off = page.shellHidden || this.hidden; return { top: this.rect.top, height: off ? 0 : this.rect.height, left: 0, width: off ? 0 : 320 }; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  insertAdjacentHTML(where, html) { this.html.push(where + ":" + html); }
  addEventListener() {}
  removeEventListener() {}
  all() { return this.children.reduce((a, c) => a.concat(c, c.all()), []); }
  /* just what the script asks for: ".a", ".a.b", '[attr="v"]' */
  querySelector(sel) {
    const attr = /^\[([\w-]+)="([^"]*)"\]$/.exec(sel);
    const want = sel.split(".").filter(Boolean);
    return this.all().find((e) => (attr ? e.attrs[attr[1]] === attr[2] : want.every((c) => e.cls.has(c)))) || null;
  }
}
let page = null;
function makePage(o = {}) {
  let now = 0, seq = 0; const timers = new Map();
  const listeners = {}, winListeners = {}, events = [];
  const body = new El("body"), root = new El("html");
  const views = [];
  const ids = {};
  const doc = {
    body, documentElement: root,
    getElementById: (id) => ids[id] || null,
    querySelector: (sel) => (sel === ".view:not([hidden])" ? views.find((v) => !v.hidden) || null : null),
    addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
    dispatchEvent: (ev) => { events.push(ev); (listeners[ev.type] || []).forEach((f) => f(ev)); return true; }
  };
  const observers = [];
  class IO {
    constructor(cb, opts) { this.cb = cb; this.opts = opts; this.seen = []; this.off = false; observers.push(this); }
    observe(el) { this.seen.push(el); }
    unobserve(el) { this.seen = this.seen.filter((e) => e !== el); }
    disconnect() { this.off = true; this.seen = []; }
    hit(el) { this.cb([{ target: el, isIntersecting: true }], this); }
  }
  const sandbox = {
    document: doc, location: { hash: o.hash || "" }, innerHeight: 800,
    setTimeout: (f, ms) => { const id = ++seq; timers.set(id, { at: now + (ms || 0), f }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = (init && init.detail) || null; } },
    addEventListener: (t, f) => { (winListeners[t] = winListeners[t] || []).push(f); },
    getComputedStyle: () => ({ borderRadius: "24px", getPropertyValue: () => "" }),
    console
  };
  if (o.io !== false) sandbox.IntersectionObserver = IO;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  page = {
    sandbox, doc, body, views, ids, events, observers, shellHidden: !!o.shellHidden,
    view(id, kids = []) { const v = new El("section", { id, cls: "card view", height: 2000 }); v.add(...kids); views.push(v); ids[id] = v; return v; },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        now = due[1].at; timers.delete(due[0]); due[1].f();
      }
      now = end;
    },
    fire(type, detail) { doc.dispatchEvent({ type, detail: detail || null }); },
    win(type) { (winListeners[type] || []).forEach((f) => f({ type })); },
    load() { vm.runInContext(MOTION, sandbox, { filename: "js/hq-motion.js" }); return sandbox.HQMotion; },
    seen(type) { return events.filter((e) => e.type === type); }
  };
  return page;
}
const card = (top, o = {}) => new El(o.tag || "article", Object.assign({ cls: "tile", top, height: 100 }, o));
const flush = () => new Promise((r) => setImmediate(r));

/* ================= A1: the wordmark, the contract, a view coming in ================= */

test("the header is a text wordmark: BADSCANDAL in caps and the HQ tag, no CRT canvas, no crt.js", () => {
  const hdr = PAGE.slice(PAGE.indexOf('<header class="hdr">'), PAGE.indexOf("</header>"));
  assert.ok(hdr.length > 50, "the header is in hq.html");
  assert.doesNotMatch(hdr, /crt|<canvas/i, "no CRT wordmark in the header");
  assert.match(hdr, /<a class="mark" href="#ads" aria-label="BADSCANDAL Ads">\s*<span class="wm" data-t="BADSCANDAL">BADSCANDAL<\/span><span class="hq-tag">HQ<\/span>\s*<\/a>/);
  assert.doesNotMatch(PAGE, /<script[^>]*crt\.js/, "hq.html does not load js/crt.js");
  assert.doesNotMatch(read("hq-sw.js"), /crt\.js\?v=/, "the service worker does not keep a copy of it");
  assert.doesNotMatch(CSS, /\.crt-hq|crt-fallback/, "the CRT wordmark's rules are gone from HQ");
  assert.doesNotMatch(PAGE, /family=Archivo/, "the font that only the CRT wordmark used is no longer asked for");
  /* the public site still draws its wordmark with it */
  assert.ok(existsSync(new URL("../js/crt.js", import.meta.url)), "js/crt.js stays in the repo");
});

test("the wordmark is Figtree 800, tight, 18px on the phone and 20px on a wide screen, with one short sheen", () => {
  const wm = bodyOf(/^\.wm$/);
  assert.match(wm, /font:800 18px\/[\d.]+(px)? var\(--sans\)/);
  assert.match(wm, /letter-spacing:-\.02em/);
  assert.match(wm, /color:var\(--paper\)/);
  assert.match(blockA(), /@media\(min-width:900px\)\{[^}]*\.wm\{font-size:20px\}/);
  /* the sheen: once, 1.2s at most with its delay, and it leaves nothing behind */
  const sheen = bodyOf(/^\.wm::after$/);
  const m = /animation:m-sheen ([\d.]+)s ([\d.]+)s [^;]*backwards/.exec(sheen);
  assert.ok(m, "the sheen is one animation with a delay, filling backwards: " + sheen);
  assert.ok(Number(m[1]) <= 1.2, "the sheen itself is 1.2s at most");
  assert.doesNotMatch(sheen, /infinite/);
  assert.match(sheen, /content:attr\(data-t\)/, "the sheen is a second copy of the word, never a different word");
  /* the HQ tag is never hidden now that the wordmark has its own row on a phone */
  assert.doesNotMatch(CSS, /\.hq-tag\{display:none\}/);
});

test("the contract: window.HQMotion = { enter, done, busy }", () => {
  const p = makePage();
  const M = p.load();
  for (const k of ["enter", "done", "busy"]) assert.equal(typeof M[k], "function", "HQMotion." + k);
  /* nothing to do is never an error */
  M.enter(null); M.enter(undefined); M.busy(false);
});

test("enter(view): m-enter for 1000ms, and hq:view with { tab, view } right after the class is on", () => {
  const p = makePage();
  const view = p.view("songs", [card(100), card(220)]);
  const M = p.load();
  let onAtEvent = null;
  p.doc.addEventListener("hq:view", (ev) => { onAtEvent = ev.detail.view.classList.contains("m-enter"); });
  M.enter(view);
  assert.ok(view.classList.contains("m-enter"));
  const evs = p.seen("hq:view");
  assert.equal(evs.length, 1);
  assert.equal(evs[0].detail.tab, "songs");
  assert.equal(evs[0].detail.view, view);
  assert.equal(onAtEvent, true, "the class is already on when hq:view is heard");
  p.advance(999);
  assert.ok(view.classList.contains("m-enter"), "still on at 999ms");
  p.advance(1);
  assert.ok(!view.classList.contains("m-enter"), "off at 1000ms");
});

test("going to another view takes m-enter off the one before", () => {
  const p = makePage();
  const a = p.view("today", [card(100)]), b = p.view("songs", [card(100)]);
  const M = p.load();
  M.enter(a);
  p.advance(200);
  a.hidden = true;
  M.enter(b);
  assert.ok(!a.classList.contains("m-enter"));
  assert.ok(b.classList.contains("m-enter"));
  assert.equal(a.children[0].classList.contains("m-i"), false, "and its cards are no longer marked");
  p.advance(999);
  assert.ok(b.classList.contains("m-enter"), "the old view's timer does not cut the new one short");
  p.advance(1);
  assert.ok(!b.classList.contains("m-enter"));
});

test("the first 8 cards on the first screen rise one after another; nothing waits behind the 8th", () => {
  const p = makePage();
  const cards = [];
  for (let i = 0; i < 11; i++) cards.push(card(40 + i * 50));
  const view = p.view("team", cards);
  const M = p.load();
  M.enter(view);
  assert.deepEqual(cards.map((c) => c.vars["--i"]), ["0", "1", "2", "3", "4", "5", "6", "7", "7", "7", "7"]);
  assert.ok(cards.every((c) => c.classList.contains("m-i")));
  /* 40ms apart in the CSS: the last one starts 280ms in */
  const rise = bodyOf(/^\.view\.m-enter \.m-i$/);
  assert.match(rise, /animation-delay:calc\(var\(--i,0\)\*40ms\)/);
  /* when m-enter goes, so do the marks: a later redraw or a tab coming back finds nothing to replay */
  p.advance(1000);
  assert.ok(cards.every((c) => !c.classList.contains("m-i") && !("--i" in c.vars)));
});

test("a wrapper of cards is opened up (its cards rise, not the wrapper); hidden and empty things take no place", () => {
  const p = makePage();
  const head = new El("div", { cls: "vhead", top: 0, height: 40 }).add(new El("h1"), new El("p"));
  const c1 = card(60), c2 = card(180), c3 = card(300);
  const wrap = new El("div", { id: "phoneHome", top: 60, height: 900 }).add(new El("header", { cls: "pulse", top: 50, height: 30 }), c1, c2, c3);
  const off = card(400, { hidden: true });
  const empty = new El("div", { top: 420, height: 0 });
  const list = new El("ul", { top: 430, height: 80 }).add(new El("li"), new El("li"), new El("li"), new El("li"), new El("li"));
  const view = p.view("today", [head, wrap, off, empty, list]);
  const M = p.load();
  M.enter(view);
  assert.equal(head.vars["--i"], "0", "the title block is one block");
  assert.equal(wrap.classList.contains("m-i"), false, "the wrapper itself does not move");
  assert.deepEqual([wrap.children[0], c1, c2, c3].map((c) => c.vars["--i"]), ["1", "2", "3", "4"]);
  assert.equal(off.classList.contains("m-i"), false);
  assert.equal(empty.classList.contains("m-i"), false);
  assert.equal(list.vars["--i"], "5", "a list is one block, however long");
  assert.ok(list.children.every((li) => !li.classList.contains("m-i")));
});

test("cards below the first screen rise once when they scroll into view, and the class comes off again", () => {
  const p = makePage();
  const top = card(100), low1 = card(1200), low2 = card(1500);
  const view = p.view("songs", [top, low1, low2]);
  const M = p.load();
  M.enter(view);
  assert.equal(low1.classList.contains("m-i"), false, "below the fold: not part of the first rise");
  assert.equal(p.observers.length, 1);
  const io = p.observers[0];
  assert.deepEqual(io.seen, [low1, low2]);
  /* not in view yet: nothing */
  io.cb([{ target: low1, isIntersecting: false }], io);
  assert.equal(low1.classList.contains("m-rise"), false);
  io.hit(low1);
  assert.ok(low1.classList.contains("m-rise"));
  assert.deepEqual(io.seen, [low2], "it is not watched any more: once per card");
  p.advance(700);
  assert.equal(low1.classList.contains("m-rise"), false, "the class comes off, so showing the tab again replays nothing");
  /* the next view starts its own watch and drops this one */
  const other = p.view("team", [card(100), card(1300)]);
  view.hidden = true;
  M.enter(other);
  assert.ok(io.off, "the old watch is dropped");
});

test("no IntersectionObserver: nothing is hidden and nothing throws", () => {
  const p = makePage({ io: false });
  const top = card(100), low = card(1400);
  const view = p.view("songs", [top, low]);
  const M = p.load();
  M.enter(view);
  assert.ok(top.classList.contains("m-i"));
  assert.equal(low.classList.contains("m-i"), false);
  assert.equal(low.classList.contains("m-rise"), false);
  /* and the reveal rule only ever ADDS an animation: there is no rule that hides a card waiting for it */
  assert.equal(ruleFor(/m-rise/).length, 1);
  assert.doesNotMatch(bodyOf(/m-rise/), /opacity:0|visibility/);
});

test("a redraw never replays the rise: entering the SAME visible view again marks nothing", () => {
  const p = makePage();
  const c1 = card(100), c2 = card(220);
  const view = p.view("today", [c1, c2]);
  const M = p.load();
  M.enter(view);
  p.advance(1000);
  /* the data lands and the page redraws: new elements where the old ones were */
  const n1 = card(100), n2 = card(220);
  view.children = []; view.add(n1, n2);
  M.enter(view);
  assert.ok(view.classList.contains("m-enter"), "m-enter is on again (the numbers half listens for it)");
  assert.equal(n1.classList.contains("m-i"), false);
  assert.equal(n2.classList.contains("m-i"), false);
  const evs = p.seen("hq:view");
  assert.equal(evs.length, 2);
  assert.equal(evs[1].detail.again, true);
  assert.equal(evs[0].detail.again, false);
});

test("a view entered while the shell was hidden still rises when the shell shows", () => {
  const p = makePage({ shellHidden: true });
  const c1 = card(100);
  const view = p.view("today", [c1]);
  const M = p.load();
  M.enter(view); /* hq-shell's first show(): the login check has not answered yet */
  assert.ok(view.classList.contains("m-enter"));
  assert.equal(c1.classList.contains("m-i"), false, "nothing is laid out: nothing to queue");
  p.advance(1500);
  p.shellHidden = false;
  M.enter(view); /* js/hq.js showShell() */
  assert.ok(c1.classList.contains("m-i"), "now it rises");
  assert.equal(p.seen("hq:view")[1].detail.again, false);
});

test("the first hq:refreshed enters the view on screen, once", () => {
  const p = makePage();
  const hiddenView = p.view("today", [card(100)]); hiddenView.hidden = true;
  const view = p.view("growth", [card(100)]);
  p.load();
  p.fire("hq:refreshed", { loggedIn: true });
  assert.ok(view.classList.contains("m-enter"));
  assert.equal(p.seen("hq:view").length, 1);
  assert.equal(p.seen("hq:view")[0].detail.tab, "growth");
  p.advance(1000);
  p.fire("hq:refreshed", { loggedIn: true }); /* the 5-minute refresh */
  assert.equal(p.seen("hq:view").length, 1, "later refreshes are redraws: no entrance");
  assert.ok(!view.classList.contains("m-enter"));
});

test("the first hq:refreshed does not replay the entrance of a view that opened already drawn (kept copy)", () => {
  const p = makePage();
  const view = p.view("growth", [card(100)]);
  const M = p.load();
  M.enter(view); /* shown with this device's kept numbers: no placeholders */
  assert.equal(p.seen("hq:view").length, 1);
  p.advance(300);
  p.fire("hq:refreshed", { loggedIn: true });
  assert.equal(p.seen("hq:view").length, 1, "the fresh numbers are a redraw: charts don't draw in twice");
});

test("the first hq:refreshed does enter a view that opened on placeholders", () => {
  const p = makePage();
  const ph = card(100); ph.cls.add("ph");
  const view = p.view("growth", [ph]);
  const M = p.load();
  M.enter(view);
  p.advance(1500);
  p.fire("hq:refreshed", { loggedIn: true });
  assert.equal(p.seen("hq:view").length, 2);
  assert.ok(view.classList.contains("m-enter"));
});

/* 30 Nov 2026 (speed): js/hq.js draws each answer the moment it lands and says "hq:landed"; the refresh ends
   (hq:refreshed) only when the slowest one is back. The view enters again at the FIRST answer drawn, so nothing
   is played a second time seconds later, when the last one lands. */
test("the first hq:landed enters a view that opened on placeholders, once; the end of the refresh replays nothing", () => {
  const p = makePage();
  const ph = card(100); ph.cls.add("ph");
  const view = p.view("today", [ph]);
  const M = p.load();
  M.enter(view); /* the shell is shown as the first answer lands */
  p.fire("hq:landed");
  assert.equal(p.seen("hq:view").length, 2, "the first numbers: the charts draw, the numbers roll");
  assert.equal(p.seen("hq:view")[1].detail.again, true, "the cards do not rise a second time");
  p.advance(1500);
  p.fire("hq:landed"); p.fire("hq:landed"); /* the other answers */
  p.fire("hq:refreshed", { loggedIn: true }); /* the last one is in */
  assert.equal(p.seen("hq:view").length, 2, "redraws: no entrance");
  assert.ok(!view.classList.contains("m-enter"));
});

test("hq:landed does not replay the entrance of a view that opened drawn from the kept copies", () => {
  const p = makePage();
  const view = p.view("today", [card(100)]);
  const M = p.load();
  M.enter(view);
  p.advance(300);
  p.fire("hq:landed"); p.fire("hq:refreshed", { loggedIn: true });
  assert.equal(p.seen("hq:view").length, 1);
});

test("hq:landed while the shell is still hidden (the kept copies being drawn) does not use up the first entrance", () => {
  const p = makePage({ shellHidden: true });
  const ph = card(100); ph.cls.add("ph");
  const view = p.view("today", [ph]);
  p.load();
  p.fire("hq:landed");
  assert.equal(p.seen("hq:view").length, 0);
  p.shellHidden = false;
  p.fire("hq:landed");
  assert.equal(p.seen("hq:view").length, 1);
  assert.ok(view.classList.contains("m-enter"));
});

test("a refresh that ends on the login form does not use up the first entrance", () => {
  const p = makePage({ shellHidden: true });
  const view = p.view("today", [card(100)]);
  p.load();
  p.fire("hq:refreshed", { loggedIn: false });
  assert.equal(p.seen("hq:view").length, 0);
  p.shellHidden = false;
  p.fire("hq:refreshed", { loggedIn: true });
  assert.equal(p.seen("hq:view").length, 1);
  assert.ok(view.classList.contains("m-enter"));
});

test("a deep link (#songs/touchme) still lands on its card: the cards fade but do not move, and nothing is watched", () => {
  const p = makePage({ hash: "#songs/touchme" });
  const top = card(100), low = card(1400);
  const view = p.view("songs", [top, low]);
  const M = p.load();
  M.enter(view);
  assert.ok(view.classList.contains("m-enter") && view.classList.contains("m-flat"));
  assert.equal(p.observers.length, 0, "no scroll reveal: a card that moves while the page jumps to it lands in the wrong place");
  p.advance(1000);
  assert.ok(!view.classList.contains("m-flat"));
  /* the flat entrance is opacity only */
  assert.match(bodyOf(/^\.view\.m-enter\.m-flat \.m-i$/), /animation-name:m-fade/);
  assert.doesNotMatch(keyframesA()["m-fade"], /transform/);
  /* a plain tab is not flat */
  const q = makePage({ hash: "#songs" });
  const v2 = q.view("songs", [card(100)]);
  q.load().enter(v2);
  assert.ok(!v2.classList.contains("m-flat"));
});

test("HQShell.show() enters the view it shows; showing the shell enters the view on screen", () => {
  const show = fnSource(SHELL, "show");
  assert.match(show, /HQMotion/);
  assert.match(show, /\.enter\(\$\(tab\)\)/);
  assert.ok(show.indexOf(".enter(") > show.indexOf("focusSub("), "after the jump to a deep link, so the jump is measured with nothing moving");
  const shell = fnSource(HQ, "showShell");
  assert.match(shell, /HQMotion/);
  assert.match(shell, /\.enter\(document\.querySelector\("\.view:not\(\[hidden\]\)"\)\)/);
});

test("every entrance is under .view.m-enter, nothing fills forwards, and only cheap properties move", () => {
  const frames = keyframesA();
  assert.ok(Object.keys(frames).length >= 6, "the block has its keyframes: " + Object.keys(frames).join(", "));
  /* the two view entrances: the rise and the fade */
  assert.match(frames["m-in"], /from\{opacity:0;transform:translateY\(10px\)\}/);
  for (const r of rulesA()) {
    if (!/animation(-name)?:[^;]*\bm-(in|fade)\b/.test(r.body)) continue;
    for (const sel of r.sel.split(",").map((s) => s.trim())) {
      /* the scroll reveal is the one entrance that outlives m-enter: js/hq-motion.js takes its class off again (tested above) */
      if (sel === ".view .m-rise") continue;
      assert.match(sel, /^\.view\.m-enter[ .]/, "an entrance outside .view.m-enter would replay on every redraw: " + sel);
    }
  }
  assert.doesNotMatch(blockA(), /forwards/, "fill backwards: nothing is left on an element after its animation");
  for (const [name, body] of Object.entries(frames)) {
    const props = [...body.matchAll(/([\w-]+):/g)].map((m) => m[1]);
    for (const prop of props) assert.ok(["transform", "opacity", "clip-path", "stroke-dashoffset"].includes(prop), "@keyframes " + name + " moves " + prop);
  }
  /* the easings the plan fixes */
  assert.match(blockA(), /--m-out:cubic-bezier\(\.22,1,\.36,1\)/);
  assert.match(blockA(), /--m-pop:cubic-bezier\(\.34,1\.56,\.64,1\)/);
  assert.match(bodyOf(/^\.view\.m-enter \.m-i$/), /animation:m-in \.\d+s var\(--m-out\) backwards/);
  /* the view itself never moves (a transform on it would move every deep link's target) */
  for (const r of rulesA()) for (const sel of r.sel.split(",")) assert.doesNotMatch(sel.trim(), /^\.view(\.m-enter)?(\.m-flat)?$/, "no rule animates the view itself");
});

test("the 16px field rule is still the last rule, after both motion blocks", () => {
  const end = CSS.indexOf(A_END), last = CSS.indexOf("@media (max-width:899px){input,select,textarea{font-size:16px !important}}");
  assert.ok(end > 0 && last > end);
  assert.ok(CSS.indexOf("/* ==== MOTION B") > end, "MOTION B follows MOTION A");
});

/* ================= A2: the nav pill, the More sheet, press feedback ================= */

function navPage(o = {}) {
  const p = makePage(o);
  const nav = new El("nav", { id: "nav", cls: "nav" });
  /* 29 Nov 2026 (Luke: "merge it and the upcoming section"): five tabs, all on the phone's bar; the More button is
     gone, so Pages has a box of its own there like every other tab */
  const today = new El("a", { cls: "t", left: 6, y: 6, width: 72, h: 56, attrs: { "data-tab": "today", "aria-current": "page" } });
  const songs = new El("a", { cls: "t", left: 78, y: 6, width: 72, h: 56, attrs: { "data-tab": "songs" } });
  const pages = new El("a", { cls: "t", left: 150, y: 6, width: 72, h: 56, attrs: { "data-tab": "pages" } });
  const ind = new El("i", { cls: "nav-ind" });
  nav.add(today, songs, pages, ind);
  p.ids.nav = nav;
  return Object.assign(p, { nav, today, songs, pages, ind });
}
const setCurrent = (p, el) => { [p.today, p.songs, p.pages].forEach((a) => a.removeAttribute("aria-current")); el.setAttribute("aria-current", "page"); };

test("One shared navigation bar uses the current button without the retired sliding pill", () => {
  const nav = PAGE.slice(PAGE.indexOf('<nav class="nav fmnav" id="farmNav"'),PAGE.indexOf("</nav>"));
  assert.equal((PAGE.match(/<nav /g)||[]).length,1);
  assert.equal((nav.match(/data-farea=/g)||[]).length,4);   /* 28 Dec 2026: Content's three are deleted */
  assert.match(nav,/data-hqads aria-current="page"/);
  assert.doesNotMatch(PAGE,/class="nav-ind"/);
  // Guard any dormant styling during the transition as well.
  const ind = bodyOf(/^\.nav-ind$/);
  assert.match(ind, /position:absolute/);
  assert.match(ind, /pointer-events:none/);
  assert.match(ind, /z-index:-1/);
  assert.match(ind, /transition:transform [^;]*/);
  assert.match(ind, /background:var\(--accent-soft\)/);
  /* the old per-item pill steps aside only once the sliding one is placed; the text colour stays with aria-current */
  const off = bodyOf(/^\.nav\.has-ind \[aria-current="page"\]$|^\.nav\.has-ind \[aria-current="page"\],\.nav\.has-ind \.on$/);
  assert.match(off, /background:none/);
  assert.doesNotMatch(off, /color:/);
  assert.match(CSS, /\.nav \[aria-current="page"\],\.nav \.on\{color:var\(--accent\)\}/, "aria-current still colours the text");
});

test("the pill goes to the current item on hq:view and on resize: translateX + width", () => {
  const p = navPage();
  p.load();
  p.fire("hq:view", { tab: "today" });
  assert.match(p.ind.style.transform, /translateX\(6px\)/);
  assert.equal(p.ind.style.width, "72px");
  assert.equal(p.ind.style.height, "56px");
  assert.equal(p.ind.style.opacity, "1");
  assert.ok(p.nav.classList.contains("has-ind"));
  setCurrent(p, p.songs);
  p.fire("hq:view", { tab: "songs" });
  assert.match(p.ind.style.transform, /translateX\(78px\)/); /* 29 Nov 2026: Songs is the second of five on the bar (it was the fourth) */
  /* the phone turns: every item moves */
  p.songs.offsetLeft = 300; p.songs.offsetWidth = 96;
  p.win("resize");
  assert.match(p.ind.style.transform, /translateX\(300px\)/);
  assert.equal(p.ind.style.width, "96px");
});

test("on the rail the pill moves down the list; on the phone every tab has its own place (no More button since 29 Nov 2026)", () => {
  const p = navPage();
  p.load();
  p.songs.offsetLeft = 8; p.songs.offsetTop = 120;
  setCurrent(p, p.songs);
  p.fire("hq:view", { tab: "songs" });
  assert.match(p.ind.style.transform, /translateX\(8px\) translateY\(120px\)/);
  setCurrent(p, p.pages);
  p.fire("hq:view", { tab: "pages" });
  assert.match(p.ind.style.transform, /translateX\(150px\)/, "Pages' own item");
  assert.doesNotMatch(MOTION, /nav-more/, "nothing looks for a More button");
});

test("no current item on screen (another workspace, the shell hidden): the pill hides and the old pill rule is back", () => {
  const p = navPage();
  p.load();
  p.fire("hq:view", { tab: "today" });
  p.today.offsetWidth = 0;
  p.win("resize");
  assert.equal(p.ind.style.opacity, "0");
  assert.ok(!p.nav.classList.contains("has-ind"));
});

/* 29 Nov 2026 (Luke: "merge it and the upcoming section"): five tabs fit the bar, so the More sheet and its spring are
   gone. The two sheets that are left (the release panel, Where the numbers were read) still slide up. */
test("the sheets slide up and the scrim fades in; the More sheet is gone", () => {
  assert.equal(ruleFor(/#moreSheet/).length, 0);
  assert.doesNotMatch(PAGE, /id="moreSheet"/);
  assert.match(keyframesA()["m-sheet"], /from\{transform:translateY\(100%\)\}/);
  assert.match(bodyOf(/^\.scrim:not\(\[hidden\]\)$/), /animation:m-scrim [\d.]+s [^;]*backwards/);
  /* phones only: on a wide screen the detail panel is centred with a transform of its own */
  const phone = /@media\(max-width:899px\)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;
  const inPhone = [...blockA().matchAll(phone)].map((m) => m[1]).join("");
  assert.match(inPhone, /\.moresheet:not\(\[hidden\]\)\{animation:m-sheet [\d.]+s var\(--m-out\) backwards\}/);
});

test("buttons, chips and tabs shrink a little when pressed and spring back; fields never do", () => {
  const press = rulesA().filter((r) => /:active/.test(r.sel) && /transform:scale\(\.97\)/.test(r.body));
  assert.equal(press.length, 1, "one press rule");
  const sels = press[0].sel.split(",").map((s) => s.trim());
  for (const want of ["button:not(:disabled):active", ".chip:active", ".rc-chip:active", ".linkbtn:active", ".iconbtn:active", "[data-tab]:active"]) {
    assert.ok(sels.includes(want), want + " is pressed");
  }
  for (const sel of sels) assert.doesNotMatch(sel, /\b(input|select|textarea)\b/, "a field never shrinks: " + sel);
  /* the spring back: the rest state carries the springy transition */
  const rest = rulesA().filter((r) => /(^|,)button(,|$)/.test(r.sel) && /transition:transform [\d.]+s var\(--m-pop\)/.test(r.body));
  assert.equal(rest.length, 1);
  for (const sel of rest[0].sel.split(",")) assert.doesNotMatch(sel, /\b(input|select|textarea)\b/);
  /* the nav and the cards keep the transitions they already had */
  assert.match(bodyOf(/^\.nav a,\.nav button$/), /transition:background \.2s,color \.2s,transform/);
  /* iPhone Safari only shows :active once something listens for a touch */
  assert.match(MOTION, /addEventListener\("touchstart"/);
});

/* ================= A3: loading ================= */

test("busy(true) puts hq-busy on the body; busy(false) lets the line finish, then takes it off within 400ms", () => {
  const p = makePage();
  const M = p.load();
  M.busy(true);
  assert.ok(p.body.classList.contains("hq-busy"));
  p.advance(5000);
  assert.ok(p.body.classList.contains("hq-busy"), "it stays for as long as the refresh runs");
  M.busy(false);
  assert.ok(p.body.classList.contains("hq-busy") && p.body.classList.contains("hq-busy-end"), "the line runs to the end first");
  M.busy(false); /* the button and js/hq.js both say it: once is enough */
  p.advance(400);
  assert.ok(!p.body.classList.contains("hq-busy") && !p.body.classList.contains("hq-busy-end"));
  /* a new refresh while the old line is finishing starts a clean line and is not cut off by the old timer */
  M.busy(true); M.busy(false);
  p.advance(100);
  M.busy(true);
  assert.ok(p.body.classList.contains("hq-busy") && !p.body.classList.contains("hq-busy-end"));
  p.advance(2000);
  assert.ok(p.body.classList.contains("hq-busy"));
});

test("the progress line: 2px, fixed at the very top above the header, never read out, never in the way of a tap", () => {
  assert.equal((PAGE.match(/id="topProgress"/g) || []).length, 1);
  assert.match(PAGE, /<div id="topProgress" aria-hidden="true"><\/div>/);
  const line = bodyOf(/^#topProgress$/);
  assert.match(line, /position:fixed/);
  assert.match(line, /top:0/);
  assert.match(line, /height:2px/);
  assert.match(line, /pointer-events:none/);
  const z = Number((/z-index:(\d+)/.exec(line) || [])[1]);
  assert.ok(z > 61, "above the header (30), the sheets (40) and the search box (61): " + z);
  assert.match(line, /transform:scaleX\(0\)/, "it grows with a transform, not with its width");
  assert.match(bodyOf(/^body\.hq-busy #topProgress$/), /transform:scaleX\(\.\d+\)/);
  assert.match(bodyOf(/^body\.hq-busy\.hq-busy-end #topProgress$/), /transform:scaleX\(1\)/);
});

test("the placeholders sweep with a transform, and the refresh icon eases through each turn", () => {
  const sweep = bodyOf(/^\.ph::after$/);
  assert.match(sweep, /animation:m-sweep [\d.]+s [^;]*infinite/);
  assert.match(keyframesA()["m-sweep"], /transform:translateX\(100%\)/);
  assert.match(bodyOf(/^\.ph$/), /overflow:hidden/);
  const spin = bodyOf(/^\.iconbtn\.spin svg$/);
  assert.match(spin, /animation:m-spin [\d.]+s cubic-bezier\([^)]+\) infinite/);
  assert.doesNotMatch(spin, /linear/);
});

test("the refresh button and HQ's own refresh both run the line, and always end it", () => {
  const click = SHELL.slice(SHELL.indexOf('$("refresh").addEventListener("click"'));
  assert.match(click, /\.busy\(true\)/);
  assert.match(click, /\.busy\(false\)/);
  /* the icon finishes its turn instead of snapping back */
  assert.match(SHELL, /animationiteration/);
  const refresh = fnSource(HQ, "refresh");
  assert.match(refresh, /\.busy\(true\)/);
  const after = refresh.slice(refresh.indexOf("var after = function"), refresh.indexOf("return Promise.all"));
  assert.match(after, /\.busy\(false\)/, "the line ends in the one place both a good and a failed refresh pass through");
  assert.match(refresh, /\.then\(after, after\)/);
});

/* ================= A4: an answered card ================= */

test("done(card): the check draws, the card folds, and the promise is kept within 700ms", async () => {
  const p = makePage();
  const M = p.load();
  const c = card(100, { cls: "needcard dcard" });
  let kept = false;
  const pr = M.done(c);
  assert.equal(typeof pr.then, "function");
  pr.then(() => { kept = true; });
  assert.ok(c.classList.contains("m-done"), "the check starts at once");
  assert.equal(c.html.length, 1);
  assert.match(c.html[0], /^beforeend:<span class="m-check" aria-hidden="true"><svg /);
  assert.match(c.html[0], /<path pathLength="1" /);
  assert.equal(c.classList.contains("m-collapse"), false, "the fold waits for the check");
  await flush();
  assert.equal(kept, false);
  p.advance(300);
  assert.equal(c.classList.contains("m-collapse"), false);
  p.advance(399);
  await flush();
  assert.ok(c.classList.contains("m-collapse"), "folding before 700ms");
  assert.match(String(c.style.height), /^\d+px$/, "the fold starts from the card's own height");
  p.advance(1);
  await flush();
  assert.equal(kept, true, "kept by 700ms: the redraw is never later than that");
});

test("done() is not kept before the fold has had its time", async () => {
  const p = makePage();
  const M = p.load();
  const c = card(100, { cls: "needcard dcard" });
  let kept = false;
  M.done(c).then(() => { kept = true; });
  p.advance(500);
  await flush();
  assert.equal(kept, false);
  assert.ok(c.classList.contains("m-collapse"));
});

test("done(null) is kept at once: a card that is not there holds nothing up", async () => {
  const p = makePage();
  const M = p.load();
  let kept = 0;
  M.done(null).then(() => { kept++; });
  M.done(undefined).then(() => { kept++; });
  await flush();
  assert.equal(kept, 2, "no timer needed");
});

test("the check is an SVG path that draws itself; the fold is the one place a height moves", () => {
  const path = bodyOf(/^\.m-check path$/);
  assert.match(path, /stroke-dasharray:1/);
  assert.match(path, /animation:m-draw [\d.]+s [\d.]+s [^;]*backwards/);
  assert.match(keyframesA()["m-draw"], /from\{stroke-dashoffset:1\}/);
  assert.match(MOTION, /<path pathLength="1" d="[^"]+"\/>/);
  const fold = ruleFor(/^\.m-collapse$/);
  assert.equal(fold.length, 1);
  assert.match(fold[0].body, /height:0 !important/);
  assert.match(fold[0].body, /transition:height /);
  /* no other rule in the block moves a size or a margin over time */
  for (const r of rulesA()) {
    if (r.sel === ".m-collapse" || r.sel === ".nav-ind") continue; /* the pill takes its item's width */
    const t = /transition:([^;]+)/.exec(r.body);
    if (t) assert.doesNotMatch(t[1], /\b(height|width|margin|padding|top|left|right|bottom)\b/, r.sel + " moves the layout");
  }
  /* a card being answered can't be tapped twice */
  assert.match(bodyOf(/^\.m-done$/), /pointer-events:none/);
});

/* everything from `start` up to the brace that closes the block opened at the first "{" after it */
function blockAfter(src, start) {
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error("unbalanced block");
}

test("Needs you: the check and the fold happen only after the answer was saved, and before the redraw", () => {
  /* the cards on Needs you (js/hq-phone.js): one place sends, one branch is the saved one */
  assert.equal((PHONE.match(/\.done\(card\)/g) || []).length, 1);
  const ok = PHONE.indexOf("if (res && res.s === 200 && res.j && res.j.ok !== false) {");
  assert.ok(ok > 0, "the saved branch is where it was");
  const saved = blockAfter(PHONE, ok);
  assert.match(saved, /HQMotion/);
  assert.match(saved, /\.done\(card\)\.then\(/);
  /* hidden and redrawn only once the fold is over */
  const fin = saved.slice(saved.indexOf("var fin = function"), saved.indexOf(".done(card)"));
  assert.match(fin, /classList\.add\("gone"\)/);
  assert.match(fin, /HQStaff\.reload\(true\)/);
  assert.equal((saved.match(/HQStaff\.reload\(/g) || []).length, 1, "one redraw, inside the step that runs after the fold");
  /* what follows the saved branch is the failed answer: untouched */
  /* 29 Nov 2026 (Home): healthDots is gone; the next function after the handler is the best post card */
  const rest = PHONE.slice(ok + saved.length, PHONE.indexOf("function bestHtml"));
  assert.ok(rest.length > 100);
  assert.doesNotMatch(rest, /HQMotion|\.done\(|m-done|m-collapse/);
  assert.match(rest, /That didn't send\. Nothing changed\./);
  assert.match(rest, /Connection lost\. Check the latest status before retrying\./);
});

test("the decision cards (js/hq-staff.js): the same, and a failed answer leaves the card as it was", () => {
  assert.equal((STAFF.match(/\.done\(card\)/g) || []).length, 1, "one call in the staff desk script");
  const at = STAFF.indexOf('ev.target.closest("[data-decide]")');
  assert.ok(at > 0);
  const handler = STAFF.slice(at, STAFF.indexOf('$("msgRetry")', at));
  const fail = handler.indexOf("if (!r.ok) {"), done = handler.indexOf(".done(card)"), reload = handler.lastIndexOf("reload()");
  assert.ok(fail > 0 && done > fail, "done() comes after the failed branch has returned");
  const failed = blockAfter(handler, fail);
  assert.match(failed, /return;\s*\}$/);
  assert.doesNotMatch(failed, /HQMotion|\.done\(|reload\(\)/, "a failed answer shows no check, folds nothing, redraws nothing");
  assert.match(failed, /That didn't send\./);
  assert.ok(reload > 0 && handler.indexOf("var fin = function") < reload && reload < done, "the redraw is in the step that runs after the fold");
  /* the card is no longer hidden the moment the button is tapped: there would be nothing to show the check on */
  assert.doesNotMatch(handler.slice(0, fail), /classList\.add\("gone"\)/);
});

test("a decision card switches off EVERY answer while one travels, and on again only when it failed", () => {
  const src = readFileSync(new URL("../js/hq-staff.js", import.meta.url), "utf8");
  const at = src.indexOf('closest("[data-decide]")');
  const h = src.slice(at, src.indexOf('$("msgRetry")', at));
  assert.match(h, /querySelectorAll\("\[data-decide\]"\)/, "all the card's answers are found");
  const lockOn = h.indexOf("lock(true)"), send = h.indexOf("answer(m, said");
  assert.ok(lockOn > 0 && lockOn < send, "they are switched off before the answer goes");
  const failed = h.indexOf("if (!r.ok) {");
  const unlock = h.indexOf("lock(false)");
  assert.ok(failed > 0 && unlock > failed && unlock < h.indexOf("hq:decided", failed), "switched on again only in the failed branch");
  assert.equal(h.split("lock(false)").length - 1, 1, "and nowhere else");
});
