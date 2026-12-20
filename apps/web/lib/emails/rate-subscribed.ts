import type { MailMessage } from "../mail";
import type { AlertFrequency, Plan } from "../plans";
import { PRICE_CHANGE_PCT, formatMoney } from "../rate-alert-rules";
import { escapeHtml as esc, unsubscribeHeaders } from "./layout";
import { details, transaction } from "./transaction";
import { providerMark } from "./provider-marks";
import { rateText } from "./rate-update";

export interface SubscribedEmailInput {
  to: string;
  from: string;
  toCurrency: string;
  amount: number;
  frequency: AlertFrequency | null;
  targetRate?: number | null;
  best: { amount: number; providerName: string; providerSlug: string; product?: string | null } | null;
  reference: number | null;
  plan: Plan | null;
  compareUrl: string;
  manageUrl: string;
  unsubscribeUrl: string;
}

export async function createSubscribedEmail(input: SubscribedEmailInput): Promise<MailMessage> {
  const { from, toCurrency: to, frequency, best } = input;
  const pair = from + " → " + to;
  const target = input.targetRate ? rateText(from, to, input.targetRate) : null;
  const title = "Your rate alert is active";
  const intro = frequency === "smart"
    ? `We’ll email you when the best payout changes by at least ${PRICE_CHANGE_PCT}%, at most once a day.`
    : frequency ? "We’ll send you a payout comparison " + (frequency === "daily" ? "every day." : "once a week.")
    : "We’ll email you when the payout meets your target.";
  const settings: [string, string][] = [["Currencies", pair], ["You send", formatMoney(input.amount, from)]];
  if (target) settings.push(["Rate target", target]);
  const targetInfo = target && frequency ? "We’ll also notify you when the payout meets this target." : "";
  const note = "You can change or stop these alerts at any time.";
  const price = best ? formatMoney(best.amount, to) : "";
  const attachments: NonNullable<MailMessage["attachments"]> = [];
  const mark = best ? await providerMark(attachments, best.providerSlug, best.providerName, 0) : "";
  const unavailable = "There’s no complete quote for this transfer yet.";
  const market = input.reference ? rateText(from, to, input.reference) : "";
  const provider = best && best.product && !best.product.toLowerCase().includes(best.providerName.toLowerCase())
    ? best.providerName + " · " + best.product : best?.product || best?.providerName || "";
  const bodyHtml = details(settings) + (targetInfo ? `<div style="font-size:14px;color:#655f59;line-height:21px">${esc(targetInfo)}</div>` : "") +
    (best ? `<div style="margin-top:16px;padding:16px;background:#f1f8f4;border-radius:12px">
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="width:100%;table-layout:fixed">
        <tr><td width="38">${mark}</td><td style="font-size:15px;font-weight:bold">${esc(provider)}</td></tr>
      </table>
      <div style="margin:14px 0 4px;color:#38604b;font-size:14px">Current estimated payout</div>
      <div style="font-weight:bold;font-size:26px;letter-spacing:-.6px;color:#075b3b">${esc(price)}</div>
      ${market ? `<div style="margin-top:8px;color:#38604b;font-size:13px">Mid-market rate · ${esc(market)}</div>` : ""}
    </div>` : `<div style="font-size:14px;color:#655f59;margin-top:16px;line-height:21px">${unavailable}</div>`);
  const shell = transaction({ section: "Rate alerts", title, intro, bodyHtml, note,
    action: { label: "Manage alert", url: input.manageUrl }, unsubscribeUrl: input.unsubscribeUrl });
  return {
    to: input.to, subject: pair + " · " + title, headers: unsubscribeHeaders(input.unsubscribeUrl),
    html: shell.html, attachments: [...shell.attachments!, ...attachments],
    text: [title, intro, ...settings.map(([k, v]) => k + ": " + v), targetInfo,
      best ? "Current estimated payout · " + provider + " · " + price : unavailable,
      best && market && "Mid-market rate · " + market, "Manage alert: " + input.manageUrl,
      note, "Unsubscribe: " + input.unsubscribeUrl].filter(Boolean).join("\n\n"),
  };
}
