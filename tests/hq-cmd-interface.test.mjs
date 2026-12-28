// Exercise the real key handlers and ranking with a local stand-in for the Calendar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "../js/hq-lib.js";

const script = readFileSync(new URL("../js/hq-cmd.js", import.meta.url), "utf8");

function search(suite = true) {
  const nodes = {}, calls = [];
  function el(id) {
    const attrs = {}, handlers = {};
    return nodes[id] ??= {
      id, hidden:id === "cmdBox", getAttribute:key => attrs[key],
      setAttribute(key, value) { attrs[key] = value; }, removeAttribute(key) { delete attrs[key]; },
      focus() { document.activeElement = this; },
      addEventListener(key, fn) { handlers[key] = fn; },
      fire(key, props = {}) { handlers[key]({ target:this, preventDefault() {}, stopPropagation() {}, ...props }); }
    };
  }
  const document = Object.assign(el("document"), {
    getElementById:el, activeElement:el("opener"),
    querySelector(selector) {
      if (selector.startsWith("#")) return el(selector);
      return this.modal && selector.includes("dialog[open]") ? el("modal") : null;
    }
  });
  const window = Object.assign(el("window"), {
    HQ:{ suite, esc:String }, HQLib:globalThis.HQLib,
    HQEdits:{
      allowed:true, canOpenUpload() { return this.allowed; },
      openUpload(tab) {
        assert.ok(el("cmdBox").hidden);
        assert.equal(document.activeElement, el("opener"));
        calls.push(tab);
      }
    }
  });
  vm.runInNewContext(script, { window, document });
  const input = el("cmdInput");
  const open = () => document.fire("keydown", { key:"k", metaKey:true });
  const find = value => { input.value = value; input.fire("input"); };
  const key = key => input.fire("keydown", { key });
  const labels = () => [...el("cmdList").innerHTML.matchAll(/class="cmd-l">([^<]+)/g)].map(m => m[1]);
  return { document, window, el, calls, labels, open, find, key };
}

test("Search keeps the five nav labels in order and opens the requested Calendar tab after restoring focus", () => {
  const s = search();
  s.open();
  assert.deepEqual(s.labels(), ["Home", "Accounts", "Calendar", "Phones", "Ads", "New post", "Drafts", "Ready"]);
  s.key("ArrowUp");
  assert.equal(s.el("cmdInput").getAttribute("aria-activedescendant"), "cmd-o7");
  s.key("Enter");
  for (const q of ["upload", "bulk upload", "caption", "post now", "draft", "saved videos"]) {
    s.open();
    s.find(q);
    s.key("Enter");
  }
  assert.deepEqual(s.calls, ["ready", "upload", "upload", "upload", "upload", "draft", "ready"]);
});

test("Shortcuts require current permission and stay unavailable over native dialogs or outside the suite", () => {
  const s = search();
  s.document.modal = true;
  s.open();
  assert.ok(s.el("cmdBox").hidden);
  s.document.modal = false;
  s.open();
  s.find("drafts");
  assert.deepEqual(s.labels(), ["Drafts"]);
  s.window.HQEdits.allowed = false;
  s.key("Enter");
  assert.deepEqual(s.calls, []);
  s.open();
  assert.deepEqual(s.labels(), ["Home", "Accounts", "Calendar", "Phones", "Ads"]);
  s.key("Escape");
  delete s.window.HQEdits;
  s.open();
  assert.equal(s.labels().length, 5);
  const old = search(false);
  old.open();
  old.find("bulk upload");
  assert.deepEqual(old.labels(), []);
});

test("Searching for Ads uses the same visible button as direct navigation", () => {
  const s = search();
  const button = s.el("#farmNav [data-hqads]");
  button.click = () => s.el("adsRangeSelect").focus();
  s.open();
  s.find("Ads");
  s.key("Enter");
  assert.equal(s.document.activeElement, s.el("adsRangeSelect"));
});
