import type { PriceCheckResult, PriceRow } from "@railor/core";
import { hasPromotion, priceCollectedLabel, providerIdentity, pricingSourceLabel } from "../price-display";
import { comparisonView } from "../price-view";
import { providerFacts } from "../provider-facts";

export interface RankedProvider {
  slug: string;
  name: string;
  logoUrl?: string;
  /** What the recipient receives, in the destination currency. */
  amount: number;
  /** Where the price comes from, in the words the price check uses. */
  label: string;
  comparable: boolean;
  fee: string | null;
  observedAt: string;
  collected: string;
  /** A better rate offered to new customers on a first transfer. */
  offer: boolean;
  /** A dated consumer estimate rather than a current price. */
  dated: boolean;
  delivery: string | null;
  /** Share of the amount lost to fees and the exchange rate, when every cost is known. */
  costPct: number | null;
}

const describe = (row: PriceRow, comparable: boolean, now: number, from?: string, to?: string): RankedProvider => {
  const slug = providerIdentity(row.providerSlug);
  const delivery = row.delivery ?? (from && to ? providerFacts(slug, { from, to })?.delivery?.label ?? null : null);
  return {
    slug,
    name: row.providerName.split(" · ")[0]!,
    ...(row.logoUrl ? { logoUrl: row.logoUrl } : {}),
    amount: row.recipientAmount!,
    label: row.basis === "market_estimate" ? "Dated estimate" : pricingSourceLabel(row, now),
    comparable,
    fee: row.feeAmount != null && row.feeCurrency ? `${row.feeAmount} ${row.feeCurrency}` : null,
    observedAt: row.observedAt,
    collected: priceCollectedLabel(row),
    offer: hasPromotion(row),
    dated: row.basis === "market_estimate",
    delivery,
    costPct: comparable ? row.totalCostPct : null,
  };
};

/** Places kept for first-transfer offers, so a long list of regular prices cannot push every offer off. */
const OFFER_PLACES = 3;

/**
 * Only the comparison's ranked rows may display a numbered payout.
 * Other providers appear by name without a rank or a promised amount.
 */
export function rankProviders(result: PriceCheckResult | null, now: number, limit = 10): RankedProvider[] {
  const { ranked, quotes } = comparisonView(result, now);
  const comparable = new Set<PriceRow>(ranked);
  const references = quotes.filter(row => !comparable.has(row))
    .sort((a, b) => Number(hasPromotion(a)) - Number(hasPromotion(b)) || a.providerName.localeCompare(b.providerName));
  const from = result?.input?.sourceCurrency;
  const to = result?.input?.destinationCurrency;
  const seen = new Set<string>();
  // Regular rows go first, so a provider with both is listed at the price it charges every time.
  const providers = [...ranked, ...references]
    .map((row) => describe(row, comparable.has(row), now, from, to))
    .filter((provider) => {
      if (seen.has(provider.slug)) return false;
      seen.add(provider.slug);
      return true;
    });
  const offers = providers.filter((provider) => provider.offer);
  const minimum = Math.min(limit, ranked.length > 0 ? 1 : 0);
  const regular = providers.filter((provider) => !provider.offer).slice(0, Math.max(minimum, limit - Math.min(offers.length, OFFER_PLACES)));
  return [...regular, ...offers.slice(0, limit - regular.length)];
}
