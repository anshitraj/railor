import type { MailMessage } from "../mail";
import type { CorridorStanding } from "../sunday-watch-rules";
import { formatAmount } from "../sunday-watch-rules";
import { INK, MUTED, ORANGE, WEBSITE, emailDocument, escapeHtml, logoAttachments, priceTable } from "./layout";

export interface SundayAlertLine {
  kind: "price_move" | "new_leader" | "rank_change";
  headline: string;
  detail: string;
  deltaBps: number | null;
}

export interface SundayAlertsEmailInput {
  to: string;
  companyName: string;
  alerts: SundayAlertLine[];
  standing: CorridorStanding[];
  appUrl?: string;
}

/** Where the company stands on one corridor, as a short table cell. */
export function standingValue(s: CorridorStanding): string {
  if (!s.company) return `${s.leader.name} pays most`;
  if (s.company.rank === 1) return s.headroomBps != null ? `#1 · leads by ${s.headroomBps} bps` : "#1";
  return `#${s.company.rank} · ${s.gapBps ?? 0} bps behind`;
}

/** Sunday's daily note: what moved overnight for the company and its rivals, and where it stands now. */
export function createSundayAlertsEmail(input: SundayAlertsEmailInput): MailMessage {
  const app = (input.appUrl ?? WEBSITE).replace(/\/$/, "");
  const url = `${app}/app/sunday`;
  const count = input.alerts.length;
  const first = input.alerts[0]!;
  const subject = count === 1 ? `Sunday: ${first.headline}` : `Sunday: ${first.headline} (+${count - 1} more)`;
  const lines = input.alerts.map((a) => `• ${a.headline}\n  ${a.detail}`);
  const standingRows = input.standing.map((s) => ({
    label: `${s.corridor} · ${s.amount.toLocaleString("en-US")} ${s.from}`,
    detail: `Leader: ${s.leader.name} (${formatAmount(s.leader.recipient, s.to)})`,
    value: standingValue(s),
    strong: s.company?.rank === 1,
  }));
  const alertHtml = input.alerts
    .map((a) => `<tr><td style="padding:12px 18px;border-top:1px solid #ece8df;">
      <p style="margin:0 0 3px;font-size:14.5px;line-height:21px;font-weight:700;color:${INK};">${escapeHtml(a.headline)}</p>
      <p style="margin:0;font-size:12.5px;line-height:19px;color:${MUTED};">${escapeHtml(a.detail)}</p>
    </td></tr>`)
    .join("");
  return {
    to: input.to,
    subject,
    text: [
      `What moved for ${input.companyName} on Railor's daily prices:`,
      "",
      ...lines,
      "",
      ...(input.standing.length ? ["Where you stand today:", ...standingRows.map((r) => `• ${r.label}: ${r.value} (${r.detail})`), ""] : []),
      `Open Sunday: ${url}`,
      "",
      `Railor — ${WEBSITE}`,
    ].join("\n"),
    attachments: logoAttachments,
    html: emailDocument({
      preheader: first.headline,
      badge: "Sunday watch",
      eyebrow: `${input.companyName} · ${count} change${count === 1 ? "" : "s"}`,
      hero: escapeHtml(first.headline),
      lead: escapeHtml(first.detail),
      body: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;border:1px solid #ece8df;border-radius:12px;">
        <tr><td style="padding:14px 18px 6px;font-size:11px;font-weight:700;letter-spacing:1.3px;color:${MUTED};">WHAT MOVED</td></tr>
        ${alertHtml}
      </table>${priceTable("Where you stand today", standingRows)}`,
      cta: { label: "Open Sunday", url },
      note: `Prices are Railor's daily snapshots for the same amount on both days. <a href="${escapeHtml(url)}" style="color:${ORANGE};font-weight:700;">Change what Sunday watches</a>`,
      footer: { manageUrl: url, unsubscribeUrl: url, reason: `You get this because ${input.companyName} asked Sunday to watch its prices.` },
    }),
  };
}
