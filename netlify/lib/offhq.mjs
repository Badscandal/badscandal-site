/* What HQ no longer handles (25 Nov 2026). Since 24 Nov 2026 money, Rights and Claude are off HQ, and Ledger and
   Sheet work on badscandal books and report to Alfred. Two rules every part of HQ shares:

   - offHqNames(roster): the bots that are on the roster (their my_day still answers) but are not on Team, are
     never quiet, late, chased or counted, and never put anything on Needs you.
   - moneyText / dropMoneyText: words about income, payments, royalties, Revolut, Wise or PayPal checks, month
     close or Content ID claims. A duty or card line keeps everything else; the sheet itself is not changed.

   Pure, no imports: staff.mjs and hq.mjs both use it. */

/* 22 Dec 2026, Luke: "make sure all the bots are finished in the hq remove anything they could touch". The bots are
   retired. While closed: their key opens nothing (/mcp answers 403), HQ pings none of them, no scheduled job chases,
   messages or reports on them, their open asks are off Luke's list and alerts, and the sheet feed is shut. The farm's
   phones and the Mac use their own worker key and are not bots. A code change, not a setting: nothing on the site or on
   Netlify opens it. Tests of the old tools set BOTS.closed = false for themselves. */
export const BOTS = { closed: true };

/* the default; a roster entry with offHq: true or false (the private seed) overrides it */
export const OFF_HQ_DEFAULT = ["Ledger", "Sheet"];

const low = (s) => String(s == null ? "" : s).trim().toLowerCase();
export function isOffHq(bot) {
  if (!bot || typeof bot !== "object") return false;
  if (typeof bot.offHq === "boolean") return bot.offHq;
  return OFF_HQ_DEFAULT.some((n) => low(n) === low(bot.name));
}
/* lowercase names; with no roster, the default */
export function offHqNames(roster) {
  if (!Array.isArray(roster) || !roster.length) return new Set(OFF_HQ_DEFAULT.map(low));
  return new Set(roster.filter(isOffHq).map((b) => low(b.name)));
}
export const offHqOwner = (name, off) => !!name && (off || new Set(OFF_HQ_DEFAULT.map(low))).has(low(name));

/* a clause about money or Content ID claims. "Ad spend" and the cap are NOT money here: they stay on HQ. */
const MONEY_WORDS = /\bincome\b|\bpayments?\b|\bpayouts?\b|\broyalt\w*|\brevolut\b|\bpaypal\b|\bwise\b|\bstatements?\b|\binvoices?\b|proof of arrival|\bmonth[\s_-]*(?:close|check)\b|\bclose (?:the|a) month\b|\bcontent\s*id\b|\bclaims?\b|\bledger\b.*\bbooks\b/i;
/* an amount in a currency */
const AMOUNT = /\b(?:EUR|USD|GBP|BRL)\s?\d|[€$£]\s?\d/i;
/* ads stay on HQ: a line about ad spend, a campaign, a boost or the cap is never money */
const AD_WORDS = /\bads?\b|\bad spend\b|\bcampaigns?\b|\bboosts?\b|\bbudgets?\b|\bthe cap\b|\bcap\b|\bmeta\b|\btiktok\b|\bgoogle ads\b/i;

export function moneyText(text) {
  const t = String(text == null ? "" : text);
  if (!t.trim()) return false;
  if (MONEY_WORDS.test(t)) return !AD_WORDS.test(t) || /\bincome\b|\broyalt|\brevolut\b|\bpaypal\b|\bwise\b|proof of arrival|\bcontent\s*id\b/i.test(t);
  return AMOUNT.test(t) && !AD_WORDS.test(t);
}

/* a duty or card line without its money clauses. "Ad spend vs cap, income received this month per currency,
   Needs you" -> "Ad spend vs cap, Needs you". A line that is only about money becomes "". */
export function dropMoneyText(text) {
  const t = String(text == null ? "" : text);
  if (!t.trim() || !MONEY_WORDS.test(t)) return t;
  /* "(no royalties: that is Ledger's)": a bracket about money goes first, the line around it stays */
  const bare = t.replace(/\s*\(([^()]*)\)/g, (all, inner) => (MONEY_WORDS.test(inner) && moneyText(inner) ? "" : all));
  if (bare !== t) return dropMoneyText(bare);
  const parts = t.split(/(\s*[,;]\s*|(?<=[.!?])\s+|\s+\+\s+|\s+·\s+|\s+and then\s+)/);
  const out = [];
  for (let i = 0; i < parts.length; i += 2) {
    const clause = parts[i], sep = i > 0 ? parts[i - 1] : "";
    if (!clause || !clause.trim()) continue;
    if (MONEY_WORDS.test(clause) && moneyText(clause)) continue;
    out.push(out.length ? sep : "", clause);
  }
  let r = out.join("").replace(/\s{2,}/g, " ").replace(/\s+([,.;])/g, "$1").replace(/^[\s,;:+·]+|[\s,;:+·]+$/g, "").trim();
  /* a clause list that ended on a period keeps it */
  if (r && /[.!?]\s*$/.test(t) && !/[.!?]$/.test(r)) r += ".";
  /* "X: Y" where every listed item went: nothing left worth showing */
  if (/^[^:]{0,40}:$/.test(r)) r = "";
  return r;
}

/* ---------- no ad cap (22 Dec 2026, Luke: "recode the hq to not have any ad cap just report the total amount
   i've spent") ---------- The seeded cards and the sheet's duty rows still carry the old USD 1,000 rule. A line keeps
   everything else; a clause that is only about the cap or its 750 / 900 / 1,000 lines goes. */
export const NO_CAP = "There is no ad cap (Luke, 22 Dec 2026). Ignore any older rule about USD 1,000 a month, a warning at 750 or switching ads off at 900. Never pause or switch off an ad because of the month's total, and send no cap alert. Report the total spent. Luke still approves every new ad and budget.";
const LIMIT = "(?:USD\\s*|\\$\\s*)?(?:750|900|1,?000)\\b(?!\\s*(?:views|streams|followers|listeners|subscribers))";
const STAY = /\bmust stay (?:under|inside|within) the cap\b/i;
const AGAINST = new RegExp("\\s*\\b(?:against|vs\\.?|versus|inside|within|under)\\s+(?:the\\s+|our\\s+)?(?:monthly\\s+)?(?:USD\\s*1,?000\\s*)?(?:monthly\\s+)?(?:ad\\s+)?(?:spend\\s+)?cap\\b", "gi");
const CAP_LINE = new RegExp("\\b(?:ad|spend|monthly|the|month's)\\s+cap\\b|\\bcap\\s+(?:check|alerts?|rule|pace)\\b|\\bcheck\\s+cap\\b|\\b(?:USD\\s*(?:750|900|1,?000)\\b)|\\b(?:at|past|above|over|off at|flag at)\\s+" + LIMIT, "i");
export function dropCapText(text) {
  const t = String(text == null ? "" : text);
  if (!/\bcap\b|\b(?:750|900|1,?000)\b/i.test(t)) return t;
  let r = t.replace(/\s*\(([^()]*)\)/g, (all, inner) => (CAP_LINE.test(inner) ? "" : all)).replace(STAY, "at the cap").replace(AGAINST, "");
  r = r.replace(/\s*inside USD 1,?000 a month(?=\s*[:,.;]|$)/gi, "");
  if (!CAP_LINE.test(r)) return r === t ? t : r.trim();
  const parts = r.split(/(\s*,\s+|\s*;\s*|(?<=[.!?])\s+|\s+and then\s+|\s+and\s+(?=checks? the cap\b))/), out = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i] || !parts[i].trim() || CAP_LINE.test(parts[i])) continue;
    out.push(out.length ? parts[i - 1] : "", parts[i]);
  }
  return out.join("").replace(/^[\s,;:]+|[\s,;:]+$/g, "").trim();
}
