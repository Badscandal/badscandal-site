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

export function adsView({range,from,to,generated,spend,sample}) {
  const data=spend?.error ? {connected:!!spend.connected,unavailable:true} :
    !spend?.connected ? {connected:false} : {
      connected:true, currency:spend.currency, total:spend.total, unmatched:spend.unmatched, fetched:spend.fetched,
      ads:(spend.ads||[]).map(({ad,song,spend,taps})=>({ad,song,spend,taps})),
      songs:(spend.songs||[]).map(({title,spend,taps})=>({title,spend,taps})),
      campaigns:(spend.campaigns||[]).map(({name,currency,spend,impressions,linkClicks,lpv})=>
        ({name,currency,spend,impressions,linkClicks,lpv}))
    };
  return {range,from,to,generated,spend:data,sample};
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
      gaps:cap.notRead?.length || 0,status:cap.status,stop:cap.stop,warn:cap.warn}
  }};
}
