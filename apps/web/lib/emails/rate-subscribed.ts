import type { MailMessage } from "../mail";
import { FREQUENCY_LABEL, type AlertFrequency, type Plan } from "../plans";
import { PRICE_CHANGE_PCT, formatMoney } from "../rate-alert-rules";
import { INK, LINE, MUTED, ORANGE, WEBSITE, emailDocument, escapeHtml, logoAttachments, priceTable, unsubscribeHeaders } from "./layout";
import { CHART_CID, planLine } from "./rate-update";
import art from "./sign-in-assets.json";

const ICON_CIDS = {
  bell: "icon-bell@mail.railor.xyz",
  compare: "icon-compare@mail.railor.xyz",
  lock: "icon-lock@mail.railor.xyz",
} as const;

export interface SubscribedEmailInput {
  to: string;
  from: string;
  toCurrency: string;
  amount: number;
  /** The digest, or null when only a rate target was set. */
  frequency: AlertFrequency | null;
  /** Rate wanted (destination per 1 unit sent), when a target was set. */
  targetRate?: number | null;
  /** Today's best complete price, when one exists. */
  best: { amount: number; providerName: string; product?: string | null } | null;
  /** Today's mid-market rate, and the 30-day chart when one could be drawn. */
  reference: number | null;
  chart: { png: Buffer; caption: string } | null;
  plan: Plan | null;
  /** Only used to word the "first update" line; defaults to now. */
  now?: Date;
  compareUrl: string;
  manageUrl: string;
  unsubscribeUrl: string;
}

function firstUpdate(frequency: AlertFrequency | null, now: Date): string {
  if (frequency === null) return "No scheduled digest. You'll hear from us only when your rate target is reached.";
  if (frequency === "smart") return `We email you when the best price moves by ${PRICE_CHANGE_PCT}% or more, at most once a day.`;
  const days = frequency === "daily" ? 1 : 7;
  const date = new Date(now.getTime() + days * 86_400_000).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return `Your first ${frequency} update arrives around ${date}.`;
}

function step(icon: keyof typeof ICON_CIDS, title: string, body: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 10px;border:1px solid ${LINE};border-radius:12px;">
    <tr>
      <td width="64" valign="top" style="padding:14px 0 14px 14px;"><img src="cid:${ICON_CIDS[icon]}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;"></td>
      <td valign="top" style="padding:14px 16px 14px 10px;font-size:14px;line-height:21px;color:${INK};"><strong>${escapeHtml(title)}</strong><br><span style="color:${MUTED};font-size:13px;">${escapeHtml(body)}</span></td>
    </tr>
  </table>`;
}

/**
 * "You're subscribed": sent the moment someone turns rate updates on. Laid out like a
 * bank's confirmation notice: a clear status, a table of exactly what was set up,
 * today's price with the 30-day chart, and what happens next. Every picture travels
 * inside the message, so opening it fetches nothing.
 */
export function createSubscribedEmail(input: SubscribedEmailInput): MailMessage {
  const { from, toCurrency } = input;
  const pair = `${from} → ${toCurrency}`;
  const sent = formatMoney(input.amount, from);
  const mode = input.frequency ? `${FREQUENCY_LABEL[input.frequency]} updates` : "Rate target only";
  const targetText = input.targetRate ? `1 ${from} = ${input.targetRate.toLocaleString("en-US", { maximumFractionDigits: input.targetRate >= 10 ? 2 : 4 })} ${toCurrency}` : null;
  const now = input.now ?? new Date();
  const started = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const best = input.best;
  const via = best ? best.product ?? best.providerName : null;
  const plan = planLine(input.plan, input.frequency ?? "weekly");

  const details = priceTable("Subscription details", [
    { label: "Route", value: pair },
    { label: "Transfer amount", value: sent },
    { label: "Updates", value: mode },
    ...(targetText ? [{ label: "Rate alert", detail: "We email once when it is reached", value: targetText }] : []),
    { label: "Sent to", value: input.to },
    { label: "Started", value: started },
    { label: "Status", value: "Active", strong: true },
  ]);

  const today = best
    ? `<p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:1.4px;color:${MUTED};text-align:center;">WHERE PRICES STAND TODAY</p>
       <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 14px;border:1px solid ${LINE};border-radius:14px;background:#faf8f3;">
         <tr>
           <td valign="top" style="padding:16px 8px 16px 18px;font-size:14px;line-height:21px;color:${INK};"><strong>${escapeHtml(via!)}</strong><br><span style="font-size:12.5px;color:${MUTED};">cheapest complete price for ${escapeHtml(sent)}</span></td>
           <td align="right" valign="top" style="padding:14px 18px 14px 8px;white-space:nowrap;"><span style="font-size:11px;font-weight:700;letter-spacing:1px;color:${MUTED};">RECIPIENT GETS</span><br><span style="font-size:22px;font-weight:800;color:${INK};">${escapeHtml(formatMoney(best.amount, toCurrency))}</span></td>
         </tr>
       </table>`
    : `<p style="margin:0 0 14px;padding:14px 16px;border-radius:12px;background:#f7f5f0;font-size:13px;line-height:20px;color:${MUTED};">No provider has a complete price for this transfer yet. Your first update goes out as soon as one does.</p>`;
  const rate = input.reference
    ? `<p style="margin:0 0 4px;font-size:13px;color:${MUTED};text-align:center;">Today’s exchange rate (mid-market)</p>
       <p style="margin:0 0 12px;font-size:24px;font-weight:800;color:${INK};text-align:center;">1 ${escapeHtml(from)} = ${escapeHtml(input.reference.toLocaleString("en-US", { maximumSignificantDigits: 6 }))} ${escapeHtml(toCurrency)}</p>`
    : "";
  const chart = input.chart
    ? `${rate}<img src="cid:${CHART_CID}" width="496" alt="${escapeHtml(input.chart.caption)}" style="display:block;width:100%;max-width:496px;height:auto;margin:0 auto 6px;border-radius:10px;"><p style="margin:0 0 22px;font-size:12px;line-height:18px;color:${MUTED};text-align:center;">${escapeHtml(input.chart.caption)}</p>`
    : rate;

  const next = [
    step("bell", "Your first update", firstUpdate(input.frequency, now)),
    step("compare", "What each update shows", "The three cheapest providers for your amount, with a link to each, and a 30-day chart of the rate."),
    step("lock", "You stay in control", "Change how often you hear from us, or unsubscribe in one click. Railor never moves your money."),
  ].join("\n");

  const body = `${details}${today}${chart}
    <p style="margin:6px 0 12px;font-size:11px;font-weight:700;letter-spacing:1.4px;color:${MUTED};">WHAT HAPPENS NEXT</p>
    ${next}
    <div style="height:14px;font-size:0;line-height:0;">&nbsp;</div>`;

  const subject = input.frequency
    ? `You’re subscribed: ${FREQUENCY_LABEL[input.frequency].toLowerCase()} ${pair} rate updates`
    : `You’re subscribed: ${pair} rate alert`;

  return {
    to: input.to,
    subject,
    headers: unsubscribeHeaders(input.unsubscribeUrl),
    text: [
      `SUBSCRIPTION CONFIRMED · ${pair}`,
      "",
      "You’re subscribed. Here is what you set up:",
      `  Route:           ${pair}`,
      `  Transfer amount: ${sent}`,
      `  Updates:         ${mode}`,
      ...(targetText ? [`  Rate alert:      ${targetText}`] : []),
      `  Sent to:         ${input.to}`,
      `  Started:         ${started}`,
      "  Status:          Active",
      "",
      best ? `Today the cheapest complete price is ${formatMoney(best.amount, toCurrency)} for ${sent}, via ${via}.` : "No provider has a complete price for this transfer yet. Your first update goes out as soon as one does.",
      ...(input.reference ? [`Today's mid-market rate: 1 ${from} = ${input.reference.toLocaleString("en-US", { maximumSignificantDigits: 6 })} ${toCurrency}`] : []),
      "",
      "What happens next:",
      `- ${firstUpdate(input.frequency, now)}`,
      "- Each update shows the three cheapest providers for your amount, with a link to each.",
      "- Change how often you hear from us, or unsubscribe in one click. Railor never moves your money.",
      "",
      `View this route: ${input.compareUrl}`,
      plan.text,
      `Change alerts: ${input.manageUrl}`,
      `Unsubscribe: ${input.unsubscribeUrl}`,
      "",
      `Railor — ${WEBSITE}`,
    ].join("\n"),
    attachments: [
      ...logoAttachments,
      ...(["bell", "compare", "lock"] as const).map((name) => ({ filename: `icon-${name}.png`, content: Buffer.from(art[name], "base64"), cid: ICON_CIDS[name], contentType: "image/png" as const, contentDisposition: "inline" as const })),
      ...(input.chart ? [{ filename: "rate-chart.png", content: input.chart.png, cid: CHART_CID, contentType: "image/png" as const, contentDisposition: "inline" as const }] : []),
    ],
    html: emailDocument({
      preheader: input.frequency ? `${FREQUENCY_LABEL[input.frequency]} ${pair} updates are on. ${firstUpdate(input.frequency, now)}` : `Your ${pair} rate alert is on.`,
      badge: "Subscription confirmed",
      eyebrow: `${pair} · ${mode}`,
      hero: "You’re subscribed",
      lead: `We’ll keep an eye on <strong style="color:${INK};">${escapeHtml(sent)} to ${escapeHtml(toCurrency)}</strong> for you. Here’s exactly what you set up and where prices stand right now.`,
      extra: `<span style="display:inline-block;padding:5px 11px;border-radius:999px;background:#e5f5ec;color:#0b7a43;font-size:13px;font-weight:700;line-height:18px;">&#9679;&nbsp;Active</span>`,
      body,
      cta: { label: "View this route on Railor", url: input.compareUrl },
      note: `${plan.html} <a href="${escapeHtml(input.manageUrl)}" style="color:${ORANGE};font-weight:700;">Change alerts</a>`,
      footer: { manageUrl: input.manageUrl, unsubscribeUrl: input.unsubscribeUrl, reason: "You get this because you turned on rate updates on Railor." },
    }),
  };
}
