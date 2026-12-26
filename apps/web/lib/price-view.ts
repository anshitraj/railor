import type { PriceCheckResult, PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { currentPrice, freshComparison, hasPromotion, isCashFirstProvider, providerIdentity, QUOTE_AGE_LIMIT, RATE_AGE_LIMIT } from "./price-display";
import { isUnquotedFxSpread } from "./fee-level";
import { hasMissingFee, isFxOnlyReference } from "./price-sort";

export function isComparablePayout(row: PriceRow): row is PriceRow & { recipientAmount: number } {
  return row.recipientAmount != null && Number.isFinite(row.recipientAmount)
    && row.recipientAmount > 0 && row.profileAssessment?.status !== "not_supported"
    && (row.basis !== "live_public" || isCompleteLivePublicQuote(row))
    && !hasPromotion(row)
    && !row.webChecks?.some(check => check.state === "contradicted")
    && !row.partial && row.costComplete !== false && !row.missing?.length
    && !hasMissingFee(row) && !isFxOnlyReference(row) && !isCashFirstProvider(row.providerSlug, row)
    && row.basis !== "market_estimate" && row.profileAssessment?.priceApplicable !== false;
}

/** Keep the source records for research, but don't present a mid-market calculation as a quote. */
export function comparisonView(result: PriceCheckResult | null, now: number) {
  const stale: PriceRow[] = [];
  const conflicted: PriceRow[] = [];
  const mismatched: PriceRow[] = [];
  // Dated and mismatched observations remain available to the evidence views.
  // They must not be selectable as a price for this transfer, even by a saved link.
  const current = result?.rows.filter(row => {
    if (row.profileAssessment?.status === "not_supported") return true;
    if (row.webChecks?.some(check => check.state === "contradicted")) {
      conflicted.push(row);
      return false;
    }
    const context = result.input?.context;
    const scope = row.optionScope;
    const senderProfile = context?.profile === "sole_proprietor" ? "business" : context?.profile;
    // A receiver's profile says nothing about the sender's account. The echoed
    // amount and currencies must match in either direction.
    if ((scope && (scope.amount !== result.input?.amount || scope.from !== result.input.sourceCurrency ||
        scope.to !== result.input.destinationCurrency)) ||
      (context?.direction === "send" && ((row.senderCountry && row.senderCountry !== context.country) ||
        (row.requestedProfile && row.requestedProfile !== senderProfile) || (scope && scope.profile !== senderProfile)))) {
      mismatched.push(row);
      return false;
    }
    if (row.basis === "market_estimate" && !freshComparison(row, result.input, now)) return false;
    if (!currentPrice(row, now)) {
      stale.push(row);
      return false;
    }
    return true;
  });
  const view = priceView(result && current ? { ...result, rows: current } : null, now);
  const reference = result?.reference?.rate;
  const gross = reference && result?.input?.amount ? reference * result.input.amount : null;
  const quotes = view.quotes.filter(row => {
    if (row.recipientAmount == null || !Number.isFinite(row.recipientAmount) || row.recipientAmount <= 0 || isUnquotedFxSpread(row)) return false;
    const incomplete = row.partial || row.costComplete === false || row.missing?.length || hasMissingFee(row);
    const atReference = gross != null && Math.abs(row.recipientAmount! - gross) < 0.005;
    return !(incomplete && (row.feeAmount === 0 || hasMissingFee(row)) &&
      (atReference || (row.basis === "published" && (row.rate == null || row.rate === reference))));
  });
  const ranked = quotes.filter(isComparablePayout).sort((a, b) =>
    b.recipientAmount - a.recipientAmount || a.providerName.localeCompare(b.providerName));
  return { ...view, quotes, ranked, best: ranked[0] ?? null, stale, conflicted, mismatched };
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
  const estimateExpiry = Date.parse(result?.supplierEstimate?.expiresAt ?? "");
  if (estimateExpiry > now) next = estimateExpiry;
  if (result?.reference) {
    const expiry = referenceExpiry(result.reference);
    if (expiry > now && expiry < next) next = expiry;
  }
  for (const row of result?.rows ?? []) {
    if (row.basis === "live_public" || row.basis === "exact") {
      const expires = Date.parse(row.observedAt) + QUOTE_AGE_LIMIT;
      if (expires > now && expires < next) next = expires;
    }
    if (row.rateSource) {
      const expires = Date.parse(row.rateSource.observedAt) + RATE_AGE_LIMIT;
      if (expires > now && expires < next) next = expires;
    }
    for (const value of [row.expiresAt, row.publicOffer?.displayUntil, row.publicComparison?.freshUntil]) {
      if (!value) continue;
      const at = Date.parse(value);
      if (at > now && at < next) next = at;
    }
  }
  return next;
}

function referenceExpiry(reference: NonNullable<PriceCheckResult["reference"]>) {
  const daily = reference.source?.startsWith("Daily ");
  return Date.parse(reference.observedAt) + (daily ? RATE_AGE_LIMIT : QUOTE_AGE_LIMIT);
}

/** A benchmark can explain a missing payout. It is never a provider row. */
export function currentReference(reference: PriceCheckResult["reference"] | undefined, now: number) {
  return reference && reference.source?.trim() && Number.isFinite(reference.rate) && reference.rate > 0
    && Date.parse(reference.observedAt) <= now && now < referenceExpiry(reference) ? reference : null;
}

/** Plain-language data status for a basis (rows with a known completeness use pricingSourceLabel). */
export const BASIS_LABEL: Record<PriceRow["basis"], string> = {
  exact: "Account quote",
  live_public: "Public quote",
  published: "Published estimate",
  market_estimate: "Comparison estimate",
};
