/* Content → Make. Sources, preview and encoding stay on this device. HQ gets
   the final movie only on confirmation. Project history contains no media. */
(function (root) {
  "use strict";
  let active;
  const MAX = 180, MIN = 0.1, MAX_SIZE = 320*1024*1024;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const round = x => Math.round(x*1000)/1000;
  const fmt = t => Math.floor(t/60) + ":" + String(Math.floor(t)%60).padStart(2,"0") + "." + Math.floor((t%1)*10+1e-8);
  const esc = x => String(x ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const looks = { Natural:"none", Cinema:"contrast(1.13) saturate(.87) sepia(.13)", Velvet:"saturate(1.24) sepia(.18) brightness(1.05)", Steel:"saturate(.6) contrast(1.24) hue-rotate(-8deg)", Mono:"grayscale(1) contrast(1.18)" };
  const formats = { "9:16":[9,16], "1:1":[9,9], "16:9":[16,9], "4:5":[9,11.25] };
  const dims = (ratio, res) => formats[ratio].map(n => Math.round(n*res/18)*2);
  const length = c => (c.out-c.in)/c.speed;
  const start = (p,i) => p.clips.slice(0,i).reduce((a,c) => a+length(c),0);
  const duration = p => start(p,p.clips.length);
  // Container timestamps may round a frame boundary up by a millisecond.
  const framesFor = seconds => Math.max(1,Math.ceil(seconds*30-.06));
  const at = (p,t) => {
    let a=0;
    for (let i=0; i<p.clips.length; ++i) {
      const c=p.clips[i], n=length(c);
      if (t < a+n-1e-7 || i === p.clips.length-1)
        return {i,c,local:clamp(t-a,0,n),time:clamp(c.in+(t-a)*c.speed,c.in,c.out)};
      a+=n;
    }
  };
  // Mark transients, not a guessed BPM. Store times against the original song so
  // a delayed intro and a later trim do not detach marks from their sound.
  function accents(pcm, offset=0, span=MAX) {
    const rate=pcm.sampleRate, hop=Math.max(1,Math.round(rate*.01));
    const a=pcm.getChannelData(0), b=pcm.numberOfChannels>1?pcm.getChannelData(1):a;
    const start=Math.max(0,Math.floor(offset*rate)), stop=Math.min(a.length,start+Math.ceil(span*rate));
    const power=[], flux=[];
    let prior=0;
    for (let i=start;i<stop;i+=hop) {
      let sum=0;
      for (let j=i;j<Math.min(stop,i+hop);j+=2) sum+=a[j]*a[j]+b[j]*b[j];
      const n=Math.sqrt(sum/hop);
      power.push(n);flux.push(Math.max(0,n-prior));prior=.35*prior+.65*n;
    }
    const marks=[];
    for (let i=1;i<flux.length-1;i++) {
      if (flux[i]<.009 || flux[i]<flux[i-1] || flux[i]<=flux[i+1]) continue;
      let sum=0, n=0;
      for (let j=Math.max(0,i-26);j<=Math.min(i+26,flux.length-1);j++) {sum+=flux[j];n++;}
      if (flux[i]<Math.max(sum/n*3.1,power[i]*.125)) continue;
      const prev=marks.at(-1);
      if (prev!==undefined && (i-prev)*hop<rate*.22) {
        if (flux[prev]<flux[i]) marks[marks.length-1]=i;
      } else marks.push(i);
    }
    return marks.map(i=>round((start+i*hop)/rate));
  }
  function beats(p) {
    return p.music?(p.marks||[]).map(t=>Math.round((t-p.offset+p.delay)*30)/30)
      .filter(t=>t>=p.delay-.0167 && t>=0 && t<=duration(p)+.0167):[];
  }
  // Start with the existing in points. Never lengthen a clip or skip a source.
  function rhythmCut(p, stride=1) {
    const points=beats(p), copy=structuredClone(p);
    let time=0, changed=0, aligned=0;
    for (const c of copy.clips) {
      const was=length(c);
      if (time>=p.delay-.001) {
        const candidates=points.filter(t=>t>=time+MIN-.00001 && t<=time+was+.00001);
        const point=candidates[stride-1];
        if (point!=null) {
          const n=Math.min(was,point-time);
          if (was-n>.00001 && (!c.text || n>=c.from+.1)) {
            c.out=c.in+n*c.speed;
            c.until=Math.min(c.until,n);
            c.from=clamp(c.from,0,Math.max(0,c.until-.01));
            changed++;
          }
          if (Math.abs(length(c)-n)<.00001) aligned++;
        }
      }
      time+=length(c);
    }
    return {copy,changed,aligned};
  }
  // Source seconds keep the same framing on each frame after a trim, split or speed change.
  function motionFrame(c,local) {
    if (c.keys?.length) {
      const time=c.in+local*c.speed, keys=c.keys;
      const i=keys.findIndex(k=>k.time>=time);
      const b=keys[i<0?keys.length-1:i],a=i<=0?b:keys[i-1];
      const u=a===b?0:(time-a.time)/(b.time-a.time);
      const mix=c.curve==="Linear"?u:c.curve==="Ease out"?1-(1-u)**3:u*u*(3-2*u);
      const interpolate=k=>a[k]+(b[k]-a[k])*mix;
      return {zoom:interpolate("zoom"),x:interpolate("x"),y:interpolate("y")};
    }
    const q=clamp(local/length(c),0,1);
    const a=c.easeFrom??0,b=c.easeTo??1,u=a+(b-a)*q;
    const smooth=u*u*(3-2*u);
    const zoom=c.zoom*(c.motion==="Push in"?1+.16*smooth:c.motion==="Pull out"?1+.16*(1-smooth):1);
    const x=c.motion==="Pan right"?-100+200*smooth:c.motion==="Pan left"?100-200*smooth:c.x;
    return {zoom:/^Pan /.test(c.motion)?zoom*1.14:zoom,x,y:c.y};
  }

  // Decoders truncate the repeating decimals of 30 fps timestamps.
  // Seek slightly inside the requested frame, never beyond the trimmed cut.
  function pictureTime(pos,max) {
    return Math.max(0,Math.min(max-.002,pos.c.out-.0001,pos.time+.0005));
  }
  function split(p,t) {
    const pos=at(p,t);
    if (!pos || pos.local<MIN || length(pos.c)-pos.local<MIN) return false;
    const {i,c,time,local}=pos;
    const right={...c,in:time,fade:"Cut",from:Math.max(0,c.from-local),until:Math.max(0,c.until-local)};
    if (!right.until) {right.text="";right.until=length(right);}
    if (c.motion && c.motion!=="Still") {
      const mid=(c.easeFrom??0)+((c.easeTo??1)-(c.easeFrom??0))*local/length(c);
      c.easeTo=right.easeFrom=mid;
    }
    delete c.exit;
    c.out=time;
    if (c.from<local) right.entrance="None";
    if (c.from>=local) {c.text="";c.from=0;}
    c.until=Math.min(c.until,local);
    p.clips.splice(i+1,0,right);
    return true;
  }
  function reference(p) {
    const clips=p.clips, secs=duration(p);
    const top=key => clips.slice().sort((a,b) => length(b)-length(a))[0][key];
    return { ratio:p.ratio, count:clips.length, seconds:round(secs), look:top("look"),
      speed:round(clips.reduce((a,c)=>a+length(c)*c.speed,0)/secs),
      transitions:clips.filter(c=>c.fade!=="Cut" || (c.exit && c.exit!=="Cut")).length, music:!!(p.music && p.gain),
      captions:clips.filter(c=>c.text.trim()).length };
  }
  function refSummary(p) {
    const r=reference(p);
    return esc([r.ratio, r.look, Math.round(100*r.seconds/r.count)/100+"s per shot", r.speed+"× speed",
      r.captions+" of "+r.count+" with text", r.transitions+" of "+r.count+" with effects",
      r.music?"Added soundtrack":"No added soundtrack"].join(" · "));
  }
  const paths = {
    add:"M12 5v14M5 12h14",back:"M15 5l-7 7 7 7",forward:"M9 5l7 7-7 7",
    play:"M7 4v16l13-8z",pause:"M8 5v14M16 5v14",start:"M5 5v14M19 5L8 12l11 7z",
    split:"M5 5v14M19 5v14M12 2v20M3 5h5m8 0h5M3 19h5m8 0h5",
    delete:"M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7",
    duplicate:"M9 9h12v12H9zM15 6V3H3v12h3",save:"M4 3h13l4 4v14H3V3h1zm3 0v6h9V3M7 21v-8h10v8",
    undo:"M9 5L3 11l6 6M3 11h11q7 0 7 8",redo:"M15 5l6 6-6 6m6-6H10q-7 0-7 8",
    prevFrame:"M5 5v14M19 5l-10 7 10 7z",nextFrame:"M19 5v14M5 5l10 7-10 7z",
    focus:"M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5",layer:"M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 18l10 5 10-5",animate:"M12 3 21 12 12 21 3 12z",marker:"M5 3h14v18l-7-5-7 5z",
    music:"M9 17V5l11-2v12M9 9l11-2M9 17a3.3 2.8 0 1 0 0 .1M20 15a3.3 2.8 0 1 0 0 .1",
    export:"M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6",close:"M5 5l14 14m0-14L5 19",
    frame:"M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M9 12h6m-3-3v6",
    clip:"M3 4h18v16H3zM3 9h18M8 4 5 9m9-5-3 5m9-5-3 5",type:"M4 7V4h16v3m-8-3v16m-4 0h8",
    film:"M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4",
    clock:"M12 3a9 9 0 1 1-.01 0M12 7v5l4 2",open:"M3 19V5h6l2 3h10v11z"
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  const button = (key,title,text="",extra="") => `<button type="button" data-do="${key}" title="${esc(title)}" aria-label="${esc(title)}" ${extra}>${paths[key]?icon(key):""}${text}</button>`;
  const options = (pairs,sel) => pairs.map(x=> {
    const [v,s]=Array.isArray(x)?x:[x,x];
    return `<option value="${esc(v)}"${v===sel?" selected":""}>${esc(s)}</option>`;
  }).join("");
  const pick = (label,key,items,val) => `<label>${label}<select data-key="${key}">${options(items,val)}</select></label>`;
  const range = (label,key,v,min,max,step=1,unit="") => `<label class="cut-range"><span>${label}</span><output>${round(v)}${unit}</output><input data-key="${key}" aria-label="${label}" data-unit="${unit}" type="range" min="${min}" max="${max}" step="${step}" value="${round(v)}"></label>`;
  function launch() {
    const bars=Array.from({length:74},(_,i)=>`<path d="M${12+i*3} 84v${(2+Math.abs(Math.sin(i*12)*Math.sin(i/8))*11).toFixed(1)}"/>`).join("");
    return `<button class="cs-launch" type="button" data-cut-open>
      <span><small>${icon("clip")} Manual editor</small><strong>Make your own cut</strong>
      <span>Trim clips, mix audio and add text.</span><b>Open editor ${icon("forward")}</b></span>
      <svg class="cs-art" viewBox="0 0 246 120" fill="none" aria-hidden="true">
        <path stroke="#ffffff55" stroke-dasharray="1 7" d="M8 16H240" stroke-width="5"/>
        <g fill="#88edcf"><rect x="7" y="31" width="56" height="41" rx="6"/><rect x="66" y="31" width="108" height="41" rx="6"/><rect x="177" y="31" width="63" height="41" rx="6"/></g>
        <path fill="#102b32" opacity=".65" d="M10 66l20-31 13 19 10-12 8 24zm61 0 30-29 17 20 24-20 27 29zm111 0 22-29 32 29z"/>
        <rect x="7" y="76" width="233" height="27" rx="5" fill="#6c60b6"/><g stroke="#d3cbff" stroke-width="1.7">${bars}</g>
        <path d="M132 13v102" stroke="white" stroke-width="2"/><path fill="white" d="M126 6h12v10l-6 6-6-6z"/>
      </svg></button>`;
  }
  // Portable project v1. A fixed header, UTF-8 manifest and one copy of each
  // used source. The checksum covers the manifest and media, read in bounded slices.
  const MAGIC="HQCut01\n", MAX_META=512*1024;
  function expectProject(ok) {
    if (!ok) throw Error("Incomplete or invalid HQ project. Try another copy.");
  }
  async function checksum(blob) {
    const table=new Uint32Array(256);
    for (let n=0;n<256;n++) {
      let x=n;
      for(let bit=0;bit<8;bit++) x=(x>>>1)^((x&1)?0xedb88320:0);
      table[n]=x;
    }
    let crc=-1;
    const block=4*1024*1024;
    for (let i=0;i<blob.size;i+=block) {
      const buf=new Uint8Array(await blob.slice(i,i+block).arrayBuffer());
      for (let j=0;j<buf.length;j++) crc=(crc>>>8)^table[(crc^buf[j])&255];
    }
    return (~crc)>>>0;
  }
  function checkTimeline(p) {
    const num=(v,min,max)=>Number.isFinite(v) && v>=min && v<=max;
    const validID=x=>Number.isSafeInteger(x)&&x>0;
    const one=(v,a)=>typeof v==="string"&&a.includes(v);
    const ok=expectProject;
    ok(p && typeof p.title==="string" && p.title.length<=80 && one(p.ratio,Object.keys(formats)));
    ok(Array.isArray(p.clips) && p.clips.length && p.clips.length<=80);
    ok(p.music===null || validID(p.music));
    ok(num(p.gain,0,100) && num(p.offset,0,600) && num(p.delay,0,96000));
    if (p.marks!==undefined) ok(Array.isArray(p.marks) && p.marks.length<=10000 &&
      p.marks.every((v,i)=>num(v,0,600) && (!i || v>p.marks[i-1])));
    for (const c of p.clips) {
      ok(c && validID(c.id) && c.id!==p.music && num(c.in,0,600) && num(c.out,c.in,600.001));
      ok([.5,.75,1,1.25,1.5,2,3].includes(c.speed) && length(c)>=MIN-.00002);
      if (c.exit!==undefined) ok(one(c.exit,["Cut","Fade","Flash"]));
      if (c.edgeSeconds!==undefined) ok(num(c.edgeSeconds,.1,1));
      ok(one(c.look,Object.keys(looks)) && one(c.fade,["Cut","Fade","Flash"]) && one(c.fit,["Fit","Fill"]));
      ok(c.motion===undefined || one(c.motion,["Still","Push in","Pull out","Pan left","Pan right"]));
      if (c.overlay!==undefined) {
        const o=c.overlay;
        ok(o && validID(o.id) && o.id!==p.music && num(o.width,5,200) && num(o.opacity,0,100) &&
          num(o.left,0,100) && num(o.top,0,100) && one(o.blend,["Normal","Screen","Multiply","Overlay"]));
      }
      ok(c.entrance===undefined || one(c.entrance,["None","Rise","Fade","Pop"]));
      ok(c.curve===undefined || one(c.curve,["Smooth","Linear","Ease out"]));
      if (c.keys!==undefined) ok(Array.isArray(c.keys) && c.keys.length<=128 &&
        c.keys.every((k,i)=>k && num(k.time,0,600.001) && (!i || k.time>c.keys[i-1].time) &&
          num(k.zoom,100,250) && num(k.x,-100,100) && num(k.y,-100,100)));
      ok(num(c.easeFrom??0,0,1) && num(c.easeTo??1,0,1));
      ok(num(c.gain,0,100) && num(c.x,-100,100) && num(c.y,-100,100) && num(c.zoom,100,250));
      ok(typeof c.text==="string" && c.text.length<=150 && one(c.font,["Arial","Georgia","Verdana","Impact"]));
      ok(typeof c.color==="string" && /^#[\da-f]{6}$/i.test(c.color) && num(c.size,3,11) && num(c.yText,5,95));
      ok(num(c.from,0,length(c)+.001) && num(c.until,c.from,length(c)+.001));
    }
    return usedSources(p);
  }
  function usedSources(p) {
    return new Set(p.clips.flatMap(c=>c.overlay?[c.id,c.overlay.id]:[c.id]).concat(p.music||[]));
  }
  async function packProject(project,files) {
    const ids=checkTimeline(project);
    const meta=[], parts=[];
    for (const id of ids) {
      const f=files.get(id);
      expectProject(f && f.size);
      meta.push([id,f.name,f.type,f.size]);parts.push(f);
    }
    const manifest=new Blob([JSON.stringify({project,meta})]);
    const body=new Blob([manifest,...parts]);
    expectProject(manifest.size<=MAX_META && body.size-manifest.size<=MAX_SIZE);
    const header=new DataView(new ArrayBuffer(8));
    header.setUint32(0,manifest.size);header.setUint32(4,await checksum(body));
    return new Blob([MAGIC,header,body],{type:"application/octet-stream"});
  }
  async function unpackProject(blob) {
    expectProject(blob.size>16 && blob.size<=MAX_SIZE+MAX_META+16 && await blob.slice(0,8).text()===MAGIC);
    const view=new DataView(await blob.slice(8,16).arrayBuffer()),n=view.getUint32(0);
    expectProject(n>0 && n<=MAX_META && blob.size>16+n && blob.size-16-n<=MAX_SIZE);
    expectProject(view.getUint32(4)===await checksum(blob.slice(16)));
    let obj;
    try {obj=JSON.parse(await blob.slice(16,16+n).text());} catch {expectProject(false);}
    const ids=checkTimeline(obj?.project), files=[];
    expectProject(Array.isArray(obj.meta) && obj.meta.length===ids.size);
    let at=16+n;
    for (const row of obj.meta) {
      expectProject(Array.isArray(row)&&row.length===4);
      const [id,name,type,size]=row;
      expectProject(ids.delete(id) && typeof name==="string" && name.length<=1024 &&
        typeof type==="string" && type.length<=128 && Number.isSafeInteger(size) && size>0 && at+size<=blob.size);
      files.push([id,new File([blob.slice(at,at+size)],name,{type})]);
      at+=size;
    }
    expectProject(!ids.size && at===blob.size);
    return {project:obj.project,files};
  }

  /* A single, explicitly saved, local draft per signed-in editor. Blobs are never
     copied on undo. Replacing the project and its files is one transaction. */
  // Some WebKit stores accept ArrayBuffers but abort a transaction containing a
  // File. Save bounded pieces there, then publish the manifest in one commit.
  // Pieces are separate from draft records, so opening the editor is still cheap.
  const PART_BYTES=4*1024*1024, pendingStorage=new Map();
  let preferParts=false;
  function partStore() {
    return new Promise((ok,no)=>{
      const req=indexedDB.open("hq-cut-parts",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("parts");
      req.onsuccess=()=>ok(req.result);
      req.onerror=()=>no(req.error);
    });
  }
  function piece(db,action,key,value) {
    return new Promise((ok,no)=>{
      const tx=db.transaction("parts",action==="get"?"readonly":"readwrite"),store=tx.objectStore("parts");
      const op=action==="put"?store.put(value,key):action==="get"?store.get(key):store.delete(key);
      tx.oncomplete=()=>ok(op.result);
      tx.onabort=()=>no(tx.error);
    });
  }
  async function unpackLocal(scope,source) {
    if (!source || source.parts!==1) return source;
    if (!Number.isSafeInteger(source.size) || source.size<=0 || source.size>MAX_SIZE ||
        !/^[a-f0-9-]{36}$/.test(source.tag)) throw Error("Invalid local media record.");
    const db=await partStore(),parts=[];
    try {
      for (let at=0;at<source.size;at+=PART_BYTES) {
        const chunk=await piece(db,"get",[scope,source.tag,at]);
        if (!(chunk instanceof ArrayBuffer) || chunk.byteLength!==Math.min(PART_BYTES,source.size-at))
          throw Error("Local media incomplete. Open the original project file.");
        parts.push(new Blob([chunk]));
      }
      return new File(parts,source.name,{type:source.type,lastModified:source.lastModified});
    } finally {db.close();}
  }
  function localRecord(store,key,action,record) {
    const scope=(store===recoveryRecord?"auto:":"draft:")+key;
    const run=async()=>{
      if (action!=="put") {
        const result=await store(key,action);
        if (action==="clear" || action==="delete") {
          const db=await partStore();
          try {await piece(db,"delete",IDBKeyRange.bound([scope],[scope,[]]));}
          finally {db.close();}
        }
        return result;
      }
      if (!record.files.length) return store(key,action,record);
      if (!preferParts) {
        try {return await store(key,action,record);}
        catch(e) {
          if (!["UnknownError","DataCloneError","AbortError"].includes(e?.name)) throw e;
          preferParts=true;
        }
      }
      const db=await partStore(),files=[],tags=[];
      const remove=tag=>piece(db,"delete",IDBKeyRange.bound([scope,tag],[scope,tag,[]])).catch(()=>{});
      const prior=store===draftRecord?await store(key,"get"):null;
      try {
        for (const [id,file] of record.files) {
          const tag=crypto.randomUUID();
          tags.push(tag);
          for (let at=0;at<file.size;at+=PART_BYTES) {
            const bytes=await file.slice(at,at+PART_BYTES).arrayBuffer();
            await piece(db,"put",[scope,tag,at],bytes);
          }
          files.push([id,{parts:1,tag,size:file.size,name:file.name,type:file.type,lastModified:file.lastModified}]);
        }
        await store(key,"put",{...record,files});
        for (const [,file] of prior?.files||[]) if (file.parts===1) await remove(file.tag);
      } catch(e) {
        for (const tag of tags) await remove(tag);
        throw e;
      } finally {db.close();}
    };
    const tail=pendingStorage.get(scope);
    const done=tail?tail.then(run,run):run();
    pendingStorage.set(scope,done);
    const finish=()=>{if (pendingStorage.get(scope)===done) pendingStorage.delete(scope);};
    done.then(finish,finish);
    return done;
  }
  function draft(...args) {return localRecord(draftRecord,...args);}
  function recovery(...args) {return localRecord(recoveryRecord,...args);}
  function draftRecord(id,action,record) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("hq-local-cuts",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("drafts");
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction("drafts",action==="get"?"readonly":"readwrite");
        const box=tx.objectStore("drafts");
        const op=action==="put"?box.put(record,id):action==="delete"?box.delete(id):box.get(id);
        tx.oncomplete=()=>{db.close();resolve(op.result);};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  function wait(el,event,ms=12000,signal) {
    return new Promise((resolve,reject)=>{
      const clean=()=>{clearTimeout(timer);signal?.removeEventListener("abort",cancel);el.removeEventListener(event,ok);el.removeEventListener("error",bad);};
      const ok=()=>{ clean();resolve(); };
      const bad=()=>{clean();reject(Error("Can’t read this media. Try a short H.264 MP4, JPG, PNG, MP3 or WAV."));};
      const cancel=()=>{clean();reject(Error("Import cancelled."));};
      const timer=setTimeout(bad,ms);
      if (signal?.aborted) return cancel();
      signal?.addEventListener("abort",cancel,{once:true});
      el.addEventListener(event,ok);el.addEventListener("error",bad);
    });
  }
  async function seek(v,t) {
    t=clamp(t,0,Math.max(0,v.duration-.002));
    if (Math.abs(v.currentTime-t)<.0002 && v.readyState>=2 && !v.seeking) return;
    const ready=wait(v,"seeked");
    v.currentTime=t;
    await ready;
  }
  function findRepeats(p) {
    const overlaps=[];
    for (let i=0;i<p.clips.length;i++) {
      const c=p.clips[i];
      for (let j=i+1;j<p.clips.length;j++) {
        const d=p.clips[j];
        const overlap=Math.min(c.out,d.out)-Math.max(c.in,d.in);
        if (d.id===c.id && overlap>.249) overlaps.push([i+1,j+1,round(overlap)]);
      }
    }
    return overlaps;
  }
  function caption(ctx,c,w,h) {
    const size=w*c.size/100;
    ctx.font=`${c.font==="Georgia"?"bold":"750"} ${size}px ${c.font}`;
    const lines=[];
    let wide=false;
    for (const para of c.text.trim().split(/\n/)) {
      let line="";
      for (const word of para.trim().split(/\s+/)) {
        const next=line?line+" "+word:word;
        if (ctx.measureText(next).width>w*.82 && line) {lines.push(line);line=word;}
        else line=next;
      }
      lines.push(line);
    }
    const lineH=size*1.17,span=lineH*lines.length;
    const y=clamp(h*c.yText/100,span/2+5,h-span/2-5);
    for (const line of lines) if (ctx.measureText(line).width>w*.68) wide=true;
    return {size,lines,lineH,y,wide,unsafe:y-span/2<h*.1||y+span/2>h*.78,overflow:span>h-10};
  }
  function brightness(ctx) {
    const src=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;
    let total=0;
    for (let i=0;i<src.length;i+=4) total+=.2126*src[i]+.7152*src[i+1]+.0722*src[i+2];
    return Math.round(total*4/src.length);
  }
  function draw(ctx,pos,m,media) {
    const {c,local}=pos, w=ctx.canvas.width,h=ctx.canvas.height;
    const src=m.el, sw=src.videoWidth||src.naturalWidth,sh=src.videoHeight||src.naturalHeight;
    const frame=motionFrame(c,local);
    const scale=(c.fit==="Fill"?Math.max:Math.min)(w/sw,h/sh)*frame.zoom/100;
    const width=sw*scale,height=sh*scale;
    ctx.fillStyle="#050508";ctx.fillRect(0,0,w,h);
    ctx.save();ctx.filter=looks[c.look];
    ctx.drawImage(src,(w-width)/2-Math.abs(w-width)*frame.x/200,(h-height)/2-Math.abs(h-height)*frame.y/200,width,height);
    ctx.restore();
    if (c.overlay) {
      const o=c.overlay, img=media.get(o.id).el, ww=w*o.width/100,hh=ww*img.naturalHeight/img.naturalWidth;
      ctx.save();
      ctx.globalAlpha=o.opacity/100;
      ctx.globalCompositeOperation=o.blend==="Normal"?"source-over":o.blend.toLowerCase();
      ctx.drawImage(img,w*o.left/100-ww/2,h*o.top/100-hh/2,ww,hh);
      ctx.restore();
    }
    if (c.text && local>=c.from && local<c.until) {
      ctx.save();
      const {size,lines,lineH,y}=caption(ctx,c,w,h);
      if (c.entrance && c.entrance!=="None") {
        const u=clamp((local-c.from)/Math.min(.24,(c.until-c.from)*.5),0,1);
        ctx.globalAlpha=1-(1-u)**3;
        if (c.entrance==="Rise") ctx.translate(0,size*(1-u)**3);
        if (c.entrance==="Pop") {
          const scale=1+2.7*(u-1)**3+1.7*(u-1)**2;
          ctx.translate(w/2,y);ctx.scale(scale,scale);ctx.translate(-w/2,-y);
        }
      }
      ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillStyle=c.color;ctx.shadowColor="rgba(0,0,0,.9)";ctx.shadowBlur=size*.19;ctx.shadowOffsetY=size*.04;
      for (let i=0;i<lines.length;i++) ctx.fillText(lines[i],w/2,y+(i-(lines.length-1)/2)*lineH,w*.86);
      ctx.restore();
    }
    const remaining=length(c)-local, edge=local<remaining?c.fade:c.exit;
    if (edge && edge!=="Cut") {
      const f=1-Math.min(local,remaining)/Math.min(c.edgeSeconds??.26,length(c)*.5);
      if (f>0) {ctx.save();ctx.globalAlpha=f;ctx.fillStyle=edge==="Flash"?"white":"black";ctx.fillRect(0,0,w,h);ctx.restore();}
    }
  }
  function score(ctx,p,media,t,stopAt,when) {
    const playing=[];
    function add(id,time,offset,speed,gain,span) {
      const m=media.get(id);
      if (!m?.pcm || !gain) return;
      const at=Math.max(t,time), skip=(at-time)*speed+offset;
      const n=Math.min(stopAt-at, time+span-at,(m.pcm.duration-skip)/speed);
      if (n<=0) return;
      const src=ctx.createBufferSource(),amp=ctx.createGain(),from=when+at-t,to=from+n;
      src.buffer=m.pcm;src.playbackRate.value=speed;
      const edge=Math.min(.006,n/3);
      amp.gain.setValueAtTime(0,from);amp.gain.linearRampToValueAtTime(gain/100,from+edge);
      amp.gain.setValueAtTime(gain/100,to-edge);amp.gain.linearRampToValueAtTime(0,to);
      src.connect(amp);amp.connect(ctx.destination);src.start(from,skip);src.stop(to);playing.push(src);
    }
    let time=0;
    for (const c of p.clips) {add(c.id,time,c.in,c.speed,c.gain,length(c));time+=length(c);}
    if (p.music) add(p.music,p.delay,p.offset,1,p.gain,stopAt);
    return playing;
  }
  // Only the two pinned decoder resources cross the network. The worker has
  // a private in-memory filesystem and a fixed input name, never a URL.
  function convertWorker() {
    self.onmessage=async({data:{file,wasm,allowCopy}})=>{
      try {
        const ff=await self.createFFmpegCore({wasmBinary:wasm});
        ff.FS.writeFile("source",new Uint8Array(await file.arrayBuffer()));
        let last=0;
        ff.setProgress(({progress})=>{
          const pc=Math.min(99,Math.floor(progress*100));
          if (pc>last) {last=pc;self.postMessage({pc});}
        });
        const input=["-nostdin","-protocol_whitelist","file","-i","source","-map","0:V:0","-map","0:a:0?",
          "-sn","-dn","-map_metadata","-1","-t","601"];
        const audio=["-c:a","aac","-ac","2","-ar","48000","-b:a","160k"];
        // The MP4 muxer rejects incompatible codec tags. Keep AVC packets
        // intact when possible, and normalise the original audio for editing.
        if (allowCopy) {
          const result=ff.exec(...input,"-c:v","copy","-tag:v","avc1",...audio,"quick.mp4");
          if (result===0) {
            const bytes=ff.FS.readFile("quick.mp4");
            self.postMessage({bytes,copied:true},[bytes.buffer]);
            return;
          }
          ff.reset();
          try {ff.FS.unlink("quick.mp4");} catch {}
          last=0;
        }
        self.postMessage({encoding:true});
        const code=ff.exec(...input,"-vf",
          "scale=w='min(iw,1920)':h='min(ih,1920)':force_original_aspect_ratio=decrease:force_divisible_by=2",
          "-c:v","libx264","-preset","ultrafast","-crf","20","-pix_fmt","yuv420p","-threads","1",
          ...audio,"edit.mp4");
        if (code!==0) throw Error();
        const bytes=ff.FS.readFile("edit.mp4");
        self.postMessage({bytes},[bytes.buffer]);
      } catch {self.postMessage({error:true});}
    };
  }
  const copiedVideo=new WeakSet();
  async function compatibleCopy(file,status,signal,allowCopy=true) {
    status("Loading the local video converter · 31 MB");
    async function asset(ext,hash) {
      const r=await fetch("https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core."+ext,
        {credentials:"omit",referrerPolicy:"no-referrer",cache:"force-cache",signal});
      if (!r.ok) throw Error("Converter unavailable. Check your connection.");
      const buf=await r.arrayBuffer();
      const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",buf));
      if (Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("")!==hash) throw Error("Converter verification failed.");
      return buf;
    }
    const [js,wasm]=await Promise.all([
      asset("js","b266ab5b952555881dd6310663986994a182acb2b7ff25cf10a25f7a37ac2b21"),
      asset("wasm","9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7")
    ]).catch(e=>{throw signal.aborted?Error("Conversion cancelled."):e instanceof TypeError?Error("Connect to the internet to load the converter."):e;});
    const url=URL.createObjectURL(new Blob([js,"\n;(",convertWorker.toString(),")();"],{type:"text/javascript"}));
    let worker,timer;
    try {
      worker=new Worker(url);
      return await new Promise((resolve,reject)=>{
        const stop=()=>reject(Error("Conversion stopped. Original unchanged."));
        if (signal.aborted) return stop();
        signal.addEventListener("abort",stop,{once:true});
        timer=setTimeout(()=>reject(Error("Conversion took too long. Try a shorter clip.")),600000);
        const fail=()=>reject(Error("Unable to convert this video here. Try a shorter H.264 MP4."));
        worker.onerror=fail;
        worker.onmessage=({data})=>{
          if (data.error) return fail();
          if (data.encoding) return status("Encoding video on this device…");
          if (data.bytes) {
            const copy=new File([data.bytes],file.name.replace(/\.[^.]+$/,"")+" - edit.mp4",{type:"video/mp4"});
            if (data.copied) copiedVideo.add(copy);
            return resolve(copy);
          }
          status("Converting on this device · "+data.pc+"%");
        };
        status(allowCopy?"Checking if the original video can be reused…":"Converting on this device…");
        worker.postMessage({file,wasm,allowCopy},[wasm]);
      });
    } finally {clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);}
  }
  /* Editor layer (14 Dec 2026): touch reorder, trim snapping, scrub seeking, a cached
     waveform and a local recovery copy. These helpers are pure: clocks, timers and
     storage are handed in, so they run in the offline tests. */
  function reorder(p,from,to) {
    const n=p.clips.length;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from<0 || to<0 || from>=n || to>=n || from===to) return false;
    const [c]=p.clips.splice(from,1);
    p.clips.splice(to,0,c);
    return true;
  }
  // Where a lifted clip lands: one place for every other clip whose centre is left of the finger.
  function dropIndex(centres,from,x) {
    let slot=0;
    for (let i=0;i<centres.length;i++) if (i!==from && centres[i]<x) slot++;
    return slot;
  }
  function snapTo(value,points,reach) {
    let best=null;
    for (const point of points) {
      const gap=Math.abs(point-value);
      if (gap<=reach && (best===null || gap<Math.abs(best-value))) best=point;
    }
    return best===null?{value,hit:false}:{value:best,hit:true};
  }
  // One edge of a clip moved by source seconds, from the clip as it was when the drag began.
  // A caption that ran to the end of the clip keeps running to the new end.
  function trimClip(initial,edge,delta,sourceDuration) {
    const c={...initial};
    if (edge==="in") c.in=clamp(initial.in+delta,0,initial.out-MIN*c.speed);
    else c.out=clamp(initial.out+delta,initial.in+MIN*c.speed,sourceDuration);
    const n=length(c);
    c.until=Math.abs(initial.until-length(initial))<.005?n:Math.min(initial.until,n);
    c.from=clamp(initial.from,0,Math.max(0,c.until-.01));
    return c;
  }
  // 100 peaks a second, read once per song. Redrawing the waveform no longer rescans the audio.
  function envelope(pcm) {
    const data=pcm.getChannelData(0),hop=Math.max(1,Math.round(pcm.sampleRate/100));
    const out=new Float32Array(Math.ceil(data.length/hop)),stride=Math.max(1,Math.floor(hop/120));
    for (let i=0;i<out.length;i++) {
      let peak=0;
      for (let j=i*hop,end=Math.min(data.length,j+hop);j<end;j+=stride) {
        const v=Math.abs(data[j]);
        if (v>peak) peak=v;
      }
      out[i]=peak;
    }
    return out;
  }
  function peakIn(env,from,to) {
    let peak=0;
    for (let i=Math.max(0,Math.floor(from*100)),end=Math.min(env.length,Math.max(i+1,Math.ceil(to*100)));i<end;i++) if (env[i]>peak) peak=env[i];
    return peak;
  }
  // Scrubbing: while the decoder is still seeking, keep only the newest position.
  // landed() draws the frame that arrived and returns false to stop following.
  const wanted=new WeakMap();
  function scrubTo(v,time,landed) {
    function arrive() {
      v.onseeked=null;
      if (!landed(v)) return;
      const next=wanted.get(v);
      if (next!==undefined && !v.seeking && Math.abs(v.currentTime-next)>.0002) {v.onseeked=arrive;v.currentTime=next;}
    }
    wanted.set(v,time);
    if (v.seeking) {v.onseeked=arrive;return "queued";}
    if (Math.abs(v.currentTime-time)>.0002) {v.onseeked=arrive;v.currentTime=time;return "seeking";}
    v.onseeked=null;
    return "ready";
  }
  // Saves a little after the last change, and at least every maxWait while changes keep coming.
  // One save at a time; a failed save switches it off and reports once.
  function autosaver(save,{delay=1500,maxWait=10000,setTimer,clearTimer,now,failed}) {
    let timer=null,first=0,pending=false,running=null,off=false;
    function fire() {
      timer=null;first=0;
      if (running || off || !pending) return running||Promise.resolve();
      pending=false;
      running=Promise.resolve().then(save).catch(e=>{off=true;if (failed) failed(e);})
        .then(()=>{running=null;if (pending && !off && timer===null) fire();});
      return running;
    }
    return {
      touch() {
        if (off) return;
        const time=now();
        pending=true;
        if (!first) first=time;
        if (timer!==null) clearTimer(timer);
        timer=setTimer(fire,Math.max(0,Math.min(delay,first+maxWait-time)));
      },
      flush() {if (timer!==null) clearTimer(timer);return fire();},
      cancel() {if (timer!==null) clearTimer(timer);timer=null;first=0;pending=false;},
      get pending() {return pending;},
      get off() {return off;}
    };
  }
  /* The recovery copy: the timeline as it stood at the last change, and each source once.
     Its own database, so the explicit draft above and older copies of this script are
     untouched. It never leaves this device. */
  const RECOVERY_DAYS=14;
  function recoveryOffer(rec,now) {
    try {
      if (!rec || rec.v!==1 || !Number.isFinite(rec.at) || now-rec.at>RECOVERY_DAYS*864e5 || rec.at>now+864e5) return null;
      const ids=checkTimeline(rec.project);
      const files=(Array.isArray(rec.files)?rec.files:[]).filter(row=>ids.has(row[0]) && row[1] && row[1].size>0);
      if (files.length!==ids.size) return null;
      return {at:rec.at,project:rec.project,files};
    } catch {return null;}
  }
  function recoveryRecord(key,action,record) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("hq-cut-recovery",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("auto");
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,base=encodeURIComponent(key);
        const tx=db.transaction("auto",action==="get"?"readonly":"readwrite"),box=tx.objectStore("auto");
        const range=IDBKeyRange.bound(base+"|",base+"|￿");
        let state,files,names;
        if (action==="get") {state=box.get(base);files=box.getAll(range);names=box.getAllKeys(range);}
        else if (action==="clear") {box.delete(base);box.delete(range);}
        else {
          for (const [id,file] of record.files) box.put(file,base+"|"+id);
          box.put(record.state,base);
        }
        tx.oncomplete=()=>{
          db.close();
          resolve(state && state.result?{...state.result,files:names.result.map((name,i)=>[Number(String(name).slice(base.length+1)),files.result[i]])}:undefined);
        };
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  function open(config) {
    if (active) return;
    const dialog=document.createElement("dialog");
    dialog.className="cut";dialog.setAttribute("aria-label","Manual editor");
    dialog.innerHTML=`
      <header>${button("close","Close editor")}<span class="cut-brand">${icon("clip")}<b>Editor</b></span>
        <input aria-label="Project title" id="cut-title" maxlength="80" placeholder="Untitled edit">
        ${button("undo","Undo")}${button("redo","Redo")}${button("save","Save draft","<span>Save draft</span>")}
        ${button("export","Review export","Review",'class="cut-primary"')}</header>
      <main>
        <aside class="cut-bin">
          <div class="cut-heading"><b>Media</b>${button("hideBin","Close media bin",icon("close"))}${button("add","Import media","Import")}</div>
          <div class="cut-assets"></div>
          <div class="cut-portable">
            <div class="cut-heading"><b>Project file</b><small></small></div>
            <p>Keep a copy on an external drive. Includes full sources used in this cut.</p>
            <div class="cut-two">${button("unpack","Open project file","Open file")}${button("pack","Download project file","Download")}</div>
            <small role="status" hidden></small>
            <input type="file" id="cut-project" hidden accept=".hqcut">
          </div>
          <div class="cut-compat"><button type="button" data-do="convert">Convert a video</button><small>For unsupported formats or missing audio. Downloads a 31 MB converter. Your video stays here.</small><input type="file" id="cut-convert" hidden></div>
          <div class="cut-drafts"></div>
          <input type="file" id="cut-layer" hidden accept="image/jpeg,image/png,image/webp">
          <input type="file" id="cut-files" hidden multiple>
          <input type="file" id="cut-audio" hidden accept="audio/*,.wav,.mp3,.m4a">
        </aside>
        <section class="cut-preview">
          <div class="cut-monitor">${pick("Canvas","ratio",Object.keys(formats),"9:16")}${button("proof","Shot check","Shot check")}${button("frame","Toggle safe guides","Guides",'aria-pressed="false"')}${button("focus","Expand preview","",'aria-pressed="false"')}</div>
          <div class="cut-stage"><div class="cut-screen" title="Drag to reframe. In Text, drag to move a caption."><canvas width="360" height="640"></canvas><i hidden></i></div>
            <div class="cut-drop">${icon("film")}<h2>Start with a clip</h2><p>Drop video, photos or music here</p>${button("add","Choose files","Choose files",'class="cut-primary"')}<small>Files stay on this device until you confirm.</small><div class="cut-offer" hidden></div></div>
          </div>
          <div class="cut-transport">${button("start","Jump to start")}${button("prevFrame","Previous frame")}${button("play","Play")}${button("nextFrame","Next frame")}<span class="cut-clock"></span></div>
        </section>
        <aside class="cut-inspect">
          <div class="cut-tabs">${["clip","animate","layer","type","music"].map((k,i)=>button(k,["Clip","Motion","Layer","Text","Audio"][i],["Clip","Motion","Layer","Text","Audio"][i])).join("")}</div>
          <div class="cut-params"></div>
        </aside>
      </main>
      <section class="cut-timeline" aria-label="Timeline">
        <div class="cut-actions">${button("add","Add clips","<span>Add clips</span>")}${button("split","Split","Split")}
          ${button("duplicate","Duplicate clip")}${button("delete","Remove clip")}
          ${button("back","Move earlier")}${button("forward","Move later")}
          <label>Zoom <input type="range" min="1" max="16" value="1" step=".25" aria-label="Timeline zoom"></label>
          ${button("zoom","Cycle timeline zoom","1×")}${button("library","Media bin",icon("open")+"<span>Media</span>")}</div>
        <div class="cut-loading" hidden>
          <div class="cut-order" aria-hidden="true"></div>
          <div><b role="status"></b><progress aria-label="Files added"></progress></div>
          <button type="button" data-do="stopConvert">Cancel</button>
        </div>
        <div class="cut-lane"><div class="cut-scroll"><div class="cut-tracks"></div></div></div>
        <div class="cut-foot"><span role="status"></span><small>Space · Play &nbsp; S · Split &nbsp; ⌘Z · Undo</small></div>
      </section>
      <section class="cut-review" hidden></section>`;
    document.body.append(dialog);
    const $=s=>dialog.querySelector(s), all=s=>Array.from(dialog.querySelectorAll(s));
    const action=k=>$('[data-do="'+k+'"]');
    const stage=$(".cut-screen"), canvas=$("canvas"), ctx=canvas.getContext("2d",{alpha:false});
    const media=new Map(), history=[], future=[];
    const key=config.user && (config.sample?"sample:":"hq:")+config.user;
    let project={clips:[],ratio:"9:16",title:"",music:null,gain:60,offset:0,delay:0};
    let stride=2;
    let selected=0, t=0, tab="clip", zoom=1, dirty=false, busy="", disposed=false, version=0, saved=false;
    let context, sounds=[], raf, playing=false, previous, previewURL, result, controller, resolution=1080;
    let restoreAfter=0, trim, pin, observer, drag, focusEdit, nextId=0, review=false, confirmed=false;
    let lift=null, skipClick=false, lastPointer="mouse", primed=-1, offer=null, autoOff=!key, savedAt=0;
    const kept=new Set();
    const current=()=>project.clips[selected];
    const total=()=>duration(project);
    const status=msg=>{$(".cut-foot span").textContent=msg;};
    const fail=e=>status(e.message||"Unable to finish that action.");
    const own=()=>Array.from(usedSources(project));
    const notify=e=>{if (dirty || busy) {e.preventDefault();e.returnValue=true;}};
    function checkpoint(label="change") {
      if (!$(".cut-portable [role=status]").hidden) fileMessage("");
      history.push({project:structuredClone(project),selected,t,label});
      if (history.length>60) history.shift();
      future.length=0;dirty=true;confirmed=false;version++;
      saver.touch();
    }
    // Each step carries the name of the change it undoes, so Undo and Redo can say what happened.
    function travel(from,to) {
      if (!from.length) return;
      const step=from.pop();
      focusEdit=null;pause();to.push({project,selected,t,label:step.label});
      ({project,selected,t}=step);dirty=true;confirmed=false;version++;
      render();
      status((from===history?"Undid ":"Redid ")+(step.label||"change")+" · "+(from.length?from.length+" more":"nothing more")+(from===history?" to undo":" to redo"));
      saver.touch();
    }
    /* Recovery copy. Written a moment after each change; sources are stored once each.
       Removed when the work is saved as a draft, added to Ready, discarded, or the editor
       is closed on purpose. Never written while an older copy is waiting for an answer. */
    const hm=ms=>{const d=new Date(ms);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");};
    function keep() {
      if (autoOff || offer || !project.clips.length) return;
      const files=own().filter(id=>!kept.has(id)).map(id=>[id,media.get(id).file]);
      const state={v:1,at:Date.now(),project:structuredClone(project)};
      return recovery(key,"put",{state,files}).then(()=>{
        for (const [id] of files) kept.add(id);
        savedAt=state.at;
        if (!disposed) hint();
      });
    }
    const saver=autosaver(keep,{setTimer:(run,ms)=>setTimeout(run,ms),clearTimer:id=>clearTimeout(id),now:()=>Date.now(),
      failed:()=>{autoOff=true;kept.clear();if (!disposed && !busy && !review) status("Recovery paused. Download your project to keep this edit.");}});
    function forget() {
      saver.cancel();kept.clear();savedAt=0;offer=null;
      if (key) recovery(key,"clear").catch(()=>{});
      if (!disposed) {hint();showOffer();}
    }
    function hint() {
      $(".cut-foot small").innerHTML="Space · Play &nbsp; S · Split &nbsp; ⌘Z · Undo"+(savedAt?" &nbsp; Recovery copy "+hm(savedAt):"");
    }
    function showOffer() {
      const html=offer?'<p>Unsaved edit from '+hm(offer.at)+' · '+offer.project.clips.length+(offer.project.clips.length===1?" clip":" clips")+'</p><div class="cut-two">'+
        button("recover","Recover the unsaved edit","Recover",'class="cut-primary"')+button("forget","Discard the unsaved edit","Discard")+'</div>':"";
      for (const box of all(".cut-offer")) {box.innerHTML=html;box.hidden=!offer;}
    }
    function revoke(m) {
      if (!m) return;
      if (m.el?.pause) {m.el.pause();m.el.removeAttribute("src");m.el.load();}
      if (m.reader) {m.reader.removeAttribute("src");m.reader.load();}
      URL.revokeObjectURL(m.url);
    }
    function freeResult() {
      $(".cut-compare")?.remove();
      $(".cut-review video")?.pause();
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL=result=null;
    }
    function close(force=false) {
      if (!force && (busy || (dirty && !confirm("Close without saving the latest changes to this device?")))) return;
      // Closed on purpose: the copy has done its job. Closed from outside: keep the newest state.
      if (!force) {if (!offer) forget();}
      else if (dirty && saver.pending) {try {keep()?.catch(()=>{});} catch {}}
      saver.cancel();dropLift();cancelAnimationFrame(trim?.raf);
      disposed=true;observer?.disconnect();pause();controller?.abort();clearPin();freeResult();media.forEach(revoke);media.clear();
      context?.close().catch(()=>{});window.removeEventListener("beforeunload",notify);window.removeEventListener("pagehide",leaving);
      document.removeEventListener("visibilitychange",visibility);document.removeEventListener("hq:me",identity);
      dialog.close();dialog.remove();active=null;
    }
    function identity(e) { if (!config.sample && e.detail?.name!==config.user) {forget();autoOff=true;close(true);} }
    document.addEventListener("hq:me",identity);
    function visibility() { if (document.hidden) {pause();saver.flush();} }
    function leaving() { saver.flush(); }
    const audioCtx=()=>context||(context=new AudioContext({sampleRate:48000}));
    // Bound background work to one audio buffer and one thumbnail reader.
    // The preview element belongs exclusively to playback, scrubbing and export.
    let audioQueue=Promise.resolve(),previews=Promise.resolve();
    const live=m=>!disposed && media.get(m.id)===m;
    const pendingAudio=()=>project.clips.some(c=>media.get(c.id)?.pending);
    async function decodeTrack(m) {
      if (!live(m)) return;
      try {
        const bytes=await m.file.arrayBuffer();
        if (!live(m)) return;
        m.pcm=await audioCtx().decodeAudioData(bytes);
      } catch {m.silent=true;}
      m.pending=false;
      if (!live(m)) return;
      enable();
      if (current()?.id===m.id) {
        const slot=$(".cut-pending");
        if (slot) slot.outerHTML=clipVolume(m,current(),tab==="music"?"Clip volume":"Volume");
        if (m.silent && !busy && !review) status("No audio detected. Try Media → Convert a video.");
      }
    }
    const yieldToEditor=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function sampleFrames(m) {
      await yieldToEditor(70);
      if (!live(m)) return;
      const v=document.createElement("video");
      m.reader=v;
      try {
        v.muted=true;v.playsInline=true;v.preload="auto";
        const ready=wait(v,"loadeddata");v.src=m.url;await ready;
        const count=m.frames.length;
        for (let i=0;i<count && live(m);i++) {
          while (live(m) && (playing || busy || review || document.hidden)) await yieldToEditor(250);
          if (!live(m)) return;
          await seek(v,m.duration*(i+.35)/count);
          if (!live(m)) return;
          m.frames[i]=m.snapshot(v);
          for (const img of all('[data-frame="'+m.id+'-'+i+'"]')) img.src=m.frames[i];
          await yieldToEditor(12);
        }
      } catch { /* Missing thumbnails must never trigger conversion. */ }
      finally {v.removeAttribute("src");v.load();delete m.reader;delete m.snapshot;}
    }
    async function read(file,id,signal) {
      const url=URL.createObjectURL(file), image=/^image\//.test(file.type), audio=/^audio\//.test(file.type)||/\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name);
      const m={file,id,url,image,audio};
      try {
        if (!audio) {
          if (image && !/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error("Choose a JPG, WebP or PNG image.");
          const el=m.el=document.createElement(image?"img":"video");
          el.muted=true;el.playsInline=true;el.preload="auto";
          // A large phone recording can take longer than 12s to show its first frame.
          const ready=wait(el,image?"load":"loadeddata",Math.min(45000,12000+file.size/26000),signal);
          el.src=url;await ready;
          m.duration=image?30:el.duration;
          if (!Number.isFinite(m.duration) || m.duration<MIN || !(el.videoWidth||el.naturalWidth)) throw Error("This clip needs a readable picture and duration.");
          if (!image && m.duration>600) throw Error("Use source clips or songs up to 10 minutes long.");
          const thumb=document.createElement("canvas");
          const tw=el.videoWidth||el.naturalWidth,th=el.videoHeight||el.naturalHeight;
          thumb.width=clamp(Math.round(112*tw/th),64,190);thumb.height=112;
          const sc=Math.max(thumb.width/tw,thumb.height/th);
          m.snapshot=source=>{
            thumb.getContext("2d").drawImage(source,(thumb.width-tw*sc)/2,(thumb.height-th*sc)/2,tw*sc,th*sc);
            return thumb.toDataURL("image/jpeg",.76);
          };
          m.thumb=m.snapshot(el);m.aspect=thumb.width/thumb.height;
          m.frames=Array(image?1:clamp(Math.ceil(m.duration*2),3,18)).fill(m.thumb);
          if (image) delete m.snapshot;
        }
        if (!image) {
          if (audio) {
            const probe=document.createElement("audio"), ready=wait(probe,"loadedmetadata",12000,signal);probe.src=url;await ready;
            m.duration=probe.duration;probe.removeAttribute("src");probe.load();
          }
          if (!Number.isFinite(m.duration)||m.duration>600) throw Error("Use source clips or songs up to 10 minutes long.");
          if (m.duration+Array.from(media.values()).filter(x=>busy!=="draft" || x.id>restoreAfter).reduce((a,x)=>a+(x.pending?x.duration:x.pcm?.duration||0),0)>900) throw Error("This session has 15 minutes of source audio. Save and reopen a shorter selection.");
          if (audio) {
            try {m.pcm=await audioCtx().decodeAudioData(await file.arrayBuffer());}
            catch {throw Error("Audio couldn’t be decoded. Try WAV or MP3.");}
          } else m.pending=true;
        }
        if (disposed || signal?.aborted) throw Error("Closed");
        media.set(id,m);
        if (m.pending) {
          audioQueue=audioQueue.then(()=>decodeTrack(m)).catch(()=>{});
          previews=previews.then(()=>sampleFrames(m)).catch(()=>{});
        }
        return m;
      } catch (e) {revoke(m);throw e;}
    }
    function append(m) {
      if (!m.audio && project.clips.length>=80) throw Error("A project holds up to 80 cuts.");
      checkpoint(m.audio?"music":"added clip");
      if (m.audio) {project.music=m.id;project.marks=[];project.delay=project.offset=0;tab="music";return;}
      t=total();selected=project.clips.length;
      const out=m.image?3:Math.min(m.duration,MAX);
      project.clips.push({id:m.id,in:0,out,speed:1,gain:100,look:"Natural",fit:"Fill",zoom:100,x:0,y:0,
        text:"",font:"Arial",color:"#ffffff",size:6,yText:68,from:0,until:out,fade:"Cut"});
      tab="clip";
    }
    async function importFiles(files,layer=false,force=false) {
      if (layer && (!current() || !/^image\/(jpeg|png|webp)$/.test(files[0]?.type))) return status("Choose a PNG, JPG or WebP layer.");
      if (!files.length || busy || review) return;
      if (files.some(f=>/\.hqcut$/i.test(f.name))) {
        if (files.length!==1) return status("Open one .hqcut project at a time.");
        return drafts("get",files[0]).catch(fileError);
      }
      pause();busy="import";action("export").disabled=true;
      const first=project.clips.length, loading=$(".cut-loading"),meter=$(".cut-loading progress");
      const order=$(".cut-order"),commands=$(".cut-actions");
      let note="",added=0;
      controller=new AbortController();
      const {signal}=controller;
      dialog.classList.remove("with-bin");
      for (const el of all("main,.cut-actions,.cut-scroll")) el.inert=true;
      order.replaceChildren();
      meter.max=files.length;meter.value=0;
      function showProgress() {
        loading.hidden=false;commands.hidden=true;
      }
      // Avoid flashing a loading panel for a single immediately readable file.
      const delay=setTimeout(showProgress,180);
      if (files.length>1) showProgress();
      try {
        for (const file of files) {
          if (disposed || signal.aborted) break;
          if (!layer && project.clips.length>=80 && !/^audio\//.test(file.type)) throw Error("A project holds up to 80 cuts.");
          const fits=size=>Array.from(media.values()).reduce((a,item)=>a+item.file.size,size)<=MAX_SIZE;
          if (!fits(file.size)) throw Error("Use up to 320 MB of sources per session.");
          const tile=document.createElement("span");
          tile.textContent=added+1;order.append(tile);
          if (order.children.length>3) order.firstChild.remove();
          $(".cut-loading b").textContent=(added+1)+" of "+files.length+" · "+file.name;
          status("Opening on this device…");
          let m;
          if (!force) {
            try {m=await read(file,++nextId,signal);}
            catch(e) {
              if (disposed || signal.aborted || layer || /^(audio|image)\//.test(file.type) || /10 minutes|source audio/.test(e.message)) throw e;
            }
          }
          if (!m) {
            showProgress();
            for (const allowCopy of [true,false]) {
              const copy=await compatibleCopy(file,status,signal,allowCopy);
              if (disposed || signal.aborted) break;
              if (!fits(copy.size)) throw Error("Converted file exceeds the 320 MB session limit.");
              try {m=await read(copy,++nextId,signal);}
              catch(e) {
                if (!copiedVideo.has(copy) || disposed || signal.aborted || /10 minutes|source audio/.test(e.message)) throw e;
                continue;
              }
              note=copiedVideo.has(copy)?"MP4 ready · original video quality preserved.":"Editing a local MP4 copy. Original unchanged.";
              break;
            }
          }
          if (disposed || signal.aborted) break;
          if (layer) {
            checkpoint("layer");
            current().overlay={id:m.id,width:55,left:50,top:50,opacity:100,blend:"Normal"};
          } else append(m);
          meter.value=++added;
          if (m.thumb) tile.style.backgroundImage='url("'+m.thumb+'")';
          if (added<files.length && !m.audio) {
            selected=first;t=start(project,first);
            if (project.clips.length===first+1) render();else tracks();
          }
          if (!m.image && !m.audio && m.duration>MAX) note="Only the first 3 minutes were added. Adjust In and Out to choose another section.";
          if (m.silent) note="No audio detected. Try Media → Convert a video.";
        }
      } catch(e) {note=e.message;}
      finally {
        clearTimeout(delay);busy="";controller=null;
        if (!disposed) {
          loading.hidden=true;commands.hidden=false;order.replaceChildren();
          for (const el of all("main,.cut-actions,.cut-scroll")) el.inert=false;
          if (project.clips.length>first) {
            selected=first;t=start(project,first);
            if (mobile.matches && first===0 && tab==="clip" && !dialog.classList.contains("cut-focus")) act("focus").catch(fail);
          }
          render();followCursor();
          if (signal.aborted) note="Import cancelled. "+added+" of "+files.length+" added.";
          if (note && total()<=MAX) status(note);
        }
      }
    }
    function fileMessage(text) {
      const label=$(".cut-portable [role=status]");
      label.textContent=text;label.hidden=!text;
      status(text);
    }
    function fileError(err) {fileMessage(err.message || "Unable to open this project.");}
    async function downloadProject() {
      if (!current()) return;
      pause();busy="pack";$("#cut-title").readOnly=true;
      fileMessage("Collecting used media…");
      try {
        const archive=await packProject(project,new Map(own().map(id=>[id,media.get(id).file])));
        if (disposed) return;
        const link=document.createElement("a");
        link.href=URL.createObjectURL(archive);
        link.download=(project.title.trim().replace(/[/\\:*?"<>|\u0000-\u001f]/g,"-")||"My edit")+".hqcut";
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        fileMessage("Check the .hqcut download before closing. Your local draft is unchanged.");
      } catch(e) {fileError(e);}
      finally {busy="";$("#cut-title").readOnly=false;}
    }
    async function drafts(operation,file,auto) {
      if (!key && !file) throw Error("Sign in to save or open a draft.");
      if (operation==="put" && saved && !confirm("Replace the saved draft on this device?")) return;
      if (operation==="get" && dirty && !confirm(file?"Replace unsaved changes with the project file?":auto?"Replace this timeline with the recovered edit?":"Replace this timeline with the saved draft?")) return;
      if (operation==="delete" && !confirm("Remove the saved draft and its local media copies?")) return;
      pause();busy="draft";$("#cut-title").readOnly=true;fileMessage(file?"Checking project file…":"");if (!file) status("Checking local draft…");
      try {
        if (operation==="put") {
          await draft(key,"put",{project,files:own().map(id=>[id,media.get(id).file])});
          saved=true;dirty=false;forget();
        } else if (operation==="delete") {await draft(key,"delete");saved=false;}
        else {
          const rec=auto||(file?await unpackProject(file):await draft(key,"get"));
          if (!rec) throw Error("No saved draft on this device.");
          const map=new Map();restoreAfter=nextId;
          try {
            for (const [old,source] of rec.files) {
              if (disposed) return;
              if (file) fileMessage("Opening source "+(map.size+1)+" of "+rec.files.length+"…");
              const local=file?source:await unpackLocal((auto?"auto:":"draft:")+key,source);
              if (disposed) return;
              const m=await read(local,++nextId);
              map.set(old,m.id);
            }
            if (file || auto) {
              for (const c of rec.project.clips) {
                const m=media.get(map.get(c.id));
                if (c.overlay) expectProject(media.get(map.get(c.overlay.id))?.image);
                expectProject(!m.audio && c.out<=m.duration+.002);
              }
              if (rec.project.music) expectProject(media.get(map.get(rec.project.music)).audio);
            }
          } catch(e) { for (const id of map.values()) {revoke(media.get(id));media.delete(id);} throw e; }
          for (const [id,m] of media) if (![...map.values()].includes(id)) {revoke(m);media.delete(id);}
          clearPin();focusEdit=null;project=rec.project;
          zoom=1;$(".cut-actions input").value=1;action("zoom").textContent="1×";
          $(".cut-scroll").scrollLeft=0;$(".cut-assets").scrollTop=0;
          for (const c of project.clips) {
            c.id=map.get(c.id);
            if (c.overlay) c.overlay={...c.overlay,id:map.get(c.overlay.id)};
          }
          project.music=map.get(project.music)||null;history.length=future.length=t=selected=0;
          tab="clip";dirty=!!auto;confirmed=false;dialog.classList.remove("with-bin");
          fileMessage("");
          // Sources have new ids in this session: store them again with the next change.
          if (auto) {offer=null;kept.clear();showOffer();saver.touch();}
        }
        render();status(auto?"Recovered · "+project.clips.length+" clips. Save draft to keep a copy.":file?"Project opened · "+project.clips.length+" clips. Local draft unchanged.":operation==="put"?"Saved on this device, including media.":operation==="delete"?"Local draft removed.":"Draft restored.");
      } finally {busy="";$("#cut-title").readOnly=false;}
    }
    function pause() {
      playing=false;previous=null;primed=-1;cancelAnimationFrame(raf);
      for (const s of sounds) {try {s.stop();}catch {}}
      sounds=[];
      for (const m of media.values()) m.el?.pause?.();
      action("play").innerHTML=icon("play");action("play").setAttribute("aria-label","Play");
    }
    const mobile=window.matchMedia("(max-width:700px) and (min-height:571px)");
    let scrolling=false;
    function clock() {
      const frame=total()?Math.min(framesFor(total())-1,Math.round(t*30)):0;
      const label=fmt(t)+" / "+fmt(total())+'<small>Frame '+(total()?frame+1:0)+' of '+(total()?framesFor(total()):0)+'</small>';
      const counter=$(".cut-clock");
      if (counter.innerHTML!==label) counter.innerHTML=label;
      const needle=$(".cut-needle");
      if (needle) {
        needle.style.left=(100*t/(total()||1))+"%";
        const s=$(".cut-scroll"),x=needle.offsetLeft;
        if (mobile.matches) {
          const left=s.clientWidth*zoom*t/(total()||1);
          if (!scrolling && !lift && Math.abs(s.scrollLeft-left)>.6) s.scrollLeft=left;
        } else if (playing && (x<s.scrollLeft || x>s.scrollLeft+s.clientWidth-4)) s.scrollLeft=Math.max(0,x-40);
      }
    }
    function paint() {
      clock();
      const pos=at(project,t);
      if (!pos) return;
      const m=media.get(pos.c.id),v=m.el,source=pictureTime(pos,m.duration);
      if (previous && previous!==v) previous.pause?.();
      let waiting=false;
      if (!m.image) {
        if (playing) {
          if (previous!==v || Math.abs(v.currentTime-source)>.095) v.currentTime=Math.max(0,source);
          v.playbackRate=pos.c.speed;
          if (v.paused && source<v.duration-.01) v.play().catch(()=>{});
        } else waiting=scrubTo(v,Math.max(0,source),landed)!=="ready";
      }
      previous=v;
      if (!waiting && (m.image || v.readyState>=2)) draw(ctx,pos,m,media);
    }
    // A frame arrived while scrubbing: show it at once, then follow the finger to the newest position.
    function landed(v) {
      if (playing || busy || review || disposed || previous!==v) return false;
      const pos=at(project,t),m=pos && media.get(pos.c.id);
      if (!m || m.el!==v) return false;
      draw(ctx,pos,m,media);
      return true;
    }
    async function play() {
      if (playing) {pause();select(at(project,t).i,t);return;}
      if (!total()) return;
      if (t>=total()-.02) t=0;
      const ac=audioCtx();await ac.resume();
      if (disposed||review||busy||playing) return;
      playing=true;const when=ac.currentTime;
      sounds=score(ac,project,media,t,total(),when);
      action("play").innerHTML=icon("pause");action("play").setAttribute("aria-label","Pause");
      const initial=t;
      function frame() {
        t=Math.min(total(),initial+ac.currentTime-when);paint();
        // Half a second before a cut, park the next source on its first frame so the cut does not stall.
        const now=at(project,t),next=now && project.clips[now.i+1];
        if (next && primed!==now.i && length(now.c)-now.local<.6) {
          primed=now.i;
          const a=media.get(now.c.id),b=media.get(next.id);
          if (!b.image && b.el!==a.el && b.el.paused && !b.el.seeking) b.el.currentTime=Math.max(0,Math.min(next.in,b.duration-.002));
        }
        if (t>=total()) {pause();select(project.clips.length-1,Math.max(0,total()-1/30));return;}
        raf=requestAnimationFrame(frame);
      }
      frame();
    }
    function bin() {
      $(".cut-assets").innerHTML=Array.from(media.values()).map(m=>`<button type="button" data-media="${m.id}" title="Add ${esc(m.file.name)}">
        ${m.audio?icon("music"):`<img src="${m.thumb}" alt="">`}<span>${esc(m.file.name)}<small>${m.image?"Photo":fmt(m.duration)}${m.silent?" · Silent":""}</small></span>${icon("add")}</button>`).join("") ||
        '<p>Import short clips, photos and a song. Each clip joins the timeline in order.</p>';
      $(".cut-drafts").innerHTML='<div class="cut-offer" hidden></div>'+(saved?button("open","Open draft","Open draft")+button("erase","Delete draft","Delete draft"):'<small>Save one draft here with local copies of its media.</small>');
      showOffer();
    }
    function beatControls(song) {
      if (!song?.pcm) return "";
      const list=beats(project),plan=rhythmCut(project,stride);
      return '<div class="cut-beats"><div class="cut-heading"><b>Beat markers</b><small>'+list.length+' in edit</small></div>'+
        '<div class="cut-two">'+button("detect","Find beats","Find beats")+button("marker","Mark beat","Mark · M")+"</div>"+
        (project.marks?.length?
          '<div class="cut-mark-nav">'+button("prevMark","Previous beat",icon("back"))+button("clearMarks","Clear markers","Clear markers")+button("nextMark","Next beat",icon("forward"))+'</div>'+
          pick("Cut every","stride",[[1,"1 marker"],[2,"2 markers"],[4,"4 markers"]],stride)+
          (plan.changed?'<p>'+plan.changed+' of '+project.clips.length+' clips shorten to fit · '+fmt(duration(plan.copy))+' total. In points stay fixed.</p>':
            '<p>Choose fewer beats or longer clips to trim.</p>')+
          button("sync","Trim to beats","Trim to beats",'class="cut-primary"'+(plan.changed?'':' disabled')):'<p>Find strong hits or press M while playing. Mark again at the same spot to remove it.</p>')+
        '</div>';
    }
    function drawBeats() {
      const layer=$(".cut-pulses");
      if (!layer) return;
      layer.innerHTML=beats(project).map(sec=>'<i style="left:'+(100*sec/(total()||1))+'%"></i>').join("");
    }
    function markBeat() {
      const song=media.get(project.music), time=round(t-project.delay+project.offset);
      if (!song || t<project.delay || time>=song.duration) return status("Move the playhead onto the music.");
      const list=project.marks||[],idx=list.findIndex(v=>Math.abs(v-time)<.065);
      checkpoint("beat marker");
      project.marks=idx<0?list.concat(time).sort((a,b)=>a-b):list.filter((_,i)=>i!==idx);
      drawBeats();enable();
      if (tab==="music") inspector();
      status((idx<0?"Marked ":"Removed marker at ")+fmt(t));
    }
    function jumpBeat(dir) {
      const points=beats(project);
      const target=dir>0?points.find(n=>n>t+.018):points.reverse().find(n=>n<t-.018);
      if (target==null) return status(dir>0?"No later beat.":"No earlier beat.");
      pause();t=Math.min(total(),target);selected=at(project,t).i;
      tracks();inspector();enable();paint();
      followCursor(true);
    }
    function keyAt(c,time) {
      return (c.keys||[]).find(k=>Math.abs(k.time-time)<c.speed/60);
    }
    function setPoint(c,time,frame) {
      const match=keyAt(c,time);
      if (!match && c.keys?.length>=128) {status("Remove a point before adding another.");return false;}
      const point={time:match?.time??time,zoom:clamp(frame.zoom,100,250),x:clamp(frame.x,-100,100),y:clamp(frame.y,-100,100)};
      c.keys=(c.keys||[]).filter(k=>k!==match).concat(point).sort((a,b)=>a.time-b.time);
      return true;
    }
    function points(c) {return (c.keys||[]).filter(k=>k.time>=c.in && k.time<=c.out);}
    function editPoint(actionName) {
      pause();const {c,i,time,local}=at(project,t);
      selected=i;
      const match=keyAt(c,time), list=points(c);
      if (actionName==="prevPoint" || actionName==="nextPoint") {
        const to=actionName==="prevPoint"?list.reverse().find(k=>k.time<time-c.speed/60):list.find(k=>k.time>time+c.speed/60);
        if (!to) return status("No more points in this clip.");
        return select(i,start(project,i)+(to.time-c.in)/c.speed);
      }
      checkpoint("motion point");
      if (actionName==="resetPoints") delete c.keys;
      else if (match) c.keys=c.keys.filter(k=>k!==match);
      else setPoint(c,time,motionFrame(c,local));
      inspector();tracks();enable();paint();
    }
    function clipVolume(m,c,label) {
      if (m.pending) return '<p class="cut-pending">Preparing audio… You can trim now.</p>';
      return m.pcm?range(label,"volume",c.gain,0,100,1,"%"):label==="Volume"?"":"<p>No audio track</p>";
    }
    function inspector() {
      const c=current(),m=c&&media.get(c.id),song=media.get(project.music),el=$(".cut-params");
      all(".cut-tabs button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.do===tab));
      if (tab==="music") {
        el.innerHTML=`<h3>Soundtrack</h3>${button("sound","Choose music",icon("music")+(song?"Replace track":"Add music"))}`+
          (song?`<p>${esc(song.file.name)}</p>`+range("Music volume","gain",project.gain,0,100,1,"%")+range("Start in song","offset",project.offset,0,Math.max(0,song.duration-.05),.01,"s")+
            range("Start in edit","delay",project.delay,0,total()||MAX,.01,"s")+beatControls(song)+button("unscore","Remove music","Remove music"):"")+
          (c?`<h3>Clip ${selected+1}</h3>`+clipVolume(m,c,"Clip volume"):"");
        return;
      }
      if (!c) {el.innerHTML='<p>Choose a clip on the timeline to edit it.</p>';return;}
      const n=length(c);
      if (tab==="layer") {
        const o=c.overlay;
        el.innerHTML='<div class="cut-two">'+button("addLayer","Choose a photo overlay",o?"Replace photo":"Add photo")+
          (o?button("clearLayer","Remove overlay","Remove"):"")+'</div>'+
          (o?pick("Blend","blend",["Normal","Screen","Multiply","Overlay"],o.blend)+
            range("Opacity","opacity",o.opacity,0,100,1,"%")+range("Width","width",o.width,5,200,1,"%")+
            range("Across","left",o.left,0,100,1,"%")+range("Down","top",o.top,0,100,1,"%")+
            '<p>Drag on the picture to position this layer on clip '+(selected+1)+'.</p>':
            '<p>Add a transparent logo, a photo or a light leak to clip '+(selected+1)+'. Try Screen for bright textures on black.</p>');
        return;
      }
      if (tab==="animate") {
        const local=clamp(t-start(project,selected),0,n),time=c.in+local*c.speed,frame=motionFrame(c,local);
        const here=keyAt(c,time), count=points(c).length;
        el.innerHTML='<div class="cut-keys">'+button("prevPoint","Previous keyframe","‹")+
          button("point",here?"Remove keyframe":"Add keyframe",here?"◆ Remove point":"◇ Add point")+
          button("nextPoint","Next keyframe","›")+'<small>Clip '+(selected+1)+' · '+count+' pts</small></div>'+
          range("Scale","zoom",Math.round(frame.zoom),100,250,1,"%")+pick("Curve","curve",["Smooth","Linear","Ease out"],c.curve||"Smooth")+
          range("Horizontal","x",Math.round(frame.x),-100,100)+range("Vertical","y",Math.round(frame.y),-100,100)+
          '<p>Set a point, move along the ruler, then pinch or drag the picture to set the next point.</p>'+
          (c.keys?.length?button("resetPoints","Clear custom motion","Clear points"):"");
        return;
      }
      if (tab==="type") {
        el.innerHTML=`<label>Text on clip ${selected+1}<textarea data-key="text" maxlength="150" rows="3" placeholder="Write a line…">${esc(c.text)}</textarea></label>
          <div class="cut-two">${pick("Typeface","font",["Arial","Georgia","Impact","Verdana"],c.font)}<label>Colour<input type="color" data-key="color" value="${c.color}"></label></div>`+
          pick("Animate text","entrance",["None","Rise","Fade","Pop"],c.entrance||"None")+
          range("Size","size",c.size,3,11,.25,"%")+range("Position","yText",c.yText,5,95,1,"%")+
          range("Show at","from",c.from,0,n,.01,"s")+range("Hide at","until",c.until,0,n,.01,"s")+
          '<p>Drag on the picture to move your text. Times start from this clip.</p>';
        return;
      }
      el.innerHTML=`<div class="cut-heading"><b>Clip ${selected+1}</b><small>${round(n)}s</small></div>`+
        (m.image?range("Duration","duration",n,MIN,(m.duration-c.in)/c.speed,.01,"s"):
          range("In","in",c.in,0,m.duration,.01,"s")+range("Out","out",c.out,0,m.duration,.01,"s"))+
        `<div class="cut-two">${pick("Frame","fit",["Fill","Fit"],c.fit)}${pick("Speed","speed",[.5,.75,1,1.25,1.5,2,3].map(x=>[x,x+"×"]),c.speed)}</div>
          <div class="cut-two">${pick("In effect","fade",["Cut","Fade","Flash"],c.fade)}${pick("Out effect","exit",["Cut","Fade","Flash"],c.exit||"Cut")}</div>`+
        (c.fade!=="Cut" || (c.exit && c.exit!=="Cut")?range("Effect length","edgeSeconds",c.edgeSeconds??.26,.1,1,.01,"s"):"")+
        pick("Look","look",Object.keys(looks),c.look)+
        (c.keys?.length?button("animate","Edit motion points","◆ Edit motion"):pick("Motion","motion",["Still","Push in","Pull out","Pan left","Pan right"],c.motion||"Still"))+
        (project.clips.some(x=>x.look!==c.look)?button("match","Apply look to every clip","Apply "+esc(c.look)+" to all clips"):"")+
        (c.keys?.length?"":range("Scale","zoom",c.zoom,100,250,1,"%")+(/^Pan /.test(c.motion)?"":range("Horizontal","x",c.x,-100,100))+range("Vertical","y",c.y,-100,100))+
        clipVolume(m,c,"Volume")+
        '<p>Drag the picture to reframe it. Increase Scale for more room.</p>';
    }
    function waveform(m) {
      const c=$(".cut-wave");if (!c || !m?.pcm) return;
      const w=c.width=Math.min(8192,Math.max(1200,c.parentElement.clientWidth)),h=c.height=64,draw=c.getContext("2d");
      const env=m.env||(m.env=envelope(m.pcm));
      const n=Math.min(total()-project.delay,m.duration-project.offset);
      draw.fillStyle="#c1b6fc";
      for (let i=0;i<w;i+=3) {
        const peak=peakIn(env,project.offset+n*i/w,project.offset+n*(i+3)/w);
        draw.fillRect(i,h/2-peak*h*.45,2,Math.max(1,peak*h*.9));
      }
    }
    function strip(c,width) {
      const m=media.get(c.id);
      const height=Math.max(42,$(".cut-tracks").clientHeight*.6-20);
      const n=clamp(Math.round(width/(height*m.aspect)),1,100);
      let html='<div class="cut-filmstrip" aria-hidden="true">';
      for (let i=0;i<n;i++) {
        const pos=(c.in+(c.out-c.in)*(i+.5)/n)/m.duration;
        const index=clamp(Math.floor(pos*m.frames.length),0,m.frames.length-1);
        html+='<img alt="" draggable="false" data-frame="'+m.id+'-'+index+'" src="'+m.frames[index]+'">';
      }
      return html+"</div>";
    }
    function clipTile(c,i,per,viewport) {
      const span=length(c)*per, width=viewport*span/100;
      const handles=i===selected && width>=44;
      const free=width-(handles?32:0);
      const n=round(length(c)), label="Clip "+(i+1)+", "+n+(n===1?" second":" seconds");
      const info=free>=82?" · "+n+"s"+(c.speed!==1 && free>=128?" · "+c.speed+"×":""):"";
      return '<button type="button" draggable="true" aria-label="'+label+'" title="'+label+'" data-index="'+i+
        '" aria-pressed="'+(i===selected)+'" style="left:'+(start(project,i)*per)+'%;width:'+span+'%">'+strip(c,width)+
        (c.overlay?'<em class="cut-layer-line"></em>':"")+
        points(c).map(k=>'<em class="cut-point" style="left:'+100*(k.time-c.in)/(c.out-c.in)+'%"></em>').join("")+
        (handles?'<i data-trim="in" title="Trim start"></i><i data-trim="out" title="Trim end"></i>':"")+
        (free>=23?'<span>'+(i+1)+info+'</span>':"")+(c.text&&free>=23?'<b>T</b>':"")+"</button>";
    }
    function tracks() {
      const n=total(),song=media.get(project.music),el=$(".cut-tracks");
      const per=100/(n||1);
      const step=[.1,.25,.5,1,2,5,10,15,30,60,120].find(x=>x>=n/(Math.max(3,$(".cut-scroll").clientWidth*zoom/92)))||180;
      el.style.width=zoom*100+"%";
      const viewport=$(".cut-scroll").clientWidth*zoom;
      el.innerHTML=`<div class="cut-ruler">${Array.from({length:Math.min(960,Math.ceil(n/step))},(_,i)=>`<small style="left:${i*step*per}%">${fmt(i*step)+(step===.25?(i%2?"5":"0"):"")}</small>`).join("")}</div>
        <div class="cut-strip">${project.clips.map((c,i)=>clipTile(c,i,per,viewport)).join("")||"<small>Clips appear here</small>"}</div>
        <div class="cut-audio">${song && n && n>project.delay?`<button type="button" data-do="music" style="left:${project.delay*per}%;width:${Math.min(n-project.delay,song.duration-project.offset)*per}%"><canvas class="cut-wave"></canvas><span>${esc(song.file.name)}</span></button>`:button("sound","Add soundtrack",icon("music")+"Add soundtrack")}</div>
        <div class="cut-captions">${project.clips.map((c,i)=>{
          const has=!!c.text.trim(), offset=start(project,i)+(has?c.from:0), span=has?c.until-c.from:length(c);
          return `<button type="button" data-caption="${i}" aria-label="${has?"Edit":"Add"} text on clip ${i+1}" class="${has?"written":""}" style="left:${offset*per}%;width:${span*per}%"><span>${has?esc(c.text):"+ Add text"}</span></button>`;
        }).join("")}</div>
        <div class="cut-pulses" aria-hidden="true"></div><div class="cut-needle"></div>`;
      waveform(song);drawBeats();clock();
    }
    function enable() {
      for (const k of ["prevFrame","nextFrame","play","proof","split","back","forward","duplicate","delete","export","start"]) action(k).disabled=!current();
      const preparing=pendingAudio();
      dialog.classList.toggle("cut-decoding",preparing);
      action("play").disabled=!current()||preparing;
      action("proof").disabled=!current()||preparing;
      action("play").title=preparing?"Preparing audio…":playing?"Pause":"Play";
      action("back").disabled=!selected;
      action("forward").disabled=selected>=project.clips.length-1;
      action("undo").disabled=!history.length;action("redo").disabled=!future.length;
      action("save").disabled=!key||!current();
      action("pack").disabled=!current();
      const bytes=own().reduce((sum,id)=>sum+media.get(id).file.size,0);
      $(".cut-portable .cut-heading small").textContent=bytes?Math.max(.1,Math.round(bytes/104857.6)/10)+" MB":".hqcut";
      action("export").disabled=preparing||busy==="import"||!current()||total()>MAX+1e-6;
      if (total()>MAX+1e-6) status("Trim "+(Math.ceil((total()-MAX)*100)/100)+"s to meet the 3-minute limit.");
      else if ($(".cut-foot span").textContent.endsWith("to meet the 3-minute limit.")) status("");
    }
    function render() {
      selected=clamp(selected,0,Math.max(0,project.clips.length-1));t=clamp(t,0,total());
      const [w,h]=dims(project.ratio,540);
      canvas.width=w;canvas.height=h;
      stage.style.aspectRatio=w+" / "+h;stage.style.setProperty("--ratio",w/h);
      stage.hidden=!current();$(".cut-drop").hidden=!!current();
      $("#cut-title").value=project.title;$("#cut-title").title=project.title;
      $('[data-key="ratio"]').value=project.ratio;
      status("");bin();inspector();tracks();enable();paint();
    }
    function mutateInput(el) {
      const k=el.dataset.key; if (!k || busy || review) return;
      pause();
      if (k==="stride") {stride=+el.value;return;}
      if (focusEdit!==el) {checkpoint(({in:"trim",out:"trim",duration:"trim",speed:"speed",text:"text",gain:"music volume",volume:"clip volume",ratio:"canvas",look:"look",fade:"effect",exit:"effect",delay:"music timing",offset:"music timing"})[k]||(tab==="type"?"text":tab==="layer"?"layer":tab==="animate"?"motion":"clip setting"));focusEdit=el;}
      const c=current(), old=c&&length(c),v=el.type==="range"||k==="speed"?Number(el.value):el.value;
      if (["gain","delay","offset","ratio"].includes(k)) project[k]=v;
      else if (c) {
        if (tab==="layer" && c.overlay && ["opacity","blend","width","left","top"].includes(k)) c.overlay={...c.overlay,[k]:v};
        else if (tab==="animate" && ["zoom","x","y"].includes(k)) {
          const local=clamp(t-start(project,selected),0,length(c));
          setPoint(c,c.in+local*c.speed,{...motionFrame(c,local),[k]:v});
          tracks();
        }
        else if (k==="in") c.in=Math.min(v,c.out-MIN*c.speed);
        else if (k==="duration") c.out=Math.min(media.get(c.id).duration,c.in+Math.max(MIN,v)*c.speed);
        else if (k==="out") c.out=Math.max(v,c.in+MIN*c.speed);
        else if (k==="speed") c.speed=(c.out-c.in)/v>=MIN?v:c.speed;
        else if (k==="motion") {c.motion=v;delete c.easeFrom;delete c.easeTo;}
        else if (k==="volume") c.gain=v;
        else if (k==="from") c.from=Math.min(v,c.until-.01);
        else if (k==="until") c.until=Math.max(v,c.from+.01);
        else c[k]=v;
        const n=length(c),a=start(project,selected);
        if (Math.abs(old-n)>.00001) {
          c.until=Math.abs(c.until-old)<.005?n:Math.min(c.until,n);
          c.from=clamp(c.from,0,Math.max(0,c.until-.01));project.delay=Math.min(project.delay,total());
        }
        t=(k==="out"||k==="duration")?a+Math.max(0,n-.034):k==="in"?a:k==="from"?a+c.from:k==="until"?a+c.until-.01:clamp(t,a,a+n-.01);
        if (k==="exit") t=a+Math.max(0,n-1/30);
        if (k==="fade") t=a;
        if (k==="text" && (t<a+c.from || t>=a+c.until)) t=a+c.from;
        if (["in","out","from","until"].includes(k)) el.value=c[k];
      }
      if (el.type==="range") el.previousElementSibling.textContent=round(Number(el.value))+el.dataset.unit;
      if (k==="ratio") render();
      else {
        if (["in","out","duration","speed","text","from","until","offset","delay"].includes(k)) tracks();
        enable();paint();
      }
    }
    function select(i,when) {
      pause();selected=i;t=when??start(project,i);
      if (tab==="music") tab="clip";
      inspector();tracks();enable();paint();
      followCursor();
    }
    function move(i,j) {
      if (j<0||j>=project.clips.length||i===j) return;
      pause();checkpoint("clip order");reorder(project,i,j);
      select(j);
    }
    async function proof() {
      if (!current()) return;
      pause();busy="proof";controller=new AbortController();
      const signal=controller.signal;
      reviewPane(`<h2>Checking the cut</h2><p>Sampling frames from each clip…</p><progress value="0" max="1"></progress>${button("cancel","Stop checks","Cancel")}`);
      const screen=document.createElement("canvas");
      [screen.width,screen.height]=dims(project.ratio,180);
      const probe=screen.getContext("2d",{willReadFrequently:true});
      const thumbs=[],notes=[],used=findRepeats(project);
      try {
        for (let i=0;i<project.clips.length;i++) {
          const c=project.clips[i],m=media.get(c.id);
          const time=c.text?Math.max(c.from,Math.min(c.until-.01,c.from+.4)):Math.min(length(c)/2,.4);
          const pos=at(project,start(project,i)+time);
          if (!m.image) {m.el.onseeked=null;await seek(m.el,pictureTime(pos,m.duration));}
          if (signal.aborted) throw Error("Checks cancelled.");
          draw(probe,pos,m,media);
          const luma=brightness(probe);
          const warnings=[];
          if (luma<28) warnings.push("dark frame");
          if (c.text.trim()) {
            const box=caption(ctx,c,canvas.width,canvas.height);
            if (box.overflow) warnings.push("text taller than frame");
            else if (box.unsafe || box.wide) warnings.push("check text against guides");
          }
          if (m.silent) warnings.push("no source audio");
          if (used.some(x=>x[1]===i+1)) warnings.push("reused footage");
          if (warnings.length) notes.push(i);
          thumbs.push(`<button data-proof="${i}" type="button" class="${warnings.length?"cut-flag":""}"><img src="${screen.toDataURL("image/jpeg",.8)}" alt=""><b>${i+1} · ${fmt(start(project,i))}</b><small>${warnings.join(" · ") || "No flags"}</small></button>`);
          $("progress").value=(i+1)/project.clips.length;
          await new Promise(resolve=>setTimeout(resolve,1));
        }
        const repeats=used.slice(0,4).map(x=>`Clips ${x[0]} and ${x[1]} share ${x[2]}s.`).join(" ");
        reviewPane(`<div class="cut-heading"><h2>Shot check</h2>${button("edit","Back to edit","Back")}</div>
          <p>${notes.length} of ${thumbs.length} flagged · ${round(total()/thumbs.length)}s per shot. ${repeats}</p>
          <div class="cut-proofs">${thumbs.join("")}</div><small>One sample per clip. Select a frame to inspect it in the timeline.</small>`);
      } catch(e) {if (!disposed) {editAgain();fail(e);}}
      finally {busy="";controller=null;}
    }
    function clearPin() {
      if (pin) URL.revokeObjectURL(pin.url);
      pin=null;
    }
    function pinCut() {
      clearPin();
      pin={url:URL.createObjectURL(result),version};
      editAgain();status("First version held until you close. Make changes, then render again to compare.");
    }
    function compare() {
      const wrap=$(".cut-approval");
      if (!pin || !wrap) return;
      wrap.querySelector("video").pause();wrap.hidden=true;
      $(".cut-review .cut-heading").hidden=true;
      const first=crypto.getRandomValues(new Uint8Array(1))[0]%2;
      const vids=first?[previewURL,pin.url]:[pin.url,previewURL];
      const panel=document.createElement("section");panel.className="cut-compare";
      panel.innerHTML=`<div class="cut-heading"><h2>Blind comparison</h2>${button("finishAB","Back to review","Back")}</div>
        <p>Play each version and choose the stronger cut.</p><div class="cut-pair">${vids.map((url,i)=>`<div><video controls playsinline src="${url}"></video>${button("vote"+i,"Choose "+(i?"B":"A"),i?"Choose B":"Choose A")}</div>`).join("")}</div>
        <p role="status">Only the current edit can be added to Ready. Your vote stays here.</p>`;
      $(".cut-panel").append(panel);
      panel.querySelectorAll("video").forEach(v=>v.onplay=()=>{for(const other of panel.querySelectorAll("video")) if (other!==v) other.pause();});
      for (const i of [0,1]) action("vote"+i).onclick=()=>{
        action("vote0").disabled=action("vote1").disabled=true;
        const chosen=vids[i]===pin.url?"held version":"current edit";
        panel.querySelector("[role=status]").textContent=`You chose the ${chosen}. ${first?"A":"B"} is the current edit.`;
        if (chosen==="held version") {
          const link=document.createElement("a");link.href=pin.url;link.download="Held version.mp4";link.className="cut-download";link.textContent="Download held version";panel.append(link);
        }
      };
    }
    function finishAB() {
      $(".cut-compare").remove();$(".cut-approval").hidden=false;$(".cut-review .cut-heading").hidden=false;
    }
    function reviewPane(inner) {
      status("");review=true;$(".cut-review").hidden=false;
      for (const el of all(":scope > :not(.cut-review)")) el.inert=true;
      $(".cut-review").innerHTML=`<div class="cut-panel">${inner}</div>`;
      $(".cut-panel button")?.focus();
    }
    function editAgain() {
      freeResult();review=false;$(".cut-review").hidden=true;$(".cut-review").innerHTML="";
      for (const el of all(":scope > :not(.cut-review)")) el.inert=false;
      tracks();followCursor();paint();action("export").focus();
    }
    function prepare() {
      pause();const ref=reference(project);
      const warnings=[];
      if (project.clips.some(c=>media.get(c.id).silent)) warnings.push("Some source clips have no readable audio.");
      if (project.music && media.get(project.music).duration-project.offset+project.delay<total()-.05) warnings.push("Music ends before the last clip.");
      if (project.clips.some(c=>c.text && (c.yText>78 || c.yText<12))) warnings.push("Text is near the edge. Check Guides.");
      const overlaps=findRepeats(project);
      if (overlaps.length) warnings.push("Repeated footage in clips "+overlaps[0].slice(0,2).join(" and ")+".");
      if (project.clips.some(c=>c.text.trim() && caption(ctx,c,canvas.width,canvas.height).overflow)) {
        status("Text extends past the frame. Shorten it or reduce its size in Text.");return;
      }
      reviewPane(`<div class="cut-heading"><h2>Review export</h2>${button("edit","Back to edit","Back")}</div>
        <p>${esc(project.title||"Untitled edit")} · ${ref.ratio} · ${round(total())}s · ${ref.count} ${ref.count===1?"clip":"clips"}</p>
        ${pick("Resolution","res",[[1080,"1080p · Full HD"],[720,"720p · Smaller file"]],resolution)}
        <p>H.264 MP4 · 30 fps · Up to 3 minutes</p>
        ${warnings.map(w=>'<p class="cut-warn">'+w+'</p>').join("")}
        ${button("encode","Render MP4","Render MP4",'class="cut-primary"')}
        <p>Preview the finished file here before adding it to Ready. Rendering stays on this device.</p>`);
    }
    async function encode() {
      resolution=Number($('[data-key="res"]').value);
      busy="render";controller=new AbortController();
      const signal=controller.signal,n=framesFor(total());
      reviewPane(`<h2>Rendering on this device</h2><p role="status">Mixing audio…</p><progress value="0" max="1"></progress>${button("cancel","Cancel render","Cancel") }`);
      try {
        const out=document.createElement("canvas");
        [out.width,out.height]=dims(project.ratio,resolution);
        const ctx=out.getContext("2d",{alpha:false});
        const ac=new OfflineAudioContext(2,n*1600,48000);
        const hasSound=score(ac,project,media,0,total(),0).length;
        const pcm=hasSound?await ac.startRendering():null;
        if (pcm) {
          let peak=1;
          const channels=[pcm.getChannelData(0),pcm.getChannelData(1)];
          for (const data of channels) for (let i=0;i<data.length;i++) peak=Math.max(peak,Math.abs(data[i]));
          if (peak>1) for (const data of channels) for (let i=0;i<data.length;i++) data[i]/=peak;
        }
        const blob=await root.HQMP4.encode(out,n,pcm,async when=>{
          const pos=at(project,when),m=media.get(pos.c.id);
          if (!m.image) {m.el.onseeked=null;await seek(m.el,pictureTime(pos,m.duration));}
          draw(ctx,pos,m,media);
        },pc=>{$("progress").value=pc;$(".cut-panel p").textContent=`Rendering ${Math.floor(pc*100)}% · ${out.width} × ${out.height}`;},signal);
        if (signal.aborted || disposed) throw Error("Cancelled");
        const filename=(project.title.trim().replace(/[^a-z0-9 _-]/gi,"").slice(0,60)||"HQ-cut")+".mp4";
        result=new File([blob],filename,{type:"video/mp4"});previewURL=URL.createObjectURL(result);
        reviewPane(`<div class="cut-heading"><h2>Check your cut</h2>${button("edit","Back to edit","Back")}</div>
          <div class="cut-approval"><video controls playsinline src="${previewURL}"></video><div>
          <p>${out.width} × ${out.height} · ${fmt(n/30)} · ${(blob.size/1048576).toFixed(1)} MB · ${pcm?"Stereo":"Silent"}</p>
          <a class="cut-download" href="${previewURL}" download="${esc(filename)}">Download MP4 ${icon("export")}</a>
          ${pin && pin.version!==version?button("compare","Compare versions","Compare versions"):button("pin","Hold for comparison","Hold for comparison")}
          ${pick("Ready category","category",[["","Choose category"],...config.kinds.map(x=>[x.key,x.label])],"")}
          ${pick("Song in HQ","song",[["","No song tag"],...config.songs.filter(x=>x.slug||x.id).map(x=>[x.slug||x.id,x.title||x.slug])],"")}
          <div class="cut-permission">
            <label class="cut-check"><input type="checkbox" id="cut-learn" aria-controls="cut-reference">Use timing, style and mix as a worker reference</label>
            <div id="cut-reference" hidden><p>${refSummary(project)}</p>
              <small>Future jobs see averages from up to 20 cuts in this category. This reference leaves out filenames, footage and caption words.</small></div>
          </div>
          <small>${config.sample?"Sample mode · Download only.":"Only the exported file goes to Ready. Scheduling is separate."}</small>
          ${button("confirm","Confirm and add to Ready","Confirm and add to Ready",'class="cut-primary" disabled')}
          <p role="status"></p></div></div>`);
        const player=$(".cut-review video");
        if (player.readyState<1) await wait(player,"loadedmetadata");
        if (!player.videoWidth || Math.abs(player.duration-n/30)>.12) throw Error("Export failed the duration check. Try a shorter edit.");
      } catch(e) {
        freeResult();
        if (!disposed) {editAgain();status(signal.aborted?"Render cancelled.":e.message);}
      } finally {busy="";controller=null;}
    }
    async function confirmReady() {
      const kind=$('[data-key="category"]').value;
      if (!kind || config.sample || !result || confirmed) return;
      const msg=$('.cut-review [role="status"]');
      busy="upload";$(".cut-review video").pause();
      const meter=document.createElement("progress");meter.max=100;meter.setAttribute("aria-label","Upload progress");
      msg.before(meter);
      const enable=on=>all(".cut-review button,.cut-review select,.cut-review input").forEach(el=>{el.disabled=!on;});
      enable(false);msg.textContent="Starting upload…";
      try {
        const response=await config.upload(result,{kind,title:project.title||"Manual edit",song:$('[data-key="song"]').value,
          reference:$("#cut-learn").checked?reference(project):null},(text,percent)=>{msg.textContent=text;if (Number.isFinite(percent)) meter.value=percent;});
        dirty=false;confirmed=true;forget();
        reviewPane(`<h2>Added to Ready</h2><p>${esc(project.title||"Manual edit")} is in the Library. No posts scheduled.</p>
          <p>${response?.referenceSaved?"Worker reference saved.":response?.warning?"The reference could not be saved. Your video is ready.":""}</p>
          ${button("ready","View Ready","View Ready",'class="cut-primary"')}${button("edit","Continue editing","Continue editing")}`);
      } catch(e) {meter.remove();enable(true);msg.textContent=e.message;}
      finally {busy="";}
    }
    async function act(k) {
      if (framing || trim || pinch || lift?.live) return;
      if (["play","export","encode","proof"].includes(k) && pendingAudio()) return;
      if (busy) {if (["import","read"].includes(busy) && k==="close" && !dirty) return close(true);if (busy==="read" && k==="close") return close(true);if ((k==="cancel"||k==="stopConvert")&&controller) controller.abort();return;}
      if (review && !["edit","encode","confirm","ready","pin","compare","finishAB"].includes(k)) return;
      const c=current();
      switch (k) {
        case "close":return close();
        case "pack":return downloadProject();
        case "unpack":return $("#cut-project").click();
        case "save":if (key && current()) return drafts("put");return;
        case "open":return drafts("get");
        case "erase":return drafts("delete");
        case "recover":if (offer) return drafts("get",null,offer);return;
        case "forget":if (offer && confirm("Discard the unsaved edit from "+hm(offer.at)+"? This cannot be undone.")) {forget();status("Unsaved edit discarded.");}return;
        case "convert":return $("#cut-convert").click();
        case "add":return $("#cut-files").click();
        case "sound":return $("#cut-audio").click();
        case "hideBin":dialog.classList.remove("with-bin");return;
        case "library":dialog.classList.toggle("with-bin");return;
        case "focus": {
          const large=dialog.classList.toggle("cut-focus");
          action(k).setAttribute("aria-pressed",large);
          action(k).title=large?"Show tools":"Expand preview";
          action(k).setAttribute("aria-label",action(k).title);
          return;
        }
        case "frame":stage.querySelector("i").hidden=!stage.querySelector("i").hidden;action(k).setAttribute("aria-pressed",!stage.querySelector("i").hidden);return;
        case "prevFrame":return stepFrame(-1);
        case "nextFrame":return stepFrame(1);
        case "zoom":return timelineZoom(zoom>=16?1:zoom*2);
        case "play":return play();
        case "start":if (c) select(0);return;
        case "undo":return travel(history,future);
        case "redo":return travel(future,history);
        case "point":case "resetPoints":case "prevPoint":case "nextPoint":if (c) editPoint(k);return;
        case "addLayer":if (c) {pause();return $("#cut-layer").click();}return;
        case "clearLayer":if (c?.overlay) {pause();checkpoint("layer");delete c.overlay;render();}return;
        case "clip":case "layer":case "animate":case "type":case "music":dialog.classList.remove("cut-focus");action("focus").setAttribute("aria-pressed","false");action("focus").title="Expand preview";action("focus").setAttribute("aria-label","Expand preview");pause();if (c) selected=at(project,t).i;tab=k;tracks();enable();dialog.classList.remove("with-bin");inspector();$(".cut-inspect").scrollTop=0;return;
        case "match":
          if (c) {pause();checkpoint("look");for (const other of project.clips) other.look=c.look;render();status("Look applied to all clips. Undo restores individual choices.");}
          return;
        case "proof":return proof();
        case "marker":return markBeat();
        case "nextMark":return jumpBeat(1);
        case "prevMark":return jumpBeat(-1);
        case "clearMarks":pause();checkpoint("beat markers");project.marks=[];render();return;
        case "detect": {
          pause();const song=media.get(project.music);
          if (!song?.pcm || !c || project.delay>=total()) return status("Add music and clips on the same timeline first.");
          const list=accents(song.pcm,project.offset,Math.min(MAX,total()-project.delay));
          if (!list.length) return status("No clear beats. Press M to mark them by ear.");
          checkpoint("beat markers");project.marks=list;render();
          return status(list.length+" suggested beats. Use Undo to restore old markers.");
        }
        case "sync": {
          pause();const {copy,changed}=rhythmCut(project,stride);
          if (!changed) return;
          checkpoint("trim to beats");project=copy;t=0;selected=0;render();
          return status("Trimmed "+changed+" clips to the music. Undo restores the previous timing.");
        }
        case "pin":return pinCut();
        case "compare":return compare();
        case "finishAB":return finishAB();
        case "export":if (c && total()<=MAX+1e-6) prepare();return;
        case "encode":return encode();
        case "edit":return editAgain();
        case "confirm":return confirmReady();
        case "ready":close(true);return config.ready();
        case "unscore":pause();checkpoint("music");project.music=null;project.marks=[];render();return;
      }
      if (!c) return;
      pause();
      if (k==="back"||k==="forward") return move(selected,selected+(k==="back"?-1:1));
      if (k==="split"||k==="duplicate") {
        if (project.clips.length>=80) return status("A project holds up to 80 cuts.");
        if (k==="split") {
          const copy=structuredClone(project);
          if (!split(copy,t)) return status("Move the playhead inside a clip, at least 0.1s from each edge.");
          checkpoint("split");project=copy;selected=at(project,t).i;
        } else {checkpoint("duplicate");project.clips.splice(++selected,0,{...c});t=start(project,selected);}
      } else if (k==="delete") {checkpoint("removed clip");project.clips.splice(selected,1);selected=Math.max(0,Math.min(selected,project.clips.length-1));t=start(project,selected);project.delay=Math.min(project.delay,total());}
      render();
    }
    dialog.addEventListener("click",ev=>{
      if (mobile.matches && !busy && !review && total() && ev.target.closest(".cut-ruler")) {
        const time=pointerTime(ev);select(at(project,time).i,time);return;
      }
      if (skipClick) {skipClick=false;if (ev.target.closest(".cut-tracks")) return;}
      const b=ev.target.closest("button");if (!b) return;
      if (b.dataset.proof!=null) {
        const i=+b.dataset.proof,c=project.clips[i];
        editAgain();select(i,start(project,i)+(c.text?c.from:Math.min(length(c)/2,.4)));
        if (c.text) {tab="type";inspector();}
        return;
      }
      if (b.dataset.do) {act(b.dataset.do).catch(fail);return;}
      if (busy||review) return;
      if (b.dataset.caption!=null) {
        const i=+b.dataset.caption,c=project.clips[i];
        select(i,start(project,i)+c.from);
        act("type").catch(fail);
        $(".cut-params textarea")?.focus({preventScroll:true});
        return;
      }
      if (b.dataset.media) {try {pause();append(media.get(+b.dataset.media));dialog.classList.remove("with-bin");render();}catch(e){fail(e);}return;}
      if (ev.target.dataset.trim) return;
      if (b.dataset.index!=null) {
        const i=+b.dataset.index, point=ev.detail?pointerTime(ev):start(project,i);
        const a=start(project,i);
        if (mobile.matches) {
          if (dialog.classList.contains("cut-focus")) act("focus").catch(fail);
          tab="clip";$(".cut-inspect").scrollTop=0;
        }
        select(i,clamp(point,a,a+length(project.clips[i])-.0001));
      }
    });
    function stepFrame(dir) {
      if (!current()) return;
      const frame=clamp(Math.round(t*30)+dir,0,framesFor(total())-1);
      const time=frame/30;
      pause();t=time;selected=at(project,t).i;
      inspector();tracks();enable();paint();
      followCursor();
    }
    function followCursor(center=false) {
      if (mobile.matches) {clock();return;}
      const rail=$(".cut-scroll"),x=$(".cut-needle").offsetLeft;
      if (center || x<rail.scrollLeft || x>rail.scrollLeft+rail.clientWidth-4)
        rail.scrollLeft=Math.max(0,x-rail.clientWidth*.5);
    }
    function timelineZoom(value) {
      zoom=clamp(value,1,16);
      $(".cut-actions input").value=zoom;
      action("zoom").textContent=zoom+"×";
      tracks();followCursor(true);
    }
    // A picture drag uses the actual cropped margins of the current frame.
    // In the text tab only the text moves. One undo covers the whole gesture.
    let framing,pinch;
    function distance(a,b) {return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);}
    function pinchOn(el,kind) {
      el.addEventListener("touchstart",ev=>{
        if (ev.touches.length!==2 || busy || review || !current() || trim || pinch || lift?.live) return;
        dropLift();
        if (kind==="picture" && tab==="layer" && !at(project,t).c.overlay) return;
        ev.preventDefault();pause();
        const [a,b]=ev.touches,pos=at(project,t);
        const mid=(a.clientX+b.clientX)/2-el.getBoundingClientRect().left;
        const frame=motionFrame(pos.c,pos.local);
        pinch={kind,layerWidth:pos.c.overlay?.width,base:pos.c.zoom,pos,frame,mid,ratio:(el.scrollLeft+mid)/(el.clientWidth*zoom),zoom,
          gap:Math.max(1,distance(a,b)),moved:false};
        framing=null;stage.classList.remove("grabbing");
        selected=pos.i;
      },{passive:false});
      el.addEventListener("touchmove",ev=>{
        const f=pinch;
        if (f?.kind!==kind || ev.touches.length!==2) return;
        ev.preventDefault();
        const factor=distance(...ev.touches)/f.gap;
        if (kind==="timeline") {
          const value=clamp(Math.round(f.zoom*factor*4)/4,1,16);
          if (zoom!==value) {timelineZoom(value);if (!mobile.matches) el.scrollLeft=f.ratio*el.clientWidth*zoom-f.mid;}
        } else {
          const {c,time}=f.pos;
          if (!f.moved) {if (Math.abs(factor-1)<.02) return;checkpoint("scale");f.moved=true;}
          if (tab==="layer" && c.overlay) {
            c.overlay={...c.overlay,width:clamp(Math.round(f.layerWidth*factor),5,200)};
            status("Layer width · "+c.overlay.width+"%");paint();return;
          }
          const keyed=tab==="animate"||c.keys?.length;
          const value=clamp(Math.round((keyed?f.frame.zoom:f.base)*factor),100,250);
          if (keyed) setPoint(c,time,{...f.frame,zoom:value});
          else c.zoom=value;
          status("Scale · "+value+"%");paint();
        }
      },{passive:false});
      function finish() {
        if (pinch?.kind!==kind) return;
        pinch=null;tracks();inspector();enable();paint();
      }
      el.addEventListener("touchend",finish);
      el.addEventListener("touchcancel",finish);
    }
    pinchOn(stage,"picture");pinchOn($(".cut-scroll"),"timeline");
    stage.addEventListener("pointerdown",ev=>{
      if (busy || review || pinch || trim || framing || lift || !current() || !ev.isPrimary || ev.button!==0) return;
      pause();const pos=at(project,t);
      const c=pos.c, m=media.get(c.id);
      if (selected!==pos.i) {selected=pos.i;inspector();tracks();enable();}
      const rect=stage.getBoundingClientRect();
      const src=m.el,w=src.videoWidth||src.naturalWidth,h=src.videoHeight||src.naturalHeight;
      const frame=motionFrame(c,pos.local);
      const scale=(c.fit==="Fill"?Math.max:Math.min)(rect.width/w,rect.height/h)*frame.zoom/100;
      const text=tab==="type" && !!c.text;
      if (text && (pos.local<c.from || pos.local>=c.until)) {t=start(project,pos.i)+c.from;paint();}
      const layer=tab==="layer" && c.overlay;
      if (tab==="layer" && !layer) return status("Add a photo layer first.");
      const keyed=!layer && !text && (tab==="animate" || c.keys?.length);
      framing={id:ev.pointerId,c,text,layer,width:rect.width,keyed,frame,time:pos.time,x:ev.clientX,y:ev.clientY,srcX:keyed?frame.x:c.x,srcY:keyed?frame.y:c.y,top:c.yText,height:rect.height,
        gapX:!keyed && /^Pan /.test(c.motion)?0:Math.abs(rect.width-w*scale),gapY:Math.abs(rect.height-h*scale),moved:false};
      stage.setPointerCapture(ev.pointerId);
    });
    stage.addEventListener("pointermove",ev=>{
      const f=framing;
      if (!f || f.id!==ev.pointerId) return;
      const dx=ev.clientX-f.x,dy=ev.clientY-f.y;
      if (!f.moved) {
        if (Math.hypot(dx,dy)<3) return;
        if (!f.text && !f.layer && f.gapX<1 && f.gapY<1) return status("Increase Scale before dragging this frame.");
        checkpoint(f.text?"text position":f.layer?"layer position":"framing");f.moved=true;stage.classList.add("grabbing");
      }
      if (f.layer) {
        f.c.overlay={...f.layer,left:clamp(Math.round(f.layer.left+dx*100/f.width),0,100),top:clamp(Math.round(f.layer.top+dy*100/f.height),0,100)};
        enable();paint();return;
      }
      const target=f.keyed?f.frame:f.c;
      if (f.text) f.c.yText=clamp(Math.round(f.top+100*dy/f.height),5,95);
      else {
        if (f.gapX>=1) target.x=clamp(Math.round(f.srcX-200*dx/f.gapX),-100,100);
        if (f.gapY>=1) target.y=clamp(Math.round(f.srcY-200*dy/f.gapY),-100,100);
      }
      if (f.keyed) setPoint(f.c,f.time,target);
      for (const k of f.text?["yText"]:["x","y"]) {
        const input=$('[data-key="'+k+'"]');
        if (input) {input.value=target[k];input.previousElementSibling.textContent=target[k]+input.dataset.unit;}
      }
      status(f.text?"Text position "+f.c.yText+"%":"Framing · "+Math.round(target.x)+" horizontal · "+Math.round(target.y)+" vertical");
      enable();paint();
    });
    function endFrame(ev) {
      if (framing?.id!==ev.pointerId) return;
      const refresh=framing.moved && (framing.keyed || framing.layer);
      framing=null;stage.classList.remove("grabbing");
      if (refresh) {inspector();tracks();}
    }
    for (const event of ["pointerup","pointercancel","lostpointercapture"]) stage.addEventListener(event,endFrame);

    function pointerTime(ev) {
      const rect=$(".cut-tracks").getBoundingClientRect();
      return clamp((ev.clientX-rect.left)/rect.width,0,1)*total();
    }
    const rail=$(".cut-tracks");
    const scroller=$(".cut-scroll");
    // Only gestures should seek. Focus restoration and viewport changes
    // can scroll a timeline too, especially when the keyboard closes.
    let scrubbing=false,settle;
    function scrubIntent() {
      if (!mobile.matches || busy || review) return;
      if (playing) pause();
      scrubbing=true;
      clearTimeout(settle);
      settle=setTimeout(()=>{scrubbing=false;},240);
    }
    for (const event of ["pointerdown","touchmove","wheel"]) scroller.addEventListener(event,scrubIntent,{passive:true});
    scroller.addEventListener("scroll",()=>{
      const n=total(),width=scroller.clientWidth*zoom;
      if (!mobile.matches || !width || !n || playing || busy || review || trim || pinch || lift || disposed) return;
      const left=clamp(scroller.scrollLeft,0,width);
      if (Math.abs(left-width*t/n)<1.1) return;
      if (!scrubbing) {clock();return;}
      scrubIntent();
      scrolling=true;
      try {
        t=left*n/width;
        const i=at(project,t).i;
        if (i!==selected) {selected=i;tracks();enable();inspector();}
        else if (tab==="animate") inspector();
        paint();
      } finally {scrolling=false;}
    },{passive:true});
    const buzz=ms=>{try {navigator.vibrate?.(ms);} catch {}};
    rail.addEventListener("pointerdown",ev=>{
      if (busy || review || pinch || lift || !total()) return;
      const edge=ev.target.dataset.trim;
      if (edge) {
        ev.preventDefault();pause();rail.setPointerCapture(ev.pointerId);
        trim={edge,start:ev.clientX,x:ev.clientX,raf:0,scale:total()/rail.getBoundingClientRect().width,clip:{...current()},moved:false,onBeat:false};
        return;
      }
      // Touch and pen: hold a clip to lift it. A mouse keeps the browser's own drag.
      const tile=ev.target.closest(".cut-strip [data-index]");
      if (tile && ev.isPrimary && ev.pointerType!=="mouse" && project.clips.length>1 && !trim)
        lift={id:ev.pointerId,index:+tile.dataset.index,x:ev.clientX,y:ev.clientY,live:false,timer:setTimeout(raise,380)};
      if (!ev.target.closest(".cut-ruler")) return;
      if (mobile.matches) return;
      pause();rail.setPointerCapture(ev.pointerId);t=pointerTime(ev);paint();
    });
    // One trim step per screen frame, however many pointer events arrive.
    function applyTrim() {
      const g=trim;
      if (!g) return;
      g.raf=0;
      if (!g.moved) {
        if (Math.abs(g.x-g.start)<2) return;
        checkpoint("trim");g.moved=true;
      }
      const c=current(),a=start(project,selected),source=media.get(c.id).duration;
      let next=trimClip(g.clip,g.edge,Math.round((g.x-g.start)*g.scale*30)/30*c.speed,source);
      // The end of the clip is the next cut: within 8px of a beat marker it lands on the beat.
      const marks=beats(project),near=marks.length?snapTo(a+length(next),marks,8*g.scale):null;
      let onBeat=false;
      if (near?.hit && near.value-a>=MIN) {
        const want=(near.value-a)*c.speed;
        const snapped=trimClip(g.clip,g.edge,g.edge==="in"?g.clip.out-want-g.clip.in:g.clip.in+want-g.clip.out,source);
        if (Math.abs(a+length(snapped)-near.value)<.0005) {next=snapped;onBeat=true;}
      }
      if (onBeat && !g.onBeat) buzz(8);
      g.onBeat=onBeat;
      c.in=next.in;c.out=next.out;c.until=next.until;c.from=next.from;
      const n=length(c);
      project.delay=Math.min(project.delay,total());
      t=a+(g.edge==="in"?0:Math.max(0,n-1/30));
      tracks();paint();
      status("Clip "+(selected+1)+" · "+round(c.in)+"–"+round(c.out)+"s · "+round(n)+"s on timeline"+(onBeat?" · on the beat":""));
    }
    /* Hold to reorder. The lifted clip follows the finger, a line shows where it will land,
       the timeline scrolls near its edges and the drop is one undo step. Nothing is rebuilt
       while a clip is held, and a cancelled touch changes nothing. */
    function raise() {
      const g=lift;
      if (!g || g.live || busy || review || trim || pinch || framing || disposed) {lift=null;return;}
      const strip=$(".cut-strip"),tiles=all(".cut-strip [data-index]");
      const tile=tiles[g.index];
      if (!tile || tiles.length!==project.clips.length) {lift=null;return;}
      pause();
      try {rail.setPointerCapture(g.id);} catch {lift=null;return;}
      g.live=true;g.tile=tile;g.strip=strip;g.scroll=scroller.scrollLeft;g.slot=g.index;g.last=g.x;
      g.edges=tiles.map(el=>[el.offsetLeft,el.offsetLeft+el.offsetWidth]);
      g.centres=g.edges.map(([a,b])=>(a+b)/2);
      g.mark=document.createElement("em");g.mark.className="cut-insert";
      g.mark.style.cssText="position:absolute;top:-3px;bottom:-3px;width:3px;margin-left:-1.5px;border-radius:2px;background:#8debd0;pointer-events:none;z-index:1";
      strip.append(g.mark);
      tile.classList.add("cut-lifted");tile.style.zIndex="1";tile.style.opacity=".86";
      dialog.classList.add("cut-sorting");
      buzz(12);status("Clip "+(g.index+1)+" lifted · drag to its new place");
      carry(g.x);
    }
    function carry(x) {
      const g=lift;
      if (!g?.live) return;
      g.last=x;
      g.tile.style.transform="translateX("+(x-g.x+scroller.scrollLeft-g.scroll)+"px) scale(1.04)";
      const slot=dropIndex(g.centres,g.index,x-g.strip.getBoundingClientRect().left);
      const rest=g.edges.filter((_,i)=>i!==g.index);
      g.mark.style.left=(slot<rest.length?rest[slot][0]:rest[rest.length-1][1])+"px";
      if (slot!==g.slot) {g.slot=slot;buzz(5);status("Clip "+(g.index+1)+" → position "+(slot+1)+" of "+project.clips.length);}
      const box=scroller.getBoundingClientRect(),pull=x<box.left+48?x-box.left-48:x>box.right-48?x-box.right+48:0;
      g.pull=clamp(pull/4,-14,14);
      if (g.pull && !g.loop) g.loop=requestAnimationFrame(drift);
    }
    function drift() {
      const g=lift;
      if (!g?.live) return;
      g.loop=0;
      if (!g.pull) return;
      const before=scroller.scrollLeft;
      scroller.scrollLeft=before+g.pull;
      if (scroller.scrollLeft!==before) carry(g.last);
    }
    function dropLift(commit=false) {
      const g=lift;
      if (!g) return;
      lift=null;clearTimeout(g.timer);cancelAnimationFrame(g.loop);
      if (!g.live) return;
      g.mark.remove();g.tile.classList.remove("cut-lifted");g.tile.style.transform=g.tile.style.zIndex=g.tile.style.opacity="";
      dialog.classList.remove("cut-sorting");
      try {rail.releasePointerCapture(g.id);} catch {}
      skipClick=true;setTimeout(()=>{skipClick=false;},400);
      if (commit && g.slot!==g.index && !busy && !review && !disposed) {
        move(g.index,g.slot);
        status("Clip moved to position "+(g.slot+1)+". Undo puts it back.");
      } else if (!disposed) {tracks();status("");}
    }
    rail.addEventListener("pointermove",ev=>{
      if (lift) {
        if (ev.pointerId!==lift.id) return;
        if (lift.live) carry(ev.clientX);
        else if (Math.hypot(ev.clientX-lift.x,ev.clientY-lift.y)>10) dropLift();
        return;
      }
      if (pinch || !rail.hasPointerCapture(ev.pointerId)) return;
      if (!trim) {t=pointerTime(ev);paint();return;}
      trim.x=ev.clientX;
      if (!trim.raf) trim.raf=requestAnimationFrame(applyTrim);
    });
    function endDrag(ev) {
      if (lift) {if (ev.pointerId===lift.id) dropLift(ev.type==="pointerup");return;}
      if (pinch || !rail.hasPointerCapture(ev.pointerId)) return;
      rail.releasePointerCapture(ev.pointerId);
      if (trim) {
        cancelAnimationFrame(trim.raf);
        if (ev.type==="pointerup") {trim.x=ev.clientX;applyTrim();}
        trim=null;tracks();inspector();enable();return;
      }
      t=pointerTime(ev);select(at(project,t).i,t);
    }
    rail.addEventListener("pointerup",endDrag);
    rail.addEventListener("pointercancel",endDrag);
    rail.addEventListener("lostpointercapture",()=>{if (trim) cancelAnimationFrame(trim.raf);trim=null;if (lift?.live) dropLift();});
    // Once a clip is lifted the page must not scroll under it; before that, scrolling wins and the hold is dropped.
    scroller.addEventListener("touchmove",ev=>{if (lift?.live) ev.preventDefault();},{passive:false});
    scroller.addEventListener("scroll",()=>{if (lift && !lift.live) dropLift();},{passive:true});
    dialog.addEventListener("pointerdown",ev=>{lastPointer=ev.pointerType||"mouse";},true);
    dialog.addEventListener("contextmenu",ev=>{if (lastPointer!=="mouse" && ev.target.closest?.(".cut-strip")) ev.preventDefault();});
    dialog.addEventListener("dragstart",ev=>{const el=ev.target.closest("[data-index]");if (el && lastPointer!=="mouse") {ev.preventDefault();return;}if (el) {drag=+el.dataset.index;ev.dataTransfer.setData("text/plain",String(drag));}});
    dialog.addEventListener("dragend",()=>{drag=undefined;});
    dialog.addEventListener("dragover",ev=>ev.preventDefault());
    dialog.addEventListener("drop",ev=>{
      ev.preventDefault();if (busy || review) return;
      const target=ev.target.closest("[data-index]");
      if (target && drag!=null) move(drag,+target.dataset.index);
      else if (ev.dataTransfer.files.length) importFiles([...ev.dataTransfer.files]);
      drag=undefined;
    });
    dialog.addEventListener("input",ev=>{
      const el=ev.target;
      if (review || (busy && !(busy==="import" && el.id==="cut-title"))) return;
      if (el.id==="cut-title") {if (focusEdit!==el) {checkpoint();focusEdit=el;} project.title=el.value;el.title=project.title;enable();return;}
      if (el.closest(".cut-actions")) {timelineZoom(+el.value);return;}
      mutateInput(el);
    });
    dialog.addEventListener("change",ev=>{
      const el=ev.target;focusEdit=null;
      if (el.type==="file") {
        const files=[...el.files];el.value="";
        if (el.id==="cut-project" && files.length && !busy && !review) drafts("get",files[0]).catch(fileError);
        else if (files.length) importFiles(files,el.id==="cut-layer",el.id==="cut-convert");
        return;
      }
      if (review && el.id==="cut-learn") {$("#cut-reference").hidden=!el.checked;return;}
      if (review && el.dataset.key==="category") {action("confirm").disabled=config.sample||!el.value||confirmed;return;}
      if (!busy && !review && el.dataset.key && !["text","color"].includes(el.dataset.key)) {
        const focus=document.activeElement===el, scroll=$(".cut-inspect").scrollTop;
        inspector();$(".cut-inspect").scrollTop=scroll;
        if (focus) $("[data-key='"+el.dataset.key+"']")?.focus({preventScroll:true});
      }
    });
    dialog.addEventListener("keydown",ev=>{
      ev.stopPropagation();
      if (busy || review || pinch || trim || framing || lift?.live || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
      let k=ev.key.toLowerCase(),op=(ev.metaKey||ev.ctrlKey)?(k==="z"?(ev.shiftKey?"redo":"undo"):k==="s"?"save":""):k===" "?"play":k==="s"?"split":k==="delete"||k==="backspace"?"delete":"";
      if (!ev.metaKey && !ev.ctrlKey && !ev.altKey && k==="m" && project.music) op="marker";
      if (op) {ev.preventDefault();if (!ev.repeat) act(op).catch(fail);}
      if ((k==="arrowright"||k==="arrowleft")&&total()) {ev.preventDefault();stepFrame(k==="arrowright"?1:-1);}
    });
    dialog.addEventListener("cancel",ev=>{ev.preventDefault();if (busy) return;if (review) {if ($(".cut-compare")) finishAB();else editAgain();}else close();});
    window.addEventListener("beforeunload",notify);
    document.addEventListener("visibilitychange",visibility);
    active=()=>close(true);
    dialog.showModal();render();
    observer=new ResizeObserver(()=>{if (!disposed && !review && !lift?.live) {tracks();followCursor();}});
    observer.observe($(".cut-scroll"));
    if (config.source) {
      busy="read";controller=new AbortController();$("#cut-title").readOnly=true;
      config.source(status,controller.signal).then(file=>{
        if (disposed) return;
        busy="";$("#cut-title").readOnly=false;project.title=config.title.slice(0,80);
        return importFiles([file]);
      }).catch(e=>{busy="";if (!disposed) {$("#cut-title").readOnly=false;fail(e);}});
    }
    if (key) draft(key,"get").then(rec=>{if (rec && !disposed) {saved=true;bin();}}).catch(()=>status("Local drafts unavailable in this browser."));
    // An edit that was never saved or closed on purpose is offered back, never restored by itself.
    if (key) recovery(key,"get").then(rec=>{
      if (disposed || !rec) return;
      const found=recoveryOffer(rec,Date.now());
      if (!found) return forget();
      offer=found;showOffer();
      if (!busy && !review) status("An unsaved edit from "+hm(found.at)+" is on this device. Recover or discard it"+(mobile.matches && current()?" in Media.":"."));
    }).catch(()=>{autoOff=true;});
    window.addEventListener("pagehide",leaving);
  }
  root.HQCut={reorder,dropIndex,snapTo,trimClip,envelope,peakIn,scrubTo,autosaver,recoveryOffer,launch,open,packProject,unpackProject,findRepeats,caption,close:()=>active?.(),duration,at,split,reference,dims,framesFor,pictureTime,refSummary,accents,beats,rhythmCut,motionFrame,compatibleCopy};
})(window);
