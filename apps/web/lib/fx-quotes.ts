import type { PriceCheckInput, PriceCheckResult, PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { currentPrice, hasPromotion, providerIdentity } from "./price-display";
import { comparisonView } from "./price-view";
import { priceResponseMatches } from "./price-response";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import type { Route } from "./fx-insights";

/** Verify the returned transfer, including the countries assumed by the converter. */
export function matchesConverter(result: PriceCheckResult | null, route: Route, profile: "personal" | "business") {
  return Boolean(result?.input && Array.isArray(result.rows) && priceResponseMatches(result, {
    ...route,
    destinationCountry: CURRENCY_HOME_COUNTRY[route.to],
    market: true,
    context: {
      profile, country: CURRENCY_HOME_COUNTRY[route.from]!, direction: "send",
      purpose: profile === "personal" ? "personal" : "services",
    },
  }));
}

/** The bank calculator priced the transfer. That does not establish account eligibility. */
export function isBusinessReference(row: PriceRow, input: PriceCheckInput, now: number): boolean {
  const { context, sourceCurrency, destinationCurrency, destinationCountry, amount } = input;
  const scope = row.optionScope;
  return context?.profile === "business" && context.direction === "send" && context.purpose === "services"
    && (!context.paymentMethod || context.paymentMethod === "local_bank" || context.paymentMethod === "transfer_service")
    && context.country === (row.senderCountry ?? CURRENCY_HOME_COUNTRY[sourceCurrency])
    && (!destinationCountry || destinationCountry === CURRENCY_HOME_COUNTRY[destinationCurrency])
    && row.requestedProfile === "business" && scope?.profile === "business"
    && scope.from === sourceCurrency && scope.to === destinationCurrency && scope.amount === amount
    && row.side !== "recipient" && !row.publicComparison
    && row.observedMethods?.payIn === "BANK_TRANSFER" && row.observedMethods.payOut === "BANK_TRANSFER"
    && row.profileAssessment?.status === "unconfirmed" && row.profileAssessment.priceApplicable === false
    && row.costComplete === true && !row.missing?.length && isCompleteLivePublicQuote(row)
    && row.feeCurrency === sourceCurrency && row.feeAmount !== null && row.feeAmount < amount
    && !!row.source?.url?.startsWith("https://") && !hasPromotion(row) && currentPrice(row, now);
}

/** Keep references outside ranking, even when no eligible price exists. */
export function compactQuotes(result: PriceCheckResult | null, now: number, limit = 3): {
  rows: PriceRow[]; references: PriceRow[];
} {
  const { ranked, quotes } = comparisonView(result, now);
  const seen = new Set<string>();
  function firstProvider(row: PriceRow) {
    const id = providerIdentity(row.providerSlug);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }
  const rows = ranked.filter(firstProvider).slice(0, limit);
  const references = result?.input ? quotes.filter(row => isBusinessReference(row, result.input, now))
    .sort((a,b) => a.providerName.localeCompare(b.providerName))
    .filter(firstProvider).slice(0, limit) : [];
  return { rows, references };
}

/** Calculators, rankings and alerts must only consume comparable prices. */
export function displayQuotes(result: PriceCheckResult | null, now: number, limit = 3): PriceRow[] {
  return compactQuotes(result, now, limit).rows;
}
