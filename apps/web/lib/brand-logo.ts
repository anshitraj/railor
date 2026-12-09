import { deflateSync } from "node:zlib";
import { KNOWN_PROVIDER_SITES, resolveProviderLogo } from "@railor/core";

/**
 * A company's own logo as an inline image for a share card, from the icon its
 * website declares (the same source as /api/logos). The card generator draws
 * PNG, JPEG, GIF and SVG only, so a website's .ico is unwrapped to a PNG here;
 * anything else, or a slow site, gives null and the card shows the company's
 * initial instead.
 */
export interface LogoBrand {
  slug: string;
  name: string;
  website?: string | null;
}

const DRAWABLE = new Set(["image/png", "image/jpeg", "image/gif", "image/svg+xml"]);
const PNG_SIGNATURE = 0x89504e47;
const FOUND_FOR = 6 * 3_600_000;
const MISSING_FOR = 10 * 60_000;
const WAIT_AT_MOST = 7_000;
const cache = new Map<string, { uri: string | null; at: number }>();

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** 32-bit bitmap pixels (bottom-up, blue-green-red-alpha) written out as a PNG. */
function pngFromBgra(width: number, height: number, pixels: Buffer): Buffer {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const to = y * (width * 4 + 1);
    const from = (height - 1 - y) * width * 4;
    for (let x = 0; x < width; x++) {
      const p = from + x * 4;
      const q = to + 1 + x * 4;
      rows[q] = pixels[p + 2]!;
      rows[q + 1] = pixels[p + 1]!;
      rows[q + 2] = pixels[p]!;
      rows[q + 3] = pixels[p + 3]!;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8);
  header.writeUInt8(6, 9);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk("IHDR", header), pngChunk("IDAT", deflateSync(rows)), pngChunk("IEND", Buffer.alloc(0))]);
}

/** The largest picture inside an .ico as a PNG, when it is a PNG or a 32-bit bitmap; otherwise null. */
export function icoToPng(ico: Buffer): Buffer | null {
  if (ico.length < 22 || ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) return null;
  let best: { width: number; offset: number; size: number } | null = null;
  for (let i = 0; i < Math.min(ico.readUInt16LE(4), 32); i++) {
    const entry = 6 + i * 16;
    if (entry + 16 > ico.length) break;
    const width = ico[entry]! || 256;
    const offset = ico.readUInt32LE(entry + 12);
    const size = ico.readUInt32LE(entry + 8);
    if (offset + size <= ico.length && (!best || width > best.width)) best = { width, offset, size };
  }
  if (!best) return null;
  const image = ico.subarray(best.offset, best.offset + best.size);
  if (image.length > 4 && image.readUInt32BE(0) === PNG_SIGNATURE) return Buffer.from(image);
  if (image.length < 40 || image.readUInt32LE(0) !== 40 || image.readUInt16LE(14) !== 32 || image.readUInt32LE(16) !== 0) return null;
  const width = image.readInt32LE(4);
  const height = Math.abs(image.readInt32LE(8)) / 2;
  if (!(width > 0 && height > 0) || 40 + width * height * 4 > image.length) return null;
  return pngFromBgra(width, height, image.subarray(40, 40 + width * height * 4));
}

export async function brandLogoUri({ slug, website }: LogoBrand): Promise<string | null> {
  if (process.env.RAILOR_REMOTE_LOGOS === "off") return null;
  const hit = cache.get(slug);
  if (hit && Date.now() - hit.at < (hit.uri ? FOUND_FOR : MISSING_FOR)) return hit.uri;
  // A gateway names its own site (flutterwave.com), which can differ from the transfer product under the same slug.
  const site = website ?? (Object.hasOwn(KNOWN_PROVIDER_SITES, slug) ? KNOWN_PROVIDER_SITES[slug]! : null);
  const logo = await Promise.race([resolveProviderLogo(slug, site).catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_AT_MOST))]);
  let uri: string | null = null;
  if (logo) {
    // Some sites serve a PNG under a .ico name, and the logo resolver labels it by the name.
    const type = logo.body.length > 4 && logo.body.readUInt32BE(0) === PNG_SIGNATURE ? "image/png" : logo.contentType;
    const body = DRAWABLE.has(type) ? logo.body : type.includes("icon") ? icoToPng(logo.body) : null;
    if (body) uri = `data:${DRAWABLE.has(type) ? type : "image/png"};base64,${body.toString("base64")}`;
  }
  cache.set(slug, { uri, at: Date.now() });
  return uri;
}
