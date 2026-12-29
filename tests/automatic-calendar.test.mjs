// Real route, upload, caption and booking handlers. Only fixture stores and synthetic media.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { room, NOW, sha, accounts } from "./library-caption-fixture.mjs";
import { movie } from "./clip-fixture.mjs";
import * as F from "../netlify/lib/farm.mjs";
import { runAutomatic } from "../netlify/lib/automatic-calendar.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import { handleEdits } from "../netlify/functions/edits.mjs";

const route = "posts/auto-plan";
const start = "2026-12-10";
const editor = { id:"u0000000001", name:"Test editor", role:"admin", scheduleOwn:true, pv:1, hash:"fixture" };
const voice = i => i % 2 ? "first" : "general";
/* 29 Dec 2026: Codex still sends tags here, and HQ keeps only the description (Luke types the hashtags) */
const written = i => (i % 2 ? "my" : "the") + " favourite scene " + (i + 1) + " #film #closeup";
const caption = i => written(i).replace(/ #film #closeup$/, "");

async function ok(request) {
  const res = await request, data = await res.json();
  assert.equal(res.status, 200, JSON.stringify(data).slice(0, 250));
  return data;
}

async function setup(count = 1, { pace = 1, auto = true, user = "owner", pins = [], held = false } = {}) {
  const { s, send, people } = await room();
  const read = key => s.get(key, { type:"json" });
  const posts = async () => (await read(F.POSTS))?.items || [];
  const users = (...list) => people.setJSON("auth/users.json", { users:list });
  if (user !== "owner") await users(user);
  const [page] = await read("banks/pages.json");
  const phone = (await read(F.SETTINGS)).accounts.find(a => a.id === accounts[0]).phone;
  const handle = "fixture-shorts", yt = "youtube:" + handle;
  const ids = [...accounts];
  if (held) await s.setJSON("banks/pages.json", [{ ...page, youtube:handle }]);
  else {
    await F.setYoutube(s, { page:page.id, handle, phone }, NOW - 1000);
    const st = await read(F.STATE);
    st.accounts[yt] = { ...st.accounts[ids[0]], id:yt, page:page.id, phone, status:"posting" };
    await s.setJSON(F.STATE, st);
    ids.push(yt);
  }
  const group = ["movie", page.id, ids[0], held ? "held" : "phone", handle, held ? "" : yt, ids[1]].join("|");
  const batch = randomUUID(), items = [];
  const request = (path, body) => ok(send(path, body, user));

  // Finish transfers in the opposite order to the user's selection.
  for (let order = count - 1; order >= 0; order--) {
    const data = movie(720, 1280, false, 15, true, order + 1);
    const sha256 = sha(data);
    const planner = { batch, order, group, voice:voice(order), mode:"pace", pace, day:start, spread:true, ...pins[order] };
    const { name, revision } = await request("posts/upload/begin", { kind:"movie", size:data.length, sha256, planner });
    await request("posts/upload/chunk?name=" + name + "&i=0", data);
    const result = await request("posts/upload/commit", { name, revision, calendar:true, codex:true,
      ...(auto ? { autoBatch:batch } : {}) });
    items[order] = { name, sha256, captionRequest:result.captionRequest, version:result.planner.version };
  }
  const body = { batch, bulk:count > 1, group, accounts:ids, handles:ids.map(id => id.split(":")[1]),
    phones:ids.map(() => phone), photoConsent:false, items };
  const submit = () => request(route, body);
  const list = () => request("posts");
  const summary = async () => (await list()).automatic.find(x => x.batch === batch);
  const tick = (at = NOW) => runAutomatic(s, { auth:() => people, now:() => at, titles:{}, limit:3 });
  const answer = (i, version = items[i].captionRequest, text = written(i)) => {
    const { name, sha256 } = items[i];
    return ok(send("captions/library/answer", { name, sha256, version, caption:text, frames:8, provider:"codex" }, "worker"));
  };
  return { s, send, read, posts, people, users, items, body, submit, list, summary, tick, answer, request };
}

test("A stale Delete cannot interrupt an accepted upload or a booking, but a stopped draft can be deleted", async () => {
  for (const stop of [false,true]) {
    const x = await setup(1,{user:editor});
    const [it] = (await x.list()).items;
    const request = {name:it.id,version:it.planner.version,captionVersion:it.draft.version,files:it.draftFiles};
    const remove = () => x.send("posts/upload/delete",request,editor);
    await x.submit();
    assert.equal((await remove()).status,409);
    assert.ok((await x.list()).items[0].autoPending);
    if (stop) {
      await x.request(route,{batch:x.body.batch,stop:true});
      await ok(remove());
      assert.deepEqual((await x.list()).items,[]);
      assert.deepEqual(await x.posts(),[]);
    } else {
      await x.answer(0);
      request.captionVersion = (await x.list()).items[0].draft.version;
      assert.equal((await remove()).status,409);
      await x.tick();
      const booked = await x.posts();
      assert.equal(booked.length,3);
      assert.equal((await remove()).status,409);
      assert.deepEqual(await x.posts(),booked);
      assert.ok(await x.read("post/"+it.id+".json"));
      assert.equal(await x.read("postgone/"+it.id+".json"),null);
    }
  }
});

test("30 automatic uploads keep their order and requested pace over multiple background runs", async () => {
  for (const pace of [1, 2, 5]) {
    const x = await setup(30, { pace });
    const accepted = await x.submit();
    assert.equal(accepted.ok, true);
    assert.equal(accepted.batch, x.body.batch);
    assert.equal(accepted.count, 30);
    assert.equal((await x.summary()).state, "writing");
    assert.ok((await x.list()).items.every(r => r.autoPending));
    await x.tick();
    assert.deepEqual(await x.posts(), []);

    // The browser is gone. Captions finish out of order.
    for (let i = 29; i >= 0; i--) await x.answer(i);
    for (let i = 0; i < 12 && (await x.posts()).length < 90; i++) await x.tick();
    const rows = await x.posts();
    const done = await x.summary();
    assert.equal(rows.length, 90, JSON.stringify(done));
    assert.deepEqual([done.state, done.booked, done.posts, done.pending, done.issues, done.firstDay],
      ["done", 30, 90, 0, 0, start]);
    for (const [i, item] of x.items.entries()) {
      const group = rows.filter(p => p.edit === item.name);
      assert.deepEqual(group.map(p => p.account), x.body.accounts);
      assert.ok(group.every(p => p.caption === caption(i) && p.captionSource === "codex" &&
        p.status === "scheduled" && p.day === F.addDays(start, Math.floor(i / pace))));
      assert.ok(group[0].at < group[1].at && group[1].at < group[2].at);
    }
    const sorted = rows.slice().sort((a, b) => a.at - b.at);
    assert.ok(sorted.every((p, i) => F.hmOf(p.at, "Europe/Dublin") <= "23:40" &&
      (!i || p.at - sorted[i - 1].at >= F.SPACING_MS)));
    await x.tick();
    assert.deepEqual(await x.posts(), rows);
  }
});

test("An editor's pinned time survives a fast caption and a held channel", async () => {
  const x = await setup(1, { user:editor, held:true, pins:[{ pinDay:start, pinTime:"12:00" }] });
  await x.answer(0);
  await x.submit();
  await x.tick();
  const rows = await x.posts();
  assert.deepEqual(rows.map(p => p.account), accounts);
  assert.deepEqual(rows.map(p => F.hmOf(p.at, "Europe/Dublin")), ["12:00", "12:30"]);
  assert.ok(rows.every(p => p.day === start));
  assert.equal((await x.summary()).posts, 2);
});

test("A failed caption stays editable while the other videos book, visible only to this uploader", async () => {
  const x = await setup(3);
  await x.users(editor);
  await x.submit();
  const other = await ok(x.send("posts", undefined, editor));
  assert.ok(!other.automatic?.some(row => row.batch === x.body.batch));
  const { name, sha256, captionRequest } = x.items[1];
  await x.answer(2);
  await ok(x.send("captions/library/answer", { name, sha256, version:captionRequest, error:"video" }, "worker"));
  await x.answer(0);
  await x.tick();
  const summary = await x.summary();
  assert.deepEqual([summary.state, summary.booked, summary.posts, summary.issues], ["attention", 2, 6, 1]);
  const [failed] = (await x.list()).items;
  assert.equal(failed.id, name);
  assert.equal(failed.draft.state, "error");
  assert.ok(!failed.autoPending);
  await x.request("posts/caption", { name, version:failed.draft.version, action:"save", caption:"typed by hand" });
  await x.tick();
  const rows = await x.posts();
  assert.equal(rows.length, 6);
  assert.ok(!rows.some(p => p.edit === name));
});

test("A caption retry and overlapping submissions cannot double-book or revive a cancelled video", async () => {
  const x = await setup();
  const [{ name, captionRequest }] = x.items;
  await Promise.all([x.submit(), x.submit()]);
  await x.answer(0, captionRequest, "my favourite scene #film #closeup");
  const { draft } = await x.request("posts/caption?name=" + name);
  assert.equal(draft.retryOf, captionRequest);
  await x.tick();
  assert.deepEqual(await x.posts(), []);
  await x.answer(0, draft.version);
  await Promise.all([x.tick(), x.tick()]);
  const rows = await x.posts();
  assert.deepEqual(rows.map(p => p.account), x.body.accounts);
  assert.ok(rows.every(p => p.caption === caption(0)));
  await x.submit();
  await x.tick();
  assert.deepEqual(await x.posts(), rows);

  await F.stopGoing(x.s, { name, then:"ready" }, NOW + 1000, "test");
  const cancelled = await x.posts();
  assert.equal(cancelled.filter(p => p.status === "cancelled").length, 3);
  await x.send(route, x.body);
  await x.tick();
  assert.deepEqual(await x.posts(), cancelled);
});

test("An ordinary Draft or a batch without an accepted scheduling command never books itself", async () => {
  for (const auto of [false, true]) {
    const x = await setup(1, { auto });
    const [{ name }] = x.items;
    const replay = await x.request("posts/upload/commit", { name, revision:0, calendar:true, codex:true, autoBatch:x.body.batch });
    assert.equal(replay.already, true);
    await x.answer(0);
    if (!auto) assert.equal((await x.send(route, x.body)).status, 409);
    await x.tick();
    assert.deepEqual(await x.posts(), []);
    const [item] = (await x.list()).items;
    assert.equal(item.planner.shelf, "draft");
    assert.equal(item.draft.text, caption(0));
    assert.ok(!item.autoPending);
  }
});

test("A manual booking cancelled before the worker runs cannot be booked again", async () => {
  const x = await setup();
  const [{ name }] = x.items;
  await x.submit();
  await x.answer(0);
  const { draft } = await x.request("posts/caption?name=" + name);
  const [, page, source,, handle] = x.body.group.split("|");
  const add = { op:"add", edit:name, accounts:x.body.accounts, pair:{ page, source, handle, phone:true },
    day:start, time:"11:00", captionVersion:draft.version };
  const plan = await x.request("calendar/plan", add);
  const applied = await x.request("calendar/apply", { ...add, rev:plan.rev });
  assert.equal(applied.applied, true);
  await F.stopGoing(x.s, { name, then:"ready" }, NOW + 1000, "test");
  const cancelled = await x.posts();
  assert.equal(cancelled.filter(p => p.status === "cancelled").length, 3);
  await x.tick(NOW + 2000);
  assert.deepEqual(await x.posts(), cancelled);
});

test("A stale preflight cannot retire another worker's in-flight booking as an upload error", async () => {
  const x = await setup();
  await x.submit();
  await x.answer(0);
  const read = x.s.get.bind(x.s), write = x.s.setJSON.bind(x.s);
  const writing = Promise.withResolvers(), resume = Promise.withResolvers();
  let competing;
  x.s.get = async (key, options) => {
    const value = await read(key, options);
    if (!competing && !value && key.includes("/apply/")) {
      // Return the first worker's stale read once the other worker has taken the video.
      competing = x.tick();
      await Promise.race([writing.promise, competing]);
    }
    return value;
  };
  x.s.setJSON = async (key, data, options) => {
    if (competing && key === F.POSTS) {
      writing.resolve();
      await resume.promise;
    }
    return write(key, data, options);
  };
  try { await x.tick(); }
  finally { resume.resolve(); await competing; }
  assert.ok(competing);
  await x.tick();
  assert.equal((await x.posts()).length, 3);
  const done = await x.summary();
  assert.deepEqual([done.state, done.booked, done.posts, done.issues], ["done", 1, 3, 0]);
});

test("Revoking a delegated grant while the booking claim is in flight stops the write", async () => {
  const x = await setup(1, { user:editor });
  await x.submit();
  await x.answer(0);
  const write = x.s.setJSON.bind(x.s);
  let revoked = false;
  x.s.setJSON = async (key, data, options) => {
    const result = await write(key, data, options);
    if (!revoked && key.includes("/apply/") && result.modified) {
      revoked = true;
      await x.users({ ...editor, scheduleOwn:false });
    }
    return result;
  };
  await x.tick();
  assert.equal(revoked, true);
  assert.deepEqual(await x.posts(), []);
});

test("An empty storage receipt requires a matching request or booking claim before proceeding", async () => {
  for (const stage of ["open", "apply"]) for (const stored of ["missing", "other", "same"]) {
    const x = await setup();
    await x.answer(0);
    const write = x.s.setJSON.bind(x.s);
    let attempts = 0;
    x.s.setJSON = async (key, data, options) => {
      if (!key.includes("/" + stage + "/")) return write(key, data, options);
      attempts++;
      // A competing worker can win a claim in the same millisecond.
      const other = stage === "open" ? { ...data, fingerprint:"different" } : { ...data, token:randomUUID() };
      if (stored !== "missing") await write(key, stored === "same" ? data : other, options);
      return { modified:true, etag:"" };
    };
    if (stored === "same") {
      await x.submit();
      await x.tick();
    } else if (stage === "open") {
      const res = await x.send(route, x.body);
      assert.equal(res.status, 503);
      assert.equal((await res.json()).code, "unconfirmed");
    } else {
      await x.submit();
      await assert.rejects(x.tick(), { code:"unconfirmed" });
    }
    assert.equal(attempts, 1);
    assert.equal((await x.posts()).length, stored === "same" ? 3 : 0);
  }
});

test("An interrupted claim response must match this worker’s unique token before booking", async () => {
  for (const same of [true,false]) {
    const x = await setup();
    await x.answer(0);
    await x.submit();
    const write = x.s.setJSON.bind(x.s);
    x.s.setJSON = async (k, v, opts) => {
      if (!k.includes("/apply/")) return write(k,v,opts);
      await write(k,same ? v : {...v,token:randomUUID()},opts);
      throw new Error("Dropped after storage");
    };
    if (same) await x.tick();
    else await assert.rejects(x.tick(),{code:"unconfirmed"});
    await x.tick(NOW+180000);
    assert.equal((await x.posts()).length,same ? 3 : 0);
    assert.equal((await x.summary()).state,same ? "done" : "checking");
  }
});

test("A storage retry after a lost claim response recognizes only its own claim", async () => {
  for (const same of [true,false]) {
    const x=await setup();
    await x.answer(0);
    await x.submit();
    const write=x.s.setJSON.bind(x.s);
    x.s.setJSON=async (k,v,opts)=>{
      if (k.includes("/apply/")) await write(k,same ? v : {...v,token:randomUUID()},opts);
      return write(k,v,opts);
    };
    await x.tick();
    await x.tick(NOW+180000);
    assert.equal((await x.posts()).length,same ? 3 : 0);
    assert.equal((await x.summary()).state,same ? "done" : "checking");
  }
});

test("An early caption wake does not load all outstanding videos and an idle wake ignores orphaned pointers", async () => {
  const x = await setup(6);
  await x.submit();
  const read = x.s.get.bind(x.s);
  const marker = (await x.read("post/"+x.items[5].name+".json")).libraryCaption.pointer;
  await x.answer(0);
  let fileReads = 0;
  x.s.get = (k, o) => {
    if (k.startsWith("post/")) fileReads++;
    return read(k,o);
  };
  const opts = { auth:()=>x.people,now:()=>NOW,limit:10 };
  await runAutomatic(x.s,{...opts,answer:true});
  assert.equal(fileReads,0);
  for (let i=1;i<6;i++) await x.answer(i);
  await x.s.setJSON(marker,{});
  await runAutomatic(x.s,opts);
  assert.equal((await x.posts()).length,18);
});

test("Losing the schedule write acknowledgement never causes another apply", async () => {
  for (const landed of [true, false]) {
    const x = await setup();
    await x.submit();
    await x.answer(0);
    const write = x.s.setJSON.bind(x.s);
    let attempts = 0;
    x.s.setJSON = async (key, data, options) => {
      if (key !== F.POSTS || ++attempts > 1) return write(key, data, options);
      if (landed) await write(key, data, options);
      throw new Error("Missing test receipt");
    };
    await x.tick();
    const after = await x.posts();
    assert.equal(after.length, landed ? 3 : 0);
    await x.tick(NOW + 5 * 60000);
    assert.equal(attempts, 1);
    assert.deepEqual(await x.posts(), after);
    assert.equal((await x.summary()).state, landed ? "done" : "checking");
  }
});

test("Scheduling approval belongs to the uploader and the exact batch, destinations and caption requests", async () => {
  const x = await setup(2);
  await x.users(editor);
  const { body, items } = x;
  assert.equal((await x.send(route, body, "worker")).status, 401);
  assert.equal((await x.send(route, body, editor)).status, 409);
  assert.equal((await x.send(route, body, "owner", false)).status, 409);
  assert.equal((await x.send(route, body, "owner", true, "https://other.example.test")).status, 403);
  const change = patch => [{ ...items[0], ...patch }, items[1]];
  for (const patch of [
    { batch:randomUUID() }, { items:[items[0], items[0]] }, { items:items.slice().reverse() },
    { items:change({ version:2 }) }, { items:change({ sha256:sha("different") }) },
    { items:change({ captionRequest:items[1].captionRequest }) },
    { accounts:body.accounts.slice().reverse() }, { handles:body.handles.slice().reverse() },
    { phones:body.phones.map(() => "changed") },
  ]) {
    const res = await x.send(route, { ...body, ...patch });
    assert.ok(res.status >= 400 && res.status < 500, "must reject " + Object.keys(patch)[0]);
  }
  await x.answer(0);
  await x.answer(1);
  await x.tick();
  assert.deepEqual(await x.posts(), []);
});

test("The worker rechecks booking grants, account readiness and saved plans before writing", async () => {
  for (const change of ["revoke", "reset", "warming", "off", "phone", "plan", "manual"]) {
    const x = await setup(1, { user:editor });
    const [{ name }] = x.items;
    await x.submit();
    await x.answer(0);
    if (change === "revoke") await x.users({ ...editor, scheduleOwn:false });
    if (change === "reset") await x.users({ ...editor, pv:2 });
    if (change === "warming") {
      const st = await x.read(F.STATE);
      st.accounts[accounts[0]].status = "warming";
      await x.s.setJSON(F.STATE, st);
    }
    if (change === "off" || change === "phone") {
      const config = await x.read(F.SETTINGS), ig = config.accounts.find(a => a.id === accounts[1]);
      if (change === "off") ig.posting.on = false;
      else ig.phone = "different-phone";
      await x.s.setJSON(F.SETTINGS, config);
    }
    if (change === "plan") await x.request("posts/planner", { name, version:1, planner:{ day:F.addDays(start, 1) } });
    if (change === "manual") {
      const { draft } = await x.request("posts/caption?name=" + name);
      await x.request("posts/caption", { name, version:draft.version, action:"save", caption:"typed by hand" });
    }
    await x.tick();
    assert.deepEqual(await x.posts(), [], change);
  }
});

test("Withdrawing the original owner session stops the batch without moving any booked posts", async () => {
  const x = await setup(4);
  await x.submit();
  for (let i = 0; i < 4; i++) await x.answer(i);
  await x.tick();
  const booked = await x.posts();
  assert.ok(booked.length && booked.length <= 9);
  await x.people.setJSON("auth/users.json", { users:[], emailOnly:true });
  await x.tick(NOW + 60000);
  assert.deepEqual(await x.posts(), booked);
});

test("The caption worker books without a browser and an idle poll recovers a missed wake-up", async () => {
  for (const missed of [false, true]) {
    const x = await setup(4, { user:editor, pace:2 });
    const origin = "https://hq.example.test";
    const env = { ADMIN_KEY:sha("test login"), EDITS_WORKER_TOKEN:sha("test worker"), EDITS_WORKER_MODE:"mac" };
    const cookie = "__Host-bs_admin=" + await makeSession(env.ADMIN_KEY, NOW, editor);
    const tasks = [];
    async function send(path, body, worker = false, prod = true) {
      const headers = worker ? { authorization:"Bearer " + env.EDITS_WORKER_TOKEN } : { cookie, origin };
      const req = new Request(origin + "/api/edits/" + path, {
        method:body ? "POST" : "GET", headers, body:JSON.stringify(body)
      });
      return handleEdits(req, { prod, env:k => env[k], auth:() => x.people, store:() => x.s, now:() => NOW,
        after:p => tasks.push(p), fetch() { throw new Error("No external access"); } });
    }
    const drain = async () => {
      assert.ok(tasks.length, "the route must keep its background work alive after the response");
      while (tasks.length) await Promise.all(tasks.splice(0));
    };
    assert.ok(!(await ok(send("posts", undefined, false, false))).autoPlan);
    assert.equal((await send(route, x.body, false, false)).status, 409);
    assert.equal(tasks.length, 0);
    assert.equal((await ok(send("posts"))).autoPlan, true);
    assert.equal((await ok(send(route, x.body))).batch, x.body.batch);
    await drain();
    assert.deepEqual(await x.posts(), []);

    // Only the content worker calls HQ from here until all the posts are booked.
    const poll = () => ok(send("poll", { worker:"mac-mini", free:false, libraryCaptions:1 }, true));
    for (let n = 0; n < x.items.length; n++) {
      const [job] = (await poll()).libraryCaptions;
      const i = x.items.findIndex(r => r.name === job.name);
      assert.ok(i >= 0);
      assert.equal(job.version, x.items[i].captionRequest);
      if (missed && n === x.items.length - 1) {
        // Use the fixture's handler without an after callback for the final reply.
        await x.answer(i);
      } else {
        await ok(send("captions/library/answer", { ...job, provider:"codex", frames:8, caption:written(i) }, true));
        await drain();
      }
    }
    const beforeIdle = (await x.posts()).length;
    if (missed) assert.equal(beforeIdle, 0);
    else assert.ok(beforeIdle > 0, "the last caption answer woke the scheduler");

    const expected = x.items.length * x.body.accounts.length;
    for (let i = 0; i < x.items.length; i++) {
      assert.deepEqual((await poll()).libraryCaptions, []);
      await drain();
      if ((await x.posts()).length === expected) break;
    }
    const rows = await x.posts();
    assert.equal(rows.length, expected);
    for (const [i, item] of x.items.entries()) {
      const group = rows.filter(p => p.edit === item.name);
      assert.deepEqual(group.map(p => p.account), x.body.accounts);
      assert.ok(group.every(p => p.caption === caption(i) && p.status === "scheduled"));
    }
    assert.deepEqual((await poll()).libraryCaptions, []);
    await drain();
    assert.deepEqual(await x.posts(), rows);
    const [done] = (await ok(send(route))).automatic;
    assert.deepEqual([done.batch, done.state, done.posts], [x.body.batch, "done", expected]);
  }
});

/* ---------- 28 Dec 2026 (HQ audit) ---------- */
const DAY = 86400000;
// The status route reads at the fixture clock. A batch finished at a later clock is read from its stored receipt.
const receipt = async x => (await x.read("calendar-uploads/closed/" + x.body.batch))?.summary;

test("A batch whose captions land after its Start day has passed is booked from today, not refused whole", async () => {
  const x = await setup(3);
  await x.submit();
  for (const i of [0, 1, 2]) await x.answer(i);
  // The Mac caption service was away: allocation only runs three days later, after the saved Start day.
  const late = NOW + 3 * DAY, today = F.dayOf(late, "Europe/Dublin");
  assert.ok(today > start);
  for (let i = 0; i < 4 && (await x.posts()).length < 9; i++) await x.tick(late);
  const rows = await x.posts();
  assert.equal(rows.length, 9, JSON.stringify(await receipt(x)));
  assert.ok(rows.every(p => p.day >= today && p.at > late));
  const done = await receipt(x);
  assert.deepEqual([done.state, done.booked, done.issues], ["done", 3, 0]);
});

test("A pinned date that has passed and a taken pinned time say so, and the other videos still book", async () => {
  const passed = await setup(2, { pins:[{ pinDay:start }, {}] });
  await passed.submit();
  await passed.answer(0); await passed.answer(1);
  await passed.tick(NOW + 3 * DAY);
  let summary = await receipt(passed);
  assert.deepEqual([summary.state, summary.booked, summary.issues], ["attention", 1, 1]);
  assert.equal(summary.reason, "Its chosen date has passed. Choose a new date in Drafts.");
  assert.ok((await passed.posts()).every(p => p.edit === passed.items[1].name));

  const clash = await setup(2, { pins:[{ pinDay:start, pinTime:"12:00" }, { pinDay:start, pinTime:"12:00" }] });
  await clash.submit();
  await clash.answer(0); await clash.answer(1);
  await clash.tick();
  summary = await clash.summary();
  assert.deepEqual([summary.state, summary.booked, summary.issues], ["attention", 1, 1]);
  assert.match(summary.reason, /^This slot is unavailable for the full group\. Pick another time or day\.$/, "the planner's own reason, not the generic one");
});

test("A caption nobody wrote in six hours no longer holds the batch: the others book, that video stays in Drafts", async () => {
  const x = await setup(2);
  await x.submit();
  await x.answer(0);
  await x.tick(NOW + 5 * 3600000);
  assert.deepEqual(await x.posts(), [], "still waiting inside the limit");
  await x.tick(NOW + 6 * 3600000);
  const summary = await receipt(x);
  assert.deepEqual([summary.booked, summary.issues], [1, 1]);
  assert.match(summary.reason, /caption was not written in time/);
  assert.ok((await x.posts()).every(p => p.edit === x.items[0].name));
});

test("An accepted batch can be stopped while it waits for captions; one that has started booking cannot", async () => {
  const x = await setup(2);
  await x.submit();
  await x.answer(0);
  assert.ok((await x.list()).items.every(r => r.autoPending));
  const stopped = await x.request(route, { stop:true, batch:x.body.batch });
  assert.deepEqual(stopped, { ok:true, batch:x.body.batch, count:2 });
  const summary = await x.summary();
  assert.deepEqual([summary.state, summary.booked, summary.issues, summary.pending], ["attention", 0, 2, 0]);
  assert.match(summary.reason, /stopped\. The video stays in Drafts/);
  const list = await x.list();
  assert.equal(list.items.length, 2, "both videos are still in Drafts");
  assert.ok(list.items.every(r => !r.autoPending), "and no longer locked");
  // The late caption and later heartbeats book nothing.
  await x.answer(1);
  await x.tick(); await x.tick();
  assert.deepEqual(await x.posts(), []);
  // Another editor cannot stop someone else's batch, and a batch that is being booked is left alone.
  const y = await setup(1);
  await y.users(editor);
  await y.submit();
  let res = await y.send(route, { stop:true, batch:y.body.batch }, editor);
  assert.equal(res.status, 409);
  await y.answer(0);
  await y.tick();
  res = await y.send(route, { stop:true, batch:y.body.batch });
  assert.equal(res.status, 409);
  assert.equal((await y.posts()).length, 3);
  res = await y.send(route, { stop:true, batch:"not-a-batch" });
  assert.equal(res.status, 400);
});
