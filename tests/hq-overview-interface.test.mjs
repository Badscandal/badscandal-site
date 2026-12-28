// Render the live front end with a synthetic report and a controlled clock.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const NOW = Date.parse("2030-01-01T10:00:00Z");
const TT = "tiktok:demo";
function page() {
  let now = NOW;
  const timers = new Map(), selectors = new Map(), listeners = {};
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const document = {
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    querySelectorAll: selector => selectors.get(selector) || [],
    querySelector: () => null, getElementById: () => null
  };
  const window = {
    HQ: { me: { owner: true }, postJSON() { assert.fail("Rendering must not send commands"); } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", data: () => null },
    localStorage: { getItem: () => null, setItem() {} }, addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} })
  };
  const ctx = vm.createContext({ window, document, navigator: {}, location: { search: "" },
    localStorage: window.localStorage, Date: Clock, setTimeout() {}, clearTimeout() {},
    setInterval(fn, ms) { timers.set(ms, fn); return ms; }, clearInterval(ms) { timers.delete(ms); } });
  for (const file of ["hq-lib", "hq-edits"]) {
    vm.runInContext(readFileSync(new URL("../js/" + file + ".js", import.meta.url), "utf8"), ctx);
    window.HQLib ??= ctx.HQLib;
  }
  const E = window.HQEdits, state = E.state();
  state.sub = "home";
  state.setup = { pages: [] };
  state.farm = {
    now, lastSync: now, online: true, timezone: "Europe/Dublin", schedule: [], phones: [],
    accounts: [{ id: TT, platform: "tiktok", label: "@demo (TikTok)", handle: "demo", enabled: true, status: "posting" }]
  };
  function open(key) {
    for (const listener of listeners.toggle) listener({ target: { open: true, getAttribute: name => name === "data-fold" ? key : null } });
  }
  return { E, state, farm: state.farm, window, hq: window.HQ, timers, selectors, advance(ms) { now += ms; }, open };
}

test("Home puts one permitted upload action with Coming up and preserves open days across refreshes", () => {
  const { E, hq, farm, open } = page();
  farm.accounts[0].openDay = "2030-01-05";
  farm.accounts.push({ ...farm.accounts[0], id: "instagram:demo", platform: "instagram", openDay: "2030-01-02" });
  const html = E.homeLiveHtml();
  assert.match(html, /Coming up<\/h2><button [^>]+data-calupload="2030-01-01">\+ New post/);
  assert.equal(html.match(/data-calupload=/g).length, 1);
  assert.doesNotMatch(html, /hmpost/);
  assert.match(html, /data-fold="open-days"><summary>First open day <small>Wed 2 Jan · By account/);
  assert.match(html, /@demo · Instagram[\s\S]*1 day covered[\s\S]*@demo · TikTok[\s\S]*4 days covered/);
  assert.equal(farm.accounts[0].id, TT);
  open("open-days");
  assert.match(E.homeLiveHtml(), /data-fold="open-days" open/);
  hq.me.owner = false;
  assert.doesNotMatch(E.homeLiveHtml(), /data-calupload=/);
  farm.canScheduleOwn = true;
  assert.match(E.homeLiveHtml(), /data-calupload=/);
  hq.sample = true;
  assert.doesNotMatch(E.homeLiveHtml(), /data-calupload=/);
});

test("An unavailable schedule is distinct from an empty one", () => {
  const { E, state } = page();
  assert.match(E.homeLiveHtml(), /Nothing on the schedule/);
  state.farm = null;
  assert.match(E.homeLiveHtml(), /Loading schedule/);
  state.farm = { error: "Could not load report" };
  assert.match(E.homeLiveHtml(), /Schedule unavailable/);
  assert.doesNotMatch(E.homeLiveHtml(), /Nothing on the schedule/);
});

function immediate(extra = {}) {
  return { account: TT, id: "one", platform: "tiktok", kind: "post", at: NOW + 90000, status: "scheduled", postNow: { at: NOW }, ...extra };
}

test("Post now reports do not count as profile matches or fill Coming up twice", () => {
  const { E, farm } = page();
  farm.schedule = [immediate(), ...[1,2,3,4].map(i => immediate({ id: String(i), at: NOW + i * 3600000, postNow: null }))];
  const html = E.homeLiveHtml();
  assert.equal(html.match(/data-home-cd=/g).length, 1);
  assert.equal(html.match(/data-cd=/g).length, 4);
  assert.match(html, /today 14:00/);
  for (const [extra, expected] of [
    [{ status: "posted" }, /Phone reported/],
    [{ status: "reported" }, /Phone reported/],
    [{ status: "verified" }, /Profile matched/],
    [{ status: "posted", verified: "verified" }, /Profile matched/],
    [{ status: "posted", verified: "unknown" }, /Not confirmed.*Check the profile before any retry/],
    [{ status: "not_visible" }, /Not confirmed/],
    [{ status: "posted", removed: "archive" }, /Archived/]
  ]) {
    farm.schedule = [immediate(extra)];
    const home = E.homeLiveHtml();
    assert.match(home, expected);
    if (extra.status !== "verified" && extra.verified !== "verified") assert.doesNotMatch(home, /Profile matched|✓ Posted/);
  }
  farm.schedule = [immediate({ status: "cancelled" })];
  assert.doesNotMatch(E.homeLiveHtml(), /Posting now|Cancelled/);
});

test("The Home seconds timer cannot overwrite ordinary Calendar or Activity countdowns", () => {
  const { E, farm, timers, selectors, advance } = page();
  farm.schedule = [immediate()];
  assert.match(E.homeLiveHtml(), /role="timer" aria-live="off" data-home-cd="\d+">starts in 1:30/);
  const seconds = { getAttribute: key => key === "data-home-cd" ? NOW + 90000 : null };
  const minutes = { getAttribute: key => key === "data-cd" ? NOW + 3600000 : null };
  selectors.set("[data-home-cd]", [seconds]);
  selectors.set("[data-cd]", [minutes]);
  selectors.set("#editsBody [data-cd]", [minutes]);
  advance(1000);
  timers.get(1000)();
  assert.equal(seconds.textContent, "starts in 1:29");
  assert.equal(minutes.textContent, undefined);
  timers.get(20000)();
  assert.equal(minutes.textContent, "in 1 h");
  assert.equal(seconds.textContent, "starts in 1:29");
  advance(90000);
  timers.get(1000)();
  assert.equal(seconds.textContent, "Waiting for the phone");
  selectors.delete("[data-home-cd]");
  timers.get(1000)();
  assert.equal(timers.has(1000), false);
  assert.equal(timers.has(20000), true);
});

test("Accounts retains an active filter and accessible status when a platform disappears", () => {
  const { E, state, farm } = page();
  state.alTab = "instagram";
  farm.accounts[0].needs = "Check the account";
  const html = E.accountsListHtml(farm);
  assert.match(html, /data-alpl="all" aria-pressed="true"/);
  assert.match(html, /data-fmacc="tiktok:demo"/);
  const refs = html.match(/class="acmain"[^>]+aria-describedby="([^"]+)"/)[1].split(" ");
  assert.ok(refs.some(key => key.endsWith("-needs")));
  for (const id of refs) assert.equal(html.split('id="' + id + '"').length, 2);
  assert.doesNotMatch(html, /The phones post TikTok|The phones handle TikTok/);
  farm.youtube = { channels: ["a", "b"].map(handle => ({ id: "youtube:" + handle, handle })) };
  const summary = E.channelSummaryHtml(farm);
  assert.equal(summary.match(/Shorts wait/g).length, 1);
  assert.equal(summary.match(/data-fmacc="youtube:/g).length, 2);
});

test("Account activity and schedule stay one tap away while results tables are optional", () => {
  const { E, state, farm, open } = page();
  state.facc = TT;
  const post = immediate({ hq: true, at: NOW - 600000, status: "verified", stats: { views: 27 } });
  farm.schedule = [post];
  const detail = () => E.accountPageHtml({ account: farm.accounts[0], posts: [post] });
  const html = detail();
  for (const tab of ["activity", "schedule"]) assert.equal(html.split('data-actab="' + tab + '"').length, 2);
  assert.match(html, /data-fold="post-results-tiktok:demo"><summary>Results by post/);
  open("post-results-" + TT);
  assert.match(detail(), /data-fold="post-results-tiktok:demo" open/);
  assert.match(E.videosHtml(farm), /27 views[\s\S]*data-fold="all-video-results"><summary>Results by video/);
  open("all-video-results");
  assert.match(E.videosHtml(farm), /data-fold="all-video-results" open/);
});

test("Activity falls back to All if the old filter would hide every event or upcoming post", () => {
  const { E, state } = page();
  state.actF = "checks";
  const next = E.activityHtml([], { rows: [immediate()] });
  assert.match(next, /Starting/);
  assert.doesNotMatch(next, /Nothing yet|Nothing of that kind/);
  const feed = E.activityHtml([], { rows: [immediate({ status: "posted", at: NOW - 1000 })] });
  assert.match(feed, /data-actf="all" aria-pressed="true"/);
  assert.match(feed, /Phone reported/);
  assert.doesNotMatch(feed, /s-ok|>Posted</);
  const post = verified => E.activityHtml([], { rows: [immediate({ status: "posted", at: NOW - 1000, verified })] });
  assert.match(post("unknown"), /s-warn">Needs check/);
  assert.match(post("verified"), /s-ok">Verified/);
  const check = E.activityHtml([], { rows: [immediate({ status: "being_fixed" })] });
  assert.match(check, /Unknown · check manually/);
  assert.doesNotMatch(check, /Posting now/);
});

test("Phones puts the next date and schedule above slots and preserves distinct model information", () => {
  const { E, farm } = page();
  farm.phones = [
    { udid: "p1", name: "Desk", model: "iPhone 13", online: true, busy: { kind: "warm" }, accounts: [TT], next: { kind: "post", account: TT, at: NOW + 86400000 } },
    { udid: "p2", model: "iPhone 14", online: false }
  ];
  const before = structuredClone(farm);
  const html = E.phonesListHtml(farm);
  assert.match(html, /1 of 2 iPhones online/);
  assert.match(html, /Slot counts include offline phones/);
  assert.match(html, /<h2>Desk<\/h2><p class="dmeta">iPhone 13/);
  assert.match(html, /<h2>iPhone 14<\/h2>/);
  assert.match(html, /<span>Next<\/span>Post · @demo \(TikTok\) · Wed 2 Jan 10:00[\s\S]*aria-label="View phone schedule for Desk"[\s\S]*class="cs-slots"/);
  assert.doesNotMatch(html, /Invalid Date|since NaN/);
  assert.deepEqual(farm, before);
  assert.match(E.phonesListHtml({ ...farm, online: false }), /Last report · 1 of 2 iPhones online/);
  assert.match(E.phonesListHtml({ ...farm, phones: [farm.phones[1]] }), /1 iPhone offline/);
  assert.doesNotMatch(E.phoneCard({ name: "Blue iPhone 13", model: "iPhone13" }, farm), /<p class="dmeta">iPhone13/);
});

test("Phone and account badges respect posting off and an unconfirmed post never counts as done", () => {
  const { E, farm } = page();
  farm.phones = [{ udid: "p1", model: "iPhone 13", online: true, accounts: [TT] }];
  Object.assign(farm.accounts[0], { phone:"p1", posting:{ on:false } });
  farm.schedule = [{ id:"reported", kind:"post", status:"posted", verified:"unknown", at:NOW-60000, account:TT }];
  const before = structuredClone(farm);
  const phone = E.phonesListHtml(farm);
  assert.match(phone, /1 post to verify/);
  assert.doesNotMatch(phone, /1 done/);
  for (const html of [phone, E.accountsListHtml(farm)]) {
    assert.match(html, /Posting is off/);
    assert.doesNotMatch(html, /s-ok">Posting/);
  }
  assert.deepEqual(farm, before);
});

test("Phone totals separate a report, a confirmed post and an upload waiting for its public time", () => {
  const { E, farm } = page();
  const channel = "youtube:demo";
  farm.phones = [{ udid:"phone", name:"Desk", accounts:[TT,channel], online:true }];
  farm.schedule = [
    immediate({ id:"report", status:"posted", at:NOW-60000 }),
    immediate({ id:"match", status:"posted", verified:"verified", at:NOW-3600000 }),
    immediate({ id:"future", account:channel, kind:"youtube", status:"posted", at:NOW+3600000 })
  ];
  assert.match(E.phonesListHtml(farm), /Today<\/span>1 done · 1 reported by phone · 1 still to come/);
  farm.accounts[0].posting = { on:false };
  farm.schedule.push(immediate({ id:"later", postNow:null }));
  const accounts = E.accountsListHtml(farm);
  assert.match(accounts, /Posting is off/);
  assert.match(accounts, /Booked today 10:01/);
  assert.doesNotMatch(accounts, /Next: post/);
});

test("The Calendar shows linked channels once per device and clears an unavailable platform", () => {
  const { E, farm, state } = page();
  const channel = { id:"youtube:demo", handle:"demo", label:"@demo (YouTube)", phone:"p1", platform:"youtube" };
  farm.phones = [{ udid:"p1", name:"Desk", accounts:[TT] }];
  farm.accounts.push(channel);
  farm.youtube = { channels:[channel], rows:[] };
  state.csPhone = "p1";
  state.fsPlatform = "youtube";
  const html = E.schedHtml(farm);
  assert.match(html, /data-csplat="youtube" aria-pressed="true"/);
  assert.equal(html.match(/<option value="youtube:demo"/g)?.length, 1);
  farm.accounts.pop();
  assert.doesNotMatch(E.schedHtml(farm), /data-csplat="youtube"/);
  assert.equal(state.fsPlatform, "");
});

test("Search opens only an allowed, blank composer using the selected date on Calendar", () => {
  const { E, farm, state, window, hq } = page();
  const opened = [];
  hq.me.name = "Demo";
  window.HQCalendar = { open(host, options) { opened.push(options); } };
  state.fsDay = "2030-01-03";
  E.openUpload("draft");
  assert.equal(opened[0].day, "2030-01-01");
  state.sub = "sched";
  E.openUpload("ready");
  assert.equal(opened[1].day, state.fsDay);
  state.fsDay = "2029-12-31";
  E.openUpload("upload");
  assert.equal(opened[2].day, "2030-01-01");
  E.openUpload("invalid");
  state.farmStale = true;
  E.openUpload("upload");
  state.farmStale = false;
  hq.me.owner = false;
  E.openUpload("draft");
  farm.canScheduleOwn = true;
  assert.equal(E.canOpenUpload(), true);
  hq.sample = true;
  E.openUpload("ready");
  hq.sample = false;
  window.HQWorkspace.current = () => "badscandal";
  E.openUpload("ready");
  assert.deepEqual(opened.map(x => x.tab), ["draft", "ready", "upload"]);
  assert.ok(opened.every(x => x.files.length === 0 && !x.time));
});
