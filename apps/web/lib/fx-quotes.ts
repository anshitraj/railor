import type { PriceCheckResult, PriceRow } from "@railor/core";
import { providerIdentity } from "./price-display";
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

/** Every compact layout can compare payouts. Use the same regular prices as the full comparison. */
export function displayQuotes(result: PriceCheckResult | null, now: number, limit = 3): PriceRow[] {
  const { ranked } = comparisonView(result, now);
  const seen = new Set<string>();
  return ranked.filter(row => {
    const id = providerIdentity(row.providerSlug);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0,limit);
}
