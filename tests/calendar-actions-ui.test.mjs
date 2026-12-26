/* Calendar actions on the page (14 Dec 2026, js/hq-edits.js): schedule a Library video on a chosen day, move a whole
   video to another day, make room on a taken day. What it pins:
   - the page only states what is wanted and shows the server's preview (calendar/plan); it applies only that
     preview's rev (calendar/apply) and never picks a time;
   - a taken day asks what moves (next free day, a chosen day, or a swap when moving) and shows the resulting dates
     before Confirm is offered; nothing is cancelled or sent back to the Library from here;
   - a refusal, a locked post and a changed calendar (409) are shown in the server's own words, and the choices made
     so far are kept;
   - owner only, and nothing is offered or sent in the sample.
   Every name is made up. No browser, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js"), CSS = read("css/hq-suite.css");
/* the agreed response shapes (a copy of the handover fixtures: plain, taken, replacement, locked, stale) */
const FIX = {"plain":{"ok":true,"rev":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","applied":false,"summary":"Schedule My film on 20 December?","changes":[{"edit":"mine.mp4","title":"My film","app":"tiktok","account":"tiktok:test","from":null,"to":{"day":"2026-12-20","at":"12:17"},"kind":"new"}],"displaced":[],"locked":[],"youtube":[],"holds":[],"warnings":["A caption is still needed."],"refusal":null},"taken":{"ok":false,"rev":"","applied":false,"summary":"Choose which post to move.","changes":[],"displaced":[{"edit":"second.mp4","title":"Another film","choices":["auto","day"],"days":[],"autoDay":"2026-12-23"}],"locked":[],"youtube":[],"holds":[],"warnings":["A caption is still needed."],"refusal":{"code":"occupied","text":"Choose which post to move.","candidates":[{"edit":"second.mp4","title":"Another film","choices":["auto","day"],"days":[],"autoDay":"2026-12-23"}]}},"replacement":{"ok":true,"rev":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","applied":false,"summary":"Schedule My film on 20 December?","changes":[{"edit":"mine.mp4","title":"My film","app":"tiktok","account":"tiktok:test","from":null,"to":{"day":"2026-12-20","at":"12:17"},"kind":"new"},{"edit":"second.mp4","title":"Another film","app":"tiktok","account":"tiktok:test","from":{"day":"2026-12-20","at":"12:17"},"to":{"day":"2026-12-23","at":"09:14"},"kind":"move"}],"displaced":[],"locked":[],"youtube":[],"holds":[],"warnings":["A caption is still needed."],"refusal":null},"locked":{"ok":false,"rev":"","applied":false,"summary":"Schedule My film on 20 December?","changes":[],"displaced":[],"locked":[{"edit":"sent.mp4","title":"Sent","app":"tiktok","reason":"Already posted."}],"youtube":[],"holds":[],"warnings":["A caption is still needed."],"refusal":{"code":"locked","text":"This post has already gone out."}},"stale":{"ok":true,"rev":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","applied":false,"summary":"Schedule My film on 20 December?","changes":[{"edit":"mine.mp4","title":"My film","app":"tiktok","account":"tiktok:test","from":null,"to":{"day":"2026-12-20","at":"12:17"},"kind":"new"},{"edit":"second.mp4","title":"Another film","app":"tiktok","account":"tiktok:test","from":{"day":"2026-12-20","at":"12:17"},"to":{"day":"2026-12-23","at":"09:14"},"kind":"move"}],"displaced":[],"locked":[],"youtube":[],"holds":[],"warnings":["A caption is still needed."],"refusal":null,"stale":true}};
const plain = (x) => JSON.parse(JSON.stringify(x));
const settle = () => new Promise((r) => setImmediate(r));
class Clock extends Date {
  constructor(...a) { super(...(a.length ? a : [Clock.now()])); }
  static now() { return Date.parse("2026-12-14T12:00:00Z"); }
}
const TODAY = "2026-12-14", DAY = "2026-12-20";
const shift = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

function edits({ sample = false, me = { owner: true } } = {}) {
  const mem = {}, on = {}, calls = [], answers = [];
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false, hasFocus: () => true, activeElement: null };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample, me, getJSON: () => new Promise(() => {}), postJSON: (url, body) => { calls.push({ url, body: plain(body) }); const a = answers.shift(); return a === "fail" ? Promise.reject(new Error("x")) : a === "hang" ? new Promise(() => {}) : a && a.then ? a : Promise.resolve(a || { s: 200, j: plain(FIX.plain) }); } },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}) };
  win.window = win; win.document = doc; ctx.Date = Clock;
  vm.createContext(ctx); vm.runInContext(JS, ctx);
  const H = win.HQEdits, st = H.state();
  st.farm = { online: true, now: Clock.now(), timezone: "UTC", phones: [], needs: [], accounts: [], schedule: [] };
  const fire = (type, t) => { for (const fn of on[type] || []) fn({ target: t, key: t.key, preventDefault() {} }); };
  const click = (attr, value = "1", more = {}) => { const t = { hasAttribute: (k) => k === attr || k in more, getAttribute: (k) => (k === attr ? value : k in more ? more[k] : null) }; t.closest = (sel) => (sel.includes("[" + attr + "]") ? t : null); fire("click", t); };
  const change = (attr, value) => fire("change", attr === "calout" ? { name: "calout", value, hasAttribute: () => false } : { value, hasAttribute: (k) => k === attr });
  return { H, st, calls, answers, click, change, fire, html: () => H.cal.html() };
}
const ADD = () => ({ op: "add", edit: "mine.mp4", day: DAY, accounts: ["tiktok:test"], coverSec: 1.5 });
const ok = (j, s = 200) => ({ s, j: plain(j) });
const confirm = (html) => (html.match(/<button type="button" class="edok" data-calgo="1"[^>]*>[^<]*</) || [""])[0];

test("owner only, and never in the sample: nothing opens and nothing is sent", () => {
  for (const o of [{ sample: true }, { me: { owner: false } }, { me: null }]) {
    const e = edits(o);
    assert.equal(e.H.cal.may(), false);
    assert.equal(e.H.cal.open(ADD(), "My film", "library"), false);
    assert.equal(e.st.cal, undefined);
    assert.equal(e.calls.length, 0);
  }
});

test("a Library video on a chosen day: the plan is asked first, then exactly that plan is applied", async () => {
  const e = edits();
  assert.equal(e.H.cal.open(ADD(), "My film", "library"), true);
  assert.equal(e.calls.length, 1);
  assert.match(e.calls[0].url, /^\/api\/edits\/calendar\/plan$/);
  assert.deepEqual(e.calls[0].body, { op: "add", edit: "mine.mp4", day: DAY, accounts: ["tiktok:test"], coverSec: 1.5 });
  assert.match(e.html(), /Checking the calendar/);
  assert.match(confirm(e.html()), /disabled/);
  await settle();
  const html = e.html();
  assert.match(html, /<p class="cal-sum">Schedule My film on 20 December\?<\/p>/);
  assert.match(html, /<li class="k-new"><span>TikTok[^<]*<\/span><strong>New · Sun 20 Dec 12:17<\/strong>/);
  assert.match(html, /Before you confirm<\/p><ul><li>A caption is still needed\.<\/li>/);
  assert.doesNotMatch(confirm(html), /disabled/);
  e.answers.push(ok({ ...FIX.plain, applied: true, summary: "My film is scheduled for 20 December." }));
  e.click("data-calgo");
  assert.match(e.calls[1].url, /calendar\/apply$/);
  assert.deepEqual(e.calls[1].body, { ...e.calls[0].body, rev: FIX.plain.rev });
  assert.match(confirm(e.html()), /disabled>Saving/);
  e.click("data-calgo");
  assert.equal(e.calls.length, 2, "a second press while saving sends nothing");
  await settle();
  assert.equal(e.st.cal, null);
  assert.equal(e.st.fsDay, DAY);
  assert.equal(e.st.fMsg.text, "✓ My film is scheduled for 20 December.");
});

test("a taken day asks what moves, and Confirm waits for the resulting dates", async () => {
  const e = edits();
  e.answers.push(ok(FIX.taken));
  e.H.cal.open(ADD(), "My film", "library");
  await settle();
  let html = e.html();
  assert.match(html, /<legend>This day is taken\. Choose what moves<\/legend>/);
  assert.match(html, /value="second\.mp4\|auto"[^>]*><span>Move <b>Another film<\/b> to the next available date · Wed 23 Dec/);
  assert.match(html, /value="second\.mp4\|day"/);
  assert.doesNotMatch(html, /\|swap"|Library|cancel it/i, "no swap when adding, no way back to the Library, no cancel");
  assert.match(confirm(html), /disabled/);
  e.answers.push(ok(FIX.replacement));
  e.change("calout", "second.mp4|auto");
  assert.deepEqual(e.calls[1].body, { op: "replace", edit: "mine.mp4", day: DAY, accounts: ["tiktok:test"], coverSec: 1.5, out: "second.mp4", then: "auto" });
  await settle();
  html = e.html();
  assert.match(html, /<b>Another film<\/b><ul><li class="k-move"><span>TikTok[^<]*<\/span><strong>Sun 20 Dec 12:17 <i aria-hidden="true">→<\/i><span class="cal-sr"> moves to <\/span> Wed 23 Dec 09:14<\/strong>/);
  assert.match(html, /value="second\.mp4\|auto" checked/);
  assert.doesNotMatch(confirm(html), /disabled/);
});

test("a day I choose: nothing is asked until the date is picked, then it is sent as thenDay", async () => {
  const e = edits();
  e.answers.push(ok(FIX.taken));
  e.H.cal.open(ADD(), "My film", "library");
  await settle();
  e.change("calout", "second.mp4|day");
  assert.equal(e.calls.length, 1);
  assert.match(e.html(), /data-calthen[^>]*value=""/);
  assert.match(e.html(), /Pick the new day for the video that moves/);
  assert.match(confirm(e.html()), /disabled/);
  e.answers.push(ok(FIX.replacement));
  e.change("data-calthen", "2026-12-27");
  assert.deepEqual(e.calls[1].body, { op: "replace", edit: "mine.mp4", day: DAY, accounts: ["tiktok:test"], coverSec: 1.5, out: "second.mp4", then: "day", thenDay: "2026-12-27" });
  e.answers.push(ok(FIX.replacement));
  e.change("data-calthen", "2020-01-01");
  assert.equal(e.calls.length, 2, "a day in the past is never sent");
});

test("moving a video: the same sheet, plus a swap that keeps both videos", async () => {
  const e = edits();
  e.answers.push(ok(FIX.taken));
  e.click("data-calmove", "mine.mp4", { "data-calfrom": "2026-12-19", "data-caltitle": "My film" });
  assert.deepEqual(e.calls[0].body, { op: "move", edit: "mine.mp4", day: DAY });
  await settle();
  assert.match(e.html(), /<h2 id="calTitle">Move to another day<\/h2>/);
  assert.match(e.html(), /value="second\.mp4\|swap"[^>]*><span>Swap days with <b>Another film<\/b>/);
  e.change("calout", "second.mp4|swap");
  assert.deepEqual(e.calls[1].body, { op: "swap", edit: "mine.mp4", day: DAY, other: "second.mp4" });
  e.change("calout", "second.mp4|auto");
  assert.deepEqual(e.calls[2].body, { op: "move", edit: "mine.mp4", day: DAY, out: "second.mp4", then: "auto" });
});

test("a refusal and a locked post are shown in the server's words, and Confirm stays off", async () => {
  const e = edits();
  e.answers.push(ok(FIX.locked));
  e.H.cal.open(ADD(), "My film", "library");
  await settle();
  const html = e.html();
  assert.match(html, /<p class="cal-warn" role="alert">This post has already gone out\.<\/p>/);
  assert.match(html, /Can't be moved<\/p><ul><li><b>Sent<\/b> · TikTok · Already posted\.<\/li>/);
  assert.match(confirm(html), /disabled/);
  e.click("data-calgo");
  assert.equal(e.calls.length, 1);
});

test("the calendar changed while looking (409): the new plan is shown and must be confirmed again", async () => {
  const e = edits();
  e.H.cal.open(ADD(), "My film", "library");
  await settle();
  e.answers.push(ok(FIX.stale, 409));
  e.click("data-calgo");
  await settle();
  const html = e.html();
  assert.notEqual(e.st.cal, null);
  assert.match(html, /This changed while you were looking/);
  assert.match(html, /Another film/);
  assert.match(confirm(html), />Confirm the new plan</);
  e.answers.push(ok({ ...FIX.stale, stale: false, applied: true }));
  e.click("data-calgo");
  assert.equal(e.calls[2].body.rev, FIX.stale.rev);
  await settle();
  assert.equal(e.st.cal, null);
});

test("errors keep what was chosen: a lost connection, a failed save, and a late answer to an older question", async () => {
  const e = edits();
  e.answers.push(ok(FIX.taken));
  e.H.cal.open(ADD(), "My film", "library");
  await settle();
  e.answers.push("fail");
  e.change("calout", "second.mp4|auto");
  await settle();
  assert.match(e.html(), /No connection\. Try again\./);
  assert.match(e.html(), /value="second\.mp4\|auto" checked/);
  assert.equal(e.st.cal.req.day, DAY);
  /* an apply that never reports back says nothing was confirmed */
  e.answers.push(ok(FIX.replacement));
  e.change("calout", "second.mp4|auto");
  await settle();
  e.answers.push("fail");
  e.click("data-calgo");
  await settle();
  assert.match(e.html(), /Nothing was confirmed: check the calendar before trying again/);
  assert.notEqual(e.st.cal, null);
  /* a slow answer for a day no longer chosen is dropped */
  let late; e.answers.push(new Promise((r) => (late = r)));
  e.click("data-calday", "2026-12-16");
  e.answers.push(ok({ ...FIX.plain, summary: "Schedule My film on 17 December?" }));
  e.click("data-calday", "2026-12-17");
  await settle();
  late(ok({ ...FIX.plain, summary: "WRONG DAY" }));
  await settle();
  assert.match(e.html(), /17 December/);
  assert.doesNotMatch(e.html(), /WRONG DAY/);
  /* Escape closes it and a late answer does not reopen it */
  e.fire("keydown", { key: "Escape" });
  assert.equal(e.st.cal, null);
  assert.equal(e.html(), "");
});

test("changing the day asks again and clears the earlier choice; invalid dates and past dates are never sent", async () => {
  const e = edits();
  e.answers.push(ok(FIX.taken));
  e.H.cal.open(ADD(), "My film", "library");
  await settle();
  e.change("calout", "second.mp4|auto");
  await settle();
  e.change("data-caldate", "2026-12-22");
  assert.deepEqual(e.calls.at(-1).body, { op: "add", edit: "mine.mp4", day: "2026-12-22", accounts: ["tiktok:test"], coverSec: 1.5 });
  const n = e.calls.length;
  for (const bad of ["", "2026-12-13", "2027-02-29", "20/12/2026"]) e.change("data-caldate", bad);
  assert.equal(e.calls.length, n);
  assert.match(e.html(), /Choose today or a later date/);
  assert.equal(e.H.cal.dayOk(shift(TODAY, 180)), true);
});

test("everything from the server or the Library is escaped", async () => {
  const e = edits();
  const bad = '<img src=x onerror=1>"';
  e.answers.push(ok({ ...FIX.replacement, summary: bad, warnings: [bad], locked: [{ edit: bad, title: bad, app: bad, reason: bad }], holds: [{ edit: bad, reason: bad }], youtube: [{ title: bad, follows: DAY }],
    displaced: [{ edit: bad, title: bad, choices: ["auto", "day"], autoDay: DAY }], changes: [{ edit: bad, title: bad, app: bad, account: bad, from: { day: DAY, at: bad }, to: { day: DAY, at: bad }, kind: bad }] }));
  e.H.cal.open({ ...ADD(), edit: bad }, bad, "library");
  await settle();
  assert.doesNotMatch(e.html(), /<img|onerror=1>"/);
});

test("the calendar offers the move only on a waiting HQ post, and never in the sample", () => {
  const row = (o) => ({ id: "r1", kind: "post", hq: true, account: "tiktok:made_up", platform: "tiktok", day: DAY, at: Date.parse(DAY + "T12:00:00Z"), status: "scheduled", label: "Clip", edit: "mine.mp4", ...o });
  const e = edits();
  assert.equal(e.H.cal.movable(row()), true);
  for (const o of [{ status: "in_progress" }, { status: "posted" }, { status: "being_fixed" }, { frozen: true }, { postNow: true }, { hq: false }, { edit: "" }, { kind: "story" }, { kind: "youtube" }]) assert.equal(e.H.cal.movable(row(o)), false, JSON.stringify(o));
  const li = e.H.schedRowHtml(row(), false);
  assert.match(li, /data-calmove="mine\.mp4" data-calfrom="2026-12-20" data-caltitle="Clip">Move video to another day</);
  assert.doesNotMatch(e.H.schedRowHtml(row({ status: "posted" }), false), /data-calmove/);
  e.st.farm.accounts = [{ id: "tiktok:made_up", platform: "tiktok", handle: "made_up", label: "@made_up (TikTok)", status: "posting", phone: "p1" }];
  e.st.farm.schedule = [row()]; e.st.fsDay = DAY; e.st.fsView = "week";
  const cal = e.H.schedHtml(e.st.farm);
  assert.match(cal, /<details class="cs-event pl-tiktok" data-csevent="r1" draggable="true" data-caldrag="mine\.mp4" data-caltitle="Clip"/);
  /* 26 Dec 2026 (HQ is Farm only): the Library is stored; a day offers only an upload */
  assert.match(cal, /<div class="cal-add"><button type="button" data-calupload="2026-12-20">Upload your own video</);
  assert.doesNotMatch(cal, /data-caladd|Add a Library video/);
  for (const o of [{ sample: true }, { me: { owner: false } }]) {
    const s = edits(o);
    s.st.farm.accounts = e.st.farm.accounts; s.st.farm.schedule = [row()]; s.st.fsDay = DAY; s.st.fsView = "week";
    assert.doesNotMatch(s.H.schedHtml(s.st.farm), /data-calmove|draggable/);
    assert.doesNotMatch(s.H.schedRowHtml(row(), false), /data-calmove/);
  }
  assert.doesNotMatch(edits({ sample: true }).H.schedHtml({ ...e.st.farm }), /data-calupload/);
});

test("a booking further out than the 14-day list keeps its own day in the old move form", () => {
  const e = edits(), far = shift(TODAY, 30);
  e.st.fMove = "r1";
  const li = e.H.schedRowHtml({ id: "r1", kind: "post", hq: true, account: "tiktok:made_up", day: far, at: Date.parse(far + "T12:00:00Z"), status: "scheduled", edit: "mine.mp4" }, false);
  assert.match(li, new RegExp('<option value="' + far + '" selected>'));
  assert.equal((li.match(/ selected>/g) || []).length, 1);
});

test("the Library previews a chosen day and requires confirmation for an immediate post", () => {
  assert.match(JS, /if \(ab\.day && calMay\(\)\) \{ state\.autoMsg = null; calAsk\(\{ op: "add", edit: eid, day: ab\.day, accounts: on0, coverSec: ab\.coverSec, captionVersion:ab\.captionVersion \}/);
  const action = JS.slice(JS.indexOf('if (t.hasAttribute("data-fmauto"))'), JS.indexOf('if (t.hasAttribute("data-fmphoto"))'));
  assert.ok(action.indexOf('if (ab.day && calMay())') > 0);
  assert.match(action, /if \(ab\.now\) \{\s*nowAsk\([\s\S]*?ab\.nowTargets = targets;[\s\S]*?sendCard\(eid, ab\);[\s\S]*?return;\s*\}/);
  assert.ok(action.indexOf('if (ab.day && calMay())') < action.lastIndexOf('sendCard(eid, ab)'));
  assert.equal(JS.match(/post\("farm\/autopost", ab\)/g).length, 1);
  assert.match(JS, /if \(ad === "now"\) ab\.now = true; else if \(ad\) ab\.day = ad;/);
  assert.match(JS, /if \(state\.cal \|\| state\.fArm/);
});

test("the styles sit at the end of the stylesheet, scoped, with phone and desktop layouts and 44px targets", () => {
  const at = CSS.indexOf("/* ---- Calendar actions (14 Dec 2026)");
  assert.ok(at > 0);
  /* 15 Dec 2026: the suite's own block follows this one (tests/hq-suite-dec15.test.mjs checks it); this block still ends at it */
  const next = CSS.indexOf("/* Suite (15 Dec 2026)", at);
  const block = CSS.slice(CSS.indexOf("*/", at) + 2, next > 0 ? next : undefined).trim();
  assert.ok(next > 0 ? CSS.indexOf(block) + block.length <= next : CSS.trim().endsWith(block));
  const rules = block.replace(/@media[^{]*\{((?:[^{}]*\{[^}]*\})*)\}/g, "$1").split("}").map((r) => r.trim()).filter(Boolean);
  assert.ok(rules.length > 40);
  for (const r of rules) assert.match(r, /^(\.cal-sheet|#editsBody \.(cal-add|cal-over|cs-event\[draggable=true\]))/, r);
  assert.doesNotMatch(block, /url\(|@import|!important/);
  assert.match(block, /@media \(min-width:720px\)/);
  assert.match(block, /\.cal-sheet footer button\{[^}]*min-height:48px/);
  assert.match(block, /\.cal-sheet \.cal-opt\{[^}]*min-height:44px/);
  assert.match(block, /\.cal-sheet input\[type=date\]\{[^}]*min-height:44px[^}]*font-size:16px/);
});

test("A scheduler can use New post without Library, move or replacement controls",async()=>{
  const e=edits({me:{owner:false,role:"admin"}});
  e.st.farm.canScheduleOwn=true;
  const req={...ADD(),pair:{page:"example"},time:"19:35"};
  assert.equal(e.H.cal.may(),false);
  assert.equal(e.H.cal.open(req,"Test","library"),false);
  assert.equal(e.H.cal.open({...req,op:"move"},"Test","composer"),false);
  e.answers.push(ok(FIX.taken));
  assert.equal(e.H.cal.open(req,"Test","composer"),true);
  await settle();
  assert.match(e.html(),/another time or day/i);
  assert.doesNotMatch(e.html(),/Choose what moves|name="calout"/);
  assert.equal(e.calls.length,1);
  const sample=edits({sample:true,me:{owner:false}});
  sample.st.farm.canScheduleOwn=true;
  assert.equal(sample.H.cal.open(req,"Test","composer"),false);
});

test("Calendar openings recheck a selected time or automatic next day without applying or moving anything",async()=>{
  for(const owner of [true,false])for(const choice of ["08:15",""]){
    const e=edits({me:{owner}});
    e.st.farm.canScheduleOwn=true;
    const req={...ADD(),pair:{page:"demo",channelId:"demo"},time:"23:21",captionVersion:"draft"};
    const availability={requested:DAY,day:shift(DAY,1),reason:"Instagram has reached its daily limit.",times:[["08:15","08:45"],["18:00","18:30"]]};
    e.answers.push(ok({...FIX.taken,availability}));
    assert.ok(e.H.cal.open(req,"My video","composer"));
    await settle();
    assert.match(e.html(),/Let HQ choose/);
    assert.match(e.html(),/Instagram has reached its daily limit/);
    assert.match(e.html(),/data-slot="08:15"/);
    assert.match(confirm(e.html()),/disabled/);
    e.click("data-slot","03:15");
    assert.equal(e.calls.length,1);
    e.click("data-slot",choice);
    await settle();
    assert.equal(e.calls.length,2);
    assert.match(e.calls[1].url,/calendar\/plan$/);
    assert.equal(e.calls[1].body.day,availability.day);
    assert.equal(e.calls[1].body.time,choice||undefined);
    assert.equal(e.calls[1].body.out,undefined);
    assert.equal(e.calls[1].body.captionVersion,"draft");
  }
});

test("Calendar review offers a real alternative without directing the uploader to an absent time input",async()=>{
  const e=edits();
  const availability={requested:DAY,day:DAY,reason:"",times:[["08:00","08:30"],["18:00","18:30"]]};
  e.answers.push(ok({...FIX.locked,availability}));
  e.H.cal.open({...ADD(),pair:{page:"demo",channelId:"demo"},time:"23:21"},"My video","composer");
  await settle();
  assert.match(e.html(),/23:21 is unavailable/);
  assert.doesNotMatch(e.html(),/type a different minute/);
  assert.match(e.html(),/Let HQ choose/);
  e.click("data-slot","18:00");
  await settle();
  assert.equal(e.calls.at(-1).body.time,"18:00");
  assert.equal(e.calls.at(-1).body.day,DAY);
  assert.equal(e.calls.some(x=>x.url.endsWith("/apply")),false);
});
