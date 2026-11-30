/* Made-up visit keys for the range tests (30 Nov 2026): a few weeks on three pages, with everything that makes
   adding days up hard: people who come back on other days, reloads within 30 minutes, visits that run across
   São Paulo's midnight (a reload either side of it, a page opened before it and tapped after it), bots, loads
   nobody touched, taps whose page view was never recorded, two browsers ids on one page load, and many places
   and sources with the same count (so the order of equal rows shows). Seeded: the same keys on every run.
   Nothing here is real. */
import { eventKey } from "../../netlify/lib/stats.mjs";

export function rng(seed) { let r = seed % 2147483647 || 7; return () => (r = (r * 16807) % 2147483647) / 2147483647; }

/* o: { now, days, perDay, pages, seed } -> [key, …] (unique moments, oldest first) */
export function madeUpVisits(o) {
  const rnd = rng(o.seed || 42), keys = [], pages = o.pages, used = new Set();
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const moment = (ts) => { let t = Math.floor(ts); while (used.has(t)) t++; used.add(t); return t; };
  const cities = [["br", "sao-paulo"], ["br", "recife"], ["br", "manaus"], ["pt", "lisboa"], ["pt", "porto"], ["ie", "dublin"], ["us", "ashburn"], ["us", "-"]];
  const srcs = ["meta", "ig", "direct", "tiktok"], refs = ["-", "instagram.com", "l.facebook.com", "linktr.ee", "t.co"], ads = ["made-up-ad-0", "made-up-ad-1", "made-up-ad-2", ""];
  let n = 0;
  /* one page load: a view and, by chance, a touch, a consent answer and a tap. at: its first moment. */
  const load = (page, visitor, at, f = {}) => {
    const pv = "p" + (n++).toString(36), place = f.place || pick(cities), src = f.src || pick(srcs), ad = src === "meta" ? pick(ads) : "";
    const base = { page, src, country: place[0], city: place[1], visitor, pv, content: ad, campaign: ad ? "made-up" : "", device: rnd() < 0.8 ? "phone" : "tablet", os: pick(["ios", "android"]), browser: "safari",
      app: pick(["instagram", "-", "tiktok"]), ref: pick(refs), ret: rnd() < 0.2 ? 1 : 0, bot: f.bot || "-", fb: src === "meta" && rnd() < 0.5 ? 1 : 0 };
    if (!f.noView) keys.push(eventKey({ ...base, type: "view", ms: Math.round(80 + rnd() * 900) }, moment(at), "v" + n));
    if (f.touch !== false && (f.touch || rnd() < 0.75)) keys.push(eventKey({ ...base, type: "act", target: "touch" }, moment(at + (f.touchAfter || 800)), "a" + n));
    if (rnd() < 0.15) keys.push(eventKey({ ...base, type: "consent", target: rnd() < 0.6 ? "yes" : "no" }, moment(at + 1500), "k" + n));
    if (f.tap || (f.tap !== false && rnd() < 0.35)) keys.push(eventKey({ ...base, visitor: f.tapAs || visitor, type: "click", target: page === "home" ? pick(["spotify", "instagram", "youtube"]) : "spotify", ms: 2500, meta: rnd() < 0.7 ? 1 : 0 }, moment(at + (f.tapAfter || 2500)), "c" + n));
  };
  const who = () => "v" + String(1000 + Math.floor(rnd() * (o.people || 70)));
  for (let d = 0; d < o.days; d++) {
    /* this day's São Paulo midnight (03:00 UTC), counted back from now's own day */
    const midnight = Date.parse(new Date(o.now - d * 86400000).toISOString().slice(0, 10) + "T03:00:00Z");
    for (let i = 0; i < o.perDay; i++) {
      const page = pick(pages), v = who(), at = midnight - rnd() * 86400000;
      if (at > o.now - 60000) continue;
      const kind = rnd();
      if (kind < 0.08) load(page, "b" + i, at, { bot: pick(["dc-meta", "ua", "headless"]), touch: false, tap: false });
      else if (kind < 0.16) load(page, v, at, { touch: false, tap: false });                 /* looked, never touched */
      else if (kind < 0.2) load(page, v, at, { noView: true, tap: true, touch: false });      /* a tap with no view recorded */
      else if (kind < 0.23) load(page, v, at, { tap: true, tapAs: who() });                   /* two ids on one page load */
      else { load(page, v, at); if (rnd() < 0.3) load(page, v, at + 60000 + rnd() * 20 * 60000); } /* and a reload */
    }
    if (midnight > o.now - 120000) continue;
    /* across this midnight: a reload either side of it, and a page opened before it, touched and tapped after it */
    for (let i = 0; i < 4; i++) {
      const page = pick(pages), v = who(), before = midnight - (1 + rnd() * 12) * 60000;
      load(page, v, before, { tap: rnd() < 0.5 });
      load(page, v, midnight + (1 + rnd() * 12) * 60000, { tap: rnd() < 0.5 });
      load(pick(pages), who(), midnight - (5 + rnd() * 50) * 1000, { touch: true, touchAfter: 70000 + rnd() * 60000, tap: true, tapAfter: 140000 + rnd() * 3600000 });
    }
  }
  return keys.sort((a, b) => parseInt(a.split("/")[8], 10) - parseInt(b.split("/")[8], 10));
}
