/* HQ reporting. No credentials, writes, posting logic or account changes.
   Farm uses Dublin calendar days. Ads follow the source report's São Paulo dates. */
(function () {
  "use strict";
  var PLAT = {tiktok:"TikTok",instagram:"Instagram",youtube:"YouTube"};
  var DAY = 86400000;
  var fmt = new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Dublin",year:"numeric",month:"2-digit",day:"2-digit"});
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
  function ieDay(t) {
    var p={};fmt.formatToParts(t).forEach(function(v){p[v.type]=v.value;});
    return p.year+"-"+p.month+"-"+p.day;
  }
  function shift(day,n){return new Date(Date.parse(day+"T12:00:00Z")+n*DAY).toISOString().slice(0,10);}
  function dateWord(d) {
    return d ? new Date(d+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"}) : "";
  }
  function span(a,b){
    var years=a && b && a.slice(0,4)!==b.slice(0,4);
    return dateWord(a)+(years?" "+a.slice(0,4):"")+(a!==b?" – "+dateWord(b):"")+(years?" "+b.slice(0,4):"");
  }
  function count(n){return n==null ? "—" : n.toLocaleString("en-IE");}
  function measured(n){return Number.isSafeInteger(n) && n>=0;}
  function canonical(id){return String(id||"").trim().toLowerCase().replace(":@",":");}
  function keysFor(p,id) {
    var u=String(p.postUrl || (p.yt && p.yt.url) || "").split(/[?#]/)[0].replace(/\/$/,"");
    if (p.yt) {
      var m=String(p.yt.url || "").match(/(?:youtu\.be\/|youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=|embed\/))([\w-]{11})(?:[?&#/]|$)/i);
      u=m ? m[1] : p.yt.url;
    }
    return [p.id && "id:"+p.id, u && "url:"+u, !p.id && !u && p.edit && "edit:"+p.edit+":"+p.at]
      .filter(Boolean).map(function(k){return id+"|"+k;});
  }
  // An account's comparable readings include gains on older work too. A missing
  // Sunday or a shrinking profile grid cannot justify counting a lifetime total.
  function gain(row, readings, from, to) {
    var sunday=shift(from,-1), values=Object.create(null);
    (readings && Array.isArray(readings.series)?readings.series:[]).forEach(function(x){
      if(x && x.comparable!==false && measured(x.views) && x.day>=sunday && x.day<=to) values[x.day]=x.views;
    });
    var days=Object.keys(values).sort(), a=days[0], b=days[days.length-1];
    var reset=days.some(function(d,i){return i>0 && values[d]<values[days[i-1]];});
    if(days.length>=2 && b>=from && !reset){
      row.views=values[b]-values[a];
      row.partial=a!==sunday || b!==to;
      row.source=(a===sunday?"Since Sunday":"From "+dateWord(a))+" · "+(b===to?"read today":"to "+dateWord(b));
    } else if(row.measured) {
      // Only a post first published this week can safely contribute its own
      // count. Never add it on top of a change in the account's total.
      row.views=row.newViews;
      row.partial=true;
      row.source="New posts only · "+row.measured+" of "+row.posts+" measured";
    } else {
      row.views=null;row.partial=true;
      row.source=days.length>=2?"View count changed · awaiting comparable readings":"Awaiting view counts";
    }
  }
  function rollup(rows) {
    return rows.reduce(function(s,r){
      s.posts+=r.posts;s.reported+=r.reported;
      if(r.views!=null)s.views=(s.views || 0)+r.views;
      if(r.partial)s.partial=true;
      return s;
    },{posts:0,reported:0,views:null,partial:false});
  }
  function week(f, roster) {
    if(!f || f.error || !Array.isArray(f.schedule))return null;
    var now=Number(f.now)||Date.now(),to=ieDay(now),from=shift(to,-((new Date(to+"T12:00:00Z").getUTCDay()+6)%7));
    var all=new Map(), seen=new Set(), yt=f.youtube || {}, totals=(f.totals||{}).accounts||{};
    var youtubeMissing=!!yt.error || !Array.isArray(yt.rows);
    function account(acc){
      if(!acc || acc.retired || acc.tracked || acc.neverFarm || acc.enabled===false)return;
      var id=canonical(acc.id), pl=id.split(":")[0];
      if(!Object.prototype.hasOwnProperty.call(PLAT,pl) || id.indexOf(":")<0 || all.has(id))return;
      all.set(id,{id:id,handle:String(acc.handle||id.slice(id.indexOf(":")+1)).replace(/^@/,""),platform:pl,
        posts:0,reported:0,newViews:0,measured:0,views:null,partial:false});
    }
    (f.accounts||[]).forEach(account);
    (yt.channels||[]).forEach(account);
    (roster||[]).filter(function(a){return a && (a.farm || a.platform==="youtube" || !a.page);}).forEach(account);
    f.schedule.concat(youtubeMissing?[]:yt.rows).forEach(function(p){
      if(!p || p.removed || !/^(post|youtube)$/.test(p.kind) || !/^(posted|verified)$/.test(p.status))return;
      var id=canonical(p.account), y=p.yt || {}, youtube=p.kind==="youtube";
      if(youtube !== (id.indexOf("youtube:")===0))return;
      if(youtube && (y.publicCheck!=="confirmed" || !y.url || y.review))return;
      if(!youtube && (p.verified==="not_visible" || p.verified==="unknown"))return;
      var stamp=Number(youtube?y.publishedAt || p.at:p.postedAt || p.ranAt || p.at);
      if(!Number.isFinite(stamp) || stamp<=0 || stamp>now || ieDay(stamp)<from)return;
      var keys=keysFor(p,id);
      if(!keys.length || keys.some(function(k){return seen.has(k);}))return;
      // Historical schedule rows can outlive an account or channel pairing.
      var r=all.get(id);
      if(!r || (youtube && youtubeMissing))return;
      keys.forEach(function(k){seen.add(k);});
      r.posts++;
      if(!youtube && p.status!=="verified" && p.verified!=="verified")r.reported++;
      var st=(youtube?y.stats:p.stats)||{}, at=st.readAt || st.at;
      if(measured(st.views) && (!at || (at>=stamp && at<=now))){r.measured++;r.newViews+=st.views;}
    });
    var rows=Array.from(all.values());
    rows.forEach(function(row){
      row.missing=row.platform==="youtube" && youtubeMissing;
      gain(row,totals[row.id],from,to);
    });
    var platforms=Object.keys(PLAT).map(function(pl){
      var list=rows.filter(function(a){return a.platform===pl;}).sort(function(a,b){
        return b.posts-a.posts || (b.views||0)-(a.views||0) || a.handle.localeCompare(b.handle);
      });
      return Object.assign(rollup(list),{platform:pl,rows:list,missing:pl==="youtube" && youtubeMissing});
    });
    var w=Object.assign(rollup(rows),{from:from,to:to,platforms:platforms,accounts:rows.length,postsPartial:youtubeMissing});
    if(youtubeMissing)w.partial=true;
    return w;
  }
  var caret='<svg class="report-caret" aria-hidden="true" viewBox="0 0 20 20"><path d="m6 8 4 4 4-4"/></svg>';
  function weekHtml(w, ui) {
    if(!w)return '<section class="wscard week-card" role="status">Checking this week’s results…</section>';
    ui=ui||{};
    function values(r) {
      return '<b><span class="sr">Posts </span>'+ (r.missing?"—":count(r.posts))+'</b><b><span class="sr">Views gained </span>'+count(r.views)+'</b>';
    }
    return '<details class="week-card" data-week-total'+(ui.open?' open':'')+'><summary>'+
      '<span class="week-top"><strong>This week</strong><span>'+span(w.from,w.to)+' · Dublin</span>'+caret+'</span>'+
      '<span class="week-stats"><span>Posts<strong>'+count(w.posts)+'</strong><small>'+
      (w.postsPartial?"YouTube unavailable":w.reported?count(w.reported)+" reported by phone":"Across the farm")+
      '</small></span><span>Views gained<strong>'+count(w.views)+'</strong><small>'+
      (w.views==null?"Awaiting readings":w.partial?"Partial view data":"All accounts")+
      '</small></span></span><span class="week-toggle"><span class="week-more">View by platform</span><span class="week-less">Hide platforms</span></span></summary>'+
      '<div class="week-detail"><div class="week-row week-cols" aria-hidden="true"><span>Platform</span><span>Posts</span><span>Views gained</span></div>'+
      w.platforms.map(function(p){
        return '<details data-week-platform="'+p.platform+'"'+(ui.platforms && ui.platforms[p.platform]?' open':'')+'><summary class="week-row">'+
          '<span class="week-name"><i class="week-dot pl-'+p.platform+'"></i>'+PLAT[p.platform]+caret+'</span>'+values(p)+'</summary>'+
          (p.missing?'<p class="week-note">YouTube results unavailable.</p>':'')+
          (p.rows.length?p.rows.map(function(r){
            return '<div class="week-row week-account"><span>@'+esc(r.handle)+'</span>'+values(r)+'<small>'+esc(r.source)+
              (r.reported?' · '+r.reported+' reported by phone':'')+'</small></div>';
          }).join(""):p.missing?"":'<p class="week-note">No accounts this week.</p>')+'</details>';
      }).join("")+'<p class="week-note">Each platform post counts once. Phone reports and confirmed public Shorts count from Monday. Views use changes in account totals. Where those are unavailable, only measured views on new posts count. A dash means no reading yet.</p></div></details>';
  }

  var ranges={"today":"Today","yesterday":"Yesterday","7d":"Last 7 days","30d":"Last 30 days","all":"All time","custom":"Custom dates"};
  function money(n,c) {
    if(!Number.isFinite(n))return "—";
    return c+" "+n.toLocaleString("en-IE",{minimumFractionDigits:2,maximumFractionDigits:2});
  }
  function amounts(bag){
    return Object.keys(bag).sort().map(function(c){return '<span>'+esc(money(bag[c],c))+'</span>';}).join("") || "—";
  }
  function platformName(row) {
    var name=String(row.platform || "").trim();
    if(row.meta || /^(meta|facebook|instagram|fb|ig)\b/i.test(name))return "Meta";
    if(/^(google|adwords|youtube)\b/i.test(name))return "Google";
    if(/^tik\s*tok\b/i.test(name))return "TikTok";
    return name || "Other";
  }
  function songKey(title){
    return window.HQLib && window.HQLib.titleKey ? window.HQLib.titleKey(title) : String(title || "").trim().toLowerCase();
  }
  function ads(overview, sheet) {
    var o=overview||{}, s=o.spend||{}, from=o.from,to=o.to;
    var tracker=sheet && sheet.connected && sheet.money, cap=tracker && tracker.cap;
    var direct=!!(s.connected && !s.error && !s.unavailable && Number.isFinite(s.total) && s.total>=0);
    var total=Object.create(null), platforms=new Map(), songs=new Map();
    var partial=!direct || !tracker || sheet.partial || !Array.isArray(tracker.rows) || !!(cap && cap.gaps);
    function add(bag,c,n){
      if(!/^[A-Z]{3}$/.test(c) || !Number.isFinite(n)){partial=true;return;}
      bag[c]=Math.round(((bag[c]||0)+n)*100)/100;
    }
    function bucket(map,name){
      if(!map.has(name))map.set(name,{name:name,total:Object.create(null),lines:[],source:"tracker",last:""});
      return map.get(name);
    }
    function spend(label,c,n,d,source){
      if(!/^[A-Z]{3}$/.test(c) || !Number.isFinite(n)){partial=true;return;}
      var p=bucket(platforms,label);add(p.total,c,n);add(total,c,n);p.source=source;
      if(d && d>p.last)p.last=d;
    }
    var pages=new Map();
    (o.pages||[]).forEach(function(page){
      pages.set(songKey(page.title),page);
      if(page.id)pages.set(songKey(page.id),page);
    });
    function part(title,pl,c,n,taps){
      var page=pages.get(songKey(title));
      var song=bucket(songs,page ? page.title : String(title || "").trim() || "Unassigned");
      if(page && measured(page.taps))song.taps=page.taps;
      add(song.total,c,n);
      var line=song.lines.find(function(x){return x.label===pl && x.currency===c;});
      if(!line){line={label:pl,currency:c,spend:0,taps:null};song.lines.push(line);}
      line.spend=Math.round((line.spend+n)*100)/100;
      if(measured(taps)){
        line.taps=taps;
        if(!measured(song.taps))song.taps=taps;
      }
    }
    if(direct){
      var c=String(s.currency || "").toUpperCase();
      if(c || s.total)spend("Meta",c,s.total,to,"direct");
      else bucket(platforms,"Meta").source="direct";
      (s.songs||[]).forEach(function(v){
        if(v && v.title && v.spend>0)part(v.title,"Meta",c,v.spend,v.taps);
      });
      if(s.unmatched>0)part("Unassigned","Meta",c,s.unmatched);
    }
    if(tracker && Array.isArray(tracker.rows) && from && to)tracker.rows.forEach(function(r){
      if(!r || !r.d || r.d<from || r.d>to)return;
      var name=platformName(r);
      // The direct account read already includes all these Meta rows.
      if(direct && name==="Meta")return;
      if(!Number.isFinite(r.amount) || !/^[A-Za-z]{3}$/.test(r.currency||"")){partial=true;return;}
      var cur=r.currency.toUpperCase();
      spend(name,cur,r.amount,r.d,"tracker");
      if(r.amount)part(r.song,name,cur,r.amount);
    });
    function order(a,b){
      var ca=Object.keys(a.total).sort()[0]||"",cb=Object.keys(b.total).sort()[0]||"";
      return ca.localeCompare(cb) || (b.total[cb]||0)-(a.total[ca]||0) || a.name.localeCompare(b.name);
    }
    var sorted=Array.from(platforms.values()).sort(function(a,b){
      return a.source!==b.source ? a.source==="direct"?-1:1 : order(a,b);
    });
    return {from:from,to:to,partial:partial,direct:direct,tracker:!!(tracker && Array.isArray(tracker.rows)),trackerPartial:!!(sheet && sheet.partial),platforms:sorted,total:total,cap:cap,through:sheet && sheet.today,
      campaigns:direct?s.campaigns||[]:[],ads:direct?s.ads||[]:[],songs:Array.from(songs.values()).sort(order),
      metaCur:direct?s.currency:"",fetched:direct?s.fetched:""};
  }
  function budget(c,today,partial) {
    if(!c || !(c.amount>0) || !c.month || !/^[A-Z]{3}$/.test(c.currency))return "";
    var valid=Number.isFinite(c.spent) && !c.missingRate && c.lastDay && c.lastDay.slice(0,7)===c.month;
    var name=new Date(c.month+"-15T12:00Z").toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"});
    var pct=valid ? Math.min(100,Math.max(0,c.spent/c.amount*100)):null;
    var gaps=c.gaps || partial || (today && c.lastDay && c.lastDay<shift(today,-1));
    var override=c.status==="lukes_call", notes=[];
    if(valid){
      notes.push((gaps?"Partial reports · ":c.estimated?"Estimated · ":"")+"Through "+dateWord(c.lastDay)+" · "+
        (Math.round(c.spent/c.amount*1000)/10)+"% used");
      if(!gaps){
        if(c.spent>c.amount)notes.push(money(c.spent-c.amount,c.currency)+" over budget");
        else notes.push(money(c.amount-c.spent,c.currency)+" left");
        if(c.perDay>0){
          var pace=money(c.perDay,c.currency)+" a day over the last three days";
          if(c.stopDay && !override)pace+=" · Stop level around "+dateWord(c.month+"-"+String(c.stopDay).padStart(2,"0"));
          notes.push(pace);
        }
      }
    }else notes.push("Awaiting current spending reports");
    if(override)notes.push("Reporting only this month");
    else {
      if(c.warn>0 && c.warn<c.amount)notes.push("Warning at "+money(c.warn,c.currency));
      if(c.stop>0 && c.stop<c.amount)notes.push("Stop at "+money(c.stop,c.currency));
    }
    return '<section class="spend-budget"><h2>'+esc(name)+' budget</h2>'+
      '<div class="spend-budget-n">'+(valid?esc(money(c.spent,c.currency))+" <small>of "+esc(money(c.amount,c.currency))+"</small>":esc(money(c.amount,c.currency)))+'</div>'+
      (valid?'<progress class="'+(/^(warn|stop|over)$/.test(c.status)?"caution":"")+'" aria-label="Monthly budget used" max="100" value="'+pct+'"></progress>':'')+
      '<p>'+esc(notes.join(" · "))+'</p></section>';
  }
  function adsHtml(a,range) {
    function item(label,value,extra){return '<li><span>'+esc(label)+(extra?'<small>'+esc(extra)+'</small>':'')+'</span><b>'+esc(value)+'</b></li>';}
    function section(title,list,desc,kind){
      return list.length?'<section class="spend-surface spend-'+kind+'"><div class="spend-subhead"><h2>'+title+'</h2><span>'+esc(desc)+'</span></div>'+list.join("")+'</section>':"";
    }
    var campaigns=a.campaigns.map(function(v,i){
      return '<details data-ad-row="campaign-'+i+'"><summary><span>'+esc(v.name)+'</span><b>'+esc(money(v.spend,v.currency))+'</b>'+caret+'</summary>'+
        '<ul>'+item("Impressions",count(v.impressions))+item("Link clicks",count(v.linkClicks))+item("Landing page views",count(v.lpv))+
        (v.linkClicks>0?item("Cost per link click",money(v.spend/v.linkClicks,v.currency)):"")+'</ul></details>';
    });
    var songs=a.songs.map(function(v,i){
      var list=v.lines.map(function(line){
        return item(line.label,money(line.spend,line.currency));
      });
      if(measured(v.taps))list.push(item("Spotify taps by people",count(v.taps)));
      // As on Pages, cost per tap uses only directly reported Meta spend,
      // never a mixture of native currencies or estimated tracker totals.
      var meta=v.lines.find(function(line){return line.label==="Meta" && line.taps>0 && line.spend>0;});
      if(meta)list.push(item("Meta cost per tap",money(meta.spend/meta.taps,meta.currency)));
      var ads=a.ads.filter(function(ad){return songKey(ad.song)===songKey(v.name);}).map(function(ad){
        return item(ad.ad || "Untitled ad",money(ad.spend,a.metaCur),ad.taps==null?"":count(ad.taps)+" attributed taps");
      });
      return '<details data-ad-row="song-'+i+'"><summary><span>'+esc(v.name)+'</span><b>'+amounts(v.total)+'</b>'+caret+'</summary>'+
        '<ul>'+list.join("")+'</ul>'+(ads.length?'<h3>Meta ads</h3><ul>'+ads.join("")+'</ul>':'')+'</details>';
    });
    var plats=a.platforms.map(function(p){
      var direct=p.source==="direct", label=direct?"Direct from Meta":"Tracker · "+dateWord(p.last);
      var hint=direct?"Facebook and Instagram":p.last && p.last<a.to?"Last reported "+dateWord(p.last):"Recorded spend";
      return '<li><span><b>'+esc(p.name)+'</b><small>'+esc(label)+'</small></span><strong title="'+esc(hint)+'">'+
        (direct && !Object.keys(p.total).length?"No spend":amounts(p.total))+'</strong></li>';
    });
    return '<div class="spend-frame">'+
      '<div class="spend-lead"><section><div class="spend-label">Total spend</div><div class="spend-amount">'+amounts(a.total)+'</div><p>'+
      esc(span(a.from,a.to))+' · São Paulo'+(a.partial?' · Partial reports':'')+'</p></section>'+budget(a.cap,a.through,a.trackerPartial)+'</div>'+
      (a.partial ? '<p class="spend-note" role="status">'+(!a.direct?'Meta direct reporting unavailable. ':'')+
        (!a.tracker?'Tracker unavailable. ':a.trackerPartial?'Some tracker rows could not be read. ':a.cap && a.cap.gaps?'Some tracker days are missing. ':'')+
        (plats.length?'Only reported amounts are included.':'No spend reported for this period.')+
        ' <button type="button" class="fm-text" data-ads-retry>Refresh reports</button></p>':'')+
      '<section class="spend-surface spend-sources"><div class="spend-subhead"><h2>Platforms</h2><span>'+esc(ranges[range]||"Selected dates")+'</span></div>'+
      (plats.length?'<ul>'+plats.join("")+'</ul>':'<p class="spend-empty">No reports available.</p>')+'</section>'+
      '<div class="spend-lists">'+section("Campaigns",campaigns,"Meta","campaigns")+section("Spend by song",songs,"All platforms","songs")+'</div>'+
      '</div>';
  }

  window.HQReport={week:week,weekHtml:weekHtml,ads:ads,adsHtml:adsHtml,ranges:ranges};
})();
