// Minimal MP4 headers for the display size, audio and duration checks.
function box(type,...parts){
  const buf=Buffer.concat([Buffer.alloc(8),...parts]);
  buf.writeUInt32BE(buf.length);buf.write(type,4);
  return buf;
}
export function movie(w,h,rotation=false,seconds=25,sound=true,padding=1){
  const head=Buffer.alloc(100),track=Buffer.alloc(84);
  head.writeUInt32BE(1000,12);head.writeUInt32BE(1000*seconds,16);
  track.writeInt32BE(65536,rotation?44:40);
  track.writeInt32BE(rotation?-65536:65536,rotation?52:56);
  track.writeUInt32BE(w*65536,76);track.writeUInt32BE(h*65536,80);
  const media=type=>box("mdia",box("hdlr",Buffer.alloc(8),Buffer.from(type)));
  return Buffer.concat([box("ftyp",Buffer.from("isom0000")),box("mdat",Buffer.alloc(padding)),
    box("moov",box("mvhd",head),box("trak",box("tkhd",track),media("vide")),
      ...(sound?[box("trak",media("soun"))]:[]))]);
}
