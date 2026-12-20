import type { MailMessage } from "../mail";
import { escapeHtml as esc, WEBSITE } from "./layout";
import wordmark from "./wordmark.json";

const cid = "railor-logo@mail.railor.xyz";
const table = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;table-layout:fixed">';

export function codePanel(code: string, note: string) {
  const numeric = /^[0-9]{6}$/.test(code);
  return `<div style="margin-top:20px;border:1px solid #f4dfd1;background:#fff6ef;border-radius:12px;text-align:center;padding:17px 10px">
    <div dir="ltr" style="font-family:${numeric ? "Arial,Helvetica,sans-serif" : "Consolas,monospace"};font-size:${numeric ? 36 : 17}px;font-weight:700;letter-spacing:${numeric ? 6 : 0}px;line-height:1.3;color:#82233d;overflow-wrap:anywhere;word-break:break-word">${esc(code)}</div>
    <div style="font-size:13px;line-height:20px;margin-top:5px;color:#70564b">${esc(note)}</div></div>`;
}

export function details(rows: [string, string][]) {
  return `<div style="margin-top:20px">${table}${rows.map(([label, value]) => `<tr>
    <td width="34%" valign="top" style="padding:13px 6px 13px 0;border-top:1px solid #eee9e4;color:#655f59;font-size:14px;line-height:21px">${esc(label)}</td>
    <td align="right" style="padding:13px 0;border-top:1px solid #eee9e4;font-size:15px;font-weight:600;line-height:21px;overflow-wrap:anywhere;word-break:break-word">${esc(value)}</td>
  </tr>`).join("")}</table></div>`;
}

type Content = {
  section: string;
  title: string;
  intro: string;
  bodyHtml?: string;
  action?: { url: string; label: string };
  note: string;
  unsubscribeUrl?: string;
  manageUrl?: string;
};

// All copy and URLs are escaped here. Only bodyHtml accepts pre-rendered email components.
export function transaction({ section, title, intro, bodyHtml = "", action, note, manageUrl, unsubscribeUrl }: Content): Pick<MailMessage, "html" | "attachments"> {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">
    <title>${esc(title)}</title>
    <style>@media only screen and (max-width:520px){.sheet{padding:0!important}.pad{padding:22px 20px!important}.headline{font-size:24px!important;line-height:30px!important}}</style></head>
    <body style="margin:0;background:#f6f5f2;color:#211c18;font:16px Arial,Helvetica,sans-serif">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(intro)}${"&nbsp;&zwnj;".repeat(95)}</div>
    ${table}<tr><td align="center" class="sheet" style="padding:32px 10px">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:560px;table-layout:fixed;border-radius:16px;border:1px solid #ebe7e2;font-family:Arial,Helvetica,sans-serif;color:#211c18">
      <tr><td class="pad" style="padding:26px 34px;border-bottom:1px solid #eee9e4">
        ${table}<tr><td width="112"><img src="cid:${cid}" width="108" alt="Railor" style="display:block;width:108px;height:auto;border:0"></td>
        <td align="right" style="color:#766f69;font-size:13px;line-height:18px">${esc(section)}</td></tr></table>
      </td></tr>
      <tr><td class="pad" style="padding:30px 34px;overflow-wrap:anywhere;word-break:break-word">
        <h1 class="headline" style="margin:0;font-size:28px;line-height:35px;letter-spacing:-.8px">${esc(title)}</h1>
        <p style="margin:10px 0 0;font-size:16px;line-height:24px;color:#504a45">${esc(intro)}</p>
        ${bodyHtml}
        ${action ? `<div style="margin-top:22px">${table}<tr><td bgcolor="#bf3e19" align="center" style="border-radius:10px">
          <a href="${esc(action.url)}" style="display:block;padding:15px 10px;color:#ffffff;font-size:16px;line-height:20px;text-decoration:none;font-weight:bold">${esc(action.label)}</a>
        </td></tr></table></div>` : ""}
      </td></tr>
      <tr><td class="pad" style="border-top:1px solid #eee9e4;padding:22px 34px;color:#655f59;font-size:14px;line-height:21px">
        ${esc(note)}
        <div style="margin-top:15px;font-size:13px"><a href="${WEBSITE}" style="color:#49413b;text-decoration:none;font-weight:bold">railor.xyz</a>
        &nbsp; · &nbsp; <a href="${WEBSITE}/legal/privacy" style="color:#655f59">Privacy</a>
        ${manageUrl ? `&nbsp; · &nbsp; <a href="${esc(manageUrl)}" style="color:#655f59">Manage alerts</a>` : ""}
        ${unsubscribeUrl ? `&nbsp; · &nbsp; <a href="${esc(unsubscribeUrl)}" style="color:#655f59">Unsubscribe</a>` : ""}</div>
      </td></tr>
    </table></td></tr></table></body></html>`;
  return { html, attachments: [{ filename: "railor-logo.png", content: Buffer.from(wordmark.png, "base64"), cid, contentType: "image/png", contentDisposition: "inline" }] };
}
