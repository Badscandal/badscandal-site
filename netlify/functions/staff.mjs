/* The staff desk's doors (11 Nov 2026). Logic: netlify/lib/staff.mjs; the connector's protocol:
   netlify/lib/mcp.mjs; its tools: netlify/lib/staff-tools.mjs.

     POST /mcp                 the connector the bots add in their app ("Remote HTTPS", one header:
                               Authorization: Bearer <key>). Claude Code connects the same way.
     GET  /api/staff/board     everything /hq shows about the team and the messages (no money since 24 Nov 2026)
     POST /api/staff/message   Luke (or Claude) writes on the board        { to, text, needs, re, options, note }
                               (-> settled: did the answer close the message it answers; note = Luke's pick)
     POST /api/staff/resolve   …or settles a message                        { id, note }
     POST /api/staff/config    Luke switches the bots' key off / on         { botsOn }
     POST /api/staff/card      Luke answers an action card                  { id, choice: yes|no|edit, text? }
     POST /api/staff/case      Luke decides a dispute case                   { id, choice: confirm|ignore|respond, text? }
     POST /api/staff/auto      Luke only: taps count as his yes, or one bot's webhook { tapsCountAsYes?, webhook?: { bot, url, key? } } (the key is never sent back)
     PUT  /api/staff/seed      Claude loads the roster and the guide (income sources: ignored since 24 Nov 2026)
     POST /api/staff/release         a release pack: start a draft or change one { id?, title, date, pack }
     POST /api/staff/release/send    …send it to the team (steps get dates)       { id }
     POST /api/staff/release/date    …move its release day                         { id, date }
     POST /api/staff/release/cancel  …cancel it                                    { id }
     POST /api/staff/release/step    …mark one step (Luke may mark any)            { id, step, status, note, link }
     POST /api/staff/release/remove  …take a cancelled or long-out one off the desk { id }
     GET  /api/staff/release?id=     ONE whole release (the board's copy has no lyrics and no log)
     (the release pipeline, 11 Nov 2026: every answer is { ok, release: releaseView } or 400 { error }
      in a plain sentence; a refused send also carries missing: [field keys] and canSendAnyway: true.
      release/send takes anyway: true (Luke or Claude): sent with required fields missing)
     POST /api/staff/sighting        Luke answers what a song Spotify for Artists shows is  { key, answer, label?, note? }
                                     answer: self | label | notmine | mistake (Luke only, 11 Nov 2026)
     GET  /api/staff/fields          the release form's fields and steps, without reading the desk (12 Nov
                                     2026: #releases/new opens the form before the board has arrived)
     GET  /api/staff/profile-file/master-photo | master-banner | slot-<id>   PUBLIC since 29 Nov 2026: Luke's
                                     profile master or a sized copy, the picture only, no login, always the latest
                                     upload; a download named with its real size (?view=1 shows it instead)
     GET  /api/staff/profile-file/shot-<id>   a bot's screenshot of a profile: behind the login

   Push alerts (12 Nov 2026, the HQ apps): after a bot's send_message to Luke that needs him, a
   spotify_upcoming report, or Claude's POST message to Luke that needs him, a push sweep runs
   (netlify/lib/push.mjs). It runs after the answer (context.waitUntil) when Netlify offers that, else
   it is awaited; either way it can never fail the call.

   Who is calling:
     Luke   = the /hq login cookie (same as every /api/admin/* call; POSTs must come from our own page)
     bots   = Netlify env STAFF_BOT_KEY     (one key for the whole team: the bots' app shares one
                                             connector, so each call names its bot)
     Claude = Netlify env STAFF_CLAUDE_KEY
   Keys travel ONLY in the Authorization header, are compared in constant time and are never logged.
   Luke can switch the bots' key off from /hq at once (config.botsOn) without touching Netlify.
   Deploy previews use their own throwaway store. Nothing here can touch ads, posts or the sheets. */
import { loadReport, sampleReport } from "../lib/account-health.mjs";
import * as Distribution from "../lib/distribution.mjs";
import { getDeployStore, getStore } from "@netlify/blobs";
import { keyOk } from "../lib/feed.mjs";
import { dispatchSongJob, readSongReport } from "../lib/github.mjs";
import { loadHq } from "../lib/hq-load.mjs";
import { artworkPath, artworkResponse, artworkToken } from "../lib/artwork.mjs";
import { drive as driveClient } from "../lib/gdrive.mjs";
import { handle } from "../lib/mcp.mjs";
import { sweep as pushSweep } from "../lib/push.mjs";
import { isAdmin, isRealOwner, who } from "../lib/people.mjs";
import { needsDesk, sampleNeedsDesk } from "../lib/needs.mjs";
import * as C from "../lib/action-cards.mjs";
import { pingNames } from "../lib/desk-push.mjs";
import * as S from "../lib/staff.mjs";
import * as P from "../lib/profile-images.mjs";
import * as W from "../lib/workspaces.mjs";
import * as U from "../lib/uploads.mjs";
import * as B from "../lib/banks.mjs";
import { sampleLow, sampleRed } from "../lib/edits-sample.mjs";
import { sampleBoard, sampleReleases, sampleSightings } from "../lib/staff-sample.mjs";
import { exportMoney } from "../lib/money-export.mjs";
import { callTool, CLAUDE_TOOLS, INSTRUCTIONS, TOOLS, toolsFor, instructionsFor } from "../lib/staff-tools.mjs";
import { meter, readOnce, timingPart } from "../lib/read-once.mjs";
import { reply } from "../lib/respond.mjs";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const json = (status, data, extra = {}) => new Response(data === null ? null : JSON.stringify(data), { status, headers: { ...(data === null ? {} : { "Content-Type": "application/json; charset=utf-8" }), ...NO_STORE, ...extra } });
const MAX_BODY = 64 * 1024;
/* upload_cover and profile_rework carry the picture itself: ONE of those calls may be up to 5.8 MB
   (a 4 MB picture in base64, under Netlify's 6 MB). The page's master and sized-copy uploads are the
   same size. Every other request stays at 64 KB. */
const MAX_UPLOAD_BODY = 5.8 * 1024 * 1024;
/* 24 Nov 2026: profile_uploaded carries the bot's screenshot of the public profile (4 MB at most) */
const UPLOAD_TOOLS = new Set(["upload_cover", "profile_rework", "profile_uploaded"]);
const isUpload = (v) => !!v && !Array.isArray(v) && v.method === "tools/call" && v.params && UPLOAD_TOOLS.has(v.params.name);

async function bodyOf(req, { upload = false, raw = false } = {}) {
  const text = await req.text();
  if (text.length > MAX_BODY) {
    if (!upload || text.length > MAX_UPLOAD_BODY) return { tooBig: true, upload: upload && text.length > MAX_BODY };
    let v;
    try { v = JSON.parse(text); } catch { return { bad: true }; }
    if (raw) return v && typeof v === "object" ? { value: v } : { bad: true };
    return isUpload(v) ? { value: v } : { tooBig: true };
  }
  try { return { value: JSON.parse(text) }; } catch { return { bad: true }; }
}
/* "Bearer X" or a bare "X" (the bots' app may send either) */
const bearer = (req) => { const h = (req.headers.get("authorization") || "").trim(); return h.replace(/^Bearer\s+/i, "").trim(); };

async function keyRole(req) {
  const given = bearer(req);
  if (!given) return null;
  if (await keyOk(given, Netlify.env.get("STAFF_CLAUDE_KEY"))) return "claude";
  if (await keyOk(given, Netlify.env.get("STAFF_BOT_KEY"))) return "bot";
  return null;
}
/* the page's login (5 Dec 2026, separate logins): the owner or an enabled person (netlify/lib/people.mjs who), or null.
   Every admin acts on the desk as "Luke" (the page's name there); the person's own name rides along on messages. */
async function pageLogin(req) {
  const secret = Netlify.env.get("ADMIN_KEY") || Netlify.env.get("STATS_KEY");
  if (!secret) return null;
  return who(req, { secret, store: () => getStore({ name: "admin-auth", consistency: "strong" }) });
}

/* the Instagram reader's store (B4): read-only for the bots, through the instagram tool */
function igStore(context) { return context.deploy?.context === "production" ? getStore({ name: "instagram", consistency: "strong" }) : getDeployStore({ name: "instagram", consistency: "strong" }); }
function stores(context) {
  const prod = context.deploy?.context === "production";
  const open = (name, strong) => (prod ? getStore(strong ? { name, consistency: "strong" } : name) : getDeployStore(strong ? { name, consistency: "strong" } : name));
  /* 5 Dec 2026 (style banks): the edits store, opened only when asked for (posting_check, post_seen, Farm's low
     stock), with the same production / deploy-store rule as netlify/functions/edits.mjs */
  let edits = null;
  return { desk: open("staff", true), cache: open("meta-cache", false), edits: () => edits || (edits = open("edits", true)) };
}
/* a push sweep after something new may wait on Luke; never throws, never fails the call it follows */
function pushAfter(context, st, now) {
  const p = (async () => {
    try { await pushSweep(st.desk, now, { desk: () => needsDesk(st.desk, now, { ig: igStore(context) }), env: (k) => Netlify.env.get(k) }); }
    catch (e) { console.error("push sweep failed", e?.name || "Error"); }
  })();
  if (context && typeof context.waitUntil === "function") { try { context.waitUntil(p); return Promise.resolve(); } catch {} }
  return p;
}
const asksLuke = (m) => !!m && m.to === "Luke" && m.needs !== "none";
/* the release covers on Upcoming (26 Nov 2026, netlify/lib/artwork.mjs): the address of a release's Artwork
   copy, a hash of its id, its link and ADMIN_KEY, so nobody can guess one */
const artSecret = () => Netlify.env.get("ADMIN_KEY") || Netlify.env.get("STATS_KEY") || "";
const artworkUrlFor = (id, link) => artworkPath(artworkToken(id, link, artSecret()));
const hqLoader = (st, later = null, timing = null) => { let p = null; return () => p || (p = loadHq({ cache: st.cache, desk: st.desk, env: (k) => Netlify.env.get(k), later, timing })); };

/* one line in the connector's trouble log for a request that was turned away (and for every first
   contact), so a client's "HTTP 404" can be looked up. Requests without a valid key are noted at most
   once every 20 seconds per running copy of this function: nobody outside can make the desk write. */
let lastStranger = 0;
async function note(context, req, status, key, method, extra) {
  const first = method === "initialize" || method === "server/discover";
  if (status < 400 && !first) return;
  if (key === "none" || key === "wrong") { if (Date.now() - lastStranger < 20000) return; lastStranger = Date.now(); }
  try {
    await S.traceConnector(stores(context).desk, Date.now(), { http: req.method, path: new URL(req.url).pathname, method, status, key,
      version: req.headers.get("mcp-protocol-version") || "", agent: req.headers.get("user-agent") || "", note: extra || "" });
  } catch {}
}

async function mcp(req, context) {
  /* No Origin gate here: the key travels in a header that a page on another site cannot forge (no
     cookie is ever accepted on /mcp), and a bot platform's client that happens to send an Origin
     must not be turned away with something that isn't a protocol answer. */
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS", ...NO_STORE } });
  if (!Netlify.env.get("STAFF_BOT_KEY") && !Netlify.env.get("STAFF_CLAUDE_KEY")) return json(503, { error: "The connector's keys are not set on Netlify" });
  const role = await keyRole(req);
  const who = role === "claude" ? "claude" : role === "bot" ? "bots" : bearer(req) ? "wrong" : "none";
  if (!role) {
    await note(context, req, 401, who, "", "no valid key in the Authorization header");
    return json(401, { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Missing or wrong key. Send the header Authorization: Bearer <key>." } }, { "WWW-Authenticate": 'Bearer realm="BADSCANDAL HQ"' });
  }
  if (req.method !== "POST") {
    await note(context, req, 405, who, "", "only POST is answered");
    return json(405, { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Use POST" } }, { Allow: "POST, OPTIONS" });
  }
  const b = await bodyOf(req, { upload: true });
  if (b.tooBig) return json(413, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Too large: a request may be 64 KB at most; only upload_cover, profile_rework and profile_uploaded may carry a picture (4 MB at most)" } });
  if (b.bad) { await note(context, req, 400, who, "", "the body was not JSON"); return json(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: the body is not JSON" } }); }
  const st = stores(context), now = Date.now();
  const headers = Object.fromEntries([...req.headers].map(([k, v]) => [k.toLowerCase(), v]));
  const ctx = { store: st.desk, now, role, hq: hqLoader(st), ig: () => igStore(context), edits: st.edits, linkSecret: artSecret(), fetchLink: (u, o) => fetch(u, o) };
  /* batch 5: /mcp/<bot> (or /mcp?bot=<bot>) = that bot's own tools and instruction lines; a call there
     without `bot` is that bot's, and another bot's name is refused. /mcp, a name not on the team, and
     Claude's key keep the whole list. */
  const url = new URL(req.url);
  const asked = decodeURIComponent((url.pathname.replace(/\/$/, "").split("/")[2] || url.searchParams.get("bot") || "")).trim().slice(0, 40);
  const roster = role === "bot" && asked ? await S.getRoster(st.desk) : [];
  const own = (roster.find((r) => r.name.toLowerCase() === asked.toLowerCase()) || {}).name || "";
  const tools = role === "claude" ? TOOLS.concat(CLAUDE_TOOLS) : own ? toolsFor(own, roster) : TOOLS;
  const instructions = own ? instructionsFor(own, roster) : INSTRUCTIONS;
  const msg = b.value;
  if (own && msg && msg.method === "tools/call" && msg.params && typeof msg.params === "object") {
    const a = msg.params.arguments && typeof msg.params.arguments === "object" && !Array.isArray(msg.params.arguments) ? msg.params.arguments : {};
    if (a.bot === undefined || a.bot === null || String(a.bot).trim() === "") msg.params.arguments = { ...a, bot: own };
  }
  const call = async (tool, args) => {
    if (own && String(args.bot || "").trim().toLowerCase().replace(/\s*\(.*$/, "") !== own.toLowerCase()) throw new S.StaffError(`This connector address is ${own}'s (badscandal.com/mcp/${own.toLowerCase()}): call with bot "${own}", or use your own address. Nothing was done.`, "not_allowed");
    const out = await callTool(tool, args, ctx);
    /* 8 Dec 2026: Laura's upload_done / post_complete put a notification on the desk (laura.mjs addNews): pushed now */
    if ((tool.name === "send_message" && asksLuke(out)) || tool.name === "spotify_upcoming" || ((tool.name === "upload_done" || tool.name === "post_complete") && out && out.notify)
      /* 11 Dec 2026: one of Laura's YouTube channels just turned red or orange, or green again (laura-lights.mjs) */
      || (out && out._lights && (out._lights.fresh.length || out._lights.cleared.length))) await pushAfter(context, st, now);
    return out;
  };
  const out = await handle(msg, headers, { tools, instructions, call });
  const method = b.value && typeof b.value.method === "string" ? b.value.method : "";
  await note(context, req, out.status, who, method, out.body && out.body.error ? out.body.error.message : "");
  return json(out.status, out.body);
}

/* the name after profile-file/. An address that can't be decoded is no file's name (it answers 404, never a 500). */
function profileFileName(path) {
  try { return decodeURIComponent(path.slice("profile-file/".length)); } catch { return ""; }
}

async function api(req, context, path) {
  const url = new URL(req.url);
  if (path === "distribution/mac") {
    if (req.method !== "POST" || url.search || req.headers.has("origin")) return json(403,{error:"Unavailable"});
    const raw=await req.text(), now=Date.now();
    if (raw.length>8192 || !Distribution.macAuth(req.headers,raw,Netlify.env.get("EDITS_WORKER_TOKEN"),now))
      return json(401,{error:"Machine authentication required"});
    let a;
    try { a=JSON.parse(raw); } catch { return json(400,{error:"Invalid request"}); }
    const result=await Distribution.worker(stores(context).desk,a,now);
    return json(result.ok?200:409,result);
  }
  /* a cover Webmaster put on the desk (16 Nov 2026): public, the picture only (it goes on the song page anyway;
     GitHub fetches it to build the page). Nothing else on the desk is reachable without a key. */
  if (req.method === "GET" && path.startsWith("cover/")) return S.coverResponse(stores(context).desk, path.slice("cover/".length));
  /* a release's cover from its Artwork link (26 Nov 2026): public like the desk covers, the picture only, at an
     address only the board hands out (netlify/lib/artwork.mjs) */
  if (req.method === "GET" && path.startsWith("artwork/")) {
    const desk = stores(context).desk;
    const releases = await S.listReleases(desk).catch(() => []);
    const saKey = Netlify.env.get("GOOGLE_SA_KEY");
    return artworkResponse(desk, path.slice("artwork/".length), { releases, secret: artSecret(), drive: saKey ? driveClient(saKey) : null, why: url.searchParams.get("why") === "1" });
  }
  /* the profile masters and the sized copies (29 Nov 2026): public like the desk covers, the picture only, no login
     and no expiry, always the latest upload. A bot puts them on Spotify and the rest through an ordinary browser,
     which has no connector key, and they go on public profiles anyway. Luke: "i want hq to just save the image so
     they can download it easily". It downloads under a name with its real size; ?view=1 shows it instead. The bots'
     screenshots of a profile (shot-<slot>) are NOT public: they go through the login below, as before. */
  const fileName = req.method === "GET" && path.startsWith("profile-file/") ? profileFileName(path) : null;
  if (fileName !== null && !fileName.startsWith("shot-")) {
    if (!P.profileFileIsPublic(fileName) || url.searchParams.get("sample") === "1") return json(404, { error: "Not found" });
    return P.profileFileResponse(stores(context).desk, fileName, { view: url.searchParams.get("view") === "1" });
  }
  const login = await pageLogin(req);
  if (login && !isAdmin(login)) return json(403, { error: "This login can't open HQ yet." });
  const luke = !!login;
  const role = luke ? "luke" : await keyRole(req);
  if (!role) return json(401, { error: "Not logged in" });
  /* a bot's screenshot of a profile. Luke, Claude and the bots may read one.
     A bot is refused everywhere else on /api/staff. */
  if (fileName !== null) {
    if (url.searchParams.get("sample") === "1") return json(404, { error: "Not found" });
    return P.profileFileResponse(stores(context).desk, fileName, { login: true });
  }
  if (role === "bot") return json(403, { error: "The bots use the connector at /mcp" });
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (luke && origin && origin !== url.origin) return json(403, { error: "Forbidden" });
  }
  const sample = url.searchParams.get("sample") === "1";
  const now = Date.now();
  const me = role === "luke" ? "Luke" : "Claude";
  if (path === "distribution") {
    if (login?.owner !== true || sample) return json(403,{error:"Owner login required."});
    const store=stores(context).desk;
    if (req.method==="GET") {
      const result=await Distribution.inspect(store,url.searchParams.get("id"),now);
      return json(result.ok?200:404,result);
    }
    if (req.method!=="POST"||req.headers.get("origin")!==url.origin) return json(403,{error:"Use the HQ release page."});
    const b=await bodyOf(req);
    if(!b.value || typeof b.value!=="object")return json(400,{error:"Invalid request."});
    const result=await Distribution.owner(store,b.value,now);
    return json(result.ok?200:409,result);
  }

  /* 24 Nov 2026, Luke: "lets fully remove the money section". GET month-close.csv and POST sort are gone. */
  /* 24 Nov 2026: the one-time move to badscandal books. Luke's login only (not Claude's key), never the sample. */
  if (path === "money-export" && req.method === "GET") {
    if (role !== "luke") return json(403, { error: "Only Luke downloads the money export" });
    if (sample) return json(404, { error: "Not in the sample" });
    const out = await exportMoney(stores(context).desk, now);
    return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
      "content-disposition": `attachment; filename="hq-money-export-${S.spDay(now)}.json"` } });
  }
  if (path === "fields" && req.method === "GET") return json(200, { today: S.spDay(now), packFields: S.packFieldsOut(), releaseSteps: S.releaseStepsOut() });
  if (path === "board" && req.method === "GET") {
    if (sample) return reply(req, 200, { sample: true, ...sampleBoard(now), auto: C.sampleAuto(now), accountHealth: sampleReport(now), needs: C.needsCount(await sampleNeedsDesk(now), S.spDay(now), now) }, NO_STORE);
    const st = stores(context);
    /* 26 Nov 2026 (Luke: "it loads kinda slowly when you go to the needs you page"): what doesn't depend on
       each other is read side by side (it was one after another), the sheet may answer from its copy
       (hq-load SHEET_STALE_OK), and Server-Timing says where the time went.
       30 Nov 2026 (Luke: "make the whole hq app faster some things are slow to load"): it was still eight round
       trips in a row (the release check, then the desk in two rounds, then the cards beside four more for the
       account health) and 14 blobs were read twice or more (releases.json four times). Now EVERYTHING is asked
       for at once, through a view of the desk that reads each blob once for this request (netlify/lib/
       read-once.mjs); the cards and the account health no longer wait for the desk. Nothing is kept between
       requests: the board after one of Luke's POSTs reads the desk again, every time. */
    const t0 = Date.now(), lap = {}, own = {}, blobs = meter();
    const timed = (name, p) => Promise.resolve(p).finally(() => { lap[name] = Date.now() - t0; });
    const part = (name, p) => { const s0 = Date.now(); return Promise.resolve(p).finally(() => { own[name] = Date.now() - s0; }); };
    const later = context && typeof context.waitUntil === "function" ? (p) => { try { context.waitUntil(p); } catch {} } : null;
    const readAll = () => {
      const view = { desk: readOnce(st.desk, blobs), cache: readOnce(st.cache, blobs, { once: false }) }, ig = readOnce(igStore(context), blobs);
      /* releases sent before the pipeline changed (15 Nov 2026): reads first, writes once per release */
      const upgrade = timed("upgrade", S.upgradeReleases(view.desk, now).catch(() => null));
      const deskP = timed("desk", S.loadDesk(view.desk, now));
      /* L6: what happened to each song-page request (the Pages tab's tiles) */
      const pagesP = timed("pages", S.songPages(view.desk, now).catch(() => []));
      /* a stuck profile job is asked about by the hourly job (pushhourly.mjs), not by opening the page (18 Nov 2026).
         account health reads the desk and the stored Instagram copy. A failure here must not blank the board.
         the board hands Claude every message, so it counts as Claude having READ them (11 Nov 2026, review:
         a round that reads the desk this way left Luke's answers to Claude "Not read yet" for good); the marks
         are written once the desk is read, so this board still shows what stood before it */
      const all = Promise.all([deskP, timed("sheet", hqLoader(view, later, part)().catch(() => null)), pagesP,
        timed("auto", C.boardAuto(view.desk, now, deskP).catch(() => null)),
        timed("health", loadReport({ store: view.desk, ig, now, builds: pagesP }).catch(() => null)),
        role === "claude" ? deskP.then(() => Promise.all([S.touchSeen(view.desk, now, "Claude", "board"), S.touchRead(view.desk, now, "Claude")])) : null]);
      all.catch(() => {});
      return { view, ig, upgrade, all };
    };
    let r = readAll();
    /* the release check ran beside the rest: when it CHANGED a release (once per release, after a pipeline change),
       what was read beside it is from before the change, so the desk is read again */
    const up = await r.upgrade;
    if (up && Array.isArray(up.changed) && up.changed.length) r = readAll();
    const [desk, hqAns, pageBuilds, auto, accountHealth] = await r.all;
    /* the ONE Needs you count (C.needsCount): the phone's line and the needs_you tool say the same number */
    const counted = await timed("needs", needsDesk(r.view.desk, now, { desk, auto, report: accountHealth, ig: r.ig }));
    const cap = hqAns && hqAns.money && hqAns.money.cap;
    counted.notRead = cap && Array.isArray(cap.notRead) ? cap.notRead : [];
    counted.lukeTasks = (hqAns && hqAns.team && hqAns.team.tasks) || [];
    /* 29 Nov 2026 (Songs): the sheet's songs, so a dispute whose song is on no card becomes a notification */
    counted.sheetSongs = S.sheetSongTitles(hqAns);
    const needs = C.needsCount(counted, S.spDay(now), now);
    const body = { ...S.board(desk, now, hqAns && hqAns.team ? hqAns : null, { artworkUrl: artworkUrlFor }), pageBuilds, hqRead: !!(hqAns && hqAns.team), accountHealth, needs, ...(auto ? { auto } : {}), keys: { bots: !!Netlify.env.get("STAFF_BOT_KEY"), claude: !!Netlify.env.get("STAFF_CLAUDE_KEY") } };
    lap.total = Date.now() - t0;
    /* blobs = the time at least one blob call was on its way; google / meta / fx = the calls out, when one was made */
    const timing = [timingPart("blobs", blobs.ms, `${blobs.n} calls, ${blobs.reused} reused`), ...["google", "meta", "fx", "deskside"].filter((k) => own[k] !== undefined).map((k) => timingPart(k, own[k])),
      ...Object.entries(lap).map(([k, v]) => timingPart(k, v))];
    return reply(req, 200, body, NO_STORE, timing);
  }
  if (path === "trace" && req.method === "GET") return sample ? json(200, { sample: true, trace: [] }) : json(200, { trace: await S.getTrace(stores(context).desk) });
  if (path === "workspace" && req.method === "GET") {
    const ws = String(url.searchParams.get("ws") || "");
    /* 5 Dec 2026 (style banks): a style whose bank runs low is a plain line on Social Farm's own Home (never on
       BADSCANDAL's Needs you, push, needs_you or luke_briefing). A store that can't be read adds nothing.
       5 Dec 2026 (red messages): next to them, each held edit nothing was seen of 48 h after it was taken ("red:<edit>");
       the message to Luke and Lilian about it comes from the hourly job (banks.mjs redAlerts). */
    /* 6 Dec 2026 (Social Farm UI overhaul): the Farm's header counts these lines too (W.farmNeeds) */
    // Dashboard reads need account history only. Avoid loading alert queues and
    // sending the desk roster, messages or decisions to the browser.
    if (ws === "farm" && url.searchParams.get("view")==="accounts") {
      try {
        return json(200, await W.accountHistory(sample ? null : stores(context).desk, now, sample));
      } catch { return json(503,{error:"Account history unavailable"}); }
    }
    if (sample) { const v = W.sampleWorkspace(ws, now); if (ws === "farm") { v.needs = [...(v.needs || []), ...sampleLow(), ...sampleRed(now)]; v.auto = W.farmNeeds(v.auto, v.needs); } return json(200, v); }
    try {
      const st = stores(context);
      const v = await W.view(st.desk, now, ws);
      if (ws === "farm") {
        /* 8 Dec 2026 (the bots' round 2): accounts short of approved edits through tomorrow, and the accounts' open issues */
        const [lowL, redL, upL] = await Promise.all([B.lowStock(st.edits()).catch(() => []), B.redLines(st.edits(), now).catch(() => []), U.farmLines(st.edits(), now).catch(() => [])]);
        v.needs = [...(v.needs || []), ...lowL, ...redL, ...upL];
        v.auto = W.farmNeeds(v.auto, v.needs);
      }
      return json(200, v);
    }
    catch (e) { if (e && e.name === "StaffError") return json(400, { error: e.message }); throw e; }
  }
  if (path === "release" && req.method === "GET") {
    /* one whole release, lyrics and log included (11 Nov 2026: the board no longer carries them) */
    const id = String(url.searchParams.get("id") || "").slice(0, 60);
    const desk = sample ? null : stores(context).desk;
    const [list, sightings] = sample ? [sampleReleases(now), sampleSightings(now)] : await Promise.all([S.listReleases(desk), S.getSightings(desk)]);
    const r = list.find((x) => x.id === id);
    return r ? json(200, { ok: true, ...(sample ? { sample: true } : {}), release: S.releaseView(r, S.spDay(now), { sightings }) }) : json(404, { error: "There is no release with that id. Refresh the page." });
  }
  if (sample) return json(200, { ok: true, sample: true }); /* the sample never writes */

  const st = stores(context);
  const roster = await S.getRoster(st.desk);
  const upload = path === "profile-master" || path === "profile-version";
  const b = req.method === "GET" ? { value: {} } : await bodyOf(req, { upload, raw: upload });
  if (b.tooBig) return json(413, { error: "Too large" });
  if (b.bad || !b.value || typeof b.value !== "object") return json(400, { error: "Bad request" });
  const a = b.value;
  try {
    if (path === "workspace" && req.method === "POST") return json(200, { ok: true, ...(await W.workspaceAct(st.desk, now, { ...a, by: me })) });
    if (path === "message" && req.method === "POST") {
      /* 5 Dec 2026: from "Luke" whoever wrote it on the page (the desk's rules key on it); sentBy = the person when it is not
         the owner's login (keyed on the owner flag, never on the name: review fix) */
      const r = await S.sendMessage(st.desk, now, roster, { from: me, to: a.to, text: a.text, needs: a.needs, re: a.re, options: a.options, note: a.note, answers: a.answers, questions: a.questions, about: a.about,
        /* 2 Jan 2027 (co-owner): identity, not a capability: a co-owner's message carries her own name */
        ...(luke && !isRealOwner(login) ? { sentBy: login.name } : {}) });
      if (role === "claude" && asksLuke(r.message)) await pushAfter(context, st, now);
      return json(200, { ok: true, message: r.message, settled: r.settled });
    }
    if (path === "resolve" && req.method === "POST") return json(200, { ok: true, message: await S.resolveMessage(st.desk, now, roster, { id: a.id, by: me, note: a.note }) });
    /* 29 Nov 2026 (Songs): Luke's "Mark released" on a song's page: { id or song, spotify_link, on?, unmark? }.
       His login only (Claude's key gets 403: the bots confirm through mark_released). The same rule as the tool. */
    if ((path === "released" || path === "release/released") && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke marks a song released from the page" });
      const r = await S.markReleased(st.desk, now, roster, { by: "Luke", id: a.id, song: a.song, spotify_link: a.spotify_link, on: a.on, unmark: a.unmark === true });
      const sightings = await S.getSightings(st.desk).catch(() => null);
      return json(200, { ok: true, id: r.id, title: r.title, out: r.out, outState: r.outState, changed: r.changed, release: S.releaseView(r.release, S.spDay(now), { sightings }) });
    }
    if (path.startsWith("release") && req.method === "POST") {
      const sightings = await S.getSightings(st.desk).catch(() => null);
      const view = (r) => S.releaseView(r, S.spDay(now), { sightings });
      if (path === "release") return json(200, { ok: true, release: view(await S.saveRelease(st.desk, now, roster, { by: me, id: a.id, title: a.title, date: a.date, pack: a.pack })) });
      if (path === "release/send") {
        const r = await S.sendRelease(st.desk, now, roster, { by: me, id: a.id, anyway: a.anyway === true });
        return json(200, { ok: true, release: view(r.release), already: r.already, told: !!r.told, alreadyOut: !!r.alreadyOut, sentWithout: r.without || [] });
      }
      if (path === "release/date") { const r = await S.moveRelease(st.desk, now, roster, { by: me, id: a.id, date: a.date }); return json(200, { ok: true, release: view(r.release), moved: r.moved, told: !!r.told }); }
      if (path === "release/cancel") { const r = await S.cancelRelease(st.desk, now, roster, { by: me, id: a.id }); return json(200, { ok: true, release: view(r.release), told: !!r.told }); }
      if (path === "release/remove") return json(200, { ok: true, ...(await S.removeRelease(st.desk, now, roster, { by: me, id: a.id })) });
      if (path === "release/step") return json(200, { ok: true, release: view(await S.setStep(st.desk, now, roster, { by: me, id: a.id, step: a.step, status: a.status, note: a.note, link: a.link, done_on: a.done_on, due: a.due })) });
      /* Luke's approval of the pitch or the final lyrics (batch 3): Luke only, never Claude's key */
      if (path === "release/approve") {
        if (role !== "luke") return json(403, { error: "Only Luke approves the pitch or the final lyrics" });
        return json(200, { ok: true, release: view(await S.approveRelease(st.desk, now, roster, { by: me, id: a.id, what: a.what, text: a.text, withdraw: a.withdraw === true })) });
      }
    }
    if (path === "sighting" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke answers what a song in Spotify for Artists is" });
      const r = await S.answerSighting(st.desk, now, roster, { by: me, key: a.key, answer: a.answer, label: a.label, note: a.note, id: a.id });
      return json(200, { ok: true, answer: r.answer, release: r.release ? S.releaseView(r.release, S.spDay(now), { sightings: r.sightings }) : null, told: !!(r.told || r.sending), sightings: r.sightings });
    }
    if (path === "config" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke switches the bots' key" });
      return json(200, { ok: true, config: await S.setConfig(st.desk, now, { botsOn: a.botsOn }) });
    }
    if (path === "case" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke decides a case" });
      const item = await S.decideCase(st.desk, now, roster, { by: "Luke", id: a.id, choice: a.choice, text: a.text });
      return json(200, { ok: true, case: S.caseOut(item) });
    }
    /* v18 (21 Nov 2026): Luke answers a sign-in, access, task or "waiting on your yes" ask from its card.
       29 Nov 2026 (Home): {key, choice: "clear"} is the ✕ on a notification: the mark only, no `to`, no text,
       and no message goes to a bot (S.markNeedDone). A red account's key ("a:…") is cleared this way.
       30 Nov 2026: {key: "x:…", choice: "clear", print} is the ✕ on one of the page's own alerts, kept on the desk so
       it is gone on his other devices too ("forget" takes it off again); the board hands them back as needs.cleared. */
    if (path === "need" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke answers his own asks" });
      return json(200, await S.markNeedDone(st.desk, now, roster, { by: "Luke", key: a.key, to: a.to, text: a.text, done: a.done, choice: a.choice, needs: a.needs, print: a.print }));
    }
    /* 25 Nov 2026: Luke's call for this month: keep ads running past the stop line (or take it back with off).
       His login only, from our own page (an Origin is required here); Claude's key and the bots get 403. */
    if (path === "capover" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke keeps the ads running past the stop line" });
      if (req.headers.get("origin") !== url.origin) return json(403, { error: "Forbidden" });
      return json(200, await S.setCapOverride(st.desk, now, roster, { by: "Luke", note: a.note, off: a.off === true }));
    }
    if (path === "card" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke answers a card" });
      const card = await C.answerCard(st.desk, now, roster, { by: "Luke", id: a.id, choice: a.choice, text: a.text });
      await pingNames(st.desk, now, [card.owner], { kind: "card", id: card.id }).catch(() => null);
      const view = C.botCard(card);
      return json(200, { ok: true, id: view.id, status: view.status, version: view.version, line: view.line, may_act: view.may_act });
    }
    if (path === "auto" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke changes this" });
      await C.setAuto(st.desk, now, { by: "Luke", roster, tapsCountAsYes: a.tapsCountAsYes, webhook: a.webhook });
      return json(200, { ok: true, auto: C.autoPublic(await C.getAuto(st.desk), roster) });
    }
    if (path === "seed" && req.method === "PUT") {
      const done = [];
      if (a.roster) { await S.setRoster(st.desk, a.roster); done.push("roster"); }
      /* a seed's income sources are ignored since 24 Nov 2026 (money is no longer on HQ); the stored list is not touched */
      if (typeof a.guide === "string") { await S.setGuide(st.desk, now, a.guide); done.push("guide"); }
      return json(200, { ok: true, done });
    }
    if (path === "profile-master" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke uploads a master from the page" });
      return json(200, { ok: true, ...(await P.saveProfileMaster(st.desk, now, roster, { by: "Luke", kind: a.kind, image_base64: a.image_base64 })) });
    }
    /* 24 Nov 2026, Luke: "give me an option to try again, which will go straight to the bot". Luke only. */
    if (path === "profile-retry" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke asks a bot to try again" });
      return json(200, { ok: true, ...(await P.retryProfile(st.desk, now, roster, { by: "Luke", platform: a.platform })) });
    }
    if (path === "profile-version" && req.method === "POST") {
      if (role !== "luke") return json(403, { error: "Only Luke's page stores a sized copy" });
      return json(200, { ok: true, ...(await P.saveProfileVersion(st.desk, now, roster, { by: "Luke", slot: a.slot, image_base64: a.image_base64, source: "resized" })) });
    }
  } catch (e) {
    if (e && e.name === "StaffError") return json(e.code === "not_found" ? 404 : e.code === "busy" ? 503 : 400, { error: e.message, ...(e.missing ? { missing: e.missing } : {}), ...(e.anyway ? { canSendAnyway: true } : {}) });
    console.error("staff api failed", e?.name || e);
    return json(500, { error: "Could not save that" });
  }
  return json(404, { error: "Not found" });
}

export default async (req, context) => {
  const path = new URL(req.url).pathname.replace(/\/$/, "");
  /* song pages (16 Nov 2026): Luke's "Yes, correct" asks GitHub to build the page. ONLY the published site:
     a deploy preview has its own throwaway desk, and must never publish to main. */
  S.useSongDispatch(context?.deploy?.context === "production" ? (job) => dispatchSongJob({ GITHUB_SONG_TOKEN: Netlify.env.get("GITHUB_SONG_TOKEN") }, job) : null);
  /* the build reports (A2, 17 Nov 2026): public files, no key; the published site only */
  S.useSongReports(context?.deploy?.context === "production" ? (id) => readSongReport(id) : null);
  try {
    if (path === "/mcp" || path.startsWith("/mcp/")) return await mcp(req, context);
    if (path.startsWith("/api/staff/")) return await api(req, context, path.slice("/api/staff/".length));
  } catch (e) {
    console.error("staff failed", e?.name || e);
    return json(500, { error: "Something went wrong" });
  }
  return json(404, { error: "Not found" });
};

export const config = { path: ["/mcp", "/mcp/*", "/api/staff/*"] };
