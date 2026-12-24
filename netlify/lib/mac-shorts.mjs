/* One entry per opted-in page. The take time prevents accidental backfills.
   A release keeps its assigned owner even if the configuration changes. */
import {hasShort,shortStatus} from "./posts.mjs";
import * as B from "./banks.mjs";
import * as R from "./yt-release.mjs";
export function routeFor(rec, page, routes = process.env.MAC_SHORTS_ROUTES, posts = []) {
  if (B.youtubeOnPhone(page)) return null;   // the phone uploads this channel: never the Mac too, whatever else is set
  const entry = page.studioRoute || (routes && JSON.parse(routes)[page.id]);
  if (!entry) return null;
  // Some older page snapshots record only Instagram and YouTube even though
  // the phone now posts TikTok. Only a paired phone booking can qualify.
  const required=B.required(B.rowOfRecord(rec),page);
  if (!required.includes("tiktok")) {
    if (!page.studioRoute?.phoneSource || !page.tiktok || !required.includes("youtube")) return null;
    const matched=posts.some(p=>p.page===page.id && p.platform==="tiktok" && p.account===entry.account &&
      p.edit===rec.name && p.status!=="cancelled" && p.createdAt>=rec.taken.at);
    if (!matched && !entry.bookings?.[rec.name] && rec.name!=="preview") return null;
  }
  const since = Date.parse(entry.since);
  if (!Number.isFinite(since) || !/Z$/.test(entry.since) || !/^UC[\w-]{22}$/.test(entry.channelId) ||
      !/^tiktok:[\w.]+$/.test(entry.account) || !["private","public"].includes(entry.privacy))
    throw new Error("Check the Mac Shorts route");
  if (!Number.isFinite(rec.taken.at)) return null;
  // A pre-existing booking requires an explicit edit + post + digest, and a
  // TikTok confirmation after cutover. Never migrate an entire old queue.
  if (rec.taken.at < since) {
    const booked = entry.bookings?.[rec.name];
    if (!booked || !/^s[a-z0-9]{2,40}$/.test(booked.post) ||
        !/^[a-f0-9]{64}$/.test(booked.sha256) || booked.sha256 !== rec.sha256) return null;
    return { channelId:entry.channelId, account:entry.account, privacy:entry.privacy, since, booking:booked.post };
  }
  return { channelId: entry.channelId, account: entry.account, privacy: entry.privacy, since };
}
export function eventFor(rec, page, posts, route, now) {
  const access = B.accessOf(page, "youtube");
  if (page.studioRoute && (page.studioRoute.paused || page.studioRoute.handle!==page.youtube)) return null;
  if (!route || access.state !== "ok" || route.channelId !== access.channelId) return null;
  const events = posts.filter(p => p.page === page.id && p.edit === rec.name && p.account === route.account &&
    p.platform === "tiktok" && p.status !== "cancelled" && Number(p.createdAt) >= Number(rec.taken.at));
  if (events.length !== 1) return null;
  const p = events[0], at = Number(p.postedAt);
  const pair=p.youtubePair;
  if(pair && (pair.page!==page.id || pair.handle!==page.youtube || pair.channelId!==route.channelId ||
      pair.source!==p.account || !["reported","verified"].includes(p.verified)))return null;
  if (route.booking ? (p.id !== route.booking || at < route.since) : Number(p.createdAt) < route.since) return null;
  if (!p.id || !["posted","verified"].includes(p.status) || !["pending","reported","verified",undefined,""].includes(p.verified) ||
      !(at >= Number(p.createdAt) && at <= now) || !String(p.caption || "").trim() ||
      !/^[a-f0-9]{64}$/.test(rec.sha256) || !Number.isSafeInteger(rec.size) || rec.size < 1 || !Number.isSafeInteger(rec.chunks) || rec.chunks < 1) return null;
  if(rec.youtubeFile || pair?.shortHash || (rec.own && shortStatus(rec)!=="original")){
    if(!hasShort(rec)||!pair||pair.shortHash!==rec.youtubeFile.sha256)return null;
    const {sha256,size,chunks}=rec.youtubeFile;
    return {...route,post:p.id,at,sha256,caption:p.caption,size,chunks,source:{sha256:rec.sha256,size:rec.size}};
  }
  return { ...route, post: p.id, at, sha256: rec.sha256, caption: p.caption, size: rec.size, chunks: rec.chunks };
}
export function eligible(x, now, rows, releases) {
  const others = rows.filter(r => r.platform === "youtube" && r.result === "uploaded");
  const liveAt = r => r.goesLive ? Date.parse(r.goesLive) : Number(r.at);
  return R.inWindow(now) && R.isDue(x, now) &&
    !others.some(r => r.edit === x.edit && r.page === x.page || Math.abs(liveAt(r) - now) < R.GAP_MS) &&
    others.filter(r => r.page === x.page && R.ieDay(liveAt(r)) === R.ieDay(now)).length < R.DAY_MAX &&
    !releases.some(y => y.id !== x.id && !y.doneAt && (y.claimedAt && !y.blocked ||
      (y.pushes || []).some(p => now - p.at < R.GAP_MS) ||
      y.releaseAt > now && y.releaseAt - now < R.GAP_MS));
}
