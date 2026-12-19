import { isActionableCompleteQuote, type PriceBasis, type QuoteCompletenessInput } from "@railor/core";
import { goHref } from "./provider-go";

/** The fields of a priced row the API summary reads. */
export interface SummaryRow {
  providerSlug: string;
  providerName: string;
  basis: PriceBasis | string;
  recipientAmount: number | null;
  feeAmount: number | null;
  feeCurrency: string | null;
  rate?: number | null;
  partial: boolean;
  costComplete?: boolean;
  missing?: string[];
  publicOffer?: unknown;
  profileAssessment?: { status: string; priceApplicable?: boolean } | null;
}

export interface PriceSummary {
  best: { provider: string; provider_name: string; recipient_amount: number; link: string | null } | null;
  lowest_fee: { provider: string; provider_name: string; fee_amount: number; fee_currency: string } | null;
  /** How much more the best option delivers than the worst complete one, in the destination currency. */
  spread: { amount: number; vs_provider: string; vs_provider_name: string } | null;
  /** Complete, eligible, everyday prices that the ranking used. First-transfer offers and estimates are left out. */
  ranked_count: number;
  /** One plain sentence an app or an agent can show as it is. */
  text: string;
}

const money = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A comparable row: the full cost is known, it is an everyday price (no welcome offer), and the profile can use it. */
export function rankable(row: SummaryRow): row is SummaryRow & { recipientAmount: number } {
  if (typeof row.recipientAmount !== "number" || !Number.isFinite(row.recipientAmount) || row.recipientAmount <= 0) return false;
  if (row.basis === "market_estimate" || row.publicOffer) return false;
  return isActionableCompleteQuote({
    providerSlug: row.providerSlug,
    basis: row.basis as PriceBasis,
    recipientAmount: row.recipientAmount,
    feeAmount: row.feeAmount,
    rate: row.rate ?? null,
    partial: row.partial,
    costComplete: row.costComplete,
    missing: row.missing,
    profileAssessment: (row.profileAssessment ?? undefined) as QuoteCompletenessInput["profileAssessment"],
  });
}

/** Railor's tracked hand-off to the provider for this transfer, absolute; null when Railor has no site for it. */
export function providerLink(origin: string, slug: string, transfer: { from: string; to: string; amount: number }): string | null {
  const path = goHref(slug, transfer);
  return path ? `${origin}${path}${path.includes("?") ? "&" : "?"}src=api` : null;
}

export function summarizePrices(rows: SummaryRow[], input: { sourceCurrency: string; destinationCurrency: string; amount: number }, origin: string): PriceSummary {
  const ranked = rows.filter(rankable).sort((a, b) => b.recipientAmount - a.recipientAmount);
  const top = ranked[0];
  const bottom = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;
  const transfer = { from: input.sourceCurrency, to: input.destinationCurrency, amount: input.amount };
  const withFee = ranked.filter((row) => row.feeAmount !== null && row.feeCurrency?.toUpperCase() === input.sourceCurrency.toUpperCase())
    .sort((a, b) => a.feeAmount! - b.feeAmount!);
  const lowest = withFee[0];
  const spread = top && bottom && top.recipientAmount > bottom.recipientAmount
    ? { amount: Math.round((top.recipientAmount - bottom.recipientAmount) * 100) / 100, vs_provider: bottom.providerSlug, vs_provider_name: bottom.providerName }
    : null;
  const send = `${money(input.amount)} ${input.sourceCurrency}`;
  const text = !top
    ? `No complete everyday price was found for ${send} to ${input.destinationCurrency}. See data for partial prices and estimates.`
    : `${top.providerName} delivers ${money(top.recipientAmount)} ${input.destinationCurrency} for ${send}`
      + (spread ? `, ${money(spread.amount)} ${input.destinationCurrency} more than ${spread.vs_provider_name}.` : ".");
  return {
    best: top ? { provider: top.providerSlug, provider_name: top.providerName, recipient_amount: top.recipientAmount, link: providerLink(origin, top.providerSlug, transfer) } : null,
    lowest_fee: lowest ? { provider: lowest.providerSlug, provider_name: lowest.providerName, fee_amount: lowest.feeAmount!, fee_currency: lowest.feeCurrency!.toUpperCase() } : null,
    spread,
    ranked_count: ranked.length,
    text,
  };
}

/** Seconds since a price was observed, or null when the time is unknown. */
export function ageSeconds(observedAt: string | Date | null | undefined, now = Date.now()): number | null {
  if (!observedAt) return null;
  const at = new Date(observedAt).getTime();
  return Number.isFinite(at) ? Math.max(Math.round((now - at) / 1000), 0) : null;
}
