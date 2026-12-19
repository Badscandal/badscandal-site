// 19 Dec 2026: An unpaired destination must prompt for a connection and cannot fall back to a named publisher.
/* Content clarity, round 4 (15 Dec 2026, js/hq-edits.js). The upload is driven against the REAL server functions
   (netlify/lib/posts.mjs beginOwn / chunkOwn / commitOwn) over an in-memory store, so what is pinned is the actual
   retry behaviour, not a mock of it:
   - Pause lands between pieces; Resume sends only the pieces HQ lacks; one video results;
   - the last step cannot be paused; when its answer is lost, Try again asks HQ first and the video is never saved
     twice ("already in the Library" ends the job);
   - after a reload (a fresh page, the same file chosen again) the upload continues from the pieces HQ has;
   - nothing about the video is stored on the device;
   - the Library card says who posts YouTube once; the move sheet never names a video by its internal key.
   Every name and byte is made up. No browser, no network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import * as P from "../netlify/lib/posts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const JS = read("js/hq-edits.js");
const NOW = Date.parse("2026-12-15T12:00:00Z");
const hex = async (b) => Buffer.from(await webcrypto.subtle.digest("SHA-256", b)).toString("hex");
const tick = () => new Promise((r) => setImmediate(r));

/* a page wired to the real upload functions; `hooks` let a test lose an answer or act between pieces */
function page(store, hooks = {}) {
  const mem = {}, on = {}, log = [];
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const doc = { addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false, activeElement: null };
  const real = async (fn) => { try { return { s: 200, j: await fn() }; } catch (e) { if (!e || !e.status) throw e; return { s: e.status, j: { error: e.message, ...(e.code ? { code: e.code } : {}) } }; } };
  const postJSON = async (url, body) => {
    const sub = url.replace("/api/edits/", "");
    log.push("POST " + sub);
    if (sub === "posts/upload/begin") return real(() => P.beginOwn(store, body, NOW, "Luke", {}));
    if (sub === "posts/upload/commit") {
      const res = await real(() => P.commitOwn(store, body, NOW, "Luke"));
      if (hooks.loseCommit && hooks.loseCommit()) throw new Error("the answer never arrived");
      return res;
    }
    return { s: 200, j: { ok: true } };
  };
  const fetchStub = async (url, o) => {
    const u = new URL(url, "http://local.test"), i = u.searchParams.get("i");
    log.push("PIECE " + i);
    if (hooks.hold) return new Promise((ok, no) => {
      o.signal.addEventListener("abort", () => no(new Error("aborted")));
      hooks.timer();
    });
    const res = await real(() => P.chunkOwn(store, u.searchParams.get("name"), i, new Uint8Array(o.body), o.headers["x-chunk-sha256"], NOW));
    if (hooks.afterPiece) hooks.afterPiece(Number(i));
    return { ok: res.s === 200, json: async () => res.j };
  };
  const win = { localStorage: ls, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {},
    HQ: { sample: false, me: { owner: true, name: "Luke" }, getJSON: () => new Promise(() => {}), postJSON },
    HQWorkspace: { current: () => "farm", mode: () => "content", select() {} } };
  const ctx = { window: win, document: doc, localStorage: ls, AbortController, setTimeout: (f,ms) => { if (ms === 120000) hooks.timer=f; return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, navigator: {}, location: { search: "" },
    IntersectionObserver: undefined, fetch: fetchStub, crypto: webcrypto, Uint8Array, URL: { createObjectURL: () => "", revokeObjectURL() {} } };
  win.window = win; win.document = doc;
  vm.createContext(ctx); vm.runInContext(JS, ctx);
  const E = win.HQEdits, st = E.state();
  st.sub = "post"; st.post = "ready"; st.posts = { items: [], banks: [], taken: [], pages: [] };
  const click = (attrs) => { const t = { hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null) }; t.closest = (s) => (s === "#editsBody" || Object.keys(attrs).some((k) => s.includes("[" + k + "]")) ? t : null); for (const fn of on.click || []) fn({ target: t, preventDefault() {} }); };
  const select = files => {
    const target={files,hasAttribute:k=>k==="data-upfile",getAttribute:()=>null,closest:()=>null};
    for(const fn of on.change||[])fn({target});
  };
  return { E, st, log, mem, click, select, logout: () => (on["hq:login"] || []).forEach(fn => fn({})) };
}
const video = (bytes, name = "clip.mp4") => ({ name, type: "video/mp4", size: bytes.byteLength, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const big = () => { const b = new Uint8Array(7 * 1024 * 1024); for (let i = 0; i < b.length; i += 4099) b[i] = (i * 7) & 255; return b; };   /* three pieces of 3 MB */
const own = async (store) => (await P.listPosts(store, NOW, {})).items.filter((x) => /^up/.test(x.id));

test("Pause lands between pieces, Resume sends only what HQ lacks, and one video results", async () => {
  const store = memoryDesk(), bytes = big();
  let p;
  p = page(store, { afterPiece: (i) => { if (i === 0) p.click({ "data-uppause": "1" }); } });
  p.st.up = { kind: "movie", title: "Holiday clip", song: "" }; p.st.upFile = video(bytes);
  assert.equal(await p.E.sendUpload(), false, "a pause is not a success");
  assert.deepEqual(p.log, ["POST posts/upload/begin", "PIECE 0"], "the piece in flight finished; the next was not started");
  assert.deepEqual([p.st.up.busy, p.st.up.err, JSON.stringify(p.st.up.paused)], [false, "", '{"have":1,"of":3}']);
  assert.deepEqual(await own(store), [], "nothing is in the Library while paused");
  const form = p.E.uploadHtml();
  assert.match(form, /<p class="ednote uppaused" role="status">Paused: 1 of 3 pieces are saved on HQ\. Nothing is in the Library yet\. Resume continues from there\.<\/p>/);
  assert.match(form, /HQ keeps what it has for 6 hours\. If this page reloads, choose the same file again: it continues, and a saved video is never added twice\./);
  assert.match(form, /<button type="submit" class="edok">Resume<\/button>/);
  assert.match(form, /data-up="title" maxlength="80" value="Holiday clip"/);
  assert.doesNotMatch(form, /data-uppause/, "Pause is only offered while sending");
  /* Resume */
  p.log.length = 0;
  assert.equal(await p.E.sendUpload(), true);
  assert.deepEqual(p.log, ["POST posts/upload/begin", "PIECE 1", "PIECE 2", "POST posts/upload/commit"], "piece 0 is not sent again");
  const items = await own(store);
  assert.equal(items.length, 1); assert.equal(items[0].title, "Holiday clip"); assert.equal(items[0].sha256, await hex(bytes), "the bytes HQ holds are the file chosen");
  assert.equal(p.st.up, null);
  assert.match(p.st.upOk, /^✓ Uploaded\. It is in Ready/);
});

test("the last step cannot be paused, and a lost answer never saves the video twice", async () => {
  const store = memoryDesk(), bytes = new Uint8Array(2000).fill(9);
  let lose = true, p;
  p = page(store, { loseCommit: () => { p.click({ "data-uppause": "1" }); const l = lose; lose = false; return l; } });
  p.st.up = { kind: "movie", title: "One piece", song: "" }; p.st.upFile = video(bytes);
  assert.equal(await p.E.sendUpload(), false);
  assert.equal(p.st.up.paused, null, "Pause pressed during the last step does nothing");
  assert.equal(p.st.up.err, "HQ did not confirm the last step, so it may or may not be saved. Press Try again: HQ checks first and never adds it twice.");
  assert.equal((await own(store)).length, 1, "it WAS saved: only the answer was lost");
  assert.match(p.E.uploadHtml(), /<button type="submit" class="edok">Try again<\/button>/);
  /* Try again: HQ is asked first and says it has it. No piece, no second save. */
  p.log.length = 0;
  assert.equal(await p.E.sendUpload(), true);
  assert.deepEqual(p.log, ["POST posts/upload/begin"]);
  assert.equal((await own(store)).length, 1, "still one");
  assert.deepEqual([p.st.up, p.st.upFile], [null, null]);
  assert.equal(p.st.upOk, "✓ This video is already in the Library: nothing was added twice. Look for it in Ready or Going out.");
  /* choosing the very same file again later is answered the same way */
  p.st.up = { kind: "stock", title: "Again", song: "" }; p.st.upFile = video(bytes, "copy.mp4");
  assert.equal(await p.E.sendUpload(), true);
  assert.equal((await own(store)).length, 1);
});

test("after a reload the same file chosen again continues from the pieces HQ has; nothing was kept on the device", async () => {
  const store = memoryDesk(), bytes = big();
  let a;
  a = page(store, { afterPiece: (i) => { if (i === 1) a.click({ "data-uppause": "1" }); } });
  a.st.up = { kind: "movie", title: "Before the reload", song: "" }; a.st.upFile = video(bytes);
  assert.equal(await a.E.sendUpload(), false);
  assert.equal(JSON.stringify(a.st.up.paused), '{"have":2,"of":3}');
  assert.deepEqual(Object.keys(a.mem).filter((k) => /up|video|file|clip/i.test(k + a.mem[k])), [], "no file, name or fingerprint in the device's storage");
  /* a fresh page: no upload state at all */
  const b = page(store);
  assert.equal(b.st.up, undefined); assert.equal(b.st.upFile, undefined);
  b.click({ "data-upopen": "1" });
  b.st.up.kind = "movie"; b.st.up.title = "After the reload"; b.st.upFile = video(bytes, "renamed-copy.mp4");
  assert.equal(await b.E.sendUpload(), true);
  assert.deepEqual(b.log, ["POST posts/upload/begin", "PIECE 2", "POST posts/upload/commit"], "only the missing piece is sent");
  const items = await own(store);
  assert.equal(items.length, 1); assert.equal(items[0].title, "After the reload", "the name typed last is the one saved");
  /* a different file is a different video: it does not attach to the old upload */
  const other = big(); other[5] = 200;
  const c = page(store);
  c.st.up = { kind: "movie", title: "Another", song: "" }; c.st.upFile = video(other);
  assert.equal(await c.E.sendUpload(), true);
  assert.deepEqual(c.log.filter((x) => /PIECE/.test(x)), ["PIECE 0", "PIECE 1", "PIECE 2"]);
  assert.equal((await own(store)).length, 2);
});

test("a failed piece keeps the upload resumable and says so", async () => {
  const store = memoryDesk(), bytes = big();
  let once = true;
  /* the connection drops as the first piece's answer comes back */
  const q = page(store, { afterPiece: (i) => { if (i === 0 && once) { once = false; throw new Error("the connection dropped"); } } });
  q.st.up = { kind: "movie", title: "Bumpy", song: "" }; q.st.upFile = video(bytes);
  assert.equal(await q.E.sendUpload(), false);
  assert.equal(q.st.up.busy, false); assert.ok(q.st.up.err);
  assert.match(q.E.uploadHtml(), /<button type="submit" class="edok">Try again<\/button>/);
  assert.match(q.E.uploadHtml(), /HQ keeps what it has for 6 hours\./);
  q.log.length = 0;
  assert.equal(await q.E.sendUpload(), true);
  assert.deepEqual(q.log, ["POST posts/upload/begin", "PIECE 1", "PIECE 2", "POST posts/upload/commit"], "the piece that did arrive is not sent again");
  assert.equal((await own(store)).length, 1);
});

test("the Library card says who posts YouTube once, and the move sheet never names a video by its key", () => {
  assert.doesNotMatch(JS, /Recipients · |YouTube, conditional/);
  assert.doesNotMatch(JS, /Laura posts it on YouTube/);
  assert.match(JS, /also\.push\("Check the YouTube connection for @" \+ pg\.youtube \+ " in Accounts\."\)/);
  assert.match(JS, /"YouTube \(@" \+ pg\.youtube \+ "\) is held: its channel needs a check first\."/);
  assert.match(JS, /"The Mac posts it on YouTube \(@" \+ pg\.youtube \+ "\) after TikTok" \+ \(pg\.macShorts === "private" \? ", as a private test\." : ", as a public Short\."\)/);
  assert.doesNotMatch(JS, /esc\(c\.title \|\| q\.edit\)/);
  assert.match(JS, /<p class="cal-what"><b>' \+ esc\(c\.title \|\| "This video"\)/);
});

test("Signing out between pieces stops a former login from committing or updating a new upload", async () => {
  const store = memoryDesk();
  let p;
  p = page(store, { afterPiece() {
    p.logout();
    p.st.up = {kind:"movie",title:"New session"};
    p.st.upFile = video(new Uint8Array(100));
  } });
  p.st.up = {kind:"movie",title:"Previous session"};
  p.st.upFile = video(big());
  assert.equal(await p.E.sendUpload(),false);
  assert.deepEqual(p.log, ["POST posts/upload/begin","PIECE 0"]);
  assert.equal(p.st.up.title,"New session");
  assert.equal(p.st.up.err,undefined);
  assert.equal((await own(store)).length,0);
});

test("A stalled chunk times out, keeps the file, and a retry finishes a single copy", async () => {
  const store=memoryDesk(), hooks={hold:true}, p=page(store,hooks), file=video(big());
  p.st.up={kind:"movie",title:"Retry this"};p.st.upFile=file;
  assert.equal(await p.E.sendUpload(),false);
  assert.equal(p.st.up.busy,false);
  assert.equal(p.st.upFile,file);
  assert.match(p.st.up.err,/stalled/);
  assert.equal((await own(store)).length,0);
  hooks.hold=false;
  assert.equal(await p.E.sendUpload(),true);
  assert.equal((await own(store)).length,1);
});

test("Ready bulk upload keeps one card per unique file, uses the selected category and never books",async()=>{
  const store=memoryDesk(),p=page(store);
  p.st.posts.libraryCaptions=true;
  p.st.up={kind:"anime",title:"",song:"",claude:true};
  const first=video(new Uint8Array([5,6,7]),"First.mov"),last=video(new Uint8Array([8,9,10]),"Last.mp4");
  p.select([first,first,last]);
  assert.match(p.E.uploadHtml(),/Upload 3 videos/);
  assert.equal(await p.E.sendUpload(),true);
  assert.equal(p.st.up,null);
  assert.equal(p.st.upFile,null);
  assert.match(p.st.upOk,/2 added to Ready.*1 already in the Library/);
  assert.deepEqual(p.log,["POST posts/upload/begin","PIECE 0","POST posts/upload/commit","POST posts/upload/begin","POST posts/upload/begin","PIECE 0","POST posts/upload/commit"]);
  const cards=await own(store);
  assert.deepEqual(cards.map(x=>x.title).sort(),["First","Last"]);
  assert.ok(cards.every(x=>x.group==="anime"&&x.draft?.state==="pending"));
  assert.equal(await store.get("farm/posts.json",{type:"json"}),null);
});
test("Ready bulk upload resumes on an uncertain file and never resends earlier files",async()=>{
  const store=memoryDesk();
  let i=0;
  const p=page(store,{loseCommit:()=>++i===2});
  p.st.up={kind:"movie",title:"",song:""};
  const files=[1,2,3].map(x=>video(new Uint8Array([x]),"Clip "+x+".mp4"));
  p.select(files);
  assert.equal(await p.E.sendUpload(),false);
  assert.equal(p.st.upFile,files[1]);
  assert.match(p.E.uploadHtml(),/2 of 3/);
  assert.equal((await own(store)).length,2);
  assert.equal(await p.E.sendUpload(),true);
  assert.equal((await own(store)).length,3);
  assert.equal(p.log.filter(x=>x==="POST posts/upload/begin").length,4);
  assert.equal(p.log.filter(x=>x==="PIECE 0").length,3);
});
test("Ready bulk upload can pause, resume or drop remaining files without discarding earlier cards",async()=>{
  const store=memoryDesk();
  let i=0;
  const p=page(store,{afterPiece:()=>{if(++i===2)p.click({"data-uppause":"1"});}});
  p.st.up={kind:"movie",title:"",song:""};
  p.select([1,2,3].map(x=>video(new Uint8Array([x]),"Cut "+x+".mp4")));
  assert.equal(await p.E.sendUpload(),false);
  assert.match(p.E.uploadHtml(),/Resume/);
  assert.equal((await own(store)).length,1);
  p.click({"data-upx":"1"});
  assert.match(p.E.uploadHtml(),/already saved/i);
  p.click({"data-upx":"yes"});
  assert.equal(p.st.upFile,null);
  assert.equal(p.st.up,null);
  assert.equal((await own(store)).length,1);
});
