/* A YouTube channel on a farm phone, on screen (23 Dec 2026, js/hq-edits.js). What it pins: only the owner can move a
   channel; the button sends the channel and phone chosen; a phone-run channel is shown and ticked like the niche's
   other phone accounts, with no word about the Mac. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const NOW = Date.now(), TT = "tiktok:made_up_a", IG = "instagram:made_up_b", YT = "youtube:made-up-c", PG = "pgmadeup0001";
function page() {
  const on = {}, posts = [], fields = {};
  const doc = { addEventListener(k, f) { (on[k] ??= []).push(f); }, getElementById: (id) => (id in fields ? { value: fields[id] } : null), querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { getJSON: () => new Promise(() => {}), postJSON: (u, b) => { posts.push([u, b]); return new Promise(() => {}); }, me: { name: "Luke", role: "admin", owner: true } },
    HQWorkspace: { current: () => "farm", mode: () => "accounts", select() {}, data: () => null } };
  const ctx = { window: win, document: doc, navigator: {}, location: { search: "" }, localStorage: { getItem: () => null, setItem() {} },
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, console, Intl, Date };
  win.localStorage = ctx.localStorage;
  vm.createContext(ctx);
  vm.runInContext(read("js/hq-lib.js"), ctx); win.HQLib = win.HQLib || ctx.HQLib;
  vm.runInContext(read("js/hq-report.js"), ctx); vm.runInContext(read("js/hq-edits.js"), ctx);
  const tap = (attr) => { const t = { hasAttribute: (k) => k in attr, getAttribute: (k) => attr[k] ?? null, closest: (q) => q === "#editsBody" || Object.keys(attr).some((k) => q.includes("[" + k + "]")) ? t : null }; for (const f of on.click) f({ target: t, preventDefault() {}, stopPropagation() {} }); };
  return { H: win.HQEdits, st: win.HQEdits.state(), tap, posts, fields };
}
const acc = (id, o = {}) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], label: "@" + id.split(":")[1], page: PG, phone: "p1", status: "posting", enabled: true, heard: NOW, posting: { on: true, posts: 2, everyDays: 7 }, health: { at: NOW - 3600000, status: "ok", text: "No restrictions." }, ...o });
const farm = (o = {}) => ({ now: NOW, timezone: "UTC", online: true, lastSync: NOW - 40000, canManageStudio: true, phones: [{ udid: "p1", name: "Made up iPhone", online: true, accounts: [TT, IG] }], accounts: [acc(TT), acc(IG)], schedule: [], activity: [], needs: [], ...o });
const pg = (o = {}) => ({ id: PG, name: "x", family: "movie", styles: ["movie"], tiktok: "made_up_a", instagram: "made_up_b", youtube: "old-one", retired: false, access: {}, warming: [], ...o });
function open(p, f, facc, tab = "overview") { p.st.setup = { pages: [f.pg] }; p.st.posts = { pages: [f.pg] }; p.st.farm = f.farm; p.st.sub = "farm"; p.st.facc = facc; p.st.acTab = tab; return p.H.accountPageHtml(f.farm.accounts.find((a) => a.id === facc) ? { account: f.farm.accounts.find((a) => a.id === facc), schedule: [], activity: [], posts: [] } : null); }

test("the owner chooses the channel and the iPhone; the niche's own phone is offered first", () => {
  const p = page(), h = open(p, { pg: pg(), farm: farm() }, "youtube:old-one");
  assert.match(h, /Run it on an iPhone/);
  // 24 Dec 2026. A former API handle can differ from the channel now signed in on the phone.
  assert.match(h, /id="ytpHandle"[^>]*value=""/);
  assert.match(h, /<option value="p1" selected>Made up iPhone/);
  p.fields.ytpPhone="p1";
  p.tap({ "data-ytphone": "on" });
  assert.equal(p.posts.length, 0, "a selected phone alone cannot submit an earlier handle");
  Object.assign(p.fields, { ytpHandle: "@Made-Up-C", ytpPhone: "p1" });
  p.tap({ "data-ytphone": "on" });
  assert.equal(p.posts.length, 1);
  assert.match(p.posts[0][0], /accounts\/youtube-phone$/);
  assert.deepEqual({ ...p.posts[0][1] }, { page: PG, phone: "p1", handle: "made-up-c" });
});

test("anyone else, and the channels never run on a phone, get no such card", () => {
  const p = page();
  assert.doesNotMatch(open(p, { pg: pg(), farm: farm({ canManageStudio: false }) }, "youtube:old-one"), /Run it on an iPhone/);
  assert.doesNotMatch(open(p, { pg: pg({ youtube: "badscandal" }), farm: farm() }, "youtube:badscandal"), /Run it on an iPhone/);
});

test("on a phone it reads like the other phone accounts, and comes off through its own route", () => {
  const p = page(), f = { pg: pg({ youtube: "made-up-c", youtubePhone: true }), farm: farm({ accounts: [acc(TT), acc(IG), acc(YT, { status: "warming", warmDay: 2, warmDaysNeeded: 7 })] }) };
  const h = open(p, f, YT);
  assert.match(h, /Warming up · day 2 of 7/); assert.match(h, /iPhone farm · Made up iPhone/);
  assert.doesNotMatch(h, /Mac mini|YouTube API|Run it on an iPhone/);
  const set = open(p, f, YT, "settings");
  assert.match(set, /data-ytphone="off"/); assert.doesNotMatch(set, /data-acfarm="off"|through the API/);
  p.tap({ "data-ytphone": "off" });
  assert.deepEqual({ ...p.posts[0][1] }, { page: PG, phone: "" });
});

test("scheduling ticks TikTok, Instagram and the phone's YouTube, in that order; a Mac channel stays a line of text", () => {
  const p = page(), it = { id: "touchme__movie-flow__test1234", family: "movie", style: "movie-flow", state: "ready" };
  const three = farm({ accounts: [acc(YT), acc(IG), acc(TT)] });
  open(p, { pg: pg({ youtube: "made-up-c", youtubePhone: true }), farm: three }, "");
  const list = p.H.schedAccounts(it);
  assert.deepEqual([...list.map((r) => r.id)], [TT, IG, YT]);
  assert.deepEqual([...p.H.tickedFor(it, list)], [TT, IG, YT]);
  assert.doesNotMatch(p.H.tickHtml(it, list, p.st.posts.pages), /Mac posts|YouTube connection/);
  open(p, { pg: pg({ macShorts: "public" }), farm: farm() }, "");
  const two = p.H.schedAccounts(it);
  assert.deepEqual([...two.map((r) => r.id)], [TT, IG]);
  assert.match(p.H.tickHtml(it, two, p.st.posts.pages), /The Mac posts it on YouTube/);
});

test("New post: a phone-run group needs no Mac, books its YouTube once it is posting, and says so while it isn't", () => {
  const p = page(), run = (o) => { open(p, { pg: pg({ youtube: "made-up-c", youtubePhone: true }), farm: farm({ accounts: [acc(TT), acc(IG), acc(YT, o)] }) }, ""); return p.H.plannerPairs({ family: "movie", hers: false }); };
  let [x] = run({});
  assert.equal(x.available, true); assert.equal(x.yt.id, YT);
  assert.deepEqual({ ...x.pair }, { page: PG, source: TT, handle: "made-up-c", phone: true });
  assert.match(p.H.plannerRoute(x, false, ""), /YouTube<\/b> @made-up-c[\s\S]*All on the phone/);
  const key = x.key;
  [x] = run({ status: "warming", warmDay: 2 });
  assert.equal(x.available, true); assert.equal(x.yt, null); assert.notEqual(x.key, key, "a group chosen earlier is chosen again");
  assert.match(p.H.plannerRoute(x, false, ""), /isn't posting yet, so this video won't go there/);
});

test("a channel on a phone offers nothing the farm can't do there; TikTok keeps it all", () => {
  const p = page(), f = { pg: pg({ youtube: "made-up-c", youtubePhone: true }), farm: farm({ accounts: [acc(TT), acc(IG), acc(YT)] }) };
  p.st.fPanel = "story";
  const never = /data-fmpanel=|data-fmstoryform|data-fmfollow=|data-fmcomments=/;
  assert.doesNotMatch(open(p, f, YT), never);
  const set = open(p, f, YT, "settings");
  assert.doesNotMatch(set, never); assert.match(set, /data-fmengage=/); assert.match(set, /Allows likes during warm-ups/); assert.match(set, /data-fmsearch=/);
  p.st.fPanel = "";
  assert.match(open(p, f, TT), /data-fmpanel="story"/);
  const tt = open(p, f, TT, "settings");
  assert.match(tt, /data-fmfollow=/); assert.match(tt, /data-fmcomments=/); assert.match(tt, /Follows and comments also need/);
});

test("Accounts distinguishes assigned API channels from those awaiting a phone",()=>{
  const p=page(),c={id:"youtube:old-one",page:PG,handle:"old-one",delivery:"setup",light:{}};
  const data={pg:pg(),farm:farm({youtube:{channels:[c],rows:[]}})};
  const h=open(p,data,c.id);
  assert.match(h,/Choose an iPhone/);
  assert.match(h,/id="ytpHandle"[^>]*value=""/);
  assert.match(h,/Run YouTube on this iPhone/);
  assert.doesNotMatch(h,/YouTube API|Mac mini|data-studioroute|data-acpost/);
  assert.doesNotMatch(open(p,data,c.id,"settings"),/through the API/);
  Object.assign(c,{delivery:"api",api:"check",studio:{paused:false,scheduled:0,channelId:"UC"+"z".repeat(22)}});
  const api=open(p,data,c.id);
  assert.match(api,/YouTube API/);
  assert.doesNotMatch(api,/Run it on an iPhone|data-ytphone/);
  assert.match(open(p,data,c.id,"settings"),/through the API/);
});

test("phone setup is visible but cannot book, and the API count excludes phone channels",()=>{
  const p=page(),channels=[{id:"youtube:old-one",page:PG,handle:"old-one",delivery:"setup",light:{}},
    ...["sample_a","sample_b"].map((handle,i)=>({id:"youtube:"+handle,handle,page:"pgextra"+i,delivery:"api",api:"ready",studio:{},light:{}}))];
  const f=farm({youtube:{channels,rows:[]}});
  open(p,{pg:pg(),farm:f},"");
  const list=p.H.accountsListHtml(f);
  assert.match(list,/2 of 2 channels connected to the API/);
  const [x]=p.H.plannerPairs({family:"movie",hers:false});
  assert.equal(x.available,false);
  assert.match(x.issue,/Choose an iPhone/);
  assert.doesNotMatch(p.H.plannerRoute(x,false,""),/YouTube API/);
});
