import type { PriceCheckResult, PriceRow } from "@railor/core";
import { isUnquotedFxSpread } from "../fee-level";
import { providerIdentity, pricingSourceLabel } from "../price-display";
import { isPartialPublishedReference } from "../price-sort";
import { priceView } from "../price-view";
import { providerFacts } from "../provider-facts";

export interface RankedProvider {
  slug: string;
  name: string;
  logoUrl?: string;
  /** What the recipient receives, in the destination currency. */
  amount: number;
  /** Where the price comes from, in the words the price check uses. */
  label: string;
  /** A better rate offered to new customers on a first transfer. */
  offer: boolean;
  /** A dated consumer estimate rather than a current price. */
  dated: boolean;
  delivery: string | null;
  /** Share of the amount lost to fees and the exchange rate, when every cost is known. */
  costPct: number | null;
}

const describe = (row: PriceRow, now: number, from?: string, to?: string): RankedProvider => {
  const slug = providerIdentity(row.providerSlug);
  const delivery = row.delivery ?? (from && to ? providerFacts(slug, { from, to })?.delivery?.label ?? null : null);
  return {
    slug,
    name: row.providerName.split(" · ")[0]!,
    ...(row.logoUrl ? { logoUrl: row.logoUrl } : {}),
    amount: row.recipientAmount!,
    label: row.basis === "market_estimate" ? "Dated estimate" : pricingSourceLabel(row, now),
    offer: Boolean(row.publicOffer),
    dated: row.basis === "market_estimate",
    delivery,
    costPct: row.partial || row.costComplete === false || row.totalCostPct === null ? null : row.totalCostPct,
  };
};

/** Places kept for first-transfer offers, so a long list of regular prices cannot push every offer off. */
const OFFER_PLACES = 3;

/**
 * The providers a person could use, best first: live/complete prices ordered by what
 * arrives, then partial published references, then dated estimates (never ranked above a current price), one row
 * per provider. First-transfer offers are one-time prices, so they follow every regular price.
 * Uses the same visibility rules as every other price screen.
 */
export function rankProviders(result: PriceCheckResult | null, now: number, limit = 10): RankedProvider[] {
  const { quotes, estimates } = priceView(result, now);
  const priced = [...quotes, ...estimates].filter((row) => row.recipientAmount !== null);
  const byAmount = (a: PriceRow, b: PriceRow) => b.recipientAmount! - a.recipientAmount!;
  const complete = priced.filter((row) => row.basis !== "market_estimate" && !isPartialPublishedReference(row)).sort(byAmount);
  const partialPublished = priced.filter((row) => isPartialPublishedReference(row)).sort((a, b) => {
    const aUnquoted = isUnquotedFxSpread(a) ? 1 : 0;
    const bUnquoted = isUnquotedFxSpread(b) ? 1 : 0;
    if (aUnquoted !== bUnquoted) return aUnquoted - bUnquoted;
    return byAmount(a, b);
  });
  const dated = priced.filter((row) => row.basis === "market_estimate").sort(byAmount);
  const ordered = [...complete, ...partialPublished, ...dated];
  const from = result?.input?.sourceCurrency;
  const to = result?.input?.destinationCurrency;
  const seen = new Set<string>();
  // Regular rows go first, so a provider with both is listed at the price it charges every time.
  const providers = [...ordered.filter((row) => !row.publicOffer), ...ordered.filter((row) => row.publicOffer)]
    .map((row) => describe(row, now, from, to))
    .filter((provider) => {
      if (seen.has(provider.slug)) return false;
      seen.add(provider.slug);
      return true;
    });
  const offers = providers.filter((provider) => provider.offer);
  const regular = providers.filter((provider) => !provider.offer).slice(0, Math.max(0, limit - Math.min(offers.length, OFFER_PLACES)));
  return [...regular, ...offers.slice(0, limit - regular.length)];
}
