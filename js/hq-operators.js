/* Read-only checks on the studio Mac. Control requests affect only the indicated check. */
(function(){
  "use strict";
  var info=null, seen=0, inflight=false, generation=0, message="", busy="", failed=false, expanded={}, selected={}, only={};
  var labels={
    coordination:["Services","Checks the farm, media drives, editing tools and saved receipts."],
    recovery:["Restart & backup","Checks the Mac startup record and the most recent restore test."],
    instagram:["Instagram","Checks account assignments and recent posting evidence."],
    tiktok:["TikTok","Checks phone assignments, recent activity and overdue posts."],
    shorts:["YouTube Shorts","Checks channel pairing and the YouTube API publisher. Checking again never uploads a file."],
    inbox:["Daily brief","Looks for the current briefing in the São Paulo workday."],
    ideas:["Creative directions","Ranks styles with five or more decisions for the next brief."],
    distribution:["RouteNote","Checks distributor replies and store confirmations separately from approval."],
    artwork:["Store listings","Checks evidence for the current release across the stores."],
    web:["Release pages","Checks the landing page and the destination of the track link."],
    ads:["Campaign report","Checks for current campaign reporting. This cannot spend money."],
    lyrics:["Lyrics","Checks delivery evidence for the current release."],
    rights:["Rights","Checks the recognition and ownership records for the current release."],
    capacity:["Footage & storage","Checks the media inventory and free space on the Mac."],
    learning:["Editor feedback","Summarizes review decisions and which revisions were accepted."]
  };
  function age(at){
    if (!at) return "No report";
    var min=Math.max(0,Math.floor(((info.now||Date.now())+Date.now()-seen-at)/60000));
    return min<1?"Just now":min<60?min+"m ago":min<1440?Math.floor(min/60)+"h ago":Math.floor(min/1440)+"d ago";
  }
  function online() {
    if (!info || failed || !info.online) return false;
    if (!info.now || !info.at) return !!info.online;
    var elapsed = info.now + Date.now() - seen - info.at;
    return elapsed >= 0 && elapsed < 12 * 60000;
  }
  function status(j) {
    if (failed) return "unknown";
    return j.paused?"paused":!online()?"offline":j.pending?"queued":!j.result?"waiting":j.stale?"stale":
      j.result.state==="ok"&&info.owner&&!info.sample&&!HQ.sample&&j.work&&Number.isSafeInteger(j.work.needs)&&j.work.needs>0?"review":j.result.state;
  }
  var words={unknown:"Unconfirmed",ok:"Clear",review:"Review",error:"Error",waiting:"No evidence",offline:"Offline",paused:"Paused",queued:"Queued",stale:"Overdue"};
  function good(j){return status(j)==="ok";}
  function needs(j){return !good(j)&&!j.paused&&status(j)!=="queued";}
  function workReport(j){
    var w=j.work;
    if(!w||failed||!info.owner||info.sample||HQ.sample||j.paused||j.pending||!Number.isSafeInteger(w.at))return "";
    var names={accounts:"Enabled accounts",reported:"Reported by phone · 7 days",matched:"Profile matches",attention:"Posts to inspect",
      pending:"Awaiting proof",routines:"Routine checks to review",measured:"Fresh follower counts",assignment:"Check assignment",
      officialFollowers:"Official followers",ranked:"Comparable official posts",movieGap:"Movie edits needed",englishGap:"English edits needed",
      decisions:"Review decisions",ideas:"Creative proposals",paired:"Channels connected",booked:"Bookings",unpaired:"Unpaired channels",
      held:"Held drafts",captions:"Caption holds",recorded:"Evidence recorded",today:"Bookings today",tomorrow:"Tomorrow",
      services:"Services checked",failing:"Services down",unknown:"Unknown",channels:"Active channels",commits:"Main branch updates",
      clean:"Clean checkout",groups:"Groups",comparable:"Comparable groups",auditOpen:"Evidence to collect",
      pageMatch:"Page match",home:"Home page",landing:"Song page",track:"Direct link",due:"Due"};
    var ideas={match:"Instagram · Begin mid-turn. Match the eyeline across two locations and loop back on the turn.",
      pause:"TikTok · Open with the reply, reveal the question and cut to the first downbeat.",
      ink:"YouTube · Match a small gesture into a wide shot. Return to the opening silhouette.",
      note:"Instagram · A half-finished note. Change one detail with each phrase.",
      exit:"TikTok · Cut from an empty chair to a walk through the door.",
      light:"Instagram · Start in a reflection. Reveal the subject on the last word.",
      street:"TikTok · Streetlights from a moving window with one still line of text."};
    var values=w.values||{}, bits=[];
    Object.keys(names).forEach(function(k){
      if(!Number.isSafeInteger(values[k])||values[k]<0)return;
      var flag=["pageMatch","home","landing","track","due","clean","recorded"].indexOf(k)>=0;
      var v=flag?(values[k]?"Yes":"No"):values[k].toLocaleString("en-IE");
      bits.push("<div><dt>"+names[k]+"</dt><dd>"+v+"</dd></div>");
    });
    var options=j.id==="ideas"&&Array.isArray(w.ideas)?w.ideas.filter(function(k){return typeof k==="string"&&Object.prototype.hasOwnProperty.call(ideas,k);}).map(function(k){return "<li>"+ideas[k]+"</li>";}):[];
    return '<div class="work-report"><strong>Mac report · '+age(w.at)+'</strong>'+
      (bits.length?'<dl>'+bits.join("")+'</dl>':'')+(options.length?'<details class="op-ideas"><summary>See creative proposals</summary><ul>'+options.join("")+'</ul></details>':'')+
      (Number.isSafeInteger(w.needs)&&w.needs>0?'<p>'+w.needs+(w.needs===1?" open item":" open items")+' in the private Mac report.</p>':'')+'</div>';
  }
  function render(area) {
    // Farm Home reflects the accounts themselves. Worker history and controls live under Phones.
    if(area==="accounts"){
      var check=window.HQEdits && window.HQEdits.accountCheck ? window.HQEdits.accountCheck() : {state:"waiting",text:"Checking accounts…"};
      if(check.state==="ok" && (failed || !online()))check={state:"waiting",text:"Waiting for a fresh report"};
      return '<section class="op-box"><button type="button" class="op-head" data-farea="farm"><i data-os="'+check.state+'"></i><strong>Account checks</strong><span>'+check.text+'</span><b aria-hidden="true">›</b></button></section>';
    }
    if (!info) return failed?'<div class="op-box"><button type="button" class="op-head" data-op="refresh">Worker reports unavailable · Retry</button></div>':"";
    var rows=info.jobs.filter(function(j){return Object.prototype.hasOwnProperty.call(labels,j.id) &&
      (area!=="phones"||["tiktok","instagram","shorts","coordination","ideas","capacity","learning"].indexOf(j.id)>=0);});
    var alerts=rows.filter(needs), ok=rows.filter(good).length, paused=rows.filter(function(j){return j.paused;}).length;
    var active=expanded[area]===true, list=only[area]?alerts:rows;
    var title="Mac workers";
    var summary=failed?"Refresh failed":!online()?(info.at?"Mac offline":"Awaiting first report"):alerts.length?alerts.length+" to review":ok===rows.length?"All clear":ok+" clear";
    var h='<section class="op-box"><button type="button" data-op="show" aria-expanded="'+active+'" class="op-head"><i data-os="'+(failed||!online()?"error":alerts.length?"review":ok===rows.length?"ok":"waiting")+'"></i><strong>'+title+'</strong><span>'+summary+'</span><b aria-hidden="true">'+(active?"−":"+")+'</b></button>';
    if (!active)return h+'</section>';
    h+='<div class="op-well"><div class="op-tools"><small>'+ok+' of '+rows.length+' clear · '+(paused?paused+' paused · ':'')+age(info.at)+'</small><button type="button" data-op="refresh"'+(busy?' disabled':'')+'>Refresh</button></div>';
    if(info.owner && !info.sample && !HQ.sample)h+='<p>Pausing a check leaves scheduled posts running.</p>';
    if (alerts.length || only[area]) h+='<button type="button" class="op-filter" data-op="filter" aria-pressed="'+!!only[area]+'">'+(only[area]?"Show all":"Needs attention only")+'</button>';
    if(message)h+='<p role="status">'+message+'</p>';
    if(!list.length)h+='<p>No checks need attention.</p>';
    list.forEach(function(j){
      var open=selected[area]===j.id,s=status(j),r=j.result;
      h+='<div class="op-job"><button type="button" data-op="detail" data-id="'+j.id+'" aria-expanded="'+open+'"><i data-os="'+s+'"></i><strong>'+labels[j.id][0]+'</strong><span>'+words[s]+'</span></button>';
      if(open){
        var why=window.HQLib&&HQLib.suiteCheckWhy?HQLib.suiteCheckWhy(s,j,info):"";
        if(s==="unknown")why="Refresh to check the latest result.";
        if(s==="review"&&r&&r.state==="ok")why="The Mac report still has open items.";
        h+='<div class="op-desc"><p>'+labels[j.id][1]+'</p>'+(why?'<p class="op-why">'+why+'</p>':'')+'<small>'+(j.minutes?'Every '+j.minutes+' min · ':'')+(r?age(r.at)+' · '+r.checked+' checked'+(r.issues?' · '+r.issues+' flagged':''):'Awaiting evidence')+'</small>';
        h+=workReport(j);
        var history=(j.history||[]).filter(function(result){return !r||result.at!==r.at;});
        if(history.length)h+='<details class="op-history"><summary>Previous checks</summary><ol aria-label="Recent results, latest first">'+history.map(function(result){
          return '<li><i data-os="'+result.state+'"></i>'+words[result.state]+' · '+age(result.at)+'</li>';
        }).join("")+'</ol></details>';
        if(info.owner && !info.sample && !HQ.sample){
          var attr=' type="button" data-id="'+j.id+'" data-version="'+j.version+'"'+(failed||busy?' disabled':'');
          if(!j.paused)h+='<button'+attr+' data-op="check"'+(j.pending?' disabled':'')+'>'+(j.pending?"Check queued":"Check again")+'</button>';
          h+='<button'+attr+' data-op="'+(j.paused?"resume":"pause")+'">'+(j.paused?"Resume check":"Pause check")+'</button>';
        }
        h+='</div>';
      }
      h+='</div>';
    });
    return h+'</div></section>';
  }
  function paint(){
    if(!document.querySelectorAll)return;
    [].forEach.call(document.querySelectorAll("[data-ops-panel]"),function(el){
      var a=el.getAttribute("data-ops-panel"),f=document.activeElement,was=f&&el.contains(f);
      var html=render(a); if(el.innerHTML===html)return;
      var folds=el.querySelectorAll ? el.querySelectorAll(".op-job details[open]") : [];
      var keep=Array.prototype.map.call(folds,function(node){var head=node.closest(".op-job").querySelector("[data-id]");return head.dataset.id+" "+node.className;});
      el.innerHTML=html;
      if(keep.length)[].forEach.call(el.querySelectorAll(".op-job details"),function(node){
        var head=node.closest(".op-job").querySelector("[data-id]");
        if(keep.indexOf(head.dataset.id+" "+node.className)>=0)node.open=true;
      });
      if(was && f.hasAttribute("data-op")){var next=el.querySelector('[data-op="'+f.getAttribute("data-op")+'"]'+(f.dataset.id?'[data-id="'+f.dataset.id+'"]':"")) || el.querySelector("button");
        if(next)next.focus({preventScroll:true});}
    });
  }
  function load(force){
    if(busy||!window.HQ||!HQ.getJSON||inflight||(!force&&Date.now()-seen<180000))return;
    var gen=++generation; inflight=true;
    HQ.getJSON("/api/edits/operators"+(HQ.sample?"?sample=1":"")).then(function(r){
      if(gen!==generation)return;
      if (r && (r.s===401 || r.s===403)) { info=null; selected={}; expanded={}; only={}; message=""; }
      if(!r||r.s!==200||!r.j||!Array.isArray(r.j.jobs))throw Error();
      info=r.j; seen=Date.now(); failed=false; inflight=false;paint();try{document.dispatchEvent(new CustomEvent("hq:ops"));}catch(e){}
    }).catch(function(){if(gen===generation){inflight=false; failed=true; seen=Date.now();paint();}});
  }
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-op]");if(!b)return;
    var box=b.closest("[data-ops-panel]");if(!box)return;
    var area=box.dataset.opsPanel,action=b.dataset.op,id=b.dataset.id;
    if(action==="refresh"){if(busy)return;message="";load(true);return;}
    if(action==="show"){expanded[area]=!expanded[area];if(expanded[area])load(false);}
    else if(action==="filter") only[area]=!only[area];
    else if(action==="detail")selected[area]=selected[area]===id?"":id;
    else if(["check","resume","pause"].indexOf(action)>=0 && !busy && !failed && info && info.owner && !info.sample && !HQ.sample){
      var gen=++generation; inflight=false; busy=id; message="Saving…";
      HQ.postJSON("/api/edits/operators/control",{id:id,version:Number(b.dataset.version),action:action}).then(function(r){
        if(gen!==generation)return;
        busy="";failed=!(r&&r.s===200&&r.j&&r.j.ok);message=!failed?(action==="pause"?"Check paused.":"Check requested for the next Mac connection."):"Could not confirm. Refresh to check the latest state.";load(true);paint();
      },function(){if(gen===generation){busy="";message="No confirmation. Refresh before trying again.";failed=true;paint();}});
    }
    paint();
  });
  document.addEventListener("hq:login",function(){generation++;info=null;failed=inflight=false;seen=0;message=busy="";expanded={};selected={};only={};paint();});
  document.addEventListener("hq:landed",function(){if(!busy)load(false);});
  document.addEventListener("hq:refreshed",function(){if(!busy)load(false);});
  /* info(): whether the studio Mac is reporting, for Now and next (15 Dec 2026) */
  window.HQOperators={place:function(area){return '<div data-ops-panel="'+area+'">'+render(area)+'</div>';},
    info:function(){return info&&!failed?{online:online(),at:Number(info.at)||0}:null;}};
})();
