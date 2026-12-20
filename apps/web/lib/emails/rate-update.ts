import { details, transaction } from "./transaction";
import type { MailMessage } from "../mail";
import { FREQUENCY_LABEL, type AlertFrequency, type Plan } from "../plans";
import { PRICE_CHANGE_PCT, formatMoney, type BestPrice, type DigestReason } from "../rate-alert-rules";
import { escapeHtml as esc, unsubscribeHeaders } from "./layout";
import { providerMark } from "./provider-marks";
import { deliverySummary } from "../delivery-window";

export const CHART_CID = "rate-chart@mail.railor.xyz";

/** One provider's line in the update: what arrives, how fast, and where to go. */
export interface OfferLine extends BestPrice {
  delivery?: string | null;
  /** The absolute address of the provider's redirect page, when Railor has a site for it. */
  href?: string | null;
}

export interface RateUpdateEmailInput {
  to: string;
  from: string;
  toCurrency: string;
  amount: number;
  frequency: AlertFrequency;
  reason: DigestReason;
  /** For a rate-target email: the rate the person asked to be told about (destination per 1 unit sent). */
  targetRate?: number;
  /** The cheapest provider first, then the others, best first. At most three are shown. */
  offers: OfferLine[];
  /** How many providers had a complete price in this check. */
  compared: number;
  /** Today's mid-market rate, and the chart of the last 30 days when one could be drawn. */
  reference: number | null;
  chart: { png: Buffer; caption: string } | null;
  /** The best price the last update showed, when there was one. */
  previousAmount: number | null;
  /** The signed-in person's plan; null for someone who isn't signed in. */
  plan: Plan | null;
  compareUrl: string;
  unsubscribeUrl: string;
  manageUrl: string;
  plansUrl: string;
}

const sources = { exact: "Account quote", live_public: "Live quote", published: "Published fees", market_estimate: "Estimate" };

export function rateText(from: string, to: string, value: number) {
  return `1 ${from} = ${value.toLocaleString("en-US", { maximumSignificantDigits: 8 })} ${to}`;
}

export async function createRateUpdateEmail(input: RateUpdateEmailInput): Promise<MailMessage> {
  const { from, toCurrency: to, chart, reference, previousAmount } = input;
  const offers = input.offers.slice(0, 3);
  const best = offers[0]!;
  const sent = formatMoney(input.amount, from);
  const payout = formatMoney(best.amount, to);
  const pair = from + " → " + to;
  const target = input.reason === "target" && input.targetRate ? rateText(from, to, input.targetRate) : null;
  const change = previousAmount == null ? null : best.amount - previousAmount;
  const difference = change == null ? "" : formatMoney(Math.abs(change), to) === formatMoney(0, to)
    ? "No change since your last update"
    : formatMoney(Math.abs(change), to) + (change > 0 ? " more" : " less") + " than your last update";
  const movement = change && previousAmount ? "Payout " + (change > 0 ? "up " : "down ") + (100 * Math.abs(change) / previousAmount).toFixed(2) + "%" : "Payout update";
  const label = target ? "Target reached" : input.reason === "change" ? movement : FREQUENCY_LABEL[input.frequency] + " update";
  const title = target ? "You hit your rate target" : pair;
  const intro = target ? "Your target was " + target + "." : "Here’s what the recipient could get for " + sent + ".";
  const caption = target ? "Estimated payout for " + sent : "Estimated payout";
  const market = reference ? rateText(from, to, reference) : "";
  const note = "Prices can change. Check the final amount with the provider before you send.";
  const subject = `${pair} · ${label} · ${payout} with ${best.providerName}`;
  const attachments: NonNullable<MailMessage["attachments"]> = [];
  const rows = await Promise.all(offers.map(async (offer, index) => {
    const mark = await providerMark(attachments, offer.providerSlug, offer.providerName, index);
    const name = offer.product && !offer.product.toLowerCase().includes(offer.providerName.toLowerCase())
      ? offer.providerName + " · " + offer.product : offer.product || offer.providerName;
    const amount = formatMoney(offer.amount, to);
    const info = [sources[offer.basis], offer.delivery && deliverySummary(offer.delivery)].filter(Boolean).join(" · ");
    const linked = offer.href ? `<a href="${esc(offer.href)}" style="text-decoration:none;color:#211c18">${esc(name)} <span style="color:#b43d1a">↗</span></a>` : esc(name);
    return {
      text: [name + " · " + amount, info, offer.href].filter(Boolean).join("\n"),
      html: index === 0 ? `<div style="background:#f0f8f3;padding:17px 16px;margin:20px 0;border-radius:12px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed">
          <tr><td width="38">${mark}</td><td style="font-size:17px;line-height:22px;font-weight:bold">${linked}</td></tr>
        </table>
        <div style="margin-top:14px;font-size:14px;color:#38604b;line-height:20px">${esc(caption)}</div>
        <div style="margin-top:4px;color:#08583b;font-size:30px;font-weight:bold;line-height:36px;letter-spacing:-1px">${esc(amount)}</div>
        ${difference ? `<div style="margin-top:5px;color:${(change ?? 0) < 0 ? "#a53620" : "#38604b"};font-size:14px;line-height:20px">${esc(difference)}</div>` : ""}
        <div style="margin-top:9px;color:#495d53;font-size:13px;line-height:19px">${esc(info)}</div>
      </div>` : `<tr><td style="padding:14px 0;border-top:1px solid #eee9e4">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed">
          <tr><td width="38" valign="middle">${mark}</td>
          <td style="font-size:16px;line-height:21px;font-weight:bold;padding-right:4px">${linked}</td>
          <td width="46%" align="right" style="font-size:16px;line-height:21px;font-weight:bold;color:#211c18">${esc(amount)}</td></tr>
        </table>
        <div style="margin:4px 0 0 38px;color:#655f59;font-size:13px;line-height:19px">${esc(info)}</div>
      </td></tr>`,
    };
  }));
  if (chart) attachments.push({ filename: "rate-chart.png", content: chart.png, cid: CHART_CID, contentType: "image/png", contentDisposition: "inline" });
  const alternatives = rows.slice(1).map(r => r.html).join("");
  const bodyHtml = `${rows[0]!.html}
    ${alternatives ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed">${alternatives}</table>` : ""}
    ${market || chart ? `<div style="border-top:1px solid #eee9e4;padding-top:18px">
      <div style="font-size:13px;line-height:19px;color:#655f59">Mid-market rate${chart ? " · Last 30 days" : ""}</div>
      ${market ? `<div style="font-size:18px;margin-top:5px;font-weight:bold">${esc(market)}</div>` : ""}
      ${chart ? `<img src="cid:${CHART_CID}" width="490" alt="${esc(chart.caption)}" style="width:100%;height:auto;display:block;margin-top:10px">` : ""}
    </div>` : ""}`;
  const action = { label: "View transfer details", url: input.compareUrl };
  const shell = transaction({ section: target ? pair : label, title, intro, bodyHtml, action, note,
    manageUrl: input.manageUrl === input.compareUrl ? undefined : input.manageUrl, unsubscribeUrl: input.unsubscribeUrl });
  return {
    to: input.to, subject, headers: unsubscribeHeaders(input.unsubscribeUrl),
    html: shell.html, attachments: [...shell.attachments!, ...attachments],
    text: [title, intro, caption, rows[0]!.text, difference, ...rows.slice(1).map(r => r.text),
      market && "Mid-market rate · " + market, action.url, note, "Manage alerts: " + input.manageUrl,
      "Unsubscribe: " + input.unsubscribeUrl].filter(Boolean).join("\n\n"),
  };
}

export interface ConfirmEmailInput {
  to: string;
  from: string;
  toCurrency: string;
  amount: number;
  frequency: AlertFrequency;
  confirmUrl: string;
  unsubscribeUrl: string;
}

/** "Confirm it's you": sent to an address that asked for updates, so nobody can sign up someone else's inbox. */
export function createConfirmEmail(input: ConfirmEmailInput): MailMessage {
  const pair = `${input.from} → ${input.toCurrency}`;
  const sent = formatMoney(input.amount, input.from);
  const title = "Confirm your rate alert";
  const intro = input.frequency === "smart"
    ? `Get an email when the best price changes by ${PRICE_CHANGE_PCT}% or more.`
    : `Get a payout estimate and exchange rate for this transfer ${input.frequency === "daily" ? "every day" : "once a week"}.`;
  const note = "If you didn’t request this alert, ignore this email. Nothing is sent until you confirm.";
  return {
    to: input.to,
    subject: `Confirm your ${FREQUENCY_LABEL[input.frequency].toLowerCase()} ${pair} rate updates`,
    headers: unsubscribeHeaders(input.unsubscribeUrl),
    text: [title, pair, "Transfer amount: " + sent, intro, "Confirm alert: " + input.confirmUrl,
      note, "Unsubscribe: " + input.unsubscribeUrl].join("\n\n"),
    ...transaction({
      section: "Rate alerts", title, intro,
      bodyHtml: details([["Currencies", pair], ["Amount", sent]]),
      action: { label: "Confirm rate alert", url: input.confirmUrl },
      note, unsubscribeUrl: input.unsubscribeUrl,
    }),
  };
}
