/* Read-only projections for HQ Ads. Call only after the normal admin checks.
   Don't return artist, team, connector notes or error details to this screen. */
export function campaigns(rows) {
  const groups = new Map();
  for (const r of rows) {
    const name=String(r.campaign || "").trim() || "Unassigned campaign";
    const currency=String(r.currency || "").toUpperCase();
    const key=JSON.stringify([name,currency]);
    if (!groups.has(key)) groups.set(key,{name,currency,spend:0,impressions:0,linkClicks:0,lpv:0});
    const group=groups.get(key);
    group.spend+=Math.round(r.spend*100);
    // Daily reach overlaps between ads and dates. Never add it up as people.
    for (const k of ["impressions","linkClicks","lpv"]) {
      if (group[k] == null || !Number.isSafeInteger(r[k]) || r[k]<0) group[k]=null;
      else group[k]+=r[k];
    }
  }
  return Array.from(groups.values(),g=>({...g,spend:g.spend/100}))
    .sort((a,b)=>a.currency.localeCompare(b.currency)||b.spend-a.spend);
}

export function adsView({range,from,to,generated,spend,sample,songs}) {
  const data=spend?.error ? {connected:!!spend.connected,unavailable:true} :
    !spend?.connected ? {connected:false} : {
      connected:true, currency:spend.currency, total:spend.total, unmatched:spend.unmatched, fetched:spend.fetched,
      ads:(spend.ads||[]).map(({ad,song,spend,taps})=>({ad,song,spend,taps})),
      songs:(spend.songs||[]).map(({title,spend,taps})=>({title,spend,taps})),
      campaigns:(spend.campaigns||[]).map(({name,currency,spend,impressions,linkClicks,lpv})=>
        ({name,currency,spend,impressions,linkClicks,lpv}))
    };
  // These are page totals, including songs with no attributed spend.
  const pages=(songs||[]).filter(s=>s && s.id)
    .map(({id,title,visits,people,taps})=>({id,title,visits,people,taps}));
  return {range,from,to,generated,spend:data,sample,pages};
}

export function trackerView(source) {
  const {today,generated,sample}=source;
  const spendError=source.sheetErrors?.Spend;
  if (!source.connected || source.error || !source.money || (spendError && !spendError.readable)) {
    return {connected:false,today,generated,sample};
  }
  const {cap,rows}=source.money;
  return {connected:true,today,generated,sample,partial:!!spendError,money:{
    rows:Array.isArray(rows) ? rows.map(({d,platform,meta,song,amount,currency})=>
      ({d,platform,meta,song,amount,currency})) : null,
    cap:cap && {month:cap.month,currency:cap.currency,amount:cap.amount,spent:cap.spent,
      lastDay:cap.lastDay, estimated:cap.estimated, missingRate:cap.missingRate,
      gaps:cap.notRead?.length || 0,status:cap.status,stop:cap.stop,warn:cap.warn,
      perDay:cap.perDay,stopDay:cap.stopDay}
  }};
}

/* Only the measurements used by the single-page report. Daily/hourly counts,
   rankings and rates already come from dashboard(), including its handling of
   repeat visits and the partial previous day. No account health or raw keys. */
export function trafficView(report) {
  const {link,range,days,from,to,generated,bots,sample,kpis,spark,series,funnel,
    byAd,byCountry,byApp,byDevice,bySource,refs,speed,meta,logTotal,reloads}=report;
  const links=report.links.map(({id,title,cover,date,stores})=>({id,title,cover,date,stores}));
  const log=report.log.map(({time,visitor,returning,reloads,country,city,device,app,
    ad,adKind,adLabel,readyMs,spotify,tapMs,other,meta,bot})=>({
    time,tag:visitor ? visitor.slice(0,4)+"…"+visitor.slice(-2) : "–",
    returning,reloads,country,city,device,app,ad,adKind,adLabel,
    readyMs,spotify,tapMs,other,meta,bot
  }));
  const sp=report.spend;
  const spend=!sp ? null : !sp.connected || sp.error || !sp.song
    ? {connected:!!sp.connected,error:!!(sp.error || sp.connected)}
    : {connected:true,currency:sp.currency,
       song:{spend:sp.song.spend,taps:sp.song.taps,cpt:sp.song.cpt},
       days:(sp.days||[]).map(({d,spend,taps,cpt})=>({d,spend,taps,cpt}))};
  return {link,links,range,days,from,to,generated,bots,sample,kpis,spark,series,funnel,
    byAd,byCountry,byApp,byDevice,bySource,refs,speed,meta,log,logTotal,reloads,spend,
    hidden:{visits:report.hidden.visits}};
}
