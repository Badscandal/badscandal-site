/* Desk push (HQ automation, phase 1).
   Each bot may have one outgoing https address, stored on the desk. Empty means off.
   When a message, a task update, or a card answer for that bot is saved, HQ POSTs a
   short ping. The ping has no message text, no amounts and no address. HQ does not
   invent an address: until Luke pastes one, nothing is sent.
   10 Dec 2026 (Luke): a key may sit beside the address (Luke pastes it; it is never logged and never shown back).
   With a key every ping carries "Authorization: Bearer <key>" and "X-Hub-Signature-256: sha256=<HMAC-SHA256 of the
   exact JSON body with the key>", so the receiving routine can check either. A ping may carry more fields after
   {desk, kind, bot, id, at} (the "upload" push for Laura does: yt-release.mjs); those five never change. */
import { createHmac } from "node:crypto";
import { getAuto } from "./action-cards.mjs";
import { BOTS } from "./offhq.mjs";

export function pingBody({ bot, kind, id, at, extra }) {
  const more = extra && typeof extra === "object" && !Array.isArray(extra) ? extra : {};
  return { ...more, desk: "badscandal", kind, bot, id, at };
}
export const signBody = (key, raw) => "sha256=" + createHmac("sha256", String(key)).update(raw).digest("hex");
export function pingHeaders(key, raw) {
  const h = { "content-type": "application/json" };
  if (key) { h.authorization = "Bearer " + key; h["x-hub-signature-256"] = signBody(key, raw); }
  return h;
}

export async function pingBot(store, now, bot, item, fetchImpl) {
  const name = String(bot || "").trim();
  if (BOTS.closed) return { bot: name, sent: false, off: true };
  if (!name || name === "Luke" || name === "Claude" || name === "HQ") return { bot: name, sent: false, off: true };
  let url = "", key = "";
  try {
    const auto = await getAuto(store);
    const row = auto.webhooks && auto.webhooks[name];
    url = (row && row.url) || "";
    key = (row && row.key) || "";
  } catch {
    return { bot: name, sent: false, off: true };
  }
  if (!url) return { bot: name, sent: false, off: true };
  const body = pingBody({ bot: name, kind: item.kind, id: String(item.id || ""), at: new Date(now).toISOString(), extra: item.extra });
  const raw = JSON.stringify(body);
  const fetchFn = fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") return { bot: name, sent: false, error: "no fetch" };
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 4000);
  try {
    const res = await fetchFn(url, {
      method: "POST",
      redirect: "manual",
      signal: ac.signal,
      headers: pingHeaders(key, raw),
      body: raw,
    });
    if (res.status >= 200 && res.status < 300) return { bot: name, sent: true };
    return { bot: name, sent: false, error: "HTTP " + res.status };
  } catch (e) {
    return { bot: name, sent: false, error: e && e.name === "AbortError" ? "timed out" : "couldn't reach it" };
  } finally {
    clearTimeout(t);
  }
}

/* never throws: a missed ping must not fail the desk write it follows */
export async function pingNames(store, now, names, item, fetchImpl) {
  const out = [];
  const seen = new Set();
  for (const n of names || []) {
    const name = String(n || "").trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    try { out.push(await pingBot(store, now, name, item, fetchImpl)); }
    catch { out.push({ bot: name, sent: false, error: "couldn't reach it" }); }
  }
  return out;
}
