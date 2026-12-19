/* HTTP requests go only to an in-process handler backed by two in-memory stores. */
import {createHash} from "node:crypto";
import {memoryDesk} from "../netlify/lib/staff-sample.mjs";
import {makeSession} from "../netlify/lib/session.mjs";
import {handleEdits} from "../netlify/functions/edits.mjs";
import * as F from "../netlify/lib/farm.mjs";

export const NOW=Date.parse("2026-12-08T21:00:00Z");
export const sha=data=>createHash("sha256").update(data).digest("hex");
const TT = "tiktok:fixture_movie_tt", IG = "instagram:fixture_movie_ig";
const PAGE = { id: "pgmovieedit1", name: "Movie edits", family: "movie", styles: ["movie"], tiktok: "fixture_movie_tt", instagram: "fixture_movie_ig", youtube: "", runBy: "" };
const posting = (extra = {}) => ({ phones: [{ udid: "0000abad-00000000feed0000", model: "iPhone 12", online: true, battery: 90, wifi: false }],
  accounts: [{ id: TT, phone: "0000abad-00000000feed0000", status: "posting", warmDay: 7, postDay: 0 }, { id: IG, phone: "0000abad-00000000feed0000", status: "posting", warmDay: 7, postDay: 0 }], ...extra });
async function onPhone(store) {
  await F.saveSettings(store, { account: TT, page:PAGE.id, phone: "0000abad-00000000feed0000" }, NOW);
  await F.saveSettings(store, { account: IG, page:PAGE.id, phone: "0000abad-00000000feed0000" }, NOW);
}


export const accounts=[TT,IG];
export async function room(now=NOW,drive=null) {
  const s=memoryDesk(), people=memoryDesk();
  await s.setJSON("banks/pages.json",[PAGE]);
  await onPhone(s);
  await F.sync(s,posting(),now);
  const base="https://hq.example.test";
  const config={ADMIN_KEY:sha("testing"),EDITS_WORKER_TOKEN:sha("offline"),EDITS_WORKER_MODE:"mac"};
  if(drive)Object.assign(config,{EDITS_DRIVE_FOLDER_ID:"offline-only",GOOGLE_SA_KEY:"fixture"});
  const session=await makeSession(config.ADMIN_KEY,now);
  async function send(path,body,access="owner",prod=true,origin=base){
    const headers=access==="worker"?{Authorization:"Bearer "+config.EDITS_WORKER_TOKEN}:
      access?.id?{cookie:"__Host-bs_admin="+await makeSession(config.ADMIN_KEY,now,access),origin}:
      access==="owner"?{cookie:"__Host-bs_admin="+session,origin}:{};
    if(Buffer.isBuffer(body)) headers["X-Chunk-Sha256"]=sha(body);
    const req=new Request(base+"/api/edits/"+path,{method:body?"POST":"GET",headers,
      body:body?(Buffer.isBuffer(body)?body:JSON.stringify(body)):undefined});
    return handleEdits(req,{prod,env:key=>config[key],auth:()=>people,now:()=>now,store:()=>s,drive,
      stats:()=>memoryDesk(),fetch(){throw Error("No external access");}});
  }

  return {s,send,people};
}
