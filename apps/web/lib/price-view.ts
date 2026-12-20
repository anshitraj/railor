import type { PriceCheckResult, PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { freshComparison, isCashFirstProvider, providerIdentity } from "./price-display";
import { isUnquotedFxSpread } from "./fee-level";
import { hasMissingFee, isFxOnlyReference } from "./price-sort";

export function isComparablePayout(row: PriceRow): row is PriceRow & { recipientAmount: number } {
  return row.recipientAmount != null && Number.isFinite(row.recipientAmount)
    && row.recipientAmount > 0 && row.profileAssessment?.status !== "not_supported"
    && (row.basis === "live_public" ? isCompleteLivePublicQuote(row)
      : !row.partial && row.costComplete !== false && !row.missing?.length)
    && !row.publicOffer && !row.feeItems?.some(item => item.amount < 0)
    && !row.webChecks?.some(check => check.state === "contradicted")
    && !hasMissingFee(row) && !isFxOnlyReference(row) && !isCashFirstProvider(row.providerSlug, row)
    && row.basis !== "market_estimate" && row.profileAssessment?.priceApplicable !== false;
}

/** Keep the source records for research, but don't present a mid-market calculation as a quote. */
export function comparisonView(result: PriceCheckResult | null, now: number) {
  const view = priceView(result, now);
  const reference = result?.reference?.rate;
  const gross = reference && result?.input?.amount ? reference * result.input.amount : null;
  const quotes = view.quotes.filter(row => {
    if (!Number.isFinite(row.recipientAmount) || isUnquotedFxSpread(row)) return false;
    const incomplete = row.partial || row.costComplete === false || row.missing?.length || hasMissingFee(row);
    const atReference = gross != null && Math.abs(row.recipientAmount! - gross) < 0.005;
    return !(incomplete && (row.feeAmount === 0 || hasMissingFee(row)) &&
      (atReference || (row.basis === "published" && (row.rate == null || row.rate === reference))));
  });
  const best = quotes.filter(isComparablePayout).sort((a, b) =>
    b.recipientAmount - a.recipientAmount || a.providerName.localeCompare(b.providerName))[0] ?? null;
  return { ...view, quotes, best };
}

/**
 * Which rows of a price check a person may see, and which one is best.
 *
 * Shared by every price surface (the full price check, the homepage
 * calculator and the workspace quick quote) so a provider hidden for a
 * profile on one screen is never shown as "best" on another:
 *   - rows the profile rules say this person cannot use are excluded;
 *   - expired quotes and expired public offers disappear;
 *   - a consumer estimate only counts as a quote when it is fresh and
 *     describes exactly this request.
 */
export function priceView(result: PriceCheckResult | null, now: number) {
  if (!result) return { quotes: [] as PriceRow[], estimates: [] as PriceRow[], excluded: [] as PriceRow[], best: null as PriceRow | null };
  const visible = (row: PriceRow) =>
    row.profileAssessment?.status !== "not_supported" &&
    (!row.expiresAt || Date.parse(row.expiresAt) > now) &&
    (!row.publicOffer || Date.parse(row.publicOffer.displayUntil) > now);
  const currentProviders = new Set(result.rows.filter(row => row.basis !== "market_estimate" && row.recipientAmount !== null && visible(row)).map(row => providerIdentity(row.providerSlug)));
  const quotes = result.rows.filter((row) =>
    (row.basis !== "market_estimate" || (freshComparison(row, result.input, now) && !currentProviders.has(providerIdentity(row.providerSlug)))) &&
    visible(row));
  const estimates = result.rows.filter((row) => row.basis === "market_estimate" && !quotes.some((quote) => quote.providerSlug === row.providerSlug) && visible(row));
  const excluded = result.rows.filter((row) => row.profileAssessment?.status === "not_supported");
  const nonCashBest = quotes.find((row) => row.shortfall != null && !isCashFirstProvider(row.providerSlug)) ?? null;
  const best = nonCashBest ?? quotes.find((row) => row.shortfall === 0) ?? null;
  return { quotes, estimates, excluded, best };
}

/** The next instant at which a currently displayed quote could become stale. */
export function nextPriceExpiry(result: PriceCheckResult | null, now: number): number {
  let next = Infinity;
  for (const row of result?.rows ?? []) {
    for (const value of [row.expiresAt, row.publicOffer?.displayUntil, row.publicComparison?.freshUntil]) {
      if (!value) continue;
      const at = Date.parse(value);
      if (at > now && at < next) next = at;
    }
  }
  return next;
}

/** Plain-language data status for a basis (rows with a known completeness use pricingSourceLabel). */
export const BASIS_LABEL: Record<PriceRow["basis"], string> = {
  exact: "Account quote",
  live_public: "Market reference",
  published: "Published estimate",
  market_estimate: "Market reference",
};
