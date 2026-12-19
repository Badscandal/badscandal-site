import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { handleEdits } from "../netlify/functions/edits.mjs";
import { referenceVideo } from "../netlify/lib/anime-references.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";
import { makeSession } from "../netlify/lib/session.mjs";
import * as People from "../netlify/lib/people.mjs";

const now = Date.parse("2026-12-15T12:00Z");
const key = "test-only-login";
const people = memoryDesk();
const { person } = await People.addPerson(people, now, { name: "Tester", email: "tester@example.test", role: "admin" });
const { token } = await People.newLink(people, now, { id: person.id });
const helper = await People.setPassword(people, now, { token, password: "example test phrase" });
const owner = await makeSession(key, now);
const other = await makeSession(key, now, { id: helper.id, pv: helper.pv });
const url = "https://hq.example.test/api/edits/";

async function route(path, { session = owner, method = "GET", prod = true, ready = true } = {}) {
  const reads = [], store = memoryDesk();
  const drive = {
    async path(root, name, create) { reads.push([root, name, create]); return null; },
    async folders() { return []; }
  };
  const req = new Request(url + path, { method, headers: { cookie: "__Host-bs_admin=" + session, origin: new URL(url).origin } });
  const res = await handleEdits(req, { prod, env: name => ({ ADMIN_KEY: key, GOOGLE_SA_KEY: ready && "dummy",
    EDITS_DRIVE_FOLDER_ID: "fake-root" })[name], auth: () => people, now: () => now, drive, store: () => store });
  return { res, reads };
}

test("Only a signed-in production owner may request either reference", async () => {
  for (const [path, options, status] of [
    ["references/sparks", { session: "" }, 401], ["references/keepsake", { session: other }, 403],
    ["references/sparks?sample=1", {}, 404], ["references/sparks", { prod: false }, 404],
    ["references/sparks", { method: "POST" }, 405], ["references/arbitrary", {}, 404],
    ["references/sparks/other", {}, 404], ["references/constructor", {}, 404],
    ["references/keepsake", { ready: false }, 503]
  ]) {
    const { res, reads } = await route(path, options);
    assert.equal(res.status, status, path);
    assert.deepEqual(reads, []);
  }
  for (const slot of ["sparks", "keepsake"]) {
    const { res, reads } = await route("references/" + slot);
    assert.equal(res.status, 404);
    assert.equal(reads.length, 1);
    assert.match(reads[0][1], /^8 Machine files\/Test edits\//);
    assert.ok(!reads[0][2], "never create a folder");
  }
});

test("The Make page only gets a capability flag. No media or reference listing at boot", async () => {
  for (const [opts, show] of [[{}, true], [{ session: other }, false], [{ prod: false }, false], [{ ready:false }, false]]) {
    const { res, reads } = await route("overview", opts);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(!!body.canPlayReferences, show);
    assert.ok(reads.every(([, path]) => !path.includes("Machine files")));
  }
});

const file = { id: "fake-item-0001", size: "20", sha256Checksum: "a".repeat(64) };
const pin = createHash("sha256").update(file.id + "\n" + file.sha256Checksum).digest("hex");
function play(range, files = [file], stream) {
  const drive = {
    async path() { return "private"; },
    async list(id, { fields, extra }) {
      assert.equal(id, "private");
      assert.match(extra, /video\/mp4/);
      assert.match(fields, /sha256Checksum/);
      return files;
    },
    async stream(id, start, end) {
      assert.equal(id, file.id);
      if (stream) return stream(start, end);
      return new Response(new Uint8Array(end - start + 1).fill(start), {
        status: 206, headers: { "Content-Range": "bytes " + start + "-" + end + "/" + file.size }
      });
    }
  };
  return referenceVideo(new Request(url, { headers: { range } }), drive, "fake-root", "sparks", { sparks: pin });
}

test("Original bytes support scrubbing and stay out of public and browser caches", async () => {
  for (const [range, start, end] of [["bytes=0-1", 0, 1], ["bytes=5-11", 5, 11], ["bytes=-4", 16, 19]]) {
    const res = await play(range);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("content-type"), "video/mp4");
    assert.equal(res.headers.get("content-range"), "bytes " + start + "-" + end + "/20");
    assert.match(res.headers.get("cache-control"), /no-store/);
    assert.equal(res.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), new Uint8Array(end - start + 1).fill(start));
  }
  assert.equal((await play("bytes=99-")).status, 416);
});

test("Substitutes, changed bytes, missing files and malformed Drive responses fail closed", async () => {
  for (const files of [[], [{ ...file, id: "other-file-0002" }], [{ ...file, sha256Checksum: "b".repeat(64) }], [{ ...file, sha256Checksum: "" }]]) {
    assert.equal((await play("bytes=0-1", files)).status, 404);
  }
  for (const error of [() => new Response("wrong"), () => { throw Error("private diagnostic"); }]) {
    const res = await play("bytes=2-5", [file], error);
    assert.equal(res.status, 502);
    assert.doesNotMatch(await res.text(), /wrong|diagnostic|fake-item/);
  }
});

test("Movie playback requires a production owner and resolves only the matching private folder", async () => {
  for (const key of ["retro","only-tonight","midnight","paris"]) {
    const path = "references/" + key;
    for (const [suffix,opts,status] of [
      ["",{session:""},401], ["",{session:other},403], ["?sample=1",{},404],
      ["",{prod:false},404], ["",{ready:false},503], ["",{method:"POST"},405]
    ]) {
      const {res, reads}=await route(path+suffix,opts);
      assert.equal(res.status,status);
      assert.deepEqual(reads,[]);
    }
    const {res, reads}=await route(path);
    assert.equal(res.status,404);
    assert.equal(reads.length,1);
    assert.equal(reads[0][1],key==="retro" ? "8 Machine files/approved/touchme" : "8 Machine files/Test edits/Movie Edits - 19 Dec 2026");
    assert.ok(!reads[0][2]);
  }
});
