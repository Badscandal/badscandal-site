/* The actual Make wire format. Keep the saved jobs independent for queue and cancellation tests. */
import { randomBytes } from "node:crypto";
export const DIRECT="codex-direct-1";
export const FEMALE="female-power-1";
export const editor={codex:true,ae:true,direct:1,female:1};
export function requestCut(body) {
  const b={...body,request:randomBytes(16).toString("hex"),makerPolicy:DIRECT,model:"codex"};
  if (!["journal","girlpower","badgirl"].includes(b.editStyle))
    b.direction={reference:["sparks","keepsake"].includes(b.treatment)?b.treatment:"library"};
  return b;
}
export function statusOf(b) {
  return {worker:"mac-mini",route:DIRECT,...b};
}
export function reviewed(id,song,style,n=1) {
  return Array.from({length:n},(_,i)=>{
    const name=song+"__"+style+"__"+id.slice(-6)+String(i).padStart(2,"0");
    return {name,file:"mainFile0000"+i,preview:"previewFile000"+i,
      recipe:{id:name,song,style,frame:"tall",variant:"ae-codex-direct",model:"codex",job:id}};
  });
}
