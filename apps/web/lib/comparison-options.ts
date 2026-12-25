import type { PriceCheckInput, PriceCheckResult, PriceRow } from "@railor/core";
import { localEstimates } from "@railor/core/business-estimates";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { currentPrice, hasPromotion, providerIdentity } from "./price-display";
import { comparisonView, isComparablePayout } from "./price-view";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import type { Route } from "./fx-insights";
import { isBusinessReference } from "./fx-quotes";
import { matchesComparison, type QuoteInput } from "./provider-quote";

/** A first-party rate may be useful when a price is incomplete. It cannot
 * imply a net receipt, a confirmed funding method or customer eligibility. */
export function calculatorReference(row: PriceRow, input: PriceCheckInput, now: number) {
  const context = input.context;
  if (context?.direction !== "send" || row.basis !== "live_public" || row.side === "recipient" ||
    row.publicComparison || !row.rate || row.rate <= 0 || !Number.isFinite(row.rate) ||
    row.profileAssessment?.status !== "unconfirmed" || !row.source?.url?.startsWith("https://") ||
    input.destinationCountry !== CURRENCY_HOME_COUNTRY[input.destinationCurrency] ||
    context.country !== CURRENCY_HOME_COUNTRY[input.sourceCurrency] || hasPromotion(row)) return false;
  if (row.providerSlug === "wise") {
    if (context.profile === "business") return isBusinessReference(row, input, now);
    const scope = row.optionScope;
    return context.profile === "personal" && row.requestedProfile === "personal" &&
      scope?.from === input.sourceCurrency && scope.to === input.destinationCurrency &&
      scope.amount === input.amount && scope.profile === "personal" &&
      row.observedMethods?.payIn === "BANK_TRANSFER" && row.observedMethods.payOut === "BANK_TRANSFER";
  }
  if (row.senderCountry !== context.country) return false;
  if (row.providerSlug === "ofx") {
    const corporate = context.profile === "business";
    return row.product?.id === `ofx:${context.country.toLowerCase()}-${input.destinationCurrency.toLowerCase()}${corporate ? "-corporate" : ""}`;
  }
  if (context.profile === "business") {
    if (row.providerSlug === "onepip") {
      return Date.parse(row.expiresAt ?? "") > now && localEstimates(input, row).length === 1;
    }
    if (row.providerSlug === "transfergo") {
      const scope = row.optionScope;
      return context.purpose === "services" && row.requestedProfile === "business" &&
        scope?.profile === "business" && scope.from === input.sourceCurrency &&
        scope.to === input.destinationCurrency && scope.amount === input.amount &&
        row.product?.id === `transfergo:${context.country.toLowerCase()}-${input.destinationCountry?.toLowerCase()}-business` &&
        row.feeCurrency === input.sourceCurrency && row.feeAmount != null && row.feeAmount < input.amount &&
        !!row.observedMethods?.payIn && !!row.observedMethods.payOut;
    }
    return context.purpose === "services" && row.providerSlug === "airwallex" &&
      (row.product?.id === "airwallex:" + context.country.toLowerCase() + "-public-fx" ||
        (row.product?.id === "airwallex:" + context.country.toLowerCase() + "-swift-fx" &&
          row.paymentMethods?.includes("wire") === true && !row.paymentMethods.includes("local_bank") &&
          row.partial === true && row.costComplete === false && row.feeAmount === null));
  }
  return context.profile === "personal" && context.purpose === "personal" &&
    (row.product?.id === "bookmyforex:in-wire-tt" && row.providerSlug === "bookmyforex" ||
      row.costComplete === true && isCompleteLivePublicQuote(row) && row.feeCurrency === input.sourceCurrency &&
      row.feeAmount != null && row.feeAmount >= 0 && row.feeAmount < input.amount);
}

/** Compare the chosen transfer only. Prefer eligible payouts, then verified
 * calculator references in name order. Never sort references by gross value. */
export function comparisonOptions(result: PriceCheckResult | undefined, input: QuoteInput, now: number) {
  if (!result || !matchesComparison(result, input)) return [];
  const { ranked, quotes } = comparisonView(result, now);
  const references = quotes.filter(row => !isComparablePayout(row) && !hasPromotion(row) &&
    (row.feeAmount == null || (Number.isFinite(row.feeAmount) && row.feeAmount >= 0)) &&
    (calculatorReference(row, result.input, now) ||
      (row.profileAssessment?.priceApplicable === true && (row.basis === "market_estimate" ||
        (row.basis === "live_public" && !!row.source?.url?.startsWith("https://") && !!row.rate && Number.isFinite(row.rate) && row.rate > 0)))))
    .sort((a, b) => a.providerName.localeCompare(b.providerName));
  const seen = new Set<string>();
  return [...ranked, ...references].filter(row => {
    const id = providerIdentity(row.providerSlug);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** FX Monitor and public business previews may show indicative rates below
 * payouts. Alerts and exported payout rankings keep the stricter selection. */
export function businessRateReferences(result: PriceCheckResult | null, route: Route, now: number, limit = 3) {
  if (!result) return [];
  const input: QuoteInput = { from: route.from, to: route.to, amount: String(route.amount),
    direction: "send", profile: "business", method: "any" };
  return comparisonOptions(result, input, now)
    .filter(row => row.basis === "live_public" && !isComparablePayout(row) && !!row.rate)
    .slice(0, limit);
}

export function chooseProviders(choices: PriceRow[], selection: [string, string]) {
  const selected = selection.map((slug, i) => !slug || selection.indexOf(slug) !== i
    ? undefined : choices.find(row => providerIdentity(row.providerSlug) === slug));
  const available = choices.filter(row => !selected.includes(row));
  const rows = selected.map(row => row ?? available.shift()).filter((row): row is PriceRow => !!row);
  return { rows, substituted: selection.some((slug, i) => !!slug && !selected[i]) };
}

/** A fee schedule can still answer "what does it cost?" where no provider
 * confirms the conversion. Return no FX rate or calculated payout here. */
function applicableFees(result: PriceCheckResult | undefined, input: QuoteInput, now: number, choices: PriceRow[]) {
  if (!result || !matchesComparison(result, input)) return [];
  const seen = new Set(choices.map(row => providerIdentity(row.providerSlug)));
  const fees = [];
  for (const row of result.rows) {
    const slug = providerIdentity(row.providerSlug);
    if (!slug || seen.has(slug) || row.basis !== "published" || !row.partial ||
      !row.source?.url?.startsWith("https://") || !row.feeCurrency || !/^[A-Z]{3}$/.test(row.feeCurrency) ||
      row.feeAmount == null || !Number.isFinite(row.feeAmount) || row.feeAmount < 0 || (row.feeAmount === 0 && !isPublishedFee(row)) ||
      (row.feeCurrency === input.from && row.feeAmount >= Number(input.amount)) ||
      !(Date.parse(row.observedAt) <= now) || !currentPrice(row, now) || hasPromotion(row) ||
      row.profileAssessment?.status === "not_supported" ||
      (row.profileAssessment?.status === "documented" && !row.profileAssessment.priceApplicable) ||
      row.webChecks?.some(check => check.state === "contradicted") ||
      (result.input.context?.direction === "send" && (row.side === "recipient" ||
        (row.senderCountry && row.senderCountry !== result.input.context.country) ||
        (row.requestedProfile && row.requestedProfile !== input.profile))) ||
      (result.input.context?.direction === "receive" && row.side === "payer") ||
      (row.optionScope && (row.optionScope.from !== input.from || row.optionScope.to !== input.to ||
        row.optionScope.amount !== Number(input.amount) || row.optionScope.profile !== input.profile))) continue;
    seen.add(slug);
    fees.push(row);
  }
  return fees.sort((a, b) => a.providerName.localeCompare(b.providerName));
}

// Only directly sourced fee-only plans qualify for the provider menu.
// Exclude illustrations, FX-only rows and zeroes with no documented terms.
export function isPublishedFee(row: PriceRow) {
  return row.basis === "published" && row.publishedFeeOnly === true && row.partial &&
    row.costComplete === false && row.rate == null && row.recipientAmount == null &&
    !!row.feeBreakdown?.trim() && row.feeAmount != null && Number.isFinite(row.feeAmount) && row.feeAmount >= 0;
}

/** Display the cost of a margin once, separate from a fee paid on top. */
export function isFxMarginOnly(row: PriceRow) {
  return isPublishedFee(row) && !!row.feeItems?.length &&
    row.feeItems.every(item => item.includedInRate === true) &&
    Math.abs(row.feeItems.reduce((n, item) => n + item.amount, 0) - row.feeAmount!) < 1e-8;
}

/** A conversion fee is distinct from a bank transfer charge and a spread embedded in the rate. */
export function fxCostLabel(row: PriceRow) {
  if (isFxMarginOnly(row)) return "FX margin";
  return isPublishedFee(row) && row.publishedFeeKind === "conversion" ? "FX fee" : null;
}

export function selectableFees(result: PriceCheckResult | undefined, input: QuoteInput, now: number, choices: PriceRow[]) {
  return applicableFees(result, input, now, choices).filter(isPublishedFee);
}

/** A named tariff can be selected without displacing a default payout.
 * Only fall back to tariffs automatically if there are no provider rates. */
export function chooseComparison(choices: PriceRow[], fees: PriceRow[], selection: [string, string]) {
  const menu = [...choices, ...fees];
  const useFees = !choices.length || fees.some(row => selection.includes(providerIdentity(row.providerSlug)));
  const selected = chooseProviders(useFees ? menu : choices, selection);
  return { ...selected, menu, comparingFees: selected.rows.some(isPublishedFee) };
}

export function comparisonFeeSchedules(result: PriceCheckResult | undefined, input: QuoteInput, now: number, choices: PriceRow[]) {
  return applicableFees(result, input, now, choices).map(row => {
    const slug = providerIdentity(row.providerSlug);
    const terms = row.notes.find(note => note.startsWith("Fee: "))?.slice(5) ?? row.feeBreakdown;
    return { slug, name: row.providerName, url: row.source.url!, date: row.observedAt.slice(0, 10),
      amount: row.feeAmount!, currency: row.feeCurrency!, terms, missing: row.missing?.[0],
      ...(isFxMarginOnly(row) ? { margin: true } : {}), fxLabel: fxCostLabel(row) };
  });
}
