/* Minimal ISO BMFF writer for the editor. One contiguous chunk per track, AVC
   length-prefixed frames in display order, optional raw stereo AAC-LC. No app data. */
(function (root) {
  "use strict";
  const bytes = (...a) => Uint8Array.of(...a);
  const ascii = s => bytes(...Array.from(s, c => c.charCodeAt(0)));
  const u16 = n => bytes(n >> 8, n);
  const u32 = n => bytes(n >>> 24, n >>> 16, n >>> 8, n);
  const zero = n => new Uint8Array(n);
  function join(list) {
    const out = zero(list.reduce((sum, a) => sum + a.length, 0));
    let offset = 0;
    for (const a of list) { out.set(a, offset); offset += a.length; }
    return out;
  }
  const box = (name, ...a) => join([u32(8 + a.reduce((n, b) => n + b.length, 0)), ascii(name), ...a]);
  const full = (name, flags, ...a) => box(name, u32(flags), ...a);
  const matrix = join([u32(65536), zero(12), u32(65536), zero(12), u32(0x40000000)]);
  function audioEntry(config) {
    const desc = (id, body) => join([bytes(id, body.length), body]);
    const decoder = desc(4, join([bytes(64, 21, 0, 6, 0), u32(192000), u32(192000), desc(5, config)]));
    const es = desc(3, join([u16(2), bytes(0), decoder, desc(6, bytes(2))]));
    return box("mp4a", zero(6), u16(1), zero(8), u16(2), u16(16), zero(4), u32(48000 * 65536), full("esds", 0, es));
  }
  function videoEntry(config, width, height) {
    return box("avc1", zero(6), u16(1), zero(16), u16(width), u16(height), u32(0x480000), u32(0x480000),
      zero(4), u16(1), zero(32), u16(24), u16(65535), box("avcC", config));
  }
  function track(t, offset, duration) {
    const { video, samples, config, width = 0, height = 0 } = t;
    const count = samples.length, step = video ? 1600 : 1024;
    if (!count || !config || !config.length || samples.some((s, i) => i && s.time <= samples[i-1].time))
      throw Error("The encoder returned incomplete or reordered data. Try Chrome on the Mac.");
    const keys = samples.flatMap((s, i) => s.key ? [u32(i+1)] : []);
    const header = full("tkhd", 7, zero(8), u32(video ? 1 : 2), zero(4), u32(duration),
      zero(12), u16(video ? 0 : 256), zero(2), matrix, u32(width*65536), u32(height*65536));
    const media = full("mdhd", 0, zero(8), u32(48000), u32(count * step), u16(0x55c4), zero(2));
    const handler = full("hdlr", 0, zero(4), ascii(video ? "vide" : "soun"), zero(12), ascii(video ? "Video\0" : "Audio\0"));
    const data = box("dinf", full("dref", 0, u32(1), full("url ", 1)));
    const table = box("stbl",
      full("stsd", 0, u32(1), video ? videoEntry(config, width, height) : audioEntry(config)),
      full("stts", 0, u32(1), u32(count), u32(step)),
      video ? full("stss", 0, u32(keys.length), join(keys)) : zero(0),
      full("stsc", 0, u32(1), u32(1), u32(count), u32(1)),
      full("stsz", 0, u32(0), u32(count), join(samples.map(s => u32(s.data.length)))),
      full("stco", 0, u32(1), u32(offset)));
    const info = box("minf", video ? full("vmhd", 1, zero(8)) : full("smhd", 0, zero(4)), data, table);
    const skip = video ? 0 : priming(t,duration);
    return box("trak", header, box("edts", full("elst", 0, u32(1), u32(duration), u32(skip), u32(65536))), box("mdia", media, handler, info));
  }
  function movie(video, audio) {
    const type = box("ftyp", ascii("isom"), u32(512), ascii("isomiso2avc1mp41"));
    const duration = video.samples.length * 1600;
    const header = full("mvhd", 0, zero(8), u32(48000), u32(duration), u32(65536), u16(256), zero(10), matrix, zero(24), u32(3));
    const tracks = audio ? [video, audio] : [video];
    const payload = tracks.flatMap(t => t.samples.map(s => s.data));
    const size = payload.reduce((n, a) => n + a.length, 0);
    if (size > 200 * 1024 * 1024) throw Error("This export exceeds 200 MB. Shorten it or choose 720p.");
    function index(start) {
      return box("moov", header, ...tracks.map(t => {
        const part = track(t, start, duration);
        start += t.samples.reduce((sum, s) => sum + s.data.length, 0);
        return part;
      }));
    }
    const meta = index(type.length + index(0).length + 8);
    return new Blob([type, meta, u32(size+8), ascii("mdat"), ...payload], {type:"video/mp4"});
  }
  function output(t) {
    return (chunk, meta) => {
      if (meta && meta.decoderConfig && meta.decoderConfig.description) {
        const config = new Uint8Array(meta.decoderConfig.description);
        if (t.config && (t.config.length !== config.length || t.config.some((v,i) => config[i] !== v))) t.changed = true;
        t.config = config;
      }
      const data = zero(chunk.byteLength);
      chunk.copyTo(data);
      t.samples.push({ time:chunk.timestamp, key:chunk.type === "key", data });
    };
  }
  // Some AAC encoders label the first compressed block as time zero even
  // though it still contains encoder priming. Measure that delay using a
  // private, inaudible probe, separate from the user's audio.
  let measuredDelay;
  async function probeDelay(config) {
    if (!root.AudioDecoder) return 0;
    let fault, decoder, encoder, size=0, peak=0, where=0;
    const error=e=>{fault=e;};
    const impulse=4096;
    try {
      decoder=new AudioDecoder({error,output(frame) {
        try {
          const samples=new Float32Array(frame.numberOfFrames);
          frame.copyTo(samples,{planeIndex:0,format:"f32-planar"});
          for (let i=0;i<samples.length;i++) if (Math.abs(samples[i])>peak) {
            peak=Math.abs(samples[i]);where=size+i;
          }
          size+=samples.length;
        } finally {frame.close();}
      }});
      encoder=new AudioEncoder({error,output(chunk,meta) {
        try {
          if (decoder.state==="unconfigured") decoder.configure(meta.decoderConfig);
          decoder.decode(chunk);
        } catch(e) {fault=e;}
      }});
      encoder.configure(config);
      for (let i=0;i<12;i++) {
        const data=new Float32Array(2048);
        if (i===4) data[0]=data[1024]=.85;
        const frame=new AudioData({format:"f32-planar",sampleRate:48000,numberOfChannels:2,
          numberOfFrames:1024,timestamp:Math.round(i*1024/.048),data});
        try {encoder.encode(frame);} finally {frame.close();}
      }
      await encoder.flush();
      if (fault || decoder.state!=="configured") return 0;
      await decoder.flush();
      if (fault || peak<.02 || where<impulse || where>impulse+4096) return 0;
      return where-impulse;
    } catch {return 0;}
    finally {
      if (encoder && encoder.state!=="closed") encoder.close();
      if (decoder && decoder.state!=="closed") decoder.close();
    }
  }
  function priming(t,duration) {
    const reported=Math.round(-t.samples[0].time*.048);
    const padding=t.samples.length*1024-duration;
    return Math.max(0,Math.min(padding,Math.max(reported,t.delay||0)));
  }

  async function encode(canvas, frames, pcm, render, progress, signal) {
    if (!root.VideoEncoder || (pcm && !root.AudioEncoder)) throw Error("MP4 encoding needs a recent Chrome on the Mac. Save your draft first.");
    const video = { video:true, width:canvas.width, height:canvas.height, samples:[] };
    const audio = pcm ? {samples:[]} : null;
    const vc = { codec:"avc1.42002a", width:video.width, height:video.height, framerate:30, latencyMode:"realtime",
      bitrate:Math.min(Math.max(video.width, video.height) > 1280 ? 10500000 : 5500000, Math.floor(1420000000*30/frames)), avc:{format:"avc"} };
    const ac = { codec:"mp4a.40.2", sampleRate:48000, numberOfChannels:2, bitrate:192000 };
    if (!(await VideoEncoder.isConfigSupported(vc)).supported || (audio && !(await AudioEncoder.isConfigSupported(ac)).supported))
      throw Error("H.264 or AAC encoding isn’t available here. Open this project in Chrome on the Mac.");
    let fault;
    const error = e => { fault = e; };
    const v = new VideoEncoder({ output:output(video), error });
    const a = audio && new AudioEncoder({ output:output(audio), error });
    const check = () => { if (signal.aborted) throw Error("Export cancelled."); if (fault) throw fault; };
    try {
      if (a) {
        audio.delay=await (measuredDelay ||= probeDelay(ac));
        check();a.configure(ac);
        for (let i=0; i<pcm.length; i+=1024) {
          check();
          const n = Math.min(1024, pcm.length-i), data = new Float32Array(2*n);
          for (let ch=0; ch<2; ch++) pcm.copyFromChannel(data.subarray(ch*n, (ch+1)*n), ch, i);
          const frame = new AudioData({ format:"f32-planar", sampleRate:48000, numberOfChannels:2, numberOfFrames:n, timestamp:Math.round(i/0.048), data });
          try { a.encode(frame); } finally { frame.close(); }
          if (a.encodeQueueSize > 80) await new Promise(resolve => setTimeout(resolve, 8));
        }
        await a.flush();
      }
      v.configure(vc);
      for (let i=0; i<frames; ++i) {
        check();
        await render(i/30);
        const frame = new VideoFrame(canvas, {timestamp:Math.round(i*1e6/30), duration:33333});
        try { v.encode(frame, {keyFrame:i%60 === 0}); } finally { frame.close(); }
        if (v.encodeQueueSize > 10 || i%6 === 0) { progress(i/frames); await new Promise(resolve => setTimeout(resolve, 4)); }
      }
      await v.flush();
      check();
      if (video.changed || (audio && audio.changed) || video.samples.length !== frames || (audio && audio.samples.length*1024 < frames*1600))
        throw Error("The encoder dropped frames. Try 720p.");
      return movie(video, audio);
    } finally {
      if (v.state !== "closed") v.close();
      if (a && a.state !== "closed") a.close();
    }
  }
  root.HQMP4 = {encode, movie, priming};
})(window);
