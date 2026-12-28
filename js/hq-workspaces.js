/* Two workspaces: BADSCANDAL (Ads) and Farm. 28 Dec 2026: the old Content workspace is deleted; an old #content link,
   a remembered Content tab or "farm" choice opens Farm. Historical workspace choices and deep links must not mount the
   retired desk. */
(function () {
  "use strict";
  var $=function(id){return document.getElementById(id);};
  var KEY="bs_hq_ws", saved="", sel="", current="", mode=(document.body.dataset||{}).hqMode;
  var suite=mode==="ads-content-farm", limited=mode==="content-farm", ready=!suite;
  var tabs=[].slice.call(document.querySelectorAll("#wsSwitch [data-ws]"));
  var last=null, request=0, waiting=false, stale=true, askedAt=0, failed=false;
  function accountView(){
    return ready && current==="farm" && sel==="accounts" && window.HQEdits && window.HQEdits.wantsWs && window.HQEdits.wantsWs();
  }
  function invalidate(){request++;waiting=false;stale=true;}
  function redraw(){
    if(accountView() && window.HQEdits.pagesPatch)window.HQEdits.pagesPatch();
  }
  // Manually tracked account records still belong on Accounts. Approval
  // queues, inboxes, team data and messages play no role in this view.
  function need(){
    if(!accountView() || !stale || waiting || !window.HQ || !window.HQ.getJSON)return;
    var ticket=++request;
    waiting=true;askedAt=Date.now();
    function finish(res){
      if(ticket!==request)return;
      waiting=false;
      if(res && (res.s===401 || res.s===403)){
        last=null;stale=true;failed=true;
        if(window.HQ.authFail)window.HQ.authFail(res);
        redraw();return;
      }
      if(!res || res.s!==200 || !res.j || res.j.workspace!=="farm"){failed=true;stale=true;redraw();return;}
      var d=res.j;
      last={workspace:"farm",sample:d.sample,accounts:d.accounts||[],posts:d.posts||[],numbers:d.numbers,rollups:d.rollups};
      stale=false;failed=false;redraw();
    }
    window.HQ.getJSON("/api/staff/workspace?ws=farm&view=accounts"+(window.HQ.sample?"&sample=1":"")).then(finish,function(){finish(null);});
  }
  function destination(fallback){
    var hash=String(location.hash||"").split("/")[0].toLowerCase();
    if(hash==="#farm" || hash==="#accounts")return "accounts";
    /* 26 Dec 2026 (Luke: "remove the content section from HQ ... we only need the farm section"; deleted 28 Dec 2026):
       an old Content link or remembered Content tab opens Farm */
    if(hash==="#content")return "accounts";
    if(limited)return "accounts";
    if(hash || window.HQShell && window.HQShell.linked)return "badscandal";
    return fallback==="farm" || fallback==="accounts"?"accounts":"badscandal";
  }
  function apply(name,initial,keep){
    var prior=sel;
    sel=name==="accounts" || name==="farm" || limited?"accounts":"badscandal";
    current=sel==="accounts"?"farm":sel;
    var isAd=current==="badscandal";
    document.body.classList.toggle("ws-on",suite || !isAd);
    document.body.classList.toggle("ws-farm",suite || !isAd);
    document.body.classList.toggle("ws-accounts",sel==="accounts");
    document.body.classList.toggle("ws-ads",isAd && suite);
    document.body.classList.toggle("hdr-hide",false);
    tabs.forEach(function(b){
      var on=b.getAttribute("data-ws")===sel;
      b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;
    });
    if(!keep)try{localStorage.setItem(KEY,sel);}catch(e){}
    var hash=isAd?"#ads":"#farm";
    try{
      var hist=Object.assign({},history.state||{},{hqWorkspaceHash:hash});
      history.replaceState(hist,"",location.pathname+location.search+hash);
    }catch(e){}
    if($("wsBody"))$("wsBody").hidden=!isAd;
    if($("editsBody"))$("editsBody").hidden=isAd;
    if($("workspace"))$("workspace").hidden=false;
    if(isAd && $("hqSection"))$("hqSection").textContent="Ads";
    var nav=$("farmNav");
    if(nav){
      nav.hidden=false;
      var ads=nav.querySelector && nav.querySelector("[data-hqads]");
      if(ads){
        if(isAd)ads.setAttribute("aria-current","page");
        else ads.removeAttribute("aria-current");
      }
    }
    if(prior===sel && !initial)return;
    if(!initial && window.scrollTo)window.scrollTo(0,0);
    if(ready)announce();
    if(!isAd)leaveAds();else if(ready)loadAds(false);
    need();
  }
  function announce(){
    document.dispatchEvent(new CustomEvent("hq:ws",{detail:current}));
  }
  window.HQWorkspace={
    focused:suite || limited,ready:function(){return ready;},current:function(){return current;},
    mode:function(){return sel==="accounts"?"accounts":sel==="badscandal"?"ads":"content";},
    select:function(name){if(name!==sel)apply(name);},
    data:function(){return last;},unavailable:function(){return failed;},need:need,redraw:redraw,
    reload:function(){invalidate();need();}
  };
  tabs.forEach(function(b){
    var key=b.getAttribute("data-ws");
    if(key==="label" || limited && key==="badscandal"){b.hidden=true;b.tabIndex=-1;return;}
    if(key==="accounts")b.textContent="Farm";
    b.addEventListener("click",function(){apply(key);});
    b.addEventListener("keydown",function(ev){
      if(ev.altKey || ev.metaKey || ev.ctrlKey || ev.isComposing || ev.defaultPrevented)return;
      if(["Home","End","ArrowLeft","ArrowRight"].indexOf(ev.key)<0)return;
      var active=tabs.filter(function(t){return !t.hidden && !t.disabled && t.getAttribute("aria-disabled")!=="true";});
      var i=active.indexOf(b);
      if(i<0)return;
      ev.preventDefault();
      var n=ev.key==="Home"?0:ev.key==="End"?active.length-1:(i+(ev.key==="ArrowLeft"?-1:1)+active.length)%active.length;
      active[n].click();active[n].focus({preventScroll:true});
    });
  });
  // The bar belongs to both workspaces. Switch before the existing document
  // handlers open the requested page, even on a direct link to Ads.
  var sections=$("farmNav");
  if(suite && sections && sections.addEventListener)sections.addEventListener("click",function(event){
    var button=event.target.closest && event.target.closest("[data-hqads],[data-farea]");
    if(!ready || !button || button.disabled)return;
    if(button.hasAttribute("data-hqads")){
      if(current!=="badscandal")apply("badscandal");
    }else if(current!=="farm")apply("accounts");
  });
  // Load page visits and spending independently while Ads is visible.
  var select=$("adsRangeSelect"), dates=$("adDates"), report=$("adsReport");
  var dateError=$("adsStatus"), status=$("spendStatus") || dateError;
  var period="7d", from="", to="", adsTicket=0, loading=false, label="";
  function leaveAds(logout){
    if(window.HQTraffic)window.HQTraffic.invalidate(!!logout);
    adsTicket++;loading=false;
    if(report)report.removeAttribute("aria-busy");
  }
  function spToday(){
    var p={};
    new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric"})
      .formatToParts(new Date()).forEach(function(v){p[v.type]=v.value;});
    return p.year+"-"+p.month+"-"+p.day;
  }
  function manualPeriod(){
    var today=spToday(), end=to||today;
    // Use the canonical start from netlify/lib/admin.mjs when the overview is down.
    if(period==="all")return {from:today<"2026-10-11"?today:"2026-10-11",to:today,range:period};
    if(period==="yesterday")end=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
    var n=period==="30d"?30:period==="7d"?7:1;
    return {from:from || new Date(Date.parse(end)-(n-1)*86400000).toISOString().slice(0,10),to:end,range:period};
  }
  function loadAds(force){
    if(!suite || !ready || current!=="badscandal" || !report || !window.HQReport || !window.HQ || (loading && !force))return;
    var req=++adsTicket, query=new URLSearchParams({range:period,view:"ads"});
    var sample=window.HQ.sample?"&sample=1":"";
    if(from && to){query.set("from",from);query.set("to",to);}
    if(window.HQTraffic)window.HQTraffic.load(query,force);
    var currentLabel=query.toString();
    if(label!==currentLabel)report.innerHTML="";
    status.textContent=label===currentLabel?"Refreshing reports…":"Loading reports…";
    report.setAttribute("aria-busy","true");loading=true;
    function ask(path){
      return window.HQ.getJSON(path+sample).then(function(r){
        if(req!==adsTicket)return null;
        if(r && (r.s===401 || r.s===403)){if(window.HQ.authFail)window.HQ.authFail(r);return null;}
        return r && r.s===200 && r.j || null;
      },function(){return null;});
    }
    Promise.all([ask("/api/admin/overview?"+query),ask("/api/hq/data?view=ads")]).then(function(values){
      if(req!==adsTicket || !ready || current!=="badscandal")return;
      var overview=values[0],sheet=values[1];
      if(window.HQTraffic)window.HQTraffic.compare(overview);
      if(!overview || !overview.from || !overview.to)overview=manualPeriod();
      var model=window.HQReport.ads(overview,sheet);
      var open=[].slice.call(report.querySelectorAll("details[open]")).map(function(d){return d.querySelector("summary span").textContent;});
      var html=window.HQReport.adsHtml(model,period);
      if(label!==currentLabel || !report.childElementCount || report._previous!==html){
        report.innerHTML=html;report._previous=html;
        if(label===currentLabel)[].forEach.call(report.querySelectorAll("details"),function(d){
          if(open.indexOf(d.querySelector("summary span").textContent)>=0)d.open=true;
        });
      }
      label=currentLabel;status.textContent="";
    }).catch(function(){
      if(req===adsTicket)status.innerHTML='Reports unavailable. <button class="copybtn" type="button" data-ads-retry>Try again</button>';
    }).finally(function(){
      if(req===adsTicket){report.removeAttribute("aria-busy");loading=false;}
    });
  }
  if(suite && select && dates){
    select.addEventListener("change",function(){
      dateError.textContent="";
      dates.hidden=select.value!=="custom";
      if(!dates.hidden){
        var today=spToday(), a=dates.elements.from, b=dates.elements.to;
        a.max=b.max=today;a.value=from||today.slice(0,8)+"01";b.value=to||today;
        a.focus({preventScroll:true});return;
      }
      period=select.value;from=to="";loadAds(true);
    });
    dates.addEventListener("submit",function(ev){
      ev.preventDefault();
      var a=dates.elements.from.value,b=dates.elements.to.value;
      if(!a || !b || a>b || b>spToday()){dateError.textContent="Start on or before the end date. Choose today or earlier.";return;}
      // resolveRange caps custom reads at 120 days. Never show a truncated total.
      if((Date.parse(b)-Date.parse(a))/86400000>=120){
        dateError.textContent="Choose up to 120 days or select All time.";return;
      }
      dateError.textContent="";period="custom";from=a;to=b;loadAds(true);
    });
    document.addEventListener("click",function(e){
      if(!e.target)return;
      if(e.target.closest && e.target.closest("[data-jump-spend]")){
        var heading=$("spendHeading");
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:"start"});
        return;
      }
      if(e.target.closest && e.target.closest("[data-ads-retry]"))loadAds(true);
      if(e.target.closest && e.target.closest("[data-hqads]")){select.focus({preventScroll:true});window.scrollTo(0,0);}
    });
  }
  document.addEventListener("hq:login",function(){
    ready=false;failed=false;invalidate();leaveAds(true);last=null;label="";
    if(report){report.innerHTML="";report._previous="";}
    if(status)status.textContent="";
    if(dateError)dateError.textContent="";
    if($("editsBody"))$("editsBody").innerHTML="";
  });
  document.addEventListener("hq:refreshed",function(e){
    var detail=e && e.detail || {};
    if(suite && !detail.loggedIn)return;
    if(!ready){ready=true;announce();}
    if(current==="badscandal"){loadAds(false);return;}
    if(!detail.startedAt || askedAt<detail.startedAt)stale=true;
    need();
  });
  try{saved=localStorage.getItem(KEY)||"";}catch(e){}
  apply(destination(saved),true,!!(window.HQShell && window.HQShell.linked));
  if(window.addEventListener)window.addEventListener("hashchange",function(){apply(destination(sel));});
})();
