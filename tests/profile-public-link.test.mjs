/* Profile masters are plain public links (29 Nov 2026). A bot's report: it "can't open your new 1612 x 1612 photo
   master in HQ, because the link only works with the HQ connector's login". The bots put profile images up through a
   normal browser, which has no connector login. Luke: "i want hq to just save the image so they can download it
   easily". So the two masters and the sized copies answer without a login, as a download named after the real size,
   always the latest upload. The bots' check screenshots (shot-<slot>) stay behind the login.
   Made-up pictures only (a PNG or JPG header with a width and a height). No platform is ever called. */
import { BOTS } from "../netlify/lib/offhq.mjs"; BOTS.closed = false; /* 22 Dec 2026: the bots are retired; this file tests their old tools */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as S from "../netlify/lib/staff.mjs";
import * as P from "../netlify/lib/profile-images.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { SERVER } from "../netlify/lib/mcp.mjs";
import { callTool, INSTRUCTIONS, TOOLS, instructionsFor } from "../netlify/lib/staff-tools.mjs";
import { makeSession, sessionCookie } from "../netlify/lib/session.mjs";

const FAKE = new URL("./fixtures/fake-blobs.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === "@netlify/blobs" ? { url: FAKE, shortCircuit: true } : next(spec, ctx); } });
const ENV = { ADMIN_KEY: "made up horse", STAFF_BOT_KEY: "bot-key-for-tests-0123456789", STAFF_CLAUDE_KEY: "claude-key-for-tests-0123456789" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
const { default: staff } = await import("../netlify/functions/staff.mjs");
const { getStore } = await import("./fixtures/fake-blobs.mjs");
const ctx = { ip: "203.0.113.9", deploy: { context: "production" } };
const cookie = sessionCookie(await makeSession("made up horse")).split(";")[0];
const api = (path, init = {}) => staff(new Request("https://badscandal.com/api/staff/" + path, init), ctx);

const NOW = Date.parse("2026-11-29T15:00:00Z");
const R = S.DEFAULT_ROSTER;
const png = (w, h) => {
  const b = Buffer.alloc(32);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write("IHDR", 12, "latin1"); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
};
/* a JPG: start of image, then a baseline frame header carrying the height and the width */
const jpg = (w, h) => {
  const b = Buffer.alloc(40);
  Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08]).copy(b, 0);
  b.writeUInt16BE(h, 7); b.writeUInt16BE(w, 9);
  return b;
};
const b64 = (buf) => buf.toString("base64");
const tool = (name) => TOOLS.find((t) => t.name === name);
const PUBLIC_HEADERS = { "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'", "x-robots-tag": "noindex, nofollow" };

test("the master photo and banner answer 200 with no login, as a download named after the real size", async () => {
  const desk = getStore({ name: "staff" });
  const photo = jpg(1612, 1612);
  await P.saveProfileMaster(desk, NOW, R, { by: "Luke", kind: "photo", image_base64: b64(photo) });
  await P.saveProfileMaster(desk, NOW, R, { by: "Luke", kind: "banner", image_base64: b64(png(4000, 1714)) });

  const res = await api("profile-file/master-photo"); /* no cookie, no key: a bot's ordinary browser */
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/jpeg");
  assert.equal(res.headers.get("content-disposition"), 'attachment; filename="badscandal-photo-1612x1612.jpg"');
  assert.equal(res.headers.get("cache-control"), "public, max-age=60", "a new upload shows within a minute");
  for (const [k, v] of Object.entries(PUBLIC_HEADERS)) assert.equal(res.headers.get(k), v, k);
  assert.equal(res.headers.get("set-cookie"), null);
  assert.ok(Buffer.from(await res.arrayBuffer()).equals(photo), "the bytes Luke uploaded, untouched");

  const banner = await api("profile-file/master-banner");
  assert.equal(banner.status, 200);
  assert.equal(banner.headers.get("content-type"), "image/png");
  assert.equal(banner.headers.get("content-disposition"), 'attachment; filename="badscandal-banner-4000x1714.png"');

  /* ?view=1 shows it in the browser instead of downloading it */
  const view = await api("profile-file/master-photo?view=1");
  assert.equal(view.status, 200);
  assert.equal(view.headers.get("content-disposition"), 'inline; filename="badscandal-photo-1612x1612.jpg"');
  for (const [k, v] of Object.entries(PUBLIC_HEADERS)) assert.equal(view.headers.get(k), v, k);

  /* a login changes nothing: Luke's page and a bot with its key get the same file */
  assert.equal((await api("profile-file/master-photo", { headers: { cookie } })).status, 200);
  assert.equal((await api("profile-file/master-photo", { headers: { authorization: "Bearer " + ENV.STAFF_BOT_KEY } })).status, 200);
  /* the sample never shows the real desk's picture */
  assert.equal((await api("profile-file/master-photo?sample=1")).status, 404);
  assert.equal((await api("profile-file/master-photo?sample=1", { headers: { cookie } })).status, 404);
});

test("a sized copy answers 200 with no login, named after its slot; the link always serves the latest upload", async () => {
  const desk = getStore({ name: "staff" });
  await P.saveProfileVersion(desk, NOW, R, { by: "Luke", slot: "spotify-header", image_base64: b64(png(2660, 1140)), source: "resized" });
  const copy = await api("profile-file/slot-spotify-header");
  assert.equal(copy.status, 200);
  assert.equal(copy.headers.get("content-type"), "image/png");
  assert.equal(copy.headers.get("content-disposition"), 'attachment; filename="badscandal-spotify-header-2660x1140.png"');
  assert.equal(copy.headers.get("cache-control"), "public, max-age=60");
  assert.equal((await api("profile-file/slot-spotify-header?view=1")).headers.get("content-disposition"), 'inline; filename="badscandal-spotify-header-2660x1140.png"');
  assert.equal((await api("profile-file/slot-spotify-header?sample=1")).status, 404);

  /* Luke uploads a new photo: the same link, the new file, no expiry and nothing to renew */
  const next = png(2000, 2000);
  await P.saveProfileMaster(desk, NOW + 60000, R, { by: "Luke", kind: "photo", image_base64: b64(next) });
  const again = await api("profile-file/master-photo");
  assert.equal(again.headers.get("content-type"), "image/png");
  assert.equal(again.headers.get("content-disposition"), 'attachment; filename="badscandal-photo-2000x2000.png"');
  assert.ok(Buffer.from(await again.arrayBuffer()).equals(next));
});

test("a bot's check screenshot still needs the login: 401 without, and the public door never serves one", async () => {
  const desk = getStore({ name: "staff" });
  await P.markProfileUploaded(desk, NOW + 120000, R, { by: "Kevin", slot: "tiktok-photo", result: "not_mine", page: "https://example.com/made-up", screenshot_base64: b64(png(40, 40)) });
  const out = await api("profile-file/shot-tiktok-photo");
  assert.equal(out.status, 401);
  assert.equal(out.headers.get("content-type"), "application/json; charset=utf-8", "the login answer, never the picture");
  assert.equal((await api("profile-file/shot-tiktok-photo?view=1")).status, 401);
  assert.equal((await api("profile-file/shot-tiktok-photo", { headers: { authorization: "Bearer wrong-key-0123456789" } })).status, 401);
  const ok = await api("profile-file/shot-tiktok-photo", { headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "image/png");
  assert.equal(ok.headers.get("cache-control"), "private, no-store", "exactly as before");
  assert.equal(ok.headers.get("content-disposition"), null, "exactly as before");
  /* the rule is in the library too: without the login flag a screenshot is not found */
  assert.equal((await P.profileFileResponse(desk, "shot-tiktok-photo")).status, 404);
  assert.equal((await P.profileFileResponse(desk, "shot-tiktok-photo", { login: true })).status, 200);
  assert.equal(P.profileFileIsPublic("shot-tiktok-photo"), false);
  assert.equal(P.profileFileIsPublic("master-photo"), true);
  assert.equal(P.profileFileIsPublic("slot-spotify-header"), true);
});

test("an unknown key is 404, and nothing else on the desk opened up", async () => {
  for (const name of ["master-video", "master-photo.jpg", "slot-not-a-slot", "slot-deezer-photo", "..%2Fcovers%2Fx", "profiles", "%E0%A4%A", "master-photo/extra", "%20"]) {
    const res = await api("profile-file/" + name);
    assert.equal(res.status, 404, name);
    assert.equal(res.headers.get("content-disposition"), null, name);
  }
  /* only a GET is public */
  assert.equal((await api("profile-file/master-photo", { method: "POST", body: "{}" })).status, 401);
  assert.equal((await api("profile-file/master-photo", { method: "DELETE" })).status, 401);
  /* the rest of /api/staff still wants the login */
  for (const path of ["board", "fields", "trace", "release?id=x", "profile-file-list", "profile-master"]) assert.equal((await api(path)).status, 401, path);
  assert.equal((await api("profile-master", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "photo", image_base64: b64(png(10, 10)) }) })).status, 401, "nobody uploads without the login");
});

test("the tools tell a bot the link is public and how to use it; no Authorization header any more", async () => {
  const d = memoryDesk();
  const saved = await P.saveProfileMaster(d, NOW, R, { by: "Luke", kind: "banner", image_base64: b64(png(4000, 1714)) });
  await P.saveProfileVersion(d, NOW, R, { by: "Luke", slot: "spotify-header", image_base64: b64(png(2660, 1140)), source: "resized" });
  const SAYS = /url is a public link: open it in your browser, it downloads the file; then upload it/;

  const master = await callTool(tool("profile_master"), { bot: "Atlas", slot: "spotify-header" }, { store: d, now: NOW, role: "bot" });
  assert.equal(master.url, "https://badscandal.com/api/staff/profile-file/master-banner");
  assert.equal(master.copy_url, "https://badscandal.com/api/staff/profile-file/slot-spotify-header");
  assert.match(master.how, SAYS);
  assert.match(master.how, /copy_url/);

  const jobs = await callTool(tool("profile_jobs"), { bot: "Atlas" }, { store: d, now: NOW, role: "bot" });
  assert.ok(jobs.jobs.some((j) => j.kind === "rework") && jobs.jobs.some((j) => j.kind === "upload"), "both kinds of job are checked");
  for (const j of jobs.jobs) {
    assert.match(j.master.url, /^https:\/\/badscandal\.com\/api\/staff\/profile-file\/master-banner$/);
    assert.match(j.how, /public link/, j.slot);
  }
  assert.match(jobs.note, /public link/);

  /* what HQ sends a bot when Luke uploads, and Luke's "Try again" */
  assert.ok(saved.told.includes("Atlas"));
  const mail = (await S.listMessages(d, NOW)).filter((m) => m.from === "HQ" && m.to === "Atlas");
  assert.equal(mail.length, 1);
  assert.match(mail[0].text, /public link/);
  const retry = await P.retryProfile(d, NOW + 1000, R, { by: "Luke", platform: "spotify" });
  assert.equal(retry.sent, true);
  const again = (await S.listMessages(d, NOW + 1000)).find((m) => m.from === "Luke" && m.to === "Atlas");
  assert.match(again.text, /public link/);

  assert.match(tool("profile_master").description, SAYS);
  assert.match(tool("profile_jobs").description, /public link/);
  assert.match(instructionsFor("Atlas", R), /public link: open it in your browser, it downloads the file/);
  /* 29 Nov 2026 (Songs): the public links added no version of their own; mark_released made it 1.25.0 */
  assert.match(SERVER.version, /^1\.32\.0$/); /* 11 Dec 2026: the YouTube push goes out as soon as both apps are up, 10 minutes apart */ /* 10 Dec 2026: HQ pushes Laura each video */ /* 5 Dec 2026 (style banks): posting_check and post_seen moved it from 1.25.0 */

  const said = [JSON.stringify(master), JSON.stringify(jobs), mail[0].text, again.text, tool("profile_master").description, tool("profile_jobs").description,
    tool("profile_rework").description, tool("profile_uploaded").description, INSTRUCTIONS, instructionsFor("Atlas", R), instructionsFor("Laura", R), instructionsFor("Kevin", R)];
  for (const text of said) {
    assert.doesNotMatch(text, /Authorization/i);
    assert.doesNotMatch(text, /not public|not a public link/i);
  }
  const lib = readFileSync(new URL("../netlify/lib/profile-images.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(lib, /Authorization header|not a public link|They are not public/);
});

test("Instagram is connected under Profiles now, and the words say so", async () => {
  const IG = await import("../netlify/lib/instagram.mjs");
  assert.match(IG.SAY.missing, /Profiles › Instagram/);
  const res = await callTool(tool("instagram"), { bot: "Kevin" }, { store: memoryDesk(), now: NOW, role: "bot", ig: () => memoryDesk() });
  assert.match(res.how, /Profiles › Instagram/);
  for (const file of ["../netlify/lib/staff-tools.mjs", "../netlify/lib/instagram.mjs"]) assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), "utf8"), /Ads › Instagram/, file);
});
