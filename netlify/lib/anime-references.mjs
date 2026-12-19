import { createHash } from "node:crypto";
import { FOLDERS, movieReference } from "./edits.mjs";
import { parseRange } from "./gdrive.mjs";

// Pin both the original and its contents without storing a Drive link or file ID in the site.
// Each fingerprint is SHA-256 of the file ID, a newline and Drive's lowercase SHA-256 checksum.
const originals = {
  "retro": "20c8cbeed831e1c6326e4b8623837e45f348be843855ef46ee29528f3e6847f0",
  "midnight": "d227bdd034dc12da0ae3617e30d5739ecd0cbead0475f7d85e4e0fa975f4dc2f",
  "only-tonight": "a47598032d4a00a99c3ca179f70451bdbd46af495e646a77ba5d851c45d2720b",
  "paris": "fa3708863b778fc109c78ddc425891a305e8fc5ee4c786d21c44cd9d8f006d87",

  sparks: "e1fd964ea06ecb259561935e1c221ed0cae734c23b08e41ab8827f733f0f8cf7",
  keepsake: "758e154158475ff39d4086c14b871820d4738c604f90d251873cca5186fe6639"
};
const headers = {
  "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin",
  "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff"
};
const unavailable = status => new Response(null, { status, headers });

// Only called after the production owner check. Resolve the file again on every seek, so a
// replacement in the same folder (even one with the same name) never becomes the reference.
export async function referenceVideo(req, drive, root, slot, pins = originals) {
  if (!Object.hasOwn(pins, slot)) return unavailable(404);
  try {
    // The existing archived phone preview is the same cut as the approved Retro film.
    // This player can only read pinned MP4s, never the film library or a user-supplied path.
    const path = slot==="retro" ? "/approved/touchme" : movieReference(slot) ?
      "/Test edits/Movie Edits - 19 Dec 2026" : "/Test edits/Anime Edits - 15 Dec";
    const folder = await drive.path(root, FOLDERS.machine + path);
    if (!folder) return unavailable(404);
    const files = await drive.list(folder, { extra: "mimeType = 'video/mp4'", fields: "id,size,sha256Checksum" });
    const file = files.find(f => f.id && /^[a-f0-9]{64}$/.test(f.sha256Checksum) &&
      createHash("sha256").update(f.id + "\n" + f.sha256Checksum).digest("hex") === pins[slot]);
    const size = Number(file?.size);
    if (!Number.isSafeInteger(size) || size <= 0) return unavailable(404);
    const range = parseRange(req.headers.get("range"), size);
    if (!range) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": "bytes */" + size } });
    const { start, end, partial } = range;
    const expected = "bytes " + start + "-" + end + "/" + size;
    const upstream = await drive.stream(file.id, start, end);
    if (upstream.status !== 206 || upstream.headers.get("content-range") !== expected) {
      await upstream.body?.cancel();
      return unavailable(502);
    }
    return new Response(upstream.body, { status: partial ? 206 : 200, headers: {
      ...headers, "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1),
      ...(partial ? { "Content-Range": expected } : {})
    } });
  } catch {
    // Drive errors can include internal service details.
    return unavailable(502);
  }
}
