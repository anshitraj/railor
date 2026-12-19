import "server-only";
import type { PriceCheckInput, PriceCheckResult } from "@railor/core";
import type { MailMessage } from "./mail";
import { renderRateChart } from "./emails/rate-chart";
import { createBusinessRateEmail } from "./emails/business-rate";
import { providerDelivery } from "./delivery-window";
import { createRateUpdateEmail } from "./emails/rate-update";
import { createSubscribedEmail, type SubscribedEmailInput } from "./emails/rate-subscribed";
import { goHref } from "./provider-go";
import type { AlertFrequency, Plan } from "./plans";
import { completePrices, type DigestReason } from "./rate-alert-rules";
import { loadRateHistory } from "./rate-history";

export interface ComposeInput {
  to: string;
  priceInput: Pick<PriceCheckInput, "sourceCurrency" | "destinationCurrency" | "amount" | "context">;
  result: Pick<PriceCheckResult, "rows" | "reference">;
  /** Watch one provider only, for a saved provider corridor. */
  providerSlug?: string;
  frequency: AlertFrequency;
  reason: DigestReason;
  /** For a rate-target email: the rate the person asked to be told about. */
  targetRate?: number;
  previousAmount: number | null;
  plan: Plan | null;
  origin: string;
  compareUrl: string;
  manageUrl: string;
  unsubscribeUrl: string;
}

/** The mid-market rate over the last 30 days as a picture and a caption, or null when it can't be drawn. */
async function thirtyDayChart(from: string, to: string): Promise<{ png: Buffer; caption: string } | null> {
  try {
    const history = await loadRateHistory({ mode: "bank", from, to, days: 30 });
    const points = history.points.flatMap((point) => (point.rate === null ? [] : [{ date: point.date, rate: point.rate }]));
    const png = await renderRateChart(points);
    return png ? { png, caption: `Evolution of the ${from} to ${to} mid-market rate over the past 30 days (${history.source})` } : null;
  } catch {
    return null;
  }
}

/**
 * Builds one rate update from a price check: the cheapest providers with their
 * redirect links, today's mid-market rate and its 30-day chart. Returns null
 * when no provider has a complete price, so nobody is emailed an empty update.
 */
export async function composeRateUpdate(input: ComposeInput): Promise<MailMessage | null> {
  const { sourceCurrency: from, destinationCurrency: to, amount } = input.priceInput;
  const business = input.priceInput.context?.profile === "business";
  const rows = business ? input.result.rows.map(row => ({ ...row, delivery: providerDelivery(row) })) : input.result.rows;
  const eligible = completePrices(rows, input.providerSlug);
  // One payout per provider, including when it publishes multiple payment products.
  const seen = new Set<string>();
  const prices = business ? eligible.filter(price => {
    if (seen.has(price.providerSlug)) return false;
    seen.add(price.providerSlug);
    return true;
  }) : eligible;
  if (!prices.length) return null;
  const offers = prices.slice(0, 3).map((price) => {
    const path = goHref(price.providerSlug, { from, to, amount });
    return { ...price, href: path ? `${input.origin}${path}` : null };
  });
  const render = business ? createBusinessRateEmail : createRateUpdateEmail;
  return render({
    to: input.to, from, toCurrency: to, amount, frequency: input.frequency, reason: input.reason,
    ...(input.targetRate !== undefined ? { targetRate: input.targetRate } : {}),
    offers, compared: prices.length, reference: input.result.reference?.rate ?? null,
    chart: await thirtyDayChart(from, to), previousAmount: input.previousAmount, plan: input.plan,
    compareUrl: input.compareUrl, manageUrl: input.manageUrl, unsubscribeUrl: input.unsubscribeUrl, plansUrl: `${input.origin}/pricing`,
  });
}

/** The "You're subscribed" confirmation, with today's price and the 30-day chart when they can be had. */
export async function composeSubscribedEmail(input: Omit<SubscribedEmailInput, "chart">): Promise<MailMessage> {
  return createSubscribedEmail({ ...input, chart: await thirtyDayChart(input.from, input.toCurrency) });
}
