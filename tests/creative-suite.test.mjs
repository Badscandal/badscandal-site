import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as P from "../netlify/lib/posts.mjs";
import { memoryDesk } from "../netlify/lib/staff-sample.mjs";

// Compatibility fixture for saved examples and uploads left in flight by older clients.
const referenceForUpload=()=>({ratio:"9:16",count:2,seconds:4,look:"Cinema",speed:1.75,transitions:1,music:true,captions:1});
async function upload(store,i=0) {
  const bytes=Buffer.from("cut "+i), sha256=createHash("sha256").update(bytes).digest("hex");
  const {name}=await P.beginOwn(store,{sha256,kind:"movie",size:bytes.length},Date.now()+i,"Editor");
  return {name,piece:()=>P.chunkOwn(store,name,0,bytes,sha256,Date.now())};
}
test("Only checked, confirmed files contribute, with no free text or identity in the signal",async()=>{
  const store=memoryDesk(), {name,piece}=await upload(store);
  const reference=referenceForUpload();
  const send=(r,by="Editor")=>P.commitOwn(store,{name,reference:r},Date.now(),by);
  await assert.rejects(send(reference));
  assert.deepEqual(await P.cutReferences(store),{});
  await piece();
  await assert.rejects(send(reference,"Someone else"));
  await assert.rejects(send({...reference,look:"arbitrary input"}));
  await assert.rejects(send({...reference,count:999}));
  assert.equal((await send({...reference,note:"private"})).referenceSaved,true);
  await assert.rejects(send(reference));
  const refs=await P.cutReferences(store);
  assert.doesNotMatch(JSON.stringify(refs), /private|Editor/);
  assert.deepEqual(refs.movie,{samples:1,look:"Cinema",ratio:"9:16",music:1,captions:.5,transitions:.5,speed:1.75,secondsPerClip:2});
  const other=await upload(store,2);await other.piece();
  await P.commitOwn(store,{name:other.name},Date.now());
  assert.deepEqual(await P.cutReferences(store),refs);
});
test("Keep only twenty manual references in a category",async()=>{
  const store=memoryDesk();
  for (let i=0;i<22;i++) {
    const up=await upload(store,i);await up.piece();
    await P.commitOwn(store,{name:up.name,reference:referenceForUpload()},Date.now(),"Editor");
  }
  assert.equal((await P.cutReferences(store)).movie.samples,20);
});
test("An interrupted upload goes to the last confirmed category with the same checked pieces",async()=>{
  const store=memoryDesk(), up=await upload(store,55);
  const bytes=Buffer.from("cut 55"), sha256=createHash("sha256").update(bytes).digest("hex");
  await up.piece();
  const resumed=await P.beginOwn(store,{sha256,kind:"stock-hers",size:bytes.length,title:"New category"},Date.now()+1000,"Editor");
  assert.equal(up.name,resumed.name);
  assert.deepEqual(resumed.have,[0]);
  const reference=referenceForUpload();
  await assert.rejects(P.commitOwn(store,{name:up.name,revision:0,reference},Date.now()+1500,"Editor"),/changed in another tab/);
  const out=await P.commitOwn(store,{name:up.name,revision:resumed.revision,reference},Date.now()+2000,"Editor");
  assert.equal(out.group,"stock");assert.equal(out.referenceSaved,true);
  const refs=await P.cutReferences(store);
  assert.deepEqual(Object.keys(refs),["stock-hers"]);
});

test("Create uses generators only, keeping direct uploads (New post) and saved projects intact",()=>{
  const text=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
  const boot=[text("hq.html"),text("hq-sw.js"),text("js/hq-edits.js"),text("css/hq-suite.css")].join("\n");
  assert.doesNotMatch(boot,/hq-(?:mp4|cut)\.js|HQCut|data-cut-open|cs-launch|Edit a copy|\.cut-strip|indexedDB\.deleteDatabase/);
  const client=text("js/hq-edits.js");
  /* 28 Dec 2026: the Library's upload form, Make and its studio tools are deleted with Content; New post still uploads */
  for (const key of ["sendUpload()","data-upfile"]) assert.ok(client.includes(key),key);
});
