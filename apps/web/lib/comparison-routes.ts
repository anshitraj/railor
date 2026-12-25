import { transferAmount } from "./transfer-amount";
import { PRESET_COMPARISONS } from "./compare-presets";
import { countryCurrency, CURRENCY_HOME_COUNTRY, defaultAmountForCurrency } from "./price-destination";
import { methods, priceQuery, receivingInIndia, type QuoteInput } from "./provider-quote";

export type ComparisonRoute = Pick<QuoteInput, "from" | "to" | "profile">;
export const defaultRoute: ComparisonRoute = { from: "USD", to: "INR", profile: "business" };

export function comparisonInput(route: ComparisonRoute): QuoteInput {
  return { ...route, amount: String(defaultAmountForCurrency(route.from)),
    method: receivingInIndia(route) ? "local_bank" : "any" };
}

export function linkedComparison(routes: ComparisonRoute[], params: Record<string, string | string[] | undefined>) {
  // A link can request a live check before two providers appear in the daily data.
  // Keep it out of the advertised list until the collector confirms coverage.
  const from = typeof params.from === "string" ? params.from.toUpperCase() : "";
  const to = typeof params.to === "string" ? params.to.toUpperCase() : "";
  const explicit = from !== to && Object.hasOwn(CURRENCY_HOME_COUNTRY, from) && Object.hasOwn(CURRENCY_HOME_COUNTRY, to);
  const route = publicComparisonRoute(explicit
    ? [...routes, { from, to, profile: to === "INR" ? "business" : "personal" }] : routes, params);
  const input = comparisonInput(route);
  if (input.profile === params.profile) input.direction = receivingInIndia(input) ? "receive" : "send";
  if (params.direction === "send" && input.profile === "business") {
    input.direction = "send";
    input.method = "any";
  }
  // A foreign wire and a domestic bank transfer can use different products,
  // fees and supported currencies. Keep the payer's rail on collection links.
  if (receivingInIndia(input)) {
    const method = params.paymentMethod;
    if (typeof method === "string" && Object.hasOwn(methods, method)) {
      input.method = method as QuoteInput["method"];
      input.direction = "receive";
    }
  }
  const requestedAmount = typeof params.amount === "string" ? transferAmount(params.amount) : "";
  if (priceQuery({ ...input, amount: requestedAmount })) input.amount = requestedAmount;
  return input;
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
export function publicComparisonRoute(routes: ComparisonRoute[], params: Record<string, string | string[] | undefined>): ComparisonRoute {
  function currency(value: string | string[] | undefined) {
    if (typeof value !== "string") return null;
    return value.length === 2 ? countryCurrency(value) : value.toUpperCase();
  }
  const from = currency(params.from);
  const to = currency(params.to);
  const route = routes.find(route => route.from === from && route.to === to);
  if (!route && (from || to)) return defaultRoute;
  if ((route ?? defaultRoute).to === "INR" && params.direction !== "send" &&
      (params.profile === "freelancer" || params.profile === "sole_proprietor")) {
    return { ...(route ?? defaultRoute), profile: params.profile };
  }
  return params.profile === "personal" || params.profile === "business"
    ? { ...(route ?? defaultRoute), profile: params.profile } : route ?? defaultRoute;
}

// These directions have been exercised against both public calculators
// outside the daily collection plan. They still need a fresh price on open.
export function comparisonMenuRoutes(routes: ComparisonRoute[]) {
  const menu = [...routes];
  for (const [from, destinations] of [["PHP", ["GBP", "ZAR"]], ["GBP", ["CAD", "NZD", "SGD"]]] as const) {
    for (const to of destinations) {
      if (!menu.some(route => route.from === from && route.to === to)) {
        menu.push({ from, to, profile: "business" });
      }
    }
  }
  return menu;
}

export function routeForSource(routes: ComparisonRoute[], from: string, preferred: string) {
  const available = routes.filter(route => route.from === from);
  return available.find(route => route.to === preferred) ?? available.find(route => route.to === "INR")
    ?? available.find(route => route.to === "USD") ?? available[0];
}
