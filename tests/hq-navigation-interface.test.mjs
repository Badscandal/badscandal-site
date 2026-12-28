// Load both navigation handlers in page order. A click reaches the bar before the document.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const html = read("hq.html");
const bar = html.match(/<nav [^>]*id="farmNav"[^>]*>([\s\S]*?)<\/nav>/)[1];

function events() {
  const handlers = {};
  return {
    addEventListener(type, fn) { (handlers[type] ??= []).push(fn); },
    dispatchEvent(event) { for (const fn of handlers[event.type] || []) fn(event); }
  };
}

function page(hash, remembered) {
  const buttons = new Map();
  for (const [, attrs, name] of bar.matchAll(/<button ([^>]*data-(?:farea|hqads)[^>]*)>[\s\S]*?<span>([^<]+)<\/span>/g)) {
    const values = new Map([...attrs.matchAll(/(data-farea|data-hqads|aria-current)(?:="([^"]*)")?/g)]
      .map(([, key, value]) => [key, value ?? ""]));
    buttons.set(name, {
      getAttribute: key => values.get(key) ?? null, hasAttribute: key => values.has(key),
      setAttribute: (key, value) => values.set(key, value), removeAttribute: key => values.delete(key),
      closest(selector) { return [...values.keys()].some(key => selector.includes("[" + key + "]")) ? this : null; }
    });
  }
  const farmNav = { ...events(), querySelector: sel => sel === "[data-hqads]" ? buttons.get("Ads") : null };
  const dom = { farmNav, editsBody: {}, wsBody: { innerHTML: html.split('id="wsBody"')[1] }, hqSection: {} };
  const document = {
    ...events(), body: { dataset: { hqMode: html.match(/<body [^>]*data-hq-mode="([^"]+)"/)[1] }, classList: { toggle() {} } },
    getElementById: id => dom[id] ?? null, querySelector: () => null,
    querySelectorAll: sel => sel === "#farmNav [data-farea]" ? [...buttons.values()].filter(b => b.hasAttribute("data-farea")) : []
  };
  const saved = new Map([["bs_hq_accarea", remembered]]);
  const localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const window = {
    ...events(), localStorage, matchMedia: () => ({ matches: false, addEventListener() {} }),
    HQ: { suite: true, getJSON: () => new Promise(() => {}), postJSON() { assert.fail("Navigation must not post"); } }
  };
  const context = vm.createContext({ window, document, localStorage, location: { hash, search: "" }, CustomEvent,
    navigator: {}, setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {} });
  for (const file of ["hq-lib", "hq-workspaces", "hq-edits"]) {
    vm.runInContext(read("js/" + file + ".js"), context, { filename: file });
    window.HQLib ??= context.HQLib;
  }
  function click(name) {
    const event = { type: "click", target: buttons.get(name) };
    farmNav.dispatchEvent(event);
    document.dispatchEvent(event);
  }
  function check(name) {
    const current = [...buttons.keys()].filter(key => buttons.get(key).getAttribute("aria-current") === "page");
    assert.deepEqual(current, [name]);
    assert.equal(farmNav.hidden, false);
    assert.equal(dom.hqSection.textContent, name);
    assert.equal(dom.wsBody.hidden, name !== "Ads");
    assert.equal(dom.editsBody.hidden, name === "Ads");
    const view = name === "Ads" ? dom.wsBody : dom.editsBody;
    assert.equal(view.innerHTML.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1], name);
  }
  return { click, check, login: () => document.dispatchEvent(new CustomEvent("hq:refreshed", { detail: { loggedIn: true } })) };
}

test("A direct Ads link keeps all five destinations usable and marks exactly one current page", () => {
  const p = page("#ads");
  p.login();
  p.check("Ads");
  for (const name of ["Calendar", "Phones", "Accounts", "Ads", "Home", "Ads", "Calendar"]) {
    p.click(name);
    p.check(name);
  }
});

test("An old Content link opens the remembered Calendar and ignores navigation until sign-in", () => {
  const p = page("#content", "sched");
  p.click("Ads");
  p.login();
  p.check("Calendar");
  p.click("Ads");
  p.check("Ads");
});
