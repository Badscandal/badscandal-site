/* HQ › Accounts v2 (8 Dec 2026). Luke: "the content and accounts section is super fucked up ... let's get rid of the
   groups thing that's confusing ... literally make it like Pamba and somehow integrate our content system".

   In HQ an ACCOUNT is the thing a person adds, opens and schedules to: one TikTok, Instagram or YouTube handle. The
   stored "page" record (banks/pages.json: a name, one handle per app, the styles it handles, posts a day, who runs
   it) stays exactly as it is underneath, because Laura's upload queue, the content banks, the takes and the bots'
   checks all read it. It is simply never shown as a "group" any more. Its three facts become account settings:

     what it posts        = the record's styles (Movie edits, Female power (English), Female power (Brazil))
     same videos as       = the other accounts on the same record (one per app: its TikTok, its Instagram, its YouTube)
     posts a day          = the record's freq for that app (YouTube: Laura's uploads; TikTok / Instagram by hand)

   saveAccount adds an account or changes those settings; removeAccount takes one out. A record with no handle left is
   retired (never deleted: old takes and sightings still point at it). A TikTok or Instagram account also gets its
   entry on the iPhone farm (netlify/lib/farm.mjs), tied to the same record, unless the person says it is posted by
   hand. @badscandal and @badscandalfanedits may be listed (posted by hand) and are never put on the farm. YouTube is
   never touched by the farm: Laura posts there once she has confirmed access (uploads.mjs setChannelAccess).
   (Since 23 Dec 2026 a channel runs on a farm phone once it is put there: farm.mjs setYoutube.) */
import * as B from "./banks.mjs";
import * as F from "./farm.mjs";
import { EditsError } from "./edits.mjs";

const fail = (m, s = 400, code) => { throw new EditsError(m, s, code); };
const low = (s) => String(s == null ? "" : s).toLowerCase();
const label = (pl) => B.PLATFORM_LABEL[pl] || pl;
const OPEN = ["needs_caption", "scheduled", "in_progress", "being_fixed"];

export const accId = (pl, handle) => pl + ":" + low(handle).replace(/^@+/, "");
/* "tiktok:@Good_Scandal" -> {platform, handle}; null when it isn't an account id */
export function parseId(v) {
  const m = /^(tiktok|instagram|youtube):@?([A-Za-z0-9._-]{2,30})$/i.exec(String(v == null ? "" : v).trim());
  return m ? { platform: m[1].toLowerCase(), handle: m[2] } : null;
}
/* the live record that holds this handle on this app */
/* 29 Dec 2026: names (the accounts' current handles): an account renamed since it was added is found by its new @ too */
export const holderOf = (pages, pl, handle, names = null) => (pages || []).find((p) => p && !p.retired && !!p[pl] && low(p[pl]) === low(handle)) ||
  (names ? (pages || []).find((p) => p && !p.retired && !!p[pl] && low(B.shownHandle(p, pl, names)) === low(handle)) : null) || null;
/* the other accounts on the same record: the ones that post the same videos */
export const matesOf = (page, pl, names = null) => B.PLATFORMS.filter((x) => x !== pl && page && page[x]).map((x) => ({ id: accId(x, page[x]), platform: x, handle: B.shownHandle(page, x, names) }));
export const accountOut = (page, pl, names = null) => ({ id: accId(pl, page[pl]), platform: pl, handle: B.shownHandle(page, pl, names), set: page.id, posts: B.stylesOf(page), sameAs: matesOf(page, pl, names),
  perDay: B.freqClean(page)[pl] || 0, runBy: page.runBy || "", notReady: B.warmingOf(page).includes(pl) });

/* a record's name is never shown; it only has to be unique among the live ones */
function setName(pages, pl, handle) {
  const taken = (n) => pages.some((p) => !p.retired && low(p.name) === low(n));
  let n = ("@" + handle).slice(0, 40);
  if (!taken(n)) return n;
  n = ("@" + handle).slice(0, 26) + " (" + label(pl) + ")";
  for (let i = 2; taken(n) && i < 50; i++) n = ("@" + handle).slice(0, 23) + " (" + label(pl) + ") " + i;
  return n;
}
/* a record without this app: its handle and its posts a day both go */
const without = (page, pl) => { const freq = { ...B.freqClean(page) }; delete freq[pl]; return { id: page.id, [pl]: "", freq }; };
function cleanPerDay(v, pl) {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > B.MAX_FREQ) fail("Posts a day on " + label(pl) + ": a whole number from 0 to " + B.MAX_FREQ + ".");
  return n;
}

/* POST accounts/save
     {platform, handle, posts, sameAs?, perDay?, runBy?, farm?}   add an account
     {id, posts?, sameAs?, perDay?, runBy?, notReady?, farm?}      change one that is already here
   posts   the styles it posts (keys); needed for a new account that posts its own videos
   sameAs  "" = its own videos; an account id = it posts the same videos as that account (one account per app does)
   farm    TikTok / Instagram only: true = run it on the iPhone farm, false = posted by hand. A new one goes on the farm
           unless this is false; one already on the farm follows its record. */
export async function saveAccount(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  let pages;
  try { pages = await B.readPagesStrict(store); } catch { fail("HQ couldn't read the accounts just now. Try again.", 503, "busy"); }
  const given = b.id != null && b.id !== "" ? parseId(b.id) : null;
  if (b.id != null && b.id !== "" && !given) fail("Which account?");
  const pl = given ? given.platform : low(b.platform);
  if (!B.PLATFORMS.includes(pl)) fail("Which app? TikTok, Instagram or YouTube.");
  const handle = B.cleanHandle(given ? given.handle : b.handle, pl);
  if (!handle) fail("Type its @handle.");
  const id = accId(pl, handle);
  const farmPl = F.FARM_PLATFORMS.includes(pl), never = farmPl && F.blocked(id);
  if (b.farm === true && !farmPl) fail("The iPhone farm runs TikTok and Instagram only. YouTube is Laura's.");
  if (b.farm === true && never) fail(F.accLabel(id) + " is never run by the farm.", 403, "blocked");

  const names = await B.readHandleNames(store);
  const cur = given ? holderOf(pages, pl, handle) : holderOf(pages, pl, handle, names);
  if (!given && cur) fail("@" + B.shownHandle(cur, pl, names) + " on " + label(pl) + " is already in HQ.", 409, "exists");
  const perDay = cleanPerDay(b.perDay, pl);

  /* where it ends up: the record it is on now, another account's record, or a new record of its own */
  let target = cur;
  if (b.sameAs !== undefined) {
    if (b.sameAs === "" || b.sameAs == null) target = cur && !matesOf(cur, pl).length ? cur : null;
    else {
      const o = parseId(b.sameAs);
      const tp = o ? holderOf(pages, o.platform, o.handle) : null;
      if (!o || !tp) fail("That account isn't in HQ any more.", 404, "unknown");
      if (o.platform === pl) fail("Two " + label(pl) + " accounts never post the same videos: " + label(pl) + " spots a repeat.", 409, "same-app");
      if (tp !== cur && tp[pl]) { const nm = await B.readHandleNames(store); fail("@" + B.shownHandle(tp, o.platform, nm) + " already shares its videos with @" + B.shownHandle(tp, pl, nm) + " on " + label(pl) + ". One account per app posts the same videos.", 409, "full"); }
      target = tp;
    }
  }
  const moving = !!cur && target !== cur;
  if (moving && pl === "youtube" && B.youtubeOnPhone(cur)) fail("Take the channel off the phone before moving it.", 409, "phone");
  const posts = b.posts != null ? b.posts : !target && cur ? B.stylesOf(cur) : null;
  /* 11 Dec 2026: an empty list = "Not set yet" (it just warms up, posts nothing) */
  if (!target && !Array.isArray(posts)) fail("Pick what it posts, or Not set yet.");

  /* out of the record it was on (retired when that was its last handle) */
  const kept = cur ? { perDay: B.freqClean(cur)[pl] || 0, notReady: B.warmingOf(cur).includes(pl), runBy: cur.runBy || "" } : { perDay: 0, notReady: false, runBy: "" };
  const lastOne = !!cur && !matesOf(cur, pl).length;
  const undo = async () => { try { if (lastOne) await B.retirePage(store, now, { id: cur.id, retired: false }); else await B.savePage(store, now, { id: cur.id, [pl]: cur[pl], freq: B.freqClean(cur), warming: B.warmingOf(cur) }); } catch { /* said by the error that follows */ } };
  if (moving) {
    if (lastOne) await B.retirePage(store, now, { id: cur.id, retired: true });
    else await B.savePage(store, now, without(cur, pl));
  }
  const notReady = typeof b.notReady === "boolean" ? b.notReady : kept.notReady;
  let saved;
  try {
    if (target) {
      const warm = B.warmingOf(target).filter((x) => x !== pl).concat(notReady ? [pl] : []);
      const freq = { ...B.freqClean(target) };
      const n = perDay != null ? perDay : moving ? kept.perDay : freq[pl] || 0;
      if (n) freq[pl] = n; else delete freq[pl];
      saved = await B.savePage(store, now, { id: target.id, [pl]: handle, warming: warm, freq, ...(b.posts != null ? { styles: b.posts } : {}), ...(b.runBy !== undefined ? { runBy: b.runBy } : {}) });
    } else {
      const fresh = moving ? await B.readPagesStrict(store) : pages;
      const n = perDay != null ? perDay : kept.perDay;
      saved = await B.savePage(store, now, { name: setName(fresh, pl, handle), styles: posts, [pl]: handle, warming: notReady ? [pl] : [], freq: n ? { [pl]: n } : {},
        runBy: b.runBy !== undefined ? b.runBy : kept.runBy, ...(b.fromFarm === true ? { fromFarm: true } : {}) });
    }
  } catch (e) { if (moving) await undo(); throw e; }

  /* the iPhone farm follows: a new TikTok / Instagram account goes on it (unless posted by hand); one already there
     points at its record */
  let onFarm = false;
  if (farmPl && !never) {
    const fid = accId(pl, handle);
    const has = (await F.readSettings(store)).accounts.some((a) => a.id === fid);
    if (has || b.farm === true || (b.farm === undefined && !cur)) {
      const out = await F.saveSettings(store, { account: fid, page: saved.id, ...(typeof b.farm === "boolean" ? { enabled: b.farm } : {}) }, now);
      onFarm = !!(out.account && out.account.enabled);
    }
  }
  return { ok: true, account: { ...accountOut(saved, pl, await B.readHandleNames(store)), onFarm, neverFarm: never } };
}

/* POST accounts/remove {id}: the account leaves HQ. Refused while it still has posts on the schedule (cancel them
   first, so nothing goes out by surprise). Its record loses the handle (and is retired when that was its last one);
   on the farm it is switched off and tied to nothing. Old takes, sightings and numbers stay. */
export async function removeAccount(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const a = parseId(b.id);
  if (!a) fail("Which account?");
  const id = accId(a.platform, a.handle);
  let pages;
  try { pages = await B.readPagesStrict(store); } catch { fail("HQ couldn't read the accounts just now. Try again.", 503, "busy"); }
  const cur = holderOf(pages, a.platform, a.handle);
  const farmPl = F.PHONE_APPS.includes(a.platform) && !F.blocked(id);
  const farmAcc = farmPl ? (await F.readSettings(store)).accounts.find((x) => x.id === id) : null;
  if (!cur && !farmAcc) fail("That account isn't in HQ any more.", 404, "unknown");
  if (farmAcc) {
    const doc = await store.get(F.POSTS, { type: "json" }).catch(() => null);
    const open = (doc && Array.isArray(doc.items) ? doc.items : []).filter((p) => p && p.account === id && OPEN.includes(p.status)).length;
    if (open) fail(F.accLabel(id, farmAcc) + " still has " + open + (open === 1 ? " post" : " posts") + " on the schedule. Cancel " + (open === 1 ? "it" : "them") + " first.", 409, "scheduled");
  }
  if (cur && a.platform === "youtube" && B.youtubeOnPhone(cur)) await B.setYoutubePhone(store, now, cur.id, "");
  if (cur) {
    if (matesOf(cur, a.platform).length) await B.savePage(store, now, without(cur, a.platform));
    else await B.retirePage(store, now, { id: cur.id, retired: true });
  }
  if (farmAcc) await F.saveSettings(store, { account: id, enabled: false, page: "" }, now);
  return { ok: true, removed: id };
}

/* ---------- A niche is three accounts (8 Dec 2026, Luke: "we should have three acounts per niche youtube instagram
   tiktok laura oversees youtube") ----------
   A niche is one stored record: its TikTok and its Instagram (posted by the iPhone farm) and its YouTube channel
   (posted by Laura). + Add account asks for all three handles at once; one or two may be left out for now, and the
   niche then shows "Missing: add the YouTube channel" (and the like) in Accounts and on Home until it is added.
   POST accounts/niche {tiktok, instagram, youtube, posts, farm?, perDay?, runBy?}
     every handle is checked (and must be new to HQ) before anything is written; the first one makes the record, the
     others join it (sameAs). A failure half way takes the new ones out again. */
export const NICHE_APPS = ["tiktok", "instagram", "youtube"];
export const missingOf = (page) => NICHE_APPS.filter((pl) => !(page && page[pl]));
export async function saveNiche(store, now, body) {
  const b = body && typeof body === "object" ? body : {};
  const handles = {};
  for (const pl of NICHE_APPS) handles[pl] = B.cleanHandle(b[pl], pl);
  const given = NICHE_APPS.filter((pl) => handles[pl]);
  if (!given.length) fail("Type at least one @handle: its TikTok, its Instagram or its YouTube channel.");
  if (!Array.isArray(b.posts)) fail("Pick what it posts, or Not set yet.");
  let pages;
  try { pages = await B.readPagesStrict(store); } catch { fail("HQ couldn't read the accounts just now. Try again.", 503, "busy"); }
  for (const pl of given) {
    const names = await B.readHandleNames(store), cur = holderOf(pages, pl, handles[pl], names);
    if (cur) fail("@" + B.shownHandle(cur, pl, names) + " on " + label(pl) + " is already in HQ.", 409, "exists");
  }
  const perDay = cleanPerDay(b.perDay, "youtube");
  const added = [];
  try {
    for (const pl of given) {
      const one = { platform: pl, handle: handles[pl] };
      if (!added.length) { one.posts = b.posts; if (b.runBy !== undefined) one.runBy = b.runBy; if (b.fromFarm === true) one.fromFarm = true; } else one.sameAs = added[0].id;
      if (pl === "youtube" && perDay != null) one.perDay = perDay;
      if (F.FARM_PLATFORMS.includes(pl) && !F.blocked(accId(pl, handles[pl])) && typeof b.farm === "boolean") one.farm = b.farm;
      added.push((await saveAccount(store, now, one)).account);
    }
  } catch (e) {
    for (const a of added.reverse()) { try { await removeAccount(store, now, { id: a.id }); } catch { /* said by the error that follows */ } }
    throw e;
  }
  return { ok: true, set: added[0].set, accounts: added, missing: NICHE_APPS.filter((pl) => !handles[pl]) };
}

/* ---------- Accounts set up on the Mac (10 Dec 2026, Luke: "add all the accounts") ----------
   farm-link (on the Mac, private) sends the accounts Luke set up on a farm phone, once, in its sync:
     newAccounts: [{key, phone, posts, tiktok?, instagram?, youtube?, searchTerms?, ready?}]   (at most 6)
   Each one goes in through saveNiche / saveAccount like + Add account: its handles are one niche, it is put on that
   phone, and a NEW farm account gets the niche searches for its warm-ups. A handle HQ already has is never changed
   (Luke may have set it up differently, or taken it out on purpose: farm-link only ever sends a page once). Handles live
   on the Mac, never in this public repo. -> [{key, status: added|exists|failed, added: [ids], why?}]
   2 Jan 2027 (Luke: three new profiles on one phone, "these three accounts already warmed, long time warmed ... 100%
   ready to begin posting"; a memes niche on another, "those need to go into seven days of warming"):
   - youtube: the channel's @handle. It joins the niche and goes on the same phone (farm.mjs setYoutube, the same as
     Accounts' "Add to a phone"): its warm-up searches and pace follow the niche's TikTok. It needs the phone to have
     checked in with HQ before (a phone new in this same sync isn't known yet): until then the row says failed, farm-link
     sends it again next sync, and the handles HQ now holds go straight to the phone then (the path below).
   - posts: the niche's categories. ready: true = an established account: HQ keeps posts as What it posts (not "Not set
     yet"), no app is marked still warming up, and its farm accounts need no warm-up days (Already warmed), so posts can
     be booked at once. Without ready the 11 Dec rule stands (Luke sets the niche up in Accounts), with one exception kept
     on purpose: an UPLOAD category (Couples & romance, Memes) is kept. Nothing reaches such a niche but the videos Luke
     uploads for it himself, and none can be booked before its farm accounts finish their warm-up (farm.mjs calendarPair
     wants every app posting), so Luke can plan the memes niche's uploads during its 7 days. A Make category (Movie edits,
     Anime Edits, Female power) without ready stays "Not set yet" as before (farm-link's old default was ["stock"]). */
export function farmPosts(v, ready) {
  if (!Array.isArray(v)) return [];
  const keys = [...new Set(v.map((x) => B.famKey(String(x == null ? "" : x).trim())))].filter((k) => !!B.familyOf(k));
  return ready ? keys : keys.filter((k) => B.isUploadGroup(k));
}
const FARM_APPS = [...F.FARM_PLATFORMS, "youtube"];
export async function addFromFarm(store, now, list) {
  const out = [];
  for (const n of (Array.isArray(list) ? list : []).slice(0, 6)) {
    if (!n || typeof n !== "object") continue;
    const key = String(n.key || "").slice(0, 60);
    try {
      const phone = String(n.phone || "");
      if (!/^[A-Za-z0-9-]{8,60}$/.test(phone)) fail("No phone for it.");
      const ready = n.ready === true, posts = farmPosts(n.posts, ready);
      const handles = {};
      for (const pl of FARM_APPS) { const h = B.cleanHandle(n[pl], pl); if (h) handles[pl] = h; }
      const given = Object.keys(handles);
      if (!given.length) fail("No @handle.");
      const pages = await B.readPagesStrict(store);
      const fresh = given.filter((pl) => !holderOf(pages, pl, handles[pl]));
      const terms = Array.isArray(n.searchTerms) ? n.searchTerms : null;
      /* the farm's warm-up for a new farm account: the niche searches, and none of the 7 days for an established one */
      const warming = terms || ready ? { ...(terms ? { searchTerms: terms } : {}), ...(ready ? { daysNeeded: 0 } : {}) } : null;
      /* the channel onto this phone (a channel HQ already runs on a phone, or the farm knows, stays as it is) */
      const channel = async (pg) => {
        const res = await F.setYoutube(store, { page: pg.id, handle: handles.youtube, phone }, now);
        if (ready && res && res.account) await F.saveSettings(store, { account: res.account.id, warming: { daysNeeded: 0 } }, now);
        return res && res.account ? res.account.id : accId("youtube", handles.youtube);
      };
      /* 2 Jan 2027: ready: a niche still "Not set yet" gets the categories farm-link sends (a set one is Luke's, kept) */
      const readyNiche = async (pl) => {
        if (!ready || !posts.length) return;
        const pg = holderOf(await B.readPagesStrict(store), pl, handles[pl]);
        if (pg && B.isNotSet(pg)) await B.savePage(store, now, { id: pg.id, styles: posts });
      };
      if (!fresh.length) {
        /* 10 Dec 2026 (Luke: "the black iphone has a new tiktok account so that should show up on the schedule and phones
           section"): HQ had the handle but it was never on the farm. It goes on the farm, on this phone, with its
           searches; the handle and its record are not touched. One the farm already knows (even switched off) stays as is */
        const known = (await F.readSettings(store)).accounts || [];
        const off = given.map((pl) => ({ pl, id: accId(pl, handles[pl]) })).filter((x) => !F.blocked(x.id) && !known.some((a) => a.id === x.id));
        /* 2 Jan 2027 (review): handles Luke added in Accounts before the sync (Accounts puts them on the farm with no
           phone): a TikTok / Instagram with no phone goes on this one, and a ready row still sets the niche's categories
           and skips the warm-up days. A farm account switched off, or on another phone, is left alone */
        const fixed = [];
        if (ready) await readyNiche(given[0]);
        for (const pl of given) {
          const a = known.find((x) => x.id === accId(pl, handles[pl]));
          if (!a || a.enabled === false || F.blocked(a.id)) continue;
          const patch = {};
          if (pl !== "youtube" && !a.phone) patch.phone = phone;
          if (ready && a.warming && a.warming.daysNeeded !== 0) patch.warming = { daysNeeded: 0 };
          if (Object.keys(patch).length) { await F.saveSettings(store, { account: a.id, ...patch }, now); fixed.push(a.id); }
        }
        const added = fixed;
        for (const x of off) {
          const pg = holderOf(pages, x.pl, handles[x.pl]);
          if (x.pl === "youtube") {
            /* 2 Jan 2027: a channel on no phone yet (a failed first try, or added in Accounts) */
            if (pg && !B.youtubeOnPhone(pg)) added.push(await channel(pg));
            continue;
          }
          await F.saveSettings(store, { account: x.id, phone, ...(pg ? { page: pg.id } : {}), ...(warming ? { warming } : {}) }, now);
          added.push(x.id);
        }
        out.push(added.length ? { key, status: "added", added, onFarm: true } : { key, status: "exists", added: [] });
        continue;
      }
      const had = given.find((pl) => !fresh.includes(pl));
      if (had) {
        for (const pl of fresh) await saveAccount(store, now, { platform: pl, handle: handles[pl], sameAs: accId(had, handles[had]) });
        await readyNiche(had);
      }
      /* 11 Dec 2026 (Luke: "the niche is not set for those new phones ... set it that those are not set yet"): a niche
         the farm adds is only warming up: "Not set yet" (no type); Luke sets it up in Accounts. 2 Jan 2027: unless
         farm-link says it is ready, or it posts an upload category (farmPosts above) */
      else await saveNiche(store, now, { ...Object.fromEntries(fresh.map((pl) => [pl, handles[pl]])), posts, fromFarm: true });
      const ids = [];
      for (const pl of fresh.filter((x) => x !== "youtube")) {
        const id = accId(pl, handles[pl]);
        ids.push(id);
        if (F.blocked(id)) continue;
        await F.saveSettings(store, { account: id, phone, ...(warming ? { warming } : {}) }, now);
      }
      /* 2 Jan 2027 (review): a channel HQ already has, on no phone and not on the farm, joins this phone with its new
         TikTok / Instagram (a failure is sent back as failed, so farm-link sends the row again and the "all in HQ" path
         above puts it on the phone) */
      if (handles.youtube && !fresh.includes("youtube")) {
        const id = accId("youtube", handles.youtube);
        const pg = holderOf(await B.readPagesStrict(store), "youtube", handles.youtube);
        const known = (await F.readSettings(store)).accounts || [];
        if (pg && !B.youtubeOnPhone(pg) && !F.blocked(id) && !known.some((a) => a.id === id)) {
          try { ids.push(await channel(pg)); }
          catch (e) {
            out.push({ key, status: "failed", added: ids.concat(id), why: ("YouTube @" + handles.youtube + " is in HQ but not on the phone yet: " + String((e && e.message) || e)).slice(0, 200) });
            continue;
          }
        }
      }
      /* the channel last, so it takes the searches and pace of the niche's TikTok (farm.mjs setYoutube) */
      if (fresh.includes("youtube")) {
        const id = accId("youtube", handles.youtube);
        const pg = holderOf(await B.readPagesStrict(store), "youtube", handles.youtube);
        if (F.blocked(id) || !pg) ids.push(id);
        else {
          try { ids.push(await channel(pg)); }
          catch (e) {
            /* the channel is in HQ: farm-link sends the row again and the path above puts it on the phone */
            out.push({ key, status: "failed", added: ids.concat(id), why: ("YouTube @" + handles.youtube + " is in HQ but not on the phone yet: " + String((e && e.message) || e)).slice(0, 200) });
            continue;
          }
        }
      }
      out.push({ key, status: "added", added: ids });
    } catch (e) {
      out.push({ key, status: "failed", added: [], why: String((e && e.message) || e).slice(0, 200) });
    }
  }
  return out;
}

/* ---------- 11 Dec 2026: the farm's new niches are "Not set yet" (a one-off fix of what is already stored) ----------
   Luke: "no we don't want them posting anything right now i want to be able to fully set those accounts up from the
   settings the niche is not set for those new phones the new tiktok and instagrm are just warmning ... set it that those
   are not set yet". Before this, addFromFarm gave a farm-added niche the type farm-link sent. Run once, on the next farm
   sync (fix/notset-2026-12-11.json records it and what it changed): a live niche is set to "Not set yet" ONLY when ALL of
     - it was made on or after 10 Dec 2026 (when farm-link started adding niches) and has no YouTube (the farm adds
       TikTok and Instagram only; a niche Luke adds by hand gets its YouTube in the same form),
     - it has at least one account on the farm, and every one of them is still warming up (or being set up),
     - nothing was ever scheduled or posted on its accounts (no farm post item of any state) and no edit was ever
       taken for it,
     - it is not locked and doesn't get her photos & videos (the Herself Journal niche is being locked by Luke).
   Anything else is left exactly as it is. */
export const NOTSET_FIX = "fix/notset-2026-12-11.json";
const WARM_STATES = ["warming", "needs_setup"];
export function notSetMatches(pages, settings, state, farmPosts, takenPages) {
  const accs = (settings && Array.isArray(settings.accounts) ? settings.accounts : []).filter((a) => a && a.enabled !== false);
  const stAcc = (state && state.accounts) || {};
  const since = Date.parse("2026-12-10T00:00:00Z");
  /* 2 Jan 2027: a one-off fix of what was stored on 11 Dec 2026: a niche made after that day is never touched (the
     farm's ready niches and its upload-category niches, addFromFarm, keep What it posts even if the fix runs late) */
  const until = Date.parse("2026-12-12T00:00:00Z");
  return (pages || []).filter((p) => {
    if (!p || p.retired || B.isNotSet(p) || p.youtube || p.herPhotos === true || B.lockedTypes(p).length) return false;
    const made = Date.parse(p.createdAt || "");
    if (!(made >= since && made < until)) return false;
    if (takenPages.has(p.id)) return false;
    const ids = F.FARM_PLATFORMS.filter((pl) => p[pl]).map((pl) => accId(pl, p[pl]));
    const mine = accs.filter((a) => ids.includes(a.id));
    if (!mine.length) return false;
    if (!mine.every((a) => WARM_STATES.includes(stAcc[a.id] && stAcc[a.id].status))) return false;
    return !(farmPosts || []).some((x) => x && (ids.includes(x.account) || x.page === p.id));
  });
}
export async function notSetOnce(store, now) {
  if (await store.get(NOTSET_FIX, { type: "json" }).catch(() => null)) return null;
  const [pages, settings, state, fp] = await Promise.all([B.readPagesStrict(store), F.readSettings(store), store.get(F.STATE, { type: "json" }).catch(() => null),
    store.get(F.POSTS, { type: "json" }).catch(() => null)]);
  const keys = ((await store.list({ prefix: "post/" })).blobs || []).map((x) => x.key).filter((k) => /^post\/[^/]+\.json$/.test(k));
  const recs = await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)));
  const taken = new Set(recs.filter((r) => r && r.taken && r.taken.page).map((r) => r.taken.page));
  const hit = notSetMatches(pages, settings, state, fp && Array.isArray(fp.items) ? fp.items : [], taken);
  const changed = [];
  for (const p of hit) { await B.savePage(store, now, { id: p.id, styles: [] }); changed.push({ id: p.id, was: B.stylesOf(p) }); }
  await store.setJSON(NOTSET_FIX, { at: new Date(now).toISOString(), changed });
  return changed;
}
