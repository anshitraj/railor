import type { MarketCoverage, MarketCoverageProvider, PriceRow, PriceUnavailable } from "@railor/core";

export interface CapturedFee {
  providerSlug: string;
  summary: string;
  product: string;
  destinationCurrency: string | null;
  sourceUrl: string | null;
  observedAt: string | null;
}

function sourceLink(value: string | null) {
  try { const url = new URL(value ?? ""); return ["https:", "http:"].includes(url.protocol) ? url.href : null; } catch { return null; }
}

/** A fee statement can explain a gap, but never creates a numeric quote. */
export function attachMarketPricingEvidence(coverage: MarketCoverage, currency: string, rows: PriceRow[], unavailable: PriceUnavailable[], captured: CapturedFee[]): MarketCoverage {
  // Index once for both the destination list and the full searchable catalog.
  // Preserve the first matching price/reason and the original evidence order.
  const prices = new Map<string, PriceRow>();
  for (const row of rows) {
    const slug = row.providerSlug.replace(/^market:/, "");
    if (!prices.has(slug) && row.recipientAmount !== null && row.profileAssessment?.status !== "not_supported") prices.set(slug, row);
  }
  const reasons = new Map<string, PriceUnavailable>();
  for (const row of unavailable) if (!reasons.has(row.providerSlug)) reasons.set(row.providerSlug, row);
  const fees = new Map<string, CapturedFee[]>();
  for (const fee of captured) {
    if (fee.destinationCurrency && fee.destinationCurrency !== currency) continue;
    const group = fees.get(fee.providerSlug);
    if (group) group.push(fee);
    else fees.set(fee.providerSlug, [fee]);
  }
  const attach = (provider: MarketCoverageProvider) => {
    const price = prices.get(provider.providerSlug);
    const missing = reasons.get(provider.providerSlug);
    const seen = new Set<string>();
    const feeEvidence = [...(provider.feeEvidence ?? []), ...(fees.get(provider.providerSlug) ?? [])].flatMap(fee => {
      const key = `${fee.product}:${fee.summary}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ summary: fee.summary, product: fee.product, sourceUrl: sourceLink(fee.sourceUrl), observedAt: fee.observedAt }];
    });
    const pricingStatus = price
      ? { label: price.basis === "published" ? "Published estimate" : price.basis === "market_estimate" ? "Dated market reference" : "Public price found", reason: price.basis === "market_estimate" ? "See Market view for the collected price, its date, and funding conditions." : price.partial ? "Some fees or profile rules still need confirmation. Open the price details." : "Open the amount, fee and collection time in Prices." }
      : { label: missing?.connectable ? "Account quote required" : feeEvidence.length ? "Published fee details" : "Public total unconfirmed", reason: missing?.reason ?? "The public sources don’t establish a payout amount and fee for this setup." };
    if (provider.pricingReviewedAt && provider.pricingStatus) {
      const status = provider.pricingStatus;
      return { ...provider, feeEvidence, pricingStatus: missing && missing.reason !== status.reason ? { ...status, reason: status.reason + " " + missing.reason } : status };
    }
    return { ...provider, feeEvidence, pricingStatus: (provider.discoverySources?.length || provider.currencyMatch === "unverified") && !price && !missing ? provider.pricingStatus ?? pricingStatus : pricingStatus };
  };
  return { ...coverage, providers: coverage.providers.map(attach), ...(coverage.allProviders ? { allProviders: coverage.allProviders.map(attach) } : {}) };
}
