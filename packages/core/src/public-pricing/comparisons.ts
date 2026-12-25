import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { quotedDuration } from "./arrival.js";
import { revolutMinorUnitDecimals } from "./revolut.js";

/** Public observations keep their original amount, countries and collection time. */
export interface ComparisonFeed {
  amount?: number;
  sourceCurrency?: string;
  targetCurrency?: string;
  providers?: Array<{
    alias?: string; name?: string; type?: string;
    logos?: { normal?: { svgUrl?: string | null; pngUrl?: string | null }; circle?: { svgUrl?: string | null } };
    quotes?: Array<{ rate?: number; fee?: number; receivedAmount?: number; dateCollected?: string; sourceCountry?: string | null; targetCountry?: string | null; deliveryEstimation?: ComparisonDelivery | null }>;
  }>;
}
type ComparisonDelivery = {
  providerGivesEstimate?: boolean;
  duration?: { min?: string | null; max?: string | null } | null;
};

// Only elapsed days, hours, minutes and seconds have a fixed length. Reject
// calendar dates, open-ended ranges and default speeds invented by a feed.
function elapsedSeconds(value?: string | null) {
  if (!value || typeof value !== "string" || value.length > 48 || value.endsWith("T")) return null;
  const match = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!match || !match.slice(1).some(Boolean)) return null;
  const seconds = Number(match[1] ?? 0) * 86400 + Number(match[2] ?? 0) * 3600 +
    Number(match[3] ?? 0) * 60 + Number(match[4] ?? 0);
  return Number.isFinite(seconds) && seconds <= 366 * 86400 ? seconds : null;
}

function comparisonDuration(estimate?: ComparisonDelivery | null) {
  if (estimate?.providerGivesEstimate !== true) return null;
  const min = elapsedSeconds(estimate.duration?.min), max = elapsedSeconds(estimate.duration?.max);
  if (min == null || max == null || max <= 0 || min > max) return null;
  if (min === 0) {
    const ceiling = max < 60 ? Math.ceil(max) + " sec" : quotedDuration(max / 60);
    return ceiling && /^\d+ \w+$/.test(ceiling) ? "Up to " + ceiling : null;
  }
  if (min === max) return max < 60 ? Math.ceil(max) + " sec" : quotedDuration(max / 60);
  for (const [size, label] of [[86400, "days"], [3600, "hrs"], [60, "min"], [1, "sec"]] as const) {
    if (min % size === 0 && max % size === 0 && max / size < 1000) {
      return min / size + "–" + max / size + " " + label;
    }
  }
  return null;
}

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const country = (value: unknown) => typeof value === "string" && /^[A-Z]{2}$/.test(value) ? value : null;

export function comparisonRows(input: PriceCheckInput, body: ComparisonFeed): PriceRow[] {
  // Never rescale a sample or accept a response for another amount/pair.
  if ((body.amount !== undefined && body.amount !== input.amount)
    || (body.sourceCurrency !== undefined && body.sourceCurrency !== input.sourceCurrency)
    || (body.targetCurrency !== undefined && body.targetCurrency !== input.destinationCurrency)) return [];
  return (body.providers ?? []).flatMap((provider): PriceRow[] => {
    if (!provider.alias || provider.alias === "wise") return [];
    const quote = provider.quotes?.find(q => positive(q.receivedAmount) && (q.rate === undefined || positive(q.rate)));
    if (!quote) return [];
    const fee = typeof quote.fee === "number" && Number.isFinite(quote.fee) && quote.fee >= 0 && quote.fee < input.amount ? quote.fee : null;
    const time = quote.dateCollected ? Date.parse(quote.dateCollected) : NaN;
    const checkedAmount = body.amount === input.amount && body.sourceCurrency === input.sourceCurrency && body.targetCurrency === input.destinationCurrency;
    const hasCollectionTime = typeof quote.dateCollected === "string" && /T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(quote.dateCollected);
    const rate = positive(quote.rate) ? quote.rate : null;
    const isZeroDecimal = revolutMinorUnitDecimals(input.destinationCurrency) === 0;
    const tol = isZeroDecimal
      ? Math.max(0.55, quote.receivedAmount! * 0.0005)
      : Number.isInteger(quote.receivedAmount!)
        ? Math.max(0.55, quote.receivedAmount! * 0.00001)
        : Math.max(.02, quote.receivedAmount! * .00001);
    const arithmeticMatches = fee !== null && rate !== null && Math.abs((input.amount - fee) * rate - quote.receivedAmount!) <= tol;
    const sourceCountry = country(quote.sourceCountry), targetCountry = country(quote.targetCountry);
    return [{
      providerSlug: `market:${provider.alias}`, providerName: provider.name ?? provider.alias,
      logoUrl: provider.logos?.circle?.svgUrl ?? provider.logos?.normal?.svgUrl ?? provider.logos?.normal?.pngUrl ?? undefined,
      basis: "market_estimate", recipientAmount: quote.receivedAmount!, feeAmount: fee, feeCurrency: input.sourceCurrency,
      rate, totalCostPct: null, partial: !arithmeticMatches, delivery: comparisonDuration(quote.deliveryEstimation),
      observedAt: Number.isFinite(time) ? new Date(time).toISOString() : "",
      source: { label: "Wise public comparison", url: "https://wise.com/gb/compare/" },
      ...(checkedAmount && arithmeticMatches && hasCollectionTime && Number.isFinite(time) ? { publicComparison: {
        amount: input.amount, sourceCurrency: input.sourceCurrency, destinationCurrency: input.destinationCurrency,
        sourceCountry, destinationCountry: targetCountry, freshUntil: new Date(time + 86_400_000).toISOString(),
      } } : {}),
      notes: [
        `Collected by Wise from ${provider.name ?? provider.alias}'s public pricing. This is a dated third-party observation, not a provider account quote.`,
        `Observed corridor: ${sourceCountry ?? "sender country not supplied"} → ${targetCountry ?? "recipient country not supplied"}.`,
        "Consumer reference. Funding method, first-transfer promotions and customer eligibility are not supplied by this feed. Confirm them with the provider; business pricing may differ.",
      ],
    }];
  });
}
