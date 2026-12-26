/* HQ: her photos & videos go to the Female power (English) niche BY DEFAULT (11 Dec 2026). Luke: "the female power niche
   (english) it still doesnt include herself video's her aphotos & videos it just shows us as nothing i don't want to
   change a setting just make it work". A niche gets them when herPhotos === true, or when herPhotos was never set and
   it posts Female power (English) and isn't "Not set yet"; only an explicit herPhotos === false keeps them away. Her
   edits were in the Library all along (the Female power (English) bank): only their card had nothing to press.
   Every name, handle and id is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as B from "../netlify/lib/banks.mjs";
import * as P from "../netlify/lib/posts.mjs";
import * as U from "../netlify/lib/uploads.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const NOW = Date.parse("2026-12-11T18:00:00Z");
const H = 3600000;
const pg = (id, styles, tt, ig, o = {}) => ({ id, family: styles[0], styles, name: "Made-up " + id, tiktok: tt, instagram: ig, youtube: "", warming: [], runBy: "", freq: {}, retired: false, ...o });
const JOURNAL = pg("pgmadeuphd01", ["stock"], "made_up_dtok", "made_up_dgram");
const BLUE = pg("pgmadeupbl01", ["stock"], "made_up_btok", "made_up_bgram", { notSet: true });
const MOVIES = pg("pgmadeupmv02", ["movie"], "made_up_mtok2", "made_up_mgram2");
const rec = (name, o = {}) => ({ name, state: "ready", size: 10, chunks: 1, sha256: "a".repeat(64), song: "loveyou", fileName: "VID_1.mp4", readyAt: NOW - H, presetId: null, ...o });
const HERS1 = rec("loveyou__hj-photo__0a1b2c61", { style: "hj-photo" });
const HERS2 = rec("loveyou__hj-photo__0a1b2c62", { style: "hj-photo" });
async function filled(pages) {
  const store = memoryDesk();
  await store.setJSON(B.PAGES_KEY, pages);
  for (const r of [HERS1, HERS2]) { await store.setJSON("post/" + r.name + ".json", r); await store.set("postpart/" + r.name + "/0", new Uint8Array(10).fill(7)); }
  return store;
}

test("the one rule: on when ticked, or by default for a Female power (English) niche never set; off only when turned off", () => {
  assert.equal(B.getsHers(JOURNAL), true, "never set, posts Female power (English)");
  assert.equal(B.hersByDefault(JOURNAL), true);
  assert.equal(B.getsHers({ ...JOURNAL, herPhotos: false }), false, "turned off");
  assert.equal(B.getsHers({ ...MOVIES, herPhotos: true }), true);
  assert.equal(B.getsHers(MOVIES), false);
  assert.equal(B.getsHers(BLUE), false, "Not set yet gets nothing");
  assert.equal(B.getsHers({ ...JOURNAL, retired: true }), false);
  assert.equal(B.mayTake(JOURNAL, HERS1, "stock", [JOURNAL]), true);
  assert.deepEqual([B.pageOut(JOURNAL).herPhotos, B.pageOut(JOURNAL).herDefault], [true, true]);
});

test("the take, the list and Laura: her two edits go to the Female power (English) niche with nothing to set", async () => {
  const store = await filled([JOURNAL, BLUE, MOVIES]);
  const list = await P.listPosts(store, NOW, {});
  assert.equal(list.hersLine, undefined, "no 'nobody gets these' line");
  assert.equal(list.items.filter((x) => x.hers && x.group === "stock").length, 2, "both are in the Female power (English) bank");
  await assert.rejects(P.take(store, { name: HERS1.name, page: BLUE.id, by: "Luke" }, NOW));
  for (const r of [HERS1, HERS2]) assert.equal((await P.take(store, { name: r.name, page: JOURNAL.id, by: "Luke" }, NOW)).taken.page, JOURNAL.id);
  assert.deepEqual(U.needsChannel([JOURNAL, BLUE, MOVIES]).map((g) => g.group).includes("stock"), true, "Review still waits for a confirmed YouTube, as before");
});

test("Legacy exclusion stays stored as false and personal edits are refused there", async () => {
  const store = await filled([JOURNAL]);
  const off = await B.setHerPhotos(store, NOW, { id: JOURNAL.id, on: false });
  assert.equal(off.herPhotos, false);
  await assert.rejects(P.take(store, { name: HERS1.name, page: JOURNAL.id, by: "Luke" }, NOW), /never get her photos/);
  const on = await B.setHerPhotos(store, NOW, { id: JOURNAL.id, on: true });
  assert.equal(on.herPhotos, true);
});

/* ---------- the page ---------- */
function page() {
  const m = {};
  const ls = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: { name: "Luke", role: "admin", owner: true }, postJSON: () => Promise.resolve({ s: 200, j: { ok: true } }) },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {}, data: () => null, botCount: () => 0 } };
  const ctx = { window: win, document: doc, localStorage: ls, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: () => new Promise(() => {}), crypto: webcrypto, Uint8Array, Intl, Date };
  win.window = win;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../js/hq-edits.js", import.meta.url), "utf8"), ctx);
  return { H: win.HQEdits, st: win.HQEdits.state() };
}
const ITEM = (o = {}) => ({ id: HERS1.name, fileName: "a.mp4", size: 10, group: "stock", family: "stock", readyAt: NOW - H, title: "Love you", hers: true, ...o });
const POSTS = (pages) => ({ items: [ITEM()], banks: [{ id: "stock", name: "Female power (English)", threshold: 0 }], groups: [{ key: "stock", label: "Female power (English)" }], pages: pages.map(B.pageOut), taken: [] });
const PH = "00000000-MADEUP0000001";
const acc = (id, page) => ({ id, platform: id.split(":")[0], handle: id.split(":")[1], page, phone: PH, enabled: true, paused: false, trackOnly: false, autoPaused: false, needs: "", status: "warming",
  warmDay: 2, warmDaysNeeded: 7, postDay: 0, scheduled: 0, posted: 0, posting: { posts: 1, everyDays: 1 } });
const FARM = () => ({ now: NOW, timezone: "Europe/Dublin", online: true, needs: [], counts: {}, activity: [], schedule: [], phones: [{ udid: PH, name: "Farm 1", online: true, busy: null }],
  accounts: [acc("tiktok:made_up_dtok", JOURNAL.id), acc("instagram:made_up_dgram", JOURNAL.id), acc("tiktok:made_up_btok", BLUE.id), acc("instagram:made_up_bgram", BLUE.id)] });

test("page: her card is the normal Schedule card for the Female power (English) niche: no 'nobody gets these', no pick", () => {
  const { H, st } = page();
  st.farm = FARM();
  st.posts = POSTS([JOURNAL, BLUE, MOVIES]);
  const h = H.postActs(ITEM());
  assert.doesNotMatch(h, /no niche gets these|data-pkpick|Open Accounts/);
  assert.match(h, /data-fmauto=/);
  assert.deepEqual(Array.from(H.schedAccounts(ITEM()), (r) => r.id), ["tiktok:made_up_dtok", "instagram:made_up_dgram"]);
  /* two niches qualify by default: both are offered, as for the stock edits */
  const TWO = pg("pgmadeuptw01", ["stock"], "made_up_wtok", "made_up_wgram");
  st.posts = POSTS([JOURNAL, TWO]);
  st.farm = { ...FARM(), accounts: FARM().accounts.slice(0, 2).concat([acc("tiktok:made_up_wtok", TWO.id), acc("instagram:made_up_wgram", TWO.id)]) };
  assert.deepEqual(Array.from(H.schedAccounts(ITEM()), (r) => r.id).sort(), ["instagram:made_up_dgram", "instagram:made_up_wgram", "tiktok:made_up_dtok", "tiktok:made_up_wtok"]);
  // 19 Dec: Keep the two source permissions separate in storage. Accounts shows one group.
  assert.equal(H.nicheList([B.pageOut(JOURNAL)])[0].name,"Herself Journal");
  assert.equal(H.nicheList([B.pageOut({...JOURNAL,herPhotos:false})])[0].name,"Female power (English)");
});

function calendarGroup(overrides={}) {
  const {H,st}=page();
  const linked={...JOURNAL,youtube:"demo_channel",locked:["stock"],...overrides};
  st.posts=POSTS([linked,MOVIES]);
  st.farm=FARM();
  st.farm.accounts.forEach(a=>a.status="posting");
  st.farm.youtube={channels:[{page:linked.id,source:st.farm.accounts[0].id,handle:linked.youtube,
    studio:{channelId:"UC"+"z".repeat(22)},api:"ready"}]};
  return {H,st,linked};
}

test("Calendar shows one group with personal protection for new files and keeps the original kind for saved drafts",()=>{
  const {H,st}=calendarGroup();
  for(const item of [undefined,ITEM(),ITEM({hers:false,id:"saved-stock"})]){
    const rows=H.plannerPairs(item);
    assert.equal(rows.length,1);
    const [x]=rows;
    assert.equal(x.label,"Herself Journal");
    assert.equal(x.kind,item && !item.hers ? "stock" : "stock-hers");
    assert.ok(x.grouped && x.available);
    assert.equal(x.tt.id,x.pair.source);
    assert.equal(x.ig.set,x.pair.page);
    assert.equal(x.ig.id,st.farm.accounts[1].id);
    assert.match(H.plannerRoute(x,false,""),/Instagram.*made_up_dgram/);
    assert.doesNotMatch(H.plannerRoute(x,false,""),/type="checkbox"|Include Instagram/);
  }
  st.posts.uploadKinds=[{key:"stock-hers",label:"Photo"},{key:"stock",label:"Stock"}];
  assert.equal(H.plannerPairs().length,1,"order of style choices has no effect");
});
test("A missing, paused, remapped or restricted Instagram cannot silently produce a smaller group",()=>{
  const {H,st}=calendarGroup();
  const selected=H.plannerPairs()[0];
  const ig=st.farm.accounts[1];
  for(const patch of [{paused:true},{enabled:false},{status:"restricted"},{trackOnly:true},{page:"pgother"}]){
    st.farm.accounts[1]={...ig,...patch};
    const [x]=H.plannerPairs();
    assert.equal(x.available,false);
    assert.match(x.issue,/Instagram/);
  }
  st.farm.accounts[1]=ig;
  st.posts.pages[0].warming=["instagram"];
  assert.equal(H.plannerPairs()[0].available,false);
  st.posts.pages[0].warming=[];
  st.posts.pages[0].instagram="demo_other";
  st.farm.accounts[1]=acc("instagram:demo_other",JOURNAL.id);
  assert.notEqual(H.plannerPairs()[0].key,selected.key);
  /* 26 Dec 2026: no YouTube API: an old channel row's API state or source changes nothing */
  st.farm.youtube.channels[0].api="check";
  st.farm.youtube.channels[0].source="tiktok:demo_unrelated";
  assert.equal(H.plannerPairs().length,1,"still offered");
});
test("Different accounts stay distinct and a stock-only group cannot take a personal draft",()=>{
  const {H,st}=calendarGroup({herPhotos:false});
  assert.equal(H.plannerPairs(ITEM()).length,0);
  const [sole]=H.plannerPairs();
  assert.equal(sole.kind,"stock");
  assert.equal(sole.grouped,false);
  assert.match(H.plannerRoute(sole,false,""),/Include Instagram/);
  const other=pg("pgotherstock",["stock"],"demo_next","demo_ig",{youtube:"demo_short",locked:["stock"]});
  st.posts.pages.push(B.pageOut(other));
  st.farm.accounts.push(acc("tiktok:demo_next",other.id),acc("instagram:demo_ig",other.id));
  st.farm.youtube.channels.push({page:other.id,source:"tiktok:demo_next",handle:other.youtube,
    studio:{channelId:"UC"+"q".repeat(22)},api:"ready"});
  assert.equal(H.plannerPairs().length,2);
  assert.deepEqual(Array.from(H.plannerPairs(ITEM()),x=>x.pair.page),[other.id]);
  st.posts.pages[1].youtube="demo_other_movies";
  st.farm.accounts.push(acc("tiktok:"+MOVIES.tiktok,MOVIES.id),acc("instagram:"+MOVIES.instagram,MOVIES.id));
  st.farm.youtube.channels.push({page:MOVIES.id,source:"tiktok:"+MOVIES.tiktok,handle:"demo_other_movies",
    studio:{channelId:"UC"+"w".repeat(22)},api:"ready"});
  const [movie]=H.plannerPairs({family:"movie"});
  // 19 Dec: Movie Edits follows the same three-account Calendar rule as Journal.
  assert.equal(movie.grouped,true);
  assert.doesNotMatch(H.plannerRoute(movie,false,""),/data-pw-input="ig"/);
  assert.equal(movie.kind,"movie");
});
test("Review counts the held YouTube destination once in addition to the phones",()=>{
  const {H}=calendarGroup(), day=new Date().toISOString().slice(0,10);
  const review=(accounts,pair)=>H.cal.html({req:{op:"add",day,accounts,pair},title:"Example",pick:{},cands:[]});
  const [route]=H.plannerPairs();
  const ids=[route.tt.id,route.ig.id];
  assert.match(review(ids,route.pair),/ · 3 accounts<\/p>/);
  assert.match(review(ids.slice(0,1),route.pair),/ · 2 accounts<\/p>/);
  assert.match(review(ids.slice(0,1)),/ · 1 account<\/p>/);
});

test("Anime and Movie New post each show the full group for new uploads and saved drafts",()=>{
  for(const kind of ["anime","movie"]){
    const {H,st,linked}=calendarGroup({family:kind,styles:[kind],locked:[kind],herPhotos:false});
    st.posts.pages=[B.pageOut(linked)];
    for(const item of [undefined,{family:kind}]){
      const rows=H.plannerPairs(item);
      assert.equal(rows.length,1);
      const [x]=rows;
      assert.equal(x.kind,kind);
      assert.match(x.label,kind==="movie"?/movie edits/i:/anime edits/i);
      assert.ok(x.grouped && x.available);
      assert.equal(x.ig.id,st.farm.accounts[1].id);
      assert.equal(x.tt.id,x.pair.source);
      const html=H.plannerRoute(x,false,"");
      assert.match(html,/TikTok.*made_up_dtok.*Instagram.*made_up_dgram.*YouTube.*demo_channel/);
      assert.doesNotMatch(html,/checkbox|Include Instagram/);
    }
    const selected=H.plannerPairs()[0].key;
    const ig=st.farm.accounts[1];
    for(const patch of [{paused:true},{enabled:false},{page:"pgwrong"},{status:"warming"},{posting:{on:false}},{phone:""}]){
      st.farm.accounts[1]={...ig,...patch};
      const [x]=H.plannerPairs();
      assert.equal(x.available,false,JSON.stringify(patch));
      assert.match(x.issue,/Instagram/);
    }
    st.farm.accounts[1]={...ig,id:"instagram:demo_new",handle:"demo_new"};
    st.posts.pages[0].instagram="demo_new";
    const [changed]=H.plannerPairs();
    assert.ok(changed.available);
    assert.notEqual(changed.key,selected);
    st.posts.pages[0].warming=["tiktok"];
    assert.equal(H.plannerPairs()[0].available,false);
  }
});
