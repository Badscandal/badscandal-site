import {createHash} from "node:crypto";
export const KEY="machine/distribution-v1.json";
const fields=["kind","language","explicit","genre","subgenre","version","writers","producers","featuring","primary","copyright","wav","artwork","isrc","upc"];
const clean=s=>typeof s==="string"?s.trim():"";
export const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export function releasePack(r){
  return {id:r.id,title:clean(r.title),day:r.date,fields:Object.fromEntries(fields.map(k=>[k,clean(r.pack?.[k])]))};
}

// Project the existing handoff journal on the staff queue. One source of truth
// means a lost second write cannot expose the same upload to two operators.
export function deliveryStep(r,doc,day){
  const j=doc?.jobs?.find(x=>x.id===r.id);
  if(!j||(!j.intent&&j.state!=="authorised")||j.state==="revoked")return null;
  const match=hash(releasePack(r))===j.base;
  if(match&&j.state==="submitted"&&j.ref&&Number.isSafeInteger(j.receipt)&&j.receipt>0){
    return {owner:"Mac mini",status:"done",by:"Mac mini",at:new Date(j.receipt).toISOString(),
      doneOn:day(j.receipt),note:"Submission receipt verified in HQ. RouteNote approval is a separate step."};
  }
  const needsReview=!match||["retained","reconcile","submitted"].includes(j.state);
  return {owner:"Mac mini",status:needsReview?"blocked":"working",
    note:needsReview?"Review the existing RouteNote handoff in HQ. Do not upload again.":"The Mac is handling this upload. Check the RouteNote panel before making changes."};
}
