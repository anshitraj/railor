import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { MailMessage } from "../mail";
import { icoToPng } from "../brand-logo";
import logoFiles from "../provider-logo-manifest.json";
import { escapeHtml } from "./layout";

type Attachments = NonNullable<MailMessage["attachments"]>;

// Only artwork shipped with Railor. Never load remote images while sending an email.
export async function inlineBrand(attachments: Attachments, file: string, name: string, width: number, alt = "") {
  try {
    const source = path.join(process.cwd(), "public", "brand", file);
    const bytes = file.endsWith(".ico") ? icoToPng(await readFile(source)) : source;
    if (!bytes) return "";
    const content = await sharp(bytes, { density: 144 }).resize(width * 2, width * 2, { fit: "inside" }).png().toBuffer();
    const cid = name + "@mail.railor.xyz";
    attachments.push({ content, cid, filename: name + ".png", contentType: "image/png", contentDisposition: "inline" });
    return `<img src="cid:${cid}" alt="${escapeHtml(alt)}" width="${width}" style="display:block;border:0;width:${width}px;max-width:100%;height:auto">`;
  } catch {
    return "";
  }
}

export async function providerMark(attachments: Attachments, slug: string, name: string, index: number) {
  const file = (logoFiles as Record<string, string>)[slug];
  if (typeof file === "string" && /^[\w.-]+\.(png|webp|svg|ico)$/.test(file)) {
    const image = await inlineBrand(attachments, "providers/" + file, "provider-" + index, 28);
    if (image) return image;
  }
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? "";
  return `<div style="width:28px;line-height:28px;text-align:center;background:#f1ede9;border-radius:7px;color:#5c5049;font-size:15px;font-weight:bold">${escapeHtml(initial)}</div>`;
}
