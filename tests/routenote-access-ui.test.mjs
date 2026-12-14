/* The owner's RouteNote tile on a song page (14 Dec 2026): js/hq-staff.js in a sandbox with a small stand-in
   page. Nothing here reaches HQ, a browser or the Mac. It checks what the tile offers for each access report,
   what each press sends, and that typed details and consents are handled safely. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

await import("../js/hq-lib.js");
const L = globalThis.HQLib;
const SRC = readFileSync(new URL("../js/hq-staff.js", import.meta.url), "utf8");
const CSS = readFileSync(new URL("../css/hq-suite.css", import.meta.url), "utf8");
const tick = (n = 4) => new Promise((r) => { let i = 0; const go = () => (++i >= n ? r() : setTimeout(go, 0)); setTimeout(go, 0); });
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function element(id) {
  return { id, hidden: true, textContent: "", innerHTML: "", value: "", disabled: false, style: {}, dataset: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    querySelector: () => null, querySelectorAll: () => [], closest: () => null, focus() {}, scrollIntoView() {}, appendChild() {}, insertAdjacentHTML() {} };
}
/* the tile: its controls are read out of the HTML the script wrote */
function tile(id) {
  let html = "", nodes = [];
  const box = { dataset: { rnid: id }, busy: false, report: null,
    closest: (sel) => (sel === "[data-rnid]" ? box : null),
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = String(v); nodes = [];
      for (const m of html.matchAll(/<(input|button|p)\b([^>]*)>/g)) {
        const attrs = {}; for (const a of m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] === undefined ? "" : a[2];
        const ds = {}; Object.keys(attrs).filter((k) => k.startsWith("data-")).forEach((k) => (ds[k.slice(5)] = attrs[k]));
        const val = (attrs.value || "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
        nodes.push({ tag: m[1], attrs, dataset: ds, value: m[1] === "input" && attrs.type !== "checkbox" ? val : attrs.value || "",
          defaultValue: val, checked: false, disabled: false, textContent: "", closest: (sel) => (sel === "[data-rnid]" ? box : sel === "[data-rn]" && "data-rn" in attrs ? null : null) });
      }
      nodes.forEach((n) => { n.closest = (sel) => (sel === "[data-rnid]" ? box : sel === "[data-rn]" && "data-rn" in n.attrs ? n : null); });
    },
    querySelectorAll(sel) {
      return sel.split(",").flatMap((one) => {
        one = one.trim();
        const checked = one.endsWith(":checked"); if (checked) one = one.slice(0, -8);
        const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(one); if (!m) return [];
        return nodes.filter((n) => m[1] in n.attrs && (m[2] === undefined || n.attrs[m[1]] === m[2]) && (!checked || n.checked));
      });
    },
    querySelector(sel) { return box.querySelectorAll(sel)[0] || null; } };
  return box;
}
function page(answer, opts = {}) {
  const docOn = {}, posts = [], gets = [];
  const loc = { hash: "", pathname: "/hq", search: "" };
  const document = { getElementById: (id) => element(id), activeElement: null, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (t, f) => (docOn[t] = docOn[t] || []).push(f), createElement: () => element("x"), body: element("body") };
  const HQ = { sample: !!opts.sample, me: opts.me === undefined ? { owner: true } : opts.me, esc,
    getJSON: (url) => { gets.push(url); return Promise.resolve(answer("get", url)); },
    postJSON: (url, body) => { posts.push(body); return Promise.resolve(answer("post", body)); },
    authFail: () => false, showShell() {}, net() {}, keep() {}, kept: () => null, boardChanged() {}, sheet: () => null, releasesBroken: () => false,
    sheetReleaseCard: () => "", link: () => "", stack() {}, drawFeed() {}, copyText() {} };
  const window = { HQ, HQLib: L, addEventListener() {}, location: loc, history: { state: null, replaceState() {} } };
  window.window = window;
  vm.runInNewContext(SRC, { window, document, location: loc, history: window.history, setTimeout, clearTimeout, Promise, Date, Math, JSON, Intl, Number, String, Object, Array, RegExp, isFinite, encodeURIComponent, decodeURIComponent, console });
  const rn = window.HQStaff.rn;
  const box = tile("rel1");
  const press = async (key) => { const b = box.querySelector('[data-rn="' + key + '"]'); assert.ok(b, "no " + key + " button"); docOn.click.forEach((f) => f({ target: b })); await tick(); };
  const said = () => (box.querySelector('[role="status"]') || {}).textContent || "";
  const type = (node, text) => { node.value = text; docOn.input.forEach((f) => f({ target: node })); };
  const show = (report) => { box.report = report; box.innerHTML = rn.content(report); };
  return { rn, box, posts, gets, press, said, type, show, HQ };
}
const access = (status, mode = null, request = null, revision = 7) => ({ revision, status, mode, request, at: 1797285922222 });
const view = (over = {}) => ({ ok: true, id: "rel1", base: "b1", reasons: [], online: true, operator: "available", job: null, ...over });
const has = (html, key) => html.includes('data-rn="' + key + '"');

test("An older answer with no access report draws the same steps as before and sends nothing new", async () => {
  const p = page(() => ({ s: 200, j: view({ job: { state: "checked", attempt: "a1", revision: 2 } }) }));
  const html = p.rn.content(view());
  assert.ok(has(html, "prepare") && has(html, "load"));
  assert.ok(!html.includes("Access to RouteNote") && !has(html, "open") && !has(html, "verify") && !has(html, "enable"));
  assert.equal((html.match(/data-rnfield=/g) || []).length, 4);
  p.show(view({ job: { state: "checked", attempt: "a1", revision: 2, proof: "p", inputs: { artist: "A" } } }));
  p.box.querySelector("[data-consent]").checked = true;
  await p.press("draft");
  assert.equal(p.posts.length, 1);
  assert.deepEqual(Object.keys(p.posts[0]).sort(), ["action", "attempt", "base", "id", "proof", "ref", "revision", "takeover"]);
  assert.ok(!("accessRevision" in p.posts[0]));
});

test("Access actions are offered only when the Mac is connected and has reported a clear status", () => {
  const p = page(() => ({}));
  for (const status of ["human-check", "sign-in", "identity", "forbidden", "catalogue", "expired"]) {
    const html = p.rn.content(view({ access: access(status) }));
    assert.ok(has(html, "open") && has(html, "verify") && !has(html, "enable"), status);
    assert.ok(html.includes("data-rnverify"), status);
    assert.ok(!has(html, "prepare"), status + " must hold the file check");
  }
  for (const v of [view({ access: access("unknown") }), view({ access: access("made-up") }), view({ access: access("invalid") }),
    view({ online: false, access: access("sign-in") }), view({ access: { ...access("sign-in"), revision: "7" } })]) {
    const html = p.rn.content(v);
    assert.ok(!has(html, "open") && !has(html, "verify") && !has(html, "enable") && !has(html, "prepare"));
    assert.ok(has(html, "load"));
  }
  assert.match(p.rn.content(view({ online: false, access: access("sign-in") })), /not connected/);
});

test("A human check is never offered a way round, and no sign-in fields exist", () => {
  const p = page(() => ({}));
  const all = ["human-check", "sign-in", "identity", "forbidden", "catalogue", "expired", "invalid", "paired", "unknown"]
    .map((s) => p.rn.content(view({ access: access(s, s === "paired" ? "catalogue" : null) }))).join("");
  assert.match(p.rn.content(view({ access: access("human-check") })), /Only you can complete it/);
  assert.match(p.rn.content(view({ access: access("human-check") })), /stops there every time/);
  const signIn = p.rn.content(view({ access: access("sign-in") }));
  assert.match(signIn, /Chrome may fill its saved login for this one account\. The password is never read\. It stops at any human check and uploads nothing\./);
  assert.match(signIn, /A separate step\. Opening or signing in proves nothing/);
  assert.ok(signIn.indexOf('data-rn="open"') < signIn.indexOf("data-rnverify"));
  assert.ok(!/type="password"|type="email"|autocomplete="(username|current-password|one-time-code)"/.test(all));
  assert.ok(!/name="(user|username|email|password|code|otp)"/i.test(all));
  assert.ok(!/skip|bypass|solve/i.test(all));
});

test("I've signed in needs its own tick, sends the access revision, and does not claim a pairing", async () => {
  const after = view({ access: access("sign-in", null, { action: "verify", state: "queued", expires: 1 }, 8) });
  const p = page(() => ({ s: 200, j: after }));
  p.show(view({ access: access("sign-in"), job: { state: "revoked", attempt: "a9", revision: 4, proof: "p", ref: "r" } }));
  await p.press("verify");
  assert.equal(p.posts.length, 0);
  assert.match(p.said(), /Tick the box/);
  p.box.querySelector("[data-rnverify]").checked = true;
  await p.press("verify");
  assert.deepEqual({ ...p.posts[0] }, { id: "rel1", action: "verify", base: "b1", attempt: "a9", revision: 4, accessRevision: 7, catalogueChecked: true });
  const html = p.box.innerHTML;
  assert.match(html, /access request only\. It approves no draft and no submission/);
  assert.ok(!/Catalogue verified|paired|is assigned/i.test(html.replace(/once the Mac is assigned/g, "")));
  assert.ok(!has(html, "open") && !has(html, "verify") && !has(html, "enable") && !has(html, "prepare") && has(html, "load"));
});

test("Open sends only the agreed fields and no tick is needed", async () => {
  const p = page(() => ({ s: 200, j: view({ access: access("human-check") }) }));
  p.show(view({ access: access("human-check") }));
  await p.press("open");
  assert.deepEqual({ ...p.posts[0] }, { id: "rel1", action: "open", base: "b1", attempt: "", revision: 0, accessRevision: 7 });
});

test("Assign the Mac shows only after a catalogue-only pairing, with its own consent, and approves nothing", async () => {
  const p = page(() => ({ s: 200, j: view({ access: access("paired", "catalogue") }) }));
  const paired = view({ access: access("paired", "catalogue") });
  const html = p.rn.content(paired);
  assert.ok(has(html, "enable") && html.includes("data-rnenable") && !has(html, "verify") && !has(html, "prepare"));
  assert.match(html, /does not approve a draft or a submission/);
  for (const mode of ["assisted", "automatic"]) assert.ok(!has(p.rn.content(view({ access: access("paired", mode) })), "enable"));
  assert.ok(!has(p.rn.content(view({ access: access("paired", null) })), "enable"));
  p.show(paired);
  await p.press("enable");
  assert.equal(p.posts.length, 0);
  p.box.querySelector("[data-rnenable]").checked = true;
  await p.press("enable");
  assert.deepEqual({ ...p.posts[0] }, { id: "rel1", action: "enable", base: "b1", attempt: "", revision: 0, accessRevision: 7, operatorConfirmed: true });
  assert.ok(!("takeover" in p.posts[0]));
});

test("File check, draft and submission wait for an assigned Mac with no open access request", async () => {
  const p = page(() => ({ s: 200, j: view() }));
  const job = (state) => ({ state, attempt: "a1", revision: 3 });
  const cases = [[null, "prepare"], [job("checked"), "draft"], [job("prepared"), "approve"]];
  for (const [j, key] of cases) {
    for (const mode of ["assisted", "automatic"]) assert.ok(has(p.rn.content(view({ job: j, access: access("paired", mode) })), key), key + " " + mode);
    assert.ok(!has(p.rn.content(view({ job: j, access: access("paired", "catalogue") })), key), key);
    assert.ok(!has(p.rn.content(view({ job: j, access: access("paired", "automatic", { action: "open", state: "working", expires: 1 }) })), key), key);
    assert.ok(!has(p.rn.content(view({ job: j, access: access("paired", "automatic", { action: "weird", state: "queued" }) })), key), key);
    assert.ok(has(p.rn.content(view({ job: j, access: access("paired", "automatic", { action: "verify", state: "done", expires: 1 }) })), key), key);
  }
  /* a press against a report that no longer allows it is refused on the page */
  p.show(view({ job: job("checked"), access: access("paired", "automatic") }));
  p.box.querySelector("[data-consent]").checked = true;
  p.box.report = view({ job: job("checked"), access: access("sign-in") });
  await p.press("draft");
  assert.equal(p.posts.length, 0);
  assert.match(p.said(), /access steps first/);
});

test("Withdraw and the interrupted-handoff check stay available while access is held", () => {
  const p = page(() => ({}));
  const j = { state: "cleared", attempt: "a1", revision: 3, ref: "RN-1234", recovery: { submissionStarted: false, hasReceipt: false, expired: false } };
  const html = p.rn.content(view({ job: j, access: access("human-check") }));
  assert.ok(has(html, "revoke") && has(html, "resolve") && html.includes("Check an interrupted handoff"));
  assert.match(html, /Withdraw approval/);
});

test("Saved credits prefill the four fields, the request's own values win, and the saved summary is escaped", () => {
  const p = page(() => ({}));
  const base = { access: access("paired", "assisted"), defaults: { artist: "badscandal", label: "", stores: "", territories: "" },
    source: { title: 'Song <b>"x"</b>', day: "2026-12-18", fields: { language: "English", explicit: "No", writers: "" } } };
  let html = p.rn.content(view(base));
  assert.match(html, /data-rnfield="artist" value="badscandal"/);
  assert.match(html, /data-rnfield="label" value=""/);
  assert.match(html, /Saved credits on this release/);
  assert.ok(html.includes("Song &lt;b&gt;&quot;x&quot;&lt;/b&gt;") && !html.includes("<b>\"x\""));
  assert.ok(html.includes("Language · English") && !html.includes("Writers"));
  html = p.rn.content(view({ ...base, job: { state: "blocked", attempt: "a", revision: 1, inputs: { artist: "Other", label: "L" } } }));
  assert.match(html, /data-rnfield="artist" value="Other"/);
  assert.match(html, /data-rnfield="label" value="L"/);
  /* primary artists saved on the release win over an old request: the server accepts only those */
  html = p.rn.content(view({ ...base, source: { fields: { primary: "Saved Artist" } }, job: { state: "revoked", attempt: "a", revision: 1, inputs: { artist: "Other" } } }));
  assert.match(html, /data-rnfield="artist" value="Saved Artist"/);
});

test("A Mac with no access report or an old report must wait for a fresh one", () => {
  const p = page(() => ({}));
  const never = p.rn.content(view({ access: { revision: 0, status: "unknown", mode: null, request: null, at: 0 } }));
  assert.ok(!has(never, "prepare") && never.includes("Access to RouteNote"));
  const old = p.rn.content(view({ access: access("unknown") }));
  assert.match(old, /last RouteNote access report is too old/);
  assert.match(old, /Waiting for the Mac’s access report/);
  assert.ok(!has(old, "prepare"));
});

test("Assign the Mac is withheld while an approval or transfer is open, and access actions on a release that is not a self-release", async () => {
  const p = page(() => ({ s: 200, j: view() }));
  const paired = access("paired", "catalogue");
  for (const j of [{ state: "creating", attempt: "a", revision: 1 }, { state: "cleared", attempt: "a", revision: 1, expires: Date.now() + 600000 }]) {
    const html = p.rn.content(view({ job: j, access: paired }));
    assert.ok(!has(html, "enable") && /cannot be assigned while one is open/.test(html));
  }
  assert.ok(has(p.rn.content(view({ job: { state: "cleared", attempt: "a", revision: 1, expires: 5 }, access: paired })), "enable"));
  const other = p.rn.content(view({ reasons: ["Only a scheduled self-release can enter this queue."], access: access("sign-in") }));
  assert.ok(!has(other, "open") && !has(other, "verify") && /made from a scheduled self-release/.test(other));
});

test("Request results say only what is known, and a busy browser promises nothing", () => {
  const p = page(() => ({}));
  const done = (state) => p.rn.content(view({ operator: "studio", access: access("sign-in", null, { action: "open", state, expires: 1 }) }));
  assert.match(done("expired"), /ran out without a result from the Mac/);
  assert.match(done("blocked"), /could not do it\. The status above is what the Mac reported/);
  assert.match(done("done"), /A request may run out before it is free/);
  assert.ok(!/Nothing was (done|changed)|waits until/.test(done("expired") + done("blocked")));
});

test("A field cleared back to its saved value stays cleared, and typed text never moves to another attempt", async () => {
  let answer = view({ access: access("paired", "assisted") });
  const p = page(() => ({ s: 200, j: answer }));
  p.show(answer);
  p.type(p.box.querySelector('[data-rnfield="label"]'), "Old Label");
  await p.press("load"); await p.press("load");
  assert.equal(p.box.querySelector('[data-rnfield="label"]').value, "Old Label");
  p.type(p.box.querySelector('[data-rnfield="label"]'), "");
  await p.press("load");
  assert.equal(p.box.querySelector('[data-rnfield="label"]').value, "");
  p.type(p.box.querySelector('[data-rnfield="label"]'), "Typed Earlier");
  answer = view({ access: access("paired", "assisted"), job: { state: "blocked", attempt: "b2", revision: 1, inputs: { label: "Saved By Server" } } });
  await p.press("load"); await p.press("load");
  assert.equal(p.box.querySelector('[data-rnfield="label"]').value, "Saved By Server");
});

test("The master and artwork are shown as the saved Drive links, and only real Drive links become links", () => {
  const p = page(() => ({}));
  p.HQ.me = { owner: true };
  p.rn.panel({ id: "rel1", status: "scheduled", pack: { wav: "https://drive.google.com/file/d/abc/view", artwork: "javascript:alert(1)" } });
  const html = p.rn.content(view());
  assert.match(html, /<a href="https:\/\/drive\.google\.com\/file\/d\/abc\/view" target="_blank" rel="noopener noreferrer">master<\/a>/);
  assert.ok(!html.includes("javascript:"));
  assert.match(html, /two Drive links saved/);
});

test("Refresh warns before discarding typed details, keeps them where the field returns, and never keeps a tick", async () => {
  const p = page(() => ({ s: 200, j: view({ access: access("paired", "assisted") }) }));
  p.show(view({ access: access("paired", "assisted") }));
  const label = p.box.querySelector('[data-rnfield="label"]');
  p.type(label, "My Label");
  await p.press("load");
  assert.equal(p.gets.length, 0);
  assert.match(p.said(), /Press Refresh again/);
  await p.press("load");
  assert.equal(p.gets.length, 1);
  assert.equal(p.box.querySelector('[data-rnfield="label"]').value, "My Label");
  /* with nothing typed, one press is enough */
  const q = page(() => ({ s: 200, j: view({ access: access("sign-in") }) }));
  q.show(view({ access: access("sign-in") }));
  q.box.querySelector("[data-rnverify]").checked = true;
  await q.press("load");
  assert.equal(q.gets.length, 1);
  assert.equal(q.box.querySelector("[data-rnverify]").checked, false);
});

test("A lost answer shows no confirmation, repeats nothing, and typed details come back after a refresh", async () => {
  let fail = true;
  const ready = view({ access: access("paired", "automatic") });
  const p = page((kind) => (kind === "post" && fail ? { s: 502, j: {} } : { s: 200, j: ready }));
  p.show(ready);
  for (const k of ["artist", "label", "stores", "territories"]) p.type(p.box.querySelector('[data-rnfield="' + k + '"]'), "v-" + k);
  await p.press("prepare");
  assert.equal(p.posts.length, 1);
  assert.match(p.box.innerHTML, /No confirmation/);
  assert.equal(p.box.report, null);
  await p.press("load");
  assert.equal(p.box.querySelector('[data-rnfield="stores"]').value, "v-stores");
  assert.equal(p.posts.length, 1);
});

test("The sample page and a signed-in person who is not the owner can send nothing", async () => {
  for (const opts of [{ sample: true }, { me: { owner: false } }, { me: null }]) {
    const p = page(() => ({ s: 200, j: view() }), opts);
    p.show(view({ access: access("sign-in") }));
    p.box.querySelector("[data-rnverify]").checked = true;
    await p.press("verify"); await p.press("open"); await p.press("load");
    assert.equal(p.posts.length + p.gets.length, 0);
  }
  const s = page(() => ({}), { sample: true });
  assert.match(s.rn.panel({ id: "x", status: "scheduled" }), /Sample only/);
  assert.ok(!has(s.rn.panel({ id: "x", status: "scheduled" }), "load"));
});

test("Text from the Mac or the release is always escaped, and the name RouteNote is kept exactly", () => {
  const p = page(() => ({}));
  const html = p.rn.content(view({ reasons: ["<img src=x onerror=1>"], access: access("paired", "automatic"),
    job: { state: "saved", attempt: "a", revision: 1, ref: "<i>ref</i>", note: "<script>1</script>" } }));
  assert.ok(!/<img|<script|<i>ref/.test(html));
  assert.ok(html.startsWith("<h3>RouteNote</h3>"));
  assert.ok(!/Routenote|Route Note|routenote/.test(html));
});

test("The added styles are scoped to the tile, keep tap targets, and load nothing remote", () => {
  const from = CSS.indexOf(".rn-box .rn-h{"), media = CSS.indexOf("@media (max-width:520px){.rn-box", from);
  assert.ok(from > 0 && media > from);
  const added = CSS.slice(from, CSS.indexOf("\n", media));
  for (const rule of CSS.slice(from, media).split("\n").filter(Boolean)) assert.ok(rule.startsWith(".rn-box "), rule);
  assert.match(added, /@media \(max-width:520px\)\{\.rn-box\{[^}]*\}\.rn-box \.copybtn\{width:100%/);
  assert.ok(!/url\(|@import|!important/.test(added));
  assert.match(CSS, /\.rn-box summary,\.rn-box \.copybtn\{[^}]*min-height:44px/);
});
