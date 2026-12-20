import type { AgentAnswer } from "../agent/engine";
import { AGENT_NAME, type UltronEffort } from "../agent/brand";
import type { MailMessage } from "../mail";
import logos from "./logos.json";

const WEBSITE = "https://www.railor.xyz";
const RAILOR_CID = "railor-logo@mail.railor.xyz";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

export interface MetabolicReportEmailInput {
  to: string;
  userName?: string | null;
  question: string;
  effort: UltronEffort;
  answer: AgentAnswer;
  seconds?: number;
  appUrl?: string;
}

/**
 * Formats a completed Research Plus or Research Pro research run as an inline-logo
 * HTML + plain-text report so the user receives the full verified memo in their
 * inbox even if they switched tabs while High Reasoning ran.
 */
export function createMetabolicReportEmail(input: MetabolicReportEmailInput): MailMessage {
  const app = (input.appUrl ?? WEBSITE).replace(/\/$/, "");
  const askUrl = `${app}/app/ask`;
  const tierLabel = input.effort === "pro" ? "Research Pro · High Reasoning" : "Research Plus · Deep Verified";
  const badgeColor = input.effort === "pro" ? "#b91c1c" : "#c84420";
  const first = input.userName?.trim().split(/\s+/)[0] ?? "";
  const greeting = first ? `Hi ${first},` : "Hi,";
  const shortHeadline = input.answer.headline.length > 78 ? `${input.answer.headline.slice(0, 75)}…` : input.answer.headline;

  const textLines: string[] = [
    greeting,
    "",
    `Your ${AGENT_NAME} ${tierLabel} research report is ready${input.seconds ? ` (${input.seconds}s)` : ""}.`,
    "",
    `Question: ${input.question}`,
    "",
    input.answer.headline,
    "",
    input.answer.summary,
  ];

  if (input.answer.recommendation) {
    textLines.push(
      "",
      `BEST PICK: ${input.answer.recommendation.name}`,
      input.answer.recommendation.text,
    );
  }

  if (input.answer.options.length) {
    textLines.push("", "PROVIDER BREAKDOWN:");
    input.answer.options.forEach((opt, idx) => {
      const parts = [
        `#${idx + 1} ${opt.name}`,
        opt.receives ? `Receives: ${opt.receives}` : null,
        opt.fee ?? opt.cost ? `Fee: ${opt.fee ?? opt.cost}` : null,
        opt.fxRate ? `FX: ${opt.fxRate}` : null,
        opt.taxNote ? `Tax/Docs: ${opt.taxNote}` : null,
        opt.speed ? `Speed: ${opt.speed}` : null,
      ].filter(Boolean);
      textLines.push(`- ${parts.join(" | ")}`);
    });
  }

  if (input.answer.claims.length) {
    textLines.push("", "KEY VERIFIED DETAILS:", ...input.answer.claims.map((c) => `- ${c.text}`));
  }

  if (input.answer.warnings.length) {
    textLines.push("", "WATCH OUT FOR:", ...input.answer.warnings.map((w) => `- ${w.text}`));
  }

  if (input.answer.evidence.length) {
    textLines.push(
      "",
      `SOURCES (${input.answer.evidence.length}):`,
      ...input.answer.evidence.slice(0, 12).map((e) => `- [${e.id}] ${e.title}${e.url ? ` (${e.url.startsWith("/") ? `${app}${e.url}` : e.url})` : ""}`),
    );
  }

  textLines.push("", `Open ${AGENT_NAME}: ${askUrl}`, "", `Railor — ${WEBSITE}`);

  const optionsHtml = input.answer.options.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;border:1px solid #eae5db;border-radius:12px;overflow:hidden;">
        <tr bgcolor="#f7f5f0">
          <td style="padding:10px 14px;font-size:11px;font-weight:700;letter-spacing:1.2px;color:#68635b;">PROVIDER</td>
          <td style="padding:10px 14px;font-size:11px;font-weight:700;letter-spacing:1.2px;color:#68635b;">RECEIVES</td>
          <td style="padding:10px 14px;font-size:11px;font-weight:700;letter-spacing:1.2px;color:#68635b;">FEE &amp; FX</td>
        </tr>
        ${input.answer.options
          .map((opt, idx) => {
            const feeFx = [opt.fee ?? opt.cost, opt.fxRate, opt.taxNote].filter(Boolean).join(" · ") || "—";
            return `<tr>
              <td style="padding:11px 14px;border-top:1px solid #eae5db;font-size:13.5px;font-weight:700;color:#1c1b19;">#${idx + 1} ${escapeHtml(opt.name)}${opt.speed ? `<br><span style="font-size:11.5px;font-weight:400;color:#68635b;">${escapeHtml(opt.speed)}</span>` : ""}</td>
              <td style="padding:11px 14px;border-top:1px solid #eae5db;font-size:13.5px;font-weight:700;color:#0b7a43;">${escapeHtml(opt.receives ?? "—")}</td>
              <td style="padding:11px 14px;border-top:1px solid #eae5db;font-size:12.5px;line-height:18px;color:#45413c;">${escapeHtml(feeFx)}</td>
            </tr>`;
          })
          .join("\n        ")}
      </table>`
    : "";

  const recHtml = input.answer.recommendation
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;border:1px solid #d6e9df;background:#f2faf5;border-radius:12px;">
        <tr><td style="padding:14px 18px;">
          <p style="margin:0 0 4px;font-size:10.5px;font-weight:700;letter-spacing:1.4px;color:#0b7a43;">BEST PICK · ${escapeHtml(input.answer.recommendation.name.toUpperCase())}</p>
          <p style="margin:0;font-size:14px;line-height:21px;color:#1c1b19;">${escapeHtml(input.answer.recommendation.text)}</p>
        </td></tr>
      </table>`
    : "";

  const claimsHtml = input.answer.claims.length
    ? `<p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.3px;color:#68635b;">KEY VERIFIED DETAILS</p>
      <ul style="margin:0 0 20px;padding-left:18px;font-size:13.5px;line-height:21px;color:#2f2c28;">
        ${input.answer.claims.map((c) => `<li style="margin-bottom:6px;">${escapeHtml(c.text)}</li>`).join("")}
      </ul>`
    : "";

  const warningsHtml = input.answer.warnings.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;border:1px solid #f5d0cc;background:#fff6f5;border-radius:12px;">
        <tr><td style="padding:14px 18px;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.3px;color:#b3302a;">WATCH OUT FOR</p>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:20px;color:#451a18;">
            ${input.answer.warnings.map((w) => `<li style="margin-bottom:5px;">${escapeHtml(w.text)}</li>`).join("")}
          </ul>
        </td></tr>
      </table>`
    : "";

  return {
    to: input.to,
    subject: `${AGENT_NAME} (${input.effort === "pro" ? "Research Pro" : "Research Plus"}): ${shortHeadline}`,
    text: textLines.join("\n"),
    attachments: [
      {
        filename: "railor-logo.png",
        content: Buffer.from(logos.railor, "base64"),
        cid: RAILOR_CID,
        contentType: "image/png",
        contentDisposition: "inline",
      },
    ],
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(shortHeadline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f3ee;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#1c1b19;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.answer.summary.slice(0, 140))}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f5f3ee">
    <tr><td align="center" style="padding:32px 14px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:600px;border:1px solid #eae5db;border-radius:18px;overflow:hidden;">
        <tr><td height="4" bgcolor="${badgeColor}" style="height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td bgcolor="#161513" style="padding:20px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
            <td valign="middle"><img src="cid:${RAILOR_CID}" width="125" height="40" alt="Railor" style="display:block;width:125px;height:40px;"></td>
            <td align="right" valign="middle" style="font-size:10.5px;font-weight:700;letter-spacing:1.3px;color:#fca5a5;">${escapeHtml(tierLabel.toUpperCase())}</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:30px 28px 26px;">
          <p style="margin:0 0 8px;font-size:13px;color:#68635b;">${escapeHtml(greeting)} here is the ${escapeHtml(AGENT_NAME)} report you requested:</p>
          <p style="margin:0 0 18px;padding:10px 14px;border-radius:10px;background:#f7f5f0;font-size:13.5px;line-height:20px;color:#45413c;"><strong>Question:</strong> ${escapeHtml(input.question)}</p>
          <h1 style="margin:0 0 12px;font-size:24px;font-weight:800;line-height:31px;letter-spacing:-0.5px;color:#14130f;">${escapeHtml(input.answer.headline)}</h1>
          <p style="margin:0 0 22px;font-size:15px;line-height:24px;color:#3d3934;">${escapeHtml(input.answer.summary)}</p>
          ${recHtml}
          ${optionsHtml}
          ${claimsHtml}
          ${warningsHtml}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px;"><tr><td align="center" bgcolor="#161513" style="border-radius:999px;">
            <a href="${escapeHtml(askUrl)}" style="display:block;padding:14px 22px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">Open in ${escapeHtml(AGENT_NAME)} &rarr;</a>
          </td></tr></table>
          <p style="margin:14px 0 0;font-size:12px;line-height:18px;color:#68635b;text-align:center;">Checked across ${input.answer.evidence.length} source${input.answer.evidence.length === 1 ? "" : "s"}${input.seconds ? ` in ${input.seconds}s` : ""}. Always confirm live checkout quotes before sending.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
