// Display size, including phone rotation. Read only bounded MP4/MOV headers,
// skipping media payloads even when moov follows mdat or straddles two pieces.
export async function videoFrame(size,chunk,get){
  let index=-1, data, budget=1024, reads=16;
  async function bytes(at,n){
    if(at<0||at+n>size||n>128)throw RangeError();
    const i=Math.floor(at/chunk), offset=at%chunk;
    if(index!==i){
      if(--reads<0)throw RangeError();
      const raw=await get(i);
      if(!raw||raw.byteLength!==Math.min(chunk,size-i*chunk))throw Error("Missing video piece");
      data=Buffer.from(raw);index=i;
    }
    const first=data.subarray(offset,offset+n);
    return first.length===n?first:Buffer.concat([first,await bytes(at+first.length,n-first.length)]);
  }
  async function boxes({at,end}){
    const out=[];
    while(at<end){
      if(--budget<0||end-at<8)throw RangeError();
      const header=await bytes(at,8), type=header.toString("latin1",4);
      let length=header.readUInt32BE(),skip=8;
      if(length===1){length=Number((await bytes(at+8,8)).readBigUInt64BE());skip=16;}
      else if(length===0)length=end-at;
      if(length<skip||length>end-at)throw RangeError();
      out.push({type,at:at+skip,end:at+length});at+=length;
    }
    return out;
  }
  function field(b,offset,n){
    if(!b||b.at+offset+n>b.end)throw RangeError();
    return bytes(b.at+offset,n);
  }
  try{
    const top=await boxes({at:0,end:size}), movies=top.filter(b=>b.type==="moov");
    if(movies.length!==1||!top.some(b=>b.type==="mdat"&&b.end>b.at))return null;
    const movie=await boxes(movies[0]), header=movie.find(b=>b.type==="mvhd");
    const v=(await field(header,0,1))[0];
    if(v>1)return null;
    const time=await field(header,v?20:12,v?12:8);
    const seconds=(v?Number(time.readBigUInt64BE(4)):time.readUInt32BE(4))/time.readUInt32BE();
    if(!(seconds>0&&Number.isFinite(seconds)))return null;
    let frame=null,audio=false;
    for(const track of movie.filter(b=>b.type==="trak")){
      const children=await boxes(track), media=children.find(b=>b.type==="mdia");
      if(!media)continue;
      const handler=(await boxes(media)).find(b=>b.type==="hdlr");
      if(!handler)continue;
      const kind=(await field(handler,8,4)).toString("latin1");
      if(kind==="soun")audio=true;
      if(kind!=="vide")continue;
      const tk=children.find(b=>b.type==="tkhd"),version=(await field(tk,0,1))[0];
      if(frame||version>1)return null;
      const matrix=await field(tk,version?52:40,44);
      let width=matrix.readUInt32BE(36)/65536,height=matrix.readUInt32BE(40)/65536;
      const [a,b,c,d]=[0,4,12,16].map(k=>matrix.readInt32BE(k));
      if(!a&&!d&&b&&c)[width,height]=[height,width];
      else if(!a||!d||b||c)return null;
      if(!width||!height)return null;
      frame={width,height};
    }
    return frame?{...frame,seconds,audio}:null;
  }catch(e){if(e instanceof RangeError)return null;throw e;}
}
// Allow pixel rounding such as 854 x 480. Never accept 4:5 as the second file.
export const wideVideo=f=>!!f&&Math.abs(f.width*9/(16*f.height)-1)<=0.005;
export const shortVideo=f=>!!f&&Math.abs(f.width*16/(9*f.height)-1)<=0.005&&f.seconds>0&&f.seconds<=180&&f.audio===true;
