import { PRESET_COMPARISONS } from "./compare-presets";
import { countryCurrency, CURRENCY_HOME_COUNTRY } from "./price-destination";
import type { QuoteInput } from "./provider-quote";

export type ComparisonRoute = Pick<QuoteInput, "from" | "to" | "profile">;
export const defaultRoute: ComparisonRoute = { from: "USD", to: "INR", profile: "business" };

export function comparisonInput(route: ComparisonRoute): QuoteInput {
  return { ...route, amount: "1000", method: route.profile === "business" ? "local_bank" : "any" };
}

/** Each direction needs its own evidence. A currency in the reference list alone isn't a route. */
export function comparisonRoutes(history: { from: string; to: string; profile: string }[]): ComparisonRoute[] {
  const routes = new Map<string, ComparisonRoute>();
  for (const { from, to, profile } of history) {
    if (from === to || !Object.hasOwn(CURRENCY_HOME_COUNTRY, from) || !Object.hasOwn(CURRENCY_HOME_COUNTRY, to)) continue;
    if (profile !== "business" && profile !== "personal") continue;
    const key = from + to;
    // Prefer business collections into India, consumer transfers elsewhere.
    if (!routes.has(key) || profile === (to === "INR" ? "business" : "personal")) routes.set(key, { from, to, profile });
  }
  // On a new installation, start with Railor's curated directions. Never cross-join currencies.
  if (!routes.size) {
    for (const { from, to } of PRESET_COMPARISONS) {
      routes.set(from + to, { from, to, profile: to === "INR" ? "business" : "personal" });
    }
  }
  routes.set("USDINR", defaultRoute);
  return [...routes.values()];
}

/** Workspace links use country codes. Public comparisons use the corresponding currency pair. */
export function publicComparisonRoute(routes: ComparisonRoute[], params: Record<string, string | string[] | undefined>) {
  function currency(value: string | string[] | undefined) {
    if (typeof value !== "string") return null;
    return value.length === 2 ? countryCurrency(value) : value.toUpperCase();
  }
  const from = currency(params.from);
  const to = currency(params.to);
  return routes.find(route => route.from === from && route.to === to) ?? defaultRoute;
}

export function routeForSource(routes: ComparisonRoute[], from: string, preferred: string) {
  const available = routes.filter(route => route.from === from);
  return available.find(route => route.to === preferred) ?? available.find(route => route.to === "INR")
    ?? available.find(route => route.to === "USD") ?? available[0];
}
