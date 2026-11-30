/* HQ's big JSON answers, sent small (30 Nov 2026, Luke: "make the whole hq app faster some things are slow to
   load"). The board is about 40 KB of JSON and the Pages numbers over 100 KB with the visit log; on a phone
   that is most of the wait after the server has answered. A browser says what it can unpack in Accept-Encoding;
   when it names Brotli or gzip and the answer is over 1 KB, the body goes out packed, with Content-Encoding and
   Vary: Accept-Encoding. A client that names neither (curl, a test) gets the plain text, byte for byte as before.
   An answer that already says Content-Encoding is passed on as it is (a layer in front packs only what isn't
   packed yet). No dependency: node:zlib.

   reply(req, status, data, headers, timing) also writes Server-Timing from `timing` (a list of
   `name;dur=…` parts, see netlify/lib/read-once.mjs timingPart) and adds its own `send` part: how long turning
   the answer into text and packing it took, and the sizes. The browser's network panel shows them as a bar. */
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { timingPart } from "./read-once.mjs";

export const PACK_FROM = 1024;

/* "br", "gzip" or "" from an Accept-Encoding header ("br;q=0" means NOT Brotli) */
export function packingFor(header) {
  const ok = new Set();
  for (const part of String(header || "").toLowerCase().split(",")) {
    const [name, ...params] = part.trim().split(";").map((x) => x.trim());
    const q = params.map((x) => /^q=([0-9.]+)$/.exec(x)).find(Boolean);
    if (name && (!q || Number(q[1]) > 0)) ok.add(name);
  }
  return ok.has("br") ? "br" : ok.has("gzip") ? "gzip" : "";
}

/* text -> { body, headers } : packed when asked for and worth it */
export function pack(req, text) {
  const how = text.length >= PACK_FROM ? packingFor(req && req.headers && req.headers.get("accept-encoding")) : "";
  if (!how) return { body: text, headers: { Vary: "Accept-Encoding" }, how: "" };
  const raw = Buffer.from(text, "utf8");
  const body = how === "br"
    ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
    : gzipSync(raw, { level: 6 });
  return { body, headers: { "Content-Encoding": how, Vary: "Accept-Encoding" }, how, from: raw.length, to: body.length };
}

const kb = (n) => (n < 10240 ? (n / 1024).toFixed(1) : String(Math.round(n / 1024))) + " KB";

/* A JSON answer. headers: the caller's own (Content-Type is added). timing: null, or the Server-Timing parts so far. */
export function reply(req, status, data, headers = {}, timing = null) {
  const t0 = Date.now();
  const p = pack(req, JSON.stringify(data));
  const out = { "Content-Type": "application/json; charset=utf-8", ...headers, ...p.headers };
  if (timing) out["Server-Timing"] = timing.concat(timingPart("send", Date.now() - t0, p.how ? `${kb(p.from)} to ${kb(p.to)} ${p.how}` : "not packed")).join(", ");
  return new Response(p.body, { status, headers: out });
}
